// Shows the bets from morebets.js: inside a game, on the More bets page, and on Futures.
const moreFrom = () => (MORE ? new Date(MORE.made).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
const pxText = b => (b.kal ? cents(b.cents) : sg(b.odds));
const bkText = b => (b.kal ? 'Kalshi' : 'DraftKings');
const lineRow = b =>
  `<tr${moreGood(b) ? ' class="gd"' : ''}><th scope="row"><button type="button" class="lk" data-x="${esc(xKey(b))}">${esc(b.nm)}</button></th><td>${pxText(b)}<small>${b.kal ? `Kalshi, ${sg(Math.round(b.odds))}` : 'DraftKings'}</small></td><td>${sg(goodAt(b))}</td></tr>`;
const xKey = b => {
  const k = ['x', b.g.id, ...b.x, b.side].join('|');
  reg.set(k, b);
  return k;
};
const lineHead = e =>
  `<thead><tr><th scope="col">Bet</th><th scope="col">Best price</th><th scope="col">${SOCCER.includes(e.sp) ? 'Break-even' : 'Good'} at, or better</th></tr></thead>`;
const mids = r => allSay(r, 0).q ?? 0;
function groupsOf(e, part) {
  const by = new Map();
  for (const r of e.r) {
    if (r[0] !== part) continue;
    const key = r[1] === 'tt' ? 'tt' + r[2] : r[1];
    if (!by.has(key)) by.set(key, []);
    by.get(key).push(r);
  }
  return by;
}
const both = (e, r) => [0, 1].map(s => rowBet(e, r, s)).filter(Boolean);
const near50 = R => R.reduce((a, b) => (Math.abs(mids(b) - 0.5) < Math.abs(mids(a) - 0.5) ? b : a));
function partTable(e, part) {
  const G = groupsOf(e, part),
    T = { w: 'Winner', s: 'Spread', t: 'Total', b: 'Both teams to score' };
  let h = '';
  for (const k of ['w', 's', 't', 'b', 'ttA', 'ttH']) {
    const R = G.get(k);
    if (!R) continue;
    let rows,
      more = '';
    if (k === 'w')
      rows = ['A', 'T', 'H']
        .map(w => R.find(r => r[2] === w))
        .filter(Boolean)
        .map(r => rowBet(e, r, 0))
        .filter(Boolean);
    else {
      const m = near50(R);
      rows = both(e, m);
      const rest = R.filter(r => r !== m).sort((a, b) => a[2].localeCompare(b[2]) || a[3] - b[3]);
      if (rest.length) {
        const id = [e.id, part, k].join('|');
        more = `<details data-p="${esc(id)}"${openP.has(id) ? ' open' : ''}><summary>Other lines</summary><table class="bk mt">${lineHead(e)}<tbody>${rest
          .flatMap(r => both(e, r))
          .map(lineRow)
          .join('')}</tbody></table></details>`;
      }
    }
    if (rows.length)
      h += `<h4>${k[0] === 't' && k.length > 1 ? esc(k === 'ttA' ? e.a : e.h) + ' total' : T[k]}</h4><table class="bk mt">${lineHead(e)}<tbody>${rows.map(lineRow).join('')}</tbody></table>${more}`;
  }
  return h;
}
let partOn = '1H';
// inside a game's details
function moreParts(g) {
  const e = moreEv('part').find(e => e.id === g.id);
  if (!e) return '';
  const P = Object.keys(PARTS).filter(p => e.r.some(r => r[0] === p)),
    p = P.includes(partOn) ? partOn : P[0];
  if (!p) return '';
  return `<div class="parts"><h3>${P.length === 1 && p === 'G' ? 'Team totals' : 'Halves, quarters and team totals'}</h3>${P.length > 1 ? `<div class="row">${P.map(x => `<button type="button" data-part="${x}" aria-pressed="${x === p}">${x === 'G' ? 'Team totals' : PARTS[x]}</button>`).join('')}</div>` : ''}${partTable(e, p)}<p class="sm dim" style="margin-top:8px">From ${moreFrom()}. Tap a bet for more, or to save it.</p></div>`;
}
document.addEventListener('click', e => {
  const p = e.target.closest('[data-part]');
  if (p) {
    partOn = p.dataset.part;
    board();
    document.querySelector(`.parts [data-part="${partOn}"]`)?.focus({ preventScroll: true });
  }
  const x = e.target.closest('[data-x]');
  if (x) moreInfo(reg.get(x.dataset.x));
});
document.addEventListener(
  'toggle',
  e => {
    const k = e.target.dataset?.p;
    if (k && e.target.closest('.parts,#more,#fut')) openP[e.target.open ? 'add' : 'delete'](k);
  },
  true,
);
// one bet, explained
function moreInfo(b) {
  if (!b) return;
  const r = b.e.r.find(r => r.slice(0, 4).join() === b.x.join()),
    f = v => (v == null ? null : pc(b.side ? 1 - v : v)),
    say = [
      ['Kalshi', f(r?.[6])],
      ['DraftKings', f(r?.[9])],
      ['Polymarket', f(r?.[10])],
    ].filter(x => x[1]),
    ok = moreGood(b);
  $('dbody').innerHTML =
    `<h2>${esc(b.txt)}</h2><p class="sm dim">${esc(b.e.t === 'field' ? b.e.sp : `${b.e.a} vs ${b.e.h}, ${b.e.k ? when(b.g) : dname(b.e.d)}`)}</p>
<p style="margin:12px 0 4px"><b class="price">${pxText(b)}</b> at ${bkText(b)}${b.kal ? `, like ${sg(Math.round(b.odds))} after its fee` : ''}</p><p><b class="${ok ? 'tgt' : ''}">${ok ? 'Good price.' : soccer(b) || b.ev < bar(b) ? (b.ev >= 0 ? 'About break-even.' : 'Priced against you.') : 'Not called good.'}</b> ${sayNeed(b)}.</p>
<table class="bk mt" style="margin-top:12px"><tbody>${say.map(x => `<tr><th scope="row">${x[0]} says</th><td>${x[1]}</td></tr>`).join('')}</tbody></table>
<p class="sm dim" style="margin-top:10px">${say.length < 2 ? 'Only one place prices this, so there is nothing to check it against. That is why it is never called good.' : !ok && b.ev >= GOOD && !soccer(b) ? (b.far > Math.min(0.08, b.q / 4) ? 'These sources are far apart, which usually means one is out of date.' : 'Long shots are never called good, because small errors matter too much.') : 'We average the sources, then compare the best price with that.'} These have no track record here yet.</p>${acts(b).replace(/<button type="button" data-share.*?<\/button>/, '')}<div class="acts"><button type="button" data-shut>Close</button></div>`;
  dlg.showModal();
}
// ---- More sports ----
let moreSport = 'All';
let futSport = 'All';
const evWhen = e =>
  e.k
    ? new Date(e.k).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    : dname(e.d);
const goodRow = b =>
  `<li class="pick"><span></span><div><h3>${esc(b.txt)}</h3><p class="sm dim">${esc(b.e.t === 'field' ? b.e.sp : `${b.e.sp}. ${b.e.a} vs ${b.e.h}, ${evWhen(b.e)}`)}</p></div><div class="px">${pxText(b)}<span>${bkText(b)}</span></div><div class="more"><span class="note"><b>${sayNeed(b)}</b></span><p class="sm">Wins ${pc(b.q)}, value +${cash(b.ev * 100)} per $100. ${b.n} sources agree within ${Math.max(1, Math.round(b.far * 100))} points.</p>${acts(b).replace(/<button type="button" data-share.*?<\/button>/, '')}</div></li>`;
let mshow = 10;
function moreSports() {
  const E = moreEv('match').sort((a, b) => ((a.k || a.d + 'T23') < (b.k || b.d + 'T23') ? -1 : 1)),
    S = [...new Set(E.map(e => e.sp))],
    X = goodMore();
  $('more').hidden = !E.length && !X.length;
  if (!S.includes(moreSport)) moreSport = 'All';
  chips(
    'msports',
    S.length > 1 ? [['All', 'All'], ...S.map(s => [s, s])] : [],
    moreSport,
    v => {
      moreSport = v;
      mshow = 10;
    },
    moreSports,
  );
  out('mgood').innerHTML = X.length
    ? `<h3 class="grp">Good prices right now</h3><p class="sm dim">Halves, quarters, team totals, other sports and futures, where the best price beats what every source says together.</p><ol>${X.slice(0, 5).map(goodRow).join('')}</ol>`
    : '<p class="dim" style="padding:4px 0 10px">No halves, quarters, futures or other sports are at a good price right now. The tables show what each bet needs.</p>';
  const L = E.filter(e => moreSport === 'All' || e.sp === moreSport);
  out('mlist').innerHTML =
    L.slice(0, mshow)
      .map(
        e =>
          `<article class="me"><h3>${esc(e.a)} vs ${esc(e.h)}</h3><p class="sm dim">${esc(e.sp)}. ${esc(evWhen(e))}${e.k ? '' : ', time not listed'}</p>${partTable(e, 'G')}</article>`,
      )
      .join('') || '<p style="padding:16px 0">Nothing listed for the next nine days.</p>';
  $('mmore').hidden = L.length <= mshow;
}
function futures() {
  const E = moreEv('field'),
    S = [...new Set(E.map(e => e.sp))];
  $('fut').hidden = !E.length;
  if (!S.includes(futSport)) futSport = 'All';
  chips('fsports', [['All', 'All'], ...S.map(s => [s, s])], futSport, v => (futSport = v), futures);
  out('flist').innerHTML = E.filter(e => futSport === 'All' || e.sp === futSport)
    .map(e => {
      const B = e.r.map(r => rowBet(e, r, 0)).filter(Boolean),
        k = 'fut|' + e.id;
      return `<article class="me"><h3>${esc(e.n)}</h3><p class="sm dim">${esc(e.sp)}. Decided by ${new Date(e.k).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}</p><table class="bk mt">${lineHead(e)}<tbody>${B.slice(0, 5).map(lineRow).join('')}</tbody></table>${B.length > 5 ? `<details data-p="${esc(k)}"${openP.has(k) ? ' open' : ''}><summary>${B.length - 5} more</summary><table class="bk mt">${lineHead(e)}<tbody>${B.slice(5).map(lineRow).join('')}</tbody></table></details>` : ''}</article>`;
    })
    .join('');
}
$('mmore').onclick = () => {
  mshow += 15;
  moreSports();
};
