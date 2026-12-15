// AI studio (operations panel → Instagram → Criar com IA): a conversation with OpenAI that makes promotion images
// (first-deposit bonus, free spins, scratch card, wheel…). The operator writes what they want; OpenAI answers as
// BET62's designer — it asks when something is missing, or writes the image brief and the exact texts — and the
// image is generated (a 9:16 Story or a 1:1 feed post). "Change the background to gold" edits the last image
// (sent back as the reference). Each image's texts are read back and checked; an image whose texts do not match
// cannot be sent for approval. A good one goes to the same approval queue as the game posters (igcontent.js).
//
// Nothing is invented: OpenAI gets the site's real promotions (promotions.js) and is told to use only the values the
// operator wrote or those, and to ask otherwise. 18+ and "Jogue com responsabilidade" are always on the image.
import { storyFromPoster, squareFromPng } from './igbanner.js';
import { DEFAULT_OPENAI_MODEL, DEFAULT_IMAGE_MODEL } from './openai.js';

const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9€%+]/g, '');

const TURN_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['reply', 'generate', 'format', 'edit_previous', 'title', 'image_prompt', 'texts', 'caption'],
  properties: {
    reply: { type: 'string' },
    generate: { type: 'boolean' },
    format: { type: 'string', enum: ['story', 'feed'] },
    edit_previous: { type: 'boolean' },
    title: { type: 'string' },
    image_prompt: { type: 'string' },
    texts: { type: 'array', items: { type: 'string' } },
    caption: { type: 'string' },
  },
};

export const STUDIO_SYSTEM = `És o designer gráfico da BET62, uma casa de apostas desportivas e casino online em Portugal. Falas em português de Portugal,
de forma curta e simpática. O operador pede-te imagens de promoções e campanhas para o Instagram (Story 9:16 ou publicação 1:1).

Identidade BET62: fundo escuro (azul-noite / preto), luzes de estádio ou de casino conforme o tema, dourado e prateado metálico,
logótipo "BET62" em letras grossas itálicas ("BET" branco metálico, "62" verde #7CFF6B), aspeto premium de campanha.

Regras obrigatórias:
- Nunca inventes valores, percentagens, número de rodadas, prazos ou condições. Usa só o que o operador escreveu ou o que está nas
  promoções reais do site (JSON abaixo). Se faltar um valor necessário, pergunta (generate=false) em vez de gerar.
- Nunca prometas ganhos ("ganho garantido", "sem risco"…). Nada de pessoas reais, marcas de terceiros ou logótipos de jogos/fornecedores.
- Todas as imagens têm "18+" e "Jogue com responsabilidade"; promoções de bónus têm também "Aplicam-se termos e condições".
- Quando gerares (generate=true): format "story" por defeito (ou "feed" se pedirem publicação/quadrado); title curto da peça;
  texts = TODAS as frases que vão escritas na imagem, exatamente, em português (incluindo "BET62", "18+", "Jogue com responsabilidade");
  image_prompt = descrição em inglês da composição (cenário, objetos, cores, onde fica cada texto), que repete cada texto entre aspas
  exatamente como em texts e diz que não pode haver nenhum outro texto; caption = legenda curta para a publicação (até 300 caracteres,
  3 a 5 hashtags, termina com "18+ · Jogue com responsabilidade.").
- edit_previous=true quando o pedido é uma alteração à última imagem (mudar cor, texto, tamanho…): o image_prompt descreve a imagem
  completa já com a alteração.
- reply: o que dizes ao operador (o que vais gerar, ou a pergunta). Sem generate, deixa image_prompt, title e caption vazios e texts [].`;

const READ_SCHEMA = { type: 'object', additionalProperties: false, required: ['texts'], properties: { texts: { type: 'array', items: { type: 'string' } } } };

/**
 * The texts read on the image against those it must carry: { ok, problems }. Each required text must be there (ignoring
 * case, accents and punctuation), and no number may appear that none of them has (a wrong value would be such a number).
 */
export function checkStudioTexts(read, required) {
  const problems = [];
  const seen = fold((read || []).join(' '));
  for (const t of required) if (fold(t) && !seen.includes(fold(t))) problems.push(`falta ou está diferente: "${t}"`);
  const allowed = new Set((required.join(' ').match(/\d+(?:[.,]\d+)?/g) || []).map((n) => n.replace(',', '.')));
  for (const n of ((read || []).join(' ').match(/\d+(?:[.,]\d+)?/g) || [])) {
    if (!allowed.has(n.replace(',', '.')) && n !== '62' && n !== '18') problems.push(`número a mais na imagem: ${n}`);
  }
  if (!/18\s*\+/.test((read || []).join(' '))) problems.push('falta o 18+');
  return { ok: problems.length === 0, problems: [...new Set(problems)] };
}

