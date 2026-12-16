// Bet62 · Operação — the operations panel at /operacao. The day-to-day of running the site: the overview,
// bets and settlement, risk, players, withdrawals, the audit trail, promotions, campaigns, affiliates and
// Telegram. Feeds, markets, leagues, the casino set-up and the team stay in the technical panel (/admin).
// It talks to the same /api/admin/* routes; an operations login (staff 'ops') reaches only these.

// ---------- small helpers ----------
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(Number(n) || 0);
const int = (n) => Number(n || 0).toLocaleString('pt-PT');
const odds = (n) => Number(n || 0).toFixed(2);
const dt = (iso) => (iso ? new Date(iso).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const ago = (iso) => {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'agora';
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  return `há ${Math.floor(s / 86400)} d`;
};
const initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
const localInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso); const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, { method, credentials: 'same-origin', headers: body !== undefined ? { 'Content-Type': 'application/json' } : {}, body: body !== undefined ? JSON.stringify(body) : undefined });
  const raw = await res.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { /* not JSON */ }
  if (!res.ok) {
    const err = new Error(data?.error || `Erro ${res.status}.`);
    err.status = res.status; err.data = data;
    throw err;
  }
  return data;
}
const A = (p) => `/api/admin${p}`;

function toast(title, text = '', bad = false) {
  const el = document.createElement('div');
  el.className = `toast${bad ? ' err' : ''}`;
  el.innerHTML = `<b>${esc(title)}</b>${text ? `<span>${esc(text)}</span>` : ''}`;
  $('#toasts').append(el);
  setTimeout(() => el.remove(), 4500);
}
const fail = (err) => toast('Não foi possível', err?.message || String(err), true);

// ---------- icons (outline, 24 grid) ----------
const PATHS = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  ticket: '<path d="M3 8a2 2 0 0 0 0 4v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4a2 2 0 0 1 0-4V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2z"/><path d="M13 5v2m0 4v2m0 4v2"/>',
  scale: '<path d="M12 3v18M5 7h14M7 7l-4 8h8zm10 0-4 8h8zM8 21h8"/>',
  shield: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  wallet: '<rect x="3" y="6" width="18" height="15" rx="2"/><path d="M3 10h18M16 15h2M7 6V4a1 1 0 0 1 1-1h10"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  gift: '<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18M12 8c-1.6-3.8-5.5-4-5.5-1.5S9.8 8 12 8zm0 0c1.6-3.8 5.5-4 5.5-1.5S14.2 8 12 8z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  share: '<circle cx="6" cy="12" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="m8.7 10.6 6.6-3.2m-6.6 6 6.6 3.2"/>',
  send: '<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  micoff: '<path d="M3 3l18 18M9 9v2a3 3 0 0 0 5.1 2.1M15 9.3V6a3 3 0 0 0-5.9-.7"/><path d="M19 11a7 7 0 0 1-1.1 3.8M5 11a7 7 0 0 0 10.6 6M12 18v3"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  insta: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1"/>',
  logout: '<path d="M10 17l5-5-5-5m5 5H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9A7 7 0 0 1 17 6.4L20 12M4 12l3 5.6A7 7 0 0 0 18.4 15"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  coins: '<circle cx="8" cy="8" r="5"/><path d="M12.5 4.5A5 5 0 1 1 10 13"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  alert: '<path d="m10.3 3.9-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3.1l-8-14a2 2 0 0 0-3.4 0z"/><path d="M12 9v4m0 4h.01"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  id: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="11" r="2.5"/><path d="M5.5 17a3.5 3.5 0 0 1 7 0M15 9h3m-3 4h3"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  tool: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  pulse: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
};
const ic = (name, size = 18) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] || PATHS.grid}</svg>`;

// ---------- labels ----------
const BET_STATUS = { open: ['Em aberto', 'blue'], won: ['Ganha', 'green'], lost: ['Perdida', 'red'], void: ['Anulada', ''], cashout: ['Cash out', 'violet'] };
const WD_STATUS = { pending: ['Pendente', 'amber'], approved: ['Aprovado', 'green'], rejected: ['Rejeitado', 'red'] };
const KYC = { not_submitted: ['Não enviado', ''], pending: ['Pendente', 'amber'], approved: ['Validado', 'green'], rejected: ['Rejeitado', 'red'] };
const EV_STATUS = { scheduled: 'Agendado', live: 'Ao vivo', finished: 'Terminado', cancelled: 'Cancelado' };
const TX = {
  deposit: 'Depósito', withdrawal: 'Levantamento', withdrawal_refund: 'Levantamento devolvido', bet: 'Aposta', payout: 'Prémio', refund: 'Reembolso',
  casino_out: 'Casino (enviado)', casino_in: 'Casino (voltou)', admin_credit: 'Crédito manual', admin_debit: 'Débito manual', bonus_convert: 'Bónus convertido',
  chargeback: 'Chargeback', cashout: 'Cash out', casino_bet: 'Casino (aposta)', casino_win: 'Casino (ganho)', free_spin_win: 'Ganhos Free Spins',
  affiliate_commission: 'Comissão de afiliado', affiliate_reversal: 'Comissão revertida', vip_reward: 'Prémio VIP', race_prize: 'Prémio de corrida',
};
const PROMO_STATUS = { active: ['Ativo', 'blue'], completed: ['Cumprido', 'green'], expired: ['Expirado', ''], cancelled: ['Cancelado', 'red'], used: ['Usada', 'green'], granted: ['Atribuído', 'green'], refused: ['Recusado', 'red'] };
const RISK_KIND = { profile: 'Perfil alterado', max_stake: 'Acima da aposta máxima', liability: 'Limite do jogo / seleção', refused: 'Conta bloqueada' };
const AFF_STATUS = { pending: ['Pendente', 'amber'], active: ['Ativo', 'green'], suspended: ['Suspenso', 'amber'], blocked: ['Bloqueado', 'red'] };
const pill = (map, key) => { const [t, c] = map[key] || [key, '']; return `<span class="pill ${c}">${esc(t)}</span>`; };

// The promotions and their fields: [key, label, type] (type: tiers, bool, spin, base, opt, games or a number).
const CAMPAIGNS = {
  welcome: { name: 'Boas-vindas', hint: 'Bónus no 1.º depósito', icon: 'gift' },
  firstBet: { name: 'Primeira aposta protegida', hint: 'Devolve a 1.ª aposta perdida em free bet', icon: 'shield' },
  reload: { name: 'Reload semanal', hint: 'Bónus num depósito da semana', icon: 'refresh' },
  cashback: { name: 'Cashback semanal', hint: 'Parte das perdas da semana', icon: 'coins' },
  accaBoost: { name: 'Boost de múltiplas', hint: 'Mais ganho por cada seleção', icon: 'trend' },
  earlyPayout: { name: 'Early Win', hint: 'Paga o 1X2 com vantagem de golos', icon: 'bolt' },
  casinoFs: { name: 'Free Spins de depósito', hint: 'Rodadas grátis no casino', icon: 'gift' },
  depositFb: { name: 'Free Bet de depósito', hint: 'Free bet consoante o depósito', icon: 'ticket' },
};
const PROMO_FIELDS = {
  welcome: [['percent', 'Bónus (%)'], ['minDeposit', 'Depósito mínimo (€)'], ['maxBonus', 'Bónus máximo (€)'], ['rolloverMult', 'Rollover (×)'], ['rolloverBase', 'Base do rollover', 'base'], ['minOdds', 'Odd mínima'], ['validityDays', 'Validade (dias)'], ['maxCountStake', 'Aposta máx. que conta (€)', 'opt'], ['maxCountPct', '… ou % do bónus', 'opt']],
  reload: [['percent', 'Bónus (%)'], ['minDeposit', 'Depósito mínimo (€)'], ['maxBonus', 'Bónus máximo (€)'], ['rolloverMult', 'Rollover (×)'], ['rolloverBase', 'Base do rollover', 'base'], ['minOdds', 'Odd mínima'], ['validityDays', 'Validade (dias)'], ['maxCountStake', 'Aposta máx. que conta (€)', 'opt'], ['maxCountPct', '… ou % do bónus', 'opt']],
  casinoFs: [['tiers', 'Escalões (depósito € : rodadas)', 'tiers'], ['spinValue', 'Valor por rodada', 'spin'], ['validityDays', 'Validade (dias)'], ['maxDeposit', 'Depósito máximo promocional (€)'], ['maxClaims', 'Máx. utilizações por jogador', 'opt'], ['firstDepositOnly', 'Só no 1.º depósito', 'bool'], ['games', 'Jogos (ID:€ separados por vírgula)', 'games']],
  depositFb: [['tiers', 'Escalões (depósito € : free bet €)', 'tiers'], ['minOdds', 'Odd mínima da free bet'], ['validityDays', 'Validade (dias)'], ['maxDeposit', 'Depósito máximo promocional (€)'], ['firstDepositOnly', 'Só no 1.º depósito', 'bool']],
  accaBoost: [['tiers', 'Escalões (seleções : % de boost)', 'tiers'], ['minOdds', 'Odd mínima por seleção'], ['maxBoost', 'Boost máximo por aposta (€)']],
  earlyPayout: [['goals', 'Golos de vantagem que pagam']],
  firstBet: [['minStake', 'Aposta mínima (€)'], ['minOdds', 'Odd mínima'], ['maxRefund', 'Reembolso máximo (€)'], ['validityDays', 'Validade (dias)']],
  cashback: [['percent', 'Cashback (%)'], ['minLoss', 'Perda mínima (€)'], ['max', 'Máximo por semana (€)'], ['rolloverMult', 'Rollover (×)'], ['minOdds', 'Odd mínima'], ['validityDays', 'Validade (dias)']],
};

// ---------- pages ----------
const PAGES = [
  { id: 'painel', label: 'Painel', icon: 'grid', group: '', sub: 'O que se passa agora e o que precisa de si' },
  { id: 'apostas', label: 'Apostas', icon: 'ticket', group: 'Desporto', sub: 'Bilhetes dos jogadores e liquidação manual' },
  { id: 'liquidacao', label: 'Liquidação', icon: 'scale', group: 'Desporto', sub: 'Jogos que precisam de um resultado' },
  { id: 'risco', label: 'Risco', icon: 'shield', group: 'Desporto', sub: 'Jogadores a vigiar, exposição e limites' },
  { id: 'utilizadores', label: 'Utilizadores', icon: 'users', group: 'Jogadores', sub: 'Contas, carteira, identidade e bónus' },
  { id: 'levantamentos', label: 'Levantamentos', icon: 'wallet', group: 'Jogadores', sub: 'Pedidos de levantamento' },
  { id: 'auditoria', label: 'Auditoria', icon: 'eye', group: 'Jogadores', sub: 'Quem mudou o quê e quando' },
  { id: 'promocoes', label: 'Promoções', icon: 'gift', group: 'Marketing', sub: 'Campanhas de bónus, free bets e free spins' },
  { id: 'campanhas', label: 'Campanhas', icon: 'mail', group: 'Marketing', sub: 'Email, SMS e notificações para os jogadores' },
  { id: 'afiliados', label: 'Afiliados', icon: 'share', group: 'Marketing', sub: 'Parceiros, links e comissões' },
  { id: 'telegram', label: 'Telegram', icon: 'send', group: 'Marketing', sub: 'Canal: jogos, bilhetes e publicações' },
  { id: 'instagram', label: 'Instagram', icon: 'insta', group: 'Marketing', sub: 'Central de conteúdos: análise, banners, aprovação e publicação' },
];

const S = { user: null, page: 'painel', arg: null, tab: {}, badges: { wd: 0, kyc: 0 }, totp: null, timer: null };

// ---------- modal ----------
function openModal(html, { wide = false } = {}) {
  closeModal();
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal${wide ? ' wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  back.addEventListener('mousedown', (e) => { if (e.target === back) closeModal(); });
  document.body.append(back);
  setTimeout(() => back.querySelector('input:not([type=hidden]):not([type=checkbox]), textarea, select')?.focus(), 30);
  return back.firstElementChild;
}
function closeModal() { $('.modal-back')?.remove(); }
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
const modalHead = (title, text = '') => `<div class="modal-head"><div class="grow"><h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}</div>
  <button class="btn icon ghost sm" type="button" data-close aria-label="Fechar">${ic('x', 16)}</button></div>`;

/**
 * A question in a dialog: fields [{ name, label, type, value, required, options, placeholder, min, step }].
 * Resolves with the values, or null when cancelled.
 */
function ask({ title, text = '', fields = [], ok = 'Confirmar', danger = false }) {
  return new Promise((resolve) => {
    const field = (f) => {
      if (f.type === 'select') return `<label class="field"><span>${esc(f.label)}</span><select name="${f.name}">${f.options.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(f.value ?? '') ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
      if (f.type === 'textarea') return `<label class="field"><span>${esc(f.label)}</span><textarea name="${f.name}" rows="4"${f.required ? ' required' : ''} placeholder="${esc(f.placeholder || '')}">${esc(f.value ?? '')}</textarea></label>`;
      return `<label class="field"><span>${esc(f.label)}</span><input name="${f.name}" type="${f.type || 'text'}" value="${esc(f.value ?? '')}"${f.required ? ' required' : ''}${f.min !== undefined ? ` min="${f.min}"` : ''}${f.step ? ` step="${f.step}"` : ''}${f.minlength ? ` minlength="${f.minlength}"` : ''} placeholder="${esc(f.placeholder || '')}" autocomplete="off"></label>`;
    };
    const box = openModal(`${modalHead(title, text)}<form data-ask>${fields.map(field).join('')}
      <div class="modal-foot"><button class="btn ghost" type="button" data-close>Cancelar</button><button class="btn ${danger ? 'danger' : 'primary'}">${esc(ok)}</button></div></form>`);
    const done = (v) => { closeModal(); resolve(v); };
    box.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => done(null)));
    box.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      done(Object.fromEntries(new FormData(e.target).entries()));
    });
  });
}
const confirmBox = (title, text, ok = 'Confirmar', danger = false) => ask({ title, text, ok, danger }).then((v) => v !== null);

// ---------- sign-in ----------
function loginView(error = '', need2fa = false, keep = {}) {
  return `<div class="login"><form class="login-card" data-form="login" novalidate>
    <div class="login-mark"><span class="logo">B62</span><div><b>Bet62</b><small>Painel de operação</small></div></div>
    <h1>Entrar</h1><p>Acesso reservado à equipa de operação.</p>
    ${error ? `<div class="form-error">${esc(error)}</div>` : ''}
    <label class="field"><span>Email</span><input name="email" type="email" required autocomplete="username" value="${esc(keep.email || '')}"></label>
    <label class="field"><span>Palavra-passe</span><input name="password" type="password" required autocomplete="current-password" value="${esc(keep.password || '')}"></label>
    ${need2fa ? '<label class="field"><span>Código da app de autenticação</span><input name="code" inputmode="numeric" maxlength="6" placeholder="000000" autocomplete="one-time-code" required></label>' : ''}
    <button class="btn primary block">Entrar ${ic('arrow', 16)}</button>
    <a class="alt" href="/">Voltar ao site</a>
  </form></div>`;
}

async function twoFaGate() {
  const setup = S.totp;
  $('#app').innerHTML = `<div class="login"><div class="login-card">
    <div class="login-mark"><span class="logo">B62</span><div><b>Segurança</b><small>Verificação em dois passos</small></div></div>
    <h1>Ative a verificação em dois passos</h1>
    <p>Para entrar no painel é preciso um código de uma app de autenticação (Google Authenticator, Authy, Microsoft Authenticator).</p>
    ${setup ? `<p class="small">1. Na app, adicione esta chave (ou toque no botão no telemóvel):</p>
      <div class="secret">${esc(setup.secret)}</div>
      <a class="btn block" href="${esc(setup.url)}">Abrir na app de autenticação</a>
      <p class="small">2. Escreva o código de 6 dígitos que a app mostra:</p>
      <form data-form="totp-enable"><label class="field"><input name="code" inputmode="numeric" maxlength="6" placeholder="000000" required></label>
      <button class="btn primary block">Ativar e entrar</button></form>
      <p class="small muted">Se der "código incorreto", confirme que a hora do telemóvel está em automático.</p>`
      : '<button class="btn primary block" data-act="totp-setup">Começar</button>'}
    <a class="alt" href="#" data-act="logout">Sair</a></div></div>`;
}

// ---------- installed app (PWA) ----------
// The panel installs as its own app ("B62 Operação"): its service worker (scope /operacao) and, on Android / desktop
// Chrome, the browser's install prompt kept for the sidebar's "Instalar app"; iPhone shows how to add it by hand.
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/operacao-sw.js', { scope: '/operacao' }).catch(() => {}));
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); S.install = e; if (S.user) shell(), load(); });
window.addEventListener('appinstalled', () => { S.install = null; if (S.user) shell(), load(); toast('App instalada', 'O painel de operação está no ecrã principal.'); });

// ---------- shell ----------
function shell() {
  const groups = [...new Set(PAGES.map((p) => p.group))];
  const nav = groups.map((g) => `${g ? `<div class="nav-group">${esc(g)}</div>` : ''}${PAGES.filter((p) => p.group === g).map((p) => {
    const n = p.id === 'levantamentos' ? S.badges.wd : p.id === 'utilizadores' ? S.badges.kyc : 0;
    return `<button class="nav${p.id === S.page ? ' on' : ''}" data-go="${p.id}">${ic(p.icon)}<span class="grow">${esc(p.label)}</span>${n ? `<span class="badge">${n}</span>` : ''}</button>`;
  }).join('')}`).join('');
  const u = S.user;
  $('#app').innerHTML = `<div class="ops">
    <aside class="side">
      <div class="brand"><span class="logo">B62</span><div><b>Bet62</b><small>Operação</small></div></div>
      <nav>${nav}</nav>
      <div class="side-foot">
        ${S.install ? `<button class="nav install" data-act="install">${ic('deposit')}<span class="grow">Instalar app</span></button>` : ''}
        ${!S.install && isIOS() && !standalone() ? `<div class="install-hint small">${ic('deposit', 15)} Instalar no iPhone: Partilhar → <b>Adicionar ao ecrã principal</b></div>` : ''}
        ${u.staff === 'full' ? `<a class="nav" href="/admin">${ic('tool')}<span class="grow">Painel técnico</span></a>` : ''}
        <div class="me"><span class="avatar">${esc(initials(u.name))}</span><div class="grow"><b>${esc(u.name)}</b><small>${u.staff === 'full' ? 'Técnico' : 'Operação'}</small></div>
          <button class="btn icon ghost sm" data-act="logout" title="Sair" aria-label="Sair">${ic('logout', 17)}</button></div>
      </div>
    </aside>
    <div class="main">
      <header class="top">
        <button class="btn icon ghost menu-btn" data-act="menu" aria-label="Menu">${ic('menu')}</button>
        <div class="grow"><h1 id="pageTitle"></h1><div class="crumb" id="pageSub"></div></div>
        <button class="btn ai-top" data-act="ai-open" aria-label="Jarvis, o assistente IA">${ic('bolt', 16)} Jarvis</button>
        <button class="btn icon ghost" data-act="reload" title="Atualizar" aria-label="Atualizar">${ic('refresh', 17)}</button>
      </header>
      <div class="feed-alert hidden" id="feedAlert"></div>
      <main class="content" id="content"></main>
    </div></div>
    <button class="ai-fab" data-act="ai-open" aria-label="Jarvis, o assistente IA">${ic('bolt', 18)}<span>Jarvis</span></button>
    <div class="ai-drawer${S.ai.open ? '' : ' hidden'}" id="aiDrawer" role="dialog" aria-label="Jarvis"></div>`;
  renderAi();
}

// ---------- the AI assistant (every page): web search, the site's figures, voice ----------
S.ai = { open: false, busy: false, rec: null, speak: false, messages: [] };
try { S.ai.messages = JSON.parse(sessionStorage.getItem('ops_ai') || '[]').slice(-30); S.ai.speak = localStorage.getItem('ops_ai_speak') === '1'; } catch { /* storage off */ }
const aiSave = () => { try { sessionStorage.setItem('ops_ai', JSON.stringify(S.ai.messages.slice(-30))); } catch { /* storage off */ } };
// A little formatting for the answers: **bold**, "- " lists and line breaks (everything escaped first).
const aiFormat = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^\s*[-•*] (.*)$/gm, '<span class="ai-li">• $1</span>')
  .replace(/\n{2,}/g, '\n').replace(/<\/span>\n/g, '</span>').replace(/\n/g, '<br>');
