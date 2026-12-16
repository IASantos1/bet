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
function ticksOfRaw(raw) {
  if (Array.isArray(raw)) return raw;
  try { const v = JSON.parse(raw || 'null'); return Array.isArray(v) ? v : null; } catch { return null; }
}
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
    ticks: ticksOfRaw(ev.bb_ticks),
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
// The penalty shootout ("Desempate por penáltis - vencedor / total / <team> total / ímpar/par"), from the
// shootout's own score. A kick-by-kick market ("penálti convertido", penaltynr) waits for the operator.
function shootoutDecide(leg, r, name) {
  const o = String(leg.outcomeId);
  const sp = specs(leg.variant);
  if (Object.keys(sp).some((k) => k !== 'total')) return null;
  const p = r.stats?.pens;
  if (!Array.isArray(p) || !Number.isInteger(p[0]) || !Number.isInteger(p[1])) return null;
  const final = r.status === 'finished' && r.stats?.final;
  const one = namedIn(name, r.home); const two = namedIn(name, r.away);
  if (one && two) return null;
  const v = one ? p[0] : two ? p[1] : p[0] + p[1];
  if ((o === '12' || o === '13') && sp.total !== undefined) {
    const line = Number(sp.total);
    if (!Number.isFinite(line)) return null;
    if (v > line) return o === '12' ? 'won' : 'lost';
    return final ? lineResult(line, (l) => (o === '12' ? v - l : l - v)) : null;
  }
  if (!final) return null;
  if ((o === '70' || o === '72') && /impar|\bpar\b|odd|even/.test(name)) return (o === '70') === (v % 2 === 1) ? 'won' : 'lost';
  if (!one && !two && p[0] !== p[1]) {
    if (o === '4' || o === '1') return p[0] > p[1] ? 'won' : 'lost';
    if (o === '5' || o === '3') return p[1] > p[0] ? 'won' : 'lost';
  }
  return null;
}
// ---------- Football: extra time's own markets ("Prolongamento - total", "Prolongamento 1.ª parte - 1x2"…) ----------
// The same rules as the 90 minutes', on extra time alone: its goals are the score after it minus the regular one, its
// halves are the periods 41 / 42, its corners and cards the counts since the last tick of regular time (timeline).
// An "over" passed wins at once, as in regular time; the rest once extra time (or its half) is over.
const ET_ONLY = /prolongamento|extra.?time|tempo extra/;
const ET_INCL = /inclu|incl\.|including|com prolongamento|\+ ?prolongamento/;
const ET_OVER_MS = new Set([34, 50, 110, 120]);
export const isExtraTimeMarket = (group) => { const n = plainName(group); return ET_ONLY.test(n) && !ET_INCL.test(n) && !/desempate|penalt|shootout/.test(n); };
function extraTimeDecide(leg, r) {
  if (r.sport !== 'futebol' && r.sport !== 'futsal') return undefined;
  const group = String(leg.group || '');
  if (!isExtraTimeMarket(group)) return undefined;
  const name = plainName(group);
  const o = String(leg.outcomeId);
  const sp = specs(leg.variant);
  if (Object.keys(sp).some((k) => !['total', 'hcp'].includes(k))) return null;
  const ms = Number(r.matchStatus);
  const reg = r.regular; const fin = r.final;
  if (!reg || !fin || !r.overtime) return null; // extra time not (yet) known
  const over = r.status === 'finished' || ET_OVER_MS.has(ms);
  const et = Array.isArray(r.stats?.et) ? r.stats.et : [];
  const part = partOfName(group);
  let sc; let done;
  if (part?.kind === 'half') {
    const x = et[part.n - 1];
    if (!okPair(x)) return null;
    sc = { home: x[0], away: x[1] };
    done = over || (part.n === 1 && (ms === 33 || ms === 42 || et.length >= 2));
  } else if (part) return null;
  else { sc = { home: fin.home - reg.home, away: fin.away - reg.away }; done = over; }
  if (sc.home < 0 || sc.away < 0) return null;
  const one = namedIn(name, r.home) || /\b(casa|home)\b/.test(name);
  const two = namedIn(name, r.away) || /\b(fora|away|visitante)\b/.test(name);
  if (one && two) return null;
  const pickV = (p) => (one ? p.home : two ? p.away : p.home + p.away);
  // Corners and cards of extra time (whole of it): from the timeline.
  const corners = /\bcantos?\b|corner/.test(name);
  const cards = !corners && /cartao|cartoes|booking|\bcards?\b/.test(name);
  if (corners || cards) {
    if (part || (o !== '12' && o !== '13') || sp.total === undefined) return null;
    const ticks = Array.isArray(r.ticks) ? r.ticks : [];
    const regEnd = [...ticks].reverse().find((t) => Number(t.p) < 3);
    const key = corners ? 'c' : 'y';
    const now = corners ? r.stats?.corners : r.stats?.yellow;
    if (!regEnd || !Array.isArray(regEnd[key]) || !Array.isArray(now)) return null;
    const yellowOnly = cards && /amarel|yellow/.test(name);
    const redNow = Array.isArray(r.red) ? r.red : [0, 0]; const redReg = Array.isArray(regEnd.r) ? regEnd.r : [0, 0];
    const v = pickV({ home: now[0] - regEnd[key][0], away: now[1] - regEnd[key][1] });
    const reds = pickV({ home: redNow[0] - redReg[0], away: redNow[1] - redReg[1] });
    if (v < 0) return null;
    const line = Number(sp.total);
    const count = cards && !yellowOnly ? v + reds : v; // a red counts at least once more; exact only with no red
    if (count > line) return o === '12' ? 'won' : 'lost';
    if (!done || (cards && !yellowOnly && reds > 0)) return null;
    return lineResult(line, (l) => (o === '12' ? count - l : l - count));
  }
  if (/\b1\s*\.?\s*[ºo°]?\s*golo|first goal|primeiro golo/.test(name)) {
    // Who scores extra time's first goal: none once it ended goalless; with goals, from the timeline.
    const label = plainName(leg.label);
    const none = /nenhum|none|sem golo|no goal/.test(label);
    const total = sc.home + sc.away;
    if (total === 0) return done ? (none ? 'won' : 'lost') : null;
    const ticks = (Array.isArray(r.ticks) ? r.ticks : []).filter((t) => Number(t.p) === 3 && Array.isArray(t.s));
    const first = ticks.find((t) => t.s[0] + t.s[1] > reg.home + reg.away);
    const firstSide = first ? (first.s[0] > reg.home ? 'home' : 'away') : total === 1 ? (sc.home ? 'home' : 'away') : null;
    if (!firstSide) return null;
    if (none) return 'lost';
    const isHome = namedIn(label, r.home) || /\b(casa|home|1)\b/.test(label);
    const isAway = namedIn(label, r.away) || /\b(fora|away|2)\b/.test(label);
    if (isHome === isAway) return null;
    return (isHome ? firstSide === 'home' : firstSide === 'away') ? 'won' : 'lost';
  }
  if ((o === '12' || o === '13') && sp.total !== undefined) {
    const line = Number(sp.total);
    if (!Number.isFinite(line) || line < 0) return null;
    const v = pickV(sc);
    const top = quarter(line) ? line + 0.25 : line;
    if (v > top) return o === '12' ? 'won' : 'lost'; // an "over" passed: decided at once
    return done ? lineResult(line, (l) => (o === '12' ? v - l : l - v)) : null;
  }
  if ((o === '74' || o === '76') && /(ambas|both)/.test(name)) {
    if (sc.home > 0 && sc.away > 0) return o === '74' ? 'won' : 'lost';
    return done ? (o === '74' ? 'lost' : 'won') : null;
  }
  if (!done || one || two) return null;
  if ((o === '1714' || o === '1715') && sp.hcp !== undefined && !String(sp.hcp).includes(':')) {
    const h = Number(sp.hcp); if (!Number.isFinite(h)) return null;
    const margin = sc.home - sc.away;
    return o === '1714' ? lineResult(h, (l) => margin + l) : lineResult(-h, (l) => -margin + l);
  }
  if (['1711', '1712', '1713'].includes(o) && /^-?\d+:-?\d+$/.test(String(sp.hcp || ''))) {
    const [a, b] = String(sp.hcp).split(':').map(Number);
    return winner3({ home: sc.home + a, away: sc.away + b }, { 1711: '1', 1712: '2', 1713: '3' }[o]);
  }
  if (sp.total !== undefined || sp.hcp !== undefined) return null;
  if (['1', '2', '3'].includes(o)) return winner3(sc, o);
  if (['9', '10', '11'].includes(o)) {
    const res = sc.home > sc.away ? '1' : sc.home < sc.away ? '3' : '2';
    return { 9: ['1', '2'], 10: ['1', '3'], 11: ['2', '3'] }[o].includes(res) ? 'won' : 'lost';
  }
  if ((o === '70' || o === '72') && /([ií]mpar|impar|\bpar\b|odd|even)/.test(name)) return (o === '70') === ((sc.home + sc.away) % 2 === 1) ? 'won' : 'lost';
  return null;
}

