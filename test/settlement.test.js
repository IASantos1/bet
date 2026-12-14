import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, nowIso, tx } from '../server/db.js';
import { createSettlementEngine } from '../server/settlement.js';
import { placeBets, settleEvent } from '../server/betting.js';
import { postTransaction } from '../server/wallet.js';

const H = 3_600_000;
const iso = (ms) => new Date(Date.now() + ms).toISOString();

function setup() {
  const db = openDb(':memory:');
  const { lastInsertRowid } = db.prepare(
    "INSERT INTO users (email, name, birthdate, password_hash, created_at) VALUES ('p@x.pt', 'P', '1990-01-01', 'x', ?)"
  ).run(nowIso());
  const userId = Number(lastInsertRowid);
  tx(db, () => postTransaction(db, userId, 10_000, 'deposit', 'teste'));
  const event = (fields = {}) => {
    const f = { status: 'scheduled', start: iso(2 * H), source: 'manual', ...fields };
    const ts = nowIso();
    const id = Number(db.prepare(
      `INSERT INTO events (sport, competition, home, away, start_time, status, source, created_at, updated_at)
       VALUES ('futebol', 'Liga', 'Casa', 'Fora', ?, ?, ?, ?, ?)`
    ).run(f.start, f.status, f.source, ts, ts).lastInsertRowid);
    db.prepare("INSERT INTO selections (event_id, market, code, odds_x100) VALUES (?, '1x2', '1', 200), (?, 'ou', 'O2.5', 190)").run(id, id);
    return id;
  };
  const bet = (eventId, market = '1x2', code = '1', odds = 2) => {
    const sel = db.prepare('SELECT id FROM selections WHERE event_id = ? AND market = ? AND code = ?').get(eventId, market, code);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    return tx(db, () => placeBets(db, user, { mode: 'single', stakeCents: 1_000, picks: [{ selectionId: sel.id, odds }] }))[0];
  };
  const balance = () => db.prepare('SELECT balance_cents FROM users WHERE id = ?').get(userId).balance_cents;
  return { db, event, bet, balance };
}

test('every settlement is logged with source, result, bets and payout', () => {
  const { db, event, bet } = setup();
  const id = event();
  bet(id, '1x2', '1', 2);
  bet(id, 'ou', 'O2.5', 1.9);
  tx(db, () => {
    db.prepare("UPDATE events SET status = 'finished', home_score = 2, away_score = 1 WHERE id = ?").run(id);
    settleEvent(db, id, { source: 'admin', note: 'teste' });
  });
  const engine = createSettlementEngine(db);
  const [h] = engine.history();
  assert.equal(h.action, 'result');
  assert.equal(h.score, '2 - 1');
  assert.equal(h.betsSettled, 2);
  assert.equal(h.payout, 39); // 20,00 + 19,00
  assert.equal(h.source, 'admin');
  db.close();
});

test('safety net settles finished events that still have open bets', () => {
  const { db, event, bet, balance } = setup();
  const id = event();
  bet(id);
  // Result written without settling (e.g. the process stopped half-way).
  db.prepare("UPDATE events SET status = 'finished', home_score = 1, away_score = 0 WHERE id = ?").run(id);
  const engine = createSettlementEngine(db);
  assert.deepEqual(engine.runOnce(), { settled: 1, voided: 0 });
  assert.equal(db.prepare('SELECT status FROM bets').get().status, 'won');
  assert.equal(balance(), 11_000);
  assert.deepEqual(engine.runOnce(), { settled: 0, voided: 0 }, 'idempotent');
  assert.equal(engine.history()[0].source, 'engine');
  db.close();
});

test('postponed matches are voided after 48 h without a new date', () => {
  const { db, event, bet, balance } = setup();
  const recent = event({ source: 'bzzoiro' });
  const old = event({ source: 'bzzoiro' });
  bet(recent);
  bet(old);
  db.prepare('UPDATE events SET postponed_at = ? WHERE id = ?').run(iso(-2 * H), recent);
  db.prepare('UPDATE events SET postponed_at = ? WHERE id = ?').run(iso(-49 * H), old);
  const engine = createSettlementEngine(db);
  const queue = engine.queue();
  assert.equal(queue.length, 2);
  assert.match(queue.find((q) => q.id === recent).reason, /anulação automática em 46 h/);
  assert.deepEqual(engine.runOnce(), { settled: 0, voided: 1 });
  assert.equal(db.prepare('SELECT status FROM events WHERE id = ?').get(old).status, 'cancelled');
  assert.equal(balance(), 9_000, 'one stake refunded, one still open');
  assert.equal(engine.history()[0].action, 'void');
  db.close();
});

test('queue flags overdue and long-running live matches with what is at stake', () => {
  const { db, event, bet } = setup();
  const overdue = event({ start: iso(-5 * H) });
  const stuck = event({ status: 'live', start: iso(-6 * H) });
  event({ status: 'live', start: iso(-1 * H) }); // normal live match: not flagged
  db.prepare("UPDATE events SET start_time = ? WHERE id = ?").run(iso(2 * H), overdue);
  bet(overdue);
  db.prepare("UPDATE events SET start_time = ? WHERE id = ?").run(iso(-5 * H), overdue);
  const engine = createSettlementEngine(db);
  const q = engine.queue();
  assert.deepEqual(q.map((e) => e.id).sort(), [overdue, stuck].sort());
  const o = q.find((e) => e.id === overdue);
  assert.equal(o.openBets, 1);
  assert.equal(o.openStake, 10);
  assert.equal(o.openPotential, 20);
  assert.match(q.find((e) => e.id === stuck).reason, /Ao vivo há mais de 4 h/);
  const s = engine.summary();
  assert.equal(s.openBets, 1);
  assert.equal(s.maxLiability, 20);
  db.close();
});

