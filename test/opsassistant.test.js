import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOpsAssistant, readAnswer } from '../server/opsassistant.js';
import { openDb, nowIso } from '../server/db.js';
import { seed } from '../server/seed.js';
import { postTransaction } from '../server/wallet.js';
import { tx } from '../server/db.js';

const message = (text, annotations = []) => ({ type: 'message', role: 'assistant', content: [{ type: 'output_text', text, annotations }] });

test('the assistant: our functions when OpenAI asks for them, web search with its sources, drafts as actions', async () => {
  const calls = [];
  const replies = [
    { output: [{ type: 'web_search_call', id: 'ws1', status: 'completed' }, { type: 'function_call', call_id: 'c1', name: 'estatisticas_site', arguments: '{"periodo":"hoje"}' }] },
    { output: [message('Hoje houve **3 registos**. O Benfica joga às 20:45.', [{ type: 'url_citation', url: 'https://www.uefa.com/x', title: 'UEFA' }])] },
  ];
  const openai = { enabled: true, model: 'm', async responses(req) { calls.push(JSON.parse(JSON.stringify(req))); return replies.shift(); } };
  const ran = [];
  const a = createOpsAssistant({ openai, now: () => Date.parse('2026-12-15T18:00:00Z'), tools: {
    estatisticas_site: { description: 'd', parameters: { type: 'object', properties: { periodo: { type: 'string' } } }, run: (args) => { ran.push(args); return { registos_novos: 3 }; } },
    criar_publicacoes_instagram: { description: 'd', run: () => ({ acao: { pagina: 'instagram', tab: 'fila', texto: 'Abrir' } }) },
  } });
  const r = await a.ask({ messages: [{ role: 'user', content: 'Como está o dia? E o jogo do Benfica?' }] });
  assert.equal(r.text, 'Hoje houve **3 registos**. O Benfica joga às 20:45.');
  assert.deepEqual(r.sources, [{ url: 'https://www.uefa.com/x', title: 'UEFA' }]);
  assert.deepEqual(r.used, ['pesquisa na web', 'estatisticas_site']);
  assert.deepEqual(ran, [{ periodo: 'hoje' }]);
  // Tools offered: OpenAI's web search and our functions; the date and time of now went with the question.
  assert.deepEqual(calls[0].tools.map((t) => t.type === 'function' ? t.name : t.type), ['web_search', 'estatisticas_site', 'criar_publicacoes_instagram']);
  assert.match(calls[0].input[0].content, /^\[Agora: .*2026.*\]\nComo está o dia\?/);
  // The second call carries the function's result, after OpenAI's own items.
  const out = calls[1].input.find((i) => i.type === 'function_call_output');
  assert.equal(out.call_id, 'c1');
  assert.deepEqual(JSON.parse(out.output), { registos_novos: 3 });
  assert.ok(calls[1].input.some((i) => i.type === 'function_call' && i.call_id === 'c1'));
  await assert.rejects(createOpsAssistant({ openai: { enabled: false } }).ask({ messages: [{ role: 'user', content: 'olá' }] }), /OPENAI_API_KEY/);
  await assert.rejects(a.ask({ messages: [{ role: 'assistant', content: 'x' }] }), /Escreva uma pergunta/);
  assert.deepEqual(readAnswer({ output_text: 'ok', output: [] }), { text: 'ok', sources: [] });
});

