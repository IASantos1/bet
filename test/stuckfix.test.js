import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, nowIso } from '../server/db.js';
import { seed } from '../server/seed.js';
import { stuckReport, fixStuck } from '../server/stuckfix.js';

const T0 = Date.parse('2026-12-15T18:00:00Z');
const H = 3_600_000;

test('stuck "live" games: only those the provider stopped sending; without bets closed, with bets never touched', () => {
  const db = openDb(':memory:');
  seed(db);
  db.prepare('DELETE FROM events').run();
  const ev = (startAgoH, { gone = true, source = 'betby' } = {}) => Number(db.prepare(`INSERT INTO events (sport, competition, home, away, start_time, status, source, wh_missing_since, created_at, updated_at)
    VALUES ('futebol', 'Liga', 'A', 'B', ?, 'live', ?, ?, ?, ?)`).run(new Date(T0 - startAgoH * H).toISOString(), source, gone ? new Date(T0 - (startAgoH - 2) * H).toISOString() : null, nowIso(), nowIso()).lastInsertRowid);
  const ghost = ev(8);
  const ghostWh = ev(9, { source: 'winhouse' });
  const longGame = ev(6, { gone: false }); // still sent by the provider: a real long game, left alone
  const recent = ev(3); // gone, but only 3 h in
  const veryOld = ev(13, { gone: false }); // over 12 h: stuck even if still listed
  const withBet = ev(10);
  const sel = Number(db.prepare("INSERT INTO selections (event_id, market, code, odds_x100, active) VALUES (?, '1x2', '1', 200, 1)").run(withBet).lastInsertRowid);
  const uid = db.prepare('SELECT id FROM users LIMIT 1').get().id;
  const bet = Number(db.prepare("INSERT INTO bets (user_id, type, stake_cents, total_odds, potential_cents, status, created_at) VALUES (?, 'single', 500, 2, 1000, 'open', ?)").run(uid, nowIso()).lastInsertRowid);
  db.prepare("INSERT INTO bet_legs (bet_id, event_id, selection_id, market, code, odds_x100) VALUES (?, ?, ?, '1x2', '1', 200)").run(bet, withBet, sel);

  const r = stuckReport(db, { now: T0 });
  assert.equal(r.total, 4);
  assert.equal(r.semApostas, 3);
  assert.equal(r.comApostas, 1);
  assert.deepEqual(r.ids.sort(), [ghost, ghostWh, veryOld].sort());

  // The automatic run: BETBY only.
  assert.equal(fixStuck(db, { now: T0, sources: ['betby'] }).fechados, 2);
  const status = (id) => db.prepare('SELECT status FROM events WHERE id = ?').get(id).status;
  assert.equal(status(ghost), 'finished');
  assert.equal(status(veryOld), 'finished');
  assert.equal(status(ghostWh), 'live');
  // On request (Jarvis): every source; the game with a bet stays for Liquidação, with its bet open and its price.
  const out = fixStuck(db, { now: T0 });
  assert.equal(out.fechados, 1);
  assert.equal(out.comApostas, 1);
  assert.equal(status(ghostWh), 'finished');
  for (const id of [withBet, longGame, recent]) assert.equal(status(id), 'live');
  assert.equal(db.prepare('SELECT status FROM bets WHERE id = ?').get(bet).status, 'open');
  assert.equal(db.prepare('SELECT active FROM selections WHERE id = ?').get(sel).active, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM settlements").get().n, 0, 'nothing settled, nothing paid');
  db.close();
});
