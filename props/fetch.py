"""Downloads and small helpers shared by the player and game projections."""
import json, os, re, time, unicodedata, urllib.request, pandas as pd
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..'); TMP = os.environ.get('PROPS_TMP', '/tmp/props'); os.makedirs(TMP, exist_ok=True)
S = 'https://github.com/sportsdataverse/sportsdataverse-data/releases/download/'; N = 'https://github.com/nflverse/nflverse-data/releases/download/'
def read(f, d):
    try: return json.load(open(os.path.join(ROOT, f)))
    except Exception: return d
def pull(u, name):
    p = f'{TMP}/{name}'
    if os.path.exists(p) and time.time() - os.path.getmtime(p) < 3000: return p
    for i in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'edge-board'}), timeout=120) as r: b = r.read()
            open(p, 'wb').write(b); return p
        except Exception as e:
            if i == 2: raise RuntimeError(f'{name}: {e}')
            time.sleep(3)
key = lambda s: re.sub(r' (jr|sr|ii|iii|iv|v)$', '', re.sub(r'[^a-z ]', '', unicodedata.normalize('NFD', str(s)).lower().replace('-', ' '))).strip()
ts = lambda k: pd.Timestamp(k).tz_convert('UTC')
