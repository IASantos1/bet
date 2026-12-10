import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, setSetting } from '../server/db.js';
import { seed } from '../server/seed.js';
import { createApp } from '../server/app.js';
import { config } from '../server/config.js';
import { saveAffiliateConfig, affiliateConfig, ensureProfile, attribute, onReferredDeposit, setAffiliateModel, enrollAffiliate, unenrollAffiliate, adminAffiliates, affiliateView } from '../server/affiliates.js';
import { previewRevshare, simulateRevshare, closeRevsharePeriod, approveRevsharePeriod, payRevsharePeriod, saveRevshareCost, reconcileRevshare } from '../server/affiliate-revshare.js';

function setup({ casino = false } = {}) {
  const db = openDb(':memory:');
  seed(db);
  const admin = db.prepare("SELECT id FROM users WHERE role = 'admin'").get().id;
  // This suite is about Revenue Share, so its affiliates are created on that model by default; the
  // first-deposit tests switch an affiliate over explicitly with setAffiliateModel. The NGR base is
  // sports only by default (casino excluded); `casino: true` opts a test into counting casino losses.
  saveAffiliateConfig(db, { revshareMode: 'test', rateBps: 2000, model: 'revshare', revshareCasino: casino }, { actor: admin, reason: 'ativar testes de Revenue Share' });
  let n = 0;
  const user = (name = null) => { n += 1; return Number(db.prepare(
    "INSERT INTO users (email,name,birthdate,password_hash,created_at) VALUES (?,?,'1990-01-01','x',?)"
  ).run(`revshare${n}@example.test`, name || `Jogador ${n}`, new Date().toISOString()).lastInsertRowid); };
  // Opt-in: an affiliate only earns/recruits once the operator enrols them. Tests enrol explicitly.
  const enroll = (uid, model = 'revshare') => enrollAffiliate(db, uid, { actor: admin, model, reason: 'inscrever afiliado para o teste' }).profile;
  // Create a player, enrol them as an affiliate on `model`, and return their referral code.
  const affiliate = (name = 'Afiliado', model = 'revshare') => { const id = user(name); enroll(id, model); return { id, code: ensureProfile(db, id).referral_code }; };
  return { db, admin, user, enroll, affiliate };
}

function addBet(db, userId, { stake, payout, status = 'lost', realStake = stake, realPayout = payout, bonus = 0, free = 0, at = '2026-03-15T12:00:00.000Z' }) {
  db.prepare(`INSERT INTO bets
    (user_id,type,stake_cents,total_odds,potential_cents,status,payout_cents,created_at,settled_at,
     real_stake_cents,bonus_stake_cents,freebet_stake_cents,real_payout_cents)
    VALUES (?,'single',?,2.0,? ,?,?,?, ?,?,?,?,?)`).run(
      userId, stake, payout, status, payout, at, at, realStake, bonus, free, realPayout);
}

// A deposit by a referred player: the commission is 20% of the deposited money they lose.
function addDeposit(db, userId, cents, at = '2026-01-10T12:00:00.000Z') {
  db.prepare(`INSERT INTO transactions (user_id, type, amount_cents, balance_after_cents, description, ref, created_at)
    VALUES (?, 'deposit', ?, ?, 'Depósito', ?, ?)`).run(userId, cents, cents, `dep:${userId}:${at}:${cents}`, at);
}

function attributeForHistoricalRevshareTest(db, referredUserId, code) {
  const result = attribute(db, { referredUserId, code });
  db.prepare("UPDATE referral_attributions SET effective_from = '2026-01-01T00:00:00.000Z' WHERE referred_user_id = ?").run(referredUserId);
  return result;
}

function addCasinoMove(db, userId, txId, amount, spinsId = null, at = '2026-03-15T12:00:00.000Z') {
  db.prepare(`INSERT INTO casino_moves
    (transaction_id,user_id,spins_id,amount_cents,balance_after_cents,round_id,type,round_end,game,created_at)
    VALUES (?,?,?, ?,0,'round-1','bet',1,'Demo Slot',?)`).run(txId, userId, spinsId, amount, at);
}

