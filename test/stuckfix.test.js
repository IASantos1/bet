import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, nowIso } from '../server/db.js';
import { seed } from '../server/seed.js';
import { stuckReport, fixStuck, isStuck } from '../server/stuckfix.js';

const T0 = Date.parse('2026-12-15T20:30:00Z');
const H = 3_600_000;
const MIN = 60_000;

test('stuck "live" games, any source: dropped/flagged by the provider, or past their sport\'s length; a game still being updated is left alone', () => {
  const at = (h) => new Date(T0 - h * H).toISOString();
  const row = (o) => ({ sport: 'futebol', start_time: at(5), updated_at: at(4), wh_missing_since: null, review_reason: null, ...o });
  assert.equal(isStuck(row({}), T0), true); // football, 5 h ago, not updated since
  assert.equal(isStuck(row({ updated_at: new Date(T0 - 2 * MIN).toISOString() }), T0), false); // still updated: running late
  assert.equal(isStuck(row({ sport: 'tenis' }), T0), false); // tennis can last longer
  assert.equal(isStuck(row({ sport: 'tenis', review_reason: 'WinHouse: sets 1-1: possível desistência' }), T0), true);
  assert.equal(isStuck(row({ sport: 'criquete', start_time: at(9) }), T0), false); // cricket: 12 h
  assert.equal(isStuck(row({ sport: 'criquete', start_time: at(9), wh_missing_since: at(1) }), T0), true); // dropped by the feed
  assert.equal(isStuck(row({ sport: 'criquete', start_time: at(80), updated_at: new Date(T0 - MIN).toISOString() }), T0), true); // 3 days
  assert.equal(isStuck(row({ start_time: at(2), wh_missing_since: at(1) }), T0), false); // under 3 h
});

test('closing: only games nobody bet on; those with bets stay open (bet, price, nothing settled)', () => {
  const db = openDb(':memory:');
  seed(db);
  db.prepare('DELETE FROM events').run();
  const ev = (o) => Number(db.prepare(`INSERT INTO events (sport, competition, home, away, start_time, status, source, wh_missing_since, review_reason, created_at, updated_at)
    VALUES (?, 'Liga', 'A', 'B', ?, 'live', ?, ?, ?, ?, ?)`).run(o.sport || 'futebol', new Date(T0 - o.ago * H).toISOString(), o.source || 'winhouse',
    o.gone ? new Date(T0 - H).toISOString() : null, o.review || null, nowIso(), new Date(T0 - (o.fresh ? 0 : 3 * H)).toISOString()).lastInsertRowid);
  const wh = ev({ ago: 80, review: 'WinHouse: desporto sem regra de fim (placar 163-103)', sport: 'criquete' }); // 12/12, WinHouse off now
  const chaves = ev({ ago: 5 }); // "GD Chaves vs FC Porto B", 15:30
  const betbyGone = ev({ ago: 6, source: 'betby', gone: true, sport: 'basquetebol' });
  const lateGame = ev({ ago: 5, fresh: true }); // still sent and updated
  const withBet = ev({ ago: 30 });
  const sel = Number(db.prepare("INSERT INTO selections (event_id, market, code, odds_x100, active) VALUES (?, '1x2', '1', 200, 1)").run(withBet).lastInsertRowid);
  const uid = db.prepare('SELECT id FROM users LIMIT 1').get().id;
  const bet = Number(db.prepare("INSERT INTO bets (user_id, type, stake_cents, total_odds, potential_cents, status, created_at) VALUES (?, 'single', 500, 2, 1000, 'open', ?)").run(uid, nowIso()).lastInsertRowid);
  db.prepare("INSERT INTO bet_legs (bet_id, event_id, selection_id, market, code, odds_x100) VALUES (?, ?, ?, '1x2', '1', 200)").run(bet, withBet, sel);

  const r = stuckReport(db, { now: T0 });
  assert.equal(r.total, 4);
  assert.equal(r.semApostas, 3);
  assert.equal(r.comApostas, 1);
  const out = fixStuck(db, { now: T0 });
  assert.equal(out.fechados, 3);
  const get = (id) => db.prepare('SELECT status, review_reason FROM events WHERE id = ?').get(id);
  for (const id of [wh, chaves, betbyGone]) assert.deepEqual({ ...get(id) }, { status: 'finished', review_reason: null });
  for (const id of [lateGame, withBet]) assert.equal(get(id).status, 'live');
  assert.equal(db.prepare('SELECT status FROM bets WHERE id = ?').get(bet).status, 'open');
  assert.equal(db.prepare('SELECT active FROM selections WHERE id = ?').get(sel).active, 1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM settlements').get().n, 0, 'nothing settled, nothing paid');
  assert.equal(fixStuck(db, { now: T0 }).fechados, 0);
  db.close();
});
