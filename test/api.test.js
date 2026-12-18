import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { seed } from '../server/seed.js';
import { createApp } from '../server/app.js';
import { instantWithdrawal, lisbonDayStart } from '../server/withdrawrules.js';

let server;
let base;
let db;

before(async () => {
  db = openDb(':memory:');
  seed(db);
  server = createApp(db, { loginAttempts: 1000, registrations: 1000 }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
  db.close();
});

/** Minimal cookie-keeping client. */
function client() {
  let cookie = '';
  return async (method, path, body) => {
    const res = await fetch(base + path, {
      method,
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json() };
  };
}

const adult = { name: 'Ana Silva', password: 'segredo123', birthdate: '1990-05-10', acceptTerms: true,
  nationality: 'Portuguesa', profession: 'Professor', country: 'Portugal', address: 'Rua de Teste 1', postalCode: '1000-100', idNumber: '12345678 9 ZZ1', nif: '210000009' };
let emailSeq = 0;
async function newPlayer(deposit = 0) {
  const c = client();
  const r = await c('POST', '/api/auth/register', { ...adult, email: `ana${++emailSeq}@example.com` });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  if (deposit) assert.equal((await c('POST', '/api/wallet/deposit', { amount: deposit, method: 'mbway', bonus: false })).status, 201);
  return c;
}
async function adminClient() {
  const c = client();
  assert.equal((await c('POST', '/api/auth/login', { email: 'admin@classicbet.local', password: 'admin12345' })).status, 200);
  return c;
}
async function createEvent(adm, odds = { 1: 2, X: 3, 2: 4 }) {
  const r = await adm('POST', '/api/admin/events', {
    sport: 'futebol', competition: 'Teste', home: 'Casa FC', away: 'Fora FC',
    startTime: new Date(Date.now() + 3600_000).toISOString(), odds,
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body.event;
}
const sel = (ev, code) => ev.selections.find((s) => s.code === code);

test('lists seeded live and upcoming events with odds', async () => {
  const r = await client()('GET', '/api/events');
  assert.equal(r.status, 200);
  assert.ok(r.body.events.length >= 8);
  assert.ok(r.body.events.some((e) => e.status === 'live'));
  assert.ok(r.body.events.every((e) => e.selections.length >= 2));
});

test('registration enforces age, terms and unique email', async () => {
  const c = client();
  const young = new Date();
  young.setFullYear(young.getFullYear() - 17);
  let r = await c('POST', '/api/auth/register', { ...adult, email: 'jovem@example.com', birthdate: young.toISOString().slice(0, 10) });
  assert.equal(r.status, 403);
  r = await c('POST', '/api/auth/register', { ...adult, email: 'termos@example.com', acceptTerms: false });
  assert.equal(r.status, 400);
  r = await c('POST', '/api/auth/register', { ...adult, email: 'dup@example.com' });
  assert.equal(r.status, 201);
  assert.equal(r.body.user.balance, 0);
  r = await client()('POST', '/api/auth/register', { ...adult, email: 'DUP@example.com' });
  assert.equal(r.status, 409);
});

test('login, session and logout', async () => {
  const c = client();
  assert.equal((await c('POST', '/api/auth/login', { email: 'dup@example.com', password: 'errada123' })).status, 401);
  assert.equal((await c('POST', '/api/auth/login', { email: 'dup@example.com', password: adult.password })).status, 200);
  assert.equal((await c('GET', '/api/me')).body.user.email, 'dup@example.com');
  await c('POST', '/api/auth/logout', {});
  assert.equal((await c('GET', '/api/me')).body.user, null);
});

test('protected routes require auth and admin role', async () => {
  const anon = client();
  assert.equal((await anon('GET', '/api/wallet')).status, 401);
  const p = await newPlayer();
  assert.equal((await p('GET', '/api/admin/stats')).status, 403);
});

test('login is rate limited per IP and email', async () => {
  const limitedDb = openDb(':memory:');
  const s = createApp(limitedDb, { loginAttempts: 2 }).listen(0);
  await new Promise((r) => s.once('listening', r));
  const url = `http://127.0.0.1:${s.address().port}/api/auth/login`;
  const statuses = [];
  for (let i = 0; i < 3; i++) {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'x@example.com', password: 'nope1234' }) });
    statuses.push(res.status);
  }
  s.close();
  limitedDb.close();
  assert.deepEqual(statuses, [401, 401, 429]);
});

test('mutating requests must be JSON (CSRF guard)', async () => {
  const res = await fetch(`${base}/api/auth/logout`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'a=1' });
  assert.equal(res.status, 415);
});

test('origin check accepts the public host a proxy forwards', async () => {
  const post = (headers) => fetch(`${base}/api/auth/logout`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: '{}' });
  assert.equal((await post({ Origin: 'https://evil.example' })).status, 403);
  assert.equal((await post({ Origin: 'https://bet.up.railway.app', 'X-Forwarded-Host': 'bet.up.railway.app' })).status, 200);
});

test('login tolerates a trailing space typed after the password', async () => {
  const c = client();
  assert.equal((await c('POST', '/api/auth/login', { email: ' Admin@classicbet.local ', password: 'admin12345 ' })).status, 200);
});

test('single bet: debits stake, pays out on win', async () => {
  const adm = await adminClient();
  const ev = await createEvent(adm);
  const p = await newPlayer(50);
  let r = await p('POST', '/api/bets', { mode: 'single', stake: 10, selections: [{ selectionId: sel(ev, '1').id, odds: 2 }] });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.balance, 40);

  r = await adm('POST', `/api/admin/events/${ev.id}/result`, { homeScore: 2, awayScore: 1 });
  assert.equal(r.status, 200);
  assert.equal(r.body.settledBets, 1);

  const wallet = (await p('GET', '/api/wallet')).body;
  assert.equal(wallet.balance, 60);
  assert.deepEqual(wallet.transactions.map((t) => t.type), ['payout', 'bet', 'deposit']);
  const bets = (await p('GET', '/api/bets')).body.bets;
  assert.equal(bets[0].status, 'won');
  assert.equal(bets[0].payout, 20);

  // Finished events cannot be bet on or re-settled.
  r = await p('POST', '/api/bets', { mode: 'single', stake: 1, selections: [{ selectionId: sel(ev, 'X').id, odds: 3 }] });
  assert.equal(r.status, 409);
  assert.equal((await adm('POST', `/api/admin/events/${ev.id}/result`, { homeScore: 0, awayScore: 0 })).status, 409);
});

