// The slip, "I took it", and settling a visitor's own bets.
// Best single book that offers every leg. Same-game legs move together, so they can't be multiplied.
// A parlay of game bets at one sportsbook uses that book's own odds. Same-game parlays and player props have no public odds, so for those
// the page works out the chance they all win (sgp.js) and the price to look for.
function parlay(L) {
  if (L.length < 2) return null;
  if (L.some(b => b.m === 'prop') || new Set(L.map(b => b.g)).size < L.length) {
    const J = together(L);
    if (!J || clash(L)) return { cant: clash(L) || 'A draw can’t be combined with other bets on the same game here.' };
    if (!(J.p > 0.0005)) return { cant: 'These can hardly ever win together, so there is no fair price to show.' };
    return { sgp: true, ...J, need: goodAt({ win: J.p, lose: 1 - J.p }) };
  }
  let best = null;
  D.books.forEach((n, i) => {
    let d = 1,
      p = 1;
    for (const b of L) {
      const o = b.g[b.m][i];
      if (!o) return;
      const odds = b.m === 'ml' ? o[b.side] : o[1 + b.side],
        x = price(D, b.g, b.m, b.side, b.m === 'ml' ? 0 : b.m === 'spread' ? (b.side ? -o[0] : o[0]) : o[0], odds, i);
      if (!x) return;
      d *= dec(odds);
      p *= x.q;
    }
    const e = p * d - 1;
    if (!best || e > best.ev) best = { book: n, d, p, ev: e };
  });
  return best || { none: true };
}
const clash = L =>
  L.some((a, i) => L.some((b, j) => j > i && a.g === b.g && a.m === 'total' && b.m === 'total' && a.side !== b.side)) ||
  L.some((a, i) => L.some((b, j) => j > i && a.pid && a.pid === b.pid && a.prop?.k === b.prop?.k))
    ? 'Two of these are opposite or repeat bets on the same thing. Remove one.'
    : '';
