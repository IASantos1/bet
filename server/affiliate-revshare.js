import { nowIso, tx } from './db.js';
import { affiliateConfig, audit } from './affiliates.js';
import { postTransaction } from './wallet.js';

const RATE_BPS = 2000;
const money = (c) => (Number(c || 0) / 100).toFixed(2);
const periodBounds = (period) => {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(period || ''))) throw new Error('Período inválido. Use AAAA-MM.');
  const [y, m] = period.split('-').map(Number);
  const lisbonOffsetMinutes = (year, monthIndex) => {
    const probe = new Date(Date.UTC(year, monthIndex, 1, 12));
    const zone = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Lisbon', timeZoneName: 'shortOffset' })
      .formatToParts(probe).find((part) => part.type === 'timeZoneName')?.value || 'GMT';
    const match = /^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(zone);
    return match ? (match[1] === '-' ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3] || 0)) : 0;
  };
  const startMs = Date.UTC(y, m - 1, 1) - lisbonOffsetMinutes(y, m - 1) * 60_000;
  const endMs = Date.UTC(y, m, 1) - lisbonOffsetMinutes(y, m) * 60_000;
  return { start: new Date(startMs).toISOString(), end: new Date(endMs).toISOString() };
};
function priorCarry(db, affiliateId, period, mode) {
  const row = db.prepare(`SELECT closing_carry_cents FROM affiliate_revshare_periods
    WHERE affiliate_user_id = ? AND period < ? AND mode = ? AND status IN ('simulated','approved','paid')
    ORDER BY period DESC LIMIT 1`).get(affiliateId, period, mode);
  return row?.closing_carry_cents || 0;
}

/**
 * Everything a referred player has done since they joined through the affiliate, up to `until`: real-money
 * sports stakes/payouts of settled bets, casino stakes/payouts of closed rounds (Free Spins and bonus money
 * excluded) and the money they deposited (minus chargebacks). Map user → totals in cents.
 */
