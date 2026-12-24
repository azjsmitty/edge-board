"""Fits the player models. Run every week by retrain.py, or by hand: python train.py <folder of season files> <nfl games.csv>. Writes props-model.json.
The test numbers come from a separate fit that never saw the test seasons."""
import sys, json, glob
from common import *
from sklearn.linear_model import PoissonRegressor
R, GAMES = sys.argv[1], sys.argv[2]; fs = lambda p: sorted(glob.glob(f'{R}/{p}_20??.csv'))
def fit(X, y):
    m, s = X.mean(), X.std().replace(0, 1); g = PoissonRegressor(alpha=1e-3, max_iter=1000, tol=1e-6).fit(((X - m) / s).to_numpy(), y)
    return dict(f=list(X.columns), m=[round(float(v), 6) for v in m], s=[round(float(v), 6) for v in s], w=[round(float(v), 6) for v in g.coef_], b=round(float(g.intercept_), 6))
last = lambda p: int(fs(p)[-1][-8:-4]) - 1  # test on last season and this one
DATA = {'NFL': (lambda: nfl_build(nfl_load(fs('nflp'), GAMES)), last('nflp')), 'NBA': (lambda: nba_build(nba_load(fs('nbap'))), last('nbap')), 'NHL': (lambda: nhl_build(nhl_load(fs('nhlp'))), last('nhlp'))}
BASE = {'NFL': 25, 'NBA': 35, 'NHL': 50}; out = {}
ONLY = sys.argv[3:]; out = json.load(open('props-model.json')) if ONLY else out
for sp, (load, cut) in DATA.items():
    if ONLY and sp not in ONLY: continue
    F = load(); fx, SEL = SPORT[sp]; out[sp] = {}; F.to_pickle(f'/tmp/{sp}.pkl')
    for s, sel in SEL.items():
        d = F[sel(F)]
        if s in ('pyd', 'ptd', 'cmp', 'att'): d = d[d.y_att >= 8]
        tr, te = d[d.season < cut], d[d.season >= cut]; mu = predict(fit(fx(tr, s), tr['y_' + s]), fx(te, s)); y = te['y_' + s].to_numpy(); v = float(max(1.02, ((y - mu) ** 2).sum() / mu.sum()))
        cal = {}; 
        for k in (.5, .7, .85, 1, 1.2, 1.45, 1.8):
            for ln in np.unique(np.floor(mu * k)):
                i = np.floor(mu * k) == ln; p = over(mu[i], ln + .5, v); hit = y[i] > ln + .5; q = np.where(p >= .5, p, 1 - p); h = np.where(p >= .5, hit, ~hit)
                for a, b in ((.5, .6), (.6, .7), (.7, .8), (.8, .9)):
                    j = (q >= a) & (q < b); c = cal.setdefault(a, [0, 0, 0]); c[0] += j.sum(); c[1] += q[j].sum(); c[2] += h[j].sum()
        M = fit(fx(d, s), d['y_' + s]); M.update(v=round(v, 3), test=dict(n=len(te), miss=round(float(np.abs(y - mu).mean()), 3), avg=round(float(np.abs(y - te[f'{s}_{BASE[sp]}']).mean()), 3), bias=round(float((mu - y).mean()), 3), cal=[[int(c[0]), round(float(c[1] / max(c[0], 1)), 3), round(float(c[2] / max(c[0], 1)), 3)] for c in cal.values()]))
        out[sp][s] = M; print(sp, s, M['v'], M['test'], flush=True)
json.dump(out, open('props-model.json', 'w')); print('saved')
