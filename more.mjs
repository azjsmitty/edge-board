// The rest of the betting menu: halves, quarters, team totals, more sports, futures, and DraftKings' player props.
// Prices come from three public sources that need no account or key: Kalshi, Polymarket, and the DraftKings prices ESPN shows.
// Writes more.json. Runs right after kalshi.mjs, which writes down which Kalshi game is which.
import { readFileSync, writeFileSync } from 'node:fs';
import { CITY } from './cities.mjs';
const KAPI = process.env.KALSHI_BASE || 'https://external-api.kalshi.com/trade-api/v2',
  GAMMA = process.env.GAMMA_BASE || 'https://gamma-api.polymarket.com',
  SITE = 'https://site.api.espn.com/apis/site/v2/sports/',
  CORE = 'https://sports.core.api.espn.com/v2/sports/',
  NOW = Date.now(),
  DAY = 864e5,
  SOON = NOW + 4 * DAY,
  END = NOW + 4.5 * 6e4; // stop asking for more after this, and write what is in hand
const read = (f, d) => {
  try {
    return JSON.parse(readFileSync(f, 'utf8'));
  } catch {
    return d;
  }
};
const wait = ms => new Promise(r => setTimeout(r, ms));
const tally = { asks: 0, fails: 0 };
async function get(u, gap = 0) {
  if (Date.now() > END) throw Error('out of time');
  let r;
  for (let n = 0; n < 4; n++) {
    await wait(n ? 1500 * n : gap);
    tally.asks++;
    r = await fetch(u.replace(/^http:/, 'https:'), { signal: AbortSignal.timeout(20000) });
    if (r.status !== 429) break;
  }
  if (!r.ok) throw Error(`${r.status} ${u.slice(0, 110)}`);
  return r.json();
}
const safe = async (what, f) => {
  try {
    return await f();
  } catch (e) {
    tally.fails++;
    console.error(`${what}: ${e.message}`);
  }
};
const nm = s =>
  String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
const PLAIN = new Set(
  'real united city club athletic sporting state town county rovers wanderers albion saint north south west east women'.split(
    ' ',
  ),
);
// The same team or person under two spellings
const same = (x, y) => {
  const a = nm(x),
    b = nm(y);
  if (!a || !b) return false;
  if (a === b || a.startsWith(b + ' ') || a.endsWith(' ' + b) || b.startsWith(a + ' ') || b.endsWith(' ' + a)) return true;
  const B = new Set(b.split(' '));
  return a.split(' ').some(w => w.length > 3 && !PLAIN.has(w) && B.has(w));
};
const dec = o => (o > 0 ? 1 + o / 100 : 1 + 100 / -o);
// Win chances with the sportsbook's margin taken out. Long shots carry more of it, so every price is raised to the same power.
const fair = (O, want = 1) => {
  const p = O.map(o => 1 / dec(o));
  if (p.reduce((a, b) => a + b, 0) <= want) return p;
  let lo = 1,
    hi = 5;
  for (let i = 0; i < 40; i++) {
    const k = (lo + hi) / 2;
    p.reduce((s, x) => s + x ** k, 0) > want ? (lo = k) : (hi = k);
  }
  return p.map(x => x ** lo);
};
const okOdds = o => Number.isFinite(o) && Math.abs(o) >= 100;
const num = v => (v == null || v === '' ? null : /^even$/i.test(v) ? 100 : +String(v).replace('+', ''));
// ---- Kalshi ----
async function markets(series) {
  const out = [];
  let c = '';
  for (let i = 0; i < 6; i++) {
    const j = await get(
      `${KAPI}/markets?series_ticker=${series}&status=open&limit=1000${c ? '&cursor=' + encodeURIComponent(c) : ''}`,
      220,
    );
    out.push(...(j.markets || []));
    c = j.cursor;
    if (!c || !j.markets?.length) break;
  }
  return out;
}
const r3 = x => (x == null ? null : Math.round(x * 1e3) / 1e3);
// what yes and no cost now, and the middle, when buyers and sellers are close enough to trust
const quote = m => {
  const ya = +m.yes_ask_dollars,
    yb = +m.yes_bid_dollars,
    na = +m.no_ask_dollars || 1 - yb;
  if (!(ya > 0 && ya < 1 && yb > 0 && ya - yb <= 0.0601 && ya >= yb)) return null;
  return [r3(ya), r3(na), r3((ya + yb) / 2)];
};
const parts = (m, A, H) => {
  // which team a market is about, and the line in it
  const t = nm(m.yes_sub_title || ''),
    a = nm(A),
    h = nm(H),
    x = t.startsWith(a + ' ') || t === a,
    y = t.startsWith(h + ' ') || t === h;
  return x === y ? '' : x ? 'A' : 'H';
};
// ---- The games on the board ----
const K = read('kalshi.json', { games: [], props: [] }),
  D = read('data.json', { games: [] }),
  out = { made: new Date(NOW).toISOString(), ev: [], dk: [] };
