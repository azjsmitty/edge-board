// Replays the value method on past soccer matches with several sportsbooks, using the site's own engine.
const fs = require('fs'), path = require('path'), E = require('../engine.js');
const am = d => (d >= 2 ? Math.round((d - 1) * 100) : -Math.round(100 / (d - 1)));
const R = [];
let games = 0;
for (const f of fs.readdirSync('out/soccer')) {
  const L = fs.readFileSync(path.join('out/soccer', f), 'latin1').replace(/^\uFEFF/, '').split(/\r?\n/).map(l => l.split(',')), H = L[0];
  const books = [...new Set(H.filter(h => /^[A-Z0-9]+H$/.test(h) && H.includes(h.slice(0, -1) + 'D') && H.includes(h.slice(0, -1) + 'A')).map(h => h.slice(0, -1)))].filter(b => !/^(FT|HT|Max|Avg|BbMx|BbAv|PSC|B365C|BWC|IWC|WHC|VCC|MaxC|AvgC|H|BFE.*|PC|.*C)$/.test(b));
  for (const l of L.slice(1)) {
    const g = n => +l[H.indexOf(n)], h = g('FTHG'), a = g('FTAG');
    if (!l[2] || !Number.isFinite(h)) continue;
    const ml = books.map(b => { const o = [g(b + 'A'), g(b + 'H'), g(b + 'D')]; return o.every(x => x > 1.01 && x < 200) ? o.map(am) : null; });
    if (ml.filter(Boolean).length < 4) continue;
    games++;
    const G = { id: games, sp: 'Premier League', a: 'A', h: 'H', an: 'A', hn: 'H', k: 'x', ats: [0, 0], ou: [0, 0], win: [0, 0], ml, spread: ml.map(() => null), total: ml.map(() => null) }, D = { games: [G], splits: [], backs: [] };
    E.prepare(D);
    for (const b of E.bets(D)) { const won = b.side === 2 ? a === h : b.side ? h > a : a > h; R.push({ ev: b.ev, q: b.q, off: E.offLine(b), n: b.n, odds: b.odds, bk: books[b.book], won, pl: won ? (b.odds > 0 ? b.odds / 100 : 100 / -b.odds) : -1 }); }
  }
}
const st = L => { const n = L.length; if (!n) return '0'; const r = L.reduce((s, x) => s + x.pl, 0) / n, sd = Math.sqrt(L.reduce((s, x) => s + (x.pl - r) ** 2, 0) / n / n); return `n ${n} ROI ${(r * 100).toFixed(1)}% +-${(sd * 100).toFixed(1)} said ${((L.reduce((s, x) => s + x.ev, 0) / n) * 100).toFixed(1)}% won ${((L.reduce((s, x) => s + x.won, 0) / n) * 100).toFixed(1)} said ${((L.reduce((s, x) => s + x.q, 0) / n) * 100).toFixed(1)}`; };
console.log('matches', games, 'bets', R.length, 'books', [...new Set(R.map(x => x.bk))].join(' '));
for (const off of [false, true]) for (const [a, b] of [[-1, -0.04], [-0.04, -0.02], [-0.02, 0], [0, 0.01], [0.01, 0.02], [0.02, 0.03], [0.03, 0.05], [0.05, 0.1], [0.1, 9]]) console.log(off ? 'far off' : 'normal ', a, b, st(R.filter(x => x.off === off && x.ev >= a && x.ev < b)));
for (const [a, b] of [[-9999, -150], [-150, 150], [150, 300], [300, 400], [400, 9999]]) console.log('good prices, odds', a, b, st(R.filter(x => !x.off && x.ev >= 0.03 && x.odds >= a && x.odds < b)));
console.log('good without Pinnacle as the bet', st(R.filter(x => !x.off && x.ev >= 0.03 && x.bk !== 'PS')));
