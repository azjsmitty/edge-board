// Looks at which free prices exist for new sports and bet types. Read-only.
const j=async u=>{for(let i=0;i<4;i++){const r=await fetch(u,{signal:AbortSignal.timeout(25000)});if(r.status===429){await new Promise(z=>setTimeout(z,1500*(i+1)));continue}if(!r.ok)throw Error(r.status+' '+u.slice(0,120));return r.json()}throw Error('429')};
const K='https://external-api.kalshi.com/trade-api/v2';
const T=async(n,f)=>{try{await f()}catch(e){console.log('ERR',n,e.message)}};
await T('series',async()=>{
  const S=(await j(K+'/series?category=Sports')).series||[];console.log('kalshi sports series',S.length);
  const want=/^KX(NBA|NFL|NHL|NCAAF|NCAAMB|NCAAWB|EPL|MLS|UCL|LALIGA|SERIEA|BUNDES|LIGUE|UFC|ATP|WTA|PGA|LIV|GOLF|F1|NASCAR|INDY|SB|HEIS|BOX|MMA|LIGAMX|EFL|FACUP|UEL)/;
  // which of these have open markets right now
  const n=new Map(),ex=new Map();let c='';
  for(let i=0;i<60;i++){const r=await j(`${K}/events?status=open&limit=200&with_nested_markets=true${c?'&cursor='+encodeURIComponent(c):''}`);
    for(const e of r.events||[]){if(e.category!=='Sports')continue;const s=e.series_ticker;const o=n.get(s)||[0,0,0];o[0]++;o[1]+=(e.markets||[]).length;o[2]+=(e.markets||[]).filter(m=>+m.yes_ask_dollars>0&&+m.yes_bid_dollars>0&&m.yes_ask_dollars-m.yes_bid_dollars<=.05).length;n.set(s,o);if(!ex.has(s)&&e.markets?.[0]){const m=e.markets[0];ex.set(s,`${e.event_ticker} | ${e.title} | ${m.yes_sub_title} | ${m.floor_strike??''} | ${m.yes_bid_dollars}/${m.yes_ask_dollars}`)}}
    c=r.cursor;if(!c)break}
  console.log('open sports series',n.size);
  for(const[s,o]of[...n].sort((a,b)=>b[1][2]-a[1][2]))if(want.test(s)||o[2]>20)console.log('K',s,o.join('/'),ex.get(s));
});
const E='https://site.api.espn.com/apis/site/v2/sports/';
for(const p of['basketball/mens-college-basketball','tennis/atp','tennis/wta','mma/ufc','golf/pga','racing/f1','racing/nascar-premier','soccer/esp.1','soccer/ita.1','soccer/ger.1','soccer/fra.1','soccer/uefa.champions','soccer/usa.1','soccer/mex.1','soccer/eng.2','soccer/uefa.europa','soccer/ned.1','basketball/womens-college-basketball','football/nfl','basketball/nba'])
  await T(p,async()=>{const q=p.includes('mens-college')?'?groups=50&limit=400&dates=20261226-20270103':'?dates=20261224-20270103&limit=300';const r=await j(E+p+'/scoreboard'+q);const L=r.events||[];const C=L.flatMap(e=>e.competitions||e.groupings?.flatMap(g=>g.competitions)||[]);const o=C.filter(c=>c?.odds?.[0]);console.log('E',p,'events',L.length,'comps',C.length,'odds',o.length,L.slice(0,2).map(e=>e.name+' '+e.date).join(' ; '),JSON.stringify(o[0]?.odds?.[0]||'').slice(0,900))});
await T('futures',async()=>{for(const[s,l,y]of[['football','nfl',2026],['basketball','nba',2027],['hockey','nhl',2027],['football','college-football',2026],['basketball','mens-college-basketball',2027]]){const r=await j(`https://sports.core.api.espn.com/v2/sports/${s}/leagues/${l}/seasons/${y}/futures?limit=100`);console.log('FUT',l,r.count,(r.items||[]).map(i=>i.name+':'+(i.futures||[]).map(f=>f.provider?.name+' '+f.books?.length+' '+JSON.stringify(f.books?.[0])).join(',')).slice(0,12).join(' | ').slice(0,1800))}});
await T('poly types',async()=>{const r=await j('https://gamma-api.polymarket.com/sports/market-types');console.log('P types',JSON.stringify(r).slice(0,2500))});
await T('poly sports',async()=>{const r=await j('https://gamma-api.polymarket.com/sports');console.log('P sports',r.map(s=>s.sport+':'+s.tags).join(' ').slice(0,4000))});
const G='https://gamma-api.polymarket.com/markets?closed=false&limit=100&order=gameStartTime&ascending=true&game_start_time_min='+new Date().toISOString();
for(const t of['first_half_spreads','first_half_totals','first_half_moneyline','team_totals','first_quarter_moneyline','first_quarter_spreads','moneyline','child_moneyline','tennis_match_totals','ufc_method_of_victory'])
  await T(t,async()=>{const n={};let ex='';for(let off=0;off<600;off+=100){const M=await j(G+'&sports_market_types='+t+'&offset='+off);for(const m of M){const k=(m.events?.[0]?.slug||'').split('-')[0];n[k]=(n[k]||0)+1;ex=ex||[m.question,m.outcomes,m.line,m.bestBid,m.bestAsk,m.gameStartTime].join(' ~ ')}if(M.length<100)break}console.log('P',t,JSON.stringify(n).slice(0,700),ex)});
await T('core odds',async()=>{const sb=await j(E+'football/nfl/scoreboard?dates=20261224-20261228');for(const e of sb.events.slice(0,2)){const r=await j(`https://sports.core.api.espn.com/v2/sports/football/leagues/nfl/events/${e.id}/competitions/${e.id}/odds`);console.log('CORE',e.name,r.count,JSON.stringify(r.items?.map(i=>[i.provider?.name,Object.keys(i)])).slice(0,700));const pb=r.items?.[0]?.propBets?.$ref;if(pb){const p=await j(pb.replace('http:','https:')+(pb.includes('?')?'&':'?')+'limit=1000');const n={};for(const x of p.items||[])n[x.type?.name]=(n[x.type?.name]||0)+1;console.log('PROPBETS',p.count,JSON.stringify(n).slice(0,2500),JSON.stringify(p.items?.[0]).slice(0,700))}}});
