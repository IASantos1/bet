import { settleRaces } from './races.js';
import { config } from './config.js';
import { openDb, getSetting, setSetting, tx } from './db.js';
import { seed } from './seed.js';
import { createApp } from './app.js';
import { createFeed } from './feed.js';
import { createLiveSocket } from './livews.js';
import { createCasino } from './casino.js';
import { createSettlementEngine } from './settlement.js';
import { createTennisFeed, TENNIS_SOURCE } from './tennis.js';
import { createSportFeed, SPORT_SPECS } from './sports.js';
import { createPropLineFeed, DEFAULT_SPORT_KEYS } from './propline.js';
import { setRequestsPerMinute } from './providerlimit.js';
import { createWinHouseClient, createWinHouseFeed } from './winhouse.js';
import { createWinHouseTracker } from './whtracker.js';
import { createWinHouseOddsPush, sioUrl } from './whpush.js';
import { createWinHouseLive } from './whlive.js';
import { createRapidStream } from './rapidstream.js';
import { createStreamFetch } from './proxyfetch.js';
import { createStreamedLive } from './streamedlive.js';
import { createSportScore } from './sportscore.js';
import { createTheSportsLive } from './thesportslive.js';
import { createStripe } from './stripe.js';
import { createEupago } from './eupago.js';
import { createRevolut } from './revolut.js';
import { createRevolutPay } from './revolutpay.js';
import { createBrevo } from './brevo.js';
import { createTeamLogos, NAMED_PACKS } from './teamlogos.js';
import { createGoalApi } from './goalapi.js';
import { createBetby } from './betby.js';
import { createBetbyLink } from './betbylink.js';
import { createBetbyFeed, feedModes } from './betbyfeed.js';
import { createBetbyBets } from './betbybets.js';
import { settleBetbyLegs } from './betting.js';
import { gradePlayerMarket } from './playermarkets.js';
import { expireDue, runCashback, seedFsGames, retireWelcome, simplifyPromos2026, enableBoost2026, restoreFirstBetProtection2026 } from './promotions.js';
import { createBigBang } from './bigbang.js';
import { seedWheelRewards2026, rewardsAdminOnly2026, wheelPrizes5And10First, wheelAddNoPrize, wheelPrizesRodadas, rewardsWeekdaysOnly, rewardsGoLive2026 } from './casinorewards.js';
import { createTelegram } from './telegram.js';
import { startLoopDelay } from './loopdelay.js';
import { createBackups } from './backups.js';
import { createSanctions } from './sanctions.js';
import { createPush } from './push.js';

