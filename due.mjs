// Decides what a run should do, so credits are spent once a day at most.
// odds: the morning pull (first run after 7:47 AM Denver in winter). free: injuries, rosters, weather and projections. skip: nothing is due yet.
import { readFileSync } from 'node:fs';
const read = f => {
    try {
      return readFileSync(f, 'utf8');
    } catch {
      return '';
    }
  },
  now = new Date(),
  day = now.toISOString().slice(0, 10),
  ev = process.env.EVENT,
  hour = now.getUTCHours() + now.getUTCMinutes() / 60;
const old = () => {
  try {
    return (now - new Date(JSON.parse(read('today.json')).made)) / 6e4;
  } catch {
    return 1e9;
  }
};
const woke = read('wake.txt').trim() === day && read('tried.txt').trim() !== day; // Claude's morning run asks for the odds this way, in case GitHub's timer is late
const mode = woke
  ? 'odds'
  : ev === 'push'
    ? 'free'
    : hour >= 14.75 && read('tried.txt').trim() !== day
      ? 'odds'
      : ev === 'workflow_dispatch'
        ? 'free'
        : old() >= (hour >= 14 || hour < 5 ? 55 : 170)
          ? 'free'
          : 'skip';
console.log('mode=' + mode);
