// What BET62 asks of OpenAI, counted per Lisbon day (pictures by quality, text calls and their tokens, web searches,
// voice), with an estimate of the cost and daily caps that stop the costly calls before the credit runs out.
// The estimate is approximate (OpenAI's prices change and differ by model): the exact bill is on OpenAI's Usage page.

// Rough US$ prices, on the expensive side, used only for the estimate.
export const PRICE = {
  image: { low: 0.02, medium: 0.06, high: 0.2 }, // one portrait picture
  text: { // per 1M tokens: [input, output]
    'gpt-4.1-mini': [0.4, 1.6], 'gpt-5-mini': [0.25, 2], 'gpt-4o-mini': [0.15, 0.6], 'gpt-4.1-nano': [0.1, 0.4], default: [0.4, 1.6],
  },
  search: 0.025, // one web search
  listenPerMin: 0.003,
  speakPerMin: 0.015, // ≈ 1 000 characters a minute
};
export const FEATURE_LABEL = {
  cartaz: 'Cartazes do Instagram', arte: 'Fundos IA', estudio: 'Estúdio IA', verificacao: 'Verificação das imagens', analise: 'Análises do Instagram',
  jarvis: 'Jarvis (perguntas)', voz: 'Voz', vigia: 'Diagnósticos dos fornecedores', texto: 'Outros textos', imagem: 'Outras imagens',
};

const lisbonDay = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));

export function costOf(r) {
  if (r.kind === 'image') return r.n * (PRICE.image[r.quality] ?? PRICE.image.high);
  if (r.kind === 'text') { const [i, o] = PRICE.text[r.model] || PRICE.text.default; return (r.input * i + r.output * o) / 1e6 + r.searches * PRICE.search; }
  if (r.kind === 'listen') return (r.bytes / 240_000) * PRICE.listenPerMin; // ~32 kbit/s voice recordings
  if (r.kind === 'speak') return (r.chars / 1000) * PRICE.speakPerMin;
  return 0;
}

export function createAiUsage(db, { now = () => Date.now(), limits = () => ({ maxImagesPerDay: 30, maxTextPerDay: 400 }) } = {}) {
  db.exec(`CREATE TABLE IF NOT EXISTS ai_usage (
    day TEXT NOT NULL, kind TEXT NOT NULL, feature TEXT NOT NULL, model TEXT NOT NULL, quality TEXT NOT NULL DEFAULT '',
    n INTEGER NOT NULL DEFAULT 0, input INTEGER NOT NULL DEFAULT 0, output INTEGER NOT NULL DEFAULT 0, searches INTEGER NOT NULL DEFAULT 0,
    chars INTEGER NOT NULL DEFAULT 0, bytes INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, kind, feature, model, quality))`);
  const bump = db.prepare(`INSERT INTO ai_usage (day, kind, feature, model, quality, n, input, output, searches, chars, bytes) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)
    ON CONFLICT (day, kind, feature, model, quality) DO UPDATE SET n = n + 1, input = input + excluded.input, output = output + excluded.output,
      searches = searches + excluded.searches, chars = chars + excluded.chars, bytes = bytes + excluded.bytes`);

  function record(u = {}) {
    try {
      bump.run(lisbonDay(now()), String(u.kind || 'text'), String(u.feature || 'texto'), String(u.model || ''), u.kind === 'image' ? String(u.quality || 'high') : '',
        Number(u.input) || 0, Number(u.output) || 0, Number(u.searches) || 0, Number(u.chars) || 0, Number(u.bytes) || 0);
    } catch { /* counting never breaks a call */ }
  }
  const countToday = (kind) => db.prepare('SELECT COALESCE(SUM(n), 0) AS n FROM ai_usage WHERE day = ? AND kind = ?').get(lisbonDay(now()), kind).n;

  /** Before a call: refuses when today's cap is reached (0 = that kind is switched off). */
  function guard(kind) {
    const l = limits();
    if (kind === 'image' && countToday('image') >= l.maxImagesPerDay) {
      throw Object.assign(new Error(`Limite diário de imagens IA atingido (${l.maxImagesPerDay}). Pode mudá-lo em Instagram → Configuração → Consumo da OpenAI.`), { status: 429 });
    }
    if (kind === 'text' && countToday('text') >= l.maxTextPerDay) {
      throw Object.assign(new Error(`Limite diário de pedidos de texto à IA atingido (${l.maxTextPerDay}). Pode mudá-lo em Instagram → Configuração → Consumo da OpenAI.`), { status: 429 });
    }
  }

  function summary(where, args) {
    const rows = db.prepare(`SELECT * FROM ai_usage WHERE ${where}`).all(...args);
    const out = { images: 0, texts: 0, searches: 0, voiceCalls: 0, costUsd: 0, byFeature: {} };
    for (const r of rows) {
      const c = costOf(r);
      out.costUsd += c;
      if (r.kind === 'image') out.images += r.n; else if (r.kind === 'text') { out.texts += r.n; out.searches += r.searches; } else out.voiceCalls += r.n;
      const f = (out.byFeature[r.feature] ||= { label: FEATURE_LABEL[r.feature] || r.feature, calls: 0, costUsd: 0 });
      f.calls += r.n; f.costUsd += c;
    }
    out.costUsd = Math.round(out.costUsd * 100) / 100;
    for (const f of Object.values(out.byFeature)) f.costUsd = Math.round(f.costUsd * 100) / 100;
    return out;
  }
  function report() {
    const day = lisbonDay(now());
    return { day, today: summary('day = ?', [day]), month: summary('day LIKE ?', [`${day.slice(0, 7)}-%`]), limits: limits(),
      note: 'Estimativa aproximada; o valor exato está em platform.openai.com → Usage.' };
  }
  return Object.freeze({ record, guard, report, countToday });
}
