import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOdd, parseOdds, marketKey, parseLiveEvent, createWinHouseClient, bestLiveGame, sameGame } from '../server/winhouse.js';

test('odds strings parse into id, price, selection and market; known markets map to ours', () => {
  assert.deepEqual(parseOdd('1223894688|1.28|1|1001|1x2 [1x2]'), { oddId: 1223894688, price: 1.28, selection: '1', marketId: 1001, marketName: '1x2', marketCode: '1x2' });
  assert.deepEqual(parseOdd('2046601063|1.02|1x|1005|Dupla Hipótese [DC]'), { oddId: 2046601063, price: 1.02, selection: '1x', marketId: 1005, marketName: 'Dupla Hipótese', marketCode: 'DC' });
  assert.equal(parseOdd('x|1.2|1|1001|1x2'), null);
  assert.equal(parseOdd('1|1.00|1|1001|1x2 [1x2]'), null);
  const list = parseOdds('1|1.28|1|1001|1x2 [1x2];2|4.91|x|1001|1x2 [1x2];3|14.5|2|1001|1x2 [1x2];4|1.02|1x|1005|Dupla Hipótese [DC];5|1.9|O|2001|Total [OU]');
  assert.equal(list.length, 5);
  assert.deepEqual(list.map(marketKey), ['1x2|1', '1x2|X', '1x2|2', 'dc|1X', null]);
  assert.equal(parseOdds(['1|1.5|1|1001|1x2 [1x2]']).length, 1);
});

test('a live event: teams, score and minute', () => {
  const e = parseLiveEvent({ id: 950967002, league: 'Spain. Segunda Division', sport_id: 1, name: 'Cordoba - Tenerife', result: '2-1', current_minute: '56:21', odd: '1|1.28|1|1001|1x2 [1x2]' });
  assert.deepEqual({ ...e, odds: e.odds.length }, { gameId: 950967002, sportId: 1, league: 'Spain. Segunda Division', home: 'Cordoba', away: 'Tenerife', homeScore: 2, awayScore: 1, minute: 56, clock: '56:21', odds: 1 });
});

test('health check calls the six routes from the server and reports what came back', async () => {
  const seen = [];
  const fetchImpl = async (url, opts) => {
    seen.push({ url: String(url), referer: opts.headers.Referer });
    const u = new URL(url);
    if (u.pathname === '/ajax/livegames') return new Response(JSON.stringify([{ id: 1, name: 'A - B', result: '0-0', odd: '1|2.1|1|1001|1x2 [1x2];2|3.2|x|1001|1x2 [1x2]' }]), { status: 200, headers: { 'content-type': 'application/json' } });
    if (u.pathname === '/ajax/prematchgamesmainleague') return new Response(JSON.stringify({ data: [{ id: 643637273, name: 'C - D' }] }), { status: 200 });
    if (u.pathname === '/ajax/toptenprematchgames') return new Response('<html>login</html>', { status: 403 });
    if (u.pathname === '/ajax/prematchgames24hour') throw new Error('ECONNRESET');
    return new Response(JSON.stringify({ id: 643637273, odd: ['9|1.5|1|1001|1x2 [1x2]'] }), { status: 200 });
  };
  const wh = createWinHouseClient({ baseUrl: 'https://iframe.example', fetchImpl });
  const r = await wh.health();
  const by = Object.fromEntries(r.routes.map((x) => [x.route, x]));
  assert.deepEqual([by.live.status, by.live.events, by.live.oddsParsed, by.live.oddsMapped], [200, 1, 2, 2]);
  assert.equal(by.prematchMain.events, 1);
  assert.deepEqual([by.prematchTop.status, by.prematchTop.json, by.prematchTop.bodyStart], [403, false, '<html>login</html>']);
  assert.match(by.prematch24h.error, /rede: ECONNRESET/);
  assert.equal(by.prematchEvent.path, '/ajax/prematchgame/643637273?lang=pt');
  assert.equal(by.prematchEvent.oddsParsed, 1);
  assert.equal(by.liveEvent.path, '/ajax/livegame/1?lang=pt'); // the first live game
  assert.equal(seen[0].url, 'https://iframe.example/ajax/livegames?lang=pt');
  assert.equal(seen[0].referer, 'https://iframe.example/');
  assert.equal(createWinHouseClient({ baseUrl: '' }).enabled, false);
  assert.equal(createWinHouseClient({ baseUrl: 'http://insecure' }).enabled, false);
});

// ---------- collector ----------

import { openDb, nowIso, tx } from '../server/db.js';
import { normalizeItem, pricesFor, estimateOffset, createWinHouseFeed, listedButOver, setsToWin, clockText, blockedGame, leagueTerms, finishVerdict, footballLeagues, allowedLeagues, BASKETBALL_TREE, TENNIS_TREE, leagueKey, detailOdds } from '../server/winhouse.js';
import { legOutcome } from '../server/markets.js';
import { placeBets } from '../server/betting.js';
import { postTransaction } from '../server/wallet.js';
import { createSettlementEngine } from '../server/settlement.js';

