// Settles bets from final scores and box scores, and compares them with the closing price. Used for Claude's bets (paper.mjs) and our picks (grade.mjs).
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { DAY, NOW, read } from './shared.mjs';
const R = read('results.json', {}),
  X = read('stats.json', { games: {}, names: {} }),
  Q = read('today.json', { up: {} });
export const dec = o => (o > 0 ? 1 + o / 100 : 1 - 100 / o);
const low = s => String(s).toLowerCase();
export const same = (x, y) => low(x).includes(low(y)) || low(y).includes(low(x));
export const nick = s =>
  low(s)
    .normalize('NFD')
    .replace(/-/g, ' ')
    .replace(/[^a-z ]/g, '')
    .replace(/ (jr|sr|ii|iii|iv|v)$/, '')
    .trim();
const q = (p, i) => p[i] || 0;
export const espnGame = g =>
  (Q.up?.[g.sp] || []).find(u => Math.abs(new Date(u.k) - new Date(g.k)) < DAY / 2 && same(u.an, g.an) && same(u.hn, g.hn));
// What a player did, from ESPN's box score rows in stats.json
export const DID = {
  NBA: {
    pts: p => p[3],
    reb: p => p[4],
    ast: p => p[5],
    tpm: p => p[6],
    pra: p => p[3] + p[4] + p[5],
    pr: p => p[3] + p[4],
    pa: p => p[3] + p[5],
    ra: p => p[4] + p[5],
    stl: p => p[8],
    blk: p => p[9],
  },
  NFL: {
    pyd: p => p[3],
    ptd: p => p[4],
    cmp: p => p[2],
    att: p => p[1],
    carries: p => q(p, 8),
    ryd: p => q(p, 9),
    rec: p => q(p, 11),
    rcy: p => q(p, 12),
    td: p => q(p, 10) + q(p, 13),
    rry: p => q(p, 9) + q(p, 12),
  },
  NHL: { sog: p => q(p, 4), g: p => p[2], as: p => p[3], pt: p => p[2] + p[3] },
};

