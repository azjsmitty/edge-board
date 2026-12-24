"""How much should our own prop numbers count next to Kalshi's price? Joins past Kalshi prices (just before the start) with what our model would
have said, using a model trained only on earlier seasons, and compares every mix. Prints a report."""
import glob, json, os, sys, warnings
warnings.filterwarnings('ignore')
sys.path.insert(0, 'props')
from common import *
from fetch import N, S, key, pull
from sklearn.linear_model import PoissonRegressor

K = json.load(open('out/kalshi-props.json'))['rows']
NOW = pd.Timestamp.now()
fall = NOW.year if NOW.month >= 8 else NOW.year - 1
def fit(X, y):
    m, s = X.mean(), X.std().replace(0, 1)
    g = PoissonRegressor(alpha=1e-3, max_iter=1000, tol=1e-6).fit(((X - m) / s).to_numpy(), y)
    return dict(f=list(X.columns), m=m.tolist(), s=s.tolist(), w=g.coef_.tolist(), b=float(g.intercept_))
gm = pull(N + 'schedules/games.csv', 'games.csv')
G = pd.read_csv(gm, low_memory=False)
start = {r.game_id: pd.Timestamp(f'{r.gameday} {r.gametime}', tz='America/New_York') for r in G[G.season == fall].itertuples() if r.gametime == r.gametime}
nf = [pull(f'{N}stats_player/stats_player_week_{y}.csv', f'nflp_{y}.csv') for y in range(fall - 5, fall + 1)]
nb = [pull(f'{S}espn_nba_player_boxscores/player_box_{y}.csv', f'nbap_{y}.csv') for y in range(fall - 2, fall + 2)]
T = pd.read_csv(nb[-1], usecols=['game_id', 'game_date_time'], low_memory=False).drop_duplicates('game_id').set_index('game_id').game_date_time
want = {}
for i, r in enumerate(K):
    want.setdefault((r[0], {'car': 'carries'}.get(r[1], r[1]), r[2], key(r[4])), []).append(i)
rows = []
for sp, F, cut in (('NFL', nfl_build(nfl_load(nf, gm)), fall), ('NBA', nba_build(nba_load(nb)), fall + 1)):
    fx, SEL = SPORT[sp]
    for s, sel in SEL.items():
        if not any(k[0] == sp and k[1] == s for k in want): continue
        d = F[sel(F)]
        if s in ('pyd', 'ptd', 'cmp', 'att'): d = d[d.y_att >= 8]
        tr, te = d[d.season < cut], d[d.season >= cut]
        M = fit(fx(tr, s), tr['y_' + s]); mt = predict(M, fx(tr, s)); v = float(max(1.02, ((tr['y_' + s] - mt) ** 2).sum() / mt.sum())); mu = predict(M, fx(te, s))
        for r, m in zip(te.itertuples(), mu):
            t0 = start.get(r.game) if sp == 'NFL' else pd.Timestamp(T.get(int(r.game)) if str(r.game).isdigit() else None)
            if t0 is None or t0 is pd.NaT: continue
            t0 = t0.tz_localize('UTC') if t0.tzinfo is None else t0
            day = str(t0.tz_convert('America/New_York').date())
            for i in want.get((sp, s, day, key(r.name)), []):
                _, _, dd, _, who, line, yes, c = K[i]
                base = pd.Timestamp(dd + 'T15:00Z'); q = [c[j:j + 3] for j in range(0, len(c), 3) if base + pd.Timedelta(hours=c[j]) <= t0]
                if not q: continue
                _, bid, ask = q[-1]
                rows.append((sp, s, day, who, line, yes, bid, ask, float(over([m], line, v)[0]), getattr(r, 'y_' + s)))
