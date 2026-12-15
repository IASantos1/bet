import fs from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, nowIso, getSetting, setSetting } from '../server/db.js';
import { createIgContent, checkCaption, saveIgConfig, igConfig, dedupeKey, compactStats, artPrompt, colourName } from '../server/igcontent.js';
import { renderBanner, renderStory, storySvg } from '../server/igbanner.js';

const H = 3_600_000;
const T0 = Date.parse('2026-12-15T11:00:00Z'); // 11:00 in Lisbon (winter, UTC+0)

function setup({ now = T0, insights = null, badges = null, art = null, design = 'template', read = null, localImage = null } = {}) {
  const db = openDb(':memory:');
  saveIgConfig(db, { design });
  let clock = now;
  const game = (home, away, competition, inHours, odds = [141, 510, 690], fields = {}) => {
    const id = Number(db.prepare(`INSERT INTO events (sport, competition, home, away, start_time, status, source, featured, created_at, updated_at)
      VALUES ('futebol', ?, ?, ?, ?, 'scheduled', 'manual', ?, ?, ?)`).run(competition, home, away, new Date(clock + inHours * H).toISOString(), fields.featured ? 1 : 0, nowIso(), nowIso()).lastInsertRowid);
    const ins = db.prepare("INSERT INTO selections (event_id, market, code, odds_x100, active) VALUES (?, '1x2', ?, ?, 1)");
    ['1', 'X', '2'].forEach((c, i) => { if (odds[i]) ins.run(id, c, odds[i]); });
    return id;
  };
  const openaiCalls = [];
  let answer = null;
  const imageCalls = [];
  const readCalls = [];
  const openai = {
    enabled: true, model: 'test-model',
    async json(req) {
      if (req.name === 'poster_read') { readCalls.push(req); const r = typeof read === 'function' ? read(readCalls.length) : read; if (r instanceof Error) throw r; return { data: r, model: 'test-model' }; }
      openaiCalls.push(req); if (answer instanceof Error) throw answer; return { data: typeof answer === 'function' ? answer(req) : answer, model: 'test-model' };
    },
    async image(req) { imageCalls.push(req); if (art instanceof Error) throw art; return { png: Buffer.from(art || 'png-bytes'), model: 'test-image' }; },
  };
  const drawn = [];
  const meta = [];
  let metaPlan = {};
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(String(url));
    const params = init.body ? Object.fromEntries(init.body) : Object.fromEntries(u.searchParams);
    meta.push({ method: init.method || 'GET', path: u.pathname.replace('/v27.0/', ''), params });
    const ok = (b) => ({ ok: true, text: async () => (typeof b === 'string' ? b : JSON.stringify(b)) });
    const fail = (msg) => ({ ok: false, status: 400, text: async () => JSON.stringify({ error: { message: msg, code: 9007 } }) });
    const p = u.pathname.replace('/v27.0/', '');
    if (u.hostname === 'badges.test') return { ok: true, arrayBuffer: async () => Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]).buffer };
    if (p.endsWith('/content_publishing_limit')) return ok({ data: [{ quota_usage: 1, config: { quota_total: 100 } }] });
    if (p === '17841400008460056/media' && (init.method || 'GET') === 'POST') return metaPlan.containerFail ? fail(metaPlan.containerFail) : ok('{"id":17999000111222333}');
    if (p === '17999000111222333') return ok({ status_code: metaPlan.containerStatus || 'FINISHED' });
    if (p === '17841400008460056/media_publish') return metaPlan.publishFail ? fail(metaPlan.publishFail) : ok('{"id":18000000000000001}');
    if (p === '18000000000000001') return ok({ permalink: 'https://www.instagram.com/p/ABC/', timestamp: '2026-12-15T11:00:05+0000' });
    if (p === '17841400008460056/media') return ok({ data: [{ id: '18000000000000002', caption: metaPlan.liveCaption || '', permalink: 'https://www.instagram.com/p/LIVE/' }] });
    throw new Error(`unexpected Meta call ${p}`);
  };
  const tokenStore = () => ({
    read: () => ({ accessToken: 'stored-token', userId: '17841400008460056', instagramAccounts: [{ id: '17841400008460056', username: 'bet62_' }] }),
    status: () => ({ connected: true, instagramAccounts: [{ id: '17841400008460056', username: 'bet62_' }] }),
  });
  const igc = createIgContent(db, {
    openai, fetchImpl, tokenStore, publicBase: 'https://bet62.plus', now: () => clock, sleep: async () => {},
    render: () => Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
    renderStoryImpl: (g) => { drawn.push(g); return Buffer.from([0xff, 0xd8, 0xff, 0xd9]); },
    insightsOf: async () => insights, badgesOf: () => badges, localImage,
  });
  return {
    db, igc, game, meta, openaiCalls, imageCalls, readCalls, drawn,
    answer: (a) => { answer = a; }, plan: (p) => { metaPlan = p; },
    tick: (ms) => { clock += ms; }, setOdds: (id, code, x100) => db.prepare("UPDATE selections SET odds_x100 = ? WHERE event_id = ? AND market = '1x2' AND code = ?").run(x100, id, code),
  };
}
const caption = (home, away, extra = '') => `${home} recebe o ${away} hoje! Quem leva a melhor? ${extra} #BET62 #Futebol`;