test('modelo 1.º depósito: 10% quando ligado, nada quando desligado, e afiliados em RevShare ficam de fora', () => {
  const s = setup();
  assert.equal(affiliateConfig(s.db).enabled, false);
  assert.equal(affiliateConfig(s.db).rateBps, 2000);
  // The operator puts this affiliate on the first-deposit model (the suite defaults to Revenue Share).
  const affiliate = s.user('Afiliado');
  const { profile } = setAffiliateModel(s.db, affiliate, { actor: s.admin, model: 'first_deposit', reason: 'passar para o modelo de 1.º depósito' });
  assert.equal(profile.model, 'first_deposit');
  s.enroll(affiliate, 'first_deposit'); // opt-in: the affiliate only earns once the operator enrols them
  const referred = s.user('Convidado');
  assert.ok(attribute(s.db, { referredUserId: referred, code: profile.referral_code }));
  // Programme off: no commission, whatever the model.
  assert.equal(onReferredDeposit(s.db, { userId: referred, amountCents: 5000, txId: 1, ref: 'demo:1' }), null);
  assert.equal(s.db.prepare('SELECT COUNT(*) AS n FROM affiliate_commissions').get().n, 0);
  // Switched on: the first eligible deposit earns 10% of it, once per referred player.
  saveAffiliateConfig(s.db, { enabled: true }, { actor: s.admin, reason: 'ligar o modelo de primeiro depósito' });
  const deposit = (amount, ref) => Number(s.db.prepare(`INSERT INTO transactions
    (user_id, type, amount_cents, balance_after_cents, description, ref, created_at)
    VALUES (?, 'deposit', ?, ?, 'Depósito', ?, ?)`).run(referred, amount, amount, ref, new Date().toISOString()).lastInsertRowid);
  const t1 = deposit(5000, 'demo:1');
  const id = onReferredDeposit(s.db, { userId: referred, amountCents: 5000, txId: t1, ref: 'demo:1' });
  assert.ok(id);
  const row = s.db.prepare('SELECT * FROM affiliate_commissions WHERE id = ?').get(id);
  assert.equal(row.rate_bps, 1000);
  assert.equal(row.commission_cents, 500);
  const t2 = deposit(9000, 'demo:2');
  assert.equal(onReferredDeposit(s.db, { userId: referred, amountCents: 9000, txId: t2, ref: 'demo:2' }), null);
  assert.equal(s.db.prepare('SELECT COUNT(*) AS n FROM affiliate_commissions').get().n, 1);
  // A second affiliate left on Revenue Share earns nothing through this path.
  const revAff = s.user('Afiliado RevShare');
  s.enroll(revAff, 'revshare');
  const revCode = ensureProfile(s.db, revAff).referral_code;
  assert.equal(ensureProfile(s.db, revAff).model, 'revshare');
  const revReferred = s.user('Convidado RevShare');
  attribute(s.db, { referredUserId: revReferred, code: revCode });
  assert.equal(onReferredDeposit(s.db, { userId: revReferred, amountCents: 5000, txId: 3, ref: 'demo:3' }), null);
  assert.equal(s.db.prepare('SELECT COUNT(*) AS n FROM affiliate_commissions').get().n, 1);
});

