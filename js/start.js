// Tabs, redrawing, and starting up.
// the games the chosen sport, or your stars, let through
// ---- Tabs: four main ones, each with its own pages ----
const TAB = {
  games: ['games', 1, 'Games'],
  more: ['games', 0, 'More bets'],
  fut: ['games', 0, 'Futures'],
  ten: ['picks', 2, 'Top 10'],
  top: ['picks', 2, 'Lock'],
  picks: ['picks', 2, 'All bets'],
  proj: ['picks', 2, 'Projections'],
  money: ['picks', 0, 'Experts'],
  hot: ['picks', 0, 'Hot hands'],
  check: ['picks', 0, 'Check a price'],
  players: ['props', 2, 'Player props'],
  my: ['record', 0, 'My bets'],
  mine: ['record', 0, 'Claude’s $100 bets'],
  scorecard: ['record', 0, 'Our picks'],
  record: ['record', 0, 'Lock record'],
  how: ['record', 0, 'How it works'],
};
const last = {};
const spot = {};
const inView = v => Object.keys(TAB).filter(k => TAB[k][0] === v && !$(k).hidden);
function tabs() {
  const v = TAB[cur][0],
    L = inView(v);
  $('subs').hidden = L.length < 2;
  out('subs').innerHTML =
    L.length < 2 ? '' : L.map(k => `<a href="#${k}"${k === cur ? ' aria-current="page"' : ''}>${TAB[k][2]}</a>`).join('');
  for (const a of document.querySelectorAll('nav a')) {
    a.toggleAttribute('aria-current', a.dataset.v === v);
    if (a.dataset.v === v) a.setAttribute('aria-current', 'page');
    a.hidden = !!D && !inView(a.dataset.v).length;
  }
}
function show(id, y = 0) {
  if (!TAB[id]) id = 'games';
  if (D && $(id).hidden) id = inView(TAB[id][0])[0] || 'games';
  spot[cur] = scrollY;
  cur = id;
  const [v, f] = TAB[id];
  last[v] = id;
  document.body.dataset.v = v;
  document.body.dataset.f = f;
  document.querySelectorAll('main>section').forEach(s => s.classList.toggle('on', s.id === id));
  tabs();
  const n = $('subs').querySelector('[aria-current]');
  if (n) $('subs').scrollLeft = n.offsetLeft - $('subs').offsetLeft - 60;
  scrollTo({ top: y, behavior: 'instant' });
}
try {
  history.scrollRestoration = 'manual';
} catch (e) {}
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  let id = a.getAttribute('href').slice(1);
  const v = a.dataset.v;
  wanted = '';
  if (a.dataset.who) {
    st.who = a.dataset.who;
    save();
    if (D) ten(Games);
  }
  if (a.closest('#toast')) $('toast').hidden = true;
  const again = v && v === TAB[cur][0];
  if (v && last[v]) id = last[v];
  else if (v === 'record' && MY.length) id = 'my';
  const to = again ? 0 : v ? spot[id] || 0 : 0;
  if (id !== cur)
    try {
      history.pushState(null, '', '#' + id);
    } catch (e) {}
  show(id, to);
});
addEventListener('popstate', () => {
  const id = location.hash.slice(1) || 'games';
  show(id, spot[id] || 0);
});
// After the page reloads itself for new odds, go back to where you were
function back() {
  if (leaving) return;
  try {
    const y = sessionStorage.getItem('edge-y');
    if (y != null) {
      sessionStorage.removeItem('edge-y');
      const at = JSON.parse(sessionStorage.getItem('edge-at') || 'null');
      sessionStorage.removeItem('edge-at');
      if (at) hold(at);
      else scrollTo({ top: +y, behavior: 'instant' });
    }
  } catch (e) {}
}
let turn = 0;
let pool;
let Games = [];
function later(jobs) {
  const me = ++turn,
    go = () => {
      if (me !== turn) return;
      const f = jobs.shift();
      if (f) {
        f();
        setTimeout(go);
      }
    };
  setTimeout(go);
}
function arrive() {
  if (!wanted || !TAB[wanted] || cur === wanted) return void (wanted = '');
  if ($(wanted).hidden) return;
  show(wanted);
  wanted = '';
}
function draw() {
  STAKE = st.stake > 0 ? st.stake : 100;
  if (st.tab === 'pop' && !experts()) st.tab = 'value';
  const sh = { hot: D.hot.length, money: D.splits.length || experts() };
  for (const k in sh) $(k).hidden = !sh[k];
  const up = live(),
    sports = [...new Set(up.map(g => g.sp))];
  if (st.sport !== 'saved' && !sports.includes(st.sport)) st.sport = 'all';
  const inSport = up.filter(mineOf),
    days = [...new Set(inSport.map(dkey))].sort(),
    n = x => `<span class="n">${x}</span>`;
  if (st.day !== 'all' && !days.includes(st.day)) st.day = days[0] || 'all';
  chips(
    'sports',
    [
      ['all', 'All', n(up.length)],
      ['saved', 'Saved', n(up.filter(g => st.saved.includes(g.id)).length)],
      ...sports.map(x => [x, x, n(up.filter(g => g.sp === x).length)]),
    ],
    st.sport,
    v => {
      st.sport = v;
      gmore = 12;
      if (scrollY > 200) scrollTo({ top: 0, behavior: 'instant' });
    },
  );
  chips('days', [...days.map(d => [d, dname(d)]), ['all', 'All days']], st.day, v => {
    st.day = v;
  });
  const games = inSport.filter(g => st.day === 'all' || dkey(g) === st.day);
  const f = D.books.indexOf(FAN);
  if (!pool) {
    pool = { all: bets(D), fan: f < 0 ? [] : bets(D, f) };
    pool.fan.forEach(b => (b.only = true));
  }
  const U = new Set(up),
    S = new Set(games),
    on = b => U.has(b.g);
  Games = games;
  every = pool.all.filter(on);
  shown = every.filter(b => S.has(b.g));
  fan = pool.fan.filter(on);
  kal = kalBets(up);
  slip();
  tabs();
  if (cur === 'games') board();
  else if (cur === 'top') hero();
  else ten(games);
  document.body.classList.remove('wait');
  // the page you are on is drawn at once, the others right after, so a tap never waits for all of it
  later([
    ...(cur === 'games' ? [hero, () => ten(games)] : cur === 'top' ? [() => ten(games), board] : [hero, board]),
    picks,
    () => projections(games),
    () => playerList(games),
    moreSports,
    futures,
    arrive,
    hands,
    back,
  ]);
}
try {
  MY = JSON.parse(localStorage.getItem('edge-bets') || '[]').filter(okBet);
} catch (e) {}
// A link straight to a page whose prices are still loading: remember it, and go there once they arrive
let wanted = location.hash.slice(1);
show(location.hash.slice(1) || 'games');

