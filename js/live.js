// Everything fetched while the page is open: scores, live lines, Kalshi, alerts.
const scores = [];
let checked = 0;
let busy = false;
function readOdds(o) {
  const c = (x, k) => x?.[k]?.close,
    all = a => a.every(v => v != null),
    ps = [num(c(o.pointSpread, 'away')?.line), num(c(o.pointSpread, 'away')?.odds), num(c(o.pointSpread, 'home')?.odds)];
  const ml = [num(c(o.moneyline, 'away')?.odds), num(c(o.moneyline, 'home')?.odds)],
    t = [num(c(o.total, 'over')?.line), num(c(o.total, 'over')?.odds), num(c(o.total, 'under')?.odds)];
  return { spread: all(ps) ? ps : null, ml: all(ml) ? ml : null, total: all(t) ? t : null };
}
async function lines() {
  if (!LINES)
    try {
      LINES = await (await fetch('lines.json', { cache: 'no-cache' })).json();
    } catch (e) {
      LINES = { games: [] };
    }
  return LINES;
}
async function quotes(ids) {
  ids = [...new Set(ids)];
  const out = {};
  for (let i = 0; i < ids.length; i += 200)
    try {
      const r = await fetch('https://clob.polymarket.com/prices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: soon(),
        body: JSON.stringify(
          ids.slice(i, i + 200).flatMap(t => [
            { token_id: t, side: 'BUY' },
            { token_id: t, side: 'SELL' },
          ]),
        ),
      });
      if (r.ok)
        for (const [t, p] of Object.entries(await r.json())) {
          const b = +p.BUY,
            s = +p.SELL;
          if (b > 0 && s > 0 && s < 1 && s >= b && s - b <= 0.04) out[t] = (b + s) / 2;
        } // wide gaps between buyers and sellers are ignored
    } catch (e) {}
  return out;
}
async function kalshi() {
  const load = async (f, ok, set) => {
    try {
      const u = `https://raw.githubusercontent.com/azjsmitty/edge-board/live/${f}.json`,
        j = await (await fetch(u, { cache: 'no-cache', signal: soon() })).json();
      if (ok(j)) set(j);
    } catch (e) {}
  };
  await Promise.all([
    load(
      'kalshi',
      j => Array.isArray(j.games) && (!KAL || j.made >= KAL.made),
      j => (KAL = j),
    ),
    load(
      'more',
      j => Array.isArray(j.ev) && Array.isArray(j.dk) && (!MORE || j.made >= MORE.made),
      j => (MORE = j),
    ),
  ]);
}
async function reprice() {
  const old = new Map(liveBets.filter(b => b.m === 'ml' && !b.side).map(b => [b.g, b.q]));
  const L = await lines(),
    need = [];
  if (!L.games.length) return;
  for (const [g, o] of now) {
    const e = liveOf(g);
    if (!e) continue;
    if (o.ml) need.push(...wants(e, 'ml'));
    if (o.spread) need.push(...wants(e, 'spread', o.spread[0]));
    if (o.total) need.push(...wants(e, 'total', o.total[0]));
  }
  for (const b of new Set([...every, ...fan])) {
    if (b.m === 'prop' || b.side === 2 || new Date(b.g.k) - Date.now() > 36 * 36e5) continue;
    const e = liveOf(b.g);
    if (e) need.push(...wants(e, b.m, b.m === 'spread' && b.side ? -b.line : b.line));
  }
  if (!need.length) {
    liveBets = [];
    return;
  }
  const got = await quotes(need);
  if (!Object.keys(got).length) return;
  book = { ...book, ...got };
  asked = Date.now();
  // a price that did not come back this time is too old to use
  for (const t of need) if (got[t] == null) delete book[t];
  liveBets = [];
  for (const [g, o] of now)
    for (const s of [0, 1]) {
      if (o.ml) liveBets.push(liveBet(g, 'ml', s, 0, o.ml[s]));
      if (o.spread) liveBets.push(liveBet(g, 'spread', s, s ? -o.spread[0] : o.spread[0], o.spread[1 + s]));
      if (o.total) liveBets.push(liveBet(g, 'total', s, o.total[0], o.total[1 + s]));
    }
  liveBets = liveBets.filter(Boolean);
  trend.clear();
  for (const b of liveBets)
    if (b.m === 'ml' && !b.side && old.has(b.g) && Math.abs(b.q - old.get(b.g)) >= 0.003) trend.set(b.g, b.q - old.get(b.g));
}
const results = new Map();
// Games under way are no longer on the odds board, so ask for tonight's scoreboard of every sport on it (New York dates, and last night's until 4 AM)
function today() {
  const d = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }).replace(/-/g, ''),
    days = [...new Set([d(Date.now()), d(Date.now() - 4 * 36e5)])];
  return [...new Set(D.games.map(g => g.sp))].filter(s => FEED[s]).flatMap(s => days.map(x => s + '|' + x));
}
// A new morning file, or new expert picks, may have arrived while the page was open
let raw = '';
let leaving = false;
async function newer() {
  try {
    const t = await (await fetch('data.json', { cache: 'no-cache' })).text();
    if (raw && t !== raw && !slipOpen && !dlg.open && !/INPUT|SELECT/.test(document.activeElement?.tagName || '')) {
      leaving = true;
      try {
        sessionStorage.setItem('edge-y', scrollY);
        sessionStorage.setItem('edge-more', gmore);
        sessionStorage.setItem('edge-at', JSON.stringify(holdAt()));
      } catch (e) {}
      location.reload();
    }
    raw = raw || t;
  } catch (e) {}
}
const soon = () => (AbortSignal.timeout ? AbortSignal.timeout(15e3) : undefined);
async function pulse() {
  if (!D || busy || document.hidden) return;
  busy = true;
  try {
    await beat();
  } catch (e) {
    console.error(e);
  } finally {
    busy = false;
  }
}
async function beat() {
  const want = [
    ...new Set(
      [...D.games]
        .filter(g => {
          const t = new Date(g.k) - Date.now();
          return FEED[g.sp] && t < 36 * 36e5 && t > -6 * 36e5;
        })
        .map(g => g.sp + '|' + g.k.slice(0, 10).replace(/-/g, ''))
        .concat(today()),
    ),
  ].map(x => x.split('|'));
  let ok = 0;
  const S = [];
  await Promise.all(
    want.map(async ([sp, day]) => {
      try {
        const q =
            '?dates=' +
            day +
            (sp === 'College basketball' ? '&groups=50&limit=400' : sp === 'College football' ? '&groups=80&limit=300' : ''),
          j = await (
            await fetch(`https://site.api.espn.com/apis/site/v2/sports/${FEED[sp]}/scoreboard${q}`, { signal: soon() })
          ).json();
        ok++;
        for (const e of j.events || []) {
          const c = e.competitions?.[0],
            A = c?.competitors?.find(x => x.homeAway === 'away'),
            H = c?.competitors?.find(x => x.homeAway === 'home');
          if (!A || !H) continue;
          const state = e.status?.type?.state,
            o = c.odds?.[0],
            g = D.games.find(
              g =>
                g.sp === sp &&
                Math.abs(new Date(g.k) - new Date(e.date)) < 4 * 36e5 &&
                isTeam(A.team, g.an) &&
                isTeam(H.team, g.hn),
            );
          const nm = t => t.shortDisplayName || t.displayName;
          for (const [t, n] of [
            [A.team, g ? g.an : nm(A.team)],
            [H.team, g ? g.hn : nm(H.team)],
          ])
            learnTeam(sp, n, t.abbreviation, t.color, nm(t));
          if (state === 'in')
            S.push({
              g: g || {
                sp,
                an: A.team.shortDisplayName || A.team.displayName,
                hn: H.team.shortDisplayName || H.team.displayName,
              },
              a: A.score,
              h: H.score,
              t: e.status.type.shortDetail || 'Live',
            });
          if (!g) continue;
          if (state === 'in' || state === 'post')
            results.set(g.id, {
              a: +A.score,
              h: +H.score,
              done: state === 'post' && e.status.type.completed !== false,
              t: e.status.type.shortDetail || '',
            });
          if (state === 'pre' && o && /draft/i.test(o.provider?.name || '')) now.set(g, readOdds(o));
          else now.delete(g);
        }
      } catch (e) {}
    }),
  );
  await Promise.all([ok ? reprice() : null, kalshi()]);
  newer();
  if (!ok) return;
  checked = Date.now();
  scores.splice(0, scores.length, ...S);
  draw();
  alerts();
  record();
  feeds();
  myBets();
  settle();
  if (typeof check === 'function') check();
}
// ---- Alerts: while the page is open, say so when a live price turns good ----
let known = null;
function alerts() {
  const b = $('bell');
  b.setAttribute('aria-pressed', !!st.al || !!st.phone);
  b.lastElementChild.textContent = st.al || st.phone ? 'Alerts on' : 'Alerts';
  b.setAttribute('aria-label', 'Alerts');
  if (!st.al || !D || !checked) {
    known = null;
    return;
  }
  const G = new Map(live().map(g => [g.id, g])),
    L = [
      ...liveBets
        .filter(b => b.ev >= bar(b) && !lag(b) && !offLine(b))
        .map(b => ['L' + bare(b), `${label(D, b)}, ${sg(b.odds)} at DraftKings`, match(b.g), '#ten']),
      ...kal
        .filter(b => b.ev >= bar(b) && !lag(b) && !oldKal(b))
        .map(b => ['K' + bare(b), `${label(D, b)}, ${cents(b.cents)} at Kalshi`, match(b.g), '#ten']),
      ...(PP?.rows
        ? bestProps(G)
            .filter(x => x.ev >= GOOD)
            .map(x => [
              'P' + x.r[0] + x.r[1] + x.r[3] + x.line + x.side,
              `${PP.who[x.r[1]][0]}, ${what(x.r[3], x.line, x.side).toLowerCase()}, ${x.o ? sg(x.o) + ' at DraftKings' : cents(x.c) + ' at Kalshi'}`,
              match(x.g),
              '#players',
            ])
        : []),
      ...goodMore().map(b => [
        'X' + b.g.id + b.x.join() + b.side,
        `${b.txt}, ${pxText(b)} at ${bkText(b)}`,
        b.e.t === 'field' ? b.e.sp : `${b.e.a} vs ${b.e.h}`,
        '#more',
      ]),
    ];
  // prices that only just loaded are not news
  const now_ = new Set(L.map(x => x[0])),
    fresh = known ? L.filter(x => !known.has(x[0]) && (x[0][0] === 'L' || known.has('kalshi'))) : [];
  if (KAL) now_.add('kalshi');
  known = known ? new Set([...known, ...now_]) : now_;
  if (!fresh.length) return;
  $('toast').hidden = false;
  $('toastb').innerHTML =
    `<b>${fresh.length === 1 ? 'A price just turned good' : fresh.length + ' prices just turned good'}</b>${fresh
      .slice(0, 3)
      .map(x => `<a href="${x[3]}">${esc(x[1])}<span class="sm">${esc(x[2])}</span></a>`)
      .join('')}`;
  try {
    if (window.Notification?.permission === 'granted')
      new Notification('Edge board', {
        body: fresh
          .slice(0, 3)
          .map(x => x[1])
          .join('\n'),
        tag: 'edge',
      });
  } catch (e) {}
}
setInterval(() => {
  const p = $('pulse');
  if (!checked) return;
  const m = Math.floor((Date.now() - checked) / 6e4),
    late = m >= 5;
  p.className = late ? 'off' : '';
  const t = late ? 'Live feed paused' : m ? `Checked ${m} min ago` : 'Checked just now';
  if (p.textContent !== t) p.textContent = t;
}, 1000);
$('bell').onclick = () => alertBox();
$('toastx').onclick = () => {
  $('toast').hidden = true;
};
