// Looks at ESPN's DraftKings props. Read-only.
const j=async u=>{const r=await fetch(u.replace('http:','https:'),{signal:AbortSignal.timeout(25000)});if(!r.ok)throw Error(r.status+' '+u);return r.json()};
const E='https://site.api.espn.com/apis/site/v2/sports/';
for(const[p,s,l]of[['football/nfl','football','nfl'],['basketball/nba','basketball','nba'],['hockey/nhl','hockey','nhl'],['football/college-football','football','college-football'],['soccer/eng.1','soccer','eng.1'],['basketball/mens-college-basketball','basketball','mens-college-basketball']])try{
 let sb=await j(E+p+'/scoreboard'+(p.includes('mens')?'?groups=50':p.includes('nba')?'?dates=20261225':p.includes('nhl')?'?dates=20261226':''));let k=0;
 for(const e of sb.events){if(e.status.type.state!=='pre')continue;const r=await j(`https://sports.core.api.espn.com/v2/sports/${s}/leagues/${l}/events/${e.id}/competitions/${e.id}/odds`);const pb=r.items?.map(i=>i.propBets?.$ref).find(Boolean);console.log(p,e.name,e.date,'odds',r.count,!!pb);if(!pb){if(++k>2)break;continue}
  const q=await j(pb+(pb.includes('?')?'&':'?')+'limit=1000');const n={};for(const x of q.items||[]){const t=x.type.name;(n[t]||=[]).push(x)}
  for(const[t,L]of Object.entries(n)){const f=L[0],g=L[1];const s=x=>x&&JSON.stringify({a:x.athlete?.$ref?.match(/athletes\/(\d+)/)?.[1],t:x.team?.$ref?.match(/teams\/(\d+)/)?.[1],o:x.odds,c:x.current,...Object.fromEntries(Object.entries(x).filter(([k])=>!['competition','athlete','team','provider','type','odds','current','open','lastUpdated','$ref'].includes(k)))});console.log('PB',l,t,L.length,s(f).slice(0,330),(s(g)||'').slice(0,330))}break}
}catch(x){console.log('ERR',p,x.message)}
