// Edge board's player data: box scores, rosters, injuries, moves and weather. ESPN's public pages and Open-Meteo; no key, sign-up or credits.
import { readFileSync, writeFileSync } from 'node:fs';
const DAY = 864e5,
  NOW = Date.now(),
  END = NOW + (+process.env.BUDGET_MIN || 12) * 6e4,
  BASE = process.env.ESPN_BASE || 'https://site.api.espn.com/apis/site/v2/sports/';
const S = { NBA: ['basketball/nba', '10-19'], NFL: ['football/nfl', '09-03'], NHL: ['hockey/nhl', '10-01'] },
  OUT = { 'College football': ['football/college-football', '&groups=80&limit=300'], 'Premier League': ['soccer/eng.1', ''] };
const read = (f, d) => {
    try {
      return JSON.parse(readFileSync(f, 'utf8'));
    } catch {
      return d;
    }
  },
  et = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const D = read('data.json', { games: [] }),
  X = read('stats.json', { games: {}, names: {}, geo: {} }),
  T = { made: new Date(NOW).toISOString(), rosters: {}, inj: {}, moves: {}, up: {}, diag: {} };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function get(u, tries = 3) {
  for (let i = 0; ; i++)
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw Error(r.status);
      return await r.json();
    } catch (e) {
      if (i >= tries - 1) throw Error(`${u.split('?')[0].split('/').slice(-3).join('/')}: ${e.message}`);
      await wait(900 * (i + 1));
    }
}
async function each(list, n, f) {
  let i = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < list.length) await f(list[i++]);
    }),
  );
}
const err = (k, e) => {
  console.error(k, e.message);
  (T.diag.errors ??= []).push(`${k}: ${e.message}`);
};

// One compact row per player per game
const n = v => {
    const x = parseFloat(v);
    return Number.isFinite(x) ? x : 0;
  },
  pair = v =>
    String(v ?? '')
      .split(/[-/]/)
      .map(n),
  mins = v => {
    const [m, s] = String(v || '0')
      .split(':')
      .map(n);
    return Math.round(m * 60 + (s || 0));
  };
function rows(sp, box) {
  const R = [];
  for (const tm of box?.players || []) {
    const P = {};
    for (const st of tm.statistics || []) {
      const L = st.labels || st.names || [],
        K = st.keys || [];
      ((T.diag.keys ??= {})[sp] ??= {})[st.name || 'all'] = [L.join(), K.join()];
      for (const a of st.athletes || []) {
        const v = l => a.stats?.[L.indexOf(l)],
          id = +a.athlete?.id;
        if (!id || !a.stats?.length) continue;
        X.names[id] = [a.athlete.displayName, a.athlete.position?.abbreviation || X.names[id]?.[1] || ''];
        if (sp === 'NBA') {
          const m = n(v('MIN'));
          if (!m) continue;
          const [fg, fga] = pair(v('FG')),
            [tp] = pair(v('3PT')),
            [ft, fta] = pair(v('FT')),
            pts = n(v('PTS')),
            reb = n(v('REB')),
            ast = n(v('AST'));
          P[id] = [
            id,
            a.starter ? 1 : 0,
            m,
            pts,
            reb,
            ast,
            tp,
            Math.round(
              10 *
                (pts +
                  0.4 * fg -
                  0.7 * fga -
                  0.4 * (fta - ft) +
                  0.7 * n(v('OREB')) +
                  0.3 * n(v('DREB')) +
                  n(v('STL')) +
                  0.7 * ast +
                  0.7 * n(v('BLK')) -
                  0.4 * n(v('PF')) -
                  n(v('TO'))),
            ),
            n(v('STL')),
            n(v('BLK')),
          ];
        } else if (sp === 'NFL') {
          const p = (P[id] ??= [id, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]); // attempts, completions, pass yards, pass TD, INT, sacks, sack yards, carries, rush yards, rush TD, catches, receiving yards, receiving TD (targets at the end)
          if (st.name === 'passing') {
            const [c, at] = pair(v('C/ATT')),
              [sk, sy] = pair(v('SACKS'));
            p.splice(1, 7, at, c, n(v('YDS')), n(v('TD')), n(v('INT')), sk, sy || 0);
          } else if (st.name === 'rushing') {
            p[8] = n(v('CAR'));
            p[9] = n(v('YDS'));
            p[10] = n(v('TD'));
          } else if (st.name === 'receiving') {
            p[11] = n(v('REC'));
            p[12] = n(v('YDS'));
            p[13] = n(v('TD'));
            p[14] = n(v('TGTS'));
          }
        } else {
          if (/goal/i.test(st.name)) {
            const sa = n(v('SA')),
              ga = n(v('GA'));
            if (sa) P[id] = [id, -1, sa, ga, mins(v('TOI'))];
          } else {
            const t = mins(v('TOI'));
            if (t) P[id] = [id, t, n(v('G')), n(v('A')), n(v('S') ?? v('SOG'))];
          }
        }
      }
    }
    R.push([+tm.team.id, Object.values(P).filter(p => sp !== 'NFL' || p.slice(1).some(Boolean))]);
  }
  return R;
}
const board = async (sp, day) =>
  (await get(`${BASE}${(S[sp] || OUT[sp])[0]}/scoreboard?dates=${day.replace(/-/g, '')}${OUT[sp]?.[1] || ''}`)).events || [];
