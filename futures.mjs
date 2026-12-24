// DraftKings' futures as ESPN shows them, once a day: who wins the title, the conference and the big awards. Writes futures.json for more.mjs.
import { writeFileSync } from 'node:fs';
import { NOW, read } from './shared.mjs';
const CORE = 'https://sports.core.api.espn.com/v2/sports/';
const get = async u => {
  const r = await fetch(u.replace(/^http:/, 'https:'), { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw Error(`${r.status} ${u.slice(0, 120)}`);
  return r.json();
};
const y = new Date(NOW).getUTCFullYear(),
  m = new Date(NOW).getUTCMonth(),
  fall = m < 6 ? y - 1 : y, // football seasons are named for the year they start, basketball and hockey for the year they end
  spring = m < 7 ? y : y + 1;
const WANT = [
  [
    'football',
    'nfl',
    fall,
    {
      'nfl-win': /super bowl.*win|^nfl - winner/i,
      'nfl-afc': /(afc|american football).*(conf|champ|win)/i,
      'nfl-nfc': /(nfc|national football conf).*(conf|champ|win)/i,
      'nfl-mvp': /season mvp/i,
      'nfl-opoy': /^offensive player/i,
      'nfl-dpoy': /^defensive player/i,
      'nfl-oroy': /^offensive rookie/i,
      'nfl-droy': /^defensive rookie/i,
      'nfl-coy': /^coach of/i,
    },
  ],
  [
    'basketball',
    'nba',
    spring,
    {
      'nba-win': /^nba - winner/i,
      'nba-east': /eastern conference - winner/i,
      'nba-west': /western conference - winner/i,
      'nba-mvp': /season mvp/i,
      'nba-roy': /rookie of the year/i,
      'nba-mip': /most improved/i,
    },
  ],
  ['hockey', 'nhl', spring, { 'nhl-win': /stanley cup|^nhl - winner/i, 'nhl-hart': /hart trophy/i }],
  ['football', 'college-football', fall, { 'cfb-win': /- championship$/i, 'cfb-final': /reach the championship game/i }],
  ['basketball', 'mens-college-basketball', spring, { 'cbb-win': /championship$|tournament.*winner|national champ/i }],
  ['baseball', 'mlb', m < 10 ? y : y + 1, { 'mlb-win': /world series.*win|^mlb - winner/i }],
  ['soccer', 'eng.1', fall, { 'epl-win': /winner|champion/i }],
  ['soccer', 'uefa.champions', fall, { 'ucl-win': /winner|champion/i }],
];
const Q = read('futures.json', { L: {}, names: {} });
for (const [s, l, season, W] of WANT)
  try {
    const I = (await get(`${CORE}${s}/leagues/${l}/seasons/${season}/futures?limit=100`)).items || [];
    console.log(
      `${l} ${season}: ${I.map(i => i.name)
        .join('; ')
        .slice(0, 900)}`,
    );
    for (const [k, re] of Object.entries(W)) {
      const i = I.find(i => re.test(i.name) && !/division|region|to make|seed/i.test(i.name)),
        B = i?.futures?.find(f => /draft/i.test(f.provider?.name || ''))?.books || [];
      const o = {};
      for (const b of B.slice(0, 60)) {
        const ref = (b.team || b.athlete)?.$ref,
          v = /^even$/i.test(b.value) ? 100 : +b.value;
        if (!ref || !(Math.abs(v) >= 100)) continue;
        const key = ref
          .match(/leagues\/([^/]+).*?\/(teams|athletes)\/(\d+)/)
          ?.slice(1)
          .join('/');
        if (key && !Q.names[key]) Q.names[key] = (await get(ref)).displayName;
        if (Q.names[key]) o[Q.names[key]] = v;
      }
      if (Object.keys(o).length > 2) Q.L[k] = { at: new Date(NOW).toISOString(), n: i.name, o };
      else if (Q.L[k] && NOW - new Date(Q.L[k].at) > 4 * 864e5) delete Q.L[k];
    }
  } catch (e) {
    console.error(`${l}: ${e.message}`);
  }
console.log(
  'Futures: ' +
    Object.entries(Q.L)
      .map(([k, v]) => `${k} ${Object.keys(v.o).length}`)
      .join(', '),
);
writeFileSync('futures.json', JSON.stringify(Q));
