// The Picks tab: top 10, lock, all bets, projections, experts and the price checker.
// Everything else on Kalshi for the games shown, best value first
let kmore = 20;
function kalList(games, T) {
  const box = $('kmore'),
    KL = st.who === 'kalshi' && KAL;
  box.hidden = !KL;
  if (!KL) return;
  const key = b => bare(b) + '|' + b.line,
    used = new Set(T.map(r => key(r.b))),
    L = rankEV(kalBets(games, true).filter(b => !used.has(key(b)) && !lag(b)));
  $('kcount').textContent = L.length
    ? `${L.length} more Kalshi bets for these games, best value first. Extra spreads and totals near the main line are included, so many are versions of the same bet. Values on extra lines are rougher, because most sportsbooks here do not price them.`
    : 'No other Kalshi bets for these games.';
  out('klist').innerHTML = L.slice(0, kmore).map(rowHTML).join('');
  $('kbtn').hidden = L.length <= kmore;
  $('kbtn').textContent = `Show ${Math.min(20, L.length - kmore)} more`;
}
const guessText = b => {
  const e = guess(b);
  if (!e) return '';
  const s = D.books[b.book];
  return e.same
    ? ` DraftKings has barely moved, so ${esc(s)} is probably still close to ${sg(b.odds)}.`
    : ` <b>${esc(s)} is probably near ${b.m === 'ml' ? '' : (b.m === 'spread' ? (e.line ? sg(e.line) : 'pick') : e.line) + ' at '}${sg(e.odds)} now</b> (estimate, from how DraftKings moved).`;
};
// Type the price your app shows and get an answer on the spot
const typed = new Map();
const word3 = r => ['<b>Skip it.</b>', '<b>About break-even.</b>', '<b class="tgt">Good price.</b>'][tier(r)];
function verdict(b, t) {
  if (b.kal) {
    const c = parseFloat(String(t ?? '').replace(/[^\d.]/g, '')) / 100;
    if (!String(t ?? '').trim()) return '';
    if (!(c >= 0.01 && c <= 0.99)) return 'Type the price in cents, from 1 to 99.';
    const r = kalJudge(b.g, b.m, b.side, b.line, c);
    if (!r) return 'Nothing to compare that with yet.';
    return `${word3(r)} ${cents(c)} is worth ${r.ev > 0 ? '+' : ''}${cash(r.ev * 100)} per $100 after the fee. It is ${goodWord(b).toLowerCase()} at ${kmax(r)}¢ or lower.`;
  }
  t = String(t ?? '')
    .replace(/[−–]/g, '-')
    .replace(/\s/g, '');
  if (!t) return '';
  if (/^(ev|even)$/i.test(t)) t = '+100';
  let o = /^[+-]?\d+$/.test(t) ? +t : NaN;
  if (!/^[+-]/.test(t) && b.odds < 0) o = -o; // no sign typed: same sign as the price shown
  if (!(Math.abs(o) >= 100 && Math.abs(o) <= 20000))
    return Math.abs(o) < 100 || isNaN(o) ? 'Type the odds, such as -135 or +120.' : '';
  const lv = Date.now() - asked < 6e5 ? liveBet(b.g, b.m, b.side, b.line, o) : null,
    r = lv || price(D, b.g, b.m, b.side, b.line, o);
  if (!r) return 'Nothing to compare that with yet.';
  return `${word3(r)} ${sg(o)} is worth ${r.ev > 0 ? '+' : ''}${cash(r.ev * 100)} per $100 ${lv ? 'against live prices' : 'against the latest odds refresh'}. It is ${goodWord(b).toLowerCase()} at ${sg(goodAt(r))} or better.`;
}
const askBox = b => {
  const k = id(b);
  return `<div class="ask"><label>${b.kal ? 'Kalshi' : esc(D.books[b.book])} shows${b.m === 'ml' ? '' : ' (at ' + (b.m === 'spread' ? (b.line ? sg(b.line) : 'pick') : b.line) + ')'} <input type="text" autocomplete="off" enterkeyhint="done" maxlength="7" placeholder="${b.kal ? cents(b.cents) : sg(b.odds)}" data-ask="${esc(k)}" value="${esc(typed.get(k) || '')}"></label><p class="sm" role="status">${verdict(b, typed.get(k))}</p></div>`;
};
document.addEventListener('input', e => {
  const k = e.target.dataset?.ask;
  if (!k || !D) return;
  const b = fan.concat(kal).find(x => id(x) === k);
  if (!b) return;
  typed.set(k, e.target.value);
  e.target.closest('.ask').querySelector('p').innerHTML = verdict(b, e.target.value);
});
function care(b) {
  if (b.kp || b.m === 'x') return '';
  const h = hurt(b),
    t = [];
  if (h) t.push(`${b.prop.n} is listed as ${h.s}.`);
  const mv = !b.live && !b.kal && b.m !== 'prop' && b.side < 2 && moved(b.g, b.m);
  if (mv)
    t.push(
      `DraftKings has moved from ${lineText(b.g, b.m, mv.was, b.side)} to ${lineText(b.g, b.m, mv.now, b.side)} since these odds loaded, so recheck this price.`,
    );
  if (oldKal(b) && b.ev <= 0.03)
    t.push(
      `This Kalshi price is from ${kalFrom()}, too old to trust against live chances. It is only good at ${kmax(b)}¢ or lower in your app.`,
    );
  else if (lag(b) && b.kal)
    t.push(
      `That is a much better price than ${b.vs ? 'Polymarket' : 'the sportsbooks'} would suggest, so one of them is probably out of date. It is only good at ${kmax(b)}¢ or lower in your app.`,
    );
  else if (lag(b))
    t.push(
      `Live traders give it ${pc(b.q)}, which does not fit that price. ESPN is probably showing an old DraftKings price, or there is late news. It is only good if your app still has ${sg(goodAt(b))} or better.`,
    );
  if (beat2(b)?.bad) t.push('Live chances have moved, so the price shown here is no longer good enough.');
  if (offLine(b)) t.push('This line is far from every other book. That usually means late news or an out-of-date price.');
  else if (!h && b.m === 'prop' && b.ev > 0.05) t.push('Big gap, so check injury news first.');
  return t.join(' ');
}
function note(b) {
  if (b.m === 'x')
    return `<span class="note"><span>From ${moreFrom()}. ${b.n} sources compared</span><b>${sayNeed(b)}</b></span>`;
  if (b.kp)
    return `<span class="note"><span>From ${b.kp.o ? moreFrom() : kalFrom()}</span><b>Good at ${orBetter(b.q, true)} or better at any book</b></span>`;
  if (b.kal) return `<span class="note"><span>From ${kalFrom()}</span><b>${sayNeed(b)}</b></span>`;
  const w = b.live ? '' : from(b.m === 'prop' ? { sp: 'Props' } : b.g);
  const n = !b.live && b.side < 2 && D.books[b.book] === 'DraftKings' && now.get(b.g)?.[b.m],
    cur = n && (b.m === 'ml' ? sg(n[b.side]) : (b.m === 'total' ? n[0] : sg(b.side ? -n[0] : n[0])) + ' at ' + sg(n[1 + b.side]));
  return `<span class="note${b.live || cur ? ' lv' : ''}"><span>${b.live ? 'Latest price' : cur ? 'Latest: ' + cur : 'Not live' + (w ? ', from ' + w : '')}</span><b>${sayNeed(b)}</b></span>`;
}
let pmore = 12;
const oursText = b => {
  const q = ours(b);
  return q == null ? '' : `Our projection gives it ${pc(q)}.`;
};
function projections(games) {
  const box = $('proj'),
    has = MD && Object.keys(MD.test || {}).length;
  box.hidden = !has;
  tabs();
  if (!has) return;
  const L = games
    .map(g => {
      const p = proj(g),
        q = market(g);
      return p && q != null ? { g, p, q, gap: p.w - q } : null;
    })
    .filter(Boolean)
    .sort((a, b) => (a.g.k < b.g.k ? -1 : a.g.k > b.g.k ? 1 : 0));
  out('plist2').innerHTML =
    L.slice(0, pmore)
      .map(({ g, p, q, gap }) => {
        const up = gap > 0,
          t = up ? g.an : g.hn,
          a = up ? p.w : 1 - p.w - (p.d || 0),
          m = up ? q : p.d != null ? null : 1 - q;
        return `<div class="bet"><div><h3>${esc(g.an)} ${p.a}, ${esc(g.hn)} ${p.h}</h3><div class="sm dim">${esc(g.sp)}. ${esc(when(g))}${p.n ? ', neutral field' : ''}</div></div><div><div class="track"><i style="width:${a * 100}%"></i></div><div class="sm">${esc(t)} win ${pc(a)}.${m != null ? ` Sportsbooks say ${pc(m)}.` : ''}${p.d != null ? ` Draw ${pc(p.d)}.` : ''}</div>${(w => (w.length ? `<div class="sm dim" style="margin-top:4px">${esc(w.join(' '))}</div>` : ''))(who(g))}</div><div class="ev"><b class="gap">${Math.round(Math.abs(gap) * 100)}%</b><div class="sm dim">apart</div></div><span></span></div>`;
      })
      .join('') ||
    '<p style="padding:16px 0">No projections for these games. A sport is left out while our numbers sit too far from the sportsbooks. College football is out during bowl season, because so many players skip those games.</p>';
  $('pbtn').hidden = L.length <= pmore;
  const lg = (MD.log || []).filter(l => solid[l.sp]),
    n = (f, v) => lg.filter(l => l[f] === v).length,
    w = n('r', 1),
    l = n('r', -1),
    cw = n('c', 1),
    cl = n('c', -1);
  if (D) D.games.forEach(proj);
  $('ptest').textContent =
    'Trained on past seasons and tested on games it never saw. ' +
    Object.entries(MD.test)
      .filter(([s]) => solid[s])
      .map(([s, t]) =>
        t.ll
          ? `${s}: as accurate as the closing odds or nearly so over ${t.n} matches (error score ${t.ll.toFixed(3)} against ${t.bookll.toFixed(3)})`
          : `${s}: picked ${pc(t.win).replace(/\.0%/, '%')} of winners in ${t.n.toLocaleString()} games${t.ours ? `, missing the margin by ${t.ours.toFixed(1)} on average against ${t.book.toFixed(1)} for the closing line${t.ats ? `, and went ${t.ats[0]}-${t.ats[1]} when it disagreed by 2 points or more` : ''}` : ''}`,
      )
      .join('. ') +
    '. That is close to the sportsbooks, but not a proven edge over them.';
  $('plog').textContent =
    w + l
      ? `Real record so far: ${w}-${l} on winners${cw + cl ? `, ${cw}-${cl} against the spread` : ''}. About 52.4% against the spread is break-even at -110.`
      : 'Real record: nothing graded yet. Each projection is logged before the game and graded after it.';
}
function rowHTML(b) {
  const p = popular(b),
    pop = st.tab === 'pop' && b.m !== 'prop';
  return `<div class="bet"><div><h3>${esc(label(D, b))}</h3><div class="sm dim">${esc(b.g.sp)}. ${esc(match(b.g))}, ${esc(when(b.g))}</div>${note(b)}</div>
<div><div class="track ${pop ? 'm' : ''}"><i style="width:${pop ? p.score : b.q * 100}%"></i></div><div class="sm">${pop ? esc(p.text) + '. ' : ''}Wins ${pc(b.q)}. ${b.kal ? `<b>${cents(b.cents)}</b> at Kalshi, like ${sg(Math.round(b.odds))} after the fee.` : `<b>${sg(b.odds)}</b> at ${esc(D.books[b.book])} pays ${pays(b.odds)}.`}${!pop && p.text ? ` <span class="dim">${esc(p.text)}.</span>` : ''}${oursText(b) ? ` <span class="dim">${oursText(b)}</span>` : ''}${b.n < 5 ? ` <span class="dim">Only ${b.n} books compared.</span>` : ''}${care(b) ? ` <b>${esc(care(b))}</b>` : ''}</div></div>
<div class="ev">${evHTML(b.ev)}<div class="sm dim">per $100</div></div>${b.kal ? '<span></span>' : `${addBtn(b)}${st.slip.includes(id(b)) ? '✓' : '+'}</button>`}</div>`;
}
function list() {
  const all = st.type === 'all',
    kinds = all ? Object.keys(TYPE) : [st.type];
  out('list').innerHTML =
    kinds
      .map(k => {
        const R = rank(shown.filter(b => b.m === k)).slice(0, all ? 5 : 15);
        return R.length ? (all ? `<h3 class="grp">${TYPE[k]}</h3>` : '') + R.map(rowHTML).join('') : '';
      })
      .join('') ||
    `<p style="padding:20px 0">${st.tab === 'pop' ? 'No expert picks or public betting data for these games yet. Try another day or sport.' : 'No bets match. Try another day, sport or bet type.'}</p>`;
}
let lit = '';
function hero() {
  const L = lock(
      shown.filter(b => !moved(b.g, b.m)),
      D,
    ),
    b = L || rankEV(shown.filter(b => !offLine(b)))[0];
  $('lk').textContent =
    st.day === 'all' ? 'Best lock on the board' : 'Lock of the day' + (dname(st.day) === 'Today' ? '' : ', ' + dname(st.day));
  if (!b) {
    out('balls').innerHTML = $('ballcap').textContent = '';
    $('pick').textContent = D.games.length ? 'No games left' : 'Waiting for odds';
    out('lockbody').innerHTML = D.games.length
      ? '<p>New games arrive with the next refresh.</p>'
      : '<p>The first odds have not loaded yet. This page fills in by itself after the first refresh runs.</p>';
    return;
  }
  $('pick').textContent = L ? label(D, b) + (b.m === 'total' ? ' ' + (UNIT[b.g.sp] || 'points') : '') : 'No lock today';
  const log = D.history.find(h => h.r === 'Pending' && h.d === st.day && (!L || h.p.indexOf(label(D, b)) !== 0));
  if (st.day !== dkey({ k: Date.now() }) && !L) $('pick').textContent = 'No lock here';
  const why = [],
    g = b.g,
    c = b.m === 'total' ? g.ou : g.ats;
  if (L) {
    const other = g[b.m]
        .filter((o, i) => o && i !== b.book)
        .map(o => (b.m === 'ml' ? o[b.side] : b.m === 'spread' ? (b.side ? -o[0] : o[0]) : o[0]))
        .sort((x, y) => x - y),
      mid = other[Math.floor((other.length - 1) / 2)];
    if (b.m === 'ml') why.push(`The other ${other.length} books typically offer ${sg(mid)}.`);
    else
      why.push(
        mid === b.line
          ? `The other ${other.length} books mostly have the same line at a worse price.`
          : `The other ${other.length} books are mostly at ${b.m === 'spread' ? sg(mid) : mid}, so this one stands out. That gap may close fast.`,
      );
    why.push(`Stop taking it if the price gets worse than ${sg(b.even)}.`);
  } else
    why.push(
      b.ev > 0
        ? 'Its edge is too small, or too few books price it.'
        : 'Skipping is the right play when every price is against you.',
    );
  const p = popular(b);
  if (p.text) why.push(`On this side: ${p.text}.`);
  if (oursText(b)) why.push(oursText(b));
  if (log) why.push(`Earlier today the lock was ${log.p}, ${log.o}. It still counts in the record.`);
  if (g.wx) why.push('Weather: ' + g.wx + '.');
  out('lockbody').innerHTML =
    (L
      ? `<div class="buy"><span class="price">${sg(b.odds)} <small>at ${esc(D.books[b.book])}</small></span>${addBtn(b)}<span style="padding:0 18px">${st.slip.includes(id(b)) ? 'In your slip' : 'Add to slip'}</span></button></div>`
      : `<p>Nothing here clears the bar. The closest is ${esc(full(b))}, ${sg(b.odds)} at ${esc(D.books[b.book])}.</p>`) +
    note(b) +
    (L ? acts(b) : '') +
    `<p style="margin-top:14px">${esc(g.sp)}. ${esc(match(g))}, ${esc(when(g))}</p><div class="facts"><div><b>${Math.round(b.q * 100)}%</b><span class="dim sm">win chance</span></div><div><b>${b.ev > 0 ? '+' : ''}${cash(b.ev * 100)}</b><span class="dim sm">value per $100</span></div><div><b>${pays(b.odds)}</b><span class="dim sm">profit on $${st.stake}</span></div></div><ul id="why">${why.map(w => `<li>${esc(w)}</li>`).join('')}</ul>`;
  const n = Math.round(b.win * 100),
    t = `Out of 100 bets like this, about ${n} win and ${100 - n} ${b.push > 0.005 ? 'lose or tie' : 'lose'}.`;
  out('balls').innerHTML = Array.from(
    { length: 100 },
    (_, i) => `<svg class="${i < n ? 'on' : ''}" style="--i:${i}"><use href="#${ICON[g.sp] || 'any'}"/></svg>`,
  ).join('');
  $('balls').className = lit === t ? '' : 'boot';
  lit = t;
  $('balls').setAttribute('aria-label', t);
  $('ballcap').textContent = t;
}
function ten(games) {
  chips(
    'who',
    [
      ['all', 'All'],
      ['fan', 'FanDuel'],
      ['kalshi', 'Kalshi'],
      ['live', 'Live now'],
    ],
    st.who,
    v => {
      st.who = v;
      kmore = 20;
    },
    () => ten(games),
  );
  const X = experts();
  const mine = st.who === 'fan',
    LV = st.who === 'live',
    KL = st.who === 'kalshi',
    A = (LV ? liveBets : KL ? kal.concat(propPicks(games)) : mine ? fan : shown.concat(propPicks(games)))
      .filter(b => games.includes(b.g))
      .concat(
        LV || mine
          ? []
          : morePicks(games, st.sport === 'all' ? e => st.day === 'all' || dkey(e) === st.day : null).filter(b => !KL || b.kal),
      ),
    risky = b =>
      offLine(b) ||
      hurt(b) ||
      lag(b) ||
      (!b.live && !b.kal && b.m !== 'prop' && b.m !== 'x' && moved(b.g, b.m) && !(mine && b.ev < 0)),
    L = A.filter(b => !risky(b)),
    T = (tenNow = pickTen(L)),
    who = a => [...new Set(a)].join(', '),
    good = T.filter(r => r.t === 2).length,
    fairly = T.filter(r => r.t).length;
  $('tenhead').textContent =
    (KL
      ? 'Kalshi ' + (T.length === 10 ? 'top 10' : 'top bets')
      : LV
        ? 'Live ' + (T.length === 10 ? 'top 10' : 'top bets')
        : mine
          ? 'FanDuel ' + (T.length === 10 ? 'top 10' : 'top bets')
          : T.length === 10
            ? 'Top 10 bets'
            : 'Top bets') +
    (st.day === 'all' ? ' on the board' : dname(st.day) === 'Today' ? ' of the day' : ' for ' + dname(st.day));
  if (!document.activeElement?.dataset?.ask)
    out('tenlist').innerHTML =
      T.map((r, i) => {
        const b = r.b,
          p = r.p,
          x = [];
        if (b.kp) x.push(`${propSays(b.kp)} This leans on the markets, which have been the better guess.`);
        else if (p.text)
          x.push(
            (b.m === 'prop' && !p.yes.length ? 'Experts are on the other side' : 'Backed by ' + p.text) +
              (p.yes.length || p.no.length
                ? ` (${[p.yes.length ? 'for: ' + who(p.yes) : '', p.no.length ? 'against: ' + who(p.no) : ''].filter(Boolean).join('; ')})`
                : '') +
              '.' +
              (p.off ? ' Some picks were on a different line.' : ''),
          );
        else if (X && b.m !== 'x') x.push('No published expert picks found.');
        if (b.m !== 'x' && oursText(b)) x.push(oursText(b));
        if (care(b)) x.push(care(b));
        if (mine) {
          const o = every.find(q => bare(q) === bare(b));
          if (o && o.book !== b.book && o.ev > b.ev + 0.005 && !offLine(o))
            x.push(
              `${D.books[o.book]} has a better price: ${o.m === 'ml' ? '' : (o.m === 'spread' ? sg(o.line) : o.line) + ' at '}${sg(o.odds)}.`,
            );
        }
        return `${i === fairly ? `<li class="turn">${i ? 'The price is against you on the rest. They only fill out the list.' : 'No price is in your favor right now. These are the least bad.'}</li>` : i === good ? `<li class="turn">${i ? 'The rest are close to break-even.' : 'Nothing clears our bar for a good price right now. These are close to break-even.'}</li>` : ''}<li class="pick"><span class="rk">${i + 1}</span><div><h3>${esc(b.txt ? b.txt : b.kp ? `${b.prop.n}, ${what(b.prop.k, b.line, b.side).toLowerCase()}` : b.m === 'total' ? label(D, b) + ' ' + (UNIT[b.g.sp] || 'points') : label(D, b))}</h3><p class="sm dim">${esc(b.m === 'x' && b.e.t === 'match' ? `${b.e.sp}. ${b.e.a} vs ${b.e.h}` : match(b.g))}, ${esc(when(b.g))}</p></div><div class="px">${inCents(b) ? cents(b.cents) : sg(b.odds)}<span>${inCents(b) ? 'Kalshi' : esc(D.books[b.book])}</span></div>
<div class="more"><div class="act"><b class="${r.t === 2 ? 'tgt' : ''}">${['Against you', 'Break-even', 'Good price'][r.t]}</b><span class="dim sm">${b.ev < 0 ? '−' : '+'}${Math.abs(b.ev * 100).toFixed(1)}% value</span><span style="flex:1"></span>${b.live || b.kal || b.kp || b.m === 'x' ? '' : `${addBtn(b)}${st.slip.includes(id(b)) ? '✓' : '+'}</button>`}</div>${note(b)}<p class="sm" style="margin-top:5px">Wins ${pc(b.q)}, value ${b.ev > 0 ? '+' : ''}${cash(b.ev * 100)} per $100.${inCents(b) ? ` Like ${sg(Math.round(b.odds))} after Kalshi’s fee.` : ''}${mine ? guessText(b) : ''} <span class="dim">${esc(x.join(' '))}</span></p>${(mine || KL) && b.m !== 'prop' && b.m !== 'x' ? askBox(b) : ''}${acts(b)}</div></li>`;
      }).join('') ||
      `<li style="padding:20px 0">${KL ? (KAL ? 'No Kalshi prices for these games right now. Try another day or sport.' : checked ? 'Kalshi prices did not load. The page tries again every 2 minutes.' : 'Loading Kalshi prices.') : LV ? 'No live prices for these games yet. They cover NBA, NFL, NHL and college football games in the next day and a half.' : 'No games left for this day.'}</li>`;
  $('tenshare').hidden = !T.length;
  kalList(games, T);
  fanProps(games);
  const cut = rankEV(A.filter(b => risky(b) && b.ev > 0)).slice(0, 3);
  $('tenlead').textContent =
    (KL
      ? `Kalshi prices are in cents and pay $1 if you win. Its trading fee is already counted.${KAL ? ` Prices are from ${kalFrom()} and reload about every 10 to 15 minutes.` : ''} Games in the next day and a half are checked against live Polymarket chances, later ones against the sportsbooks. Type the price in your Kalshi app under any pick for a yes or no.`
      : LV
        ? `DraftKings' current prices, each checked against what Polymarket traders are paying for the same line. ${asked ? 'Updated ' + new Date(asked).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + ', and again every 2 minutes.' : 'Loading live prices.'} ESPN supplies the DraftKings price and it can run behind, so check your app.`
        : mine
          ? 'Only bets and prices at FanDuel, each compared with the other sportsbooks. For games in the next day and a half, the price to beat and the estimate of where FanDuel is now update every 2 minutes. Type the price in your FanDuel app under any pick for a yes or no.'
          : 'Every spread, moneyline, total and player prop together, ranked by value and how steady the payout is. A good price is one that should earn 3% or more. We replayed this method on 9,296 past college football games: bets worth 3% or more made about 5%, give or take 3, and bets worth less than 2% only broke even. Expert picks are shown but do not change the order. Game bets use whichever sportsbook pays best. Soccer is never called good, because the same bets lost about 4% on past matches. Player props, halves, quarters and other sports count half their value until they have a record. Futures are left out, because they tie your money up for months. They use DraftKings’ NBA prices and Kalshi, where our free prop prices come from.') +
    (LV || mine ? ' At most two come from any one game.' : ' Each game can have up to two game bets and two player props.');
  const m = A.filter(b => !['ml', 'prop', 'x'].includes(b.m) && !T.some(r => r.b === b))
    .map(b => [b, popular(b)])
    .filter(x => x[1].n >= 4 && x[1].yes.length + 0 > x[1].no.length)
    .sort((x, y) => y[1].yes.length - y[1].no.length - x[1].yes.length + x[1].no.length)[0];
  $('tencut').innerHTML = cut.length
    ? '<b>Too risky to rank:</b> ' +
      cut
        .map(b => esc(`${full(b)}, ${b.kal ? cents(b.cents) + ' at Kalshi' : sg(b.odds) + ' at ' + D.books[b.book]}. ${care(b)}`))
        .join('<br>')
    : '';
  $('tenmiss').textContent =
    m && m[0].ev < 0
      ? `Left out: ${full(m[0])}. ${m[1].text.split(',')[0]} like it, but the ${KL ? 'Kalshi' : LV ? 'DraftKings' : mine ? 'FanDuel' : 'best'} price loses about ${cash(-m[0].ev * 100)} per $100.`
      : '';
}
function hands() {
  out('hands').innerHTML = D.hot
    .map(h => {
      let luck = '';
      if (h.w != null) {
        const n = h.w + h.l;
        let c = 1,
          t = 0;
        for (let i = 0; i <= n; i++) {
          if (i >= h.w) t += c;
          c = (c * (n - i)) / (i + 1);
        }
        t /= 2 ** n;
        luck = ` Flipping coins would do this well about 1 time in ${Math.round(1 / t)}.`;
      }
      const P = h.picks
        .map(p =>
          every.find(
            b => b.g.sp === p.sp && b.m === p.m && [b.g.a, b.g.h].includes(p.t) && b.side === (p.s ?? (b.g.h === p.t ? 1 : 0)),
          ),
        )
        .filter(Boolean)
        .sort((a, b) => (a.g.k < b.g.k ? -1 : 1));
      const T = (h.text || []).filter(() => !h.until || new Date(h.until) > Date.now());
      const li = P.slice(0, 5)
        .map(
          b =>
            `<li><span><b>${esc(b.m === 'ml' ? label(D, b) : label(D, b))}</b><br><span class="sm">${b.m === 'total' ? esc(match(b.g)) + ', ' : ''}${esc(when(b.g))}</span></span><span><b>${sg(b.odds)}</b> ${esc(D.books[b.book])}<br><span class="sm">value ${b.ev > 0 ? '+' : ''}${cash(b.ev * 100)}</span></span></li>`,
        )
        .concat(T.map(t => `<li><span><b>${esc(t)}</b><br><span class="sm">Tonight, player bet</span></span></li>`))
        .join('');
      return `<article class="hand"><h3>${esc(h.n)}</h3><div class="sm"><a href="${/^https:\/\//.test(h.u) ? esc(h.u) : '#'}">${esc(h.o)}</a>, ${esc(h.sp)}</div><p class="run">${esc(h.run)}</p><p class="sm">${esc(h.more)}${luck}</p><ul>${li || '<li>These games have started. New picks come with the next refresh.</li>'}</ul>${P.length > 5 ? `<p class="sm" style="padding-top:8px">Plus ${P.length - 5} more picks this week.</p>` : ''}</article>`;
    })
    .join('');
}
function sides() {
  const g = cg(),
    av = has(g),
    k = $('cm').value,
    v = $('cs').value;
  $('cm').innerHTML = av.map(m => `<option value="${m}">${ONE[m]}</option>`).join('');
  $('cm').value = av.includes(k) ? k : av[0];
  const m = $('cm').value,
    T = m === 'total' ? ['Over', 'Under'] : [g.an, g.hn];
  if (m === 'ml' && g.ml.some(o => o && o.length > 2)) T.push('Draw');
  $('cs').innerHTML = T.map((t, i) => `<option value="${i}">${esc(t)}</option>`).join('');
  $('cs').value = v !== '' && v < T.length ? v : '0';
  $('cl').disabled = m === 'ml';
}
const cg = () => D.games[+$('cg').value];
function preset() {
  const g = cg(),
    m = $('cm').value,
    s = +$('cs').value,
    b = every.find(b => b.g === g && b.m === m && b.side === s);
  if (!b) return;
  $('cl').value = m === 'ml' ? '' : b.line;
  $('co').value = b.odds;
}
// Fetch the live price for whatever line is typed in, then check again
let tried = '';
async function askLive(g, m, L) {
  const e = LINES && liveOf(g);
  if (!e) return;
  const ids = wants(e, m, L).filter(t => book[t] == null),
    k = ids.join();
  if (!ids.length || k === tried) return;
  tried = k;
  setTimeout(() => {
    tried = '';
  }, 6e4);
  Object.assign(book, await quotes(ids));
  if (ids.some(t => book[t] != null)) check();
  setTimeout(() => ids.forEach(t => delete book[t]), 12e4);
}
function check() {
  if ($('cg').value === '') {
    $('ans').textContent = 'No upcoming games to check.';
    return;
  }
  const g = cg(),
    m = $('cm').value,
    l = m === 'ml' ? 0 : parseFloat($('cl').value),
    o = parseFloat($('co').value);
  if (!(Math.abs(o) >= 100) || isNaN(l)) {
    $('ans').textContent = 'Enter a line and American odds, such as -110 or +150.';
    $('ans2').textContent = '';
    return;
  }
  const sd = +$('cs').value,
    lv = sd < 2 && liveBet(g, m, sd, l, o),
    b = lv || price(D, g, m, sd, l, o);
  if (!lv && sd < 2) askLive(g, m, m === 'spread' && sd ? -l : l);
  if (!b) {
    $('ans').textContent = 'No book on this board lists that line, so there is nothing to compare it with.';
    $('ans2').textContent = '';
    return;
  }
  $('ans').textContent =
    b.ev > 0 ? `In your favor by about ${cash(b.ev * 100)} per $100` : `Against you by about ${cash(-b.ev * 100)} per $100`;
  $('ans2').textContent =
    `${label(D, b)} wins ${pc(b.q)} of the time${b.push > 0.005 ? `, not counting the ${pc(b.push)} chance of a tie with the line` : ''}. You need ${sg(b.even)} or better.${lv ? ' Checked against live prices.' : ' Checked against the latest odds refresh.'}`;
}
function picks() {
  chips(
    'tabs',
    Object.entries(TABS)
      .filter(([k]) => k !== 'pop' || experts())
      .map(([k, v]) => [k, v[0]]),
    st.tab,
    v => {
      st.tab = v;
    },
    picks,
  );
  $('tabnote').textContent = TABS[st.tab][1];
  chips(
    'types',
    [['all', 'All types'], ...Object.entries(TYPE)],
    st.type,
    v => {
      st.type = v;
    },
    picks,
  );
  list();
}
$('pbtn').onclick = () => {
  pmore += 12;
  projections(Games);
};
$('kbtn').onclick = () => {
  kmore += 20;
  ten(Games);
};
