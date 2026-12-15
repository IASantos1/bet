import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, nowIso } from '../server/db.js';
import { seed } from '../server/seed.js';
import { createFeedWatch, feedChecks } from '../server/feedwatch.js';
import { searchGuide } from '../server/panelguide.js';

const T0 = Date.parse('2026-12-15T18:00:00Z');
const MIN = 60_000;

function game(db, { source = 'betby', status = 'scheduled', startIn = 60 * MIN, updatedAgo = 0 } = {}) {
  return Number(db.prepare(`INSERT INTO events (sport, competition, home, away, start_time, status, source, created_at, updated_at)
    VALUES ('futebol', 'Liga', 'A', 'B', ?, ?, ?, ?, ?)`).run(new Date(T0 + startIn).toISOString(), status, source, nowIso(), new Date(T0 - updatedAgo).toISOString()).lastInsertRowid);
}

test('the checks: provider answering, import running, games to bet on, live games moving, settlement keeping up', () => {
  const db = openDb(':memory:');
  seed(db);
  db.prepare("DELETE FROM events").run();
  const betby = { status: () => ({ on: true, lastOkAt: new Date(T0 - 20 * MIN).toISOString(), prematch: 0, live: 0, lastError: 'HTTP 503' }) };
  const winhouseFeed = { enabled: true, status: () => ({ health: { state: 'em_baixo', since: '2026-12-15T17:40:00Z', lastError: 'timeout' } }) };
  const byKey = (list) => Object.fromEntries(list.map((c) => [c.key, c]));
  let c = byKey(feedChecks({ db, now: T0, primary: 'betby', betby, winhouseFeed }));
  assert.equal(c.betby.ok, false);
  assert.match(c.betby.detail, /há 20 min.*HTTP 503/);
  assert.equal(c.betby.severity, 'alta');
  assert.equal(c.winhouse.ok, false);
  assert.equal(c.winhouse.severity, 'media'); // not the main provider
  assert.equal(c['sem-jogos'].ok, false);
  // Healthy: fresh reads, games ahead, live games moving.
  betby.status = () => ({ on: true, lastOkAt: new Date(T0 - MIN).toISOString(), prematch: 300, live: 12 });
  game(db);
  game(db, { status: 'live', startIn: -30 * MIN, updatedAgo: MIN });
  c = byKey(feedChecks({ db, now: T0, primary: 'betby', betby }));
  assert.ok(['betby', 'sem-jogos', 'ao-vivo-parado', 'ao-vivo-preso', 'por-liquidar'].every((k) => c[k].ok), JSON.stringify(c));
  assert.equal(c.winhouse, undefined); // WinHouse off: not checked
  // A live game frozen for 20 min (the only one), one stuck live for 6 h, a finished game with open bets.
  db.prepare("UPDATE events SET updated_at = ? WHERE status = 'live'").run(new Date(T0 - 20 * MIN).toISOString());
  game(db, { status: 'live', startIn: -6 * 60 * MIN, updatedAgo: MIN });
  const fin = game(db, { status: 'finished', startIn: -3 * 60 * MIN, updatedAgo: 90 * MIN });
  const uid = db.prepare("SELECT id FROM users LIMIT 1").get().id;
  const bet = Number(db.prepare("INSERT INTO bets (user_id, type, stake_cents, total_odds, potential_cents, status, created_at) VALUES (?, 'single', 100, 2, 200, 'open', ?)").run(uid, nowIso()).lastInsertRowid);
  const sel = Number(db.prepare("INSERT INTO selections (event_id, market, code, odds_x100, active) VALUES (?, '1x2', '1', 200, 1)").run(fin).lastInsertRowid);
  db.prepare("INSERT INTO bet_legs (bet_id, event_id, selection_id, market, code, odds_x100, status) VALUES (?, ?, ?, '1x2', '1', 200, 'open')").run(bet, fin, sel);
  c = byKey(feedChecks({ db, now: T0, primary: 'betby', betby }));
  assert.equal(c['ao-vivo-preso'].ok, false);
  assert.equal(c['por-liquidar'].ok, false);
  assert.match(c['por-liquidar'].detail, /^1 jogos/);
  db.close();
});

test('an incident opens after two failed checks (push + an OpenAI diagnosis), and closes after two good ones', async () => {
  const db = openDb(':memory:');
  seed(db);
  db.prepare("DELETE FROM events").run();
  game(db);
  let t = T0;
  let lastOk = T0 - 20 * MIN;
  const betby = { status: () => ({ on: true, lastOkAt: new Date(lastOk).toISOString(), prematch: 10, live: 0, lastError: 'HTTP 403 bb-rsn' }) };
  const pushed = [];
  const push = { sendTo: async (id, msg) => pushed.push({ id, ...msg }) };
  const asked = [];
  const openai = { enabled: true, async json(req) { asked.push(req); return { data: { resumo: 'A BETBY está a recusar os pedidos (403).', o_que_verificar: ['A chave BETBY_API_KEY no Railway'] } }; } };
  const w = createFeedWatch(db, { sources: () => ({ primary: 'betby', betby }), push, openai, now: () => t });
  await w.tick();
  assert.equal(w.openCount(), 0, 'one failed check is not enough (no false alarms)');
  t += 2 * MIN; await w.tick();
  assert.equal(w.openCount(), 1);
  assert.match(pushed[0].title, /BETBY sem dados novos/);
  assert.ok(pushed.every((p) => p.id), 'to the administrators');
  await new Promise((ok) => setImmediate(ok));
  const r = w.report();
  assert.match(r.open[0].diagnosis, /recusar os pedidos.*\n• A chave BETBY_API_KEY/s);
  assert.match(asked[0].user, /HTTP 403/);
  t += 2 * MIN; await w.tick();
  assert.equal(pushed.length, pushed.filter((p) => /BETBY/.test(p.title)).length);
  const before = pushed.length;
  lastOk = t; t += MIN; await w.tick();
  assert.equal(w.openCount(), 1, 'one good check does not close it');
  lastOk = t; t += MIN; await w.tick();
  assert.equal(w.openCount(), 0);
  assert.match(pushed.at(-1).title, /Resolvido: BETBY/);
  assert.ok(pushed.length > before);
  assert.equal(w.report().recent.length, 1);
  db.close();
});

test('the panel guide finds where things are', () => {
  assert.match(searchGuide('como configuro a manutenção do site?')[0].onde_e_como, /Painel técnico → Dados ao vivo → Ecrã de manutenção/);
  assert.match(searchGuide('onde crio um acesso para um operador')[0].tema, /Equipa e acessos/);
  assert.match(searchGuide('Instagram publicar automático por horário')[0].onde_e_como, /Configuração/);
  assert.deepEqual(searchGuide('olá'), []);
});
