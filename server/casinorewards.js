import { randomInt } from 'node:crypto';
import { getSetting, setSetting, nowIso } from './db.js';
import { HttpError } from './security.js';
import {
  activeSpins, casinoOffer, firstDeposit, fsAudit, grantFreebet, ineligible, ledger, log, promoConfig, weekOf,
} from './promotions.js';

const DAY = 86_400_000;
// Scratch outcomes (match-3 card): win a prize (3 equal panels) or lose (panels not all equal). Two prize
// families, each with its own symbol prefix: Free Spins "B" (bónus) at €0,10 a spin — B5/B10/B15/B20/B25
// rodadas — and Free Bets "F" in euros — F1/F3/F5/F10. Small prizes far more likely; weights total 100.
const SCRATCH_PRIZES = [
  { kind: 'free_spins', amountCents: 50,   weight: 45, label: 'B5' },   // 5 rodadas
  { kind: 'free_spins', amountCents: 100,  weight: 22, label: 'B10' },  // 10 rodadas
  { kind: 'free_spins', amountCents: 150,  weight: 10, label: 'B15' },  // 15 rodadas
  { kind: 'free_spins', amountCents: 200,  weight: 2,  label: 'B20' },  // 20 rodadas
  { kind: 'free_spins', amountCents: 250,  weight: 1,  label: 'B25' },  // 25 rodadas
  { kind: 'freebet',    amountCents: 100,  weight: 6,  label: 'F1' },   // Free Bet €1
  { kind: 'freebet',    amountCents: 300,  weight: 3,  label: 'F3' },   // Free Bet €3
  { kind: 'freebet',    amountCents: 500,  weight: 1,  label: 'F5' },   // Free Bet €5
  { kind: 'freebet',    amountCents: 1000, weight: 1,  label: 'F10' },  // Free Bet €10
  { amountCents: 0, weight: 9, lose: true },                            // sem prémio (3 painéis não iguais)
];
const SCRATCH_LABELS = SCRATCH_PRIZES.filter((p) => !p.lose).map((p) => p.label);
// Filler pools by family, so the grid always mixes Free Spins (B) and Free Bets (F) instead of being all B.
const B_LABELS = SCRATCH_PRIZES.filter((p) => p.kind === 'free_spins').map((p) => p.label);
const F_LABELS = SCRATCH_PRIZES.filter((p) => p.kind === 'freebet').map((p) => p.label);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// A filler from one family (B or F), not the won label and not already at 2; null if none left.
const pickFiller = (fam, counts, winLabel) => {
  const avail = (fam === 'F' ? F_LABELS : B_LABELS).filter((c) => c !== winLabel && (counts[c] || 0) < 2);
  return avail.length ? avail[randomInt(avail.length)] : null;
};
// The 8 straight lines of a 3×3 grid (rows, columns, diagonals): the winning trio must never sit on one of
// these, so it looks scattered (not "5 5 5" down a column) like a real scratch card.
const GRID_LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const isLine = (pos) => GRID_LINES.some((l) => l[0] === pos[0] && l[1] === pos[1] && l[2] === pos[2]);
// Three scattered positions (0–8) for the winning symbols — never forming a straight line.
function scatteredWinPositions() {
  let pos;
  do { pos = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]).slice(0, 3).sort((a, b) => a - b); } while (isLine(pos));
  return pos;
}
// A 3×3 grid of 9 symbols (match-3 lottery style): on a win the won label appears exactly 3 times (scattered,
// never in a line) and no other label reaches 3; on a loss no label appears 3 times. Filler labels are varied.
function scratchGrid(winLabel) {
  const grid = new Array(9).fill(null);
  const counts = {};
  if (winLabel) { for (const p of scatteredWinPositions()) grid[p] = winLabel; counts[winLabel] = 3; }
  // Fill the remaining cells alternating B/F families so both appear spread across the card (not all B).
  let fam = randomInt(2) ? 'F' : 'B';
  for (let i = 0; i < 9; i++) {
    if (grid[i] !== null) continue;
    let c = pickFiller(fam, counts, winLabel) || pickFiller(fam === 'F' ? 'B' : 'F', counts, winLabel);
    if (!c) { do { c = SCRATCH_LABELS[randomInt(SCRATCH_LABELS.length)]; } while (c === winLabel || (counts[c] || 0) >= 2); }
    counts[c] = (counts[c] || 0) + 1;
    grid[i] = c;
    fam = fam === 'F' ? 'B' : 'F';
  }
  return grid;
}
const DEFAULT_REWARDS = {
  wheel: { active: false, prizes: [] },
};
const json = (value, fallback = {}) => {
  try { return JSON.parse(value) ?? fallback; } catch { return fallback; }
};
const cents = (euros) => Math.round(Number(euros) * 100);
const roundResult = (prizes) => {
  const roll = randomInt(100);
  let total = 0;
  for (const prize of prizes) {
    total += prize.weight;
    if (roll < total) return { prize, roll };
  }
  return { prize: prizes.at(-1), roll };
};

