// Collects past Kalshi player prices, hour by hour, with how each one ended. Used to test how much weight our own numbers deserve.
// Public data, no account. Writes out/kalshi-props.json.
import { mkdirSync, writeFileSync } from 'node:fs';
const API = 'https://external-api.kalshi.com/trade-api/v2',
  DAYS = +process.env.DAYS || 45,
  NOW = Math.floor(Date.now() / 1000);
const SERIES = {
  NBA: { PTS: 'pts', REB: 'reb', AST: 'ast', '3PT': 'tpm', PRA: 'pra' },
  NFL: { PASSYDS: 'pyd', RSHYDS: 'ryd', RECYDS: 'rcy', REC: 'rec', ANYTD: 'td', PASSTDS: 'ptd', PASSCOMP: 'cmp', PASSATT: 'att', RSHATT: 'car', FIRSTTD: 'ftd' },
};
const wait = ms => new Promise(r => setTimeout(r, ms));
async function get(path) {
  for (let i = 0; i < 6; i++) {
    await wait(i ? 1500 * i : 220);
    try {
      const r = await fetch(API + path, { signal: AbortSignal.timeout(30000) });
      if (r.status === 429 || r.status >= 500) continue;
      if (!r.ok) throw Error(path.slice(0, 80) + ' answered ' + r.status);
      return await r.json();
    } catch (e) {
      if (i === 5 || /answered/.test(e.message)) throw e;
    }
  }
  throw Error('gave up on ' + path.slice(0, 80));
}
const rows = [];
let sample = null;
for (const sp in SERIES)
  for (const [s, stat] of Object.entries(SERIES[sp])) {
    const M = [];
    try {
      let cursor = '';
      for (let i = 0; i < 80; i++) {
        const j = await get(`/markets?series_ticker=KX${sp}${s}&status=settled&limit=1000&min_settled_ts=${NOW - DAYS * 86400}${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`);
        M.push(...(j.markets || []));
        cursor = j.cursor;
        if (!cursor || !j.markets?.length) break;
      }
      sample ??= M[0];
      const by = new Map();
      for (const m of M) {
        const d = m.event_ticker.match(/-(\d\d)([A-Z]{3})(\d\d)([A-Z]+)/);
        if (!d || !/^(yes|no)$/.test(m.result)) continue;
        const day = new Date(`${d[2]} ${d[3]}, 20${d[1]} 15:00:00 UTC`),
          k = +day / 1000;
        if (!by.has(k)) by.set(k, []);
        by.get(k).push([m, d[4]]);
      }
      let kept = 0;
      for (const [t0, L] of by)
        for (let i = 0; i < L.length; i += 100) {
          const part = L.slice(i, i + 100),
            j = await get(`/markets/candlesticks?market_tickers=${part.map(x => x[0].ticker).join()}&start_ts=${t0}&end_ts=${t0 + 14 * 3600}&period_interval=60`);
          const C = new Map((j.markets || []).map(x => [x.market_ticker, x.candlesticks || []]));
          for (const [m, teams] of part) {
            const c = (C.get(m.ticker) || [])
              .map(c => [Math.round((c.end_period_ts - t0) / 3600), +c.yes_bid?.close_dollars, +c.yes_ask?.close_dollars])
              .filter(x => x[1] > 0 && x[2] < 1 && x[2] - x[1] <= 0.08);
            if (!c.length) continue;
            const who = (m.yes_sub_title || m.title).split(':')[0].replace(/ (to|scores|records).*$/i, '').trim(),
              line = m.floor_strike > 0 ? m.floor_strike : +(m.title.match(/([\d.]+)\+/)?.[1] || 1) - 0.5;
            rows.push([sp, stat, new Date(t0 * 1000).toISOString().slice(0, 10), teams, who, line, m.result === 'yes' ? 1 : 0, c.flat()]);
            kept++;
          }
        }
      console.log(`${sp} ${s}: ${M.length} settled, ${kept} with prices`);
    } catch (e) {
      console.error(`${sp} ${s}: ${M.length} settled, ${e.message}`);
    }
  }
mkdirSync('out', { recursive: true });
writeFileSync('out/kalshi-props.json', JSON.stringify({ sample, rows }));
console.log(rows.length, 'rows');
