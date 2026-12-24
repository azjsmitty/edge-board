"""Score projections for every game on the board, from ratings that carry over between seasons.
  python games.py            makes projections (run by the site's refresh after model.mjs; updates model.json)
  python games.py train      re-tunes the ratings that learn from scores (by hand, now and then). Then run tests/history/projections.py,
                             which adds the ratings that learn from past closing lines and sets the final weights
Tuned on older seasons and tested on the two latest, which the tuning never saw. Every number for a game uses earlier games only."""
import json, os, sys, time, re, warnings; warnings.filterwarnings('ignore')
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np, pandas as pd, math
from collections import defaultdict
from fetch import pull, read, ROOT, S, N, key, ts
from lines import lrate, past
TRAIN = len(sys.argv) > 1 and sys.argv[1] == 'train'; NOW = pd.Timestamp.now(tz='UTC'); FALL = NOW.year if NOW.month >= 8 else NOW.year - 1
WIN = FALL + 1  # winter sports are named for the year they end
CF = 'https://raw.githubusercontent.com/sportsdataverse/cfbfastR-data/main/schedules/csv/'
def grab(u, n): return pull(u, n)

def rate(d, p):
    """Attack and defense ratings, nudged after every game by how far off the projection was."""
    nw = p.get('new', 0); O = defaultdict(lambda: -nw); V = defaultdict(lambda: -nw); first = set(d.h[d.season == d.season.iloc[0]]) if nw else (); C = defaultdict(int); cs = None; mu = p['mu']; hf = p['hfa']; M = np.empty(len(d)); T = np.empty(len(d)); K, B, W, cap = p['k'], p['b'], p['w'], p['cap']
    for t in first: O[t] = V[t] = 0.
    for i, (s, h, a, hs, as_, n, hx, ax) in enumerate(zip(d.season, d.h, d.a, d.hs, d.as_, d.n, d.hx, d.ax)):
        if s != cs:
            for t in O: O[t] *= p['carry']
            for t in V: V[t] *= p['carry']
            C.clear(); cs = s
        f = 0 if n else hf / 2; ph = mu + O[h] - V[a] + f; pa = mu + O[a] - V[h] - f; M[i] = pa - ph; T[i] = pa + ph
        if hs != hs: continue  # still to be played
        eh = min(cap, max(-cap, (W * hx + (1 - W) * hs if hx == hx else hs) - ph)); ea = min(cap, max(-cap, (W * ax + (1 - W) * as_ if ax == ax else as_) - pa)); kh = K * (1 + B / (1 + C[h])); ka = K * (1 + B / (1 + C[a]))
        O[h] += kh * eh; V[a] -= ka * eh; O[a] += ka * ea; V[h] -= kh * ea; mu += p['km'] * (eh + ea) / 2; C[h] += 1; C[a] += 1
    return M, T, C
def base(**k):
    d = pd.DataFrame(k)
    for c in ('hx', 'ax'):
        if c not in d: d[c] = np.nan
    return d
def b2b(d):
    last = {}; r = np.zeros((len(d), 2))
    for i, (dt, a, h) in enumerate(zip(pd.to_datetime(d.date), d.a, d.h)):
        for j, t in enumerate((a, h)): r[i, j] = 1. if t in last and (dt - last[t]).days <= 1 else 0
        last[a] = last[h] = dt
    return r
D, Q, X, RES = read('data.json', {'games': []}), read('today.json', {}), read('stats.json', {'names': {}, 'games': {}}), read('results.json', {})
_M = []
def read_model():
    if not _M: _M.append(read('model.json', {'games': {}})['games'])
    return _M[0]
def coming(sp):
    out = []; low = lambda s: re.sub('[^a-z0-9 ]', '', str(s).lower().replace('&', 'and'))
    for g in D['games']:
        if g['sp'] != sp or ts(g['k']) < NOW: continue
        for u in Q.get('up', {}).get(sp, []):
            if abs((ts(u['k']) - ts(g['k'])).total_seconds()) < 43200 and all(low(x) in low(y) or low(y) in low(x) or low(x).split()[-1] == low(y).split()[-1] and sp in ('NFL', 'NBA', 'NHL') for x, y in ((g['an'], u['an']), (g['hn'], u['hn']))): out.append((g, {**u, 'n': (read_model().get(g['id']) or {}).get('n')})); break
    return out
