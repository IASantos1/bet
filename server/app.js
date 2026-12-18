import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { loopDelay } from './loopdelay.js';
import { createHash, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { createVisits } from './visits.js';
import { parseLivestream, sessionRefused } from './whlive.js';
import { divisionOf } from './footballdivisions.js';
import { internationalOf } from './intlfootball.js';
import { COUNTRY_SPORTS, leagueCountry } from './countryleagues.js';
import { TOUR_GROUPS, tourOf, tourLabel } from './tennistours.js';
import { LEAGUE_TREES, leagueKey, skippedLeagues, SOURCE as WH_SOURCE, SPORT_MARKETS as WH_SPORT_MARKETS, namedWinnerMarket, eventsOf, liveGamesByRank, cappedClock, sameGame, teamKey, SPORTS as WH_SPORTS, outrightsSeen as whOutrightsSeen } from './winhouse.js';
import { summary as providerSummary } from './providerlimit.js';
import { nowIso, tx, getSetting, setSetting } from './db.js';
import { createSkins, SkinError } from './skins.js';
import { createBanners, BannerError } from './banners.js';
import { createCollections, CollectionError } from './collections.js';
import { createSeasonal } from './seasonal.js';
import { createSpotlights, SpotlightError, AFTER as SPOT_AFTER } from './spotlights.js';
import { createFeatured, isBigTeam } from './featured.js';
import { earlyWinGame, earlyOddsOf } from './earlywin.js';
import { houseKit } from './kits.js';
import { matchClub } from './bigclubs.js';
import { shortTeam } from './shortnames.js';
import { nationalSides } from './nations.js';
import { rawForAdmin } from './sportscore.js';
import { resolveTracker } from './thesportslink.js';
import { createTheSportsCourt } from './thesportscourt.js';
import { ensurePushTables, unseenWins, markWinsSeen } from './push.js';
import { ensureWebauthnTables, verifyRegistration, verifyAssertion, newChallenge, rpInfo, b64url as waB64url, fromB64url as waFromB64url } from './webauthn.js';
import {
  HttpError, createRateLimiter, hashPassword, hashToken, newSessionToken, parseEuros, verifyPassword, isLegacyHash,
} from './security.js';
import { placeBets, resultCode, settleEvent, settleBet, reopenBet } from './betting.js';
import {
  promoConfig, campaignOpen, savePromoConfig, publicCampaigns, playerPromos, depositOffer, onDeposit, cancelBonus, cancelUserPromos,
  activeDepositBonus, bonusView, freebetView, grantFreebet, freebetCents, bonusBalanceCents, CAMPAIGN_NAMES,
  casinoOffer, freebetOffer, firstDeposit, claimSpins, spinsRow, spinsView, spinsBalance, spinBet, playableGames, chooseSpinsGame, palaceSpinsBalance, grantAdminSpins, closeSpins,
} from './promotions.js';
import { screen as screenSanctions, decideHit, sanctionsView } from './sanctions.js';
import { checkKycDeposit, riskConfig, saveRiskConfig, setRiskProfile, riskAlerts, riskOverview, exposure, logRefusal, PROFILES as RISK_PROFILES } from './risk.js';
import { createPromo, updatePromo, setPromoStatus, grantPromo, grantDepositPromos, promoList, promoHistory, spinsAudit, walletBreakdown, fromRow as fromPromoRow } from './fspromos.js';
import { casinoRewardSummary, casinoRewardsConfig, saveCasinoRewardsConfig, scratchWeekly, spinWeeklyWheel, resetWeeklyRewardTest } from './casinorewards.js';
import { playerToken } from './bigbang.js';
import { cashoutOffer, cashOut, offerView, precheck, pending as cashoutPending, cashoutConfig, saveCashoutConfig } from './cashout.js';
import { currentLimits, setLimits, limitsView, checkDeposit } from './limits.js';
import { postTransaction } from './wallet.js';
import { compression, staticText } from './compress.js';
import { createAssets } from './assets.js';
import { importNovo, connectNovo } from './importnovo.js';
import { withdrawEligibility, instantWithdrawal, withdrawnToday } from './withdrawrules.js';
import { payoutState } from './revolut.js';
import { REVOLUT_METHODS, isRevolutDeposit } from './revolutpay.js';
import { MARKETS, MARKET_ORDER, selectionLabel, codeRank, PERIOD_MARKETS, splitPeriod, splitSpecial, TENNIS_AUTO } from './markets.js';
import { createSettlementEngine } from './settlement.js';
import { createCampaigns, unsubscribe, SEGMENTS } from './campaigns.js';
import { TENNIS_SOURCE } from './tennis.js';
import { SPORT_SPECS, sportTeamImage } from './sports.js';
import { leagueTier } from './leagues.js';
import { createMarketCatalog } from './catalog.js';
import { createMatchPicks } from './picks.js';
import { newSecret, verifyCode, otpauthUrl } from './totp.js';
import { playableServers, createVideoProxy, createStreamRelay } from './rapidstream.js';
import {
  CODE_RE, normalizeCode, profileByCode, attribute, ipHash, affiliateConfig, saveAffiliateConfig, affiliateView, affiliateStats, ensureProfile,
  affiliateReferrals, affiliateCommissions, adminAffiliates, adminCommissions, adminAudit, reconcile, recover, reviewCommission,
  payCommission, reverseCommission, setAffiliateStatus, setAffiliateModel, enrollAffiliate, unenrollAffiliate, onReferredDeposit, refreshProfile, siteUrl, audit as affiliateAudit,
} from './affiliates.js';
import { previewRevshare, simulateRevshare, closeRevsharePeriod, approveRevsharePeriod, payRevsharePeriod, revshareHistory, saveRevshareCost, reconcileRevshare, affiliateEarnings } from './affiliate-revshare.js';
import { gradePlayerMarket } from './playermarkets.js';
import { VIP_TIERS, VIP_LEVELS, vipState, claimVip } from './vip.js';
import { primarySource, feedModes } from './betbyfeed.js';
import { raceView, racesConfig, saveRacesConfig, RACES, maskName } from './races.js';
import { decodeJwt, maskTokens } from './jwtpeek.js';
import { mountInstagramRoutes } from './instagram-routes.js';
import { createInstagramTokenStore } from './instagram-store.js';
import { createIgContent, saveIgConfig, igConfig } from './igcontent.js';
import { createIgStudio } from './igstudio.js';
import { createOpsAssistant } from './opsassistant.js';
import { createFeedWatch } from './feedwatch.js';
import { createAiUsage } from './aiusage.js';
import { stuckReport, fixStuck } from './stuckfix.js';
import { earlyClosed } from './earlyclose.js';
import { searchGuide } from './panelguide.js';
import { createOpenAI } from './openai.js';

const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

// Version of the frontend: a hash of the script and the stylesheet. index.html is served with the
// files stamped (app.js?v=…), so a browser can never keep running an old script after a deploy,
// and the footer shows it so the running version can be checked.
const readPublic = (f) => fs.readFileSync(path.join(PUBLIC_DIR, f), 'utf8');
export const APP_VERSION = ['app.js', 'styles.css', 'splash.js', 'install.js', 'winfx.js', 'trkclips.js', 'trk3dmath.js', 'sporticons.js', 'teamphotos.js', 'trk3d.js', 'admin/admin.js', 'admin/admin.css', 'ops/ops.js', 'ops/ops.css']
  .reduce((h, f) => h.update(readPublic(f)), createHash('sha256')).digest('hex').slice(0, 8);
// The scripts' own imports are versioned too (assets.js), and the app's modules are announced in the
// page (modulepreload) so they download alongside app.js instead of after it.
const assets = createAssets(PUBLIC_DIR);
const INDEX_HTML = readPublic('index.html')
  .replace('src="app.js"', `src="app.js?v=${APP_VERSION}"`)
  .replace('src="splash.js"', `src="splash.js?v=${APP_VERSION}"`)
  .replace('src="install.js"', `src="install.js?v=${APP_VERSION}"`)
  .replace('href="styles.css"', `href="styles.css?v=${APP_VERSION}"`)
  .replace(/(\s*)(<script type="module" src="app\.js)/, (m, sp, tag) => `${assets.preloads('app.js').map((l) => `${sp}${l}`).join('')}${sp}${tag}`);
// The administration is a separate page at /admin, with its own login.
// The operations panel (/operacao): the day-to-day without the technical areas (public/ops).
const OPS_HTML = readPublic('ops/index.html').replace(/(\/ops\/ops\.(?:js|css))"/g, `$1?v=${APP_VERSION}"`);
const ADMIN_HTML = readPublic('admin/index.html').replace(/(\/(?:admin\/admin|styles)\.(?:js|css))"/g, `$1?v=${APP_VERSION}"`);
const COOKIE = 'cb_session';
const REF_COOKIE = 'b62_ref'; // the referral code a visitor arrived with (affiliates)
const REF_DAYS = 30;
const SPORTS = ['futebol', 'basquetebol', 'tenis', 'hoquei', 'dardos', 'voleibol', 'andebol', 'futsal', 'tenismesa', 'badminton',
  'futamericano', 'basebol', 'raguebi', 'criquete', 'boxe', 'mma'];
// The BETBY mini-field's height per sport (% of 0.72 × width + 150 px): a flat field needs less. The
// admin adjusts each sport (setting betby.sizes).
const BETBY_SIZES = { tenis: 76, tenismesa: 80, badminton: 84, voleibol: 88 };
const BETBY_SIZE_SPORTS = [['futebol', 'Futebol'], ['basquetebol', 'Basquetebol'], ['tenis', 'Ténis'], ['voleibol', 'Voleibol'], ['andebol', 'Andebol'],
  ['hoquei', 'Hóquei no gelo'], ['futsal', 'Futsal'], ['tenismesa', 'Ténis de mesa'], ['badminton', 'Badminton'], ['futamericano', 'Futebol americano'],
  ['basebol', 'Basebol'], ['criquete', 'Críquete'], ['dardos', 'Dardos'], ['raguebi', 'Râguebi'], ['snooker', 'Snooker']];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// IANA-reserved / non-routable domains that no real customer can use — only bots and scanners register with
// them (e.g. the "Test User" <sec_...@example.com> accounts). Used to block them at sign-up and to clean up.
const RESERVED_EMAIL_DOMAINS = new Set(['example.com', 'example.org', 'example.net', 'test', 'invalid', 'localhost']);
export function isReservedEmail(email) {
  const s = String(email || '').toLowerCase();
  const at = s.lastIndexOf('@');
  if (at < 0) return false;
  const domain = s.slice(at + 1);
  return RESERVED_EMAIL_DOMAINS.has(domain) || /\.(test|invalid|example|localhost)$/.test(domain);
}
// Accounts safe to purge: a plain user, €0 balance, and no financial footprint at all (no transactions, bets
// or casino moves), that look like bot/scanner sign-ups (a reserved email domain, or the name "Test User").
const JUNK_ACCOUNT_SQL = `FROM users u WHERE u.role = 'user' AND COALESCE(u.balance_cents, 0) = 0 AND u.banned_at IS NULL
  AND (u.name = 'Test User'
    OR u.email LIKE '%@example.com' OR u.email LIKE '%@example.org' OR u.email LIKE '%@example.net'
    OR u.email LIKE '%@test' OR u.email LIKE '%@invalid' OR u.email LIKE '%@localhost'
    OR u.email LIKE '%.test' OR u.email LIKE '%.invalid' OR u.email LIKE '%.example')
  AND NOT EXISTS (SELECT 1 FROM transactions t WHERE t.user_id = u.id)
  AND NOT EXISTS (SELECT 1 FROM bets b WHERE b.user_id = u.id)
  AND NOT EXISTS (SELECT 1 FROM casino_moves c WHERE c.user_id = u.id)`;
export function junkAccounts(db) {
  return db.prepare(`SELECT u.id, u.name, u.email, u.created_at ${JUNK_ACCOUNT_SQL} ORDER BY u.id`).all();
}
// Deletes the junk accounts and every row that references them, across all tables with a user_id column.
export function purgeJunkAccounts(db) {
  const ids = junkAccounts(db).map((u) => u.id);
  if (!ids.length) return { deleted: 0 };
  const ph = ids.map(() => '?').join(',');
  for (const { name: table } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()) {
    if (table === 'users') continue;
    const hasUser = db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === 'user_id');
    if (hasUser) db.prepare(`DELETE FROM ${table} WHERE user_id IN (${ph})`).run(...ids);
  }
  db.prepare(`DELETE FROM users WHERE id IN (${ph})`).run(...ids);
  return { deleted: ids.length };
}

// Admin push alerts: one pass over new registrations, deposits, withdrawal requests and WinHouse outages,
// pushing each (once) to every administrator's phone. A marker per kind is kept in settings; on the first
// run it is seeded to the current maximum so past rows are never announced. Returns a count per kind.
const alertEur = (c) => `€${((Number(c) || 0) / 100).toFixed(2).replace('.', ',')}`;
export async function adminAlertTick(db, { push, winhouse = null } = {}) {
  const out = { reg: 0, dep: 0, wd: 0, whDown: 0, whUp: 0 };
  if (!push) return out;
  const admins = db.prepare("SELECT id FROM users WHERE role = 'admin'").all().map((a) => a.id);
  if (!admins.length) return out;
  const toAdmins = async (msg) => { for (const id of admins) { try { await push.sendTo(id, msg); } catch { /* a phone may be gone */ } } };
  // Returns the stored marker, or null on the first run after seeding it to the current max.
  const marker = (key, maxSql) => {
    const cur = getSetting(db, key, null);
    if (cur == null) { setSetting(db, key, db.prepare(maxSql).get().m || 0); return null; }
    return Number(cur);
  };
  const uLast = marker('admin.alert.userId', "SELECT COALESCE(MAX(id), 0) AS m FROM users");
  if (uLast != null) {
    const rows = db.prepare("SELECT id, name, email FROM users WHERE id > ? AND role = 'user' ORDER BY id LIMIT 25").all(uLast);
    for (const u of rows) await toAdmins({ kind: 'admin', title: '🆕 Novo registo', body: `${u.name || 'Jogador'} · ${u.email}`, url: '/#/admin', tag: `reg-${u.id}` });
    if (rows.length) { setSetting(db, 'admin.alert.userId', rows.at(-1).id); out.reg = rows.length; }
  }
  const dLast = marker('admin.alert.depId', "SELECT COALESCE(MAX(id), 0) AS m FROM transactions WHERE type = 'deposit'");
  if (dLast != null) {
    const rows = db.prepare("SELECT t.id, t.amount_cents AS c, u.name FROM transactions t JOIN users u ON u.id = t.user_id WHERE t.type = 'deposit' AND t.amount_cents > 0 AND t.id > ? ORDER BY t.id LIMIT 25").all(dLast);
    for (const d of rows) await toAdmins({ kind: 'admin', title: '💰 Novo depósito', body: `${alertEur(d.c)} · ${d.name || 'Jogador'}`, url: '/#/admin', tag: `dep-${d.id}` });
    if (rows.length) { setSetting(db, 'admin.alert.depId', rows.at(-1).id); out.dep = rows.length; }
  }
  const wLast = marker('admin.alert.wdId', "SELECT COALESCE(MAX(id), 0) AS m FROM withdrawals");
  if (wLast != null) {
    const rows = db.prepare("SELECT w.id, w.amount_cents AS c, u.name FROM withdrawals w JOIN users u ON u.id = w.user_id WHERE w.id > ? ORDER BY w.id LIMIT 25").all(wLast);
    for (const w of rows) await toAdmins({ kind: 'admin', title: '💳 Pedido de levantamento', body: `${alertEur(w.c)} · ${w.name || 'Jogador'}`, url: '/#/admin', tag: `wd-${w.id}` });
    if (rows.length) { setSetting(db, 'admin.alert.wdId', rows.at(-1).id); out.wd = rows.length; }
  }
  // WinHouse down / recovered — from the outages table the health monitor keeps (3 failed reads open one).
  if (winhouse && db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'winhouse_outages'").get()) {
    const open = db.prepare('SELECT id, error FROM winhouse_outages WHERE ended_at IS NULL ORDER BY id DESC LIMIT 1').get();
    const alerted = Number(getSetting(db, 'admin.alert.whOutage', 0)) || 0;
    if (open && open.id !== alerted) {
      await toAdmins({ kind: 'admin', title: '⚠️ WinHouse em baixo', body: `O sistema da WinHouse não responde${open.error ? ` (${String(open.error).slice(0, 80)})` : ''}.`, url: '/#/admin', tag: 'wh-down' });
      setSetting(db, 'admin.alert.whOutage', open.id); out.whDown = 1;
    } else if (!open && alerted) {
      await toAdmins({ kind: 'admin', title: '✅ WinHouse recuperou', body: 'O sistema da WinHouse voltou a responder.', url: '/#/admin', tag: 'wh-up' });
      setSetting(db, 'admin.alert.whOutage', 0); out.whUp = 1;
    }
  }
  return out;
}

/**
 * A NIF must be 9 digits and must not be an obvious placeholder: a single digit repeated
 * (111111111, 222222222…) or a run of consecutive digits (123456789, 987654321).
 */
function validNif(nif) {
  if (!/^\d{9}$/.test(nif)) return false;
  if (/^(\d)\1{8}$/.test(nif)) return false;
  let asc = true, desc = true;
  for (let i = 1; i < nif.length; i++) {
    const d = nif.charCodeAt(i) - nif.charCodeAt(i - 1);
    if (d !== 1) asc = false;
    if (d !== -1) desc = false;
  }
  return !asc && !desc;
}

// ---------- helpers ----------

const cents = (c) => Math.round(c) / 100;
const str = (v, max = 120) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Decode the few XML/HTML entities that appear in RSS text. */
const decodeXmlEntities = (s) => String(s || '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, '&');
/** Parse a Google News RSS feed into [{ title, link, source, date }], newest first. */
export function parseNewsRss(xml) {
  const out = [];
  for (const it of String(xml).match(/<item\b[\s\S]*?<\/item>/g) || []) {
    const title = decodeXmlEntities((it.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '').replace(/<[^>]+>/g, '').trim();
    const link = decodeXmlEntities((it.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '').trim();
    const source = decodeXmlEntities((it.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || '').trim();
    const pub = (it.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '';
    if (!title || !/^https?:\/\//i.test(link)) continue;
    const t = source && title.endsWith(` - ${source}`) ? title.slice(0, -(source.length + 3)) : title;
    const d = pub ? new Date(pub) : null;
    out.push({ title: t, link, source, date: d && !Number.isNaN(+d) ? d.toLocaleDateString('pt-PT', { day: '2-digit', month: 'short' }) : '' });
  }
  return out;
}

function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function ageOn(birthdate, today = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthdate || '');
  if (!m) return -1;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return -1;
  let age = today.getUTCFullYear() - y;
  if (today.getUTCMonth() + 1 < mo || (today.getUTCMonth() + 1 === mo && today.getUTCDate() < d)) age -= 1;
  return age;
}

// Club badges from the data provider's public image proxy (no token needed).
const providerImg = (type) => (source, id) => (source === 'bzzoiro' && /^\d+$/.test(String(id || '')) ? `https://sports.bzzoiro.com/img/${type}/${id}/?bg=transparent` : null);
const footballLogo = providerImg('team');
// Player photos for tennis and darts from the same image proxy (the page falls back to the flag).
const PLAYER_IMG = { 'bzzoiro-tennis': 'tennis/player', 'bzzoiro-darts': 'darts/player' };
const playerPhoto = (source, id) => (PLAYER_IMG[source] && /^\d+$/.test(String(id || '')) ? `https://sports.bzzoiro.com/img/${PLAYER_IMG[source]}/${id}/?bg=transparent` : null);
// WinHouse sends the badge URL itself (checked when stored: https only).
const winhouseLogo = (source, v) => (source === 'winhouse' && typeof v === 'string' && /^https:\/\/[^\s"'<>]+$/.test(v) ? v : null);
const teamLogo = (source, id) => winhouseLogo(source, id) || footballLogo(source, id) || sportTeamImage(source, id) || playerPhoto(source, id);
// League badge; for national-team competitions this is the flag/emblem the provider publishes.
const leagueLogo = providerImg('league');

/** The profile emblems a player gets one of at random on sign-up (public/media/avatar-<name>.webp). */
const AVATARS = ['robo', 'hood'];

function publicUser(u) {
  return {
    id: u.id, email: u.email, name: u.name, phone: u.phone, birthdate: u.birthdate, role: u.role,
    // Staff: 'full' (technical panel, everything) or 'ops' (operations panel only); null for a player.
    staff: u.role === 'admin' ? (u.admin_scope === 'ops' ? 'ops' : 'full') : null,
    balance: cents(u.balance_cents), excludedUntil: u.excluded_until, createdAt: u.created_at,
    casinoActive: !!u.casino_active,
    freebet: cents(u.freebet_cents || 0), kycStatus: u.kyc_status || 'not_submitted', banned: !!u.banned_at,
    nif: u.nif || null, iban: u.iban || null, ibanName: u.iban_name || null, prefs: parsePrefs(u.prefs),
    nationality: u.nationality || null, profession: u.profession || null, country: u.country || null,
    address: u.address || null, postalCode: u.postal_code || null, idNumber: u.id_number || null,
    promoAskedAt: u.promo_asked_at || null,
    emailVerified: u.email_verified == null ? true : !!u.email_verified,
    // Accounts from before emblems keep one of the two by their number.
    avatar: AVATARS.includes(u.avatar) ? u.avatar : AVATARS[u.id % AVATARS.length],
  };
}

// Account preferences the player can change in the profile (unknown keys are dropped).
// promoAsked: the player already answered the one-time "receive promotions?" question (sign-up or site).
const PREF_DEFAULTS = { notifyResults: true, notifyPromos: false, notifySms: false, notifyPush: true, notifyPushPromos: false, cookiesAnalytics: true, cookiesMarketing: false, shareData: false, promoAsked: false };
function parsePrefs(raw) {
  let v = {};
  try { v = JSON.parse(raw || '{}') || {}; } catch { /* keep defaults */ }
  return Object.fromEntries(Object.entries(PREF_DEFAULTS).map(([k, d]) => [k, typeof v[k] === 'boolean' ? v[k] : d]));
}

function oddsInput(v, label) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(',', '.'));
  if (!Number.isFinite(n) || n <= 1 || n > 1000) throw new HttpError(400, `Odd ${label} inválida (tem de ser maior que 1.00).`);
  return Math.round(n * 100);
}

function scoreInput(v, label) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > 999) throw new HttpError(400, `Resultado (${label}) inválido.`);
  return n;
}

const parseJson = (v) => { try { return v ? JSON.parse(v) : null; } catch { return null; } };

// ---------- app ----------

export function createApp(db, {
  loginAttempts = 10, registrations = 10, feed = null, tennis = null, sports = {}, tennisLive = null, casino = null, liveSocket = null, propline = null, winhouse = null, winhouseFeed = null, winhouseTracker = null, winhouseLive = null, rapidStream = null, streamFetch = globalThis.fetch, streamedLive = null, sportscore = null, thesportsLive = null, stripe = null, eupago = null, revolutPay = null, bigbang = null, telegram = null, revolut = null, brevo = null, teamLogos = null, goalApi = null, backups = null, sanctions = null, push = null, betbyCollector = null, betbyBets = null, betbyFeed = null, betbyLink = null, igContent = null, boardCacheMs = 0, settlement = createSettlementEngine(db), blockReservedEmails = false, adminAlerts = false, require2fa = false,
} = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  // Every whole answer (API, pages) compressed for the browsers that take it.
  app.use(compression());

  const loginLimiter = createRateLimiter({ windowMs: 15 * 60_000, max: loginAttempts });
  const registerLimiter = createRateLimiter({ windowMs: 60 * 60_000, max: registrations });

  // Live 3D court (tennis/cricket): the TheSports widget, embedded. basketball is off (paid widget).
  const theSportsCourt = createTheSportsCourt({ thesportsLive, sportscore, log: (msg) => console.warn(`[court] ${msg}`) });
  // How to frame the embedded widget. The widget renders at a FIXED size inside the iframe (`size` = the
  // iframe's height as % of its width); the visible box is a WINDOW over it (`box` = the window's height
  // as % of width) that clips the black band BELOW without resizing the court; `up` slides it to clip the
  // band ABOVE. So bottom and top crop independently. All % of width. Tunable per sport in the admin.
  const COURT_CROP_DEFAULT = {
    tenis: { size: 112, box: 96, up: 0 },
    criquete: { size: 150, box: 128, up: 8 },
    basquetebol: { size: 112, box: 96, up: 0 },
  };
  const COURT_SPORTS = ['tenis', 'criquete', 'basquetebol'];
  const courtCrop = () => { const s = getSetting(db, 'court.crop', null); return { ...COURT_CROP_DEFAULT, ...(s && typeof s === 'object' ? s : {}) }; };
  // Coerce to the current {size, box, up} shape, falling back to defaults (older saved crops used other
  // keys, so missing fields take the default and are rewritten next time the operator saves).
  const cropOf = (sport) => {
    const def = COURT_CROP_DEFAULT[sport] || { size: 112, box: 96, up: 0 };
    const s = courtCrop()[sport] || {};
    const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
    const base = { size: num(s.size, def.size), box: num(s.box, def.box), up: num(s.up, def.up) };
    // Separate PC values (the mini-court column is a different width on desktop): they fall back to the
    // phone values when not set, so tuning one screen never breaks the other.
    return { ...base, pcSize: num(s.pcSize, base.size), pcBox: num(s.pcBox, base.box), pcUp: num(s.pcUp, base.up) };
  };

  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy':
        // Stripe.js (card form) must load from js.stripe.com and talk to api.stripe.com.
        // Revolut's card form, Apple Pay and Google Pay (inside our page) load from merchant.revolut.com
        // (Google Pay from pay.google.com) and put their bank check (3-D Secure) over the page.
        `default-src 'self'; img-src 'self' data: https:; style-src 'self'${revolutPay ? " 'unsafe-inline'" : ''}; script-src 'self' https://js.stripe.com${revolutPay ? ' https://merchant.revolut.com https://sandbox-merchant.revolut.com https://pay.google.com https://www.gstatic.com' : ''}; `
        + `connect-src 'self' https://api.stripe.com${revolutPay ? ' https://*.revolut.com https://*.google.com https://google.com https://*.gstatic.com' : ''}${rapidStream?.enabled ? ' https:' : ''}; ` +
        // Live video (HLS) plays from the stream's own host.
        "media-src 'self' https: blob:; worker-src 'self' blob:; " +
        // Casino games run inside the page in an iframe from the provider's host.
        `frame-src https:${config.isProduction ? '' : ' http:'}; ` +
        "manifest-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'X-Frame-Options': 'SAMEORIGIN',
    });
    if (config.isProduction) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  });

  // Apple Pay inside our page: Apple checks this file on our domain (it is Revolut's, the same for
  // every merchant), so it is fetched once from Revolut and served from here.
  let applePayFile = null;
  app.get('/.well-known/apple-developer-merchantid-domain-association', async (_req, res) => {
    if (!revolutPay) return res.status(404).end();
    try {
      // The file pasted in REVOLUT_APPLE_PAY_FILE (downloaded from Revolut's Apple Pay settings) wins.
      if (!applePayFile && config.revolutPay.applePayFile) applePayFile = Buffer.from(config.revolutPay.applePayFile);
      if (!applePayFile) {
        const r = await fetch(config.revolutPay.applePayFileUrl, { signal: AbortSignal.timeout(15_000) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        applePayFile = Buffer.from(await r.arrayBuffer());
      }
      res.set({ 'Content-Type': 'text/plain', 'Cache-Control': 'public, max-age=86400' }).send(applePayFile);
    } catch (err) { console.warn(`apple pay ficheiro: ${err.message}`); res.status(502).end(); }
  });

  // Stripe webhook: the raw body is what the signature covers, so it comes before the JSON parser
  // (and the CSRF check: Stripe's server posts it, authenticated by the signature).
  app.post('/api/stripe/webhook', express.raw({ type: '*/*', limit: '512kb' }), (req, res) => {
    if (!stripe) return res.status(404).json({ error: 'Stripe não configurada.' });
    let event;
    try {
      event = stripe.verify(req.body, req.get('stripe-signature'));
    } catch (err) {
      return res.status(400).json({ error: `Webhook: ${err.message}` });
    }
    try {
      stripe.handleEvent(event);
    } catch (err) {
      // 500 → Stripe retries later.
      console.warn(`stripe webhook ${event?.id}: ${err.message}`);
      return res.status(500).json({ error: 'Erro ao processar.' });
    }
    res.json({ received: true });
  });

  // Eupago calls this URL only after a payment has been paid. The handler validates the channel API key,
  // our unique identifier, the exact amount and the expected payment method before crediting once.
  const eupagoWebhook = (req, res) => {
    if (!eupago) return res.status(404).json({ error: 'Eupago não está ativa.' });
    const params = { ...(req.body && typeof req.body === 'object' ? req.body : {}), ...req.query };
    const result = eupago.handleWebhook(params);
    if (!result.accepted) {
      if (result.reason === 'authentication') return res.status(401).json({ error: 'Notificação não autenticada.' });
      console.warn(`Eupago webhook rejeitado: ${result.reason || 'invalid'}`);
      return res.status(400).json({ error: 'Notificação inválida.' });
    }
    res.status(200).json({ received: true });
  };
  app.get('/api/eupago/webhook', eupagoWebhook);
  app.post('/api/eupago/webhook', express.json({ limit: '32kb' }), eupagoWebhook);

  // Revolut Merchant: a card / Apple Pay / Google Pay deposit changed (signed, raw body). The order
  // is read again from Revolut before anything is credited.
  app.post('/api/revolut/merchant/webhook', express.raw({ type: '*/*', limit: '256kb' }), async (req, res) => {
    if (!revolutPay) return res.status(404).json({ error: 'Revolut Merchant não configurada.' });
    try {
      const r = await revolutPay.handleWebhook(req.body, req.get('revolut-signature'), req.get('revolut-request-timestamp'));
      if (!r.accepted) return res.status(401).json({ error: 'Assinatura inválida.' });
      res.json({ received: true });
    } catch (err) {
      // 500 → Revolut retries later.
      console.warn(`revolut merchant webhook: ${err.message}`);
      res.status(500).json({ error: 'Erro ao processar.' });
    }
  });

  // Revolut: how each withdrawal payout ended (signed, raw body). Also at Bet62Novo's path, so the
  // webhook configured there works here as it is.
  const revolutWebhook = (req, res) => {
    if (!revolut) return res.status(404).json({ error: 'Revolut não configurada.' });
    const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
    if (!revolut.verifyWebhook(raw, req.get('revolut-signature'), req.get('revolut-request-timestamp'))) {
      return res.status(401).json({ error: 'Assinatura inválida.' });
    }
    let ev;
    try { ev = JSON.parse(raw); } catch { return res.status(400).json({ error: 'JSON inválido.' }); }
    if (ev?.event === 'TransactionStateChanged' && ev.data?.id) {
      const w = db.prepare('SELECT * FROM withdrawals WHERE payout_ref = ?').get(String(ev.data.id));
      if (w) payoutUpdate(w, payoutState(ev.data.new_state ?? ev.data.state), `Revolut: ${ev.data.new_state ?? ev.data.state}`);
    }
    res.json({ received: true });
  };
  app.post('/api/revolut/webhook', express.raw({ type: '*/*', limit: '256kb' }), revolutWebhook);
  app.post('/api/withdrawals/webhook/revolut', express.raw({ type: '*/*', limit: '256kb' }), revolutWebhook);

  // Revolut's one-time authorisation (Revolut Business → APIs → "Enable access" redirects here): the
  // code becomes the refresh token, shown once to put in REVOLUT_REFRESH_TOKEN.
  app.get('/api/revolut/callback', async (req, res) => {
    const page = (title, body, status = 200) => res.status(status).type('html').send(`<!doctype html><html lang="pt"><head><meta charset="utf-8"><title>${title}</title></head>
      <body style="font-family:monospace;max-width:720px;margin:0 auto;padding:24px;background:#0b0d10;color:#e5e7eb"><h2>${title}</h2>${body}</body></html>`);
    const html = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    if (!revolut) return page('Revolut não configurada', '<p>Defina primeiro REVOLUT_CLIENT_ID, REVOLUT_JWT_ISSUER e REVOLUT_PRIVATE_KEY.</p>', 503);
    if (req.query.error) return page('Revolut — erro', `<p>${html(req.query.error)}</p>`, 400);
    if (!req.query.code) return page('Revolut — falta o código', '<p>Falta o parâmetro "code".</p>', 400);
    try {
      const refresh = await revolut.exchangeCode(String(req.query.code));
      console.warn(`Revolut: novo refresh_token obtido (…${refresh.slice(-6)}) — coloque-o em REVOLUT_REFRESH_TOKEN`);
      page('Revolut — autorização concluída', `<p><strong>Copie agora o refresh_token (esta página não o volta a mostrar):</strong></p>
        <pre style="background:#111;color:#4ade80;padding:16px;border-radius:8px;overflow-wrap:anywhere;white-space:pre-wrap">${html(refresh)}</pre>
        <ol><li>No Railway → Variables, defina <code>REVOLUT_REFRESH_TOKEN</code> com este valor.</li><li>O serviço reinicia e os levantamentos passam a ser pagos pela Revolut.</li></ol>`);
    } catch (err) {
      page('Revolut — falhou', `<p>${html(err.message)}</p>`, 502);
    }
  });

  // A KYC document (image / PDF as base64): its own, larger body limit, before the general parser.
  const KYC_KINDS = { id_front: 'Documento (frente)', id_back: 'Documento (verso)', passport: 'Passaporte', address: 'Comprovativo de IBAN / morada' };
  const KYC_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
  app.post('/api/me/kyc', express.json({ limit: '8mb' }), (req, res, next) => {
    try {
      if (!req.is('application/json')) throw new HttpError(415, 'Pedido inválido.');
      const origin = req.get('origin');
      if (origin) {
        let host = '';
        try { host = new URL(origin).host; } catch { /* invalid */ }
        const own = [req.get('host'), ...String(req.get('x-forwarded-host') || '').split(',')].map((h) => h?.trim()).filter(Boolean);
        if (!own.includes(host)) throw new HttpError(403, 'Origem não permitida.');
      }
      const token = parseCookies(req.headers.cookie)[COOKIE];
      const user = token ? db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?').get(hashToken(token), nowIso()) : null;
      if (!user || user.banned_at) throw new HttpError(401, 'Inicie sessão para continuar.');
      const kind = String(req.body?.kind || '');
      if (!KYC_KINDS[kind]) throw new HttpError(400, 'Tipo de documento inválido.');
      const mime = String(req.body?.mimeType || '');
      if (!KYC_TYPES.has(mime)) throw new HttpError(400, 'Envie uma imagem (JPG, PNG, WEBP) ou um PDF.');
      const data = Buffer.from(String(req.body?.data || ''), 'base64');
      if (!data.length) throw new HttpError(400, 'Ficheiro vazio.');
      if (data.length > 5 * 1024 * 1024) throw new HttpError(400, 'Ficheiro demasiado grande (máximo 5 MB).');
      const fileName = String(req.body?.fileName || 'documento').replace(/[^\w .()-]/g, '_').slice(0, 120);
      tx(db, () => {
        db.prepare(`INSERT INTO kyc_documents (user_id, kind, file_name, mime_type, file_size, data, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`)
          .run(user.id, KYC_KINDS[kind], fileName, mime, data.length, data, nowIso());
        if (user.kyc_status !== 'approved') db.prepare("UPDATE users SET kyc_status = 'pending' WHERE id = ?").run(user.id);
      });
      try { screenSanctions(db, user.id); } catch (err) { console.warn(`[sanções] KYC: ${err.message}`); }
      res.status(201).json({ ok: true });
    } catch (err) { next(err); }
  });

  // The link at the foot of every promotional email: stops them (one click, no login). Before the
  // JSON/CSRF guard: mail apps send the one-click POST (List-Unsubscribe-Post) as a plain form.
  // A GET only asks (mail scanners open links); the button, or the mail app's one-click, POSTs.
  const unsubPage = (title, text, form = '') => `<!doctype html><html lang="pt"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BET62</title></head>
<body style="margin:0;background:#1a1f24;color:#e8eaed;font-family:Arial,sans-serif;display:grid;place-items:center;min-height:100vh;text-align:center;padding:20px">
<div><h1 style="font-size:22px">${title}</h1><p style="color:#b0b7bf">${text}</p>${form}
<p><a href="/" style="color:#ffffff;font-weight:700">Voltar à BET62</a></p></div></body></html>`;
  const sendUnsub = (res, status, html) => res.status(status).set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'").type('html').send(html);
  app.get('/api/unsubscribe', (req, res) => {
    const u = encodeURIComponent(String(req.query.u || ''));
    const t = encodeURIComponent(String(req.query.t || ''));
    sendUnsub(res, 200, unsubPage('Deixar de receber promoções?', 'Deixa de receber as nossas promoções por email.',
      `<form method="post" action="/api/unsubscribe?u=${u}&amp;t=${t}"><button style="background:#42946b;color:#fff;border:0;border-radius:8px;padding:12px 22px;font-weight:700;font-size:15px">Confirmar</button></form>`));
  });
  app.post('/api/unsubscribe', (req, res) => {
    const ok = unsubscribe(db, req.query.u, String(req.query.t || ''));
    sendUnsub(res, ok ? 200 : 400, ok ? unsubPage('Deixou de receber promoções por email', 'Pode voltar a ativá-las em Perfil → Preferências.')
      : unsubPage('Link inválido', 'Pode desligar as promoções em Perfil → Preferências.'));
  });

  // Admin → Películas sends pictures (the cover, the screenshots): a larger body there only.
  app.use('/api/admin/skins', express.json({ limit: '16mb' }));
  app.use('/api/admin/banners', express.json({ limit: '36mb' }));
  // The assistant's voice messages (a few seconds of audio, base64).
  app.use(['/api/admin/assistant/transcribe', '/api/admin/assistant/talk'], express.json({ limit: '12mb' }));
  app.use('/api/admin/spotlights', express.json({ limit: '36mb' }));
  app.use('/api', express.json({ limit: '32kb' }));
  // API answers are live data: never kept by the browser, a proxy or the installed app (PWA).
  app.use('/api', (req, res, next) => {
    if (req.method === 'GET' && !res.get('Cache-Control')) res.set('Cache-Control', 'no-store');
    next();
  });

  // CSRF: state-changing API calls must be JSON (cross-site forms cannot send it without CORS)
  // and, when the browser sends an Origin, it must be this site.
  app.use('/api', (req, _res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD') return next();
    if (!req.is('application/json')) return next(new HttpError(415, 'Pedido inválido.'));
    const origin = req.get('origin');
    if (origin) {
      let host = '';
      try { host = new URL(origin).host; } catch { /* invalid origin */ }
      // Behind a proxy (Railway, Render…) the public host can arrive as X-Forwarded-Host.
      const own = [req.get('host'), ...String(req.get('x-forwarded-host') || '').split(',')].map((h) => h?.trim()).filter(Boolean);
      if (!own.includes(host)) return next(new HttpError(403, 'Origem não permitida.'));
    }
    next();
  });

  // Session
  const getSession = db.prepare(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?`
  );
  app.use('/api', (req, _res, next) => {
    const token = parseCookies(req.headers.cookie)[COOKIE];
    req.user = token ? getSession.get(hashToken(token), nowIso()) || null : null;
    // A banned account is signed out everywhere (its sessions are deleted on the ban too).
    if (req.user?.banned_at) req.user = null;
    next();
  });

  const requireUser = (req, _res, next) => (req.user ? next() : next(new HttpError(401, 'Inicie sessão para continuar.')));
  // A notice on the player's phones (push.js), unless they turned them off in their notifications.
  const euros = (c) => `€${(c / 100).toFixed(2).replace('.', ',')}`;
  function notifyPhone(userId, message) {
    if (!push) return;
    const row = db.prepare('SELECT prefs FROM users WHERE id = ?').get(userId);
    let prefs = {};
    try { prefs = JSON.parse(row?.prefs || '{}') || {}; } catch { /* defaults */ }
    if (prefs.notifyPush === false) return;
    push.sendTo(userId, message).catch((err) => console.warn(`[push] ${err.message}`));
  }
  // What an operations login (users.admin_scope = 'ops') may use under /api/admin: the overview, bets and
  // settlement, risk, players (wallet, bonuses, ban, identity documents), the audit trail, withdrawals,
  // promotions, campaigns, affiliates, Telegram and its own two-step sign-in. Never the feeds, markets,
  // leagues, casino set-up, backups, maintenance or the team.
  const OPS_PATHS = new RegExp('^/(?:' + [
    'stats', 'visits', 'alerts', 'audit', 'cashout', 'races', 'casino/search', 'casino-rewards/(?:config|reset-test)',
    'settlement(?:/run)?', 'bets(?:/\\d+/(?:settle|reopen))?', 'risk(?:/[\\w/-]+)?',
    'users(?:/\\d+(?:/(?:balance|ban|freebet|free-spins|kyc|promo-block))?)?', 'kyc/\\d+(?:/file)?',
    '(?:bonuses|freebets)/\\d+/cancel', 'free-spins/\\d+/(?:cancel|audit)', 'events/\\d+/(?:result|cancel|special)',
    'withdrawals(?:/\\d+/[a-z-]+)?', 'promotions(?:/config)?', 'fs-promotions(?:/[\\w/-]+)?',
    'campaigns(?:/[\\w-]+)?', 'affiliates(?:/[\\w/-]+)?', 'telegram(?:/[\\w/-]+)?', 'ig-content(?:/[\\w/-]+)?', 'assistant/(?:ask|transcribe|speak|talk)', 'feedwatch', 'fix/(?:stuck|early-closed)', '2fa(?:/[\\w-]+)?',
  ].join('|') + ')/?$');
  const requireAdmin = (req, _res, next) => {
    if (!req.user) return next(new HttpError(401, 'Inicie sessão para continuar.'));
    if (req.user.role !== 'admin') return next(new HttpError(403, 'Acesso reservado a administradores.'));
    // An operations login reaches only what the operations panel uses (OPS_PATHS).
    if (req.user.admin_scope === 'ops' && !OPS_PATHS.test(req.path)) {
      return next(new HttpError(403, 'Esta conta é de operação: esta área é só do painel técnico.', { code: 'OPS_ONLY' }));
    }
    // 2FA obrigatório: sem verificação em dois passos ativa, só se pode aceder aos endpoints de 2FA
    // (para a configurar). Tudo o resto do painel fica bloqueado. (Ligado em produção via require2fa.)
    if (require2fa && !req.user.totp_on && !/\/2fa(\/|$)/.test(req.path)) {
      return next(new HttpError(403, 'Ative a verificação em dois passos (2FA) para usar o painel.', { code: 'TWO_FA_REQUIRED' }));
    }
    next();
  };

  function startSession(res, userId, req = null) {
    const token = newSessionToken();
    const expires = new Date(Date.now() + config.sessionDays * 86_400_000);
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(nowIso());
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at, user_agent, ip_hash) VALUES (?, ?, ?, ?, ?, ?)')
      .run(hashToken(token), userId, expires.toISOString(), nowIso(), String(req?.get?.('user-agent') || '').slice(0, 200) || null, ipHash(req?.ip));
    res.cookie(COOKIE, token, {
      httpOnly: true, sameSite: 'lax', secure: config.isProduction, expires, path: '/',
    });
  }

  const userById = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  // The player as the pages see it, with the promotional balances (bonus, free bets) worked out here.
  const hasPasskey = (userId) => { try { return !!db.prepare('SELECT 1 FROM webauthn_credentials WHERE user_id = ? LIMIT 1').get(userId); } catch { return false; } };
  const userOut = (u) => ({ ...publicUser(u), freebet: cents(freebetCents(db, u.id)), bonus: cents(bonusBalanceCents(db, u.id)), firstDeposit: firstDeposit(db, u.id), hasPasskey: hasPasskey(u.id) });
  // Generates a 6-digit email-confirmation code, stores it and sends it (only when Brevo is configured).
  async function sendEmailCode(userId, email, name) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    db.prepare('UPDATE users SET email_verified = 0, email_code = ?, email_code_at = ? WHERE id = ?').run(code, nowIso(), userId);
    const safe = String(name || '').replace(/[<>&]/g, '');
    await brevo.sendEmail({
      to: email, name: safe, subject: 'BET62 — confirme o seu email',
      html: `<div style="font-family:Arial,sans-serif;max-width:480px"><h2>Confirme o seu email</h2><p>Olá ${safe},</p><p>O seu código de confirmação BET62 é:</p><p style="font-size:26px;font-weight:bold;letter-spacing:4px">${code}</p><p>Introduza-o no site para ativar a sua conta. Se não foi você, ignore este email.</p></div>`,
      text: `O seu código de confirmação BET62 é: ${code}`,
    });
  }

  // Single wallet: anything that uses the balance first brings back money left in the casino.
  const reclaimCasino = async (req, _res, next) => {
    if (!req.user?.casino_active || !casino?.enabled) return next();
    try {
      await casino.syncBack(req.user);
      req.user = userById(req.user.id);
      next();
    } catch (err) {
      next(err instanceof HttpError ? err : new HttpError(502, `Não foi possível recuperar o saldo do casino: ${err.message}`));
    }
  };

  // ---------- withdrawals paid through Revolut ----------
  // A failed payout goes back to the team (status pending): they pay it by hand or reject it (refund).
  function payoutUpdate(w, state, note = null) {
    if (!state || w.payout_status === state || w.payout_status === 'paid') return;
    if (state === 'paid') {
      db.prepare("UPDATE withdrawals SET payout_status = 'paid', payout_error = NULL, paid_at = ? WHERE id = ?").run(nowIso(), w.id);
      notifyPhone(w.user_id, { kind: 'withdrawal', title: '💳 Levantamento pago', body: `${euros(w.amount_cents)} enviados para a sua conta bancária.`, url: '/#/perfil/carteira', tag: `wd-${w.id}` });
    } else if (state === 'failed') {
      db.prepare("UPDATE withdrawals SET payout_status = 'failed', payout_error = ?, status = 'pending', decided_at = NULL WHERE id = ?").run(note, w.id);
    } else {
      db.prepare('UPDATE withdrawals SET payout_status = ? WHERE id = ?').run(state, w.id);
    }
  }
  /** Sends an approved withdrawal to the player's IBAN through Revolut. Returns the row after. */
  async function payWithdrawal(id) {
    const w = db.prepare('SELECT w.*, u.name, u.iban_name FROM withdrawals w JOIN users u ON u.id = w.user_id WHERE w.id = ?').get(id);
    db.prepare("UPDATE withdrawals SET payout_status = 'processing', payout_error = NULL WHERE id = ?").run(w.id);
    try {
      const p = await revolut.payOut({ iban: w.iban, holderName: w.iban_name || w.name, amountCents: w.amount_cents, reference: `BET62 levantamento #${w.id}`, requestId: `withdrawal-${w.id}` });
      db.prepare('UPDATE withdrawals SET payout_ref = ? WHERE id = ?').run(String(p?.id || ''), w.id);
      payoutUpdate({ ...w, payout_status: 'processing' }, payoutState(p?.state) || 'processing');
    } catch (err) {
      console.warn(`revolut levantamento #${w.id}: ${err.message}`);
      payoutUpdate({ ...w, payout_status: 'processing' }, 'failed', err.message);
    }
    return db.prepare('SELECT * FROM withdrawals WHERE id = ?').get(w.id);
  }

  // ---------- free spins on the Palace casino ----------
  // Their money sits on the player's free-spins account there; this reads it back into the grant,
  // and ends the grant (taking that money back first) when asked, when it is played out or expired.
  const PALACE_SETTLE_MS = 4_000;
  const activeSpinsOf = (userId) => db.prepare("SELECT * FROM casino_spins WHERE user_id = ? AND status = 'active' ORDER BY id LIMIT 1").get(userId);
  async function settlePalaceSpins(s, { end = false, status = 'closed', reason = null } = {}) {
    if (!s || s.status !== 'active' || s.palace_cents === null || s.palace_cents === undefined || !casino?.enabled) return 0;
    const u = userById(s.user_id);
    const expired = s.expires_at <= nowIso();
    if (!end && !expired) {
      const cents = await casino.fsBalanceCents(u);
      tx(db, () => palaceSpinsBalance(db, s, cents));
      const now = spinsRow(db, s.id, s.user_id);
      // Every spin played: they end once the last one has paid (the balance still for a moment),
      // at once if the game goes on being played with what they won.
      const still = Date.now() - Date.parse(now.palace_at) >= PALACE_SETTLE_MS;
      const overplayed = s.spins_left < 1 && now.palace_cents < s.palace_cents;
      if (now.spins_left >= 1 || !(still || overplayed)) return 0;
    }
    const back = await casino.fsWithdrawAll(u);
    const why = expired ? ['expired', 'prazo terminado'] : end ? [status, reason] : ['closed', 'Free Spins utilizadas'];
    return tx(db, () => palaceSpinsBalance(db, spinsRow(db, s.id, s.user_id), back, { final: true, status: why[0], reason: why[1] }));
  }
  /** Ends the Palace free spins whose time ran out (the casino money taken back first). */
  async function expirePalaceSpins() {
    if (!casino?.enabled) return 0;
    let n = 0;
    for (const s of db.prepare("SELECT * FROM casino_spins WHERE status = 'active' AND palace_cents IS NOT NULL AND expires_at <= ?").all(nowIso())) {
      try { await settlePalaceSpins(s); n += 1; } catch (err) { console.error(`free spins palace #${s.id}: ${err.message}`); }
    }
    return n;
  }
  app.locals.expirePalaceSpins = expirePalaceSpins;

  // Covers over parts of casino games (Admin → Películas).
  const skins = createSkins(db, { seedDir: path.join(PUBLIC_DIR, 'casino', 'skins') });
  const sendImage = (res, img, req = null) => {
    if (!img) throw new HttpError(404, 'Imagem não encontrada.');
    res.set('Content-Type', img.mime).set('Cache-Control', 'public, max-age=31536000, immutable').set('Accept-Ranges', 'bytes');
    // Videos: Safari (iPhone) asks for them in pieces and plays nothing without a 206 answer.
    const m = /^bytes=(\d*)-(\d*)$/.exec(req?.headers.range || '');
    const size = img.data.length;
    if (m && (m[1] || m[2])) {
      let start = m[1] ? Number(m[1]) : size - Number(m[2]);
      let end = m[1] && m[2] ? Number(m[2]) : size - 1;
      start = Math.max(0, start); end = Math.min(size - 1, end);
      if (start > end) return res.status(416).set('Content-Range', `bytes */${size}`).end();
      return res.status(206).set('Content-Range', `bytes ${start}-${end}/${size}`).send(img.data.subarray(start, end + 1));
    }
    res.send(img.data);
  };
  app.get('/api/casino/skin/:id', (req, res) => sendImage(res, skins.image(req.params.id)));

  // "Os meus jogos": the games each player opened (with real money or free spins), newest first, and
  // the ones they marked with the heart.
  db.exec(`CREATE TABLE IF NOT EXISTS casino_recent (user_id INTEGER NOT NULL, game_id INTEGER NOT NULL, played_at TEXT NOT NULL,
    PRIMARY KEY (user_id, game_id))`);
  db.exec(`CREATE TABLE IF NOT EXISTS casino_plays (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, game_id INTEGER NOT NULL, played_at TEXT NOT NULL)`);
  db.exec(`CREATE TABLE IF NOT EXISTS casino_favorites (user_id INTEGER NOT NULL, game_id INTEGER NOT NULL, created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, game_id))`);
  const RECENT_KEEP = 20;
  function notePlayed(userId, gameId) {
    db.prepare(`INSERT INTO casino_recent (user_id, game_id, played_at) VALUES (?, ?, ?)
      ON CONFLICT(user_id, game_id) DO UPDATE SET played_at = excluded.played_at`).run(userId, Number(gameId), nowIso());
    // Every opening, for the "Top 10 da semana" (players per game in 7 days); kept 30 days.
    db.prepare('INSERT INTO casino_plays (user_id, game_id, played_at) VALUES (?, ?, ?)').run(userId, Number(gameId), nowIso());
    if (Math.random() < 0.02) db.prepare('DELETE FROM casino_plays WHERE played_at < ?').run(new Date(Date.now() - 30 * 86_400_000).toISOString());
    db.prepare(`DELETE FROM casino_recent WHERE user_id = ? AND game_id NOT IN
      (SELECT game_id FROM casino_recent WHERE user_id = ? ORDER BY played_at DESC LIMIT ?)`).run(userId, userId, RECENT_KEEP);
  }
  app.get('/api/casino/mine', wrap(async (req, res) => {
    if (!req.user || !bb) return res.json({ recent: [], favorites: [], forYou: [], because: [] });
    const recentRows = db.prepare('SELECT game_id, played_at FROM casino_recent WHERE user_id = ? ORDER BY played_at DESC LIMIT ?').all(req.user.id, RECENT_KEEP);
    const recent = (await Promise.all(recentRows.map(async (r) => { const g = await bb.game(r.game_id); return g && { ...g, playedAt: r.played_at }; }))).filter(Boolean);
    const favorites = (await Promise.all(db.prepare('SELECT game_id FROM casino_favorites WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id)
      .map((r) => bb.game(r.game_id)))).filter(Boolean);
    // "Sabemos que vais gostar" and "Porque jogaste …" (like the last game played, like the first favourite):
    // none already played, and no game twice across these rows.
    const seen = new Set([...recent, ...favorites].map((g) => g.id));
    // (up to 40 each: the row shows 12, its "Ver todos" all of them)
    const take = (list, n = 40) => { const out = list.filter((x) => !seen.has(x.id)).slice(0, n); out.forEach((x) => seen.add(x.id)); return out; };
    const forYou = take(await (bb.forYou?.([...recent, ...favorites].map((g) => g.id), 60) ?? []));
    const seeds = [recent[0], favorites.find((g) => g.id !== recent[0]?.id) || recent[1]].filter(Boolean);
    const because = [];
    for (const g of seeds) {
      const games = take(await (bb.related?.(g, 60) ?? []));
      if (games.length >= 3) because.push({ game: { id: g.id, name: g.name }, games });
    }
    res.json({ recent, favorites, forYou, because });
  }));
  app.post('/api/casino/favorite', requireUser, wrap(async (req, res) => {
    const id = Number(req.body?.gameId);
    if (!Number.isInteger(id) || !bb || !(await bb.game(id))) throw new HttpError(404, 'Jogo não encontrado.');
    if (req.body?.on === false) db.prepare('DELETE FROM casino_favorites WHERE user_id = ? AND game_id = ?').run(req.user.id, id);
    else db.prepare('INSERT OR IGNORE INTO casino_favorites (user_id, game_id, created_at) VALUES (?, ?, ?)').run(req.user.id, id, nowIso());
    res.json({ favorite: req.body?.on !== false });
  }));

  // Banners at the top of the casino (Admin → Banners): the ones running now for this visitor.
  const banners = createBanners(db);
  // A ready-made animated "Big Bass — Deposite 20€ e ganha 100 Free Spins" video banner that comes with
  // the site (made from public/casino/banners/bigbass-freespins.mp4). Created once, then it is an
  // ordinary banner: edit, resize, disable or remove it in Admin → Banners.
  try {
    const bbKey = 'casino.banner.bigbass-fs.v1';
    const bbFile = path.join(PUBLIC_DIR, 'casino', 'banners', 'bigbass-freespins.mp4');
    if (!getSetting(db, bbKey, false) && fs.existsSync(bbFile)) {
      const data = `data:video/mp4;base64,${fs.readFileSync(bbFile).toString('base64')}`;
      banners.save({ model: 'image', link: '#/promocoes', imageD: data, imageM: data, enabled: false,
        terms: 'Depósito mínimo 20 €. 100 rodadas grátis de 0,10 € no 1.º depósito. Termos e condições aplicáveis.',
        style: { pcH: 95, focal: 50, fit: 'cover' } });
      setSetting(db, bbKey, true);
    }
  } catch (err) { console.warn(`[banner big bass] ${err.message}`); }
  const collections = createCollections(db);
  app.get('/api/casino/banners', (req, res) => res.json({ banners: banners.live({ signedIn: !!req.user }) }));
  app.get('/api/casino/banner/:id/:which', (req, res) => sendImage(res, banners.image(req.params.id, req.params.which), req));
  // Destaques: one game shown big between the lobby rows (Admin → Destaques do casino), with the game's card.
  const spotlights = createSpotlights(db);
  app.get('/api/casino/spotlights', wrap(async (req, res) => {
    if (!bb) return res.json({ spotlights: [] });
    const list = await Promise.all(spotlights.live({ signedIn: !!req.user }).map(async (s) => ({ ...s, game: await bb.game(s.gameId) })));
    res.json({ spotlights: list.filter((s) => s.game).map(({ id, tagline, cta, after, img, video, bare, game }) => ({ id, tagline, cta, after, img, video, bare, game })) });
  }));
  app.get('/api/casino/spotlight/:id/:which', (req, res) => sendImage(res, spotlights.image(req.params.id, req.params.which), req));
  // Seasonal banners that come with the site (Halloween…), with the collection of games they open.
  const seasonal = createSeasonal(db, { banners, collections, spotlights, dir: path.join(PUBLIC_DIR, 'casino', 'banners') });
  // A collection's own page (#/casino/colecao/ID): its games, while it runs.
  app.get('/api/casino/collection/:id', wrap(async (req, res) => {
    const c = collections.open(req.params.id);
    if (!c || !bb) throw new HttpError(404, 'Esta seleção de jogos já terminou.');
    res.json({ id: c.id, title: c.title, endsAt: c.endsAt, games: (await Promise.all(c.games.map((id) => bb.game(id)))).filter(Boolean) });
  }));

  // A Palace game open holds the player's balance in the casino. The game page asks for the balance
  // every 2 s (every 30 s in a background tab): when nothing asks for 3 minutes, the game was closed
  // without "leaving" (tab closed, phone locked), and the money comes back to the wallet by itself.
  const casinoSeen = new Map(); // user id → last time the open game asked for the balance
  const bootAt = Date.now();
  const CASINO_IDLE_MS = 3 * 60_000;
  async function returnIdleCasino(now = Date.now()) {
    if (!casino?.enabled) return 0;
    let n = 0;
    for (const u of db.prepare('SELECT * FROM users WHERE casino_active = 1').all()) {
      if (now - (casinoSeen.get(u.id) ?? bootAt) < CASINO_IDLE_MS) continue;
      try {
        const back = await casino.leaveGame(u);
        casinoSeen.delete(u.id);
        n += 1;
        app.locals.watchStranded?.(u.id); // a round may still settle on the provider: re-check for a while
        console.log(`casino: jogo fechado sem sair — ${(back / 100).toFixed(2)} € devolvidos à carteira do utilizador ${u.id}`);
      } catch (err) { console.error(`casino: devolver saldo do utilizador ${u.id}: ${err.message}`); }
    }
    return n;
  }
  app.locals.returnIdleCasino = returnIdleCasino;

  // After a player leaves a Palace (Transfer-mode) game, a round that crashed mid-spin can stay open on
  // the provider for a few minutes before it is settled or voided; only then is its stake available to
  // withdraw. We re-check such players for a while and bring any released money back to their wallet, so
  // the stake of a bugged round is never left stranded in the casino. Bounded: a handful of checks over
  // ~2 h per player, with backoff, and dropped once nothing more comes back.
  const strandedWatch = new Map(); // user id → { until, nextAt, tries }
  const watchStranded = (userId, now = Date.now()) => {
    if (!casino?.enabled) return;
    strandedWatch.set(userId, { until: now + 2 * 60 * 60_000, nextAt: now + 90_000, tries: 0 });
  };
  async function recoverStrandedCasino(now = Date.now()) {
    if (!casino?.enabled) return 0;
    let n = 0;
    for (const [userId, w] of strandedWatch) {
      if (now >= w.until) { strandedWatch.delete(userId); continue; }
      if (now < w.nextAt) continue;
      const u = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
      if (!u) { strandedWatch.delete(userId); continue; }
      if (u.casino_active) { w.nextAt = now + 90_000; continue; } // back in a game: leaveGame handles it
      try {
        const back = await casino.recoverStranded(u);
        if (back > 0) {
          n += 1;
          console.log(`casino: ${(back / 100).toFixed(2)} € de uma rodada falhada devolvidos à carteira do utilizador ${userId}`);
          notifyPhone(userId, { title: 'Saldo devolvido', body: `Devolvemos ${(back / 100).toFixed(2)} € de uma rodada do casino que falhou.`, url: '/#/perfil/dinheiro' });
        }
        // Free Spins played on Palace: reconcile an abandoned grant too, so its winnings (and any round
        // that crashed mid-spin and settled afterwards) reach the player. Never force-closes a grant that
        // still has spins left — settlePalaceSpins only finalizes one that is genuinely done.
        const grant = activeSpinsOf(userId);
        if (grant) await settlePalaceSpins(grant).catch(() => {});
      } catch (err) { console.warn(`casino: recuperar saldo preso do utilizador ${userId}: ${err.message}`); }
      w.tries += 1;
      w.nextAt = now + Math.min(20, 2 ** w.tries) * 60_000; // 2, 4, 8, 16, 20… minutes
    }
    return n;
  }
  app.locals.recoverStrandedCasino = recoverStrandedCasino;
  app.locals.watchStranded = watchStranded;

  // ---------- events ----------


  /**
   * Events with their match-result (1X2) selections — what lists and cards show. With
   * `allMarkets`, also every market grouped for the match page.
   */
  const TENNIS_NAMES = {
    '1x2': 'Vencedor do encontro', ou: 'Total de sets', hcp: 'Handicap de sets',
    pw: 'Vencedor do set', pou: 'Total de jogos', phcp: 'Handicap de jogos', poe: 'Jogos par / ímpar',
  };
  const PERIOD_NAMES = { pw: 'Resultado', pou: 'Total de golos', phcp: 'Handicap', poe: 'Par / ímpar', pbtts: 'Ambas as equipas marcam' };
  const periodLabel = (sport, n) => (sport === 'tenis' ? `${n}.º set` : sport === 'futebol' ? `${n}.ª parte` : `${n}.º período`);
  // Market titles per sport ("Vencedor do encontro" in tennis, regulation time in ice hockey…).
  const marketName = (sport, m) => {
    if (sport === 'tenis' && TENNIS_NAMES[m]) return TENNIS_NAMES[m];
    return SPORT_SPECS[sport]?.marketName?.[m] || PERIOD_NAMES[m] || MARKETS[m].name;
  };

  // Markets the operator hid, per sport (admin → Catálogo de mercados): 'x:<provider id>' or ours ('ml', '1x2'…).
  const visits = createVisits(db);
  const hiddenMarkets = () => getSetting(db, 'markets.hidden', {}) || {};
  const marketKeyOf = (s) => (s.market === 'x' ? `x:${splitSpecial(s.code)?.id}` : s.market);
  const isHidden = (hidden, sport, s) => !!hidden[sport]?.includes(marketKeyOf(s));

  // No winner of ours (a sport whose market names we do not know): the cards show the provider's own
  // match winner instead — home / away ("2 vias"), or 1 / X / 2 — so the game is not shown without odds.
  const WINNER_GROUP = /(vencedor|resultado|winner|result|1x2|2 vias|moneyline)/i;
  const NOT_WHOLE_MATCH = /(parte|tempo|\bset\b|quarto|per[ií]odo|entrada|inning|half|quarter|period|\btotal\b|handicap|\bmais\b|\bmenos\b|\bover\b|\bunder\b|\bpar\b|[ií]mpar|exato|correct|dupla|double|empate anula|draw no bet|\d\s*[.ºª])/i;
  const WHOLE_NOTE = /\s*\((incl[^)]*|including[^)]*|prolongamento|overtime|ot|entradas? extras?|extra innings|super over)\)/gi;
  const teamKey = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  function providerWinner(rows, e = {}) {
    const groups = new Map();
    for (const s of rows) {
      const sp = s.market === 'x' ? splitSpecial(s.code) : null;
      if (!sp) continue;
      // "1" / "2" / "X", or the team's own name.
      const label = teamKey(sp.label);
      const short = { 1: '1', 2: '2', x: 'X' }[sp.label.trim().toLowerCase()] || (label && label === teamKey(e.home) ? '1' : label && label === teamKey(e.away) ? '2' : null);
      const group = sp.group.replace(WHOLE_NOTE, '');
      if (!short || !WINNER_GROUP.test(group) || NOT_WHOLE_MATCH.test(group)) continue;
      if (!groups.has(sp.id)) groups.set(sp.id, []);
      groups.get(sp.id).push({ ...s, short });
    }
    const full = [...groups.values()].filter((g) => g.some((s) => s.short === '1') && g.some((s) => s.short === '2'));
    // Home / away first (most of these sports have no draw), then a 1 / X / 2.
    const pick = full.find((g) => !g.some((s) => s.short === 'X')) || full[0] || [];
    return pick.sort((a, b) => '1X2'.indexOf(a.short) - '1X2'.indexOf(b.short));
  }

  // Leagues the operator switched off in the admin (by normalized name). Hidden from the whole site at
  // once, reversibly (nothing is deleted — switching a league back on brings its games straight back).
  const blockedLeagues = () => { const s = getSetting(db, 'leagues.blocked', null); return new Set(Array.isArray(s) ? s.map(leagueKey) : []); };
  // Switched on at the operator's request (Dec 2026): snooker's World Shoot-Out and rugby's Champions Cup
  // and Pro D2, should they be on the blocked list. Once.
  if (!getSetting(db, 'leagues.unblocked.2026-12', false)) {
    const list = getSetting(db, 'leagues.blocked', null);
    if (Array.isArray(list)) setSetting(db, 'leagues.blocked', list.filter((n) => !/snooker|championscup|prod2/.test(leagueKey(n))));
    setSetting(db, 'leagues.unblocked.2026-12', true);
  }
  // Hide games whose team names arrive untranslated — in a non-Latin script (Chinese, Japanese, Korean,
  // Cyrillic, Arabic, Hebrew, Thai…). A Portuguese player can't read them, so they are blocked from the
  // board automatically. On by default; the admin can turn it off with the setting events.hideForeign=false.
  const FOREIGN_NAME_RE = /[Ѐ-ӿ֐-׿؀-ۿ฀-๿぀-ヿ㐀-䶿一-鿿가-힯]/;
  const hideForeign = () => getSetting(db, 'events.hideForeign', true) !== false;
  const foreignName = (e) => FOREIGN_NAME_RE.test(e.home || '') || FOREIGN_NAME_RE.test(e.away || '');

  // The SportScore court (tennis / cricket mini-field): with BETBY as the main source it is off (the
  // mini-field is BETBY's); with WinHouse it works as before. The setting court.sportscore (true / false)
  // forces it either way. Never on a BETBY game.
  const courtOn = (e) => {
    if (e?.source === 'betby') return false;
    const forced = getSetting(db, 'court.sportscore', null);
    const on = forced === true || forced === false ? forced : primarySource(db) !== 'betby';
    return on && theSportsCourt.covers(e);
  };
  // The games the lists show: with BETBY as the main source only BETBY's (and the operator's own), every
  // other feed (WinHouse, the Bzzoiro tennis / basketball / hockey…) left out; otherwise all but BETBY's.
  // Built from constants only (no player input), so it is inlined in the SQL.
  // Which provider draws a BETBY mini-field (statscore, betgenius, oddin…): each has its own layout and height.
  const trackerProvider = (url) => {
    try {
      const u = new URL(String(url || ''));
      const p = u.searchParams.get('providers');
      if (p) { const id = String(JSON.parse(p)?.id || '').toLowerCase(); if (/^[a-z0-9_-]{2,20}$/.test(id)) return id; }
      const host = u.hostname.toLowerCase().split('.');
      return host.length >= 2 ? host[host.length - 2].replace(/[^a-z0-9_-]/g, '').slice(0, 20) : null;
    } catch { return null; }
  };
  const SIZE_KEY = /^([a-z]+)@([a-z0-9_-]{2,20})$/;
  const betbySizeMode = () => (getSetting(db, 'betby.sizeMode', 'admin') === 'auto' ? 'auto' : 'admin');
  const betbySizes = () => { const v = getSetting(db, 'betby.sizes', null); return { ...BETBY_SIZES, ...(v && typeof v === 'object' ? v : {}) }; };
  const shownSql = (alias = '') => (primarySource(db) === 'betby' ? `${alias}source IN ('betby', 'manual')` : `${alias}source <> 'betby'`);
  // BETBY games show the same team badges as WinHouse: WinHouse's badge for the team, found through the paired
  // game (betby_links), the names the pairing learned (betby_names) or the same name. Rebuilt every 10 minutes.
  const BADGE_CHARS = { 'ł': 'l', 'ø': 'o', 'đ': 'd', 'ß': 'ss', 'æ': 'ae', 'œ': 'oe', 'ı': 'i', 'þ': 'th' };
  const badgeKey = (s) => String(s || '').toLowerCase().replace(/[łøđßæœıþ]/g, (c) => BADGE_CHARS[c]).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '');
  let whBadges = { at: 0, map: new Map() };
  function winhouseBadge(sport, name) {
    if (Date.now() - whBadges.at > 10 * 60_000) {
      const map = new Map();
      const ok = (u) => typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u);
      try {
        const since = new Date(Date.now() - 90 * 86_400_000).toISOString();
        for (const r of db.prepare(`SELECT sport, home, away, home_team_ext AS hx, away_team_ext AS ax FROM events
          WHERE source = 'winhouse' AND start_time >= ? ORDER BY start_time ASC`).all(since)) {
          if (ok(r.hx)) map.set(`${r.sport}|${badgeKey(r.home)}`, r.hx);
          if (ok(r.ax)) map.set(`${r.sport}|${badgeKey(r.away)}`, r.ax);
        }
        for (const r of db.prepare('SELECT sport, ours, theirs FROM betby_names').all()) {
          const u = map.get(`${r.sport}|${badgeKey(r.ours)}`);
          const k = `${r.sport}|${badgeKey(r.theirs)}`;
          if (u && !map.has(k)) map.set(k, u);
        }
        for (const r of db.prepare(`SELECT b.sport, b.home AS bh, b.away AS ba, w.home_team_ext AS hx, w.away_team_ext AS ax, l.swapped
          FROM betby_links l JOIN events w ON w.id = l.event_id JOIN events b ON b.source = 'betby' AND b.external_id = l.betby_id`).all()) {
          const [h, a] = r.swapped ? [r.ax, r.hx] : [r.hx, r.ax];
          if (ok(h)) map.set(`${r.sport}|${badgeKey(r.bh)}`, h);
          if (ok(a)) map.set(`${r.sport}|${badgeKey(r.ba)}`, a);
        }
      } catch { /* keep the last map */ }
      whBadges = { at: Date.now(), map: map.size ? map : whBadges.map };
    }
    return whBadges.map.get(`${sport}|${badgeKey(name)}`) || null;
  }
  function loadEvents(where, params = [], order = 'e.start_time ASC', limit = 300, { allMarkets = false } = {}) {
    const all = db.prepare(`SELECT e.* FROM events e WHERE (${where}) AND ${shownSql('e.')} ORDER BY ${order} LIMIT ${limit}`).all(...params);
    const bl = blockedLeagues();
    const hf = hideForeign();
    const kept = all.filter((e) => (!bl.size || !bl.has(leagueKey(e.competition))) && !(hf && foreignName(e)) && !betbyFeed?.hides?.(e));
    // Collapse the same fixture showing twice — a stale duplicate row (e.g. still "Intervalo") alongside the
    // current one (e.g. "89'"), or a pre-match row beside its live twin. Two rows are the same fixture when
    // the sport, league and both team names match AND the kick-offs are within the twin window (3 h); a game
    // on another day with the same name is a different fixture and stays. We keep the most live, most recently
    // updated row of each so a game never appears twice in a list.
    const TWIN_MS = 3 * 3_600_000;
    const fixName = (e) => `${e.sport}|${leagueKey(e.competition)}|${teamKey(e.home)}|${teamKey(e.away)}`;
    const rank = (e) => (e.status === 'live' ? 2 : e.status === 'scheduled' ? 1 : 0);
    const better = (e, cur) => rank(e) > rank(cur) || (rank(e) === rank(cur) && String(e.updated_at || '') > String(cur.updated_at || ''));
    const byName = new Map();
    for (const e of kept) { const k = fixName(e); const g = byName.get(k); if (g) g.push(e); else byName.set(k, [e]); }
    const drop = new Set(); // ids of the losing twin in each duplicate pair
    for (const list of byName.values()) {
      if (list.length < 2) continue;
      list.sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time));
      for (let i = 0; i < list.length;) {
        let j = i, best = list[i];
        while (j + 1 < list.length && Math.abs(Date.parse(list[j + 1].start_time) - Date.parse(list[i].start_time)) <= TWIN_MS) {
          j++; if (better(list[j], best)) best = list[j];
        }
        for (let k = i; k <= j; k++) if (list[k] !== best) drop.add(list[k].id);
        i = j + 1;
      }
    }
    const events = drop.size ? kept.filter((e) => !drop.has(e.id)) : kept;
    if (!events.length) return [];
    const ids = events.map((e) => e.id);
    const inIds = ids.map(() => '?').join(',');
    const byEvent = new Map(ids.map((id) => [id, []]));
    // The lists need only the main market of each game and how many others are open: reading every
    // open price of every game (hundreds each from BETBY) would hold the server up. The other markets
    // come as one row per market (its first selection, flagged `stub`), enough to count and hide them;
    // a game with no main market gets all its provider prices (its winner is read from them).
    const known = new Map(allMarkets ? [] : events.filter((e) => e.source === 'betby').map((e) => [e.id, betbyFeed?.marketCount?.(e.id)]).filter(([, n]) => n !== undefined));
    const countIds = ids.filter((id) => !known.has(id));
    const sels = allMarkets
      ? db.prepare(`SELECT id, event_id, market, code, odds_x100, active, src FROM selections WHERE event_id IN (${inIds})`).all(...ids)
      : [
        ...db.prepare(`SELECT id, event_id, market, code, odds_x100, active, src FROM selections WHERE event_id IN (${inIds}) AND market IN ('1x2', 'ml')`).all(...ids),
        // (BETBY's games: their count comes from the importer, which already has it.)
        ...(countIds.length ? db.prepare(`SELECT MIN(id) AS id, event_id, market, MIN(code) AS code, 0 AS odds_x100, 1 AS active, NULL AS src, 1 AS stub FROM selections
            WHERE event_id IN (${countIds.map(() => '?').join(',')}) AND active = 1 AND market NOT IN ('1x2', 'ml')
            GROUP BY event_id, market, CASE WHEN market = 'x' THEN substr(code, 1, instr(code, '~') - 1) ELSE '' END`).all(...countIds) : []),
      ];
    for (const s of sels) byEvent.get(s.event_id).push(s);
    if (!allMarkets) {
      const noMain = ids.filter((id) => !byEvent.get(id).some((s) => s.market === '1x2' || s.market === 'ml'));
      if (noMain.length) {
        for (const id of noMain) byEvent.set(id, byEvent.get(id).filter((s) => s.market !== 'x'));
        const xs = db.prepare(`SELECT id, event_id, market, code, odds_x100, active, src FROM selections WHERE event_id IN (${noMain.map(() => '?').join(',')}) AND market = 'x' AND active = 1`).all(...noMain);
        for (const s of xs) byEvent.get(s.event_id).push(s);
      }
    }
    const hidden = hiddenMarkets();
    const plFresh = (e) => e.pl_live_at && Date.now() - new Date(e.pl_live_at).getTime() <= config.liveOddsMaxAgeSeconds * 1000;
    return events.map((raw) => {
      // National teams (Nations League, qualifiers…): their names shown in Portuguese, with the flag.
      const nat = nationalSides(raw.home, raw.away);
      const e = nat ? { ...raw, home: nat.home.pt, away: nat.away.pt } : raw;
      // In play a PropLine price shows only while its live confirmation is recent.
      const bbLive = e.status === 'live' && e.source === 'winhouse' ? betbyLink?.liveOf?.(e.id) : null;
      const gone = e.source === 'betby' && e.status === 'live' ? betbyFeed?.goneOf?.(e.id) : null;
      const rows = byEvent.get(e.id).filter((s) => !isHidden(hidden, e.sport, s) && !gone?.has(`${s.market}|${s.code}`)).map((s) => (s.src === 'pl' && e.status === 'live' && !plFresh(e) ? { ...s, active: 0 } : s));
      // Main market on the cards: 1X2, or the match winner in sports without a draw.
      const main = rows.some((s) => s.market === '1x2') || !rows.some((s) => s.market === 'ml') ? '1x2' : 'ml';
      const pub = (s) => ({ id: s.id, market: s.market, code: s.code, label: selectionLabel(s.market, s.code, e.home, e.away), odds: s.odds_x100 / 100, active: !!s.active });
      // Football badges come from the GOAL API (kept by its syncBadges); the other sports from API-Football.
      const gBadge = e.sport === 'futebol' ? goalApi?.badge(e) : null;
      const bbHome = e.source === 'betby' ? winhouseBadge(e.sport, e.home) : null;
      const bbAway = e.source === 'betby' ? winhouseBadge(e.sport, e.away) : null;
      const out = {
        id: e.id, sport: e.sport, competition: e.competition, home: e.home, away: e.away,
        // The names shown on screen when long ("Sporting Clube de Portugal" → "Sporting CP"): null, the full one.
        homeShort: nat ? null : shortTeam(e.home, e.sport), awayShort: nat ? null : shortTeam(e.away, e.sport),
        homeFlag: nat?.home.flag || null, awayFlag: nat?.away.flag || null,
        startTime: e.start_time, status: e.status, homeScore: e.home_score, awayScore: e.away_score,
        // A watched WinHouse match: the tracker knows the period ("Intervalo", "45+2'"), the live list does not.
        // Never ahead of the time since the kick-off shown (WinHouse can start counting early).
        // A WinHouse game paired with BETBY: in an extra-time break or a penalty shootout, BETBY's state
        // ("Pénaltis 4-3"), which WinHouse does not send.
        clock: e.status === 'live' ? (bbLive?.clock || cappedClock(e.sport, (e.source === 'winhouse' && winhouseTracker?.clockOf?.(e.id)) || e.clock, e.start_time)) : e.clock, result: e.result, featured: !!e.featured, source: e.source,
        shootout: bbLive?.shootout || null,
        selections: rows.some((s) => s.market === main)
          ? rows.filter((s) => s.market === main).sort((a, b) => codeRank(main, a.code) - codeRank(main, b.code)).map(pub)
          : providerWinner(rows, e).map((s) => ({ ...pub(s), code: s.short })),
        marketCount: known.get(e.id) ?? new Set(rows.filter((s) => s.active && s.market !== main).map((s) => (s.market === 'x' ? `x${splitSpecial(s.code)?.id}` : s.market))).size,
        // WinHouse's own badge first; then, for FOOTBALL the GOAL API badge, for the OTHER sports the
        // API-Football one. A team no source has shows just its name.
        homeLogo: nat ? null : teamLogo(e.source, e.home_team_ext) || bbHome || (e.sport === 'futebol' ? gBadge?.home : teamLogos?.get(e.sport, e.home)?.logo) || null,
        awayLogo: nat ? null : teamLogo(e.source, e.away_team_ext) || bbAway || (e.sport === 'futebol' ? gBadge?.away : teamLogos?.get(e.sport, e.away)?.logo) || null,
        // The found badge, to show should the feed's own not load (GOAL API for football, API-Football otherwise).
        homeLogoAlt: !nat && (teamLogo(e.source, e.home_team_ext) || bbHome) ? (e.sport === 'futebol' ? gBadge?.home || null : teamLogos?.get(e.sport, e.home)?.logo || null) : null,
        awayLogoAlt: !nat && (teamLogo(e.source, e.away_team_ext) || bbAway) ? (e.sport === 'futebol' ? gBadge?.away || null : teamLogos?.get(e.sport, e.away)?.logo || null) : null,
        // The house's kit first (server/kits.js: stripes, sleeves), else the badge provider's colours.
        homeKit: houseKit(e.sport, raw.home) || teamLogos?.get(e.sport, raw.home)?.colors || null,
        awayKit: houseKit(e.sport, raw.away) || teamLogos?.get(e.sport, raw.away)?.colors || null,
        homeKitImg: nat ? null : teamLogos?.get(e.sport, e.home)?.kit || null, awayKitImg: nat ? null : teamLogos?.get(e.sport, e.away)?.kit || null,
        leagueLogo: leagueLogo(e.source, e.league_ext),
        homeCountry: e.home_country || null, awayCountry: e.away_country || null,
        tier: leagueTier(e.sport, e.competition),
        // A big club plays (Real Madrid, Manchester City, Benfica…): first on the live page.
        bigTeam: isBigTeam(e.home) || isBigTeam(e.away),
        // Early Win (2 goals ahead = paid now) on this game's 1X2, while the campaign is on: its own prices,
        // lower than the 1X2's (earlywin.js earlyOddsOf), or null.
        earlyOdds: (() => {
          const goals = earlyWinOn();
          if (!goals || !earlyWinGame({ sport: e.sport, competition: e.competition, home: raw.home ?? e.home, away: raw.away ?? e.away, status: e.status })) return null;
          const o = earlyOddsOf(rows, goals);
          return o ? { 1: o[1] / 100, 2: o[2] / 100 } : null;
        })(),
        tennis: e.sport === 'tenis' && e.status === 'live' ? parseJson(e.live_detail) : null,
        // Red cards of each side in play (none: null).
        redCards: e.status === 'live' && (e.red_home || e.red_away) ? { home: e.red_home || 0, away: e.red_away || 0 } : null,
        liveTracker: e.status === 'live' && (e.source === 'bzzoiro' || (e.source === 'winhouse' && e.sport === 'futebol' && !!winhouseTracker?.enabled)),
        // A live court (tennis / cricket) is available for this game (TheSports / SportScore).
        court: courtOn(e),
        // Live video on WinHouse for this game (the TV filter and the play button).
        stream: e.status === 'live' && e.source === 'winhouse' && !!winhouseFeed?.streamOf?.(e.external_id).has,
        // A live BETBY game: its mini-field (BETBY's tracker page, every sport it covers), or null.
        betbyTracker: e.status === 'live' && e.source === 'betby' ? betbyFeed?.trackerOf?.(e.external_id) || null : null,
        // A competition's winner (Formula 1, the World Cup…): a title and the field, no two sides.
        outright: !e.away,
      };
      if (allMarkets) {
        const block = (m, list, suffix = '') => ({
          market: m, name: marketName(e.sport, m) + suffix,
          selections: list.sort((a, b) => codeRank(m, a.code) - codeRank(m, b.code)).map(pub),
        });
        const full = MARKET_ORDER.filter((m) => !PERIOD_MARKETS.has(m) && m !== 'x')
          .map((m) => block(m, rows.filter((s) => s.market === m)));
        // Every other provider market: one block each, in the provider's order (settled by the operator).
        const specials = new Map();
        for (const s of rows.filter((r) => r.market === 'x').sort((a, b) => a.id - b.id)) {
          const sp = splitSpecial(s.code);
          if (!sp) continue;
          // BETBY names each set / half / line of one market apart ("1.º set - vencedor"): a block each.
          const key = e.source === 'betby' ? `${sp.id}|${sp.group}` : sp.id;
          if (!specials.has(key)) specials.set(key, { market: 'x', name: sp.group, selections: [] });
          specials.get(key).selections.push(pub(s));
        }
        // Period markets: one block per set / half, after the full-match ones.
        const periods = [...new Set(rows.filter((s) => PERIOD_MARKETS.has(s.market)).map((s) => splitPeriod(s.code)?.period).filter(Boolean))].sort();
        const perPeriod = periods.flatMap((n) => MARKET_ORDER.filter((m) => PERIOD_MARKETS.has(m))
          .map((m) => block(m, rows.filter((s) => s.market === m && splitPeriod(s.code)?.period === n), ` — ${periodLabel(e.sport, n)}`)));
        out.markets = [...full, ...perPeriod, ...specials.values()].filter((m) => m.selections.length);
      }
      return out;
    });
  }

  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  // Site visits (admin → Painel): a page shown on the public site, or its heartbeat. Administrators
  // browsing the site are not counted (and the admin panel never sends any).
  // What the BETBY mini-field page posts to us (its height, if it sends one): the last 20, for the admin.
  const trackerMsgs = [];
  let trackerMsgMinute = { at: 0, n: 0 };
  // The height BETBY's mini-field reported, per sport + provider (with the width it was at): new players' first
  // view opens at that size. Kept in the database; a few writes a minute at most.
  const learnedHeights = () => { const v = getSetting(db, 'betby.heights', null); return v && typeof v === 'object' ? v : {}; };
  let heightWrites = { at: 0, n: 0 };
  app.post('/api/betby-tracker-height', (req, res) => {
    const t = Date.now();
    if (t - heightWrites.at > 60_000) heightWrites = { at: t, n: 0 };
    const key = String(req.body?.key || '');
    const w = Number(req.body?.w); const h = Number(req.body?.h);
    if (++heightWrites.n <= 10 && /^[a-z]{2,20}@[a-z0-9_-]{2,20}$/.test(key) && w >= 200 && w <= 2000 && h > 150 && h < 2400) {
      const all = learnedHeights();
      all[key] = { w: Math.round(w), h: Math.round(h), at: new Date(t).toISOString() };
      if (Object.keys(all).length <= 200) setSetting(db, 'betby.heights', all);
    }
    res.status(204).end();
  });
  app.post('/api/betby-tracker-msg', (req, res) => {
    const t = Date.now();
    if (t - trackerMsgMinute.at > 60_000) trackerMsgMinute = { at: t, n: 0 };
    if (++trackerMsgMinute.n <= 30) {
      const h = Number(req.body?.height);
      trackerMsgs.push({ at: new Date(t).toISOString(), sport: str(req.body?.sport, 20), height: Number.isFinite(h) && h > 0 ? Math.round(h) : null, sample: str(req.body?.sample, 300) });
      if (trackerMsgs.length > 20) trackerMsgs.shift();
    }
    res.status(204).end();
  });

  app.post('/api/visit', (req, res) => {
    if (req.user?.role !== 'admin') {
      visits.hit({ visitor: req.body?.v, page: req.body?.p, view: req.body?.view === true, userId: req.user?.id || null });
    }
    res.status(204).end();
  });

  // Maintenance screen, switched in the admin (e.g. while WinHouse is down): the whole site, or only
  // sports (the casino stays open). Meanwhile bets and cash-out are refused, and casino games too
  // for the whole site. Admins are never held back.
  const maintenance = () => {
    const m = getSetting(db, 'maintenance', null) || {};
    return { on: !!m.on, scope: m.scope === 'all' ? 'all' : 'sports', message: String(m.message || '').slice(0, 300), since: m.since || null };
  };
  const maintenanceGuard = (casino = false) => (req, _res, next) => {
    const m = maintenance();
    if (m.on && req.user?.role !== 'admin' && (!casino || m.scope === 'all')) return next(new HttpError(503, 'Estamos em manutenção. Brevemente disponível.'));
    next();
  };

  /** Casino card size set in the admin: height (% of the width), how the cover fits, games per row. */
  const CARD_FITS = ['fill', 'cover', 'contain'];
  const casinoCards = () => {
    const c = getSetting(db, 'casino.cards', null) || {};
    const height = Math.round(Number(c.height));
    const cols = Math.round(Number(c.cols));
    // Brightness, contrast and colour in % (100: the picture as it comes), sharpness 0–3 (0: off).
    const pct = (v, lo, hi) => { const n = Math.round(Number(v)); return n >= lo && n <= hi ? n : 100; };
    const sharp = Math.round(Number(c.sharp));
    // The cards' width (% of the normal one) and the home page's casino circles (their size in px).
    const width = Math.round(Number(c.width));
    const ring = Math.round(Number(c.ring));
    return {
      width: width >= 60 && width <= 160 ? width : 100,
      ring: ring >= 70 && ring <= 180 ? ring : 120,
      height: height >= 100 && height <= 200 ? height : 133,
      fit: CARD_FITS.includes(c.fit) ? c.fit : 'fill',
      cols: cols >= 3 && cols <= 8 ? cols : 0,
      bright: pct(c.bright, 50, 150), contrast: pct(c.contrast, 50, 150), sat: pct(c.sat, 50, 200),
      sharp: sharp >= 0 && sharp <= 3 ? sharp : 0,
    };
  };

  /** Per-game picture fixes (admin): a cover's height stretch (100–300 %) and shift (−40…40 %), by image URL. */
  const casinoArt = () => {
    const list = getSetting(db, 'casino.artFix', []);
    return (Array.isArray(list) ? list : []).filter((a) => a && typeof a.image === 'string' && /^https:\/\//.test(a.image)).map((a) => ({
      image: a.image, name: String(a.name || '').slice(0, 120),
      zy: Math.min(300, Math.max(100, Math.round(Number(a.zy)) || 100)), oy: Math.min(40, Math.max(-40, Math.round(Number(a.oy)) || 0)),
    }));
  };

  app.get('/api/config', (_req, res) => {
    const { limits } = config;
    const m = maintenance();
    res.json({
      paymentsMode: config.paymentsMode,
      // The deposit methods offered, in order: MB WAY, Multibanco (Eupago / Stripe / demo), then Apple Pay
      // and Google Pay (Revolut's checkout page), then card. A method is listed only when it can be paid.
      payMethods: config.paymentsMode === 'disabled' ? [] : [
        ...((eupago || config.paymentsMode === 'demo' || (config.paymentsMode === 'stripe' && stripe)) ? ['mbway', 'multibanco'] : []),
        ...(revolutPay ? ['applepay', 'googlepay'] : []),
        'cartao',
      ],
      // Shown as "Indisponível" and not clickable (PAY_METHODS_OFF).
      payMethodsOff: config.payMethodsOff,
      // Card, Apple Pay and Google Pay paid inside our page (Revolut's widget), with the public key.
      revolut: revolutPay?.publicKey ? { mode: revolutPay.widgetMode, publicKey: revolutPay.publicKey } : null,
      minStake: cents(limits.minStakeCents), maxStake: cents(limits.maxStakeCents),
      maxPayout: cents(limits.maxPayoutCents), minDeposit: cents(limits.minDepositCents),
      maxDeposit: cents(limits.maxDepositCents), minWithdraw: cents(limits.minWithdrawCents), instantWithdraw: cents(limits.instantWithdrawCents),
      liveOddsMaxAge: config.liveOddsMaxAgeSeconds, builderFactor: config.builderFactor, playerBuilderFactor: config.playerBuilderFactor,
      // The multiple boost the slip shows (null while the campaign is off).
      accaBoost: (() => { const c = promoConfig(db).accaBoost; return campaignOpen(c) ? { tiers: c.tiers, minOdds: c.minOdds, maxBoost: c.maxBoost } : null; })(),
      earlyPayout: (() => { const c = promoConfig(db).earlyPayout; return campaignOpen(c) ? { goals: c.goals } : null; })(),
      // The 100% welcome bonus on the 1st deposit (off: the deposit form offers the free bet there instead).
      welcomeBonus: campaignOpen(promoConfig(db).welcome),
      supportEmail: config.supportEmail || undefined, supportPhone: config.supportPhone || undefined,
      sports: SPORTS, version: APP_VERSION,
      // Trial video source for live football (RapidAPI): the match page asks /api/live2/:id.
      rapidStream: !!rapidStream?.enabled,
      rapidKey: !!rapidStream,
      maintenance: m.on ? { scope: m.scope, message: m.message, since: m.since } : null,
      // WinHouse is down: the live page says why it has no games.
      liveDown: !!winhouseFeed?.liveDown?.(),
      // Covers over some Pragmatic games (the "buy free spins" panel): off, admins only (trial) or everyone.
      casinoSkins: getSetting(db, 'casino.skins', 'off'),
      skins: getSetting(db, 'casino.skins', 'off') === 'off' ? [] : skins.live(),
      // The size of the casino cards (admin, Casino tab).
      casinoCards: casinoCards(),
      // Games whose cover the admin stretched or moved (Casino → Tamanho dos jogos → Ajustar um jogo).
      casinoArt: casinoArt().map(({ image, zy, oy }) => ({ image, zy, oy })),
      // The BETBY mini-field: the tracker page's origin (its height messages) and each sport's height (% of
      // the plain formula; a flat court like tennis needs less).
      betbyTracker: betbyFeed?.on ? { origin: (() => { try { return new URL(config.betby.tracker).origin; } catch { return null; } })(), sizes: betbySizes(), sizeMode: betbySizeMode(), learned: Object.fromEntries(Object.entries(getSetting(db, 'betby.heights', null) || {}).map(([k, v]) => [k, { w: v.w, h: v.h }])) } : null,
    });
  });

  // A live game the feed no longer lists (WinHouse ended it) leaves the site within a minute, while
  // it waits to be settled (automatically, or by the operator in Liquidação). Its own page stays.
  // A WinHouse game in play that no live read has confirmed for a while (WinHouse down) is not shown
  // either: its clock and score would be frozen. It comes back with the next good read.
  const NOT_GONE = `NOT (e.status = 'live' AND ((e.wh_missing_since IS NOT NULL AND e.wh_missing_since < ?)
    OR (e.source = 'winhouse' AND e.wh_seen_at IS NOT NULL AND e.wh_seen_at < ?)))`;
  // A live match gone from the book's list leaves the board 20 s later (one missed read is tolerated).
  const goneBefore = () => new Date(Date.now() - 20_000).toISOString();
  const unseenBefore = () => new Date(Date.now() - 150_000).toISOString();

  // Early Win campaign on: its goals, or 0 (read at most every 10 s: the board maps many games).
  let earlyWinAt = 0; let earlyWinVal = 0;
  const earlyWinOn = () => {
    if (Date.now() - earlyWinAt > 10_000) { earlyWinAt = Date.now(); const c = promoConfig(db).earlyPayout; earlyWinVal = campaignOpen(c) ? c.goals : 0; }
    return earlyWinVal;
  };
  // How far ahead future games are imported and shown (admin setting; WINHOUSE_FUTURE_DAYS by default).
  // With BETBY as the main source: 180 days (its games come that far ahead).
  const futureDays = () => (primarySource(db) === 'betby' ? 180 : Math.min(180, Math.max(0, Number(getSetting(db, 'winhouse.futureDays', config.winhouse.futureDays)) || 0)));
  const horizonMs = (min) => Math.max(min, futureDays()) * 86_400_000;

  // Ready-made bets for the sports page: bet builders and four-leg multiples (featured.js).
  const featured = createFeatured(db, {
    // Fewer than six builder cards: the candidate games' pages are read now (their goal totals etc.).
    prefetch: winhouseFeed?.readPageNow ? (ids) => { for (const id of ids) winhouseFeed.readPageNow(id).catch(() => {}); } : null,
    shownSql: () => shownSql(),
  });
  app.get('/api/featured', (_req, res) => res.json(featured.get()));

  // The VIP programme (vip.js): the tiers for everyone; the player's level, progress and rewards when signed in.
  const vipOut = (st) => ({
    xp: st.xp, progress: st.progress, toNext: st.toNext,
    level: { i: st.level.i, name: st.level.name, tier: st.level.tier, tierName: st.level.tierName, pct: st.level.pct, rakeback: st.level.rakeback },
    next: st.next && { i: st.next.i, name: st.next.name, tier: st.next.tier, xp: st.next.xp, pct: st.next.pct },
    levelUps: st.levelUps.map((l) => ({ level: l.level, amount: cents(l.cents) })), levelUpAmount: cents(st.levelUpCents),
    instant: cents(st.instant.cents), daily: { amount: cents(st.daily.cents), taken: st.daily.taken, until: st.daily.until },
    paid: cents(st.paidCents), config: st.config,
  });
  app.get('/api/vip', (req, res) => {
    const tiers = VIP_TIERS.map((t) => ({ key: t.key, name: t.name, rakeback: t.rakeback, xp: t.levels[0][0], pct: t.levels[0][1] }));
    const levels = VIP_LEVELS.map((l) => ({ i: l.i, name: l.name, tier: l.tier, roman: l.roman, xp: l.xp, pct: l.pct }));
    res.json({ tiers, levels, me: req.user ? vipOut(vipState(db, req.user)) : null });
  });
  // "Apostas da comunidade": the latest big bets and big wins (last 48 h), names masked, so a player can see
  // what others play and copy the picks still open. No ids of players or tickets leave the server.
  const FEED_MIN_STAKE = 1000; const FEED_MIN_WIN = 5000;
  let feedCache = { at: 0, list: [] };
  app.get('/api/bets-feed', (_req, res) => {
    if (Date.now() - feedCache.at < 20_000) return res.json({ bets: feedCache.list });
    const since = new Date(Date.now() - 48 * 3_600_000).toISOString();
    const bets = db.prepare(`SELECT b.id, b.type, b.stake_cents, b.total_odds, b.potential_cents, b.status, b.payout_cents, b.created_at, u.name
      FROM bets b JOIN users u ON u.id = b.user_id
      WHERE b.created_at >= ? AND u.role <> 'admin' AND u.banned_at IS NULL AND b.status <> 'cashout'
        AND (b.stake_cents >= ? OR (b.status = 'won' AND b.payout_cents >= ?))
      ORDER BY b.created_at DESC LIMIT 20`).all(since, FEED_MIN_STAKE, FEED_MIN_WIN);
    const legsOf = db.prepare(`SELECT l.market, l.code, l.odds_x100, l.status, l.selection_id, e.id AS event_id, e.sport, e.home, e.away, e.status AS event_status,
        s.active AS sel_active, s.odds_x100 AS now_x100
      FROM bet_legs l JOIN events e ON e.id = l.event_id LEFT JOIN selections s ON s.id = l.selection_id WHERE l.bet_id = ? ORDER BY l.id`);
    const players = db.prepare('SELECT player, market_name, odds_x100, status FROM betby_legs WHERE bet_id = ?');
    const list = bets.map((b) => ({
      who: maskName(b.name), type: b.type, stake: cents(b.stake_cents), odds: b.total_odds, potential: cents(b.potential_cents),
      status: b.status, payout: cents(b.payout_cents), at: b.created_at,
      legs: [
        ...legsOf.all(b.id).map((l) => {
          const home = shortTeam(l.home, l.sport) || l.home; const away = shortTeam(l.away, l.sport) || l.away;
          const open = l.event_status !== 'finished' && l.event_status !== 'cancelled' && l.sel_active === 1 && l.status === 'open';
          return { match: `${home} vs ${away}`, sport: l.sport, eventId: l.event_id, market: l.market,
            marketName: l.market === 'x' ? splitSpecial(l.code)?.group || MARKETS.x.name : MARKETS[l.market] ? marketName(l.sport, l.market) : l.market,
            code: l.code, label: selectionLabel(l.market, l.code, home, away), odds: l.odds_x100 / 100, status: l.status,
            // Still open to bet: the selection's id and today's odds, to copy it into the slip.
            copy: open ? { selectionId: l.selection_id, odds: l.now_x100 / 100 } : null };
        }),
        ...players.all(b.id).map((p) => ({ match: '', label: p.player, marketName: p.market_name, odds: p.odds_x100 / 100, status: p.status, copy: null })),
      ],
    }));
    feedCache = { at: Date.now(), list };
    res.json({ bets: list });
  });

  // "Corridas de apostas" (races.js): one race (daily / weekly / monthly) now, names masked.
  app.get('/api/races', (req, res) => {
    const kind = Object.keys(RACES).includes(req.query.kind) ? req.query.kind : 'weekly';
    const cfg = racesConfig(db);
    res.json({ race: raceView(db, kind, req.user), on: Object.fromEntries(Object.keys(RACES).map((k) => [k, cfg[k].length > 0])) });
  });
  app.post('/api/vip/claim', requireUser, maintenanceGuard(), (req, res) => {
    const r = claimVip(db, req.user, String(req.body?.kind || 'all'));
    const u = userById(req.user.id);
    res.json({ paid: cents(r.paidCents), items: r.items.map((x) => ({ kind: x.kind, amount: cents(x.cents) })), balance: cents(u.balance_cents), user: userOut(u), me: vipOut(vipState(db, u)) });
  });

  // "Jogadores em destaque": the most-likely anytime scorers across the next football games, each a
  // single "Marcador" bet (BETBY player markets via the GOAL API bridge). Built in the background and
  // cached, since it reads several events' markets; the card odds are confirmed again when the bet is
  // placed. One entry per player, the shortest odds first (the surest scorers), at most twelve.
  let scorersCache = { at: 0, list: [] };
  let scorersBusy = false;
  async function computeFeaturedScorers() {
    if (!betbyCollector?.on || scorersBusy) return;
    scorersBusy = true;
    try {
      const nameKey = (n) => String(n || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
      const tkn = (s) => new Set(nameKey(s).split(' ').filter((w) => w.length > 2));
      const overlap = (a, b) => { const A = tkn(a); const B = tkn(b); let n = 0; for (const w of A) if (B.has(w)) n += 1; return n; };
      const sideOfTeam = (team, home, away) => { if (!team) return null; const h = overlap(team, home); const a = overlap(team, away); return h > a ? 'home' : a > h ? 'away' : null; };
      // Only the chosen big clubs (server/bigclubs.js): a game counts if one of its teams is on the list.
      // One card per club, tier 1 first (the giants), then tier 2, then the Brazilian sides. Live games
      // stay up; otherwise the games of this day and week. Bounded.
      const rows = db.prepare(`SELECT id, sport, competition, home, away, start_time, status FROM events
        WHERE sport = 'futebol' AND ${shownSql()} AND (status = 'live' OR (status = 'scheduled' AND start_time > ? AND start_time < ?))
        ORDER BY status = 'live' DESC, start_time LIMIT 400`).all(nowIso(), new Date(Date.now() + 7 * 86_400_000).toISOString());
      const evs = rows.map((e) => {
        const homeClub = matchClub(e.home); const awayClub = matchClub(e.away);
        const club = (homeClub && awayClub) ? (homeClub.tier <= awayClub.tier ? homeClub : awayClub) : (homeClub || awayClub);
        return { ...e, live: e.status === 'live', homeClub, awayClub, tier: club ? club.tier : 9 };
      })
        .filter((e) => e.homeClub || e.awayClub)
        .sort((a, b) => Number(b.live) - Number(a.live) || a.tier - b.tier || String(a.start_time).localeCompare(String(b.start_time)))
        .slice(0, 40);
      const out = [];
      let seeded = 0;
      for (const ev of evs) {
        const gf = await goalApi?.link?.(ev).catch(() => null);
        const altNames = gf ? [{ home: gf.home?.name, away: gf.away?.name }] : [];
        // Player photos straight from the club's squad (no need to wait for the lineup) — the same way the
        // team badges come by team. Cached 24 h per team; only the whitelisted club(s) of this game.
        if (gf) {
          if (ev.homeClub && gf.home?.id) await goalApi?.harvestSquad?.(gf.home.id, ev.home).catch(() => {});
          if (ev.awayClub && gf.away?.id) await goalApi?.harvestSquad?.(gf.away.id, ev.away).catch(() => {});
        }
        const m = betbyCollector.matchEvent({ sport: ev.sport, home: ev.home, away: ev.away, start: ev.start_time, altNames });
        if (!m) continue;
        const pm = await betbyCollector.footballPlayerMarkets(m.event).catch(() => []);
        const scorer = pm.find((x) => x.kind === 'anytime_scorer');
        if (!scorer) continue;
        // Close to kick-off / in play the lineup is published: read it once (harvests the players' photos
        // and teams, so the cards get a face, the club badge and the kit colour). Bounded.
        if (seeded < 8 && (ev.live || Date.parse(ev.start_time) - Date.now() < 4 * 3600_000)) { seeded += 1; await goalApi?.lineups?.(ev).catch(() => {}); }
        // In play: who has already scored — their "Marcador" bet is settled, so drop the card (the next
        // player takes its place). A game that has ended is simply not in the pool (only live / upcoming).
        const scored = new Set();
        if (ev.live) {
          const rep = await goalApi?.matchReport?.(ev).catch(() => null);
          for (const p of (rep?.players || [])) if (p.goals > 0 && p.name) scored.add(nameKey(p.name));
        }
        // The whitelisted side(s) of this game — a scorer is attached to the club he plays for.
        const sides = [['home', ev.homeClub], ['away', ev.awayClub]].filter(([, c]) => c);
        for (const o of scorer.outcomes || []) {
          if (!o.name || !(o.odd > 1) || o.blocked) continue;
          if (scored.has(nameKey(o.name))) continue;
          const known = sideOfTeam(goalApi?.playerTeam?.(o.name) || null, ev.home, ev.away); // from a lineup, if seen
          for (const [side, club] of sides) {
            if (known && known !== side) continue; // we know he plays for the other team → not this club's card
            // Lone big club in the game and no lineup yet: only a likely scorer (short odds) is taken, so a
            // non-listed opponent's longshot is never shown under the big club. Two listed clubs: allow both.
            if (!known && sides.length === 1 && o.odd > 4.5) continue;
            const kit = houseKit('futebol', ev[side]);
            out.push({ eventId: ev.id, marketId: scorer.marketId, kind: 'anytime_scorer', player: o.name, odds: o.odd,
              home: ev.home, away: ev.away, competition: ev.competition, startTime: ev.start_time, live: ev.live,
              club: club.key, tier: club.tier, side, kitBody: kit?.[0] || null, kitTrim: kit?.[1] || null,
              photo: goalApi?.playerPhoto?.(o.name) || null });
          }
        }
      }
      // In-play first, then club tier (giants first), then the surest scorer. One card per club and one
      // per player, so each chosen club shows a single scorer and no player is repeated.
      out.sort((a, b) => Number(b.live) - Number(a.live) || a.tier - b.tier || a.odds - b.odds);
      const seenPlayer = new Set(); const seenClub = new Set(); const list = [];
      for (const s of out) {
        const pk = nameKey(s.player);
        if (!pk || seenPlayer.has(pk) || seenClub.has(s.club)) continue;
        seenPlayer.add(pk); seenClub.add(s.club);
        list.push(s);
        if (list.length >= 12) break;
      }
      scorersCache = { at: Date.now(), list };
    } finally { scorersBusy = false; }
  }
  app.locals.computeFeaturedScorers = computeFeaturedScorers;

  // Fill the player-photo cache from games whose lineup is already published (live, or starting soon),
  // so the featured-scorer cards get faces quickly instead of waiting for someone to open each match.
  // goalApi.lineups() harvests the photos; bounded and throttled per game to spare the GOAL API quota.
  const photoSeedAt = new Map();
  async function harvestPlayerPhotos() {
    if (!goalApi?.enabled) return;
    // Games whose lineup is published: live, kicking off within 90 min, or finished in the last 3 h.
    // Fetching those harvests the players' photos; empty fetches far from kick-off are avoided.
    const soon = new Date(Date.now() + 90 * 60_000).toISOString();
    const recent = new Date(Date.now() - 3 * 3600_000).toISOString();
    const rows = db.prepare(`SELECT id, sport, competition, home, away, start_time, status FROM events
      WHERE sport = 'futebol' AND (status = 'live'
        OR (status = 'scheduled' AND start_time > ? AND start_time < ?)
        OR (status = 'finished' AND start_time > ?))
      ORDER BY status = 'live' DESC, start_time LIMIT 80`).all(nowIso(), soon, recent);
    let n = 0;
    for (const ev of rows) {
      if (n >= 12) break;
      if (leagueTier('futebol', ev.competition) > 2) continue;
      if (Date.now() - (photoSeedAt.get(ev.id) || 0) < 20 * 60_000) continue;
      photoSeedAt.set(ev.id, Date.now());
      n += 1;
      await goalApi.lineups(ev).catch(() => {});
    }
    return n;
  }
  app.locals.harvestPlayerPhotos = harvestPlayerPhotos;

  app.get('/api/featured-scorers', (req, res) => {
    // Build it on the first ask (then the timer keeps it warm); serve what we have meanwhile.
    if (!scorersCache.at && !scorersBusy) computeFeaturedScorers().catch(() => {});
    if (req.query.debug) {
      const sample = goalApi?.enabled ? db.prepare("SELECT key FROM goal_cache WHERE key LIKE 'pimg:%' LIMIT 25").all().map((r) => r.key.slice(5)) : [];
      const photos = goalApi?.enabled ? db.prepare("SELECT COUNT(*) AS n FROM goal_cache WHERE key LIKE 'pimg:%'").get().n : 0;
      return res.json({ at: scorersCache.at, total: scorersCache.list.length, comPhoto: scorersCache.list.filter((s) => s.photo).length, cacheFotos: photos,
        jogadores: scorersCache.list.map((s) => ({ nome: s.player, foto: s.photo ? 'sim' : 'não' })), amostraCache: sample });
    }
    res.json({ scorers: scorersCache.list, at: scorersCache.at });
  });
  // "Melhores escolhas" of a football match (picks.js): boosted ready-made builders.
  const matchPicks = createMatchPicks(db);
  app.get('/api/events/:id/picks', wrap(async (req, res) => {
    const id = Number(req.params.id);
    res.json({ picks: matchPicks.forEvent(id, await scorersOf(id)) });
  }));

  // A shared ticket (the Telegram button #/bilhete/1-2-3): its picks with current prices, for the
  // slip; a closed pick or a game already started is left out.
  app.get('/api/slip-legs', (req, res) => {
    const ids = String(req.query.ids || '').split(/[-,]/).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 20);
    const rows = ids.length ? db.prepare(`SELECT s.id, s.market, s.code, s.odds_x100, s.active, e.id AS event_id, e.competition, e.home, e.away, e.start_time, e.status
      FROM selections s JOIN events e ON e.id = s.event_id WHERE s.id IN (${ids.map(() => '?').join(',')})`).all(...ids) : [];
    const open = rows.filter((r) => r.active && r.status === 'scheduled' && new Date(r.start_time).getTime() > Date.now());
    res.json({ legs: open.map((raw) => { const nat = nationalSides(raw.home, raw.away); return nat ? { ...raw, home: nat.home.pt, away: nat.away.pt } : raw; }).map((r) => ({
      selectionId: r.id, eventId: r.event_id, market: r.market, code: r.code, odds: r.odds_x100 / 100, marketName: MARKETS[r.market]?.name || r.market,
      label: selectionLabel(r.market, r.code, r.home, r.away), home: r.home, away: r.away, competition: r.competition,
    })), missing: ids.length - open.length });
  });

  // Countries and leagues of the sidebar, with how many games each has open (in play or within a month).
  const openFixtures = (sport) => {
    const rows = db.prepare(`SELECT e.id, e.sport, e.competition, e.home, e.away, e.source FROM events e WHERE e.sport = ?
      AND (e.status = 'live' OR (e.status = 'scheduled' AND e.start_time > ? AND e.start_time < ?))
      AND (e.status = 'live' OR e.source = 'manual' OR EXISTS (SELECT 1 FROM selections s WHERE s.event_id = e.id AND s.active = 1))
      AND ${NOT_GONE} AND ${shownSql('e.')}`)
      .all(sport, nowIso(), new Date(Date.now() + horizonMs(31)).toISOString(), goneBefore(), unseenBefore());
    const bl = blockedLeagues();
    const hf = hideForeign();
    return rows.filter((e) => (!bl.size || !bl.has(leagueKey(e.competition))) && !(hf && foreignName(e)) && !betbyFeed?.hides?.(e));
  };
  // Team badges kept here (teamlogos.js: API-Football asks for its logos not to be fetched each time).
  app.get('/team-logo/:id', (req, res) => {
    const f = teamLogos?.file?.(req.params.id);
    if (!f) return res.status(404).end();
    res.set({ 'Content-Type': f.type, 'Cache-Control': 'public, max-age=2592000, immutable', 'X-Content-Type-Options': 'nosniff' });
    res.end(Buffer.from(f.body));
  });
  // Official league logos (API-Football), kept here too; the page shows the country's flag when there is none.
  app.get('/league-logo/:id', async (req, res) => {
    const sport = String(req.query.s || '');
    const f = await (sport ? teamLogos?.sportLeagueLogo?.(sport, String(req.query.n || ''), String(req.query.c || ''))
      : teamLogos?.leagueLogo?.(req.params.id))?.catch(() => null);
    if (!f) return res.status(404).end();
    res.set({ 'Content-Type': f.type, 'Cache-Control': 'public, max-age=2592000, immutable', 'X-Content-Type-Options': 'nosniff' });
    res.end(Buffer.from(f.body));
  });
  app.get('/api/leagues', (_req, res) => {
    const out = {};
    for (const [sport, tree] of Object.entries(LEAGUE_TREES)) {
      const counts = new Map();
      const named = new Map(); // key → the name as the games carry it
      for (const e of openFixtures(sport)) {
        const k = leagueKey(e.competition);
        counts.set(k, (counts.get(k) || 0) + 1);
        if (!named.has(k)) named.set(k, e.competition);
      }
      const list = tree.map(([country, leagues]) => ({ country, leagues: leagues.map((name) => ({ name, count: counts.get(leagueKey(name)) || 0 })) }));
      if (sport === 'futebol' || COUNTRY_SPORTS.includes(sport)) {
        // Football: each covered country's first and second division with games open, under its
        // country (first division first), whatever WinHouse calls the league. Basketball and ice
        // hockey: every league of the covered countries with games open.
        const listed = new Set(tree.flatMap(([, leagues]) => leagues.map(leagueKey)));
        // Football: a country's division, or a big international competition under its region (BETBY names).
        const classify = sport === 'futebol' ? (name) => divisionOf(name) || ((i) => i && { country: i.region, division: 1 })(internationalOf(name)) : (name) => { const country = leagueCountry(sport, name); return country && { country, division: 1 }; };
        const extra = new Map();
        for (const [k, name] of named) {
          const d = listed.has(k) ? null : classify(name);
          if (!d) continue;
          if (!extra.has(d.country)) extra.set(d.country, []);
          extra.get(d.country).push({ name, count: counts.get(k), division: d.division });
        }
        for (const [country, leagues] of extra) {
          leagues.sort((a, b) => a.division - b.division || a.name.localeCompare(b.name));
          const clean = leagues.map(({ name, count }) => ({ name, count }));
          const have = list.find((c) => c.country === country);
          if (have) have.leagues.push(...clean);
          else list.push({ country, leagues: clean });
        }
        list.sort((a, b) => a.country.localeCompare(b.country));
      }
      if (sport === 'tenis') {
        // The tours first (ATP, WTA, Challengers, in that order), each tournament with games open
        // as "Pequim WTA - Pares" and its host country's flag; then the listed ones by country.
        const listed = new Set(tree.flatMap(([, leagues]) => leagues.map(leagueKey)));
        const groups = new Map(TOUR_GROUPS.map((g) => [g, []]));
        for (const [k, name] of named) {
          const t = listed.has(k) ? null : tourOf(name);
          if (t) groups.get(t.group).push({ name, count: counts.get(k), label: tourLabel(name), flag: t.country });
        }
        const tours = [...groups].filter(([, leagues]) => leagues.length)
          .map(([country, leagues]) => ({ country, tour: true, leagues: leagues.sort((a, b) => a.label.localeCompare(b.label, 'pt')) }));
        list.unshift(...tours);
      }
      out[sport] = list;
    }
    res.json({ leagues: out });
  });

  // The board is the same for everyone and every open page asks for it every 5 s: built once per
  // `boardCacheMs` and shared, so many visitors never keep the server busy (the casino's wallet
  // calls wait on it). Off unless asked (index.js).
  const boardCache = new Map(); // url → { at, body }
  if (boardCacheMs > 0) {
    app.get('/api/events', (req, res, next) => {
      const hit = boardCache.get(req.originalUrl);
      if (hit && Date.now() - hit.at < boardCacheMs) return res.type('json').send(hit.body);
      res.json = (data) => {
        if (boardCache.size > 200) boardCache.clear();
        const body = JSON.stringify(data);
        boardCache.set(req.originalUrl, { at: Date.now(), body });
        return res.type('json').send(body);
      };
      next();
    });
  }
  app.get('/api/events', (req, res) => {
    const now = nowIso();
    // One league (sidebar): all its games of the next month, names compared loosely.
    const competition = str(req.query.competition, 120);
    if (competition) {
      const sport = str(req.query.sport, 30) || 'futebol';
      const ids = openFixtures(sport).filter((e) => leagueKey(e.competition) === leagueKey(competition)).map((e) => e.id).slice(0, 400);
      const events = ids.length ? loadEvents(`e.id IN (${ids.map(() => '?').join(',')})`, ids, 'e.start_time ASC', 400) : [];
      return res.json({ events, serverTime: now });
    }
    const until = new Date(Date.now() + horizonMs(14)).toISOString();
    const sport = str(req.query.sport, 30);
    const status = str(req.query.status, 20);
    const clauses = [];
    const params = [];
    if (status === 'live') clauses.push("e.status = 'live'");
    else if (status === 'upcoming') { clauses.push("e.status = 'scheduled' AND e.start_time > ? AND e.start_time < ?"); params.push(now, until); }
    else { clauses.push("(e.status = 'live' OR (e.status = 'scheduled' AND e.start_time > ? AND e.start_time < ?))"); params.push(now, until); }
    if (sport) { clauses.push('e.sport = ?'); params.push(sport); }
    // Imported fixtures stay hidden until the feed has priced them.
    clauses.push("(e.status = 'live' OR e.source = 'manual' OR EXISTS (SELECT 1 FROM selections s WHERE s.event_id = e.id AND s.active = 1))");
    clauses.push(NOT_GONE);
    params.push(goneBefore(), unseenBefore());
    // Ordered by kick-off, so a small cap would cut off the farthest fixtures (games months ahead,
    // e.g. next month). The window (`until`, up to futureDays) already bounds the list: return all of it.
    res.json({ events: loadEvents(clauses.join(' AND '), params, 'e.start_time ASC', 6000), serverTime: now });
  });

  // Free club/team news for the help assistant, from Google News RSS (no key, no cost). Cached 10 min.
  const newsCache = new Map(); // normalized query -> { at, items }
  app.get('/api/news', wrap(async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 60).replace(/[^\p{L}\p{N} .&'-]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (q.length < 2) return res.json({ news: [] });
    const key = q.toLowerCase();
    const hit = newsCache.get(key);
    if (hit && Date.now() - hit.at < 10 * 60_000) return res.json({ news: hit.items });
    try {
      const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${q} futebol`)}&hl=pt-PT&gl=PT&ceid=PT:pt`;
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Bet62/1.0)' }, signal: AbortSignal.timeout(6000) });
      if (!r.ok) throw new Error(`news ${r.status}`);
      const items = parseNewsRss(await r.text()).slice(0, 5);
      newsCache.set(key, { at: Date.now(), items });
      if (newsCache.size > 300) newsCache.clear();
      res.json({ news: items });
    } catch { res.json({ news: [], error: 'indisponivel' }); }
  }));

  // One match with every market (the match page).
  app.get('/api/events/:id', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) throw new HttpError(404, 'Evento não encontrado.');
      // A WinHouse game not read yet: its page now (every market), waiting at most 2.5 s; one read
      // before is refreshed in the background without holding the answer.
      if (winhouseFeed?.readPageNow) {
        await Promise.race([winhouseFeed.readPageNow(id).catch(() => false), new Promise((ok) => setTimeout(ok, 2_500).unref())]);
      }
      // A BETBY game: its full markets (the feed carries only the main ones).
      let pending = false;
      if (betbyFeed?.on) {
        const row = db.prepare("SELECT external_id FROM events WHERE id = ? AND source = 'betby' AND status IN ('scheduled', 'live')").get(id);
        // Already in (pre-loaded in the background): no wait. Never fetched: at most 1.2 s (the page then fills in).
        if (row) {
          let done = false;
          await Promise.race([betbyFeed.touch(row.external_id).catch(() => {}).then(() => { done = true; }), new Promise((ok) => setTimeout(ok, 1_200).unref())]);
          // Still on its way: the page asks again in a moment instead of at its usual 5 s.
          if (!done) pending = true;
        }
      }
      const [event] = loadEvents('e.id = ?', [id], 'e.id', 1, { allMarkets: true });
      if (!event) throw new HttpError(404, 'Evento não encontrado.');
      res.json(pending ? { event, pending: true } : { event });
    } catch (err) { next(err); }
  });

  const eventRow = (id) => db.prepare('SELECT * FROM events WHERE id = ?').get(Number(id));

  // The data provider behind an imported event (football or tennis), if it is switched on.
  const providerFor = (ev) => {
    if (ev.source === 'bzzoiro' && feed?.status().enabled) return feed;
    if (ev.source === TENNIS_SOURCE && tennis?.status().enabled) return tennis;
    const other = Object.values(sports).find((f) => f.source === ev.source);
    return other?.status().enabled ? other : null;
  };

  // Statistics and timeline for the match page (feed matches only).
  app.get('/api/events/:id/stats', async (req, res, next) => {
    try {
      const ev = eventRow(req.params.id);
      if (!ev) throw new HttpError(404, 'Evento não encontrado.');
      // WinHouse football and basketball: statistics and the points timeline from its match tracker
      // (the basketball "corrida do jogo" is built on the client from this timeline).
      if (ev.source === 'winhouse' && (ev.sport === 'futebol' || ev.sport === 'basquetebol') && winhouseTracker?.enabled && ev.status === 'live') {
        return res.json(await winhouseTracker.matchExtras(ev.external_id));
      }
      const provider = providerFor(ev);
      if (!provider || ev.status === 'scheduled') return res.json({ stats: [], incidents: [] });
      res.json(await provider.matchExtras(ev.external_id, { live: ev.status === 'live' }));
    } catch (err) { next(err); }
  });

  // Head-to-head, model prediction and league table / rankings (before and during the match).
  app.get('/api/events/:id/insights', async (req, res, next) => {
    try {
      const ev = eventRow(req.params.id);
      if (!ev) throw new HttpError(404, 'Evento não encontrado.');
      // Football from big and medium leagues: GOAL API (head-to-head, table, last five games, lineups and
      // the players' match stats — goals / assists / cards so far).
      if (goalApi?.covers(ev)) {
        // Fetch sparingly (the GOAL API has a daily request budget): lineups only near kick-off / in play
        // (they do not exist earlier), the players' goals only once the game is live or finished.
        const started = ev.status === 'live' || ev.status === 'finished';
        const nearKO = ev.start_time && (Date.parse(ev.start_time) - Date.now() < 75 * 60_000);
        const [base, lu, report] = await Promise.all([
          goalApi.insights(ev).catch(() => ({})),
          (started || nearKO) ? goalApi.lineups(ev).catch(() => null) : Promise.resolve(null),
          started ? goalApi.matchReport(ev).catch(() => null) : Promise.resolve(null),
        ]);
        return res.json({ h2h: null, standings: null, form: null, venue: null, ...base,
          lineups: lu ? { home: lu.home, away: lu.away } : null, players: report?.players?.length ? report.players : null });
      }
      const provider = providerFor(ev);
      if (!provider) return res.json({ h2h: null, prediction: null, standings: null, rankings: null });
      res.json(await provider.matchInsights(ev));
    } catch (err) { next(err); }
  });

  // ---------- live video (HLS, see whlive.js) ----------
  // Only for WinHouse games in play here: the endpoint never mints a token for an arbitrary id.
  const liveVideoLimiter = createRateLimiter({ windowMs: 60_000, max: 60 });
  const liveGameRow = (param) => {
    const v = String(param || '');
    if (!/^\d{1,12}$/.test(v)) return null;
    // Our event id or the WinHouse game id.
    return db.prepare(`SELECT id, external_id, status FROM events WHERE source = 'winhouse' AND (id = ? OR external_id = ?)
      ORDER BY (id = ?) DESC LIMIT 1`).get(Number(v), v, Number(v));
  };
  // embed_url: WinHouse's own player page (what the book frames); hls_url: the raw stream.
  const videoOut = (row, s) => ({ event_id: Number(row.external_id), id: row.id, stream_id: Number(s.streamId), embed_url: s.embedUrl, hls_url: s.hlsUrl, expires_at: s.expiresAt });

  // Live TV is for signed-in players with money in the wallet.
  const videoGate = (req) => {
    if (!req.user) return { status: 401, reason: 'login', error: 'Inicie sessão para ver a transmissão.' };
    if (!(req.user.balance_cents > 0)) return { status: 403, reason: 'balance', error: 'Saldo insuficiente.' };
    return null;
  };

  app.get('/api/live/:eventId', async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store');
      const gate = videoGate(req);
      if (gate) return res.status(gate.status).json({ success: false, reason: gate.reason, error: gate.error });
      if (!liveVideoLimiter(req.ip)) throw new HttpError(429, 'Demasiados pedidos. Tente daqui a pouco.');
      if (!winhouseLive?.enabled) return res.status(404).json({ success: false, error: 'Transmissões desligadas.' });
      const row = liveGameRow(req.params.eventId);
      if (!row || row.status !== 'live') return res.status(404).json({ success: false, error: 'Jogo não está ao vivo.' });
      const s = await winhouseLive.getLiveStream(row.external_id);
      if (s.error) return res.status(404).json({ success: false, event_id: Number(row.external_id), error: s.error });
      res.json({ success: true, ...videoOut(row, s) });
    } catch (err) { next(err); }
  });

  // Trial: live football video from the RapidAPI streaming API, matched to our game by team names.
  // The same gate as WinHouse's TV (signed in, money in the wallet); WinHouse's TV is not touched.
  app.get('/api/live2/:eventId', async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store');
      const gate = videoGate(req);
      if (gate) return res.status(gate.status).json({ success: false, reason: gate.reason, error: gate.error });
      if (!liveVideoLimiter(req.ip)) throw new HttpError(429, 'Demasiados pedidos. Tente daqui a pouco.');
      if (!rapidStream?.enabled) return res.status(404).json({ success: false, error: 'Transmissões desligadas.' });
      const ev = eventRow(req.params.eventId);
      if (!ev || ev.status !== 'live' || ev.sport !== 'futebol') return res.status(404).json({ success: false, error: 'Jogo não está ao vivo.' });
      const r = await rapidStream.streamsFor(ev.home, ev.away);
      if (!r.servers.length) return res.status(404).json({ success: false, error: 'Sem transmissão para este jogo.' });
      // Played through our proxy: the stream hosts refuse other sites (CORS) and some want a referer.
      // The ones that answer fastest first; the dead ones are left out (the player starts sooner).
      const ranked = await rapidStream.rank(r.servers);
      res.json({ success: true, servers: ranked.map((s) => ({ name: s.name, kind: s.kind, url: videoProxy.sign(s.url, { referer: s.referer, ua: s.ua }) })) });
    } catch (err) { next(err); }
  });
  // The proxy itself: only addresses we signed, only for a player allowed to watch.
  // Our server keeps each watched stream a few seconds ahead (the host's slow moments do not reach
  // the player, and many viewers of one game cost one fetch per segment).
  const streamRelay = rapidStream?.enabled ? createStreamRelay({ fetchImpl: streamFetch }) : null;
  // The signing key is kept in the database: video addresses handed out before a restart / deploy still open.
  const videoSecret = (() => {
    let k = getSetting(db, 'video.proxySecret', null);
    if (typeof k !== 'string' || k.length < 32) { k = randomBytes(32).toString('hex'); setSetting(db, 'video.proxySecret', k); }
    return Buffer.from(k, 'hex');
  })();
  const videoProxy = createVideoProxy({ relay: streamRelay, secret: videoSecret, fetchImpl: streamFetch });
  app.get('/api/tv/p', (req, res, next) => {
    if (!rapidStream?.enabled) return res.status(404).end();
    const gate = videoGate(req);
    if (gate) return videoProxy.fail(res, 'https://bet62/', 403, `jogador sem acesso ao vídeo (${gate.reason})`);
    videoProxy.handle(req, res).catch(next);
  });

  // Every game in play here with video right now (the /ajax/streams list), with its HLS address.
  app.get('/api/live', async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store');
      const gate = videoGate(req);
      if (gate) return res.status(gate.status).json({ success: false, reason: gate.reason, error: gate.error });
      if (!liveVideoLimiter(req.ip)) throw new HttpError(429, 'Demasiados pedidos. Tente daqui a pouco.');
      if (!winhouseLive?.enabled || !winhouseFeed?.streamOf) return res.json({ success: true, streams: [] });
      const rows = db.prepare("SELECT id, external_id, status FROM events WHERE source = 'winhouse' AND status = 'live'").all()
        .filter((r) => winhouseFeed.streamOf(r.external_id).has).slice(0, 40);
      const streams = [];
      for (let i = 0; i < rows.length; i += 4) {
        const got = await Promise.all(rows.slice(i, i + 4).map((r) => winhouseLive.getLiveStream(r.external_id)));
        got.forEach((s, j) => { if (!s.error) streams.push(videoOut(rows[i + j], s)); });
      }
      res.json({ success: true, streams });
    } catch (err) { next(err); }
  });

  // Server-sent events for a live match: score/clock/stats, ball position, actions and odds changes.
  app.get('/api/events/:id/live', (req, res) => {
    const ev = eventRow(req.params.id);
    // WinHouse: its tracker for football (ball, situation, stats), tennis (sets, games, points) and
    // basketball (score by quarter + the points timeline — no ball, so a stats/flow widget, not a court).
    const tracker = ev?.source === 'winhouse' && (ev.sport === 'futebol' || ev.sport === 'tenis' || ev.sport === 'basquetebol') && winhouseTracker?.enabled ? winhouseTracker : null;
    const socket = ev?.source === 'bzzoiro' ? liveSocket : ev?.source === TENNIS_SOURCE ? tennisLive : tracker;
    if (!ev || ev.status !== 'live' || !socket) return res.status(204).end();
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
    // WinHouse: its tracker is read only while someone watches the match.
    const unfollow = tracker ? tracker.follow(ev.id, ev.external_id) : null;
    send('snapshot', { ...socket.snapshot(ev.id), following: tracker ? true : socket.isFollowing(ev.external_id) });
    const onMessage = (m) => send(m.type, m.data);
    socket.bus.on(`e:${ev.id}`, onMessage);
    const heartbeat = setInterval(() => res.write(': ping\n\n'), 25_000);
    req.on('close', () => {
      clearInterval(heartbeat);
      socket.bus.off(`e:${ev.id}`, onMessage);
      unfollow?.();
    });
  });

  // Live ball for the 3D court (tennis / basketball / cricket), from the TheSports feed via the tracker.
  // Separate from /live (which carries the scoreboard) so a match can have both. 204 when there is no court.
  app.get('/api/events/:id/court', (req, res) => {
    const ev = eventRow(req.params.id);
    if (!courtOn(ev)) return res.status(204).end();
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
    const unfollow = theSportsCourt.follow(ev.id, ev);
    send('snapshot', theSportsCourt.snapshot(ev.id));
    const onMessage = (m) => send(m.type, m.data);
    theSportsCourt.bus.on(`e:${ev.id}`, onMessage);
    const heartbeat = setInterval(() => res.write(': ping\n\n'), 25_000);
    req.on('close', () => { clearInterval(heartbeat); theSportsCourt.bus.off(`e:${ev.id}`, onMessage); unfollow(); });
  });

  // The TheSports 3D widget (their own iframe) for a live tennis/basketball/cricket match: resolves the
  // tracker via SportScore and returns the widget URL for the match page to embed. 204 when there is none.
  app.get('/api/events/:id/court-widget', wrap(async (req, res) => {
    const ev = eventRow(req.params.id);
    if (!courtOn(ev) || !sportscore?.enabled) return res.status(204).end();
    const r = await resolveTracker(sportscore, { sport: ev.sport, home: ev.home, away: ev.away });
    if (!r?.found) return res.status(204).end();
    // Embed SportScore's OWN tracker widget page (meant to be framed by the partner `src`, so it is not
    // X-Frame blocked like the inner TheSports URL). It loads the 3D court itself. No key in the URL.
    const st = sportscore.status();
    const base = String(st.baseUrl || 'https://sportscore.com/api/widget').replace(/\/+$/, '');
    const url = `${base}/tracker/?sport=${r.ssSport}&id=${encodeURIComponent(r.trackerId)}&src=${encodeURIComponent(st.src || 'bet62')}`;
    res.json({ url, sport: ev.sport, via: r.via || null, crop: cropOf(ev.sport) });
  }));

  app.get('/api/results', (_req, res) => {
    res.json({ events: loadEvents("e.status = 'finished'", [], 'e.updated_at DESC', 30) });
  });

  // ---------- auth ----------

  app.post('/api/auth/register', (req, res) => {
    if (!registerLimiter(req.ip)) throw new HttpError(429, 'Demasiadas tentativas. Tente mais tarde.');
    const name = str(req.body.name, 80);
    const email = str(req.body.email, 160).toLowerCase();
    const phone = str(req.body.phone, 30) || null;
    const birthdate = str(req.body.birthdate, 10);
    const nationality = str(req.body.nationality, 60);
    const profession = str(req.body.profession, 80);
    const country = str(req.body.country, 60);
    const address = str(req.body.address, 200);
    const postalCode = str(req.body.postalCode, 20);
    const idNumber = str(req.body.idNumber, 40);
    const nif = str(req.body.nif, 20).replace(/\D/g, '');
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    if (name.length < 2) throw new HttpError(400, 'Indique o seu nome.');
    if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Email inválido.');
    if (blockReservedEmails && isReservedEmail(email)) throw new HttpError(400, 'Email inválido: use um endereço de email real.');
    if (nationality.length < 2) throw new HttpError(400, 'Indique a sua nacionalidade.');
    if (profession.length < 2) throw new HttpError(400, 'Indique a sua profissão.');
    if (country.length < 2) throw new HttpError(400, 'Indique o país de residência.');
    if (address.length < 5) throw new HttpError(400, 'Indique a morada completa.');
    if (postalCode.length < 3) throw new HttpError(400, 'Indique o código postal.');
    if (idNumber.length < 5) throw new HttpError(400, 'Indique o número do Cartão de Cidadão ou passaporte.');
    if (!validNif(nif)) throw new HttpError(400, 'NIF inválido: indique 9 dígitos válidos.');
    if (password.length < 8 || password.length > 200) throw new HttpError(400, 'A palavra-passe deve ter pelo menos 8 caracteres.');
    const age = ageOn(birthdate);
    if (age < 0) throw new HttpError(400, 'Data de nascimento inválida.');
    if (age < config.minAge) throw new HttpError(403, `É necessário ter ${config.minAge} anos ou mais para criar conta.`);
    if (req.body.acceptTerms !== true) throw new HttpError(400, 'Tem de aceitar os termos e condições.');
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) throw new HttpError(409, 'Já existe uma conta com este email.');

    // Promotions by email only when the box was ticked at sign-up (off by default); asked either way.
    // The same box covers SMS when a phone number was given.
    const prefs = JSON.stringify({
      notifyPromos: req.body.promos === true, notifySms: req.body.promos === true && !!phone, promoAsked: true,
      welcomeBonusAcceptedAtSignup: req.body.welcomeBonusAccepted === true,
    });
    const { lastInsertRowid } = db.prepare(
      'INSERT INTO users (email, name, birthdate, phone, nationality, profession, country, address, postal_code, id_number, nif, password_hash, prefs, created_at, promo_asked_at, avatar, pep_declared) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(email, name, birthdate, phone, nationality, profession, country, address, postalCode, idNumber, nif, hashPassword(password), prefs, nowIso(), nowIso(), AVATARS[Math.floor(Math.random() * AVATARS.length)], req.body.pep === true ? 1 : 0);
    // Email confirmation: with email sending set up, new accounts must confirm before depositing;
    // without it, they are left verified so nobody is blocked.
    if (brevo?.configured) sendEmailCode(Number(lastInsertRowid), email, name).catch((err) => console.warn(`[email] verificação: ${err.message}`));
    else db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').run(Number(lastInsertRowid));
    // Compared with the sanctions lists at once (a failure never stops the registration).
    try { screenSanctions(db, Number(lastInsertRowid)); } catch (err) { console.warn(`[sanções] registo: ${err.message}`); }
    // Signed up through a referral link (the code kept by the page, or the link's cookie): attributed
    // once, on the server; a bad or unknown code never stops the registration.
    const refCode = str(req.body.ref, 12) || parseCookies(req.headers.cookie)[REF_COOKIE] || '';
    if (refCode) {
      try { attribute(db, { referredUserId: Number(lastInsertRowid), code: refCode, ip: req.ip, source: req.body.ref ? 'link' : 'cookie' }); }
      catch (err) { console.warn(`[afiliados] atribuição: ${err.message}`); }
      res.clearCookie(REF_COOKIE, { path: '/' });
    }
    startSession(res, Number(lastInsertRowid), req);
    res.status(201).json({ user: userOut(userById(Number(lastInsertRowid))) });
  });

  // Email confirmation: confirm with the 6-digit code, or resend it (throttled).
  app.post('/api/me/email/verify', requireUser, (req, res) => {
    const u = db.prepare('SELECT email_verified, email_code FROM users WHERE id = ?').get(req.user.id);
    if (u.email_verified) return res.json({ verified: true, user: userOut(userById(req.user.id)) });
    const code = String(req.body?.code || '').replace(/\s+/g, '');
    if (!u.email_code || !/^\d{6}$/.test(code) || code !== u.email_code) throw new HttpError(400, 'Código incorreto. Verifique o email ou reenvie um novo.');
    db.prepare('UPDATE users SET email_verified = 1, email_code = NULL WHERE id = ?').run(req.user.id);
    res.json({ verified: true, user: userOut(userById(req.user.id)) });
  });
  app.post('/api/me/email/resend', requireUser, wrap(async (req, res) => {
    if (!brevo?.configured) throw new HttpError(409, 'O envio de email não está configurado.');
    if (req.user.email_verified) return res.json({ sent: false, verified: true });
    const last = db.prepare('SELECT email_code_at FROM users WHERE id = ?').get(req.user.id).email_code_at;
    if (last && Date.now() - Date.parse(last) < 60_000) throw new HttpError(429, 'Aguarde um minuto antes de reenviar o código.');
    await sendEmailCode(req.user.id, req.user.email, req.user.name);
    res.json({ sent: true });
  }));

  app.post('/api/auth/login', (req, res) => {
    const email = str(req.body.email, 160).toLowerCase();
    if (!loginLimiter(`${req.ip}|${email}`)) throw new HttpError(429, 'Demasiadas tentativas. Tente mais tarde.');
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    // The administrator's password is stored trimmed; a phone keyboard may add a trailing space.
    const used = user && (verifyPassword(password, user.password_hash) ? password
      : password.trim() !== password && verifyPassword(password.trim(), user.password_hash) ? password.trim() : null);
    if (used === null || !user) throw new HttpError(401, 'Email ou palavra-passe incorretos.');
    // A player brought from the previous platform: the old hash (bcrypt) is replaced by ours now.
    if (isLegacyHash(user.password_hash)) db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(used), user.id);
    if (user.banned_at) throw new HttpError(403, 'Esta conta está bloqueada. Contacte o apoio.');
    // An administrator with two-step sign-in: the authenticator app's code too.
    if (user.role === 'admin' && user.totp_on && !verifyCode(user.totp_secret, req.body.code)) {
      throw new HttpError(401, req.body.code ? 'Código de verificação incorreto.' : 'Introduza o código de 6 dígitos da sua app de autenticação.', { need2fa: true });
    }
    startSession(res, user.id, req);
    // Bring back any stake left stranded in the casino by a round that crashed in a past session: recover
    // this player's now (one call), and keep an eye out in case the provider releases more shortly after.
    if (casino?.enabled && !user.casino_active) {
      casino.recoverStranded(user).then((back) => { if (back > 0) console.log(`casino: ${(back / 100).toFixed(2)} € presos devolvidos ao utilizador ${user.id} (login)`); }).catch(() => {});
      app.locals.watchStranded?.(user.id);
    }
    res.json({ user: userOut(user) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = parseCookies(req.headers.cookie)[COOKIE];
    if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
    res.clearCookie(COOKIE, { path: '/' });
    res.json({ ok: true });
  });

  // ---------- passkeys (Face ID / impressão digital), webauthn.js ----------
  // "Entrar com a cara": the phone checks the biometric and signs a challenge; we only keep a public key. The
  // challenge is issued here, stored once and consumed on the matching reply (so it cannot be replayed), with
  // a short-lived cookie pointing to it.
  ensureWebauthnTables(db);
  const WA_COOKIE = 'cb_wa';
  const WA_TTL = 300_000; // 5 min
  const listPasskeys = (userId) => db.prepare(
    'SELECT id, name, created_at, last_used_at FROM webauthn_credentials WHERE user_id = ? ORDER BY created_at DESC'
  ).all(userId);
  const deviceLabel = (ua = '') => {
    const s = String(ua);
    if (/iphone/i.test(s)) return 'iPhone';
    if (/ipad/i.test(s)) return 'iPad';
    if (/android/i.test(s)) return 'Telemóvel Android';
    if (/mac os x|macintosh/i.test(s)) return 'Mac';
    if (/windows/i.test(s)) return 'Windows';
    return 'Este dispositivo';
  };
  function stashChallenge(res, kind, userId = null) {
    const id = newSessionToken();
    const challenge = newChallenge();
    db.prepare('DELETE FROM webauthn_challenges WHERE expires_at <= ?').run(nowIso());
    db.prepare('INSERT INTO webauthn_challenges (id, challenge, user_id, kind, expires_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, challenge, userId, kind, new Date(Date.now() + WA_TTL).toISOString());
    res.cookie(WA_COOKIE, id, { httpOnly: true, sameSite: 'lax', secure: config.isProduction, maxAge: WA_TTL, path: '/' });
    return challenge;
  }
  function takeChallenge(req, res, kind) {
    const id = parseCookies(req.headers.cookie)[WA_COOKIE];
    res.clearCookie(WA_COOKIE, { path: '/' });
    const row = id ? db.prepare('SELECT * FROM webauthn_challenges WHERE id = ?').get(id) : null;
    if (row) db.prepare('DELETE FROM webauthn_challenges WHERE id = ?').run(id);
    if (!row || row.kind !== kind || Date.parse(row.expires_at) <= Date.now()) {
      throw new HttpError(400, 'Pedido expirado. Tente novamente.');
    }
    return row;
  }

  app.get('/api/me/passkeys', requireUser, (req, res) => res.json({ passkeys: listPasskeys(req.user.id) }));

  // Enrolment (while signed in): the browser options to create a platform passkey.
  app.post('/api/me/passkey/options', requireUser, (req, res) => {
    const { rpId } = rpInfo(req);
    const challenge = stashChallenge(res, 'register', req.user.id);
    const existing = db.prepare('SELECT cred_id FROM webauthn_credentials WHERE user_id = ?').all(req.user.id);
    res.json({
      challenge,
      rp: { id: rpId, name: 'BET62' },
      user: { id: waB64url(Buffer.from(`u${req.user.id}`)), name: req.user.email, displayName: req.user.name },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' },
      attestation: 'none',
      excludeCredentials: existing.map((c) => ({ type: 'public-key', id: c.cred_id })),
      timeout: 60_000,
    });
  });

  app.post('/api/me/passkey/register', requireUser, (req, res) => {
    const row = takeChallenge(req, res, 'register');
    if (row.user_id !== req.user.id) throw new HttpError(400, 'Pedido inválido.');
    const { rpId, origins } = rpInfo(req);
    const resp = req.body?.credential?.response;
    if (!resp?.attestationObject || !resp?.clientDataJSON) throw new HttpError(400, 'Dados em falta.');
    let out;
    try {
      out = verifyRegistration({
        attestationObject: waFromB64url(resp.attestationObject), clientDataJSON: waFromB64url(resp.clientDataJSON),
        challenge: row.challenge, origins, rpId,
      });
    } catch (err) { throw new HttpError(400, `Não foi possível registar: ${err.message}`); }
    if (db.prepare('SELECT 1 FROM webauthn_credentials WHERE cred_id = ?').get(out.credId)) {
      throw new HttpError(409, 'Esta chave já está registada.');
    }
    const label = str(req.body?.label, 40) || deviceLabel(req.get('user-agent'));
    const transports = Array.isArray(resp.transports) ? resp.transports.join(',').slice(0, 60) : null;
    db.prepare('INSERT INTO webauthn_credentials (user_id, cred_id, public_key, alg, counter, transports, name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(req.user.id, out.credId, JSON.stringify(out.jwk), out.alg, out.signCount, transports, label, nowIso());
    res.status(201).json({ passkeys: listPasskeys(req.user.id) });
  });

  app.delete('/api/me/passkeys/:id', requireUser, (req, res) => {
    db.prepare('DELETE FROM webauthn_credentials WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user.id);
    res.json({ passkeys: listPasskeys(req.user.id) });
  });

  // Sign-in with a passkey: discoverable, so no email needed — the browser offers the saved passkeys and the
  // device (Face ID / fingerprint) proves it. A passkey already combines possession + biometric, so it needs
  // no extra code.
  app.post('/api/auth/passkey/options', (req, res) => {
    const { rpId } = rpInfo(req);
    // With an email, we return only that account's keys, so the phone shows just that one (not every passkey
    // saved for the site). Without it, the login stays discoverable (the phone offers all saved accounts).
    const email = str(req.body?.email, 160).toLowerCase();
    let allowCredentials = [];
    if (email && EMAIL_RE.test(email)) {
      const u = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (u) allowCredentials = db.prepare('SELECT cred_id FROM webauthn_credentials WHERE user_id = ?').all(u.id).map((c) => ({ type: 'public-key', id: c.cred_id }));
    }
    const challenge = stashChallenge(res, 'login', null);
    res.json({ challenge, rpId, userVerification: 'required', allowCredentials, timeout: 60_000 });
  });

  app.post('/api/auth/passkey/login', (req, res) => {
    const row = takeChallenge(req, res, 'login');
    const { rpId, origins } = rpInfo(req);
    const cred = req.body?.credential;
    const resp = cred?.response;
    if (!cred?.id || !resp?.authenticatorData || !resp?.clientDataJSON || !resp?.signature) throw new HttpError(400, 'Dados em falta.');
    const stored = db.prepare('SELECT * FROM webauthn_credentials WHERE cred_id = ?').get(String(cred.id));
    if (!stored) throw new HttpError(401, 'Chave não reconhecida. Use o email e a palavra-passe.');
    const user = userById(stored.user_id);
    if (!user) throw new HttpError(401, 'Conta não encontrada.');
    if (user.banned_at) throw new HttpError(403, 'Esta conta está bloqueada. Contacte o apoio.');
    let out;
    try {
      out = verifyAssertion({
        authenticatorData: waFromB64url(resp.authenticatorData), clientDataJSON: waFromB64url(resp.clientDataJSON),
        signature: waFromB64url(resp.signature), jwk: JSON.parse(stored.public_key),
        challenge: row.challenge, origins, rpId, storedCount: stored.counter,
      });
    } catch (err) { throw new HttpError(401, `Falha na verificação: ${err.message}`); }
    db.prepare('UPDATE webauthn_credentials SET counter = ?, last_used_at = ? WHERE id = ?').run(out.signCount, nowIso(), stored.id);
    startSession(res, user.id, req);
    if (casino?.enabled && !user.casino_active) {
      casino.recoverStranded(user).then((back) => { if (back > 0) console.log(`casino: ${(back / 100).toFixed(2)} € presos devolvidos ao utilizador ${user.id} (passkey)`); }).catch(() => {});
      app.locals.watchStranded?.(user.id);
    }
    res.json({ user: userOut(user) });
  });

  // ---------- account ----------

  app.get('/api/me', (req, res) => res.json({ user: req.user ? userOut(req.user) : null }));

  // Notifications on the phone (push.js): the site's public key, and the player's phones signing up / out.
  ensurePushTables(db);
  app.get('/api/push/key', (_req, res) => res.json({ key: push?.publicKey || null }));
  app.post('/api/me/push', requireUser, (req, res) => {
    if (!push) throw new HttpError(503, 'Notificações indisponíveis.');
    if (!push.subscribe(req.user.id, req.body?.subscription, req.get('user-agent'))) throw new HttpError(400, 'Subscrição inválida.');
    res.json({ ok: true });
  });
  app.delete('/api/me/push', requireUser, (req, res) => {
    push?.unsubscribe(req.user.id, req.body?.endpoint);
    res.json({ ok: true });
  });
  // Won bets not celebrated yet (the full-screen "Ganhou!" when the player comes in), and seen.
  app.get('/api/me/wins', requireUser, (req, res) => res.json({ wins: withLegs(unseenWins(db, req.user.id)) }));
  app.post('/api/me/wins/seen', requireUser, (req, res) => {
    const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).map(Number).filter(Number.isInteger).slice(0, 20);
    markWinsSeen(db, req.user.id, ids);
    res.json({ ok: true });
  });

  // Profile: only the fields sent are changed (personal data, bank details, preferences).
  app.patch('/api/me', requireUser, (req, res) => {
    const b = req.body || {};
    const set = {};
    if (b.name !== undefined) {
      const name = str(b.name, 80);
      if (name.length < 2) throw new HttpError(400, 'Indique o seu nome.');
      set.name = name;
    }
    if (b.phone !== undefined) set.phone = str(b.phone, 30) || null;
    if (b.nif !== undefined) {
      const nif = str(b.nif, 20).replace(/\D/g, '');
      if (nif && !validNif(nif)) throw new HttpError(400, 'NIF inválido: indique 9 dígitos válidos.');
      set.nif = nif || null;
    }
    if (b.iban !== undefined) {
      const iban = str(b.iban, 60).replace(/\s+/g, '').toUpperCase();
      if (iban && !/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) throw new HttpError(400, 'IBAN inválido.');
      set.iban = iban || null;
    }
    if (b.ibanName !== undefined) set.iban_name = str(b.ibanName, 80) || null;
    if (b.prefs !== undefined) {
      const cur = parsePrefs(req.user.prefs);
      for (const k of Object.keys(PREF_DEFAULTS)) if (typeof b.prefs?.[k] === 'boolean') cur[k] = b.prefs[k];
      // Promotions by SMS need a phone number to send them to.
      if (cur.notifySms && !(b.phone !== undefined ? set.phone : req.user.phone)) cur.notifySms = false;
      set.prefs = JSON.stringify(cur);
      if (b.prefs?.promoAsked === true) set.promo_asked_at = nowIso();
    }
    const keys = Object.keys(set);
    if (keys.length) db.prepare(`UPDATE users SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...keys.map((k) => set[k]), req.user.id);
    res.json({ user: userOut(userById(req.user.id)) });
  });

  // Active sessions (devices signed in), and signing the others out.
  app.get('/api/me/sessions', requireUser, (req, res) => {
    const mine = hashToken(parseCookies(req.headers.cookie)[COOKIE]);
    const rows = db.prepare('SELECT token_hash, created_at, expires_at, user_agent FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY created_at DESC').all(req.user.id, nowIso());
    res.json({ sessions: rows.map((r, i) => ({ id: i + 1, current: r.token_hash === mine, createdAt: r.created_at, expiresAt: r.expires_at, device: r.user_agent || null })) });
  });
  app.post('/api/me/sessions/end-others', requireUser, (req, res) => {
    const mine = hashToken(parseCookies(req.headers.cookie)[COOKIE]);
    const { changes } = db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').run(req.user.id, mine);
    res.json({ ended: changes });
  });

  // Activity summary for the profile.
  app.get('/api/me/stats', requireUser, (req, res) => {
    const one = (sql) => db.prepare(sql).get(req.user.id);
    const all = one('SELECT COUNT(*) AS n, COALESCE(SUM(stake_cents), 0) AS s FROM bets WHERE user_id = ?');
    const won = one("SELECT COUNT(*) AS n, COALESCE(SUM(payout_cents), 0) AS p, COALESCE(MAX(payout_cents), 0) AS m FROM bets WHERE user_id = ? AND status = 'won'");
    const settled = one("SELECT COUNT(*) AS n FROM bets WHERE user_id = ? AND status IN ('won', 'lost')").n;
    const dep = one("SELECT COALESCE(SUM(amount_cents), 0) AS s FROM transactions WHERE user_id = ? AND type = 'deposit'").s;
    res.json({
      bets: all.n, staked: cents(all.s), won: cents(won.p), biggestWin: cents(won.m), deposits: cents(dep),
      winRate: settled ? Math.round((won.n / settled) * 100) : 0,
    });
  });

  // Everything we hold about the player, as a file (privacy: "descarregar os meus dados").
  app.get('/api/me/export', requireUser, (req, res) => {
    const u = req.user;
    const data = {
      exportedAt: nowIso(),
      account: { ...userOut(u), casinoActive: undefined, banned: undefined },
      bets: withLegs(db.prepare('SELECT * FROM bets WHERE user_id = ? ORDER BY id').all(u.id)),
      transactions: db.prepare('SELECT type, amount_cents, balance_after_cents, description, created_at FROM transactions WHERE user_id = ? ORDER BY id').all(u.id)
        .map((t) => ({ type: t.type, amount: cents(t.amount_cents), balanceAfter: cents(t.balance_after_cents), description: t.description, at: t.created_at })),
      withdrawals: db.prepare('SELECT amount_cents, iban, status, created_at, decided_at FROM withdrawals WHERE user_id = ? ORDER BY id').all(u.id)
        .map((w) => ({ amount: cents(w.amount_cents), iban: w.iban, status: w.status, at: w.created_at, decidedAt: w.decided_at })),
      documents: db.prepare('SELECT kind, file_name, status, created_at FROM kyc_documents WHERE user_id = ? ORDER BY id').all(u.id),
    };
    res.set({ 'Content-Disposition': `attachment; filename="bet62-dados-${u.id}.json"`, 'Cache-Control': 'no-store' });
    res.json(data);
  });

  // Identity documents sent by the player (KYC), reviewed in the admin.
  app.get('/api/me/kyc', requireUser, (req, res) => {
    res.json({
      status: req.user.kyc_status || 'not_submitted',
      documents: db.prepare('SELECT id, kind, file_name, file_size, status, created_at, reviewed_at FROM kyc_documents WHERE user_id = ? ORDER BY id DESC').all(req.user.id)
        .map((d) => ({ id: d.id, kind: d.kind, fileName: d.file_name, size: d.file_size, status: d.status, createdAt: d.created_at, reviewedAt: d.reviewed_at })),
    });
  });

  app.post('/api/me/password', requireUser, (req, res) => {
    const { currentPassword, newPassword } = req.body;
    if (!verifyPassword(String(currentPassword || ''), req.user.password_hash)) throw new HttpError(400, 'Palavra-passe atual incorreta.');
    if (typeof newPassword !== 'string' || newPassword.length < 8) throw new HttpError(400, 'A nova palavra-passe deve ter pelo menos 8 caracteres.');
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), req.user.id);
    // Sign out every other device.
    const token = parseCookies(req.headers.cookie)[COOKIE];
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').run(req.user.id, hashToken(token));
    res.json({ ok: true });
  });

  app.post('/api/me/self-exclusion', requireUser, (req, res) => {
    const days = Number(req.body.days);
    if (![1, 3, 7, 30, 90, 180, 365].includes(days)) throw new HttpError(400, 'Período inválido.');
    const current = req.user.excluded_until && req.user.excluded_until > nowIso() ? new Date(req.user.excluded_until) : new Date();
    const until = new Date(Math.max(current.getTime(), Date.now() + days * 86_400_000)).toISOString();
    tx(db, () => {
      db.prepare('UPDATE users SET excluded_until = ? WHERE id = ?').run(until, req.user.id);
      // Promotions end with a self-exclusion (only promotional money; the real balance stays).
      cancelUserPromos(db, req.user.id, 'autoexclusão');
    });
    res.json({ user: userOut(userById(req.user.id)) });
  });

  // ---------- wallet ----------

  app.get('/api/wallet', requireUser, reclaimCasino, (req, res) => {
    const transactions = db.prepare(
      'SELECT id, type, amount_cents, balance_after_cents, description, created_at FROM transactions WHERE user_id = ? ORDER BY id DESC LIMIT 100'
    ).all(req.user.id).map((t) => ({
      id: t.id, type: t.type, amount: cents(t.amount_cents), balanceAfter: cents(t.balance_after_cents),
      description: t.description, createdAt: t.created_at,
    }));
    const withdrawals = db.prepare(
      'SELECT id, amount_cents, iban, status, created_at, decided_at FROM withdrawals WHERE user_id = ? ORDER BY id DESC LIMIT 50'
    ).all(req.user.id).map((w) => ({
      id: w.id, amount: cents(w.amount_cents), iban: `${w.iban.slice(0, 4)}…${w.iban.slice(-4)}`, status: w.status,
      createdAt: w.created_at, decidedAt: w.decided_at,
    }));
    res.json({ balance: cents(req.user.balance_cents), bonus: cents(bonusBalanceCents(db, req.user.id)), freebet: cents(freebetCents(db, req.user.id)), transactions, withdrawals });
  });

  /** The amount and promotion of a deposit, with every check a deposit of that amount must pass. */
  function depositAsked(req, { except = null } = {}) {
    if (req.user.excluded_until && req.user.excluded_until > nowIso()) throw new HttpError(403, 'Conta em autoexclusão: depósitos bloqueados.');
    const amount = parseEuros(req.body.amount, 'Valor do depósito');
    const { minDepositCents, maxDepositCents } = config.limits;
    if (amount < minDepositCents || amount > maxDepositCents) {
      throw new HttpError(400, `O depósito deve estar entre €${cents(minDepositCents)} e €${cents(maxDepositCents)}.`);
    }
    // The player's own deposit limits (responsible gaming).
    checkDeposit(db, req.user, amount, { except });
    // Anti money laundering: over a total deposited, the identity verified first.
    checkKycDeposit(db, req.user, amount);
    // The player picks one promotion for the deposit (sports bonus, casino free spins or none);
    // whether it is given, and how much, is decided here.
    const promo = ['sport', 'casino', 'freebet', 'none'].includes(req.body.promo) ? req.body.promo : req.body.bonus === false ? 'none' : 'sport';
    return { amount, promo };
  }

  app.post('/api/wallet/deposit', requireUser, async (req, res, next) => {
    try {
      // Email must be confirmed before the first deposit (only when email sending is set up).
      if (brevo?.configured && !req.user.email_verified) throw new HttpError(403, 'Confirme o seu email antes de depositar. Enviámos-lhe um código.', { code: 'EMAIL_UNVERIFIED' });
      const stripeMode = config.paymentsMode === 'stripe';
      const eupagoMode = config.paymentsMode === 'eupago';
      const method = String(req.body.method || '');
      // Card, Apple Pay and Google Pay: Revolut's checkout page. MB WAY and Multibanco: Eupago, whenever
      // it is configured — so both providers can be offered together, not only in one payments mode.
      const viaRevolut = !!revolutPay && !!REVOLUT_METHODS[method];
      // Stripe mode wins when it is the chosen provider: MB WAY, Multibanco and card all go through Stripe
      // then. Otherwise Eupago handles MB WAY / Multibanco (and card without Revolut), so a non-Stripe site
      // never falls back to Stripe.
      const viaEupago = !!eupago && !(stripeMode && stripe) && (['mbway', 'multibanco'].includes(method) || (method === 'cartao' && !viaRevolut));
      if (!viaRevolut && ['applepay', 'googlepay'].includes(method)) throw new HttpError(503, 'Apple Pay e Google Pay ainda não estão disponíveis.');
      if (!viaRevolut && !viaEupago && config.paymentsMode !== 'demo' && !(stripeMode && stripe) && !(eupagoMode && eupago)) {
        throw new HttpError(503, 'Os depósitos ainda não estão disponíveis: o fornecedor de pagamentos selecionado não está configurado.');
      }
      if (config.payMethodsOff.includes(method)) throw new HttpError(503, 'Este método de pagamento está temporariamente indisponível.');
      const { amount, promo } = depositAsked(req);

      if (viaEupago) {
        let r;
        try {
          r = await eupago.createDeposit(req.user, amount, { method, phone: req.body.phone, promo });
        } catch (err) {
          throw err.ours ? new HttpError(400, err.message) : new HttpError(502, `Não foi possível iniciar o pagamento Eupago: ${err.message}`);
        }
        return res.status(201).json({ payment: depositOut(r), balance: cents(userById(req.user.id).balance_cents) });
      }

      if (viaRevolut) {
        let r;
        try {
          r = await revolutPay.createDeposit(req.user, amount, { method, promo, draft: method === 'cartao' && req.body.prepare === true, returnBase: config.publicUrl || `${req.protocol}://${req.get('host')}` });
        } catch (err) {
          throw err.ours ? new HttpError(400, err.message) : new HttpError(502, `Não foi possível iniciar o pagamento: ${err.message}`);
        }
        return res.status(201).json({ payment: depositOut(r), revolut: r.token ? { token: r.token } : null, balance: cents(userById(req.user.id).balance_cents) });
      }
      // Stripe is used only when explicitly selected. In Eupago mode, card, MB WAY and
      // Multibanco all go through Eupago; its credit-card API returns Eupago's own secure form URL.
      if (stripeMode) {
        if (!stripe) throw new HttpError(503, 'O formulário de cartão dentro da BET62 necessita de configurar o Stripe (chave secreta).');
        if (method === 'cartao' && !stripe.hasPublishable) throw new HttpError(503, 'O formulário de cartão dentro da BET62 necessita de configurar STRIPE_PUBLISHABLE_KEY.');
        let r;
        try {
          r = await stripe.createDeposit(req.user, amount, { method, phone: req.body.phone, promo });
        } catch (err) {
          throw err.ours ? new HttpError(400, err.message) : new HttpError(502, `Não foi possível iniciar o pagamento por cartão: ${err.message}`);
        }
        return res.status(201).json({ payment: depositOut(r), clientSecret: r.clientSecret, publishableKey: r.publishableKey, balance: cents(userById(req.user.id).balance_cents) });
      }
      if (eupagoMode) {
        let r;
        try {
          r = await eupago.createDeposit(req.user, amount, { method, phone: req.body.phone, promo });
        } catch (err) {
          throw err.ours ? new HttpError(400, err.message) : new HttpError(502, `Não foi possível iniciar o pagamento Eupago: ${err.message}`);
        }
        return res.status(201).json({ payment: depositOut(r), balance: cents(userById(req.user.id).balance_cents) });
      }
      demoDeposit(req, res, amount, promo);
    } catch (err) { next(err); }
  });

  // A deposit's state, for the player's page (asks Stripe if the webhook has not arrived yet).
  app.get('/api/wallet/deposit/:sessionId', requireUser, async (req, res, next) => {
    try {
      // Stripe PaymentIntent IDs begin with pi_; Eupago's internal identifiers begin with B62-.
      // The provider is chosen per transaction so inline card payments remain refreshable in hybrid mode.
      const sessionId = String(req.params.sessionId || '');
      const r = isRevolutDeposit(sessionId)
        ? revolutPay?.refresh(sessionId, req.user.id)
        : sessionId.startsWith('pi_')
        ? stripe?.refresh(sessionId, req.user.id)
        : sessionId.startsWith('B62-') && eupago
          ? eupago.refresh(sessionId, req.user.id)
          : config.paymentsMode === 'eupago'
            ? eupago?.refresh(sessionId, req.user.id)
            : stripe?.refresh(sessionId, req.user.id);
      const refreshed = r instanceof Promise ? await r : r;
      if (!refreshed) throw new HttpError(404, 'Depósito não encontrado.');
      res.json({ ...depositOut(refreshed), balance: cents(userById(req.user.id).balance_cents) });
    } catch (err) { next(err.status && !(err instanceof HttpError) ? new HttpError(502, err.message) : err); }
  });

  // Cards the player saved at Revolut (paid again without typing them), paying with one, forgetting one.
  app.get('/api/wallet/cards', requireUser, async (req, res) => {
    if (!revolutPay) return res.json({ cards: [] });
    try { res.json({ cards: await revolutPay.savedCards(req.user) }); } catch (err) { console.warn(`revolut cartões ${req.user.id}: ${err.message}`); res.json({ cards: [] }); }
  });
  // The card form's order, set to the amount and promotion chosen when the player taps Depositar.
  app.post('/api/wallet/deposit/:sessionId/amount', requireUser, async (req, res, next) => {
    try {
      if (!revolutPay) throw new HttpError(503, 'Pagamentos por cartão indisponíveis.');
      const { amount, promo } = depositAsked(req, { except: String(req.params.sessionId) });
      const r = await revolutPay.updateDeposit(req.user, String(req.params.sessionId), amount, promo);
      res.json({ payment: depositOut(r) });
    } catch (err) { next(err instanceof HttpError ? err : err.ours ? new HttpError(err.status || 400, err.message) : new HttpError(502, `Revolut: ${err.message}`)); }
  });
  app.post('/api/wallet/deposit/:sessionId/saved-card', requireUser, async (req, res, next) => {
    try {
      if (!revolutPay) throw new HttpError(503, 'Pagamentos por cartão indisponíveis.');
      const r = await revolutPay.payWithSavedCard(req.user, String(req.params.sessionId), String(req.body.cardId || ''));
      res.json({ ...depositOut(r), fallback: r.fallback, balance: cents(userById(req.user.id).balance_cents) });
    } catch (err) { next(err.ours ? new HttpError(err.status || 400, err.message) : new HttpError(502, `Revolut: ${err.message}`)); }
  });
  app.delete('/api/wallet/cards/:id', requireUser, async (req, res, next) => {
    try {
      if (!revolutPay) throw new HttpError(404, 'Sem cartões guardados.');
      await revolutPay.forgetCard(req.user, String(req.params.id));
      res.json({ ok: true });
    } catch (err) { next(new HttpError(502, `Revolut: ${err.message}`)); }
  });

  const depositOut = (r) => ({
    id: r.id, method: r.method, status: r.status, amount: cents(r.amountCents),
    entity: r.entity, reference: r.reference, expiresAt: r.expiresAt, voucherUrl: r.voucherUrl,
    redirectUrl: r.redirectUrl,
  });

  function demoDeposit(req, res, amount, promo) {
    const method = ['mbway', 'multibanco', 'cartao'].includes(req.body.method) ? req.body.method : 'cartao';
    const label = { mbway: 'MB WAY', multibanco: 'Multibanco', cartao: 'Cartão' }[method];
    const granted = tx(db, () => {
      postTransaction(db, req.user.id, amount, 'deposit', `Depósito ${label} (modo demonstração)`);
      const txId = db.prepare('SELECT last_insert_rowid() AS id').get().id;
      const bonus = onDeposit(db, { userId: req.user.id, amountCents: amount, ref: `demo:${txId}`, method: 'demo', choice: promo });
      grantDepositPromos(db, { userId: req.user.id, amountCents: amount, ref: `demo:${txId}` });
      // Demonstration money never earns a commission unless the operator counts it (test servers).
      onReferredDeposit(db, { userId: req.user.id, amountCents: amount, txId, ref: `demo:${txId}`, demo: true });
      return bonus;
    });
    const u = userById(req.user.id);
    const bonus = !granted ? null : granted.kind === 'casinoFs' ? { name: CAMPAIGN_NAMES.casinoFs, amount: granted.value_cents / 100, spins: granted.spins }
      : granted.kind === 'depositFb' ? { name: CAMPAIGN_NAMES.depositFb, amount: granted.amount_cents / 100, freebet: true } : bonusView(granted);
    res.status(201).json({ balance: cents(u.balance_cents), bonus, user: userOut(u) });
  }

  // ---------- affiliate programme ----------

  // The player's referral link, activation, summary and history (affiliates.js decides everything).
  const affLimiter = createRateLimiter({ windowMs: 60_000, max: 60 });
  const clickLimiter = createRateLimiter({ windowMs: 60 * 60_000, max: 5 });
  const countClick = (req, code) => {
    // One click per visitor and code per hour; never the affiliate's own link counted by bots in a loop.
    if (!clickLimiter(`${req.ip}|${code}`)) return false;
    return db.prepare('UPDATE affiliate_profiles SET clicks = clicks + 1 WHERE referral_code = ?').run(code).changes > 0;
  };
  const affGuard = (req, _res, next) => {
    if (!affLimiter(`${req.ip}|${req.user?.id || ''}`)) return next(new HttpError(429, 'Demasiados pedidos. Tente daqui a pouco.'));
    next();
  };
  app.get('/api/affiliates/me', requireUser, affGuard, (req, res) => res.json(affiliateView(db, req.user.id, { baseUrl: siteUrl(req) })));
  // Recomputes the activation now (after a deposit, the page asks again).
  app.post('/api/affiliates/me/activate', requireUser, affGuard, (req, res) => {
    refreshProfile(db, req.user.id, { actor: req.user.id });
    res.json(affiliateView(db, req.user.id, { baseUrl: siteUrl(req) }));
  });
  app.get('/api/affiliates/me/stats', requireUser, affGuard, (req, res) => res.json(affiliateStats(db, req.user.id)));
  // An NGR affiliate's earnings (only for an enrolled one): this month so far, to receive, paid, months.
  app.get('/api/affiliates/me/earnings', requireUser, affGuard, (req, res) => {
    const p = db.prepare('SELECT enrolled_at, model FROM affiliate_profiles WHERE user_id = ?').get(req.user.id);
    if (!p?.enrolled_at || p.model !== 'revshare') return res.json({ enrolled: false });
    res.json({ enrolled: true, ...affiliateEarnings(db, req.user.id) });
  });
  app.get('/api/affiliates/me/referrals', requireUser, affGuard, (req, res) => {
    res.json(affiliateReferrals(db, req.user.id, { page: req.query.page, size: req.query.size }));
  });
  const COMMISSION_STATES = ['pending', 'approved', 'paid', 'reversed', 'rejected'];
  app.get('/api/affiliates/me/commissions', requireUser, affGuard, (req, res) => {
    const status = COMMISSION_STATES.includes(req.query.status) ? req.query.status : null;
    res.json({ items: affiliateCommissions(db, req.user.id, { status }) });
  });
  app.get('/api/affiliates/me/payouts', requireUser, affGuard, (req, res) => {
    res.json({ items: affiliateCommissions(db, req.user.id, { status: 'paid' }) });
  });
  // A visit through a link the page caught (?ref=CODE): counted, rate-limited, nothing attributed yet.
  app.post('/api/affiliates/track', (req, res) => {
    const code = normalizeCode(req.body?.code);
    if (!affLimiter(`track|${req.ip}`)) throw new HttpError(429, 'Demasiados pedidos.');
    if (!affiliateConfig(db).enabled || !CODE_RE.test(code) || !profileByCode(db, code)) return res.json({ ok: false });
    countClick(req, code);
    res.cookie(REF_COOKIE, code, { httpOnly: true, sameSite: 'lax', secure: config.isProduction, maxAge: REF_DAYS * 86_400_000, path: '/' });
    res.json({ ok: true });
  });

  // ---------- promotions ----------

  // The campaigns (public) and the player's own: bonuses with their rollover, free bets, ledger.
  const gameName = (id) => bigbang?.enabled ? bigbang.gameNameSync(id) : null;
  app.get('/api/promotions', (req, res) => {
    res.json({ campaigns: publicCampaigns(db), mine: req.user ? { ...playerPromos(db, req.user.id, { gameName }), wallets: walletBreakdown(db, req.user.id) } : null });
  });
  // What a deposit of this amount would earn now (the deposit form shows it; the server decides again on payment).
  app.get('/api/promotions/offer', requireUser, (req, res) => {
    const amount = Math.round(Number(String(req.query.amount || '0').replace(',', '.')) * 100);
    const value = Number.isFinite(amount) ? amount : 0;
    const method = str(req.query.method, 20) || null;
    if (req.query.promo === 'freebet') {
      const o = freebetOffer(db, req.user.id, value, { method });
      return res.json({ campaign: o.campaign, name: o.name, freebet: o.freebetCents ? cents(o.freebetCents) : 0, minOdds: o.minOdds, reason: o.reason || null, minDeposit: o.minDeposit ?? null,
        tiers: promoConfig(db).depositFb.tiers });
    }
    if (req.query.promo === 'casino') {
      const o = casinoOffer(db, req.user.id, value, { method });
      return res.json({ campaign: o.campaign, name: o.name, spins: o.spins || 0, spinValue: o.spinValue, bonus: o.valueCents ? cents(o.valueCents) : 0, reason: o.reason || null, minDeposit: o.minDeposit ?? null,
        tiers: promoConfig(db).casinoFs.tiers });
    }
    const o = depositOffer(db, req.user.id, value, { method });
    res.json({ campaign: o.campaign, name: o.name, bonus: o.bonusCents ? cents(o.bonusCents) : 0, reason: o.reason || null, minDeposit: o.minDeposit ?? null });
  });
  app.get('/api/me/casino-rewards', requireUser, (req, res) => {
    res.json(casinoRewardSummary(db, req.user.id));
  });
  app.post('/api/me/casino-rewards/scratch', requireUser, wrap(async (req, res) => {
    const source = req.body?.source === 'wheel' ? 'wheel' : 'weekly';
    const reward = tx(db, () => scratchWeekly(db, req.user.id, { source }));
    res.json({ reward, summary: casinoRewardSummary(db, req.user.id), user: userOut(userById(req.user.id)) });
  }));
  app.post('/api/me/casino-rewards/wheel', requireUser, wrap(async (req, res) => {
    const reward = tx(db, () => spinWeeklyWheel(db, req.user.id));
    res.json({ reward, summary: casinoRewardSummary(db, req.user.id), user: userOut(userById(req.user.id)) });
  }));
  // The player ends the free spins now: winnings above the value given are paid as real money.
  app.post('/api/me/free-spins/:id/claim', requireUser, wrap(async (req, res) => {
    const s = spinsRow(db, Number(req.params.id), req.user.id);
    const paid = s?.status === 'active' && s.palace_cents !== null && casino?.enabled
      ? await settlePalaceSpins(s, { end: true, status: 'closed', reason: 'terminadas pelo jogador' })
      : tx(db, () => claimSpins(db, req.user.id, req.params.id));
    res.json({ paid: cents(paid), user: userOut(userById(req.user.id)) });
  }));
  // The free spins the player has now and the games to pick from (just the picked one once chosen).
  app.get('/api/me/free-spins/active', requireUser, wrap(async (req, res) => {
    const s = activeSpinsOf(req.user.id);
    if (!s || s.expires_at <= nowIso()) return res.json({ freeSpins: null, games: [] });
    const games = [];
    for (const id of playableGames(s)) {
      const g = bb ? await bb.game(id) : null;
      if (g) games.push({ id: g.id, name: g.name, provider: g.provider, image: g.image, bet: cents(spinBet(s, g.id)) });
    }
    res.json({ freeSpins: { ...spinsView(s), chosenGame: s.chosen_game || null }, games });
  }));
  // The player picks the game of the free spins (only that one afterwards).
  app.post('/api/me/free-spins/:id/choose', requireUser, (req, res) => {
    const s = chooseSpinsGame(db, req.user.id, req.params.id, req.body?.gameId);
    res.json({ chosenGame: s.chosen_game });
  });

  // Responsible-gaming limits (stricter at once, looser after 24 h).
  app.get('/api/me/limits', requireUser, (req, res) => res.json({ limits: limitsView(currentLimits(db, req.user)) }));
  app.put('/api/me/limits', requireUser, (req, res) => {
    res.json({ limits: limitsView(setLimits(db, req.user, req.body || {})) });
  });

  // Whether the player may withdraw now (the form shows why not before they try).
  app.get('/api/wallet/withdraw/eligibility', requireUser, (req, res) => res.json(withdrawEligibility(db, req.user)));

  app.post('/api/wallet/withdraw', requireUser, reclaimCasino, wrap(async (req, res) => {
    const amount = parseEuros(req.body.amount, 'Valor do levantamento');
    if (amount < config.limits.minWithdrawCents) throw new HttpError(400, `Levantamento mínimo: €${cents(config.limits.minWithdrawCents)}.`);
    const can = withdrawEligibility(db, req.user);
    if (!can.eligible) throw new HttpError(403, can.message, { code: can.code });
    const iban = str(req.body.iban, 60).replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) throw new HttpError(400, 'IBAN inválido.');
    // Withdrawing while a deposit bonus runs gives the bonus up (the player is asked first).
    const running = activeDepositBonus(db, req.user.id);
    if (running && req.body.forfeitBonus !== true) {
      throw new HttpError(409, `Tem o ${CAMPAIGN_NAMES[running.kind]} ativo (€${cents(running.balance_cents).toFixed(2)} de bónus). Ao levantar, o bónus é cancelado.`, { bonusActive: true });
    }
    // Up to the instant limit it is approved at once; above it the team decides within 24–72 h.
    // With Revolut, from REVOLUT_AUTO_PAYOUT_MIN to _MAX it is also paid at once to the IBAN.
    // The day's total counts: past €200 withdrawn today (Lisbon day), the next one goes to the team as well.
    const withinDay = instantWithdrawal(amount, config.limits.instantWithdrawCents, withdrawnToday(db, req.user.id));
    const autoPay = withinDay && !!revolut?.autoPays(amount);
    const instant = autoPay || withinDay;
    let id;
    const balance = tx(db, () => {
      if (running) cancelBonus(db, running.id, 'levantamento pedido com o bónus ativo');
      const now = nowIso();
      const { lastInsertRowid } = db.prepare(
        'INSERT INTO withdrawals (user_id, amount_cents, iban, status, created_at, decided_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(req.user.id, amount, iban, instant ? 'approved' : 'pending', now, instant ? now : null);
      id = Number(lastInsertRowid);
      return postTransaction(db, req.user.id, -amount, 'withdrawal', instant ? 'Levantamento instantâneo' : 'Pedido de levantamento', `withdrawal:${lastInsertRowid}`);
    });
    const w = autoPay ? await payWithdrawal(id) : null;
    res.status(201).json({ balance: cents(balance), status: w ? w.status : instant ? 'approved' : 'pending', instant: w ? w.status === 'approved' : instant, payout: w?.payout_status || null,
      dailyLimit: !instant && amount <= config.limits.instantWithdrawCents });
  }));

  // ---------- bets ----------

  app.post('/api/bets', requireUser, maintenanceGuard(), reclaimCasino, wrap(async (req, res) => {
    const stakeCents = parseEuros(req.body.stake, 'Valor da aposta');
    const raw = Array.isArray(req.body.selections) ? req.body.selections : [];
    // Each pick is a WinHouse selection or a BETBY player market; the latter is confirmed against the live
    // BETBY market here (async) so a tampered odd/player is rejected before the bet is placed.
    const picks = [];
    for (const s of raw) {
      if (s && s.betby) {
        const b = s.betby;
        const ev = db.prepare("SELECT id, sport, home, away, start_time, status FROM events WHERE id = ?").get(Number(b.eventId));
        if (!ev) throw new HttpError(404, 'Jogo não encontrado.');
        let odds = Number(s.odds); let side = b.side || null; let betbyEventId = null; let marketName = b.marketName || null;
        // A player price is only taken once confirmed against the live BETBY market.
        if (!betbyCollector?.on) throw new HttpError(409, 'Mercados de jogador indisponíveis de momento.');
        {
          const gf = await goalApi?.link?.(ev).catch(() => null);
          const altNames = gf ? [{ home: gf.home?.name, away: gf.away?.name }] : [];
          const m = betbyCollector.matchEvent({ sport: ev.sport, home: ev.home, away: ev.away, start: ev.start_time, altNames });
          if (!m) throw new HttpError(409, 'Jogo sem correspondência na BETBY.');
          const live = await betbyCollector.footballPlayerMarkets(m.event).catch(() => []);
          const market = live.find((x) => String(x.marketId) === String(b.marketId) && x.kind === b.kind);
          const outcome = market?.outcomes.find((o) => o.name === b.player);
          if (!market || !outcome) throw new HttpError(409, 'Mercado/jogador já não disponível na BETBY.');
          if (outcome.blocked || !(outcome.odd > 1)) throw new HttpError(409, 'Seleção suspensa.');
          odds = Math.min(odds > 1 ? odds : outcome.odd, outcome.odd); // never above the current BETBY odd
          betbyEventId = m.event.id; marketName = market.marketName;
        }
        // The side is GOAL-API-relative (from the lineup); null lets settlement match the player on either team.
        picks.push({ betby: { eventId: ev.id, marketId: b.marketId, kind: b.kind, player: String(b.player || '').slice(0, 80), side, betbyEventId, marketName }, odds });
      } else {
        picks.push({ selectionId: s?.selectionId, odds: s?.odds });
      }
    }
    const freebetId = req.body.freebetId ? Number(req.body.freebetId) : null;
    // A card of "Melhores escolhas": its boost, while the card is still offered with these picks.
    let pick = null;
    if (req.body.mode === 'builder' && req.body.pickKey) {
      // The match's scorers too: the cards are drawn with them (a card is found again only from the same draw).
      const first = picks.find((p) => p.selectionId);
      const ev = first ? db.prepare('SELECT event_id FROM selections WHERE id = ?').get(Number(first.selectionId))?.event_id : null;
      pick = matchPicks.boostOf(String(req.body.pickKey).slice(0, 120), picks, ev ? await scorersOf(ev) : null);
      if (!pick) throw new HttpError(409, 'Esta escolha já não está disponível com boost. Atualize a página do jogo.');
    }
    const selOf = db.prepare('SELECT s.market, s.code, e.sport FROM selections s JOIN events e ON e.id = s.event_id WHERE s.id = ?');
    const hidden = hiddenMarkets();
    if (picks.some((p) => { const r = selOf.get(Number(p.selectionId)); return r && isHidden(hidden, r.sport, r); })) {
      throw new HttpError(409, 'Este mercado já não está disponível. Retire-o do boletim.');
    }
    let betIds;
    try {
      betIds = tx(db, () => placeBets(db, req.user, { mode: req.body.mode, stakeCents, picks, freebetId, pick }));
    } catch (err) {
      logRefusal(db, req.user.id, err); // a bet refused by a risk limit is kept for the alerts
      throw err;
    }
    // A ready-made bet keeps where it came from (its ticket shows it): a winning accumulator or a featured builder.
    const origin = { multiple: 'acca', builder: 'combo' }[req.body.mode] === req.body.origin ? req.body.origin : null;
    if (origin && !pick) for (const id of betIds) db.prepare('UPDATE bets SET origin = ? WHERE id = ?').run(origin, id);
    const u = userById(req.user.id);
    res.status(201).json({ betIds, balance: cents(u.balance_cents), user: userOut(u) });
  }));

  // The player's tickets; open ones carry their cash-out offer (worked out here, on current prices).
  app.get('/api/bets', requireUser, (req, res) => {
    const rows = db.prepare('SELECT * FROM bets WHERE user_id = ? ORDER BY id DESC LIMIT 100').all(req.user.id);
    // Tickets with a BETBY player leg have no cash out (we settle those ourselves, not on a live price).
    const hasBetby = new Set(db.prepare(`SELECT DISTINCT bet_id FROM betby_legs WHERE bet_id IN (${rows.map(() => '?').join(',') || 'NULL'})`).all(...rows.map((b) => b.id)).map((r) => r.bet_id));
    const offers = new Map(rows.filter((b) => b.status === 'open' && !hasBetby.has(b.id)).map((b) => [b.id, offerView(cashoutOffer(db, b))]));
    res.json({ bets: withLegs(rows).map((b) => (offers.has(b.id) ? { ...b, cashout: offers.get(b.id) } : b)) });
  });
  // BETBY player markets of one of our football games (what WinHouse does not offer), with player names
  // and odds, each mapped to the settle-able market kind. Public (odds), used by the match page.
  // The player-market answer is the same for everyone opening a game and is costly to build (one GOAL
  // link + one BETBY per-event fetch + one GOAL lineups). Keep it a few seconds so the pre-fetch that
  // fires on tap warms it and the real open reads it at once. Live games change faster, so a shorter hold.
  const betbyMktCache = new Map(); // eventId -> { at, payload, ttl }
  async function betbyMarketsOf(id) {
    const cached = betbyMktCache.get(id);
    if (cached && Date.now() - cached.at < cached.ttl) return cached.payload;
    const keep = (payload, ttl = 12_000) => {
      if (betbyMktCache.size > 300) betbyMktCache.clear();
      betbyMktCache.set(id, { at: Date.now(), payload, ttl });
      return payload;
    };
    if (!betbyCollector?.on) return keep({ markets: [] });
    const ev = db.prepare("SELECT id, sport, home, away, start_time, status FROM events WHERE id = ? AND sport = 'futebol'").get(id);
    if (!ev || (ev.status !== 'scheduled' && ev.status !== 'live')) return keep({ markets: [] });
    // The GOAL API fixture of our game (its team names align with WinHouse) is a second match key for BETBY.
    const gf = await goalApi?.link?.(ev).catch(() => null);
    const altNames = gf ? [{ home: gf.home?.name, away: gf.away?.name }] : [];
    const m = betbyCollector.matchEvent({ sport: ev.sport, home: ev.home, away: ev.away, start: ev.start_time, altNames });
    if (!m) return keep({ markets: [] });
    const pm = await betbyCollector.footballPlayerMarkets(m.event).catch(() => []);
    // Which players are on each team, so the UI can put team A on the left and team B on the right.
    // Lineups only exist near kick-off / in play, so skip the request (GOAL API budget) when far out.
    const nearKO = ev.status === 'live' || (ev.start_time && Date.parse(ev.start_time) - Date.now() < 75 * 60_000);
    const lu = nearKO ? await goalApi?.lineups?.(ev).catch(() => null) : null;
    const slug = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    const surname = (s) => { const t = slug(s).split(' ').filter(Boolean); return t[t.length - 1] || ''; };
    const homeSet = new Set((lu?.names?.home || []).map(slug));
    const awaySet = new Set((lu?.names?.away || []).map(slug));
    const homeSur = new Set((lu?.names?.home || []).map(surname));
    const awaySur = new Set((lu?.names?.away || []).map(surname));
    const sideOf = (name) => {
      const s = slug(name); const sur = surname(name);
      if (homeSet.has(s) || homeSur.has(sur)) { if (!(awaySet.has(s) || awaySur.has(sur))) return 'home'; }
      if (awaySet.has(s) || awaySur.has(sur)) { if (!(homeSet.has(s) || homeSur.has(sur))) return 'away'; }
      return null;
    };
    const markets = pm.map((mk) => ({
      marketId: mk.marketId, kind: mk.kind, name: mk.marketName,
      outcomes: mk.outcomes.filter((o) => o.name && o.odd > 1 && !o.blocked).map((o) => ({ player: o.name, odds: o.odd, side: sideOf(o.name) })),
    })).filter((mk) => mk.outcomes.length);
    // Sides are GOAL-API-relative (= our event's home/away), the same basis settlement uses.
    // Live odds move quickly, so hold a live game's answer only briefly; a scheduled one can rest longer.
    return keep(
      { markets, betbyEventId: m.event.id, teams: { home: ev.home, away: ev.away }, haveLineups: Boolean(lu && (lu.names.home.length || lu.names.away.length)) },
      ev.status === 'live' ? 8_000 : 20_000,
    );
  }
  app.get('/api/events/:id/betby-markets', wrap(async (req, res) => res.json(await betbyMarketsOf(Number(req.params.id)))));
  // A match's anytime scorers for "Melhores escolhas" ([{ marketId, kind, player, odds, side: '1' | '2' | null }]),
  // or null when BETBY does not answer in time (the cards then go without player legs).
  async function scorersOf(id) {
    if (!betbyCollector?.on) return null;
    const timeout = new Promise((r) => { setTimeout(() => r(null), 4000).unref?.(); });
    const payload = await Promise.race([betbyMarketsOf(id).catch(() => null), timeout]);
    const mk = payload?.markets?.find((m) => m.kind === 'anytime_scorer');
    if (!mk) return payload ? [] : null;
    return mk.outcomes.map((o) => ({ marketId: mk.marketId, kind: mk.kind, player: o.player, odds: o.odds,
      side: o.side === 'home' ? '1' : o.side === 'away' ? '2' : (sideOfPlayer(o.player, id)) }));
  }
  // A player's team from a lineup GOAL API has shown before ('1' / '2'), or null.
  function sideOfPlayer(name, eventId) {
    const team = goalApi?.playerTeam?.(name);
    if (!team) return null;
    const ev = db.prepare('SELECT home, away FROM events WHERE id = ?').get(eventId);
    if (!ev) return null;
    const words = (t) => new Set(String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter((w) => w.length > 2));
    const T = words(team);
    const hits = (n) => [...words(n)].filter((w) => T.has(w)).length;
    const h = hits(ev.home); const a = hits(ev.away);
    return h > a ? '1' : a > h ? '2' : null;
  }

  // Place a BETBY player bet (we settle it ourselves from GOAL API). Single selection, own wallet.
  app.post('/api/betby-bets', requireUser, maintenanceGuard(), reclaimCasino, wrap(async (req, res) => {
    if (!betbyBets) throw new HttpError(503, 'Indisponível.');
    const b = req.body || {};
    const ev = db.prepare("SELECT id, sport, home, away, start_time, status FROM events WHERE id = ?").get(Number(b.eventId));
    if (!ev) throw new HttpError(404, 'Jogo não encontrado.');
    // Re-read the live BETBY markets so the odd/player are confirmed server-side (anti-tamper).
    let liveMarkets = null; let side = b.side || null;
    if (betbyCollector?.on) {
      const m = betbyCollector.matchEvent({ sport: ev.sport, home: ev.home, away: ev.away, start: ev.start_time });
      if (m) {
        liveMarkets = await betbyCollector.footballPlayerMarkets(m.event).catch(() => null);
        if (!side) side = m.swapped ? 'away' : 'home';
      }
    }
    const stakeCents = parseEuros(b.stake, 'Valor da aposta');
    const id = betbyBets.place(req.user, {
      eventId: ev.id, marketId: b.marketId, marketKind: b.kind, player: String(b.player || '').slice(0, 80),
      side, odds: Number(b.odds), stakeCents, _liveMarkets: liveMarkets,
    });
    const u = userById(req.user.id);
    res.status(201).json({ id, balance: cents(u.balance_cents), user: userOut(u) });
  }));

  // The player's own BETBY bets.
  app.get('/api/betby-bets', requireUser, (req, res) => {
    const rows = betbyBets ? betbyBets.listForUser(req.user.id, 100) : [];
    res.json({ bets: rows.map((r) => ({
      id: r.id, eventId: r.event_id, event: r.event_name, eventStatus: r.event_status, startTime: r.start_time,
      score: r.home_score != null && r.away_score != null ? `${r.home_score}-${r.away_score}` : null,
      market: r.market_name, player: r.player, odds: r.odds_x100 / 100, stake: cents(r.stake_cents),
      status: r.status, payout: cents(r.payout_cents), note: r.note, createdAt: r.created_at, settledAt: r.settled_at,
    })) });
  });

  // Sharing a ticket: a link anyone can open (#/b/<token>) with its picks, odds and result.
  app.post('/api/bets/:id/share', requireUser, (req, res) => {
    const b = db.prepare('SELECT id, share_token FROM bets WHERE id = ? AND user_id = ?').get(Number(req.params.id), req.user.id);
    if (!b) throw new HttpError(404, 'Aposta não encontrada.');
    let token = b.share_token;
    if (!token) {
      token = randomBytes(6).toString('base64url');
      db.prepare('UPDATE bets SET share_token = ? WHERE id = ? AND share_token IS NULL').run(token, b.id);
      token = db.prepare('SELECT share_token FROM bets WHERE id = ?').get(b.id).share_token;
    }
    res.json({ token, url: `${req.protocol}://${req.get('host')}/#/b/${token}` });
  });
  // A shared ticket, as its owner sees it (no account details): the picks still open carry their
  // selection, so the visitor can copy them into the slip.
  app.get('/api/shared-bets/:token', (req, res) => {
    const b = db.prepare('SELECT * FROM bets WHERE share_token = ?').get(String(req.params.token).slice(0, 40));
    if (!b) throw new HttpError(404, 'Este bilhete já não está disponível.');
    const [t] = withLegs([b]);
    const sel = db.prepare(`SELECT s.id FROM selections s JOIN events e ON e.id = s.event_id
      WHERE s.event_id = ? AND s.market = ? AND s.code = ? AND s.active = 1 AND e.status = 'scheduled' AND e.start_time > ?`);
    const legs = t.legs.map((l) => ({ ...l, selectionId: sel.get(l.eventId, l.market, l.code, nowIso())?.id || null }));
    const { manual, id, ...ticket } = t;
    res.json({ ticket: { ...ticket, legs } });
  });
  // Cash out: checked, then (in play) held for the acceptance delay and checked again before paying.
  app.post('/api/bets/:id/cashout', requireUser, maintenanceGuard(), reclaimCasino, async (req, res, next) => {
    const id = Number(req.params.id);
    if (cashoutPending.has(id)) return next(new HttpError(409, 'Já há um pedido de cash out em curso para esta aposta.'));
    cashoutPending.add(id);
    try {
      const seen = Math.round(Number(req.body?.value) * 100);
      const offer = precheck(db, req.user.id, id);
      const delay = offer.live ? cashoutConfig(db).liveDelaySeconds * 1000 : 0;
      if (delay) await new Promise((ok) => setTimeout(ok, delay));
      const r = tx(db, () => cashOut(db, req.user.id, id, seen));
      res.json({ value: cents(r.valueCents), balance: cents(r.balance), user: userOut(userById(req.user.id)) });
    } catch (err) { next(err); } finally { cashoutPending.delete(id); }
  });

  const playedCopy = db.prepare(`SELECT id, home, away, status, home_score, away_score, clock, source FROM events
    WHERE sport = ? AND id <> ? AND status IN ('live', 'finished') AND start_time BETWEEN ? AND ?`);
  function withLegs(bets) {
    if (!bets.length) return [];
    const ids = bets.map((b) => b.id);
    const legs = db.prepare(
      `SELECT l.id, l.bet_id, l.event_id, l.market, l.code, l.odds_x100, l.status, l.early, l.early_goals, e.sport, e.home, e.away, e.competition, e.home_score, e.away_score,
              e.status AS event_status, e.start_time, e.clock, e.source
         FROM bet_legs l JOIN events e ON e.id = l.event_id WHERE l.bet_id IN (${ids.map(() => '?').join(',')}) ORDER BY l.id`
    ).all(...ids);
    // BETBY player legs of the same tickets (we settle them ourselves), shaped like a leg for the UI.
    const blegs = db.prepare(
      `SELECT bl.id, bl.bet_id, bl.event_id, bl.market_name, bl.player, bl.odds_x100, bl.status, e.sport, e.home, e.away, e.competition,
              e.home_score, e.away_score, e.status AS event_status, e.start_time, e.clock
         FROM betby_legs bl JOIN events e ON e.id = bl.event_id WHERE bl.bet_id IN (${ids.map(() => '?').join(',')}) ORDER BY bl.id`
    ).all(...ids);
    const betbyLegsOf = (betId) => blegs.filter((l) => l.bet_id === betId).map((l) => ({
      id: `bb${l.id}`, match: `${shortTeam(l.home, l.sport) || l.home} vs ${shortTeam(l.away, l.sport) || l.away}`,
      competition: l.competition, market: 'betby', marketName: l.market_name, code: null, label: l.player, odds: l.odds_x100 / 100,
      status: l.status, score: l.home_score === null ? null : `${l.home_score} - ${l.away_score}`, eventStatus: l.event_status,
      eventId: l.event_id, sport: l.sport, startTime: l.start_time, source: 'betby',
      clock: l.event_status === 'live' ? cappedClock(l.sport, l.clock || null, l.start_time) : null,
    }));
    // A pick whose game the feed is playing as a second listing (another id, its own row): the ticket
    // shows that copy's clock and score, and links to it, until the two are joined or it is settled.
    for (const l of legs) {
      if (l.event_status !== 'scheduled' || !(Date.parse(l.start_time) <= Date.now())) continue;
      const at = Date.parse(l.start_time);
      const copies = playedCopy.all(l.sport, l.event_id, new Date(at - 3 * 3_600_000).toISOString(), new Date(at + 3 * 3_600_000).toISOString())
        .filter((c) => sameGame(c, l));
      if (copies.length !== 1) continue;
      const c = copies[0];
      Object.assign(l, { event_status: c.status, home_score: c.home_score, away_score: c.away_score, clock: c.clock, source: c.source, shown_id: c.id });
    }
    return bets.map((b) => ({
      id: b.id, type: b.type, stake: cents(b.stake_cents), totalOdds: b.total_odds, potential: cents(b.potential_cents),
      status: b.status, payout: cents(b.payout_cents), createdAt: b.created_at, settledAt: b.settled_at,
      freebet: cents(b.freebet_stake_cents || 0), bonusStake: cents(b.bonus_stake_cents || 0), protected: !!b.protected,
      ref: `BT62-${String(b.id).padStart(6, '0')}`, manual: b.manual_at ? { at: b.manual_at, note: b.manual_note } : null,
      boostPct: b.boost_pct || 0, boost: cents(b.boost_cents || 0), earlyGoals: b.early_goals || null,
      // 'pick' (Melhores escolhas), 'acca' (Apostas vencedoras), 'combo' (Construa o seu ganho) or null.
      origin: b.pick_key ? 'pick' : b.origin || null,
      pickPct: b.pick_pct || 0,
      legs: legs.filter((l) => l.bet_id === b.id).map((raw) => { const nat = nationalSides(raw.home, raw.away); return nat ? { ...raw, home: nat.home.pt, away: nat.away.pt } : raw; }).map((l) => ({
        id: l.id, match: `${shortTeam(l.home, l.sport) || l.home} vs ${shortTeam(l.away, l.sport) || l.away}`, competition: l.competition, market: l.market,
        marketName: l.market === 'x' ? splitSpecial(l.code)?.group || MARKETS.x.name : MARKETS[l.market] ? marketName(l.sport, l.market) + (PERIOD_MARKETS.has(l.market) && splitPeriod(l.code) ? ` — ${periodLabel(l.sport, splitPeriod(l.code).period)}` : '') : l.market,
        code: l.code, label: selectionLabel(l.market, l.code, shortTeam(l.home, l.sport) || l.home, shortTeam(l.away, l.sport) || l.away), odds: l.odds_x100 / 100,
        status: l.status, early: !!l.early, earlyGoals: l.early_goals || null, score: l.home_score === null ? null : `${l.home_score} - ${l.away_score}`, eventStatus: l.event_status,
        eventId: l.shown_id || l.event_id, sport: l.sport, startTime: l.start_time,
        // In play: the clock as the match pages show it (the WinHouse tracker knows "Intervalo", "45+2'").
        clock: l.event_status === 'live' ? cappedClock(l.sport, (l.source === 'winhouse' && winhouseTracker?.clockOf?.(l.shown_id || l.event_id)) || l.clock || null, l.start_time) : null,
      })).concat(betbyLegsOf(b.id)),
    }));
  }

  // ---------- casino ----------

  // BigBang seamless wallet: the provider reads the balance and sends each bet / win (server to
  // server, signed with our API key; checked in bigbang.js). Configure both URLs on the key in
  // BigBang's dashboard: <site>/api/casino/bb/user and <site>/api/casino/bb/balance. The previous
  // platform's paths (/api/casino/bigbang/user-data, /balance-change) answer too: a key whose URLs
  // still name them keeps working once its domain points here.
  app.get(['/api/casino/bb/user', '/api/casino/bigbang/user-data'], (req, res) => {
    if (!bigbang?.enabled) return res.status(503).json({ error: 'casino disabled' });
    const r = bigbang.walletUser(str(req.query.username, 80));
    res.status(r.status).json(r.body);
  });
  app.post(['/api/casino/bb/balance', '/api/casino/bigbang/balance-change'], (req, res) => {
    if (!bigbang?.enabled) return res.status(503).json({ error: 'casino disabled' });
    const r = bigbang.walletChange(req.body);
    if (r.status !== 200) console.warn(`bigbang balance_change ${req.body?.transaction_id}: ${r.body.error}`);
    res.status(r.status).json(r.body);
  });

  // BigBang (seamless wallet) when its key is set; otherwise the older transfer-mode aggregator.
  const bb = bigbang?.enabled ? bigbang : null;
  const casinoOn = () => !!bb || (casino && casino.enabled);
  const casinoError = (err) => {
    if (err instanceof HttpError) return err;
    return new HttpError(502, err.message || 'Erro no servidor de jogos.');
  };
  // (A function declaration: routes registered further up use it too.)
  function wrap(fn) {
    return async (req, res, next) => {
      try { await fn(req, res); } catch (err) { next(casinoError(err)); }
    };
  }

  app.get('/api/casino/games', wrap(async (req, res) => {
    if (!casinoOn()) return res.json({ enabled: false, games: [], providers: [], total: 0 });
    const q = req.query;
    const data = await (bb || casino).gamesPage({ offset: q.offset, limit: q.limit, provider: str(q.provider, 20), category: str(q.category, 20), q: str(q.q, 60) });
    // Players get a generic message; the operator sees the provider's reason.
    if (data.error && req.user?.role !== 'admin') data.error = 'O casino está temporariamente indisponível.';
    res.json(data);
  }));

  // The lobby (BigBang): rows of games — Populares, Novos, Slots, Ao vivo, Crash — 10 each.
  app.get('/api/casino/lobby', wrap(async (req, res) => {
    if (!casinoOn() || !bb) return res.json({ enabled: casinoOn(), rows: [] });
    await seasonal.ensure(() => bb.games());
    const data = await collections.intoLobby(await bb.lobby({ n: 10 }), (id) => bb.game(id));
    if (data.error && req.user?.role !== 'admin') data.error = 'O casino está temporariamente indisponível.';
    res.json(data);
  }));

  if (bb) setTimeout(() => seasonal.ensure(() => bb.games()), 5_000).unref?.();

  // One game: its card, games of the same provider and whether the player's free spins work in it.
  app.get('/api/casino/game/:id', wrap(async (req, res) => {
    if (!bb) throw new HttpError(404, 'Jogo não encontrado.');
    const g = await bb.game(req.params.id);
    if (!g) throw new HttpError(404, 'Jogo não encontrado.');
    const s = req.user ? db.prepare("SELECT * FROM casino_spins WHERE user_id = ? AND status = 'active' AND expires_at > ? ORDER BY id LIMIT 1").get(req.user.id, nowIso()) : null;
    const eligible = !!s && playableGames(s).includes(g.id);
    // The spins left, the bet each is played at in this game (€0.20, €0.10…) and what they have won.
    res.json({ game: g, related: await bb.related(g), freeSpins: s ? { id: s.id, eligible, balance: cents(spinsBalance(s)), spinsLeft: s.spins_left ?? s.spins, won: cents(s.won_cents || 0), spins: s.spins, spinValue: cents(eligible ? spinBet(s, g.id) : s.spin_value_cents) } : null });
  }));

  // One wallet: the balance shown while playing is the casino balance (the ClassicBet part is 0).
  app.get('/api/casino/wallet', requireUser, wrap(async (req, res) => {
    if (!casinoOn()) throw new HttpError(503, 'Casino não configurado.');
    if (bb) {
      // Seamless: the money never leaves Bet62. A free-spins game shows the free-spins balance.
      // A Palace slot open (Transfer mode): the balance is in that casino meanwhile.
      const s = req.query.fs ? spinsRow(db, Number(req.query.fs), req.user.id) : null;
      const u = userById(req.user.id);
      if (u.casino_active) casinoSeen.set(u.id, Date.now());
      const away = u.casino_active && casino?.enabled ? await casino.casinoBalanceCents(u) : 0;
      // Free spins: the rounds left (what the player sees), what they won, and whether they ended.
      if (s && s.status === 'active' && s.palace_cents !== null && casino?.enabled) await settlePalaceSpins(s);
      const f = s && spinsRow(db, s.id, req.user.id);
      // betTooHigh: the player bet above the fixed bet a moment ago (refused at BigBang, counted as several spins at Palace).
      const warned = f?.bet_warn_at && Date.now() - Date.parse(f.bet_warn_at) < 15_000;
      const fs = f ? { spinsLeft: f.status === 'active' ? Math.max(0, f.spins_left ?? 0) : 0, spins: f.spins, won: cents(f.status === 'active' ? f.won_cents || 0 : f.paid_cents || 0),
        bet: cents(spinBet(f, f.chosen_game)), betTooHigh: !!warned, palace: f.palace_cents !== null && f.palace_cents !== undefined,
        ended: f.status !== 'active' } : null;
      return res.json({ balance: cents(userById(req.user.id).balance_cents + away), freeSpins: fs, inCasino: !!u.casino_active });
    }
    const u = userById(req.user.id);
    if (u.casino_active) casinoSeen.set(u.id, Date.now());
    const casinoCents = u.casino_active ? await casino.casinoBalanceCents(u) : 0;
    res.json({ balance: cents(u.balance_cents + casinoCents), inCasino: !!u.casino_active });
  }));

  // The game page asks this ahead: the player exists at BigBang before "Jogar", so the game opens
  // with one call to BigBang (only the launch).
  app.post('/api/casino/prepare', requireUser, wrap(async (req, res) => {
    if (bb) await bb.ensurePlayer(playerToken(req.user.id)).catch(() => {});
    res.json({ ok: true });
  }));

  // Opens a game: "Testar" (demo, virtual money, no account needed), "Jogar" (the player's
  // balance) or the free spins (their own balance, only in the eligible games).
  app.post('/api/casino/launch', maintenanceGuard(true), wrap(async (req, res) => {
    if (!casinoOn()) throw new HttpError(503, 'Casino não configurado.');
    const origin = `${req.protocol}://${req.get('host')}`;
    if (bb) {
      const g = await bb.game(req.body.gameId);
      if (!g) throw new HttpError(404, 'Jogo não encontrado.');
      const returnUrl = `${origin}/casino-return.html`;
      // A Palace slot (split mode): Transfer mode — the balance goes into that casino while it plays.
      if (g.source === 'palace') {
        if (req.body.demo) throw new HttpError(400, 'Este jogo não tem modo demonstração.');
        if (!req.user) throw new HttpError(401, 'Inicie sessão para jogar com dinheiro real.');
        if (!casino?.enabled) throw new HttpError(503, 'Casino Palace não configurado.');
        if (req.body.freeSpins) {
          let fs = spinsRow(db, Number(req.body.freeSpins), req.user.id);
          if (!fs || fs.status !== 'active' || fs.expires_at <= nowIso()) throw new HttpError(400, 'Estas Free Spins já não estão disponíveis.');
          fs = chooseSpinsGame(db, req.user.id, fs.id, g.id); // the Palace slot the player picked
          // Free spins play directly on the Palace game (Transfer mode): the value goes to the player's
          // free-spins account there (first launch); only the picked game opens.
          const fund = fs.palace_cents === null ? fs.value_cents : 0;
          if (fund) db.prepare('UPDATE casino_spins SET palace_cents = ?, palace_pending = 0, palace_at = ? WHERE id = ? AND palace_cents IS NULL').run(fund, nowIso(), fs.id);
          let out;
          try {
            out = await casino.fsEnterGame(userById(req.user.id), { providerId: g.palace.providerId, gameCode: g.palace.code, returnUrl, fundCents: fund,
              spinBetCents: spinBet(fs, g.id) });
          } catch (err) {
            if (fund) db.prepare('UPDATE casino_spins SET palace_cents = NULL WHERE id = ?').run(fs.id);
            throw err;
          }
          notePlayed(req.user.id, g.id);
          return res.json({ url: out.url, freeSpins: { id: fs.id, spinsLeft: fs.spins_left, spins: fs.spins }, balance: cents(userById(req.user.id).balance_cents), transfer: true });
        }
        const pu = userById(req.user.id);
        if (pu.balance_cents <= 0 && !pu.casino_active) throw new HttpError(400, 'Saldo insuficiente. Faça um depósito para jogar.', { needsDeposit: true });
        casinoSeen.set(pu.id, Date.now());
        const { url, casinoCents } = await casino.enterGame(pu, { providerId: g.palace.providerId, gameCode: g.palace.code, returnUrl });
        notePlayed(pu.id, g.id);
        return res.json({ url, balance: cents(casinoCents), transfer: true });
      }
      if (req.body.demo) {
        if (g.demo === false) throw new HttpError(400, 'Este jogo é só com dinheiro real (ao vivo / Premium): não tem modo demonstração.');
        return res.json({ url: await bb.launch({ gameId: g.id, demo: true, returnUrl }), demo: true });
      }
      if (!req.user) throw new HttpError(401, 'Inicie sessão para jogar com dinheiro real.');
      const u = userById(req.user.id);
      if (u.excluded_until && u.excluded_until > nowIso()) throw new HttpError(403, 'A sua conta está em autoexclusão. O casino está bloqueado.');
      if (req.body.freeSpins) {
        const s = spinsRow(db, Number(req.body.freeSpins), u.id);
        if (!s || s.status !== 'active' || s.expires_at <= nowIso()) throw new HttpError(400, 'Estas Free Spins já não estão disponíveis.');
        // Free spins play on Palace when enabled (it locks the bet and refuses an over-bet); the main
        // casino stays on BigBang. Falls back to BigBang only if the game is not on Palace.
        const twin = getSetting(db, 'casino.fsPalace', false) === true && casino?.enabled ? await bb.palaceTwin(g.id).catch(() => null) : null;
        if (twin) {
          const fs = chooseSpinsGame(db, u.id, s.id, g.id);
          const fund = fs.palace_cents === null ? fs.value_cents : 0;
          if (fund) db.prepare('UPDATE casino_spins SET palace_cents = ?, palace_pending = 0, palace_at = ? WHERE id = ? AND palace_cents IS NULL').run(fund, nowIso(), fs.id);
          let out;
          try {
            out = await casino.fsEnterGame(userById(u.id), { providerId: twin.providerId, gameCode: twin.code, returnUrl, fundCents: fund, spinBetCents: spinBet(fs, g.id) });
          } catch (err) {
            if (fund) db.prepare('UPDATE casino_spins SET palace_cents = NULL WHERE id = ?').run(fs.id);
            throw err;
          }
          notePlayed(u.id, g.id);
          return res.json({ url: out.url, freeSpins: { id: fs.id, spinsLeft: fs.spins_left, spins: fs.spins }, balance: cents(userById(u.id).balance_cents), transfer: true });
        }
        chooseSpinsGame(db, u.id, s.id, g.id); // the picked game is the only one from now on
        // Open the game already at the free-spin bet (e.g. €0.10) where BigBang's bet-lock param is set.
        const url = await bb.launch({ gameId: g.id, token: playerToken(u.id, s.id), returnUrl, betCents: spinBet(s, g.id) });
        notePlayed(u.id, g.id);
        return res.json({ url, freeSpins: { id: s.id, spinsLeft: s.spins_left ?? s.spins, spins: s.spins }, balance: cents(u.balance_cents) });
      }
      if (u.balance_cents <= 0) throw new HttpError(400, 'Saldo insuficiente. Faça um depósito para jogar.', { needsDeposit: true });
      const url = await bb.launch({ gameId: g.id, token: playerToken(u.id), returnUrl });
      notePlayed(u.id, g.id);
      return res.json({ url, balance: cents(u.balance_cents) });
    }
    if (!req.user) throw new HttpError(401, 'Inicie sessão para continuar.');
    const providerId = Number(req.body.providerId);
    const gameCode = str(req.body.gameCode, 80);
    if (!Number.isInteger(providerId) || !gameCode) throw new HttpError(400, 'Jogo inválido.');
    // The game runs in an iframe; its "home" button lands on a page that sends the tab back to the casino.
    casinoSeen.set(req.user.id, Date.now());
    const { url, casinoCents } = await casino.enterGame(req.user, { providerId, gameCode, returnUrl: `${origin}/casino-return.html` });
    res.json({ url, balance: cents(casinoCents) });
  }));

  // Leaving the game: the balance comes back to the ClassicBet wallet.
  app.post('/api/casino/close', requireUser, wrap(async (req, res) => {
    // Free spins on the Palace casino: what is left there is read back (ended when played out).
    await settlePalaceSpins(activeSpinsOf(req.user.id)).catch((err) => console.error(`free spins palace: ${err.message}`));
    // BigBang never holds the balance; a Palace game (alone, or in split mode) does while open.
    if (!casino?.enabled || !userById(req.user.id).casino_active) return res.json({ amount: 0, balance: cents(userById(req.user.id).balance_cents) });
    const amountCents = await casino.leaveGame(req.user);
    app.locals.watchStranded?.(req.user.id); // a round that crashed mid-spin may settle shortly after: re-check
    res.json({ amount: cents(amountCents), balance: cents(userById(req.user.id).balance_cents) });
  }));

  // ---------- admin ----------

  const admin = express.Router();
  admin.use(requireAdmin);
  mountInstagramRoutes({ app, admin, db });

  // ---------- Instagram content centre (igcontent.js) ----------
  // OpenAI analyses the site's own games four times a day and writes the captions; each banner waits for a
  // person's approval in the operations panel (or, in automatic mode, is published after the same checks).
  // Every OpenAI call is counted (pictures, text, searches, voice) and stopped at the daily caps set in the panel.
  const aiUsage = createAiUsage(db, { limits: () => { const c = igConfig(db); return { maxImagesPerDay: c.maxImagesPerDay, maxTextPerDay: c.maxTextPerDay }; } });
  const igcOpenAI = createOpenAI({ apiKey: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL || undefined, guard: (kind) => aiUsage.guard(kind), onUsage: (u) => aiUsage.record(u) });
  app.locals.aiUsage = aiUsage;
  const igc = igContent || createIgContent(db, {
    openai: igcOpenAI,
    tokenStore: () => { try { return createInstagramTokenStore(db, { key: process.env.INSTAGRAM_TOKEN_ENCRYPTION_KEY }); } catch { return null; } },
    shownSql: (a) => shownSql(a), publicBase: config.publicUrl, log: (m) => console.warn(`[instagram-conteudos] ${m}`),
    // The same sources as the site's game cards: each side's badge, its kit colours, and the GOAL API insights.
    // A team's badge: the feed's (BETBY / WinHouse), GOAL API's, the one kept from API-Football / TheSportsDB — and when
    // none is known yet, looked up now (TheSportsDB, then API-Football within its daily quota) instead of a plain shirt.
    badgesOf: async (e) => {
      const known = (s) => teamLogo(e.source, e[`${s}_team_ext`]) || (e.source === 'betby' ? winhouseBadge(e.sport, e[s]) : null) || goalApi?.badge?.(e)?.[s] || teamLogos?.get?.(e.sport, e[s])?.logo || null;
      const within = (p) => Promise.race([Promise.resolve(p).catch(() => null), new Promise((ok) => setTimeout(() => ok(null), 15_000).unref?.())]);
      const out = { home: known('home'), away: known('away') };
      // 1) The whole game in API-Sports' games of its day (both teams matched together: different spellings are fine).
      if ((!out.home || !out.away) && teamLogos?.pairNow) {
        const pair = (await within(teamLogos.pairNow(e.sport, e.home, e.away, e.start_time))) || {};
        out.home ||= pair.home || null; out.away ||= pair.away || null;
      }
      // 2) Each missing team by its name (TheSportsDB, then API-Sports' team search).
      const side = async (s) => out[s] || (await within(teamLogos?.fetchNow?.(e.sport, e[s]))) || null;
      const [home, away] = await Promise.all([side('home'), side('away')]);
      return { home, away };
    },
    // Badges kept on this server (/team-logo/<id>, /league-logo/…): read without a request.
    localImage: async (path) => {
      const m = /^\/team-logo\/([0-9a-f]{20})$/.exec(path);
      if (m) return teamLogos?.file?.(m[1]) || null;
      const l = /^\/league-logo\/[\w-]+\?s=([\w]+)&n=([^&]*)$/.exec(path);
      if (l) return (await teamLogos?.sportLeagueLogo?.(l[1], decodeURIComponent(l[2]), '')?.catch?.(() => null)) || null;
      return null;
    },
    kitOf: (e, s) => houseKit(e.sport, e[s]) || teamLogos?.get?.(e.sport, e[s])?.colors || null,
    leagueLogoOf: (e) => leagueLogo(e.source, e.league_ext) || goalApi?.leagueBadge?.(e)
      || (e.sport !== 'futebol' && teamLogos?.sportLeagueLogo ? `/league-logo/x?s=${e.sport}&n=${encodeURIComponent(e.competition || '')}` : null), // NBA, NHL… from API-Sports
    insightsOf: (e) => (goalApi?.covers?.(e) ? goalApi.insights(e) : null),
  });
  app.locals.igContent = igc;
  // The banner Meta downloads to publish (an unguessable key per post; nothing else is reachable this way).
  app.get('/ig-media/:key.jpg', (req, res) => {
    const img = /^[a-f0-9]{36}$/.test(req.params.key) ? igc.publicImage(req.params.key) : null;
    if (!img) return res.status(404).end();
    res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400' }).send(Buffer.from(img));
  });
  const igWrap = (fn) => async (req, res, next) => {
    try { await fn(req, res); } catch (err) { next(err instanceof HttpError ? err : new HttpError(err?.status || 500, err?.message || 'Erro na central de conteúdos.')); }
  };
  const igId = (req) => { const n = Number(req.params.id); if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, 'Id inválido.'); return n; };
  const who = (req) => req.user?.email || `admin ${req.user?.id}`;
  admin.get('/ig-content', (_req, res) => res.json(igc.overview()));
  admin.post('/ig-content/config', igWrap(async (req, res) => {
    // Automatic publishing is switched on only by a technical admin (an operations login cannot).
    saveIgConfig(db, req.body || {}, { canAuto: req.user.admin_scope !== 'ops' });
    res.json(igc.overview());
  }));
  // An analysis with AI images takes a minute or two: started in the background, the panel refreshes to follow it.
  admin.post('/ig-content/run', igWrap(async (req, res) => {
    if (!igc.analyseInBackground({ trigger: 'manual', actor: who(req) })) throw new HttpError(409, 'Já está a correr uma análise. Aguarde que termine.');
    res.json({ started: true, ...igc.overview() });
  }));
  admin.post('/ig-content/runs/:id/retry', igWrap(async (req, res) => {
    igId(req);
    if (!igc.analyseInBackground({ trigger: 'repetir', actor: who(req) })) throw new HttpError(409, 'Já está a correr uma análise. Aguarde que termine.');
    res.json({ started: true, ...igc.overview() });
  }));
  admin.post('/ig-content/posts/:id/approve', igWrap(async (req, res) => { const post = await igc.publish(igId(req), { actor: who(req) }); res.json({ post: { id: post.id, status: post.status, error: post.error, permalink: post.permalink }, ...igc.overview() }); }));
  admin.post('/ig-content/posts/:id/retry', igWrap(async (req, res) => { const post = await igc.publish(igId(req), { actor: who(req) }); res.json({ post: { id: post.id, status: post.status, error: post.error, permalink: post.permalink }, ...igc.overview() }); }));
  admin.post('/ig-content/posts/:id/reject', igWrap(async (req, res) => { igc.reject(igId(req), { actor: who(req), reason: String(req.body?.reason || '') }); res.json(igc.overview()); }));
  admin.post('/ig-content/posts/:id/caption', igWrap(async (req, res) => { igc.editCaption(igId(req), String(req.body?.caption || ''), { actor: who(req) }); res.json(igc.overview()); }));
  admin.post('/ig-content/posts/:id/redo', igWrap(async (req, res) => {
    const style = ['crests', 'players'].includes(req.body?.style) ? req.body.style : null;
    await igc.redo(igId(req), { actor: who(req), style });
    res.json(igc.overview());
  }));
  // ---------- AI studio: a chat with OpenAI that makes promotion images (igstudio.js) ----------
  const studio = createIgStudio(db, {
    openai: igcOpenAI, igContent: igc,
    models: () => { const c = igConfig(db); return { text: c.model, image: c.imageModel, quality: c.imageQuality }; },
    // The site's real promotions, so OpenAI never invents a value (only the ones running, with their names).
    promotions: () => {
      const cfg = promoConfig(db);
      return Object.fromEntries(Object.entries(CAMPAIGN_NAMES).filter(([k]) => cfg[k] && campaignOpen(cfg[k]))
        .map(([k, name]) => { const { startAt, endAt, active, games, gameBets, ...terms } = cfg[k]; return [k, { nome: name, ...terms }]; }));
    },
    log: (m) => console.warn(`[estudio-ia] ${m}`),
  });
  // Games stuck "live" (stuckfix.js): what there is, and closing those without open bets.
  admin.get('/fix/stuck', (_req, res) => res.json(stuckReport(db)));
  // Games closed in a break between periods (basketball, hockey, volleyball…) with bets settled on them: to review.
  admin.get('/fix/early-closed', (_req, res) => res.json({ games: earlyClosed(db), stillLive: betbyFeed?.closedEarly?.() || [] }));
  admin.post('/fix/stuck', (_req, res) => res.json({ ...fixStuck(db), settlement: settlement.runOnce() }));
  admin.get('/ig-content/usage', (_req, res) => res.json(aiUsage.report()));
  admin.get('/ig-content/studio', (_req, res) => res.json({ chats: studio.chats(), openai: !!igcOpenAI.enabled }));
  admin.get('/ig-content/studio/:id', igWrap(async (req, res) => res.json(studio.chat(igId(req)))));
  admin.post('/ig-content/studio/send', igWrap(async (req, res) => {
    const r = studio.send(req.body?.chatId || null, req.body?.text, { actor: who(req) });
    res.json({ chatId: r.chatId });
  }));
  admin.post('/ig-content/studio/:id/delete', igWrap(async (req, res) => { studio.remove(igId(req)); res.json({ chats: studio.chats() }); }));
  admin.get('/ig-content/studio/messages/:id/image', (req, res) => {
    const img = studio.image(Number(req.params.id));
    if (!img) return res.status(404).end();
    res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=300' }).send(Buffer.from(img));
  });
  admin.post('/ig-content/studio/messages/:id/approval', igWrap(async (req, res) => {
    const post = studio.toApproval(igId(req), { actor: who(req), caption: req.body?.caption ? String(req.body.caption).slice(0, 2200) : null });
    res.json({ postId: post.id });
  }));
  // ---------- Jarvis's watch over the data providers (feedwatch.js): incidents, push alerts, a diagnosis ----------
  const feedWatch = createFeedWatch(db, {
    sources: () => ({ primary: primarySource(db), betby: betbyCollector, betbyFeed, winhouseFeed }),
    push, openai: igcOpenAI, model: () => igConfig(db).model, log: (m) => console.warn(`[vigia] ${m}`),
    skipPush: adminAlerts ? ['winhouse'] : [], // WinHouse outages are already pushed by the admin alerts
  });
  app.locals.feedWatch = feedWatch;
  // Games stuck "live" that nobody bet on (any source): closed by themselves every 10 minutes.
  app.locals.startStuckFix = () => {
    const run = () => { try { fixStuck(db, { log: (m) => console.log(`[presos] ${m}`) }); } catch (err) { console.warn(`[presos] ${err.message}`); } };
    setTimeout(run, 90_000).unref?.();
    setInterval(run, 10 * 60_000).unref?.();
  };
  admin.get('/feedwatch', igWrap(async (_req, res) => {
    if (!feedWatch.report().checkedAt) await feedWatch.tick();
    res.json(feedWatch.report());
  }));

  // ---------- the panel's AI assistant (opsassistant.js): web search + the site's own figures, voice ----------
  // Totals only (never a player's personal data) and drafts only (nothing published, no money moved).
  const lisbonDayStart = (ms) => {
    const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
    const off = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Lisbon', timeZoneName: 'shortOffset' }).formatToParts(new Date(ms)).find((x) => x.type === 'timeZoneName')?.value || 'GMT';
    const m = /GMT([+-]\d+)?/.exec(off);
    return new Date(Date.parse(`${d}T00:00:00Z`) - (Number(m?.[1] || 0) * 3_600_000)).toISOString();
  };
  const eur = (c) => Math.round(Number(c || 0)) / 100;
  const periodRange = (p) => {
    const t = Date.now();
    const today = lisbonDayStart(t);
    if (p === 'ontem') return { from: lisbonDayStart(Date.parse(today) - 3_600_000), to: today, label: 'ontem' };
    if (p === '7dias') return { from: new Date(t - 7 * 86_400_000).toISOString(), to: new Date(t + 1000).toISOString(), label: 'últimos 7 dias' };
    if (p === '30dias') return { from: new Date(t - 30 * 86_400_000).toISOString(), to: new Date(t + 1000).toISOString(), label: 'últimos 30 dias' };
    return { from: today, to: new Date(t + 1000).toISOString(), label: 'hoje (desde as 00:00 de Lisboa)' };
  };
  const STYLE_OF = { so_emblemas: 'crests', com_atletas: 'players' };
  const assistantTools = {
    estatisticas_site: {
      description: 'Números do site num período: registos, utilizadores online agora, visitas, depósitos, levantamentos, apostas desportivas, casino, receita bruta, saldos. Só totais.',
      parameters: { type: 'object', properties: { periodo: { type: 'string', enum: ['hoje', 'ontem', '7dias', '30dias'] } }, required: ['periodo'], additionalProperties: false },
      run: ({ periodo }) => {
        const { from, to, label } = periodRange(periodo);
        const one = (sql, ...p) => db.prepare(sql).get(...p);
        const tx = (type) => one('SELECT COUNT(*) AS n, COALESCE(SUM(ABS(amount_cents)), 0) AS s FROM transactions WHERE type = ? AND created_at >= ? AND created_at < ?', type, from, to);
        const dep = tx('deposit'); const cb = tx('casino_bet'); const cw = tx('casino_win');
        const bets = one('SELECT COUNT(*) AS n, COALESCE(SUM(stake_cents), 0) AS s FROM bets WHERE created_at >= ? AND created_at < ?', from, to);
        const settled = one("SELECT COALESCE(SUM(stake_cents), 0) AS s, COALESCE(SUM(payout_cents), 0) AS p FROM bets WHERE status <> 'open' AND created_at >= ? AND created_at < ?", from, to);
        const wdDone = one("SELECT COUNT(*) AS n, COALESCE(SUM(amount_cents), 0) AS s FROM withdrawals WHERE status = 'approved' AND decided_at >= ? AND decided_at < ?", from, to);
        const wdPending = one("SELECT COUNT(*) AS n, COALESCE(SUM(amount_cents), 0) AS s FROM withdrawals WHERE status = 'pending'");
        const v = visits.report();
        return {
          periodo: label,
          registos_novos: one("SELECT COUNT(*) AS n FROM users WHERE role = 'user' AND created_at >= ? AND created_at < ?", from, to).n,
          utilizadores_total: one("SELECT COUNT(*) AS n FROM users WHERE role = 'user'").n,
          online_agora: { pessoas_no_site: v.online?.now ?? null, com_sessao_iniciada: v.online?.signed ?? null, paginas_mais_vistas: v.online?.pages || [] },
          visitas: { hoje: v.today ?? null, ontem: v.yesterday ?? null },
          jogadores_ativos: one("SELECT COUNT(DISTINCT user_id) AS n FROM transactions WHERE type IN ('bet', 'casino_bet') AND created_at >= ? AND created_at < ?", from, to).n,
          depositos: { quantidade: dep.n, total_eur: eur(dep.s) },
          levantamentos_pagos: { quantidade: wdDone.n, total_eur: eur(wdDone.s) },
          levantamentos_pendentes_agora: { quantidade: wdPending.n, total_eur: eur(wdPending.s) },
          apostas_desportivas: { quantidade: bets.n, apostado_eur: eur(bets.s), receita_bruta_das_ja_resolvidas_eur: eur(settled.s - settled.p) },
          casino: { apostado_eur: eur(cb.s), ganhos_pagos_eur: eur(cw.s), receita_bruta_eur: eur(cb.s - cw.s) },
          apostas_em_aberto_agora: one("SELECT COUNT(*) AS n FROM bets WHERE status = 'open'").n,
          saldos_dos_clientes_eur: eur(one('SELECT COALESCE(SUM(balance_cents), 0) AS s FROM users').s),
        };
      },
    },
    tarefas_pendentes: {
      description: 'O que está à espera da equipa agora: levantamentos por aprovar, documentos KYC por validar, jogos acabados com apostas por liquidar, publicações do Instagram por aprovar.',
      run: () => {
        const one = (sql) => db.prepare(sql).get();
        return {
          levantamentos_por_aprovar: one("SELECT COUNT(*) AS n FROM withdrawals WHERE status = 'pending'").n,
          kyc_por_validar: one("SELECT COUNT(*) AS n FROM users WHERE kyc_status = 'pending'").n,
          jogos_terminados_com_apostas_por_liquidar: one("SELECT COUNT(DISTINCT l.event_id) AS n FROM bet_legs l JOIN events e ON e.id = l.event_id WHERE l.status = 'open' AND e.status IN ('finished', 'cancelled')").n,
          instagram_por_aprovar: one("SELECT COUNT(*) AS n FROM ig_posts WHERE status = 'pending'").n,
          instagram_com_falha: one("SELECT COUNT(*) AS n FROM ig_posts WHERE status IN ('failed', 'stale')").n,
        };
      },
    },
    jogos_do_site: {
      description: 'Jogos que estão no site (a decorrer ou a começar nas próximas horas) com as odds do mercado principal. Pode filtrar por texto (equipa ou competição).',
      parameters: { type: 'object', properties: { horas: { type: 'integer', minimum: 1, maximum: 72 }, texto: { type: 'string' } }, required: ['horas', 'texto'], additionalProperties: false },
      run: ({ horas = 12, texto = '' }) => {
        const until = new Date(Date.now() + Math.min(72, Math.max(1, Number(horas) || 12)) * 3_600_000).toISOString();
        const q = `%${String(texto || '').trim().toLowerCase()}%`;
        const rows = db.prepare(`SELECT e.id, e.sport, e.competition, e.home, e.away, e.start_time, e.status, e.home_score, e.away_score FROM events e
          WHERE (e.status = 'live' OR (e.status = 'scheduled' AND e.start_time > ? AND e.start_time < ?)) AND ${shownSql('e.')}
            AND (? = '%%' OR lower(e.home || ' ' || e.away || ' ' || e.competition) LIKE ?)
          ORDER BY e.status = 'live' DESC, e.start_time LIMIT 30`).all(new Date().toISOString(), until, q, q);
        const odds = db.prepare("SELECT market, code, odds_x100 FROM selections WHERE event_id = ? AND market IN ('1x2', 'ml') AND active = 1");
        const hm = (iso) => new Intl.DateTimeFormat('pt-PT', { timeZone: 'Europe/Lisbon', dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));
        return { jogos: rows.map((e) => ({ desporto: e.sport, competicao: e.competition, jogo: `${e.home} - ${e.away}`, inicio_lisboa: hm(e.start_time), estado: e.status,
          resultado: e.status === 'live' ? `${e.home_score ?? 0}-${e.away_score ?? 0}` : undefined,
          odds: Object.fromEntries(odds.all(e.id).map((o) => [o.code, o.odds_x100 / 100])) })), total: rows.length };
      },
    },
    instagram_conta: {
      description: 'A conta de Instagram ligada: seguidores, número de publicações e o estado das publicações da central de conteúdos.',
      run: async () => {
        const ours = db.prepare("SELECT status, COUNT(*) AS n FROM ig_posts GROUP BY status").all();
        const out = { publicacoes_da_central: Object.fromEntries(ours.map((r) => [r.status, r.n])) };
        try {
          const saved = createInstagramTokenStore(db, { key: process.env.INSTAGRAM_TOKEN_ENCRYPTION_KEY }).read();
          const igIdNow = saved?.instagramAccounts?.[0]?.id || saved?.userId;
          if (!saved?.accessToken || !igIdNow) return { ...out, ligada: false };
          const u = new URL(`https://graph.facebook.com/v27.0/${igIdNow}`);
          u.searchParams.set('fields', 'username,followers_count,follows_count,media_count');
          u.searchParams.set('access_token', saved.accessToken);
          const r = await fetch(u);
          const b = await r.json().catch(() => ({}));
          if (!r.ok || b.error) return { ...out, ligada: true, erro_meta: String(b.error?.message || r.status).slice(0, 200) };
          return { ...out, ligada: true, conta: b.username, seguidores: b.followers_count, a_seguir: b.follows_count, publicacoes: b.media_count };
        } catch (err) { return { ...out, erro: String(err?.message || err).slice(0, 200) }; }
      },
    },
    criar_publicacoes_instagram: {
      description: 'Começa agora uma análise dos jogos do site que cria publicações (Stories) para o Instagram. Ficam à espera de aprovação; nada é publicado. '
        + 'estilo: "so_emblemas" = cartaz só com os emblemas dos clubes, sem pessoas; "com_atletas" = com dois atletas fictícios; omitido = o da Configuração.',
      parameters: { type: 'object', properties: { estilo: { type: 'string', enum: ['so_emblemas', 'com_atletas'] } }, additionalProperties: false },
      run: ({ estilo } = {}, { actor }) => (igc.analyseInBackground({ trigger: 'assistente', actor, style: STYLE_OF[estilo] || null })
        ? { ok: true, mensagem: `Análise iniciada (1–2 min)${estilo ? `, cartazes ${estilo === 'so_emblemas' ? 'só com emblemas' : 'com atletas'}` : ''}. As publicações aparecem em Instagram → Para aprovar.`, acao: { pagina: 'instagram', tab: 'fila', texto: 'Abrir “Para aprovar”' } }
        : { ok: false, mensagem: 'Já está a correr uma análise.' }),
    },
    refazer_cartazes: {
      description: 'Refaz os cartazes das publicações de jogos que estão em “Para aprovar”, com o estilo pedido ("so_emblemas" = só emblemas, sem pessoas; "com_atletas"). '
        + 'Cada cartaz custa uma imagem da OpenAI. Pode indicar o número (id) de uma publicação; sem id refaz todas as que esperam aprovação (até 8).',
      parameters: { type: 'object', properties: { estilo: { type: 'string', enum: ['so_emblemas', 'com_atletas'] }, id: { type: 'integer' } }, required: ['estilo'], additionalProperties: false },
      run: ({ estilo, id }, { actor }) => {
        const ids = id ? [Number(id)] : db.prepare("SELECT id FROM ig_posts WHERE status = 'pending' AND COALESCE(kind, 'game') <> 'promo' ORDER BY id DESC LIMIT 8").all().map((r) => r.id);
        if (!ids.length) return { ok: false, mensagem: 'Não há publicações de jogos à espera de aprovação.' };
        (async () => { for (const x of ids) { try { await igc.redo(x, { actor, style: STYLE_OF[estilo] }); } catch (err) { console.warn(`[jarvis] refazer ${x}: ${err.message}`); } } })();
        return { ok: true, mensagem: `A refazer ${ids.length} cartaz(es) ${estilo === 'so_emblemas' ? 'só com emblemas' : 'com atletas'} (1–2 min cada). Aparecem em Instagram → Para aprovar.`, acao: { pagina: 'instagram', tab: 'fila', texto: 'Abrir “Para aprovar”' } };
      },
    },
    criar_imagem_promocao: {
      description: 'Pede ao Estúdio IA uma imagem de promoção (ex.: “Story do 1.º depósito: 20 € dá 100 free spins, fundo dourado”). '
        + 'Para mudar a última imagem criada (“muda o fundo para azul”, “põe o texto maior”) usa alterar_ultima=true. Fica no Estúdio para rever.',
      parameters: { type: 'object', properties: { pedido: { type: 'string' }, alterar_ultima: { type: 'boolean', description: 'true = alterar a última imagem/conversa do Estúdio em vez de começar uma nova' } }, required: ['pedido'], additionalProperties: false },
      run: ({ pedido, alterar_ultima: edit }, { actor }) => {
        const last = edit ? studio.chats()[0] : null;
        if (last?.working) return { ok: false, mensagem: 'A última imagem ainda está a ser feita; espera um pouco.' };
        const r = studio.send(last ? last.id : null, String(pedido || ''), { actor });
        return { ok: true, mensagem: `${last ? 'Alteração pedida' : 'Pedido enviado'} ao Estúdio IA (1–2 min). Aviso quando estiver pronta.`, acao: { pagina: 'instagram', tab: 'criar', chat: r.chatId, texto: 'Abrir o Estúdio IA' } };
      },
    },
    estado_fornecedores: {
      description: 'Estado dos fornecedores de dados desportivos (BETBY, WinHouse) e do que o site faz com eles: se respondem, se a importação corre, '
        + 'se os jogos ao vivo se atualizam, se há jogos para apostar, se as apostas são liquidadas. Inclui incidentes abertos e recentes com diagnóstico.',
      run: async () => {
        if (!feedWatch.report().checkedAt) await feedWatch.tick();
        const r = feedWatch.report();
        return { verificado_em: r.checkedAt, fonte_principal: primarySource(db), verificacoes: r.checks.map(({ title, ok, detail }) => ({ verificacao: title, ok, detalhe: detail })),
          incidentes_abertos: r.open.map((i) => ({ problema: i.title, desde: i.startedAt, detalhe: i.detail, diagnostico: i.diagnosis })),
          resolvidos_recentes: r.recent.slice(0, 5).map((i) => ({ problema: i.title, de: i.startedAt, ate: i.endedAt })) };
      },
    },
    corrigir_jogos_presos: {
      description: 'Jogos presos “ao vivo” (o fornecedor deixou de os enviar ou marcou-os como terminados/incompletos, ou já passaram da duração do desporto). Com confirmar=false mostra o que há e o que seria feito; '
        + 'com confirmar=true FECHA os que não têm apostas (como terminados; nada é pago nem cobrado). Só usa confirmar=true depois de a pessoa dizer claramente que sim '
        + 'nesta conversa. Os que têm apostas NUNCA são fechados com resultado inventado: ficam em Operação → Liquidação para alguém pôr o resultado real.',
      parameters: { type: 'object', properties: { confirmar: { type: 'boolean' } }, required: ['confirmar'], additionalProperties: false },
      run: ({ confirmar }) => {
        const liq = { pagina: 'liquidacao', texto: 'Abrir Liquidação' };
        if (!confirmar) {
          const r = stuckReport(db);
          return { presos: r.total, sem_apostas_a_fechar: r.semApostas, com_apostas_para_liquidacao: r.comApostas, exemplos: r.exemplosSemApostas, com_apostas: r.exemplosComApostas,
            nota: r.semApostas ? 'Pede confirmação antes de fechar.' : 'Nada para fechar automaticamente.', ...(r.comApostas ? { acao: liq } : {}) };
        }
        const r = fixStuck(db, { log: (m) => console.log(`[jarvis] ${m}`) });
        const settled = settlement.runOnce();
        return { fechados: r.fechados, com_apostas_por_liquidar: r.comApostas, com_apostas: r.exemplosComApostas, liquidacao_automatica: settled,
          mensagem: `${r.fechados} jogos fechados.${r.comApostas ? ` ${r.comApostas} com apostas esperam o resultado real em Liquidação.` : ''}`, ...(r.comApostas ? { acao: liq } : {}) };
      },
    },
    consumo_openai: {
      description: 'Quanto a BET62 está a gastar na OpenAI (estimativa): hoje e este mês, por funcionalidade (cartazes, Estúdio, Jarvis, voz…), e os limites diários.',
      run: () => aiUsage.report(),
    },
    jogos_liquidados_a_meio: {
      description: 'Jogos de basquetebol, hóquei, voleibol e futebol americano da BETBY que foram fechados num intervalo entre períodos (erro já corrigido) '
        + 'e têm apostas liquidadas com o placar desse momento. Para cada um: placar guardado, porquê parece incompleto, apostas e valor pago. '
        + 'Não muda nada: a correção (reabrir os bilhetes e liquidar com o resultado real) faz-se em Operação → Apostas.',
      run: () => {
        const games = earlyClosed(db);
        const live = betbyFeed?.closedEarly?.() || [];
        return { jogos: games.slice(0, 30), total: games.length, ainda_a_decorrer_na_betby: live.slice(0, 20),
          nota: games.length || live.length ? 'Rever cada bilhete em Operação → Apostas (Reabrir) e liquidar com o resultado final real.' : 'Nenhum jogo com apostas fechado a meio nos últimos 30 dias.',
          ...(games.length || live.length ? { acao: { pagina: 'apostas', texto: 'Abrir Apostas' } } : {}) };
      },
    },
    mercados_do_jogo: {
      description: 'Os mercados que a BETBY manda para UM jogo e porque estão abertos, com cadeado ou fora do site (BETBY bloqueou, sem odd, lista completa velha, '
        + 'já não vem, decidido / período acabado…), com o estado do jogo na BETBY (ex.: prolongamento). jogo = número do jogo (#/jogo/N) ou o nome de uma equipa. '
        + 'filtro (opcional) mostra só os mercados cujo nome o contém (ex.: "prolongamento", "penáltis").',
      parameters: { type: 'object', properties: { jogo: { type: 'string' }, filtro: { type: 'string' } }, required: ['jogo'], additionalProperties: false },
      run: ({ jogo, filtro }) => {
        if (!betbyFeed?.gameReport) return { erro: 'Importador BETBY não iniciado.' };
        const q = String(jogo || '').trim().replace(/^.*jogo\//, '');
        let ref = /^\d+$/.test(q) ? q : null;
        if (!ref) {
          const like = `%${q.replace(/[%_]/g, '')}%`;
          const row = db.prepare(`SELECT id FROM events WHERE source = 'betby' AND (home LIKE ? OR away LIKE ?)
            ORDER BY (status = 'live') DESC, ABS(julianday(start_time) - julianday('now')) LIMIT 1`).get(like, like);
          if (!row) return { erro: `Nenhum jogo BETBY com "${q}".` };
          ref = String(row.id);
        }
        const r = betbyFeed.gameReport(ref);
        if (r.error) return { erro: r.error };
        const f = String(filtro || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const keep = (m) => !f || String(m.name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(f);
        const ESTADO = { 31: 'intervalo', 32: 'à espera do prolongamento', 33: 'intervalo do prolongamento', 41: '1.ª parte do prolongamento', 42: '2.ª parte do prolongamento', 34: 'à espera dos penáltis', 50: 'penáltis', 6: '1.ª parte', 7: '2.ª parte', 100: 'terminado', 110: 'terminado após prolongamento', 120: 'terminado após penáltis' };
        const ms = Number(String(r.betbyStatus || '').split('/')[1]);
        return { jogo: r.game, numero: r.id, estado_no_site: r.status, no_feed_betby: r.inFeed, estado_betby: ESTADO[ms] || r.betbyStatus,
          lista_completa: r.full ? `${r.full.markets} mercados, recebida há ${r.full.ageS ?? '?'} s, ${r.full.fresh ? 'válida' : 'VELHA'}` : 'ainda não pedida',
          pedidos_a_betby: r.pace ? `${r.pace.got}/${r.pace.asked} responderam no último ciclo${r.pace.pausedUntil ? `, em pausa até ${r.pace.pausedUntil}` : ''}` : null,
          mercados_no_site: r.markets.filter(keep).map((m) => ({ mercado: m.name, abertas: `${m.open}/${m.n}`, origem: m.source, motivos: m.reasons })),
          enviados_mas_fora_do_site: (r.notShown || []).filter(keep).map((m) => ({ mercado: m.name || `(id ${m.id})`, porque: m.why })) };
      },
    },
    procurar_no_feed: {
      description: 'Porque é que um jogo, liga, país ou equipa não aparece no site: procura no feed da BETBY (ao vivo e pré-jogo) e diz, para cada jogo, '
        + 'se entrou no site e, se não, porquê (liga fora da lista, feminino, formação, virtual, sem odds…). Ex.: "B. League", "PBA", "Nagasaki".',
      parameters: { type: 'object', properties: { procura: { type: 'string' } }, required: ['procura'], additionalProperties: false },
      run: ({ procura }) => {
        if (!betbyFeed?.findInFeed) return { erro: 'Importador BETBY não iniciado.' };
        const games = betbyFeed.findInFeed(String(procura || '').slice(0, 80));
        if (!games.length) return { encontrados: 0, nota: 'A BETBY não está a enviar nenhum jogo com esse nome (nem ao vivo nem pré-jogo).' };
        const byWhy = {};
        for (const g of games) { const k = g.why || (g.ourId ? (g.status === 'live' || g.status === 'scheduled' ? (g.open ? 'no site' : 'no site mas sem odds abertas') : `no site (${g.status})`) : 'ainda não importado'); byWhy[k] = (byWhy[k] || 0) + 1; }
        return { encontrados: games.length, resumo: byWhy,
          jogos: games.slice(0, 12).map((g) => ({ jogo: g.game, competicao: g.competition, feed: g.feed, inicio: g.start, motivo_fora: g.why, no_site: !!g.ourId, estado: g.status, odds_abertas: g.open, mercados_no_feed: g.feedMarkets })) };
      },
    },
    ajuda_painel: {
      description: 'Onde e como se faz/configura algo nos painéis da BET62 (operação /operacao e técnico /admin): promoções, levantamentos, equipa, Instagram, ligas, manutenção, chaves… Usa ANTES da pesquisa na web para perguntas sobre o nosso painel.',
      parameters: { type: 'object', properties: { pergunta: { type: 'string' } }, required: ['pergunta'], additionalProperties: false },
      run: ({ pergunta }) => {
        const found = searchGuide(pergunta);
        return found.length ? { encontrado: found } : { encontrado: [], nota: 'Nada no guia do painel para isto: diz que não sabes onde fica ou pesquisa na web se for um serviço externo.' };
      },
    },
    ver_criacoes: {
      description: 'Estado das últimas imagens pedidas ao Estúdio IA (a fazer, pronta, textos verificados, já na fila de aprovação) e quantas publicações esperam aprovação.',
      run: () => ({
        estudio: studio.chats().slice(0, 3).map((c) => {
          const m = studio.chat(c.id).messages.filter((x) => x.role === 'assistant').pop();
          return { conversa: c.title, a_fazer: c.working, ultima_resposta: String(m?.text || '').slice(0, 300), imagem_pronta: !!m?.image,
            textos_verificados: m?.image ? !!m.verify?.ok : null, problemas: m?.verify?.ok ? [] : (m?.verify?.problems || []).slice(0, 3), na_fila_de_aprovacao: !!m?.postId };
        }),
        publicacoes_por_aprovar: db.prepare("SELECT COUNT(*) AS n FROM ig_posts WHERE status = 'pending'").get().n,
      }),
    },
    enviar_imagem_para_aprovacao: {
      description: 'Envia a última imagem pronta do Estúdio IA para a fila “Para aprovar” do Instagram (não publica: uma pessoa aprova depois). Só se os textos da imagem estiverem verificados.',
      run: (_a, { actor }) => {
        const c = studio.chats()[0];
        if (!c) return { ok: false, mensagem: 'Ainda não há imagens no Estúdio.' };
        if (c.working) return { ok: false, mensagem: 'A imagem ainda está a ser feita.' };
        const m = studio.chat(c.id).messages.filter((x) => x.role === 'assistant' && x.image).pop();
        if (!m) return { ok: false, mensagem: 'A última conversa do Estúdio não tem imagem.' };
        if (m.postId) return { ok: true, mensagem: `Já está na fila de aprovação (#${m.postId}).`, acao: { pagina: 'instagram', tab: 'fila', texto: 'Abrir “Para aprovar”' } };
        const post = studio.toApproval(m.id, { actor });
        return { ok: true, mensagem: `Enviada para aprovação (#${post.id}). Ainda não foi publicada.`, acao: { pagina: 'instagram', tab: 'fila', texto: 'Abrir “Para aprovar”' } };
      },
    },
  };
  const assistant = createOpsAssistant({ openai: igcOpenAI, tools: assistantTools, model: () => igConfig(db).model, log: (m) => console.warn(`[assistente] ${m}`) });
  admin.post('/assistant/ask', igWrap(async (req, res) => {
    res.json(await assistant.ask({ messages: req.body?.messages, actor: who(req), staff: req.user.admin_scope === 'ops' ? 'ops' : 'full' }));
  }));
  const voiceIn = (body) => {
    const b64 = String(body?.audio || '');
    if (!b64 || b64.length > 11_000_000) throw new HttpError(400, 'Áudio em falta ou longo demais (máx. ~1 minuto).');
    const mime = /^audio\/[\w.+-]+$/.test(String(body?.mime || '').split(';')[0]) ? String(body.mime).split(';')[0] : 'audio/webm';
    return igcOpenAI.transcribe({ audio: Buffer.from(b64, 'base64'), mime });
  };
  admin.post('/assistant/transcribe', igWrap(async (req, res) => {
    res.json({ text: (await voiceIn(req.body)).text });
  }));
  // Conversation by voice, one round trip: what was said → the answer (short, spoken style) → the answer's audio.
  admin.post('/assistant/talk', igWrap(async (req, res) => {
    const heard = (await voiceIn(req.body)).text;
    if (!heard || heard.replace(/[\s.,!?…]/g, '').length < 2) return res.json({ heard: '' }); // silence or noise
    const history = (Array.isArray(req.body?.messages) ? req.body.messages : []).slice(-15);
    const r = await assistant.ask({ messages: [...history, { role: 'user', content: heard }], actor: who(req), staff: req.user.admin_scope === 'ops' ? 'ops' : 'full', voice: true });
    let audio = '';
    try { audio = Buffer.from(await igcOpenAI.speech({ text: r.text.replace(/https?:\/\/\S+/g, '') })).toString('base64'); } catch (err) { console.warn(`[assistente] voz: ${err.message}`); }
    res.json({ heard, ...r, audio });
  }));
  admin.post('/assistant/speak', igWrap(async (req, res) => {
    const text = String(req.body?.text || '').replace(/https?:\/\/\S+/g, '').slice(0, 3800);
    if (!text.trim()) throw new HttpError(400, 'Sem texto.');
    res.set({ 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' }).send(await igcOpenAI.speech({ text }));
  }));

  admin.get('/ig-content/posts/:id/image', (req, res) => {
    const img = igc.image(Number(req.params.id));
    if (!img) return res.status(404).end();
    res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=300' }).send(Buffer.from(img));
  });
  // Audit log: every mutating admin action (who, what, when), for internal control.
  db.exec(`CREATE TABLE IF NOT EXISTS admin_audit (
    id INTEGER PRIMARY KEY, admin_id INTEGER, admin_email TEXT, method TEXT, path TEXT, detail TEXT, ip TEXT, created_at TEXT NOT NULL)`);
  const REDACT = /pass|secret|token|code|data|file|image|iban|refresh/i; // never store these values
  const auditDetail = (body) => {
    if (!body || typeof body !== 'object') return '';
    const out = {};
    for (const [k, v] of Object.entries(body)) {
      if (REDACT.test(k)) out[k] = '···';
      else if (v && typeof v === 'object') out[k] = Array.isArray(v) ? `[${v.length}]` : '{…}';
      else out[k] = String(v).slice(0, 80);
    }
    return JSON.stringify(out).slice(0, 400);
  };
  admin.use((req, _res, next) => {
    // Reads sent as POST (counting a campaign's recipients, simulating commissions) are not changes.
    if (req.method !== 'GET' && req.method !== 'HEAD' && !/\/2fa(\/|$)/.test(req.path) && !/^\/(?:campaigns\/count|affiliates\/revshare\/simulate|assistant\/(?:ask|transcribe|speak|talk))$/.test(req.path)) {
      try {
        db.prepare('INSERT INTO admin_audit (admin_id, admin_email, method, path, detail, ip, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .run(req.user.id, req.user.email, req.method, req.path, auditDetail(req.body), req.ip || null, nowIso());
      } catch (err) { console.warn(`[audit] ${err.message}`); }
    }
    next();
  });
  // The audit trail for the panel (most recent first).
  admin.get('/audit', (req, res) => {
    const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 200));
    res.json({ entries: db.prepare('SELECT id, admin_email AS admin, method, path, detail, ip, created_at AS at FROM admin_audit ORDER BY id DESC LIMIT ?').all(limit) });
  });

  // ---------- the team: technical and operations logins (only the technical panel manages it) ----------
  const staffOut = (u) => ({ id: u.id, name: u.name, email: u.email, staff: u.admin_scope === 'ops' ? 'ops' : 'full', twoFa: !!u.totp_on, blocked: !!u.banned_at, createdAt: u.created_at });
  const teamOnly = (req) => { if (req.user.admin_scope === 'ops') throw new HttpError(403, 'Só o painel técnico gere a equipa.'); };
  admin.get('/staff', (req, res) => {
    teamOnly(req);
    res.json({ staff: db.prepare("SELECT * FROM users WHERE role = 'admin' OR admin_scope IS NOT NULL ORDER BY role = 'admin' DESC, id").all().map(staffOut) });
  });
  // A new operations (or technical) login: its own email and password, never a player's account.
  admin.post('/staff', (req, res) => {
    teamOnly(req);
    const email = String(req.body?.email || '').trim().toLowerCase();
    const name = String(req.body?.name || '').trim().slice(0, 80);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const scope = req.body?.staff === 'full' ? null : 'ops';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Email inválido.');
    if (name.length < 2) throw new HttpError(400, 'Indique o nome.');
    if (password.length < 10) throw new HttpError(400, 'A palavra-passe tem de ter pelo menos 10 caracteres.');
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) throw new HttpError(409, 'Já existe uma conta com este email.');
    const id = Number(db.prepare("INSERT INTO users (email, name, birthdate, password_hash, role, admin_scope, created_at) VALUES (?, ?, '1970-01-01', ?, 'admin', ?, ?)")
      .run(email, name, hashPassword(password), scope, nowIso()).lastInsertRowid);
    res.json({ member: staffOut(db.prepare('SELECT * FROM users WHERE id = ?').get(id)) });
  });
  // Change a login's access: 'ops' / 'full', or 'none' (blocked: it can no longer sign in).
  admin.post('/staff/:id', (req, res) => {
    teamOnly(req);
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(req.params.id));
    if (!u || (u.role !== 'admin' && u.admin_scope == null)) throw new HttpError(404, 'Membro da equipa não encontrado.');
    if (u.id === req.user.id) throw new HttpError(400, 'Não pode alterar o seu próprio acesso.');
    const to = String(req.body?.staff || '');
    if (!['ops', 'full', 'none'].includes(to)) throw new HttpError(400, 'Acesso inválido.');
    const fullLeft = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND admin_scope IS NULL AND banned_at IS NULL AND id <> ?").get(u.id).n;
    if (to !== 'full' && u.role === 'admin' && u.admin_scope == null && !fullLeft) throw new HttpError(400, 'Tem de ficar pelo menos um acesso técnico.');
    if (to === 'none') {
      // Kept as staff (so it never shows as a player), blocked, and signed out everywhere.
      db.prepare("UPDATE users SET banned_at = ?, admin_scope = COALESCE(admin_scope, 'ops') WHERE id = ?").run(nowIso(), u.id);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
    } else {
      db.prepare("UPDATE users SET role = 'admin', admin_scope = ?, banned_at = NULL WHERE id = ?").run(to === 'ops' ? 'ops' : null, u.id);
      // A narrower access takes effect at once: the open sessions end.
      if (to === 'ops') db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
    }
    res.json({ member: staffOut(db.prepare('SELECT * FROM users WHERE id = ?').get(u.id)) });
  });

  admin.get('/visits', (_req, res) => res.json(visits.report()));
  admin.get('/stats', (_req, res) => {
    const one = (sql, ...p) => db.prepare(sql).get(...p);
    const users = one("SELECT COUNT(*) AS n FROM users WHERE role = 'user'").n;
    const open = one("SELECT COUNT(*) AS n, COALESCE(SUM(stake_cents), 0) AS s FROM bets WHERE status = 'open'");
    const settled = one("SELECT COALESCE(SUM(stake_cents), 0) AS s, COALESCE(SUM(payout_cents), 0) AS p FROM bets WHERE status <> 'open'");
    const pending = one("SELECT COUNT(*) AS n, COALESCE(SUM(amount_cents), 0) AS s FROM withdrawals WHERE status = 'pending'");
    const balances = one("SELECT COALESCE(SUM(balance_cents), 0) AS s FROM users").s;
    res.json({
      users, openBets: open.n, openStake: cents(open.s), settledStake: cents(settled.s), settledPayout: cents(settled.p),
      grossRevenue: cents(settled.s - settled.p), pendingWithdrawals: pending.n, pendingWithdrawalAmount: cents(pending.s),
      customerBalances: cents(balances),
      feedIncidents: feedWatch.openCount(), // providers' problems Jarvis has open
      // Where the data lives, and whether it survives a deploy.
      storage: { path: config.dbPath, persistent: config.dbPersistent },
    });
  });

  // Events: those open, and the ones that ended in the last 12 hours (to correct a result); older
  // ones are in Liquidação when they still need a decision.
  const RECENT_ENDED_MS = 12 * 3_600_000;
  admin.get('/events', (_req, res) => {
    const since = new Date(Date.now() - RECENT_ENDED_MS).toISOString();
    const events = loadEvents("e.status IN ('scheduled', 'live') OR e.updated_at > ?", [since],
      "CASE e.status WHEN 'live' THEN 0 WHEN 'scheduled' THEN 1 ELSE 2 END, e.start_time ASC", 500);
    // The provider's own game number (WinHouse's gameId for its diagnostics).
    const ext = new Map(db.prepare('SELECT id, external_id FROM events WHERE external_id IS NOT NULL AND (status IN (\'scheduled\', \'live\') OR updated_at > ?)')
      .all(since).map((r) => [r.id, r.external_id]));
    res.json({ events: events.map((e) => ({ ...e, externalId: ext.get(e.id) ?? null })) });
  });

  // Diagnostics: everything WinHouse sends for one game — its entry in the live list (score, clock
  // and whatever other fields it has, e.g. tennis points), its live page and its tracker.
  admin.get('/events/:id/winhouse-raw', async (req, res, next) => {
    try {
      const ev = eventRow(req.params.id);
      if (!ev) throw new HttpError(404, 'Evento não encontrado.');
      if (ev.source !== WH_SOURCE || !winhouse?.enabled) throw new HttpError(409, 'Evento sem dados da WinHouse.');
      const gameId = String(ev.external_id);
      const settle = async (fn) => { try { return await fn(); } catch (err) { return { erro: err.message }; } };
      const [page, tracker] = await Promise.all([
        settle(() => winhouse.markets({ gameId, live: ev.status === 'live' })),
        winhouseTracker?.enabled ? settle(() => winhouseTracker.inspect(gameId)) : { erro: 'Tracker WinHouse desligado.' },
      ]);
      const text = JSON.stringify({
        gameId, status: ev.status,
        listaAoVivo: winhouseFeed?.rawLive?.(gameId) || (!winhouseFeed?.liveListAt?.() ? 'a lista ao vivo ainda não foi lida (espere 15 s)'
          : ev.wh_missing_since ? `o jogo saiu da lista ao vivo da WinHouse em ${ev.wh_missing_since} (terminou ou parou)` : 'o jogo não está na lista ao vivo da WinHouse'),
        // When this game is not in play there, another of the same sport that is (its whole entry).
        outroJogoAoVivo: winhouseFeed?.rawLive?.(gameId) ? undefined : winhouseFeed?.rawLiveOfSport?.(ev.sport) || `nenhum jogo de ${ev.sport} na lista ao vivo da WinHouse agora`,
        listaLidaEm: winhouseFeed?.liveListAt?.() || null,
        paginaAoVivo: page?.liveAttempt ? { keys: page.liveAttempt.keys, sample: page.liveAttempt.sample } : page?.erro ? page : { keys: page?.keys, sample: page?.sample },
        tracker,
      }, null, 2);
      res.json({ raw: text.length > 40_000 ? `${text.slice(0, 40_000)}\n…` : text });
    } catch (err) { next(err); }
  });

  // Two-step sign-in of the administrator signed in (totp.js): set up, turned on (a right code), off.
  admin.get('/2fa', (req, res) => res.json({ on: !!req.user.totp_on }));
  admin.post('/2fa/setup', (req, res) => {
    if (req.user.totp_on) throw new HttpError(409, 'A verificação em dois passos já está ativa. Desative-a primeiro.');
    const secret = newSecret();
    db.prepare('UPDATE users SET totp_secret = ? WHERE id = ?').run(secret, req.user.id);
    res.json({ secret, url: otpauthUrl(secret, req.user.email) });
  });
  admin.post('/2fa/enable', (req, res) => {
    const u = db.prepare('SELECT totp_secret FROM users WHERE id = ?').get(req.user.id);
    if (!u?.totp_secret) throw new HttpError(400, 'Comece por gerar a chave.');
    if (!verifyCode(u.totp_secret, req.body.code)) throw new HttpError(400, 'Código incorreto. Confirme a hora do telemóvel e tente de novo.');
    db.prepare('UPDATE users SET totp_on = 1 WHERE id = ?').run(req.user.id);
    res.json({ on: true });
  });
  admin.post('/2fa/disable', (req, res) => {
    if (!req.user.totp_on) return res.json({ on: false });
    if (!verifyCode(req.user.totp_secret, req.body.code)) throw new HttpError(400, 'Código incorreto.');
    db.prepare('UPDATE users SET totp_on = 0, totp_secret = NULL WHERE id = ?').run(req.user.id);
    res.json({ on: false });
  });

  // Copies of the database (backups.js): the list, one now, and a download.
  admin.get('/backups', (_req, res) => res.json(backups?.status() || { enabled: false, list: [] }));
  admin.post('/backups', (_req, res) => {
    if (!backups) throw new HttpError(503, 'Cópias indisponíveis.');
    res.json({ copy: backups.run({ manual: true }), ...backups.status() });
  });
  admin.get('/backups/:name', (req, res) => {
    const file = backups?.fileOf(req.params.name);
    if (!file) throw new HttpError(404, 'Cópia não encontrada.');
    res.set('Cache-Control', 'no-store');
    res.download(file, req.params.name);
  });

  // Market catalogue: what the provider really returns, sampled on real games of each sport.
  const catalog = createMarketCatalog(db, [
    // WinHouse: every sport it feeds (the sports with games of that source now).
    winhouse?.enabled && winhouseFeed && {
      source: WH_SOURCE, enabled: () => true,
      sports: () => db.prepare("SELECT sport, COUNT(*) AS n FROM events WHERE source = ? AND status IN ('scheduled', 'live') GROUP BY sport ORDER BY n DESC").all(WH_SOURCE).map((r) => r.sport),
      gameMarkets: (gameId, { live }) => winhouse.markets({ gameId, live }),
      wired: (sport) => new Set([...(WH_SPORT_MARKETS[sport] || []), ...(sport === 'tenis' ? Object.keys(TENNIS_AUTO).map(Number) : [])]),
      wiredByName: (sport, m) => namedWinnerMarket(sport, { name: m.kind, code: m.code }),
    },
    feed && { sport: 'futebol', source: 'bzzoiro', enabled: () => feed.status().enabled, rawOdds: feed.rawOdds, extra: feed.rawOddsExtra },
    tennis && { sport: 'tenis', source: TENNIS_SOURCE, enabled: () => tennis.status().enabled, rawOdds: tennis.rawOdds },
    ...Object.entries(sports).map(([sport, f]) => ({ sport, source: f.source, enabled: () => f.status().enabled, rawOdds: f.rawOdds })),
  ].filter((p) => p && (p.rawOdds || p.gameMarkets)));
  // Which markets show on the site, per sport: every market of the games open now, with how many
  // games carry it; the operator hides the ones not wanted (a duplicate result, a market of no interest).
  admin.get('/market-visibility', (_req, res) => {
    const rows = db.prepare(`SELECT e.sport, s.market, CASE WHEN s.market = 'x' THEN substr(s.code, 1, instr(s.code, '~') - 1) ELSE '' END AS mid,
        MIN(s.code) AS sample, COUNT(DISTINCT s.event_id) AS n
      FROM selections s JOIN events e ON e.id = s.event_id
      WHERE e.status IN ('scheduled', 'live') GROUP BY e.sport, s.market, mid`).all();
    const hidden = hiddenMarkets();
    const out = {};
    for (const r of rows) {
      const key = r.market === 'x' ? `x:${r.mid}` : r.market;
      const name = r.market === 'x' ? splitSpecial(r.sample)?.group || `Mercado ${r.mid}` : marketName(r.sport, r.market);
      (out[r.sport] ||= []).push({ key, name, own: r.market !== 'x', games: r.n, hidden: !!hidden[r.sport]?.includes(key) });
    }
    // Hidden ones with no game now stay listed, so they can be shown again.
    for (const [sport, keys] of Object.entries(hidden)) {
      for (const key of keys) if (!(out[sport] || []).some((m) => m.key === key)) (out[sport] ||= []).push({ key, name: key, own: !key.startsWith('x:'), games: 0, hidden: true });
    }
    for (const list of Object.values(out)) list.sort((a, b) => Number(b.own) - Number(a.own) || b.games - a.games || a.name.localeCompare(b.name));
    res.json({ sports: out });
  });
  admin.post('/market-visibility', (req, res) => {
    const sport = SPORTS.includes(req.body.sport) ? req.body.sport : null;
    const key = typeof req.body.key === 'string' && /^(x:\d{1,12}|[a-z0-9]{1,8})$/.test(req.body.key) ? req.body.key : null;
    if (!sport || !key) throw new HttpError(400, 'Mercado inválido.');
    const all = { ...hiddenMarkets() };
    const set = new Set(all[sport] || []);
    if (req.body.hidden) set.add(key); else set.delete(key);
    all[sport] = [...set];
    if (!all[sport].length) delete all[sport];
    setSetting(db, 'markets.hidden', all);
    res.json({ ok: true });
  });
  admin.get('/market-catalog', (_req, res) => res.json({ catalog: catalog.last(), running: catalog.running() }));
  admin.post('/market-catalog/run', async (req, res, next) => {
    try {
      const sample = Math.min(30, Math.max(3, Number(req.body.sample) || 12));
      const sport = typeof req.body.sport === 'string' && /^[a-z]{2,20}$/.test(req.body.sport) ? req.body.sport : null;
      res.json({ catalog: await catalog.run({ sample, sport }) });
    } catch (err) { next(err); }
  });

  // Diagnostics: what the data provider answers for this event's odds, as received.
  admin.get('/events/:id/provider-odds', async (req, res, next) => {
    try {
      const ev = eventRow(req.params.id);
      if (!ev) throw new HttpError(404, 'Evento não encontrado.');
      const provider = providerFor(ev);
      if (!provider?.rawOdds) throw new HttpError(409, 'Evento sem fornecedor de odds (futebol usa o painel Dados ao vivo).');
      let data;
      try { data = await provider.rawOdds(ev.external_id); } catch (err) { data = { erro: err.message }; }
      const text = JSON.stringify(data, null, 2);
      res.json({ status: ev.status, liveOddsAt: ev.live_odds_at, raw: text.length > 20_000 ? `${text.slice(0, 20_000)}\n…` : text });
    } catch (err) { next(err); }
  });

  function writeOdds(eventId, odds) {
    if (!odds || typeof odds !== 'object') return;
    const upsert = db.prepare(
      `INSERT INTO selections (event_id, market, code, odds_x100, active) VALUES (?, '1x2', ?, ?, 1)
       ON CONFLICT (event_id, market, code) DO UPDATE SET odds_x100 = excluded.odds_x100, active = 1, src = NULL`
    );
    for (const code of ['1', 'X', '2']) {
      if (!(code in odds)) continue;
      const v = oddsInput(odds[code], code);
      if (v === null) db.prepare("UPDATE selections SET active = 0 WHERE event_id = ? AND market = '1x2' AND code = ?").run(eventId, code);
      else upsert.run(eventId, code, v);
    }
  }

  admin.post('/events', (req, res) => {
    const sport = SPORTS.includes(req.body.sport) ? req.body.sport : null;
    const competition = str(req.body.competition, 80);
    const home = str(req.body.home, 80);
    const away = str(req.body.away, 80);
    const start = new Date(req.body.startTime);
    if (!sport) throw new HttpError(400, 'Desporto inválido.');
    if (!competition || !home || !away) throw new HttpError(400, 'Preencha competição e equipas.');
    if (Number.isNaN(start.getTime())) throw new HttpError(400, 'Data de início inválida.');
    const odds = req.body.odds || {};
    if (oddsInput(odds['1'], '1') === null || oddsInput(odds['2'], '2') === null) throw new HttpError(400, 'Indique pelo menos as odds 1 e 2.');
    const id = tx(db, () => {
      const ts = nowIso();
      const { lastInsertRowid } = db.prepare(
        `INSERT INTO events (sport, competition, home, away, start_time, featured, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(sport, competition, home, away, start.toISOString(), req.body.featured ? 1 : 0, ts, ts);
      writeOdds(Number(lastInsertRowid), odds);
      return Number(lastInsertRowid);
    });
    res.status(201).json({ event: loadEvents('e.id = ?', [id])[0] });
  });

  function editableEvent(id) {
    const ev = db.prepare('SELECT * FROM events WHERE id = ?').get(Number(id));
    if (!ev) throw new HttpError(404, 'Evento não encontrado.');
    if (ev.status === 'finished' || ev.status === 'cancelled') throw new HttpError(409, 'Evento já encerrado.');
    return ev;
  }

  admin.patch('/events/:id', (req, res) => {
    const ev = editableEvent(req.params.id);
    const b = req.body;
    tx(db, () => {
      const set = {};
      if (b.status !== undefined) {
        if (!['scheduled', 'live'].includes(b.status)) throw new HttpError(400, 'Estado inválido.');
        set.status = b.status;
      }
      if (b.homeScore !== undefined) set.home_score = b.homeScore === null ? null : scoreInput(b.homeScore, 'casa');
      if (b.awayScore !== undefined) set.away_score = b.awayScore === null ? null : scoreInput(b.awayScore, 'fora');
      if (b.clock !== undefined) set.clock = str(b.clock, 20) || null;
      if (b.featured !== undefined) set.featured = b.featured ? 1 : 0;
      if (b.startTime !== undefined) {
        const d = new Date(b.startTime);
        if (Number.isNaN(d.getTime())) throw new HttpError(400, 'Data de início inválida.');
        set.start_time = d.toISOString();
      }
      if (set.status === 'live') {
        if (set.home_score === undefined && ev.home_score === null) set.home_score = 0;
        if (set.away_score === undefined && ev.away_score === null) set.away_score = 0;
      }
      const keys = Object.keys(set);
      if (keys.length) {
        db.prepare(`UPDATE events SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`)
          .run(...keys.map((k) => set[k]), nowIso(), ev.id);
      }
      writeOdds(ev.id, b.odds);
      if (typeof b.suspended === 'boolean') {
        db.prepare('UPDATE selections SET active = ? WHERE event_id = ?').run(b.suspended ? 0 : 1, ev.id);
      }
    });
    res.json({ event: loadEvents('e.id = ?', [ev.id])[0] });
  });

  admin.post('/events/:id/result', (req, res) => {
    const ev = editableEvent(req.params.id);
    const home = scoreInput(req.body.homeScore, 'casa');
    const away = scoreInput(req.body.awayScore, 'fora');
    const settled = tx(db, () => {
      db.prepare(
        "UPDATE events SET status = 'finished', home_score = ?, away_score = ?, result = ?, clock = 'Final', updated_at = ? WHERE id = ?"
      ).run(home, away, resultCode(home, away), nowIso(), ev.id);
      return settleEvent(db, ev.id, { source: 'admin', userId: req.user.id, note: str(req.body.note, 200) || null });
    });
    res.json({ event: loadEvents('e.id = ?', [ev.id])[0], settledBets: settled });
  });

  admin.post('/events/:id/cancel', (req, res) => {
    const ev = editableEvent(req.params.id);
    const settled = tx(db, () => {
      db.prepare("UPDATE events SET status = 'cancelled', updated_at = ? WHERE id = ?").run(nowIso(), ev.id);
      return settleEvent(db, ev.id, { source: 'admin', userId: req.user.id, note: str(req.body.reason, 200) || 'Anulado pelo operador' });
    });
    res.json({ event: loadEvents('e.id = ?', [ev.id])[0], settledBets: settled });
  });

  // Operator-settled markets ('x'): one selection of a finished event won, lost or void.
  admin.post('/events/:id/special', (req, res) => {
    const ev = db.prepare('SELECT * FROM events WHERE id = ?').get(Number(req.params.id));
    if (!ev) throw new HttpError(404, 'Evento não encontrado.');
    if (ev.status !== 'finished') throw new HttpError(409, 'Só depois de o evento terminar.');
    const code = String(req.body?.code || '');
    const result = String(req.body?.result || '');
    if (!['won', 'lost', 'void'].includes(result)) throw new HttpError(400, 'Resultado inválido.');
    const settled = tx(db, () => {
      const legs = db.prepare("SELECT id, bet_id FROM bet_legs WHERE event_id = ? AND market = 'x' AND code = ? AND status = 'open'").all(ev.id, code);
      if (!legs.length) throw new HttpError(404, 'Nenhuma aposta em aberto nessa seleção.');
      for (const l of legs) db.prepare('UPDATE bet_legs SET status = ? WHERE id = ?').run(result, l.id);
      const betIds = [...new Set(legs.map((l) => l.bet_id))];
      let paid = 0;
      for (const id of betIds) paid += settleBet(db, id);
      const sp = splitSpecial(code);
      db.prepare(`INSERT INTO settlements (event_id, action, home_score, away_score, bets_settled, payout_cents, source, user_id, note, created_at)
        VALUES (?, 'result', ?, ?, ?, ?, 'admin', ?, ?, ?)`).run(ev.id, ev.home_score, ev.away_score, betIds.length, paid, req.user.id,
        `${sp?.group || 'Mercado'}: ${sp?.label || code} → ${{ won: 'ganha', lost: 'perdida', void: 'anulada' }[result]}`.slice(0, 200), nowIso());
      return betIds.length;
    });
    res.json({ settledBets: settled });
  });

  // Settlement desk: what is at stake, what needs a decision, and everything already settled.
  admin.get('/settlement', (_req, res) => {
    res.json({ summary: settlement.summary(), queue: settlement.queue(), history: settlement.history(50) });
  });

  admin.post('/settlement/run', (_req, res) => {
    res.json({ result: settlement.runOnce(), summary: settlement.summary() });
  });

  admin.get('/withdrawals', (req, res) => {
    const rows = db.prepare(
      `SELECT w.*, u.email, u.name FROM withdrawals w JOIN users u ON u.id = w.user_id
        ORDER BY CASE w.status WHEN 'pending' THEN 0 ELSE 1 END, w.id DESC LIMIT 100`
    ).all();
    res.json({
      withdrawals: rows.map((w) => ({
        id: w.id, user: w.name, email: w.email, amount: cents(w.amount_cents), iban: w.iban, status: w.status,
        createdAt: w.created_at, decidedAt: w.decided_at,
        payout: w.payout_status || null, payoutRef: w.payout_ref || null, payoutError: w.payout_error || null, paidAt: w.paid_at || null,
      })),
      revolut: revolut ? { configured: revolut.configured, environment: revolut.environment, autoMin: cents(revolut.autoMinCents), autoMax: cents(revolut.autoMaxCents), webhook: revolut.webhookSet, diagnostics: revolut.diagnostics?.() } : null,
      eupago: { configured: !!eupago, environment: eupago?.environment || null, paymentsMode: config.paymentsMode, methodsOff: config.payMethodsOff, webhook: `${req.protocol}://${req.get('host')}/api/eupago/webhook` },
    });
  });
  // "Testar ligação": asks Revolut for a token now; the answer (and what to check) for the admin.
  admin.post('/revolut/check', async (_req, res) => {
    if (!revolut) return res.json({ ok: false, error: 'Revolut não configurada: defina REVOLUT_CLIENT_ID no Railway.' });
    try { res.json({ ok: true, accounts: await revolut.checkAuth(), diagnostics: revolut.diagnostics() }); }
    catch (err) { res.json({ ok: false, error: err.message, diagnostics: revolut.diagnostics() }); }
  });
  // "Registar webhook": our payout webhook at Revolut; its signing secret is shown once, for Railway.
  admin.post('/revolut-merchant/apple-pay', async (req, res, next) => {
    try {
      if (!revolutPay) throw new HttpError(503, 'Falta REVOLUT_MERCHANT_SECRET_KEY no Railway.');
      const home = (config.publicUrl || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
      const domain = new URL(home).hostname;
      // Apple reads this file on our domain before it allows Apple Pay: checked first, so a missing
      // file says so instead of a refusal from Revolut.
      const fileUrl = `${home}/.well-known/apple-developer-merchantid-domain-association`;
      const f = await fetch(fileUrl, { signal: AbortSignal.timeout(15_000) }).catch((err) => ({ ok: false, status: err.message }));
      if (!f.ok) throw new HttpError(502, `O ficheiro de verificação da Apple não abre em ${fileUrl} (${f.status}). Na Revolut (Merchant → Apple Pay) descarregue o ficheiro "apple-developer-merchantid-domain-association", copie o conteúdo para REVOLUT_APPLE_PAY_FILE no Railway e tente de novo.`);
      await revolutPay.registerApplePayDomain(domain);
      res.json({ ok: true, domain, file: fileUrl });
    } catch (err) { next(err.status && !(err instanceof HttpError) ? new HttpError(err.status >= 500 ? 502 : 400, `Revolut: ${err.message}`) : err); }
  });
  // Revolut Merchant (card / Apple Pay / Google Pay deposits): its state, a key test and its webhook.
  admin.get('/revolut-merchant', (_req, res) => {
    res.json({ configured: !!revolutPay, environment: revolutPay?.environment || null, webhook: !!revolutPay?.hasWebhook, publicKey: !!revolutPay?.publicKey, off: config.payMethodsOff });
  });
  admin.post('/revolut-merchant/check', async (_req, res) => {
    if (!revolutPay) return res.json({ ok: false, error: 'Falta REVOLUT_MERCHANT_SECRET_KEY no Railway.' });
    try { await revolutPay.check(); res.json({ ok: true }); } catch (err) { res.json({ ok: false, error: `Revolut: ${err.message}` }); }
  });
  admin.post('/revolut-merchant/webhook', async (req, res, next) => {
    try {
      if (!revolutPay) throw new HttpError(503, 'Falta REVOLUT_MERCHANT_SECRET_KEY no Railway.');
      const home = (config.publicUrl || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
      const r = await revolutPay.registerWebhook(`${home}/api/revolut/merchant/webhook`);
      console.warn(`Revolut Merchant: webhook registado (${r.url}) — coloque o signing secret em REVOLUT_MERCHANT_WEBHOOK_SECRET`);
      res.json(r);
    } catch (err) { next(err.status && !(err instanceof HttpError) ? new HttpError(err.status >= 500 ? 502 : 400, `Revolut: ${err.message}`) : err); }
  });
  admin.post('/revolut/webhook', async (req, res, next) => {
    try {
      if (!revolut) throw new HttpError(503, 'Revolut não configurada.');
      const home = (config.publicUrl || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
      const r = await revolut.registerWebhook(`${home}/api/revolut/webhook`);
      console.warn(`Revolut: webhook registado (${r.url}) — coloque o signing secret em REVOLUT_WEBHOOK_SIGNING_SECRET`);
      res.json(r);
    } catch (err) { next(err.status && !(err instanceof HttpError) ? new HttpError(err.status, err.message) : err); }
  });

  // approve: approved (and, with Revolut on, paid to the IBAN; body.manual → paid by hand);
  // reject: the money goes back to the player; pay: an approved one sent through Revolut now.
  admin.post('/withdrawals/:id/:decision', wrap(async (req, res) => {
    const { decision } = req.params;
    if (!['approve', 'reject', 'pay'].includes(decision)) throw new HttpError(404, 'Ação desconhecida.');
    const id = Number(req.params.id);
    const viaRevolut = !!revolut?.configured && req.body?.manual !== true && decision !== 'reject';
    tx(db, () => {
      const w = db.prepare('SELECT * FROM withdrawals WHERE id = ?').get(id);
      if (!w) throw new HttpError(404, 'Levantamento não encontrado.');
      if (decision === 'pay') {
        if (!revolut?.configured) throw new HttpError(503, 'Revolut não configurada.');
        if (w.status !== 'approved') throw new HttpError(409, 'Só um levantamento aprovado pode ser pago.');
        if (['processing', 'paid'].includes(w.payout_status)) throw new HttpError(409, 'Este levantamento já foi enviado para a Revolut.');
        return;
      }
      if (w.status !== 'pending') throw new HttpError(409, 'Levantamento já decidido.');
      if (w.payout_status === 'processing') throw new HttpError(409, 'O pagamento deste levantamento está em curso na Revolut.');
      db.prepare('UPDATE withdrawals SET status = ?, decided_at = ? WHERE id = ?')
        .run(decision === 'approve' ? 'approved' : 'rejected', nowIso(), w.id);
      if (decision === 'reject') {
        postTransaction(db, w.user_id, w.amount_cents, 'withdrawal_refund', 'Levantamento rejeitado — valor devolvido', `withdrawal:${w.id}`);
      }
    });
    if (decision !== 'pay') {
      const w = db.prepare('SELECT user_id, amount_cents FROM withdrawals WHERE id = ?').get(id);
      notifyPhone(w.user_id, decision === 'approve'
        ? { kind: 'withdrawal', title: '💳 Levantamento aprovado', body: `${euros(w.amount_cents)} a caminho da sua conta bancária.`, url: '/#/perfil/carteira', tag: `wd-${id}` }
        : { kind: 'withdrawal', title: 'Levantamento não aprovado', body: `${euros(w.amount_cents)} devolvidos ao seu saldo. Veja os detalhes na carteira.`, url: '/#/perfil/carteira', tag: `wd-${id}` });
    }
    if (!viaRevolut) return res.json({ ok: true });
    const w = await payWithdrawal(id);
    if (w.payout_status === 'failed') throw new HttpError(502, `Pagamento Revolut falhou: ${w.payout_error}. O levantamento voltou a pendente.`);
    res.json({ ok: true, payout: w.payout_status });
  }));

  admin.get('/users', (req, res) => {
    const now = nowIso();
    // Free spins each player has available now (active grants, not expired): rounds left and how many grants.
    const fsCol = `(SELECT COALESCE(SUM(spins_left), 0) FROM casino_spins s WHERE s.user_id = u.id AND s.status = 'active' AND s.expires_at > ?) AS fs_spins`;
    // ?q= searches every account (name, email, phone or number); without it, the latest 200.
    const q = String(req.query.q || '').trim().slice(0, 100);
    const like = `%${q}%`;
    const rows = q ? db.prepare(
      `SELECT u.*, (SELECT COUNT(*) FROM bets b WHERE b.user_id = u.id) AS bets, ${fsCol}
         FROM users u WHERE u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ? OR CAST(u.id AS TEXT) = ? ORDER BY u.id DESC LIMIT 200`
    ).all(now, like, like, like, q) : db.prepare(
      `SELECT u.*, (SELECT COUNT(*) FROM bets b WHERE b.user_id = u.id) AS bets, ${fsCol}
         FROM users u ORDER BY u.id DESC LIMIT 200`
    ).all(now);
    // Identity documents waiting for the administrator: shown first, whenever they were sent.
    const kycPending = db.prepare(`SELECT u.*, (SELECT COUNT(*) FROM bets b WHERE b.user_id = u.id) AS bets, ${fsCol},
        (SELECT MAX(created_at) FROM kyc_documents d WHERE d.user_id = u.id AND d.status = 'pending') AS sent_at
      FROM users u WHERE EXISTS (SELECT 1 FROM kyc_documents d WHERE d.user_id = u.id AND d.status = 'pending') ORDER BY sent_at`).all(now);
    res.json({
      users: rows.map((u) => ({ ...userOut(u), bets: u.bets, freeSpins: u.fs_spins || 0 })),
      kycPending: kycPending.map((u) => ({ ...userOut(u), bets: u.bets, freeSpins: u.fs_spins || 0, kycSentAt: u.sent_at })),
      junk: junkAccounts(db).map((u) => ({ id: u.id, name: u.name, email: u.email, createdAt: u.created_at })),
    });
  });
  // Clean up bot/scanner sign-ups: empty accounts with a reserved email domain or the name "Test User".
  admin.post('/users/purge-junk', (req, res) => res.json(tx(db, () => purgeJunkAccounts(db))));
  // Live feed for the admin panel's own alerts (bell): recent registrations, deposits, withdrawals and the
  // WinHouse state. The panel polls this and shows what is new since it last looked.
  admin.get('/alerts', (_req, res) => {
    const regs = db.prepare("SELECT id, name, email, created_at AS at FROM users WHERE role = 'user' ORDER BY id DESC LIMIT 12").all()
      .map((u) => ({ type: 'reg', id: u.id, at: u.at, text: `${u.name || 'Jogador'} · ${u.email}` }));
    const deps = db.prepare("SELECT t.id, t.amount_cents AS c, t.created_at AS at, u.name FROM transactions t JOIN users u ON u.id = t.user_id WHERE t.type = 'deposit' AND t.amount_cents > 0 ORDER BY t.id DESC LIMIT 12").all()
      .map((d) => ({ type: 'deposit', id: d.id, at: d.at, text: `${euros(d.c)} · ${d.name || 'Jogador'}` }));
    const wds = db.prepare("SELECT w.id, w.amount_cents AS c, w.created_at AS at, w.status, u.name FROM withdrawals w JOIN users u ON u.id = w.user_id ORDER BY w.id DESC LIMIT 12").all()
      .map((w) => ({ type: 'withdrawal', id: w.id, at: w.at, text: `${euros(w.c)} · ${w.name || 'Jogador'}${w.status && w.status !== 'pending' ? ` (${w.status})` : ''}` }));
    const events = [...regs, ...deps, ...wds].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, 30);
    let winhouse = 'online';
    try { if (db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'winhouse_outages'").get() && db.prepare('SELECT 1 FROM winhouse_outages WHERE ended_at IS NULL LIMIT 1').get()) winhouse = 'em_baixo'; } catch { /* no table yet */ }
    res.json({ events, winhouse, at: nowIso() });
  });

  // ---------- one player: wallet, free bets, ban, details and identity documents ----------
  const playerRow = (id) => {
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(id));
    if (!u) throw new HttpError(404, 'Utilizador não encontrado.');
    return u;
  };
  // "+10" / "10" adds, "-10" takes away (never below zero).
  const signedCents = (v) => {
    const raw = String(v ?? '').trim().replace(',', '.');
    const negative = raw.startsWith('-');
    return (negative ? -1 : 1) * parseEuros(raw.replace(/^[+-]/, ''), 'Valor');
  };

  admin.post('/users/:id/balance', (req, res) => {
    const u = playerRow(req.params.id);
    // op: add / subtract (the value given) or set (the balance becomes the value given).
    const op = req.body?.op;
    let amount;
    if (op === 'set') {
      const raw = String(req.body?.amount ?? '').trim().replace(',', '.');
      const target = raw === '0' || raw === '0.00' || Number(raw) === 0 ? 0 : parseEuros(raw, 'Valor');
      amount = target - userById(u.id).balance_cents;
      if (!amount) throw new HttpError(400, 'O saldo já tem esse valor.');
    } else {
      amount = signedCents(req.body?.amount);
      if (op === 'subtract') amount = -Math.abs(amount);
      else if (op === 'add') amount = Math.abs(amount);
    }
    const note = str(req.body?.note, 120);
    const balance = tx(db, () => postTransaction(db, u.id, amount, amount > 0 ? 'admin_credit' : 'admin_debit',
      `${amount > 0 ? 'Crédito' : 'Débito'} do administrador${note ? ` — ${note}` : ''}`, `admin:${req.user.id}`));
    res.json({ ok: true, balance: cents(balance) });
  });

  // A free bet for the player (one token of this amount, valid for `days`).
  admin.post('/users/:id/freebet', (req, res) => {
    const u = playerRow(req.params.id);
    const amount = parseEuros(req.body?.amount, 'Valor');
    const days = Math.min(365, Math.max(1, Number(req.body?.days) || 7));
    tx(db, () => grantFreebet(db, u.id, { amountCents: amount, source: 'admin', ref: `admin:${req.user.id}:${Date.now()}:${u.id}`, validityDays: days,
      description: `Free bet do administrador${req.body?.note ? ` — ${str(req.body.note, 120)}` : ''}` }));
    res.json({ ok: true, freebet: cents(freebetCents(db, u.id)) });
  });
  // Free spins for the player (tests, support): in the games of the Free Spins campaign.
  admin.post('/users/:id/free-spins', (req, res) => {
    const u = playerRow(req.params.id);
    const s = tx(db, () => grantAdminSpins(db, u.id, {
      spins: req.body?.spins, spinValueCents: parseEuros(req.body?.spinValue ?? 0.2, 'Valor por rodada'), days: req.body?.days,
      ref: `admin:${req.user.id}:${Date.now()}:${u.id}:fs`, note: req.body?.note ? str(req.body.note, 120) : null, games: req.body?.games,
    }));
    res.json({ ok: true, freeSpins: spinsView(s) });
  });
  // Cancel/remove a free-spins grant (e.g. a test one): the grant ends; if it was played, the winnings
  // are settled by its own rule. An already-ended grant just returns ok.
  admin.post('/free-spins/:id/cancel', (req, res) => {
    const s = db.prepare('SELECT * FROM casino_spins WHERE id = ?').get(Number(req.params.id));
    if (!s) throw new HttpError(404, 'Free Spins não encontradas.');
    if (s.status !== 'active') return res.json({ ok: true, freeSpins: spinsView(s) });
    tx(db, () => closeSpins(db, s, 'cancelled', req.body?.reason ? str(req.body.reason, 200) : 'cancelada pelo administrador'));
    res.json({ ok: true, freeSpins: spinsView(db.prepare('SELECT * FROM casino_spins WHERE id = ?').get(s.id)) });
  });
  admin.post('/freebets/:id/cancel', (req, res) => {
    const f = db.prepare('SELECT * FROM freebets WHERE id = ?').get(Number(req.params.id));
    if (!f) throw new HttpError(404, 'Free bet não encontrada.');
    if (f.status !== 'active') throw new HttpError(409, 'Esta free bet já não está ativa.');
    db.prepare("UPDATE freebets SET status = 'cancelled' WHERE id = ?").run(f.id);
    res.json({ ok: true });
  });

  // ---------- Free Spins promotions (fspromos.js) ----------
  // Only games where a bet other than the fixed one is refused before it is taken (the seamless
  // casino): Palace slots (Transfer mode) cannot refuse it, so they are not offered.
  const fsCompatible = async (ids) => {
    const out = [];
    for (const id of [...new Set((Array.isArray(ids) ? ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))]) {
      const g = bb ? await bb.game(id).catch(() => null) : null;
      if (bb && !g) throw new HttpError(400, `Jogo ${id} não encontrado no catálogo.`);
      out.push(id);
    }
    return out;
  };
  const promoView = async (p) => ({ ...p, gameList: await Promise.all(p.games.map(async (id) => {
    const g = bb ? await bb.game(id).catch(() => null) : null;
    return { id, name: g?.name || `Jogo ${id}`, provider: g?.provider || '', compatible: !!g };
  })) });
  admin.get('/fs-promotions', wrap(async (_req, res) => {
    res.json({ promotions: await Promise.all(promoList(db).map(promoView)) });
  }));
  admin.post('/fs-promotions', wrap(async (req, res) => {
    const games = await fsCompatible(req.body?.games);
    res.status(201).json({ promotion: fromPromoRow(tx(db, () => createPromo(db, { ...req.body, games }, req.user.id))) });
  }));
  admin.put('/fs-promotions/:id', wrap(async (req, res) => {
    const input = { ...req.body };
    if (input.games !== undefined) input.games = await fsCompatible(input.games);
    res.json({ promotion: fromPromoRow(tx(db, () => updatePromo(db, req.params.id, input, req.user.id))) });
  }));
  admin.post('/fs-promotions/:id/status', (req, res) => {
    res.json({ promotion: fromPromoRow(tx(db, () => setPromoStatus(db, req.params.id, str(req.body?.status, 20), req.user.id, req.body?.reason ? str(req.body.reason, 200) : null))) });
  });
  // ---------- risk (profiles per player, liability ceilings, alerts) ----------
  admin.get('/risk', (_req, res) => {
    const cfg = riskConfig(db);
    res.json({
      config: { ...cfg, selectionLiability: cfg.selectionLiabilityCents / 100, eventLiability: cfg.eventLiabilityCents / 100, alertProfit: cfg.alertProfitCents / 100,
        kycDeposit: cfg.kycDepositCents / 100, alertBigDeposit: cfg.alertBigDepositCents / 100 },
      profiles: Object.entries(RISK_PROFILES).map(([id, p]) => ({ id, ...p })),
      maxStake: config.limits.maxStakeCents / 100,
      alerts: riskAlerts(db), exposure: exposure(db), ...riskOverview(db), sanctions: sanctionsView(db),
    });
  });
  // The sanctions lists downloaded again now (and every player compared), and a match decided.
  admin.post('/risk/sanctions/refresh', wrap(async (_req, res) => {
    if (!sanctions) throw new HttpError(503, 'Verificação de sanções desligada.');
    res.json({ found: await sanctions.refresh(), sanctions: sanctionsView(db) });
  }));
  admin.post('/risk/sanctions/:id', (req, res) => {
    try { res.json(tx(db, () => decideHit(db, req.params.id, str(req.body?.decision, 20), req.user.id))); }
    catch (err) { throw err.status ? new HttpError(err.status, err.message) : err; }
  });
  admin.put('/risk/config', (req, res) => res.json({ config: saveRiskConfig(db, req.body || {}) }));
  // A player's profile, by id or e-mail.
  admin.post('/risk/users', (req, res) => {
    const who = String(req.body?.user || '').trim();
    const u = /^\d+$/.test(who) ? db.prepare('SELECT id FROM users WHERE id = ?').get(Number(who)) : db.prepare('SELECT id FROM users WHERE lower(email) = lower(?)').get(who);
    if (!u) throw new HttpError(404, 'Jogador não encontrado (id ou e-mail).');
    res.json(tx(db, () => setRiskProfile(db, u.id, str(req.body?.profile, 20), { note: req.body?.note ? str(req.body.note, 300) : null, adminId: req.user.id })));
  });

  admin.get('/fs-promotions/:id/history', (req, res) => res.json({ history: promoHistory(db, req.params.id) }));
  // Gives the promotion to players (ids or e-mails): each one checked on its own.
  admin.post('/fs-promotions/:id/grant', (req, res) => {
    const who = (Array.isArray(req.body?.players) ? req.body.players : String(req.body?.players || '').split(/[\s,;]+/)).map((x) => String(x).trim()).filter(Boolean).slice(0, 500);
    if (!who.length) throw new HttpError(400, 'Indique os jogadores (id ou e-mail).');
    const results = who.map((w) => {
      const u = /^\d+$/.test(w) ? db.prepare('SELECT id FROM users WHERE id = ?').get(Number(w)) : db.prepare('SELECT id FROM users WHERE email = ?').get(w.toLowerCase());
      if (!u) return { player: w, ok: false, reason: 'jogador não encontrado' };
      try {
        const s = tx(db, () => grantPromo(db, req.params.id, u.id, { adminId: req.user.id, ref: `fsp:${req.params.id}:${u.id}:${req.user.id}:${Date.now()}` }));
        return { player: w, ok: true, spinsId: s.id };
      } catch (err) { return { player: w, ok: false, reason: err.message }; }
    });
    res.json({ results });
  });
  // A grant's technical history (spins, refusals, wins, rollbacks, conversion).
  admin.get('/free-spins/:id/audit', (req, res) => res.json({ audit: spinsAudit(db, req.params.id) }));

  // ---------- cash out (rules and what was paid) ----------
  admin.get('/cashout', (_req, res) => {
    const t = db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(stake_cents), 0) AS stake, COALESCE(SUM(value_cents), 0) AS paid, COALESCE(SUM(fair_cents), 0) AS fair, COALESCE(SUM(live), 0) AS live FROM cashouts').get();
    const recent = db.prepare('SELECT c.*, u.name FROM cashouts c JOIN users u ON u.id = c.user_id ORDER BY c.id DESC LIMIT 30').all()
      .map((c) => ({ betId: c.bet_id, user: c.name, stake: cents(c.stake_cents), value: cents(c.value_cents), fair: cents(c.fair_cents), live: !!c.live, createdAt: c.created_at }));
    res.json({ config: cashoutConfig(db), totals: { count: t.n, stake: cents(t.stake), paid: cents(t.paid), margin: cents(t.fair - t.paid), live: t.live }, recent });
  });
  admin.put('/cashout', (req, res) => res.json({ config: saveCashoutConfig(db, req.body || {}) }));

  // ---------- promotions (configuration, bonuses, decisions) ----------
  admin.get('/promotions', wrap(async (_req, res) => {
    const who = (r) => ({ userId: r.user_id, user: r.name, email: r.email });
    const config = promoConfig(db);
    // The free-spins games by name (the admin picks them by name).
    const fsGames = [];
    for (const id of config.casinoFs.games) {
      const g = bb ? await bb.game(id).catch(() => null) : null;
      fsGames.push({ id, name: g?.name || `Jogo ${id}`, provider: g?.provider || '', found: !!g });
    }
    res.json({
      config, fsGames,
      casinoRewards: casinoRewardsConfig(db),
      casinoRewardAudit: db.prepare(`SELECT r.id, r.kind, r.period, r.reward_type, r.reward_cents, r.weight, r.roll, r.status, r.created_at,
        u.name, u.email FROM casino_weekly_rewards r JOIN users u ON u.id = r.user_id ORDER BY r.id DESC LIMIT 100`).all(),
      bonuses: db.prepare('SELECT b.*, u.name, u.email FROM bonuses b JOIN users u ON u.id = b.user_id ORDER BY b.id DESC LIMIT 200').all()
        .map((b) => ({ ...bonusView(b), ...who(b) })),
      freebets: db.prepare('SELECT f.*, u.name, u.email FROM freebets f JOIN users u ON u.id = f.user_id ORDER BY f.id DESC LIMIT 100').all()
        .map((f) => ({ ...freebetView(f), ...who(f) })),
      spins: db.prepare('SELECT s.*, u.name, u.email FROM casino_spins s JOIN users u ON u.id = s.user_id ORDER BY s.id DESC LIMIT 100').all()
        .map((x) => ({ ...spinsView(x), ...who(x) })),
      log: db.prepare('SELECT l.*, u.name, u.email FROM promo_log l JOIN users u ON u.id = l.user_id ORDER BY l.id DESC LIMIT 200').all()
        .map((l) => ({ campaign: l.campaign, ref: l.ref, outcome: l.outcome, reason: l.reason, createdAt: l.created_at, ...who(l) })),
      totals: db.prepare("SELECT kind, COUNT(*) AS n, SUM(amount_cents) AS granted, SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed FROM bonuses GROUP BY kind").all()
        .map((t) => ({ kind: t.kind, count: t.n, granted: cents(t.granted || 0), completed: t.completed })),
    });
  }));
  admin.put('/promotions/config', (req, res) => res.json({ config: savePromoConfig(db, req.body || {}) }));
  // The betting races' prizes per place (€), and the VIP margins.
  admin.get('/races', (_req, res) => res.json({ races: racesConfig(db), vip: { ...getSetting(db, 'vip.config', {}) } }));
  admin.put('/races', (req, res) => {
    const races = saveRacesConfig(db, req.body?.races || {});
    const v = req.body?.vip || {};
    const num = (x, d, lo, hi) => { const n = Number(String(x ?? '').replace(',', '.')); return Number.isFinite(n) && n >= lo && n <= hi ? n : d; };
    setSetting(db, 'vip.config', { casinoEdge: num(v.casinoEdge, 3, 0.5, 15), sportsEdge: num(v.sportsEdge, 5, 0.5, 20) });
    res.json({ races, vip: getSetting(db, 'vip.config', {}) });
  });
  admin.put('/casino-rewards/config', (req, res) => res.json({ casinoRewards: saveCasinoRewardsConfig(db, req.body || {}) }));
  // Preview: clear the current admin's own scratch/wheel for this week so it can be tested again.
  admin.post('/casino-rewards/reset-test', (req, res) => res.json(tx(db, () => resetWeeklyRewardTest(db, req.user.id))));
  admin.post('/bonuses/:id/cancel', (req, res) => {
    const reason = str(req.body?.reason, 200);
    if (reason.length < 3) throw new HttpError(400, 'Indique o motivo do cancelamento.');
    tx(db, () => cancelBonus(db, Number(req.params.id), reason));
    res.json({ ok: true });
  });
  // Promotional abuse: no more promotions for this player (active ones cancelled).
  admin.post('/users/:id/promo-block', (req, res) => {
    const u = playerRow(req.params.id);
    const blocked = req.body?.blocked !== false;
    tx(db, () => {
      db.prepare('UPDATE users SET promo_blocked = ? WHERE id = ?').run(blocked ? 1 : 0, u.id);
      if (blocked) cancelUserPromos(db, u.id, str(req.body?.reason, 200) || 'abuso promocional');
    });
    res.json({ ok: true, blocked });
  });

  admin.post('/users/:id/ban', (req, res) => {
    const u = playerRow(req.params.id);
    const banned = req.body?.banned !== false;
    if (banned && (u.role === 'admin' || u.id === req.user.id)) throw new HttpError(400, 'Não é possível banir um administrador.');
    tx(db, () => {
      db.prepare('UPDATE users SET banned_at = ? WHERE id = ?').run(banned ? nowIso() : null, u.id);
      if (banned) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
      if (banned) cancelUserPromos(db, u.id, 'conta suspensa');
    });
    res.json({ ok: true, banned });
  });

  admin.get('/users/:id', wrap(async (req, res) => {
    const u = playerRow(req.params.id);
    // A game open: the balance is in the casino meanwhile (not lost), shown live.
    let inCasino = null;
    if (u.casino_active && casino?.enabled) {
      try { inCasino = cents(await casino.casinoBalanceCents(u)); } catch { inCasino = 'indisponível'; }
    }
    const bets = withLegs(db.prepare('SELECT * FROM bets WHERE user_id = ? ORDER BY id DESC LIMIT 50').all(u.id));
    const txs = db.prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY id DESC LIMIT 100').all(u.id)
      .map((t) => ({ id: t.id, type: t.type, amount: cents(t.amount_cents), balanceAfter: cents(t.balance_after_cents), description: t.description, createdAt: t.created_at }));
    const withdrawals = db.prepare('SELECT * FROM withdrawals WHERE user_id = ? ORDER BY id DESC LIMIT 50').all(u.id)
      .map((w) => ({ id: w.id, amount: cents(w.amount_cents), iban: w.iban, status: w.status, createdAt: w.created_at, decidedAt: w.decided_at }));
    const documents = db.prepare('SELECT id, kind, file_name, mime_type, file_size, status, created_at, reviewed_at FROM kyc_documents WHERE user_id = ? ORDER BY id DESC').all(u.id)
      .map((d) => ({ id: d.id, kind: d.kind, fileName: d.file_name, mimeType: d.mime_type, size: d.file_size, status: d.status, createdAt: d.created_at, reviewedAt: d.reviewed_at }));
    const sum = (type) => cents(db.prepare('SELECT COALESCE(SUM(amount_cents), 0) AS s FROM transactions WHERE user_id = ? AND type = ?').get(u.id, type).s);
    // Free spins this player has had (newest first): how many, how many left, their value and winnings.
    const freeSpins = db.prepare(`SELECT id, status, spins, spins_left, spin_value_cents, won_cents, paid_cents, expires_at, created_at
      FROM casino_spins WHERE user_id = ? ORDER BY id DESC LIMIT 20`).all(u.id)
      .map((s) => ({ id: s.id, status: s.status, spins: s.spins, spinsLeft: s.spins_left ?? s.spins, value: cents(s.spin_value_cents),
        won: cents((s.status === 'active' ? s.won_cents : s.paid_cents) || 0), expiresAt: s.expires_at, createdAt: s.created_at }));
    res.json({
      user: { ...userOut(u), bets: bets.length, promoBlocked: !!u.promo_blocked, inCasino }, bets, transactions: txs, withdrawals, documents, freeSpins,
      withdraw: withdrawEligibility(db, u),
      affiliate: (() => {
        // The player's affiliate side (only when the operator made them one).
        const p = db.prepare('SELECT * FROM affiliate_profiles WHERE user_id = ?').get(u.id);
        if (!p?.enrolled_at) return null;
        const refs = db.prepare('SELECT COUNT(*) AS n FROM referral_attributions WHERE affiliate_user_id = ?').get(u.id).n;
        let earn = null; try { earn = p.model === 'revshare' ? affiliateEarnings(db, u.id) : null; } catch { /* none */ }
        return { code: p.referral_code, link: `${siteUrl(req)}/${p.referral_code}`, model: p.model, status: p.admin_status || 'active', reason: p.admin_reason,
          enrolledAt: p.enrolled_at, clicks: p.clicks, referrals: refs, withdrawOk: !!p.withdraw_ok, earnings: earn };
      })(),
      promotions: playerPromos(db, u.id), limits: limitsView(currentLimits(db, u)),
      totals: { deposits: sum('deposit'), withdrawals: -sum('withdrawal'), staked: -sum('bet'), payouts: sum('payout'),
        casinoOut: -sum('casino_out'), casinoIn: sum('casino_in') },
    });
  }));

  const KYC = ['not_submitted', 'pending', 'approved', 'rejected'];
  admin.post('/users/:id/kyc', (req, res) => {
    const u = playerRow(req.params.id);
    const status = str(req.body?.status, 20);
    if (!KYC.includes(status)) throw new HttpError(400, 'Estado de verificação inválido.');
    db.prepare('UPDATE users SET kyc_status = ? WHERE id = ?').run(status, u.id);
    res.json({ ok: true, kycStatus: status });
  });

  // One document: approve / reject it (the account follows: approved when one is approved).
  admin.post('/kyc/:docId', (req, res) => {
    const d = db.prepare('SELECT id, user_id FROM kyc_documents WHERE id = ?').get(Number(req.params.docId));
    if (!d) throw new HttpError(404, 'Documento não encontrado.');
    const status = str(req.body?.status, 20);
    if (!['approved', 'rejected'].includes(status)) throw new HttpError(400, 'Decisão inválida.');
    tx(db, () => {
      db.prepare('UPDATE kyc_documents SET status = ?, reviewed_at = ? WHERE id = ?').run(status, nowIso(), d.id);
      const left = db.prepare("SELECT status FROM kyc_documents WHERE user_id = ?").all(d.user_id).map((r) => r.status);
      const account = left.includes('approved') ? 'approved' : left.includes('pending') ? 'pending' : 'rejected';
      db.prepare('UPDATE users SET kyc_status = ? WHERE id = ?').run(account, d.user_id);
    });
    res.json({ ok: true });
  });

  // The file itself, for the administrator to look at (never cached).
  admin.get('/kyc/:docId/file', (req, res) => {
    const d = db.prepare('SELECT mime_type, file_name, data FROM kyc_documents WHERE id = ?').get(Number(req.params.docId));
    if (!d) throw new HttpError(404, 'Documento não encontrado.');
    // Only images and PDF are shown in the browser; anything else downloads (a sent file must never run as a page).
    const viewable = /^(image\/(png|jpeg|webp)|application\/pdf)$/.test(d.mime_type);
    res.set({
      'Content-Type': viewable ? d.mime_type : 'application/octet-stream',
      'Content-Disposition': `${viewable ? 'inline' : 'attachment'}; filename="${String(d.file_name).replace(/[^\w.\- ]/g, '_')}"`,
      'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; img-src 'self' data:; sandbox",
    });
    res.send(Buffer.from(d.data));
  });

  admin.get('/bets', (req, res) => {
    // ?status=open: the tickets still waiting (oldest first: the ones the settlement may have missed).
    const open = req.query.status === 'open';
    const bets = db.prepare(
      `SELECT b.*, u.email FROM bets b JOIN users u ON u.id = b.user_id ${open ? "WHERE b.status = 'open'" : ''} ORDER BY b.id ${open ? 'ASC' : 'DESC'} LIMIT ${open ? 300 : 100}`
    ).all();
    const emails = new Map(bets.map((b) => [b.id, b.email]));
    res.json({ bets: withLegs(bets).map((b) => ({ ...b, email: emails.get(b.id) })) });
  });

  /**
   * A ticket settled by hand, when the automatic settlement fails: each open leg decided (won /
   * lost / void), then the ticket is paid as it would have been (settleBet: real money, bonus or
   * free bet back where they came from). Legs left open keep the ticket open.
   */
  admin.post('/bets/:id/settle', (req, res) => {
    const decisions = req.body?.legs && typeof req.body.legs === 'object' ? req.body.legs : {};
    const note = str(req.body?.note, 200) || null;
    const out = tx(db, () => {
      const bet = db.prepare('SELECT * FROM bets WHERE id = ?').get(Number(req.params.id));
      if (!bet) throw new HttpError(404, 'Bilhete não encontrado.');
      if (bet.status !== 'open') throw new HttpError(409, 'Este bilhete já está liquidado.');
      const legs = db.prepare("SELECT id FROM bet_legs WHERE bet_id = ? AND status = 'open'").all(bet.id);
      let decided = 0;
      for (const l of legs) {
        const v = decisions[l.id];
        if (v === undefined || v === null || v === '') continue;
        if (!['won', 'lost', 'void'].includes(v)) throw new HttpError(400, 'Resultado inválido (ganha, perdida ou anulada).');
        db.prepare('UPDATE bet_legs SET status = ? WHERE id = ?').run(v, l.id);
        decided += 1;
      }
      if (!decided) throw new HttpError(400, 'Escolha o resultado de pelo menos uma seleção.');
      db.prepare('UPDATE bets SET manual_by = ?, manual_at = ?, manual_note = ? WHERE id = ?').run(req.user.id, nowIso(), note, bet.id);
      const paid = settleBet(db, bet.id);
      const after = db.prepare('SELECT status FROM bets WHERE id = ?').get(bet.id);
      return { status: after.status, paid: cents(paid), decided };
    });
    res.json(out);
  });

  /** Reopens a settled ticket (undo an admin mistake): reverses the payout and sets it back to open. */
  admin.post('/bets/:id/reopen', (req, res) => {
    const note = str(req.body?.note, 200) || null;
    res.json(tx(db, () => reopenBet(db, Number(req.params.id), { actor: req.user.id, note })));
  });

  /**
   * Players of the previous platform (Bet62Novo), from its database (BET62NOVO_DATABASE_URL, its
   * public URL): { dryRun: true } only reports what would be brought; false brings them.
   */
  let importing = false;
  admin.post('/import-novo', wrap(async (req, res) => {
    const url = String(process.env.BET62NOVO_DATABASE_URL || '').trim();
    if (!url) throw new HttpError(409, 'Falta a variável BET62NOVO_DATABASE_URL no Railway (o endereço público da base de dados do Bet62Novo).');
    if (importing) throw new HttpError(409, 'Já está uma importação a decorrer.');
    importing = true;
    let pg;
    try {
      try { pg = await connectNovo(url); } catch (err) { throw new HttpError(502, `Não foi possível ligar à base de dados do Bet62Novo: ${err.message}`); }
      const report = await importNovo(db, pg, { dryRun: req.body?.dryRun !== false });
      if (!report.dryRun) console.warn(`[import-novo] ${report.imported} jogadores importados por ${req.user.email}`);
      res.json({ report });
    } finally {
      importing = false;
      await pg?.end().catch(() => {});
    }
  }));

  // ---------- Promotional campaigns (email / SMS through Brevo) ----------

  const campaigns = createCampaigns(db, { brevo, push, log: (m) => console.warn(`[campanhas] ${m}`) });
  const campaignError = (err) => (err instanceof HttpError ? err : new HttpError([400, 409].includes(err.status) ? err.status : 502, err.message));
  const campaignOut = (c) => ({
    id: c.id, channel: c.channel, segment: c.segment, days: c.days, subject: c.subject, body: c.body, ctaText: c.cta_text, ctaUrl: c.cta_url,
    status: c.status, total: c.total, sent: c.sent, failed: c.failed, error: c.error, createdBy: c.created_by, createdAt: c.created_at, finishedAt: c.finished_at,
  });

  // Team badges: what is set, the API-Football account and what is kept; "search now" runs a round.
  admin.post('/team-logos/check', async (_req, res, next) => {
    try { res.json({ steps: teamLogos ? await teamLogos.diagnose() : [{ name: 'Emblemas', ok: false, detail: 'não iniciado' }] }); }
    catch (err) { next(err); }
  });
  admin.post('/team-logos/run', async (_req, res, next) => {
    try { res.json(teamLogos ? await teamLogos.run() : { asked: 0, found: 0 }); }
    catch (err) { next(err); }
  });

  // GOAL API (match statistics): the key, today's requests, a real call.
  admin.post('/goal-api/refresh', (_req, res) => res.json({ cleared: goalApi?.refresh() || 0 }));
  admin.post('/goal-api/check', async (_req, res, next) => {
    try { res.json({ steps: goalApi ? await goalApi.diagnose() : [{ name: 'GOAL API', ok: false, detail: 'não iniciada' }] }); }
    catch (err) { next(err); }
  });

  // BETBY market collector: does the server reach BETBY (or 503 bc), store sizes, raw market/catalog shapes.
  // Route discovery on the BETBY feed (demo by default): fetch one path and return the raw answer, to
  // learn which routes exist and the shape of their data. Diagnostic/admin only; host is the configured
  // BETBY feed (the admin supplies a path, not a URL).
  // Games far ahead: how far BETBY's pre-match goes and which routes carry games 120 / 180 days ahead.
  // BETBY demo websockets (odds 'ws_new', play tracker): connect a few seconds and show what comes.
  admin.get('/betby/market/:id', async (req, res, next) => {
    try {
      if (!betbyCollector?.marketInfo) return res.json({ error: 'Coletor BETBY não iniciado.' });
      res.json({ ...(await betbyCollector.marketInfo(req.params.id)), full: betbyFeed?.fullSample?.(String(req.params.id).replace(/\D/g, '')) || [] });
    }
    catch (err) { next(err); }
  });
  // BETBY legs still open on games that are over, by market: what the automatic rules have not decided.
  admin.get('/betby/unsettled', (req, res) => {
    const rows = db.prepare(`SELECT l.code, e.sport, e.id AS event_id, e.home, e.away, e.updated_at, o.market_id, o.variant
      FROM bet_legs l JOIN events e ON e.id = l.event_id LEFT JOIN betby_outcomes o ON o.event_id = l.event_id AND o.code = l.code
      WHERE l.status = 'open' AND l.market = 'x' AND e.source = 'betby' AND e.status IN ('finished', 'cancelled') ORDER BY e.updated_at DESC LIMIT 2000`).all();
    const groups = new Map();
    for (const r of rows) {
      const [, group = '?', label = ''] = String(r.code).split('~');
      const key = `${r.sport}|${r.market_id || '?'}|${group.replace(/\d+(\.\d+)?/g, 'N')}`;
      const g = groups.get(key) || { sport: r.sport, marketId: r.market_id || '?', name: group, legs: 0, example: null };
      g.legs += 1;
      if (!g.example) g.example = { game: `${r.home} - ${r.away}`, id: r.event_id, variant: r.variant || '', label };
      groups.set(key, g);
    }
    const players = db.prepare(`SELECT bl.market_kind AS kind, COUNT(*) AS n FROM betby_legs bl JOIN events e ON e.id = bl.event_id
      WHERE bl.status = 'open' AND e.status IN ('finished', 'cancelled') GROUP BY bl.market_kind`).all();
    res.json({ legs: rows.length, markets: [...groups.values()].sort((a, b) => b.legs - a.legs).slice(0, 80), players });
  });
  // Search the BETBY feed for a league / country / team: each game in or out (and why), and whether the site shows it.
  admin.get('/betby/find', (req, res) => {
    if (!betbyFeed?.findInFeed) return res.json({ error: 'Importador BETBY não iniciado.' });
    const games = betbyFeed.findInFeed(str(req.query.q, 80));
    const shown = new Map();
    const isShown = (sport, id) => {
      if (!shown.has(sport)) shown.set(sport, new Set(openFixtures(sport).map((e) => e.id)));
      return shown.get(sport).has(id);
    };
    res.json({ games: games.map((g) => ({ ...g, shown: g.ourId && g.slug ? isShown(g.slug, g.ourId) : false })) });
  });
  admin.get('/betby/game/:id', (req, res) => {
    res.json(betbyFeed?.gameReport ? betbyFeed.gameReport(str(req.params.id, 40)) : { error: 'Importador BETBY não iniciado.' });
  });
  admin.post('/betby/ws-probe', async (req, res, next) => {
    try {
      if (!betbyCollector?.wsProbe) return res.json({ error: 'Coletor BETBY não iniciado.' });
      const send = Array.isArray(req.body?.send) ? req.body.send.map((x) => str(x, 2000)).filter(Boolean) : [];
      res.json(await betbyCollector.wsProbe({ path: str(req.body?.path, 400), send, ms: Number(req.body?.ms) || 12_000 }));
    } catch (err) { next(err); }
  });
  admin.post('/betby/future-probe', async (_req, res, next) => {
    try {
      if (!betbyCollector?.futureProbe) return res.json({ error: 'Coletor BETBY não iniciado.' });
      res.json(await betbyCollector.futureProbe());
    } catch (err) { next(err); }
  });
  admin.post('/betby/raw', async (req, res, next) => {
    try {
      if (!betbyCollector) return res.json({ error: 'Coletor BETBY não iniciado.' });
      res.json(await betbyCollector.raw(str(req.body?.path, 400)));
    } catch (err) { next(err); }
  });
  // Side feed resolved to its items (the per-game tracker provider + event id mapping).
  admin.post('/betby/side', async (_req, res, next) => {
    try {
      if (!betbyCollector) return res.json({ error: 'Coletor BETBY não iniciado.' });
      res.json(await betbyCollector.sideItems());
    } catch (err) { next(err); }
  });
  // The site's main source of games (WinHouse or BETBY) and the BETBY importer's state.
  admin.get('/feed/primary', (_req, res) => res.json({ primary: primarySource(db), modes: feedModes(db), liveMaxAge: betbyFeed?.liveMaxAge?.() ?? 600, betby: betbyFeed?.status() || null }));
  // How long a BETBY live game's extra markets stay open on their last full list (30 s – 10 min).
  admin.put('/feed/betby-live-age', (req, res) => {
    const s = Math.round(Number(req.body?.seconds));
    if (!Number.isFinite(s) || s < 30 || s > 600) throw new HttpError(400, 'Entre 30 e 600 segundos.');
    setSetting(db, 'betby.liveMaxAge', s);
    res.json({ liveMaxAge: s });
  });
  admin.put('/feed/primary', (req, res) => {
    const primary = req.body?.primary === 'betby' ? 'betby' : 'winhouse';
    if (primary === 'betby' && !betbyFeed?.on) throw new HttpError(409, 'O coletor BETBY está desligado (BETBY_COLLECT=1 e BETBY_BRAND_ID).');
    setSetting(db, 'feed.primary', primary);
    if (primary === 'betby') betbyFeed.sync();
    res.json({ primary, betby: betbyFeed?.status() || null });
  });
  // BETBY mini-field size, per sport: its height as a % of the natural size (100 = the plain formula).
  // Each sport's field has its own shape (tennis tall, basketball wide and short); phone and PC alike.
  admin.get('/betby-size', (_req, res) => {
    // The mini-field providers of the live BETBY games now, per sport (each can have its own size).
    const providers = {};
    if (betbyFeed?.on) {
      for (const r of db.prepare("SELECT sport, external_id FROM events WHERE source = 'betby' AND status = 'live'").all()) {
        const prov = trackerProvider(betbyFeed.trackerOf(r.external_id));
        if (!prov) continue;
        const k = `${r.sport}@${prov}`;
        providers[k] = (providers[k] || 0) + 1;
      }
    }
    res.json({ sizes: betbySizes(), mode: betbySizeMode(), sports: BETBY_SIZE_SPORTS, enabled: !!betbyFeed?.on, providers, trackerMsgs: trackerMsgs.slice(-10).reverse() });
  });
  admin.post('/betby-size', (req, res) => {
    const body = req.body || {};
    // The switch: 'admin' (the sizes below, the tracker's own height ignored) or 'auto' (the tracker's height, the sizes ignored).
    if (body.mode === 'admin' || body.mode === 'auto') setSetting(db, 'betby.sizeMode', body.mode);
    const saved = { ...betbySizes() };
    const sports = new Set(BETBY_SIZE_SPORTS.map(([sp]) => sp));
    for (const [k, raw] of Object.entries(body)) {
      // A sport, or one provider's mini-field in a sport ("basquetebol@statscore").
      const m = SIZE_KEY.exec(k);
      if (!(sports.has(k) || (m && sports.has(m[1])))) continue;
      if (raw === null) { delete saved[k]; continue; }
      const v = Number(raw);
      if (Number.isFinite(v)) saved[k] = Math.max(40, Math.min(200, Math.round(v)));
    }
    setSetting(db, 'betby.sizes', saved);
    res.json({ sizes: saved, mode: betbySizeMode() });
  });
  // WinHouse ↔ BETBY pairs (layer 6: by hand).
  admin.get('/betby-link', (_req, res) => res.json(betbyLink ? betbyLink.report() : { on: false }));
  admin.post('/betby-link', (req, res) => {
    if (!betbyLink?.on) throw new HttpError(409, 'Coletor BETBY desligado.');
    const ok = betbyLink.linkByHand(Number(req.body?.eventId), str(req.body?.betbyId, 40));
    if (ok === 'taken') throw new HttpError(409, 'Esse jogo da BETBY já está ligado a outro jogo. Desligue-o lá primeiro.');
    if (!ok) throw new HttpError(404, 'Jogo da WinHouse ou da BETBY não encontrado.');
    res.json({ ok: true });
  });
  admin.delete('/betby-link/:id', (req, res) => res.json({ ok: !!betbyLink?.unlink(Number(req.params.id)) }));
  // The competition-winner events WinHouse sent lately (raw), to check how it lists them.
  admin.get('/winhouse/outrights', (_req, res) => res.json({
    seen: whOutrightsSeen(),
    imported: db.prepare(`SELECT e.id, e.sport, e.competition, e.home, e.start_time, e.status,
        (SELECT COUNT(*) FROM selections s WHERE s.event_id = e.id AND s.active = 1) AS prices FROM events e
        WHERE e.source = 'winhouse' AND e.away = '' AND e.status IN ('scheduled', 'live') ORDER BY e.start_time LIMIT 100`).all(),
  }));
  // Probe: what WinHouse lists right now for the outright sports (Formula 1, MotoGP, golf, cycling) and
  // the football items that read like a competition's winner, raw; plus the book's routes that may serve
  // them (outrights / long term / ante-post / futures). Read only.
  admin.post('/winhouse/outrights/probe', async (_req, res, next) => {
    try {
      if (!winhouse?.enabled) throw new HttpError(409, 'WinHouse desligado.');
      const out = {};
      for (const [id, name] of [['40', 'Fórmula 1'], ['190', 'MotoGP'], ['9', 'Golfe'], ['17', 'Ciclismo'], ['1', 'Futebol']]) {
        const r = await winhouse.prematchBySport(id).catch((err) => ({ ok: false, error: err.message }));
        const items = r.ok ? eventsOf(r.body) : [];
        const pick = id === '1' ? items.filter((x) => /mundo|world cup|vencedor|winner|campe[aã]o|outright|melhor marcador|top scorer/i.test(`${x?.name} ${x?.league}`)) : items;
        out[name] = { status: r.status ?? (r.ok ? 200 : null), error: r.error || null, items: items.length, matching: pick.length,
          sample: pick.slice(0, 3).map((x) => JSON.stringify(x).slice(0, 1200)),
          keys: r.ok && r.body && typeof r.body === 'object' ? Object.keys(r.body).slice(0, 15) : null };
      }
      const d = await winhouse.discover({}).catch(() => null);
      out.routes = (d?.routes || []).map((x) => x.path || x).filter((p) => /outright|long|ante|future|winner|special|tournament|champion/i.test(String(p))).slice(0, 40);
      res.json(out);
    } catch (err) { next(err); }
  });
  admin.post('/feed/betby-sync', (_req, res) => res.json(betbyFeed ? (betbyFeed.sync({ force: true }), betbyFeed.status()) : { error: 'Importador BETBY não iniciado.' }));
  // A few real games exactly as the feed sends them (for building the BETBY importer).
  admin.post('/betby/sample', async (_req, res, next) => {
    try {
      if (!betbyCollector) return res.json({ error: 'Coletor BETBY não iniciado.' });
      if (betbyCollector.on && !betbyCollector.stores.live.size) await betbyCollector.poll().catch(() => {});
      res.json(betbyCollector.sample());
    } catch (err) { next(err); }
  });
  admin.post('/betby/check', async (_req, res, next) => {
    try {
      if (betbyCollector?.on) await betbyCollector.poll().catch(() => {});
      const steps = betbyCollector ? await betbyCollector.diagnose() : [{ name: 'Coletor BETBY', ok: false, detail: 'não iniciado' }];
      // End-to-end: match our live/upcoming football games to a BETBY event and read its player markets.
      if (betbyCollector?.on) {
        const ours = db.prepare(`SELECT id, sport, competition, home, away, start_time FROM events
          WHERE sport = 'futebol' AND status IN ('live', 'scheduled') AND start_time <= ? ORDER BY status = 'live' DESC, start_time LIMIT 60`)
          .all(new Date(Date.now() + 2 * 24 * 3600_000).toISOString());
        const altOf = async (e) => { const gf = await goalApi?.link?.(e).catch(() => null); return gf ? [{ home: gf.home?.name, away: gf.away?.name }] : []; };
        let matched = 0; let withMarkets = 0; let example = null;
        for (const e of ours) {
          const m = betbyCollector.matchEvent({ sport: e.sport, home: e.home, away: e.away, start: e.start_time, altNames: await altOf(e) });
          if (!m) continue;
          matched += 1;
          if (withMarkets < 1) {
            const pm = await betbyCollector.footballPlayerMarkets(m.event).catch(() => []);
            if (pm.length) { withMarkets += 1; example = { e, pm }; }
          }
        }
        steps.push({ name: 'Casamento com os nossos jogos (futebol)', ok: matched > 0, detail: `${matched} de ${ours.length} jogos nossos casados com a BETBY` });
        if (example) {
          const lines = example.pm.slice(0, 3).map((m) => `${m.marketName} →${m.kind}: ${m.outcomes.filter((o) => o.name).slice(0, 3).map((o) => `${o.name}${o.odd ? ` @${o.odd}` : ''}`).join(', ')}`);
          steps.push({ name: `Mercados no nosso jogo: ${example.e.home} - ${example.e.away}`, ok: true, detail: lines.join(' · ') });
        }
        // Shadow settlement proof: take a LIVE matched football game, read GOAL API's who-scored, and show
        // what the grader would settle for each scorer market — no bets, no money, just validation.
        if (goalApi?.enabled) {
          const liveOurs = ours.filter((e) => e.status === 'live' || true); // scheduled too (grades as pending)
          let graded = null;
          for (const e of liveOurs) {
            const m = betbyCollector.matchEvent({ sport: e.sport, home: e.home, away: e.away, start: e.start_time, altNames: await altOf(e) });
            if (!m) continue;
            const pm = await betbyCollector.footballPlayerMarkets(m.event).catch(() => []);
            const scorer = pm.find((x) => x.kind === 'anytime_scorer');
            if (!scorer) continue;
            const report = await goalApi.matchReport(e).catch(() => null);
            if (!report) { graded = { e, note: 'GOAL API ainda sem relatório deste jogo' }; continue; }
            const finished = e.status === 'finished';
            const rows = scorer.outcomes.filter((o) => o.name && !/sem golo|no goal/i.test(o.name)).slice(0, 6).map((o) => {
              const g = gradePlayerMarket({ kind: 'anytime_scorer', player: o.name, side: m.swapped ? 'away' : 'home' }, report, { finished });
              return `${o.name}: ${g.result}${g.confidence && g.confidence !== 'none' ? ` (${g.confidence})` : ''}`;
            });
            graded = { e, rows, players: report.players.length };
            break;
          }
          if (graded?.rows) {
            steps.push({ name: `Liquidação-sombra (GOAL API): ${graded.e.home} - ${graded.e.away}`, ok: true, detail: `${graded.players} jogadores no relatório · ${graded.rows.join(' · ')}` });
          } else if (graded?.note) {
            steps.push({ name: 'Liquidação-sombra (GOAL API)', ok: false, detail: graded.note });
          } else {
            steps.push({ name: 'Liquidação-sombra (GOAL API)', ok: false, detail: 'nenhum jogo ao vivo casado com mercado de marcador agora' });
          }
          // Lineups raw shape for that same live game, so the starters/bench parser can be matched to reality.
          if (graded?.e && goalApi.lineups) {
            const lu = await goalApi.lineups(graded.e).catch(() => null);
            steps.push({ name: `Formações: ${graded.e.home} - ${graded.e.away}`, ok: Boolean(lu && (lu.home.starters.length || lu.away.starters.length)),
              detail: lu ? `titulares ${lu.home.starters.length}/${lu.away.starters.length} · suplentes ${lu.home.bench.length}/${lu.away.bench.length}` : 'sem resposta de /fixtures/{id}/lineups' });
            if (lu) steps.push({ name: 'Formações cruas (forma real)', ok: false, detail: JSON.stringify(lu.raw).slice(0, 900) });
          }
        }
      }
      res.json({ steps });
    } catch (err) { next(err); }
  });

  admin.get('/campaigns', (_req, res) => {
    const optedIn = (channel) => campaigns.audience({ channel, segment: 'all' }).length;
    const registered = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'user' AND banned_at IS NULL").get().n;
    res.json({ status: campaigns.status(), segments: SEGMENTS, optedIn: { email: optedIn('email'), sms: optedIn('sms'), push: optedIn('push'), registered }, campaigns: campaigns.list().map(campaignOut) });
  });
  admin.post('/campaigns/check', async (_req, res, next) => {
    try { res.json({ steps: brevo ? await brevo.diagnose() : [{ name: 'Brevo', ok: false, detail: 'não configurado' }] }); }
    catch (err) { next(campaignError(err)); }
  });
  admin.post('/campaigns/count', (req, res) => {
    try { res.json({ count: campaigns.audience({ channel: req.body?.channel, segment: req.body?.segment, days: req.body?.days }).length }); }
    catch (err) { throw campaignError(err); }
  });
  admin.post('/campaigns/test', async (req, res, next) => {
    try {
      await campaigns.test(req.body || {}, { userId: req.user.id, email: req.user.email, phone: str(req.body?.testPhone, 30) || req.user.phone, name: req.user.name }, siteUrl(req));
      res.json({ ok: true });
    } catch (err) { next(campaignError(err)); }
  });
  admin.post('/campaigns', (req, res) => {
    try {
      const r = campaigns.start(req.body || {}, { by: req.user.email, baseUrl: siteUrl(req) });
      r.done.catch((err) => console.warn(`[campanhas] #${r.id}: ${err.message}`));
      res.status(201).json({ id: r.id, total: r.total });
    } catch (err) { throw campaignError(err); }
  });

  // ---------- Telegram channel ----------

  /** The bot's state, the admin's posts and the games posted automatically (newest first). */
  admin.get('/telegram', (_req, res) => {
    const promos = db.prepare(`SELECT p.*, e.home, e.away, e.competition, e.start_time FROM telegram_promos p LEFT JOIN events e ON e.id = p.event_id
      ORDER BY p.id DESC LIMIT 50`).all();
    res.json({
      status: telegram ? telegram.status() : { enabled: false },
      posts: db.prepare('SELECT * FROM telegram_posts ORDER BY id DESC LIMIT 50').all(),
      tickets: db.prepare("SELECT * FROM telegram_tickets WHERE legs != '[]' OR error IS NOT NULL ORDER BY id DESC LIMIT 30").all()
        .map((t) => ({ id: t.id, slot: t.slot, legs: JSON.parse(t.legs), odds: t.odds_x100 / 100, stake: t.stake_cents / 100, status: t.status, error: t.error, createdAt: t.created_at })),
      promos: promos.map((p) => ({ id: p.id, eventId: p.event_id, game: p.home ? `${p.home} - ${p.away}` : `#${p.event_id}`, competition: p.competition, startTime: p.start_time,
        tier: p.tier, status: p.status, error: p.error, createdAt: p.created_at })),
    });
  });

  /** Publishes a post now: { type: custom | promotion | bet_ticket, title, body, ctaText?, ctaUrl? }. */
  admin.post('/telegram/posts', wrap(async (req, res) => {
    if (!telegram?.enabled) throw new HttpError(409, 'Telegram não está configurado: defina TELEGRAM_BOT_TOKEN e TELEGRAM_CHANNEL_ID no Railway.');
    const b = req.body || {};
    const type = ['custom', 'promotion', 'bet_ticket'].includes(b.type) ? b.type : null;
    const title = str(b.title, 200);
    const body = str(b.body, 3500);
    const ctaText = str(b.ctaText, 60);
    const ctaUrl = str(b.ctaUrl, 500);
    if (!type) throw new HttpError(400, 'Tipo inválido.');
    if (!title || !body) throw new HttpError(400, 'Título e texto são obrigatórios.');
    if (ctaText && !/^https:\/\//.test(ctaUrl)) throw new HttpError(400, 'O botão precisa de um link https://.');
    const r = await telegram.publish({ type, title, body, ctaText, ctaUrl, by: req.user.email });
    if (!r.ok) throw new HttpError(502, `Telegram: ${r.error}`);
    res.status(201).json({ id: r.id, messageId: r.messageId });
  }));

  /** Automatic posts on / off, or the next game posted now (whatever the gap). */
  admin.post('/telegram/auto', (req, res) => {
    setSetting(db, 'telegram.auto', req.body?.on !== false);
    res.json({ status: telegram ? telegram.status() : { enabled: false } });
  });
  /** Suggested tickets: { on, times: ['12:00', …], legs, minOdds, maxOdds, stake, hours }. */
  admin.post('/telegram/tickets/config', (req, res) => {
    const b = req.body || {};
    const num = (v, min, max) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n >= min && n <= max ? n : null; };
    const times = String(Array.isArray(b.times) ? b.times.join(',') : b.times || '').split(/[,;\s]+/).filter(Boolean);
    if (times.some((t) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(t))) throw new HttpError(400, 'Horários no formato HH:MM, separados por vírgulas (ex.: 12:00, 18:00).');
    const c = { on: b.on === true, times: [...new Set(times)].sort().slice(0, 12), legs: num(b.legs, 2, 8), minOdds: num(b.minOdds, 1.01, 20), maxOdds: num(b.maxOdds, 1.01, 50), stake: num(b.stake, 1, 10_000), hours: num(b.hours, 1, 48) };
    if ([c.legs, c.minOdds, c.maxOdds, c.stake, c.hours].includes(null)) throw new HttpError(400, 'Valores inválidos: jogos 2–8, odds entre 1.01 e 50, aposta 1–10000 €, janela 1–48 h.');
    if (c.minOdds > c.maxOdds) throw new HttpError(400, 'A odd mínima não pode ser maior que a máxima.');
    c.legs = Math.round(c.legs);
    setSetting(db, 'telegram.tickets', c);
    res.json({ tickets: c });
  });
  admin.post('/telegram/tickets/post', wrap(async (_req, res) => {
    if (!telegram?.enabled) throw new HttpError(409, 'Telegram não está configurado: defina TELEGRAM_BOT_TOKEN e TELEGRAM_CHANNEL_ID no Railway.');
    res.json(await telegram.postTicket());
  }));
  admin.post('/telegram/promote', wrap(async (_req, res) => {
    if (!telegram?.enabled) throw new HttpError(409, 'Telegram não está configurado: defina TELEGRAM_BOT_TOKEN e TELEGRAM_CHANNEL_ID no Railway.');
    res.json(await telegram.promoteNext({ force: true }));
  }));

  // ---------- banners (top of the casino) ----------
  const bannerErr = (fn) => (req, res) => {
    try { fn(req, res); } catch (err) { throw err instanceof BannerError ? new HttpError(400, err.message) : err; }
  };
  admin.get('/banners', (_req, res) => res.json({ banners: banners.all() }));
  admin.post('/banners', bannerErr((req, res) => res.json({ banner: banners.save(req.body || {}) })));
  admin.post('/banners/order', (req, res) => res.json({ banners: banners.reorder(Array.isArray(req.body?.ids) ? req.body.ids : []) }));
  admin.post('/banners/:id/enabled', (req, res) => {
    if (!banners.setEnabled(req.params.id, req.body?.on === true)) throw new HttpError(404, 'Banner não encontrado.');
    res.json({ ok: true });
  });
  admin.post('/banners/:id/delete', (req, res) => {
    if (!banners.remove(req.params.id)) throw new HttpError(404, 'Banner não encontrado.');
    res.json({ ok: true });
  });

  // ---------- destaques (one game shown big between the casino rows) ----------
  const spotErr = (fn) => (req, res) => {
    try { fn(req, res); } catch (err) { throw err instanceof SpotlightError ? new HttpError(400, err.message) : err; }
  };
  admin.get('/spotlights', wrap(async (_req, res) => {
    const list = await Promise.all(spotlights.all().map(async (s) => {
      const g = bb ? await bb.game(s.gameId) : null;
      return { ...s, game: g ? { id: g.id, name: g.name, provider: g.provider, image: g.image } : { id: s.gameId, name: `Jogo ${s.gameId} (fora do catálogo)`, missing: true } };
    }));
    res.json({ spotlights: list, after: SPOT_AFTER });
  }));
  admin.post('/spotlights', spotErr((req, res) => res.json({ spotlight: spotlights.save(req.body || {}) })));
  admin.post('/spotlights/order', (req, res) => res.json({ spotlights: spotlights.reorder(Array.isArray(req.body?.ids) ? req.body.ids : []) }));
  admin.post('/spotlights/:id/enabled', (req, res) => {
    if (!spotlights.setEnabled(req.params.id, req.body?.on === true)) throw new HttpError(404, 'Destaque não encontrado.');
    res.json({ ok: true });
  });
  admin.post('/spotlights/:id/delete', (req, res) => {
    if (!spotlights.remove(req.params.id)) throw new HttpError(404, 'Destaque não encontrado.');
    res.json({ ok: true });
  });

  // ---------- coleções (rows of games chosen by the operator) ----------
  const collectionErr = (fn) => (req, res) => {
    try { fn(req, res); } catch (err) { throw err instanceof CollectionError ? new HttpError(400, err.message) : err; }
  };
  admin.get('/collections', wrap(async (_req, res) => {
    const list = collections.all();
    // Each collection with its games' names and pictures (the editor shows them).
    const games = async (ids) => (await Promise.all(ids.map(async (id) => {
      const g = bb ? await bb.game(id) : null;
      return g ? { id: g.id, name: g.name, provider: g.provider, image: g.image } : { id, name: `Jogo ${id} (fora do catálogo)`, provider: '', image: null, missing: true };
    })));
    res.json({ collections: await Promise.all(list.map(async (c) => ({ ...c, games: await games(c.games) }))) });
  }));
  admin.post('/collections', collectionErr((req, res) => res.json({ collection: collections.save(req.body || {}) })));
  admin.post('/collections/order', (req, res) => res.json({ collections: collections.reorder(Array.isArray(req.body?.ids) ? req.body.ids : []) }));
  admin.post('/collections/:id/enabled', (req, res) => {
    if (!collections.setEnabled(req.params.id, req.body?.on === true)) throw new HttpError(404, 'Coleção não encontrada.');
    res.json({ ok: true });
  });
  admin.post('/collections/:id/delete', (req, res) => {
    if (!collections.remove(req.params.id)) throw new HttpError(404, 'Coleção não encontrada.');
    res.json({ ok: true });
  });

  // ---------- películas (covers over parts of casino games) ----------
  const skinErr = (fn) => (req, res) => {
    try { fn(req, res); } catch (err) { throw err instanceof SkinError ? new HttpError(400, err.message) : err; }
  };
  admin.get('/skins', (_req, res) => res.json({ mode: getSetting(db, 'casino.skins', 'off'), skins: skins.all() }));
  // Opens a game for the admin inside the editor (no money moves: the cover is made with the game idle).
  admin.post('/skins/launch', wrap(async (req, res) => {
    const code = String(req.body?.code || '');
    if (!casino?.enabled) throw new HttpError(409, 'A Palace não está configurada: não é possível abrir o jogo aqui.');
    const game = (await casino.games()).games.find((g) => g.code === code);
    if (!game) throw new HttpError(404, 'Jogo não encontrado no catálogo da Palace.');
    res.json({ url: await casino.launch(req.user, { providerId: game.providerId, gameCode: game.code, returnUrl: '' }) });
  }));
  admin.get('/skins/:id/ref', (req, res) => sendImage(res, skins.image(req.params.id, 'ref')));
  admin.get('/skins/:id/clean', (req, res) => sendImage(res, skins.image(req.params.id, 'clean')));
  admin.post('/skins', skinErr((req, res) => res.json({ skin: skins.save(req.body || {}) })));
  admin.post('/skins/:id/enabled', (req, res) => {
    if (!skins.setEnabled(req.params.id, req.body?.on === true)) throw new HttpError(404, 'Película não encontrada.');
    res.json({ ok: true });
  });
  admin.post('/skins/:id/delete', (req, res) => {
    if (!skins.remove(req.params.id)) throw new HttpError(404, 'Película não encontrada.');
    res.json({ ok: true });
  });

  /** The casino cards' size: height (100–200 % of the width), cover fit, games per row (0: automatic). */
  admin.get('/casino/cards', (_req, res) => res.json(casinoCards()));
  admin.post('/casino/cards', (req, res) => {
    const b = req.body || {};
    setSetting(db, 'casino.cards', {
      height: Number(b.height), width: Number(b.width), ring: Number(b.ring), fit: b.fit, cols: Number(b.cols),
      bright: Number(b.bright), contrast: Number(b.contrast), sat: Number(b.sat), sharp: Number(b.sharp),
    });
    res.json(casinoCards());
  });

  /** One game's cover stretched in height / moved up or down (zy 100 and oy 0, or remove: back to normal). */
  admin.get('/casino/art', (_req, res) => res.json({ games: casinoArt() }));
  admin.post('/casino/art', (req, res) => {
    const image = String(req.body?.image || '');
    if (!/^https:\/\/\S+$/.test(image) || image.length > 1000) throw new HttpError(400, 'Imagem do jogo inválida.');
    const rest = casinoArt().filter((a) => a.image !== image);
    const zy = Math.round(Number(req.body?.zy)) || 100;
    const oy = Math.round(Number(req.body?.oy)) || 0;
    const keep = !req.body?.remove && (zy !== 100 || oy !== 0);
    setSetting(db, 'casino.artFix', keep ? [...rest, { image, name: req.body?.name, zy, oy }].slice(-300) : rest);
    res.json({ games: casinoArt() });
  });

  /** Covers over the "buy free spins" panel of some Pragmatic games: off | admin (trial) | all. */
  admin.post('/casino/skins', (req, res) => {
    const mode = ['off', 'admin', 'all'].includes(req.body?.mode) ? req.body.mode : 'off';
    setSetting(db, 'casino.skins', mode);
    res.json({ mode });
  });

  /** Who serves the slots: BigBang (everything) or Palace (slots) + BigBang (live tables). */
  admin.post('/casino/mode', wrap(async (req, res) => {
    const on = req.body?.split === true;
    if (on && !casino?.enabled) throw new HttpError(409, 'A Palace não está configurada: defina CASINO_API_URL e CASINO_API_TOKEN no Railway.');
    setSetting(db, 'casino.split', on);
    bb?.reload();
    const all = bb ? await bb.games() : null;
    res.json({ split: on, games: all?.games.length ?? 0, error: all?.error || null });
  }));
  /** Free spins on Palace (locks the bet / refuses over-bets) while the main casino stays on BigBang. */
  admin.post('/casino/fs-palace', (req, res) => {
    const on = req.body?.on === true;
    if (on && !casino?.enabled) throw new HttpError(409, 'A Palace não está configurada: defina CASINO_API_URL e CASINO_API_TOKEN no Railway.');
    setSetting(db, 'casino.fsPalace', on);
    res.json({ fsPalace: on });
  });
  /** Standard (BigBang's own engines) or Premium (the providers' original games) when both exist. */
  admin.post('/casino/premium', wrap(async (req, res) => {
    setSetting(db, 'casino.premium', req.body?.on === true);
    bb?.reload();
    const all = bb ? await bb.games() : null;
    res.json({ premium: req.body?.on === true, games: all?.games.length ?? 0, premiumGames: all?.games.filter((g) => g.premium).length ?? 0 });
  }));
  // Opens one game for the admin and shows its address (secrets masked): does it carry a jurisdiction?
  admin.post('/casino/launch-inspect', wrap(async (req, res) => {
    if (!casino?.enabled) throw new HttpError(503, 'Defina CASINO_API_URL e CASINO_API_TOKEN no Railway.');
    res.json(await casino.inspectLaunch(req.user, {
      name: String(req.body?.name || 'Gates of Olympus').slice(0, 80),
      jurisdiction: String(req.body?.jurisdiction || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 12),
      open: req.body?.open === true,
    }));
  }));
  admin.post('/casino/palace-test', wrap(async (_req, res) => {
    if (!casino?.enabled) return res.json({ steps: [{ name: 'Configuração', ok: false, detail: 'Defina CASINO_API_URL e CASINO_API_TOKEN no Railway.' }] });
    res.json({ steps: await casino.diagnose() });
  }));

  /** Games hidden from the casino: names or ids, one per line (or comma-separated). */
  admin.post('/casino/hidden', (req, res) => {
    const list = [...new Set(String(req.body?.hidden || '').split(/[\n,;]+/).map((x) => x.trim().slice(0, 120)).filter(Boolean))].slice(0, 500);
    setSetting(db, 'casino.hidden', list);
    res.json({ hidden: list });
  });

  // The jurisdiction sent with every BigBang launch (to try to hide "Comprar Rodadas Grátis" where
  // BigBang supports it). Both the parameter name and value are set here, since we don't know BigBang's
  // exact name. Empty value = send nothing. If BigBang rejects it, the launch retries without it.
  admin.post('/casino/bb-jurisdiction', (req, res) => {
    const value = String(req.body?.value || '').trim().slice(0, 20);
    const keyName = String(req.body?.key || '').trim().replace(/[^A-Za-z0-9_]/g, '').slice(0, 40);
    setSetting(db, 'casino.bbJurisdiction', value);
    setSetting(db, 'casino.bbJurisdictionKey', value ? keyName : '');
    res.json({ bbJurisdiction: value, bbJurisdictionKey: value ? (keyName || 'jurisdiction') : '' });
  });
  // The BigBang launch parameter that fixes the bet (free spins open already at €0.10). Name only — the
  // value is the free-spin bet. Empty = don't send it. If BigBang rejects it, the launch retries without.
  admin.post('/casino/bb-betparam', (req, res) => {
    const name = String(req.body?.name || '').trim().replace(/[^A-Za-z0-9_]/g, '').slice(0, 40);
    setSetting(db, 'casino.bbBetParam', name);
    res.json({ bbBetParam: name });
  });
  // Test launch on BigBang (demo, no money) with an ad-hoc jurisdiction parameter: see the address/response
  // and open the game to check whether "Comprar Rodadas Grátis" is hidden — like the Palace tool.
  admin.post('/casino/bb-launch-inspect', wrap(async (req, res) => {
    if (!bb) throw new HttpError(503, 'Big Bang não configurado.');
    res.json(await bb.inspectLaunch({
      name: String(req.body?.name || '').slice(0, 80),
      jurisdictionKey: String(req.body?.key || '').slice(0, 40),
      jurisdictionValue: String(req.body?.value || '').slice(0, 40),
      open: req.body?.open === true,
    }));
  }));

  // The sportsbooks plugged into BigBang (Betby, BTi, SABA…): hidden from the public casino, opened
  // only here so the admin can see how each works and how its data comes through the API.
  admin.get('/casino/sportsbooks', wrap(async (_req, res) => {
    if (!bb) throw new HttpError(503, 'Big Bang não configurado.');
    res.json({ books: await bb.sportsbooks() });
  }));
  // Search the whole Big Bang catalogue (hidden games included) to find a game's real name and id.
  admin.get('/casino/search', wrap(async (req, res) => {
    if (!bb) throw new HttpError(503, 'Big Bang não configurado.');
    res.json(await bb.searchAll(String(req.query?.q || '').slice(0, 60)));
  }));
  admin.post('/casino/sportsbook-launch', wrap(async (req, res) => {
    if (!bb) throw new HttpError(503, 'Big Bang não configurado.');
    const g = await bb.anyGame(req.body?.gameId);
    if (!g) throw new HttpError(404, 'Jogo não encontrado no catálogo da Big Bang.');
    const origin = `${req.protocol}://${req.get('host')}`;
    const url = await bb.launch({ gameId: g.id, token: playerToken(req.user.id), returnUrl: `${origin}/casino-return.html` });
    res.json({ url, game: { id: g.id, name: g.name, provider: g.provider } });
  }));

  admin.post('/casino/test', wrap(async (_req, res) => {
    if (bb) return res.json({ steps: (await bb.diagnose()).steps });
    if (!casino) return res.json({ steps: [{ name: 'Configuração', ok: false, detail: 'Casino não inicializado.' }] });
    res.json({ steps: await casino.diagnose() });
  }));

  // Put back the stakes of crashed casino rounds now, instead of waiting for the periodic sweep. An
  // optional `graceMinutes` lets the admin reach rounds that have been stuck for less than the default.
  admin.post('/casino/refund-stuck', (req, res) => {
    if (!bb?.refundStuckRounds) return res.json({ refunded: 0, cents: 0, note: 'BigBang não está ativo.' });
    const grace = Math.max(5, Math.min(1440, Number(req.body?.graceMinutes) || 30));
    const out = bb.refundStuckRounds({ graceMinutes: grace });
    res.json({ ...out, euros: cents(out.cents), graceMinutes: grace, stats: bb.stuckStats(grace) });
  });

  admin.get('/casino', wrap(async (req, res) => {
    if (bb) {
      const all = await bb.games();
      const sum = (type) => cents(db.prepare('SELECT COALESCE(SUM(amount_cents), 0) AS s FROM transactions WHERE type = ?').get(type).s);
      const origin = `${req.protocol}://${req.get('host')}`;
      return res.json({
        bigbang: true, enabled: true, sandbox: bb.sandbox, games: all.games.length, providers: all.providers.length, error: all.error,
        bets: -sum('casino_bet'), wins: sum('casino_win'), freeSpinWins: sum('free_spin_win'),
        stuckRounds: bb.stuckStats ? bb.stuckStats() : null,
        callbacks: { userData: `${origin}/api/casino/bb/user`, balanceChange: `${origin}/api/casino/bb/balance` }, calls: bb.callLog(), hidden: bb.hiddenList(),
        serverDelay: loopDelay(),
        bbJurisdiction: getSetting(db, 'casino.bbJurisdiction', ''), bbJurisdictionKey: getSetting(db, 'casino.bbJurisdictionKey', ''), bbBetParam: getSetting(db, 'casino.bbBetParam', ''),
        // Split: Palace for the slots, BigBang only for the live tables (setting casino.split).
        premium: getSetting(db, 'casino.premium', false) === true,
        split: !!getSetting(db, 'casino.split', false), fsPalace: !!getSetting(db, 'casino.fsPalace', false), skins: getSetting(db, 'casino.skins', 'off'), palace: { configured: !!casino?.enabled, urlSet: !!config.casino.baseUrl, tokenSet: !!config.casino.token, fsBetLocked: !!config.casino.fsBetParam },
      });
    }
    if (!casinoOn()) {
      return res.json({ enabled: false, urlSet: !!config.casino.baseUrl, tokenSet: !!config.casino.token });
    }
    let agent = null;
    let error = null;
    try { agent = await casino.agentInfo(); } catch (err) { error = err.message; }
    const moved = db.prepare(
      "SELECT type, COALESCE(SUM(amount_cents), 0) AS s FROM transactions WHERE type IN ('casino_out', 'casino_in') GROUP BY type"
    ).all().reduce((acc, r) => ({ ...acc, [r.type]: cents(r.s) }), {});
    res.json({ enabled: true, agent, error, sentToCasino: -(moved.casino_out || 0), returnedFromCasino: moved.casino_in || 0 });
  }));

  // SportScore: what its routes carry (live list, one match, the live tracker), raw, for the admin.
  const needSportScore = () => { if (!sportscore) throw new HttpError(503, 'SportScore desligado (SPORTSCORE=0 no Railway).'); };
  admin.get('/sportscore', (_req, res) => res.json(sportscore ? { enabled: true, ...sportscore.status() } : { enabled: false }));
  admin.get('/sportscore/matches', wrap(async (req, res) => {
    needSportScore();
    res.json(rawForAdmin(await sportscore.matches(String(req.query.sport || ''), Number(req.query.limit) || 20)));
  }));
  admin.get('/sportscore/match', wrap(async (req, res) => {
    needSportScore();
    res.json(rawForAdmin(await sportscore.match(String(req.query.sport || ''), String(req.query.slug || '').slice(0, 200))));
  }));
  admin.get('/sportscore/tracker', wrap(async (req, res) => {
    needSportScore();
    res.json(rawForAdmin(await sportscore.tracker(String(req.query.sport || ''), String(req.query.id || '').slice(0, 40))));
  }));
  // Auto-link test: given a site sport and the two team names, find the SportScore fixture and its
  // live tracker id (Etapa 1). Confirms the matcher works on a real game before it drives the site.
  admin.get('/sportscore/resolve', wrap(async (req, res) => {
    needSportScore();
    res.json(await resolveTracker(sportscore, {
      sport: String(req.query.sport || ''), home: String(req.query.home || '').slice(0, 120), away: String(req.query.away || '').slice(0, 120),
    }));
  }));
  // Court widget framing, per sport — read and save, plus a live widget URL to preview it on.
  const cropAll = () => Object.fromEntries(COURT_SPORTS.map((s) => [s, cropOf(s)]));
  admin.get('/court-crop', (_req, res) => res.json({ crop: cropAll(), sports: COURT_SPORTS }));
  admin.post('/court-crop', (req, res) => {
    const def = (s) => COURT_CROP_DEFAULT[s] || { size: 112, box: 96, up: 0 };
    const clamp = (v, lo, hi, fb) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v))) : fb);
    const clean = (c, s) => {
      const size = Math.max(40, Math.min(300, Number(c?.size) || def(s).size));
      const box = Math.max(30, Math.min(260, Number(c?.box) || def(s).box));
      const up = Math.max(0, Math.min(120, Number(c?.up) || 0));
      // PC values default to the phone ones when omitted.
      return { size, box, up, pcSize: clamp(c?.pcSize, 40, 300, size), pcBox: clamp(c?.pcBox, 30, 260, box), pcUp: clamp(c?.pcUp, 0, 120, up) };
    };
    const body = req.body || {};
    const saved = COURT_SPORTS.reduce((o, s) => { o[s] = cropOf(s); return o; }, {});
    for (const s of COURT_SPORTS) if (body[s]) saved[s] = clean(body[s], s);
    setSetting(db, 'court.crop', saved);
    res.json({ crop: cropAll() });
  });

  // League manager: every league with games now (per sport), and which are switched off. Blocking hides
  // a league's games site-wide at once, reversibly (nothing is deleted; switch it back on and they return).
  const LEAGUE_WOMEN = /\b(wom[ae]n|women|femin|femen|f[ée]mini|damen|frauen|ladies|mulheres|wta)\b|\(w\)|\(f\)/i;
  const LEAGUE_YOUTH = /\b(u-?\s?\d{2}|sub-?\s?\d{2}|under-?\s?\d{2}|juvenil|juvenis|youth|jugend|primavera)\b/i;
  admin.get('/leagues', (_req, res) => {
    const bl = blockedLeagues();
    const rows = db.prepare(`SELECT sport, competition, COUNT(*) AS n, SUM(CASE WHEN status = 'live' THEN 1 ELSE 0 END) AS live
      FROM events WHERE status IN ('scheduled', 'live') AND (status = 'live' OR start_time > ?) GROUP BY sport, competition`).all(nowIso());
    const leagues = rows.map((r) => ({
      sport: r.sport, competition: r.competition, count: r.n, live: r.live || 0, blocked: bl.has(leagueKey(r.competition)),
      kind: LEAGUE_WOMEN.test(r.competition) ? 'women' : LEAGUE_YOUTH.test(r.competition) ? 'youth' : null,
    })).sort((a, b) => a.sport.localeCompare(b.sport) || b.count - a.count || a.competition.localeCompare(b.competition));
    res.json({ leagues, blocked: getSetting(db, 'leagues.blocked', []) });
  });
  admin.post('/leagues', (req, res) => {
    const list = Array.isArray(req.body?.blocked)
      ? [...new Set(req.body.blocked.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.slice(0, 160)))].slice(0, 4000) : [];
    setSetting(db, 'leagues.blocked', list);
    res.json({ ok: true, blocked: list });
  });
  // One live match's widget URL, so the admin can preview the framing on a real game (also shows the id
  // and URL we send, which is handy when a sport misbehaves).
  admin.get('/court-preview', wrap(async (req, res) => {
    needSportScore();
    const sport = String(req.query.sport || 'tenis');
    if (!COURT_SPORTS.includes(sport)) return res.json({ url: null, reason: 'Desporto sem campo.' });
    const rows = db.prepare("SELECT * FROM events WHERE sport = ? AND status = 'live' ORDER BY updated_at DESC LIMIT 12").all(sport);
    if (!rows.length) return res.json({ url: null, reason: 'Nenhum jogo ao vivo deste desporto agora.' });
    // Try several live games: many small leagues aren't on SportScore, so the first may not resolve.
    let r = null, row = null;
    for (const cand of rows) {
      if (!row) row = cand;
      const hit = await resolveTracker(sportscore, { sport, home: cand.home, away: cand.away });
      if (hit?.found) { r = hit; row = cand; break; }
    }
    if (!r) return res.json({ url: null, reason: `Não liguei nenhum dos ${rows.length} jogos ao vivo (ex.: "${row.home} vs ${row.away}"). A SportScore pode não ter estes jogos — tente com outro jogo ao vivo.`, match: `${row.home} vs ${row.away}` });
    const st = sportscore.status();
    const base = String(st.baseUrl || 'https://sportscore.com/api/widget').replace(/\/+$/, '');
    const url = `${base}/tracker/?sport=${r.ssSport}&id=${encodeURIComponent(r.trackerId)}&src=${encodeURIComponent(st.src || 'bet62')}`;
    res.json({ url, match: `${row.home} vs ${row.away}`, crop: cropOf(sport), ssSport: r.ssSport, trackerId: r.trackerId, via: r.via || null });
  }));

  // TheSports live tracker (MQTT) — admin test only, nothing of this reaches the public site yet.
  admin.get('/thesports', (_req, res) => res.json(thesportsLive ? { ...thesportsLive.status(), games: thesportsLive.snapshot(), court: theSportsCourt.status() } : { enabled: false }));
  admin.post('/thesports/listen', (req, res) => {
    if (!thesportsLive) throw new HttpError(503, 'TheSports desligado: defina THESPORTS_MQTT_URL no Railway.');
    if (req.body?.on === false) thesportsLive.stopAll(); else thesportsLive.listenAll();
    res.json({ ...thesportsLive.status(), games: thesportsLive.snapshot() });
  });
  admin.post('/thesports/clear', (_req, res) => { thesportsLive?.clear(); res.json({ ok: true }); });

  admin.get('/feed', (_req, res) => {
    res.json({
      ...(feed ? feed.status() : { enabled: false, provider: 'sports.bzzoiro.com' }),
      maintenance: maintenance(),
      tennis: tennis ? { ...tennis.status(), liveSocket: tennisLive ? tennisLive.status() : { enabled: false } } : { enabled: false },
      sports: Object.values(sports).map((f) => f.status()),
      propline: propline ? propline.status() : { enabled: false, keySet: false },
      requestBudget: providerSummary()[0] || null,
      winhouse: { enabled: !!winhouse?.enabled, feed: winhouseFeed ? winhouseFeed.status() : null, varSeen: getSetting(db, 'winhouse.varSeen', []) || [] },
      rapidStream: !!rapidStream?.enabled,
      rapidKey: !!rapidStream,
    });
  });

  // Maintenance screen on the site: on/off, whole site or sports only, and an optional message.
  admin.get('/maintenance', (_req, res) => res.json(maintenance()));
  admin.put('/maintenance', (req, res) => {
    const b = req.body || {};
    const before = maintenance();
    const on = !!b.on;
    setSetting(db, 'maintenance', {
      on, scope: b.scope === 'all' ? 'all' : 'sports', message: String(b.message || '').trim().slice(0, 300),
      since: on ? (before.on ? before.since : nowIso()) : null,
    });
    res.json(maintenance());
  });

  // Future games: how many days ahead to import (0–180), saved and read at once; "now" reads the lists straight away.
  admin.post('/winhouse/future', async (req, res, next) => {
    try {
      const days = Number(req.body?.days);
      if (!Number.isInteger(days) || days < 0 || days > 180) throw new HttpError(400, 'Dias inválidos (0 a 180).');
      setSetting(db, 'winhouse.futureDays', days);
      let result = null;
      if (req.body?.now && winhouseFeed?.enabled) result = await winhouseFeed.syncPrematch({ force: true });
      res.json({ futureDays: days, result, future: winhouseFeed?.status().last.future ?? null });
    } catch (err) { next(err); }
  });

  // WinHouse (evaluation): call every route from this server and report what comes back.
  admin.post('/winhouse/health', async (req, res, next) => {
    try {
      if (!winhouse?.enabled) throw new HttpError(409, 'WinHouse desligado: defina WINHOUSE_BASE_URL nas variáveis do servidor.');
      const gameId = /^\d{1,15}$/.test(String(req.body?.gameId || '')) ? String(req.body.gameId) : null;
      res.json(await winhouse.health({ gameId }));
    } catch (err) { next(err); }
  });

  // WinHouse: the match tracker's raw answers for one game (or the first live football match).
  admin.post('/winhouse/tracker', async (req, res, next) => {
    try {
      if (!winhouseTracker?.enabled) throw new HttpError(409, 'Tracker WinHouse desligado: defina WINHOUSE_BASE_URL (e não WINHOUSE_TRACKER=0).');
      const gameId = /^\d{1,15}$/.test(String(req.body?.gameId || '')) ? String(req.body.gameId) : null;
      if (gameId) return res.json(await winhouseTracker.inspect(gameId));
      // No game given: pick a live game of the chosen sport (default football) that WinHouse has in play
      // right now (a match already over answers "This match is no longer live"), best first; up to five
      // until one has a tracker. Use "Tracker basquete/ténis" to see whether WinHouse sends ball position
      // (look for `xy` / `ball` in the raw `data.sample`, or `data.normalized.ball`) for those sports.
      const sportId = /^\d{1,3}$/.test(String(req.body?.sportId || '')) ? Number(req.body.sportId) : 1;
      const sportName = WH_SPORTS[sportId] || `desporto ${sportId}`;
      const r = await winhouse.live();
      const ids = liveGamesByRank(eventsOf(r.body).filter((e) => Number(e.sport_id) === sportId && e.id !== undefined)).map((e) => String(e.id)).slice(0, 5);
      if (!ids.length) throw new HttpError(404, `Nenhum jogo de ${sportName} ao vivo na WinHouse agora.`);
      const tried = [];
      let out = null;
      for (const id of ids) {
        out = await winhouseTracker.inspect(id, { listenMs: 4_000 });
        tried.push({ gameId: id, found: out.widget.found });
        if (out.widget.found) break;
      }
      res.json({ ...out, tried });
    } catch (err) { next(err); }
  });

  // nexray "court" feed inspector (diagnostic only): connect to the Socket.IO /court namespace, subscribe to
  // one EventID and capture a few seconds of frames, to see whether the ball-position field (XY) is sent —
  // and in what format — for a given sport. Nothing reaches players; this only evaluates a third-party feed.
  admin.post('/nexray/court', async (req, res, next) => {
    try {
      const { inspectCourt } = await import('./nexray.js');
      res.json(await inspectCourt(req.body?.eventId, { url: str(req.body?.url, 200) || undefined, ms: Number(req.body?.ms) || 15000 }));
    } catch (err) { next(err); }
  });

  // WinHouse: what /ajax/livestream answers for a game and the HLS address made from it (works with
  // WINHOUSE_HLS off, to check access first). Tokens are shortened: the result is meant to be shared.
  admin.post('/winhouse/video', async (req, res, next) => {
    try {
      if (!winhouse?.enabled || !winhouse.livestream) throw new HttpError(409, 'WinHouse desligado: defina WINHOUSE_BASE_URL.');
      let gameId = /^\d{1,15}$/.test(String(req.body?.gameId || '')) ? String(req.body.gameId) : null;
      if (!gameId) {
        const live = db.prepare("SELECT external_id FROM events WHERE source = 'winhouse' AND status = 'live' ORDER BY start_time").all();
        gameId = (live.find((r) => winhouseFeed?.streamOf?.(r.external_id).has) || live[0])?.external_id ?? null;
        if (!gameId) throw new HttpError(404, 'Nenhum jogo WinHouse ao vivo agora.');
      }
      // With the seamless-wallet session when configured (WINHOUSE_WALLET_KEY + WINHOUSE_STREAM_PLAYER).
      let token = winhouseLive ? await winhouseLive.sessionToken() : null;
      let r = await winhouse.livestream(gameId, token);
      // Session refused (expired…): a fresh one, as the player's request does.
      let renewed = false;
      if (token && sessionRefused(r.body)) {
        token = await winhouseLive.sessionToken({ fresh: true });
        if (token) { r = await winhouse.livestream(gameId, token); renewed = true; }
      }
      const parsed = r.body ? parseLivestream(r.body, { hlsPath: config.winhouse.hlsPath, tvBase: config.winhouse.tvUrl }) : { error: 'resposta não é JSON' };
      const mask = (v) => JSON.parse(JSON.stringify(v ?? null).replace(/([?&]t=)([A-Za-z0-9._~%-]{12})[A-Za-z0-9._~%-]+/g, '$1$2…'));
      res.json({
        gameId, hlsEnabled: !!winhouseLive?.enabled, withStream: !!winhouseFeed?.streamOf?.(gameId).has,
        tenant: !!config.winhouse.tenant, apiKey: !!config.winhouse.apiKey, walletKey: !!config.winhouse.walletKey, streamPlayer: config.winhouse.streamPlayer || null,
        session: winhouseLive ? winhouseLive.session() : { configured: false, error: 'WINHOUSE_HLS=1 desligado' }, sentSession: !!token, renewed,
        livestream: { status: r.status, ms: r.ms, contentType: r.contentType, body: mask(r.body), text: r.body ? undefined : String(r.text || '').slice(0, 1500) },
        result: mask(parsed.error ? parsed : { streamId: parsed.streamId, embedUrl: parsed.embedUrl, hlsUrl: parsed.hlsUrl, expiresAt: parsed.expiresAt, expiresIn: parsed.expiresAt - Math.floor(Date.now() / 1000) }),
      });
    } catch (err) { next(err); }
  });

  // WinHouse: every market one game page offers (to map new ones).
  // WinHouse: the routes its own iframe uses (pages + scripts), to find the live game page.
  // The competitions WinHouse sent that were left out, and why (the name to add when one is missing).
  admin.get('/winhouse/skipped', (req, res) => res.json({ leagues: skippedLeagues(str(req.query.q, 60)) }));

  admin.post('/winhouse/discover', async (req, res, next) => {
    try {
      if (!winhouse?.enabled) throw new HttpError(409, 'WinHouse desligado: defina WINHOUSE_BASE_URL nas variáveis do servidor.');
      const gameId = /^\d{1,15}$/.test(String(req.body?.gameId || '')) ? String(req.body.gameId) : null;
      res.json(await winhouse.discover({ gameId }));
    } catch (err) { next(err); }
  });

  // How a WinHouse JWT (player session) is generated: run the token flows the book exposes and show the
  // token each returns, DECODED (header + claims), so the operator sees exactly where the JWT comes from
  // and what credential mints it. The real secret stays in the server env; only decoded claims are shown.
  admin.post('/winhouse/auth', async (req, res, next) => {
    try {
      if (!winhouse?.enabled) throw new HttpError(409, 'WinHouse desligado: defina WINHOUSE_BASE_URL nas variáveis do servidor.');
      const playerId = (String(req.body?.playerId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40)) || 'test-1';
      const signInToken = typeof req.body?.signInToken === 'string' ? req.body.signInToken.trim().slice(0, 4000) : '';
      const cfg = { baseUrl: config.winhouse.baseUrl || null, tenant: !!config.winhouse.tenant, apiKey: !!config.winhouse.apiKey, walletKey: !!config.winhouse.walletKey };
      const flows = [];
      const tokenOf = (body) => (body && typeof body === 'object' ? body.token || body.jwt || body.access_token || body.lToken || null : null);
      const mask = (t) => (typeof t === 'string' && t.length > 18 ? `${t.slice(0, 12)}…${t.slice(-6)}` : t);
      const run = async (name, endpoint, needs, enabled, fn) => {
        const f = { name, endpoint, needs, enabled };
        if (!enabled) { f.skipped = 'credencial em falta nas variáveis do servidor'; flows.push(f); return; }
        try {
          const r = await fn();
          const tok = tokenOf(r.body);
          Object.assign(f, {
            status: r.status, ok: r.ok, ms: r.ms,
            tokenPreview: tok ? mask(tok) : null, jwt: tok ? decodeJwt(tok) : null,
            body: r.body ? maskTokens(r.body) : undefined, text: r.body ? undefined : String(r.text || '').slice(0, 800),
          });
        } catch (e) { f.error = String((e && e.message) || e); }
        flows.push(f);
      };
      // The supported way to mint a WinHouse player JWT: the seamless-wallet session (wallet key + tenant).
      await run('tenantSession', '/tenant/session', 'WINHOUSE_WALLET_KEY + WINHOUSE_TENANT', cfg.walletKey && cfg.tenant, () => winhouse.tenantSession(playerId));
      await run('tenantSso', '/tenant/sso', 'WINHOUSE_WALLET_KEY + WINHOUSE_TENANT', cfg.walletKey && cfg.tenant, () => winhouse.tenantSso(playerId));
      // Only if an operator pasted a sign-in token to swap for a read-scope one.
      if (signInToken) await run('tokenL', '/aaa/token_l', 'token de login colado (x-access-token)', true, () => winhouse.tokenL(signInToken));
      res.json({ at: new Date().toISOString(), baseUrl: cfg.baseUrl, config: cfg, playerId, flows });
    } catch (err) { next(err); }
  });

  admin.post('/winhouse/markets', async (req, res, next) => {
    try {
      if (!winhouse?.enabled) throw new HttpError(409, 'WinHouse desligado: defina WINHOUSE_BASE_URL nas variáveis do servidor.');
      const gameId = /^\d{1,15}$/.test(String(req.body?.gameId || '')) ? String(req.body.gameId) : null;
      res.json(await winhouse.markets({ gameId, live: req.body?.live === true }));
    } catch (err) { next(err); }
  });

  // Second odds source: sync now, and its raw odds for one event.
  admin.post('/propline/sync', async (_req, res, next) => {
    try {
      if (!propline?.enabled) throw new HttpError(409, 'PropLine desligado: defina PROPLINE_API_KEY no servidor.');
      await propline.tick();
      res.json({ status: propline.status() });
    } catch (err) { next(err); }
  });
  admin.get('/events/:id/propline-odds', async (req, res, next) => {
    try {
      if (!propline?.enabled) throw new HttpError(409, 'PropLine desligado: defina PROPLINE_API_KEY no servidor.');
      let data;
      try { data = await propline.rawOdds(Number(req.params.id)); } catch (err) { data = { erro: err.message }; }
      if (data === null) data = { erro: 'Jogo ainda não associado a nenhum jogo da PropLine.' };
      const text = JSON.stringify(data, null, 2);
      res.json({ raw: text.length > 20_000 ? `${text.slice(0, 20_000)}\n…` : text });
    } catch (err) { next(err); }
  });

  admin.post('/feed/sync', async (_req, res, next) => {
    try {
      if (!feed || !feed.status().enabled) throw new HttpError(409, 'Feed desativado: defina BZZOIRO_API_TOKEN no servidor.');
      const result = await feed.syncAll();
      if (tennis?.status().enabled) result.tennis = await tennis.syncAll();
      for (const [key, f] of Object.entries(sports)) if (f.status().enabled) result[key] = await f.syncAll();
      res.json({ result, status: feed.status() });
    } catch (err) { next(err); }
  });

  // ---------- affiliates (admin) ----------

  const reasonOf = (req) => str(req.body?.reason, 300);
  admin.get('/affiliates', (req, res) => {
    // Each affiliate's link to share (bet62.plus/CODE: the code is kept for the registration).
    const base = siteUrl(req);
    const affiliates = adminAffiliates(db, { q: str(req.query.q, 80) }).map((a) => ({ ...a, link: a.code ? `${base}/${a.code}` : null }));
    res.json({ config: affiliateConfig(db), affiliates, reconciliation: reconcile(db), revshareReconciliation: reconcileRevshare(db) });
  });
  admin.get('/affiliates/manual-users', (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 100);
    const term = `%${q}%`;
    const users = db.prepare(`SELECT u.id, u.name, u.email, u.created_at, p.referral_code, p.status AS affiliate_status,
        p.enrolled_at, p.model AS affiliate_model,
        a.affiliate_user_id, au.name AS affiliate_name, au.email AS affiliate_email
      FROM users u
      LEFT JOIN affiliate_profiles p ON p.user_id = u.id
      LEFT JOIN referral_attributions a ON a.referred_user_id = u.id
      LEFT JOIN users au ON au.id = a.affiliate_user_id
      WHERE u.role = 'user' AND (? = '%%' OR u.name LIKE ? OR u.email LIKE ? OR CAST(u.id AS TEXT) LIKE ?)
      ORDER BY u.id DESC LIMIT 100`).all(term, term, term, term);
    res.json({ users: users.map((u) => ({ id: u.id, name: u.name, email: u.email, createdAt: u.created_at,
      affiliateCode: u.referral_code, affiliateStatus: u.affiliate_status,
      enrolled: !!u.enrolled_at, model: u.enrolled_at ? (u.affiliate_model === 'revshare' ? 'revshare' : 'first_deposit') : null,
      assignedAffiliate: u.affiliate_user_id ? { id: u.affiliate_user_id, name: u.affiliate_name, email: u.affiliate_email } : null })) });
  });
  admin.post('/affiliates/manual-assign', (req, res, next) => {
    try {
      const affiliateUserId = Number(req.body?.affiliateUserId);
      const userIds = [...new Set((Array.isArray(req.body?.userIds) ? req.body.userIds : []).map(Number))];
      const effectiveDate = String(req.body?.effectiveFrom || '');
      if (!Number.isSafeInteger(affiliateUserId) || affiliateUserId <= 0) throw new HttpError(400, 'Escolha um afiliado válido.');
      if (!userIds.length || userIds.length > 100 || userIds.some((id) => !Number.isSafeInteger(id) || id <= 0)) throw new HttpError(400, 'Selecione entre 1 e 100 jogadores.');
      const parsedEffectiveDate = new Date(`${effectiveDate}T00:00:00.000Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate) || Number.isNaN(parsedEffectiveDate.getTime()) || parsedEffectiveDate.toISOString().slice(0, 10) !== effectiveDate) throw new HttpError(400, 'Data de início inválida.');
      const affiliate = db.prepare("SELECT id, role, banned_at FROM users WHERE id = ?").get(affiliateUserId);
      if (!affiliate || affiliate.role !== 'user' || affiliate.banned_at) throw new HttpError(400, 'O afiliado escolhido não é válido ou está bloqueado.');
      if (userIds.includes(affiliateUserId)) throw new HttpError(400, 'Um afiliado não pode ser associado a si próprio.');
      const found = db.prepare(`SELECT id FROM users WHERE role = 'user' AND id IN (${userIds.map(() => '?').join(',')})`).all(...userIds);
      if (found.length !== userIds.length) throw new HttpError(400, 'Um ou mais jogadores não existem.');
      const already = db.prepare(`SELECT referred_user_id FROM referral_attributions WHERE referred_user_id IN (${userIds.map(() => '?').join(',')})`).all(...userIds).map((x) => x.referred_user_id);
      if (already.length) throw new HttpError(409, `Já têm afiliado associado: ${already.join(', ')}. Nenhuma alteração foi feita.`);
      const profile = ensureProfile(db, affiliateUserId);
      if (['blocked', 'suspended'].includes(profile.admin_status)) throw new HttpError(409, 'O perfil de afiliado está suspenso ou bloqueado.');
      const effectiveFrom = new Date(`${effectiveDate}T00:00:00.000Z`).toISOString();
      const at = nowIso();
      tx(db, () => {
        const insert = db.prepare(`INSERT INTO referral_attributions
          (affiliate_user_id, referred_user_id, referral_code, source, status, attributed_at, effective_from)
          VALUES (?, ?, ?, 'admin', 'pending', ?, ?)`);
        for (const userId of userIds) {
          insert.run(affiliateUserId, userId, profile.referral_code, at, effectiveFrom);
          affiliateAudit(db, { actor: req.user.id, action: 'attribution.manual', entityType: 'user', entityId: userId,
            result: 'assigned', meta: { affiliateUserId, referralCode: profile.referral_code, effectiveFrom } });
        }
        affiliateAudit(db, { actor: req.user.id, action: 'attribution.manual.batch', entityType: 'affiliate', entityId: affiliateUserId,
          result: 'assigned', meta: { userIds, effectiveFrom, count: userIds.length } });
      });
      res.json({ ok: true, count: userIds.length, affiliate: { userId: affiliateUserId, code: profile.referral_code }, effectiveFrom });
    } catch (err) { next(err instanceof HttpError ? err : new HttpError(400, err.message)); }
  });

  admin.put('/affiliates/config', (req, res) => {
    res.json({ config: saveAffiliateConfig(db, req.body?.config || {}, { actor: req.user.id, reason: reasonOf(req) }) });
  });
  admin.get('/affiliates/revshare/preview', (req, res, next) => {
    try {
      const period = str(req.query.period, 7);
      res.json(previewRevshare(db, { period, mode: 'test' }));
    } catch (err) { next(new HttpError(400, err.message)); }
  });
  admin.post('/affiliates/revshare/simulate', (req, res, next) => {
    try {
      const period = str(req.body?.period, 7);
      res.json(simulateRevshare(db, { period, actor: req.user.id }));
    } catch (err) { next(new HttpError(400, err.message)); }
  });
  admin.post('/affiliates/revshare/close', (req, res, next) => {
    try { res.json({ items: closeRevsharePeriod(db, { period: str(req.body?.period, 7), actor: req.user.id }) }); }
    catch (err) { next(new HttpError(400, err.message)); }
  });
  admin.post('/affiliates/revshare/:id/approve', (req, res, next) => {
    try { res.json({ period: approveRevsharePeriod(db, Number(req.params.id), { actor: req.user.id, reason: reasonOf(req) }) }); }
    catch (err) { next(new HttpError(400, err.message)); }
  });
  admin.post('/affiliates/revshare/:id/pay', (req, res, next) => {
    try { res.json({ period: payRevsharePeriod(db, Number(req.params.id), { actor: req.user.id }) }); }
    catch (err) { next(new HttpError(400, err.message)); }
  });
  admin.get('/affiliates/revshare/history', (_req, res) => res.json({ items: revshareHistory(db) }));
  admin.post('/affiliates/revshare/cost', (req, res, next) => {
    try {
      const costCents = Math.round(Number(req.body?.cost) * 100);
      saveRevshareCost(db, { affiliateUserId: Number(req.body?.affiliateUserId), period: str(req.body?.period, 7),
        costCents, reason: str(req.body?.reason, 300), actor: req.user.id });
      res.json({ ok: true });
    } catch (err) { next(new HttpError(400, err.message)); }
  });
  admin.post('/affiliates/:userId/status', (req, res) => {
    const r = setAffiliateStatus(db, Number(req.params.userId), { actor: req.user.id, status: str(req.body?.status, 20), reason: reasonOf(req) });
    res.json({ profile: r.profile, eligibility: r.eligibility });
  });
  admin.post('/affiliates/:userId/model', (req, res) => {
    const r = setAffiliateModel(db, Number(req.params.userId), { actor: req.user.id, model: str(req.body?.model, 20), reason: reasonOf(req) });
    res.json({ profile: r.profile });
  });
  // Opt-in enrolment: the operator makes a chosen player an affiliate (on 10% first-deposit or 20% RevShare),
  // or removes one. Nobody is an affiliate until enrolled here.
  admin.post('/affiliates/:userId/enroll', (req, res) => {
    // The programme works with the Revenue Share only (20% of the NGR): every new affiliate is one.
    const r = enrollAffiliate(db, Number(req.params.userId), { actor: req.user.id, model: 'revshare', reason: reasonOf(req) });
    // The new affiliate's link, ready to copy and send.
    const code = db.prepare('SELECT referral_code FROM affiliate_profiles WHERE user_id = ?').get(Number(req.params.userId))?.referral_code;
    res.json({ profile: r.profile, code: code || null, link: code ? `${siteUrl(req)}/${code}` : null });
  });
  // An affiliate's withdrawals: held until released here (and held again if taken back).
  admin.post('/affiliates/:userId/withdrawals', (req, res) => {
    const id = Number(req.params.userId);
    const p = db.prepare('SELECT id, enrolled_at FROM affiliate_profiles WHERE user_id = ?').get(id);
    if (!p?.enrolled_at) throw new HttpError(404, 'Este jogador não é afiliado.');
    const allowed = req.body?.allowed === true;
    const reason = str(req.body?.reason, 300).trim();
    if (reason.length < 3) throw new HttpError(400, 'Indique o motivo.');
    db.prepare('UPDATE affiliate_profiles SET withdraw_ok = ?, updated_at = ? WHERE id = ?').run(allowed ? 1 : 0, nowIso(), p.id);
    affiliateAudit(db, { actor: req.user.id, action: allowed ? 'withdrawals.release' : 'withdrawals.hold', entityType: 'profile', entityId: id, result: 'ok', meta: { reason } });
    res.json({ withdrawOk: allowed });
  });
  admin.post('/affiliates/:userId/unenroll', (req, res) => {
    res.json(unenrollAffiliate(db, Number(req.params.userId), { actor: req.user.id, reason: reasonOf(req) }));
  });
  admin.get('/affiliates/commissions', (req, res) => {
    const status = COMMISSION_STATES.includes(req.query.status) ? req.query.status : '';
    res.json({ items: adminCommissions(db, { status }) });
  });
  admin.post('/affiliates/commissions/:id/review', (req, res) => {
    res.json({ commission: reviewCommission(db, req.params.id, { actor: req.user.id, decision: str(req.body?.decision, 10), reason: reasonOf(req) }) });
  });
  admin.post('/affiliates/commissions/:id/payout', (req, res) => {
    res.json({ commission: payCommission(db, req.params.id, { actor: req.user.id }) });
  });
  admin.post('/affiliates/commissions/:id/reverse', (req, res) => {
    res.json({ commission: reverseCommission(db, req.params.id, { actor: req.user.id, reason: reasonOf(req) }) });
  });
  admin.get('/affiliates/audit', (req, res) => res.json({ items: adminAudit(db, { limit: req.query.limit }) }));
  // Reconciliation, and recovery of commissions a failed hook left behind.
  admin.post('/affiliates/recover', (req, res) => {
    const r = recover(db);
    affiliateAudit(db, { actor: req.user.id, action: 'recover.run', entityType: 'system', result: 'ok', meta: r });
    res.json({ ...r, reconciliation: reconcile(db) });
  });

  // Trial video source: what the RapidAPI streaming API lists now and which of our live games it covers.
  // Any route of the configured streaming API, as it answers (to learn a new API's shape).
  admin.get('/rapidstream/raw', async (req, res, next) => {
    try {
      if (!rapidStream) return res.json({ enabled: false, hint: 'Defina RAPIDAPI_KEY e RAPIDAPI_STREAM_LIST_PATH nas Variables do Railway e faça redeploy.' });
      res.json(await rapidStream.raw(String(req.query.path || '/')));
    } catch (err) { if (/caminho/.test(err.message)) return next(new HttpError(400, err.message)); res.json({ error: err.message }); }
  });

  admin.get('/rapidstream', async (req, res, next) => {
    try {
      if (!rapidStream?.enabled) return res.json({ enabled: false, hint: 'Defina RAPIDAPI_KEY e RAPIDAPI_STREAM_LIST_PATH nas Variables do Railway e faça redeploy.' });
      const c = await rapidStream.liveMatches({ fresh: req.query.fresh === '1' });
      // Live on the site: not the ones that already left WinHouse's live list (waiting to be settled).
      const ours = db.prepare("SELECT id, home, away FROM events WHERE status = 'live' AND sport = 'futebol' AND wh_missing_since IS NULL").all();
      const covered = [];
      for (const e of ours) {
        const f = rapidStream.findMatch(c.matches, e.home, e.away);
        if (!f) continue;
        const item = { id: e.id, game: `${e.home} × ${e.away}`, api: `${f.match.home_team_name} × ${f.match.away_team_name}`, apiId: f.match.id, score: Math.round(f.score * 100) / 100 };
        // "Ler agora": the game's own route is asked too (as when a player opens it), a few games at most.
        if (req.query.fresh === '1' && covered.length < 5) {
          const r = await rapidStream.streamsFor(e.home, e.away);
          Object.assign(item, { playable: r.servers.length, linkAnswer: r.answer });
          // The first stream fetched from our server, as the proxy would (status and first bytes).
          if (r.servers[0] && covered.filter((x) => x.probe).length < 2) item.probe = await rapidStream.probe(r.servers[0]);
        } else Object.assign(item, { playable: playableServers(f.match.servers).length });
        covered.push(item);
      }
      res.json({
        status: { ...rapidStream.status(), relay: streamRelay?.status() ?? null }, proxyFailures: videoProxy.failures().slice(-10).reverse(), ourLive: ours.length, covered,
        // Our live games by name, to compare with the API's list when nothing is covered.
        ourGames: ours.slice(0, 40).map((e) => `${e.home} × ${e.away}`),
        sample: c.matches.slice(0, 15).map((m) => ({ game: `${m.home_team_name} × ${m.away_team_name}`, league: m.league_name, status: m.match_status,
          servers: (m.servers || []).map((v) => ({ name: v.name, type: v.type, https: /^https:/.test(String(v.url || '')), hls: /\.m3u8/i.test(String(v.url || '')), referer: !!v.header?.referer })) })),
      });
    } catch (err) { next(err); }
  });

  // Streamed.pk: read-only Admin test; matches existing live events by sport and team names.
  admin.get('/streamedlive', async (req, res, next) => {
    try {
      if (!streamedLive) return res.json({ enabled: false, error: 'Integração Streamed.pk indisponível neste arranque.' });
      const events = db.prepare("SELECT id, home, away, sport FROM events WHERE status = 'live' AND wh_missing_since IS NULL ORDER BY id LIMIT 200").all();
      const result = await streamedLive.diagnose(events, {
        fresh: req.query.fresh === '1',
        resolveStreams: req.query.streams === '1',
      });
      res.json({ enabled: true, ...result });
    } catch (err) {
      console.error('[Streamed.pk admin diagnostic]', err?.stack || err);
      res.status(502).json({
        error: err?.message || 'Falha desconhecida ao consultar Streamed.pk.',
        code: err?.cause?.code || err?.code || null,
        name: err?.name || 'Error',
      });
    }
  });

  app.use('/api/admin', admin);

  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Recurso não encontrado.')));

  // ---------- static frontend ----------
  // Pages, scripts and styles are revalidated on every load (ETag), so a new version is picked up
  // right after a deploy; images and icons can be cached for a day.
  app.get(['/', '/index.html'], (_req, res) => {
    res.set('Cache-Control', 'no-cache').type('html').send(INDEX_HTML);
  });
  app.get(['/operacao', '/operacao/', '/ops', '/ops/', '/ops/index.html'], (_req, res) => {
    res.set({ 'Cache-Control': 'no-cache', 'X-Robots-Tag': 'noindex, nofollow' }).type('html').send(OPS_HTML);
  });
  app.get(['/admin', '/admin/', '/admin/index.html', '/administrador'], (_req, res) => {
    res.set({ 'Cache-Control': 'no-cache', 'X-Robots-Tag': 'noindex, nofollow' }).type('html').send(ADMIN_HTML);
  });
  // Referral links: bet62.plus/GAB052 → the site, with the code kept for the registration.
  app.get('/:code', (req, res, next) => {
    const code = normalizeCode(req.params.code);
    if (!CODE_RE.test(code)) return next();
    const affCfg = affiliateConfig(db);
    if ((affCfg.enabled || ['test', 'live'].includes(affCfg.revshareMode)) && profileByCode(db, code)) {
      countClick(req, code);
      res.cookie(REF_COOKIE, code, { httpOnly: true, sameSite: 'lax', secure: config.isProduction, maxAge: REF_DAYS * 86_400_000, path: '/' });
    }
    res.redirect(302, `/?ref=${encodeURIComponent(code)}`);
  });
  // Scripts, styles and SVG: from memory, compressed once, kept a year when versioned (?v=).
  app.use(staticText(PUBLIC_DIR, { transform: (rel, raw) => (rel.endsWith('.js') && !rel.includes('/') ? assets.file(rel)?.body : raw) }));
  app.use(express.static(PUBLIC_DIR, {
    index: 'index.html',
    setHeaders(res, file) {
      res.setHeader('Cache-Control', /\.(html|js|css|json)$/.test(file) ? 'no-cache' : 'public, max-age=86400');
    },
  }));

  // ---------- errors ----------
  app.use((err, req, res, _next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, ...(err.extra || {}) });
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON inválido.' });
    if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'Pedido demasiado grande.' });
    console.error(err);
    res.status(500).json({ error: 'Erro interno. Tente novamente.' });
  });

  // Admin push alerts: new registrations, deposits, withdrawals and WinHouse outages, every 30s.
  if (adminAlerts && push) {
    adminAlertTick(db, { push, winhouse }).catch(() => {}); // seed the markers right away
    const alertTimer = setInterval(() => adminAlertTick(db, { push, winhouse }).catch((err) => console.warn(`[admin-alert] ${err.message}`)), 30_000);
    alertTimer.unref?.();
  }

  return app;
}
