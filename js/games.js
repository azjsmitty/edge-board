// The Games tab: today's strip, the game list and one game in full.
// Every sportsbook's price for one game, the price each side needs, and what we know about it
function detail(g) {
  const three = g.ml.some(o => o && o.length > 2),
    nm = s => esc(s === 2 ? 'Draw' : team(g.sp, s ? g.hn : g.an).n),
    B = every.filter(b => b.g === g),
    P = proj(g),
    best = goodFor(B)[0],
    kb = !best && kalGood(g),
    x = [];
  const T = has(g)
    .map(m => {
      const S = m === 'ml' && three ? [0, 2, 1] : [0, 1];
      const V = S.map(s =>
          g[m].map(o => {
            const b =
              o && price(D, g, m, s, m === 'ml' ? 0 : m === 'spread' ? (s ? -o[0] : o[0]) : o[0], m === 'ml' ? o[s] : o[1 + s]);
            return b ? b.ev : null;
          }),
        ),
        top = V.map(p => Math.max(...p.filter(x => x != null)));
      return `<div><h3>${ONE[m]}</h3><table class="bk"><thead><tr><th scope="col">Sportsbook</th>${S.map(s => `<th scope="col">${m === 'total' ? (s ? 'Under' : 'Over') : nm(s)}</th>`).join('')}</tr></thead><tbody>${D.books
        .map((n, i) => {
          const o = g[m][i];
          return o
            ? `<tr><th scope="row">${esc(n)}</th>${S.map((s, j) => {
                const t = m === 'ml' ? sg(o[s]) : (m === 'spread' ? sg(s ? -o[0] : o[0]) : o[0]) + ' (' + sg(o[1 + s]) + ')';
                return `<td>${V[j][i] != null && V[j][i] > top[j] - 1e-9 ? `<b>${t}</b>` : t}</td>`;
              }).join('')}</tr>`
            : '';
        })
        .join('')}</tbody></table></div>`;
    })
    .join('');
  const lv = liveBets.find(b => b.g === g && b.m === 'ml' && !b.side),
    q = lv ? lv.q : market(g),
    fav = q != null && (three ? q >= 0.5 : true) ? (q >= 0.5 ? 0 : 1) : null,
    n = g.ats[0] + g.ats[1],
    ex = g.ats[1] > g.ats[0] ? 1 : 0;
  const facts = [
    P && [[P.a, P.h].map(v => (P.a + P.h > 20 ? Math.round(v) : v)).join('-'), 'our score'],
    fav != null && [Math.round((fav ? 1 - q : q) * 100) + '%', `${nm(fav)} win, by ${lv ? 'live traders' : 'the books'}`],
    n && [`${g.ats[ex]} of ${n}`, `experts on ${nm(ex)}`],
  ].filter(Boolean);
  const s = splitFor(g, 'spread');
  if (g.win[0] + g.win[1]) x.push(`Experts on who wins: ${g.win[0]} ${g.an}, ${g.win[1]} ${g.hn}.`);
  if (s && s.b != null) x.push(`Public spread bets: ${s.s ? 100 - s.b : s.b}% ${g.an}, ${s.s ? s.b : 100 - s.b}% ${g.hn}.`);
  if (g.move) x.push(`Line movement: ${g.move}.`);
  x.push(...who(g), ...trades(g));
  const d = now.get(g);
  if (d)
    x.unshift(
      `DraftKings now: ${[d.spread && g.an + ' ' + sg(d.spread[0]) + ' (' + sg(d.spread[1]) + ')', d.ml && 'to win ' + sg(d.ml[0]) + ' / ' + sg(d.ml[1]), d.total && 'total ' + d.total[0]].filter(Boolean).join(', ')}.${lv && trend.has(g) ? ` ${g.an} ${trend.get(g) > 0 ? 'up' : 'down'} ${pc(Math.abs(trend.get(g)))} since the last check.` : ''}`,
    );
  const st_ = D.stamps[g.st || g.sp];
  if (st_) x.push(`Odds from ${st_[0]}, ${ago(st_[1])}.`);
  const pr = PP?.rows ? bestProps(new Map([[g.id, g]])).slice(0, 3) : [];
  return `<div class="det"><div><h2>${esc(match(g))}</h2><p class="dim">${esc(g.sp)}. ${esc(when(g))}.${g.wx ? ' ' + esc(g.wx) + '.' : ''}</p></div>
<div class="pickbox${best || kb ? '' : ' no'}">${best ? `<b>${esc(cap(short(best)))} at ${sg(best.odds)}</b>${esc(D.books[best.book])}. Good at ${sg(need(best))} or better. Wins about ${Math.round(best.q * 100)}%, worth +${cash(best.ev * 100)} per $100.` : kb ? `<b>${esc(cap(short(kb)))} at ${cents(kb.cents)}</b>Kalshi. Good at ${kmax(kb)}¢ or lower. Wins about ${Math.round(kb.q * 100)}%.` : `<b>No good price yet</b>Every price here is a little worse than it should be. The table below shows what each bet needs.`}${best || kb ? acts(best || kb) : ''}</div>
${facts.length ? `<div class="three">${facts.map(f => `<div><b>${esc(f[0])}</b>${f[1]}</div>`).join('')}</div>` : ''}
<div><h3>Price to beat</h3><table class="bk"><thead><tr><th scope="col">Bet</th><th scope="col">Best price</th><th scope="col">Good at, or better</th></tr></thead><tbody>${[
    'spread',
    'ml',
    'total',
  ]
    .flatMap(m => (three && m === 'ml' ? [0, 2, 1] : [0, 1]).map(s => B.find(b => b.m === m && b.side === s)))
    .filter(Boolean)
    .map(
      b =>
        `<tr><th scope="row" style="white-space:normal">${esc(cap(short(b, true)))}</th><td>${sg(b.odds)}</td><td>${sg(need(b))}</td></tr><tr class="dr"><td colspan="3">${dots(g, b.m, b.side)}</td></tr>`,
    )
    .join(
      '',
    )}</tbody></table><p class="sm dim" style="margin-top:8px">Each dot is a sportsbook, and further right pays more. Past the line is a good price. The ringed dot is FanDuel. Tap a row to see them all.</p></div>
${pr.length ? `<div><h3>Player props to look for</h3>${pr.map(propCard).join('')}</div>` : ''}${T}<p class="sm dim">Green is the best price for that bet.</p>${x.length ? `<div class="facts2">${x.map(t => `<p class="sm">${esc(t)}</p>`).join('')}</div>` : ''}</div>`;
}
let gmore = 12;
let sel = null;
const wide = matchMedia('(min-width:1180px)');
// Keep the game you are looking at in the same spot when something above it changes
const holdAt = () => {
  const e =
    cur === 'games' && scrollY > 60 && [...document.querySelectorAll('.game')].find(e => e.getBoundingClientRect().bottom > 130);
  return e ? [e.dataset.g, e.getBoundingClientRect().top] : null;
};
const hold = at => {
  const e = at && document.querySelector(`.game[data-g="${CSS.escape(at[0])}"]`),
    d = e ? e.getBoundingClientRect().top - at[1] : 0;
  if (Math.abs(d) > 1) scrollBy({ top: d, behavior: 'instant' });
};
function board() {
  const at = holdAt();
  sheet();
  list_();
  hold(at);
}
function list_() {
  const P = scores.filter(s => st.sport === 'all' || s.g.sp === st.sport || (st.sport === 'saved' && st.saved.includes(s.g.id)));
  out('scores').innerHTML = P.length
    ? '<h2 style="font-size:23px">Playing now</h2><div class="row">' +
      P.map(
        s =>
          `<div class="sbox">${[
            [s.g.an, s.a],
            [s.g.hn, s.h],
          ]
            .map(([n, v]) => {
              const t = team(s.g.sp, n);
              return `<div>${chip(t)}<span>${esc(t.n)}</span><b>${esc(v)}</b></div>`;
            })
            .join('')}<span class="t">${esc(s.t)}</span></div>`,
      ).join('') +
      '</div>'
    : '';
  const f = find.trim().toLowerCase(),
    G = live()
      .filter(
        g =>
          mineOf(g) &&
          (!f ||
            (g.an + ' ' + g.hn + ' ' + g.a + ' ' + g.h + ' ' + team(g.sp, g.an).ab + ' ' + team(g.sp, g.hn).ab)
              .toLowerCase()
              .includes(f)),
      )
      .sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : a.sp < b.sp ? -1 : 1));
  const old = [...new Set(G.map(g => D.stamps[g.st || g.sp]?.[1]).filter(Boolean))].sort()[0];
  $('live').textContent = old ? `Prices loaded ${ago(old)}. Green is a good price.` : '';
  const by = new Map();
  for (const b of every) {
    const L = by.get(b.g);
    L ? L.push(b) : by.set(b.g, [b]);
  }
  const L = G.slice(0, gmore);
  if (wide.matches && !L.includes(sel)) sel = L.find(g => goodFor(by.get(g) || []).length) || L[0] || null;
  let day = '';
  out('board').innerHTML =
    L.map(g => {
      const B = by.get(g) || [],
        good = goodFor(B),
        k = dkey(g),
        three = g.ml.some(o => o && o.length > 2),
        sv = st.saved.includes(g.id),
        open = !wide.matches && opened.has(g.id),
        on = wide.matches && sel === g;
      const cell = (m, s) => {
        const b = B.find(b => b.m === m && b.side === s);
        if (!b) return '<div class="none">–</div>';
        const a = m === 'ml' ? sg(b.odds) : m === 'total' ? (s ? 'U ' : 'O ') + b.line : b.line === 0 ? 'PK' : sg(b.line);
        return `${addBtn(b, 'cell' + (good.includes(b) ? ' good' : ''))
          .replace('aria-label="', `title="${esc(D.books[b.book])}" aria-label="`)
          .replace(
            /">$/,
            `, ${sg(b.odds)} at ${esc(D.books[b.book])}${good.includes(b) ? ', good price' : ''}">`,
          )}<b>${a}</b>${m === 'ml' ? '' : `<span>${sg(b.odds)}</span>`}</button>`;
      };
      const kb = !good.length && kalGood(g),
        mv = ['spread', 'ml', 'total'].some(m => moved(g, m)),
        h = k === day ? '' : `<h2 class="day">${dlong((day = k))}</h2>`;
      return `${h}<article class="game${on ? ' sel' : ''}" data-g="${esc(g.id)}"><div class="gg"><div class="gt"><button type="button" class="star" data-star="${esc(g.id)}" aria-pressed="${sv}" aria-label="Save ${esc(match(g))}"><svg aria-hidden="true"><use href="#star"/></svg></button><span>${new Date(g.k).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}${st.sport === 'all' || st.sport === 'saved' ? `, ${esc(g.sp === 'College football' || g.sp === 'College basketball' ? 'College' : g.sp)}` : ''}</span></div><div class="c">Spread</div><div class="c">To win</div><div class="c">Total</div>
${(three ? [0, 1, 2] : [0, 1])
  .map(x => {
    const t = x < 2 && team(g.sp, x ? g.hn : g.an);
    return `<div class="tm">${t ? chip(t) + `<span${/\S{10}/.test(t.n) ? ' class="ln"' : ''}>${esc(t.n)}</span>` : '<span class="ab" style="background:#fff" aria-hidden="true"></span><span>Draw</span>'}</div>${['spread', 'ml', 'total'].map(m => (x === 2 && m !== 'ml' ? '<div></div>' : cell(m, x))).join('')}`;
  })
  .join('')}</div>
${good.length ? `<p class="gp"><b>Good price: ${esc(short(good[0]))}.</b> ${sg(good[0].odds)} at ${esc(D.books[good[0].book])}. Good at ${sg(need(good[0]))} or better.</p>` : kb ? `<p class="gp"><b>Good price: ${esc(short(kb))}.</b> ${cents(kb.cents)} at Kalshi. Good at ${kmax(kb)}¢ or lower.</p>` : B.some(b => b.ev >= 0 && steady(b)) ? (b => `<p class="gp no">Closest: ${esc(short(b))}, ${sg(b.odds)} at ${esc(D.books[b.book])}. About break-even. Good at ${sg(need(b))} or better.</p>`)(rankEV(B.filter(steady))[0]) : `<p class="gp no">No good price yet.${mv ? ' DraftKings has moved since these prices loaded.' : ''}</p>`}
<button type="button" class="more1" data-open="${esc(g.id)}" ${wide.matches ? `aria-pressed="${on}"` : `aria-expanded="${open}"`}>${wide.matches ? (on ? 'Showing every price' : 'See every price') : open ? 'Hide details' : 'Every sportsbook and details'}</button>${open ? detail(g) : ''}</article>`;
    }).join('') ||
    `<p style="padding:20px 0">${st.sport === 'saved' && !f ? 'No saved games yet. Tap the star next to a game to keep it here.' : 'No games match. Try another team or sport.'}</p>`;
  $('gbtn').hidden = G.length <= gmore;
  out('sidebody').innerHTML = wide.matches && sel ? detail(sel) : '';
}
$('gbtn').onclick = () => {
  gmore += 20;
  board();
};
wide.addEventListener('change', () => {
  if (D) board();
});
document.addEventListener('click', e => {
  if (!D) return;
  const o = e.target.closest('[data-open]'),
    s = e.target.closest('[data-star]');
  if (o) {
    const i = o.dataset.open;
    if (wide.matches) {
      sel = D.games.find(g => g.id === i);
      $('sidebody').scrollTop = 0;
    } else opened.has(i) ? opened.delete(i) : opened.add(i);
    board();
    document.querySelector(`[data-open="${CSS.escape(i)}"]`)?.focus({ preventScroll: true });
  }
  if (s) {
    const i = s.dataset.star;
    st.saved = st.saved.includes(i) ? st.saved.filter(x => x !== i) : [...st.saved, i].slice(-200);
    save();
    draw();
    board();
    document.querySelector(`[data-star="${CSS.escape(i)}"]`)?.focus({ preventScroll: true });
  }
});
const mineOf = g => st.sport === 'all' || (st.sport === 'saved' ? st.saved.includes(g.id) : g.sp === st.sport);
// ---- Price dots: one per sportsbook, further right pays more ----
function dots(g, m, s) {
  const L = g[m]
    .map((o, i) => {
      if (!o) return null;
      const line = m === 'ml' ? 0 : m === 'spread' ? (s ? -o[0] : o[0]) : o[0],
        odds = m === 'ml' ? o[s] : o[1 + s],
        b = price(D, g, m, s, line, odds, i) || price(D, g, m, s, line, odds);
      return (
        b && {
          n: D.books[i],
          ev: b.ev,
          t: (m === 'ml' ? '' : (m === 'spread' ? (line ? sg(line) : 'pick') : line) + ' at ') + sg(odds),
        }
      );
    })
    .filter(Boolean)
    .sort((a, b) => b.ev - a.ev);
  if (!L.length) return '';
  const X = v => Math.round(Math.max(0, Math.min(1, (v + 0.1) / 0.17)) * 100),
    at = {},
    t = L.map(x => `${x.n} ${x.t}`).join(', ');
  return `<button type="button" class="dots" data-dots aria-expanded="false" aria-label="${esc('Best to worst: ' + t)}"><i class="zero" style="left:${X(GOOD)}%"></i>${[
    ...L,
  ]
    .reverse()
    .map(x => {
      const p = X(x.ev),
        n = (at[p >> 1] = (at[p >> 1] || 0) + 1);
      return `<i class="${x.ev >= GOOD ? 'g' : ''}${x.n === FAN ? ' f' : ''}" style="left:${p}%;margin-top:${(n - 1) * -5}px" title="${esc(x.n + ' ' + x.t)}"></i>`;
    })
    .join('')}</button><p class="sm dim" hidden>${esc(t)}.</p>`;
}
// ---- Today's sheet: the best bet, one to skip and what changed ----
const midOf = (g, m) => {
  const v = g[m]
    .filter(Boolean)
    .map(o => (m === 'ml' ? fair(...o)[0] : o[0]))
    .sort((a, b) => a - b);
  return v.length ? v[v.length >> 1] : null;
};
function changes(up) {
  const x = [];
  for (const g of up) {
    if (new Date(g.k) - Date.now() > 4 * 864e5) continue;
    const n = now.get(g),
      w = D.was?.[g.id],
      dk = D.books.indexOf('DraftKings'),
      T = i => team(g.sp, i ? g.hn : g.an).n,
      V = `${T(0)} at ${T(1)}`;
    const a = w ? w.s : g.spread[dk]?.[0],
      b = n?.spread?.[0] ?? (w ? midOf(g, 'spread') : null);
    if (a != null && b != null && Math.abs(a - b) >= 1 && g.sp !== 'NHL' && !g.ml.some(o => o?.length === 3)) {
      const h = b < a ? 0 : 1,
        f = v => {
          v = h ? -v : v;
          return v ? sg(v) : 'even';
        };
      x.push([Math.abs(a - b) * (Math.min(Math.abs(a), Math.abs(b)) <= 3 ? 1.5 : 1), `${T(h)} went from ${f(a)} to ${f(b)}`, V]);
    }
    const c = w ? w.t : g.total[dk]?.[0],
      d = n?.total?.[0] ?? (w ? midOf(g, 'total') : null);
    if (c != null && d != null && Math.abs(c - d) >= (g.sp === 'NBA' || g.sp === 'College basketball' ? 3 : 1.5))
      x.push([
        Math.abs(c - d) / (g.sp === 'NBA' || g.sp === 'College basketball' ? 2.5 : 1.3),
        `Total went from ${c} to ${d} points`,
        V,
      ]);
  }
  const L = x
      .sort((a, b) => b[0] - a[0])
      .slice(0, 4)
      .map(v => [v[1], v[2]]),
    y = new Date(Date.now() - 36 * 36e5).toLocaleDateString('en-CA'),
    N = []; // then players newly ruled out who matter to our projections
  for (const g of up) {
    if (new Date(g.k) - Date.now() > 3 * 864e5) continue;
    const Y = MD?.games[g.id]?.y;
    if (!Y) continue;
    [
      [Y.a, g.an],
      [Y.h, g.hn],
    ].forEach(([t, n]) => {
      const o = (t?.out || []).filter(p =>
        Object.values(NEWS?.inj?.[g.sp] || {}).some(i => i[5] === p && i[2] >= y && i[0] !== 'Active'),
      );
      if (o.length) N.push([`${andList(o.slice(0, 3))} out`, `for ${team(g.sp, n).n}`]);
    });
  }
  const settled = (B, who) => {
    const G = B.filter(b => b.r && Date.now() - new Date(b.k) < 36 * 36e5);
    if (G.length) L.unshift([`${who}: ${tally3(G)}`, 'since yesterday']);
  };
  settled(ME?.bets || [], 'Claude’s bets');
  settled(MY, 'Your bets');
  return [...L, ...N.slice(0, 3)];
}
let wideNews = null;
$('sheet').addEventListener('click', e => {
  if (e.target.closest('summary')) wideNews = !$('sheet').querySelector('details').open;
});
function sheet() {
  if (!D || !Object.keys(every).length) {
    $('sheet').hidden = true;
    return;
  }
  const up = live(),
    day = [...new Set(up.map(dkey))].sort()[0];
  $('sheet').hidden = st.sport !== 'all' || !!find.trim() || !day;
  if ($('sheet').hidden) return;
  const G = new Set(up.filter(g => dkey(g) === day)),
    today_ = dname(day) === 'Today',
    word_ = today_ ? 'today' : 'for ' + dname(day),
    A = every.filter(b => G.has(b.g)),
    ok = b => !offLine(b) && !moved(b.g, b.m) && !beat2(b)?.bad;
  const best = pickTen(A.filter(ok).concat(propPicks([...G]))).find(r => r.t === 2)?.b;
  const skip = A.filter(b => ok(b) && b.ev < -0.02 && b.side < 2 && (!best || b.g !== best.g || b.m !== best.m))
      .map(b => [b, popular(b)])
      .filter(([, p]) => p.score >= 60 && p.yes.length + 0 >= 0)
      .sort((a, b) => b[1].score - a[1].score)[0],
    C = changes(up);
  const px = best && (best.kal || best.kp ? `${cents(best.cents)} at Kalshi` : `${sg(best.odds)} at ${D.books[best.book]}`),
    gd =
      best &&
      (best.kp
        ? `Good at ${orBetter(best.q, true)} or better at any book.`
        : best.kal
          ? `Good at ${kmax(best)}¢ or lower.`
          : `Good at ${sg(need(best))} or better.`);
  out('sheet').innerHTML =
    `<div class="bestb"><p class="lab">Best bet ${esc(word_)}</p>${best ? `<h2>${esc(longName(best))}</h2><p><b>${esc(px)}.</b> ${esc(gd)}</p><p class="sm dim">${esc(match(best.g))}, ${esc(when(best.g))}. Wins about ${Math.round(best.q * 100)}%.</p>${acts(best).replace(/<\/div>$/, '<a class="sm" href="#ten">Top 10</a></div>')}` : `<h2>Nothing good enough yet</h2><p>No price ${esc(word_)} clears our bar. Passing is a fine bet.</p><a class="sm" href="#ten">Top 10</a>`}</div>
${skip ? `<div><p class="lab">Skip this one</p><p><b>${esc(longName(skip[0]))} at ${sg(skip[0].odds)}.</b> ${esc(cap(skip[1].text.split(',')[0]))} like it, but the best price loses about ${cash(-skip[0].ev * 100)} per $100.</p></div>` : ''}
<div><details${(wideNews ?? innerWidth >= 900) ? ' open' : ''}><summary class="lab">What changed${C.length ? ` (${Math.min(5, C.length)})` : ''}</summary>${
      C.length
        ? `<ul>${C.slice(0, 5)
            .map(c => `<li><b>${esc(c[0])}</b> <span class="dim">${esc(c[1])}</span></li>`)
            .join('')}</ul>`
        : `<p>${checked ? 'No big line moves or lineup news.' : 'Checking the latest lines.'}</p>`
    }</details></div>`;
}
