// "Corridas de apostas": daily, weekly and monthly races (Lisbon time). Every euro of real money
// wagered in the period (casino and sports; free bets, bonus money and voids aside) is a point; the
// first places win the prizes the operator publishes (setting 'races': the prize of each place, in
// euros). A race with no prizes is not on ("Nenhuma corrida … disponível"). When a period ends its
// prizes are paid in real money (settleRaces), each place once (race_prizes, unique per race/period/place).
import { getSetting, setSetting, nowIso, tx } from './db.js';
import { postTransaction } from './wallet.js';
import { dayStartMs } from './vip.js';

export const RACES = { daily: 'Corrida diária', weekly: 'Corrida semanal', monthly: 'Corrida mensal' };
const TZ = 'Europe/Lisbon';
const dayKey = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(ms));
const addDays = (key, n) => { const d = new Date(`${key}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** The race's period holding `now`: { key, from, to } (ISO; weeks Monday to Sunday). */
export function periodOf(kind, now = Date.now()) {
  const today = dayKey(now);
  let start; let end;
  if (kind === 'daily') { start = today; end = addDays(today, 1); }
  else if (kind === 'weekly') {
    const dow = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7; // Monday 0
    start = addDays(today, -dow); end = addDays(start, 7);
  } else {
    start = `${today.slice(0, 7)}-01`;
    const [y, m] = today.split('-').map(Number);
    end = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`;
  }
  const key = kind === 'daily' ? start : kind === 'weekly' ? `${start}W` : start.slice(0, 7);
  return { key, from: new Date(dayStartMs(start)).toISOString(), to: new Date(dayStartMs(end)).toISOString() };
}

/** The races' prizes: { daily: [€ 1st, € 2nd …], weekly: […], monthly: […] } (empty = no race). */
export function racesConfig(db) {
  const c = getSetting(db, 'races', {}) || {};
  const clean = (list) => (Array.isArray(list) ? list.map(Number).filter((v) => Number.isFinite(v) && v > 0).map((v) => Math.round(v * 100) / 100).slice(0, 50) : []);
  return { daily: clean(c.daily), weekly: clean(c.weekly), monthly: clean(c.monthly) };
}
export function saveRacesConfig(db, body = {}) {
  const parse = (v) => (Array.isArray(v) ? v : String(v || '').split(/[,;\s]+/)).map((x) => Number(String(x).replace(',', '.'))).filter((x) => Number.isFinite(x) && x > 0);
  const cfg = { daily: parse(body.daily), weekly: parse(body.weekly), monthly: parse(body.monthly) };
  setSetting(db, 'races', cfg);
  // When each race went on: its periods are paid from then on (one switched off forgets it).
  for (const kind of Object.keys(RACES)) {
    const key = `races.since.${kind}`;
    if (cfg[kind].length && !getSetting(db, key, null)) setSetting(db, key, nowIso());
    if (!cfg[kind].length) setSetting(db, key, null);
  }
  return racesConfig(db);
}

/** A name on the board: the first name's first letters and its last ("Ru***i"); never the full name. */
export const maskName = (name) => {
  const w = String(name || '').trim().split(/\s+/)[0] || 'Jogador';
  return w.length <= 2 ? `${w[0]}***` : `${w.slice(0, 2)}***${w.slice(-1)}`;
};

/** Every player with points in [from, to): [{ pos, userId, name, points }], most first. */
export function standings(db, from, to) {
  const rows = db.prepare(`WITH c AS (
      SELECT user_id, SUM(CASE WHEN amount_cents < 0 THEN -amount_cents ELSE 0 END)
        - SUM(CASE WHEN amount_cents > 0 AND (type LIKE '%rollback%' OR type LIKE '%refund%' OR type LIKE '%cancel%') THEN amount_cents ELSE 0 END) AS w
      FROM casino_moves WHERE spins_id IS NULL AND created_at >= ? AND created_at < ? GROUP BY user_id
    ), s AS (
      SELECT user_id, SUM(MAX(0, COALESCE(real_stake_cents, stake_cents - bonus_stake_cents - freebet_stake_cents))) AS w
      FROM bets WHERE status <> 'void' AND created_at >= ? AND created_at < ? GROUP BY user_id
    ), t AS (SELECT user_id, SUM(w) AS w FROM (SELECT user_id, w FROM c UNION ALL SELECT user_id, w FROM s) GROUP BY user_id)
    SELECT t.user_id, t.w, u.name FROM t JOIN users u ON u.id = t.user_id
    WHERE t.w >= 100 AND u.role <> 'admin' AND u.banned_at IS NULL ORDER BY t.w DESC, t.user_id`).all(from, to, from, to);
  return rows.map((r, i) => ({ pos: i + 1, userId: r.user_id, name: maskName(r.name), points: Math.floor(r.w / 100) }));
}

/** One race now, for the page: its prizes, end, top places (with their prize) and the player's own place. */
export function raceView(db, kind, user = null, now = Date.now(), size = 20) {
  if (!RACES[kind]) kind = 'weekly';
  const prizes = racesConfig(db)[kind];
  const p = periodOf(kind, now);
  const list = standings(db, p.from, p.to);
  const mine = user ? list.find((r) => r.userId === user.id) : null;
  return {
    kind, name: RACES[kind], period: p.key, startsAt: p.from, endsAt: p.to, active: prizes.length > 0,
    prize: Math.round(prizes.reduce((a, v) => a + v, 0) * 100) / 100, payouts: prizes.map((amount, i) => ({ pos: i + 1, amount })),
    players: list.length,
    top: list.slice(0, Math.max(size, prizes.length)).map((r) => ({ pos: r.pos, name: r.name, points: r.points, prize: prizes[r.pos - 1] || 0, me: !!user && r.userId === user.id })),
    me: user ? { pos: mine?.pos || null, points: mine?.points || 0, prize: mine ? prizes[mine.pos - 1] || 0 : 0 } : null,
  };
}

/**
 * Pays the races whose period has ended (the last one of each kind, once): each place on the published
 * prizes gets its prize in real money. → number of prizes paid.
 */
export function settleRaces(db, now = Date.now()) {
  const cfg = racesConfig(db);
  let paid = 0;
  for (const kind of Object.keys(RACES)) {
    const prizes = cfg[kind];
    if (!prizes.length) continue;
    // The period that has just ended: the one holding the instant a second before this one began.
    const cur = periodOf(kind, now);
    const last = periodOf(kind, Date.parse(cur.from) - 1000);
    // Only races that were on: the period must have ended after the prizes were published.
    const since = getSetting(db, `races.since.${kind}`, null);
    if (!since) { setSetting(db, `races.since.${kind}`, nowIso()); continue; }
    if (Date.parse(last.to) <= Date.parse(since)) continue;
    const list = standings(db, last.from, last.to);
    tx(db, () => {
      for (const r of list.slice(0, prizes.length)) {
        const cents = Math.round(prizes[r.pos - 1] * 100);
        if (cents <= 0) continue;
        const ref = `race:${kind}:${last.key}:${r.pos}`;
        if (db.prepare('SELECT 1 FROM race_prizes WHERE ref = ?').get(ref)) continue;
        db.prepare('INSERT INTO race_prizes (ref, kind, period, pos, user_id, points, amount_cents, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
          .run(ref, kind, last.key, r.pos, r.userId, r.points, cents, nowIso());
        postTransaction(db, r.userId, cents, 'race_prize', `${RACES[kind]} (${last.key}): ${r.pos}.º lugar`, ref);
        paid += 1;
      }
    });
  }
  return paid;
}
