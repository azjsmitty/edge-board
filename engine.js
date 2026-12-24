// Pricing model. Works in the browser and in Node.
const dec = o => o > 0 ? 1 + o / 100 : 1 + 100 / -o;
const amer = d => d >= 2 ? Math.round((d - 1) * 100) : -Math.round(100 / (d - 1));
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
// Remove the book's margin (power method): raise implied chances to k until they add up to 1
function fair(...odds) {
  const p = odds.map(o => 1 / dec(o)); let lo = .5, hi = 3;
  for (let i = 0; i < 40; i++) { const k = (lo + hi) / 2; p.reduce((s, x) => s + x ** k, 0) > 1 ? lo = k : hi = k; }
  return p.map(x => x ** lo);
}
// Typical spread of final margins and totals by sport (approximate).
// key: how strongly margins cluster on football numbers. direct: low-scoring, so compare identical lines only.
const SPORT = {NFL: {m: 13.4, t: 13.4, key: 1}, 'College football': {m: 15.5, t: 16, key: .5}, NBA: {m: 12.5, t: 18, key: 0},
  WNBA: {m: 11.5, t: 16, key: 0}, 'College basketball': {m: 10.5, t: 16.5, key: 0}};
const sportOf = g => SPORT[g.sp] || {direct: true};
// How often NFL games land on each margin, relative to a smooth bell curve (approximate)
const KEY = {0:.1,1:.7,2:.7,3:2.55,4:.85,5:.7,6:1.15,7:1.7,8:.8,9:.4,10:1.25,11:.6,12:.45,13:.75,14:1.4,17:1.4,20:1.2,21:1.2,24:1.2};
// [win, push, lose] when the result r is centred on mu and the bet wins if r + line > 0
function split(mu, line, sd, key) {
  let w = 0, p = 0, l = 0; const c = Math.round(mu);
  for (let r = c - 75; r <= c + 75; r++) {
    const f = Math.exp(-((r - mu) ** 2) / (2 * sd * sd)) * (key ? (KEY[Math.abs(r)] ?? .85) ** key : 1);
    r + line > 0 ? w += f : r + line === 0 ? p += f : l += f;
  }
  const t = w + p + l; return [w / t, p / t, l / t];
}
// Books post the same few lines and prices over and over, so each answer is worked out once
const memo = f => { const M = new Map(); return (...a) => { const k = a.join(); let v = M.get(k); if (v === undefined) M.set(k, v = f(...a)); return v } };
const solve = memo((prob, line, sd, key) => {
  // without key numbers only the half point matters: a whole-point shift in the line shifts the answer the same way
  if (!key && Math.abs(line) >= 1) { const f = line % 1; return solve(prob, f, sd, key) - (line - f) }
  let lo = -line - 25, hi = -line + 25;
  for (let i = 0; i < 28; i++) { const m = (lo + hi) / 2, [w, , l] = split(m, line, sd, key); w / (w + l) < prob ? lo = m : hi = m; }
  return (lo + hi) / 2;
});
const SIGNAL = {ex: 1.5, mo: 1};
const clip = x => Math.max(-1, Math.min(1, x));
function prepare(D) {
  for (const g of D.games) {
    const S = sportOf(g), one = (o, line, sd, key) => { const p = fair(o[1], o[2])[0]; return S.direct ? {line: o[0], p} : solve(p, line, sd, key); };
    g.mu = {
      spread: g.spread.map(o => o && one(o, o[0], S.m, S.key)),
      total: g.total.map(o => o && one(o, -o[0], S.t, 0)),
      ml: g.ml.map(o => o && fair(...o))
    };
  }
}
// -1..1 lean toward side 0 (away / over)
function lean(D, g, m) {
  const c = m === 'total' ? g.ou : g.ats, n = c[0] + c[1];
  const ex = n ? (c[0] - c[1]) / n * n / (n + 6) : 0;
  const s = D.splits.find(s => (s.sp || 'NFL') === g.sp && s.m === m && (s.t === g.a || s.t === g.h) && s.b != null && s.d != null);
  return {ex, mo: s ? clip((s.d - s.b) / 25) * (s.s ? -1 : 1) : 0};
}
// Price any bet against the other books: win/push/lose, EV per $1, break-even odds. null if nothing to compare with.
// The middle value, so one book that is out of date or first to move cannot drag the comparison
const mid = a => { const s = [...a].sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2 };
function price(D, g, m, side, line, odds, w, skip) {
  const S = sportOf(g), away = m === 'spread' && side ? -line : line;
  let M = g.mu[m].filter((x, i) => x != null && i !== skip), r;
  if (S.direct && m !== 'ml') M = M.filter(x => x.line === away);
  if (!M.length) return null;
  if (m === 'ml') { const P = M[0].map((_, s) => mid(M.map(x => x[s]))), p = P[side] / P.reduce((a, b) => a + b); r = [p, 0, 1 - p]; }
  else if (S.direct) { const p = mid(M.map(x => x.p)), q = side ? 1 - p : p; r = [q, 0, 1 - q]; }
  else if (m === 'spread') r = split(side ? -mid(M) : mid(M), line, S.m, S.key);
  else { r = split(mid(M), -line, S.t, 0); if (side) r = [r[2], r[1], r[0]]; }
  const L = side === 2 ? {ex: 0, mo: 0} : lean(D, g, m), sg = side ? -1 : 1, live = r[0] + r[2];
  const q = Math.max(.01, Math.min(.99, r[0] / live + sg * (L.ex * w.ex + L.mo * w.mo) / 100));
  const win = q * live, lose = live - win;
  return {n: M.length + (skip == null ? 0 : 1), g, m, side, line, odds, base: r[0] / live, q, win, push: r[1], lose, ev: win * (dec(odds) - 1) - lose, even: amer(1 + lose / win), ex: sg * L.ex, mo: sg * L.mo};
}
// How far one book's line sits from the average of the others. A big gap usually means news: one book has moved and the rest haven't, or it is out of date
const lineGap = (g, m, i) => { const v = m === 'ml' ? g.mu.ml.map(x => x && x[0]) : g[m].map(x => x && x[0]), o = v.filter((x, j) => x != null && j !== i); return o.length ? Math.abs(v[i] - mid(o)) : 0 };
const offLine = b => (b.gap || 0) >= ({ml: .035, total: 2, spread: 1.5}[b.m] ?? 1e9);
// Best offer at any book for each game, market and side
// Give a book's position in `only` to price that book alone
function bets(D, w = SIGNAL, only) {
  const out = [];
  for (const g of D.games) for (const m of ['spread', 'ml', 'total']) for (const side of [0, 1, 2]) {
    let best = null;
    g[m].forEach((o, i) => {
      if (!o || (only != null && i !== only) || (side === 2 && !(m === 'ml' && o.length > 2))) return;
      const line = m === 'ml' ? 0 : m === 'spread' ? (side ? -o[0] : o[0]) : o[0];
      const b = price(D, g, m, side, line, m === 'ml' ? o[side] : o[1 + side], w, i);
      if (!b) return; b.book = i; b.gap = lineGap(g, m, i); if (!best || b.ev > best.ev) best = b;
    });
    if (best) out.push(best);
  }
  return out;
}
// Props: a player's number is treated as a bell curve; spread as a share of the expected number (approximate)
const VARY = {points: .26, rebounds: .31, assists: .35, 'receiving yards': .42, 'rushing yards': .38, 'passing yards': .27, 'three-pointers': .55, receptions: .38};
const erf = x => { const t = 1 / (1 + .3275911 * Math.abs(x)), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x); return x < 0 ? -y : y };
const overChance = (mu, line, v) => .5 - .5 * erf((line - mu) / (v * mu * Math.SQRT2));
function propMid(o, v) { const p = fair(o[1], o[2])[0]; let lo = o[0] * .4, hi = o[0] * 2.2; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; overChance(m, o[0], v) < p ? lo = m : hi = m } return (lo + hi) / 2 }
function priceProp(D, p, side, line, odds, skip) {
  const v = VARY[p.k] ?? .4; p.mu ??= p.o.map(o => o && propMid(o, v));
  const M = p.mu.filter((x, i) => x != null && i !== skip); if (!M.length) return null;
  const over = overChance(mid(M), line, v), q = side ? 1 - over : over, push = 0;
  return {n: M.length + (skip == null ? 0 : 1), m: 'prop', prop: p, side, line, odds, q, win: q, push, lose: 1 - q, ev: q * (dec(odds) - 1) - (1 - q), even: amer(1 / q), mid: mid(M)};
}
function propBets(D, only) {
  const out = [];
  for (const p of D.props || []) {
    const g = D.games.find(g => g.sp === p.sp && g.k === p.g[0] && g.an === p.g[1]); if (!g) continue;
    for (const side of [0, 1]) {
      let best = null;
      p.o.forEach((o, i) => { if (!o || (only != null && i !== only)) return; const b = priceProp(D, p, side, o[0], o[1 + side], i); if (!b) return; b.g = g; b.book = i; if (!best || b.ev > best.ev) best = b });
      if (best) out.push(best);
    }
  }
  return out;
}
// Lock: best edge among bets priced by 5 or more books that should win at least half the time, with experts not leaning the other way
const picksOn = (D, b) => (D.backs || []).filter(p => p.sp === b.g.sp && p.m === b.m && p.d === b.g.k.slice(0, 10) && [b.g.a, b.g.h].includes(p.t));
const opposed = (D, b) => { const P = picksOn(D, b), y = P.filter(p => (b.m === 'total' ? p.s : p.t === b.g.h ? 1 : 0) === b.side).length; return P.length - y > y };
const lock = (L, D = {}) => L.filter(b => !opposed(D, b) && b.n >= 5 && b.q >= .5 && b.ev > .002 && b.ex >= 0 && !offLine(b)).sort((a, b) => b.ev - a.ev)[0] || null;
function label(D, b) {
  if (b.m === 'prop') return `${b.prop.n} ${b.side ? 'under' : 'over'} ${b.line} ${b.prop.k}`;
  const s = b.line > 0 ? '+' + b.line : b.line === 0 ? 'pick' : b.line, n = b.side ? b.g.hn : b.g.an;
  return b.side === 2 ? 'Draw' : b.m === 'ml' ? n + ' to win' : b.m === 'spread' ? n + ' ' + s : (b.side ? 'Under ' : 'Over ') + b.line;
}
if (typeof module !== 'undefined') module.exports = {opposed, offLine, propBets, priceProp, overChance, prepare, bets, lock, label, price, split, fair, solve};
