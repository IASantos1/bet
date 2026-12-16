import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, nowIso, setSetting } from '../server/db.js';
import { mapMarket, statusOf, clockOf, scoresOf, competitionOf, wanted, wantedWhy, leagueBlock, createBetbyFeed, primarySource, specialMarket, tennisOf, currentPeriod, currentHalf, periodOfName, periodOver, sportSlug } from '../server/betbyfeed.js';
import { createBetby } from '../server/betby.js';

// A database with BETBY as the main source (the importer is idle otherwise).
const bbDb = () => { const d = openDb(':memory:'); setSetting(d, 'feed.primary', 'betby'); return d; };
import { settleEvent } from '../server/betting.js';

// The dictionary and games as BETBY sent them (admin → "Amostra de jogos BETBY").
const NOW = 1796833530000;
const dict = {
  sports: { 1: { name: 'Soccer' }, 2: { name: 'Basketball' }, 5: { name: 'Tennis' } },
  categories: { C1: { name: 'England' }, C2: { name: 'International Clubs' }, C3: { name: 'ITF Women' } },
  tournaments: { T1: { name: 'Premier League' }, T2: { name: 'UEFA Champions League' }, T3: { name: 'ESB Serie A (2x4 min)' }, T4: { name: 'Hamburg' } },
};
const liverpool = {
  id: '2742119149818920985',
  desc: { scheduled: 1796828400, type: 'match', sport: '1', category: 'C2', tournament: 'T2', competitors: [{ id: '66774', name: 'Liverpool LFC' }, { id: '3002', name: 'FC Porto' }] },
  state: { status: 1, match_status: 7, clock: { match_time: '63:53', stopped: false, timestamp: 1796833524923 } },
  score: { home_score: '2', away_score: '1', statistics: { yellow_cards: { home: 2, away: 1 }, red_cards: { home: 0, away: 0 }, corners: { home: 1, away: 5 } },
    period_scores: [{ match_status_code: 6, number: 1, home_score: 1, away_score: 1 }, { match_status_code: 7, number: 2, home_score: 1, away_score: 0 }] },
  markets: {
    1: { '': { 1: { k: '1.30' }, 2: { k: '5.2' }, 3: { k: '9.0' } } },
    10: { '': { 9: { k: '1.05' }, 10: { k: '1.12' }, 11: { k: '3.1' } } },
    16: { 'hcp=-2.5': { 1714: { k: '9.5' }, 1715: { k: '1.02' } }, 'hcp=0.75': { 1714: { k: '1.2' }, 1715: { k: '3.9' } }, 'hcp=1': { 1714: { k: '1.01' }, 1715: { k: '12' } } },
    18: { 'total=4.5': { 12: { k: '2.5' }, 13: { k: '1.47' } }, 'total=2.75': { 12: { k: '1.1' }, 13: { k: '6' } } },
    29: { '': { 74: { k: '1.8' }, 76: { k: '1.9', b: 1 } } },
  },
  updatedAt: 1,
};

test('BETBY markets → ours: 1X2, double chance, totals and handicaps on whole / half lines, both score', () => {
  const m = (id, v, o) => mapMarket(id, v, o).map((x) => `${x.market}:${x.code}`);
  assert.deepEqual(m('1', '', liverpool.markets[1]['']), ['1x2:1', '1x2:X', '1x2:2']);
  assert.deepEqual(m('10', '', liverpool.markets[10]['']), ['dc:1X', 'dc:12', 'dc:X2']);
  assert.deepEqual(m('18', 'total=4.5', liverpool.markets[18]['total=4.5']), ['ou:O4.5', 'ou:U4.5']);
  assert.deepEqual(m('18', 'total=2.75', {}), []); // a quarter line: left out
  assert.deepEqual(m('16', 'hcp=-2.5', liverpool.markets[16]['hcp=-2.5']), ['hcp:1-2.5', 'hcp:2+2.5']);
  assert.deepEqual(m('16', 'hcp=1', liverpool.markets[16]['hcp=1']), ['hcp:1+1', 'hcp:2-1']);
  assert.deepEqual(m('16', 'hcp=0.75', liverpool.markets[16]['hcp=0.75']), []);
  assert.deepEqual(m('29', '', liverpool.markets[29]['']), ['btts:Y', 'btts:N']);
  assert.deepEqual(m('186', '', { 4: { k: '1.5' }, 5: { k: '2.5' } }), ['ml:1', 'ml:2']);
  assert.deepEqual(m('202', 'setnr=2', { 4: { k: '1.5' }, 5: { k: '2.5' } }), ['pw:2:1', 'pw:2:2']);
  assert.deepEqual(m('314', 'total=2.5', { 12: { k: '2' }, 13: { k: '1.7' } }), ['ou:O2.5', 'ou:U2.5']);
});

test('status, clock and scores from the state', () => {
  assert.equal(statusOf({ status: 0 }), 'scheduled');
  assert.equal(statusOf({ status: 1 }), 'live');
  assert.equal(statusOf({ status: 3 }), 'ended');
  assert.equal(statusOf({ status: 5 }), 'cancelled');
  assert.equal(clockOf('futebol', liverpool.state, NOW), "63'");
  assert.equal(clockOf('futebol', { match_status: 6, clock: { match_time: '47:10', stopped: true } }), "45+2'");
  assert.equal(clockOf('futebol', { match_status: 31 }), 'Intervalo');
  assert.equal(clockOf('futebol', { match_status: 50 }), 'Pénaltis');
  assert.equal(clockOf('futebol', { match_status: 42, clock: { match_time: '113:00', stopped: true } }), "Prol. 113'");
  const sc = scoresOf('futebol', liverpool.score, liverpool.state);
  assert.deepEqual([sc.home, sc.away, sc.reg], [2, 1, null]);
  assert.deepEqual(sc.periods, [[1, 1], [1, 0]]);
  assert.deepEqual(sc.stats, { corners: [1, 5], yellow: [2, 1], final: false });
  // After extra time and penalties: the regulation score is the two halves.
  const aet = scoresOf('futebol', { home_score: '2', away_score: '2', period_scores: [
    { match_status_code: 6, number: 1, home_score: 1, away_score: 0 }, { match_status_code: 7, number: 2, home_score: 0, away_score: 1 },
    { match_status_code: 41, number: 3, home_score: 1, away_score: 0 }, { match_status_code: 42, number: 4, home_score: 0, away_score: 1 },
    { match_status_code: 50, number: 5, home_score: 4, away_score: 3 }] }, { status: 3, match_status: 120 });
  assert.deepEqual(aet.reg, [1, 1]);
  assert.deepEqual(aet.periods, [[1, 0], [0, 1]]);
});

test('which games come in: real matches only, named "Country. League"', () => {
  assert.equal(competitionOf(dict, { category: 'C1', tournament: 'T1' }), 'England. Premier League');
  const pt = { categories: { P: { name: 'Portugal' } }, tournaments: { L2: { name: 'Liga Portugal 2' }, PC: { name: 'Portugal Cup' } } };
  assert.equal(competitionOf(pt, { category: 'P', tournament: 'L2' }), 'Portugal. Liga Portugal 2');
  assert.equal(competitionOf(pt, { category: 'P', tournament: 'PC' }), 'Portugal Cup');
  assert.equal(competitionOf(dict, { category: 'C2', tournament: 'T2' }), 'UEFA Champions League');
  assert.deepEqual(wanted(liverpool, dict, NOW), { sport: 'futebol', competition: 'UEFA Champions League', home: 'Liverpool LFC', away: 'FC Porto', start: new Date(1796828400000).toISOString() });
  assert.equal(wanted({ ...liverpool, desc: { ...liverpool.desc, virtual: true } }, dict, NOW), null);
  assert.equal(wanted({ ...liverpool, desc: { ...liverpool.desc, tournament: 'T3' } }, dict, NOW), null); // e-sports
  assert.equal(wanted({ ...liverpool, desc: { ...liverpool.desc, competitors: [{ name: "Indiana '98 (Jackson) (E)" }, { name: 'LA (E)' }] } }, dict, NOW), null);
  // A competition winner (not a match) comes in as one event with no away side, named after the competition.
  const out = wanted({ ...liverpool, desc: { ...liverpool.desc, type: 'outright', competitors: [] } }, dict, NOW);
  assert.deepEqual([out.sport, out.competition, out.home, out.away, out.outright], ['futebol', 'UEFA Champions League', 'UEFA Champions League', '', true]);
  assert.equal(wanted({ ...liverpool, desc: { ...liverpool.desc, type: 'outright', name: 'Vencedor 2026/27' } }, dict, NOW).home, 'Vencedor 2026/27');
  assert.equal(wanted({ ...liverpool, desc: { ...liverpool.desc, sport: '999' } }, dict, NOW), null);
  assert.equal(wanted({ ...liverpool, state: { status: 0 }, desc: { ...liverpool.desc, scheduled: NOW / 1000 + 181 * 86400 } }, dict, NOW), null); // too far ahead (180 days)
});

function fakeBetby(events) {
  return { on: true, dict, stores: { live: new Map(events.filter((e) => e.state.status !== 0).map((e) => [e.id, e])), prematch: new Map(events.filter((e) => e.state.status === 0).map((e) => [e.id, e])) } };
}