const db = openDb(config.dbPath);
if (retireWelcome(db)) console.log('[promoções] bónus de boas-vindas de 100% desligado (no 1.º depósito: Free Bet de depósito)');
if (simplifyPromos2026(db)) console.log('[promoções] ativas: Primeira aposta protegida (€5, odd 3), Free Spins (€20 → 100) e Boost de múltiplas; reload, cashback e free bet desligados');
if (enableBoost2026(db)) console.log('[promoções] Boost de múltiplas reativado');
if (restoreFirstBetProtection2026(db)) console.log('[promoções] 1.º depósito: Free Spins (€20 → 100) + 1.ª aposta protegida (€5, odd 3, até €10); só a free bet de depósito fica desligada');
if (seedWheelRewards2026(db)) console.log('[promoções] Giro da sorte ativado com tabela de prémios por omissão (o admin pode alterar)');
if (rewardsAdminOnly2026(db)) console.log('[promoções] Raspadinha e Giro da sorte em pré-lançamento: visíveis/jogáveis só para administradores');
if (wheelPrizes5And10First(db)) console.log('[promoções] Giro da sorte: prémios 5/10/15/20 Free Spins (5 e 10 mais prováveis), fatias proporcionais');
if (wheelAddNoPrize(db)) console.log('[promoções] Giro da sorte: adicionado o campo "Sem prémio" (o jogador pode não ganhar), 5 e 10 continuam os mais prováveis');
if (wheelPrizesRodadas(db)) console.log('[promoções] Giro da sorte: prémios 5/10/15/20/25 Free Spins + Sem prémio (pequenos mais prováveis, 25 o mais raro)');
if (rewardsWeekdaysOnly(db)) console.log('[promoções] Raspadinha e Giro da sorte: só em dias úteis (segunda a sexta, hora de Lisboa)');
if (rewardsGoLive2026(db)) console.log('[promoções] Raspadinha e Giro da sorte: pré-lançamento terminado — abertas a todos os jogadores elegíveis');
// 2FA deixou de ser obrigatório para administradores (continua disponível como opção no painel). Desliga,
// uma única vez, qualquer 2FA já ativo, para que ninguém fique a ter de introduzir o código ao entrar.
if (getSetting(db, 'admin2faOptional', null) === null) {
  const { changes } = db.prepare("UPDATE users SET totp_on = 0, totp_secret = NULL WHERE role = 'admin' AND totp_on = 1").run();
  setSetting(db, 'admin2faOptional', { at: new Date().toISOString() });
  console.log(`[admin] 2FA já não é obrigatório${changes ? `: desativado em ${changes} conta(s) de administrador` : ''} (continua disponível como opção no painel de segurança)`);
}
startLoopDelay();
if (!config.dbPersistent) {
  console.warn(`ATENÇÃO: a base de dados (${config.dbPath}) está no disco do contentor e é apagada em cada deploy. `
    + 'Crie um Volume no Railway (Settings → Volumes) para guardar saldos, apostas e utilizadores.');
}
// A copy of the database a day (backups.js), downloadable from the admin panel.
const backups = createBackups(db, { dbPath: config.dbPath, keep: config.backupKeep, log: (msg) => console.log(`[cópias] ${msg}`) });
const stopBackups = backups.start();
setRequestsPerMinute(config.feed.maxRequestsPerMinute);
const log = (msg) => console.warn(`[feed] ${msg}`);
const liveSocket = config.feed.token && config.feed.liveWs
  ? createLiveSocket(db, { token: config.feed.token, url: config.feed.liveWsUrl, maxSockets: config.feed.liveMaxSockets, liveOddsStale: config.feed.liveOddsStaleSeconds, bookmaker: config.feed.liveOddsBookmaker, log })
  : null;
const feed = createFeed(db, { ...config.feed, log, liveSocket });
seed(db, (msg) => console.log(`[seed] ${msg}`), { sampleEvents: !config.feed.token && !config.winhouse.baseUrl });
const loops = { liveMs: config.livePollSeconds * 1000, oddsMs: config.prematchOddsSeconds * 1000 };
const stopFeed = feed.start(loops);
const tennisToken = config.tennis.enabled ? config.feed.token : '';
const tennisLive = tennisToken && config.feed.liveWs
  ? createLiveSocket(db, {
    token: tennisToken, url: config.tennis.liveWsUrl, sport: 'tennis', source: TENNIS_SOURCE,
    maxSockets: 2, log: (msg) => console.warn(`[ténis] ${msg}`),
  })
  : null;
const tennis = createTennisFeed(db, {
  token: tennisToken, baseUrl: config.tennis.baseUrl, days: config.tennis.days, liveSocket: tennisLive,
  liveOddsMaxAge: config.liveOddsMaxAgeSeconds, prematchOddsSeconds: config.prematchOddsSeconds,
  liveOddsEveryMs: config.feed.restLiveOdds ? 20_000 : Infinity,
  liveListEveryMs: (tennisLive ? 2 : 1) * config.feed.sportsLivePollSeconds * 1000,
  log: (msg) => console.warn(`[ténis] ${msg}`),
});
const stopTennis = tennis.start({ liveMs: loops.liveMs });

const sports = Object.fromEntries(config.sportsAddon.sports.filter((k) => SPORT_SPECS[k]).map((k) => [k, createSportFeed(db, k, {
  token: config.feed.token, days: config.sportsAddon.days, liveOddsMaxAge: config.liveOddsMaxAgeSeconds, prematchOddsSeconds: config.prematchOddsSeconds,
  liveOddsEveryMs: config.feed.restLiveOdds ? 20_000 : Infinity, liveListEveryMs: config.feed.sportsLivePollSeconds * 1000,
  log: (msg) => console.warn(`[${k}] ${msg}`),
})]));
const stopSports = Object.values(sports).map((f) => f.start({ liveMs: loops.liveMs }));

// Second odds source: prices only, for markets the main provider leaves empty.
const propline = createPropLineFeed(db, {
  ...config.propline, sportKeys: config.propline.sportKeys.length ? config.propline.sportKeys : DEFAULT_SPORT_KEYS,
  log: (msg) => console.warn(`[propline] ${msg}`),
});
const stopPropline = propline.start();
if (propline.enabled) console.log(`[propline] ligado: ${propline.status().sports.length} competições, ${config.propline.dailyRequests} pedidos/dia`);