test('no ticket stays open forever: legs without a result 72 h after the start are voided', () => {
  const { db, event, bet, balance } = setup();
  const neverLive = event();
  const review = event({ status: 'live' });
  const finished = event();
  const recent = event();
  db.prepare("INSERT INTO selections (event_id, market, code, odds_x100) VALUES (?, 'x', 'x|1500~Cantos~Mais de (8.5)', 180)").run(finished);
  bet(neverLive);
  bet(review);
  bet(finished, 'x', 'x|1500~Cantos~Mais de (8.5)', 1.8);
  bet(recent);
  db.prepare('UPDATE events SET start_time = ? WHERE id IN (?, ?, ?)').run(iso(-73 * H), neverLive, review, finished);
  db.prepare("UPDATE events SET review_reason = 'WinHouse: saiu do ao vivo ao minuto 80' WHERE id = ?").run(review);
  db.prepare("UPDATE events SET status = 'finished', home_score = 1, away_score = 0, start_time = ? WHERE id = ?").run(iso(-73 * H), finished);
  db.prepare('UPDATE events SET start_time = ? WHERE id = ?').run(iso(-10 * H), recent);
  const engine = createSettlementEngine(db);
  assert.match(engine.queue().find((q) => q.id === recent).reason, /anulação automática em 62 h/);
  assert.deepEqual(engine.runOnce(), { settled: 0, voided: 3 });
  assert.equal(balance(), 9_000, 'three stakes back, the recent one still open');
  assert.equal(db.prepare('SELECT status FROM events WHERE id = ?').get(neverLive).status, 'cancelled');
  assert.equal(db.prepare('SELECT status FROM events WHERE id = ?').get(finished).status, 'finished', 'a finished game keeps its result');
  assert.deepEqual(db.prepare("SELECT status FROM bets ORDER BY id").all().map((b) => b.status), ['void', 'void', 'void', 'open']);
  assert.deepEqual(engine.runOnce(), { settled: 0, voided: 0 }, 'idempotent');
  db.close();
});

test('provider markets: a set / half winner or total read from the period scores; the unreadable ones voided 2 h after the end', async () => {
  const { specialOutcome } = await import('../server/markets.js');
  // Pure reading.
  const sets = [[4, 6], [6, 3], [3, 6]];
  assert.equal(specialOutcome('11~1.º set - Vencedor~2', { periods: sets }), 'won');
  assert.equal(specialOutcome('11~1.º set - Vencedor~1', { periods: sets }), 'lost');
  assert.equal(specialOutcome('12~2.º set - Total de jogos~Mais (8.5)', { periods: sets }), 'won');
  assert.equal(specialOutcome('13~1st half winner~X', { periods: [[1, 1], [0, 2]] }), 'won');
  assert.equal(specialOutcome('14~2.º tempo - Total~Menos (1.5)', { periods: [[1, 1], [0, 2]] }), 'lost');
  assert.equal(specialOutcome('15~Vencedor~Casa', { home: 2, away: 1, homeName: 'Casa' }), 'won');
  assert.equal(specialOutcome('11~1.º set - Vencedor~2', { periods: null }), null); // no set scores: waits
  assert.equal(specialOutcome('16~Marcador do primeiro golo~Ronaldo', {}), null);    // cannot be read

  const { db, event, bet, balance } = setup();
  const add = (id, code) => db.prepare("INSERT INTO selections (event_id, market, code, odds_x100) VALUES (?, 'x', ?, 134)").run(id, code);
  // Tennis: the tracker kept each set's games; the "1.º set - Vencedor 2" ticket wins at the end.
  const t = event();
  db.prepare("UPDATE events SET sport = 'tenis' WHERE id = ?").run(t);
  add(t, '11~1.º set - Vencedor~2');
  bet(t, 'x', '11~1.º set - Vencedor~2', 1.34);
  db.prepare("UPDATE events SET status = 'finished', home_score = 1, away_score = 2, live_detail = ? WHERE id = ?").run(JSON.stringify({ sets }), t);
  tx(db, () => settleEvent(db, t, { source: 'feed' }));
  assert.equal(balance(), 10_000 - 1_000 + 1_340);
  // Football: a market nobody can read waits, then is voided (stake back) 2 h after the end.
  const f = event();
  add(f, '16~Marcador do primeiro golo~Ronaldo');
  bet(f, 'x', '16~Marcador do primeiro golo~Ronaldo', 1.34);
  db.prepare("UPDATE events SET status = 'finished', home_score = 1, away_score = 0, updated_at = ? WHERE id = ?").run(iso(-1 * H), f);
  tx(db, () => settleEvent(db, f, { source: 'feed' }));
  const engine = createSettlementEngine(db);
  engine.runOnce();
  assert.equal(db.prepare("SELECT status FROM bets ORDER BY id DESC").get().status, 'open'); // only 1 h ago
  db.prepare('UPDATE events SET updated_at = ? WHERE id = ?').run(iso(-3 * H), f);
  engine.runOnce();
  assert.equal(db.prepare("SELECT status FROM bets ORDER BY id DESC").get().status, 'void');
  assert.equal(balance(), 10_000 - 1_000 + 1_340);
  db.close();
});

