// Claude's pretend bets: $100 on each, placed at the best real price on the board and graded from final scores. No money is involved.
// Win chance = the sportsbooks' true odds, moved a quarter of the way to our projection (2 points at most, since a big gap usually means we are missing news), plus a small nudge from expert picks.
// A bet needs at least 2% value on that number. One bet per game, never changed or removed after it is placed.
import {createRequire} from 'node:module';
import {writeFileSync} from 'node:fs';
import {DAY, NOW, read} from './shared.mjs';
const E = createRequire(import.meta.url)('./engine.js'), D = read('data.json', {games: []}), M = read('model.json', {games: {}, test: {}}), R = read('results.json', {}), Q = read('today.json', {up: {}}), P = read('mine.json', {start: new Date(NOW).toISOString(), bets: []}), AGE = (+process.env.PRICE_HOURS || 3) * 36e5;
E.prepare(D);
const cdf = z => { const t = 1 / (1 + .2316419 * Math.abs(z)), d = .3989423 * Math.exp(-z * z / 2), p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p }, poisson = l => { const o = [Math.exp(-l)]; for (let i = 1; i < 15; i++) o.push(o[i - 1] * l / i); return o };
const dec = o => o > 0 ? 1 + o / 100 : 1 - 100 / o, low = s => String(s).toLowerCase();
const market = g => { const v = g.ml.filter(Boolean).map(o => { const i = o.map(x => 1 / dec(x)); return i[0] / i.reduce((a, b) => a + b, 0) }).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : null };
const solid = {}; for (const sp of Object.keys(M.test)) { const v = D.games.filter(g => g.sp === sp && M.games[g.id] && market(g) != null).map(g => Math.abs(M.games[g.id].w - market(g))); solid[sp] = v.length >= 3 && v.reduce((a, b) => a + b, 0) / v.length <= .07 }
function ours(b) { const p = solid[b.g.sp] && M.games[b.g.id], t = M.test[b.g.sp]; if (!p) return null; if (b.m === 'ml') return b.side === 2 ? null : b.side ? 1 - p.w - (p.d || 0) : p.w; const s = b.m === 'spread', v = b.side ? -1 : 1;
  if (!t.goals) return s ? cdf(((p.a - p.h) * v + b.line) / t.sd) : cdf((p.a + p.h - b.line) * v / t.st); const x = poisson(p.a), y = poisson(p.h); let w = 0, l = 0; for (let i = 0; i < 15; i++) for (let j = 0; j < 15; j++) { const d = s ? (i - j) * v + b.line : (i + j - b.line) * v; if (d > 0) w += x[i] * y[j]; else if (d < 0) l += x[i] * y[j] } return w / (w + l) }
const pc = x => (x * 100).toFixed(0) + '%', sg = o => (o > 0 ? '+' : '') + o;

// Grade first
let graded = 0; for (const b of P.bets) { if (b.r || new Date(b.k) > NOW) continue; const days = R[b.sp]?.days || {}, k0 = +new Date(b.k);
  for (const off of [0, -1, 1]) { const f = (days[new Date(k0 + off * DAY).toLocaleDateString('en-CA', {timeZone: 'America/New_York'})] || []).find(r => r[0] == b.A && r[1] == b.H || r[0] == b.H && r[1] == b.A); if (!f) continue;
    const [a, h] = f[0] == b.A ? [f[2], f[3]] : [f[3], f[2]], m = b.m === 'total' ? (a + h - b.line) * (b.side ? -1 : 1) : b.m === 'spread' ? (a - h) * (b.side ? -1 : 1) + b.line : b.side === 2 ? (a === h ? 1 : -1) : (a - h) * (b.side ? -1 : 1) || (b.three ? -1 : 0);
    b.r = m > 0 ? 'W' : m < 0 ? 'L' : 'P'; b.pl = b.r === 'W' ? Math.round((dec(b.odds) - 1) * 1e4) / 100 : b.r === 'L' ? -100 : 0; b.s = [a, h]; graded++; break }
  if (!b.r && NOW - k0 > 10 * DAY) { b.r = 'P'; b.pl = 0; b.void = 1 } }

// Then look for new ones, only while the odds are fresh
const L = []; for (const b of E.bets(D)) { const g = b.g, st = D.stamps[g.st || g.sp]?.[1], at = +new Date(g.k); if (!st || NOW - new Date(st) > AGE || at - NOW < 6e5 || at - NOW > 5 * DAY || b.n < 5 || Math.abs(b.odds) > 400 || E.offLine(b) || E.opposed(D, b) || P.bets.some(x => x.id === g.id)) continue;
  const o = ours(b), n = g.ats[0] + g.ats[1], ex = b.m !== 'total' && n >= 6 && b.side < 2 ? g.ats[b.side] / n : null, q = Math.min(.97, b.q + (o == null ? 0 : Math.max(-.08, Math.min(.08, o - b.q)) * .25) + (ex == null ? 0 : (ex - .5) * .04)), push = b.push || 0, ev = (1 - push) * (q * dec(b.odds) - 1);
  if (ev < .02) continue; const u = (Q.up?.[g.sp] || []).find(u => Math.abs(new Date(u.k) - at) < DAY / 2 && (low(u.an).includes(low(g.an)) || low(g.an).includes(low(u.an))) && (low(u.hn).includes(low(g.hn)) || low(g.hn).includes(low(u.hn)))); if (!u) continue; // without ESPN's team numbers it could not be graded
  L.push({ev, b: {id: g.id, sp: g.sp, k: g.k, g: `${g.an} at ${g.hn}`, p: E.label(D, b), m: b.m, side: b.side, line: b.line ?? 0, odds: b.odds, book: D.books[b.book], q: +q.toFixed(3), ev: +(ev * 100).toFixed(1), t: new Date(NOW).toISOString(), at: st, A: u.a, H: u.h, ...(g.ml.some(o => o?.length === 3) ? {three: 1} : {}),
    why: `The sportsbooks’ real odds come to ${pc(b.q)}` + (o == null ? '' : `, our projection says ${pc(o)}`) + (ex == null ? '' : `, and experts are ${g.ats[b.side]}-${g.ats[1 - b.side]} on this side against the spread`) + `. I make it ${pc(q)}, and ${sg(b.odds)} only needs ${pc(1 / dec(b.odds))}.`}}) }
L.sort((x, y) => y.ev - x.ev); let n = 0; for (const x of L) { if (n >= 8) break; if (P.bets.some(b => b.id === x.b.id)) continue; P.bets.push(x.b); n++; console.log('New: ' + x.b.p + ' ' + sg(x.b.odds) + ' ' + x.b.book + ', value ' + x.b.ev + '%. ' + x.b.why) }
const T = P.bets.filter(b => b.r); console.log(`Paper bets: ${n} new, ${graded} graded, ${P.bets.length - T.length} open, profit $${T.reduce((s, b) => s + b.pl, 0).toFixed(2)}`);
writeFileSync('mine.json', JSON.stringify(P));
