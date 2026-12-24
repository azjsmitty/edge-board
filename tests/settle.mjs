// Checks the grading: wins, losses, ties, soccer draws, and football players who are missing from the box score.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const code = resolve('settle.mjs'),
  dir = mkdtempSync(join(tmpdir(), 'settle-'));
process.chdir(dir);
const K = '2026-12-20T13:00-05:00';
writeFileSync(
  'results.json',
  JSON.stringify({
    NFL: { days: { '2026-12-20': [['1', '2', 20, 17, 0]] } },
    'Premier League': { days: { '2026-12-20': [['8', '9', 1, 1, 0]] } },
  }),
);
writeFileSync(
  'stats.json',
  JSON.stringify({
    games: {
      NFL: {
        box: {
          a: { d: '2026-09-10', k: '2026-09-10T20:20-04:00', a: 5, h: 6, r: [] },
          g1: { d: '2026-12-20', k: K, a: 1, h: 2, r: [[1, [[77, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 41, 1, 5]]]] },
        },
      },
      NBA: { box: { n1: { d: '2026-12-20', k: K, a: 1, h: 2, r: [[1, [[5, 1, 30, 22, 8, 4, 2, 100, 3, 1]]]] } } },
    },
  }),
);
const wk = Math.floor((new Date(K) - new Date('2026-09-10T12:00Z')) / (7 * 864e5)) + 1,
  fill = Array.from({ length: 120 }, (_, i) => [
    `p ${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`,
    30,
  ]);
writeFileSync('snaps.json', JSON.stringify({ [wk]: Object.fromEntries([...fill, ['quiet man', 40]]) }));
process.env.SNAPS_FILE = 'snaps.json';
const { settle } = await import(code);
const g = { sp: 'NFL', k: K, A: '1', H: '2', odds: -110, ev: 'g1' },
  T = [
    [{ ...g, m: 'ml', side: 0, line: 0 }, 'W', 90.91],
    [{ ...g, m: 'spread', side: 1, line: 3 }, 'P', 0],
    [{ ...g, m: 'spread', side: 1, line: 2.5 }, 'L', -100],
    [{ ...g, m: 'total', side: 1, line: 37.5, odds: 120 }, 'W', 120],
    [{ sp: 'Premier League', k: K, A: '8', H: '9', odds: 200, m: 'ml', side: 0, line: 0, three: 1 }, 'L', -100],
    [{ sp: 'Premier League', k: K, A: '8', H: '9', odds: 240, m: 'ml', side: 2, line: 0, three: 1 }, 'W', 240],
    [{ ...g, m: 'prop', who: 'Real Guy', pid: 77, stat: 'rry', side: 0, line: 40.5 }, 'W', 90.91],
    [{ ...g, m: 'prop', who: 'Quiet Man', pid: 78, stat: 'rcy', side: 1, line: 10.5 }, 'W', 90.91], // on the field, no stats: the under wins
    [{ ...g, m: 'prop', who: 'Hurt Man', pid: 79, stat: 'rcy', side: 1, line: 10.5 }, 'P', 0], // never played: money back
    [{ ...g, sp: 'NBA', ev: 'n1', m: 'prop', who: 'Hoop', pid: 5, stat: 'stl', side: 0, line: 2.5 }, 'W', 90.91],
    [{ ...g, sp: 'NBA', ev: 'n1', m: 'prop', who: 'Hoop', pid: 5, stat: 'pr', side: 1, line: 29.5 }, 'L', -100],
  ];
let bad = 0;
for (const [b, r, pl] of T) {
  await settle(b);
  if (b.r !== r || b.pl !== pl) {
    bad++;
    console.log('FAIL', JSON.stringify(b), 'wanted', r, pl);
  }
}
console.log(bad ? 'FAILED ' + bad : 'ALL PASS grading');
process.exit(bad ? 1 : 0);
