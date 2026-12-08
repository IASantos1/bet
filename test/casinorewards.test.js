import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, nowIso, tx } from '../server/db.js';
import { postTransaction } from '../server/wallet.js';
import { savePromoConfig } from '../server/promotions.js';
import {
  casinoRewardSummary, saveCasinoRewardsConfig, scratchWeekly, spinWeeklyWheel, seedWheelRewards2026, resetWeeklyRewardTest, wheelPrizes5And10First,
} from '../server/casinorewards.js';

function setup({ welcome = true } = {}) {
  const db = openDb(':memory:');
  savePromoConfig(db, { casinoFs: { active: true, games: [500], spinValue: 0.1, tiers: [[20, 100]] } });
  const id = Number(db.prepare(`INSERT INTO users (email, name, birthdate, password_hash, created_at)
    VALUES ('reward@example.com', 'Jogador', '1990-01-01', 'x', ?)`).run(nowIso()).lastInsertRowid);
  // The welcome (first) deposit does not count towards the weekly scratch/wheel, so put it in by default.
  if (welcome) deposit(db, id, 20);
  return { db, id };
}
function deposit(db, userId, euros) {
  tx(db, () => postTransaction(db, userId, euros * 100, 'deposit', 'Depósito confirmado'));
}

test('casino rewards require weekly deposits, grant the scratch value as free spins, and audit the draw', () => {
  const { db, id } = setup();
  try {
    assert.equal(casinoRewardSummary(db, id).scratch.eligible, false);
    assert.throws(() => tx(db, () => scratchWeekly(db, id)), /Deposite pelo menos €10/);
    deposit(db, id, 10);
    const result = tx(db, () => scratchWeekly(db, id));
    assert.ok(['free_spins', 'freebet', 'none'].includes(result.type));
    const p = result.details.panels;
    assert.ok(Array.isArray(p) && p.length === 9); // 3×3 match-3 grid
    const tally = (arr) => arr.reduce((m, v) => (m[v] = (m[v] || 0) + 1, m), {});
    const t = tally(p);
    const row = db.prepare("SELECT * FROM casino_weekly_rewards WHERE user_id = ? AND kind = 'scratch'").get(id);
    assert.equal(row.status, 'revealed');
    assert.ok([45, 22, 10, 2, 1, 6, 3, 9].includes(row.weight));
    assert.ok(row.roll >= 0 && row.roll < 100);
    if (result.type !== 'none') {
      assert.equal(t[result.details.label], 3); // the won symbol appears exactly 3 times
      assert.ok(Object.values(t).filter((n) => n >= 3).length === 1); // only one triple
      if (result.type === 'free_spins') {
        assert.ok([50, 100, 150, 200, 250].includes(result.amountCents)); // B5/B10/B15/B20/B25 rodadas
        assert.equal(db.prepare("SELECT COUNT(*) AS n FROM casino_spins WHERE user_id = ?").get(id).n, 1);
      } else {
        assert.ok([100, 300, 500, 1000].includes(result.amountCents)); // F1/F3/F5/F10 em euros
        assert.equal(db.prepare("SELECT COUNT(*) AS n FROM freebets WHERE user_id = ? AND status = 'active'").get(id).n, 1);
      }
    } else {
      assert.equal(result.amountCents, 0);
      assert.ok(Math.max(...Object.values(t)) < 3); // no triple on a loss
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM casino_spins WHERE user_id = ?").get(id).n, 0);
    }
    assert.equal(casinoRewardSummary(db, id).scratch.used, true);
    assert.equal(tx(db, () => scratchWeekly(db, id)).id, result.id);
  } finally {
    db.close();
  }
});