function playerTotals(db, affiliateId, until) {
  const out = new Map();
  const at = (uid) => {
    if (!out.has(uid)) out.set(uid, { sportsStake: 0, sportsPayout: 0, casinoStake: 0, casinoPayout: 0, deposits: 0 });
    return out.get(uid);
  };
  for (const r of db.prepare(`SELECT b.user_id AS uid,
      COALESCE(SUM(CASE WHEN COALESCE(b.real_stake_cents, 0) > 0 THEN b.real_stake_cents
        WHEN b.real_stake_cents IS NULL AND COALESCE(b.bonus_stake_cents,0)=0 AND COALESCE(b.freebet_stake_cents,0)=0 THEN b.stake_cents ELSE 0 END),0) AS stakes,
      COALESCE(SUM(CASE WHEN b.real_payout_cents IS NOT NULL THEN b.real_payout_cents
        WHEN b.real_stake_cents IS NULL AND COALESCE(b.bonus_stake_cents,0)=0 AND COALESCE(b.freebet_stake_cents,0)=0 THEN b.payout_cents ELSE 0 END),0) AS payouts
    FROM bets b JOIN referral_attributions ra ON ra.referred_user_id = b.user_id
    WHERE ra.affiliate_user_id = ? AND ra.status <> 'rejected' AND b.status IN ('won','lost','cashout')
      AND b.created_at >= COALESCE(ra.effective_from, ra.attributed_at)
      AND b.settled_at >= COALESCE(ra.effective_from, ra.attributed_at) AND b.settled_at < ?
    GROUP BY b.user_id`).all(affiliateId, until)) {
    Object.assign(at(r.uid), { sportsStake: r.stakes || 0, sportsPayout: r.payouts || 0 });
  }
  for (const r of db.prepare(`WITH attributed_players AS (
      SELECT referred_user_id AS user_id, COALESCE(effective_from, attributed_at) AS effective_from
      FROM referral_attributions WHERE affiliate_user_id = ? AND status <> 'rejected'
    ), closed_rounds AS (
      SELECT cm.user_id, COALESCE(cm.provider,'') AS provider_key, cm.round_id, ap.effective_from, MAX(cm.created_at) AS closed_at
      FROM casino_moves cm JOIN attributed_players ap ON ap.user_id = cm.user_id
      WHERE cm.spins_id IS NULL AND cm.round_id IS NOT NULL AND cm.round_end = 1
      GROUP BY cm.user_id, COALESCE(cm.provider,''), cm.round_id, ap.effective_from
      HAVING closed_at >= ap.effective_from AND closed_at < ?
    ), settled_moves AS (
      SELECT cm.user_id, cm.amount_cents FROM casino_moves cm
      JOIN closed_rounds cr ON cr.user_id = cm.user_id AND cr.round_id = cm.round_id AND cr.provider_key = COALESCE(cm.provider,'')
      WHERE cm.spins_id IS NULL AND cm.created_at >= cr.effective_from
      UNION ALL
      SELECT cm.user_id, cm.amount_cents FROM casino_moves cm JOIN attributed_players ap ON ap.user_id = cm.user_id
      WHERE cm.spins_id IS NULL AND cm.round_id IS NULL AND cm.round_end = 1
        AND cm.created_at >= ap.effective_from AND cm.created_at < ?
    )
    SELECT user_id AS uid,
      COALESCE(SUM(CASE WHEN amount_cents < 0 THEN -amount_cents ELSE 0 END),0) AS stakes,
      COALESCE(SUM(CASE WHEN amount_cents > 0 THEN amount_cents ELSE 0 END),0) AS payouts
    FROM settled_moves GROUP BY user_id`).all(affiliateId, until, until)) {
    Object.assign(at(r.uid), { casinoStake: r.stakes || 0, casinoPayout: r.payouts || 0 });
  }
  for (const r of db.prepare(`SELECT t.user_id AS uid, COALESCE(SUM(t.amount_cents), 0) AS cents
    FROM transactions t JOIN referral_attributions ra ON ra.referred_user_id = t.user_id
    WHERE ra.affiliate_user_id = ? AND ra.status <> 'rejected' AND t.type IN ('deposit', 'chargeback')
      AND t.created_at >= COALESCE(ra.effective_from, ra.attributed_at) AND t.created_at < ?
    GROUP BY t.user_id`).all(affiliateId, until)) {
    at(r.uid).deposits = Math.max(0, r.cents || 0);
  }
  return out;
}

/**
 * The commission base is the DEPOSITED money the referred players lost — not the amount they bet. A player
 * who deposits €20, bets it and loses it gives a base of €20 (20% → €4), however many times the money went
 * round in bets. Per player: lost deposit = what they lost overall (stakes − payouts, real money), never
 * more than what they deposited and never below zero; the month counts how much that grew. Money a player
 * got without depositing (bonuses, Free Spins, credits) and then lost gives nothing.
 */
function lostDeposit(t, includeCasino) {
  const lost = (t.sportsStake - t.sportsPayout) + (includeCasino ? t.casinoStake - t.casinoPayout : 0);
  return Math.max(0, Math.min(lost, t.deposits));
}

