// The board's thinking, with nothing about the page itself, so the grader (grade.mjs) can run the very same code: live chances, Kalshi, player props, ranking.
const sg = n => (n > 0 ? '+' + n : '' + n);
let D;
const live = () => D.games.filter(g => new Date(g.k) > Date.now());
const match = g => g.an + ' at ' + g.hn;
const has = g => ['spread', 'ml', 'total'].filter(m => g[m].some(Boolean));
const FAN = 'FanDuel';
const id = b => (b.only ? FAN + '|' : b.kal ? 'Kalshi|' : '') + bare(b);
const bare = b =>
  b.m === 'x'
    ? ['x', b.g.id, ...b.x, b.side].join('|')
    : b.m === 'prop'
      ? ['prop', b.g.k, b.prop.n, b.prop.k, b.side].join('|')
      : [b.g.sp, b.g.k, match(b.g), b.m, b.side].join('|');
const full = b =>
  b.txt
    ? b.txt
    : b.m === 'prop'
      ? label(D, b)
      : b.m === 'total'
        ? label(D, b) + ', ' + match(b.g)
        : b.side === 2
          ? 'Draw, ' + match(b.g)
          : label(D, b);
const pays = o => '$' + (st.stake * (dec(o) - 1)).toFixed(2);
// How popular a bet is: expert picks (softened when few) averaged with the public's bets and money
// A published pick counts in full when it is on the same line or a tougher one, and half when it is on an easier line.
// Picks on the other side count in full only when both could not win together.
function backing(b) {
  const r = { yes: [], no: [], y: 0, n: 0, off: false };
  if (b.side === 2) return r;
  const day = k => k.slice(0, 10),
    prop = b.m === 'prop',
    total = b.m === 'total';
  for (const p of D.backs || []) {
    if (p.sp !== b.g.sp || (p.m !== b.m && !(b.m === 'ml' && p.m === 'spread' && p.l < 0)) || p.d !== day(b.g.k)) continue;
    if (prop ? p.t !== b.prop.n || p.k !== b.prop.k : ![b.g.a, b.g.h].includes(p.t)) continue;
    const side = prop || total ? p.s : p.t === b.g.h ? 1 : 0,
      same = side === b.side;
    let w = 1;
    if (b.m !== 'ml' && p.l != null) {
      // hard: how much tougher the pick's line is than this bet's line, seen from this bet's side
      const hard = b.m === 'spread' ? (same ? b.line - p.l : b.line + p.l) : b.side ? b.line - p.l : p.l - b.line;
      if (same ? hard < 0 : (hard > 0 && b.m === 'spread') || (!same && b.m !== 'spread' && hard > 0)) {
        w = 0.5;
        r.off = true;
      }
    }
    if ((same ? r.yes : r.no).includes(p.by)) continue;
    if (same) {
      r.yes.push(p.by);
      r.y += w;
    } else {
      r.no.push(p.by);
      r.n += w;
    }
  }
  return r;
}
// Expert picks arrive in extras.json. Without them the scores rest on value and win chance alone.
const experts = () => (D.backs || []).length > 0 || D.games.some(g => g.ats[0] + g.ats[1]);
const seen = new WeakMap();
const popular = b => {
  let p = seen.get(b);
  if (!p) seen.set(b, (p = liking(b)));
  return p;
};
function liking(b) {
  if (b.side === 2 || b.m === 'x') return {};
  const c = b.m === 'prop' ? [0, 0] : b.g[{ spread: 'ats', ml: 'win', total: 'ou' }[b.m]],
    k = backing(b),
    x = [],
    t = [];
  const y = c[b.side] + k.yes.length,
    n = c[0] + c[1] + k.yes.length + k.no.length,
    wy = c[b.side] + k.y,
    wn = c[0] + c[1] + k.y + k.n;
  if (n) {
    x.push(((wy + 1) / (wn + 2)) * 100);
    t.push(`${y} of ${n} expert${n > 1 ? 's' : ''}`);
  }
  const s = b.m === 'prop' ? null : splitFor(b.g, b.m);
  if (s) {
    const f = v => (s.s === b.side ? v : 100 - v);
    if (s.b != null) {
      x.push(f(s.b));
      t.push(`${f(s.b)}% of bets`);
    }
    if (s.d != null) {
      x.push(f(s.d));
      t.push(`${f(s.d)}% of money`);
    }
  }
  return x.length ? { score: mean(x), text: t.join(', '), n, off: k.off, yes: k.yes, no: k.no } : {};
}
const splitFor = (g, m) =>
  D.splits.find(s => (s.sp || 'NFL') === g.sp && s.m === m && g === D.games.find(q => q.sp === g.sp && [q.a, q.h].includes(s.t)));