test('scratch dá Free Spins (B) e também Free Bets (F), com símbolos e prémios corretos', () => {
  const { db } = setup();
  try {
    let spinsSeen = 0; let betsSeen = 0;
    for (let i = 0; i < 160; i++) {
      const uid = Number(db.prepare(`INSERT INTO users (email, name, birthdate, password_hash, created_at)
        VALUES (?, 'Jogador', '1990-01-01', 'x', ?)`).run(`fsfb${i}@example.com`, nowIso()).lastInsertRowid);
      deposit(db, uid, 20); // boas-vindas (não conta)
      deposit(db, uid, 10); // depósito semanal elegível
      const r = tx(db, () => scratchWeekly(db, uid));
      const t = (r.details.panels || []).reduce((m, v) => (m[v] = (m[v] || 0) + 1, m), {});
      if (r.type === 'free_spins') {
        spinsSeen += 1;
        assert.ok(/^B(5|10|15|20|25)$/.test(r.details.label));
        assert.equal(t[r.details.label], 3);
      } else if (r.type === 'freebet') {
        betsSeen += 1;
        assert.ok(/^F(1|3|5|10)$/.test(r.details.label));
        assert.equal(t[r.details.label], 3);
        assert.ok([100, 300, 500, 1000].includes(r.amountCents));
        assert.equal(db.prepare("SELECT COUNT(*) AS n FROM freebets WHERE user_id = ? AND status = 'active'").get(uid).n, 1);
      }
    }
    assert.ok(spinsSeen > 0, 'esperava ver Free Spins');
    assert.ok(betsSeen > 0, 'esperava ver Free Bets em 160 tentativas');
  } finally {
    db.close();
  }
});

test('wheel stays disabled until configured and enforces weights totalling 100', () => {
  const { db, id } = setup();
  try {
    deposit(db, id, 15);
    assert.equal(casinoRewardSummary(db, id).wheel.configured, false);
    assert.throws(() => tx(db, () => spinWeeklyWheel(db, id)), /ainda estão em configuração/);
    assert.throws(() => saveCasinoRewardsConfig(db, { wheel: { active: true, prizes: [
      { type: 'freebet', name: 'Free Bet', amountCents: 500, weight: 99 },
    ] } }), /somar 100%/);
    saveCasinoRewardsConfig(db, { wheel: { active: true, prizes: [
      { type: 'freebet', name: 'Free Bet de €5', amountCents: 500, weight: 100 },
    ] } });
    assert.equal(casinoRewardSummary(db, id).wheel.eligible, true);
    const result = tx(db, () => spinWeeklyWheel(db, id));
    assert.equal(result.type, 'freebet');
    assert.equal(result.details.name, 'Free Bet de €5');
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM freebets WHERE user_id = ? AND status = 'active'").get(id).n, 1);
    assert.equal(casinoRewardSummary(db, id).wheel.used, true);
  } finally {
    db.close();
  }
});

test('a free-spins prize must be a multiple of the spin value (€0,10), or it is refused', () => {
  const { db } = setup();
  try {
    assert.throws(() => saveCasinoRewardsConfig(db, { wheel: { active: true, prizes: [
      { type: 'free_spins', name: '€1,05 em rodadas', amountCents: 105, weight: 100 },
    ] } }), /múltiplos do valor da rodada/);
    // A multiple of €0,10 is accepted.
    const ok = saveCasinoRewardsConfig(db, { wheel: { active: true, prizes: [
      { type: 'free_spins', name: '20 Free Spins', amountCents: 200, weight: 100 },
    ] } });
    assert.equal(ok.wheel.active, true);
  } finally {
    db.close();
  }
});

test('seed the wheel once: turns it on with a balanced table (weights 100), and never clobbers an admin config', () => {
  const { db, id } = setup();
  try {
    assert.equal(seedWheelRewards2026(db), true);
    const cfg = casinoRewardSummary(db, id).wheel;
    assert.equal(cfg.configured, true); // active and weights total 100
    assert.equal(seedWheelRewards2026(db), false); // runs once

    // On a fresh db where the admin already set prizes, the seed leaves them untouched.
    const db2 = setup().db;
    saveCasinoRewardsConfig(db2, { wheel: { active: true, prizes: [{ type: 'freebet', name: 'Free Bet €5', amountCents: 500, weight: 100 }] } });
    assert.equal(seedWheelRewards2026(db2), false);
    assert.equal(casinoRewardSummary(db2, id).wheel.configured, true);
    db2.close();
  } finally {
    db.close();
  }
});

