import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, nowIso } from '../server/db.js';
import { normalizeItem, allowedLeagues, footballLeagues, outrightsSeen } from '../server/winhouse.js';
import { createSettlementEngine } from '../server/settlement.js';

test('a competition winner (one name, no two sides) comes in as an event with no away side', () => {
  const f1 = normalizeItem({ id: 77, sport_id: 40, league: 'Camp. do Mundo', name: 'Camp. do Mundo 2027', game_date: '2027-12-12', game_time: '07:00' });
  assert.equal(f1.sport, 'formula1');
  assert.equal(f1.home, 'Camp. do Mundo 2027');
  assert.equal(f1.away, '');
  // The football league list does not cut the World Cup winner; a match still needs both sides.
  const block = { women: true, youth: true, minor: true, leagues: { futebol: footballLeagues('') } };
  const wc = normalizeItem({ id: 78, sport_id: 1, league: 'Copa do Mundo 2030', name: 'Copa do Mundo 2030 - Vencedor', game_date: '2030-06-01', game_time: '18:00' }, { block });
  assert.equal(wc, null); // "A - B": read as a match, and that league is not on the list
  const wc2 = normalizeItem({ id: 79, sport_id: 1, league: 'Copa do Mundo 2030', name: 'Vencedor da Copa do Mundo 2030', game_date: '2030-06-01', game_time: '18:00' }, { block });
  assert.equal(wc2.away, '');
  assert.ok(outrightsSeen().some((x) => x.name === 'Camp. do Mundo 2027'));
  assert.equal(allowedLeagues('*'), null);
});

test('a competition winner is never voided by the 72 h rule (the operator settles it)', () => {
  const db = openDb(':memory:');
  const ts = nowIso();
  const past = new Date(Date.now() - 100 * 3600_000).toISOString();
  const ins = (home, away) => Number(db.prepare(`INSERT INTO events (sport, competition, home, away, start_time, status, source, created_at, updated_at)
    VALUES ('formula1', 'Camp. do Mundo', ?, ?, ?, 'scheduled', 'winhouse', ?, ?)`).run(home, away, past, ts, ts).lastInsertRowid);
  const out = ins('Camp. do Mundo 2027', '');
  const game = ins('A', 'B');
  const uid = Number(db.prepare("INSERT INTO users (email, name, birthdate, password_hash, balance_cents, created_at) VALUES ('o@x.pt','O','1990-01-01','x',0,?)").run(ts).lastInsertRowid);
  for (const ev of [out, game]) {
    const sel = Number(db.prepare("INSERT INTO selections (event_id, market, code, odds_x100) VALUES (?, 'x', '1~Vencedor~Piloto', 300)").run(ev).lastInsertRowid);
    const bet = Number(db.prepare("INSERT INTO bets (user_id, type, stake_cents, total_odds, potential_cents, created_at, real_stake_cents) VALUES (?, 'single', 100, 3, 300, ?, 100)").run(uid, ts).lastInsertRowid);
    db.prepare("INSERT INTO bet_legs (bet_id, event_id, selection_id, market, code, odds_x100) VALUES (?, ?, ?, 'x', '1~Vencedor~Piloto', 300)").run(bet, ev, sel);
  }
  createSettlementEngine(db).runOnce();
  const status = (ev) => db.prepare('SELECT status FROM events WHERE id = ?').get(ev).status;
  assert.equal(status(out), 'scheduled');
  assert.equal(status(game), 'cancelled');
});
