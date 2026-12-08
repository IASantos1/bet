// The VIP programme ("Descubra os seus bónus"): six tiers (Bronze → Titânio) of five levels each
// (I–V), climbed with XP — 1 XP per euro of real money wagered (casino and sports) since the
// programme started. Its rewards are paid in real money, each a share of the "eligible house
// margin": the theoretical margin of what was wagered (casino 3%, sports 5%, see VIP_DEFAULTS):
//   levelup  reaching a level pays its % of the margin of the XP that level took
//            (e.g. Bronze II: 3% of the margin of the 1 000 XP from Bronze I);
//   instant  the instant rakeback: half the tier's "reembolso" % of the margin of every bet,
//            gathered until the player takes it (whenever they like);
//   daily    the daily refund: the other half, of yesterday's margin (Lisbon), taken today.
// Nothing is stored about the climb itself: XP and margins are read from the bets and the casino
// moves; only what was paid is kept (vip_claims), each reward once (its ref is unique).
import { getSetting, setSetting, nowIso, tx } from './db.js';
import { postTransaction } from './wallet.js';
import { HttpError } from './security.js';

export const VIP_DEFAULTS = { casinoEdge: 3, sportsEdge: 5, xpPerEuro: 1 };
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
// Each tier: its "reembolso" % (of the margin) and its five levels [XP, level-up bonus %].
export const VIP_TIERS = [
  { key: 'bronze', name: 'Bronze', rakeback: 10, levels: [[0, 3], [1_000, 3], [3_000, 4], [6_000, 4], [10_000, 4]] },
  { key: 'prata', name: 'Prata', rakeback: 11.5, levels: [[15_000, 4], [20_000, 5], [30_000, 5], [45_000, 5], [70_000, 5]] },
  { key: 'ouro', name: 'Ouro', rakeback: 13, levels: [[100_000, 6], [130_000, 6], [170_000, 6], [220_000, 7], [260_000, 7]] },
  { key: 'platina', name: 'Platina', rakeback: 15.5, levels: [[300_000, 7], [400_000, 7], [550_000, 8], [700_000, 8], [850_000, 8]] },
  { key: 'diamante', name: 'Diamante', rakeback: 18, levels: [[1_000_000, 9], [2_500_000, 9], [5_000_000, 9], [9_000_000, 10], [14_000_000, 10]] },
  { key: 'titanio', name: 'Titânio', rakeback: 20, levels: [[20_000_000, 10], [25_000_000, 10], [35_000_000, 10], [50_000_000, 10], [75_000_000, 10]] },
];
/** Every level in order: { i, tier, tierName, name, xp, pct, rakeback }. */
export const VIP_LEVELS = VIP_TIERS.flatMap((t) => t.levels.map(([xp, pct], k) => ({ tier: t.key, tierName: t.name, name: `${t.name} ${ROMAN[k]}`, roman: ROMAN[k], xp, pct, rakeback: t.rakeback })))
  .map((l, i) => ({ ...l, i }));