// ESPN's football box scores leave out anyone without a stat. The snap counts (nflverse, free) say whether he was on the field.
let SNAPS;
async function snaps() {
  if (SNAPS !== undefined) return SNAPS;
  if (process.env.SNAPS_FILE) return (SNAPS = read(process.env.SNAPS_FILE, null));
  const d = new Date(NOW),
    y = d.getUTCMonth() >= 7 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  try {
    const r = await fetch(`https://github.com/nflverse/nflverse-data/releases/download/snap_counts/snap_counts_${y}.csv`, {
      signal: AbortSignal.timeout(60000),
    });
    if (!r.ok) throw Error(r.status);
    const L = (await r.text()).split(/\r?\n/).map(l => l.split(',').map(x => x.replace(/^"|"$/g, ''))),
      c = n => L[0].indexOf(n),
      out = {};
    for (const l of L.slice(1)) {
      const w = (out[+l[c('week')]] ??= {});
      w[nick(l[c('player')])] = Math.max(w[nick(l[c('player')])] || 0, +l[c('offense_snaps')] || 0);
    }
    SNAPS = out;
  } catch (e) {
    console.log('Snap counts did not load: ' + e.message);
    SNAPS = null;
  }
  return SNAPS;
}
// 1 he played, 0 he did not, null nobody has said yet
async function onField(b) {
  const S = await snaps();
  if (!S) return null;
  // weeks run Thursday to Wednesday, counted from the season's first game
  const first = Object.values(X.games.NFL?.box || {})
    .map(g => g.d)
    .sort()[0];
  if (!first) return null;
  const week = Math.floor((new Date(b.k) - new Date(first + 'T12:00Z')) / (7 * DAY)) + 1,
    W = S[week];
  if (!W || Object.keys(W).length < 100) return null;
  const n = W[nick(b.who || '')];
  return n > 0 ? 1 : 0;
}
// Halves, quarters, team totals, other sports and futures use the page's own rules (js/periods.js)
const PG = vm.createContext({});
vm.runInContext(readFileSync(new URL('./js/periods.js', import.meta.url), 'utf8'), PG);
let KALS;
async function results() {
  if (KALS !== undefined) return KALS;
  try {
    KALS = process.env.SETTLED_FILE
      ? read(process.env.SETTLED_FILE, null)
      : await (
          await fetch('https://raw.githubusercontent.com/azjsmitty/edge-board/live/settled.json', {
            signal: AbortSignal.timeout(20000),
          })
        ).json();
  } catch {
    KALS = null;
  }
  return KALS;
}
const FINAL = new Map();
async function finals(sp, ev) {
  if (!FINAL.has(ev))
    FINAL.set(
      ev,
      fetch(`${process.env.ESPN_BASE || 'https://site.api.espn.com/apis/site/v2/sports/'}${PATH[sp]}/summary?event=${ev}`, {
        signal: AbortSignal.timeout(20000),
      })
        .then(r => r.json())
        .then(j => j.header?.competitions?.[0])
        .catch(() => null),
    );
  return FINAL.get(ev);
}
async function settleMore(b, k0) {
  let d = null,
    o = {};
  if (b.f || b.o) d = PG.kalResult(await results(), { ...b, gid: b.id });
  else if (b.ev && PATH[b.sp]) {
    const c = await finals(b.sp, b.ev),
      side = h => c?.competitors?.find(x => x.homeAway === h);
    if (c?.status?.type?.completed) {
      d = PG.partEdge(b, side('away'), side('home'));
      o = { s: [+side('away').score, +side('home').score] };
    }
  }
  if (d != null) return !!close(b, d > 0 ? 'W' : d < 0 ? 'L' : 'P', o);
  return !b.f && NOW - k0 > 21 * DAY ? !!close(b, 'P', { void: 1 }) : false;
}
const close = (b, r, o = {}) =>
  Object.assign(b, { r, pl: r === 'W' ? Math.round((dec(b.odds) - 1) * 1e4) / 100 : r === 'L' ? -100 : 0 }, o);
// Settles one $100 bet in place. True when it is settled.
export async function settle(b) {
  if (b.r || (new Date(b.k) > NOW && !b.f)) return false; // a team can be out of the running long before the title is decided
  const k0 = +new Date(b.k);
  if (b.m === 'x') return settleMore(b, k0);
  if (b.m === 'prop') {
    const g = X.games[b.sp]?.box?.[b.ev];
    if (g) {
      const p = g.r.flatMap(t => t[1]).find(p => p[0] === b.pid);
      let v = p ? DID[b.sp]?.[b.stat]?.(p) : undefined;
      if (!p && b.sp === 'NFL') {
        const on = await onField(b);
        if (on === null && NOW - k0 < 6 * DAY) return false; // wait for the snap counts
        if (on) v = 0;
      }
      if (!p && v === undefined) return !!close(b, 'P', { void: 1 });
      if (v == null) return NOW - k0 > 10 * DAY ? !!close(b, 'P', { void: 1 }) : false;
      return !!close(b, (v - b.line) * (b.side ? -1 : 1) > 0 ? 'W' : 'L', { got: v });
    }
  } else
    for (const off of [0, -1, 1]) {
      const f = (
        R[b.sp]?.days?.[new Date(k0 + off * DAY).toLocaleDateString('en-CA', { timeZone: 'America/New_York' })] || []
      ).find(r => (r[0] == b.A && r[1] == b.H) || (r[0] == b.H && r[1] == b.A));
      if (!f) continue;
      const [a, h] = f[0] == b.A ? [f[2], f[3]] : [f[3], f[2]],
        us = b.side ? h - a : a - h,
        m =
          b.m === 'total'
            ? (a + h - b.line) * (b.side ? -1 : 1)
            : b.m === 'spread'
              ? us + b.line
              : b.side === 2
                ? a === h
                  ? 1
                  : -1
                : us || (b.three ? -1 : 0);
      return !!close(b, m > 0 ? 'W' : m < 0 ? 'L' : 'P', { s: [a, h] });
    }
  return NOW - k0 > 10 * DAY ? !!close(b, 'P', { void: 1 }) : false;
}

