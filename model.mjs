// Edge board's own projections. Rates every team's scoring and defense from this season's finals (ESPN's public scoreboards,
// no key or credits), adjusts for who is playing and the weather, projects each game on the board, and tests itself on past
// games it had not seen yet. Injuries and trades count through the lineup: tonight's available players against the team's usual ones.
import { writeFileSync } from 'node:fs';
import { DAY, NOW, read, goneFrom } from './shared.mjs';
const BASE = process.env.ESPN_BASE || 'https://site.api.espn.com/apis/site/v2/sports/';
// from: first day of the season (month-day). half: days until a result counts half. pull: games of average added to every team. goals: low scoring
const S = {
  NBA: { p: 'basketball/nba', from: '10-19', half: 60, pull: 10, warm: 150 },
  NFL: { p: 'football/nfl', from: '09-03', half: 150, pull: 3, warm: 80 },
  NHL: { p: 'hockey/nhl', from: '10-01', half: 200, pull: 3, warm: 200, goals: 1 },
  'College football': {
    p: 'football/college-football',
    q: '&groups=80&limit=300',
    from: '08-22',
    half: 60,
    pull: 0.7,
    warm: 350,
  },
  'College basketball': {
    p: 'basketball/mens-college-basketball',
    q: '&groups=50&limit=400',
    from: '11-01',
    half: 60,
    pull: 3.5,
    warm: 900,
  },
  'Premier League': { p: 'soccer/eng.1', from: '08-08', half: 300, pull: 8, warm: 70, goals: 1 },
};
const D = read('data.json', { games: [] }),
  C = read('results.json', {}),
  P = read('model.json', { log: [] }),
  Z = read('stats.json', { games: {}, names: {} }),
  Q = read('today.json', { rosters: {}, inj: {}, up: {} });
const et = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }),
  num = s => s.replace(/-/g, '');
async function pull(sp, day) {
  for (let i = 0; i < 3; i++)
    try {
      const r = await fetch(`${BASE}${S[sp].p}/scoreboard?dates=${num(day)}${S[sp].q || ''}`, {
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) throw Error(r.status);
      return ((await r.json()).events || []).map(e => {
        const c = e.competitions[0],
          T = w => c.competitors.find(x => x.homeAway === w),
          a = T('away'),
          h = T('home');
        return {
          k: e.date,
          type: e.season?.type,
          done: !!e.status?.type?.completed,
          off: /postponed|canceled|cancelled/i.test(e.status?.type?.name || ''),
          neutral: !!c.neutralSite,
          a: a.team,
          h: h.team,
          as: +a.score,
          hs: +h.score,
        };
      });
    } catch (e) {
      if (i === 2) throw Error(`${sp} ${day}: ${e.message}`);
      await new Promise(r => setTimeout(r, 800 * (i + 1)));
    }
}
async function each(list, n, f) {
  let i = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < list.length) await f(list[i++]);
    }),
  );
}

