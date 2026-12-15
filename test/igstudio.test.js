import fs from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { createIgStudio, checkStudioTexts } from '../server/igstudio.js';
import { createIgContent } from '../server/igcontent.js';

const ICON = fs.readFileSync(new URL('../public/icon-192.png', import.meta.url));
const PROMOS = { casinoFs: { nome: 'Free Spins casino', tiers: [[20, 100]], spinValue: 0.1, validityDays: 7 } };

function setup({ turns = [], reads = [], image = ICON } = {}) {
  const db = openDb(':memory:');
  const calls = { json: [], image: [], read: [] };
  let t = 0; let r = 0;
  const openai = {
    enabled: true, model: 'test-model',
    async json(req) {
      if (req.name === 'studio_read') { calls.read.push(req); return { data: { texts: reads[Math.min(r++, reads.length - 1)] } }; }
      calls.json.push(req); return { data: turns[Math.min(t++, turns.length - 1)] };
    },
    async image(req) { calls.image.push(req); if (image instanceof Error) throw image; return { png: image, model: 'gpt-image-1' }; },
  };
  const meta = [];
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(String(url)); const p = u.pathname.replace('/v27.0/', '');
    meta.push({ path: p, params: init.body ? Object.fromEntries(init.body) : {} });
    const ok = (b) => ({ ok: true, text: async () => JSON.stringify(b) });
    if (p.endsWith('/content_publishing_limit')) return ok({ data: [{ quota_usage: 0, config: { quota_total: 100 } }] });
    if (p === '1784/media') return ok({ id: 'c1' });
    if (p === 'c1') return ok({ status_code: 'FINISHED' });
    if (p === '1784/media_publish') return ok({ id: 'm1' });
    if (p === 'm1') return ok({ permalink: 'https://www.instagram.com/stories/x/1' });
    throw new Error(`unexpected ${p}`);
  };
  const igContent = createIgContent(db, { openai, fetchImpl, publicBase: 'https://bet62.plus', sleep: async () => {},
    tokenStore: () => ({ read: () => ({ accessToken: 'tok', userId: '1784' }), status: () => ({ connected: true }) }) });
  const studio = createIgStudio(db, { openai, igContent, promotions: () => PROMOS });
  return { db, studio, igContent, calls, meta };
}
const TEXTS = ['BET62', 'Deposita 20 € e ganha 100 Free Spins', 'Aplicam-se termos e condições', '18+', 'Jogue com responsabilidade'];
const gen = (extra = {}) => ({ reply: 'Aqui está o Story.', generate: true, format: 'story', edit_previous: false, title: 'Free Spins 1.º depósito',
  image_prompt: 'A golden casino scene with slot reels.', texts: TEXTS, caption: 'Deposita 20 € e ganha 100 Free Spins! #BET62 #Casino', ...extra });

test('studio texts: every required text on the image, no extra numbers, 18+', () => {
  assert.deepEqual(checkStudioTexts(['BET62', 'DEPOSITA 20€ E GANHA 100 FREE SPINS', 'Aplicam-se termos e condições', '18+', 'Jogue com responsabilidade'], TEXTS), { ok: true, problems: [] });
  const bad = checkStudioTexts(['BET62', 'Deposita 20 € e ganha 150 Free Spins', '18+'], TEXTS);
  assert.equal(bad.ok, false);
  assert.ok(bad.problems.includes('número a mais na imagem: 150'));
  assert.ok(bad.problems.some((p) => /falta ou está diferente: "Jogue com responsabilidade"/.test(p)));
});

