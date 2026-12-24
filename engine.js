// Pricing model. Works in the browser and in Node.
const dec = o => (o > 0 ? 1 + o / 100 : 1 + 100 / -o);
const amer = d => (d >= 2 ? Math.round((d - 1) * 100) : -Math.round(100 / (d - 1)));
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
// Remove the book's margin (power method): raise implied chances to k until they add up to 1
function fair(...odds) {
  const p = odds.map(o => 1 / dec(o));
  let lo = 0.5,
    hi = 3;
  for (let i = 0; i < 40; i++) {
    const k = (lo + hi) / 2;
    p.reduce((s, x) => s + x ** k, 0) > 1 ? (lo = k) : (hi = k);
  }
  return p.map(x => x ** lo);
}
// How far final margins (m) and totals (t) usually land from the line. NFL, college football and NBA are measured on about 22,000 past
// games with their closing lines (tests/fit-margins.py). The other two have no closing lines to measure, so they are set from similar leagues.
// key: how much more or less often a game ends on each margin than a smooth curve says. direct: low-scoring, so compare identical lines only.
const KEY = {
  NFL: [
    0.09, 0.68, 0.7, 2.57, 0.91, 0.66, 1.17, 1.81, 0.76, 0.33, 1.21, 0.58, 0.37, 0.67, 1.42, 0.44, 0.7, 1.07, 0.87, 0.44, 0.97,
    1.42, 0.53, 0.6, 1.47, 0.75, 0.64, 1.14, 1.68,
  ],
  CFB: [
    0.03, 0.97, 0.66, 2.51, 0.99, 0.75, 0.86, 2.24, 0.68, 0.28, 1.31, 0.72, 0.41, 0.59, 1.54, 0.45, 0.59, 1.22, 1.01, 0.53, 0.83,
    1.7, 0.63, 0.61, 1.51, 1.01, 0.53, 1.01, 1.66,
  ],
  HOOPS: [0.03, 0.81, 0.96, 1.17, 1.14, 1.3, 1.29, 1.27, 1.39, 1.32, 1.14, 1.1],
};
const SPORT = {
  NFL: { m: 13.2, t: 13.3, key: 'NFL' },
  'College football': { m: 15.4, t: 16.6, key: 'CFB' },
  NBA: { m: 13.2, t: 18.3, key: 'HOOPS' },
  WNBA: { m: 12, t: 16.5, key: 'HOOPS' },
  'College basketball': { m: 11, t: 17, key: 'HOOPS' },
};
const sportOf = g => SPORT[g.sp] || { direct: true };
// [win, push, lose] when the result r is centred on mu and the bet wins if r + line > 0
function split(mu, line, sd, key) {
  let w = 0,
    p = 0,
    l = 0;
  const c = Math.round(mu);
  for (let r = c - 75; r <= c + 75; r++) {
    const f = Math.exp(-((r - mu) ** 2) / (2 * sd * sd)) * (key ? (KEY[key][Math.abs(r)] ?? 0.95) : 1);
    r + line > 0 ? (w += f) : r + line === 0 ? (p += f) : (l += f);
  }
  const t = w + p + l;
  return [w / t, p / t, l / t];
}
// Books post the same few lines and prices over and over, so each answer is worked out once
const memo = f => {
  const M = new Map();
  return (...a) => {
    const k = a.join();
    let v = M.get(k);
    if (v === undefined) M.set(k, (v = f(...a)));
    return v;
  };
};
const solve = memo((prob, line, sd, key) => {
  // without key numbers only the half point matters: a whole-point shift in the line shifts the answer the same way
  if (!key && Math.abs(line) >= 1) {
    const f = line % 1;
    return solve(prob, f, sd, key) - (line - f);
  }
  let lo = -line - 25,
    hi = -line + 25;
  for (let i = 0; i < 28; i++) {
    const m = (lo + hi) / 2,
      [w, , l] = split(m, line, sd, key);
    w / (w + l) < prob ? (lo = m) : (hi = m);
  }
  return (lo + hi) / 2;
});
function prepare(D) {
  for (const g of D.games) {
    const S = sportOf(g),
      one = (o, line, sd, key) => {
        const p = fair(o[1], o[2])[0];
        return S.direct ? { line: o[0], p } : solve(p, line, sd, key);
      };
    g.mu = {
      spread: g.spread.map(o => o && one(o, o[0], S.m, S.key)),
      total: g.total.map(o => o && one(o, -o[0], S.t, 0)),
      ml: g.ml.map(o => o && fair(...o)),
    };
  }
}
// Price any bet against the other books: win/push/lose, EV per $1, break-even odds. null if nothing to compare with.
// The middle value, so one book that is out of date or first to move cannot drag the comparison
const mid = a => {
  const s = [...a].sort((x, y) => x - y),
    h = s.length >> 1;
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
};
function price(D, g, m, side, line, odds, skip) {
  const S = sportOf(g),
    away = m === 'spread' && side ? -line : line;
  let M = g.mu[m].filter((x, i) => x != null && i !== skip),
    r;
  if (S.direct && m !== 'ml') M = M.filter(x => x.line === away);
  if (!M.length) return null;
  if (m === 'ml') {
    const P = M[0].map((_, s) => mid(M.map(x => x[s]))),
      p = P[side] / P.reduce((a, b) => a + b);
    r = [p, 0, 1 - p];
  } else if (S.direct) {
    const p = mid(M.map(x => x.p)),
      q = side ? 1 - p : p;
    r = [q, 0, 1 - q];
  } else if (m === 'spread') r = split(side ? -mid(M) : mid(M), line, S.m, S.key);
  else {
    r = split(mid(M), -line, S.t, 0);
    if (side) r = [r[2], r[1], r[0]];
  }
  const live = r[0] + r[2],
    q = Math.max(0.01, Math.min(0.99, r[0] / live));
  const win = q * live,
    lose = live - win;
  return {
    n: M.length + (skip == null ? 0 : 1),
    g,
    m,
    side,
    line,
    odds,
    q,
    win,
    push: r[1],
    lose,
    ev: win * (dec(odds) - 1) - lose,
    even: amer(1 + lose / win),
  };
}
// How far one book's line sits from the average of the others. A big gap usually means news: one book has moved and the rest haven't, or it is out of date
const lineGap = (g, m, i) => {
  const v = m === 'ml' ? g.mu.ml.map(x => x && x[0]) : g[m].map(x => x && x[0]),
    o = v.filter((x, j) => x != null && j !== i);
  return o.length ? Math.abs(v[i] - mid(o)) : 0;
};
const offLine = b => (b.gap || 0) >= ({ ml: 0.035, total: 2, spread: 1.5 }[b.m] ?? 1e9);
// Best offer at any book for each game, market and side
// Give a book's position in `only` to price that book alone
function bets(D, only) {
  const out = [];
  for (const g of D.games)
    for (const m of ['spread', 'ml', 'total'])
      for (const side of [0, 1, 2]) {
        let best = null;
        g[m].forEach((o, i) => {
          if (!o || (only != null && i !== only) || (side === 2 && !(m === 'ml' && o.length > 2))) return;
          const line = m === 'ml' ? 0 : m === 'spread' ? (side ? -o[0] : o[0]) : o[0];
          const b = price(D, g, m, side, line, m === 'ml' ? o[side] : o[1 + side], i);
          if (!b) return;
          b.book = i;
          b.gap = lineGap(g, m, i);
          if (!best || b.ev > best.ev) best = b;
        });
        if (best) out.push(best);
      }
  return out;
}
// Lock: best value among good prices (3% or more) from 5 or more books that should win at least half the time, unless published picks lean the other way
const picksOn = (D, b) =>
  (D.backs || []).filter(p => p.sp === b.g.sp && p.m === b.m && p.d === b.g.k.slice(0, 10) && [b.g.a, b.g.h].includes(p.t));
