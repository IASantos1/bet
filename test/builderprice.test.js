import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, nowIso, tx } from '../server/db.js';
import { BUILDER_MODELS, correlationFactor, legModel, modelLegs } from '../server/builderprice.js';
import { builderConflict, createFeatured } from '../server/featured.js';
import { placeBets } from '../server/betting.js';

const row = (market, code, odds, id) => ({ id, market, code, odds, odds_x100: Math.round(odds * 100) });
// A BETBY-style board (team names in the market names) for Braga v Porto.
const BOARD = [
  ['1x2', '1', 1.9], ['1x2', 'X', 3.5], ['1x2', '2', 4.0], ['dc', '1X', 1.25], ['dc', 'X2', 1.85],
  ['ou', 'O1.5', 1.3], ['ou', 'U1.5', 3.4], ['ou', 'O2.5', 1.95], ['ou', 'U2.5', 1.85], ['ou', 'O3.5', 3.3], ['ou', 'U3.5', 1.32],
  ['btts', 'Y', 1.85], ['btts', 'N', 1.9],
  ['x', '63~1.ª parte - dupla hipótese~Braga ou empate', 1.3], ['x', '63~1.ª parte - dupla hipótese~Empate ou Porto', 1.6],
  ['x', '68~1.ª parte - total~mais de 0.5', 1.4], ['x', '68~1.ª parte - total~menos de 0.5', 2.8], ['x', '68~1.ª parte - total~menos de 2.5', 1.2],
  ['x', '166~Total de cantos~mais de 7.5', 1.45], ['x', '166~Total de cantos~menos de 7.5', 2.6],
  ['x', '167~Braga total de cantos~mais de 3.5', 1.6], ['x', '168~Porto total de cantos~mais de 2.5', 1.7],
  ['x', '139~Total de cartões~mais de 2.5', 1.5], ['x', '140~Braga total de cartões~mais de 0.5', 1.15], ['x', '141~Porto total de cartões~mais de 0.5', 1.12],
  // WinHouse-style shots on target ("· Total 1" is the home side).
  ['x', '1800017~Remates à Baliza · Total~Mais de (6.5)', 1.6], ['x', '1800015~Remates à Baliza · Total 1~Mais de (3.5)', 1.7], ['x', '1800016~Remates à Baliza · Total 2~Mais de (1.5)', 1.5],
].map(([m, c, o], i) => row(m, c, o, i + 1));

test('builder legs as the model reads them: goals, halves, corners / cards / shots by side', () => {
  const read = (code) => legModel({ market: 'x', code }, 'Braga', 'Porto');
  assert.deepEqual(read('167~Braga total de cantos~mais de 3.5'), { fam: 'corners', side: 'home', over: true, line: 3.5 });
  assert.deepEqual(read('1300015~Cantos · Total 2~Menos de (4.5)'), { fam: 'corners', side: 'away', over: false, line: 4.5 });
  assert.deepEqual(read('139~Total de cartões~mais de 2.5'), { fam: 'cards', side: 'total', over: true, line: 2.5 });
  assert.deepEqual(read('1800017~Remates à Baliza · Total~Mais de (8.5)'), { fam: 'shots', side: 'total', over: true, line: 8.5 });
  assert.equal(read('68~1.ª parte - total~mais de 0.5').fam, 'goals');
  assert.equal(read('63~1.ª parte - dupla hipótese~Braga ou empate').test([0, 3], [1, 1]), true);  // level at half time
  assert.equal(read('63~1.ª parte - dupla hipótese~Braga ou empate').test([3, 0], [0, 1]), false); // Porto ahead at half time
  // Not read: other halves, extra time, corner races and handicaps.
  assert.equal(read('90~2.ª parte - total~mais de 0.5'), null);
  assert.equal(read('9001~Prolongamento - total de cantos~mais de 2.5'), null);
  assert.equal(read('170~Corrida a 5 cantos~Braga'), null);
  assert.equal(read('165~Cantos handicap~Braga (-1.5)'), null);
});

test('correlation: legs that go together are priced down, never up; impossible ones refused', () => {
  const f = (legs) => correlationFactor(legs.map(([market, code]) => ({ market, code })), BOARD, 'Braga', 'Porto');
  // The home win, over 1.5 and both scoring: both scoring is already two goals.
  const one = f([['1x2', '1'], ['ou', 'O1.5'], ['btts', 'Y']]);
  assert.ok(one.factor < 0.95 && one.factor > 0.6, JSON.stringify(one));
  // Corners: the two sides' overs nearly make the total's.
  const corners = f([['x', '166~Total de cantos~mais de 7.5'], ['x', '167~Braga total de cantos~mais de 3.5'], ['x', '168~Porto total de cantos~mais de 2.5']]);
  assert.ok(corners.factor < 0.7, JSON.stringify(corners));
  // Different families are independent: no change.
  assert.equal(f([['1x2', '1'], ['x', '166~Total de cantos~mais de 7.5']]).factor, 1);
  // A home win with under 0.5 goals, both scoring with under 1.5: cannot happen.
  assert.equal(f([['1x2', '1'], ['ou', 'U0.5']]).impossible, true);
  assert.equal(f([['btts', 'Y'], ['ou', 'U1.5']]).impossible, true);
  assert.equal(f([['x', '68~1.ª parte - total~mais de 2.5'], ['ou', 'U1.5']]).impossible, true);
});