// Day of week in Lisbon: Monday = 0 … Sunday = 6. Weekend = Saturday/Sunday.
function lisbonDow(now) {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date(now)).split('-').map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}
const isWeekendLisbon = (now) => lisbonDow(now) >= 5;

export function casinoRewardsConfig(db) {
  const saved = getSetting(db, 'casino.weeklyRewards', {}) || {};
  return {
    wheel: { ...DEFAULT_REWARDS.wheel, ...(saved.wheel || {}) },
    // testOnly: available only to administrators (preview before going live).
    testOnly: saved.testOnly === true,
    // weekdaysOnly: the scratch and wheel can only be played Monday to Friday (Lisbon); closed at weekends.
    weekdaysOnly: saved.weekdaysOnly === true,
  };
}

export function saveCasinoRewardsConfig(db, input) {
  const active = input?.wheel?.active === true;
  let prizes = input?.wheel?.prizes;
  if (typeof prizes === 'string') {
    try { prizes = JSON.parse(prizes); } catch { throw new HttpError(400, 'Os prémios da roleta têm de estar em JSON válido.'); }
  }
  if (!Array.isArray(prizes)) throw new HttpError(400, 'Indique a lista de prémios da roleta.');
  if (prizes.length > 12) throw new HttpError(400, 'A roleta pode ter no máximo 12 prémios.');
  const normalized = prizes.map((p) => {
    const type = String(p?.type || '');
    const name = String(p?.name || '').trim().slice(0, 80);
    const weight = Number(p?.weight);
    const amountCents = Number(p?.amountCents || 0);
    if (!['free_spins', 'freebet', 'scratch', 'none'].includes(type) || !name
      || !Number.isInteger(weight) || weight < 1 || weight > 100) {
      throw new HttpError(400, 'Cada prémio precisa de tipo, nome e peso inteiro entre 1 e 100.');
    }
    const noValue = type === 'scratch' || type === 'none'; // 'none' is a losing segment: no prize
    const min = type === 'free_spins' ? 10 : 100; // Free Spins from €0,10 (one spin); Free Bets from €1
    if (!noValue && (!Number.isInteger(amountCents) || amountCents < min || amountCents > 100_000)) {
      throw new HttpError(400, 'Free Spins precisam de pelo menos €0,10 e Free Bets de €1 (até €1.000).');
    }
    return { type, name, weight, amountCents: noValue ? 0 : amountCents };
  });
  if (active && (!normalized.length || normalized.reduce((n, p) => n + p.weight, 0) !== 100)) {
    throw new HttpError(400, 'Para ativar a roleta, os pesos dos prémios têm de somar 100%.');
  }
  // A free-spins prize is paid in whole spins, so its value must be a multiple of the spin value (€0,10/€0,20),
  // or the player's spin would fail at claim time. Reject it here instead.
  const spinCents = cents(promoConfig(db).casinoFs?.spinValue || 0.1);
  for (const p of normalized) {
    if (p.type === 'free_spins' && (spinCents <= 0 || p.amountCents % spinCents !== 0)) {
      throw new HttpError(400, `Os prémios de Free Spins têm de ser múltiplos do valor da rodada (€${(spinCents / 100).toFixed(2)}).`);
    }
  }
  const prev = getSetting(db, 'casino.weeklyRewards', {}) || {};
  const testOnly = input?.testOnly !== undefined ? input.testOnly === true : prev.testOnly === true;
  const weekdaysOnly = input?.weekdaysOnly !== undefined ? input.weekdaysOnly === true : prev.weekdaysOnly === true;
  const next = { wheel: { active: active && normalized.length > 0, prizes: normalized }, testOnly, weekdaysOnly };
  setSetting(db, 'casino.weeklyRewards', next);
  return next;
}

