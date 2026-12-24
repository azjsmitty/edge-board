// Pulls fresh odds from The Odds API, grades old locks, logs today's lock and writes data.json.
// Runs every morning from .github/workflows/refresh.yml. Needs the secret ODDS_API_KEY.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
const E = createRequire(import.meta.url)('./engine.js');
const RAW = (process.env.ODDS_API_KEY || '').trim(),
  KEY = RAW.match(/[0-9a-f]{32}/i)?.[0] || RAW,
  BASE = process.env.ODDS_API_BASE || 'https://api.the-odds-api.com/v4',
  NOW = Date.now(),
  DAY = 864e5;
if (!KEY && process.env.MERGE_ONLY !== '1') {
  console.error('The secret ODDS_API_KEY is missing. Add it under Settings, Secrets and variables, Actions.');
  process.exit(1);
}
if (KEY && !/^[0-9a-f]{32}$/i.test(KEY))
  console.log('The saved key is not the usual 32 letters (a to f) and numbers, so it is probably not the odds key.');
const SPORTS = {
  americanfootball_nfl: 'NFL',
  basketball_nba: 'NBA',
  americanfootball_ncaaf: 'College football',
  basketball_ncaab: 'College basketball',
  icehockey_nhl: 'NHL',
  baseball_mlb: 'MLB',
  soccer_epl: 'Premier League',
  soccer_usa_mls: 'MLS',
  basketball_wnba: 'WNBA',
  soccer_uefa_champs_league: 'Champions League',
};
const BOOKS = {
    draftkings: 'DraftKings',
    fanduel: 'FanDuel',
    betmgm: 'BetMGM',
    betrivers: 'BetRivers',
    espnbet: 'theScore Bet',
    hardrockbet: 'Hard Rock',
    ballybet: 'Bally Bet',
    betparx: 'betPARX',
  },
  IDS = Object.keys(BOOKS);