const TZ = 'Europe/Lisbon';
const dayKey = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(ms));
// Minutes Lisbon is ahead of UTC at that instant (0 or 60).
const tzOffsetMin = (ms) => {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(ms));
  const g = (t) => Number(p.find((x) => x.type === t).value);
  return Math.round((Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute')) - Math.floor(ms / 60_000) * 60_000) / 60_000);
};
/** The UTC instant a Lisbon day ('2026-12-08') starts. */
export const dayStartMs = (key) => { const guess = Date.parse(`${key}T00:00:00Z`); return guess - tzOffsetMin(guess) * 60_000; };

/** The programme's settings: the margins and, set once on first use, when XP starts counting. */
export function vipConfig(db) {
  const saved = getSetting(db, 'vip.config', {}) || {};
  let since = getSetting(db, 'vip.since', null);
  if (!since) { since = nowIso(); setSetting(db, 'vip.since', since); }
  return { ...VIP_DEFAULTS, ...saved, since };
}

/** Real money wagered between two instants (ISO): { casino, sports } in cents. */
export function wagered(db, userId, from, to) {
  const c = db.prepare(`SELECT
      COALESCE(SUM(CASE WHEN amount_cents < 0 THEN -amount_cents ELSE 0 END), 0) AS bets,
      COALESCE(SUM(CASE WHEN amount_cents > 0 AND (type LIKE '%rollback%' OR type LIKE '%refund%' OR type LIKE '%cancel%') THEN amount_cents ELSE 0 END), 0) AS back
    FROM casino_moves WHERE user_id = ? AND spins_id IS NULL AND created_at >= ? AND created_at < ?`).get(userId, from, to);
  const s = db.prepare(`SELECT COALESCE(SUM(MAX(0, COALESCE(real_stake_cents, stake_cents - bonus_stake_cents - freebet_stake_cents))), 0) AS stake
    FROM bets WHERE user_id = ? AND status <> 'void' AND created_at >= ? AND created_at < ?`).get(userId, from, to);
  return { casino: Math.max(0, c.bets - c.back), sports: s.stake };
}
/** The eligible house margin of those wagers, in cents (fractional). */
export const marginOf = (w, cfg) => (w.casino * cfg.casinoEdge + w.sports * cfg.sportsEdge) / 100;

/** The level reached with `xp`. */
export const levelOf = (xp) => VIP_LEVELS.filter((l) => xp >= l.xp).at(-1);

/**
 * The player's VIP state: XP, level, progress, the next levels and the rewards to take now.
 * `now` in ms.
 */
export function vipState(db, user, now = Date.now()) {
  const cfg = vipConfig(db);
  const nowI = new Date(now).toISOString();
  const all = wagered(db, user.id, cfg.since, nowI);
  const total = all.casino + all.sports;
  const margin = marginOf(all, cfg);
  const xp = Math.floor((total / 100) * cfg.xpPerEuro);
  const level = levelOf(xp);
  const next = VIP_LEVELS[level.i + 1] || null;
  const progress = next ? Math.min(100, Math.max(0, Math.floor(((xp - level.xp) / (next.xp - level.xp)) * 100))) : 100;
  // The player's own mix of casino and sports: margin per euro wagered (the house's blend when nothing yet).
  const edge = total > 0 ? margin / total : cfg.casinoEdge / 100;
  const claims = db.prepare('SELECT kind, ref, amount_cents, base_cents FROM vip_claims WHERE user_id = ?').all(user.id);
  const claimed = new Set(claims.map((c) => c.ref));
  // Level-up bonuses: every level reached since the start, not yet taken.
  const levelUps = VIP_LEVELS.slice(1, level.i + 1).map((l) => {
    const prev = VIP_LEVELS[l.i - 1];
    const cents = Math.floor((l.pct / 100) * ((l.xp - prev.xp) / cfg.xpPerEuro) * 100 * edge);
    return { level: l.name, i: l.i, ref: `vip:lvl:${user.id}:${l.i}`, cents };
  }).filter((x) => !claimed.has(x.ref) && x.cents > 0);
  // Instant rakeback: half the tier's % of the margin not yet taken.
  const usedBase = claims.filter((c) => c.kind === 'instant').reduce((a, c) => a + c.base_cents, 0);
  const instantBase = Math.max(0, Math.floor(margin) - usedBase);
  const instant = Math.floor(instantBase * (level.rakeback / 2) / 100);
  // Daily refund: the other half, of yesterday's margin (Lisbon), taken today.
  const today = dayKey(now);
  const yesterdayStart = dayStartMs(dayKey(dayStartMs(today) - 12 * 3600_000));
  const yFrom = new Date(Math.max(yesterdayStart, Date.parse(cfg.since))).toISOString();
  const yTo = new Date(dayStartMs(today)).toISOString();
  const yMargin = yFrom < yTo ? marginOf(wagered(db, user.id, yFrom, yTo), cfg) : 0;
  const dailyRef = `vip:daily:${user.id}:${today}`;
  const dailyTaken = claimed.has(dailyRef);
  const daily = dailyTaken ? 0 : Math.floor(yMargin * (level.rakeback / 2) / 100);
  return {
    xp, level, next, progress, toNext: next ? next.xp - xp : 0,
    levelUps, levelUpCents: levelUps.reduce((a, x) => a + x.cents, 0),
    instant: { cents: instant, base: instantBase },
    daily: { cents: daily, taken: dailyTaken, ref: dailyRef, until: new Date(dayStartMs(dayKey(dayStartMs(today) + 36 * 3600_000))).toISOString() },
    paidCents: claims.reduce((a, c) => a + c.amount_cents, 0),
    config: { casinoEdge: cfg.casinoEdge, sportsEdge: cfg.sportsEdge, xpPerEuro: cfg.xpPerEuro, since: cfg.since },
  };
}

const money = (c) => `€${(c / 100).toFixed(2).replace('.', ',')}`;

/**
 * Pays rewards now: kind 'levelup' (every level-up bonus waiting), 'instant', 'daily' or 'all'.
 * Real money, each once. → { paidCents, items: [{ kind, cents }] }
 */
export function claimVip(db, user, kind, now = Date.now()) {
  if (!['levelup', 'instant', 'daily', 'all'].includes(kind)) throw new HttpError(400, 'Recompensa inválida.');
  return tx(db, () => {
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    if (!u) throw new HttpError(404, 'Utilizador não encontrado.');
    if (u.banned_at) throw new HttpError(403, 'Conta suspensa.');
    if (u.excluded_until && u.excluded_until > nowIso()) throw new HttpError(403, 'A sua conta está em autoexclusão.');
    const st = vipState(db, u, now);
    const items = [];
    const at = new Date(now).toISOString();
    const pay = (k, ref, cents, base, label) => {
      if (cents <= 0) return;
      db.prepare('INSERT INTO vip_claims (user_id, kind, ref, amount_cents, base_cents, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(u.id, k, ref, cents, base, at);
      postTransaction(db, u.id, cents, 'vip_reward', `${label} · ${money(cents)}`, ref);
      items.push({ kind: k, cents });
    };
    if (kind === 'levelup' || kind === 'all') for (const l of st.levelUps) pay('levelup', l.ref, l.cents, 0, `VIP: bónus de subida para ${l.level}`);
    if (kind === 'instant' || kind === 'all') pay('instant', `vip:instant:${u.id}:${at}`, st.instant.cents, st.instant.base, 'VIP: rakeback imediato');
    if (kind === 'daily' || kind === 'all') pay('daily', st.daily.ref, st.daily.cents, 0, 'VIP: reembolso diário');
    if (!items.length) throw new HttpError(409, 'Não há recompensas para recolher de momento.');
    return { paidCents: items.reduce((a, x) => a + x.cents, 0), items };
  });
}