const usd = (v) => `${(Number(v) || 0).toFixed(2).replace('.', ',')} $`;
const AI_TOOL = { 'pesquisa na web': 'Pesquisa na web', estatisticas_site: 'Estatísticas do site', tarefas_pendentes: 'Tarefas pendentes', jogos_do_site: 'Jogos do site', instagram_conta: 'Conta do Instagram', criar_publicacoes_instagram: 'Análise Instagram', criar_imagem_promocao: 'Estúdio IA', ver_criacoes: 'Estado das criações', enviar_imagem_para_aprovacao: 'Enviada para aprovação', estado_fornecedores: 'Estado dos fornecedores', ajuda_painel: 'Guia do painel', consumo_openai: 'Consumo da OpenAI', corrigir_jogos_presos: 'Jogos presos', procurar_no_feed: 'Feed BETBY', jogos_liquidados_a_meio: 'Liquidados a meio', mercados_do_jogo: 'Mercados do jogo' };
const AI_SUGGEST = ['Os fornecedores (BETBY e WinHouse) estão a funcionar?', 'Como estão as estatísticas de hoje?', 'Quantas pessoas estão no site agora?', 'O que está pendente para tratar?', 'Que jogos grandes há hoje no futebol europeu?', 'Dá-me 5 ideias para ganhar seguidores no Instagram', 'Cria as publicações de hoje para o Instagram', 'Cria um Story da promoção de 1.º depósito'];
function renderAi() {
  const box = $('#aiDrawer');
  if (!box) return;
  box.classList.toggle('hidden', !S.ai.open);
  $('.ai-fab')?.classList.toggle('hidden', S.ai.open);
  document.querySelectorAll('.ai-top, .ai-fab').forEach((b) => b.classList.toggle('in-call', !!S.call)); // a call goes on while you look around
  if (!S.ai.open) return;
  if (S.call) { renderCall(box); return; }
  const msgs = S.ai.messages.map((m, i) => (m.role === 'user' ? `<div class="ai-msg me">${aiFormat(m.content)}</div>`
    : `<div class="ai-msg bot${m.error ? ' err' : ''}">${aiFormat(m.content)}
        ${m.used?.length ? `<div class="ai-used">${m.used.map((u) => `<span>${esc(AI_TOOL[u] || u)}</span>`).join('')}</div>` : ''}
        ${m.sources?.length ? `<div class="ai-src"><b>Fontes</b>${m.sources.map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a>`).join('')}</div>` : ''}
        ${(m.actions || []).map((a, j) => `<button class="btn sm" data-act="ai-action" data-i="${i}" data-j="${j}">${esc(a.texto || 'Abrir')}</button>`).join('')}
        ${m.error ? '' : `<button class="ai-say" data-act="ai-say" data-i="${i}" title="Ouvir" aria-label="Ouvir">${ic('pulse', 14)}</button>`}</div>`)).join('');
  box.innerHTML = `<div class="ai-head">${ic('bolt', 17)}<b class="grow">Jarvis</b>
      <button class="btn sm primary ai-call-btn" data-act="call-start" title="Conversar por voz, como ao telefone">${ic('phone', 15)} Conversar</button>
      <label class="check small" title="Ler as respostas em voz alta"><span class="switch"><input type="checkbox" data-ai-speak${S.ai.speak ? ' checked' : ''}><i></i></span> Voz</label>
      <button class="btn icon ghost sm" data-act="ai-clear" title="Nova conversa" aria-label="Nova conversa">${ic('refresh', 16)}</button>
      <button class="btn icon ghost sm" data-act="ai-close" title="Fechar" aria-label="Fechar">${ic('x', 17)}</button></div>
    <div class="ai-msgs" id="aiMsgs">${msgs || `<div class="ai-hello"><p>Olá, sou o <b>Jarvis</b>. Pergunte o que quiser: números do site, jogos e notícias (pesquiso na internet sozinho), como configurar algo no painel, o estado dos fornecedores… ou peça-me para criar. Toque em <b>Conversar</b> para falarmos por voz.</p>
        <div class="ai-sugs">${AI_SUGGEST.map((t) => `<button class="btn sm" data-act="ai-suggest" data-text="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>`}
      ${S.ai.busy ? `<div class="ai-msg bot"><span class="ai-typing">${S.ai.busy === 'voice' ? 'A ouvir o áudio…' : 'A pensar…'}</span></div>` : ''}</div>
    <form class="ai-input" data-form="ai-send"><textarea id="aiInput" name="text" rows="1" maxlength="4000" placeholder="${S.ai.rec ? 'A gravar… toque no microfone para parar' : 'Escreva ou fale…'}"${S.ai.busy ? ' disabled' : ''}></textarea>
      <button type="button" class="btn icon ai-mic${S.ai.rec ? ' rec' : ''}" data-act="ai-mic" title="${S.ai.rec ? 'Parar e enviar' : 'Falar'}" aria-label="Microfone"${S.ai.busy ? ' disabled' : ''}>${ic('mic', 18)}</button>
      <button class="btn icon primary" aria-label="Enviar"${S.ai.busy ? ' disabled' : ''}>${ic('send', 17)}</button></form>
    <p class="ai-note">As respostas da IA podem ter erros: confirme os números importantes no painel.</p>`;
  const list = $('#aiMsgs');
  if (list) list.scrollTop = list.scrollHeight;
}
async function aiAsk(text) {
  const q = String(text || '').trim();
  if (!q || S.ai.busy) return;
  S.ai.messages.push({ role: 'user', content: q });
  S.ai.busy = true; aiSave(); renderAi();
  try {
    const r = await api(A('/assistant/ask'), { method: 'POST', body: { messages: S.ai.messages.filter((m) => !m.error).map((m) => ({ role: m.role, content: m.content })) } });
    S.ai.messages.push({ role: 'assistant', content: r.text, sources: r.sources || [], used: r.used || [], actions: r.actions || [] });
    if (S.ai.speak) aiSpeak(r.text);
  } catch (err) {
    S.ai.messages.push({ role: 'assistant', content: `Não foi possível: ${err.message}`, error: true });
  } finally { S.ai.busy = false; aiSave(); renderAi(); }
}
let aiAudio = null;
async function aiSpeak(text) {
  try {
    const res = await fetch(A('/assistant/speak'), { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Voz indisponível');
    aiAudio?.pause();
    aiAudio = new Audio(URL.createObjectURL(await res.blob()));
    await aiAudio.play();
  } catch (err) { toast('Voz', err.message, true); }
}
// The microphone: record (up to 60 s), then OpenAI turns it into text and the question is sent.
async function aiMic() {
  if (S.ai.rec) { S.ai.rec.stop(); return; }
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { toast('Microfone', 'Este browser não permite gravar áudio aqui.', true); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { toast('Microfone', 'Sem acesso ao microfone: autorize-o nas definições do browser.', true); return; }
  const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
  const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
  rec.onstop = async () => {
    stream.getTracks().forEach((t) => t.stop());
    clearTimeout(S.ai.recTimer); S.ai.rec = null;
    const blob = new Blob(chunks, { type: rec.mimeType || type || 'audio/webm' });
    if (blob.size < 1200) { renderAi(); return; }
    S.ai.busy = 'voice'; renderAi();
    try {
      const b64 = await new Promise((ok, ko) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1] || ''); fr.onerror = ko; fr.readAsDataURL(blob); });
      const r = await api(A('/assistant/transcribe'), { method: 'POST', body: { audio: b64, mime: blob.type } });
      S.ai.busy = false;
      if (r.text) await aiAsk(r.text); else { toast('Microfone', 'Não percebi o áudio. Tente outra vez.', true); renderAi(); }
    } catch (err) { S.ai.busy = false; toast('Microfone', err.message, true); renderAi(); }
  };
  rec.start();
  S.ai.rec = rec;
  S.ai.recTimer = setTimeout(() => { if (rec.state === 'recording') rec.stop(); }, 60_000);
  renderAi();
}
// ---------- conversation by voice: hands-free, both ways, like a phone call ----------
// The microphone stays open; when the person stops talking (≈1.1 s of silence) the recording goes to the server, which
// turns it into text, asks the assistant (short, spoken answers) and sends back the answer's voice. Talking while the
// assistant speaks interrupts it. Nothing is recorded when nobody talks.
const CALL_STATE = { listen: 'A ouvir…', think: 'A pensar…', speak: 'A falar…', muted: 'Microfone desligado' };
const CALL_TICK = 50;
function silentWav() { // a tiny silent clip played inside the tap, so the phone lets us play the answers later
  const b = new DataView(new ArrayBuffer(44 + 800));
  const w = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); b.setUint32(4, 36 + 800, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, 8000, true); b.setUint32(28, 16000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, 800, true);
  return URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }));
}
function renderCall(box) {
  const c = S.call;
  box.innerHTML = `<div class="ai-head">${ic('phone', 17)}<b class="grow">Jarvis · conversa por voz</b>
      <button class="btn icon ghost sm" data-act="call-end" title="Terminar" aria-label="Terminar">${ic('x', 17)}</button></div>
    <div class="call${c.image ? ' has-img' : ''}">
      <button class="call-orb is-${c.state}" id="callOrb" data-act="call-orb" aria-label="${c.state === 'speak' ? 'Interromper' : CALL_STATE[c.state]}"><i></i><span>${ic(c.state === 'muted' ? 'micoff' : c.state === 'speak' ? 'pulse' : c.state === 'think' ? 'bolt' : 'mic', 34)}</span></button>
      <p class="call-state">${CALL_STATE[c.state]}</p>
      <p class="call-hint">${c.state === 'speak' ? 'Pode interromper: basta falar (ou tocar no círculo).' : c.state === 'think' ? (c.heard ? '' : 'A perceber o que disse…') : c.state === 'muted' ? 'Toque no microfone para continuar.' : 'Fale à vontade. Quando parar, eu respondo.'}</p>
      <div class="call-lines">${c.heard ? `<p class="you"><b>Você</b>${esc(c.heard)}</p>` : ''}${c.said ? `<p class="bot"><b>Jarvis</b>${esc(c.said)}</p>` : ''}</div>
      ${c.watch ? `<p class="call-hint">${ic('refresh', 13)} A criar a imagem… aviso quando estiver pronta.</p>` : ''}
      ${c.image ? `<a class="call-img${c.image.format === 'feed' ? ' sq' : ''}" href="${esc(c.image.url)}" target="_blank" rel="noopener"><img src="${esc(c.image.url)}" alt="Imagem criada"></a>` : ''}
      ${c.actions?.length ? `<div class="call-acts">${c.actions.map((a, j) => `<button class="btn sm" data-act="ai-action" data-i="${c.msgIndex}" data-j="${j}">${esc(a.texto || 'Abrir')}</button>`).join('')}</div>` : ''}
    </div>
    <div class="call-ctl">
      <button class="btn icon call-mute${c.state === 'muted' ? ' on' : ''}" data-act="call-mute" title="${c.state === 'muted' ? 'Ligar microfone' : 'Desligar microfone'}" aria-label="Microfone">${ic(c.state === 'muted' ? 'micoff' : 'mic', 20)}</button>
      <button class="btn call-end" data-act="call-end">${ic('phone', 17)} Terminar</button>
    </div>`;
}
function callSet(state) { if (!S.call) return; S.call.state = state; S.call.speech = false; S.call.loud = 0; renderAi(); }
async function callStart() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined' || !AC) { toast('Conversa por voz', 'Este browser não permite usar o microfone aqui.', true); return; }
  const player = new Audio(); player.playsInline = true; player.setAttribute('playsinline', '');
  player.src = silentWav(); player.play().catch(() => {}); // unlocked inside the tap (iPhone)
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch { toast('Conversa por voz', 'Sem acesso ao microfone: autorize-o nas definições do browser.', true); return; }
  const ctx = new AC();
  try { await ctx.resume(); } catch { /* resumes on its own */ }
  const an = ctx.createAnalyser(); an.fftSize = 1024;
  ctx.createMediaStreamSource(stream).connect(an);
  S.call = { stream, ctx, an, player, state: 'listen', heard: '', said: '', noise: 0.008, loud: 0, speech: false, timer: 0, rec: null };
  if (S.ai.rec) S.ai.rec.stop();
  aiAudio?.pause();
  S.call.timer = setInterval(callTick, CALL_TICK);
  renderAi();
  callRecord();
}
function callEnd() {
  const c = S.call; if (!c) return;
  S.call = null;
  clearInterval(c.timer); clearInterval(c.watch?.timer);
  if (c.rec && c.rec.state !== 'inactive') { c.rec.discard = true; c.rec.stop(); }
  c.player.pause();
  c.stream.getTracks().forEach((t) => t.stop());
  c.ctx.close?.().catch?.(() => {});
  renderAi();
}
function callLevel(an) {
  const a = new Uint8Array(an.fftSize); an.getByteTimeDomainData(a);
  let sum = 0; for (const v of a) { const x = (v - 128) / 128; sum += x * x; }
  return Math.sqrt(sum / a.length);
}
function callRecord() { // a fresh recording for the next thing the person says
  const c = S.call; if (!c) return;
  const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
  const rec = new MediaRecorder(c.stream, type ? { mimeType: type } : undefined);
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
  rec.onstop = () => { if (!rec.discard && S.call === c) callSend(new Blob(chunks, { type: rec.mimeType || type || 'audio/webm' })); };
  rec.started = Date.now();
  rec.start();
  c.rec = rec; c.speech = false; c.voiceAt = 0; c.loud = 0;
}
function callTick() {
  const c = S.call; if (!c) return;
  const lvl = callLevel(c.an);
  const orb = $('#callOrb');
  if (orb) orb.style.setProperty('--lvl', String(Math.min(1, lvl * 9).toFixed(3)));
  const thr = Math.max(0.018, c.noise * 3);
  if (c.state === 'listen' && c.notice && !c.speech) { const t = c.notice; c.notice = ''; callSay(t); return; }
  if (c.state === 'listen' && c.rec) {
    if (!c.speech) c.noise = c.noise * 0.97 + Math.min(lvl, 0.05) * 0.03; // learn the room's noise
    if (lvl > thr) { c.loud += 1; c.voiceAt = Date.now(); } else c.loud = 0;
    if (!c.speech && c.loud >= 3) c.speech = true; // ≥150 ms of voice
    const age = Date.now() - c.rec.started;
    if (c.speech && (Date.now() - c.voiceAt > 1100 || age > 45_000)) { c.state = 'think'; c.heard = ''; c.said = ''; c.rec.stop(); renderAi(); return; }
    if (!c.speech && age > 20_000) { c.rec.discard = true; c.rec.stop(); callRecord(); } // nothing said: start over (keeps it small)
  } else if (c.state === 'speak') {
    // Interrupting: clearly louder than the echo of our own voice, for ~300 ms.
    if (lvl > Math.max(0.06, thr * 2.5)) c.loud += 1; else c.loud = Math.max(0, c.loud - 1);
    if (c.loud >= 6) { c.player.pause(); callSet('listen'); callRecord(); }
  }
}
async function callSend(blob) {
  const c = S.call; if (!c) return;
  if (blob.size < 1500) { callSet('listen'); callRecord(); return; }
  try {
    const b64 = await new Promise((ok, ko) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1] || ''); fr.onerror = ko; fr.readAsDataURL(blob); });
    const history = S.ai.messages.filter((m) => !m.error).slice(-14).map((m) => ({ role: m.role, content: m.content }));
    const r = await api(A('/assistant/talk'), { method: 'POST', body: { audio: b64, mime: blob.type, messages: history } });
    if (S.call !== c) return; // the call ended meanwhile
    if (!r.heard) { callSet('listen'); callRecord(); return; }
    S.ai.messages.push({ role: 'user', content: r.heard });
    S.ai.messages.push({ role: 'assistant', content: r.text, sources: r.sources || [], used: r.used || [], actions: r.actions || [] });
    aiSave();
    c.heard = r.heard; c.said = r.text;
    c.actions = r.actions || []; c.msgIndex = S.ai.messages.length - 1;
    const made = c.actions.find((a) => a.chat);
    if (made) callWatch(made.chat);
    if (!r.audio) { callSet('listen'); callRecord(); return; }
    const bytes = Uint8Array.from(atob(r.audio), (ch) => ch.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
    c.player.onended = () => { URL.revokeObjectURL(url); if (S.call === c && c.state === 'speak') { callSet('listen'); callRecord(); } };
    c.player.src = url;
    callSet('speak');
    await c.player.play().catch(() => { if (S.call === c) { callSet('listen'); callRecord(); } });
  } catch (err) {
    if (S.call !== c) return;
    c.said = `Não foi possível: ${err.message}`;
    callSet('listen'); callRecord();
  }
}
// Something was asked of the AI studio: follow it, show the picture here when it is ready and say so.
function callWatch(chatId) {
  const c = S.call; if (!c) return;
  clearInterval(c.watch?.timer);
  const since = Date.now();
  const check = async () => {
    if (S.call !== c) return;
    if (Date.now() - since > 5 * 60_000) { clearInterval(c.watch?.timer); c.watch = null; renderAi(); return; }
    try {
      const chat = await api(A(`/ig-content/studio/${chatId}`));
      if (chat.working || S.call !== c) return;
      clearInterval(c.watch?.timer); c.watch = null;
      const m = chat.messages.filter((x) => x.role === 'assistant').pop();
      let say;
      if (m?.image) {
        c.image = { url: m.image, format: m.format };
        say = m.verify?.ok ? 'A imagem está pronta, já a pode ver aqui. Quer que mude alguma coisa ou que a envie para aprovação?'
          : 'A imagem está pronta, mas alguns textos não conferem com a promoção. Quer que a corrija?';
      } else say = String(m?.text || 'O Estúdio respondeu sem imagem; veja no Estúdio IA.').slice(0, 600);
      S.ai.messages.push({ role: 'assistant', content: say, actions: [{ pagina: 'instagram', tab: 'criar', chat: chatId, texto: 'Abrir o Estúdio IA' }] }); aiSave();
      c.actions = S.ai.messages[S.ai.messages.length - 1].actions; c.msgIndex = S.ai.messages.length - 1;
      c.notice = say; renderAi();
    } catch { /* tries again */ }
  };
  c.watch = { timer: setInterval(check, 5000) };
}
async function callSay(text) { // the assistant speaks first (e.g. "the picture is ready"), then listens again
  const c = S.call; if (!c) return;
  if (c.rec && c.rec.state !== 'inactive') { c.rec.discard = true; c.rec.stop(); }
  c.said = text; c.heard = ''; callSet('think');
  try {
    const res = await fetch(A('/assistant/speak'), { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
    if (!res.ok || S.call !== c) throw new Error('voz');
    const url = URL.createObjectURL(await res.blob());
    c.player.onended = () => { URL.revokeObjectURL(url); if (S.call === c && c.state === 'speak') { callSet('listen'); callRecord(); } };
    c.player.src = url;
    callSet('speak');
    await c.player.play();
  } catch { if (S.call === c) { callSet('listen'); callRecord(); } }
}

document.addEventListener('keydown', (e) => {
  if (e.target?.id === 'aiInput' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); const t = e.target.value; e.target.value = ''; aiAsk(t); }
});
document.addEventListener('change', (e) => {
  if (e.target?.matches?.('[data-ai-speak]')) { S.ai.speak = e.target.checked; try { localStorage.setItem('ops_ai_speak', S.ai.speak ? '1' : '0'); } catch { /* storage off */ } }
});
function syncNav() {
  $$('.nav[data-go]').forEach((b) => b.classList.toggle('on', b.dataset.go === S.page));
  const p = PAGES.find((x) => x.id === S.page);
  $('#pageTitle').textContent = p.label;
  $('#pageSub').textContent = p.sub;
  document.title = `${p.label} · Bet62 Operação`;
  $('.ops')?.classList.remove('menu-open');
}
function setBadges() {
  // Jarvis's alert: a provider is failing (BETBY / WinHouse / the import / live games / settlement).
  const fa = $('#feedAlert');
  if (fa) {
    fa.classList.toggle('hidden', !S.badges.feed);
    fa.innerHTML = S.badges.feed ? `${ic('alert', 16)}<span class="grow"><b>Jarvis:</b> ${S.badges.feed === 1 ? 'há um problema' : `há ${S.badges.feed} problemas`} com os fornecedores de dados.</span>
      <button class="btn sm" data-act="feed-ask">Ver</button>` : '';
  }
  for (const [id, n] of [['levantamentos', S.badges.wd], ['utilizadores', S.badges.kyc]]) {
    const b = $(`.nav[data-go="${id}"]`);
    if (!b) continue;
    let el = b.querySelector('.badge');
    if (!n) { el?.remove(); continue; }
    if (!el) { el = document.createElement('span'); el.className = 'badge'; b.append(el); }
    el.textContent = String(n);
  }
}
async function pollBadges() {
  try {
    const s = await api(A('/stats'));
    S.badges.wd = s.pendingWithdrawals || 0;
    S.badges.feed = s.feedIncidents || 0;
    setBadges();
  } catch { /* next time */ }
}

// ---------- routing ----------
function route() {
  const [, page, arg] = location.hash.split('/');
  S.page = PAGES.some((p) => p.id === page) ? page : 'painel';
  S.arg = arg || null;
  if (!S.user) return;
  if (!$('.ops')) shell();
  syncNav();
  load();
}
const go = (page, arg = null) => { location.hash = `#/${page}${arg ? `/${arg}` : ''}`; };
window.addEventListener('hashchange', route);

const loader = '<div class="empty"><span class="spin"></span></div>';
const empty = (icon, title, text = '') => `<div class="empty">${ic(icon, 30)}<b>${esc(title)}</b>${esc(text)}</div>`;
const tabsBar = (key, list, def) => {
  const cur = S.tab[key] || def;
  return `<div class="tabs">${list.map(([id, label, n]) => `<button class="tab${id === cur ? ' on' : ''}" data-tab="${key}:${id}">${esc(label)}${n !== undefined && n !== null ? `<span class="count">${n}</span>` : ''}</button>`).join('')}</div>`;
};
const curTab = (key, def) => S.tab[key] || def;

let loadSeq = 0;
async function load() {
  const box = $('#content');
  if (!box) return;
  const seq = ++loadSeq;
  box.innerHTML = loader;
  try {
    const html = await (VIEWS[S.page] || VIEWS.painel)();
    if (seq !== loadSeq) return;
    box.innerHTML = html;
    AFTER[S.page]?.();
  } catch (err) {
    if (seq !== loadSeq) return;
    if (err.data?.code === 'TWO_FA_REQUIRED') { twoFaGate(); return; }
    if (err.status === 401) { S.user = null; $('#app').innerHTML = loginView('A sessão terminou. Entre outra vez.'); return; }
    box.innerHTML = `<div class="notice red">${ic('alert')}<div><b>Não foi possível abrir esta página.</b><br>${esc(err.message)}</div></div>`;
  }
}

// ---------- Painel ----------
const kpi = (icon, label, value, sub = '', tone = '') => `<div class="kpi ${tone}"><span class="lbl"><span class="ico">${ic(icon, 15)}</span>${esc(label)}</span><strong title="${esc(value)}">${esc(value)}</strong>${sub ? `<em>${esc(sub)}</em>` : ''}</div>`;
const VIEWS = {};
const AFTER = {};

VIEWS.painel = async () => {
  const [s, st, v, us, rk, al] = await Promise.all([
    api(A('/stats')), api(A('/settlement')).catch(() => null), api(A('/visits')).catch(() => null),
    api(A('/users')).catch(() => null), api(A('/risk')).catch(() => null), api(A('/alerts')).catch(() => null),
  ]);
  S.badges.wd = s.pendingWithdrawals || 0; S.badges.kyc = us?.kycPending?.length || 0; setBadges();
  const sm = st?.summary || {};
  const todos = [
    s.pendingWithdrawals && { go: 'levantamentos', icon: 'wallet', tone: 'red', n: s.pendingWithdrawals, t: 'Levantamentos à espera', d: `${money(s.pendingWithdrawalAmount)} para aprovar` },
    us?.kycPending?.length && { go: 'utilizadores', tab: 'users:kyc', icon: 'id', tone: '', n: us.kycPending.length, t: 'Documentos de identidade', d: 'Validar ou rejeitar' },
    st?.queue?.length && { go: 'liquidacao', icon: 'scale', tone: 'blue', n: st.queue.length, t: 'Jogos por liquidar', d: 'Precisam de um resultado manual' },
    rk?.sanctions?.hits?.length && { go: 'risco', tab: 'risk:sanctions', icon: 'shield', tone: 'red', n: rk.sanctions.hits.length, t: 'Possíveis sanções', d: 'Confirmar ou marcar falso positivo' },
    rk?.alerts?.length && { go: 'risco', icon: 'alert', tone: '', n: rk.alerts.length, t: 'Jogadores a vigiar', d: 'Alertas de risco' },
  ].filter(Boolean);
  const max = Math.max(1, ...(v?.days || []).map((d) => d.visitors));
  const FEED = { reg: ['users', 'Novo registo'], deposit: ['coins', 'Depósito'], withdrawal: ['wallet', 'Pedido de levantamento'] };
  return `
    <div class="kpis">
      ${kpi('users', 'Jogadores', int(s.users), 'contas registadas')}
      ${kpi('ticket', 'Apostas em aberto', int(s.openBets), `${money(s.openStake)} apostado`, 'violet')}
      ${kpi('trend', 'Receita bruta', money(s.grossRevenue), 'apostas liquidadas', 'green')}
      ${kpi('wallet', 'Saldos dos clientes', money(s.customerBalances), 'dinheiro dos jogadores', 'amber')}
    </div>
    <div class="kpis">
      ${kpi('alert', 'Responsabilidade máxima', money(sm.maxLiability), 'se todas as apostas ganharem', 'red')}
      ${kpi('scale', 'Liquidadas hoje', int(sm.settledToday), `${money(sm.stakesSettledToday)} apostado`)}
      ${kpi('coins', 'Pago hoje', money(sm.paidToday), 'prémios', 'amber')}
      ${kpi('trend', 'Margem hoje', money(sm.marginToday), 'apostado − pago', Number(sm.marginToday) < 0 ? 'red' : 'green')}
    </div>
    <div class="cols">
      <div>
        <div class="card"><div class="card-head"><h3>Para tratar</h3><span class="grow"></span><span class="muted small">${todos.length ? `${todos.length} assunto(s)` : ''}</span></div>
          ${todos.length ? todos.map((t) => `<button class="todo ${t.tone}" data-go="${t.go}"${t.tab ? ` data-settab="${t.tab}"` : ''}><span class="ico">${ic(t.icon)}</span><span class="grow"><b>${esc(t.t)}</b><small>${esc(t.d)}</small></span><span class="n">${int(t.n)}</span></button>`).join('')
            : `<div class="all-clear">${ic('check')} Está tudo em dia.</div>`}
        </div>
        ${v ? `<div class="card"><div class="card-head"><h3>Visitas</h3><span class="grow"></span><span class="small"><span class="live-dot"></span>&nbsp; ${int(v.online.now)} no site agora</span></div>
          <div class="stats">
            <div class="stat"><small>Hoje</small><b>${int(v.today.visitors)}</b></div>
            <div class="stat"><small>Ontem</small><b>${int(v.yesterday.visitors)}</b></div>
            <div class="stat"><small>Últimos 7 dias</small><b>${int(v.week.visitors)}</b></div>
            <div class="stat"><small>Últimos 30 dias</small><b>${int(v.month.visitors)}</b></div>
          </div>
          <div class="bars">${v.days.map((d) => `<div class="bar" title="${esc(d.day)}: ${int(d.visitors)} visitantes"><i data-h="${Math.round((d.visitors / max) * 100)}"></i><small>${esc(d.day.slice(8))}/${esc(d.day.slice(5, 7))}</small></div>`).join('')}</div></div>` : ''}
      </div>
      <div class="card"><div class="card-head"><h3>Atividade recente</h3></div>
        ${(al?.events || []).length ? al.events.slice(0, 14).map((e) => `<div class="feed-item"><span class="dot">${ic((FEED[e.type] || ['pulse'])[0], 16)}</span><div class="grow"><b>${esc((FEED[e.type] || [0, e.type])[1])}</b><small>${esc(e.text)}</small></div><small class="muted">${esc(ago(e.at))}</small></div>`).join('')
          : empty('pulse', 'Sem atividade ainda')}
      </div>
    </div>`;
};
AFTER.painel = () => { for (const i of $$('.bar i[data-h]')) i.style.setProperty('height', `${Math.max(3, Number(i.dataset.h) || 0)}%`); };

// ---------- Apostas ----------
const ticketHtml = (b, { settle = false, user = true } = {}) => {
  const open = settle && b.status === 'open';
  const kind = b.type === 'multiple' ? `Múltipla · ${b.legs.length}` : b.type === 'builder' ? `Criador · ${b.legs.length}` : 'Simples';
  return `<div class="ticket" data-ticket="${b.id}">
    <div class="ticket-head"><div class="grow"><b>#${b.id} · ${esc(kind)}</b><br><small>${esc(dt(b.createdAt))}${user && b.email ? ` · ${esc(b.email)}` : ''}</small></div>${pill(BET_STATUS, b.status)}</div>
    ${b.legs.map((l) => `<div class="leg"><div class="grow"><b>${esc(l.match)}</b><small>${esc(l.competition)} · ${esc(l.marketName && l.market !== '1x2' ? `${l.marketName}: ` : '')}${esc(l.label || l.code)}${l.score ? ` · ${esc(l.score)}` : ''}${l.eventStatus ? ` · ${esc(EV_STATUS[l.eventStatus] || l.eventStatus)}` : ''}</small></div>
      <span class="odd">${odds(l.odds)}</span>${open && l.status === 'open' ? `<select data-leg="${l.id}" aria-label="Resultado"><option value="">Resultado…</option><option value="won">Ganha</option><option value="lost">Perdida</option><option value="void">Anulada</option></select>` : pill(BET_STATUS, l.status)}</div>`).join('')}
    <div class="ticket-foot"><span>Aposta<b>${money(b.stake)}</b></span><span>Odd<b>${odds(b.totalOdds)}</b></span><span>${b.status === 'open' ? 'Retorno possível' : 'Pago'}<b>${money(b.status === 'open' ? b.potential : b.payout)}</b></span><span class="grow"></span>
      ${open ? `<div class="row-actions"><button class="btn sm primary" data-act="bet-settle" data-id="${b.id}">Liquidar escolhidos</button><button class="btn sm success" data-act="bet-all" data-r="won" data-id="${b.id}">Ganho</button><button class="btn sm" data-act="bet-all" data-r="lost" data-id="${b.id}">Perdido</button><button class="btn sm danger" data-act="bet-all" data-r="void" data-id="${b.id}">Anular</button></div>` : ''}
      ${settle && ['won', 'lost', 'void'].includes(b.status) ? `<button class="btn sm ghost" data-act="bet-reopen" data-id="${b.id}">Reabrir</button>` : ''}</div>
    ${b.manual ? `<div class="leg"><small>Liquidado à mão em ${esc(dt(b.manual.at))}${b.manual.note ? ` · ${esc(b.manual.note)}` : ''}</small></div>` : ''}
  </div>`;
};
VIEWS.apostas = async () => {
  const tab = curTab('bets', 'open');
  if (tab === 'cashout') return `${tabsBar('bets', [['open', 'Em aberto'], ['all', 'Todas'], ['cashout', 'Cash out']], 'open')}${cashoutView(await api(A('/cashout')))}`;
  const { bets } = await api(A(`/bets${tab === 'open' ? '?status=open' : ''}`));
  return `${tabsBar('bets', [['open', 'Em aberto'], ['all', 'Todas'], ['cashout', 'Cash out']], 'open')}
    <div class="toolbar"><div class="search">${ic('search', 16)}<input type="search" data-filter=".ticket" placeholder="Filtrar por email, nº do bilhete ou jogo"></div></div>
    ${bets.length ? bets.map((b) => ticketHtml(b, { settle: true })).join('') : `<div class="card">${empty('ticket', tab === 'open' ? 'Sem bilhetes em aberto' : 'Sem apostas')}</div>`}`;
};
/** Cash out: its rules and what has been paid. */
function cashoutView({ config: c, totals: t, recent }) {
  const num = (k, label, step = '1', placeholder = '') => `<label class="field"><span>${esc(label)}</span><input name="${k}" type="number" step="${step}" value="${esc(c[k] ?? '')}"${placeholder ? ` placeholder="${esc(placeholder)}"` : ''}></label>`;
  const sw = (k, label) => `<label class="check"><span class="switch"><input type="checkbox" name="${k}"${c[k] ? ' checked' : ''}><i></i></span> ${esc(label)}</label>`;
  return `<div class="kpis">${kpi('coins', 'Cash outs', int(t.count), `${int(t.live)} ao vivo`)}${kpi('wallet', 'Pago', money(t.paid), `apostado ${money(t.stake)}`, 'amber')}${kpi('trend', 'Margem retida', money(t.margin), 'valor justo − pago', 'green')}</div>
    <form class="card" data-form="cashout"><div class="card-head"><h3>Regras do cash out</h3></div>
      <div class="row-actions">${sw('enabled', 'Cash out ativo')}${sw('prematch', 'Antes do início')}${sw('live', 'Ao vivo')}</div>
      <div class="grid-3">${num('factor', 'Fator (0.95 = 5% de margem)', '0.01')}${num('minAgeSeconds', 'Só depois de (s) da aposta')}${num('liveDelaySeconds', 'Atraso de aceitação ao vivo (s)')}
        ${num('goalLockSeconds', 'Bloqueio após golo (s)')}${num('minValue', 'Valor mínimo (€)', '0.01')}${num('maxValue', 'Valor máximo por aposta (€)', '0.01', 'sem limite')}</div>
      <p class="small muted">Ao vivo (mais restrito):</p>
      <div class="grid-3">${num('liveFactor', 'Fator ao vivo (0.85 = 15% de margem)', '0.01')}${num('liveMinAgeSeconds', 'Ao vivo só depois de (s)')}${num('lateLockPct', 'Fecha na reta final (0.85 = 85% do tempo)', '0.01')}${num('liveMaxPct', 'Máximo do retorno potencial (0.9 = 90%)', '0.01')}</div>
      <div class="row-actions"><button class="btn primary">Guardar regras</button></div></form>
    <div class="card flush"><div class="card-head"><h3>Últimos cash outs</h3></div>${recent.length ? `<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Aposta</th><th>Jogador</th><th class="num">Apostado</th><th class="num">Pago</th><th class="num">Valor justo</th><th>Quando</th></tr></thead><tbody>
      ${recent.map((r) => `<tr><td data-l="Aposta">#${r.betId} <small class="muted">${r.live ? 'ao vivo' : 'pré-jogo'}</small></td><td data-l="Jogador">${esc(r.user)}</td><td class="num" data-l="Apostado">${money(r.stake)}</td><td class="num" data-l="Pago">${money(r.value)}</td><td class="num" data-l="Valor justo">${money(r.fair)}</td><td data-l="Quando">${esc(dt(r.createdAt))}</td></tr>`).join('')}
    </tbody></table></div>` : empty('coins', 'Ainda nenhum cash out')}</div>`;
}

async function settleTicket(id, legs, what) {
  if (!Object.keys(legs).length) return toast('Escolha um resultado', 'Defina o resultado de pelo menos uma seleção.', true);
  const v = await ask({ title: `Bilhete #${id}`, text: what, fields: [{ name: 'note', label: 'Motivo (opcional, fica registado)' }], ok: 'Liquidar' });
  if (!v) return;
  try {
    const r = await api(A(`/bets/${id}/settle`), { method: 'POST', body: { legs, note: v.note } });
    toast(`Bilhete #${id}`, r.status === 'open' ? 'Guardado; ainda há seleções em aberto.' : `${(BET_STATUS[r.status] || [r.status])[0]}${r.paid ? ` · pago ${money(r.paid)}` : ''}`);
    load();
  } catch (err) { fail(err); }
}

// ---------- Liquidação ----------
VIEWS.liquidacao = async () => {
  const { summary: s, queue, history } = await api(A('/settlement'));
  const tab = curTab('settle', 'queue');
  const SRC = { feed: 'Dados ao vivo', admin: 'Manual', engine: 'Automático' };
  const special = (e) => `<div class="card"><div class="card-head"><div class="grow"><h3>${esc(e.home)} vs ${esc(e.away)}</h3><span class="muted small">${esc(e.competition)} · ${esc(dt(e.startTime))}</span></div>${pill({ [e.status]: [EV_STATUS[e.status] || e.status, 'amber'] }, e.status)}</div>
    <p class="lead">${esc(e.reason)}. Decida cada seleção.</p>
    <div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Mercado</th><th>Seleção</th><th class="num">Apostas</th><th class="num">Apostado</th><th></th></tr></thead><tbody>
    ${e.specials.map((x) => `<tr><td data-l="Mercado">${esc(x.group)}</td><td data-l="Seleção">${esc(x.label)}</td><td class="num" data-l="Apostas">${x.bets}</td><td class="num" data-l="Apostado">${money(x.stake)}</td>
      <td><div class="row-actions">${[['won', 'Ganha', 'success'], ['lost', 'Perdida', ''], ['void', 'Anulada', 'danger']].map(([r, l, c]) => `<button class="btn sm ${c}" data-act="special" data-id="${e.id}" data-code="${esc(x.code)}" data-r="${r}" data-label="${esc(`${x.group}: ${x.label}`)}">${l}</button>`).join('')}</div></td></tr>`).join('')}
    </tbody></table></div></div>`;
  const normal = (e) => `<form class="card" data-form="settle-event" data-id="${e.id}"><div class="card-head"><div class="grow"><h3>${esc(e.home)} vs ${esc(e.away)}</h3><span class="muted small">${esc(e.competition)} · ${esc(dt(e.startTime))}</span></div>${pill({ x: [EV_STATUS[e.status] || e.status, 'amber'] }, 'x')}</div>
    <p class="lead">${esc(e.reason)} · ${e.openBets} aposta(s) · ${money(e.openStake)} apostado · até ${money(e.openPotential)} a pagar</p>
    <div class="grid-3"><label class="field"><span>${esc(e.home)}</span><input name="homeScore" type="number" min="0" value="${e.homeScore ?? ''}"></label>
      <label class="field"><span>${esc(e.away)}</span><input name="awayScore" type="number" min="0" value="${e.awayScore ?? ''}"></label>
      <label class="field"><span>Motivo, se anular</span><input name="reason" maxlength="200" placeholder="Adiado / abandonado"></label></div>
    <div class="row-actions"><button class="btn primary" data-op="result">Liquidar com este resultado</button><button class="btn danger" data-op="void">Anular apostas</button></div></form>`;
  return `<div class="kpis">
      ${kpi('ticket', 'Apostas em aberto', int(s.openBets), money(s.openStake))}
      ${kpi('alert', 'Responsabilidade máxima', money(s.maxLiability), '', 'red')}
      ${kpi('scale', 'Liquidadas hoje', int(s.settledToday), money(s.stakesSettledToday), 'violet')}
      ${kpi('trend', 'Margem hoje', money(s.marginToday), `pago ${money(s.paidToday)}`, 'green')}
    </div>
    <div class="notice blue">${ic('bolt')}<div>A liquidação é automática quando o jogo termina. Aqui ficam só os jogos sem resultado do fornecedor ou com mercados que precisam de decisão.
      ${s.lastRun ? `Última verificação: ${esc(dt(s.lastRun))}.` : ''}</div></div>
    <div class="toolbar">${tabsBar('settle', [['queue', 'Por decidir', queue.length], ['history', 'Histórico', history.length]], 'queue')}<span class="grow"></span>
      ${queue.some((e) => e.status === 'live' && !e.openBets) ? `<button class="btn" data-act="fix-stuck" title="Jogos ao vivo que já acabaram e em que ninguém apostou">${ic('check', 16)} Fechar jogos sem apostas</button>` : ''}
      <button class="btn" data-act="settle-run">${ic('refresh', 16)} Verificar agora</button></div>
    ${tab === 'queue'
      ? (queue.length ? queue.map((e) => (e.specials?.length ? special(e) : normal(e))).join('') : `<div class="card"><div class="all-clear">${ic('check')} Nada por decidir.</div></div>`)
      : `<div class="card flush">${history.length ? `<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Data</th><th>Jogo</th><th>Decisão</th><th class="num">Apostas</th><th class="num">Pago</th><th>Origem</th></tr></thead><tbody>
          ${history.map((h) => `<tr><td data-l="Data">${esc(dt(h.createdAt))}</td><td class="who" data-l="Jogo"><b>${esc(h.match)}</b><small>${esc(h.competition)}</small></td>
            <td data-l="Decisão">${h.action === 'result' ? `Resultado ${esc(h.score)}` : 'Anulado'}${h.note ? `<br><small class="muted">${esc(h.note)}</small>` : ''}</td>
            <td class="num" data-l="Apostas">${h.betsSettled}</td><td class="num" data-l="Pago">${money(h.payout)}</td><td data-l="Origem">${esc(SRC[h.source] || h.source)}${h.user ? `<br><small class="muted">${esc(h.user)}</small>` : ''}</td></tr>`).join('')}
        </tbody></table></div>` : empty('scale', 'Ainda sem liquidações')}</div>`}`;
};

// ---------- Risco ----------
VIEWS.risco = async () => {
  const r = await api(A('/risk'));
  S.risk = r;
  const tab = curTab('risk', 'alerts');
  const label = (id) => r.profiles.find((p) => p.id === id)?.label || 'Normal';
  const sx = r.sanctions;
  const who = (u) => `<td class="who" data-l="Jogador"><b>${esc(u.name)}</b><small>#${u.userId} · ${esc(u.email)}</small></td>`;
  const body = {
    alerts: () => (r.alerts.length ? `<div class="card flush"><div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Jogador</th><th>Perfil</th><th>Porquê</th><th class="num">Saldo</th><th></th></tr></thead><tbody>
      ${r.alerts.map((a) => `<tr>${who(a)}<td data-l="Perfil">${esc(label(a.profile))}</td><td data-l="Porquê">${a.reasons.map((x) => `<div class="small">• ${esc(x)}</div>`).join('')}</td><td class="num" data-l="Saldo">${money(a.balance)}</td>
        <td><div class="row-actions"><button class="btn sm" data-act="risk-profile" data-user="${a.userId}" data-profile="${esc(a.profile || 'normal')}">Perfil</button><button class="btn sm ghost" data-go="utilizadores" data-arg="${a.userId}">Ver</button></div></td></tr>`).join('')}
      </tbody></table></div></div>` : `<div class="card"><div class="all-clear">${ic('check')} Nenhum jogador a pedir atenção.</div></div>`),
    exposure: () => (r.exposure.length ? `<div class="card flush"><div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Jogo</th><th>Início</th><th class="num">Apostas</th><th class="num">Apostado</th><th class="num">A perder</th><th class="num">Do teto</th></tr></thead><tbody>
      ${r.exposure.map((e) => `<tr><td class="who" data-l="Jogo"><b>${esc(e.match)}</b><small>${esc(e.competition)}</small></td><td data-l="Início">${esc(dt(e.startTime))}</td><td class="num" data-l="Apostas">${e.bets}</td><td class="num" data-l="Apostado">${money(e.stake)}</td><td class="num" data-l="A perder">${money(e.liability)}</td>
        <td class="num" data-l="Do teto"><span class="pill ${e.pct >= 80 ? 'red' : e.pct >= 50 ? 'amber' : 'green'}">${e.pct}%</span></td></tr>`).join('')}
      </tbody></table></div></div>` : `<div class="card">${empty('ticket', 'Sem apostas em aberto')}</div>`),
    sanctions: () => (sx ? `<div class="card"><div class="card-head"><h3>Listas de sanções</h3><span class="grow"></span><button class="btn sm" data-act="sanctions-refresh">${ic('refresh', 15)} Atualizar listas</button></div>
        <p class="lead">Cada jogador é comparado com as listas oficiais. Uma correspondência bloqueia os levantamentos até decidir.</p>
        <div class="stats">${sx.sources.map((x) => `<div class="stat"><small>${esc(x.label)}</small><b>${int(x.people)}</b> <span class="small muted">${x.error ? 'erro' : x.updatedAt ? esc(dt(x.updatedAt)) : '—'}</span></div>`).join('')}</div></div>
      ${sx.hits.length ? `<div class="card flush"><div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Jogador</th><th>Na lista</th><th>Força</th><th></th></tr></thead><tbody>
        ${sx.hits.map((h) => `<tr><td class="who" data-l="Jogador"><b>${esc(h.name)}</b><small>#${h.userId} · ${esc(h.email)} · nasc. ${esc(h.birthdate || '—')}</small></td>
          <td class="who" data-l="Na lista"><b>${esc(h.listedName)}</b><small>${esc(h.source)} · nasc. ${esc(h.listedBirths || '—')}</small></td>
          <td data-l="Força"><span class="pill ${h.strength === 'strong' ? 'red' : 'amber'}">${h.strength === 'strong' ? 'Nome e nascimento' : 'Só o nome'}</span></td>
          <td><div class="row-actions"><button class="btn sm" data-act="sanction" data-id="${h.id}" data-d="cleared">Falso positivo</button><button class="btn sm danger" data-act="sanction" data-id="${h.id}" data-d="confirmed">Confirmar</button></div></td></tr>`).join('')}
      </tbody></table></div></div>` : `<div class="card"><div class="all-clear">${ic('check')} Nenhuma correspondência por decidir.</div></div>`}` : ''),
    profiles: () => `<div class="toolbar"><span class="grow"></span><button class="btn primary" data-act="risk-profile">${ic('plus', 16)} Definir perfil de um jogador</button></div>
      ${r.profiled.length ? `<div class="card flush"><div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Jogador</th><th>Perfil</th><th>Nota</th><th></th></tr></thead><tbody>
      ${r.profiled.map((u) => `<tr>${who(u)}<td data-l="Perfil">${esc(label(u.profile))}</td><td data-l="Nota">${esc(u.note || '')}</td><td><button class="btn sm" data-act="risk-profile" data-user="${u.userId}" data-profile="${esc(u.profile)}">Alterar</button></td></tr>`).join('')}
      </tbody></table></div></div>` : `<div class="card">${empty('users', 'Todos os jogadores no perfil Normal')}</div>`}`,
    limits: () => {
      const c = r.config;
      const f = (name, label, step = 1, min = 0) => `<label class="field"><span>${esc(label)}</span><input name="${name}" type="number" min="${min}" step="${step}" value="${esc(c[name])}"></label>`;
      return `<form class="card" data-form="risk-config"><div class="card-head"><h3>Limites da casa</h3><span class="grow"></span>
          <label class="check"><span class="switch"><input type="checkbox" name="enabled"${c.enabled ? ' checked' : ''}><i></i></span> Ligado</label></div>
        <p class="lead">A responsabilidade é o que as apostas em aberto custariam se ganhassem. Uma aposta que passe o teto é recusada. A aposta máxima base é ${money(r.maxStake)}.</p>
        <div class="grid-3">${f('selectionLiability', 'Máx. a perder por seleção (€)', 50, 50)}${f('eventLiability', 'Máx. a perder por jogo (€)', 50, 50)}${f('kycDeposit', 'KYC obrigatório acima de (€ depositados)', 10)}
          ${f('alertProfit', 'Alerta: lucro em 30 dias (€)', 10, 10)}${f('alertRoiPct', 'Alerta: retorno mínimo (%)', 1, 1)}${f('alertMinBets', 'Alerta: apostas mínimas', 1, 1)}
          ${f('alertTurnoverPct', 'Alerta: apostado < % dos depósitos', 1, 1)}${f('alertRefusals', 'Alerta: recusas em 7 dias', 1, 1)}${f('alertBigDeposit', 'Alerta: depósito grande (€)', 10, 10)}
          ${f('alertDeposits24h', 'Alerta: depósitos em 24 h', 1, 2)}</div>
        <div class="row-actions"><button class="btn primary">Guardar limites</button></div></form>`;
    },
    log: () => (r.events.length ? `<div class="card flush"><div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Data</th><th>Jogador</th><th>O quê</th><th>Detalhe</th></tr></thead><tbody>
      ${r.events.map((e) => `<tr><td data-l="Data">${esc(dt(e.at))}</td><td data-l="Jogador">${esc(e.name)} <small class="muted">#${e.userId}</small></td><td data-l="O quê">${esc(RISK_KIND[e.kind] || e.kind)}</td><td data-l="Detalhe">${esc(e.detail)}</td></tr>`).join('')}
      </tbody></table></div></div>` : `<div class="card">${empty('eye', 'Ainda sem registos')}</div>`),
  };
  return `${tabsBar('risk', [['alerts', 'Alertas', r.alerts.length], ['exposure', 'Exposição', r.exposure.length], ['sanctions', 'Sanções', sx?.hits?.length || 0], ['profiles', 'Perfis', r.profiled.length], ['limits', 'Limites'], ['log', 'Registo']], 'alerts')}
    ${(body[tab] || body.alerts)()}`;
};

// ---------- Utilizadores ----------
VIEWS.utilizadores = async () => {
  if (S.arg) return userView(S.arg);
  const tab = curTab('users', 'all');
  const q = S.userQ || '';
  const { users, kycPending } = await api(A(`/users${q ? `?q=${encodeURIComponent(q)}` : ''}`));
  S.badges.kyc = kycPending.length; setBadges();
  const list = tab === 'kyc' ? kycPending : users.filter((u) => u.role !== 'admin');
  return `<div class="toolbar">${tabsBar('users', [['all', q ? 'Resultados da pesquisa' : 'Jogadores recentes'], ['kyc', 'Identidade por validar', kycPending.length]], 'all')}</div>
    ${tab === 'all' ? `<form class="toolbar" data-form="user-search"><div class="search">${ic('search', 16)}<input type="search" name="q" value="${esc(q)}" placeholder="Procurar por nome, email, telemóvel ou nº de conta"></div><button class="btn">Procurar</button>${q ? '<button class="btn ghost" type="button" data-act="user-clear">Limpar</button>' : ''}</form>` : ''}
    <div class="card flush">${list.length ? `<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Jogador</th><th class="num">Saldo</th><th class="num">Free bets</th><th>Identidade</th><th class="num">Apostas</th><th>Registo</th></tr></thead><tbody>
      ${list.map((u) => `<tr class="click" data-go="utilizadores" data-arg="${u.id}"><td class="who" data-l="Jogador"><b>${esc(u.name)} ${u.banned ? '<span class="pill red plain">Banido</span>' : ''}</b><small>#${u.id} · ${esc(u.email)}</small></td>
        <td class="num" data-l="Saldo">${money(u.balance)}</td><td class="num" data-l="Free bets">${money(u.freebet)}</td><td data-l="Identidade">${pill(KYC, u.kycStatus)}</td>
        <td class="num" data-l="Apostas">${int(u.bets)}</td><td data-l="Registo">${esc(tab === 'kyc' ? `enviado ${dt(u.kycSentAt)}` : dt(u.createdAt))}</td></tr>`).join('')}
    </tbody></table></div>` : empty('users', tab === 'kyc' ? 'Nenhum documento por validar' : 'Nenhum jogador encontrado')}</div>`;
};
async function userView(id) {
  const d = await api(A(`/users/${encodeURIComponent(id)}`));
  S.userDetail = d;
  const u = d.user;
  const tab = curTab('user', 'bets');
  const deposits = d.transactions.filter((t) => t.type === 'deposit');
  const p = d.promotions;
  const fsLeft = (d.freeSpins || []).filter((s) => s.status === 'active').reduce((a, s) => a + s.spinsLeft, 0);
  const sections = {
    bets: () => (d.bets.length ? d.bets.map((b) => ticketHtml(b, { user: false })).join('') : `<div class="card">${empty('ticket', 'Sem apostas')}</div>`),
    wallet: () => `<div class="card flush">${d.transactions.length ? `<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Data</th><th>Tipo</th><th>Descrição</th><th class="num">Valor</th><th class="num">Saldo</th></tr></thead><tbody>
      ${d.transactions.map((t) => `<tr><td data-l="Data">${esc(dt(t.createdAt))}</td><td data-l="Tipo">${esc(TX[t.type] || t.type)}</td><td data-l="Descrição">${esc(t.description)}</td><td class="num" data-l="Valor">${money(t.amount)}</td><td class="num" data-l="Saldo">${money(t.balanceAfter)}</td></tr>`).join('')}
      </tbody></table></div>` : empty('wallet', 'Sem movimentos')}</div>`,
    kyc: () => `<div class="card"><div class="card-head"><h3>Identidade</h3>${pill(KYC, u.kycStatus)}<span class="grow"></span>
        ${d.documents.length ? `<div class="row-actions"><button class="btn sm success" data-act="kyc-account" data-id="${u.id}" data-s="approved">Aprovar conta</button><button class="btn sm danger" data-act="kyc-account" data-id="${u.id}" data-s="rejected">Rejeitar</button></div>` : ''}</div>
        ${d.withdraw ? `<p class="lead">Levantamentos: ${d.withdraw.eligible ? 'desbloqueados' : esc(d.withdraw.message)}</p>` : ''}
        ${d.documents.length ? `<div class="docs">${d.documents.map((x) => {
          const file = A(`/kyc/${x.id}/file`);
          return `<div class="doc">${/^image\//.test(x.mimeType || '') ? `<a href="${file}" target="_blank" rel="noopener"><img src="${file}" alt="${esc(x.kind)}" loading="lazy"></a>` : `<a class="pdf" href="${file}" target="_blank" rel="noopener">${ic('id', 28)}</a>`}
            <div class="meta"><b>${esc(x.kind)}</b><small>${esc(dt(x.createdAt))} · ${Math.round(x.size / 1024)} KB</small><br>${pill(KYC, x.status)}</div>
            <div class="row-actions"><button class="btn sm success" data-act="kyc-doc" data-doc="${x.id}" data-s="approved"${x.status === 'approved' ? ' disabled' : ''}>Validar</button><button class="btn sm danger" data-act="kyc-doc" data-doc="${x.id}" data-s="rejected"${x.status === 'rejected' ? ' disabled' : ''}>Rejeitar</button></div></div>`;
        }).join('')}</div>` : empty('id', 'Ainda não enviou documentos')}</div>`,
    promos: () => `<div class="card"><div class="card-head"><h3>Promoções</h3>${u.promoBlocked ? '<span class="pill red">Bloqueadas</span>' : ''}<span class="grow"></span>
        <button class="btn sm ${u.promoBlocked ? '' : 'danger'}" data-act="promo-block" data-id="${u.id}" data-b="${u.promoBlocked ? 0 : 1}">${u.promoBlocked ? 'Desbloquear promoções' : 'Bloquear promoções'}</button></div>
        <div class="stats"><div class="stat"><small>Saldo de bónus</small><b>${money(p.bonusBalance)}</b></div><div class="stat"><small>Free bets</small><b>${money(p.freebetBalance)}</b></div>
          <div class="stat"><small>Free spins por jogar</small><b>${int(fsLeft)}</b></div><div class="stat"><small>1.ª aposta protegida</small><b>${p.firstBetUsed ? 'Usada' : 'Disponível'}</b></div></div></div>
      ${p.bonuses.length ? `<div class="card flush"><div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Bónus</th><th class="num">Valor</th><th>Rollover</th><th>Estado</th><th></th></tr></thead><tbody>
        ${p.bonuses.map((b) => `<tr><td data-l="Bónus">${esc(b.name)}</td><td class="num" data-l="Valor">${money(b.amount)}</td><td data-l="Rollover">${money(b.rolloverProgress)} / ${money(b.rolloverTarget)}</td><td data-l="Estado">${pill(PROMO_STATUS, b.status)}</td>
          <td>${b.status === 'active' ? `<button class="btn sm danger" data-act="bonus-cancel" data-id="${b.id}">Cancelar</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div></div>` : ''}
      ${(d.freeSpins || []).length ? `<div class="card flush"><div class="card-head"><h3>Free spins</h3></div><div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Estado</th><th class="num">Rodadas</th><th class="num">Por jogar</th><th class="num">Ganho</th><th>Expira</th><th></th></tr></thead><tbody>
        ${d.freeSpins.map((s) => `<tr><td data-l="Estado">${pill({ active: ['Ativa', 'green'], closed: ['Terminada', ''], expired: ['Expirada', ''], cancelled: ['Cancelada', 'red'] }, s.status)}</td><td class="num" data-l="Rodadas">${s.spins}</td><td class="num" data-l="Por jogar">${s.status === 'active' ? s.spinsLeft : 0}</td><td class="num" data-l="Ganho">${money(s.won)}</td><td data-l="Expira">${esc(dt(s.expiresAt))}</td>
          <td>${s.status === 'active' ? `<button class="btn sm danger" data-act="fs-cancel" data-id="${s.id}">Remover</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div></div>` : ''}`,
    money: () => `<div class="card flush"><div class="card-head"><h3>Depósitos</h3></div>${deposits.length ? `<div class="tbl-wrap"><table class="tbl cards"><tbody>${deposits.map((t) => `<tr><td data-l="Data">${esc(dt(t.createdAt))}</td><td data-l="Método">${esc(t.description)}</td><td class="num" data-l="Valor">${money(t.amount)}</td></tr>`).join('')}</tbody></table></div>` : empty('coins', 'Sem depósitos')}</div>
      <div class="card flush"><div class="card-head"><h3>Levantamentos</h3></div>${d.withdrawals.length ? `<div class="tbl-wrap"><table class="tbl cards"><tbody>${d.withdrawals.map((w) => `<tr><td data-l="Data">${esc(dt(w.createdAt))}</td><td data-l="IBAN" class="mono">${esc(w.iban)}</td><td data-l="Estado">${pill(WD_STATUS, w.status)}</td><td class="num" data-l="Valor">${money(w.amount)}</td></tr>`).join('')}</tbody></table></div>` : empty('wallet', 'Sem levantamentos')}</div>`,
  };
  return `<button class="btn ghost sm back" data-go="utilizadores">${ic('back', 16)} Utilizadores</button>
    <div class="card"><div class="profile"><span class="avatar">${esc(initials(u.name))}</span>
      <div class="grow"><h2>${esc(u.name)} ${u.banned ? '<span class="pill red">Banido</span>' : ''} ${pill(KYC, u.kycStatus)}</h2>
        <p>#${u.id} · ${esc(u.email)}${u.phone ? ` · ${esc(u.phone)}` : ''} · registo ${esc(dt(u.createdAt))}</p></div>
      <div class="row-actions"><button class="btn" data-act="user-balance">${ic('wallet', 16)} Saldo</button><button class="btn" data-act="user-freebet">${ic('gift', 16)} Free bet</button><button class="btn" data-act="user-spins">${ic('gift', 16)} Free spins</button>
        ${u.role === 'admin' ? '' : `<button class="btn ${u.banned ? '' : 'danger'}" data-act="user-ban" data-b="${u.banned ? 0 : 1}">${ic('ban', 16)} ${u.banned ? 'Desbanir' : 'Banir'}</button>`}</div></div>
      <div class="stats">
        <div class="stat"><small>Saldo</small><b>${money(u.balance)}</b></div>
        <div class="stat"><small>Free bets</small><b>${money(u.freebet)}</b></div>
        <div class="stat"><small>Depositado</small><b>${money(d.totals.deposits)}</b></div>
        <div class="stat"><small>Levantado</small><b>${money(d.totals.withdrawals)}</b></div>
        <div class="stat"><small>Apostado</small><b>${money(d.totals.staked)}</b></div>
        <div class="stat"><small>Prémios</small><b>${money(d.totals.payouts)}</b></div>
        <div class="stat"><small>Casino: enviado / voltou</small><b>${money(d.totals.casinoOut)} / ${money(d.totals.casinoIn)}</b></div>
      </div></div>
    ${tabsBar('user', [['bets', 'Apostas', d.bets.length], ['wallet', 'Carteira', d.transactions.length], ['money', 'Depósitos e levantamentos'], ['kyc', 'Identidade', d.documents.length], ['promos', 'Promoções']], 'bets')}
    ${(sections[tab] || sections.bets)()}`;
}

// ---------- Levantamentos ----------
VIEWS.levantamentos = async () => {
  const { withdrawals, revolut } = await api(A('/withdrawals'));
  S.revolutOn = !!revolut?.configured;
  const pending = withdrawals.filter((w) => w.status === 'pending');
  S.badges.wd = pending.length; setBadges();
  const tab = curTab('wd', 'pending');
  const list = tab === 'pending' ? pending : withdrawals;
  const payout = (w) => (w.payout === 'paid' ? '<span class="pill green">Pago pela Revolut</span>' : w.payout === 'processing' ? '<span class="pill blue">A pagar</span>' : w.payout === 'failed' ? `<span class="pill red">Revolut falhou</span><br><small class="muted">${esc(w.payoutError || '')}</small>` : '');
  const acts = (w) => (w.status === 'pending' ? `<div class="row-actions">${S.revolutOn ? `<button class="btn sm primary" data-act="wd" data-v="approve" data-id="${w.id}">Aprovar e pagar</button><button class="btn sm" data-act="wd" data-v="manual" data-id="${w.id}">Pago à mão</button>` : `<button class="btn sm primary" data-act="wd" data-v="approve" data-id="${w.id}">Aprovar</button>`}<button class="btn sm danger" data-act="wd" data-v="reject" data-id="${w.id}">Rejeitar</button></div>`
    : w.status === 'approved' && S.revolutOn && !w.payout ? `<button class="btn sm" data-act="wd" data-v="pay" data-id="${w.id}">Pagar pela Revolut</button>` : `<small class="muted">${esc(dt(w.decidedAt))}</small>`);
  const sum = pending.reduce((a, w) => a + Number(w.amount || 0), 0);
  return `<div class="kpis">${kpi('wallet', 'Pendentes', int(pending.length), money(sum), pending.length ? 'red' : 'green')}${kpi('coins', 'Pagamento', S.revolutOn ? 'Revolut' : 'Manual', S.revolutOn ? `automático de ${money(revolut.autoMin)} a ${money(revolut.autoMax)}` : 'transferência feita à mão', 'violet')}</div>
    ${S.revolutOn ? '' : `<div class="notice">${ic('alert')}<div>A Revolut não está ligada: aprove só depois de fazer a transferência.</div></div>`}
    ${tabsBar('wd', [['pending', 'Pendentes', pending.length], ['all', 'Todos', withdrawals.length]], 'pending')}
    <div class="card flush">${list.length ? `<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Pedido</th><th>Jogador</th><th>IBAN</th><th class="num">Valor</th><th>Estado</th><th></th></tr></thead><tbody>
      ${list.map((w) => `<tr><td data-l="Pedido">${esc(dt(w.createdAt))}<br><small class="muted">${esc(ago(w.createdAt))}</small></td><td class="who" data-l="Jogador"><b>${esc(w.user)}</b><small>${esc(w.email)}</small></td>
        <td class="mono" data-l="IBAN">${esc(w.iban)}</td><td class="num" data-l="Valor"><b>${money(w.amount)}</b></td><td data-l="Estado">${pill(WD_STATUS, w.status)} ${payout(w)}</td><td>${acts(w)}</td></tr>`).join('')}
    </tbody></table></div>` : `<div class="all-clear">${ic('check')} ${tab === 'pending' ? 'Nenhum levantamento à espera.' : 'Sem pedidos.'}</div>`}</div>`;
};

// ---------- Auditoria ----------
const AUDIT_WHAT = [
  [/^\/users\/\d+\/balance/, 'Saldo ajustado'], [/^\/users\/\d+\/freebet/, 'Free bet atribuída'], [/^\/users\/\d+\/free-spins/, 'Free spins atribuídas'], [/^\/users\/\d+\/ban/, 'Conta banida / desbanida'],
  [/^\/users\/\d+\/kyc/, 'Identidade da conta'], [/^\/kyc\//, 'Documento de identidade'], [/^\/users\/\d+\/promo-block/, 'Promoções do jogador'], [/^\/bets\/\d+\/settle/, 'Bilhete liquidado à mão'],
  [/^\/bets\/\d+\/reopen/, 'Bilhete reaberto'], [/^\/withdrawals\//, 'Levantamento'], [/^\/events\/\d+\/(result|cancel|special)/, 'Jogo liquidado à mão'], [/^\/settlement/, 'Liquidação executada'],
  [/^\/promotions/, 'Promoções alteradas'], [/^\/campaigns/, 'Campanha'], [/^\/affiliates/, 'Afiliados'], [/^\/telegram/, 'Telegram'], [/^\/ig-content/, 'Instagram'], [/^\/risk/, 'Risco'], [/^\/staff/, 'Equipa'], [/^\/bonuses|^\/freebets|^\/free-spins/, 'Bónus cancelado'],
];
VIEWS.auditoria = async () => {
  const { entries } = await api(A('/audit'));
  const what = (p) => (AUDIT_WHAT.find(([re]) => re.test(p)) || [0, 'Configuração'])[1];
  return `<div class="toolbar"><div class="search">${ic('search', 16)}<input type="search" data-filter="tbody tr" placeholder="Filtrar por pessoa, ação ou detalhe"></div></div>
    <div class="card flush">${entries.length ? `<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Quando</th><th>Quem</th><th>O quê</th><th>Detalhe</th></tr></thead><tbody>
      ${entries.map((e) => `<tr><td data-l="Quando">${esc(dt(e.at))}</td><td data-l="Quem">${esc(e.admin || '—')}</td><td class="who" data-l="O quê"><b>${esc(what(e.path))}</b><small class="mono">${esc(e.method)} ${esc(e.path)}</small></td><td data-l="Detalhe"><small class="muted mono">${esc(e.detail || '')}</small></td></tr>`).join('')}
    </tbody></table></div>` : empty('eye', 'Sem registos ainda')}</div>`;
};

// ---------- Promoções ----------
const fieldValue = (camp, c, [k, , type]) => {
  const v = c[k];
  if (type === 'tiers') return (v || []).map(([a, b]) => `${a}:${b}`).join(', ');
  if (type === 'games') return (v || []).map((id) => (c.gameBets?.[id] ? `${id}:${c.gameBets[id]}` : String(id))).join(', ');
  return v ?? '';
};
const campFacts = (camp, c) => {
  const f = [];
  if (c.percent != null) f.push(`${c.percent}%`);
  if (c.maxBonus != null) f.push(`até ${money(c.maxBonus)}`);
  if (c.minDeposit != null) f.push(`depósito mín. ${money(c.minDeposit)}`);
  if (c.rolloverMult != null) f.push(`rollover ${c.rolloverMult}×`);
  if (camp === 'accaBoost' && c.tiers) f.push(c.tiers.map(([n, p]) => `${n}+: ${p}%`).join(' · '));
  if (camp === 'earlyPayout') f.push(`${c.goals} golos de vantagem`);
  if (camp === 'depositFb' && c.tiers) f.push(c.tiers.map(([d, b]) => `${money(d)}→${money(b)}`).join(' · '));
  if (camp === 'casinoFs' && c.tiers) f.push(c.tiers.map(([d, n]) => `${money(d)}→${n} rodadas`).join(' · '));
  if (camp === 'firstBet' && c.maxRefund != null) f.push(`reembolso até ${money(c.maxRefund)}`);
  if (camp === 'cashback' && c.max != null) f.push(`até ${money(c.max)}/semana`);
  if (c.startAt || c.endAt) f.push(`${c.startAt ? dt(c.startAt) : '…'} → ${c.endAt ? dt(c.endAt) : '…'}`);
  return f.slice(0, 5).map((x) => `<span>${esc(x)}</span>`).join('');
};
const FSP = { draft: ['Rascunho', ''], available: ['Disponível', 'green'], suspended: ['Suspensa', 'amber'], cancelled: ['Cancelada', 'red'], ended: ['Terminada', ''] };
VIEWS.promocoes = async () => {
  const tab = curTab('promo', 'camps');
  const [d, fsp, rc] = await Promise.all([api(A('/promotions')), tab === 'catalog' ? api(A('/fs-promotions')) : null, tab === 'races' ? api(A('/races')) : null]);
  S.promos = d;
  if (fsp) S.fsp = fsp.promotions;
  const c = d.config;
  const activeBonuses = d.bonuses.filter((b) => b.status === 'active').length;
  const activeFb = d.freebets.filter((f) => f.status === 'active').length;
  const body = {
    camps: () => `<div class="camps">${Object.keys(CAMPAIGNS).filter((k) => c[k]).map((k) => `<div class="camp">
        <div class="camp-top"><span class="ico">${ic(CAMPAIGNS[k].icon)}</span><div class="grow"><b>${esc(CAMPAIGNS[k].name)}</b><small>${esc(CAMPAIGNS[k].hint)}</small></div>
          <label class="switch" title="${c[k].active ? 'Ligada' : 'Desligada'}"><input type="checkbox" data-camp-toggle="${k}"${c[k].active ? ' checked' : ''}><i></i></label></div>
        <div class="facts">${campFacts(k, c[k])}</div>
        <div class="row-actions"><button class="btn sm" data-act="camp-edit" data-camp="${k}">Editar regras</button></div></div>`).join('')}</div>
      <form class="card" data-form="promo-general"><div class="card-head"><h3>Regras gerais</h3></div>
        <label class="check"><input type="checkbox" name="requireKyc"${c.general.requireKyc ? ' checked' : ''}> Exigir identidade validada para receber promoções</label>
        <p class="small muted">Métodos de pagamento que dão direito a promoções de depósito:</p>
        <div class="row-actions">${[['mbway', 'MB WAY'], ['multibanco', 'Multibanco'], ['cartao', 'Cartão'], ['demo', 'Demonstração']].map(([k, l]) => `<label class="check"><input type="checkbox" name="methods" value="${k}"${c.general.methods.includes(k) ? ' checked' : ''}> ${l}</label>`).join('')}</div>
        <div class="row-actions"><button class="btn primary">Guardar</button></div></form>`,
    bonuses: () => `<div class="card flush">${d.bonuses.length ? `<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Jogador</th><th>Campanha</th><th class="num">Bónus</th><th>Rollover</th><th>Expira</th><th>Estado</th><th></th></tr></thead><tbody>
      ${d.bonuses.map((b) => `<tr><td class="who" data-l="Jogador"><b>${esc(b.user)}</b><small>${esc(b.email)}</small></td><td data-l="Campanha">${esc(b.name)}</td><td class="num" data-l="Bónus">${money(b.amount)}<br><small class="muted">saldo ${money(b.balance)}</small></td>
        <td data-l="Rollover">${money(b.rolloverProgress)} / ${money(b.rolloverTarget)}</td><td data-l="Expira">${esc(dt(b.expiresAt))}</td><td data-l="Estado">${pill(PROMO_STATUS, b.status)}</td>
        <td>${b.status === 'active' ? `<button class="btn sm danger" data-act="bonus-cancel" data-id="${b.id}">Cancelar</button>` : ''}</td></tr>`).join('')}
    </tbody></table></div>` : empty('gift', 'Ainda sem bónus atribuídos')}</div>`,
    freebets: () => `<div class="card flush">${d.freebets.length ? `<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Jogador</th><th>Origem</th><th class="num">Valor</th><th>Expira</th><th>Estado</th><th></th></tr></thead><tbody>
      ${d.freebets.map((f) => `<tr><td data-l="Jogador">${esc(f.user)}</td><td data-l="Origem">${f.source === 'first_bet' ? 'Primeira aposta' : f.source === 'admin' ? 'Atribuída à mão' : esc(f.source || '—')}</td><td class="num" data-l="Valor">${money(f.amount)}</td><td data-l="Expira">${esc(dt(f.expiresAt))}</td>
        <td data-l="Estado">${pill(PROMO_STATUS, f.status)}${f.betId ? ` <small class="muted">aposta #${f.betId}</small>` : ''}</td><td>${f.status === 'active' ? `<button class="btn sm danger" data-act="freebet-cancel" data-id="${f.id}">Cancelar</button>` : ''}</td></tr>`).join('')}
    </tbody></table></div>` : empty('ticket', 'Sem free bets')}</div>`,
    spins: () => `<div class="card flush">${d.spins?.length ? `<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Jogador</th><th>Rodadas</th><th class="num">Valor</th><th class="num">Ganhos</th><th>Expira</th><th>Estado</th></tr></thead><tbody>
      ${d.spins.map((x) => `<tr><td data-l="Jogador">${esc(x.user)}</td><td data-l="Rodadas">${x.spinsLeft} de ${x.spins}</td><td class="num" data-l="Valor">${money(x.value)}</td><td class="num" data-l="Ganhos">${money(x.winnings)}</td><td data-l="Expira">${esc(dt(x.expiresAt))}</td>
        <td data-l="Estado">${pill({ ACTIVE: ['Ativa', 'green'], SUSPENDED: ['Suspensa', 'amber'], COMPLETED: ['Concluída', ''], EXPIRED: ['Expirada', ''], CANCELLED: ['Cancelada', 'red'] }, x.state)}</td></tr>`).join('')}
    </tbody></table></div>` : empty('gift', 'Sem free spins atribuídas')}</div>`,
    catalog: () => `<div class="notice blue">${ic('gift')}<div>Promoções de Free Spins: 1 rodada = 1 aposta ao valor fixo. Cada atribuição guarda as condições com que foi dada; alterar a promoção só vale para novas atribuições.</div></div>
      <div class="toolbar"><span class="grow"></span><button class="btn primary" data-act="fsp-edit">${ic('plus', 16)} Nova promoção</button></div>
      <div class="card flush">${S.fsp.length ? `<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Promoção</th><th>Rodadas</th><th class="num">Orçamento</th><th>Uso</th><th>Estado</th><th></th></tr></thead><tbody>
        ${S.fsp.map((x) => `<tr><td class="who" data-l="Promoção"><b>${esc(x.name)}</b><small>${x.gameList.map((g) => `${esc(g.name)}${g.compatible ? '' : ' ⚠'}`).join(', ') || 'sem jogos'}</small></td>
          <td data-l="Rodadas">${x.spins} × ${money(x.spinValue)}<br><small class="muted">${x.validityDays} dias · ${x.conversion.type === 'wagering' ? `requisito ${x.conversion.multiplier}×` : 'ganhos em saldo real'}</small></td>
          <td class="num" data-l="Orçamento">${money(x.budget)}</td>
          <td data-l="Uso">${x.use.grants} atribuídas${x.maxUses ? ` de ${x.maxUses}` : ''} · ${x.use.active} ativas<br><small class="muted">pago ${money(x.use.paid)} · pendente ${money(x.use.pending)}</small></td>
          <td data-l="Estado">${pill(FSP, x.status)}</td>
          <td><div class="row-actions">
            ${x.status === 'available' ? `<button class="btn sm primary" data-act="fsp-grant" data-id="${x.id}">Atribuir</button>` : ''}
            ${x.status === 'draft' || x.status === 'suspended' ? `<button class="btn sm success" data-act="fsp-status" data-s="available" data-id="${x.id}">${x.status === 'draft' ? 'Disponibilizar' : 'Retomar'}</button>` : ''}
            ${['cancelled', 'ended'].includes(x.status) ? '' : `<button class="btn sm" data-act="fsp-edit" data-id="${x.id}">Editar</button>`}
            ${x.status === 'available' ? `<button class="btn sm" data-act="fsp-status" data-s="suspended" data-id="${x.id}">Suspender</button>` : ''}
            ${['available', 'suspended'].includes(x.status) ? `<button class="btn sm" data-act="fsp-status" data-s="ended" data-id="${x.id}">Terminar</button>` : ''}
            ${['cancelled', 'ended'].includes(x.status) ? '' : `<button class="btn sm danger" data-act="fsp-status" data-s="cancelled" data-id="${x.id}">Cancelar</button>`}
            <button class="btn sm ghost" data-act="fsp-history" data-id="${x.id}">Histórico</button></div></td></tr>`).join('')}
      </tbody></table></div>` : empty('gift', 'Ainda não há promoções de Free Spins', 'Crie uma em "Nova promoção".')}</div>`,
    races: () => {
      const list = (v) => (v || []).join(', ');
      const v = rc.vip || {};
      return `<form class="card" data-form="races"><div class="card-head"><h3>Corridas de apostas</h3></div>
        <p class="lead">Prémios por lugar, em euros, separados por vírgulas (100, 50, 25 = 1.º €100, 2.º €50, 3.º €25). Vazio = corrida desligada. €1 apostado com dinheiro real = 1 ponto; os prémios são pagos sozinhos no fim de cada período.</p>
        <div class="grid-3"><label class="field"><span>Diária</span><input name="daily" value="${esc(list(rc.races.daily))}" placeholder="desligada"></label>
          <label class="field"><span>Semanal</span><input name="weekly" value="${esc(list(rc.races.weekly))}" placeholder="desligada"></label>
          <label class="field"><span>Mensal</span><input name="monthly" value="${esc(list(rc.races.monthly))}" placeholder="desligada"></label></div>
        <div class="card-head"><h3>Programa VIP</h3></div>
        <p class="lead">Margem da casa usada no bónus de subida de escalão e no reembolso, em % do valor apostado.</p>
        <div class="grid-3"><label class="field"><span>Casino (%)</span><input name="casinoEdge" inputmode="decimal" value="${esc(v.casinoEdge ?? 3)}"></label>
          <label class="field"><span>Desporto (%)</span><input name="sportsEdge" inputmode="decimal" value="${esc(v.sportsEdge ?? 5)}"></label></div>
        <div class="row-actions"><button class="btn primary">Guardar</button></div></form>`;
    },
    wheel: () => {
      const w = d.casinoRewards?.wheel || { active: false, prizes: [] };
      const sw = (name, on, label) => `<label class="check"><span class="switch"><input type="checkbox" name="${name}"${on ? ' checked' : ''}><i></i></span> ${esc(label)}</label>`;
      return `<form class="card" data-form="wheel"><div class="card-head"><h3>Giro da sorte e raspadinha semanal</h3></div>
          <p class="lead">Para quem depositou €15 na semana. Os pesos dos prémios ativos têm de somar 100%. Tipos: free_spins, freebet, scratch e none (sem prémio). Valores em cêntimos.</p>
          ${sw('active', w.active, 'Roleta ligada')}${sw('testOnly', d.casinoRewards?.testOnly === true, 'Pré-lançamento: só a equipa vê (para testar)')}${sw('weekdaysOnly', d.casinoRewards?.weekdaysOnly === true, 'Só de segunda a sexta')}
          <label class="field"><span>Prémios (JSON)</span><textarea name="prizes" rows="9" spellcheck="false" class="mono">${esc(JSON.stringify(w.prizes || [], null, 2))}</textarea>
            <small>Exemplo: [{"type":"free_spins","name":"50 Free Spins","amountCents":500,"weight":50},{"type":"freebet","name":"Free Bet de €5","amountCents":500,"weight":30},{"type":"scratch","name":"Raspadinha","weight":20}]</small></label>
          <div class="row-actions"><button class="btn primary">Guardar</button>${d.casinoRewards?.testOnly ? '<button class="btn" type="button" data-act="wheel-reset">Repor o meu teste</button>' : ''}</div></form>
        <div class="card flush"><div class="card-head"><h3>Prémios sorteados</h3></div>${d.casinoRewardAudit?.length ? `<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Data</th><th>Jogador</th><th>Prémio</th><th>Semana</th><th>Estado</th></tr></thead><tbody>
          ${d.casinoRewardAudit.map((r) => `<tr><td data-l="Data">${esc(dt(r.created_at))}</td><td class="who" data-l="Jogador"><b>${esc(r.name)}</b><small>${esc(r.email)}</small></td><td data-l="Prémio">${esc(r.reward_type)}${r.reward_cents ? ` · ${money(r.reward_cents / 100)}` : ''}</td><td data-l="Semana">${esc(r.period)}</td><td data-l="Estado">${esc(r.status)}</td></tr>`).join('')}
        </tbody></table></div>` : empty('gift', 'Ainda sem sorteios')}</div>`;
    },
    log: () => `<div class="card flush">${d.log.length ? `<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Data</th><th>Jogador</th><th>Campanha</th><th>Decisão</th><th>Motivo</th></tr></thead><tbody>
      ${d.log.map((l) => `<tr><td data-l="Data">${esc(dt(l.createdAt))}</td><td data-l="Jogador">${esc(l.user)}</td><td data-l="Campanha">${esc(CAMPAIGNS[l.campaign]?.name || l.campaign)}</td><td data-l="Decisão">${pill(PROMO_STATUS, l.outcome)}</td><td data-l="Motivo">${esc(l.reason || '')}</td></tr>`).join('')}
    </tbody></table></div>` : empty('eye', 'Sem decisões registadas')}</div>`,
  };
  const totals = d.totals.length ? `<div class="kpis">${d.totals.slice(0, 4).map((t) => kpi('gift', CAMPAIGNS[t.kind]?.name || t.kind, money(t.granted), `${t.count} atribuídos · ${t.completed} cumpridos`, 'violet')).join('')}</div>` : '';
  return `${tab === 'camps' ? totals : ''}${tabsBar('promo', [['camps', 'Campanhas'], ['catalog', 'Free Spins'], ['races', 'Corridas e VIP'], ['wheel', 'Giro da sorte'], ['bonuses', 'Bónus', activeBonuses], ['freebets', 'Free bets', activeFb], ['spins', 'Free spins dadas'], ['log', 'Decisões']], 'camps')}${(body[tab] || body.camps)()}`;
};
function campEditor(camp) {
  const c = S.promos.config[camp];
  const fields = PROMO_FIELDS[camp] || [];
  const input = (f) => {
    const [k, label, type] = f;
    const v = fieldValue(camp, c, f);
    if (type === 'bool') return `<label class="check span-all"><input type="checkbox" name="${k}"${c[k] ? ' checked' : ''}> ${esc(label)}</label>`;
    if (type === 'spin') return `<label class="field"><span>${esc(label)}</span><select name="${k}">${[0.1, 0.2].map((x) => `<option value="${x}"${Math.round(Number(v) * 100) === x * 100 ? ' selected' : ''}>${money(x)}</option>`).join('')}</select></label>`;
    if (type === 'base') return `<label class="field"><span>${esc(label)}</span><select name="${k}"><option value="deposit_bonus"${v !== 'bonus' ? ' selected' : ''}>Depósito + bónus</option><option value="bonus"${v === 'bonus' ? ' selected' : ''}>Só o bónus</option></select></label>`;
    if (type === 'tiers' || type === 'games') return `<label class="field span-all"><span>${esc(label)}</span><input name="${k}" value="${esc(v)}"></label>`;
    return `<label class="field"><span>${esc(label)}</span><input name="${k}" type="number" step="0.01" value="${esc(v)}"${type === 'opt' ? ' placeholder="sem limite"' : ' required'}></label>`;
  };
  const box = openModal(`${modalHead(CAMPAIGNS[camp].name, CAMPAIGNS[camp].hint)}
    <form data-form="camp-save" data-camp="${camp}"><div class="grid-2">${fields.map(input).join('')}
      <label class="field"><span>Começa (opcional)</span><input name="startAt" type="datetime-local" value="${esc(localInput(c.startAt))}"></label>
      <label class="field"><span>Acaba (opcional)</span><input name="endAt" type="datetime-local" value="${esc(localInput(c.endAt))}"></label></div>
      <div class="modal-foot"><button class="btn ghost" type="button" data-close>Cancelar</button><button class="btn primary">Guardar regras</button></div></form>`, { wide: true });
  box.querySelector('[data-close]').addEventListener('click', closeModal);
}

/** Free spins for one player: rounds, value, days and the games (the player picks one of them). */
async function spinsModal(u) {
  S.spinGames = [];
  const box = openModal(`${modalHead('Atribuir free spins', u.name)}<form data-form="spins" data-id="${u.id}">
      <div class="grid-3"><label class="field"><span>Rodadas</span><input name="spins" type="number" min="1" max="500" value="5" required></label>
        <label class="field"><span>Valor por rodada</span><select name="spinValue"><option value="0.1">${money(0.1)}</option><option value="0.2" selected>${money(0.2)}</option></select></label>
        <label class="field"><span>Válidas (dias)</span><input name="days" type="number" min="1" max="365" value="7"></label></div>
      <div class="field"><span>Jogos (o jogador escolhe 1) — só jogos que aceitam €0,10 / €0,20 por rodada</span><div class="facts" id="spinChips"></div>
        <input type="search" id="spinSearch" placeholder="Procurar jogo para juntar (ex.: Big Bass)…" autocomplete="off"><div id="spinResults"></div></div>
      <label class="field"><span>Nota (opcional)</span><input name="note" maxlength="120"></label>
      <div class="modal-foot"><button class="btn ghost" type="button" data-close>Cancelar</button><button class="btn primary">Atribuir</button></div></form>`, { wide: true });
  box.querySelector('[data-close]').addEventListener('click', closeModal);
  const chips = () => { const el = $('#spinChips'); if (el) el.innerHTML = S.spinGames.length ? S.spinGames.map((g) => `<span>${esc(g.name)} <button class="btn sm ghost icon" type="button" data-spin-drop="${g.id}" aria-label="Retirar">${ic('x', 12)}</button></span>`).join('') : '<small class="muted">Sem jogos: procure e junte pelo menos um.</small>'; };
  try { S.spinGames = ((S.promos || await api(A('/promotions'))).fsGames || []).filter((g) => g.found !== false).map((g) => ({ id: g.id, name: g.name })); } catch { /* none */ }
  chips();
  let timer = null;
  box.addEventListener('input', (e) => {
    if (e.target.id !== 'spinSearch') return;
    clearTimeout(timer);
    const q = e.target.value.trim();
    timer = setTimeout(async () => {
      const out = $('#spinResults');
      if (q.length < 2) { out.innerHTML = ''; return; }
      try {
        const r = await api(`/api/casino/games?limit=8&q=${encodeURIComponent(q)}`);
        out.innerHTML = r.games.length ? `<div class="facts">${r.games.map((g) => `<button class="btn sm" type="button" data-spin-add="${g.id}" data-name="${esc(g.name)}">${ic('plus', 12)} ${esc(g.name)} <small class="muted">${esc(g.provider)}</small></button>`).join('')}</div>` : '<small class="muted">Nenhum jogo encontrado.</small>';
      } catch (err) { out.innerHTML = `<small class="muted">${esc(err.message)}</small>`; }
    }, 250);
  });
  box.addEventListener('click', (e) => {
    const add = e.target.closest('[data-spin-add]');
    if (add) { const id = Number(add.dataset.spinAdd); if (!S.spinGames.some((g) => g.id === id)) S.spinGames.push({ id, name: add.dataset.name }); chips(); $('#spinResults').innerHTML = ''; $('#spinSearch').value = ''; return; }
    const drop = e.target.closest('[data-spin-drop]');
    if (drop) { S.spinGames = S.spinGames.filter((g) => g.id !== Number(drop.dataset.spinDrop)); chips(); }
  });
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'spinSearch') e.preventDefault(); });
}

/** A free spins promotion: new (a draft) or one being edited. */
function fspEditor(p) {
  const x = p || { name: '', description: '', terms: '', spins: 50, spinValue: 0.2, games: [], validityDays: 7, maxUses: null, maxPerUser: 1, eligibility: {}, conversion: { type: 'none' } };
  const conv = x.conversion || { type: 'none' };
  const e = x.eligibility || {};
  const v = (k) => esc(x[k] ?? '');
  const chk = (name, on, label) => `<label class="check"><input type="checkbox" name="${name}"${on ? ' checked' : ''}> ${esc(label)}</label>`;
  const box = openModal(`${modalHead(p ? `Editar: ${x.name}` : 'Nova promoção de Free Spins', p ? 'As alterações valem só para novas atribuições.' : 'Fica em rascunho até a disponibilizar.')}
    <form data-form="fsp-save"${p ? ` data-id="${p.id}"` : ''}>
      <div class="grid-2"><label class="field span-all"><span>Nome</span><input name="name" value="${v('name')}" required maxlength="80" placeholder="BET62 Free Spins 50"></label>
        <label class="field"><span>Número de rodadas</span><input name="spins" type="number" min="1" max="500" value="${v('spins')}" required></label>
        <label class="field"><span>Valor por rodada</span><select name="spinValue">${[0.1, 0.2].map((n) => `<option value="${n}"${Math.round(Number(x.spinValue) * 100) === n * 100 ? ' selected' : ''}>${money(n)}</option>`).join('')}</select></label>
        <label class="field"><span>Validade após atribuição (dias)</span><input name="validityDays" type="number" min="1" max="365" value="${v('validityDays')}" required></label>
        <label class="field"><span>Utilizações por jogador</span><input name="maxPerUser" type="number" min="1" max="100" value="${v('maxPerUser')}"></label>
        <label class="field"><span>Utilizações no total</span><input name="maxUses" type="number" min="1" value="${v('maxUses')}" placeholder="sem limite"></label>
        <label class="field"><span>Jogos (IDs separados por vírgula)</span><input name="games" value="${esc((x.games || []).join(', '))}" placeholder="4821, 4822"></label>
        <label class="field"><span>Começa (opcional)</span><input name="startsAt" type="datetime-local" value="${esc(localInput(x.startsAt))}"></label>
        <label class="field"><span>Acaba (opcional)</span><input name="endsAt" type="datetime-local" value="${esc(localInput(x.endsAt))}"></label>
        <label class="field span-all"><span>Descrição</span><input name="description" value="${v('description')}" maxlength="500"></label>
        <label class="field span-all"><span>Termos</span><textarea name="terms" rows="3" maxlength="4000">${v('terms')}</textarea></label></div>
      <p class="small muted">Quem pode receber</p>
      ${chk('elig.kyc', e.kyc, 'Identidade verificada')}${chk('elig.newOnly', e.newOnly, 'Só quem nunca recebeu free spins')}
      <div class="grid-2"><label class="field"><span>Depósitos mínimos já feitos</span><input name="elig.minDeposits" type="number" min="0" value="${esc(e.minDeposits ?? 0)}"></label>
        <label class="field"><span>Depósito mínimo para dar sozinha (€)</span><input name="elig.autoDepositMin" type="number" min="0" step="0.01" value="${esc(e.autoDepositMinCents != null ? e.autoDepositMinCents / 100 : 20)}"></label></div>
      ${chk('elig.autoDeposit', e.autoDeposit, 'Dar automaticamente quando entra um depósito (com a promoção Disponível)')}
      <p class="small muted">Ganhos</p>
      <label class="check"><input type="radio" name="conv.type" value="none"${conv.type !== 'wagering' ? ' checked' : ''}> Pagos em saldo real quando as rodadas acabam</label>
      <label class="check"><input type="radio" name="conv.type" value="wagering"${conv.type === 'wagering' ? ' checked' : ''}> Com requisito de aposta</label>
      <div class="grid-2"><label class="field"><span>Multiplicador (× ganhos)</span><input name="conv.multiplier" type="number" min="1" max="50" value="${esc(conv.multiplier ?? 5)}"></label>
        <label class="field"><span>Prazo (dias)</span><input name="conv.days" type="number" min="1" max="60" value="${esc(conv.days ?? 7)}"></label>
        <label class="field"><span>Apostas que contam</span><select name="conv.games"><option value="eligible"${conv.games !== 'all' ? ' selected' : ''}>Só nos jogos da promoção</option><option value="all"${conv.games === 'all' ? ' selected' : ''}>Qualquer jogo de casino</option></select></label>
        <label class="field"><span>Máximo contado por aposta (€)</span><input name="conv.maxCount" type="number" step="0.01" min="0" value="${conv.maxCountCents ? conv.maxCountCents / 100 : ''}" placeholder="sem limite"></label></div>
      ${chk('conv.approved', conv.approved, 'Requisito aprovado (revisão jurídica feita)')}
      <div class="modal-foot"><button class="btn ghost" type="button" data-close>Cancelar</button><button class="btn primary">${p ? 'Guardar' : 'Criar rascunho'}</button></div></form>`, { wide: true });
  box.querySelector('[data-close]').addEventListener('click', closeModal);
}

// ---------- Campanhas ----------
const CP_TEMPLATES = {
  freebet: ['🎁 {nome}, tem uma FreeBet à sua espera', 'Olá {nome},\n\nPreparámos uma FreeBet para si. Entre na sua conta e use-a na aposta que quiser.\n\nBoa sorte!', 'VER PROMOÇÃO'],
  freespins: ['🎰 Free Spins grátis para si, {nome}', 'Olá {nome},\n\nTem Free Spins à sua espera no casino. Escolha o jogo e comece a rodar.\n\nBoa sorte!', 'JOGAR AGORA'],
  deposito: ['💶 Bónus no seu próximo depósito', 'Olá {nome},\n\nFaça um depósito hoje e receba um bónus extra para apostar.\n\nConsulte as condições na página de promoções.', 'DEPOSITAR'],
  boost: ['🚀 Odds aumentadas nas múltiplas', 'Olá {nome},\n\nAs suas apostas múltiplas pagam mais: o boost aumenta o ganho conforme o número de seleções.', 'APOSTAR AGORA'],
  volta: ['Sentimos a sua falta, {nome}', 'Olá {nome},\n\nHá jogos novos todos os dias e promoções à sua espera. Volte e veja o que preparámos para si.', 'VOLTAR À BET62'],
};
const CP_STATUS = { sending: ['A enviar', 'blue'], sent: ['Enviada', 'green'], failed: ['Falhou', 'red'] };
VIEWS.campanhas = async () => {
  const { status: st, segments, optedIn, campaigns = [] } = await api(A('/campaigns'));
  S.cpSegments = segments;
  const tab = curTab('cp', 'new');
  const off = !st.email && !st.sms;
  const body = tab === 'new' ? `
    ${off ? `<div class="notice">${ic('alert')}<div>O envio de email e SMS (Brevo) não está configurado. Peça ao responsável técnico para o ligar.</div></div>` : ''}
    <div class="kpis">${kpi('mail', 'Aceitam email', int(optedIn.email), `de ${int(optedIn.registered)} registados`)}${kpi('send', 'Aceitam SMS', int(optedIn.sms), st.sms ? 'ligado' : 'desligado', 'violet')}${kpi('bolt', 'Aceitam notificações', int(optedIn.push || 0), 'no telemóvel', 'green')}</div>
    <form class="card" data-form="campaign" id="cpForm"><div class="card-head"><h3>Nova campanha</h3></div>
      <div class="grid-3">
        <label class="field"><span>Canal</span><select name="channel" data-cp><option value="email">Email</option><option value="sms"${st.sms ? '' : ' disabled'}>SMS</option><option value="push"${st.push ? '' : ' disabled'}>Notificação no telemóvel</option></select></label>
        <label class="field"><span>Para quem</span><select name="segment" data-cp>${Object.entries(segments).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('')}</select></label>
        <label class="field" id="cpDays"><span>Dias</span><input name="days" type="number" min="1" max="365" value="7" data-cp></label>
      </div>
      <div class="notice blue" id="cpCount">${ic('users')}<div>A contar…</div></div>
      <label class="field"><span>Começar de um modelo</span><select data-cp-tpl><option value="">— Escrever do zero —</option><option value="freebet">FreeBet</option><option value="freespins">Free Spins</option><option value="deposito">Bónus de depósito</option><option value="boost">Boost de múltiplas</option><option value="volta">Jogadores inativos</option></select></label>
      <label class="field cp-email cp-push"><span id="cpSubjectLbl">Assunto</span><input name="subject" maxlength="150"></label>
      <label class="field"><span>Mensagem <small>use {nome} para o primeiro nome</small></span><textarea name="body" rows="7" maxlength="5000" required data-cp></textarea><small id="cpChars"></small></label>
      <div class="grid-2"><label class="field cp-email"><span>Texto do botão</span><input name="ctaText" maxlength="60" placeholder="VER PROMOÇÃO"></label>
        <label class="field cp-email cp-push"><span>Link</span><input name="ctaUrl" value="${esc(location.origin)}/#/promocoes"></label>
        <label class="field cp-sms"><span>Telefone para o teste</span><input name="testPhone" placeholder="+351 9…"></label></div>
      <div class="row-actions"><button class="btn" type="button" data-act="cp-test">Enviar teste para mim</button><button class="btn primary">Enviar campanha</button></div></form>`
    : `<div class="card flush">${campaigns.length ? `<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Data</th><th>Canal</th><th>Mensagem</th><th>Público</th><th class="num">Enviados</th><th>Estado</th></tr></thead><tbody>
      ${campaigns.map((x) => `<tr><td data-l="Data">${esc(dt(x.createdAt))}<br><small class="muted">${esc(x.createdBy || '')}</small></td><td data-l="Canal">${x.channel === 'sms' ? 'SMS' : x.channel === 'push' ? 'Telemóvel' : 'Email'}</td>
        <td data-l="Mensagem">${esc(x.subject || x.body.slice(0, 60))}</td><td data-l="Público">${esc(segments[x.segment] || x.segment)}</td><td class="num" data-l="Enviados">${x.sent} / ${x.total}${x.failed ? `<br><small class="muted">${x.failed} falharam</small>` : ''}</td>
        <td data-l="Estado">${pill(CP_STATUS, x.status)}</td></tr>`).join('')}
    </tbody></table></div>` : empty('mail', 'Ainda nenhuma campanha')}</div>`;
  return `${tabsBar('cp', [['new', 'Nova campanha'], ['sent', 'Enviadas', campaigns.length]], 'new')}${body}`;
};
let cpTimer = null;
function cpRefresh() {
  const form = $('#cpForm');
  if (!form) return;
  const ch = form.channel.value;
  $$('.cp-email, .cp-sms, .cp-push', form).forEach((el) => { el.hidden = !el.classList.contains(`cp-${ch}`); el.classList.toggle('hidden', !el.classList.contains(`cp-${ch}`)); });
  $('#cpSubjectLbl').textContent = ch === 'push' ? 'Título (até 65)' : 'Assunto';
  form.subject.maxLength = ch === 'push' ? 65 : 150;
  form.body.maxLength = ch === 'push' ? 180 : ch === 'sms' ? 300 : 5000;
  $('#cpDays').classList.toggle('hidden', !['inactive', 'new'].includes(form.segment.value));
  $('#cpChars').textContent = ch === 'sms' ? `${form.body.value.length} caracteres (até 160 = 1 SMS)` : ch === 'push' ? `${form.body.value.length} / 180` : '';
  clearTimeout(cpTimer);
  cpTimer = setTimeout(async () => {
    try {
      const { count } = await api(A('/campaigns/count'), { method: 'POST', body: { channel: form.channel.value, segment: form.segment.value, days: form.days.value } });
      form.dataset.count = count;
      $('#cpCount').innerHTML = `${ic('users')}<div>Vai chegar a <b>${int(count)}</b> jogador(es).</div>`;
    } catch (err) { $('#cpCount').innerHTML = `${ic('alert')}<div>${esc(err.message)}</div>`; }
  }, 250);
}
AFTER.campanhas = cpRefresh;
const cpBody = (form) => { const d = Object.fromEntries(new FormData(form).entries()); return { channel: d.channel, segment: d.segment, days: d.days, subject: d.subject, body: d.body, ctaText: d.ctaText, ctaUrl: d.ctaUrl, testPhone: d.testPhone }; };

// ---------- Afiliados ----------
VIEWS.afiliados = async () => {
  const [a, h] = await Promise.all([api(A(`/affiliates?q=${encodeURIComponent(S.affQ || '')}`)), api(A('/affiliates/revshare/history')).catch(() => ({ items: [] }))]);
  const c = a.config; const rr = a.revshareReconciliation;
  const tab = curTab('aff', 'list');
  const mode = c.revshareMode || 'off';
  const affs = a.affiliates;
  const linkCell = (x) => (x.link ? `<div class="copy"><code>${esc(x.link)}</code><button class="btn sm ghost icon" data-act="copy" data-text="${esc(x.link)}" title="Copiar link">${ic('copy', 15)}</button></div>` : `<b>${esc(x.code || '—')}</b>`);
  const body = {
    list: () => `<form class="toolbar" data-form="aff-search"><div class="search">${ic('search', 16)}<input type="search" name="q" value="${esc(S.affQ || '')}" placeholder="Código, nome ou email"></div><button class="btn">Procurar</button></form>
      <div class="card flush">${affs.length ? `<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Afiliado</th><th>Link</th><th>Estado</th><th class="num">Visitas</th><th class="num">Jogadores</th><th>Levantamentos</th><th></th></tr></thead><tbody>
        ${affs.map((x) => `<tr><td class="who" data-l="Afiliado"><b>${esc(x.name)}</b><small>${esc(x.email)}${x.model !== 'revshare' ? ' · modelo antigo' : ''}</small></td><td data-l="Link">${linkCell(x)}</td>
          <td data-l="Estado">${pill(AFF_STATUS, x.status)}</td><td class="num" data-l="Visitas">${int(x.clicks)}</td><td class="num" data-l="Jogadores">${int(x.referrals)}</td>
          <td data-l="Levantamentos"><button class="btn sm ${x.withdrawOk ? 'success' : 'danger'}" data-act="aff-wd" data-id="${x.userId}" data-allowed="${x.withdrawOk ? 0 : 1}">${x.withdrawOk ? 'Liberados' : 'Bloqueados'}</button></td>
          <td><div class="row-actions">${x.model !== 'revshare' ? `<button class="btn sm" data-act="aff-ngr" data-id="${x.userId}">Passar a NGR</button>` : ''}
            ${x.adminStatus ? `<button class="btn sm" data-act="aff-status" data-s="active" data-id="${x.userId}">Reativar</button>` : `<button class="btn sm" data-act="aff-status" data-s="suspended" data-id="${x.userId}">Suspender</button>`}
            <button class="btn sm danger" data-act="aff-remove" data-id="${x.userId}">Remover</button></div></td></tr>`).join('')}
      </tbody></table></div>` : empty('share', 'Ainda não há afiliados', 'Inscreva um jogador em "Inscrever".')}</div>`,
    earn: () => `<div class="card"><div class="card-head"><h3>Comissões do mês</h3></div>
        <p class="lead">Cada afiliado ganha 20% do dinheiro depositado que os jogadores que trouxe perderem. Calcule primeiro (nada é pago); depois de fechar o mês, aprove e pague.</p>
        <div class="row-actions"><input type="month" id="affPeriod" value="${new Date().toISOString().slice(0, 7)}" aria-label="Mês"><button class="btn primary" data-act="aff-sim">Calcular</button>${mode === 'live' ? '<button class="btn danger" data-act="aff-close">Fechar o mês</button>' : ''}</div>
        <div id="affSim"></div></div>
      <div class="card flush">${(h.items || []).length ? `<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Mês</th><th>Afiliado</th><th class="num">Depósito perdido</th><th class="num">Custos</th><th class="num">Comissão</th><th>Estado</th><th></th></tr></thead><tbody>
        ${h.items.map((x) => `<tr><td data-l="Mês">${esc(x.period)}</td><td data-l="Afiliado">${esc(x.name)}</td><td class="num" data-l="Depósito perdido">${money(x.ggr)}</td><td class="num" data-l="Custos">${money(x.costs)}</td><td class="num" data-l="Comissão"><b>${money(x.commission)}</b></td><td data-l="Estado">${esc(x.status)}</td>
          <td>${x.mode === 'live' && x.status === 'pending_approval' ? `<button class="btn sm primary" data-act="aff-approve" data-id="${x.id}">Aprovar</button>` : x.mode === 'live' && x.status === 'approved' ? `<button class="btn sm success" data-act="aff-pay" data-id="${x.id}">Pagar</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>` : empty('coins', 'Ainda não há meses calculados')}</div>`,
    assign: () => `<div class="card"><div class="card-head"><h3>Associar jogadores a um afiliado</h3></div>
        <p class="lead">Para quem se registou sem o link do afiliado. Não substitui associações que já existam e fica na auditoria.</p>
        <form class="toolbar" data-form="aff-pick"><div class="search">${ic('search', 16)}<input type="search" name="q" placeholder="1. Procure o afiliado (nome, email ou nº)" required minlength="2"></div><button class="btn">Procurar</button></form>
        <div id="affPicked"></div>
        <form class="toolbar" data-form="aff-players"><div class="search">${ic('search', 16)}<input type="search" name="q" placeholder="2. Procure os jogadores" required minlength="2"></div><button class="btn">Procurar</button></form>
        <div id="affPlayers"></div>
        <div class="row-actions"><label class="field"><span>Conta desde</span><input type="date" id="affFrom" value="${new Date().toISOString().slice(0, 8)}01"></label>
          <button class="btn primary" data-act="aff-assign">Associar os selecionados</button></div></div>`,
    add: () => `<div class="card"><div class="card-head"><h3>Inscrever um afiliado</h3></div><p class="lead">Procure o jogador e inscreva-o no programa (20% do depósito perdido). O link é copiado para enviar ao afiliado.</p>
        <form class="toolbar" data-form="aff-find"><div class="search">${ic('search', 16)}<input type="search" name="q" placeholder="Nome, email ou nº de conta" required minlength="2"></div><button class="btn">Procurar</button></form>
        <div id="affFound"></div></div>`,
  };
  return `<div class="kpis">
      ${kpi('share', 'Programa', mode === 'live' ? 'Em produção' : mode === 'test' ? 'Em teste' : 'Desligado', `20% · ${c.revshareCasino ? 'desporto + casino' : 'só desporto'}`, mode === 'live' ? 'green' : 'amber')}
      ${kpi('users', 'Afiliados', int(affs.length), `${int(affs.reduce((t, x) => t + (x.referrals || 0), 0))} jogadores trazidos`)}
      ${kpi('coins', 'Comissões pagas', rr ? money(rr.paid) : '—', rr ? `${rr.paidCount} pagamentos` : '', 'violet')}
      ${kpi('check', 'Contas', rr?.ok ? 'Certas' : 'A verificar', rr ? `${money(rr.ledger)} na carteira` : '', rr?.ok ? 'green' : 'red')}
    </div>
    ${tabsBar('aff', [['list', 'Afiliados', affs.length], ['earn', 'Comissões'], ['add', 'Inscrever'], ['assign', 'Associar jogadores']], 'list')}${(body[tab] || body.list)()}`;
};

// ---------- Telegram ----------
const TG_TYPE = { custom: 'Publicação', promotion: '🎁 Promoção', bet_ticket: '🎟️ Bilhete' };
const TG_PROMO = { sent: ['Pré-jogo', 'blue'], live: ['Ao vivo', 'green'], finished: ['Finalizado', ''], deleted: ['Apagado', ''], failed: ['Falhou', 'red'] };
const TG_TICKET = { sent: ['Em jogo', 'blue'], won: ['Ganho', 'green'], lost: ['Perdido', 'red'], void: ['Anulado', ''], failed: ['Falhou', 'red'] };
const TG_REASON = { too_soon: 'à espera do intervalo entre publicações', no_candidates: 'nenhum jogo das ligas escolhidas nas próximas 24 h', auto_off: 'publicação automática desligada', no_public_url: 'falta o endereço do site', telegram_not_configured: 'Telegram não configurado' };
VIEWS.telegram = async () => {
  const { status: st, posts = [], promos = [], tickets = [] } = await api(A('/telegram'));
  if (!st.enabled) return `<div class="notice">${ic('alert')}<div><b>O Telegram não está ligado.</b><br>Peça ao responsável técnico para configurar o bot e o canal.</div></div>`;
  const tab = curTab('tg', 'auto');
  const last = st.lastTick?.result;
  const lastText = st.lastTick ? (st.lastTick.error ? `erro: ${st.lastTick.error}` : last?.action === 'posted' ? `publicou um jogo (${last.status === 'sent' ? 'enviado' : 'falhou'})` : TG_REASON[last?.reason] || last?.reason || '—') : 'ainda não correu';
  const t = st.tickets;
  const body = {
    auto: () => `<div class="card"><div class="card-head"><h3>Jogos automáticos</h3><span class="grow"></span><label class="check"><span class="switch"><input type="checkbox" data-tg-auto${st.auto ? ' checked' : ''}><i></i></span> Ligado</label></div>
        <p class="lead">Um jogo de futebol das ligas principais de cada vez (pelo menos ${st.gapMinutes} min entre jogos), com odds em botões. A mensagem passa a AO VIVO, a FINALIZADO e é apagada ${st.deleteMinutes} min depois.</p>
        <p class="small muted">Última verificação: ${esc(lastText)}${st.lastTick ? ` · ${esc(ago(st.lastTick.at))}` : ''}</p>
        <button class="btn" data-act="tg-promote">${ic('send', 16)} Publicar o próximo jogo agora</button></div>
      <div class="card flush"><div class="card-head"><h3>Jogos publicados</h3></div>${promos.length ? `<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Jogo</th><th>Início</th><th>Estado</th><th>Publicado</th></tr></thead><tbody>
        ${promos.map((p) => `<tr><td class="who" data-l="Jogo"><b>${esc(p.game)}</b><small>${esc(p.competition || '')}</small></td><td data-l="Início">${esc(dt(p.startTime))}</td><td data-l="Estado">${pill(TG_PROMO, p.status)}</td><td data-l="Publicado">${esc(dt(p.createdAt))}</td></tr>`).join('')}
      </tbody></table></div>` : empty('send', 'Ainda nenhum')}</div>`,
    tickets: () => `<form class="card" data-form="tg-tickets"><div class="card-head"><h3>Bilhetes sugeridos</h3><span class="grow"></span><label class="check"><span class="switch"><input type="checkbox" name="on"${t.on ? ' checked' : ''}><i></i></span> Automático</label></div>
        <p class="lead">Nos horários escolhidos (hora de Lisboa) é publicada uma múltipla com favoritos. Nenhuma aposta é feita: é só publicado.</p>
        <div class="grid-3"><label class="field"><span>Horários</span><input name="times" value="${esc(t.times.join(', '))}" placeholder="12:00, 18:00"></label>
          <label class="field"><span>Jogos por bilhete</span><input name="legs" type="number" min="2" max="8" value="${esc(t.legs)}"></label>
          <label class="field"><span>Jogos nas próximas (horas)</span><input name="hours" type="number" min="1" max="48" value="${esc(t.hours)}"></label>
          <label class="field"><span>Odd mínima por jogo</span><input name="minOdds" inputmode="decimal" value="${esc(t.minOdds)}"></label>
          <label class="field"><span>Odd máxima por jogo</span><input name="maxOdds" inputmode="decimal" value="${esc(t.maxOdds)}"></label>
          <label class="field"><span>Aposta de exemplo (€)</span><input name="stake" inputmode="decimal" value="${esc(t.stake)}"></label></div>
        <div class="row-actions"><button class="btn primary">Guardar</button><button class="btn" type="button" data-act="tg-ticket">Publicar um bilhete agora</button></div></form>
      <div class="card flush">${tickets.length ? `<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Publicado</th><th>Jogos</th><th class="num">Odd</th><th>Estado</th></tr></thead><tbody>
        ${tickets.map((x) => `<tr><td data-l="Publicado">${esc(dt(x.createdAt))}</td><td data-l="Jogos">${x.legs.map((l) => `<div class="small">${esc(l.home)} x ${esc(l.away)} <span class="muted">(${esc(l.code)} · ${odds(l.odds)})</span></div>`).join('') || '—'}</td>
          <td class="num" data-l="Odd">${x.odds ? odds(x.odds) : '—'}</td><td data-l="Estado">${pill(TG_TICKET, x.status)}</td></tr>`).join('')}
      </tbody></table></div>` : empty('ticket', 'Ainda nenhum bilhete')}</div>`,
    post: () => `<form class="card" data-form="tg-post"><div class="card-head"><h3>Nova publicação no canal ${esc(st.channel)}</h3></div>
        <div class="grid-2"><label class="field"><span>Tipo</span><select name="type">${Object.entries(TG_TYPE).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
          <label class="field"><span>Título</span><input name="title" required maxlength="200"></label></div>
        <label class="field"><span>Texto</span><textarea name="body" required rows="6" maxlength="3500"></textarea></label>
        <div class="grid-2"><label class="field"><span>Botão (opcional)</span><input name="ctaText" maxlength="60" placeholder="APOSTAR AGORA"></label><label class="field"><span>Link do botão</span><input name="ctaUrl" type="url" placeholder="https://…"></label></div>
        <div class="row-actions"><button class="btn primary">${ic('send', 16)} Publicar</button></div></form>
      <div class="card flush">${posts.length ? `<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Data</th><th>Tipo</th><th>Título</th><th>Por</th><th>Estado</th></tr></thead><tbody>
        ${posts.map((p) => `<tr><td data-l="Data">${esc(dt(p.created_at))}</td><td data-l="Tipo">${esc(TG_TYPE[p.type] || p.type)}</td><td data-l="Título">${esc(p.title)}</td><td data-l="Por">${esc(p.created_by || '')}</td><td data-l="Estado">${p.status === 'sent' ? '<span class="pill green">Enviada</span>' : '<span class="pill red">Falhou</span>'}</td></tr>`).join('')}
      </tbody></table></div>` : empty('send', 'Ainda nenhuma publicação')}</div>`,
  };
  return `${tabsBar('tg', [['auto', 'Jogos automáticos'], ['tickets', 'Bilhetes'], ['post', 'Publicar']], 'auto')}${(body[tab] || body.auto)()}`;
};

// ---------- Instagram (content centre) ----------
const IG_POST = { pending: ['A aguardar aprovação', 'blue'], publishing: ['A publicar…', 'blue'], published: ['Publicada', 'green'], rejected: ['Rejeitada', ''], failed: ['Falhou', 'red'], stale: ['Desatualizada', 'amber'] };
const IG_RUN = { running: ['A correr', 'blue'], done: ['Concluída', 'green'], failed: ['Falhou', 'red'] };
const IG_ACTION = {
  criada: 'Publicação criada', duplicada_ignorada: 'Jogo já publicado (ignorado)', analise_iniciada: 'Análise iniciada', analise_concluida: 'Análise concluída', analise_falhou: 'Análise falhou',
  publicacao_iniciada: 'Publicação iniciada', publicada: 'Publicada no Instagram', publicacao_falhou: 'Publicação falhou', publicacao_interrompida: 'Publicação interrompida',
  publicada_sem_confirmacao_da_conta: 'Meta indica publicada (confirmar na conta)', desatualizada: 'Desatualizada', rejeitada: 'Rejeitada', legenda_editada: 'Legenda editada', refeita: 'Refeita com odds atuais',
};
const igOdds = (o) => ['1', 'X', '2'].filter((c) => o?.[c]).map((c) => `<span class="ig-odd"><small>${c}</small><b>${Number(o[c]).toFixed(2)}</b></span>`).join('');
const IG_SPORT_LABEL = { futebol: 'Futebol', basquetebol: 'Basquetebol', tenis: 'Ténis', hoquei: 'Hóquei no gelo' };
const FORM_PT = { W: 'V', D: 'E', L: 'D' };
const igStats = (s) => (s ? [
  s.form ? `Últimos 5: ${esc((s.form.home || []).map((r) => FORM_PT[r]).join(' ') || '—')} · ${esc((s.form.away || []).map((r) => FORM_PT[r]).join(' ') || '—')}` : '',
  s.table ? `Tabela: ${s.table.home ? `${s.table.home.position}.º` : '—'} · ${s.table.away ? `${s.table.away.position}.º` : '—'}` : '',
  s.h2h ? `Confronto direto: ${s.h2h.homeWins}V ${s.h2h.draws}E ${s.h2h.awayWins}V (${s.h2h.total} jogos)` : '',
].filter(Boolean).map((t) => `<span>${t}</span>`).join('') : '');
const igCard = (p, actions = '') => (p.kind === 'promo' ? igPromoCard(p, actions) : igGameCard(p, actions));
const igPromoCard = (p, actions = '') => `<article class="card ig-post${p.format === 'story' ? ' story' : ''}">
    <a class="ig-img" href="${esc(p.image)}" target="_blank" rel="noopener"><img src="${esc(p.image)}" alt="${esc(p.promo.title)}" loading="lazy"></a>
    <div class="ig-body">
      <div class="ig-top">${pill(IG_POST, p.status)}<span class="pill violet">Promoção · Estúdio IA</span><span class="pill plain">${p.format === 'story' ? 'Story 9:16' : 'Feed 1:1'}</span><span class="muted small">#${p.id} · ${esc(dt(p.createdAt))}</span></div>
      <h3>${esc(p.promo.title)}</h3>
      ${p.verify ? (p.verify.ok ? `<div class="notice blue small">${ic('check', 15)}<div>Textos da imagem verificados.</div></div>` : `<div class="notice small">${ic('alert', 15)}<div>${(p.verify.problems || []).map(esc).join('<br>')}</div></div>`) : ''}
      ${p.error ? `<p class="small ig-err">${esc(p.error)}</p>` : ''}
      <pre class="ig-caption">${esc(p.caption)}</pre>${p.format === 'story' ? '<p class="small muted">Os Stories não levam legenda no Instagram: este texto fica só como registo.</p>' : ''}
      ${p.permalink ? `<p class="small"><a href="${esc(p.permalink)}" target="_blank" rel="noopener">Ver no Instagram →</a></p>` : ''}
      ${p.decidedBy ? `<p class="small muted">Decidido por ${esc(p.decidedBy)}${p.decidedAt ? ` · ${esc(dt(p.decidedAt))}` : ''}</p>` : ''}
      ${actions ? `<div class="row-actions">${actions}</div>` : ''}
    </div></article>`;
const igGameCard = (p, actions = '') => `<article class="card ig-post${p.format === 'story' ? ' story' : ''}">
    <a class="ig-img" href="${esc(p.image)}" target="_blank" rel="noopener"><img src="${esc(p.image)}" alt="Banner ${esc(p.game.home)} x ${esc(p.game.away)}" loading="lazy"></a>
    <div class="ig-body">
      <div class="ig-top">${pill(IG_POST, p.status)}<span class="pill plain">${p.format === 'story' ? 'Story 9:16' : 'Feed 4:5'}</span><span class="muted small">#${p.id} · ${esc(dt(p.createdAt))}</span></div>
      <h3>${esc(p.game.home)} x ${esc(p.game.away)}</h3>
      <p class="small muted">${esc(p.game.competition)} · ${esc(p.game.kickoff)}</p>
      <div class="ig-odds">${igOdds(p.game.odds)}</div>
      ${p.game.stats ? `<div class="ig-stats small">${igStats(p.game.stats)}</div>` : ''}
      ${p.game.bannerText ? `<p class="small"><b>Texto no cartaz:</b> ${esc(p.game.bannerText)}</p>` : ''}
      ${p.verify?.design === 'ai' ? (p.verify.ok ? `<div class="notice blue small">${ic('check', 15)}<div><b>Cartaz gerado pela IA · confere com os dados</b> (odds, hora, data, equipas, forma e 18+ lidos na imagem${p.verify.attempts > 1 ? `, ${p.verify.attempts}.ª tentativa` : ''}).</div></div>`
        : `<div class="notice small">${ic('alert', 15)}<div><b>O cartaz não confere com os dados — não pode ser aprovado.</b><br>${(p.verify.problems || []).map(esc).join('<br>')}<br>Use "Gerar outra vez".</div></div>`) : ''}
      ${p.fresh && !p.fresh.ok ? `<div class="notice small">${ic('alert', 15)}<div>Já não está atual: ${esc(p.fresh.reason)}. Ao aprovar fica "desatualizada" e pode refazê-la.</div></div>` : ''}
      ${p.error ? `<p class="small ig-err">${esc(p.error)}</p>` : ''}
      <pre class="ig-caption">${esc(p.caption)}</pre>${p.format === 'story' ? '<p class="small muted">Os Stories não levam legenda no Instagram: este texto fica só como registo.</p>' : ''}
      ${p.reason ? `<p class="small muted">Porquê: ${esc(p.reason)}</p>` : ''}
      ${p.permalink ? `<p class="small"><a href="${esc(p.permalink)}" target="_blank" rel="noopener">Ver no Instagram →</a></p>` : ''}
      ${p.decidedBy ? `<p class="small muted">Decidido por ${esc(p.decidedBy)}${p.decidedAt ? ` · ${esc(dt(p.decidedAt))}` : ''}${p.attempts ? ` · ${p.attempts} tentativa(s)` : ''}</p>` : ''}
      ${actions ? `<div class="row-actions">${actions}</div>` : ''}
    </div></article>`;
// The AI studio: a chat with OpenAI that makes promotion images.
async function studioView() {
  const st = await api(A('/ig-content/studio'));
  if (!st.openai) return `<div class="notice">${ic('alert')}<div>Falta a chave OPENAI_API_KEY no Railway: sem ela o Estúdio IA não funciona.</div></div>`;
  if (S.studioChat === undefined) S.studioChat = st.chats[0]?.id || null;
  const chat = S.studioChat ? await api(A(`/ig-content/studio/${S.studioChat}`)).catch(() => null) : null;
  if (!chat) S.studioChat = null;
  clearTimeout(S.studioPoll);
  if (chat?.working) S.studioPoll = setTimeout(() => { if (S.page === 'instagram' && S.tab.ig === 'criar') load(); }, 4000);
  const verifyNote = (m) => (!m.verify ? '' : m.verify.ok ? `<div class="studio-ok small">${ic('check', 14)} Textos da imagem verificados${m.verify.attempts > 1 ? ` (${m.verify.attempts}.ª tentativa)` : ''}</div>`
    : `<div class="notice small">${ic('alert', 15)}<div><b>Os textos da imagem não conferem</b> — peça à IA para corrigir.<br>${(m.verify.problems || []).map(esc).join('<br>')}</div></div>`);
  const bubble = (m) => (m.role === 'user'
    ? `<div class="studio-msg me"><div class="studio-bubble"><span class="studio-text">${esc(m.text)}</span></div><small class="muted">${esc(m.actor || '')} · ${esc(dt(m.createdAt))}</small></div>`
    : `<div class="studio-msg ai"><div class="studio-bubble">${m.status === 'working' && !m.text ? '<span class="studio-typing">A pensar…</span>' : `<span class="studio-text">${esc(m.text)}</span>`}
        ${m.status === 'working' && m.text ? `<div class="studio-gen">${ic('refresh', 15)} A gerar a imagem… (1–2 min)</div>` : ''}
        ${m.image ? `<a class="studio-img ${m.format === 'feed' ? 'sq' : ''}" href="${esc(m.image)}" target="_blank" rel="noopener"><img src="${esc(m.image)}" alt="Imagem gerada"></a>
          ${verifyNote(m)}
          <div class="row-actions">${m.postId ? `<span class="pill green">Na fila de aprovação (#${m.postId})</span>` : (m.verify?.ok ? `<button class="btn sm primary" data-act="studio-approval" data-id="${m.id}">${ic('send', 14)} Enviar para aprovação</button>` : '')}
            <a class="btn sm" href="${esc(m.image)}" download="bet62-${m.id}.jpg">Descarregar</a></div>` : ''}</div>
        <small class="muted">IA · ${esc(dt(m.createdAt))}</small></div>`);
  const examples = ['Promoção de 1.º depósito: deposita 20 € e ganha free spins', 'Story da raspadinha de Natal', 'Promoção do giro da sorte', 'Cashback semanal para o feed'];
  return `<div class="studio">
    <aside class="card studio-list"><button class="btn primary block" data-act="studio-new">${ic('plus', 16)} Nova conversa</button>
      ${st.chats.map((c) => `<button class="studio-chat${c.id === S.studioChat ? ' on' : ''}" data-act="studio-open" data-id="${c.id}"><b>${esc(c.title)}</b><small>${esc(dt(c.updatedAt))}${c.working ? ' · a trabalhar…' : ''}</small></button>`).join('') || '<p class="small muted">Ainda sem conversas.</p>'}</aside>
    <section class="card studio-chatbox">
      <div class="studio-msgs" id="studioMsgs">${chat ? chat.messages.map(bubble).join('') : `<div class="studio-hello"><h3>${ic('bolt', 18)} Estúdio IA</h3>
        <p class="muted">Diga que imagem quer (promoção, Story ou feed, cores). A IA usa as promoções reais do site e depois ajusta até gostar.</p>
        <div class="studio-examples">${examples.map((e) => `<button class="btn sm" data-act="studio-example" data-text="${esc(e)}">${esc(e)}</button>`).join('')}</div></div>`}</div>
      <form class="studio-input" data-form="studio-send"><textarea name="text" rows="2" maxlength="2000" placeholder="Ex.: Story do 1.º depósito, fundo dourado…" ${chat?.working ? 'disabled' : ''}></textarea>
        <button class="btn primary" aria-label="Enviar" ${chat?.working ? 'disabled' : ''}>${ic('send', 16)}<span class="hide-sm"> Enviar</span></button></form>
      ${chat ? `<div class="studio-foot small muted">Cada imagem gerada custa alguns cêntimos na conta da OpenAI. <a href="#" data-act="studio-delete" data-id="${chat.id}">Apagar conversa</a></div>` : ''}
    </section></div>`;
}

// The studio's conversation opens at its last message (on a phone the page itself scrolls, only when a message arrived).
AFTER.instagram = () => {
  const el = $('#studioMsgs');
  if (!el) return;
  el.scrollTop = el.scrollHeight;
  const n = el.children.length;
  if (window.matchMedia('(max-width: 860px)').matches && S.studioSeen !== `${S.studioChat}:${n}`) el.lastElementChild?.scrollIntoView({ block: 'start' });
  S.studioSeen = `${S.studioChat}:${n}`;
};

VIEWS.instagram = async () => {
  const d = await api(A('/ig-content'));
  const c = d.config;
  const tab = curTab('ig', 'fila');
  const usage = tab === 'config' ? await api(A('/ig-content/usage')).catch(() => null) : null;
  if (tab === 'criar') {
    return `${tabsBar('ig', [['criar', 'Criar com IA'], ['fila', `Para aprovar${d.pending.length ? ` (${d.pending.length})` : ''}`], ['problemas', 'Falhas'], ['historico', 'Histórico'], ['analises', 'Análises e registo'], ['config', 'Configuração']], 'fila')}${await studioView()}`;
  }
  const setup = [
    !d.instagram.connected ? 'O Instagram não está ligado (painel técnico → Sistema → Instagram).' : '',
    !d.openai ? 'Falta a chave OPENAI_API_KEY no Railway: sem ela não há análises.' : '',
    !d.publicBase ? 'Falta o endereço público do site (PUBLIC_URL): a Meta precisa dele para ir buscar a imagem.' : '',
  ].filter(Boolean);
  const head = `<div class="card"><div class="card-head"><h3>${ic('insta', 17)} @${esc(d.instagram.account || '—')}</h3><span class="grow"></span>
      <span class="pill ${c.enabled ? 'green' : ''}">${c.enabled ? 'Análises ligadas' : 'Análises desligadas'}</span>
      <span class="pill ${c.mode === 'auto' ? 'red' : 'blue'}">${c.mode === 'auto' ? 'Publicação AUTOMÁTICA' : 'Aprovação obrigatória'}</span></div>
    <p class="lead">${c.enabled ? `Às ${esc(c.times.join(', '))} (Lisboa)` : 'Análises automáticas desligadas'} · ${esc(c.sports.map((x) => IG_SPORT_LABEL[x] || x).join(', '))}<span class="hide-sm"> · ${c.format === 'story' ? `Stories 9:16 · ${c.design === 'ai' ? 'cartaz gerado pela IA' : 'modelo BET62'}` : 'publicações no feed'} · 1 por desporto, até ${c.postsPerRun} por horário</span>.</p>
    ${setup.length ? `<div class="notice">${ic('alert')}<div>${setup.map(esc).join('<br>')}</div></div>` : ''}
    ${d.running ? `<div class="notice blue">${ic('refresh')}<div><b>Análise a correr…</b> A gerar as imagens com IA (1–2 min). Esta página atualiza-se sozinha.</div></div>` : ''}
    <div class="row-actions"><button class="btn primary" data-act="ig-run"${d.openai && !d.running ? '' : ' disabled'}>${ic('bolt', 16)} Analisar agora</button></div></div>`;
  clearTimeout(S.igPoll);
  if (d.running) S.igPoll = setTimeout(() => { if (S.page === 'instagram') load(); }, 8000);
  const body = {
    fila: () => (d.pending.length ? `<div class="ig-grid">${d.pending.map((p) => igCard(p, p.verify && !p.verify.ok
        ? `<button class="btn primary" data-act="ig-redo" data-id="${p.id}">${ic('refresh', 16)} Gerar outra vez</button><button class="btn danger" data-act="ig-reject" data-id="${p.id}">Rejeitar</button>`
        : `<button class="btn primary" data-act="ig-approve" data-id="${p.id}">${ic('check', 16)} Aprovar e publicar</button>
        ${p.kind === 'promo' ? '' : `<button class="btn" data-act="ig-redo" data-id="${p.id}">Gerar outra vez</button><button class="btn" data-act="ig-redo" data-style="crests" data-id="${p.id}">Só emblemas</button>`}<button class="btn" data-act="ig-edit" data-id="${p.id}">Editar legenda</button><button class="btn danger" data-act="ig-reject" data-id="${p.id}">Rejeitar</button>`)).join('')}</div>`
      : empty('insta', 'Nada à espera de aprovação')),
    problemas: () => (d.problems.length ? `<div class="ig-grid">${d.problems.map((p) => igCard(p, p.status === 'publishing' ? '' : `${p.status === 'failed' ? `<button class="btn primary" data-act="ig-retry" data-id="${p.id}">${ic('refresh', 16)} Repetir publicação</button>` : ''}
        ${p.kind === 'promo' ? '' : `<button class="btn" data-act="ig-redo" data-id="${p.id}">Refazer com odds atuais</button>`}<button class="btn danger" data-act="ig-reject" data-id="${p.id}">Rejeitar</button>`)).join('')}</div>`
      : empty('check', 'Sem falhas nem publicações desatualizadas')),
    historico: () => (d.history.length ? `<div class="ig-grid">${d.history.map((p) => igCard(p)).join('')}</div>` : empty('insta', 'Ainda nada publicado nem rejeitado')),
    analises: () => `<div class="card flush">${d.runs.length ? `<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Início</th><th>Origem</th><th>Estado</th><th class="num">Jogos</th><th class="num">Criadas</th><th>Análise / erro</th><th></th></tr></thead><tbody>
        ${d.runs.map((r) => `<tr><td data-l="Início">${esc(dt(r.started_at))}</td><td data-l="Origem">${esc(r.slot ? `Horário ${r.slot}` : r.trigger === 'repetir' ? 'Repetição' : 'Manual')}</td><td data-l="Estado">${pill(IG_RUN, r.status)}</td>
          <td class="num" data-l="Jogos">${r.considered}</td><td class="num" data-l="Criadas">${r.created}</td><td data-l="Análise"><div class="small ig-pre">${esc(r.error || r.analysis || '—')}</div></td>
          <td>${r.status === 'failed' ? `<button class="btn sm" data-act="ig-run-retry" data-id="${r.id}">${ic('refresh', 14)} Repetir</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>` : empty('bolt', 'Ainda nenhuma análise')}</div>
      <div class="card flush"><div class="card-head"><h3>Registo</h3></div>${d.log.length ? `<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Quando</th><th>O quê</th><th>Por</th><th>Detalhe</th></tr></thead><tbody>
        ${d.log.map((l) => `<tr><td data-l="Quando">${esc(dt(l.at))}</td><td data-l="O quê">${esc(IG_ACTION[l.action] || l.action)}${l.post_id ? ` <span class="muted">#${l.post_id}</span>` : ''}</td><td data-l="Por">${esc(l.actor || 'sistema')}</td><td data-l="Detalhe"><span class="small">${esc(l.detail || '')}</span></td></tr>`).join('')}
      </tbody></table></div>` : empty('eye', 'Sem registos')}</div>`,
    config: () => `<form class="card" data-form="ig-config"><div class="card-head"><h3>Configuração</h3><span class="grow"></span><label class="check"><span class="switch"><input type="checkbox" name="enabled"${c.enabled ? ' checked' : ''}><i></i></span> Análises automáticas</label></div>
        <p class="lead">Hora de Lisboa. Cada horário cobre até ao seguinte (07:00 → 07–13h). Em cada um: <b>1 jogo por desporto</b>, liga grande primeiro.</p>
        <div class="ig-sports">${Object.entries(IG_SPORT_LABEL).map(([k, l]) => `<label class="check"><input type="checkbox" name="sport" value="${k}"${c.sports.includes(k) ? ' checked' : ''}> ${esc(l)}</label>`).join('')}</div>
        <div class="grid-3"><label class="field"><span>Horários (hora de Lisboa)</span><input name="times" value="${esc(c.times.join(', '))}" placeholder="07:00, 13:00, 17:00"></label>
          <label class="field"><span>Máximo de publicações por horário</span><input name="postsPerRun" type="number" min="1" max="8" value="${esc(c.postsPerRun)}"></label>
          <label class="field"><span>Jogos nas próximas (horas)</span><input name="hoursAhead" type="number" min="2" max="48" value="${esc(c.hoursAhead)}"></label>
          <label class="field"><span>Não publicar a menos de (min do início)</span><input name="minLeadMinutes" type="number" min="5" max="240" value="${esc(c.minLeadMinutes)}"></label>
          <label class="field"><span>Validade de uma publicação (horas)</span><input name="maxAgeHours" type="number" min="1" max="24" value="${esc(c.maxAgeHours)}"></label>
          <label class="field"><span>Modelo OpenAI (vazio = predefinido)</span><input name="model" maxlength="60" value="${esc(c.model)}" placeholder="gpt-4.1-mini"></label>
          <label class="field"><span>Desenho do Story</span><select name="design"><option value="ai"${c.design === 'ai' ? ' selected' : ''}>Cartaz gerado pela IA (verificado contra os dados)</option><option value="template"${c.design === 'template' ? ' selected' : ''}>Modelo BET62 (texto desenhado pelo site)</option></select></label>
          <label class="field"><span>Formato</span><select name="format"><option value="story"${c.format === 'story' ? ' selected' : ''}>Story 9:16 (emblemas, estatísticas, imagem IA)</option><option value="feed"${c.format === 'feed' ? ' selected' : ''}>Publicação no feed 4:5</option></select></label>
          <label class="field"><span>Modelo de imagem (vazio = predefinido)</span><input name="imageModel" maxlength="60" value="${esc(c.imageModel)}" placeholder="automático"></label>
          <label class="field"><span>Imagens IA dos cartazes</span><select name="posterStyle"><option value="crests"${c.posterStyle !== 'players' ? ' selected' : ''}>Só os emblemas dos clubes (sem pessoas)</option><option value="players"${c.posterStyle === 'players' ? ' selected' : ''}>Com dois atletas fictícios</option></select></label>
          <label class="check"><span class="switch"><input type="checkbox" name="aiArt"${c.aiArt ? ' checked' : ''}><i></i></span> No modelo BET62: fundo gerado por IA</label></div>
        <label class="field"><span>Modo de publicação</span><select name="mode"><option value="approval"${c.mode === 'approval' ? ' selected' : ''}>Aprovação obrigatória (recomendado)</option><option value="auto"${c.mode === 'auto' ? ' selected' : ''}>Automático: publica sem aprovação (só administrador técnico)</option></select></label>
        <h4 class="ig-sub">Consumo da OpenAI (créditos)</h4>
        ${usage ? `<div class="ig-usage">
          ${[['Hoje', usage.today], ['Este mês', usage.month]].map(([l, u]) => `<div><small>${l}</small><b>≈ ${usd(u.costUsd)}</b><span>${u.images} imagens · ${u.texts} pedidos de texto · ${u.searches} pesquisas · ${u.voiceCalls} de voz</span></div>`).join('')}
        </div>
        ${Object.keys(usage.month.byFeature).length ? `<div class="ig-usage-list">${Object.values(usage.month.byFeature).sort((a, b) => b.costUsd - a.costUsd).map((f) => `<span>${esc(f.label)}: <b>≈ ${usd(f.costUsd)}</b> (${f.calls})</span>`).join('')}</div>` : ''}
        <p class="small muted">${esc(usage.note)}</p>` : ''}
        <div class="grid-3">
          <label class="field"><span>Qualidade das imagens IA</span><select name="imageQuality">${[['high', 'Máxima (≈ 0,20 $/imagem)'], ['medium', 'Equilibrada (≈ 0,06 $/imagem)'], ['low', 'Económica (≈ 0,02 $/imagem)']].map(([v, l]) => `<option value="${v}"${c.imageQuality === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="field"><span>Máximo de imagens IA por dia</span><input name="maxImagesPerDay" type="number" min="0" max="500" value="${c.maxImagesPerDay}"></label>
          <label class="field"><span>Máximo de pedidos de texto por dia</span><input name="maxTextPerDay" type="number" min="0" max="5000" value="${c.maxTextPerDay}"></label>
        </div>
        <div class="row-actions"><button class="btn primary">Guardar</button></div></form>`,
  };
  const n = (x) => (x ? ` (${x})` : '');
  return `${head}${tabsBar('ig', [['criar', 'Criar com IA'], ['fila', `Para aprovar${n(d.pending.length)}`], ['problemas', `Falhas${n(d.problems.length)}`], ['historico', 'Histórico'], ['analises', 'Análises e registo'], ['config', 'Configuração']], 'fila')}${(body[tab] || body.fila)()}`;
};

// ---------- clicks ----------
async function withBtn(btn, fn) {
  if (btn) btn.disabled = true;
  try { await fn(); } catch (err) { fail(err); } finally { if (btn?.isConnected) btn.disabled = false; }
}
const ACTS = {
  async logout() {
    await api('/api/auth/logout', { method: 'POST', body: {} }).catch(() => {});
    S.user = null; clearInterval(S.timer);
    $('#app').innerHTML = loginView();
  },
  menu() { $('.ops')?.classList.toggle('menu-open'); },
  'ai-open'() { S.ai.open = true; renderAi(); $('#aiInput')?.focus(); },
  'ai-close'() { S.ai.open = false; if (S.ai.rec) S.ai.rec.stop(); callEnd(); renderAi(); },
  'call-start'() { callStart(); },
  async 'fix-stuck'(el) {
    await withBtn(el, async () => {
      const p = await api(A('/fix/stuck'));
      if (!p.semApostas) { toast('Nada para fechar', p.comApostas ? `${p.comApostas} jogo(s) com apostas precisam do resultado real.` : 'Os restantes ainda podem estar a decorrer.'); return; }
      if (!await confirmBox(`Fechar ${p.semApostas} jogo(s) sem apostas?`, 'Já acabaram (o fornecedor deixou de os enviar ou passaram da duração do jogo) e ninguém apostou neles: saem da lista como terminados. Nada é pago nem cobrado. Os jogos com apostas ficam para liquidar com o resultado real.', 'Fechar')) return;
      const r = await api(A('/fix/stuck'), { method: 'POST', body: {} });
      toast('Jogos fechados', `${r.fechados} fechado(s)${r.comApostas ? ` · ${r.comApostas} com apostas continuam aqui` : ''}.`);
      load();
    });
  },
  'feed-ask'() { S.ai.open = true; renderAi(); aiAsk('O que se passa com os fornecedores de dados? Explica o problema e o que devo verificar.'); },
  'call-end'() { callEnd(); },
  'call-orb'() { const c = S.call; if (c?.state === 'speak') { c.player.pause(); callSet('listen'); callRecord(); } else if (c?.state === 'muted') ACTS['call-mute'](); },
  'call-mute'() {
    const c = S.call; if (!c) return;
    if (c.state === 'muted') { callSet('listen'); callRecord(); return; }
    if (c.rec && c.rec.state !== 'inactive') { c.rec.discard = true; c.rec.stop(); }
    c.player.pause(); callSet('muted');
  },
  'ai-clear'() { S.ai.messages = []; aiSave(); renderAi(); },
  'ai-suggest'(el) { aiAsk(el.dataset.text); },
  'ai-mic'() { aiMic(); },
  'ai-say'(el) { const m = S.ai.messages[Number(el.dataset.i)]; if (m) aiSpeak(m.content); },
  'ai-action'(el) {
    const a = S.ai.messages[Number(el.dataset.i)]?.actions?.[Number(el.dataset.j)];
    if (!a) return;
    if (a.pagina === 'instagram') { S.tab.ig = a.tab || 'fila'; if (a.chat) S.studioChat = a.chat; }
    if (window.matchMedia('(max-width: 860px)').matches) { S.ai.open = false; renderAi(); }
    if (location.hash === `#/${a.pagina}`) load(); else location.hash = `#/${a.pagina}`;
  },
  async install() {
    const p = S.install;
    if (!p) return;
    p.prompt();
    const r = await p.userChoice.catch(() => null);
    if (r?.outcome === 'accepted') { S.install = null; shell(); load(); }
  },
  reload() { load(); },
  async 'totp-setup'() { S.totp = await api(A('/2fa/setup'), { method: 'POST', body: {} }); twoFaGate(); },
  async copy(el) {
    try { await navigator.clipboard.writeText(el.dataset.text); toast('Copiado', el.dataset.text); } catch { toast('Copie à mão', el.dataset.text); }
  },
  // Bets
  async 'bet-settle'(el) {
    const card = el.closest('.ticket');
    const legs = Object.fromEntries($$('select[data-leg]', card).filter((s) => s.value).map((s) => [s.dataset.leg, s.value]));
    await settleTicket(el.dataset.id, legs, 'Liquidar com os resultados escolhidos? O pagamento é feito de imediato.');
  },
  async 'bet-all'(el) {
    const card = el.closest('.ticket');
    const legs = Object.fromEntries($$('select[data-leg]', card).map((s) => [s.dataset.leg, el.dataset.r]));
    await settleTicket(el.dataset.id, legs, { won: 'Marcar como GANHO: todas as seleções em aberto ganham e o prémio é pago.', lost: 'Marcar como PERDIDO.', void: 'ANULAR: a aposta é devolvida ao jogador.' }[el.dataset.r]);
  },
  async 'bet-reopen'(el) {
    const v = await ask({ title: `Reabrir o bilhete #${el.dataset.id}?`, text: 'Volta a "em aberto" e o prémio pago é revertido. Serve para corrigir uma liquidação errada.', fields: [{ name: 'note', label: 'Motivo (opcional)' }], ok: 'Reabrir', danger: true });
    if (!v) return;
    const r = await api(A(`/bets/${el.dataset.id}/reopen`), { method: 'POST', body: { note: v.note } });
    toast(`Bilhete #${el.dataset.id}`, r.reversed ? `Reaberto · revertido ${money(r.reversed / 100)}` : 'Reaberto.');
    load();
  },
  // Settlement
  async 'settle-run'() {
    const { result } = await api(A('/settlement/run'), { method: 'POST', body: {} });
    toast('Verificação feita', `${result.settled} liquidado(s), ${result.voided} anulado(s).`);
    load();
  },
  async special(el) {
    const word = { won: 'GANHA', lost: 'PERDIDA', void: 'ANULADA' }[el.dataset.r];
    if (!await confirmBox('Liquidar seleção', `Marcar "${el.dataset.label}" como ${word} e liquidar as apostas nessa seleção?`, 'Liquidar')) return;
    const r = await api(A(`/events/${el.dataset.id}/special`), { method: 'POST', body: { code: el.dataset.code, result: el.dataset.r } });
    toast('Seleção liquidada', `${r.settledBets} aposta(s).`);
    load();
  },
  // Risk
  async 'risk-profile'(el) {
    const profiles = S.risk?.profiles || [];
    const v = await ask({ title: 'Perfil do jogador', text: 'O perfil multiplica a aposta máxima aceite para este jogador.', ok: 'Aplicar', fields: [
      { name: 'user', label: 'Jogador (nº de conta ou email)', value: el.dataset.user || '', required: true },
      { name: 'profile', label: 'Perfil', type: 'select', value: el.dataset.profile || 'normal', options: profiles.map((p) => [p.id, `${p.label} — aposta máx. ${money((S.risk.maxStake || 0) * p.factor)}`]) },
      { name: 'note', label: 'Nota (porquê)' },
    ] });
    if (!v) return;
    await api(A('/risk/users'), { method: 'POST', body: v });
    toast('Perfil atualizado');
    load();
  },
  async 'sanctions-refresh'() { await api(A('/risk/sanctions/refresh'), { method: 'POST', body: {} }); toast('Listas a atualizar', 'Pode demorar um minuto.'); load(); },
  async sanction(el) {
    const ok = el.dataset.d === 'confirmed';
    if (ok && !await confirmBox('Confirmar correspondência', 'A conta fica bloqueada.', 'Confirmar', true)) return;
    await api(A(`/risk/sanctions/${el.dataset.id}`), { method: 'POST', body: { decision: el.dataset.d } });
    toast(ok ? 'Conta bloqueada' : 'Marcado como falso positivo');
    load();
  },
  // Players
  'user-clear'() { S.userQ = ''; load(); },
  async 'user-balance'() {
    const u = S.userDetail.user;
    const v = await ask({ title: 'Ajustar saldo', text: `${u.name} · saldo atual ${money(u.balance)}`, ok: 'Confirmar', fields: [
      { name: 'op', label: 'Operação', type: 'select', value: 'add', options: [['add', 'Adicionar'], ['subtract', 'Retirar'], ['set', 'Definir o saldo']] },
      { name: 'amount', label: 'Valor (€)', type: 'number', step: '0.01', min: 0, required: true },
      { name: 'note', label: 'Nota (aparece no extrato)' },
    ] });
    if (!v) return;
    await api(A(`/users/${u.id}/balance`), { method: 'POST', body: v });
    toast('Saldo atualizado'); load();
  },
  async 'user-freebet'() {
    const u = S.userDetail.user;
    const v = await ask({ title: 'Atribuir free bet', text: u.name, ok: 'Atribuir', fields: [
      { name: 'amount', label: 'Valor (€)', type: 'number', step: '0.01', min: 0.01, required: true },
      { name: 'days', label: 'Válida durante (dias)', type: 'number', min: 1, value: 7, required: true },
      { name: 'note', label: 'Nota (opcional)' },
    ] });
    if (!v) return;
    await api(A(`/users/${u.id}/freebet`), { method: 'POST', body: { amount: v.amount, days: Number(v.days) || 7, note: v.note } });
    toast('Free bet atribuída'); load();
  },
  async 'user-ban'(el) {
    const u = S.userDetail.user;
    const banned = el.dataset.b === '1';
    if (!await confirmBox(banned ? `Banir ${u.name}?` : `Desbanir ${u.name}?`, banned ? 'A conta deixa de conseguir entrar no site.' : 'A conta volta a poder entrar.', banned ? 'Banir' : 'Desbanir', banned)) return;
    await api(A(`/users/${u.id}/ban`), { method: 'POST', body: { banned } });
    toast(banned ? 'Conta banida' : 'Conta desbanida'); load();
  },
  async 'kyc-doc'(el) {
    await api(A(`/kyc/${el.dataset.doc}`), { method: 'POST', body: { status: el.dataset.s } });
    toast(el.dataset.s === 'approved' ? 'Documento validado' : 'Documento rejeitado'); load();
  },
  async 'kyc-account'(el) {
    const ok = el.dataset.s === 'approved';
    if (!await confirmBox(ok ? 'Aprovar a identidade?' : 'Rejeitar a identidade?', ok ? 'Os levantamentos ficam desbloqueados.' : 'O jogador terá de enviar novos documentos.', ok ? 'Aprovar' : 'Rejeitar', !ok)) return;
    await api(A(`/users/${el.dataset.id}/kyc`), { method: 'POST', body: { status: el.dataset.s } });
    toast(ok ? 'Conta verificada' : 'Verificação rejeitada'); load();
  },
  async 'promo-block'(el) {
    const blocked = el.dataset.b === '1';
    let reason = '';
    if (blocked) {
      const v = await ask({ title: 'Bloquear promoções', text: 'As promoções ativas deste jogador são canceladas.', ok: 'Bloquear', danger: true, fields: [{ name: 'reason', label: 'Motivo', required: true, placeholder: 'Abuso promocional, conta duplicada…' }] });
      if (!v) return; reason = v.reason;
    }
    await api(A(`/users/${el.dataset.id}/promo-block`), { method: 'POST', body: { blocked, reason } });
    toast(blocked ? 'Promoções bloqueadas' : 'Promoções desbloqueadas'); load();
  },
  async 'bonus-cancel'(el) {
    const v = await ask({ title: 'Cancelar bónus', text: 'Só o saldo de bónus é removido.', ok: 'Cancelar bónus', danger: true, fields: [{ name: 'reason', label: 'Motivo', required: true }] });
    if (!v) return;
    await api(A(`/bonuses/${el.dataset.id}/cancel`), { method: 'POST', body: { reason: v.reason } });
    toast('Bónus cancelado'); load();
  },
  async 'freebet-cancel'(el) {
    if (!await confirmBox('Cancelar esta free bet?', '', 'Cancelar free bet', true)) return;
    await api(A(`/freebets/${el.dataset.id}/cancel`), { method: 'POST', body: {} });
    toast('Free bet cancelada'); load();
  },
  async 'fs-cancel'(el) {
    if (!await confirmBox('Remover estas free spins?', 'A atribuição termina; o que já ganhou é liquidado pela regra.', 'Remover', true)) return;
    await api(A(`/free-spins/${el.dataset.id}/cancel`), { method: 'POST', body: {} });
    toast('Free spins removidas'); load();
  },
  'user-spins'() { spinsModal(S.userDetail.user); },
  // Free spins catalogue
  'fsp-edit'(el) { fspEditor(el.dataset.id ? S.fsp.find((x) => String(x.id) === el.dataset.id) : null); },
  async 'fsp-status'(el) {
    const st = el.dataset.s;
    const label = { available: 'Disponibilizar', suspended: 'Suspender', ended: 'Terminar', cancelled: 'Cancelar' }[st];
    let reason = '';
    if (st !== 'available') {
      const v = await ask({ title: `${label} a promoção`, text: st === 'cancelled' ? 'As atribuições ativas terminam (os ganhos seguem a regra de cada uma).' : '', ok: label, danger: st === 'cancelled', fields: [{ name: 'reason', label: 'Motivo (fica no histórico)', required: true }] });
      if (!v) return; reason = v.reason;
    }
    await api(A(`/fs-promotions/${el.dataset.id}/status`), { method: 'POST', body: { status: st, reason } });
    toast('Promoção atualizada', label); load();
  },
  async 'fsp-grant'(el) {
    const v = await ask({ title: 'Atribuir Free Spins', text: 'Os jogadores recebem a promoção já, se cumprirem as condições.', ok: 'Atribuir', fields: [{ name: 'players', label: 'Jogadores (nº de conta ou email, separados por vírgula)', type: 'textarea', required: true }] });
    if (!v) return;
    const { results } = await api(A(`/fs-promotions/${el.dataset.id}/grant`), { method: 'POST', body: { players: v.players } });
    const ok = results.filter((r) => r.ok).length;
    const bad = results.filter((r) => !r.ok).map((r) => `${r.player}: ${r.reason}`);
    toast(ok ? `Atribuída a ${ok} jogador(es)` : 'Não atribuída', bad.join(' · '), !ok && bad.length);
    load();
  },
  async 'fsp-history'(el) {
    const { history } = await api(A(`/fs-promotions/${el.dataset.id}/history`));
    const box = openModal(`${modalHead('Histórico da promoção')}${history.length ? history.map((h) => `<div class="feed-item"><div class="grow"><b>${esc(h.action)}</b><small>${esc(h.admin || '')}${h.changes ? ` · ${esc(JSON.stringify(h.changes))}` : ''}</small></div><small class="muted">${esc(dt(h.at))}</small></div>`).join('') : empty('eye', 'Sem alterações')}`, { wide: true });
    box.querySelector('[data-close]').addEventListener('click', closeModal);
  },
  async 'wheel-reset'() {
    if (!await confirmBox('Repor o teste da sua conta?', 'Limpa o resultado desta semana e o que os seus testes geraram, para poder girar outra vez.', 'Repor')) return;
    await api(A('/casino-rewards/reset-test'), { method: 'POST', body: {} });
    toast('Teste reposto');
  },
  // Affiliates: manual assignment and costs
  'aff-choose'(el) {
    S.affPick = { id: Number(el.dataset.id), name: el.dataset.name };
    $('#affPicked').innerHTML = `<div class="notice blue">${ic('share')}<div>Afiliado escolhido: <b>${esc(el.dataset.name)}</b></div></div>`;
  },
  async 'aff-assign'() {
    if (!S.affPick) throw new Error('Procure e escolha primeiro o afiliado.');
    const userIds = $$('input[data-aff-player]:checked').map((x) => Number(x.value));
    if (!userIds.length) throw new Error('Escolha pelo menos um jogador sem afiliado.');
    const effectiveFrom = $('#affFrom')?.value;
    if (!await confirmBox(`Associar ${userIds.length} jogador(es) a ${S.affPick.name}?`, `Com efeitos desde ${effectiveFrom}. Não substitui associações que já existam.`, 'Associar')) return;
    const r = await api(A('/affiliates/manual-assign'), { method: 'POST', body: { affiliateUserId: S.affPick.id, userIds, effectiveFrom } });
    toast('Associação feita', `${r.count} jogador(es) no código ${r.affiliate.code}.`);
    S.affPick = null; load();
  },
  async 'aff-cost'(el) {
    const v = await ask({ title: 'Registar custo do afiliado', text: `Mês ${el.dataset.period}. O custo é descontado antes da comissão.`, ok: 'Registar', fields: [
      { name: 'cost', label: 'Custo (€)', type: 'number', step: '0.01', min: 0, required: true }, { name: 'reason', label: 'Justificação / referência', required: true, minlength: 5 }] });
    if (!v) return;
    await api(A('/affiliates/revshare/cost'), { method: 'POST', body: { affiliateUserId: Number(el.dataset.id), period: el.dataset.period, cost: Number(String(v.cost).replace(',', '.')), reason: v.reason } });
    toast('Custo registado', 'A simulação foi recalculada.');
    $('#affPeriod').value = el.dataset.period;
    await ACTS['aff-sim']();
  },
  // Withdrawals
  async wd(el) {
    const v = el.dataset.v;
    const q = { approve: S.revolutOn ? ['Aprovar e pagar?', 'O pagamento é enviado pela Revolut para o IBAN do jogador.'] : ['Aprovar o levantamento?', 'Confirme que a transferência já foi feita.'],
      manual: ['Marcar como pago à mão?', 'Confirme que a transferência foi feita fora da Revolut.'], reject: ['Rejeitar o levantamento?', 'O valor volta ao saldo do jogador.'], pay: ['Pagar pela Revolut?', 'O pagamento é enviado agora.'] }[v];
    if (!await confirmBox(q[0], q[1], v === 'reject' ? 'Rejeitar' : 'Confirmar', v === 'reject')) return;
    const r = await api(A(`/withdrawals/${el.dataset.id}/${v === 'manual' ? 'approve' : v}`), { method: 'POST', body: v === 'manual' ? { manual: true } : {} });
    toast(v === 'reject' ? 'Levantamento rejeitado' : r.payout === 'paid' ? 'Pago pela Revolut' : r.payout ? 'Enviado para a Revolut' : 'Levantamento aprovado');
    load();
  },
  // Promotions
  'camp-edit'(el) { campEditor(el.dataset.camp); },
  // Campaigns
  async 'cp-test'(el) {
    const form = el.closest('form');
    await api(A('/campaigns/test'), { method: 'POST', body: cpBody(form) });
    toast('Teste enviado', form.channel.value === 'email' ? `Veja a caixa de ${S.user.email}.` : 'Veja o seu telemóvel.');
  },
  // Affiliates
  async 'aff-wd'(el) {
    const allowed = el.dataset.allowed === '1';
    const v = await ask({ title: allowed ? 'Liberar levantamentos do afiliado' : 'Bloquear levantamentos do afiliado', ok: allowed ? 'Liberar' : 'Bloquear', danger: !allowed, fields: [{ name: 'reason', label: 'Motivo (fica na auditoria)', required: true }] });
    if (!v) return;
    await api(A(`/affiliates/${el.dataset.id}/withdrawals`), { method: 'POST', body: { allowed, reason: v.reason } });
    toast(allowed ? 'Levantamentos liberados' : 'Levantamentos bloqueados'); load();
  },
  async 'aff-status'(el) {
    const s = el.dataset.s;
    const v = await ask({ title: s === 'active' ? 'Reativar afiliado' : s === 'suspended' ? 'Suspender afiliado' : 'Bloquear afiliado', ok: 'Confirmar', danger: s !== 'active', fields: [{ name: 'reason', label: 'Motivo (fica na auditoria)', required: true }] });
    if (!v) return;
    await api(A(`/affiliates/${el.dataset.id}/status`), { method: 'POST', body: { status: s, reason: v.reason } });
    toast('Afiliado atualizado'); load();
  },
  async 'aff-ngr'(el) {
    const v = await ask({ title: 'Passar para o modelo NGR', text: '20% do depósito perdido pelos jogadores.', ok: 'Passar', fields: [{ name: 'reason', label: 'Motivo (fica na auditoria)', required: true }] });
    if (!v) return;
    await api(A(`/affiliates/${el.dataset.id}/model`), { method: 'POST', body: { model: 'revshare', reason: v.reason } });
    toast('Afiliado passou para o NGR'); load();
  },
  async 'aff-remove'(el) {
    const v = await ask({ title: 'Remover do programa de afiliados?', text: 'Deixa de ganhar comissão e de convidar. O histórico fica guardado.', ok: 'Remover', danger: true, fields: [{ name: 'reason', label: 'Motivo (fica na auditoria)', required: true }] });
    if (!v) return;
    await api(A(`/affiliates/${el.dataset.id}/unenroll`), { method: 'POST', body: { reason: v.reason } });
    toast('Afiliado removido'); load();
  },
  async 'aff-enroll'(el) {
    const v = await ask({ title: `Tornar afiliado: ${el.dataset.name}`, text: 'Revenue Share · 20% do depósito perdido.', ok: 'Inscrever', fields: [{ name: 'reason', label: 'Motivo (fica na auditoria)', required: true }] });
    if (!v) return;
    const r = await api(A(`/affiliates/${el.dataset.id}/enroll`), { method: 'POST', body: { model: 'revshare', reason: v.reason } });
    if (r.link) { try { await navigator.clipboard.writeText(r.link); } catch { /* shown below */ } }
    toast('Afiliado criado', r.link ? `Link copiado: ${r.link}` : '');
    S.tab.aff = 'list'; load();
  },
  async 'aff-sim'() {
    const period = $('#affPeriod')?.value;
    const rep = await api(A('/affiliates/revshare/simulate'), { method: 'POST', body: { period } });
    $('#affSim').innerHTML = `<div class="notice blue">${ic('coins')}<div>Simulação de ${esc(rep.period)}: <b>${money(rep.totals.commission)}</b> em comissões. Nada foi pago.${rep.costsWarning ? `<br>${esc(rep.costsWarning)}` : ''}</div></div>
      ${rep.rows.length ? `<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>Afiliado</th><th class="num">Depósito perdido</th><th class="num">Custos</th><th class="num">Comissão</th><th></th></tr></thead><tbody>
        ${rep.rows.map((x) => `<tr><td data-l="Afiliado">${esc(x.name)} <small class="muted">${esc(x.code)}</small></td><td class="num" data-l="Depósito perdido">${money(x.amounts.ggr)}</td><td class="num" data-l="Custos">${money(x.amounts.costs)}</td><td class="num" data-l="Comissão"><b>${money(x.amounts.commission)}</b></td>
          <td><button class="btn sm ghost" data-act="aff-cost" data-id="${x.affiliateUserId}" data-period="${esc(rep.period)}">Registar custo</button></td></tr>`).join('')}
      </tbody></table></div>` : ''}`;
  },
  async 'aff-close'() {
    const period = $('#affPeriod')?.value;
    if (!await confirmBox(`Fechar o mês ${period}?`, 'As comissões ficam calculadas e à espera de aprovação.', 'Fechar o mês', true)) return;
    await api(A('/affiliates/revshare/close'), { method: 'POST', body: { period } });
    toast('Mês fechado'); load();
  },
  async 'aff-approve'(el) {
    const v = await ask({ title: 'Aprovar o período', text: 'O pagamento continua a ser um passo à parte.', ok: 'Aprovar', fields: [{ name: 'reason', label: 'Justificação', required: true, minlength: 5 }] });
    if (!v) return;
    await api(A(`/affiliates/revshare/${el.dataset.id}/approve`), { method: 'POST', body: { reason: v.reason } });
    toast('Período aprovado'); load();
  },
  async 'aff-pay'(el) {
    if (!await confirmBox('Pagar esta comissão?', 'O valor é creditado na carteira do afiliado.', 'Pagar')) return;
    await api(A(`/affiliates/revshare/${el.dataset.id}/pay`), { method: 'POST', body: {} });
    toast('Comissão paga'); load();
  },
  // Instagram · AI studio
  'studio-new'() { S.studioChat = null; load(); },
  'studio-open'(el) { S.studioChat = Number(el.dataset.id); load(); },
  'studio-example'(el) { const t = $('.studio-input textarea'); if (t) { t.value = el.dataset.text; t.focus(); } },
  async 'studio-approval'(el) {
    const r = await api(A(`/ig-content/studio/messages/${el.dataset.id}/approval`), { method: 'POST', body: {} });
    toast('Enviada para aprovação', `Está em "Para aprovar" (#${r.postId}).`); load();
  },
  async 'studio-delete'(el) {
    if (!await confirmBox('Apagar esta conversa?', 'As imagens que já estão na fila de aprovação continuam lá.', 'Apagar', true)) return;
    await api(A(`/ig-content/studio/${el.dataset.id}/delete`), { method: 'POST', body: {} });
    S.studioChat = undefined; load();
  },
  // Instagram
  async 'ig-run'() {
    await api(A('/ig-content/run'), { method: 'POST', body: {} });
    toast('Análise iniciada', 'A OpenAI analisa os jogos e gera as imagens (1–2 min). O resultado aparece em "Para aprovar" e em "Análises e registo".');
    load();
  },
  async 'ig-run-retry'(el) {
    await api(A(`/ig-content/runs/${el.dataset.id}/retry`), { method: 'POST', body: {} });
    toast('Análise repetida', 'A correr em segundo plano; a página atualiza-se sozinha.');
    S.tab.ig = 'analises'; load();
  },
  async 'ig-approve'(el) {
    if (!await confirmBox('Aprovar e publicar no Instagram?', 'Antes de publicar, as odds e a hora do jogo são verificadas outra vez.', 'Publicar')) return;
    toast('A publicar…', 'A Meta pode demorar alguns segundos a confirmar.');
    const r = await api(A(`/ig-content/posts/${el.dataset.id}/approve`), { method: 'POST', body: {} });
    const p = r.post || {};
    if (p.status === 'published') toast('Publicada no Instagram', p.error || 'A Meta confirmou a publicação.');
    else if (p.status === 'stale') toast('Não publicada: desatualizada', p.error || '', true);
    else toast('A publicação falhou', p.error || '', true);
    load();
  },
  async 'ig-retry'(el) {
    const r = await api(A(`/ig-content/posts/${el.dataset.id}/retry`), { method: 'POST', body: {} });
    const p = r.post || {};
    toast(p.status === 'published' ? 'Publicada no Instagram' : 'Ainda não publicada', p.error || '', p.status !== 'published');
    load();
  },
  async 'ig-reject'(el) {
    const v = await ask({ title: 'Rejeitar esta publicação?', text: 'Não é publicada. O jogo fica livre para uma próxima análise.', fields: [{ name: 'reason', label: 'Motivo (opcional)' }], ok: 'Rejeitar', danger: true });
    if (!v) return;
    await api(A(`/ig-content/posts/${el.dataset.id}/reject`), { method: 'POST', body: { reason: v.reason } });
    toast('Rejeitada'); load();
  },
  async 'ig-edit'(el) {
    const cur = el.closest('.ig-post')?.querySelector('.ig-caption')?.textContent || '';
    const v = await ask({ title: 'Editar legenda', text: 'As odds e a hora só podem ser as do jogo; o 18+ é obrigatório.', fields: [{ name: 'caption', label: 'Legenda', type: 'textarea', value: cur }], ok: 'Guardar' });
    if (!v) return;
    await api(A(`/ig-content/posts/${el.dataset.id}/caption`), { method: 'POST', body: { caption: v.caption } });
    toast('Legenda guardada'); load();
  },
  async 'ig-redo'(el) {
    const style = el.dataset.style || null;
    toast(style === 'crests' ? 'A refazer só com os emblemas…' : 'A gerar outra vez…', 'Novo cartaz e nova legenda com as odds de agora (pode demorar 1–2 min).');
    await api(A(`/ig-content/posts/${el.dataset.id}/redo`), { method: 'POST', body: style ? { style } : {} });
    toast('Refeita', 'Está no separador "Para aprovar".'); S.tab.ig = 'fila'; load();
  },
  // Telegram
  async 'tg-promote'() {
    const r = await api(A('/telegram/promote'), { method: 'POST', body: {} });
    if (r.action === 'posted') toast(r.status === 'sent' ? 'Jogo publicado' : 'Falhou', r.error || '', r.status !== 'sent');
    else toast('Nada publicado', TG_REASON[r.reason] || r.reason);
    load();
  },
  async 'tg-ticket'() {
    const r = await api(A('/telegram/tickets/post'), { method: 'POST', body: {} });
    if (r.action === 'posted') toast(r.status === 'sent' ? 'Bilhete publicado' : 'Falhou', r.error || '', r.status !== 'sent');
    else toast('Nada publicado', TG_REASON[r.reason] || r.reason);
    load();
  },
};

document.addEventListener('click', async (e) => {
  const goEl = e.target.closest('[data-go]');
  if (goEl && !e.target.closest('button[data-act], a[href], select, input')) {
    if (goEl.dataset.settab) { const [k, v] = goEl.dataset.settab.split(':'); S.tab[k] = v; }
    if (goEl.dataset.go === 'utilizadores' && !goEl.dataset.arg) S.tab.user = undefined;
    e.preventDefault();
    const target = `#/${goEl.dataset.go}${goEl.dataset.arg ? `/${goEl.dataset.arg}` : ''}`;
    if (location.hash === target) load(); else location.hash = target;
    return;
  }
  const tabEl = e.target.closest('[data-tab]');
  if (tabEl) { const [k, v] = tabEl.dataset.tab.split(':'); S.tab[k] = v; load(); return; }
  const actEl = e.target.closest('[data-act]');
  if (!actEl) return;
  e.preventDefault();
  const fn = ACTS[actEl.dataset.act];
  if (fn) await withBtn(actEl.tagName === 'BUTTON' ? actEl : null, () => fn(actEl));
});

// Quick filter boxes: hide the rows / cards that do not contain the text.
document.addEventListener('input', (e) => {
  const sel = e.target.dataset?.filter;
  if (sel) {
    const q = e.target.value.trim().toLowerCase();
    for (const el of $$(sel, $('#content'))) el.classList.toggle('hidden', !!q && !el.textContent.toLowerCase().includes(q));
    return;
  }
  if (e.target.closest('#cpForm') && e.target.dataset.cp !== undefined) cpRefresh();
});
document.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.closest('#cpForm')) {
    if (t.dataset.cpTpl !== undefined && t.value) {
      const [subject, body, cta] = CP_TEMPLATES[t.value];
      const form = $('#cpForm');
      form.subject.value = subject; form.body.value = body; form.ctaText.value = cta;
    }
    cpRefresh();
    return;
  }
  if (t.dataset.campToggle) {
    const camp = t.dataset.campToggle;
    try {
      await api(A('/promotions/config'), { method: 'PUT', body: { [camp]: { active: t.checked } } });
      toast(`${CAMPAIGNS[camp].name} ${t.checked ? 'ligada' : 'desligada'}`);
    } catch (err) { t.checked = !t.checked; fail(err); }
    return;
  }
  if (t.dataset.tgAuto !== undefined) {
    try { await api(A('/telegram/auto'), { method: 'POST', body: { on: t.checked } }); toast(t.checked ? 'Publicação automática ligada' : 'Publicação automática desligada'); } catch (err) { t.checked = !t.checked; fail(err); }
  }
});

// ---------- forms ----------
const FORMS = {
  async login(form) {
    const d = Object.fromEntries(new FormData(form).entries());
    try {
      const { user } = await api('/api/auth/login', { method: 'POST', body: { email: d.email, password: d.password, code: d.code } });
      if (user.role !== 'admin') {
        await api('/api/auth/logout', { method: 'POST', body: {} }).catch(() => {});
        throw new Error('Esta conta não tem acesso ao painel.');
      }
      const me = await api('/api/me').catch(() => ({ user: null }));
      if (!me.user) throw new Error('O navegador não guardou a sessão. Ative os cookies para este site e tente de novo.');
      start(me.user);
    } catch (err) {
      $('#app').innerHTML = loginView(err.data?.need2fa && !d.code ? '' : err.message, !!err.data?.need2fa || !!d.code, d);
      $('#app input[name=code]')?.focus();
    }
  },
  async 'totp-enable'(form) {
    const code = new FormData(form).get('code');
    await api(A('/2fa/enable'), { method: 'POST', body: { code } });
    S.totp = null;
    toast('Verificação em dois passos ativa');
    start(S.user);
  },
  async 'user-search'(form) { S.userQ = String(new FormData(form).get('q') || '').trim(); load(); },
  async 'settle-event'(form, submitter) {
    const id = form.dataset.id;
    const d = Object.fromEntries(new FormData(form).entries());
    if (submitter?.dataset.op === 'void') {
      if (!await confirmBox('Anular as apostas deste jogo?', 'Os montantes apostados são devolvidos.', 'Anular', true)) return;
      const r = await api(A(`/events/${id}/cancel`), { method: 'POST', body: { reason: d.reason || undefined } });
      toast('Jogo anulado', `${r.settledBets} aposta(s).`);
    } else {
      if (d.homeScore === '' || d.awayScore === '') throw new Error('Preencha o resultado final.');
      if (!await confirmBox(`Resultado final ${d.homeScore}-${d.awayScore}?`, 'As apostas são liquidadas e pagas de imediato.', 'Liquidar')) return;
      const r = await api(A(`/events/${id}/result`), { method: 'POST', body: { homeScore: Number(d.homeScore), awayScore: Number(d.awayScore) } });
      toast('Jogo liquidado', `${r.settledBets} aposta(s).`);
    }
    load();
  },
  async 'risk-config'(form) {
    const d = Object.fromEntries(new FormData(form).entries());
    await api(A('/risk/config'), { method: 'PUT', body: { ...d, enabled: form.enabled.checked } });
    toast('Limites guardados'); load();
  },
  async 'promo-general'(form) {
    const methods = $$('input[name=methods]:checked', form).map((x) => x.value);
    await api(A('/promotions/config'), { method: 'PUT', body: { general: { requireKyc: form.requireKyc.checked, methods } } });
    toast('Regras gerais guardadas'); load();
  },
  async 'camp-save'(form) {
    const camp = form.dataset.camp;
    const body = {};
    for (const el of form.elements) {
      if (!el.name) continue;
      const type = (PROMO_FIELDS[camp].find(([k]) => k === el.name) || [])[2];
      if (el.type === 'checkbox') body[el.name] = el.checked;
      else if (el.type === 'datetime-local') body[el.name] = el.value ? new Date(el.value).toISOString() : null;
      else if (el.tagName === 'SELECT' && el.name !== 'spinValue') body[el.name] = el.value;
      else if (type === 'tiers' || type === 'games') body[el.name] = el.value;
      else body[el.name] = el.value === '' ? null : Number(el.value);
    }
    await api(A('/promotions/config'), { method: 'PUT', body: { [camp]: body } });
    closeModal(); toast('Regras guardadas', CAMPAIGNS[camp].name); load();
  },
  async campaign(form) {
    const n = Number(form.dataset.count || 0);
    if (!n) throw new Error('Ninguém deste público aceitou promoções por este canal.');
    if (!await confirmBox(`Enviar a ${int(n)} jogador(es)?`, 'Depois de enviada, a campanha não pode ser anulada.', 'Enviar')) return;
    const r = await api(A('/campaigns'), { method: 'POST', body: cpBody(form) });
    toast('Campanha a ser enviada', `${r.total} destinatário(s).`);
    S.tab.cp = 'sent'; load();
  },
  async 'aff-search'(form) { S.affQ = String(new FormData(form).get('q') || ''); load(); },
  async cashout(form) {
    const d = Object.fromEntries(new FormData(form).entries());
    const body = { enabled: form.enabled.checked, prematch: form.prematch.checked, live: form.live.checked };
    for (const k of ['factor', 'minAgeSeconds', 'liveDelaySeconds', 'goalLockSeconds', 'minValue', 'maxValue', 'liveFactor', 'liveMinAgeSeconds', 'lateLockPct', 'liveMaxPct']) body[k] = d[k] === '' ? null : Number(d[k]);
    await api(A('/cashout'), { method: 'PUT', body });
    toast('Regras do cash out guardadas'); load();
  },
  async races(form) {
    await api(A('/races'), { method: 'PUT', body: { races: { daily: form.daily.value, weekly: form.weekly.value, monthly: form.monthly.value }, vip: { casinoEdge: form.casinoEdge.value, sportsEdge: form.sportsEdge.value } } });
    toast('Corridas e VIP guardados'); load();
  },
  async wheel(form) {
    let prizes;
    try { prizes = JSON.parse(form.prizes.value); } catch { throw new Error('O JSON dos prémios não é válido.'); }
    await api(A('/casino-rewards/config'), { method: 'PUT', body: { wheel: { active: form.active.checked, prizes }, testOnly: form.testOnly.checked, weekdaysOnly: form.weekdaysOnly.checked } });
    toast('Giro da sorte guardado'); load();
  },
  async 'fsp-save'(form) {
    const d = Object.fromEntries(new FormData(form).entries());
    const iso = (v) => (v ? new Date(v).toISOString() : null);
    const wagering = d['conv.type'] === 'wagering';
    const body = {
      name: d.name, description: d.description, terms: d.terms, spins: Number(d.spins), spinValue: Number(d.spinValue), validityDays: Number(d.validityDays),
      startsAt: iso(d.startsAt), endsAt: iso(d.endsAt), maxUses: d.maxUses === '' ? null : Number(d.maxUses), maxPerUser: Number(d.maxPerUser) || 1,
      games: String(d.games || '').split(/[\s,;]+/).map(Number).filter(Boolean),
      eligibility: { kyc: form['elig.kyc'].checked, newOnly: form['elig.newOnly'].checked, minDeposits: Number(d['elig.minDeposits']) || 0, autoDeposit: form['elig.autoDeposit'].checked, autoDepositMin: Number(d['elig.autoDepositMin']) || 0 },
      conversion: wagering ? { type: 'wagering', multiplier: Number(d['conv.multiplier']), days: Number(d['conv.days']), games: d['conv.games'], maxCount: d['conv.maxCount'] === '' ? null : Number(d['conv.maxCount']), approved: form['conv.approved'].checked } : { type: 'none' },
    };
    const id = form.dataset.id;
    if (id) await api(A(`/fs-promotions/${id}`), { method: 'PUT', body });
    else await api(A('/fs-promotions'), { method: 'POST', body });
    closeModal(); toast(id ? 'Promoção alterada' : 'Promoção criada em rascunho'); load();
  },
  async spins(form) {
    const d = Object.fromEntries(new FormData(form).entries());
    if (!S.spinGames.length) throw new Error('Escolha pelo menos um jogo.');
    const r = await api(A(`/users/${form.dataset.id}/free-spins`), { method: 'POST', body: { spins: Number(d.spins), spinValue: d.spinValue, days: Number(d.days) || 7, note: d.note, games: S.spinGames.map((g) => g.id) } });
    closeModal(); toast('Free spins atribuídas', `${r.freeSpins.spins} rodadas.`); load();
  },
  async 'aff-pick'(form) {
    const q = String(new FormData(form).get('q') || '').trim();
    const r = await api(A(`/affiliates/manual-users?q=${encodeURIComponent(q)}`));
    const affs = r.users.filter((u) => u.enrolled);
    $('#affPicked').innerHTML = affs.length ? `<div class="tbl-wrap"><table class="tbl cards"><tbody>${affs.map((u) => `<tr><td class="who" data-l="Afiliado"><b>${esc(u.name)}</b><small>${esc(u.email)} · ${esc(u.affiliateCode || '')}</small></td><td><button class="btn sm primary" type="button" data-act="aff-choose" data-id="${u.id}" data-name="${esc(u.name)}">Escolher</button></td></tr>`).join('')}</tbody></table></div>`
      : empty('share', 'Nenhum afiliado encontrado');
  },
  async 'aff-players'(form) {
    const q = String(new FormData(form).get('q') || '').trim();
    const r = await api(A(`/affiliates/manual-users?q=${encodeURIComponent(q)}`));
    $('#affPlayers').innerHTML = r.users.length ? `<div class="tbl-wrap"><table class="tbl cards"><tbody>${r.users.map((u) => `<tr><td>${u.assignedAffiliate ? '' : `<input type="checkbox" data-aff-player value="${u.id}" aria-label="Escolher">`}</td><td class="who" data-l="Jogador"><b>${esc(u.name)}</b><small>#${u.id} · ${esc(u.email)}</small></td>
        <td data-l="Afiliado">${u.assignedAffiliate ? `<span class="pill plain">Já de ${esc(u.assignedAffiliate.name)}</span>` : '<span class="muted small">sem afiliado</span>'}</td></tr>`).join('')}</tbody></table></div>`
      : empty('users', 'Nenhum jogador encontrado');
  },
  async 'aff-find'(form) {
    const q = String(new FormData(form).get('q') || '').trim();
    const r = await api(A(`/affiliates/manual-users?q=${encodeURIComponent(q)}`));
    $('#affFound').innerHTML = r.users.length ? `<div class="tbl-wrap"><table class="tbl cards"><tbody>${r.users.map((u) => `<tr><td class="who" data-l="Jogador"><b>${esc(u.name)}</b><small>#${u.id} · ${esc(u.email)}</small></td>
        <td>${u.enrolled ? '<span class="pill green">Já é afiliado</span>' : `<button class="btn sm primary" data-act="aff-enroll" data-id="${u.id}" data-name="${esc(u.name)}">Inscrever</button>`}</td></tr>`).join('')}</tbody></table></div>`
      : empty('users', 'Nenhum jogador encontrado');
  },
  'ai-send'(form) {
    const t = form.text.value; form.text.value = '';
    aiAsk(t);
  },
  async 'studio-send'(form) {
    const text = String(new FormData(form).get('text') || '').trim();
    if (!text) return;
    const r = await api(A('/ig-content/studio/send'), { method: 'POST', body: { chatId: S.studioChat || null, text } });
    S.studioChat = r.chatId; load();
  },
  async 'ig-config'(form) {
    const d = Object.fromEntries(new FormData(form).entries());
    if (d.mode === 'auto' && !await confirmBox('Ligar a publicação AUTOMÁTICA?', 'As publicações passam a sair sem aprovação de ninguém (com as mesmas verificações de odds e horários).', 'Ligar')) return;
    await api(A('/ig-content/config'), { method: 'POST', body: {
      enabled: form.enabled.checked, mode: d.mode, times: String(d.times || '').split(/[,;\s]+/).filter(Boolean),
      postsPerRun: d.postsPerRun, hoursAhead: d.hoursAhead, minLeadMinutes: d.minLeadMinutes, maxAgeHours: d.maxAgeHours, model: d.model,
      format: d.format, imageModel: d.imageModel, aiArt: form.aiArt.checked, design: d.design,
      imageQuality: d.imageQuality, posterStyle: d.posterStyle, maxImagesPerDay: d.maxImagesPerDay, maxTextPerDay: d.maxTextPerDay,
      sports: [...form.querySelectorAll('input[name="sport"]:checked')].map((x) => x.value),
    } });
    toast('Configuração guardada'); load();
  },
  async 'tg-tickets'(form) {
    const d = Object.fromEntries(new FormData(form).entries());
    await api(A('/telegram/tickets/config'), { method: 'POST', body: { on: form.on.checked, times: d.times, legs: d.legs, minOdds: d.minOdds, maxOdds: d.maxOdds, stake: d.stake, hours: d.hours } });
    toast('Bilhetes guardados'); load();
  },
  async 'tg-post'(form) {
    const d = Object.fromEntries(new FormData(form).entries());
    if (!await confirmBox('Publicar no canal?', d.title, 'Publicar')) return;
    await api(A('/telegram/posts'), { method: 'POST', body: d });
    toast('Publicado no Telegram'); load();
  },
};
document.addEventListener('submit', async (e) => {
  const form = e.target.closest('form[data-form]');
  if (!form) return;
  e.preventDefault();
  const fn = FORMS[form.dataset.form];
  if (!fn) return;
  const btn = e.submitter || form.querySelector('button:not([type=button])');
  if (btn) btn.disabled = true;
  try { await fn(form, e.submitter); } catch (err) { fail(err); } finally { if (btn?.isConnected) btn.disabled = false; }
});

// ---------- start ----------
function start(user) {
  S.user = user;
  shell();
  route();
  clearInterval(S.timer);
  S.timer = setInterval(pollBadges, 30_000);
  pollBadges();
}
async function init() {
  const me = await api('/api/me').catch(() => ({ user: null }));
  if (me.user?.role === 'admin') start(me.user);
  else $('#app').innerHTML = loginView();
}
init();