test('tennis: set and games markets read from complete sets only; anything partial waits', async () => {
  const { tennisOutcome, completeSets } = await import('../server/markets.js');
  const sets = [[6, 4], [3, 6], [7, 5]]; // 2-1 in sets; games 16-15 (31)
  const r = (code, extra = {}) => tennisOutcome(code, { sets, home: 2, away: 1, ...extra });
  // Set markets, on the final score in sets.
  assert.equal(r('1079~Apostas por Set~2:1'), 'won');
  assert.equal(r('1079~Apostas por Set~2:0'), 'lost');
  assert.equal(r('2721~Menos / Mais sets~Mais de 2.5'), 'won');
  assert.equal(r('2721~Menos / Mais sets~Menos de 2.5'), 'lost');
  assert.equal(r('1874~Handicap Asiático de Set~1 (-1.5)'), 'lost');
  assert.equal(r('1874~Handicap Asiático de Set~2 (-1.5)'), 'won'); // the home side's line: away +1.5
  assert.equal(r('1874~Handicap Asiático de Set~2 (1.5)'), 'lost'); // away -1.5
  // A set's winner.
  assert.equal(r('1081~1.º set - Vencedor~1'), 'won');
  assert.equal(r('1082~2° Set - Vencedor~1'), 'lost');
  // Games markets, on every set.
  assert.equal(r('1080~Total de Jogos - Mais/Menos~Mais de 21.5'), 'won');
  assert.equal(r('1080~Total de Jogos - Mais/Menos~Menos de (31.0)'), 'void'); // whole line hit
  assert.equal(r('1279~Total de Jogos - Ímpar / Par~Ímpar'), 'won');
  assert.equal(r('1279~Total de Jogos - Ímpar / Par~Par'), 'lost');
  assert.equal(r('1881~Handicap asiático de Jogos~1 (-1.5)'), 'lost'); // 16 - 1.5 < 15
  assert.equal(r('1881~Handicap asiático de Jogos~1 (-0.5)'), 'won');
  assert.equal(r('1881~Handicap asiático de Jogos~2 (-1.0)'), 'void');  // away +1: 15 + 1 = 16
  assert.equal(r('1881~Handicap asiático de Jogos~1 (-0.25)'), null);  // quarter line: operator
  assert.equal(r('1872~Jogador 1 - Total de Jogos - Mais/Menos~Mais de 15.5'), 'won');
  assert.equal(r('1878~Jogador 2 - Total de Jogos - Mais/Menos~Mais de 15.5'), 'lost');
  // Partial or inconsistent sets: the games markets wait (a set still running, a missing set, sets
  // that do not add up to the final score); a finished set still settles its winner.
  const running = { sets: [[6, 4], [3, 6], [5, 4]] };
  assert.equal(r('1080~Total de Jogos - Mais/Menos~Mais de 21.5', running), null);
  assert.equal(r('1081~1.º set - Vencedor~1', running), 'won');
  assert.equal(r('1080~Total de Jogos - Mais/Menos~Mais de 21.5', { sets: [[6, 4], [3, 6]] }), null);
  assert.equal(r('1080~Total de Jogos - Mais/Menos~Mais de 21.5', { sets: null }), null);
  assert.equal(r('1082~2° Set - Vencedor~1', { sets: [[6, 4], [6, 6]] }), null);
  assert.equal(completeSets([[6, 4], [7, 7]], 2, 0), null);
  // A retirement: only a finished set's winner stands.
  assert.equal(r('1079~Apostas por Set~2:1', { retired: true }), null);
  assert.equal(r('1080~Total de Jogos - Mais/Menos~Mais de 21.5', { retired: true }), null);
  assert.equal(r('1081~1.º set - Vencedor~1', { retired: true }), 'won');
  // Labels it does not understand wait too.
  assert.equal(r('1079~Apostas por Set~Outro'), null);

  // Settled by the engine on a finished match (sets from the tracker in live_detail).
  const { db, event, bet, balance } = setup();
  const add = (id, code) => db.prepare("INSERT INTO selections (event_id, market, code, odds_x100) VALUES (?, 'x', ?, 200)").run(id, code);
  const t = event();
  db.prepare("UPDATE events SET sport = 'tenis' WHERE id = ?").run(t);
  add(t, '1079~Apostas por Set~2:1');
  bet(t, 'x', '1079~Apostas por Set~2:1', 2);
  db.prepare("UPDATE events SET status = 'finished', home_score = 2, away_score = 1, live_detail = ? WHERE id = ?").run(JSON.stringify({ sets }), t);
  tx(db, () => settleEvent(db, t, { source: 'feed' }));
  assert.equal(balance(), 10_000 - 1_000 + 2_000);
  db.close();
});

