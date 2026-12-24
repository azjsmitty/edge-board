# Halves and quarters, more sports, futures, DraftKings props and same-game parlays, with saved prices from one night.
from common import *
import common
s = serve(8331)
K = open(FIX + '/kalshi.json').read(); M = open(FIX + '/more.json').read()
t0 = datetime.datetime.fromisoformat(json.loads(K)['made'].replace('Z', '+00:00')) + datetime.timedelta(minutes=5)
SHOT = os.environ.get('SHOT'); FUT = next(e for e in json.loads(M)['ev'] if e['t'] == 'field' and e['n'] == 'NBA champion')
def rt(r):
    u = r.request.url; H = {'access-control-allow-origin': '*'}
    if 'localhost' in u: local(r)
    elif 'live/kalshi.json' in u: r.fulfill(body=K, content_type='application/json', headers=H)
    elif 'live/more.json' in u: r.fulfill(body=M, content_type='application/json', headers=H)
    elif 'live/push.json' in u: r.fulfill(json={'pk': 'BEZsc1PcnK2IZb7YpNlPSeM0UH2lBzOlihwxnYVte0BZn89sbe9XT5EoFCw7aXDlZds6VJI5jNw87Kv8FwdDmuk', 'made': '2026-12-24T00:00:00Z', 'on': []}, headers=H)
    elif 'live/settled.json' in u: r.fulfill(json={'r': {FUT['id']: {'w|' + FUT['r'][0][0]: 1}}}, headers=H)
    elif 'scoreboard' in u: r.fulfill(json={'events': []}, headers=H)
    else: r.abort()
