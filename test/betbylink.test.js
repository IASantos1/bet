import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, nowIso } from '../server/db.js';
import { createBetbyLink, shootoutOf } from '../server/betbylink.js';

const NOW = Date.parse('2026-12-09T20:00:00Z');
const bb = (id, home, away, { sport = '1', startMs = NOW - 110 * 60_000, status = 1, ms = 6, minute = 60, score = ['0', '0'], periods = [], category = 'C', tournament = 'T' } = {}) => ({
  id, desc: { type: 'match', sport, scheduled: Math.floor(startMs / 1000), category, tournament, competitors: [{ name: home }, { name: away }] },
  state: { status, match_status: ms, clock: { match_time: `${minute}:00`, stopped: true } },
  score: { home_score: score[0], away_score: score[1], period_scores: periods }, markets: {},
});
function setup(events) {
  const db = openDb(':memory:');
  const betby = { on: true, stores: { live: new Map(events.map((e) => [e.id, e])), prematch: new Map() }, dict: { categories: { C: { name: 'Japan' }, K: { name: 'Spain' } }, tournaments: { T: { name: 'J.League' }, L: { name: 'LaLiga' } } } };
  const link = createBetbyLink(db, { betby, now: () => NOW });
  const add = (home, away, { status = 'live', start = NOW - 110 * 60_000, score = [0, 0], clock = "60'", competition = 'Japan. J-League', sport = 'futebol' } = {}) => Number(db.prepare(`INSERT INTO events (sport, competition, home, away, start_time, status, home_score, away_score, clock, source, external_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'winhouse', ?, ?, ?)`).run(sport, competition, home, away, new Date(start).toISOString(), status, score[0], score[1], clock, `w${home}`, nowIso(), nowIso()).lastInsertRowid);
  return { db, betby, link, add };
}
const linkOf = (db, id) => db.prepare('SELECT * FROM betby_links WHERE event_id = ?').get(id);

test('layers: names; the live score when names differ; one team clearly the same; nothing at another time', () => {
  const { db, link, add } = setup([
    bb('1', 'Vissel Kobe', 'Shimizu S-Pulse', { score: ['1', '1'], minute: 61 }),
    bb('2', 'Urawa Red Diamonds', 'Kashima Antlers', { score: ['2', '0'], minute: 58 }),
    bb('3', 'Sanfrecce Hiroshima', 'Cerezo Osaka', { score: ['0', '0'] }),
    bb('4', 'Real Betis', 'Getafe', { startMs: NOW + 5 * 3600_000, status: 0, ms: 0 }),
  ]);
  const a = add('Vissel Kobe', 'Shimizu', { score: [1, 1], clock: "60'" });
  const b = add('Urawa Reds', 'Kashima', { score: [2, 0], clock: "59'" });
  const c = add('Hiroshima Sanfrecce FC', 'C-Osaka 1957', { score: [0, 0], clock: "20'" });
  const d = add('Betis', 'Getafe CF', { score: [0, 0] });
  link.run();
  assert.equal(linkOf(db, a).betby_id, '1');
  assert.equal(linkOf(db, b).betby_id, '2'); // same score, same minute
  assert.equal(linkOf(db, c).betby_id, '3'); // one team clearly the same
  assert.equal(linkOf(db, d), undefined);     // BETBY's Betis plays 7 hours later
  // The dictionary learned "Shimizu" = "Shimizu S-Pulse".
  assert.equal(db.prepare("SELECT theirs FROM betby_names WHERE ours = 'shimizu'").get().theirs, 'Shimizu S-Pulse');
});