// Live check: while the page is open it reads ESPN's public scoreboard every 2 minutes, which carries DraftKings' current line.
// The live line is only used to warn that a morning price is out of date. Mixing it into the comparison would invent bargains.
const FEED = {
  NFL: 'football/nfl',
  NBA: 'basketball/nba',
  NHL: 'hockey/nhl',
  MLB: 'baseball/mlb',
  WNBA: 'basketball/wnba',
  'College football': 'football/college-football',
  'College basketball': 'basketball/mens-college-basketball',
  'Premier League': 'soccer/eng.1',
  MLS: 'soccer/usa.1',
  'Champions League': 'soccer/uefa.champions',
};
const now = new Map();
const plain = s =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
const num = x => {
  const n = parseFloat(
    String(x ?? '')
      .replace(/^[ou]/i, '')
      .replace(/^(even|ev)$/i, '100')
      .replace(/^(pk|pick)$/i, '0'),
  );
  return Number.isFinite(n) ? n : null;
};
const isTeam = (t, n) => [t.displayName, t.shortDisplayName, t.name, t.location].some(x => plain(x) === plain(n));
// Live chances: Polymarket's public price feed. The page asks only for the lines next to DraftKings' current ones.
let LINES = null;
let book = {};
let asked = 0;
const liveOf = g => LINES?.games.find(x => x.sp === g.sp && x.k === g.k && x.a === g.an && x.h === g.hn);
// Lines on both sides of L: spreads are stored from the away team's side, totals as the over
const near = (e, m, L) => {
  const v = e[m],
    lo = v.filter(x => x[0] <= L).pop(),
    hi = v.find(x => x[0] >= L);
  return lo && hi && hi[0] - lo[0] <= 2.01 ? [lo, hi] : null;
};
const wants = (e, m, L) =>
  m === 'ml' ? (e.ml ? [e.ml] : []) : [L - 0.5, L, L + 0.5].flatMap(x => near(e, m, x) || []).map(x => x[1]);
