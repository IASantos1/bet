// 2FA obrigatório para administradores (require2fa): sem 2FA ativo, o painel fica bloqueado
// (exceto os endpoints de 2FA, para a configurar); depois de ativar, o painel abre.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { seed } from '../server/seed.js';
import { createApp } from '../server/app.js';
import { codeAt } from '../server/totp.js';

test('require2fa: admin without 2FA is blocked everywhere but the 2FA setup, and unblocked after enabling', async () => {
  const db = openDb(':memory:');
  seed(db);
  const server = createApp(db, { require2fa: true, loginAttempts: 100 }).listen(0);
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@classicbet.local', password: 'admin12345' }) });
    assert.equal(login.status, 200);
    const Cookie = login.headers.get('set-cookie').split(';')[0];
    const get = (p) => fetch(`${base}${p}`, { headers: { Cookie } });
    const post = (p, body) => fetch(`${base}${p}`, { method: 'POST', headers: { Cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });

    // A normal admin endpoint is blocked with the TWO_FA_REQUIRED code.
    let r = await get('/api/admin/users');
    assert.equal(r.status, 403);
    assert.equal((await r.json()).code, 'TWO_FA_REQUIRED');

    // The 2FA endpoints are allowed, so it can be set up.
    assert.equal((await get('/api/admin/2fa')).status, 200);
    const { secret } = await (await post('/api/admin/2fa/setup')).json();
    assert.ok(secret);
    const code = codeAt(secret, Math.floor(Date.now() / 30_000));
    const enabled = await (await post('/api/admin/2fa/enable', { code })).json();
    assert.equal(enabled.on, true);

    // Now the panel opens.
    assert.equal((await get('/api/admin/users')).status, 200);
  } finally {
    server.close();
    db.close();
  }
});

test('require2fa off (default): the panel works without 2FA', async () => {
  const db = openDb(':memory:');
  seed(db);
  const server = createApp(db, { loginAttempts: 100 }).listen(0);
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@classicbet.local', password: 'admin12345' }) });
    const Cookie = login.headers.get('set-cookie').split(';')[0];
    assert.equal((await fetch(`${base}/api/admin/users`, { headers: { Cookie } })).status, 200);
  } finally {
    server.close();
    db.close();
  }
});
