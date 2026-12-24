// Did a half, quarter or team total win? Positive won, 0 tied, negative lost, null when it cannot be told.
// The rules are Kalshi's, checked against ESPN's score by period on 30,000 settled bets (research/settle-check.mjs): the second half counts
// overtime, the fourth quarter does not, and a team total does. Used by the page (My bets) and by settle.mjs.
function partEdge(l, A, H) {
  if (!l.x) return null;
  const [part, kind, who, line] = l.x,
    two = l.sp === 'College basketball' || /League|Liga|Serie|Ligue|Champ|Ered|MLS/.test(l.sp), // played in halves
    per = t => (t.linescores || []).map(x => +(x.value ?? x.displayValue)),
    P = {
      G: 0,
      '1H': two ? [0, 1] : [0, 2],
      '2H': two ? [1, 99] : [2, 99],
      '1Q': [0, 1],
      '2Q': [1, 2],
      '3Q': [2, 3],
      '4Q': [3, 4],
      '1P': [0, 1],
    }[part];
  if (P === undefined || !A || !H) return null;
  const sum = t => {
      if (!P) return +t.score;
      const v = per(t);
      return v.length < Math.min(P[1], two ? 2 : 3) ? NaN : v.slice(...P).reduce((s, x) => s + x, 0);
    },
    a = sum(A),
    h = sum(H);
  if (!Number.isFinite(a + h)) return null;
  const v =
    kind === 'w'
      ? (who === 'T' ? a === h : who === 'A' ? a > h : h > a)
        ? 1
        : -1
      : kind === 's'
        ? (who === 'A' ? a - h : h - a) + line
        : kind === 'b'
          ? a > 0 && h > 0
            ? 1
            : -1
          : (kind === 'tt' ? (who === 'A' ? a : h) : a + h) - line;
  return l.side ? -v : v;
}
// The same for other sports and futures, from Kalshi's own result (settled.json, kept by more.mjs)
function kalResult(S, l) {
  const r = S?.r?.[l.gid]?.[l.f ? 'w|' + l.x[0] : l.x.slice(1).join('|')];
  return r === undefined ? null : r === 0.5 ? 0 : (r ? 1 : -1) * (l.side ? -1 : 1);
}