test('a ticket is shared by a link anyone can open: picks, odds, result; open picks copy into the slip', async () => {
  const adm = await adminClient();
  const ev = await createEvent(adm);
  const p = await newPlayer(50);
  await p('POST', '/api/bets', { mode: 'single', stake: 10, selections: [{ selectionId: sel(ev, '1').id, odds: 2 }] });
  const bet = (await p('GET', '/api/bets')).body.bets[0];
  assert.equal((await client()('POST', `/api/bets/${bet.id}/share`, {})).status, 401);
  assert.equal((await (await newPlayer(50))('POST', `/api/bets/${bet.id}/share`, {})).status, 404); // not theirs
  const s1 = await p('POST', `/api/bets/${bet.id}/share`, {});
  assert.match(s1.body.url, /\/#\/b\/[\w-]{8}$/);
  assert.equal((await p('POST', `/api/bets/${bet.id}/share`, {})).body.token, s1.body.token); // the same link again
  let shared = (await client()('GET', `/api/shared-bets/${s1.body.token}`)).body.ticket;
  assert.deepEqual([shared.status, shared.stake, shared.legs[0].selectionId, shared.id], ['open', 10, sel(ev, '1').id, undefined]);
  await adm('POST', `/api/admin/events/${ev.id}/result`, { homeScore: 2, awayScore: 1 });
  shared = (await client()('GET', `/api/shared-bets/${s1.body.token}`)).body.ticket;
  assert.deepEqual([shared.status, shared.payout, shared.legs[0].status, shared.legs[0].selectionId], ['won', 20, 'won', null]);
  assert.equal((await client()('GET', '/api/shared-bets/nope')).status, 404);
});

test('single mode with several picks creates one bet per pick', async () => {
  const adm = await adminClient();
  const a = await createEvent(adm);
  const b = await createEvent(adm);
  const p = await newPlayer(30);
  const r = await p('POST', '/api/bets', { mode: 'single', stake: 5, selections: [
    { selectionId: sel(a, '1').id, odds: 2 }, { selectionId: sel(b, '2').id, odds: 4 },
  ] });
  assert.equal(r.status, 201);
  assert.equal(r.body.betIds.length, 2);
  assert.equal(r.body.balance, 20);
});

test('multiple bet: wins only if every leg wins; void leg counts as 1.00', async () => {
  const adm = await adminClient();
  const a = await createEvent(adm, { 1: 2, X: 3, 2: 4 });
  const b = await createEvent(adm, { 1: 1.5, X: 3, 2: 5 });
  const c = await createEvent(adm, { 1: 3, X: 3, 2: 2 });
  const p = await newPlayer(100);
  let r = await p('POST', '/api/bets', { mode: 'multiple', stake: 10, selections: [
    { selectionId: sel(a, '1').id, odds: 2 }, { selectionId: sel(b, '1').id, odds: 1.5 }, { selectionId: sel(c, '2').id, odds: 2 },
  ] });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.balance, 90);

  await adm('POST', `/api/admin/events/${a.id}/result`, { homeScore: 1, awayScore: 0 });
  await adm('POST', `/api/admin/events/${b.id}/cancel`, {});
  let bet = (await p('GET', '/api/bets')).body.bets[0];
  assert.equal(bet.status, 'open');
  assert.equal(bet.totalOdds, 6);

  await adm('POST', `/api/admin/events/${c.id}/result`, { homeScore: 0, awayScore: 2 });
  bet = (await p('GET', '/api/bets')).body.bets[0];
  assert.equal(bet.status, 'won');
  assert.equal(bet.payout, 40); // 10 × 2.00 × (void) × 2.00
  assert.equal((await p('GET', '/api/wallet')).body.balance, 130);
});

test('multiple bet loses as soon as one leg loses', async () => {
  const adm = await adminClient();
  const a = await createEvent(adm);
  const b = await createEvent(adm);
  const p = await newPlayer(20);
  await p('POST', '/api/bets', { mode: 'multiple', stake: 10, selections: [
    { selectionId: sel(a, '1').id, odds: 2 }, { selectionId: sel(b, '1').id, odds: 2 },
  ] });
  await adm('POST', `/api/admin/events/${a.id}/result`, { homeScore: 0, awayScore: 0 });
  const bet = (await p('GET', '/api/bets')).body.bets[0];
  assert.equal(bet.status, 'lost');
  assert.equal((await p('GET', '/api/wallet')).body.balance, 10);
});

test('multiple rejects two picks from the same event', async () => {
  const adm = await adminClient();
  const a = await createEvent(adm);
  const p = await newPlayer(20);
  const r = await p('POST', '/api/bets', { mode: 'multiple', stake: 5, selections: [
    { selectionId: sel(a, '1').id, odds: 2 }, { selectionId: sel(a, '2').id, odds: 4 },
  ] });
  assert.equal(r.status, 400);
  assert.equal((await p('GET', '/api/wallet')).body.balance, 20);
});

test('changed odds are refused with the current price; suspended markets are closed', async () => {
  const adm = await adminClient();
  const ev = await createEvent(adm);
  const p = await newPlayer(20);
  await adm('PATCH', `/api/admin/events/${ev.id}`, { odds: { 1: 1.8 } });
  let r = await p('POST', '/api/bets', { mode: 'single', stake: 5, selections: [{ selectionId: sel(ev, '1').id, odds: 2 }] });
  assert.equal(r.status, 409);
  assert.deepEqual(r.body.changes, [{ selectionId: sel(ev, '1').id, odds: 1.8 }]);

  await adm('PATCH', `/api/admin/events/${ev.id}`, { suspended: true });
  r = await p('POST', '/api/bets', { mode: 'single', stake: 5, selections: [{ selectionId: sel(ev, '1').id, odds: 1.8 }] });
  assert.equal(r.status, 409);
  assert.equal((await p('GET', '/api/wallet')).body.balance, 20);
});