const pad = (n) => String(n).padStart(2, '0');
/** game_date / game_time as WinHouse writes them, for a start `msAgo` ago, in a zone `tz` minutes from UTC. */
const when = (msAgo, tz = 60) => {
  const d = new Date(Date.now() - msAgo + tz * 60_000);
  return { game_date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, game_time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:00` };
};
const clock = (min) => `${pad(Math.floor(min))}:${pad(Math.round((min % 1) * 60))}`;
const football = (id, min, result, odd, extra = {}) => ({
  id, league: 'Spain. Segunda Division', country: 'Spain', sport_id: 1, ...when((min + (min > 45 ? 15 : 0)) * 60_000),
  name: 'Cordoba - Tenerife', home_team: 'Cordoba', away_team: 'Tenerife', odd, result, current_minute: clock(min),
  home_logo: 'https://cdn.sportapi.net/opp/v1/color/abc.png', away_logo: 'javascript:alert(1)', ...extra,
});
const ODD = '1223894688|1.24|1|1001|1x2 [1x2],1223895777|5.06|x|1001|1x2 [1x2],1223896866|19.90|2|1001|1x2 [1x2],2046601063|1.01|1x|1005|Dupla Hipótese [DC],2046602152|1.18|12|1005|Dupla Hipótese [DC],2046603241|3.98|x2|1005|Dupla Hipótese [DC],1536179746|2.22|over 4.0|1018|Total de Golos - Mais / Menos [TG_O/U],1575315139|1.68|under 4.0|1018|Total de Golos - Mais / Menos [TG_O/U],1|1.60|over 2.5|1018|Total [TG_O/U],2|2.25|under 2.5|1018|Total [TG_O/U]';

test('items: teams, start time from WinHouse local time, logos only from its CDN, settleable markets only', () => {
  const ev = normalizeItem(football(950967002, 65.95, '2-1', ODD), { tzOffsetMinutes: 60 });
  assert.equal(ev.sport, 'futebol');
  assert.deepEqual([ev.home, ev.away, ev.homeScore, ev.awayScore], ['Cordoba', 'Tenerife', 2, 1]);
  assert.ok(Math.abs(new Date(ev.startTime).getTime() - (Date.now() - 81 * 60_000)) < 2 * 60_000);
  assert.equal(ev.homeLogo, 'https://cdn.sportapi.net/opp/v1/color/abc.png');
  assert.equal(ev.awayLogo, null);
  // 1X2 + DC complete; the 2.5 and the 4.0 totals (a whole line voids on a push).
  assert.deepEqual(ev.prices, { '1x2|1': 124, '1x2|X': 506, '1x2|2': 1990, 'dc|12': 118, 'dc|X2': 398, 'ou|O2.5': 160, 'ou|U2.5': 225, 'ou|O4': 222, 'ou|U4': 168, 'dc|1X': 101 });
  // A suspended (1.00) selection closes its whole market.
  assert.deepEqual(pricesFor([{ marketId: 1001, selection: '1', price: 1.5 }, { marketId: 1001, selection: 'x', price: 1 }, { marketId: 1001, selection: '2', price: 3 }], 'futebol'), {});
  // Unsupported sports (e.g. 999) are skipped.
  assert.equal(normalizeItem({ id: 1, sport_id: 999, name: 'A - B', game_date: '2026-10-05', game_time: '21:00:00' }), null);
  assert.deepEqual(pricesFor([{ marketId: 1022, selection: '1', price: 4.01 }, { marketId: 1022, selection: '2', price: 1.25 }, { marketId: 1672, selection: 'over 159.5', price: 1.87 }, { marketId: 1672, selection: 'under 159.5', price: 1.87 }], 'basquetebol'),
    { 'ml|1': 401, 'ml|2': 125, 'ou|O159.5': 187, 'ou|U159.5': 187 });
});

test('clock zone estimated from early live matches', () => {
  const items = [5, 10, 20, 25].map((m, i) => ({ id: i, ...when(m * 60_000, 120), current_minute: clock(m) }));
  assert.equal(estimateOffset(items), 120);
  assert.equal(estimateOffset(items.slice(0, 2)), null);
  // Football kick-offs a few minutes late, and basketball (its clock stops) left out: still UTC+2, not +1.5.
  const late = [5, 10, 20].map((m, i) => ({ id: 10 + i, sport_id: 1, ...when((m + 6) * 60_000, 120), current_minute: clock(m) }));
  const basket = [8, 9, 10, 10].map((m, i) => ({ id: 20 + i, sport_id: 2, ...when((m + 25) * 60_000, 120), current_minute: clock(m) }));
  assert.equal(estimateOffset([...late, ...basket]), 120);
});

function setupFeed(lists) {
  const db = openDb(':memory:');
  const client = {
    enabled: true,
    live: async () => (lists.liveFail ? { ok: false, status: 502 } : { ok: true, status: 200, body: lists.live }),
    prematchMain: async () => ({ ok: true, status: 200, body: lists.pre || [] }),
    prematchTop: async () => ({ ok: true, status: 200, body: [] }),
    prematch24h: async () => ({ ok: false, status: 500 }),
    prematchEvent: async (id) => (lists.pages?.[id] ? { ok: true, status: 200, body: lists.pages[id] } : { ok: false, status: 404 }),
    liveEvent: async (id) => (lists.livePages?.[id] ? { ok: true, status: 200, body: lists.livePages[id] } : { ok: false, status: 404 }),
    tracker: async (id) => (lists.trackers?.[id] ? { ok: true, status: 200, body: lists.trackers[id] } : { ok: false, status: 404 }),
  };
  const feed = createWinHouseFeed(db, { client, tzOffsetMinutes: 60, finishConfirmSeconds: 0 });
  const { lastInsertRowid } = db.prepare("INSERT INTO users (email, name, birthdate, password_hash, created_at) VALUES ('p@x.pt', 'P', '1990-01-01', 'x', ?)").run(nowIso());
  tx(db, () => postTransaction(db, Number(lastInsertRowid), 10_000, 'deposit', 't'));
  const user = () => db.prepare('SELECT * FROM users').get();
  const row = (ext) => db.prepare("SELECT * FROM events WHERE source = 'winhouse' AND external_id = ?").get(String(ext));
  const bet = (ext, market, code) => {
    const s = db.prepare('SELECT * FROM selections WHERE event_id = ? AND market = ? AND code = ?').get(row(ext).id, market, code);
    return tx(db, () => placeBets(db, user(), { mode: 'single', stakeCents: 500, picks: [{ selectionId: s.id, odds: s.odds_x100 / 100 }] }))[0];
  };
  const betStatus = (id) => db.prepare('SELECT status FROM bets WHERE id = ?').get(id).status;
  return { db, feed, row, bet, betStatus };
}

test('live: in-play prices from the list; a match that leaves it at full time is settled, earlier goes to the operator', async () => {
  const lists = { live: [football(1, 80, '2-1', ODD), football(2, 61, '0-1', ODD, { name: 'Romania - Sweden', home_team: 'Romania', away_team: 'Sweden' })] };
  const t = setupFeed(lists);
  const r = await t.feed.syncLive();
  assert.deepEqual([r.live, r.withOdds], [2, 2]);
  assert.equal(t.row(1).status, 'live');
  assert.equal(t.row(1).clock, "80'");
  assert.ok(t.row(1).live_odds_at);
  const onHome = t.bet(1, '1x2', '1');
  const onAway = t.bet(2, '1x2', '2');
  // Last minutes of match 1, then both leave the list.
  lists.live = [football(1, 90.5, '2-1', ODD)];
  await t.feed.syncLive();
  lists.live = [];
  await t.feed.syncLive(); // first miss: markets closed, waiting
  assert.equal(t.row(1).status, 'live');
  await t.feed.syncLive(); // confirmed
  assert.equal(t.row(1).status, 'finished');
  assert.equal(t.betStatus(onHome), 'won');
  // Match 2 left at 61': not settled, flagged for the operator.
  assert.equal(t.row(2).status, 'live');
  assert.match(t.row(2).review_reason, /minuto 61/);
  assert.equal(t.betStatus(onAway), 'open');
  const queue = createSettlementEngine(t.db).queue();
  assert.ok(queue.some((q) => q.id === t.row(2).id && /WinHouse/.test(q.reason)));
});

test('a match in review with no bets is closed an hour after it left the live list; one with bets waits for the operator', async () => {
  const lists = { live: [football(5, 30, '0-0', ODD), football(6, 30, '1-0', ODD)] };
  const t = setupFeed(lists);
  await t.feed.syncLive();
  const onSix = t.bet(6, '1x2', '1');
  lists.live = [];
  await t.feed.syncLive();
  await t.feed.syncLive();
  assert.ok(t.row(5).review_reason && t.row(6).review_reason);
  assert.equal(t.row(5).status, 'live');
  // Less than an hour gone: still waiting.
  t.db.prepare("UPDATE events SET wh_missing_since = ? WHERE source = 'winhouse'").run(new Date(Date.now() - 50 * 60_000).toISOString());
  assert.equal((await t.feed.syncLive()).closed, 0);
  // Over an hour (games of the day before): the one without bets is closed on its last score.
  t.db.prepare("UPDATE events SET wh_missing_since = ? WHERE source = 'winhouse'").run(new Date(Date.now() - 26 * 3_600_000).toISOString());
  assert.equal((await t.feed.syncLive()).closed, 1);
  assert.equal(t.row(5).status, 'finished');
  assert.equal(t.row(5).clock, 'Final');
  assert.equal(t.row(5).review_reason, null);
  assert.equal(t.row(5).updated_at, t.row(5).wh_missing_since); // dated when it really ended
  assert.equal(t.row(6).status, 'live');
  assert.ok(t.row(6).review_reason);
  assert.equal(t.betStatus(onSix), 'open');
});

test('a match flagged for review is settled when the tracker says it is over (score not lower than the last seen)', async () => {
  const lists = { live: [football(3, 70, '1-0', ODD), football(4, 70, '0-0', ODD)] };
  const t = setupFeed(lists);
  await t.feed.syncLive();
  const onHome = t.bet(3, '1x2', '1');
  const onDraw = t.bet(4, '1x2', 'X');
  lists.live = [];
  await t.feed.syncLive();
  await t.feed.syncLive();
  assert.ok(t.row(3).review_reason && t.row(4).review_reason);
  // 3: the tracker still shows the 2nd half; 4: it says full time, 0-0.
  lists.trackers = { 3: { status: 'inprogress', period: '2', home_score: 1, away_score: 0 }, 4: { status: 'Ended', home_score: 0, away_score: 0 } };
  const now = Date.now();
  assert.deepEqual(await t.feed.confirmReviews({ now }), { asked: 2, confirmed: 1 });
  assert.equal(t.row(4).status, 'finished');
  assert.equal(t.betStatus(onDraw), 'won');
  assert.equal(t.row(3).status, 'live');
  // Asked again only after 5 minutes; a lower score than the last one seen is not trusted.
  lists.trackers[3] = { status: 'Ended', home_score: 0, away_score: 0 };
  assert.deepEqual(await t.feed.confirmReviews({ now: now + 60_000 }), { asked: 0, confirmed: 0 });
  assert.deepEqual(await t.feed.confirmReviews({ now: now + 6 * 60_000 }), { asked: 1, confirmed: 0 });
  lists.trackers[3] = { status: 'Ended', home_score: 1, away_score: 0 };
  assert.deepEqual(await t.feed.confirmReviews({ now: now + 12 * 60_000 }), { asked: 1, confirmed: 1 });
  assert.equal(t.betStatus(onHome), 'won');
});

test('a match that leaves the live list is settled within seconds when the tracker says it is over', async () => {
  const lists = { live: [football(8, 91, '2-1', ODD), football(9, 92, '0-0', ODD)] };
  const t = setupFeed(lists);
  await t.feed.syncLive();
  const onHome = t.bet(8, '1x2', '1');
  lists.live = [];
  await t.feed.syncLive(); // gone from the list: hidden at once, settled only after the confirmation time…
  assert.equal(t.row(8).status, 'live');
  // …unless the tracker already says it ended (8); 9 is still "in progress" for it.
  lists.trackers = { 8: { status: 'Ended', home_score: 2, away_score: 1 }, 9: { status: 'inprogress', home_score: 0, away_score: 0 } };
  const now = Date.now();
  assert.deepEqual(await t.feed.fastFinish({ now }), { asked: 2, finished: 1 });
  assert.equal(t.row(8).status, 'finished');
  assert.equal(t.row(8).clock, 'Final');
  assert.equal(t.betStatus(onHome), 'won');
  assert.equal(t.row(9).status, 'live');
  assert.deepEqual(await t.feed.fastFinish({ now: now + 5_000 }), { asked: 0, finished: 0 }); // each match every 20 s
  lists.trackers[9] = { status: 'Ended', home_score: 0, away_score: 0 };
  assert.deepEqual(await t.feed.fastFinish({ now: now + 21_000 }), { asked: 1, finished: 1 });
});

test('a match still in the list but over for the tracker (after the 85th minute) is settled; earlier it is not', async () => {
  const lists = { live: [football(10, 93, '1-0', ODD), football(11, 40, '0-0', ODD)] };
  const t = setupFeed(lists);
  await t.feed.syncLive();
  lists.trackers = { 10: { status: 'Ended', home_score: 1, away_score: 0 }, 11: { status: 'Ended', home_score: 0, away_score: 0 } };
  await t.feed.readCards();
  assert.equal(t.row(10).status, 'finished');
  assert.equal(t.row(11).status, 'live');
  await t.feed.syncLive(); // the list still carries 10: it stays finished
  assert.equal(t.row(10).status, 'finished');
});

test('ice hockey: overtime means a regulation draw — 1X2 settles on it', async () => {
  const hockey = (min, result, odd) => ({ id: 77, sport_id: 4, league: 'RHL', ...when((min + 30) * 60_000), name: 'Akuly - Medvedi', home_team: 'Akuly', away_team: 'Medvedi', result, current_minute: clock(min), odd });
  const HOD = '1|3.05|1|1045|1x2 [1X2],2|6.35|x|1045|1x2 [1X2],3|1.63|2|1045|1x2 [1X2]';
  const lists = { live: [hockey(50, '2-2', HOD)] };
  const t = setupFeed(lists);
  await t.feed.syncLive();
  const onDraw = t.bet(77, '1x2', 'X');
  lists.live = [hockey(62, '2-2', HOD)];
  await t.feed.syncLive();
  lists.live = [hockey(63, '3-2', HOD)];
  await t.feed.syncLive();
  lists.live = [];
  await t.feed.syncLive();
  await t.feed.syncLive();
  const ev = t.row(77);
  assert.deepEqual([ev.status, ev.home_score, ev.away_score, ev.reg_home_score, ev.reg_away_score], ['finished', 3, 2, 2, 2]);
  assert.equal(t.betStatus(onDraw), 'won');
});

test('pre-match: upcoming matches with prices; started ones and failing lists do not break it', async () => {
  const future = (id, hours) => ({ ...football(id, 0, '', ODD), id, ...when(-hours * 3_600_000), current_minute: '' });
  const lists = { live: [], pre: [future(10, 3), future(11, 26), { ...future(12, 3), ...when(10 * 60_000) }] };
  const t = setupFeed(lists);
  const r = await t.feed.syncPrematch();
  assert.deepEqual([r.games, r.created, r.priced, r.listsFailed], [3, 2, 2, 1]);
  assert.equal(t.row(10).status, 'scheduled');
  assert.equal(t.row(12), undefined);
  const s = t.db.prepare("SELECT COUNT(*) AS n FROM selections WHERE event_id = ? AND active = 1").get(t.row(10).id).n;
  assert.equal(s, 10);
  // When it starts, the live list takes it over.
  lists.live = [football(10, 3, '0-0', ODD)];
  await t.feed.syncLive();
  assert.equal(t.row(10).status, 'live');
  assert.equal(t.feed.status().events.live, 1);
});

test('women and youth games are blocked; more sports and correct score', () => {
  const base = { id: 9, sport_id: 1, ...when(-3_600_000), name: 'A - B', home_team: 'A', away_team: 'B', odd: ODD };
  const block = { women: true, youth: true };
  assert.equal(blockedGame({ ...base, league: 'Campeonato Boliviano Sub-19' }, block), true);
  assert.equal(blockedGame({ ...base, league: 'Iceland Championship U19' }, block), true);
  assert.equal(blockedGame({ ...base, league: 'Masters. Rússia. Feminino' }, block), true);
  assert.equal(blockedGame({ ...base, home_team: 'Sovy-Pro (Women)' }, block), true);
  assert.equal(blockedGame({ ...base, league: 'World Tennis. Lexington. Women. Qualification' }, block), true);
  assert.equal(blockedGame({ ...base, league: 'UEFA Nations League' }, block), false);
  assert.equal(blockedGame({ ...base, league: 'Iceland Championship U19' }, { women: true, youth: false }), false);
  assert.equal(normalizeItem({ ...base, league: 'Brazil. Copa Goiânia Sub-20' }, { block }), null);
  assert.ok(normalizeItem({ ...base, league: 'Brazil. Serie A' }, { block }));
  // Virtual football, small table tennis circuits and UTR tennis.
  for (const league of ['FIFA. 4x4. Superleague', 'Esoccer Battle - 8 mins play', 'Subsoccer. Liga', 'Cyber Live Arena', 'ATT. Moscow', 'ATT. Togliatti', 'UTR Pro Tennis Series. San Diego', 'Setka Cup'])
    assert.equal(blockedGame({ ...base, league }, block), true, league);
  assert.equal(blockedGame({ ...base, league: 'FIFA World Cup' }, block), false);
  assert.equal(blockedGame({ ...base, league: 'Brazil. Serie B', home_team: 'Volta Redonda' }, block), false);
  assert.equal(blockedGame({ ...base, league: 'Ecuador. Liga Pro' }, block), false);
  assert.equal(blockedGame({ ...base, sport_id: 20, league: 'Czech. Liga Pro' }, block), true);
  assert.equal(blockedGame({ ...base, league: 'ATT. Moscow' }, { minor: false }), false);
  assert.equal(blockedGame({ ...base, league: 'Some Cup' }, { minor: false, extra: leagueTerms('Liga X, Some Cup') }), true);

  // Table tennis: winner and correct score in sets; volleyball: winner only (no draw).
  const tt = pricesFor([
    { marketId: 1044, selection: '1', price: 3.5 }, { marketId: 1044, selection: '2', price: 1.29 },
    { marketId: 1992, selection: '3:1', price: 7.9 }, { marketId: 1992, selection: '3:2', price: 5.5 }, { marketId: 1992, selection: '1:3', price: 1 },
  ], 'tenismesa');
  assert.deepEqual(tt, { 'ml|1': 350, 'ml|2': 129, 'cs|3:1': 790, 'cs|3:2': 550 });
  assert.deepEqual(pricesFor([{ marketId: 1001, selection: '1', price: 1.41 }, { marketId: 1001, selection: 'x', price: 10 }, { marketId: 1001, selection: '2', price: 2.71 }], 'voleibol'), { 'ml|1': 141, 'ml|2': 271 });
  assert.equal(legOutcome('cs', '3:1', 3, 1), 'won');
  assert.equal(legOutcome('cs', '3:1', 3, 2), 'lost');

  assert.deepEqual(finishVerdict({ sport: 'tenismesa', home_score: 3, away_score: 1 }), { home: 3, away: 1 });
  assert.match(finishVerdict({ sport: 'tenismesa', home_score: 2, away_score: 1 }).review, /incompleto/);
  assert.deepEqual(finishVerdict({ sport: 'voleibol', competition: 'Belarus. Liga Pro 4x4', home: 'A', away: 'B', home_score: 2, away_score: 0 }), { home: 2, away: 0 });
  assert.match(finishVerdict({ sport: 'voleibol', competition: 'VCA League', home: 'A', away: 'B', home_score: 2, away_score: 1 }).review, /incompleto/);
  assert.deepEqual(finishVerdict({ sport: 'futsal', wh_minute: 39.5, home_score: 7, away_score: 5 }), { home: 7, away: 5 });
});

test('games imported before the block are removed unless someone has bet on them', async () => {
  const youth = { ...football(31, 10, '0-0', ODD), league: 'Iceland Championship U19' };
  const lists = { live: [youth], pre: [] };
  const db = openDb(':memory:');
  const client = { enabled: true, live: async () => ({ ok: true, status: 200, body: lists.live }), prematchMain: async () => ({ ok: true, status: 200, body: [] }), prematchTop: async () => ({ ok: true, status: 200, body: [] }), prematch24h: async () => ({ ok: true, status: 200, body: [] }) };
  // Imported while the block was off…
  await createWinHouseFeed(db, { client, tzOffsetMinutes: 60, blockYouth: false }).syncLive();
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM events WHERE source = 'winhouse'").get().n, 1);
  // …and removed once it is on.
  const r = await createWinHouseFeed(db, { client, tzOffsetMinutes: 60 }).syncPrematch();
  assert.equal(r.removed, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM events WHERE source = 'winhouse'").get().n, 0);
});

test('whole-line totals (push voids) and more ice hockey markets; quarter lines skipped', () => {
  assert.deepEqual(pricesFor(parseOdds('1|2.11|over 3.0|1018|T [TG_O/U],2|1.70|under 3.0|1018|T [TG_O/U],3|1.9|over 156.25|1018|T [TG_O/U],4|1.84|under 156.25|1018|T [TG_O/U]'), 'futebol'),
    { 'ou|O3': 211, 'ou|U3': 170 });
  assert.equal(legOutcome('ou', 'O3', 2, 1), 'void');
  assert.equal(legOutcome('ou', 'U3', 1, 1), 'won');
  assert.equal(legOutcome('ou', 'O3', 3, 1), 'won');
  const hockey = 'a|1.87|odd|1160|Golos par/impar [TGT/C],b|1.87|even|1160|Golos par/impar [TGT/C],'
    + 'c|1.57|1x|1168|DC [DSh],d|1.12|12|1168|DC [DSh],e|1.46|x2|1168|DC [DSh],'
    + 'f|1.98|over 11.5|1870|Totais [Totals],g|1.69|under 11.5|1870|Totais [Totals]';
  assert.deepEqual(pricesFor(parseOdds(hockey.replace(/\b[a-g]\|/g, (m) => `${m.charCodeAt(0)}|`)), 'hoquei'), {
    'oe|ODD': 187, 'oe|EVEN': 187, 'dc|1X': 157, 'dc|12': 112, 'dc|X2': 146, 'ou|O11.5': 198, 'ou|U11.5': 169,
  });
  assert.equal(legOutcome('oe', 'ODD', 3, 2), 'won');
  assert.equal(legOutcome('oe', 'EVEN', 3, 2), 'lost');
});

test('market catalog: every market a game page offers (groups of odd objects)', async () => {
  const { marketCatalog } = await import('../server/winhouse.js');
  const o = (id, odd, mid, market, opt, special = null) => ({ id, game_id: 5, odd, market_id: mid, market, market_option: `${opt} `, special_value: special, mainCategory: 'Main' });
  const body = [
    [o(1, '1.89', '1001', '1x2 [1x2]', '1'), o(2, '3.16', '1001', '1x2 [1x2]', 'x'), o(3, '3.91', '1001', '1x2 [1x2]', '2')],
    [o(4, '1.90', '1234', 'Handicap [AH]', '1', '-1.5'), o(5, '1.00', '1234', 'Handicap [AH]', '2', '+1.5')],
  ];
  assert.equal(detailOdds(body).length, 4); // the 1.00 (suspended) one is left out
  const c = marketCatalog(body);
  assert.equal(c.totalOdds, 4);
  assert.deepEqual(c.markets.map((m) => [m.marketId, m.count, m.mapped, m.code]), [[1001, 3, true, '1x2'], [1234, 1, false, 'AH']]);
  assert.deepEqual(c.markets[1].selections, ['1 [-1.5] @ 1.9']);
  const calls = [];
  const fetchImpl = async (u) => { calls.push(u); const text = u.includes('/prematchgame/') ? JSON.stringify(body) : JSON.stringify([{ id: 77 }]); return { status: 200, ok: true, text: async () => text, headers: { get: () => 'application/json' } }; };
  const client = createWinHouseClient({ baseUrl: 'https://wh.test', fetchImpl });
  const r = await client.markets();
  assert.equal(r.gameId, '77');
  assert.equal(r.markets.length, 2);
  assert.equal(r.sample, undefined);
  assert.ok(calls[1].includes('/ajax/prematchgame/77'));
});

test('game pages: every settleable market of a game (lines, handicaps, BTTS, odd/even, scores, team totals)', async () => {
  const o = (odd, mid, opt, special = null) => ({ id: 1, odd, market_id: String(mid), market: 'm', market_option: `${opt} `, special_value: special });
  const page = [
    [o('1.89', 1001, '1'), o('3.16', 1001, 'x'), o('3.91', 1001, '2')],
    [o('1.92', 1007, 'yes'), o('1.76', 1007, 'no')],
    [o('1.84', 1019, 'odd'), o('1.80', 1019, 'even')],
    [o('7.9', 1011, '1', '-2.5'), o('1.02', 1011, '2', '-2.5'), o('2.78', 1011, '1', '-1.0'), o('1.34', 1011, '2', '-1.0'), o('3.2', 1011, '1', '-1.25'), o('1.26', 1011, '2', '-1.25')],
    [o('1.06', 1018, 'over', '0.5'), o('7.38', 1018, 'under', '0.5'), o('2.15', 1018, 'over', '2.5'), o('1.60', 1018, 'under', '2.5')],
    [o('7.5', 1708, '0:0'), o('5.5', 1708, '1:0'), o('9', 1708, 'other')],
    [o('1.2', 1725, 'over', '0.5'), o('3.75', 1725, 'under', '0.5'), o('3.38', 1714, 'over', '1.5'), o('1.2', 1714, 'under', '1.5')],
    [o('3.0', 1012, '1/1')], // half time / full time: needs the half-time score, not offered
  ];

  assert.deepEqual(pricesFor(detailOdds(page), 'futebol'), {
    '1x2|1': 189, '1x2|X': 316, '1x2|2': 391, 'btts|Y': 192, 'btts|N': 176, 'oe|ODD': 184, 'oe|EVEN': 180,
    'hcp|1-2.5': 790, 'hcp|2+2.5': 102, 'hcp|1-1': 278, 'hcp|2+1': 134,
    'ou|O0.5': 106, 'ou|U0.5': 738, 'ou|O2.5': 215, 'ou|U2.5': 160, 'cs|0:0': 750, 'cs|1:0': 550,
    'tou|1O0.5': 120, 'tou|1U0.5': 375, 'tou|2O1.5': 338, 'tou|2U1.5': 120,
  });
  assert.equal(legOutcome('tou', '1O0.5', 1, 3), 'won');
  assert.equal(legOutcome('tou', '2U1.5', 1, 3), 'lost');
  assert.equal(legOutcome('hcp', '1-1', 2, 1), 'void');
  assert.equal(legOutcome('hcp', '2+1', 1, 1), 'won');

  // The feed reads the pages of games starting soon and keeps the lists' prices on top.
  const future = (id, hours) => ({ ...football(id, 0, '', ODD), id, ...when(-hours * 3_600_000), current_minute: '' });
  const lists = { live: [], pre: [future(10, 3), future(11, 50), future(12, 30)], pages: { 10: page, 12: page } };
  const t = setupFeed(lists);
  await t.feed.syncPrematch();
  const d = await t.feed.syncDetails();
  // Football is read up to 48 h ahead (the bet builder cards need its markets): 12 (30 h) yes, 11 (50 h) no.
  assert.deepEqual([d.window, d.due, d.read, d.failed], [2, 2, 2, 0]);
  const active = (ext) => Object.fromEntries(t.db.prepare('SELECT market, code, odds_x100 FROM selections WHERE event_id = ? AND active = 1').all(t.row(ext).id).map((r) => [`${r.market}|${r.code}`, r.odds_x100]));
  const a = active(10);
  assert.equal(a['btts|Y'], 192);
  assert.equal(a['x|1012~m~1/1'], 300); // half time / full time: imported, settled by the operator
  assert.equal(a['hcp|1-2.5'], 790);
  assert.equal(a['1x2|1'], pricesFor(parseOdds(ODD), 'futebol')['1x2|1']); // list price wins
  // The next list sync keeps the page markets.
  await t.feed.syncPrematch();
  assert.equal(active(10)['tou|2O1.5'], 338);
  // Not read again before the refresh time.
  assert.equal((await t.feed.syncDetails()).due, 0);

  // A deploy: a new feed (empty memory) on the same database. The page markets stay as a fallback
  // through the list reads, even while the page cannot be read…
  const client2 = {
    enabled: true, live: async () => ({ ok: true, status: 200, body: [] }),
    prematchMain: async () => ({ ok: true, status: 200, body: lists.pre }), prematchTop: async () => ({ ok: true, status: 200, body: [] }), prematch24h: async () => ({ ok: false, status: 500 }),
    prematchEvent: async (id) => (lists.pages?.[id] ? { ok: true, status: 200, body: lists.pages[id] } : { ok: false, status: 404 }),
  };
  const restarted = createWinHouseFeed(t.db, { client: client2, tzOffsetMinutes: 60 });
  assert.equal(restarted.status().restored.prematch, 3);
  const saved = lists.pages;
  lists.pages = {};
  await restarted.syncPrematch();
  assert.equal(active(10)['btts|Y'], 192);
  assert.equal(active(10)['hcp|1-2.5'], 790);
  // …are first in line to be read again, and WinHouse's new prices replace them.
  const both = JSON.parse(JSON.stringify(saved[10]).replace('"1.92"', '"2.10"'));
  lists.pages = { 10: both };
  const again = await restarted.syncDetails();
  assert.equal(again.read, 1);
  assert.equal(active(10)['btts|Y'], 210);
});

test('goal totals in Portuguese ("Mais" / "Menos", "mais de 2,5", "Acima (3.5)") are read; a game page is read when a player opens it', async () => {
  const o = (opt, special, odd = '1.9') => ({ id: 1, odd, market_id: '1018', market: 'Total de Golos [TG_O/U]', market_option: `${opt} `, special_value: special });
  const page = [[o('Mais', '2.5'), o('Menos', '2.5'), o('mais de 1,5', null), o('menos de 1,5', null), o('Acima (3.5)', null), o('Abaixo (3.5)', null)]];
  assert.deepEqual(Object.keys(pricesFor(detailOdds(page), 'futebol')).sort(), ['ou|O1.5', 'ou|O2.5', 'ou|O3.5', 'ou|U1.5', 'ou|U2.5', 'ou|U3.5']);

  // A game 5 days ahead: outside the background reads; opening it reads its page once.
  const far = { ...football(20, 0, '', ODD), id: 20, ...when(-5 * 86_400_000), current_minute: '' };
  const lists = { live: [], pre: [far], pages: { 20: page } };
  const t = setupFeed(lists);
  await t.feed.syncPrematch();
  assert.equal((await t.feed.syncDetails()).due, 0);
  const has = (k) => !!t.db.prepare("SELECT 1 FROM selections WHERE event_id = ? AND market || '|' || code = ? AND active = 1").get(t.row(20).id, k);
  assert.equal(has('ou|O3.5'), false);
  assert.equal(await t.feed.readPageNow(t.row(20).id), true);
  assert.equal(has('ou|O3.5'), true);
  assert.equal(await t.feed.readPageNow(t.row(20).id), false, 'not read again before the refresh time');
});

test('game pages in Albanian (sipër / poshtë, po / jo, tek / çift): goal totals, both teams to score, odd / even and team totals are read', async () => {
  const { extraPrices } = await import('../server/winhouse.js');
  const o = (odd, mid, opt, special = null, market = 'm') => ({ id: 1, odd, market_id: String(mid), market, market_option: `${opt} `, special_value: special });
  const page = [
    [o('1.62', 1018, 'sipër', '2.5'), o('2.25', 1018, 'poshtë', '2.5'), o('1.20', 1018, 'sipër', '1.5'), o('4.10', 1018, 'poshtë', '1.5')],
    [o('1.80', 1007, 'po'), o('1.95', 1007, 'jo')],
    [o('1.90', 1019, 'tek'), o('1.88', 1019, 'çift')],
    [o('1.70', 1725, 'sipër', '1.5'), o('2.05', 1725, 'poshtë', '1.5')],
    [o('1.85', 1300017, 'sipër', '9.5', 'Corners · Total [Corners_·_Total]'), o('1.90', 1300017, 'poshtë', '9.5', 'Corners · Total [Corners_·_Total]')],
  ];
  const odds = detailOdds(page);
  assert.deepEqual(pricesFor(odds, 'futebol'), {
    'ou|O2.5': 162, 'ou|U2.5': 225, 'ou|O1.5': 120, 'ou|U1.5': 410, 'btts|Y': 180, 'btts|N': 195, 'oe|ODD': 190, 'oe|EVEN': 188,
    'tou|1O1.5': 170, 'tou|1U1.5': 205,
  });
  // The other markets show in Portuguese.
  assert.deepEqual(extraPrices(odds, { sport: 'futebol' }), {
    'x|1300017~Corners · Total~Mais de (9.5)': 185, 'x|1300017~Corners · Total~Menos de (9.5)': 190,
  });
  // Lines of our own markets that we do not settle (quarter lines) still show, settled by the operator.
  const quarter = detailOdds([[o('1.95', 1018, 'sipër', '2.25', 'Total Goals - Over / Under [TG_O/U]'), o('1.85', 1018, 'poshtë', '2.25', 'Total Goals - Over / Under [TG_O/U]')]]);
  assert.deepEqual(pricesFor(quarter, 'futebol'), {});
  assert.deepEqual(extraPrices(quarter, { sport: 'futebol' }), {
    'x|1018~Total Goals - Over / Under~Mais de (2.25)': 195, 'x|1018~Total Goals - Over / Under~Menos de (2.25)': 185,
  });
});

test('every other market of a page becomes an operator-settled selection', async () => {
  const { extraPrices, detailOdds } = await import('../server/winhouse.js');
  const o = (odd, mid, market, opt, special = null) => ({ id: 1, odd, market_id: String(mid), market, market_option: `${opt} `, special_value: special });
  const page = [
    [o('1.89', 1001, '1x2 [1x2]', '1')],
    [o('1.17', 1300017, 'Corners · Total [Corners_·_Total]', 'Over', '6.5'), o('3.87', 1300017, 'Corners · Total [Corners_·_Total]', 'Under', '6.5')],
    [o('2.6', 2412, '1x2 & Total Goals - Over / Under 1.5', '1&over', '1.5')],
    [o('1.0', 1000032, 'Goal In Both Halves', 'Yes'), o('1.74', 1000032, 'Goal In Both Halves', 'No')],
  ];
  assert.deepEqual(extraPrices(detailOdds(page), { sport: 'futebol' }), {
    'x|1300017~Corners · Total~Mais de (6.5)': 117, 'x|1300017~Corners · Total~Menos de (6.5)': 387,
    'x|2412~1x2 & Total Goals - Over / Under 1.5~1&Mais de (1.5)': 260,
    'x|1000032~Goal In Both Halves~Não': 174,
  });
});

test('live game pages: every in-play market, dropped on a goal or when the list suspends the game', async () => {
  const o = (odd, mid, opt, special = null, market = 'm') => ({ id: 1, odd, market_id: String(mid), market, market_option: `${opt} `, special_value: special });
  const page = [
    [o('9.9', 1001, '1')],
    [o('1.92', 1007, 'yes'), o('1.76', 1007, 'no')],
    [o('2.4', 1000050, 'Home', null, 'Next Goal [NG]'), o('1.0', 1000050, 'Away', null, 'Next Goal [NG]')],
  ];
  const lists = { live: [football(20, 30, '0-0', ODD)], livePages: { 20: page } };
  const t = setupFeed(lists);
  await t.feed.syncLive();
  const d = await t.feed.syncLiveDetails();
  assert.deepEqual([d.live, d.due, d.read, d.failed, d.pausedUntil], [1, 1, 1, 0, null]);
  const active = () => Object.fromEntries(t.db.prepare('SELECT market, code, odds_x100 FROM selections WHERE event_id = ? AND active = 1').all(t.row(20).id).map((r) => [`${r.market}|${r.code}`, r.odds_x100]));
  assert.equal(active()['btts|Y'], 192);
  assert.equal(active()['x|1000050~Next Goal~Home'], 240);
  assert.equal(active()['x|1000050~Next Goal~Away'], undefined); // suspended (1.00)
  assert.equal(active()['1x2|1'], 124); // the list's price wins
  // The next list keeps them; not read again before the refresh time.
  await t.feed.syncLive();
  assert.equal(active()['btts|Y'], 192);
  assert.equal((await t.feed.syncLiveDetails()).due, 0);
  // A goal: the page prices go until the page is read again.
  lists.live = [football(20, 31, '1-0', ODD)];
  await t.feed.syncLive();
  assert.equal(active()['btts|Y'], undefined);
  assert.equal(active()['1x2|1'], 124);
  assert.equal((await t.feed.syncLiveDetails()).read, 1);
  assert.equal(active()['btts|Y'], 192);
  // The list suspends the game (every price 1.00): nothing is open, page markets included.
  lists.live = [football(20, 32, '1-0', ODD.replace(/\|\d+\.\d+\|/g, '|1.00|'))];
  await t.feed.syncLive();
  assert.deepEqual(active(), {});
});

test('a live game a player has open: its page is read at once and kept fresh, ahead of the others', async () => {
  const o = (odd, mid, opt) => ({ id: 1, odd, market_id: String(mid), market: 'm', market_option: `${opt} `, special_value: null });
  const page = [[o('1.92', 1007, 'yes'), o('1.76', 1007, 'no')]];
  const lists = { live: [football(23, 30, '0-0', ODD), football(24, 30, '0-0', ODD)], livePages: { 23: page, 24: page } };
  const t = setupFeed(lists);
  await t.feed.syncLive();
  const btts = (ext) => t.db.prepare("SELECT odds_x100 FROM selections WHERE event_id = ? AND market = 'btts' AND code = 'Y' AND active = 1").get(t.row(ext).id)?.odds_x100;
  assert.equal(btts(24), undefined);
  // The player opens game 24: read now, every market there.
  assert.equal(await t.feed.readPageNow(t.row(24).id), true);
  assert.equal(btts(24), 192);
  // Asked again a moment later: not read twice in a row.
  assert.equal(await t.feed.readPageNow(t.row(24).id), false);
  // Background run: game 23 (never read) is due; the watched one is not yet (read seconds ago).
  const d = await t.feed.syncLiveDetails();
  assert.equal(d.read, 1);
  assert.equal(btts(23), 192);
});

test('a live page route that answers 404 to a whole run is paused', async () => {
  const t = setupFeed({ live: [football(21, 30, '0-0', ODD)] });
  await t.feed.syncLive();
  const d = await t.feed.syncLiveDetails();
  assert.deepEqual([d.failed, !!d.pausedUntil], [1, true]);
  assert.equal(await t.feed.syncLiveDetails(), d); // paused: nothing read
});

test('live list: markets we do not settle are imported too (operator-settled)', () => {
  const odd = '975315002|1.31|1|1016|Vencedor do jogo [Match_Winner],975316091|3.44|2|1016|Vencedor do jogo [Match_Winner],'
    + '1282603220|1.11|1|1081|1.º set - Vencedor [1st_Set_Winner],1282604309|6.50|2|1081|1.º set - Vencedor [1st_Set_Winner]';
  const ev = normalizeItem({ id: 5, sport_id: 5, league: 'ATP. Tokyo', name: 'A - B', home_team: 'A', away_team: 'B', ...when(-3_600_000), odd });
  assert.equal(ev.prices['ml|1'] ?? ev.prices['1x2|1'], 131);
  assert.equal(ev.prices['x|1081~1.º set - Vencedor~1'], 111);
  assert.equal(ev.prices['x|1081~1.º set - Vencedor~2'], 650);
});

test('live pages: without a live route (404) the pre-match page of the game is used', async () => {
  const o = (odd, mid, opt) => ({ id: 1, odd, market_id: String(mid), market: 'm', market_option: `${opt} `, special_value: null });
  const t = setupFeed({ live: [football(22, 30, '0-0', ODD)], pages: { 22: [[o('1.92', 1007, 'yes'), o('1.76', 1007, 'no')]] } });
  await t.feed.syncLive();
  const d = await t.feed.syncLiveDetails();
  assert.deepEqual([d.read, d.failed, d.route, d.pausedUntil], [1, 0, 'prematchgame', null]);
  const s = t.db.prepare("SELECT odds_x100 FROM selections WHERE event_id = ? AND market = 'btts' AND code = 'Y' AND active = 1").get(t.row(22).id);
  assert.equal(s.odds_x100, 192);
});

test('"ver mercados ao vivo": first live game, live page or else its pre-match page', async () => {
  const page = [[{ id: 1, odd: '1.92', market_id: '1007', market: 'BTS', market_option: 'yes ', special_value: null }]];
  const calls = [];
  const fetchImpl = async (u) => {
    calls.push(new URL(u).pathname);
    const p = new URL(u).pathname;
    if (p === '/ajax/livegames') return new Response(JSON.stringify([{ id: 55 }]), { status: 200 });
    if (p === '/ajax/livegame/55') return new Response('not found', { status: 404 });
    return new Response(JSON.stringify(page), { status: 200 });
  };
  const r = await createWinHouseClient({ baseUrl: 'https://iframe.example', fetchImpl }).markets({ live: true });
  assert.deepEqual(calls, ['/ajax/livegames', '/ajax/livegame/55', '/ajax/prematchgame/55']);
  assert.deepEqual([r.live, r.gameId, r.route, r.totalOdds], [true, '55', '/ajax/prematchgame/55?lang=pt', 1]);
});

test('admin "Descobrir rotas": the ajax / ws routes in the iframe pages and its scripts', async () => {
  const pages = {
    '/': '<html><script src="/assets/app.123.js"></script><script src="https://cdn.other.com/x.js"></script></html>',
    '/assets/app.123.js': 'fetch("/ajax/livegames?lang="+l);get(`/ajax/liveevent/${id}?lang=pt`);x="/ajax/prematchgame/"+id;new WebSocket("wss://iframe.example/ws-live?x=1")',
  };
  const seen = [];
  const fetchImpl = async (u) => {
    const p = new URL(u).pathname;
    seen.push(u);
    return { status: pages[p] ? 200 : 404, text: async () => pages[p] || '' };
  };
  const r = await createWinHouseClient({ baseUrl: 'https://iframe.example', fetchImpl }).discover();
  const paths = r.routes.map((x) => x.path);
  assert.ok(paths.includes('/ajax/livegames'), paths.join(' '));
  assert.ok(paths.some((p) => p.startsWith('/ajax/liveevent/')), paths.join(' '));
  assert.ok(paths.some((p) => p.startsWith('/ajax/prematchgame/')));
  assert.ok(paths.some((p) => p.startsWith('wss://iframe.example/ws-live')));
  assert.ok(!seen.some((u) => u.includes('cdn.other.com'))); // other origins are not read
  assert.equal(r.scriptsFound, 1);
});

test('"Descobrir rotas" follows the portal to the sportsbook page and its chunks, with context', async () => {
  const pages = {
    '/': '<html><a href="/sportsbook">Desporto</a><a href="/logo.png">x</a><script src="/assets/portal.js"></script></html>',
    '/assets/portal.js': 'window.go=()=>{}',
    '/sportsbook': '<html><script type="module" src="/sb/main.js"></script></html>',
    '/sb/main.js': 'import("./chunk-live.js");',
    '/sb/chunk-live.js': 'const u = base + "/ajax/livegameodds/" + id + "?lang=" + lang; fetch("/ajax/livegames?lang=pt")',
  };
  const fetchImpl = async (u) => { const p = new URL(u).pathname; return { status: pages[p] ? 200 : 404, text: async () => pages[p] || '' }; };
  const r = await createWinHouseClient({ baseUrl: 'https://iframe.example', fetchImpl }).discover();
  assert.ok(r.links.includes('/sportsbook'));
  assert.ok(r.routes.some((x) => x.path.startsWith('/ajax/livegameodds/')), JSON.stringify(r.routes));
  assert.ok(r.hits.some((h) => h.where === '/sb/chunk-live.js' && h.around.includes('livegameodds')));
  assert.ok(!r.visited.some((v) => v.page === '/logo.png'));
});

test('"Descobrir rotas" reads the iframe documentation first and lists the routes it names', async () => {
  const pages = {
    '/llms.txt': '# WinHouse API\n- GET /ajax/livegames?lang=pt\n- GET /ajax/livegame-odds/{id}?lang=pt — all live markets\n',
    '/docs/agent.md': 'Use `/ajax/tracker/{id}` and wss://iframe.example/ws-odds?game={id}',
    '/docs': '<html><body><h1>Docs</h1><code>/ajax/prematchgame/{id}</code></body></html>',
    '/': '<html><a href="/de/">de</a><a href="/docs">docs</a></html>',
  };
  const seen = [];
  const fetchImpl = async (u) => { const p = new URL(u).pathname; seen.push(p); return { status: pages[p] ? 200 : 404, text: async () => pages[p] || '' }; };
  const r = await createWinHouseClient({ baseUrl: 'https://iframe.example', fetchImpl }).discover();
  assert.deepEqual(seen.slice(0, 3), ['/llms.txt', '/docs/agent.md', '/docs']);
  assert.ok(r.docRoutes.includes('/ajax/livegame-odds/{id}?lang=pt'), r.docRoutes.join(' '));
  assert.ok(r.docRoutes.includes('/ajax/prematchgame/{id}'));
  assert.ok(r.docs['/llms.txt'].includes('all live markets'));
  assert.ok(!seen.includes('/de/')); // other-language copies of the portal are skipped
});

test('"Ver mercados ao vivo" shows what the live page answered, even when it falls back', async () => {
  const fetchImpl = async (u) => {
    const p = new URL(u).pathname;
    if (p === '/ajax/livegames') return new Response(JSON.stringify([{ id: 9 }]), { status: 200 });
    if (p === '/ajax/livegame/9') return new Response(JSON.stringify({ error: 'tenant required' }), { status: 400 });
    return new Response('[]', { status: 200 });
  };
  const r = await createWinHouseClient({ baseUrl: 'https://iframe.example', fetchImpl }).markets({ live: true });
  assert.equal(r.liveAttempt.route, '/ajax/livegame/9?lang=pt');
  assert.equal(r.liveAttempt.status, 400);
  assert.match(r.liveAttempt.sample, /tenant required/);
});

test('live book: suspended picks (game_status "0" or 1.00) are skipped; WINHOUSE_LIVE_EVENT=prematchgame is ignored', async () => {
  const { detailOdds } = await import('../server/winhouse.js');
  const o = (odd, opt, status) => ({ id: 1, odd, market_id: '1001', market: '1x2 [1x2]', market_option: opt, special_value: null, game_status: status });
  assert.deepEqual(detailOdds([[o('1.27', '1', '1'), o('5.05', 'x', '0'), o('1.00', '2', '1')]]).map((x) => x.selection), ['1']);
  const { loadConfig } = await import('../server/config.js').catch(() => ({}));
  if (loadConfig) {
    assert.equal(loadConfig({ WINHOUSE_LIVE_EVENT: '/ajax/prematchgame/{gameId}?lang={lang}' }).winhouse.routes.liveEvent, '');
  }
});

test('bestLiveGame: football of a big league before cricket or virtual games', () => {
  const pick = bestLiveGame([
    { id: 1, sport_id: 21, league: 'India. Cricket League' },
    { id: 2, sport_id: 1, league: 'Esoccer Battle - 8 mins' },
    { id: 3, sport_id: 1, league: 'Egypt. Second Division' },
    { id: 4, sport_id: 1, league: 'England. Premier League' },
    { id: 5, sport_id: 2, league: 'NBA' },
  ]);
  assert.equal(pick.id, 4);
});

test('push (new-coefs): live prices move at once, 1.00 closes a pick, a later page read keeps the push', async () => {
  const o = (id, odd, mid, opt, market = 'm') => ({ id, odd, market_id: String(mid), market, market_option: `${opt} ` });
  const page = [
    [o(501, '1.92', 1007, 'yes'), o(502, '1.76', 1007, 'no')],
    [o(503, '2.4', 1000050, 'Home', 'Next Goal [NG]'), o(504, '1.6', 1000050, 'Away', 'Next Goal [NG]')],
  ];
  const lists = { live: [football(30, 30, '0-0', ODD)], livePages: { 30: page } };
  const notified = [];
  const t = setupFeed(lists);
  const client = {
    enabled: true,
    live: async () => ({ ok: true, status: 200, body: lists.live }),
    liveEvent: async (id) => ({ ok: true, status: 200, body: lists.livePages[id] }),
  };
  const feed = createWinHouseFeed(t.db, { client, tzOffsetMinutes: 60, onOdds: (id) => notified.push(id) });
  await feed.syncLive();
  await feed.syncLiveDetails();
  const id = t.row(30).id;
  const active = () => Object.fromEntries(t.db.prepare('SELECT market, code, odds_x100 FROM selections WHERE event_id = ? AND active = 1').all(id).map((r) => [`${r.market}|${r.code}`, r.odds_x100]));
  assert.equal(active()['1x2|1'], 124);
  // From the list (1x2 home) and the page (BTTS yes, an operator market); unknown ids are ignored.
  const touched = feed.applyCoefs([
    { coef_id: 1223894688, odd: '1.30' }, { coef_id: 501, odd: '2.05' }, { coef_id: 504, odd: '1.00' }, { coef_id: 999, odd: '3.3' },
  ]);
  assert.deepEqual(touched, [id]);
  assert.deepEqual(notified, [id]);
  assert.equal(active()['1x2|1'], 130);
  assert.equal(active()['btts|Y'], 205);
  assert.equal(active()['x|1000050~Next Goal~Away'], undefined); // suspended
  assert.equal(active()['x|1000050~Next Goal~Home'], 240);
  // The /ajax answers are cached: a read right after does not undo the push.
  await feed.syncLive();
  assert.equal(active()['1x2|1'], 130);
  assert.equal(active()['x|1000050~Next Goal~Away'], undefined);
  // Reopened.
  feed.applyCoefs([{ coef_id: 504, odd: '1.55' }]);
  assert.equal(active()['x|1000050~Next Goal~Away'], 155);
  const s = feed.status().push;
  assert.equal(s.games, 1);
  assert.ok(s.tracked >= 10);
  // A goal: earlier pushes no longer count.
  lists.live = [football(30, 31, '1-0', ODD)];
  await feed.syncLive();
  assert.equal(active()['1x2|1'], 124);
});

test('football league list: only the listed competitions (names compared loosely); a blocked live game with bets is kept, without prices', async () => {
  const leagues = footballLeagues('');
  assert.ok(leagues.has(leagueKey('England. Premier League')));
  assert.ok(!blockedGame({ sport_id: 1, league: 'england premier league' }, { leagues }));
  assert.ok(!blockedGame({ sport_id: 1, league: 'UEFA Champions League' }, { leagues }));
  assert.ok(!blockedGame({ sport_id: 1, league: 'Egypt. Second Division' }, { leagues })); // a covered country's second division
  assert.ok(blockedGame({ sport_id: 1, league: 'Egypt. Third Division' }, { leagues }));
  assert.ok(blockedGame({ sport_id: 1, league: 'Mongolia. Premier League' }, { leagues })); // a country not covered
  assert.ok(!blockedGame({ sport_id: 2, league: 'Egypt. Super League' }, { leagues })); // other sports untouched
  assert.equal(footballLeagues('*'), null);
  assert.deepEqual([...footballLeagues('Spain. La Liga; Italy. Serie A')], ['spainlaliga', 'italyseriea']);

  const lists = { live: [football(40, 30, '0-0', ODD), football(41, 30, '0-0', ODD, { league: 'Spain. La Liga' })] };
  const t = setupFeed(lists);
  await t.feed.syncLive(); // no list yet: both imported
  t.bet(40, '1x2', '1');
  const feed = createWinHouseFeed(t.db, { client: { enabled: true, live: async () => ({ ok: true, status: 200, body: lists.live }) }, tzOffsetMinutes: 60, finishConfirmSeconds: 0, footballLeagues: 'Spain. La Liga' });
  lists.live = [football(40, 35, '1-0', ODD), football(41, 35, '0-0', ODD, { league: 'Spain. La Liga' })];
  await feed.syncLive();
  const open = (ext) => t.db.prepare('SELECT COUNT(*) AS n FROM selections WHERE event_id = ? AND active = 1').get(t.row(ext).id).n;
  assert.equal(t.row(40).status, 'live');
  assert.equal(t.row(40).home_score, 1); // still followed (it has a bet)
  assert.equal(open(40), 0); // but closed to new bets
  assert.ok(open(41) > 0);
});

test('basketball and tennis lists: only the listed competitions; a listed women\'s tournament is shown', () => {
  const leagues = { futebol: footballLeagues(''), basquetebol: allowedLeagues('', BASKETBALL_TREE), tenis: allowedLeagues('', TENNIS_TREE) };
  const block = { women: true, youth: true, minor: true, leagues };
  assert.ok(!blockedGame({ sport_id: 2, league: 'NBA', home_team: 'Lakers', away_team: 'Celtics' }, block));
  assert.ok(!blockedGame({ sport_id: 2, league: 'Spain. Liga ACB' }, block));
  assert.ok(blockedGame({ sport_id: 2, league: 'Egypt. Super League' }, block));
  assert.ok(!blockedGame({ sport_id: 5, league: 'WTA. Beijing', home_team: 'Swiatek I.', away_team: 'Gauff C.' }, block));
  assert.ok(!blockedGame({ sport_id: 5, league: 'World Tennis. Maanshan. Women. Doubles' }, block));
  assert.ok(!blockedGame({ sport_id: 5, league: 'world tennis darwin' }, block));
  // Every ATP, WTA and Challenger tournament (singles, doubles, qualifying); other ITF events stay out.
  assert.ok(!blockedGame({ sport_id: 5, league: 'ATP. Challenger. Lyon' }, block));
  assert.ok(!blockedGame({ sport_id: 5, league: 'ATP. Shanghai. Doubles', home_team: 'A/B', away_team: 'C/D' }, block));
  assert.ok(!blockedGame({ sport_id: 5, league: 'WTA. Wuhan. Qualification', home_team: 'Ruse E.', away_team: 'Kenin S.' }, block));
  assert.ok(!blockedGame({ sport_id: 5, league: 'WTA. Challenger. Samsun' }, block));
  assert.ok(blockedGame({ sport_id: 5, league: 'World Tennis. Lexington' }, block));
  assert.ok(blockedGame({ sport_id: 5, league: 'UTR Pro Tennis Series' }, block));
  assert.ok(blockedGame({ sport_id: 1, league: 'Club Friendlies', home_team: 'Arsenal Women', away_team: 'Chelsea Women' }, block)); // teams still count
  assert.ok(!blockedGame({ sport_id: 4, league: 'Russia. KHL' }, block)); // sports without a list: all
  assert.equal(allowedLeagues('*', TENNIS_TREE), null);
  assert.ok(!blockedGame({ sport_id: 5, league: 'ATP. Challenger. Lyon' }, { leagues: { ...leagues, tenis: null } }));
});

test('game pages: the line after the [CODE] tag is not part of the market name; lines gone from the book are removed, not left locked', async () => {
  const o = (id, odd, opt, special) => ({ id, odd, market_id: '1000300', market: 'European Handicap Including Overtime [EH_Incl_OT] 0:8', market_option: `${opt} `, special_value: special });
  assert.equal(detailOdds([[o(1, '2.94', '1', '0:6')]])[0].marketName, 'European Handicap Including Overtime');
  const lists = { live: [football(50, 30, '0-0', ODD)], livePages: { 50: [[o(1, '2.94', '1', '0:8'), o(2, '1.5', '2', '0:8')], [o(3, '1.88', '1', '0:6')]] } };
  const t = setupFeed(lists);
  await t.feed.syncLive();
  await t.feed.syncLiveDetails();
  const codes = () => t.db.prepare("SELECT code, active FROM selections WHERE event_id = ? AND market = 'x' ORDER BY code").all(t.row(50).id).map((r) => `${r.code}=${r.active}`);
  assert.deepEqual(codes(), [
    '1000300~European Handicap Including Overtime~1 (0:6)=1', '1000300~European Handicap Including Overtime~1 (0:8)=1', '1000300~European Handicap Including Overtime~2 (0:8)=1',
  ]);
  // The 0:8 line leaves the book: kept briefly (active = 0) so a slip built just before closes cleanly,
  // not shown bettable.
  lists.livePages[50] = [[o(3, '1.9', '1', '0:6')]];
  lists.live = [football(50, 31, '1-0', ODD)]; // a goal: the page is read again at once
  await t.feed.syncLive();
  await t.feed.syncLiveDetails();
  assert.deepEqual(codes(), [
    '1000300~European Handicap Including Overtime~1 (0:6)=1',
    '1000300~European Handicap Including Overtime~1 (0:8)=0', '1000300~European Handicap Including Overtime~2 (0:8)=0',
  ]);
  // Once they have been closed long enough (past the grace), they are removed (not left piling up).
  t.db.prepare("UPDATE selections SET closed_at = '2000-01-01T00:00:00.000Z' WHERE active = 0").run();
  lists.live = [football(50, 32, '2-0', ODD)]; // another goal forces a fresh read
  await t.feed.syncLive();
  await t.feed.syncLiveDetails();
  assert.deepEqual(codes(), ['1000300~European Handicap Including Overtime~1 (0:6)=1']);
});

test('streams: games with live video from /ajax/streams (needs the tenant key)', async () => {
  const lists = { live: [football(60, 30, '0-0', ODD), football(61, 30, '0-0', ODD, { league: 'Spain. La Liga', stream_url: 'https://tv.example/embed/61' })] };
  const t = setupFeed(lists);
  const client = {
    enabled: true, hasTenant: true,
    live: async () => ({ ok: true, status: 200, body: lists.live }),
    streams: async () => ({ ok: true, status: 200, body: { success: true, ids: [60, 999] } }),
  };
  const feed = createWinHouseFeed(t.db, { client, tzOffsetMinutes: 60 });
  await feed.syncLive();
  assert.deepEqual(await feed.syncStreams().then((r) => [r.ids, r.live]), [2, 1]);
  assert.deepEqual(feed.streamOf(60), { has: true, url: null });
  assert.deepEqual(feed.streamOf(61), { has: true, url: 'https://tv.example/embed/61' });
  assert.deepEqual(feed.streamOf(62), { has: false, url: null });
  assert.equal(await createWinHouseFeed(t.db, { client: { ...client, hasTenant: false } }).syncStreams(), null);
});

test('future games: each sport\'s full list up to `futureDays` ahead, every `futureMinutes` (or forced); 0 = off', async () => {
  const days = (d) => -d * 1440; // minutes "played" → negative = in the future
  const soon = { ...football(41, days(20), '', ODD), result: '', current_minute: '' };
  const far = { ...football(42, days(50), '', ODD), result: '', current_minute: '' };
  const db = openDb(':memory:');
  const asked = [];
  const empty = async () => ({ ok: true, status: 200, body: [] });
  const client = {
    enabled: true, prematchMain: empty, prematchTop: empty, prematch24h: empty,
    prematchBySport: async (id) => { asked.push(id); return { ok: true, status: 200, body: id === '1' ? [soon, far] : [] }; },
  };
  let setting = 30;
  const feed = createWinHouseFeed(db, { client, tzOffsetMinutes: 60, futureDays: () => setting, futureMinutes: 10 });
  const r = await feed.syncPrematch();
  assert.equal(r.created, 1);
  assert.deepEqual(db.prepare("SELECT external_id FROM events WHERE source = 'winhouse'").all().map((e) => e.external_id), ['41']);
  assert.ok(asked.includes('1') && asked.includes('5'));
  const f = feed.status().last.future;
  assert.equal(f.games, 1);
  assert.equal(f.days, 30);
  assert.ok(f.bySport.futebol.until);
  // Within the refresh gap: not read again; forced (admin "buscar agora"): read again, with the new setting.
  asked.length = 0;
  await feed.syncPrematch();
  assert.equal(asked.length, 0);
  setting = 60;
  await feed.syncPrematch({ force: true });
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM events WHERE source = 'winhouse'").get().n, 2);
  // 0 = off.
  setting = 0;
  asked.length = 0;
  await feed.syncPrematch({ force: true });
  assert.equal(asked.length, 0);
  assert.equal(feed.status().last.future.off, true);
});

test('a finished match that WinHouse reports at 0 minutes keeps its last clock and is settled when it leaves the list', async () => {
  const db = openDb(':memory:');
  const lists = { live: [football(77, 89, '6-1', ODD)] };
  const empty = async () => ({ ok: true, status: 200, body: [] });
  const client = { enabled: true, live: async () => ({ ok: true, status: 200, body: lists.live }), prematchMain: empty, prematchTop: empty, prematch24h: empty };
  const feed = createWinHouseFeed(db, { client, tzOffsetMinutes: 60, finishConfirmSeconds: 0 });
  await feed.syncLive();
  // Final whistle: the list still has it, but at "00:00".
  lists.live = [{ ...football(77, 89, '6-1', ODD), current_minute: '00:00' }];
  await feed.syncLive();
  let row = db.prepare("SELECT * FROM events WHERE external_id = '77'").get();
  assert.equal(row.wh_minute, 89);
  assert.equal(row.clock, "89'");
  // Gone from the list: missing first, then settled from the last score.
  lists.live = [];
  await feed.syncLive();
  await feed.syncLive();
  row = db.prepare("SELECT * FROM events WHERE external_id = '77'").get();
  assert.deepEqual([row.status, row.home_score, row.away_score], ['finished', 6, 1]);
});

test('football divisions: first and second division and the cups of every covered country, whatever the name; third tiers and women\'s cups out', async () => {
  const { divisionOf, DIVISION_COUNTRIES } = await import('../server/footballdivisions.js');
  const d = (n) => { const x = divisionOf(n); return x && `${x.country}/${x.division}`; };
  assert.equal(d('England. Premier League'), 'England/1');
  assert.equal(d('England. Championship'), 'England/2');
  assert.equal(d('England. League One'), null);
  assert.equal(d('Germany. 2. Bundesliga'), 'Germany/2');
  assert.equal(d('Spain. Segunda Division'), 'Spain/2');
  assert.equal(d('Saudi Arabia. Pro League'), 'Saudi Arabia/1');
  assert.equal(d('Angola. Girabola'), 'Angola/1');
  assert.equal(d('Czech Republic. Chance Liga'), 'Czech Republic/1');
  assert.equal(d('Mexico. Liga MX. Apertura'), 'Mexico/1');
  assert.equal(d('Argentina. Primera Division. Clausura'), 'Argentina/1');
  assert.equal(d('Argentina. Primera Division. Clausura. Group A'), 'Argentina/1');
  assert.equal(d('Argentina. Liga Profesional. Clausura. Zona B'), 'Argentina/1');
  assert.equal(d('Argentina. Primera Division. Clausura. Playoffs'), 'Argentina/1');
  // Groups, zones and stages in every country, leagues and cups.
  for (const [name, want] of [
    ['Argentina. Primera Division. Clausura. Group D', 'Argentina/1'], ['Brazil. Serie B. Group C', 'Brazil/2'],
    ['Chile. Primera B. Zone North', 'Chile/2'], ['Colombia. Categoria Primera A. Cuadrangulares. Group B', 'Colombia/1'],
    ['Ecuador. Serie A. Second Phase. Group 2', 'Ecuador/1'], ['Paraguay. Primera Division. Clausura. Group A', 'Paraguay/1'],
    ['Uruguay. Primera Division. Intermedio. Group A', 'Uruguay/1'], ['Mexico. Liga de Expansion MX. Apertura. Group A', 'Mexico/2'],
    ['USA. MLS. Eastern Conference', 'United States/1'], ['Belgium. Pro League. Championship Round', 'Belgium/1'],
    ['Paraguay. Cup. Group A', 'Paraguay/3'], ['Copa Argentina. Round of 16', 'Argentina/3'], ['Brazil. Copa do Brasil. Quarterfinals', 'Brazil/3'],
    ['Russia. Cup. Group C', 'Russia/3'], ['Saudi Arabia. Professional League', 'Saudi Arabia/1'], ['Saudi Pro League', 'Saudi Arabia/1'],
    ['Saudi Professional League', 'Saudi Arabia/1'], ["Saudi Arabia. King's Cup", 'Saudi Arabia/3'], ['Turkish Cup', 'Turkey/3'], ['Turkish Cup. Group A', 'Turkey/3'], ['Turkiye Kupasi', 'Turkey/3'],
    ['Greek Cup', 'Greece/3'], ['Scottish League Cup', 'Scotland/3'], ['Turkish Cup. Women', null], ['Turkey. TFF 2. Lig', null],
    ['Italy. Serie C. Group A', null], ['Brazil. Serie C', null], ['Sweden. Division 1', null], ['Argentina. Primera B Metropolitana', null],
    ['England. FA Cup. Women. Group A', null],
  ]) assert.equal(d(name), want, name);
  assert.equal(d('Northern Ireland. Premiership'), 'Northern Ireland/1');
  assert.equal(d('Ireland. Premier Division'), 'Ireland/1');
  assert.equal(d('South Korea. K League 2'), 'South Korea/2');
  assert.equal(d('Vietnam. V.League 1'), 'Vietnam/1');
  assert.equal(d('Faroe Islands. Premier League'), 'Faroe Islands/1');
  assert.equal(d('Uzbekistan. Pro League'), null, 'smaller leagues: first division only');
  assert.equal(d('Uzbekistan. Super League'), 'Uzbekistan/1');
  assert.equal(d('Saudi Arabia. First Division'), null, 'Middle East: first division only');
  assert.equal(d('Qatar. Stars League'), 'Qatar/1');
  assert.equal(d('Spain. Copa del Rey'), 'Spain/3');
  assert.equal(d('Paraguay. Cup'), 'Paraguay/3');
  assert.equal(d('Copa Argentina'), 'Argentina/3');
  assert.equal(d('Portugal. League Cup'), 'Portugal/3');
  assert.equal(d('Taça de Portugal'), 'Portugal/3');
  assert.equal(d('Germany. DFB Pokal'), 'Germany/3');
  assert.equal(d('England. FA Cup. Women'), null);
  assert.equal(d('Spain. Copa de la Reina'), null);
  assert.equal(d('England. Premier League Cup U21'), null);
  assert.equal(d('Mongolia. Cup'), 'Mongolia/3');                  // every country's cup, divisions covered or not
  assert.equal(d('Russia. Cup'), 'Russia/3');
  assert.equal(d('Russia. Premier League'), null);
  assert.equal(d('Mongolia. Premier League'), null);
  assert.equal(d('Atlantis. Cup'), null);
  assert.ok(DIVISION_COUNTRIES.length >= 80);
});

test('a game listed live under a new id takes over its pre-match row: the bets on it go live and are settled', async () => {
  const pre = { ...football(20, 0, '', ODD), ...when(-30 * 60_000), current_minute: '', name: 'Genk - Kortrijk', home_team: 'Genk', away_team: 'Kortrijk' };
  const lists = { live: [], pre: [pre] };
  const t = setupFeed(lists);
  await t.feed.syncPrematch();
  const onHome = t.bet(20, '1x2', '1');
  const id = t.row(20).id;
  // Kick-off: WinHouse lists it in play as game 99 (names written a little differently).
  lists.live = [{ ...football(99, 5, '1-0', ODD), name: 'GENK - Kortrijk', home_team: 'GENK', away_team: 'Kortrijk ' }];
  await t.feed.syncLive();
  assert.equal(t.row(99).id, id);                         // the same row, no copy
  assert.equal(t.row(99).status, 'live');
  assert.equal(t.db.prepare("SELECT COUNT(*) AS n FROM events WHERE source = 'winhouse'").get().n, 1);
  lists.live = [{ ...lists.live[0], ...football(99, 91, '2-0', ODD), home_team: 'GENK', away_team: 'Kortrijk ' }];
  await t.feed.syncLive();
  lists.live = [];
  await t.feed.syncLive();
  await t.feed.syncLive();
  assert.equal(t.row(99).status, 'finished');
  assert.equal(t.betStatus(onHome), 'won');
});

test('another game of the same teams far from the kick-off, or a different pairing, is not taken over', async () => {
  const lists = { live: [], pre: [{ ...football(30, 0, '', ODD), ...when(-30 * 60_000), current_minute: '' }] };
  const t = setupFeed(lists);
  await t.feed.syncPrematch();
  const r = t.row(30);
  lists.live = [{ ...football(31, 5, '0-0', ODD), home_team: 'Other FC', name: 'Other FC - X' }];
  await t.feed.syncLive();
  assert.equal(t.row(30).id, r.id);
  assert.equal(t.row(30).status, 'scheduled');
  assert.notEqual(t.row(31).id, r.id);
});

test('bets stuck on a pre-match row whose match ran live as a second row: settled by its result, or moved onto it while in play', async () => {
  const lists = { live: [], pre: [
    { ...football(40, 0, '', ODD), ...when(-30 * 60_000), current_minute: '', home_team: 'Club Brugge', away_team: 'Genk', name: 'Club Brugge - Genk' },
    { ...football(41, 0, '', ODD), ...when(-30 * 60_000), current_minute: '', home_team: 'Flandria', away_team: 'Defensores', name: 'Flandria - Defensores' },
  ] };
  const t = setupFeed(lists);
  await t.feed.syncPrematch();
  const onBrugge = t.bet(40, '1x2', '1');
  const onFlandria = t.bet(41, '1x2', '2');
  // As before the fix: both kicked off two hours ago, and the live list made second rows of them.
  const ago = new Date(Date.now() - 2 * 3_600_000).toISOString();
  t.db.prepare("UPDATE events SET start_time = ? WHERE source = 'winhouse'").run(ago);
  const copy = (ext, home, away, status, h, a) => t.db.prepare(`INSERT INTO events (sport, competition, home, away, start_time, status, home_score, away_score,
      clock, source, external_id, created_at, updated_at) VALUES ('futebol', 'X', ?, ?, ?, ?, ?, ?, ?, 'winhouse', ?, ?, ?)`)
    .run(home, away, ago, status, h, a, status === 'live' ? "75'" : 'Final', ext, ago, ago);
  copy('140', 'CLUB BRUGGE', 'Genk', 'finished', 3, 1);
  copy('141', 'Flandria', 'Defensores', 'live', 0, 1);
  lists.live = [{ ...football(141, 76, '0-1', ODD), home_team: 'Flandria', away_team: 'Defensores', name: 'Flandria - Defensores' }];
  await t.feed.syncLive();
  // Finished copy: its 3-1 settles the bet on the pre-match row.
  assert.equal(t.row(40).status, 'finished');
  assert.equal(t.betStatus(onBrugge), 'won');
  // Copy still in play: the row with the bet takes its id and goes on live; the copy is dropped.
  assert.equal(t.row(141).status, 'live');
  assert.equal(t.row(141).home, 'Flandria');
  assert.equal(t.betStatus(onFlandria), 'open');
  assert.equal(t.db.prepare("SELECT COUNT(*) AS n FROM events WHERE external_id = '141'").get().n, 1);
  const bettedRow = t.db.prepare('SELECT event_id FROM bet_legs WHERE bet_id = ?').get(onFlandria).event_id;
  assert.equal(t.row(141).id, bettedRow);
});

test('red cards of the matches in play: read from each game\'s tracker, shown on the event', async () => {
  const lists = { live: [football(50, 64, '0-0', ODD), football(51, 30, '1-0', ODD, { name: 'Genk - Kortrijk', home_team: 'Genk', away_team: 'Kortrijk' })],
    trackers: { 50: { red: [1, 0], on_target: [2, 3] }, 51: { on_target: [1, 1] } } };
  const t = setupFeed(lists);
  await t.feed.syncLive();
  const r = await t.feed.readCards();
  assert.deepEqual(r, { asked: 2, updated: 1 });
  assert.deepEqual([t.row(50).red_home, t.row(50).red_away], [1, 0]);
  assert.equal(t.row(51).red_home, null);                     // the tracker says nothing about cards
  assert.deepEqual(await t.feed.readCards(), { asked: 0, updated: 0 }); // each game once a minute
  lists.trackers[50] = { red: '2:1' };
  await t.feed.readCards({ now: Date.now() + 61_000 });
  assert.deepEqual([t.row(50).red_home, t.row(50).red_away], [2, 1]);
});

test('tennis in play: every game\'s point and sets read from its tracker, for the event cards', async () => {
  const odd = '975315002|1.31|1|1016|Vencedor do jogo [Match_Winner],975316091|3.44|2|1016|Vencedor do jogo [Match_Winner]';
  const tennis = (id, home) => ({ id, sport_id: 5, league: 'ATP. Tokyo', name: `${home} - B`, home_team: home, away_team: 'B', ...when(-3_600_000), odd, result: '1-0', current_minute: '' });
  const lists = { live: [tennis(60, 'A'), tennis(61, 'C')],
    trackers: { 60: { sc: { T: [1, 0], S1: [6, 4], S2: [2, 3], POINTS: ['30', '40'] } }, 61: { sc: { T: [1, 0], S1: [6, 2], S2: [0, 0], POINTS: ['AD', '40'] } } } };
  const t = setupFeed(lists);
  await t.feed.syncLive();
  assert.deepEqual(await t.feed.readTennis(), { asked: 2, updated: 2 });
  const d = JSON.parse(t.row(60).live_detail);
  assert.deepEqual([d.point, d.sets, d.set], ['30-40', [[6, 4], [2, 3]], 2]);
  assert.equal(JSON.parse(t.row(61).live_detail).point, 'A-40');
  assert.deepEqual(await t.feed.readTennis(), { asked: 0, updated: 0 }); // each game every 10 s
  lists.trackers[60].sc.POINTS = ['40', '40'];
  assert.deepEqual(await t.feed.readTennis({ now: Date.now() + 11_000 }), { asked: 2, updated: 1 });
  assert.equal(JSON.parse(t.row(60).live_detail).point, '40-40');
});

test('a football game listed in play before kick-off stays pre-match until kick-off, and shows once', async () => {
  // Pre-match under one id, kick-off in 10 minutes; WinHouse already lists it in play under another id.
  const pre = { ...football(20, 0, '', ODD), id: 20, ...when(-10 * 60_000), current_minute: '' };
  const early = { ...football(21, 3, '0-0', ODD), id: 21, ...when(-10 * 60_000) };
  const lists = { live: [early], pre: [pre] };
  const t = setupFeed(lists);
  await t.feed.syncPrematch();
  await t.feed.syncLive();
  assert.equal(t.row(20).status, 'scheduled');
  assert.equal(t.row(21), undefined); // not taken live, no copy
  await t.feed.syncPrematch();
  assert.equal(t.db.prepare("SELECT COUNT(*) AS n FROM events WHERE home = 'Cordoba'").get().n, 1);
  // The live list's kick-off reached, but the site shows 10 minutes later: still pre-match.
  lists.live = [{ ...football(21, 1, '0-0', ODD), id: 21 }];
  await t.feed.syncLive();
  assert.equal(t.row(20).status, 'scheduled');
  // At the kick-off the site shows it goes live on the pre-match row; the pre-match list makes no second copy.
  t.db.prepare('UPDATE events SET start_time = ? WHERE id = ?').run(new Date(Date.now() - 1000).toISOString(), t.row(20).id);
  await t.feed.syncLive();
  const live = t.db.prepare("SELECT * FROM events WHERE home = 'Cordoba' AND status = 'live'").all();
  assert.equal(live.length, 1);
  lists.pre = [{ ...pre, ...when(-30_000) }];
  await t.feed.syncPrematch();
  assert.equal(t.db.prepare("SELECT COUNT(*) AS n FROM events WHERE home = 'Cordoba' AND status IN ('scheduled', 'live')").get().n, 1);
});

test('a game well under way (goals or its clock on) stays live even when its listed kick-off is ahead', async () => {
  const lists = { live: [{ ...football(40, 68, '1-0', ODD), id: 40, ...when(-10 * 60_000) }, { ...football(41, 25, '0-0', ODD), id: 41, home_team: 'Celtic', away_team: 'Hearts', name: 'Celtic - Hearts', ...when(-10 * 60_000) }] };
  const t = setupFeed(lists);
  await t.feed.syncLive();
  await t.feed.syncLive();
  assert.deepEqual([t.row(40).status, t.row(40).home_score, t.row(41).status], ['live', 1, 'live']);
});

test('a copy already taken live too early (no bets) is dropped, leaving the pre-match game', async () => {
  const pre = { ...football(30, 0, '', ODD), id: 30, ...when(-10 * 60_000), current_minute: '' };
  const lists = { live: [], pre: [pre] };
  const t = setupFeed(lists);
  await t.feed.syncPrematch();
  // A copy made live by the earlier rule.
  t.db.prepare(`INSERT INTO events (sport, competition, home, away, start_time, status, home_score, away_score, source, external_id, created_at, updated_at)
    VALUES ('futebol', 'Spain. Segunda Division', 'Cordoba', 'Tenerife', ?, 'live', 0, 0, 'winhouse', '31', ?, ?)`)
    .run(t.row(30).start_time, new Date().toISOString(), new Date().toISOString());
  const copyId = t.row(31).id;
  lists.live = [{ ...football(31, 3, '0-0', ODD), id: 31, ...when(-10 * 60_000) }];
  await t.feed.syncLive();
  assert.equal(t.db.prepare('SELECT status FROM events WHERE id = ?').get(copyId).status, 'cancelled');
  assert.equal(t.row(30).status, 'scheduled');
});

test('a game WinHouse still lists after it ended: clock stopped past full time, impossible clock, live too long', () => {
  const now = Date.now();
  const fb = (minutes) => ({ sport: 'futebol', minutes });
  // Stopped at 93' for 10 min: over; for 5 min (the break before extra time): still on.
  assert.match(listedButOver(fb(93), { clock: { minute: 93, since: now - 10 * 60_000 }, now }), /parado em 93/);
  assert.equal(listedButOver(fb(93), { clock: { minute: 93, since: now - 5 * 60_000 }, now }), null);
  // Half time (45') stopped for 15 min is not the end.
  assert.equal(listedButOver(fb(45), { clock: { minute: 45, since: now - 15 * 60_000 }, now }), null);
  // Past 125' is no football game; 116' in extra time is.
  assert.match(listedButOver(fb(131), { now }), /131/);
  assert.equal(listedButOver(fb(116), { clock: { minute: 116, since: now - 60_000 }, now }), null);
  // Live for longer than a game lasts (from when we first saw it).
  assert.match(listedButOver(fb(70), { liveSince: now - 3.2 * 3_600_000, now }), /ao vivo há/);
  assert.equal(listedButOver({ sport: 'tenis', minutes: null }, { liveSince: now - 4 * 3_600_000, now }), null);
  assert.match(listedButOver({ sport: 'basquetebol', minutes: 40 }, { liveSince: now - 4 * 3_600_000, now }), /ao vivo há/);
});

test('a knockout level at full time keeps playing into extra time (prolongamento), not killed at 90\'', () => {
  const now = Date.now();
  // A cup tie level 1-1: the clock sits at 90' through the break before extra time.
  const cupLevel = { sport: 'futebol', minutes: 90, competition: 'Spain. Copa del Rey', homeScore: 1, awayScore: 1 };
  assert.equal(listedButOver(cupLevel, { clock: { minute: 90, since: now - 12 * 60_000 }, now }), null, 'level cup tie at 90\' holds for extra time');
  assert.match(listedButOver(cupLevel, { clock: { minute: 90, since: now - 22 * 60_000 }, now }), /parado em 90/, 'but not forever — over after the long grace');
  // A decided cup tie (not level) ends at 90' as usual.
  const cupDecided = { sport: 'futebol', minutes: 90, competition: 'Spain. Copa del Rey', homeScore: 2, awayScore: 1 };
  assert.match(listedButOver(cupDecided, { clock: { minute: 90, since: now - 11 * 60_000 }, now }), /parado em 90/, 'a decided cup tie still ends at 90\'');
  // A league draw at 90' is over as usual (no extra time in a league).
  const leagueDraw = { sport: 'futebol', minutes: 90, competition: 'Spain. La Liga', homeScore: 1, awayScore: 1 };
  assert.match(listedButOver(leagueDraw, { clock: { minute: 90, since: now - 11 * 60_000 }, now }), /parado em 90/, 'a league draw still ends at 90\'');
  // Once extra time is running (clock past 90') the game is live as before.
  assert.equal(listedButOver({ sport: 'futebol', minutes: 105, competition: 'Spain. Copa del Rey', homeScore: 1, awayScore: 1 }, { clock: { minute: 105, since: now - 60_000 }, now }), null);
});

test('live: a finished game WinHouse keeps listing (clock past 125\') is closed and settled', async () => {
  const lists = { live: [football(7, 88, '1-0', ODD)] };
  const t = setupFeed(lists);
  await t.feed.syncLive();
  const onHome = t.bet(7, '1x2', '1');
  lists.live = [football(7, 131, '1-0', ODD)];
  const r = await t.feed.syncLive(); // still listed, but over: markets closed
  assert.equal(r.listedOver, 1);
  assert.equal(r.live, 0);
  await t.feed.syncLive();
  assert.equal(t.row(7).status, 'finished');
  assert.equal(t.betStatus(onHome), 'won');
});

test('a tennis match WinHouse still lists after a player won it', () => {
  const now = Date.now();
  const tn = (h, a, competition = 'ATP. Vienna') => ({ sport: 'tenis', competition, home: 'A. Silva', away: 'B. Costa', homeScore: h, awayScore: a, minutes: null });
  const held = (h, a, min) => ({ score: { value: `${h}-${a}`, since: now - min * 60_000 }, now });
  assert.match(listedButOver(tn(2, 0), held(2, 0, 4)), /sets 2-0/);
  assert.equal(listedButOver(tn(2, 0), held(2, 0, 1)), null, 'just won: a moment to be sure');
  assert.equal(listedButOver(tn(1, 1), held(1, 1, 30)), null, 'third set still to play');
  // Men's Grand Slam singles: best of five.
  assert.equal(setsToWin('tenis', 'Wimbledon'), 3);
  assert.equal(listedButOver(tn(2, 0, 'Wimbledon'), held(2, 0, 30)), null);
  assert.match(listedButOver(tn(3, 1, 'Wimbledon'), held(3, 1, 4)), /sets 3-1/);
  assert.equal(setsToWin('tenis', 'WTA. Wimbledon'), 2);
  assert.equal(setsToWin('tenis', 'US Open', 'A. Silva / C. Lopes', 'B. Costa / D. Reis'), 2);
  // Table tennis waits longer (some events are best of seven).
  assert.equal(listedButOver({ sport: 'tenismesa', homeScore: 3, awayScore: 1, minutes: null }, held(3, 1, 5)), null);
});

test('live: a game that ends while WinHouse is down is not settled on the old score, and the feed says it is down', async () => {
  const lists = { live: [football(8, 89, '1-0', ODD)] };
  const t = setupFeed(lists);
  await t.feed.syncLive();
  const onHome = t.bet(8, '1x2', '1');
  assert.equal(t.feed.liveDown(), false);
  // WinHouse down: three failed reads open an outage.
  lists.liveFail = true;
  for (let i = 0; i < 3; i += 1) await t.feed.syncLive().catch(() => {});
  assert.equal(t.feed.liveDown(), true);
  // Back, without the game (it ended meanwhile, maybe with a late goal): to be confirmed, not settled 1-0.
  lists.liveFail = false;
  lists.live = [];
  await t.feed.syncLive();
  assert.equal(t.feed.liveDown(), false);
  await t.feed.syncLive();
  assert.equal(t.row(8).status, 'live');
  assert.match(t.row(8).review_reason, /em baixo/);
  assert.equal(t.betStatus(onHome), 'open');
});

test('tennis cards: the point comes from the match tracker (widget route) when the plain route has none', async () => {
  const odd = '975315002|1.31|1|1016|Vencedor do jogo [Match_Winner],975316091|3.44|2|1016|Vencedor do jogo [Match_Winner]';
  const lists = { live: [{ id: 70, sport_id: 5, league: 'ATP. Vienna', name: 'A - B', home_team: 'A', away_team: 'B', ...when(-3_600_000), odd, result: '0-0', current_minute: '' }], trackers: {} };
  const t = setupFeed(lists);
  await t.feed.syncLive();
  assert.deepEqual(await t.feed.readTennis(), { asked: 1, updated: 0 }); // the plain route: nothing
  t.feed.setTrackerState(async (ext) => (ext === '70' ? { tennis: { setScore: [0, 0], sets: [[3, 2]], point: '15-30' } } : null));
  assert.deepEqual(await t.feed.readTennis({ now: Date.now() + 11_000 }), { asked: 1, updated: 1 });
  assert.equal(JSON.parse(t.row(70).live_detail).point, '15-30');
});

test('each sport\'s live clock', () => {
  assert.equal(clockText('futebol', 67.4, '67:24'), "67'");
  // Basketball: the quarter and the time left in it (10-min quarters; 12 in the NBA), then overtime.
  assert.equal(clockText('basquetebol', 4.5, '04:30', 'Spain. ACB'), 'Q1 05:30');
  assert.equal(clockText('basquetebol', 25.75, '', 'Euroleague'), 'Q3 04:15');
  assert.equal(clockText('basquetebol', 30, '', 'NBA'), 'Q3 06:00');
  assert.equal(clockText('basquetebol', 41, '', 'Euroleague'), 'Prol. 04:00');
  // Ice hockey: the period and the time left, then overtime.
  assert.equal(clockText('hoquei', 27.5, ''), '2.º P 12:30');
  assert.equal(clockText('hoquei', 62, ''), 'Prol. 18:00');
  // Rugby: the minute. American football: the quarter and the time left (15-min quarters), then overtime.
  assert.equal(clockText('raguebi', 57.3, ''), "57'");
  assert.equal(clockText('futamericano', 21.75, ''), 'Q2 08:15');
  assert.equal(clockText('futamericano', 63, ''), 'Prol. 07:00');
  // Fights: the round and the time left in it (boxing 3 min, MMA 5 min).
  assert.equal(clockText('boxe', 7.5, ''), '3.º assalto 01:30');
  assert.equal(clockText('mma', 7.5, ''), '2.º assalto 02:30');
  // Set sports: the page shows the set, not a clock.
  assert.equal(clockText('tenismesa', 12, ''), null);
});

test('more sports: NFL, baseball, rugby, cricket, boxing, MMA and darts; the winner found by its name; video games out', async () => {
  const { extraPrices } = await import('../server/winhouse.js');
  const { leagueCountry } = await import('../server/countryleagues.js');
  const odd = (marketName, marketCode, selection, price, special = null) => ({ marketId: 4000 + marketName.length, marketName, marketCode, selection, price, special });
  const item = (sport_id, league) => normalizeItem({ id: 7, sport_id, league, name: 'Kansas City Chiefs - Buffalo Bills', game_date: '2026-10-05', game_time: '21:00:00' });
  assert.equal(item(16, 'USA. NFL').sport, 'futamericano');
  assert.deepEqual([3, 10, 12, 21, 22, 117].map((id) => item(id, 'L').sport), ['basebol', 'boxe', 'raguebi', 'criquete', 'dardos', 'mma']);
  // Video games stay out, whatever the sport.
  assert.ok(blockedGame({ sport_id: 1, league: 'Esoccer Battle - 8 mins' }));
  assert.ok(blockedGame({ sport_id: 16, league: 'Virtual NFL' }));
  assert.ok(blockedGame({ sport_id: 2, league: 'eBasketball H2H GG League' }));
  assert.ok(!blockedGame({ sport_id: 16, league: 'USA. NFL' }));
  // NFL: the two-way winner is ours (settled on the final score); the 1X2 is left out (home / away only), the rest go to the operator.
  const nfl = [odd('Winner (incl. overtime)', 'W_Incl_OT', '1', 1.6), odd('Winner (incl. overtime)', 'W_Incl_OT', '2', 2.3),
    odd('1x2', '1x2', '1', 1.7), odd('1x2', '1x2', 'x', 15), odd('1x2', '1x2', '2', 2.4),
    odd('1st Half - Winner', 'HT_W', '1', 1.7), odd('1st Half - Winner', 'HT_W', '2', 2.1), odd('Total', 'TG_O/U', 'over', 1.9, '45.5')];
  assert.deepEqual(pricesFor(nfl, 'futamericano'), { 'ml|1': 160, 'ml|2': 230 });
  const rest = Object.keys(extraPrices(nfl, { sport: 'futamericano' }));
  assert.ok(!rest.some((k) => /^x\|\d+~1x2~/.test(k)) && rest.some((k) => k.includes('1st Half')) && !rest.some((k) => k.includes('Winner (incl')));
  // Rugby and fights with a 1X2 only: its home and away are the winner, its draw is left out.
  const rugby = [odd('1x2', '1x2', '1', 1.5), odd('1x2', '1x2', 'x', 21), odd('1x2', '1x2', '2', 2.6)];
  assert.deepEqual(pricesFor(rugby, 'raguebi'), { 'ml|1': 150, 'ml|2': 260 });
  assert.deepEqual(extraPrices(rugby, { sport: 'raguebi' }), {});
  assert.deepEqual(pricesFor([odd('Fight Winner', '12', '1', 1.3), odd('Fight Winner', '12', '2', 3.4)], 'mma'), { 'ml|1': 130, 'ml|2': 340 });
  // End of a game: NFL and rugby by the clock; a tie, or a sport without a clock, goes to the operator.
  assert.deepEqual(finishVerdict({ sport: 'futamericano', wh_minute: 60, home_score: 27, away_score: 24 }), { home: 27, away: 24 });
  assert.ok(finishVerdict({ sport: 'futamericano', wh_minute: 60, home_score: 24, away_score: 24 }).review);
  assert.deepEqual(finishVerdict({ sport: 'raguebi', wh_minute: 80, home_score: 20, away_score: 20 }), { home: 20, away: 20 });
  assert.ok(finishVerdict({ sport: 'boxe', wh_minute: null, home_score: 1, away_score: 0 }).review);
  const start = '2026-10-25T20:00:00Z';
  assert.deepEqual(finishVerdict({ sport: 'basebol', start_time: start, home_score: 5, away_score: 3 }, Date.parse('2026-10-25T23:00:00Z')), { home: 5, away: 3 });
  assert.ok(finishVerdict({ sport: 'basebol', start_time: start, home_score: 5, away_score: 3 }, Date.parse('2026-10-25T21:00:00Z')).review); // too soon
  assert.ok(finishVerdict({ sport: 'basebol', start_time: start, home_score: 3, away_score: 3 }, Date.parse('2026-10-25T23:00:00Z')).review);
  // Their competitions under a country in the menu.
  assert.equal(leagueCountry('futamericano', 'USA. NFL'), 'United States');
  assert.equal(leagueCountry('basebol', 'MLB'), 'United States');
  assert.equal(leagueCountry('raguebi', 'France. Top 14'), 'France');
  assert.equal(leagueCountry('boxe', 'Boxing. Heavyweight'), 'World');
});

test('the winner named in Portuguese: "Resultado final 2 vias" is ours; a 1X2 only gives home / away', async () => {
  const { extraPrices } = await import('../server/winhouse.js');
  const odd = (marketId, marketName, selection, price) => ({ marketId, marketName, marketCode: null, selection, price, special: null });
  const cricket = [odd(1, 'Resultado final 2 vias', '1', 1.52), odd(1, 'Resultado final 2 vias', '2', 2.31),
    odd(2, 'Resultado do Jogo de Críquete (1x2)', '1', 1.52), odd(2, 'Resultado do Jogo de Críquete (1x2)', 'x', 30), odd(2, 'Resultado do Jogo de Críquete (1x2)', '2', 2.32)];
  assert.deepEqual(pricesFor(cricket, 'criquete'), { 'ml|1': 152, 'ml|2': 231 }); // the two-way's prices, not the 1X2's
  assert.deepEqual(pricesFor([...cricket].reverse(), 'criquete'), { 'ml|1': 152, 'ml|2': 231 });
  assert.deepEqual(extraPrices(cricket, { sport: 'criquete' }), {}); // the 1X2 (and its draw) not shown
  const rugby = [odd(3, 'Resultado do Jogo de Râguebi (1x2)', '1', 1.4), odd(3, 'Resultado do Jogo de Râguebi (1x2)', 'x', 20), odd(3, 'Resultado do Jogo de Râguebi (1x2)', '2', 3),
    odd(4, '1.ª parte - Resultado final', '1', 1.5), odd(4, '1.ª parte - Resultado final', '2', 2.5)];
  assert.deepEqual(pricesFor(rugby, 'raguebi'), { 'ml|1': 140, 'ml|2': 300 });
  // Baseball's winner "(incl. entradas extra)" is the whole match.
  assert.deepEqual(pricesFor([odd(6, 'Vencedor (incl. entradas extra)', '1', 1.7), odd(6, 'Vencedor (incl. entradas extra)', '2', 2.1)], 'basebol'), { 'ml|1': 170, 'ml|2': 210 });
  assert.deepEqual(pricesFor([odd(5, 'Vencedor do combate', '1', 1.3), odd(5, 'Vencedor do combate', '2', 3.5)], 'boxe'), { 'ml|1': 130, 'ml|2': 350 });
});

test('catalogue: the winner of the named-winner sports counts as settled automatically', async () => {
  const { namedWinnerMarket } = await import('../server/winhouse.js');
  assert.ok(namedWinnerMarket('futamericano', { name: 'Resultado final 2 vias (Prolongamento)' }));
  assert.ok(!namedWinnerMarket('futamericano', { name: 'Total de Pontos (Prolongamento)' }));
  assert.ok(namedWinnerMarket('mma', { name: '1x2', code: '1X2' }));
  assert.ok(namedWinnerMarket('criquete', { name: 'Resultado do Jogo de Críquete (1x2)' })); // its home / away
  assert.ok(!namedWinnerMarket('futebol', { name: '1x2' })); // football's go by id
});

test('corners and cards: decided in play settle at once (a lost leg loses the ticket); the rest from the tracker\'s final counts', async () => {
  const lists = { live: [football(70, 60, '1-0', ODD)], trackers: { 70: { status: 'inprogress', period: '2', home_score: 1, away_score: 0, corner: [6, 4], yelc: [1, 1] } } };
  const t = setupFeed(lists);
  await t.feed.syncLive();
  const ev = t.row(70).id;
  const add = (code) => t.db.prepare("INSERT INTO selections (event_id, market, code, odds_x100, active) VALUES (?, 'x', ?, 180, 1)").run(ev, code);
  ['1300017~Cantos · Total~Menos de (9.5)', '1300017~Corners · Total~Mais de (8.5)', '1500017~Cartões Amarelos · Total~Mais de (4.5)', '1500017~Cartões Amarelos · Total~Menos de (4.5)'].forEach(add);
  const underCorners = t.bet(70, 'x', '1300017~Cantos · Total~Menos de (9.5)');
  const overCorners = t.bet(70, 'x', '1300017~Corners · Total~Mais de (8.5)');
  const overCards = t.bet(70, 'x', '1500017~Cartões Amarelos · Total~Mais de (4.5)');
  const underCards = t.bet(70, 'x', '1500017~Cartões Amarelos · Total~Menos de (4.5)');
  // A tracker with another score (another game) settles nothing.
  lists.trackers[70].home_score = 3;
  await t.feed.readCards();
  assert.equal(t.betStatus(underCorners), 'open');
  lists.trackers[70].home_score = 1;
  await t.feed.readCards({ now: Date.now() + 61_000 });
  // 10 corners at the 60th minute: the under is lost now, the over (English name) won now; cards still open.
  assert.deepEqual([t.betStatus(underCorners), t.betStatus(overCorners), t.betStatus(overCards), t.betStatus(underCards)], ['lost', 'won', 'open', 'open']);
  // The match leaves the list and is settled on its last score; the tracker had no final word yet.
  lists.live = [football(70, 90.5, '1-0', ODD)];
  await t.feed.syncLive();
  lists.live = [];
  lists.trackers = {};
  await t.feed.syncLive();
  await t.feed.syncLive();
  assert.equal(t.row(70).status, 'finished');
  assert.deepEqual([t.betStatus(overCards), t.betStatus(underCards)], ['open', 'open']);
  // Then the tracker says it is over: its final counts (3 yellow cards) settle the cards legs, the over lost.
  lists.trackers[70] = { status: 'Ended', home_score: 1, away_score: 0, corner: [7, 4], yelc: [2, 1] };
  assert.deepEqual(await t.feed.finalStats(), { asked: 1, settled: 1 });
  assert.deepEqual([t.betStatus(overCards), t.betStatus(underCards)], ['lost', 'won']);
  assert.deepEqual(await t.feed.finalStats({ now: Date.now() + 200_000 }), { asked: 0, settled: 0 }); // nothing left
});

test('a game left out is noted with its league and why (admin → Ligas recusadas)', async () => {
  const { normalizeItem, skippedLeagues, footballLeagues } = await import('../server/winhouse.js');
  const ev = { id: 7, sport_id: 1, league: 'Argentina. Torneo Raro. Fecha 5', name: 'Boca - River', home_team: 'Boca', away_team: 'River', game_date: '2030-01-01', game_time: '20:00' };
  assert.equal(normalizeItem(ev, { block: { leagues: footballLeagues('') } }), null);
  const row = skippedLeagues('argentina').find((x) => x.league === ev.league);
  assert.deepEqual([row.sport, row.reason, row.games, row.example], ['futebol', 'liga fora da lista', 1, 'Boca - River']);
  assert.equal(skippedLeagues('paraguay').some((x) => x.league === ev.league), false);
});

test('clubs called "Juniors" or "Academia" are not youth teams; youth competitions and U20 teams still are', async () => {
  const { blockReason, footballLeagues } = await import('../server/winhouse.js');
  const why = (league, home, away) => blockReason({ sport_id: 1, league, name: `${home} - ${away}`, home_team: home, away_team: away }, { leagues: footballLeagues('') });
  assert.equal(why('Argentina. Primera Division', 'Atletico Tucuman', 'Argentinos Juniors'), null);
  assert.equal(why('Copa Argentina', 'Club Atletico Banfield', 'Boca Juniors'), null);
  assert.equal(why('Argentina. Primera B Nacional', 'Chacarita Juniors', 'Nueva Chicago'), null);
  assert.equal(why('Colombia. Categoria Primera A', 'Junior', 'Millonarios'), null);
  assert.equal(why('Argentina. Primera Division', 'Boca Juniors U20', 'River Plate U20'), 'formação');
  assert.equal(blockReason({ sport_id: 1, league: 'Argentina. Juniors League', name: 'A - B', home_team: 'A', away_team: 'B' }), 'formação');
});

test('the live clock is never ahead of the time since the kick-off shown', async () => {
  const { cappedMinutes, cappedClock, minutesSince } = await import('../server/winhouse.js');
  const start = '2026-11-04T17:45:00.000Z', at = Date.parse('2026-11-04T17:49:30.000Z');
  assert.equal(Math.round(minutesSince(start, at) * 10) / 10, 4.5);
  // WinHouse counted from 17:33: 16' at 17:49 → 4' (the game started at 17:45)
  assert.equal(Math.floor(cappedMinutes('futebol', 16.2, start, at)), 4);
  assert.equal(cappedClock('futebol', "16'", start, at), "4'");
  // a clock behind the time since kick-off (half time, a late kick-off) stays
  assert.equal(cappedMinutes('futebol', 3, start, at), 3);
  assert.equal(cappedClock('futebol', "3'", start, at), "3'");
  assert.equal(cappedClock('futebol', "45+2'", start, Date.parse('2026-11-04T18:35:00Z')), "45+2'");
  assert.equal(cappedClock('futebol', 'Intervalo', start, at), 'Intervalo');
  // not before kick-off (a listed time that slipped), sports without a running clock, no kick-off
  assert.equal(cappedMinutes('futebol', 16, start, Date.parse('2026-11-04T17:40:00Z')), 16);
  assert.equal(cappedClock('tenis', '1.º set', start, at), '1.º set');
  assert.equal(cappedMinutes('basquetebol', 16, start, at), 16);
  assert.equal(cappedClock('futebol', "16'", null, at), "16'");
});

test('one game listed twice: a team name written longer in one listing still matches', () => {
  assert.ok(sameGame({ home: 'Lugano', away: 'Zalgiris' }, { home: 'Lugano', away: 'Zalgiris Kaunas' }));
  assert.ok(sameGame({ home: 'Panathinaikos', away: 'CSKA Sofia' }, { home: 'Panathinaikós', away: 'CSKA 1948 Sofia' }));
  assert.ok(sameGame({ home: 'Riga', away: 'Jablonec' }, { home: 'Riga FC', away: 'Jablonec' }));
  assert.ok(!sameGame({ home: 'Riga FC', away: 'Jablonec' }, { home: 'Riga FC', away: 'Pafos' }));
  assert.ok(!sameGame({ home: 'Lugano', away: 'Zalgiris' }, { home: 'Lugano B', away: 'Zalgiris Kaunas' })); // one team must be the same
  assert.ok(!sameGame({ home: 'Twente', away: 'FC' }, { home: 'Twente', away: 'FC Pafos' })); // too short to say
});

test('a level game stopped in extra time is in its penalty shootout: "Pénaltis", held until decided', async () => {
  const { inShootout, listedButOver, SHOOTOUT_HOLD_MS } = await import('../server/winhouse.js');
  const now = Date.parse('2026-12-09T12:38:00Z');
  const ev = { sport: 'futebol', competition: 'Japan. Emperors Cup', minutes: 113, homeScore: 1, awayScore: 1 };
  const since = (min) => ({ minute: 113, since: now - min * 60_000 });
  assert.equal(inShootout(ev, since(1), now), false); // a short stop (the break between the halves of extra time)
  assert.equal(inShootout(ev, since(5), now), true);
  assert.equal(inShootout({ ...ev, minutes: 120 }, { minute: 120, since: now - 90_000 }, now), true); // 120': after a minute
  assert.equal(inShootout({ ...ev, homeScore: 2 }, since(10), now), false); // not level: no shootout
  assert.equal(inShootout({ ...ev, minutes: 88 }, { minute: 88, since: now - 600_000 }, now), false); // normal time
  assert.equal(inShootout({ ...ev, sport: 'andebol' }, since(10), now), false);
  // Not declared over while the shootout lasts (a stopped clock otherwise ends it after 10 minutes)…
  assert.equal(listedButOver(ev, { clock: since(15), now }), null);
  // …only once the hold is over.
  assert.match(listedButOver(ev, { clock: { minute: 113, since: now - SHOOTOUT_HOLD_MS - 60_000 }, now }), /relógio parado/);
});