const place = c => ({
  c: c.venue?.address?.city || '',
  s: c.venue?.address?.state || c.venue?.address?.country || '',
  in: c.venue?.indoor ? 1 : 0,
});

for (const sp of Object.keys(S))
  if (D.games.some(g => g.sp === sp))
    try {
      const [path, from] = S[sp],
        y = +et(NOW).slice(0, 4),
        start = `${et(NOW).slice(5) >= from ? y : y - 1}-${from}`,
        G = X.games[sp]?.start === start ? X.games[sp] : { start, days: {}, box: {} };
      X.games[sp] = G;
      const need = [];
      for (let t = +new Date(start + 'T17:00Z'); et(t) <= et(NOW); t += DAY) if (!G.days[et(t)]) need.push(et(t));
      const want = [];
      await each(need, 5, async d => {
        const E = await board(sp, d);
        let all = d < et(NOW);
        for (const e of E) {
          const c = e.competitions[0],
            st = e.status?.type || {};
          if (!st.completed) {
            if (!/postponed|cancell?ed/i.test(st.name || '')) all = false;
            continue;
          }
          if (e.season?.type === 1) continue;
          const w = s => +c.competitors.find(x => x.homeAway === s).team.id;
          if (!G.box[e.id]) want.push([e.id, { d, k: e.date, a: w('away'), h: w('home'), ...place(c) }]);
        }
        if (all) G.days[d] = 1;
      });
      want.sort((a, b) => (a[1].d < b[1].d ? 1 : -1));
      let got = 0,
        miss = 0;
      await each(want, 6, async ([id, g]) => {
        if (Date.now() > END) {
          delete G.days[g.d];
          miss++;
          return;
        }
        try {
          const s = await get(`${BASE}${path}/summary?event=${id}`);
          T.diag[sp] ??= {
            info: { w: s.gameInfo?.weather, v: s.gameInfo?.venue && Object.keys(s.gameInfo.venue) },
            pick: (s.pickcenter || [])[0],
            keys: Object.keys(s),
          };
          g.r = rows(sp, s.boxscore);
          const p = (s.pickcenter || []).find(p => Number.isFinite(p.spread)) || {};
          if (Number.isFinite(p.spread)) g.l = [p.spread, p.overUnder ?? null];
          if (g.r.length === 2) {
            G.box[id] = g;
            got++;
          } else {
            delete G.days[g.d];
            miss++;
          }
        } catch (e) {
          delete G.days[g.d];
          miss++;
          if (miss < 4) err(sp + ' box', e);
        }
      });
      console.log(`${sp}: ${got} box scores fetched, ${miss} left, ${Object.keys(G.box).length} saved`);
    } catch (e) {
      err(sp, e);
    }