test('stake limits and insufficient balance', async () => {
  const adm = await adminClient();
  const ev = await createEvent(adm);
  const p = await newPlayer(10);
  const pick = [{ selectionId: sel(ev, '1').id, odds: 2 }];
  assert.equal((await p('POST', '/api/bets', { mode: 'single', stake: 0.1, selections: pick })).status, 400); // below the €0,20 minimum
  const r = await p('POST', '/api/bets', { mode: 'single', stake: 20, selections: pick });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /Saldo insuficiente/);
  assert.equal((await p('GET', '/api/wallet')).body.balance, 10);
});

test('deposit at least €10; withdrawal from €20, only with the identity verified and a bet won after the last deposit', async () => {
  const adm = await adminClient();
  const p = await newPlayer(100);
  const iban = 'PT50 0002 0123 1234 5678 9015 4';
  const me = (await p('GET', '/api/me')).body.user;
  const winBet = async () => {
    const ev = await createEvent(adm);
    assert.equal((await p('POST', '/api/bets', { mode: 'single', stake: 10, selections: [{ selectionId: sel(ev, '1').id, odds: 2 }] })).status, 201);
    assert.equal((await adm('POST', `/api/admin/events/${ev.id}/result`, { homeScore: 1, awayScore: 0 })).status, 200);
  };
  assert.equal((await p('POST', '/api/wallet/deposit', { amount: 5, method: 'mbway', bonus: false })).status, 400);
  assert.equal((await p('POST', '/api/wallet/withdraw', { amount: 15, iban })).status, 400); // under €20
  // Identity not verified yet.
  let r = await p('POST', '/api/wallet/withdraw', { amount: 30, iban });
  assert.equal(r.status, 403);
  assert.equal(r.body.code, 'KYC_REQUIRED');
  assert.equal((await p('GET', '/api/wallet/withdraw/eligibility')).body.code, 'KYC_REQUIRED');
  assert.equal((await adm('POST', `/api/admin/users/${me.id}/kyc`, { status: 'approved' })).status, 200);
  // Verified, but no bet won since the deposit.
  r = await p('POST', '/api/wallet/withdraw', { amount: 30, iban });
  assert.equal(r.status, 403);
  assert.equal(r.body.code, 'BET_REQUIRED');
  assert.match(r.body.error, /vencer uma aposta/);
  await winBet(); // 100 − 10 + 20 = 110
  assert.equal((await p('GET', '/api/wallet/withdraw/eligibility')).body.eligible, true);
  assert.equal((await p('POST', '/api/wallet/withdraw', { amount: 30, iban: 'invalido' })).status, 400);
  // €20–€200: approved at once.
  r = await p('POST', '/api/wallet/withdraw', { amount: 30, iban });
  assert.equal(r.status, 201);
  assert.deepEqual([r.body.status, r.body.instant, r.body.balance], ['approved', true, 80]);
  // A new deposit: a bet must be won again before withdrawing.
  assert.equal((await p('POST', '/api/wallet/deposit', { amount: 300, method: 'mbway', bonus: false })).status, 201);
  assert.equal((await p('POST', '/api/wallet/withdraw', { amount: 30, iban })).body.code, 'BET_REQUIRED');
  await winBet(); // 380 + 10 = 390
  // Above €200: for the team (24–72 h), one at a time.
  r = await p('POST', '/api/wallet/withdraw', { amount: 250, iban });
  assert.deepEqual([r.status, r.body.status, r.body.instant], [201, 'pending', false]);
  assert.equal((await p('POST', '/api/wallet/withdraw', { amount: 20, iban })).body.code, 'WITHDRAWAL_ALREADY_OPEN');
  assert.equal((await p('GET', '/api/wallet')).body.balance, 140);
  const list = (await adm('GET', '/api/admin/withdrawals')).body.withdrawals;
  const w = list.find((x) => x.status === 'pending' && x.amount === 250);
  assert.equal((await adm('POST', `/api/admin/withdrawals/${w.id}/reject`, {})).status, 200);
  assert.equal((await adm('POST', `/api/admin/withdrawals/${w.id}/approve`, {})).status, 409);
  assert.equal((await p('GET', '/api/wallet')).body.balance, 390);
  // The day's total counts (the rejected €250 not): €30 + €170 = €200 still at once; one more today goes to the team.
  r = await p('POST', '/api/wallet/withdraw', { amount: 170, iban });
  assert.deepEqual([r.status, r.body.status, r.body.instant], [201, 'approved', true]);
  r = await p('POST', '/api/wallet/withdraw', { amount: 20, iban });
  assert.deepEqual([r.status, r.body.status, r.body.instant, r.body.dailyLimit], [201, 'pending', false, true]);
  assert.equal((await p('GET', '/api/wallet')).body.balance, 200);
});

test('withdrawals: the day is Lisbon\'s (midnight there, summer and winter)', () => {
  assert.equal(lisbonDayStart(Date.UTC(2026, 11, 18, 10)), '2026-12-18T00:00:00.000Z');
  assert.equal(lisbonDayStart(Date.UTC(2026, 6, 18, 10)), '2026-07-17T23:00:00.000Z');
  assert.equal(lisbonDayStart(Date.UTC(2026, 6, 17, 23, 30)), '2026-07-17T23:00:00.000Z'); // 00:30 in Lisbon
  assert.equal(instantWithdrawal(50, 20_000, 15_000), true);
  assert.equal(instantWithdrawal(5_001, 20_000, 15_000), false);
});

