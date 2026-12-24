// Keeps score for the board itself. Every morning it writes down the top 10 and every bet priced at break-even or better, before the games start,
// using the same code the page runs (engine.js and js/board.js). Later it settles each one at $100. Nothing is ever removed or changed.
// board-log.json is the full record. board.json is the short version the page shows.
import vm from 'node:vm';
import { readFileSync, writeFileSync } from 'node:fs';
import { DAY, NOW, read } from './shared.mjs';
import { closing, espnGame, settle } from './settle.mjs';

const D = read('data.json', { games: [] }),
  L = read('board-log.json', { start: new Date(NOW).toISOString(), bets: [] }),
  et = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
let KAL = null;
try {
  KAL = process.env.KALSHI_FILE
    ? read(process.env.KALSHI_FILE, null)
    : await (
        await fetch('https://raw.githubusercontent.com/azjsmitty/edge-board/live/kalshi.json', {
          signal: AbortSignal.timeout(20000),
        })
      ).json();
} catch (e) {
  console.log('Kalshi prices did not load, so no player bets were logged this time');
}

export function openBoard(files) {
  const c = vm.createContext({ console, setTimeout, AbortSignal, fetch, IN: files });
  for (const f of ['engine.js', 'teams.js', 'js/board.js']) vm.runInContext(readFileSync(f, 'utf8'), c, { filename: f });
  vm.runInContext('D = IN.D; PP = IN.PP; KAL = IN.KAL; MD = IN.MD; if (IN.today?.up) news(IN.today); prepare(D);', c);
  return code => vm.runInContext(code, c);
}

// 1. Write down today's picks, once a day, as soon as today's prices are in
const day = et(NOW),
  fresh = Object.values(D.stamps || {}).some(s => et(s[1]) === day);
let added = 0;
if (fresh && !L.bets.some(b => b.d === day)) {
  const PP = read('players.json', null),
    run = openBoard({
      D: structuredClone(D),
      PP: PP?.rows ? PP : null,
      KAL,
      MD: read('model.json', null),
      today: read('today.json', null),
    });
  const rows = JSON.parse(
    run(`(() => {
      const et = t => new Date(t).toLocaleDateString('en-CA', {timeZone: 'America/New_York'});
      const G = live().filter(g => et(g.k) === '${day}'), S = new Set(G), A = bets(D).filter(b => S.has(b.g) && steady(b));
      const P = propPicks(G), ten = pickTen(A.concat(P)).map(r => r.b), rest = A.filter(b => b.ev >= 0 && !ten.includes(b)).concat(P.filter(b => !ten.includes(b)));
      return JSON.stringify(ten.concat(rest).map((b, i) => { const p = popular(b); return {
        id: b.g.id, sp: b.g.sp, k: b.g.k, g: match(b.g), p: b.m === 'prop' ? longName(b) : label(D, b), m: b.m, side: b.side, line: b.line, odds: Math.round(b.odds),
        book: b.kp ? 'Kalshi' : D.books[b.book], q: +b.q.toFixed(3), e: +b.ev.toFixed(4), n: i < ten.length ? i + 1 : 0, x: p.yes ? [p.yes.length, p.no.length] : null, w: p.score == null ? null : Math.round(p.score),
        three: b.g.ml.some(o => o && o.length === 3) ? 1 : undefined, ...(b.m === 'prop' ? {who: b.prop.n, pid: b.pid, stat: b.prop.k, own: +b.kp.own.toFixed(3), kq: +b.kp.m.toFixed(3)} : {})
      } }));
    })()`),
  );
  for (const r of rows) {
    const u = espnGame({ sp: r.sp, k: r.k, an: r.g.split(' at ')[0], hn: r.g.split(' at ')[1] });
    if (!u) continue;
    L.bets.push({ d: day, ...r, A: u.a, H: u.h, ev: u.id });
    added++;
  }
}

// 2. Settle what has finished and compare it with the closing price
let done = 0;
for (const b of L.bets) {
  if (!b.r && (await settle(b))) done++;
  if (b.r) await closing(b);
}

// 3. The short version for the page
const sum = B => {
  const G = B.filter(b => b.r && !b.void),
    n = r => G.filter(b => b.r === r).length,
    C = G.filter(b => b.c);
  return {
    n: B.length,
    w: n('W'),
    l: n('L'),
    p: n('P'),
    pl: Math.round(G.reduce((s, b) => s + b.pl, 0) * 100) / 100,
    say: G.length ? Math.round((G.reduce((s, b) => s + b.e, 0) / G.length) * 1000) / 10 : null,
    c: C.length
      ? [C.filter(b => b.c.v > 0).length, C.length, Math.round((C.reduce((s, b) => s + b.c.v, 0) / C.length) * 10) / 10]
      : null,
  };
};
const B = L.bets,
  good = b => b.e >= 0.03 && !['Premier League', 'MLS', 'Champions League'].includes(b.sp), // soccer is never called good
  liked = b => b.w != null && b.w > 50;
const monday = k => {
  const d = new Date(k + 'T12:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};
writeFileSync('board-log.json', JSON.stringify(L));
writeFileSync(
  'board.json',
  JSON.stringify({
    start: L.start,
    made: new Date(NOW).toISOString(),
    groups: {
      ten: sum(B.filter(b => b.n)),
      good: sum(B.filter(b => good(b) && b.m !== 'prop')),
      fair: sum(B.filter(b => !good(b) && b.e >= 0 && b.m !== 'prop')),
      prop: sum(B.filter(b => b.m === 'prop')),
      backed: sum(B.filter(b => b.e >= 0 && b.m !== 'prop' && liked(b))),
      against: sum(B.filter(b => b.e >= 0 && b.m !== 'prop' && b.w != null && !liked(b))),
    },
    weeks: [...new Set(B.map(b => monday(b.d)))]
      .sort()
      .reverse()
      .slice(0, 12)
      .map(w => [w, sum(B.filter(b => b.n && monday(b.d) === w))]),
    days: [...new Set(B.map(b => b.d))]
      .sort()
      .reverse()
      .slice(0, 4)
      .map(d => [
        d,
        B.filter(b => b.d === d && b.n).map(({ sp, g, p, odds, book, r, pl, s, got, void: v, e, k }) => ({
          sp,
          g,
          p,
          odds,
          book,
          r,
          pl,
          s,
          got,
          v,
          e,
          k,
        })),
      ]),
  }),
);
console.log(`Our picks: ${added} logged, ${done} settled, ${B.filter(b => !b.r).length} open, ${B.length} in all`);