R = pd.DataFrame(rows, columns='sp s day who line yes bid ask own y'.split()).drop_duplicates(['sp', 's', 'day', 'who', 'line'])
print('joined', len(R), 'agree with box score', ((R.y > R.line) == (R.yes == 1)).mean().round(4), R.day.min(), R.day.max())
R = R[(R.y > R.line) == (R.yes == 1)]
lg = lambda p: np.log(p / (1 - p)); un = lambda x: 1 / (1 + np.exp(-x)); c1 = lambda p: np.clip(p, .015, .985)
R['mid'] = c1((R.bid + R.ask) / 2); R['own'] = c1(R.own); ll = lambda p, y: -(y * np.log(p) + (1 - y) * np.log(1 - p))
W = [0, .1, .2, .3, .4, .5, .6, .8, 1]
def report(n, d):
    if len(d) < 200: return
    e = [ll(un(lg(d.mid) * (1 - w) + lg(d.own) * w), d.yes) for w in W]; best = int(np.argmin([x.mean() for x in e]))
    grp = d.groupby(['day', 'who']).ngroup(); gain = pd.Series(np.asarray(e[0] - e[best])).groupby(grp.to_numpy()).sum(); z = gain.sum() / (gain.std() * np.sqrt(len(gain)) + 1e-9)
    print(f'{n:14} n {len(d):6} players {grp.nunique():5} logloss ' + ' '.join(f'{w}:{x.mean():.4f}' for w, x in zip(W, e)) + f' | best {W[best]} z {z:.1f}')
report('ALL', R)
for sp in ('NFL', 'NBA'):
    report(sp, R[R.sp == sp])
    for s in R[R.sp == sp].s.unique(): report(f'{sp} {s}', R[(R.sp == sp) & (R.s == s)])
fee = lambda c: c + .07 * c * (1 - c)
def play(d, w, lo=.03, gap=.1, lgap=.5, cap=9):
    out = []
    for side in (0, 1):
        x = d.copy(); p = un(lg(x.mid) * (1 - w) + lg(x.own) * w); x['c'] = 1 - x.bid if side else x.ask; x['q'] = 1 - p if side else p; x['win'] = (x.yes == side * -1 + 1).astype(int); x['ev'] = x.q / fee(x.c) - 1
        ok = ((x.own - x.mid).abs() <= gap) & ((lg(x.own) - lg(x.mid)).abs() <= lgap) & x.c.between(.15, .85) & (x.ev >= lo) & (x.ev < cap); out.append(x[ok])
    x = pd.concat(out); x['g'] = x.ev * x.q; x = x.sort_values('g', ascending=False).drop_duplicates(['day', 'who'])
    if len(x) < 20: return f'n {len(x)}'
    pl = np.where(x.win == 1, 1 / fee(x.c) - 1, -1); return f'n {len(x):5} ROI {pl.mean() * 100:6.1f}% +-{pl.std() / np.sqrt(len(x)) * 100:4.1f} said {x.ev.mean() * 100:4.1f}% won {x.win.mean() * 100:.1f} said {x.q.mean() * 100:.1f}'
mid_day = sorted(R.day.unique())[len(R.day.unique()) // 2]
print('--- the bets the page would have shown, best one per player')
for n, d in (('all', R), ('NFL', R[R.sp == 'NFL']), ('NBA', R[R.sp == 'NBA']), ('first half', R[R.day < mid_day]), ('second half', R[R.day >= mid_day])):
    for w in (.2, .3, .5, .7, 1): print(f'{n:12} weight {w}', play(d, w))
print('--- half and half, by how much value it claimed')
for lo, hi in ((.0, .03), (.03, .05), (.05, .08), (.08, .15), (.15, 9)): print(lo, hi, play(R, .5, lo, 1, 9, hi))
print('--- half and half, by size of the disagreement')
for g in (.05, .1, .15, .25): print('gap up to', g, play(R, .5, .03, g, 9))
print('--- is Kalshi itself accurate? middle price against how often it happened')
for a in np.arange(.05, .95, .1): d = R[(R.mid >= a) & (R.mid < a + .1)]; print(f'{a:.2f} n {len(d)} price {d.mid.mean():.3f} ours {d.own.mean():.3f} happened {d.yes.mean():.3f}')