test('admin KYC: pending documents listed first, each one validated from the player detail', async () => {
  const adm = await adminClient();
  const p = await newPlayer();
  const me = (await p('GET', '/api/me')).body.user;
  const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex').toString('base64');
  assert.equal((await p('POST', '/api/me/kyc', { kind: 'id_front', mimeType: 'image/png', fileName: 'cc.png', data: png })).status, 201);
  const users = (await adm('GET', '/api/admin/users')).body;
  assert.ok(users.kycPending.some((u) => u.id === me.id && u.kycSentAt));
  const detail = (await adm('GET', `/api/admin/users/${me.id}`)).body;
  assert.equal(detail.documents[0].mimeType, 'image/png');
  assert.equal(detail.withdraw.code, 'KYC_REQUIRED');
  assert.equal((await adm('POST', `/api/admin/kyc/${detail.documents[0].id}`, { status: 'approved' })).status, 200);
  assert.equal((await p('GET', '/api/me')).body.user.kycStatus, 'approved');
  assert.ok(!(await adm('GET', '/api/admin/users')).body.kycPending.some((u) => u.id === me.id));
});

test('self-exclusion blocks bets and deposits', async () => {
  const adm = await adminClient();
  const ev = await createEvent(adm);
  const p = await newPlayer(20);
  assert.equal((await p('POST', '/api/me/self-exclusion', { days: 7 })).status, 200);
  assert.equal((await p('POST', '/api/bets', { mode: 'single', stake: 5, selections: [{ selectionId: sel(ev, '1').id, odds: 2 }] })).status, 403);
  assert.equal((await p('POST', '/api/wallet/deposit', { amount: 10 })).status, 403);
});

test('admin can take an event live and update score', async () => {
  const adm = await adminClient();
  const ev = await createEvent(adm);
  const r = await adm('PATCH', `/api/admin/events/${ev.id}`, { status: 'live', homeScore: 1, awayScore: 0, clock: "12'" });
  assert.equal(r.status, 200);
  assert.equal(r.body.event.status, 'live');
  const live = (await client()('GET', '/api/events?status=live')).body.events;
  assert.ok(live.some((e) => e.id === ev.id && e.homeScore === 1 && e.clock === "12'"));
});

test('admin players: balance add / subtract / set, and free spins given by hand', async () => {
  const adm = await adminClient();
  const p = await newPlayer();
  const me = (await p('GET', '/api/me')).body.user;
  const bal = (body) => adm('POST', `/api/admin/users/${me.id}/balance`, body);
  assert.equal((await bal({ op: 'add', amount: '40' })).body.balance, 40);
  assert.equal((await bal({ op: 'subtract', amount: '15' })).body.balance, 25);
  assert.equal((await bal({ op: 'set', amount: '100' })).body.balance, 100);
  assert.equal((await bal({ op: 'set', amount: '0' })).body.balance, 0);
  assert.equal((await bal({ op: 'set', amount: '0' })).status, 400);              // already that value
  // Free spins: the campaign's games first, then one grant at a time.
  const fs = (body) => adm('POST', `/api/admin/users/${me.id}/free-spins`, body);
  assert.equal((await fs({ spins: 5, spinValue: '0.20' })).status, 400);
  // Free spins are €0.10 or €0.20 a spin only.
  assert.equal((await fs({ spins: 5, spinValue: '0.50', games: [4823] })).status, 400);
  assert.equal((await adm('PUT', '/api/admin/promotions/config', { casinoFs: { games: '4821:0.50' } })).status, 400);
  assert.equal((await adm('PUT', '/api/admin/promotions/config', { casinoFs: { spinValue: 1 } })).status, 400);
  // Games picked in the modal (no campaign games needed).
  const own = await fs({ spins: 3, spinValue: '0.10', games: [4823] });
  assert.deepEqual([own.status, own.body.freeSpins.games.map((g) => g.id)], [200, [4823]]);
  assert.equal((await p('POST', `/api/me/free-spins/${own.body.freeSpins.id}/claim`, {})).status, 200);
  await adm('PUT', '/api/admin/promotions/config', { casinoFs: { games: '4821, 4822' } });
  const r = await fs({ spins: 5, spinValue: '0.20', days: 3 });
  assert.deepEqual([r.status, r.body.freeSpins.spins, r.body.freeSpins.value, r.body.freeSpins.games.length], [200, 5, 1, 2]);
  assert.equal((await fs({ spins: 5, spinValue: '0.20' })).status, 409);
  assert.equal((await p('GET', '/api/me/free-spins/active')).body.freeSpins.spinsLeft, 5);
  // The admin users list and detail show the player's available free spins.
  const meRow = (await adm('GET', '/api/admin/users')).body.users.find((u) => u.id === me.id);
  assert.equal(meRow.freeSpins, 5);
  const det = (await adm('GET', `/api/admin/users/${me.id}`)).body;
  assert.ok(Array.isArray(det.freeSpins) && det.freeSpins.some((s) => s.status === 'active' && s.spinsLeft === 5));
});

test('admin players: wallet credit/debit, free bets, ban and the detail page', async () => {
  const adm = await adminClient();
  const p = await newPlayer();
  const me = (await p('GET', '/api/me')).body.user;
  // Credit, then take some back; never below zero.
  assert.equal((await adm('POST', `/api/admin/users/${me.id}/balance`, { amount: '50' })).body.balance, 50);
  assert.equal((await adm('POST', `/api/admin/users/${me.id}/balance`, { amount: '-20' })).body.balance, 30);
  assert.equal((await adm('POST', `/api/admin/users/${me.id}/balance`, { amount: '-100' })).status, 400);
  assert.equal((await adm('POST', `/api/admin/users/${me.id}/balance`, { amount: 'abc' })).status, 400);
  assert.equal((await adm('POST', `/api/admin/users/${me.id}/freebet`, { amount: '10,5' })).body.freebet, 10.5);
  assert.equal((await p('POST', `/api/admin/users/${me.id}/balance`, { amount: '50' })).status, 403); // players cannot
  const d = (await adm('GET', `/api/admin/users/${me.id}`)).body;
  assert.equal(d.user.balance, 30);
  assert.equal(d.user.freebet, 10.5);
  assert.deepEqual(d.transactions.map((t) => t.type), ['admin_debit', 'admin_credit']);
  assert.equal(d.user.kycStatus, 'not_submitted');
  // Ban: signed out at once, cannot sign in again; unban restores it.
  assert.equal((await adm('POST', `/api/admin/users/${me.id}/ban`, { banned: true })).status, 200);
  assert.equal((await p('GET', '/api/me')).body.user, null);
  const again = client();
  assert.equal((await again('POST', '/api/auth/login', { email: me.email, password: adult.password })).status, 403);
  assert.equal((await adm('POST', `/api/admin/users/${me.id}/ban`, { banned: false })).status, 200);
  assert.equal((await again('POST', '/api/auth/login', { email: me.email, password: adult.password })).status, 200);
  const admMe = (await adm('GET', '/api/me')).body.user;
  assert.equal((await adm('POST', `/api/admin/users/${admMe.id}/ban`, { banned: true })).status, 400);
});

