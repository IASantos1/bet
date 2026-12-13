// BETBY settlement by Betradar market / outcome ids — the rules of the BET62APOSTASESPORTIVAS settlement
// engine (apps/web/src/lib/server/settlement.ts, decideLeg), brought here for the BETBY games' "Mais
// mercados" ('x' selections). Each 'x' selection keeps the market, variant and outcome ids it came from
// (table betby_outcomes), so a leg is decided by what it IS, not by reading its name:
//
//  - Finished game: decided by the result (regulation time in football: 1st + 2nd half; with extra
//    time only the "winner" markets).
//  - In play: goal lines already decided (an "over" passed is won, an "under" passed is lost; both
//    teams scored) and the 1st-half markets once the half is over — always with the score unchanged
//    for 60 s (VAR), which the caller checks (`settled`).
//  - Cancelled / abandoned: void.
//  - What the result does not decide (cards, corners, scorers…): left for the operator (null).
// Asian quarter lines split the stake there (half won / half lost); our legs are won / lost / void,
// so a quarter line is left for the operator (null).
//
// Pure functions: no database here (betting.js and betbyfeed.js call them).

const plain = (d) => (d > 1e-9 ? 'won' : d < -1e-9 ? 'lost' : 'void');
const quarter = (line) => Math.abs((line * 4) % 2) === 1;
/** A line's result: whole / half lines only (a quarter line needs a half result: the operator's). */
const lineResult = (line, diff) => (quarter(line) ? null : plain(diff(line)));

function specs(variant) {
  const out = {};
  for (const part of String(variant || '').split('|')) { const i = part.indexOf('='); if (i > 0) out[part.slice(0, i)] = part.slice(i + 1); }
  return out;
}

const winner3 = (s, outcome) => {
  const res = s.home > s.away ? '1' : s.home < s.away ? '3' : '2';
  return ['1', '2', '3'].includes(outcome) ? (outcome === res ? 'won' : 'lost') : null;
};
const goalsFor = (who, s) => (who === 'home' ? s.home : who === 'away' ? s.away : s.home + s.away);

// Goal totals by market id: who scores and in which part (regular time, 1st half, 2nd half).
const TOTALS = {
  18: { who: 'all', part: 'regular' }, 19: { who: 'home', part: 'regular' }, 20: { who: 'away', part: 'regular' },
  68: { who: 'all', part: 'first' }, 69: { who: 'home', part: 'first' }, 70: { who: 'away', part: 'first' },
  90: { who: 'all', part: 'second' },
};

const int = (v) => (Number.isInteger(v) ? v : null);
/** The game's statistics as kept in events.match_stats ({ corners: [h, a], yellow: [h, a], final }), or null. */
function statsOf(raw) {
  let st = raw;
  if (typeof raw === 'string') { try { st = JSON.parse(raw); } catch { return null; } }
  return st && typeof st === 'object' ? st : null;
}
const pair = (h, a) => (int(h) !== null && int(a) !== null ? { home: h, away: a } : null);

/**
 * The result of one of our BETBY games, as the rules read it. `ev`: our events row; `matchStatus`: the
 * Betradar match status last seen (null when not known — a finished game does not need it).
 */
export function betbyResult(ev, matchStatus = null) {
  let periods = [];
  try { const p = JSON.parse(ev.period_scores || 'null'); if (Array.isArray(p)) periods = p.filter((x) => Array.isArray(x) && x.length === 2); } catch { /* none */ }
  const football = ev.sport === 'futebol' || ev.sport === 'futsal';
  const final = pair(ev.home_score, ev.away_score);
  const reg = pair(ev.reg_home_score, ev.reg_away_score);
  const [p1, p2] = periods;
  // Football: regular time = 1st + 2nd half (no extra time) when BETBY gives the halves.
  const regular = reg || (football && p1 && p2 ? { home: p1[0] + p2[0], away: p1[1] + p2[1] } : final);
  return {
    football,
    status: ev.status === 'cancelled' ? 'cancelled' : ev.status === 'finished' ? 'finished' : 'live',
    matchStatus,
    final, regular,
    first: p1 ? { home: p1[0], away: p1[1] } : null,
    halves: periods.length,
    overtime: !!reg || !!ev.wh_overtime || matchStatus === 110 || matchStatus === 120,
    sport: ev.sport || null, periods, home: ev.home || '', away: ev.away || '', retired: !!ev.retired,
    stats: statsOf(ev.match_stats),
    red: Number.isInteger(ev.red_home) && Number.isInteger(ev.red_away) ? [ev.red_home, ev.red_away] : null,
  };
}