test('provider markets read from the score: every family that the score decides, nothing guessed', async () => {
  const { specialOutcome: so } = await import('../server/markets.js');
  const fb = { home: 2, away: 1, periods: [[1, 1], [1, 0]], homeName: 'Benfica', awayName: 'Porto' };
  // Double chance, draw no bet (full time and a half).
  assert.equal(so('1~Dupla Hipótese~1X', fb), 'won');
  assert.equal(so('1~Double Chance~X2', fb), 'lost');
  assert.equal(so('1~1° Tempo - Dupla Hipótese~12', fb), 'lost'); // 1-1 at half time
  assert.equal(so('1~Empate Anula Aposta~Benfica', fb), 'won');
  assert.equal(so('1~1° Tempo - Empate anula aposta~1', fb), 'void');
  // Both teams to score, a goal in both halves.
  assert.equal(so('1~Ambas as equipas marcam~Sim', fb), 'won');
  assert.equal(so('1~2° Tempo - Ambas Marcam~Sim', fb), 'lost');
  assert.equal(so('1000032~Goal In Both Halves~Sim', fb), 'won');
  assert.equal(so('1000032~Goal In Both Halves~Não', { ...fb, periods: [[0, 0], [2, 1]] }), 'won');
  // Totals: match, team, half; whole lines push, quarter lines wait.
  assert.equal(so('1018~Total Goals - Over / Under~Mais de (2.5)', fb), 'won');
  assert.equal(so('1018~Total Goals - Over / Under~Menos de (3)', fb), 'void');
  assert.equal(so('1018~Total Goals - Over / Under~Mais de (2.25)', fb), null);
  assert.equal(so('1~Total de Golos - Equipa da Casa~Mais de (1.5)', fb), 'won');
  assert.equal(so('1~Porto - Total de golos~Mais de (0.5)', fb), 'won');
  assert.equal(so('1~Total 2~Mais de (1.5)', fb), 'lost');
  assert.equal(so('1054~1° Tempo - Total de Golos - Mais / Menos~Menos de (1.5)', fb), 'lost');
  // Odd / even, correct score, exact goals.
  assert.equal(so('1~Total de Golos Ímpar/Par~Ímpar', fb), 'won');
  assert.equal(so('1~Resultado Exato~2:1', fb), 'won');
  assert.equal(so('1~1° Tempo - Resultado Exato~1-1', fb), 'won');
  assert.equal(so('1~Resultado Exato~Outro', fb), null);
  assert.equal(so('1~Golos Exatos~3', fb), 'won');
  assert.equal(so('1~Golos Exatos~4+', fb), 'lost');
  // Handicaps: asian (half and whole lines), european.
  assert.equal(so('1011~Handicap Asiático~1 (-1.5)', fb), 'lost');
  assert.equal(so('1011~Handicap Asiático~2 (-1)', fb), 'void'); // the home side's line: away +1
  assert.equal(so('1011~Handicap Asiático~2 (-1.5)', fb), 'won');
  assert.equal(so('1011~Handicap Asiático~2 (+1.25)', fb), null);
  assert.equal(so('1~Handicap Europeu~X (0:1)', fb), 'won');
  assert.equal(so('1~Handicap Europeu~1 (0:1)', fb), 'lost');
  // Half time / full time, "1x2 & total".
  assert.equal(so('1012~1st Half / Fulltime~X/1', fb), 'won');
  assert.equal(so('1012~1st Half / Fulltime~1/1', fb), 'lost');
  assert.equal(so('2412~1x2 & Total Goals - Over / Under 1.5~1&Mais de (1.5)', fb), 'won');
  assert.equal(so('2412~1x2 & Total Goals - Over / Under 1.5~2&Mais de (1.5)', fb), 'lost');
  // Winner of a half / the match.
  assert.equal(so('1014~1° Tempo - 1x2~X', fb), 'won');
  assert.equal(so('1~2° Tempo - 1x2~1', fb), 'won');
  // Never read from the score: players, goal times, next goal, corners (their own reader)…
  for (const c of ['1000050~Next Goal~Casa', '1008201~Golo de Cabeça~Sim', '1~Marcador a qualquer momento~Ronaldo', '1~Minuto do primeiro golo~1-15',
    '1300017~Cantos · Total~Mais de (8.5)', '1~Margem de vitória~Casa por 1', '1~Equipa vence a zero~Sim', '1~Metade com mais golos~2.º tempo']) {
    assert.equal(so(c, fb), null, c);
  }
  // Without the period's score: waits.
  assert.equal(so('1~1° Tempo - Ambas Marcam~Sim', { ...fb, periods: null }), null);
  // Ice hockey: full-time markets on the regulation score; with overtime on the final one.
  const hk = { home: 3, away: 2, regHome: 2, regAway: 2, periods: null };
  assert.equal(so('1~Total~Mais de (4.5)', hk), 'lost');
  assert.equal(so('1~Total (incl. prolongamento)~Mais de (4.5)', hk), 'won');
  assert.equal(so('1000300~European Handicap Including Overtime~1 (0:1)', hk), 'lost'); // 3-3: draw
  assert.equal(so('1~Vencedor~1', hk), null); // regulation draw: did the market count overtime? the operator
  assert.equal(so('1~Vencedor (incl. prolongamento)~1', hk), 'won');
  // Sports scored in sets: games / points totals are never read from the sets; sets totals are.
  const tn = { home: 2, away: 1, periods: [[6, 4], [3, 6], [6, 2]], sport: 'tenis' };
  assert.equal(so('9~Total de Jogos~Mais de (20.5)', tn), null);
  assert.equal(so('9~Total de sets~Mais de (2.5)', tn), 'won');
  assert.equal(so('9~Resultado Exato~2:1', tn), 'won');
  assert.equal(so('9~3.º set - Total de jogos~Mais de (8.5)', tn), 'lost');
  assert.equal(so('9~Total de pontos~Mais de (180.5)', { home: 3, away: 1, sport: 'voleibol' }), null);
  // Combat sports and cricket: the winner only.
  assert.equal(so('9~Vencedor~1', { home: 1, away: 0, sport: 'boxe' }), 'won');
  assert.equal(so('9~Total de rondas~Mais de (8.5)', { home: 1, away: 0, sport: 'boxe' }), null);
  assert.equal(so('9~Total~Mais de (0.5)', { home: 1, away: 0, sport: 'mma' }), null);
  // A retired tennis match: only the winner stands.
  assert.equal(so('1~Total de sets~Mais de (2.5)', { home: 1, away: 0, retired: true }), null);
});

