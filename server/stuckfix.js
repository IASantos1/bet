// Games stuck "live": a provider stopped sending a game (it left the feed without the "ended" signal), so our copy
// stays in play for ever — hidden from the site, but counted as live, kept in the lists and in Jarvis's alerts.
// Only games the provider no longer sends (or that started over 12 h ago): one still in the feed is a real long game.
// Fixing them:
//   • no open bets → closed as finished (nothing is paid or charged; it only leaves the live lists);
//   • open bets → never closed with an invented score: they stay in Operação → Liquidação for a person to settle
//     with the real result (or are voided by the settlement engine 72 h after the start, as always).
// Runs by itself every 10 minutes for BETBY's games, and on request (Jarvis or the panel) for every source.
import { tx } from './db.js';

const H = 3_600_000;
export const STUCK_HOURS = 5;

const openBets = `(SELECT COUNT(DISTINCT l.bet_id) FROM bet_legs l WHERE l.event_id = e.id AND l.status = 'open')`;

/** What is stuck now: how many, with and without open bets, and a few examples. */
export function stuckReport(db, { now = Date.now(), sources = null, hours = STUCK_HOURS } = {}) {
  const src = sources?.length ? `AND e.source IN (${sources.map(() => '?').join(',')})` : '';
  const rows = db.prepare(`SELECT e.id, e.home, e.away, e.competition, e.sport, e.source, e.start_time, e.home_score, e.away_score, ${openBets} AS bets
    FROM events e WHERE e.status = 'live' AND e.start_time < ?
      AND (e.wh_missing_since IS NOT NULL OR e.start_time < ?) ${src} ORDER BY e.start_time`).all(new Date(now - hours * H).toISOString(), new Date(now - 12 * H).toISOString(), ...(sources || []));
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
export function fixStuck(db, { now = Date.now(), sources = null, hours = STUCK_HOURS, log = () => {} } = {}) {
  const r = stuckReport(db, { now, sources, hours });
  if (!r.ids.length) return { fechados: 0, comApostas: r.comApostas, exemplosComApostas: r.exemplosComApostas };
  const stamp = new Date(now).toISOString();
  // Checked again inside the update: a bet placed meanwhile keeps its game open.
  const close = db.prepare(`UPDATE events SET status = 'finished', clock = 'Final', updated_at = ?
    WHERE id = ? AND status = 'live' AND NOT EXISTS (SELECT 1 FROM bet_legs l WHERE l.event_id = events.id AND l.status = 'open')`);
  const closePrices = db.prepare('UPDATE selections SET active = 0 WHERE event_id = ?');
  const n = tx(db, () => { let k = 0; for (const id of r.ids) if (close.run(stamp, id).changes) { closePrices.run(id); k += 1; } return k; });
  if (n) log(`${n} jogo(s) presos “ao vivo” sem apostas fechados`);
  return { fechados: n, comApostas: r.comApostas, exemplosComApostas: r.exemplosComApostas };
}