// Chance of the away or over side at line L: [win, tie, lose]
function chance(e, m, L) {
  if (m === 'ml') return book[e.ml] == null ? null : [book[e.ml], 0, 1 - book[e.ml]];
  const at = x => {
    const n = near(e, m, x);
    if (!n) return null;
    const [p, q] = n.map(t => book[t[1]]);
    if (p == null || q == null) return null;
    return n[0][0] === n[1][0] ? p : p + ((q - p) * (x - n[0][0])) / (n[1][0] - n[0][0]);
  };
  if (L % 1) {
    const p = at(L);
    return p == null ? null : [p, 0, 1 - p];
  }
  const u = at(L - 0.5),
    v = at(L + 0.5);
  if (u == null || v == null) return null;
  const win = Math.min(u, v),
    any = Math.max(u, v);
  return [win, any - win, 1 - any];
}
function liveBet(g, m, side, line, odds) {
  const e = liveOf(g);
  if (!e) return null;
  const c = chance(e, m, m === 'spread' && side ? -line : line);
  if (!c) return null;
  const [w, t, l] = side ? [c[2], c[1], c[0]] : c,
    q = w / (w + l);
  if (!(q > 0.02 && q < 0.98)) return null;
  return {
    g,
    m,
    side,
    line,
    odds,
    book: D.books.indexOf('DraftKings'),
    q,
    base: q,
    win: w,
    push: t,
    lose: l,
    ev: w * (dec(odds) - 1) - l,
    even: amer(1 + l / w),
    n: 9,
    live: true,
  };
}
// The price a bet has to beat right now, at any sportsbook. It comes from live chances, so it stays current even when a book's own price here is older.
const beat2 = b => {
  const t = b.live
    ? b
    : b.m === 'prop' || b.m === 'x' || b.side === 2 || Date.now() - asked > 6e5
      ? null
      : liveBet(b.g, b.m, b.side, b.line, b.odds);
  return t ? { now: goodAt(t), bad: !b.live && b.ev >= bar(b) && t.ev < bar(b) } : null;
};
// Where another book's price has probably gone: its last known price, moved by as much as DraftKings has really moved since. An estimate, never used for ranking.
function guess(b) {
  const i = D.books.indexOf('DraftKings'),
    n = now.get(b.g)?.[b.m],
    w = b.g[b.m]?.[i];
  if (b.live || b.book === i || b.m === 'prop' || b.side === 2 || !n || !w || w.length !== n.length) return null;
  const P = o => 1 / dec(o),
    was = b.m === 'ml' ? w[b.side] : w[1 + b.side],
    is = b.m === 'ml' ? n[b.side] : n[1 + b.side],
    p = Math.max(0.03, Math.min(0.97, (P(b.odds) * P(is)) / P(was)));
  const odds = Math.round(amer(1 / p) / (Math.abs(b.odds) >= 200 ? 5 : 1)) * (Math.abs(b.odds) >= 200 ? 5 : 1),
    line = b.m === 'ml' ? 0 : b.line + (n[0] - w[0]) * (b.m === 'spread' && b.side ? -1 : 1);
  return { odds, line, same: line === (b.m === 'ml' ? 0 : b.line) && Math.abs(P(odds) - P(b.odds)) < 0.008 };
}
// Kalshi: public prices in cents, collected about every 10 minutes. Its fee, 7% of price x (1 - price), is added to what a bet costs.
let KAL = null;
let kal = [];
// The fee is rounded up to the next cent on every order, which matters on small bets, so it depends on how much you bet.
let STAKE = 100;
const kfee = (c, bet = STAKE) => {
  const n = Math.max(1, Math.round((bet > 0 ? bet : 100) / c)); // contracts
  return c + Math.ceil(7 * n * c * (1 - c) - 1e-7) / 100 / n;
};
const kodds = (c, bet) => {
  const d = 1 / kfee(c, bet);
  return d >= 2 ? (d - 1) * 100 : -100 / (d - 1);
};
const cents = c => (c * 100).toFixed(1).replace('.0', '') + '¢';
const kmax = b => {
  const q = b.win / (b.win + b.lose);
  let m = Math.floor(((1.07 - Math.sqrt(1.07 ** 2 - (0.28 * q) / (1 + (soccer(b) ? 0 : GOOD)))) / 0.14) * 100 + 1e-9);
  const top = q / (1 + (soccer(b) ? 0 : GOOD));
  while (m > 1 && kfee(m / 100) > top + 1e-9) m--; // the rounding can take one more cent
  return m;
};
const kalJudge = (g, m, s, line, c) => {
  const o = kodds(c),
    t = Date.now() - asked < 6e5 && s < 2 ? liveBet(g, m, s, line, o) : null;
  return t ? { ...t, live: false, vs: 1 } : price(D, g, m, s, line, o);
};
function kalBets(up, extra) {
  // extra: every line near the main one, not only the main one
  if (!KAL || Date.now() - new Date(KAL.made) > 3 * 36e5) return [];
  const out = [];
  for (const e of KAL.games) {
    const g = up.find(g => g.sp === e.sp && g.k === e.k && g.an === e.a && g.hn === e.h);
    if (!g) continue;
    const add = (m, s, line, c) => {
      if (!(c > 0)) return;
      const r = kalJudge(g, m, s, line, c);
      if (r) out.push({ ...r, book: -1, kal: true, cents: c, n: 9 });
    };
    e.ml.forEach((c, s) => add('ml', s, 0, c));
    for (const m of ['spread', 'total']) {
      // the line closest to the one most sportsbooks have
      const v = g[m]
          .filter(Boolean)
          .map(o => o[0])
          .sort((a, b) => a - b),
        mid = v[v.length >> 1],
        L = mid == null ? [] : [...e[m]].sort((a, b) => Math.abs(a[0] - mid) - Math.abs(b[0] - mid));
      for (const x of extra ? L : L.slice(0, 1).filter(x => Math.abs(x[0] - mid) <= 1.5)) {
        add(m, 0, x[0], x[1]);
        add(m, 1, m === 'spread' ? -x[0] : x[0], x[2]);
      }
    }
  }
  return out;
}
let liveBets = [];
const trend = new Map();
// How far DraftKings has moved since the odds were loaded, for one kind of bet
function moved(g, m) {
  const i = D.books.indexOf('DraftKings'),
    w = g[m]?.[i],
    n = now.get(g)?.[m];
  if (!w || !n) return null;
  if (m === 'ml') {
    if (w.length > 2) return null;
    const f = o => fair(...o)[0];
    return Math.abs(f(n) - f(w)) >= 0.025 ? { was: w, now: n } : null;
  }
  return Math.abs(n[0] - w[0]) >= 1 ? { was: w, now: n } : null;
}
const lineText = (g, m, o, s) => (m === 'ml' ? sg(o[s]) : m === 'total' ? '' + o[0] : sg(s ? -o[0] : o[0]));
const hurt = b => {
  if (b.m !== 'prop') return null;
  const h = (D.inj || []).find(x => x.sp === b.g.sp && x.n === b.prop.n && x.d === b.g.k.slice(0, 10));
  if (h) return h; // hand-checked news first, then ESPN's list
  const i = INJ[b.g.sp]?.[nameKey(b.prop.n)];
  return i && i !== 'Active' ? { s: i.toLowerCase() } : null;
};
// Reasons to be careful with a price that looks good
// Real prices rarely sit this far from the live market. It nearly always means the DraftKings price from ESPN is behind, so it is shown as a warning and never ranked.
// Kalshi prices over 20 minutes old cannot be called good against live chances either.
const oldKal = b => b.kal && b.vs && b.ev > 0 && Date.now() - new Date(KAL.made) > 12e5;
const lag = b => (b.live && b.ev > 0.05) || (b.kal && b.ev > 0.07) || oldKal(b);
// A price is good when it should earn 3% or more. On 9,296 past college football games (tests/backtest.cjs) those bets made about 5%, and bets worth 0 to 2% only broke even.
const GOOD = 0.03;
// Soccer never earns the word. On 42,481 past matches (research/soccer-test.cjs) the win chances were accurate, but bets at 3% or more lost about 4%.
const soccer = b => !!b.g && SOCCER.includes(b.g.sp);
const bar = b => (soccer(b) ? Infinity : GOOD);
const tier = b => (b.ev >= bar(b) ? 2 : b.ev >= 0 ? 1 : 0);
const goodAt = b => {
  const d = 1 + (b.lose + (soccer(b) ? 0 : GOOD)) / b.win,
    x = Math.ceil((d >= 2 ? (d - 1) * 100 : -100 / (d - 1)) - 1e-6);
  return x > -100 && x < 100 ? 100 : x;
};
// the worst American odds that still clear it
const need = b => beat2(b)?.now ?? goodAt(b);
const goodWord = b => (soccer(b) ? 'Break-even' : 'Good');
const sayNeed = b => (b.kal ? `${goodWord(b)} at ${kmax(b)}¢ or lower` : `${goodWord(b)} at ${sg(need(b))} or better`);
// Our own projections, from this season's scores (model.mjs). A second opinion only: they never change a score or the lock.
let MD = null;
const phi = z => {
  const t = 1 / (1 + 0.2316419 * Math.abs(z)),
    d = 0.3989423 * Math.exp((-z * z) / 2),
    p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
};
const poisson = l => {
  const o = [Math.exp(-l)];
  for (let i = 1; i < 15; i++) o.push((o[i - 1] * l) / i);
  return o;
};
// Only sports where the projections stay near the sportsbooks on average (within 7 points of win chance) are good enough to show
const solid = {};
function proj(g) {
  if (!MD?.games[g.id]) return null;
  if (solid[g.sp] == null) {
    const v = D.games
      .filter(x => x.sp === g.sp && MD.games[x.id] && market(x) != null)
      .map(x => Math.abs(MD.games[x.id].w - market(x)));
    solid[g.sp] = v.length >= 3 && v.reduce((a, b) => a + b, 0) / v.length <= 0.07;
  }
  return solid[g.sp] ? MD.games[g.id] : null;
}
function ours(b) {
  const p = proj(b.g),
    t = MD?.test[b.g.sp];
  if (!p || !t || b.m === 'prop') return null;
  if (b.m === 'ml') return b.side === 2 ? (p.d ?? null) : b.side ? 1 - p.w - (p.d || 0) : p.w;
  const s = b.m === 'spread',
    v = b.side ? -1 : 1; // over or under, or either team with its line
  if (!t.goals) return s ? phi(((p.a - p.h) * v + b.line) / t.sd) : phi(((p.a + p.h - b.line) * v) / t.st);
  const x = poisson(p.a),
    y = poisson(p.h);
  let w = 0,
    l = 0;
  for (let i = 0; i < 15; i++)
    for (let j = 0; j < 15; j++) {
      const d = s ? (i - j) * v + b.line : (i + j - b.line) * v;
      if (d > 0) w += x[i] * y[j];
      else if (d < 0) l += x[i] * y[j];
    }
  return w / (w + l);
}
// Injuries, trades, weather and player projections, collected by players.mjs and props.mjs
let INJ = {};
let NEWS = null;
let PP = null;
const nameKey = s =>
  String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z ]/g, '')
    .replace(/ (jr|sr|ii|iii|iv)$/, '')
    .trim();