const winhouse = createWinHouseClient({ ...config.winhouse, log: (msg) => console.log(`[winhouse] ${msg}`) });
// WinHouse as the data source: events, scores, odds and results (Bzzoiro stays off without its token).
const winhouseFeed = winhouse.enabled && config.winhouse.feed
  ? createWinHouseFeed(db, { client: winhouse, tzOffsetMinutes: config.winhouse.tzOffsetMinutes, finishConfirmSeconds: config.winhouse.finishConfirmSeconds, blockWomen: config.winhouse.blockWomen, blockYouth: config.winhouse.blockYouth, blockMinor: config.winhouse.blockMinor, blockLeagues: config.winhouse.blockLeagues, footballLeagues: config.winhouse.footballLeagues, basketballLeagues: config.winhouse.basketballLeagues, tennisLeagues: config.winhouse.tennisLeagues, hockeyLeagues: config.winhouse.hockeyLeagues, volleyballLeagues: config.winhouse.volleyballLeagues, handballLeagues: config.winhouse.handballLeagues, futsalLeagues: config.winhouse.futsalLeagues, detailHours: config.winhouse.detailHours, footballDetailHours: config.winhouse.footballDetailHours, detailPerCycle: config.winhouse.detailPerCycle, detailRefreshMinutes: config.winhouse.detailRefreshMinutes, futureDays: () => getSetting(db, 'winhouse.futureDays', config.winhouse.futureDays), futureMinutes: config.winhouse.futureMinutes, liveDetailPerCycle: config.winhouse.liveDetailPerCycle, liveDetailSeconds: config.winhouse.liveDetailSeconds, onOdds: (id) => winhouseTracker?.bus.emit(`e:${id}`, { type: 'odds', data: { at: new Date().toISOString() } }), log: (msg) => console.warn(`[winhouse] ${msg}`) })
  : null;
// WinHouse match tracker (football in play): stats, ball and timeline, read only for watched matches.
const winhouseTracker = winhouse.enabled && config.winhouse.tracker
  ? createWinHouseTracker(db, { client: winhouse, pollMs: config.winhouse.trackerPollMs, ws: config.winhouse.trackerWs, log: (msg) => console.warn(`[winhouse] ${msg}`) })
  : null;
// The admin's source switch (Fonte principal): the source not in use asks nothing of its provider (only the
// results of its still-open bets). Read at most every 20 s.
let modesCache = { at: 0, v: null };
const sourceModes = () => {
  if (!modesCache.v || Date.now() - modesCache.at > 20_000) {
    try { modesCache = { at: Date.now(), v: feedModes(db) }; } catch { modesCache = { at: Date.now(), v: modesCache.v || { winhouse: 'on', betby: 'on' } }; }
  }
  return modesCache.v;
};
const stopWinhouseFeed = winhouseFeed ? winhouseFeed.start({ liveMs: config.winhouse.liveMs, prematchMs: config.winhouse.prematchMs, mode: () => sourceModes().winhouse }) : () => {};
// Real-time odds: every price change of the book, applied to the live games we carry.
const winhouseOdds = winhouseFeed && config.winhouse.oddsPush
  ? createWinHouseOddsPush({ url: sioUrl(config.winhouse.baseUrl, config.winhouse.oddsPushPath), onCoefs: winhouseFeed.applyCoefs, log: (msg) => console.warn(`[winhouse] ${msg}`) })
  : null;
winhouseFeed?.setOddsPush(winhouseOdds);
// Tennis cards: the point (15 / 30 / 40 / AD) read the way the match page reads it.
if (winhouseTracker?.enabled) winhouseFeed?.setTrackerState(winhouseTracker.state);
// The real-time odds socket and the live tracker only while WinHouse is the source in use.
let stopTrackLive = () => {};
let stopWinhouseOdds = () => {};
let whStreams = false;
const applyWinhouseStreams = () => {
  const on = sourceModes().winhouse === 'on';
  if (on === whStreams) return;
  whStreams = on;
  if (on) {
    stopTrackLive = winhouseTracker?.enabled ? winhouseTracker.followLive({ max: config.winhouse.trackLive }) : () => {};
    stopWinhouseOdds = winhouseOdds ? winhouseOdds.start() : () => {};
  } else { stopTrackLive(); stopWinhouseOdds(); stopTrackLive = () => {}; stopWinhouseOdds = () => {}; }
};
applyWinhouseStreams();
setInterval(applyWinhouseStreams, 30_000).unref();
const stopWinhouse = () => { stopWinhouseFeed(); stopWinhouseOdds(); };

