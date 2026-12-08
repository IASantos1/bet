import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, nowIso, tx } from '../server/db.js';
import { placeBets, settleEvent, settleBetbyLegs } from '../server/betting.js';
import { gradePlayerMarket } from '../server/playermarkets.js';
import { createMatchPicks, playerRef } from '../server/picks.js';
import { createFeatured, builderOdds } from '../server/featured.js';
import { config } from '../server/config.js';

// Barcelona (favourite) v Man City, with each team's markets and both scoring / goals / corners.
function match(db, { hours = 6 } = {}) {
  const ts = nowIso();
  const id = Number(db.prepare(`INSERT INTO events (sport, competition, home, away, start_time, status, source, created_at, updated_at)
    VALUES ('futebol', 'Liga dos Campeões', 'Barcelona', 'Man City', ?, 'scheduled', 'manual', ?, ?)`).run(new Date(Date.now() + hours * 3_600_000).toISOString(), ts, ts).lastInsertRowid);
  const add = (market, code, odds) => db.prepare('INSERT INTO selections (event_id, market, code, odds_x100, active) VALUES (?, ?, ?, ?, 1)').run(id, market, code, odds);
  add('1x2', '1', 202); add('1x2', 'X', 442); add('1x2', '2', 340);
  add('dc', '1X', 135); add('dc', 'X2', 175);
  add('btts', 'Y', 160);
  add('ou', 'O1.5', 125); add('ou', 'O2.5', 165); add('ou', 'O3.5', 260);
  add('tou', '1O1.5', 190); add('tou', '2O1.5', 230);
  add('x', '1300017~Cantos · Total~Mais de (9.5)', 175);
  add('x', '1300015~Cantos · Total 1~Mais de (4.5)', 170); add('x', '1300016~Cantos · Total 2~Mais de (4.5)', 185);
  add('x', '1800017~Remates à Baliza · Total~Mais de (8.5)', 170);
  return id;
}
const SCORERS = [
  { marketId: 40, kind: 'anytime_scorer', player: 'Raphinha', odds: 2.4, side: '1' },
  { marketId: 40, kind: 'anytime_scorer', player: 'Lewandowski', odds: 2.1, side: '1' },
  { marketId: 40, kind: 'anytime_scorer', player: 'Haaland', odds: 1.9, side: '2' },
];
const user = (db) => {
  const id = Number(db.prepare("INSERT INTO users (email, name, birthdate, password_hash, balance_cents, created_at) VALUES ('p@x.pt','P','1990-01-01','x',100000,?)").run(nowIso()).lastInsertRowid);
  return () => db.prepare('SELECT * FROM users WHERE id = ?').get(id);
};

test('"Melhores escolhas": cards for both teams, each card one team\'s story', () => {
  const db = openDb(':memory:');
  const id = match(db);
  const cards = createMatchPicks(db).forEvent(id);
  assert.ok(cards.length >= 6);
  const sideOf = (c) => {
    const names = c.legs.map((l) => `${l.marketName} ${l.label}`).join(' | ');
    return { bar: /Barcelona/.test(names), city: /Man City/.test(names) };
  };
  assert.ok(cards.some((c) => sideOf(c).bar), 'a Barcelona card');
  assert.ok(cards.some((c) => sideOf(c).city), 'a Man City card');
  assert.ok(cards.every((c) => !(sideOf(c).bar && sideOf(c).city)), 'never both teams in one card');
  assert.ok(cards.every((c) => c.legs.every((l) => !l.betby)), 'no scorer without the player markets');
});

test('"Melhores escolhas": with the scorers, a card per team carries one of its own players', () => {
  const db = openDb(':memory:');
  const id = match(db);
  const picks = createMatchPicks(db);
  const cards = picks.forEvent(id, SCORERS);
  const withPlayer = cards.filter((c) => c.legs.some((l) => l.betby));
  assert.ok(withPlayer.length >= 2);
  for (const c of withPlayer) {
    const p = c.legs.filter((l) => l.betby);
    assert.equal(p.length, 1);
    assert.equal(p[0].marketName, 'Marca a qualquer momento');
    const team = SCORERS.find((s) => s.player === p[0].label).side === '1' ? 'Man City' : 'Barcelona';
    assert.ok(!c.legs.some((l) => `${l.marketName} ${l.label}`.includes(team)), `${p[0].label} with the other team's legs`);
    // Priced with the player margin.
    const product = c.legs.reduce((a, l) => a * l.odds, 1);
    assert.ok(c.odds <= Math.round(product * config.builderFactor * config.playerBuilderFactor * 100) / 100 + 0.01);
  }
  assert.ok(withPlayer.some((c) => c.legs.some((l) => l.label === 'Haaland')));
  // The card's boost is found again with the same legs and scorers; a scorer gone drops the card.
  const c = withPlayer[0];
  const legPicks = c.legs.map((l) => (l.betby ? { betby: l.betby } : { selectionId: l.selectionId }));
  assert.deepEqual(picks.boostOf(c.key, legPicks, SCORERS), { key: c.key, pct: c.pct });
  const gone = SCORERS.filter((s) => s.player !== c.legs.find((l) => l.betby).label);
  assert.ok(!picks.forEvent(id, gone).some((x) => x.key === c.key));
  assert.match(playerRef(SCORERS[0]), /^p:40:Raphinha$/);
});