test('the welcome (first) deposit alone does not unlock the weekly scratch/wheel — a top-up is needed', () => {
  const { db, id } = setup(); // welcome €20 already in
  try {
    // Only the welcome deposit so far: nothing qualifies.
    assert.equal(casinoRewardSummary(db, id).weeklyDepositCents, 0);
    assert.equal(casinoRewardSummary(db, id).scratch.eligible, false);
    assert.throws(() => tx(db, () => scratchWeekly(db, id)), /Deposite pelo menos €10/);
    // A further deposit does count.
    deposit(db, id, 10);
    assert.equal(casinoRewardSummary(db, id).weeklyDepositCents, 1000);
    assert.equal(casinoRewardSummary(db, id).scratch.eligible, true);
  } finally {
    db.close();
  }
});

test('preview mode (testOnly): the scratch/wheel are blocked for players but work for administrators', () => {
  const { db, id } = setup();
  try {
    saveCasinoRewardsConfig(db, { testOnly: true, wheel: { active: true, prizes: [
      { type: 'freebet', name: 'Free Bet de €5', amountCents: 500, weight: 100 },
    ] } });
    deposit(db, id, 15); // qualifies on amount

    // A normal player (no admin role) is blocked.
    assert.equal(casinoRewardSummary(db, id).wheel.eligible, false);
    assert.throws(() => tx(db, () => spinWeeklyWheel(db, id)), /pré-lançamento/);
    assert.throws(() => tx(db, () => scratchWeekly(db, id)), /pré-lançamento/);

    // Make the user an administrator: now it works.
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(id);
    assert.equal(casinoRewardSummary(db, id).wheel.eligible, true);
    const result = tx(db, () => spinWeeklyWheel(db, id));
    assert.equal(result.type, 'freebet');
  } finally {
    db.close();
  }
});

test('preview mode: an administrator can try the scratch even without the weekly deposit', () => {
  const { db, id } = setup({ welcome: false });
  try {
    saveCasinoRewardsConfig(db, { testOnly: true, wheel: { active: true, prizes: [
      { type: 'freebet', name: 'Free Bet de €5', amountCents: 500, weight: 100 },
    ] } });
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(id);
    // No deposits at all, but as admin in preview the scratch is still playable.
    assert.equal(casinoRewardSummary(db, id).scratch.eligible, true);
    const result = tx(db, () => scratchWeekly(db, id));
    assert.ok(['free_spins', 'freebet', 'none'].includes(result.type)); // win (spins or a free bet) or lose, the admin could play it
    assert.equal(result.details.panels.length, 9);
  } finally {
    db.close();
  }
});

test('reset test (preview): clears this week and removes the test grants so it can be played again', () => {
  const { db, id } = setup({ welcome: false });
  try {
    saveCasinoRewardsConfig(db, { testOnly: true, wheel: { active: true, prizes: [
      { type: 'free_spins', name: '20 Free Spins', amountCents: 200, weight: 100 },
    ] } });
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(id);

    tx(db, () => spinWeeklyWheel(db, id));
    assert.equal(casinoRewardSummary(db, id).wheel.used, true);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM casino_spins WHERE user_id = ?').get(id).n, 1);

    const r = tx(db, () => resetWeeklyRewardTest(db, id));
    assert.equal(r.rewardsCleared, 1);
    assert.equal(r.spinsRemoved, 1);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM casino_spins WHERE user_id = ?').get(id).n, 0);

    // It can be spun again.
    const s = casinoRewardSummary(db, id).wheel;
    assert.equal(s.used, false);
    assert.equal(s.eligible, true);
    assert.equal(tx(db, () => spinWeeklyWheel(db, id)).type, 'free_spins');
  } finally {
    db.close();
  }
});