test('in the panel: the site figures reach OpenAI as totals only (no player e-mail or name), and voice works', async () => {
  const realFetch = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (!u.startsWith('https://api.openai.com/')) return realFetch(url, init);
    seen.push({ url: u, body: typeof init.body === 'string' ? init.body : '' });
    const json = (b) => new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (u.endsWith('/v1/audio/transcriptions')) return json({ text: 'quantos registos houve hoje' });
    if (u.endsWith('/v1/audio/speech')) return new Response(Buffer.from('ID3fake'), { status: 200, headers: { 'Content-Type': 'audio/mpeg' } });
    const req = JSON.parse(init.body);
    const out = req.input.find((i) => i.type === 'function_call_output');
    if (!out) return json({ output: [{ type: 'function_call', call_id: 'c1', name: 'estatisticas_site', arguments: '{"periodo":"hoje"}' }] });
    const data = JSON.parse(out.output);
    return json({ output: [message(`Registos hoje: ${data.registos_novos}. Depósitos: ${data.depositos.total_eur} €.`)] });
  };
  process.env.OPENAI_API_KEY = 'sk-test';
  const { createApp } = await import('../server/app.js');
  const db = openDb(':memory:');
  seed(db);
  const now = nowIso();
  const uid = Number(db.prepare("INSERT INTO users (email, name, birthdate, password_hash, created_at) VALUES ('maria.privada@example.pt', 'Maria Privada', '1990-01-01', 'x', ?)").run(now).lastInsertRowid);
  tx(db, () => postTransaction(db, uid, 2_500, 'deposit', 'teste'));
  const server = createApp(db, { loginAttempts: 100 }).listen(0);
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const login = await realFetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@classicbet.local', password: 'admin12345' }) });
    const Cookie = login.headers.get('set-cookie').split(';')[0];
    const post = (p, body) => realFetch(`${base}${p}`, { method: 'POST', headers: { Cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const r = await (await post('/api/admin/assistant/ask', { messages: [{ role: 'user', content: 'Quantos registos houve hoje?' }] })).json();
    assert.equal(r.text, 'Registos hoje: 1. Depósitos: 25 €.');
    assert.deepEqual(r.used, ['estatisticas_site']);
    const sent = seen.map((x) => x.body).join('\n');
    assert.doesNotMatch(sent, /MODO CONVERSA/); // typed questions keep the written style
    assert.ok(!sent.includes('maria.privada') && !sent.includes('Maria Privada'), 'no personal data goes to OpenAI');
    // Voice: the recording becomes the question's text; an answer can be read aloud.
    const t = await (await post('/api/admin/assistant/transcribe', { audio: Buffer.from('fake-webm-audio-bytes').toString('base64'), mime: 'audio/webm;codecs=opus' })).json();
    assert.equal(t.text, 'quantos registos houve hoje');
    const speech = await post('/api/admin/assistant/speak', { text: 'Olá' });
    assert.equal(speech.headers.get('content-type'), 'audio/mpeg');
    // A conversation by voice: what was said → a short spoken answer (voice-mode instructions) → its audio, in one trip.
    seen.length = 0;
    const talk = await (await post('/api/admin/assistant/talk', { audio: Buffer.from('fake-webm-audio-bytes').toString('base64'), mime: 'audio/webm', messages: [] })).json();
    assert.equal(talk.heard, 'quantos registos houve hoje');
    assert.equal(talk.text, 'Registos hoje: 1. Depósitos: 25 €.');
    assert.equal(Buffer.from(talk.audio, 'base64').toString(), 'ID3fake');
    const asked = JSON.parse(seen.find((x) => x.url.endsWith('/v1/responses')).body);
    assert.match(asked.instructions, /MODO CONVERSA POR VOZ/);
    const tts = JSON.parse(seen.find((x) => x.url.endsWith('/v1/audio/speech')).body);
    assert.match(tts.instructions, /português de Portugal/);
    // Not logged in: no assistant.
    assert.equal((await realFetch(`${base}/api/admin/assistant/ask`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 401);
  } finally {
    server.close(); db.close(); globalThis.fetch = realFetch; delete process.env.OPENAI_API_KEY;
  }
});

test('in the panel: asked to create, it acts — the studio tools (new, change the last one, status, to approval) are offered and answer sensibly', async () => {
  const realFetch = globalThis.fetch;
  const asked = [];
  let step = 0;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (!u.startsWith('https://api.openai.com/')) return realFetch(url, init);
    const json = (b) => new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (!u.endsWith('/v1/responses')) return json({}); // the studio's own work runs in the background
    const req = JSON.parse(init.body);
    asked.push(req);
    const outs = req.input.filter((i) => i.type === 'function_call_output').map((o) => JSON.parse(o.output));
    if (step === 0 && !outs.length) return json({ output: [{ type: 'function_call', call_id: 'a', name: 'ver_criacoes', arguments: '{}' }, { type: 'function_call', call_id: 'b', name: 'enviar_imagem_para_aprovacao', arguments: '{}' }] });
    step += 1;
    return json({ output: [message(outs.map((o) => o.mensagem || `estudio:${o.estudio?.length}`).join(' | '))] });
  };
  process.env.OPENAI_API_KEY = 'sk-test';
  const { createApp } = await import('../server/app.js');
  const db = openDb(':memory:');
  seed(db);
  const server = createApp(db, { loginAttempts: 100 }).listen(0);
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const login = await realFetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@classicbet.local', password: 'admin12345' }) });
    const Cookie = login.headers.get('set-cookie').split(';')[0];
    const r = await (await realFetch(`${base}/api/admin/assistant/ask`, { method: 'POST', headers: { Cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'Já está pronta? Manda para aprovação.' }] }) })).json();
    assert.equal(r.text, 'estudio:0 | Ainda não há imagens no Estúdio.');
    const names = asked[0].tools.filter((t) => t.type === 'function').map((t) => t.name);
    for (const n of ['criar_imagem_promocao', 'ver_criacoes', 'enviar_imagem_para_aprovacao', 'mercados_do_jogo', 'procurar_no_feed', 'jogos_liquidados_a_meio']) assert.ok(names.includes(n), n);
    assert.ok(asked[0].tools.find((t) => t.name === 'criar_imagem_promocao').parameters.properties.alterar_ultima);
    assert.match(asked[0].instructions, /FAZ logo/);
  } finally {
    server.close(); db.close(); globalThis.fetch = realFetch; delete process.env.OPENAI_API_KEY;
  }
});