/**
 * Decides one 'x' leg: `leg` = { marketId, variant, outcomeId, label (the outcome's name), group (the
 * market's name) }; `r` = betbyResult(); `settled` = the game is over, or its score has held for the
 * VAR delay. 'won' | 'lost' | 'void', or null when the result does not decide it (yet).
 */
export function betbyDecide(leg, r, { settled = true } = {}) {
  if (r.status === 'cancelled') return 'void';
  const final = r.status === 'finished';
  if (!settled && !final) return null;
  const m = String(leg.marketId);
  const o = String(leg.outcomeId);
  const sp = specs(leg.variant);
  const s = r;
  const secondHalf = s.regular && s.first ? { home: s.regular.home - s.first.home, away: s.regular.away - s.first.away } : null;
  // 1st half over: half time (31), 2nd half (7), or the 2nd half's score is in.
  const firstHalfDone = final || r.matchStatus === 31 || r.matchStatus === 7 || r.halves >= 2;

  if (r.football && TOTALS[m] && sp.total !== undefined) {
    const t = TOTALS[m];
    const line = Number(sp.total);
    const part = t.part === 'regular' ? s.regular : t.part === 'first' ? s.first : secondHalf;
    if (!part || !Number.isFinite(line)) return null;
    const goals = goalsFor(t.who, part);
    const over = o === '12'; const under = o === '13';
    if (!over && !under) return null;
    const partDone = t.part === 'first' ? firstHalfDone : final;
    if (partDone) return lineResult(line, (l) => (over ? goals - l : l - goals));
    // In play: goals only go up — an "over" passed has won, an "under" passed has lost.
    const top = quarter(line) ? line + 0.25 : line;
    if (goals > top) return over ? 'won' : 'lost';
    return null;
  }

  if (r.football && m === '29' && s.regular) {
    const both = s.regular.home > 0 && s.regular.away > 0;
    if (both) return o === '74' ? 'won' : o === '76' ? 'lost' : null;
    if (final) return o === '74' ? 'lost' : o === '76' ? 'won' : null;
    return null;
  }

  if (r.football && (m === '60' || m === '83')) {
    const part = m === '60' ? s.first : secondHalf;
    const done = m === '60' ? firstHalfDone : final;
    return part && done ? winner3(part, o) : null;
  }

  if (!final) return betbyGeneric(leg, r);

  // From here on only with the game over.
  if (m === '1') {
    if (!r.football && s.overtime) return null; // regular-time 1X2 in another sport after overtime: the operator
    return s.regular ? winner3(s.regular, o) : null;
  }
  if (r.football && m === '10' && s.regular) {
    const res = s.regular.home > s.regular.away ? '1' : s.regular.home < s.regular.away ? '3' : '2';
    const covers = { 9: ['1', '2'], 10: ['1', '3'], 11: ['2', '3'] };
    return covers[o] ? (covers[o].includes(res) ? 'won' : 'lost') : null;
  }
  if (r.football && m === '11' && s.regular) {
    if (s.regular.home === s.regular.away) return 'void';
    const homeWins = s.regular.home > s.regular.away;
    return o === '4' ? (homeWins ? 'won' : 'lost') : o === '5' ? (homeWins ? 'lost' : 'won') : null;
  }
  if (r.football && m === '16' && s.regular && sp.hcp !== undefined) {
    const h = Number(sp.hcp);
    if (!Number.isFinite(h)) return null;
    const margin = s.regular.home - s.regular.away;
    // The handicap is the home side's; the away selection has the mirror line.
    if (o === '1714') return lineResult(h, (l) => margin + l);
    if (o === '1715') return lineResult(-h, (l) => -margin + l);
    return null;
  }
  if (r.football && m === '14' && s.regular && sp.hcp) {
    const [a, b] = sp.hcp.split(':').map(Number);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    const map = { 1711: '1', 1712: '2', 1713: '3' };
    return map[o] ? winner3({ home: s.regular.home + a, away: s.regular.away + b }, map[o]) : null;
  }
  if (['186', '219', '340', '406'].includes(m) && s.final) {
    if (s.final.home === s.final.away) return 'void';
    const homeWins = s.final.home > s.final.away;
    return o === '4' ? (homeWins ? 'won' : 'lost') : o === '5' ? (homeWins ? 'lost' : 'won') : null;
  }
  // Correct score (football): the selection is "2:1"; "other" waits for the operator.
  if (r.football && s.regular && /resultado exato|resultado correto|correct score/i.test(leg.group || '') && !/parte|half|tempo/i.test(leg.group || '')) {
    const mm = /^\s*(\d+)\s*[:-]\s*(\d+)\s*$/.exec(leg.label || '');
    if (!mm) return null;
    return Number(mm[1]) === s.regular.home && Number(mm[2]) === s.regular.away ? 'won' : 'lost';
  }
  return betbyGeneric(leg, r);
}

