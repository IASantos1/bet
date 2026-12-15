// Where things are in BET62's two admin panels, for Jarvis (the panel's AI assistant) to answer "how do I set up…"
// questions with the real place in OUR panels instead of a generic web answer. Kept short: a place and the steps.
// `searchGuide` picks the entries that match the question's words (accents and case ignored).

export const PANEL_GUIDE = [
  // ---- the operations panel (/operacao) ----
  { t: 'Painel de operação (/operacao)', k: 'operacao painel geral resumo hoje', d: 'Painel: o que se passa agora (apostas, depósitos, levantamentos, alertas) e o que precisa de decisão.' },
  { t: 'Apostas e liquidação manual', k: 'apostas bilhete liquidar manual reabrir anular', d: 'Operação → Apostas: procurar bilhetes, liquidar à mão (ganha/perde/anula, com motivo) ou reabrir um bilhete mal liquidado.' },
  { t: 'Jogos à espera de resultado', k: 'liquidacao resultado jogo acabado por liquidar', d: 'Operação → Liquidação: jogos acabados que precisam de um resultado; confirmar o resultado liquida as apostas.' },
  { t: 'Risco, limites e jogadores a vigiar', k: 'risco limite perfil exposicao aposta maxima vigiar', d: 'Operação → Risco: perfis de jogador (fator da aposta máxima), exposição por jogo e jogadores a vigiar. Os limites da casa estão no painel técnico.' },
  { t: 'Contas de jogadores, saldo, KYC e bónus', k: 'utilizador jogador conta saldo kyc identidade documento bonus freebet bloquear', d: 'Operação → Utilizadores: procurar a conta; ajustar saldo (com nota), validar documentos KYC, dar free bet, cancelar bónus, bloquear promoções.' },
  { t: 'Levantamentos', k: 'levantamento pagamento aprovar recusar revolut', d: 'Operação → Levantamentos: aprovar ou recusar pedidos. A ligação Revolut Business configura-se no painel técnico → Sistema.' },
  { t: 'Auditoria', k: 'auditoria quem mudou registo historico', d: 'Operação → Auditoria: quem mudou o quê e quando (todas as ações da equipa).' },
  { t: 'Promoções (bónus, free bets, free spins)', k: 'promocao bonus free spins freebet campanha deposito giro raspadinha cashback', d: 'Operação → Promoções: criar, pausar ou cancelar promoções e atribuir free spins a jogadores.' },
  { t: 'Campanhas de email/SMS/notificações', k: 'campanha email sms notificacao push enviar jogadores', d: 'Operação → Campanhas: criar uma mensagem, escolher o público e enviar (email, SMS ou notificação no telemóvel).' },
  { t: 'Afiliados', k: 'afiliado parceiro comissao revenue share ngr link', d: 'Operação → Afiliados: inscrever afiliados (Revenue Share 20% do depósito perdido), links, comissões, aprovar períodos.' },
  { t: 'Telegram (canal)', k: 'telegram canal bilhete sugerido publicar', d: 'Operação → Telegram: publicações no canal, jogos e bilhetes sugeridos (horários, nº de seleções, odds mínimas/máximas).' },
  { t: 'Instagram: central de conteúdos', k: 'instagram banner story publicacao aprovar fila analise', d: 'Operação → Instagram: “Criar com IA” (Estúdio), “Para aprovar”, Falhas, Histórico, Análises e Configuração. Aprovar publica e só conta como publicado com a confirmação da Meta.' },
  { t: 'Instagram: publicação automática por horários e desportos', k: 'instagram automatico horario desporto publicar sozinho modo', d: 'Operação → Instagram → Configuração: marcar desportos, escrever os horários (ex.: 07:00, 13:00, 17:00), ligar “Análises automáticas”. O “Modo de publicação: Automático” só pode ser escolhido por um administrador técnico.' },
  { t: 'Instagram: ligar a conta', k: 'instagram ligar conta meta login token', d: 'Painel técnico → Sistema → Instagram (publicação): “Ligar Instagram” e depois “Testar ligação”. As chaves INSTAGRAM_* ficam nas Variables do Railway.' },
  { t: 'Estúdio IA (imagens de promoções)', k: 'estudio imagem promocao criar ia openai', d: 'Operação → Instagram → Criar com IA: descrever a imagem; a IA usa as promoções reais do site. Depois “Enviar para aprovação”.' },
  { t: 'Instalar o painel no telemóvel', k: 'instalar app pwa telemovel ecra inicial', d: 'Abrir /operacao no telemóvel: no Android “Instalar app”; no iPhone (Safari) Partilhar → Adicionar ao ecrã principal.' },
  { t: 'Jarvis (assistente IA) e conversa por voz', k: 'jarvis assistente ia voz conversar microfone', d: 'Botão Jarvis (em cima no telemóvel, em baixo à direita no computador). “Conversar” = conversa por voz mãos-livres.' },
  // ---- the technical panel (/admin) ----
  { t: 'Painel técnico (/admin)', k: 'painel tecnico admin sistema', d: 'O painel técnico é para configuração: Sistema, Equipa e acessos, Eventos, Mercados, Ligas, Casino, Dados ao vivo.' },
  { t: 'Equipa e acessos (logins da equipa)', k: 'equipa acesso login operador administrador criar conta staff 2fa', d: 'Painel técnico → Equipa e acessos: “Novo acesso” (operação ou técnico). A verificação em dois passos obrigatória liga-se aí.' },
  { t: 'Ecrã de manutenção', k: 'manutencao fechar site desligar desporto aviso', d: 'Painel técnico → Dados ao vivo → Ecrã de manutenção: ligar para o site todo ou só desporto, com mensagem.' },
  { t: 'Fonte principal dos jogos (BETBY ou WinHouse)', k: 'fonte principal betby winhouse fornecedor jogos odds', d: 'Painel técnico → Dados ao vivo → Fonte principal dos jogos. Ali estão também o estado da WinHouse, o coletor BETBY e a ligação WinHouse ↔ BETBY.' },
  { t: 'Estado dos fornecedores', k: 'estado fornecedor falha erro feed em baixo winhouse betby monitor', d: 'Painel técnico → Dados ao vivo: estado da WinHouse (falhas registadas) e do importador BETBY. O Jarvis vigia os fornecedores e avisa quando falham.' },
  { t: 'Jogos presos “ao vivo”', k: 'presos preso ao vivo liquidar fechar jogos antigos parados corrigir', d: 'Os jogos que o fornecedor deixou de enviar fecham-se sozinhos (BETBY, sem apostas) ou pede ao Jarvis “corrige os jogos presos”. Os que têm apostas: Operação → Liquidação, com o resultado real.' },
  { t: 'Ligas visíveis', k: 'liga ligar desligar competicao esconder', d: 'Painel técnico → Ligas: ligar/desligar ligas no site.' },
  { t: 'Mercados visíveis', k: 'mercado esconder mostrar catalogo', d: 'Painel técnico → Mercados: que mercados aparecem no site, por desporto.' },
  { t: 'Eventos manuais', k: 'evento criar jogo manual novo', d: 'Painel técnico → Novo evento (criar) e Eventos (editar/ver).' },
  { t: 'Casino: jogos, banners, coleções, destaques', k: 'casino jogo slot banner colecao destaque pelicula esconder', d: 'Painel técnico → Casino (jogos e fornecedores), Banners do casino, Coleções, Destaques e Películas.' },
  { t: 'Pagamentos (Revolut)', k: 'pagamento revolut cartao apple pay google pay deposito', d: 'Painel técnico → Sistema: Revolut Merchant (cartão/Apple Pay/Google Pay) e Revolut Business (levantamentos). As chaves ficam no Railway.' },
  { t: 'Cópias de segurança', k: 'backup copia seguranca base de dados', d: 'Painel técnico → Sistema → Cópias de segurança da base de dados.' },
  { t: 'Sanções e KYC', k: 'sancoes ue onu kyc lista', d: 'Painel técnico → Sistema: listas de sanções (UE/ONU/Reino Unido) com os casos por decidir.' },
  // ---- keys and services ----
  { t: 'Chaves e segredos (Railway)', k: 'chave key segredo variavel railway openai token api', d: 'As chaves (OPENAI_API_KEY, INSTAGRAM_*, BETBY_API_KEY…) põem-se em Railway → o serviço → Variables, nunca no painel nem no chat. Depois de mudar, o Railway reinicia o site.' },
];

const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const STOP = new Set(['como', 'onde', 'que', 'para', 'uma', 'um', 'o', 'a', 'os', 'as', 'de', 'do', 'da', 'dos', 'das', 'no', 'na', 'eu', 'e', 'configuro', 'configurar', 'faco', 'fazer', 'mudar', 'ver', 'esta', 'isso', 'com', 'por', 'se', 'ao', 'em']);

/** The guide entries that best match the question (up to `limit`), best first. */
export function searchGuide(question, limit = 4) {
  const words = fold(question).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w));
  if (!words.length) return [];
  return PANEL_GUIDE.map((e) => {
    const hay = fold(`${e.t} ${e.k}`);
    const score = words.reduce((n, w) => n + (hay.includes(w) ? 2 : hay.includes(w.slice(0, 5)) ? 1 : 0), 0);
    return { e, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map(({ e }) => ({ tema: e.t, onde_e_como: e.d }));
}