test('the importer writes the games and their prices, closes blocked prices, settles a finished game', () => {
  const db = bbDb();
  let t = NOW;
  const betby = fakeBetby([structuredClone(liverpool)]);
  const feed = createBetbyFeed(db, { betby, now: () => t });
  feed.sync();
  const ev = db.prepare("SELECT * FROM events WHERE source = 'betby'").get();
  assert.equal(ev.home, 'Liverpool LFC');
  assert.equal(ev.status, 'live');
  assert.equal(ev.clock, "63'");
  assert.equal(ev.home_score, 2);
  assert.ok(ev.live_odds_at);
  const sels = Object.fromEntries(db.prepare('SELECT market, code, odds_x100, active FROM selections WHERE event_id = ?').all(ev.id).map((s) => [`${s.market}:${s.code}`, [s.odds_x100, s.active]]));
  assert.deepEqual(sels['1x2:1'], [130, 1]);
  assert.deepEqual(sels['ou:O4.5'], [250, 1]);
  assert.deepEqual(sels['btts:N'], [190, 0]); // blocked
  assert.equal(sels['ou:O2.75'], undefined);
  // A bet on Liverpool, then the game ends 2-1 and BETBY confirms: finished and settled.
  const uid = Number(db.prepare("INSERT INTO users (email, name, birthdate, password_hash, balance_cents, created_at) VALUES ('b@x.pt','B','1990-01-01','x',0,?)").run(nowIso()).lastInsertRowid);
  const sel = db.prepare("SELECT id FROM selections WHERE event_id = ? AND market = '1x2' AND code = '1'").get(ev.id).id;
  const bet = Number(db.prepare("INSERT INTO bets (user_id, type, stake_cents, total_odds, potential_cents, created_at, real_stake_cents) VALUES (?, 'single', 1000, 1.3, 1300, ?, 1000)").run(uid, nowIso()).lastInsertRowid);
  db.prepare("INSERT INTO bet_legs (bet_id, event_id, selection_id, market, code, odds_x100) VALUES (?, ?, ?, '1x2', '1', 130)").run(bet, ev.id, sel);
  const g = betby.stores.live.get(liverpool.id);
  g.state = { status: 3, match_status: 100 }; g.updatedAt = 2;
  t += 60_000; feed.sync();
  assert.equal(db.prepare('SELECT status FROM events WHERE id = ?').get(ev.id).status, 'live'); // ended: waits for BETBY's confirmation
  g.state = { status: 4, match_status: 100 }; g.updatedAt = 3;
  t += 60_000; feed.sync();
  const done = db.prepare('SELECT status, home_score, away_score, clock FROM events WHERE id = ?').get(ev.id);
  assert.deepEqual([done.status, done.home_score, done.away_score, done.clock], ['finished', 2, 1, 'Final']);
  settleEvent(db, ev.id);
  assert.equal(db.prepare('SELECT status FROM bets WHERE id = ?').get(bet).status, 'won');
  assert.equal(db.prepare('SELECT balance_cents FROM users WHERE id = ?').get(uid).balance_cents, 1300);
});

test('the main source: BETBY games are listed only when BETBY is the main source (and WinHouse then hidden)', async () => {
  const { createApp } = await import('../server/app.js');
  const db = openDb(':memory:');
  const feed = createBetbyFeed(db, { betby: fakeBetby([structuredClone(liverpool)]), now: () => NOW });
  feed.sync({ force: true });
  const ts = nowIso();
  const wh = Number(db.prepare(`INSERT INTO events (sport, competition, home, away, start_time, status, source, external_id, created_at, updated_at)
    VALUES ('futebol', 'Liga', 'Benfica', 'Braga', ?, 'scheduled', 'winhouse', 'w1', ?, ?)`).run(new Date(Date.now() + 3600_000).toISOString(), ts, ts).lastInsertRowid);
  db.prepare("INSERT INTO selections (event_id, market, code, odds_x100) VALUES (?, '1x2', '1', 200)").run(wh);
  const tn = Number(db.prepare(`INSERT INTO events (sport, competition, home, away, start_time, status, source, external_id, created_at, updated_at)
    VALUES ('tenis', 'ATP', 'Sinner', 'Alcaraz', ?, 'scheduled', 'bzzoiro-tennis', 't1', ?, ?)`).run(new Date(Date.now() + 3600_000).toISOString(), ts, ts).lastInsertRowid);
  db.prepare("INSERT INTO selections (event_id, market, code, odds_x100) VALUES (?, 'ml', '1', 200)").run(tn);
  const server = createApp(db, { betbyFeed: feed }).listen(0);
  await new Promise((r) => server.once('listening', r));
  const get = async () => (await (await fetch(`http://127.0.0.1:${server.address().port}/api/events`)).json()).events.map((e) => e.home);
  try {
    assert.equal(primarySource(db), 'winhouse');
    let names = await get();
    assert.ok(names.includes('Benfica') && !names.includes('Liverpool LFC'));
    setSetting(db, 'feed.primary', 'betby');
    await new Promise((r) => setTimeout(r, 50));
    names = await get();
    assert.ok(names.includes('Liverpool LFC') && !names.includes('Benfica') && !names.includes('Sinner'), JSON.stringify(names));
  } finally { server.close(); }
});

// A collector with the catalog loaded (no network): names markets the way BETBY's catalog does.
function namedCollector() {
  const c = createBetby({ collect: true, brandId: 'b1', tracker: 'https://demoapi.betby.com', locale: 'en-gb' }, { fetchImpl: async () => { throw new Error('offline'); } });
  c._internal.setCatalog({ at: Date.now(), markets: new Map([
    ['166', { id: '166', name: 'Total de cantos', market_type: 'Corners', variants: { 'total=9.5': [{ outcomes: [{ id: '12', name: 'mais de {total}' }, { id: '13', name: 'menos de {total}' }] }] } }],
    ['245', { id: '245', name: '{!setnr} set - vencedor', market_type: 'Sets', variants: { x: [{ outcomes: [{ id: '4', name: '{$competitor1}' }, { id: '5', name: '{$competitor2}' }] }] } }],
    ['40', { id: '40', name: 'Marcador a qualquer momento', market_type: 'PlayerProps', variants: { x: [{ outcomes: [{ id: 'p1', name: 'Salah' }] }] } }],
  ]) });
  return c;
}

test('every other BETBY market comes in as "Mais mercados", named from the catalog', () => {
  const c = namedCollector();
  const ev = { id: 'e1', desc: liverpool.desc };
  const corners = specialMarket('166', 'total=9.5', { 12: { k: '1.9' }, 13: { k: '1.8' } }, c.namedMarket(ev, '166', 'total=9.5'), 'futebol');
  assert.deepEqual(corners.map((x) => x.code), ['166~Total de cantos~mais de 9.5', '166~Total de cantos~menos de 9.5']);
  const set = specialMarket('245', 'setnr=2', { 4: { k: '1.5' } }, c.namedMarket(ev, '245', 'setnr=2'), 'tenis');
  assert.deepEqual(set.map((x) => x.code), ['245~2.º set - vencedor~Liverpool LFC']);
  // Mapped to our own codes, unknown to the catalog, or a football scorer market we settle: not here.
  assert.deepEqual(specialMarket('1', '', { 1: { k: '2' } }, c.namedMarket(ev, '1', ''), 'futebol'), []);
  assert.deepEqual(specialMarket('999', '', { 1: { k: '2' } }, c.namedMarket(ev, '999', ''), 'futebol'), []);
  assert.deepEqual(specialMarket('40', '', { p1: { k: '3' } }, c.namedMarket(ev, '40', ''), 'futebol'), []);
});

test('full markets: fetched per game, written as "Mais mercados", only the prices that moved', async () => {
  const db = bbDb();
  setSetting(db, 'feed.primary', 'betby');
  const c = namedCollector();
  for (const k of Object.keys(dict)) Object.assign(c.dict[k], dict[k]);
  const game = structuredClone(liverpool);
  c.stores.live.set(game.id, game);
  let asked = 0;
  c.fetchEventMarkets = async () => { asked += 1; return { 166: { 'total=9.5': { 12: { k: '1.9' }, 13: { k: '1.8' } } } }; };
  c.fetchEventDescriptions = async () => null;
  const feed = createBetbyFeed(db, { betby: c, now: () => NOW });
  feed.sync();
  assert.equal(await feed.enrich(), 1);
  feed.sync();
  const ev = db.prepare("SELECT id FROM events WHERE source = 'betby'").get();
  const x = db.prepare("SELECT code, odds_x100, active FROM selections WHERE event_id = ? AND market = 'x'").all(ev.id);
  assert.deepEqual(x.map((s) => s.code).sort(), ['166~Total de cantos~mais de 9.5', '166~Total de cantos~menos de 9.5']);
  assert.ok(x.every((s) => s.active === 1));
  assert.equal(await feed.enrich(), 0); // fresh: not asked again this minute
  assert.equal(asked, 1);
});

test('tennis in play: sets, point and server for the scoreboard', () => {
  assert.deepEqual(tennisOf({ home_score: '1', away_score: '0', home_gamescore: '30', away_gamescore: '50', current_server: 2,
    period_scores: [{ number: 2, home_score: 2, away_score: 3 }, { number: 1, home_score: 6, away_score: 4 }] }),
  { set: 2, sets: [[6, 4], [2, 3]], point: '30-A', server: 'away' });
  assert.equal(tennisOf({}), null);
});

test('the side feed gives each live game its mini-field (BETBY tracker page)', () => {
  const c = namedCollector();
  c.stores.live.set('e1', { id: 'e1', desc: { sport: '2' } });
  c._internal.applySide({ items: [[['e1', 'widget'], [{ id: 'cns', type: 'iframe' }, { id: 'statscore', type: 'scoreboard', event_id: 6123456 }]]] });
  const url = c.trackerFor('e1');
  assert.ok(url.startsWith('https://demoapi.betby.com/tracker.html?providers='));
  assert.deepEqual(JSON.parse(decodeURIComponent(url.split('providers=')[1])), { id: 'statscore', sportId: '2', lang: 'en-gb', liveEvent: true, eventId: 6123456 });
  assert.equal(c.trackerFor('e2'), null);
  c._internal.applySide({ items: [[['e1', 'widget'], null]] });
  assert.equal(c.trackerFor('e1'), null);
});

test('mini-field report per sport: which live games have one and what the others carry', () => {
  const c = namedCollector();
  c.dict.sports['5'] = { name: 'Tennis' };
  c.stores.live.set('t1', { id: 't1', desc: { type: 'match', sport: '5' }, state: { status: 1 } });
  c.stores.live.set('t2', { id: 't2', desc: { type: 'match', sport: '5' }, state: { status: 1 } });
  c.stores.live.set('t3', { id: 't3', desc: { type: 'match', sport: '5' }, state: { status: 1 } });
  c._internal.applySide({ items: [
    [['t1', 'widget'], [{ id: 'oddin', event_id: 'od:match:991' }]],
    [['t2', 'widget'], [{ id: 'cns', type: 'iframe' }]],
  ] });
  assert.deepEqual(JSON.parse(decodeURIComponent(c.trackerFor('t1').split('providers=')[1])).eventId, 'od:match:991');
  const r = c.trackerReport().bySport.Tennis;
  assert.deepEqual([r.live, r.withTracker, r.noWidgets, r.otherKinds], [3, 1, 1, { 'cns/iframe': 1 }]);
});

