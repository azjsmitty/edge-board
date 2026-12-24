# Reads past seasons from the folder in HIST (sportsdataverse, nflverse and cfbfastR-data downloads).
import os; HIST=os.environ["HIST"]
import pandas as pd,numpy as np,json,glob
from collections import defaultdict,Counter
f=HIST+'/cfbfastR-data/betting/csv/cfb_line_odds.csv.gz';B=pd.read_csv(f,low_memory=False);B=B[B.game_id.notna()&B.home_team_id.notna()&B.away_team_id.notna()];B['game_id']=B.game_id.astype(int)
S=pd.concat([pd.read_csv(p,low_memory=False) for p in glob.glob(HIST+'/cfbfastR-data/schedules/csv/*.csv')]).dropna(subset=['home_points','away_points']).drop_duplicates('game_id').set_index('game_id')
for c in('lines','odds'):B[c]=pd.to_numeric(B[c],errors='coerce')
B=B[B.odds.notna()&(B.odds.abs()>=100)&(B.odds.abs()<20000)];B['book']=B.book.astype(str).str.strip().str.upper();B=B[~B.book.str.contains('CONSENSUS')&(B.book!='NAN')&B.game_id.isin(S.index)]
T=B[B.market_type!='total'][['game_id','abbr','home_team_id','away_team_id']].drop_duplicates(['game_id','abbr']);C=defaultdict(Counter)
for r in T.itertuples():C[r.abbr][r.home_team_id]+=1;C[r.abbr][r.away_team_id]+=1
out=[];bad=0
for gid,g in B.groupby('game_id',sort=False):
  s=S.loc[gid];h,a=g.home_team_id.iloc[0],g.away_team_id.iloc[0]
  if int(s.home_id)!=int(h):
    if int(s.home_id)==int(a):h,a=a,h
    else:bad+=1;continue
  ab=[x for x in g[g.market_type!='total'].abbr.dropna().unique()]
  if len(ab)!=2:bad+=1;continue
  sc=lambda x,t:C[x][t]/max(1,sum(C[x].values())); d=sc(ab[0],a)+sc(ab[1],h)-sc(ab[0],h)-sc(ab[1],a)
  if abs(d)<.25:bad+=1;continue
  A,H=(ab[0],ab[1]) if d>0 else (ab[1],ab[0]);bk={}
  for (b,m),q in g.groupby(['book','market_type']):
    q=q.drop_duplicates('abbr',keep='last').set_index('abbr')
    if m=='total':
      k={str(i).lower():i for i in q.index}
      if 'over' in k and 'under' in k:
        o,u=q.loc[k['over']],q.loc[k['under']]
        if o.lines==u.lines and o.lines>20:bk.setdefault(b,{})['t']=[o.lines,o.odds,u.odds]
    elif A in q.index and H in q.index:
      x,y=q.loc[A],q.loc[H]
      if m=='spread':
        if x.lines==-y.lines:bk.setdefault(b,{})['s']=[x.lines,x.odds,y.odds]
      else:bk.setdefault(b,{})['m']=[x.odds,y.odds]
  out.append([int(gid),int(g.season.iloc[0]),int(s.away_points),int(s.home_points),bk])
json.dump(out,open('cfb.json','w'));print(len(out),'games',bad,'skipped');print(Counter(o[1] for o in out));print(out[4000])
# orientation check: favourite by spread should win more
w=[(np.median([v['s'][0] for v in o[4].values() if 's' in v]),o[2]-o[3]) for o in out if any('s' in v for v in o[4].values())];w=np.array(w);print('corr away line vs away margin',np.corrcoef(w[:,0],w[:,1])[0,1],'fav win',np.mean((w[:,0]<0)==(w[:,1]>0)))
