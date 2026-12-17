import { betbyDecide, betbyResult } from './betbysettle.js';
import { earlyWinGame, earlyOddsOf } from './earlywin.js';
import { config } from './config.js';
import { nowIso, tx } from './db.js';
import { HttpError } from './security.js';
import { legOutcome, resultCode, PERIOD_MARKETS, specialOutcome, splitSpecial, splitPeriod, TENNIS_AUTO, tennisOutcome, statOutcome, lockedGoalOutcome } from './markets.js';
import { builderConflict, builderMargin, impliedLeg } from './featured.js';
import { builderCorrelation } from './builderprice.js';
import { fundBet, protects, settleFunds, boostPct, boostFor, promoConfig, campaignOpen } from './promotions.js';
import { postTransaction } from './wallet.js';
import { checkBet } from './limits.js';
import { checkRisk, stakeCeiling } from './risk.js';
import { MARKET_KINDS } from './playermarkets.js';

export { resultCode };

/**
 * Payout for `stakeCents` at the product of the given odds (x100), floored and capped. A bet
 * builder (`factor` < 1) pays that product less the margin for its legs' correlation.
 */
export function payoutFor(stakeCents, oddsX100List, factor = 1) {
  const odds = oddsX100List.reduce((acc, o) => acc * (o / 100), 1) * factor;
  const raw = Math.floor(stakeCents * odds + 1e-6);
  return { totalOdds: Math.round(odds * 100) / 100, payoutCents: Math.min(raw, config.limits.maxPayoutCents) };
}

/**
 * Places one bet (multiple) or one bet per selection (single). Runs inside a transaction.
 * `picks` = [{ selectionId, odds }] where odds is the price the user saw; if any price moved the
 * whole slip is refused with 409 and the current prices, so the user can confirm them.
 */