// Live video as HLS (/api/live): only when WINHOUSE_HLS=1 (the WinHouse agreement must allow it).
const winhouseLive = winhouse.enabled && config.winhouse.hls
  ? createWinHouseLive({ client: winhouse, hlsPath: config.winhouse.hlsPath, tvBase: config.winhouse.tvUrl, playerId: config.winhouse.streamPlayer, log: (msg) => console.warn(`[winhouse] ${msg}`) })
  : null;

// Trial video source (RapidAPI), beside WinHouse's TV and independent of it.
// With only the key the admin route tool still works (to find a new API's routes); video needs the list route too.
// The stream hosts go through STREAM_PROXY_URL when set (a datacentre/region block); everything else direct.
const streamFetch = createStreamFetch(config.streamProxy);
const rapidStream = config.rapidStream.apiKey ? createRapidStream({ ...config.rapidStream, fetchImpl: streamFetch, log: (msg) => console.warn(`[rapidapi] ${msg}`) }) : null;

// Streamed.pk is a read-only live-video lookup used by the Admin test panel.
const streamedLive = createStreamedLive();

// SportScore: free data (attribution tier), read from the admin's SportScore tab for now.
const sportscore = config.sportscore.enabled ? createSportScore({ ...config.sportscore, log: (msg) => console.warn(`[sportscore] ${msg}`) }) : null;

// TheSports live tracker over MQTT: built only when the address is set (the admin watches it to test).
const thesportsLive = config.thesports.enabled && config.thesports.mqttUrl
  ? createTheSportsLive({ url: config.thesports.mqttUrl, username: config.thesports.mqttUser, password: config.thesports.mqttPass, log: (msg) => console.warn(`[thesports] ${msg}`) })
  : null;

const casino = createCasino(db, { ...config.casino, log: (msg) => console.warn(`[casino] ${msg}`) });

const settlement = createSettlementEngine(db, {
  postponedVoidHours: config.settlement.postponedVoidHours,
  noResultVoidHours: config.settlement.noResultVoidHours,
  specialVoidHours: config.settlement.specialVoidHours,
  inPlayVarSeconds: config.settlement.inPlayVarSeconds,
  log: (msg) => console.log(`[liquidação] ${msg}`),
});
const stopSettlement = settlement.start();

// Initialize Stripe only when it is the explicitly selected payment provider.
// Eupago mode sends card, MB WAY and Multibanco transactions to Eupago.
const stripe = config.paymentsMode === 'stripe' && config.stripe.secretKey
  ? createStripe(db, { ...config.stripe, log: (m) => console.warn(m) })
  : null;
if (stripe) {
  console.log(`Stripe: ${stripe.live ? 'live' : 'teste'}, webhook ${stripe.hasWebhook ? 'configurado' : 'em falta (STRIPE_WEBHOOK_SECRET)'}, cartão ${stripe.hasPublishable ? 'ok' : 'sem STRIPE_PUBLISHABLE_KEY'}`);
  // A missed webhook still credits: pending deposits are checked with Stripe every minute.
  const sweep = () => stripe.sweep().then((r) => { if (r.credited) console.log(`Stripe: ${r.credited} depósito(s) creditado(s) pela verificação`); }).catch((err) => console.warn(`stripe sweep: ${err.message}`));
  setTimeout(sweep, 10_000).unref();
  setInterval(sweep, 60_000).unref();
}

// Revolut Merchant: card, Apple Pay and Google Pay deposits (MB WAY / Multibanco stay with Stripe).
const revolutPay = config.revolutPay.secretKey && config.paymentsMode !== 'disabled'
  ? createRevolutPay(db, { ...config.revolutPay, publicUrl: config.publicUrl, log: (m) => console.warn(m) })
  : null;
