{
const $ = i => document.getElementById(i), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const sg = n => n > 0 ? '+' + n : '' + n, pc = x => (x * 100).toFixed(1) + '%', cash = x => (x < 0 ? '−' : '') + '$' + Math.abs(x).toFixed(2);
const TYPE = {spread: 'Spreads', ml: 'Moneylines', total: 'Totals'}, ONE = {spread: 'Spread', ml: 'Moneyline', total: 'Total'};
const ICON = {NFL: 'foot', 'College football': 'foot', NBA: 'hoop', WNBA: 'hoop', 'College basketball': 'hoop', 'Premier League': 'socc', Soccer: 'socc', NHL: 'puck'};
const st = {sport: 'all', day: '', type: 'all', tab: 'value', ex: 1.5, mo: 1, stake: 100, slip: [], ps: 'best', al: false, pk: 'all', who: 'all', saved: []};
try { Object.assign(st, JSON.parse(localStorage.getItem('edge-auto') || '{}')) } catch (e) {}
for (const k of ['slip', 'saved']) if (!Array.isArray(st[k])) st[k] = [];
// Write to the page only when something changed, so a refresh never disturbs what you are reading
const had = {}, out = i => ({set innerHTML(x) { if (had[i] !== x) { had[i] = x; $(i).innerHTML = x } }});
const save = () => { try { localStorage.setItem('edge-auto', JSON.stringify(st)) } catch (e) {} };
let cur = 'games', D, every = [], shown = [], props = [], fan = [], find = '', slipOpen = false; const opened = new Set();
const when = g => new Date(g.k).toLocaleString([], {weekday: 'short', hour: 'numeric', minute: '2-digit'});
const dkey = g => { const d = new Date(g.k); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
const dname = k => k === dkey({k: Date.now()}) ? 'Today' : new Date(k + 'T12:00').toLocaleDateString([], {weekday: 'short', month: 'short', day: 'numeric'});
const live = () => D.games.filter(g => new Date(g.k) > Date.now()), match = g => g.an + ' at ' + g.hn, has = g => ['spread', 'ml', 'total'].filter(m => g[m].some(Boolean));
const FAN = 'FanDuel', id = b => (b.only ? FAN + '|' : b.kal ? 'Kalshi|' : '') + bare(b), bare = b => b.m === 'prop' ? ['prop', b.g.k, b.prop.n, b.prop.k, b.side].join('|') : [b.g.sp, b.g.k, match(b.g), b.m, b.side].join('|'), W = () => ({ex: st.ex, mo: st.mo});
const evHTML = x => { const t = cash(x * 100), z = t === '$0.00' || t === '−$0.00'; return `<span class="${x > 0 && !z ? 'up' : ''}">${x > 0 && !z ? '+' : ''}${z ? '$0.00' : t}</span>` };
const full = b => b.m === 'prop' ? label(D, b) : b.m === 'total' ? label(D, b) + ', ' + match(b.g) : b.side === 2 ? 'Draw, ' + match(b.g) : label(D, b);
const pays = o => '$' + (st.stake * (dec(o) - 1)).toFixed(2);
function chips(el, arr, cur, fn, after = draw) {
  const box = $(el), x = box.scrollLeft;
  out(el).innerHTML = arr.map(([v, t, i]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${v === cur}">${esc(t)}${i || ''}</button>`).join('');
  box.scrollLeft = x;
  box.onclick = e => { const b = e.target.closest('button'); if (!b) return; const v = b.dataset.v; fn(v); save(); after(); [...box.children].find(c => c.dataset.v === v)?.focus({preventScroll: true}) };
}
// How popular a bet is: expert picks (softened when few) averaged with the public's bets and money
// A published pick counts in full when it is on the same line or a tougher one, and half when it is on an easier line.
// Picks on the other side count in full only when both could not win together.
function backing(b) {
  const r = {yes: [], no: [], y: 0, n: 0, off: false};
  if (b.side === 2) return r;
  const day = k => k.slice(0, 10), prop = b.m === 'prop', total = b.m === 'total';
  for (const p of D.backs || []) {
    if (p.sp !== b.g.sp || p.m !== b.m && !(b.m === 'ml' && p.m === 'spread' && p.l < 0) || p.d !== day(b.g.k)) continue;
    if (prop ? p.t !== b.prop.n || p.k !== b.prop.k : ![b.g.a, b.g.h].includes(p.t)) continue;
    const side = prop || total ? p.s : p.t === b.g.h ? 1 : 0, same = side === b.side;
    let w = 1;
    if (b.m !== 'ml' && p.l != null) {
      // hard: how much tougher the pick's line is than this bet's line, seen from this bet's side
      const hard = b.m === 'spread' ? (same ? b.line - p.l : b.line + p.l) : (b.side ? b.line - p.l : p.l - b.line);
      if (same ? hard < 0 : hard > 0 && b.m === 'spread' || !same && b.m !== 'spread' && hard > 0) { w = .5; r.off = true }
    }
    if ((same ? r.yes : r.no).includes(p.by)) continue;
    if (same) { r.yes.push(p.by); r.y += w } else { r.no.push(p.by); r.n += w }
  }
  return r;
}
// Expert picks arrive in extras.json. Without them the scores rest on value and win chance alone.
const experts = () => (D.backs || []).length > 0 || D.games.some(g => g.ats[0] + g.ats[1]);
const seen = new WeakMap(), popular = b => { let p = seen.get(b); if (!p) seen.set(b, p = liking(b)); return p };
function liking(b) {
  if (b.side === 2) return {};
  const c = b.m === 'prop' ? [0, 0] : b.g[{spread: 'ats', ml: 'win', total: 'ou'}[b.m]], k = backing(b), x = [], t = [];
  const y = c[b.side] + k.yes.length, n = c[0] + c[1] + k.yes.length + k.no.length, wy = c[b.side] + k.y, wn = c[0] + c[1] + k.y + k.n;
  if (n) { x.push((wy + 1) / (wn + 2) * 100); t.push(`${y} of ${n} expert${n > 1 ? 's' : ''}`) }
  const s = b.m === 'prop' ? null : splitFor(b.g, b.m);
  if (s) { const f = v => s.s === b.side ? v : 100 - v; if (s.b != null) { x.push(f(s.b)); t.push(`${f(s.b)}% of bets`) } if (s.d != null) { x.push(f(s.d)); t.push(`${f(s.d)}% of money`) } }
  return x.length ? {score: mean(x), text: t.join(', '), n, off: k.off, yes: k.yes, no: k.no} : {};
}
const splitFor = (g, m) => D.splits.find(s => (s.sp || 'NFL') === g.sp && s.m === m && g === D.games.find(q => q.sp === g.sp && [q.a, q.h].includes(s.t)));
const TABS = {
  value: ['Best value', 'Highest value first. A minus means the bet is priced to lose money over time, even at the best book.'],
  pop: ['Most picked', 'What experts and the betting public are on, most popular first. Popular is not the same as good value, so check the number on the right.'],
  likely: ['Most likely to win', 'Highest win chance first. These win often but pay little, so check the value before calling one safe.'],
  big: ['Big payouts', 'Bets that pay +150 or better, best value first. Nearly all of these are moneylines.']};
function rank(L) {
  const v = (a, b) => b.ev - a.ev;
  return st.tab === 'value' ? [...L].sort(v) : st.tab === 'likely' ? [...L].sort((a, b) => b.q - a.q) : st.tab === 'big' ? L.filter(b => b.odds >= 150).sort(v)
    : L.map(b => [b, popular(b).score || 0]).filter(x => x[1] > 50).sort((a, b) => b[1] - a[1]).map(x => x[0]);
}
const addBtn = (b, cls = 'add') => { const on = st.slip.includes(id(b)); return `<button type="button" class="${cls}" data-add="${esc(id(b))}" aria-pressed="${on}" aria-label="${on ? 'Remove' : 'Add'} ${esc(full(b))}">` };
// Live check: while the page is open it reads ESPN's public scoreboard every 2 minutes, which carries DraftKings' current line.
// The live line is only used to warn that a morning price is out of date. Mixing it into the comparison would invent bargains.
const FEED = {NFL: 'football/nfl', NBA: 'basketball/nba', NHL: 'hockey/nhl', MLB: 'baseball/mlb', WNBA: 'basketball/wnba', 'College football': 'football/college-football', 'College basketball': 'basketball/mens-college-basketball', 'Premier League': 'soccer/eng.1', MLS: 'soccer/usa.1', 'Champions League': 'soccer/uefa.champions'};
const now = new Map(), scores = []; let checked = 0, busy = false;
const plain = s => String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
const num = x => { const n = parseFloat(String(x ?? '').replace(/^[ou]/i, '').replace(/^(even|ev)$/i, '100').replace(/^(pk|pick)$/i, '0')); return Number.isFinite(n) ? n : null };
const isTeam = (t, n) => [t.displayName, t.shortDisplayName, t.name, t.location].some(x => plain(x) === plain(n));
function readOdds(o) {
  const c = (x, k) => x?.[k]?.close, all = a => a.every(v => v != null), ps = [num(c(o.pointSpread, 'away')?.line), num(c(o.pointSpread, 'away')?.odds), num(c(o.pointSpread, 'home')?.odds)];
  const ml = [num(c(o.moneyline, 'away')?.odds), num(c(o.moneyline, 'home')?.odds)], t = [num(c(o.total, 'over')?.line), num(c(o.total, 'over')?.odds), num(c(o.total, 'under')?.odds)];
  return {spread: all(ps) ? ps : null, ml: all(ml) ? ml : null, total: all(t) ? t : null};
}
// Live chances: Polymarket's public price feed. The page asks only for the lines next to DraftKings' current ones.
let LINES = null, book = {}, asked = 0;
async function lines() { if (!LINES) try { LINES = await (await fetch('lines.json', {cache: 'no-cache'})).json() } catch (e) { LINES = {games: []} } return LINES }
const liveOf = g => LINES?.games.find(x => x.sp === g.sp && x.k === g.k && x.a === g.an && x.h === g.hn);
async function quotes(ids) {
  ids = [...new Set(ids)]; const out = {};
  for (let i = 0; i < ids.length; i += 200) try {
    const r = await fetch('https://clob.polymarket.com/prices', {method: 'POST', headers: {'Content-Type': 'application/json'}, signal: soon(), body: JSON.stringify(ids.slice(i, i + 200).flatMap(t => [{token_id: t, side: 'BUY'}, {token_id: t, side: 'SELL'}]))});
    if (r.ok) for (const [t, p] of Object.entries(await r.json())) { const b = +p.BUY, s = +p.SELL; if (b > 0 && s > 0 && s < 1 && s >= b && s - b <= .04) out[t] = (b + s) / 2 } // wide gaps between buyers and sellers are ignored
  } catch (e) {}
  return out;
}
// Lines on both sides of L: spreads are stored from the away team's side, totals as the over
const near = (e, m, L) => { const v = e[m], lo = v.filter(x => x[0] <= L).pop(), hi = v.find(x => x[0] >= L); return lo && hi && hi[0] - lo[0] <= 2.01 ? [lo, hi] : null };
const wants = (e, m, L) => m === 'ml' ? (e.ml ? [e.ml] : []) : [L - .5, L, L + .5].flatMap(x => near(e, m, x) || []).map(x => x[1]);
// Chance of the away or over side at line L: [win, tie, lose]
function chance(e, m, L) {
  if (m === 'ml') return book[e.ml] == null ? null : [book[e.ml], 0, 1 - book[e.ml]];
  const at = x => { const n = near(e, m, x); if (!n) return null; const [p, q] = n.map(t => book[t[1]]); if (p == null || q == null) return null; return n[0][0] === n[1][0] ? p : p + (q - p) * (x - n[0][0]) / (n[1][0] - n[0][0]) };
  if (L % 1) { const p = at(L); return p == null ? null : [p, 0, 1 - p] }
  const u = at(L - .5), v = at(L + .5); if (u == null || v == null) return null;
  const win = Math.min(u, v), any = Math.max(u, v); return [win, any - win, 1 - any];
}
function liveBet(g, m, side, line, odds) {
  const e = liveOf(g); if (!e) return null; const c = chance(e, m, m === 'spread' && side ? -line : line); if (!c) return null;
  const [w, t, l] = side ? [c[2], c[1], c[0]] : c, q = w / (w + l); if (!(q > .02 && q < .98)) return null;
  return {g, m, side, line, odds, book: D.books.indexOf('DraftKings'), q, base: q, win: w, push: t, lose: l, ev: w * (dec(odds) - 1) - l, even: amer(1 + l / w), n: 9, live: true};
}
// The price a bet has to beat right now, at any sportsbook. It comes from live chances, so it stays current even when a book's own price here is older.
const beat2 = b => { const t = b.live ? b : b.m === 'prop' || b.side === 2 || Date.now() - asked > 6e5 ? null : liveBet(b.g, b.m, b.side, b.line, b.odds); return t ? {now: t.even, bad: !b.live && b.ev > 0 && t.ev <= 0} : null };
// Where another book's price has probably gone: its last known price, moved by as much as DraftKings has really moved since. An estimate, never used for ranking.
function guess(b) {
  const i = D.books.indexOf('DraftKings'), n = now.get(b.g)?.[b.m], w = b.g[b.m]?.[i]; if (b.live || b.book === i || b.m === 'prop' || b.side === 2 || !n || !w || w.length !== n.length) return null;
  const P = o => 1 / dec(o), was = b.m === 'ml' ? w[b.side] : w[1 + b.side], is = b.m === 'ml' ? n[b.side] : n[1 + b.side], p = Math.max(.03, Math.min(.97, P(b.odds) * P(is) / P(was)));
  const odds = Math.round(amer(1 / p) / (Math.abs(b.odds) >= 200 ? 5 : 1)) * (Math.abs(b.odds) >= 200 ? 5 : 1), line = b.m === 'ml' ? 0 : b.line + (n[0] - w[0]) * (b.m === 'spread' && b.side ? -1 : 1);
  return {odds, line, same: line === (b.m === 'ml' ? 0 : b.line) && Math.abs(P(odds) - P(b.odds)) < .008};
}
// Kalshi: public prices in cents, collected about every 10 minutes. Its fee, 7% of price x (1 - price), is added to what a bet costs.
let KAL = null, kal = [];
const kfee = c => c + .07 * c * (1 - c), kodds = c => { const d = 1 / kfee(c); return d >= 2 ? (d - 1) * 100 : -100 / (d - 1) }, cents = c => (c * 100).toFixed(1).replace('.0', '') + '¢';
const kmax = b => { const q = b.win / (b.win + b.lose); return Math.floor((1.07 - Math.sqrt(1.07 ** 2 - .28 * q)) / .14 * 100 + 1e-9) }; // highest whole-cent price still worth paying
const kalFrom = () => new Date(KAL.made).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
const kalJudge = (g, m, s, line, c) => { const o = kodds(c), t = Date.now() - asked < 6e5 && s < 2 ? liveBet(g, m, s, line, o) : null; return t ? {...t, live: false, vs: 1} : price(D, g, m, s, line, o, W()) };
async function kalshi() {
  for (const u of ['https://raw.githubusercontent.com/azjsmitty/edge-board/live/kalshi.json']) try { const j = await (await fetch(u, {cache: 'no-cache', signal: soon()})).json(); if (Array.isArray(j.games) && (!KAL || j.made >= KAL.made)) KAL = j } catch (e) {}
}
function kalBets(up, extra) { // extra: every line near the main one, not only the main one
  if (!KAL || Date.now() - new Date(KAL.made) > 3 * 36e5) return []; const out = [];
  for (const e of KAL.games) {
    const g = up.find(g => g.sp === e.sp && g.k === e.k && g.an === e.a && g.hn === e.h); if (!g) continue;
    const add = (m, s, line, c) => { if (!(c > 0)) return; const r = kalJudge(g, m, s, line, c); if (r) out.push({...r, book: -1, kal: true, cents: c, n: 9}) };
    e.ml.forEach((c, s) => add('ml', s, 0, c));
    for (const m of ['spread', 'total']) { // the line closest to the one most sportsbooks have
      const v = g[m].filter(Boolean).map(o => o[0]).sort((a, b) => a - b), mid = v[v.length >> 1], L = mid == null ? [] : [...e[m]].sort((a, b) => Math.abs(a[0] - mid) - Math.abs(b[0] - mid));
      for (const x of extra ? L : L.slice(0, 1).filter(x => Math.abs(x[0] - mid) <= 1.5)) { add(m, 0, x[0], x[1]); add(m, 1, m === 'spread' ? -x[0] : x[0], x[2]) }
    }
  }
  return out;
}
// Everything else on Kalshi for the games shown, best value first
let kmore = 20;
function kalList(games, T) {
  const box = $('kmore'), KL = st.who === 'kalshi' && KAL; box.hidden = !KL; if (!KL) return;
  const key = b => bare(b) + '|' + b.line, used = new Set(T.map(r => key(r.b))), L = rankEV(kalBets(games, true).filter(b => !used.has(key(b)) && !lag(b)));
  $('kcount').textContent = L.length ? `${L.length} more Kalshi bets for these games, best value first. Extra spreads and totals near the main line are included, so many are versions of the same bet. Values on extra lines are rougher, because most sportsbooks here do not price them.` : 'No other Kalshi bets for these games.';
  out('klist').innerHTML = L.slice(0, kmore).map(rowHTML).join(''); $('kbtn').hidden = L.length <= kmore; $('kbtn').textContent = `Show ${Math.min(20, L.length - kmore)} more`;
}
const guessText = b => { const e = guess(b); if (!e) return ''; const s = D.books[b.book]; return e.same ? ` DraftKings has barely moved, so ${esc(s)} is probably still close to ${sg(b.odds)}.` : ` <b>${esc(s)} is probably near ${b.m === 'ml' ? '' : (b.m === 'spread' ? (e.line ? sg(e.line) : 'pick') : e.line) + ' at '}${sg(e.odds)} now</b> (estimate, from how DraftKings moved).` };
// Type the price your app shows and get an answer on the spot
const typed = new Map();
function verdict(b, t) {
  if (b.kal) {
    const c = parseFloat(String(t ?? '').replace(/[^\d.]/g, '')) / 100; if (!String(t ?? '').trim()) return ''; if (!(c >= .01 && c <= .99)) return 'Type the price in cents, from 1 to 99.';
    const r = kalJudge(b.g, b.m, b.side, b.line, c); if (!r) return 'Nothing to compare that with yet.';
    return `<b class="${r.ev > 0 ? 'tgt' : ''}">${r.ev > 0 ? 'Good price.' : 'Skip it.'}</b> ${cents(c)} is worth ${r.ev > 0 ? '+' : ''}${cash(r.ev * 100)} per $100 after the fee. You need ${kmax(r)}¢ or lower.`;
  }
  t = String(t ?? '').replace(/[−–]/g, '-').replace(/\s/g, ''); if (!t) return ''; if (/^(ev|even)$/i.test(t)) t = '+100';
  let o = /^[+-]?\d+$/.test(t) ? +t : NaN; if (!/^[+-]/.test(t) && b.odds < 0) o = -o; // no sign typed: same sign as the price shown
  if (!(Math.abs(o) >= 100 && Math.abs(o) <= 20000)) return Math.abs(o) < 100 || isNaN(o) ? 'Type the odds, such as -135 or +120.' : '';
  const lv = Date.now() - asked < 6e5 ? liveBet(b.g, b.m, b.side, b.line, o) : null, r = lv || price(D, b.g, b.m, b.side, b.line, o, W()); if (!r) return 'Nothing to compare that with yet.';
  return `<b class="${r.ev > 0 ? 'tgt' : ''}">${r.ev > 0 ? 'Good price.' : 'Skip it.'}</b> ${sg(o)} is worth ${r.ev > 0 ? '+' : ''}${cash(r.ev * 100)} per $100 ${lv ? 'against live prices' : 'against the latest odds refresh'}. You need better than ${sg(r.even)}.`;
}
const askBox = b => { const k = id(b); return `<div class="ask"><label>${b.kal ? 'Kalshi' : esc(D.books[b.book])} shows${b.m === 'ml' ? '' : ' (at ' + (b.m === 'spread' ? (b.line ? sg(b.line) : 'pick') : b.line) + ')'} <input type="text" autocomplete="off" enterkeyhint="done" maxlength="7" placeholder="${b.kal ? cents(b.cents) : sg(b.odds)}" data-ask="${esc(k)}" value="${esc(typed.get(k) || '')}"></label><p class="sm" role="status">${verdict(b, typed.get(k))}</p></div>` };
document.addEventListener('input', e => { const k = e.target.dataset?.ask; if (!k || !D) return; const b = fan.concat(kal).find(x => id(x) === k); if (!b) return; typed.set(k, e.target.value); e.target.closest('.ask').querySelector('p').innerHTML = verdict(b, e.target.value) });
let liveBets = []; const trend = new Map();
async function reprice() {
  const old = new Map(liveBets.filter(b => b.m === 'ml' && !b.side).map(b => [b.g, b.q]));
  const L = await lines(), need = []; if (!L.games.length) return;
  for (const [g, o] of now) { const e = liveOf(g); if (!e) continue; if (o.ml) need.push(...wants(e, 'ml')); if (o.spread) need.push(...wants(e, 'spread', o.spread[0])); if (o.total) need.push(...wants(e, 'total', o.total[0])) }
  for (const b of new Set([...every, ...fan])) { if (b.m === 'prop' || b.side === 2 || new Date(b.g.k) - Date.now() > 36 * 36e5) continue; const e = liveOf(b.g); if (e) need.push(...wants(e, b.m, b.m === 'spread' && b.side ? -b.line : b.line)) }
  if (!need.length) { liveBets = []; return }
  const got = await quotes(need); if (!Object.keys(got).length) return; book = {...book, ...got}; asked = Date.now();
  // a price that did not come back this time is too old to use
  for (const t of need) if (got[t] == null) delete book[t];
  liveBets = []; for (const [g, o] of now) for (const s of [0, 1]) { if (o.ml) liveBets.push(liveBet(g, 'ml', s, 0, o.ml[s])); if (o.spread) liveBets.push(liveBet(g, 'spread', s, s ? -o.spread[0] : o.spread[0], o.spread[1 + s])); if (o.total) liveBets.push(liveBet(g, 'total', s, o.total[0], o.total[1 + s])) }
  liveBets = liveBets.filter(Boolean); trend.clear(); for (const b of liveBets) if (b.m === 'ml' && !b.side && old.has(b.g) && Math.abs(b.q - old.get(b.g)) >= .003) trend.set(b.g, b.q - old.get(b.g));
}
const results = new Map();
// Games under way are no longer on the odds board, so ask for tonight's scoreboard of every sport on it (New York dates, and last night's until 4 AM)
function today() {
  const d = t => new Date(t).toLocaleDateString('en-CA', {timeZone: 'America/New_York'}).replace(/-/g, ''), days = [...new Set([d(Date.now()), d(Date.now() - 4 * 36e5)])];
  return [...new Set(D.games.map(g => g.sp))].filter(s => FEED[s]).flatMap(s => days.map(x => s + '|' + x));
}
// A new morning file, or new expert picks, may have arrived while the page was open
let raw = '', leaving = false;
async function newer() { try { const t = await (await fetch('data.json', {cache: 'no-cache'})).text(); if (raw && t !== raw && !slipOpen && !dlg.open && !/INPUT|SELECT/.test(document.activeElement?.tagName || '')) { leaving = true; try { sessionStorage.setItem('edge-y', scrollY); sessionStorage.setItem('edge-more', gmore); sessionStorage.setItem('edge-at', JSON.stringify(holdAt())) } catch (e) {} location.reload() } raw = raw || t } catch (e) {} }
const soon = () => AbortSignal.timeout ? AbortSignal.timeout(15e3) : undefined;
async function pulse() { if (!D || busy || document.hidden) return; busy = true; try { await beat() } catch (e) { console.error(e) } finally { busy = false } }
async function beat() {
  const want = [...new Set([...D.games].filter(g => { const t = new Date(g.k) - Date.now(); return FEED[g.sp] && t < 36 * 36e5 && t > -6 * 36e5 }).map(g => g.sp + '|' + g.k.slice(0, 10).replace(/-/g, '')).concat(today()))].map(x => x.split('|')); let ok = 0; const S = [];
  await Promise.all(want.map(async ([sp, day]) => { try {
    const q = '?dates=' + day + (sp === 'College basketball' ? '&groups=50&limit=400' : sp === 'College football' ? '&groups=80&limit=300' : ''), j = await (await fetch(`https://site.api.espn.com/apis/site/v2/sports/${FEED[sp]}/scoreboard${q}`, {signal: soon()})).json(); ok++;
    for (const e of j.events || []) { const c = e.competitions?.[0], A = c?.competitors?.find(x => x.homeAway === 'away'), H = c?.competitors?.find(x => x.homeAway === 'home'); if (!A || !H) continue;
      const state = e.status?.type?.state, o = c.odds?.[0], g = D.games.find(g => g.sp === sp && Math.abs(new Date(g.k) - new Date(e.date)) < 4 * 36e5 && isTeam(A.team, g.an) && isTeam(H.team, g.hn));
      const nm = t => t.shortDisplayName || t.displayName; for (const [t, n] of [[A.team, g ? g.an : nm(A.team)], [H.team, g ? g.hn : nm(H.team)]]) learnTeam(sp, n, t.abbreviation, t.color, nm(t));
      if (state === 'in') S.push({g: g || {sp, an: A.team.shortDisplayName || A.team.displayName, hn: H.team.shortDisplayName || H.team.displayName}, a: A.score, h: H.score, t: e.status.type.shortDetail || 'Live'});
      if (!g) continue;
      if (state === 'in' || state === 'post') results.set(g.id, {a: +A.score, h: +H.score, done: state === 'post' && e.status.type.completed !== false, t: e.status.type.shortDetail || ''});
      if (state === 'pre' && o && /draft/i.test(o.provider?.name || '')) now.set(g, readOdds(o)); else now.delete(g);
    } } catch (e) {} }));
  await Promise.all([ok ? reprice() : null, kalshi()]); newer();
  if (!ok) return; checked = Date.now(); scores.splice(0, scores.length, ...S); draw(); alerts(); record(); myBets(); settle(); if (typeof check === 'function') check();
}
// How far DraftKings has moved since the odds were loaded, for one kind of bet
function moved(g, m) {
  const i = D.books.indexOf('DraftKings'), w = g[m]?.[i], n = now.get(g)?.[m]; if (!w || !n) return null;
  if (m === 'ml') { if (w.length > 2) return null; const f = o => fair(...o)[0]; return Math.abs(f(n) - f(w)) >= .025 ? {was: w, now: n} : null }
  return Math.abs(n[0] - w[0]) >= 1 ? {was: w, now: n} : null;
}
const lineText = (g, m, o, s) => m === 'ml' ? sg(o[s]) : m === 'total' ? '' + o[0] : sg(s ? -o[0] : o[0]);
const hurt = b => { if (b.m !== 'prop') return null; const h = (D.inj || []).find(x => x.sp === b.g.sp && x.n === b.prop.n && x.d === b.g.k.slice(0, 10)); if (h) return h; // hand-checked news first, then ESPN's list
  const i = INJ[b.g.sp]?.[nameKey(b.prop.n)]; return i && i !== 'Active' ? {s: i.toLowerCase()} : null };
// Reasons to be careful with a price that looks good
// Real prices rarely sit this far from the live market. It nearly always means the DraftKings price from ESPN is behind, so it is shown as a warning and never ranked.
// Kalshi prices over 20 minutes old cannot be called good against live chances either.
const oldKal = b => b.kal && b.vs && b.ev > 0 && Date.now() - new Date(KAL.made) > 12e5;
const lag = b => (b.live || b.kal) && b.ev > .03 || oldKal(b);
function care(b) {
  if (b.kp) return ''; const h = hurt(b), t = [];
  if (h) t.push(`${b.prop.n} is listed as ${h.s}.`);
  const mv = !b.live && !b.kal && b.m !== 'prop' && b.side < 2 && moved(b.g, b.m); if (mv) t.push(`DraftKings has moved from ${lineText(b.g, b.m, mv.was, b.side)} to ${lineText(b.g, b.m, mv.now, b.side)} since these odds loaded, so recheck this price.`);
  if (oldKal(b) && b.ev <= .03) t.push(`This Kalshi price is from ${kalFrom()}, too old to trust against live chances. It is only good at ${kmax(b)}¢ or lower in your app.`);
  else if (lag(b) && b.kal) t.push(`That is a much better price than ${b.vs ? 'Polymarket' : 'the sportsbooks'} would suggest, so one of them is probably out of date. It is only good at ${kmax(b)}¢ or lower in your app.`);
  else if (lag(b)) t.push(`Live traders give it ${pc(b.q)}, which does not fit that price. ESPN is probably showing an old DraftKings price, or there is late news. It is only good if your app still beats ${sg(b.even)}.`);
  if (beat2(b)?.bad) t.push('Live chances have moved, so the price shown here is no longer good enough.');
  if (offLine(b)) t.push('This line is far from every other book. That usually means late news or an out-of-date price.');
  else if (!h && b.m === 'prop' && b.ev > .05) t.push('Big gap, so check injury news first.');
  return t.join(' ');
}
// A small tag beside every price that is not live: how old it is, and the price that would make it a good bet
const from = g => { const s = D.stamps[g.st || g.sp]?.[1]; if (!s) return ''; const t = new Date(s); return (dkey({k: s}) === dkey({k: Date.now()}) ? '' : t.toLocaleDateString([], {weekday: 'short'}) + ' ') + t.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'}) };
const need = b => { const t = beat2(b), x = t ? t.now : b.even; return x === -100 ? 100 : x };
function note(b) {
  if (b.kp) return `<span class="note"><span>From ${kalFrom()}</span><b>Good at ${orBetter(b.q, true)} or better at any book</b></span>`;
  if (b.kal) return `<span class="note"><span>From ${kalFrom()}</span><b>Good at ${kmax(b)}¢ or lower</b></span>`;
  const w = b.live ? '' : from(b.m === 'prop' ? {sp: 'Props'} : b.g);
  const n = !b.live && b.side < 2 && D.books[b.book] === 'DraftKings' && now.get(b.g)?.[b.m], cur = n && (b.m === 'ml' ? sg(n[b.side]) : (b.m === 'total' ? n[0] : sg(b.side ? -n[0] : n[0])) + ' at ' + sg(n[1 + b.side]));
  return `<span class="note${b.live || cur ? ' lv' : ''}"><span>${b.live ? 'Latest price' : cur ? 'Latest: ' + cur : 'Not live' + (w ? ', from ' + w : '')}</span><b>Good if better than ${sg(need(b))}</b></span>`;
}
// Our own projections, from this season's scores (model.mjs). A second opinion only: they never change a score or the lock.
let MD = null, pmore = 12;
const phi = z => { const t = 1 / (1 + .2316419 * Math.abs(z)), d = .3989423 * Math.exp(-z * z / 2), p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p };
const poisson = l => { const o = [Math.exp(-l)]; for (let i = 1; i < 15; i++) o.push(o[i - 1] * l / i); return o };
// Only sports where the projections stay near the sportsbooks on average (within 7 points of win chance) are good enough to show
const solid = {};
function proj(g) {
  if (!MD?.games[g.id]) return null;
  if (solid[g.sp] == null) { const v = D.games.filter(x => x.sp === g.sp && MD.games[x.id] && market(x) != null).map(x => Math.abs(MD.games[x.id].w - market(x))); solid[g.sp] = v.length >= 3 && v.reduce((a, b) => a + b, 0) / v.length <= .07 }
  return solid[g.sp] ? MD.games[g.id] : null;
}
function ours(b) {
  const p = proj(b.g), t = MD?.test[b.g.sp]; if (!p || !t || b.m === 'prop') return null;
  if (b.m === 'ml') return b.side === 2 ? p.d ?? null : b.side ? 1 - p.w - (p.d || 0) : p.w;
  const s = b.m === 'spread', v = b.side ? -1 : 1; // over or under, or either team with its line
  if (!t.goals) return s ? phi(((p.a - p.h) * v + b.line) / t.sd) : phi((p.a + p.h - b.line) * v / t.st);
  const x = poisson(p.a), y = poisson(p.h); let w = 0, l = 0; for (let i = 0; i < 15; i++) for (let j = 0; j < 15; j++) { const d = s ? (i - j) * v + b.line : (i + j - b.line) * v; if (d > 0) w += x[i] * y[j]; else if (d < 0) l += x[i] * y[j] }
  return w / (w + l);
}
// Claude's pretend $100 bets (paper.mjs), added up by week, Monday to Sunday
let ME = null, mmore = 10;
const gain = x => `<b class="${x > 0 ? 'pos' : x < 0 ? 'neg' : ''}">${x < 0 ? '−' : x > 0 ? '+' : ''}$${Math.abs(x).toFixed(2)}</b>`, monday = k => { const d = new Date(k.slice(0, 10) + 'T12:00Z'); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10) }, dayOf = s => new Date(s + 'T18:00Z').toLocaleDateString([], {month: 'short', day: 'numeric'});
const wins3 = B => { const n = r => B.filter(b => b.r === r).length; return `${n('W')}-${n('L')}${n('P') ? '-' + n('P') : ''}` };
function mine() {
  const has = !!ME?.bets?.length; $('mine').hidden = !has; tabs(); if (!has) return;
  const B = ME.bets, G = B.filter(b => b.r), sum = L => L.reduce((s, b) => s + b.pl, 0), risk = L => L.filter(b => b.r !== 'P').length * 100, wk = monday(new Date().toLocaleDateString('en-CA', {timeZone: 'America/New_York'})), now = G.filter(b => monday(b.k) === wk);
  out('mtop').innerHTML = `<div>${gain(sum(G))}<span>total profit</span></div><div>${gain(sum(now))}<span>this week</span></div><div><b>${wins3(G)}</b><span>won and lost</span></div><div><b>${risk(G) ? (sum(G) / risk(G) * 100).toFixed(1).replace('-', '−') + '%' : '–'}</b><span>return on money bet</span></div>`;
  const W = [...new Set(B.map(b => monday(b.k)))].sort().reverse(); out('mweeks').innerHTML = '<thead><tr><th>Week of</th><th>Bets</th><th>Record</th><th>Profit</th></tr></thead><tbody>' + W.map(w => { const L = B.filter(b => monday(b.k) === w), D = L.filter(b => b.r), left = L.length - D.length; return `<tr><td>${dayOf(w)}</td><td>${L.length}</td><td>${D.length ? wins3(D) : ''}${left ? `${D.length ? ', ' : ''}${left} open` : ''}</td><td>${D.length ? gain(sum(D)) : '–'}</td></tr>` }).join('') + '</tbody>';
  const row = (b, x) => `<div class="mb"><div><h3>${esc(b.p)}</h3><div class="sm dim">${esc(b.sp)}. ${esc(b.g)}, ${esc(b.r ? dayOf(b.k.slice(0, 10)) : when(b))}${b.s ? `. Final ${b.s[0]}-${b.s[1]}` : b.got != null ? `. He finished with ${b.got}` : ''}${b.c ? `. ${b.c.v > 0 ? 'Beat' : 'Did not beat'} the closing price${b.c.l != null ? ` (closed ${b.m === 'total' ? b.c.l : sg(b.c.l)})` : b.c.o != null ? ` (closed ${sg(b.c.o)})` : ''}` : ''}</div></div><div>${x}<div class="sm dim">${b.cents ? b.cents + '¢' : sg(b.odds)} at ${esc(b.book)}</div></div><p class="sm why">${b.q ? `<b>${Math.round(b.q * 100)}% confident, needs ${Math.round(100 / dec(b.odds))}% to pay off.</b> ` : ''}${esc(b.why)}</p></div>`, late = b => Date.now() > new Date(b.k);
  out('mopen').innerHTML = B.filter(b => !b.r).sort((a, b) => a.k < b.k ? -1 : 1).map(b => row(b, late(b) ? 'Waiting' : `wins $${((dec(b.odds) - 1) * 100).toFixed(0)}`)).join('') || '<p style="padding:14px 0">Nothing open right now.</p>';
  $('mtoday').textContent = ME.today ? `${dayOf(ME.today.d)}: ${ME.today.text}` : '';
  out('mnotes').innerHTML = ME.notes?.length ? '<h3 class="grp">What Claude has learned</h3>' + ME.notes.map(x => `<p class="sm" style="padding:8px 0;max-width:80ch"><b>${dayOf(x.d)}.</b> ${esc(x.text)}</p>`).join('') : '';
  const CL = B.filter(b => b.c), cw = CL.filter(b => b.c.v > 0).length; $('mclose').textContent = CL.length ? `Beat the closing price on ${cw} of ${CL.length} bets, by ${(CL.reduce((s, b) => s + b.c.v, 0) / CL.length).toFixed(1).replace('-', '−')}% on average. This shows skill sooner than wins do, because the last price before a game is the most accurate one.` : 'Closing prices: none yet. After each game starts, the bet is compared with DraftKings’ last price. Beating it shows skill sooner than wins do.';
  const F = G.filter(b => b.r !== 'P' && b.q), hits = F.filter(b => b.r === 'W').length; $('mconf').textContent = F.length >= 10 ? `Over ${F.length} settled bets, average confidence was ${Math.round(F.reduce((s, b) => s + b.q, 0) / F.length * 100)}% and ${Math.round(hits / F.length * 100)}% won.` : '';
  const Z = G.sort((a, b) => a.k < b.k ? 1 : -1); out('mdone').innerHTML = Z.length ? '<h3 class="grp">Results</h3>' + Z.slice(0, mmore).map(b => row(b, b.void ? 'Called off' : b.r === 'P' ? 'Tie, $0' : gain(b.pl))).join('') : ''; $('mbtn').hidden = Z.length <= mmore;
}
// Injuries, trades, weather and player projections, collected by players.mjs and props.mjs
let INJ = {}, NEWS = null, PP = null, plmore = 12, seek = '';
const nameKey = s => String(s).toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').replace(/ (jr|sr|ii|iii|iv)$/, '').trim();
const STAT = {pts: ['Points', 'points'], reb: ['Rebounds', 'rebounds'], ast: ['Assists', 'assists'], tpm: ['Threes', 'threes'], pra: ['Pts + reb + ast', 'points, rebounds and assists'], pr: ['Pts + reb', 'points and rebounds'], pa: ['Pts + ast', 'points and assists'], ra: ['Reb + ast', 'rebounds and assists'], stl: ['Steals', 'steals'], blk: ['Blocks', 'blocks'], td: ['Anytime touchdown', 'touchdowns'], ftd: ['First touchdown', 'first touchdowns'], pyd: ['Passing yards', 'passing yards'], ptd: ['Passing touchdowns', 'passing touchdowns'], ryd: ['Rushing yards', 'rushing yards'], rcy: ['Receiving yards', 'receiving yards'], rec: ['Catches', 'catches'], rry: ['Rush + receiving yards', 'rushing and receiving yards'], cmp: ['Completions', 'completions'], att: ['Pass attempts', 'pass attempts'], carries: ['Carries', 'carries'], g: ['Goals', 'goals'], sog: ['Shots on goal', 'shots on goal'], pt: ['Hockey points', 'points'], as: ['Hockey assists', 'assists']};
function moreThan(mu, line, v) { const r = mu / (v - 1), b = 1 - 1 / v; let p = Math.exp(-r * Math.log(v)), s = 0; for (let k = 0; k <= line; k++) { s += p; p *= (k + r) / (k + 1) * b } return Math.min(1, Math.max(0, 1 - s)) }
function news(t) { // weather and injury lists for every game
  NEWS = t; for (const sp in t.inj || {}) { INJ[sp] = {}; for (const i of Object.values(t.inj[sp])) if (i[5]) INJ[sp][nameKey(i[5])] = i[0] }
  const low = s => String(s).toLowerCase();
  for (const g of D.games) { const u = (t.up?.[g.sp] || []).find(u => Math.abs(new Date(u.k) - new Date(g.k)) < 432e5 && (low(u.an).includes(low(g.an)) || low(g.an).includes(low(u.an))) && (low(u.hn).includes(low(g.hn)) || low(g.hn).includes(low(u.hn)))); if (!u) continue; g.ids = [u.a, u.h]; if (u.t) { learnTeam(g.sp, g.an, ...u.t[0]); learnTeam(g.sp, g.hn, ...u.t[1]) }
    if (u.in) { if (g.sp !== 'NBA' && g.sp !== 'NHL') g.wx = 'Indoors' } else if (u.w) { const [f, w, r, gu, c] = u.w; g.wx = `${f}°F, wind ${w} mph${gu >= 25 ? ` with gusts to ${gu}` : ''}${c >= 30 ? `, ${f <= 33 ? 'snow' : 'rain'} ${c >= 70 ? 'likely' : 'possible'}` : ''}` } }
}
const andList = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
function who(g) { // plain sentences on who is missing, who is new and what it does to our projection
  const y = MD?.games[g.id]?.y, x = []; if (!y) return x; [[y.a, g.an, 0], [y.h, g.hn, 1]].forEach(([t, n, i]) => { if (!t) return;
    if (t.who && g.sp === 'NFL' && t.sub) x.push(`${t.who} is expected at quarterback for ${n}.`); if (t.who && g.sp === 'NHL') x.push(`${n} goalie: ${t.who}, expected.`);
    if (t.out?.length) x.push(`Out for ${n}: ${andList(t.out)}.`); if (t.doubt?.length) x.push(`Questionable for ${n}: ${andList(t.doubt)}.`); if (t.add?.length) x.push(`New to ${n}: ${andList(t.add)}.`);
    const s = y.s?.[i] || 0; if (g.sp !== 'NHL' && Math.abs(s) >= 1 && proj(g)) x.push(`Who is playing ${s < 0 ? 'costs' : 'helps'} ${n} about ${Math.abs(s)} points in our projection.`) });
  if (y.t <= -1.5 && proj(g)) x.push(`Weather takes about ${Math.abs(y.t)} points off our projected total.`); return x.map(s => s.replace('..', '.'));
}
const trades = g => (NEWS?.moves?.[g.sp] || []).filter(m => g.ids?.includes(m[1])).slice(0, 3).map(m => `${new Date(m[0] + 'T18:00Z').toLocaleDateString([], {month: 'short', day: 'numeric'})}, ${m[2]}: ${m[3]}`);
// ---- Player props: what each player should do, and the price any bet on him needs ----
const YN = new Set(['td', 'ftd', 'ptd', 'g', 'fg']), KST = {car: 'carries'}, logit = q => Math.log(q / (1 - q)), unlogit = x => 1 / (1 + Math.exp(-x)), mid01 = q => Math.min(.985, Math.max(.015, q));
let KX = null, KXfor = null;
function kalProps() { // Kalshi's player prices by game, player and stat
  if (!KAL?.props || Date.now() - new Date(KAL.made) > 3 * 36e5) return new Map(); if (KXfor === KAL.made) return KX; KX = new Map(); KXfor = KAL.made;
  for (const [k, t, n, s0, line, yes, no] of KAL.props) { if (yes == null || no == null || yes + no > 1.12) continue; const key = [k, t, nameKey(n), KST[s0] || s0].join('|'); if (!KX.has(key)) KX.set(key, []); KX.get(key).push({line, yes, no, m: (yes + 1 - no) / 2}) }
  for (const v of KX.values()) v.sort((a, b) => a.line - b.line); return KX;
}
const kalFor = (r, g) => kalProps().get([g.k, g.a, nameKey(PP.who[r[1]][0]), r[3]].join('|')) || [];
const rawChance = (r, sp, line) => r[3] === 'ftd' ? r[4] : moreThan(r[4], line, PP.v[sp][r[3]] || 1.05);
// Our best estimate: halfway between our number and Kalshi's price for the nearest line. Without a Kalshi price it is ours alone.
function fairChance(r, g, line) { const q = mid01(rawChance(r, g.sp, line)), K = kalFor(r, g); if (!K.length) return {q, own: q}; const k = K.reduce((a, b) => Math.abs(b.line - line) < Math.abs(a.line - line) ? b : a), d = logit(mid01(k.m)) - logit(mid01(rawChance(r, g.sp, k.line))); return {q: unlogit(logit(q) + d / 2), own: q, k: k.line === line || r[3] === 'ftd' ? k : null, near: k} }
// The worst price still worth taking, with 3% to spare (6% when nobody else's price backs us up)
function needs(q, backed) { const d = (backed ? 1.03 : 1.06) / Math.min(.97, Math.max(.01, q)), x = d >= 2 ? (d - 1) * 100 : -100 / (d - 1), s = Math.abs(x) >= 1000 ? 50 : Math.abs(x) >= 300 ? 10 : 5, v = Math.ceil(x / s) * s; return v > -100 && v < 100 ? 100 : v }
const orBetter = (q, b) => q < .02 ? 'Skip' : sg(needs(q, b));
const step = (s, mu) => ({pyd: 25, ryd: mu > 45 ? 10 : 5, rry: 10, rcy: mu > 45 ? 10 : 5, pra: 3, pts: 3, pr: 3, pa: 3, att: 2, cmp: 2, carries: 2})[s] || 1;
function mainLine(r, g) { const s = r[3], K = kalFor(r, g); if (YN.has(s) && s !== 'ptd') return .5; if (K.length) return K.reduce((a, b) => Math.abs(b.m - .5) < Math.abs(a.m - .5) ? b : a).line; let l = Math.max(.5, Math.floor(r[4]) + .5); while (l > .5 && rawChance(r, g.sp, l) < .5 && Math.abs(rawChance(r, g.sp, l - 1) - .5) < Math.abs(rawChance(r, g.sp, l) - .5)) l--; return l }
const what = (s, line, side) => s === 'ftd' ? 'First touchdown' : s === 'fg' ? 'First goal' : s === 'td' ? (line < 1 ? side ? 'No touchdown' : 'Anytime touchdown' : `${line + .5} or more touchdowns`) : s === 'g' && line < 1 ? side ? 'No goal' : 'To score a goal' : `${side ? 'Under' : 'Over'} ${line} ${STAT[s][1]}`;
const cautious = (r, g) => !!(PP.who[r[1]][2]) || INJ[g.sp]?.[nameKey(PP.who[r[1]][0])] === 'Questionable';
let openP = new Set();
function ladder(r, g) { // every nearby line with the price each side needs
  const s = r[3], m = mainLine(r, g), t = step(s, r[4]), S = s === 'td' ? [.5, 1.5, 2.5] : s === 'ftd' ? [.5] : [...new Set([-3, -2, -1, 0, 1, 2, 3].map(i => m + i * t).filter(l => l > 0))];
  return `<table class="lad"><thead><tr><th>Line<th>Over, good at<th>Under, good at</tr></thead><tbody>${S.map(l => { const f = fairChance(r, g, l), b = !!f.near; return `<tr><td>${s === 'td' ? l + .5 + '+' : l}</td><td>${orBetter(f.q, b)}</td><td>${orBetter(1 - f.q, b)}</td></tr>` }).join('')}</tbody></table>`;
}
function bestProps(G) { // Kalshi's player prices that look too low, both sides
  const out_ = []; for (const r of PP.rows) { const g = G.get(r[0]); if (!g || cautious(r, g)) continue; for (const k of kalFor(r, g)) { const own = mid01(rawChance(r, g.sp, k.line)), f = fairChance(r, g, k.line).q; if (Math.abs(own - k.m) > .1 || Math.abs(logit(own) - logit(mid01(k.m))) > .5) continue; // further apart than that and we are nearly always missing news
    for (const side of r[3] === 'ftd' ? [0] : [0, 1]) { const c = side ? k.no : k.yes, q = side ? 1 - f : f, ev = q / kfee(c) - 1; if (c < .15 || c > .85 || ev < .03) continue; out_.push({r, g, side, line: k.line, c, q, own: side ? 1 - own : own, m: side ? 1 - k.m : k.m, ev}) } } }
  const seen = {}; return out_.sort((a, b) => b.ev * b.q - a.ev * a.q).filter(x => (seen[x.r[1]] = (seen[x.r[1]] || 0) + 1) <= 1);
}
// The same props as bets the top 10 can rank. Half the value counts there, because these have no track record yet.
const propBet = x => ({pid: x.r[1], row: x.r, m: 'prop', kp: x, g: x.g, prop: {n: PP.who[x.r[1]][0], k: x.r[3]}, side: x.side, line: x.line, cents: x.c, odds: kodds(x.c), q: x.q, win: x.q, lose: 1 - x.q, push: 0, ev: x.ev, book: -1, n: 9});
const propPicks = games => PP?.rows ? bestProps(new Map(games.map(g => [g.id, g]))).map(propBet) : [];
const propCard = x => `<div class="pp"><div><h3>${esc(PP.who[x.r[1]][0])}</h3><p class="ppw">${esc(what(x.r[3], x.line, x.side))}</p><div class="sm dim">${esc(x.r[2] ? x.g.hn : x.g.an)} ${x.r[2] ? 'vs' : 'at'} ${esc(x.r[2] ? x.g.an : x.g.hn)}, ${esc(when(x.g))}</div></div><div class="need1"><b>${orBetter(x.q, true)}</b><span>or better</span></div><p class="sm ppx">${pc(x.own)} by our numbers, ${pc(x.m)} by Kalshi. Kalshi sells it at <b>${cents(x.c)}</b>, like ${sg(Math.round(kodds(x.c)))} after its fee.</p>${acts(propBet(x))}</div>`;
function fanProps(games) { // FanDuel's own prop prices are not free, so show what price to look for there
  const L = st.who === 'fan' ? propPicks(games).map(score).sort((x, y) => y.all - x.all).slice(0, 5) : [], b = $('fanprops'); b.hidden = !L.length; if (L.length) out('fplist').innerHTML = L.map(r => propCard(r.b.kp)).join('');
}
function playerList(games) {
  const box = $('players'), has = !!PP?.rows?.length; box.hidden = !has; tabs(); if (!has) return;
  const G = new Map(games.map(g => [g.id, g])), R = PP.rows.filter(r => G.has(r[0])), have = Object.keys(STAT).filter(s => R.some(r => r[3] === s)), BP = bestProps(G); if (st.ps !== 'best' && !have.includes(st.ps)) st.ps = 'best';
  chips('pstats', R.length ? [['best', 'Best bets'], ...have.map(s => [s, STAT[s][0]])] : [], st.ps, v => { st.ps = v; plmore = 12 }, () => playerList(games));
  const f = nameKey(seek), hit = r => !f || nameKey(PP.who[r[1]][0]).includes(f), place = (r, g) => { const w = PP.who[r[1]]; return `${esc(r[2] ? g.hn : g.an)} ${r[2] ? 'vs' : 'at'} ${esc(r[2] ? g.an : g.hn)}, ${esc(when(g))}${w[2] ? `. <b class="hurt">${esc(w[2])}</b>` : ''}` };
  let H, total;
  if (st.ps === 'best' && !f) {
    total = BP.length; H = BP.slice(0, plmore).map(propCard).join('');
  } else {
    const S = st.ps === 'best' ? null : st.ps, L = R.filter(r => (!S || r[3] === S) && hit(r)).sort((a, b) => S ? b[4] - a[4] : a[1] - b[1] || have.indexOf(a[3]) - have.indexOf(b[3])); total = L.length;
    H = L.slice(0, plmore).map(r => { const g = G.get(r[0]), w = PP.who[r[1]], l = mainLine(r, g), F = fairChance(r, g, l), b = !!F.near, s = r[3], one = s === 'ftd', small = ['td', 'g', 'pt', 'as', 'tpm', 'stl', 'blk', 'ptd', 'sog'].includes(s), k = [r[0], r[1], s].join('|'), far = F.k && Math.abs(F.own - F.k.m) > .13;
      return `<div class="pp"><div><h3>${esc(w[0])}</h3><div class="sm dim">${place(r, g)}</div><p class="sm">${one ? `Scores first ${pc(F.q)} of the time.` : `We expect <b>${small ? r[4].toFixed(['td', 'g', 'stl', 'blk'].includes(s) ? 2 : 1) : Math.round(r[4])}</b> ${STAT[s][1]}. Season average ${r[5]}, last five ${r[6]}.`}</p></div>
<div class="two2"><div class="need1"><b>${orBetter(F.q, b)}</b><span>${esc(what(s, l, 0))}</span></div>${one ? '' : `<div class="need1"><b>${orBetter(1 - F.q, b)}</b><span>${esc(what(s, l, 1))}</span></div>`}</div>
<div class="ppx">${F.k ? `<p class="sm dim">Kalshi has it at ${pc(F.k.m)}, we say ${pc(F.own)}.${far ? ' That is a big gap, so check the news before betting it.' : ''}</p>` : ''}${one ? '' : `<details data-p="${esc(k)}"${openP.has(k) ? ' open' : ''}><summary>Other lines</summary>${openP.has(k) ? ladder(r, g) : '<div></div>'}</details>`}${acts({m: 'prop', pickSide: 1, row: r, pid: r[1], g, prop: {n: w[0], k: s}, side: 0, line: l, cents: null, odds: needs(F.q, b), q: F.q, win: F.q, lose: 1 - F.q, push: 0, ev: 0, book: 1, n: 9}).replace(/<button type="button" data-share.*?<\/button>/, '').replace('I took it', 'I took one')}</div></div>` }).join('');
  }
  out('pllist').innerHTML = H || `<p style="padding:16px 0">${st.ps === 'best' && !f ? (KAL ? 'No player bet looks underpriced for these games right now. Pick a stat to see the price each player needs.' : 'Kalshi prices have not loaded yet. Pick a stat to see the price each player needs.') : 'No players match. Try another name, day or sport.'}</p>`;
  $('pllist').querySelectorAll('details').forEach(d => d.ontoggle = () => { const k = d.dataset.p; if (d.open) { openP.add(k); const [gid, pid, s] = k.split('|'), r = PP.rows.find(r => r[0] === gid && r[1] === +pid && r[3] === s); d.lastElementChild.outerHTML = ladder(r, G.get(gid)) } else openP.delete(k) });
  $('plbtn').hidden = total <= plmore; const sr = R.find(r => r[3] === st.ps), t = sr && PP.test[G.get(sr[0]).sp]?.[st.ps], c = t?.cal?.find(c => Math.abs(c[1] - .75) < .05);
  $('plhow').textContent = st.ps === 'best' && !f ? 'These are the Kalshi player prices that look too low. The big number is the worst price still worth taking at any sportsbook, so compare it with FanDuel. One bet per player.' : 'The big numbers are the worst price still worth taking on each side. If your sportsbook pays that or better, it is a good bet by our estimate.';
  $('pltest').textContent = (t?.first ? 'The first touchdown odds were checked on two seasons of real play-by-play: players given about 19% scored first 19% of the time. ' : t ? `Tested on ${t.n.toLocaleString()} games from seasons the model never saw.${c ? ` When it said about ${Math.round(c[1] * 100)}%, it happened ${Math.round(c[2] * 100)}% of the time.` : ''} It missed by ${t.miss.toFixed(1)} on average, and a plain average missed by ${t.avg.toFixed(1)}. ` : 'Every player model was trained on past seasons and tested on games it never saw. ') + `Updated ${ago(PP.made)}.`;
  const D5 = (PP.log || []).filter(l => l[7] != null && Math.abs(l[5] - l[6]) >= .05), won = D5.filter(l => (l[5] > l[6]) === (l[7] === 1)).length, cost = D5.reduce((s, l) => s + (l[5] > l[6] ? l[6] : 1 - l[6]), 0) / (D5.length || 1);
  $('pllog').textContent = D5.length ? `Real record against Kalshi: when we differed by 5 points or more, our side won ${won} of ${D5.length}. It needed ${pc(cost)} to break even before fees.` : 'Real record against Kalshi: nothing graded yet. Each one is logged before the game and graded after it, so we will find out if these beat Kalshi.';
}
// ---- Alerts: while the page is open, say so when a live price turns good ----
let known = null;
function alerts() {
  const b = $('bell'); b.setAttribute('aria-pressed', !!st.al); b.lastElementChild.textContent = st.al ? 'Alerts on' : 'Alerts'; b.setAttribute('aria-label', 'Alerts when a price turns good'); if (!st.al || !D || !checked) { known = null; return }
  const G = new Map(live().map(g => [g.id, g])), L = [...liveBets.filter(b => b.ev > .005 && !lag(b) && !offLine(b)).map(b => ['L' + bare(b), `${label(D, b)}, ${sg(b.odds)} at DraftKings`, match(b.g), '#ten']), ...kal.filter(b => b.ev > .01 && !lag(b) && !oldKal(b)).map(b => ['K' + bare(b), `${label(D, b)}, ${cents(b.cents)} at Kalshi`, match(b.g), '#ten']), ...(PP?.rows ? bestProps(G).filter(x => x.ev > .06).map(x => ['P' + x.r[0] + x.r[1] + x.r[3] + x.line + x.side, `${PP.who[x.r[1]][0]}, ${what(x.r[3], x.line, x.side).toLowerCase()}, ${cents(x.c)} at Kalshi`, match(x.g), '#players']) : [])];
  // prices that only just loaded are not news
  const now_ = new Set(L.map(x => x[0])), fresh = known ? L.filter(x => !known.has(x[0]) && (x[0][0] === 'L' || known.has('kalshi'))) : []; if (KAL) now_.add('kalshi'); known = known ? new Set([...known, ...now_]) : now_; if (!fresh.length) return;
  $('toast').hidden = false; $('toastb').innerHTML = `<b>${fresh.length === 1 ? 'A price just turned good' : fresh.length + ' prices just turned good'}</b>${fresh.slice(0, 3).map(x => `<a href="${x[3]}">${esc(x[1])}<span class="sm">${esc(x[2])}</span></a>`).join('')}`;
  try { if (window.Notification?.permission === 'granted') new Notification('Edge board', {body: fresh.slice(0, 3).map(x => x[1]).join('\n'), tag: 'edge'}) } catch (e) {}
}
const oursText = b => { const q = ours(b); return q == null ? '' : `Our projection gives it ${pc(q)}.` };
const market = g => { const v = g.ml.filter(Boolean).map(o => { const i = o.map(x => 1 / dec(x)); return i[0] / i.reduce((a, b) => a + b, 0) }).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : null };
function projections(games) {
  const box = $('proj'), has = MD && Object.keys(MD.test || {}).length; box.hidden = !has; tabs(); if (!has) return;
  const L = games.map(g => { const p = proj(g), q = market(g); return p && q != null ? {g, p, q, gap: p.w - q} : null }).filter(Boolean).sort((a, b) => a.g.k < b.g.k ? -1 : a.g.k > b.g.k ? 1 : 0);
  out('plist2').innerHTML = L.slice(0, pmore).map(({g, p, q, gap}) => { const up = gap > 0, t = up ? g.an : g.hn, a = up ? p.w : 1 - p.w - (p.d || 0), m = up ? q : p.d != null ? null : 1 - q;
    return `<div class="bet"><div><h3>${esc(g.an)} ${p.a}, ${esc(g.hn)} ${p.h}</h3><div class="sm dim">${esc(g.sp)}. ${esc(when(g))}${p.n ? ', neutral field' : ''}</div></div><div><div class="track"><i style="width:${a * 100}%"></i></div><div class="sm">${esc(t)} win ${pc(a)}.${m != null ? ` Sportsbooks say ${pc(m)}.` : ''}${p.d != null ? ` Draw ${pc(p.d)}.` : ''}</div>${(w => w.length ? `<div class="sm dim" style="margin-top:4px">${esc(w.join(' '))}</div>` : '')(who(g))}</div><div class="ev"><b class="gap">${Math.round(Math.abs(gap) * 100)}%</b><div class="sm dim">apart</div></div><span></span></div>` }).join('') || '<p style="padding:16px 0">No projections for these games. A sport is left out while our numbers sit too far from the sportsbooks. College football is out during bowl season, because so many players skip those games.</p>';
  $('pbtn').hidden = L.length <= pmore;
  const lg = (MD.log || []).filter(l => solid[l.sp]), n = (f, v) => lg.filter(l => l[f] === v).length, w = n('r', 1), l = n('r', -1), cw = n('c', 1), cl = n('c', -1);
  if (D) D.games.forEach(proj);
  $('ptest').textContent = 'Trained on past seasons and tested on games it never saw. ' + Object.entries(MD.test).filter(([s]) => solid[s]).map(([s, t]) => t.ll ? `${s}: as accurate as the closing odds or nearly so over ${t.n} matches (error score ${t.ll.toFixed(3)} against ${t.bookll.toFixed(3)})` : `${s}: picked ${pc(t.win).replace(/\.0%/, '%')} of winners in ${t.n.toLocaleString()} games${t.ours ? `, missing the margin by ${t.ours.toFixed(1)} on average against ${t.book.toFixed(1)} for the closing line, and went ${t.ats[0]}-${t.ats[1]} when it disagreed by 2 points or more` : ''}`).join('. ') + '. That is close to the sportsbooks, but not a proven edge over them.';
  $('plog').textContent = w + l ? `Real record so far: ${w}-${l} on winners${cw + cl ? `, ${cw}-${cl} against the spread` : ''}. About 52.4% against the spread is break-even at -110.` : 'Real record: nothing graded yet. Each projection is logged before the game and graded after it.';
}
function rowHTML(b) {
  const p = popular(b), pop = st.tab === 'pop' && b.m !== 'prop';
  return `<div class="bet"><div><h3>${esc(label(D, b))}</h3><div class="sm dim">${esc(b.g.sp)}. ${esc(match(b.g))}, ${esc(when(b.g))}</div>${note(b)}</div>
<div><div class="track ${pop ? 'm' : ''}"><i style="width:${pop ? p.score : b.q * 100}%"></i></div><div class="sm">${pop ? esc(p.text) + '. ' : ''}Wins ${pc(b.q)}. ${b.kal ? `<b>${cents(b.cents)}</b> at Kalshi, like ${sg(Math.round(b.odds))} after the fee.` : `<b>${sg(b.odds)}</b> at ${esc(D.books[b.book])} pays ${pays(b.odds)}.`}${!pop && p.text ? ` <span class="dim">${esc(p.text)}.</span>` : ''}${oursText(b) ? ` <span class="dim">${oursText(b)}</span>` : ''}${b.n < 5 ? ` <span class="dim">Only ${b.n} books compared.</span>` : ''}${care(b) ? ` <b>${esc(care(b))}</b>` : ''}</div></div>
<div class="ev">${evHTML(b.ev)}<div class="sm dim">per $100</div></div>${b.kal ? '<span></span>' : `${addBtn(b)}${st.slip.includes(id(b)) ? '✓' : '+'}</button>`}</div>`;
}
function list() {
  const all = st.type === 'all', kinds = all ? Object.keys(TYPE) : [st.type];
  out('list').innerHTML = kinds.map(k => { const R = rank(shown.filter(b => b.m === k)).slice(0, all ? 5 : 15); return R.length ? (all ? `<h3 class="grp">${TYPE[k]}</h3>` : '') + R.map(rowHTML).join('') : '' }).join('')
    || `<p style="padding:20px 0">${st.tab === 'pop' ? 'No expert picks or public betting data for these games yet. Try another day or sport.' : 'No bets match. Try another day, sport or bet type.'}</p>`;
}
let lit = '';
function hero() {
  const L = lock(shown.filter(b => !moved(b.g, b.m)), D), b = L || rankEV(shown.filter(b => !offLine(b)))[0];
  $('lk').textContent = st.day === 'all' ? 'Best lock on the board' : 'Lock of the day' + (dname(st.day) === 'Today' ? '' : ', ' + dname(st.day));
  if (!b) { out('balls').innerHTML = $('ballcap').textContent = ''; $('pick').textContent = D.games.length ? 'No games left' : 'Waiting for odds'; out('lockbody').innerHTML = D.games.length ? '<p>New games arrive with the next refresh.</p>' : '<p>The first odds have not loaded yet. This page fills in by itself after the first refresh runs.</p>'; return }
  $('pick').textContent = L ? label(D, b) + (b.m === 'total' ? ' ' + (UNIT[b.g.sp] || 'points') : '') : 'No lock today'; const log = D.history.find(h => h.r === 'Pending' && h.d === st.day && (!L || h.p.indexOf(label(D, b)) !== 0));
  if (st.day !== dkey({k: Date.now()}) && !L) $('pick').textContent = 'No lock here';
  const why = [], g = b.g, c = b.m === 'total' ? g.ou : g.ats;
  if (L) {
    const other = g[b.m].filter((o, i) => o && i !== b.book).map(o => b.m === 'ml' ? o[b.side] : b.m === 'spread' ? (b.side ? -o[0] : o[0]) : o[0]).sort((x, y) => x - y), mid = other[Math.floor((other.length - 1) / 2)];
    if (b.m === 'ml') why.push(`The other ${other.length} books typically offer ${sg(mid)}.`);
    else why.push(mid === b.line ? `The other ${other.length} books mostly have the same line at a worse price.` : `The other ${other.length} books are mostly at ${b.m === 'spread' ? sg(mid) : mid}, so this one stands out. That gap may close fast.`);
    why.push(`Stop taking it if the price gets worse than ${sg(b.even)}.`);
  } else why.push(b.ev > 0 ? 'Its edge is too small, or too few books price it.' : 'Skipping is the right play when every price is against you.');
  const p = popular(b); if (p.text) why.push(`On this side: ${p.text}.`); if (oursText(b)) why.push(oursText(b));
  if (log) why.push(`Earlier today the lock was ${log.p}, ${log.o}. It still counts in the record.`);
  if (g.wx) why.push('Weather: ' + g.wx + '.');
  out('lockbody').innerHTML = (L ? `<div class="buy"><span class="price">${sg(b.odds)} <small>at ${esc(D.books[b.book])}</small></span>${addBtn(b)}<span style="padding:0 18px">${st.slip.includes(id(b)) ? 'In your slip' : 'Add to slip'}</span></button></div>` : `<p>Nothing here clears the bar. The closest is ${esc(full(b))}, ${sg(b.odds)} at ${esc(D.books[b.book])}.</p>`)
    + note(b) + (L ? acts(b) : '') + `<p style="margin-top:14px">${esc(g.sp)}. ${esc(match(g))}, ${esc(when(g))}</p><div class="facts"><div><b>${Math.round(b.q * 100)}%</b><span class="dim sm">win chance</span></div><div><b>${b.ev > 0 ? '+' : ''}${cash(b.ev * 100)}</b><span class="dim sm">value per $100</span></div><div><b>${pays(b.odds)}</b><span class="dim sm">profit on $${st.stake}</span></div></div><ul id="why">${why.map(w => `<li>${esc(w)}</li>`).join('')}</ul>`;
  const n = Math.round(b.win * 100), t = `Out of 100 bets like this, about ${n} win and ${100 - n} ${b.push > .005 ? 'lose or tie' : 'lose'}.`;
  out('balls').innerHTML = Array.from({length: 100}, (_, i) => `<svg class="${i < n ? 'on' : ''}" style="--i:${i}"><use href="#${ICON[g.sp] || 'any'}"/></svg>`).join('');
  $('balls').className = lit === t ? '' : 'boot'; lit = t;
  $('balls').setAttribute('aria-label', t); $('ballcap').textContent = t;
}
// Bets of the day: value up to 45 points (halved for props, whose pricing is rougher), backing up to 35, win chance up to 20
const span = (x, lo, hi) => Math.max(0, Math.min(1, (x - lo) / (hi - lo)));
function score(b) {
  const p = popular(b), X = experts(), v = (X ? 45 : 65) * span(b.m === 'prop' ? b.ev / 2 : b.ev, -.02, .04), w = (X ? 20 : 35) * span(b.q, .35, .7), k = X ? 35 * (p.score ?? 50) / 100 : 0;
  return {b, p, v, w, k, all: v + w + k - (b.n < 4 ? 10 : 0)};
}
function pickTen(L) {
  const R = L.filter(b => b.odds <= 400).map(score).sort((x, y) => y.all - x.all), out = [], per = new Map(), used = new Set(); let np = 0;
  for (const plus of [true, false]) for (const r of R) {
    const g = r.b.g, prop = r.b.m === 'prop', pk = g.sp + g.k + match(g) + prop, key = prop ? r.b.prop.n : (r.b.m === 'total' ? 'total ' : 'side ') + g.sp + g.k + match(g);
    if (out.length >= 10 || r.b.ev > 0 !== plus || used.has(key) || (per.get(pk) || 0) >= 2 || prop && np >= 5) continue;
    if (prop) np++;
    used.add(key); per.set(pk, (per.get(pk) || 0) + 1); out.push(r);
  }
  return out;
}
function ten(games) {
  chips('who', [['all', 'All'], ['fan', 'FanDuel'], ['kalshi', 'Kalshi'], ['live', 'Live now']], st.who, v => { st.who = v; kmore = 20 }, () => ten(games));
  const X = experts(), c = (n, t) => `<span style="--k:var(--${n})">${t}</span>`; out('key').innerHTML = X ? c('green', 'Value, up to 45') + c('gold', 'Experts and public, up to 35') + c('ink', 'Win chance, up to 20') : c('green', 'Value, up to 65') + c('ink', 'Win chance, up to 35');
  const mine = st.who === 'fan', LV = st.who === 'live', KL = st.who === 'kalshi', A = (LV ? liveBets : KL ? kal.concat(propPicks(games)) : mine ? fan : shown.concat(props, propPicks(games))).filter(b => games.includes(b.g)), risky = b => offLine(b) || hurt(b) || lag(b) || !b.live && !b.kal && b.m !== 'prop' && moved(b.g, b.m) && !(mine && b.ev <= 0), L = A.filter(b => !risky(b)), T = tenNow = pickTen(L), who = a => [...new Set(a)].join(', '), good = T.filter(r => r.b.ev > 0).length;
  $('tenhead').textContent = (KL ? 'Kalshi ' + (T.length === 10 ? 'top 10' : 'top bets') : LV ? 'Live ' + (T.length === 10 ? 'top 10' : 'top bets') : mine ? 'FanDuel ' + (T.length === 10 ? 'top 10' : 'top bets') : T.length === 10 ? 'Top 10 bets' : 'Top bets') + (st.day === 'all' ? ' on the board' : dname(st.day) === 'Today' ? ' of the day' : ' for ' + dname(st.day));
  if (!document.activeElement?.dataset?.ask) out('tenlist').innerHTML = T.map((r, i) => {
    const b = r.b, p = r.p, x = [];
    if (b.kp) x.push(`Our numbers say ${pc(b.kp.own)} and Kalshi says ${pc(b.kp.m)}, so this uses the middle. Props count half their value, because ours have no track record yet.`);
    else if (p.text) x.push((b.m === 'prop' && !p.yes.length ? 'Experts are on the other side' : 'Backed by ' + p.text) + (p.yes.length || p.no.length ? ` (${[p.yes.length ? 'for: ' + who(p.yes) : '', p.no.length ? 'against: ' + who(p.no) : ''].filter(Boolean).join('; ')})` : '') + '.' + (p.off ? ' Some picks were on a different line.' : ''));
    else if (X) x.push('No published expert picks found, so it gets half marks for backing.');
    if (oursText(b)) x.push(oursText(b));
    if (care(b)) x.push(care(b));
    if (mine) { const o = every.concat(props).find(q => bare(q) === bare(b)); if (o && o.book !== b.book && o.ev > b.ev + .005 && !offLine(o)) x.push(`${D.books[o.book]} has a better price: ${o.m === 'ml' ? '' : (o.m === 'spread' ? sg(o.line) : o.line) + ' at '}${sg(o.odds)}.`) }
    return `${i === good ? `<li class="turn">${good ? 'The price is against you on the rest. They fill out the ten on ' + (X ? 'win chance and backing.' : 'win chance.') : 'No price is in your favor right now. These are ranked mostly on win chance.'}</li>` : ''}<li class="pick"><span class="rk">${i + 1}</span><div><h3>${esc(b.kp ? `${b.prop.n}, ${what(b.prop.k, b.line, b.side).toLowerCase()}` : b.m === 'total' ? label(D, b) + ' ' + (UNIT[b.g.sp] || 'points') : label(D, b))}</h3><p class="sm dim">${esc(match(b.g))}, ${esc(when(b.g))}</p></div><div class="px">${b.kal || b.kp ? cents(b.cents) : sg(b.odds)}<span>${b.kal || b.kp ? 'Kalshi' : esc(D.books[b.book])}</span></div>
<div class="more"><div class="act"><b>Score ${Math.round(r.all)}</b><div class="mix" role="img" aria-label="Value ${Math.round(r.v)} of ${X ? 45 : 65},${X ? ` backing ${Math.round(r.k)} of 35,` : ''} win chance ${Math.round(r.w)} of ${X ? 20 : 35}"><i style="width:${r.v}%"></i>${X ? `<i class="bk1" style="width:${r.k}%"></i>` : ''}<i class="wc" style="width:${r.w}%"></i></div>${b.live || b.kal || b.kp ? '' : `${addBtn(b)}${st.slip.includes(id(b)) ? '✓' : '+'}</button>`}</div>${note(b)}<p class="sm" style="margin-top:5px">Wins ${pc(b.q)}, value ${b.ev > 0 ? '+' : ''}${cash(b.ev * 100)} per $100.${b.kal || b.kp ? ` Like ${sg(Math.round(b.odds))} after Kalshi’s fee.` : ''}${mine ? guessText(b) : ''} <span class="dim">${esc(x.join(' '))}</span></p>${(mine || KL) && b.m !== 'prop' ? askBox(b) : ''}${acts(b)}</div></li>`;
  }).join('') || `<li style="padding:20px 0">${KL ? (KAL ? 'No Kalshi prices for these games right now. Try another day or sport.' : checked ? 'Kalshi prices did not load. The page tries again every 2 minutes.' : 'Loading Kalshi prices.') : LV ? 'No live prices for these games yet. They cover NBA, NFL, NHL and college football games in the next day and a half.' : 'No games left for this day.'}</li>`;
  $('tenshare').hidden = !T.length; kalList(games, T); fanProps(games);
  const cut = rankEV(A.filter(b => risky(b) && b.ev > 0)).slice(0, 3);
  $('tenlead').textContent = (KL ? `Kalshi prices are in cents and pay $1 if you win. Its trading fee is already counted.${KAL ? ` Prices are from ${kalFrom()} and reload about every 10 to 15 minutes.` : ''} Games in the next day and a half are checked against live Polymarket chances, later ones against the sportsbooks. Type the price in your Kalshi app under any pick for a yes or no.` : LV ? `DraftKings' current prices, each checked against what Polymarket traders are paying for the same line. ${asked ? 'Updated ' + new Date(asked).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'}) + ', and again every 2 minutes.' : 'Loading live prices.'} ESPN supplies the DraftKings price and it can run behind, so check your app.` : mine ? 'Only bets and prices at FanDuel, each compared with the other sportsbooks. For games in the next day and a half, the price to beat and the estimate of where FanDuel is now update every 2 minutes. Type the price in your FanDuel app under any pick for a yes or no.' : 'Every spread, moneyline, total and player prop scored together out of 100. Game bets use whichever sportsbook pays best. Player props use Kalshi, where our free prop prices come from.') + (LV || mine ? ' At most two come from any one game.' : ' Each game can have up to two game bets and two player props.');
  const m = A.filter(b => !['ml', 'prop'].includes(b.m) && !T.some(r => r.b === b)).map(b => [b, popular(b)]).filter(x => x[1].n >= 4 && x[1].yes.length + 0 > x[1].no.length).sort((x, y) => y[1].yes.length - y[1].no.length - x[1].yes.length + x[1].no.length)[0];
  $('tencut').innerHTML = cut.length ? '<b>Too risky to rank:</b> ' + cut.map(b => esc(`${full(b)}, ${b.kal ? cents(b.cents) + ' at Kalshi' : sg(b.odds) + ' at ' + D.books[b.book]}. ${care(b)}`)).join('<br>') : '';
  $('tenmiss').textContent = m && m[0].ev < 0 ? `Left out: ${full(m[0])}. ${m[1].text.split(',')[0]} like it, but the ${KL ? 'Kalshi' : LV ? 'DraftKings' : mine ? 'FanDuel' : 'best'} price loses about ${cash(-m[0].ev * 100)} per $100.` : '';
}
let tenNow = [];
const rankEV = L => [...L].sort((a, b) => b.ev - a.ev);
function hands() {
  out('hands').innerHTML = D.hot.map(h => {
    let luck = '';
    if (h.w != null) { const n = h.w + h.l; let c = 1, t = 0; for (let i = 0; i <= n; i++) { if (i >= h.w) t += c; c = c * (n - i) / (i + 1) } t /= 2 ** n; luck = ` Flipping coins would do this well about 1 time in ${Math.round(1 / t)}.` }
    const P = h.picks.map(p => every.find(b => b.g.sp === p.sp && b.m === p.m && [b.g.a, b.g.h].includes(p.t) && b.side === (p.s ?? (b.g.h === p.t ? 1 : 0)))).filter(Boolean).sort((a, b) => a.g.k < b.g.k ? -1 : 1);
    const T = (h.text || []).filter(() => !h.until || new Date(h.until) > Date.now());
    const li = P.slice(0, 5).map(b => `<li><span><b>${esc(b.m === 'ml' ? label(D, b) : label(D, b))}</b><br><span class="sm">${b.m === 'total' ? esc(match(b.g)) + ', ' : ''}${esc(when(b.g))}</span></span><span><b>${sg(b.odds)}</b> ${esc(D.books[b.book])}<br><span class="sm">value ${b.ev > 0 ? '+' : ''}${cash(b.ev * 100)}</span></span></li>`).concat(T.map(t => `<li><span><b>${esc(t)}</b><br><span class="sm">Tonight, player bet</span></span></li>`)).join('');
    return `<article class="hand"><h3>${esc(h.n)}</h3><div class="sm"><a href="${/^https:\/\//.test(h.u) ? esc(h.u) : '#'}">${esc(h.o)}</a>, ${esc(h.sp)}</div><p class="run">${esc(h.run)}</p><p class="sm">${esc(h.more)}${luck}</p><ul>${li || '<li>These games have started. New picks come with the next refresh.</li>'}</ul>${P.length > 5 ? `<p class="sm" style="padding-top:8px">Plus ${P.length - 5} more picks this week.</p>` : ''}</article>`;
  }).join('');
}
function propList(games) {
  const L = props.filter(b => games.includes(b.g)), Y = (D.yes || []).map(p => ({p, g: D.games.find(g => g.sp === p.sp && g.k === p.g[0] && g.an === p.g[1])})).filter(x => games.includes(x.g));
  const kinds = [...new Set(L.map(b => b.prop.k)), ...(Y.length ? ['first basket'] : [])], cap = s => s[0].toUpperCase() + s.slice(1);
  if (st.pk !== 'all' && !kinds.includes(st.pk)) st.pk = 'all';
  chips('pkinds', kinds.length ? [['all', 'Best of all'], ...kinds.map(k => [k, cap(k)])] : [], st.pk, v => { st.pk = v }, () => propList(games));
  const q = D.stamps.Props; $('pstamp').textContent = q ? `Prop odds from ${q[0]}, ${ago(q[1])}.` : '';
  if (!kinds.length) { out('plist').innerHTML = '<p style="padding:20px 0">No props loaded for these games. Try another day or sport.</p>'; return }
  const rows = st.pk === 'first basket' ? '' : rankEV(L.filter(b => st.pk === 'all' || b.prop.k === st.pk)).slice(0, st.pk === 'all' ? 12 : 14).map(rowHTML).join('');
  const yes = Y.map(({p, g}) => { const at = p.o.map((o, i) => [o, i]).filter(x => x[0]).sort((a, b) => b[0] - a[0]), rest = amer(1 / mean(at.slice(1).map(x => 1 / dec(x[0])))); return {p, g, o: at[0][0], i: at[0][1], rest, gain: dec(at[0][0]) / dec(rest) - 1} }).sort((a, b) => b.gain - a.gain);
  const yhtml = !yes.length || !['all', 'first basket'].includes(st.pk) ? '' : `<h3 class="grp">Scores the first basket</h3><p class="sm dim" style="margin-bottom:8px">Long shots, ranked by how far the best price beats the other books. Sportsbooks only post the yes side here, so a true value can’t be worked out.</p>` + yes.slice(0, st.pk === 'all' ? 4 : 12).map(y => `<div class="bet yes"><div><h3>${esc(y.p.n)}</h3><div class="sm dim">${esc(match(y.g))}, ${esc(when(y.g))}</div></div><div class="sm"><b>${sg(y.o)}</b> at ${esc(D.books[y.i])} pays ${pays(y.o)}. Other books average ${sg(y.rest)}.</div><div class="ev">${y.gain > 0 ? '+' : ''}${(y.gain * 100).toFixed(0)}%<div class="sm dim">better payout</div></div></div>`).join('');
  out('plist').innerHTML = rows + yhtml;
}
// Every sportsbook's price for one game, the price each side needs, and what we know about it
function detail(g) {
  const three = g.ml.some(o => o && o.length > 2), nm = s => esc(s === 2 ? 'Draw' : team(g.sp, s ? g.hn : g.an).n), B = every.filter(b => b.g === g), P = proj(g), best = goodFor(B)[0], kb = !best && kalGood(g), x = [];
  const T = has(g).map(m => {
    const S = m === 'ml' && three ? [0, 2, 1] : [0, 1];
    const V = S.map(s => g[m].map(o => { const b = o && price(D, g, m, s, m === 'ml' ? 0 : m === 'spread' ? (s ? -o[0] : o[0]) : o[0], m === 'ml' ? o[s] : o[1 + s], {ex: 0, mo: 0}); return b ? b.ev : null })), top = V.map(p => Math.max(...p.filter(x => x != null)));
    return `<div><h3>${ONE[m]}</h3><table class="bk"><thead><tr><th scope="col">Sportsbook</th>${S.map(s => `<th scope="col">${m === 'total' ? (s ? 'Under' : 'Over') : nm(s)}</th>`).join('')}</tr></thead><tbody>${D.books.map((n, i) => { const o = g[m][i]; return o ? `<tr><th scope="row">${esc(n)}</th>${S.map((s, j) => { const t = m === 'ml' ? sg(o[s]) : (m === 'spread' ? sg(s ? -o[0] : o[0]) : o[0]) + ' (' + sg(o[1 + s]) + ')'; return `<td>${V[j][i] != null && V[j][i] > top[j] - 1e-9 ? `<b>${t}</b>` : t}</td>` }).join('')}</tr>` : '' }).join('')}</tbody></table></div>`;
  }).join('');
  const lv = liveBets.find(b => b.g === g && b.m === 'ml' && !b.side), q = lv ? lv.q : market(g), fav = q != null && (three ? q >= .5 : true) ? (q >= .5 ? 0 : 1) : null, n = g.ats[0] + g.ats[1], ex = g.ats[1] > g.ats[0] ? 1 : 0;
  const facts = [P && [[P.a, P.h].map(v => P.a + P.h > 20 ? Math.round(v) : v).join('-'), 'our score'], fav != null && [Math.round((fav ? 1 - q : q) * 100) + '%', `${nm(fav)} win, by ${lv ? 'live traders' : 'the books'}`], n && [`${g.ats[ex]} of ${n}`, `experts on ${nm(ex)}`]].filter(Boolean);
  const s = splitFor(g, 'spread');
  if (g.win[0] + g.win[1]) x.push(`Experts on who wins: ${g.win[0]} ${g.an}, ${g.win[1]} ${g.hn}.`);
  if (s && s.b != null) x.push(`Public spread bets: ${s.s ? 100 - s.b : s.b}% ${g.an}, ${s.s ? s.b : 100 - s.b}% ${g.hn}.`);
  if (g.move) x.push(`Line movement: ${g.move}.`); x.push(...who(g), ...trades(g));
  const d = now.get(g); if (d) x.unshift(`DraftKings now: ${[d.spread && g.an + ' ' + sg(d.spread[0]) + ' (' + sg(d.spread[1]) + ')', d.ml && 'to win ' + sg(d.ml[0]) + ' / ' + sg(d.ml[1]), d.total && 'total ' + d.total[0]].filter(Boolean).join(', ')}.${lv && trend.has(g) ? ` ${g.an} ${trend.get(g) > 0 ? 'up' : 'down'} ${pc(Math.abs(trend.get(g)))} since the last check.` : ''}`);
  const st_ = D.stamps[g.st || g.sp]; if (st_) x.push(`Odds from ${st_[0]}, ${ago(st_[1])}.`);
  const pr = PP?.rows ? bestProps(new Map([[g.id, g]])).slice(0, 3) : [];
  return `<div class="det"><div><h2>${esc(match(g))}</h2><p class="dim">${esc(g.sp)}. ${esc(when(g))}.${g.wx ? ' ' + esc(g.wx) + '.' : ''}</p></div>
<div class="pickbox${best || kb ? '' : ' no'}">${best ? `<b>${esc(cap(short(best)))} at ${sg(best.odds)}</b>${esc(D.books[best.book])}. Good if better than ${sg(need(best))}. Wins about ${Math.round(best.q * 100)}%, worth +${cash(best.ev * 100)} per $100.` : kb ? `<b>${esc(cap(short(kb)))} at ${cents(kb.cents)}</b>Kalshi. Good at ${kmax(kb)}¢ or lower. Wins about ${Math.round(kb.q * 100)}%.` : `<b>No good price yet</b>Every price here is a little worse than it should be. The table below shows what each bet needs.`}${best || kb ? acts(best || kb) : ''}</div>
${facts.length ? `<div class="three">${facts.map(f => `<div><b>${esc(f[0])}</b>${f[1]}</div>`).join('')}</div>` : ''}
<div><h3>Price to beat</h3><table class="bk"><thead><tr><th scope="col">Bet</th><th scope="col">Best price</th><th scope="col">Good if better than</th></tr></thead><tbody>${['spread', 'ml', 'total'].flatMap(m => (three && m === 'ml' ? [0, 2, 1] : [0, 1]).map(s => B.find(b => b.m === m && b.side === s))).filter(Boolean).map(b => `<tr><th scope="row" style="white-space:normal">${esc(cap(short(b, true)))}</th><td>${sg(b.odds)}</td><td>${sg(need(b))}</td></tr><tr class="dr"><td colspan="3">${dots(g, b.m, b.side)}</td></tr>`).join('')}</tbody></table><p class="sm dim" style="margin-top:8px">Each dot is a sportsbook, and further right pays more. Past the line is a good price. The ringed dot is FanDuel. Tap a row to see them all.</p></div>
${pr.length ? `<div><h3>Player props to look for</h3>${pr.map(propCard).join('')}</div>` : ''}${T}<p class="sm dim">Green is the best price for that bet.</p>${x.length ? `<div class="facts2">${x.map(t => `<p class="sm">${esc(t)}</p>`).join('')}</div>` : ''}</div>`;
}
const cap = s => s[0].toUpperCase() + s.slice(1), UNIT = {NHL: 'goals', 'Premier League': 'goals'};
const short = (b, bare_) => { const n = team(b.g.sp, b.side ? b.g.hn : b.g.an).n; return b.m === 'total' ? `${b.side ? 'under' : 'over'} ${b.line}${bare_ ? '' : ' ' + (UNIT[b.g.sp] || 'points')}` : b.side === 2 ? 'a draw' : b.m === 'ml' ? n + ' to win' : n + ' ' + (b.line ? sg(b.line) : 'pick') };
// Good now: priced in your favor, in line with the other books, and not overtaken by live prices
const isGood = b => b.ev > 0 && !offLine(b) && !moved(b.g, b.m) && !beat2(b)?.bad, goodFor = B => rankEV(B.filter(isGood));
const kalGood = g => rankEV(kal.filter(b => b.g === g && b.ev > 0 && !lag(b) && !oldKal(b)))[0];
const ago = t => { const h = (Date.now() - new Date(t)) / 36e5; return h < 1 ? 'under an hour ago' : h < 36 ? Math.round(h) + (Math.round(h) === 1 ? ' hour ago' : ' hours ago') : Math.round(h / 24) + ' days ago' };
let gmore = 12, sel = null; const wide = matchMedia('(min-width:1180px)');
const dlong = k => { const t = Date.now(), d = new Date(k + 'T12:00'); return k === dkey({k: t}) ? 'Today, ' + d.toLocaleDateString([], {month: 'short', day: 'numeric'}) : k === dkey({k: t + 864e5}) ? 'Tomorrow, ' + d.toLocaleDateString([], {month: 'short', day: 'numeric'}) : d.toLocaleDateString([], {weekday: 'long', month: 'short', day: 'numeric'}) };
const chip = t => `<span class="ab" style="background:${t.c}" aria-hidden="true">${esc(t.ab)}</span>`;
// Keep the game you are looking at in the same spot when something above it changes
const holdAt = () => { const e = cur === 'games' && scrollY > 60 && [...document.querySelectorAll('.game')].find(e => e.getBoundingClientRect().bottom > 130); return e ? [e.dataset.g, e.getBoundingClientRect().top] : null };
const hold = at => { const e = at && document.querySelector(`.game[data-g="${CSS.escape(at[0])}"]`), d = e ? e.getBoundingClientRect().top - at[1] : 0; if (Math.abs(d) > 1) scrollBy({top: d, behavior: 'instant'}) };
function board() { const at = holdAt(); sheet(); list_(); hold(at) }
function list_() {
  const P = scores.filter(s => st.sport === 'all' || s.g.sp === st.sport || st.sport === 'saved' && st.saved.includes(s.g.id));
  out('scores').innerHTML = P.length ? '<h2 style="font-size:23px">Playing now</h2><div class="row">' + P.map(s => `<div class="sbox">${[[s.g.an, s.a], [s.g.hn, s.h]].map(([n, v]) => { const t = team(s.g.sp, n); return `<div>${chip(t)}<span>${esc(t.n)}</span><b>${esc(v)}</b></div>` }).join('')}<span class="t">${esc(s.t)}</span></div>`).join('') + '</div>' : '';
  const f = find.trim().toLowerCase(), G = live().filter(g => mineOf(g) && (!f || (g.an + ' ' + g.hn + ' ' + g.a + ' ' + g.h + ' ' + team(g.sp, g.an).ab + ' ' + team(g.sp, g.hn).ab).toLowerCase().includes(f))).sort((a, b) => a.k < b.k ? -1 : a.k > b.k ? 1 : a.sp < b.sp ? -1 : 1);
  const old = [...new Set(G.map(g => D.stamps[g.st || g.sp]?.[1]).filter(Boolean))].sort()[0]; $('live').textContent = old ? `Prices loaded ${ago(old)}. Green is a good price.` : '';
  const by = new Map(); for (const b of every) { const L = by.get(b.g); L ? L.push(b) : by.set(b.g, [b]) }
  const L = G.slice(0, gmore); if (wide.matches && !L.includes(sel)) sel = L.find(g => goodFor(by.get(g) || []).length) || L[0] || null;
  let day = ''; out('board').innerHTML = L.map(g => {
    const B = by.get(g) || [], good = goodFor(B), k = dkey(g), three = g.ml.some(o => o && o.length > 2), sv = st.saved.includes(g.id), open = !wide.matches && opened.has(g.id), on = wide.matches && sel === g;
    const cell = (m, s) => { const b = B.find(b => b.m === m && b.side === s); if (!b) return '<div class="none">–</div>'; const a = m === 'ml' ? sg(b.odds) : m === 'total' ? (s ? 'U ' : 'O ') + b.line : b.line === 0 ? 'PK' : sg(b.line);
      return `${addBtn(b, 'cell' + (good.includes(b) ? ' good' : '')).replace('aria-label="', `title="${esc(D.books[b.book])}" aria-label="`).replace(/">$/, `, ${sg(b.odds)} at ${esc(D.books[b.book])}${good.includes(b) ? ', good price' : ''}">`)}<b>${a}</b>${m === 'ml' ? '' : `<span>${sg(b.odds)}</span>`}</button>` };
    const kb = !good.length && kalGood(g), mv = ['spread', 'ml', 'total'].some(m => moved(g, m)), h = k === day ? '' : `<h2 class="day">${dlong(day = k)}</h2>`;
    return `${h}<article class="game${on ? ' sel' : ''}" data-g="${esc(g.id)}"><div class="gg"><div class="gt"><button type="button" class="star" data-star="${esc(g.id)}" aria-pressed="${sv}" aria-label="Save ${esc(match(g))}"><svg aria-hidden="true"><use href="#star"/></svg></button><span>${new Date(g.k).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})}${st.sport === 'all' || st.sport === 'saved' ? `, ${esc(g.sp === 'College football' || g.sp === 'College basketball' ? 'College' : g.sp)}` : ''}</span></div><div class="c">Spread</div><div class="c">To win</div><div class="c">Total</div>
${(three ? [0, 1, 2] : [0, 1]).map(x => { const t = x < 2 && team(g.sp, x ? g.hn : g.an); return `<div class="tm">${t ? chip(t) + `<span${/\S{10}/.test(t.n) ? ' class="ln"' : ''}>${esc(t.n)}</span>` : '<span class="ab" style="background:#fff" aria-hidden="true"></span><span>Draw</span>'}</div>${['spread', 'ml', 'total'].map(m => x === 2 && m !== 'ml' ? '<div></div>' : cell(m, x)).join('')}` }).join('')}</div>
${good.length ? `<p class="gp"><b>Good price: ${esc(short(good[0]))}.</b> ${sg(good[0].odds)} at ${esc(D.books[good[0].book])}. Good if better than ${sg(need(good[0]))}.</p>` : kb ? `<p class="gp"><b>Good price: ${esc(short(kb))}.</b> ${cents(kb.cents)} at Kalshi. Good at ${kmax(kb)}¢ or lower.</p>` : `<p class="gp no">No good price yet.${mv ? ' DraftKings has moved since these prices loaded.' : ''}</p>`}
<button type="button" class="more1" data-open="${esc(g.id)}" ${wide.matches ? `aria-pressed="${on}"` : `aria-expanded="${open}"`}>${wide.matches ? on ? 'Showing every price' : 'See every price' : open ? 'Hide details' : 'Every sportsbook and details'}</button>${open ? detail(g) : ''}</article>`;
  }).join('') || `<p style="padding:20px 0">${st.sport === 'saved' && !f ? 'No saved games yet. Tap the star next to a game to keep it here.' : 'No games match. Try another team or sport.'}</p>`;
  $('gbtn').hidden = G.length <= gmore; out('sidebody').innerHTML = wide.matches && sel ? detail(sel) : '';
}
$('gbtn').onclick = () => { gmore += 20; board() };
wide.addEventListener('change', () => { if (D) board() });
document.addEventListener('click', e => { if (!D) return; const o = e.target.closest('[data-open]'), s = e.target.closest('[data-star]');
  if (o) { const i = o.dataset.open; if (wide.matches) { sel = D.games.find(g => g.id === i); $('sidebody').scrollTop = 0 } else opened.has(i) ? opened.delete(i) : opened.add(i); board(); document.querySelector(`[data-open="${CSS.escape(i)}"]`)?.focus({preventScroll: true}) }
  if (s) { const i = s.dataset.star; st.saved = st.saved.includes(i) ? st.saved.filter(x => x !== i) : [...st.saved, i].slice(-200); save(); draw(); board(); document.querySelector(`[data-star="${CSS.escape(i)}"]`)?.focus({preventScroll: true}) } });
const mineOf = g => st.sport === 'all' || (st.sport === 'saved' ? st.saved.includes(g.id) : g.sp === st.sport); // the games the chosen sport, or your stars, let through
// ---- Tabs: four main ones, each with its own pages ----
const TAB = {games: ['games', 1, 'Games'], ten: ['picks', 2, 'Top 10'], top: ['picks', 2, 'Lock'], picks: ['picks', 2, 'All bets'], proj: ['picks', 2, 'Projections'], money: ['picks', 0, 'Experts'], hot: ['picks', 0, 'Hot hands'], check: ['picks', 0, 'Check a price'], players: ['props', 2, 'Player props'], props: ['props', 2, 'Sportsbook props'], my: ['record', 0, 'My bets'], mine: ['record', 0, 'Claude’s $100 bets'], record: ['record', 0, 'Lock record'], how: ['record', 0, 'How it works']};
const last = {}, spot = {}, inView = v => Object.keys(TAB).filter(k => TAB[k][0] === v && !$(k).hidden);
function tabs() {
  const v = TAB[cur][0], L = inView(v); $('subs').hidden = L.length < 2; out('subs').innerHTML = L.length < 2 ? '' : L.map(k => `<a href="#${k}"${k === cur ? ' aria-current="page"' : ''}>${TAB[k][2]}</a>`).join('');
  for (const a of document.querySelectorAll('nav a')) { a.toggleAttribute('aria-current', a.dataset.v === v); if (a.dataset.v === v) a.setAttribute('aria-current', 'page'); a.hidden = !!D && !inView(a.dataset.v).length }
}
function show(id, y = 0) {
  if (!TAB[id]) id = 'games'; if (D && $(id).hidden) id = inView(TAB[id][0])[0] || 'games'; spot[cur] = scrollY; cur = id; const [v, f] = TAB[id]; last[v] = id; document.body.dataset.v = v; document.body.dataset.f = f;
  document.querySelectorAll('main>section').forEach(s => s.classList.toggle('on', s.id === id)); tabs(); const n = $('subs').querySelector('[aria-current]'); if (n) $('subs').scrollLeft = n.offsetLeft - $('subs').offsetLeft - 60; scrollTo({top: y, behavior: 'instant'});
}
try { history.scrollRestoration = 'manual' } catch (e) {}
document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (!a || e.metaKey || e.ctrlKey) return; e.preventDefault(); let id = a.getAttribute('href').slice(1); const v = a.dataset.v;
  if (a.dataset.who) { st.who = a.dataset.who; save(); if (D) ten(Games) } if (a.closest('#toast')) $('toast').hidden = true;
  const again = v && v === TAB[cur][0]; if (v && last[v]) id = last[v]; else if (v === 'record' && MY.length) id = 'my'; const to = again ? 0 : v ? spot[id] || 0 : 0; if (id !== cur) try { history.pushState(null, '', '#' + id) } catch (e) {} show(id, to) });
addEventListener('popstate', () => { const id = location.hash.slice(1) || 'games'; show(id, spot[id] || 0) });
// Best single book that offers every leg. Same-game legs move together, so they can't be multiplied.
function parlay(L) {
  if (L.length < 2) return null;
  if (new Set(L.map(b => b.g)).size < L.length) return {same: true};
  let best = null;
  D.books.forEach((n, i) => {
    let d = 1, p = 1;
    for (const b of L) { const o = b.m === 'prop' ? b.prop.o[i] : b.g[b.m][i]; if (!o) return; const odds = b.m === 'ml' ? o[b.side] : o[1 + b.side], x = b.m === 'prop' ? priceProp(D, b.prop, b.side, o[0], odds, i) : price(D, b.g, b.m, b.side, b.m === 'ml' ? 0 : b.m === 'spread' ? (b.side ? -o[0] : o[0]) : o[0], odds, W(), i); if (!x) return; d *= dec(odds); p *= x.q }
    const e = p * d - 1; if (!best || e > best.ev) best = {book: n, d, p, ev: e};
  });
  return best || {none: true};
}
function slip() {
  const L = st.slip.map(k => [...every, ...props, ...fan].find(b => id(b) === k)).filter(Boolean), P = parlay(L), ok = P && P.book;
  if (!L.length) slipOpen = false; $('slip').hidden = !L.length; $('sbar').setAttribute('aria-expanded', slipOpen); $('sbody').hidden = !slipOpen;
  $('sbar').innerHTML = `<b>Your slip${L.length ? ': ' + L.length + (L.length > 1 ? ' bets' : ' bet') : ''}</b><span class="d">${!L.length ? 'Tap any price to add it' : ok ? `Parlay ${sg(amer(P.d))}, wins ${pc(P.p)}` : slipOpen ? 'Close' : 'Open'}</span>`;
  $('sbody').innerHTML = !L.length ? '<p class="d">Nothing here yet. Add bets from the lists above to see what they pay alone or together.</p>' : `<ul>${L.map(b => `<li><div><b>${esc(label(D, b))}</b><div class="sm d">${esc(match(b.g))}. Wins ${pc(b.q)}</div></div><div style="text-align:right"><b>${sg(b.odds)}</b><div class="sm d">${esc(D.books[b.book])}</div></div><button type="button" data-add="${esc(id(b))}" aria-label="Remove ${esc(full(b))}">×</button><button type="button" class="tk" data-took="slip:${esc(id(b))}">${taken(b) ? 'You took this' : 'I took it'}</button></li>`).join('')}</ul>`
    + (ok ? `<div class="par"><b>${st.stake > 0 ? `$${st.stake} pays $${(st.stake * (P.d - 1)).toFixed(2)} profit` : ''}</b><p>As a ${L.length}-bet parlay at ${esc(P.book)}, ${sg(amer(P.d))}. It wins about ${pc(P.p)} of the time, and its value is ${P.ev > 0 ? '+' : ''}${cash(P.ev * 100)} per $100.</p></div>` : P ? `<p class="d" style="padding-top:12px">${P.same ? 'Two of these are from the same game. Their results affect each other, so the parlay chance can’t be worked out here.' : 'No single book on this board lists all of these bets, so they can’t be combined.'}</p>` : '')
    + '<p class="sm d" style="padding-top:12px">This only tracks bets for you. It does not place them.</p>' + (L.length > 1 ? '<button type="button" class="sbtn" data-took="parlay">I took the parlay</button>' : '') + '<button type="button" id="sclear" class="sbtn">Clear slip</button>'; if ($('sclear')) $('sclear').onclick = () => { st.slip = []; save(); draw() };
}
function sides() {
  const g = cg(), av = has(g), k = $('cm').value, v = $('cs').value;
  $('cm').innerHTML = av.map(m => `<option value="${m}">${ONE[m]}</option>`).join(''); $('cm').value = av.includes(k) ? k : av[0];
  const m = $('cm').value, T = m === 'total' ? ['Over', 'Under'] : [g.an, g.hn]; if (m === 'ml' && g.ml.some(o => o && o.length > 2)) T.push('Draw');
  $('cs').innerHTML = T.map((t, i) => `<option value="${i}">${esc(t)}</option>`).join(''); $('cs').value = v !== '' && v < T.length ? v : '0'; $('cl').disabled = m === 'ml';
}
const cg = () => D.games[+$('cg').value];
function preset() { const g = cg(), m = $('cm').value, s = +$('cs').value, b = every.find(b => b.g === g && b.m === m && b.side === s); if (!b) return; $('cl').value = m === 'ml' ? '' : b.line; $('co').value = b.odds }
// Fetch the live price for whatever line is typed in, then check again
let tried = '';
async function askLive(g, m, L) { const e = LINES && liveOf(g); if (!e) return; const ids = wants(e, m, L).filter(t => book[t] == null), k = ids.join(); if (!ids.length || k === tried) return; tried = k; setTimeout(() => { tried = '' }, 6e4); Object.assign(book, await quotes(ids)); if (ids.some(t => book[t] != null)) check(); setTimeout(() => ids.forEach(t => delete book[t]), 12e4) }
function check() {
  if ($('cg').value === '') { $('ans').textContent = 'No upcoming games to check.'; return }
  const g = cg(), m = $('cm').value, l = m === 'ml' ? 0 : parseFloat($('cl').value), o = parseFloat($('co').value);
  if (!(Math.abs(o) >= 100) || isNaN(l)) { $('ans').textContent = 'Enter a line and American odds, such as -110 or +150.'; $('ans2').textContent = ''; return }
  const sd = +$('cs').value, lv = sd < 2 && liveBet(g, m, sd, l, o), b = lv || price(D, g, m, sd, l, o, W()); if (!lv && sd < 2) askLive(g, m, m === 'spread' && sd ? -l : l);
  if (!b) { $('ans').textContent = 'No book on this board lists that line, so there is nothing to compare it with.'; $('ans2').textContent = ''; return }
  $('ans').textContent = b.ev > 0 ? `In your favor by about ${cash(b.ev * 100)} per $100` : `Against you by about ${cash(-b.ev * 100)} per $100`;
  $('ans2').textContent = `${label(D, b)} wins ${pc(b.q)} of the time${b.push > .005 ? `, not counting the ${pc(b.push)} chance of a tie with the line` : ''}. You need ${sg(b.even)} or better.${lv ? ' Checked against live prices.' : ' Checked against the latest odds refresh.'}`;
}
setInterval(() => { const p = $('pulse'); if (!checked) return; const m = Math.floor((Date.now() - checked) / 6e4), late = m >= 5; p.className = late ? 'off' : ''; const t = late ? 'Live feed paused' : m ? `Checked ${m} min ago` : 'Checked just now'; if (p.textContent !== t) p.textContent = t }, 1000);
function picks() {
  chips('tabs', Object.entries(TABS).filter(([k]) => k !== 'pop' || experts()).map(([k, v]) => [k, v[0]]), st.tab, v => { st.tab = v }, picks); $('tabnote').textContent = TABS[st.tab][1];
  chips('types', [['all', 'All types'], ...Object.entries(TYPE)], st.type, v => { st.type = v }, picks);
  list();
}
// After the page reloads itself for new odds, go back to where you were
function back() { if (leaving) return; try { const y = sessionStorage.getItem('edge-y'); if (y != null) { sessionStorage.removeItem('edge-y'); const at = JSON.parse(sessionStorage.getItem('edge-at') || 'null'); sessionStorage.removeItem('edge-at'); if (at) hold(at); else scrollTo({top: +y, behavior: 'instant'}); } } catch (e) {} }
let turn = 0, calc = '', pool, Games = [];
function later(jobs) { const me = ++turn, go = () => { if (me !== turn) return; const f = jobs.shift(); if (f) { f(); setTimeout(go) } }; setTimeout(go) }
function draw() {
  if (st.tab === 'pop' && !experts()) st.tab = 'value';
  const sh = {hot: D.hot.length, money: D.splits.length || experts(), props: D.props.length || D.yes?.length}; for (const k in sh) $(k).hidden = !sh[k];
  const up = live(), sports = [...new Set(up.map(g => g.sp))]; if (st.sport !== 'saved' && !sports.includes(st.sport)) st.sport = 'all';
  const inSport = up.filter(mineOf), days = [...new Set(inSport.map(dkey))].sort(), n = x => `<span class="n">${x}</span>`;
  if (st.day !== 'all' && !days.includes(st.day)) st.day = days[0] || 'all';
  chips('sports', [['all', 'All', n(up.length)], ['saved', 'Saved', n(up.filter(g => st.saved.includes(g.id)).length)], ...sports.map(x => [x, x, n(up.filter(g => g.sp === x).length)])], st.sport, v => { st.sport = v; gmore = 12; if (scrollY > 200) scrollTo({top: 0, behavior: 'instant'}) });
  chips('days', [...days.map(d => [d, dname(d)]), ['all', 'All days']], st.day, v => { st.day = v });
  $('exv').textContent = st.ex; $('mov').textContent = st.mo;
  const games = inSport.filter(g => st.day === 'all' || dkey(g) === st.day);
  const w = st.ex + '|' + st.mo, f = D.books.indexOf(FAN);
  if (calc !== w) { calc = w; pool = {all: bets(D, W()), props: propBets(D), fan: f < 0 ? [] : bets(D, W(), f).concat(propBets(D, f))}; pool.fan.forEach(b => b.only = true) }
  const U = new Set(up), S = new Set(games), on = b => U.has(b.g); Games = games;
  every = pool.all.filter(on); shown = every.filter(b => S.has(b.g)); props = pool.props.filter(on); fan = pool.fan.filter(on); kal = kalBets(up);
  slip(); tabs(); if (cur === 'games') board(); else if (cur === 'top') hero(); else ten(games);
  document.body.classList.remove('wait');
  // the page you are on is drawn at once, the others right after, so a tap never waits for all of it
  later([...(cur === 'games' ? [hero, () => ten(games)] : cur === 'top' ? [() => ten(games), board] : [hero, board]), picks, () => projections(games), () => playerList(games), () => propList(games), hands, back]);
}
// ---- Your own bets: saved in this browser only, settled from ESPN's final scores and box scores ----
const reg = new Map(); // the bets behind the "I took it" and "Share" buttons on the page
let MY = []; try { MY = JSON.parse(localStorage.getItem('edge-bets') || '[]').filter(okBet) } catch (e) {}
function okBet(b) { return b && typeof b === 'object' && typeof b.p === 'string' && typeof b.t === 'string' && !isNaN(new Date(b.k)) && Number.isFinite(b.odds) && Math.abs(b.odds) >= 100 && b.stake > 0 && (Array.isArray(b.legs) ? b.legs.every(l => l && typeof l === 'object' && !isNaN(new Date(l.k))) : typeof b.A === 'string') }
const keep = () => { try { localStorage.setItem('edge-bets', JSON.stringify(MY)); return true } catch (e) { return false } };
const bkey = b => [b.g.id, b.m, b.m === 'prop' ? nameKey(b.prop.n) + b.prop.k : '', b.side].join('|'), taken = b => MY.some(x => !x.r && (x.key === bkey(b) || x.legs?.some(l => l.key === bkey(b))));
const longName = b => b.kp || b.prop ? `${b.prop.n}, ${what(b.prop.k, b.line, b.side).toLowerCase()}` : b.m === 'total' ? `${cap(short(b))}` : label(D, b);
const acts = b => { const k = id(b) + '|' + b.line; reg.set(k, b); return `<div class="acts"><button type="button" data-took="${esc(k)}"${taken(b) ? ' class="did"' : ''}>${taken(b) ? 'You took this' : 'I took it'}</button><button type="button" data-share="${esc(k)}" aria-label="Share ${esc(longName(b))}">Share</button></div>` };
const legOf = b => ({key: bkey(b), gid: b.g.id, sp: b.g.sp, k: b.g.k, A: b.g.an, H: b.g.hn, m: b.m, side: b.side, line: b.line, odds: Math.round(b.odds), p: longName(b), ...(b.g.ml.some(o => o?.length === 3) ? {three: 1} : {}), ...(b.m === 'prop' ? {who: b.prop.n, pid: b.pid, stat: b.prop.k} : {})});
let form = null; const dlg = $('dlg'), shut = () => { form = null; dlg.close() };
function took(L, odds) { // one bet, or several as a parlay
  const b = L[0], one = L.length === 1, prop = one && b.m === 'prop', kal_ = one && (b.kal || b.kp), books = [...D.books, 'Kalshi', 'Other'], bk = kal_ ? 'Kalshi' : one ? D.books[b.book] : odds?.book || D.books[1], price_ = one ? (kal_ ? cents(b.cents) : sg(Math.round(b.odds))) : odds?.d ? sg(amer(odds.d)) : ''; form = {L, one, prop};
  $('dbody').innerHTML = `<form method="dialog" id="tform"><h2>${one ? 'I took it' : `${L.length}-bet parlay`}</h2><p style="font-weight:600;margin-bottom:4px">${L.map(b => esc(prop && b.pickSide ? b.prop.n + ', ' + STAT[b.prop.k][1] : longName(b))).join('<br>')}</p><p class="sm dim">${one ? esc(match(b.g)) + ', ' + esc(when(b.g)) : 'Every bet has to win.'}</p>
<div class="form2"><label>Sportsbook<select id="tb">${books.map(x => `<option${x === bk ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
${prop && !YN.has(b.prop.k) ? `<label>Side<select id="ts"><option value="0"${b.side ? '' : ' selected'}>Over</option><option value="1"${b.side ? ' selected' : ''}>Under</option></select></label>` : prop && b.pickSide && b.prop.k !== 'ftd' ? `<label>Side<select id="ts"><option value="0">Yes</option><option value="1">No</option></select></label>` : ''}
${one && b.m !== 'ml' && !(prop && YN.has(b.prop.k)) ? `<label>Line<input id="tl" type="number" step="0.5" value="${b.line}"></label>` : ''}<label><span id="tol"></span><input id="to" type="text" autocomplete="off" maxlength="7" value="${esc(price_)}"></label><label>Amount bet, in dollars<input id="tm" type="number" min="0.01" step="0.01" inputmode="decimal" value="${st.stake > 0 ? st.stake : 100}"></label></div>
<p class="sm" id="tmsg" role="status"></p><div class="acts"><button type="submit" class="main">Save bet</button><button type="button" data-shut>Cancel</button></div><p class="sm dim" style="margin-top:12px">This only keeps track. It does not place a bet.</p></form>`;
  const say = () => { const k = $('tb').value === 'Kalshi'; $('tol').textContent = k ? 'Price in cents' : 'Odds'; $('to').placeholder = k ? '55¢' : '-110'; const o = typedOdds(), m = +$('tm').value; $('tmsg').textContent = o && m > 0 ? `Wins $${((dec(o) - 1) * m).toFixed(2)} if it hits${k ? ', after the fee' : ''}.` : '' };
  $('tform').oninput = say; let was = bk === 'Kalshi'; $('tb').onchange = () => { const k = $('tb').value === 'Kalshi'; if (k !== was) $('to').value = ''; was = k; say() }; say(); dlg.showModal();
  $('tform').onsubmit = e => { e.preventDefault(); const o = typedOdds(), m = +$('tm').value, l = $('tl') ? parseFloat($('tl').value) : b.line, k = $('tb').value === 'Kalshi';
    if (!o) return void ($('tmsg').textContent = k ? 'Type the price in cents, from 1 to 99.' : 'Type the odds you got, such as -110 or +150.'); if (!(m > 0 && m < 1e7)) return void ($('tmsg').textContent = 'Type how much you bet.'); if (one && !Number.isFinite(l)) return void ($('tmsg').textContent = 'Type the line you got.');
    const side = $('ts') ? +$('ts').value : b.side, B = one ? {...b, side, line: l, odds: o} : null, base = {t: new Date().toISOString(), odds: o, stake: Math.round(m * 100) / 100, book: $('tb').value, ...(k ? {c: Math.round(parseFloat($('to').value.replace(/[^\d.]/g, '')) * 10) / 10} : {})};
    let ev = null; if (one) { if (b.m === 'prop') { const r = b.row, q = r ? fairChance(r, b.g, l).q : b.q; ev = (side ? r ? 1 - q : q : q) * dec(o) - 1 } else ev = (Date.now() - asked < 6e5 ? liveBet(b.g, b.m, side, l, o) : null)?.ev ?? price(D, b.g, b.m, side, l, o, W())?.ev ?? null } else if (odds?.p) ev = odds.p * dec(o) - 1;
    const rec = one ? {...legOf(B), ...base} : {...base, sp: 'Parlay', k: L.map(b => b.g.k).sort((x, y) => new Date(x) - new Date(y)).at(-1), p: `${L.length}-bet parlay`, legs: L.map(legOf)}; if (ev != null) rec.ev = Math.round(ev * 1000) / 1000;
    MY.unshift(rec); const ok = keep(); if (!one) { st.slip = []; slipOpen = false; save() } shut(); try { navigator.storage?.persist?.() } catch (e) {} draw(); myBets(); tell(ok ? 'Bet saved' : 'Saved for now, but this browser is not keeping data', ok ? 'It is under Record, and settles itself after the game.' : 'Private browsing blocks it. Open the page in a normal tab.') };
}
function typedOdds() { const t = $('to').value.replace(/[−–]/g, '-').replace(/\s/g, ''); if ($('tb').value === 'Kalshi') { const c = parseFloat(t.replace(/[^\d.]/g, '')) / 100; return c >= .01 && c <= .99 ? Math.round(kodds(c)) : null } if (/^(ev|even)$/i.test(t)) return 100; if (!/^[+-]?\d+$/.test(t)) return null; const o = +t; return Math.abs(o) >= 100 && Math.abs(o) <= 1e5 ? o : null }
const tell = (a, b) => { $('toast').hidden = false; $('toastb').innerHTML = `<b>${esc(a)}</b><span class="sm">${esc(b)}</span>`; clearTimeout(tell.t); tell.t = setTimeout(() => { $('toast').hidden = true }, 7e3) };
// What one leg did: positive won, 0 tied, negative lost
function legEdge(l, a, h) { return l.m === 'total' ? (l.side ? l.line - a - h : a + h - l.line) : l.side === 2 ? (a === h ? 1 : -1) : l.m === 'spread' ? (l.side ? h - a : a - h) + l.line : (l.side ? h - a : a - h) || (l.three ? -1 : 0) }
const nm1 = v => { const x = parseFloat(v); return Number.isFinite(x) ? x : 0 }, lead = v => nm1(String(v ?? '').split(/[-/]/)[0]);
function didStat(box, l) { // a player's number from ESPN's box score. null when he did not play, undefined when it cannot be read
  const G = {}; let any = false;
  for (const t of box?.players || []) for (const g of t.statistics || []) { const L = g.labels || g.names || []; for (const a of g.athletes || []) { any = true; if (!(l.pid ? String(a.athlete?.id) === String(l.pid) : nameKey(a.athlete?.displayName || '') === nameKey(l.who)) || !a.stats?.length) continue; const o = G[g.name || 'all'] = {}; L.forEach((x, i) => { o[x] = a.stats[i] }) } }
  if (!any) return undefined; if (!Object.keys(G).length) return l.sp === 'NFL' ? undefined : null; // football box scores leave out anyone without a stat, so he may have played
  if (l.sp === 'NBA') { const o = Object.values(G)[0], v = {pts: nm1(o.PTS), reb: nm1(o.REB), ast: nm1(o.AST), tpm: lead(o['3PT']), stl: nm1(o.STL), blk: nm1(o.BLK)}; return !nm1(o.MIN) ? null : v[l.stat] ?? {pra: v.pts + v.reb + v.ast, pr: v.pts + v.reb, pa: v.pts + v.ast, ra: v.reb + v.ast}[l.stat] }
  if (l.sp === 'NFL') { const p = G.passing || {}, r = G.rushing || {}, c = G.receiving || {}, ca = String(p['C/ATT'] || '0/0').split('/').map(nm1); return {pyd: nm1(p.YDS), ptd: nm1(p.TD), cmp: ca[0], att: ca[1], carries: nm1(r.CAR), ryd: nm1(r.YDS), rec: nm1(c.REC), rcy: nm1(c.YDS), rry: nm1(r.YDS) + nm1(c.YDS), td: nm1(r.TD) + nm1(c.TD)}[l.stat] }
  if (l.sp === 'NHL') { const o = Object.entries(G).find(([k]) => !/goal/i.test(k))?.[1]; if (!o) return null; const g = nm1(o.G), a = nm1(o.A); return {g, as: a, pt: g + a, sog: nm1(o.S ?? o.SOG)}[l.stat] }
}
let settling = false;
async function settle() {
  if (settling) return; const legs = MY.filter(b => !b.r).flatMap(b => b.legs || [b]).filter(l => !l.d && FEED[l.sp] && Date.now() - new Date(l.k) > 5.4e6 && Date.now() - new Date(l.k) < 20 * 864e5); if (!legs.length) return; settling = true;
  try {
    const days = new Map(), sums = new Map(); let hit = false;
    for (const l of legs) try {
      const day = l.k.slice(0, 10).replace(/-/g, ''), k = l.sp + day, q = '?dates=' + day + (l.sp === 'College basketball' ? '&groups=50&limit=400' : l.sp === 'College football' ? '&groups=80&limit=300' : '');
      if (!days.has(k)) days.set(k, await (await fetch(`https://site.api.espn.com/apis/site/v2/sports/${FEED[l.sp]}/scoreboard${q}`, {signal: soon()})).json());
      for (const e of days.get(k).events || []) { const C = e.competitions?.[0]?.competitors, A = C?.find(x => x.homeAway === 'away'), H = C?.find(x => x.homeAway === 'home'); if (!A || !H || !isTeam(A.team, l.A) || !isTeam(H.team, l.H) || Math.abs(new Date(e.date) - new Date(l.k)) > 12 * 36e5) continue;
        const T = e.status?.type || {}; if (/cancel|postpon/i.test(T.name || '')) { if (Date.now() - new Date(l.k) > 2 * 864e5) { l.d = 'P'; l.off = 1; hit = true } break } if (T.state !== 'post' || T.completed === false) break; l.s = [+A.score, +H.score];
        if (l.m !== 'prop') { const d = legEdge(l, ...l.s); l.d = d > 0 ? 'W' : d < 0 ? 'L' : 'P'; hit = true; break }
        if (!sums.has(e.id)) sums.set(e.id, (await (await fetch(`https://site.api.espn.com/apis/site/v2/sports/${FEED[l.sp]}/summary?event=${e.id}`, {signal: soon()})).json()).boxscore);
        const v = didStat(sums.get(e.id), l); if (v === null) { l.d = 'P'; l.off = 1; hit = true } else if (Number.isFinite(v)) { const d = (v - l.line) * (l.side ? -1 : 1); l.got = v; l.d = d > 0 ? 'W' : d < 0 ? 'L' : 'P'; hit = true } break }
    } catch (e) {}
    if (hit) { MY.forEach(finish); keep(); myBets(); sheet() }
  } finally { settling = false }
}
function finish(b) { // turn finished legs into a result and a profit
  if (b.r) return; const L = b.legs || [b]; let r = null, o = dec(b.odds);
  if (L.some(l => l.d === 'L')) r = 'L'; else if (L.every(l => l.d)) { const W_ = L.filter(l => l.d === 'W'); r = W_.length ? 'W' : 'P'; if (b.legs && r === 'W') for (const l of L) if (l.d === 'P') o = Math.max(1.01, o / dec(l.odds)) } // a tied leg drops out of a parlay
  if (r) { b.r = r; b.pl = Math.round((r === 'W' ? (o - 1) * b.stake : r === 'L' ? -b.stake : 0) * 100) / 100 }
}
const tally3 = L => `${wins3(L)}, ${L.reduce((s, b) => s + b.pl, 0) < 0 ? '−' : '+'}$${Math.abs(L.reduce((s, b) => s + b.pl, 0)).toFixed(2)}`;
let mymore = 15;
function myBets() {
  const B = MY, G = B.filter(b => b.r), sum = L => L.reduce((s, b) => s + b.pl, 0), risk = L => L.filter(b => b.r !== 'P').reduce((s, b) => s + b.stake, 0), day = b => new Date(b.k).toLocaleDateString('en-CA'), wk = monday(new Date().toLocaleDateString('en-CA'));
  $('myempty').hidden = !!B.length; $('myhas').hidden = !B.length; if (!B.length) return;
  out('mytop').innerHTML = `<div>${gain(sum(G))}<span>total profit</span></div><div>${gain(sum(G.filter(b => monday(day(b)) === wk)))}<span>this week</span></div><div><b>${wins3(G)}</b><span>won and lost</span></div><div><b>${risk(G) ? (sum(G) / risk(G) * 100).toFixed(1).replace('-', '−') + '%' : '–'}</b><span>return on money bet</span></div>`;
  const W = [...new Set(B.map(b => monday(day(b))))].sort().reverse().slice(0, 12); out('myweeks').innerHTML = '<thead><tr><th>Week of</th><th>Bets</th><th>Record</th><th>Profit</th></tr></thead><tbody>' + W.map(w => { const L = B.filter(b => monday(day(b)) === w), d = L.filter(b => b.r), left = L.length - d.length; return `<tr><td>${dayOf(w)}</td><td>${L.length}</td><td>${d.length ? wins3(d) : ''}${left ? `${d.length ? ', ' : ''}${left} open` : ''}</td><td>${d.length ? gain(sum(d)) : '–'}</td></tr>` }).join('') + '</tbody>';
  const good = G.filter(b => b.ev > 0), bad = G.filter(b => b.ev <= 0); $('mygood').textContent = good.length && bad.length ? `Bets at a price we called good: ${tally3(good)}. Your other bets: ${tally3(bad)}. It takes hundreds of bets for that gap to mean much.` : '';
  const legLine = l => `${l.p}${l.p && l.m === 'total' ? `, ${l.A} at ${l.H}` : ''}${l.s ? `, final ${l.s[0]}-${l.s[1]}` : ''}${l.got != null ? `, finished with ${l.got}` : ''}${l.off ? ', called off or did not play' : ''}`, mark = l => l.d ? {W: '<b class="pos">Won</b> ', L: '<b class="neg">Lost</b> ', P: '<b>Tie</b> '}[l.d] : '';
  const row = b => { const late = !b.r && Date.now() > new Date(b.k), old = late && Date.now() - new Date(b.k) > 4 * 36e5, x = b.r ? b.r === 'P' ? 'Money back' : gain(b.pl) : late ? esc(b.legs ? 'Waiting' : b.m === 'prop' ? 'Waiting' : going({...b, id: b.gid, r: 'Pending'}).replace('Pending', 'Waiting')) : `wins $${((dec(b.odds) - 1) * b.stake).toFixed(2)}`;
    return `<div class="mb"><div><h3>${esc(b.p)}</h3><div class="sm dim">${b.legs ? b.legs.map(l => mark(l) + esc(legLine(l))).join('<br>') : `${esc(b.A)} at ${esc(b.H)}, ${esc(b.r ? dayOf(day(b)) : when(b))}${esc(legLine({...b, p: ''}))}`}</div></div><div>${x}<div class="sm dim">$${b.stake} at ${b.c ? b.c + '¢' : sg(b.odds)}<br>${esc(b.book)}</div></div><div class="why acts">${old ? `<button type="button" data-set="W|${esc(b.t)}">Won</button><button type="button" data-set="L|${esc(b.t)}">Lost</button><button type="button" data-set="P|${esc(b.t)}">Tie</button>` : ''}<button type="button" class="quiet" data-set="X|${esc(b.t)}" aria-label="Remove ${esc(b.p)}">Remove</button></div></div>` };
  const O = B.filter(b => !b.r).sort((a, b) => new Date(a.k) - new Date(b.k)), Z = [...G].sort((a, b) => new Date(b.k) - new Date(a.k));
  out('myopen').innerHTML = O.map(row).join('') || '<p style="padding:14px 0">Nothing open right now.</p>'; out('mydone').innerHTML = Z.length ? '<h3 class="grp">Results</h3>' + Z.slice(0, mymore).map(row).join('') : ''; $('mybtn').hidden = Z.length <= mymore;
}
$('mybtn').onclick = () => { mymore += 20; myBets() };
$('mycopy').onclick = async () => { const t = JSON.stringify(MY); try { await navigator.clipboard.writeText(t); tell('Backup copied', 'Paste it into a note or an email to yourself.') } catch (e) { $('dbody').innerHTML = `<h2>Your backup</h2><p class="sm" style="margin-bottom:8px">Copy all of this and keep it somewhere safe.</p><textarea readonly rows="8">${esc(t)}</textarea><div class="acts"><button type="button" data-shut>Done</button></div>`; dlg.showModal() } };
$('myback').onclick = () => { $('dbody').innerHTML = `<h2>Restore bets</h2><p class="sm" style="margin-bottom:8px">Paste a backup you copied earlier. Bets already here stay.</p><textarea id="mypaste" rows="8" aria-label="Backup"></textarea><p class="sm" id="mybad" role="status"></p><div class="acts"><button type="button" class="main" id="mygo">Restore</button><button type="button" data-shut>Cancel</button></div>`; dlg.showModal();
  $('mygo').onclick = () => { let L = null; try { L = JSON.parse($('mypaste').value) } catch (e) {} L = Array.isArray(L) ? L.filter(okBet) : []; if (!L.length) return void ($('mybad').textContent = 'That is not a backup from this page. Copy the whole thing and try again.'); const n = L.filter(b => !MY.some(x => x.t === b.t)); MY = [...MY, ...n].sort((a, b) => a.t < b.t ? 1 : -1); keep(); shut(); myBets(); settle(); if (D) draw(); tell(`${n.length} bet${n.length === 1 ? '' : 's'} restored`, 'They are under Record.') } };
// ---- Share a bet or the top 10 as an image ----
let shot = null;
async function picture(L, title) {
  try { await Promise.all(['800 60px "Barlow Semi Condensed"', '600 40px Barlow', '400 34px Barlow'].map(f => document.fonts.load(f))) } catch (e) {}
  const one = L.length === 1, W_ = 1080, F = '"Barlow Semi Condensed","Arial Narrow",Arial,sans-serif', T = 'Barlow,"Helvetica Neue",Arial,sans-serif', c = document.createElement('canvas'), x = c.getContext('2d'), wrap = (t, w) => { const o = []; let l = ''; for (const q of t.split(' ')) { const n = l ? l + ' ' + q : q; if (x.measureText(n).width > w && l) { o.push(l); l = q } else l = n } return [...o, l] };
  x.font = `${one ? 800 : 700} ${one ? 92 : 40}px ${one ? F : T}`; const rows_ = L.map(b => wrap(longName(b), one ? 940 : 640)), RH = r => 74 + r.length * 46, H = one ? 1080 : 330 + rows_.reduce((s, r) => s + RH(r), 0) + 170; c.width = W_; c.height = H;
  const t = (s, X, Y, f, col, al = 'left') => { x.font = f; x.fillStyle = col; x.textAlign = al; x.fillText(s, X, Y) }, px = b => b.kal || b.kp ? cents(b.cents) : sg(b.odds), bk = b => b.kal || b.kp ? 'Kalshi' : D.books[b.book], gd = b => b.kp ? `Good at ${orBetter(b.q, true)} or better` : b.kal ? `Good at ${kmax(b)}¢ or lower` : `Good if better than ${sg(need(b))}`;
  x.fillStyle = '#fff'; x.fillRect(0, 0, W_, H); x.fillStyle = '#0b6b3a'; x.fillRect(0, 0, W_, 150); t('Edge board', 70, 98, `800 62px ${F}`, '#fff'); t(title, 1010, 96, `600 36px ${T}`, '#fff', 'right');
  if (one) { const b = L[0], g = b.g, A = team(g.sp, g.an), B = team(g.sp, g.hn); let X = 70; for (const m of [A, B]) { x.fillStyle = m.c; x.fillRect(X, 215, 130, 76); t(m.ab, X + 65, 268, `700 42px ${F}`, '#fff', 'center'); X += 150 } x.font = `500 36px ${T}`; const ml = wrap(match(g), 620); ml.slice(0, 2).forEach((l, i) => t(l, 390, ml.length > 1 ? 243 + i * 44 : 265, `500 36px ${T}`, '#4a5a53'));
    rows_[0].slice(0, 3).forEach((l, i) => t(l, 70, 415 + i * 92, `800 92px ${F}`, '#10201a')); const y = 415 + Math.min(3, rows_[0].length) * 92; t(px(b), 70, y + 50, `800 110px ${F}`, '#0b6b3a'); const w = x.measureText(px(b)).width; t('at ' + bk(b), 100 + w, y + 46, `500 46px ${T}`, '#10201a');
    t(gd(b), 70, y + 130, `700 42px ${T}`, '#0b6b3a'); t(`Wins about ${Math.round(b.q * 100)}%. ${when(g)}`, 70, y + 190, `400 38px ${T}`, '#4a5a53') }
  else { t(st.who === 'fan' ? 'FanDuel top bets' : st.who === 'kalshi' ? 'Kalshi top bets' : 'Top bets', 70, 262, `800 76px ${F}`, '#10201a'); let y = 310; L.forEach((b, i) => { const r = rows_[i], h = RH(r); x.fillStyle = '#d5ddd9'; x.fillRect(70, y, 940, 2); t(i + 1, 70, y + 56, `800 48px ${F}`, '#0b6b3a'); r.forEach((l, j) => t(l, 145, y + 54 + j * 46, `700 40px ${T}`, '#10201a')); t(`${match(b.g)}. ${gd(b)}`, 145, y + 54 + r.length * 46 - 4, `500 30px ${T}`, '#4a5a53'); t(px(b), 1010, y + 56, `800 48px ${F}`, '#10201a', 'right'); t(bk(b), 1010, y + 98, `400 30px ${T}`, '#4a5a53', 'right'); y += h }) }
  t('Prices move, so check your app. No bet is safe. 21+', 70, H - 84, `400 30px ${T}`, '#4a5a53'); t('azjsmitty.github.io/edge-board', 70, H - 40, `600 30px ${T}`, '#0b6b3a');
  return new Promise(r => c.toBlob(r, 'image/png'));
}
async function share(L, title) {
  if (!L.length) return; const blob = await picture(L, title); if (shot) URL.revokeObjectURL(shot.u); shot = {u: URL.createObjectURL(blob), f: new File([blob], L.length === 1 ? 'edge-board-pick.png' : 'edge-board-top-bets.png', {type: 'image/png'})}; const can = !!navigator.canShare?.({files: [shot.f]});
  $('dbody').innerHTML = `<h2>Share</h2><img src="${shot.u}" alt="${esc(L.map(longName).join('. '))}"><div class="acts">${can ? '<button type="button" class="main" id="sgo">Send image</button>' : ''}<a class="btn" href="${shot.u}" download="${shot.f.name}">Save image</a><button type="button" data-shut>Close</button></div><p class="sm dim" style="margin-top:10px">On a phone you can also press and hold the image.</p>`; dlg.showModal();
  if (can) $('sgo').onclick = () => navigator.share({files: [shot.f]}).catch(() => {});
}
dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-shut]')) shut() });
document.addEventListener('click', e => { if (!D) return; const q = a => e.target.closest(`[${a}]`), a = q('data-took'), b = q('data-share'), c = q('data-set'), d = q('data-dots'), dd = x => new Date().toLocaleDateString([], {weekday: 'short', month: 'short', day: 'numeric'});
  if (a) { const v = a.dataset.took, L = st.slip.map(slipBet).filter(Boolean); if (v === 'parlay') { const P = parlay(L); took(L, P?.book ? P : null) } else { const x = v.startsWith('slip:') ? slipBet(v.slice(5)) : reg.get(v); if (x) took([x]) } }
  if (b) { const v = b.dataset.share; v === 'ten' ? share((g => g.length ? g : tenNow)(tenNow.filter(r => r.b.ev > 0)).map(r => r.b), dd()) : reg.get(v) && share([reg.get(v)], dd()) }
  if (c) { const [r, t] = [c.dataset.set[0], c.dataset.set.slice(2)], x = MY.find(b => b.t === t); if (!x) return; if (r === 'X') { if (c.dataset.sure) MY = MY.filter(b => b !== x); else { c.dataset.sure = 1; c.textContent = 'Tap again to remove'; return } } else { x.r = r; x.pl = Math.round((r === 'W' ? (dec(x.odds) - 1) * x.stake : r === 'L' ? -x.stake : 0) * 100) / 100 } keep(); had.myopen = had.mydone = null; myBets(); draw() }
  if (d) { const p = d.nextElementSibling; p.hidden = !p.hidden; d.setAttribute('aria-expanded', !p.hidden) } });
const slipBet = k => [...every, ...props, ...fan].find(b => id(b) === k);
// ---- Price dots: one per sportsbook, further right pays more ----
function dots(g, m, s) {
  const L = g[m].map((o, i) => { if (!o) return null; const line = m === 'ml' ? 0 : m === 'spread' ? (s ? -o[0] : o[0]) : o[0], odds = m === 'ml' ? o[s] : o[1 + s], b = price(D, g, m, s, line, odds, W(), i) || price(D, g, m, s, line, odds, W()); return b && {n: D.books[i], ev: b.ev, t: (m === 'ml' ? '' : (m === 'spread' ? (line ? sg(line) : 'pick') : line) + ' at ') + sg(odds)} }).filter(Boolean).sort((a, b) => b.ev - a.ev); if (!L.length) return '';
  const X = v => Math.round(Math.max(0, Math.min(1, (v + .1) / .14)) * 100), at = {}, t = L.map(x => `${x.n} ${x.t}`).join(', ');
  return `<button type="button" class="dots" data-dots aria-expanded="false" aria-label="${esc('Best to worst: ' + t)}"><i class="zero" style="left:${X(0)}%"></i>${[...L].reverse().map(x => { const p = X(x.ev), n = at[p >> 1] = (at[p >> 1] || 0) + 1; return `<i class="${x.ev > 0 ? 'g' : ''}${x.n === FAN ? ' f' : ''}" style="left:${p}%;margin-top:${(n - 1) * -5}px" title="${esc(x.n + ' ' + x.t)}"></i>` }).join('')}</button><p class="sm dim" hidden>${esc(t)}.</p>`;
}
// ---- Today's sheet: the best bet, one to skip and what changed ----
const midOf = (g, m) => { const v = g[m].filter(Boolean).map(o => m === 'ml' ? fair(...o)[0] : o[0]).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : null };
function changes(up) {
  const x = []; for (const g of up) { if (new Date(g.k) - Date.now() > 4 * 864e5) continue; const n = now.get(g), w = D.was?.[g.id], dk = D.books.indexOf('DraftKings'), T = i => team(g.sp, i ? g.hn : g.an).n, V = `${T(0)} at ${T(1)}`;
    const a = w ? w.s : g.spread[dk]?.[0], b = n?.spread?.[0] ?? (w ? midOf(g, 'spread') : null); if (a != null && b != null && Math.abs(a - b) >= 1 && g.sp !== 'NHL' && !g.ml.some(o => o?.length === 3)) { const h = b < a ? 0 : 1, f = v => { v = h ? -v : v; return v ? sg(v) : 'even' }; x.push([Math.abs(a - b) * (Math.min(Math.abs(a), Math.abs(b)) <= 3 ? 1.5 : 1), `${T(h)} went from ${f(a)} to ${f(b)}`, V]) }
    const c = w ? w.t : g.total[dk]?.[0], d = n?.total?.[0] ?? (w ? midOf(g, 'total') : null); if (c != null && d != null && Math.abs(c - d) >= (g.sp === 'NBA' || g.sp === 'College basketball' ? 3 : 1.5)) x.push([Math.abs(c - d) / (g.sp === 'NBA' || g.sp === 'College basketball' ? 2.5 : 1.3), `Total went from ${c} to ${d} points`, V]) }
  const L = x.sort((a, b) => b[0] - a[0]).slice(0, 4).map(v => [v[1], v[2]]), y = new Date(Date.now() - 36 * 36e5).toLocaleDateString('en-CA'), N = []; // then players newly ruled out who matter to our projections
  for (const g of up) { if (new Date(g.k) - Date.now() > 3 * 864e5) continue; const Y = MD?.games[g.id]?.y; if (!Y) continue; [[Y.a, g.an], [Y.h, g.hn]].forEach(([t, n]) => { const o = (t?.out || []).filter(p => Object.values(NEWS?.inj?.[g.sp] || {}).some(i => i[5] === p && i[2] >= y && i[0] !== 'Active')); if (o.length) N.push([`${andList(o.slice(0, 3))} out`, `for ${team(g.sp, n).n}`]) }) }
  const settled = (B, who) => { const G = B.filter(b => b.r && Date.now() - new Date(b.k) < 36 * 36e5); if (G.length) L.unshift([`${who}: ${tally3(G)}`, 'since yesterday']) }; settled(ME?.bets || [], 'Claude’s bets'); settled(MY, 'Your bets');
  return [...L, ...N.slice(0, 3)];
}
let wideNews = null; $('sheet').addEventListener('click', e => { if (e.target.closest('summary')) wideNews = !$('sheet').querySelector('details').open });
function sheet() {
  if (!D || !Object.keys(every).length) { $('sheet').hidden = true; return } const up = live(), day = [...new Set(up.map(dkey))].sort()[0]; $('sheet').hidden = st.sport !== 'all' || !!find.trim() || !day; if ($('sheet').hidden) return;
  const G = new Set(up.filter(g => dkey(g) === day)), today_ = dname(day) === 'Today', word_ = today_ ? 'today' : 'for ' + dname(day), A = every.filter(b => G.has(b.g)), ok = b => !offLine(b) && !moved(b.g, b.m) && !beat2(b)?.bad;
  const best = pickTen(A.filter(ok).concat(propPicks([...G]))).find(r => r.b.ev > 0)?.b;
  const skip = A.filter(b => ok(b) && b.ev < -.02 && b.side < 2 && (!best || b.g !== best.g || b.m !== best.m)).map(b => [b, popular(b)]).filter(([, p]) => p.score >= 60 && p.yes.length + 0 >= 0).sort((a, b) => b[1].score - a[1].score)[0], C = changes(up);
  const px = best && (best.kal || best.kp ? `${cents(best.cents)} at Kalshi` : `${sg(best.odds)} at ${D.books[best.book]}`), gd = best && (best.kp ? `Good at ${orBetter(best.q, true)} or better at any book.` : best.kal ? `Good at ${kmax(best)}¢ or lower.` : `Good if better than ${sg(need(best))}.`);
  out('sheet').innerHTML = `<div class="bestb"><p class="lab">Best bet ${esc(word_)}</p>${best ? `<h2>${esc(longName(best))}</h2><p><b>${esc(px)}.</b> ${esc(gd)}</p><p class="sm dim">${esc(match(best.g))}, ${esc(when(best.g))}. Wins about ${Math.round(best.q * 100)}%.</p>${acts(best).replace(/<\/div>$/, '<a class="sm" href="#ten">Top 10</a></div>')}` : `<h2>Nothing yet</h2><p>No price ${esc(word_)} is in your favor. Passing is a fine bet.</p><a class="sm" href="#ten">Top 10</a>`}</div>
${skip ? `<div><p class="lab">Skip this one</p><p><b>${esc(longName(skip[0]))} at ${sg(skip[0].odds)}.</b> ${esc(cap(skip[1].text.split(',')[0]))} like it, but the best price loses about ${cash(-skip[0].ev * 100)} per $100.</p></div>` : ''}
<div><details${wideNews ?? innerWidth >= 900 ? ' open' : ''}><summary class="lab">What changed${C.length ? ` (${Math.min(5, C.length)})` : ''}</summary>${C.length ? `<ul>${C.slice(0, 5).map(c => `<li><b>${esc(c[0])}</b> <span class="dim">${esc(c[1])}</span></li>`).join('')}</ul>` : `<p>${checked ? 'No big line moves or lineup news.' : 'Checking the latest lines.'}</p>`}</details></div>`;
}
const edgeOf = (h, r) => h.m === 'total' ? (h.side ? h.line - r.a - r.h : r.a + r.h - h.line) : h.side === 2 ? (r.a === r.h ? 1 : -1) : (h.side ? r.h - r.a : r.a - r.h) + (h.m === 'spread' ? h.line : 0);
const word = (h, d) => d > 0 ? 'Won' : d < 0 || h.m === 'ml' && h.three ? 'Lost' : 'Push';
const fin = h => { const r = h.r === 'Pending' && results.get(h.id); return r && r.done ? word(h, edgeOf(h, r)) : h.r };
const going = h => { const r = results.get(h.id); if (!r) return 'Pending'; const d = edgeOf(h, r); return `${r.a}-${r.h}, ${d > 0 ? 'ahead' : d < 0 ? 'behind' : 'level'}` };
function record() {
  const n = r => D.history.filter(h => fin(h) === r).length; $('tally').textContent = n('Won') + n('Lost') ? `${n('Won')}-${n('Lost')}${n('Push') ? '-' + n('Push') : ''}` : 'Starts today';
  $('hist').innerHTML = D.history.map(h => `<li><div><b>${esc(h.p)}</b><div class="sm dim">${esc(h.w)}</div></div><div style="text-align:right"><b>${esc(fin(h) === 'Pending' ? going(h) : fin(h))}</b><div class="sm dim">${esc(h.o)}</div></div></li>`).join('');
}
const bars = (l, v, c) => `<div class="pair"><span>${l}</span><div class="track ${c}"><i style="width:${+v}%"></i></div><span>${+v}%</span></div>`;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-add]'); if (!b || !D) return; const k = b.dataset.add;
  const on = !st.slip.includes(k); st.slip = on ? [...st.slip, k] : st.slip.filter(x => x !== k); save();
  for (const x of document.querySelectorAll('[data-add]')) if (x.dataset.add === k && !x.closest('#sbody')) {
    x.setAttribute('aria-pressed', on); x.setAttribute('aria-label', x.getAttribute('aria-label').replace(/^(Add|Remove)/, on ? 'Remove' : 'Add'));
    if (x.closest('#lockbody')) x.firstElementChild.textContent = on ? 'In your slip' : 'Add to slip'; else if (x.className === 'add') x.textContent = on ? '✓' : '+';
  }
  slip(); if (!b.isConnected && !$('slip').hidden) $('sbar').focus({preventScroll: true});
});
$('pbtn').onclick = () => { pmore += 12; projections(Games) };
$('bell').onclick = () => { st.al = !st.al; save(); if (st.al) { try { if (window.Notification?.permission === 'default') Notification.requestPermission() } catch (e) {} $('toast').hidden = false; $('toastb').innerHTML = '<b>Alerts are on</b><span class="sm">Keep this page open. It checks every 2 minutes and tells you here when a live price turns good.</span>' } else $('toast').hidden = true; alerts() };
$('toastx').onclick = () => { $('toast').hidden = true };
$('mbtn').onclick = () => { mmore += 20; mine() };
$('plbtn').onclick = () => { plmore += 12; playerList(Games) };
$('plfind').oninput = e => { seek = e.target.value; plmore = 12; playerList(Games) };
$('kbtn').onclick = () => { kmore += 20; ten(Games) };
$('sbar').onclick = () => { slipOpen = !slipOpen; if (D) slip() };
show(location.hash.slice(1) || 'games');
Promise.all([fetch('data.json', {cache: 'no-cache'}).then(r => { if (!r.ok) throw 0; return r.json() }), ...['model', 'today', 'players', 'mine'].map(f => fetch(f + '.json', {cache: 'no-cache'}).then(r => r.ok ? r.json() : null).catch(() => null))]).then(([d, md, td, pl, me]) => {
  try { gmore = +sessionStorage.getItem('edge-more') || gmore; sessionStorage.removeItem('edge-more') } catch (e) {}
  MD = md?.games && md.test ? md : null;
  D = d; if (td?.up) news(td); PP = pl?.rows && pl.v ? pl : null; ME = me; mine(); alerts(); prepare(D); myBets(); $('players').hidden = !PP?.rows?.length; $('proj').hidden = !Object.keys(MD?.test || {}).length; draw(); show(location.hash.slice(1) || 'games'); pulse(); setInterval(pulse, 12e4); document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - checked > 12e4) pulse() });
  const up = live();
  $('cg').innerHTML = [...new Set(up.map(g => g.sp))].map(p => `<optgroup label="${esc(p)}">${up.filter(g => g.sp === p).sort((a, b) => a.k < b.k ? -1 : 1).map(g => `<option value="${D.games.indexOf(g)}">${esc(match(g))}, ${esc(when(g))}</option>`).join('')}</optgroup>`).join('');
  for (const k of ['ex', 'mo', 'stake']) { $(k).value = st[k]; $(k).oninput = e => { const v = parseFloat(e.target.value); if (v >= 0) { st[k] = v; save(); draw(); check() } } }
  $('find').oninput = e => { find = e.target.value; board() };
  // Most lopsided public bets, by the larger of the money-over-bets gap and distance from even
  const edge = s => Math.max(s.d != null && s.b != null ? Math.abs(s.d - s.b) * 1.5 : 0, Math.abs((s.d ?? s.b) - 50));
  $('splits').innerHTML = D.splits.map(s => [s, D.games.find(g => g.sp === (s.sp || 'NFL') && [g.a, g.h].includes(s.t))]).filter(([, g]) => g && new Date(g.k) > Date.now()).sort((a, b) => edge(b[0]) - edge(a[0])).slice(0, 12).map(([s, g]) => {
    const f = v => v == null ? v : v; let side = s.s, b = s.b, m = s.d; if ((m ?? b) < 50 && !(m != null && b != null && m > b)) { side = 1 - side; b = b == null ? b : 100 - b; m = m == null ? m : 100 - m }
    const t = s.m === 'total' ? `${side ? 'Under' : 'Over'}, ${match(g)}` : `${side ? g.hn : g.an}, ${s.m === 'ml' ? 'moneyline' : 'spread'}`;
    return `<div class="sp"><h3>${esc(t)}</h3><div class="sm dim">${esc(g.sp)}, ${esc(when(g))}</div>${b == null ? '' : bars('Bets', b, '')}${m == null ? '' : bars('Money', m, 'm')}</div>` }).join('') || '<p>No public betting data for upcoming games yet.</p>';
  $('experts').innerHTML = up.filter(g => g.ats[0] + g.ats[1]).sort((a, b) => Math.max(...b.ats) / (b.ats[0] + b.ats[1]) - Math.max(...a.ats) / (a.ats[0] + a.ats[1])).map(g => { const s = g.ats[1] > g.ats[0] ? 1 : 0, n = g.ats[0] + g.ats[1]; return `<div class="pair" style="grid-template-columns:110px minmax(0,1fr) 64px;padding:6px 0"><span>${esc(s ? g.hn : g.an)}</span><div class="track"><i style="width:${g.ats[s] / n * 100}%"></i></div><span>${g.ats[s]} of ${n}</span></div>` }).join('') || '<p>No expert counts yet.</p>';
  $('voices').innerHTML = D.voices.map(v => `<div class="v"><b>${esc(v.p)}</b><div class="sm"><a href="${/^https:\/\//.test(v.u) ? esc(v.u) : '#'}">${esc(v.n)}</a>. ${esc(v.k)}</div></div>`).join('');
  record();
  $('src').textContent = 'Odds from The Odds API, refreshed every morning. Live scores and DraftKings lines from ESPN. Live chances from Polymarket. Kalshi prices from its public market data. Injuries, rosters, trades and box scores from ESPN. Weather from Open-Meteo.' + (experts() ? ' Expert picks are gathered separately.' : '');
  if ($('cg').options.length) { sides(); preset() } check();
  for (const i of ['cg', 'cm', 'cs']) $(i).onchange = () => { sides(); preset(); check() }; for (const i of ['cl', 'co']) $(i).oninput = check;
}).catch(e => { console.error(e); document.body.classList.remove('wait'); $('pick').textContent = 'The odds did not load'; out('board').innerHTML = '<p style="padding:20px 0">The odds did not load. Reload the page to try again.</p>'; out('lockbody').innerHTML = '<p>Reload the page to try again.</p>' });
}
