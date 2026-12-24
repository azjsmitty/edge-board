# Reads past seasons from the folder in HIST (sportsdataverse, nflverse and cfbfastR-data downloads).
import os; HIST=os.environ["HIST"]
import json,numpy as np,pandas as pd
cfb=json.load(open('cfb.json'))
def med(o,k):
  v=[b[k][0] for b in o[4].values() if k in b];return np.median(v) if v else None
C=np.array([(o[1],med(o,'s'),med(o,'t') or np.nan,o[2],o[3]) for o in cfb if med(o,'s') is not None],float) # year, away line, total, a,h
nf=pd.read_csv(HIST+'/nfldata/data/games.csv',low_memory=False).dropna(subset=['result','spread_line','total_line'])
N=np.array([(r.season,r.spread_line,r.total_line,r.away_score,r.home_score) for r in nf.itertuples()],float) # spread_line positive = home favoured => away line = +spread
J=json.load(open(HIST+'/hoopR-nba-data/nba/betting_lines/games-archive.json'));B=[]
for g in J:
  try:
    l=abs(float(g['line']));t=float(g['game_over_under']);home=g['favorite']==g['home_team_abbrev'];B.append((int(g['season']),l if home else -l,t,g['visit_team_score'],g['home_team_score']))
  except Exception:pass
B=np.array(B,float)
def rep(nm,X,cut,sd0,sdt0,KEYold,pw):
  m=X[:,3]-X[:,4];mu=-X[:,1];T=X[:,3]+X[:,4];tr=X[:,0]<cut;te=~tr
  print('==',nm,len(X),'years',X[:,0].min(),X[:,0].max(),'corr',np.corrcoef(m,mu)[0,1].round(3),'bias',(m-mu).mean().round(3))
  grid=np.arange(-90,91)
  def P(mu,sd,k):
    f=np.exp(-((grid[None]-mu[:,None])**2)/(2*sd*sd))*k[np.abs(grid)][None];return f/f.sum(1,keepdims=True)
  def ll(i,sd,k):return -np.log(P(mu[i],sd,k)[np.arange(i.sum()),(m[i]+90).astype(int)]+1e-12).mean()
  one=np.ones(91);old=np.array([KEYold.get(a,.85)**pw if pw else 1 for a in range(91)])
  k=one.copy();sd=np.std(m[tr]-mu[tr])
  for it in range(60):
    p=P(mu[tr],sd,k);e=np.array([p[:,np.abs(grid)==a].sum() for a in range(91)]);o=np.bincount(np.abs(m[tr]).astype(int),minlength=91)[:91];r=(o+30)/(e+30);k=np.clip(k*r,.03,6);k[0]=max(k[0],.02)
    if it%5==0:
      c=[(ll(tr,s,k),s) for s in np.arange(sd-1,sd+1.01,.1)];sd=min(c)[1]
  k/=np.mean(k[1:45]);print(' margin sd raw all',np.std(m-mu).round(2),'fit sd',round(sd,2),'| holdout logloss: smooth',ll(te,np.std(m[tr]-mu[tr]),one).round(4),'old site',ll(te,sd0,old).round(4),'fitted',ll(te,sd,k).round(4),'n',te.sum())
  # does a different spread size matter
  for a,b in((0,4),(4,10),(10,60)):
    i=(np.abs(mu)>=a)&(np.abs(mu)<b);print('   |spread|',a,b,i.sum(),'sd',np.std((m-mu)[i]).round(2),end='')
  print()
  ok=~np.isnan(X[:,2]);d=(T-X[:,2])[ok];print(' total sd',np.std(d).round(2),'site',sdt0,'bias',d.mean().round(2));
  for a,b in((0,np.nanmedian(X[:,2])),(np.nanmedian(X[:,2]),999)):
    i=(X[:,2]>=a)&(X[:,2]<b);print('   total',a,b,np.std((T-X[:,2])[i]).round(2),end='')
  print();return sd,{a:round(float(k[a]),2) for a in range(0,36)}
OLD={0:.1,1:.7,2:.7,3:2.55,4:.85,5:.7,6:1.15,7:1.7,8:.8,9:.4,10:1.25,11:.6,12:.45,13:.75,14:1.4,17:1.4,20:1.2,21:1.2,24:1.2}
i=N[:,0]>=2006;print(rep('NFL',N[i],2021,13.4,13.4,OLD,1));print(rep('CFB',C,2019,15.5,16,OLD,.5));print(rep('NBA',B,2023,12.5,18,OLD,0))