let sgpPaid = '';
const sgpSay = P => {
  const t = sgpPaid.replace(/[−–]/g, '-').replace(/\s/g, ''),
    o = /^[+-]?\d+$/.test(t) ? +t : NaN;
  if (!t) return '';
  if (!(Math.abs(o) >= 100)) return 'Type the odds, such as +350.';
  const e = P.p * dec(o) - 1;
  return `<b>${e >= GOOD ? 'Good price.' : e >= 0 ? 'About break-even.' : 'Skip it.'}</b> ${sg(o)} is worth ${e > 0 ? '+' : ''}${cash(e * 100)} per $100.`;
};
const legName = b => (b.m === 'prop' ? longName(b) : label(D, b));
function slip() {
  const L = st.slip.map(slipBet).filter(Boolean),
    P = parlay(L),
    ok = P && P.book;
  if (!L.length) slipOpen = false;
  $('slip').hidden = !L.length;
  $('sbar').setAttribute('aria-expanded', slipOpen);
  $('sbody').hidden = !slipOpen;
  $('sbar').innerHTML =
    `<b>Your slip${L.length ? ': ' + L.length + (L.length > 1 ? ' bets' : ' bet') : ''}</b><span class="d">${!L.length ? 'Tap any price to add it' : ok ? `Parlay ${sg(amer(P.d))}, wins ${pc(P.p)}` : P?.sgp ? `Parlay, good at ${sg(P.need)}` : slipOpen ? 'Close' : 'Open'}</span>`;
  if (document.activeElement?.id === 'spaid') return; // someone is typing in it
  $('sbody').innerHTML = !L.length
    ? '<p class="d">Nothing here yet. Add bets from the lists above to see what they pay alone or together.</p>'
    : `<ul>${L.map(b => `<li><div><b>${esc(legName(b))}</b><div class="sm d">${esc(match(b.g))}. Wins ${pc(b.q)}</div></div><div style="text-align:right">${b.nopx ? '<b>–</b>' : `<b>${b.m === 'prop' && inCents(b) ? cents(b.cents) : sg(b.odds)}</b><div class="sm d">${esc(b.m === 'prop' && inCents(b) ? 'Kalshi' : D.books[b.book])}</div>`}</div><button type="button" data-add="${esc(slipKey(b))}" aria-label="Remove ${esc(legName(b))}">×</button><button type="button" class="tk" data-took="slip:${esc(slipKey(b))}">${taken(b) ? 'You took this' : 'I took it'}</button></li>`).join('')}</ul>` +
      (ok
        ? `<div class="par"><b>${st.stake > 0 ? `$${st.stake} pays $${(st.stake * (P.d - 1)).toFixed(2)} profit` : ''}</b><p>As a ${L.length}-bet parlay at ${esc(P.book)}, ${sg(amer(P.d))}. It wins about ${pc(P.p)} of the time, and its value is ${P.ev > 0 ? '+' : ''}${cash(P.ev * 100)} per $100.</p></div>`
        : P?.sgp
          ? `<div class="par"><b>Good at ${sg(P.need)} or better</b><p>${L.length === 2 ? 'Both' : `All ${L.length}`} win about ${pc(P.p)} of the time. The fair price is ${sg(Math.round(amer(1 / P.p)))}.${Math.abs(P.p / P.apart - 1) > 0.04 ? ` These bets ${P.p > P.apart ? 'help each other' : 'work against each other'}: as separate events it would be ${pc(P.apart)}.` : ''}</p>${P.rough ? '<p class="sm">We have not measured how player stats move together in this sport, so treat this as rough.</p>' : ''}<label class="sm" style="display:block;margin-top:10px;font-weight:600">What does your sportsbook pay?<input id="spaid" type="text" autocomplete="off" enterkeyhint="done" maxlength="7" placeholder="+350" value="${esc(sgpPaid)}" style="max-width:130px;color:#10201a;display:block;margin-top:4px"></label><p id="spsay" role="status" style="margin-top:6px">${sgpSay(P)}</p></div>`
          : P
            ? `<p class="d" style="padding-top:12px">${P.cant || 'No single book on this board lists all of these bets, so they can’t be combined.'}</p>`
            : '') +
      '<p class="sm d" style="padding-top:12px">This only tracks bets for you. It does not place them.</p>' +
      (L.length > 1 && !P?.cant ? '<button type="button" class="sbtn" data-took="parlay">I took the parlay</button>' : '') +
      '<button type="button" id="sclear" class="sbtn">Clear slip</button>';
  if ($('spaid'))
    $('spaid').oninput = e => {
      sgpPaid = e.target.value;
      $('spsay').innerHTML = sgpSay(P);
    };
  if ($('sclear'))
    $('sclear').onclick = () => {
      st.slip = [];
      save();
      draw();
    };
}
// the bets behind the "I took it" and "Share" buttons on the page
let MY = [];
function okBet(b) {
  return (
    b &&
    typeof b === 'object' &&
    typeof b.p === 'string' &&
    typeof b.t === 'string' &&
    !isNaN(new Date(b.k)) &&
    Number.isFinite(b.odds) &&
    Math.abs(b.odds) >= 100 &&
    b.stake > 0 &&
    (Array.isArray(b.legs) ? b.legs.every(l => l && typeof l === 'object' && !isNaN(new Date(l.k))) : typeof b.A === 'string')
  );
}
const keep = () => {
  try {
    localStorage.setItem('edge-bets', JSON.stringify(MY));
    return true;
  } catch (e) {
    return false;
  }
};
const bkey = b => [b.g.id, b.m, b.m === 'prop' ? nameKey(b.prop.n) + b.prop.k : '', b.side].join('|');
const taken = b => MY.some(x => !x.r && (x.key === bkey(b) || x.legs?.some(l => l.key === bkey(b))));
const legBtns = b =>
  (b.pickSide && b.prop.k !== 'ftd' ? [0, 1] : [b.side])
    .map(s => {
      const k = slipKey({ ...b, side: s }),
        on = st.slip.includes(k),
        w =
          !b.pickSide || b.prop.k === 'ftd' ? '' : YN.has(b.prop.k) && b.line < 1 ? (s ? ' no' : ' yes') : s ? ' under' : ' over';
      return `<button type="button" data-add="${esc(k)}" aria-pressed="${on}" aria-label="${on ? 'Remove' : 'Add'}${w} ${esc(b.prop.n)} ${on ? 'from' : 'to'} parlay">+${w || ' Parlay'}</button>`;
    })
    .join('');
