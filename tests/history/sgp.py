"""How bets in the same game move together: measured on past box scores, then checked on seasons the numbers never saw.
Every pair is turned into the same question a sportsbook asks (did both go over their lines?), with a player's line set near his own recent average."""
import sys, json, numpy as np, pandas as pd
from scipy.stats import norm, multivariate_normal
from scipy.optimize import brentq
R = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/hist/raw/'
def col(d, *names):
    for n in names:
        if n in d: return pd.to_numeric(d[n], errors='coerce').fillna(0)
    raise KeyError(names)
def nfl():
    P = pd.concat([pd.read_csv(f'{R}nflp_{y}.csv', low_memory=False).assign(y=y) for y in range(2019, 2027)])
    P = P[P.season_type == 'REG'] if 'season_type' in P else P
    G = pd.read_csv(R + '../nfldata/data/games.csv', low_memory=False); G = G[G.home_score.notna()]
    g = pd.concat([G.assign(team=G.home_team, m=G.home_score - G.away_score - G.spread_line, t=G.home_score + G.away_score - G.total_line),
                   G.assign(team=G.away_team, m=G.away_score - G.home_score + G.spread_line, t=G.home_score + G.away_score - G.total_line)])[['season', 'week', 'team', 'game_id', 'm', 't']]
    P = P.rename(columns={'recent_team': 'team'}) if 'team' not in P else P
    D = pd.DataFrame(dict(y=P.y, week=P.week, pid=P.player_id, team=P.team, pyd=col(P, 'passing_yards'), ptd=col(P, 'passing_tds'), cmp=col(P, 'completions'), att=col(P, 'attempts'),
        ryd=col(P, 'rushing_yards'), carries=col(P, 'carries'), rcy=col(P, 'receiving_yards'), rec=col(P, 'receptions'), td=col(P, 'rushing_tds') + col(P, 'receiving_tds')))
    D['rry'] = D.ryd + D.rcy
    D = D.merge(g, left_on=['y', 'week', 'team'], right_on=['season', 'week', 'team'])
    return D.rename(columns={'game_id': 'g'}).sort_values(['y', 'week']), dict(pyd=150, ptd=.9, cmp=14, att=22, ryd=25, carries=7, rcy=22, rec=2.2, td=.3, rry=40)
def hoops():
    P = pd.concat([pd.read_csv(f'{R}nbap_{y}.csv', low_memory=False).assign(y=y) for y in range(2022, 2028)])
    P = P[P.season_type.isin([2, 3])]
    S = P.groupby(['y', 'game_id', 'game_date', 'team_id'])[['team_score', 'opponent_team_score']].first().reset_index().sort_values('game_date')
    S['mm'] = S.team_score - S.opponent_team_score; S['tt'] = S.team_score + S.opponent_team_score
    gp = S.groupby(['y', 'team_id'])
    for a, b in (('mm', 'm0'), ('tt', 't0')): S[b] = gp[a].transform(lambda x: x.shift().expanding(5).mean())
    S = S.merge(S[['game_id', 'team_id', 'm0', 't0']], on='game_id', suffixes=('', '_o')); S = S[S.team_id != S.team_id_o]
    S['m'] = S.mm - (S.m0 - S.m0_o); S['t'] = S.tt - (S.t0 + S.t0_o) / 2
    D = pd.DataFrame(dict(y=P.y, d=P.game_date, g=P.game_id, team_id=P.team_id, pid=P.athlete_id, min=col(P, 'minutes'), pts=col(P, 'points'), reb=col(P, 'rebounds'), ast=col(P, 'assists'), tpm=col(P, 'three_point_field_goals_made'), stl=col(P, 'steals'), blk=col(P, 'blocks')))
    D = D[D['min'] > 0]; D['pra'] = D.pts + D.reb + D.ast; D['pr'] = D.pts + D.reb; D['pa'] = D.pts + D.ast; D['ra'] = D.reb + D.ast
    D = D.merge(S[['game_id', 'team_id', 'm', 't']].dropna(), left_on=['g', 'team_id'], right_on=['game_id', 'team_id'])
    return D.rename(columns={'team_id': 'team'}).sort_values('d'), dict(pts=9, reb=4, ast=3, tpm=1.2, stl=.9, blk=.8, pra=16, pr=13, pa=12, ra=7)