def run(w):
    g = b.new_context(viewport={'width': w, 'height': 844}, timezone_id='America/Denver', is_mobile=w < 700, has_touch=w < 700).new_page()
    g.on('pageerror', lambda e: ck(f'{w} error', False, str(e))); g.route('**/*', rt); g.clock.install(time=t0)
    g.goto('http://localhost:8331/'); g.wait_for_timeout(600); g.clock.run_for(3000); g.wait_for_timeout(400)
    def nav(i): g.evaluate("i=>{const a=document.createElement('a');a.href='#'+i;document.body.append(a);a.click();a.remove()}", i); g.clock.run_for(400)
    def shot(n, **k):
        if SHOT: g.screenshot(path=f'{SHOT}/{n}-{w}.png', **k)
    wide = lambda: ck(f'{w} no sideways scroll', g.evaluate('document.documentElement.scrollWidth') <= w)
    cut = lambda n: (lambda x: ck(f'{w} {n} cut-off text', not x, x))(g.evaluate("()=>[...document.querySelectorAll('.mt td,.mt th,.lk,.me h3,.px')].filter(e=>e.offsetParent&&e.scrollWidth>e.clientWidth+1).map(e=>e.textContent).slice(0,5)"))
    # inside a game
    if w < 1180: g.locator('[data-open]').nth(1).click()
    P = g.locator('.parts:visible').first; P.scroll_into_view_if_needed(); ck(f'{w} halves in a game', 'First half' in P.inner_text()); shot('parts'); cut('parts'); wide()
    g.locator('.parts:visible [data-part="1Q"]').first.click(); g.clock.run_for(100); ck(f'{w} quarter shown', g.locator('.parts:visible [data-part="1Q"]').first.get_attribute('aria-pressed') == 'true' and clean(g.locator('.parts:visible').first.inner_text()))
    g.locator('.parts:visible summary').first.click(); g.wait_for_timeout(60); ck(f'{w} other lines', g.locator('.parts:visible details[open] tr').count() > 2)
    g.locator('.parts:visible .lk').first.click(); ck(f'{w} explained', 'says' in g.inner_text('#dlg') and clean(g.inner_text('#dlg'))); shot('info')
    g.locator('#dlg [data-took]').click(); g.fill('#to', '-115') if 'Odds' in g.inner_text('#tol') else g.fill('#to', '48'); g.locator('#tform .main').click(); ck(f'{w} half saved', g.evaluate("JSON.parse(localStorage.getItem('edge-bets'))[0].m") == 'x', g.inner_text('#tmsg') if g.locator('#tmsg').count() else '')
    nav('my'); ck(f'{w} half in my bets', g.locator('#myopen .mb').count() == 1 and clean(g.inner_text('#my')))
    q = b.new_context(viewport={'width': w, 'height': 844}, timezone_id='America/Denver').new_page(); q.route('**/*', rt); q.clock.install(time=t0); q.goto('http://localhost:8331/#more'); q.wait_for_timeout(600); q.clock.run_for(3000); q.wait_for_timeout(300); q.clock.run_for(500); ck(f'{w} straight to a page', q.evaluate('cur') == 'more', q.evaluate('cur')); q.context.close()
    # alerts
    g.click('#bell'); g.wait_for_timeout(500); t = g.inner_text('#dlg'); ck(f'{w} alerts box', 'On your phone' in t and clean(t) and ('Turn on phone alerts' in t or 'can’t receive' in t or 'blocked' in t), t); shot('alerts')
    g.click('#alhere'); g.wait_for_timeout(300); ck(f'{w} page alerts on', 'On.' in g.inner_text('#alhere')); g.click('#alhere'); g.wait_for_timeout(200); g.click('#dlg [data-shut]')
    # other pages
    nav('more'); ck(f'{w} other sports', g.locator('#mlist .me').count() >= 5 and clean(g.inner_text('#more')), g.inner_text('#more')[:200]); shot('more'); cut('more'); wide()
    if g.locator('#msports button').count() > 1: g.locator('#msports button').nth(1).click(); g.clock.run_for(100); ck(f'{w} one sport', g.locator('#mlist .me').count() >= 1)
    nav('fut'); ck(f'{w} futures', g.locator('#flist .me').count() > 10 and clean(g.inner_text('#fut'))); shot('fut'); cut('futures'); wide()
    g.locator('#flist .me', has_text='NBA champion').locator('.lk').first.click(); g.locator('#dlg [data-took]').click(); g.fill('#to', '40'); g.fill('#tm', '1'); m = g.inner_text('#tmsg'); ck(f'{w} fee rounded up on a small bet', '$1.38' in m, m)  # 3 contracts at 40 cents: the fee is 5.04 cents, so 6. Without rounding up it would say $1.40
    g.locator('#tform .main').click()
    for _ in range(12):  # the result arrives with the next 2-minute check, sooner or later depending on the machine
        g.clock.run_for(125000); g.wait_for_timeout(500)
        if g.evaluate("JSON.parse(localStorage.getItem('edge-bets')).some(b=>b.f&&b.r)"): break
    nav('my'); g.wait_for_timeout(200); ck(f'{w} future settles from Kalshi', 'NBA champion' in g.inner_text('#mydone') and '+$' in g.inner_text('#mydone'), g.evaluate("JSON.stringify([document.hidden,busy,Date.now()-checked,kalAt,settling,KALS,MY.map(b=>[b.p,b.f,b.gid,b.x,b.r,b.k])])")[:900]); g.locator('#mydone [data-set]').first.click(); g.locator('#mydone [data-set]').first.click()
    nav('ten'); ck(f'{w} top 10 clean', clean(g.inner_text('#ten')) and g.locator('#tenlist .pick').count() == 10); shot('ten'); wide()
    nav('players'); ck(f'{w} props clean', clean(g.inner_text('#players')) and 'DraftKings' in g.inner_text('#players')); shot('props'); wide()
    # a same-game parlay
    g.locator('#pstats button', has_text='Passing yards').click(); g.clock.run_for(100)
    q = g.locator('#pllist .pp').first; who = q.locator('h3').inner_text(); q.locator('[data-add]').first.click()
    R = g.locator('#pstats button', has_text='Receiving yards').first; R.click(); g.clock.run_for(100); g.locator('#pllist .pp [data-add]').first.click()
    g.click('#sbar'); t = g.inner_text('#sbody'); ck(f'{w} parlay priced', 'Good at' in t and clean(t), t[:300]); g.fill('#spaid', '+2000'); ck(f'{w} parlay verdict', 'Good price' in g.inner_text('#spsay')); shot('sgp')
    g.locator('#sbody [data-took=parlay]').click(); ck(f'{w} parlay form', '2-bet parlay' in g.inner_text('#dlg')); g.fill('#to', '+300'); g.locator('#tform .main').click()
    nav('my'); ck(f'{w} parlay saved', g.locator('#myopen .mb').count() == 2 and clean(g.inner_text('#my')))
    # the arithmetic: opposite sides add up, and helping bets beat multiplying them
    x = g.evaluate("""()=>{const r=PP.rows.find(r=>r[3]==='pyd'&&live().some(g=>g.id===r[0])),g=live().find(g=>g.id===r[0]),c=PP.rows.find(z=>z[0]===r[0]&&z[2]===r[2]&&z[3]==='rcy');
      const P=(r,side,q)=>({m:'prop',g,pid:r[1],row:r,prop:{n:'x'+r[1],k:r[3]},side,line:1,q}),S=(side,q)=>({m:'spread',g,side,line:3,q});
      const a=joint([P(r,0,.5),P(c,0,.4)]),b=joint([P(r,0,.5),P(c,1,.6)]);return {sum:a+b,help:a>.5*.4,same:joint([S(1,.5),{...S(1,.62),m:'ml',line:0}]),opp:joint([S(0,.5),{...S(1,.5),m:'ml'}])}}""")
    ck(f'{w} joint sums', abs(x['sum'] - .5) < .01, x); ck(f'{w} joint helps', x['help'], x); ck(f'{w} spread inside moneyline', abs(x['same'] - .5) < .01, x); ck(f'{w} opposite sides', x['opp'] < .01, x)
    ck(f'{w} half settles', g.evaluate("""()=>{const A={score:'20',linescores:[{value:7},{value:3},{value:0},{value:10}]},H={score:'17',linescores:[{value:0},{value:14},{value:3},{value:0}]},f=(x,side=0,sp='NFL')=>partEdge({x,side,sp},A,H);
      return f(['1H','w','A',0])<0&&f(['1H','s','H',-3.5])>0&&f(['1H','s','H',-4.5])<0&&f(['1Q','t','',7.5],1)>0&&f(['G','tt','A',20.5])<0&&f(['4Q','w','T',0])<0&&f(['2H','t','',20.5])<0&&f(['2H','t','',12.5])>0}"""))
    ck(f'{w} no overflow', g.evaluate('document.documentElement.scrollWidth') <= w)
def iphone():
    g = b.new_context(viewport={'width': 390, 'height': 844}, user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1').new_page(); g.route('**/*', rt); g.goto('http://localhost:8331/'); g.wait_for_timeout(900)
    g.click('#bell'); g.wait_for_timeout(400); ck('iPhone steps', 'Add to Home Screen' in g.inner_text('#dlg'))
    if SHOT: g.screenshot(path=f'{SHOT}/iphone.png')
with sync_playwright() as p:
    b = getattr(p, BROWSER).launch(); iphone()
    for w in map(int, os.environ.get('WIDTHS', '360,1360').split(',')): run(w)
finish(s)
