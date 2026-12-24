// Premier League results with shots and closing odds, six seasons, from football-data.co.uk (free CSV files). Writes epl.json.
import { writeFileSync } from 'node:fs';
import { NOW, read } from './shared.mjs';
const d = new Date(NOW),
  y = d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1,
  old = read('epl.json', { s: {} }),
  out = { made: d.toISOString(), s: old.s };
for (let s = y; s > y - 7; s--) {
  if (s < y && out.s[s]?.length === 380) continue;
  const u = `https://www.football-data.co.uk/mmz4281/${String(s).slice(2)}${String(s + 1).slice(2)}/E0.csv`;
  try {
    const r = await fetch(u, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw Error(r.status);
    const L = (await r.text())
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .filter(Boolean)
        .map(l => l.split(',')),
      H = L[0],
      c = n => H.indexOf(n),
      n = (l, ...k) => {
        for (const x of k) {
          const v = parseFloat(l[c(x)]);
          if (c(x) >= 0 && Number.isFinite(v)) return v;
        }
        return null;
      };
    out.s[s] = L.slice(1)
      .filter(l => l[c('FTHG')] !== '' && l[c('HomeTeam')])
      .map(l => {
        const [a, b, e] = l[c('Date')].split('/');
        return [
          `${e.length === 2 ? '20' + e : e}-${b}-${a}`,
          l[c('HomeTeam')],
          l[c('AwayTeam')],
          n(l, 'FTHG'),
          n(l, 'FTAG'),
          n(l, 'HS'),
          n(l, 'AS'),
          n(l, 'HST'),
          n(l, 'AST'),
          n(l, 'PSCH', 'AvgCH', 'B365CH', 'AvgH', 'B365H'),
          n(l, 'PSCD', 'AvgCD', 'B365CD', 'AvgD', 'B365D'),
          n(l, 'PSCA', 'AvgCA', 'B365CA', 'AvgA', 'B365A'),
        ];
      });
    console.log(s, out.s[s].length);
  } catch (e) {
    console.error('Premier League ' + s + ': ' + e.message);
  }
}
if (Object.keys(out.s).length) writeFileSync('epl.json', JSON.stringify(out));