test('a widget sent as a ready page (Betgenius cricket) is embedded as it is, only from the providers', () => {
  const c = namedCollector();
  c.stores.live.set('k1', { id: 'k1', desc: { type: 'match', sport: '21' }, state: { status: 1 } });
  c.stores.live.set('k2', { id: 'k2', desc: { type: 'match', sport: '21' }, state: { status: 1 } });
  const page = 'https://gsm-widgets.betstream.betgenius.com/3pwidgets/3pcricket?productName=betby2&fixtureId=14786780';
  c._internal.applySide({ items: [
    [['k1', 'widget'], [{ id: 'betgenius', type: 'scoreboard', url: page }]],
    [['k2', 'widget'], [{ id: 'x', type: 'scoreboard', url: 'https://evil.example/w' }]],
  ] });
  assert.equal(c.trackerFor('k1'), page);
  assert.equal(c.trackerFor('k2'), null);
});

test('the same league rules as WinHouse: big leagues and ATP / WTA / Challenger in, ITF and small leagues out', async () => {
  const { leagueBlock } = await import('../server/betbyfeed.js');
  const block = leagueBlock({});
  const d = {
    sports: dict.sports,
    categories: { E: { name: 'England' }, I: { name: 'Indonesia' }, A: { name: 'ATP' }, W: { name: 'ITF Women' }, U: { name: 'USA' }, K: { name: 'Kenya' } },
    tournaments: { PL: { name: 'Premier League' }, L3: { name: 'Liga 3' }, H: { name: 'Hamburg, Germany' }, M: { name: 'W15 Monastir' }, NBA: { name: 'NBA' }, KB: { name: 'Premier League' } },
  };
  const game = (sport, category, tournament) => ({ ...liverpool, desc: { ...liverpool.desc, sport, category, tournament, competitors: [{ name: 'Home FC' }, { name: 'Away FC' }] } });
  const ok = (ev) => !!wanted(ev, d, NOW, block);
  assert.equal(ok(game('1', 'E', 'PL')), true);
  assert.equal(ok(game('1', 'I', 'L3')), false); // Indonesia's third tier
  assert.equal(ok(game('5', 'A', 'H')), true);
  assert.equal(ok(game('5', 'W', 'M')), false); // ITF
  assert.equal(ok(game('2', 'U', 'NBA')), true);
  assert.equal(ok(game('2', 'K', 'KB')), false); // a country basketball is not covered in
});

test('tennis games markets settle as ours; unnamed outcomes are found in any group or read from their id', async () => {
  const { gamesMarket } = await import('../server/betbyfeed.js');
  const named = (name, template = name) => ({ name, template, outcome: () => null });
  const ou = { 12: { k: '1.8' }, 13: { k: '1.9' } };
  const m = (nm, v) => (gamesMarket('189', v, ou, nm) || []).map((x) => `${x.market}:${x.code}`);
  assert.deepEqual(m(named('Total de jogos'), 'total=22.5'), ['gou:O22.5', 'gou:U22.5']);
  assert.deepEqual(m(named('1.º set - total de jogos', '{!setnr} set - total de jogos'), 'setnr=1|total=9.5'), ['pou:1:O9.5', 'pou:1:U9.5']);
  assert.deepEqual(m(named('Total de jogos'), 'total=22'), []); // a whole line: left to "Mais mercados"
  assert.deepEqual(m(named('Rafael Nadal total de jogos', '{$competitor1} total de jogos'), 'total=11.5'), []); // one player's games
  assert.deepEqual(m(named('Total de jogos par/ímpar'), ''), []);
  assert.deepEqual((gamesMarket('187', 'hcp=-3.5', { 1714: { k: '1.8' }, 1715: { k: '1.9' } }, named('Handicap de jogos')) || []).map((x) => x.code), ['1-3.5', '2+3.5']);

  const c = namedCollector();
  c._internal.setCatalog({ at: Date.now(), markets: new Map([['199', { id: '199', name: 'Resultado exato', variants: {
    'sr:correct_score:bestof:3': [{ outcomes: [{ id: 'sr:correct_score:2:0', name: '2:0' }] }], other: [{ outcomes: [{ id: '7', name: 'Outro' }] }] } }]]) });
  const nm = c.namedMarket({ id: 'e1', desc: liverpool.desc }, '199', 'variant=sr:correct_score:bestof:3');
  assert.equal(nm.outcome('sr:correct_score:2:0'), '2:0');
  assert.equal(nm.outcome('7'), 'Outro'); // from another group of the market
  assert.equal(nm.outcome('sr:correct_score:2:1'), '2:1'); // not named anywhere: its value from the id
});

test('a game in play gone from the feeds leaves the board; finished when BETBY had said it ended', () => {
  const db = bbDb();
  const t = NOW;
  const a = structuredClone(liverpool);
  const b = { ...structuredClone(liverpool), id: 'b2', desc: { ...liverpool.desc, competitors: [{ name: 'Arsenal' }, { name: 'Chelsea' }] } };
  const betby = fakeBetby([a, b]);
  const feed = createBetbyFeed(db, { betby, now: () => t });
  feed.sync();
  // b: ended (match status 100) while still "in play", then both vanish from the feed.
  b.state = { status: 1, match_status: 100 }; b.updatedAt = 5;
  feed.sync();
  betby.stores.live.clear();
  feed.sync();
  const row = (ext) => db.prepare("SELECT status, wh_missing_since FROM events WHERE source = 'betby' AND external_id = ?").get(ext);
  assert.equal(row(b.id).status, 'finished');
  assert.equal(row(a.id).status, 'live');
  assert.ok(row(a.id).wh_missing_since);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM selections s JOIN events e ON e.id = s.event_id WHERE e.external_id = ? AND s.active = 1").get(a.id).n, 0);
});

test('BETBY markets settled by their Betradar ids (the BET62APOSTASESPORTIVAS rules)', async () => {
  const { betbyDecide, betbyResult } = await import('../server/betbysettle.js');
  const ev = { sport: 'futebol', status: 'finished', home_score: 3, away_score: 1, period_scores: JSON.stringify([[1, 0], [2, 1]]) };
  const r = betbyResult(ev);
  const d = (marketId, variant, outcomeId, extra = {}) => betbyDecide({ marketId, variant, outcomeId, ...extra }, r);
  assert.equal(d('68', 'total=0.5', '12'), 'won');    // 1st half over 0.5 (1-0)
  assert.equal(d('69', 'total=1.5', '13'), 'won');    // home 1st half under 1.5
  assert.equal(d('90', 'total=2.5', '13'), 'lost');   // 2nd half: 3 goals
  assert.equal(d('19', 'total=2.5', '12'), 'won');    // home total 3
  assert.equal(d('20', 'total=1', '13'), 'void');     // away total 1, whole line
  assert.equal(d('20', 'total=1.25', '13'), null);    // quarter line: the operator
  assert.equal(d('60', '', '1'), 'won');              // 1st half 1X2: home
  assert.equal(d('83', '', '1'), 'won');              // 2nd half 2-1
  assert.equal(d('14', 'hcp=0:2', '1713'), 'lost');   // European handicap: 3-3 → draw (1712)
  assert.equal(d('14', 'hcp=0:2', '1712'), 'won');
  assert.equal(d('999', '', '1', { group: 'Resultado exato', label: '3:1' }), 'won');
  assert.equal(d('999', '', '1', { group: 'Resultado exato', label: '2:1' }), 'lost');
  assert.equal(d('139', '', '1', { group: 'Total de cantos' }), null); // corners: the operator
  // In play: an over passed is won, an under lost; a line not passed waits.
  const live = betbyResult({ ...ev, status: 'live', period_scores: JSON.stringify([[1, 0]]) }, 6);
  assert.equal(betbyDecide({ marketId: '19', variant: 'total=2.5', outcomeId: '12' }, live), 'won');
  assert.equal(betbyDecide({ marketId: '20', variant: 'total=1.5', outcomeId: '12' }, live), null);
  assert.equal(betbyDecide({ marketId: '60', variant: '', outcomeId: '1' }, live), null); // 1st half not over yet
  assert.equal(betbyDecide({ marketId: '60', variant: '', outcomeId: '1' }, betbyResult({ ...ev, status: 'live', period_scores: JSON.stringify([[1, 0]]) }, 31)), 'won');
  // Cancelled: void.
  assert.equal(betbyDecide({ marketId: '19', variant: 'total=2.5', outcomeId: '12' }, betbyResult({ ...ev, status: 'cancelled' })), 'void');
  // Another sport's regular-time 1X2 after overtime: the operator.
  assert.equal(betbyDecide({ marketId: '1', variant: '', outcomeId: '1' }, betbyResult({ sport: 'basquetebol', status: 'finished', home_score: 101, away_score: 99, wh_overtime: 1 })), null);
});

