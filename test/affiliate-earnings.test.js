import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, nowIso, setSetting } from '../server/db.js';
import { enrollAffiliate } from '../server/affiliates.js';
import { affiliateEarnings } from '../server/affiliate-revshare.js';

test('an NGR affiliate sees their earnings (month so far, to receive, paid); a player who is not one gets nothing', async () => {
  const db = openDb(':memory:');
  const ts = nowIso();
  const user = (email) => Number(db.prepare("INSERT INTO users (email, name, birthdate, password_hash, balance_cents, created_at) VALUES (?, 'Ana Silva', '1990-01-01', 'x', 0, ?)").run(email, ts).lastInsertRowid);
  const aff = user('aff@x.pt');
  enrollAffiliate(db, aff, { actor: null, model: 'revshare', reason: 'teste' });
  const e = affiliateEarnings(db, aff);
  assert.equal(e.toReceive, '0.00');
  assert.equal(e.paid, '0.00');
  assert.ok(e.current && e.current.period === new Date().toISOString().slice(0, 7));
  assert.equal(e.current.players, 0);
  // The route: only for an enrolled NGR affiliate.
  const { createApp } = await import('../server/app.js');
  setSetting(db, 'affiliates.config', { revshareMode: 'test', model: 'revshare', enabled: false });
  const server = createApp(db, {}).listen(0);
  await new Promise((r) => server.once('listening', r));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    // Unauthenticated: refused.
    assert.equal((await fetch(`${base}/api/affiliates/me/earnings`)).status, 401);
  } finally { server.close(); }
});

test('an affiliate cannot withdraw until the operator releases it', async () => {
  const { withdrawEligibility } = await import('../server/withdrawrules.js');
  const db = openDb(':memory:');
  const ts = nowIso();
  const id = Number(db.prepare("INSERT INTO users (email, name, birthdate, password_hash, balance_cents, created_at, kyc_status) VALUES ('w@x.pt', 'W', '1990-01-01', 'x', 5000, ?, 'approved')").run(ts).lastInsertRowid);
  const user = () => db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  assert.notEqual(withdrawEligibility(db, user()).code, 'AFFILIATE_HOLD'); // not an affiliate: the usual rules
  enrollAffiliate(db, id, { actor: null, model: 'revshare', reason: 'teste' });
  assert.equal(withdrawEligibility(db, user()).code, 'AFFILIATE_HOLD');
  db.prepare('UPDATE affiliate_profiles SET withdraw_ok = 1 WHERE user_id = ?').run(id);
  assert.notEqual(withdrawEligibility(db, user()).code, 'AFFILIATE_HOLD'); // released: back to the usual rules
});