const STAT = {
  pts: ['Points', 'points'],
  reb: ['Rebounds', 'rebounds'],
  ast: ['Assists', 'assists'],
  tpm: ['Threes', 'threes'],
  pra: ['Pts + reb + ast', 'points, rebounds and assists'],
  pr: ['Pts + reb', 'points and rebounds'],
  pa: ['Pts + ast', 'points and assists'],
  ra: ['Reb + ast', 'rebounds and assists'],
  stl: ['Steals', 'steals'],
  blk: ['Blocks', 'blocks'],
  td: ['Anytime touchdown', 'touchdowns'],
  ftd: ['First touchdown', 'first touchdowns'],
  pyd: ['Passing yards', 'passing yards'],
  ptd: ['Passing touchdowns', 'passing touchdowns'],
  ryd: ['Rushing yards', 'rushing yards'],
  rcy: ['Receiving yards', 'receiving yards'],
  rec: ['Catches', 'catches'],
  rry: ['Rush + receiving yards', 'rushing and receiving yards'],
  cmp: ['Completions', 'completions'],
  att: ['Pass attempts', 'pass attempts'],
  carries: ['Carries', 'carries'],
  g: ['Goals', 'goals'],
  sog: ['Shots on goal', 'shots on goal'],
  pt: ['Hockey points', 'points'],
  as: ['Hockey assists', 'assists'],
};
function moreThan(mu, line, v) {
  const r = mu / (v - 1),
    b = 1 - 1 / v;
  let p = Math.exp(-r * Math.log(v)),
    s = 0;
  for (let k = 0; k <= line; k++) {
    s += p;
    p *= ((k + r) / (k + 1)) * b;
  }
  return Math.min(1, Math.max(0, 1 - s));
}
function news(t) {
  // weather and injury lists for every game
  NEWS = t;
  for (const sp in t.inj || {}) {
    INJ[sp] = {};
    for (const i of Object.values(t.inj[sp])) if (i[5]) INJ[sp][nameKey(i[5])] = i[0];
  }
  const low = s => String(s).toLowerCase();
  for (const g of D.games) {
    const u = (t.up?.[g.sp] || []).find(
      u =>
        Math.abs(new Date(u.k) - new Date(g.k)) < 432e5 &&
        (low(u.an).includes(low(g.an)) || low(g.an).includes(low(u.an))) &&
        (low(u.hn).includes(low(g.hn)) || low(g.hn).includes(low(u.hn))),
    );
    if (!u) continue;
    g.ids = [u.a, u.h];
    if (u.t) {
      learnTeam(g.sp, g.an, ...u.t[0]);
      learnTeam(g.sp, g.hn, ...u.t[1]);
    }
    if (u.in) {
      if (g.sp !== 'NBA' && g.sp !== 'NHL') g.wx = 'Indoors';
    } else if (u.w) {
      const [f, w, r, gu, c] = u.w;
      g.wx = `${f}°F, wind ${w} mph${gu >= 25 ? ` with gusts to ${gu}` : ''}${c >= 30 ? `, ${f <= 33 ? 'snow' : 'rain'} ${c >= 70 ? 'likely' : 'possible'}` : ''}`;
    }
  }
}
const andList = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1));
function who(g) {
  // plain sentences on who is missing, who is new and what it does to our projection
  const y = MD?.games[g.id]?.y,
    x = [];
  if (!y) return x;
  [
    [y.a, g.an, 0],
    [y.h, g.hn, 1],
  ].forEach(([t, n, i]) => {
    if (!t) return;
    if (t.who && g.sp === 'NFL' && t.sub) x.push(`${t.who} is expected at quarterback for ${n}.`);
    if (t.who && g.sp === 'NHL') x.push(`${n} goalie: ${t.who}, expected.`);
    if (t.out?.length) x.push(`Out for ${n}: ${andList(t.out)}.`);
    if (t.doubt?.length) x.push(`Questionable for ${n}: ${andList(t.doubt)}.`);
    if (t.add?.length) x.push(`New to ${n}: ${andList(t.add)}.`);
    const s = y.s?.[i] || 0;
    if (g.sp !== 'NHL' && Math.abs(s) >= 1 && proj(g))
      x.push(`Who is playing ${s < 0 ? 'costs' : 'helps'} ${n} about ${Math.abs(s)} points in our projection.`);
  });
  if (y.t <= -1.5 && proj(g)) x.push(`Weather takes about ${Math.abs(y.t)} points off our projected total.`);
  return x.map(s => s.replace('..', '.'));
}
const trades = g =>
  (NEWS?.moves?.[g.sp] || [])
    .filter(m => g.ids?.includes(m[1]))
    .slice(0, 3)
    .map(m => `${new Date(m[0] + 'T18:00Z').toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${m[2]}: ${m[3]}`);
