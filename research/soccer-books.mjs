// Past soccer results with several sportsbooks' prices (football-data.co.uk, free CSV files), to test the value method on soccer.
import { mkdirSync, writeFileSync } from 'node:fs';
mkdirSync('out/soccer', { recursive: true });
for (const lg of ['E0', 'E1', 'E2', 'SP1', 'D1', 'I1', 'F1', 'N1', 'P1', 'SC0'])
  for (let y = 15; y <= 26; y++) {
    const s = `${y}${y + 1}`;
    try {
      const r = await fetch(`https://www.football-data.co.uk/mmz4281/${s}/${lg}.csv`, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw Error(r.status);
      writeFileSync(`out/soccer/${lg}_${s}.csv`, await r.text());
    } catch (e) {
      console.error(lg, s, e.message);
    }
  }