// The closing price: DraftKings' last line before the start. Beating it is the best early sign that a bet was a good one, win or lose.
const PATH = {
    NFL: 'football/nfl',
    NBA: 'basketball/nba',
    NHL: 'hockey/nhl',
    'College football': 'football/college-football',
    'College basketball': 'basketball/mens-college-basketball',
    'Premier League': 'soccer/eng.1',
  },
  num = x => {
    const v = typeof x === 'string' ? parseFloat(x.replace(/^[ou]/i, '')) : x;
    return Number.isFinite(v) ? v : null;
  },
  imp = o => 1 / dec(o);
const PT = { NFL: 0.027, NBA: 0.029, 'College football': 0.024, 'College basketball': 0.033, NHL: 0.13, 'Premier League': 0.17 }; // about how much win chance a point or goal is worth near the line
const SEEN = new Map();
async function lastLine(sp, ev) {
  if (!SEEN.has(ev))
    SEEN.set(
      ev,
      fetch(`${process.env.ESPN_BASE || 'https://site.api.espn.com/apis/site/v2/sports/'}${PATH[sp]}/summary?event=${ev}`, {
        signal: AbortSignal.timeout(20000),
      })
        .then(r => r.json())
        .then(j => (j.pickcenter || []).find(p => /draft/i.test(p.provider?.name)) || (j.pickcenter || [])[0]),
    );
  return SEEN.get(ev);
}
// Adds b.c = {l: closing line, o: closing odds, v: what the bet was worth against the final market, in percent}
export async function closing(b) {
  if (b.c || b.m === 'prop' || b.m === 'x' || !b.ev || !PATH[b.sp] || new Date(b.k) > NOW || NOW - new Date(b.k) > 6 * DAY)
    return;
  try {
    const p = await lastLine(b.sp, b.ev);
    if (!p) return;
    const S = b.side ? 'home' : 'away',
      O = b.side ? 'away' : 'home',
      T = b.side ? 'under' : 'over',
      U = b.side ? 'over' : 'under',
      at = (m, s, k) => num(p[m]?.[s]?.close?.[k]);
    let line = null,
      o = null,
      x = null;
    if (b.m === 'ml') {
      o = at('moneyline', S, 'odds') ?? num(p[S + 'TeamOdds']?.moneyLine);
      x = at('moneyline', O, 'odds') ?? num(p[O + 'TeamOdds']?.moneyLine);
      if (b.three) x = null;
    } else if (b.m === 'spread') {
      line = at('pointSpread', S, 'line') ?? (num(p.spread) == null ? null : p.spread * (b.side ? 1 : -1));
      o = at('pointSpread', S, 'odds');
      x = at('pointSpread', O, 'odds');
    } else {
      line = at('total', T, 'line') ?? num(p.overUnder);
      o = at('total', T, 'odds');
      x = at('total', U, 'odds');
    }
    if (b.m === 'ml' ? o == null : line == null) return;
    const fair = o != null && x != null ? imp(o) / (imp(o) + imp(x)) : o != null && b.m === 'ml' ? imp(o) * 0.96 : 0.5,
      move =
        b.m === 'ml'
          ? 0
          : (b.m === 'total' ? (b.side ? b.line - line : line - b.line) : b.line - line) *
            PT[b.sp] *
            (b.m === 'total' ? 0.75 : 1);
    b.c = { l: line, o, v: Math.round(((fair + move) * dec(b.odds) - 1) * 1000) / 10 };
  } catch (e) {
    console.log(`Closing price, ${b.p}: ${e.message}`);
  }
}