test('the six models on one board, in order, each with its own markets and the nearest line', () => {
  const legs = BUILDER_MODELS.map((m) => modelLegs(m, BOARD, 'Braga', 'Porto'));
  assert.deepEqual(legs[0].map((l) => l.code), ['1', 'O1.5', 'Y']);
  assert.deepEqual(legs[1].map((l) => l.code), ['1X', 'U3.5', 'N']);
  assert.deepEqual(legs[2].map((l) => l.code), ['63~1.ª parte - dupla hipótese~Braga ou empate', '68~1.ª parte - total~mais de 0.5', '68~1.ª parte - total~menos de 2.5']);
  assert.deepEqual(legs[3].map((l) => l.code.split('~')[0]), ['166', '167', '168']);
  assert.deepEqual(legs[4].map((l) => l.code.split('~')[0]), ['139', '140', '141']);
  // Shots on target: 6.5 is the nearest to the 5.5 asked.
  assert.deepEqual(legs[5].map((l) => l.code.split('~')[0]), ['1800017', '1800015', '1800016']);
  for (const l of legs) assert.equal(builderConflict(l), null);
  // A board without corners: no model 4.
  assert.equal(modelLegs(BUILDER_MODELS[3], BOARD.filter((s) => !/cantos/.test(s.code)), 'Braga', 'Porto'), null);
});

test('builder rules: two lines of one over / under market go together only as a range', () => {
  const x = (label) => ({ market: 'x', code: `68~1.ª parte - total~${label}` });
  assert.equal(builderConflict([x('mais de 0.5'), x('menos de 2.5')]), null);
  assert.match(builderConflict([x('mais de 2.5'), x('menos de 1.5')]), /não podem acontecer/);
  assert.match(builderConflict([x('mais de 0.5'), x('mais de 1.5')]), /mesmo mercado/);
  assert.equal(builderConflict([{ market: 'ou', code: 'O1.5' }, { market: 'ou', code: 'U3.5' }]), null);
  // Different markets that share an id (WinHouse groups) are not one market.
  assert.equal(builderConflict([{ market: 'x', code: '77~Cantos · Total~Mais de (8.5)' }, { market: 'x', code: '77~Cantos · Total 1~Mais de (4.5)' }]), null);
});

function addBoard(db, { home = 'Braga', away = 'Porto', hours = 5 } = {}) {
  const ts = nowIso();
  const id = Number(db.prepare(`INSERT INTO events (sport, competition, home, away, start_time, status, created_at, updated_at)
    VALUES ('futebol', 'Liga', ?, ?, ?, 'scheduled', ?, ?)`).run(home, away, new Date(Date.now() + hours * 3600_000).toISOString(), ts, ts).lastInsertRowid);
  for (const s of BOARD) {
    db.prepare('INSERT INTO selections (event_id, market, code, odds_x100, active) VALUES (?, ?, ?, ?, 1)')
      .run(id, s.market, s.code.replace('Braga', home).replace('Porto', away), s.odds_x100);
  }
  return id;
}

test('"Construa o seu ganho": models 1 to 6 in order on full boards; the bet is priced as the card shows', () => {
  const db = openDb(':memory:');
  for (let i = 0; i < 8; i++) addBoard(db, { home: `Casa${i} FC`, away: `Fora${i} SC`, hours: 3 + i });
  const { builders } = createFeatured(db).get();
  assert.deepEqual(builders.map((b) => b.model), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(builders.map((b) => b.title), BUILDER_MODELS.map((m) => m.title));
  const half = builders[2];
  assert.deepEqual(half.legs.map((l) => l.marketName), ['Resultado ao intervalo', 'Golos na primeira parte', 'Golos na primeira parte']);
  assert.match(half.legs[0].label, /^Casa\d FC ou empate$/);
  assert.deepEqual(half.legs.slice(1).map((l) => l.label), ['Mais de 0.5', 'Menos de 2.5']);
  assert.equal(new Set(builders.map((b) => b.eventId)).size, 6);
  // The corners card, bet: the same total as the card.
  const corners = builders[3];
  assert.ok(corners.corr < 1);
  const uid = Number(db.prepare("INSERT INTO users (email, name, birthdate, password_hash, balance_cents, created_at) VALUES ('c@x.pt','C','1990-01-01','x',100000,?)").run(nowIso()).lastInsertRowid);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(uid);
  const betId = tx(db, () => placeBets(db, user, { mode: 'builder', stakeCents: 1000, picks: corners.legs.map((l) => ({ selectionId: l.selectionId, odds: l.odds })) }))[0];
  assert.equal(db.prepare('SELECT total_odds FROM bets WHERE id = ?').get(betId).total_odds, corners.odds);
  // Legs the model says cannot all happen are refused (the home side winning with no goal).
  db.prepare("INSERT INTO selections (event_id, market, code, odds_x100, active) VALUES (?, 'ou', 'U0.5', 900, 1)").run(corners.eventId);
  const sel = (m, c) => db.prepare('SELECT id, odds_x100 FROM selections WHERE event_id = ? AND market = ? AND code = ?').get(corners.eventId, m, c);
  const picks = [sel('1x2', '1'), sel('ou', 'U0.5')].map((s) => ({ selectionId: s.id, odds: s.odds_x100 / 100 }));
  assert.throws(() => placeBets(db, user, { mode: 'builder', stakeCents: 100, picks }), /não podem acontecer todas juntas/);
});
