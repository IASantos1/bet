// BETBY name matching — scores how close two team/player names are, and maps our sport slugs to the
// provider's ids. Used by the BETBY player-market collector (server/betby.js) to line one of our live games
// up with the matching BETBY event before reading its markets. (The old live mini-field engine that also
// lived here was removed; tennis/cricket use the SportScore court and the other sports the momentum graph.)
//
// It never touches odds, bets or settlement — only the name comparison.

// ---- team-name matching (same accent/case stripping the rest of the app uses) ----
// Club designators dropped before comparing names, so "FC Porto" vs "Porto", "Gence BC" vs "Gence" or
// "CE Sabadell FC" vs "Sabadell" still match. Covers football and basketball.
const STOP = new Set(['fc', 'cf', 'sc', 'ac', 'afc', 'cd', 'ca', 'sd', 'ud', 'sad', 'club', 'clube', 'de', 'do',
  'da', 'the', 'if', 'bk', 'fk', 'sk', 'u21', 'u20', 'u19', 'u23', 'b', 'bc', 'ce', 'cs', 'csu', 'csm', 'kk',
  'ec', 'asd', 'ssd', 'ad', 'us', 'usd', 'cska', 'bsc', 'calcio', 'basket', 'baloncesto',
  // Greek / Polish / Balkan athletic-club prefixes (generic designators like FC/BC, not an identity):
  // AO (Athlitikos Omilos), GS (Gymnastikos Syllogos), AS, OS, KS, GKS, RKS, MKS, AZS, TJ.
  'ao', 'gs', 'as', 'os', 'ks', 'gks', 'rks', 'mks', 'azs', 'tj', 'lfm']);
function tokens(name) {
  return String(name || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter((t) => t && t.length > 1 && !STOP.has(t));
}
const squash = (name) => tokens(name).join('');
const overlapOk = (ta, tb, inter) => inter >= 2 || (inter >= 1 && Math.min(ta.length, tb.length) === 1);

// Within one edit (insert/delete/substitute) of each other. Used only for long tokens, so near-identical
// transliterations / spellings still count as the same name — e.g. "Vrilissiakos" vs "Vrilisiakos" —
// without letting short words collide.
function withinOneEdit(a, b) {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) { // one substitution: the rest must be equal
    let j = i + 1;
    while (j < la && a[j] === b[j]) j++;
    return j === la;
  }
  const long = la > lb ? a : b, short = la > lb ? b : a; // one insertion/deletion
  let k = i;
  while (k < short.length && long[k + 1] === short[k]) k++;
  return k === short.length;
}
// How many of a's tokens appear in b, allowing a one-letter difference on long tokens (≥6).
function fuzzyInter(ta, setB, tb) {
  const out = [];
  for (const t of ta) {
    if (setB.has(t)) { out.push(t); continue; }
    if (t.length >= 6 && tb.some((u) => u.length >= 6 && withinOneEdit(t, u))) out.push(t);
  }
  return out;
}

// How close two team names are, 0..1. 1 = same once club words are stripped; high for one name inside the
// other (added city/suffix); the Jaccard of the tokens otherwise; a floor when a long distinctive token is
// shared (the club's own name, for transliterated cities).
export function scoreTeams(a, b) {
  const sa = squash(a), sb = squash(b);
  if (!sa || !sb) return 0;
  if (sa === sb) return 1;
  if (sa.length >= 4 && sb.length >= 4 && (sa.includes(sb) || sb.includes(sa))) return 0.9;
  const ta = tokens(a), tb = tokens(b);
  const setB = new Set(tb);
  const inter = fuzzyInter(ta, setB, tb);
  const union = new Set([...ta, ...tb]);
  const jaccard = union.size ? inter.length / union.size : 0;
  if (overlapOk(ta, tb, inter.length)) return Math.max(0.75, jaccard);
  if (inter.some((t) => t.length >= 7)) return Math.max(0.8, jaccard);
  return jaccard;
}
export function sameTeam(a, b) { return scoreTeams(a, b) >= 0.5; }

// Our sport slug → BETBY/Betradar sport id (the collector reads the BETBY event's sport from this).
export const SPORT_ID = { futebol: '1', basquetebol: '2', tenis: '5', hoquei: '4', andebol: '6', voleibol: '23', basebol: '3', criquete: '21', futamericano: '16', raguebi: '12', dardos: '22', tenismesa: '20', badminton: '31', futsal: '29', boxe: '10', mma: '117', snooker: '19' };