def gone(sp, i, k):
    j = Q.get('inj', {}).get(sp, {}).get(str(i))
    return bool(j) and (bool(re.search('reserve|doubtful|suspen|pup|non-football', j[0], re.I)) or j[0] == 'Out' and not (sp != 'NFL' and (ts(k) - NOW).total_seconds() > 129600 and j[3] and j[3] <= str(k)[:10]))
et = lambda k: str(pd.Timestamp(k).tz_convert('America/New_York').date())
def topup(d, sp, season):  # finals from the last day or two that the archives do not have yet
    have = d[d.season == season]; seen = set(zip(have.date, have.h, have.a)); last = have.date.max() if len(have) else '0'; add = []
    for day, L in (RES.get(sp, {}).get('days') or {}).items():
        if day < str((pd.Timestamp(last) - pd.Timedelta(days=2)).date()) if last != '0' else False: continue
        for a, h, as_, hs, n in L:
            if (day, int(h), int(a)) not in seen: add.append(dict(date=day, season=season, h=int(h), a=int(a), hs=hs, as_=as_, n=n, hx=np.nan, ax=np.nan, gid=0))
    return pd.concat([d, pd.DataFrame(add)], ignore_index=True) if add else d

def nfl():
    G = pd.read_csv(grab(N + 'schedules/games.csv', 'games.csv'), low_memory=False); G = G[G.season >= (2010 if TRAIN else FALL - 6)]; fx = {'LA': 'LAR', 'STL': 'LAR', 'SD': 'LAC', 'OAK': 'LV'}; G = G.replace({'home_team': fx, 'away_team': fx}); up = {int(u['id']): (g, u) for g, u in coming('NFL')}
    G = G[G.home_score.notna() | G.espn.isin(up)].sort_values('gameday', kind='stable'); d = base(date=G.gameday, season=G.season, week=G.week, h=G.home_team, a=G.away_team, hs=G.home_score, as_=G.away_score, n=(G.location == 'Neutral') * 1, line=-G.spread_line, tline=G.total_line, hq=G.home_qb_id, aq=G.away_qb_id, hr=G.home_rest, ar=G.away_rest, wind=G.wind, dome=G.roof.isin(['dome', 'closed']) * 1, eid=G.espn).reset_index(drop=True)
    T = pd.concat([pd.read_csv(grab(f'{N}stats_team/stats_team_week_{y}.csv', f'nflt_{y}.csv')) for y in range(2019 if TRAIN else FALL - 3, FALL + 1)]); T['team'] = T.team.replace(fx); T['e'] = T.passing_epa.fillna(0) + T.rushing_epa.fillna(0); T['p'] = T.passing_epa.fillna(0); T = T.drop_duplicates(['season', 'week', 'team'])
    for s in 'ha':
        j = d[['season', 'week', s]].rename(columns={s: 'team'}).merge(T[['season', 'week', 'team', 'e', 'p']], on=['season', 'week', 'team'], how='left'); d[s + 'e'] = j.e.values; d[s + 'p'] = j.p.values
    pl = pd.read_csv(grab(N + 'players/players.csv', 'players.csv'), usecols=['gsis_id', 'espn_id'], low_memory=False).dropna(); e2g = dict(zip(pl.espn_id.astype(int), pl.gsis_id)); GM = read('model.json', {'games': {}})['games']; meta = {}
    for i, r in enumerate(d.itertuples()):
        if r.hs == r.hs: continue
        g, u = up[int(r.eid)]; y = GM.get(g['id'], {}).get('y', {}); meta[i] = g['id']; w = u.get('w'); d.loc[i, 'wind'] = w[1] if w else np.nan; d.loc[i, 'dome'] = 1 if u.get('in') else 0
        for s, c in (('a', 'aq'), ('h', 'hq')):
            q = e2g.get((y.get(s) or {}).get('id')); d.loc[i, c] = q if q else d.loc[i, c]
    def second(d, p):
        M, TT, C = rate(d, p); e = d.copy(); k = e.he.notna(); e['hs'] = np.where(k, 22.5 + e.he, e.hs); e['as_'] = np.where(k, 22.5 + e.ae, e.as_); ME, TE, _ = rate(e, {**p, 'cap': 25, 'k': .055}); qv, tq = {}, {}; dq = np.zeros((len(d), 2)); qn = np.zeros((len(d), 2)); g_ = lambda D_, k, pr, n0: (D_.get(k, (0, 0))[0] + pr * n0) / (D_.get(k, (0, 0))[1] + n0)
        for i, r in enumerate(d.itertuples()):
            for j, (q, t) in enumerate(((r.aq, r.a), (r.hq, r.h))): v = g_(qv, q, -2.2, 7); dq[i, j] = v - g_(tq, t, 0, 1); qn[i, j] = v
            if r.hs != r.hs: continue
            for q, t, x in ((r.aq, r.a, r.ap), (r.hq, r.h, r.hp)):
                v = g_(qv, q, -2.2, 7)
                if x == x: a, n = qv.get(q, (0, 0)); w = .5 ** (1 / 16); qv[q] = (a * w + x, n * w + 1)
                a, n = tq.get(t, (0, 0)); w = .5 ** (1 / 8); tq[t] = (a * w + v, n * w + 1)
        wind = np.clip(d.wind.fillna(6) - 8, 0, 15) * (1 - d.dome); one = np.ones(len(d))
        return np.c_[M, ME, dq[:, 0] - dq[:, 1], qn[:, 0] - qn[:, 1], np.clip(d.ar - d.hr, -7, 7).fillna(0), one], np.c_[TT - 45, TE - 45, wind, one], 45, C, dict(side=dq, w=2, wind=(wind, 2))
    return d, meta, second
