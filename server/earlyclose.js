// Games closed before their end (BETBY's breaks between periods — codes 301–303 — were once read as "ended"): a
// basketball game with fewer than 4 quarters, an ice hockey game with fewer than 3 periods, a volleyball match where
// nobody reached 3 sets (2 in a best of three is not assumed), an American football game with fewer than 4 quarters.
// Those with bets settled on them are listed for the operator, who reopens the tickets in Operação → Apostas (the
// payout is reverted) and settles them with the real final score. Read only: nothing is changed here.

const NEED = { basquetebol: 4, hoquei: 3, futamericano: 4 };

const periodsOf = (json) => { try { const p = JSON.parse(json || 'null'); return Array.isArray(p) ? p.filter((x) => Array.isArray(x) && x.length === 2) : []; } catch { return []; } };

/** Why a finished game looks closed too early, or null. */
export function earlyReason(ev) {
  if (ev.status !== 'finished') return null;
  const periods = periodsOf(ev.period_scores);
  if (NEED[ev.sport]) {
    if (!periods.length) return null; // no breakdown: cannot tell
    return periods.length < NEED[ev.sport] ? `só ${periods.length} de ${NEED[ev.sport]} períodos jogados` : null;
  }
  if (ev.sport === 'voleibol') {
    const h = Number(ev.home_score); const a = Number(ev.away_score);
    if (!Number.isInteger(h) || !Number.isInteger(a)) return null;
    return Math.max(h, a) < 2 ? `sets ${h}-${a}: ninguém ganhou o encontro` : null;
  }
  return null;
}

/** The BETBY games finished in the last `days` that look closed early and have settled bets. */
export function earlyClosed(db, { days = 30, now = Date.now() } = {}) {
  const since = new Date(now - days * 86_400_000).toISOString();
  const rows = db.prepare(`SELECT e.id, e.sport, e.competition, e.home, e.away, e.start_time, e.status, e.home_score, e.away_score, e.period_scores,
      (SELECT COUNT(DISTINCT l.bet_id) FROM bet_legs l WHERE l.event_id = e.id AND l.status <> 'open') AS bets,
      (SELECT COALESCE(SUM(b.payout_cents), 0) FROM bets b WHERE b.id IN (SELECT l.bet_id FROM bet_legs l WHERE l.event_id = e.id AND l.status <> 'open')) AS paid
    FROM events e WHERE e.source = 'betby' AND e.status = 'finished' AND e.sport IN ('basquetebol', 'hoquei', 'voleibol', 'futamericano')
      AND e.start_time >= ? ORDER BY e.start_time DESC LIMIT 500`).all(since);
  return rows.map((e) => ({ ...e, why: earlyReason(e) })).filter((e) => e.why && e.bets > 0)
    .map((e) => ({ id: e.id, jogo: `${e.home} - ${e.away}`, competicao: e.competition, desporto: e.sport, inicio: e.start_time,
      placar_guardado: `${e.home_score ?? '?'}-${e.away_score ?? '?'}`, motivo: e.why, apostas_liquidadas: e.bets, pago_eur: Math.round(e.paid) / 100 }));
}
