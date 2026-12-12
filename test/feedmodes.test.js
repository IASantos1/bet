import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, nowIso, setSetting } from '../server/db.js';
import { feedModes } from '../server/betbyfeed.js';

test('source switch: the source in use receives everything, the other nothing — only while it has open bets, their results', () => {
  const db = openDb(':memory:');
  const ts = nowIso();
  assert.deepEqual(feedModes(db), { primary: 'winhouse', winhouse: 'on', betby: 'off' });
  setSetting(db, 'feed.primary', 'betby');
  assert.deepEqual(feedModes(db), { primary: 'betby', winhouse: 'off', betby: 'on' });
  // An open bet on a WinHouse game: WinHouse keeps reading results until it is settled.
  const user = Number(db.prepare("INSERT INTO users (email, name, birthdate, password_hash, created_at) VALUES ('a@x.pt', 'A', '1990-01-01', 'x', ?)").run(ts).lastInsertRowid);
  const ev = Number(db.prepare("INSERT INTO events (sport, competition, home, away, start_time, status, source, external_id, created_at, updated_at) VALUES ('futebol', 'L', 'A', 'B', ?, 'live', 'winhouse', 'w1', ?, ?)").run(ts, ts, ts).lastInsertRowid);
  const sel = Number(db.prepare("INSERT INTO selections (event_id, market, code, odds_x100) VALUES (?, '1x2', '1', 200)").run(ev).lastInsertRowid);
  const bet = Number(db.prepare("INSERT INTO bets (user_id, type, stake_cents, total_odds, potential_cents, status, created_at) VALUES (?, 'single', 100, 2.0, 200, 'open', ?)").run(user, ts).lastInsertRowid);
  const leg = Number(db.prepare("INSERT INTO bet_legs (bet_id, event_id, selection_id, market, code, odds_x100) VALUES (?, ?, ?, '1x2', '1', 200)").run(bet, ev, sel).lastInsertRowid);
  assert.equal(feedModes(db).winhouse, 'settle');
  db.prepare("UPDATE bet_legs SET status = 'won' WHERE id = ?").run(leg);
  assert.equal(feedModes(db).winhouse, 'off');
});