def tetra(a, b):
    p, q, j = a.mean(), b.mean(), (a & b).mean(); x, y = norm.ppf(p), norm.ppf(q)
    f = lambda r: multivariate_normal.cdf([x, y], cov=[[1, r], [r, 1]]) - j
    try: return brentq(f, -.98, .98, xtol=1e-3)
    except ValueError: return float('nan')
OUT = {}
for sp, load in (('NFL', nfl), ('NBA', hoops)):
    D, floor = load(); Z = {}
    for s, lo in floor.items():
        r = D.groupby(['y', 'pid'])[s].transform(lambda x: x.shift().rolling(10, min_periods=4).mean())
        line = np.floor(r) + .5 if s in ('pyd', 'ryd', 'rcy', 'rry') else np.round(r * .97 - .0001 + .5) - .5 if s != 'td' else pd.Series(.5, D.index)
        ok = r >= lo; Z[s] = pd.DataFrame(dict(g=D.g, team=D.team, pid=D.pid, y=D.y, o=D[s] > line, m=D.m, t=D.t))[ok]
    last = D.y.max(); cut = last - 1   # the two newest seasons are only for checking
    def pairs(a, b, kind):
        A, B = Z[a], Z[b]; X = A.merge(B[['g', 'team', 'pid', 'o']], on='g', suffixes=('', '2'))
        if kind == 'self': X = X[X.pid == X.pid2]
        elif kind == 'mate': X = X[(X.team == X.team2) & (X.pid != X.pid2)]
        else: X = X[X.team != X.team2]
        return X
    C = {'self': {}, 'mate': {}, 'opp': {}, 'm': {}, 't': {}}; chk = []
    def note(kind, name, a, b, y):
        tr = y < cut; n = int(tr.sum())
        if n < 400: return
        r = tetra(a[tr], b[tr]); k = r * n / (n + 400)   # small samples are pulled toward zero
        C[kind][name] = round(float(k), 3); te = ~tr
        if te.sum() > 150:
            p, q = a[te].mean(), b[te].mean(); j = multivariate_normal.cdf([norm.ppf(p), norm.ppf(q)], cov=[[1, k], [k, 1]])
            chk.append((kind, name, int(te.sum()), round((a[te] & b[te]).mean(), 3), round(j, 3), round(p * q, 3)))
    S = list(floor)
    for i, a in enumerate(S):
        z = Z[a]; note('m', a, z.o, z.m > 0, z.y); note('t', a, z.o, z.t > 0, z.y)
        for b in S[i:]:
            if a != b: x = pairs(a, b, 'self'); note('self', a + ' ' + b, x.o, x.o2, x.y)
            x = pairs(a, b, 'mate'); note('mate', a + ' ' + b, x.o, x.o2, x.y); x = pairs(a, b, 'opp'); note('opp', a + ' ' + b, x.o, x.o2, x.y)
    k = pd.DataFrame(chk, columns=['kind', 'pair', 'n', 'happened', 'ours', 'separate']); w = k.n
    print(f'\n=== {sp}: seasons before {cut} to learn, {cut} and later to check. pairs of bets {len(k)}')
    print(k.assign(e1=(k.happened - k.ours).abs(), e2=(k.happened - k.separate).abs()).groupby('kind').apply(lambda x: pd.Series(dict(pairs=len(x), miss_ours=round(np.average(x.e1, weights=x.n), 4), miss_separate=round(np.average(x.e2, weights=x.n), 4)))))
    k['lift'] = (k.happened / k.separate - 1).abs(); print(k.sort_values('lift', ascending=False).head(14).to_string(index=False))
    OUT[sp] = C
json.dump(OUT, open(sys.argv[2] if len(sys.argv) > 2 else '/tmp/sgp.json', 'w'), separators=(',', ':')); print(len(json.dumps(OUT)))
