// How does Kalshi settle halves, quarters and team totals? Compares its results with ESPN's score by period, counting overtime or not. Read-only.
const zz=ms=>new Promise(z=>setTimeout(z,ms));
const j=async u=>{for(let i=0;i<5;i++){const r=await fetch(u,{signal:AbortSignal.timeout(25000)});if(r.status===429){await zz(1500*(i+1));continue}if(!r.ok)throw Error(r.status+' '+u.slice(0,140));return r.json()}throw Error('429')};
const K='https://external-api.kalshi.com/trade-api/v2',E='https://site.api.espn.com/apis/site/v2/sports/';
const MON={JAN:'01',FEB:'02',MAR:'03',APR:'04',MAY:'05',JUN:'06',JUL:'07',AUG:'08',SEP:'09',OCT:'10',NOV:'11',DEC:'12'};
const nm=s=>String(s).toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g,'').trim();
const {CITY}=await import('../cities.mjs');
for(const[sp,S,path,ends]of[['NFL','KXNFL','football/nfl',['1HTOTAL','2HTOTAL','4QTOTAL','2HSPREAD','4QSPREAD','TEAMTOTAL','2H']],['NBA','KXNBA','basketball/nba',['1HTOTAL','2HTOTAL','4QTOTAL','2HSPREAD','TEAMTOTAL']],['NHL','KXNHL','hockey/nhl',['1PTOTAL','TEAMTOTAL']],['CFB','KXNCAAF','football/college-football',['2HTOTAL','4QTOTAL','TEAMTOTAL']]]){
  const days=new Map();
  for(const end of ends)try{
    let c='',M=[];for(let i=0;i<6;i++){await zz(200);const r=await j(`${K}/markets?series_ticker=${S+end}&status=settled&limit=1000${c?'&cursor='+encodeURIComponent(c):''}`);M.push(...(r.markets||[]));c=r.cursor;if(!c)break}
    if(M[0])console.log('RULE',sp,end,String(M[0].rules_primary).slice(0,420),'||',String(M[0].rules_secondary).slice(0,500));
    const T={reg:[0,0],ot:[0,0],regOT:[0,0],otOT:[0,0]};const seen=new Set();let used=0;
    for(const m of M){const t=m.event_ticker.split('-')[1],d=t.match(/^(\d\d)([A-Z]{3})(\d\d)/);if(!d||!m.result)continue;const day='20'+d[1]+MON[d[2]]+d[3];seen.add(day);if(seen.size>45)break;
      if(!days.has(day)){await zz(60);const x=(await j(`${E}${path}/scoreboard?dates=${day}${sp==='CFB'?'&groups=80&limit=300':''}`)).events||[];days.set(day,x.map(e=>{const C=e.competitions[0].competitors,A=C.find(x=>x.homeAway==='away'),H=C.find(x=>x.homeAway==='home');return{ab:[A.team.abbreviation,H.team.abbreviation],A,H,n:[A.team.name,H.team.name]}}))}
      const code=t.slice(7);const g=days.get(day).find(g=>code===g.ab[0]+g.ab[1]||(sp!=='CFB'&&code.startsWith(g.ab[0].slice(0,2))&&code.endsWith(g.ab[1].slice(-2))&&days.get(day).filter(z=>code.startsWith(z.ab[0].slice(0,2))&&code.endsWith(z.ab[1].slice(-2))).length===1));if(!g)continue;
      const per=x=>(x.linescores||[]).map(z=>+(z.value??z.displayValue)),a=per(g.A),h=per(g.H);if(a.length<3)continue;const reg=sp==='NHL'?3:4,sum=(v,i,k)=>v.slice(i,k).reduce((s,x)=>s+x,0);
      const R=end.startsWith('1H')?[0,2]:end.startsWith('2H')?[2,4]:end.startsWith('4Q')?[3,4]:end.startsWith('1P')?[0,1]:[0,reg];const Ro=[R[0],end.startsWith('1')?R[1]:99];const isOT=a.length>reg;
      const val=r=>{const x=sum(a,...r),y=sum(h,...r);const L=m.floor_strike;if(end.endsWith('TEAMTOTAL')||end.endsWith('SPREAD')){const y0=nm(m.yes_sub_title),c=CITY[sp];const A=c&&y0.startsWith(nm(c[g.n[0]]||g.n[0])),H=c&&y0.startsWith(nm(c[g.n[1]]||g.n[1]));if(!c||A===H)return null;return end.endsWith('SPREAD')?(A?x-y:y-x)>L:(A?x:y)>L}if(end==='2H')return null;return x+y>L};
      const yes=m.result==='yes';const p=val(R),q=val(Ro);if(p==null)continue;used++;T.reg[+(p===yes)]++;T.ot[+(q===yes)]++;if(isOT){T.regOT[+(p===yes)]++;T.otOT[+(q===yes)]++}}
    console.log('CHECK',sp,end,'markets',M.length,'used',used,'regulation wrong/right',T.reg.join('/'),'| with overtime',T.ot.join('/'),'| overtime games only: reg',T.regOT.join('/'),'ot',T.otOT.join('/'));
  }catch(e){console.log('ERR',sp,end,e.message)}
}
for(const t of['KXBOXING','KXUFCFIGHT','KXSB','KXLALIGAGAME','KXLALIGATOTAL','KXATPMATCH','KXPGATOUR'])try{const r=await j(`${K}/markets?series_ticker=${t}&status=settled&limit=3`);const m=r.markets?.[0];console.log('OLD',t,m&&JSON.stringify([m.ticker,m.event_ticker,m.status,m.result,m.yes_sub_title,m.close_time,m.settlement_ts]),String(m?.rules_secondary).slice(0,350))}catch(e){console.log('ERR',t,e.message)}