test('wheel prizes 5/10 first: once, sets 5/10/15/20 Free Spins with 5 & 10 heaviest; display carries the weights', () => {
  const { db, id } = setup({ welcome: false });
  try {
    assert.equal(wheelPrizes5And10First(db), true);
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(id);
    const w = casinoRewardSummary(db, id).wheel;
    assert.deepEqual(w.display.map((p) => p.name), ['5 Free Spins', '10 Free Spins', '15 Free Spins', '20 Free Spins']);
    assert.deepEqual(w.display.map((p) => p.weight), [40, 30, 18, 12]); // slices sized to the real chance
    assert.deepEqual(w.display.map((p) => p.amountCents), [50, 100, 150, 200]);
    assert.equal(wheelPrizes5And10First(db), false); // runs once
  } finally {
    db.close();
  }
});

test('a Free Spins prize may be below €1 (e.g. 5 spins = €0,50); a Free Bet may not', () => {
  const { db } = setup();
  try {
    const ok = saveCasinoRewardsConfig(db, { wheel: { active: true, prizes: [
      { type: 'free_spins', name: '5 Free Spins', amountCents: 50, weight: 100 },
    ] } });
    assert.equal(ok.wheel.active, true);
    assert.throws(() => saveCasinoRewardsConfig(db, { wheel: { active: true, prizes: [
      { type: 'freebet', name: 'Free Bet', amountCents: 50, weight: 100 },
    ] } }), /Free Bets de €1/);
  } finally {
    db.close();
  }
});