// ---- Player props: what each player should do, and the price any bet on him needs ----
const YN = new Set(['td', 'ftd', 'ptd', 'g', 'fg']);
const KST = { car: 'carries' };
const logit = q => Math.log(q / (1 - q));
const unlogit = x => 1 / (1 + Math.exp(-x));
const mid01 = q => Math.min(0.985, Math.max(0.015, q));
let KX = null;
let KXfor = null;
function kalProps() {
  // Kalshi's player prices by game, player and stat
  if (!KAL?.props || Date.now() - new Date(KAL.made) > 3 * 36e5) return new Map();
  if (KXfor === KAL.made) return KX;
  KX = new Map();
  KXfor = KAL.made;
  for (const [k, t, n, s0, line, yes, no] of KAL.props) {
    if (yes == null || no == null || yes + no > 1.12) continue;
    const key = [k, t, nameKey(n), KST[s0] || s0].join('|');
    if (!KX.has(key)) KX.set(key, []);
    KX.get(key).push({ line, yes, no, m: (yes + 1 - no) / 2 });
  }
  for (const v of KX.values()) v.sort((a, b) => a.line - b.line);
  return KX;
}
const kalFor = (r, g) => kalProps().get([g.k, g.a, nameKey(PP.who[r[1]][0]), r[3]].join('|')) || [];
// Everything the page knows beyond the main odds: DraftKings' player prices, halves, quarters, other sports and futures (more.mjs, every 10 minutes)
let MORE = null;
const moreOk = () => !!MORE && Date.now() - new Date(MORE.made) < 3 * 36e5;
let DKP = null;
let DKPfor = null;
function dkFor(r) {
  // DraftKings' prices for one player and stat: [{line, o, u, q}], q being the chance of the over without the margin
  if (!moreOk()) return [];
  if (DKPfor !== MORE.made) {
    DKP = new Map();
    DKPfor = MORE.made;
    for (const [gid, pid, s, line, o, u] of MORE.dk) {
      const k = gid + '|' + pid + '|' + s;
      if (!DKP.has(k)) DKP.set(k, []);
      DKP.get(k).push({ line, o, u, q: u == null ? null : fair2(o, u) });
    }
    for (const L of DKP.values()) L.sort((a, b) => a.line - b.line);
  }
  return DKP.get([r[0], r[1], r[3]].join('|')) || [];
}
const fair2 = (a, b) => {
  let lo = 1,
    hi = 5;
  const p = 1 / dec(a),
    q = 1 / dec(b);
  if (p + q <= 1) return p / (p + q);
  for (let i = 0; i < 30; i++) {
    const k = (lo + hi) / 2;
    p ** k + q ** k > 1 ? (lo = k) : (hi = k);
  }
  return p ** lo;
};
// What the markets say about one player and stat, line by line: Kalshi's middle price, DraftKings' without its margin, or the two averaged
function marketFor(r, g) {
  const by = new Map();
  for (const k of kalFor(r, g)) by.set(k.line, { line: k.line, km: k.m, m: k.m });
  for (const d of dkFor(r))
    if (d.q != null) {
      const e = by.get(d.line);
      by.set(
        d.line,
        e ? { ...e, dq: d.q, m: unlogit((logit(mid01(e.km)) + logit(mid01(d.q))) / 2) } : { line: d.line, dq: d.q, m: d.q },
      );
    }
  return [...by.values()].sort((a, b) => a.line - b.line);
}
const rawChance = (r, sp, line) => (r[3] === 'ftd' ? r[4] : moreThan(r[4], line, PP.v[sp][r[3]] || 1.05));
// How much of our own number goes into a prop's win chance. The rest is Kalshi's price. On 86,981 Kalshi prices from this fall
// (research/blend.py) ours helped a little in the NBA and not at all in the NFL. An even mix lost 10% on NFL bets.
// Hockey and first touchdowns are not tested yet, so they get a small share.
const OURS = { NBA: 0.3, NFL: 0 };
const ourShare = (sp, s) => (s === 'ftd' ? 0.2 : (OURS[sp] ?? 0.2));
// Our best estimate: mostly the market's price for the nearest line. Without one it is ours alone.
function fairChance(r, g, line) {
  const q = mid01(rawChance(r, g.sp, line)),
    K = marketFor(r, g);
  if (!K.length) return { q, own: q };
  const k = K.reduce((a, b) => (Math.abs(b.line - line) < Math.abs(a.line - line) ? b : a)),
    d = logit(mid01(k.m)) - logit(mid01(rawChance(r, g.sp, k.line)));
  return {
    q: unlogit(logit(q) + d * (1 - ourShare(g.sp, r[3]))),
    own: q,
    k: k.line === line || r[3] === 'ftd' ? k : null,
    near: k,
  };
}
// The worst price still worth taking, with 3% to spare (10% when there is no Kalshi price, because our numbers alone lost 2% to it)
function needs(q, backed) {
  const d = (backed ? 1.03 : 1.1) / Math.min(0.97, Math.max(0.01, q)),
    x = d >= 2 ? (d - 1) * 100 : -100 / (d - 1),
    s = Math.abs(x) >= 1000 ? 50 : Math.abs(x) >= 300 ? 10 : 5,
    v = Math.ceil(x / s) * s;
  return v > -100 && v < 100 ? 100 : v;
}
const orBetter = (q, b) => (q < 0.02 ? 'Skip' : sg(needs(q, b)));
const step = (s, mu) =>
  ({ pyd: 25, ryd: mu > 45 ? 10 : 5, rry: 10, rcy: mu > 45 ? 10 : 5, pra: 3, pts: 3, pr: 3, pa: 3, att: 2, cmp: 2, carries: 2 })[
    s
  ] || 1;
