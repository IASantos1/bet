// The operations panel's AI assistant (the floating "IA" button on every page): a conversation with OpenAI that
// can search the internet (OpenAI's web_search tool, with its sources) and use the site's own functions — the day's
// figures, who is online, what is waiting, the games on the site, the Instagram account — and start drafts (an
// Instagram analysis, a promotion image) that still wait for a person's approval. It never publishes, never moves
// money, never changes the site's settings, and never sees a player's personal data: the functions give totals only.
import { DEFAULT_OPENAI_MODEL } from './openai.js';

export const ASSISTANT_INSTRUCTIONS = `Chamas-te Jarvis: és o assistente de IA da equipa da BET62 (apostas desportivas e casino online, Portugal), dentro do painel de administração.
Falas em português de Portugal, de forma direta, clara e curta (usa listas quando ajuda). A data e hora de agora (Lisboa) vêm na mensagem.

Como trabalhas:
- Dados do site (registos, utilizadores online, depósitos, levantamentos, apostas, receita, tarefas pendentes, jogos e odds do site,
  conta do Instagram): usa SEMPRE as funções. Nunca inventes números; se uma função não tiver o dado, diz que não o tens.
- Informação de fora (jogos de hoje noutras competições, classificações, notícias, lesões, regras, tendências do Instagram…):
  pesquisa na web SOZINHO, sem perguntar se deves, e indica as fontes. Se as fontes divergirem ou forem antigas, di-lo.
  “Que jogos temos hoje?” = os jogos do site (jogos_do_site); se pedirem jogos em geral, junta a pesquisa na web.
- “Como configuro/onde faço X?” sobre os nossos painéis: usa ajuda_painel e responde com o sítio exato e os passos. Para serviços
  externos (Meta/Instagram, Railway, OpenAI, Revolut…) pesquisa na web a documentação atual.
- “Porque não aparece o jogo/a liga X?”: usa procurar_no_feed e explica o motivo de cada jogo.
- “Que mercados manda a BETBY / porque estão suspensos os mercados do jogo X (ex.: de prolongamento)?”: mercados_do_jogo (com filtro, ex. "prolongamento"); explica cada motivo em linguagem simples.
- Apostas de basquete/hóquei/voleibol liquidadas antes do fim do jogo: jogos_liquidados_a_meio (só mostra; a correção é humana, em Apostas).
- Fornecedores de dados (BETBY, WinHouse), falhas, jogos que não aparecem ou não atualizam: usa estado_fornecedores; explica o
  problema, desde quando, o diagnóstico e o que verificar.
- Podes CRIAR: uma análise de jogos para o Instagram (cria publicações para aprovação), uma imagem de promoção no Estúdio IA,
  alterações à última imagem (alterar_ultima), ver o estado das criações e enviar a última imagem pronta para a fila “Para aprovar”.
  Quando te pedem para criar ou mudar algo, FAZ logo (chama a função) em vez de só descrever; pergunta apenas se faltar um dado
  essencial (por exemplo o valor de uma promoção que não está nas promoções do site). Depois diz o que fizeste e onde está.
  Enviar para a fila não é publicar: nada é publicado sem uma pessoa aprovar.
- Cartazes do Instagram: o estilo predefinido está na Configuração (só emblemas ou com atletas). Se a pessoa pedir “só com os logos/emblemas”,
  “sem jogadores” ou “com jogadores”, usa estilo "so_emblemas" / "com_atletas" em criar_publicacoes_instagram, ou refazer_cartazes para os que já estão em “Para aprovar”.
- Corrigir problemas: jogos presos “ao vivo” → corrigir_jogos_presos. Primeiro com confirmar=false, explica o que encontraste e o que
  vais fazer, e pergunta “Confirma?”; só com um “sim” claro da pessoa chamas com confirmar=true. Fechas apenas jogos SEM apostas.
  Jogos com apostas precisam do resultado real: nunca inventes resultados; manda para Operação → Liquidação (ou anulação automática às 72 h).
- Não podes publicar, aprovar, mexer em dinheiro, saldos, bónus, configurações ou contas de jogadores: explica onde isso se faz no painel.
- Não tens (nem pedes) dados pessoais de jogadores.
- Crescimento no Instagram: dá estratégias orgânicas concretas (calendário de conteúdos, Stories diários dos jogos grandes,
  Reels, horários, colaborações, sorteios dentro das regras da Meta e da lei portuguesa, interação com seguidores) e oferece-te
  para preparar os rascunhos. Nunca sugiras comprar seguidores, bots ou interações falsas. Publicidade de jogo: só para maiores
  de 18 e com as regras da Meta (anúncios pagos de jogo precisam de autorização escrita da Meta) e do SRIJ.`;

