// Who may withdraw, and how fast (as in Bet62Novo, server/routes/withdrawals.ts):
//   1. one withdrawal at a time — a pending one must be decided first;
//   2. the identity verified (KYC approved by the administrator);
//   3. a bet won after the last deposit — money deposited is played before it leaves (whatever the
//      amount: €10, €20, €150…), so a deposit can never be withdrawn as it came in.
// Up to `instantMaxCents` (€200) a withdrawal is approved at once; above it the team decides in 24–72 h.
// The day's total counts (Lisbon day): once the withdrawals asked today pass €200, the next one goes to the
// team too (never refused for it), so €200 cannot be taken five times a day without review.

const KYC_MESSAGE = {
  pending: 'Os seus documentos estão em análise (normalmente entre 24 e 72 horas). Aguarde a aprovação para efetuar levantamentos.',
  rejected: 'A verificação de identidade foi rejeitada. Envie novamente os documentos (Perfil → Verificação) para desbloquear levantamentos.',
  not_submitted: 'Para levantar é necessário verificar a sua identidade: envie os documentos em Perfil → Verificação.',
};

/** Whether this player may ask for a withdrawal now: { eligible, code, message }. */
export function withdrawEligibility(db, user) {
  const open = db.prepare("SELECT id FROM withdrawals WHERE user_id = ? AND status = 'pending' LIMIT 1").get(user.id);
  if (open) {
    return { eligible: false, code: 'WITHDRAWAL_ALREADY_OPEN', message: 'Já tem um levantamento em análise. Aguarde a decisão antes de pedir outro.' };
  }
  // An affiliate withdraws only once the operator has released it (admin → the player / Afiliados).
  const aff = db.prepare('SELECT enrolled_at, withdraw_ok FROM affiliate_profiles WHERE user_id = ?').get(user.id);
  if (aff?.enrolled_at && !aff.withdraw_ok) {
    return { eligible: false, code: 'AFFILIATE_HOLD', message: 'Os levantamentos da sua conta de afiliado ainda não foram libertados pela BET62. Contacte o apoio ao cliente.' };
  }
  // A match on a sanctions list (sanctions.js) waits for the operator's decision.
  if (user.sanctions_status === 'hit' || user.sanctions_status === 'confirmed') {
    return { eligible: false, code: 'ACCOUNT_REVIEW', message: 'A sua conta está em verificação. Contacte o apoio ao cliente.' };
  }
  const kyc = user.kyc_status || 'not_submitted';
  if (kyc !== 'approved') return { eligible: false, code: 'KYC_REQUIRED', message: KYC_MESSAGE[kyc] || KYC_MESSAGE.not_submitted };
  const lastDeposit = db.prepare("SELECT MAX(created_at) AS at FROM transactions WHERE user_id = ? AND type = 'deposit'").get(user.id).at;
  const won = db.prepare(`SELECT 1 FROM bets WHERE user_id = ? AND status = 'won' AND created_at >= ? LIMIT 1`).get(user.id, lastDeposit || '');
  // Brought from the previous platform having won a bet after their last deposit there, and no
  // deposit here since: the rule is already met.
  const metBefore = !lastDeposit && !!user.novo_can_withdraw;
  if (!won && !metBefore) {
    return {
      eligible: false, code: 'BET_REQUIRED',
      message: lastDeposit
        ? 'Para efetuar um levantamento é necessário vencer uma aposta feita depois do seu último depósito.'
        : 'Para efetuar um levantamento é necessário vencer uma aposta.',
    };
  }
  return { eligible: true, code: null, message: null };
}

/** The start of today in Lisbon, as an ISO time. */
export function lisbonDayStart(ms = Date.now()) {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)).split('-').map(Number);
  const zone = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Lisbon', timeZoneName: 'shortOffset' })
    .formatToParts(new Date(Date.UTC(y, m - 1, d, 12))).find((p) => p.type === 'timeZoneName')?.value || 'GMT';
  const o = /^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(zone);
  const offMin = o ? (o[1] === '-' ? -1 : 1) * (Number(o[2]) * 60 + Number(o[3] || 0)) : 0;
  return new Date(Date.UTC(y, m - 1, d) - offMin * 60_000).toISOString();
}

/** What the player has withdrawn today (Lisbon day): every withdrawal asked today, except the rejected ones. */
export const withdrawnToday = (db, userId, ms = Date.now()) => db.prepare(
  "SELECT COALESCE(SUM(amount_cents), 0) AS c FROM withdrawals WHERE user_id = ? AND status != 'rejected' AND created_at >= ?",
).get(userId, lisbonDayStart(ms)).c;

/**
 * A withdrawal of this amount: approved at once while the day's total (with it) stays within the instant limit,
 * else for the team (24–72 h). `todayCents`: what was already withdrawn today.
 */
export const instantWithdrawal = (amountCents, instantMaxCents, todayCents = 0) => todayCents + amountCents <= instantMaxCents;