const PART = {
  // [Kalshi ending, part of the game, kind of bet]
  foot: ['1H', '2H', '1Q', '2Q', '3Q', '4Q']
    .flatMap(p => [
      [p, p, 'w'],
      [p + 'SPREAD', p, 's'],
      [p + 'TOTAL', p, 't'],
    ])
    .concat([
      ['TEAMTOTAL', 'G', 'tt'],
      ['1HTEAMTOTAL', '1H', 'tt'],
    ]),
  puck: [
    ['1P', '1P', 'w'],
    ['1PTOTAL', '1P', 't'],
    ['TEAMTOTAL', 'G', 'tt'],
  ],
  socc: [
    ['1H', '1H', 'w'],
    ['1HTOTAL', '1H', 't'],
    ['BTTS', 'G', 'b'],
    ['TEAMTOTAL', 'G', 'tt'],
  ],
};
const SER = {
  NBA: ['KXNBA', 'foot'],
  NFL: ['KXNFL', 'foot'],
  'College football': ['KXNCAAF', 'foot'],
  'College basketball': ['KXNCAAMB', 'foot'],
  NHL: ['KXNHL', 'puck'],
  'Premier League': ['KXEPL', 'socc'],
};
const games = K.games
  .filter(e => e.c && new Date(e.k) > NOW && new Date(e.k) < SOON)
  .map(e => ({ ...e, g: D.games.find(g => g.sp === e.sp && g.k === e.k && g.an === e.a && g.hn === e.h), rows: new Map() }))
  .filter(e => e.g);
const byCode = new Map(games.map(e => [e.sp + e.c, e]));
const row = (e, part, kind, who, line) => {
  const k = [part, kind, who, line].join('|');
  if (!e.rows.has(k)) e.rows.set(k, { k: [part, kind, who, line], kal: null, dk: null, pm: null });
  return e.rows.get(k);
};
for (const sp of new Set(games.map(e => e.sp)))
  for (const [end, part, kind] of PART[SER[sp]?.[1]] || [])
    await safe(`Kalshi ${sp} ${end}`, async () => {
      for (const m of await markets(SER[sp][0] + end)) {
        const e = byCode.get(sp + m.event_ticker.split('-')[1]),
          q = e && quote(m);
        if (!q) continue;
        const who = parts(m, e.A, e.H),
          L = m.floor_strike;
        if (kind === 'w') {
          const tie = /^(tie|draw)/i.test(m.yes_sub_title);
          if (tie || who) row(e, part, 'w', tie ? 'T' : who, 0).kal = q;
        } else if (kind === 'b') row(e, part, 'b', '', 0).kal = q;
        else if (kind === 't') {
          if (L > 0) row(e, part, 't', '', L).kal = q;
        } else if (L > 0 && who) row(e, part, kind, who, kind === 's' ? -L : L).kal = q;
      }
    });
