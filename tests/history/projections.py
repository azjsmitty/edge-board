"""Adds the ratings that learn from past closing lines to the score projections, tests them on the two latest seasons, and writes props/games-model.json.
Needs the archives in HIST (see research/old-lines.mjs for the closing lines). Usage: python3 tests/history/projections.py [write]"""
import os, sys, json, warnings; warnings.filterwarnings('ignore')
HIST = os.environ.get('HIST', '/home/claude/hist/'); HERE = os.path.dirname(os.path.abspath(__file__)); PR = os.path.join(HERE, '..', '..', 'props'); sys.path.insert(0, PR); WRITE = 'write' in sys.argv[1:]
import numpy as np, pandas as pd, math, fetch
fetch.pull = lambda u, n: f'{HIST}raw/{n}'; sys.argv = ['games.py', 'train', '-']; src = open(PR + '/games.py').read(); NS = {'__file__': PR + '/games.py', '__name__': 'lab'}; exec(compile(src[:src.index('if TRAIN:\n    SP =')], 'games', 'exec'), NS)
from lines import lrate, past; soccer = NS['soccer']; F = PR + '/games-model.json'; MOD = json.load(open(F))
def ridge(X, v, i, l=20.): A = X[i]; s = A.std(0); s = np.where(s > 0, s, 1); return np.linalg.solve((A / s).T @ (A / s) + l * np.diag((A.std(0) > 0) * 1.) + 1e-6 * np.eye(A.shape[1]), (A / s).T @ v[i]) / s
G = dict(NBA='NBA', NHL='NHL'); G.update({'College football': 'CFB', 'College basketball': 'CBB'})
def lines_of(sp, d):
    if sp == 'NFL': return d.line.to_numpy(float).copy(), d.tline.to_numpy(float).copy()
    if sp == 'Premier League': return np.array([NS['implied'](*x) for x in zip(d.oa, d.od, d.oh)]).T
    x = [[int(g[0]), int(g[1]), int(g[2]), int(g[3]), g[4], g[5], *g[9:13]] for g in json.load(open(f'{HIST}ol_{G[sp]}.json'))]; L, T = past(sp, d, x)
    if sp == 'College football':
        B = pd.read_csv(HIST + 'cfbfastR-data/betting/csv/cfb_line_odds.csv.gz', low_memory=False); B['lines'] = pd.to_numeric(B.lines, errors='coerce'); t = d.gid.map(B[(B.market_type == 'total') & (B.season >= 2020)].groupby('game_id').lines.median()).to_numpy(float); L = np.where(np.isnan(L), d.line.to_numpy(float), L); T = np.where(np.isnan(T), t, T)
    return L, T
# ranges to try, seasons to learn the settings on, first season held out
CFG = {'NFL': (dict(k=(.05, .5), w=(0, .5), hfa=(1, 3), mu=(21, 25), carry=(.4, 1), b=(0, 3)), (2014, 2024), 2020, 2025, .05, 25, 220), 'NBA': (dict(k=(.05, .5), w=(0, .5), hfa=(1, 3.5), mu=(110, 118), carry=(.3, 1), b=(0, 3)), (2024, 2025), 2024, 2026, .02, 25, 160), 'NHL': (dict(k=(.05, .5), w=(0, .4), hfa=(.1, .6), mu=(2.8, 3.3), carry=(.4, 1), b=(0, 3)), (2025, 2025), 2025, 2026, .02, 5, 160),
       'College football': (dict(k=(.05, .5), w=(0, .5), hfa=(1.5, 4), mu=(25, 31), carry=(.6, 1), b=(0, 3)), (2022, 2024), 2022, 2025, .05, 25, 200), 'College basketball': (dict(k=(.05, .5), w=(0, .5), hfa=(2, 5), mu=(70, 78), carry=(.5, 1), b=(0, 3)), (2026, 2026), 2026, 2027, .05, 25, 60), 'Premier League': (dict(k=(.03, .5), w=(0, .4), hfa=(.1, .6), mu=(1.2, 1.6), carry=(.5, 1), b=(0, 3)), (2020, 2024), 2020, 2025, .03, 5, 200)}
