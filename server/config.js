// Central configuration. Every value can be overridden with an environment variable
// (see .env.example). Money is always handled in integer cents.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Load a .env file (project folder, then the current directory) when there is one. Variables
// already set in the environment win over the file.
const presetPassword = process.env.ADMIN_PASSWORD;
for (const file of [path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env'), path.resolve('.env')]) {
  if (fs.existsSync(file) && typeof process.loadEnvFile === 'function') {
    try { process.loadEnvFile(file); } catch (err) { console.warn(`[config] não foi possível ler ${file}: ${err.message}`); }
    // In a .env file everything after "#" is a comment, so a password such as "Senha#2024" would
    // be cut to "Senha". The admin password is read whole from its line instead.
    if (presetPassword === undefined) {
      const line = fs.readFileSync(file, 'utf8').split(/\r?\n/).find((l) => /^\s*(export\s+)?ADMIN_PASSWORD\s*=/.test(l));
      const raw = line?.replace(/^\s*(export\s+)?ADMIN_PASSWORD\s*=\s*/, '').trim();
      if (raw && !/^["'`]/.test(raw)) process.env.ADMIN_PASSWORD = raw;
    }
    break;
  }
}

const env = process.env;
// Hosting dashboards (Railway, Render…) keep quotes typed in a variable's value: ADMIN_PASSWORD="x"
// would otherwise need the quotes typed at login too.
const unquote = (v) => String(v || '').trim().replace(/^(["'`])(.*)\1$/s, '$2').trim();

const int = (v, fallback) => {
  const n = Number.parseInt(v ?? '', 10);
  return Number.isFinite(n) ? n : fallback;
};

export const config = {
  env: env.NODE_ENV || 'development',
  isProduction: env.NODE_ENV === 'production',
  port: int(env.PORT, 8080),
  // The database must live on persistent storage, or every deploy starts from an empty one (balances,
  // bets, users gone). On Railway, attach a Volume: its mount path is used automatically.
  // Daily copies of the database next to it (backups.js): how many are kept.
  backupKeep: Math.max(1, int(env.BACKUP_KEEP, 3)),
  dbPath: env.DB_PATH || (env.RAILWAY_VOLUME_MOUNT_PATH ? path.join(env.RAILWAY_VOLUME_MOUNT_PATH, 'classicbet.db') : 'data/classicbet.db'),
  // Whether that storage survives a deploy: a Railway volume, or a DB_PATH chosen by the operator.
  dbPersistent: !!env.DB_PATH || !!env.RAILWAY_VOLUME_MOUNT_PATH || !env.RAILWAY_ENVIRONMENT,

  // Initial administrator. In production both must be set explicitly.
  adminEmail: unquote(env.ADMIN_EMAIL).toLowerCase(),
  // Surrounding spaces and line breaks (common when pasting into a hosting panel) are dropped.
  adminPassword: unquote(env.ADMIN_PASSWORD),
  // ADMIN_2FA_RESET=1: the administrators' two-step sign-in is turned off at start-up (a lost phone).
  admin2faReset: env.ADMIN_2FA_RESET === '1',

  // "demo": deposits are credited instantly (no real money moves).
  // "disabled": deposits are refused until a real payment provider is integrated.
  // "stripe": payments through Stripe. "eupago": card, MB WAY and Multibanco via Eupago.
  paymentsMode: (env.PAYMENTS_MODE || ((env.STRIPE_SECRET_KEY || '').trim() ? 'stripe' : 'demo')).trim().toLowerCase(),
  eupago: {
    apiKey: unquote(env.EUPAGO_API_KEY || env.EUPAGO_KEY || env.EUPAGO_APIKEY || env.EUPAGO_CHAVE),
    // Use "production" only after the channel is approved and tested in Eupago's live environment.
    environment: (env.EUPAGO_ENVIRONMENT || 'sandbox').trim().toLowerCase(),
  },
  stripe: {
    secretKey: unquote(env.STRIPE_SECRET_KEY),
    webhookSecret: unquote(env.STRIPE_WEBHOOK_SECRET),
    // The card form (Stripe Payment Element) runs in the browser with the publishable key.
    publishableKey: unquote(env.STRIPE_PUBLISHABLE_KEY || env.VITE_STRIPE_PUBLISHABLE_KEY),
    apiVersion: (env.STRIPE_API_VERSION || '2026-06-24.dahlia').trim(),
    currency: (env.STRIPE_CURRENCY || 'eur').trim().toLowerCase(),
  },

  // Revolut Business: withdrawals paid to the player's IBAN (the same variables as Bet62Novo).
  // Off until REVOLUT_CLIENT_ID, REVOLUT_JWT_ISSUER, REVOLUT_PRIVATE_KEY, REVOLUT_REFRESH_TOKEN and
  // REVOLUT_PAYOUT_ACCOUNT_ID are all set. From AUTO_MIN to AUTO_MAX (€) a withdrawal is paid at once.
  // Revolut Merchant (card, Apple Pay, Google Pay deposits on Revolut's checkout page). Off without
  // the secret key; "production" only once the merchant account is approved and tested in sandbox.
  // Deposit methods shown as "Indisponível" (temporarily off), comma separated: "mbway,multibanco".
  // Default: MB WAY / Multibanco are off only when Revolut Merchant is on AND Eupago is not configured
  // (so there is no provider for them). With an Eupago key set, they stay on. PAY_METHODS_OFF overrides.
  payMethodsOff: (env.PAY_METHODS_OFF ?? ((unquote(env.REVOLUT_MERCHANT_SECRET_KEY) && !unquote(env.EUPAGO_API_KEY || env.EUPAGO_KEY || env.EUPAGO_APIKEY || env.EUPAGO_CHAVE) && !unquote(env.STRIPE_SECRET_KEY)) ? 'mbway,multibanco' : '')).split(',').map((m) => m.trim().toLowerCase()).filter(Boolean),
  revolutPay: {
    secretKey: unquote(env.REVOLUT_MERCHANT_SECRET_KEY),
    // The public key ("pk_…"): the card form, Apple Pay and Google Pay inside our page need it.
    publicKey: unquote(env.REVOLUT_MERCHANT_PUBLIC_KEY),
    // Revolut's Apple Pay domain file (served at /.well-known/apple-developer-merchantid-domain-association).
    applePayFile: String(env.REVOLUT_APPLE_PAY_FILE || '').trim(),
    applePayFileUrl: unquote(env.REVOLUT_APPLE_PAY_FILE_URL) || 'https://assets.revolut.com/api-docs/merchant-api/files/apple-developer-merchantid-domain-association',
    webhookSecret: unquote(env.REVOLUT_MERCHANT_WEBHOOK_SECRET),
    environment: (env.REVOLUT_MERCHANT_ENVIRONMENT || 'sandbox').trim().toLowerCase(),
    apiVersion: (env.REVOLUT_MERCHANT_API_VERSION || '2024-09-01').trim(),
  },
  revolut: {
    environment: (env.REVOLUT_ENVIRONMENT || 'sandbox').trim().toLowerCase(),
    clientId: unquote(env.REVOLUT_CLIENT_ID),
    issuer: unquote(env.REVOLUT_JWT_ISSUER),
    privateKey: unquote(env.REVOLUT_PRIVATE_KEY),
    refreshToken: unquote(env.REVOLUT_REFRESH_TOKEN),
    accountId: unquote(env.REVOLUT_PAYOUT_ACCOUNT_ID),
    webhookSecret: unquote(env.REVOLUT_WEBHOOK_SIGNING_SECRET),
    autoMinCents: Math.round((Number(env.REVOLUT_AUTO_PAYOUT_MIN) || 20) * 100),
    autoMaxCents: Math.round((Number(env.REVOLUT_AUTO_PAYOUT_MAX) || 200) * 100),
  },

  // Football data feed (sports.bzzoiro.com). Disabled while no token is set.
  feed: {
    token: (env.BZZOIRO_API_TOKEN || '').trim(),
    baseUrl: (env.BZZOIRO_BASE_URL || 'https://sports.bzzoiro.com/api/v2').replace(/\/+$/, ''),
    days: int(env.BZZOIRO_DAYS, 3), // how many days of fixtures to import
    maxOddsCalls: int(env.BZZOIRO_MAX_ODDS_CALLS, 60), // odds requests per fixtures sync
    maxResultCalls: int(env.BZZOIRO_MAX_RESULT_CALLS, 40), // detail requests per results sync
    // Requests per minute the whole account may send (every sport together); 429s mean it is too high.
    maxRequestsPerMinute: int(env.BZZOIRO_MAX_RPM, 60),
    // In-play odds over REST for tennis and the Sports Addon (the provider rarely has any; PropLine
    // covers them). Off by default to save requests; BZZOIRO_REST_LIVE_ODDS=1 turns it on.
    restLiveOdds: env.BZZOIRO_REST_LIVE_ODDS === '1',
    // How often the live lists of tennis / the Sports Addon are asked (the scores of followed
    // tennis matches also come by WebSocket).
    sportsLivePollSeconds: Math.max(5, int(env.SPORTS_LIVE_POLL_SECONDS, 15)),
    // Live WebSocket (paid addon): in-play scores and odds. Set BZZOIRO_LIVE_WS=0 to turn off.
    liveWs: env.BZZOIRO_LIVE_WS !== '0',
    liveWsUrl: env.BZZOIRO_LIVE_WS_URL || 'wss://sports.bzzoiro.com/live/football/',
    liveMaxSockets: int(env.BZZOIRO_LIVE_MAX_SOCKETS, 5), // 10 matches per socket
    // In-play prices of one bookmaker (odds_book frames) on top of the consensus; empty = consensus only.
    liveOddsBookmaker: (env.BZZOIRO_LIVE_BOOKMAKER ?? 'bet365').trim().toLowerCase() || null,
    // An in-play price that has not changed for this long is treated as stale and the market closes.
    liveOddsStaleSeconds: int(env.LIVE_ODDS_STALE_SECONDS, 600),
  },

  // Casino through BigBang (seamless wallet). Live key or sandbox key (ek_test_…); when set it
  // replaces the older aggregator below.
  bigbang: {
    apiKey: (env.BIGBANG_API_KEY || '').trim(),
    baseUrl: (env.BIGBANG_API_URL || 'https://api.bigbangcasino.bet/api/v1').trim(),
  },

  // Casino games (aggregator Agent API v4, Transfer mode). Disabled until both are set.
  casino: {
    baseUrl: (env.CASINO_API_URL || '').trim(),
    token: (env.CASINO_API_TOKEN || '').trim(),
    lang: int(env.CASINO_LANG, 6), // 6 = Português
    minTransferCents: int(env.CASINO_MIN_TRANSFER_CENTS, 100),
    // Free spins on Palace: the name of the game-url field that fixes the bet per spin (the value
    // sent is the spin's €0.10 / €0.20), as Palace's documentation calls it. Empty: not sent.
    fsBetParam: /^[A-Za-z_][A-Za-z0-9_]{0,39}$/.test((env.CASINO_FS_BET_PARAM || '').trim()) ? env.CASINO_FS_BET_PARAM.trim() : '',
  },

  // Settlement engine: postponed matches without a new date are voided after this many hours.
  // Tennis (ATP/WTA) with the same token; needs the Sports Addon. TENNIS=0 turns it off.
  tennis: {
    enabled: env.TENNIS !== '0',
    baseUrl: (env.BZZOIRO_TENNIS_URL || 'https://sports.bzzoiro.com/tennis/api/v2').replace(/\/+$/, ''),
    days: int(env.TENNIS_DAYS, 3),
    liveWsUrl: env.BZZOIRO_MULTI_WS_URL || 'wss://sports.bzzoiro.com/ws/live/',
  },
  // Sports Addon: basketball, ice hockey and darts (same token). SPORTS_ADDON lists the ones
  // to import; empty string turns them all off. Video games ("esports") are never imported.
  sportsAddon: {
    sports: (env.SPORTS_ADDON ?? 'basquetebol,hoquei,dardos').split(',').map((s) => s.trim()).filter((s) => s && s !== 'esports'),
    days: int(env.SPORTS_DAYS, 3),
  },
  // PropLine (api.prop-line.com): second odds source, only for markets the main provider does not
  // price. Off until PROPLINE_API_KEY is set (in the server's environment, never in the code).
  propline: {
    apiKey: unquote(env.PROPLINE_API_KEY),
    baseUrl: (env.PROPLINE_BASE_URL || 'https://api.prop-line.com/v1').replace(/\/+$/, ''),
    sportKeys: (env.PROPLINE_SPORTS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
    dailyRequests: int(env.PROPLINE_DAILY_REQUESTS, 900), // free plan: 1,000/day
    prematchSeconds: int(env.PROPLINE_PREMATCH_SECONDS, 0), // 0 = from the daily budget
    liveSeconds: int(env.PROPLINE_LIVE_SECONDS, 60), // 0 = no in-play prices from PropLine
    liveMaxAge: int(env.PROPLINE_LIVE_MAX_AGE, 90),
    maxLiveEvents: int(env.PROPLINE_MAX_LIVE_EVENTS, 20),
  },
  // WinHouse (evaluation): base URL and routes only from the environment. Off until
  // WINHOUSE_BASE_URL is set. Admin → Feed → "Testar WinHouse" calls every route from the server.
  winhouse: {
    baseUrl: unquote(env.WINHOUSE_BASE_URL),
    lang: unquote(env.WINHOUSE_LANG) || 'pt',
    // The operator's embed key (ifr_…): which games have live video (/ajax/streams).
    tenant: unquote(env.WINHOUSE_TENANT),
    // Server-to-server credential WinHouse gives for the live video, if any (never sent to browsers).
    apiKey: unquote(env.WINHOUSE_API_KEY),
    // Seamless wallet: the wallet API key (Bearer on /tenant/session; never leaves the server) and the
    // player whose book session asks for the live video (an account of the wallet's site, with a deposit).
    walletKey: unquote(env.WINHOUSE_WALLET_KEY || env.WINHOUSE_WALLET_API_KEY),
    streamPlayer: unquote(env.WINHOUSE_STREAM_PLAYER),
    // Live video as HLS for our own player (/api/live). Off until the WinHouse agreement allows it.
    hls: env.WINHOUSE_HLS === '1',
    hlsPath: unquote(env.WINHOUSE_HLS_PATH) || '/tv/p/{stream_id}.m3u8?t={token}',
    tvUrl: unquote(env.WINHOUSE_TV_URL).replace(/\/+$/, ''),
    routes: {
      live: unquote(env.WINHOUSE_LIVE), prematchMain: unquote(env.WINHOUSE_PREMATCH_MAIN), prematchTop: unquote(env.WINHOUSE_PREMATCH_TOP),
      prematch24h: unquote(env.WINHOUSE_PREMATCH_24H), prematchEvent: unquote(env.WINHOUSE_PREMATCH_EVENT),
      // The live book is livegame/{id} (the sportsbook's own api.js). An older setting pointing
      // this at prematchgame (which answers [] once a game starts) is ignored.
      liveEvent: /prematchgame/i.test(unquote(env.WINHOUSE_LIVE_EVENT) || '') ? '' : unquote(env.WINHOUSE_LIVE_EVENT),
      widget: unquote(env.WINHOUSE_WIDGET), widgetData: unquote(env.WINHOUSE_WIDGET_DATA), wsWidget: unquote(env.WINHOUSE_WS_WIDGET), tracker: unquote(env.WINHOUSE_TRACKER_ROUTE),
      streams: unquote(env.WINHOUSE_STREAMS), livestream: unquote(env.WINHOUSE_LIVESTREAM), prematchBySport: unquote(env.WINHOUSE_PREMATCH_BY_SPORT),
    },
    // Collector: on unless WINHOUSE_FEED=0. Intervals, WinHouse's clock zone (minutes from UTC;
    // unset = estimated from the live list) and how long a match must stay out of the live list
    // before it is settled from its last score.
    feed: env.WINHOUSE_FEED !== '0',
    // Match tracker for live football (stats, ball, timeline): on unless WINHOUSE_TRACKER=0.
    tracker: env.WINHOUSE_TRACKER !== '0',
    trackerPollMs: Math.max(1_000, int(env.WINHOUSE_TRACKER_POLL_MS, 2_000)),
    // Ball position and situation over the tracker's WebSocket (ws-widget); 0 = widget-data only.
    trackerWs: env.WINHOUSE_TRACKER_WS !== '0',
    // Live football matches the server follows on its own (the live statistics' history from kick-off).
    trackLive: Math.max(0, int(env.WINHOUSE_TRACK_LIVE, 15)),
    // Real-time odds of the games in play over the sportsbook's socket.io (`new-coefs`); 0 = page reads only.
    oddsPush: env.WINHOUSE_ODDS_PUSH !== '0',
    oddsPushPath: unquote(env.WINHOUSE_ODDS_PUSH_PATH) || '/sio',
    liveMs: Math.max(5_000, int(env.WINHOUSE_LIVE_INTERVAL_MS, 15_000)),
    prematchMs: Math.max(20_000, int(env.WINHOUSE_PREMATCH_INTERVAL_MS, 60_000)),
    // Future games: every sport's full fixture list (prematchgamesbysport), games up to this many
    // days ahead, read every WINHOUSE_FUTURE_MINUTES. Changed in the admin; 0 = only the short lists.
    futureDays: Math.min(180, Math.max(0, int(env.WINHOUSE_FUTURE_DAYS, 180))),
    futureMinutes: Math.max(5, int(env.WINHOUSE_FUTURE_MINUTES, 10)),
    tzOffsetMinutes: env.WINHOUSE_TZ_OFFSET_MINUTES !== undefined && env.WINHOUSE_TZ_OFFSET_MINUTES !== '' ? Number(env.WINHOUSE_TZ_OFFSET_MINUTES) : null,
    finishConfirmSeconds: int(env.WINHOUSE_FINISH_CONFIRM_SECONDS, 180),
    // Women's and youth (U19, Sub-20, Junior…) games are left out unless set to 0.
    blockWomen: env.WINHOUSE_BLOCK_WOMEN !== '0',
    blockYouth: env.WINHOUSE_BLOCK_YOUTH !== '0',
    // Virtual football (FIFA 4x4/5x5, subsoccer, cyber…), small table tennis circuits (ATT, Setka
    // Cup…) and UTR tennis are left out unless set to 0; WINHOUSE_BLOCK_LEAGUES adds more terms.
    blockMinor: env.WINHOUSE_BLOCK_MINOR !== '0',
    blockLeagues: env.WINHOUSE_BLOCK_LEAGUES || '',
    // Football competitions shown (names separated by ; or new lines); empty = the built-in list, * = all.
    footballLeagues: env.WINHOUSE_FOOTBALL_LEAGUES || '',
    // The same for basketball, tennis, ice hockey, volleyball, handball and futsal (the sidebar's leagues); * = all.
    basketballLeagues: env.WINHOUSE_BASKETBALL_LEAGUES || '',
    tennisLeagues: env.WINHOUSE_TENNIS_LEAGUES || '',
    hockeyLeagues: env.WINHOUSE_HOCKEY_LEAGUES || '',
    volleyballLeagues: env.WINHOUSE_VOLLEYBALL_LEAGUES || '',
    handballLeagues: env.WINHOUSE_HANDBALL_LEAGUES || '',
    futsalLeagues: env.WINHOUSE_FUTSAL_LEAGUES || '',
    // Every market of a game is read from its own page: games starting in the next
    // WINHOUSE_DETAIL_HOURS, up to WINHOUSE_DETAIL_PER_CYCLE pages a minute, each again after
    // WINHOUSE_DETAIL_REFRESH_MINUTES. WINHOUSE_DETAIL_PER_CYCLE=0 turns it off.
    detailHours: Math.max(1, int(env.WINHOUSE_DETAIL_HOURS, 12)),
    // Football pages up to WINHOUSE_FOOTBALL_DETAIL_HOURS ahead (the bet builder cards need their markets).
    footballDetailHours: Math.max(1, int(env.WINHOUSE_FOOTBALL_DETAIL_HOURS, 48)),
    detailPerCycle: Math.max(0, int(env.WINHOUSE_DETAIL_PER_CYCLE, 20)),
    detailRefreshMinutes: Math.max(5, int(env.WINHOUSE_DETAIL_REFRESH_MINUTES, 30)),
    // In play the same from each live game's page: up to WINHOUSE_LIVE_DETAIL_PER_CYCLE pages every
    // 10 s, each game every WINHOUSE_LIVE_DETAIL_SECONDS. WINHOUSE_LIVE_DETAIL_PER_CYCLE=0 turns it off.
    liveDetailPerCycle: Math.max(0, int(env.WINHOUSE_LIVE_DETAIL_PER_CYCLE, 10)),
    liveDetailSeconds: Math.max(15, int(env.WINHOUSE_LIVE_DETAIL_SECONDS, 30)),
  },
  settlement: {
    postponedVoidHours: int(env.POSTPONED_VOID_HOURS, 48),
    // A bet leg still open this long after its game's start (no result came, or nobody decided an
    // operator market) is voided: the stake goes back instead of the ticket staying open forever.
    noResultVoidHours: Math.max(12, int(env.NO_RESULT_VOID_HOURS, 72)),
    // Provider markets ('x') that cannot be read automatically: voided this long after the match ended.
    specialVoidHours: Math.max(1, int(env.SPECIAL_VOID_HOURS, 2)),
    // In-play early settlement: a goal-total leg already decided for good is settled while the match is
    // live, but only after the score has stood this long (VAR guard), so a disallowed goal is not paid.
    inPlayVarSeconds: Math.max(0, int(env.INPLAY_VAR_SECONDS, 60)),
  },

  // In-play bets on feed matches are refused when the last live price is older than this.
  liveOddsMaxAgeSeconds: int(env.LIVE_ODDS_MAX_AGE_SECONDS, 180),
  // How often the server asks the data provider for scores and in-play odds (seconds), and how
  // often each upcoming game's pre-match odds are re-read (half of it in the last hour).
  livePollSeconds: Math.max(2, int(env.LIVE_POLL_SECONDS, 5)),
  prematchOddsSeconds: Math.max(20, int(env.PREMATCH_ODDS_SECONDS, 60)),

  sessionDays: int(env.SESSION_DAYS, 30),
  minAge: 18,

  // Bet builder (several picks on one match): the legs' odds multiplied by this, for their correlation.
  builderFactor: Math.min(1, Math.max(0.5, Number(env.BUILDER_FACTOR) || 0.9)),
  // A builder with a player leg ("Marca a qualquer momento"): the scorer goes with his team winning and
  // with goals, so the legs are not independent; such a builder takes this margin on top.
  playerBuilderFactor: Math.min(1, Math.max(0.5, Number(env.PLAYER_BUILDER_FACTOR) || 0.85)),
  // Cash out: the bet's fair value now (its stake × odds taken / current odds of the legs still open)
  // times this factor (the house margin). CASHOUT=0 turns cash out off.
  // Defaults; the admin changes them in Admin → Apostas (saved in the settings table).
  cashout: { enabled: env.CASHOUT !== '0', factor: Math.min(1, Math.max(0.5, Number(env.CASHOUT_FACTOR) || 0.95)) },
  // Trial second source of live football video: a RapidAPI streaming API (key only in Railway
  // Variables). Read when a player opens a live match, cached RAPIDAPI_STREAM_CACHE_SECONDS.
  // SportScore (sportscore.com): data for football, basketball, cricket and tennis, read with our key
  // (SPORTSCORE_API_KEY, only in the Variables). How the key goes: in a header (SPORTSCORE_KEY_HEADER,
  // default X-API-Key; "Authorization" sends "Bearer <key>") or, with SPORTSCORE_KEY_PARAM, in the
  // query (e.g. api_key). SPORTSCORE=0 turns it off.
  sportscore: {
    enabled: env.SPORTSCORE !== '0',
    // The routes' base (matches/, match/, team/, standings/, topscorers/, player/, bracket/, tracker/).
    baseUrl: unquote(env.SPORTSCORE_BASE_URL) || 'https://sportscore.com/api/widget',
    apiKey: unquote(env.SPORTSCORE_API_KEY),
    keyHeader: unquote(env.SPORTSCORE_KEY_HEADER) || 'X-API-Key',
    keyParam: unquote(env.SPORTSCORE_KEY_PARAM),
    src: unquote(env.SPORTSCORE_SRC) || 'bet62',
    cacheSeconds: Math.max(10, int(env.SPORTSCORE_CACHE_SECONDS, 30)),
  },
  // TheSports live tracker feed (MQTT): the real-time source behind the 3D widgets. The address and, if
  // the broker needs them, the username/password live only in the Railway Variables. THESPORTS=0 off.
  thesports: {
    enabled: env.THESPORTS !== '0',
    mqttUrl: unquote(env.THESPORTS_MQTT_URL),
    mqttUser: unquote(env.THESPORTS_MQTT_USER),
    mqttPass: unquote(env.THESPORTS_MQTT_PASS),
  },
  rapidStream: {
    apiKey: unquote(env.RAPIDAPI_KEY),
    host: unquote(env.RAPIDAPI_STREAM_HOST) || 'football-live-stream-api.p.rapidapi.com',
    cacheSeconds: Math.max(30, int(env.RAPIDAPI_STREAM_CACHE_SECONDS, 120)),
    maxPages: Math.min(20, Math.max(1, int(env.RAPIDAPI_STREAM_MAX_PAGES, 5))),
    // The API's routes: the live list ({page} = page number, if it has pages) and, for an API whose
    // list carries no links, the route of one game ({id}).
    listPath: unquote(env.RAPIDAPI_STREAM_LIST_PATH),
    streamPath: unquote(env.RAPIDAPI_STREAM_PATH),
  },
  // Outbound HTTP(S) proxy for the stream hosts (the video proxy, the stream relay and the RapidAPI
  // stream routes): the video CDN hosts change often and refuse our server's datacentre/region
  // address. Empty URL = no proxy (every fetch goes direct). With no STREAM_PROXY_HOSTS, every host
  // goes through the proxy except the streaming API's own host (which stays direct and is not spent
  // on the proxy); setting STREAM_PROXY_HOSTS restricts the proxy to those host suffixes.
  streamProxy: {
    url: unquote(env.STREAM_PROXY_URL),
    hosts: (unquote(env.STREAM_PROXY_HOSTS) || '').split(',').map((h) => h.trim()).filter(Boolean),
    direct: [unquote(env.RAPIDAPI_STREAM_HOST) || 'football-live-stream-api.p.rapidapi.com'],
  },
  // BETBY tracker (minicampo) — ONLY the live mini-field, read in the visitor's browser from the BETBY
  // public per-brand feeds; it never touches our odds, markets, bets or settlement (those stay 100%
  // WinHouse). Completely off unless BETBY_BRAND_ID is set in the Railway Variables: then our live
  // match screen looks up a matching BETBY event (by sport + team names) and, for sports that have no
  // mini-field yet, shows the BETBY/Statscore tracker. Any failure falls back to the current widget.
  // BETBY=0 forces it off. The demo brand (1653815133341880320 on demoapi.betby.com) works for testing.
  betby: {
    enabled: env.BETBY !== '0' && !!unquote(env.BETBY_BRAND_ID),
    baseUrl: (unquote(env.BETBY_BASE_URL) || 'https://demoapi.betby.com').replace(/\/$/, ''),
    brandId: unquote(env.BETBY_BRAND_ID),
    // The mini-field page (tracker.html): on the BETBY API host itself (ui.invisiblesport.com, the old one,
    // stopped answering in Dec 2026). BETBY_TRACKER_URL overrides it.
    tracker: (unquote(env.BETBY_TRACKER_URL) || unquote(env.BETBY_BASE_URL) || 'https://demoapi.betby.com').replace(/\/$/, ''),
    // Idioma do minicampo (página do tracker): por omissão o do feed (en-gb). Ex.: BETBY_TRACKER_LANG=pt.
    trackerLang: unquote(env.BETBY_TRACKER_LANG) || null,
    locale: unquote(env.BETBY_LOCALE) || 'en-gb',
    // all=true (por omissão): a BETBY é o minicampo de TODOS os desportos; os widgets nativos (campo 3D
    // do futebol WinHouse, court do ténis/críquete) ficam só como reserva, quando a BETBY não tem o jogo.
    // BETBY_ALL=0 volta ao modo anterior: a BETBY só preenche os desportos que não têm widget nativo.
    all: env.BETBY_ALL !== '0',
    // Coletor de mercados no servidor (betby.js): lê os feeds live/prematch da BETBY e o catálogo de
    // nomes, para oferecermos e liquidarmos nós os mercados de jogador que a WinHouse não tem. Opt-in
    // (BETBY_COLLECT=1), pois só funciona se a BETBY tiver autorizado o IP do servidor (senão: 503 bc).
    collect: env.BETBY_COLLECT === '1' && !!unquote(env.BETBY_BRAND_ID),
    pollMs: Math.max(5000, int(env.BETBY_POLL_MS, 5000)),
    // Idioma do catálogo de mercados (nomes de mercado e de jogador), servido em qualquer idioma
    // independentemente do feed (ex.: pt). Separado do locale do feed (en-gb).
    marketLocale: unquote(env.BETBY_MARKET_LOCALE) || 'pt',
  },
  // Telegram channel (telegram.js): the bot (@BotFather) and the channel it posts to, as an
  // administrator. Automatic posts only in Railway's production environment (a PR preview has the
  // same variables); TELEGRAM_AUTO=0 turns them off. Minutes between automatic posts, how long a
  // finished game's message stays, seconds between edits of a game in play.
  telegram: {
    token: unquote(env.TELEGRAM_BOT_TOKEN),
    channel: unquote(env.TELEGRAM_CHANNEL_ID),
    auto: env.TELEGRAM_AUTO !== '0' && String(env.TELEGRAM_AUTO || '').toLowerCase() !== 'false',
    production: !env.RAILWAY_ENVIRONMENT_NAME || String(env.RAILWAY_ENVIRONMENT_NAME).trim().toLowerCase() === 'production',
    gapMinutes: Math.max(1, int(env.TELEGRAM_GAP_MINUTES, 10)),
    deleteMinutes: Math.max(1, int(env.TELEGRAM_DELETE_MINUTES, 10)),
    editSeconds: Math.max(5, int(env.TELEGRAM_EDIT_SECONDS, 30)),
  },
  // Brevo (brevo.js): promotional emails (API key + a sender verified in Brevo) and, when a sender
  // name or number is set, SMS (paid with Brevo SMS credits).
  brevo: {
    apiKey: unquote(env.BREVO_API_KEY),
    senderEmail: unquote(env.BREVO_SENDER_EMAIL),
    senderName: unquote(env.BREVO_SENDER_NAME) || 'BET62',
    smsSender: unquote(env.BREVO_SMS_SENDER),
  },
  // Team badges and kit colours looked up by name for teams the feed sends without a badge
  // (teamlogos.js, TheSportsDB). TEAM_LOGOS=0 turns it off. API_FOOTBALL_KEY (api-sports.io; or a
  // RapidAPI key with API_FOOTBALL_VIA=rapidapi) takes the badges from API-Football, at most
  // API_FOOTBALL_DAILY lookups a day per sport (default 90; the free plan allows 100) and
  // API_FOOTBALL_PER_MINUTE a minute (default 8; the free plan allows 10).
  teamLogos: {
    // WinHouse sends no team badges in our setup, so API-Football / TheSportsDB provide them (the earlier
    // wrong-crest matching is fixed: exact cross-league, Malavan ≠ Málaga). TEAM_LOGOS=0 forces it off.
    key: unquote(env.THESPORTSDB_KEY) || '123', enabled: env.TEAM_LOGOS !== '0',
    apiFootballKey: unquote(env.API_FOOTBALL_KEY), apiFootballVia: unquote(env.API_FOOTBALL_VIA).toLowerCase(),
    apiFootballDaily: Math.max(0, Number(env.API_FOOTBALL_DAILY) || 90),
    apiFootballPerMinute: Math.max(1, Number(env.API_FOOTBALL_PER_MINUTE) || 8),
  },
  // Football statistics on the match page (goalapi.js): head-to-head, league table, last five games.
  // GOAL_API_KEY switches it on; at most GOAL_API_DAILY requests a day (default 900; the free plan allows 1000).
  goalApi: {
    key: unquote(env.GOAL_API_KEY), baseUrl: unquote(env.GOAL_API_BASE_URL) || 'https://api.goal-api.com/v1',
    daily: Math.max(0, Number(env.GOAL_API_DAILY) || 900),
  },
  // Sanctions lists (sanctions.js): the EU and UN ones by default; SANCTIONS_EU_URL / _UN_URL replace
  // their addresses ("off" turns one off), SANCTIONS_UK_URL adds the UK's (OFSI consolidated CSV).
  sanctions: {
    eu: env.SANCTIONS_EU_URL === 'off' ? '' : unquote(env.SANCTIONS_EU_URL) || undefined,
    un: env.SANCTIONS_UN_URL === 'off' ? '' : unquote(env.SANCTIONS_UN_URL) || undefined,
    uk: unquote(env.SANCTIONS_UK_URL) || '',
  },
  // The site's public address (https://bet62.plus) for referral links; else the request's host.
  publicUrl: unquote(env.PUBLIC_URL),
  // Contacts shown in the profile's support section (empty: not shown).
  supportEmail: String(env.SUPPORT_EMAIL || '').trim(),
  supportPhone: String(env.SUPPORT_PHONE || '').trim(),
  // Notifications on the phone (push.js): VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (optional: without them a
  // pair is made once and kept in the database) and VAPID_SUBJECT, the contact sent with each message.
  push: {
    publicKey: unquote(env.VAPID_PUBLIC_KEY), privateKey: unquote(env.VAPID_PRIVATE_KEY),
    subject: unquote(env.VAPID_SUBJECT) || (env.SUPPORT_EMAIL ? `mailto:${String(env.SUPPORT_EMAIL).trim()}` : ''),
  },

  limits: {
    minStakeCents: int(env.MIN_STAKE_CENTS, 20), // €0,20
    maxStakeCents: int(env.MAX_STAKE_CENTS, 100_000), // €1.000
    maxPayoutCents: int(env.MAX_PAYOUT_CENTS, 5_000_000), // €50.000
    maxSelections: 20,
    minDepositCents: int(env.MIN_DEPOSIT_CENTS, 1_000), // €10
    maxDepositCents: int(env.MAX_DEPOSIT_CENTS, 500_000), // €5.000
    minWithdrawCents: int(env.MIN_WITHDRAW_CENTS, 2_000), // €20
    // Up to this a withdrawal is approved at once; above it the team decides (24–72 h).
    instantWithdrawCents: int(env.INSTANT_WITHDRAW_CENTS, 20_000), // €200
  },
};
