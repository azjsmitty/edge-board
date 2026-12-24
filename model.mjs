// Edge board's own projections. Rates every team's scoring and defense from this season's finals (ESPN's public scoreboards,
// no key or credits), projects each game on the board, and tests itself on past games it had not seen yet.
import {readFileSync, writeFileSync} from 'node:fs';
const DAY = 864e5, NOW = Date.now(), BASE = process.env.ESPN_BASE || 'https://site.api.espn.com/apis/site/v2/sports/';
// from: first day of the season (month-day). half: days until a result counts half. pull: games of average added to every team. goals: low scoring
const S = {
  NBA: {p: 'basketball/nba', from: '10-19', half: 60, pull: 10, warm: 150},
  NFL: {p: 'football/nfl', from: '09-03', half: 150, pull: 3, warm: 80},
  NHL: {p: 'hockey/nhl', from: '10-01', half: 200, pull: 3, warm: 200, goals: 1},
  'College football': {p: 'football/college-football', q: '&groups=80&limit=300', from: '08-22', half: 60, pull: 0.7, warm: 350},
  'College basketball': {p: 'basketball/mens-college-basketball', q: '&groups=50&limit=400', from: '11-01', half: 60, pull: 3.5, warm: 900},
  'Premier League': {p: 'soccer/eng.1', from: '08-08', half: 300, pull: 8, warm: 70, goals: 1}
};
const read = (f, d) => { try { return JSON.parse(readFileSync(f, 'utf8')) } catch { return d } };
const D = read('data.json', {games: []}), C = read('results.json', {}), P = read('model.json', {log: []});
const et = t => new Date(t).toLocaleDateString('en-CA', {timeZone: 'America/New_York'}), num = s => s.replace(/-/g, '');
async function pull(sp, day) {
  for (let i = 0; i < 3; i++) try {
    const r = await fetch(`${BASE}${S[sp].p}/scoreboard?dates=${num(day)}${S[sp].q || ''}`, {signal: AbortSignal.timeout(20000)}); if (!r.ok) throw Error(r.status);
    return ((await r.json()).events || []).map(e => { const c = e.competitions[0], T = w => c.competitors.find(x => x.homeAway === w), a = T('away'), h = T('home');
      return {k: e.date, type: e.season?.type, done: !!e.status?.type?.completed, off: /postponed|canceled|cancelled/i.test(e.status?.type?.name || ''), neutral: !!c.neutralSite, a: a.team, h: h.team, as: +a.score, hs: +h.score} });
  } catch (e) { if (i === 2) throw Error(`${sp} ${day}: ${e.message}`); await new Promise(r => setTimeout(r, 800 * (i + 1))) }
}
async function each(list, n, f) { let i = 0; await Promise.all(Array.from({length: n}, async () => { while (i < list.length) await f(list[i++]) })) }

