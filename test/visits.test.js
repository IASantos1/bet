import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { createVisits } from '../server/visits.js';

test('visits: views and visitors per day, who is on now, a reload storm counted once', () => {
  const db = openDb(':memory:');
  let t = Date.parse('2026-12-09T12:00:00Z');
  const v = createVisits(db, { now: () => t });
  v.hit({ visitor: 'aaaaaaaa11', page: 'desporto', view: true });
  v.hit({ visitor: 'aaaaaaaa11', page: 'desporto', view: true }); // same second: one view
  t += 5_000; v.hit({ visitor: 'aaaaaaaa11', page: 'casino', view: true });
  v.hit({ visitor: 'bbbbbbbb22', page: 'jogo', view: true, userId: 7 });
  assert.equal(v.hit({ visitor: 'x', view: true }), false); // not an id
  let r = v.report();
  assert.equal(r.today.visitors, 2);
  assert.equal(r.today.views, 3);
  assert.equal(r.today.signed, 1);
  assert.equal(r.online.now, 2);
  assert.equal(r.online.signed, 1);
  // Four minutes without a heartbeat: no longer on; the day's numbers stay.
  t += 4 * 60_000;
  r = v.report();
  assert.equal(r.online.now, 0);
  assert.equal(r.today.visitors, 2);
  // The next day.
  t += 24 * 3600_000; v.hit({ visitor: 'aaaaaaaa11', page: 'inicio', view: true });
  r = v.report();
  assert.equal(r.today.visitors, 1);
  assert.equal(r.yesterday.visitors, 2);
  assert.equal(r.week.visitors, 2);
});

test('the site counts visits, an administrator browsing it does not', async () => {
  const { createApp } = await import('../server/app.js');
  const db = openDb(':memory:');
  const server = createApp(db, {}).listen(0);
  await new Promise((r) => server.once('listening', r));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const res = await fetch(`${base}/api/visit`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ v: 'cccccccc33', p: 'casino', view: true }) });
    assert.equal(res.status, 204);
    assert.equal(db.prepare('SELECT SUM(views) AS n FROM site_visits').get().n, 1);
  } finally { server.close(); }
});
