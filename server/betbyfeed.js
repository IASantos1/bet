// BETBY as a main source of the board: its matches, names, leagues, live state and main markets written
// as our own events (source 'betby') and selections, so the site shows, prices and settles them like
// any other (markets.js / betting.js). It reads the collector's in-memory stores (betby.js), which follow
// the live and pre-match feeds; it never asks BETBY anything itself.
//
// Feed shape (confirmed from real data, admin → BETBY → "Amostra de jogos BETBY"):
//   desc   { scheduled (unix s), type: 'match', virtual?, sport, category, tournament,
//            competitors: [{ id, name, abbreviation?, country_code? }] }
//   state  { status, match_status, clock?: { match_time: 'MM:SS', stopped?, timestamp } }
//            status: 0 not started · 1 live · 2 suspended · 3 ended · 4 closed (confirmed) · 5 cancelled
//            · 6 delayed · 7 interrupted · 8 postponed · 9 abandoned
//            match_status (Betradar): 6 / 7 halves · 31 half time · 32 awaiting extra time · 41 / 42 extra
//            time · 33 extra time break · 34 awaiting penalties · 50 penalties · 100 ended · 110 after
//            extra time · 120 after penalties · 8–12 tennis sets · 13–16 quarters…
//   score  { home_score, away_score, statistics?: { corners, yellow_cards, red_cards… },
//            period_scores: [{ match_status_code, number, home_score, away_score }],
//            home_gamescore?, away_gamescore?, current_server? (tennis) }
//   markets { marketId: { variant: { outcomeId: { k: odd, b: 1 when blocked } } } }
//
// Which source the site shows is the setting 'feed.primary' ('winhouse' | 'betby'): the other source's
// games stay in the database (their bets settle as before) but leave the lists (app.js loadEvents).
import { nowIso, tx, getSetting } from './db.js';
import { SPORT_ID } from './betby-match.js';
import { blockReason, allowedLeagues, leagueTerms, LEAGUE_TREES } from './winhouse.js';
import { config } from './config.js';
import { tourOf } from './tennistours.js';
import { internationalOf } from './intlfootball.js';
import { betbyDecide, betbyResult, cancelledStatus, endedStatus } from './betbysettle.js';
import { settleEvent, settleBet } from './betting.js';
import { lockedGoalOutcome } from './markets.js';

export const SOURCE = 'betby';
const SPORT_BY_ID = Object.fromEntries(Object.entries(SPORT_ID).map(([slug, id]) => [id, slug]));
// Every other real sport BETBY lists, by its name in the feed (e-sports and video games never: they match
// none of these, and ESPORT keeps them out whatever their name).
const SPORT_BY_NAME = [
  [/^floorball$/i, 'floorball'], [/^golf$/i, 'golfe'], [/aussie rules|australian football/i, 'aussierules'], [/^cycling$/i, 'ciclismo'],
  [/^field hockey$/i, 'hoqueicampo'], [/^water ?polo$/i, 'polo'], [/^squash$/i, 'squash'], [/^lacrosse$/i, 'lacrosse'],
  [/formula ?1|^f1$/i, 'formula1'], [/motogp|motorcycl|^speedway$/i, 'motogp'], [/^bowl(s|ing)$/i, 'bowling'], [/rugby union/i, 'rugbyunion'],
  [/beach volley/i, 'voleipraia'], [/beach soccer/i, 'futpraia'], [/^bandy$/i, 'bandy'], [/gaelic football/i, 'gaelico'], [/hurling/i, 'hurling'],
  [/^netball$/i, 'netball'], [/pes[aä]pallo/i, 'pesapallo'], [/^kabaddi$/i, 'kabaddi'], [/^curling$/i, 'curling'], [/^chess$/i, 'xadrez'],
  [/alpine|ski jumping|biathlon|cross.country|nordic|freestyle ski|snowboard/i, 'esqui'], [/motorsport|nascar|indycar|stock car|touring car|rally/i, 'motorismo'],
  [/^softball$/i, 'softbol'], [/trotting|horse racing/i, 'cavalos'], [/^rugby league$/i, 'raguebi'], [/^athletics$/i, 'atletismo'],
  [/^surfing$/i, 'surf'], [/^sumo$/i, 'sumo'], [/^sailing$/i, 'vela'], [/^basketball 3x3$/i, 'basquete3x3'], [/^padel/i, 'padel'],
];
const ESPORT = /e-?sports?|counter.?strike|dota|league of legends|valorant|overwatch|rainbow|call of duty|starcraft|warcraft|king of glory|mobile legends|rocket league|halo|apex|pubg|tekken|mortal kombat|street fighter|\bfc ?\d{2}\b|fifa|2k\d{2}|efootball|ebasket|cyber|slot|virtual|simulat/i;
/** Our sport for a BETBY sport id (its name in the feed for the less common ones), or null (e-sports, unknown). */
export function sportSlug(id, dict) {
  const known = SPORT_BY_ID[String(id)];
  if (known) return known;
  const name = String(dict?.sports?.[String(id)]?.name || '');
  if (!name || ESPORT.test(name)) return null;
  return SPORT_BY_NAME.find(([re]) => re.test(name))?.[1] || null;
}

/** The site's main source of games: 'winhouse' (default) or 'betby'. */
export const primarySource = (db) => (getSetting(db, 'feed.primary', 'winhouse') === 'betby' ? 'betby' : 'winhouse');

/**
 * The switch between the two sources: the one in use receives everything ('on'); the other receives nothing
 * ('off'), except while bets on its games are still open — then only what settles them ('settle': live
 * scores and final results), until the last one is settled.
 */
export function feedModes(db) {
  const primary = primarySource(db);
  const open = (source) => !!db.prepare(`SELECT 1 FROM bet_legs l JOIN events e ON e.id = l.event_id
    WHERE l.status = 'open' AND e.source = ? LIMIT 1`).get(source);
  const mode = (source) => (primary === source ? 'on' : open(source) ? 'settle' : 'off');
  return { primary, winhouse: mode('winhouse'), betby: mode(SOURCE) };
}

// Simulated / e-sports fixtures dressed as real ones ("Indiana '98 (Jackson) (E)", "ESB Serie A (2x4 min)").
const FAKE = /\(E\)|\(\d+x\d+ ?min\)|\bE-?soccer\b|\bEbasket|\bcyber|\bvirtual\b|\bsimulated\b|\besports?\b/i;
// The pre-match board: games starting within the next 180 days. Beyond the next 2 days, a game the feed
// sends with no price gets its full list every 6 h (kept a day), so it shows with its odds.
const PREMATCH_DAYS = 180;
// Pre-match games whose full lists are fetched ahead (the rest when someone opens them): BETBY rate-limits
// the per-game endpoint (HTTP 503 "rl-ev"), so the background only covers the next 2 days.
const FULL_AHEAD_DAYS = 2;
// A game in play gone from both feeds: hidden at once (its score would freeze); finished when BETBY last
// said it had ended, else left for the operator / the WinHouse confirmation.
// An ended match (status 3, or match status 100+): it leaves the live list at once, its prices close, and
// it settles once BETBY confirms the result (4) or after this short wait (the score had a minute to be
// corrected). A wrong result can still be reopened by the operator (Liquidação).
const ENDED_GRACE_MS = 60_000;

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
const lineOf = (variant, key) => { const m = new RegExp(`(?:^|\\|)${key}=(-?\\d+(?:\\.\\d+)?)`).exec(String(variant || '')); return m ? Number(m[1]) : null; };
// Lines our markets settle: whole and half lines (a quarter line — Asian 0.25 / 0.75 — splits the stake).
const plainLine = (x) => x !== null && Math.abs(x * 2 - Math.round(x * 2)) < 1e-9;
const fmt = (x) => String(Math.abs(x)).replace(/\.0+$/, '');

/**
 * One BETBY market → our selections: [{ market, code, outcome }] (outcome: BETBY's outcome id).
 * Only the markets we settle automatically; the rest are left out for now.
 */
export function mapMarket(marketId, variant, outcomes) {
  const id = String(marketId);
  const out = [];
  const add = (market, code, outcome) => { if (outcome in (outcomes || {})) out.push({ market, code, outcome }); };
  if (id === '1') { add('1x2', '1', '1'); add('1x2', 'X', '2'); add('1x2', '2', '3'); }
  else if (id === '10') { add('dc', '1X', '9'); add('dc', '12', '10'); add('dc', 'X2', '11'); }
  else if (id === '11') { add('dnb', '1', '4'); add('dnb', '2', '5'); }
  else if (id === '29') { add('btts', 'Y', '74'); add('btts', 'N', '76'); }
  else if (id === '186' || id === '219' || id === '340') { add('ml', '1', '4'); add('ml', '2', '5'); } // winner (incl. overtime / super over)
  else if (id === '18' || id === '225' || id === '314') { // total (goals / points incl. overtime / sets)
    const t = lineOf(variant, 'total');
    if (plainLine(t) && t > 0) { add('ou', `O${fmt(t)}`, '12'); add('ou', `U${fmt(t)}`, '13'); }
  } else if (id === '16' || id === '223' || id === '188') { // handicap (goals / points incl. overtime / sets)
    const h = lineOf(variant, 'hcp');
    if (plainLine(h)) { add('hcp', `1${h < 0 ? '-' : '+'}${fmt(h)}`, '1714'); add('hcp', `2${-h < 0 ? '-' : '+'}${fmt(h)}`, '1715'); }
  } else if (id === '202') { // set N winner (tennis)
    const n = lineOf(variant, 'setnr');
    if (n >= 1 && n <= 5) { add('pw', `${n}:1`, '4'); add('pw', `${n}:2`, '5'); }
  }
  return out;
}

// Tennis games markets, taken as our own codes only when the catalog names them so (total / handicap
// of GAMES, whole match or one set): they then settle by themselves on the games of each set.
const GAMES_NAME = /\b(jogos|games)\b/i;
export function gamesMarket(marketId, variant, outcomes, named) {
  const id = String(marketId);
  // One player's games ("{$competitor1} total games"), odd / even, exact or ranges: not ours.
  const tpl = String(named?.template ?? named?.name ?? '');
  if (!named || !GAMES_NAME.test(named.name) || /competi|player|jogador|\$|%|\bpar\b|[ií]mpar|odd|even|exat|exact|interval|range|\bou\b|&/i.test(tpl)) return null;
  const out = [];
  const add = (market, code, outcome) => { if (outcome in (outcomes || {})) out.push({ market, code, outcome }); };
  const t = lineOf(variant, 'total'); const h = lineOf(variant, 'hcp'); const n = lineOf(variant, 'setnr');
  const half = (x) => x !== null && Math.abs(x * 2 - Math.round(x * 2)) < 1e-9 && !Number.isInteger(x);
  if (/total/i.test(named.name) && half(t) && t > 0) {
    if (n === null) { add('gou', `O${fmt(t)}`, '12'); add('gou', `U${fmt(t)}`, '13'); }
    else if (n >= 1 && n <= 5) { add('pou', `${n}:O${fmt(t)}`, '12'); add('pou', `${n}:U${fmt(t)}`, '13'); }
  } else if (/handicap/i.test(named.name) && plainLine(h) && n === null) {
    add('ghcp', `1${h < 0 ? '-' : '+'}${fmt(h)}`, '1714'); add('ghcp', `2${-h < 0 ? '-' : '+'}${fmt(h)}`, '1715');
  }
  return out.length ? out : null;
}

// The markets mapMarket turns into our own codes: their other lines (quarter lines) are left out.
const MAPPED = new Set(['1', '10', '11', '29', '186', '219', '340', '18', '225', '314', '16', '223', '188', '202']);
const clean = (v) => String(v || '').replace(/[~|\n\r]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);