// Start: load everything, draw, then check the live feeds every 2 minutes
Promise.all([
  fetch('data.json', { cache: 'no-cache' }).then(r => {
    if (!r.ok) throw 0;
    return r.json();
  }),
  ...['model', 'today', 'players', 'mine', 'board', 'health'].map(f =>
    fetch(f + '.json', { cache: 'no-cache' })
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null),
  ),
])
  .then(([d, md, td, pl, me, bd, hl]) => {
    try {
      gmore = +sessionStorage.getItem('edge-more') || gmore;
      sessionStorage.removeItem('edge-more');
    } catch (e) {}
    MD = md?.games && md.test ? md : null;
    D = d;
    if (td?.up) news(td);
    PP = pl?.rows && pl.v ? pl : null;
    ME = me;
    BD = bd;
    HL = hl;
    mine();
    scorecard();
    feeds();
    alerts();
    prepare(D);
    myBets();
    $('players').hidden = !PP?.rows?.length;
    $('proj').hidden = !Object.keys(MD?.test || {}).length;
    draw();
    show(location.hash.slice(1) || 'games');
    pulse();
    setInterval(pulse, 12e4);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && Date.now() - checked > 12e4) pulse();
    });
    const up = live();
    $('cg').innerHTML = [...new Set(up.map(g => g.sp))]
      .map(
        p =>
          `<optgroup label="${esc(p)}">${up
            .filter(g => g.sp === p)
            .sort((a, b) => (a.k < b.k ? -1 : 1))
            .map(g => `<option value="${D.games.indexOf(g)}">${esc(match(g))}, ${esc(when(g))}</option>`)
            .join('')}</optgroup>`,
      )
      .join('');
    for (const k of ['stake']) {
      $(k).value = st[k];
      $(k).oninput = e => {
        const v = parseFloat(e.target.value);
        if (v >= 0) {
          st[k] = v;
          save();
          draw();
          check();
        }
      };
    }
    $('find').oninput = e => {
      find = e.target.value;
      board();
    };
    // Most lopsided public bets, by the larger of the money-over-bets gap and distance from even
    const edge = s => Math.max(s.d != null && s.b != null ? Math.abs(s.d - s.b) * 1.5 : 0, Math.abs((s.d ?? s.b) - 50));
    $('splits').innerHTML =
      D.splits
        .map(s => [s, D.games.find(g => g.sp === (s.sp || 'NFL') && [g.a, g.h].includes(s.t))])
        .filter(([, g]) => g && new Date(g.k) > Date.now())
        .sort((a, b) => edge(b[0]) - edge(a[0]))
        .slice(0, 12)
        .map(([s, g]) => {
          const f = v => (v == null ? v : v);
          let side = s.s,
            b = s.b,
            m = s.d;
          if ((m ?? b) < 50 && !(m != null && b != null && m > b)) {
            side = 1 - side;
            b = b == null ? b : 100 - b;
            m = m == null ? m : 100 - m;
          }
          const t =
            s.m === 'total'
              ? `${side ? 'Under' : 'Over'}, ${match(g)}`
              : `${side ? g.hn : g.an}, ${s.m === 'ml' ? 'moneyline' : 'spread'}`;
          return `<div class="sp"><h3>${esc(t)}</h3><div class="sm dim">${esc(g.sp)}, ${esc(when(g))}</div>${b == null ? '' : bars('Bets', b, '')}${m == null ? '' : bars('Money', m, 'm')}</div>`;
        })
        .join('') || '<p>No public betting data for upcoming games yet.</p>';
    $('experts').innerHTML =
      up
        .filter(g => g.ats[0] + g.ats[1])
        .sort((a, b) => Math.max(...b.ats) / (b.ats[0] + b.ats[1]) - Math.max(...a.ats) / (a.ats[0] + a.ats[1]))
        .map(g => {
          const s = g.ats[1] > g.ats[0] ? 1 : 0,
            n = g.ats[0] + g.ats[1];
          return `<div class="pair" style="grid-template-columns:110px minmax(0,1fr) 64px;padding:6px 0"><span>${esc(s ? g.hn : g.an)}</span><div class="track"><i style="width:${(g.ats[s] / n) * 100}%"></i></div><span>${g.ats[s]} of ${n}</span></div>`;
        })
        .join('') || '<p>No expert counts yet.</p>';
    $('voices').innerHTML = D.voices
      .map(
        v =>
          `<div class="v"><b>${esc(v.p)}</b><div class="sm"><a href="${/^https:\/\//.test(v.u) ? esc(v.u) : '#'}">${esc(v.n)}</a>. ${esc(v.k)}</div></div>`,
      )
      .join('');
    record();
    $('src').textContent =
      'Odds from The Odds API, refreshed every morning. Live scores and DraftKings lines from ESPN. Live chances from Polymarket. Kalshi prices from its public market data. Injuries, rosters, trades and box scores from ESPN. Weather from Open-Meteo.' +
      (experts() ? ' Expert picks are gathered separately.' : '');
    if ($('cg').options.length) {
      sides();
      preset();
    }
    check();
    for (const i of ['cg', 'cm', 'cs'])
      $(i).onchange = () => {
        sides();
        preset();
        check();
      };
    for (const i of ['cl', 'co']) $(i).oninput = check;
  })
  .catch(e => {
    console.error(e);
    document.body.classList.remove('wait');
    $('pick').textContent = 'The odds did not load';
    out('board').innerHTML = '<p style="padding:20px 0">The odds did not load. Reload the page to try again.</p>';
    out('lockbody').innerHTML = '<p>Reload the page to try again.</p>';
  });