// Team ratings: points scored = league average + own attack - opponent's defense + half the home edge, recent games counting more
function fit(G, now, c) {
  const W = G.map(g => .5 ** ((now - g.t) / DAY / c.half)), sw = W.reduce((a, b) => a + b, 0); let mu = 0, home = 0, hw = 0;
  G.forEach((g, i) => { mu += W[i] * (g.as + g.hs) / 2; if (!g.n) { home += W[i] * (g.hs - g.as); hw += W[i] } }); mu /= sw; home = hw ? home / hw : 0;
  const A = {}, B = {}, by = {}; G.forEach((g, i) => { (by[g.a] ??= []).push([i, 0]); (by[g.h] ??= []).push([i, 1]) }); for (const t in by) A[t] = B[t] = 0;
  for (let it = 0; it < 25; it++) for (const t in by) {
    let x = 0, y = 0, w = 0; for (const [i, h] of by[t]) { const g = G[i], e = g.n ? 0 : home / 2 * (h ? 1 : -1), o = h ? g.a : g.h, us = h ? g.hs : g.as, them = h ? g.as : g.hs; x += W[i] * (us - mu - e + B[o]); y += W[i] * (mu - e + A[o] - them); w += W[i] }
    A[t] = x / (w + c.pull); B[t] = y / (w + c.pull);
  }
  return (a, h, n) => { const e = n ? 0 : home / 2; return [mu + (A[a] || 0) - (B[h] || 0) - e, mu + (A[h] || 0) - (B[a] || 0) + e] };
}
const cdf = z => { const t = 1 / (1 + .2316419 * Math.abs(z)), d = .3989423 * Math.exp(-z * z / 2), p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p };
function awayWin(a, h, sd) { // low-scoring sports: every score from 0-0 to 14-14
  if (sd) return cdf((a - h) / sd); const q = l => { const o = [Math.exp(-l)]; for (let i = 1; i < 15; i++) o.push(o[i - 1] * l / i); return o }, x = q(Math.max(.2, a)), y = q(Math.max(.2, h)); let w = 0, t = 0;
  for (let i = 0; i < 15; i++) for (let j = 0; j < 15; j++) { const p = x[i] * y[j]; if (i > j) w += p; else if (i === j) t += p } return [w, t];
}
const nm = s => String(s || '').toLowerCase().replace(/&/g, 'and').normalize('NFD').replace(/[^a-z0-9 ]/g, '').trim(), is = (t, n) => [t.displayName, t.name, t.shortDisplayName, t.location].some(x => nm(x) === nm(n)) || nm(t.displayName).startsWith(nm(n) + ' ') || nm(n).startsWith(nm(t.displayName) + ' ');
const out = {made: new Date(NOW).toISOString(), games: {}, test: {}, log: P.log || []};