/**
 * Every other BETBY market → 'x' selections ("<market id>~<market name>~<outcome name>"), named from the
 * catalog: corners, cards, halves, correct score, players… [{ market: 'x', code, outcome }]. `named` is
 * the collector's namedMarket(ev, marketId, variant). Football player markets we settle ourselves
 * (scorers: the player-market path) stay out, so they are not offered twice.
 */
// BETBY's flash bets: a time window shorter than 5 minutes ("from=58:05|to=58:19" — the 14-second "spin"
// 60255, the next-minute 60100). Read every few seconds at best, they would be over before they show: never offered.
export function shortWindow(variant) {
  const m = /(?:^|\|)from=(\d+):(\d+)\|to=(\d+):(\d+)/.exec(String(variant || ''));
  if (!m) return false;
  const from = Number(m[1]) * 60 + Number(m[2]); const to = Number(m[3]) * 60 + Number(m[4]);
  return to - from < 300;
}
export function specialMarket(marketId, variant, outcomes, named, sport) {
  const id = String(marketId);
  // Market 1 in basketball / American football / baseball is the regular-time 1X2 (a draw possible): an extra market there.
  const regular1x2 = id === '1' && ['basquetebol', 'futamericano', 'basebol'].includes(sport);
  if ((MAPPED.has(id) && !regular1x2) || !/^\d{1,6}$/.test(id) || !named) return [];
  if (id === '60255' || shortWindow(variant)) return [];
  if (sport === 'futebol' && named.player && named.kind) return [];
  const group = clean(named.name);
  if (!group) return [];
  const out = [];
  for (const oid of Object.keys(outcomes || {})) {
    const label = clean(named.outcome(oid));
    if (label) out.push({ market: 'x', code: `${id}~${group}~${label}`, outcome: oid });
  }
  return out;
}

/** Tennis in play for the scoreboard: the set in play, the games of each set, the point and who serves. */
export function tennisOf(score) {
  if (!score) return null;
  const sets = (Array.isArray(score.period_scores) ? score.period_scores : [])
    .filter((p) => Number.isFinite(Number(p?.home_score)) && Number.isFinite(Number(p?.away_score)))
    .sort((a, b) => Number(a.number) - Number(b.number)).map((p) => [Number(p.home_score), Number(p.away_score)]);
  const pt = (v) => (v == null || v === '' ? null : String(v).toUpperCase() === 'A' || String(v) === '50' ? 'A' : String(v));
  const h = pt(score.home_gamescore); const a = pt(score.away_gamescore);
  const server = Number(score.current_server) === 1 ? 'home' : Number(score.current_server) === 2 ? 'away' : null;
  if (!sets.length && h === null) return null;
  return { set: sets.length || 1, sets, point: h !== null && a !== null ? `${h}-${a}` : null, server };
}

const lineOfCode = (code) => { const m = /^([OU])(\d+(?:\.\d+)?)$/.exec(String(code)); return m ? { side: m[1], line: Number(m[2]) } : null; };
// An over / under line the running count has passed: decided for good (counts only go up).
const passed = (code, count) => { const l = lineOfCode(code); return !!l && Number.isFinite(count) && count > l.line; };

/**
 * In play: which of a game's selections the score has already decided (so they are closed, not
 * offered): full-match totals passed, both teams scored, tennis games totals passed, a finished set's
 * markets, and BETBY's own markets that its settlement rules already decide (betbysettle.js).
 */
// Betradar's match status → the period in play (1st half 6, 2nd half 7, sets 8–12, quarters 13–16, periods
// 1–5; a break after period k means period k is over: half time 31, breaks 301–303).
const MS_PERIOD = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 1, 7: 2, 8: 1, 9: 2, 10: 3, 11: 4, 12: 5, 13: 1, 14: 2, 15: 3, 16: 4, 31: 2, 301: 2, 302: 3, 303: 4 };
/** The period in play (1, 2, 3…), from the match status or, failing it, the periods the score lists. */
export function currentPeriod(matchStatus, periods) {
  return Math.max(MS_PERIOD[Number(matchStatus)] || 0, Array.isArray(periods) ? periods.length : 0);
}
const PERIOD_SPEC = /(?:^|[|&])(setnr|quarternr|periodnr|inningnr|mapnr|framenr)=(\d+)/;
// Sports played in quarters (their half time is the break after the 2nd quarter).
const QUARTER_SPORTS = new Set(['basquetebol', 'futamericano', 'netball']);
// Betradar statuses past regular time (extra time, overtime, penalties, after them): both halves are over.
const PAST_REGULAR = new Set([32, 33, 34, 40, 41, 42, 50, 110, 120]);
/**
 * The half in play: 1, 2, or 3 once both are over (extra time / overtime). Football, futsal, handball,
 * rugby… from the half statuses (6 / 7, half time 31); basketball and American football from the quarters
 * (the break after the 2nd quarter, 302, is half time). 0 when not known.
 */
export function currentHalf(sport, matchStatus, periods) {
  const ms = Number(matchStatus);
  if (PAST_REGULAR.has(ms)) return 3;
  if (ms === 6 || ms === 13 || ms === 14 || ms === 301) return 1;
  if (ms === 7 || ms === 31 || ms === 302 || ms === 15 || ms === 16 || ms === 303) return 2;
  const n = Array.isArray(periods) ? periods.length : 0;
  if (QUARTER_SPORTS.has(sport)) return n >= 3 ? 2 : n ? 1 : 0;
  return n >= 3 ? 3 : n;
}
// A market's period read from its name ("1.ª parte - Total", "2nd half 1x2", "Resultado ao intervalo",
// "1.º quarto - Vencedor", "3.º período"): { kind: 'half' | 'period', n }, or null. Half time / full time
// ("Intervalo/Final") is about the whole match: not a period market.
const HALF_RE = /(?:^|[^\d])(\d)\s*\.?\s*(?:[ªºo°a]|st|nd|rd|th)?\s*(?:parte|tempo|half|metade)\b|\b(primeira|primeiro|segunda|segundo|first|second)\s+(?:parte|tempo|half|metade)\b/i;
const PER_RE = /(?:^|[^\d])(\d)\s*\.?\s*(?:[ªºo°a]|st|nd|rd|th)?\s*(?:quarto|quarter|per[ií]odo|period)\b/i;
export function periodOfName(group) {
  const g = String(group || '');
  if (!g || g.includes('/') || /\bfinal\b|full.?time|\bft\b/i.test(g)) return null;
  const h = HALF_RE.exec(g);
  if (h) return { kind: 'half', n: h[1] ? Number(h[1]) : /^(primeir|first)/i.test(h[2]) ? 1 : 2 };
  if (/\bintervalo\b|half.?time/i.test(g)) return { kind: 'half', n: 1 };
  const q = PER_RE.exec(g);
  return q ? { kind: 'period', n: Number(q[1]) } : null;
}
/**
 * In play, is this price for a period that is already over (the 1st set's correct score once the 2nd set
 * has started, a finished quarter, a game of tennis already played)? Those markets leave the page.
 */
export function periodOver(p, cur, sport, periods, half = 0) {
  // A half's markets (by the half number in the line, or in the market's name): gone once that half is over.
  if (p.market === 'x' && sport !== 'tenis') {
    const hn = /(?:^|[|&])halfnr=(\d+)/.exec(String(p.ids?.[1] || ''));
    const code = String(p.code || ''); const i = code.indexOf('~'); const j = code.indexOf('~', i + 1);
    const named = i > 0 && j > i ? periodOfName(code.slice(i + 1, j)) : null;
    if (hn) return half > Number(hn[1]);
    if (named?.kind === 'half') return half > named.n;
    if (named?.kind === 'period' && cur > named.n && !PERIOD_SPEC.test(String(p.ids?.[1] || ''))) return true;
  }
  if (!(cur > 1) && sport !== 'tenis') return false;
  if (['pw', 'pou', 'phcp', 'poe'].includes(p.market)) {
    const m = /^(\d+):/.exec(p.code);
    return !!m && Number(m[1]) < cur;
  }
  if (p.market !== 'x' || !p.ids) return false;
  const v = String(p.ids[1] || '');
  const m = PERIOD_SPEC.exec(v);
  if (!m) return false;
  const n = Number(m[2]);
  if (n < cur) return true;
  // Tennis: a game of the current set already played ("setnr=2|gamenr=5" once the 6th game is on).
  const g = /(?:^|[|&])gamenr=(\d+)/.exec(v);
  if (sport === 'tenis' && g && n === cur && Array.isArray(periods) && periods[cur - 1]) {
    const played = periods[cur - 1][0] + periods[cur - 1][1];
    return Number(g[1]) <= played;
  }
  return false;
}