export function placeBets(db, user, { mode, stakeCents, picks, freebetId = null, pick = null }) {
  const { limits } = config;
  if (!['single', 'multiple', 'builder'].includes(mode)) throw new HttpError(400, 'Tipo de aposta inválido.');
  if (!Array.isArray(picks) || picks.length === 0) throw new HttpError(400, 'O boletim está vazio.');
  if (freebetId) {
    // A free bet: its own amount is the stake (whatever the page sent), on one bet only.
    const f = db.prepare("SELECT amount_cents FROM freebets WHERE id = ? AND user_id = ? AND status = 'active'").get(Number(freebetId), user.id);
    if (!f) throw new HttpError(400, 'Esta free bet já não está disponível.');
    if (mode === 'single' && picks.length > 1) throw new HttpError(400, 'Uma free bet vale para uma só aposta.');
    stakeCents = f.amount_cents;
  }
  if (picks.length > limits.maxSelections) throw new HttpError(400, `Máximo de ${limits.maxSelections} seleções.`);
  if (stakeCents < limits.minStakeCents) throw new HttpError(400, `Aposta mínima: €${(limits.minStakeCents / 100).toFixed(2)}.`);
  // The house maximum times the player's risk profile (VIP above it); the exact refusal is checkRisk's.
  if (stakeCents > Math.max(limits.maxStakeCents, stakeCeiling(db, user))) throw new HttpError(400, `Aposta máxima: €${(limits.maxStakeCents / 100).toFixed(2)}.`);
  if (user.excluded_until && user.excluded_until > nowIso()) {
    throw new HttpError(403, 'A sua conta está em autoexclusão. Não é possível apostar.');
  }

  // A pick is a WinHouse selection ({ selectionId }) or a BETBY player market ({ betby: {...} }).
  const bbPicks = picks.filter((p) => p && p.betby);
  const whPicks = picks.filter((p) => p && !p.betby);
  const ids = whPicks.map((p) => Number(p.selectionId));
  if (ids.some((id) => !Number.isInteger(id) || id <= 0)) throw new HttpError(400, 'Seleção inválida.');
  if (new Set(ids).size !== ids.length) throw new HttpError(400, 'Seleção repetida no boletim.');

  const getSel = db.prepare(
    `SELECT s.id, s.market, s.code, s.odds_x100, s.active, s.src, e.id AS event_id, e.sport, e.competition, e.status, e.start_time, e.home, e.away, e.source, e.live_odds_at, e.pl_live_at
       FROM selections s JOIN events e ON e.id = s.event_id WHERE s.id = ?`
  );
  const now = nowIso();
  const legs = [];
  const changes = [];
  // Early Win picks ({ selectionId, early: true }): the 1X2 team, at Early Win's own (lower) price.
  const ep = whPicks.some((p) => p.early) ? promoConfig(db).earlyPayout : null;
  const mainOf = db.prepare("SELECT market, code, odds_x100, active FROM selections WHERE event_id = ? AND market = '1x2'");
  for (const pick of whPicks) {
    const sel = getSel.get(Number(pick.selectionId));
    if (!sel) throw new HttpError(400, 'Esta seleção já não está disponível (a linha ou a odd mudou). Remova-a do boletim e, se quiser, volte a escolhê-la.', { closed: [Number(pick.selectionId)] });
    // Feed matches in play need a recent live price; manual events are the operator's call.
    // Each source vouches for its own in-play prices (PropLine: pl_live_at).
    const liveAt = sel.src === 'pl' ? sel.pl_live_at : sel.live_odds_at;
    const liveFresh = sel.source === 'manual'
      || (liveAt && Date.now() - new Date(liveAt).getTime() <= config.liveOddsMaxAgeSeconds * 1000);
    const open = (sel.status === 'live' && liveFresh) || (sel.status === 'scheduled' && sel.start_time > now);
    if (!open || !sel.active) {
      throw new HttpError(409, `Mercado fechado: ${sel.home} vs ${sel.away}.`, { closed: [sel.id] });
    }
    if (pick.early) {
      if (mode === 'builder') throw new HttpError(400, 'O Early Win não entra no criador de apostas.');
      const prices = ep && campaignOpen(ep, now) && earlyEligible(sel) && sel.start_time > now ? earlyOddsOf(mainOf.all(sel.event_id), ep.goals) : null;
      if (!prices) throw new HttpError(409, `Early Win indisponível: ${sel.home} vs ${sel.away}.`, { closed: [sel.id] });
      sel.odds_x100 = prices[sel.code];
      sel.early_goals = ep.goals;
    }
    if (Math.round(Number(pick.odds) * 100) !== sel.odds_x100) {
      changes.push({ selectionId: sel.id, odds: sel.odds_x100 / 100 });
    }
    legs.push(sel);
  }
  if (changes.length) throw new HttpError(409, 'As odds foram alteradas. Confirme as novas odds.', { changes });

  // BETBY player legs: the route has already confirmed the odd/player against the live BETBY market; here
  // we re-check the game is a football game still open and the market kind is one we can settle.
  const getEv = db.prepare('SELECT id, sport, home, away, status, start_time FROM events WHERE id = ?');
  const bbLegs = [];
  for (const p of bbPicks) {
    const b = p.betby || {};
    if (!MARKET_KINDS[b.kind]) throw new HttpError(400, 'Mercado de jogador inválido.');
    if (!b.player) throw new HttpError(400, 'Jogador em falta.');
    const ev = getEv.get(Number(b.eventId));
    if (!ev || ev.sport !== 'futebol') throw new HttpError(400, 'Mercados de jogador só no futebol.');
    if (ev.status !== 'scheduled' && ev.status !== 'live') throw new HttpError(409, `Mercado fechado: ${ev.home} vs ${ev.away}.`);
    const oddsX100 = Math.round(Number(p.odds) * 100);
    if (!Number.isFinite(oddsX100) || oddsX100 <= 100) throw new HttpError(400, 'Odd inválida.');
    bbLegs.push({ event_id: ev.id, home: ev.home, away: ev.away, betby_event_id: b.betbyEventId || null,
      market_id: String(b.marketId || ''), market_kind: b.kind, market_name: b.marketName || MARKET_KINDS[b.kind].label,
      player: String(b.player).slice(0, 80), side: b.side || null, odds_x100: oddsX100 });
  }
  const bbKey = (l) => `${l.event_id}|${l.market_kind}|${l.player}`;
  if (new Set(bbLegs.map(bbKey)).size !== bbLegs.length) throw new HttpError(400, 'Mercado de jogador repetido no boletim.');

  const total = legs.length + bbLegs.length;
  if (total === 0) throw new HttpError(400, 'O boletim está vazio.');
  const allEventIds = [...legs.map((l) => l.event_id), ...bbLegs.map((l) => l.event_id)];

  if (mode === 'multiple') {
    if (total < 2) throw new HttpError(400, 'Uma múltipla precisa de pelo menos 2 seleções.');
    if (new Set(allEventIds).size !== allEventIds.length) {
      throw new HttpError(400, 'Múltipla: apenas uma seleção por jogo.');
    }
  }

  if (mode === 'builder') {
    // Several picks on one match, priced together; at most one of them a scorer (BETBY "Marca a qualquer momento").
    if (bbLegs.length > 1 || bbLegs.some((l) => l.market_kind !== 'anytime_scorer')) throw new HttpError(400, 'O criador de apostas aceita um só jogador a marcar.');
    if (!legs.length || total < 2 || total > 4) throw new HttpError(400, 'O criador de apostas leva 2 a 4 seleções.');
    if (new Set(allEventIds).size !== 1) throw new HttpError(400, 'Criador de apostas: todas as seleções do mesmo jogo.');
    if (legs[0].status !== 'scheduled') throw new HttpError(409, 'O criador de apostas é só antes do jogo.');
    const conflict = builderConflict(legs);
    if (conflict) throw new HttpError(400, conflict);
    if (builderCorrelation(db, legs[0].event_id, legs, { implied: impliedLeg }).impossible) throw new HttpError(400, 'Estas seleções não podem acontecer todas juntas.');
  }
  // A free bet is one selection only.
  if (freebetId && total > 1) throw new HttpError(400, 'Uma free bet vale para uma só aposta.');

  // A builder from the match page's "Melhores escolhas" (picks.js) carries its card's boost.
  const boost = mode === 'builder' && pick?.pct > 0 ? pick : null;
  // (A builder with a scorer takes the player margin on top: the legs go together, featured.js builderMargin.)
  // The legs' correlation (builderprice.js, ≤ 1): legs that go together are not paid as if they were independent.
  const corr = mode === 'builder' ? builderCorrelation(db, legs[0].event_id, legs, { implied: impliedLeg }).factor || 1 : 1;
  const factor = mode === 'builder' ? builderMargin(bbLegs.length ? [{ market: 'pl' }] : []) * corr * (boost ? 1 + boost.pct / 100 : 1) : 1;
  // Each slip is one ticket: { wh: [selection rows], bb: [player legs] }. Singles split every leg into its own.
  const slips = mode === 'single'
    ? [...legs.map((l) => ({ wh: [l], bb: [] })), ...bbLegs.map((l) => ({ wh: [], bb: [l] }))]
    : [{ wh: legs, bb: bbLegs }];
  const insertBet = db.prepare(
    `INSERT INTO bets (user_id, type, stake_cents, total_odds, potential_cents, created_at) VALUES (?, ?, ?, ?, ?, ?)`
  );
  const setFunding = db.prepare('UPDATE bets SET real_stake_cents = ?, bonus_stake_cents = ?, freebet_stake_cents = ?, bonus_id = ?, freebet_id = ?, protected = ? WHERE id = ?');
  const label = mode === 'multiple' ? `Aposta múltipla (${total} seleções)` : mode === 'builder' ? (boost ? `Melhor escolha +${boost.pct}% (${total} seleções)` : `Criador de apostas (${total} seleções)`) : 'Aposta simples';
  const insertLeg = db.prepare(
    `INSERT INTO bet_legs (bet_id, event_id, selection_id, market, code, odds_x100, early_goals) VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const insertBetbyLeg = db.prepare(
    `INSERT INTO betby_legs (bet_id, event_id, betby_event_id, market_id, market_kind, market_name, player, side, odds_x100) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const betIds = [];
  for (const slip of slips) {
    // A builder leg another leg makes certain (double chance covering the result) counts as 1.00.
    const prices = [
      ...slip.wh.map((l) => (mode === 'builder' && impliedLeg(l, slip.wh) ? 100 : l.odds_x100)),
      ...slip.bb.map((l) => l.odds_x100),
    ];
    const { totalOdds, payoutCents } = payoutFor(stakeCents, prices, factor);
    // The house's own limits: the player's risk profile and what each selection / game can still cost.
    // (BETBY legs carry no per-selection house liability of their own; the stake / payout caps still apply.)
    checkRisk(db, user, { stakeCents, payoutCents, legs: slip.wh });
    // The player's own limits (stake, weekly loss), on the real money this bet would spend.
    if (!freebetId) {
      const balance = db.prepare('SELECT balance_cents FROM users WHERE id = ?').get(user.id).balance_cents;
      checkBet(db, user, { stakeCents, realCents: Math.min(balance, stakeCents) });
    }
    const { lastInsertRowid } = insertBet.run(user.id, mode, stakeCents, totalOdds, payoutCents, now);
    const betId = Number(lastInsertRowid);
    for (const l of slip.wh) insertLeg.run(betId, l.event_id, l.id, l.market, l.code, l.odds_x100, l.early_goals ?? null);
    for (const l of slip.bb) insertBetbyLeg.run(betId, l.event_id, l.betby_event_id, l.market_id, l.market_kind, l.market_name, l.player, l.side, l.odds_x100);
    if (boost) db.prepare('UPDATE bets SET pick_key = ?, pick_pct = ? WHERE id = ?').run(boost.key, boost.pct || 0, betId);
    // Paid with a free bet, or real money first and the bonus for the rest (a short balance rolls everything back).
    const fund = fundBet(db, user, { betId, stakeCents, totalOdds, freebetId, label });
    const isProtected = !freebetId && protects(db, user, { realCents: fund.real, stakeCents, totalOdds });
    setFunding.run(fund.real, fund.bonus, fund.freebet, fund.bonusId, fund.freebetId, isProtected ? 1 : 0, betId);
    // Multiple boost: real-money multiples only (not a free bet, not bonus money).
    if (mode === 'multiple' && !fund.freebet && !fund.bonus) {
      const pct = boostPct(db, prices, now);
      if (pct) db.prepare('UPDATE bets SET boost_pct = ? WHERE id = ?').run(pct, betId);
    }
    // Early Win: the ticket has a pick at its price (the goals kept on the bet too, for its history).
    const early = slip.wh.find((l) => l.early_goals);
    if (early) db.prepare('UPDATE bets SET early_goals = ? WHERE id = ?').run(early.early_goals, betId);
    betIds.push(betId);
  }
  return betIds;
}

/**
 * Decides open BETBY player legs whose game has finished, from the GOAL API report + grader, then closes
 * each affected ticket (settleBet waits for the WinHouse legs too). Safety: no GOAL data within the grace
 * voids the leg (the ticket refunds it). `grade(kind, player, side, report, finished)` returns the verdict.
 */
// In play, a player leg already won (scored, assisted, booked…) is paid once GOAL API has shown it for this
// long on two reads (a goal the VAR takes back disappears in between). legId → first seen won.
const LIVE_CONFIRM_MS = 90_000;
const liveWon = new Map();
export async function settleBetbyLegs(db, { goalApi, grade, graceMs = 3 * 3600_000, now = Date.now }) {
  const open = db.prepare(`SELECT bl.*, e.sport, e.home, e.away, e.status AS event_status, e.updated_at
    FROM betby_legs bl JOIN events e ON e.id = bl.event_id
    WHERE bl.status = 'open' AND e.status IN ('finished', 'cancelled', 'live')`).all();
  const tally = { won: 0, lost: 0, void: 0, wait: 0 };
  const reports = new Map(); // one GOAL API report per game per run
  const reportOf = (leg) => {
    if (!goalApi) return Promise.resolve(null);
    if (!reports.has(leg.event_id)) reports.set(leg.event_id, goalApi.matchReport({ id: leg.event_id, sport: leg.sport, home: leg.home, away: leg.away, status: leg.event_status }).catch(() => null));
    return reports.get(leg.event_id);
  };
  for (const id of [...liveWon.keys()]) if (!open.some((l) => l.id === id)) liveWon.delete(id);
  for (const leg of open) {
    let status = null; let note = null;
    if (leg.event_status === 'live') {
      // In play: only what has already happened for good (it can still happen otherwise: no loss yet).
      const g = grade({ kind: leg.market_kind, player: leg.player, side: leg.side }, await reportOf(leg), { finished: false });
      if (g.result !== 'WON') { liveWon.delete(leg.id); tally.wait += 1; continue; }
      if (!liveWon.has(leg.id)) liveWon.set(leg.id, now());
      if (now() - liveWon.get(leg.id) < LIVE_CONFIRM_MS) { tally.wait += 1; continue; }
      liveWon.delete(leg.id);
      status = 'won'; note = `${g.reason} (ao vivo)`;
    } else if (leg.event_status === 'cancelled') { status = 'void'; note = 'Jogo cancelado'; }
    else {
      const report = await reportOf(leg);
      const g = grade({ kind: leg.market_kind, player: leg.player, side: leg.side }, report, { finished: true });
      if (g.result === 'WON' || g.result === 'LOST') { status = g.result.toLowerCase(); note = g.reason; }
      else if (g.result === 'VOID') { status = 'void'; note = g.reason; }
      else {
        // PENDING: no GOAL data yet. Wait out the grace, then void rather than settle blind.
        const finishedFor = Date.now() - Date.parse(leg.updated_at || '');
        if (Number.isFinite(finishedFor) && finishedFor > graceMs) { status = 'void'; note = 'GOAL API sem dados do jogo'; }
      }
    }
    if (!status) { tally.wait += 1; continue; }
    tx(db, () => {
      const cur = db.prepare("SELECT status FROM betby_legs WHERE id = ?").get(leg.id);
      if (!cur || cur.status !== 'open') return;
      db.prepare("UPDATE betby_legs SET status = ?, note = ?, settled_at = ? WHERE id = ?").run(status, note || null, nowIso(), leg.id);
      settleBet(db, leg.bet_id);
    });
    tally[status] += 1;
  }
  return tally;
}

/** The margin a builder bet was priced with: its total odds over the product of its legs (implied legs included). */
function builderFactorOf(bet, legs) {
  const product = legs.reduce((a, l) => a * (l.odds_x100 / 100), 1);
  return product > 0 ? Math.min(1, bet.total_odds / product) : 1;
}

/**
 * Decides a bet once its legs allow it and pays winnings/refunds. Runs inside a transaction.
 * Returns the amount credited (cents): winnings, a refund, or 0.
 */
export function settleBet(db, betId) {
  const bet = db.prepare('SELECT * FROM bets WHERE id = ?').get(betId);
  if (!bet || bet.status !== 'open') return 0;
  // A ticket's legs are its WinHouse selections and its BETBY player legs together (a mixed multiple):
  // the bet waits for all of them and its odds multiply all of them.
  const whLegs = db.prepare('SELECT status, odds_x100 FROM bet_legs WHERE bet_id = ?').all(betId);
  const bbLegs = db.prepare('SELECT status, odds_x100 FROM betby_legs WHERE bet_id = ?').all(betId);
  const legs = [...whLegs, ...bbLegs];
  const now = nowIso();

  // Paid from (and back to) where the stake came from: real money, bonus or free bet (promotions.js).
  if (legs.some((l) => l.status === 'lost')) {
    db.prepare("UPDATE bets SET status = 'lost', settled_at = ? WHERE id = ?").run(now, betId);
    settleFunds(db, { ...bet, status: 'lost', settled_at: now }, 'lost');
    return 0;
  }
  if (legs.some((l) => l.status === 'open')) return 0;

  const won = legs.filter((l) => l.status === 'won');
  if (won.length === 0) {
    db.prepare("UPDATE bets SET status = 'void', payout_cents = ?, settled_at = ? WHERE id = ?")
      .run(bet.stake_cents - (bet.freebet_stake_cents || 0), now, betId);
    return settleFunds(db, bet, 'void');
  }
  // Void legs count as odds 1.00, so the payout uses only the winning legs (a builder keeps its margin).
  const { payoutCents } = payoutFor(bet.stake_cents, won.map((l) => l.odds_x100), bet.type === 'builder' ? builderFactorOf(bet, legs) : 1);
  // A free bet pays only its winnings (the stake was not the player's).
  const paid = bet.freebet_stake_cents ? Math.max(0, payoutCents - bet.freebet_stake_cents) : payoutCents;
  db.prepare("UPDATE bets SET status = 'won', payout_cents = ?, settled_at = ? WHERE id = ?").run(paid, now, betId);
  settleFunds(db, bet, 'won', payoutCents);
  return paid + payBoost(db, bet, won, payoutCents);
}

/**
 * Reopens a settled ticket (an admin undo of a settlement mistake): takes back the real money the
 * settlement paid, and sets the ticket and every leg back to 'open' with no result, so it can be
 * decided again. Refuses tickets that cannot be reversed safely here — a cash-out, or ones that used
 * bonus money / a free bet / fed a bonus rollover (those would desync the bonus; reopen them with a
 * manual balance adjustment). Must run inside a transaction (the caller wraps it).
 */
export function reopenBet(db, betId, { actor = null, note = null } = {}) {
  const bet = db.prepare('SELECT * FROM bets WHERE id = ?').get(Number(betId));
  if (!bet) throw new HttpError(404, 'Bilhete não encontrado.');
  if (bet.status === 'open') throw new HttpError(409, 'Este bilhete já está em aberto.');
  if (bet.status === 'cashout') throw new HttpError(409, 'Um bilhete com cash-out não pode ser reaberto aqui — faça um ajuste de saldo manual.');
  const entangled = (bet.bonus_stake_cents || 0) > 0 || (bet.freebet_stake_cents || 0) > 0 || bet.bonus_id || bet.freebet_id;
  const rollover = db.prepare('SELECT 1 FROM transactions WHERE ref LIKE ? LIMIT 1').get(`bet:${bet.id}:%`); // fed a bonus rollover
  if (entangled || rollover) throw new HttpError(409, 'Este bilhete envolveu bónus, free bet ou rollover: reabra com um ajuste de saldo manual para não desacertar o bónus.');
  // A lost, protected bet granted a protection free bet. If it is still unused it stays valid
  // (the unique `firstbet:` ref means re-settling re-uses it, so the player keeps the protection);
  // only refuse when it was already spent, since that money would be hard to unwind here.
  const fb = db.prepare('SELECT id, status, bet_id FROM freebets WHERE ref = ?').get(`firstbet:${bet.id}`);
  if (fb && (fb.status !== 'active' || fb.bet_id)) throw new HttpError(409, 'A free bet de proteção deste bilhete já foi usada: reabra com um ajuste de saldo manual.');
  // Take back exactly the real money this settlement credited: a win payout (+ boost), or a void refund.
  const credited = db.prepare('SELECT COALESCE(SUM(amount_cents), 0) AS s FROM transactions WHERE ref IN (?, ?) AND amount_cents > 0').get(`bet:${bet.id}`, `boost:${bet.id}`).s;
  if (credited > 0) {
    try { postTransaction(db, bet.user_id, -credited, 'admin_debit', `Reabertura do bilhete #${bet.id} — pagamento revertido`, `reopen:${bet.id}:${Date.now()}`); }
    catch { throw new HttpError(409, `Não é possível reverter €${(credited / 100).toFixed(2)}: o jogador já gastou esse valor. Credite o valor em falta antes de reabrir.`); }
  }
  db.prepare("UPDATE bets SET status = 'open', settled_at = NULL, payout_cents = 0, real_payout_cents = NULL, boost_cents = 0, manual_by = ?, manual_at = ?, manual_note = ? WHERE id = ?")
    .run(actor, nowIso(), note, bet.id);
  db.prepare("UPDATE bet_legs SET status = 'open' WHERE bet_id = ?").run(bet.id);
  db.prepare("UPDATE betby_legs SET status = 'open' WHERE bet_id = ?").run(bet.id);
  return { reversed: credited, status: 'open' };
}

/**
 * The multiple boost on a won bet: its % on the winnings (payout less stake), at most what was
 * promised when placed and what the selections still count (a void one drops out), capped at
 * maxBoost €. Paid in real money. Returns the amount.
 */
function payBoost(db, bet, won, payoutCents) {
  if (!bet.boost_pct) return 0;
  const c = promoConfig(db).accaBoost;
  const pct = Math.min(bet.boost_pct, boostFor(c, won.filter((l) => l.odds_x100 >= Math.round(c.minOdds * 100)).length));
  const amount = Math.min(Math.floor(((payoutCents - bet.stake_cents) * pct) / 100), Math.round(c.maxBoost * 100));
  if (amount <= 0) return 0;
  postTransaction(db, bet.user_id, amount, 'payout', `Boost de múltipla +${pct}% (aposta #${bet.id})`, `boost:${bet.id}`);
  db.prepare('UPDATE bets SET boost_cents = ?, payout_cents = payout_cents + ?, real_payout_cents = COALESCE(real_payout_cents, 0) + ? WHERE id = ?')
    .run(amount, amount, amount, bet.id);
  return amount;
}

/**
 * Settles every open leg on an event that is finished (by result, per market) or cancelled (void),
 * and records it in the settlements log. Runs inside a transaction. Returns the bets touched.
 * `source` says who triggered it: 'feed' (provider result), 'admin' or 'engine' (automatic rules).
 */
const parseStats = (v) => { try { const s = JSON.parse(v || 'null'); return s && typeof s === 'object' ? s : null; } catch { return null; } };
const parsePeriodScores = (v) => { try { const p = JSON.parse(v || 'null'); return Array.isArray(p) ? p : null; } catch { return null; } };

/**
 * The score of each period, from what the event knows: its period scores; for tennis the games of
 * each set (kept in live_detail by the tracker); for football the half-time score with the second
 * half worked out from the final one.
 */
export function periodsOf(ev) {
  let periods = parsePeriodScores(ev.period_scores);
  if (!periods?.length && ev.sport === 'tenis') {
    try { const d = JSON.parse(ev.live_detail || 'null'); if (Array.isArray(d?.sets) && d.sets.length) periods = d.sets; } catch { /* none */ }
  }
  if (periods?.length === 1 && ['futebol', 'futsal', 'andebol'].includes(ev.sport) && ev.status === 'finished'
    && Number.isInteger(ev.home_score) && Number.isInteger(ev.away_score)) {
    const [h1, a1] = periods[0];
    if (ev.home_score >= h1 && ev.away_score >= a1) periods = [periods[0], [ev.home_score - h1, ev.away_score - a1]];
  }
  return periods;
}

/**
 * A match in play: its statistics legs (corners, yellow cards, shots on target) already decided by the
 * tracker's counts are settled now: an "over" passed is won, an "under" passed is lost, and a ticket
 * with a lost leg is lost at once. The rest wait for the final counts. Returns the tickets touched.
 */
export function settleLiveStats(db, eventId) {
  const ev = db.prepare('SELECT status, match_stats FROM events WHERE id = ?').get(eventId);
  const stats = ev?.status === 'live' ? parseStats(ev.match_stats) : null;
  if (!stats) return 0;
  const legs = db.prepare("SELECT id, bet_id, code FROM bet_legs WHERE event_id = ? AND market = 'x' AND status = 'open'").all(eventId);
  const setLeg = db.prepare('UPDATE bet_legs SET status = ? WHERE id = ?');
  const bets = new Set();
  for (const leg of legs) {
    const out = statOutcome(leg.code, { ...stats, final: false });
    if (!out) continue;
    setLeg.run(out, leg.id);
    bets.add(leg.bet_id);
  }
  for (const id of bets) settleBet(db, id);
  return bets.size;
}

/**
 * A match in play: goal-total legs (over/under, team totals, both teams to score) already decided for
 * good by the current score are settled now — an "over" passed is won, an "under" passed is lost, and
 * a ticket with a lost leg is lost at once. A VAR guard holds settlement until the score has stood for
 * `varDelayMs` (events.score_at marks the last change; a disallowed goal moves the score back), so a
 * goal under review is not paid out early. The rest wait for the final score. Returns the tickets touched.
 */
/** A pick Early Win covers: 1X2 on a team (not the draw), before kick-off, of a big league / big club game. */
export const earlyEligible = (l) => l.market === '1x2' && (l.code === '1' || l.code === '2') && earlyWinGame(l);

/**
 * Early payout (promotions.js earlyPayout): in play, an Early Win pick (a pre-match 1X2 team, at its own price) is
 * paid as won once that team leads by the promised goals in regular time, the score having held for the
 * VAR delay. The rest of the ticket goes on as usual. Returns the tickets touched.
 */
export function settleEarlyPayout(db, { varDelayMs = 60_000, now = Date.now() } = {}) {
  const rows = db.prepare(`SELECT l.id, l.bet_id, l.code, l.early_goals, e.home_score, e.away_score, e.score_at, e.wh_overtime, e.reg_home_score
    FROM bet_legs l JOIN bets b ON b.id = l.bet_id JOIN events e ON e.id = l.event_id
    WHERE l.status = 'open' AND l.market = '1x2' AND l.code IN ('1', '2') AND b.status = 'open' AND l.early_goals IS NOT NULL
      AND e.status = 'live' AND e.sport IN ('futebol', 'futsal') AND b.created_at < e.start_time`).all();
  const bets = new Set();
  for (const r of rows) {
    if (!Number.isInteger(r.home_score) || !Number.isInteger(r.away_score)) continue;
    if (r.wh_overtime || r.reg_home_score !== null) continue; // extra time: regular time is over
    if (!r.score_at || now - Date.parse(r.score_at) < varDelayMs) continue;
    const lead = r.code === '1' ? r.home_score - r.away_score : r.away_score - r.home_score;
    if (lead < r.early_goals) continue;
    db.prepare("UPDATE bet_legs SET status = 'won', early = 1 WHERE id = ? AND status = 'open'").run(r.id);
    bets.add(r.bet_id);
  }
  for (const id of bets) settleBet(db, id);
  return bets.size;
}

// Sports whose main total (low lines) counts sets.
const SET_TOTAL_SPORTS = new Set(['tenis', 'voleibol', 'voleipraia', 'tenismesa', 'badminton']);
export function settleLiveGoals(db, eventId, { varDelayMs = 60_000 } = {}) {
  const ev = db.prepare('SELECT sport, status, home_score, away_score, score_at, period_scores, live_detail FROM events WHERE id = ?').get(eventId);
  if (!ev || ev.status !== 'live' || !Number.isInteger(ev.home_score) || !Number.isInteger(ev.away_score)) return 0;
  // VAR guard: only once the score has held for the delay (score_at is bumped on every score change).
  if (!ev.score_at || Date.now() - Date.parse(ev.score_at) < varDelayMs) return 0;
  const legs = db.prepare("SELECT id, bet_id, market, code FROM bet_legs WHERE event_id = ? AND status = 'open' AND market IN ('ou','tou','btts')").all(eventId);
  const setLeg = db.prepare('UPDATE bet_legs SET status = ? WHERE id = ?');
  const bets = new Set();
  // Sports scored in sets: a total of sets counts the sets already started ("Mais de 2.5 sets" is won as
  // soon as the 3rd set begins, "Menos de 2.5" lost).
  const setsStarted = SET_TOTAL_SPORTS.has(ev.sport) ? Math.max((periodsOf(ev) || []).length, ev.home_score + ev.away_score) : null;
  for (const leg of legs) {
    const line = leg.market === 'ou' ? Number(String(leg.code).slice(1)) : NaN;
    const setTotal = setsStarted !== null && Number.isFinite(line) && line < 7;
    const out = setTotal ? lockedGoalOutcome('ou', leg.code, setsStarted, 0) : lockedGoalOutcome(leg.market, leg.code, ev.home_score, ev.away_score);
    if (!out) continue;
    setLeg.run(out, leg.id);
    bets.add(leg.bet_id);
  }
  for (const id of bets) settleBet(db, id);
  return bets.size;
}

// A period goal-total / both-teams leg already decided for good by that half's running score.
const lockedPeriodOutcome = (market, innerCode, h, a) =>
  market === 'pou' ? lockedGoalOutcome('ou', innerCode, h, a)
    : market === 'pbtts' ? lockedGoalOutcome('btts', innerCode, h, a)
      : null; // winner / handicap / odd-even: wait for the period to end (the lead can still change)

/**
 * A match in play: the half (period) markets. The FIRST HALF is settled for good once its half-time
 * score is known (events.ht_home / ht_away) — result, totals, both teams and odd/even of the half. In
 * the SECOND HALF, an "over" of that half is locked as soon as the goals since half-time pass the line
 * (and an "under" lost); winner / odd-even wait for the half to end. Same VAR guard as the goal totals.
 * Returns the tickets touched.
 */
export function settleLiveHalves(db, eventId, { varDelayMs = 60_000 } = {}) {
  const ev = db.prepare('SELECT status, home_score, away_score, ht_home, ht_away, score_at FROM events WHERE id = ?').get(eventId);
  if (!ev || ev.status !== 'live' || !Number.isInteger(ev.home_score) || !Number.isInteger(ev.away_score)) return 0;
  if (!ev.score_at || Date.now() - Date.parse(ev.score_at) < varDelayMs) return 0;
  const htKnown = Number.isInteger(ev.ht_home) && Number.isInteger(ev.ht_away);
  const legs = db.prepare("SELECT id, bet_id, market, code FROM bet_legs WHERE event_id = ? AND status = 'open' AND market IN ('pw','pou','phcp','poe','pbtts')").all(eventId);
  if (!legs.length) return 0;
  const setLeg = db.prepare('UPDATE bet_legs SET status = ? WHERE id = ?');
  const bets = new Set();
  for (const leg of legs) {
    const p = splitPeriod(leg.code);
    if (!p) continue;
    let out = null;
    if (p.period === 1 && htKnown) {
      // First half is over → settle it for good on the half-time score.
      out = legOutcome(leg.market, leg.code, 0, 0, { periods: [[ev.ht_home, ev.ht_away]] });
    } else if (p.period === 1 && !htKnown) {
      // Still in the first half → only the irreversible side (an over passed, an under lost, both teams).
      out = lockedPeriodOutcome(leg.market, p.code, ev.home_score, ev.away_score);
    } else if (p.period === 2 && htKnown) {
      // Second half in play → goals since half-time; lock the irreversible side only.
      out = lockedPeriodOutcome(leg.market, p.code, ev.home_score - ev.ht_home, ev.away_score - ev.ht_away);
    }
    if (out && out !== 'open') { setLeg.run(out, leg.id); bets.add(leg.bet_id); }
  }
  for (const id of bets) settleBet(db, id);
  return bets.size;
}

export function settleEvent(db, eventId, { source = 'engine', userId = null, note = null } = {}) {
  const ev = db.prepare('SELECT sport, home, away, status, home_score, away_score, reg_home_score, reg_away_score, home_games, away_games, retired, period_scores, live_detail, match_stats, red_home, red_away, bb_ticks, source, wh_overtime FROM events WHERE id = ?').get(eventId);
  if (!ev || (ev.status !== 'finished' && ev.status !== 'cancelled')) return 0;
  const legs = db.prepare("SELECT id, bet_id, market, code FROM bet_legs WHERE event_id = ? AND status = 'open'").all(eventId);
  const setLeg = db.prepare('UPDATE bet_legs SET status = ? WHERE id = ?');
  const periods = periodsOf(ev);
  // A BETBY game's own markets: decided by their Betradar ids first (betbysettle.js).
  const bbOutcome = db.prepare('SELECT market_id, variant, outcome_id FROM betby_outcomes WHERE event_id = ? AND code = ?');
  const bbResult = ev.source === 'betby' ? betbyResult(ev) : null;
  for (const leg of legs) {
    if (leg.market === 'x' && bbResult) {
      const ids = bbOutcome.get(eventId, leg.code);
      const [, group = '', label = ''] = leg.code.split('~');
      const out = ids ? betbyDecide({ marketId: ids.market_id, variant: ids.variant, outcomeId: ids.outcome_id, group, label }, bbResult) : null;
      if (out) { setLeg.run(out, leg.id); continue; }
    }
    // The provider's own markets: read when they are a period's winner / total, else they wait.
    if (leg.market === 'x') {
      // Tennis set and games markets: read from complete sets only (else they wait for the operator).
      const tennis = ev.sport === 'tenis' && TENNIS_AUTO[splitSpecial(leg.code)?.id];
      const out = ev.status === 'cancelled' ? 'void'
        : tennis ? tennisOutcome(leg.code, { sets: periods, home: ev.home_score, away: ev.away_score, retired: !!ev.retired })
          : specialOutcome(leg.code, { periods, home: ev.home_score, away: ev.away_score, regHome: ev.reg_home_score, regAway: ev.reg_away_score, homeName: ev.home, awayName: ev.away, retired: !!ev.retired, sport: ev.sport, stats: parseStats(ev.match_stats) })
            // Corners, yellow cards, shots on target: from the tracker's counts.
            || statOutcome(leg.code, parseStats(ev.match_stats));
      if (out) setLeg.run(out, leg.id);
      continue;
    }
    // Regulation-time markets use the regulation score where the sport has one (ice hockey).
    const reg = leg.market !== 'ml' && ev.reg_home_score !== null && ev.reg_away_score !== null;
    // After a retirement only the winner stands; totals and handicaps are void.
    // (period markets: a set completed before the retirement stands, the others are void)
    const status = ev.status === 'cancelled' || (ev.retired && !['1x2', 'ml'].includes(leg.market) && !PERIOD_MARKETS.has(leg.market)) ? 'void'
      : legOutcome(leg.market, leg.code, reg ? ev.reg_home_score : ev.home_score, reg ? ev.reg_away_score : ev.away_score,
        { homeGames: ev.home_games, awayGames: ev.away_games, periods });
    setLeg.run(status, leg.id);
  }
  const betIds = [...new Set(legs.map((l) => l.bet_id))];
  let payoutCents = 0;
  for (const id of betIds) payoutCents += settleBet(db, id);
  db.prepare(
    `INSERT INTO settlements (event_id, action, home_score, away_score, bets_settled, payout_cents, source, user_id, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(eventId, ev.status === 'cancelled' ? 'void' : 'result', ev.status === 'cancelled' ? null : ev.home_score,
    ev.status === 'cancelled' ? null : ev.away_score, betIds.length, payoutCents, source, userId, note, nowIso());
  return betIds.length;
}
