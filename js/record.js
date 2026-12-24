// The Record tab: Claude's bets, our picks and the lock.
// Claude's pretend $100 bets (paper.mjs), added up by week, Monday to Sunday
let ME = null;
let mmore = 10;
function mine() {
  const has = !!ME?.bets?.length;
  $('mine').hidden = !has;
  tabs();
  if (!has) return;
  const B = ME.bets,
    G = B.filter(b => b.r),
    sum = L => L.reduce((s, b) => s + b.pl, 0),
    risk = L => L.filter(b => b.r !== 'P').length * 100,
    wk = monday(new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })),
    now = G.filter(b => monday(b.k) === wk);
  out('mtop').innerHTML =
    `<div>${gain(sum(G))}<span>total profit</span></div><div>${gain(sum(now))}<span>this week</span></div><div><b>${wins3(G)}</b><span>won and lost</span></div><div><b>${risk(G) ? ((sum(G) / risk(G)) * 100).toFixed(1).replace('-', '−') + '%' : '–'}</b><span>return on money bet</span></div>`;
  const W = [...new Set(B.map(b => monday(b.k)))].sort().reverse();
  out('mweeks').innerHTML =
    '<thead><tr><th>Week of</th><th>Bets</th><th>Record</th><th>Profit</th></tr></thead><tbody>' +
    W.map(w => {
      const L = B.filter(b => monday(b.k) === w),
        D = L.filter(b => b.r),
        left = L.length - D.length;
      return `<tr><td>${dayOf(w)}</td><td>${L.length}</td><td>${D.length ? wins3(D) : ''}${left ? `${D.length ? ', ' : ''}${left} open` : ''}</td><td>${D.length ? gain(sum(D)) : '–'}</td></tr>`;
    }).join('') +
    '</tbody>';
  const row = (b, x) =>
      `<div class="mb"><div><h3>${esc(b.p)}</h3><div class="sm dim">${esc(b.sp)}. ${esc(b.g)}, ${esc(b.r ? dayOf(b.k.slice(0, 10)) : when(b))}${b.s ? `. Final ${b.s[0]}-${b.s[1]}` : b.got != null ? `. He finished with ${b.got}` : ''}${b.c ? `. ${b.c.v > 0 ? 'Beat' : 'Did not beat'} the closing price${b.c.l != null ? ` (closed ${b.m === 'total' ? b.c.l : sg(b.c.l)})` : b.c.o != null ? ` (closed ${sg(b.c.o)})` : ''}` : ''}</div></div><div>${x}<div class="sm dim">${b.cents ? b.cents + '¢' : sg(b.odds)} at ${esc(b.book)}</div></div><p class="sm why">${b.q ? `<b>${Math.round(b.q * 100)}% confident, needs ${Math.round(100 / dec(b.odds))}% to pay off.</b> ` : ''}${esc(b.why)}</p></div>`,
    late = b => Date.now() > new Date(b.k);
  out('mopen').innerHTML =
    B.filter(b => !b.r)
      .sort((a, b) => (a.k < b.k ? -1 : 1))
      .map(b => row(b, late(b) ? 'Waiting' : `wins $${((dec(b.odds) - 1) * 100).toFixed(0)}`))
      .join('') || '<p style="padding:14px 0">Nothing open right now.</p>';
  $('mtoday').textContent = ME.today ? `${dayOf(ME.today.d)}: ${ME.today.text}` : '';
  out('mnotes').innerHTML = ME.notes?.length
    ? '<h3 class="grp">What Claude has learned</h3>' +
      ME.notes.map(x => `<p class="sm" style="padding:8px 0;max-width:80ch"><b>${dayOf(x.d)}.</b> ${esc(x.text)}</p>`).join('')
    : '';
  const CL = B.filter(b => b.c),
    cw = CL.filter(b => b.c.v > 0).length;
  $('mclose').textContent = CL.length
    ? `Beat the closing price on ${cw} of ${CL.length} bets, by ${(CL.reduce((s, b) => s + b.c.v, 0) / CL.length).toFixed(1).replace('-', '−')}% on average. This shows skill sooner than wins do, because the last price before a game is the most accurate one.`
    : 'Closing prices: none yet. After each game starts, the bet is compared with DraftKings’ last price. Beating it shows skill sooner than wins do.';
  const F = G.filter(b => b.r !== 'P' && b.q),
    hits = F.filter(b => b.r === 'W').length;
  $('mconf').textContent =
    F.length >= 10
      ? `Over ${F.length} settled bets, average confidence was ${Math.round((F.reduce((s, b) => s + b.q, 0) / F.length) * 100)}% and ${Math.round((hits / F.length) * 100)}% won.`
      : '';
  const Z = G.sort((a, b) => (a.k < b.k ? 1 : -1));
  out('mdone').innerHTML = Z.length
    ? '<h3 class="grp">Results</h3>' +
      Z.slice(0, mmore)
        .map(b => row(b, b.void ? 'Called off' : b.r === 'P' ? 'Tie, $0' : gain(b.pl)))
        .join('')
    : '';
  $('mbtn').hidden = Z.length <= mmore;
}
const edgeOf = (h, r) =>
  h.m === 'total'
    ? h.side
      ? h.line - r.a - r.h
      : r.a + r.h - h.line
    : h.side === 2
      ? r.a === r.h
        ? 1
        : -1
      : (h.side ? r.h - r.a : r.a - r.h) + (h.m === 'spread' ? h.line : 0);
