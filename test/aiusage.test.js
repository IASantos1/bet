import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { createAiUsage, costOf } from '../server/aiusage.js';
import { createOpenAI, modelGone } from '../server/openai.js';

const PNG = Buffer.from('iVBORw0KGgo=', 'base64').toString('base64');
const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });

test('usage: counted per day and feature, with an estimate; the daily caps stop the costly calls', async () => {
  const db = openDb(':memory:');
  let limits = { maxImagesPerDay: 2, maxTextPerDay: 100 };
  const u = createAiUsage(db, { now: () => Date.parse('2026-12-15T12:00:00Z'), limits: () => limits });
  const sent = [];
  const fetchImpl = async (url, init) => {
    sent.push({ url: String(url), body: typeof init.body === 'string' ? JSON.parse(init.body) : null });
    if (String(url).endsWith('/images/generations')) return json({ data: [{ b64_json: PNG }] });
    if (String(url).endsWith('/chat/completions')) return json({ choices: [{ message: { content: '{"ok":true}' } }], usage: { prompt_tokens: 1000, completion_tokens: 500 } });
    return json({ output: [{ type: 'web_search_call' }, { type: 'message', content: [] }], usage: { input_tokens: 2000, output_tokens: 300 } });
  };
  const ai = createOpenAI({ apiKey: 'sk-test', fetchImpl, guard: (k) => u.guard(k), onUsage: (x) => u.record(x) });
  await ai.image({ prompt: 'x', quality: 'high', feature: 'cartaz' });
  await ai.image({ prompt: 'x', quality: 'medium', feature: 'estudio' });
  await assert.rejects(ai.image({ prompt: 'x', feature: 'estudio' }), /Limite diário de imagens IA atingido \(2\)/);
  assert.equal(sent.filter((x) => x.url.includes('images')).length, 2, 'the third picture is not even asked for');
  await ai.json({ system: 's', user: 'u', schema: { type: 'object' }, feature: 'analise' });
  await ai.responses({ instructions: 'i', input: [] });
  const r = u.report();
  assert.equal(r.today.images, 2);
  assert.equal(r.today.texts, 2);
  assert.equal(r.today.searches, 1);
  assert.equal(r.today.byFeature.cartaz.costUsd, 0.2);
  assert.equal(r.today.byFeature.estudio.costUsd, 0.06);
  assert.equal(r.today.byFeature.jarvis.calls, 1);
  assert.ok(r.month.costUsd >= 0.29 && r.month.costUsd < 0.32, String(r.month.costUsd));
  limits = { maxImagesPerDay: 30, maxTextPerDay: 0 }; // 0 = switched off
  await assert.rejects(ai.json({ system: 's', user: 'u', schema: {} }), /pedidos de texto/);
  assert.equal(costOf({ kind: 'speak', chars: 2000 }), 0.03);
  db.close();
});

test('a retired model: the next one is tried and remembered; other errors are not retried', async () => {
  const asked = [];
  const fetchImpl = async (url, init) => {
    const m = typeof init.body === 'string' ? JSON.parse(init.body).model : init.body.get('model');
    asked.push(m);
    if (m === 'gpt-image-2') return json({ error: { message: 'The model `gpt-image-2` does not exist or you do not have access to it.', code: 'model_not_found' } }, 404);
    if (m === 'gpt-image-1.5') return json({ data: [{ b64_json: PNG }] });
    if (m === 'gpt-4.1-mini') return json({ error: { message: 'The model gpt-4.1-mini has been deprecated.' } }, 400);
    if (m === 'gpt-5-mini' && JSON.parse(init.body).temperature !== undefined) return json({ error: { message: "Unsupported value: 'temperature' does not support 0.4 with this model." } }, 400);
    return json({ choices: [{ message: { content: '{"a":1}' } }], usage: {} });
  };
  const ai = createOpenAI({ apiKey: 'sk-test', fetchImpl });
  const r = await ai.image({ prompt: 'x' });
  assert.equal(r.model, 'gpt-image-1.5');
  asked.length = 0;
  await ai.image({ prompt: 'y' });
  assert.deepEqual(asked, ['gpt-image-1.5'], 'remembered: no time lost on the retired one');
  const t = await ai.json({ system: 's', user: 'u', schema: {} });
  assert.deepEqual(t.data, { a: 1 });
  assert.equal(t.model, 'gpt-5-mini'); // retired 4.1-mini → 5-mini, asked again without temperature
  assert.ok(!modelGone({ status: 400, message: 'Your prompt was rejected by the safety system' }));
  assert.ok(!modelGone({ status: 429, message: 'Rate limit' }));
});