test('a BETBY game settles itself: its "Mais mercados" by ids when it ends, goal lines in play after the VAR delay', () => {
  const db = bbDb();
  let t = NOW;
  const c = namedCollector();
  for (const k of Object.keys(dict)) Object.assign(c.dict[k], dict[k]);
  c._internal.setCatalog({ at: Date.now(), markets: new Map([
    ['19', { id: '19', name: '{$competitor1} total', variants: { x: [{ outcomes: [{ id: '12', name: 'mais de {total}' }, { id: '13', name: 'menos de {total}' }] }] } }],
    ['68', { id: '68', name: '1.ª parte - total', variants: { x: [{ outcomes: [{ id: '12', name: 'mais de {total}' }, { id: '13', name: 'menos de {total}' }] }] } }],
    ['90', { id: '90', name: '2.ª parte - total', variants: { x: [{ outcomes: [{ id: '12', name: 'mais de {total}' }, { id: '13', name: 'menos de {total}' }] }] } }],
  ]) });
  const game = structuredClone(liverpool);
  game.markets[19] = { 'total=1.5': { 12: { k: '1.5' }, 13: { k: '2.4' } } };
  game.markets[68] = { 'total=2.5': { 12: { k: '3.5' }, 13: { k: '1.2' } } };
  game.markets[90] = { 'total=1.5': { 12: { k: '2.5' }, 13: { k: '1.5' } } };
  c.stores.live.set(game.id, game);
  const feed = createBetbyFeed(db, { betby: c, now: () => t });
  feed.sync();
  const ev = db.prepare("SELECT id FROM events WHERE source = 'betby'").get();
  const uid = Number(db.prepare("INSERT INTO users (email, name, birthdate, password_hash, balance_cents, created_at) VALUES ('s@x.pt','S','1990-01-01','x',0,?)").run(nowIso()).lastInsertRowid);
  const bet = (code) => {
    const sel = db.prepare("SELECT id, odds_x100 FROM selections WHERE event_id = ? AND market = 'x' AND code = ?").get(ev.id, code);
    assert.ok(sel, code);
    const b = Number(db.prepare("INSERT INTO bets (user_id, type, stake_cents, total_odds, potential_cents, created_at, real_stake_cents) VALUES (?, 'single', 1000, ?, ?, ?, 1000)").run(uid, sel.odds_x100 / 100, sel.odds_x100 * 10, nowIso()).lastInsertRowid);
    db.prepare("INSERT INTO bet_legs (bet_id, event_id, selection_id, market, code, odds_x100) VALUES (?, ?, ?, 'x', ?, ?)").run(b, ev.id, sel.id, code, sel.odds_x100);
    return b;
  };
  const home = bet('19~Liverpool LFC total~mais de 1.5');   // home has 2: decided in play
  const half = bet('68~1.ª parte - total~menos de 2.5');    // 1st half over (1-1): under 2.5 decided in play
  const second = bet('90~2.ª parte - total~menos de 1.5');  // 2nd half (1-0 so far): only at the end
  const status = (b) => db.prepare('SELECT status FROM bets WHERE id = ?').get(b).status;
  // Score has not held 60 s yet: nothing.
  t += 10_000; game.updatedAt += 1; feed.sync();
  assert.equal(status(home), 'open');
  t += 70_000; game.updatedAt += 1; feed.sync();
  assert.equal(status(home), 'won');
  assert.equal(status(half), 'won');
  assert.equal(status(second), 'open');
  // The game ends (confirmed): the rest by ids.
  game.state = { status: 4, match_status: 100 }; game.updatedAt += 1; t += 60_000; feed.sync();
  assert.equal(status(second), 'won');
  // A cancelled game voids.
  const db2 = bbDb();
  const g2 = structuredClone(game); g2.state = { status: 1, match_status: 6 };
  const c2 = namedCollector(); for (const k of Object.keys(dict)) Object.assign(c2.dict[k], dict[k]);
  c2.stores.live.set(g2.id, g2);
  const f2 = createBetbyFeed(db2, { betby: c2, now: () => t });
  f2.sync();
  g2.state = { status: 1, match_status: 70 }; g2.updatedAt += 1; f2.sync();
  assert.equal(db2.prepare("SELECT status FROM events WHERE source = 'betby'").get().status, 'cancelled');
});

test('the feed is rebuilt from its snapshots: a line BETBY no longer sends is gone, a game not sent leaves', () => {
  const c = namedCollector();
  const ev = (markets, score = { home_score: '1', away_score: '0' }) => ({ events: { g1: { desc: liverpool.desc, state: { status: 1, match_status: 6 }, score, markets } } });
  c._internal.rebuild(c.stores.live, [ev({ 18: { 'total=1.5': { 12: { k: '1.5' }, 13: { k: '2.5' } }, 'total=2.5': { 12: { k: '2.9' }, 13: { k: '1.4' } } } })], 1000);
  const first = c.stores.live.get('g1');
  assert.deepEqual(Object.keys(first.markets[18]), ['total=1.5', 'total=2.5']);
  // A goal: BETBY's next picture has no 1.5 line any more.
  c._internal.rebuild(c.stores.live, [ev({ 18: { 'total=2.5': { 12: { k: '1.6' }, 13: { k: '2.2' } } } }, { home_score: '2', away_score: '0' })], 2000);
  const after = c.stores.live.get('g1');
  assert.deepEqual(Object.keys(after.markets[18]), ['total=2.5']);
  assert.equal(after.scoreChangedAt, 2000);
  assert.equal(after.updatedAt, 2000);
  // Nothing changed: same objects, same updatedAt (the importer skips the work).
  c._internal.rebuild(c.stores.live, [ev({ 18: { 'total=2.5': { 12: { k: '1.6' }, 13: { k: '2.2' } } } }, { home_score: '2', away_score: '0' })], 3000);
  assert.equal(c.stores.live.get('g1').markets[18], after.markets[18]);
  assert.equal(c.stores.live.get('g1').updatedAt, 2000);
  // Not in the picture: gone.
  c._internal.rebuild(c.stores.live, [{ events: {} }], 4000);
  assert.equal(c.stores.live.size, 0);
});

test('in play, lines the score has decided are closed even if a price still comes (over 4.5 at 4-2)', async () => {
  const { decidedBy } = await import('../server/betbyfeed.js');
  const d = decidedBy('futebol', { home: 4, away: 2, periods: [[2, 1]], reg: null, overtime: false }, 7);
  assert.equal(d({ market: 'ou', code: 'O4.5' }), true);
  assert.equal(d({ market: 'ou', code: 'U4.5' }), true);
  assert.equal(d({ market: 'ou', code: 'O6.5' }), false);
  assert.equal(d({ market: 'btts', code: 'Y' }), true);
  assert.equal(d({ market: 'x', code: '68~1.ª parte - total~mais de 2.5', ids: ['68', 'total=2.5', '12'] }), true); // 1st half over (2-1)
  assert.equal(d({ market: 'x', code: '19~Casa total~mais de 4.5', ids: ['19', 'total=4.5', '12'] }), false);
  assert.equal(d({ market: '1x2', code: '1' }), false);
  const tn = decidedBy('tenis', { home: 1, away: 0, periods: [[6, 4], [2, 1]] }, 9);
  assert.equal(tn({ market: 'pw', code: '1:1' }), true);  // set 1 over
  assert.equal(tn({ market: 'pw', code: '2:1' }), false);
  assert.equal(tn({ market: 'gou', code: 'O12.5' }), true); // 13 games played
});

test('with WinHouse as the main source the BETBY importer stays idle (unless BETBY games still have open bets)', () => {
  const db = openDb(':memory:');
  const feed = createBetbyFeed(db, { betby: fakeBetby([structuredClone(liverpool)]), now: () => NOW });
  feed.sync();
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM events WHERE source = 'betby'").get().n, 0);
  feed.sync({ force: true }); // the admin's "Importar BETBY agora"
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM events WHERE source = 'betby'").get().n, 1);
});

test('a BETBY competition winner comes in with its competitors named, and is settled by hand (never by the score)', () => {
  const db = bbDb();
  const c = namedCollector();
  for (const k of Object.keys(dict)) Object.assign(c.dict[k], dict[k]);
  c._internal.setCatalog({ at: Date.now(), markets: new Map([['534', { id: '534', name: 'Vencedor', market_type: 'Outright', variants: {} }]]) });
  const outright = {
    id: 'o1', state: { status: 0 },
    desc: { type: 'outright', sport: liverpool.desc.sport, category: 'C2', tournament: 'T2', scheduled: NOW / 1000 + 200 * 86400,
      competitors: [{ id: 'sr:competitor:11', name: 'Real Madrid' }, { id: 'sr:competitor:22', name: 'Arsenal' }] },
    markets: { 534: { '': { 'sr:competitor:11': { k: '4.5' }, 'sr:competitor:22': { k: '6' } } } },
  };
  c.stores.prematch.set('o1', outright);
  const feed = createBetbyFeed(db, { betby: c, now: () => NOW });
  feed.sync();
  const ev = db.prepare("SELECT * FROM events WHERE source = 'betby' AND external_id = 'o1'").get();
  assert.equal(ev.home, 'UEFA Champions League');
  assert.equal(ev.away, '');
  const sels = db.prepare("SELECT code, odds_x100, active FROM selections WHERE event_id = ? ORDER BY code").all(ev.id);
  assert.deepEqual(sels.map((s) => [s.code, s.odds_x100, s.active]), [['534~Vencedor~Arsenal', 600, 1], ['534~Vencedor~Real Madrid', 450, 1]]);
  // A bet on it, then BETBY ends the competition: the leg stays open for the operator to settle.
  const ts = nowIso();
  const user = Number(db.prepare("INSERT INTO users (email, name, birthdate, password_hash, created_at) VALUES ('o@x.pt', 'O', '1990-01-01', 'x', ?)").run(ts).lastInsertRowid);
  const sel = db.prepare("SELECT id FROM selections WHERE event_id = ? AND code LIKE '%Real Madrid'").get(ev.id).id;
  const bet = Number(db.prepare("INSERT INTO bets (user_id, type, stake_cents, total_odds, potential_cents, status, created_at) VALUES (?, 'single', 100, 4.5, 450, 'open', ?)").run(user, ts).lastInsertRowid);
  db.prepare("INSERT INTO bet_legs (bet_id, event_id, selection_id, market, code, odds_x100) VALUES (?, ?, ?, 'x', '534~Vencedor~Real Madrid', 450)").run(bet, ev.id, sel);
  c.stores.prematch.delete('o1');
  c.stores.live.set('o1', { ...outright, state: { status: 4, match_status: 100 }, updatedAt: 2 });
  feed.sync();
  assert.equal(db.prepare('SELECT status FROM bet_legs WHERE bet_id = ?').get(bet).status, 'open');
});

test('in play, the markets of a period already over leave the page (tennis set correct score, quarters, games)', () => {
  // Tennis, 2nd set in play (match status 9), 1st set 6-4, 2nd set 3-2.
  const sets = [[6, 4], [3, 2]];
  const cur = currentPeriod(9, sets);
  assert.equal(cur, 2);
  const x = (variant) => ({ market: 'x', code: 'c', ids: ['1', variant, 'o'] });
  assert.equal(periodOver(x('setnr=1'), cur, 'tenis', sets), true); // 1st set correct score: gone
  assert.equal(periodOver(x('setnr=2'), cur, 'tenis', sets), false); // 2nd set: shown
  assert.equal(periodOver(x('setnr=3'), cur, 'tenis', sets), false); // 3rd set: shown
  assert.equal(periodOver(x('setnr=2|gamenr=5'), cur, 'tenis', sets), true); // 5 games played
  assert.equal(periodOver(x('setnr=2|gamenr=6'), cur, 'tenis', sets), false); // the game in play
  assert.equal(periodOver({ market: 'pw', code: '1:1' }, cur, 'tenis', sets), true);
  assert.equal(periodOver({ market: 'pou', code: '2:O9.5' }, cur, 'tenis', sets), false);
  // Basketball, 3rd quarter (15): the 1st and 2nd quarters' markets are over; the half-time break (31) ends the 1st half.
  assert.equal(periodOver(x('quarternr=2'), currentPeriod(15, [[25, 23], [10, 14], [5, 4]]), 'basquetebol', []), true);
  assert.equal(periodOver(x('quarternr=3'), currentPeriod(15, []), 'basquetebol', []), false);
  assert.equal(currentPeriod(31, [[1, 0]]), 2);
  assert.equal(periodOver(x('total=2.5'), 2, 'futebol', []), false); // no period: never
});

