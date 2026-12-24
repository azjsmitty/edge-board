// The scorekeeper for Claude's pretend $100 bets. It does not choose anything: Claude writes the picks in claude-picks.json.
// This checks that each price was really on the board, locks the bet before the game starts, and settles it from the final score.
import {createRequire} from 'node:module';
import {writeFileSync} from 'node:fs';
import {DAY, NOW, read} from './shared.mjs';
const E = createRequire(import.meta.url)('./engine.js'), D = read('data.json', {games: []}), C = read('claude-picks.json', {bets: [], notes: []}), R = read('results.json', {}), Q = read('today.json', {up: {}}), P = read('mine.json', {start: new Date(NOW).toISOString(), bets: []});
const dec = o => o > 0 ? 1 + o / 100 : 1 - 100 / o, low = s => String(s).toLowerCase(), same = (x, y) => low(x).includes(low(y)) || low(y).includes(low(x));

let graded = 0; for (const b of P.bets) { if (b.r || new Date(b.k) > NOW) continue; const days = R[b.sp]?.days || {}, k0 = +new Date(b.k);
  for (const off of [0, -1, 1]) { const f = (days[new Date(k0 + off * DAY).toLocaleDateString('en-CA', {timeZone: 'America/New_York'})] || []).find(r => r[0] == b.A && r[1] == b.H || r[0] == b.H && r[1] == b.A); if (!f) continue;
    const [a, h] = f[0] == b.A ? [f[2], f[3]] : [f[3], f[2]], m = b.m === 'total' ? (a + h - b.line) * (b.side ? -1 : 1) : b.m === 'spread' ? (a - h) * (b.side ? -1 : 1) + b.line : b.side === 2 ? (a === h ? 1 : -1) : (a - h) * (b.side ? -1 : 1) || (b.three ? -1 : 0);
    b.r = m > 0 ? 'W' : m < 0 ? 'L' : 'P'; b.pl = b.r === 'W' ? Math.round((dec(b.odds) - 1) * 1e4) / 100 : b.r === 'L' ? -100 : 0; b.s = [a, h]; graded++; break }
  if (!b.r && NOW - k0 > 10 * DAY) { b.r = 'P'; b.pl = 0; b.void = 1 } }

// side: 0 away or over, 1 home or under, 2 draw. line is from the picked side's view, as a bettor reads it.
let n = 0; P.no = []; for (const c of C.bets || []) { if (P.bets.some(b => b.id === c.id && b.m === c.m)) continue; const no = why => { P.no.push([c.id, c.m, why]); console.log(`Not placed, ${c.id} ${c.m}: ${why}`) };
  const g = D.games.find(g => g.id === c.id), i = D.books.indexOf(c.book), at = g && +new Date(g.k); if (!g) { no('game is not on the board'); continue } if (at <= NOW) { no('game already started'); continue }
  const o = g[c.m]?.[i], line = !o ? null : c.m === 'ml' ? 0 : c.m === 'total' ? o[0] : c.side ? -o[0] : o[0], price = !o ? null : c.m === 'ml' ? o[c.side] : o[1 + c.side];
  if (!o || price !== c.odds || c.m !== 'ml' && line !== c.line) { no(`${c.book} shows ${line} at ${price}`); continue } if (!(c.conf > 0 && c.conf < 1) || !c.why) { no('needs a confidence and a reason'); continue }
  const u = (Q.up?.[g.sp] || []).find(u => Math.abs(new Date(u.k) - at) < DAY / 2 && same(u.an, g.an) && same(u.hn, g.hn)); if (!u) { no('could not be matched to a final score'); continue }
  P.bets.push({id: g.id, sp: g.sp, k: g.k, g: `${g.an} at ${g.hn}`, p: E.label(D, {g, m: c.m, side: c.side, line}), m: c.m, side: c.side, line, odds: price, book: c.book, q: c.conf, t: new Date(NOW).toISOString(), at: D.stamps[g.st || g.sp]?.[1], A: u.a, H: u.h, ...(g.ml.some(o => o?.length === 3) ? {three: 1} : {}), why: String(c.why).slice(0, 500)}); n++ }
P.notes = (C.notes || []).slice(0, 12); P.today = C.today || null;
const T = P.bets.filter(b => b.r); console.log(`Claude's bets: ${n} placed, ${graded} settled, ${P.bets.length - T.length} open, profit $${T.reduce((s, b) => s + b.pl, 0).toFixed(2)}`);
writeFileSync('mine.json', JSON.stringify(P));
