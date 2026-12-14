// Settlement engine: keeps every bet moving to a final state without manual work, and tells the
// operator what needs a decision.
//
// Runs every minute (index.js):
//   1. Safety net — any finished or cancelled event that still has open bet legs is settled
//      (e.g. the process stopped half-way, or a result was set outside the normal paths).
//   2. Postponed matches — a match the provider reported postponed and that has not been
//      rescheduled within POSTPONED_VOID_HOURS (default 48 h) is voided: stakes are refunded.
//   3. Provider markets ('x') on a finished match — read automatically when they are a period's
//      winner or total (betting.js); the ones that cannot be read are voided SPECIAL_VOID_HOURS
//      (default 2 h) after the match ended, so no ticket waits on them.
//   4. No result — a leg still open NO_RESULT_VOID_HOURS (default 72 h) after its game's start
//      (the feed never gave a final score, or an operator market was never decided) is voided,
//      so no ticket stays open forever. Until then it waits in the queue with the time left.
//
// Needing attention (admin → Liquidação): live for too long, overdue without a result, postponed
// (with the time left before the automatic void). The operator settles them with a final score or
// voids them; every action lands in the settlements log with who did it.
//
// Results themselves come from the data feed (feed.js) or from the admin panel.

import { nowIso, tx } from './db.js';
import { settleEvent, settleBet, settleLiveGoals, settleLiveHalves, settleLiveStats, settleEarlyPayout } from './betting.js';
import { splitSpecial } from './markets.js';

const H = 3_600_000;