// "Qualificar-se" / to qualify: decided only when the tie was settled on the pitch today — after extra time (its
// winner, or the shootout's). After 90 minutes alone it may be a two-legged tie: the operator.
function qualifyDecide(leg, r) {
  if (r.sport !== 'futebol' && r.sport !== 'futsal') return undefined;
  const name = plainName(leg.group);
  if (String(leg.marketId) !== '2' && !/qualific|para passar|to qualify|to advance|apura/.test(name)) return undefined;
  if (r.status !== 'finished' || !r.overtime || !r.final) return null;
  const p = r.stats?.pens;
  let homeThrough;
  if (Array.isArray(p) && Number.isInteger(p[0]) && Number.isInteger(p[1]) && p[0] !== p[1]) homeThrough = p[0] > p[1];
  else if (r.final.home !== r.final.away) homeThrough = r.final.home > r.final.away;
  else return null;
  const o = String(leg.outcomeId);
  const label = plainName(leg.label);
  const isHome = o === '4' || o === '1' || namedIn(label, r.home);
  const isAway = o === '5' || o === '3' || namedIn(label, r.away);
  if (isHome === isAway) return null;
  return (isHome ? homeThrough : !homeThrough) ? 'won' : 'lost';
}

function statDecide(leg, r) {
  if (r.sport !== 'futebol' && r.sport !== 'futsal') return undefined;
  const group = String(leg.group || '');
  const name = plainName(group);
  if (/desempate|shootout|penaltis|penalties/.test(name)) return shootoutDecide(leg, r, name);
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

// ---------- Football by the game's timeline (events.bb_ticks, recorded in play) ----------
// Each tick: { t: clock seconds, u?: last seen so, p: 1 | 1.5 (half time) | 2 | 3 (extra time), s / c / y / r:
// [home, away] goals / corners / yellows / reds }. Read for: markets by minute ("from=1|to=15",
// "from=60|to=69.59"), the Nth goal / corner / card, races to N, and corners / cards 1x2, handicap
// and halves. A count is only used where the timeline saw it happen (a gap in our reads across the
// moment that matters, or a game first seen already under way, leaves the market to the operator).
const H1_END = 45 * 60 - 1; const H2_END = 90 * 60 - 1;
const effOf = (k, t) => (k.p <= 1.5 ? Math.min(t, H1_END) : k.p === 2 ? Math.min(Math.max(t, 45 * 60), H2_END) : null);
const keyOfName = (name) => (/\bcantos?\b|corner/.test(name) ? 'c' : /cartao|cartoes|booking|\bcards?\b/.test(name) ? 'k' : /golo|golos|goal|marca|score/.test(name) ? 's' : null);
const valOf = (k, key) => {
  if (key === 'k') { const y = k.y; const rr = k.r || [0, 0]; return Array.isArray(y) ? [y[0] + rr[0], y[1] + rr[1]] : null; }
  const v = k[key]; return Array.isArray(v) && Number.isInteger(v[0]) && Number.isInteger(v[1]) ? v : null;
};
/** The [home, away] count at clock second `sec` of regular time, or null when not known for sure. */
export function countAt(ticks, key, sec) {
  const list = (ticks || []).filter((k) => k.p <= 2 && valOf(k, key));
  if (!list.length) return null;
  let prev = null; let next = null;
  for (const k of list) { if (effOf(k, k.t) <= sec) prev = k; else { next = k; break; } }
  if (!prev) {
    // Before the first read: known only when the first read still had nothing.
    const v = valOf(list[0], key);
    return v[0] === 0 && v[1] === 0 ? [0, 0] : null;
  }
  const v = valOf(prev, key);
  if (!next) {
    // After the last read: only up to where it was last seen so (or the game is over).
    return effOf(prev, prev.u ?? prev.t) >= sec || prev.done ? v : null;
  }
  const nv = valOf(next, key);
  if (nv[0] === v[0] && nv[1] === v[1]) return v;
  // It changed between the two reads: fine when they were close (it happened right at the next one).
  const seen = effOf(prev, prev.u ?? prev.t);
  return seen >= sec || effOf(next, next.t) - seen <= 90 ? v : null;
}
/** The regular-time events of a kind in order: 'home' / 'away' per event, or null where two came in one read. */
function orderOf(ticks, key) {
  const list = (ticks || []).filter((k) => k.p <= 2 && valOf(k, key));
  if (!list.length) return null;
  const first = valOf(list[0], key);
  if (first[0] !== 0 || first[1] !== 0) return null;
  const out = []; let last = first;
  for (const k of list.slice(1)) {
    const v = valOf(k, key);
    const dh = v[0] - last[0]; const da = v[1] - last[1];
    if (dh < 0 || da < 0) return null; // taken back (VAR): the order is not sure
    if (dh + da === 1) out.push(dh ? 'home' : 'away');
    else if (dh + da > 1) for (let i = 0; i < dh + da; i += 1) out.push(null);
    last = v;
  }
  return out;
}
/** A selection naming a side: 'home' | 'away' | 'none' | null. */
function sideOfLabel(label, r) {
  const l = plainName(label).trim();
  if (!l) return null;
  if (/^(nenhum|nenhuma|none|sem golo|no goal|ninguem|neither)/.test(l)) return 'none';
  if (namedIn(l, r.home) || /^(1|casa|home)$/.test(l)) return 'home';
  if (namedIn(l, r.away) || /^(2|fora|away)$/.test(l)) return 'away';
  return null;
}
function windowOf(sp) {
  if (sp.from === undefined || sp.to === undefined) return null;
  const f = Number(sp.from); const to = String(sp.to);
  if (!Number.isFinite(f)) return null;
  if (to.includes('.')) { const [m, ss] = to.split('.').map(Number); return { start: f * 60, end: m * 60 + Math.min(59, ss || 0) }; }
  const tm = Number(to); return Number.isFinite(tm) ? { start: Math.max(0, (f - 1) * 60), end: tm * 60 - 1 } : null;
}
function timelineDecide(leg, r) {
  if (r.sport !== 'futebol' && r.sport !== 'futsal') return undefined;
  const sp = specs(leg.variant);
  const name = plainName(leg.group);
  const o = String(leg.outcomeId);
  const win = windowOf(sp);
  const nthKey = Object.keys(sp).find((k) => /^(goal|corner|booking|card)nr$/.test(k));
  const race = /corrida|race to|primeir[oa] a chegar/.test(name);
  const statWord = /\bcantos?\b|corner|cartao|cartoes|booking|\bcards?\b/.test(name);
  const statShape = statWord && (/(1x2|handicap)/.test(name) || (partOfName(leg.group)?.kind === 'half'));
  if (!win && !nthKey && !race && !statShape) return undefined;
  if (/prolongamento|overtime|extra|penalt|incl/.test(name)) return null;
  const ticks = r.ticks;
  // No timeline: corners / cards shapes fall back to the statistics (statDecide); the rest waits.
  if (!Array.isArray(ticks) || !ticks.length) return !win && !nthKey && !race ? undefined : null;
  const key = keyOfName(name) || (nthKey === 'goalnr' ? 's' : nthKey === 'cornernr' ? 'c' : nthKey ? 'k' : 's');
  const finalReg = r.status === 'finished' && !r.overtime;
  const lastSeen = Math.max(...ticks.filter((k) => k.p <= 2).map((k) => effOf(k, k.u ?? k.t)), -1);
  const doneAt = (sec) => finalReg || lastSeen >= sec || (r.status === 'finished' && r.overtime);
  const at = (sec) => (finalReg && sec >= H2_END ? (countAt(ticks, key, H2_END) || countAt(ticks.map((k, i) => (i === ticks.length - 1 ? { ...k, done: true } : k)), key, sec)) : countAt(ticks, key, sec));
  const one = namedIn(name, r.home); const two = namedIn(name, r.away);
  if (one && two) return null;

  // By minute: the count inside the window.
  if (win) {
    if (Object.keys(sp).some((k) => !['from', 'to', 'total'].includes(k))) return null;
    const before = win.start > 0 ? at(win.start - 1) : [0, 0];
    if (!before) return null;
    const nowSec = Math.min(win.end, lastSeen);
    const upto = at(nowSec);
    if (!upto) return null;
    const inW = [upto[0] - before[0], upto[1] - before[1]];
    const v = one ? inW[0] : two ? inW[1] : inW[0] + inW[1];
    const over = doneAt(win.end);
    if ((o === '12' || o === '13') && sp.total !== undefined) {
      const line = Number(sp.total);
      if (!Number.isFinite(line)) return null;
      if (v > line) return o === '12' ? 'won' : 'lost';
      return over && key !== 'k' ? lineResult(line, (l) => (o === '12' ? v - l : l - v)) : null;
    }
    if (['1', '2', '3'].includes(o) && sp.total === undefined && over && !one && !two) return winner3({ home: inW[0], away: inW[1] }, o);
    return null;
  }

  // The Nth goal / corner / card: who got it (or none).
  if (nthKey && !race) {
    const n = Number(sp[nthKey]);
    const order = orderOf(ticks, key);
    if (!order || !(n >= 1)) return null;
    const side = sideOfLabel(leg.label, r);
    if (!side) return null;
    if (order.length >= n) {
      const who = order[n - 1];
      if (!who) return null;
      return side === who ? 'won' : 'lost';
    }
    if (finalReg) return side === 'none' ? 'won' : 'lost';
    return null;
  }

  // Race to N: who reaches N first (or none).
  if (race) {
    const n = Number(sp.total ?? Object.entries(sp).find(([k]) => /nr$/.test(k))?.[1]);
    const order = orderOf(ticks, key);
    const side = sideOfLabel(leg.label, r);
    if (!order || !(n >= 1) || !side) return null;
    let h = 0; let a = 0;
    for (const who of order) {
      if (!who) return null;
      if (who === 'home') h += 1; else a += 1;
      if (h >= n || a >= n) return side === (h >= n ? 'home' : 'away') ? 'won' : 'lost';
    }
    return finalReg ? (side === 'none' ? 'won' : 'lost') : null;
  }

  // Corners / cards: 1x2, handicap, halves (regular time).
  const part = partOfName(leg.group);
  let sc = null;
  if (part?.kind === 'half') {
    const ht = doneAt(H1_END + 1) ? at(H1_END) : null;
    if (part.n === 1) sc = ht;
    else if (part.n === 2 && finalReg) { const ft = at(H2_END); sc = ht && ft ? [ft[0] - ht[0], ft[1] - ht[1]] : null; }
  } else if (finalReg) sc = at(H2_END);
  if (!sc) {
    // A half's total already passed in play.
    if (part?.kind === 'half' && (o === '12' || o === '13') && sp.total !== undefined && r.status === 'live') {
      const base = part.n === 2 ? at(H1_END) : [0, 0];
      const cur = at(lastSeen);
      if (!base || !cur || (part.n === 1 && lastSeen > H1_END) || (part.n === 2 && lastSeen <= H1_END)) return null;
      const v = one ? cur[0] - base[0] : two ? cur[1] - base[1] : cur[0] + cur[1] - base[0] - base[1];
      return v > Number(sp.total) ? (o === '12' ? 'won' : 'lost') : undefined;
    }
    return undefined;
  }
  const score = { home: sc[0], away: sc[1] };
  if (key === 'k' && Array.isArray(r.red) && r.red[0] + r.red[1] > 0) return null; // a red counts 2: the operator
  if ((o === '12' || o === '13') && sp.total !== undefined) {
    const v = one ? sc[0] : two ? sc[1] : sc[0] + sc[1];
    return lineResult(Number(sp.total), (l) => (o === '12' ? v - l : l - v));
  }
  if ((o === '1714' || o === '1715') && sp.hcp !== undefined && !String(sp.hcp).includes(':')) {
    const hh = Number(sp.hcp); const margin = sc[0] - sc[1];
    return o === '1714' ? lineResult(hh, (l) => margin + l) : lineResult(-hh, (l) => -margin + l);
  }
  if (['1', '2', '3'].includes(o)) return winner3(score, o);
  return null;
}

/** Any sport, any part: decided from the outcome id, the line and the score (null: the operator). */
export function betbyGeneric(leg, r) {
  if (!r || r.status === 'cancelled') return null;
  const etd = extraTimeDecide(leg, r);
  if (etd !== undefined) return etd;
  const q = qualifyDecide(leg, r);
  if (q !== undefined) return q;
  const tl = timelineDecide(leg, r);
  if (tl !== undefined) return tl;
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
/**
 * Over: ended, after extra time, after penalties, after golden set… (100–199). NOT the breaks between periods
 * (301–306: basketball quarters, ice hockey intermissions, volleyball sets, American football…): a game in a break
 * is still in play.
 */
export const endedStatus = (ms) => Number.isFinite(ms) && ms >= 100 && ms < 300;
