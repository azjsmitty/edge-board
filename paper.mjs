// The scorekeeper for Claude's pretend $100 bets. It does not choose anything: Claude writes the picks in claude-picks.json.
// This checks that each price was really on the board, locks the bet before the game starts, and settles it from the final score.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { DAY, NOW, read } from './shared.mjs';
import { DID, closing, nick, same, settle } from './settle.mjs';
const E = createRequire(import.meta.url)('./engine.js'),
  D = read('data.json', { games: [] }),
  C = read('claude-picks.json', { bets: [], notes: [] }),
  Q = read('today.json', { up: {} }),
  L = read('players.json', { who: {}, rows: [] }),
  P = read('mine.json', { start: new Date(NOW).toISOString(), bets: [] });
const NAME = {
  pts: 'points',
  reb: 'rebounds',
  ast: 'assists',
  tpm: 'threes',
  pra: 'points, rebounds and assists',
  pyd: 'passing yards',
  ptd: 'passing touchdowns',
  cmp: 'completions',
  att: 'pass attempts',
  carries: 'carries',
  ryd: 'rushing yards',
  rec: 'catches',
  rcy: 'receiving yards',
  td: 'touchdowns',
  sog: 'shots on goal',
  g: 'goals',
  as: 'assists',
  pt: 'points',
};
let graded = 0;
for (const b of P.bets) if (await settle(b)) graded++;
for (const b of P.bets) {
  b.ev ??= (Q.up?.[b.sp] || []).find(u => u.a === b.A && u.h === b.H && Math.abs(new Date(u.k) - new Date(b.k)) < DAY / 2)?.id;
  await closing(b);
}

let MB = null;
if ((C.bets || []).some(c => c.m === 'x'))
  try {
    MB = process.env.MORE_FILE
      ? read(process.env.MORE_FILE, null)
      : await (
          await fetch('https://raw.githubusercontent.com/azjsmitty/edge-board/live/more.json', {
            signal: AbortSignal.timeout(20000),
          })
        ).json();
  } catch (e) {
    console.log('The extra bets did not load');
  }
let KP = null;
if ((C.bets || []).some(c => c.m === 'prop' && !P.bets.some(b => b.id === c.id && b.who === c.who && b.stat === c.stat)))
  try {
    KP = process.env.KALSHI_FILE
      ? read(process.env.KALSHI_FILE, null)
      : await (
          await fetch('https://raw.githubusercontent.com/azjsmitty/edge-board/live/kalshi.json', {
            signal: AbortSignal.timeout(20000),
          })
        ).json();
  } catch (e) {
    console.log('Kalshi prices did not load');
  }