for (const sp of new Set(D.games.map(g => g.sp))) { const c = S[sp]; if (!c) continue; try {
  const y = +et(NOW).slice(0, 4), start = `${et(NOW).slice(5) >= c.from ? y : y - 1}-${c.from}`, X = C[sp]?.start === start ? C[sp] : {start, days: {}}; C[sp] = X;
  const need = []; for (let t = +new Date(start + 'T17:00Z'); et(t) <= et(NOW); t += DAY) if (!X.days[et(t)]) need.push(et(t));
  await each(need, 5, async d => { const E = await pull(sp, d), ok = E.every(e => e.done || e.off), R = E.filter(e => e.done && e.type !== 1 && Number.isFinite(e.as + e.hs)).map(e => [e.a.id, e.h.id, e.as, e.hs, e.neutral ? 1 : 0]); if (ok && d < et(NOW)) X.days[d] = R; else (X.fresh ??= {})[d] = R });
  const cnt = {}, all = Object.entries({...X.days, ...X.fresh}).sort((a, b) => a[0] < b[0] ? -1 : 1).flatMap(([d, R]) => R.map(r => ({d, t: +new Date(d + 'T23:00Z'), a: r[0], h: r[1], as: r[2], hs: r[3], n: r[4]}))); delete X.fresh;
  for (const g of all) { cnt[g.a] = (cnt[g.a] || 0) + 1; cnt[g.h] = (cnt[g.h] || 0) + 1 }
  if (sp.startsWith('College')) for (const g of all) for (const s of ['a', 'h']) if (cnt[g[s]] < 4) g[s] = 'small'; // schools from lower divisions are one team
  // Honest test: go through the season day by day, projecting each day from earlier days only
  const T = []; let at = 0; while (at < all.length) { let to = at; while (to < all.length && all[to].d === all[at].d) to++; if (at >= c.warm) { const f = fit(all.slice(0, at), all[at].t, c); for (const g of all.slice(at, to)) { const [a, h] = f(g.a, g.h, g.n); T.push([a - h, g.as - g.hs, a + h, g.as + g.hs, a, h]) } } at = to }
  if (T.length < 40) { console.log(`${sp}: only ${T.length} test games, so no projections yet`); continue }
  const avg = f => T.reduce((s, x) => s + f(x), 0) / T.length, bt = avg(x => x[2]), at2 = avg(x => x[3]);
  const slope = Math.max(.3, Math.min(1.15, avg(x => x[0] * x[1]) / avg(x => x[0] ** 2))), tsl = Math.max(0, Math.min(1, avg(x => (x[2] - bt) * (x[3] - at2)) / avg(x => (x[2] - bt) ** 2))); // how far the projections should be pulled in
  const fix = (a, h) => { const m = (a - h) * slope, t = at2 + (a + h - bt) * tsl; return [(t + m) / 2, (t - m) / 2] };
  const sd = Math.sqrt(avg(x => (x[1] - x[0] * slope) ** 2)), st = Math.sqrt(avg(x => (x[3] - at2 - (x[2] - bt) * tsl) ** 2)), dec = T.filter(x => x[1]);
  out.test[sp] = {n: T.length, win: Math.round(dec.filter(x => x[0] > 0 === x[1] > 0).length / dec.length * 1000) / 1000, home: Math.round(dec.filter(x => x[1] < 0).length / dec.length * 1000) / 1000, miss: Math.round(avg(x => Math.abs(x[1] - x[0] * slope)) * 10) / 10, sd: +sd.toFixed(2), st: +st.toFixed(2), ...(c.goals ? {goals: 1} : {})};
  const f = fit(all, NOW, c), G = D.games.filter(g => g.sp === sp && new Date(g.k) > NOW), UP = {}; await each([...new Set(G.map(g => g.k.slice(0, 10)))], 4, async d => { UP[d] = await pull(sp, d) });
  let hit = 0; for (const g of G) {
    const e = UP[g.k.slice(0, 10)].find(e => is(e.a, g.an) && is(e.h, g.hn) || is(e.a, g.hn) && is(e.h, g.an) && e.neutral); if (!e) continue; const flip = !is(e.a, g.an), A = (flip ? e.h : e.a).id, H = (flip ? e.a : e.h).id; if (Math.min(cnt[A] || 0, cnt[H] || 0) < 5) continue;
    const [a, h] = fix(...f(A, H, e.neutral)), w = awayWin(a, h, c.goals ? 0 : sd); hit++;
    out.games[g.id] = {a: +a.toFixed(1), h: +h.toFixed(1), w: +(c.goals ? sp === 'NHL' ? w[0] + w[1] / 2 : w[0] : w).toFixed(3), ...(c.goals && sp !== 'NHL' ? {d: +w[1].toFixed(3)} : {}), ...(e.neutral ? {n: 1} : {})};
    // Log each game once, on its own day, so the record is made before the game is played
    if (new Date(g.k) - NOW < 20 * 36e5 && !out.log.some(l => l.id === g.id)) { const L = g.spread.filter(Boolean).map(o => o[0]).sort((x, y) => x - y), l = L[L.length >> 1] ?? null, p = out.games[g.id]; out.log.push({id: g.id, sp, d: g.k.slice(0, 10), A, H, w: p.w, l, ...(l != null && !c.goals && Math.abs(p.a - p.h + l) >= 1 ? {s: p.a - p.h + l > 0 ? 0 : 1} : {})}) }
  }
  for (const l of out.log) if (l.sp === sp && l.r == null) { const g = all.find(g => g.d === l.d && (g.a === l.A && g.h === l.H || g.a === l.H && g.h === l.A)); if (g) { const m = (g.as - g.hs) * (g.a === l.A ? 1 : -1); l.r = m === 0 ? 0 : (m > 0) === (l.w > .5) ? 1 : -1; if (l.s != null) l.c = Math.sign((m + l.l) * (l.s ? -1 : 1)) } }
  console.log(`${sp}: ${all.length} results, ${need.length} days fetched, ${hit} of ${G.length} games projected. Test: ${JSON.stringify(out.test[sp])} slope ${slope.toFixed(2)} total ${tsl.toFixed(2)}`);
} catch (e) { console.error(`${sp}: ${e.message}`); for (const g of D.games) if (g.sp === sp && P.games?.[g.id]) out.games[g.id] = P.games[g.id]; if (P.test?.[sp]) out.test[sp] = P.test[sp] } }
out.log = out.log.slice(-600);
writeFileSync('results.json', JSON.stringify(C)); writeFileSync('model.json', JSON.stringify(out));
