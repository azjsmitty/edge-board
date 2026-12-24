// Small pieces used by both projection scripts
import { readFileSync } from 'node:fs';
export const DAY = 864e5,
  NOW = Date.now();
export const read = (f, d) => {
  try {
    return JSON.parse(readFileSync(f, 'utf8'));
  } catch {
    return d;
  }
};
// Out means out, unless the game is days away and the listed return date comes first
export const goneFrom = Q => (sp, id, k) => {
  const i = Q.inj[sp]?.[id];
  return (
    !!i &&
    (/reserve|doubtful|suspen|pup|non-football/i.test(i[0]) ||
      (i[0] === 'Out' && !(sp !== 'NFL' && new Date(k) - NOW > 36 * 36e5 && i[3] && i[3] <= k.slice(0, 10))))
  );
};