const COST = 3; // three markets, up to ten named books
let left = null;
async function get(path, params = {}) {
  const u = new URL(BASE + path);
  for (const [k, v] of Object.entries({ ...params, apiKey: KEY })) u.searchParams.set(k, v);
  let r;
  try {
    r = await fetch(u);
  } catch {
    throw Error(`${path}: could not reach the odds service`);
  }
  const x = r.headers.get('x-requests-remaining');
  if (x != null) left = +x;
  if (!r.ok)
    throw Error(
      `${path}: answered ${r.status}${r.status === 401 ? " (check the key, or this month's free credits are used up)" : ''}`,
    );
  return r.json();
}
const east = t => {
  // time in New York with its offset, like 2026-12-24T20:15-05:00
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/New_York',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZoneName: 'longOffset',
    })
      .formatToParts(new Date(t))
      .map(x => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}${p.timeZoneName.replace('GMT', '') || '+00:00'}`;
};
const PRO = new Set(['NFL', 'NBA', 'NHL', 'MLB', 'WNBA']),
  TWO = /(Trail Blazers|Maple Leafs|Golden Knights|Red Wings|Blue Jackets|Red Sox|White Sox|Blue Jays)$/;
const short = (sp, n) => (PRO.has(sp) ? n.match(TWO)?.[0] || n.split(' ').pop() : n);
const okPrice = p => Number.isFinite(p) && Math.abs(p) >= 100;
function toGame(sp, e) {
  const g = {
    id: e.id,
    sp,
    a: short(sp, e.away_team),
    an: short(sp, e.away_team),
    h: short(sp, e.home_team),
    hn: short(sp, e.home_team),
    k: east(e.commence_time),
    spread: [],
    ml: [],
    total: [],
    win: [0, 0],
    ats: [0, 0],
    ou: [0, 0],
    move: '',
    wx: '',
  };
  for (const id of IDS) {
    const M = Object.fromEntries((e.bookmakers.find(b => b.key === id)?.markets || []).map(m => [m.key, m.outcomes])),
      pick = (m, n) => (M[m] || []).find(o => o.name === n);
    const sa = pick('spreads', e.away_team),
      sh = pick('spreads', e.home_team),
      ma = pick('h2h', e.away_team),
      mh = pick('h2h', e.home_team),
      dr = pick('h2h', 'Draw'),
      ov = pick('totals', 'Over'),
      un = pick('totals', 'Under');
    g.spread.push(
      sa && sh && sa.point === -sh.point && okPrice(sa.price) && okPrice(sh.price) ? [sa.point, sa.price, sh.price] : null,
    );
    g.ml.push(
      ma && mh && okPrice(ma.price) && okPrice(mh.price) ? (dr ? [ma.price, mh.price, dr.price] : [ma.price, mh.price]) : null,
    );
    g.total.push(
      ov && un && ov.point === un.point && okPrice(ov.price) && okPrice(un.price) ? [ov.point, ov.price, un.price] : null,
    );
  }
  if (g.ml.some(o => o?.length === 3)) g.ml = g.ml.map(o => (o?.length === 3 ? o : null));
  return g;
}
const empty = {
  title: 'Edge board',
  auto: true,
  games: [],
  splits: [],
  voices: [],
  hot: [],
  props: [],
  yes: [],
  backs: [],
  inj: [],
  stamps: {},
  history: [],
  was: {},
};
let D;
try {
  D = { ...empty, ...JSON.parse(readFileSync('data.json', 'utf8')) };
} catch {
  D = empty;
}
D.books = IDS.map(i => BOOKS[i]);
D.auto = true;
const MERGE = process.env.MERGE_ONLY === '1'; // new expert picks arrived: add them without spending odds credits

// 1. Which sports are in season, and which have games soon? These two calls are free.
const active = new Set(MERGE ? [] : (await get('/sports')).map(s => s.key)),
  plan = [];
for (const k of Object.keys(SPORTS))
  if (active.has(k))
    try {
      const ev = (await get(`/sports/${k}/events`))
        .map(e => +new Date(e.commence_time))
        .filter(t => t > NOW && t < NOW + 8 * DAY);
      if (ev.length)
        plan.push({ k, sp: SPORTS[k], today: ev.some(t => t < NOW + DAY), stamp: +new Date(D.stamps[SPORTS[k]]?.[1] || 0) });
    } catch (e) {
      console.error(e.message);
    }

// 2. Grade old locks. A final score costs 2 credits per sport, so only ask when a lock is waiting.
const key = sp => Object.keys(SPORTS).find(k => SPORTS[k] === sp);
if (!MERGE)
  for (const sp of new Set(
    D.history
      .filter(h => h.r === 'Pending' && h.id && new Date(h.k) < NOW - 3 * 36e5 && new Date(h.k) > NOW - 3 * DAY)
      .map(h => h.sp),
  ))
    try {
      const S = await get(`/sports/${key(sp)}/scores`, { daysFrom: 3 });
      for (const h of D.history.filter(h => h.r === 'Pending' && h.sp === sp)) {
        const s = S.find(x => x.id === h.id);
        if (!s?.completed || !s.scores) continue;
        const pt = n => +s.scores.find(x => x.name === n)?.score,
          a = pt(s.away_team),
          b = pt(s.home_team);
        if (!Number.isFinite(a + b)) continue;
        const d =
          h.m === 'total'
            ? h.side
              ? h.line - a - b
              : a + b - h.line
            : h.side === 2
              ? a === b
                ? 1
                : -1
              : (h.side ? b - a : a - b) + (h.m === 'spread' ? h.line : 0);
        h.r = d > 0 ? 'Won' : d < 0 || (h.m === 'ml' && h.three) ? 'Lost' : 'Push';
      }
    } catch (e) {
      console.error(e.message);
    }
for (const h of D.history) if (h.r === 'Pending' && h.k && new Date(h.k) < NOW - 4 * DAY) h.r = 'No result';

// 3. Spend this month's credits evenly: sports playing in the next day first, then the ones with the oldest odds
const d = new Date(NOW),
  days = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)) / DAY - Math.floor(NOW / DAY);
let budget = left == null ? 15 : Math.min(left, Math.max(COST * 2, Math.floor(left / days))),
  ok = 0;
plan.sort((a, b) => b.today - a.today || a.stamp - b.stamp);
for (const p of plan) {
  if (budget < COST) {
    console.log(`Saved credits: kept older odds for ${p.sp}`);
    continue;
  }
  try {
    const R = await get(`/sports/${p.k}/odds`, {
      bookmakers: IDS.join(','),
      markets: 'h2h,spreads,totals',
      oddsFormat: 'american',
      commenceTimeFrom: new Date(NOW).toISOString().slice(0, 19) + 'Z',
      commenceTimeTo: new Date(NOW + 8 * DAY).toISOString().slice(0, 19) + 'Z',
    });
    budget -= COST;
    const n = g => ['spread', 'ml', 'total'].reduce((t, m) => Math.max(t, g[m].filter(Boolean).length), 0);
    const G = R.map(e => toGame(p.sp, e))
      .filter(g => n(g) >= 3)
      .sort((a, b) => (a.k < b.k ? -1 : 1))
      .slice(0, 60);
    // Remember where each line was at the last refresh, so the page can say what changed. A second run the same day keeps the older one.
    const mid = (g, m) => {
        const v = g[m]
          .filter(Boolean)
          .map(o => o[0])
          .sort((a, b) => a - b);
        return v.length ? v[v.length >> 1] : null;
      },
      age = NOW - +new Date(D.stamps[p.sp]?.[1] || 0);
    for (const g of D.games)
      if (g.sp === p.sp && (age > 10 * 36e5 || !D.was[g.id])) D.was[g.id] = { s: mid(g, 'spread'), t: mid(g, 'total') };
    D.games = D.games.filter(g => g.sp !== p.sp || (new Date(g.k) <= NOW && !G.some(x => x.id === g.id))).concat(G); // games under way stay, so the lock can be followed live
    D.stamps[p.sp] = ['The Odds API', new Date(NOW).toISOString()];
    ok++;
    console.log(`${p.sp}: ${G.length} games`);
  } catch (e) {
    console.error(e.message);
  }
}
D.games = D.games.filter(g => new Date(g.k) > NOW - DAY / 4);
for (const i of Object.keys(D.was)) if (!D.games.some(g => g.id === i)) delete D.was[i];
for (const s of Object.keys(D.stamps)) if (!D.games.some(g => g.sp === s)) delete D.stamps[s];
if (plan.length && !ok) {
  console.error('No odds could be loaded, so the site was left as it was.');
  process.exit(1);
}

// 4. Add the expert picks, public betting and hot hands from extras.json, matched to games by sport, day and both team names
D.backs = [];
D.splits = [];
D.voices = [];
D.hot = [];
for (const g of D.games) {
  g.win = [0, 0];
  g.ats = [0, 0];
  g.ou = [0, 0];
}
try {
  const X = JSON.parse(readFileSync('extras.json', 'utf8')),
    norm = s =>
      String(s)
        .toLowerCase()
        .normalize('NFD')
        .replace(/[^a-z0-9 ]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
  const same = (full, n) => {
      const a = norm(full),
        b = norm(n);
      return a === b || a.startsWith(b + ' ') || a.endsWith(' ' + b);
    },
    find = (sp, t, day) => {
      const x = (X.games || []).find(x => x.sp === sp && [x.a, x.h].includes(t) && (!day || x.k.slice(0, 10) === day));
      return x && x.to ? [x.to, t === x.h ? x.to.h : x.to.a] : null;
    };
  for (const x of X.games || []) {
    const hit = D.games.filter(
      g => g.sp === x.sp && g.k.slice(0, 10) === x.k.slice(0, 10) && same(g.an, x.an) && same(g.hn, x.hn),
    );
    if (hit.length !== 1) continue;
    x.to = hit[0];
    for (const m of ['win', 'ats', 'ou']) if (Array.isArray(x[m])) x.to[m] = x[m];
    if (x.wx) x.to.wx = x.wx;
  }
  for (const b of X.backs || []) {
    const f = b.m !== 'prop' && find(b.sp, b.t, b.d);
    if (f) D.backs.push({ ...b, t: f[1] });
  }
  for (const s of X.splits || []) {
    const f = find(s.sp, s.t);
    if (f) D.splits.push({ ...s, t: f[1] });
  }
  if (NOW - new Date(X.made) < 2 * DAY) {
    D.voices = X.voices || [];
    D.hot = (X.hot || [])
      .map(h => ({
        ...h,
        text: [],
        picks: (h.picks || [])
          .map(p => {
            const f = find(p.sp, p.t);
            return f && { ...p, t: f[1] };
          })
          .filter(Boolean),
      }))
      .filter(h => h.picks.length);
  }
  console.log(`Expert picks: ${D.backs.length}, public splits: ${D.splits.length}, hot hands: ${D.hot.length}`);
} catch (e) {
  console.log('No expert picks added: ' + (e.code === 'ENOENT' ? 'extras.json is not there' : e.message));
}

// 5. Log one lock for today, before it starts
const C = structuredClone(D),
  today = east(NOW).slice(0, 10);
E.prepare(C);
const L = E.bets(C),
  bad = L.filter(b => !Number.isFinite(b.ev) || !Number.isFinite(b.q));
if (bad.length) {
  console.error('A price could not be worked out, so nothing was changed.');
  process.exit(1);
}
const fresh = new Set(
  Object.entries(D.stamps)
    .filter(([, s]) => +new Date(s[1]) === NOW)
    .map(x => x[0]),
);
const b = E.lock(
  L.filter(b => b.g.k.slice(0, 10) === today && new Date(b.g.k) > NOW && fresh.has(b.g.sp)),
  C,
);
if (b && !MERGE && !D.history.some(h => h.d === today))
  D.history.unshift({
    w: `${b.g.sp}, ${new Date(today + 'T12:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}`,
    p: E.label(C, b) + (b.m === 'total' ? `, ${b.g.an} at ${b.g.hn}` : ` (${b.g.an} at ${b.g.hn})`),
    o: `${b.odds > 0 ? '+' : ''}${b.odds}, ${D.books[b.book]}`,
    r: 'Pending',
    d: today,
    id: b.g.id,
    sp: b.g.sp,
    k: b.g.k,
    m: b.m,
    side: b.side,
    line: b.line,
    three: b.g.ml.some(o => o?.length === 3),
  });
