// Player projections from this season's box scores: how much he plays, how much he produces, who he faces and who is missing beside him.
import {writeFileSync} from 'node:fs';
import {DAY, NOW, read, goneFrom} from './shared.mjs';
const X = read('stats.json', {games: {}, names: {}}), Q = read('today.json', {rosters: {}, inj: {}, up: {}}), M = read('model.json', {games: {}}), D = read('data.json', {games: []}), P = read('players.json', {log: []}), gone = goneFrom(Q);
const S = {
  NBA: {half: 40, skip: 20, stats: {pts: p => p[3], reb: p => p[4], ast: p => p[5], tpm: p => p[6]}, show: {pts: 6, reb: 2.5, ast: 1.8, tpm: .7}},
  NFL: {half: 120, skip: 18, stats: {pyd: p => p[3], ryd: p => p[9] || 0, rcy: p => p[12] || 0, rec: p => p[11] || 0, td: p => (p[10] || 0) + (p[13] || 0)}, show: {pyd: 100, ryd: 12, rcy: 12, rec: 1.3, td: .15}},
  NHL: {half: 30, skip: 20, stats: {sog: p => p[4] || 0, pt: p => p[2] + p[3], g: p => p[2], as: p => p[3]}, show: {sog: 1.3, pt: .35, g: .15, as: .25}}
};
const role = (s, p) => s === 'pyd' ? p[1] >= 8 : s === 'ryd' ? (p[8] || 0) >= 4 : s === 'td' ? (p[8] || 0) + (p[14] || 0) >= 4 : (p[14] || 0) >= 2; // NFL: games where he really had that job
const mins = {NBA: p => p[2], NHL: p => p[1] / 60, NFL: () => 1}, clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Everything known from a set of past games
function learn(sp, G, now) {
  const c = S[sp], pl = {}, op = {}, lg = {w: 0, m: 0, n: 0}, tm = {}, own = {}, by = {};
  for (const g of G) { const w = .5 ** ((now - g.t) / DAY / c.half); for (const [t, L, v] of [[g.a, g.pa, g.h], [g.h, g.ph, g.a]]) { const O = op[v] ??= {w: 0}, Z = tm[t] ??= [0, 0], N = own[t] ??= {w: 0}; O.w += w; N.w += w; lg.w += w;
    for (const p of L) { if (sp === 'NHL' && p[1] < 0) continue; const q = pl[p[0]] ??= {w: 0, m: 0, H: []}, m = mins[sp](p); q.w += w; q.m += w * m; q.H.push([w, p]); q.last = g.t; q.t = t; lg.m += w * m; lg.n += w; if (sp === 'NBA') { Z[0] += p[3]; Z[1] += p[2] }
      for (const s in c.stats) { const x = w * c.stats[s](p); q[s] = (q[s] || 0) + x; O[s] = (O[s] || 0) + x; N[s] = (N[s] || 0) + x; lg[s] = (lg[s] || 0) + x } } } }
  for (const id in pl) (by[pl[id].t] ??= []).push(id); return {pl, op, lg, tm, own, by};
}
const LOAD = {ryd: .25, rcy: .25, rec: 0, td: 0}; // measured on past games: backups gain less than a full share
const HOLD = {NBA: 20, sog: 60, g: 250, as: 200, pt: 200};
function team(sp, K, t, ids) { // NBA: minutes and shots left behind by missing teammates go to the others
  const mp = id => { const q = K.pl[id]; return q ? (q.m + .4 * K.lg.m / K.lg.n) / (q.w + .4) : 0 }; 
  if (sp === 'NFL') { const more = {}, lost = {}, here = new Set(ids.map(Number)), O = K.own[t]; if (O?.w) for (const s in LOAD) { let out = 0, top = .28; for (const id of K.by[t] || []) { const q = K.pl[id], x = q[s] / O.w / (O[s] / O.w || 1); if (q.t === t && !here.has(+id) && x > .15) { out += x; if (x > top) { top = x; lost[s] = id } } } more[s] = 1 + LOAD[s] * Math.min(.6, out) / (1 - Math.min(.6, out)) } return {mp, more, lost} } // a missing starter's work goes to the others
  if (sp !== 'NBA') return {mp};
  const L = [...ids].sort((a, b) => mp(b) - mp(a)).slice(0, 11), all = L.reduce((s, id) => s + mp(id), 0) || 240, r = L.reduce((s, id) => { const q = K.pl[id]; return s + (q?.m ? mp(id) * q.pts / q.m : 0) }, 0) / all, z = K.tm[t];
  return {mp, in: new Set(L.map(Number)), more: clamp((240 / all) ** .7, .8, 1.25), load: z?.[1] && r ? clamp((z[0] / z[1] / r) ** .5, .85, 1.25) : 1};
}
function guess(sp, K, id, s, opp, T) {
  const q = K.pl[id], f = S[sp].stats[s], {lg, op} = K, H = sp === 'NFL' ? q.H.filter(([, p]) => role(s, p)) : q.H; if (!H.length) return null;
  const O = op[opp], hold = sp === 'NFL' ? 8 : 25, vs = O && s !== 'pyd' ? clamp((O[s] + hold * lg[s] / lg.w) / (O.w + hold) / (lg[s] / lg.w), .75, 1.3) : 1;
  if (sp === 'NFL') { const L = s === 'pyd' ? H : q.H, w = L.reduce((a, [x]) => a + x, 0); return L.reduce((a, [x, p]) => a + x * f(p), 0) / w * vs * (T.more?.[s] || 1) }
  const m = T.mp(id), k = HOLD[sp] || HOLD[s], rate = (q[s] + k * lg[s] / lg.m) / (q.m + k); return Math.min(39, m * (T.more || 1)) * rate * vs * (s === 'reb' ? 1 : T.load || 1);
}
const ready = {NBA: 5, NFL: 3, NHL: 6}, can = (sp, q, s) => q && q.H.length >= ready[sp] && (sp !== 'NFL' || q.H.filter(([, p]) => role(s, p)).length >= q.H.length / 2);
// Chance of beating a line. Counts and yards both spread out in step with their size, so one number per stat sets the spread.
export function over(mu, line, v) { if (mu <= 0) return 0; v = Math.max(1.02, v); const r = mu / (v - 1), b = 1 - 1 / v; let p = Math.exp(-r * Math.log(v)), s = 0; for (let k = 0; k <= line; k++) { s += p; p *= (k + r) / (k + 1) * b } return Math.max(0, 1 - s) }