test('simulação calcula GGR/NGR a 20%, exclui bónus, Free Spins e não credita carteiras', () => {
  const s = setup({ casino: true });
  const { id: affiliate, code } = s.affiliate('Afiliado', 'revshare');
  const referred = s.user('Convidado');
  attributeForHistoricalRevshareTest(s.db, referred, code);
  addDeposit(s.db, referred, 100000);
  addBet(s.db, referred, { stake: 10000, payout: 3000, status: 'won' });
  addBet(s.db, referred, { stake: 5000, payout: 2000, realStake: 3000, realPayout: 1200, bonus: 2000, status: 'won' });
  addBet(s.db, referred, { stake: 9000, payout: 9000, status: 'void' });
  addCasinoMove(s.db, referred, 'casino-real-bet', -5000);
  addCasinoMove(s.db, referred, 'casino-real-win', 1000);
  addCasinoMove(s.db, referred, 'casino-free-spin-bet', -2000, 77);
  addCasinoMove(s.db, referred, 'casino-free-spin-win', 6000, 77);
  // An open round is not a settled casino result and must not count as a loss.
  s.db.prepare(`INSERT INTO casino_moves
    (transaction_id,user_id,spins_id,amount_cents,balance_after_cents,round_id,type,round_end,game,created_at)
    VALUES ('casino-open-round',?,NULL,-9000,0,'open-round','bet',0,'Demo Slot','2026-03-20T12:00:00.000Z')`).run(referred);
  // A round opened in February but closed in March belongs to the March settlement period.
  s.db.prepare(`INSERT INTO casino_moves
    (transaction_id,user_id,spins_id,amount_cents,balance_after_cents,round_id,type,round_end,game,created_at)
    VALUES ('casino-cross-month-bet',?,NULL,-4000,0,'cross-month','bet',0,'Demo Slot','2026-02-28T23:59:00.000Z')`).run(referred);
  s.db.prepare(`INSERT INTO casino_moves
    (transaction_id,user_id,spins_id,amount_cents,balance_after_cents,round_id,type,round_end,game,created_at)
    VALUES ('casino-cross-month-win',?,NULL,500,0,'cross-month','win',1,'Demo Slot','2026-03-01T00:01:00.000Z')`).run(referred);
  const before = s.db.prepare('SELECT balance_cents FROM users WHERE id = ?').get(affiliate).balance_cents;
  const report = simulateRevshare(s.db, { period: '2026-03', actor: s.admin });
  const row = report.rows.find((x) => x.affiliateUserId === affiliate);
  // Sports: €100 stake - €30 payout + €30 real stake - €12 real payout (real-money slice).
  // Casino: €50 stake - €10 payout, plus a €40/€5 round closed in March. Open rounds and Free Spins are excluded.
  assert.equal(row.ggr, 16300);
  assert.equal(row.ngr, 16300);
  assert.equal(row.commission, 3260);
  assert.equal(report.rateBps, 2000);
  assert.equal(s.db.prepare('SELECT balance_cents FROM users WHERE id = ?').get(affiliate).balance_cents, before);
  assert.equal(s.db.prepare('SELECT COUNT(*) AS n FROM transactions WHERE type = \'affiliate_commission\'').get().n, 0);
  assert.equal(s.db.prepare("SELECT status FROM affiliate_revshare_periods WHERE period='2026-03' AND mode='test'").get().status, 'simulated');
});

test('por omissão a comissão é só do desporto — o casino não entra no NGR do afiliado', () => {
  const s = setup(); // default: casino excluded
  const { id: affiliate, code } = s.affiliate('Afiliado', 'revshare');
  const referred = s.user('Convidado');
  attributeForHistoricalRevshareTest(s.db, referred, code);
  addDeposit(s.db, referred, 100000);
  // Sports: €30 stake − €18 payout = €12 GGR. Casino: a big loss that must be ignored.
  addBet(s.db, referred, { stake: 2000, payout: 0, status: 'lost' });
  addBet(s.db, referred, { stake: 1000, payout: 1800, status: 'won' });
  addCasinoMove(s.db, referred, 'casino-bet', -9000);
  addCasinoMove(s.db, referred, 'casino-win', 500);
  const report = simulateRevshare(s.db, { period: '2026-03', actor: s.admin });
  const row = report.rows.find((x) => x.affiliateUserId === affiliate);
  assert.equal(report.base, 'sports'); // casino is not part of the base
  assert.equal(row.ggr, 1200); // sports only (€12), the €85 casino loss is ignored
  assert.equal(row.ngr, 1200);
  assert.equal(row.commission, 240); // 20% of €12
});

