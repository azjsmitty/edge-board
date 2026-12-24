# Saves bets, settles them from pretend final scores, and makes the share pictures.
from common import *
import common
s = serve(8321)
K = open(FIX + '/kalshi.json').read()
t0=datetime.datetime.fromisoformat(json.loads(K)['made'].replace('Z','+00:00'))+datetime.timedelta(minutes=5)
done={'on':0};NAME=['x']
T=lambda n,s:{'homeAway':s,'team':{'displayName':n,'name':n,'shortDisplayName':n}}
def ev(i,d,a,h,sa,sh):
  return {'id':i,'date':d,'status':{'type':{'state':'post','completed':True}},'competitions':[{'competitors':[{**T(h,'home'),'score':str(sh)},{**T(a,'away'),'score':str(sa)}]}]}
def rt(r):
  u=r.request.url;H={'access-control-allow-origin':'*'}
  if 'localhost' in u:local(r)
  elif 'kalshi.json' in u:r.fulfill(body=K,content_type='application/json',headers=H)
  elif 'summary' in u:r.fulfill(json={'boxscore':{'players':[{'statistics':[{'name':'receiving','labels':['REC','YDS','AVG','TD','LONG','TGTS'],'athletes':[{'athlete':{'id':'1','displayName':NAME[0]},'stats':['3','31','10','0','12','6']}]}]}]}},headers=H)
  elif 'scoreboard' in u:
    E=[]
    if done['on']:
      if 'college-football' in u and '20261224' in u:E=[ev('9','2026-12-24T19:30Z','Wyoming Cowboys','Tulane Green Wave',20,21)]
      if '/nfl' in u and '20261224' in u:E=[ev('5','2026-12-25T01:15Z','Texans','Eagles',20,13)]
    r.fulfill(json={'events':E},headers=H)
  else:r.abort()
def run(w):
  g=b.new_context(viewport={'width':w,'height':844},timezone_id='America/Denver',is_mobile=w<700,has_touch=w<700).new_page();g.on('pageerror',lambda e:ck(f'{w} error',False,str(e)));g.route('**/*',rt);g.clock.install(time=t0);g.goto('http://localhost:8321/');g.wait_for_timeout(600);g.clock.run_for(3000);g.wait_for_timeout(400)
  sh=lambda n:0
  0;ck(f'{w} sheet clean',clean(g.inner_text('#sheet')))
  nav=lambda i:(g.evaluate("i=>{const a=document.createElement('a');a.href='#'+i;document.body.append(a);a.click();a.remove()}",i),g.clock.run_for(60))
  if w<700:g.locator('[data-open]').nth(0).click()
  ck('dots',g.locator('.dots').count()==6);d=g.locator('.dots').first;d.click();ck('dots text',d.locator('xpath=following-sibling::p').is_visible());d.scroll_into_view_if_needed();sh(1)
  nav('my');ck('empty state',g.is_visible('#myempty') and not g.is_visible('#myhas'));sh(2)
  nav('players');g.locator('#pllist [data-took]',has_text='I took it').first.click();0;sh(3)
  ck('kalshi label','cents' in g.inner_text('#tol'));g.fill('#to','xx');g.click('#tform .main');ck('bad price stays',g.locator('#dlg[open]').count()==1 and 'cents' in g.inner_text('#tmsg'));g.fill('#to','66');g.fill('#tm','50');0;g.click('#tform .main');ck('saved toast','saved' in g.inner_text('#toast').lower())
  g.clock.run_for(300);ck('marked taken',g.locator('#pllist .did').count()==1);nav('ten')
  # a game bet with an edited price, then a parlay from the slip
  x=g.locator('#tenlist .pick',has_text='Tulane').first;x.locator('[data-took]').click();g.fill('#to','110');g.click('#tform .main')
  for i in(0,1):g.locator('#tenlist .add').nth(i).click()
  g.click('#sbar');sh(4);0;g.click('[data-took=parlay]');ck('parlay odds',g.input_value('#to')!='');g.click('#tform .main');ck('slip cleared',not g.is_visible('#slip'))
  nav('my');g.clock.run_for(200);0;sh(5);ck('3 open',g.locator('#myopen .mb').count()==3);ck('my clean',clean(g.inner_text('#my')))
  # share
  nav('ten');g.click('#tenshare');g.wait_for_selector('#dlg img');g.wait_for_timeout(300);sh(6);g.click('[data-shut]')
  for i in(0,2):
    g.locator('#tenlist [data-share]').nth(i).click();g.wait_for_selector('#dlg img');g.wait_for_timeout(200);g.click('[data-shut]')
  nav('players');g.locator('#pstats button',has_text='Receiving yards').first.click();g.clock.run_for(100);g.locator('#pllist [data-took]').first.click();ck('side choice',g.locator('#ts').count()==1);0;g.click('[data-shut]')
  L=json.loads(g.evaluate("localStorage.getItem('edge-bets')"));q=[x for x in L if x['m']=='prop'][0] if 0 else [x for x in L if x.get('m')=='prop'][0];q['pid']=1;g.evaluate("x=>localStorage.setItem('edge-bets',x)",json.dumps(L))
  g.reload();g.wait_for_timeout(500);g.clock.run_for(3000)
  # after the games
  done['on']=1;g.clock.set_system_time(t0+datetime.timedelta(hours=25));g.clock.run_for(125000);g.wait_for_timeout(700);g.clock.run_for(500);nav('my');g.wait_for_timeout(200);0;sh(7)
  B=json.loads(g.evaluate("localStorage.getItem('edge-bets')"));r={x['p'][:8]:(x.get('r'),x.get('pl')) for x in B};0;ck('all settled',all(x.get('r') for x in B),r)
  t=g.evaluate("localStorage.getItem('edge-bets')");q=g.locator('#mydone [data-set]').first;q.click();q=g.locator('#mydone [data-set]').first;q.click();ck('removed',g.locator('#mydone .mb').count()==2)
  g.click('#myback');g.fill('#mypaste','junk');g.click('#mygo');ck('bad backup','not a backup' in g.inner_text('#mybad'));g.fill('#mypaste',t);g.click('#mygo');ck('restored',g.locator('#mydone .mb').count()==3)
  g.reload();g.wait_for_timeout(500);g.clock.run_for(3000);g.wait_for_timeout(200);ck('survives reload',g.locator('#mydone .mb').count()==3)
  ck('no overflow',g.evaluate('document.documentElement.scrollWidth')<=w);done['on']=0
with sync_playwright() as p:
  b=getattr(p,BROWSER).launch()
  for w in(390,1360):run(w)
finish(s)