const out = {made: new Date(NOW).toISOString(), who: {}, rows: [], v: {}, test: {}, log: P.log || []};
for (const sp of Object.keys(S)) { const c = S[sp], G = Object.values(X.games[sp]?.box || {}).map(b => ({...b, t: +new Date(b.d + 'T23:00Z'), pa: b.r.find(r => r[0] === b.a)?.[1], ph: b.r.find(r => r[0] === b.h)?.[1]})).filter(g => g.pa && g.ph).sort((a, b) => a.t - b.t); if (G.length < 100) continue; try {
  // Test: each past day projected only from the days before it, next to a plain season average
  const days = [...new Set(G.map(g => g.t))], T = {}; for (const s in c.stats) T[s] = [];
  for (const t of days.slice(c.skip)) { const K = learn(sp, G.filter(g => g.t < t), t); for (const g of G.filter(g => g.t === t)) for (const [me, L, opp] of [[g.a, g.pa, g.h], [g.h, g.ph, g.a]]) { const B = team(sp, K, me, L.map(p => p[0])); for (const p of L) { const q = K.pl[p[0]]; if (sp === 'NHL' && p[1] < 0) continue; for (const s in c.stats) if (can(sp, q, s) && (sp !== 'NFL' || s !== 'pyd' || p[1] >= 8)) { const mu = guess(sp, K, p[0], s, opp, B); if (mu >= c.show[s]) T[s].push([mu, q.H.reduce((a, [, x]) => a + c.stats[s](x), 0) / q.H.length, c.stats[s](p)]) } } } }
  out.v[sp] = {}; const te = out.test[sp] = {};
  for (const s in T) { const L = T[s]; if (L.length < 60) continue; const av = f => L.reduce((a, x) => a + f(x), 0) / L.length, v = out.v[sp][s] = +Math.max(1.02, av(x => (x[2] - x[0]) ** 2) / av(x => x[0])).toFixed(2); let n = 0, hit = 0, say = 0;
    for (const [mu, , y] of L) for (const f of [.6, .8, 1.2, 1.5]) { const line = Math.floor(mu * f) + .5, p = over(mu, line, v), q = Math.max(p, 1 - p); if (q >= .6 && q < .8) { n++; say += q; hit += (y > line) === (p > .5) } }
    te[s] = {n: L.length, miss: +av(x => Math.abs(x[2] - x[0])).toFixed(2), avg: +av(x => Math.abs(x[2] - x[1])).toFixed(2), lean: +av(x => x[0] - x[2]).toFixed(2), say: +(say / n).toFixed(3), hit: +(hit / n).toFixed(3)} }
  const K = learn(sp, G, NOW), U = Q.up[sp] || []; let n = 0;
  for (const g of D.games) { if (g.sp !== sp || new Date(g.k) < NOW) continue; const tail = x => String(x).toLowerCase(), u = U.find(u => Math.abs(new Date(u.k) - new Date(g.k)) < DAY / 2 && tail(u.an).endsWith(tail(g.a)) && tail(u.hn).endsWith(tail(g.h))); if (!u) continue; const y = M.games[g.id]?.y || {}, w = !u.in && u.w, rain = w ? 1 - (w[2] > .05 && (w[4] ?? 100) >= 50 ? .07 : 0) - .006 * clamp(w[1] - 8, 0, 12) : 1; // passing in past wet games ran about 10% under normal, so it is cut by a little less
    for (const [i, me, opp] of [[0, u.a, u.h], [1, u.h, u.a]]) { const R = (Q.rosters[sp]?.[me] || []).filter(id => !gone(sp, id, u.k)), B = team(sp, K, me, R), qb = y[i ? 'h' : 'a']?.id;
      for (const id of R) { const q = K.pl[id]; if (!q || NOW - q.last > {NBA: 45, NFL: 30, NHL: 25}[sp] * DAY || B.in && !B.in.has(+id)) continue; for (const s in c.stats) { if (!out.v[sp][s] || !can(sp, q, s) || s === 'pyd' && qb && id !== qb || sp === 'NFL' && X.names[id]?.[1] === 'QB' && qb && id !== qb) continue; const mu = guess(sp, K, id, s, opp, B) * (sp === 'NFL' && /pyd|rcy/.test(s) ? rain : 1); if (!(mu >= c.show[s])) continue;
        const f = c.stats[s], H = q.H.map(([, p]) => f(p)), five = H.slice(-5), j = Q.inj[sp]?.[id]; out.who[id] ??= [X.names[id]?.[0] || '?', X.names[id]?.[1] || '', ...(j && j[0] !== 'Active' ? [j[0]] : [])]; out.rows.push([g.id, id, i, s, +mu.toFixed(2), +(H.reduce((a, b) => a + b, 0) / H.length).toFixed(1), +(five.reduce((a, b) => a + b, 0) / five.length).toFixed(1), ...(B.lost?.[s] && gone(sp, B.lost[s], u.k) ? [X.names[B.lost[s]]?.[0]] : [])]); n++ } } } }
  // Grade earlier projections against what happened
  for (const l of out.log) if (l[0] === sp && l[7] == null) for (const b of G) if (b.d === l[1]) { const p = [...b.pa, ...b.ph].find(p => p[0] === l[2]); if (p) l[7] = c.stats[l[3]](p) > l[4] ? 1 : 0 }
  console.log(`${sp}: ${n} player projections. ${JSON.stringify(te)} ${JSON.stringify(out.v[sp])}`);
} catch (e) { console.error(`${sp} players: ${e.stack}`) } }

