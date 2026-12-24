// Reads Kalshi's public prices (no account or key needed) for the games on the board and writes kalshi.json.
// Runs every 10 minutes from .github/workflows/kalshi.yml, which stores the file on the "live" branch.
import { readFileSync, writeFileSync } from 'node:fs';
const API = process.env.KALSHI_BASE || 'https://external-api.kalshi.com/trade-api/v2',
  NOW = Date.now();
const SERIES = {
  NBA: 'KXNBA',
  NFL: 'KXNFL',
  NHL: 'KXNHL',
  'College football': 'KXNCAAF',
  'College basketball': 'KXNCAAMB',
  'Premier League': 'KXEPL',
  MLB: 'KXMLB',
  WNBA: 'KXWNBA',
};
// Kalshi names pro teams by city
const CITY = {
  NBA: {
    Hawks: 'Atlanta',
    Celtics: 'Boston',
    Nets: 'Brooklyn',
    Hornets: 'Charlotte',
    Bulls: 'Chicago',
    Cavaliers: 'Cleveland',
    Mavericks: 'Dallas',
    Nuggets: 'Denver',
    Pistons: 'Detroit',
    Warriors: 'Golden State',
    Rockets: 'Houston',
    Pacers: 'Indiana',
    Clippers: 'Los Angeles C',
    Lakers: 'Los Angeles L',
    Grizzlies: 'Memphis',
    Heat: 'Miami',
    Bucks: 'Milwaukee',
    Timberwolves: 'Minnesota',
    Pelicans: 'New Orleans',
    Knicks: 'New York',
    Thunder: 'Oklahoma City',
    Magic: 'Orlando',
    '76ers': 'Philadelphia',
    Suns: 'Phoenix',
    'Trail Blazers': 'Portland',
    Kings: 'Sacramento',
    Spurs: 'San Antonio',
    Raptors: 'Toronto',
    Jazz: 'Utah',
    Wizards: 'Washington',
  },
  NFL: {
    Cardinals: 'Arizona',
    Falcons: 'Atlanta',
    Ravens: 'Baltimore',
    Bills: 'Buffalo',
    Panthers: 'Carolina',
    Bears: 'Chicago',
    Bengals: 'Cincinnati',
    Browns: 'Cleveland',
    Cowboys: 'Dallas',
    Broncos: 'Denver',
    Lions: 'Detroit',
    Packers: 'Green Bay',
    Texans: 'Houston',
    Colts: 'Indianapolis',
    Jaguars: 'Jacksonville',
    Chiefs: 'Kansas City',
    Raiders: 'Las Vegas',
    Chargers: 'Los Angeles C',
    Rams: 'Los Angeles R',
    Dolphins: 'Miami',
    Vikings: 'Minnesota',
    Patriots: 'New England',
    Saints: 'New Orleans',
    Giants: 'New York G',
    Jets: 'New York J',
    Eagles: 'Philadelphia',
    Steelers: 'Pittsburgh',
    '49ers': 'San Francisco',
    Seahawks: 'Seattle',
    Buccaneers: 'Tampa Bay',
    Titans: 'Tennessee',
    Commanders: 'Washington',
  },
  NHL: {
    Ducks: 'Anaheim',
    Bruins: 'Boston',
    Sabres: 'Buffalo',
    Flames: 'Calgary',
    Hurricanes: 'Carolina',
    Blackhawks: 'Chicago',
    Avalanche: 'Colorado',
    'Blue Jackets': 'Columbus',
    Stars: 'Dallas',
    'Red Wings': 'Detroit',
    Oilers: 'Edmonton',
    Panthers: 'Florida',
    Kings: 'Los Angeles',
    Wild: 'Minnesota',
    Canadiens: 'Montreal',
    Predators: 'Nashville',
    Devils: 'New Jersey',
    Islanders: 'New York I',
    Rangers: 'New York R',
    Senators: 'Ottawa',
    Flyers: 'Philadelphia',
    Penguins: 'Pittsburgh',
    Sharks: 'San Jose',
    Kraken: 'Seattle',
    Blues: 'St. Louis',
    Lightning: 'Tampa Bay',
    'Maple Leafs': 'Toronto',
    Mammoth: 'Utah',
    Canucks: 'Vancouver',
    'Golden Knights': 'Vegas',
    Capitals: 'Washington',
    Jets: 'Winnipeg',
  },
};
const nm = s =>
  String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/\bst\./g, 'state')
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
const is = (sp, team, k) =>
  CITY[sp]
    ? nm(CITY[sp][team] || team) === nm(k)
    : (a => {
        const b = nm(k.replace(/ \(FL\)$/, ''));
        return a === b || a.startsWith(b + ' ');
      })(nm(team));