test('captions: only the game\'s own prices and hour, no promises, 18+ always there', () => {
  const g = { home: 'SL Benfica', away: 'SC Braga', start_time: '2026-12-15T20:45:00Z', odds: { 1: 1.41, X: 5.1, 2: 6.9 } };
  const ok = checkCaption('SL Benfica x SC Braga às 20:45! Benfica a 1.41, Braga a 6,90. #BET62', g);
  assert.equal(ok.ok, true, ok.problems.join());
  assert.match(ok.caption, /18\+ · Jogue com responsabilidade\.$/);
  assert.match(checkCaption('SL Benfica x SC Braga, Benfica a 1.55! #BET62', g).problems.join(), /não é odd do jogo: 1\.55/);
  assert.match(checkCaption('SL Benfica x SC Braga às 21:00! Vamos lá #BET62', g).problems.join(), /hora que não é a do jogo/);
  assert.match(checkCaption('SL Benfica x SC Braga: vitória garantida do Benfica! #BET62', g).problems.join(), /promete ganhos/);
  assert.match(checkCaption('Grande jogo hoje à noite no estádio, não perca nada disto! #BET62', g).problems.join(), /não menciona as equipas/);
});

test('analysis: real games only, OpenAI picks among them; a bad pick or caption is dropped; approval mode publishes nothing', async () => {
  const { db, igc, game, meta, answer, openaiCalls } = setup();
  const big = game('SL Benfica', 'SC Braga', 'Portugal. Liga Portugal', 9);
  const other = game('Arsenal', 'Chelsea', 'Inglaterra. Premier League', 6);
  game('Clube Pequeno', 'Outro Clube', 'Andorra. Segunda Divisió', 5); // not a promoted league
  game('Porto', 'Sporting', 'Portugal. Liga Portugal', 7, [180, 330, 0]); // no full 1X2
  game('Liverpool', 'Everton', 'Inglaterra. Premier League', 40); // beyond 24 h
  answer({
    analysis: 'O clássico português e o dérbi de Londres são os jogos com mais interesse.',
    posts: [
      { event_id: big, reason: 'Benfica, equipa grande', caption: caption('SL Benfica', 'SC Braga', 'Benfica a 1.41.') },
      { event_id: 999999, reason: 'inventado', caption: caption('Real', 'Barça') },
      { event_id: other, reason: 'dérbi', caption: caption('Arsenal', 'Chelsea', 'Arsenal a 3.20!') }, // 3.20 is not its price
    ],
  });
  const run = await igc.analyse({ trigger: 'manual' });
  assert.equal(run.status, 'done');
  assert.equal(run.considered, 2);
  assert.equal(run.created, 1);
  assert.match(run.analysis, /fora da lista \(id 999999\)/);
  assert.match(run.analysis, /Arsenal - Chelsea: já há um jogo de Futebol neste período — ignorado/); // one per sport
  // OpenAI saw only the two real candidates, with their real prices.
  const sent = JSON.parse(openaiCalls[0].user.slice(openaiCalls[0].user.indexOf('[')));
  assert.deepEqual(sent.map((g) => g.id).sort(), [big, other].sort());
  assert.deepEqual(sent.find((g) => g.id === big).odds, { 1: '1.41', X: '5.10', 2: '6.90' });
  assert.equal(sent.find((g) => g.id === big).desporto, 'Futebol');
  const post = db.prepare('SELECT * FROM ig_posts').get();
  assert.equal(post.status, 'pending');
  assert.equal(post.event_id, big);
  assert.deepEqual(JSON.parse(post.snapshot).odds, { 1: 1.41, X: 5.1, 2: 6.9 });
  assert.equal(meta.length, 0); // approval mode: nothing sent to Meta
  db.close();
});

