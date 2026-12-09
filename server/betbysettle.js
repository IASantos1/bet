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

  if (!final) return null;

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
  return null;
}

/** Betradar match statuses: cancelled (70) and abandoned / walkover / retired… (90–99): void. */
export const cancelledStatus = (ms) => ms === 70 || (ms >= 90 && ms < 100);
/** Over: ended, after extra time, after penalties… (100 and up). */
export const endedStatus = (ms) => Number.isFinite(ms) && ms >= 100;