test('importer: a live tennis game hides the 1st set market once the 2nd set is on; the 2nd set market shows', () => {
  const db = bbDb();
  const c = namedCollector();
  for (const k of Object.keys(dict)) Object.assign(c.dict[k], dict[k]);
  Object.assign(c.dict.categories, { CH: { name: 'Challenger' } });
  Object.assign(c.dict.tournaments, { TC: { name: 'ATP Challenger Copenhagen, Denmark Men Singles' } });
  const game = {
    id: 't1', state: { status: 1, match_status: 9 },
    desc: { scheduled: NOW / 1000 - 3600, type: 'match', sport: '5', category: 'CH', tournament: 'TC', competitors: [{ id: '1', name: 'Sinner J.' }, { id: '2', name: 'Alcaraz C.' }] },
    score: { home_score: '1', away_score: '0', period_scores: [{ number: 1, home_score: 6, away_score: 4 }, { number: 2, home_score: 3, away_score: 2 }] },
    markets: { 245: { 'setnr=1': { 4: { k: '1.01', b: 1 }, 5: { k: '20', b: 1 } }, 'setnr=2': { 4: { k: '1.6' }, 5: { k: '2.3' } } } },
  };
  c.stores.live.set('t1', game);
  const feed = createBetbyFeed(db, { betby: c, now: () => NOW });
  feed.sync();
  const ev = db.prepare("SELECT id FROM events WHERE source = 'betby' AND external_id = 't1'").get();
  const gone = feed.goneOf(ev.id);
  const codes = db.prepare("SELECT code, active FROM selections WHERE event_id = ? AND market = 'x'").all(ev.id);
  const first = codes.filter((s) => s.code.startsWith('245~1'));
  const second = codes.filter((s) => s.code.startsWith('245~2'));
  assert.ok(first.length && first.every((s) => gone.has(`x|${s.code}`) && s.active === 0));
  assert.ok(second.length && second.every((s) => !gone.has(`x|${s.code}`) && s.active === 1));
});

test('importer: the 1st set market BETBY already took away also leaves the page once the 2nd set is on', () => {
  const db = bbDb();
  const c = namedCollector();
  for (const k of Object.keys(dict)) Object.assign(c.dict[k], dict[k]);
  Object.assign(c.dict.categories, { CH: { name: 'Challenger' } });
  Object.assign(c.dict.tournaments, { TC: { name: 'ATP Challenger La Paz, Bolivia Men Singles' } });
  const game = {
    id: 't2', updatedAt: 1, state: { status: 1, match_status: 8 },
    desc: { scheduled: NOW / 1000 - 3600, type: 'match', sport: '5', category: 'CH', tournament: 'TC', competitors: [{ id: '1', name: 'Alves M.' }, { id: '2', name: 'Valdes L.' }] },
    score: { home_score: '0', away_score: '0', period_scores: [{ number: 1, home_score: 6, away_score: 6 }] },
    markets: { 245: { 'setnr=1': { 4: { k: '1.5' }, 5: { k: '2.5' } } } },
  };
  c.stores.live.set('t2', game);
  let t = NOW;
  const feed = createBetbyFeed(db, { betby: c, now: () => t });
  feed.sync();
  const ev = db.prepare("SELECT id FROM events WHERE source = 'betby' AND external_id = 't2'").get();
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM selections WHERE event_id = ? AND active = 1 AND code LIKE '245~1%'").get(ev.id).n, 2);
  // The 1st set ends 6-7: BETBY sends the 2nd set's market only.
  c.stores.live.set('t2', { ...game, updatedAt: 2, state: { status: 1, match_status: 9 }, score: { home_score: '0', away_score: '1', period_scores: [{ number: 1, home_score: 6, away_score: 7 }, { number: 2, home_score: 0, away_score: 0 }] },
    markets: { 245: { 'setnr=2': { 4: { k: '1.8' }, 5: { k: '2.0' } } } } });
  t += 5000;
  feed.sync();
  const gone = feed.goneOf(ev.id);
  const first = db.prepare("SELECT code FROM selections WHERE event_id = ? AND code LIKE '245~1%'").all(ev.id);
  assert.ok(first.length === 2 && first.every((s) => gone.has(`x|${s.code}`)));
});

test('in play, a decided line leaves the page at once; a line BETBY keeps suspended leaves after 90 s; the main market stays', () => {
  const db = bbDb();
  const game = { id: 'g3', updatedAt: 1, desc: { scheduled: NOW / 1000 - 3600, type: 'match', sport: '1', category: 'C2', tournament: 'T2', competitors: [{ id: '1', name: 'A FC' }, { id: '2', name: 'B FC' }] },
    state: { status: 1, match_status: 7 }, score: { home_score: '3', away_score: '0', period_scores: [{ number: 1, home_score: 2, away_score: 0 }, { number: 2, home_score: 1, away_score: 0 }] },
    markets: { 1: { '': { 1: { k: '1.01', b: 1 }, 2: { k: '50', b: 1 }, 3: { k: '20', b: 1 } } }, 18: { 'total=2.5': { 12: { k: '1.01' }, 13: { k: '30' } }, 'total=3.5': { 12: { k: '4.1' }, 13: { k: '1.2' } }, 'total=6.5': { 12: { k: '40', b: 1 }, 13: { k: '1.01', b: 1 } } } } };
  const betby = fakeBetby([game]);
  let t = NOW;
  const feed = createBetbyFeed(db, { betby, now: () => t });
  feed.sync();
  const ev = db.prepare("SELECT id FROM events WHERE external_id = 'g3'").get();
  // 3 goals: the 2.5 line is decided; the suspended 6.5 line goes too, the market has the 3.5 line open.
  assert.deepEqual([...feed.goneOf(ev.id)].sort(), ['ou|O2.5', 'ou|O6.5', 'ou|U2.5', 'ou|U6.5']);
  // Every line of the market suspended: shown padlocked, then gone after 90 s.
  game.markets = { ...game.markets, 18: { ...game.markets[18], 'total=3.5': { 12: { k: '4.1', b: 1 }, 13: { k: '1.2', b: 1 } } } }; // a new picture, as the feed sends
  t += 5_000; game.updatedAt = 2;
  feed.sync();
  assert.ok(!feed.goneOf(ev.id).has('ou|O3.5'));
  t += 95_000; game.updatedAt = 3;
  feed.sync();
  assert.ok(feed.goneOf(ev.id).has('ou|O3.5'));
  assert.ok(![...feed.goneOf(ev.id)].some((k) => k.startsWith('1x2|'))); // suspended main market: kept, padlocked
});

test('every real BETBY sport comes in (by its name for the less common ones); e-sports and video games never', () => {
  const d = { sports: { 7: { name: 'Floorball' }, 34: { name: 'Beach Volley' }, 109: { name: 'Counter-Strike' }, 200: { name: 'FC 27' }, 201: { name: 'NBA 2K27' }, 202: { name: 'SlotBets' }, 203: { name: 'eSoccer' }, 135: { name: 'Gaelic Football' } } };
  assert.equal(sportSlug('1', d), 'futebol');
  assert.equal(sportSlug('7', d), 'floorball');
  assert.equal(sportSlug('34', d), 'voleipraia');
  assert.equal(sportSlug('135', d), 'gaelico');
  for (const id of ['109', '200', '201', '202', '203', '999']) assert.equal(sportSlug(id, d), null);
});

test('basketball market 1 (regular-time 1X2, a draw possible) comes in as an extra market; football keeps it as the main one', () => {
  const named = { name: '1x2 (tempo regulamentar)', player: false, outcome: (o) => ({ 1: 'Casa', 2: 'Empate', 3: 'Fora' })[o] };
  const outcomes = { 1: { k: '1.5' }, 2: { k: '12' }, 3: { k: '2.6' } };
  assert.equal(specialMarket('1', '', outcomes, named, 'basquetebol').length, 3);
  assert.deepEqual(specialMarket('1', '', outcomes, named, 'futebol'), []);
});

test('in play, a half\'s markets leave once that half is over (football, basketball, handball…)', () => {
  const x = (group, variant = '') => ({ market: 'x', code: `60~${group}~1`, ids: ['60', variant, '1'] });
  // Football: 1st half (6) keeps them; half time (31) and the 2nd half (7) drop the 1st half's; extra time drops the 2nd half's.
  assert.equal(currentHalf('futebol', 6, [[0, 0]]), 1);
  assert.equal(currentHalf('futebol', 31, [[1, 0]]), 2);
  assert.equal(currentHalf('futebol', 41, [[1, 0], [0, 1]]), 3);
  assert.equal(periodOver(x('1.ª parte - Total'), 1, 'futebol', [], 1), false);
  assert.equal(periodOver(x('1.ª parte - Total'), 2, 'futebol', [], 2), true);
  assert.equal(periodOver(x('1st half - 1x2'), 2, 'futebol', [], 2), true);
  assert.equal(periodOver(x('Resultado ao intervalo'), 2, 'futebol', [], 2), true);
  assert.equal(periodOver(x('2.ª parte - Total'), 2, 'futebol', [], 2), false);
  assert.equal(periodOver(x('2.ª parte - Total'), 3, 'futebol', [], 3), true);
  assert.equal(periodOver(x('Intervalo/Final'), 2, 'futebol', [], 2), false); // the whole match
  assert.equal(periodOver(x('Total', 'halfnr=1'), 2, 'andebol', [], 2), true);
  // Basketball: the 2nd quarter is still the 1st half; the break after it (302) and the 3rd quarter are the 2nd.
  assert.equal(currentHalf('basquetebol', 14, []), 1);
  assert.equal(currentHalf('basquetebol', 302, []), 2);
  assert.equal(periodOver(x('1.ª parte - Handicap'), currentPeriod(14, []), 'basquetebol', [], 1), false);
  assert.equal(periodOver(x('1.ª parte - Handicap'), currentPeriod(15, []), 'basquetebol', [], 2), true);
  assert.equal(periodOver(x('1.º quarto - Vencedor'), currentPeriod(14, []), 'basquetebol', [], 1), true);
  assert.equal(periodOver(x('2.º quarto - Vencedor'), currentPeriod(14, []), 'basquetebol', [], 1), false);
  // Ice hockey periods by name.
  assert.equal(periodOver(x('1.º período - Total'), currentPeriod(2, []), 'hoquei', [], 0), true);
  assert.equal(periodOfName('Total de cantos'), null);
  assert.equal(periodOfName('Tempo do 1.º golo'), null);
});