test('admin: future games setting (0–180 days) is saved', async () => {
  const adm = await adminClient();
  assert.equal((await adm('POST', '/api/admin/winhouse/future', { days: 200 })).status, 400);
  const r = await adm('POST', '/api/admin/winhouse/future', { days: 45 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.futureDays, 45);
  assert.equal(db.prepare("SELECT value FROM settings WHERE key = 'winhouse.futureDays'").get().value, '45');
  assert.equal((await client()('POST', '/api/admin/winhouse/future', { days: 10 })).status, 401);
  assert.equal((await client()('GET', '/api/events')).status, 200);
});

test('a live game WinHouse no longer lists leaves the public lists after a minute; its own page stays', async () => {
  const id = Number(db.prepare(`INSERT INTO events (sport, competition, home, away, start_time, status, source, external_id, created_at, updated_at, wh_missing_since)
    VALUES ('futebol', 'L', 'Gone FC', 'Away FC', ?, 'live', 'winhouse', 'gone-1', ?, ?, ?)`).run(new Date().toISOString(), new Date().toISOString(), new Date().toISOString(), new Date(Date.now() - 5 * 60_000).toISOString()).lastInsertRowid);
  const c = client();
  const live = await c('GET', '/api/events?status=live');
  assert.ok(!live.body.events.some((e) => e.id === id));
  assert.ok(!(await c('GET', '/api/events')).body.events.some((e) => e.id === id));
  assert.equal((await c('GET', `/api/events/${id}`)).status, 200);
  // Missing for only a few seconds (a list hiccup): still shown.
  db.prepare('UPDATE events SET wh_missing_since = ? WHERE id = ?').run(new Date().toISOString(), id);
  assert.ok((await c('GET', '/api/events?status=live')).body.events.some((e) => e.id === id));
});

test('API answers are never cached; the admin sees where the database lives', async () => {
  const res = await fetch(`${base}/api/events`);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  const adm = await adminClient();
  const s = await adm('GET', '/api/admin/stats');
  assert.equal(typeof s.body.storage.persistent, 'boolean');
  assert.ok(s.body.storage.path);
});

test('profile: only the fields sent change; NIF, IBAN and preferences are checked', async () => {
  const c = await newPlayer();
  let r = await c('PATCH', '/api/me', { iban: 'pt50 0002 0123 1234 5678 9015 4', ibanName: 'Ana Silva', nif: '210 000 009' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.user.iban, 'PT50000201231234567890154');
  assert.equal(r.body.user.nif, '210000009');
  assert.equal(r.body.user.name, 'Ana Silva');
  r = await c('PATCH', '/api/me', { prefs: { notifyPromos: true, bogus: true, shareData: 'yes' } });
  assert.equal(r.body.user.prefs.notifyPromos, true);
  assert.equal(r.body.user.prefs.notifyResults, true); // default kept
  assert.equal(r.body.user.prefs.shareData, false); // not a boolean: ignored
  assert.equal(r.body.user.prefs.bogus, undefined);
  assert.equal(r.body.user.iban, 'PT50000201231234567890154'); // untouched
  assert.equal((await c('PATCH', '/api/me', { nif: '12345' })).status, 400);
  assert.equal((await c('PATCH', '/api/me', { nif: '123456789' })).status, 400); // sequential placeholder
  assert.equal((await c('PATCH', '/api/me', { nif: '111111111' })).status, 400); // repeated digits
  assert.equal((await c('PATCH', '/api/me', { iban: 'nada' })).status, 400);
  assert.equal((await c('PATCH', '/api/me', { name: 'A' })).status, 400);
});

test('profile: sessions are listed and the others can be signed out', async () => {
  const email = `sess${++emailSeq}@example.com`;
  const a = client();
  assert.equal((await a('POST', '/api/auth/register', { ...adult, email })).status, 201);
  const b = client();
  assert.equal((await b('POST', '/api/auth/login', { email, password: adult.password })).status, 200);
  let r = await a('GET', '/api/me/sessions');
  assert.equal(r.body.sessions.length, 2);
  assert.equal(r.body.sessions.filter((s) => s.current).length, 1);
  r = await a('POST', '/api/me/sessions/end-others', {});
  assert.equal(r.body.ended, 1);
  assert.equal((await b('GET', '/api/me/sessions')).status, 401);
  assert.equal((await a('GET', '/api/me/sessions')).body.sessions.length, 1);
});

test('profile: activity summary and data export', async () => {
  const c = await newPlayer(50);
  const r = await c('GET', '/api/me/stats');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { bets: 0, staked: 0, won: 0, biggestWin: 0, deposits: 50, winRate: 0 });
  const x = await c('GET', '/api/me/export');
  assert.equal(x.status, 200);
  assert.equal(x.body.account.balance, 50);
  assert.equal(x.body.transactions[0].type, 'deposit');
  assert.ok(Array.isArray(x.body.bets));
});

test('profile: KYC upload checks type and size and puts the account in review', async () => {
  const c = await newPlayer();
  const png = Buffer.from('89504e470d0a1a0a', 'hex').toString('base64');
  assert.equal((await c('POST', '/api/me/kyc', { kind: 'selfie', mimeType: 'image/png', data: png })).status, 400);
  assert.equal((await c('POST', '/api/me/kyc', { kind: 'id_front', mimeType: 'text/html', data: png })).status, 400);
  const big = Buffer.alloc(5 * 1024 * 1024 + 1).toString('base64');
  assert.equal((await c('POST', '/api/me/kyc', { kind: 'id_front', mimeType: 'image/png', data: big })).status, 400);
  assert.equal((await client()('POST', '/api/me/kyc', { kind: 'id_front', mimeType: 'image/png', data: png })).status, 401);
  const r = await c('POST', '/api/me/kyc', { kind: 'id_front', mimeType: 'image/png', fileName: 'cc.png', data: png });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const k = await c('GET', '/api/me/kyc');
  assert.equal(k.body.status, 'pending');
  assert.equal(k.body.documents.length, 1);
  assert.equal(k.body.documents[0].kind, 'Documento (frente)');
  assert.equal(k.body.documents[0].status, 'pending');
});

test('admin settles a ticket by hand: each open leg decided, paid as the automatic settlement would', async () => {
  const adm = await adminClient();
  const p = await newPlayer(50);
  const a = await createEvent(adm);
  const b = await createEvent(adm, { 1: 1.5, X: 3, 2: 4 });
  const r = await p('POST', '/api/bets', { mode: 'multiple', stake: 10, selections: [{ selectionId: sel(a, '1').id, odds: 2 }, { selectionId: sel(b, '1').id, odds: 1.5 }] });
  assert.equal(r.status, 201);
  const open = (await adm('GET', '/api/admin/bets?status=open')).body.bets;
  const t = open.find((x) => x.legs.length === 2 && x.status === 'open');
  const [l1, l2] = t.legs;
  // Nothing chosen: refused.
  assert.equal((await adm('POST', `/api/admin/bets/${t.id}/settle`, { legs: {} })).status, 400);
  assert.equal((await adm('POST', `/api/admin/bets/${t.id}/settle`, { legs: { [l1.id]: 'maybe' } })).status, 400);
  // One leg decided: the ticket stays open.
  let s = await adm('POST', `/api/admin/bets/${t.id}/settle`, { legs: { [l1.id]: 'won' }, note: 'resultado confirmado no site oficial' });
  assert.deepEqual([s.status, s.body.status], [200, 'open']);
  // The other one void: won at 2.00 only → €20 paid.
  s = await adm('POST', `/api/admin/bets/${t.id}/settle`, { legs: { [l2.id]: 'void' } });
  assert.deepEqual([s.body.status, s.body.paid], ['won', 20]);
  assert.equal((await p('GET', '/api/wallet')).body.balance, 60);
  // Already settled: refused; the ticket says it was settled by hand.
  assert.equal((await adm('POST', `/api/admin/bets/${t.id}/settle`, { legs: { [l2.id]: 'lost' } })).status, 409);
  const after = (await adm('GET', '/api/admin/bets')).body.bets.find((x) => x.id === t.id);
  assert.ok(after.manual?.at);
  // A whole ticket voided: the stake goes back.
  const c = await createEvent(adm);
  const r2 = await p('POST', '/api/bets', { mode: 'single', stake: 5, selections: [{ selectionId: sel(c, 'X').id, odds: 3 }] });
  assert.equal(r2.status, 201);
  const t2 = (await adm('GET', '/api/admin/bets?status=open')).body.bets.find((x) => x.legs[0].eventId === c.id);
  s = await adm('POST', `/api/admin/bets/${t2.id}/settle`, { legs: { [t2.legs[0].id]: 'void' } });
  assert.equal(s.body.status, 'void');
  assert.equal((await p('GET', '/api/wallet')).body.balance, 60);
  // Players cannot.
  assert.equal((await p('POST', `/api/admin/bets/${t2.id}/settle`, { legs: {} })).status, 403);
});

test('board cache: with boardCacheMs the list is built once and shared for that long', async () => {
  const db2 = openDb(':memory:');
  seed(db2, () => {}, { sampleEvents: true });
  const s = createApp(db2, { boardCacheMs: 60_000 }).listen(0);
  try {
    const b = `http://127.0.0.1:${s.address().port}`;
    const first = await (await fetch(`${b}/api/events`)).json();
    db2.prepare("UPDATE events SET status = 'cancelled'").run();
    const again = await (await fetch(`${b}/api/events`)).json();
    assert.equal(again.events.length, first.events.length);   // the shared copy
    assert.ok(first.events.length > 0);
  } finally { s.close(); db2.close(); }
});

test('promotions consent: the sign-up box covers email and SMS (with a phone); the site question is dated', async () => {
  const c = client();
  let r = await c('POST', '/api/auth/register', { ...adult, email: `promo${++emailSeq}@example.com`, phone: '+351912345678', promos: true });
  assert.deepEqual([r.body.user.prefs.notifyPromos, r.body.user.prefs.notifySms, !!r.body.user.promoAskedAt], [true, true, true]);
  const p = await newPlayer();
  r = await p('PATCH', '/api/me', { prefs: { notifyPromos: true, notifySms: true, promoAsked: true } });
  assert.deepEqual([r.body.user.prefs.notifyPromos, r.body.user.prefs.notifySms, !!r.body.user.promoAskedAt], [true, false, true]); // no phone: no SMS
});

test('every player has a profile emblem: one of the two, drawn on sign-up', async () => {
  const seen = new Set();
  for (let i = 0; i < 12; i++) {
    const c = client();
    const r = await c('POST', '/api/auth/register', { ...adult, email: `emb${++emailSeq}@example.com` });
    assert.ok(['robo', 'hood'].includes(r.body.user.avatar));
    seen.add(r.body.user.avatar);
    assert.equal((await c('GET', '/api/me')).body.user.avatar, r.body.user.avatar); // kept
  }
  assert.equal(seen.size, 2); // both come out (12 draws: 1 in 2048 to fail by chance)
});

test('maintenance screen: switched in the admin, shown in the config, bets paused (not for admins)', async () => {
  const adm = await adminClient();
  const p = await newPlayer(50);
  const ev = await createEvent(adm);
  const bet = (c) => c('POST', '/api/bets', { mode: 'single', stake: 1, selections: [{ selectionId: sel(ev, '1').id, odds: 2 }] });
  assert.equal((await p('GET', '/api/config')).body.maintenance, null);
  // Players cannot switch it.
  assert.equal((await p('PUT', '/api/admin/maintenance', { on: true })).status, 403);

  let r = await adm('PUT', '/api/admin/maintenance', { on: true, scope: 'sports', message: 'Problema com os jogos ao vivo.' });
  assert.equal(r.status, 200);
  assert.ok(r.body.on && r.body.since);
  const m = (await p('GET', '/api/config')).body.maintenance;
  assert.deepEqual([m.scope, m.message], ['sports', 'Problema com os jogos ao vivo.']);
  r = await bet(p);
  assert.equal(r.status, 503);
  assert.match(r.body.error, /manutenção/);
  assert.equal((await bet(adm)).status === 503, false, 'admins are not held back');
  // Sports only: the casino is not stopped by it.
  assert.notEqual((await p('POST', '/api/casino/launch', { gameId: 'x' })).body.error, 'Estamos em manutenção. Brevemente disponível.');
  await adm('PUT', '/api/admin/maintenance', { on: true, scope: 'all' });
  assert.equal((await p('POST', '/api/casino/launch', { gameId: 'x' })).status, 503);

  // Off: back to normal.
  r = await adm('PUT', '/api/admin/maintenance', { on: false });
  assert.equal(r.body.on, false);
  assert.equal((await p('GET', '/api/config')).body.maintenance, null);
  assert.equal((await bet(p)).status, 201);
});

test('a WinHouse game in play that no live read confirmed for a while is not on the board', async () => {
  const now = new Date().toISOString();
  const old = new Date(Date.now() - 10 * 60_000).toISOString();
  const add = (ext, seen) => Number(db.prepare(`INSERT INTO events (sport, competition, home, away, start_time, status, source, external_id, wh_seen_at, created_at, updated_at)
    VALUES ('futebol', 'Liga', ?, 'B', ?, 'live', 'winhouse', ?, ?, ?, ?)`).run(`A${ext}`, now, ext, seen, now, now).lastInsertRowid);
  const fresh = add('wh-fresh', now);
  const frozen = add('wh-frozen', old);
  const ids = (await client()('GET', '/api/events?status=live')).body.events.map((e) => e.id);
  assert.ok(ids.includes(fresh));
  assert.ok(!ids.includes(frozen));
});

test('películas: the admin makes a cover; the site gets it only when they are switched on', async () => {
  const adm = await adminClient();
  const png = 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000' + '1f15c4890000000d49444154789c6360000002000100e221bc330000000049454e44ae426082', 'hex').toString('base64');
  // The two that come with the site (Gates of Olympus, computer and phone).
  const first = (await adm('GET', '/api/admin/skins')).body;
  assert.deepEqual(first.skins.map((s) => [s.code, s.side]), [['vs20olympgate', 'land'], ['vs20olympgate', 'port']]);
  assert.equal((await adm('POST', '/api/admin/skins', { code: 'vs20x', side: 'land', ratio: 1.76, box: [1, 2, 3, 4] })).status, 400, 'no picture');
  assert.equal((await adm('POST', '/api/admin/skins', { code: 'vs20x', side: 'up', ratio: 1.76, box: [1, 2, 3, 4], image: png })).status, 400);
  const made = await adm('POST', '/api/admin/skins', { code: 'vs20x', name: 'Jogo X', side: 'port', ratio: 0.5, box: [10, 20, 30, 5], image: png, refImage: png, align: { x: 1, y: -2, s: 0.7 } });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  const s = made.body.skin;
  assert.deepEqual([s.side, s.box, s.align, !!s.ref, s.clean], ['port', [10, 20, 30, 5], { x: 1, y: -2, s: 0.7 }, true, null]);
  const img = await fetch(base + s.img);
  assert.equal(img.headers.get('content-type'), 'image/png');
  // Off: the site gets none; for admins only: listed (the page decides by role).
  assert.deepEqual((await client()('GET', '/api/config')).body.skins, []);
  await adm('POST', '/api/admin/casino/skins', { mode: 'admin' });
  assert.ok((await client()('GET', '/api/config')).body.skins.some((k) => k.code === 'vs20x'));
  // When it shows: at most N s after the game loaded, or on the first touch.
  const timed = await adm('POST', '/api/admin/skins', { id: s.id, code: 'vs20x', side: 'port', ratio: 0.5, box: [10, 20, 30, 5], delay: 5.5, touch: false });
  assert.deepEqual([timed.body.skin.delay, timed.body.skin.touch], [5.5, false]);
  const live = (await client()('GET', '/api/config')).body.skins.find((k) => k.code === 'vs20x');
  assert.deepEqual([live.delay, live.touch], [5.5, false]);
  await adm('POST', `/api/admin/skins/${s.id}/enabled`, { on: false });
  assert.ok(!(await client()('GET', '/api/config')).body.skins.some((k) => k.code === 'vs20x'));
  assert.equal((await adm('POST', `/api/admin/skins/${s.id}/delete`, {})).status, 200);
  assert.equal((await adm('GET', '/api/admin/skins')).body.skins.length, 2);
  assert.equal((await client()('POST', '/api/admin/skins', { code: 'x' })).status, 401);
  await adm('POST', '/api/admin/casino/skins', { mode: 'off' });
});

test('banners do casino: o admin cria; o site mostra os que estão no ar para quem os deve ver', async () => {
  const adm = await adminClient();
  const png = 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000' + '1f15c4890000000d49444154789c6360000002000100e221bc330000000049454e44ae426082', 'hex').toString('base64');
  assert.equal((await adm('POST', '/api/admin/banners', { title: 'Sem imagem' })).status, 400);
  // The built-in "aviator" model is drawn, so it needs no image and still goes live.
  const av = (await adm('POST', '/api/admin/banners', { title: 'Aviator', cta: 'Jogar', link: '#/casino', model: 'aviator' }));
  assert.equal(av.status, 200);
  assert.equal(av.body.banner.model, 'aviator');
  assert.ok((await client()('GET', '/api/casino/banners')).body.banners.some((x) => x.title === 'Aviator' && x.model === 'aviator'));
  await adm('POST', `/api/admin/banners/${av.body.banner.id}/delete`, {});
  // A picture/video banner can tune its PC size (height/focus/fit) so a portrait image/video is not
  // cropped on the computer; the values are saved and clamped.
  const sb = (await adm('POST', '/api/admin/banners', { imageD: png, link: '#/promocoes', style: { pcH: 500, focal: 70, fit: 'contain' } })).body.banner;
  assert.deepEqual([sb.style.pcH, sb.style.focal, sb.style.fit], [140, 70, 'contain']); // pcH clamped to 140
  assert.ok((await client()('GET', '/api/casino/banners')).body.banners.some((x) => x.id === sb.id && x.style.focal === 70));
  await adm('POST', `/api/admin/banners/${sb.id}/delete`, {});
  assert.equal((await adm('POST', '/api/admin/banners', { title: 'X', imageD: png, link: 'javascript:alert(1)' })).status, 400, 'only #/ or https links');
  const a = (await adm('POST', '/api/admin/banners', { title: 'Free Spins', subtitle: '100 rodadas', cta: 'Jogar', link: '#/promocoes', terms: 'Dep. mín. 20 €', imageD: png })).body.banner;
  const b = (await adm('POST', '/api/admin/banners', { title: 'Só visitantes', imageD: png, imageM: png, audience: 'guest' })).body.banner;
  const c = (await adm('POST', '/api/admin/banners', { title: 'Futuro', imageD: png, startsAt: new Date(Date.now() + 86_400_000).toISOString() })).body.banner;
  assert.equal(a.img.m, a.img.d, 'without a phone picture the computer one is used');
  const guest = (await client()('GET', '/api/casino/banners')).body.banners.map((x) => x.title);
  assert.deepEqual(guest, ['Free Spins', 'Só visitantes']);
  const player = await newPlayer();
  assert.deepEqual((await player('GET', '/api/casino/banners')).body.banners.map((x) => x.title), ['Free Spins']);
  // Order, switch off, image, delete.
  await adm('POST', '/api/admin/banners/order', { ids: [b.id, a.id, c.id] });
  assert.deepEqual((await client()('GET', '/api/casino/banners')).body.banners.map((x) => x.title), ['Só visitantes', 'Free Spins']);
  await adm('POST', `/api/admin/banners/${b.id}/enabled`, { on: false });
  assert.deepEqual((await client()('GET', '/api/casino/banners')).body.banners.map((x) => x.title), ['Free Spins']);
  assert.equal((await fetch(base + a.img.d)).headers.get('content-type'), 'image/png');
  for (const x of [a, b, c]) assert.equal((await adm('POST', `/api/admin/banners/${x.id}/delete`, {})).status, 200);
  assert.equal((await client()('POST', '/api/admin/banners', { title: 'x' })).status, 401);
});

test('gestor de ligas: desligar uma liga esconde os jogos no site; religar fá-los voltar (nada é apagado)', async () => {
  const adm = await adminClient();
  const ev = (await adm('POST', '/api/admin/events', { sport: 'futebol', competition: 'Liga Bloqueável FC', home: 'A', away: 'B', startTime: new Date(Date.now() + 3600_000).toISOString(), odds: { 1: 2, X: 3, 2: 4 } })).body.event;
  const shown = () => client()('GET', '/api/events').then((r) => r.body.events.some((e) => e.id === ev.id));
  assert.ok(await shown());
  assert.ok((await adm('GET', '/api/admin/leagues')).body.leagues.some((l) => l.competition === 'Liga Bloqueável FC'));
  assert.equal((await adm('POST', '/api/admin/leagues', { blocked: ['Liga Bloqueável FC'] })).status, 200);
  assert.ok(!(await shown()), 'liga desligada fica escondida');
  assert.ok((await adm('GET', '/api/admin/leagues')).body.leagues.find((l) => l.competition === 'Liga Bloqueável FC').blocked);
  await adm('POST', '/api/admin/leagues', { blocked: [] });
  assert.ok(await shown(), 'religar traz os jogos de volta');
});

test('a winning accumulator keeps where it came from; an origin that does not fit the bet is ignored', async () => {
  const adm = await adminClient();
  const p = await newPlayer(50);
  const a = await createEvent(adm);
  const b = await createEvent(adm, { 1: 1.5, X: 3, 2: 4 });
  const acca = await p('POST', '/api/bets', { mode: 'multiple', stake: 5, origin: 'acca', selections: [{ selectionId: sel(a, '1').id, odds: 2 }, { selectionId: sel(b, '1').id, odds: 1.5 }] });
  const single = await p('POST', '/api/bets', { mode: 'single', stake: 5, origin: 'acca', selections: [{ selectionId: sel(a, '2').id, odds: sel(a, '2').odds }] });
  assert.deepEqual([acca.status, single.status], [201, 201]);
  const bets = new Map((await p('GET', '/api/bets')).body.bets.map((x) => [x.id, x]));
  assert.equal(bets.get(acca.body.betIds[0]).origin, 'acca');
  assert.equal(bets.get(single.body.betIds[0]).origin, null);
});

test('a pick on a game the feed plays as a second listing shows that copy live on the ticket', async () => {
  const adm = await adminClient();
  const ev = (await adm('POST', '/api/admin/events', { sport: 'futebol', competition: 'Teste', home: 'Lugano', away: 'Zalgiris',
    startTime: new Date(Date.now() + 3600_000).toISOString(), odds: { 1: 2, X: 3, 2: 4 } })).body.event;
  const p = await newPlayer(50);
  await p('POST', '/api/bets', { mode: 'single', stake: 10, selections: [{ selectionId: sel(ev, '1').id, odds: 2 }] });
  const kick = new Date(Date.now() - 40 * 60_000).toISOString();
  db.prepare('UPDATE events SET start_time = ? WHERE id = ?').run(kick, ev.id);
  const copy = Number(db.prepare(`INSERT INTO events (sport, competition, home, away, start_time, status, home_score, away_score, clock, created_at, updated_at)
    VALUES ('futebol', 'Teste', 'Lugano', 'Zalgiris Kaunas', ?, 'live', 1, 0, '38''', ?, ?)`).run(kick, kick, kick).lastInsertRowid);
  const leg = (await p('GET', '/api/bets')).body.bets[0].legs[0];
  assert.deepEqual([leg.eventStatus, leg.score, leg.eventId, leg.clock], ['live', '1 - 0', copy, "38'"]);
});