/**
 * Once: turns the weekly "Giro da sorte" wheel on with a balanced prize table (weights total 100), unless an
 * admin has already configured prizes. Free-spins values are multiples of €0,10 so they always grant. The
 * admin may change the table or switch it off afterwards.
 */
export function seedWheelRewards2026(db) {
  if (getSetting(db, 'casino.wheelSeeded2026', null)) return false;
  const current = getSetting(db, 'casino.weeklyRewards', null);
  if (current?.wheel?.prizes?.length) { setSetting(db, 'casino.wheelSeeded2026', nowIso()); return false; }
  saveCasinoRewardsConfig(db, { wheel: { active: true, prizes: [
    { type: 'free_spins', name: '20 Free Spins', amountCents: 200, weight: 40 },
    { type: 'free_spins', name: '50 Free Spins', amountCents: 500, weight: 30 },
    { type: 'scratch', name: 'Raspadinha extra', weight: 20 },
    { type: 'freebet', name: 'Free Bet €10', amountCents: 1000, weight: 8 },
    { type: 'free_spins', name: '100 Free Spins', amountCents: 1000, weight: 2 },
  ] } });
  setSetting(db, 'casino.wheelSeeded2026', nowIso());
  return true;
}

/**
 * Once: sets the wheel prizes to Free Spins (5, 10, 15, 20) with 5 and 10 the most likely, so the slices are
 * sized to their real chance. Only when the wheel still holds the first seeded table (never over an admin edit).
 */
export function wheelPrizes5And10First(db) {
  if (getSetting(db, 'casino.wheelPrizesV2', null)) return false;
  saveCasinoRewardsConfig(db, { wheel: { active: true, prizes: [
    { type: 'free_spins', name: '5 Free Spins', amountCents: 50, weight: 40 },
    { type: 'free_spins', name: '10 Free Spins', amountCents: 100, weight: 30 },
    { type: 'free_spins', name: '15 Free Spins', amountCents: 150, weight: 18 },
    { type: 'free_spins', name: '20 Free Spins', amountCents: 200, weight: 12 },
  ] } });
  setSetting(db, 'casino.wheelPrizesV2', nowIso());
  return true;
}

/**
 * Once: adds a "no prize" segment to the wheel (the player can land on it and win nothing), keeping 5 and 10
 * Free Spins the most likely. Only while the wheel still holds the V2 table, so an admin's own edit is kept.
 */
export function wheelAddNoPrize(db) {
  if (getSetting(db, 'casino.wheelPrizesV3', null)) return false;
  saveCasinoRewardsConfig(db, { wheel: { active: true, prizes: [
    { type: 'free_spins', name: '5 Free Spins', amountCents: 50, weight: 35 },
    { type: 'free_spins', name: '10 Free Spins', amountCents: 100, weight: 25 },
    { type: 'none', name: 'Sem prémio', weight: 20 },
    { type: 'free_spins', name: '15 Free Spins', amountCents: 150, weight: 12 },
    { type: 'free_spins', name: '20 Free Spins', amountCents: 200, weight: 8 },
  ] } });
  setSetting(db, 'casino.wheelPrizesV3', nowIso());
  return true;
}