if (revolutPay) {
  console.log(`Revolut Merchant: ${revolutPay.environment}, webhook ${revolutPay.hasWebhook ? 'configurado' : 'em falta (REVOLUT_MERCHANT_WEBHOOK_SECRET)'}`);
  const sweep = () => revolutPay.sweep().then((r) => { if (r.credited) console.log(`Revolut: ${r.credited} depósito(s) creditado(s) pela verificação`); }).catch((err) => console.warn(`revolut sweep: ${err.message}`));
  setTimeout(sweep, 15_000).unref();
  setInterval(sweep, 60_000).unref();
}

// Eupago (MB WAY / Multibanco) runs whenever its key is set — alongside Revolut (card / Apple / Google
// Pay), so both can be offered at once, not only when PAYMENTS_MODE is "eupago".
const eupago = config.eupago.apiKey
  ? createEupago(db, { ...config.eupago, log: (m) => console.warn(`[eupago] ${m}`) })
  : null;
console.log(`Eupago (MB WAY / Multibanco): ${eupago ? config.eupago.environment : 'não configurada (defina EUPAGO_API_KEY)'}`);

// Promotions: expired bonuses / free bets removed, and the weekly cashback credited (once per week).
const promoJobs = () => {
  try {
    tx(db, () => expireDue(db));
    const n = tx(db, () => runCashback(db));
    if (n) console.log(`Promoções: cashback creditado a ${n} jogador(es)`);
    // The betting races whose day / week / month has ended: their prizes paid (each place once).
    const r = settleRaces(db);
    if (r) console.log(`Corridas: ${r} prémio(s) pagos`);
  } catch (err) { console.warn(`promoções: ${err.message}`); }
};
setTimeout(promoJobs, 15_000).unref();
setInterval(promoJobs, 5 * 60_000).unref();

// BigBang; with Palace configured, the admin can give the slots to Palace and keep BigBang for live tables.
const bigbang = createBigBang(db, {
  ...config.bigbang, log: (m) => console.warn(`[bigbang] ${m}`),
  palace: casino.enabled ? async () => (await casino.games()).games : null,
  split: () => casino.enabled && getSetting(db, 'casino.split', false) === true,
});
if (bigbang.enabled) console.log(`Casino BigBang: chave ${bigbang.sandbox ? 'sandbox (ek_test_)' : 'real'}`);
// The house's free-spins games (Fortune Tiger, Big Bass Splash…) go into the free-spins list once the
// catalogue has loaded: tried after start and every 10 minutes until done.
if (bigbang.enabled) {
  const seedFs = async () => {
    try {
      const r = seedFsGames(db, (await bigbang.games()).games);
      if (r) { console.log(`[free spins] jogos da casa: ${r.added.join(', ') || 'nenhum'}${r.missing.length ? ` · não encontrados: ${r.missing.join(', ')}` : ''}`); clearInterval(fsSeedTimer); }
      else if (getSetting(db, 'promo.fsDefaults', null)) clearInterval(fsSeedTimer);
    } catch (err) { console.warn(`[free spins] jogos da casa: ${err.message}`); }
  };
  const fsSeedTimer = setInterval(seedFs, 10 * 60_000);
  fsSeedTimer.unref();
  setTimeout(seedFs, 30_000).unref();
}

// Telegram channel: the admin's posts, and the big games posted and followed automatically.
const telegram = createTelegram(db, { ...config.telegram, publicUrl: config.publicUrl, log: (m) => console.warn(`[telegram] ${m}`) });
const stopTelegram = telegram.start();
if (telegram.enabled) console.log(`Telegram: canal ${config.telegram.channel}, publicação automática ${telegram.status().auto && config.telegram.production ? 'ligada' : 'desligada'}`);

