// OpenAI (server side only): OPENAI_API_KEY lives in Railway and never reaches a page. One call: a chat completion
// answered as JSON that must match the given schema (structured outputs), so the caller gets data, not prose.
const API = 'https://api.openai.com/v1/chat/completions';
const IMAGES = 'https://api.openai.com/v1/images/generations';
export const DEFAULT_OPENAI_MODEL = 'gpt-4.1-mini';
export const DEFAULT_IMAGE_MODEL = 'gpt-image-1';

export function createOpenAI({ apiKey, model = DEFAULT_OPENAI_MODEL, fetchImpl = globalThis.fetch, timeoutMs = 60_000 } = {}) {
  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  return Object.freeze({
    enabled: !!key,
    model,
    /** { data, model } — `schema` is a JSON schema for the answer; throws with OpenAI's own message on failure. */
    async json({ system, user, schema, name = 'answer', model: use = model }) {
      if (!key) throw new Error('OPENAI_API_KEY em falta no Railway.');
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), timeoutMs);
      let res;
      try {
        res = await fetchImpl(API, {
          method: 'POST',
          signal: ctl.signal,
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: use,
            temperature: 0.4,
            messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
            response_format: { type: 'json_schema', json_schema: { name, strict: true, schema } },
          }),
        });
      } catch (err) {
        throw new Error(err?.name === 'AbortError' ? 'A OpenAI não respondeu a tempo.' : `Sem ligação à OpenAI: ${err?.message || err}`);
      } finally { clearTimeout(timer); }
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`OpenAI ${res.status}: ${String(body?.error?.message || 'erro').slice(0, 300)}`);
      const msg = body?.choices?.[0]?.message;
      if (msg?.refusal) throw new Error(`A OpenAI recusou: ${String(msg.refusal).slice(0, 200)}`);
      try { return { data: JSON.parse(msg?.content || ''), model: body.model || use }; } catch { throw new Error('A OpenAI devolveu uma resposta que não é JSON.'); }
    },
    /** One generated picture: { png: Buffer, model }. Vertical 1024×1536 by default. */
    async image({ prompt, model: use = DEFAULT_IMAGE_MODEL, size = '1024x1536', quality = 'medium' }) {
      if (!key) throw new Error('OPENAI_API_KEY em falta no Railway.');
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), Math.max(timeoutMs, 150_000));
      let res;
      try {
        res = await fetchImpl(IMAGES, {
          method: 'POST',
          signal: ctl.signal,
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: use, prompt, size, quality, n: 1 }),
        });
      } catch (err) {
        throw new Error(err?.name === 'AbortError' ? 'A OpenAI não gerou a imagem a tempo.' : `Sem ligação à OpenAI: ${err?.message || err}`);
      } finally { clearTimeout(timer); }
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`OpenAI imagem ${res.status}: ${String(body?.error?.message || 'erro').slice(0, 300)}`);
      const b64 = body?.data?.[0]?.b64_json;
      if (!b64) throw new Error('A OpenAI não devolveu a imagem.');
      return { png: Buffer.from(b64, 'base64'), model: use };
    },
  });
}