// Tonight and this week: teams, venue, rosters, injuries, recent moves
const hours = {},
  spot = async p => {
    const k = `${p.c}|${p.s}`;
    if (!p.c) return null;
    if (X.geo[k] !== undefined) return X.geo[k];
    const ST = {
      AL: 'Alabama',
      AZ: 'Arizona',
      AR: 'Arkansas',
      CA: 'California',
      CO: 'Colorado',
      CT: 'Connecticut',
      DC: 'District of Columbia',
      FL: 'Florida',
      GA: 'Georgia',
      HI: 'Hawaii',
      ID: 'Idaho',
      IL: 'Illinois',
      IN: 'Indiana',
      IA: 'Iowa',
      KS: 'Kansas',
      KY: 'Kentucky',
      LA: 'Louisiana',
      MD: 'Maryland',
      MA: 'Massachusetts',
      MI: 'Michigan',
      MN: 'Minnesota',
      MS: 'Mississippi',
      MO: 'Missouri',
      MT: 'Montana',
      NE: 'Nebraska',
      NV: 'Nevada',
      NJ: 'New Jersey',
      NM: 'New Mexico',
      NY: 'New York',
      NC: 'North Carolina',
      OH: 'Ohio',
      OK: 'Oklahoma',
      OR: 'Oregon',
      PA: 'Pennsylvania',
      SC: 'South Carolina',
      TN: 'Tennessee',
      TX: 'Texas',
      UT: 'Utah',
      VA: 'Virginia',
      WA: 'Washington',
      WV: 'West Virginia',
      WI: 'Wisconsin',
      WY: 'Wyoming',
    };
    const r =
        (await get(`https://geocoding-api.open-meteo.com/v1/search?count=10&name=${encodeURIComponent(p.c.split(',')[0])}`))
          .results || [],
      m = ST[p.s]
        ? r.find(x => x.country_code === 'US' && x.admin1 === ST[p.s])
        : r.find(x => !p.s || x.country === p.s || (/england|wales/i.test(p.s) && x.country_code === 'GB') || x.admin1 === p.s);
    return (X.geo[k] = m ? [+m.latitude.toFixed(3), +m.longitude.toFixed(3)] : null);
  };
const VARS = 'temperature_2m,precipitation,wind_speed_10m,wind_gusts_10m',
  UNIT = '&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=UTC';
async function sky(p, k, past) {
  const g = await spot(p);
  if (!g) return null;
  const d = new Date(k).toISOString().slice(0, 10),
    e = new Date(+new Date(k) + DAY / 6).toISOString().slice(0, 10),
    u = `https://${past ? 'archive-api.open-meteo.com/v1/archive' : 'api.open-meteo.com/v1/forecast'}?latitude=${g[0]}&longitude=${g[1]}&start_date=${d}&end_date=${e}&hourly=${VARS}${past ? '' : ',precipitation_probability'}${UNIT}`;
  const h = (hours[u] ??= get(u)),
    H = (await h).hourly,
    i = H.time.indexOf(new Date(k).toISOString().slice(0, 13) + ':00');
  if (i < 0) return null;
  const a = (f, m) => {
      const v = H[f].slice(i, i + 4).filter(Number.isFinite);
      return v.length
        ? m === 'max'
          ? Math.max(...v)
          : m === 'sum'
            ? v.reduce((a, b) => a + b, 0)
            : v.reduce((a, b) => a + b, 0) / v.length
        : null;
    },
    r = (x, k = 1) => (x == null ? null : Math.round(x * k) / k);
  const w = [r(a('temperature_2m')), r(a('wind_speed_10m')), r(a('precipitation', 'sum'), 100), r(a('wind_gusts_10m', 'max'))];
  if (w[0] == null) return null;
  return past ? w : [...w, a('precipitation_probability', 'max')];
}

