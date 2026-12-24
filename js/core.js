// Small helpers and what the visitor has chosen.
const $ = i => document.getElementById(i);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const pc = x => (x * 100).toFixed(1) + '%';
const cash = x => (x < 0 ? '−' : '') + '$' + Math.abs(x).toFixed(2);
const TYPE = { spread: 'Spreads', ml: 'Moneylines', total: 'Totals' };
const ONE = { spread: 'Spread', ml: 'Moneyline', total: 'Total' };
const ICON = {
  NFL: 'foot',
  'College football': 'foot',
  NBA: 'hoop',
  WNBA: 'hoop',
  'College basketball': 'hoop',
  'Premier League': 'socc',
  Soccer: 'socc',
  NHL: 'puck',
};
const st = {
  sport: 'all',
  day: '',
  type: 'all',
  tab: 'value',
  stake: 100,
  slip: [],
  ps: 'best',
  al: false,
  who: 'all',
  saved: [],
};
try {
  Object.assign(st, JSON.parse(localStorage.getItem('edge-auto') || '{}'));
} catch (e) {}
for (const k of ['slip', 'saved']) if (!Array.isArray(st[k])) st[k] = [];
// Write to the page only when something changed, so a refresh never disturbs what you are reading
const had = {};
const out = i => ({
  set innerHTML(x) {
    if (had[i] !== x) {
      had[i] = x;
      $(i).innerHTML = x;
    }
  },
});
const save = () => {
  try {
    localStorage.setItem('edge-auto', JSON.stringify(st));
  } catch (e) {}
};
let cur = 'games';
let every = [];
let shown = [];
let fan = [];
let find = '';
let slipOpen = false;
const opened = new Set();
const when = g => new Date(g.k).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
const dkey = g => {
  const d = new Date(g.k);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};
const dname = k =>
  k === dkey({ k: Date.now() })
    ? 'Today'
    : new Date(k + 'T12:00').toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
const evHTML = x => {
  const t = cash(x * 100),
    z = t === '$0.00' || t === '−$0.00';
  return `<span class="${x >= GOOD ? 'up' : ''}">${x > 0 && !z ? '+' : ''}${z ? '$0.00' : t}</span>`;
};
function chips(el, arr, cur, fn, after = draw) {
  const box = $(el),
    x = box.scrollLeft;
  out(el).innerHTML = arr
    .map(([v, t, i]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${v === cur}">${esc(t)}${i || ''}</button>`)
    .join('');
  box.scrollLeft = x;
  box.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const v = b.dataset.v;
    fn(v);
    save();
    after();
    [...box.children].find(c => c.dataset.v === v)?.focus({ preventScroll: true });
  };
}
const TABS = {
  value: ['Best value', 'Highest value first. A minus means the bet is priced to lose money over time, even at the best book.'],
  pop: [
    'Most picked',
    'What experts and the betting public are on, most popular first. Popular is not the same as good value, so check the number on the right.',
  ],
  likely: [
    'Most likely to win',
    'Highest win chance first. These win often but pay little, so check the value before calling one safe.',
  ],
  big: ['Big payouts', 'Bets that pay +150 or better, best value first. Nearly all of these are moneylines.'],
};
function rank(L) {
  const v = (a, b) => b.ev - a.ev;
  return st.tab === 'value'
    ? [...L].sort(v)
    : st.tab === 'likely'
      ? [...L].sort((a, b) => b.q - a.q)
      : st.tab === 'big'
        ? L.filter(b => b.odds >= 150).sort(v)
        : L.map(b => [b, popular(b).score || 0])
            .filter(x => x[1] > 50)
            .sort((a, b) => b[1] - a[1])
            .map(x => x[0]);
}
const addBtn = (b, cls = 'add') => {
  const on = st.slip.includes(id(b));
  return `<button type="button" class="${cls}" data-add="${esc(id(b))}" aria-pressed="${on}" aria-label="${on ? 'Remove' : 'Add'} ${esc(full(b))}">`;
};
// highest whole-cent price still worth paying
const kalFrom = () => new Date(KAL.made).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
// A small tag beside every price that is not live: how old it is, and the price that would make it a good bet
const from = g => {
  const s = D.stamps[g.st || g.sp]?.[1];
  if (!s) return '';
  const t = new Date(s);
  return (
    (dkey({ k: s }) === dkey({ k: Date.now() }) ? '' : t.toLocaleDateString([], { weekday: 'short' }) + ' ') +
    t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  );
};
const gain = x =>
  `<b class="${x > 0 ? 'pos' : x < 0 ? 'neg' : ''}">${x < 0 ? '−' : x > 0 ? '+' : ''}$${Math.abs(x).toFixed(2)}</b>`;
const monday = k => {
  const d = new Date(k.slice(0, 10) + 'T12:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};
const dayOf = s => new Date(s + 'T18:00Z').toLocaleDateString([], { month: 'short', day: 'numeric' });
const wins3 = B => {
  const n = r => B.filter(b => b.r === r).length;
  return `${n('W')}-${n('L')}${n('P') ? '-' + n('P') : ''}`;
};
let tenNow = [];
const ago = t => {
  const h = (Date.now() - new Date(t)) / 36e5;
  return h < 1
    ? 'under an hour ago'
    : h < 36
      ? Math.round(h) + (Math.round(h) === 1 ? ' hour ago' : ' hours ago')
      : Math.round(h / 24) + ' days ago';
};
const dlong = k => {
  const t = Date.now(),
    d = new Date(k + 'T12:00');
  return k === dkey({ k: t })
    ? 'Today, ' + d.toLocaleDateString([], { month: 'short', day: 'numeric' })
    : k === dkey({ k: t + 864e5 })
      ? 'Tomorrow, ' + d.toLocaleDateString([], { month: 'short', day: 'numeric' })
      : d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
};
const chip = t => `<span class="ab" style="background:${t.c}" aria-hidden="true">${esc(t.ab)}</span>`;
// ---- Your own bets: saved in this browser only, settled from ESPN's final scores and box scores ----
const reg = new Map();
const tell = (a, b) => {
  $('toast').hidden = false;
  $('toastb').innerHTML = `<b>${esc(a)}</b><span class="sm">${esc(b)}</span>`;
  clearTimeout(tell.t);
  tell.t = setTimeout(() => {
    $('toast').hidden = true;
  }, 7e3);
};
const bars = (l, v, c) =>
  `<div class="pair"><span>${l}</span><div class="track ${c}"><i style="width:${+v}%"></i></div><span>${+v}%</span></div>`;
