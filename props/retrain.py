"""Weekly learning. Downloads every past season again with last week's games in it, refits the player models, and keeps a new one only if it does
at least as well on games it never saw. Run by the site's refresh; does nothing if the models are under a week old."""
import json, os, shutil, subprocess, sys, time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch import HERE, N, S, TMP, pull

NOW = time.gmtime()
LIVE, META = os.path.join(HERE, 'props-model.json'), os.path.join(HERE, 'training.json')
meta = json.load(open(META)) if os.path.exists(META) else {'at': 0, 'log': []}
if time.time() - meta['at'] < 6.5 * 86400 and os.environ.get('FORCE') != '1':
    print('The player models are under a week old')
    sys.exit()

fall = NOW.tm_year if NOW.tm_mon >= 8 else NOW.tm_year - 1  # the football season's year
winter = fall + 1  # basketball and hockey are named for the year they end
DIR = os.path.join(TMP, 'train')
os.makedirs(DIR, exist_ok=True)
for kind, url, years in (
    ('nflp', N + 'stats_player/stats_player_week_{}.csv', range(fall - 7, fall + 1)),
    ('nbap', S + 'espn_nba_player_boxscores/player_box_{}.csv', range(winter - 5, winter + 1)),
    ('nhlp', S + 'nhl_player_boxscores/player_box_{}.csv', range(winter - 5, winter + 1)),
):
    for y in years:
        shutil.copy(pull(url.format(y), f'{kind}_{y}.csv'), f'{DIR}/{kind}_{y}.csv')
games = pull(N + 'schedules/games.csv', 'games.csv')

old = json.load(open(LIVE))
work = os.path.join(TMP, 'fit')
shutil.rmtree(work, ignore_errors=True)
shutil.copytree(HERE, work, ignore=shutil.ignore_patterns('__pycache__'))
subprocess.run([sys.executable, 'train.py', DIR, games], cwd=work, check=True)
new = json.load(open(os.path.join(work, 'props-model.json')))

# The two versions are tested on nearly the same games, so a new fit has to be within 2% on size of miss and keep its chances honest
kept, refused = [], []
for sp in new:
    for s, m in new[sp].items():
        o = old.get(sp, {}).get(s)
        honest = all(n < 300 or abs(said - hit) <= 0.05 for n, said, hit in m['test']['cal'])
        if honest and (o is None or m['test']['miss'] <= o['test']['miss'] * 1.02):
            old.setdefault(sp, {})[s] = m
            kept.append(f'{sp} {s}')
        else:
            refused.append(f'{sp} {s}')
json.dump(old, open(LIVE, 'w'))
meta['at'] = time.time()
meta['log'] = ([{'d': time.strftime('%Y-%m-%d', NOW), 'kept': len(kept), 'refused': refused}] + meta['log'])[:30]
json.dump(meta, open(META, 'w'))
print(f'Retrained: {len(kept)} models updated, refused: {", ".join(refused) or "none"}')
