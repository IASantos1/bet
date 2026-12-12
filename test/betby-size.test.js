import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { seed } from '../server/seed.js';
import { createApp } from '../server/app.js';
import { config } from '../server/config.js';

test('mini-field sizes: per sport and per provider in a sport ("basquetebol@statscore"); anything else refused', async () => {
  const db = openDb(':memory:');
  seed(db);
  const server = createApp(db, { loginAttempts: 1000 }).listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  let cookie = '';
  const call = async (method, path, body) => {
    const r = await fetch(base + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.getSetCookie?.() || [];
    if (sc.length) cookie = sc.map((x) => x.split(';')[0]).join('; ');
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  try {
    assert.equal((await call('POST', '/api/auth/login', { email: config.adminEmail || 'admin@classicbet.local', password: config.adminPassword || 'admin12345' })).status, 200);
    const saved = await call('POST', '/api/admin/betby-size', { basquetebol: 90, 'basquetebol@statscore': 120, 'x@y': 50, 'basquetebol@<b>': 70 });
    assert.equal(saved.body.sizes.basquetebol, 90);
    assert.equal(saved.body.sizes['basquetebol@statscore'], 120);
    assert.equal(saved.body.sizes['x@y'], undefined);
    assert.equal(Object.keys(saved.body.sizes).some((k) => k.includes('<')), false);
    const cleared = await call('POST', '/api/admin/betby-size', { 'basquetebol@statscore': null });
    assert.equal(cleared.body.sizes['basquetebol@statscore'], undefined);
  } finally { server.close(); }
});
