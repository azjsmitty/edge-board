// The Props tab.
let plmore = 12;
let seek = '';
let openP = new Set();
function ladder(r, g) {
  // every nearby line with the price each side needs
  const s = r[3],
    m = mainLine(r, g),
    t = step(s, r[4]),
    S =
      s === 'td'
        ? [0.5, 1.5, 2.5]
        : s === 'ftd'
          ? [0.5]
          : [...new Set([-3, -2, -1, 0, 1, 2, 3].map(i => m + i * t).filter(l => l > 0))];
  return `<table class="lad"><thead><tr><th>Line<th>Over, good at<th>Under, good at</tr></thead><tbody>${S.map(l => {
    const f = fairChance(r, g, l),
      b = !!f.near;
    return `<tr><td>${s === 'td' ? l + 0.5 + '+' : l}</td><td>${orBetter(f.q, b)}</td><td>${orBetter(1 - f.q, b)}</td></tr>`;
  }).join('')}</tbody></table>`;
}
// What each source thinks, in one line
const dkText = (r, l) => {
  const d = dkFor(r).find(d => d.line === l);
  return d ? ` DraftKings pays ${sg(d.o)} over${d.u ? `, ${sg(d.u)} under` : ''}.` : '';
};
const propSays = x =>
  [`Our numbers say ${pc(x.own)}`, x.km != null && `Kalshi ${pc(x.km)}`, x.dq != null && `DraftKings ${pc(x.dq)}`]
    .filter(Boolean)
    .join(', ') + '.';
const propCard = x =>
  `<div class="pp"><div><h3>${esc(PP.who[x.r[1]][0])}</h3><p class="ppw">${esc(what(x.r[3], x.line, x.side))}</p><div class="sm dim">${esc(x.r[2] ? x.g.hn : x.g.an)} ${x.r[2] ? 'vs' : 'at'} ${esc(x.r[2] ? x.g.an : x.g.hn)}, ${esc(when(x.g))}</div></div><div class="need1"><b>${orBetter(x.q, true)}</b><span>or better</span></div><p class="sm ppx">${propSays(x)} ${x.o ? `DraftKings pays <b>${sg(x.o)}</b>.` : `Kalshi sells it at <b>${cents(x.c)}</b>, like ${sg(Math.round(kodds(x.c)))} after its fee.`}</p>${acts(propBet(x))}</div>`;