test('carryover negativo reduz a comissão do mês seguinte e a simulação é idempotente', () => {
  const s = setup();
  const { id: affiliate, code } = s.affiliate('Afiliado', 'revshare');
  const referred = s.user('Convidado');
  attributeForHistoricalRevshareTest(s.db, referred, code);
  addDeposit(s.db, referred, 100000);
  addBet(s.db, referred, { stake: 1000, payout: 6000, status: 'won', at: '2026-01-15T12:00:00.000Z' });
  const jan = simulateRevshare(s.db, { period: '2026-01', actor: s.admin });
  // The player is €50 up: nothing of their deposit is lost, so no commission and nothing to carry yet.
  assert.equal(jan.rows.find((x) => x.affiliateUserId === affiliate).commission, 0);
  addBet(s.db, referred, { stake: 10000, payout: 0, status: 'lost', at: '2026-02-15T12:00:00.000Z' });
  const feb = simulateRevshare(s.db, { period: '2026-02', actor: s.admin });
  const row = feb.rows.find((x) => x.affiliateUserId === affiliate);
  // They lose €100 in February, but €50 of it was January's winnings: only €50 of deposit is lost.
  assert.equal(row.ngr, 5000);
  assert.equal(row.commission, 1000); // €50 × 20%
  simulateRevshare(s.db, { period: '2026-02', actor: s.admin });
  assert.equal(s.db.prepare("SELECT COUNT(*) AS n FROM affiliate_revshare_periods WHERE affiliate_user_id=? AND period='2026-02' AND mode='test'").get(affiliate).n, 1);
});

test('o operador pode ativar a produção do Revenue Share', () => {
  const s = setup();
  assert.equal(affiliateConfig(s.db).revshareMode, 'test');
  const next = saveAffiliateConfig(s.db, { revshareMode: 'live' }, { actor: s.admin, reason: 'validação concluída pelo operador' });
  assert.equal(next.revshareMode, 'live');
  assert.equal(affiliateConfig(s.db).revshareMode, 'live');
});

test('o modelo do afiliado é alterado pelo operador e fica na auditoria', () => {
  const s = setup();
  const affiliate = s.user('Afiliado');
  assert.equal(ensureProfile(s.db, affiliate).model, 'revshare'); // suite default
  const { profile } = setAffiliateModel(s.db, affiliate, { actor: s.admin, model: 'first_deposit', reason: 'passar para o modelo de 1.º depósito' });
  assert.equal(profile.model, 'first_deposit');
  assert.ok(s.db.prepare("SELECT 1 FROM affiliate_audit WHERE action='profile.model' AND entity_id=? AND result='first_deposit'").get(String(affiliate)));
  assert.throws(() => setAffiliateModel(s.db, affiliate, { actor: s.admin, model: 'nonsense', reason: 'modelo inválido' }), /inválido/);
  assert.throws(() => setAffiliateModel(s.db, affiliate, { actor: s.admin, model: 'revshare', reason: 'x' }), /motivo/);
});

test('ajustes de custos são auditados e deduzidos do NGR antes dos 20%', () => {
  const s = setup();
  const { id: affiliate, code } = s.affiliate('Afiliado', 'revshare');
  const referred = s.user('Convidado');
  attributeForHistoricalRevshareTest(s.db, referred, code);
  addDeposit(s.db, referred, 100000);
  addBet(s.db, referred, { stake: 10000, payout: 0, status: 'lost' });
  saveRevshareCost(s.db, { affiliateUserId: affiliate, period: '2026-03', costCents: 2500, reason: 'custo contratual do fornecedor', actor: s.admin });
  const report = simulateRevshare(s.db, { period: '2026-03', actor: s.admin });
  const row = report.rows.find((x) => x.affiliateUserId === affiliate);
  assert.equal(row.ggr, 10000);
  assert.equal(row.ngr, 7500);
  assert.equal(row.commission, 1500);
  assert.ok(s.db.prepare("SELECT 1 FROM affiliate_audit WHERE action='revshare.cost.update' AND entity_id=?").get(String(affiliate)));
});