function mainLine(r, g) {
  const s = r[3],
    K = marketFor(r, g);
  if (YN.has(s) && s !== 'ptd') return 0.5;
  if (K.length) return K.reduce((a, b) => (Math.abs(b.m - 0.5) < Math.abs(a.m - 0.5) ? b : a)).line;
  let l = Math.max(0.5, Math.floor(r[4]) + 0.5);
  while (
    l > 0.5 &&
    rawChance(r, g.sp, l) < 0.5 &&
    Math.abs(rawChance(r, g.sp, l - 1) - 0.5) < Math.abs(rawChance(r, g.sp, l) - 0.5)
  )
    l--;
  return l;
}
const what = (s, line, side) =>
  s === 'ftd'
    ? 'First touchdown'
    : s === 'fg'
      ? 'First goal'
      : s === 'td'
        ? line < 1
          ? side
            ? 'No touchdown'
            : 'Anytime touchdown'
          : `${line + 0.5} or more touchdowns`
        : s === 'g' && line < 1
          ? side
            ? 'No goal'
            : 'To score a goal'
          : `${side ? 'Under' : 'Over'} ${line} ${STAT[s][1]}`;
const cautious = (r, g) => !!PP.who[r[1]][2] || INJ[g.sp]?.[nameKey(PP.who[r[1]][0])] === 'Questionable';
function bestProps(G) {
  // The Kalshi and DraftKings player prices closest to paying off, both sides. Few are good, since Kalshi is hard to beat. The rest say what price to look for elsewhere.
  const out_ = [];
  for (const r of PP.rows) {
    const g = G.get(r[0]);
    if (!g || cautious(r, g)) continue;
    const KF = new Map(kalFor(r, g).map(k => [k.line, k])),
      DF = new Map(dkFor(r).map(d => [d.line, d]));
    for (const k of marketFor(r, g)) {
      const own = mid01(rawChance(r, g.sp, k.line)),
        f = fairChance(r, g, k.line).q,
        ka = KF.get(k.line),
        da = DF.get(k.line);
      if (Math.abs(own - k.m) > 0.1 || Math.abs(logit(own) - logit(mid01(k.m))) > 0.5) continue; // further apart than that and we are nearly always missing news
      for (const side of r[3] === 'ftd' ? [0] : [0, 1]) {
        const q = side ? 1 - f : f,
          x = {
            r,
            g,
            side,
            line: k.line,
            q,
            own: side ? 1 - own : own,
            m: side ? 1 - k.m : k.m,
            km: k.km == null ? null : side ? 1 - k.km : k.km,
            dq: k.dq == null ? null : side ? 1 - k.dq : k.dq,
          };
        if (q < 0.24 || q > 0.76) continue;
        const c = ka && (side ? ka.no : ka.yes),
          o = da && (side ? da.u : da.o);
        if (c && q / kfee(c) - 1 >= -0.05) out_.push({ ...x, c, ev: q / kfee(c) - 1 });
        if (o && q * dec(o) - 1 >= -0.05) out_.push({ ...x, o, ev: q * dec(o) - 1 });
      }
    }
  }
  const seen = {};
  return out_.sort((a, b) => b.ev - a.ev).filter(x => (seen[x.r[1]] = (seen[x.r[1]] || 0) + 1) <= 1);
}
// The same props as bets the top 10 can rank. Half the value counts there, because these have no track record yet.
const propBet = x => ({
  pid: x.r[1],
  row: x.r,
  m: 'prop',
  kp: x,
  g: x.g,
  prop: { n: PP.who[x.r[1]][0], k: x.r[3] },
  side: x.side,
  line: x.line,
  cents: x.o ? null : x.c,
  odds: x.o || kodds(x.c),
  q: x.q,
  win: x.q,
  lose: 1 - x.q,
  push: 0,
  ev: x.ev,
  book: x.o ? D.books.indexOf('DraftKings') : -1,
  n: 9,
});
const propPicks = games => (PP?.rows ? bestProps(new Map(games.map(g => [g.id, g]))).map(propBet) : []);
const market = g => {
  const v = g.ml
    .filter(Boolean)
    .map(o => {
      const i = o.map(x => 1 / dec(x));
      return i[0] / i.reduce((a, b) => a + b, 0);
    })
    .sort((a, b) => a - b);
  return v.length ? v[v.length >> 1] : null;
};
// Bets of the day, ranked by how fast each would grow a bankroll: value squared over the payout. In the test this beat ranking by value alone
// and beat the old points score. Good prices come first, then break-even ones, then the least bad. Player props, halves, quarters and other sports count half their value until
// they have a record of their own. Expert picks are shown but do not move the order, because we have no past picks to test them on.
const growth = (ev, odds) => (ev > 0 ? (ev * ev) / (2 * (dec(odds) - 1)) : ev);
const score = b => {
  const ev = (b.m === 'prop' || b.m === 'x') && b.ev > 0 ? b.ev / 2 : b.ev;
  return { b, p: popular(b), t: tier(b), all: growth(ev, b.odds) };
};
function pickTen(L) {
  const R = L.filter(b => b.odds <= 400)
      .map(score)
      .sort((x, y) => y.t - x.t || y.all - x.all),
    out = [],
    per = new Map(),
    used = new Set();
  let np = 0,
    nx = 0;
  for (const r of R) {
    const g = r.b.g,
      prop = r.b.m === 'prop',
      more = r.b.m === 'x',
      pk = g.sp + g.k + match(g) + (more ? 'x' : prop),
      key = more
        ? 'x' + g.id + r.b.x[0] + r.b.x[1][0]
        : prop
          ? r.b.prop.n
          : (r.b.m === 'total' ? 'total ' : 'side ') + g.sp + g.k + match(g);
    if (out.length >= 10 || used.has(key) || (per.get(pk) || 0) >= 2 || (prop && np >= 5) || (more && nx >= 3)) continue;
    if (prop) np++;
    if (more) nx++;
    used.add(key);
    per.set(pk, (per.get(pk) || 0) + 1);
    out.push(r);
  }
  return out;
}
const rankEV = L => [...L].sort((a, b) => b.ev - a.ev);
const cap = s => s[0].toUpperCase() + s.slice(1);
const UNIT = { NHL: 'goals', 'Premier League': 'goals' };
const short = (b, bare_) => {
  const n = team(b.g.sp, b.side ? b.g.hn : b.g.an).n;
  return b.m === 'total'
    ? `${b.side ? 'under' : 'over'} ${b.line}${bare_ ? '' : ' ' + (UNIT[b.g.sp] || 'points')}`
    : b.side === 2
      ? 'a draw'
      : b.m === 'ml'
        ? n + ' to win'
        : n + ' ' + (b.line ? sg(b.line) : 'pick');
};
// Good now: priced in your favor, in line with the other books, and not overtaken by live prices
const steady = b => !offLine(b) && !moved(b.g, b.m) && !beat2(b)?.bad;
const isGood = b => b.ev >= bar(b) && steady(b);
const goodFor = B => rankEV(B.filter(isGood));
const kalGood = g => rankEV(kal.filter(b => b.g === g && b.ev >= bar(b) && !lag(b) && !oldKal(b)))[0];
// Is this price Kalshi's, in cents?
const inCents = b => !!b.kal || (!!b.kp && b.cents != null);
const longName = b =>
  b.txt
    ? b.txt
    : b.kp || b.prop
      ? `${b.prop.n}, ${what(b.prop.k, b.line, b.side).toLowerCase()}`
      : b.m === 'total'
        ? `${cap(short(b))}`
        : label(D, b);