for (const sp of [...Object.keys(S), ...Object.keys(OUT)]) {
  const G = D.games.filter(g => g.sp === sp && +new Date(g.k) > NOW - DAY / 6 && +new Date(g.k) < NOW + 9 * DAY);
  if (!G.length) continue;
  try {
    const U = [];
    await each([...new Set(G.map(g => g.k.slice(0, 10)))], 4, async d => {
      for (const e of await board(sp, d)) {
        const c = e.competitions[0],
          w = s => c.competitors.find(x => x.homeAway === s);
        if (e.status?.type?.completed) continue;
        const u = {
          id: e.id,
          k: e.date,
          a: +w('away').team.id,
          h: +w('home').team.id,
          an: w('away').team.displayName,
          hn: w('home').team.displayName,
          t: [w('away').team, w('home').team].map(t => [
            t.abbreviation || '',
            t.color || '',
            t.shortDisplayName || t.displayName,
          ]),
          ...place(c),
        };
        for (const s of ['a', 'h']) {
          const p = w(s === 'a' ? 'away' : 'home').probables?.[0];
          if (p) {
            u['p' + s] = +p.athlete?.id || +p.playerId;
            T.diag.prob ??= p;
          }
        }
        U.push(u);
      }
    });
    T.up[sp] = U;
    const nm = s =>
        String(s)
          .toLowerCase()
          .normalize('NFD')
          .replace(/[^a-z0-9 ]/g, ''),
      on = U.filter(u =>
        G.some(
          g =>
            (nm(u.an).includes(nm(g.an)) || nm(u.an).startsWith(nm(g.a))) &&
            u.k.slice(0, 8) === new Date(g.k).toISOString().slice(0, 8),
        ),
      );
    if (sp !== 'NBA' && sp !== 'NHL')
      await each(
        on.filter(u => !u.in),
        3,
        async u => {
          try {
            u.w = await sky(u, u.k);
          } catch (e) {
            err('weather', e);
          }
        },
      );
    if (S[sp]) {
      const ids = [...new Set(U.flatMap(u => [u.a, u.h]))];
      T.rosters[sp] = {};
      await each(ids, 5, async t => {
        try {
          const r = await get(`${BASE}${S[sp][0]}/teams/${t}/roster`),
            L = (r.athletes || []).flatMap(a => (a.items ? a.items : [a]));
          for (const a of L) X.names[a.id] = [a.displayName, a.position?.abbreviation || ''];
          T.rosters[sp][t] = L.map(a => +a.id);
        } catch (e) {
          err('roster', e);
        }
      });
      if (sp === 'NFL') {
        T.qb = {};
        await each(ids, 5, async t => {
          try {
            const r = await get(`${BASE}${S[sp][0]}/teams/${t}/depthcharts`, 2),
              s = JSON.stringify(r);
            T.diag.depth ??= [Object.keys(r), s.slice(0, 600)];
            const L = (r.depthchart || r.items || r.depthCharts || []).map(d => d.positions?.qb || d.positions?.QB).find(Boolean);
            if (L) T.qb[t] = L.athletes.map(a => +(a.id || a.athlete?.id)).filter(Boolean);
          } catch (e) {
            if (!T.diag.depth) {
              T.diag.depth = 'failed';
              err('depth', e);
            }
          }
        });
      }
      try {
        const r = await get(`${BASE}${S[sp][0]}/injuries`),
          I = (T.inj[sp] = {});
        for (const t of r.injuries || [])
          for (const i of t.injuries || []) {
            const id = +((i.athlete?.links || []).map(l => l.href?.match(/\/id\/(\d+)/)?.[1]).find(Boolean) || i.athlete?.id);
            if (id && !I[id]) {
              I[id] = [
                i.status,
                [i.details?.side && !/not/i.test(i.details.side) ? i.details.side : '', i.details?.type || '']
                  .filter(Boolean)
                  .join(' '),
                i.date?.slice(0, 10),
                i.details?.returnDate || '',
                +t.id,
                i.athlete?.displayName || '',
              ];
              X.names[id] ??= [i.athlete.displayName, i.athlete.position?.abbreviation || ''];
            }
          }
      } catch (e) {
        err('injuries', e);
      }
      try {
        const r = await get(`${BASE}${S[sp][0]}/transactions?limit=100`, 1);
        T.diag.moves ??= Object.keys(r);
        T.moves[sp] = (r.transactions || [])
          .filter(x => +new Date(x.date) > NOW - 10 * DAY)
          .map(x => [x.date.slice(0, 10), +x.team?.id, x.team?.displayName, String(x.description).slice(0, 220)]);
      } catch (e) {
        err('moves', e);
      }
    }
    console.log(`${sp}: ${U.length} upcoming, ${on.length} on the board, ${U.filter(u => u.w).length} forecasts`);
  } catch (e) {
    err(sp + ' upcoming', e);
  }
}

// Past NFL weather, so the effect on scoring can be measured instead of guessed
const old = Object.values(X.games.NFL?.box || {}).filter(g => !g.in && g.w === undefined && NOW - new Date(g.k) > 6 * DAY);
let wx = 0;
await each(old, 3, async g => {
  if (Date.now() > END + 12e4) return;
  try {
    g.w = await sky(g, g.k, true);
    if (g.w) wx++;
  } catch (e) {
    if (wx < 2) err('past weather', e);
  }
});
console.log(`${wx} past games got weather`);
const keep = new Set(
  Object.values(X.games).flatMap(s => Object.values(s.box).flatMap(g => g.r.flatMap(t => t[1].map(p => p[0])))),
);
for (const s of Object.values(T.rosters)) for (const t of Object.values(s)) t.forEach(i => keep.add(i));
for (const s of Object.values(T.inj)) for (const i in s) keep.add(+i);
for (const i in X.names) if (!keep.has(+i)) delete X.names[i];
T.diag = T.diag.errors ? { errors: T.diag.errors } : {};
for (const s in T.moves) T.moves[s] = T.moves[s].filter(m => /acquired|traded|exchange/i.test(m[3]));
writeFileSync('stats.json', JSON.stringify(X));
writeFileSync('today.json', JSON.stringify(T));