test('publishing: container → FINISHED → media_publish → permalink; published only with Meta\'s media id; never twice', async () => {
  const { db, igc, game, meta, answer } = setup();
  const id = game('SL Benfica', 'SC Braga', 'Portugal. Liga Portugal', 9);
  answer({ analysis: 'x', posts: [{ event_id: id, reason: 'r', caption: caption('SL Benfica', 'SC Braga') }] });
  await igc.analyse();
  const postId = db.prepare('SELECT id FROM ig_posts').get().id;
  const done = await igc.publish(postId, { actor: 'ana@bet62' });
  assert.equal(done.status, 'published', done.error);
  assert.equal(done.media_id, '18000000000000001');
  assert.equal(done.permalink, 'https://www.instagram.com/p/ABC/');
  const create = meta.find((m) => m.method === 'POST' && m.path.endsWith('/media'));
  assert.match(create.params.image_url, /^https:\/\/bet62\.plus\/ig-media\/[a-f0-9]{36}\.jpg$/);
  assert.equal(done.format, 'story'); // the default: a Story, published as such, with no caption
  assert.equal(create.params.media_type, 'STORIES');
  assert.equal(create.params.caption, undefined);
  assert.equal(create.params.access_token, 'stored-token'); // server-side only
  await assert.rejects(igc.publish(postId), /está "published"/);
  // The same game is not posted again by the next analysis.
  answer({ analysis: 'x', posts: [{ event_id: id, reason: 'r', caption: caption('SL Benfica', 'SC Braga') }] });
  const again = await igc.analyse();
  assert.equal(again.considered, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM ig_posts').get().n, 1);
  // The history has each step.
  assert.deepEqual(db.prepare('SELECT action FROM ig_log WHERE post_id = ? ORDER BY id').all(postId).map((r) => r.action), ['criada', 'publicacao_iniciada', 'publicada']);
  db.close();
});

test('outdated odds or kick-off too close: never published, marked outdated, can be redone with today\'s prices', async () => {
  const { db, igc, game, meta, answer, setOdds } = setup();
  const id = game('SL Benfica', 'SC Braga', 'Portugal. Liga Portugal', 9);
  answer({ analysis: 'x', posts: [{ event_id: id, reason: 'r', caption: caption('SL Benfica', 'SC Braga', 'Benfica a 1.41.') }] });
  await igc.analyse();
  const postId = db.prepare('SELECT id FROM ig_posts').get().id;
  setOdds(id, '1', 145);
  const p = await igc.publish(postId);
  assert.equal(p.status, 'stale');
  assert.match(p.error, /odds mudaram: 1 1\.41 → 1\.45/);
  assert.equal(meta.length, 0);
  // Redo: a new post with the current price (OpenAI asked for that game only).
  answer((req) => ({ analysis: 'x', posts: [{ event_id: id, reason: 'r', caption: caption('SL Benfica', 'SC Braga', 'Benfica a 1.45.') }] }));
  const fresh = await igc.redo(postId);
  assert.equal(fresh.status, 'pending');
  assert.deepEqual(JSON.parse(fresh.snapshot).odds, { 1: 1.45, X: 5.1, 2: 6.9 });
  db.close();
});

test('a failed publish is recorded and can be retried; an error after Meta already published is confirmed on the account, not repeated', async () => {
  const { db, igc, game, meta, answer, plan } = setup();
  saveIgConfig(db, { format: 'feed' }); // a feed post: found again on the account by its caption
  const id = game('SL Benfica', 'SC Braga', 'Portugal. Liga Portugal', 9);
  answer({ analysis: 'x', posts: [{ event_id: id, reason: 'r', caption: caption('SL Benfica', 'SC Braga') }] });
  await igc.analyse();
  const postId = db.prepare('SELECT id FROM ig_posts').get().id;
  plan({ containerFail: 'Only photo or video can be accepted as media type.' });
  const failed = await igc.publish(postId);
  assert.equal(failed.status, 'failed');
  assert.match(failed.error, /Only photo or video/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM ig_log WHERE action = 'publicacao_falhou'").get().n, 1);
  // Retry: Meta answers media_publish with an error, but the container says PUBLISHED and the post is on the account.
  const cap = db.prepare('SELECT caption FROM ig_posts WHERE id = ?').get(postId).caption;
  plan({ publishFail: 'The media is not ready for publishing', containerStatus: 'FINISHED' });
  const retry = igc.publish(postId);
  // (The container reports FINISHED before publishing, then PUBLISHED when asked after the error.)
  plan({ publishFail: 'Fatal', containerStatus: 'FINISHED', liveCaption: cap });
  const r = await retry;
  assert.equal(r.status, 'failed'); // still FINISHED after the error: not published, so not claimed
  plan({ containerStatus: 'PUBLISHED', liveCaption: cap });
  const ok = await igc.publish(postId);
  assert.equal(ok.status, 'published');
  assert.equal(ok.media_id, '18000000000000002');
  assert.equal(meta.filter((m) => m.path.endsWith('/media_publish')).length, 1); // no second publish call
  db.close();
});

test('automatic mode publishes right after the analysis; approval mode never does', async () => {
  const { db, igc, game, meta, answer } = setup();
  const id = game('SL Benfica', 'SC Braga', 'Portugal. Liga Portugal', 9);
  const id2 = game('Arsenal', 'Chelsea', 'Inglaterra. Premier League', 6);
  answer((req) => {
    const list = JSON.parse(req.user.slice(req.user.indexOf('[')));
    return { analysis: 'x', posts: list.slice(0, 1).map((g) => ({ event_id: g.id, reason: 'r', caption: caption(g.casa, g.fora) })) };
  });
  saveIgConfig(db, { postsPerRun: 1 });
  await igc.analyse();
  assert.equal(meta.length, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM ig_posts WHERE status = 'pending'").get().n, 1);
  // An operations login cannot switch automatic publishing on; a technical admin can.
  assert.throws(() => saveIgConfig(db, { mode: 'auto' }, { canAuto: false }), /administrador técnico/);
  saveIgConfig(db, { mode: 'auto' }, { canAuto: true });
  await igc.analyse();
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM ig_posts WHERE status = 'published'").get().n, 1);
  assert.ok([id, id2].includes(db.prepare("SELECT event_id FROM ig_posts WHERE status = 'published'").get().event_id));
  db.close();
});

test('schedule: each configured Lisbon time runs once a day; off does nothing; a missing OpenAI key fails the run and it can be repeated', async () => {
  const { db, igc, game, tick, answer } = setup();
  game('SL Benfica', 'SC Braga', 'Portugal. Liga Portugal', 9);
  saveIgConfig(db, { times: ['11:00', '17:00'] });
  assert.equal(await igc.tick(), null); // switched off
  saveIgConfig(db, { enabled: true });
  answer({ analysis: 'nada a publicar', posts: [] });
  const run = await igc.tick();
  assert.equal(run.slot, '11:00');
  assert.equal(await igc.tick(), null); // the same slot, the same day: once
  tick(5 * H + 60_000); // 16:01 → nothing; 17:00 → runs
  assert.equal(await igc.tick(), null);
  tick(59 * 60_000);
  assert.equal((await igc.tick()).slot, '17:00');
  assert.equal(igConfig(db).timezone, 'Europe/Lisbon');
  answer(new Error('OPENAI_API_KEY em falta no Railway.'));
  const failed = await igc.analyse({ trigger: 'manual' });
  assert.equal(failed.status, 'failed');
  assert.match(failed.error, /OPENAI_API_KEY/);
  answer({ analysis: 'ok', posts: [] });
  assert.equal((await igc.analyse({ trigger: 'repetir' })).status, 'done');
  db.close();
});

test('the same game from two feeds is one game (one post)', () => {
  const a = { home: 'SL Benfica', away: 'SC Braga', start_time: '2026-12-15T20:45:00Z' };
  assert.equal(dedupeKey(a), dedupeKey({ ...a, start_time: '2026-12-15T20:50:00Z' }));
  assert.notEqual(dedupeKey(a), dedupeKey({ ...a, start_time: '2026-12-16T20:45:00Z' }));
});

test('banner: a real 1080×1350 JPEG', () => {
  const jpg = renderBanner({ competition: 'Portugal. Liga Portugal', home: 'SL Benfica', away: 'SC Braga', startTime: '2026-12-15T20:45:00Z', odds: { 1: 1.41, X: 5.1, 2: 6.9 } }, { now: T0 });
  assert.equal(jpg[0], 0xff); assert.equal(jpg[1], 0xd8); // JPEG
  const sof = jpg.indexOf(Buffer.from([0xff, 0xc0]));
  assert.equal(jpg.readUInt16BE(sof + 5), 1350);
  assert.equal(jpg.readUInt16BE(sof + 7), 1080);
});

test('feed format: a 4:5 post published with its caption', async () => {
  const { db, igc, game, meta, answer } = setup();
  saveIgConfig(db, { format: 'feed' });
  const id = game('SL Benfica', 'SC Braga', 'Portugal. Liga Portugal', 9);
  answer({ analysis: 'x', posts: [{ event_id: id, reason: 'r', caption: caption('SL Benfica', 'SC Braga') }] });
  await igc.analyse();
  const post = await igc.publish(db.prepare('SELECT id FROM ig_posts').get().id);
  assert.equal(post.status, 'published');
  assert.equal(post.format, 'feed');
  const create = meta.find((m) => m.method === 'POST' && m.path.endsWith('/media'));
  assert.equal(create.params.caption, post.caption);
  assert.equal(create.params.media_type, undefined);
  db.close();
});

test('Story: real stats (GOAL API) to OpenAI and on the image, both badges downloaded, the AI scene behind', async () => {
  const insights = {
    form: { home: { games: [{ result: 'W' }, { result: 'W' }, { result: 'D' }, { result: 'L' }, { result: 'W' }] }, away: { games: [{ result: 'L' }, { result: 'L' }, { result: 'D' }] } },
    standings: { rows: [{ position: 2, team: 'Benfica', points: 30 }, { position: 5, team: 'Braga', points: 22 }] },
    h2h: { total: 6, homeWins: 4, draws: 1, awayWins: 1 },
  };
  const { db, igc, game, answer, openaiCalls, imageCalls, drawn } = setup({ insights, badges: { home: 'https://badges.test/benfica.png', away: 'https://badges.test/braga.png' } });
  const id = game('SL Benfica', 'SC Braga', 'Portugal. Liga Portugal', 9);
  answer({ analysis: 'x', posts: [{ event_id: id, reason: 'r', caption: caption('SL Benfica', 'SC Braga', '4 vitórias em 6 jogos no confronto direto.') }] });
  const run = await igc.analyse();
  assert.equal(run.created, 1, run.analysis);
  // OpenAI analysed the real stats.
  const sent = JSON.parse(openaiCalls[0].user.slice(openaiCalls[0].user.indexOf('[')));
  assert.deepEqual(sent[0].estatisticas_reais.ultimos_5, { casa: 'VVEDV', fora: 'DDE' });
  assert.deepEqual(sent[0].estatisticas_reais.confronto_direto, { total: 6, homeWins: 4, draws: 1, awayWins: 1 });
  // The image: AI scene + badges + stats, all real data drawn by us.
  const g = drawn[0];
  assert.match(g.art, /^data:image\/png;base64,/);
  assert.match(g.homeLogo, /^data:image\/png;base64,/);
  assert.match(g.awayLogo, /^data:image\/png;base64,/);
  assert.deepEqual(g.stats, { form: { home: ['W', 'W', 'D', 'L', 'W'], away: ['L', 'L', 'D'] }, table: { home: { position: 2, points: 30 }, away: { position: 5, points: 22 } }, h2h: { total: 6, homeWins: 4, draws: 1, awayWins: 1 } });
  assert.deepEqual(g.odds, { 1: 1.41, X: 5.1, 2: 6.9 });
  // The scene prompt (default style: crests only): an empty stadium, no people, never text or badges.
  assert.match(imageCalls[0].prompt, /EMPTY — absolutely no people/);
  assert.doesNotMatch(imageCalls[0].prompt, /fictional|packed/);
  assert.match(imageCalls[0].prompt, /Absolutely no text, letters, numbers, logos or crests/);
  const post = db.prepare('SELECT snapshot, model, format FROM ig_posts').get();
  assert.equal(post.format, 'story');
  assert.equal(post.model, 'test-model + test-image');
  assert.deepEqual(JSON.parse(post.snapshot).stats.h2h.total, 6);
  db.close();
});

test('Story: when the AI image fails the stadium is used and the run says so; no stats, no badges → simply not shown', async () => {
  const { db, igc, game, answer, drawn } = setup({ art: new Error('OpenAI imagem 400: billing hard limit reached') });
  const id = game('Arsenal', 'Chelsea', 'Inglaterra. Premier League', 6);
  answer({ analysis: 'x', posts: [{ event_id: id, reason: 'r', caption: caption('Arsenal', 'Chelsea') }] });
  const run = await igc.analyse();
  assert.equal(run.created, 1);
  assert.match(run.analysis, /imagem IA indisponível \(OpenAI imagem 400: billing hard limit reached\)/);
  assert.match(run.analysis, /sem emblemas/);
  assert.equal(drawn[0].art, null);
  assert.equal(drawn[0].stats, null);
  db.close();
});

test('stats are only what GOAL API gave; kit colours become words; the Story renders as a real 1080×1920 JPEG', () => {
  assert.equal(compactStats(null, { home: 'A', away: 'B' }), null);
  assert.equal(compactStats({ form: null, standings: null, h2h: null }, { home: 'A', away: 'B' }), null);
  assert.deepEqual(compactStats({ standings: { rows: [{ position: 1, team: 'Al Nassr', points: 40 }] } }, { home: 'Al-Fayha FC', away: 'Al Nassr Club' }), { table: { home: null, away: { position: 1, points: 40 } } });
  assert.equal(colourName('#e30613'), 'red');
  assert.equal(colourName('#ffffff'), 'white');
  assert.match(artPrompt(['#e30613', '#ffffff'], ['#ffffff', '#000000', 'stripes:#000000']), /red shirt with white details.*white and black vertical-striped shirt/);
  assert.match(artPrompt(null, null), /light-coloured shirt.*dark-coloured shirt/);
  const svg = storySvg({ competition: 'Liga', home: 'A', away: 'B', startTime: '2026-12-15T20:45:00Z', odds: { 1: 2, X: 3, 2: 4 }, art: 'javascript:alert(1)', homeLogo: 'https://evil.test/x.png' }, { now: T0 });
  assert.ok(!svg.includes('javascript:') && !svg.includes('evil.test')); // only data: images are embedded
  const jpg = renderStory({ competition: 'Portugal. Liga Portugal', home: 'SL Benfica', away: 'SC Braga', startTime: '2026-12-15T20:45:00Z', odds: { 1: 1.41, X: 5.1, 2: 6.9 },
    stats: { form: { home: ['W', 'D'], away: ['L'] }, h2h: { total: 2, homeWins: 1, draws: 0, awayWins: 1 } } }, { now: T0 });
  const sof = jpg.indexOf(Buffer.from([0xff, 0xc0]));
  assert.equal(jpg.readUInt16BE(sof + 5), 1920);
  assert.equal(jpg.readUInt16BE(sof + 7), 1080);
});

test('a lost answer on a Story: the container PUBLISHED is Meta\'s confirmation (never published twice)', async () => {
  const { db, igc, game, meta, answer, plan } = setup();
  const id = game('SL Benfica', 'SC Braga', 'Portugal. Liga Portugal', 9);
  answer({ analysis: 'x', posts: [{ event_id: id, reason: 'r', caption: caption('SL Benfica', 'SC Braga') }] });
  await igc.analyse();
  const postId = db.prepare('SELECT id FROM ig_posts').get().id;
  plan({ containerStatus: 'PUBLISHED' });
  const p = await igc.publish(postId);
  assert.equal(p.status, 'published');
  assert.equal(meta.filter((m) => m.path.endsWith('/media_publish')).length, 0);
  db.close();
});

test('one analysis at a time; the panel starts it in the background', async () => {
  const { db, igc, game, answer } = setup();
  game('SL Benfica', 'SC Braga', 'Portugal. Liga Portugal', 9);
  let release;
  answer(() => new Promise((r) => { release = () => r({ analysis: 'x', posts: [] }); }));
  assert.equal(igc.analyseInBackground({ trigger: 'manual' }), true);
  assert.equal(igc.overview().running, true);
  assert.equal(igc.analyseInBackground({ trigger: 'manual' }), false);
  await assert.rejects(igc.analyse(), /Já está a correr/);
  await new Promise((r) => setTimeout(r, 10));
  release();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(igc.overview().running, false);
  db.close();
});

// ---------- the poster OpenAI draws whole ----------
const ICON = fs.readFileSync(new URL('../public/icon-192.png', import.meta.url));
const goodRead = { home_team: 'SL BENFICA', away_team: 'SC BRAGA', date: 'HOJE, 15/12', time: '20:00', odds_1: '1.41', odds_x: '5.10', odds_2: '6.90', form_home: 'V V E', form_away: 'D', goals_home: '5 | 2', goals_away: '0 | 1', has_18_plus: true };
const aiInsights = { form: { home: { games: [{ result: 'W', score: '2-0', home: true }, { result: 'W', score: '1-2', home: false }, { result: 'D', score: '1-1', home: true }] }, away: { games: [{ result: 'L', score: '0-1', home: true }] } } };

test('AI poster: drawn by OpenAI with the exact data and the crests as references, read back and checked — then it can be approved', async () => {
  const { db, igc, game, answer, imageCalls, readCalls, meta } = setup({ design: 'ai', art: ICON, read: goodRead, insights: aiInsights, badges: { home: 'https://badges.test/a.png', away: 'https://badges.test/b.png' } });
  const id = game('SL Benfica', 'SC Braga', 'Portugal. Liga Portugal', 9);
  answer({ analysis: 'x', posts: [{ event_id: id, reason: 'r', caption: caption('SL Benfica', 'SC Braga') }] });
  const run = await igc.analyse();
  assert.equal(run.created, 1, run.analysis);
  const prompt = imageCalls[0].prompt;
  for (const t of ['"LIGA PORTUGAL"', '"SL BENFICA"', '"SC BRAGA"', '"HOJE, 15/12"', '"20:00"', '"1.41"', '"5.10"', '"6.90"', '"V", "V", "E"', 'Golos: 5 | Sofridos: 2', '"APOSTAS COM RESPONSABILIDADE"', '"18+"', 'ABSOLUTELY NO PEOPLE', 'two club crests, large and glowing', 'LARGE (each about a third']) {
    assert.ok(prompt.includes(t), `prompt has ${t}`);
  }
  assert.match(prompt, /copied faithfully from the reference images/);
  assert.equal(imageCalls[0].references.length, 2);
  assert.equal(imageCalls[0].quality, 'high');
  assert.equal(readCalls.length, 1);
  assert.equal(readCalls[0].user[1].type, 'image_url');
  const post = db.prepare('SELECT id, verify, image FROM ig_posts').get();
  assert.deepEqual(JSON.parse(post.verify), { ok: true, problems: [], attempts: 1, design: 'ai' });
  const jpg = Buffer.from(post.image);
  const sof = jpg.indexOf(Buffer.from([0xff, 0xc0]));
  assert.equal(jpg.readUInt16BE(sof + 5), 1920); // placed whole on a 9:16 Story
  const done = await igc.publish(post.id);
  assert.equal(done.status, 'published');
  assert.ok(meta.some((m) => m.path.endsWith('/media_publish')));
  db.close();
});

test('AI poster with a wrong number: tried twice, kept with its problems, approval refused, can be redone', async () => {
  const wrong = { ...goodRead, odds_1: '1.44' };
  const { db, igc, game, answer, imageCalls, meta } = setup({ design: 'ai', art: ICON, read: wrong, insights: aiInsights });
  const id = game('SL Benfica', 'SC Braga', 'Portugal. Liga Portugal', 9);
  answer({ analysis: 'x', posts: [{ event_id: id, reason: 'r', caption: caption('SL Benfica', 'SC Braga') }] });
  const run = await igc.analyse();
  assert.equal(imageCalls.length, 2);
  assert.match(run.analysis, /tentativa 2\) não confere — odd 1: mostra "1\.44" em vez de 1\.41/);
  assert.match(imageCalls[0].prompt, /no club crests/); // no badges: no crests asked for (never invented)
  const post = db.prepare('SELECT id, verify FROM ig_posts').get();
  assert.equal(JSON.parse(post.verify).ok, false);
  await assert.rejects(igc.publish(post.id), /não confere com os dados \(odd 1/);
  assert.equal(meta.length, 0);
  const again = await igc.redo(post.id);
  assert.equal(again.status, 'pending');
  assert.equal(db.prepare('SELECT status FROM ig_posts WHERE id = ?').get(post.id).status, 'stale');
  db.close();
});

test('AI poster unavailable (no credit / no model access): our BET62 layout is used and the run says why', async () => {
  const { db, igc, game, answer, drawn } = setup({ design: 'ai', art: new Error('OpenAI imagem 403: organization must be verified'), read: goodRead });
  const id = game('SL Benfica', 'SC Braga', 'Portugal. Liga Portugal', 9);
  answer({ analysis: 'x', posts: [{ event_id: id, reason: 'r', caption: caption('SL Benfica', 'SC Braga') }] });
  const run = await igc.analyse();
  assert.match(run.analysis, /cartaz IA indisponível \(OpenAI imagem 403: organization must be verified\) — usado o modelo BET62/);
  assert.equal(drawn.length, 1);
  assert.equal(JSON.parse(db.prepare('SELECT verify FROM ig_posts').get().verify).design, 'template');
  db.close();
});

test('poster check: odds, time, date, teams, form, goals and 18+ must all match', async () => {
  const { checkPoster, posterFacts } = await import('../server/igcontent.js');
  const f = { league: 'LIGA PORTUGAL', home: 'SL BENFICA', away: 'SC BRAGA', day: 'HOJE, 15/12', time: '20:00', odds: { 1: '1.41', X: '5.10', 2: '6.90' }, formHome: 'VVE', formAway: 'D', goalsHome: { for: 5, against: 2 }, goalsAway: { for: 0, against: 1 } };
  assert.deepEqual(checkPoster(goodRead, f), { ok: true, problems: [] });
  assert.equal(checkPoster({ ...goodRead, odds_x: '5,10' }, f).ok, true); // a comma is the same number
  const bad = checkPoster({ ...goodRead, time: '21:00', form_away: 'V', goals_home: '4 | 2', has_18_plus: false, away_team: 'SPORTING' }, f);
  assert.equal(bad.ok, false);
  assert.equal(bad.problems.length, 5);
  assert.equal(posterFacts({ ev: { competition: 'Inglaterra. Premier League', start_time: '2026-12-15T20:00:00Z' }, home: 'Arsenal', away: 'Chelsea', odds: { 1: 2, X: 3.4, 2: 3.6 } }, null, T0).league, 'PREMIER LEAGUE');
});

test('the poster\'s analysis line: OpenAI writes it from the real data; any position, price or hour must be real', async () => {
  const { checkBannerText } = await import('../server/igcontent.js');
  const g = { home: 'Al-Fateh SC', away: 'Al-Kholood', start_time: '2026-12-16T14:30:00Z', odds: { 1: 2.72, X: 3.7, 2: 2.34 } };
  const stats = { table: { home: { position: 16, points: 9 }, away: { position: 9, points: 19 } } };
  const ok = checkBannerText('O Al-Fateh SC (16.º) luta para sair da zona de despromoção frente ao Al-Kholood (9.º).', g, stats);
  assert.equal(ok.ok, true, ok.problems.join());
  assert.match(checkBannerText('O Al-Fateh SC (14.º) recebe o Al-Kholood (9.º) num jogo decisivo.', g, stats).problems.join(), /posição que não é a das equipas: 14\.º/);
  assert.match(checkBannerText('O Al-Fateh SC paga 3.10 e é vitória garantida frente ao Al-Kholood.', g, stats).problems.join(), /não é odd do jogo: 3\.10.*promete ganhos/);
  assert.match(checkBannerText('Veja mais em https://x.pt #BET62 sobre este jogo do Al-Fateh.', g, stats).problems.join(), /hashtags ou links/);
});

test('the analysis line goes on the poster (template and AI prompt) and the league emblem leads the AI poster', async () => {
  const insights = { standings: { rows: [{ position: 2, team: 'Benfica', points: 30 }, { position: 5, team: 'Braga', points: 22 }] } };
  const { db, igc, game, answer, drawn } = setup({ insights });
  const id = game('SL Benfica', 'SC Braga', 'Portugal. Liga Portugal', 9);
  answer({ analysis: 'x', posts: [{ event_id: id, reason: 'r', caption: caption('SL Benfica', 'SC Braga'), banner_text: 'O SL Benfica (2.º) recebe o SC Braga (5.º) num duelo de topo da Liga Portugal.' }] });
  await igc.analyse();
  assert.equal(drawn[0].bannerText, 'O SL Benfica (2.º) recebe o SC Braga (5.º) num duelo de topo da Liga Portugal.');
  assert.equal(igc.overview().pending[0].game.bannerText, drawn[0].bannerText);
  // An invented position: the poster goes out without the line, and the run says why.
  const id2 = game('Arsenal', 'Chelsea', 'Inglaterra. Premier League', 6);
  answer({ analysis: 'x', posts: [{ event_id: id2, reason: 'r', caption: caption('Arsenal', 'Chelsea'), banner_text: 'O Arsenal (1.º) recebe o Chelsea (3.º) num grande dérbi de Londres.' }] });
  const run = await igc.analyse();
  assert.match(run.analysis, /texto do cartaz recusado \(posição que não é a das equipas: 1\.º/);
  assert.equal(drawn[1].bannerText, null);
  db.close();
  const { posterPrompt } = await import('../server/igcontent.js');
  const f = { league: 'LIGA PORTUGAL', home: 'SL BENFICA', away: 'SC BRAGA', day: 'HOJE, 15/12', time: '20:00', odds: { 1: '1.41', X: '5.10', 2: '6.90' }, formHome: '', formAway: '', bannerText: 'O SL Benfica (2.º) recebe o SC Braga (5.º).' };
  const withEmblem = posterPrompt(f, { crests: true, leagueEmblem: true });
  assert.match(withEmblem, /competition emblem copied faithfully from the third reference image/);
  assert.match(withEmblem, /side by side on ONE line/);
  assert.match(withEmblem, /"ANÁLISE BET62" containing exactly this text.*"O SL Benfica \(2\.º\) recebe o SC Braga \(5\.º\)\."/);
  assert.match(posterPrompt(f, { crests: false }), /competition name "LIGA PORTUGAL"/);
});

test('per time and per sport: each time covers until the next; one poster per sport, big leagues first, medium only without big ones; winner-only markets', async () => {
  const { slotWindow, sportTier } = await import('../server/igcontent.js');
  // 15/12 in Lisbon is UTC+0: 07:00 → 07:00–13:00, 17:00 → 17:00–24:00; by hand: now → midnight.
  const w7 = slotWindow(['07:00', '13:00', '17:00'], '07:00', T0);
  assert.deepEqual([new Date(w7.from).toISOString(), new Date(w7.to).toISOString(), w7.label], ['2026-12-15T07:00:00.000Z', '2026-12-15T13:00:00.000Z', '07:00–13:00']);
  const w17 = slotWindow(['07:00', '13:00', '17:00'], '17:00', T0);
  assert.equal(new Date(w17.to).toISOString(), '2026-12-16T00:00:00.000Z');
  assert.equal(slotWindow(['07:00'], null, T0).label, '11:00–24:00');
  // Summer time: 07:00 Lisbon is 06:00 UTC.
  assert.equal(new Date(slotWindow(['07:00', '13:00'], '07:00', Date.parse('2026-07-01T10:00:00Z')).from).toISOString(), '2026-07-01T06:00:00.000Z');
  assert.equal(sportTier({ sport: 'basquetebol', competition: 'EUA. NBA', home: 'Lakers', away: 'Celtics' }), 'grande');
  assert.equal(sportTier({ sport: 'tenis', competition: 'ATP. Masters Paris', home: 'A', away: 'B' }), 'média');
  assert.equal(sportTier({ sport: 'tenis', competition: 'ITF M15 Antalya', home: 'A', away: 'B' }), null);
  assert.equal(sportTier({ sport: 'hoquei', competition: 'EUA. NHL', home: 'A', away: 'B' }), 'grande');

  const { db, igc, game, answer, openaiCalls, tick } = setup();
  const ins = db.prepare("INSERT INTO selections (event_id, market, code, odds_x100, active) VALUES (?, 'ml', ?, ?, 1)");
  const other = (sport, competition, home, away, inHours, odds) => {
    const id = Number(db.prepare(`INSERT INTO events (sport, competition, home, away, start_time, status, source, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'scheduled', 'manual', ?, ?)`).run(sport, competition, home, away, new Date(T0 + inHours * H).toISOString(), nowIso(), nowIso()).lastInsertRowid);
    ins.run(id, '1', odds[0]); ins.run(id, '2', odds[1]);
    return id;
  };
  const nba = other('basquetebol', 'EUA. NBA', 'Los Angeles Lakers', 'Boston Celtics', 8, [185, 195]);
  other('basquetebol', 'Espanha. ACB', 'Real Madrid', 'Barcelona', 7, [170, 210]); // medium: not while the NBA is there
  const atp = other('tenis', 'ATP. Masters Paris', 'Jannik Sinner', 'Carlos Alcaraz', 4, [172, 210]); // medium, the only tennis → used
  const nhl = other('hoquei', 'EUA. NHL', 'Toronto Maple Leafs', 'Boston Bruins', 20, [190, 190]); // tomorrow morning: outside 17:00–24:00
  const foot = game('SL Benfica', 'SC Braga', 'Portugal. Liga Portugal', 9);
  saveIgConfig(db, { enabled: true, times: ['07:00', '13:00', '17:00'] });
  answer((req) => {
    const list = JSON.parse(req.user.slice(req.user.indexOf('[')));
    return { analysis: 'Um por desporto.', posts: list.map((g) => ({ event_id: g.id, reason: 'r', caption: `${g.casa} x ${g.fora} — hoje, com as odds no site. Aposta com responsabilidade, 18+. #BET62`, banner_text: '' })) };
  });
  tick(6 * H); // 17:00 Lisbon
  const run = await igc.tick();
  assert.equal(run.slot, '17:00');
  const sent = JSON.parse(openaiCalls[0].user.slice(openaiCalls[0].user.indexOf('[')));
  assert.ok(!sent.some((g) => g.competicao === 'Espanha. ACB'), 'medium basketball left out while a big league plays');
  assert.ok(!sent.some((g) => g.id === nhl), 'outside the period');
  assert.match(openaiCalls[0].user, /Período 17:00–24:00/);
  assert.deepEqual(sent.find((g) => g.id === nba).odds, { 1: '1.85', 2: '1.95' }); // no draw
  const posts = db.prepare('SELECT event_id, snapshot FROM ig_posts ORDER BY id').all();
  assert.deepEqual(posts.map((p) => p.event_id).sort(), [foot, nba].sort()); // tennis at +4h (15:00) is before 17:00
  assert.equal(JSON.parse(posts.find((p) => p.event_id === nba).snapshot).market, 'ml');
  void atp;
  db.close();
});

test('a winner-only post stays fresh while its two prices hold, and goes stale when one moves', async () => {
  const { db, igc, answer, meta } = setup();
  const id = Number(db.prepare(`INSERT INTO events (sport, competition, home, away, start_time, status, source, created_at, updated_at)
    VALUES ('basquetebol', 'EUA. NBA', 'Los Angeles Lakers', 'Boston Celtics', ?, 'scheduled', 'manual', ?, ?)`).run(new Date(T0 + 8 * H).toISOString(), nowIso(), nowIso()).lastInsertRowid);
  const ins = db.prepare("INSERT INTO selections (event_id, market, code, odds_x100, active) VALUES (?, 'ml', ?, ?, 1)");
  ins.run(id, '1', 185); ins.run(id, '2', 195);
  answer({ analysis: 'x', posts: [{ event_id: id, reason: 'r', caption: 'Los Angeles Lakers x Boston Celtics! #BET62 #NBA', banner_text: '' }] });
  await igc.analyse();
  const postId = db.prepare('SELECT id FROM ig_posts').get().id;
  assert.equal(igc.freshness(db.prepare('SELECT * FROM ig_posts WHERE id = ?').get(postId)).ok, true);
  db.prepare("UPDATE selections SET odds_x100 = 180 WHERE event_id = ? AND code = '1'").run(id);
  const p = await igc.publish(postId);
  assert.equal(p.status, 'stale');
  assert.match(p.error, /odds mudaram: 1 1\.85 → 1\.80/);
  assert.equal(meta.length, 0);
  db.close();
});

test('badges kept on our server (API-Football, looked up on demand) reach the AI poster as references', async () => {
  const asked = [];
  const { igc, game, answer, imageCalls } = setup({ design: 'ai', art: ICON, read: goodRead, insights: aiInsights,
    badges: { home: '/team-logo/0123456789abcdef0123', away: '/team-logo/abcdefabcdefabcdef01' },
    localImage: async (path) => { asked.push(path); return { type: 'image/png', body: ICON }; } });
  const id = game('SL Benfica', 'SC Braga', 'Portugal. Liga Portugal', 9);
  answer({ analysis: 'x', posts: [{ event_id: id, reason: 'r', caption: caption('SL Benfica', 'SC Braga') }] });
  const run = await igc.analyse();
  assert.equal(run.created, 1, run.analysis);
  assert.deepEqual(asked, ['/team-logo/0123456789abcdef0123', '/team-logo/abcdefabcdefabcdef01']);
  assert.equal(imageCalls[0].references.length, 2, 'both crests sent to OpenAI');
  assert.doesNotMatch(run.analysis, /sem emblema/);
});

test('poster style: "only crests" (default) has no people; "with athletes" when chosen in the configuration or asked for one run', async () => {
  const { posterPrompt, artPrompt: art } = await import('../server/igcontent.js');
  const f = { sport: 'basquetebol', league: 'NBA', home: 'LAKERS', away: 'CELTICS', day: 'HOJE, 15/12', time: '20:00', odds: { 1: '1.85', 2: '1.95' }, formHome: '', formAway: '' };
  const crests = posterPrompt(f, { crests: true });
  assert.match(crests, /ABSOLUTELY NO PEOPLE/);
  assert.doesNotMatch(crests, /fictional|portraits|packed/);
  const noCrests = posterPrompt(f, { crests: false });
  assert.match(noCrests, /team names in huge metallic letters/);
  assert.match(noCrests, /"VS" between the two team names/);
  const players = posterPrompt(f, { crests: true, style: 'players' });
  assert.match(players, /Two fictional basketball players/);
  assert.match(art(null, null, 'hoquei', 'players'), /fictional professional ice hockey players/);
  assert.match(art(null, null, 'hoquei', 'crests'), /An ice hockey arena with the rink lit, EMPTY/);
  // The configuration and a one-run choice (Jarvis: "só com os logos").
  const { db, igc, game, answer, imageCalls } = setup({ design: 'ai', art: ICON, read: goodRead, insights: aiInsights, badges: { home: 'https://badges.test/a.png', away: 'https://badges.test/b.png' } });
  assert.equal(igConfig(db).posterStyle, 'crests');
  saveIgConfig(db, { posterStyle: 'players' });
  const id = game('SL Benfica', 'SC Braga', 'Portugal. Liga Portugal', 9);
  answer({ analysis: 'x', posts: [{ event_id: id, reason: 'r', caption: caption('SL Benfica', 'SC Braga') }] });
  await igc.analyse({ style: 'crests' });
  assert.match(imageCalls[0].prompt, /ABSOLUTELY NO PEOPLE/, 'the one-run choice wins');
  // Redo a post still waiting, with athletes: a new poster, the old one set aside.
  const old = db.prepare('SELECT id FROM ig_posts').get().id;
  await igc.redo(old, { style: 'players' });
  assert.match(imageCalls.at(-1).prompt, /Two fictional footballers/);
  assert.equal(db.prepare('SELECT status FROM ig_posts WHERE id = ?').get(old).status, 'stale');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM ig_posts WHERE status = 'pending'").get().n, 1);
  db.close();
});