test('API administrativa disponibiliza a simulação em modo de teste e permite ativar a produção', async () => {
  const s = setup();
  const previous = config.paymentsMode;
  config.paymentsMode = 'demo';
  const server = createApp(s.db, { loginAttempts: 1000, registrations: 1000 }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  let cookie = '';
  const call = async (method, path, body) => {
    const response = await fetch(base + path, { method, headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}),
    }, body: body ? JSON.stringify(body) : undefined });
    const setCookies = response.headers.getSetCookie?.() || [];
    if (setCookies.length) cookie = setCookies.map((x) => x.split(';')[0]).join('; ');
    return { status: response.status, body: await response.json().catch(() => null) };
  };
  try {
    const login = await call('POST', '/api/auth/login', { email: config.adminEmail || 'admin@classicbet.local', password: config.adminPassword || 'admin12345' });
    assert.equal(login.status, 200);
    const configResponse = await call('GET', '/api/admin/affiliates');
    assert.equal(configResponse.body.config.revshareMode, 'test');
    const simulation = await call('POST', '/api/admin/affiliates/revshare/simulate', { period: '2026-03' });
    assert.equal(simulation.status, 200);
    assert.equal(simulation.body.mode, 'test');
    const production = await call('PUT', '/api/admin/affiliates/config', { config: { revshareMode: 'live' }, reason: 'validação concluída pelo operador' });
    assert.equal(production.status, 200);
    assert.equal(affiliateConfig(s.db).revshareMode, 'live');
  } finally {
    server.close();
    config.paymentsMode = previous;
  }
});

test('Revenue Share usa o mês civil de Portugal e inclui rondas fechadas após a meia-noite local', () => {
  const s = setup({ casino: true });
  const { id: affiliate, code } = s.affiliate('Afiliado', 'revshare');
  const referred = s.user('Convidado');
  attributeForHistoricalRevshareTest(s.db, referred, code);
  addDeposit(s.db, referred, 100000);
  s.db.prepare(`INSERT INTO casino_moves
    (transaction_id,user_id,spins_id,amount_cents,balance_after_cents,round_id,type,round_end,game,created_at)
    VALUES ('lisbon-boundary-bet',?,NULL,-4000,0,'lisbon-boundary','bet',0,'Demo Slot','2026-03-31T23:30:00.000Z')`).run(referred);
  s.db.prepare(`INSERT INTO casino_moves
    (transaction_id,user_id,spins_id,amount_cents,balance_after_cents,round_id,type,round_end,game,created_at)
    VALUES ('lisbon-boundary-win',?,NULL,500,0,'lisbon-boundary','win',1,'Demo Slot','2026-03-31T23:40:00.000Z')`).run(referred);
  const report = simulateRevshare(s.db, { period: '2026-04', actor: s.admin });
  const row = report.rows.find((x) => x.affiliateUserId === affiliate);
  assert.equal(row.ggr, 3500);
  assert.equal(row.commission, 700);
});

test('período real exige aprovação manual e o pagamento é idempotente', () => {
  const s = setup();
  const { id: affiliate, code } = s.affiliate('Afiliado', 'revshare');
  const referred = s.user('Convidado');
  attributeForHistoricalRevshareTest(s.db, referred, code);
  addDeposit(s.db, referred, 100000);
  addBet(s.db, referred, { stake: 10000, payout: 0, status: 'lost', at: '2026-03-15T12:00:00.000Z' });
  setSetting(s.db, 'affiliate.config', { ...affiliateConfig(s.db), revshareMode: 'live' });
  const closed = closeRevsharePeriod(s.db, { period: '2026-03', actor: s.admin });
  assert.throws(() => saveRevshareCost(s.db, { affiliateUserId: affiliate, period: '2026-03', costCents: 100, reason: 'alterar após fecho', actor: s.admin }), /já foi fechado/);
  const period = s.db.prepare("SELECT * FROM affiliate_revshare_periods WHERE affiliate_user_id=? AND period='2026-03' AND mode='live'").get(affiliate);
  assert.equal(period.status, 'pending_approval');
  assert.equal(period.commission_cents, 2000);
  assert.throws(() => payRevsharePeriod(s.db, period.id, { actor: s.admin }), /aprovados/);
  approveRevsharePeriod(s.db, period.id, { actor: s.admin, reason: 'reconciliação confirmada' });
  const paid = payRevsharePeriod(s.db, period.id, { actor: s.admin });
  assert.equal(paid.status, 'paid');
  payRevsharePeriod(s.db, period.id, { actor: s.admin });
  assert.equal(s.db.prepare("SELECT balance_cents FROM users WHERE id=?").get(affiliate).balance_cents, 2000);
  assert.equal(s.db.prepare("SELECT COUNT(*) AS n FROM transactions WHERE ref=?").get(`affiliate-revshare:${period.id}`).n, 1);
  assert.equal(reconcileRevshare(s.db).ok, true);
  assert.equal(closed[0].status, 'pending_approval');
});