// Team ratings: points scored = league average + own attack - opponent's defense + half the home edge, recent games counting more
function fit(G, now, c) {
  const W = G.map(g => 0.5 ** ((now - g.t) / DAY / c.half)),
    sw = W.reduce((a, b) => a + b, 0);
  let mu = 0,
    home = 0,
    hw = 0;
  G.forEach((g, i) => {
    mu += (W[i] * (g.as + g.hs)) / 2;
    if (!g.n) {
      home += W[i] * (g.hs - g.as);
      hw += W[i];
    }
  });
  mu /= sw;
  home = hw ? home / hw : 0;
  const A = {},
    B = {},
    by = {};
  G.forEach((g, i) => {
    (by[g.a] ??= []).push([i, 0]);
    (by[g.h] ??= []).push([i, 1]);
  });
  for (const t in by) A[t] = B[t] = 0;
  for (let it = 0; it < 25; it++)
    for (const t in by) {
      let x = 0,
        y = 0,
        w = 0;
      for (const [i, h] of by[t]) {
        const g = G[i],
          e = g.n ? 0 : (home / 2) * (h ? 1 : -1),
          o = h ? g.a : g.h,
          us = h ? g.hs : g.as,
          them = h ? g.as : g.hs;
        x += W[i] * (us - mu - e + B[o]);
        y += W[i] * (mu - e + A[o] - them);
        w += W[i];
      }
      A[t] = x / (w + c.pull);
      B[t] = y / (w + c.pull);
    }
  return (a, h, n) => {
    const e = n ? 0 : home / 2;
    return [mu + (A[a] || 0) - (B[h] || 0) - e, mu + (A[h] || 0) - (B[a] || 0) + e];
  };
}
const cdf = z => {
  const t = 1 / (1 + 0.2316419 * Math.abs(z)),
    d = 0.3989423 * Math.exp((-z * z) / 2),
    p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
};
function awayWin(a, h, sd) {
  // low-scoring sports: every score from 0-0 to 14-14
  if (sd) return cdf((a - h) / sd);
  const q = l => {
      const o = [Math.exp(-l)];
      for (let i = 1; i < 15; i++) o.push((o[i - 1] * l) / i);
      return o;
    },
    x = q(Math.max(0.2, a)),
    y = q(Math.max(0.2, h));
  let w = 0,
    t = 0;
  for (let i = 0; i < 15; i++)
    for (let j = 0; j < 15; j++) {
      const p = x[i] * y[j];
      if (i > j) w += p;
      else if (i === j) t += p;
    }
  return [w, t];
}

// What each player is worth. NBA: box score value over a bench player, by minutes. NFL: the quarterback's yards per throw. NHL: the goalie's goals allowed.
function worth(sp, G, now) {
  const pl = {};
  for (const g of G) {
    const w = 0.5 ** ((now - g.t) / DAY / 45);
    for (const [t, L] of [
      [g.a, g.pa],
      [g.h, g.ph],
    ])
      for (const p of L || []) {
        const q = (pl[p[0]] ??= { m: 0, v: 0, w: 0 });
        q.t = t;
        q.last = g.t;
        if (sp === 'NBA') {
          q.m += w * p[2];
          q.v += (w * p[7]) / 10;
          q.w += w;
        } else if (sp === 'NFL') {
          if (p[1] > 0) {
            q.m += w * (p[1] + p[6]);
            q.v += w * (p[3] + 20 * p[4] - 45 * p[5] - p[7] + (p[9] || 0) * 0.5);
            q.w += w;
          }
        } else if (p[1] < 0) {
          q.m += w * p[2];
          q.v += w * p[3];
          q.w += w;
        }
      }
  }
  const one = {
    NBA: id => {
      const q = pl[id];
      return q ? (q.m / (q.w + 0.5)) * ((q.v + 36) / (q.m + 100) - 0.35) : 0;
    },
    NFL: id => {
      const q = pl[id] || { m: 0, v: 0 };
      return (q.v + 80 * 3.8) / (q.m + 80);
    },
    NHL: id => {
      const q = pl[id] || { m: 0, v: 0 };
      return -(q.v + 40) / (q.m + 400);
    },
  }[sp];
  const main = L => {
    let b = null;
    for (const p of L || []) if (sp === 'NFL' ? p[1] > 0 && (!b || p[1] > b[1]) : p[1] < 0 && (!b || p[2] > b[2])) b = p;
    return b?.[0];
  };
  const min = id => {
      const q = pl[id];
      return q ? q.m / (q.w + 0.5) : 0;
    },
    five = ids =>
      [...ids]
        .sort((x, y) => min(y) - min(x))
        .slice(0, 10)
        .reduce((s, id) => s + one(id), 0); // the ten players expected to play most
  return {
    pl,
    one,
    min,
    main,
    team: L => (sp === 'NBA' ? five((L || []).map(p => p[0])) : main(L) ? one(main(L)) : null),
    ids: five,
  };
}
function usual(G, now, c, f) {
  const s = {},
    w = {};
  for (const g of G)
    for (const [t, L] of [
      [g.a, g.pa],
      [g.h, g.ph],
    ]) {
      const v = f(L);
      if (v == null) continue;
      const x = 0.5 ** ((now - g.t) / DAY / c.half);
      s[t] = (s[t] || 0) + x * v;
      w[t] = (w[t] || 0) + x;
    }
  return t => (w[t] ? s[t] / w[t] : null);
}
const gust = w => (w ? Math.max(0, Math.min(12, w[1] - 8)) : 0),
  wet = w => (w && w[2] > 0.05 && (w[4] ?? 100) >= 50 ? 1 : 0);