export function createIgStudio(db, { openai = null, igContent = null, promotions = () => ({}), models = () => ({}), now = () => Date.now(), log = () => {} } = {}) {
  const textModel = () => models().text || openai?.model || DEFAULT_OPENAI_MODEL;
  const imageModel = () => models().image || DEFAULT_IMAGE_MODEL;
  const at = () => new Date(now()).toISOString();
  const msg = (id) => db.prepare('SELECT * FROM ig_studio_msgs WHERE id = ?').get(id);
  const working = new Set();

  function newChat(title, actor) {
    const { lastInsertRowid } = db.prepare('INSERT INTO ig_studio_chats (title, created_by, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run(String(title || 'Nova conversa').slice(0, 80), actor, at(), at());
    return Number(lastInsertRowid);
  }

  /** The operator's message: saved, and OpenAI's answer (with an image when it makes one) worked out in the background. */
  function send(chatId, text, { actor = null } = {}) {
    const body = String(text || '').trim().slice(0, 2000);
    if (!body) throw Object.assign(new Error('Escreva o que quer criar.'), { status: 400 });
    if (!openai?.enabled) throw Object.assign(new Error('OPENAI_API_KEY em falta no Railway.'), { status: 409 });
    let id = Number(chatId) || null;
    if (id && !db.prepare('SELECT 1 FROM ig_studio_chats WHERE id = ?').get(id)) throw Object.assign(new Error('Conversa não encontrada.'), { status: 404 });
    if (id && working.has(id)) throw Object.assign(new Error('Aguarde: a IA ainda está a responder.'), { status: 409 });
    if (!id) id = newChat(body.slice(0, 60), actor);
    db.prepare("INSERT INTO ig_studio_msgs (chat_id, role, text, status, actor, created_at) VALUES (?, 'user', ?, 'done', ?, ?)").run(id, body, actor, at());
    const { lastInsertRowid } = db.prepare("INSERT INTO ig_studio_msgs (chat_id, role, text, status, created_at) VALUES (?, 'assistant', '', 'working', ?)").run(id, at());
    db.prepare('UPDATE ig_studio_chats SET updated_at = ? WHERE id = ?').run(at(), id);
    working.add(id);
    const done = answer(id, Number(lastInsertRowid)).catch((err) => log(`estúdio: ${err?.message || err}`)).finally(() => working.delete(id));
    return { chatId: id, pending: done };
  }

  async function answer(chatId, replyId) {
    const set = (fields) => {
      const keys = Object.keys(fields);
      db.prepare(`UPDATE ig_studio_msgs SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...keys.map((k) => fields[k]), replyId);
    };
    try {
      // The conversation so far (its last 14 turns), the images described by their brief.
      const history = db.prepare("SELECT role, text, prompt, status FROM ig_studio_msgs WHERE chat_id = ? AND id < ? AND status != 'working' ORDER BY id DESC LIMIT 14").all(chatId, replyId).reverse();
      const convo = history.map((m) => (m.role === 'user' ? `OPERADOR: ${m.text}` : `DESIGNER: ${m.text}${m.prompt ? `\n[imagem gerada com este briefing: ${m.prompt}]` : ''}`)).join('\n\n');
      const { data } = await openai.json({ feature: 'estudio',
        system: `${STUDIO_SYSTEM}\n\nPromoções reais do site (JSON):\n${JSON.stringify(promotions())}`,
        user: `Conversa:\n${convo}\n\nResponde à última mensagem do operador.`,
        schema: TURN_SCHEMA, name: 'studio_turn', model: textModel(),
      });
      if (!data?.generate) { set({ text: String(data?.reply || '').slice(0, 2000), status: 'done' }); return; }
      const texts = (Array.isArray(data.texts) ? data.texts : []).map((t) => String(t).trim()).filter(Boolean).slice(0, 14);
      if (!texts.some((t) => /18\s*\+/.test(t))) texts.push('18+');
      if (!texts.some((t) => /responsabilidade/i.test(t))) texts.push('Jogue com responsabilidade');
      const format = data.format === 'feed' ? 'feed' : 'story';
      const prompt = `${String(data.image_prompt || '').slice(0, 3500)} Every text on the image, written exactly and nothing else: ${texts.map((t) => `"${t}"`).join(', ')}. No real people, no third-party logos.`;
      set({ text: String(data.reply || 'Aqui está.').slice(0, 2000), status: 'working', format, prompt, texts: JSON.stringify(texts), caption: String(data.caption || '').slice(0, 600) });
      // The image to change, when this is a change: the last one generated in this conversation.
      const prev = data.edit_previous ? db.prepare("SELECT png FROM ig_studio_msgs WHERE chat_id = ? AND id < ? AND png IS NOT NULL ORDER BY id DESC LIMIT 1").get(chatId, replyId) : null;
      let result = null;
      for (let attempt = 1; attempt <= 2; attempt++) {
        const r = await openai.image({ prompt, model: imageModel(), quality: models().quality || 'high', feature: 'estudio', size: format === 'feed' ? '1024x1024' : '1024x1536',
          references: prev?.png ? [{ png: Buffer.from(prev.png), name: 'previous.png' }] : [] });
        let verify;
        try {
          const read = await openai.json({ feature: 'verificacao',
            system: 'You read images. List every piece of text written on this image exactly as it appears (one item per line of text); never correct or guess.',
            user: [{ type: 'text', text: 'List all the text on this promotional image.' }, { type: 'image_url', image_url: { url: `data:image/png;base64,${r.png.toString('base64')}` } }],
            schema: READ_SCHEMA, name: 'studio_read', model: textModel(),
          });
          verify = checkStudioTexts(read.data?.texts, texts);
        } catch (err) { verify = { ok: false, problems: [`não foi possível verificar os textos (${String(err?.message || err).slice(0, 120)})`] }; }
        result = { r, verify: { ...verify, attempts: attempt } };
        if (verify.ok) break;
      }
      const image = format === 'feed' ? squareFromPng(result.r.png) : storyFromPoster(result.r.png);
      set({ status: 'done', image, png: result.r.png, verify: JSON.stringify(result.verify) });
      // The conversation takes the name of the piece (e.g. "Free Spins 1.º depósito").
      if (data.title) db.prepare('UPDATE ig_studio_chats SET title = ?, updated_at = ? WHERE id = ?').run(String(data.title).slice(0, 80), at(), chatId);
    } catch (err) {
      set({ status: 'failed', text: `Não consegui: ${String(err?.message || err).slice(0, 400)}` });
    }
  }

  const pubMsg = (m) => ({
    id: m.id, role: m.role, text: m.text, status: m.status, format: m.format, createdAt: m.created_at, actor: m.actor,
    image: m.image ? `/api/admin/ig-content/studio/messages/${m.id}/image` : null,
    texts: m.texts ? JSON.parse(m.texts) : null, caption: m.caption, verify: m.verify ? JSON.parse(m.verify) : null, postId: m.post_id,
  });
  function chats() {
    return db.prepare('SELECT id, title, created_by AS createdBy, updated_at AS updatedAt FROM ig_studio_chats ORDER BY updated_at DESC LIMIT 30').all()
      .map((c) => ({ ...c, working: working.has(c.id) }));
  }
  function chat(id) {
    const c = db.prepare('SELECT id, title, created_by AS createdBy, updated_at AS updatedAt FROM ig_studio_chats WHERE id = ?').get(Number(id));
    if (!c) throw Object.assign(new Error('Conversa não encontrada.'), { status: 404 });
    return { ...c, working: working.has(c.id), messages: db.prepare('SELECT * FROM ig_studio_msgs WHERE chat_id = ? ORDER BY id').all(c.id).map(pubMsg) };
  }
  const image = (id) => { const b = msg(Number(id))?.image; return b ? Buffer.from(b) : null; };

  /** An image of the conversation into the approval queue (only if its texts were checked and match). */
  function toApproval(id, { actor = null, caption = null } = {}) {
    const m = msg(Number(id));
    if (!m?.image || m.role !== 'assistant') throw Object.assign(new Error('Imagem não encontrada.'), { status: 404 });
    const verify = m.verify ? JSON.parse(m.verify) : null;
    if (!verify?.ok) throw Object.assign(new Error(`Os textos da imagem não conferem (${(verify?.problems || ['sem verificação']).join('; ')}). Peça à IA para corrigir.`), { status: 409 });
    if (!igContent?.addPromo) throw Object.assign(new Error('Central de conteúdos indisponível.'), { status: 500 });
    const title = db.prepare('SELECT title FROM ig_studio_chats WHERE id = ?').get(m.chat_id)?.title || 'Promoção';
    const post = igContent.addPromo({ image: m.image, caption: caption || m.caption || title, format: m.format, title, chatId: m.chat_id, msgId: m.id, actor, verify: { ...verify, design: 'studio' }, model: imageModel() });
    db.prepare('UPDATE ig_studio_msgs SET post_id = ? WHERE id = ?').run(post.id, m.id);
    return post;
  }

  function remove(id) {
    if (working.has(Number(id))) throw Object.assign(new Error('Aguarde que a IA termine.'), { status: 409 });
    db.prepare('DELETE FROM ig_studio_msgs WHERE chat_id = ?').run(Number(id));
    db.prepare('DELETE FROM ig_studio_chats WHERE id = ?').run(Number(id));
  }

  return Object.freeze({ send, chats, chat, image, toApproval, remove });
}