test('opt-in: ninguém é afiliado até o operador inscrever — sem inscrição não aparece, não atribui nem ganha', () => {
  const s = setup(); // config model revshare, revshareMode test
  saveAffiliateConfig(s.db, { enabled: true }, { actor: s.admin, reason: 'ligar o modelo de primeiro depósito' });
  const player = s.user('Jogador curioso');
  // The player opened the affiliate section: a latent profile exists, but they are NOT an affiliate.
  const code = ensureProfile(s.db, player).referral_code;
  assert.equal(affiliateView(s.db, player, { baseUrl: 'https://x' }).enrolled, false);
  assert.equal(affiliateView(s.db, player, { baseUrl: 'https://x' }).enabled, false);
  assert.equal(adminAffiliates(s.db, {}).length, 0); // not listed as an affiliate
  // Their link recruits nobody while they are not enrolled.
  const guest = s.user('Convidado');
  assert.equal(attribute(s.db, { referredUserId: guest, code }), null);
  assert.equal(s.db.prepare('SELECT COUNT(*) AS n FROM referral_attributions').get().n, 0);

  // The operator enrols them on first-deposit: now they are a listed affiliate and recruit.
  enrollAffiliate(s.db, player, { actor: s.admin, model: 'first_deposit', reason: 'convidado aceitou ser afiliado' });
  assert.equal(affiliateView(s.db, player, { baseUrl: 'https://x' }).enabled, true);
  assert.equal(adminAffiliates(s.db, {}).length, 1);
  const guest2 = s.user('Convidado 2');
  assert.ok(attribute(s.db, { referredUserId: guest2, code }));
  const dep = Number(s.db.prepare(`INSERT INTO transactions (user_id, type, amount_cents, balance_after_cents, description, ref, created_at)
    VALUES (?, 'deposit', 5000, 5000, 'Depósito', 'demo:e1', ?)`).run(guest2, new Date().toISOString()).lastInsertRowid);
  assert.ok(onReferredDeposit(s.db, { userId: guest2, amountCents: 5000, txId: dep, ref: 'demo:e1' }));

  // Removing them from the programme stops future earning and delisting; history (the commission) stays.
  unenrollAffiliate(s.db, player, { actor: s.admin, reason: 'saiu do programa' });
  assert.equal(adminAffiliates(s.db, {}).length, 0);
  assert.equal(affiliateView(s.db, player, { baseUrl: 'https://x' }).enabled, false);
  const guest3 = s.user('Convidado 3');
  assert.equal(attribute(s.db, { referredUserId: guest3, code }), null);
  assert.equal(s.db.prepare("SELECT COUNT(*) AS n FROM affiliate_commissions").get().n, 1); // past commission kept
  assert.ok(s.db.prepare("SELECT 1 FROM affiliate_audit WHERE action='profile.enroll'").get());
  assert.ok(s.db.prepare("SELECT 1 FROM affiliate_audit WHERE action='profile.unenroll'").get());
});

test('opt-in RevShare: afiliado não inscrito fica fora da simulação de NGR', () => {
  const s = setup();
  const affiliate = s.user('Afiliado não inscrito');
  const code = ensureProfile(s.db, affiliate).referral_code;
  // Manual attribution directly (bypasses the enrol gate on attribute), but the affiliate is not enrolled.
  const referred = s.user('Convidado');
  s.db.prepare(`INSERT INTO referral_attributions (affiliate_user_id, referred_user_id, referral_code, source, status, attributed_at, effective_from)
    VALUES (?, ?, ?, 'admin', 'pending', ?, '2026-01-01T00:00:00.000Z')`).run(affiliate, referred, code, '2026-03-01T00:00:00.000Z');
  addBet(s.db, referred, { stake: 10000, payout: 0, status: 'lost' });
  addDeposit(s.db, referred, 10000);
  const before = previewRevshare(s.db, { period: '2026-03', mode: 'test' });
  assert.equal(before.rows.find((x) => x.affiliateUserId === affiliate), undefined); // excluded
  s.enroll(affiliate, 'revshare');
  const after = previewRevshare(s.db, { period: '2026-03', mode: 'test' });
  assert.equal(after.rows.find((x) => x.affiliateUserId === affiliate).commission, 2000); // now counted
});