/**
 * Once: the wheel prizes become 5/10/15/20/25 Free Spins plus a "no prize" segment, with the small amounts far
 * more likely (25 the rarest). Only while the wheel still holds the V3 table, so an admin's own edit is kept.
 */
export function wheelPrizesRodadas(db) {
  if (getSetting(db, 'casino.wheelPrizesV4', null)) return false;
  saveCasinoRewardsConfig(db, { wheel: { active: true, prizes: [
    { type: 'free_spins', name: '5 Free Spins', amountCents: 50, weight: 35 },
    { type: 'free_spins', name: '10 Free Spins', amountCents: 100, weight: 24 },
    { type: 'none', name: 'Sem prémio', weight: 18 },
    { type: 'free_spins', name: '15 Free Spins', amountCents: 150, weight: 12 },
    { type: 'free_spins', name: '20 Free Spins', amountCents: 200, weight: 7 },
    { type: 'free_spins', name: '25 Free Spins', amountCents: 250, weight: 4 },
  ] } });
  setSetting(db, 'casino.wheelPrizesV4', nowIso());
  return true;
}

/** Once: ends the preview — the weekly scratch and wheel open to all eligible players (testOnly off). */
export function rewardsGoLive2026(db) {
  if (getSetting(db, 'casino.rewardsLive2026', null)) return false;
  const saved = getSetting(db, 'casino.weeklyRewards', {}) || {};
  setSetting(db, 'casino.weeklyRewards', { ...saved, testOnly: false });
  setSetting(db, 'casino.rewardsLive2026', nowIso());
  return true;
}

/** Once: restricts the weekly scratch and wheel to weekdays (Monday–Friday, Lisbon); closed at weekends. */
export function rewardsWeekdaysOnly(db) {
  if (getSetting(db, 'casino.weekdaysOnly2026', null)) return false;
  const saved = getSetting(db, 'casino.weeklyRewards', {}) || {};
  setSetting(db, 'casino.weeklyRewards', { ...saved, weekdaysOnly: true });
  setSetting(db, 'casino.weekdaysOnly2026', nowIso());
  return true;
}

/** Once: puts the weekly scratch and wheel in preview (administrators only) so they can be tried before launch. */
export function rewardsAdminOnly2026(db) {
  if (getSetting(db, 'casino.rewardsTestOnly2026', null)) return false;
  const saved = getSetting(db, 'casino.weeklyRewards', {}) || {};
  setSetting(db, 'casino.weeklyRewards', { ...saved, testOnly: true });
  setSetting(db, 'casino.rewardsTestOnly2026', nowIso());
  return true;
}

function currentWeek(now) {
  return weekOf(Date.parse(now));
}

function weeklyDeposits(db, userId, week) {
  return db.prepare(`SELECT COALESCE(SUM(amount_cents), 0) AS total FROM transactions
    WHERE user_id = ? AND type = 'deposit' AND amount_cents > 0 AND created_at >= ? AND created_at < ?`)
    .get(userId, week.start, week.end).total;
}

/**
 * Deposits that count towards the weekly scratch/wheel thresholds: the player's very first (welcome) deposit
 * is excluded, so the welcome offer alone never unlocks them — a top-up beyond it is needed. From the second
 * week on the first deposit is in a past week, so every deposit of the week counts.
 */
function qualifyingWeeklyDeposits(db, userId, week) {
  let total = weeklyDeposits(db, userId, week);
  const first = db.prepare(`SELECT amount_cents, created_at FROM transactions
    WHERE user_id = ? AND type = 'deposit' AND amount_cents > 0 ORDER BY created_at, id LIMIT 1`).get(userId);
  if (first && first.created_at >= week.start && first.created_at < week.end) total -= first.amount_cents;
  return Math.max(0, total);
}

function userEligibility(db, userId) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) return { user: null, reason: 'conta inexistente' };
  return { user, reason: ineligible(db, user) };
}

function freeSpinConfig(db) {
  const cfg = promoConfig(db).casinoFs;
  const value = cents(cfg.spinValue);
  return cfg.active && value > 0 && Array.isArray(cfg.games) && cfg.games.length
    ? { cfg, value } : null;
}