test('a conversation: OpenAI asks when a value is missing, then makes the image; it knows the real promotions', async () => {
  const { db, studio, calls } = setup({ turns: [
    { reply: 'Quantas free spins e qual o depósito mínimo?', generate: false, format: 'story', edit_previous: false, title: '', image_prompt: '', texts: [], caption: '' },
    gen(),
  ], reads: [TEXTS] });
  const first = studio.send(null, 'Quero uma promoção de free spins', { actor: 'ana@bet62' });
  await first.pending;
  let chat = studio.chat(first.chatId);
  assert.equal(chat.messages.length, 2);
  assert.equal(chat.messages[1].text, 'Quantas free spins e qual o depósito mínimo?');
  assert.equal(chat.messages[1].image, null);
  assert.match(calls.json[0].system, /"casinoFs":\{"nome":"Free Spins casino","tiers":\[\[20,100\]\]/); // real values to use
  assert.match(calls.json[0].system, /Nunca inventes valores/);
  const second = studio.send(first.chatId, 'Usa a do 1.º depósito', { actor: 'ana@bet62' });
  await second.pending;
  chat = studio.chat(first.chatId);
  const img = chat.messages[3];
  assert.equal(img.status, 'done');
  assert.match(img.image, /\/studio\/messages\/\d+\/image$/);
  assert.equal(img.format, 'story');
  assert.deepEqual(img.verify, { ok: true, problems: [], attempts: 1 });
  assert.equal(chat.title, 'Free Spins 1.º depósito');
  // The image prompt repeats every exact text; the history went to OpenAI.
  assert.match(calls.image[0].prompt, /"Deposita 20 € e ganha 100 Free Spins".*"18\+"/);
  assert.equal(calls.image[0].size, '1024x1536');
  assert.match(calls.json[1].user, /OPERADOR: Quero uma promoção de free spins[\s\S]*DESIGNER: Quantas free spins[\s\S]*OPERADOR: Usa a do 1\.º depósito/);
  const jpg = studio.image(img.id);
  const sof = jpg.indexOf(Buffer.from([0xff, 0xc0]));
  assert.equal(jpg.readUInt16BE(sof + 5), 1920);
  db.close();
});

test('a change edits the last image (sent back as the reference); a feed post is square', async () => {
  const { db, studio, calls } = setup({ turns: [gen(), gen({ edit_previous: true, format: 'feed', reply: 'Mudei o fundo para dourado.' })], reads: [TEXTS] });
  const a = studio.send(null, 'Story de free spins'); await a.pending;
  const b = studio.send(a.chatId, 'Põe o fundo dourado, em quadrado para o feed'); await b.pending;
  assert.equal(calls.image[0].references.length, 0);
  assert.equal(calls.image[1].references.length, 1);
  assert.equal(calls.image[1].references[0].name, 'previous.png');
  assert.equal(calls.image[1].size, '1024x1024');
  const m = studio.chat(a.chatId).messages[3];
  const jpg = studio.image(m.id);
  const sof = jpg.indexOf(Buffer.from([0xff, 0xc0]));
  assert.equal(jpg.readUInt16BE(sof + 5), 1080);
  assert.equal(jpg.readUInt16BE(sof + 7), 1080);
  db.close();
});

test('to approval: only a checked image; then the same approval and confirmed publishing as game posts', async () => {
  const { db, studio, igContent, meta } = setup({ turns: [gen()], reads: [['BET62', 'Deposita 20 € e ganha 150 Free Spins', '18+']] });
  const a = studio.send(null, 'Story de free spins'); await a.pending;
  const bad = studio.chat(a.chatId).messages[1];
  assert.equal(bad.verify.ok, false);
  assert.equal(bad.verify.attempts, 2); // tried again before giving up
  assert.throws(() => studio.toApproval(bad.id), /não conferem.*número a mais na imagem: 150/);
  db.close();

  const s2 = setup({ turns: [gen()], reads: [TEXTS] });
  const c = s2.studio.send(null, 'Story de free spins'); await c.pending;
  const good = s2.studio.chat(c.chatId).messages[1];
  const post = s2.studio.toApproval(good.id, { actor: 'ana@bet62' });
  assert.equal(post.kind, 'promo');
  assert.equal(post.status, 'pending');
  assert.equal(s2.studio.chat(c.chatId).messages[1].postId, post.id);
  assert.throws(() => s2.studio.toApproval(good.id), /já está na fila/);
  const ov = s2.igContent.overview();
  assert.equal(ov.pending[0].kind, 'promo');
  assert.equal(ov.pending[0].promo.title, 'Free Spins 1.º depósito');
  const done = await s2.igContent.publish(post.id, { actor: 'ana@bet62' });
  assert.equal(done.status, 'published');
  assert.equal(s2.meta.find((m) => m.path === '1784/media').params.media_type, 'STORIES');
  s2.db.close();
  void igContent; void meta;
});

test('no OpenAI key: refused; a failed generation is shown in the chat', async () => {
  const db = openDb(':memory:');
  const off = createIgStudio(db, { openai: { enabled: false } });
  assert.throws(() => off.send(null, 'olá'), /OPENAI_API_KEY/);
  db.close();
  const { db: db2, studio } = setup({ turns: [gen()], image: new Error('OpenAI imagem 400: Billing hard limit has been reached') });
  const a = studio.send(null, 'Story de free spins'); await a.pending;
  const m = studio.chat(a.chatId).messages[1];
  assert.equal(m.status, 'failed');
  assert.match(m.text, /Billing hard limit/);
  db2.close();
});
