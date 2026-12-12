import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, nowIso, setSetting } from '../server/db.js';
import { createApp } from '../server/app.js';

test('a BETBY game shows the WinHouse badge of the same team (same name, learned name or paired game)', async () => {
  const db = openDb(':memory:');
  const ts = nowIso();
  const start = new Date(Date.now() + 3_600_000).toISOString();
  const ins = db.prepare(`INSERT INTO events (sport, competition, home, away, start_time, status, source, external_id, home_team_ext, away_team_ext, created_at, updated_at)
    VALUES (?, 'Liga', ?, ?, ?, 'scheduled', ?, ?, ?, ?, ?, ?)`);
  const wh = Number(ins.run('basquetebol', 'Guizhou W', 'Guangxi Jinhai W', start, 'winhouse', 'w1', 'https://img.example/gz.png', 'https://img.example/gx.png', ts, ts).lastInsertRowid);
  ins.run('basquetebol', 'Gornik Walbrzych', 'Slask Wroclaw', start, 'winhouse', 'w2', 'https://img.example/gw.png', 'https://img.example/sw.png', ts, ts);
  const bb1 = Number(ins.run('basquetebol', 'Guizhou (Women)', 'Guangxi (Women)', start, 'betby', 'b1', null, null, ts, ts).lastInsertRowid);
  const bb2 = Number(ins.run('basquetebol', 'Górnik Wałbrzych', 'Slask Wroclaw', start, 'betby', 'b2', null, null, ts, ts).lastInsertRowid);
  db.prepare("INSERT INTO betby_links (event_id, betby_id, swapped, how, score, created_at) VALUES (?, 'b1', 0, 'test', 1, ?)").run(wh, ts);
  const sel = db.prepare("INSERT INTO selections (event_id, market, code, odds_x100, active) VALUES (?, 'ml', ?, 190, 1)");
  for (const id of [bb1, bb2]) { sel.run(id, '1'); sel.run(id, '2'); }
  setSetting(db, 'feed.primary', 'betby');
  const server = createApp(db, {}).listen(0);
  await new Promise((r) => server.once('listening', r));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const one = async (id) => (await (await fetch(`${base}/api/events/${id}`)).json());
    const a = await one(bb1);
    const ev1 = a.event || a;
    assert.equal(ev1.homeLogo, 'https://img.example/gz.png'); // through the paired game
    assert.equal(ev1.awayLogo, 'https://img.example/gx.png');
    const b = await one(bb2);
    const ev2 = b.event || b;
    assert.equal(ev2.homeLogo, 'https://img.example/gw.png'); // same name (accents ignored)
    assert.equal(ev2.awayLogo, 'https://img.example/sw.png');
  } finally { server.close(); }
});