test('penalties: BETBY\'s shootout shown on the WinHouse game, in our orientation; a wrong pair is dropped', () => {
  const pens = [{ match_status_code: 6, number: 1, home_score: 1, away_score: 0 }, { match_status_code: 7, number: 2, home_score: 0, away_score: 1 },
    { match_status_code: 50, number: 5, home_score: 4, away_score: 3 }];
  const { db, link, add, betby } = setup([bb('9', 'Shimizu S-Pulse', 'Vissel Kobe', { ms: 50, minute: 120, score: ['1', '1'], periods: pens })]);
  const id = add('Vissel Kobe', 'Shimizu S-Pulse', { score: [1, 1], clock: "113'" });
  link.run();
  assert.equal(linkOf(db, id).swapped, 1);
  const s = link.liveOf(id);
  assert.deepEqual(s.shootout, [3, 4]);
  assert.equal(s.clock, 'Pénaltis 3-4');
  assert.deepEqual(shootoutOf({ period_scores: pens }), [4, 3]);
  // A pair whose score keeps disagreeing (not this game after all) is undone after 4 minutes.
  let t = NOW;
  const watch = createBetbyLink(db, { betby, now: () => t });
  betby.stores.live.get('9').score.home_score = '5';
  watch.run();
  assert.ok(linkOf(db, id)); // just now: kept
  t += 5 * 60_000; watch.run();
  assert.equal(linkOf(db, id), undefined);
});

test('by hand (layer 6): links and teaches the dictionary; the link is shown in the admin', () => {
  const { db, link, add } = setup([bb('7', 'Atletico Mineiro', 'Gremio FBPA', { score: ['0', '0'], minute: 5 })]);
  const id = add('CA Mineiro', 'Grêmio', { score: [2, 2], clock: "80'" });
  link.run();
  assert.equal(linkOf(db, id), undefined);
  assert.ok(link.report().unlinked.find((g) => g.id === id).candidates.length);
  assert.equal(link.linkByHand(id, '7'), true);
  assert.equal(linkOf(db, id).how, 'manual');
  assert.equal(db.prepare("SELECT theirs FROM betby_names WHERE ours = 'camineiro'").get().theirs, 'Atletico Mineiro');
  assert.equal(link.unlink(id), true);
});

test('football: the GOAL API as a bridge pairs a game whose WinHouse names do not look like BETBY\'s', async () => {
  const { db, betby, add } = setup([bb('5', 'Wolverhampton Wanderers', 'Nottingham Forest', { score: ['0', '0'], minute: 20 })]);
  const goalApi = { link: async () => ({ home: { name: 'Wolverhampton Wanderers' }, away: { name: 'Nottingham Forest' } }) };
  const link = createBetbyLink(db, { betby, goalApi, now: () => NOW });
  const id = add('Wolves', "Nott'm Forest", { score: [0, 0], clock: "10'" });
  link.run();
  assert.equal(linkOf(db, id), undefined); // the names alone are not enough
  assert.equal(await link.bridge(), 1);
  assert.equal(linkOf(db, id).how, 'GOAL API');
  // And the dictionary learned them: next time no bridge is needed.
  assert.equal(db.prepare("SELECT theirs FROM betby_names WHERE ours = 'wolves'").get().theirs, 'Wolverhampton Wanderers');
});

test('by hand: a BETBY game already paired is refused; unlinking forgets the names it taught', () => {
  const { db, link, add } = setup([bb('8', 'Stusek, Martin', 'Silhan, Petr', { score: ['2', '2'], minute: 5 })]);
  const a = add('Martin Stusek', 'Petr Silhan', { score: [2, 2], clock: "5'" });
  const b = add('Leandro Comoli', 'Julio Amendola', { score: [0, 0], clock: "5'" });
  link.run();
  assert.equal(linkOf(db, a).betby_id, '8');
  assert.equal(link.linkByHand(b, '8'), 'taken');
  assert.equal(link.unlink(a), true);
  assert.equal(link.linkByHand(b, '8'), true);
  assert.ok(db.prepare("SELECT 1 FROM betby_names WHERE ours = 'leandrocomoli'").get());
  link.unlink(b);
  assert.equal(db.prepare("SELECT 1 FROM betby_names WHERE ours = 'leandrocomoli'").get(), undefined);
});