const opposed = (D, b) => {
  const P = picksOn(D, b),
    y = P.filter(p => (b.m === 'total' ? p.s : p.t === b.g.h ? 1 : 0) === b.side).length;
  return P.length - y > y;
};
const SOCCER = [
  'Premier League',
  'MLS',
  'Champions League',
  'La Liga',
  'Serie A',
  'Bundesliga',
  'Ligue 1',
  'Europa League',
  'Liga MX',
  'English Championship',
  'Eredivisie',
];
const lock = (L, D = {}) =>
  L.filter(b => !opposed(D, b) && b.n >= 5 && b.q >= 0.5 && b.ev >= 0.03 && !offLine(b) && !SOCCER.includes(b.g.sp)).sort(
    (a, b) => b.ev - a.ev,
  )[0] || null;
function label(D, b) {
  const s = b.line > 0 ? '+' + b.line : b.line === 0 ? 'pick' : b.line,
    n = b.side ? b.g.hn : b.g.an;
  return b.side === 2
    ? 'Draw'
    : b.m === 'ml'
      ? n + ' to win'
      : b.m === 'spread'
        ? n + ' ' + s
        : (b.side ? 'Under ' : 'Over ') + b.line;
}
if (typeof module !== 'undefined') module.exports = { opposed, offLine, prepare, bets, lock, label, price, split, fair, solve };
