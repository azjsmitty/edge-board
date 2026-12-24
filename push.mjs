// Phone alerts. Runs after each Kalshi update. Three jobs:
// 1. Take in new phones. The page locks each sign-up so only this script can read it, and it arrives as a GitHub issue or a line in phones.txt.
// 2. Send one message each morning with the best bets, once the day's odds are in.
// 3. Say so when a price turns good. At most four a day, none at night, and never the same bet twice.
// push.json is public: the site's public key, plus a short fingerprint of each phone so the page can say "connected".
import { readFileSync, writeFileSync } from 'node:fs';
import crypto from 'node:crypto';
import { read } from './shared.mjs';
import { b64, open, realPush, send, siteKey } from './webpush.mjs';
import { openBoard } from './openboard.mjs';
const NOW = Date.now(),
  HOUR = 36e5,
  SITE = 'https://azjsmitty.github.io/edge-board/',
  secret = (process.env.ODDS_API_KEY || '').trim();
if (!secret) {
  console.log('No key here, so no phone alerts');
  process.exit(0);
}
const key = siteKey(secret),
  Q = { subs: [], seen: {}, took: [], ...read('push-state.json', {}) },
  print = e => crypto.createHash('sha256').update(e).digest('hex').slice(0, 12);

// ---- 1. New phones ----
const codes = [];
try {
  codes.push(...readFileSync('phones.txt', 'utf8').split(/\s+/));
} catch {}
try {
  const r = await fetch(
    `https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/issues?state=all&per_page=50&sort=created&direction=desc`,
    {
      headers: { Authorization: 'Bearer ' + process.env.GH_TOKEN, Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(15000),
    },
  );
  if (r.ok)
    for (const i of await r.json())
      codes.push(
        ...String(i.body || '')
          .slice(0, 4000)
          .split(/\s+/),
      );
  else console.log('Could not read sign-ups: ' + r.status);
} catch (e) {
  console.log('Could not read sign-ups: ' + e.message);
}
const fresh = [];
for (const c of new Set(codes.filter(c => /^edge1\.[\w-]{200,2000}$/.test(c)))) {
  const h = print(c);
  if (Q.took.includes(h)) continue;
  Q.took.push(h);
  try {
    const s = open(key, c.slice(6));
    if (!realPush(s.e) || typeof s.p !== 'string' || typeof s.a !== 'string') throw Error('not a real phone');
    if (NOW - s.at > 7 * 24 * HOUR) throw Error('too old');
    const id = print(s.e);
    Q.subs = Q.subs.filter(x => x.id !== id);
    if (Q.subs.length >= 60) throw Error('full');
    Q.subs.push({ id, c: c.slice(6), n: 0 });
    fresh.push(id);
  } catch (e) {
    console.log('A sign-up could not be used: ' + e.message);
  }
}
Q.took = Q.took.slice(-400);

// ---- 2 and 3. What is worth saying ----
const D = read('data.json', { games: [] }),
  LINES = read('lines.json', { games: [] }),
  PP = read('players.json', null),
  // live chances for the next day and a half, the same ones the page asks for
  ids = [
    ...new Set(
      LINES.games
        .filter(g => new Date(g.k) > NOW && new Date(g.k) - NOW < 36 * HOUR)
        .flatMap(g => [g.ml, ...g.spread.map(x => x[1]), ...g.total.map(x => x[1])]),
    ),
  ].filter(Boolean),
  book = {};
for (let i = 0; i < ids.length; i += 200)
  try {
    const r = await fetch('https://clob.polymarket.com/prices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(15000),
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
        if (b > 0 && s > 0 && s < 1 && s >= b && s - b <= 0.04) book[t] = (b + s) / 2;
      }
  } catch {}
const et = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }),
  stamp = Math.max(0, ...Object.values(D.stamps || {}).map(s => +new Date(s[1]))),
  morning = et(stamp) === et(NOW);