test('WinHouse numbered markets (the catalog\'s real names and selections) settle from the score, halves and counts', async () => {
  const { extraPrices } = await import('../server/winhouse.js');
  const { specialOutcome } = await import('../server/markets.js');
  // The selection as the site stores it: the page's market and selection through the same reader.
  const code = (mid, market, sel, special = null) => {
    const keys = Object.keys(extraPrices([{ oddId: 1, price: 1.9, selection: sel, marketId: mid, marketName: market, special }], { sport: 'futebol' }));
    assert.equal(keys.length, 1, `${market} ${sel}`);
    return keys[0].slice(2);
  };
  // 2-1 (1-1 at half time, 1-0 after it); 7 corners (4-3), 5 yellow cards (2-3), final.
  const ctx = { home: 2, away: 1, periods: [[1, 1], [1, 0]], sport: 'futebol', stats: { corners: [4, 3], yellow: [2, 3], final: true } };
  const so = (mid, market, sel, special) => specialOutcome(code(mid, market, sel, special), ctx);
  const cases = [
    [1000087, '3 vias Total', 'over', '2', 'won'], [1000087, '3 vias Total', 'Exactly', '3', 'won'], [1000087, '3 vias Total', 'under', '3', 'lost'],
    [1000088, 'Total Individual 3 vias 1', 'Exactly', '2', 'won'], [1000089, 'Total Individual 3 vias 2', 'under', '1', 'lost'],
    [1009939, 'Número Exato', '3 - yes', null, 'won'], [1009939, 'Número Exato', '1 or Less - no', null, 'won'], [1009939, 'Número Exato', '4 or More - yes', null, 'lost'],
    [1002866, 'Equipa 1 Vence Sem Sofrer Golos', 'yes', null, 'lost'], [1000852, 'Vence Sem Sofrer', 'no', null, 'won'],
    [1010106, '1X + Equipa 1 Total', '1X and over - yes', '1.5', 'won'], [1009429, 'Dupla hipótese + Equipa 2 Total', '12 and over - yes', '1.5', 'lost'],
    [1007961, 'Multi Golo', 'Multi goal 2-3', null, 'won'], [1007961, 'Multi Golo', 'Multi goal 0-2', null, 'lost'],
    [1002444, 'Total e Ambas Marcam', 'both To Score + TO - yes', '2.5', 'won'], [1002987, 'W1 + Total 1', 'W1 and Total 1 over - yes', '1.5', 'won'],
    [1002989, 'W2 + Total 2', 'W2 and Total 2 under - no', '1.5', 'won'],
    [1012, '1° Tempo / Fim do jogo', 'x/1', null, 'won'], [1064, '2° Tempo - 1x2', '1', null, 'won'], [1500, '2° Tempo - Ambas Marcam', 'no', null, 'won'],
    [1100015, '1° Tempo · Total 1', 'over', '0.5', 'won'], [1200062, '2° Tempo · Total 2', 'under', '0.5', 'won'],
    [1100136, '1° Tempo · Resultado Exato', '1-1', null, 'won'], [1108863, '1° Tempo · Resultado Exato (17Way)', 'Correct Score 1-0 (17Way)', null, 'lost'],
    [1010037, 'Equipa 1 Marca em Ambos os Tempos', 'yes', null, 'won'], [1010038, 'Equipa 2 Marca em Ambos os Tempos', 'yes', null, 'lost'],
    [1010046, 'Equipa 1 Vence Ambos os Tempos', 'yes', null, 'lost'], [1000043, 'Equipa 1 Vence Qualquer Tempo', 'yes', null, 'won'],
    [1000018, 'Marca em Cada Tempo', '1 > 2', null, 'won'], [1000071, 'Tempo/Tempo', 'X/W1', null, 'won'], [1010048, 'Empate em Ambos os Tempos', 'no', null, 'won'],
    [1003239, 'Tempos Vencidos por Equipas Diferentes', 'yes', null, 'lost'], [1000032, 'Golo em Ambos os Tempos', 'yes', null, 'won'],
    [1000860, 'Ambas Marcam em Ambos os Tempos', 'yes', null, 'lost'], [1003011, 'Total por Tempos', 'first half over 0.5 and second half over 1.5 - yes', null, 'lost'],
    [1000275, 'Alguma Equipa Vence por', 'By Goal(s) - yes', '1', 'won'], [1002440, 'Golos da Equipa', 'no Goals', null, 'lost'],
    [1009913, 'Resultado do Jogo ou Total', 'W2 or over', '2.5', 'won'], [1009914, 'Resultado do Jogo ou Ambas Marcam', 'X or both Not To Score', null, 'lost'],
    [1003005, 'Resultado + Número de Golos', 'W1 and Number Of Goals 2-3 - yes', null, 'won'], [1002876, 'Equipa 1 Marca N Golos', '1 - 2 Goals - yes', null, 'won'],
    [1000829, 'HT-FT + Total', 'W1/W1 and TO - yes', '2.5', 'lost'], [1003007, 'Resultado do 1° Tempo ou do Jogo', 'W1 - yes', null, 'won'],
    [1004, 'Handicap', '2', '0:2', 'won'], [1736, '1° Tempo - Handicap', 'x', '0:1', 'lost'], [2054, 'Ambas Marcam & Total de Golos - Mais / Menos (2.5)', 'yes/over', '2.5', 'won'],
    [2413, '1x2 & Total de Golos - Mais / Menos 2.5', '1&over', '2.5', 'won'], [1209, 'Equipa Fora - Total de Golos - Exato', '1', null, 'won'],
    // Corners and yellow cards: the whole match, from the final counts.
    [1300001, 'Cantos · 1X2', '1', null, 'won'], [1300002, 'Cantos · Handicap', '2', '-1.5', 'won'], [1300027, 'Cantos · Handicap europeu', '0:1 X', null, 'won'],
    [1300087, 'Cantos · 3 vias Total', 'Exactly', '7', 'won'], [1500008, 'Cartões Amarelos · Dupla hipótese', '2X', null, 'won'],
    [1500017, 'Cartões Amarelos · Total', 'over', '4.5', 'won'], [1300099, 'Cantos · Total Asiático', 'over', '7.25', null],
  ];
  for (const [mid, market, sel, special, want] of cases) assert.equal(so(mid, market, sel, special), want, `${market} · ${sel} ${special ?? ''}`);
  // Never guessed: goal times, next / last goal, corners of a half, counts not final.
  for (const [mid, market, sel] of [[1008015, 'Tempo do Primeiro Golo', '1-27 Mins'], [1000154, 'Último Golo', 'Team 1'], [1198, 'Próximo golo', '1'],
    [1600017, 'Cantos · 1° Tempo · Total', 'over'], [1010034, 'Alguma Equipa Vence de Reviravolta', 'yes'], [1009406, 'Resultado Após Dois Golos', '2:0'],
    [1000303, 'Resultado no Minuto', 'W1 In Minute'], [1002418, 'Mantém a Baliza a Zeros', 'Team 1']]) {
    assert.equal(so(mid, market, sel, mid === 1600017 ? '3.5' : null), null, market);
  }
  assert.equal(specialOutcome(code(1300001, 'Cantos · 1X2', '1'), { ...ctx, stats: { corners: [4, 3], final: false } }), null);
  // Without the halves: the half markets wait.
  assert.equal(specialOutcome(code(1010037, 'Equipa 1 Marca em Ambos os Tempos', 'yes'), { ...ctx, periods: null }), null);
});

