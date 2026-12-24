"""Player projections, shared by training and the live site so both use exactly the same numbers.
Every feature for a game comes only from games before it. Past games come from nflverse and sportsdataverse (free, public)."""
import numpy as np, pandas as pd, math
from collections import defaultdict
L = lambda x, e=.5: np.log(np.maximum(x, 0) + e)
def up(d, k, x, h):  # running average that halves the weight of a game every h games
    w = .5 ** (1 / h); v, n = d.get(k, (0, 0)); d[k] = (v * w + x, n * w + 1)

# ---------- NFL ----------
NFL = ['pyd', 'ryd', 'rcy', 'rec', 'td', 'ptd', 'cmp', 'att', 'carries', 'targets', 'int', 'rry']; NH = [3, 8, 25]
def nfl_load(files, games):
    P = pd.concat([pd.read_csv(f, low_memory=False) for f in files]); G = pd.read_csv(games); G = G[G.season >= P.season.min()]; fix = {'LA': 'LAR'}
    G = G.replace({'away_team': fix, 'home_team': fix}); P = P.replace({'team': fix, 'opponent_team': fix})
    a = G.rename(columns={'away_team': 'team', 'home_team': 'opp'}).assign(home=0, imp=lambda d: (d.total_line - d.spread_line) / 2, sp=lambda d: -d.spread_line)
    h = G.rename(columns={'home_team': 'team', 'away_team': 'opp'}).assign(home=1, imp=lambda d: (d.total_line + d.spread_line) / 2, sp=lambda d: d.spread_line)
    T = pd.concat([a, h])[['season', 'week', 'team', 'opp', 'home', 'imp', 'sp', 'total_line', 'roof', 'temp', 'wind', 'gameday', 'game_id']]
    P = P.drop(columns=['game_id'], errors='ignore').merge(T, on=['season', 'week', 'team'])
    P = P.rename(columns=dict(passing_yards='pyd', rushing_yards='ryd', receiving_yards='rcy', receptions='rec', passing_tds='ptd', completions='cmp', attempts='att', passing_interceptions='int', player_display_name='name'))
    P['td'] = P.rushing_tds.fillna(0) + P.receiving_tds.fillna(0); P['rry'] = P.ryd.fillna(0) + P.rcy.fillna(0)
    P = P[P.position.isin(['QB', 'RB', 'WR', 'TE', 'FB']) | (P.targets.fillna(0) + P.carries.fillna(0) > 0)]
    P['dome'] = P.roof.isin(['dome', 'closed']) * 1; P['t'] = P.season * 100 + P.week; P['fut'] = 0
    return P[['player_id', 'name', 'position', 'season', 'week', 't', 'team', 'opp', 'home', 'imp', 'sp', 'total_line', 'dome', 'wind', 'gameday', 'game_id', 'fut'] + NFL].fillna({c: 0 for c in NFL})