function issueFreeSpins(db, userId, rewardCents, ref, detail, now) {
  const setup = freeSpinConfig(db);
  if (!setup) throw new HttpError(409, 'As Free Spins estão indisponíveis enquanto os jogos elegíveis não estiverem configurados.');
  if (rewardCents % setup.value !== 0) throw new HttpError(409, 'O valor deste prémio não pode ser convertido em Free Spins.');
  const { cfg, value } = setup;
  const spins = rewardCents / value;
  const games = cfg.games.map(Number);
  const bets = Object.fromEntries(games.map((id) => [id, cents(cfg.gameBets?.[id] ?? cfg.spinValue)]));
  const expiresAt = new Date(Date.parse(now) + Math.max(1, Number(cfg.validityDays) || 7) * DAY).toISOString();
  const result = db.prepare(`INSERT INTO casino_spins
    (user_id, ref, spins, spins_left, spin_value_cents, value_cents, balance_cents, games, game_bets,
      won_cents, deposit_cents, expires_at, created_at, conversion)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?)`)
    .run(userId, ref, spins, spins, value, rewardCents, rewardCents, JSON.stringify(games), JSON.stringify(bets),
      expiresAt, now, JSON.stringify({ type: 'none' }));
  const spinsId = Number(result.lastInsertRowid);
  ledger(db, { userId, type: 'free_spin_credit', amount: rewardCents, balanceAfter: rewardCents,
    description: `${spins} Free Spins de ${detail}`, ref: `fs:${spinsId}` });
  fsAudit(db, { spinsId, userId, action: 'grant', cents: rewardCents, spinsLeft: spins, detail });
  return { spinsId, spins, spinValueCents: value, amountCents: rewardCents };
}

function rewardRow(db, userId, kind, weekKey) {
  const row = db.prepare('SELECT * FROM casino_weekly_rewards WHERE user_id = ? AND kind = ? AND period = ?')
    .get(userId, kind, weekKey);
  if (!row) return null;
  return { ...row, details: json(row.details_json) };
}