const MON = {
  JAN: '01',
  FEB: '02',
  MAR: '03',
  APR: '04',
  MAY: '05',
  JUN: '06',
  JUL: '07',
  AUG: '08',
  SEP: '09',
  OCT: '10',
  NOV: '11',
  DEC: '12',
};
const day = t => {
  const m = t.match(/-(\d\d)([A-Z]{3})(\d\d)/);
  return m ? `20${m[1]}-${MON[m[2]]}-${m[3]}` : '';
};
const wait = ms => new Promise(r => setTimeout(r, ms));
async function markets(series) {
  const out = [];
  let cursor = '';
  for (let i = 0; i < 8; i++) {
    const u = `${API}/markets?series_ticker=${series}&status=open&limit=1000${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`;
    let r;
    for (let n = 0; n < 5; n++) {
      await wait(n ? 1500 * n : 350);
      r = await fetch(u, { signal: AbortSignal.timeout(20000) });
      if (r.status !== 429) break;
    } // slow down when Kalshi says so
    if (!r.ok) throw Error(`${series} answered ${r.status}`);
    const j = await r.json();
    out.push(...(j.markets || []));
    cursor = j.cursor;
    if (!cursor || !j.markets?.length) break;
  }
  return out;
}
// What a side costs right now, or null when nobody is selling or buyers and sellers are too far apart to trust
const ask = (m, yes) => {
  const a = +(yes ? m.yes_ask_dollars : m.no_ask_dollars),
    b = +(yes ? m.yes_bid_dollars : m.no_bid_dollars);
  return a > 0.02 && a < 0.98 && b > 0 && a - b <= 0.05001 ? Math.round(a * 1e4) / 1e4 : null;
};
const codeOf = new Map();
const D = JSON.parse(readFileSync('data.json', 'utf8')),
  out = { made: new Date(NOW).toISOString(), games: [] };
