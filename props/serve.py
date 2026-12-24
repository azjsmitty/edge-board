"""Makes today's player projections for every game on the board. Run by the site's refresh; writes players.json.
Uses the trained models in props-model.json, last season and this season from nflverse and sportsdataverse, and ESPN's rosters and injuries (today.json)."""
import json, os, sys, time, urllib.request, unicodedata, re, datetime as dt, traceback, warnings; warnings.filterwarnings('ignore')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from common import *
from fetch import *
D, Q, X, M, OLD = read('data.json', {'games': []}), read('today.json', {}), read('stats.json', {'names': {}}), json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'props-model.json'))), read('players.json', {})
GM = read('model.json', {'games': {}})['games']; NOW = pd.Timestamp.now(tz='UTC')
names = X.get('names', {})
def gone(sp, i, k):  # out means out, unless the game is days away and the listed return date comes first
    j = Q.get('inj', {}).get(sp, {}).get(str(i)); 
    if not j: return False
    return bool(re.search('reserve|doubtful|suspen|pup|non-football', j[0], re.I)) or j[0] == 'Out' and not (sp != 'NFL' and (ts(k) - NOW).total_seconds() > 36 * 3600 and j[3] and j[3] <= str(k)[:10])
def board(sp):  # our games matched to ESPN's, soonest first
    out = []; low = lambda s: str(s).lower()
    for g in D['games']:
        if g['sp'] != sp or ts(g['k']) < NOW or (ts(g['k']) - NOW).days > 9: continue
        for u in Q.get('up', {}).get(sp, []):
            if abs((ts(u['k']) - ts(g['k'])).total_seconds()) < 43200 and low(u['an']).endswith(low(g['a'])) and low(u['hn']).endswith(low(g['h'])): out.append((g, u)); break
    return sorted(out, key=lambda x: x[0]['k'])
