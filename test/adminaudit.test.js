// Admin audit log: every mutating admin action is recorded with the author, and readable from the panel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { seed } from '../server/seed.js';
import { createApp } from '../server/app.js';

test('audit: a mutating admin action is logged (who/what), GET reads are not', async () => {
  const db = openDb(':memory:');
  seed(db);
  const server = createApp(db, { loginAttempts: 100 }).listen(0);
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@classicbet.local', password: 'admin12345' }) });
    const Cookie = login.headers.get('set-cookie').split(';')[0];
    const get = (p) => fetch(`${base}${p}`, { headers: { Cookie } });
    const post = (p, body) => fetch(`${base}${p}`, { method: 'POST', headers: { Cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });

    await get('/api/admin/users'); // a read — must NOT be audited
    await post('/api/admin/users/purge-junk'); // a mutating action — audited

    const { entries } = await (await get('/api/admin/audit')).json();
    assert.ok(entries.length >= 1);
    const row = entries.find((e) => e.path === '/users/purge-junk');
    assert.ok(row, 'the purge action is in the audit log');
    assert.equal(row.method, 'POST');
    assert.equal(row.admin, 'admin@classicbet.local');
    assert.ok(!entries.some((e) => e.method === 'GET'), 'reads are not logged');
  } finally {
    server.close();
    db.close();
  }
});