for (const sp of new Set(D.games.map(g => g.sp))) {
  const S = SERIES[sp],
    G = D.games.filter(g => g.sp === sp && new Date(g.k) > NOW);
  if (!S || !G.length) continue;
  try {
    const W = await markets(S + 'GAME'),
      EV = new Map();
    for (const m of W) {
      const k = m.event_ticker;
      if (!EV.has(k)) EV.set(k, []);
      EV.get(k).push(m);
    }
    const codes = new Map(); // game code, such as 26DEC23GSWLAC -> our game
    for (const [k, M] of EV) {
      const T = M.filter(m => !/^(tie|draw)$/i.test(m.yes_sub_title)),
        tie = M.find(m => /^(tie|draw)$/i.test(m.yes_sub_title));
      if (T.length !== 2) continue;
      const g = G.find(
        g =>
          g.k.slice(0, 10) === day(k) &&
          ((is(sp, g.an, T[0].yes_sub_title) && is(sp, g.hn, T[1].yes_sub_title)) ||
            (is(sp, g.an, T[1].yes_sub_title) && is(sp, g.hn, T[0].yes_sub_title))),
      );
      if (!g) continue;
      const A = is(sp, g.an, T[0].yes_sub_title) && is(sp, g.hn, T[1].yes_sub_title) ? T[0] : T[1],
        H = A === T[0] ? T[1] : T[0];
      const best = (x, y) => (tie ? ask(x, true) : ([ask(x, true), ask(y, false)].filter(v => v != null).sort()[0] ?? null)); // without ties, buying one team is the same as selling the other
      const e = {
        sp,
        k: g.k,
        a: g.an,
        h: g.hn,
        ml: [best(A, H), best(H, A), ...(tie ? [ask(tie, true)] : [])],
        spread: [],
        total: [],
        A: A.yes_sub_title,
        H: H.yes_sub_title,
      };
      codes.set(k.split('-')[1], [g, e]);
      codeOf.set(k.split('-')[1], e);
      out.games.push(e);
    }
    const mid = (g, m) => {
      const v = g[m]
        .filter(Boolean)
        .map(o => o[0])
        .sort((a, b) => a - b);
      return v[v.length >> 1];
    };
    if (codes.size)
      for (const kind of ['SPREAD', 'TOTAL'])
        try {
          for (const m of await markets(S + kind)) {
            const c = codes.get(m.event_ticker.split('-')[1]);
            if (!c || !(m.floor_strike > 0)) continue;
            const [g, e] = c,
              L = m.floor_strike,
              yes = ask(m, true),
              no = ask(m, false);
            if (kind === 'TOTAL') {
              if (/^over/i.test(m.yes_sub_title) && Math.abs(L - (mid(g, 'total') ?? L)) <= 3) e.total.push([L, yes, no]);
              continue;
            }
            const who = m.yes_sub_title.match(/^(.*?) wins by (?:over|more than) /i)?.[1];
            if (!who) continue;
            const away = nm(who) === nm(e.A),
              home = nm(who) === nm(e.H);
            if (away === home) continue;
            const line = away ? -L : L;
            if (Math.abs(line - (mid(g, 'spread') ?? line)) <= 3) e.spread.push(away ? [line, yes, no] : [line, no, yes]); // from the away team's side
          }
        } catch (x) {
          console.error(x.message);
        }
    console.log(`${sp}: ${codes.size} of ${G.length} games on Kalshi`);
  } catch (x) {
    console.error(`${sp}: ${x.message}`);
  }
}
// Player bets, when Kalshi lists them: [player, stat, line, over price, under price] for games on the board
const PROPS = {
  NBA: {
    PTS: 'pts',
    REB: 'reb',
    AST: 'ast',
    '3PT': 'tpm',
    STL: 'stl',
    BLK: 'blk',
    PRA: 'pra',
    PR: 'pr',
    PA: 'pa',
    RA: 'ra',
    FIRSTBASKET: 'fb',
  },
  NFL: {
    PASSYDS: 'pyd',
    RSHYDS: 'ryd',
    RECYDS: 'rcy',
    REC: 'rec',
    ANYTD: 'td',
    TD: 'td',
    '2TD': 'td',
    FIRSTTD: 'ftd',
    PASSTDS: 'ptd',
    PASSCOMP: 'cmp',
    PASSATT: 'att',
    RSHRECYDS: 'rry',
    RSHATT: 'car',
  },
  NHL: { GOAL: 'g', ANYGOAL: 'g', FIRSTGOAL: 'fg', PTS: 'pt', AST: 'as', SOG: 'sog', SAVES: 'sv' },
};
out.props = [];
for (const sp of Object.keys(PROPS))
  if (out.games.some(e => e.sp === sp))
    for (const [s, stat] of Object.entries(PROPS[sp]))
      try {
        const M = await markets(SERIES[sp] + s);
        let n = 0;
        for (const m of M) {
          const e = codeOf.get(m.event_ticker.split('-')[1]),
            yes = ask(m, true),
            no = ask(m, false);
          if (!e || (yes == null && no == null)) continue;
          const who = (m.yes_sub_title || m.title)
              .split(':')[0]
              .replace(/ (to|scores|records).*$/i, '')
              .trim(),
            line =
              m.floor_strike > 0
                ? m.floor_strike
                : +(m.title.match(/([\d.]+)\+/)?.[1] || (/td|^f|^g$/.test(stat) ? 1 : NaN)) - 0.5;
          if (!who || !Number.isFinite(line)) continue;
          n++;
          if (yes == null || no == null || yes + no > 1.12) continue;
          out.props.push([e.k, e.a, who, stat, line, yes, no]);
        }
        console.log(`${sp} ${s}: ${M.length} markets, ${n} used`);
      } catch (x) {
        console.error(sp + s, x.message);
      }
for (const e of out.games) {
  delete e.A;
  delete e.H;
  e.spread.sort((a, b) => a[0] - b[0]);
  e.total.sort((a, b) => a[0] - b[0]);
}
if (!out.games.length) {
  console.error('No Kalshi prices matched, so the old file stays.');
  process.exit(1);
}
writeFileSync('kalshi.json', JSON.stringify(out));