def nfl_build(P, only_future=False):
    P = P.sort_values(['fut', 't'], kind='stable'); X0 = P[NFL].clip(lower=0).to_numpy(float); P = P.reset_index(drop=True)
    ph = {h: {} for h in NH}; tm = {}; al = {}; al2 = {}; sh = {}; cnt = defaultdict(int); cur = defaultdict(int); qb = {}; ro = defaultdict(dict); last = {}; wk = defaultdict(int); rows = []; I = {c: i for i, c in enumerate(NFL)}
    for (fut, t), W in P.groupby(['fut', 't'], sort=True):
        X = X0[W.index]; ts = W.groupby('team')[NFL].sum(); gone = {}; share = {}
        for team, g in W.groupby('team'):
            here = set(g.player_id); mt = mc = 0
            for pid, lw in ro[team].items():
                if pid not in here and wk[team] - lw <= 5 and pid in sh: mt += sh[pid][0][0] / sh[pid][1]; mc += sh[pid][0][1] / sh[pid][1]
            S = [(sh[k][0] / sh[k][1], pos) for k, pos in zip(g.player_id, g.position) if k in sh]; share[team] = (sum(s[1] for s, _ in S), sum(s[0] for s, _ in S), sum(s[1] for s, p in S if p in ('RB', 'FB')), max([s[1] for s, p in S if p in ('RB', 'FB')] or [0]))
            q = g[g.position == 'QB'] if fut else g.loc[[g['att'].idxmax()]]; gone[team] = (mt, mc, q.player_id.iloc[0] if len(q) and (fut or q['att'].iloc[0] >= 8) else None)
        for i, r in enumerate(W.itertuples()):
            k = r.player_id
            if (only_future and not fut) or cnt[k] < 3 or r.opp not in al or r.team not in tm: continue
            f = dict(pid=k, name=r.name, pos=r.position, season=r.season, t=t, team=r.team, opp=r.opp, home=r.home, imp=r.imp, sp=r.sp, tot=r.total_line, dome=r.dome, wind=r.wind if r.wind == r.wind else 6, n=cnt[k], ns=cur[(k, r.season)], gap=t - last[k], game=r.game_id)
            for h in NH:
                v, n = ph[h][k]; f.update({f'{c}_{h}': z for c, z in zip(NFL, v / n)})
            v, n = al[r.opp]; f.update({'A_' + c: z for c, z in zip(NFL, v / n)}); v, n = tm[r.team]; f.update({'T_' + c: z for c, z in zip(NFL, v / n)})
            v, n = al2.get((r.opp, r.position), (np.full(len(NFL), np.nan), 1)); f.update({'P_' + c: z for c, z in zip(NFL, v / n)})
            f['mt'], f['mc'], q = gone[r.team]; s = sh[k][0] / sh[k][1]; c = share[r.team]; f['tsh'], f['csh'] = s; f['cav'], f['tav'], f['rav'], f['rtop'] = c; f['qya'] = (qb[q][0][0] + 1400) / (qb[q][0][1] + 200) if q in qb else 6.6
            f.update({'y_' + c: z for c, z in zip(NFL, X[i])}); rows.append(f)
        if fut: continue
        for i, r in enumerate(W.itertuples()):
            k = r.player_id; x = X[i]; s = ts.loc[r.team]
            for h in NH: up(ph[h], k, x, h)
            up(sh, k, np.array([x[I['targets']] / max(s.targets, 1), x[I['carries']] / max(s.carries, 1)]), 6); cnt[k] += 1; cur[(k, r.season)] += 1; last[k] = t
            if x[I['att']] > 0: up(qb, k, np.array([x[I['pyd']], x[I['att']]]), 25)
            for o in ro:
                if o != r.team: ro[o].pop(k, None)
            ro[r.team][k] = wk[r.team]
        for team, g in W.groupby('team'):
            x = X0[g.index].sum(0); o = g.opp.iloc[0]; up(tm, team, x, 8); up(al, o, x, 10); wk[team] += 1
            for pos, gg in g.groupby('position'): up(al2, (o, pos), X0[gg.index].sum(0), 10)
    F = pd.DataFrame(rows); return F[F.gap < 110] if len(F) else F
NSEL = dict(pyd=lambda d: (d.pos == 'QB') & (np.maximum(d.att_3, d.att_25) >= 15), carries=lambda d: d.carries_8 >= 3.5, ryd=lambda d: d.carries_8 >= 3.5, rcy=lambda d: d.targets_8 >= 2, rec=lambda d: d.targets_8 >= 2, td=lambda d: d.carries_8 + d.targets_8 >= 2, rry=lambda d: (d.pos == 'RB') & (d.carries_8 >= 3.5))
for s in ('ptd', 'cmp', 'att'): NSEL[s] = NSEL['pyd']
def nfl_x(d, s):
    X = {}; e = .05 if s in ('td', 'ptd', 'int') else 1
    for h in NH: X[f's{h}'] = L(d[f'{s}_{h}'], e)
    o = dict(carries='carries', ryd='carries', rcy='targets', rec='targets').get(s) or ('att' if s in ('pyd', 'ptd', 'cmp', 'att', 'int') else None)
    if o:
        for h in NH: X[f'o{h}'] = L(d[f'{o}_{h}'])
    else:
        for h in (3, 8): X[f'c{h}'] = L(d[f'carries_{h}']); X[f'g{h}'] = L(d[f'targets_{h}'])
    if s in ('pyd', 'cmp', 'att'): X['ya'] = L(d.pyd_25) - L(d.att_25)
    X['imp'] = np.log(d.imp.clip(8, 40)); X['sp'] = d.sp / 10; X['tot'] = np.log(d.tot); X['home'] = d.home; X['al'] = L(d['A_' + s], 1); X['alp'] = L(d['P_' + s].fillna(d['A_' + s] / 3), 1)
    X['mt'] = d.mt; X['mc'] = d.mc; X['wind'] = np.clip(d.wind - 8, 0, 14) / 10 * (1 - d.dome); X['dome'] = d.dome; X['qya'] = d.qya - 7
    for p in ('RB', 'TE', 'QB'): X[p] = (d.pos == p) * 1.
    if s == 'td': q = (d.pos == 'QB') * 1.; X['qr'] = q * L(d.ryd_25, 3); X['qr2'] = q * L(d.ryd_8, 3); X['qtd'] = q * L(d.td_25, .05)  # quarterbacks who run score, pocket passers do not
    # how today's work splits among the players who are healthy, and whether he is now the lead back
    rb = d.pos.isin(['RB', 'FB']) * 1.; lead = rb * (d.csh >= d.rtop - 1e-9); X['cs'] = L(d.T_carries * d.csh / np.maximum(d.cav, .3)); X['ts'] = L(d.T_targets * d.tsh / np.maximum(d.tav, .3)); X['lead'] = lead; X['leadmc'] = lead * d.mc; X['rs'] = rb * d.csh / np.maximum(d.rav, .1); X['rslog'] = rb * L(d.csh / np.maximum(d.rav, .1), .05)
    X['ns'] = np.minimum(d.ns, 8) / 8; X['rbmc'] = X['RB'] * d.mc
    return pd.DataFrame(X).fillna(0).astype(float)

