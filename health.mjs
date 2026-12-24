// Notes which parts of the refresh worked, and when each last did, so the page can say so when something is stuck.
// STEPS is what GitHub knows about the steps before this one. Writes health.json.
import { appendFileSync, writeFileSync } from 'node:fs';
import { NOW, read } from './shared.mjs';
const NAMES = {
    odds: 'Sportsbook odds and expert picks',
    players: 'Injuries, rosters and weather',
    epl: 'Premier League history',
    model: 'Team ratings',
    props: 'Game and player projections',
    lines: 'Past closing lines',
    train: 'Weekly retraining',
    paper: 'Claude’s $100 bets',
    grade: 'Grading our picks',
  },
  old = read('health.json', { parts: {} }),
  S = JSON.parse(process.env.STEPS || '{}'),
  now = new Date(NOW).toISOString(),
  D = read('data.json', { stamps: {} }),
  out = {
    made: now,
    parts: {},
    odds:
      Object.values(D.stamps)
        .map(s => s[1])
        .sort()[0] || null,
    extras: read('extras.json', {}).made || null,
  };
for (const k in NAMES) {
  const o = S[k]?.outcome,
    was = old.parts[k] || {};
  out.parts[k] = {
    n: NAMES[k],
    ok: o === 'success' || (o === 'skipped' && was.ok !== false) || (!o && was.ok !== false),
    at: o === 'success' ? now : was.at || null,
  };
  if (k === 'train' && out.parts[k].ok)
    out.parts[k].at = new Date(read('props/training.json', { at: 0 }).at * 1000).toISOString();
  if (!out.parts[k].ok) out.parts[k].since = was.since || now;
}
writeFileSync('health.json', JSON.stringify(out));
const bad = Object.values(out.parts).filter(p => !p.ok);
console.log(bad.length ? 'NOT WORKING: ' + bad.map(p => p.n).join(', ') : 'Every part worked');
if (bad.length && process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    '### Not working\n' + bad.map(p => `- ${p.n}, since ${p.since}`).join('\n') + '\n',
  );