// Revolut Business: withdrawals paid to the player's IBAN (off until its variables are set).
const revolut = config.revolut.clientId ? createRevolut({ ...config.revolut, log: (m) => console.warn(m) }) : null;
if (revolut) {
  const d = revolut.diagnostics();
  const missing = [['REVOLUT_JWT_ISSUER', d.issuer], ['REVOLUT_PRIVATE_KEY', d.privateKey], ['REVOLUT_REFRESH_TOKEN', d.refreshToken], ['REVOLUT_PAYOUT_ACCOUNT_ID', d.accountId]].filter(([, ok]) => !ok).map(([k]) => k);
  console.log(`Revolut: ${revolut.configured ? `ligada (${revolut.environment}, issuer ${d.issuer}), pagamento automático €${revolut.autoMinCents / 100}–€${revolut.autoMaxCents / 100}` : `incompleta (em falta ou inválida: ${missing.join(', ')})`}`);
}
const teamLogos = createTeamLogos(db, { ...config.teamLogos, namedPacks: NAMED_PACKS, persistent: config.dbPersistent, log: (m) => console.warn(`[emblemas] ${m}`) });
const stopTeamLogos = teamLogos.start();
if (config.teamLogos.apiFootballKey && config.teamLogos.enabled) console.log(`[emblemas] API-Football ativo (até ${config.teamLogos.apiFootballDaily} pesquisas por dia e desporto)`);
const brevo = createBrevo({ ...config.brevo, log: (m) => console.warn(`[brevo] ${m}`) });
if (brevo.configured) console.log(`Brevo: emails de ${config.brevo.senderEmail}${brevo.smsConfigured ? ', SMS ligado' : ''}`);
const goalApi = createGoalApi(db, { ...config.goalApi, log: (m) => console.warn(`[goal-api] ${m}`) });
if (goalApi.enabled) {
  console.log(`[goal-api] estatísticas e emblemas de futebol ativos (até ${config.goalApi.daily} pedidos por dia)`);
  // Match live and upcoming football games to their GOAL API fixture so their team badges are ready on the cards.
  const runBadges = () => goalApi.syncBadges().catch((err) => console.warn(`[goal-api] emblemas: ${err.message}`));
  setTimeout(runBadges, 20_000).unref();
  setInterval(runBadges, 5 * 60_000).unref();
}
// Sanctions lists (EU, UN; UK optional): downloaded once a day, every player compared with them.
const sanctions = createSanctions(db, { urls: config.sanctions, log: (msg) => console.log(`[sanções] ${msg}`) });
const stopSanctions = sanctions.start();
// Notifications on the phone: a won bet announced within ~20 s of being settled.
const push = createPush(db, { ...config.push, log: (m) => console.warn(`[push] ${m}`) });
const stopPush = push.start();
// O minicampo (tracker) da BETBY foi removido: o ténis volta ao court da SportScore, e os outros desportos
// usam o gráfico de momento. Já não passamos `betby` ao createApp (desliga todo o minicampo). Os MERCADOS de
// jogador da BETBY continuam, pelo coletor abaixo (independente do minicampo).
// Server-side BETBY market collector (player markets WinHouse does not have): opt-in, polls on a timer.
const betbyCollector = createBetby(config.betby, { log: (m) => console.warn(`[betby] ${m}`) });
// BETBY as a source of the board (its games and main markets as ours); shown when 'feed.primary' is 'betby'.
const betbyFeed = createBetbyFeed(db, { betby: betbyCollector, log: (m) => console.log(`[betby-feed] ${m}`) });
// WinHouse ↔ BETBY pairs (read only for WinHouse games: the shootout state and score WinHouse does not send).
const betbyLink = createBetbyLink(db, { betby: betbyCollector, goalApi, log: (m) => console.log(`[betby-link] ${m}`) });
if (betbyCollector.on) {
  console.log(`[betby] coletor de mercados ligado · marca ${config.betby.brandId} · a cada ${config.betby.pollMs} ms`);
  // After each read of the feeds, the BETBY games are written to the board (betbyfeed.js).
  // Each round: the feeds, our games from them, then the full markets of a few games (written at once).
  // BETBY is asked nothing while WinHouse is the source in use (only while its open bets need their results).
  const runPoll = () => (sourceModes().betby === 'off' ? Promise.resolve() : betbyCollector.poll().then(() => { try { betbyLink.run(); } catch (err) { console.warn(`[betby-link] ${err.message}`); } })
    .then(() => betbyLink.bridge().catch((err) => console.warn(`[betby-link] GOAL API: ${err.message}`))).then(() => betbyFeed.sync())
    // The full lists per game at most every 15 s (that endpoint is the one BETBY limits most).
    .then(() => (Date.now() - lastEnrich >= 15_000 ? (lastEnrich = Date.now(), betbyFeed.enrich()) : 0)).then((n) => { if (n) betbyFeed.sync(); })
    .catch((err) => console.warn(`[betby] ${err.message}`)));
  let lastEnrich = 0;
  // The live feed every BETBY_POLL_MS (5 s by default), one round after the other; when BETBY refuses
  // (HTTP 503 / rate limit) the rounds slow to 15 s for 10 minutes.
  let slowUntil = 0;
  const loop = () => runPoll().finally(() => {
    const err = String(betbyCollector.status?.().lastError || '');
    if (/\b503\b|rl-|access blocked/i.test(err)) slowUntil = Date.now() + 10 * 60_000;
    setTimeout(loop, Date.now() < slowUntil ? Math.max(15_000, config.betby.pollMs) : config.betby.pollMs).unref();
  });
  setTimeout(loop, 15_000).unref();
}
// BETBY player bets we settle ourselves from GOAL API when the game ends (opt-in with the collector).
const betbyBets = createBetbyBets(db, { goalApi, betby: betbyCollector, limits: config.limits, log: (m) => console.log(`[betby-bets] ${m}`) });
if (betbyCollector.on && goalApi.enabled) {
  const runSettle = () => Promise.all([
    settleBetbyLegs(db, { goalApi, grade: gradePlayerMarket }).catch((err) => console.warn(`[betby-bets] legs: ${err.message}`)),
    betbyBets.settleOpen().catch((err) => console.warn(`[betby-bets] ${err.message}`)), // legacy single bets
  ]);
  // Every minute: player legs already won in play are paid (after a 90 s VAR check), the rest at full time.
  setInterval(runSettle, 60_000).unref();
}
const app = createApp(db, { feed, tennis, tennisLive, sports, casino, liveSocket, settlement, propline, winhouse, winhouseFeed, winhouseTracker, winhouseLive, rapidStream, streamFetch, streamedLive, sportscore, thesportsLive, stripe, eupago, revolutPay, bigbang, telegram, revolut, brevo, teamLogos, goalApi, backups, sanctions, push, betbyCollector, betbyBets, betbyFeed, betbyLink, boardCacheMs: 2000, blockReservedEmails: true, adminAlerts: true });
// Instagram content centre: the analyses at the configured Lisbon times (nothing runs while it is switched off).
app.locals.igContent?.start();
app.locals.feedWatch?.start();
app.locals.startStuckFix?.();
// Free spins played on the Palace casino that ran out of time: their money there is taken back first.
setInterval(() => app.locals.expirePalaceSpins().catch((err) => console.warn(`free spins palace: ${err.message}`)), 5 * 60_000).unref();
// A Palace game closed without leaving it (tab closed): its balance comes back to the wallet.
setInterval(() => app.locals.returnIdleCasino().catch((err) => console.warn(`casino: ${err.message}`)), 60_000).unref();
// A Palace round that crashed mid-spin settles on the provider a little later: bring that stake back too.
setInterval(() => app.locals.recoverStrandedCasino().catch((err) => console.warn(`casino: ${err.message}`)), 60_000).unref();
// "Jogadores em destaque": the surest anytime scorers across the next games, refreshed in the background.
if (betbyCollector?.on) {
  app.locals.computeFeaturedScorers().catch((err) => console.warn(`[destaque-marcadores] ${err.message}`));
  setInterval(() => app.locals.computeFeaturedScorers().catch((err) => console.warn(`[destaque-marcadores] ${err.message}`)), 5 * 60_000).unref();
}
// Fill the scorer cards' photos from live / soon games' lineups (where the lineup is already published).
if (goalApi.enabled) {
  app.locals.harvestPlayerPhotos().catch((err) => console.warn(`[destaque-fotos] ${err.message}`));
  setInterval(() => app.locals.harvestPlayerPhotos().catch((err) => console.warn(`[destaque-fotos] ${err.message}`)), 3 * 60_000).unref();
}
// BigBang (seamless wallet): a round the game took a bet on but crashed before closing — put the stake back.
if (bigbang.enabled) setInterval(() => { try { bigbang.refundStuckRounds(); } catch (err) { console.warn(`[bigbang] rondas falhadas: ${err.message}`); } }, 5 * 60_000).unref();
const server = app.listen(config.port, () => {
  console.log(`ClassicBet a correr em http://localhost:${config.port} (${config.env}, pagamentos: ${config.paymentsMode})`);
});

const shutdown = () => {
  stopFeed();
  stopBackups();
  stopSanctions();
  stopPush();
  stopTrackLive();
  stopTennis();
  stopSports.forEach((stop) => stop());
  tennisLive?.stop();
  stopSettlement();
  stopPropline();
  stopWinhouse();
  stopTelegram();
  stopTeamLogos();
  liveSocket?.stop();
  server.close(() => {
    db.close();
    process.exit(0);
  });
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