function affiliatePeriod(db, affiliate, period, mode, includeCasino = false) {
  const { start, end } = periodBounds(period);
  const players = db.prepare(`SELECT COUNT(*) AS n FROM referral_attributions WHERE affiliate_user_id = ? AND status <> 'rejected'`).get(affiliate.user_id).n;
  const openingCarry = priorCarry(db, affiliate.user_id, period, mode);
  const zero = { sportsStake: 0, sportsPayout: 0, casinoStake: 0, casinoPayout: 0, deposits: 0 };
  let sportsStake = 0, sportsPayout = 0, casinoStake = 0, casinoPayout = 0, deposits = 0, ggr = 0;
  if (players) {
    const before = playerTotals(db, affiliate.user_id, start);
    const after = playerTotals(db, affiliate.user_id, end);
    for (const [uid, b] of after) {
      const a = before.get(uid) || zero;
      sportsStake += b.sportsStake - a.sportsStake;
      sportsPayout += b.sportsPayout - a.sportsPayout;
      casinoStake += b.casinoStake - a.casinoStake;
      casinoPayout += b.casinoPayout - a.casinoPayout;
      deposits += b.deposits - a.deposits;
      ggr += lostDeposit(b, includeCasino) - lostDeposit(a, includeCasino);
    }
  }
  const cost = db.prepare('SELECT COALESCE(SUM(cost_cents),0) AS cents FROM affiliate_revshare_costs WHERE affiliate_user_id = ? AND period = ?').get(affiliate.user_id, period).cents;
  // ggr = deposited money lost this month; ngr = that minus the operator's registered costs.
  const ngr = ggr - cost;
  const netAfterCarry = ngr + openingCarry;
  const closingCarry = Math.min(0, netAfterCarry);
  const commission = Math.floor(Math.max(0, netAfterCarry) * RATE_BPS / 10000);
  return { referredPlayers: players, sportsStake, sportsPayout, casinoStake, casinoPayout, deposits, costs: cost, ggr, ngr, openingCarry, closingCarry, commission };
}

export function previewRevshare(db, { period, mode = 'test' } = {}) {
  periodBounds(period);
  if (!['test', 'live'].includes(mode)) throw new Error('Modo de apuramento inválido.');
  const includeCasino = affiliateConfig(db).revshareCasino === true;
  const affiliates = db.prepare(`SELECT p.user_id, p.referral_code, p.admin_status, u.name, u.email, u.banned_at
    FROM affiliate_profiles p JOIN users u ON u.id = p.user_id
    WHERE p.model = 'revshare' AND p.enrolled_at IS NOT NULL ORDER BY p.user_id`).all();
  const rows = affiliates.map((a) => {
    const calc = affiliatePeriod(db, a, period, mode, includeCasino);
    const blocked = !!a.banned_at || ['suspended', 'blocked'].includes(a.admin_status);
    return { affiliateUserId: a.user_id, name: a.name, email: a.email, code: a.referral_code, blocked,
      ...calc, commission: blocked ? 0 : calc.commission,
      amounts: { sportsStake: money(calc.sportsStake), sportsPayout: money(calc.sportsPayout), casinoStake: money(calc.casinoStake),
        casinoPayout: money(calc.casinoPayout), deposits: money(calc.deposits), costs: money(calc.costs), ggr: money(calc.ggr), ngr: money(calc.ngr),
        openingCarry: money(calc.openingCarry), closingCarry: money(calc.closingCarry), commission: money(blocked ? 0 : calc.commission) } };
  });
  const totals = rows.reduce((t, r) => {
    for (const k of ['sportsStake','sportsPayout','casinoStake','casinoPayout','costs','ggr','ngr','commission']) t[k] += r[k];
    return t;
  }, { sportsStake:0, sportsPayout:0, casinoStake:0, casinoPayout:0, costs:0, ggr:0, ngr:0, commission:0 });
  return { period, mode, rateBps: RATE_BPS, base: includeCasino ? 'sports_casino' : 'sports', basis: 'lost_deposit', costsSource: 'manual', costsWarning: 'Só são deduzidos custos registados em Ajustes de NGR. Custos de fornecedores ainda não integrados não são estimados.', totals: Object.fromEntries(Object.entries(totals).map(([k,v]) => [k, money(v)])), rows };
}