// Log today's projections beside Kalshi's price, one line per player and stat, before the games start
const nick = s => String(s).toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').replace(/ (jr|sr|ii|iii|iv)$/, '').trim();
try { const r = await fetch(process.env.KALSHI_URL || 'https://raw.githubusercontent.com/azjsmitty/edge-board/live/kalshi.json', {signal: AbortSignal.timeout(20000)}), L = (await r.json()).props || [], best = {}; let n = 0;
  for (const [k, a, who, s, line, yes, no] of L) { if (yes == null || no == null || yes + no > 1.12) continue; const m = (yes + 1 - no) / 2, key = k + a + nick(who) + s; if (!best[key] || Math.abs(m - .5) < Math.abs(best[key][3] - .5)) best[key] = [nick(who), s, line, m, k, a] }
  const names = {}; for (const w in out.who) names[w] = nick(out.who[w][0]);
  for (const [w, s, line, m, k, a] of Object.values(best)) { const g = D.games.find(g => g.k === k && g.a === a); if (!g || new Date(k) - NOW > 20 * 36e5) continue; const x = out.rows.find(x => x[0] === g.id && x[3] === s && names[x[1]] === w); if (!x || out.log.some(l => l[1] === k.slice(0, 10) && l[2] === x[1] && l[3] === s)) continue; out.log.push([g.sp, k.slice(0, 10), x[1], s, line, +over(x[4], line, out.v[g.sp][s]).toFixed(3), +m.toFixed(3), null]); n++ }
  console.log(`${Object.keys(best).length} Kalshi player lines, ${n} logged`) } catch (e) { console.error('Kalshi player lines: ' + e.message) }
out.log = out.log.filter(l => l[7] != null || NOW - new Date(l[1]) < 8 * DAY).slice(-3000);
writeFileSync('players.json', JSON.stringify(out));