// ---------- Every sport: the Betradar outcome ids and the line's specifiers ----------
// Betradar uses the same outcome ids in every sport: 1 / 2 / 3 home / draw / away, 4 / 5 a two-way
// winner, 12 / 13 over / under ("total="), 1714 / 1715 a handicap ("hcp=", the home side's line),
// 1711–1713 a european handicap ("hcp=1:0"), 9 / 10 / 11 double chance, 70 / 72 odd / even, 74 / 76
// yes / no. The part of the match comes from the line (setnr, quarternr, periodnr, inningnr, halfnr)
// or the market's name ("1.º set", "2.ª parte", "3.º quarto"). Only the score can decide them: a
// market about anything else (cards, corners, players, times, races, tie-breaks…) or with another
// specifier waits for the operator. A part is read once it is over; the whole match once it ended.

// Sports whose final score counts sets (their parts count games / points).
const SET_SPORTS = new Set(['tenis', 'voleibol', 'voleipraia', 'tenismesa', 'badminton']);
// Played in quarters (a half is two quarters).
const QUARTERS = new Set(['basquetebol', 'futamericano', 'netball']);
// Their score says nothing about these markets (legs, frames, rounds, runs per innings…): the operator.
const NO_GENERIC = new Set(['dardos', 'snooker', 'criquete', 'boxe', 'mma', 'golfe', 'formula1', 'motorismo', 'ciclismo', 'cavalos', 'atletismo', 'esqui', 'xadrez', 'surf', 'vela', 'sumo']);
const SCORE_SPECS = new Set(['total', 'hcp', 'setnr', 'quarternr', 'periodnr', 'halfnr', 'inningnr']);
const NOT_SCORE = /(canto|corner|cart[aã]o|cart[oõ]es|\bcards?\b|booking|amarel|vermelh|remate|shot|falta|foul|fora de jogo|offside|substitu|marcador|scorer|jogador|player|minuto|minute|pr[oó]xim|\bnext\b|[uú]ltim|\blast\b|primeir[oa] a |first to|corrida|race|\baces?\b|break|tie.?break|posse|possession|assist|kills?\b|wicket|180|checkout|exat|exact|correct|margem|margin|ambas as partes|both halves|vence (ambas|as duas|todos)|win (both|all)|a zero|to nil|clean sheet|inviolad|resto|rest of|remaining|tempo de|quando|when|qual |which|maior|highest|menor|lowest|mais alt|método|metodo|method|intervalo de|from|desde|duplo|double result|intervalo ?\/|\/ ?final|win by|(primeir[oa]s|first) \d|sequ[eê]ncia|streak|seguid|in a row|consecutiv|pontos? (de|no) servi|serve|deuce|\b40\b|super ?over|power ?play)/i;
const INCL_OT = /(prolongamento|overtime|incl|extra|penalt|super over|inc\.)/i;
const INCL_OT_IDS = new Set(['219', '223', '225', '227', '228', '251', '340', '406']);