mid = lambda L: sorted(L)[len(L) // 2] if L else None
rows, who, V, test = [], {}, {}, {}
def emit(sp, gid, side, eid, name, pos, s, mu, hist, extra=None):
    i = str(eid); j = Q.get('inj', {}).get(sp, {}).get(i); who[i] = [name, pos] + ([j[0]] if j and j[0] != 'Active' else [])
    h = np.asarray(hist, float); rows.append([gid, int(eid), side, s, round(float(mu), 4 if s == 'ftd' else 2), round(float(h.mean()), 2) if len(h) else 0, round(float(h[-5:].mean()), 1) if len(h) else 0] + ([extra] if extra else []))
def project(sp, F, info, P):
    fx, SEL = SPORT[sp]; H = {k: g for k, g in P.groupby('player_id')}; season = P.season.max()
    for s, sel in SEL.items():
        m = M[sp].get(s)
        if not m or not len(F): continue
        V.setdefault(sp, {})[s] = m['v']; test.setdefault(sp, {})[s] = m['test']; d = F[sel(F)]
        if not len(d): continue
        mu = predict(m, fx(d, s))
        for r, x in zip(d.itertuples(), mu):
            gid, side, eid, nm, pos = info[(r.game, r.pid)]; h = H[r.pid]; h = h[h.season == season] if (h.season == season).sum() >= 3 else h.tail(20)
            y = sum(h[c] for c in COMBO[s]) if s in COMBO and sp == 'NBA' else h[s]; emit(sp, gid, side, eid, nm, pos, s, x, y)
        if sp == 'NFL' and s == 'td': first_td(d.assign(mu=mu), info, H, season)
def first_td(d, info, H, season):  # share of his game's expected touchdowns, sharpened and tested on past play-by-play
    for g, w in d.groupby('game'):
        LAM = max(1.5, .14325 * w.tot.iloc[0] - 1.3065); p = w.mu ** 1.23; p = p / p.sum() * .886 * (1 - math.exp(-LAM))
        for r, x in zip(w.itertuples(), p):
            if x >= .015: gid, side, eid, nm, pos = info[(r.game, r.pid)]; emit('NFL', gid, side, eid, nm, pos, 'ftd', x, [])
    V['NFL']['ftd'] = 1; test['NFL']['ftd'] = dict(n=8091, first=1)

def nfl():
    G = board('NFL'); y = G[0][1]['k'][:4] if G else None; yr = NOW.year if NOW.month >= 8 else NOW.year - 1
    gm = pull(N + 'schedules/games.csv', 'games.csv'); P = nfl_load([pull(f'{N}stats_player/stats_player_week_{q}.csv', f'nflp_{q}.csv') for q in (yr - 1, yr)], gm)
    pl = pd.read_csv(pull(N + 'players/players.csv', 'players.csv'), usecols=['gsis_id', 'espn_id', 'display_name', 'latest_team', 'position'], low_memory=False).dropna(subset=['gsis_id']); e2g = {int(e): g for e, g in zip(pl.espn_id, pl.gsis_id) if e == e}
    GG = pd.read_csv(gm, low_memory=False); GG = GG[GG.season == yr]; ev = {int(r.espn): r for r in GG.itertuples() if r.espn == r.espn}; fut, info, fix = [], {}, {'LA': 'LAR'}
    recent = P[P.season == yr]; byname = {(key(n), t): i for n, t, i in zip(recent.name, recent.team, recent.player_id)}
    for g, u in G:
        r = ev.get(int(u['id'])); 
        if r is None: print('NFL: no schedule row for', g['a'], g['h']); continue
        sp_ = mid([o[0] for o in g['spread'] if o]); tot = mid([o[0] for o in g['total'] if o]); sp_ = -r.spread_line if sp_ is None else sp_; tot = r.total_line if tot is None else tot
        if tot != tot or sp_ != sp_: continue
        w = u.get('w'); wind = 6 if not w else w[1]; y_ = GM.get(g['id'], {}).get('y', {})
        for side, (tid, tm, op) in enumerate([(u['a'], r.away_team, r.home_team), (u['h'], r.home_team, r.away_team)]):
            tm, op = fix.get(tm, tm), fix.get(op, op); line = sp_ if side == 0 else -sp_; qb = (y_.get('h' if side else 'a') or {}).get('id')
            for i in Q.get('rosters', {}).get('NFL', {}).get(str(tid), []):
                if gone('NFL', i, g['k']): continue
                nm, pos = (names.get(str(i)) or ['?', ''])[:2]
                if pos not in ('QB', 'RB', 'WR', 'TE', 'FB') or pos == 'QB' and qb and i != qb: continue
                pid = e2g.get(i) or byname.get((key(nm), tm))
                if not pid: continue
                info[(r.game_id, pid)] = (g['id'], side, i, nm, pos); fut.append(dict(player_id=pid, name=nm, position=pos, season=yr, week=r.week, t=yr * 100 + r.week, team=tm, opp=op, home=side, imp=tot / 2 - line / 2, sp=-line, total_line=tot, dome=1 if u.get('in') else 0, wind=wind, gameday=r.gameday, game_id=r.game_id, fut=1, **{c: 0 for c in NFL}))
    if not fut: return
    F = nfl_build(pd.concat([P, pd.DataFrame(fut)], ignore_index=True), only_future=True); project('NFL', F, info, P); return P
def nba():
    G = board('NBA'); yr = NOW.year + 1 if NOW.month >= 9 else NOW.year; P = nba_load([pull(f'{S}espn_nba_player_boxscores/player_box_{q}.csv', f'nbap_{q}.csv') for q in (yr - 1, yr)]); fut, info, avail = [], {}, {}
    c = P.groupby('player_id'); last = c.game_date.max(); m10 = c['min'].apply(lambda x: x.ewm(halflife=10).mean().iloc[-1]); n = c.size()
    for g, u in G:
        day = str(pd.Timestamp(g['k']).date())
        for side, (t, o) in enumerate([(u['a'], u['h']), (u['h'], u['a'])]):
            A = [i for i in Q.get('rosters', {}).get('NBA', {}).get(str(t), []) if not gone('NBA', i, g['k'])]; avail[t] = set(A); A = [i for i in A if n.get(i, 0) >= 5 and (NOW.tz_localize(None) - pd.Timestamp(last[i])).days < 60]
            for i in sorted(A, key=lambda i: -m10[i])[:10]:
                nm, pos = (names.get(str(i)) or ['?', ''])[:2]; info[(u['id'], i)] = (g['id'], side, i, nm, pos); fut.append(dict(player_id=i, name=nm, position=pos, season=yr, game_date=day, game_id=u['id'], team=t, opp=o, home=side, st=0., fut=1, **{q: 0. for q in NBA}))
    if not fut: return
    project('NBA', nba_build(pd.concat([P, pd.DataFrame(fut)], ignore_index=True), avail, only_future=True), info, P); return P
def nhl():
    G = board('NHL'); yr = NOW.year + 1 if NOW.month >= 9 else NOW.year; P = nhl_load([pull(f'{S}nhl_player_boxscores/player_box_{q}.csv', f'nhlp_{q}.csv') for q in (yr - 1, yr)]); T = pd.read_csv(pull(f'{S}nhl_team_boxscores/team_box_{yr}.csv', f'nhlt_{yr}.csv'), usecols=['team_abbrev', 'team_name']).drop_duplicates(); ab = {key(a): b for a, b in zip(T.team_name, T.team_abbrev)}; fut, info = [], {}
    R = P[P.season == yr].drop_duplicates(['player_id'], keep='last'); short = lambda s: (lambda a: (a[0][0], ' '.join(a[1:])))(key(s).split()) if len(key(s).split()) > 1 else (key(s), ''); idx = defaultdict(list); lastday = P.groupby('player_id').game_date.max()
    for r in R.itertuples(): idx[short(r.name)].append((r.team, r.player_id, r.position))
    def find(nm, tm, pos):
        c = idx.get(short(nm), []); gk = pos == 'G'; c = [x for x in c if (x[2] == 'G') == gk]; c = [x for x in c if x[0] == tm] or (c if len(c) == 1 else []); c = [x for x in c if (x[2] == 'D') == (pos == 'D')] if len(c) > 1 else c; return c[0][1] if len(c) == 1 else None
    for g, u in G:
        a, h = ab.get(key(g['a'])), ab.get(key(g['h'])); day = str(pd.Timestamp(g['k']).date())
        if not a or not h: print('NHL: no team match', g['a'], g['h']); continue
        for side, (tid, t, o) in enumerate([(u['a'], a, h), (u['h'], h, a)]):
            for i in Q.get('rosters', {}).get('NHL', {}).get(str(tid), []):
                nm, pos = (names.get(str(i)) or ['?', ''])[:2]
                if gone('NHL', i, g['k']) or pos == 'G' and i != u.get('ph' if side else 'pa'): continue
                pid = find(nm, t, pos)
                if pid is None or (NOW.tz_localize(None) - pd.Timestamp(lastday[pid])).days > 25: continue
                p2 = 'G' if pos == 'G' else 'D' if pos == 'D' else 'F'; info[(u['id'], pid)] = (g['id'], side, i, nm, pos); fut.append(dict(player_id=pid, name=nm, position=p2, season=yr, game_date=day, game_id=u['id'], team=t, opp=o, home=side, fut=1, shots_against=1 if pos == 'G' else np.nan, goals_against=np.nan, **{q: 0. for q in NHL}))
    if not fut: return
    project('NHL', nhl_build(pd.concat([P, pd.DataFrame(fut)], ignore_index=True), only_future=True), info, P); return P
for sp, f in (('NFL', nfl), ('NBA', nba), ('NHL', nhl)):
    if not any(g['sp'] == sp for g in D['games']): continue
    n0, t0 = len(rows), time.time()
    try: f()
    except Exception as e:
        print(sp, 'players failed:', e); traceback.print_exc(); ids = {g['id'] for g in D['games'] if g['sp'] == sp}; rows = rows[:n0] + [r for r in OLD.get('rows', []) if r[0] in ids]
        for r in rows[n0:]: who[str(r[1])] = OLD['who'].get(str(r[1]), ['?', ''])
        V[sp], test[sp] = OLD.get('v', {}).get(sp, {}), OLD.get('test', {}).get(sp, {})
    print(f'{sp}: {len(rows) - n0} projections in {time.time() - t0:.0f}s', {s: sum(1 for r in rows[n0:] if r[3] == s) for s in V.get(sp, {})})
# Record of our numbers beside Kalshi's price, written before games start and graded from ESPN's box scores afterwards
log = OLD.get('log', []) if OLD.get('ver') == 2 else []; BOX = X.get('games', {}); G = {g['id']: g for g in D['games']}
at = {'pts': lambda p: p[3], 'reb': lambda p: p[4], 'ast': lambda p: p[5], 'tpm': lambda p: p[6], 'pra': lambda p: p[3] + p[4] + p[5]}; q_ = lambda p, i: p[i] if len(p) > i else 0
at2 = {'pyd': lambda p: p[3], 'ptd': lambda p: p[4], 'cmp': lambda p: p[2], 'att': lambda p: p[1], 'carries': lambda p: q_(p, 8), 'ryd': lambda p: q_(p, 9), 'rec': lambda p: q_(p, 11), 'rcy': lambda p: q_(p, 12), 'td': lambda p: q_(p, 10) + q_(p, 13)}
at3 = {'sog': lambda p: q_(p, 4), 'g': lambda p: p[2], 'as': lambda p: p[3], 'pt': lambda p: p[2] + p[3]}; BY = {'NBA': at, 'NFL': at2, 'NHL': at3}
for l in log:
    if l[7] is not None or l[3] not in BY.get(l[0], {}): continue
    for b in BOX.get(l[0], {}).get('box', {}).values():
        if b['d'] == l[1]:
            for t in b['r']:
                for p in t[1]:
                    if p[0] == l[2]: l[7] = 1 if BY[l[0]][l[3]](p) > l[4] else 0
try:
    K = json.load(open(os.environ['KALSHI_FILE'])) if os.environ.get('KALSHI_FILE') else json.load(open(pull('https://raw.githubusercontent.com/azjsmitty/edge-board/live/kalshi.json', 'kalshi.json'))); best = {}; idx = {(G[r[0]]['k'], G[r[0]]['a'], key(who[str(r[1])][0]), r[3]): r for r in rows}; done = {(l[1], l[2], l[3]) for l in log}
    for k, a, w, s, line, yes, no in K.get('props', []):
        s = {'car': 'carries'}.get(s, s); r = idx.get((k, a, key(w), s))
        if not r or yes is None or no is None or yes + no > 1.12 or s == 'ftd' or not 0 < (ts(k) - NOW).total_seconds() < 72000: continue
        m = (yes + 1 - no) / 2; c = (k, r[1], s)
        if c not in best or abs(m - .5) < abs(best[c][6] - .5): sp = G[r[0]]['sp']; best[c] = [sp, k[:10], r[1], s, line, round(float(over([r[4]], line, V[sp][s])[0]), 3), round(m, 3), None]
    new = [l for l in best.values() if (l[1], l[2], l[3]) not in done]; log += new; print(len(K.get('props', [])), 'Kalshi player prices,', len(new), 'logged,', sum(1 for l in log if l[7] is not None), 'graded')
except Exception as e: print('Kalshi player prices:', e)
log = [l for l in log if l[7] is not None or (NOW - pd.Timestamp(l[1], tz='UTC')).days < 8][-4000:]
json.dump(dict(made=NOW.isoformat()[:19] + 'Z', who=who, rows=rows, v=V, test=test, log=log, ver=2), open(os.path.join(ROOT, 'players.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