export function createSettlementEngine(db, {
  postponedVoidHours = 48, stuckLiveHours = 4, overdueHours = 3, noResultVoidHours = 72, specialVoidHours = 2, inPlayVarSeconds = 60, log = () => {},
} = {}) {
  const state = { lastRun: null, lastResult: null, lastError: null };
  // BETBY games already over with market legs still open: read once more (per run of the server) with
  // the current rules, so legs the rules now decide are paid without waiting for the operator.
  const betbyReread = new Set();

  function runOnce() {
    const now = Date.now();
    let settled = 0;
    let voided = 0;

    const pending = db.prepare(
      `SELECT DISTINCT e.id FROM events e JOIN bet_legs l ON l.event_id = e.id AND l.status = 'open'
        WHERE e.status = 'cancelled' OR (e.status = 'finished' AND l.market <> 'x')` // 'x' legs wait for the operator
    ).all();
    for (const { id } of pending) {
      settled += tx(db, () => settleEvent(db, id, { source: 'engine', note: 'Liquidação de segurança (apostas em aberto)' })) > 0 ? 1 : 0;
    }

    const bbOpen = db.prepare(
      `SELECT DISTINCT e.id FROM events e JOIN bet_legs l ON l.event_id = e.id AND l.status = 'open' AND l.market = 'x'
        WHERE e.source = 'betby' AND e.status = 'finished' AND e.updated_at >= ?`
    ).all(new Date(now - 14 * 24 * H).toISOString());
    for (const { id } of bbOpen) {
      if (betbyReread.has(id)) continue;
      betbyReread.add(id);
      settled += tx(db, () => settleEvent(db, id, { source: 'engine', note: 'Mercados BETBY lidos de novo' })) > 0 ? 1 : 0;
    }

    // In-play: goal-total legs already decided for good (an "over" passed, an "under" passed, both
    // teams scored) and the half (period) markets are settled while the match is live, once the score
    // has held for the VAR delay. First-half markets settle at half-time; second-half "overs" lock
    // as the goals since the break pass the line.
    const varMs = inPlayVarSeconds * 1000;
    const liveGoals = db.prepare(
      `SELECT DISTINCT e.id FROM events e JOIN bet_legs l ON l.event_id = e.id AND l.status = 'open'
        WHERE e.status = 'live' AND e.score_at IS NOT NULL AND e.score_at <= ?
          AND l.market IN ('ou', 'tou', 'btts', 'pw', 'pou', 'phcp', 'poe', 'pbtts')`
    ).all(new Date(now - varMs).toISOString());
    for (const { id } of liveGoals) {
      settled += tx(db, () => settleLiveGoals(db, id, { varDelayMs: varMs }) + settleLiveHalves(db, id, { varDelayMs: varMs })) > 0 ? 1 : 0;
    }

    // Early payout: pre-match 1X2 picks whose team now leads by the promised goals (promotions.js).
    settled += tx(db, () => settleEarlyPayout(db, { varDelayMs: varMs, now }));

    // In-play statistics (corners, yellow cards, shots): over passed → won, under passed → lost.
    const liveStats = db.prepare(
      `SELECT DISTINCT e.id FROM events e JOIN bet_legs l ON l.event_id = e.id AND l.status = 'open'
        WHERE e.status = 'live' AND l.market = 'x' AND e.match_stats IS NOT NULL`
    ).all();
    for (const { id } of liveStats) {
      settled += tx(db, () => settleLiveStats(db, id)) > 0 ? 1 : 0;
    }

    // Provider markets still open on a match that ended a while ago: read once more, else voided.
    const specials = db.prepare(
      `SELECT DISTINCT e.id FROM events e JOIN bet_legs l ON l.event_id = e.id AND l.status = 'open'
        WHERE e.status = 'finished' AND l.market = 'x' AND e.updated_at <= ? AND e.source <> 'betby' AND e.away <> ''`
    ).all(new Date(now - specialVoidHours * H).toISOString());
    // (A BETBY game's own markets the result does not decide wait for the operator until the 72 h rule
    // below, as in the BET62APOSTASESPORTIVAS engine.)
    for (const { id } of specials) {
      tx(db, () => {
        settleEvent(db, id, { source: 'engine', note: 'Mercados especiais lidos automaticamente' });
        const legs = db.prepare("SELECT id, bet_id FROM bet_legs WHERE event_id = ? AND market = 'x' AND status = 'open'").all(id);
        if (!legs.length) return;
        for (const l of legs) db.prepare("UPDATE bet_legs SET status = 'void' WHERE id = ?").run(l.id);
        const betIds = [...new Set(legs.map((l) => l.bet_id))];
        let paid = 0;
        for (const b of betIds) paid += settleBet(db, b);
        const ev = db.prepare('SELECT home_score, away_score FROM events WHERE id = ?').get(id);
        db.prepare(`INSERT INTO settlements (event_id, action, home_score, away_score, bets_settled, payout_cents, source, user_id, note, created_at)
          VALUES (?, 'void', ?, ?, ?, ?, 'engine', NULL, ?, ?)`).run(id, ev.home_score, ev.away_score, betIds.length, paid,
          `Mercados especiais sem resultado do fornecedor ${specialVoidHours} h depois do fim — anulados (odd 1.00)`, nowIso());
        voided += 1;
      });
    }

    const stale = db.prepare(
      `SELECT id FROM events WHERE status IN ('scheduled', 'live') AND postponed_at IS NOT NULL AND postponed_at <= ?`
    ).all(new Date(now - postponedVoidHours * H).toISOString());
    for (const { id } of stale) {
      tx(db, () => {
        db.prepare("UPDATE events SET status = 'cancelled', updated_at = ? WHERE id = ?").run(nowIso(), id);
        settleEvent(db, id, { source: 'engine', note: `Adiado há mais de ${postponedVoidHours} h sem nova data — apostas anuladas` });
      });
      voided += 1;
    }

    // (A competition's winner — no away side: Formula 1, the World Cup… — is decided by the operator
    // when the competition ends, months after its date: never voided here.)
    // No result in time: the game is called off for betting (scheduled / live), or its operator
    // markets are voided (finished). Settled legs stay as they are.
    const expired = db.prepare(
      `SELECT DISTINCT e.id, e.status FROM events e JOIN bet_legs l ON l.event_id = e.id AND l.status = 'open'
        WHERE e.start_time <= ? AND e.status IN ('scheduled', 'live', 'finished') AND e.away <> ''`
    ).all(new Date(now - noResultVoidHours * H).toISOString());
    for (const { id, status } of expired) {
      tx(db, () => {
        const note = `Sem resultado ${noResultVoidHours} h após o início — apostas em aberto anuladas`;
        if (status !== 'finished') {
          db.prepare("UPDATE events SET status = 'cancelled', updated_at = ? WHERE id = ?").run(nowIso(), id);
          settleEvent(db, id, { source: 'engine', note });
          return;
        }
        const legs = db.prepare("SELECT id, bet_id FROM bet_legs WHERE event_id = ? AND status = 'open'").all(id);
        for (const l of legs) db.prepare("UPDATE bet_legs SET status = 'void' WHERE id = ?").run(l.id);
        const betIds = [...new Set(legs.map((l) => l.bet_id))];
        let paid = 0;
        for (const b of betIds) paid += settleBet(db, b);
        const ev = db.prepare('SELECT home_score, away_score FROM events WHERE id = ?').get(id);
        db.prepare(`INSERT INTO settlements (event_id, action, home_score, away_score, bets_settled, payout_cents, source, user_id, note, created_at)
          VALUES (?, 'void', ?, ?, ?, ?, 'engine', NULL, ?, ?)`).run(id, ev.home_score, ev.away_score, betIds.length, paid, `${note} (outros mercados)`, nowIso());
      });
      voided += 1;
    }

    state.lastRun = nowIso();
    state.lastResult = { settled, voided };
    if (settled || voided) log(`liquidação: ${settled} eventos liquidados, ${voided} anulados`);
    return state.lastResult;
  }

  /** Events that need an operator decision, with what is at stake on each. */
  function queue() {
    const now = Date.now();
    const rows = db.prepare(
      `SELECT e.*, COUNT(DISTINCT l.bet_id) AS open_bets, COALESCE(SUM(b.stake_cents), 0) AS open_stake,
              COALESCE(SUM(b.potential_cents), 0) AS open_potential
         FROM events e
         LEFT JOIN bet_legs l ON l.event_id = e.id AND l.status = 'open'
         LEFT JOIN bets b ON b.id = l.bet_id
        WHERE (e.status IN ('scheduled', 'live') AND e.review_reason IS NOT NULL)
           OR (e.status = 'live' AND e.start_time <= ?)
           OR (e.status = 'scheduled' AND e.postponed_at IS NOT NULL)
           OR (e.status = 'scheduled' AND e.start_time <= ? AND EXISTS (
             SELECT 1 FROM bet_legs overdue_leg
              WHERE overdue_leg.event_id = e.id AND overdue_leg.status = 'open'
           ))
           OR (e.status = 'finished' AND EXISTS (SELECT 1 FROM bet_legs x WHERE x.event_id = e.id AND x.market = 'x' AND x.status = 'open'))
        GROUP BY e.id
        ORDER BY e.start_time`
    ).all(new Date(now - stuckLiveHours * H).toISOString(), new Date(now - overdueHours * H).toISOString());
    const specials = db.prepare(
      `SELECT l.code, COUNT(DISTINCT l.bet_id) AS bets, SUM(b.stake_cents) AS stake FROM bet_legs l JOIN bets b ON b.id = l.bet_id
        WHERE l.event_id = ? AND l.market = 'x' AND l.status = 'open' GROUP BY l.code ORDER BY l.code`
    );
    return rows.map((e) => {
      let reason;
      const pending = e.status === 'finished' ? specials.all(e.id).map((x) => {
        const sp = splitSpecial(x.code);
        return { code: x.code, group: sp?.group || '', label: sp?.label || x.code, bets: x.bets, stake: x.stake / 100 };
      }) : [];
      if (e.status === 'finished') reason = `Terminado ${e.home_score ?? '?'}-${e.away_score ?? '?'} — ${pending.length} seleção(ões) de outros mercados por decidir`;
      else if (e.review_reason) reason = e.review_reason;
      else if (e.postponed_at) {
        const left = Math.max(0, new Date(e.postponed_at).getTime() + postponedVoidHours * H - now);
        reason = `Adiado — anulação automática em ${Math.ceil(left / H)} h se não tiver nova data`;
      } else if (e.status === 'live') reason = `Ao vivo há mais de ${stuckLiveHours} h sem resultado`;
      else reason = `Devia ter começado há mais de ${overdueHours} h e não tem resultado`;
      if (e.open_bets && !e.postponed_at) {
        const left = new Date(e.start_time).getTime() + noResultVoidHours * H - now;
        if (left > 0) reason += ` · anulação automática em ${Math.ceil(left / H)} h se não for decidido`;
      }
      return {
        id: e.id, home: e.home, away: e.away, competition: e.competition, startTime: e.start_time, status: e.status,
        source: e.source, homeScore: e.home_score, awayScore: e.away_score, reason,
        openBets: e.open_bets, openStake: e.open_stake / 100, openPotential: e.open_potential / 100, specials: pending,
      };
    });
  }

  function summary() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const since = today.toISOString();
    const open = db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(stake_cents), 0) AS s, COALESCE(SUM(potential_cents), 0) AS p FROM bets WHERE status = 'open'").get();
    const settledToday = db.prepare(
      "SELECT COUNT(*) AS n, COALESCE(SUM(stake_cents), 0) AS s, COALESCE(SUM(payout_cents), 0) AS p FROM bets WHERE status <> 'open' AND settled_at >= ?"
    ).get(since);
    return {
      openBets: open.n, openStake: open.s / 100, maxLiability: open.p / 100,
      settledToday: settledToday.n, stakesSettledToday: settledToday.s / 100, paidToday: settledToday.p / 100,
      marginToday: (settledToday.s - settledToday.p) / 100,
      lastRun: state.lastRun, lastResult: state.lastResult, postponedVoidHours, noResultVoidHours,
    };
  }

  function history(limit = 50) {
    return db.prepare(
      `SELECT s.*, e.home, e.away, e.competition, u.name AS user_name FROM settlements s
         JOIN events e ON e.id = s.event_id LEFT JOIN users u ON u.id = s.user_id
        ORDER BY s.id DESC LIMIT ?`
    ).all(limit).map((s) => ({
      id: s.id, eventId: s.event_id, match: `${s.home} vs ${s.away}`, competition: s.competition, action: s.action,
      score: s.action === 'result' ? `${s.home_score} - ${s.away_score}` : null, betsSettled: s.bets_settled,
      payout: s.payout_cents / 100, source: s.source, user: s.user_name, note: s.note, createdAt: s.created_at,
    }));
  }

  function start(everyMs = 60_000) {
    const tick = () => {
      try { runOnce(); } catch (err) {
        state.lastError = err.message;
        log(`liquidação: ${err.message}`);
      }
    };
    tick();
    const timer = setInterval(tick, everyMs);
    return () => clearInterval(timer);
  }

  return { runOnce, queue, summary, history, start };
}