const plainName = (v) => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** The part of the match a market's name is about: { kind: 'set' | 'half' | 'period', n }, or null. */
export function partOfName(group) {
  const g = String(group || '');
  const ord = '\\s*\\.?\\s*(?:[ªºo°a]|st|nd|rd|th)?\\s*';
  const set = new RegExp(`(?:^|[^\\d])(\\d)${ord}set\\b|\\bset\\s*(\\d)\\b`, 'i').exec(g);
  if (set) return { kind: 'set', n: Number(set[1] || set[2]) };
  const half = new RegExp(`(?:^|[^\\d])(\\d)${ord}(?:parte|tempo|half|metade)\\b`, 'i').exec(g);
  if (half) return { kind: 'half', n: Number(half[1]) };
  const word = /\b(primeira|primeiro|segunda|segundo|first|second)\s+(parte|tempo|half|metade)\b/i.exec(g);
  if (word) return { kind: 'half', n: /^(primeir|first)/i.test(word[1]) ? 1 : 2 };
  if (/\bintervalo\b|half.?time/i.test(g)) return { kind: 'half', n: 1 };
  const per = new RegExp(`(?:^|[^\\d])(\\d)${ord}(?:quarto|quarter|per[ií]odo|period|entrada|inning)\\b`, 'i').exec(g);
  return per ? { kind: 'period', n: Number(per[1]) } : null;
}

const okPair = (x) => Array.isArray(x) && Number.isInteger(x[0]) && Number.isInteger(x[1]);
const tennisSetOver = (x) => {
  if (!okPair(x)) return false;
  const hi = Math.max(x[0], x[1]); const lo = Math.min(x[0], x[1]);
  return (hi >= 6 && hi - lo >= 2) || (hi === 7 && lo === 6);
};

/** The score a BETBY market is about ({ home, away }), or null when it cannot be read (yet). */
function scopeScore(r, sp, group, marketId) {
  const sport = r.sport;
  const periods = Array.isArray(r.periods) ? r.periods : [];
  const final = r.status === 'finished';
  const name = plainName(group);
  const spec = ['setnr', 'quarternr', 'periodnr', 'inningnr'].find((k) => sp[k] !== undefined);
  const byName = partOfName(group);
  let kind = null; let n = 0;
  if (sp.halfnr !== undefined) { kind = 'half'; n = Number(sp.halfnr); }
  else if (spec) { kind = 'period'; n = Number(sp[spec]); }
  else if (byName) {
    if (byName.kind === 'half' && SET_SPORTS.has(sport)) return null;
    kind = byName.kind === 'set' ? 'period' : byName.kind; n = byName.n;
  }
  if (kind && !(n >= 1 && n <= 9)) return null;
  if (kind === 'period') {
    const x = periods[n - 1];
    // Over once a later part began, or the game ended (a tennis set also has to be a finished set).
    if (!okPair(x) || !(periods.length > n || final)) return null;
    if (sport === 'tenis' && !tennisSetOver(x)) return null;
    if (r.retired && periods.length === n) return null;
    return { home: x[0], away: x[1] };
  }
  if (kind === 'half') {
    if (QUARTERS.has(sport)) {
      const a = periods[2 * n - 2]; const b = periods[2 * n - 1];
      if (!okPair(a) || !okPair(b) || !(periods.length > 2 * n || final)) return null;
      return { home: a[0] + b[0], away: a[1] + b[1] };
    }
    const x = periods[n - 1];
    if (!okPair(x) || !(periods.length > n || final)) return null;
    return { home: x[0], away: x[1] };
  }
  // The whole match: only once it ended.
  if (!final || r.retired || !r.final) return null;
  if (SET_SPORTS.has(sport)) {
    // Games / points of the whole match: every part over, adding up to the final score in sets.
    if (/\b(jogos|games|pontos|points)\b/.test(name)) {
      if (!periods.length || !periods.every(okPair)) return null;
      if (sport === 'tenis' && !periods.every(tennisSetOver)) return null;
      const won = periods.filter(([h, a]) => h > a).length;
      if (won !== r.final.home || periods.length - won !== r.final.away) return null;
      return periods.reduce((acc, [h, a]) => ({ home: acc.home + h, away: acc.away + a }), { home: 0, away: 0 });
    }
    return r.final;
  }
  if (INCL_OT.test(name) || INCL_OT_IDS.has(String(marketId))) return r.final;
  // Regular time: the regulation score when known; with no overtime, the final one.
  const overtime = r.overtime || (QUARTERS.has(sport) && periods.length > 4);
  if (!overtime) return r.regular || r.final;
  if (r.football || sport === 'hoquei' || sport === 'andebol' || sport === 'futsal') return r.regular && r.regular !== r.final ? r.regular : null;
  if (QUARTERS.has(sport) && periods.length >= 4 && periods.slice(0, 4).every(okPair)) {
    return periods.slice(0, 4).reduce((acc, [h, a]) => ({ home: acc.home + h, away: acc.away + a }), { home: 0, away: 0 });
  }
  return null;
}