const acts = b => {
  const k = id(b) + '|' + b.line;
  reg.set(k, b);
  return `<div class="acts"><button type="button" data-took="${esc(k)}"${taken(b) ? ' class="did"' : ''}>${taken(b) ? 'You took this' : 'I took it'}</button>${b.m === 'prop' ? legBtns(b) : ''}<button type="button" data-share="${esc(k)}" aria-label="Share ${esc(longName(b))}">Share</button></div>`;
};
const legOf = b => ({
  key: bkey(b),
  gid: b.g.id,
  sp: b.g.sp,
  k: b.g.k,
  A: b.g.an,
  H: b.g.hn,
  m: b.m,
  side: b.side,
  line: b.line,
  odds: Math.round(b.odds),
  p: longName(b),
  ...(b.g.ml.some(o => o?.length === 3) ? { three: 1 } : {}),
  ...(b.m === 'x' ? { x: b.x, f: b.e.t === 'field' ? 1 : 0 } : {}),
  ...(b.m === 'prop' ? { who: b.prop.n, pid: b.pid, stat: b.prop.k } : {}),
});
let form = null;
const dlg = $('dlg');
const shut = () => {
  form = null;
  dlg.close();
};
function took(L, odds) {
  // one bet, or several as a parlay
  const b = L[0],
    one = L.length === 1,
    prop = one && b.m === 'prop',
    kal_ = one && inCents(b),
    books = [...D.books, 'Kalshi', 'Other'],
    bk = kal_ ? 'Kalshi' : one ? D.books[b.book] : odds?.book || D.books[1],
    price_ = one ? (kal_ ? cents(b.cents) : sg(Math.round(b.odds))) : odds?.d ? sg(amer(odds.d)) : '';
  form = { L, one, prop };
  $('dbody').innerHTML =
    `<form method="dialog" id="tform"><h2>${one ? 'I took it' : `${L.length}-bet parlay`}</h2><p style="font-weight:600;margin-bottom:4px">${L.map(b => esc(prop && b.pickSide ? b.prop.n + ', ' + STAT[b.prop.k][1] : longName(b))).join('<br>')}</p><p class="sm dim">${one ? esc(b.m === 'x' ? (b.e.t === 'field' ? b.e.sp : `${b.e.a} vs ${b.e.h}`) : match(b.g) + ', ' + when(b.g)) : 'Every bet has to win.'}</p>
<div class="form2"><label>Sportsbook<select id="tb">${books.map(x => `<option${x === bk ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
${prop && !YN.has(b.prop.k) ? `<label>Side<select id="ts"><option value="0"${b.side ? '' : ' selected'}>Over</option><option value="1"${b.side ? ' selected' : ''}>Under</option></select></label>` : prop && b.pickSide && b.prop.k !== 'ftd' ? `<label>Side<select id="ts"><option value="0">Yes</option><option value="1">No</option></select></label>` : ''}
${one && b.m !== 'ml' && b.m !== 'x' && !(prop && YN.has(b.prop.k)) ? `<label>Line<input id="tl" type="number" step="0.5" value="${b.line}"></label>` : ''}<label><span id="tol"></span><input id="to" type="text" autocomplete="off" maxlength="7" value="${esc(price_)}"></label><label>Amount bet, in dollars<input id="tm" type="number" min="0.01" step="0.01" inputmode="decimal" value="${st.stake > 0 ? st.stake : 100}"></label></div>
<p class="sm" id="tmsg" role="status"></p><div class="acts"><button type="submit" class="main">Save bet</button><button type="button" data-shut>Cancel</button></div><p class="sm dim" style="margin-top:12px">This only keeps track. It does not place a bet.</p></form>`;
  const say = () => {
    const k = $('tb').value === 'Kalshi';
    $('tol').textContent = k ? 'Price in cents' : 'Odds';
    $('to').placeholder = k ? '55¢' : '-110';
    const o = typedOdds(),
      m = +$('tm').value;
    $('tmsg').textContent = o && m > 0 ? `Wins $${((dec(o) - 1) * m).toFixed(2)} if it hits${k ? ', after the fee' : ''}.` : '';
  };
  $('tform').oninput = say;
  let was = bk === 'Kalshi';
  $('tb').onchange = () => {
    const k = $('tb').value === 'Kalshi';
    if (k !== was) $('to').value = '';
    was = k;
    say();
  };
  say();
  dlg.showModal();
  $('tform').onsubmit = e => {
    e.preventDefault();
    const o = typedOdds(),
      m = +$('tm').value,
      l = $('tl') ? parseFloat($('tl').value) : b.line,
      k = $('tb').value === 'Kalshi';
    if (!o)
      return void ($('tmsg').textContent = k
        ? 'Type the price in cents, from 1 to 99.'
        : 'Type the odds you got, such as -110 or +150.');
    if (!(m > 0 && m < 1e7)) return void ($('tmsg').textContent = 'Type how much you bet.');
    if (one && !Number.isFinite(l)) return void ($('tmsg').textContent = 'Type the line you got.');
    const side = $('ts') ? +$('ts').value : b.side,
      B = one ? { ...b, side, line: l, odds: o } : null,
      base = {
        t: new Date().toISOString(),
        odds: o,
        stake: Math.round(m * 100) / 100,
        book: $('tb').value,
        ...(k ? { c: Math.round(parseFloat($('to').value.replace(/[^\d.]/g, '')) * 10) / 10 } : {}),
      };
    let ev = null;
    if (one) {
      if (b.m === 'prop') {
        const r = b.row,
          q = r ? fairChance(r, b.g, l).q : b.q;
        ev = (side ? (r ? 1 - q : q) : q) * dec(o) - 1;
      } else if (b.m === 'x') ev = b.q * dec(o) - 1;
      else
        ev = (Date.now() - asked < 6e5 ? liveBet(b.g, b.m, side, l, o) : null)?.ev ?? price(D, b.g, b.m, side, l, o)?.ev ?? null;
    } else if (odds?.p) ev = odds.p * dec(o) - 1;
    const rec = one
      ? { ...legOf(B), ...base }
      : {
          ...base,
          sp: 'Parlay',
          k: L.map(b => b.g.k)
            .sort((x, y) => new Date(x) - new Date(y))
            .at(-1),
          p: `${L.length}-bet parlay`,
          legs: L.map(legOf),
        };
    if (ev != null) rec.ev = Math.round(ev * 1000) / 1000;
    MY.unshift(rec);
    const ok = keep();
    if (!one) {
      st.slip = [];
      slipOpen = false;
      save();
    }
    shut();
    try {
      navigator.storage?.persist?.();
    } catch (e) {}
    draw();
    myBets();
    tell(
      ok ? 'Bet saved' : 'Saved for now, but this browser is not keeping data',
      ok
        ? 'It is under Record, and settles itself after the game.'
        : 'Private browsing blocks it. Open the page in a normal tab.',
    );
  };
}
function typedOdds() {
  const t = $('to').value.replace(/[−–]/g, '-').replace(/\s/g, '');
  if ($('tb').value === 'Kalshi') {
    const c = parseFloat(t.replace(/[^\d.]/g, '')) / 100;
    return c >= 0.01 && c <= 0.99 ? Math.round(kodds(c)) : null;
  }
  if (/^(ev|even)$/i.test(t)) return 100;
  if (!/^[+-]?\d+$/.test(t)) return null;
  const o = +t;
  return Math.abs(o) >= 100 && Math.abs(o) <= 1e5 ? o : null;
}
// What one leg did: positive won, 0 tied, negative lost
function legEdge(l, a, h) {
  return l.m === 'total'
    ? l.side
      ? l.line - a - h
      : a + h - l.line
    : l.side === 2
      ? a === h
        ? 1
        : -1
      : l.m === 'spread'
        ? (l.side ? h - a : a - h) + l.line
        : (l.side ? h - a : a - h) || (l.three ? -1 : 0);
}
// The same for a half, a quarter or a team total, from the score by period
function partEdge(l, A, H) {
  if (l.f || !l.x) return null;
  const [part, kind, who, line] = l.x,
    per = t => (t.linescores || []).map(x => +(x.value ?? x.displayValue)),
    n = {
      G: null,
      '1H': l.sp === 'NFL' || l.sp === 'NBA' || l.sp === 'College football' ? [0, 1] : [0],
      '1Q': [0],
      '2Q': [1],
      '3Q': [2],
      '4Q': [3],
      '1P': [0],
    }[part];
  if (n === undefined) return null; // second halves can count overtime or not, so those are left to you
  const sum = t => (n ? n.reduce((s, i) => s + per(t)[i], 0) : +t.score),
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
const nm1 = v => {
  const x = parseFloat(v);
  return Number.isFinite(x) ? x : 0;
};
const lead = v => nm1(String(v ?? '').split(/[-/]/)[0]);
function didStat(box, l) {
  // a player's number from ESPN's box score. null when he did not play, undefined when it cannot be read
  const G = {};
  let any = false;
  for (const t of box?.players || [])
    for (const g of t.statistics || []) {
      const L = g.labels || g.names || [];
      for (const a of g.athletes || []) {
        any = true;
        if (
          !(l.pid ? String(a.athlete?.id) === String(l.pid) : nameKey(a.athlete?.displayName || '') === nameKey(l.who)) ||
          !a.stats?.length
        )
          continue;
        const o = (G[g.name || 'all'] = {});
        L.forEach((x, i) => {
          o[x] = a.stats[i];
        });
      }
    }
  if (!any) return undefined;
  if (!Object.keys(G).length) return l.sp === 'NFL' ? undefined : null; // football box scores leave out anyone without a stat, so he may have played
  if (l.sp === 'NBA') {
    const o = Object.values(G)[0],
      v = { pts: nm1(o.PTS), reb: nm1(o.REB), ast: nm1(o.AST), tpm: lead(o['3PT']), stl: nm1(o.STL), blk: nm1(o.BLK) };
    return !nm1(o.MIN)
      ? null
      : (v[l.stat] ?? { pra: v.pts + v.reb + v.ast, pr: v.pts + v.reb, pa: v.pts + v.ast, ra: v.reb + v.ast }[l.stat]);
  }
  if (l.sp === 'NFL') {
    const p = G.passing || {},
      r = G.rushing || {},
      c = G.receiving || {},
      ca = String(p['C/ATT'] || '0/0')
        .split('/')
        .map(nm1);
    return {
      pyd: nm1(p.YDS),
      ptd: nm1(p.TD),
      cmp: ca[0],
      att: ca[1],
      carries: nm1(r.CAR),
      ryd: nm1(r.YDS),
      rec: nm1(c.REC),
      rcy: nm1(c.YDS),
      rry: nm1(r.YDS) + nm1(c.YDS),
      td: nm1(r.TD) + nm1(c.TD),
    }[l.stat];
  }
  if (l.sp === 'NHL') {
    const o = Object.entries(G).find(([k]) => !/goal/i.test(k))?.[1];
    if (!o) return null;
    const g = nm1(o.G),
      a = nm1(o.A);
    return { g, as: a, pt: g + a, sog: nm1(o.S ?? o.SOG) }[l.stat];
  }
}
let settling = false;
async function settle() {
  if (settling) return;
  const legs = MY.filter(b => !b.r)
    .flatMap(b => b.legs || [b])
    .filter(l => !l.d && FEED[l.sp] && Date.now() - new Date(l.k) > 5.4e6 && Date.now() - new Date(l.k) < 20 * 864e5);
  if (!legs.length) return;
  settling = true;
  try {
    const days = new Map(),
      sums = new Map();
    let hit = false;
    for (const l of legs)
      try {
        const day = l.k.slice(0, 10).replace(/-/g, ''),
          k = l.sp + day,
          q =
            '?dates=' +
            day +
            (l.sp === 'College basketball' ? '&groups=50&limit=400' : l.sp === 'College football' ? '&groups=80&limit=300' : '');
        if (!days.has(k))
          days.set(
            k,
            await (
              await fetch(`https://site.api.espn.com/apis/site/v2/sports/${FEED[l.sp]}/scoreboard${q}`, { signal: soon() })
            ).json(),
          );
        for (const e of days.get(k).events || []) {
          const C = e.competitions?.[0]?.competitors,
            A = C?.find(x => x.homeAway === 'away'),
            H = C?.find(x => x.homeAway === 'home');
          if (!A || !H || !isTeam(A.team, l.A) || !isTeam(H.team, l.H) || Math.abs(new Date(e.date) - new Date(l.k)) > 12 * 36e5)
            continue;
          const T = e.status?.type || {};
          if (/cancel|postpon/i.test(T.name || '')) {
            if (Date.now() - new Date(l.k) > 2 * 864e5) {
              l.d = 'P';
              l.off = 1;
              hit = true;
            }
            break;
          }
          if (T.state !== 'post' || T.completed === false) break;
          l.s = [+A.score, +H.score];
          if (l.m === 'x') {
            const d = partEdge(l, A, H);
            if (d == null) break; // a kind this page cannot read, so the Won and Lost buttons stay
            l.d = d > 0 ? 'W' : d < 0 ? 'L' : 'P';
            hit = true;
            break;
          }
          if (l.m !== 'prop') {
            const d = legEdge(l, ...l.s);
            l.d = d > 0 ? 'W' : d < 0 ? 'L' : 'P';
            hit = true;
            break;
          }
          if (!sums.has(e.id))
            sums.set(
              e.id,
              (
                await (
                  await fetch(`https://site.api.espn.com/apis/site/v2/sports/${FEED[l.sp]}/summary?event=${e.id}`, {
                    signal: soon(),
                  })
                ).json()
              ).boxscore,
            );
          const v = didStat(sums.get(e.id), l);
          if (v === null) {
            l.d = 'P';
            l.off = 1;
            hit = true;
          } else if (Number.isFinite(v)) {
            const d = (v - l.line) * (l.side ? -1 : 1);
            l.got = v;
            l.d = d > 0 ? 'W' : d < 0 ? 'L' : 'P';
            hit = true;
          }
          break;
        }
      } catch (e) {}
    if (hit) {
      MY.forEach(finish);
      keep();
      myBets();
      sheet();
    }
  } finally {
    settling = false;
  }
}
function finish(b) {
  // turn finished legs into a result and a profit
  if (b.r) return;
  const L = b.legs || [b];
  let r = null,
    o = dec(b.odds);
  if (L.some(l => l.d === 'L')) r = 'L';
  else if (L.every(l => l.d)) {
    const W_ = L.filter(l => l.d === 'W');
    r = W_.length ? 'W' : 'P';
    if (b.legs && r === 'W') for (const l of L) if (l.d === 'P') o = Math.max(1.01, o / dec(l.odds));
  } // a tied leg drops out of a parlay
  if (r) {
    b.r = r;
    b.pl = Math.round((r === 'W' ? (o - 1) * b.stake : r === 'L' ? -b.stake : 0) * 100) / 100;
  }
}
const tally3 = L =>
  `${wins3(L)}, ${L.reduce((s, b) => s + b.pl, 0) < 0 ? '−' : '+'}$${Math.abs(L.reduce((s, b) => s + b.pl, 0)).toFixed(2)}`;
