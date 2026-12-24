const fs = require('fs');
const E = require(process.argv[2] || require('path').join(__dirname, '../../engine.js'));
const all = JSON.parse(fs.readFileSync('cfb.json', 'utf8'));
const US = /./,
  dec = o => (o > 0 ? 1 + o / 100 : 1 + 100 / -o);
const names = [...new Set(all.flatMap(o => Object.keys(o[4])))];
const R = [];
for (const o of all) {
  const bk = Object.keys(o[4]);
  if (bk.length < 4) continue;
  const g = {
    id: o[0],
    sp: 'College football',
    a: 'A',
    h: 'H',
    an: 'A',
    hn: 'H',
    k: 'x',
    ats: [0, 0],
    ou: [0, 0],
    win: [0, 0],
    spread: bk.map(b => o[4][b].s || null),
    total: bk.map(b => o[4][b].t || null),
    ml: bk.map(b => o[4][b].m || null),
  };
  const D = { games: [g], splits: [], backs: [] };
  E.prepare(D);
  for (const b of E.bets(D)) {
    if (!(b.n >= 4)) continue;
    const a = o[2],
      h = o[3];
    const m =
      b.m === 'total' ? (b.side ? b.line - a - h : a + h - b.line) : (b.side ? h - a : a - h) + (b.m === 'spread' ? b.line : 0);
    R.push({
      y: o[1],
      m: b.m,
      ev: b.ev,
      q: b.q,
      odds: b.odds,
      off: E.offLine(b),
      n: b.n,
      bk: bk[b.book],
      pl: m > 0 ? dec(b.odds) - 1 : m < 0 ? -1 : 0,
      w: m > 0 ? 1 : 0,
      p: m === 0 ? 1 : 0,
      win: b.win,
      push: b.push,
      gap: b.gap,
    });
  }
}
fs.writeFileSync('bets.json', JSON.stringify(R));
const st = L => {
  const n = L.length;
  if (!n) return '0';
  const r = L.reduce((s, x) => s + x.pl, 0) / n,
    sd = Math.sqrt(L.reduce((s, x) => s + (x.pl - r) ** 2, 0) / n / n);
  return `n ${n} ROI ${(r * 100).toFixed(1)}% ±${(sd * 100).toFixed(1)} said ${((L.reduce((s, x) => s + x.ev, 0) / n) * 100).toFixed(1)}% win ${((L.reduce((s, x) => s + x.w, 0) / Math.max(1, n - L.reduce((s, x) => s + x.p, 0))) * 100).toFixed(1)} said ${((L.reduce((s, x) => s + x.q, 0) / n) * 100).toFixed(1)}`;
};
const B = [
  [-1, -0.04],
  [-0.04, -0.02],
  [-0.02, 0],
  [0, 0.005],
  [0.005, 0.01],
  [0.01, 0.02],
  [0.02, 0.03],
  [0.03, 0.05],
  [0.05, 0.1],
  [0.1, 9],
];
for (const m of ['spread', 'total', 'ml', 'all'])
  for (const off of [false, true]) {
    console.log('##', m, off ? 'FAR FROM OTHERS' : 'normal');
    for (const [a, b] of B)
      console.log(`  ev ${a}..${b}`, st(R.filter(x => (m === 'all' || x.m === m) && x.off === off && x.ev >= a && x.ev < b)));
  }
console.log('all ev>0 normal by odds');
for (const [a, b] of [
  [-9999, -300],
  [-300, -150],
  [-150, 100],
  [100, 200],
  [200, 500],
  [500, 9999],
])
  console.log(a, b, st(R.filter(x => x.ev > 0 && !x.off && x.odds >= a && x.odds < b)));
console.log('by era');
for (const [a, b] of [
  [2006, 2010],
  [2011, 2014],
  [2015, 2019],
  [2021, 2026],
])
  console.log(a, b, st(R.filter(x => x.ev > 0 && !x.off && x.y >= a && x.y <= b)));
console.log('excluding exchange/sharp books as the bet');
console.log(st(R.filter(x => x.ev > 0 && !x.off && !/MATCHBOOK|PINNACLE/.test(x.bk))));
console.log('==== RETAIL ONLY, normal');
const Q = R.filter(x => !x.off && !/MATCHBOOK|PINNACLE/.test(x.bk));
for (const m of ['spread', 'total', 'ml', 'all'])
  for (const [a, b] of [
    [-1, -0.02],
    [-0.02, 0],
    [0, 0.01],
    [0.01, 0.02],
    [0.02, 0.03],
    [0.03, 0.05],
    [0.05, 0.12],
    [0.12, 9],
  ])
    console.log(m, a, b, st(Q.filter(x => (m === 'all' || x.m === m) && x.ev >= a && x.ev < b)));