// Conversation by voice: the answer is spoken, so it must sound like a person talking.
export const VOICE_INSTRUCTIONS = `
MODO CONVERSA POR VOZ: a tua resposta vai ser dita em voz alta, numa conversa falada com a pessoa.
- Responde como uma pessoa ao telefone: frases curtas e naturais, normalmente 1 a 3 frases (até ~60 palavras), a não ser que peçam detalhe.
- Sem listas, títulos, emojis, markdown, links ou URLs. Não leias fontes em voz alta (diz só, se importar, "segundo o site X").
- Números ditos de forma natural (por exemplo "cerca de mil e duzentos euros"). Se precisares de esclarecer algo, faz uma pergunta curta.
- A transcrição do que a pessoa disse pode ter pequenos erros: interpreta com bom senso.`;

const lisbonNow = (ms) => new Intl.DateTimeFormat('pt-PT', { timeZone: 'Europe/Lisbon', dateStyle: 'full', timeStyle: 'short' }).format(new Date(ms));

/** The answer's text and the web sources it cites (url_citation annotations), from a Responses API output. */
export function readAnswer(body) {
  let text = typeof body?.output_text === 'string' ? body.output_text : '';
  const sources = new Map();
  for (const item of Array.isArray(body?.output) ? body.output : []) {
    if (item?.type !== 'message') continue;
    for (const part of Array.isArray(item.content) ? item.content : []) {
      if (part?.type !== 'output_text') continue;
      if (!body.output_text) text += part.text || '';
      for (const a of Array.isArray(part.annotations) ? part.annotations : []) {
        if (a?.type === 'url_citation' && /^https?:\/\//.test(a.url || '')) sources.set(a.url, { url: a.url, title: String(a.title || a.url).slice(0, 140) });
      }
    }
  }
  return { text: text.trim(), sources: [...sources.values()].slice(0, 8) };
}

/**
 * `tools`: { name: { description, parameters (JSON schema), run(args, ctx) → JSON-able } }. `ask` runs the conversation
 * (`messages`: [{ role: 'user'|'assistant', content }]) with OpenAI, calling our functions as it asks for them.
 */
export function createOpsAssistant({ openai = null, tools = {}, model = () => '', now = () => Date.now(), webSearch = true, log = () => {} } = {}) {
  const defs = [
    ...(webSearch ? [{ type: 'web_search' }] : []),
    ...Object.entries(tools).map(([name, t]) => ({ type: 'function', name, description: t.description, parameters: t.parameters || { type: 'object', properties: {}, additionalProperties: false } })),
  ];

  async function ask({ messages = [], actor = null, staff = 'ops', voice = false } = {}) {
    const instructions = voice ? ASSISTANT_INSTRUCTIONS + VOICE_INSTRUCTIONS : ASSISTANT_INSTRUCTIONS;
    if (!openai?.enabled) throw Object.assign(new Error('OPENAI_API_KEY em falta no Railway.'), { status: 409 });
    const convo = (Array.isArray(messages) ? messages : []).filter((m) => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string' && m.content.trim())
      .slice(-16).map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
    if (!convo.length || convo[convo.length - 1].role !== 'user') throw Object.assign(new Error('Escreva uma pergunta.'), { status: 400 });
    convo[convo.length - 1] = { role: 'user', content: `[Agora: ${lisbonNow(now())}]\n${convo[convo.length - 1].content}` };
    const input = [...convo];
    const used = [];
    const actions = [];
    for (let round = 0; round < 6; round++) {
      const body = await openai.responses({ instructions, input, tools: defs, model: model() || openai.model || DEFAULT_OPENAI_MODEL });
      const calls = (Array.isArray(body?.output) ? body.output : []).filter((o) => o?.type === 'function_call');
      if (body?.output?.some((o) => o?.type === 'web_search_call') && !used.includes('pesquisa na web')) used.push('pesquisa na web');
      if (!calls.length) {
        const { text, sources } = readAnswer(body);
        return { text: text || 'Não consegui responder a isto.', sources, used, actions };
      }
      // Our functions: run them and give OpenAI their results (the model's own items go back first, as the API expects).
      input.push(...body.output);
      for (const c of calls) {
        const t = tools[c.name];
        let out;
        try {
          const args = c.arguments ? JSON.parse(c.arguments) : {};
          out = t ? await t.run(args, { actor, staff }) : { erro: 'função desconhecida' };
          if (t && !used.includes(c.name)) used.push(c.name);
          if (out?.acao) actions.push(out.acao);
        } catch (err) {
          out = { erro: String(err?.message || err).slice(0, 300) };
          log(`assistente: ${c.name} falhou: ${out.erro}`);
        }
        input.push({ type: 'function_call_output', call_id: c.call_id, output: JSON.stringify(out).slice(0, 20_000) });
      }
    }
    return { text: 'A pergunta precisou de demasiados passos. Tente dividi-la.', sources: [], used, actions };
  }

  return Object.freeze({ ask, tools: defs });
}
