// "Apostas da comunidade": big bets of the last 48 h, names masked, open picks copyable.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, nowIso, tx } from '../server/db.js';
import { createApp } from '../server/app.js';
import { placeBets } from '../server/betting.js';
import { postTransaction } from '../server/wallet.js';

test('bets feed: big bets with masked names, small ones left out, open picks copyable', async () => {
  const db = openDb(':memory:');
  const uid = Number(db.prepare("INSERT INTO users (email, name, birthdate, password_hash, created_at) VALUES ('j@x.pt', 'Joaquim Silva', '1990-01-01', 'x', ?)").run(nowIso()).lastInsertRowid);
  tx(db, () => postTransaction(db, uid, 100_000, 'deposit', 'teste'));
  const ts = nowIso();
  const ev = Number(db.prepare(`INSERT INTO events (sport, competition, home, away, start_time, status, source, created_at, updated_at)
    VALUES ('futebol', 'Liga', 'Benfica', 'Porto', ?, 'scheduled', 'manual', ?, ?)`).run(new Date(Date.now() + 7_200_000).toISOString(), ts, ts).lastInsertRowid);
  const sel = Number(db.prepare("INSERT INTO selections (event_id, market, code, odds_x100) VALUES (?, '1x2', '1', 200)").run(ev).lastInsertRowid);
  const user = () => db.prepare('SELECT * FROM users WHERE id = ?').get(uid);
  tx(db, () => placeBets(db, user(), { mode: 'single', stakeCents: 2_000, picks: [{ selectionId: sel, odds: 2 }] }));
  tx(db, () => placeBets(db, user(), { mode: 'single', stakeCents: 200, picks: [{ selectionId: sel, odds: 2 }] })); // too small
  const server = createApp(db, {}).listen(0);
  try {
    const r = await (await fetch(`http://127.0.0.1:${server.address().port}/api/bets-feed`)).json();
    assert.equal(r.bets.length, 1);
    const b = r.bets[0];
    assert.equal(b.who, 'Jo***m');
    assert.equal(b.stake, 20);
    assert.equal(b.legs[0].label.length > 0, true);
    assert.deepEqual(b.legs[0].copy, { selectionId: sel, odds: 2 });
    assert.ok(!JSON.stringify(r).includes('j@x.pt'));
  } finally { server.close(); db.close(); }
});