function saveReward(db, { userId, kind, weekKey, depositsCents, type, amountCents = 0, weight, roll, status = 'revealed', details = {} }) {
  const result = db.prepare(`INSERT OR IGNORE INTO casino_weekly_rewards
    (user_id, kind, period, deposits_cents, reward_type, reward_cents, weight, roll, status, details_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(userId, kind, weekKey, depositsCents, type, amountCents, weight, roll, status, JSON.stringify(details), nowIso());
  return result.changes ? rewardRow(db, userId, kind, weekKey) : rewardRow(db, userId, kind, weekKey);
}

function exposeReward(row) {
  if (!row) return null;
  return {
    id: row.id, kind: row.kind, status: row.status, type: row.reward_type,
    amountCents: row.reward_cents, details: row.details,
  };
}

function scratchPrize(db, userId, week, depositsCents, kind = 'scratch') {
  const existing = rewardRow(db, userId, kind, week.key);
  if (existing && existing.status !== 'issued') return exposeReward(existing);
  const { prize, roll } = roundResult(SCRATCH_PRIZES);
  const now = nowIso();
  const ref = `casino-${kind}:${userId}:${week.key}`;
  const win = !prize.lose;
  const prizeKind = win ? (prize.kind === 'freebet' ? 'freebet' : 'free_spins') : 'none';
  const panels = scratchGrid(win ? prize.label : null); // 9 cells: exactly 3 equal on a win, no triple on a loss
  let type, amountCents, details, grantDesc;
  if (prizeKind === 'free_spins') {
    const spins = issueFreeSpins(db, userId, prize.amountCents, ref, `raspadinha semanal ${week.key}`, now);
    type = 'free_spins'; amountCents = prize.amountCents;
    details = { roll, panels, label: prize.label, spinsId: spins.spinsId, spins: spins.spins, spinValueCents: spins.spinValueCents };
    grantDesc = `${spins.spins} Free Spins`;
  } else if (prizeKind === 'freebet') {
    const fb = grantFreebet(db, userId, { amountCents: prize.amountCents, source: 'casino_scratch', ref, validityDays: 7, minOdds: 1.5, now, description: `Raspadinha ${week.key}` });
    type = 'freebet'; amountCents = prize.amountCents;
    details = { roll, panels, label: prize.label, freebetId: fb ? fb.id : null };
    grantDesc = `Free Bet €${(prize.amountCents / 100).toFixed(2)}`;
  } else {
    type = 'none'; amountCents = 0;
    details = { roll, panels, lose: true };
    grantDesc = 'sem prémio';
  }
  if (existing?.status === 'issued') {
    db.prepare(`UPDATE casino_weekly_rewards SET deposits_cents = ?, reward_type = ?,
      reward_cents = ?, weight = ?, roll = ?, status = 'revealed', details_json = ?, created_at = ?
      WHERE id = ? AND status = 'issued'`)
      .run(depositsCents, type, amountCents, prize.weight, roll, JSON.stringify(details), now, existing.id);
    return exposeReward(rewardRow(db, userId, kind, week.key));
  }
  const saved = saveReward(db, { userId, kind, weekKey: week.key, depositsCents, type, amountCents, weight: prize.weight, roll, details });
  log(db, userId, kind === 'scratch' ? 'casinoScratch' : 'casinoWheelScratch', ref, win ? 'granted' : 'lost',
    `${grantDesc}; peso ${prize.weight}/100; sorteio ${roll}`);
  return exposeReward(saved);
}

export function casinoRewardSummary(db, userId, now = nowIso()) {
  const week = currentWeek(now);
  // The welcome deposit does not count towards the weekly scratch/wheel (see qualifyingWeeklyDeposits).
  const deposited = qualifyingWeeklyDeposits(db, userId, week);
  const { user, reason } = userEligibility(db, userId);
  if (!user) throw new HttpError(404, 'Conta inexistente.');
  const hasDeposit = !firstDeposit(db, userId);
  const prefs = json(user.prefs);
  const cfg = promoConfig(db).casinoFs;
  const canIssueSpins = !!freeSpinConfig(db);
  const firstOffer = casinoOffer(db, userId, 2000);
  const firstReason = reason || firstOffer.reason || (!cfg.active ? 'campanha indisponível' : !canIssueSpins ? 'jogos elegíveis em configuração' : null);
  const spinsInProgress = !!activeSpins(db, userId);
  const scratchRow = rewardRow(db, userId, 'scratch', week.key);
  const wheelRow = rewardRow(db, userId, 'wheel', week.key);
  const wheelScratch = rewardRow(db, userId, 'wheel_scratch', week.key);
  const rewards = casinoRewardsConfig(db);
  const wheelConfigured = rewards.wheel.active && rewards.wheel.prizes.reduce((n, p) => n + p.weight, 0) === 100;
  // While in preview, the scratch and wheel are available only to administrators.
  const testBlocked = rewards.testOnly && user.role !== 'admin' ? 'promoção em pré-lançamento (brevemente disponível)' : null;
  // In preview an administrator may try them without the weekly deposit (so they can be checked on the site).
  const adminPreview = rewards.testOnly && user.role === 'admin';
  // Weekday-only: closed at weekends (Lisbon). An administrator in preview can still test on any day.
  const closedToday = rewards.weekdaysOnly && !adminPreview && isWeekendLisbon(now) ? 'disponível de segunda a sexta' : null;
  const scratchMet = adminPreview || deposited >= 1000;
  const wheelMet = adminPreview || deposited >= 1500;
  const wheelReason = reason || testBlocked || closedToday || (!wheelConfigured ? 'prémios e probabilidades em configuração' : null);
  return {
    week: week.key,
    weeklyDepositCents: deposited,
    firstDeposit: {
      eligible: !hasDeposit && !firstReason,
      hasDeposited: hasDeposit,
      signupAccepted: prefs.welcomeBonusAcceptedAtSignup === true,
      reason: hasDeposit ? 'primeiro depósito já realizado' : firstReason,
    },
    scratch: {
      thresholdCents: 1000, used: !!scratchRow, eligible: scratchMet && !scratchRow && !reason && !testBlocked && !closedToday && canIssueSpins && !spinsInProgress,
      reason: scratchRow ? 'já utilizada esta semana' : closedToday || testBlocked || (!scratchMet ? 'depósito semanal mínimo de €10' : reason || (!canIssueSpins ? 'jogos elegíveis em configuração' : spinsInProgress ? 'termine primeiro as Free Spins ativas' : null)),
      reward: exposeReward(scratchRow),
    },
    wheel: {
      thresholdCents: 1500, configured: wheelConfigured, used: !!wheelRow,
      eligible: wheelMet && !wheelRow && !wheelReason && !spinsInProgress,
      reason: wheelRow ? 'já utilizado esta semana' : !wheelMet ? 'depósito semanal mínimo de €15' : wheelReason || (spinsInProgress ? 'termine primeiro as Free Spins ativas' : null),
      reward: exposeReward(wheelRow),
      // The prizes to draw the real segments; the weight sizes each slice to its chance on the wheel.
      display: wheelConfigured ? rewards.wheel.prizes.map((p) => ({ name: p.name, type: p.type, amountCents: p.amountCents, weight: p.weight })) : [],
      scratchAvailable: wheelScratch?.status === 'issued',
      scratchReward: exposeReward(wheelScratch),
    },
  };
}

export function scratchWeekly(db, userId, { now = nowIso(), source = 'weekly' } = {}) {
  const week = currentWeek(now);
  const { user, reason } = userEligibility(db, userId);
  if (!user) throw new HttpError(404, 'Conta inexistente.');
  if (reason) throw new HttpError(403, `Não elegível: ${reason}.`);
  const cfg = casinoRewardsConfig(db);
  const adminPreview = cfg.testOnly && user.role === 'admin';
  if (cfg.testOnly && user.role !== 'admin') throw new HttpError(403, 'Promoção em pré-lançamento. Brevemente disponível.');
  if (cfg.weekdaysOnly && !adminPreview && isWeekendLisbon(now)) throw new HttpError(409, 'Disponível de segunda a sexta. Volta num dia útil.');
  const kind = source === 'wheel' ? 'wheel_scratch' : 'scratch';
  const existing = rewardRow(db, userId, kind, week.key);
  if (existing?.status === 'revealed') return exposeReward(existing);
  if (activeSpins(db, userId)) throw new HttpError(409, 'Termine primeiro as Free Spins ativas.');
  const deposited = qualifyingWeeklyDeposits(db, userId, week);
  if (kind === 'wheel_scratch') {
    if (!existing || existing.status !== 'issued') throw new HttpError(409, 'Não há raspadinha da roleta disponível.');
  } else {
    if (!adminPreview && deposited < 1000) throw new HttpError(409, 'Deposite pelo menos €10 nesta semana para desbloquear a raspadinha.');
    if (existing) return exposeReward(existing);
  }
  return scratchPrize(db, userId, week, deposited, kind);
}

export function spinWeeklyWheel(db, userId, now = nowIso()) {
  const week = currentWeek(now);
  const existing = rewardRow(db, userId, 'wheel', week.key);
  if (existing) return exposeReward(existing);
  const { user, reason } = userEligibility(db, userId);
  if (!user) throw new HttpError(404, 'Conta inexistente.');
  if (reason) throw new HttpError(403, `Não elegível: ${reason}.`);
  const cfg = casinoRewardsConfig(db);
  const adminPreview = cfg.testOnly && user.role === 'admin';
  if (cfg.testOnly && user.role !== 'admin') throw new HttpError(403, 'Promoção em pré-lançamento. Brevemente disponível.');
  if (cfg.weekdaysOnly && !adminPreview && isWeekendLisbon(now)) throw new HttpError(409, 'Disponível de segunda a sexta. Volta num dia útil.');
  if (activeSpins(db, userId)) throw new HttpError(409, 'Termine primeiro as Free Spins ativas.');
  const deposited = qualifyingWeeklyDeposits(db, userId, week);
  if (!adminPreview && deposited < 1500) throw new HttpError(409, 'Deposite pelo menos €15 nesta semana para desbloquear o giro.');
  const config = casinoRewardsConfig(db).wheel;
  if (!config.active || !config.prizes.length || config.prizes.reduce((n, p) => n + p.weight, 0) !== 100) {
    throw new HttpError(409, 'Os prémios da roleta ainda estão em configuração.');
  }
  const { prize, roll } = roundResult(config.prizes);
  const details = { roll, prizes: config.prizes, name: prize.name };
  const saved = saveReward(db, { userId, kind: 'wheel', weekKey: week.key, depositsCents: deposited,
    type: prize.type, amountCents: prize.amountCents, weight: prize.weight, roll,
    status: 'revealed', details });
  if (prize.type === 'free_spins') {
    details.grant = issueFreeSpins(db, userId, prize.amountCents, `casino-wheel:${userId}:${week.key}`, prize.name, now);
  } else if (prize.type === 'freebet') {
    const fb = grantFreebet(db, userId, { amountCents: prize.amountCents, source: 'casino_wheel',
      ref: `casino-wheel:${userId}:${week.key}`, validityDays: 7, minOdds: 1.5, now, description: prize.name });
    details.grant = fb ? { freebetId: fb.id, amountCents: prize.amountCents } : null;
  } else if (prize.type === 'scratch') {
    saveReward(db, { userId, kind: 'wheel_scratch', weekKey: week.key, depositsCents: deposited,
      type: 'scratch', weight: prize.weight, roll, status: 'issued', details: { source: 'wheel', name: prize.name } });
    details.scratchAvailable = true;
  } // type 'none' grants nothing — a losing segment (the player used the week's spin and won no prize)
  db.prepare('UPDATE casino_weekly_rewards SET details_json = ? WHERE id = ?').run(JSON.stringify(details), saved.id);
  log(db, userId, 'casinoWheel', `casino-wheel:${userId}:${week.key}`, 'granted', `${prize.type}:${prize.amountCents}; peso ${prize.weight}/100; sorteio ${roll}`);
  return exposeReward(rewardRow(db, userId, 'wheel', week.key));
}

/**
 * Preview only: clears this week's scratch/wheel for one user and removes the free-spin batches and unused
 * free bets those tests granted, so an administrator can play them again. Available only while testOnly is on,
 * and meant for the admin's own account. The promo_ledger audit trail is left untouched.
 */
export function resetWeeklyRewardTest(db, userId, now = nowIso()) {
  if (!casinoRewardsConfig(db).testOnly) throw new HttpError(409, 'A reposição de teste só existe no modo pré-lançamento.');
  const week = currentWeek(now);
  const refs = [`casino-scratch:${userId}:${week.key}`, `casino-wheel:${userId}:${week.key}`, `casino-wheel_scratch:${userId}:${week.key}`];
  const ph = refs.map(() => '?').join(', ');
  const spins = db.prepare(`DELETE FROM casino_spins WHERE user_id = ? AND ref IN (${ph})`).run(userId, ...refs).changes;
  const freebets = db.prepare(`UPDATE freebets SET status = 'cancelled' WHERE user_id = ? AND ref IN (${ph}) AND status = 'active' AND bet_id IS NULL`).run(userId, ...refs).changes;
  const rewards = db.prepare('DELETE FROM casino_weekly_rewards WHERE user_id = ? AND period = ?').run(userId, week.key).changes;
  log(db, userId, 'casinoRewardReset', `reset:${userId}:${week.key}`, 'done', `spins ${spins}; free bets ${freebets}; recompensas ${rewards}`);
  return { week: week.key, spinsRemoved: spins, freebetsCancelled: freebets, rewardsCleared: rewards };
}