let mymore = 15;
function myBets() {
  const B = MY,
    G = B.filter(b => b.r),
    sum = L => L.reduce((s, b) => s + b.pl, 0),
    risk = L => L.filter(b => b.r !== 'P').reduce((s, b) => s + b.stake, 0),
    day = b => new Date(b.k).toLocaleDateString('en-CA'),
    wk = monday(new Date().toLocaleDateString('en-CA'));
  $('myempty').hidden = !!B.length;
  $('myhas').hidden = !B.length;
  if (!B.length) return;
  out('mytop').innerHTML =
    `<div>${gain(sum(G))}<span>total profit</span></div><div>${gain(sum(G.filter(b => monday(day(b)) === wk)))}<span>this week</span></div><div><b>${wins3(G)}</b><span>won and lost</span></div><div><b>${risk(G) ? ((sum(G) / risk(G)) * 100).toFixed(1).replace('-', '−') + '%' : '–'}</b><span>return on money bet</span></div>`;
  const W = [...new Set(B.map(b => monday(day(b))))].sort().reverse().slice(0, 12);
  out('myweeks').innerHTML =
    '<thead><tr><th>Week of</th><th>Bets</th><th>Record</th><th>Profit</th></tr></thead><tbody>' +
    W.map(w => {
      const L = B.filter(b => monday(day(b)) === w),
        d = L.filter(b => b.r),
        left = L.length - d.length;
      return `<tr><td>${dayOf(w)}</td><td>${L.length}</td><td>${d.length ? wins3(d) : ''}${left ? `${d.length ? ', ' : ''}${left} open` : ''}</td><td>${d.length ? gain(sum(d)) : '–'}</td></tr>`;
    }).join('') +
    '</tbody>';
  const good = G.filter(b => b.ev >= GOOD),
    bad = G.filter(b => b.ev < GOOD);
  $('mygood').textContent =
    good.length && bad.length
      ? `Bets at a price we called good: ${tally3(good)}. Your other bets: ${tally3(bad)}. It takes hundreds of bets for that gap to mean much.`
      : '';
  const legLine = l =>
      `${l.p}${l.p && l.m === 'total' ? `, ${l.A} at ${l.H}` : ''}${l.s ? `, final ${l.s[0]}-${l.s[1]}` : ''}${l.got != null ? `, finished with ${l.got}` : ''}${l.off ? ', called off or did not play' : ''}`,
    mark = l => (l.d ? { W: '<b class="pos">Won</b> ', L: '<b class="neg">Lost</b> ', P: '<b>Tie</b> ' }[l.d] : '');
  const row = b => {
    const late = !b.r && Date.now() > new Date(b.k),
      old = late && Date.now() - new Date(b.k) > 4 * 36e5,
      x = b.r
        ? b.r === 'P'
          ? 'Money back'
          : gain(b.pl)
        : late
          ? esc(
              b.legs
                ? 'Waiting'
                : b.m === 'prop' || b.m === 'x'
                  ? 'Waiting'
                  : going({ ...b, id: b.gid, r: 'Pending' }).replace('Pending', 'Waiting'),
            )
          : `wins $${((dec(b.odds) - 1) * b.stake).toFixed(2)}`;
    return `<div class="mb"><div><h3>${esc(b.p)}</h3><div class="sm dim">${b.legs ? b.legs.map(l => mark(l) + esc(legLine(l))).join('<br>') : `${b.f ? esc(b.sp) : `${esc(b.A)} ${b.m === 'x' ? 'vs' : 'at'} ${esc(b.H)}`}, ${esc(b.r ? dayOf(day(b)) : when(b))}${esc(legLine({ ...b, p: '' }))}`}</div></div><div>${x}<div class="sm dim">$${b.stake} at ${b.c ? b.c + '¢' : sg(b.odds)}<br>${esc(b.book)}</div></div><div class="why acts">${old ? `<button type="button" data-set="W|${esc(b.t)}">Won</button><button type="button" data-set="L|${esc(b.t)}">Lost</button><button type="button" data-set="P|${esc(b.t)}">Tie</button>` : ''}<button type="button" class="quiet" data-set="X|${esc(b.t)}" aria-label="Remove ${esc(b.p)}">Remove</button></div></div>`;
  };
  const O = B.filter(b => !b.r).sort((a, b) => new Date(a.k) - new Date(b.k)),
    Z = [...G].sort((a, b) => new Date(b.k) - new Date(a.k));
  out('myopen').innerHTML = O.map(row).join('') || '<p style="padding:14px 0">Nothing open right now.</p>';
  out('mydone').innerHTML = Z.length ? '<h3 class="grp">Results</h3>' + Z.slice(0, mymore).map(row).join('') : '';
  $('mybtn').hidden = Z.length <= mymore;
}
$('mybtn').onclick = () => {
  mymore += 20;
  myBets();
};
$('mycopy').onclick = async () => {
  const t = JSON.stringify(MY);
  try {
    await navigator.clipboard.writeText(t);
    tell('Backup copied', 'Paste it into a note or an email to yourself.');
  } catch (e) {
    $('dbody').innerHTML =
      `<h2>Your backup</h2><p class="sm" style="margin-bottom:8px">Copy all of this and keep it somewhere safe.</p><textarea readonly rows="8">${esc(t)}</textarea><div class="acts"><button type="button" data-shut>Done</button></div>`;
    dlg.showModal();
  }
};
$('myback').onclick = () => {
  $('dbody').innerHTML =
    `<h2>Restore bets</h2><p class="sm" style="margin-bottom:8px">Paste a backup you copied earlier. Bets already here stay.</p><textarea id="mypaste" rows="8" aria-label="Backup"></textarea><p class="sm" id="mybad" role="status"></p><div class="acts"><button type="button" class="main" id="mygo">Restore</button><button type="button" data-shut>Cancel</button></div>`;
  dlg.showModal();
  $('mygo').onclick = () => {
    let L = null;
    try {
      L = JSON.parse($('mypaste').value);
    } catch (e) {}
    L = Array.isArray(L) ? L.filter(okBet) : [];
    if (!L.length)
      return void ($('mybad').textContent = 'That is not a backup from this page. Copy the whole thing and try again.');
    const n = L.filter(b => !MY.some(x => x.t === b.t));
    MY = [...MY, ...n].sort((a, b) => (a.t < b.t ? 1 : -1));
    keep();
    shut();
    myBets();
    settle();
    if (D) draw();
    tell(`${n.length} bet${n.length === 1 ? '' : 's'} restored`, 'They are under Record.');
  };
};
dlg.addEventListener('click', e => {
  if (e.target === dlg || e.target.closest('[data-shut]')) shut();
});
document.addEventListener('click', e => {
  if (!D) return;
  const q = a => e.target.closest(`[${a}]`),
    a = q('data-took'),
    b = q('data-share'),
    c = q('data-set'),
    d = q('data-dots'),
    dd = x => new Date().toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  if (a) {
    const v = a.dataset.took,
      L = st.slip.map(slipBet).filter(Boolean);
    if (v === 'parlay') {
      const P = parlay(L);
      took(L, P?.book ? P : null);
    } else {
      const x = v.startsWith('slip:') ? slipBet(v.slice(5)) : reg.get(v);
      if (x) took([x]);
    }
  }
  if (b) {
    const v = b.dataset.share;
    v === 'ten'
      ? share(
          (g => (g.length ? g : tenNow))(tenNow.filter(r => r.t === 2)).map(r => r.b),
          dd(),
        )
      : reg.get(v) && share([reg.get(v)], dd());
  }
  if (c) {
    const [r, t] = [c.dataset.set[0], c.dataset.set.slice(2)],
      x = MY.find(b => b.t === t);
    if (!x) return;
    if (r === 'X') {
      if (c.dataset.sure) MY = MY.filter(b => b !== x);
      else {
        c.dataset.sure = 1;
        c.textContent = 'Tap again to remove';
        return;
      }
    } else {
      x.r = r;
      x.pl = Math.round((r === 'W' ? (dec(x.odds) - 1) * x.stake : r === 'L' ? -x.stake : 0) * 100) / 100;
    }
    keep();
    had.myopen = had.mydone = null;
    myBets();
    draw();
  }
  if (d) {
    const p = d.nextElementSibling;
    p.hidden = !p.hidden;
    d.setAttribute('aria-expanded', !p.hidden);
  }
});
// Player props are remembered as pp|game|player|stat|line|side and priced fresh each time
const slipKey = b => (b.m === 'prop' ? ['pp', b.g.id, b.pid, b.prop.k, b.line, b.side].join('|') : id(b));
function slipBet(k) {
  if (!k.startsWith('pp|')) return [...every, ...fan].find(b => id(b) === k);
  const [, gid, pid, s, line, side] = k.split('|'),
    r = PP?.rows.find(r => r[0] === gid && r[1] === +pid && r[3] === s),
    g = r && live().find(g => g.id === gid);
  if (!g) return null;
  const l = +line,
    z = +side,
    f = fairChance(r, g, l).q,
    q = z ? 1 - f : f,
    d = dkFor(r).find(d => d.line === l),
    c = kalFor(r, g).find(c => c.line === l),
    o = d && (z ? d.u : d.o),
    ce = c && (z ? c.no : c.yes),
    dkBest = o && (!ce || dec(o) >= dec(kodds(ce)));
  const x = { r, g, side: z, line: l, q, own: q, m: q, ev: 0, ...(dkBest ? { o } : { c: ce || 0.5 }) };
  return { ...propBet(x), nopx: !o && !ce };
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-add]');
  if (!b || !D) return;
  const k = b.dataset.add;
  const on = !st.slip.includes(k);
  st.slip = on ? [...st.slip, k] : st.slip.filter(x => x !== k);
  save();
  for (const x of document.querySelectorAll('[data-add]'))
    if (x.dataset.add === k && !x.closest('#sbody')) {
      x.setAttribute('aria-pressed', on);
      x.setAttribute('aria-label', x.getAttribute('aria-label').replace(/^(Add|Remove)/, on ? 'Remove' : 'Add'));
      if (x.closest('#lockbody')) x.firstElementChild.textContent = on ? 'In your slip' : 'Add to slip';
      else if (x.className === 'add') x.textContent = on ? '✓' : '+';
    }
  slip();
  if (!b.isConnected && !$('slip').hidden) $('sbar').focus({ preventScroll: true });
});
$('sbar').onclick = () => {
  slipOpen = !slipOpen;
  if (D) slip();
};
