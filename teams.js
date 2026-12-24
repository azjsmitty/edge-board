// Team colors and short names for the game list. Teams that are not here take theirs from ESPN.
const TEAMS = (() => {
  const T = {
      NFL: '49ers SF aa0000|Bears CHI 0b162a|Bengals CIN b83a0c|Bills BUF 00338d|Broncos DEN c23a10|Browns CLE 311d00|Buccaneers TB a71930|Cardinals ARI 97233f|Chargers LAC 0a6fae|Chiefs KC c8102e|Colts IND 002c5f|Commanders WAS 5a1414|Cowboys DAL 003594|Dolphins MIA 00727a|Eagles PHI 004c54|Falcons ATL a71930|Giants NYG 0b2265|Jaguars JAX 006778|Jets NYJ 125740|Lions DET 0069a8|Packers GB 203731|Panthers CAR 0074a8|Patriots NE 002244|Raiders LV 1f1f1f|Rams LAR 003594|Ravens BAL 241773|Saints NO 6e5b34|Seahawks SEA 002244|Steelers PIT 1f1f1f|Texans HOU 03202f|Titans TEN 0c2340|Vikings MIN 4f2683',
      NBA: '76ers PHI 006bb6|Bucks MIL 00471b|Bulls CHI ce1141|Cavaliers CLE 860038|Celtics BOS 007a33|Clippers LAC 0c2340|Grizzlies MEM 445a85|Hawks ATL c8102e|Heat MIA 98002e|Hornets CHA 1d1160|Jazz UTA 3e2680|Kings SAC 5a2d81|Knicks NYK 0b5fa5|Lakers LAL 552583|Magic ORL 0077c0|Mavericks DAL 0053bc|Nets BKN 1f1f1f|Nuggets DEN 0e2240|Pacers IND 002d62|Pelicans NO 0c2340|Pistons DET 1d42ba|Raptors TOR b3112f|Rockets HOU ba0c2f|Spurs SAS 1f1f1f|Suns PHX 1d1160|Thunder OKC 0072a8|Timberwolves MIN 0c2340|Trail_Blazers POR c8202f|Warriors GSW 1d428a|Wizards WAS 002b5c',
      NHL: 'Avalanche COL 6f263d|Blackhawks CHI c8102e|Blue_Jackets CBJ 002654|Blues STL 002f87|Bruins BOS 1f1f1f|Canadiens MTL af1e2d|Canucks VAN 00205b|Capitals WSH c8102e|Devils NJ c8102e|Ducks ANA b34a00|Flames CGY c8102e|Flyers PHI c23c00|Golden_Knights VGK 6e5b34|Hurricanes CAR c8102e|Islanders NYI 00539b|Jets WPG 041e42|Kings LA 1f1f1f|Kraken SEA 001628|Lightning TB 002868|Mammoth UTA 2f5f7f|Maple_Leafs TOR 00205b|Oilers EDM 041e42|Panthers FLA 041e42|Penguins PIT 1f1f1f|Predators NSH 041e42|Rangers NYR 0038a8|Red_Wings DET c8102e|Sabres BUF 003087|Senators OTT c52032|Sharks SJ 006d75|Stars DAL 006847|Wild MIN 154734',
      'Premier League':
        'Arsenal ARS d3000a|Aston_Villa AVL 670e36|Bournemouth BOU b50e12|Brentford BRE c8102e|Brighton_and_Hove_Albion BHA 0057b8 Brighton|Burnley BUR 6c1d45|Chelsea CHE 034694|Coventry_City COV 2f6f9f Coventry|Crystal_Palace CRY 1b458f|Everton EVE 003399|Fulham FUL 1f1f1f|Hull_City HUL 9a5b00|Ipswich_Town IPS 0044a9 Ipswich|Leeds_United LEE 1d428a Leeds|Leicester_City LEI 003090 Leicester|Liverpool LIV c8102e|Manchester_City MCI 2f6f9f Man_City|Manchester_United MUN c70101 Man_United|Middlesbrough MID c8102e|Newcastle_United NEW 241f20 Newcastle|Nottingham_Forest NFO c8102e Nottm_Forest|Southampton SOU c8102e|Sunderland SUN c8102e|Tottenham_Hotspur TOT 132257 Tottenham|West_Ham_United WHU 7a263a West_Ham|Wolverhampton_Wanderers WOL 7a5c00 Wolves',
      'College football':
        'Alabama_Crimson_Tide ALA 9e1b32 Alabama|Arizona_Wildcats ARIZ 0c234b Arizona|Arizona_State_Sun_Devils ASU 8c1d40 Arizona_St|Arkansas_Razorbacks ARK 9d2235 Arkansas|Army_Black_Knights ARMY 1f1f1f Army|Auburn_Tigers AUB 0c2340 Auburn|BYU_Cougars BYU 002e5d BYU|Baylor_Bears BAY 154734 Baylor|Boise_State_Broncos BSU 0033a0 Boise_St|Boston_College_Eagles BC 8a100b Boston_Coll|California_Golden_Bears CAL 003262 California|Central_Michigan_Chippewas CMU 6a0032 C_Michigan|Clemson_Tigers CLEM b84a12 Clemson|Colorado_Buffaloes COLO 6e5b34 Colorado|Duke_Blue_Devils DUKE 003087 Duke|East_Carolina_Pirates ECU 592a8a E_Carolina|Florida_Gators FLA 0021a5 Florida|Florida_State_Seminoles FSU 782f40 Florida_St|Georgia_Bulldogs UGA ba0c2f Georgia|Georgia_Tech_Yellow_Jackets GT 003057 Ga_Tech|Houston_Cougars HOU c8102e Houston|Illinois_Fighting_Illini ILL 13294b Illinois|Indiana_Hoosiers IU 990000 Indiana|Iowa_Hawkeyes IOWA 1f1f1f Iowa|Iowa_State_Cyclones ISU c8102e Iowa_St|James_Madison_Dukes JMU 450084 J_Madison|Kansas_Jayhawks KU 0051ba Kansas|Kansas_State_Wildcats KSU 512888 Kansas_St|Kentucky_Wildcats UK 0033a0 Kentucky|LSU_Tigers LSU 461d7c LSU|Liberty_Flames LIB 0a254e Liberty|Louisville_Cardinals LOU ad0000 Louisville|Marshall_Thundering_Herd MRSH 00703c Marshall|Maryland_Terrapins MD c8102e Maryland|Memphis_Tigers MEM 003087 Memphis|Miami_Hurricanes MIA 005030 Miami|Michigan_Wolverines MICH 00274c Michigan|Michigan_State_Spartans MSU 18453b Michigan_St|Minnesota_Golden_Gophers MINN 7a0019 Minnesota|Mississippi_State_Bulldogs MSST 660000 Miss_St|Missouri_Tigers MIZ 1f1f1f Missouri|NC_State_Wolfpack NCST cc0000 NC_State|Navy_Midshipmen NAVY 00205b Navy|Nebraska_Cornhuskers NEB c8102e Nebraska|New_Mexico_Lobos UNM ba0c2f New_Mexico|North_Carolina_Tar_Heels UNC 2f6f9f N_Carolina|Northwestern_Wildcats NU 4e2a84 Northwestern|Notre_Dame_Fighting_Irish ND 0c2340 Notre_Dame|Ohio_State_Buckeyes OSU ba0c2f Ohio_St|Oklahoma_Sooners OU 841617 Oklahoma|Oklahoma_State_Cowboys OKST b84a12 Oklahoma_St|Ole_Miss_Rebels MISS 14213d Ole_Miss|Oregon_Ducks ORE 154733 Oregon|Penn_State_Nittany_Lions PSU 041e42 Penn_St|Pittsburgh_Panthers PITT 003594 Pitt|SMU_Mustangs SMU 0033a0 SMU|San_Diego_State_Aztecs SDSU a6192e SD_State|South_Carolina_Gamecocks SC 73000a S_Carolina|TCU_Horned_Frogs TCU 4d1979 TCU|Tennessee_Volunteers TENN b84a12 Tennessee|Texas_Longhorns TEX a34700 Texas|Texas_A&M_Aggies TAMU 500000 Texas_A&M|Texas_Tech_Red_Raiders TTU 1f1f1f Texas_Tech|Tulane_Green_Wave TUL 006747 Tulane|UCF_Knights UCF 1f1f1f UCF|UCLA_Bruins UCLA 2774ae UCLA|UNLV_Rebels UNLV b10202 UNLV|USC_Trojans USC 990000 USC|Utah_Utes UTAH c8102e Utah|Vanderbilt_Commodores VAN 1f1f1f Vanderbilt|Virginia_Cavaliers UVA 232d4b Virginia|Virginia_Tech_Hokies VT 630031 Va_Tech|Washington_Huskies WASH 4b2e83 Washington|West_Virginia_Mountaineers WVU 002855 W_Virginia|Wisconsin_Badgers WIS c5050c Wisconsin|Wyoming_Cowboys WYO 492f24 Wyoming',
    },
    out = {};
  for (const s in T) {
    out[s] = {};
    for (const t of T[s].split('|')) {
      const [n, ab, c, sh] = t.split(' ').map(x => x.replace(/_/g, ' '));
      out[s][n] = { ab, c: '#' + c, n: sh || n };
    }
  }
  return out;
})();
// White text has to stay readable on the color, so light ones are darkened
const shade = hex => {
  let v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  if (v.some(isNaN)) return '#3d4d46';
  const lum = () =>
    v
      .map(x => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
      .reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
  while (1.05 / (lum() + 0.05) < 4.6) v = v.map(x => Math.floor(x * 0.9));
  return '#' + v.map(x => x.toString(16).padStart(2, '0')).join('');
};
const learnTeam = (sp, name, ab, color, short) => {
  const L = (TEAMS[sp] ??= {});
  if (L[name] || !ab) return false;
  L[name] = { ab: String(ab).slice(0, 5), c: shade('#' + (color || '3d4d46')), n: short || name };
  return true;
};
const team = (sp, name) =>
  TEAMS[sp]?.[name] || {
    ab:
      name.split(/\s+/).length > 1
        ? name
            .split(/\s+/)
            .map(w => w[0])
            .join('')
            .slice(0, 4)
            .toUpperCase()
        : name.slice(0, 3).toUpperCase(),
    c: '#3d4d46',
    n: name,
  };