test('in the panel: "corrige" — Jarvis looks first, and closes the stuck games without bets only when asked to confirm', async () => {
  const realFetch = globalThis.fetch;
  let confirm = false;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (!u.startsWith('https://api.openai.com/')) return realFetch(url, init);
    const json = (b) => new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const req = JSON.parse(init.body);
    const out = req.input.find((i) => i.type === 'function_call_output');
    if (!out) return json({ output: [{ type: 'function_call', call_id: 'f', name: 'corrigir_jogos_presos', arguments: JSON.stringify({ confirmar: confirm }) }] });
    return json({ output: [message(out.output)] });
  };
  process.env.OPENAI_API_KEY = 'sk-test';
  const { createApp } = await import('../server/app.js');
  const db = openDb(':memory:');
  seed(db);
  db.prepare("UPDATE events SET status = 'scheduled' WHERE status = 'live'").run(); // the seed's own live games are fresh
  db.prepare("INSERT INTO events (sport, competition, home, away, start_time, status, source, wh_missing_since, created_at, updated_at) VALUES ('futebol', 'Liga', 'A', 'B', ?, 'live', 'betby', ?, ?, ?)")
    .run(new Date(Date.now() - 9 * 3_600_000).toISOString(), new Date(Date.now() - 7 * 3_600_000).toISOString(), nowIso(), nowIso());
  const server = createApp(db, { loginAttempts: 100 }).listen(0);
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const login = await realFetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@classicbet.local', password: 'admin12345' }) });
    const Cookie = login.headers.get('set-cookie').split(';')[0];
    const ask = async (q) => JSON.parse((await (await realFetch(`${base}/api/admin/assistant/ask`, { method: 'POST', headers: { Cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', content: q }] }) })).json()).text);
    const look = await ask('Corrige os jogos presos');
    assert.equal(look.presos, 1);
    assert.equal(look.sem_apostas_a_fechar, 1);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM events WHERE status = 'live'").get().n, 1, 'looking changes nothing');
    confirm = true;
    const done = await ask('Sim, confirma');
    assert.equal(done.fechados, 1);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM events WHERE status = 'live'").get().n, 0);
  } finally {
    server.close(); db.close(); globalThis.fetch = realFetch; delete process.env.OPENAI_API_KEY;
  }
});