export function simulateRevshare(db, { period, actor }) {
  const cfg = affiliateConfig(db);
  if (cfg.revshareMode !== 'test') throw new Error('Ative o Modo de teste no painel antes de simular.');
  const report = previewRevshare(db, { period, mode: 'test' });
  tx(db, () => {
    for (const r of report.rows) {
      db.prepare(`INSERT INTO affiliate_revshare_periods
        (affiliate_user_id, period, mode, sports_stake_cents, sports_payout_cents, casino_stake_cents, casino_payout_cents,
         cost_cents, ggr_cents, ngr_cents, opening_carry_cents, closing_carry_cents, commission_cents, status, snapshot, created_at, updated_at)
        VALUES (?, ?, 'test', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'simulated', ?, ?, ?)
        ON CONFLICT(affiliate_user_id, period, mode) DO UPDATE SET
          sports_stake_cents=excluded.sports_stake_cents, sports_payout_cents=excluded.sports_payout_cents,
          casino_stake_cents=excluded.casino_stake_cents, casino_payout_cents=excluded.casino_payout_cents,
          cost_cents=excluded.cost_cents, ggr_cents=excluded.ggr_cents, ngr_cents=excluded.ngr_cents,
          opening_carry_cents=excluded.opening_carry_cents, closing_carry_cents=excluded.closing_carry_cents,
          commission_cents=excluded.commission_cents, snapshot=excluded.snapshot, updated_at=excluded.updated_at
        WHERE affiliate_revshare_periods.status = 'simulated'`).run(
          r.affiliateUserId, period, r.sportsStake, r.sportsPayout, r.casinoStake, r.casinoPayout, r.costs,
          r.ggr, r.ngr, r.openingCarry, r.closingCarry, r.commission, JSON.stringify(r), nowIso(), nowIso());
    }
    audit(db, { actor, action: 'revshare.simulate', entityType: 'period', entityId: period, result: 'simulated',
      meta: { rateBps: RATE_BPS, affiliates: report.rows.length, commissionCents: report.rows.reduce((n,r) => n+r.commission,0) } });
  });
  return previewRevshare(db, { period, mode: 'test' });
}


export function closeRevsharePeriod(db, { period, actor }) {
  const cfg = affiliateConfig(db);
  if (cfg.revshareMode !== 'live') throw new Error('O Revenue Share tem de estar em Produção para fechar um período real.');
  const { end } = periodBounds(period);
  if (end > nowIso()) throw new Error('Só é possível fechar meses completos.');
  const pending = db.prepare("SELECT 1 FROM affiliate_revshare_periods WHERE mode='live' AND period < ? AND status='pending_approval' LIMIT 1").get(period);
  if (pending) throw new Error('Existe um período anterior à espera de aprovação.');
  const report = previewRevshare(db, { period, mode: 'live' });
  tx(db, () => {
    for (const r of report.rows) {
      db.prepare(`INSERT INTO affiliate_revshare_periods
        (affiliate_user_id, period, mode, sports_stake_cents, sports_payout_cents, casino_stake_cents, casino_payout_cents,
         cost_cents, ggr_cents, ngr_cents, opening_carry_cents, closing_carry_cents, commission_cents, status, snapshot, created_at, updated_at)
        VALUES (?, ?, 'live', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_approval', ?, ?, ?)
        ON CONFLICT(affiliate_user_id, period, mode) DO NOTHING`).run(
          r.affiliateUserId, period, r.sportsStake, r.sportsPayout, r.casinoStake, r.casinoPayout, r.costs,
          r.ggr, r.ngr, r.openingCarry, r.closingCarry, r.commission, JSON.stringify(r), nowIso(), nowIso());
    }
    audit(db, { actor, action: 'revshare.period.close', entityType: 'period', entityId: period, result: 'pending_approval',
      meta: { rateBps: RATE_BPS, affiliates: report.rows.length, commissionCents: report.rows.reduce((n,r) => n+r.commission,0) } });
  });
  return revshareHistory(db, { limit: 500 }).filter((r) => r.period === period && r.mode === 'live');
}

