// OpenAI (server side only): OPENAI_API_KEY lives in Railway and never reaches a page. One call: a chat completion
// answered as JSON that must match the given schema (structured outputs), so the caller gets data, not prose.
const API = 'https://api.openai.com/v1/chat/completions';
const IMAGES = 'https://api.openai.com/v1/images/generations';
const EDITS = 'https://api.openai.com/v1/images/edits';
const RESPONSES = 'https://api.openai.com/v1/responses';
const TRANSCRIBE = 'https://api.openai.com/v1/audio/transcriptions';
const SPEECH = 'https://api.openai.com/v1/audio/speech';
// Speech to text: the first model the account has (OpenAI is replacing the older ones).
export const SPEECH_VOICE = 'ash'; // Jarvis: a calm male voice
export const SPEECH_STYLE = 'Fala em português de Portugal (pronúncia europeia, não brasileira), num tom caloroso, natural e descontraído, '
  + 'como numa conversa ao telefone com um colega. Ritmo ligeiramente rápido, sem soar a leitura.';
export const TRANSCRIBE_MODELS = ['gpt-4o-mini-transcribe', 'gpt-transcribe', 'whisper-1'];
export const DEFAULT_OPENAI_MODEL = 'gpt-4.1-mini';
// OpenAI retires image and text models over time: when the asked model no longer exists for the account, the next
// one in these lists is tried (and remembered), so a retirement does not break the posters, the studio or Jarvis.
export const IMAGE_MODELS = ['gpt-image-2', 'gpt-image-1.5', 'gpt-image-1', 'gpt-image-1-mini'];
export const DEFAULT_IMAGE_MODEL = IMAGE_MODELS[0];
export const TEXT_MODELS = ['gpt-4.1-mini', 'gpt-5-mini', 'gpt-4o-mini'];
/** OpenAI's answer means "this model is gone / not available to you" (not a problem with the request itself). */
export const modelGone = (err) => err?.status === 404 || err?.code === 'model_not_found'
  || (/model/i.test(err?.message || '') && /not (?:found|exist|supported|available)|does not have access|deprecat|retired|shut ?down|no longer/i.test(err?.message || ''));

