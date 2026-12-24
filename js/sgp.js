// Same-game parlays: the chance that several bets in one game all win.
// How strongly bets move together was measured on past box scores (tests/history/sgp.py): NFL 2019 to 2024, NBA 2021 to 2025, then checked on seasons left out.
// self: one player's own stats. mate and opp: a teammate or an opponent. m: his team beating the spread. t: the game going over its total.
const MOVE = {
  NFL: {
    self: {
      'pyd ptd': 0.403,
      'pyd cmp': 0.673,
      'pyd att': 0.572,
      'pyd ryd': -0.015,
      'pyd td': 0.048,
      'ptd cmp': 0.292,
      'ptd att': 0.148,
      'ptd td': -0.12,
      'cmp att': 0.74,
      'cmp ryd': 0.021,
      'cmp td': -0.001,
      'att ryd': 0.061,
      'att td': -0.067,
      'ryd carries': 0.687,
      'ryd rcy': -0.005,
      'ryd rec': 0.018,
      'ryd td': 0.333,
      'ryd rry': 0.81,
      'carries rcy': 0.043,
      'carries rec': 0.08,
      'carries td': 0.327,
      'carries rry': 0.63,
      'rcy rec': 0.753,
      'rcy td': 0.316,
      'rcy rry': 0.912,
      'rec td': 0.27,
      'rec rry': 0.64,
      'td rry': 0.402,
    },
    mate: {
      'pyd ryd': -0.119,
      'pyd carries': -0.016,
      'pyd rcy': 0.351,
      'pyd rec': 0.281,
      'pyd td': 0.148,
      'pyd rry': 0.269,
      'ptd ryd': 0.015,
      'ptd carries': 0.018,
      'ptd rcy': 0.145,
      'ptd rec': 0.08,
      'ptd td': 0.268,
      'ptd rry': 0.147,
      'cmp ryd': -0.124,
      'cmp carries': -0.041,
      'cmp rcy': 0.269,
      'cmp rec': 0.377,
      'cmp td': 0.073,
      'cmp rry': 0.182,
      'att ryd': -0.195,
      'att carries': -0.145,
      'att rcy': 0.224,
      'att rec': 0.32,
      'att td': 0.008,
      'att rry': 0.119,
      'ryd ryd': 0.011,
      'ryd carries': 0.041,
      'ryd rcy': -0.048,
      'ryd rec': -0.051,
      'ryd td': -0.006,
      'ryd rry': -0.026,
      'carries carries': 0.022,
      'carries rcy': -0.002,
      'carries rec': -0.03,
      'carries td': -0.002,
      'carries rry': 0.005,
      'rcy rcy': -0.004,
      'rcy rec': 0.013,
      'rcy td': 0.032,
      'rcy rry': -0.03,
      'rec rec': 0.051,
      'rec td': -0.01,
      'rec rry': -0.011,
      'td td': -0.055,
      'td rry': 0.015,
      'rry rry': -0.039,
    },
    opp: {
      'pyd pyd': 0.088,
      'pyd ptd': 0.127,
      'pyd cmp': 0.013,
      'pyd att': 0.004,
      'pyd ryd': -0.011,
      'pyd carries': -0.01,
      'pyd rcy': 0.03,
      'pyd rec': 0.001,
      'pyd td': 0.065,
      'pyd rry': 0.037,
      'ptd ptd': 0.122,
      'ptd cmp': 0.144,
      'ptd att': 0.137,
      'ptd ryd': -0.01,
      'ptd carries': -0.027,
      'ptd rcy': 0.06,
      'ptd rec': 0.055,
      'ptd td': 0.057,
      'ptd rry': 0.037,
      'cmp cmp': -0.084,
      'cmp att': -0.078,
      'cmp ryd': -0.012,
      'cmp carries': -0.01,
      'cmp rcy': 0.002,
      'cmp rec': -0.047,
      'cmp td': 0.073,
      'cmp rry': 0.022,
      'att att': -0.073,
      'att ryd': 0.049,
      'att carries': 0.034,
      'att rcy': -0.006,
      'att rec': -0.045,
      'att td': 0.111,
      'att rry': 0.039,
      'ryd ryd': -0.102,
      'ryd carries': -0.136,
      'ryd rcy': -0.014,
      'ryd rec': 0.016,
      'ryd td': -0.056,
      'ryd rry': -0.049,
      'carries carries': -0.195,
      'carries rcy': -0.001,
      'carries rec': -0.005,
      'carries td': -0.053,
      'carries rry': -0.063,
      'rcy rcy': 0.009,
      'rcy rec': 0.008,
      'rcy td': 0.042,
      'rcy rry': 0.004,
      'rec rec': -0.014,
      'rec td': 0.038,
      'rec rry': 0.02,
      'td td': -0.003,
      'td rry': 0.012,
      'rry rry': -0.007,
    },
    m: {
      pyd: 0.068,
      ptd: 0.226,
      cmp: -0.07,
      att: -0.235,
      ryd: 0.24,
      carries: 0.283,
      rcy: 0.015,
      rec: -0.048,
      td: 0.197,
      rry: 0.122,
    },
    t: {
      pyd: 0.323,
      ptd: 0.442,
      cmp: 0.178,
      att: 0.116,
      ryd: 0.021,
      carries: -0.0,
      rcy: 0.159,
      rec: 0.093,
      td: 0.239,
      rry: 0.123,
    },
  },
  NBA: {
    self: {
      'pts reb': 0.282,
      'pts ast': 0.128,
      'pts tpm': 0.718,
      'pts stl': 0.131,
      'pts blk': 0.105,
      'pts pra': 0.907,
      'pts pr': 0.942,
      'pts pa': 0.956,
      'pts ra': 0.259,
      'reb ast': 0.167,
      'reb tpm': 0.099,
      'reb stl': 0.076,
      'reb blk': 0.175,
      'reb pra': 0.595,
      'reb pr': 0.607,
      'reb pa': 0.28,
      'reb ra': 0.848,
      'ast tpm': 0.078,
      'ast stl': 0.123,
      'ast blk': 0.079,
      'ast pra': 0.433,
      'ast pr': 0.165,
      'ast pa': 0.432,
      'ast ra': 0.754,
      'tpm stl': 0.069,
      'tpm blk': 0.028,
      'tpm pra': 0.619,
      'tpm pr': 0.659,
      'tpm pa': 0.678,
      'tpm ra': 0.083,
      'stl blk': 0.048,
      'stl pra': 0.149,
      'stl pr': 0.13,
      'stl pa': 0.148,
      'stl ra': 0.104,
      'blk pra': 0.153,
      'blk pr': 0.148,
      'blk pa': 0.106,
      'blk ra': 0.158,
      'pra pr': 0.964,
      'pra pa': 0.947,
      'pra ra': 0.653,
      'pr pa': 0.914,
      'pr ra': 0.519,
      'pa ra': 0.438,
    },
    mate: {
      'pts pts': -0.028,
      'pts reb': 0.016,
      'pts ast': 0.084,
      'pts tpm': -0.023,
      'pts stl': 0.003,
      'pts blk': 0.011,
      'pts pra': -0.002,
      'pts pr': -0.02,
      'pts pa': -0.008,
      'pts ra': 0.055,
      'reb reb': -0.01,
      'reb ast': 0.01,
      'reb tpm': 0.006,
      'reb stl': -0.009,
      'reb blk': 0.015,
      'reb pra': 0.013,
      'reb pr': 0.012,
      'reb pa': 0.017,
      'reb ra': -0.005,
      'ast ast': -0.033,
      'ast tpm': 0.08,
      'ast stl': 0.006,
      'ast blk': 0.019,
      'ast pra': 0.062,
      'ast pr': 0.071,
      'ast pa': 0.074,
      'ast ra': -0.01,
      'tpm tpm': -0.007,
      'tpm stl': -0.006,
      'tpm blk': 0.011,
      'tpm pra': 0.003,
      'tpm pr': -0.022,
      'tpm pa': -0.002,
      'tpm ra': 0.046,
      'stl stl': -0.001,
      'stl blk': -0.009,
      'stl pra': 0.003,
      'stl pr': -0.001,
      'stl pa': 0.004,
      'stl ra': -0.005,
      'blk blk': 0.008,
      'blk pra': 0.017,
      'blk pr': 0.013,
      'blk pa': 0.012,
      'blk ra': 0.024,
      'pra pra': 0.017,
      'pra pr': 0.004,
      'pra pa': 0.014,
      'pra ra': 0.042,
      'pr pr': -0.012,
      'pr pa': -0.001,
      'pr ra': 0.047,
      'pa pa': 0.009,
      'pa ra': 0.052,
      'ra ra': -0.01,
    },
    opp: {
      'pts pts': 0.024,
      'pts reb': -0.012,
      'pts ast': 0.01,
      'pts tpm': 0.01,
      'pts stl': -0.009,
      'pts blk': -0.012,
      'pts pra': 0.018,
      'pts pr': 0.018,
      'pts pa': 0.025,
      'pts ra': -0.005,
      'reb reb': 0.02,
      'reb ast': -0.01,
      'reb tpm': -0.017,
      'reb stl': 0.01,
      'reb blk': 0.017,
      'reb pra': -0.003,
      'reb pr': -0.002,
      'reb pa': -0.017,
      'reb ra': 0.005,
      'ast ast': 0.007,
      'ast tpm': 0.007,
      'ast stl': -0.006,
      'ast blk': -0.017,
      'ast pra': 0.006,
      'ast pr': 0.003,
      'ast pa': 0.016,
      'ast ra': -0.015,
      'tpm tpm': 0.003,
      'tpm stl': -0.002,
      'tpm blk': -0.019,
      'tpm pra': 0.001,
      'tpm pr': 0.001,
      'tpm pa': 0.009,
      'tpm ra': -0.01,
      'stl stl': -0.004,
      'stl blk': 0.003,
      'stl pra': -0.005,
      'stl pr': -0.005,
      'stl pa': -0.011,
      'stl ra': 0.009,
      'blk blk': 0.006,
      'blk pra': -0.005,
      'blk pr': -0.007,
      'blk pa': -0.018,
      'blk ra': 0.0,
      'pra pra': 0.014,
      'pra pr': 0.014,
      'pra pa': 0.017,
      'pra ra': -0.006,
      'pr pr': 0.015,
      'pr pa': 0.016,
      'pr ra': -0.001,
      'pa pa': 0.027,
      'pa ra': -0.009,
      'ra ra': -0.011,
    },
    m: { pts: 0.129, reb: 0.094, ast: 0.128, tpm: 0.138, stl: 0.058, blk: 0.078, pra: 0.16, pr: 0.137, pa: 0.154, ra: 0.142 },
    t: { pts: 0.155, reb: -0.061, ast: 0.132, tpm: 0.134, stl: -0.003, blk: -0.046, pra: 0.131, pr: 0.107, pa: 0.183, ra: 0.015 },
  },
};
const Zinv = p => {
  // the point on a bell curve with p of it below
  p = Math.min(0.9995, Math.max(0.0005, p));
  const f = t => t - (2.515517 + 0.802853 * t + 0.010328 * t * t) / (1 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t ** 3);
  return p < 0.5 ? -f(Math.sqrt(-2 * Math.log(p))) : f(Math.sqrt(-2 * Math.log(1 - p)));
};
const pairOf = (T, a, b) => T?.[a + ' ' + b] ?? T?.[b + ' ' + a] ?? 0;
const jointMemo = new Map();
// L is one game's bets. Each one hangs on a hidden number: the final margin, the total, or one player's stat.
function joint(L) {
  if (L.length < 2) return L[0]?.q ?? 1;
  if (L.some(b => b.side === 2 && b.m !== 'prop')) return null; // a draw is not one end of a margin
  const key = L.map(b => bare(b) + b.line + b.q.toFixed(4)).join('~');
  if (jointMemo.has(key)) return jointMemo.get(key);
  const V = [],
    at = k => V.findIndex(v => v.k === k),
    C = MOVE[L[0].g.sp],
    legs = L.map(b => {
      const s = b.m === 'prop' ? (b.prop.k === 'ftd' ? 'td' : b.prop.k) : '',
        k = b.m === 'total' ? 'T' : b.m === 'prop' ? b.pid + s : 'M';
      if (at(k) < 0) V.push({ k, s, pid: b.pid, home: b.row?.[2] });
      const up = b.m === 'spread' || b.m === 'ml' ? b.side === 1 : b.side === 0;
      return { v: at(k), up, z: Zinv(b.q) };
    }),
    rho = (a, b) => {
      if (!a.s && !b.s) return 0;
      if (!a.s) return rho(b, a);
      if (b.k === 'T') return C?.t[a.s] ?? 0;
      if (b.k === 'M') return (C?.m[a.s] ?? 0) * (a.home ? 1 : -1);
      return pairOf(a.pid === b.pid ? C?.self : a.home === b.home ? C?.mate : C?.opp, a.s, b.s);
    };
  const n = V.length;
  let G = null;
  for (let f = 1; !G; f *= 0.95) {
    // a table built pair by pair may not fit together exactly, so ease it toward zero until it does
    const A = V.map(() => Array(n).fill(0));
    G = A;
    for (let i = 0; i < n && G; i++)
      for (let j = 0; j <= i; j++) {
        let s = i === j ? 1 : f * rho(V[i], V[j]);
        for (let k = 0; k < j; k++) s -= A[i][k] * A[j][k];
        if (i === j) {
          if (s <= 1e-6) {
            G = null;
            break;
          }
          A[i][i] = Math.sqrt(s);
        } else A[i][j] = s / A[j][j];
      }
  }
  let seed = 7,
    hit = 0;
  const rnd = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296 || 1e-9;
    },
    N = 40000,
    x = Array(n);
  for (let r = 0; r < N / 2; r++) {
    for (let i = 0; i < n; i++) x[i] = Math.sqrt(-2 * Math.log(rnd())) * Math.cos(6.283185307 * rnd());
    for (const sign of [1, -1])
      hit += legs.every(l => {
        let y = 0;
        for (let k = 0; k <= l.v; k++) y += G[l.v][k] * x[k];
        y *= sign * (l.up ? 1 : -1);
        return y > -l.z;
      });
  }
  const p = hit / N;
  if (jointMemo.size > 200) jointMemo.clear();
  jointMemo.set(key, p);
  return p;
}
// Every bet in a parlay, game by game: {p: chance they all win, apart: what multiplying them would say}
function together(L) {
  const by = new Map();
  for (const b of L) by.set(b.g.id, [...(by.get(b.g.id) || []), b]);
  let p = 1;
  for (const G of by.values()) {
    const x = joint(G);
    if (x == null) return null;
    p *= x;
  }
  return {
    p,
    apart: L.reduce((s, b) => s * b.q, 1),
    rough: [...by.values()].some(G => G.length > 1 && G.some(b => b.m === 'prop') && !MOVE[G[0].g.sp]),
  };
}
