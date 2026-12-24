# Uses every part of the page the way a visitor does, on phones and computers.
from common import *
import common
real = json.load(open(FIX + '/data.json'))
with sync_playwright() as p:
  b=getattr(p,BROWSER).launch()
  for name,port in(('edge-board',8271),):
    s=serve(port);auto=True
    for w,mob in[(w,w<900) for w in map(int,os.environ.get('WIDTHS','320,390,820,1100,1280,1920').split(','))]:
      c=b.new_context(viewport={'width':w,'height':800},timezone_id='America/Denver',is_mobile=bool(mob),has_touch=bool(mob));g=c.new_page();E=[];g.on('pageerror',lambda e:E.append(str(e)));mode={'espn':'ok','hang':0}
      def h(r):
        u=r.request.url
        if 'localhost' in u:
          if mode.get('data') and 'data.json' in u:return r.fulfill(json=mode['data'])
          return local(r)
        if 'espn' in u:
          if mode['espn']=='hang':mode['hang']+=1;return
          ev=[{'date':'2026-12-24T01:00Z','status':{'type':{'state':'in','shortDetail':'Q3 4:10'}},'competitions':[{'competitors':[{'homeAway':'home','score':'71','team':{'displayName':'Philadelphia 76ers','name':'76ers','shortDisplayName':'76ers'}},{'homeAway':'away','score':'66','team':{'displayName':'Houston Rockets','name':'Rockets','shortDisplayName':'Rockets'}}]}]}] if 'nba' in u else []
          return r.fulfill(json={'events':ev},headers={'access-control-allow-origin':'*'})
        r.abort()
      g.clock.install(time='2026-12-23T15:00:00-07:00' if not auto else '2026-12-23T18:40:00-07:00');g.route('**/*',h);g.goto(f'http://localhost:{port}/',wait_until='domcontentloaded');g.wait_for_timeout(300);g.clock.run_for(3000);g.wait_for_timeout(300)
      T=f'{name} {w}: ';nav=lambda i:(g.evaluate("i=>{const a=document.createElement('a');a.href='#'+i;document.body.append(a);a.click();a.remove()}",i),g.clock.run_for(50))
      ck(T+'loads, wait class gone',not g.evaluate("document.body.classList.contains('wait')") and g.locator('.game').count()>0)
      # in-place add matches a full redraw
      snap="()=>['tenlist','list','board','lockbody'].map(i=>document.getElementById(i).innerHTML)"
      nav('ten')
      if g.locator('.pick .add').count():
        g.locator('.pick .add').first.click();g.clock.run_for(100);x=g.evaluate(snap);g.reload(wait_until='domcontentloaded');g.wait_for_timeout(300);g.clock.run_for(3000);y=g.evaluate(snap);ck(T+'add in place = full redraw',x==y,[i for i in range(4) if x[i]!=y[i]])
        ck(T+'slip has 1',bool(re.search('1 bet',g.inner_text('#sbar'))));nav('games');g.locator('.cell').last.click();g.locator('#sbar').click();ck(T+'slip has 2',g.locator('#sbody li').count()==2,g.inner_text('#slip'));ck(T+'parlay text clean',clean(g.inner_text('#slip')))
        g.locator('#sbody li button').first.click();g.locator('#sbody li button').first.click();ck(T+'slip empties',g.locator('#sbody li').count()==0 and g.locator('main [aria-pressed=true][data-add],section [aria-pressed=true][data-add]').count()==0 and not g.locator('#slip').is_visible())
      for q,v in(('#who button','ten'),('#tabs button','picks'),('#types button','picks'),('#pstats button','players')):
        nav(v)
        for i in range(g.locator(q).count()):
          e=g.locator(q).nth(i)
          if not e.is_visible():continue
          e.click();g.clock.run_for(60)
          if g.locator(q).nth(i).get_attribute('aria-pressed')!='true':ck(T+q+str(i)+' selected',False)
          if not clean(g.inner_text('body')):ck(T+q+str(i)+' text',False)
      nav('ten');g.locator('#who button').first.click()
      # fast taps settle on the last choice
      n=g.locator('#sports button').count()
      g.evaluate("()=>{const f=i=>document.querySelectorAll('#sports button')[i].click();for(let i=1;i<document.querySelectorAll('#sports button').length;i++)f(i);f(0)}");g.clock.run_for(500);k=g.locator('.game').count();nav('ten');g.locator('#days button').last.click();g.clock.run_for(500);nav('games');ck(T+'fast taps settle',g.locator('.game').count()>=k and g.locator('#sports [aria-pressed=true]').count()==1)
      g.locator('[data-open]').first.click();g.wait_for_timeout(100);ck(T+'every sportsbook opens',g.locator('#sidebody .bk:visible' if w>=1180 else '.game .bk:visible').count()>=3);ck(T+'details clean',clean(g.inner_text('body')))
      if w<1180:g.locator('[data-open]').first.click();ck(T+'details close',g.locator('.game .bk').count()==0)
      else:
        a=g.inner_text('#sidebody h2');g.locator('[data-open]').nth(2).click();ck(T+'side panel follows',g.inner_text('#sidebody h2')!=a)
      g.locator('.star').nth(1).click();g.locator('#sports button').nth(1).click();g.clock.run_for(300);ck(T+'saved shows one',g.locator('.game').count()==1);g.locator('.star').first.click();g.clock.run_for(300);ck(T+'saved empty message','No saved games' in g.inner_text('#board'));g.locator('#sports button').first.click();g.clock.run_for(300)
      n=g.locator('.game').count();g.locator('#gbtn').click();ck(T+'more games',g.locator('.game').count()>n)
      g.fill('#find','zzzz');ck(T+'search none','No games match' in g.inner_text('#board'));g.fill('#find','lakers');ck(T+'search finds',g.locator('.game').count()>=1);g.fill('#find','')
      nav('check');g.fill('#co','-105');ck(T+'price check',clean(g.inner_text('#check')) and '$' in g.inner_text('#ans') or 'No book' in g.inner_text('#ans'));g.fill('#co','5');ck(T+'bad odds message','Enter a line' in g.inner_text('#ans'))
      nav('picks');g.fill('#stake','250');g.clock.run_for(200);ck(T+'stake',clean(g.inner_text('#top')));g.fill('#stake','');g.clock.run_for(200);ck(T+'blank stake',clean(g.inner_text('body')));g.fill('#stake','100')
      for v in('games','ten','top','picks','proj','money','hot','check','players','my','mine','record','how'):
        nav(v);g.clock.run_for(100);ck(T+v+' shows alone',g.evaluate("[...document.querySelectorAll('main>section')].filter(e=>e.offsetParent).map(e=>e.id).join()")==v);TV=T+v+' '
        ck(TV+'no sideways scroll',g.evaluate('document.documentElement.scrollWidth')<=w)
        clip=g.evaluate("()=>[...document.querySelectorAll('.cell b,.cell span,.ab,.three b,.bk td,.px,.price,.ev span,h2,h3,#pick,.gh span,.pick p,.facts b')].filter(e=>e.offsetParent&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline').map(e=>e.textContent+' '+e.scrollWidth+'>'+e.clientWidth+' '+e.tagName+e.className).slice(0,6)");ck(TV+'no cut-off text',not clip,clip)
        if mob:
          small=g.evaluate("()=>[...document.querySelectorAll('button,summary,select,nav a,#subs a')].filter(e=>e.offsetParent&&(e.getBoundingClientRect().height<40)).map(e=>e.textContent.trim()+Math.round(e.getBoundingClientRect().height)).slice(0,5)");ck(TV+'tap targets 40px+',not small,small)
      for n,v in(('Picks','picks'),('Props','props'),('Record','record'),('Games','games')):
        g.locator('nav a',has_text=n).click();g.clock.run_for(100);ck(T+'tab '+n,g.evaluate('document.body.dataset.v')==v and g.locator('nav a[aria-current]').inner_text().strip()==n)
      g.evaluate("scrollTo(0,900)");y0=g.evaluate('scrollY');g.locator('nav a',has_text='Picks').click();g.go_back();g.wait_for_timeout(200);ck(T+'back button returns to place',g.evaluate('document.body.dataset.v')=='games' and abs(g.evaluate('scrollY')-y0)<5,(y0,g.evaluate('scrollY')))
      g.reload(wait_until='domcontentloaded');g.wait_for_timeout(300);g.clock.run_for(3000);g.wait_for_timeout(200)
      if auto and w in(390,1280):
        ck(T+'game not on board shows live','Rockets' in g.inner_text('#scores') and '71' in g.inner_text('#scores'),g.inner_text('#scores')[:100]);ck(T+'score 66','66' in g.inner_text('#scores'))
        mode['espn']='hang';g.clock.run_for(121000);g.wait_for_timeout(200);a=mode['hang'];g.wait_for_timeout(15500);mode['espn']='ok';g.clock.run_for(121000);g.wait_for_timeout(500);ck(T+'recovers from a stalled feed',a>0 and 'checked' in g.inner_text('#pulse').lower(),(a,g.inner_text('#pulse')))
        # new odds file: reloads and returns to the same place
        g.evaluate("scrollTo({top:900,behavior:'instant'})");AT="()=>{const a=[...document.querySelectorAll('.game')].find(e=>e.getBoundingClientRect().bottom>130);return a.dataset.g+Math.round(a.getBoundingClientRect().top/12)}";a0=g.evaluate(AT);g.evaluate("document.activeElement.blur()");m=json.loads(json.dumps(real));m['stamps']['NBA'][1]='2026-12-24T01:39:00.000Z';mode['data']=m;g.evaluate('window.old=1');g.clock.run_for(121000);g.wait_for_timeout(1500);g.clock.run_for(3000);g.wait_for_timeout(800);g.clock.run_for(1000);g.wait_for_timeout(300);ck(T+'reload for new odds',g.evaluate('window.old')is None);y=g.evaluate('scrollY');ck(T+'keeps place',g.evaluate(AT)==a0,(a0,g.evaluate(AT)))
      ck(T+'no errors',not E,E);c.close()
finish(s)