export function approveRevsharePeriod(db, id, { actor, reason }) {
  if (affiliateConfig(db).revshareMode !== 'live') throw new Error('Aprovação disponível apenas em Produção.');
  const why = String(reason || '').trim();
  if (why.length < 5) throw new Error('Indique a justificação da aprovação (mínimo 5 caracteres).');
  return tx(db, () => {
    const row = db.prepare("SELECT * FROM affiliate_revshare_periods WHERE id = ? AND mode = 'live'").get(Number(id));
    if (!row) throw new Error('Período de Revenue Share não encontrado.');
    if (row.status !== 'pending_approval') throw new Error('Este período já foi decidido.');
    db.prepare("UPDATE affiliate_revshare_periods SET status='approved', approved_by=?, approved_at=?, updated_at=? WHERE id=? AND status='pending_approval'")
      .run(actor, nowIso(), nowIso(), row.id);
    audit(db, { actor, action: 'revshare.period.approve', entityType: 'period', entityId: row.id, result: 'approved', meta: { period: row.period, reason: why } });
    return db.prepare('SELECT * FROM affiliate_revshare_periods WHERE id = ?').get(row.id);
  });
}

export function payRevsharePeriod(db, id, { actor }) {
  if (affiliateConfig(db).revshareMode !== 'live') throw new Error('Pagamentos disponíveis apenas em Produção.');
  return tx(db, () => {
    const row = db.prepare("SELECT * FROM affiliate_revshare_periods WHERE id = ? AND mode = 'live'").get(Number(id));
    if (!row) throw new Error('Período de Revenue Share não encontrado.');
    if (row.status === 'paid') return row;
    if (row.status !== 'approved') throw new Error('Só períodos aprovados podem ser pagos.');
    const profile = db.prepare('SELECT admin_status FROM affiliate_profiles WHERE user_id = ?').get(row.affiliate_user_id);
    const user = db.prepare('SELECT banned_at FROM users WHERE id = ?').get(row.affiliate_user_id);
    if (!user || user.banned_at || ['blocked','suspended'].includes(profile?.admin_status)) throw new Error('O afiliado está suspenso ou bloqueado.');
    let payoutTxId = null;
    if (row.commission_cents > 0) {
      postTransaction(db, row.affiliate_user_id, row.commission_cents, 'affiliate_commission',
        `Revenue Share ${row.period} · 20% do NGR`, `affiliate-revshare:${row.id}`);
      payoutTxId = db.prepare('SELECT last_insert_rowid() AS id').get().id;
    }
    db.prepare("UPDATE affiliate_revshare_periods SET status='paid', paid_by=?, paid_at=?, payout_tx_id=?, updated_at=? WHERE id=? AND status='approved'")
      .run(actor, nowIso(), payoutTxId, nowIso(), row.id);
    audit(db, { actor, action: 'revshare.period.pay', entityType: 'period', entityId: row.id, result: 'paid',
      meta: { affiliateUserId: row.affiliate_user_id, amountCents: row.commission_cents, payoutTxId } });
    return db.prepare('SELECT * FROM affiliate_revshare_periods WHERE id = ?').get(row.id);
  });
}

export function revshareHistory(db, { limit = 24 } = {}) {
  return db.prepare(`SELECT p.*, u.name, u.email, u.id AS affiliate_user_id FROM affiliate_revshare_periods p
    JOIN users u ON u.id = p.affiliate_user_id ORDER BY p.period DESC, u.name LIMIT ?`).all(Math.min(500, Math.max(1, Number(limit)||24)))
    .map((r) => ({ id:r.id, affiliateUserId:r.affiliate_user_id, name:r.name, email:r.email, period:r.period, mode:r.mode, status:r.status,
      sportsStake:money(r.sports_stake_cents), sportsPayout:money(r.sports_payout_cents), casinoStake:money(r.casino_stake_cents),
      casinoPayout:money(r.casino_payout_cents), costs:money(r.cost_cents), ggr:money(r.ggr_cents), ngr:money(r.ngr_cents),
      openingCarry:money(r.opening_carry_cents), closingCarry:money(r.closing_carry_cents), commission:money(r.commission_cents) }));
}