// Football (and futsal) past regular time: Betradar 32 awaiting extra time, 41 / 33 / 42 extra time and its break,
// 40 overtime; 34 awaiting penalties, 50 penalties.
const EXTRA_PHASE = new Set([32, 33, 40, 41, 42]);
const PEN_PHASE = new Set([34, 50]);
const ET_SPORTS = new Set(['futebol', 'futsal']);
const PEN_NAME = /p[eê]nalt|penalidades|shoot.?out|desempate/i;
const ET_NAME = /prolongamento|extra.?time|overtime|tempo extra/i;
// About the whole tie, extra time and penalties included: stays until it is decided.
const WHOLE_NAME = /qualifica|para passar|passa[r ]|apura|avan[cç]a|to qualify|to advance|incl|inclui|incluindo|vencedor da eliminat|vencedor do jogo \(|winner \(incl/i;
/**
 * In extra time only extra time's markets (as BETBY sends them) and the whole tie's ("Qualificar-se", winner) stay;
 * in the penalties only the whole tie's stay. Football and futsal only.
 */
export function phaseGone(sport, matchStatus, p) {
  if (!ET_SPORTS.has(sport) || !p) return false;
  const ms = Number(matchStatus);
  const pens = PEN_PHASE.has(ms);
  if (!pens && !EXTRA_PHASE.has(ms)) return false;
  if (p.market !== 'x') return true; // our own markets (1X2, totals, both score, handicaps…) are the 90 minutes'
  const code = String(p.code || ''); const i = code.indexOf('~'); const j = code.indexOf('~', i + 1);
  const name = i >= 0 ? code.slice(i + 1, j > i ? j : undefined) : code;
  if (WHOLE_NAME.test(name)) return false;
  if (PEN_NAME.test(name)) return !(pens && /vencedor|winner/i.test(name)); // the shootout's winner = who goes through
  if (ET_NAME.test(name)) return pens;
  return true;
}

export function decidedBy(sport, sc, matchStatus) {
  if (!Number.isInteger(sc?.home) || !Number.isInteger(sc?.away)) return null;
  const sets = Array.isArray(sc.periods) ? sc.periods : [];
  const games = sets.reduce((a, g) => a + g[0] + g[1], 0);
  const r = betbyResult({ sport, status: 'live', home_score: sc.home, away_score: sc.away, reg_home_score: sc.reg?.[0] ?? null, reg_away_score: sc.reg?.[1] ?? null,
    period_scores: JSON.stringify(sets), wh_overtime: sc.overtime ? 1 : 0, match_stats: sc.stats || null, red_home: sc.red?.[0] ?? null, red_away: sc.red?.[1] ?? null }, matchStatus);
  return (p) => {
    // Tennis / volleyball… total of sets: the sets already started (over 2.5 is decided once the 3rd begins).
    if (p.market === 'ou' && ['tenis', 'voleibol', 'voleipraia', 'tenismesa', 'badminton'].includes(sport) && (lineOfCode(p.code)?.line ?? 99) < 7) {
      return passed(p.code, Math.max(sets.length, sc.home + sc.away));
    }
    if (p.market === 'ou' || p.market === 'btts') return !!lockedGoalOutcome(p.market, p.code, sc.home, sc.away) || (p.market === 'ou' && passed(p.code, sc.home + sc.away));
    if (p.market === 'gou') return passed(p.code, games);
    if (p.market === 'pou' || p.market === 'pw') {
      const m = /^(\d):(.+)$/.exec(p.code);
      if (!m) return false;
      const n = Number(m[1]);
      if (sport === 'tenis' && sets.length > n) return true; // a later set has started: this one is over
      if (p.market === 'pou') { const g = sets[n - 1]; return !!g && passed(m[2], g[0] + g[1]); }
      return false;
    }
    if (p.market === 'x' && p.ids) {
      const [, group = '', label = ''] = p.code.split('~');
      return !!betbyDecide({ marketId: p.ids[0], variant: p.ids[1], outcomeId: p.ids[2], group, label }, r, { settled: true });
    }
    return false;
  };
}

/** The site's status of a BETBY game, or null to leave it as it is. */
export function statusOf(state) {
  const s = Number(state?.status);
  if (s === 0 || s === 6) return 'scheduled';
  if (s === 1 || s === 2 || s === 7) return 'live';
  if (s === 3 || s === 4) return 'ended';
  if (s === 5 || s === 9) return 'cancelled';
  return null; // 8 postponed: kept as it was (the settlement engine voids it after its wait)
}

// Sports whose games keep a timeline (betbysettle.js reads it for markets by minute, Nth goal, races…).
const TIMELINE_SPORTS = new Set(['futebol', 'futsal']);
/** The match clock in seconds (BETBY's match_time plus the time run since its stamp), or null. */
export function clockSecs(state, now = Date.now()) {
  const c = state?.clock;
  const m = /^(\d+):(\d{2})$/.exec(String(c?.match_time || ''));
  if (!m) return null;
  let secs = Number(m[1]) * 60 + Number(m[2]);
  if (!c.stopped && Number.isFinite(Number(c.timestamp))) secs += Math.max(0, Math.min(600, (now - Number(c.timestamp)) / 1000));
  return secs;
}

/** The clock shown, from the match status and the running clock: "63'", "45+2'", "Intervalo", "Prol. 98'", "Pénaltis". */
export function clockOf(sport, state, now = Date.now()) {
  const ms = Number(state?.match_status);
  if (ms === 31) return 'Intervalo';
  if (ms === 32 || ms === 33) return 'Prolongamento';
  if (ms === 34 || ms === 50) return 'Pénaltis';
  const c = state?.clock;
  const m = /^(\d+):(\d{2})$/.exec(String(c?.match_time || ''));
  if (!m) return null;
  let secs = Number(m[1]) * 60 + Number(m[2]);
  if (!c.stopped && Number.isFinite(Number(c.timestamp))) secs += Math.max(0, (now - Number(c.timestamp)) / 1000);
  const min = Math.floor(secs / 60);
  if (!['futebol', 'futsal', 'andebol', 'raguebi', 'rugbyunion', 'hoqueicampo'].includes(sport)) return `${min}'`;
  if (sport === 'futebol') {
    if (ms === 6 && min > 45) return `45+${min - 45}'`;
    if (ms === 7 && min > 90) return `90+${min - 90}'`;
    if (ms === 41 || ms === 42) return `Prol. ${min}'`;
  }
  return `${min}'`;
}

const pairOf = (o) => (o && Number.isInteger(Number(o.home)) && Number.isInteger(Number(o.away)) ? [Number(o.home), Number(o.away)] : null);
// Football / futsal periods that are extra time or penalties (not part of regulation time).
const EXTRA_CODES = new Set([40, 41, 42, 50]);
const REG_SPORTS = new Set(['futebol', 'futsal', 'hoquei', 'andebol']);
// Sports where BETBY's 1X2 (market 1) is regular time but the game can go to overtime and the score we
// keep includes it: the 1X2 stays a BETBY market (settled by its ids: the operator after overtime).
const OT_1X2 = new Set(['basquetebol', 'futamericano', 'basebol']);

/** Scores of a BETBY game for our columns: final, regulation (after extra time), periods, stats. */
export function scoresOf(sport, score, state) {
  const home = num(score?.home_score); const away = num(score?.away_score);
  const periods = (Array.isArray(score?.period_scores) ? score.period_scores : [])
    .filter((p) => Number.isFinite(Number(p?.home_score)) && Number.isFinite(Number(p?.away_score)))
    .sort((a, b) => Number(a.number) - Number(b.number));
  // Sports whose main markets are regular time (football, futsal, ice hockey, handball): their extra
  // time / overtime / penalties are kept apart and the regulation score is the regular periods'.
  const regTime = REG_SPORTS.has(sport);
  const extraOf = (p) => EXTRA_CODES.has(Number(p.match_status_code));
  const overtime = periods.some(extraOf) || [110, 120].includes(Number(state?.match_status));
  const regular = regTime ? periods.filter((p) => !extraOf(p)) : periods;
  const reg = regTime && overtime && regular.length ? regular.reduce((a, p) => [a[0] + Number(p.home_score), a[1] + Number(p.away_score)], [0, 0]) : null;
  const st = score?.statistics || {};
  // The penalty shootout's score (its own period, match status 50): for the shootout markets.
  const shoot = periods.find((p) => Number(p.match_status_code) === 50);
  const pens = shoot ? [Number(shoot.home_score), Number(shoot.away_score)] : null;
  // Extra time's halves (41 / 42), for its markets ("Prolongamento 1.ª parte - total").
  const et = periods.filter((p) => [41, 42].includes(Number(p.match_status_code))).sort((a, b) => Number(a.match_status_code) - Number(b.match_status_code))
    .map((p) => [Number(p.home_score), Number(p.away_score)]);
  const stats = { corners: pairOf(st.corners), yellow: pairOf(st.yellow_cards), ...(pens ? { pens } : {}), ...(et.length ? { et } : {}) };
  const ended = statusOf(state) === 'ended';
  return {
    home, away, reg, overtime,
    periods: regular.length ? regular.map((p) => [Number(p.home_score), Number(p.away_score)]) : null,
    stats: stats.corners || stats.yellow || stats.pens || stats.et ? { ...stats, final: ended } : null,
    red: pairOf(st.red_cards),
  };
}

/** The competition's name: the country / category and the tournament ("Israel. Premier League"). */
export function competitionOf(dict, desc) {
  const t = dict?.tournaments?.[String(desc?.tournament)]?.name || '';
  const c = dict?.categories?.[String(desc?.category)]?.name || '';
  if (!t) return c || 'BETBY';
  // The country is left out only for international competitions or when the tournament already starts
  // with it ("Portugal Cup"); "Liga Portugal 2" stays "Portugal. Liga Portugal 2" (as WinHouse names it).
  // A big international competition under the name the sidebar knows ("UEFA Nations League, Knockout
  // stage" → "UEFA Nations League"), whatever its category.
  const intl = internationalOf(t);
  if (intl && (!c || /international|world|internacional|europe|south america|africa|asia|north america|concacaf|conmebol|uefa|fifa/i.test(c))) return intl.name;
  if (!c || /international|world|internacional|^other/i.test(c) || t.toLowerCase().startsWith(c.toLowerCase())) return t;
  return `${c}. ${t}`;
}

/**
 * Which competitions come in: the same rules as WinHouse's (and the same settings, WINHOUSE_*_LEAGUES):
 * football the listed leagues plus the 1st / 2nd divisions and cups of the covered countries; tennis
 * ATP, WTA and Challenger (ITF / UTR out); basketball, ice hockey, volleyball, handball and futsal the
 * leagues of the covered countries; women's, youth and minor competitions out.
 */
/**
 * The league rules for one BETBY competition: women's tennis on the tours (WTA, WTA 125, the Grand Slams'
 * women's draws, Billie Jean King Cup) is in — ITF women's events stay out (not a tour); 3x3 basketball's
 * "3x3" is not a virtual game's.
 */
const tourKey = (name) => String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '');
export function rulesFor(block, sport, competition) {
  if (!block) return block;
  if (sport === 'basquete3x3') return { ...block, minor: false };
  if (sport === 'tenis') {
    const k = tourKey(competition);
    if (tourOf(k) || GRAND_TENNIS.test(k)) return { ...block, women: false };
  }
  return block;
}
const GRAND_TENNIS = /australianopen|rolandgarros|frenchopen|wimbledon|usopen|nextgen|atpfinals|wtafinals|daviscup|billiejeankingcup|unitedcup|hopmancup/;
export function leagueBlock(lists = config.winhouse) {
  const bySport = { futebol: lists.footballLeagues, basquetebol: lists.basketballLeagues, tenis: lists.tennisLeagues, hoquei: lists.hockeyLeagues,
    voleibol: lists.volleyballLeagues, andebol: lists.handballLeagues, futsal: lists.futsalLeagues };
  const leagues = Object.fromEntries(Object.entries(bySport).map(([sp, list]) => [sp, allowedLeagues(list ?? '', LEAGUE_TREES[sp], sp)]));
  // BETBY tennis: every ATP, WTA and Challenger tournament (Next Gen Finals, the Grand Slams, every
  // Challenger, singles and doubles) is always in, even when a tennis list is set for WinHouse.
  // BETBY football: the big international competitions (Champions League, Nations League, World Cup and its
  // qualifiers, Copa América…) under any stage or variant of their name (intlfootball.js).
  const football = leagues.futebol;
  if (football) leagues.futebol = Object.assign(Object.create(football), { has: (k) => football.has(k) || !!internationalOf(k) });
  const tennis = leagues.tenis;
  if (tennis) leagues.tenis = Object.assign(Object.create(tennis), { has: (k) => tennis.has(k) || !!tourOf(k) || GRAND_TENNIS.test(k) });
  return { women: lists.blockWomen !== false, youth: lists.blockYouth !== false, minor: lists.blockMinor !== false, extra: leagueTerms(lists.blockLeagues), leagues };
}

/** Why one of our BETBY games is left out by the league rules ('liga fora da lista', 'feminino'…), or null. */
export const leagueReason = (e, block) => blockReason({ sport: e.sport, league: e.competition, name: `${e.home} - ${e.away}`, home_team: e.home, away_team: e.away }, block);

/** Is this feed event a real match we show (not an outright, a simulated game or a sport we do not have)? */
// Competition winners (BETBY "outrights": anything that is not a match): up to this far ahead.
const OUTRIGHT_DAYS = 400;
const outrightSeen = new Map(); // BETBY id → a sample, for the admin (how BETBY sends them)
/** The outrights BETBY sent lately (admin): type, sport, name, markets, competitors, a slice of the raw description. */
export const betbyOutrightsSeen = () => [...outrightSeen.values()];
function outrightInfo(ev, dict, now, block, onSkip) {
  const d = ev.desc;
  const sport = sportSlug(d.sport, dict);
  if (!sport) return null;
  const competition = competitionOf(dict, d);
  const own = typeof d.name === 'string' ? d.name.trim() : '';
  const name = (own || competition).slice(0, 80);
  if (!name || FAKE.test(`${competition} ${name}`)) return null;
  if (!outrightSeen.has(String(ev.id))) {
    if (outrightSeen.size >= 40) outrightSeen.delete(outrightSeen.keys().next().value);
    outrightSeen.set(String(ev.id), { id: String(ev.id), type: String(d.type ?? ''), sport, competition, name,
      markets: Object.keys(ev.markets || {}).length, competitors: Array.isArray(d.competitors) ? d.competitors.length : 0,
      raw: JSON.stringify(d).slice(0, 600) });
  }
  const start = Number(d.scheduled) * 1000;
  const when = Number.isFinite(start) && start > 0 ? start : now + 30 * 86_400_000;
  if (when - now > OUTRIGHT_DAYS * 86_400_000) return null;
  // As WinHouse's: no league list for a competition winner, the women / youth / minor rules still apply.
  const rules = rulesFor(block, sport, competition);
  const why = blockReason({ sport, league: competition, name, home_team: name, away_team: '' }, rules ? { ...rules, leagues: null } : rules);
  if (why) { onSkip?.(sport, competition, why); return null; }
  return { sport, competition: competition.slice(0, 80), home: name, away: '', start: new Date(when).toISOString(), outright: true };
}

export function wanted(ev, dict, now = Date.now(), block = undefined, onSkip = null) {
  const d = ev?.desc;
  if (!d || d.virtual) return null;
  if (d.type !== 'match') return outrightInfo(ev, dict, now, block, onSkip);
  const sport = sportSlug(d.sport, dict);
  if (!sport) return null;
  const [h, a] = Array.isArray(d.competitors) ? d.competitors : [];
  if (!h?.name || !a?.name) return null;
  const competition = competitionOf(dict, d);
  if (FAKE.test(`${competition} ${h.name} ${a.name}`)) return null;
  const start = Number(d.scheduled) * 1000;
  if (!Number.isFinite(start)) return null;
  if (Number(ev.state?.status ?? 0) === 0 && start - now > PREMATCH_DAYS * 86_400_000) return null;
  const why = blockReason({ sport, league: competition, name: `${h.name} - ${a.name}`, home_team: h.name, away_team: a.name }, rulesFor(block, sport, competition));
  if (why) { onSkip?.(sport, competition, why); return null; }
  return { sport, competition: competition.slice(0, 80), home: String(h.name).slice(0, 80), away: String(a.name).slice(0, 80), start: new Date(start).toISOString() };
}

/**
 * Why a BETBY game stays off the site (the same checks as wanted(), in order), or null when it comes in.
 * For the admin's search ("Procurar no feed BETBY").
 */
export function wantedWhy(ev, dict, now = Date.now(), block = undefined) {
  const d = ev?.desc;
  if (!d) return 'ainda sem descrição no feed';
  if (d.virtual) return 'jogo virtual';
  const sport = sportSlug(d.sport, dict);
  if (!sport) return `desporto que não temos (${dict?.sports?.[String(d.sport)]?.name || d.sport})`;
  if (d.type !== 'match') return wanted(ev, dict, now, block) ? null : 'vencedor de competição fora das regras';
  const [h, a] = Array.isArray(d.competitors) ? d.competitors : [];
  if (!h?.name || !a?.name) return 'sem as duas equipas';
  const competition = competitionOf(dict, d);
  if (FAKE.test(`${competition} ${h.name} ${a.name}`)) return 'nome de jogo virtual / e-sport';
  const start = Number(d.scheduled) * 1000;
  if (!Number.isFinite(start)) return 'sem data';
  if (Number(ev.state?.status ?? 0) === 0 && start - now > PREMATCH_DAYS * 86_400_000) return 'mais de 180 dias à frente';
  return blockReason({ sport, league: competition, name: `${h.name} - ${a.name}`, home_team: h.name, away_team: a.name }, rulesFor(block, sport, competition)) || null;
}

export function createBetbyFeed(db, { betby, log = () => {}, now = () => Date.now(), block = leagueBlock() } = {}) {
  const on = Boolean(betby?.on);
  // The competitions left out (admin → Fonte principal → Ver estado): sport|league|reason → games.
  const skippedLeagues = new Map();
  const noteSkip = (sport, league, reason) => {
    const k = `${sport}|${league}|${reason}`;
    skippedLeagues.set(k, (skippedLeagues.get(k) || 0) + 1);
    if (skippedLeagues.size > 2000) skippedLeagues.delete(skippedLeagues.keys().next().value);
  };
  // Counted per game (when first seen), not per round.
  const closedOut = new Set(); // our ids whose prices were closed because the game left the board
  const isWanted = (ev, dict, t, note = false) => wanted(ev, dict, t, block, note ? noteSkip : null);
  const synced = new Map(); // BETBY id → the collector's updatedAt last written
  const endedSince = new Map(); // BETBY id → when it was first seen ended (status 3)
  const lastStatus = new Map(); // BETBY id → our status the feed last gave ('live', 'ended'…)
  const matchStatus = new Map(); // BETBY id → the Betradar match status last seen
  const state = { lastSyncAt: null, events: 0, selections: 0, finished: 0, skipped: 0, error: null, bySport: {} };
  // Games closed and settled while BETBY still had them in play (for the operator to review): our id → details.
  const closedEarly = new Map();

  const findEvent = db.prepare('SELECT id, status, home_score, away_score, ht_home, updated_at FROM events WHERE source = ? AND external_id = ?');
  const setScoreAt = db.prepare('UPDATE events SET score_at = ? WHERE id = ?');
  const setHalfTime = db.prepare('UPDATE events SET ht_home = ?, ht_away = ? WHERE id = ? AND ht_home IS NULL');
  const setOvertime = db.prepare('UPDATE events SET wh_overtime = 1 WHERE id = ? AND wh_overtime = 0');
  const keepOutcome = db.prepare('INSERT OR IGNORE INTO betby_outcomes (event_id, code, market_id, variant, outcome_id) VALUES (?, ?, ?, ?, ?)');
  // A price BETBY no longer sends (its set is over and BETBY took the market away): which market / variant it
  // was, from what we kept when it was written (cached per game).
  const idsOfCode = db.prepare('SELECT market_id, variant, outcome_id FROM betby_outcomes WHERE event_id = ? AND code = ?');
  const knownIds = new Map(); // our event id → Map(code → [market_id, variant, outcome_id] | null)
  const priceOf = (id, key) => {
    const i = key.indexOf('|');
    const market = key.slice(0, i); const code = key.slice(i + 1);
    if (market !== 'x') return { market, code, ids: null };
    let m = knownIds.get(id);
    if (!m) { m = new Map(); knownIds.set(id, m); }
    if (!m.has(code)) { const r = idsOfCode.get(id, code); m.set(code, r ? [String(r.market_id), String(r.variant), String(r.outcome_id)] : null); }
    return { market, code, ids: m.get(code) };
  };
  const toSettle = new Set(); // our ids that finished or were cancelled this round: settled after it
  const insertEvent = db.prepare(`INSERT INTO events (sport, competition, home, away, start_time, status, home_score, away_score, clock, source, external_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const updateEvent = db.prepare(`UPDATE events SET sport = ?, competition = ?, home = ?, away = ?, start_time = ?, status = ?, home_score = ?, away_score = ?, clock = ?,
      reg_home_score = ?, reg_away_score = ?, period_scores = ?, match_stats = COALESCE(?, match_stats), red_home = ?, red_away = ?, live_odds_at = ?, wh_missing_since = ?, updated_at = ? WHERE id = ?`);
  const upsertSel = db.prepare(`INSERT INTO selections (event_id, market, code, odds_x100, active) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(event_id, market, code) DO UPDATE SET odds_x100 = excluded.odds_x100, active = excluded.active`);
  const selsOf = db.prepare('SELECT market, code, odds_x100, active FROM selections WHERE event_id = ?');
  const closeSel = db.prepare('UPDATE selections SET active = 0 WHERE event_id = ? AND market = ? AND code = ?');
  const setDetail = db.prepare('UPDATE events SET live_detail = ? WHERE id = ?');
  const setGames = db.prepare('UPDATE events SET home_games = ?, away_games = ? WHERE id = ?');
  // What each game's selections are in the database ("market|code" → "odds|open"), so a sync writes
  // only the prices that moved (a game can carry hundreds once its full markets are in).
  const written = new Map(); // our event id → Map
  const mcache = new Map(); // BETBY id → Map(market id → { a, b, ended, list }): markets already worked out
  const openCount = new Map(); // our event id → markets open besides the main one

  // The full markets of a game (the feed carries only the main ones): fetched per game by enrich(),
  // the games someone is looking at first, then the live ones, then the next pre-match ones.
  const full = new Map(); // BETBY id → { at, markets }
  const viewed = new Map(); // BETBY id → when its page was last opened
  // A live game's full markets older than this are closed — the admin's setting (Fonte principal), 30 s–10 min.
  const FULL_FRESH_LIVE_DEFAULT = 600_000; // default: follow BETBY (its own suspensions), not ours by age
  const fullFreshLive = () => {
    const s = Number(getSetting(db, 'betby.liveMaxAge', FULL_FRESH_LIVE_DEFAULT / 1000));
    return Number.isFinite(s) ? Math.max(30, Math.min(600, s)) * 1000 : FULL_FRESH_LIVE_DEFAULT;
  };
  // Before the game: its full list (asked again every 30 min) stays good 3 h — pre-match prices move slowly.
  const FULL_FRESH_PRE = 3 * 3600_000;
  const FULL_FRESH_FAR = 24 * 3600_000;
  // The far games' lists are kept in the database too: a restart (every deploy) would otherwise take their
  // prices away until each is asked again, a few per round.
  const saveFull = db.prepare(`INSERT INTO betby_full (external_id, at, markets) VALUES (?, ?, ?)
    ON CONFLICT(external_id) DO UPDATE SET at = excluded.at, markets = excluded.markets`);
  const dropFull = db.prepare('DELETE FROM betby_full WHERE external_id = ?');
  try {
    db.prepare('DELETE FROM betby_full WHERE at <= ?').run(now() - FULL_FRESH_FAR);
    for (const r of db.prepare('SELECT external_id, at, markets FROM betby_full').all()) {
      try { full.set(r.external_id, { at: r.at, tried: r.at, markets: JSON.parse(r.markets) }); } catch { dropFull.run(r.external_id); }
    }
  } catch { /* the table is made by openDb */ }
  let enriching = false;
  // A game's full markets while they still hold: in play, fetched after the last score change (a goal
  // makes the lines move or go) and not older than FULL_FRESH_LIVE.
  const GOAL_SPORTS = new Set(['futebol', 'futsal', 'hoquei']);
  let liveAge = FULL_FRESH_LIVE_DEFAULT;
  const fullOf = (id, live, t, sport = null) => {
    const f = full.get(id);
    // Before the game: a game more than 2 days away keeps its list a day (asked again every 6 h).
    const pre = !live && betby.stores.prematch.get(id);
    const farOff = pre && Number(pre.desc?.scheduled) * 1000 - t >= FULL_AHEAD_DAYS * 86_400_000;
    if (!f?.markets || t - f.at >= (live ? liveAge : farOff ? FULL_FRESH_FAR : FULL_FRESH_PRE)) return null;
    const ev = betby.stores.live.get(id);
    if (live && GOAL_SPORTS.has(sport) && ev?.scoreChangedAt && f.at < ev.scoreChangedAt) return null;
    // A list from before the current phase (before the penalties, the extra time, this set…) is old.
    if (live && ev?.phaseChangedAt && f.at < ev.phaseChangedAt) return null;
    return f.markets;
  };
  // In play: the prices that left the page (a period already over, or closed for HIDE_CLOSED_MS), per game.
  const HIDE_CLOSED_MS = 90_000;
  const goneSel = new Map(); // our event id → Set of 'market|code'
  const closedSince = new Map(); // our event id → Map('market|code' → since when it is closed)

  // The game's timeline (football / futsal in play): one tick per change of the score, corners, cards or
  // half, with the clock in seconds — { t, p (1, 1.5 half time, 2, 3 extra time), s, c, y, r }.
  const ticksOf = new Map(); // our event id → ticks
  const readTicks = db.prepare('SELECT bb_ticks FROM events WHERE id = ?');
  const writeTicks = db.prepare('UPDATE events SET bb_ticks = ? WHERE id = ?');
  function recordTick(id, st, sc, t) {
    let list = ticksOf.get(id);
    if (!list) { try { list = JSON.parse(readTicks.get(id)?.bb_ticks || '[]'); } catch { list = []; } ticksOf.set(id, list); }
    const secs = clockSecs(st, t);
    if (secs === null || !Number.isInteger(sc.home) || !Number.isInteger(sc.away)) return;
    const ms = Number(st?.match_status);
    const p = ms === 6 ? 1 : ms === 31 ? 1.5 : ms === 7 ? 2 : [32, 33, 34, 41, 42, 50].includes(ms) ? 3 : secs < 45 * 60 ? 1 : 2;
    const tick = { t: Math.round(secs), p, s: [sc.home, sc.away], c: sc.stats?.corners || null, y: sc.stats?.yellow || null, r: sc.red || null };
    const last = list[list.length - 1];
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    if (last && last.p === tick.p && same(last.s, tick.s) && same(last.c, tick.c) && same(last.y, tick.y) && same(last.r, tick.r)) {
      // Nothing new: the last tick only says "still so at this time" (kept as `u`, the clock last seen).
      if (tick.t > (last.u || last.t)) { last.u = tick.t; if (tick.t - (last.w || last.t) >= 60) { last.w = tick.t; writeTicks.run(JSON.stringify(list), id); } }
      return;
    }
    if (list.length >= 600) return;
    list.push(tick);
    writeTicks.run(JSON.stringify(list), id);
  }

  /** Writes one feed event (when it changed since the last sync). Returns 'skip' | 'ok' | 'finished'. */
  const phaseNoted = new Set();
  const openOutcome = (variants) => Object.values(variants || {}).some((o) => Object.values(o || {}).some((x) => Number(x?.k) > 1 && x?.b !== 1));
  /** Extra time (41) or penalties (50 / 34) read from the score and the markets, or null. */
  function inferPhase(ev, info, t) {
    const periods = Array.isArray(ev.score?.period_scores) ? ev.score.period_scores : [];
    if (periods.some((p) => Number(p?.match_status_code) === 50)) return 50;
    const h = Number(ev.score?.home_score); const a = Number(ev.score?.away_score);
    if (!Number.isFinite(h) || h !== a) return null;
    const secs = clockSecs(ev.state, t);
    if (!(secs >= 90 * 60) || [6, 31].includes(Number(ev.state?.match_status))) return null;
    const markets = { ...(full.get(ev.id)?.markets || {}), ...(ev.markets || {}) };
    if (openOutcome(markets['1']) || !openOutcome(markets['2'])) return null; // 90 minutes' 1X2 open, or no "Qualificar-se"
    const etOpen = Object.entries(markets).some(([mid, variants]) => {
      const variant = Object.keys(variants || {})[0] ?? '';
      const name = betby.namedMarket?.(ev, mid, variant)?.name || '';
      return /prolongamento|extra.?time/i.test(name) && !/p[eê]nalt|desempate/i.test(name) && openOutcome(variants);
    });
    return etOpen ? 41 : 34;
  }

  /** Football level after regular / extra time, with "to qualify" or penalty shootout markets still offered. */
  function penaltiesPending(ev, info) {
    if (!ET_SPORTS.has(info.sport)) return false;
    const h = Number(ev.score?.home_score); const a = Number(ev.score?.away_score);
    if (!Number.isFinite(h) || h !== a) return false;
    const markets = { ...(full.get(ev.id)?.markets || {}), ...(ev.markets || {}) };
    for (const [mid, variants] of Object.entries(markets)) {
      if (String(mid) === '2') return true; // "Qualificar-se" (to qualify)
      const variant = Object.keys(variants || {})[0] ?? '';
      const name = betby.namedMarket?.(ev, mid, variant)?.name || '';
      if (/qualific|para passar|p[eê]nalt|penalt|desempate|shoot.?out/i.test(name)) return true;
    }
    return false;
  }

  function writeOne(ev, info, t) {
    // BETBY can leave an ended game "in play" with its match status at Ended / AET / AP (100 / 110 / 120).
    // Betradar's match status first: cancelled (70) / abandoned… (90–99) voids, 100 and up is over.
    let ms = Number(ev.state?.match_status);
    // A knockout tie level after 90 / 120 minutes with a shootout still to come: BETBY sends "ended" (100 / 110) in
    // the gap before the penalties. Kept in play, in the penalties phase, until the shootout is over (120) or BETBY
    // confirms the end (4).
    if ((ms === 100 || ms === 110) && statusOf(ev.state) === 'live' && penaltiesPending(ev, info)) ms = 34;
    // The phase also when BETBY's match status does not say it (some competitions go from the 2nd half straight to the
    // shootout): a shootout period in the score; or, level after 90 minutes, the 90 minutes' 1X2 closed while
    // "Qualificar-se" is still open — extra time if its markets are open, else the penalties.
    else if (ET_SPORTS.has(info.sport) && statusOf(ev.state) === 'live' && !EXTRA_PHASE.has(ms) && !PEN_PHASE.has(ms)) {
      const inferred = inferPhase(ev, info, t);
      if (inferred) {
        if (!phaseNoted.has(ev.id)) { phaseNoted.add(ev.id); log(`BETBY: ${info.home} - ${info.away} em ${inferred === 50 || inferred === 34 ? 'penáltis' : 'prolongamento'} (estado BETBY ${ev.state?.status}/${ev.state?.match_status ?? '-'})`); }
        ms = inferred;
      }
    }
    const st = cancelledStatus(ms) ? 'cancelled' : Number(ev.state?.status) === 1 && endedStatus(ms) ? 'ended' : statusOf(ev.state);
    matchStatus.set(ev.id, Number.isFinite(ms) ? ms : null);
    lastStatus.set(ev.id, st);
    let status = st === 'ended' ? 'live' : st;
    if (st === 'ended') {
      // Confirmed (4), or ended (3) long enough: finished, and its bets settle (settlement.js).
      if (!endedSince.has(ev.id)) endedSince.set(ev.id, t);
      if (Number(ev.state?.status) === 4 || t - endedSince.get(ev.id) >= ENDED_GRACE_MS) status = 'finished';
    } else endedSince.delete(ev.id);
    const sc = scoresOf(info.sport, ev.score, ev.state);
    const row = findEvent.get(SOURCE, ev.id);
    // Closed while BETBY still has it in play (a break between periods was once read as the end): back to live, unless
    // bets were already settled on it — those wait for the operator (closedEarly), never reopened by themselves.
    if (row && row.status === 'finished' && st === 'live' && Date.now() - Date.parse(row.updated_at || 0) < 8 * 3_600_000) {
      const settledLegs = db.prepare("SELECT COUNT(*) AS n FROM bet_legs WHERE event_id = ? AND status <> 'open'").get(row.id).n;
      // Football closed at the end of regular / extra time and now in extra time or penalties: what was settled is the
      // 90 minutes' (or extra time's) markets — right; it reopens for the rest (penalties, to qualify).
      const laterPhase = ET_SPORTS.has(info.sport) && (EXTRA_PHASE.has(ms) || PEN_PHASE.has(ms));
      if (!settledLegs || laterPhase) {
        db.prepare("UPDATE events SET status = 'live', clock = NULL, review_reason = NULL, updated_at = ? WHERE id = ? AND status = 'finished'").run(nowIso(), row.id);
        row.status = 'live';
        written.delete(row.id);
        closedEarly.delete(row.id);
        log(`BETBY: ${info.home} - ${info.away} reaberto (estava fechado mas continua a decorrer)`);
      } else if (!closedEarly.has(row.id)) {
        closedEarly.set(row.id, { id: row.id, game: `${info.home} - ${info.away}`, competition: info.competition, sport: info.sport, settledLegs, at: nowIso() });
        log(`BETBY: ${info.home} - ${info.away} foi liquidado a meio (${settledLegs} seleção(ões)) — rever em Operação → Apostas`);
      }
    }
    if (row && (row.status === 'finished' || row.status === 'cancelled')) return 'skip';
    if (!status) status = row?.status || 'scheduled';
    const live = status === 'live';
    const clock = st === 'ended' || status === 'finished' ? 'Final' : live ? clockOf(info.sport, ev.state, t) : null;
    const at = nowIso();
    let id = row?.id;
    if (!id) id = Number(insertEvent.run(info.sport, info.competition, info.home, info.away, info.start, status, sc.home, sc.away, clock, SOURCE, ev.id, at, at).lastInsertRowid);
    // Prices: our selections from its markets (the main ones in our codes, every other one as 'x');
    // a blocked or missing price is closed.
    const priced = new Map();
    const seen = { markets: 0, unnamed: 0, ids: new Set() };
    // Each market is worked out again only when it changed: the feed replaces a market's object when a
    // delta touches it, and the full list is a new object per fetch (so its names are fresh too).
    const fullNow = fullOf(ev.id, live, t, info.sport);
    const fullM = fullNow || {};
    const fullFresh = !!fullNow;
    const feedM = ev.markets || {};
    // Ended (also while it waits for BETBY's confirmation): nothing stays open.
    const ended = status === 'finished' || status === 'cancelled' || st === 'ended';
    let mc = mcache.get(ev.id);
    if (!mc) { mc = new Map(); mcache.set(ev.id, mc); }
    const mids = new Set([...Object.keys(fullM), ...Object.keys(feedM)]);
    for (const mid of mids) {
      const a = feedM[mid]; const b = fullM[mid];
      let hit = mc.get(mid);
      if (!hit || hit.a !== a || hit.b !== b || hit.ended !== ended) {
        // The feed's own picture of a market wins whole (a line it no longer carries is gone); the full
        // list fills in only the markets the feed does not carry.
        const variants = a || b || {};
        const list = []; let markets = 0; let unnamed = 0;
        for (const [variant, outcomes] of Object.entries(variants)) {
          if (!outcomes || typeof outcomes !== 'object') continue;
          let sels;
          if (MAPPED.has(String(mid)) && !(String(mid) === '1' && OT_1X2.has(info.sport))) sels = mapMarket(mid, variant, outcomes);
          else {
            const named = betby.namedMarket?.(ev, mid, variant);
            sels = (info.sport === 'tenis' && gamesMarket(mid, variant, outcomes, named)) || specialMarket(mid, variant, outcomes, named, info.sport);
            // "Sem nome" counts a market with prices we could not name: not an empty line, and not a football
            // player market the scorer list offers (those leave 'x' on purpose).
            const handled = info.sport === 'futebol' && named?.player && named?.kind;
            const hasPrices = Object.keys(outcomes).length > 0;
            if (hasPrices && !handled) { markets += 1; if (!sels.length) unnamed += 1; }
          }
          for (const x of sels) {
            const cell = outcomes[x.outcome] || {};
            const k = Number(cell.k);
            const valid = Number.isFinite(k) && k > 1.0;
            // A blocked price is kept (closed) with its last odd; one without an odd is left out.
            list.push({ key: `${x.market}|${x.code}`, market: x.market, code: x.code, odds: valid ? Math.round(k * 100) : null, open: valid && cell.b !== 1 && !ended,
              ids: x.market === 'x' ? [String(mid), variant, String(x.outcome)] : null });
          }
        }
        hit = { a, b, ended, list, markets, unnamed };
        mc.set(mid, hit);
      }
      for (const p of hit.list) if (!priced.has(p.key)) priced.set(p.key, p);
      seen.markets += hit.markets; seen.unnamed += hit.unnamed;
      if (hit.unnamed) seen.ids.add(String(mid));
    }
    for (const mid of mc.keys()) if (!mids.has(mid)) mc.delete(mid);
    const k = (state.bySport[info.sport] ||= { games: 0, markets: 0, unnamed: 0, prices: 0, full: 0, feedMarkets: 0, noPrices: 0, unnamedIds: [], tracker: 0, live: 0 });
    k.games += 1; k.markets += seen.markets; k.unnamed += seen.unnamed; k.prices += priced.size; if (fullOf(ev.id, live, t, info.sport)) k.full += 1;
    k.feedMarkets += mids.size;
    if (!priced.size) k.noPrices += 1;
    for (const x of seen.ids) if (k.unnamedIds.length < 12 && !k.unnamedIds.includes(x)) k.unnamedIds.push(x);
    if (live) { k.live += 1; if (betby.trackerFor?.(ev.id)) k.tracker += 1; }
    // How many markets the game has open besides the main one (the lists show "+N").
    const open = new Set();
    for (const p of priced.values()) if (p.open && p.market !== '1x2' && p.market !== 'ml') open.add(p.market === 'x' ? `x${p.code.slice(0, p.code.indexOf('~'))}` : p.market);
    openCount.set(id, open.size);
    let cur = written.get(id);
    if (!cur) { cur = new Map(selsOf.all(id).map((r) => [`${r.market}|${r.code}`, `${r.odds_x100}|${r.active}`])); written.set(id, cur); }
    let partial = false;
    // In play, a line the score has already decided is never offered (over 4.5 at 4-2, both teams to
    // score once both have scored, a finished set's winner, the 1st half after half time…).
    const decidedLine = live ? decidedBy(info.sport, sc, Number.isFinite(ms) ? ms : null) : null;
    const period = live ? currentPeriod(Number.isFinite(ms) ? ms : null, sc.periods) : 0;
    const half = live ? currentHalf(info.sport, Number.isFinite(ms) ? ms : null, sc.periods) : 0;
    const decided = live ? (q) => periodOver(q, period, info.sport, sc.periods, half) || !!decidedLine?.(q) : null;
    for (const [key, p0] of priced) {
      const p = p0.open && decided?.(p0) ? { ...p0, open: false } : p0;
      if (!(p.odds > 100)) continue;
      const val = `${p.odds}|${p.open ? 1 : 0}`;
      if (cur.get(key) === val) continue;
      // A round writes at most WRITE_BUDGET prices (the rest in the next one), so the server keeps answering.
      if (budget.left <= 0) { partial = true; continue; }
      budget.left -= 1;
      upsertSel.run(id, p.market, p.code, p.odds, p.open ? 1 : 0);
      if (p.ids) keepOutcome.run(id, p.code, ...p.ids);
      cur.set(key, val);
    }
    for (const [key, val] of cur) {
      if (val.endsWith('|0') || (priced.get(key)?.open && !decided?.(priced.get(key)))) continue;
      const i = key.indexOf('|');
      closeSel.run(id, key.slice(0, i), key.slice(i + 1));
      cur.set(key, `${val.split('|')[0]}|0`);
    }
    if (live) {
      const since = closedSince.get(id) || new Map();
      closedSince.set(id, since);
      const gone = new Set();
      for (const [key, val] of cur) {
        const market = key.slice(0, key.indexOf('|'));
        if ((market === '1x2' || market === 'ml') && !phaseGone(info.sport, ms, { market })) continue;
        const p = priced.get(key);
        // Decided already goes at once, in every market — a finished period (also when BETBY already took the
        // market away), a line the score has passed (over 2.5 at 3-0), a correct score no longer possible…
        const q = p || priceOf(id, key);
        if (decided(q) || phaseGone(info.sport, ms, q)) { gone.add(key); continue; }
        if (val.endsWith('|1')) { since.delete(key); continue; }
        // Closed only because our copy of the full list is old (BETBY slow to answer / limiting us): it stays
        // on the page with the padlock until the list comes again — only BETBY's own closing takes it away.
        if (!p && !fullFresh) { since.delete(key); continue; }
        if (!since.has(key)) since.set(key, t);
        else if (t - since.get(key) >= HIDE_CLOSED_MS) gone.add(key);
      }
      // A market with lines open shows only those: its closed alternative lines (other totals / handicaps,
      // the full list's old copy) leave at once; a market with every line closed keeps them, padlocked.
      const groupOf = (key) => {
        const market = key.slice(0, key.indexOf('|')); const code = key.slice(key.indexOf('|') + 1);
        if (market === 'x') { const i = code.indexOf('~'); const j = code.indexOf('~', i + 1); return `x|${j > 0 ? code.slice(0, j) : code}`; }
        const per = /^(\d+):/.exec(code);
        return `${market}|${per ? per[1] : ''}`;
      };
      const openGroups = new Set();
      for (const [key, val] of cur) if (val.endsWith('|1') && !gone.has(key)) openGroups.add(groupOf(key));
      for (const [key, val] of cur) {
        const market = key.slice(0, key.indexOf('|'));
        if (market === '1x2' || market === 'ml' || val.endsWith('|1')) continue;
        if (openGroups.has(groupOf(key))) gone.add(key);
      }
      for (const key of since.keys()) if (!cur.has(key)) since.delete(key);
      goneSel.set(id, gone);
    } else { goneSel.delete(id); closedSince.delete(id); knownIds.delete(id); }
    if (status === 'finished') { written.delete(id); mcache.delete(ev.id); ticksOf.delete(id); }
    // For the in-play settlement (settlement.js / betbysettle.js): when the score last moved (VAR delay),
    // the half-time score once the 1st half is over, and whether the game went to overtime.
    if (!row || row.home_score !== sc.home || row.away_score !== sc.away) setScoreAt.run(new Date(t).toISOString(), id);
    if (live && st !== 'ended' && TIMELINE_SPORTS.has(info.sport)) recordTick(id, ev.state, sc, t);
    const htDone = ms === 31 || ms === 7 || (sc.periods?.length || 0) >= 2 || status === 'finished';
    if (REG_SPORTS.has(info.sport) && htDone && sc.periods?.[0] && row?.ht_home == null) setHalfTime.run(sc.periods[0][0], sc.periods[0][1], id);
    if (sc.overtime) setOvertime.run(id);
    if (((status === 'finished' && !info.outright) || status === 'cancelled') && row?.status !== status) toSettle.add(id);
    if (info.sport === 'tenis') {
      const d = tennisOf(ev.score);
      if (d && live) setDetail.run(JSON.stringify(d), id);
      // The games of every set, for the games markets (total / handicap of games).
      if (d?.sets?.length) setGames.run(d.sets.reduce((a, g) => a + g[0], 0), d.sets.reduce((a, g) => a + g[1], 0), id);
    }
    updateEvent.run(info.sport, info.competition, info.home, info.away, info.start, status, sc.home, sc.away, clock,
      sc.reg?.[0] ?? null, sc.reg?.[1] ?? null, sc.periods ? JSON.stringify(sc.periods) : null,
      sc.stats ? JSON.stringify({ ...sc.stats, at }) : null, sc.red?.[0] ?? null, sc.red?.[1] ?? null,
      live && priced.size && st !== 'ended' ? at : null,
      // Ended, waiting for the confirmation: marked gone, so the live lists drop it at once (its page stays).
      live && st === 'ended' ? new Date(endedSince.get(ev.id) - 60_000).toISOString() : null, at, id);
    state.selections += priced.size;
    if (partial) return 'partial';
    return status === 'finished' ? 'finished' : 'ok';
  }
  const WRITE_BUDGET = 12_000;
  const budget = { left: WRITE_BUDGET };

  /** Writes the games that changed since the last call; quick when nothing moved. */
  // Only while BETBY is the main source — or while BETBY games still have open bets (they settle):
  // with WinHouse as the main source the importer otherwise stays idle.
  const hasOpenLegs = db.prepare("SELECT 1 FROM bet_legs l JOIN events e ON e.id = l.event_id WHERE l.status = 'open' AND e.source = 'betby' LIMIT 1");
  const needed = () => primarySource(db) === 'betby' || !!hasOpenLegs.get();
  function sync({ force = false } = {}) {
    if (!on || (!force && !needed())) return state;
    const t = now();
    liveAge = fullFreshLive();
    let events = 0; let finished = 0; let skipped = 0;
    state.selections = 0;
    // Per sport, the games written this round: markets seen, left unnamed, prices, with the full list.
    const before = state.bySport; state.bySport = {};
    const dict = betby.dict || {};
    try {
      budget.left = WRITE_BUDGET;
      tx(db, () => {
        const seen = new Set();
        // The games someone is looking at first, then the live ones, then the rest.
        const first = [...viewed.keys()].map((vid) => betby.stores.live.get(vid) || betby.stores.prematch.get(vid)).filter(Boolean);
        for (const feed of ['first', 'live', 'prematch']) {
          for (const ev of feed === 'first' ? first : betby.stores[feed].values()) {
            if (seen.has(ev.id)) continue; // a game in both feeds: the live one wins
            seen.add(ev.id);
            // Unchanged and not in play: nothing to write (a live game is written every time: its clock runs).
            const mark = `${ev.updatedAt}|${full.get(ev.id)?.at || 0}`;
            if (synced.get(ev.id) === mark && !endedSince.has(ev.id) && Number(ev.state?.status) !== 1) continue;
            const info = isWanted(ev, dict, t, !synced.has(ev.id));
            if (!info) {
              skipped += 1;
              synced.set(ev.id, mark);
              // Imported before the league rules: its prices close (and the lists leave it out).
              const row = findEvent.get(SOURCE, ev.id);
              if (row && !closedOut.has(row.id) && row.status !== 'finished') { db.prepare('UPDATE selections SET active = 0 WHERE event_id = ?').run(row.id); closedOut.add(row.id); written.delete(row.id); }
              continue;
            }
            const r = writeOne(ev, info, t);
            // Cut short by the write budget: written again next round.
            if (r === 'partial') synced.delete(ev.id); else synced.set(ev.id, mark);
            if (r === 'finished') finished += 1;
            if (r !== 'skip') events += 1;
          }
        }
        // Games gone from both feeds before they started: their prices close.
        for (const id of [...synced.keys()]) {
          if (seen.has(id)) continue;
          synced.delete(id); full.delete(id); mcache.delete(id);
          const row = findEvent.get(SOURCE, id);
          if (row) written.delete(row.id);
          if (row && row.status === 'scheduled') db.prepare('UPDATE selections SET active = 0 WHERE event_id = ?').run(row.id);
        }
        // Games in play no longer in either feed (also those left from before a restart).
        const stamp = nowIso();
        for (const row of db.prepare("SELECT id, external_id, wh_missing_since FROM events WHERE source = ? AND status = 'live'").all(SOURCE)) {
          if (betby.stores.live.has(row.external_id) || betby.stores.prematch.has(row.external_id)) continue;
          // Already marked gone, unless it had ended (then it is finished now).
          if (row.wh_missing_since && !['ended', 'cancelled'].includes(lastStatus.get(row.external_id))) continue;
          db.prepare('UPDATE selections SET active = 0 WHERE event_id = ?').run(row.id);
          written.delete(row.id); openCount.set(row.id, 0);
          if (lastStatus.get(row.external_id) === 'ended') {
            db.prepare("UPDATE events SET status = 'finished', clock = 'Final', updated_at = ? WHERE id = ?").run(stamp, row.id);
            finished += 1; toSettle.add(row.id);
          } else if (lastStatus.get(row.external_id) === 'cancelled') {
            db.prepare("UPDATE events SET status = 'cancelled', updated_at = ? WHERE id = ?").run(stamp, row.id);
            toSettle.add(row.id);
          } else db.prepare('UPDATE events SET wh_missing_since = ?, live_odds_at = NULL, updated_at = ? WHERE id = ?').run(stamp, stamp, row.id);
          lastStatus.delete(row.external_id);
        }
      });
      settleRound(t);
      // A quiet round (nothing written) keeps the last picture.
      if (!Object.keys(state.bySport).length) state.bySport = before;
      Object.assign(state, { lastSyncAt: nowIso(), events, finished, skipped, error: null });
      if (finished) log(`BETBY: ${finished} jogo(s) terminado(s)`);
    } catch (err) { state.error = err.message; log(`BETBY importador: ${err.message}`); }
    return state;
  }

  // In play, a BETBY market leg is decided only once the score has held this long (VAR).
  const VAR_MS = 60_000;
  const outcomeOf = db.prepare('SELECT market_id, variant, outcome_id FROM betby_outcomes WHERE event_id = ? AND code = ?');
  /**
   * Settlement after each round (the BET62APOSTASESPORTIVAS rules, betbysettle.js): the games that
   * finished or were cancelled are settled at once (every market: ours by the score, BETBY's by their
   * ids); in play, BETBY's goal lines and 1st-half markets already decided are settled once the score
   * has held for the VAR delay. Our own in-play markets are the settlement engine's (every minute).
   */
  function settleRound(t) {
    for (const id of toSettle) {
      try { tx(db, () => settleEvent(db, id, { source: 'feed', note: 'Resultado da BETBY' })); } catch (err) { log(`BETBY liquidação ${id}: ${err.message}`); }
    }
    toSettle.clear();
    const live = db.prepare(`SELECT DISTINCT e.id, e.external_id, e.sport, e.home, e.away, e.retired, e.status, e.home_score, e.away_score, e.reg_home_score, e.reg_away_score,
        e.period_scores, e.wh_overtime, e.score_at, e.match_stats, e.red_home, e.red_away, e.bb_ticks FROM events e JOIN bet_legs l ON l.event_id = e.id AND l.status = 'open' AND l.market = 'x'
        WHERE e.source = ? AND e.status = 'live'`).all(SOURCE);
    for (const ev of live) {
      const held = ev.score_at && t - Date.parse(ev.score_at) >= VAR_MS;
      if (!held) continue;
      const r = betbyResult(ev, matchStatus.get(ev.external_id) ?? null);
      try {
        tx(db, () => {
          const bets = new Set();
          for (const leg of db.prepare("SELECT id, bet_id, code FROM bet_legs WHERE event_id = ? AND market = 'x' AND status = 'open'").all(ev.id)) {
            const ids = outcomeOf.get(ev.id, leg.code);
            if (!ids) continue;
            const [, group = '', label = ''] = leg.code.split('~');
            const out = betbyDecide({ marketId: ids.market_id, variant: ids.variant, outcomeId: ids.outcome_id, group, label }, r, { settled: true });
            if (!out) continue;
            db.prepare('UPDATE bet_legs SET status = ? WHERE id = ?').run(out, leg.id);
            bets.add(leg.bet_id);
          }
          for (const b of bets) settleBet(db, b);
        });
      } catch (err) { log(`BETBY liquidação ao vivo ${ev.id}: ${err.message}`); }
    }
  }

  /** Fetches one game's full markets (and its player names). */
  async function fetchFull(id) {
    const feed = betby.stores.live.has(id) ? 'live' : 'prematch';
    const [markets] = await Promise.all([
      betby.fetchEventMarkets?.(feed, id).catch(() => null),
      betby.fetchEventDescriptions?.(id).catch(() => null),
    ]);
    const prev = full.get(id);
    // A failed request keeps what was there (it expires on its own); `tried` paces the next attempt.
    if (markets && typeof markets === 'object') {
      full.set(id, { at: now(), tried: now(), markets });
      const pre = feed === 'prematch' && betby.stores.prematch.get(id);
      if (pre && Number(pre.desc?.scheduled) * 1000 - now() >= FULL_AHEAD_DAYS * 86_400_000) {
        const text = JSON.stringify(markets);
        if (text.length < 400_000) try { saveFull.run(id, now(), text); } catch { /* kept in memory only */ }
      }
    }
    else full.set(id, { at: prev?.markets ? prev.at : 0, tried: now(), markets: prev?.markets || null });
  }

  /**
   * Brings in the full markets of a few games per round: the ones being looked at (every 20 s), the
   * live ones (every minute, the oldest first), then the pre-match ones of the next two days (every
   * 10 minutes). Bounded, so BETBY is asked a handful of times per round.
   */
  // The pace adapts to BETBY: a round that mostly fails halves the next rounds' size and waits longer
  // (BETBY slowing or refusing us); rounds that answer bring the pace back up.
  const pace = { max: 30, pauseUntil: 0, pauseMs: 0 };
  async function enrich({ max = pace.max, parallel = 2 } = {}) {
    // Only while BETBY is the site's main source: otherwise its games are not shown.
    if (!on || enriching || !betby.fetchEventMarkets || primarySource(db) !== 'betby') return 0;
    const paused = now() < pace.pauseUntil;
    // A game in extra time or penalties: its markets are all new (the 90 minutes' close, extra time's open) and
    // the live index carries only one or two of them — its full list is asked for even while BETBY limits us.
    const decisive = (ev) => { const ms = Number(ev?.state?.match_status); return EXTRA_PHASE.has(ms) || PEN_PHASE.has(ms); };
    const hot = paused ? [...betby.stores.live.values()].filter((ev) => decisive(ev) && Number(ev.state?.status) === 1) : [];
    if (paused && !viewed.size && !hot.length) return 0;
    enriching = true;
    try {
      const t = now();
      const dict = betby.dict || {};
      const age = (id) => t - (full.get(id)?.tried || full.get(id)?.at || 0);
      // A goal or a new phase (penalties, extra time, a new set…) since the last full list: asked again first.
      const stale = (ev) => (!!ev.scoreChangedAt && (full.get(ev.id)?.at || 0) < ev.scoreChangedAt)
        || (!!ev.phaseChangedAt && (full.get(ev.id)?.at || 0) < ev.phaseChangedAt);
      const pick = [];
      for (const [id, at] of viewed) {
        if (t - at > 3 * 60_000) { viewed.delete(id); continue; }
        const vev = betby.stores.live.get(id);
        if (age(id) > 20_000 || (vev && stale(vev) && age(id) > 5_000)) pick.push(id);
      }
      // A goal since the last full list: first (its lines moved), then the oldest.
      const live = [...betby.stores.live.values()].filter((ev) => Number(ev.state?.status) === 1 && (age(ev.id) > 45_000 || (stale(ev) && age(ev.id) > 5_000)) && isWanted(ev, dict, t))
        .sort((a, b) => Number(stale(b)) - Number(stale(a)) || age(b.id) - age(a.id)).map((ev) => ev.id);
      const pre = [...betby.stores.prematch.values()].filter((ev) => !betby.stores.live.has(ev.id) && Number(ev.desc?.scheduled) * 1000 - t < FULL_AHEAD_DAYS * 86_400_000
        && age(ev.id) > 30 * 60_000 && isWanted(ev, dict, t))
        .sort((a, b) => Number(full.has(a.id)) - Number(full.has(b.id)) || Number(a.desc.scheduled) - Number(b.desc.scheduled)).map((ev) => ev.id);
      // Later games (up to 180 days): only those the feed sends with no price at all (else they would not
      // show), every 6 hours, after the rest.
      const far = [...betby.stores.prematch.values()].filter((ev) => !betby.stores.live.has(ev.id) && Number(ev.desc?.scheduled) * 1000 - t >= FULL_AHEAD_DAYS * 86_400_000
        && !Object.keys(ev.markets || {}).length && age(ev.id) > 6 * 3600_000 && isWanted(ev, dict, t))
        .sort((a, b) => Number(a.desc.scheduled) - Number(b.desc.scheduled)).map((ev) => ev.id);
      const outr = [...betby.stores.prematch.values()].filter((ev) => ev.desc?.type !== 'match' && age(ev.id) > 6 * 3600_000 && isWanted(ev, dict, t))
        .slice(0, 5).map((ev) => ev.id);
      // A share of each round (a third; half of it for the far games) is kept for the games not in play: with
      // many games live, those alone would fill every round and the later games would never get their prices.
      const reserve = Math.max(2, Math.floor(max / 3));
      const farShare = Math.min(far.length, Math.ceil(reserve / 2));
      const rest = [...new Set([...far.slice(0, farShare), ...pre, ...outr, ...far])];
      const liveRoom = Math.max(0, max - pick.length - Math.min(rest.length, reserve));
      // Paused: one request a round — a game someone is watching, else the game in extra time / penalties waiting longest.
      const hotIds = hot.filter((ev) => age(ev.id) > 20_000 && isWanted(ev, dict, t)).sort((a, b) => age(b.id) - age(a.id)).map((ev) => ev.id);
      // Not paused: the games in extra time / penalties right after the ones being watched.
      const liveFirst = [...live.filter((id) => decisive(betby.stores.live.get(id))), ...live];
      const ids = paused ? [...pick, ...hotIds].slice(0, 1) : [...new Set([...pick, ...liveFirst.slice(0, liveRoom), ...rest, ...liveFirst])].slice(0, max);
      if (!ids.length) return 0;
      const t0 = Date.now(); const t0Now = now();
      // A batch that gets nothing back (BETBY refusing: rate limit) ends the round at once, so we stop asking.
      for (let i = 0; i < ids.length; i += parallel) {
        const batch = ids.slice(i, i + parallel);
        await Promise.all(batch.map((id) => fetchFull(id).catch(() => {})));
        if (!batch.some((id) => full.get(id)?.markets && full.get(id).at >= t0Now)) { ids.length = i + batch.length; break; }
      }
      const got = ids.filter((id) => full.get(id)?.markets && full.get(id).at >= t0Now).length;
      if (ids.length >= 2 && got / ids.length < 0.2) {
        pace.max = Math.max(5, Math.floor(pace.max / 2));
        pace.pauseMs = Math.min(15 * 60_000, Math.max(2 * 60_000, pace.pauseMs * 2));
        pace.pauseUntil = now() + pace.pauseMs;
      } else if (got / Math.max(1, ids.length) >= 0.8) { pace.max = Math.min(40, pace.max + 5); pace.pauseMs = 0; }
      state.enrich = { rounds: (state.enrich?.rounds || 0) + 1, at: nowIso(), asked: ids.length, got, ms: Date.now() - t0, waiting: pick.length + live.length + pre.length + far.length - ids.length,
        pace: pace.max, pausedUntil: pace.pauseUntil > now() ? new Date(pace.pauseUntil).toISOString() : null };
      // Forget games no longer in the feeds.
      if (betby.stores.prematch.size) {
        for (const id of full.keys()) if (!betby.stores.live.has(id) && !betby.stores.prematch.has(id)) { full.delete(id); dropFull.run(id); }
      }
      return ids.length;
    } finally { enriching = false; }
  }

  /**
   * Someone opened this game's page. Returns at once when its full markets are already in (they are
   * refreshed in the background); otherwise they are fetched now and written, and the caller may wait.
   */
  const touching = new Map(); // BETBY id → the fetch in flight
  function touch(externalId) {
    const id = String(externalId || '');
    if (!on || !id || (!betby.stores.live.has(id) && !betby.stores.prematch.has(id))) return Promise.resolve();
    viewed.set(id, now());
    const have = !!full.get(id)?.markets;
    if (now() - (full.get(id)?.tried || full.get(id)?.at || 0) < 20_000) return Promise.resolve();
    if (!touching.has(id)) {
      const p = fetchFull(id).then(() => { sync(); }).finally(() => touching.delete(id));
      touching.set(id, p);
    }
    return have ? Promise.resolve() : touching.get(id);
  }

  const status = () => ({
    on, primary: primarySource(db), ...state, full: [...full.values()].filter((f) => f.markets).length, collector: betby?.status?.() || null, trackers: betby?.trackerReport?.() || null,
    // What BETBY's pre-match feed carries, by how far ahead (all its matches / with prices in the feed).
    ahead: (() => {
      const t = now(); const out = { '0-7': [0, 0], '7-30': [0, 0], '30-180': [0, 0], '180+': [0, 0] };
      for (const ev of betby?.stores?.prematch?.values?.() || []) {
        if (ev?.desc?.type !== 'match') continue;
        const d = (Number(ev.desc.scheduled) * 1000 - t) / 86_400_000;
        const k = d < 7 ? '0-7' : d < 30 ? '7-30' : d < 180 ? '30-180' : '180+';
        out[k][0] += 1; if (Object.keys(ev.markets || {}).length) out[k][1] += 1;
      }
      return out;
    })(),
    // The 25 biggest, plus every tennis one (to see the exact name of a tournament that does not show up).
    leaguesOut: [...skippedLeagues].sort((a, b) => b[1] - a[1]).filter(([k], i) => i < 25 || k.startsWith('tenis|') || k.startsWith('futebol|')).slice(0, 150).map(([k, n]) => { const [sport, league, reason] = k.split('|'); return { sport, league, reason, n }; }),
    games: db.prepare("SELECT status, COUNT(*) AS n FROM events WHERE source = 'betby' GROUP BY status").all(),
    sportsAvailable: (() => {
      const out = new Map();
      const dict = betby?.dict || {};
      for (const [feed, store] of [['live', betby?.stores?.live], ['prematch', betby?.stores?.prematch]]) {
        for (const ev of store?.values?.() || []) {
          const id = String(ev?.desc?.sport ?? '');
          if (!id) continue;
          const r = out.get(id) || { id, name: dict.sports?.[id]?.name || `#${id}`, live: 0, prematch: 0, slug: sportSlug(id, dict) };
          r[feed] += 1;
          out.set(id, r);
        }
      }
      return [...out.values()].sort((a, b) => (b.live + b.prematch) - (a.live + a.prematch));
    })(),
    outrights: { inBase: db.prepare("SELECT COUNT(*) AS n FROM events WHERE source = 'betby' AND away = '' AND status IN ('scheduled', 'live')").get().n,
      seen: betbyOutrightsSeen().slice(-8) },
  });
  /** The live mini-field (tracker page) of one of our BETBY games, or null. */
  const trackerOf = (externalId) => (on ? betby.trackerFor?.(externalId) || null : null);
  /** True when one of our BETBY games is left out by the league rules (an old row still in the base). */
  const hides = (e) => e?.source === SOURCE && !!leagueReason(e, { ...rulesFor(block, e.sport, e.competition), ...(e.away ? {} : { leagues: null }) });
  /** How many markets one of our BETBY games has open besides the main one, or undefined when not known. */
  const marketCount = (eventId) => openCount.get(eventId);
  /**
   * Admin: one market as it comes in the per-game full lists (raw) and what our naming makes of it — to see why
   * a market stays "unnamed".
   */
  function fullSample(marketId) {
    const id = String(marketId);
    const out = [];
    for (const [evId, f] of full) {
      const m = f?.markets?.[id];
      if (!m) continue;
      const ev = betby.stores.live.get(evId) || betby.stores.prematch.get(evId) || { id: evId };
      // The first line with prices (an empty line says nothing about the naming).
      const [variant, outcomes] = Object.entries(m).find(([, o]) => o && typeof o === 'object' && Object.keys(o).length) || Object.entries(m)[0] || [];
      const named = betby.namedMarket?.(ev, id, variant);
      const sport = ev.desc ? sportSlug(ev.desc.sport, betby.dict) : null;
      out.push({ game: evId, variants: Object.keys(m).slice(0, 4), raw: JSON.stringify(m).slice(0, 400),
        named: named ? { name: named.name, outcomes: Object.keys(outcomes || {}).slice(0, 6).map((o) => `${o} → ${named.outcome(o) ?? '∅'}`) } : null,
        sport, kind: named?.kind || null,
        result: specialMarket(id, variant, outcomes || {}, named, sport).map((x) => x.code).slice(0, 6) });
      if (out.length >= 3) break;
    }
    return out;
  }
  /**
   * Admin: why one of our BETBY games' market prices are open or padlocked. `ref`: our event id or BETBY's.
   * Per 'Mais mercados' price: where it comes from (the feed / the full list), BETBY's own block (b:1),
   * missing from the data, or our copy of the full list too old.
   */
  function gameReport(ref) {
    const key = String(ref || '').trim();
    const row = db.prepare("SELECT id, external_id, sport, home, away, status FROM events WHERE source = ? AND (external_id = ? OR id = ?)").get(SOURCE, key, Number(key) || -1);
    if (!row) return { error: 'Jogo BETBY não encontrado (use o número do URL #/jogo/N).' };
    const ev = betby.stores.live.get(row.external_id) || betby.stores.prematch.get(row.external_id) || null;
    const t = now();
    const live = row.status === 'live';
    const f = full.get(row.external_id);
    const fresh = fullOf(row.external_id, live, t, row.sport);
    const gone = goneSel.get(row.id) || new Set();
    const out = { game: `${row.home} - ${row.away}`, id: row.id, betbyId: row.external_id, sport: row.sport, status: row.status,
      inFeed: ev ? (betby.stores.live.has(row.external_id) ? 'ao vivo' : 'pré-jogo') : 'não está no feed', betbyStatus: ev?.state ? `${ev.state.status}/${ev.state.match_status ?? '-'}` : null,
      feedMarkets: Object.keys(ev?.markets || {}).length,
      full: f ? { markets: f.markets ? Object.keys(f.markets).length : 0, ageS: f.at ? Math.round((t - f.at) / 1000) : null, triedS: f.tried ? Math.round((t - f.tried) / 1000) : null,
        fresh: !!fresh, maxS: Math.round((live ? liveAge : FULL_FRESH_PRE) / 1000) } : null,
      pace: state.enrich || null, markets: [] };
    const byMarket = new Map();
    for (const s of selsOf.all(row.id)) {
      if (s.market !== 'x') continue;
      const ids = idsOfCode.get(row.id, s.code);
      const mid = ids?.market_id || '?';
      const a = ev?.markets?.[mid]; const b = f?.markets?.[mid];
      const src = a ? 'feed' : b ? (fresh ? 'lista completa' : 'lista completa (velha)') : '—';
      const cell = ids ? (a || (fresh ? b : null))?.[ids.variant]?.[ids.outcome_id] : null;
      const why = gone.has(`x|${s.code}`) ? 'saiu (decidido / período acabado)'
        : s.active ? 'aberto'
          : cell?.b === 1 ? 'BETBY bloqueou (b:1)'
            : cell && !(Number(cell.k) > 1) ? 'BETBY sem odd'
              : !a && b && !fresh ? 'cadeado nosso: a lista completa é velha'
                : !a && !b ? 'cadeado: a BETBY já não envia este mercado'
                  : 'cadeado: esta linha já não vem';
      const [, group = ''] = s.code.split('~');
      const m = byMarket.get(mid) || { id: mid, name: group, source: src, n: 0, open: 0, reasons: {} };
      m.n += 1; if (s.active) m.open += 1;
      m.reasons[why] = (m.reasons[why] || 0) + 1;
      byMarket.set(mid, m);
    }
    out.markets = [...byMarket.values()].sort((x, y) => x.open - y.open).slice(0, 60);
    // Markets BETBY sends for this game that give nothing on the site, and why.
    const shown = new Set([...byMarket.keys()].map(String));
    const sources = [['feed', ev?.markets || {}], [fresh ? 'lista completa' : 'lista completa (velha)', f?.markets || {}]];
    out.notShown = [];
    for (const [src, ms] of sources) {
      for (const [mid, variants] of Object.entries(ms)) {
        if (shown.has(String(mid)) || MAPPED.has(String(mid)) || out.notShown.some((x) => x.id === mid)) continue;
        const [variant, outcomes] = Object.entries(variants || {}).find(([, o]) => o && Object.keys(o).length) || [];
        const named = ev ? betby.namedMarket?.(ev, mid, variant) : null;
        const sels = named ? specialMarket(mid, variant, outcomes || {}, named, row.sport) : [];
        const why = !variant ? 'sem preços' : !named ? 'sem nome no catálogo' : String(mid) === '60255' || shortWindow(variant) ? 'janela curta (fora de propósito)'
          : row.sport === 'futebol' && named.player && named.kind ? 'na lista de marcadores' : !sels.length ? 'o nome não deu opções' : src.includes('velha') ? 'lista velha: à espera da nova' : 'por escrever (próxima ronda)';
        out.notShown.push({ id: mid, name: named?.name || '', source: src, why });
        if (out.notShown.length >= 40) break;
      }
    }
    return out;
  }
  /** In play, the prices that left the page for one of our BETBY games (Set of 'market|code'), or undefined. */
  const goneOf = (eventId) => goneSel.get(eventId);
  /**
   * Admin: the BETBY games (live and pre-match) whose league, country or teams contain the text, with what
   * we make of each — in or out (and why), our game and how many prices it has open.
   */
  const openSels = db.prepare('SELECT COUNT(*) AS n FROM selections WHERE event_id = ? AND active = 1');
  function findInFeed(text) {
    const q = tourKey(text);
    if (q.length < 3) return [];
    const dict = betby.dict || {}; const t = now(); const out = []; const seen = new Set();
    for (const [feed, store] of [['ao vivo', betby.stores.live], ['pré-jogo', betby.stores.prematch]]) {
      for (const ev of store.values()) {
        const d = ev?.desc;
        if (!d || seen.has(ev.id)) continue;
        const competition = competitionOf(dict, d);
        const teams = (Array.isArray(d.competitors) ? d.competitors : []).map((c) => c?.name).filter(Boolean);
        const category = dict.categories?.[String(d.category)]?.name || '';
        const tournament = dict.tournaments?.[String(d.tournament)]?.name || '';
        if (!tourKey(`${competition} ${category} ${tournament} ${teams.join(' ')}`).includes(q)) continue;
        seen.add(ev.id);
        const row = findEvent.get(SOURCE, ev.id);
        out.push({
          betbyId: ev.id, feed, type: d.type, sport: dict.sports?.[String(d.sport)]?.name || String(d.sport), slug: sportSlug(d.sport, dict),
          category, tournament, competition, game: teams.join(' - '), start: Number.isFinite(Number(d.scheduled)) ? new Date(Number(d.scheduled) * 1000).toISOString() : null,
          feedMarkets: Object.keys(ev.markets || {}).length, why: wantedWhy(ev, dict, t, block),
          ourId: row?.id || null, status: row?.status || null, open: row ? openSels.get(row.id).n : 0,
        });
        if (out.length >= 80) return out;
      }
    }
    return out.sort((a, b) => String(a.start).localeCompare(String(b.start)));
  }

  return { on, sync, enrich, touch, trackerOf, hides, closedEarly: () => [...closedEarly.values()], findInFeed, marketCount, goneOf, status, fullSample, gameReport, liveMaxAge: () => fullFreshLive() / 1000 };
}