function fanProps(games) {
  // FanDuel's own prop prices are not free, so show what price to look for there
  const L =
      st.who === 'fan'
        ? propPicks(games)
            .map(score)
            .sort((x, y) => y.all - x.all)
            .slice(0, 5)
        : [],
    b = $('fanprops');
  b.hidden = !L.length;
  if (L.length) out('fplist').innerHTML = L.map(r => propCard(r.b.kp)).join('');
}
function playerList(games) {
  const box = $('players'),
    has = !!PP?.rows?.length;
  box.hidden = !has;
  tabs();
  if (!has) return;
  const G = new Map(games.map(g => [g.id, g])),
    R = PP.rows.filter(r => G.has(r[0])),
    have = Object.keys(STAT).filter(s => R.some(r => r[3] === s)),
    BP = bestProps(G);
  if (st.ps !== 'best' && !have.includes(st.ps)) st.ps = 'best';
  chips(
    'pstats',
    R.length ? [['best', 'Worth checking'], ...have.map(s => [s, STAT[s][0]])] : [],
    st.ps,
    v => {
      st.ps = v;
      plmore = 12;
    },
    () => playerList(games),
  );
  const f = nameKey(seek),
    hit = r => !f || nameKey(PP.who[r[1]][0]).includes(f),
    place = (r, g) => {
      const w = PP.who[r[1]];
      return `${esc(r[2] ? g.hn : g.an)} ${r[2] ? 'vs' : 'at'} ${esc(r[2] ? g.an : g.hn)}, ${esc(when(g))}${w[2] ? `. <b class="hurt">${esc(w[2])}</b>` : ''}`;
    };
  let H, total;
  if (st.ps === 'best' && !f) {
    total = BP.length;
    H = BP.slice(0, plmore).map(propCard).join('');
  } else {
    const S = st.ps === 'best' ? null : st.ps,
      L = R.filter(r => (!S || r[3] === S) && hit(r)).sort((a, b) =>
        S ? b[4] - a[4] : a[1] - b[1] || have.indexOf(a[3]) - have.indexOf(b[3]),
      );
    total = L.length;
    H = L.slice(0, plmore)
      .map(r => {
        const g = G.get(r[0]),
          w = PP.who[r[1]],
          l = mainLine(r, g),
          F = fairChance(r, g, l),
          b = !!F.near,
          s = r[3],
          one = s === 'ftd',
          small = ['td', 'g', 'pt', 'as', 'tpm', 'stl', 'blk', 'ptd', 'sog'].includes(s),
          k = [r[0], r[1], s].join('|'),
          far = F.k && Math.abs(F.own - F.k.m) > 0.13;
        return `<div class="pp"><div><h3>${esc(w[0])}</h3><div class="sm dim">${place(r, g)}</div><p class="sm">${one ? `Scores first ${pc(F.q)} of the time.` : `We expect <b>${small ? r[4].toFixed(['td', 'g', 'stl', 'blk'].includes(s) ? 2 : 1) : Math.round(r[4])}</b> ${STAT[s][1]}. Season average ${r[5]}, last five ${r[6]}.`}</p></div>
<div class="two2"><div class="need1"><b>${orBetter(F.q, b)}</b><span>${esc(what(s, l, 0))}</span></div>${one ? '' : `<div class="need1"><b>${orBetter(1 - F.q, b)}</b><span>${esc(what(s, l, 1))}</span></div>`}</div>
<div class="ppx">${F.k ? `<p class="sm dim">${[F.k.km != null && 'Kalshi has it at ' + pc(F.k.km), F.k.dq != null && 'DraftKings at ' + pc(F.k.dq), 'we say ' + pc(F.own)].filter(Boolean).join(', ')}.${dkText(r, l)}${far ? ' That is a big gap, so check the news before betting it.' : ''}</p>` : ''}${one ? '' : `<details data-p="${esc(k)}"${openP.has(k) ? ' open' : ''}><summary>Other lines</summary>${openP.has(k) ? ladder(r, g) : '<div></div>'}</details>`}${acts(
          {
            m: 'prop',
            pickSide: 1,
            row: r,
            pid: r[1],
            g,
            prop: { n: w[0], k: s },
            side: 0,
            line: l,
            cents: null,
            odds: needs(F.q, b),
            q: F.q,
            win: F.q,
            lose: 1 - F.q,
            push: 0,
            ev: 0,
            book: 1,
            n: 9,
          },
        )
          .replace(/<button type="button" data-share.*?<\/button>/, '')
          .replace('I took it', 'I took one')}</div></div>`;
      })
      .join('');
  }
  out('pllist').innerHTML =
    H ||
    `<p style="padding:16px 0">${st.ps === 'best' && !f ? (KAL ? 'No player bet comes close for these games right now. Pick a stat to see the price each player needs.' : 'Kalshi prices have not loaded yet. Pick a stat to see the price each player needs.') : 'No players match. Try another name, day or sport.'}</p>`;
  $('pllist')
    .querySelectorAll('details')
    .forEach(
      d =>
        (d.ontoggle = () => {
          const k = d.dataset.p;
          if (d.open) {
            openP.add(k);
            const [gid, pid, s] = k.split('|'),
              r = PP.rows.find(r => r[0] === gid && r[1] === +pid && r[3] === s);
            d.lastElementChild.outerHTML = ladder(r, G.get(gid));
          } else openP.delete(k);
        }),
    );
  $('plbtn').hidden = total <= plmore;
  const sr = R.find(r => r[3] === st.ps),
    t = sr && PP.test[G.get(sr[0]).sp]?.[st.ps],
    c = t?.cal?.find(c => Math.abs(c[1] - 0.75) < 0.05);
  $('plhow').textContent =
    st.ps === 'best' && !f
      ? 'The player bets closest to paying off, at Kalshi or DraftKings. None is a good bet unless your sportsbook pays the big number or better, so check it in FanDuel. One bet per player.'
      : 'The big numbers are the worst price still worth taking on each side. If your sportsbook pays that or better, it is a good bet by our estimate. These lean on Kalshi’s price wherever it has one.';
  $('pltest').textContent =
    (t?.first
      ? 'The first touchdown odds were checked on two seasons of real play-by-play: players given about 19% scored first 19% of the time. '
      : t
        ? `Tested on ${t.n.toLocaleString()} games from seasons the model never saw.${c ? ` When it said about ${Math.round(c[1] * 100)}%, it happened ${Math.round(c[2] * 100)}% of the time.` : ''} It missed by ${t.miss.toFixed(1)} on average, and a plain average missed by ${t.avg.toFixed(1)}. `
        : 'Every player model was trained on past seasons and tested on games it never saw. ') + `Updated ${ago(PP.made)}.`;
  const D5 = (PP.log || []).filter(l => l[7] != null && Math.abs(l[5] - l[6]) >= 0.05),
    won = D5.filter(l => l[5] > l[6] === (l[7] === 1)).length,
    cost = D5.reduce((s, l) => s + (l[5] > l[6] ? l[6] : 1 - l[6]), 0) / (D5.length || 1);
  $('pllog').textContent = D5.length
    ? `Real record against Kalshi: when we differed by 5 points or more, our side won ${won} of ${D5.length}. It needed ${pc(cost)} to break even before fees.`
    : 'Real record against Kalshi: nothing graded yet. Each one is logged before the game and graded after it, so we will find out if these beat Kalshi.';
}
$('plbtn').onclick = () => {
  plmore += 12;
  playerList(Games);
};
$('plfind').oninput = e => {
  seek = e.target.value;
  plmore = 12;
  playerList(Games);
};
