import json, os, re, subprocess, sys, time, datetime
from playwright.sync_api import sync_playwright
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); FIX = os.path.join(ROOT, 'tests', 'fixtures')
BROWSER = os.environ.get('BROWSER', 'chromium')  # chromium, or webkit for Safari's engine
bad = 0
def ck(n, ok, x=''):
    global bad
    bad += not ok
    if not ok or os.environ.get('LOUD'): print('PASS' if ok else 'FAIL', BROWSER, n, x if not ok else '', flush=True)
clean = lambda t: not re.search(r'NaN|undefined|\bnull\b|Infinity', t)
def serve(port): s = subprocess.Popen([sys.executable, '-m', 'http.server', str(port)], cwd=ROOT, stderr=subprocess.DEVNULL, stdout=subprocess.DEVNULL); time.sleep(1); return s
def local(r):  # the page with a saved day of data, so the tests give the same answer every day
    f = os.path.join(FIX, r.request.url.split('?')[0].rsplit('/', 1)[-1])
    if r.request.url.split('?')[0].endswith('.json'): return r.fulfill(path=f, content_type='application/json') if os.path.exists(f) else r.fulfill(status=404)
    r.continue_()
def finish(s): s.kill(); print(('FAILED %d' % bad) if bad else 'ALL PASS ' + BROWSER); sys.exit(1 if bad else 0)
def tap(e): e.click()
