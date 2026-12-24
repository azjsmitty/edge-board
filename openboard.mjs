// Runs the page's own thinking (engine.js and js/board.js) without a page, so the grader and the phone alerts can never disagree with the site.
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
export function openBoard(files, extra = []) {
  const c = vm.createContext({ console, setTimeout, AbortSignal, fetch, IN: files });
  for (const f of ['engine.js', 'teams.js', 'js/board.js', ...extra])
    vm.runInContext(readFileSync(f, 'utf8'), c, { filename: f });
  vm.runInContext(
    `D = IN.D; PP = IN.PP; KAL = IN.KAL; MORE = IN.MORE || null; MD = IN.MD; if (IN.LINES) LINES = IN.LINES; if (IN.book) book = IN.book; if (IN.asked) asked = IN.asked;
    if (IN.today?.up) news(IN.today); prepare(D);`,
    c,
  );
  return code => vm.runInContext(code, c);
}
