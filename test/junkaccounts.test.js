// Cleaning up bot/scanner sign-ups (empty "Test User" <sec_...@example.com> accounts) and blocking them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, nowIso, tx } from '../server/db.js';
import { postTransaction } from '../server/wallet.js';
import { isReservedEmail, junkAccounts, purgeJunkAccounts } from '../server/app.js';

function mkUser(db, { email, name = 'Test User', role = 'user' }) {
  return Number(db.prepare("INSERT INTO users (email, name, birthdate, password_hash, role, created_at) VALUES (?, ?, '1990-01-01', 'x', ?, ?)")
    .run(email, name, role, nowIso()).lastInsertRowid);
}

test('isReservedEmail flags documentation / non-routable domains, not real ones', () => {
  for (const e of ['sec_role_1@example.com', 'x@example.org', 'a@test', 'b@foo.invalid', 'c@localhost']) assert.ok(isReservedEmail(e), e);
  for (const e of ['ana@gmail.com', 'cliente@sapo.pt', 'user@outlook.com']) assert.ok(!isReservedEmail(e), e);
});

test('purge removes only empty bot accounts — never real players or ones with any activity', () => {
  const db = openDb(':memory:');
  try {
    const bot1 = mkUser(db, { email: 'sec_role_1795897793@example.com' });
    const bot2 = mkUser(db, { email: 'sec_251234568_1795897623@example.com', name: 'Test User' });
    const botName = mkUser(db, { email: 'weird@mail.pt', name: 'Test User' }); // caught by the name
    const real = mkUser(db, { email: 'cliente@gmail.com', name: 'Ana Silva' });
    const depositor = mkUser(db, { email: 'spent@example.com', name: 'Test User' }); // reserved, but has activity
    tx(db, () => postTransaction(db, real, 5000, 'deposit', 'd'));
    tx(db, () => postTransaction(db, depositor, 2000, 'deposit', 'd'));

    const before = junkAccounts(db).map((u) => u.id).sort((a, b) => a - b);
    assert.deepEqual(before, [bot1, bot2, botName].sort((a, b) => a - b)); // the depositor is NOT junk (has a transaction)

    const r = tx(db, () => purgeJunkAccounts(db));
    assert.equal(r.deleted, 3);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 2); // real + depositor remain
    assert.ok(db.prepare('SELECT 1 FROM users WHERE id = ?').get(real));
    assert.ok(db.prepare('SELECT 1 FROM users WHERE id = ?').get(depositor));
    assert.equal(purgeJunkAccounts(db).deleted, 0); // nothing left to purge
  } finally {
    db.close();
  }
});

test('an admin is never purged, even with a reserved email', () => {
  const db = openDb(':memory:');
  try {
    mkUser(db, { email: 'admin@example.com', name: 'Test User', role: 'admin' });
    assert.equal(junkAccounts(db).length, 0);
    assert.equal(purgeJunkAccounts(db).deleted, 0);
  } finally {
    db.close();
  }
});