test('in-play: a goal-total leg already decided is settled live, after the VAR delay', () => {
  const { db, balance } = setup();
  const ts = nowIso();
  const id = Number(db.prepare(
    `INSERT INTO events (sport, competition, home, away, start_time, status, home_score, away_score, source, created_at, updated_at)
     VALUES ('futebol', 'Liga', 'Casa', 'Fora', ?, 'live', 2, 0, 'manual', ?, ?)`
  ).run(iso(-30 * 60_000), ts, ts).lastInsertRowid);
  // Selections for the markets under test.
  for (const [m, c] of [['ou', 'O1.5'], ['ou', 'U1.5'], ['ou', 'O2.5'], ['tou', '1O0.5'], ['btts', 'Y']]) {
    db.prepare('INSERT INTO selections (event_id, market, code, odds_x100) VALUES (?, ?, ?, 200)').run(id, m, c);
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(db.prepare('SELECT id FROM users').get().id);
  const place = (market, code) => {
    const sel = db.prepare('SELECT id FROM selections WHERE event_id = ? AND market = ? AND code = ?').get(id, market, code);
    return tx(db, () => placeBets(db, user, { mode: 'single', stakeCents: 1_000, picks: [{ selectionId: sel.id, odds: 2 }] }))[0];
  };
  const over15 = place('ou', 'O1.5');   // 2 goals → won for good
  const under15 = place('ou', 'U1.5');  // 2 goals → lost for good
  const over25 = place('ou', 'O2.5');   // only 2 goals → still open
  const team1 = place('tou', '1O0.5');  // home has 2 → won
  const btts = place('btts', 'Y');      // away still 0 → open
  const statusOf = (b) => db.prepare('SELECT status FROM bets WHERE id = ?').get(b).status;
  const engine = createSettlementEngine(db, { inPlayVarSeconds: 60 });

  // VAR guard: the score has only just changed → nothing settles yet.
  db.prepare('UPDATE events SET score_at = ? WHERE id = ?').run(iso(-10_000), id);
  assert.deepEqual(engine.runOnce(), { settled: 0, voided: 0 });
  assert.equal(statusOf(over15), 'open');

  // Score held past the VAR delay → the decided legs settle, the rest stay open.
  db.prepare('UPDATE events SET score_at = ? WHERE id = ?').run(iso(-70_000), id);
  const r = engine.runOnce();
  assert.equal(r.settled, 1);
  assert.equal(statusOf(over15), 'won');
  assert.equal(statusOf(team1), 'won');
  assert.equal(statusOf(under15), 'lost');
  assert.equal(statusOf(over25), 'open', 'over 2.5 not reached yet');
  assert.equal(statusOf(btts), 'open', 'away has not scored');
  assert.equal(balance(), 10_000 - 5_000 + 2_000 + 2_000, '5 stakes out, two €20 wins back');
  assert.deepEqual(engine.runOnce(), { settled: 0, voided: 0 }, 'idempotent');
  db.close();
});

test('in-play: first-half markets settle at half-time; second-half overs lock as goals come', () => {
  const { db } = setup();
  const ts = nowIso();
  // 1st half ended 1-0; in the 2nd half it is now 2-0 (one goal since the break).
  const id = Number(db.prepare(
    `INSERT INTO events (sport, competition, home, away, start_time, status, home_score, away_score, ht_home, ht_away, source, created_at, updated_at)
     VALUES ('futebol', 'Liga', 'Casa', 'Fora', ?, 'live', 2, 0, 1, 0, 'manual', ?, ?)`
  ).run(iso(-60 * 60_000), ts, ts).lastInsertRowid);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(db.prepare('SELECT id FROM users').get().id);
  const place = (market, code) => {
    db.prepare('INSERT INTO selections (event_id, market, code, odds_x100) VALUES (?, ?, ?, 200)').run(id, market, code);
    const sel = db.prepare('SELECT id FROM selections WHERE event_id = ? AND market = ? AND code = ?').get(id, market, code);
    return tx(db, () => placeBets(db, user, { mode: 'single', stakeCents: 1_000, picks: [{ selectionId: sel.id, odds: 2 }] }))[0];
  };
  const h1win = place('pw', '1:1');     // 1st half 1-0 → home wins → won
  const h1draw = place('pw', '1:X');    // 1st half → not a draw → lost
  const h1o05 = place('pou', '1:O0.5'); // 1st half total 1 → won
  const h2o05 = place('pou', '2:O0.5'); // 2nd half 1 goal → won
  const h2o15 = place('pou', '2:O1.5'); // 2nd half only 1 → open
  const statusOf = (b) => db.prepare('SELECT status FROM bets WHERE id = ?').get(b).status;
  const engine = createSettlementEngine(db, { inPlayVarSeconds: 60 });
  db.prepare('UPDATE events SET score_at = ? WHERE id = ?').run(iso(-70_000), id);
  engine.runOnce();
  assert.equal(statusOf(h1win), 'won');
  assert.equal(statusOf(h1draw), 'lost');
  assert.equal(statusOf(h1o05), 'won');
  assert.equal(statusOf(h2o05), 'won');
  assert.equal(statusOf(h2o15), 'open', '2nd-half over 1.5 not reached');
  db.close();
});

test('in-play: a first-half winner does not settle mid-half (only an over locks early)', () => {
  const { db } = setup();
  const ts = nowIso();
  // Still in the 1st half (no half-time score yet), 1-0 now.
  const id = Number(db.prepare(
    `INSERT INTO events (sport, competition, home, away, start_time, status, home_score, away_score, source, created_at, updated_at)
     VALUES ('futebol', 'Liga', 'Casa', 'Fora', ?, 'live', 1, 0, 'manual', ?, ?)`
  ).run(iso(-20 * 60_000), ts, ts).lastInsertRowid);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(db.prepare('SELECT id FROM users').get().id);
  const place = (market, code) => {
    db.prepare('INSERT INTO selections (event_id, market, code, odds_x100) VALUES (?, ?, ?, 200)').run(id, market, code);
    const sel = db.prepare('SELECT id FROM selections WHERE event_id = ? AND market = ? AND code = ?').get(id, market, code);
    return tx(db, () => placeBets(db, user, { mode: 'single', stakeCents: 1_000, picks: [{ selectionId: sel.id, odds: 2 }] }))[0];
  };
  const h1win = place('pw', '1:1');     // could still change before the break → open
  const h1o05 = place('pou', '1:O0.5'); // a goal already fell in the half → won
  const statusOf = (b) => db.prepare('SELECT status FROM bets WHERE id = ?').get(b).status;
  const engine = createSettlementEngine(db, { inPlayVarSeconds: 60 });
  db.prepare('UPDATE events SET score_at = ? WHERE id = ?').run(iso(-70_000), id);
  engine.runOnce();
  assert.equal(statusOf(h1win), 'open', 'half winner waits for the break');
  assert.equal(statusOf(h1o05), 'won');
  db.close();
});

test('tennis in play: over / under 2.5 sets is decided as soon as the 3rd set starts', async () => {
  const { settleLiveGoals } = await import('../server/betting.js');
  const { db, event, bet } = setup();
  const id = event();
  db.prepare("UPDATE events SET sport = 'tenis' WHERE id = ?").run(id);
  db.prepare("INSERT INTO selections (event_id, market, code, odds_x100) VALUES (?, 'ou', 'U2.5', 190)").run(id);
  const over = bet(id, 'ou', 'O2.5', 1.9);
  const under = bet(id, 'ou', 'U2.5', 1.9);
  const legOf = (b) => db.prepare('SELECT status FROM bet_legs WHERE bet_id = ?').get(b.id ?? b.betId ?? b).status;
  const old = new Date(Date.now() - 120_000).toISOString();
  // 1-1 in sets, 2nd set just over: nothing yet.
  db.prepare("UPDATE events SET status = 'live', home_score = 1, away_score = 1, period_scores = ?, score_at = ? WHERE id = ?").run(JSON.stringify([[6, 4], [3, 6]]), old, id);
  tx(db, () => settleLiveGoals(db, id, { varDelayMs: 60_000 }));
  assert.equal(legOf(over), 'open');
  // The 3rd set starts.
  db.prepare('UPDATE events SET period_scores = ? WHERE id = ?').run(JSON.stringify([[6, 4], [3, 6], [0, 0]]), id);
  tx(db, () => settleLiveGoals(db, id, { varDelayMs: 60_000 }));
  assert.equal(legOf(over), 'won');
  assert.equal(legOf(under), 'lost');
  db.close();
});

test('Early Win price: below the 1X2 (as other books: 1.41 / 5.10 / 6.90 → about 1.38 / 6.0)', async () => {
  const { earlyOddsX100, earlyOddsOf } = await import('../server/earlywin.js');
  const p = earlyOddsX100(141, 510, 690, 2);
  assert.equal(p[1], 138);
  assert.ok(p[2] >= 595 && p[2] <= 615, String(p[2]));
  // A close game: both a little lower; never above the 1X2; 3 goals ahead is worth less than 2.
  const q = earlyOddsX100(250, 320, 290, 2);
  assert.ok(q[1] < 250 && q[1] > 230 && q[2] < 290 && q[2] > 265);
  const r = earlyOddsX100(141, 510, 690, 3);
  assert.ok(r[1] >= p[1] && r[2] > p[2] && r[2] <= 690);
  // Without the draw (or a closed one) there is no Early Win price.
  assert.equal(earlyOddsOf([{ market: '1x2', code: '1', odds_x100: 141, active: 1 }, { market: '1x2', code: '2', odds_x100: 690, active: 1 }]), null);
  assert.equal(earlyOddsX100(141, 0, 690), null);
});

test('early payout: an Early Win pick (its own price) is paid as won once its team leads by 2 (after the VAR delay)', async () => {
  const { settleEarlyPayout } = await import('../server/betting.js');
  const { earlyOddsX100 } = await import('../server/earlywin.js');
  const { db, event, bet } = setup();
  const user = db.prepare('SELECT * FROM users LIMIT 1').get();
  const place = (id, code, odds, early = true) => {
    const sel = db.prepare("SELECT id FROM selections WHERE event_id = ? AND market = '1x2' AND code = ?").get(id, code);
    return tx(db, () => placeBets(db, user, { mode: 'single', stakeCents: 1_000, picks: [{ selectionId: sel.id, odds, early }] }))[0];
  };
  const withDraw = (id) => db.prepare("INSERT INTO selections (event_id, market, code, odds_x100) VALUES (?, '1x2', 'X', 340), (?, '1x2', '2', 380)").run(id, id);
  // A small league: no Early Win.
  const small = event();
  withDraw(small);
  assert.throws(() => place(small, '1', 1.9), /Early Win indisponível/);
  const id = event();
  withDraw(id);
  db.prepare("UPDATE events SET competition = 'Inglaterra. Premier League' WHERE id = ?").run(id);
  const price = earlyOddsX100(200, 340, 380)[1];
  assert.ok(price < 200);
  // The plain 1X2 price is refused for an Early Win pick: the odd is Early Win's own.
  assert.throws(() => place(id, '1', 2), (e) => e.status === 409 && e.extra.changes[0].odds === price / 100);
  // A plain 1X2 pick on the same game is not Early Win.
  const plain = bet(id, '1x2', '1', 2);
  assert.equal(db.prepare('SELECT early_goals FROM bet_legs WHERE bet_id = ?').get(plain).early_goals, null);
  const betId = place(id, '1', price / 100);
  const leg = db.prepare('SELECT odds_x100, early_goals FROM bet_legs WHERE bet_id = ?').get(betId);
  assert.deepEqual({ ...leg }, { odds_x100: price, early_goals: 2 });
  assert.equal(db.prepare('SELECT early_goals FROM bets WHERE id = ?').get(betId).early_goals, 2);
  const old = new Date(Date.now() - 120_000).toISOString();
  db.prepare("UPDATE events SET status = 'live', home_score = 1, away_score = 0, score_at = ? WHERE id = ?").run(old, id);
  tx(db, () => settleEarlyPayout(db));
  assert.equal(db.prepare('SELECT status FROM bets WHERE id = ?').get(betId).status, 'open');
  // 2-0, held for the VAR delay: paid.
  db.prepare('UPDATE events SET home_score = 2, score_at = ? WHERE id = ?').run(new Date(Date.now() - 10_000).toISOString(), id);
  tx(db, () => settleEarlyPayout(db));
  assert.equal(db.prepare('SELECT status FROM bets WHERE id = ?').get(betId).status, 'open'); // too soon (VAR)
  db.prepare('UPDATE events SET score_at = ? WHERE id = ?').run(old, id);
  tx(db, () => settleEarlyPayout(db));
  const b = db.prepare('SELECT status, payout_cents FROM bets WHERE id = ?').get(betId);
  assert.equal(b.status, 'won');
  assert.equal(b.payout_cents, Math.floor(10 * price));
  assert.equal(db.prepare('SELECT early FROM bet_legs WHERE bet_id = ?').get(betId).early, 1);
  // The plain 1X2 pick waits for the final score.
  assert.equal(db.prepare('SELECT status FROM bets WHERE id = ?').get(plain).status, 'open');
  // The game then ends 2-3: the Early Win ticket stays won, the plain one is lost.
  tx(db, () => { db.prepare("UPDATE events SET status = 'finished', home_score = 2, away_score = 3 WHERE id = ?").run(id); settleEvent(db, id); });
  assert.equal(db.prepare('SELECT status FROM bets WHERE id = ?').get(betId).status, 'won');
  assert.equal(db.prepare('SELECT status FROM bets WHERE id = ?').get(plain).status, 'lost');
  db.close();
});

test('early payout: not for the draw, nor once the game is in play', async () => {
  const { db, event } = setup();
  const user = db.prepare('SELECT * FROM users LIMIT 1').get();
  const id = event();
  db.prepare("INSERT INTO selections (event_id, market, code, odds_x100) VALUES (?, '1x2', 'X', 330), (?, '1x2', '2', 380)").run(id, id);
  db.prepare("UPDATE events SET competition = 'Inglaterra. Premier League' WHERE id = ?").run(id);
  const pick = (code) => ({ selectionId: db.prepare("SELECT id FROM selections WHERE event_id = ? AND market = '1x2' AND code = ?").get(id, code).id, odds: 3.3, early: true });
  assert.throws(() => tx(db, () => placeBets(db, user, { mode: 'single', stakeCents: 1_000, picks: [pick('X')] })), /Early Win indisponível/);
  db.prepare("UPDATE events SET status = 'live', live_odds_at = ?, home_score = 0, away_score = 0 WHERE id = ?").run(nowIso(), id);
  assert.throws(() => tx(db, () => placeBets(db, user, { mode: 'single', stakeCents: 1_000, picks: [pick('1')] })), /Early Win indisponível/);
  db.close();
});