test('bet builder with a scorer: one player, same match, priced with the player margin, settled with both', async () => {
  const db = openDb(':memory:');
  const id = match(db);
  const u = user(db);
  const sel = (m, c) => db.prepare('SELECT id, odds_x100 FROM selections WHERE event_id = ? AND market = ? AND code = ?').get(id, m, c);
  const win = sel('1x2', '1'); const btts = sel('btts', 'Y');
  const scorer = (player, eventId = id) => ({ betby: { eventId, marketId: '40', kind: 'anytime_scorer', player, side: 'home' }, odds: 2.4 });
  const betId = tx(db, () => placeBets(db, u(), { mode: 'builder', stakeCents: 1000, picks: [{ selectionId: win.id, odds: 2.02 }, { selectionId: btts.id, odds: 1.6 }, scorer('Raphinha')] }))[0];
  const bet = db.prepare('SELECT type, total_odds FROM bets WHERE id = ?').get(betId);
  assert.equal(bet.type, 'builder');
  assert.equal(bet.total_odds, Math.round(2.02 * 1.6 * 2.4 * config.builderFactor * config.playerBuilderFactor * 100) / 100);
  assert.equal(builderOdds([{ market: '1x2', code: '1', odds: 2.02 }, { market: 'btts', code: 'Y', odds: 1.6 }, { market: 'pl', code: 'Raphinha', odds: 2.4 }]), bet.total_odds);
  // Two players, or a scorer of another game: refused.
  assert.throws(() => placeBets(db, u(), { mode: 'builder', stakeCents: 100, picks: [{ selectionId: win.id, odds: 2.02 }, scorer('Raphinha'), scorer('Lewandowski')] }), /um só jogador/);
  const other = match(db);
  assert.throws(() => placeBets(db, u(), { mode: 'builder', stakeCents: 100, picks: [{ selectionId: win.id, odds: 2.02 }, scorer('Raphinha', other)] }), /mesmo jogo/);
  assert.throws(() => placeBets(db, u(), { mode: 'builder', stakeCents: 100, picks: [scorer('Raphinha')] }), /2 a 4/);
  // Barcelona win 2-1 and both score; then Raphinha scored: the ticket pays its price.
  tx(db, () => { db.prepare("UPDATE events SET status = 'finished', home_score = 2, away_score = 1 WHERE id = ?").run(id); settleEvent(db, id); });
  assert.equal(db.prepare('SELECT status FROM bets WHERE id = ?').get(betId).status, 'open');
  await settleBetbyLegs(db, { goalApi: { enabled: true, matchReport: async () => ({ players: [{ id: 'r', name: 'Raphinha', team: 'home', goals: 1, assists: 0, yellow: 0, red: 0 }] }) }, grade: gradePlayerMarket });
  const done = db.prepare('SELECT status, payout_cents FROM bets WHERE id = ?').get(betId);
  assert.equal(done.status, 'won');
  assert.equal(done.payout_cents, Math.round(1000 * bet.total_odds));
});

test('"Construa o seu ganho": a card with a featured scorer (his team winning, goals, him scoring)', () => {
  const db = openDb(':memory:');
  const id = match(db);
  for (let i = 0; i < 6; i++) match(db, { hours: 7 + i });
  const scorers = [{ eventId: id, marketId: 40, kind: 'anytime_scorer', player: 'Haaland', odds: 1.9, side: 'away', live: false }];
  let n = 7;
  const f = createFeatured(db, { rng: () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646, scorers: () => scorers });
  const { builders } = f.get();
  assert.equal(builders.length, 6);
  const card = builders.find((b) => b.legs.some((l) => l.betby));
  assert.ok(card, 'a scorer card');
  assert.equal(card.eventId, id);
  assert.equal(card.legs[0].market, '1x2');
  assert.equal(card.legs[0].code, '2'); // Man City, Haaland's side
  assert.equal(card.legs.at(-1).label, 'Haaland');
  assert.equal(card.legs.at(-1).betby.side, 'away');
  assert.equal(card.odds, builderOdds(card.legs));
  // He is no longer offered: the card goes (drawn again without him).
  scorers.length = 0;
  assert.ok(!f.get().builders.some((b) => b.legs.some((l) => l.betby)));
});