/** Is this team / player named in the market's (plain) name, as whole words? */
function namedIn(name, team) {
  const t = plainName(team).trim();
  return t.length >= 3 && new RegExp(`(^|[^a-z0-9])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(name);
}

// ---------- Football corners and cards, from the game's statistics (BETBY's live score) ----------
// Totals only ("Total de cantos", "<team> total de cantos", "Total de cartões", "1.ª parte - total de
// cantos"), over / under (12 / 13) on a "total=" line. In play, an over already passed is won (an under
// lost) — counts only go up — during regular time; the rest once the game ended in regular time with
// BETBY's final statistics. Cards (Betradar "bookings"): a yellow counts 1 and a red 2, so with a red
// card the exact count is the operator's (only an over passed on the yellow + red count is read).
// Anything else about corners / cards (1x2, handicaps, races, first / last, minutes…): the operator.
const PAST_REGULAR_MS = new Set([32, 33, 34, 40, 41, 42, 50, 110, 120]);
const STAT_OTHER = /(1x2|handicap|corrida|race|primeir|first|ultim|last|exat|exact|impar|\bpar\b|odd|even|minuto|minute|intervalo de|vermelh|\bred\b|vence|mais cantos|most|qual|which|metade|resto|rest of|&|\/)/;
function statDecide(leg, r) {
  if (r.sport !== 'futebol' && r.sport !== 'futsal') return undefined;
  const group = String(leg.group || '');
  const name = plainName(group);
  const corners = /\bcantos?\b|corner/.test(name);
  const cards = !corners && /cartao|cartoes|booking|\bcards?\b/.test(name);
  if (!corners && !cards) return undefined;
  const o = String(leg.outcomeId);
  const sp = specs(leg.variant);
  if ((o !== '12' && o !== '13') || sp.total === undefined || Object.keys(sp).some((k) => k !== 'total') || STAT_OTHER.test(name)) return null;
  const line = Number(sp.total);
  if (!Number.isFinite(line) || line < 0) return null;
  const st = r.stats || {};
  const yellowOnly = cards && /amarel|yellow/.test(name);
  const pair = corners ? st.corners : st.yellow;
  if (!Array.isArray(pair) || !Number.isInteger(pair[0]) || !Number.isInteger(pair[1])) return null;
  const red = cards && !yellowOnly ? (Array.isArray(r.red) ? r.red : null) : [0, 0];
  const one = namedIn(name, r.home) || /\b(casa|home)\b/.test(name);
  const two = namedIn(name, r.away) || /\b(fora|away|visitante)\b/.test(name);
  if (one && two) return null;
  const pick = (p) => (one ? p[0] : two ? p[1] : p[0] + p[1]);
  // Cards: yellows + reds is the least it can be (a red counts 2); exact only with no red card.
  const v = pick(pair) + (cards && !yellowOnly && red ? pick(red) : 0);
  const exact = !cards || yellowOnly || (red && pick(red) === 0);
  const part = partOfName(group);
  const inPlay = r.status === 'live' && !r.overtime && !PAST_REGULAR_MS.has(Number(r.matchStatus));
  if (part) {
    // The 1st half only, while it is still being played (the counts so far are the half's).
    if (part.kind !== 'half' || part.n !== 1 || r.status !== 'live' || Number(r.matchStatus) !== 6) return null;
    return v > line ? (o === '12' ? 'won' : 'lost') : null;
  }
  if (v > line && (inPlay || (r.status === 'finished' && !r.overtime))) return o === '12' ? 'won' : 'lost';
  if (r.status === 'finished' && !r.overtime && st.final && exact && red !== null) return lineResult(line, (l) => (o === '12' ? v - l : l - v));
  return null;
}

/** Any sport, any part: decided from the outcome id, the line and the score (null: the operator). */
export function betbyGeneric(leg, r) {
  if (!r || r.status === 'cancelled') return null;
  const stat = statDecide(leg, r);
  if (stat !== undefined) return stat;
  if (NO_GENERIC.has(r.sport)) return null;
  const m = String(leg.marketId);
  const o = String(leg.outcomeId);
  const sp = specs(leg.variant);
  if (Object.keys(sp).some((k) => !SCORE_SPECS.has(k))) return null;
  const group = String(leg.group || '');
  const name = plainName(group);
  if (NOT_SCORE.test(name) || name.includes('&')) return null;
  // In play, a total of sets of the whole match: the sets already started ("Mais de 2.5 sets" won once the
  // 3rd set begins). Decided only that way; the rest waits for the end.
  if (SET_SPORTS.has(r.sport) && r.status === 'live' && (o === '12' || o === '13') && sp.total !== undefined
    && !partOfName(group) && !['setnr', 'quarternr', 'periodnr', 'halfnr', 'inningnr'].some((k) => sp[k] !== undefined)
    && !/\b(jogos|games|pontos|points)\b/.test(name) && /\bsets?\b/.test(name) && r.final) {
    const started = Math.max(Array.isArray(r.periods) ? r.periods.length : 0, r.final.home + r.final.away);
    const line = Number(sp.total);
    if (!Number.isFinite(line) || started <= line) return null;
    return o === '12' ? 'won' : 'lost';
  }
  const sc = scopeScore(r, sp, group, m);
  if (!sc) return null;
  // One side's own total ("{$competitor1} total"): the team / player named in the market.
  const named = (team) => namedIn(name, team);
  const one = named(r.home) || /\b(casa|home|equipa 1|team 1|competidor 1)\b/.test(name);
  const two = named(r.away) || /\b(fora|away|visitante|equipa 2|team 2|competidor 2)\b/.test(name);
  if (one && two) return null;

  if ((o === '12' || o === '13') && sp.total !== undefined) {
    const line = Number(sp.total);
    if (!Number.isFinite(line) || line < 0) return null;
    const v = one ? sc.home : two ? sc.away : sc.home + sc.away;
    return lineResult(line, (l) => (o === '12' ? v - l : l - v));
  }
  if (one || two) return null; // a side's own market of another kind: not read here
  if ((o === '1714' || o === '1715') && sp.hcp !== undefined && !String(sp.hcp).includes(':')) {
    const h = Number(sp.hcp);
    if (!Number.isFinite(h)) return null;
    const margin = sc.home - sc.away;
    return o === '1714' ? lineResult(h, (l) => margin + l) : lineResult(-h, (l) => -margin + l);
  }
  if (['1711', '1712', '1713'].includes(o) && /^-?\d+:-?\d+$/.test(String(sp.hcp || ''))) {
    const [a, b] = String(sp.hcp).split(':').map(Number);
    return winner3({ home: sc.home + a, away: sc.away + b }, { 1711: '1', 1712: '2', 1713: '3' }[o]);
  }
  if (sp.total !== undefined || sp.hcp !== undefined) return null;
  if (['1', '2', '3'].includes(o)) return winner3(sc, o);
  if (o === '4' || o === '5') {
    // A two-way winner: a draw is void only when the market says "draw no bet"; otherwise the operator.
    if (sc.home === sc.away) return /(empate anula|draw no bet|\bdnb\b)/.test(name) ? 'void' : null;
    const homeWins = sc.home > sc.away;
    return (o === '4') === homeWins ? 'won' : 'lost';
  }
  if (['9', '10', '11'].includes(o)) {
    const res = sc.home > sc.away ? '1' : sc.home < sc.away ? '3' : '2';
    return { 9: ['1', '2'], 10: ['1', '3'], 11: ['2', '3'] }[o].includes(res) ? 'won' : 'lost';
  }
  if ((o === '70' || o === '72') && /([ií]mpar|impar|\bpar\b|odd|even)/.test(name)) {
    const odd = (sc.home + sc.away) % 2 === 1;
    return (o === '70') === odd ? 'won' : 'lost';
  }
  if ((o === '74' || o === '76') && /(ambas|both)/.test(name)) {
    const both = sc.home > 0 && sc.away > 0;
    return (o === '74') === both ? 'won' : 'lost';
  }
  return null;
}

/** Betradar match statuses: cancelled (70) and abandoned / walkover / retired… (90–99): void. */
export const cancelledStatus = (ms) => ms === 70 || (ms >= 90 && ms < 100);
/** Over: ended, after extra time, after penalties… (100 and up). */
export const endedStatus = (ms) => Number.isFinite(ms) && ms >= 100;