test('an ended game leaves the live list at once, its prices close, and it settles a minute later', () => {
  const db = bbDb();
  let t = NOW;
  const a = structuredClone(liverpool);
  const betby = fakeBetby([a]);
  const feed = createBetbyFeed(db, { betby, now: () => t });
  feed.sync();
  a.state = { ...a.state, status: 3, match_status: 100 }; a.updatedAt = 9;
  feed.sync();
  const row = () => db.prepare("SELECT status, clock, wh_missing_since, live_odds_at FROM events WHERE source = 'betby' AND external_id = ?").get(a.id);
  assert.equal(row().status, 'live');
  assert.equal(row().clock, 'Final');
  assert.ok(Date.parse(row().wh_missing_since) < t - 20_000); // the lists drop it (20 s rule)
  assert.equal(row().live_odds_at, null);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM selections s JOIN events e ON e.id = s.event_id WHERE e.external_id = ? AND s.active = 1").get(a.id).n, 0);
  t += 61_000; a.updatedAt = 10;
  feed.sync();
  assert.equal(row().status, 'finished');
});

test('admin game report: per market, open prices and why the rest are padlocked', () => {
  const db = bbDb();
  const a = structuredClone(liverpool);
  const feed = createBetbyFeed(db, { betby: fakeBetby([a]), now: () => NOW });
  feed.sync();
  const id = db.prepare("SELECT id FROM events WHERE source = 'betby' AND external_id = ?").get(a.id).id;
  const r = feed.gameReport(String(id));
  assert.equal(r.id, id);
  assert.ok(Array.isArray(r.markets));
  assert.equal(feed.gameReport('nope').error.length > 0, true);
});

test('a football game in play keeps its timeline: one tick per change of score, corners or cards', () => {
  const db = bbDb();
  let t = NOW;
  const a = structuredClone(liverpool);
  const feed = createBetbyFeed(db, { betby: fakeBetby([a]), now: () => t });
  feed.sync();
  const ticks = () => JSON.parse(db.prepare("SELECT bb_ticks FROM events WHERE source = 'betby' AND external_id = ?").get(a.id).bb_ticks || '[]');
  assert.equal(ticks().length, 1);
  assert.deepEqual(ticks()[0].c, [1, 5]);
  assert.equal(ticks()[0].p, 2);
  // A corner for Liverpool a minute later.
  t += 60_000;
  a.state = { ...a.state, clock: { match_time: '64:53', stopped: false, timestamp: t } };
  a.score = { ...a.score, statistics: { ...a.score.statistics, corners: { home: 2, away: 5 } } }; a.updatedAt = 2;
  feed.sync();
  assert.equal(ticks().length, 2);
  assert.deepEqual(ticks()[1].c, [2, 5]);
  assert.equal(ticks()[1].t, 64 * 60 + 53);
});

test('a game 60 days ahead with no price in the feed gets its full list and stays priced for hours', async () => {
  const db = bbDb();
  const c = namedCollector();
  for (const k of Object.keys(dict)) Object.assign(c.dict[k], dict[k]);
  let t = NOW;
  const game = { ...structuredClone(liverpool), id: 'far1', state: { status: 0 }, score: null, markets: {}, desc: { ...liverpool.desc, scheduled: Math.floor((t + 60 * 86_400_000) / 1000) } };
  c.stores.prematch.set(game.id, game);
  c.fetchEventMarkets = async () => ({ 1: { '': { 1: { k: '1.9' }, 2: { k: '3.4' }, 3: { k: '4.1' } } } });
  c.fetchEventDescriptions = async () => null;
  const feed = createBetbyFeed(db, { betby: c, now: () => t });
  feed.sync();
  assert.ok(await feed.enrich() >= 1);
  feed.sync();
  const open = () => db.prepare("SELECT COUNT(*) AS n FROM selections s JOIN events e ON e.id = s.event_id WHERE e.external_id = 'far1' AND s.active = 1").get().n;
  assert.equal(open(), 3);
  // 5 hours later (before the 6-hour refresh): still priced, so still on the site.
  t += 5 * 3600_000; game.updatedAt = 99;
  feed.sync();
  assert.equal(open(), 3);
});

test('a far game keeps its prices after a restart (its full list is kept in the database)', async () => {
  const db = bbDb();
  const c = namedCollector();
  for (const k of Object.keys(dict)) Object.assign(c.dict[k], dict[k]);
  let t = NOW;
  const game = { ...structuredClone(liverpool), id: 'far2', state: { status: 0 }, score: null, markets: {}, desc: { ...liverpool.desc, scheduled: Math.floor((t + 90 * 86_400_000) / 1000) } };
  c.stores.prematch.set(game.id, game);
  c.fetchEventMarkets = async () => ({ 1: { '': { 1: { k: '1.9' }, 2: { k: '3.4' }, 3: { k: '4.1' } } } });
  c.fetchEventDescriptions = async () => null;
  const feed = createBetbyFeed(db, { betby: c, now: () => t });
  feed.sync();
  await feed.enrich();
  feed.sync();
  const open = () => db.prepare("SELECT COUNT(*) AS n FROM selections s JOIN events e ON e.id = s.event_id WHERE e.external_id = 'far2' AND s.active = 1").get().n;
  assert.equal(open(), 3);
  // The server restarts an hour later; BETBY refuses for now (rate limit): the prices stay.
  t += 3600_000;
  c.fetchEventMarkets = async () => null;
  const again = createBetbyFeed(db, { betby: c, now: () => t });
  game.updatedAt = 7;
  again.sync();
  assert.equal(open(), 3);
  // A day later with no fresh list: closed.
  t += 24 * 3600_000; game.updatedAt = 8;
  again.sync();
  assert.equal(open(), 0);
});

test('with many games in play, each round still asks for a few far games', async () => {
  const db = bbDb();
  const c = namedCollector();
  for (const k of Object.keys(dict)) Object.assign(c.dict[k], dict[k]);
  const t = NOW;
  for (let i = 0; i < 60; i += 1) {
    const g = structuredClone(liverpool);
    g.id = `lv${i}`; g.state = { status: 1, match_status: 6 };
    g.desc = { ...g.desc, competitors: [{ id: `h${i}`, name: `Home Club ${i}` }, { id: `a${i}`, name: `Away Club ${i}` }] };
    c.stores.live.set(g.id, g);
  }
  const far = { ...structuredClone(liverpool), id: 'far3', state: { status: 0 }, score: null, markets: {}, desc: { ...liverpool.desc, scheduled: Math.floor((t + 100 * 86_400_000) / 1000) } };
  c.stores.prematch.set(far.id, far);
  const asked = [];
  c.fetchEventMarkets = async (_feed, id) => { asked.push(id); return { 1: { '': { 1: { k: '1.9' }, 2: { k: '3.4' }, 3: { k: '4.1' } } } }; };
  c.fetchEventDescriptions = async () => null;
  const feed = createBetbyFeed(db, { betby: c, now: () => t });
  feed.sync();
  await feed.enrich();
  assert.ok(asked.includes('far3'), 'the far game is asked in the first round');
  assert.ok(asked.length <= 30);
});

test('BETBY: the big international competitions come in under any stage or variant of their name', () => {
  const block = leagueBlock();
  const game = (cat, tour, home = 'Portugal', away = 'Spain') => {
    const d = { sports: { 1: { name: 'Soccer' } }, categories: { c: { name: cat } }, tournaments: { t: { name: tour } } };
    const ev = { desc: { type: 'match', sport: '1', category: 'c', tournament: 't', scheduled: Math.floor(NOW / 1000) + 90 * 86400, competitors: [{ name: home }, { name: away }] }, state: { status: 0 } };
    return { name: competitionOf(d, ev.desc), why: wantedWhy(ev, d, NOW, block) };
  };
  assert.deepEqual(game('International', 'UEFA Nations League, Knockout stage'), { name: 'UEFA Nations League', why: null });
  assert.deepEqual(game('International Clubs', 'UEFA Champions League, League Phase', 'Benfica', 'Arsenal'), { name: 'UEFA Champions League', why: null });
  assert.deepEqual(game('International Clubs', 'UEFA Europa Conference League', 'Braga', 'Lyon'), { name: 'UEFA Conference League', why: null });
  assert.deepEqual(game('International', 'World Cup Qualification, UEFA'), { name: 'World Cup Qualification, UEFA', why: null });
  assert.deepEqual(game('International', 'International Friendly Games'), { name: 'Friendlies. National Teams', why: null });
  // Women's and youth competitions keep their names and the usual rules.
  assert.equal(game('International Clubs', 'UEFA Champions League, Women', 'Barcelona', 'Lyon').why !== null, true);
  assert.equal(game('International', 'World Cup U20').why !== null, true);
  // A country's league still needs the list.
  assert.equal(game('Russia', 'Premier League', 'Zenit', 'Spartak').why, 'liga fora da lista');
});

test('the admin search finds a game in the BETBY feed and says whether it comes in', () => {
  const db = bbDb();
  const c = namedCollector();
  for (const k of Object.keys(dict)) Object.assign(c.dict[k], dict[k]);
  c.dict.categories.C9 = { name: 'Russia' }; c.dict.tournaments.T9 = { name: 'Premier League' };
  const ok = { ...structuredClone(liverpool), id: 'cl1', state: { status: 0 }, score: null, desc: { ...liverpool.desc, scheduled: Math.floor(NOW / 1000) + 40 * 86400 } };
  const ru = { ...structuredClone(liverpool), id: 'ru1', state: { status: 0 }, score: null, desc: { ...liverpool.desc, category: 'C9', tournament: 'T9', competitors: [{ name: 'Zenit Liverpool' }, { name: 'Spartak' }] } };
  c.stores.prematch.set(ok.id, ok); c.stores.prematch.set(ru.id, ru);
  const feed = createBetbyFeed(db, { betby: c, now: () => NOW });
  feed.sync();
  const found = feed.findInFeed('liverpool');
  assert.equal(found.length, 2);
  const cl = found.find((g) => g.betbyId === 'cl1');
  assert.equal(cl.why, null); assert.ok(cl.ourId); assert.ok(cl.open > 0);
  assert.equal(found.find((g) => g.betbyId === 'ru1').why, 'liga fora da lista');
  assert.deepEqual(feed.findInFeed('ab'), []);
});

