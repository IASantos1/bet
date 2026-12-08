import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, nowIso, setSetting } from '../server/db.js';
import { VIP_LEVELS, levelOf, vipState, claimVip, dayStartMs } from '../server/vip.js';

function setup() {
  const db = openDb(':memory:');
  setSetting(db, 'vip.since', '2026-01-01T00:00:00.000Z');
  const id = Number(db.prepare("INSERT INTO users (email, name, birthdate, password_hash, balance_cents, created_at) VALUES ('v@x.pt','V','1990-01-01','x',0,?)").run(nowIso()).lastInsertRowid);
  const user = () => db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  let n = 0;
  // A real-money casino bet of `euros` at `at`.
  const casino = (euros, at) => db.prepare(`INSERT INTO casino_moves (transaction_id, user_id, amount_cents, balance_after_cents, type, created_at) VALUES (?, ?, ?, 0, 'bet', ?)`)
    .run(`t${++n}`, id, -Math.round(euros * 100), at);
  // A sports bet of `euros` (real money unless `freebet`).
  const sports = (euros, at, { freebet = false, status = 'lost' } = {}) => db.prepare(`INSERT INTO bets (user_id, type, stake_cents, total_odds, potential_cents, status, created_at, real_stake_cents, freebet_stake_cents)
    VALUES (?, 'single', ?, 2, 0, ?, ?, ?, ?)`).run(id, Math.round(euros * 100), status, at, freebet ? 0 : Math.round(euros * 100), freebet ? Math.round(euros * 100) : 0);
  return { db, id, user, casino, sports };
}
const NOW = Date.parse('2026-12-08T15:00:00Z');

test('levels: six tiers of five, from Bronze I at 0 XP to Titânio V', () => {
  assert.equal(VIP_LEVELS.length, 30);
  assert.equal(VIP_LEVELS[0].name, 'Bronze I');
  assert.equal(VIP_LEVELS[5].name, 'Prata I');
  assert.equal(VIP_LEVELS[5].xp, 15_000);
  assert.equal(VIP_LEVELS.at(-1).name, 'Titânio V');
  assert.equal(levelOf(999).name, 'Bronze I');
  assert.equal(levelOf(1000).name, 'Bronze II');
  assert.equal(levelOf(100_000).name, 'Ouro I');
  // Lisbon days: winter is UTC, summer an hour ahead.
  assert.equal(new Date(dayStartMs('2026-12-08')).toISOString(), '2026-12-08T00:00:00.000Z');
  assert.equal(new Date(dayStartMs('2026-07-08')).toISOString(), '2026-07-07T23:00:00.000Z');
});

test('XP: 1 per euro of real money (casino and sports); free bets, voids and wagers before the start do not count', () => {
  const { db, user, casino, sports } = setup();
  casino(400, '2026-12-01T10:00:00Z');
  sports(200, '2026-12-02T10:00:00Z');
  sports(500, '2026-12-02T11:00:00Z', { freebet: true });
  sports(300, '2026-12-02T12:00:00Z', { status: 'void' });
  casino(10_000, '2025-06-01T10:00:00Z'); // before the programme
  const st = vipState(db, user(), NOW);
  assert.equal(st.xp, 600);
  assert.equal(st.level.name, 'Bronze I');
  assert.equal(st.next.name, 'Bronze II');
  assert.equal(st.toNext, 400);
  assert.equal(st.progress, 60);
  assert.deepEqual(st.levelUps, []);
});

test('rewards: level-up bonus, instant rakeback and the daily refund, each paid once in real money', () => {
  const { db, user, casino } = setup();
  casino(1_200, '2026-12-01T10:00:00Z'); // margin 3% = €36
  casino(100, '2026-12-07T20:00:00Z');   // yesterday: margin €3
  const st = vipState(db, user(), NOW);
  assert.equal(st.level.name, 'Bronze II');
  // Bronze II: 3% of the margin of its 1 000 XP (€1 000 × 3%) = €0.90.
  assert.deepEqual(st.levelUps.map((l) => [l.level, l.cents]), [['Bronze II', 90]]);
  // Instant: 5% (half of 10%) of €39 = €1.95. Daily: 5% of yesterday's €3 = €0.15.
  assert.equal(st.instant.cents, 195);
  assert.equal(st.daily.cents, 15);
  const r = claimVip(db, user(), 'all', NOW);
  assert.equal(r.paidCents, 90 + 195 + 15);
  assert.equal(user().balance_cents, 300);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM transactions WHERE type = 'vip_reward'").get().n, 3);
  // Nothing more until more is wagered; then only the new margin's rakeback.
  assert.throws(() => claimVip(db, user(), 'all', NOW), /Não há recompensas/);
  casino(20, '2026-12-08T14:00:00Z'); // margin €0.60 → 5% = €0.03
  const again = vipState(db, user(), NOW);
  assert.equal(again.instant.cents, 3);
  assert.equal(again.daily.cents, 0);
  assert.equal(again.daily.taken, true);
  assert.deepEqual(again.levelUps, []);
});

test('a self-excluded or banned account takes nothing', () => {
  const { db, id, user, casino } = setup();
  casino(1_200, '2026-12-01T10:00:00Z');
  db.prepare('UPDATE users SET excluded_until = ? WHERE id = ?').run('2099-01-01T00:00:00Z', id);
  assert.throws(() => claimVip(db, user(), 'all', NOW), /autoexclusão/);
  assert.equal(user().balance_cents, 0);
});

test('routes: the tiers for everyone, the player\'s rewards and their collection when signed in', async () => {
  const { createApp } = await import('../server/app.js');
  const { seed } = await import('../server/seed.js');
  const db = openDb(':memory:');
  seed(db);
  setSetting(db, 'vip.since', '2026-01-01T00:00:00.000Z');
  const server = createApp(db, { loginAttempts: 1000, registrations: 1000 }).listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  let cookie = '';
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json() };
  };
  try {
    const anon = await call('GET', '/api/vip');
    assert.equal(anon.body.tiers.length, 6);
    assert.equal(anon.body.levels.length, 30);
    assert.equal(anon.body.me, null);
    assert.equal((await call('POST', '/api/vip/claim', { kind: 'all' })).status, 401);
    const reg = await call('POST', '/api/auth/register', { name: 'Rui', email: 'vip@x.pt', password: 'segredo123', birthdate: '1990-01-01', acceptTerms: true, nationality: 'Portuguesa', profession: 'Professor', country: 'Portugal', address: 'Rua de Teste 1', postalCode: '1000-100', idNumber: '12345678 9 ZZ1', nif: '210000009' });
    const uid = reg.body.user.id;
    db.prepare("INSERT INTO casino_moves (transaction_id, user_id, amount_cents, balance_after_cents, type, created_at) VALUES ('r1', ?, -120000, 0, 'bet', ?)").run(uid, new Date(Date.now() - 3 * 86_400_000).toISOString());
    const me = (await call('GET', '/api/vip')).body.me;
    assert.equal(me.level.name, 'Bronze II');
    assert.equal(me.levelUpAmount, 0.9);
    assert.equal(me.instant, 1.8);
    const before = db.prepare('SELECT balance_cents FROM users WHERE id = ?').get(uid).balance_cents;
    const r = await call('POST', '/api/vip/claim', { kind: 'all' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.paid, 2.7);
    assert.equal(db.prepare('SELECT balance_cents FROM users WHERE id = ?').get(uid).balance_cents, before + 270);
    assert.equal((await call('POST', '/api/vip/claim', { kind: 'all' })).status, 409);
  } finally { server.close(); }
});