// Least squares with a starting belief for each weight, so thin data can't swing it: r = [[strength, belief]]
function solve(rows, r) {
  const n = r.length,
    A = r.map((x, i) => r.map((_, j) => rows.reduce((s, [f]) => s + f[i] * f[j], 0) + (i === j ? x[0] : 0))),
    B = r.map((x, i) => rows.reduce((s, [f, y]) => s + f[i] * y, 0) + x[0] * x[1]);
  for (let p = 0; p < n; p++)
    for (let i = 0; i < n; i++)
      if (i !== p) {
        const k = A[i][p] / A[p][p];
        for (let j = 0; j < n; j++) A[i][j] -= k * A[p][j];
        B[i] -= k * B[p];
      }
  return B.map((b, i) => b / A[i][i]);
}
const mul = (f, w) => f.reduce((s, x, i) => s + x * w[i], 0);
const nm = s =>
    String(s || '')
      .toLowerCase()
      .replace(/&/g, 'and')
      .normalize('NFD')
      .replace(/[^a-z0-9 ]/g, '')
      .trim(),
  is = (t, n) =>
    [t.displayName, t.name, t.shortDisplayName, t.location].some(x => nm(x) === nm(n)) ||
    nm(t.displayName).startsWith(nm(n) + ' ') ||
    nm(n).startsWith(nm(t.displayName) + ' ');
const out = { made: new Date(NOW).toISOString(), games: {}, test: {}, log: P.log || [] };