def nba():
    ys = range(2022 if TRAIN else WIN - 2, WIN + 1); T = pd.concat([pd.read_csv(grab(f'{S}espn_nba_team_boxscores/team_box_{y}.csv', f'nbat_{y}.csv'), low_memory=False) for y in ys]); T = T[T.season_type.isin([2, 3]) & (T.team_id <= 30) & (T.opponent_team_id <= 30)]
    xp = lambda q: 2 * (q.field_goals_made - q.three_point_field_goals_made) + 3 * .36 * q.three_point_field_goals_attempted * .6 + 3 * q.three_point_field_goals_made * .4 + .78 * q.free_throws_attempted
    H = T[(T.team_home_away == 'home') & (T.team_score > 0)].drop_duplicates('game_id'); A = T[T.team_home_away == 'away'].drop_duplicates('game_id').set_index('game_id'); H = H[H.game_id.isin(A.index)]; A = A.loc[H.game_id]
    d = base(date=H.game_date.values, season=H.season.values, h=H.team_id.values, a=H.opponent_team_id.values, hs=H.team_score.values.astype(float), as_=A.team_score.values.astype(float), n=0, hx=xp(H).values, ax=xp(A).values, gid=H.game_id.values); d = topup(d, 'NBA', WIN).sort_values('date', kind='stable')
    C = ['game_id', 'athlete_id', 'team_id', 'minutes', 'points', 'field_goals_made', 'field_goals_attempted', 'free_throws_made', 'free_throws_attempted', 'offensive_rebounds', 'defensive_rebounds', 'steals', 'assists', 'blocks', 'fouls', 'turnovers', 'plus_minus']
    P = pd.concat([pd.read_csv(grab(f'{S}espn_nba_player_boxscores/player_box_{y}.csv', f'nbap_{y}.csv'), usecols=C, low_memory=False) for y in (ys if TRAIN else (WIN - 1, WIN))]); P = P[P.minutes.fillna(0) > 0]; P['pm'] = pd.to_numeric(P.plus_minus.astype(str).str.replace('+', ''), errors='coerce'); P = P.fillna(0)
    P['gs'] = P.points + .4 * P.field_goals_made - .7 * P.field_goals_attempted - .4 * (P.free_throws_attempted - P.free_throws_made) + .7 * P.offensive_rebounds + .3 * P.defensive_rebounds + P.steals + .7 * P.assists + .7 * P.blocks - .4 * P.fouls - P.turnovers
    GP = {k: g[['athlete_id', 'minutes', 'gs', 'pm']].to_numpy(float) for k, g in P.groupby(['game_id', 'team_id'])}; meta = {}; add = []; ros = {}
    for g, u in coming('NBA'):
        add.append(dict(date=et(g['k']), season=WIN, h=u['h'], a=u['a'], hs=np.nan, as_=np.nan, n=1 if u.get('n') else 0, hx=np.nan, ax=np.nan, gid=-int(u['id']))); meta[-int(u['id'])] = g['id']
        for t in (u['a'], u['h']): ros[(-int(u['id']), t)] = [i for i in Q.get('rosters', {}).get('NBA', {}).get(str(t), []) if not gone('NBA', i, g['k'])]
    if add: d = pd.concat([d, pd.DataFrame(add)], ignore_index=True)
    d = d.reset_index(drop=True); meta = {i: meta[g] for i, g in enumerate(d.gid) if g in meta}
    def second(d, p):
        M, TT, C = rate(d, p); pl, tq = {}, {}; x = np.zeros((len(d), 2)); w = .5 ** (1 / 40)
        def val(i):
            q = pl.get(i)
            if q is None: return 0., 0.
            m = q[0] / q[3]; return m * ((q[1] + 72) / (q[0] + 200) + .3 * q[2] / (q[0] + 400) - .35), m
        for i, (gid, a_, h_, hs) in enumerate(zip(d.gid, d.a, d.h, d.hs)):
            for j, t in enumerate((a_, h_)):
                L = GP.get((gid, t)); ids = ros.get((gid, t)) if hs != hs else L[:, 0] if L is not None else None
                if ids is None: continue
                s = sum(q[0] for q in sorted((val(k) for k in ids), key=lambda q: -q[1])[:10]); a = tq.get(t, (0, 0)); x[i, j] = 0 if a[1] < 3 else s - a[0] / a[1]
                if hs == hs: z = .5 ** (1 / 18); tq[t] = (a[0] * z + s, a[1] * z + 1)
            if hs == hs:
                for t in (a_, h_):
                    L = GP.get((gid, t))
                    if L is not None:
                        for k, m, g, pm in L: q = pl.setdefault(k, [0, 0, 0, 0]); q[0] = q[0] * w + m; q[1] = q[1] * w + g; q[2] = q[2] * w + pm; q[3] = q[3] * w + 1
        r = b2b(d); one = np.ones(len(d)); return np.c_[M, x[:, 0] - x[:, 1], r[:, 0] - r[:, 1], one], np.c_[TT - 225, x.sum(1), r.sum(1), one], 225, C, dict(side=x, w=1)
    B = X.get('games', {}).get('NBA', {}).get('box', {}); d['line'] = [((B.get(str(int(g))) or {}).get('l') or [np.nan])[0] if g > 0 else np.nan for g in d.gid]; return d, meta, second