// ---- Polymarket ----
const PTAG = { NBA: 745, NFL: 450, NHL: 899, 'College football': 100351 };
const PSLUG = {}; // tag numbers for the rest, from Polymarket's own list
await safe('Polymarket sports', async () => {
  const S = await get(GAMMA + '/sports'),
    n = {};
  for (const s of S) for (const t of String(s.tags).split(',')) n[t] = (n[t] || 0) + 1;
  for (const s of S)
    PSLUG[s.sport] = String(s.tags)
      .split(',')
      .sort((a, b) => n[a] - n[b])[0];
});
const at = m => +new Date(String(m.gameStartTime).replace(' ', 'T').replace(/\+00$/, 'Z'));
async function poly(tag, type, until = SOON) {
  const out = [];
  for (let off = 0; off < 1500; off += 100) {
    const M = await get(
      `${GAMMA}/markets?closed=false&limit=100&offset=${off}&tag_id=${tag}&sports_market_types=${type}&order=gameStartTime&ascending=true&game_start_time_min=${new Date(NOW).toISOString()}`,
    );
    for (const m of M)
      if (at(m) < until && m.bestBid > 0 && m.bestAsk < 1 && m.bestAsk - m.bestBid <= 0.05)
        try {
          out.push({ ...m, O: JSON.parse(m.outcomes), q: r3((+m.bestBid + +m.bestAsk) / 2) });
        } catch {}
    if (M.length < 100 || at(M[M.length - 1]) > until) break;
  }
  return out;
}
const PT = {
  foot: [
    ['first_half', '1H'],
    ['second_half', '2H'],
    ['q1', '1Q'],
    ['q2', '2Q'],
    ['q3', '3Q'],
    ['q4', '4Q'],
  ]
    .flatMap(([a, p]) => [
      [a + '_spreads', p, 's'],
      [a + '_totals', p, 't'],
    ])
    .concat([
      ['team_totals', 'G', 'tt'],
      ['first_half_team_totals', '1H', 'tt'],
    ]),
  puck: [
    ['p1_totals', '1P', 't'],
    ['team_totals', 'G', 'tt'],
  ],
  socc: [
    ['first_half_totals', '1H', 't'],
    ['soccer_team_totals', 'G', 'tt'],
    ['both_teams_to_score', 'G', 'b'],
  ],
};
for (const sp of new Set(games.map(e => e.sp)))
  for (const [type, part, kind] of PT[SER[sp]?.[1]] || []) {
    const tag = PTAG[sp] || PSLUG[{ 'Premier League': 'epl', 'College basketball': 'cbb' }[sp]];
    if (tag)
      await safe(`Polymarket ${sp} ${type}`, async () => {
        for (const m of await poly(tag, type)) {
          const T = String(m.events?.[0]?.title || '')
              .replace(/ - .*$/, '')
              .split(/ vs\.? /),
            e = games.find(
              e =>
                e.sp === sp &&
                Math.abs(new Date(e.k) - at(m)) < 4 * 36e5 &&
                T.length === 2 &&
                ((same(T[0], e.a) && same(T[1], e.h)) || (same(T[1], e.a) && same(T[0], e.h))),
            );
          if (!e) continue;
          const side = s => (same(s, e.a) && !same(s, e.h) ? 'A' : same(s, e.h) && !same(s, e.a) ? 'H' : '');
          if (kind === 'b') row(e, part, 'b', '', 0).pm = m.O[0] === 'Yes' ? m.q : 1 - m.q;
          else if (kind === 't') {
            if (m.O[0] === 'Over' && m.line > 0) row(e, part, 't', '', m.line).pm = m.q;
          } else if (kind === 'tt') {
            const w = side(String(m.groupItemTitle || '').replace(/ (1H )?O\/U.*$/, ''));
            if (w && m.O[0] === 'Over' && m.line > 0) row(e, part, 'tt', w, m.line).pm = m.q;
          } else {
            const w = side(m.O[0]);
            if (!w || !m.line) continue;
            if (m.line < 0) row(e, part, 's', w, m.line).pm = m.q;
            else row(e, part, 's', w === 'A' ? 'H' : 'A', -m.line).pm = r3(1 - m.q);
          }
        }
      });
  }
