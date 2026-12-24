// Collects past closing lines from ESPN, to test and train the score projections. Read-only. Prints them packed, because that is the only way out of here.
import zlib from 'node:zlib';
const zz=ms=>new Promise(z=>setTimeout(z,ms));
const j=async u=>{for(let i=0;i<4;i++){try{const r=await fetch(u,{signal:AbortSignal.timeout(25000)});if(r.status===404)return null;if(r.ok)return await r.json()}catch{}await zz(800*(i+1))}return null};
const num=v=>{const x=typeof v==='string'?parseFloat(v.replace(/^[ou+]/i,'')):v;return Number.isFinite(x)?x:null};
const SP={NBA:['basketball','nba',[['2023-10-24','2024-06-20'],['2024-10-22','2025-06-24'],['2025-10-21','2026-06-24']],''],NHL:['hockey','nhl',[['2023-10-10','2024-06-26'],['2024-10-08','2025-06-24'],['2025-10-07','2026-06-24'],['2026-10-01','2026-12-23']],''],CFB:['football','college-football',[['2026-08-27','2026-12-23']],'&groups=80&limit=300'],CBB:['basketball','mens-college-basketball',[['2025-11-03','2026-04-08'],['2026-11-01','2026-12-23']],'&groups=50&limit=400']};
const many=async(L,n,f)=>{let i=0;await Promise.all(Array.from({length:n},async()=>{while(i<L.length){const k=i++;await f(L[k])}}))};
for(const[sp,[s,l,R,q]]of Object.entries(SP)){
  const days=[];for(const[a,b]of R)for(let t=+new Date(a);t<=+new Date(b);t+=864e5)days.push(new Date(t).toISOString().slice(0,10).replace(/-/g,''));
  const G=new Map();await many(days,10,async d=>{const x=await j(`https://site.api.espn.com/apis/site/v2/sports/${s}/${l}/scoreboard?dates=${d}${q}`);for(const e of x?.events||[]){const c=e.competitions[0],A=c.competitors.find(z=>z.homeAway==='away'),H=c.competitors.find(z=>z.homeAway==='home');if(!A||!H||e.status.type.completed!==true||e.season?.type===1)continue;G.set(e.id,[e.id,d,A.team.id,H.team.id,sp==='NHL'?A.team.abbreviation:0,sp==='NHL'?H.team.abbreviation:0,+A.score,+H.score,c.neutralSite?1:0])}});
  const out=[];let none=0;const L=[...G.values()];
  await many(L,16,async g=>{const o=await j(`https://sports.core.api.espn.com/v2/sports/${s}/leagues/${l}/events/${g[0]}/competitions/${g[0]}/odds?limit=20`);const I=(o?.items||[]).filter(i=>!/live|in-?play/i.test(i.provider?.name||''));const f=I.find(i=>/draft/i.test(i.provider?.name))||I.find(i=>/espn bet/i.test(i.provider?.name))||I[0];if(!f)return void none++;
    const sp_=num(f.spread),t=num(f.overUnder),ma=num(f.awayTeamOdds?.close?.moneyLine?.american??f.awayTeamOdds?.moneyLine),mh=num(f.homeTeamOdds?.close?.moneyLine?.american??f.homeTeamOdds?.moneyLine);out.push([...g,sp_,t,ma,mh])});
  console.log(sp,'games',L.length,'with a line',out.length,'none',none,JSON.stringify(out[0]));
  const z=zlib.gzipSync(JSON.stringify(out),{level:9}).toString('base64');for(let i=0;i<z.length;i+=4000)console.log('PACK',sp,String(i/4000).padStart(4,'0'),z.slice(i,i+4000));
}
