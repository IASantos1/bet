// The big international football competitions as BETBY (Sportradar) names them, under every variant:
// a stage ("UEFA Champions League, League Phase", "UEFA Nations League, Knockout stage"), an old name
// ("UEFA Europa Conference League"), a qualification ("World Cup Qualification, UEFA"). BETBY mode only:
// each comes in whatever the variant, under the sidebar's own name (FOOTBALL_TREE) when it has one.
// Women's and youth competitions still go by the usual rules (the women / youth checks run after this).

const key = (name) => String(name || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '');

// [pattern on the loose key, the name shown, the sidebar's region]
const RULES = [
  [/^uefachampionsleague/, 'UEFA Champions League', 'Europe'],
  [/^uefaeuropaleague/, 'UEFA Europa League', 'Europe'],
  [/^uefa(europa)?conferenceleague/, 'UEFA Conference League', 'Europe'],
  [/^uefanationsleague/, 'UEFA Nations League', 'Europe'],
  [/^uefasupercup/, 'UEFA Super Cup', 'Europe'],
  [/^(uefa)?euro(pean)?(championship)?(20\d\d)?(qualif|$|group|knockout|final|playoff)/, 'UEFA EURO', 'Europe'],
  [/^(fifa)?clubworldcup/, 'FIFA Club World Cup', 'World'],
  // The clubs' Intercontinental Cup (FIFA, since 2024) and its earlier rounds (Derby of the Americas, Challenger Cup).
  [/^(fifa)?intercontinentalcup|^fifaderbyoftheamericas|^fifachallengercup/, 'FIFA Intercontinental Cup', 'World'],
  [/^(fifa)?worldcup/, 'World Cup', 'World'],
  [/^(conmebol)?copaamerica/, 'Copa America', 'South America'],
  [/^(conmebol)?(copa)?libertadores/, 'Copa Libertadores', 'South America'],
  [/^(conmebol)?(copa)?sudamericana/, 'Copa Sudamericana', 'South America'],
  [/^(caf)?africacupofnations|^(caf)?africanationscup/, 'Africa Cup of Nations', 'Africa'],
  [/^(caf)?championsleague$|^cafchampionsleague/, 'CAF Champions League', 'Africa'],
  [/^(afc)?asiancup/, 'AFC Asian Cup', 'Asia'],
  [/^afcchampionsleague/, 'AFC Champions League', 'Asia'],
  [/^(concacaf)?goldcup/, 'CONCACAF Gold Cup', 'North America'],
  [/^concacafchampions(cup|league)/, 'CONCACAF Champions Cup', 'North America'],
  [/^concacafnationsleague/, 'CONCACAF Nations League', 'North America'],
  [/^internationalfriendl|^friendliesnationalteams|^friendlies$/, 'Friendlies. National Teams', 'World'],
  [/^clubfriendl/, 'Club Friendlies', 'World'],
];

const NOT_THESE = /women|woman|female|feminin|ladies|u1\d|u2\d|under\d|youth|junior|olympic|amateur|beach|futsal|esoccer|virtual/;

/**
 * { name, region } for a big international competition, or null. A qualification keeps its own name
 * ("World Cup Qualification, UEFA"): it is a different competition from the finals.
 */
export function internationalOf(name) {
  const k = key(name);
  // Women's, youth, beach and futsal competitions are not these: left to the usual rules, name untouched.
  if (!k || NOT_THESE.test(k)) return null;
  for (const [re, canon, region] of RULES) {
    if (!re.test(k)) continue;
    return { name: /qualif/.test(k) ? String(name) : canon, region };
  }
  return null;
}