def nhl():
    ys = range(2022 if TRAIN else WIN - 2, WIN + 1); T = pd.concat([pd.read_csv(grab(f'{S}nhl_team_boxscores/team_box_{y}.csv', f'nhlt_{y}.csv')) for y in ys]); names = T.drop_duplicates('team_abbrev', keep='last'); ab = {key(a): b for a, b in zip(names.team_name, names.team_abbrev)}; T['team_abbrev'] = T.team_abbrev.replace({'ARI': 'UTA'}); T = T[(T.game_id // 10000 % 100).isin([2, 3])]
    H = T[T.home_away == 'home'].drop_duplicates('game_id'); A = T[T.home_away == 'away'].drop_duplicates('game_id').set_index('game_id'); H = H[H.game_id.isin(A.index)]; A = A.loc[H.game_id]
    d = base(date=H.game_date.values, season=H.season.astype(str).str[4:].astype(int).values, h=H.team_abbrev.values, a=A.team_abbrev.values, hs=H.goals.values.astype(float), as_=A.goals.values.astype(float), n=0, hx=H.shots_on_goal.values * .095, ax=A.shots_on_goal.values * .095).sort_values('date', kind='stable')
    P = pd.concat([pd.read_csv(grab(f'{S}nhl_player_boxscores/player_box_{y}.csv', f'nhlp_{y}.csv'), usecols=['game_date', 'team_abbrev', 'player_id', 'player_name', 'shots_against', 'goals_against'], low_memory=False) for y in (ys if TRAIN else (WIN - 1, WIN))]); G = P[P.shots_against > 0].fillna({'goals_against': 0}); G['team_abbrev'] = G.team_abbrev.replace({'ARI': 'UTA'}); GK = {(a, b): (c, s, g) for a, b, c, s, g in G.sort_values('shots_against')[['game_date', 'team_abbrev', 'player_id', 'shots_against', 'goals_against']].itertuples(index=False)}
    sh = lambda s: (key(s).split() or ['?'])[0][:1] + ' ' + ' '.join(key(s).split()[1:]); gid = {sh(n): i for n, i in zip(G.player_name, G.player_id)}; add, mk, prob = [], [], {}
    for g, u in coming('NHL'):
        a, h = ab.get(key(g['a'])), ab.get(key(g['h']))
        if not a or not h: continue
        add.append(dict(date=et(g['k']), season=WIN, h=h, a=a, hs=np.nan, as_=np.nan, n=0, hx=np.nan, ax=np.nan)); mk.append(g['id'])
        for t, p in ((a, 'pa'), (h, 'ph')): prob[(et(g['k']), t)] = gid.get(sh((X['names'].get(str(u.get(p))) or ['?'])[0]))
    n0 = len(d); d = pd.concat([d, pd.DataFrame(add)], ignore_index=True) if add else d.reset_index(drop=True); meta = {n0 + i: m for i, m in enumerate(mk)}
    def second(d, p):
        M, TT, C = rate(d, p); gs, tq = {}, {}; gx = np.zeros((len(d), 2)); w = .5 ** (1 / 40)
        for i, (dt, a_, h_, hs) in enumerate(zip(d.date, d.a, d.h, d.hs)):
            for j, t in enumerate((a_, h_)):
                q = GK.get((dt, t)) if hs == hs else (prob.get((dt, t)), 0, 0)
                if q is None or q[0] is None: continue
                a = gs.get(q[0], (0, 0)); v = .1 - (a[1] + 90) / (a[0] + 900); u = tq.get(t, (0, 0)); gx[i, j] = 0 if u[1] < 3 else (v - u[0] / u[1]) * 30
                if hs == hs: tq[t] = (u[0] * .94 + v, u[1] * .94 + 1); gs[q[0]] = (a[0] * w + q[1], a[1] * w + q[2])
        r = b2b(d); one = np.ones(len(d)); return np.c_[M, gx[:, 0] - gx[:, 1], r[:, 0] - r[:, 1], one], np.c_[TT - 6.2, gx.sum(1), one], 6.2, C, dict(side=gx, w=1)
    return d, meta, second
def college(sp):
    def load():
        if sp == 'College football':
            ys = range(2020 if TRAIN else FALL - 3, FALL + 1); T = pd.concat([pd.read_csv(grab(f'{CF}cfb_schedules_{y}.csv', f'cfb_{y}.csv') if not TRAIN else f'/home/claude/hist/cfbfastR-data/schedules/csv/cfb_schedules_{y}.csv', low_memory=False) for y in ys]); T = T[T.home_points.notna() & T.away_points.notna() & ((T.home_division == 'fbs') | (T.away_division == 'fbs'))]
            d = base(date=T.start_date.str[:10], season=T.season, h=np.where(T.home_division == 'fbs', T.home_id, -1), a=np.where(T.away_division == 'fbs', T.away_id, -1), hs=T.home_points.astype(float), as_=T.away_points.astype(float), n=T.neutral_site.astype(str).str.upper().eq('TRUE') * 1, gid=T.game_id); sea = FALL
        else:
            ys = range(2022 if TRAIN else WIN - 2, WIN + 1); T = pd.concat([pd.read_csv(grab(f'{S}espn_mens_college_basketball_team_boxscores/team_box_{y}.csv', f'cbbt_{y}.csv'), usecols=['game_id', 'season', 'game_date', 'team_id', 'opponent_team_id', 'team_home_away', 'team_score'], low_memory=False) for y in ys]); H = T[(T.team_home_away == 'home') & (T.team_score > 0)].drop_duplicates('game_id'); A = T[T.team_home_away == 'away'].drop_duplicates('game_id').set_index('game_id'); H = H[H.game_id.isin(A.index)]
            d = base(date=H.game_date.values, season=H.season.values, h=H.team_id.values, a=H.opponent_team_id.values, hs=H.team_score.values.astype(float), as_=A.loc[H.game_id].team_score.values.astype(float), n=0, gid=H.game_id.values); sea = WIN
        if not TRAIN and sp == 'College basketball': d = topup(d, sp, sea)
        d = d.sort_values('date', kind='stable').reset_index(drop=True); add = [(g, u) for g, u in coming(sp)]; n0 = len(d); meta = {n0 + i: g['id'] for i, (g, u) in enumerate(add)}
        if add: d = pd.concat([d, pd.DataFrame([dict(date=et(g['k']), season=sea, h=u['h'], a=u['a'], hs=np.nan, as_=np.nan, n=1 if u.get('n') else 0, hx=np.nan, ax=np.nan, gid=0) for g, u in add])], ignore_index=True)
        c = 55 if sp == 'College football' else 144
        def second(d, p): M, TT, C = rate(d, p); one = np.ones(len(d)); return np.c_[M, one], np.c_[TT - c, one], c, C, {}
        if TRAIN and sp == 'College football':
            B = pd.read_csv('/home/claude/hist/cfbfastR-data/betting/csv/cfb_line_odds.csv.gz', low_memory=False); B['lines'] = pd.to_numeric(B.lines, errors='coerce'); q = B[(B.market_type == 'spread') & B.lines.notna() & (B.season >= 2020)]; q = q[q.game_desc.str.split('@').str[1].str.strip() == q['abbr'].astype(str).str.strip()]; d['line'] = d.gid.map(q.groupby('game_id').lines.median())
        return d, meta, second
    return load
FD = {'Man United': 'Manchester United', 'Man City': 'Manchester City', "Nott'm Forest": 'Nottingham Forest', 'Newcastle': 'Newcastle United', 'Tottenham': 'Tottenham Hotspur', 'Brighton': 'Brighton and Hove Albion', 'Wolves': 'Wolverhampton Wanderers', 'West Ham': 'West Ham United', 'Leeds': 'Leeds United', 'Ipswich': 'Ipswich Town', 'Coventry': 'Coventry City', 'Hull': 'Hull City', 'Leicester': 'Leicester City', 'Luton': 'Luton Town', 'Norwich': 'Norwich City'}
def epl():
    E = read('epl.json', {'s': {}})['s']; R = [[int(s)] + r for s in sorted(E) for r in E[s]]; T = pd.DataFrame(R, columns=['season', 'date', 'h', 'a', 'hs', 'as_', 'sh', 'sa', 'sth', 'sta', 'oh', 'od', 'oa']); x = lambda t, s: .3588 * t - .0337 * s + .2734
    d = base(date=T.date, season=T.season, h=T.h.replace(FD), a=T.a.replace(FD), hs=T.hs.astype(float), as_=T.as_.astype(float), n=0, hx=x(T.sth, T.sh), ax=x(T.sta, T.sa), oh=T.oh, od=T.od, oa=T.oa).sort_values('date', kind='stable').reset_index(drop=True); C = coming('Premier League'); n0 = len(d); meta = {n0 + i: g['id'] for i, (g, u) in enumerate(C)}
    f = lambda s: next((t for t in set(d.h) if key(t) == key(s) or key(t).startswith(key(s)) or key(s).startswith(key(t))), s)
    if C: d = pd.concat([d, pd.DataFrame([dict(date=et(g['k']), season=FALL, h=f(g['hn']), a=f(g['an']), hs=np.nan, as_=np.nan, n=0, hx=np.nan, ax=np.nan) for g, u in C])], ignore_index=True)
    def second(d, p): M, TT, Cn = rate(d, p); one = np.ones(len(d)); return np.c_[M], np.c_[TT], 0, Cn, {}
    return d, meta, second
LOAD = {'NFL': nfl, 'NBA': nba, 'NHL': nhl, 'College football': college('College football'), 'College basketball': college('College basketball'), 'Premier League': epl}; GOALS = {'NHL', 'Premier League'}
_SOC = []
def implied(oa, od, oh):
    """The goal margin and total that best fit a bookmaker's three prices."""
    if not _SOC: _SOC.extend([(m / 20, t / 10, soccer(m / 20, t / 10, 1.09)) for m in range(-60, 61) for t in range(18, 45)]); _SOC.append(np.array([g[2] for g in _SOC]))
    p = 1 / np.array([oa, od, oh], float)
    if not np.isfinite(p).all(): return np.nan, np.nan
    k = int(np.argmin(((_SOC[-1] - p / p.sum()) ** 2).sum(1))); return _SOC[k][0], _SOC[k][1]
def learned(sp, d, lp):
    """Margin and total from the ratings that learn from past closing lines (lines.py)."""
    if sp == 'NFL': L, T = d.line.to_numpy(float).copy(), d.tline.to_numpy(float).copy()
    elif sp == 'Premier League': L, T = np.array([implied(*x) for x in zip(d.oa, d.od, d.oh)]).T
    else: L, T = past(sp, d)
    return lrate(d, L, T, **lp)
def cdf(z): return .5 * (1 + math.erf(z / math.sqrt(2)))
def soccer(m, t, draw=1.0):
    h, a = max(.2, (t - m) / 2), max(.2, (t + m) / 2); po = lambda l: [math.exp(-l) * l ** k / math.factorial(k) for k in range(13)]; x, y = po(a), po(h); w = sum(x[i] * y[j] for i in range(13) for j in range(i)); d = sum(p * q for p, q in zip(x, y)); l = 1 - w - d; D_ = d * draw; r = (1 - D_) / (1 - d); return w * r, D_, l * r

if TRAIN:
    SP = {'NFL': (dict(mu=(21, 24), hfa=(.5, 3), carry=(.3, .9), k=(.02, .12), b=(0, 3), w=(0, 0), cap=(12, 30), km=(0, .02)), 2011, 2024, 2020), 'NBA': (dict(mu=(108, 115), hfa=(1, 4), carry=(.3, .95), k=(.01, .08), b=(0, 4), w=(0, 1), cap=(14, 40), km=(0, .02)), 2023, 2025, 2023), 'NHL': (dict(mu=(2.8, 3.3), hfa=(.05, .5), carry=(.2, .95), k=(.004, .04), b=(0, 4), w=(0, 1), cap=(2, 6), km=(0, .01)), 2023, 2025, 2023),
          'College football': (dict(mu=(24, 31), hfa=(1, 5), carry=(.4, .98), k=(.03, .2), b=(0, 4), w=(0, 0), cap=(15, 45), km=(0, .01)), 2021, 2024, 2021), 'College basketball': (dict(mu=(68, 75), hfa=(2, 5), carry=(.4, .98), k=(.02, .14), b=(0, 6), w=(0, 0), cap=(12, 40), km=(0, .01)), 2023, 2025, 2023), 'Premier League': (dict(mu=(1.25, 1.6), hfa=(.1, .6), carry=(.5, 1), k=(.01, .08), b=(0, 3), w=(0, 1), cap=(2, 6), km=(0, .01), new=(0, .5)), 2021, 2024, 2021)}
    out = {}
    for sp in (sys.argv[2:] or SP):
        sp_, a, b, a2 = SP[sp]; d, meta, second = LOAD[sp](); d = d[d.hs.notna()].reset_index(drop=True); se = d.season.to_numpy(); tr, te = (se >= a) & (se <= b), se > b; y = (d.as_ - d.hs).to_numpy(); z = (d.as_ + d.hs).to_numpy(); rng = np.random.default_rng(7); best = None; res = np.where(y > 0, 0, np.where(y == 0, 1, 2)); n_ = 110 if 'basketball' in sp else 320
        for t in range(n_):
            p = {k: float(rng.uniform(*v)) for k, v in sp_.items()} if t < n_ * .55 or best is None else {k: float(np.clip(best[1][k] + rng.normal(0, (v[1] - v[0]) * .08), *v)) for k, v in sp_.items()}; M, T, _ = rate(d, p)
            if sp == 'Premier League': l = -np.mean([math.log(max(1e-4, soccer(M[i], T[i], 1.09)[res[i]])) for i in np.flatnonzero(tr)])
            else: l = np.mean((y[tr] - M[tr]) ** 2) + .25 * np.mean((z[tr] - T[tr]) ** 2)
            if best is None or l < best[0]: best = (l, p)
        p = best[1]; FM, FT, c, C, info = second(d, p); t2 = (se >= a2) & (se <= b)
        def ridge(F, v, i, l=20.): A = F[i]; s = A.std(0); s = np.where(s > 0, s, 1); return np.linalg.solve((A / s).T @ (A / s) + l * np.diag((A.std(0) > 0) * 1.) + 1e-6 * np.eye(A.shape[1]), (A / s).T @ v[i]) / s
        if sp == 'Premier League': wm, wt = np.ones(1), np.ones(1)
        else: wm, wt = ridge(FM, y, t2), ridge(FT, z - c, t2)
        pm, pt = FM @ wm, FT @ wt + c; e, k = y[te] - pm[te], y[te] != 0; q = dict(n=int(te.sum()), win=round(float(np.mean((pm[te][k] > 0) == (y[te][k] > 0))), 3), home=round(float(np.mean(y[te][k] < 0)), 3), miss=round(float(np.abs(e).mean()), 2), sd=round(float(np.sqrt((e ** 2).mean())), 2), st=round(float(np.sqrt(((z[te] - pt[te]) ** 2).mean())), 2), years=f'{b + 1 if sp in ("NFL", "College football", "Premier League") else b}-{FALL}')
        if sp in GOALS: q['goals'] = 1
        if 'line' in d:
            L = d.line.to_numpy(float); i = te & ~np.isnan(L); g = i & (np.abs(pm - L) >= 2) & (y != L); won = int(((pm[g] > L[g]) == (y[g] > L[g])).sum()); q.update(book=round(float(np.abs(y[i] - L[i]).mean()), 2), ours=round(float(np.abs(y[i] - pm[i]).mean()), 2), nb=int(i.sum()), ats=[won, int(g.sum()) - won])
        if sp == 'Premier League': P = 1 / d[['oa', 'od', 'oh']]; P = P.div(P.sum(axis=1), axis=0).to_numpy(); f = lambda A: float(-np.mean([math.log(max(1e-4, A[i][res[i]])) for i in np.flatnonzero(te)])); q.update(ll=round(f({i: soccer(pm[i], pt[i], 1.09) for i in np.flatnonzero(te)}), 4), bookll=round(f(P), 4), draw=1.09)
        t3 = se >= a2
        if sp != 'Premier League': wm, wt = ridge(FM, y, t3), ridge(FT, z - c, t3)
        out[sp] = dict(p={k: round(v, 5) for k, v in p.items()}, wm=[round(float(v), 5) for v in wm], wt=[round(float(v), 5) for v in wt], test=q); print(sp, out[sp], flush=True)
    f = f'{HERE}/games-model.json'; old = json.load(open(f)) if os.path.exists(f) else {}; json.dump({**old, **out}, open(f, 'w'), indent=1)
else:
    MOD = json.load(open(f'{HERE}/games-model.json')); J = read('model.json', {'games': {}, 'test': {}, 'log': []}); ids = {g['id']: g for g in D['games']}
    for sp in dict.fromkeys(g['sp'] for g in D['games']):
        if sp not in LOAD or sp not in MOD: continue
        t0 = time.time()
        try:
            m = MOD[sp]; d, meta, second = LOAD[sp](); FM, FT, c, C, info = second(d, m['p'])
            if 'lp' in m: LM, LT = learned(sp, d, m['lp']); FM, FT = np.c_[FM, LM], np.c_[FT, LT - c]
            wm, wt = np.array(m['wm']), np.array(m['wt']); pm, pt = FM @ wm, FT @ wt + c; n = 0
            for i, gid in meta.items():
                if min(C[d.a[i]], C[d.h[i]]) < (2 if sp == 'NFL' else 4) and sp != 'Premier League': J['games'].pop(gid, None); continue
                mm, tt = float(pm[i]), float(pt[i]); g = ids[gid]; o = J['games'].get(gid, {}); y = dict(o.get('y') or {}); r = {'a': round(max(.1, (tt + mm) / 2), 1), 'h': round(max(.1, (tt - mm) / 2), 1)}
                if sp in GOALS: w = soccer(mm, tt, m['test'].get('draw', 1.)); r['w'] = round(w[0] + (w[1] / 2 if sp == 'NHL' else 0), 3)
                else: r['w'] = round(cdf(mm / m['test']['sd']), 3)
                if sp == 'Premier League': r['d'] = round(w[1], 3)
                if d.n[i]: r['n'] = 1
                if 'side' in info: y['s'] = [round(float(v * wm[info['w']]), 1) for v in info['side'][i]]
                if 'wind' in info: y['t'] = round(float(info['wind'][0].iloc[i] * wt[info['wind'][1]]), 1) if info['wind'][0].iloc[i] else 0
                if y: r['y'] = y
                J['games'][gid] = r; n += 1
                for l in J['log']:  # today's logged projection is this one
                    if l['id'] == gid and l.get('r') is None:
                        l['w'] = r['w']; l.pop('s', None)
                        if l.get('l') is not None and sp not in GOALS and abs(mm + l['l']) >= 1: l['s'] = 0 if mm + l['l'] > 0 else 1
            J['test'][sp] = m['test']; print(f'{sp}: {n} games in {time.time() - t0:.0f}s')
        except Exception as e: import traceback; print(sp, 'games failed, so the simpler projection stays:', e); traceback.print_exc()
    json.dump(J, open(os.path.join(ROOT, 'model.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