# ---------- NBA ----------
NBA = ['pts', 'reb', 'ast', 'tpm', 'stl', 'blk', 'tpa', 'use', 'min']; BH = [3, 10, 35]
COMBO = dict(pra=['pts', 'reb', 'ast'], pr=['pts', 'reb'], pa=['pts', 'ast'], ra=['reb', 'ast'])
def nba_load(files):
    C = ['game_id', 'season', 'season_type', 'game_date', 'athlete_id', 'athlete_display_name', 'team_id', 'opponent_team_id', 'minutes', 'points', 'rebounds', 'assists', 'three_point_field_goals_made', 'three_point_field_goals_attempted', 'field_goals_attempted', 'free_throws_attempted', 'steals', 'blocks', 'turnovers', 'starter', 'home_away', 'athlete_position_abbreviation']
    P = pd.concat([pd.read_csv(f, usecols=C, low_memory=False) for f in files]); P = P[P.season_type.isin([2, 3]) & (P.team_id <= 30) & (P.minutes.fillna(0) > 0)].copy()
    P = P.rename(columns=dict(points='pts', rebounds='reb', assists='ast', three_point_field_goals_made='tpm', three_point_field_goals_attempted='tpa', steals='stl', blocks='blk', minutes='min', athlete_id='player_id', athlete_display_name='name', athlete_position_abbreviation='position', opponent_team_id='opp', team_id='team'))
    P['use'] = P.field_goals_attempted.fillna(0) + .44 * P.free_throws_attempted.fillna(0) + P.turnovers.fillna(0); P[NBA] = P[NBA].fillna(0).astype(float); P['home'] = (P.home_away == 'home') * 1; P['st'] = P.starter.astype(str).str.upper().eq('TRUE') * 1.; P['fut'] = 0
    return P[['player_id', 'name', 'position', 'season', 'game_date', 'game_id', 'team', 'opp', 'home', 'st', 'fut'] + NBA]
def nba_build(P, avail=None, only_future=False):
    """avail: for coming games, every healthy player on each team, so nobody healthy is counted as missing"""
    P = P.sort_values(['fut', 'game_date', 'game_id'], kind='stable'); st = {h: {} for h in BH}; al = {}; tm = {}; cnt = defaultdict(int); last = {}; ro = defaultdict(dict); tl = {}; tg = defaultdict(int); sr = {}; rows = []; Z = np.zeros(len(NBA))
    em = lambda k: st[10][k][0] / st[10][k][1] if k in st[10] else Z
    for (fut, date), D in P.groupby(['fut', 'game_date'], sort=True):
        dt = pd.Timestamp(date); new = []
        for (gid, t), W in D.groupby(['game_id', 'team'], sort=False):
            X = W[NBA].to_numpy(); ids = W.player_id.to_numpy(); o = W.opp.iloc[0]; here = set(avail[t]) if fut and avail else set(ids)
            if not (only_future and not fut):
                E = np.array([em(k) for k in ids]); inm, inu = E[:, 8].sum(), E[:, 7].sum(); mm = mu = ma = mr = 0
                for pid, lg in ro[t].items():
                    if pid not in here and tg[t] - lg <= 12:
                        e = em(pid)
                        if e[8] >= 12: mm += e[8]; mu += e[7]; ma += e[2]; mr += e[1]
                rest = (dt - tl[t]).days if t in tl else 3; orest = (dt - tl[o]).days if o in tl else 3
                for i, r in enumerate(W.itertuples()):
                    k = r.player_id
                    if cnt[k] < 5 or o not in al or t not in tm or (dt - last[k]).days >= 200: continue
                    f = dict(pid=k, name=r.name, pos=r.position, season=r.season, t=date, team=t, opp=o, home=r.home, n=cnt[k], inm=inm, inu=inu, mm=mm, mu=mu, ma=ma, mr=mr, rest=min(rest, 4), orest=min(orest, 4), gap=(dt - last[k]).days, sr=sr[k][0] / sr[k][1], game=gid)
                    for h in BH:
                        v, n = st[h][k]; f.update({f'{c}_{h}': z for c, z in zip(NBA, v / n)})
                    v, n = al[o]; f.update({'A_' + c: z for c, z in zip(NBA, v / n)}); v, n = tm[t]; f.update({'T_' + c: z for c, z in zip(NBA, v / n)}); f.update({'y_' + c: z for c, z in zip(NBA, X[i])}); rows.append(f)
            new.append((t, o, ids, X, W.st.to_numpy()))
        if fut: continue
        for t, o, ids, X, S in new:
            for k, x, s in zip(ids, X, S):
                for h in BH: up(st[h], k, x, h)
                up(sr, k, float(s), 6); cnt[k] += 1; last[k] = dt
                for q in ro:
                    if q != t: ro[q].pop(k, None)
                ro[t][k] = tg[t]
            up(al, o, X.sum(0), 15); up(tm, t, X.sum(0), 15); tg[t] += 1; tl[t] = dt
    F = pd.DataFrame(rows)
    if len(F):
        for c, p in COMBO.items():
            for a in ('y_', 'A_', 'T_'): F[a + c] = sum(F[a + q] for q in p)
            for h in BH: F[f'{c}_{h}'] = sum(F[f'{q}_{h}'] for q in p)
    return F
