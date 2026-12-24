// Adds the closing line of every game that finished since the last run to props/past-lines.json. The score projections learn from these (props/lines.py).
// Lines come from ESPN. The NFL and Premier League archives already include theirs. Keeps this season and last.
import { writeFileSync } from 'node:fs';
import { DAY, NOW, read } from './shared.mjs';
const F = 'props/past-lines.json',
  P = read(F, {}),
  SPORTS = {
    NBA: ['basketball', 'nba', '', 10, 6],
    NHL: ['hockey', 'nhl', '', 10, 6],
    'College football': ['football', 'college-football', '&groups=80&limit=300', 8, 1],
    'College basketball': ['basketball', 'mens-college-basketball', '&groups=50&limit=400', 11, 4],
  },
  get = async u => {
    const r = await fetch(u, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw Error(r.status + ' ' + u.slice(0, 120));
    return r.json();
  },
  num = v => {
    const x = typeof v === 'string' ? parseFloat(v.replace(/^[ou+]/i, '')) : v;
    return Number.isFinite(x) ? x : null;
  },
  day = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }).replace(/-/g, ''),
  month = new Date(NOW).getUTCMonth() + 1,
  year = new Date(NOW).getUTCFullYear();
let added = 0,
  failed = 0;
for (const [sp, [s, l, q, from, to]] of Object.entries(SPORTS)) {
  if (!(month >= from || month <= to)) continue; // out of season
  const L = (P[sp] ||= []),
    have = new Set(L.map(r => r[0])),
    last = String(Math.max(0, ...L.map(r => r[1]))),
    start = last > '0' ? Date.UTC(+last.slice(0, 4), +last.slice(4, 6) - 1, +last.slice(6), 17) : NOW - 5 * DAY;
  try {
    // from two days before the newest one held, thirty days at most per run
    for (let t = start - 2 * DAY, n = 0; day(t) <= day(NOW) && n < 30; t += DAY, n++) {
      const E =
          (await get(`https://site.api.espn.com/apis/site/v2/sports/${s}/${l}/scoreboard?dates=${day(t)}${q}`)).events || [],
        todo = E.filter(e => e.status?.type?.completed && e.season?.type !== 1 && !have.has(+e.id));
      for (let i = 0; i < todo.length; i += 12)
        await Promise.all(
          todo.slice(i, i + 12).map(async e => {
            try {
              const C = e.competitions[0].competitors,
                a = C.find(x => x.homeAway === 'away').team,
                h = C.find(x => x.homeAway === 'home').team,
                I = (
                  (
                    await get(
                      `https://sports.core.api.espn.com/v2/sports/${s}/leagues/${l}/events/${e.id}/competitions/${e.id}/odds?limit=20`,
                    )
                  ).items || []
                ).filter(i => !/live|in-?play/i.test(i?.provider?.name || '')),
                f = I.find(i => /draft/i.test(i.provider?.name)) || I[0],
                ml = x => num(x?.close?.moneyLine?.american ?? x?.moneyLine);
              have.add(+e.id);
              if (!f) return;
              L.push([
                +e.id,
                +day(e.date),
                +a.id,
                +h.id,
                sp === 'NHL' ? a.abbreviation : 0,
                sp === 'NHL' ? h.abbreviation : 0,
                num(f.spread),
                num(f.overUnder),
                ml(f.awayTeamOdds),
                ml(f.homeTeamOdds),
              ]);
              added++;
            } catch {
              failed++;
            }
          }),
        );
    }
  } catch (e) {
    console.error(`${sp}: ${e.message}`);
    failed++;
  }
  const keep = (month >= 7 ? year - 1 : year - 2) * 1e4 + 701;
  P[sp] = L.filter(r => r[1] >= keep).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}
if (added) writeFileSync(F, JSON.stringify(P));
console.log(`Past closing lines: ${added} added, ${failed} not read, ${Object.values(P).reduce((n, L) => n + L.length, 0)} held`);
