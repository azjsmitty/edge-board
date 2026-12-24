"""Ratings that learn from past closing lines. A final score carries a lot of luck. The last price before a game carries very little, because it already
sums up what everyone knew, so a team's past lines say more about how good it is than its past scores do.
A game's own line is never used to project that game, only the ones before it."""
import json, os, math
import numpy as np
from collections import defaultdict
from statistics import NormalDist
PH = NormalDist(); ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
AB = {'TB': 'TBL', 'LA': 'LAK', 'NJ': 'NJD', 'SJ': 'SJS', 'UTAH': 'UTA', 'MON': 'MTL', 'WAS': 'WSH', 'CLB': 'CBJ', 'NAS': 'NSH', 'VEG': 'VGK', 'CAL': 'CGY', 'WIN': 'WPG'}
HOCKEY = 2.45  # goals: how widely final margins spread, used to turn a moneyline into an expected margin
dec = lambda o: 1 + o / 100 if o > 0 else 1 + 100 / -o
def goals(a, h):
    if a is None or h is None or abs(a) < 100 or abs(h) < 100: return np.nan
    p, q = 1 / dec(a), 1 / dec(h)
    if not .99 < p + q < 1.12: return np.nan  # another kind of bet was filed under the same name
    return HOCKEY * PH.inv_cdf(min(.97, max(.03, p / (p + q))))
def past(sp, d, extra=None):
    """The closing margin (away minus home) and total for each finished game in d, from props/past-lines.json and extra rows."""
    R = list(extra or [])
    try: R += json.load(open(os.path.join(ROOT, 'props', 'past-lines.json'))).get(sp, [])
    except Exception: pass
    by, near = {}, defaultdict(list)
    for r in R:
        i, day, a, h, aa, hh, s, t, ma, mh = r; v = (goals(ma, mh) if sp == 'NHL' else np.nan if s is None else float(s), np.nan if not t else float(t))
        if sp == 'NHL': near[(AB.get(aa, aa), AB.get(hh, hh))].append((day, v))
        else: by[int(i)] = v; near[(int(a), int(h))].append((day, v))
    L, T = np.full(len(d), np.nan), np.full(len(d), np.nan); gid = d.gid if 'gid' in d else [0] * len(d)
    num = lambda s: int(str(s)[:10].replace('-', ''))
    for k, (g, dt, a, h, hs) in enumerate(zip(gid, d.date, d.a, d.h, d.hs)):
        if hs != hs: continue
        v = by.get(int(g)) if g and g == g else None
        if v is None: v = next((v for day, v in near.get((a, h) if sp == 'NHL' else (int(a), int(h)), []) if abs(int(day) - num(dt)) <= 1), None)
        if v: L[k], T[k] = v
    return L, T
def lrate(d, L, TL, k, w, hfa, mu, carry, b, ks, cap):
    O = defaultdict(float); V = defaultdict(float); C = defaultdict(int); cs = None; M = np.empty(len(d)); T = np.empty(len(d))
    for i, (s, h, a, hs, as_, n, l, t) in enumerate(zip(d.season, d.h, d.a, d.hs, d.as_, d.n, L, TL)):
        if s != cs:
            for D_ in (O, V):
                for q in D_: D_[q] *= carry
            C.clear(); cs = s
        f = 0 if n else hfa / 2; ph = mu + O[h] - V[a] + f; pa = mu + O[a] - V[h] - f; M[i] = pa - ph; T[i] = pa + ph
        if hs != hs: continue  # still to be played
        rh = min(cap, max(-cap, hs - ph)); ra = min(cap, max(-cap, as_ - pa))
        if l == l:
            if t != t: t = pa + ph
            eh = (1 - w) * ((t - l) / 2 - ph) + w * rh; ea = (1 - w) * ((t + l) / 2 - pa) + w * ra; kk = k
        else: eh, ea, kk = rh, ra, ks
        kh = min(kk * (1 + b / (1 + C[h])), .5); ka = min(kk * (1 + b / (1 + C[a])), .5)
        O[h] += kh * eh; V[a] -= ka * eh; O[a] += ka * ea; V[h] -= kh * ea; C[h] += 1; C[a] += 1
    return M, T