test('a break between periods (301–303) is not the end; a game closed in one comes back live, unless bets were settled on it', async () => {
  const { endedStatus } = await import('../server/betbysettle.js');
  assert.equal(endedStatus(100), true);
  assert.equal(endedStatus(110), true);
  for (const ms of [301, 302, 303, 31, 7]) assert.equal(endedStatus(ms), false, String(ms));
  const db = bbDb();
  let t = NOW;
  const a = structuredClone(liverpool);
  a.state = { ...a.state, match_status: 302 }; // in a break
  const feed = createBetbyFeed(db, { betby: fakeBetby([a]), now: () => t });
  feed.sync();
  const row = () => db.prepare("SELECT id, status FROM events WHERE source = 'betby' AND external_id = ?").get(a.id);
  t += 120_000; a.updatedAt = 9; feed.sync();
  assert.equal(row().status, 'live', 'still in play after the grace minute');
  // Closed by the old rule: comes back live at the next round.
  db.prepare("UPDATE events SET status = 'finished', clock = 'Final', updated_at = ? WHERE id = ?").run(new Date().toISOString(), row().id);
  a.state = { ...a.state, match_status: 15 }; a.updatedAt = 10; feed.sync();
  assert.equal(row().status, 'live');
  // Closed with a bet already settled on it: left finished and listed for the operator.
  db.prepare("UPDATE events SET status = 'finished', updated_at = ? WHERE id = ?").run(new Date().toISOString(), row().id);
  const uid = Number(db.prepare("INSERT INTO users (email, name, birthdate, password_hash, created_at) VALUES ('x@y.pt', 'X', '1990-01-01', 'x', ?)").run(new Date().toISOString()).lastInsertRowid);
  const sel = db.prepare('SELECT id FROM selections WHERE event_id = ? LIMIT 1').get(row().id).id;
  const bet = Number(db.prepare("INSERT INTO bets (user_id, type, stake_cents, total_odds, potential_cents, status, payout_cents, created_at) VALUES (?, 'single', 100, 2, 200, 'won', 200, ?)").run(uid, new Date().toISOString()).lastInsertRowid);
  db.prepare("INSERT INTO bet_legs (bet_id, event_id, selection_id, market, code, odds_x100, status) VALUES (?, ?, ?, '1x2', '1', 200, 'won')").run(bet, row().id, sel);
  a.updatedAt = 11; feed.sync();
  assert.equal(row().status, 'finished');
  assert.equal(feed.closedEarly()[0].id, row().id);
});

test('settled games that look closed early (basketball under 4 quarters…) are listed for review', async () => {
  const { earlyClosed, earlyReason } = await import('../server/earlyclose.js');
  assert.match(earlyReason({ status: 'finished', sport: 'basquetebol', period_scores: '[[20,18],[22,25]]' }), /só 2 de 4/);
  assert.equal(earlyReason({ status: 'finished', sport: 'basquetebol', period_scores: '[[20,18],[22,25],[20,20],[19,30]]' }), null);
  assert.match(earlyReason({ status: 'finished', sport: 'voleibol', home_score: 1, away_score: 1 }), /ninguém ganhou/);
  assert.equal(earlyReason({ status: 'finished', sport: 'hoquei', period_scores: null }), null);
  const db = bbDb();
  const ev = Number(db.prepare(`INSERT INTO events (sport, competition, home, away, start_time, status, source, home_score, away_score, period_scores, created_at, updated_at)
    VALUES ('basquetebol', 'Japan. B.League Premier', 'Osaka', 'Toyama', ?, 'finished', 'betby', 48, 43, '[[21,17],[27,26]]', ?, ?)`).run(new Date().toISOString(), new Date().toISOString(), new Date().toISOString()).lastInsertRowid);
  const uid = Number(db.prepare("INSERT INTO users (email, name, birthdate, password_hash, created_at) VALUES ('x@y.pt', 'X', '1990-01-01', 'x', ?)").run(new Date().toISOString()).lastInsertRowid);
  const sel = Number(db.prepare("INSERT INTO selections (event_id, market, code, odds_x100, active) VALUES (?, 'ml', '1', 147, 0)").run(ev).lastInsertRowid);
  const bet = Number(db.prepare("INSERT INTO bets (user_id, type, stake_cents, total_odds, potential_cents, status, payout_cents, created_at) VALUES (?, 'single', 1000, 1.47, 1470, 'won', 1470, ?)").run(uid, new Date().toISOString()).lastInsertRowid);
  db.prepare("INSERT INTO bet_legs (bet_id, event_id, selection_id, market, code, odds_x100, status) VALUES (?, ?, ?, 'ml', '1', 147, 'won')").run(bet, ev, sel);
  const list = earlyClosed(db);
  assert.equal(list.length, 1);
  assert.deepEqual([list[0].jogo, list[0].placar_guardado, list[0].apostas_liquidadas, list[0].pago_eur], ['Osaka - Toyama', '48-43', 1, 14.7]);
});

test('football: in extra time the 90 minutes\' markets leave the page; in the penalties extra time\'s leave too', async () => {
  const { phaseGone } = await import('../server/betbyfeed.js');
  const x = (name) => ({ market: 'x', code: `18~${name}~Mais de 0.5`, ids: ['18', '', '12'] });
  // Second half: nothing leaves for this reason.
  for (const p of [{ market: '1x2', code: '1' }, x('Total'), x('Prolongamento - Total')]) assert.equal(phaseGone('futebol', 7, p), false);
  // Extra time (41): only extra time's and the whole tie's stay.
  assert.equal(phaseGone('futebol', 41, { market: '1x2', code: 'X' }), true);
  assert.equal(phaseGone('futebol', 41, { market: 'ou', code: 'O2.5' }), true);
  assert.equal(phaseGone('futebol', 41, x('Total')), true);
  assert.equal(phaseGone('futebol', 41, x('Ambas as equipas marcam')), true);
  assert.equal(phaseGone('futebol', 41, x('Prolongamento - 1x2')), false);
  assert.equal(phaseGone('futebol', 33, x('1.ª parte do prolongamento - Total')), false);
  assert.equal(phaseGone('futebol', 41, x('Para passar à próxima fase')), false);
  assert.equal(phaseGone('futebol', 41, x('Desempate por penáltis - total')), true);
  // Penalties (50): only the whole tie's ("Qualificar-se", the winner) stay.
  assert.equal(phaseGone('futebol', 50, x('Prolongamento - 1x2')), true);
  assert.equal(phaseGone('futebol', 50, x('Desempate por penáltis - total')), true);
  assert.equal(phaseGone('futebol', 50, x('Desempate por penáltis - ímpar/par')), true);
  assert.equal(phaseGone('futebol', 50, x('Qualificar-se')), false);
  assert.equal(phaseGone('futebol', 50, x('Desempate por grandes penalidades - Vencedor')), false);
  assert.equal(phaseGone('futebol', 41, x('Desempate por grandes penalidades - Vencedor')), true);
  assert.equal(phaseGone('futebol', 50, x('Vencedor (inclui prolongamento e penáltis)')), false);
  // Other sports untouched (basketball overtime counts in its markets).
  assert.equal(phaseGone('basquetebol', 40, { market: 'ml', code: '1' }), false);
});

test('in the import: a football game in extra time hides its 90 minutes\' prices from the page', () => {
  const db = bbDb();
  const a = structuredClone(liverpool);
  a.state = { ...a.state, match_status: 41 };
  const feed = createBetbyFeed(db, { betby: fakeBetby([a]), now: () => NOW });
  feed.sync();
  const id = db.prepare("SELECT id FROM events WHERE source = 'betby' AND external_id = ?").get(a.id).id;
  const gone = feed.goneOf(id);
  assert.ok(gone.has('1x2|1') && gone.has('1x2|X') && gone.has('ou|O4.5'), [...gone].join(' '));
});

test('BETBY limiting us (paused): a game in extra time still gets its full market list, one a round', async () => {
  const db = bbDb();
  const c = namedCollector();
  for (const k of Object.keys(dict)) Object.assign(c.dict[k], dict[k]);
  const et = structuredClone(liverpool); et.state = { ...et.state, match_status: 41 };
  const normal = structuredClone(liverpool); normal.id = '99'; normal.state = { ...normal.state, match_status: 7 };
  c.stores.live.set(et.id, et); c.stores.live.set(normal.id, normal);
  const asked = [];
  let answer = false;
  c.fetchEventMarkets = async (_feed, id) => { asked.push(String(id)); return answer ? { 113: { '': { 1: { k: '2.1' }, 2: { k: '3.0' }, 3: { k: '3.4' } } } } : null; };
  c.fetchEventDescriptions = async () => null;
  let t = NOW;
  const feed = createBetbyFeed(db, { betby: c, now: () => t });
  feed.sync();
  await feed.enrich(); // BETBY answers nothing: paused (else the next round would ask for both games)
  asked.length = 0; answer = true; t += 30_000;
  await feed.enrich();
  assert.deepEqual(asked, [et.id], 'only the game in extra time, even while paused');
});