const word = (h, d) => (d > 0 ? 'Won' : d < 0 || (h.m === 'ml' && h.three) ? 'Lost' : 'Push');
const fin = h => {
  const r = h.r === 'Pending' && results.get(h.id);
  return r && r.done ? word(h, edgeOf(h, r)) : h.r;
};
const going = h => {
  const r = results.get(h.id);
  if (!r) return 'Pending';
  const d = edgeOf(h, r);
  return `${r.a}-${r.h}, ${d > 0 ? 'ahead' : d < 0 ? 'behind' : 'level'}`;
};
function record() {
  const n = r => D.history.filter(h => fin(h) === r).length;
  $('tally').textContent = n('Won') + n('Lost') ? `${n('Won')}-${n('Lost')}${n('Push') ? '-' + n('Push') : ''}` : 'Starts today';
  $('hist').innerHTML = D.history
    .map(
      h =>
        `<li><div><b>${esc(h.p)}</b><div class="sm dim">${esc(h.w)}</div></div><div style="text-align:right"><b>${esc(fin(h) === 'Pending' ? going(h) : fin(h))}</b><div class="sm dim">${esc(h.o)}</div></div></li>`,
    )
    .join('');
}
$('mbtn').onclick = () => {
  mmore += 20;
  mine();
};
// How the board's own picks do (grade.mjs): the top 10, good prices and the ones close to break-even
let BD = null;
function scorecard() {
  const has = !!BD?.groups?.ten?.n;
  $('scorecard').hidden = !has;
  tabs();
  if (!has) return;
  const G = BD.groups,
    roi = g => (g.w + g.l ? `${g.pl < 0 ? '−' : '+'}${Math.abs(g.pl / (g.w + g.l)).toFixed(1)}%` : '–'),
    rec = g => (g.w + g.l + g.p ? `${g.w}-${g.l}${g.p ? '-' + g.p : ''}` : `${g.n} open`),
    row = (g, name, note) =>
      `<tr><td>${name}<small>${note}</small></td><td>${rec(g)}</td><td>${g.w + g.l ? gain(g.pl) : '–'}</td><td>${roi(g)}<small>${g.say == null ? '' : `said ${g.say < 0 ? '−' : '+'}${Math.abs(g.say).toFixed(1)}%`}</small></td></tr>`;
  const c = G.ten.c,
    done = G.ten.w + G.ten.l;
  out('bdsum').innerHTML =
    `<table class="wk"><thead><tr><th></th><th>Record</th><th>Profit</th><th>Return</th></tr></thead><tbody>` +
    row(G.ten, 'Top 10', 'every bet on the list') +
    row(G.good, 'Good prices', 'worth 3% or more') +
    row(G.fair, 'Close calls', 'worth 0 to 3%') +
    row(G.prop, 'Player props', 'against Kalshi') +
    (G.more?.n ? row(G.more, 'More bets', 'halves, quarters, other sports, futures') : '') +
    (G.backed.n
      ? row(G.backed, 'Experts agree', 'most picks and bets on our side') +
        row(G.against, 'Experts disagree', 'most on the other side')
      : '') +
    `</tbody></table><p class="sm" style="margin-top:12px;max-width:80ch">${c ? `The top 10 beat the closing price on ${c[0]} of ${c[1]} game bets, by ${c[2] < 0 ? '−' : ''}${Math.abs(c[2])}% on average. ` : ''}${done < 300 ? `${done ? `Only ${done} settled so far` : `The first results come after today’s games`}, and it takes a few hundred before this means much.` : ''}</p>`;
  out('bdweeks').innerHTML =
    '<thead><tr><th>Week of</th><th>Bets</th><th>Record</th><th>Profit</th></tr></thead><tbody>' +
    BD.weeks
      .map(([w, g]) => `<tr><td>${dayOf(w)}</td><td>${g.n}</td><td>${rec(g)}</td><td>${g.w + g.l ? gain(g.pl) : '–'}</td></tr>`)
      .join('') +
    '</tbody>';
  out('bddays').innerHTML = BD.days
    .map(
      ([d, L]) =>
        `<h3 class="grp">${dayOf(d)}</h3>` +
        L.map(
          b =>
            `<div class="mb"><div><h3>${esc(b.p)}</h3><div class="sm dim">${esc(b.g)}${b.s ? `, final ${b.s[0]}-${b.s[1]}` : ''}${b.got != null ? `, finished with ${b.got}` : ''}</div></div><div>${b.r ? (b.v ? 'Did not play' : b.r === 'P' ? 'Tie, $0' : gain(b.pl)) : 'Open'}<div class="sm dim">${sg(b.odds)} at ${esc(b.book)}</div></div></div>`,
        ).join(''),
    )
    .join('');
}
// Is every feed current? A warning shows at the top of the page only when something is really behind.
let HL = null;
function feeds() {
  const h = t => (t ? (Date.now() - new Date(t)) / 36e5 : 1e9),
    L = [
      ['Sportsbook odds', HL?.odds, 30, 'loaded once a day'],
      ['Kalshi prices', KAL?.made, 1.5, 'every 10 minutes, 30 overnight'],
      ['Halves, futures, other sports, NBA props', MORE?.made, 1.5, 'every 10 minutes, 30 overnight'],
      ['Expert picks and public betting', HL?.extras, 36, 'once a day'],
      ...Object.values(HL?.parts || {})
        .filter(p => !/^Sportsbook|^Claude/.test(p.n))
        .map(p => [p.n, p.at, p.ok ? 1e6 : 3, '', p.ok]),
    ],
    late = ([, t, max, , ok]) => ok === false || (max < 1e6 && h(t) > max);
  out('feeds').innerHTML = L.map(
    x =>
      `<li><span>${esc(x[0])}</span><span class="${late(x) && (x[1] || checked) ? 'bad' : ''}">${x[1] ? ago(x[1]) : checked ? 'not loaded' : 'loading'}${late(x) && (x[1] || checked) ? ', behind' : x[3] ? `, ${x[3]}` : ''}</span></li>`,
  ).join('');
  const bad = L.filter(x => late(x) && (!/^(Kalshi|Halves)/.test(x[0]) || checked)).map(x => x[0].toLowerCase());
  $('warn').hidden = !HL || !bad.length;
  $('warn').textContent = bad.length ? `Running behind right now: ${andList(bad)}. Double-check prices in your app.` : '';
}