const kodds = c => {
  const n = Math.max(1, Math.round(100 / c)), // contracts for $100, with the fee rounded up to a cent
    d = 1 / (c + Math.ceil(7 * n * c * (1 - c) - 1e-7) / 100 / n);
  return Math.round(d >= 2 ? (d - 1) * 100 : -100 / (d - 1));
}; // Kalshi's price after its fee, as American odds
// side: 0 away or over, 1 home or under, 2 draw. line is from the picked side's view, as a bettor reads it.
let n = 0;
P.no = [];
for (const c of C.bets || []) {
  if (
    P.bets.some(
      b =>
        b.id === c.id &&
        b.m === c.m &&
        (c.m !== 'prop' || (b.who === c.who && b.stat === c.stat)) &&
        (c.m !== 'x' || (String(b.x) === String(c.x) && b.side === c.side)),
    )
  )
    continue;
  const no = why => {
    P.no.push([c.id, c.m, why]);
    console.log(`Not placed, ${c.id} ${c.m}: ${why}`);
  };
  if (c.m === 'x') {
    // halves, quarters, team totals, other sports and futures, at the price in more.json right now
    const e = MB?.ev?.find(e => e.id === c.id),
      r = e?.r.find(r => String(r.slice(0, 4)) === String(c.x)),
      kal = c.book === 'Kalshi',
      now = r && (kal ? (c.side ? r[5] : r[4]) : c.side ? r[8] : r[7]);
    if (!r) no('that bet is not listed now');
    else if (e.k && new Date(e.k) <= NOW) no('already started');
    else if (now == null || (kal ? Math.abs(now - c.cents / 100) > 0.0151 : now !== c.odds))
      no(`${c.book} shows ${now ?? 'no price'}`);
    else if (!(c.conf > 0 && c.conf < 1) || !c.why || !c.p) no('needs a name, a confidence and a reason');
    else {
      const g = e.t === 'part' && D.games.find(g => g.id === c.id),
        u =
          g &&
          (Q.up?.[g.sp] || []).find(
            u => Math.abs(new Date(u.k) - new Date(g.k)) < DAY / 2 && same(u.an, g.an) && same(u.hn, g.hn),
          );
      if (e.t === 'part' && !u) {
        no('could not be matched to a final score');
        continue;
      }
      P.bets.push({
        id: e.id,
        sp: e.sp,
        k: e.k || e.d + 'T23:00Z',
        g: e.t === 'field' ? e.n : e.t === 'part' ? `${e.a} at ${e.h}` : `${e.a} vs ${e.h}`,
        p: String(c.p).slice(0, 120),
        m: 'x',
        x: c.x,
        side: c.side,
        line: c.x[3],
        odds: kal ? kodds(now) : now,
        ...(kal ? { cents: Math.round(now * 100) } : {}),
        book: c.book,
        q: c.conf,
        t: new Date(NOW).toISOString(),
        at: MB.made,
        ...(u ? { A: u.a, H: u.h, ev: u.id } : {}),
        ...(e.t === 'field' ? { f: 1 } : e.t === 'match' ? { o: 1 } : {}),
        why: String(c.why).slice(0, 500),
      });
      n++;
    }
    continue;
  }
  const g = D.games.find(g => g.id === c.id),
    i = D.books.indexOf(c.book),
    at = g && +new Date(g.k);
  if (!g) {
    no('game is not on the board');
    continue;
  }
  if (at <= NOW) {
    no('game already started');
    continue;
  }
  if (c.m === 'prop') {
    const s = { carries: 'car' }[c.stat] || c.stat,
      r = L.rows.find(r => r[0] === g.id && r[3] === c.stat && nick(L.who[r[1]]?.[0]) === nick(c.who)),
      k = KP?.props?.find(p => p[0] === g.k && p[1] === g.a && nick(p[2]) === nick(c.who) && p[3] === s && p[4] === c.line),
      u = (Q.up?.[g.sp] || []).find(u => Math.abs(new Date(u.k) - at) < DAY / 2 && same(u.an, g.an) && same(u.hn, g.hn));
    if (!DID[g.sp]?.[c.stat] || !r || !u) {
      no('that player bet cannot be graded');
      continue;
    }
    if (!k) {
      no('Kalshi does not list that line now');
      continue;
    }
    const cost = c.side ? k[6] : k[5];
    if (cost == null || Math.abs(cost - c.cents / 100) > 0.0151) {
      no(`Kalshi shows ${cost == null ? 'no price' : Math.round(cost * 100) + ' cents'}`);
      continue;
    }
    if (!(c.conf > 0 && c.conf < 1) || !c.why) {
      no('needs a confidence and a reason');
      continue;
    }
    P.bets.push({
      id: g.id,
      sp: g.sp,
      k: g.k,
      g: `${g.an} at ${g.hn}`,
      p: `${c.who} ${c.side ? 'under' : 'over'} ${c.line} ${NAME[c.stat]}`,
      m: 'prop',
      who: c.who,
      pid: r[1],
      stat: c.stat,
      side: c.side,
      line: c.line,
      odds: kodds(cost),
      cents: Math.round(cost * 100),
      book: 'Kalshi',
      q: c.conf,
      t: new Date(NOW).toISOString(),
      at: KP.made,
      A: u.a,
      H: u.h,
      ev: u.id,
      why: String(c.why).slice(0, 500),
    });
    n++;
    continue;
  }
  const o = g[c.m]?.[i],
    line = !o ? null : c.m === 'ml' ? 0 : c.m === 'total' ? o[0] : c.side ? -o[0] : o[0],
    price = !o ? null : c.m === 'ml' ? o[c.side] : o[1 + c.side];
  if (!o || price !== c.odds || (c.m !== 'ml' && line !== c.line)) {
    no(`${c.book} shows ${line} at ${price}`);
    continue;
  }
  if (!(c.conf > 0 && c.conf < 1) || !c.why) {
    no('needs a confidence and a reason');
    continue;
  }
  const u = (Q.up?.[g.sp] || []).find(u => Math.abs(new Date(u.k) - at) < DAY / 2 && same(u.an, g.an) && same(u.hn, g.hn));
  if (!u) {
    no('could not be matched to a final score');
    continue;
  }
  P.bets.push({
    id: g.id,
    sp: g.sp,
    k: g.k,
    g: `${g.an} at ${g.hn}`,
    p: E.label(D, { g, m: c.m, side: c.side, line }),
    m: c.m,
    side: c.side,
    line,
    odds: price,
    book: c.book,
    q: c.conf,
    t: new Date(NOW).toISOString(),
    at: D.stamps[g.st || g.sp]?.[1],
    A: u.a,
    H: u.h,
    ev: u.id,
    ...(g.ml.some(o => o?.length === 3) ? { three: 1 } : {}),
    why: String(c.why).slice(0, 500),
  });
  n++;
}
P.notes = (C.notes || []).slice(0, 12);
P.today = C.today || null;
const T = P.bets.filter(b => b.r);
console.log(
  `Claude's bets: ${n} placed, ${graded} settled, ${P.bets.length - T.length} open, profit $${T.reduce((s, b) => s + b.pl, 0).toFixed(2)}`,
);
writeFileSync('mine.json', JSON.stringify(P));
