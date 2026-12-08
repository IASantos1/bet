import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, nowIso, setSetting } from '../server/db.js';
import { periodOf, raceView, saveRacesConfig, settleRaces, maskName, standings } from '../server/races.js';

function setup() {
  const db = openDb(':memory:');
  const add = (name) => Number(db.prepare("INSERT INTO users (email, name, birthdate, password_hash, balance_cents, created_at) VALUES (?, ?, '1990-01-01', 'x', 0, ?)").run(`${name}@x.pt`, name, nowIso()).lastInsertRowid);
  let n = 0;
  const casino = (uid, euros, at) => db.prepare("INSERT INTO casino_moves (transaction_id, user_id, amount_cents, balance_after_cents, type, created_at) VALUES (?, ?, ?, 0, 'bet', ?)").run(`m${++n}`, uid, -Math.round(euros * 100), at);
  const sports = (uid, euros, at) => db.prepare("INSERT INTO bets (user_id, type, stake_cents, total_odds, potential_cents, status, created_at, real_stake_cents) VALUES (?, 'single', ?, 2, 0, 'lost', ?, ?)").run(uid, Math.round(euros * 100), at, Math.round(euros * 100));
  const balance = (uid) => db.prepare('SELECT balance_cents FROM users WHERE id = ?').get(uid).balance_cents;
  return { db, add, casino, sports, balance };
}
const NOW = Date.parse('2026-12-09T15:00:00Z'); // a Wednesday

test('periods (Lisbon): the day, the week from Monday, the month', () => {
  assert.deepEqual(periodOf('daily', NOW), { key: '2026-12-09', from: '2026-12-09T00:00:00.000Z', to: '2026-12-10T00:00:00.000Z' });
  assert.deepEqual(periodOf('weekly', NOW), { key: '2026-12-07W', from: '2026-12-07T00:00:00.000Z', to: '2026-12-14T00:00:00.000Z' });
  assert.deepEqual(periodOf('monthly', NOW), { key: '2026-12', from: '2026-12-01T00:00:00.000Z', to: '2027-01-01T00:00:00.000Z' });
  assert.equal(periodOf('weekly', Date.parse('2026-07-06T22:30:00Z')).key, '2026-07-06W'); // already Monday in Lisbon (summer time)
});

test('a race with no prizes is off; with prizes: the board, points per euro, names masked, the player\'s place', () => {
  const { db, add, casino, sports } = setup();
  const rui = add('Rui'); const mariana = add('Mariana');
  casino(rui, 150, '2026-12-08T10:00:00Z');
  sports(rui, 50, '2026-12-09T10:00:00Z');
  casino(mariana, 500, '2026-12-07T09:00:00Z');
  casino(mariana, 900, '2026-12-05T09:00:00Z'); // last week
  const off = raceView(db, 'weekly', { id: rui }, NOW);
  assert.equal(off.active, false);
  saveRacesConfig(db, { weekly: '100, 50, 25' });
  const r = raceView(db, 'weekly', { id: rui }, NOW);
  assert.equal(r.active, true);
  assert.equal(r.prize, 175);
  assert.deepEqual(r.top.map((x) => [x.pos, x.name, x.points, x.prize, x.me]), [[1, 'Ma***a', 500, 100, false], [2, 'Ru***i', 200, 50, true]]);
  assert.deepEqual(r.me, { pos: 2, points: 200, prize: 50 });
  assert.equal(maskName('Al'), 'A***');
  assert.equal(standings(db, '2026-12-01T00:00:00Z', '2026-12-31T00:00:00Z').length, 2);
});

test('settlement: the week that ended pays its places once, in real money', () => {
  const { db, add, casino, balance } = setup();
  const a = add('Ana'); const b = add('Bruno'); const c = add('Carla');
  saveRacesConfig(db, { weekly: [100, 50] });
  setSetting(db, 'races.since.weekly', '2026-12-01T00:00:00.000Z');
  casino(a, 300, '2026-12-08T10:00:00Z');
  casino(b, 800, '2026-12-09T10:00:00Z');
  casino(c, 100, '2026-12-10T10:00:00Z');
  const monday = Date.parse('2026-12-14T00:10:00Z');
  assert.equal(settleRaces(db, Date.parse('2026-12-13T20:00:00Z')), 0); // the week is not over
  assert.equal(settleRaces(db, monday), 2);
  assert.equal(balance(b), 10_000);
  assert.equal(balance(a), 5_000);
  assert.equal(balance(c), 0);
  assert.equal(settleRaces(db, monday + 60_000), 0); // once
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM transactions WHERE type = 'race_prize'").get().n, 2);
});

test('a race switched on after its period ended pays nothing for it', () => {
  const { db, add, casino, balance } = setup();
  const a = add('Ana');
  casino(a, 300, '2026-12-08T10:00:00Z');
  saveRacesConfig(db, { weekly: [100] });
  setSetting(db, 'races.since.weekly', '2026-12-14T00:05:00.000Z');
  assert.equal(settleRaces(db, Date.parse('2026-12-14T00:10:00Z')), 0);
  assert.equal(balance(a), 0);
});
