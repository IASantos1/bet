// Admin push alerts: new registration, deposit, withdrawal request and WinHouse outage, each pushed once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, nowIso, tx } from '../server/db.js';
import { postTransaction } from '../server/wallet.js';
import { adminAlertTick } from '../server/app.js';

function mkUser(db, { email, name = 'Jogador', role = 'user' }) {
  return Number(db.prepare("INSERT INTO users (email, name, birthdate, password_hash, role, created_at) VALUES (?, ?, '1990-01-01', 'x', ?, ?)")
    .run(email, name, role, nowIso()).lastInsertRowid);
}
function fakePush() {
  const sent = [];
  return { sent, sendTo: async (userId, msg) => { sent.push({ userId, msg }); return 1; } };
}
const titles = (push) => push.sent.map((s) => s.msg.title);

test('admin alerts: baseline on first run, then one push per new registration / deposit / withdrawal', async () => {
  const db = openDb(':memory:');
  try {
    const admin = mkUser(db, { email: 'admin@bet.pt', name: 'Admin', role: 'admin' });
    const u1 = mkUser(db, { email: 'ana@gmail.com', name: 'Ana' });
    const push = fakePush();
    const winhouse = {}; // truthy, but no outages table → WinHouse check is skipped

    // First run seeds the markers from existing rows → nothing announced.
    let r = await adminAlertTick(db, { push, winhouse });
    assert.deepEqual([r.reg, r.dep, r.wd], [0, 0, 0]);
    assert.equal(push.sent.length, 0);

    // A new registration, a deposit and a withdrawal request.
    const u2 = mkUser(db, { email: 'rui@gmail.com', name: 'Rui' });
    tx(db, () => postTransaction(db, u1, 2000, 'deposit', 'd'));
    db.prepare("INSERT INTO withdrawals (user_id, amount_cents, iban, status, created_at) VALUES (?, 1500, 'PT50', 'pending', ?)").run(u1, nowIso());

    r = await adminAlertTick(db, { push, winhouse });
    assert.deepEqual([r.reg, r.dep, r.wd], [1, 1, 1]);
    assert.ok(titles(push).some((t) => t.includes('Novo registo')));
    assert.ok(titles(push).some((t) => t.includes('Novo depósito')));
    assert.ok(titles(push).some((t) => t.includes('levantamento')));
    assert.ok(push.sent.every((s) => s.userId === admin)); // only the admin is notified
    assert.ok(push.sent.some((s) => s.msg.body.includes('€20,00'))); // the deposit amount
    assert.ok(push.sent.some((s) => s.msg.body.includes('Rui'))); // the new player's name

    // Nothing new → no more pushes.
    push.sent.length = 0;
    r = await adminAlertTick(db, { push, winhouse });
    assert.deepEqual([r.reg, r.dep, r.wd], [0, 0, 0]);
    assert.equal(push.sent.length, 0);
    assert.equal(u2 > u1, true);
  } finally {
    db.close();
  }
});

test('admin alerts: WinHouse outage is announced once, and recovery once', async () => {
  const db = openDb(':memory:');
  db.exec('CREATE TABLE winhouse_outages (id INTEGER PRIMARY KEY, started_at INTEGER NOT NULL, ended_at INTEGER, error TEXT, fails INTEGER DEFAULT 0)');
  try {
    mkUser(db, { email: 'admin@bet.pt', name: 'Admin', role: 'admin' });
    const push = fakePush();
    const winhouse = {};
    await adminAlertTick(db, { push, winhouse }); // seed markers (no outage yet)
    assert.equal(push.sent.length, 0);

    // WinHouse goes down (an open outage).
    const oid = Number(db.prepare("INSERT INTO winhouse_outages (started_at, error) VALUES (?, 'HTTP 502')").run(Date.now()).lastInsertRowid);
    let r = await adminAlertTick(db, { push, winhouse });
    assert.equal(r.whDown, 1);
    assert.ok(titles(push).some((t) => t.includes('WinHouse em baixo')));

    // Same outage still open → not announced again.
    push.sent.length = 0;
    r = await adminAlertTick(db, { push, winhouse });
    assert.equal(r.whDown, 0);
    assert.equal(push.sent.length, 0);

    // It recovers (outage closed) → one recovery push.
    db.prepare('UPDATE winhouse_outages SET ended_at = ? WHERE id = ?').run(Date.now(), oid);
    r = await adminAlertTick(db, { push, winhouse });
    assert.equal(r.whUp, 1);
    assert.ok(titles(push).some((t) => t.includes('recuperou')));
  } finally {
    db.close();
  }
});