BMIN = dict(pts=6, reb=2.5, ast=1.8, tpm=.7, stl=.6, blk=.5, pra=12, pr=10, pa=9, ra=5)
BSEL = {s: (lambda d, s=s, v=v: (d.min_10 >= 14) & (d[f'{s}_10'] >= v)) for s, v in BMIN.items()}
def nba_x(d, s):
    X = {}; e = .3 if s in ('tpm', 'stl', 'blk') else 1
    for h in BH: X[f's{h}'] = L(d[f'{s}_{h}'], e); X[f'm{h}'] = L(d[f'min_{h}'], 1); X[f'r{h}'] = L(d[f'{s}_{h}'] / np.maximum(d[f'min_{h}'], 5), e / 30)
    if s in ('pts', 'tpm', 'pra', 'pr', 'pa'):
        for h in BH: X[f'u{h}'] = L(d[f'use_{h}'], 1)
    if s == 'tpm':
        for h in BH: X[f'a{h}'] = L(d[f'tpa_{h}'], .5)
    X['al'] = L(d['A_' + s]); X['alp'] = L(d.A_pts); X['tp'] = L(d.T_pts); X['inm'] = L(d.inm) - np.log(240); X['inu'] = L(d.inu) - 4.6; X['mm'] = d.mm / 100; X['mu'] = d.mu / 50; X['ma'] = d.ma / 15; X['mr'] = d.mr / 25
    X['home'] = d.home; X['b2b'] = (d.rest <= 1) * 1.; X['ob2b'] = (d.orest <= 1) * 1.; X['sr'] = d.sr; X['n'] = np.minimum(d.n, 60) / 60; X['gap'] = np.log(np.clip(d.gap, 1, 40))
    return pd.DataFrame(X).fillna(0).astype(float)