test('wheel "none" segment: the player can land on it and win nothing (no grant), with the message type', () => {
  const { db, id } = setup({ welcome: false });
  try {
    saveCasinoRewardsConfig(db, { testOnly: true, wheel: { active: true, prizes: [
      { type: 'none', name: 'Sem prémio', weight: 100 },
    ] } });
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(id);
    const r = tx(db, () => spinWeeklyWheel(db, id));
    assert.equal(r.type, 'none');
    assert.equal(r.amountCents, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM casino_spins WHERE user_id = ?').get(id).n, 0); // nothing granted
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM freebets WHERE user_id = ?").get(id).n, 0);
    assert.equal(casinoRewardSummary(db, id).wheel.used, true); // the week's spin is spent
  } finally {
    db.close();
  }
});

test('scratch match-3 grid: over many draws both win and loss happen; the 9-cell grid is always valid', () => {
  let wins = 0, losses = 0;
  for (let k = 0; k < 80; k++) {
    const { db, id } = setup();
    try {
      deposit(db, id, 10);
      const r = tx(db, () => scratchWeekly(db, id));
      const p = r.details.panels;
      assert.equal(p.length, 9);
      const t = p.reduce((m, v) => (m[v] = (m[v] || 0) + 1, m), {});
      const triples = Object.values(t).filter((n) => n >= 3).length;
      if (r.type !== 'none') {
        wins++;
        assert.equal(triples, 1);
        const won = r.details.label;
        assert.equal(t[won], 3);
        // The winning trio must be scattered — never a straight row, column or diagonal.
        const lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
        const pos = p.map((v, i) => (v === won ? i : -1)).filter((i) => i >= 0);
        assert.ok(!lines.some((l) => l[0] === pos[0] && l[1] === pos[1] && l[2] === pos[2]), `winning trio in a line: ${pos}`);
      } else { losses++; assert.equal(triples, 0); }
    } finally { db.close(); }
  }
  assert.ok(wins > 0, 'expected some wins');
  assert.ok(losses > 0, 'expected some losses');
});

test('weekdays only: the scratch/wheel are closed at weekends (Lisbon) and open on weekdays', async () => {
  const { db, id } = setup({ welcome: false });
  const { rewardsWeekdaysOnly } = await import('../server/casinorewards.js');
  try {
    saveCasinoRewardsConfig(db, { wheel: { active: true, prizes: [
      { type: 'free_spins', name: '5 Free Spins', amountCents: 50, weight: 100 },
    ] } });
    assert.equal(rewardsWeekdaysOnly(db), true);
    assert.equal(casinoRewardSummary(db, id).weekdaysOnly === undefined, true); // summary doesn't leak the flag name
    deposit(db, id, 20); // ignored (first) ...
    deposit(db, id, 20); // ... this one qualifies for both
    // Date both deposits inside the fixed test week (Wed 25 Nov), so the test is independent of the real date.
    db.prepare("UPDATE transactions SET created_at = '2026-11-25T10:00:00.000Z' WHERE user_id = ? AND type = 'deposit'").run(id);

    // Same Lisbon week (Mon 23 – Sun 29 Nov 2026): Friday is open, Saturday and Sunday are closed.
    const fri = '2026-11-27T12:00:00.000Z', sat = '2026-11-28T12:00:00.000Z', sun = '2026-11-29T12:00:00.000Z';
    assert.equal(casinoRewardSummary(db, id, sat).scratch.eligible, false);
    assert.match(casinoRewardSummary(db, id, sat).scratch.reason, /segunda a sexta/);
    assert.equal(casinoRewardSummary(db, id, sun).wheel.eligible, false);
    assert.throws(() => tx(db, () => scratchWeekly(db, id, { now: sat })), /segunda a sexta/);
    assert.throws(() => tx(db, () => spinWeeklyWheel(db, id, sun)), /segunda a sexta/);

    // Friday: open.
    assert.equal(casinoRewardSummary(db, id, fri).scratch.eligible, true);
    assert.ok(['free_spins', 'freebet', 'none'].includes(tx(db, () => scratchWeekly(db, id, { now: fri })).type));
  } finally {
    db.close();
  }
});

test('go live: once, ends the preview so the scratch/wheel open to all (testOnly off)', async () => {
  const { db } = setup();
  const { rewardsGoLive2026 } = await import('../server/casinorewards.js');
  try {
    saveCasinoRewardsConfig(db, { testOnly: true, wheel: { active: true, prizes: [{ type: 'free_spins', name: '5 Free Spins', amountCents: 50, weight: 100 }] } });
    assert.equal(casinoRewardsConfigTestOnly(db), true);
    assert.equal(rewardsGoLive2026(db), true);
    assert.equal(casinoRewardsConfigTestOnly(db), false);
    assert.equal(rewardsGoLive2026(db), false); // runs once
  } finally {
    db.close();
  }
});
function casinoRewardsConfigTestOnly(db) {
  // read the stored flag directly (the summary does not expose it)
  return (db.prepare("SELECT value FROM settings WHERE key = 'casino.weeklyRewards'").get()?.value || '').includes('"testOnly":true');
}

test('the Christmas page: only Christmas games, of every provider (not "Snow White")', async () => {
  const { CATEGORIES } = await import('../server/casinolobby.js');
  const natal = CATEGORIES.find((c) => c[0] === 'natal');
  assert.equal(natal[3], 'season'); // neither a tab nor a lobby row: its own page
  const yes = ['Sweet Bonanza Xmas', 'Big Bass Christmas Bash', "Santa's Wonderland", 'Jingle Spin', 'Let It Snow', 'Gingerbread Lane', 'Reindeer Wild Wins', 'Christmas Carol Megaways', 'Sugar Rush Xmas'];
  const no = ['Book of Dead', 'Snow White', 'Gates of Olympus', 'Snow Leopard', 'Big Bass Splash'];
  for (const n of yes) assert.ok(natal[2]({ name: n }), n);
  for (const n of no) assert.ok(!natal[2]({ name: n }), n);
});