test('atribuição manual RevShare respeita a data efetiva e exclui atividade anterior', () => {
  const s = setup();
  const affiliate = s.user('Afiliado manual');
  s.enroll(affiliate, 'revshare');
  const profile = ensureProfile(s.db, affiliate);
  const referred = s.user('Jogador associado manualmente');
  const assignedAt = '2026-11-22T12:00:00.000Z';
  const effectiveFrom = '2026-11-01T00:00:00.000Z';
  s.db.prepare(`INSERT INTO referral_attributions
    (affiliate_user_id, referred_user_id, referral_code, source, status, attributed_at, effective_from)
    VALUES (?, ?, ?, 'admin', 'pending', ?, ?)`).run(affiliate, referred, profile.referral_code, assignedAt, effectiveFrom);

  addBet(s.db, referred, { stake: 5000, payout: 0, at: '2026-10-31T23:59:00.000Z' });
  addBet(s.db, referred, { stake: 1200, payout: 0, at: '2026-11-01T00:01:00.000Z' });
  addCasinoMove(s.db, referred, 'manual-before-date', -3000, null, '2026-10-31T23:59:00.000Z');
  addCasinoMove(s.db, referred, 'manual-after-date', -700, null, '2026-11-01T00:02:00.000Z');

  const report = previewRevshare(s.db, { period: '2026-11', mode: 'test' });
  const row = report.rows.find((x) => x.affiliateUserId === affiliate);
  assert.equal(row.sportsStake, 1200);
  assert.equal(row.sportsPayout, 0);
  assert.equal(row.casinoStake, 700);
  assert.equal(row.casinoPayout, 0);
  assert.equal(row.referredPlayers, 1);
});

test('a comissão é 20% do depósito perdido, não do valor apostado', () => {
  const s = setup();
  const { id: affiliate, code } = s.affiliate('Afiliado', 'revshare');
  const ana = s.user('Ana');
  attributeForHistoricalRevshareTest(s.db, ana, code);
  // Deposits €20, bets €20, loses it: the affiliate earns 20% of €20 = €4.
  addDeposit(s.db, ana, 2000, '2026-03-01T10:00:00.000Z');
  addBet(s.db, ana, { stake: 2000, payout: 0, status: 'lost' });
  // Bruno deposits €20 and plays it round many times (€200 of bets) before losing it all: still €4, not 20% of €200.
  const bruno = s.user('Bruno');
  attributeForHistoricalRevshareTest(s.db, bruno, code);
  addDeposit(s.db, bruno, 2000, '2026-03-01T10:00:00.000Z');
  for (let i = 0; i < 9; i += 1) addBet(s.db, bruno, { stake: 2000, payout: 2000, status: 'won' });
  addBet(s.db, bruno, { stake: 2000, payout: 0, status: 'lost' });
  // Carla got €50 without depositing (credit) and lost it: nothing.
  const carla = s.user('Carla');
  attributeForHistoricalRevshareTest(s.db, carla, code);
  addBet(s.db, carla, { stake: 5000, payout: 0, status: 'lost' });
  // Duarte deposits €100 and loses only €30: €30 counts, the €70 still in the account does not.
  const duarte = s.user('Duarte');
  attributeForHistoricalRevshareTest(s.db, duarte, code);
  addDeposit(s.db, duarte, 10000, '2026-03-01T10:00:00.000Z');
  addBet(s.db, duarte, { stake: 3000, payout: 0, status: 'lost' });
  const row = previewRevshare(s.db, { period: '2026-03', mode: 'test' }).rows.find((x) => x.affiliateUserId === affiliate);
  assert.equal(row.deposits, 14000);
  assert.equal(row.ggr, 2000 + 2000 + 0 + 3000);
  assert.equal(row.commission, 1400); // 20% of €70
});