# ---------- NHL ----------
NHL = ['sog', 'g', 'as', 'pt', 'ppg', 'toi']; HH = [4, 15, 50]
def nhl_load(files):
    P = pd.concat([pd.read_csv(f, low_memory=False) for f in files]); P = P[(P.game_id.astype(int) // 10000 % 100).isin([2, 3])].copy()
    P['position'] = P.position.fillna('G'); P['toi'] = P.toi.astype(str).map(lambda s: int(s.split(':')[0]) + int(s.split(':')[1]) / 60 if ':' in s else 0); P = P.rename(columns=dict(team_abbrev='team', player_name='name'))
    T = P[['game_id', 'team']].drop_duplicates(); T = T.merge(T, on='game_id', suffixes=('', '_y')); T = T[T.team != T.team_y].rename(columns={'team_y': 'opp'}); P = P.merge(T, on=['game_id', 'team'])
    P['g'] = P.goals.fillna(0); P['as'] = P.assists.fillna(0); P['pt'] = P.g + P['as']; P['sog'] = P.shots_on_goal.fillna(0); P['ppg'] = P.power_play_goals.fillna(0); P['home'] = (P.home_away == 'home') * 1; P['season'] = P.season.astype(str).str[4:].astype(int); P['fut'] = 0
    return P[['player_id', 'name', 'position', 'season', 'game_date', 'game_id', 'team', 'opp', 'home', 'fut', 'shots_against', 'goals_against'] + NHL]
def nhl_build(P, only_future=False):
    G = P[P.position == 'G'].copy(); G['shots_against'] = G.shots_against.fillna(0); GG = {k: g for k, g in G.groupby(['game_id', 'team'])}; P = P[(P.position != 'G') & ((P.toi > 0) | (P.fut == 1))].sort_values(['fut', 'game_date', 'game_id'], kind='stable')
    st = {h: {} for h in HH}; al = {}; tm = {}; gs = {}; cnt = defaultdict(int); last = {}; tl = {}; rows = []
    for (fut, date), D in P.groupby(['fut', 'game_date'], sort=True):
        dt = pd.Timestamp(date); new = []
        for (gid, t), W in D.groupby(['game_id', 'team'], sort=False):
            o = W.opp.iloc[0]; X = W[NHL].to_numpy(float); ids = W.player_id.to_numpy(); q = GG.get((gid, o)); og = q.loc[q.shots_against.idxmax()] if q is not None and len(q) else None
            gk = 0
            if og is not None and og.player_id in gs: v, n = gs[og.player_id]; gk = (v[1] + 60) / (v[0] + 600) - .1
            if not (only_future and not fut):
                for i, r in enumerate(W.itertuples()):
                    k = r.player_id
                    if cnt[k] < 6 or o not in al or t not in tm or (dt - last[k]).days >= 200: continue
                    f = dict(pid=k, name=r.name, pos=r.position, season=r.season, t=date, team=t, opp=o, home=r.home, n=cnt[k], gk=gk, rest=min((dt - tl[t]).days, 4) if t in tl else 3, gap=(dt - last[k]).days, game=gid)
                    for h in HH:
                        v, n = st[h][k]; f.update({f'{c}_{h}': z for c, z in zip(NHL, v / n)})
                    v, n = al[o]; f.update({'A_' + c: z for c, z in zip(NHL, v / n)}); v, n = tm[t]; f.update({'T_' + c: z for c, z in zip(NHL, v / n)}); f.update({'y_' + c: z for c, z in zip(NHL, X[i])}); rows.append(f)
            new.append((t, o, ids, X, og))
        if fut: continue
        for t, o, ids, X, og in new:
            for k, x in zip(ids, X):
                for h in HH: up(st[h], k, x, h)
                cnt[k] += 1; last[k] = dt
            up(al, o, X.sum(0), 20); up(tm, t, X.sum(0), 20); tl[t] = dt
            if og is not None: up(gs, og.player_id, np.array([og.shots_against, og.goals_against or 0], float), 30)
    return pd.DataFrame(rows)
HMIN = {'sog': 1.2, 'pt': .3, 'g': .13, 'as': .2}; HSEL = {s: (lambda d, s=s, v=v: d[f'{s}_15'] >= v) for s, v in HMIN.items()}
def nhl_x(d, s):
    X = {}; e = {'sog': .5, 'pt': .1, 'g': .05, 'as': .07}[s]
    for h in HH: X[f's{h}'] = L(d[f'{s}_{h}'], e); X[f't{h}'] = L(d[f'toi_{h}'], 1); X[f'g{h}'] = L(d[f'sog_{h}'], .5)
    X['pp'] = L(d.ppg_50, .03); X['p50'] = L(d.pt_50, .1); X['al'] = L(d['A_' + s]); X['als'] = L(d.A_sog); X['ts'] = L(d.T_g); X['gk'] = d.gk * 50; X['home'] = d.home; X['b2b'] = (d.rest <= 1) * 1.; X['D'] = (d.pos == 'D') * 1.; X['gap'] = np.log(np.clip(d.gap, 1, 40))
    return pd.DataFrame(X).fillna(0).astype(float)

SPORT = {'NFL': (nfl_x, NSEL), 'NBA': (nba_x, BSEL), 'NHL': (nhl_x, HSEL)}
def predict(M, X): return np.exp(np.clip(((X[M['f']] - np.array(M['m'])) / np.array(M['s'])).to_numpy() @ np.array(M['w']) + M['b'], -8, 8))
def over(mu, line, v):
    """Chance of beating a line. Stats spread out in step with their size, so one number (v) per stat sets the spread."""
    mu = np.maximum(np.asarray(mu, float), 1e-6); v = max(1.02, v); r = mu / (v - 1); b = 1 - 1 / v; p = np.exp(-r * math.log(v)); s = np.zeros_like(mu)
    for k in range(int(math.floor(line)) + 1): s = s + p; p = p * (k + r) / (k + 1) * b
    return np.clip(1 - s, 0, 1)