// ---- DraftKings, as shown by ESPN ----
// Results of other sports and futures, straight from Kalshi, for bets people saved and for our own record. settled.json is kept on the live branch.
const W = { w: {}, f: {}, r: {}, at: 0, ...read('settled.json', {}) };
const day = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }).replace(/-/g, '');
const BOARD = new Map();
const board = async (path, d) => {
  const k = path + d;
  if (!BOARD.has(k)) BOARD.set(k, (await get(`${SITE}${path}/scoreboard?dates=${d}`)).events || []);
  return BOARD.get(k);
};
const sides = e => {
  const c = e.competitions?.[0],
    f = h => c?.competitors?.find(x => x.homeAway === h)?.team;
  return [f('away'), f('home'), c];
};
const american = x => num(x.odds?.american?.value ?? x.current?.over?.american);
const refId = x => x?.$ref?.match(/\/(\d+)\?/)?.[1];
// Two prices for the same bet come in a row: over, then under. Pairs that do not add up like a real sportsbook's are dropped.
const pair = L => {
  const [a, b] = L.map(american);
  if (!okOdds(a) || !okOdds(b)) return null;
  const s = 1 / dec(a) + 1 / dec(b);
  return s > 1 && s < 1.25 ? [a, b] : null;
};
const ESPN = { NBA: 'basketball/nba', NHL: 'hockey/nhl', 'Premier League': 'soccer/eng.1' };
const WHAT = [
  [/^1st Half Total$/, '1H', 't'],
  [/^1st Quarter Total$/, '1Q', 't'],
  [/^1st Period Total Goals$/, '1P', 't'],
  [/^(1st Half) Moneyline$/, '1H', 'w'],
  [/^1st Period Moneyline$/, '1P', 'w'],
  [/^1st Half Spread$/, '1H', 's'],
  [/^1st Quarter Spread$/, '1Q', 's'],
  [/^Team Total (Points|Goals)$/, 'G', 'tt'],
  [/^(Team 1st Half Total Points|1st Half Team Total Goals)$/, '1H', 'tt'],
  [/^Both Teams To Score$/, 'G', 'b'],
];
const PROP = {
  'Total Points': 'pts',
  'Total Assists': 'ast',
  'Total Rebounds': 'reb',
  'Total 3-Point Field Goals': 'tpm',
  'Total Steals': 'stl',
  'Total Blocks': 'blk',
  'Total Points and Assists': 'pa',
  'Total Points and Rebounds': 'pr',
  'Total Assists and Rebounds': 'ra',
  'Total Points, Rebounds, and Assists': 'pra',
  'Points Milestones': 'pts',
  'Assists Milestones': 'ast',
  'Rebounds Milestones': 'reb',
  '3-Point Field Goals Milestones': 'tpm',
  'Steals Milestones': 'stl',
  'Blocks Milestones': 'blk',
  'Points + Assists Milestones': 'pa',
  'Points + Rebounds Milestones': 'pr',
  'Rebounds + Assists Milestones': 'ra',
  'Points + Assists + Rebounds Milestones': 'pra',
  'Total Shots on Goal': 'sog',
  'Shots on Goal Milestones': 'sog',
  'Goals Milestones': 'g',
  'Total Goals': 'g',
};
const seenTypes = new Set();
await Promise.all(
  games
    .filter(e => ESPN[e.sp] && new Date(e.k) < NOW + 2.2 * DAY)
    .map(e =>
      safe(`DraftKings ${e.a} at ${e.h}`, async () => {
        const path = ESPN[e.sp],
          x = (await board(path, day(e.k))).find(x => {
            const [a, h] = sides(x);
            return a && h && same(a.displayName, e.a) && same(h.displayName, e.h);
          });
        if (!x || x.status?.type?.state !== 'pre') return;
        const [s, l] = path.split('/'),
          o = await get(`${CORE}${s}/leagues/${l}/events/${x.id}/competitions/${x.id}/odds`),
          u = o.items?.map(i => i.propBets?.$ref).find(Boolean);
        if (!u) return;
        const P = (await get(u + (u.includes('?') ? '&' : '?') + 'limit=1000')).items || [],
          G = new Map(),
          [a, h] = sides(x);
        for (const p of P) {
          const t = p.type?.name || '',
            line = p.current?.target?.value ?? num(p.odds?.total?.value) ?? 0,
            k = [t, refId(p.athlete) || '', refId(p.team) || '', line].join('|');
          seenTypes.add(e.sp + ': ' + t);
          if (!G.has(k)) G.set(k, { t, pid: refId(p.athlete), team: refId(p.team), line, L: [] });
          G.get(k).L.push(p);
        }
        for (const { t, pid, team, line, L } of G.values()) {
          if (pid) {
            const st = PROP[t];
            if (!st) continue;
            if (/Milestones/.test(t)) {
              const o = american(L[0]);
              if (okOdds(o)) out.dk.push([e.g.id, +pid, st, line - 0.5, o, null]);
            } else {
              const p = pair(L);
              if (p) out.dk.push([e.g.id, +pid, st, line, ...p]);
            }
            continue;
          }
          const w = WHAT.find(w => w[0].test(t)),
            who = team === a.id ? 'A' : team === h.id ? 'H' : '';
          if (!w) continue;
          const [, part, kind] = w;
          if (kind === 't' || kind === 'tt' || kind === 'b') {
            const p = pair(L);
            if (p && (kind !== 'tt' || who)) row(e, part, kind, who, line).dk = p;
          }
        }
        // a first-period or first-half winner has three outcomes, and a spread has one price per team
        for (const [re, part, kind] of WHAT.filter(w => w[2] === 'w' || w[2] === 's')) {
          const L = P.filter(p => re.test(p.type?.name || '')),
            side = p => (refId(p.team) === a.id ? 'A' : refId(p.team) === h.id ? 'H' : 'T'),
            O = Object.fromEntries(L.map(p => [side(p), american(p)]));
          if (kind === 'w' && L.length === 3 && ['A', 'H', 'T'].every(z => okOdds(O[z]))) {
            const s = ['A', 'H', 'T'].reduce((t, z) => t + 1 / dec(O[z]), 0);
            if (s > 1 && s < 1.3)
              ['A', 'H', 'T'].forEach((z, i, Z) =>
                Object.assign(row(e, part, 'w', z, 0), { dk: [O[z], null], dq: r3(fair(Z.map(z => O[z]))[i]) }),
              );
          }
          if (kind === 's' && L.length === 2 && okOdds(O.A) && okOdds(O.H)) {
            const f = L.find(p => p.current?.target?.value < 0);
            if (f) row(e, part, 's', side(f), f.current.target.value).dk = side(f) === 'A' ? [O.A, O.H] : [O.H, O.A];
          }
        }
      }),
    ),
);
const dkq = r => (r.dq != null ? r.dq : r.dk?.[1] != null ? r3(fair(r.dk)[0]) : null);
// [part, kind, team, line, Kalshi yes, Kalshi no, Kalshi middle, DraftKings yes, DraftKings no, DraftKings fair, Polymarket middle]
const pack = r => [...r.k, ...(r.kal || [null, null, null]), r.dk?.[0] ?? null, r.dk?.[1] ?? null, dkq(r), r.pm ?? null];
const mid = p => {
  const v = [p[6], p[9], p[10]].filter(x => x != null);
  return v.length ? v.reduce((a, b) => a + b) / v.length : null;
};
for (const e of games) {
  const by = new Map();
  for (const r of e.rows.values()) {
    const p = pack(r),
      q = mid(p);
    if (q == null || (p[4] == null && p[7] == null) || q < 0.04 || q > 0.96) continue;
    const k = p.slice(0, 3).join('|');
    if (!by.has(k)) by.set(k, []);
    by.get(k).push([Math.abs(q - 0.5), p]);
  }
  const rows = [...by.values()].flatMap(L =>
    L.sort((a, b) => a[0] - b[0])
      .slice(0, 6)
      .map(x => x[1]),
  );
  if (rows.length) out.ev.push({ t: 'part', sp: e.sp, id: e.g.id, k: e.k, a: e.a, h: e.h, r: rows });
}
console.log(`Halves, quarters and team totals: ${out.ev.length} games, ${out.ev.reduce((n, e) => n + e.r.length, 0)} bets`);
// ---- Player props at DraftKings: keep the lines Kalshi has too, plus every two-sided one ----
const PP = read('players.json', { who: {} }),
  key = s => nm(s).replace(/ (jr|sr|ii|iii|iv|v)$/, ''),
  KP = new Set((K.props || []).map(p => [p[0], key(p[2]), p[3], p[4]].join('|'))),
  gk = new Map(D.games.map(g => [g.id, g.k]));