test('a level knockout tie: "ended after extra time" (110) before the penalties keeps the game live, in the penalties phase', () => {
  const db = bbDb();
  let t = NOW;
  const a = structuredClone(liverpool);
  a.score = { ...a.score, home_score: '1', away_score: '1' };
  a.state = { ...a.state, match_status: 110 };
  a.markets = { 1: a.markets[1], 2: { '': { 4: { k: '1.8' }, 5: { k: '2.0' } } } }; // "Qualificar-se" still offered
  const feed = createBetbyFeed(db, { betby: fakeBetby([a]), now: () => t });
  feed.sync();
  const row = () => db.prepare("SELECT id, status FROM events WHERE source = 'betby' AND external_id = ?").get(a.id);
  t += 120_000; a.updatedAt = 9; feed.sync();
  assert.equal(row().status, 'live', 'not closed before the shootout');
  assert.ok(feed.goneOf(row().id).has('1x2|1'), 'the 90 minutes\' 1X2 is off the page (penalties phase)');
  // Penalties, then over after penalties (120): finished.
  a.state = { ...a.state, match_status: 50 }; a.updatedAt = 10; t += 60_000; feed.sync();
  assert.equal(row().status, 'live');
  a.state = { ...a.state, match_status: 120 }; a.updatedAt = 11; t += 61_000; feed.sync(); t += 61_000; a.updatedAt = 12; feed.sync();
  assert.equal(row().status, 'finished');
  // Not level (a winner after extra time): 110 ends it as before.
  const db2 = bbDb();
  const b = structuredClone(liverpool);
  b.score = { ...b.score, home_score: '2', away_score: '1' };
  b.state = { ...b.state, match_status: 110 };
  b.markets = { 2: { '': { 4: { k: '1.01' } } } };
  let t2 = NOW;
  const f2 = createBetbyFeed(db2, { betby: fakeBetby([b]), now: () => t2 });
  f2.sync(); t2 += 61_000; b.updatedAt = 9; f2.sync();
  assert.equal(db2.prepare("SELECT status FROM events WHERE source = 'betby'").get().status, 'finished');
});

test('a game closed at 110 that BETBY then takes to penalties reopens, even with its 90 minutes\' bets settled', () => {
  const db = bbDb();
  const a = structuredClone(liverpool);
  a.score = { ...a.score, home_score: '1', away_score: '1' };
  a.state = { ...a.state, match_status: 41 };
  const feed = createBetbyFeed(db, { betby: fakeBetby([a]), now: () => NOW });
  feed.sync();
  const id = db.prepare("SELECT id FROM events WHERE source = 'betby'").get().id;
  db.prepare("UPDATE events SET status = 'finished', updated_at = ? WHERE id = ?").run(new Date().toISOString(), id);
  const uid = Number(db.prepare("INSERT INTO users (email, name, birthdate, password_hash, created_at) VALUES ('p@y.pt', 'P', '1990-01-01', 'x', ?)").run(new Date().toISOString()).lastInsertRowid);
  const sel = db.prepare('SELECT id FROM selections WHERE event_id = ? LIMIT 1').get(id).id;
  const bet = Number(db.prepare("INSERT INTO bets (user_id, type, stake_cents, total_odds, potential_cents, status, payout_cents, created_at) VALUES (?, 'single', 100, 3, 300, 'won', 300, ?)").run(uid, new Date().toISOString()).lastInsertRowid);
  db.prepare("INSERT INTO bet_legs (bet_id, event_id, selection_id, market, code, odds_x100, status) VALUES (?, ?, ?, '1x2', 'X', 300, 'won')").run(bet, id, sel);
  a.state = { ...a.state, match_status: 50 }; a.updatedAt = 9; feed.sync();
  assert.equal(db.prepare('SELECT status FROM events WHERE id = ?').get(id).status, 'live');
  assert.equal(db.prepare('SELECT status FROM bets WHERE id = ?').get(bet).status, 'won', 'the 90 minutes\' bet stays settled');
});

test('extra time\'s markets settle on extra time alone: an "over" at its first goal, the rest when it (or its half) is over', async () => {
  const { betbyDecide: decide, betbyResult: result } = await import('../server/betbysettle.js');
  // 1-1 after 90 minutes; in extra time 2-1 (a goal in its 1st half), corners 6-4 → 8-5, yellows 2-1 → 3-1.
  const ticks = [{ t: 5300, p: 2, s: [1, 1], c: [6, 4], y: [2, 1], r: [0, 0] }, { t: 5900, p: 3, s: [2, 1], c: [7, 4], y: [2, 1], r: [0, 0] }, { t: 6900, p: 3, s: [2, 1], c: [8, 5], y: [3, 1], r: [0, 0] }];
  const ev = (status, extra = {}) => ({ sport: 'futebol', status, home: 'SC Vianense', away: 'CD Mafra', home_score: 2, away_score: 1, reg_home_score: 1, reg_away_score: 1,
    match_stats: JSON.stringify({ corners: [8, 5], yellow: [3, 1], et: [[1, 0]] }), bb_ticks: JSON.stringify(ticks), red_home: 0, red_away: 0, ...extra });
  const leg = (marketId, group, outcomeId, variant = '', label = '') => ({ marketId, group, outcomeId, variant, label });
  const live = result(ev('live'), 41);
  // Over 0.5 goals in extra time: won as soon as the goal is in (in play).
  assert.equal(decide(leg('116', 'Prolongamento - total', '12', 'total=0.5'), live, { settled: true }), 'won');
  assert.equal(decide(leg('116', 'Prolongamento - total', '13', 'total=0.5'), live, { settled: true }), 'lost');
  // Over 1.5: not yet (one goal so far), and not with the whole match's 3 goals.
  assert.equal(decide(leg('116', 'Prolongamento - total', '12', 'total=1.5'), live, { settled: true }), null);
  // 1x2 of extra time: only once it is over.
  assert.equal(decide(leg('113', 'Prolongamento - 1x2', '1'), live, { settled: true }), null);
  const over = result(ev('live', { match_stats: JSON.stringify({ corners: [8, 5], yellow: [3, 1], et: [[1, 0], [0, 0]] }) }), 50);
  assert.equal(decide(leg('113', 'Prolongamento - 1x2', '1'), over, { settled: true }), 'won');
  assert.equal(decide(leg('116', 'Prolongamento - total', '13', 'total=1.5'), over, { settled: true }), 'won');
  assert.equal(decide(leg('117', 'Prolongamento - handicap', '1715', 'hcp=-0.5'), over, { settled: true }), 'lost');
  assert.equal(decide(leg('463', 'Prolongamento - hipótese dupla', '9'), over, { settled: true }), 'won');
  // Its 1st half: 1-0, decided at its break (33).
  assert.equal(decide(leg('119', 'Prolongamento 1ª parte - 1x2', '1'), result(ev('live'), 33), { settled: true }), 'won');
  // A team's total in extra time.
  assert.equal(decide(leg('1266', 'Prolongamento - SC Vianense total', '12', 'total=0.5'), live, { settled: true }), 'won');
  assert.equal(decide(leg('1267', 'Prolongamento - CD Mafra total', '13', 'total=0.5'), over, { settled: true }), 'won');
  // Corners and cards of extra time (from the timeline): 3 corners, 1 yellow.
  assert.equal(decide(leg('9001', 'Prolongamento - total de cantos', '12', 'total=2.5'), live, { settled: true }), 'won');
  assert.equal(decide(leg('1283', 'Prolongamento - total de cartões', '13', 'total=1.5'), over, { settled: true }), 'won');
  // Its first goal: the home side.
  assert.equal(decide(leg('115', 'Prolongamento - 1.º golo', '6', '', 'SC Vianense'), live, { settled: true }), 'won');
  assert.equal(decide(leg('115', 'Prolongamento - 1.º golo', '8', '', 'nenhum'), live, { settled: true }), 'lost');
  // "Qualificar-se": after extra time, its winner; with a shootout, the shootout's.
  const done = result(ev('finished'), 110);
  assert.equal(decide(leg('2', 'Qualificar-se', '4', '', 'SC Vianense'), done), 'won');
  const pens = result(ev('finished', { home_score: 1, away_score: 1, match_stats: JSON.stringify({ pens: [3, 4] }) }), 120);
  assert.equal(decide(leg('2', 'Qualificar-se', '4', '', 'SC Vianense'), pens), 'lost');
  assert.equal(decide(leg('2', 'Qualificar-se', '5', '', 'CD Mafra'), pens), 'won');
  // 90 minutes only (maybe a two-legged tie): the operator.
  assert.equal(decide(leg('2', 'Qualificar-se', '4', '', 'SC Vianense'), result({ sport: 'futebol', status: 'finished', home_score: 2, away_score: 0, home: 'A', away: 'B' }, 100)), null);
  // A market that includes extra time still reads the whole match.
  assert.equal(decide(leg('9002', 'Vencedor (inclui prolongamento)', '4'), done), 'won');
});

test('straight to penalties with BETBY still on "2nd half": inferred from the closed 1X2 and the open "Qualificar-se" (or a shootout period)', () => {
  const db = bbDb();
  const a = structuredClone(liverpool);
  a.score = { ...a.score, home_score: '1', away_score: '1' };
  a.state = { status: 1, match_status: 7, clock: { match_time: '90:00', stopped: true, timestamp: NOW } };
  a.markets = { 1: { '': { 1: { k: '2.5', b: 1 }, 2: { k: '3.0', b: 1 }, 3: { k: '2.9', b: 1 } } }, 18: a.markets[18], 2: { '': { 4: { k: '3.5' }, 5: { k: '1.3' } } } };
  const feed = createBetbyFeed(db, { betby: fakeBetby([a]), now: () => NOW });
  feed.sync();
  const id = db.prepare("SELECT id FROM events WHERE source = 'betby'").get().id;
  const gone = feed.goneOf(id);
  assert.ok(gone.has('1x2|1') && gone.has('ou|O4.5'), [...gone].join(' '));
  // Same moment in a 2nd half still going (1X2 open): nothing hidden for this reason.
  const db2 = bbDb();
  const b = structuredClone(a); b.markets[1] = { '': { 1: { k: '2.5' }, 2: { k: '3.0' }, 3: { k: '2.9' } } };
  const f2 = createBetbyFeed(db2, { betby: fakeBetby([b]), now: () => NOW });
  f2.sync();
  const id2 = db2.prepare("SELECT id FROM events WHERE source = 'betby'").get().id;
  assert.ok(!f2.goneOf(id2)?.has('1x2|1'));
  // A shootout period in the score: penalties.
  const db3 = bbDb();
  const c = structuredClone(b); c.score.period_scores = [...c.score.period_scores, { match_status_code: 50, number: 5, home_score: 2, away_score: 1 }];
  const f3 = createBetbyFeed(db3, { betby: fakeBetby([c]), now: () => NOW });
  f3.sync();
  assert.ok(f3.goneOf(db3.prepare("SELECT id FROM events WHERE source = 'betby'").get().id).has('1x2|1'));
});