// 6. List the prediction market lines for games in the next two days. The page asks for their prices every 2 minutes.
const TAGS = { NBA: 745, NFL: 450, NHL: 899, 'College football': 100351 },
  GAMMA = process.env.GAMMA_BASE || 'https://gamma-api.polymarket.com',
  P = { made: new Date(NOW).toISOString(), games: [] };
const nm = s =>
    String(s)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[^a-z0-9 ]/g, '')
      .replace(/\s+/g, ' ')
      .trim(),
  like = (x, y) => {
    const a = nm(x),
      b = nm(y);
    return a === b || a.startsWith(b + ' ') || a.endsWith(' ' + b) || b.startsWith(a + ' ') || b.endsWith(' ' + a);
  };
for (const [sp, tag] of Object.entries(TAGS)) {
  const G = D.games.filter(g => g.sp === sp && new Date(g.k) < NOW + 2.2 * DAY && new Date(g.k) > NOW),
    found = new Map();
  if (!G.length) continue;
  try {
    for (const kind of ['moneyline', 'spreads', 'totals'])
      for (let off = 0; off < 3000; off += 100) {
        const u = `${GAMMA}/markets?closed=false&limit=100&offset=${off}&tag_id=${tag}&sports_market_types=${kind}&order=gameStartTime&ascending=true&game_start_time_min=${new Date(NOW).toISOString()}`;
        const r = await fetch(u);
        if (!r.ok) throw Error('answered ' + r.status);
        const M = await r.json();
        if (!Array.isArray(M) || !M.length) break;
        for (const m of M) {
          let O, T;
          try {
            O = JSON.parse(m.outcomes);
            T = JSON.parse(m.clobTokenIds);
          } catch {
            continue;
          }
          const at = +new Date(String(m.gameStartTime).replace(' ', 'T').replace(/\+00$/, 'Z')),
            pair = String(m.events?.[0]?.title || '')
              .replace(/ - .*$/, '')
              .split(/ vs\.? /);
          if (pair.length !== 2 || O.length !== 2 || T.length !== 2) continue;
          const g = G.find(
            g =>
              Math.abs(new Date(g.k) - at) < 4 * 36e5 &&
              ((like(g.an, pair[0]) && like(g.hn, pair[1])) || (like(g.an, pair[1]) && like(g.hn, pair[0]))),
          );
          if (!g) continue;
          const e = found.get(g) || { sp, k: g.k, a: g.an, h: g.hn, ml: null, spread: [], total: [] };
          found.set(g, e);
          if (kind === 'totals') {
            if (O[0] === 'Over' && m.line > 0) e.total.push([m.line, T[0]]);
          } else {
            const home = like(g.hn, O[0]) && !like(g.an, O[0]),
              away = like(g.an, O[0]) && !like(g.hn, O[0]);
            if (home === away) continue;
            if (kind === 'moneyline') e.ml = away ? T[0] : T[1];
            else if (Number.isFinite(m.line)) e.spread.push([away ? m.line : -m.line, away ? T[0] : T[1]]);
          } // always from the away team's side
        }
        const last = M[M.length - 1].gameStartTime;
        if (M.length < 100 || +new Date(String(last).replace(' ', 'T').replace(/\+00$/, 'Z')) > NOW + 2.3 * DAY) break;
      }
    for (const [g, e] of found) {
      const mid = m => {
        const v = g[m]
          .filter(Boolean)
          .map(o => o[0])
          .sort((a, b) => a - b);
        return v[v.length >> 1];
      };
      for (const [m, w] of [
        ['spread', 8],
        ['total', 14],
      ]) {
        const c = mid(m);
        e[m] = e[m].filter(x => c == null || Math.abs(x[0] - c) <= w).sort((a, b) => a[0] - b[0]);
      }
      P.games.push(e);
    }
    console.log(`Prediction market: ${sp}, ${found.size} games`);
  } catch (e) {
    console.error(`Prediction market, ${sp}: ${e.message}`);
  }
}
writeFileSync('lines.json', JSON.stringify(P));
D.history = D.history.slice(0, 400);
writeFileSync('data.json', JSON.stringify(D));
console.log(`Lock: ${b ? E.label(C, b) : 'none today'}. Credits left this month: ${left ?? 'unknown'}.`);