const best = new Map();
for (const p of out.dk) {
  const k = p.slice(0, 4).join('|');
  if (!best.has(k) || p[5] != null) best.set(k, p);
}
out.dk = [...best.values()].filter(
  p => PP.who[p[1]] && (p[5] != null || KP.has([gk.get(p[0]), key(PP.who[p[1]][0]), p[2], p[3]].join('|'))),
);
console.log(`DraftKings player prices: ${out.dk.length}`);
// ---- More sports ----
const isTie = m => /(^|: )(tie|draw)$/i.test(m.yes_sub_title || '');
const clean = s => String(s).replace(/^Reg Time: /, '');
const codeDay = t => {
  const m = t.match(/-(\d\d)([A-Z]{3})(\d\d)/);
  return m ? new Date(`${m[2]} ${m[3]} 20${m[1]} 12:00 UTC`).toISOString().slice(0, 10) : '';
};
const MATCH = [
  // [name, Kalshi series, ESPN, Polymarket, soccer]
  ['La Liga', 'KXLALIGA', 'soccer/esp.1', 'lal', 1],
  ['Serie A', 'KXSERIEA', 'soccer/ita.1', 'sea', 1],
  ['Bundesliga', 'KXBUNDESLIGA', 'soccer/ger.1', 'bun', 1],
  ['Ligue 1', 'KXLIGUE1', 'soccer/fra.1', 'fl1', 1],
  ['Champions League', 'KXUCL', 'soccer/uefa.champions', 'ucl', 1],
  ['Europa League', 'KXUEL', 'soccer/uefa.europa', 'uel', 1],
  ['MLS', 'KXMLS', 'soccer/usa.1', 'mls', 1],
  ['Liga MX', 'KXLIGAMX', 'soccer/mex.1', 'mex', 1],
  ['English Championship', 'KXEFLCHAMPIONSHIP', 'soccer/eng.2', 'elc', 1],
  ['Eredivisie', 'KXEREDIVISIE', 'soccer/ned.1', 'ere', 1],
  ['Tennis, men', 'KXATPMATCH', null, 'atp', 0],
  ['Tennis, women', 'KXWTAMATCH', null, 'wta', 0],
  ['UFC', 'KXUFCFIGHT', null, 'ufc', 0],
  ['Boxing', 'KXBOXING', null, 'boxing', 0],
  ['Women’s college basketball', 'KXNCAAWBGAME', 'basketball/womens-college-basketball', 'cwbb', 0],
];
for (const [sp, S, path, slug, soccer] of MATCH)
  if (!D.games.some(g => g.sp === sp))
    await safe(sp, async () => {
      const EV = new Map();
      for (const m of await markets(soccer ? S + 'GAME' : S)) {
        if (!EV.has(m.event_ticker)) EV.set(m.event_ticker, []);
        EV.get(m.event_ticker).push(m);
      }
      const L = [];
      for (const [t, M] of EV) {
        const T = M.filter(m => !isTie(m)),
          d = codeDay(t);
        if (T.length !== 2 || !d || +new Date(d) > NOW + 9 * DAY || +new Date(d + 'T23:59Z') < NOW) continue;
        // when Kalshi gives no start time, only the day is known
        const e = {
          t: 'match',
          sp,
          id: t,
          d,
          k: null,
          a: clean(T[0].yes_sub_title),
          h: clean(T[1].yes_sub_title),
          rows: new Map(),
          code: t.split('-')[1],
          end: +new Date(T[0].expected_expiration_time || 0),
        };
        T.forEach((m, i) => (row(e, 'G', 'w', i ? 'H' : 'A', 0).kal = quote(m)));
        const tie = M.find(isTie);
        if (tie) row(e, 'G', 'w', 'T', 0).kal = quote(tie);
        L.push(e);
      }
      if (!L.length) return;
      if (soccer) {
        const C = new Map(L.map(e => [e.code, e]));
        for (const [end, kind] of [
          ['TOTAL', 't'],
          ['BTTS', 'b'],
        ])
          await safe(sp + ' ' + end, async () => {
            for (const m of await markets(S + end)) {
              const e = C.get(m.event_ticker.split('-')[1]),
                q = e && quote(m);
              if (q && (kind === 'b' || m.floor_strike > 0)) row(e, 'G', kind, '', kind === 'b' ? 0 : m.floor_strike).kal = q;
            }
          });
      }
      if (path)
        await safe(sp + ' DraftKings', async () => {
          for (const e of L)
            for (const x of await board(path, e.d.replace(/-/g, ''))) {
              const [a, h, c] = sides(x);
              if (!a || !h) continue;
              const f = same(a.displayName, e.a) && same(h.displayName, e.h),
                g = same(a.displayName, e.h) && same(h.displayName, e.a);
              if (f === g) continue;
              e.k = x.date;
              e.s = x.status?.type?.state;
              const o = c.odds?.find(o => /draft/i.test(o?.provider?.name || '')),
                p = z => num(o?.moneyline?.[z]?.close?.odds),
                M = { A: p(f ? 'away' : 'home'), H: p(f ? 'home' : 'away'), T: p('draw') };
              if (e.s !== 'pre' || !o) break;
              const Z = soccer ? ['A', 'H', 'T'] : ['A', 'H'];
              if (Z.every(z => okOdds(M[z]))) {
                const s = Z.reduce((t, z) => t + 1 / dec(M[z]), 0);
                if (s > 1 && s < 1.3)
                  Z.forEach((z, i) =>
                    Object.assign(row(e, 'G', 'w', z, 0), { dk: [M[z], null], dq: r3(fair(Z.map(z => M[z]))[i]) }),
                  );
              }
              const line = num(String(o.total?.over?.close?.line ?? '').replace(/^[ou]/i, '')),
                v = [num(o.total?.over?.close?.odds), num(o.total?.under?.close?.odds)];
              if (line > 0 && v.every(okOdds)) row(e, 'G', 't', '', line).dk = v;
              break;
            }
        });
      if (PSLUG[slug])
        await safe(sp + ' Polymarket', async () => {
          for (const m of await poly(PSLUG[slug], 'moneyline', NOW + 9 * DAY)) {
            const T = String(m.events?.[0]?.title || '')
                .replace(/^.*?: /, '')
                .replace(/ - .*$/, '')
                .replace(/ \(.*$/, '')
                .split(/ vs\.? /),
              e = L.find(
                e =>
                  T.length === 2 &&
                  Math.abs(+new Date(e.d + 'T18:00Z') - at(m)) < 1.3 * DAY &&
                  ((same(T[0], e.a) && same(T[1], e.h)) || (same(T[1], e.a) && same(T[0], e.h))),
              );
            if (!e) continue;
            e.k ||= new Date(at(m)).toISOString();
            const w = s =>
              /^draw/i.test(s) ? 'T' : same(s, e.a) && !same(s, e.h) ? 'A' : same(s, e.h) && !same(s, e.a) ? 'H' : '';
            if (m.O[0] === 'Yes') {
              const z = w(m.groupItemTitle || '');
              if (z) row(e, 'G', 'w', z, 0).pm = m.q;
            } else if (m.O.length === 2 && !soccer) {
              const z = w(m.O[0]);
              if (z) {
                row(e, 'G', 'w', z, 0).pm = m.q;
                row(e, 'G', 'w', z === 'A' ? 'H' : 'A', 0).pm = r3(1 - m.q);
              }
            }
          }
        });
      let n = 0;
      for (const e of L) {
        if (e.s && e.s !== 'pre') continue;
        if (e.k ? new Date(e.k) < NOW : e.end && e.end < NOW + 2.5 * 36e5) continue; // probably under way
        const R = [...e.rows.values()].map(pack).filter(p => mid(p) != null && (p[4] != null || p[7] != null)),
          tot = R.filter(p => p[1] === 't')
            .sort((a, b) => Math.abs(mid(a) - 0.5) - Math.abs(mid(b) - 0.5))
            .slice(0, 4);
        const r = R.filter(p => p[1] !== 't').concat(tot);
        if (!r.length) continue;
        n++;
        out.ev.push({ t: 'match', sp, id: e.id, k: e.k, d: e.d, a: e.a, h: e.h, r });
        W.w[e.id] ??= { sp, s: soccer ? S : '', a: e.a, h: e.h, t: e.k ? +new Date(e.k) : +new Date(e.d + 'T23:00Z') };
      }
      console.log(`${sp}: ${n} games`);
    });
// ---- Winners of a whole field: futures, golf tournaments, races ----
const F = read('futures.json', { L: {} }).L;
const FIELD = [
  // [sport, name, Kalshi series, name in futures.json, longest wait in days]
  ['NFL', 'Super Bowl winner', 'KXSB', 'nfl-win'],
  ['NFL', 'AFC champion', 'KXNFLAFCCHAMP', 'nfl-afc'],
  ['NFL', 'NFC champion', 'KXNFLNFCCHAMP', 'nfl-nfc'],
  ['NFL', 'MVP', 'KXNFLMVP', 'nfl-mvp'],
  ['NFL', 'Offensive player of the year', 'KXNFLOPOTY', 'nfl-opoy'],
  ['NFL', 'Defensive player of the year', 'KXNFLDPOTY', 'nfl-dpoy'],
  ['NFL', 'Offensive rookie of the year', 'KXNFLOROTY', 'nfl-oroy'],
  ['NFL', 'Defensive rookie of the year', 'KXNFLDROTY', 'nfl-droy'],
  ['NFL', 'Coach of the year', 'KXNFLCOTY', 'nfl-coy'],
  ['NBA', 'NBA champion', 'KXNBA', 'nba-win'],
  ['NBA', 'East champion', 'KXNBAEAST', 'nba-east'],
  ['NBA', 'West champion', 'KXNBAWEST', 'nba-west'],
  ['NBA', 'MVP', 'KXNBAMVP', 'nba-mvp'],
  ['NBA', 'Rookie of the year', 'KXNBAROY', 'nba-roy'],
  ['NBA', 'Most improved player', 'KXNBAMIMP', 'nba-mip'],
  ['NHL', 'Stanley Cup winner', 'KXNHL', 'nhl-win'],
  ['NHL', 'Hart Trophy (MVP)', 'KXNHLHART', 'nhl-hart'],
  ['College football', 'National champion', 'KXNCAAF', 'cfb-win'],
  ['College football', 'To reach the title game', 'KXNCAAFFINALIST', 'cfb-final'],
  ['College basketball', 'National champion', 'KXMARMAD', 'cbb-win'],
  ['Premier League', 'Champion', 'KXPREMIERLEAGUE', 'epl-win'],
  ['Champions League', 'Winner', 'KXUCL', 'ucl-win'],
  ['MLB', 'World Series winner', 'KXMLB', 'mlb-win'],
  ['Golf', '', 'KXPGATOUR'],
  ['Golf', '', 'KXLIVTOUR'],
  ['Golf', '', 'KXDPWORLDTOUR'],
  ['Formula 1', '', 'KXF1RACE'],
  ['Formula 1', 'Drivers’ champion', 'KXF1'],
  ['NASCAR', '', 'KXNASCARRACE'],
  ['NASCAR', 'Cup champion', 'KXNASCARCUP'],
  ['IndyCar', '', 'KXINDYCARRACE'],
];
const full = (sp, n) => {
  // Kalshi says Los Angeles L where everyone else says Lakers
  const T = CITY[sp] && Object.entries(CITY[sp]).find(([, c]) => nm(c) === nm(n) || nm(n).startsWith(nm(c) + ' '));
  return T ? T[0] : n;
};
const matched = {};
for (const [sp, name, S, dk] of FIELD)
  await safe(S, async () => {
    const EV = new Map();
    for (const m of await markets(S)) {
      if (!EV.has(m.event_ticker)) EV.set(m.event_ticker, []);
      EV.get(m.event_ticker).push(m);
    }
    // of several seasons, the one that ends first
    const E = [...EV]
      .map(([t, M]) => [t, M, Math.min(...M.map(m => +new Date(m.expected_expiration_time || m.close_time)))])
      .filter(x => x[2] > NOW)
      .sort((a, b) => a[2] - b[2]);
    for (const [t, M, end] of name ? E.slice(0, 1) : E.slice(0, 2)) {
      const P = F[dk]?.o || {},
        names = Object.keys(P),
        fq = names.length > 3 ? fair(Object.values(P), dk === 'cfb-final' ? 2 : 1) : [],
        raw = fq.length ? names.map((n, i) => [n, fq[i]]) : [];
      const used = new Set(),
        r = [];
      for (const m of M) {
        const q = quote(m),
          who = full(sp, clean(m.yes_sub_title || '')),
          d = raw.find(
            x =>
              !used.has(x[0]) && (nm(x[0]) === nm(who) || nm(x[0]).endsWith(' ' + nm(who)) || nm(x[0]).startsWith(nm(who) + ' ')),
          );
        if (d) used.add(d[0]);
        if ((!q && !d) || (q && q[2] < 0.01 && !d)) continue;
        r.push([who, 'w', '', 0, ...(q || [null, null, null]), d ? P[d[0]] : null, null, d ? r3(d[1]) : null, null]);
      }
      matched[S] = `${used.size}/${raw.length}`;
      const title =
        name ||
        clean(M[0].title)
          .replace(/^(.*?): .* wins$/, '$1')
          .replace(/ wins$/, '');
      if (r.length > 1)
        out.ev.push({
          t: 'field',
          sp,
          id: t,
          k: new Date(end).toISOString(),
          n: title,
          dkAt: F[dk]?.at,
          r: r.sort((a, b) => (mid(b) ?? 0) - (mid(a) ?? 0)).slice(0, 25),
        });
    }
  });
for (const e of out.ev) if (e.t === 'field') W.f[e.id] = { sp: e.sp, t: +new Date(e.k), s: NOW };
const verdict = m => (m.result === 'yes' ? 1 : m.result === 'no' ? 0 : m.result === 'scalar' ? 0.5 : null); // scalar: called off, settled at a fair price
const eventMarkets = async t => (await get(`${KAPI}/markets?event_ticker=${t}&limit=1000`, 200)).markets || [];
let told = 0;
for (const [id, w] of Object.entries(W.w)) {
  if (NOW < w.t + 1.5 * 36e5 || (w.n && NOW - w.n < 25 * 6e4)) continue;
  await safe('Result ' + id, async () => {
    w.n = NOW;
    const R = {},
      code = id.split('-')[1];
    let open = 0;
    const put = (k, m) => {
      const v = verdict(m);
      v == null ? open++ : (R[k] = v);
    };
    for (const m of await eventMarkets(id)) {
      const n = clean(m.yes_sub_title);
      put('w|' + (isTie(m) ? 'T' : nm(n) === nm(w.a) ? 'A' : nm(n) === nm(w.h) ? 'H' : n) + '|0', m);
    }
    if (w.s && !open) {
      for (const m of await eventMarkets(`${w.s}TOTAL-${code}`)) if (m.floor_strike > 0) put('t||' + m.floor_strike, m);
      for (const m of await eventMarkets(`${w.s}BTTS-${code}`)) put('b||0', m);
    }
    if (!open && Object.keys(R).length) {
      W.r[id] = { ...R, _: w.t };
      delete W.w[id];
      told++;
    } else if (NOW - w.t > 21 * DAY) delete W.w[id];
  });
}
// Futures: teams drop out one by one, so look every six hours
if (NOW - W.at > 6 * 36e5) {
  for (const [id, f] of Object.entries(W.f))
    await safe('Result ' + id, async () => {
      const M = await eventMarkets(id),
        R = (W.r[id] ||= { _: f.t });
      R._ = Math.max(f.t, NOW);
      let open = 0;
      for (const m of M) {
        const v = verdict(m);
        v == null ? open++ : (R['w|' + full(f.sp, clean(m.yes_sub_title || ''))] = v);
      }
      if (!open && M.length) delete W.f[id];
    });
  W.at = NOW;
}
for (const [id, r] of Object.entries(W.r)) if (NOW - r._ > 120 * DAY) delete W.r[id];
writeFileSync('settled.json', JSON.stringify(W));
console.log(`Results: ${told} new, ${Object.keys(W.w).length} games waiting, ${Object.keys(W.r).length} held`);
console.log('Futures matched to DraftKings:', JSON.stringify(matched));
if (process.env.SHOW) console.log([...seenTypes].join('; '));
console.log(
  `Asked ${tally.asks} times, ${tally.fails} parts failed, took ${Math.round((Date.now() - NOW) / 1000)} seconds, ${out.ev.length} events`,
);
if (!out.ev.length) process.exit(1);
writeFileSync('more.json', JSON.stringify(out));
