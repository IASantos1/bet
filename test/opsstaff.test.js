// Two kinds of staff login: the technical panel (everything) and the operations panel (players, bets,
// settlement, risk, withdrawals, promotions, campaigns, affiliates, Telegram). Only the technical one
// manages the team; an operations login never reaches the feeds, markets, casino set-up or the team.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { seed } from '../server/seed.js';
import { createApp } from '../server/app.js';

test('an operations login reaches only the operations areas; the technical login manages the team', async () => {
  const db = openDb(':memory:');
  seed(db);
  const server = createApp(db, { loginAttempts: 100 }).listen(0);
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const login = async (email, password) => {
      const r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], body: await r.json() };
    };
    const as = (Cookie) => ({
      get: (p) => fetch(`${base}${p}`, { headers: { Cookie } }),
      post: (p, body) => fetch(`${base}${p}`, { method: 'POST', headers: { Cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }),
    });
    const tech = await login('admin@classicbet.local', 'admin12345');
    assert.equal(tech.body.user.staff, 'full');
    const T = as(tech.cookie);

    // The technical login creates an operations login.
    const made = await T.post('/api/admin/staff', { name: 'Operador', email: 'ops@bet62.test', password: 'operacao-12345' });
    assert.equal(made.status, 200);
    const { member } = await made.json();
    assert.equal(member.staff, 'ops');
    assert.equal((await T.post('/api/admin/staff', { name: 'Outro', email: 'ops@bet62.test', password: 'operacao-12345' })).status, 409);

    const ops = await login('ops@bet62.test', 'operacao-12345');
    assert.equal(ops.status, 200);
    assert.equal(ops.body.user.staff, 'ops');
    const O = as(ops.cookie);
    for (const p of ['/api/admin/stats', '/api/admin/users', '/api/admin/bets', '/api/admin/settlement', '/api/admin/risk', '/api/admin/withdrawals', '/api/admin/audit', '/api/admin/promotions', '/api/admin/campaigns', '/api/admin/affiliates', '/api/admin/telegram', '/api/admin/ig-content']) {
      assert.equal((await O.get(p)).status, 200, `${p} open to operations`);
    }
    for (const p of ['/api/admin/feed', '/api/admin/events', '/api/admin/market-catalog', '/api/admin/casino', '/api/admin/backups', '/api/admin/maintenance', '/api/admin/staff']) {
      const r = await O.get(p);
      assert.equal(r.status, 403, `${p} closed to operations`);
    }
    assert.equal((await O.post('/api/admin/users/purge-junk')).status, 403);
    assert.equal((await O.post('/api/admin/staff', { name: 'X', email: 'x@y.zz', password: 'abcdefghijk' })).status, 403);
    assert.equal((await O.post(`/api/admin/staff/${member.id}`, { staff: 'full' })).status, 403);
    // The Instagram content centre: operations may set it up and approve, but never switch on automatic publishing.
    assert.equal((await O.post('/api/admin/ig-content/config', { times: ['09:30'] })).status, 200);
    const auto = await O.post('/api/admin/ig-content/config', { mode: 'auto' });
    assert.equal(auto.status, 403);
    assert.equal((await (await T.get('/api/admin/ig-content')).json()).config.mode, 'approval');
    assert.equal((await T.post('/api/admin/ig-content/config', { mode: 'auto' })).status, 200);
    assert.equal((await T.post('/api/admin/ig-content/config', { mode: 'approval' })).status, 200);

    // Promoted to technical, then blocked: the sessions end and the login no longer works.
    assert.equal((await T.post(`/api/admin/staff/${member.id}`, { staff: 'none' })).status, 200);
    assert.equal((await O.get('/api/admin/stats')).status, 401);
    assert.equal((await login('ops@bet62.test', 'operacao-12345')).status, 403);
    // The last technical login cannot remove itself.
    assert.equal((await T.post(`/api/admin/staff/${tech.body.user.id}`, { staff: 'ops' })).status, 400);
    const list = (await (await T.get('/api/admin/staff')).json()).staff;
    assert.ok(list.some((m) => m.email === 'ops@bet62.test' && m.blocked));
  } finally {
    server.close();
    db.close();
  }
});