export function reconcileRevshare(db) {
  const paid = db.prepare(`SELECT COALESCE(SUM(commission_cents),0) AS cents, COUNT(*) AS n
    FROM affiliate_revshare_periods WHERE mode='live' AND status='paid' AND commission_cents > 0`).get();
  const ledger = db.prepare(`SELECT COALESCE(SUM(amount_cents),0) AS cents, COUNT(*) AS n
    FROM transactions WHERE type='affiliate_commission' AND ref LIKE 'affiliate-revshare:%'`).get();
  return { paid: money(paid.cents), ledger: money(ledger.cents), paidCount: paid.n, ledgerCount: ledger.n,
    ok: paid.cents === ledger.cents && paid.n === ledger.n };
}

export function saveRevshareCost(db, { affiliateUserId, period, costCents, reason, actor }) {
  periodBounds(period);
  if (!Number.isSafeInteger(costCents) || costCents < 0 || costCents > 100000000000) throw new Error('Custo inválido.');
  if (String(reason || '').trim().length < 5) throw new Error('Indique a justificação do custo (mínimo 5 caracteres).');
  if (!db.prepare('SELECT 1 FROM affiliate_profiles WHERE user_id = ?').get(affiliateUserId)) throw new Error('Afiliado não encontrado.');
  if (db.prepare("SELECT 1 FROM affiliate_revshare_periods WHERE affiliate_user_id = ? AND period = ? AND mode = 'live' AND status <> 'cancelled'").get(affiliateUserId, period)) {
    throw new Error('O período real já foi fechado; os custos não podem ser alterados.');
  }
  tx(db, () => {
    db.prepare(`INSERT INTO affiliate_revshare_costs (affiliate_user_id, period, cost_cents, reason, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(affiliate_user_id, period) DO UPDATE SET cost_cents=excluded.cost_cents, reason=excluded.reason, created_by=excluded.created_by, created_at=excluded.created_at`)
      .run(affiliateUserId, period, costCents, String(reason).trim().slice(0,300), actor, nowIso());
    audit(db, { actor, action: 'revshare.cost.update', entityType: 'affiliate', entityId: affiliateUserId,
      meta: { period, costCents, reason: String(reason).trim().slice(0,300) } });
  });
}

/**
 * An NGR affiliate's own panel (profile → Programa de Afiliados): this month so far (estimated, not final:
 * the month is closed and approved by the operator), what is still to be paid (closed months approved or
 * waiting for approval), what has been paid, and the last months. Amounts in euros ('12.50').
 */
export function affiliateEarnings(db, userId, { now = new Date() } = {}) {
  const period = now.toISOString().slice(0, 7);
  let current = null;
  try {
    const row = previewRevshare(db, { period, mode: 'test' }).rows.find((r) => r.affiliateUserId === Number(userId));
    if (row) current = { period, players: row.referredPlayers, deposits: row.amounts.deposits, lost: row.amounts.ggr, ggr: row.amounts.ggr, ngr: row.amounts.ngr, carry: row.amounts.openingCarry, commission: row.amounts.commission };
  } catch { /* no estimate */ }
  const months = db.prepare(`SELECT period, status, ngr_cents, commission_cents, closing_carry_cents FROM affiliate_revshare_periods
    WHERE affiliate_user_id = ? AND mode = 'live' ORDER BY period DESC LIMIT 12`).all(Number(userId));
  const sum = (sts) => months.filter((m) => sts.includes(m.status)).reduce((t, m) => t + (m.commission_cents || 0), 0);
  const paidAll = db.prepare(`SELECT COALESCE(SUM(commission_cents), 0) AS c FROM affiliate_revshare_periods WHERE affiliate_user_id = ? AND mode = 'live' AND status = 'paid'`).get(Number(userId)).c;
  return {
    current,
    toReceive: money(sum(['pending_approval', 'approved'])),
    paid: money(paidAll),
    months: months.map((m) => ({ period: m.period, status: m.status, ngr: money(m.ngr_cents), commission: money(m.commission_cents), carry: money(m.closing_carry_cents) })),
  };
}
