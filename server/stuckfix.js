// Games stuck "live": a provider stopped sending a game (it left the feed without the "ended" signal), so our copy
// stays in play for ever — hidden from the site, but counted as live, kept in the lists and in Jarvis's alerts.
// Also the games left from a provider that is no longer the main one (WinHouse's after the switch to BETBY): nothing
// imports them any more, so nothing would ever close them.
// Fixing them:
//   • no open bets → closed as finished (nothing is paid or charged; it only leaves the live lists);
//   • open bets → never closed with an invented score: they stay in Operação → Liquidação for a person to settle
//     with the real result (or are voided by the settlement engine 72 h after the start, as always).
// Runs by itself every 10 minutes, and on request (Jarvis, or the button in Operação → Liquidação).
import { tx } from './db.js';

const H = 3_600_000;
const MIN = 60_000;
// How long after its start a game is surely over, by sport (cricket, darts… and anything else: 12 h).
export const SURE_OVER_HOURS = { futebol: 4, futsal: 3, andebol: 3, basquetebol: 4, hoquei: 4, voleibol: 5, tenis: 8 };
export const STUCK_HOURS = 3; // a game the provider dropped or flagged (ended / incomplete / retired) after this
const DEFAULT_SURE = 12;

const openBets = `(SELECT COUNT(DISTINCT l.bet_id) FROM bet_legs l WHERE l.event_id = e.id AND l.status = 'open')`;

/**
 * Stuck: still "live" and either (a) the provider stopped sending it or flagged it (ended without a clean result,
 * incomplete, retirement…) at least 3 h after its start, or (b) it started longer ago than its sport can last —
 * unless the provider is still updating it (a real game running late) and it is under 12 h.
 */
export function isStuck(r, now) {
  const age = now - Date.parse(r.start_time);
  if (!(age >= STUCK_HOURS * H)) return false;
  const fresh = r.updated_at && now - Date.parse(r.updated_at) < 15 * MIN && !r.wh_missing_since;
  if (age >= DEFAULT_SURE * H) return true;
  if (fresh) return false;
  if (r.wh_missing_since || r.review_reason) return true;
  return age >= (SURE_OVER_HOURS[r.sport] ?? DEFAULT_SURE) * H;
}

/** What is stuck now: how many, with and without open bets, and a few examples. */
export function stuckReport(db, { now = Date.now(), sources = null } = {}) {
  const src = sources?.length ? `AND e.source IN (${sources.map(() => '?').join(',')})` : '';
  const rows = db.prepare(`SELECT e.id, e.home, e.away, e.competition, e.sport, e.source, e.start_time, e.updated_at, e.wh_missing_since, e.review_reason,
      e.home_score, e.away_score, ${openBets} AS bets
    FROM events e WHERE e.status = 'live' AND e.start_time < ? ${src} ORDER BY e.start_time`).all(new Date(now - STUCK_HOURS * H).toISOString(), ...(sources || []))
    .filter((r) => isStuck(r, now));
  const withBets = rows.filter((r) => r.bets > 0);
  const sample = (list) => list.slice(0, 5).map((r) => ({ id: r.id, jogo: `${r.home} - ${r.away}`, competicao: r.competition, inicio: r.start_time, apostas: r.bets }));
  return {
    total: rows.length,
    semApostas: rows.length - withBets.length,
    comApostas: withBets.length,
    exemplosSemApostas: sample(rows.filter((r) => !r.bets)),
    exemplosComApostas: sample(withBets),
    ids: rows.filter((r) => !r.bets).map((r) => r.id),
  };
}

/** Closes the stuck games without open bets (as finished). Returns { fechados, comApostas }. */
export function fixStuck(db, { now = Date.now(), sources = null, log = () => {} } = {}) {
  const r = stuckReport(db, { now, sources });
  if (!r.ids.length) return { fechados: 0, comApostas: r.comApostas, exemplosComApostas: r.exemplosComApostas };
  const stamp = new Date(now).toISOString();
  // Checked again inside the update: a bet placed meanwhile keeps its game open.
  // Closed on the last score seen, the review note cleared (nothing to decide: nobody bet on it).
  const close = db.prepare(`UPDATE events SET status = 'finished', clock = 'Final', review_reason = NULL, updated_at = ?
    WHERE id = ? AND status = 'live' AND NOT EXISTS (SELECT 1 FROM bet_legs l WHERE l.event_id = events.id AND l.status = 'open')`);
  const closePrices = db.prepare('UPDATE selections SET active = 0 WHERE event_id = ?');
  const n = tx(db, () => { let k = 0; for (const id of r.ids) if (close.run(stamp, id).changes) { closePrices.run(id); k += 1; } return k; });
  if (n) log(`${n} jogo(s) presos “ao vivo” sem apostas fechados`);
  return { fechados: n, comApostas: r.comApostas, exemplosComApostas: r.exemplosComApostas };
}