let W = { top: [], now: [] };
try {
  const run = openBoard(
    {
      D: structuredClone(D),
      PP: PP?.rows ? PP : null,
      KAL: read('kalshi.json', null),
      MORE: read('more.json', null),
      MD: read('model.json', null),
      today: read('today.json', null),
      LINES,
      book,
      asked: Object.keys(book).length ? NOW : 0,
    },
    ['js/morebets.js'],
  );
  W = JSON.parse(
    run(`(() => {
      const G = live(), day = ${JSON.stringify(et(NOW))}, et = t => new Date(t).toLocaleDateString('en-CA', {timeZone: 'America/New_York'}), old = ${NOW - stamp > 5 * HOUR};
      const say = b => ({ k: [b.g.id, b.m, b.txt || (b.prop ? b.prop.n + b.prop.k : ''), b.side].join('|'), p: longName(b) + (b.m === 'total' ? ', ' + match(b.g) : ''),
        at: inCents(b) ? cents(b.cents) + ' at Kalshi' : sg(b.odds) + ' at ' + (b.m === 'x' ? 'DraftKings' : D.books[b.book]), need: b.m === 'prop' ? 'Good at ' + orBetter(b.q, true) + ' or better' : sayNeed(b), sp: b.g.sp, u: b.m === 'prop' ? '#players' : b.m === 'x' ? '#more' : '#ten' });
      const T = G.filter(g => et(g.k) === day), S = new Set(T), P = PP?.rows ? propPicks(G).filter(b => b.ev >= GOOD) : [];
      const top = pickTen(bets(D).filter(b => S.has(b.g) && steady(b)).concat(propPicks(T))).filter(r => r.t === 2).map(r => say(r.b));
      const K = kalBets(G).filter(b => b.ev >= bar(b) && !lag(b) && !oldKal(b) && (b.vs || !old));
      return JSON.stringify({ top, now: [...K, ...P, ...goodMore().filter(b => b.e.t !== 'field')].filter(b => new Date(b.g.k) - Date.now() < 36 * 36e5).map(say) });
    })()`),
  );
} catch (e) {
  console.error('The board could not be read: ' + e.message);
}
for (const [k, t] of Object.entries(Q.seen)) if (NOW - t > 40 * HOUR) delete Q.seen[k];
const news = W.now.filter(x => !Q.seen[x.k]);
for (const x of W.now) Q.seen[x.k] ||= NOW;
let sent = 0;
for (const s of [...Q.subs]) {
  let o;
  try {
    o = open(key, s.c);
  } catch {
    Q.subs = Q.subs.filter(x => x !== s); // the site's key changed, so this phone has to sign up again
    continue;
  }
  const tz = (() => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: o.tz });
        return o.tz;
      } catch {
        return 'America/Denver';
      }
    })(),
    hour = +new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hourCycle: 'h23' }).format(NOW),
    day = new Date(NOW).toLocaleDateString('en-CA', { timeZone: tz }),
    say = [];
  if (s.d !== day) Object.assign(s, { d: day, n: 0, m: s.m === day });
  if (fresh.includes(s.id))
    say.push({
      t: 'Phone alerts are on',
      b: 'You will get the best bets each morning, and a note when a price turns good.',
      g: 'hello',
      u: '#games',
    });
  if (o.w?.m !== false && morning && !s.m && hour >= 7 && hour < 13) {
    s.m = true;
    say.push({
      t: W.top.length ? `${W.top.length === 1 ? '1 good bet' : W.top.length + ' good bets'} today` : 'No good bets this morning',
      b: W.top.length
        ? W.top
            .slice(0, 3)
            .map(x => `${x.p}: ${x.at}. ${x.need}.`)
            .join('\n')
        : 'Nothing clears the bar yet. You will hear if a price turns good.',
      g: 'morning',
      u: '#ten',
    });
  } else if (o.w?.g !== false && news.length && !fresh.includes(s.id) && hour >= 8 && hour < 22 && (+s.n || 0) < 4) {
    s.n = (+s.n || 0) + 1;
    say.push({
      t: news.length === 1 ? 'A price just turned good' : `${news.length} prices just turned good`,
      b: news
        .slice(0, 3)
        .map(x => `${x.p}: ${x.at}. ${x.need}.`)
        .join('\n'),
      g: 'good',
      u: news[0].u,
    });
  }
  for (const m of say)
    try {
      const r = await send(key, o, m, SITE);
      if (r === 404 || r === 410) {
        Q.subs = Q.subs.filter(x => x !== s); // alerts were turned off on that phone
        break;
      }
      if (r >= 200 && r < 300) {
        sent++;
        s.f = 0;
      } else {
        console.log('A phone answered ' + r);
        if ((s.f = (s.f || 0) + 1) > 20) Q.subs = Q.subs.filter(x => x !== s);
      }
    } catch (e) {
      console.log('A message did not go out: ' + e.message);
    }
}
writeFileSync('push-state.json', JSON.stringify(Q));
writeFileSync('push.json', JSON.stringify({ pk: b64(key.pub), made: new Date(NOW).toISOString(), on: Q.subs.map(s => s.id) }));
console.log(
  `Phones: ${Q.subs.length}, ${fresh.length} new. Good now: ${W.now.length}, ${news.length} new. This morning's good bets: ${W.top.length}. Sent ${sent}.`,
);
