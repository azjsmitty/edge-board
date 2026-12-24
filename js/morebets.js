// Halves, quarters, team totals, other sports and futures: which bet is what, its best price, and whether that price is good.
// Nothing here touches the page, so push.mjs can run the same code. Prices come from more.mjs about every 10 minutes.
// One row is [part, kind, team, line, Kalshi yes, Kalshi no, Kalshi middle, DraftKings yes, DraftKings no, DraftKings fair, Polymarket middle].
const PARTS = {
  G: 'Whole game',
  '1H': 'First half',
  '2H': 'Second half',
  '1Q': '1st quarter',
  '2Q': '2nd quarter',
  '3Q': '3rd quarter',
  '4Q': '4th quarter',
  '1P': '1st period',
};
const SAID = {
  '1H': 'first half',
  '2H': 'second half',
  '1Q': '1st quarter',
  '2Q': '2nd quarter',
  '3Q': '3rd quarter',
  '4Q': '4th quarter',
  '1P': '1st period',
};
const moreEv = t => (moreOk() ? MORE.ev.filter(e => e.t === t && (!e.k || new Date(e.k) > Date.now())) : []);
// the average of every source that prices it, for one side
function allSay(r, side) {
  const v = [r[6], r[9], r[10]].filter(x => x != null).map(x => logit(Math.min(0.995, Math.max(0.005, side ? 1 - x : x))));
  return {
    n: v.length,
    q: v.length ? unlogit(v.reduce((a, b) => a + b, 0) / v.length) : null,
    gap: Math.max(...[r[6], r[9], r[10]].filter(x => x != null)) - Math.min(...[r[6], r[9], r[10]].filter(x => x != null)),
  };
}
const rowName = (e, r, side) => {
  const [, kind, who, line] = r,
    n = who === 'A' ? e.a : who === 'H' ? e.h : '',
    o = who === 'A' ? e.h : e.a,
    u = SOCCER.includes(e.sp) || e.sp === 'NHL' ? 'goals' : 'points';
  if (e.t === 'field') return side ? 'Not ' + r[0] : r[0];
  return kind === 'w'
    ? who === 'T'
      ? r[0] === 'G'
        ? 'Draw'
        : 'Tie'
      : `${n} to win`
    : kind === 's'
      ? side
        ? `${o} +${-line}`
        : `${n} ${line}`
      : kind === 'b'
        ? side
          ? 'One or both teams do not score'
          : 'Both teams score'
        : `${kind === 'tt' ? n + ' ' : ''}${side ? 'under' : 'over'} ${line} ${u}`;
};
// The best price for one side, and how it compares with what everyone together says
function rowBet(e, r, side) {
  const S = allSay(r, side);
  if (!S.n) return null;
  const P = [],
    c = side ? r[5] : r[4],
    o = side ? r[8] : r[7];
  if (c > 0) P.push({ kal: true, cents: c, odds: kodds(c), book: -1 });
  if (o) P.push({ kal: false, cents: null, odds: o, book: D.books.indexOf('DraftKings') });
  if (!P.length) return null;
  const p = P.reduce((a, b) => (dec(b.odds) > dec(a.odds) ? b : a)),
    nm = rowName(e, r, side),
    part = r[0] !== 'G' && SAID[r[0]],
    b = {
      ...p,
      m: 'x',
      x: r.slice(0, 4),
      side,
      line: r[3],
      txt: e.t === 'field' ? `${e.n}: ${nm}` : cap(nm) + (part ? ', ' + part : ''),
      nm: cap(nm),
      g: { id: e.id, sp: e.sp, k: e.k || e.d + 'T23:00Z', an: e.a || e.n, hn: e.h || e.sp, ml: [], spread: [], total: [] },
      q: S.q,
      win: S.q,
      lose: 1 - S.q,
      push: 0,
      ev: S.q * dec(p.odds) - 1,
      n: S.n,
      gap: 0,
      far: S.gap,
      e,
    };
  return b;
}
// Good only when a second source backs it up, the sources are close to each other (closer still for long shots), and it is not a real long shot
const moreGood = b => b.n > 1 && b.ev >= bar(b) && b.far <= Math.min(0.08, b.q / 4) && b.q >= 0.1 && b.q <= 0.9;
const goodMore = () =>
  moreOk()
    ? MORE.ev
        .filter(e => !e.k || new Date(e.k) > Date.now())
        .flatMap(e => e.r.flatMap(r => (e.t === 'field' ? [0] : [0, 1]).map(s => rowBet(e, r, s))))
        .filter(b => b && moreGood(b))
        .sort((a, b) => growth(b.ev, b.odds) - growth(a.ev, a.odds))
    : [];
// The ones the top 10 can rank: at least two sources that roughly agree. Futures stay out, because they tie money up for months.
// games: the board games being shown. day: a Denver-style date test for other sports, or null to leave those out.
const morePicks = (games, day = null) => {
  if (!moreOk()) return [];
  const S = new Set(games.map(g => g.id));
  return MORE.ev
    .filter(e => (e.t === 'part' ? S.has(e.id) : e.t === 'match' && day && e.k && day(e)) && new Date(e.k) > Date.now())
    .flatMap(e => e.r.flatMap(r => [0, 1].map(s => rowBet(e, r, s))))
    .filter(
      b => b && b.n > 1 && (moreGood(b) || (b.ev > -0.03 && b.far <= Math.min(0.08, b.q / 4) && b.q >= 0.25 && b.q <= 0.75)),
    );
};