for (const sp of new Set(D.games.map(g => g.sp))) {
  const c = S[sp];
  if (!c) continue;
  try {
    const y = +et(NOW).slice(0, 4),
      start = `${et(NOW).slice(5) >= c.from ? y : y - 1}-${c.from}`,
      X = C[sp]?.start === start ? C[sp] : { start, days: {} };
    C[sp] = X;
    const need = [];
    for (let t = +new Date(start + 'T17:00Z'); et(t) <= et(NOW); t += DAY) if (!X.days[et(t)]) need.push(et(t));
    await each(need, 5, async d => {
      const E = await pull(sp, d),
        ok = E.every(e => e.done || e.off),
        R = E.filter(e => e.done && e.type !== 1 && Number.isFinite(e.as + e.hs)).map(e => [
          e.a.id,
          e.h.id,
          e.as,
          e.hs,
          e.neutral ? 1 : 0,
        ]);
      if (ok && d < et(NOW)) X.days[d] = R;
      else (X.fresh ??= {})[d] = R;
    });
    const cnt = {},
      all = Object.entries({ ...X.days, ...X.fresh })
        .sort((a, b) => (a[0] < b[0] ? -1 : 1))
        .flatMap(([d, R]) => R.map(r => ({ d, t: +new Date(d + 'T23:00Z'), a: r[0], h: r[1], as: r[2], hs: r[3], n: r[4] })));
    delete X.fresh;
    for (const g of all) {
      cnt[g.a] = (cnt[g.a] || 0) + 1;
      cnt[g.h] = (cnt[g.h] || 0) + 1;
    }
    if (sp.startsWith('College')) for (const g of all) for (const s of ['a', 'h']) if (cnt[g[s]] < 4) g[s] = 'small'; // schools from lower divisions are one team
    const box = {};
    for (const b of Object.values(Z.games[sp]?.box || {})) box[[b.d, b.a, b.h]] = b;
    let known = 0;
    for (const g of all) {
      const b = box[[g.d, g.a, g.h]];
      if (b?.r) {
        g.w = b.in ? null : b.w;
        g.l = b.l;
        g.pa = b.r.find(r => r[0] == g.a)?.[1];
        g.ph = b.r.find(r => r[0] == g.h)?.[1];
        known++;
      }
    }
    const line = !!known && known > all.length * 0.9 && !!Q.rosters[sp],
      air = sp === 'NFL' && line; // only when nearly every box score is in
    // Honest test: go through the season day by day, projecting each day from earlier days only
    const T = [];
    let at = 0;
    while (at < all.length) {
      let to = at;
      while (to < all.length && all[to].d === all[at].d) to++;
      if (at >= c.warm * 0.6) {
        const E = all.slice(0, at),
          now = all[at].t,
          f = fit(E, now, c),
          V = line && worth(sp, E, now),
          U = line && usual(E, now, c, V.team);
        for (const g of all.slice(at, to)) {
          const [a, h] = f(g.a, g.h, g.n),
            d = (t, L) => {
              const v = V.team(L),
                u = U(t);
              return v == null || u == null ? 0 : v - u;
            };
          T.push({ at, g, m: a - h, t: a + h, x: line ? d(g.a, g.pa) - d(g.h, g.ph) : 0, y: g.as - g.hs, z: g.as + g.hs });
        }
      }
      at = to;
    }
    const seen = T.filter(x => x.at >= c.warm);
    if (seen.length < 40) {
      console.log(`${sp}: only ${seen.length} test games, so no projections yet`);
      continue;
    }
    const avg = (f, L = seen) => L.reduce((s, x) => s + f(x), 0) / L.length,
      mid = avg(x => x.z, T),
      vm = avg(x => x.m ** 2, T),
      vx = avg(x => x.x ** 2, T),
      vt = avg(x => (x.t - mid) ** 2, T);
    const FM = x => (line ? [x.m, x.x] : [x.m]),
      FT = x => (air ? [1, x.t - mid, gust(x.g.w), wet(x.g.w)] : [1, x.t - mid]),
      RM = [
        [vm * 40, 0.95],
        [vx * 20, 0],
      ].slice(0, line ? 2 : 1),
      RT = [
        [5, 0],
        [vt * 40, 0.5],
        [300, 0],
        [8, 0],
      ].slice(0, air ? 4 : 2);
    const learn = L => [
      solve(
        L.map(x => [FM(x), x.y]),
        RM,
      ),
      solve(
        L.map(x => [FT(x), x.z - mid]),
        RT,
      ),
    ];
    let last = '',
      K;
    for (const x of T)
      if (x.at >= c.warm) {
        if (x.g.d !== last) {
          last = x.g.d;
          K = learn(T.filter(y => y.at < x.at && y.g.t < x.g.t));
        }
        x.pm = mul(FM(x), K[0]);
        x.pt = mid + mul(FT(x), K[1]);
      }
    const [km, kt] = learn(T),
      sd = Math.sqrt(avg(x => (x.y - x.pm) ** 2)),
      st = Math.sqrt(avg(x => (x.z - x.pt) ** 2)),
      dec = seen.filter(x => x.y),
      r1 = x => Math.round(x * 10) / 10;
    // Against DraftKings' closing spread, when the projection was at least 2 points away
    const vs = c.goals ? [] : seen.filter(x => x.g.l && Math.abs(x.pm - x.g.l[0]) >= 2 && x.y !== x.g.l[0]),
      won = vs.filter(x => x.pm > x.g.l[0] === x.y > x.g.l[0]).length,
      cl = c.goals ? [] : seen.filter(x => x.g.l);
    out.test[sp] = {
      n: seen.length,
      win: Math.round((dec.filter(x => x.pm > 0 === x.y > 0).length / dec.length) * 1000) / 1000,
      home: Math.round((dec.filter(x => x.y < 0).length / dec.length) * 1000) / 1000,
      miss: r1(avg(x => Math.abs(x.y - x.pm))),
      sd: +sd.toFixed(2),
      st: +st.toFixed(2),
      ...(line ? { line: 1 } : {}),
      ...(vs.length > 20 ? { ats: [won, vs.length - won], book: r1(avg(x => Math.abs(x.y - x.g.l[0]), cl)) } : {}),
      ...(c.goals ? { goals: 1 } : {}),
    };
    const f = fit(all, NOW, c),
      V = line && worth(sp, all, NOW),
      U = line && usual(all, NOW, c, V.team),
      G = D.games.filter(g => g.sp === sp && new Date(g.k) > NOW),
      UP = {};
    await each([...new Set(G.map(g => g.k.slice(0, 10)))], 4, async d => {
      UP[d] = await pull(sp, d);
    });
    // Who is expected to play
    const gone = (id, k) => goneFrom(Q)(sp, id, k);
    const fresh =
      V &&
      Object.fromEntries(
        all
          .flatMap(g => [
            [g.a, g.pa],
            [g.h, g.ph],
          ])
          .filter(([, L]) => V.main(L))
          .map(([t, L]) => [t, V.main(L)]),
      ); // who started last
    const lineup = (t, u, s) => {
      const R = Q.rosters[sp]?.[t];
      if (!R?.length) return null;
      const ok = R.filter(id => !gone(id, u.k)),
        nick = id => Z.names[id]?.[0] || '';
      if (sp === 'NBA') {
        const o = R.filter(id => gone(id, u.k) && V.min(id) >= 12).sort((x, y) => V.one(y) - V.one(x)),
          nu = ok.filter(id => V.min(id) >= 12 && V.pl[id].t != t).sort((x, y) => V.one(y) - V.one(x));
        return {
          v: V.ids(ok),
          out: o.slice(0, 4).map(nick),
          add: nu.slice(0, 3).map(nick),
          doubt: ok
            .filter(id => Q.inj.NBA?.[id] && V.min(id) >= 20 && Q.inj.NBA[id][0] !== 'Active')
            .slice(0, 3)
            .map(nick),
        };
      }
      const id =
        sp === 'NHL'
          ? u['p' + s]
          : (Q.qb?.[t] || []).find(i => ok.includes(i)) ||
            (ok.includes(+fresh[t])
              ? fresh[t]
              : ok.filter(i => Z.names[i]?.[1] === 'QB').sort((x, y) => (V.pl[y]?.m || 0) - (V.pl[x]?.m || 0))[0]);
      if (!id) return null;
      const out =
        sp === 'NFL'
          ? R.filter(i => gone(i, u.k) && /^(QB|RB|WR|TE)$/.test(Z.names[i]?.[1]) && big[i] > 25)
              .sort((x, y) => big[y] - big[x])
              .slice(0, 4)
              .map(nick)
          : R.filter(i => gone(i, u.k) && big[i] > 15)
              .sort((x, y) => big[y] - big[x])
              .slice(0, 4)
              .map(nick);
      return { v: V.one(id), id: +id, who: nick(id), out, ...(sp === 'NFL' && id != fresh[t] ? { sub: 1 } : {}) };
    };
    const big = {};
    if (V && sp !== 'NBA') {
      const n = {};
      for (const g of all)
        for (const L of [g.pa, g.ph])
          for (const p of L || [])
            if (sp === 'NFL' || p[1] > 0) {
              n[p[0]] = (n[p[0]] || 0) + 1;
              big[p[0]] = (big[p[0]] || 0) + (sp === 'NFL' ? p[3] * 0.3 + (p[9] || 0) + (p[12] || 0) : p[1] / 60);
            }
      for (const i in big) big[i] /= n[i];
    }
    let hit = 0;
    for (const g of G) {
      const e = UP[g.k.slice(0, 10)].find(e => (is(e.a, g.an) && is(e.h, g.hn)) || (is(e.a, g.hn) && is(e.h, g.an) && e.neutral));
      if (!e) continue;
      const flip = !is(e.a, g.an),
        A = (flip ? e.h : e.a).id,
        H = (flip ? e.a : e.h).id;
      if (Math.min(cnt[A] || 0, cnt[H] || 0) < 5) continue;
      const [ra, rh] = f(A, H, e.neutral),
        u = (Q.up[sp] || []).find(u => u.a == A && u.h == H && Math.abs(new Date(u.k) - new Date(g.k)) < DAY / 2),
        la = u && line ? lineup(A, u, 'a') : null,
        lh = u && line ? lineup(H, u, 'h') : null;
      const lift = (l, t) => (l && U(t) != null ? l.v - U(t) : 0),
        x = lift(la, A) - lift(lh, H),
        sky = u && !u.in ? u.w : null,
        X1 = { m: ra - rh, x, t: ra + rh, g: { w: sky } },
        m = mul(FM(X1), km),
        t = mid + mul(FT(X1), kt),
        a = Math.max(0.3, (t + m) / 2),
        h = Math.max(0.3, (t - m) / 2),
        w = awayWin(a, h, c.goals ? 0 : sd);
      hit++;
      const why = {
        ...(line ? { s: [+(lift(la, A) * km[1]).toFixed(1), +(lift(lh, H) * km[1]).toFixed(1)] } : {}),
        ...(la ? { a: { ...la, v: undefined } } : {}),
        ...(lh ? { h: { ...lh, v: undefined } } : {}),
        ...(air && sky ? { t: +(gust(sky) * kt[2] + wet(sky) * kt[3]).toFixed(1) } : {}),
      };
      out.games[g.id] = {
        a: +a.toFixed(1),
        h: +h.toFixed(1),
        w: +(c.goals ? (sp === 'NHL' ? w[0] + w[1] / 2 : w[0]) : w).toFixed(3),
        ...(c.goals && sp !== 'NHL' ? { d: +w[1].toFixed(3) } : {}),
        ...(e.neutral ? { n: 1 } : {}),
        ...(line ? { y: why } : {}),
      };
      // Log each game once, on its own day, so the record is made before the game is played
      if (new Date(g.k) - NOW < 20 * 36e5 && !out.log.some(l => l.id === g.id)) {
        const L = g.spread
            .filter(Boolean)
            .map(o => o[0])
            .sort((x, y) => x - y),
          l = L[L.length >> 1] ?? null,
          p = out.games[g.id];
        out.log.push({
          id: g.id,
          sp,
          d: g.k.slice(0, 10),
          A,
          H,
          w: p.w,
          l,
          ...(l != null && !c.goals && Math.abs(p.a - p.h + l) >= 1 ? { s: p.a - p.h + l > 0 ? 0 : 1 } : {}),
        });
      }
    }
    for (const l of out.log)
      if (l.sp === sp && l.r == null) {
        const g = all.find(g => g.d === l.d && ((g.a === l.A && g.h === l.H) || (g.a === l.H && g.h === l.A)));
        if (g) {
          const m = (g.as - g.hs) * (g.a === l.A ? 1 : -1);
          l.r = m === 0 ? 0 : m > 0 === l.w > 0.5 ? 1 : -1;
          if (l.s != null) l.c = Math.sign((m + l.l) * (l.s ? -1 : 1));
        }
      }
    console.log(
      `${sp}: ${all.length} results, ${need.length} days fetched, ${hit} of ${G.length} games projected. Test: ${JSON.stringify(out.test[sp])} weights ${km.map(x => x.toFixed(2))} | ${kt.map(x => x.toFixed(2))}`,
    );
  } catch (e) {
    console.error(`${sp}: ${e.message}`);
    for (const g of D.games) if (g.sp === sp && P.games?.[g.id]) out.games[g.id] = P.games[g.id];
    if (P.test?.[sp]) out.test[sp] = P.test[sp];
  }
}
out.log = out.log.slice(-600);
writeFileSync('results.json', JSON.stringify(C));
writeFileSync('model.json', JSON.stringify(out));