export function createOpenAI({ apiKey, model = DEFAULT_OPENAI_MODEL, fetchImpl = globalThis.fetch, timeoutMs = 60_000, guard = () => {}, onUsage = () => {} } = {}) {
  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  const works = { image: null, text: null }; // the model that answered last, after a retirement
  // Try `first`, then the others of `list` while the answer is "model gone"; remember the one that worked.
  async function withModels(kind, first, list, fn) {
    const order = [...new Set([works[kind] && first === list[0] ? works[kind] : first, ...list].filter(Boolean))];
    let last;
    for (const m of order) {
      try { const r = await fn(m); if (m !== first) works[kind] = m; return r; } catch (err) { last = err; if (!modelGone(err)) throw err; }
    }
    throw last;
  }
  // One authenticated call with a time limit; OpenAI's own error message on failure.
  async function call(url, init, { label = 'OpenAI', limitMs = timeoutMs } = {}) {
    if (!key) throw new Error('OPENAI_API_KEY em falta no Railway.');
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), limitMs);
    try {
      const res = await fetchImpl(url, { ...init, signal: ctl.signal, headers: { Authorization: `Bearer ${key}`, ...(init.headers || {}) } });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        const err = new Error(`${label} ${res.status}: ${String(body?.error?.message || 'erro').slice(0, 300)}`);
        err.status = res.status; err.code = body?.error?.code || null;
        throw err;
      }
      return res;
    } catch (err) {
      if (err?.name === 'AbortError') throw new Error(`${label}: sem resposta a tempo.`);
      throw err;
    } finally { clearTimeout(timer); }
  }

  return Object.freeze({
    enabled: !!key,
    model,
    /**
     * A Responses API turn (tools: OpenAI's own web_search and our functions): the raw answer, whose `output` holds
     * function_call / web_search_call / message items.
     */
    async responses({ instructions, input, tools = [], model: use = model, feature = 'jarvis' }) {
      await guard('text', { feature });
      return withModels('text', use, TEXT_MODELS, async (m) => {
        const res = await call(RESPONSES, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: m, instructions, input, tools, store: false }) }, { label: 'OpenAI', limitMs: Math.max(timeoutMs, 120_000) });
        const body = await res.json();
        const searches = (Array.isArray(body?.output) ? body.output : []).filter((o) => o?.type === 'web_search_call').length;
        onUsage({ kind: 'text', feature, model: m, input: body?.usage?.input_tokens || 0, output: body?.usage?.output_tokens || 0, searches });
        return body;
      });
    },
    /** Speech to text (the panel's microphone): the words, in Portuguese. Tries the models in turn. */
    async transcribe({ audio, mime = 'audio/webm', models = TRANSCRIBE_MODELS }) {
      const ext = /mp4|m4a|aac/.test(mime) ? 'mp4' : /ogg/.test(mime) ? 'ogg' : /wav/.test(mime) ? 'wav' : /mpeg|mp3/.test(mime) ? 'mp3' : 'webm';
      let last = null;
      for (const m of models) {
        const form = new FormData();
        form.append('model', m); form.append('language', 'pt');
        form.append('file', new Blob([audio], { type: mime }), `voz.${ext}`);
        try {
          const res = await call(TRANSCRIBE, { method: 'POST', body: form }, { label: 'OpenAI voz' });
          const body = await res.json().catch(() => ({}));
          onUsage({ kind: 'listen', feature: 'voz', model: m, bytes: audio?.length || 0 });
          return { text: String(body.text || '').trim(), model: m };
        } catch (err) {
          last = err;
          if (!(err.status === 404 || err.status === 400 || /model/i.test(err.message))) throw err; // only an unknown model moves on
        }
      }
      throw last || new Error('Transcrição indisponível.');
    },
    /** Text to speech (an mp3 Buffer), for answers read aloud — a natural European-Portuguese voice. */
    async speech({ text, voice = SPEECH_VOICE, model: use = 'gpt-4o-mini-tts', instructions = SPEECH_STYLE }) {
      const body = { model: use, voice, input: String(text || '').slice(0, 3800), response_format: 'mp3' };
      if (instructions && /gpt-4o.*tts/.test(use)) body.instructions = instructions; // older tts models take no style
      const res = await call(SPEECH, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body) }, { label: 'OpenAI voz' });
      onUsage({ kind: 'speak', feature: 'voz', model: use, chars: body.input.length });
      return Buffer.from(await res.arrayBuffer());
    },
    /**
     * { data, model } — `schema` is a JSON schema for the answer; throws with OpenAI's own message on failure. `user` is
     * the text, or a list of content parts ({ type: 'text' } / { type: 'image_url' }) to have a picture read.
     */
    async json({ system, user, schema, name = 'answer', model: use = model, feature = 'texto' }) {
      if (!key) throw new Error('OPENAI_API_KEY em falta no Railway.');
      await guard('text', { feature });
      return withModels('text', use, TEXT_MODELS, async (m) => {
        // Newer (reasoning) models take no temperature: asked again without it when OpenAI says so.
        const send = (withTemp) => call(API, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: m,
            ...(withTemp ? { temperature: 0.4 } : {}),
            messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
            response_format: { type: 'json_schema', json_schema: { name, strict: true, schema } },
          }) }, { label: 'OpenAI' });
        let res;
        try { res = await send(true); } catch (err) { if (err.status === 400 && /temperature/i.test(err.message)) res = await send(false); else throw err; }
        const body = await res.json().catch(() => ({}));
        onUsage({ kind: 'text', feature, model: m, input: body?.usage?.prompt_tokens || 0, output: body?.usage?.completion_tokens || 0 });
        const msg = body?.choices?.[0]?.message;
        if (msg?.refusal) throw new Error(`A OpenAI recusou: ${String(msg.refusal).slice(0, 200)}`);
        try { return { data: JSON.parse(msg?.content || ''), model: body.model || m }; } catch { throw new Error('A OpenAI devolveu uma resposta que não é JSON.'); }
      });
    },
    /** One generated picture: { png: Buffer, model }. Vertical 1024×1536 by default. */
    async image({ prompt, model: use = DEFAULT_IMAGE_MODEL, size = '1024x1536', quality = 'medium', references = [], feature = 'imagem' }) {
      if (!key) throw new Error('OPENAI_API_KEY em falta no Railway.');
      await guard('image', { feature, quality });
      return withModels('image', use, IMAGE_MODELS, async (m) => {
        let res;
        const limitMs = Math.max(timeoutMs, 240_000);
        // With reference pictures (the clubs' badges) the edits endpoint takes them as image[] files.
        if (references.length) {
          const form = new FormData();
          form.append('model', m); form.append('prompt', prompt); form.append('size', size); form.append('quality', quality); form.append('n', '1');
          references.forEach((r, i) => form.append('image[]', new Blob([r.png], { type: 'image/png' }), r.name || `ref-${i}.png`));
          res = await call(EDITS, { method: 'POST', body: form }, { label: 'OpenAI imagem', limitMs });
        } else res = await call(IMAGES, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: m, prompt, size, quality, n: 1 }) }, { label: 'OpenAI imagem', limitMs });
        const body = await res.json().catch(() => ({}));
        const b64 = body?.data?.[0]?.b64_json;
        if (!b64) throw new Error('A OpenAI não devolveu a imagem.');
        onUsage({ kind: 'image', feature, model: m, quality, size });
        return { png: Buffer.from(b64, 'base64'), model: m };
      });
    },
  });
}