for sp, (R, (a, b), a2, te0, ks, cap, n) in CFG.items():
    d, meta, second = NS['LOAD'][sp](); d = d[d.hs.notna()].reset_index(drop=True); se = d.season.to_numpy(); y = (d.as_ - d.hs).to_numpy(); z = (d.as_ + d.hs).to_numpy(); L, TL = lines_of(sp, d); m = dict(MOD[sp]); old = {k: m[k] for k in ('p', 'wm', 'wt')}; nm = 1 if 'was' not in m else 0
    tr = (se >= a) & (se <= b) & ~np.isnan(L); trT = tr & ~np.isnan(TL); te = (se >= te0) & ~np.isnan(L); rng = np.random.default_rng(3); best = None
    for t in range(n):
        p = {k: float(rng.uniform(*v)) for k, v in R.items()} if t < n / 2 or best is None else {k: float(np.clip(best[1][k] + rng.normal(0, (v[1] - v[0]) * .1), *v)) for k, v in R.items()}; M, T = lrate(d, L, TL, ks=ks, cap=cap, **p); l = np.mean((L - M)[tr] ** 2) + .25 * np.mean((TL - T)[trT] ** 2)
        if best is None or l < best[0]: best = (l, p, M, T)
    lp = {**{k: round(v, 5) for k, v in best[1].items()}, 'ks': ks, 'cap': cap}; M, T = best[2:]; FM, FT, c, _, info = second(d, m['p']); nf = FM.shape[1]; Q0, Z0 = FM @ np.array(old['wm'][:nf]), FT @ np.array(old['wt'][:FT.shape[1]]) + c; X, XT = np.c_[FM, M], np.c_[FT, T - c]; lt = (se >= a2) & (se < te0)
    if sp == 'Premier League': fit = lambda i: (np.array([.5, .5]), np.array([.5, .5]))
    else: fit = lambda i: (ridge(X, L, i & ~np.isnan(L)), ridge(XT, z - c, i) if sp == 'NFL' else ridge(XT, TL - c, i & ~np.isnan(TL) & ~np.isnan(L)))
    wm, wt = fit(lt); P, Z = X @ wm, XT @ wt + c; e = (y - P)[te]; k = te & (y != 0); f = te & (np.abs(P - L) >= 2) & (y != L); won = int(((P[f] > L[f]) == (y[f] > L[f])).sum())
    q = dict(n=int(te.sum()), win=round(float(np.mean((P[k] > 0) == (y[k] > 0))), 3), home=round(float(np.mean(y[k] < 0)), 3), miss=round(float(np.abs(e).mean()), 2), sd=round(float(np.sqrt((e ** 2).mean())), 2), st=round(float(np.sqrt(((z - Z)[te] ** 2).mean())), 2), was=round(float(np.abs((y - Q0)[te]).mean()), 2), years=f'{te0}-{int(se.max())}', book=round(float(np.abs((y - L)[te]).mean()), 2), ours=round(float(np.abs(e).mean()), 2), nb=int(te.sum()))
    if sp in ('NHL', 'Premier League'): q['goals'] = 1
    else: q['ats'] = [won, int(f.sum()) - won]
    if sp == 'Premier League':
        res = np.where(y > 0, 0, np.where(y == 0, 1, 2)); ll = lambda m_, t_: round(float(-np.mean([math.log(max(1e-4, soccer(m_[i], t_[i], 1.09)[res[i]])) for i in np.flatnonzero(te)])), 4); B_ = 1 / d[['oa', 'od', 'oh']].to_numpy(float); B_ /= B_.sum(1, keepdims=True); q.update(ll=ll(P, Z), wasll=ll(Q0, Z0), bookll=round(float(-np.mean(np.log([B_[i][res[i]] for i in np.flatnonzero(te)]))), 4), draw=1.09)
    print(sp, q, 'totals were', round(float(np.sqrt(((z - Z0)[te] ** 2).mean())), 2), 'weights', wm.round(2), wt.round(2), flush=True)
    wm, wt = fit(se >= a2)
    if sp == 'NFL': wt = np.r_[old['wt'][:FT.shape[1]], 0.]  # lines did not improve NFL totals (13.54 against 13.51), so those stay as they were
    m.update(lp=lp, wm=[round(float(v), 5) for v in wm], wt=[round(float(v), 5) for v in wt], test=q); MOD[sp] = m
if WRITE: json.dump(MOD, open(F, 'w'), indent=1)
