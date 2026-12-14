import { createPaint } from './skin-paint.js';
import { createCourt3D } from '../court3d.js';
// Bet62 administration — a separate page at /admin with its own login. Talks to /api/admin/*.

const SPORT_META = {
  futebol: { name: 'Futebol', icon: '⚽' }, basquetebol: { name: 'Basquetebol', icon: '🏀' }, tenis: { name: 'Ténis', icon: '🎾' },
  hoquei: { name: 'Hóquei no Gelo', icon: '🏒' }, dardos: { name: 'Dardos', icon: '🎯' },
  voleibol: { name: 'Voleibol', icon: '🏐' }, andebol: { name: 'Andebol', icon: '🤾' },
  futsal: { name: 'Futsal', icon: '⚽' }, tenismesa: { name: 'Ténis de mesa', icon: '🏓' }, badminton: { name: 'Badminton', icon: '🏸' },
  futamericano: { name: 'Futebol Americano', icon: '🏈' }, basebol: { name: 'Basebol', icon: '⚾' }, raguebi: { name: 'Râguebi', icon: '🏉' },
  criquete: { name: 'Críquete', icon: '🏏' }, boxe: { name: 'Boxe', icon: '🥊' }, mma: { name: 'MMA', icon: '🥋' },
  golfe: { name: 'Golfe', icon: '⛳' }, aussierules: { name: 'Futebol Australiano', icon: '🦘' }, ciclismo: { name: 'Ciclismo', icon: '🚴' },
  snooker: { name: 'Snooker', icon: '🎱' }, hoqueicampo: { name: 'Hóquei em Campo', icon: '🏑' }, polo: { name: 'Polo Aquático', icon: '🤽' },
  squash: { name: 'Squash', icon: '🎾' }, lacrosse: { name: 'Lacrosse', icon: '🥍' }, formula1: { name: 'Fórmula 1', icon: '🏎️' },
  motogp: { name: 'MotoGP', icon: '🏍️' }, bowling: { name: 'Bowling', icon: '🎳' }, rugbyunion: { name: 'Rugby Union', icon: '🏉' },
  floorball: { name: 'Floorball', icon: '🏑' },
};
const CODE_LABEL = { 1: 'Casa', X: 'Empate', 2: 'Fora' };
const STATUS_LABEL = {
  open: 'Em aberto', won: 'Ganha', lost: 'Perdida', void: 'Anulada', cashout: 'Cash out', pending: 'Pendente', approved: 'Aprovado',
  rejected: 'Rejeitado', scheduled: 'Agendado', live: 'Ao vivo', finished: 'Terminado', cancelled: 'Cancelado',
};

const ADMIN_ICON_PATHS = {
  dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  scale: '<path d="M12 3v18M5 7h14M7 7l-4 8h8L7 7zm10 0-4 8h8l-4-8zM8 21h8"/>',
  ticket: '<path d="M3 8a2 2 0 0 0 0 4v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4a2 2 0 0 1 0-4V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v2z"/><path d="M13 5v2m0 4v2m0 4v2"/>',
  wallet: '<rect x="3" y="6" width="18" height="15" rx="2"/><path d="M3 10h18M16 15h2M7 6V4a1 1 0 0 1 1-1h10"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  gift: '<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18M12 8c-1.6-3.8-5.5-4-5.5-1.5S9.8 8 12 8zm0 0c1.6-3.8 5.5-4 5.5-1.5S14.2 8 12 8z"/>',
  affiliate: '<circle cx="6" cy="12" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="m8.7 10.6 6.5-3.2m-6.5 6 6.5 3.2"/>',
  megaphone: '<path d="m3 11 18-5v12L3 13v-2z"/><path d="M11.6 15.4 13 21H8l-2-7.2M3 11v2"/>',
  plus: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8m-4-4h8"/>',
  radio: '<path d="M4 8.5A11 11 0 0 1 20 8.5M7 11.5a7 7 0 0 1 10 0M10 14.5a3 3 0 0 1 4 0"/><circle cx="12" cy="18" r="1" fill="currentColor" stroke="none"/>',
  casino: '<path d="M4 4h16v16H4z"/><circle cx="8" cy="8" r="1" fill="currentColor" stroke="none"/><circle cx="16" cy="8" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="8" cy="16" r="1" fill="currentColor" stroke="none"/><circle cx="16" cy="16" r="1" fill="currentColor" stroke="none"/>',
  catalog: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M4 5.5v13A2.5 2.5 0 0 1 6.5 16H20M8 7h8m-8 4h8"/>',
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1z"/>',
  logout: '<path d="M10 17l5-5-5-5m5 5H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9A7 7 0 0 1 17 6.4L20 12M4 12l3 5.6A7 7 0 0 0 18.4 15"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  shield: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z"/><path d="m9 12 2 2 4-4"/>',
  warning: '<path d="m10.3 3.9-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3.1l-8-14a2 2 0 0 0-3.4 0z"/><path d="M12 9v4m0 4h.01"/>',
  coins: '<circle cx="8" cy="8" r="5"/><path d="M12.5 4.5A5 5 0 1 1 10 13M8 6v4m-2-2h4M16 16v4m-2-2h4"/>',
  chart: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-5 5"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
};
const adminIcon = (name, size = 18) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ADMIN_ICON_PATHS[name] || ADMIN_ICON_PATHS.dashboard}</svg>`;

// The panel's 22 pages, grouped by what the operator is doing (7 groups instead of the old
// "Operações / Avançado" split, which put unrelated things together). Order here is the sidebar order.
const TABS = [
  { id: 'painel', label: 'Painel', icon: 'dashboard', section: 'Geral' },
  { id: 'equipa', label: 'Equipa e acessos', icon: 'shield', section: 'Geral' },

  // Sportsbook: the day-to-day of the betting side.
  { id: 'eventos', label: 'Eventos', icon: 'calendar', section: 'Apostas' },
  { id: 'novo', label: 'Novo evento', icon: 'plus', section: 'Apostas' },
  { id: 'apostas', label: 'Apostas', icon: 'ticket', section: 'Apostas' },
  { id: 'liquidacao', label: 'Liquidação', icon: 'scale', section: 'Apostas' },
  { id: 'risco', label: 'Risco', icon: 'warning', section: 'Apostas' },
  { id: 'mercados', label: 'Mercados', icon: 'catalog', section: 'Apostas' },
  { id: 'ligas', label: 'Ligas', icon: 'catalog', section: 'Apostas' },

  // Whoever signs up and plays.
  { id: 'utilizadores', label: 'Utilizadores', icon: 'users', section: 'Jogadores' },

  // Money going out.
  { id: 'levantamentos', label: 'Levantamentos', icon: 'wallet', section: 'Finanças' },

  // Promotions, bonuses, partners and channels.
  { id: 'promocoes', label: 'Promoções', icon: 'gift', section: 'Marketing' },
  { id: 'campanhas', label: 'Campanhas', icon: 'megaphone', section: 'Marketing' },
  { id: 'afiliados', label: 'Afiliados', icon: 'affiliate', section: 'Marketing' },
  { id: 'telegram', label: 'Telegram', icon: 'megaphone', section: 'Marketing' },

  // Everything that shapes the casino lobby.
  { id: 'casino', label: 'Casino', icon: 'casino', section: 'Casino' },
  { id: 'peliculas', label: 'Películas', icon: 'casino', section: 'Casino' },
  { id: 'banners', label: 'Banners do casino', icon: 'megaphone', section: 'Casino' },
  { id: 'colecoes', label: 'Coleções do casino', icon: 'casino', section: 'Casino' },
  { id: 'destaques', label: 'Destaques do casino', icon: 'megaphone', section: 'Casino' },

  { id: 'auditoria', label: 'Auditoria', icon: 'shield', section: 'Jogadores' },

  // Live data providers and engines.
  { id: 'feed', label: 'Dados ao vivo', icon: 'radio', section: 'Integrações' },
  { id: 'sportscore', label: 'SportScore', icon: 'radio', section: 'Integrações' },
  { id: 'thesports', label: 'TheSports ao vivo', icon: 'radio', section: 'Integrações' },
];
const MOBILE_TABS = ['painel', 'eventos', 'apostas', 'levantamentos'];

const state = { user: null, config: null, tab: 'painel', stats: null, userDetail: null, alerts: { ready: false, seen: new Set(), list: [], unread: 0, wh: 'online', timer: null } };

// ---------- utilities ----------

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(Number(n) || 0);
const fmtOdds = (n) => Number(n).toFixed(2);
const fmtDateTime = (iso) => (iso ? new Date(iso).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' }) : '—');
function toLocalInput(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const formData = (form) => Object.fromEntries(new FormData(form).entries());

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method, credentials: 'same-origin',
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const raw = await res.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { /* non-JSON response, e.g. proxy error page */ }
  if (!res.ok) {
    const detail = data?.error || (raw ? raw.replace(/\s+/g, ' ').slice(0, 700) : '');
    const err = new Error(detail ? `HTTP ${res.status}: ${detail}` : `HTTP ${res.status} sem detalhe do servidor.`);
    err.status = res.status;
    err.data = data;
    err.responseText = raw;
    throw err;
  }
  if (raw && data === null) throw new Error('O servidor devolveu uma resposta que não é JSON: ' + raw.replace(/\s+/g, ' ').slice(0, 500));
  return data;
}

function toast(title, msg = '', type = 'ok') {
  const el = document.createElement('div');
  el.className = `toast${type === 'error' ? ' error' : ''}`;
  el.innerHTML = `<strong>${esc(title)}</strong>${msg ? `<span>${esc(msg)}</span>` : ''}`;
  $('#toastWrap').append(el);
  setTimeout(() => el.remove(), 4200);
}

// ---------- in-panel alerts (bell): new registrations, deposits, withdrawals, WinHouse down ----------
const ALERT_META = {
  reg: { icon: '🆕', label: 'Novo registo' },
  deposit: { icon: '💰', label: 'Novo depósito' },
  withdrawal: { icon: '💳', label: 'Pedido de levantamento' },
};
function startAlerts() {
  if (state.alerts.timer) clearInterval(state.alerts.timer);
  pollAlerts();
  state.alerts.timer = setInterval(pollAlerts, 20_000);
}
async function pollAlerts() {
  if (!state.user) return;
  let data;
  try { data = await api('/api/admin/alerts'); } catch { return; }
  const a = state.alerts;
  const first = !a.ready;
  for (const ev of (data.events || []).slice().reverse()) { // oldest → newest, so the list ends up newest-first
    const key = `${ev.type}:${ev.id}`;
    if (a.seen.has(key)) continue;
    a.seen.add(key);
    a.list.unshift({ ...ev, meta: ALERT_META[ev.type] || { icon: '🔔', label: ev.type } });
    if (!first) { a.unread += 1; toast(`${(ALERT_META[ev.type] || {}).icon || '🔔'} ${(ALERT_META[ev.type] || {}).label || 'Alerta'}`, ev.text); }
  }
  a.list = a.list.slice(0, 40);
  // WinHouse state change.
  if (data.winhouse && data.winhouse !== a.wh) {
    if (!first) {
      if (data.winhouse === 'em_baixo') { a.unread += 1; a.list.unshift({ type: 'winhouse', id: Date.now(), at: data.at, text: 'O sistema da WinHouse não responde.', meta: { icon: '⚠️', label: 'WinHouse em baixo' } }); toast('⚠️ WinHouse em baixo', 'O sistema da WinHouse não responde.', 'error'); }
      else if (a.wh === 'em_baixo') { a.list.unshift({ type: 'winhouse', id: Date.now(), at: data.at, text: 'A WinHouse voltou a responder.', meta: { icon: '✅', label: 'WinHouse recuperou' } }); toast('✅ WinHouse recuperou', 'A WinHouse voltou a responder.'); }
    }
    a.wh = data.winhouse;
  }
  a.ready = true;
  renderAlerts();
}
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const urlB64 = (b64) => { const raw = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, (c) => c.charCodeAt(0)); };
// Subscribe THIS device to push, so the admin gets the alerts on the phone with the panel closed (same
// mechanism as the player site: the root service worker shows them).
async function adminPushSubscribe(btn) {
  if (!pushSupported()) { toast('Não suportado', 'Este navegador não suporta notificações push. No iPhone, instale o site no ecrã inicial primeiro.', 'error'); return; }
  if (btn) btn.disabled = true;
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast('Permissão negada', 'Autorize as notificações nas definições do navegador.', 'error'); return; }
    const reg = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    const { key } = await api('/api/push/key');
    if (!key) { toast('Indisponível', 'As notificações não estão configuradas no servidor (VAPID).', 'error'); return; }
    let sub = await reg.pushManager.getSubscription();
    const same = sub?.options?.applicationServerKey && btoa(String.fromCharCode(...new Uint8Array(sub.options.applicationServerKey))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') === key;
    if (sub && !same) { await sub.unsubscribe().catch(() => {}); sub = null; }
    sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64(key) });
    await api('/api/me/push', { method: 'POST', body: { subscription: sub.toJSON() } });
    toast('✅ Notificações ativadas', 'Vais receber os alertas neste telemóvel.');
  } catch (err) { toast('Erro', err.message || 'Não foi possível ativar.', 'error'); }
  finally { if (btn) btn.disabled = false; }
}
function renderAlerts() {
  const badge = document.getElementById('admBellBadge');
  if (badge) { badge.textContent = String(state.alerts.unread); badge.classList.toggle('hidden', state.alerts.unread === 0); }
  const bell = document.querySelector('.adm-bell');
  if (bell) bell.classList.toggle('adm-bell-down', state.alerts.wh === 'em_baixo');
  const list = document.getElementById('admAlertsList');
  if (!list) return;
  list.innerHTML = state.alerts.list.length
    ? state.alerts.list.map((e) => `<div class="adm-alert-item adm-alert-${e.type}"><span class="adm-alert-ic" aria-hidden="true">${e.meta.icon}</span><div><strong>${esc(e.meta.label)}</strong><span>${esc(e.text)}</span><em>${esc(fmtDateTime(e.at))}</em></div></div>`).join('')
    : '<p class="adm-alerts-empty">Sem alertas recentes.</p>';
}

// ---------- players ----------
const KYC_LABEL = { not_submitted: 'Não enviado', pending: 'Pendente', approved: 'Validado', rejected: 'Rejeitado' };
const ICON = {
  wallet: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><rect x="3" y="7.5" width="18" height="12" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="16.5" cy="13.5" r="1.4" fill="currentColor"/></svg>',
  gift: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="9" width="17" height="11" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2.5 9h19M12 9v11M12 9c-1.5-3.5-5.5-4-5.5-1.5S10 9 12 9zm0 0c1.5-3.5 5.5-4 5.5-1.5S14 9 12 9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  ban: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5 1.3 0 2.5.3 3.5.9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M16 14l5 5M21 14l-5 5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  notes: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3.5" width="14" height="17" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
};

function usersTable(users) {
  return `<div class="table-wrap"><table class="users-table"><thead><tr><th>#</th><th>Nome</th><th>Email</th><th class="num">Saldo</th><th class="num">FreeBets</th><th class="num">Free Spins</th><th>KYC</th><th class="num">Apostas</th><th>Registo</th><th></th></tr></thead><tbody>
    ${users.map((u) => `<tr class="${u.banned ? 'is-banned' : ''}"><td>${u.id}</td><td>${esc(u.name)}${u.role === 'admin' ? ' <span class="pill">Admin</span>' : ''}${u.banned ? ' <span class="pill lost">Banido</span>' : ''}</td><td>${esc(u.email)}</td>
      <td class="num">${money(u.balance)}</td><td class="num">${money(u.freebet)}</td><td class="num">${u.freeSpins ? `<span class="pill won">${u.freeSpins}</span>` : '<span class="muted">—</span>'}</td><td><span class="pill ${u.kycStatus}">${KYC_LABEL[u.kycStatus] || u.kycStatus}</span></td>
      <td class="num">${u.bets}</td><td>${esc(fmtDateTime(u.createdAt))}</td>
      <td><div class="user-acts">
        <button class="ua wallet" data-action="user-balance" data-id="${u.id}" data-name="${esc(u.name)}" data-balance="${u.balance}" title="Ajustar saldo">${ICON.wallet}</button>
        <button class="ua gift" data-action="user-freebet" data-id="${u.id}" data-name="${esc(u.name)}" data-freebet="${u.freebet}" title="FreeBet / Free Spins">${ICON.gift}</button>
        ${u.role === 'admin' ? '' : `<button class="ua ban${u.banned ? ' on' : ''}" data-action="user-ban" data-id="${u.id}" data-name="${esc(u.name)}" data-banned="${u.banned ? 1 : 0}" title="${u.banned ? 'Desbanir' : 'Banir'}">${ICON.ban}</button>`}
        <button class="ua notes" data-action="user-detail" data-id="${u.id}" title="Ver detalhe">${ICON.notes}</button>
      </div></td></tr>`).join('')}
  </tbody></table></div>`;
}

const TX_LABEL = {
  deposit: 'Depósito', withdrawal: 'Levantamento', withdrawal_refund: 'Levantamento devolvido', bet: 'Aposta', payout: 'Prémio', refund: 'Reembolso',
  casino_out: 'Casino (saldo levado para o jogo)', casino_in: 'Casino (saldo que voltou do jogo)', admin_credit: 'Crédito do admin', admin_debit: 'Débito do admin',
  bonus_convert: 'Bónus convertido', chargeback: 'Chargeback', cashout: 'Cash out', casino_bet: 'Casino (aposta)', casino_win: 'Casino (ganho)', free_spin_win: 'Ganhos Free Spins',
};

// ---------- promotions ----------

const PROMO_STATUS = { active: 'Ativo', completed: 'Cumprido', expired: 'Expirado', cancelled: 'Cancelado', used: 'Usada', granted: 'Atribuído', refused: 'Recusado' };
const CAMPAIGN = { accaBoost: 'Boost de múltiplas', earlyPayout: 'Pagamento antecipado', casinoFs: 'Free Spins casino (CASINO_FREE_SPINS)', depositFb: 'Free Bet de depósito', welcome: 'Boas-vindas', reload: 'Reload semanal', cashback: 'Cashback semanal', firstBet: 'Primeira aposta protegida', general: 'Geral', all: 'Todas' };
// Fields of each campaign in the admin form: [key, label, type].
const PROMO_FIELDS = {
  welcome: [['percent', 'Bónus (%)'], ['minDeposit', 'Depósito mínimo (€)'], ['maxBonus', 'Bónus máximo (€)'], ['rolloverMult', 'Rollover (×)'], ['rolloverBase', 'Base do rollover', 'base'],
    ['minOdds', 'Odd mínima'], ['validityDays', 'Validade (dias)'], ['maxCountStake', 'Aposta máx. contabilizável (€)', 'opt'], ['maxCountPct', '… ou % do bónus (o menor)', 'opt']],
  reload: [['percent', 'Bónus (%)'], ['minDeposit', 'Depósito mínimo (€)'], ['maxBonus', 'Bónus máximo (€)'], ['rolloverMult', 'Rollover (×)'], ['rolloverBase', 'Base do rollover', 'base'],
    ['minOdds', 'Odd mínima'], ['validityDays', 'Validade (dias)'], ['maxCountStake', 'Aposta máx. contabilizável (€)', 'opt'], ['maxCountPct', '… ou % do bónus (o menor)', 'opt']],
  casinoFs: [['tiers', 'Escalões (depósito € : rodadas)', 'tiers'], ['spinValue', 'Valor por rodada padrão', 'spin'], ['validityDays', 'Validade (dias)'], ['maxDeposit', 'Depósito máximo promocional (€)'],
    ['maxClaims', 'Máximo de utilizações por jogador', 'opt'], ['firstDepositOnly', 'Só no 1.º depósito', 'bool'], ['games', 'Jogos elegíveis e valor por rodada (ID:€, separados por vírgula)', 'games']],
  depositFb: [['tiers', 'Escalões (depósito € : Free Bet €, ex.: 10:5, 20:10, 50:25, 100:50)', 'tiers'], ['minOdds', 'Odd mínima da Free Bet'], ['validityDays', 'Validade da Free Bet (dias)'],
    ['maxDeposit', 'Depósito máximo promocional (€)'], ['firstDepositOnly', 'Só no 1.º depósito', 'bool']],
  accaBoost: [['tiers', 'Escalões (seleções : % de boost, ex.: 4:5, 8:10, 12:15, 17:20)', 'tiers'], ['minOdds', 'Odd mínima por seleção'], ['maxBoost', 'Boost máximo por aposta (€)']],
  earlyPayout: [['goals', 'Golos de vantagem que pagam o 1X2 pré-jogo (futebol)']],
  firstBet: [['minStake', 'Aposta mínima (€)'], ['minOdds', 'Odd mínima'], ['maxRefund', 'Reembolso máximo em free bet (€)'], ['validityDays', 'Validade da free bet (dias)']],
  cashback: [['percent', 'Cashback (%)'], ['minLoss', 'Perda líquida mínima (€)'], ['max', 'Cashback máximo (€/semana)'], ['rolloverMult', 'Rollover (×)'], ['minOdds', 'Odd mínima'], ['validityDays', 'Validade (dias)']],
};
const localDT = (iso) => (iso ? toLocalInput(iso) : '');

const fsChip = (id, name, bet, missing = false) => `<span class="fs-chip${missing ? ' missing' : ''}" data-id="${id}">${esc(name)}${bet ? ` · €${bet}` : ''}${missing ? ' (não encontrado)' : ''}
  <button type="button" data-action="fs-game-remove" data-id="${id}" aria-label="Retirar">×</button></span>`;
/** The free-spins games input: "id[:€], …" as a list of [id, bet]. */
const fsTokens = () => String($('#fsGamesInput')?.value || '').split(/[\s,;]+/).filter(Boolean).map((t) => t.split(':'));
const fsWrite = (tokens) => { $('#fsGamesInput').value = tokens.map(([id, bet]) => (bet ? `${id}:${bet}` : id)).join(', '); };

// ---------- player modals (balance, free bet / free spins) ----------

function openAdminModal(html) {
  closeAdminModal();
  const back = document.createElement('div');
  back.className = 'adm-modal-back';
  back.innerHTML = `<div class="adm-modal" role="dialog" aria-modal="true">${html}</div>`;
  back.addEventListener('click', (e) => { if (e.target === back) closeAdminModal(); });
  document.body.appendChild(back);
  back.querySelector('input:not([type=hidden])')?.focus();
}
function closeAdminModal() { $('.adm-modal-back')?.remove(); }
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeAdminModal();
  // Enter in a game search picks nothing and must not submit the form around it.
  if (e.key === 'Enter' && (e.target.id === 'amGameSearch' || e.target.id === 'fsGameSearch')) e.preventDefault();
});
const modalHead = (icon, title) => `<div class="am-head"><h2>${icon}${esc(title)}</h2><button type="button" class="am-x" data-action="am-close" aria-label="Fechar">×</button></div>`;

function balanceModal({ id, name, balance }) {
  openAdminModal(`${modalHead(ICON.wallet, 'Ajustar saldo')}
    <div class="am-who"><small>${esc(name)}</small><strong class="am-bal">${money(Number(balance) || 0)}</strong></div>
    <form data-form="user-balance" data-id="${id}">
      <input type="hidden" name="op" value="add">
      <div class="am-ops">
        <button type="button" class="am-op on" data-action="am-op" data-op="add">Adicionar</button>
        <button type="button" class="am-op" data-action="am-op" data-op="subtract">Subtrair</button>
        <button type="button" class="am-op" data-action="am-op" data-op="set">Definir</button>
      </div>
      <input name="amount" type="number" step="0.01" min="0" placeholder="Valor em €" required>
      <input name="note" maxlength="120" placeholder="Nota (opcional, fica no extrato)">
      <button class="primary-btn am-go">${ICON.wallet} Confirmar</button>
    </form>`);
}

function giftModal({ id, name, freebet }) {
  openAdminModal(`${modalHead(ICON.gift, 'Atribuir prémio')}
    <div class="am-who"><small>${esc(name)}</small><span class="am-fb">FreeBet atual: ${money(Number(freebet) || 0)}</span></div>
    <div class="am-tabs"><button type="button" class="am-tab on" data-action="am-tab" data-tab="fb">FreeBet</button><button type="button" class="am-tab" data-action="am-tab" data-tab="fs">Free Spins</button></div>
    <form data-form="user-freebet" data-id="${id}" data-pane="fb">
      <input name="amount" type="number" step="0.01" min="0.01" placeholder="Valor da free bet em €" required>
      <label class="am-row">Válida durante <input name="days" type="number" min="1" max="365" value="7"> dias</label>
      <input name="note" maxlength="120" placeholder="Nota (opcional)">
      <button class="primary-btn am-go gift">${ICON.gift} Atribuir FreeBet</button>
    </form>
    <form data-form="user-spins" data-id="${id}" data-pane="fs" hidden>
      <div class="am-two"><label>Rodadas<input name="spins" type="number" min="1" max="500" value="5" required></label>
        <label>Valor por rodada<select name="spinValue"><option value="0.1">€0,10</option><option value="0.2" selected>€0,20</option></select></label></div>
      <label class="am-row">Válidas durante <input name="days" type="number" min="1" max="365" value="7"> dias</label>
      <input name="note" maxlength="120" placeholder="Nota (opcional)">
      <div class="am-games"><span class="am-lbl">Jogos (o jogador escolhe 1) — só jogos que aceitam €0,10 / €0,20 por rodada</span>
        <div class="fs-chips" id="amChips"><small class="muted">A carregar os jogos da campanha…</small></div>
        <input id="amGameSearch" placeholder="Procurar jogo para juntar (ex.: Big Bass)…" autocomplete="off"><div class="fs-results" id="amGameResults"></div></div>
      <button class="primary-btn am-go gift">${ICON.gift} Atribuir Free Spins</button>
    </form>`);
  amLoadGames();
}

// The free-spins games of the gift modal: the campaign's to start with, changed by name.
let amGames = [];
const amChip = (g) => `<span class="fs-chip">${esc(g.name)}<button type="button" data-action="am-game-remove" data-id="${g.id}" aria-label="Retirar">×</button></span>`;
function amRenderGames() {
  const box = $('#amChips');
  if (box) box.innerHTML = amGames.length ? amGames.map(amChip).join('') : '<small class="muted">Sem jogos: procure e junte pelo menos um.</small>';
}
async function amLoadGames() {
  amGames = [];
  try {
    const d = await api('/api/admin/promotions');
    amGames = (d.fsGames || []).filter((g) => g.found !== false).map((g) => ({ id: g.id, name: g.name }));
  } catch { /* none */ }
  amRenderGames();
}

function adminPromos(d) {
  const c = d.config;
  const wheel = d.casinoRewards?.wheel || { active: false, prizes: [] };
  const rewardsTestOnly = d.casinoRewards?.testOnly === true;
  const rewardsWeekdaysOnly = d.casinoRewards?.weekdaysOnly === true;
  const rewardAudit = d.casinoRewardAudit?.length ? `<div class="table-wrap"><table><thead><tr><th>Data</th><th>Jogador</th><th>Prémio</th><th>Semana</th><th>Peso</th><th>Sorteio</th><th>Estado</th></tr></thead><tbody>
    ${d.casinoRewardAudit.map((r) => `<tr><td>${esc(fmtDateTime(r.created_at))}</td><td>${esc(r.name)}<br><small class="muted">${esc(r.email)}</small></td>
      <td>${esc(r.reward_type)}${r.reward_cents ? ` · ${money(r.reward_cents / 100)}` : ''}</td><td>${esc(r.period)}</td><td class="num">${r.weight}%</td><td class="num">${r.roll}</td><td>${esc(r.status)}</td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">Ainda não há sorteios registados.</p>';
  const field = (camp, [k, label, type]) => {
    const v = c[camp][k];
    if (type === 'tiers') return `<label class="field">${esc(label)}<input name="${camp}.${k}" value="${esc(v.map(([d, n]) => `${d}:${n}`).join(', '))}" required></label>`;
    if (type === 'games') {
      const bets = c[camp].gameBets || {};
      const names = new Map((d.fsGames || []).map((g) => [g.id, g]));
      return `<div class="field wide"><span>Jogos das Free Spins — o jogador escolhe 1 (recomendado: 5)</span>
        <div class="fs-chips" id="fsChips">${v.map((id) => fsChip(id, names.get(id)?.name || `Jogo ${id}`, bets[id], names.get(id)?.found === false)).join('') || '<small class="muted">Sem jogos: a campanha não fica disponível.</small>'}</div>
        <div class="fs-search"><input id="fsGameSearch" placeholder="Procurar jogo para juntar (ex.: Big Bass, Gates of Olympus)…" autocomplete="off"><div class="fs-results" id="fsGameResults"></div></div>
        <label class="field">${esc(label)}<input name="${camp}.${k}" id="fsGamesInput" value="${esc(v.map((id) => (bets[id] ? `${id}:${bets[id]}` : String(id))).join(', '))}" placeholder="ex.: 4821:0.20, 4822:0.10"></label>
        <small class="muted">⚠ As rodadas valem €0,10 ou €0,20: escolha só jogos que aceitam essa aposta (há jogos com aposta mínima maior — confirme no próprio jogo). Cada rodada é jogada ao valor indicado (ID:€, com €0,10 ou €0,20; sem valor: o padrão).</small></div>`;
    }
    if (type === 'bool') return `<label class="adm-switch field"><input type="checkbox" name="${camp}.${k}"${v ? ' checked' : ''}> ${esc(label)}</label>`;
    if (type === 'spin') return `<label class="field">${esc(label)}<select name="${camp}.${k}">${[0.1, 0.2].map((x) => `<option value="${x}"${Math.round(Number(v) * 100) === x * 100 ? ' selected' : ''}>€${x.toFixed(2).replace('.', ',')}</option>`).join('')}</select></label>`;
    if (type === 'base') return `<label class="field">${esc(label)}<select name="${camp}.${k}"><option value="deposit_bonus"${v !== 'bonus' ? ' selected' : ''}>Depósito + bónus</option><option value="bonus"${v === 'bonus' ? ' selected' : ''}>Só o bónus</option></select></label>`;
    return `<label class="field">${esc(label)}<input name="${camp}.${k}" type="number" step="0.01" value="${v ?? ''}"${type === 'opt' ? ' placeholder="sem limite"' : ' required'}></label>`;
  };
  const campaign = (camp) => `<div class="panel promo-camp"><h3><label class="adm-switch"><input type="checkbox" name="${camp}.active"${c[camp].active ? ' checked' : ''}> ${CAMPAIGN[camp]}</label>
      <span class="pill ${c[camp].active ? 'won' : 'void'}">${c[camp].active ? 'ACTIVE' : 'INACTIVE'}</span></h3>
    <div class="adm-grid">${PROMO_FIELDS[camp].map((f) => field(camp, f)).join('')}
      <label class="field">Início (opcional)<input name="${camp}.startAt" type="datetime-local" value="${localDT(c[camp].startAt)}"></label>
      <label class="field">Fim (opcional)<input name="${camp}.endAt" type="datetime-local" value="${localDT(c[camp].endAt)}"></label></div></div>`;
  const methods = [['mbway', 'MB WAY'], ['multibanco', 'Multibanco'], ['cartao', 'Cartão'], ['demo', 'Modo demonstração']];
  const totals = d.totals.length ? `<div class="adm-cards">${d.totals.map((t) => `<div class="adm-card"><small>${esc(CAMPAIGN[t.kind] || t.kind)}</small><strong>${money(t.granted)}</strong><em>${t.count} atribuídos · ${t.completed} cumpridos</em></div>`).join('')}</div>` : '';
  const bonuses = d.bonuses.length ? `<div class="table-wrap"><table><thead><tr><th>#</th><th>Jogador</th><th>Campanha</th><th class="num">Bónus</th><th class="num">Saldo</th><th>Rollover</th><th>Expira</th><th>Estado</th><th></th></tr></thead><tbody>
    ${d.bonuses.map((b) => `<tr><td>${b.id}</td><td>${esc(b.user)}<br><small class="muted">${esc(b.email)}</small></td><td>${esc(b.name)}</td><td class="num">${money(b.amount)}</td><td class="num">${money(b.balance)}</td>
      <td>${money(b.rolloverProgress)} / ${money(b.rolloverTarget)}</td><td>${esc(fmtDateTime(b.expiresAt))}</td>
      <td><span class="pill ${b.status === 'active' ? 'open' : b.status === 'completed' ? 'won' : 'void'}">${PROMO_STATUS[b.status]}</span>${b.cancelReason ? `<br><small class="muted">${esc(b.cancelReason)}</small>` : ''}</td>
      <td>${b.status === 'active' ? `<button class="danger-btn btn-sm" data-action="bonus-cancel" data-id="${b.id}">Cancelar</button>` : ''}</td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">Ainda não há bónus atribuídos.</p>';
  const freebets = d.freebets.length ? `<div class="table-wrap"><table><thead><tr><th>#</th><th>Jogador</th><th>Origem</th><th class="num">Valor</th><th>Expira</th><th>Estado</th><th></th></tr></thead><tbody>
    ${d.freebets.map((f) => `<tr><td>${f.id}</td><td>${esc(f.user)}</td><td>${f.source === 'first_bet' ? 'Primeira aposta' : 'Administrador'}</td><td class="num">${money(f.amount)}</td><td>${esc(fmtDateTime(f.expiresAt))}</td>
      <td><span class="pill ${f.status === 'active' ? 'open' : 'void'}">${PROMO_STATUS[f.status]}</span>${f.betId ? ` <small class="muted">aposta #${f.betId}</small>` : ''}</td>
      <td>${f.status === 'active' ? `<button class="danger-btn btn-sm" data-action="freebet-cancel" data-id="${f.id}">Cancelar</button>` : ''}</td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">Sem free bets.</p>';
  const log = d.log.length ? `<div class="table-wrap"><table><thead><tr><th>Data</th><th>Jogador</th><th>Campanha</th><th>Decisão</th><th>Motivo</th></tr></thead><tbody>
    ${d.log.map((l) => `<tr><td>${esc(fmtDateTime(l.createdAt))}</td><td>${esc(l.user)}</td><td>${esc(CAMPAIGN[l.campaign] || l.campaign)}</td><td>${esc(PROMO_STATUS[l.outcome] || l.outcome)}</td><td>${esc(l.reason || '')}</td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">Sem decisões registadas.</p>';
  return `${totals}
    <form data-form="promo-config">
      <div class="panel"><h3>Regras gerais</h3>
        <label class="adm-switch"><input type="checkbox" name="general.requireKyc"${c.general.requireKyc ? ' checked' : ''}> Exigir identidade verificada (KYC) para receber promoções</label>
        <p class="muted">Métodos de pagamento elegíveis:</p>
        <div class="form-actions">${methods.map(([k, l]) => `<label class="adm-switch"><input type="checkbox" name="general.methods" value="${k}"${c.general.methods.includes(k) ? ' checked' : ''}> ${l}</label>`).join('')}</div>
        <p class="muted">Sempre aplicado: uma promoção de depósito ativa por jogador, sem autoexclusão nem conta suspensa, sem contas duplicadas (telemóvel / NIF / IBAN), depósito confirmado e não revertido. Os valores e o rollover são sempre calculados pelo servidor.</p></div>
      ${['welcome', 'firstBet', 'reload', 'cashback', 'accaBoost', 'earlyPayout', 'casinoFs', 'depositFb'].map(campaign).join('')}
      <div class="form-actions"><button class="primary-btn">Guardar configuração</button></div>
    </form>
    <form class="panel" data-form="casino-reward-config">
      <h3>Giro da sorte semanal</h3>
      <p class="muted">Exige €15 em depósitos confirmados na semana de Lisboa. A roleta fica desligada até os prémios estarem configurados; os pesos ativos têm de somar exatamente 100% (e as fatias ficam do tamanho da probabilidade). Tipos aceites: <code>free_spins</code>, <code>freebet</code>, <code>scratch</code> e <code>none</code> (campo "sem prémio", onde o jogador não ganha). Valores em cêntimos.</p>
      <label class="adm-switch"><input type="checkbox" name="active"${wheel.active ? ' checked' : ''}> Ativar roleta para os jogadores elegíveis</label>
      <label class="adm-switch"><input type="checkbox" name="testOnly"${rewardsTestOnly ? ' checked' : ''}> Pré-lançamento: Raspadinha e Giro da sorte só para administradores (para testar antes de abrir a todos)</label>
      <label class="adm-switch"><input type="checkbox" name="weekdaysOnly"${rewardsWeekdaysOnly ? ' checked' : ''}> Só em dias úteis: Raspadinha e Giro da sorte apenas de segunda a sexta (fecham ao fim de semana, hora de Lisboa)</label>
      <label class="field wide">Prémios JSON<textarea name="prizes" rows="9" spellcheck="false" required>${esc(JSON.stringify(wheel.prizes || [], null, 2))}</textarea></label>
      <small class="muted">Exemplo: [{"type":"free_spins","name":"50 Free Spins","amountCents":500,"weight":50},{"type":"freebet","name":"Free Bet de €5","amountCents":500,"weight":30},{"type":"scratch","name":"Raspadinha","weight":20}]</small>
      <div class="form-actions"><button class="primary-btn">Guardar roleta</button></div>
    </form>
    ${rewardsTestOnly ? `<div class="panel">
      <h3>Testar o Giro / Raspadinha</h3>
      <p class="muted">No modo pré-lançamento podes jogar sem depósito. Como só podes usar uma vez por semana, usa isto para <strong>repor o teste da tua conta</strong> (limpa o resultado desta semana e as Free Spins/Free Bets geradas pelos testes) e poderes girar outra vez.</p>
      <div class="form-actions"><button class="ghost-btn" data-action="casino-reset-test">↻ Repor teste (a minha conta)</button></div>
    </div>` : ''}
    <div class="panel"><h3>Auditoria dos prémios semanais</h3>${rewardAudit}</div>
    <div class="panel"><h3>Bónus</h3>${bonuses}</div>
    <div class="panel"><h3>Free bets</h3>${freebets}</div>
    <div class="panel"><h3>Free Spins casino</h3>${d.spins?.length ? `<div class="table-wrap"><table><thead><tr><th>#</th><th>Jogador</th><th>Rodadas</th><th class="num">Valor</th><th class="num">Ganhos</th><th class="num">Ganhos pagos</th><th>Expira</th><th>Estado</th></tr></thead><tbody>
      ${d.spins.map((x) => `<tr><td>${x.id}</td><td>${esc(x.user)}</td><td>${x.spinsLeft} de ${x.spins}</td><td class="num">${money(x.value)}</td><td class="num">${money(x.winnings)}</td><td class="num">${money(x.paid)}${x.wager?.status === 'pending' ? `<br><small class="muted">pendente ${money(x.wager.pending)} · ${money(x.wager.done)} / ${money(x.wager.required)}</small>` : ''}</td>
        <td>${esc(fmtDateTime(x.expiresAt))}</td><td><span class="pill ${x.state === 'ACTIVE' ? 'open' : x.state === 'SUSPENDED' ? 'pending' : 'void'}">${({ ACTIVE: 'Ativa', SUSPENDED: 'Suspensa', COMPLETED: 'Concluída', EXPIRED: 'Expirada', CANCELLED: 'Cancelada' })[x.state] || x.state}</span>${x.reason ? `<br><small class="muted">${esc(x.reason)}</small>` : ''}
        <br><button class="ghost-btn btn-sm" data-action="fs-audit" data-id="${x.id}">Histórico técnico</button><pre class="raw-odds hidden" id="fsAudit${x.id}"></pre></td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">Sem Free Spins atribuídas.</p>'}</div>
    <div class="panel"><h3>Decisões (atribuídas / recusadas)</h3>${log}</div>`;
}

// ---------- Free Spins promotions ----------

const FSP_STATUS = { draft: ['Rascunho', 'void'], available: ['Disponível', 'won'], suspended: ['Suspensa', 'pending'], cancelled: ['Cancelada', 'lost'], ended: ['Terminada', 'void'] };
let fspEdit = null; // the promotion being edited (null: a new one)
/** Free Spins promotions: the list with their use, the form (new / edit), state buttons, grants and history. */
function fsPromosPanel(list) {
  const p = fspEdit || { name: '', description: '', terms: '', spins: 50, spinValue: 0.2, games: [], validityDays: 7, maxUses: null, maxPerUser: 1, eligibility: {}, conversion: { type: 'none' } };
  const conv = p.conversion || { type: 'none' };
  const rows = list.length ? `<div class="table-wrap"><table><thead><tr><th>#</th><th>Promoção</th><th>Rodadas</th><th class="num">Orçamento nominal</th><th>Ganhos</th><th>Uso</th><th>Estado</th><th></th></tr></thead><tbody>
    ${list.map((x) => `<tr><td>${x.id}</td><td><b>${esc(x.name)}</b><br><small class="muted">${x.gameList.map((g) => `${esc(g.name)}${g.compatible ? '' : ' ⚠ incompatível'}`).join(', ') || 'sem jogos'}</small></td>
      <td>${x.spins} × ${money(x.spinValue)}<br><small class="muted">${x.validityDays} dias após atribuição</small></td><td class="num">${money(x.budget)}</td>
      <td>${x.conversion.type === 'wagering' ? `Requisito ${x.conversion.multiplier}× em ${x.conversion.days} dias (aprovado)` : 'Pagos em saldo real no fim'}</td>
      <td>${x.use.grants} atribuídas${x.maxUses ? ` de ${x.maxUses}` : ''} · ${x.use.active} ativas<br><small class="muted">${x.use.spinsPlayed} rodadas · pagos ${money(x.use.paid)} · pendentes ${money(x.use.pending)}</small></td>
      <td><span class="pill ${FSP_STATUS[x.status][1]}">${FSP_STATUS[x.status][0]}</span></td>
      <td class="fsp-actions">${['cancelled', 'ended'].includes(x.status) ? '' : `<button class="ghost-btn btn-sm" data-action="fsp-edit" data-id="${x.id}">Editar</button>`}
        ${x.status === 'draft' || x.status === 'suspended' ? `<button class="primary-btn btn-sm" data-action="fsp-status" data-status="available" data-id="${x.id}">${x.status === 'draft' ? 'Disponibilizar' : 'Retomar'}</button>` : ''}
        ${x.status === 'available' ? `<button class="primary-btn btn-sm" data-action="fsp-grant" data-id="${x.id}">Atribuir</button><button class="ghost-btn btn-sm" data-action="fsp-status" data-status="suspended" data-id="${x.id}">Suspender</button>` : ''}
        ${['available', 'suspended'].includes(x.status) ? `<button class="ghost-btn btn-sm" data-action="fsp-status" data-status="ended" data-id="${x.id}">Terminar</button>` : ''}
        ${!['cancelled', 'ended'].includes(x.status) ? `<button class="danger-btn btn-sm" data-action="fsp-status" data-status="cancelled" data-id="${x.id}">Cancelar</button>` : ''}
        <button class="ghost-btn btn-sm" data-action="fsp-history" data-id="${x.id}">Histórico</button><pre class="raw-odds hidden" id="fspHist${x.id}"></pre></td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">Ainda não há promoções de Free Spins.</p>';
  const v = (k) => esc(p[k] ?? '');
  return `<div class="panel"><h3>Promoções de Free Spins</h3>
    <p class="muted">1 ponto = 1 rodada à aposta fixa. Os ganhos nunca devolvem rodadas. Uma aposta de outro valor é recusada antes de ser debitada (só em jogos que o permitem: os do casino Palace não são aceites). Cada atribuição guarda as condições com que foi dada: alterar a promoção só vale para novas atribuições.</p>
    ${rows}
    <form data-form="fs-promo" class="fsp-form"><h4>${fspEdit ? `Editar #${fspEdit.id}` : 'Nova promoção (fica em rascunho)'}</h4>
      <div class="adm-grid">
        <label class="field">Nome<input name="name" value="${v('name')}" required maxlength="80" placeholder="BET62 Free Spins 50"></label>
        <label class="field">Número de Free Spins<input name="spins" type="number" min="1" max="500" value="${v('spins')}" required></label>
        <label class="field">Valor fixo por rodada<select name="spinValue">${[0.1, 0.2].map((x) => `<option value="${x}"${Math.round(Number(p.spinValue) * 100) === x * 100 ? ' selected' : ''}>€${x.toFixed(2).replace('.', ',')}</option>`).join('')}</select></label>
        <label class="field">Validade após atribuição (dias)<input name="validityDays" type="number" min="1" max="365" value="${v('validityDays')}" required></label>
        <label class="field">Início (opcional)<input name="startsAt" type="datetime-local" value="${localDT(p.startsAt)}"></label>
        <label class="field">Fim (opcional)<input name="endsAt" type="datetime-local" value="${localDT(p.endsAt)}"></label>
        <label class="field">Utilizações máximas (total)<input name="maxUses" type="number" min="1" value="${v('maxUses')}" placeholder="sem limite"></label>
        <label class="field">Utilizações por jogador<input name="maxPerUser" type="number" min="1" max="100" value="${v('maxPerUser')}"></label>
        <label class="field wide">Jogos elegíveis (IDs separados por vírgula)<input name="games" value="${esc((p.games || []).join(', '))}" placeholder="ex.: 4821, 4822"></label>
        <label class="field wide">Descrição<input name="description" value="${v('description')}" maxlength="500"></label>
        <label class="field wide">Termos<textarea name="terms" rows="3" maxlength="4000">${v('terms')}</textarea></label>
      </div>
      <h4>Elegibilidade</h4>
      <div class="form-actions"><label class="adm-switch"><input type="checkbox" name="elig.kyc"${p.eligibility?.kyc ? ' checked' : ''}> Identidade verificada (KYC)</label>
        <label class="adm-switch"><input type="checkbox" name="elig.newOnly"${p.eligibility?.newOnly ? ' checked' : ''}> Só quem nunca recebeu Free Spins</label>
        <label class="field">Depósitos mínimos feitos<input name="elig.minDeposits" type="number" min="0" value="${esc(p.eligibility?.minDeposits ?? 0)}"></label></div>
      <h4>Atribuição automática</h4>
      <div class="form-actions"><label class="adm-switch"><input type="checkbox" name="elig.autoDeposit"${p.eligibility?.autoDeposit ? ' checked' : ''}> Dar automaticamente quando entra um depósito</label>
        <label class="field">Depósito mínimo (€)<input name="elig.autoDepositMin" type="number" min="0" step="0.01" value="${esc(p.eligibility?.autoDepositMinCents != null ? (p.eligibility.autoDepositMinCents / 100) : 20)}"></label></div>
      <p class="muted">Ligado: assim que um depósito ≥ este valor for creditado, a promoção é atribuída sozinha (sem passo manual). A promoção tem de estar <strong>Disponível</strong>, e respeita os limites acima (um jogador não recebe duas ao mesmo tempo). 0 € = qualquer depósito.</p>
      <h4>Ganhos</h4>
      <div class="form-actions"><label class="adm-switch"><input type="radio" name="conv.type" value="none"${conv.type !== 'wagering' ? ' checked' : ''}> Pagos em saldo real quando as rodadas terminam (sem requisito)</label>
        <label class="adm-switch"><input type="radio" name="conv.type" value="wagering"${conv.type === 'wagering' ? ' checked' : ''}> Requisito de aposta aprovado</label></div>
      <div class="adm-grid"><label class="field">Multiplicador (× ganhos)<input name="conv.multiplier" type="number" min="1" max="50" value="${esc(conv.multiplier ?? 5)}"></label>
        <label class="field">Prazo (dias)<input name="conv.days" type="number" min="1" max="60" value="${esc(conv.days ?? 7)}"></label>
        <label class="field">Apostas que contam<select name="conv.games"><option value="eligible"${conv.games !== 'all' ? ' selected' : ''}>Só nos jogos da promoção</option><option value="all"${conv.games === 'all' ? ' selected' : ''}>Qualquer jogo de casino</option></select></label>
        <label class="field">Máximo contado por aposta (€)<input name="conv.maxCount" type="number" step="0.01" min="0" value="${conv.maxCountCents ? conv.maxCountCents / 100 : ''}" placeholder="sem limite"></label></div>
      <label class="adm-switch"><input type="checkbox" name="conv.approved"${conv.approved ? ' checked' : ''}> Requisito aprovado (revisão jurídica feita). Nunca obriga a um novo depósito; se o prazo terminar, os ganhos pendentes perdem-se, como dizem os termos.</label>
      <div class="form-actions"><button class="primary-btn">${fspEdit ? 'Guardar alterações' : 'Criar rascunho'}</button>${fspEdit ? '<button type="button" class="ghost-btn" data-action="fsp-new">Nova</button>' : ''}</div>
    </form></div>`;
}

// ---------- affiliates ----------

const AFF_STATUS = { pending: 'Pendente', active: 'Ativo', suspended: 'Suspenso', blocked: 'Bloqueado' };
const COMM_STATUS = { pending: 'Em análise', approved: 'Aprovada', paid: 'Paga', reversed: 'Revertida', rejected: 'Rejeitada' };
const COMM_PILL = { pending: 'pending', approved: 'open', paid: 'won', reversed: 'lost', rejected: 'void' };
// The source switch: the source in use receives everything, the other nothing (only its open bets' results).
const FEED_MODE = { on: '✅ a receber (fonte em uso)', settle: '⏸ desligada · só resultados das apostas que ainda estão abertas', off: '⛔ desligada · não recebe nada' };
const AFF_MODEL_LABEL = { first_deposit: '1.º depósito · 10%', revshare: 'RevShare · 20% do depósito perdido' };

// The affiliates tab works with one model only: Revenue Share — 20% of the NGR of the players each
// affiliate brought. (The first-deposit model's data stays in the database, out of this tab.)
/** Copies text to the clipboard (with the old way as a fallback); true when it worked. */
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* below */ }
  try {
    const t = document.createElement('textarea');
    t.value = text; t.setAttribute('readonly', ''); t.className = 'copy-buffer';
    document.body.appendChild(t); t.select();
    const ok = document.execCommand('copy');
    t.remove();
    return ok;
  } catch { return false; }
}

function adminAffiliates({ config: c, affiliates, revshareReconciliation: rr }, _commissions, { items: auditLog }, history = { items: [] }) {
  const ngrAffs = affiliates.filter((a) => a.model === 'revshare');
  const others = affiliates.filter((a) => a.model !== 'revshare');
  const mode = c.revshareMode || 'off';
  const rec = `<div class="adm-cards">
    <div class="adm-card ${mode === 'live' ? 'green' : mode === 'test' ? 'gold' : 'red'}"><small>Revenue Share</small><strong>${mode === 'live' ? 'Produção' : mode === 'test' ? 'Teste' : 'Desligado'}</strong><em>20% do NGR · ${c.revshareCasino ? 'desporto + casino' : 'só desporto'}</em></div>
    <div class="adm-card blue"><small>Afiliados NGR</small><strong>${ngrAffs.length}</strong><em>${ngrAffs.reduce((t, a) => t + (a.referrals || 0), 0)} jogadores trazidos</em></div>
    <div class="adm-card"><small>Pago em comissões NGR</small><strong>${rr ? money(rr.paid) : '—'}</strong><em>${rr ? `${rr.paidCount} pagamentos` : 'sem dados'}</em></div>
    <div class="adm-card"><small>Reconciliação</small><strong>${rr?.ok ? '✔ Certa' : '⚠ A verificar'}</strong><em>${rr ? `${money(rr.paid)} pagos / ${money(rr.ledger)} na carteira` : ''}</em></div></div>`;
  const cfg = `<form class="panel" data-form="aff-config"><h3>Revenue Share · 20% do depósito perdido</h3>
    <p class="muted">Cada afiliado ganha <b>20% do dinheiro depositado que os jogadores que trouxe perderem</b> — não do valor apostado (deposita 20 €, perde 20 € → 4 €). Ninguém é afiliado automaticamente: inscreva-o abaixo. O pagamento é sempre manual, depois de aprovar o mês.</p>
    <label class="field">Modo<select name="revshareMode">
      <option value="off"${mode === 'off' ? ' selected' : ''}>Desligado</option>
      <option value="test"${mode === 'test' ? ' selected' : ''}>Teste (calcula, sem pagamentos)</option>
      <option value="live"${mode === 'live' ? ' selected' : ''}>Produção (paga depois de aprovar)</option>
    </select></label>
    <label class="adm-switch"><input type="checkbox" name="revshareCasino"${c.revshareCasino ? ' checked' : ''}> Incluir o casino (desligado: só o depósito perdido no desporto conta)</label>
    <label class="field wide">Justificação da alteração (obrigatória, fica na auditoria)<input name="reason" required minlength="5" placeholder="ex.: aprovação jurídica de 09/10"></label>
    <div class="form-actions"><button class="primary-btn">Guardar</button></div></form>`;
  const periodNow = new Date().toISOString().slice(0, 7);
  const historyRows = (history.items || []).map((h) => `<tr><td>${esc(h.period)}</td><td>${esc(h.name)}</td><td>${money(h.ggr)}</td><td>${money(h.costs)}</td><td>${money(h.ngr)}</td><td>${money(h.closingCarry)}</td><td>${money(h.commission)}</td><td>${esc(h.status)}</td><td>${h.mode === 'live' && h.status === 'pending_approval' ? `<button class="primary-btn btn-sm" data-action="aff-revshare-approve" data-id="${h.id}">Aprovar</button>` : h.mode === 'live' && h.status === 'approved' ? `<button class="primary-btn btn-sm" data-action="aff-revshare-pay" data-id="${h.id}">Pagar</button>` : ''}</td></tr>`).join('');
  const revshare = `<div class="panel"><h3>Comissões do mês</h3>
    <p class="muted">Calcula, por jogador, quanto do dinheiro depositado perdeu no mês (apostas desportivas liquidadas${c.revshareCasino ? ' e casino' : ''} com dinheiro real, nunca mais do que depositou), menos custos registados. Bónus, créditos e free spins não contam. Um mês negativo (jogador recupera) passa para o seguinte.</p>
    <div class="form-actions"><label class="field">Mês<input id="affRevPeriod" type="month" value="${periodNow}"></label>
      <button class="primary-btn" type="button" data-action="aff-revshare-simulate">Calcular (sem pagar)</button>${mode === 'live' ? '<button class="danger-btn" type="button" data-action="aff-revshare-close">Fechar o mês</button>' : ''}</div>
    <div id="affRevshareResult"></div>
    ${historyRows ? `<div class="table-wrap"><table><thead><tr><th>Mês</th><th>Afiliado</th><th>Depósito perdido</th><th>Custos</th><th>Base</th><th>Carryover</th><th>Comissão</th><th>Estado</th><th>Ação</th></tr></thead><tbody>${historyRows}</tbody></table></div>` : '<p class="muted">Ainda não há meses calculados.</p>'}
    </div>`;
  const enroll = `<div class="panel"><h3>Inscrever afiliado</h3>
    <p class="muted">Procure o jogador por nome, email ou ID e inscreva-o no Revenue Share (20% do NGR).</p>
    <div class="form-actions"><label class="field">Jogador (nome, email ou ID)<input id="affEnrollQ" placeholder="Nome, email ou ID"></label>
      <button class="ghost-btn" type="button" data-action="aff-enroll-search">Procurar</button></div>
    <div id="affEnrollResults"></div>
  </div>`;
  const manualAssign = `<div class="panel"><h3>Associar jogadores a um afiliado</h3>
    <p class="muted">Para quem se registou sem o link do afiliado: escolha o afiliado e os jogadores. Não substitui associações que já existam; fica na auditoria.</p>
    <div class="adm-grid">
      <label class="field">Afiliado (nome, email ou ID)<input id="affManualAffiliateQ" placeholder="Nome ou email"></label>
      <div class="form-actions"><button class="ghost-btn" type="button" data-action="aff-manual-affiliate-search">Procurar afiliado</button></div>
      <label class="field wide">Afiliado selecionado<select id="affManualAffiliate"><option value="">Procure e selecione um afiliado</option></select></label>
      <label class="field">Jogadores (nome, email ou ID)<input id="affManualPlayerQ" placeholder="Nome ou email"></label>
      <div class="form-actions"><button class="ghost-btn" type="button" data-action="aff-manual-player-search">Procurar jogadores</button></div>
      <label class="field">Conta desde<input id="affManualFrom" type="date" value="2026-11-01"></label>
    </div>
    <div id="affManualPlayers"></div>
    <div class="form-actions"><button class="primary-btn" type="button" data-action="aff-manual-assign">Associar os selecionados</button></div>
  </div>`;
  const linkCell = (a) => (a.link ? `<b>${esc(a.code)}</b><br><span class="aff-link"><code>${esc(a.link)}</code>
      <button class="ghost-btn btn-sm" type="button" data-action="aff-copy" data-link="${esc(a.link)}">Copiar link</button></span>` : `<b>${esc(a.code || '—')}</b>`);
  const row = (a) => `<tr><td>${esc(a.name)}<br><small class="muted">${esc(a.email)}</small></td><td>${linkCell(a)}</td>
      <td><span class="pill ${a.status === 'active' ? 'won' : a.status === 'pending' ? 'pending' : 'lost'}">${AFF_STATUS[a.status] || a.status}</span>${a.adminReason ? `<br><small class="muted">${esc(a.adminReason)}</small>` : ''}</td>
      <td class="num">${a.clicks}</td><td class="num">${a.referrals}</td>
      <td>${a.withdrawOk ? '<span class="pill won">Liberados</span>' : '<span class="pill lost">Bloqueados</span>'}<br>
        <button class="ghost-btn btn-sm" data-action="aff-withdrawals" data-id="${a.userId}" data-allowed="${a.withdrawOk ? 0 : 1}">${a.withdrawOk ? 'Bloquear' : 'Liberar'}</button></td>
      <td><div class="form-actions">${a.model !== 'revshare' ? `<button class="primary-btn btn-sm" data-action="aff-to-ngr" data-id="${a.userId}">Passar para NGR</button>` : ''}
        ${a.adminStatus ? `<button class="ghost-btn btn-sm" data-action="aff-status" data-status="active" data-id="${a.userId}">Reativar</button>` : `<button class="ghost-btn btn-sm" data-action="aff-status" data-status="suspended" data-id="${a.userId}">Suspender</button>`}
        ${a.adminStatus !== 'blocked' ? `<button class="danger-btn btn-sm" data-action="aff-status" data-status="blocked" data-id="${a.userId}">Bloquear</button>` : ''}
        <button class="danger-btn btn-sm" data-action="aff-unenroll" data-id="${a.userId}">Remover</button></div></td></tr>`;
  const head = '<thead><tr><th>Afiliado</th><th>Código e link</th><th>Estado</th><th class="num">Visitas</th><th class="num">Jogadores</th><th>Levantamentos</th><th></th></tr></thead>';
  const affs = ngrAffs.length ? `<div class="table-wrap"><table>${head}<tbody>${ngrAffs.map(row).join('')}</tbody></table></div>` : '<p class="muted">Ainda não há afiliados NGR.</p>';
  const old = others.length ? `<p class="muted">Afiliados ainda no modelo antigo (1.º depósito): passe-os para o NGR.</p><div class="table-wrap"><table>${head}<tbody>${others.map(row).join('')}</tbody></table></div>` : '';
  const log = auditLog.length ? `<details><summary>Auditoria (${auditLog.length})</summary><div class="table-wrap"><table><thead><tr><th>Data</th><th>Admin</th><th>Ação</th><th>Entidade</th><th>Resultado</th><th>Detalhes</th></tr></thead><tbody>
    ${auditLog.map((l) => `<tr><td>${esc(fmtDateTime(l.created_at))}</td><td>${l.actor_user_id ?? '—'}</td><td>${esc(l.action)}</td><td>${esc(l.entity_type)} ${esc(l.entity_id ?? '')}</td><td>${esc(l.result)}</td>
      <td><small class="muted">${esc(l.metadata ? JSON.stringify(l.metadata) : '')}</small></td></tr>`).join('')}
    </tbody></table></div></details>` : '';
  // Just enrolled: the link to send, at the top.
  const fresh = state.affNewLink ? `<div class="panel aff-new"><h3>Afiliado criado · ${esc(state.affNewLink.name || '')}</h3>
    <p class="muted">Envie este link ao afiliado. Quem se registar por ele fica associado a ele.</p>
    <div class="aff-link big"><code>${esc(state.affNewLink.link)}</code><button class="primary-btn" type="button" data-action="aff-copy" data-link="${esc(state.affNewLink.link)}">Copiar link</button></div></div>` : '';
  return `${rec}${fresh}
    <div class="panel"><h3>Afiliados NGR</h3><form class="form-actions" data-form="aff-search"><input name="q" value="${esc(state.affQ || '')}" placeholder="Código, nome ou email"><button class="ghost-btn">Procurar</button></form>${affs}${old}</div>
    ${revshare}${enroll}${manualAssign}${cfg}
    ${log ? `<div class="panel">${log}</div>` : ''}`;
}

/** Cash out: its rules (saved on the server) and what has been paid. */
function cashoutPanel({ config: c, totals: t, recent }) {
  const num = (k, label, step = '1', placeholder = '') => `<label class="field">${esc(label)}<input name="${k}" type="number" step="${step}" value="${c[k] ?? ''}"${placeholder ? ` placeholder="${placeholder}"` : ''}></label>`;
  return `<div class="panel"><h3>Cash out <span class="pill ${c.enabled ? 'won' : 'void'}">${c.enabled ? 'ATIVO' : 'DESLIGADO'}</span></h3>
    <div class="adm-cards"><div class="adm-card"><small>Cash outs</small><strong>${t.count}</strong><em>${t.live} ao vivo</em></div>
      <div class="adm-card"><small>Pago</small><strong>${money(t.paid)}</strong><em>apostado ${money(t.stake)}</em></div>
      <div class="adm-card green"><small>Margem retida</small><strong>${money(t.margin)}</strong><em>valor justo − pago</em></div></div>
    <form data-form="cashout-config">
      <div class="form-actions"><label class="adm-switch"><input type="checkbox" name="enabled"${c.enabled ? ' checked' : ''}> Cash out ativo</label>
        <label class="adm-switch"><input type="checkbox" name="prematch"${c.prematch ? ' checked' : ''}> Antes do início</label>
        <label class="adm-switch"><input type="checkbox" name="live"${c.live ? ' checked' : ''}> Ao vivo</label></div>
      <div class="adm-grid">${num('factor', 'Fator (0.95 = 5% de margem)', '0.01')}${num('minAgeSeconds', 'Só depois de (s) da aposta')}${num('liveDelaySeconds', 'Atraso de aceitação ao vivo (s)')}
        ${num('goalLockSeconds', 'Bloqueio após golo/ponto (s)')}${num('minValue', 'Valor mínimo (€)', '0.01')}${num('maxValue', 'Valor máximo por aposta (€)', '0.01', 'sem limite')}</div>
      <h4>Ao vivo (mais restrito)</h4>
      <div class="adm-grid">${num('liveFactor', 'Fator ao vivo (0.85 = 15% de margem)', '0.01')}${num('liveMinAgeSeconds', 'Ao vivo só depois de (s) da aposta')}
        ${num('lateLockPct', 'Fecha na reta final (0.85 = a partir de 85% do tempo)', '0.01')}${num('liveMaxPct', 'Máximo do retorno potencial (0.9 = 90%)', '0.01')}</div>
      <div class="form-actions"><button class="primary-btn">Guardar regras</button></div>
    </form>
    <p class="muted">Só simples e múltiplas pagas com dinheiro real (não free bets, bónus nem criador de apostas). Suspenso com mercado fechado, preço ao vivo antigo ou anterior ao último golo, e com o jogo a começar/terminado. Se o valor baixar durante o atraso, o jogador confirma o novo valor. Não conta para o rollover.</p>
    ${recent.length ? `<div class="table-wrap"><table><thead><tr><th>Aposta</th><th>Jogador</th><th class="num">Aposta</th><th class="num">Pago</th><th class="num">Valor justo</th><th></th><th>Data</th></tr></thead><tbody>
      ${recent.map((r) => `<tr><td>#${r.betId}</td><td>${esc(r.user)}</td><td class="num">${money(r.stake)}</td><td class="num">${money(r.value)}</td><td class="num">${money(r.fair)}</td><td>${r.live ? 'ao vivo' : 'pré-jogo'}</td><td>${esc(fmtDateTime(r.createdAt))}</td></tr>`).join('')}
    </tbody></table></div>` : ''}</div>`;
}

function userPromosPanel(d) {
  const p = d.promotions;
  const u = d.user;
  const lim = d.limits;
  const LIM = [['depositDay', 'Depósito diário'], ['depositWeek', 'Depósito semanal'], ['depositMonth', 'Depósito mensal'], ['betMax', 'Aposta máxima'], ['lossWeek', 'Perda semanal']];
  return `<div class="panel"><h3>Promoções ${u.promoBlocked ? '<span class="pill lost">Bloqueadas</span>' : ''}</h3>
    <p>Saldo de bónus <b>${money(p.bonusBalance)}</b> · Free bets <b>${money(p.freebetBalance)}</b> · Primeira aposta protegida: ${p.firstBetUsed ? 'utilizada' : 'disponível'}</p>
    ${p.bonuses.length ? `<div class="table-wrap"><table><tbody>${p.bonuses.map((b) => `<tr><td>${esc(b.name)}</td><td class="num">${money(b.amount)}</td><td>${money(b.rolloverProgress)} / ${money(b.rolloverTarget)}</td><td><span class="pill">${PROMO_STATUS[b.status]}</span>${b.cancelReason ? ` <small class="muted">${esc(b.cancelReason)}</small>` : ''}</td>
      <td>${b.status === 'active' ? `<button class="danger-btn btn-sm" data-action="bonus-cancel" data-id="${b.id}">Cancelar</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Sem bónus.</p>'}
    <div class="form-actions"><button class="${u.promoBlocked ? 'ghost-btn' : 'danger-btn'} btn-sm" data-action="promo-block" data-id="${u.id}" data-blocked="${u.promoBlocked ? 0 : 1}">${u.promoBlocked ? 'Desbloquear promoções' : 'Bloquear promoções (abuso)'}</button></div>
    <p class="muted">Limites do jogador: ${LIM.map(([k, l]) => `${l} ${lim[k] === null ? '—' : money(lim[k])}`).join(' · ')}</p></div>`;
}

/** Bringing the players of the previous platform (Bet62Novo): a dry run first, then the import. */
let novoReport = null;
function novoPanel() {
  const r = novoReport;
  const out = r ? `<div class="table-wrap"><table><tbody>
      <tr><td>${r.dryRun ? '<b>Simulação</b> (nada foi gravado)' : '<b>Importação concluída</b>'}</td><td></td></tr>
      <tr><td>Jogadores no Bet62Novo</td><td class="num">${r.players}</td></tr>
      <tr><td>${r.dryRun ? 'Seriam importados' : 'Importados'}</td><td class="num">${r.imported}</td></tr>
      <tr><td>Já importados antes</td><td class="num">${r.alreadyImported}</td></tr>
      <tr><td>Saldo real transferido</td><td class="num">${money(r.balance)}</td></tr>
      <tr><td>Free bets transferidas</td><td class="num">${money(r.freebets)}</td></tr>
      <tr><td>Documentos KYC</td><td class="num">${r.documents}</td></tr>
      <tr><td>Levantamentos (pendentes)</td><td class="num">${r.withdrawals} (${r.pendingWithdrawals})</td></tr>
      <tr><td>Apostas ainda pendentes no Bet62Novo</td><td class="num">${r.pendingBets}${r.pendingBets ? ' ⚠️ liquide-as lá antes' : ''}</td></tr>
    </tbody></table></div>
    ${r.skipped.length ? `<p class="muted">Não importados (${r.skipped.length}): ${r.skipped.slice(0, 30).map((s) => `${esc(s.email || `#${s.id}`)} — ${esc(s.reason)}`).join(' · ')}${r.skipped.length > 30 ? ' …' : ''}</p>` : ''}` : '';
  return `<div class="panel"><h3>Migração do Bet62Novo</h3>
    <p class="muted">Traz os jogadores da plataforma anterior: contas (entram com a mesma palavra-passe), saldo real, free bets, KYC e levantamentos.
      O Bet62Novo só é lido. Precisa da variável BET62NOVO_DATABASE_URL no Railway. Faça primeiro a simulação e confira os totais.</p>
    <div class="form-actions"><button class="ghost-btn btn-sm" data-action="novo-import" data-dry="1">Simular importação</button>
      <button class="danger-btn btn-sm" data-action="novo-import" data-dry="0">Importar agora</button></div>${out}</div>`;
}

/** Telegram channel: the bot's state, a post to publish, the history and the games posted automatically. */
const TG_TYPE = { custom: 'Publicação', promotion: '🎁 Promoção', bet_ticket: '🎟️ Bilhete' };
const TG_PROMO = { sent: ['open', 'Pré-jogo'], live: ['won', 'Ao vivo'], finished: ['void', 'Finalizado'], deleted: ['void', 'Apagado'], failed: ['lost', 'Falhou'] };
const TG_REASON = { too_soon: 'à espera do intervalo entre publicações', no_candidates: 'nenhum jogo das ligas escolhidas nas próximas 24 h', auto_off: 'publicação automática desligada', no_public_url: 'falta PUBLIC_URL (o endereço do site, para os botões)', telegram_not_configured: 'Telegram não configurado' };
const TG_TICKET = { sent: ['open', 'Em jogo'], won: ['won', 'Ganho'], lost: ['lost', 'Perdido'], void: ['void', 'Anulado'], failed: ['lost', 'Falhou'] };
const TG_TICKET_REASON = { not_enough_games: 'não há jogos suficientes com essas odds na janela escolhida', tickets_off: 'bilhetes desligados', not_time: 'fora dos horários' };
function ticketsPanel(c, tickets) {
  return `<form class="panel" data-form="tg-tickets"><h3>Bilhetes sugeridos (só para o Telegram)</h3>
    <p class="muted">Nos horários escolhidos (hora de Lisboa) é montada uma múltipla com os favoritos de jogos de futebol diferentes, das ligas principais primeiro,
      com uma aposta de exemplo e o retorno. <b>Não é feita nenhuma aposta</b>: é só publicado. O botão do Telegram põe as seleções no boletim do site.
      A mensagem marca depois cada jogo ✅ / ❌ e o resultado do bilhete.</p>
    <div class="form-actions"><label class="adm-switch"><input type="checkbox" name="on"${c.on ? ' checked' : ''}> Publicar automaticamente nos horários</label></div>
    <div class="form-grid three">
      <div class="field"><label>Horários (HH:MM, separados por vírgula)</label><input name="times" value="${esc(c.times.join(', '))}" placeholder="12:00, 18:00"></div>
      <div class="field"><label>Jogos por bilhete</label><input name="legs" type="number" min="2" max="8" value="${c.legs}"></div>
      <div class="field"><label>Odd mínima por jogo</label><input name="minOdds" inputmode="decimal" value="${c.minOdds}"></div>
      <div class="field"><label>Odd máxima por jogo</label><input name="maxOdds" inputmode="decimal" value="${c.maxOdds}"></div>
      <div class="field"><label>Aposta de exemplo (€)</label><input name="stake" inputmode="decimal" value="${c.stake}"></div>
      <div class="field"><label>Jogos a começar nas próximas (horas)</label><input name="hours" type="number" min="1" max="48" value="${c.hours}"></div>
    </div>
    <div class="form-actions"><button class="primary-btn">Guardar</button><button type="button" class="ghost-btn" data-action="tg-ticket">Gerar e publicar um bilhete agora</button></div>
    ${tickets.length ? `<div class="table-wrap"><table><thead><tr><th>Publicado</th><th>Jogos</th><th>Odd</th><th>Aposta → retorno</th><th>Estado</th></tr></thead><tbody>
      ${tickets.map((t) => `<tr><td>${fmtDateTime(t.createdAt)}${t.slot ? `<br><small class="muted">${esc(t.slot)}</small>` : ''}</td>
        <td>${t.legs.length ? t.legs.map((l) => `${esc(l.home)} x ${esc(l.away)} <small class="muted">(${l.code === '1' ? '1' : l.code === '2' ? '2' : 'X'} · ${fmtOdds(l.odds)})</small>`).join('<br>') : '—'}</td>
        <td class="num">${t.odds ? fmtOdds(t.odds) : '—'}</td><td class="num">${t.stake ? `${money(t.stake)} → ${money(t.stake * t.odds)}` : '—'}</td>
        <td><span class="pill ${(TG_TICKET[t.status] || ['void'])[0]}">${(TG_TICKET[t.status] || [0, t.status])[1]}</span>${t.error ? `<br><small class="muted">${esc(t.error)}</small>` : ''}</td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">Ainda nenhum bilhete.</p>'}</form>`;
}
function adminTelegram({ status: st, posts = [], promos = [], tickets = [] }) {
  if (!st.enabled) {
    return `<div class="panel"><h3>Telegram</h3><p class="muted">Não configurado. No Railway, defina <b>TELEGRAM_BOT_TOKEN</b> (o bot criado no @BotFather)
      e <b>TELEGRAM_CHANNEL_ID</b> (@canal ou o id -100… de um canal privado). O bot tem de ser administrador do canal, com permissão para publicar.</p></div>`;
  }
  const last = st.lastTick?.result;
  const lastText = st.lastTick ? (st.lastTick.error ? `erro: ${st.lastTick.error}` : last?.action === 'posted' ? `publicou o jogo #${last.eventId} (${last.status === 'sent' ? 'enviado' : `falhou: ${last.error || ''}`})` : TG_REASON[last?.reason] || last?.reason || '—') : 'ainda não correu';
  return `<div class="panel"><h3>Canal ${esc(st.channel)}</h3>
    <p class="muted">Publicação automática: um jogo de futebol das ligas principais de cada vez (no mínimo ${st.gapMinutes} min entre jogos), com as odds 1X2 e Ambas marcam em botões que abrem o jogo no site.
      A mesma mensagem passa a <b>AO VIVO</b> com o resultado, a <b>FINALIZADO</b> no fim, e é apagada ${st.deleteMinutes} min depois.</p>
    ${st.production ? '' : '<p class="muted">⚠️ Este não é o ambiente de produção do Railway: a publicação automática não corre aqui.</p>'}
    <div class="form-actions"><label class="adm-switch"><input type="checkbox" data-action="tg-auto"${st.auto ? ' checked' : ''}> Publicação automática</label>
      <button class="ghost-btn btn-sm" data-action="tg-promote">Publicar o próximo jogo agora</button></div>
    <p class="muted">Última verificação: ${esc(lastText)}${st.lastTick ? ` (${fmtDateTime(st.lastTick.at)})` : ''}</p></div>
  ${ticketsPanel(st.tickets, tickets)}
  <form class="panel" data-form="tg-post"><h3>Nova publicação</h3>
    <div class="form-grid">
      <div class="field"><label>Tipo</label><select name="type">${Object.entries(TG_TYPE).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
      <div class="field"><label>Título</label><input name="title" required maxlength="200"></div>
      <div class="field wide"><label>Texto</label><textarea name="body" required rows="5" maxlength="3500"></textarea></div>
      <div class="field"><label>Botão (opcional)</label><input name="ctaText" maxlength="60" placeholder="APOSTAR AGORA"></div>
      <div class="field"><label>Link do botão</label><input name="ctaUrl" type="url" placeholder="https://…"></div>
    </div>
    <div class="form-actions"><button class="primary-btn">Publicar no Telegram</button></div></form>
  <div class="panel"><h3>Jogos publicados automaticamente</h3>${promos.length ? `<div class="table-wrap"><table><thead><tr><th>Jogo</th><th>Competição</th><th>Início</th><th>Estado</th><th>Publicado</th></tr></thead><tbody>
    ${promos.map((p) => `<tr><td>${esc(p.game)}</td><td>${esc(p.competition || '')}${p.tier ? ` <small class="muted">(${esc(p.tier)})</small>` : ''}</td><td>${fmtDateTime(p.startTime)}</td>
      <td><span class="pill ${(TG_PROMO[p.status] || ['void'])[0]}">${(TG_PROMO[p.status] || [0, p.status])[1]}</span>${p.error ? `<br><small class="muted">${esc(p.error)}</small>` : ''}</td><td>${fmtDateTime(p.createdAt)}</td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">Ainda nenhum.</p>'}</div>
  <div class="panel"><h3>Publicações</h3>${posts.length ? `<div class="table-wrap"><table><thead><tr><th>Tipo</th><th>Título</th><th>Por</th><th>Estado</th><th>Data</th></tr></thead><tbody>
    ${posts.map((p) => `<tr><td>${TG_TYPE[p.type] || esc(p.type)}</td><td>${esc(p.title)}</td><td>${esc(p.created_by || '')}</td>
      <td><span class="pill ${p.status === 'sent' ? 'won' : 'lost'}">${p.status === 'sent' ? 'Enviada' : 'Falhou'}</span>${p.error ? `<br><small class="muted">${esc(p.error)}</small>` : ''}</td><td>${fmtDateTime(p.created_at)}</td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">Ainda nenhuma.</p>'}</div>`;
}

/** Promotional campaigns by email / SMS (Brevo): a message to the players who accept promotions. */
const CP_TEMPLATES = {
  freebet: ['🎁 {nome}, tem uma FreeBet à sua espera', 'Olá {nome},\n\nPreparámos uma FreeBet para si. Entre na sua conta e use-a na aposta que quiser.\n\nBoa sorte!', 'VER PROMOÇÃO'],
  freespins: ['🎰 Free Spins grátis para si, {nome}', 'Olá {nome},\n\nTem Free Spins à sua espera no casino. Escolha o jogo e comece a rodar.\n\nBoa sorte!', 'JOGAR AGORA'],
  deposito: ['💶 Bónus no seu próximo depósito', 'Olá {nome},\n\nFaça um depósito hoje e receba um bónus extra para apostar.\n\nConsulte as condições na página de promoções.', 'DEPOSITAR'],
  boost: ['🚀 Odds aumentadas nas múltiplas', 'Olá {nome},\n\nAs suas apostas múltiplas pagam mais: o boost aumenta o ganho conforme o número de seleções.', 'APOSTAR AGORA'],
  volta: ['Sentimos a sua falta, {nome}', 'Olá {nome},\n\nHá jogos novos todos os dias e promoções à sua espera. Volte e veja o que preparámos para si.', 'VOLTAR À BET62'],
};
const CP_STATUS = { sending: ['open', 'A enviar'], sent: ['won', 'Enviada'], failed: ['lost', 'Falhou'] };
function adminCampaigns({ status: st, segments, optedIn, campaigns = [] }) {
  const site = location.origin;
  const off = !st.email && !st.sms;
  return `<div class="panel"><h3>Campanhas por email, SMS e telemóvel</h3>
    ${off ? `<p class="muted">⚠️ Brevo não configurado. No Railway, defina <b>BREVO_API_KEY</b> (Brevo → SMTP &amp; API → API Keys) e <b>BREVO_SENDER_EMAIL</b>
      (um remetente verificado no Brevo, por exemplo promocoes@o-seu-dominio). Para SMS, também <b>BREVO_SMS_SENDER</b> (nome até 11 letras, ex.: BET62).</p>`
      : `<p class="muted">Email: ${st.email ? `ligado (${esc(st.sender)})` : 'desligado'} · SMS: ${st.sms ? 'ligado' : 'desligado (defina BREVO_SMS_SENDER)'}</p>`}
    <p class="muted">Recebem todos os registados que aceitaram promoções, tenham ou não depositado (email: <b>${optedIn.email}</b> · SMS: <b>${optedIn.sms}</b> · telemóvel: <b>${optedIn.push ?? 0}</b> de <b>${optedIn.registered ?? '—'}</b> registados).
      As notificações no telemóvel vão para quem ativou os avisos e aceitou promoções no telemóvel (Perfil → Notificações), sem custos, também só entre as 09:00 e as 21:00.
      O site pergunta a cada jogador se quer receber promoções por email e SMS (quem responde "Agora não" volta a ser perguntado 30 dias depois). Contas em autoexclusão ou banidas nunca recebem.
      Cada email leva o aviso 18+ e um link para deixar de receber. O plano grátis do Brevo envia até 300 emails por dia; os SMS são pagos com créditos Brevo e só saem entre as 09:00 e as 21:00.
      Use <b>{nome}</b> no texto para o primeiro nome do jogador.</p>
    <div class="form-actions"><button class="ghost-btn btn-sm" data-action="cp-check">Verificar configuração do Brevo</button></div><div id="cpCheck"></div></div>
  <form class="panel" data-form="campaign" id="cpForm"><h3>Nova campanha</h3>
    <div class="form-grid three">
      <div class="field"><label>Canal</label><select name="channel" data-cp="1"><option value="email">Email</option><option value="sms"${st.sms ? '' : ' disabled'}>SMS${st.sms ? '' : ' (não configurado)'}</option><option value="push"${st.push ? '' : ' disabled'}>Notificação no telemóvel</option></select></div>
      <div class="field"><label>Público</label><select name="segment" data-cp="1">${Object.entries(segments).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></div>
      <div class="field"><label>X dias (sem apostas / registados)</label><input name="days" type="number" min="1" max="365" value="7" data-cp="1"></div>
    </div>
    <p class="cp-count" id="cpCount">A contar…</p>
    <div class="form-grid">
      <div class="field"><label>Modelo (opcional)</label><select name="template" data-cp="tpl"><option value="">— Escrever do zero —</option>
        <option value="freebet">FreeBet</option><option value="freespins">Free Spins casino</option><option value="deposito">Bónus de depósito</option><option value="boost">Boost de múltiplas</option><option value="volta">Jogadores inativos</option></select></div>
      <div class="field cp-email cp-push"><label id="cpSubjectLabel">Assunto</label><input name="subject" maxlength="150"></div>
      <div class="field wide"><label>Mensagem</label><textarea name="body" rows="7" maxlength="5000" required></textarea><small class="muted" id="cpChars"></small></div>
      <div class="field cp-email"><label>Botão (opcional)</label><input name="ctaText" maxlength="60" placeholder="VER PROMOÇÃO"></div>
      <div class="field cp-email cp-push"><label id="cpLinkLabel">Link do botão</label><input name="ctaUrl" value="${esc(site)}/#/promocoes"></div>
      <div class="field cp-sms" hidden><label>Telefone para o teste</label><input name="testPhone" placeholder="+351 9…"></div>
    </div>
    <div class="form-actions"><button type="button" class="ghost-btn" data-action="cp-test">Enviar teste para mim</button><button class="primary-btn">Enviar campanha</button></div></form>
  <div class="panel"><h3>Campanhas enviadas</h3>${campaigns.length ? `<div class="table-wrap"><table><thead><tr><th>Data</th><th>Canal</th><th>Mensagem</th><th>Público</th><th>Enviados</th><th>Estado</th></tr></thead><tbody>
    ${campaigns.map((c) => `<tr><td>${fmtDateTime(c.createdAt)}<br><small class="muted">${esc(c.createdBy || '')}</small></td><td>${c.channel === 'sms' ? 'SMS' : c.channel === 'push' ? 'Telemóvel' : 'Email'}</td>
      <td>${esc(c.subject || c.body.slice(0, 60))}</td><td>${esc(segments[c.segment] || c.segment)}${['inactive', 'new'].includes(c.segment) ? ` <small class="muted">(${c.days} dias)</small>` : ''}</td>
      <td class="num">${c.sent} / ${c.total}${c.failed ? `<br><small class="muted">${c.failed} falharam</small>` : ''}</td>
      <td><span class="pill ${(CP_STATUS[c.status] || ['void'])[0]}">${(CP_STATUS[c.status] || [0, c.status])[1]}</span>${c.error ? `<br><small class="muted">${esc(c.error)}</small>` : ''}</td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">Ainda nenhuma.</p>'}</div>`;
}
const campaignBody = (form) => {
  const d = formData(form);
  return { channel: d.channel, segment: d.segment, days: d.days, subject: d.subject, body: d.body, ctaText: d.ctaText, ctaUrl: d.ctaUrl, testPhone: d.testPhone };
};
let cpTimer = null;
function campaignCount() {
  const form = $('#cpForm');
  if (!form) return;
  const ch = form.channel.value, sms = ch === 'sms', push = ch === 'push';
  // each field shows on the channels its classes name (cp-email, cp-sms, cp-push)
  $$('.cp-email, .cp-sms, .cp-push', form).forEach((el) => { el.hidden = !el.classList.contains(`cp-${ch}`); });
  $('#cpSubjectLabel').textContent = push ? 'Título da notificação (até 65)' : 'Assunto';
  $('#cpLinkLabel').textContent = push ? 'Abre em (ao tocar)' : 'Link do botão';
  form.subject.maxLength = push ? 65 : 150;
  form.body.maxLength = push ? 180 : sms ? 300 : 5000;
  form.days.closest('.field').hidden = !['inactive', 'new'].includes(form.segment.value);
  $('#cpChars').textContent = sms ? `${form.body.value.length} caracteres (até 160 = 1 SMS; acentos contam mais)` : push ? `${form.body.value.length} / 180 caracteres` : '';
  clearTimeout(cpTimer);
  cpTimer = setTimeout(async () => {
    try {
      const { count } = await api('/api/admin/campaigns/count', { method: 'POST', body: { channel: form.channel.value, segment: form.segment.value, days: form.days.value } });
      $('#cpCount').innerHTML = `Vai para <b>${count}</b> jogador(es).`;
      form.dataset.count = count;
    } catch (err) { $('#cpCount').textContent = err.message; }
  }, 200);
}

/** Players whose identity documents wait for validation (top of the players tab). */
function kycPendingPanel(list = []) {
  if (!list.length) return '<div class="panel"><h3>Verificações KYC pendentes</h3><p class="muted">Nenhum documento à espera de validação.</p></div>';
  return `<div class="panel kyc-queue"><h3>Verificações KYC pendentes <span class="pill pending">${list.length}</span></h3>
    <div class="table-wrap"><table><thead><tr><th>Jogador</th><th>Email</th><th>Enviado</th><th></th></tr></thead><tbody>
    ${list.map((u) => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${esc(fmtDateTime(u.kycSentAt))}</td>
      <td><button class="primary-btn btn-sm" data-action="user-detail" data-id="${u.id}">Ver documentos</button></td></tr>`).join('')}
    </tbody></table></div></div>`;
}

// Audit trail: every mutating admin action (who, what, when), sensitive values redacted.
function adminAudit(d) {
  const rows = d.entries || [];
  return `<div class="panel"><div class="section-head"><h3>Registo de auditoria</h3><span class="pill">${rows.length}</span></div>
    <p class="muted">Ações do painel que alteram dados (créditos, banimentos, liquidações, configurações, levantamentos…), com autor, data, detalhe e IP. Valores sensíveis são ocultados.</p>
    ${rows.length ? `<div class="table-wrap"><table><thead><tr><th>Data</th><th>Admin</th><th>Ação</th><th>Detalhe</th><th>IP</th></tr></thead><tbody>
      ${rows.map((e) => `<tr><td>${esc(fmtDateTime(e.at))}</td><td>${esc(e.admin || '—')}</td><td><code>${esc(e.method)} ${esc(e.path)}</code></td><td><small class="muted">${esc(e.detail || '')}</small></td><td><small class="muted">${esc(e.ip || '')}</small></td></tr>`).join('')}
    </tbody></table></div>` : '<div class="panel empty">Sem registos ainda.</div>'}</div>`;
}

// Bot/scanner sign-ups with no activity (reserved email domain or name "Test User") — safe to remove.
function junkPanel(list = []) {
  if (!list.length) return '';
  const sample = list.slice(0, 8);
  return `<div class="panel"><h3>Contas de teste sem atividade <span class="pill pending">${list.length}</span></h3>
    <p class="muted">Contas vazias (saldo €0, sem depósitos, apostas ou jogadas) com email de domínio reservado (ex.: <code>@example.com</code>) ou nome "Test User" — criadas por bots/scanners no registo. Apagar não afeta nenhum cliente real.</p>
    <div class="table-wrap"><table><thead><tr><th>ID</th><th>Nome</th><th>Email</th><th>Criada</th></tr></thead><tbody>
    ${sample.map((u) => `<tr><td>${u.id}</td><td>${esc(u.name || '')}</td><td>${esc(u.email || '')}</td><td>${esc(fmtDateTime(u.createdAt))}</td></tr>`).join('')}
    </tbody></table></div>
    ${list.length > sample.length ? `<p class="muted">… e mais ${list.length - sample.length}.</p>` : ''}
    <div class="form-actions"><button class="ghost-btn" data-action="purge-junk" data-n="${list.length}">🧹 Apagar ${list.length} conta(s) de teste</button></div></div>`;
}

/** One identity document: its picture (or the PDF to open), and Validar / Rejeitar. */
function kycDocCard(x) {
  const file = `/api/admin/kyc/${x.id}/file`;
  const preview = /^image\//.test(x.mimeType || '')
    ? `<a href="${file}" target="_blank" rel="noopener"><img class="kyc-img" src="${file}" alt="${esc(x.kind)}" loading="lazy"></a>`
    : `<a class="kyc-pdf" href="${file}" target="_blank" rel="noopener">📄 Abrir ${esc(x.fileName)}</a>`;
  return `<div class="kyc-doc ${x.status}">
    ${preview}
    <div class="kyc-meta"><b>${esc(x.kind)}</b><small class="muted">${esc(x.fileName)} · ${Math.round(x.size / 1024)} KB · enviado ${esc(fmtDateTime(x.createdAt))}</small>
      <span class="pill ${x.status}">${KYC_LABEL[x.status] || x.status}</span>${x.reviewedAt ? ` <small class="muted">decidido ${esc(fmtDateTime(x.reviewedAt))}</small>` : ''}</div>
    <div class="form-actions"><button class="primary-btn btn-sm" data-action="kyc-doc" data-doc="${x.id}" data-status="approved"${x.status === 'approved' ? ' disabled' : ''}>Validar</button>
      <button class="danger-btn btn-sm" data-action="kyc-doc" data-doc="${x.id}" data-status="rejected"${x.status === 'rejected' ? ' disabled' : ''}>Rejeitar</button></div>
  </div>`;
}

const FS_LABEL = { active: 'Ativa', closed: 'Terminada', expired: 'Expirada', cancelled: 'Cancelada' };
const FS_PILL = { active: 'won', closed: '', expired: 'void', cancelled: 'lost' };
/** A player's free spins: each grant, how many are left, their value and what was won. */
function freeSpinsPanel(list) {
  const fs = list || [];
  if (!fs.length) return '<div class="panel"><h3>Free Spins</h3><p class="muted">Este jogador ainda não recebeu Free Spins.</p></div>';
  const left = fs.filter((s) => s.status === 'active').reduce((a, s) => a + s.spinsLeft, 0);
  return `<div class="panel"><div class="section-head"><h3>Free Spins</h3>${left ? `<span class="pill won">${left} por jogar</span>` : ''}</div>
    <div class="table-wrap"><table><thead><tr><th>#</th><th>Estado</th><th class="num">Rodadas</th><th class="num">Por jogar</th><th class="num">Valor/rodada</th><th class="num">Ganho</th><th>Expira</th><th>Recebida</th><th></th></tr></thead><tbody>
      ${fs.map((s) => `<tr><td>${s.id}</td><td><span class="pill ${FS_PILL[s.status] ?? ''}">${FS_LABEL[s.status] || s.status}</span></td>
        <td class="num">${s.spins}</td><td class="num">${s.status === 'active' ? s.spinsLeft : 0}</td><td class="num">${money(s.value)}</td><td class="num">${money(s.won)}</td>
        <td>${esc(fmtDateTime(s.expiresAt))}</td><td>${esc(fmtDateTime(s.createdAt))}</td>
        <td>${s.status === 'active' ? `<button class="ghost-btn btn-sm danger" data-action="fs-cancel" data-id="${s.id}">Remover</button>` : ''}</td></tr>`).join('')}
    </tbody></table></div></div>`;
}

function userDetailView(d) {
  const u = d.user;
  const deposits = d.transactions.filter((t) => t.type === 'deposit');
  const docs = d.documents.length
    ? `<div class="kyc-docs">${d.documents.map(kycDocCard).join('')}</div>
      <div class="form-actions"><button class="primary-btn btn-sm" data-action="kyc-account" data-id="${u.id}" data-status="approved">Aprovar verificação da conta</button>
        <button class="danger-btn btn-sm" data-action="kyc-account" data-id="${u.id}" data-status="rejected">Rejeitar verificação da conta</button></div>`
    : '<p class="muted">O jogador ainda não enviou documentos.</p>';
  const wd = d.withdraw;
  const canWithdraw = wd ? `<p class="${wd.eligible ? 'ok-text' : 'muted'}">Levantamentos: ${wd.eligible ? 'desbloqueados' : esc(wd.message)}</p>` : '';
  const a = d.affiliate;
  const e = a?.earnings;
  const affPanel = a ? `<div class="panel"><h3>Afiliado ${a.model === 'revshare' ? '· NGR 20%' : '· modelo antigo'} <span class="pill ${a.status === 'active' ? 'won' : 'lost'}">${esc(AFF_STATUS[a.status] || a.status)}</span></h3>
      <div class="aff-link"><code>${esc(a.link)}</code><button class="ghost-btn btn-sm" type="button" data-action="aff-copy" data-link="${esc(a.link)}">Copiar link</button></div>
      <div class="user-sums">
        <div><small>Visitas ao link</small><strong>${a.clicks}</strong></div>
        <div><small>Pessoas registadas</small><strong>${a.referrals}</strong></div>
        ${e ? `<div><small>Este mês (estimativa)</small><strong>${money(Number(e.current?.commission || 0))}</strong></div>
        <div><small>A receber</small><strong>${money(Number(e.toReceive))}</strong></div>
        <div><small>Já pago</small><strong>${money(Number(e.paid))}</strong></div>` : ''}
      </div>
      <p>Levantamentos do afiliado: ${a.withdrawOk ? '<span class="pill won">Liberados</span>' : '<span class="pill lost">Bloqueados</span>'}</p>
      <div class="form-actions">${a.withdrawOk
        ? `<button class="danger-btn btn-sm" data-action="aff-withdrawals" data-id="${u.id}" data-allowed="0">Bloquear levantamentos</button>`
        : `<button class="primary-btn btn-sm" data-action="aff-withdrawals" data-id="${u.id}" data-allowed="1">Liberar levantamentos</button>`}</div>
      <p class="muted">Um afiliado só pode levantar depois de liberar aqui (ou em Afiliados). As outras regras de levantamento continuam a aplicar-se.</p></div>` : '';
  return `<div class="form-actions"><button class="ghost-btn btn-sm" data-action="user-back">‹ Utilizadores</button></div>
    <div class="panel"><h3>${esc(u.name)} ${u.banned ? '<span class="pill lost">Banido</span>' : ''}</h3>
      <p>${esc(u.email)}${u.phone ? ` · ${esc(u.phone)}` : ''} · nascido em ${esc(u.birthdate || '—')} · registo ${esc(fmtDateTime(u.createdAt))}</p>
      <div class="user-sums">
        <div><small>Saldo</small><strong>${money(u.balance)}</strong></div>
        ${u.inCasino !== null && u.inCasino !== undefined ? `<div title="Jogo aberto: o saldo está no casino enquanto joga e volta quando sai."><small>No casino agora</small><strong>${typeof u.inCasino === 'number' ? money(u.inCasino) : esc(u.inCasino)}</strong></div>` : ''}
        <div><small>FreeBets</small><strong>${money(u.freebet)}</strong></div>
        <div title="Rodadas grátis por jogar agora (promoções ativas, por expirar)."><small>Free Spins</small><strong>${(d.freeSpins || []).filter((s) => s.status === 'active').reduce((a, s) => a + s.spinsLeft, 0)}</strong></div>
        <div><small>Depósitos</small><strong>${money(d.totals.deposits)}</strong></div><div><small>Levantamentos</small><strong>${money(d.totals.withdrawals)}</strong></div>
        <div><small>Apostado</small><strong>${money(d.totals.staked)}</strong></div><div><small>Prémios</small><strong>${money(d.totals.payouts)}</strong></div>
        <div title="Soma das transferências para o casino e das que voltaram. A diferença é o que perdeu (ou ganhou) nas slots."><small>Casino: enviado / voltou</small><strong>${money(d.totals.casinoOut)} / ${money(d.totals.casinoIn)}</strong></div>
      </div>
      <div class="user-acts big">
        <button class="ua wallet" data-action="user-balance" data-id="${u.id}" data-name="${esc(u.name)}" data-balance="${u.balance}" title="Ajustar saldo">${ICON.wallet}</button>
        <button class="ua gift" data-action="user-freebet" data-id="${u.id}" data-name="${esc(u.name)}" data-freebet="${u.freebet}" title="FreeBet / Free Spins">${ICON.gift}</button>
        ${u.role === 'admin' ? '' : `<button class="ua ban${u.banned ? ' on' : ''}" data-action="user-ban" data-id="${u.id}" data-name="${esc(u.name)}" data-banned="${u.banned ? 1 : 0}" title="${u.banned ? 'Desbanir' : 'Banir'}">${ICON.ban}</button>`}
      </div>
    </div>
    ${userPromosPanel(d)}
    ${freeSpinsPanel(d.freeSpins)}
    ${affPanel}
    <div class="panel"><h3>Verificação de identidade (KYC) <span class="pill ${u.kycStatus}">${KYC_LABEL[u.kycStatus] || u.kycStatus}</span></h3>${docs}${canWithdraw}</div>
    <div class="panel"><h3>Apostas <small class="muted">${d.bets.length}</small></h3>${d.bets.length ? d.bets.map((b) => betCard(b)).join('') : '<p class="muted">Sem apostas.</p>'}</div>
    <div class="panel"><h3>Depósitos <small class="muted">${deposits.length}</small></h3>${deposits.length ? `<div class="table-wrap"><table><tbody>${deposits.map((t) => `<tr><td>${esc(fmtDateTime(t.createdAt))}</td><td>${esc(t.description)}</td><td class="num">${money(t.amount)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Sem depósitos.</p>'}</div>
    <div class="panel"><h3>Levantamentos <small class="muted">${d.withdrawals.length}</small></h3>${d.withdrawals.length ? `<div class="table-wrap"><table><tbody>${d.withdrawals.map((w) => `<tr><td>${esc(fmtDateTime(w.createdAt))}</td><td>${esc(w.iban)}</td><td><span class="pill ${w.status}">${STATUS_LABEL[w.status] || w.status}</span></td><td class="num">${money(w.amount)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Sem levantamentos.</p>'}</div>
    <div class="panel"><h3>Movimentos da carteira</h3>${d.transactions.length ? `<div class="table-wrap"><table><thead><tr><th>Data</th><th>Tipo</th><th>Descrição</th><th class="num">Valor</th><th class="num">Saldo</th></tr></thead><tbody>${d.transactions.map((t) => `<tr><td>${esc(fmtDateTime(t.createdAt))}</td><td>${TX_LABEL[t.type] || t.type}</td><td>${esc(t.description)}</td><td class="num">${money(t.amount)}</td><td class="num">${money(t.balanceAfter)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Sem movimentos.</p>'}</div>`;
}

function betCard(b, { showUser = false, settle = false } = {}) {
  // Manual settlement (Apostas tab): each open leg gets a result to pick.
  const manual = settle && b.status === 'open';
  const legPick = (l) => (manual && l.status === 'open' ? `<select class="leg-pick" data-leg="${l.id}" aria-label="Resultado da seleção">
      <option value="">— Resultado —</option><option value="won">Ganha</option><option value="lost">Perdida</option><option value="void">Anulada</option></select>` : '');
  return `<div class="bet-card" data-bet="${b.id}">
    <div class="bet-card-head"><span>#${b.id} · ${b.type === 'multiple' ? `Múltipla (${b.legs.length})` : b.type === 'builder' ? `Criador de apostas (${b.legs.length})` : 'Simples'} · ${esc(fmtDateTime(b.createdAt))}${showUser ? ` · ${esc(b.email)}` : ''}</span><span class="pill ${b.status}">${STATUS_LABEL[b.status]}</span></div>
    ${b.legs.map((l) => `<div class="bet-leg"><div>${esc(l.match)}<small>${esc(l.competition)} · ${esc(l.marketName && l.market !== '1x2' ? `${l.marketName}: ` : '')}${esc(l.label || CODE_LABEL[l.code])}${l.score ? ` · ${esc(l.score)}` : ''}${l.eventStatus ? ` · evento ${esc(STATUS_LABEL[l.eventStatus] || l.eventStatus)}` : ''}</small></div><div class="num"><b class="gold">${fmtOdds(l.odds)}</b><br><span class="pill ${l.status}">${STATUS_LABEL[l.status]}</span>${legPick(l)}</div></div>`).join('')}
    <div class="bet-card-foot"><span>Aposta <strong>${money(b.stake)}</strong></span><span>Cotação <strong>${fmtOdds(b.totalOdds)}</strong></span>
      <span>${b.status === 'open' ? 'Retorno potencial' : 'Pago'} <strong class="${b.status === 'won' ? 'green' : ''}">${money(b.status === 'open' ? b.potential : b.payout)}</strong></span></div>
    ${b.manual ? `<small class="muted">Liquidado manualmente em ${esc(fmtDateTime(b.manual.at))}${b.manual.note ? ` · ${esc(b.manual.note)}` : ''}</small>` : ''}
    ${manual ? `<div class="form-actions bet-settle">
      <button class="primary-btn btn-sm" data-action="bet-settle" data-id="${b.id}">Liquidar com os resultados escolhidos</button>
      <button class="ghost-btn btn-sm" data-action="bet-settle-all" data-id="${b.id}" data-result="won">Bilhete ganho</button>
      <button class="ghost-btn btn-sm" data-action="bet-settle-all" data-id="${b.id}" data-result="lost">Bilhete perdido</button>
      <button class="danger-btn btn-sm" data-action="bet-settle-all" data-id="${b.id}" data-result="void">Anular (devolver aposta)</button>
    </div>` : ''}
    ${settle && ['won', 'lost', 'void'].includes(b.status) ? `<div class="form-actions bet-settle">
      <button class="ghost-btn btn-sm" data-action="bet-reopen" data-id="${b.id}">↩ Reabrir (voltar a "em aberto")</button>
    </div>` : ''}
  </div>`;
}

/** Sends a manual settlement: { legId: 'won' | 'lost' | 'void' } for the ticket's open legs. */
async function settleTicket(id, legs, label) {
  if (!Object.keys(legs).length) { toast('Escolha um resultado', 'Defina o resultado de pelo menos uma seleção.', 'error'); return; }
  const note = prompt(`${label}\n\nMotivo (opcional, fica registado):`, '');
  if (note === null) return;
  try {
    const r = await api(`/api/admin/bets/${id}/settle`, { method: 'POST', body: { legs, note } });
    toast(`Bilhete #${id}`, r.status === 'open' ? 'Resultados guardados; ainda há seleções em aberto.' : `${STATUS_LABEL[r.status]}${r.paid ? ` · pago ${money(r.paid)}` : ''}`);
    loadTab();
  } catch (err) { toast('Erro', err.message, 'error'); }
}

// ---------- login ----------

function loginView(error = '') {
  return `<div class="adm-login"><form class="adm-login-card" data-form="login" novalidate>
    <div class="adm-login-head"><div class="adm-shield">${adminIcon('shield', 27)}</div><div class="brand-word">BET<span>62</span></div><p>Painel Administrativo</p><small class="adm-login-note">Acesso restrito à equipa de operações</small></div>
    <div class="form-error${error ? '' : ' hidden'}">${esc(error)}</div>
    <div class="field"><label>Email</label><input name="email" type="email" required autocomplete="username" placeholder="admin@seudominio.com"></div>
    <div class="field"><label>Palavra-passe</label><input name="password" type="password" required autocomplete="current-password" placeholder="••••••••"></div>
    <button class="primary-btn adm-login-btn">Entrar no painel <span>${adminIcon('arrow', 16)}</span></button>
    <a class="adm-back" href="/"><span>${adminIcon('home', 14)}</span>Voltar ao site</a>
  </form></div>`;
}

// ---------- layout ----------

function shell() {
  const tab = TABS.find((t) => t.id === state.tab) || TABS[0];
  const pending = state.stats?.pendingWithdrawals || 0;
  const link = (t) => `<button class="adm-nav${t.id === state.tab ? ' active' : ''}" data-tab="${t.id}"><span class="adm-icon">${adminIcon(t.icon)}</span><span class="grow">${esc(t.label)}</span>${t.id === 'levantamentos' && pending ? `<b class="adm-badge">${pending}</b>` : ''}</button>`;
  const sections = [...new Set(TABS.map((t) => t.section))];
  const sidebar = `<div class="adm-side-head"><span class="adm-brand-mark">B</span><div class="adm-brand-lockup"><span class="brand-word small">BET<span>62</span></span><small>OPERATIONS</small></div><span class="adm-tag">ADMIN</span></div>
    <nav class="adm-side-nav">${sections.map((sec) => `<div class="adm-section">${esc(sec)}</div>${TABS.filter((t) => t.section === sec).map(link).join('')}`).join('')}</nav>
    <div class="adm-side-foot"><div class="adm-user"><span class="adm-user-dot"></span>${esc(state.user?.email || '')}</div><a class="adm-nav" href="/operacao"><span class="adm-icon">${adminIcon('users')}</span><span class="grow">Painel de operação</span></a><a class="adm-nav" href="/"><span class="adm-icon">${adminIcon('home')}</span><span class="grow">Ver o site</span></a><button class="adm-nav" data-action="logout"><span class="adm-icon">${adminIcon('logout')}</span><span class="grow">Sair</span></button></div>`;
  return `<div class="adm">
    <aside class="adm-side" id="admSide">${sidebar}</aside>
    <div class="adm-overlay" data-action="close-menu"></div>
    <main class="adm-main">
      <header class="adm-top"><button class="adm-burger" data-action="open-menu" aria-label="Menu">${adminIcon('menu', 20)}</button>
        <div class="adm-top-title"><span class="adm-top-kicker">BET62 <i>/</i> ADMINISTRAÇÃO</span><h1>${esc(tab.label)}</h1></div>
        <span class="adm-secure-label">${adminIcon('shield', 14)} Área restrita</span>
        <div class="adm-bell-wrap">
          <button class="ghost-btn btn-sm adm-bell" data-action="alerts-toggle" aria-label="Alertas" title="Alertas">🔔<span class="adm-bell-badge hidden" id="admBellBadge">0</span></button>
          <div class="adm-alerts hidden" id="admAlerts">
            <div class="adm-alerts-head"><strong>Alertas</strong><span class="adm-alerts-btns"><button class="ghost-btn btn-sm" data-action="alerts-push" title="Receber no telemóvel">📲 Telemóvel</button><button class="ghost-btn btn-sm" data-action="alerts-read">Marcar lidos</button></span></div>
            <div class="adm-alerts-list" id="admAlertsList"><p class="adm-alerts-empty">Sem alertas recentes.</p></div>
          </div>
        </div>
        <button class="ghost-btn btn-sm adm-refresh" data-action="refresh">${adminIcon('refresh', 15)}<span>Atualizar</span></button></header>
      <div class="adm-body"><div id="adminMain"><div class="loading">A carregar…</div></div></div>
    </main>
    <nav class="adm-bottom">${MOBILE_TABS.map((id) => TABS.find((t) => t.id === id)).map((t) => `<button class="${t.id === state.tab ? 'active' : ''}" data-tab="${t.id}"><span>${adminIcon(t.icon, 18)}</span>${esc(t.label)}</button>`).join('')}
      <button data-action="open-menu"><span>${adminIcon('menu', 18)}</span>Mais</button></nav>
  </div>`;
}

function render() {
  if (!state.user) { $('#app').innerHTML = loginView(); return; }
  $('#app').innerHTML = shell();
  loadTab();
  startAlerts();
  renderAlerts();
}

function go(tab) {
  state.tab = TABS.some((t) => t.id === tab) ? tab : 'painel';
  state.userDetail = null;
  if (location.hash !== `#${state.tab}`) history.replaceState(null, '', `#${state.tab}`);
  // Keep the shell (sidebar, header) in place and only swap the content: navigation is instant,
  // with a light skeleton while the tab's data arrives, instead of rebuilding the whole page.
  if (!state.user || !$('.adm')) { render(); return; }
  syncShellChrome();
  loadTab();
}

/** Update the active nav item and page title without rebuilding the shell. */
function syncShellChrome() {
  const tab = TABS.find((t) => t.id === state.tab) || TABS[0];
  $$('[data-tab]').forEach((el) => {
    if (el.classList.contains('adm-nav') || el.closest('.adm-bottom')) el.classList.toggle('active', el.dataset.tab === state.tab);
  });
  const h1 = $('.adm-top h1'); if (h1) h1.textContent = tab.label;
}

/** A light placeholder shown the instant a tab opens, so navigation never looks frozen. */
function skeleton() {
  return `<div class="adm-skel" aria-hidden="true">
    <div class="adm-skel-row adm-skel-title"></div>
    <div class="adm-skel-cards"><span></span><span></span><span></span><span></span></div>
    <div class="adm-skel-panel"><div class="adm-skel-row"></div><div class="adm-skel-row"></div><div class="adm-skel-row"></div><div class="adm-skel-row"></div></div>
  </div>`;
}

/** Refresh the withdrawals badge in the background, without blocking the tab's own content. */
async function refreshBadge() {
  try {
    const s = await api('/api/admin/stats');
    state.stats = s;
    const badge = $('.adm-nav[data-tab="levantamentos"] .adm-badge');
    if (badge) badge.textContent = s.pendingWithdrawals;
  } catch { /* leave the last value */ }
}

// ---------- tabs ----------

// Site visits: who is on the site now, and the views / visitors of today, yesterday, 7 and 30 days.
const PAGE_NAMES = { inicio: 'Início', desporto: 'Desporto', 'ao-vivo': 'Ao vivo', jogo: 'Página de jogo', casino: 'Casino', promocoes: 'Promoções', perfil: 'Perfil', bonus: 'Bónus VIP', classificacao: 'Classificação' };
function visitsPanel(v) {
  if (!v) return '';
  const n = (x) => Number(x || 0).toLocaleString('pt-PT');
  const max = Math.max(1, ...v.days.map((d) => d.visitors));
  const bars = v.days.map((d) => `<div class="vs-bar" title="${esc(d.day)}: ${n(d.visitors)} visitantes, ${n(d.views)} visualizações"><i data-h="${Math.round((d.visitors / max) * 100)}"></i><small>${esc(d.day.slice(8))}/${esc(d.day.slice(5, 7))}</small></div>`).join('');
  return `<div class="panel" id="visitsPanel"><div class="adm-panel-heading"><div><span class="adm-eyebrow">SITE</span><h3>Visitas</h3></div>
      <span class="adm-panel-count"><span class="vs-dot"></span>${n(v.online.now)} agora</span></div>
    <div class="adm-cards">
      <div class="adm-card green"><small>Ativos agora</small><strong>${n(v.online.now)}</strong><em>${n(v.online.signed)} com sessão iniciada · últimos 3 min</em></div>
      <div class="adm-card blue"><small>Hoje</small><strong>${n(v.today.visitors)}</strong><em>visitantes · ${n(v.today.views)} visualizações</em></div>
      <div class="adm-card gold"><small>Ontem</small><strong>${n(v.yesterday.visitors)}</strong><em>visitantes · ${n(v.yesterday.views)} visualizações</em></div>
      <div class="adm-card"><small>Últimos 7 / 30 dias</small><strong>${n(v.week.visitors)} / ${n(v.month.visitors)}</strong><em>visitantes diferentes</em></div>
    </div>
    <div class="vs-bars">${bars}</div>
    ${v.online.pages.length ? `<p class="muted">Agora em: ${v.online.pages.map(([p, c]) => `${esc(PAGE_NAMES[p] || p)} ${n(c)}`).join(' · ')}</p>` : ''}
    <p class="muted">Conta só o site (o painel e as contas de administrador não contam). Cada navegador conta como um visitante; não são guardados dados pessoais nem IPs.</p></div>`;
}

/** The bars' heights (set from JS: no inline styles under the CSP). */
function applyVisitBars() { for (const i of document.querySelectorAll('.vs-bar i[data-h]')) i.style.setProperty('height', `${Math.max(2, Number(i.dataset.h) || 0)}%`); }

function dashboard(s, settle, backups = null, totp = null, visits = null) {
  const card = (icon, label, value, sub = '', tone = '') => `<div class="adm-card ${tone}"><span class="adm-card-icon">${adminIcon(icon, 19)}</span><small>${esc(label)}</small><strong>${esc(value)}</strong>${sub ? `<em>${esc(sub)}</em>` : ''}</div>`;
  const alert = s.pendingWithdrawals ? `<button class="adm-alert" data-tab="levantamentos"><span class="adm-alert-icon">${adminIcon('warning', 17)}</span><span>${s.pendingWithdrawals} levantamento(s) pendente(s) a aguardar aprovação — total ${esc(money(s.pendingWithdrawalAmount))}</span><span class="adm-alert-arrow">→</span></button>` : '';
  const sm = settle?.summary || {};
  const storage = s.storage && !s.storage.persistent
    ? `<div class="adm-alert"><span class="adm-alert-icon">${adminIcon('warning', 17)}</span><span>A base de dados está no disco temporário do servidor (${esc(s.storage.path)}): saldos, apostas e utilizadores são apagados em cada deploy. No Railway, crie um <strong>Volume</strong> neste serviço (Settings → Volumes, por exemplo em /data) e faça redeploy — o servidor passa a usá-lo sozinho.</span></div>`
    : '';
  return `${storage}${alert}
    <div class="adm-overview"><div><span class="adm-eyebrow">CENTRO DE OPERAÇÕES</span><p>Visão geral da atividade e do desempenho da plataforma.</p></div><span class="adm-overview-mark">${adminIcon('chart', 17)} Monitorização</span></div>
    <div class="adm-cards">
      ${card('users', 'Jogadores', s.users, '', 'blue')}
      ${card('ticket', 'Apostas em aberto', s.openBets, money(s.openStake) + ' apostado', 'gold')}
      ${card('coins', 'Receita bruta', money(s.grossRevenue), 'apostas liquidadas', 'green')}
      ${card('wallet', 'Levantamentos pendentes', s.pendingWithdrawals, money(s.pendingWithdrawalAmount), 'red')}
    </div>
    <div class="adm-cards">
      ${card('warning', 'Responsabilidade máxima', money(sm.maxLiability), 'se todas as apostas ganharem', 'red')}
      ${card('scale', 'Liquidadas hoje', sm.settledToday ?? 0, money(sm.stakesSettledToday) + ' apostado', 'blue')}
      ${card('wallet', 'Pago hoje', money(sm.paidToday), '', 'gold')}
      ${card('trend', 'Margem hoje', money(sm.marginToday), '', 'green')}
    </div>
    ${visitsPanel(visits)}
    ${securityPanel(totp)}
    ${backupsPanel(backups)}
    <div class="panel adm-shortcut-panel"><div class="adm-panel-heading"><div><span class="adm-eyebrow">ACESSO RÁPIDO</span><h3>Atalhos de operação</h3></div><span class="adm-panel-count">${TABS.length - 1} atalhos</span></div><div class="adm-shortcuts">
      ${TABS.filter((t) => t.id !== 'painel').map((t) => `<button class="ghost-btn adm-shortcut" data-tab="${t.id}"><span>${adminIcon(t.icon, 16)}</span>${esc(t.label)}<i>${adminIcon('trend', 13)}</i></button>`).join('')}
    </div></div>`;
}

/** The authenticator code field of the sign-in form (added once, when the server asks for it). */
function codeField(form) {
  if ($('input[name="code"]', form)) { $('input[name="code"]', form).focus(); return; }
  const field = document.createElement('div');
  field.className = 'field';
  field.innerHTML = '<label>Código de verificação</label><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000">';
  $('button', form).before(field);
  $('input', field).focus();
}

/** Two-step sign-in of this administrator: on / off, and setting it up with an authenticator app. */
function securityPanel(t) {
  if (!t) return '';
  const setup = state.totpSetup;
  const body = t.on
    ? `<p class="muted">Ativa: para entrar no painel é pedido o código de 6 dígitos da sua app. Para desativar, introduza um código atual.</p>
      <div class="form-actions"><input id="totpCode" inputmode="numeric" maxlength="6" placeholder="Código" class="adm-inline-input"><button class="ghost-btn btn-sm" data-action="totp-disable">Desativar</button></div>`
    : setup
      ? `<p class="muted">1. Na app (Google Authenticator, Microsoft Authenticator…) escolha <b>Introduzir chave de configuração</b> e escreva esta chave — ou, no telemóvel, toque em <a href="${esc(setup.url)}">abrir na app</a>.</p>
        <p class="totp-secret">${esc(setup.secret.replace(/(.{4})/g, '$1 ').trim())}</p>
        <p class="muted">2. Escreva o código de 6 dígitos que a app mostra:</p>
        <div class="form-actions"><input id="totpCode" inputmode="numeric" maxlength="6" placeholder="000000" class="adm-inline-input"><button class="primary-btn btn-sm" data-action="totp-enable">Ativar</button></div>`
      : `<p class="muted">Desligada. Com ela, quem souber a palavra-passe não entra sem o código do seu telemóvel. Se perder o telemóvel: variável <code>ADMIN_2FA_RESET=1</code> no Railway e redeploy.</p>
        <div class="form-actions"><button class="primary-btn btn-sm" data-action="totp-setup">Ativar verificação em dois passos</button></div>`;
  return `<div class="panel"><div class="section-head"><h3>Segurança da conta: verificação em dois passos</h3><span class="pill ${t.on ? 'won' : ''}">${t.on ? 'Ativa' : 'Desligada'}</span></div>${body}</div>`;
}

/** Copies of the database: the day's own, one now, and each to download (to keep somewhere else). */
function backupsPanel(b) {
  if (!b?.enabled) return '';
  const size = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(2)} GB` : `${(n / 1e6).toFixed(1)} MB`);
  const rows = (b.list || []).map((x) => `<tr><td>${esc(x.name)}</td><td>${esc(fmtDateTime(x.at))}</td><td class="num">${esc(size(x.bytes))}</td>
    <td><a class="ghost-btn btn-sm" href="/api/admin/backups/${encodeURIComponent(x.name)}" download>Descarregar</a></td></tr>`).join('');
  return `<div class="panel"><div class="section-head"><h3>Cópias de segurança da base de dados</h3><button class="primary-btn btn-sm" data-action="backup-now">Fazer cópia agora</button></div>
    <p class="muted">Uma cópia por dia (depois das ${b.hour}h), guardadas as últimas ${b.keep} no volume. Descarregue uma de vez em quando e guarde-a fora do servidor
      (computador, Google Drive…): se o volume se perder, é com ela que tudo volta.${b.lastError ? ` <b>Última falhou:</b> ${esc(b.lastError.message)}` : ''}</p>
    ${rows ? `<div class="table-wrap"><table><thead><tr><th>Cópia</th><th>Feita</th><th class="num">Tamanho</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted">Ainda não há cópias.</p>'}</div>`;
}

let liveTimer = null, tsCourt = null, tsCourtId = null, tsCourtSport = 'tennis', lastTheSports = null, tsCourtTimer = null;
// (Re)build the 3D court for the chosen sport and seed it with the match's latest ball.
function buildTsCourt() {
  const host = $('#tsCourt');
  if (!host) return;
  if (tsCourt) { tsCourt.destroy(); tsCourt = null; }
  tsCourt = createCourt3D(host, { sport: tsCourtSport });
  if (!tsCourt) { host.innerHTML = '<p class="muted ts-court-msg">O 3D precisa de WebGL (não disponível neste navegador).</p>'; return; }
  const m = (lastTheSports?.games || []).find((x) => x.id === tsCourtId);
  if (m?.ball) tsCourt.setBall(m.ball);
  startTsCourtFeed();
}
// Feed the open court faster than the 2 s table refresh, so the ball glides like on the live site.
function startTsCourtFeed() {
  clearInterval(tsCourtTimer);
  tsCourtTimer = setInterval(async () => {
    if (!tsCourt || !tsCourtId) return;
    try {
      const d = await api('/api/admin/thesports'); lastTheSports = d;
      const m = (d.games || []).find((x) => x.id === tsCourtId);
      if (m?.ball) tsCourt.setBall(m.ball);
    } catch { /* keep last */ }
  }, 700);
}
function stopTsCourtFeed() { clearInterval(tsCourtTimer); tsCourtTimer = null; }
/** "Corridas de apostas" (daily / weekly / monthly prizes per place) and the VIP programme's margins. */
function racesPanel(rc) {
  const list = (v) => (v || []).join(', ');
  const v = rc.vip || {};
  return `<form class="panel" data-form="races-config">
    <h3>Corridas de apostas e programa VIP</h3>
    <p class="muted">Prémios por lugar, em euros, separados por vírgulas (ex.: <code>100, 50, 25, 10, 10</code> = 1.º €100, 2.º €50…). Deixe vazio para desligar essa corrida (aparece "Nenhuma corrida disponível"). Pontos: €1 apostado com dinheiro real = 1 ponto. No fim de cada dia / semana (segunda a domingo) / mês, os prémios são pagos automaticamente em saldo real.</p>
    <div class="form-grid">
      <label class="field">Corrida diária<input name="daily" value="${esc(list(rc.races.daily))}" placeholder="vazio = desligada"></label>
      <label class="field">Corrida semanal<input name="weekly" value="${esc(list(rc.races.weekly))}" placeholder="vazio = desligada"></label>
      <label class="field">Corrida mensal<input name="monthly" value="${esc(list(rc.races.monthly))}" placeholder="vazio = desligada"></label>
    </div>
    <p class="muted">Programa VIP — margem da casa elegível (base do bónus de subida de escalão e do reembolso), em % do valor apostado:</p>
    <div class="form-grid">
      <label class="field">Casino (%)<input name="casinoEdge" inputmode="decimal" value="${esc(v.casinoEdge ?? 3)}"></label>
      <label class="field">Desporto (%)<input name="sportsEdge" inputmode="decimal" value="${esc(v.sportsEdge ?? 5)}"></label>
    </div>
    <div class="form-actions"><button class="primary-btn">Guardar corridas e VIP</button></div>
  </form>`;
}

/**
 * The team: who signs in to which panel. "Técnico" is this panel (everything); "Operação" is the
 * operations panel at /operacao (players, bets, settlement, risk, withdrawals, promotions, campaigns,
 * affiliates, Telegram) and nothing else. Only this panel manages the team.
 */
function adminTeam({ staff }) {
  const role = (m) => (m.blocked ? '<span class="pill lost">Bloqueado</span>' : m.staff === 'ops' ? '<span class="pill open">Operação</span>' : '<span class="pill won">Técnico</span>');
  const acts = (m) => (m.id === state.user?.id ? '<small class="muted">(a sua conta)</small>' : `<div class="form-actions">
      ${m.blocked || m.staff !== 'ops' ? `<button class="ghost-btn btn-sm" data-action="staff-set" data-id="${m.id}" data-staff="ops" data-name="${esc(m.name)}">Acesso de operação</button>` : ''}
      ${m.blocked || m.staff !== 'full' ? `<button class="ghost-btn btn-sm" data-action="staff-set" data-id="${m.id}" data-staff="full" data-name="${esc(m.name)}">Acesso técnico</button>` : ''}
      ${m.blocked ? '' : `<button class="danger-btn btn-sm" data-action="staff-set" data-id="${m.id}" data-staff="none" data-name="${esc(m.name)}">Bloquear</button>`}</div>`);
  return `<div class="panel"><h3>Dois painéis, dois tipos de acesso</h3>
      <p class="muted"><b>Técnico</b>: este painel (/admin), com tudo — dados ao vivo, mercados, ligas, casino, cópias de segurança, manutenção e a equipa.<br>
      <b>Operação</b>: o painel de operação em <a href="/operacao">/operacao</a> — painel geral, apostas, liquidação, risco, utilizadores, auditoria, levantamentos, promoções, campanhas, afiliados e Telegram. Uma conta de operação não consegue abrir nem usar mais nada.</p>
      <p class="muted">Cada pessoa tem o seu email e palavra-passe; a verificação em dois passos (2FA) é pedida no primeiro acesso. Todas as ações ficam na Auditoria com o email de quem as fez.</p>
      <div class="form-actions"><a class="primary-btn btn-sm" href="/operacao">Abrir o painel de operação</a></div></div>
    <form class="panel" data-form="staff-new"><h3>Novo acesso</h3>
      <div class="form-grid three">
        <div class="field"><label>Nome</label><input name="name" required maxlength="80"></div>
        <div class="field"><label>Email</label><input name="email" type="email" required autocomplete="off"></div>
        <div class="field"><label>Palavra-passe (mín. 10)</label><input name="password" type="password" required minlength="10" autocomplete="new-password"></div>
        <div class="field"><label>Acesso</label><select name="staff"><option value="ops">Operação (/operacao)</option><option value="full">Técnico (tudo)</option></select></div>
      </div>
      <div class="form-actions"><button class="primary-btn">Criar acesso</button></div></form>
    <div class="panel"><h3>Equipa <small class="muted">${staff.length}</small></h3>
      <div class="table-wrap"><table><thead><tr><th>Nome</th><th>Email</th><th>Acesso</th><th>2FA</th><th>Criado</th><th></th></tr></thead><tbody>
      ${staff.map((m) => `<tr><td>${esc(m.name)}</td><td>${esc(m.email)}</td><td>${role(m)}</td><td>${m.twoFa ? '✅' : '<small class="muted">por ativar</small>'}</td><td>${esc(fmtDateTime(m.createdAt))}</td><td>${acts(m)}</td></tr>`).join('')}
      </tbody></table></div></div>`;
}

async function loadTab() {
  const main = $('#adminMain');
  if (!main) return;
  clearInterval(liveTimer); liveTimer = null;
  if (tsCourt) { stopTsCourtFeed(); tsCourt.destroy(); tsCourt = null; tsCourtId = null; }
  main.innerHTML = skeleton(); // instant feedback; the tab replaces it once its data arrives
  refreshBadge(); // the withdrawals badge updates on its own, never blocking this tab
  try {
    const tab = state.tab;
    if (tab !== 'afiliados') state.affNewLink = null; // the "just created" link shows until another tab
    if (tab === 'painel') {
      const [s, settle, backups, totp, visits] = await Promise.all([
        api('/api/admin/stats'), api('/api/admin/settlement').catch(() => null),
        api('/api/admin/backups').catch(() => null), api('/api/admin/2fa').catch(() => null),
        api('/api/admin/visits').catch(() => null),
      ]);
      state.stats = s;
      main.innerHTML = dashboard(s, settle, backups, totp, visits);
      applyVisitBars();
      // "Online now" refreshes on its own while the Painel is open.
      clearInterval(state.visitsTimer);
      state.visitsTimer = setInterval(async () => {
        const box = $('#visitsPanel');
        if (!box || state.tab !== 'painel') { clearInterval(state.visitsTimer); return; }
        const v = await api('/api/admin/visits').catch(() => null);
        if (v) { box.outerHTML = visitsPanel(v); applyVisitBars(); }
      }, 30_000);
    }
    else if (tab === 'equipa') main.innerHTML = adminTeam(await api('/api/admin/staff'));
    else if (tab === 'novo') main.innerHTML = adminNewEvent();
    else if (tab === 'feed') main.innerHTML = adminFeed(await api('/api/admin/feed'));
    else if (tab === 'sportscore') main.innerHTML = adminSportScore(await api('/api/admin/sportscore'));
    else if (tab === 'thesports') {
      lastTheSports = await api('/api/admin/thesports');
      const crop = await api('/api/admin/court-crop').catch(() => null);
      main.innerHTML = adminTheSports(lastTheSports) + (crop ? adminCourtCrop(crop) : '') + adminNexray();
      applyCourtCropVars();
      // While the tab is open, refresh the live table every 2 s.
      liveTimer = setInterval(async () => {
        if (state.tab !== 'thesports') { clearInterval(liveTimer); return; }
        try {
          const d = await api('/api/admin/thesports'); lastTheSports = d; const box = $('#tsLive'); if (box) box.innerHTML = theSportsLive(d);
          if (tsCourt && tsCourtId) { const m = (d.games || []).find((x) => x.id === tsCourtId); if (m) { if (m.ball) tsCourt.setBall(m.ball); const nm = $('#tsCourtName'); if (nm) nm.textContent = `Jogo ${tsCourtId}${m.score ? ` · ${m.score}` : ''}`; } }
        } catch { /* keep last */ }
      }, 2000);
    }
    else if (tab === 'casino') {
      const [c, cards] = await Promise.all([api('/api/admin/casino'), api('/api/admin/casino/cards').catch(() => null)]);
      const arts = (await api('/api/admin/casino/art').catch(() => ({ games: [] }))).games;
      main.innerHTML = (cards ? cardSizePanel(cards, arts) : '') + adminCasino(c);
      if (cards) cardPreview();
    }
    else if (tab === 'peliculas') { skinEd = null; main.innerHTML = adminSkins(await api('/api/admin/skins')); }
    else if (tab === 'banners') { banEd = null; main.innerHTML = adminBanners(await api('/api/admin/banners')); }
    else if (tab === 'colecoes') { colEd = null; main.innerHTML = adminCollections(await api('/api/admin/collections')); }
    else if (tab === 'destaques') { spotEd = null; main.innerHTML = adminSpotlights(await api('/api/admin/spotlights')); }
    else if (tab === 'mercados') {
      const [cat, vis] = await Promise.all([api('/api/admin/market-catalog'), api('/api/admin/market-visibility')]);
      lastVisibility = vis.sports;
      main.innerHTML = marketCatalog(cat);
    }
    else if (tab === 'ligas') { lastLeagues = await api('/api/admin/leagues'); main.innerHTML = adminLeagues(lastLeagues); }
    else if (tab === 'liquidacao') main.innerHTML = adminSettlement(await api('/api/admin/settlement'));
    else if (tab === 'promocoes') {
      const [pr, fsp, rc] = await Promise.all([api('/api/admin/promotions'), api('/api/admin/fs-promotions'), api('/api/admin/races').catch(() => null)]);
      main.innerHTML = (rc ? racesPanel(rc) : '') + fsPromosPanel(fsp.promotions) + adminPromos(pr);
    }
    else if (tab === 'risco') main.innerHTML = adminRisk(await api('/api/admin/risk'));
    else if (tab === 'telegram') main.innerHTML = adminTelegram(await api('/api/admin/telegram'));
    else if (tab === 'auditoria') main.innerHTML = adminAudit(await api('/api/admin/audit'));
    else if (tab === 'campanhas') { main.innerHTML = adminCampaigns(await api('/api/admin/campaigns')); campaignCount(); }
    else if (tab === 'afiliados') {
      const [a, c, l, h] = await Promise.all([api(`/api/admin/affiliates?q=${encodeURIComponent(state.affQ || '')}`), api('/api/admin/affiliates/commissions'), api('/api/admin/affiliates/audit'), api('/api/admin/affiliates/revshare/history')]);
      main.innerHTML = adminAffiliates(a, c, l, h);
    }
    else if (tab === 'levantamentos') {
      const [{ withdrawals, revolut: rv }, rm] = await Promise.all([api('/api/admin/withdrawals'), api('/api/admin/revolut-merchant').catch(() => null)]);
      state.revolutOn = !!rv?.configured;
      const rvPanel = `<div class="panel rv-panel"><h3>Revolut Business ${rv?.configured ? `<span class="pill won">LIGADA · ${rv.environment === 'production' ? 'produção' : 'sandbox'}</span>` : '<span class="pill void">NÃO CONFIGURADA</span>'}</h3>
        <p class="muted">${rv?.configured
          ? `Levantamentos de ${money(rv.autoMin)} a ${money(rv.autoMax)} são pagos automaticamente para o IBAN do jogador. Os restantes ficam aqui: “Aprovar e pagar” envia pela Revolut. ${rv.webhook ? 'Webhook configurado.' : '⚠ Falta REVOLUT_WEBHOOK_SIGNING_SECRET: o estado “Pago” só chega pelo webhook.'}`
          : 'Defina no Railway → Variables: REVOLUT_ENVIRONMENT, REVOLUT_CLIENT_ID, REVOLUT_JWT_ISSUER, REVOLUT_PRIVATE_KEY, REVOLUT_REFRESH_TOKEN, REVOLUT_PAYOUT_ACCOUNT_ID e REVOLUT_WEBHOOK_SIGNING_SECRET (as mesmas do Bet62Novo). Enquanto não estiver ligada, aprove só depois de fazer a transferência à mão.'}</p>
        ${rv ? rvDiagnostics(rv.diagnostics) : ''}</div>`;
      const payout = (w) => (w.payout === 'paid' ? '<span class="pill won">Pago (Revolut)</span>' : w.payout === 'processing' ? '<span class="pill open">A pagar (Revolut)</span>'
        : w.payout === 'failed' ? `<span class="pill lost">Revolut falhou</span><br><small class="muted">${esc(w.payoutError || '')}</small>` : '');
      const acts = (w) => (w.status === 'pending' ? `<div class="form-actions">${state.revolutOn ? `<button class="primary-btn btn-sm" data-action="wd-approve" data-id="${w.id}">Aprovar e pagar</button><button class="ghost-btn btn-sm" data-action="wd-manual" data-id="${w.id}">Pago à mão</button>` : `<button class="primary-btn btn-sm" data-action="wd-approve" data-id="${w.id}">Aprovar</button>`}<button class="danger-btn btn-sm" data-action="wd-reject" data-id="${w.id}">Rejeitar</button></div>`
        : w.status === 'approved' && state.revolutOn && !w.payout ? `<button class="ghost-btn btn-sm" data-action="wd-pay" data-id="${w.id}">Pagar pela Revolut</button>` : esc(fmtDateTime(w.decidedAt)));
      main.innerHTML = rvPanel + rvMerchantPanel(rm) + (withdrawals.length ? `<div class="table-wrap"><table><thead><tr><th>Data</th><th>Jogador</th><th>IBAN</th><th class="num">Valor</th><th>Estado</th><th></th></tr></thead><tbody>
        ${withdrawals.map((w) => `<tr><td>${esc(fmtDateTime(w.createdAt))}</td><td>${esc(w.user)}<br><small class="muted">${esc(w.email)}</small></td><td>${esc(w.iban)}</td><td class="num">${money(w.amount)}</td>
          <td><span class="pill ${w.status}">${STATUS_LABEL[w.status]}</span> ${payout(w)}</td>
          <td>${acts(w)}</td></tr>`).join('')}
      </tbody></table></div>` : '<div class="panel empty">Sem pedidos de levantamento.</div>');
    } else if (tab === 'apostas') {
      const onlyOpen = state.betsFilter === 'open';
      const [{ bets }, co] = await Promise.all([api(`/api/admin/bets${onlyOpen ? '?status=open' : ''}`), api('/api/admin/cashout')]);
      const filter = `<div class="form-actions bets-filter"><button class="${onlyOpen ? 'ghost-btn' : 'primary-btn'} btn-sm" data-action="bets-filter" data-filter="all">Todas</button>
        <button class="${onlyOpen ? 'primary-btn' : 'ghost-btn'} btn-sm" data-action="bets-filter" data-filter="open">Em aberto (liquidar manualmente)</button></div>`;
      main.innerHTML = cashoutPanel(co) + filter + (bets.length ? bets.map((b) => betCard(b, { showUser: true, settle: true })).join('') : `<div class="panel empty">${onlyOpen ? 'Sem bilhetes em aberto.' : 'Sem apostas.'}</div>`);
    } else if (tab === 'utilizadores') {
      if (state.userDetail) {
        main.innerHTML = userDetailView(await api(`/api/admin/users/${state.userDetail}`));
      } else {
        const { users, kycPending, junk } = await api('/api/admin/users');
        main.innerHTML = kycPendingPanel(kycPending) + junkPanel(junk) + usersTable(users) + novoPanel();
      }
    } else {
      const { events } = await api('/api/admin/events');
      main.innerHTML = events.length ? events.map(adminEventCard).join('') : '<div class="panel empty">Sem eventos. Crie um em "Novo evento".</div>';
    }
  } catch (err) {
    if (err.data?.code === 'TWO_FA_REQUIRED') { renderTwoFaGate(); return; }
    if (err.data?.code === 'OPS_ONLY') { location.replace('/operacao'); return; }
    if (err.status === 401 || err.status === 403) { state.user = null; $('#app').innerHTML = loginView(err.message); return; }
    toast('Erro', err.message, 'error');
  }
}

// Mandatory 2FA: an admin without it set up is sent to a setup-only screen before the panel loads.
async function renderTwoFaGate() {
  const t = await api('/api/admin/2fa').catch(() => ({ on: false }));
  if (t.on) { state.totpSetup = null; loadTab(); return; } // just enabled → back to the panel
  const setup = state.totpSetup;
  const body = setup
    ? `<p class="muted">1. Instale uma app de autenticação (Google Authenticator, Authy, Microsoft Authenticator…).</p>
       <p class="muted">2. <b>No telemóvel</b>, toque no botão abaixo para adicionar automaticamente — ou adicione uma conta manual com esta chave (sem espaços):</p>
       <p class="totp-secret">${esc(setup.secret)}</p>
       <p><a class="ghost-btn btn-sm" href="${esc(setup.url)}">📲 Abrir na app de autenticação</a></p>
       <p class="muted">3. Escreva o código de 6 dígitos que a app mostra:</p>
       <div class="form-actions"><input id="totpCode" inputmode="numeric" maxlength="6" placeholder="000000" class="adm-inline-input"><button class="primary-btn" data-action="totp-enable">Ativar e entrar</button></div>
       <p class="muted totp-tip">⏱️ Se der "código incorreto", confirme que a <b>hora do telemóvel está automática</b> (definições → data e hora → automático). O código muda a cada 30 segundos — use o mais recente.</p>`
    : `<p class="muted">Por segurança, o painel exige verificação em dois passos (2FA). Ative-a para continuar.</p>
       <div class="form-actions"><button class="primary-btn" data-action="totp-setup">Ativar verificação em dois passos</button></div>`;
  $('#adminMain') ? ($('#adminMain').innerHTML = `<div class="panel twofa-gate"><h2>Verificação em dois passos obrigatória</h2>${body}</div>`)
    : ($('#app').innerHTML = `<div class="adm-login"><div class="panel twofa-gate"><h2>Verificação em dois passos obrigatória</h2>${body}</div></div>`);
}

// ---------- tab renderers ----------

let lastCatalog = null;
let lastVisibility = null; // sport → markets of the games open now, with visible / hidden

/** Markets on the site, per sport: a switch each, to hide the ones not wanted (a duplicate result…). */
function marketVisibility() {
  const all = lastVisibility || {};
  const sports = Object.keys(all).filter((k) => !catalogSport || k === catalogSport)
    .sort((a, b) => (Object.keys(SPORT_META).indexOf(a) + 1 || 99) - (Object.keys(SPORT_META).indexOf(b) + 1 || 99));
  const head = `<div class="panel"><h3>Mercados no site</h3>
    <p class="muted">Todos os mercados dos jogos abertos agora, por desporto. Desligue os que não quer mostrar (por exemplo um
    resultado repetido): deixam de aparecer nos jogos e no boletim de imediato, e voltam quando os ligar outra vez.
    "Nosso" = liquidado sozinho pelo resultado; os outros são do fornecedor.</p></div>`;
  if (!sports.length) return `${head}<div class="panel empty">Sem jogos abertos${catalogSport ? ' neste desporto' : ''}.</div>`;
  return head + sports.map((sp) => {
    const rows = all[sp].map((m) => `<tr${m.hidden ? ' class="muted"' : ''}><td>${esc(m.name)}${m.own ? ' <span class="pill won">Nosso</span>' : ''}</td>
      <td class="num">${m.games}</td>
      <td><label class="switch-line"><input type="checkbox" data-mv-sport="${esc(sp)}" data-mv-key="${esc(m.key)}"${m.hidden ? '' : ' checked'}> ${m.hidden ? 'Escondido' : 'Visível'}</label></td></tr>`).join('');
    return `<div class="panel"><h3>${esc(`${SPORT_META[sp]?.icon || ''} ${SPORT_META[sp]?.name || sp}`.trim())} <small class="muted">· ${all[sp].length} mercados</small></h3>
      <div class="table-wrap"><table><thead><tr><th>Mercado</th><th class="num">Jogos</th><th>No site</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  }).join('');
}
let catalogSport = ''; // '' = every sport

function marketCatalog({ catalog, running }) {
  lastCatalog = catalog;
  const intro = `<div class="panel"><h3>Catálogo de mercados do fornecedor</h3>
    <p class="muted">Consulta jogos reais de cada desporto (pré-jogo e ao vivo) e lista os mercados que a API devolve de facto:
    nome, código, linhas, seleções e em quantos jogos da amostra aparece. Na WinHouse todos os mercados vão para o site;
    "Liquidação" diz quais o sistema liquida sozinho pelo resultado e quais ficam para decidir em Liquidação. Cada jogo consultado gasta 1 pedido.</p>
    <div class="form-actions"><label class="field adm-inline">Desporto <select id="catSport">
        <option value="">Todos os desportos</option>${[...new Set([...Object.keys(SPORT_META), ...(catalog?.sports || []).map((sp) => sp.sport)])].map((k) => `<option value="${esc(k)}"${catalogSport === k ? ' selected' : ''}>${esc(`${SPORT_META[k]?.icon || ''} ${SPORT_META[k]?.name || k}`.trim())}</option>`).join('')}
      </select></label>
      <label class="field adm-inline">Jogos por desporto <input id="catSample" type="number" min="3" max="30" value="12"></label>
      <button class="primary-btn" data-action="catalog-run" ${running ? 'disabled' : ''}>${running ? 'A consultar…' : catalogSport ? `Consultar ${esc(SPORT_META[catalogSport]?.name || catalogSport)} agora` : 'Consultar a API agora'}</button>
      ${catalog ? '<button class="ghost-btn" data-action="catalog-copy">Copiar resultado (JSON)</button>' : ''}</div>
    ${catalog ? `<p class="muted">Última consulta: ${esc(fmtDateTime(catalog.at))} · ${catalog.calls} pedidos.</p>` : ''}</div>`;
  if (!catalog) return `${intro}${marketVisibility()}<div class="panel empty">Ainda não foi feita nenhuma consulta.</div>`;
  const sports = catalog.sports.filter((sp) => !sp.disabled && (!catalogSport || sp.sport === catalogSport));
  if (!sports.length) return `${intro}${marketVisibility()}<div class="panel empty">${catalogSport ? 'Ainda sem resultados para este desporto: carregue em "Consultar".' : 'Nenhuma fonte de odds ligada com jogos para consultar.'}</div>`;
  return intro + marketVisibility() + sports.map((sp) => {
    const name = `${SPORT_META[sp.sport]?.icon || ''} ${SPORT_META[sp.sport]?.name || sp.sport}`;
    if (sp.disabled) return `<div class="panel"><h3>${esc(name)}</h3><p class="muted">Desligado (sem token ou sem Sports Addon).</p></div>`;
    const rows = sp.markets.map((m) => `<tr><td><b>${esc(m.kind)}</b>${m.family !== m.kind ? `<br><small class="muted">${esc(m.family)}</small>` : ''}</td>
      <td>${esc(m.period)}</td><td>${esc(m.lines.join(', ') || '—')}</td><td><small>${esc(m.selections.join(', '))}</small></td>
      ${sp.source === 'winhouse' ? '' : `<td class="num">${m.bookmakers || '—'}</td>`}<td class="num">${m.events}/${sp.sampled}</td><td class="num">${m.pre} / ${m.live}</td>
      <td>${sp.source === 'winhouse' ? (m.wired ? '<span class="pill won">Automática</span>' : '<span class="pill">Manual (admin)</span>')
        : m.wired ? '<span class="pill won">Sim</span>' : '<span class="pill">Não</span>'}</td></tr>`).join('');
    return `<div class="panel"><h3>${esc(name)} <small class="muted">· ${sp.source === 'winhouse' ? 'WinHouse · ' : ''}${sp.sampled} jogos (${sp.sampledLive} ao vivo)</small></h3>
      ${sp.leagues.length ? `<p class="muted"><small>${esc(sp.leagues.join(' · '))}</small></p>` : ''}
      ${sp.errors.length ? `<div class="form-error">${esc(sp.errors.join(' | '))}</div>` : ''}
      ${sp.markets.length ? `<div class="table-wrap"><table><thead><tr><th>Mercado</th><th>${sp.source === 'winhouse' ? 'Categoria' : 'Período'}</th><th>Linhas</th><th>Seleções</th>${sp.source === 'winhouse' ? '' : '<th class="num">Casas</th>'}<th class="num">Jogos</th><th class="num">Pré / Vivo</th><th>${sp.source === 'winhouse' ? 'Liquidação' : 'Na Bet62'}</th></tr></thead>
        <tbody>${rows}</tbody></table></div>` : '<p class="muted">A API não devolveu mercados para estes jogos.</p>'}</div>`;
  }).join('');
}


function adminEventCard(e) {
  const odd = (code) => e.selections.find((s) => s.code === code);
  const closed = e.status === 'finished' || e.status === 'cancelled';
  const suspended = e.selections.length && e.selections.every((s) => !s.active);
  const oddInput = (code) => `<div class="field"><span>Odd ${code}</span><input name="odd${code}" value="${odd(code)?.active ? fmtOdds(odd(code).odds) : ''}" inputmode="decimal" ${closed ? 'disabled' : ''} placeholder="—"></div>`;
  return `<form class="admin-event" data-form="admin-event" data-id="${e.id}" data-featured="${e.featured ? 1 : 0}">
    <div class="admin-event-head"><div><strong>${esc(e.home)} vs ${esc(e.away)}</strong><div class="muted">${esc(SPORT_META[e.sport]?.name || e.sport)} · ${esc(e.competition)} · ${esc(fmtDateTime(e.startTime))}</div></div>
      <div>${e.source === 'winhouse' && e.externalId ? `<span class="pill" title="gameId na WinHouse">WinHouse #${esc(e.externalId)}</span> ` : ''}<span class="pill ${e.status}">${STATUS_LABEL[e.status]}</span>${suspended && !closed ? ' <span class="pill lost">Suspenso</span>' : ''}${e.featured ? ' <span class="pill void">Destaque</span>' : ''}${e.source && e.source !== 'manual' ? ' <span class="pill">Importado</span>' : ''}</div></div>
    ${e.source && e.source !== 'manual' ? `<div class="admin-actions">${e.source === 'winhouse' ? `<button type="button" class="ghost-btn btn-sm" data-action="winhouse-raw" data-id="${e.id}">Ver dados WinHouse</button>`
      : e.source !== 'bzzoiro' ? `<button type="button" class="ghost-btn btn-sm" data-action="provider-odds" data-id="${e.id}">Ver odds do fornecedor</button>` : ''}
      <button type="button" class="ghost-btn btn-sm" data-action="propline-odds" data-id="${e.id}">Ver odds PropLine</button></div><pre class="raw-odds hidden" id="rawOdds${e.id}"></pre>` : ''}
    <div class="admin-grid">
      <div class="field"><span>Casa</span><input name="homeScore" type="number" min="0" value="${e.homeScore ?? ''}" ${closed ? 'disabled' : ''}></div>
      <div class="field"><span>Fora</span><input name="awayScore" type="number" min="0" value="${e.awayScore ?? ''}" ${closed ? 'disabled' : ''}></div>
      <div class="field"><span>Tempo</span><input name="clock" value="${esc(e.clock || '')}" placeholder="67'" ${closed ? 'disabled' : ''}></div>
      ${oddInput('1')}${oddInput('X')}${oddInput('2')}
    </div>
    ${closed ? '' : `<div class="admin-actions">
      <button class="primary-btn btn-sm" data-op="save">Guardar</button>
      ${e.status === 'scheduled' ? '<button class="ghost-btn btn-sm" data-op="live">Iniciar ao vivo</button>' : ''}
      <button class="ghost-btn btn-sm" data-op="${suspended ? 'resume' : 'suspend'}">${suspended ? 'Reabrir mercado' : 'Suspender mercado'}</button>
      <button class="ghost-btn btn-sm" data-op="feature">${e.featured ? 'Remover destaque' : 'Destacar'}</button>
      <button class="primary-btn btn-sm" data-op="result">Resultado final e liquidar</button>
      <button class="danger-btn btn-sm" data-op="cancel">Cancelar evento</button>
    </div>`}
  </form>`;
}

function liveSocketPanel(ws) {
  if (!ws?.enabled) return '<p class="muted">Apostas ao vivo: desligadas (sem WebSocket).</p>';
  const badge = ws.fatal ? `<span class="pill lost">Parado — ${esc(ws.fatal)}</span>`
    : ws.connected ? '<span class="pill won">Ligado</span>' : '<span class="pill">A aguardar jogos ao vivo</span>';
  return `<h3>WebSocket ao vivo ${badge}</h3>
    <p class="muted">Odds em jogo e marcador em tempo real. O mercado fecha em cada golo e reabre com o preço seguinte; apostas com odds em jogo com mais de ${esc(state.config?.liveOddsMaxAge ?? 180)} s são recusadas.</p>
    <p>Jogos seguidos: <strong>${ws.following}</strong> · ligações: ${ws.connected}/${ws.sockets} · sem cobertura: ${ws.notCovered} · mensagens: ${ws.frames}${ws.lastFrameAt ? ` (última ${esc(fmtDateTime(ws.lastFrameAt))})` : ''}</p>
    ${ws.lastError && !ws.fatal ? `<p class="muted">Último aviso: ${esc(ws.lastError)}</p>` : ''}
    <p class="muted">Casa de apostas em jogo (odds_book): <strong>${esc(ws.bookmaker || 'nenhuma — só consenso')}</strong>${ws.bookDropped ? ` · recusada pelo fornecedor: ${esc(ws.bookDropped)}` : ''}</p>
    <p class="muted">Mensagens por tipo: ${esc(Object.entries(ws.frameTypes || {}).map(([k, v]) => `${k} ${v}`).join(' · ') || '—')}</p>
    ${ws.oddsLog?.length ? `<div class="table-wrap"><table><thead><tr><th>Hora</th><th>Jogo</th><th>Placar</th><th>Fonte</th><th>1 / X / 2</th><th>Decisão</th></tr></thead><tbody>
      ${ws.oddsLog.map((o) => `<tr><td>${esc(fmtDateTime(o.at))}</td><td>${esc(o.match)}</td><td>${esc(o.score)} ${esc(o.clock || '')}</td><td>${esc(o.kind === 'odds_book' ? 'casa' : 'consenso')}</td><td>${esc(o.odds)}</td>
        <td><span class="pill ${o.decision === 'aberto' ? 'won' : 'lost'}">${esc(o.decision)}</span></td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">Ainda não chegaram odds em jogo.</p>'}<br>`;
}

// ---- Casino card size: height, how the cover fits, games per row (the site reads it from /api/config).
const CARD_DEFAULT = { height: 133, width: 100, ring: 120, fit: 'fill', cols: 0, bright: 100, contrast: 100, sat: 100, sharp: 0 };
const CARD_SHARP = ['Desligada', 'Leve', 'Média', 'Forte'];
const CARD_TUNE = [['csBright', 'bright', 'Brilho', 50, 150], ['csContrast', 'contrast', 'Contraste', 50, 150], ['csSat', 'sat', 'Cor (saturação)', 50, 200]];
const CARD_FIT_NAMES = [['fill', 'Esticar (largura inteira, esticada na altura)'], ['cover', 'Preencher (corta o que sobra)'], ['contain', 'Inteira (sem cortes, com fundo)']];
/** A sample cover of the given shape, drawn here as a PNG (no game needed): its name spans its width. */
const sampleCover = (w, h, a, b, label) => {
  const cv = document.createElement('canvas');
  cv.width = w * 2; cv.height = h * 2;
  const x = cv.getContext('2d');
  x.scale(2, 2);
  const g = x.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, a); g.addColorStop(1, b);
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.fillStyle = 'rgba(255,255,255,.25)';
  x.beginPath(); x.arc(w / 2, h * 0.38, Math.min(w, h) * 0.2, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = `900 ${w * 0.13}px Arial, sans-serif`;
  x.fillText(label, w / 2, h * 0.8, w * 0.96);
  return cv.toDataURL('image/png');
};
let cardSamples = null;
const CARD_SAMPLES = () => (cardSamples ||= [
  ['Jogo largo (16:9)', sampleCover(160, 90, '#ff5f6d', '#ffc371', 'FLAMING FRUIT')],
  ['Jogo quadrado', sampleCover(120, 120, '#7f53ac', '#647dee', 'CANDY')],
  ['Jogo alto (3:4)', sampleCover(150, 200, '#11998e', '#38ef7d', 'BELLS')],
]);
function cardSizePanel(c, arts = []) {
  return `<div class="panel card-size" id="cardSize">
    <div class="section-head"><h2>Tamanho dos jogos</h2></div>
    <p class="muted">Ajusta os cartões dos jogos no casino e na página inicial. A pré-visualização muda enquanto mexe; o site só muda depois de <b>Guardar</b> (quem já tem a página aberta vê ao recarregar).</p>
    <div class="cs-controls">
      <label class="field">Altura do cartão: <b id="csHeightOut">${c.height}%</b> da largura
        <input type="range" id="csHeight" min="100" max="200" step="1" value="${c.height}"></label>
      <label class="field">Largura do cartão: <b id="csWidthOut">${c.width ?? 100}%</b> do normal (telemóvel e computador)
        <input type="range" id="csWidth" min="60" max="160" step="1" value="${c.width ?? 100}"></label>
      <label class="field">Círculos do casino na página inicial: <b id="csRingOut">${c.ring ?? 120}px</b>
        <input type="range" id="csRing" min="70" max="180" step="1" value="${c.ring ?? 120}"></label>
      <label class="field">Imagem do jogo <select id="csFit">
        ${CARD_FIT_NAMES.map(([v, t]) => `<option value="${v}"${c.fit === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="field">Jogos por linha (computador) <select id="csCols">
        <option value="0"${!c.cols ? ' selected' : ''}>Automático (5 ou 6, conforme o ecrã)</option>
        ${[3, 4, 5, 6, 7, 8].map((n) => `<option value="${n}"${c.cols === n ? ' selected' : ''}>${n} por linha${n <= 4 ? ' (cartões mais largos)' : n >= 7 ? ' (cartões mais estreitos)' : ''}</option>`).join('')}</select></label>
    </div>
    <h4>Qualidade da imagem</h4>
    <p class="muted">Dá mais vida às capas: brilho, contraste, cor e nitidez (realça os contornos de uma capa que chega desfocada). Não aumenta a resolução: a imagem continua a ser a que o fornecedor envia. 100% é a imagem original.</p>
    <div class="cs-controls">
      ${CARD_TUNE.map(([id, key, label, lo, hi]) => `<label class="field">${label}: <b id="${id}Out">${c[key]}%</b>
        <input type="range" id="${id}" min="${lo}" max="${hi}" step="1" value="${c[key]}"></label>`).join('')}
      <label class="field">Nitidez <select id="csSharp">
        ${CARD_SHARP.map((t, i) => `<option value="${i}"${c.sharp === i ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
    </div>
    <div class="cs-preview" id="csPreview">
      ${CARD_SAMPLES().map(([name, src]) => `<div class="cs-card"><div class="cs-art"><img src="${src}" alt=""></div><strong>${esc(name)}</strong></div>`).join('')}
    </div>
    <div class="cs-rings" id="csRings">
      ${CARD_SAMPLES().map(([name, src]) => `<div class="cs-ring-item"><span class="cs-ring"><img src="${src}" alt=""></span><small>${esc(name)}</small></div>`).join('')}
    </div>
    <div class="form-actions"><button class="primary-btn" data-action="cards-save">Guardar</button>
      <button class="ghost-btn" data-action="cards-reset">Repor o padrão</button></div>
    <h4>Ajustar um jogo</h4>
    <p class="muted">Para a capa de um jogo que não encaixa (ex.: a imagem já vem com faixas desfocadas em cima e em baixo): procure o jogo, estique-o na altura e suba ou desça a imagem até ficar certa. A largura não muda.</p>
    <label class="field">Procurar jogo <input id="csGameSearch" placeholder="ex.: Gates of Olympus 2500" maxlength="80" autocomplete="off"></label>
    <div id="csGameResults" class="cs-results"></div>
    <div id="csGameEd"></div>
    <div id="csGameList">${artList(arts)}</div>
  </div>`;
}
const artList = (arts) => (arts.length ? `<h4>Jogos ajustados</h4><div class="table-wrap"><table><tbody>
  ${arts.map((a) => `<tr><td>${esc(a.name || a.image)}</td><td>altura ${a.zy}% · posição ${a.oy > 0 ? '+' : ''}${a.oy}%</td>
    <td><button class="ghost-btn btn-sm" data-action="cs-game-pick" data-image="${esc(a.image)}" data-name="${esc(a.name)}" data-zy="${a.zy}" data-oy="${a.oy}">Editar</button>
    <button class="ghost-btn btn-sm" data-action="cs-game-remove" data-image="${esc(a.image)}">Repor</button></td></tr>`).join('')}
  </tbody></table></div>` : '');
let csGame = null;
function artEditor() {
  const g = csGame;
  $('#csGameEd').innerHTML = g ? `<div class="cs-game-ed">
      <div class="cs-card"><div class="cs-art"><img id="csGameImg" src="${esc(g.image)}" alt=""></div><strong>${esc(g.name)}</strong></div>
      <div class="cs-game-ctl">
        <label class="field">Esticar na altura: <b id="csZyOut">${g.zy}%</b><input type="range" id="csZy" min="100" max="300" step="1" value="${g.zy}"></label>
        <label class="field">Subir / descer a imagem: <b id="csOyOut">${g.oy}%</b><input type="range" id="csOy" min="-40" max="40" step="1" value="${g.oy}"></label>
        <div class="form-actions"><button class="primary-btn" data-action="cs-game-save">Guardar este jogo</button>
          <button class="ghost-btn" data-action="cs-game-remove" data-image="${esc(g.image)}">Repor este jogo</button></div>
      </div></div>` : '';
  artPreview();
}
function artPreview() {
  const img = $('#csGameImg');
  if (!img || !csGame) return;
  csGame.zy = Number($('#csZy').value); csGame.oy = Number($('#csOy').value);
  $('#csZyOut').textContent = `${csGame.zy}%`; $('#csOyOut').textContent = `${csGame.oy}%`;
  img.style.setProperty('transform', `translateY(${csGame.oy}%) scaleY(${csGame.zy / 100})`);
  const c = cardForm();
  img.closest('.cs-art').style.setProperty('--cs-h', String(c.height));
}
const cardForm = () => ({
  height: Number($('#csHeight').value), width: Number($('#csWidth')?.value || 100), ring: Number($('#csRing')?.value || 120), fit: $('#csFit').value, cols: Number($('#csCols').value),
  bright: Number($('#csBright').value), contrast: Number($('#csContrast').value), sat: Number($('#csSat').value), sharp: Number($('#csSharp').value),
});
function cardPreview() {
  const box = $('#csPreview');
  if (!box) return;
  const c = cardForm();
  $('#csHeightOut').textContent = `${c.height}%`;
  box.style.setProperty('--cs-h', String(c.height));
  if ($('#csWidthOut')) $('#csWidthOut').textContent = `${c.width}%`;
  box.style.setProperty('--cs-w', String(c.width / 100));
  if ($('#csRingOut')) $('#csRingOut').textContent = `${c.ring}px`;
  $('#csRings')?.style.setProperty('--cs-ring', `${c.ring}px`);
  box.dataset.fit = c.fit;
  for (const [id, key] of CARD_TUNE) $(`#${id}Out`).textContent = `${c[key]}%`;
  box.style.setProperty('--cs-f', `${c.sharp ? `url(#gsharp${c.sharp}) ` : ''}brightness(${c.bright / 100}) contrast(${c.contrast / 100}) saturate(${c.sat / 100})`);
}

// Court 3D framing: crop the embedded TheSports widget to show only the court, per sport.
const COURT_SPORTS = [['tenis', 'Ténis'], ['criquete', 'Críquete'], ['basquetebol', 'Basquete']];
// Three INDEPENDENT controls (all % of the width): "size" = how big the court renders (fixed), "box" =
// the visible window height — lower it to cut the black band BELOW without touching the court — and "up"
// = slide to cut the band ABOVE. So the bottom and top crop separately.
const CC_CTL = [
  ['size', 'Tamanho do campo', 40, 300, 1],
  ['box', 'Cortar em baixo (altura visível)', 30, 260, 1],
  ['up', 'Cortar em cima (subir)', 0, 120, 1],
];
const CC_DEF = { size: 112, box: 96, up: 0 };
const ccFmt = { size: (v) => `${v}%`, box: (v) => `${v}%`, up: (v) => `${v}%` };
// Each sport keeps a phone set and a PC set; the sliders edit the screen chosen by the toggle.
const CC_SCREENS = [['phone', '📱 Telemóvel'], ['pc', '💻 Computador']];
let ccState = {};
function ccInit(crop) {
  const keep = ccState;
  ccState = {};
  for (const [s] of COURT_SPORTS) {
    const c = (crop && crop[s]) || CC_DEF;
    ccState[s] = {
      phone: { size: c.size ?? CC_DEF.size, box: c.box ?? CC_DEF.box, up: c.up ?? CC_DEF.up },
      pc: { size: c.pcSize ?? c.size ?? CC_DEF.size, box: c.pcBox ?? c.box ?? CC_DEF.box, up: c.pcUp ?? c.up ?? CC_DEF.up },
      screen: keep[s]?.screen || 'phone',
    };
  }
}
const ccReadSliders = (s) => ({
  size: Number($(`input[data-cc="size"][data-sport="${s}"]`)?.value),
  box: Number($(`input[data-cc="box"][data-sport="${s}"]`)?.value),
  up: Number($(`input[data-cc="up"][data-sport="${s}"]`)?.value),
});
// Diagnostic inspector for the nexray "court" feed: enter an EventID (from their board) and see whether the
// ball-position field (XY) is sent for that sport — to evaluate our own mini-field. Aviso: dados licenciados.
function adminNexray() {
  return `<div class="panel" id="nexray">
    <div class="section-head"><h2>Inspetor nexray (court) — descobrir posição de bola</h2></div>
    <p class="muted">Liga ao WebSocket <code>/court</code> da nexray, subscreve um <b>EventID</b> (o id do jogo no feed deles) e mostra as mensagens cruas — destacando se o campo <b>XY</b> (posição de bola) vem preenchido e em que formato. Serve para avaliar se dá para o nosso minicampo (sobretudo basquete). <b>Aviso:</b> é um feed de dados licenciados (Betradar via betkeydemo); isto só inspeciona para avaliar — servi-lo aos jogadores precisa de licença própria.</p>
    <div class="form-actions"><label class="field adm-inline">EventID <input id="nxEid" placeholder="02H43X141906999" maxlength="48" autocomplete="off"></label>
      <button class="ghost-btn btn-sm" data-action="nexray-court">Inspecionar (15s)</button></div>
    <pre id="nxOut" class="raw-odds hidden"></pre>
  </div>`;
}

function adminCourtCrop(d) {
  ccInit(d.crop || {});
  return `<div class="panel court-crop" id="courtCrop">
    <div class="section-head"><h2>Campo 3D — enquadramento</h2></div>
    <p class="muted">O campo 3D vem do widget da TheSports. Regule <b>📱 Telemóvel</b> e <b>💻 Computador</b> em separado (o mini-campo tem larguras diferentes), com o seletor em cima de cada desporto — assim mexer num ecrã não estraga o outro. Os cursores são independentes: <b>Cortar em baixo</b> esconde a faixa preta de baixo, <b>Cortar em cima</b> a de cima, e <b>Tamanho do campo</b> só muda o tamanho. <b>Pré-visualizar</b> mostra num jogo ao vivo; o site só muda depois de <b>Guardar</b> (guarda os dois ecrãs).</p>
    ${COURT_SPORTS.map(([s, label]) => {
      const st = ccState[s]; const cur = st[st.screen];
      const off = s === 'basquetebol';
      return `<div class="cc-sport" data-sport="${s}">
        <h4>${label}${off ? ' <span class="pill void">campo desligado no site</span>' : ''}</h4>
        ${off ? '<p class="muted">A SportScore devolve “Your subscription has expired!” para o basquete — a subscrição desse desporto caducou. O campo está desligado no site. Use “Pré-visualizar” para verificar: quando aparecer o campo (subscrição renovada), avise para o religar.</p>' : ''}
        <div class="cc-screens">${CC_SCREENS.map(([sc, lbl]) => `<button type="button" class="cc-screen-btn${st.screen === sc ? ' active' : ''}" data-action="court-screen" data-sport="${s}" data-screen="${sc}">${lbl}</button>`).join('')}</div>
        <div class="cc-row">
          <div class="cc-box court-crop-box${st.screen === 'pc' ? ' cc-pc' : ''}" data-sport="${s}">
            <iframe id="ccFrame-${s}" class="cc-frame" title="Pré-visualização ${label}" sandbox="allow-scripts allow-same-origin" loading="lazy"></iframe>
          </div>
          <div class="cc-ctl">
            ${CC_CTL.map(([key, lbl, lo, hi, step]) => `<label class="field">${lbl}: <b id="ccOut-${s}-${key}">${ccFmt[key](cur[key])}</b>
              <input type="range" data-cc="${key}" data-sport="${s}" min="${lo}" max="${hi}" step="${step}" value="${cur[key]}"></label>`).join('')}
            <div class="form-actions"><button class="ghost-btn btn-sm" data-action="court-preview" data-sport="${s}">Pré-visualizar com um jogo ao vivo</button>
              <button class="primary-btn btn-sm" data-action="court-crop-save" data-sport="${s}">Guardar</button></div>
            <p class="muted cc-msg" id="ccMsg-${s}"></p>
          </div>
        </div>
      </div>`;
    }).join('')}
  </div>`;
}
function applyCourtCropVars(sport) {
  for (const [s] of (sport ? [[sport]] : COURT_SPORTS)) {
    const box = $(`.court-crop-box[data-sport="${s}"]`);
    if (!box) continue;
    const c = ccReadSliders(s);
    if (ccState[s]) ccState[s][ccState[s].screen] = c; // keep the chosen screen's set in sync
    box.classList.toggle('cc-pc', ccState[s]?.screen === 'pc');
    box.style.setProperty('--court-size', String(c.size));
    box.style.setProperty('--court-box', String(c.box));
    box.style.setProperty('--court-up', String(c.up));
    for (const [key] of CC_CTL) { const o = $(`#ccOut-${s}-${key}`); if (o) o.textContent = ccFmt[key](c[key]); }
  }
}

// ---------- league manager: switch leagues on/off (hidden site-wide, reversibly) ----------
let lastLeagues = null, lgBlocked = new Set();
const LG_SPORT = { futebol: 'Futebol', basquetebol: 'Basquete', tenis: 'Ténis', criquete: 'Críquete', andebol: 'Andebol', voleibol: 'Voleibol', hoquei: 'Hóquei', badminton: 'Badminton', tenismesa: 'Ténis de mesa', basebol: 'Basebol', futebolamericano: 'Futebol americano' };
const lgKind = (k) => (k === 'women' ? ' <span class="pill void">Feminino</span>' : k === 'youth' ? ' <span class="pill void">Jovens</span>' : '');
function lgCountText() {
  const el = $('#lgCount'); if (el) el.textContent = lgBlocked.size ? `${lgBlocked.size} liga(s) desligada(s).` : 'Todas as ligas ligadas.';
}
function adminLeagues(d) {
  lgBlocked = new Set(d.blocked || []);
  const bySport = {};
  for (const l of d.leagues) (bySport[l.sport] ||= []).push(l);
  const row = (l) => `<label class="lg-row" data-name="${esc(l.competition.toLowerCase())}">
    <input type="checkbox" data-lg="${esc(l.competition)}"${lgBlocked.has(l.competition) ? '' : ' checked'}>
    <span class="lg-name">${esc(l.competition)}${lgKind(l.kind)}</span>
    <span class="lg-count">${l.live ? `<b class="lg-live">${l.live} ao vivo</b> · ` : ''}${l.count} jogo${l.count === 1 ? '' : 's'}</span></label>`;
  const groups = Object.entries(bySport)
    .sort((a, b) => (a[0] === 'futebol' ? -1 : b[0] === 'futebol' ? 1 : a[0].localeCompare(b[0])))
    .map(([sp, list]) => `<div class="lg-group"><h4>${LG_SPORT[sp] || sp} <small class="muted">(${list.length})</small></h4>${list.map(row).join('')}</div>`).join('');
  return `<div class="panel"><div class="section-head"><h2>Ligas — ligar / desligar</h2></div>
    <p class="muted">Todas as ligas com jogos agora. <b>Desligue</b> (tire o visto) uma liga para esconder os jogos dela no site — é reversível (volte a ligar e voltam). Bom para dias com muitos jogos femininos/menores. No fim carregue em <b>Guardar</b>.</p>
    <div class="form-actions"><input id="lgSearch" class="lg-search" placeholder="Procurar liga (ex.: Women, NBA, Serie)…" autocomplete="off">
      <button class="ghost-btn btn-sm" data-action="lg-bulk" data-kind="women">Desligar femininas</button>
      <button class="ghost-btn btn-sm" data-action="lg-bulk" data-kind="youth">Desligar jovens</button>
      <button class="ghost-btn btn-sm" data-action="lg-bulk" data-kind="on">Ligar todas</button></div>
    <p class="muted" id="lgCount">${lgBlocked.size ? `${lgBlocked.size} liga(s) desligada(s).` : 'Todas as ligas ligadas.'}</p>
    <div id="lgList" class="lg-list">${groups || '<p class="muted">Sem ligas com jogos agora.</p>'}</div>
    <div class="form-actions"><button class="primary-btn" data-action="lg-save">Guardar</button>
      <button class="ghost-btn btn-sm" data-action="refresh">Recarregar lista</button></div></div>`;
}

function adminCasino(c) {
  const test = '<br><button class="primary-btn" data-action="casino-test">Testar ligação</button><div id="casinoTest"></div>';
  if (c.bigbang) {
    return `<div class="panel">
      <div class="section-head"><h2>Casino — BigBang</h2><span class="pill ${c.error ? 'lost' : 'won'}">${c.error ? 'Erro' : c.sandbox ? 'Sandbox (teste)' : 'Real'}</span></div>
      ${c.error ? `<div class="form-error">${esc(c.error)}</div>` : ''}
      <div class="stat-grid"><div class="stat"><small>Jogos</small><strong>${c.games}</strong></div><div class="stat"><small>Fornecedores</small><strong>${c.providers}</strong></div>
        <div class="stat"><small>Apostado (dinheiro real)</small><strong>${money(c.bets)}</strong></div><div class="stat"><small>Ganhos pagos</small><strong>${money(c.wins)}</strong></div>
        <div class="stat"><small>GGR</small><strong>${money(c.bets - c.wins)}</strong></div><div class="stat"><small>Ganhos de Free Spins pagos</small><strong>${money(c.freeSpinWins)}</strong></div></div>
      <h3>Quem fornece os jogos</h3>
      <div class="form-actions"><label class="adm-switch"><input type="checkbox" data-action="casino-split"${c.split ? ' checked' : ''}${c.palace?.configured ? '' : ' disabled'}>
        Slots pela Palace · jogos ao vivo pela BigBang</label>
        ${c.palace?.configured ? '<button class="ghost-btn btn-sm" data-action="palace-test">Testar Palace</button>' : ''}</div>
      <div class="form-actions"><label class="adm-switch"><input type="checkbox" data-action="casino-fs-palace"${c.fsPalace ? ' checked' : ''}${c.palace?.configured ? '' : ' disabled'}>
        Free Spins pela Palace (trava a aposta / recusa aposta a mais) — o resto do casino fica na BigBang</label></div>
      <p class="muted">Ligado: as Free Spins abrem o jogo equivalente na Palace, onde a aposta pode ser travada no valor da rodada (ex.: €0,10) e uma aposta a mais é recusada. Se um jogo não existir na Palace, essa Free Spin abre na BigBang.${c.palace?.fsBetLocked ? '' : ' <strong>Travão da aposta: ✘ desligado</strong> — peça à Palace o nome do parâmetro e defina CASINO_FS_BET_PARAM no Railway para abrir já a €0,10.'}</p>
      <h4>Película "Comprar Rodadas Grátis"</h4>
      <p class="muted">Tapa o painel de compra de rodadas (e o de aposta dupla) com a arte original do jogo, como na Betclic. Por agora: Gates of Olympus, no computador.
        Experimente primeiro só para administradores (abra o jogo, o menu, as rodadas grátis) antes de ligar para todos.</p>
      <div class="form-actions"><label class="field adm-inline">Película <select data-action="casino-skins">
        ${[['off', 'Desligada'], ['admin', 'Só administradores (teste)'], ['all', 'Ligada para todos']].map(([v, t]) => `<option value="${v}"${(c.skins || 'off') === v ? ' selected' : ''}>${t}</option>`).join('')}
      </select></label></div>
      <p class="muted">${c.palace?.configured
    ? (c.split ? 'Ativo: os slots vêm da Palace (o saldo passa para a Palace enquanto o jogo está aberto e volta ao sair) e a BigBang fica só com as mesas ao vivo.' : 'Desligado: todos os jogos vêm da BigBang.')
    : `A Palace não está configurada: defina <strong>CASINO_API_URL</strong> ${c.palace?.urlSet ? '✔' : '✘'} e <strong>CASINO_API_TOKEN</strong> ${c.palace?.tokenSet ? '✔' : '✘'} no Railway.`}</p>
      ${c.palace?.configured ? `<h4>Aposta fixa das Free Spins</h4>
      <p class="muted">As Free Spins jogam-se a uma aposta fixa por rodada (ex.: 0,10 €). Na Palace, só se consegue <strong>impedir</strong> o jogador de apostar mais se esse valor for travado no próprio jogo, no lançamento — caso contrário a Palace executa a aposta que ele puser e uma aposta grande gasta várias Free Spins de uma vez.</p>
      <p class="muted">Travão da aposta: <strong>${c.palace?.fsBetLocked ? '✔ ligado' : '✘ desligado'}</strong>.
        ${c.palace?.fsBetLocked ? '' : 'Para ligar, peça à Palace o nome do parâmetro do endereço de jogo que fixa a aposta das rodadas e defina <strong>CASINO_FS_BET_PARAM</strong> com esse nome no Railway.'}</p>` : ''}
      <div id="palaceTest"></div>
      ${c.palace?.configured ? `<h4>Endereço de um jogo</h4>
      <p class="muted">Abre um jogo na Palace com a sua conta de administrador e mostra o endereço por onde ele abre (os códigos secretos ficam tapados). Serve para ver se o endereço traz a "jurisdição" que esconde "Comprar Rodadas Grátis" e o turbo.
        Escreva uma jurisdição (ex.: UK) para a pedir à Pragmatic e use "Abrir jogo" para ver se os botões desaparecem.</p>
      <div class="form-actions"><label class="field adm-inline">Jogo <input id="liName" value="Gates of Olympus" maxlength="80"></label>
        <label class="field adm-inline">Jurisdição <input id="liJur" placeholder="ex.: UK" maxlength="12" size="6"></label>
        <button class="ghost-btn btn-sm" data-action="launch-inspect">Ver endereço de um jogo</button>
        <button class="ghost-btn btn-sm" data-action="launch-open">Abrir jogo</button>
        <button class="ghost-btn btn-sm" data-action="launch-copy">Copiar resultado</button></div>
      <pre class="raw-odds hidden" id="liOut"></pre>` : ''}
      <div class="form-actions"><label class="adm-switch"><input type="checkbox" data-action="casino-premium"${c.premium ? ' checked' : ''}> Preferir as versões Premium (jogos originais do fornecedor)</label></div>
      <p class="muted">Quando o mesmo jogo existe nas duas versões: <b>Standard</b> é o motor próprio da BigBang (cópia, funciona em qualquer plano); <b>Premium</b> é o jogo original do fornecedor (precisa de saldo pré-pago na conta BigBang e paga uma % de GGR mais alta). Os Premium não têm modo demonstração.</p>
      <p class="muted"><b>Desligado</b> (recomendado): os jogos <b>Premium são escondidos</b> do casino — ficam só os Standard, onde o "Comprar Rodadas Grátis" e o turbo podem ser escondidos (jurisdição PT). <b>Ligado</b>: mostra também os Premium, mas nesses o botão de comprar bónus <b>não</b> se consegue esconder (correm no lado do fornecedor).</p>
      <h4>Jurisdição BigBang (tentar esconder "Comprar Rodadas Grátis")</h4>
      <p class="muted">Enviado em cada lançamento BigBang. Se a BigBang aceitar, abre a versão regulada (sem comprar bónus); se não reconhecer, o jogo abre na mesma (volta a lançar sem a jurisdição). Como não sabemos o nome exato do parâmetro da BigBang, defina o <strong>nome</strong> e o <strong>valor</strong> — experimente nome <code>jurisdiction</code> e valor <code>PT</code>. Depois abra um slot e veja se o botão desaparece. Valor vazio = desligado.</p>
      <div class="form-actions">
        <label class="field adm-inline">Nome do parâmetro <input id="bbJurKey" value="${esc(c.bbJurisdictionKey || '')}" placeholder="jurisdiction" maxlength="40" size="14"></label>
        <label class="field adm-inline">Valor <input id="bbJurVal" value="${esc(c.bbJurisdiction || '')}" placeholder="ex.: PT (vazio = desligado)" maxlength="20" size="10"></label>
        <button class="ghost-btn btn-sm" data-action="bb-jurisdiction">Gravar</button>
        <span class="muted">Agora: <strong>${c.bbJurisdiction ? `${esc(c.bbJurisdictionKey || 'jurisdiction')}=${esc(c.bbJurisdiction)}` : 'desligado'}</strong></span></div>
      <h4>Aposta fixa das Free Spins (abrir já a €0,10)</h4>
      <p class="muted">Para o jogo de Free Spins abrir já com a aposta da rodada (ex.: €0,10), a BigBang precisa de um parâmetro no lançamento com o valor da aposta. Escreva aqui o <strong>nome</strong> desse parâmetro (ex.: <code>bet</code>, <code>default_bet</code>, <code>coin</code>). O valor é posto automaticamente (a aposta da Free Spin). Vazio = não envia. Se a BigBang recusar, o jogo abre à mesma.</p>
      <div class="form-actions"><label class="field adm-inline">Nome do parâmetro da aposta <input id="bbBetParam" value="${esc(c.bbBetParam || '')}" placeholder="ex.: bet (vazio = desligado)" maxlength="40" size="14"></label>
        <button class="ghost-btn btn-sm" data-action="bb-betparam">Gravar</button>
        <span class="muted">Agora: <strong>${c.bbBetParam ? esc(c.bbBetParam) : 'desligado'}</strong></span></div>
      <p class="muted">Testar sem gravar: escreva o jogo e (opcional) o nome/valor acima, e use os botões. Abre em modo demonstração (sem dinheiro) para ver se o botão de comprar bónus desaparece.</p>
      <div class="form-actions"><label class="field adm-inline">Jogo <input id="bbLiName" value="Gates of Olympus" maxlength="80"></label>
        <button class="ghost-btn btn-sm" data-action="bb-launch-inspect">Ver endereço de um jogo</button>
        <button class="ghost-btn btn-sm" data-action="bb-launch-open">Abrir jogo</button>
        <button class="ghost-btn btn-sm" data-action="bb-launch-copy">Copiar resultado</button></div>
      <pre class="raw-odds hidden" id="bbLiOut"></pre>
      <h3>Carteira integrada — URLs a configurar na chave (Painel BigBang)</h3>
      <div class="table-wrap"><table><tbody>
        <tr><td><strong>user_data</strong> (GET)</td><td><code>${esc(c.callbacks.userData)}</code></td></tr>
        <tr><td><strong>balance_change</strong> (POST)</td><td><code>${esc(c.callbacks.balanceChange)}</code></td></tr>
      </tbody></table></div>
      <p class="muted">O saldo nunca sai da Bet62: o BigBang pede o saldo e envia cada aposta/ganho assinados com a chave (HMAC), aplicados uma única vez por transação.
        ${c.sandbox ? 'Chave de teste (ek_test_): os jogos correm com saldo virtual e nenhum dinheiro real é movido.' : ''}
        Para mudar de chave (teste ↔ real) altere <strong>BIGBANG_API_KEY</strong> no Railway.</p>
      ${c.serverDelay ? `<h3>Rapidez do servidor (cada rodada passa por aqui 2 vezes)</h3>
        <div class="stat-grid"><div class="stat"><small>Atraso típico</small><strong>${c.serverDelay.p50} ms</strong></div>
          <div class="stat"><small>Atraso nos piores 1%</small><strong class="${c.serverDelay.p99 > 200 ? 'red' : ''}">${c.serverDelay.p99} ms</strong></div>
          <div class="stat"><small>Pior momento</small><strong class="${c.serverDelay.max > 1000 ? 'red' : ''}">${c.serverDelay.max} ms</strong></div></div>
        <p class="muted">Último minuto. Abaixo de ~100 ms nos piores 1% o servidor não atrasa os jogos; acima de 200 ms, os jogos podem encravar por espera do servidor (não do fornecedor).</p>` : ''}
      <h3>Últimas chamadas do BigBang à carteira</h3>
      ${c.calls?.length ? `<div class="table-wrap"><table><thead><tr><th>Hora</th><th>Chamada</th><th>Jogador</th><th>Estado</th><th>Detalhe</th></tr></thead><tbody>
        ${c.calls.map((x) => `<tr><td>${esc(fmtDateTime(x.at))}</td><td>${esc(x.kind)}</td><td><code>${esc(x.username)}</code></td><td><span class="pill ${x.status === 200 ? 'won' : 'lost'}">${x.status}</span></td><td>${esc(x.detail)}</td></tr>`).join('')}
      </tbody></table></div>`
        : '<div class="notice">Ainda não chegou nenhuma chamada desde o último arranque do servidor. Se um jogo diz "Insufficient Balance", o BigBang não está a chamar estes URLs: confirme no Painel BigBang que a chave está em <strong>carteira integrada (seamless)</strong> com os dois URLs acima.</div>'}
      ${test}</div>
    <form class="panel" data-form="casino-hidden"><h3>Jogos escondidos</h3>
      <p class="muted">Jogos que não aparecem no casino (lobby, pesquisa, fornecedores e "do mesmo estilo"). Um por linha: o nome do jogo como aparece no site, ou o ID (está no URL: #/casino/jogo/ID).</p>
      <div class="field"><textarea name="hidden" rows="5">${esc((c.hidden || []).join('\n'))}</textarea></div>
      <div class="form-actions"><button class="primary-btn">Guardar</button></div></form>
    <div class="panel"><h3>Sportsbooks da Big Bang (só administrador)</h3>
      <p class="muted">Casas de apostas e esports ligadas à Big Bang (Betby, BTi, SABA, LuckSport, TF Gaming). Estão <b>escondidas do casino público</b> — aqui podes abri-las com a tua conta para ver como funcionam e como vêm os dados (odds, mercados). Abrem com dinheiro real (não têm demo).</p>
      <div class="form-actions"><button class="ghost-btn btn-sm" data-action="sb-load">Carregar lista</button></div>
      <div id="sbList"></div>
      <h4>Procurar no catálogo (para encontrar o nome/ID reais)</h4>
      <p class="muted">Se os sportsbooks aparecem "não encontrado", procura aqui no catálogo completo da Big Bang (inclui os escondidos). Escreve parte do nome ou do fornecedor (ex.: <code>sport</code>, <code>betby</code>, <code>bet</code>, <code>saba</code>, <code>esport</code>). Depois podes abrir qualquer resultado com a tua conta.</p>
      <div class="form-actions"><input id="sbSearch" placeholder="ex.: betby, sport, esport…" autocomplete="off" maxlength="60">
        <button class="ghost-btn btn-sm" data-action="sb-search">Procurar</button></div>
      <div id="sbSearchOut"></div></div>`;
  }
  if (!c.enabled) {
    return `<div class="panel"><div class="notice">O servidor não está a ver a configuração do casino:
      <strong>CASINO_API_URL</strong> ${c.urlSet ? '✔ definido' : '✘ em falta'} ·
      <strong>CASINO_API_TOKEN</strong> ${c.tokenSet ? '✔ definido' : '✘ em falta'}.<br>
      Defina-as no servidor (ou no ficheiro <code>.env</code> na pasta do projeto) e reinicie o servidor.</div>${test}</div>`;
  }
  return `<div class="panel">
    <div class="section-head"><h2>Casino — agente ${esc(c.agent?.name || '')}</h2><span class="pill ${c.error ? 'lost' : 'won'}">${c.error ? 'Erro' : 'Ligado'}</span></div>
    ${c.error ? `<div class="form-error">${esc(c.error)}</div>` : ''}
    <div class="stat-grid"><div class="stat"><small>Pontos do agente</small><strong>${c.agent ? esc(Number(c.agent.balance).toLocaleString('pt-PT')) : '—'}</strong></div>
      <div class="stat"><small>Enviado para o casino</small><strong>${money(c.sentToCasino)}</strong></div>
      <div class="stat"><small>Devolvido do casino</small><strong>${money(c.returnedFromCasino)}</strong></div></div>
    ${test}
    <p class="muted">Cada depósito de um jogador no casino consome pontos do agente. Mantenha pontos suficientes, ou os jogadores não conseguem entrar nos jogos. Os jogos correm sempre com o RTP por omissão do fornecedor.</p>
  </div>`;
}

function addonPanel(title, t, what) {
  if (!t?.enabled) return `<p class="muted">${esc(title)}: desligado.</p>`;
  const counts = Object.entries(t.events || {}).map(([k, v]) => `${STATUS_LABEL[k] || k}: ${v}`).join(' · ') || '—';
  const f = t.last?.fixtures;
  const lv = t.last?.live;
  const last = (f ? `última importação ${esc(fmtDateTime(f.at))} (${f.matches ?? f.games ?? 0} jogos, ${f.priced ?? 0} com odds)` : 'ainda não executado')
    + (lv && lv.liveOddsChecked !== undefined ? ` · ao vivo: ${lv.live ?? 0} jogos, ${lv.liveMarketsOpen ?? 0} com mercado aberto` : '');
  const badge = t.addonMissing ? '<span class="pill lost">Sem Sports Addon</span>' : t.lastError ? '<span class="pill lost">Erro</span>' : '<span class="pill won">Ligado</span>';
  const ws = t.liveSocket?.enabled
    ? ` · ao vivo por WebSocket: ${t.liveSocket.fatal ? `parado (${esc(t.liveSocket.fatal)})` : `${t.liveSocket.following} encontro(s) seguidos`}` : '';
  return `<h3>${esc(title)} ${badge}</h3>
    <p class="muted">${esc(what)} ${last}${ws}.</p>
    <p>Eventos: <strong>${esc(counts)}</strong></p>
    ${t.addonMissing ? '<div class="form-error">O token não tem o Sports Addon, necessário para este desporto.</div>' : t.lastError ? `<div class="form-error">Último erro (${esc(fmtDateTime(t.lastErrorAt))}): ${esc(t.lastError)}</div>` : ''}`;
}

function sportsAddonPanels(f) {
  const panels = [addonPanel('Ténis ATP/WTA', f.tennis, 'Odds de vencedor (pré-jogo e ao vivo), pontos ao vivo, H2H, previsões e ranking.')
    + (f.tennis?.liveSocket?.enabled ? liveSocketPanel(f.tennis.liveSocket).replace('WebSocket ao vivo', 'WebSocket ao vivo — ténis') : '')];
  const what = {
    basquetebol: 'Vencedor com prolongamento (pré-jogo e ao vivo), estatísticas por equipa e box score, previsões e classificação.',
    hoquei: 'Resultado em tempo regulamentar (1X2) ou vencedor com prolongamento, H2H, previsões e classificação.',
    dardos: 'Vencedor do encontro, legs por set, H2H com médias, previsões e ranking PDC.',
  };
  for (const s of f.sports || []) panels.push(addonPanel(SPORT_META[s.sport]?.name || s.name, s, what[s.sport] || ''));
  return `<h3>Sports Addon</h3>${panels.map((p) => `<div class="addon-block">${p}</div>`).join('')}<br>`;
}

// ---- SportScore: what its routes really carry, raw (to build the 3D mini fields from it) ----
const SS_SPORTS = [['football', 'Futebol'], ['basketball', 'Basquetebol'], ['tennis', 'Ténis'], ['cricket', 'Críquete']];
let ssLast = null; // the last raw answer shown, for "Copiar"
function adminSportScore(st) {
  if (!st.enabled) return '<div class="panel"><h2>SportScore</h2><p class="muted">Desligado: retire <b>SPORTSCORE=0</b> das Variables do Railway.</p></div>';
  return `<div class="panel">
    <div class="section-head"><h2>SportScore</h2><span class="pill ${st.keySet ? 'won' : 'lost'}">${st.keySet ? 'Chave definida' : 'Sem chave'}</span></div>
    <p class="muted">Dados de futebol, basquetebol, ténis e críquete (sem iframe: só os dados). A chave fica só no Railway, na variável <b>SPORTSCORE_API_KEY</b> — nunca aparece aqui.
      ${st.keySet ? `Enviada por: <b>${esc(st.keyVia)}</b> (mude com <b>SPORTSCORE_KEY_HEADER</b>, ou <b>SPORTSCORE_KEY_PARAM</b> se for no endereço).` : ''}</p>
    <p class="muted">Endereço: <code>${esc(st.baseUrl)}</code> · pedidos hoje: <b>${st.usedToday}</b> · respostas guardadas ${st.cacheSeconds} s.</p>
    <h3>1. Jogos ao vivo e recentes</h3>
    <div class="form-actions">${SS_SPORTS.map(([k, n]) => `<button class="ghost-btn btn-sm" data-action="ss-matches" data-sport="${k}">${n}</button>`).join('')}</div>
    <div id="ssList"></div>
    <h3>2. Um jogo</h3>
    <p class="muted">Escolha um jogo na lista acima (Detalhe / Tracker) ou escreva aqui o slug ou o id.</p>
    <div class="form-actions">
      <label class="field adm-inline">Desporto <select id="ssSport">${SS_SPORTS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label>
      <label class="field adm-inline">Slug <input id="ssSlug" placeholder="ex.: benfica-vs-porto" maxlength="200"></label>
      <button class="ghost-btn btn-sm" data-action="ss-match">Detalhe</button>
      <label class="field adm-inline">Id <input id="ssId" placeholder="ex.: 7420812" maxlength="40" size="10"></label>
      <button class="ghost-btn btn-sm" data-action="ss-tracker">Tracker (posição / animação)</button>
    </div>
    <div id="ssOut"></div>
    <h3>3. Ligação automática (teste)</h3>
    <p class="muted">Escreva o desporto e as duas equipas como estão no site; o servidor procura o jogo na SportScore e devolve o <b>id do tracker</b> ao vivo (o tópico do feed da bola). É o passo que vai ligar cada jogo do site ao campo 3D — aqui só para confirmar.</p>
    <div class="form-actions">
      <label class="field adm-inline">Desporto <select id="ssrSport">${SS_SPORTS.filter(([k]) => k !== 'football').map(([k, n]) => `<option value="${{ basketball: 'basquetebol', tennis: 'tenis', cricket: 'criquete' }[k]}">${n}</option>`).join('')}</select></label>
      <label class="field adm-inline">Casa <input id="ssrHome" placeholder="ex.: Pakistan" maxlength="120"></label>
      <label class="field adm-inline">Fora <input id="ssrAway" placeholder="ex.: Sri Lanka" maxlength="120"></label>
      <button class="primary-btn btn-sm" data-action="ss-resolve">Encontrar tracker</button>
    </div>
    <div id="ssrOut"></div>
    ${st.calls?.length ? `<h3>Últimos pedidos</h3><div class="table-wrap"><table><thead><tr><th>Hora</th><th>Rota</th><th>Parâmetros</th><th>Resultado</th><th>Tempo</th></tr></thead><tbody>
      ${st.calls.map((c) => `<tr><td>${esc(fmtDateTime(c.at))}</td><td>${esc(c.route)}</td><td>${esc(Object.entries(c.params).map(([k, v]) => `${k}=${v}`).join(' '))}</td>
        <td><span class="pill ${c.ok ? 'won' : 'lost'}">${c.ok ? 'OK' : `Erro ${c.status || ''}`}</span></td><td>${c.ms} ms</td></tr>`).join('')}</tbody></table></div>` : ''}
  </div>`;
}
/** Ids a match's detail may carry for the tracker (id, match_id, tracker_id… at any depth), first ones first. */
function ssIds(data) {
  const out = [];
  const walk = (o, depth) => {
    if (!o || typeof o !== 'object' || depth > 4 || out.length >= 6) return;
    for (const [k, v] of Object.entries(o)) {
      if (/^(id|match_id|matchId|event_id|eventId|tracker_id|trackerId|external_id|thesports_id)$/.test(k) && (typeof v === 'number' || (typeof v === 'string' && /^[\w-]{1,40}$/.test(v)))) {
        if (!out.some((x) => x.id === String(v))) out.push({ key: k, id: String(v) });
      } else if (typeof v === 'object') walk(v, depth + 1);
    }
  };
  walk(data, 0);
  return out;
}
/** The matches of a list answer, whatever its shape: id, slug and a readable label of each. */
function ssMatches(data) {
  const list = Array.isArray(data) ? data : data?.matches || data?.data || data?.results || [];
  const name = (t) => (typeof t === 'string' ? t : t?.name || t?.short_name || t?.title || '');
  return (Array.isArray(list) ? list : []).map((m) => ({
    // SportScore's list has no id nor slug: only url "/tennis/match/<slug>/" (the tracker id comes with the detail).
    id: m.id ?? m.match_id ?? m.event_id ?? '', slug: m.slug || m.match_slug || /\/match\/([^/?#]+)/.exec(m.url || '')?.[1] || '',
    label: m.name || m.title || [name(m.home_team || m.home || m.homeTeam), name(m.away_team || m.away || m.awayTeam)].filter(Boolean).join(' vs ') || '—',
    status: [m.status === 'live' ? '🔴 ao vivo' : '', m.status_text || m.status?.description || m.status?.type || (m.status !== 'live' ? m.status : '') || m.state || ''].filter(Boolean).join(' · '),
    live: m.status === 'live' || m.status?.type === 'inprogress',
    score: m.score ? (typeof m.score === 'string' ? m.score : JSON.stringify(m.score)) : [m.home_score ?? m.homeScore?.current, m.away_score ?? m.awayScore?.current].filter((x) => x != null).join(' - '),
    league: name(m.competition || m.tournament || m.league),
  })).sort((a, b) => b.live - a.live); // the games in play first
}
function ssRaw(r, title) {
  ssLast = r.raw || (r.nonJson ? `${r.links?.join('\n') || ''}\n\n${r.text}` : null);
  return `<h4>${esc(title)} ${r.ok ? `<span class="pill won">OK</span>` : `<span class="pill lost">Erro ${r.status || ''}</span>`}
    <small class="muted">${r.ms ?? '?'} ms${r.cached ? ' · da memória' : ''}${r.size ? ` · ${Math.round(r.size / 1024)} KB` : ''}</small></h4>
    ${r.ok ? `<div class="form-actions"><button class="ghost-btn btn-sm" data-action="ss-copy">Copiar resposta</button></div><pre class="raw-odds">${esc(r.raw)}</pre>` : `<div class="form-error">${esc(r.error || 'Sem resposta.')}</div>`}
    ${r.nonJson ? `${r.links?.length ? `<h4>Endereços que a página carrega</h4><ul class="ss-links">${r.links.map((l) => `<li><code>${esc(l)}</code></li>`).join('')}</ul>` : ''}
      <div class="form-actions"><button class="ghost-btn btn-sm" data-action="ss-copy">Copiar página</button></div><pre class="raw-odds">${esc(r.text)}</pre>` : ''}`;
}

// ---- TheSports live tracker (MQTT): admin test, watches the feed without touching the site ----
function adminTheSports(d) {
  if (!d.enabled) return '<div class="panel"><h2>TheSports ao vivo</h2><p class="muted">Desligado: defina <b>THESPORTS_MQTT_URL</b> nas Variables do Railway (e, se o servidor pedir, <b>THESPORTS_MQTT_USER</b> e <b>THESPORTS_MQTT_PASS</b>).</p></div>';
  return `<div class="panel">
    <div class="section-head"><h2>TheSports ao vivo</h2><span class="pill ${d.connected ? 'won' : 'lost'}">${d.connected ? 'Ligado' : 'Desligado'}</span></div>
    <p class="muted">Teste da posição da bola ao vivo, sem mexer no site. Carregue em <b>Ligar e ouvir</b> para seguir todos os jogos ao vivo do feed; a tabela atualiza-se sozinha. Para ao fim de 15 minutos sozinho.</p>
    <div class="form-actions">
      <button class="primary-btn btn-sm" data-action="ts-listen">${d.listeningAll ? 'A ouvir…' : 'Ligar e ouvir'}</button>
      <button class="ghost-btn btn-sm" data-action="ts-stop">Parar</button>
      <button class="ghost-btn btn-sm" data-action="ts-clear">Limpar</button>
      ${d.lastError ? `<span class="pill lost">${esc(d.lastError)}</span>` : ''}
    </div>
    <div id="tsCourtWrap" class="ts-court-wrap hidden">
      <div class="ts-court-head"><span id="tsCourtName" class="muted"></span>
        <label class="field adm-inline">Campo <select id="tsCourtSport">
          <option value="tennis">Ténis</option><option value="basketball">Basquetebol</option><option value="cricket">Críquete</option></select></label>
        <button class="ghost-btn btn-sm" data-action="ts-court-close">Fechar campo</button></div>
      <div id="tsCourt" class="ts-court"></div>
    </div>
    <div id="tsLive">${theSportsLive(d)}</div>
  </div>`;
}
function theSportsLive(d) {
  const g = d.games || [];
  return `${theSportsCourtDiag(d.court)}<p class="muted">Mensagens recebidas: <b>${d.messages || 0}</b> · jogos vistos: <b>${d.matches || 0}</b></p>
    ${g.length ? `<div class="table-wrap"><table><thead><tr><th>Jogo (id)</th><th>Resultado</th><th>Bola X</th><th>Bola Y</th><th class="num">Stats</th><th class="num">Jog.</th><th>Atualizado</th><th></th></tr></thead><tbody>
      ${g.map((m) => `<tr><td><code>${esc(m.id)}</code></td><td>${esc(m.score || '—')}</td>
        <td>${m.ball ? m.ball.x.toFixed(2) : '—'}</td><td>${m.ball ? m.ball.y.toFixed(2) : '—'}</td>
        <td class="num">${m.stats}</td><td class="num">${m.players}</td><td>${esc(fmtDateTime(m.lastAt))}</td>
        <td>${m.ball ? `<button class="ghost-btn btn-sm" data-action="ts-court" data-id="${esc(m.id)}">Ver campo</button>` : ''}</td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">Ainda sem jogos. Carregue em "Ligar e ouvir" (precisa de jogos ao vivo no feed).</p>'}`;
}
// Diagnóstico do campo 3D na página do site: para cada jogo que alguém esteja a ver, mostra se o
// tracker resolveu e se estão a chegar bolas. É aqui que se vê porque é que a bola não mexe no site.
function theSportsCourtDiag(c) {
  if (!c) return '';
  const rows = c.matches || [];
  return `<div class="panel"><div class="section-head"><h3>Campo 3D no site (ao vivo)</h3>
      <span class="pill ${c.watching ? 'won' : ''}">${c.watching} a seguir · ${c.viewers} a ver</span></div>
    <p class="muted">Abra um jogo ao vivo de ténis/basquete/críquete no site (separador Tracker); os registos ficam aqui <b>uns minutos depois de fechar</b>, para poder vir ver o que aconteceu.</p>
    ${rows.length ? `<div class="table-wrap"><table><thead><tr><th>Jogo</th><th>Tracker</th><th>Estado</th><th class="num">Msgs</th><th class="num">Bolas</th><th>Última bola</th></tr></thead><tbody>
      ${rows.map((m) => `<tr><td>${esc(m.home || '?')} vs ${esc(m.away || '?')} <small class="muted">#${esc(m.eventId)} · ${esc(m.sport || '')} · ${m.active ? '🔴 a ver' : m.endedAt ? `fechado ${esc(fmtDateTime(m.endedAt))}` : ''}</small></td>
        <td>${m.trackerId ? `<code>${esc(m.trackerId)}</code>${m.ids && m.ids.length > 1 ? `<br><small class="muted">+ ${esc(m.ids.slice(1).join(', '))}</small>` : ''}` : '<span class="pill lost">sem tracker</span>'}</td>
        <td>${m.trackerId
          ? (m.balls ? '<span class="pill won">bola a chegar</span>'
            : m.msgs ? 'a ouvir, sem posição'
              : m.inFeed ? 'no feed, a aguardar posição'
                : '<span class="pill lost">id não está no feed ⚠️</span>')
          : `<span class="muted">${esc(m.reason || '—')}</span>`}</td>
        <td class="num">${m.msgs}</td><td class="num">${m.balls}</td><td>${m.lastBallAt ? esc(fmtDateTime(m.lastBallAt)) : '—'}</td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">Ainda sem registos. Abra um jogo ao vivo no site e volte aqui.</p>'}</div>`;
}

function adminFeed(f) {
  const last = (k, label) => {
    const r = f.last?.[k];
    if (!r) return `<tr><td>${label}</td><td colspan="2" class="muted">ainda não executado</td></tr>`;
    const info = Object.entries(r).filter(([key]) => key !== 'at').map(([key, v]) => `${key}: ${v}`).join(' · ');
    return `<tr><td>${label}</td><td>${esc(fmtDateTime(r.at))}</td><td>${esc(info)}</td></tr>`;
  };
  const counts = Object.entries(f.events || {}).map(([k, v]) => `${STATUS_LABEL[k] || k}: ${v}`).join(' · ') || '—';
  return `<div class="panel">
    <div class="section-head"><h2>Futebol — ${esc(f.provider)}</h2><span class="pill ${f.enabled ? 'won' : 'lost'}">${f.enabled ? 'Ligado' : 'Desligado'}</span></div>
    ${f.enabled
      ? `<p class="muted">Jogos, odds (média das casas de apostas), marcadores ao vivo e resultados são importados automaticamente. As apostas são liquidadas quando o jogo termina.</p>
         <p>Eventos importados: <strong>${esc(counts)}</strong></p>
         ${f.requestBudget ? `<p class="muted">Pedidos ao Bzzoiro no último minuto: <strong>${f.requestBudget.requestsLastMinute}</strong>${f.requestBudget.perMinute ? ` de ${f.requestBudget.perMinute}/min (BZZOIRO_MAX_RPM)` : ''}${f.requestBudget.pausedUntil ? ` · <span class="pill lost">em pausa até ${esc(fmtDateTime(f.requestBudget.pausedUntil))} (429)</span>` : ''}</p>` : ''}
         ${f.lastError ? `<div class="form-error">Último erro (${esc(fmtDateTime(f.lastErrorAt))}): ${esc(f.lastError)}</div>` : ''}
         <div class="table-wrap"><table><thead><tr><th>Sincronização</th><th>Última execução</th><th>Resultado</th></tr></thead><tbody>
           ${last('fixtures', 'Jogos e odds')}${last('live', 'Ao vivo')}${last('results', 'Resultados')}
         </tbody></table></div><br>
         ${liveSocketPanel(f.liveSocket)}
         ${sportsAddonPanels(f)}
         ${proplinePanel(f.propline)}
         <button class="primary-btn" data-action="feed-sync">Sincronizar agora</button>`
      : `<p class="muted">Bzzoiro desligado (sem <strong>BZZOIRO_API_TOKEN</strong>).</p>`}
  </div>
  <div class="panel">${maintenancePanel(f.maintenance, f.winhouse?.feed?.health?.state)}</div>
  ${f.winhouse?.feed?.health ? `<div class="panel">${winhouseHealthPanel(f.winhouse.feed.health)}</div>` : ''}
  <div class="panel">${winhousePanel(f.winhouse)}</div>
  <div class="panel"><h3>Emblemas das equipas</h3>
    <p class="muted">Logos oficiais do API-Football (chave <strong>API_FOOTBALL_KEY</strong>), guardados aqui de vez: as ligas principais vêm inteiras num pedido cada, e as outras equipas são procuradas pelo nome. Cores das camisolas do TheSportsDB.</p>
    <div class="form-actions"><button class="ghost-btn btn-sm" data-action="tl-check">Verificar logos</button>
      <button class="ghost-btn btn-sm" data-action="tl-run">Procurar logos agora</button></div><div id="tlCheck"></div></div>
  <div class="panel"><h3>Estatísticas GOAL API</h3>
    <p class="muted">H2H, classificação e últimos 5 jogos no separador Estatísticas dos jogos de futebol das ligas grandes e médias (só estatísticas, sem odds). Chave <strong>GOAL_API_KEY</strong> nas Variables do Railway; no máximo <strong>GOAL_API_DAILY</strong> pedidos por dia (900 por omissão; o plano grátis dá 1000). Os jogos ligam-se pelo nome das equipas e pela hora.</p>
    <div class="form-actions"><button class="ghost-btn btn-sm" data-action="ga-check">Verificar GOAL API</button>
      <button class="ghost-btn btn-sm" data-action="ga-refresh">Pedir de novo a lista de jogos</button></div><div id="gaCheck"></div></div>
  <div class="panel"><h3>Fonte principal dos jogos</h3>
    <p class="muted">Que fonte o site mostra: <b>WinHouse</b> (atual) ou <b>BETBY</b> (jogos, nomes, ligas, estado ao vivo e mercados principais da BETBY: 1X2, dupla hipótese, empate anula, golos, ambas marcam, vencedor, handicap e sets). Funciona como um interruptor: a fonte em uso recebe tudo; a outra <b>deixa de receber dados</b> (só continua a ler os resultados enquanto houver apostas abertas nos jogos dela, para as liquidar) e os seus jogos ficam fora das listas. Um jogo BETBY termina quando a BETBY o confirma (ou 10 min depois de dizer que acabou) e as apostas liquidam sozinhas. <b>Teste com o site em manutenção</b>: o feed é o de demonstração.</p>
    <div class="form-actions"><button class="ghost-btn btn-sm" data-action="fp-load">Ver estado</button>
      <button class="ghost-btn btn-sm" data-action="fp-set" data-primary="winhouse">Usar WinHouse</button>
      <button class="primary-btn btn-sm" data-action="fp-set" data-primary="betby">Usar BETBY</button>
      <button class="ghost-btn btn-sm" data-action="fp-sync">Importar BETBY agora</button></div><div id="fpOut"></div></div>
  <div class="panel"><h3>Ligação WinHouse ↔ BETBY</h3>
    <p class="muted">Cada jogo da WinHouse ao vivo é ligado ao mesmo jogo da BETBY, para mostrar o que a WinHouse não envia: o <b>desempate por penáltis</b> e o seu resultado ("Pénaltis 4-3"). Só acrescenta informação: odds, mercados e liquidação da WinHouse não mudam. A ligação é feita por camadas: desporto e hora (10 min), resultado e minuto iguais, uma equipa claramente igual, liga como desempate e um dicionário de nomes que aprende. O que sobrar liga-se aqui à mão (e ensina o dicionário).</p>
    <div class="form-actions"><button class="ghost-btn btn-sm" data-action="bl-load">Ver ligações</button></div><div id="blOut"></div></div>
  <div class="panel"><h3>Vencedores de competição (WinHouse)</h3>
    <p class="muted">Fórmula 1, Copa do Mundo e outros eventos sem dois lados (um título e a lista de pilotos / equipas). Aparecem no site com "Aposta já"; a liquidação é sua, em Liquidação, quando a competição acabar (nunca são anulados pela regra das 72 h). Aqui vê como a WinHouse os envia e quais estão no site com preços.</p>
    <div class="form-actions"><button class="ghost-btn btn-sm" data-action="wo-load">Ver eventos</button>
      <button class="ghost-btn btn-sm" data-action="wo-probe">Perguntar à WinHouse agora</button></div><div id="woOut"></div><pre class="raw hidden" id="woProbe"></pre></div>
  <div class="panel betby-size"><h3>Minicampo BETBY — tamanho</h3>
    <p class="muted">Cada desporto tem um campo com forma diferente (o ténis é alto, o basquetebol largo e baixo). Aqui ajusta a <b>altura</b> do minicampo de cada um: <b>100%</b> é o tamanho normal, menos encolhe (tira faixas vazias), mais aumenta (quando o campo aparece cortado em baixo). Vale para telemóvel e computador. O site muda depois de <b>Guardar</b> (os jogadores veem ao abrir um jogo).</p>
    <div class="form-actions"><button class="ghost-btn btn-sm" data-action="bs-load">Ajustar o minicampo</button></div><div id="bsOut"></div></div>
  <div class="panel"><h3>Coletor de mercados BETBY</h3>
    <p class="muted">Lê os mercados de jogador da BETBY no servidor (que a WinHouse não tem) para os oferecermos e liquidarmos nós, com a GOAL API a dizer quem marcou. Opt-in: <strong>BETBY_COLLECT=1</strong> + <strong>BETBY_BRAND_ID</strong> nas Variables. Só funciona se a BETBY tiver autorizado o IP do servidor (senão: HTTP 503 <code>bb-rsn: bc</code>). A verificação mostra se o servidor alcança a BETBY e a forma crua dos mercados e do catálogo de nomes.</p>
    <div class="form-actions"><button class="ghost-btn btn-sm" data-action="bb-check">Verificar coletor BETBY</button></div><div id="bbCheck"></div></div>
  <div class="panel"><h3>Descobrir rotas da BETBY (demo)</h3>
    <p class="muted">Pede <b>uma rota</b> ao feed da BETBY configurado (por omissão <code>demoapi.betby.com</code>) e mostra a resposta crua — para descobrir que rotas existem e a forma dos dados. O servidor só aceita um <b>caminho</b> (<code>/api/…</code>), nunca outro host; <code>{brand}</code> e <code>{locale}</code> são preenchidos automaticamente. <b>Diagnóstico apenas:</b> nada é servido a jogadores, e exibir ao vivo dados licenciados exige licença própria.</p>
    <div class="form-actions"><input id="bbPath" placeholder="/api/v4/live/brand/{brand}/{locale}/0" maxlength="400" autocomplete="off">
      <button class="ghost-btn btn-sm" data-action="bb-raw">Pedir rota</button></div>
    <div class="form-actions">
      <button class="ghost-btn btn-sm" data-action="bb-raw-preset" data-path="/api/v4/live/brand/{brand}/{locale}/0">Índice live</button>
      <button class="ghost-btn btn-sm" data-action="bb-raw-preset" data-path="/api/v4/prematch/brand/{brand}/{locale}/0">Índice prematch</button>
      <button class="ghost-btn btn-sm" data-action="bb-raw-preset" data-path="/api/v3/descriptions/brand/{brand}/markets/pt">Catálogo de mercados</button>
      <button class="ghost-btn btn-sm" data-action="bb-raw-preset" data-path="/api/v1/side/brand/{brand}/0">Side feed (índice)</button>
      <button class="primary-btn btn-sm" data-action="bb-side">Trackers por jogo (resolver XY)</button>
      <button class="primary-btn btn-sm" data-action="bb-sample">Amostra de jogos BETBY</button>
      <button class="primary-btn btn-sm" data-action="bb-future">Procurar jogos 120–180 dias à frente</button>
    </div>
    <div class="form-actions"><input id="bbWsPath" value="/api/v1/ws_new?brand_id={brand}&lang=en-GB" maxlength="400" autocomplete="off">
      <input id="bbWsSend" placeholder="mensagem a enviar ao abrir (opcional)" maxlength="2000" autocomplete="off">
      <button class="primary-btn btn-sm" data-action="bb-ws">Ouvir websocket (12 s)</button></div>
    <div class="form-actions"><input id="bbMarketId" placeholder="Nº do mercado (ex.: 60255)" maxlength="8" autocomplete="off" inputmode="numeric">
      <button class="primary-btn btn-sm" data-action="bb-market">Ver mercado no catálogo BETBY</button></div>
    <div class="form-actions"><input id="bbGameId" placeholder="Nº do jogo (URL #/jogo/N)" maxlength="30" autocomplete="off">
      <button class="primary-btn btn-sm" data-action="bb-game">Porque estão bloqueados os mercados deste jogo?</button>
      <button class="primary-btn btn-sm" data-action="bb-unsettled">Bilhetes BETBY por liquidar (por mercado)</button></div>
    <div class="form-actions"><input id="bbFindQ" placeholder="Liga, país ou equipa (ex.: Nations League)" maxlength="80" autocomplete="off">
      <button class="primary-btn btn-sm" data-action="bb-find">Procurar no feed BETBY (está no site? porquê não?)</button></div>
    <pre id="bbRawOut" class="raw-odds hidden"></pre></div>
  <div class="panel"><h3>Transmissões Streamed.pk (teste) <span class="pill">Só diagnóstico</span></h3>
    <p class="muted">Consulta os jogos que estão ao vivo no Streamed.pk e compara equipas e desporto com os jogos que já existem no site. Não importa nem cria eventos e não altera odds, mercados, apostas ou liquidação. O teste detalhado pede também os links de incorporação dos servidores encontrados.</p>
    <div class="form-actions">
      <button class="ghost-btn btn-sm" data-action="streamed-live-test">Procurar jogos ao vivo</button>
      <button class="primary-btn btn-sm" data-action="streamed-live-resolve">Procurar e obter links de transmissão</button>
    </div>
    <pre class="raw-odds hidden" id="streamedLiveOut"></pre></div>
  <div class="panel"><h3>Transmissões RapidAPI (teste) <span class="pill ${f.rapidStream ? 'won' : ''}">${f.rapidStream ? 'Ligado' : 'Desligado'}</span></h3>
    <p class="muted">${f.rapidStream ? 'Segunda fonte de vídeo do futebol ao vivo, em teste ao lado da TV da WinHouse (que não é alterada). Mostra que jogos a API tem agora, que servidores dá e quais dos nossos jogos ao vivo cobre. Só servidores HLS diretos em HTTPS tocam no browser.'
      : 'Defina nas Variables do Railway <strong>RAPIDAPI_KEY</strong> (a chave do RapidAPI), <strong>RAPIDAPI_STREAM_LIST_PATH</strong> (a rota da lista de jogos) e <strong>RAPIDAPI_STREAM_PATH</strong> (a rota de um jogo, com {id}) e faça redeploy. O host por omissão é football-live-stream-api.p.rapidapi.com (RAPIDAPI_STREAM_HOST para outro).'}</p>
    ${f.rapidKey ? `<div class="form-actions">${f.rapidStream ? `<button class="ghost-btn btn-sm" data-action="rapid-test">Testar transmissões</button>
      <button class="ghost-btn btn-sm" data-action="rapid-test" data-fresh="1">Testar (ler agora, gasta pedidos)</button>` : '<span class="muted">Chave definida; falta a rota da lista. Use "Chamar rota" para a encontrar.</span>'}
      <button class="ghost-btn btn-sm" data-action="rapid-copy">Copiar resultado</button></div>
      <div class="form-actions"><label class="field adm-inline">Rota da API <input id="rapidPath" value="/" placeholder="/link/{id do jogo}"></label>
        <button class="ghost-btn btn-sm" data-action="rapid-raw">Chamar rota</button></div>
      <p class="muted">Chama essa rota da API configurada (RAPIDAPI_STREAM_HOST) a partir do servidor e mostra a resposta tal como vem. Serve para conhecer uma API nova.</p>
      <pre class="raw-odds hidden" id="rapidOut"></pre>` : ''}</div>`;
}

function winhouseFeedInfo(fd) {
  if (!fd) return '';
  const ev = Object.entries(fd.events || {}).map(([k, v]) => `${STATUS_LABEL[k] || k}: ${v}`).join(' · ') || '—';
  const lv = fd.last?.live;
  const pm = fd.last?.prematch;
  const dt = fd.last?.details;
  const ld = fd.last?.liveDetails;
  const pu = fd.push;
  const ps = pu?.socket;
  const pushInfo = !pu ? '' : !ps ? 'desligadas (WINHOUSE_ODDS_PUSH=0)'
    : `${ps.connected ? '<span class="pill won">ligado</span>' : `<span class="pill lost">desligado${ps.closeCode ? ` (código ${ps.closeCode})` : ''}</span>`}
      ${ps.frames} pacotes, ${ps.coefs} mudanças recebidas · ${pu.matched} dos nossos jogos, ${pu.changed} aplicadas (${pu.suspended} suspensas) · ${pu.tracked} odds de ${pu.games} jogos seguidas${ps.lastFrameAt ? ` · último ${esc(fmtDateTime(ps.lastFrameAt))}` : ''}${ps.lastError ? ` · aviso: ${esc(ps.lastError)}` : ''}`;
  return `<p>Eventos: <strong>${esc(ev)}</strong>${fd.review ? ` · <span class="pill lost">${fd.review} para decidir em Liquidação</span>` : ''}</p>
    <p class="muted">Ao vivo: ${lv ? `${lv.live} jogos, ${lv.withOdds} com odds, ${lv.finished} terminados${lv.listedOver ? `, ${lv.listedOver} já acabados que a WinHouse ainda lista (fechados por nós)` : ''}, ${lv.review} para rever (${esc(fmtDateTime(lv.at))})` : 'ainda não lido'} ·
      Pré-jogo: ${pm ? `${pm.games} jogos, ${pm.created} novos, ${pm.priced} com odds${pm.listsFailed ? `, ${pm.listsFailed} lista(s) com erro` : ''} (${esc(fmtDateTime(pm.at))})` : 'ainda não lido'} ·
      Páginas dos jogos (todos os mercados): ${dt ? `${dt.read} lidas agora${dt.failed ? `, ${dt.failed} com erro` : ''}, ${dt.cached} de ${dt.window} jogos nas próximas horas (${esc(fmtDateTime(dt.at))})` : 'ainda não lidas'} ·
      Páginas ao vivo (todos os mercados em jogo): ${ld ? (ld.pausedUntil ? `<span class="pill lost">rota não encontrada (404) — pausa até ${esc(fmtDateTime(ld.pausedUntil))}</span>` : `${ld.read} lidas agora${ld.failed ? `, ${ld.failed} com erro` : ''} de ${ld.live} jogos com odds${ld.route ? ` via ${esc(ld.route)}` : ''} (${esc(fmtDateTime(ld.at))})`) : 'ainda não lidas'} ·
      ${pushInfo ? `Odds em tempo real: ${pushInfo} ·` : ''}
      Transmissões: ${fd.streams === false ? 'defina WINHOUSE_TENANT (a chave ifr_… do iframe) nas Variables' : fd.streams ? `${fd.streams.ids} jogos com vídeo, ${fd.streams.live} dos nossos ao vivo (${esc(fmtDateTime(fd.streams.at))})` : 'ainda não lidas'} ·
      Jogos futuros: ${fd.last?.future?.off || !fd.futureDays ? 'desligado' : fd.last?.future?.at ? `${fd.last.future.games} jogos até ${fd.futureDays} dias${fd.last.future.failed ? `, ${fd.last.future.failed} desporto(s) com erro` : ''}${futureUntil(fd.last.future)} (${esc(fmtDateTime(fd.last.future.at))}, de ${fd.futureMinutes} em ${fd.futureMinutes} min)` : `${fd.futureDays} dias — ainda não lidos`} ·
      ${fd.restored ? `Mercados repostos no arranque (reserva até a WinHouse responder): ${fd.restored.prematch} jogos pré-jogo, ${fd.restored.live} ao vivo ·` : ''}
      Fuso da WinHouse: ${fd.tzOffsetMinutes === null ? 'a estimar' : `UTC${fd.tzOffsetMinutes >= 0 ? '+' : ''}${fd.tzOffsetMinutes / 60} h (${esc(fd.tzOffsetSource || '')})`}</p>
    ${fd.lastError ? `<p class="muted">Último aviso (${esc(fmtDateTime(fd.lastErrorAt))}): ${esc(fd.lastError)}</p>` : ''}`;
}

/** The furthest game the future lists brought, per sport ("futebol até 30/10"). */
function futureUntil(f) {
  const parts = Object.entries(f.bySport || {}).filter(([, v]) => v.until).map(([k, v]) => `${k} até ${esc(new Date(v.until).toLocaleDateString('pt-PT'))}`);
  return parts.length ? ` — ${parts.join(', ')}` : '';
}

// Maintenance screen on the site: on/off, whole site or sports only, optional message.
function maintenancePanel(m, healthState) {
  if (!m) return '';
  const hint = !m.on && healthState === 'em_baixo' ? '<p class="pill lost">A WinHouse está em baixo — pode ativar a manutenção do desporto.</p>' : '';
  return `<h3>Ecrã de manutenção ${m.on ? `<span class="pill lost">Ativo desde ${esc(fmtDateTime(m.since))}</span>` : '<span class="pill">Desligado</span>'}</h3>
    ${hint}
    <p class="muted">Mostra aos jogadores um ecrã "Estamos em manutenção — Brevemente disponível". Enquanto está ativo, as apostas e o cash out ficam em pausa (e o casino também, se for o site todo). Os administradores continuam a ver o site normal. Aparece e desaparece no site em menos de 1 minuto.</p>
    <form id="maintForm" class="form-grid">
      <label class="field">Onde
        <select name="scope"><option value="sports"${m.scope !== 'all' ? ' selected' : ''}>Só desporto (o casino continua aberto)</option><option value="all"${m.scope === 'all' ? ' selected' : ''}>Site todo</option></select></label>
      <label class="field">Mensagem extra (opcional)
        <textarea name="message" rows="2" maxlength="300" placeholder="Ex.: Estamos a resolver um problema com os jogos ao vivo.">${esc(m.message || '')}</textarea></label>
    </form>
    <div class="form-actions">${m.on
      ? '<button class="ghost-btn btn-sm" data-action="maint-save" data-on="1">Guardar mensagem</button> <button class="primary-btn btn-sm" data-action="maint-save" data-on="0">Desligar manutenção</button>'
      : '<button class="primary-btn btn-sm" data-action="maint-save" data-on="1" data-confirm="1">Ativar manutenção</button>'}</div><br>`;
}

// Is WinHouse up: state now, availability, the last 24 h in 15-min slots and the outages of the week.
const WH_STATE = {
  online: ['won', '🟢 Online'], instavel: ['void', '🟡 Instável'], em_baixo: ['lost', '🔴 Em baixo'], sem_leituras: ['', '⚪ Sem leituras'],
};
const minutesAgo = (iso) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60_000); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : `há ${Math.floor(m / 60)} h ${m % 60} min`; };
const durationText = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`);
function winhouseHealthPanel(h) {
  if (!h) return '';
  const [cls, label] = WH_STATE[h.state] || WH_STATE.sem_leituras;
  const since = h.state === 'em_baixo' && h.since ? ` desde ${esc(fmtDateTime(h.since))} (${minutesAgo(h.since)})`
    : h.state === 'online' && h.since ? ` · última queda terminou ${minutesAgo(h.since)}` : '';
  const pct = (v) => (v === null || v === undefined ? '—' : `${String(v).replace('.', ',')}%`);
  const cells = h.timeline.map((t) => `<i class="whh-${t.state}" title="${esc(fmtDateTime(t.at))}"></i>`).join('');
  const outages = h.outages.length
    ? `<div class="table-wrap"><table><thead><tr><th>Início</th><th>Fim</th><th>Duração</th><th>Erro</th></tr></thead><tbody>
      ${h.outages.map((o) => `<tr><td>${esc(fmtDateTime(o.startedAt))}</td><td>${o.endedAt ? esc(fmtDateTime(o.endedAt)) : '<span class="pill lost">ainda em baixo</span>'}</td>
        <td>${esc(durationText(o.minutes))}</td><td class="muted">${esc(o.error || '')}</td></tr>`).join('')}</tbody></table></div>`
    : '<p class="muted">Nenhuma queda nos últimos 7 dias.</p>';
  return `<h3>Estado da WinHouse <span class="pill ${cls}">${label}</span></h3>
    <p>${label}${since}</p>
    <p class="muted">Última resposta: ${h.lastOkAt ? `${esc(fmtDateTime(h.lastOkAt))} (${minutesAgo(h.lastOkAt)})` : '—'} ·
      tempo médio de resposta (1 h): ${h.avgMs !== null ? `${h.avgMs} ms` : '—'} ·
      disponível 24 h: <strong>${pct(h.uptime24h)}</strong> · 7 dias: <strong>${pct(h.uptime7d)}</strong>
      ${h.lastError ? `<br>Último erro (${esc(fmtDateTime(h.lastFailAt))}): ${esc(h.lastError)}` : ''}</p>
    <div class="whh-bar">${cells}</div>
    <div class="whh-ends"><span>há 24 h</span><span>agora</span></div>
    <div class="whh-legend"><span><i class="whh-ok"></i>a funcionar</span><span><i class="whh-partial"></i>com falhas</span><span><i class="whh-down"></i>em baixo</span><span><i class="whh-none"></i>sem leituras</span></div>
    <h4>Quedas (7 dias)</h4>${outages}
    <p class="muted">A leitura dos jogos ao vivo corre a cada 15 s; 3 falhas seguidas contam como queda, que termina na primeira resposta boa.</p><br>`;
}

function winhousePanel(w) {
  return `<h3>WinHouse ${w?.feed?.enabled ? '<span class="pill won">A importar</span>' : w?.enabled ? '<span class="pill won">Configurado</span>' : '<span class="pill">Desligado</span>'}</h3>
    ${winhouseFeedInfo(w?.feed)}
    <p class="muted">${w?.enabled ? 'Testar WinHouse: chama as 6 rotas e mostra o que respondem. Ver mercados do jogo / ao vivo: abre a página de um jogo (gameId, ou o 1.º da lista pré-jogo / ao vivo) e lista todos os mercados que oferece. Ver tracker: mostra o que o tracker do jogo devolve (gameId, ou o 1.º jogo de futebol ao vivo) — copie e envie para os ligarmos. Ver vídeo (HLS): o que a WinHouse responde ao pedido do vídeo (gameId, ou o 1.º jogo ao vivo com transmissão) e o endereço .m3u8 montado.'
      : 'Defina <strong>WINHOUSE_BASE_URL</strong> nas variáveis do servidor (Railway → Variables) e faça redeploy.'}</p>
    ${w?.feed?.enabled ? `<div class="form-actions"><label class="field adm-inline">Jogos futuros (dias, 0–180) <input id="whFutureDays" type="number" min="0" max="180" step="1" value="${Number(w.feed.futureDays) || 0}"></label>
      <button class="ghost-btn btn-sm" data-action="winhouse-future">Guardar</button>
      <button class="ghost-btn btn-sm" data-action="winhouse-future" data-now="1">Guardar e buscar agora</button></div>
      <p class="muted">Lê a lista completa de cada desporto na WinHouse (como o próprio livro) e importa os jogos até esse número de dias; o site mostra-os no Desporto e nas ligas. 0 = só as listas curtas (próximas 24 h, ligas principais).</p>` : ''}
    ${w?.enabled ? `<div class="form-actions"><label class="field adm-inline">gameId (opcional) <input id="whGame" inputmode="numeric" maxlength="15"></label>
      <button class="ghost-btn btn-sm" data-action="winhouse-health">Testar WinHouse</button>
      <button class="ghost-btn btn-sm" data-action="winhouse-markets">Ver mercados do jogo</button>
      <button class="ghost-btn btn-sm" data-action="winhouse-markets" data-live="1">Ver mercados ao vivo</button>
      <button class="ghost-btn btn-sm" data-action="winhouse-tracker">Ver tracker (futebol)</button>
      <button class="ghost-btn btn-sm" data-action="winhouse-tracker" data-sport-id="2">Tracker basquete</button>
      <button class="ghost-btn btn-sm" data-action="winhouse-tracker" data-sport-id="5">Tracker ténis</button>
      <button class="ghost-btn btn-sm" data-action="winhouse-video">Ver vídeo (HLS)</button>
      <button class="ghost-btn btn-sm" data-action="winhouse-discover">Descobrir rotas</button>
      <button class="ghost-btn btn-sm" data-action="winhouse-copy">Copiar resultado</button></div>
      <div class="form-actions"><label class="field adm-inline">Procurar liga (ex.: Argentina) <input id="whSkipQ" maxlength="60"></label>
      <button class="ghost-btn btn-sm" data-action="winhouse-skipped">Ligas recusadas</button></div>
      <pre class="raw-odds hidden" id="whOut"></pre>
      <div class="wh-jwt">
        <h4>JWT da WinHouse — como se gera</h4>
        <p class="muted">Um JWT da WinHouse é a <b>sessão de um jogador</b>, criada <b>pelo servidor</b> (não é uma chave fixa que se cola). Este teste corre os fluxos de token que a WinHouse expõe e mostra o token devolvido já <b>descodificado</b> (cabeçalho + dados), para veres de onde sai e que credencial o gera. A chave que assina (<code>WINHOUSE_WALLET_KEY</code>) fica só nas Variables do servidor — nunca aparece aqui.</p>
        <div class="form-actions">
          <label class="field adm-inline">Player de teste <input id="whAuthPlayer" maxlength="40" placeholder="test-1"></label>
          <label class="field adm-inline">Token de login (opcional) <input id="whAuthSignin" maxlength="4000" placeholder="x-access-token → troca por lToken"></label>
          <button class="ghost-btn btn-sm" data-action="winhouse-auth">Gerar sessão / ver JWT</button>
        </div>
        <div id="whAuthOut"></div>
      </div>` : ''}
    ${w?.enabled ? `<h4>Revisão VAR na WinHouse</h4>${w.varSeen?.length
    ? `<p>✅ A WinHouse já enviou VAR (${w.varSeen.length} exemplo(s)). Copie e envie para o ligarmos ao minicampo:</p><pre class="raw-odds">${esc(JSON.stringify(w.varSeen, null, 2))}</pre>`
    : '<p class="muted">Ainda nenhum tracker da WinHouse mencionou VAR. O servidor está atento a todos os jogos de futebol ao vivo e guarda aqui o primeiro que aparecer. "Descobrir rotas" também procura VAR na documentação e nos scripts da WinHouse (campo varHits).</p>'}` : ''}<br>`;
}

// The WinHouse JWT probe result: for each token flow, whether it ran, and the token it returned decoded.
function renderWhAuth(d) {
  if (!d) return '';
  const cfg = d.config || {};
  const creds = `WINHOUSE_WALLET_KEY ${cfg.walletKey ? '✅' : '❌'} · WINHOUSE_TENANT ${cfg.tenant ? '✅' : '❌'} · WINHOUSE_API_KEY ${cfg.apiKey ? '✅' : '❌'}`;
  const minted = (d.flows || []).find((f) => f.jwt);
  const head = minted
    ? `<p class="pill won">✅ JWT gerado por <b>${esc(minted.endpoint)}</b>. É a sessão de um jogador — assinada com ${esc(minted.needs)}.</p>`
    : (d.flows || []).some((f) => f.ok)
      ? '<p class="pill void">Os fluxos responderam, mas nenhum devolveu um JWT (veja os corpos abaixo).</p>'
      : '<p class="pill lost">Nenhum fluxo gerou um JWT — falta a credencial que o assina (WINHOUSE_WALLET_KEY + WINHOUSE_TENANT) ou a WinHouse recusou.</p>';
  const flow = (f) => {
    const badge = f.skipped ? `<span class="pill">ignorado</span>` : f.error ? `<span class="pill lost">erro</span>`
      : f.ok ? `<span class="pill won">HTTP ${f.status}</span>` : `<span class="pill lost">HTTP ${f.status ?? '—'}</span>`;
    const jwt = f.jwt ? `<div class="wh-jwt-decoded">
        <div><b>Token (sessão):</b> <code>${esc(f.tokenPreview || '')}</code></div>
        ${f.jwt.expiresAt ? `<div><b>Validade:</b> ${esc(f.jwt.expiresAt)} ${f.jwt.expired ? '<span class="pill lost">expirado</span>' : `<span class="pill won">${Math.max(0, Math.round((f.jwt.expiresInSec || 0) / 3600))} h</span>`}</div>` : ''}
        <div><b>Cabeçalho:</b></div><pre class="raw-odds">${esc(JSON.stringify(f.jwt.header, null, 2))}</pre>
        <div><b>Dados (claims):</b></div><pre class="raw-odds">${esc(JSON.stringify(f.jwt.payload, null, 2))}</pre>
      </div>` : '';
    const body = !f.jwt && (f.body !== undefined || f.text) ? `<pre class="raw-odds">${esc(f.body !== undefined ? JSON.stringify(f.body, null, 2) : f.text)}</pre>` : '';
    return `<div class="wh-flow">
      <div class="wh-flow-head"><b>${esc(f.name)}</b> <code>${esc(f.endpoint)}</code> ${badge}</div>
      <div class="muted">Precisa de: ${esc(f.needs)}${f.skipped ? ` — <b>${esc(f.skipped)}</b>` : ''}${f.error ? ` — ${esc(f.error)}` : ''}${f.ms ? ` · ${f.ms} ms` : ''}</div>
      ${jwt}${body}
    </div>`;
  };
  return `<div class="wh-auth">
    <p class="muted">Base: <code>${esc(d.baseUrl || '—')}</code> · player de teste: <code>${esc(d.playerId)}</code><br>${creds}</p>
    ${head}
    ${(d.flows || []).map(flow).join('')}
    <p class="muted">Para o site usar isto, a WinHouse tem de te dar a <b>chave da carteira</b> (que assina os tokens); põe-na em <code>WINHOUSE_WALLET_KEY</code> e o <code>WINHOUSE_TENANT</code> nas Variables do servidor. O servidor passa a gerar a sessão de cada jogador sozinho — nunca se cola um JWT fixo.</p>
  </div>`;
}

function proplinePanel(p) {
  if (!p?.enabled) {
    return `<h3>PropLine — 2.ª fonte de odds <span class="pill">Desligado</span></h3>
      <p class="muted">Defina <strong>PROPLINE_API_KEY</strong> nas variáveis do servidor (Railway → Variables) e faça redeploy.
      Só traz odds para os mercados que o Bzzoiro não tem; jogos, placares, estatísticas e liquidação continuam no Bzzoiro.</p><br>`;
  }
  const badge = p.stopped ? `<span class="pill lost">Parado — ${esc(p.stopped)}</span>`
    : p.pausedUntil ? `<span class="pill lost">Em pausa até ${esc(fmtDateTime(p.pausedUntil))}</span>` : '<span class="pill won">Ligado</span>';
  const q = p.quota ? `${p.quota.remaining} de ${p.quota.limit} pedidos restantes hoje (fornecedor)` : `${p.usedToday} de ${p.dailyBudget} pedidos usados hoje`;
  return `<h3>PropLine — 2.ª fonte de odds ${badge}</h3>
    <p class="muted">Só preenche mercados que o Bzzoiro não tem. Pré-jogo de ${Math.round(p.prematchEverySeconds / 60)} em ${Math.round(p.prematchEverySeconds / 60)} min;
      ao vivo ${p.liveEverySeconds ? `a cada ${p.liveEverySeconds} s, só com casas que cotam em jogo e depois do último golo` : 'desligado'}.</p>
    <p>${esc(q)} · jogos associados: <strong>${p.linked}</strong> · odds ativas da PropLine: <strong>${p.selections}</strong>
      ${p.live ? ` · ao vivo: ${p.live.open}/${p.live.checked} com preço (${esc(fmtDateTime(p.live.at))})` : ''}</p>
    ${p.lastError ? `<p class="muted">Último aviso (${esc(fmtDateTime(p.lastErrorAt))}): ${esc(p.lastError)}</p>` : ''}
    <div class="table-wrap"><table><thead><tr><th>Competição</th><th>Última leitura</th><th>Jogos</th><th>Associados</th><th>Com odds</th></tr></thead><tbody>
      ${p.sports.map((x) => `<tr><td>${esc(x.key)}</td><td>${x.at ? esc(fmtDateTime(x.at)) : '—'}</td><td>${x.games ?? '—'}</td><td>${x.matched ?? '—'}</td>
        <td>${x.error ? `<span class="pill lost">${esc(x.error)}</span>` : x.priced ?? '—'}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="form-actions"><button class="ghost-btn btn-sm" data-action="propline-sync">Ler PropLine agora</button></div><br>`;
}

function adminSettlement({ summary: s, queue, history }) {
  const SOURCE = { feed: 'Dados ao vivo', admin: 'Administrador', engine: 'Automático' };
  const stats = [
    ['Apostas em aberto', `${s.openBets} · ${money(s.openStake)}`], ['Responsabilidade máxima', money(s.maxLiability)],
    ['Liquidadas hoje', `${s.settledToday} · ${money(s.stakesSettledToday)}`], ['Pago hoje', money(s.paidToday)],
    ['Margem hoje', money(s.marginToday)],
  ].map(([l, v]) => `<div class="stat"><small>${l}</small><strong>${esc(v)}</strong></div>`).join('');
  const specialHtml = (e) => `<div class="admin-event">
      <div class="admin-event-head"><div><strong>${esc(e.home)} vs ${esc(e.away)}</strong><div class="muted">${esc(e.competition)} · ${esc(fmtDateTime(e.startTime))}</div></div>
        <div><span class="pill ${e.status}">${STATUS_LABEL[e.status] || e.status}</span></div></div>
      <p class="muted">${esc(e.reason)}. Os outros mercados (cantos, combinados, tempos de golo…) não se liquidam sozinhos: decida cada seleção.</p>
      <div class="table-wrap"><table><thead><tr><th>Mercado</th><th>Seleção</th><th class="num">Apostas</th><th class="num">Apostado</th><th></th></tr></thead><tbody>
      ${e.specials.map((x) => `<tr><td>${esc(x.group)}</td><td>${esc(x.label)}</td><td class="num">${x.bets}</td><td class="num">${money(x.stake)}</td>
        <td class="admin-actions">${[['won', 'Ganha', 'primary-btn'], ['lost', 'Perdida', 'ghost-btn'], ['void', 'Anulada', 'ghost-btn']].map(([r, l, c]) =>
          `<button class="${c} btn-sm" data-action="special-settle" data-id="${e.id}" data-code="${esc(x.code)}" data-result="${r}" data-label="${esc(`${x.group}: ${x.label}`)}">${l}</button>`).join(' ')}</td></tr>`).join('')}
      </tbody></table></div></div>`;
  const queueHtml = queue.length ? queue.map((e) => e.specials?.length ? specialHtml(e) : `<form class="admin-event" data-form="settle-queue" data-id="${e.id}">
      <div class="admin-event-head"><div><strong>${esc(e.home)} vs ${esc(e.away)}</strong><div class="muted">${esc(e.competition)} · ${esc(fmtDateTime(e.startTime))}</div></div>
        <div><span class="pill ${e.status}">${STATUS_LABEL[e.status] || e.status}</span></div></div>
      <p class="muted">${esc(e.reason)} · ${e.openBets} aposta(s) em aberto · ${money(e.openStake)} apostado · até ${money(e.openPotential)} a pagar</p>
      <div class="admin-grid">
        <div class="field"><span>Casa</span><input name="homeScore" type="number" min="0" value="${e.homeScore ?? ''}"></div>
        <div class="field"><span>Fora</span><input name="awayScore" type="number" min="0" value="${e.awayScore ?? ''}"></div>
        <div class="field"><span>Motivo da anulação</span><input name="reason" maxlength="200" placeholder="Jogo adiado / abandonado"></div>
      </div>
      <div class="admin-actions">
        <button class="primary-btn btn-sm" data-op="result">Liquidar com este resultado</button>
        <button class="danger-btn btn-sm" data-op="void">Anular apostas</button>
      </div></form>`).join('') : '<div class="panel empty">Nada pendente — todos os eventos estão a ser liquidados automaticamente.</div>';
  const historyHtml = history.length ? `<div class="table-wrap"><table><thead><tr><th>Data</th><th>Evento</th><th>Ação</th><th class="num">Apostas</th><th class="num">Pago</th><th>Origem</th></tr></thead><tbody>
      ${history.map((h) => `<tr><td>${esc(fmtDateTime(h.createdAt))}</td><td>${esc(h.match)}<br><small class="muted">${esc(h.competition)}</small></td>
        <td>${h.action === 'result' ? `Resultado ${esc(h.score)}` : 'Anulado'}${h.note ? `<br><small class="muted">${esc(h.note)}</small>` : ''}</td>
        <td class="num">${h.betsSettled}</td><td class="num">${money(h.payout)}</td>
        <td>${esc(SOURCE[h.source] || h.source)}${h.user ? `<br><small class="muted">${esc(h.user)}</small>` : ''}</td></tr>`).join('')}
    </tbody></table></div>` : '<div class="panel empty">Ainda não houve liquidações.</div>';
  const last = s.lastRun ? `Última verificação automática: ${fmtDateTime(s.lastRun)}${s.lastResult ? ` (${s.lastResult.settled} liquidados, ${s.lastResult.voided} anulados)` : ''}` : 'A verificação automática ainda não correu.';
  return `<div class="panel">
      <div class="section-head"><h2>Liquidação de mercados</h2><button class="primary-btn btn-sm" data-action="settlement-run">Executar liquidação agora</button></div>
      <p class="muted">Todos os mercados (1X2, dupla hipótese, empate anula, mais/menos golos e ambas marcam) são liquidados pelo resultado do tempo regulamentar assim que o jogo termina. Jogos cancelados são anulados (odd 1.00); jogos adiados sem nova data são anulados após ${s.postponedVoidHours} h. Um bilhete nunca fica preso: o que continuar em aberto ${s.noResultVoidHours ?? 72} h depois do início do jogo (sem resultado do fornecedor ou mercado por decidir) é anulado e a aposta devolvida. ${esc(last)}</p>
      <div class="stat-grid">${stats}</div></div>
    <div class="section-head"><h2>A precisar de decisão</h2></div>${queueHtml}
    <div class="section-head"><h2>Histórico</h2></div>${historyHtml}`;
}

function adminNewEvent() {
  const start = new Date(Date.now() + 2 * 3600_000);
  start.setMinutes(0, 0, 0);
  return `<form class="panel" data-form="admin-new">
    <div class="form-grid three">
      <div class="field"><label>Desporto</label><select name="sport">${Object.entries(SPORT_META).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('')}</select></div>
      <div class="field"><label>Competição</label><input name="competition" required placeholder="Liga Portugal"></div>
      <div class="field"><label>Início</label><input name="startTime" type="datetime-local" required value="${toLocalInput(start.toISOString())}"></div>
      <div class="field"><label>Equipa da casa</label><input name="home" required></div>
      <div class="field"><label>Equipa visitante</label><input name="away" required></div>
      <div class="field"><label>&nbsp;</label><label class="check"><input type="checkbox" name="featured"> Destacar na página inicial</label></div>
      <div class="field"><label>Odd 1 (casa)</label><input name="odd1" required inputmode="decimal" placeholder="2.10"></div>
      <div class="field"><label>Odd X (empate — vazio se não houver)</label><input name="oddX" inputmode="decimal" placeholder="3.30"></div>
      <div class="field"><label>Odd 2 (fora)</label><input name="odd2" required inputmode="decimal" placeholder="3.40"></div>
    </div>
    <div class="form-actions"><button class="primary-btn">Criar evento</button></div>
  </form>`;
}


// ---------- risk ----------

const RISK_KIND = { profile: 'Perfil alterado', max_stake: 'Acima da aposta máxima', liability: 'Limite do jogo / seleção', refused: 'Conta bloqueada' };

/** The sanctions lists (state of each) and the matches waiting for a decision. */
function sanctionsPanel(x) {
  if (!x) return '';
  return `<div class="panel"><h3>Sanções (UE / ONU${x.sources.some((s) => s.id === 'uk' && s.updatedAt) ? ' / Reino Unido' : ''}) ${x.hits.length ? `<span class="pill lost">${x.hits.length} por decidir</span>` : ''}</h3>
    <p class="muted">As listas oficiais são descarregadas uma vez por dia e cada jogador é comparado no registo, ao enviar documentos e depois de cada atualização. Uma correspondência bloqueia os levantamentos até decidir: “Falso positivo” liberta; “Confirmar” bloqueia a conta.</p>
    <div class="table-wrap"><table><thead><tr><th>Lista</th><th class="num">Pessoas</th><th class="num">Nomes</th><th>Atualizada</th><th>Estado</th></tr></thead><tbody>
      ${x.sources.map((s) => `<tr><td>${esc(s.label)}</td><td class="num">${s.people}</td><td class="num">${s.names}</td><td>${s.updatedAt ? esc(fmtDateTime(s.updatedAt)) : '—'}</td>
        <td>${s.error ? `<span class="pill lost">Erro</span> <small class="muted">${esc(s.error)}</small>` : s.updatedAt ? '<span class="pill won">OK</span>' : s.id === 'uk' ? '<small class="muted">Desligada (SANCTIONS_UK_URL)</small>' : '<small class="muted">A aguardar a 1.ª atualização</small>'}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="form-actions"><button class="ghost-btn btn-sm" data-action="sanctions-refresh">Atualizar listas agora</button></div>
    ${x.hits.length ? `<div class="table-wrap"><table><thead><tr><th>Jogador</th><th>Na lista</th><th>Força</th><th></th></tr></thead><tbody>
      ${x.hits.map((h) => `<tr><td>${esc(h.name)}<br><small class="muted">#${h.userId} · ${esc(h.email)} · nasc. ${esc(h.birthdate || '—')}</small></td>
        <td>${esc(h.listedName)}<br><small class="muted">${esc(h.source)} · ${esc(h.ref)} · nasc. ${esc(h.listedBirths || '—')}</small></td>
        <td><span class="pill ${h.strength === 'strong' ? 'lost' : 'open'}">${h.strength === 'strong' ? 'Nome e data de nascimento' : 'Só o nome'}</span></td>
        <td><div class="form-actions"><button class="ghost-btn btn-sm" data-action="sanctions-decide" data-id="${h.id}" data-decision="cleared">Falso positivo</button>
          <button class="danger-btn btn-sm" data-action="sanctions-decide" data-id="${h.id}" data-decision="confirmed">Confirmar</button></div></td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">Nenhuma correspondência por decidir.</p>'}</div>`;
}

/** Admin → Risco: the ceilings, the players to look at, the games with the most at stake, the profiles set. */
function adminRisk(r) {
  const c = r.config;
  const label = (id) => r.profiles.find((p) => p.id === id)?.label || 'Normal';
  const profileSelect = (name, cur = 'normal') => `<select name="${name}">${r.profiles.map((p) => `<option value="${p.id}"${p.id === cur ? ' selected' : ''}>${esc(p.label)} — aposta máx. ${money(r.maxStake * p.factor)}</option>`).join('')}</select>`;
  const setBtn = (u) => `<button class="ghost-btn btn-sm" data-action="risk-pick" data-user="${u.userId}">Alterar perfil</button>`;
  return `<div class="panel"><h3>Limites da casa</h3>
    <p class="muted">Prevenção de branqueamento: acima do total depositado indicado, o jogador tem de verificar a identidade antes de depositar mais; os alertas assinalam depósitos grandes, muitos depósitos seguidos, levantamentos sem jogar e o mesmo IBAN em várias contas.</p>
    <p class="muted">Responsabilidade = o que as apostas em aberto custariam se ganhassem (pagamento − aposta). Uma aposta que passe o teto é recusada e o jogador vê a aposta máxima que ainda é aceite. O perfil de cada jogador multiplica a aposta máxima (${money(r.maxStake)}).</p>
    <form data-form="risk-config" class="form-grid">
      <label class="field"><span>Ligado</span><select name="enabled"><option value="1"${c.enabled ? ' selected' : ''}>Sim</option><option value="0"${c.enabled ? '' : ' selected'}>Não</option></select></label>
      <label class="field"><span>Máx. a perder por seleção (€)</span><input name="selectionLiability" type="number" min="50" step="50" value="${c.selectionLiability}"></label>
      <label class="field"><span>Máx. a perder por jogo (€)</span><input name="eventLiability" type="number" min="50" step="50" value="${c.eventLiability}"></label>
      <label class="field"><span>Alerta: lucro 30 dias (€)</span><input name="alertProfit" type="number" min="10" step="10" value="${c.alertProfit}"></label>
      <label class="field"><span>Alerta: retorno mínimo (%)</span><input name="alertRoiPct" type="number" min="1" value="${c.alertRoiPct}"></label>
      <label class="field"><span>Alerta: apostas mínimas</span><input name="alertMinBets" type="number" min="1" value="${c.alertMinBets}"></label>
      <label class="field"><span>Alerta: apostado &lt; % dos depósitos</span><input name="alertTurnoverPct" type="number" min="1" value="${c.alertTurnoverPct}"></label>
      <label class="field"><span>Alerta: recusas em 7 dias</span><input name="alertRefusals" type="number" min="1" value="${c.alertRefusals}"></label>
      <label class="field"><span>KYC obrigatório acima de (€ depositados no total, 0 = desligado)</span><input name="kycDeposit" type="number" min="0" step="10" value="${c.kycDeposit}"></label>
      <label class="field"><span>Alerta: depósito grande (€)</span><input name="alertBigDeposit" type="number" min="10" step="10" value="${c.alertBigDeposit}"></label>
      <label class="field"><span>Alerta: depósitos em 24 h</span><input name="alertDeposits24h" type="number" min="2" value="${c.alertDeposits24h}"></label>
      <div class="form-actions"><button class="primary-btn btn-sm">Guardar limites</button></div>
    </form></div>
  <div class="panel"><h3>Perfil de um jogador</h3>
    <form data-form="risk-user" class="form-grid">
      <label class="field"><span>Jogador (id ou e-mail)</span><input name="user" id="riskUser" required maxlength="120"></label>
      <label class="field"><span>Perfil</span>${profileSelect('profile')}</label>
      <label class="field"><span>Nota (porquê)</span><input name="note" maxlength="300"></label>
      <div class="form-actions"><button class="primary-btn btn-sm">Aplicar</button></div>
    </form></div>
  ${sanctionsPanel(r.sanctions)}
  <div class="panel"><h3>Alertas <small class="muted">· ${r.alerts.length}</small></h3>
    ${r.alerts.length ? `<div class="table-wrap"><table><thead><tr><th>Jogador</th><th>Perfil</th><th>Motivos</th><th class="num">Saldo</th><th></th></tr></thead><tbody>
      ${r.alerts.map((a) => `<tr><td>${esc(a.name)}<br><small class="muted">#${a.userId} · ${esc(a.email)}</small></td><td>${esc(label(a.profile))}${a.note ? `<br><small class="muted">${esc(a.note)}</small>` : ''}</td>
        <td>${a.reasons.map((x) => `<div>• ${esc(x)}</div>`).join('')}</td><td class="num">${money(a.balance)}</td><td>${setBtn(a)}</td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">Nenhum jogador a pedir atenção.</p>'}</div>
  <div class="panel"><h3>Jogos com mais em jogo</h3>
    ${r.exposure.length ? `<div class="table-wrap"><table><thead><tr><th>Jogo</th><th>Início</th><th class="num">Apostas</th><th class="num">Apostado</th><th class="num">A perder</th><th class="num">Do teto</th></tr></thead><tbody>
      ${r.exposure.map((e) => `<tr><td>${esc(e.match)}<br><small class="muted">${esc(e.competition)}</small></td><td>${esc(fmtDateTime(e.startTime))}</td><td class="num">${e.bets}</td><td class="num">${money(e.stake)}</td>
        <td class="num">${money(e.liability)}</td><td class="num"><span class="pill ${e.pct >= 80 ? 'lost' : e.pct >= 50 ? 'open' : 'won'}">${e.pct} %</span></td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">Sem apostas em aberto.</p>'}</div>
  <div class="panel"><h3>Jogadores com perfil</h3>
    ${r.profiled.length ? `<div class="table-wrap"><table><thead><tr><th>Jogador</th><th>Perfil</th><th>Nota</th><th></th></tr></thead><tbody>
      ${r.profiled.map((u) => `<tr><td>${esc(u.name)}<br><small class="muted">#${u.userId} · ${esc(u.email)}</small></td><td>${esc(label(u.profile))}</td><td>${esc(u.note || '')}</td><td>${setBtn(u)}</td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">Todos os jogadores no perfil Normal.</p>'}</div>
  <div class="panel"><h3>Registo</h3>
    ${r.events.length ? `<div class="table-wrap"><table><thead><tr><th>Data</th><th>Jogador</th><th>O quê</th><th>Detalhe</th></tr></thead><tbody>
      ${r.events.map((e) => `<tr><td>${esc(fmtDateTime(e.at))}</td><td>${esc(e.name)} <small class="muted">#${e.userId}</small></td><td>${esc(RISK_KIND[e.kind] || e.kind)}</td><td>${esc(e.detail)}</td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">Ainda sem registos.</p>'}</div>`;
}

// ---------- forms ----------

const handlers = {
  async 'staff-new'(form) {
    const d = formData(form);
    const { member } = await api('/api/admin/staff', { method: 'POST', body: d });
    toast('Acesso criado', `${member.email} · ${member.staff === 'ops' ? 'Operação' : 'Técnico'}`);
    loadTab();
  },
  async 'risk-config'(form) {
    const d = formData(form);
    await api('/api/admin/risk/config', { method: 'PUT', body: { ...d, enabled: d.enabled === '1' } });
    toast('Guardado', 'Limites de risco atualizados.');
    loadTab();
  },
  async 'risk-user'(form) {
    const d = formData(form);
    await api('/api/admin/risk/users', { method: 'POST', body: d });
    toast('Guardado', 'Perfil do jogador atualizado.');
    loadTab();
  },
  async 'fs-promo'(form) {
    const d = formData(form);
    const iso = (v) => (v ? new Date(v).toISOString() : null);
    const body = {
      name: d.name, description: d.description, terms: d.terms, spins: Number(d.spins), spinValue: Number(d.spinValue), validityDays: Number(d.validityDays),
      startsAt: iso(d.startsAt), endsAt: iso(d.endsAt), maxUses: d.maxUses === '' ? null : Number(d.maxUses), maxPerUser: Number(d.maxPerUser) || 1,
      games: String(d.games || '').split(/[\s,;]+/).map(Number).filter(Boolean),
      eligibility: { kyc: form['elig.kyc'].checked, newOnly: form['elig.newOnly'].checked, minDeposits: Number(d['elig.minDeposits']) || 0,
        autoDeposit: form['elig.autoDeposit'].checked, autoDepositMin: Number(d['elig.autoDepositMin']) || 0 },
      conversion: form.querySelector('[name="conv.type"]:checked')?.value === 'wagering'
        ? { type: 'wagering', multiplier: Number(d['conv.multiplier']), days: Number(d['conv.days']), games: d['conv.games'], maxCount: d['conv.maxCount'] === '' ? null : Number(d['conv.maxCount']), approved: form['conv.approved'].checked }
        : { type: 'none' },
    };
    if (fspEdit) await api(`/api/admin/fs-promotions/${fspEdit.id}`, { method: 'PUT', body });
    else await api('/api/admin/fs-promotions', { method: 'POST', body });
    toast('Guardado', fspEdit ? 'Promoção alterada (só para novas atribuições).' : 'Promoção criada como rascunho.');
    fspEdit = null;
    loadTab();
  },
  async 'cashout-config'(form) {
    const d = formData(form);
    const body = { enabled: form.enabled.checked, prematch: form.prematch.checked, live: form.live.checked };
    for (const k of ['factor', 'minAgeSeconds', 'liveDelaySeconds', 'goalLockSeconds', 'minValue', 'maxValue', 'liveFactor', 'liveMinAgeSeconds', 'lateLockPct', 'liveMaxPct']) body[k] = d[k] === '' ? null : Number(d[k]);
    await api('/api/admin/cashout', { method: 'PUT', body });
    toast('Guardado', 'Regras do cash out atualizadas.');
    loadTab();
  },
  async 'bb-live-age'(form) {
    const r = await api('/api/admin/feed/betby-live-age', { method: 'PUT', body: { seconds: Number(formData(form).seconds) } });
    toast('Guardado', `Mercados extra ao vivo abertos até ${r.liveMaxAge} s.`);
  },
  async 'aff-config'(form) {
    const d = formData(form);
    // Revenue Share only: the first-deposit model stays off, new affiliates are NGR ones.
    const config = { enabled: false, revshareMode: d.revshareMode, model: 'revshare', revshareCasino: form.revshareCasino.checked, autoPayout: false, countDemoDeposits: false, rateBps: 2000 };
    await api('/api/admin/affiliates/config', { method: 'PUT', body: { config, reason: d.reason } });
    toast('Feito', 'Configuração de afiliados guardada na auditoria.');
    loadTab();
  },
  async 'aff-search'(form) { state.affQ = formData(form).q || ''; loadTab(); },
  async 'user-balance'(form) {
    const d = formData(form);
    await api(`/api/admin/users/${form.dataset.id}/balance`, { method: 'POST', body: { op: d.op, amount: d.amount, note: d.note } });
    closeAdminModal();
    toast('Feito', 'Saldo atualizado.');
    loadTab();
  },
  async 'user-freebet'(form) {
    const d = formData(form);
    await api(`/api/admin/users/${form.dataset.id}/freebet`, { method: 'POST', body: { amount: d.amount, days: Number(d.days) || 7, note: d.note } });
    closeAdminModal();
    toast('Feito', 'FreeBet atribuída.');
    loadTab();
  },
  async 'user-spins'(form) {
    const d = formData(form);
    if (!amGames.length) throw new Error('Escolha pelo menos um jogo para as Free Spins.');
    const r = await api(`/api/admin/users/${form.dataset.id}/free-spins`, { method: 'POST', body: { spins: Number(d.spins), spinValue: d.spinValue, days: Number(d.days) || 7, note: d.note, games: amGames.map((g) => g.id) } });
    closeAdminModal();
    toast('Feito', `${r.freeSpins.spins} Free Spins atribuídas.`);
    loadTab();
  },
  async 'promo-config'(form) {
    const body = { general: { requireKyc: false, methods: [] } };
    for (const el of form.elements) {
      if (!el.name || !el.name.includes('.')) continue;
      const [camp, key] = el.name.split('.');
      body[camp] ||= {};
      if (key === 'methods') { if (el.checked) body.general.methods.push(el.value); continue; }
      if (el.type === 'checkbox') body[camp][key] = el.checked;
      else if (el.type === 'datetime-local') body[camp][key] = el.value ? new Date(el.value).toISOString() : null;
      else if (key === 'spinValue') body[camp][key] = Number(el.value);
      else if (el.tagName === 'SELECT' || key === 'tiers' || key === 'games') body[camp][key] = el.value;
      else body[camp][key] = el.value === '' ? null : Number(el.value);
    }
    await api('/api/admin/promotions/config', { method: 'PUT', body });
    toast('Guardado', 'Configuração das promoções atualizada.');
    loadTab();
  },
  async 'races-config'(form) {
    await api('/api/admin/races', { method: 'PUT', body: {
      races: { daily: form.daily.value, weekly: form.weekly.value, monthly: form.monthly.value },
      vip: { casinoEdge: form.casinoEdge.value, sportsEdge: form.sportsEdge.value },
    } });
    toast('Guardado', 'Corridas e programa VIP atualizados.');
    loadTab();
  },
  async 'casino-reward-config'(form) {
    let prizes;
    try { prizes = JSON.parse(form.prizes.value); }
    catch { throw new Error('O JSON dos prémios não é válido.'); }
    await api('/api/admin/casino-rewards/config', { method: 'PUT', body: { wheel: { active: form.active.checked, prizes }, testOnly: form.testOnly.checked, weekdaysOnly: form.weekdaysOnly.checked } });
    toast('Guardado', 'Configuração da roleta atualizada.');
    loadTab();
  },
  async login(form) {
    const d = formData(form);
    const box = $('.form-error', form);
    try {
      const { user } = await api('/api/auth/login', { method: 'POST', body: { email: d.email, password: d.password, code: d.code } });
      if (user.role !== 'admin') {
        await api('/api/auth/logout', { method: 'POST', body: {} }).catch(() => {});
        throw new Error('Esta conta não é de administrador.');
      }
      // The session lives in a cookie: if the browser did not keep it, say so instead of looping.
      const me = await api('/api/me').catch(() => ({ user: null }));
      if (!me.user) throw new Error('Palavra-passe correta, mas o navegador não guardou a sessão. Ative os cookies para este site (ou saia do modo privado) e tente de novo.');
      if (user.staff === 'ops') { location.replace('/operacao'); return; }
      state.user = user;
      go(location.hash.slice(1) || 'painel');
    } catch (err) {
      // Two-step sign-in on: the code field appears (the email and password stay).
      if (err.data?.need2fa) codeField(form);
      box.textContent = err.message;
      box.classList.remove('hidden');
    }
  },
  async 'settle-queue'(form, submitter) {
    const id = form.dataset.id;
    const d = formData(form);
    if (submitter?.dataset.op === 'void') {
      if (!confirm('Anular todas as apostas neste evento (devolver os montantes apostados)?')) return;
      const r = await api(`/api/admin/events/${id}/cancel`, { method: 'POST', body: { reason: d.reason || undefined } });
      toast('Evento anulado', `${r.settledBets} aposta(s) processada(s).`);
    } else {
      if (d.homeScore === '' || d.awayScore === '') throw new Error('Preencha o resultado final (casa e fora).');
      if (!confirm(`Confirmar resultado final ${d.homeScore}-${d.awayScore} e liquidar as apostas?`)) return;
      const r = await api(`/api/admin/events/${id}/result`, { method: 'POST', body: { homeScore: Number(d.homeScore), awayScore: Number(d.awayScore) } });
      toast('Evento liquidado', `${r.settledBets} aposta(s) processada(s).`);
    }
    loadTab();
  },
  async 'casino-hidden'(form) {
    const r = await api('/api/admin/casino/hidden', { method: 'POST', body: { hidden: form.hidden.value } });
    toast('Jogos escondidos guardados', `${r.hidden.length} jogo(s)`);
    loadTab();
  },
  async 'tg-tickets'(form) {
    const d = formData(form);
    await api('/api/admin/telegram/tickets/config', { method: 'POST', body: { on: form.on.checked, times: d.times, legs: d.legs, minOdds: d.minOdds, maxOdds: d.maxOdds, stake: d.stake, hours: d.hours } });
    toast('Bilhetes sugeridos guardados');
    loadTab();
  },
  async campaign(form) {
    const n = Number(form.dataset.count || 0);
    if (!n) {
      toast('Ninguém para receber', 'Nenhum jogador deste público aceitou promoções por este canal. Os jogadores aceitam no aviso do site, no registo ou em Perfil → Preferências.', 'error');
      return;
    }
    if (!confirm(`Enviar esta campanha a ${n} jogador(es)? Não pode ser anulada.`)) return;
    const r = await api('/api/admin/campaigns', { method: 'POST', body: campaignBody(form) });
    toast('Campanha a ser enviada', `${r.total} destinatário(s). Os números atualizam na lista.`);
    loadTab();
  },
  async 'tg-post'(form) {
    const d = formData(form);
    await api('/api/admin/telegram/posts', { method: 'POST', body: { type: d.type, title: d.title, body: d.body, ctaText: d.ctaText, ctaUrl: d.ctaUrl } });
    toast('Publicado no Telegram');
    loadTab();
  },
  async 'admin-new'(form) {
    const d = formData(form);
    await api('/api/admin/events', {
      method: 'POST',
      body: {
        sport: d.sport, competition: d.competition, home: d.home, away: d.away, featured: !!form.featured.checked,
        startTime: new Date(d.startTime).toISOString(), odds: { 1: d.odd1, X: d.oddX, 2: d.odd2 },
      },
    });
    toast('Evento criado');
    go('eventos');
  },
  async 'admin-event'(form, submitter) {
    const id = form.dataset.id;
    const op = submitter?.dataset.op || 'save';
    const d = formData(form);
    const url = `/api/admin/events/${id}`;
    const score = (v) => (v === '' || v === undefined ? null : Number(v));
    if (op === 'result') {
      if (d.homeScore === '' || d.awayScore === '') throw new Error('Preencha o resultado final (casa e fora).');
      if (!confirm(`Confirmar resultado final ${d.homeScore}-${d.awayScore} e liquidar as apostas?`)) return;
      const r = await api(`${url}/result`, { method: 'POST', body: { homeScore: Number(d.homeScore), awayScore: Number(d.awayScore) } });
      toast('Evento liquidado', `${r.settledBets} aposta(s) processada(s).`);
    } else if (op === 'cancel') {
      if (!confirm('Cancelar o evento? Todas as apostas neste evento serão anuladas.')) return;
      const r = await api(`${url}/cancel`, { method: 'POST', body: {} });
      toast('Evento cancelado', `${r.settledBets} aposta(s) processada(s).`);
    } else if (op === 'live') {
      await api(url, { method: 'PATCH', body: { status: 'live', homeScore: score(d.homeScore) ?? 0, awayScore: score(d.awayScore) ?? 0, clock: d.clock || "1'" } });
      toast('Evento ao vivo');
    } else if (op === 'suspend' || op === 'resume') {
      await api(url, { method: 'PATCH', body: { suspended: op === 'suspend' } });
      toast(op === 'suspend' ? 'Mercado suspenso' : 'Mercado reaberto');
    } else if (op === 'feature') {
      const featured = form.dataset.featured !== '1';
      await api(url, { method: 'PATCH', body: { featured } });
    } else {
      await api(url, {
        method: 'PATCH',
        body: { homeScore: score(d.homeScore), awayScore: score(d.awayScore), clock: d.clock, odds: { 1: d.odd1, X: d.oddX, 2: d.odd2 } },
      });
      toast('Evento atualizado');
    }
    loadTab();
  },
};

async function fspAction(action, el) {
  const id = el.dataset.id;
  try {
    if (action === 'fsp-new') { fspEdit = null; loadTab(); return; }
    if (action === 'fsp-edit') {
      const { promotions } = await api('/api/admin/fs-promotions');
      fspEdit = promotions.find((p) => String(p.id) === String(id)) || null;
      loadTab();
      return;
    }
    if (action === 'fsp-status') {
      const st = el.dataset.status;
      const label = { available: 'disponibilizar', suspended: 'suspender', ended: 'terminar', cancelled: 'cancelar' }[st];
      const reason = st === 'available' ? '' : prompt(`Motivo para ${label} (fica no histórico):`);
      if (reason === null) return;
      if (st === 'cancelled' && !confirm('Cancelar a promoção termina as atribuições ativas (os ganhos seguem a regra de cada uma). Continuar?')) return;
      await api(`/api/admin/fs-promotions/${id}/status`, { method: 'POST', body: { status: st, reason } });
      toast('Feito', `Promoção: ${label}.`);
      loadTab();
      return;
    }
    if (action === 'fsp-grant') {
      const players = prompt('Jogadores (ID ou e-mail, separados por vírgula):');
      if (!players) return;
      const { results } = await api(`/api/admin/fs-promotions/${id}/grant`, { method: 'POST', body: { players } });
      const ok = results.filter((r) => r.ok).length;
      const bad = results.filter((r) => !r.ok).map((r) => `${r.player}: ${r.reason}`);
      toast(ok ? 'Atribuída' : 'Não atribuída', `${ok} jogador(es).${bad.length ? ` ${bad.join(' · ')}` : ''}`, bad.length && !ok ? 'error' : undefined);
      loadTab();
      return;
    }
    if (action === 'fsp-history') {
      const pre = document.getElementById(`fspHist${id}`);
      if (pre.classList.toggle('hidden')) return;
      const { history } = await api(`/api/admin/fs-promotions/${id}/history`);
      pre.textContent = history.map((h) => `${fmtDateTime(h.at)}  ${h.action}  ${h.admin || ''}${h.changes ? `\n    ${JSON.stringify(h.changes)}` : ''}`).join('\n') || 'Sem alterações.';
    }
  } catch (err) { toast('Erro', err.message, 'error'); }
}

document.addEventListener('submit', async (e) => {
  const form = e.target.closest('form[data-form]');
  if (!form) return;
  e.preventDefault();
  const fn = handlers[form.dataset.form];
  if (!fn) return;
  const btn = e.submitter;
  if (btn) btn.disabled = true;
  try { await fn(form, btn); } catch (err) { toast('Erro', err.message, 'error'); }
  if (btn) btn.disabled = false;
});

document.addEventListener('click', async (e) => {
  const tabEl = e.target.closest('[data-tab]');
  if (tabEl) { $('.adm')?.classList.remove('menu-open'); go(tabEl.dataset.tab); return; }
  const actionEl = e.target.closest('[data-action]');
  if (!actionEl) return;
  const action = actionEl.dataset.action;
  if (action === 'aff-manual-affiliate-search' || action === 'aff-manual-player-search') {
    const affiliateSearch = action === 'aff-manual-affiliate-search';
    const q = (affiliateSearch ? $('#affManualAffiliateQ')?.value : $('#affManualPlayerQ')?.value || '').trim();
    if (q.length < 2) return toast('Pesquisa', 'Escreva pelo menos 2 caracteres.', 'error');
    actionEl.disabled = true;
    try {
      const r = await api(`/api/admin/affiliates/manual-users?q=${encodeURIComponent(q)}`);
      if (affiliateSearch) {
        const select = $('#affManualAffiliate');
        select.innerHTML = '<option value="">Selecione o afiliado</option>' + r.users.map((u) =>
          `<option value="${u.id}">${esc(u.name)} · ${esc(u.email)} · #${u.id}${u.affiliateCode ? ` · ${esc(u.affiliateCode)}` : ' · perfil será criado ao associar'}${u.assignedAffiliate ? ' · já associado a afiliado' : ''}</option>`).join('');
        if (!r.users.length) toast('Sem resultados', 'Não encontrei utilizadores com essa pesquisa.', 'error');
      } else {
        const box = $('#affManualPlayers');
        box.innerHTML = r.users.length ? `<div class="table-wrap"><table><thead><tr><th></th><th>Jogador</th><th>Registo</th><th>Afiliado atual</th></tr></thead><tbody>${r.users.map((u) =>
          `<tr><td><input type="checkbox" class="aff-manual-player" value="${u.id}" ${u.assignedAffiliate ? 'disabled' : ''}></td><td>${esc(u.name)}<br><small class="muted">${esc(u.email)} · #${u.id}</small></td><td>${esc(fmtDateTime(u.createdAt))}</td><td>${u.assignedAffiliate ? `${esc(u.assignedAffiliate.name)} · ${esc(u.assignedAffiliate.email)}` : '<span class="muted">Sem afiliado</span>'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nenhum jogador encontrado.</p>';
      }
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
    return;
  }
  if (action === 'aff-manual-assign') {
    const affiliateUserId = Number($('#affManualAffiliate')?.value);
    const userIds = $('.aff-manual-player:checked').map((el) => Number(el.value));
    const effectiveFrom = $('#affManualFrom')?.value;
    if (!affiliateUserId) return toast('Afiliado', 'Procure e selecione um afiliado.', 'error');
    if (!userIds.length) return toast('Jogadores', 'Selecione pelo menos um jogador sem afiliado.', 'error');
    if (!confirm(`Associar ${userIds.length} jogador(es) a este afiliado desde ${effectiveFrom}? Esta ação fica registada e não pode substituir associações existentes.`)) return;
    actionEl.disabled = true;
    try {
      const r = await api('/api/admin/affiliates/manual-assign', { method: 'POST', body: { affiliateUserId, userIds, effectiveFrom } });
      toast('Associação concluída', `${r.count} jogador(es) associado(s) ao código ${r.affiliate.code}, com efeitos desde ${r.effectiveFrom.slice(0,10)}.`);
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
    return;
  }
  if (action === 'aff-enroll-search') {
    const q = ($('#affEnrollQ')?.value || '').trim();
    if (q.length < 2) return toast('Pesquisa', 'Escreva pelo menos 2 caracteres.', 'error');
    actionEl.disabled = true;
    try {
      const r = await api(`/api/admin/affiliates/manual-users?q=${encodeURIComponent(q)}`);
      const box = $('#affEnrollResults');
      box.innerHTML = r.users.length ? `<div class="table-wrap"><table><thead><tr><th>Jogador</th><th>Estado</th><th>Ação</th></tr></thead><tbody>${r.users.map((u) =>
        `<tr><td>${esc(u.name)}<br><small class="muted">${esc(u.email)} · #${u.id}</small></td>
        <td>${u.enrolled ? `<span class="pill won">Afiliado${u.model === 'revshare' ? ' NGR' : ' · modelo antigo'}</span>` : '<span class="muted">Não afiliado</span>'}</td>
        <td><div class="form-actions">${u.enrolled
          ? `${u.model !== 'revshare' ? `<button class="primary-btn btn-sm" data-action="aff-to-ngr" data-id="${u.id}">Passar para NGR</button>` : ''}<button class="danger-btn btn-sm" data-action="aff-unenroll" data-id="${u.id}">Remover</button>`
          : `<button class="primary-btn btn-sm" data-action="aff-enroll" data-id="${u.id}" data-model="revshare">Inscrever · 20% NGR</button>`}</div></td></tr>`).join('')}</tbody></table></div>`
        : '<p class="muted">Nenhum jogador encontrado.</p>';
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
    return;
  }
  if (action === 'aff-enroll') {
    const id = actionEl.dataset.id;
    const model = 'revshare';
    const label = 'Revenue Share · 20% do NGR';
    const reason = prompt(`Motivo para tornar o jogador #${id} afiliado (${label}) — fica na auditoria:`);
    if (reason == null) return;
    actionEl.disabled = true;
    try {
      const r = await api(`/api/admin/affiliates/${id}/enroll`, { method: 'POST', body: { model, reason } });
      state.affNewLink = r.link ? { link: r.link, name: actionEl.closest('tr')?.querySelector('td')?.firstChild?.textContent?.trim() || `#${id}` } : null;
      if (r.link) await copyText(r.link);
      toast('Afiliado criado', r.link ? `Link copiado: ${r.link}` : `Jogador #${id} inscrito (${label}).`);
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); actionEl.disabled = false; }
    return;
  }
  if (action === 'aff-withdrawals') {
    const allowed = actionEl.dataset.allowed === '1';
    const reason = prompt(`${allowed ? 'Liberar' : 'Bloquear'} os levantamentos do afiliado #${actionEl.dataset.id}. Motivo (fica na auditoria):`);
    if (!reason?.trim()) return;
    try {
      await api(`/api/admin/affiliates/${actionEl.dataset.id}/withdrawals`, { method: 'POST', body: { allowed, reason } });
      toast('Feito', allowed ? 'Levantamentos do afiliado liberados.' : 'Levantamentos do afiliado bloqueados.');
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'aff-copy') {
    const ok = await copyText(actionEl.dataset.link);
    toast(ok ? 'Link copiado' : 'Copie o link', actionEl.dataset.link);
    return;
  }
  if (action === 'aff-to-ngr') {
    const reason = prompt(`Motivo para passar o afiliado #${actionEl.dataset.id} para o Revenue Share (20% do NGR) — fica na auditoria:`);
    if (!reason?.trim()) return;
    try {
      await api(`/api/admin/affiliates/${actionEl.dataset.id}/model`, { method: 'POST', body: { model: 'revshare', reason } });
      toast('Feito', 'Afiliado passou para o NGR.');
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'aff-unenroll') {
    const id = actionEl.dataset.id;
    if (!confirm(`Remover o jogador #${id} do programa de afiliados? Deixa de ganhar comissão e de convidar (o histórico fica guardado).`)) return;
    const reason = prompt('Motivo da remoção — fica na auditoria:');
    if (reason == null) return;
    actionEl.disabled = true;
    try {
      await api(`/api/admin/affiliates/${id}/unenroll`, { method: 'POST', body: { reason } });
      toast('Feito', `Jogador #${id} removido do programa de afiliados.`);
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); actionEl.disabled = false; }
    return;
  }
  if (action === 'open-menu') { $('.adm')?.classList.add('menu-open'); return; }
  if (action === 'ts-court') {
    tsCourtId = actionEl.dataset.id;
    tsCourtSport = $('#tsCourtSport')?.value || 'tennis';
    $('#tsCourtWrap')?.classList.remove('hidden');
    $('#tsCourtName').textContent = `Jogo ${tsCourtId}`;
    buildTsCourt();
    $('#tsCourtWrap')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  if (action === 'ts-court-close') { stopTsCourtFeed(); tsCourt?.destroy(); tsCourt = null; tsCourtId = null; $('#tsCourtWrap')?.classList.add('hidden'); return; }
  if (action === 'ts-listen' || action === 'ts-stop' || action === 'ts-clear') {
    try {
      if (action === 'ts-clear') { await api('/api/admin/thesports/clear', { method: 'POST', body: {} }); }
      else { await api('/api/admin/thesports/listen', { method: 'POST', body: { on: action === 'ts-listen' } }); }
      const d = await api('/api/admin/thesports');
      $('#adminMain').innerHTML = adminTheSports(d);
    } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'ss-matches') {
    const sport = actionEl.dataset.sport;
    $('#ssList').innerHTML = '<div class="loading">A pedir à SportScore…</div>';
    try {
      const r = await api(`/api/admin/sportscore/matches?sport=${sport}&limit=30`);
      const ms = r.ok ? ssMatches(JSON.parse(r.raw)) : [];
      $('#ssList').innerHTML = (ms.length ? `<div class="table-wrap"><table><thead><tr><th>Jogo</th><th>Competição</th><th>Estado</th><th>Resultado</th><th>Id / slug</th><th></th></tr></thead><tbody>
        ${ms.map((m) => `<tr><td>${esc(m.label)}</td><td>${esc(m.league)}</td><td>${esc(m.status)}</td><td>${esc(m.score)}</td><td><small>${esc(m.id)}<br>${esc(m.slug)}</small></td>
          <td>${m.slug ? `<button class="ghost-btn btn-sm" data-action="ss-match" data-sport="${sport}" data-slug="${esc(m.slug)}">Detalhe</button>` : ''}
            ${m.id !== '' ? `<button class="ghost-btn btn-sm" data-action="ss-tracker" data-sport="${sport}" data-id="${esc(m.id)}">Tracker</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '')
        + ssRaw(r, `Resposta de matches (${sport})`);
      $('#ssOut').innerHTML = '';
    } catch (err) { $('#ssList').innerHTML = `<div class="form-error">${esc(err.message)}</div>`; }
    return;
  }
  if (action === 'ss-match' || action === 'ss-tracker') {
    const sport = actionEl.dataset.sport || $('#ssSport').value;
    const tracker = action === 'ss-tracker';
    const ref = tracker ? (actionEl.dataset.id ?? $('#ssId').value.trim()) : (actionEl.dataset.slug ?? $('#ssSlug').value.trim());
    if (!ref) { toast('SportScore', tracker ? 'Indique o id do jogo.' : 'Indique o slug do jogo.', 'error'); return; }
    $('#ssOut').innerHTML = '<div class="loading">A pedir à SportScore…</div>';
    try {
      const r = await api(`/api/admin/sportscore/${tracker ? 'tracker' : 'match'}?sport=${sport}&${tracker ? 'id' : 'slug'}=${encodeURIComponent(ref)}`);
      // The detail names the ids the tracker may want: one button each.
      const ids = !tracker && r.ok ? ssIds(JSON.parse(r.raw)) : [];
      $('#ssOut').innerHTML = (ids.length ? `<div class="form-actions"><span class="muted">Ids no detalhe:</span>${ids.map((x) => `<button class="ghost-btn btn-sm" data-action="ss-tracker" data-sport="${sport}" data-id="${esc(x.id)}">Tracker com ${esc(x.key)} = ${esc(x.id)}</button>`).join('')}</div>` : '')
        + ssRaw(r, `${tracker ? 'Tracker' : 'Detalhe'} · ${sport} · ${ref}`);
      $('#ssOut').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) { $('#ssOut').innerHTML = `<div class="form-error">${esc(err.message)}</div>`; }
    return;
  }
  if (action === 'ss-copy') {
    try { await navigator.clipboard.writeText(ssLast || ''); toast('Resposta copiada', 'Cole-a na conversa.'); } catch { toast('Não deu para copiar', 'Selecione o texto e copie à mão.', 'error'); }
    return;
  }
  if (action === 'ss-resolve') {
    const sport = $('#ssrSport').value, home = $('#ssrHome').value.trim(), away = $('#ssrAway').value.trim();
    if (!home || !away) { toast('Ligação', 'Escreva as duas equipas.', 'error'); return; }
    $('#ssrOut').innerHTML = '<div class="loading">A procurar o jogo na SportScore…</div>';
    try {
      const r = await api(`/api/admin/sportscore/resolve?sport=${encodeURIComponent(sport)}&home=${encodeURIComponent(home)}&away=${encodeURIComponent(away)}`);
      $('#ssrOut').innerHTML = r.found
        ? `<div class="panel ok-text"><p><b>Encontrado ✓</b></p><table><tbody>
            <tr><td>Tracker (id do feed)</td><td><code>${esc(r.trackerId)}</code></td></tr>
            <tr><td>Jogo SportScore</td><td>${esc(r.teams?.home || '')} vs ${esc(r.teams?.away || '')} <span class="muted">(${esc(r.slug)})</span></td></tr>
            <tr><td>Ao vivo</td><td>${r.live ? '🔴 sim' : 'não'}</td></tr>
            <tr><td>Desporto</td><td>${esc(r.ssSport)}</td></tr></tbody></table>
          <div class="form-actions"><button class="ghost-btn btn-sm" data-action="ss-tracker" data-sport="${esc(r.ssSport)}" data-id="${esc(r.trackerId)}">Ver tracker em bruto</button></div></div>`
        : `<div class="form-error">Não encontrado: ${esc(r.reason || '—')}${r.slug ? ` <span class="muted">(${esc(r.slug)})</span>` : ''}</div>`;
      $('#ssrOut').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) { $('#ssrOut').innerHTML = `<div class="form-error">${esc(err.message)}</div>`; }
    return;
  }
  if (action === 'cs-game-pick') {
    const d = actionEl.dataset;
    csGame = { image: d.image, name: d.name, zy: Number(d.zy) || 100, oy: Number(d.oy) || 0 };
    $('#csGameResults').innerHTML = '';
    artEditor();
    return;
  }
  if (action === 'cs-game-save' || action === 'cs-game-remove') {
    const remove = action === 'cs-game-remove';
    const body = remove ? { image: actionEl.dataset.image, remove: true } : { image: csGame.image, name: csGame.name, zy: csGame.zy, oy: csGame.oy };
    try {
      const r = await api('/api/admin/casino/art', { method: 'POST', body });
      $('#csGameList').innerHTML = artList(r.games);
      if (remove && csGame?.image === body.image) { csGame = null; artEditor(); }
      toast(remove ? 'Jogo reposto' : 'Jogo ajustado', remove ? 'A capa volta ao normal.' : `${csGame.name}: altura ${csGame.zy}% · posição ${csGame.oy}%`);
    } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'cards-save' || action === 'cards-reset') {
    const body = action === 'cards-reset' ? CARD_DEFAULT : cardForm();
    if (action === 'cards-reset' && !confirm('Repor o padrão dos jogos (altura 133%, largura 100%, círculos 120px, imagem esticada, jogos por linha automático, imagem original sem ajustes)?')) return;
    try {
      const r = await api('/api/admin/casino/cards', { method: 'POST', body });
      $('#csHeight').value = r.height; $('#csFit').value = r.fit; $('#csCols').value = String(r.cols);
      if ($('#csWidth')) $('#csWidth').value = r.width; if ($('#csRing')) $('#csRing').value = r.ring;
      $('#csBright').value = r.bright; $('#csContrast').value = r.contrast; $('#csSat').value = r.sat; $('#csSharp').value = String(r.sharp);
      cardPreview();
      toast('Tamanho dos jogos guardado', `Altura ${r.height}% · largura ${r.width}% · círculos ${r.ring}px · ${CARD_FIT_NAMES.find(([v]) => v === r.fit)[1].split(' (')[0]} · ${r.cols ? `${r.cols} por linha` : 'jogos por linha automático'}`);
    } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'court-preview') {
    const s = actionEl.dataset.sport;
    const frame = $(`#ccFrame-${s}`), msg = $(`#ccMsg-${s}`), urlBox = $(`#ccUrl-${s}`);
    if (msg) msg.textContent = 'A procurar um jogo ao vivo…';
    if (urlBox) urlBox.textContent = '';
    try {
      const r = await api(`/api/admin/court-preview?sport=${encodeURIComponent(s)}`);
      if (r.url && frame) {
        frame.src = r.url;
        applyCourtCropVars(s);
        if (msg) msg.textContent = r.match || '';
        if (urlBox && r.trackerId) urlBox.innerHTML = `id enviado: <code>${esc(r.trackerId)}</code> (${esc(r.ssSport || s)}${r.via ? ` · ${esc(r.via)}` : ''})<br><a href="${esc(r.url)}" target="_blank" rel="noopener">abrir o widget num separador</a>`;
      } else if (msg) msg.textContent = r.reason || 'Sem jogo para pré-visualizar.';
    } catch (err) { if (msg) msg.textContent = err.message; }
    return;
  }
  if (action === 'court-screen') {
    const s = actionEl.dataset.sport, screen = actionEl.dataset.screen;
    const st = ccState[s];
    if (!st || st.screen === screen) return;
    st[st.screen] = ccReadSliders(s);        // keep the current screen's edits
    st.screen = screen;
    const cur = st[screen];
    for (const [key] of CC_CTL) { const inp = $(`input[data-cc="${key}"][data-sport="${s}"]`); if (inp) inp.value = cur[key]; }
    for (const b of $$(`[data-action="court-screen"][data-sport="${s}"]`)) b.classList.toggle('active', b.dataset.screen === screen);
    applyCourtCropVars(s);
    return;
  }
  if (action === 'court-crop-save') {
    const s = actionEl.dataset.sport, msg = $(`#ccMsg-${s}`), st = ccState[s];
    if (st) st[st.screen] = ccReadSliders(s);
    const payload = { size: st.phone.size, box: st.phone.box, up: st.phone.up, pcSize: st.pc.size, pcBox: st.pc.box, pcUp: st.pc.up };
    try {
      const r = await api('/api/admin/court-crop', { method: 'POST', body: { [s]: payload } });
      if (r.crop) { ccInit(r.crop); const cur = ccState[s][ccState[s].screen]; for (const [key] of CC_CTL) { const inp = $(`input[data-cc="${key}"][data-sport="${s}"]`); if (inp) inp.value = cur[key]; } applyCourtCropVars(s); }
      toast('Enquadramento guardado', `${COURT_SPORTS.find(([v]) => v === s)?.[1] || s}: 📱 baixo ${ccFmt.box(st.phone.box)} · 💻 baixo ${ccFmt.box(st.pc.box)}`);
    } catch (err) { if (msg) msg.textContent = err.message; toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'lg-bulk') {
    const kind = actionEl.dataset.kind;
    if (kind === 'on') lgBlocked.clear();
    else for (const l of (lastLeagues?.leagues || [])) if (l.kind === kind) lgBlocked.add(l.competition);
    $$('#lgList input[data-lg]').forEach((i) => { i.checked = !lgBlocked.has(i.dataset.lg); });
    lgCountText(); return;
  }
  if (action === 'lg-save') {
    actionEl.disabled = true;
    try { const r = await api('/api/admin/leagues', { method: 'POST', body: { blocked: [...lgBlocked] } }); lgBlocked = new Set(r.blocked || []); lgCountText(); toast('Ligas guardadas', lgBlocked.size ? `${lgBlocked.size} liga(s) desligada(s).` : 'Todas as ligas ligadas.'); }
    catch (err) { toast('Erro', err.message, 'error'); } finally { actionEl.disabled = false; }
    return;
  }
  if (action === 'close-menu') { $('.adm')?.classList.remove('menu-open'); return; }
  if (action === 'refresh') { loadTab(); return; }
  if (action === 'alerts-toggle') {
    const panel = document.getElementById('admAlerts');
    if (panel) { panel.classList.toggle('hidden'); if (!panel.classList.contains('hidden')) { state.alerts.unread = 0; renderAlerts(); } }
    return;
  }
  if (action === 'alerts-read') { state.alerts.unread = 0; document.getElementById('admAlerts')?.classList.add('hidden'); renderAlerts(); return; }
  if (action === 'alerts-push') { await adminPushSubscribe(actionEl); return; }
  if (action === 'user-detail') { state.userDetail = Number(actionEl.dataset.id); loadTab(); return; }
  if (action === 'user-back') { state.userDetail = null; loadTab(); return; }
  if (action.startsWith('skin-')) { skinAction(action, actionEl); return; }
  if (action.startsWith('ban-')) { banAction(action, actionEl); return; }
  if (action.startsWith('col-')) { colAction(action, actionEl); return; }
  if (action.startsWith('spot-')) { spotAction(action, actionEl); return; }
  if (action === 'user-balance') { balanceModal(actionEl.dataset); return; }
  if (action === 'user-freebet') { giftModal(actionEl.dataset); return; }
  if (action === 'am-close') { closeAdminModal(); return; }
  if (action === 'tl-check' || action === 'tl-run') {
    actionEl.disabled = true;
    try {
      if (action === 'tl-run') {
        const r = await api('/api/admin/team-logos/run', { method: 'POST', body: {} });
        toast('Procura feita', `${r.asked} equipa(s) procurada(s), ${r.found} logo(s) novo(s).`);
      }
      const { steps } = await api('/api/admin/team-logos/check', { method: 'POST', body: {} });
      $('#tlCheck').innerHTML = `<div class="table-wrap"><table><tbody>${steps.map((x) => `<tr><td>${x.ok ? '✅' : '❌'} ${esc(x.name)}</td><td>${esc(x.detail || '')}</td></tr>`).join('')}</tbody></table></div>`;
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
    return;
  }
  if (action === 'maint-save') {
    const on = actionEl.dataset.on === '1';
    const form = $('#maintForm');
    if (actionEl.dataset.confirm && !confirm(`Ativar o ecrã de manutenção (${form.scope.value === 'all' ? 'site todo' : 'só desporto'})? As apostas ficam em pausa.`)) return;
    actionEl.disabled = true;
    try {
      await api('/api/admin/maintenance', { method: 'PUT', body: { on, scope: form.scope.value, message: form.message.value } });
      toast('Manutenção', on ? 'Ecrã de manutenção ativo.' : 'Manutenção desligada: o site voltou ao normal.');
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); actionEl.disabled = false; }
    return;
  }
  if (action === 'ga-check' || action === 'ga-refresh') {
    actionEl.disabled = true;
    try {
      if (action === 'ga-refresh') await api('/api/admin/goal-api/refresh', { method: 'POST', body: {} });
      const { steps } = await api('/api/admin/goal-api/check', { method: 'POST', body: {} });
      $('#gaCheck').innerHTML = `<div class="table-wrap"><table><tbody>${steps.map((x) => `<tr><td>${x.ok ? '✅' : '❌'} ${esc(x.name)}</td><td>${esc(x.detail || '')}</td></tr>`).join('')}</tbody></table></div>`;
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
    return;
  }
  if (action === 'bb-check') {
    actionEl.disabled = true;
    try {
      const { steps } = await api('/api/admin/betby/check', { method: 'POST', body: {} });
      $('#bbCheck').innerHTML = `<div class="table-wrap"><table><tbody>${steps.map((x) => `<tr><td>${x.ok ? '✅' : '❌'} ${esc(x.name)}</td><td>${esc(x.detail || '')}</td></tr>`).join('')}</tbody></table></div>`;
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
    return;
  }
  if (action === 'fp-load' || action === 'fp-set' || action === 'fp-sync') {
    if (action === 'fp-set' && actionEl.dataset.primary === 'betby' && !confirm('Mostrar os jogos da BETBY no site em vez dos da WinHouse? (Recomendado com o site em manutenção.)')) return;
    actionEl.disabled = true;
    try {
      const r = action === 'fp-set' ? await api('/api/admin/feed/primary', { method: 'PUT', body: { primary: actionEl.dataset.primary } })
        : action === 'fp-sync' ? { primary: null, betby: await api('/api/admin/feed/betby-sync', { method: 'POST', body: {} }) }
          : await api('/api/admin/feed/primary');
      const b = r.betby || {};
      const games = (b.games || []).map((g) => `${g.status}: ${g.n}`).join(' · ') || 'nenhum';
      $('#fpOut').innerHTML = `<div class="table-wrap"><table><tbody>
        ${r.primary ? `<tr><td>Fonte principal</td><td><b>${r.primary === 'betby' ? 'BETBY' : 'WinHouse'}</b></td></tr>` : ''}
        ${r.liveMaxAge ? `<tr><td>Validade dos mercados extra ao vivo</td><td><form class="form-actions" data-form="bb-live-age"><input type="number" name="seconds" min="30" max="600" step="10" value="${Number(r.liveMaxAge)}"> segundos <button class="primary-btn btn-sm">Guardar</button></form>
          <small class="muted">Quanto tempo as odds extra (linhas alternativas, cantos, resultado exato…) ficam abertas com a última lista completa da BETBY. Mais tempo = menos cadeados, mas odds mais antigas. No futebol, futsal e hóquei um golo fecha-as na mesma até chegar lista nova.</small></td></tr>` : ''}
        ${r.modes ? ['winhouse', 'betby'].map((k) => `<tr><td>Dados ${k === 'betby' ? 'BETBY' : 'WinHouse'}</td><td>${FEED_MODE[r.modes[k]] || esc(r.modes[k])}</td></tr>`).join('') : ''}
        <tr><td>Importador BETBY</td><td>${b.on ? '✅ ligado' : '❌ desligado (BETBY_COLLECT=1 + BETBY_BRAND_ID)'}</td></tr>
        <tr><td>Última importação</td><td>${esc(b.lastSyncAt || 'nunca')}${b.error ? ` · ❌ ${esc(b.error)}` : ''}</td></tr>
        <tr><td>Nesta volta</td><td>${b.events ?? 0} jogos escritos · ${b.selections ?? 0} preços · ${b.finished ?? 0} terminados · ${b.skipped ?? 0} ignorados (virtuais, e-sports, desportos que não temos, ligas fora da lista, >180 dias)</td></tr>
        <tr><td>Jogos BETBY na base</td><td>${esc(games)}</td></tr>
        ${(b.sportsAvailable || []).length ? `<tr><td>Desportos na BETBY agora</td><td>${b.sportsAvailable.map((s) => `${s.slug ? '✅' : '⛔'} ${esc(s.name)} (${s.live} ao vivo · ${s.prematch} pré-jogo)${s.slug ? '' : ' — fora (e-sport / jogo de vídeo / sem correspondência)'}`).join('<br>')}</td></tr>` : ''}
        ${b.outrights ? `<tr><td>Vencedores de competição (BETBY)</td><td>${b.outrights.inBase} no site${(b.outrights.seen || []).length ? `<br><small>${b.outrights.seen.map((o) => `${esc(o.sport)} · ${esc(o.name)} (tipo ${esc(o.type)}, ${o.markets} mercados, ${o.competitors} participantes)`).join('<br>')}</small>` : ' · a BETBY ainda não enviou nenhum'}</td></tr>` : ''}
        ${b.ahead ? `<tr><td>Pré-jogo no feed BETBY</td><td>${Object.entries(b.ahead).map(([k, [n, p]]) => `${esc(k)} dias: ${n} jogos (${p} com odds no feed)`).join(' · ')}</td></tr>` : ''}
        <tr><td>Mercados completos</td><td>${b.full ?? 0} jogos com a lista completa${b.collector?.eventPath ? '' : ' · ⚠️ caminho por jogo ainda não encontrado'}${b.enrich ? ` · última volta: ${b.enrich.got} de ${b.enrich.asked} pedidos em ${(b.enrich.ms / 1000).toFixed(1)} s · ${b.enrich.waiting} em fila · ${b.enrich.rounds} voltas · ritmo ${b.enrich.pace ?? '?'} por volta${b.enrich.pausedUntil ? ` · ⏸ em pausa até ${esc(b.enrich.pausedUntil)}` : ''}` : ''}</td></tr>
        ${b.collector?.eventFetch ? `<tr><td>Pedidos por jogo (BETBY)</td><td>${b.collector.eventFetch.ok} com resposta · ${b.collector.eventFetch.fail} falhados${b.collector.eventFetch.streak ? ` · ${b.collector.eventFetch.streak} falhas seguidas` : ''}${b.collector.eventFetch.lastError ? ` · último erro: <b>${esc(b.collector.eventFetch.lastError)}</b> (${esc(b.collector.eventFetch.lastErrorAt || '')})` : ''}${b.collector.eventFetch.lastOkAt ? ` · última resposta boa: ${esc(b.collector.eventFetch.lastOkAt)}` : ''}</td></tr>` : ''}
        ${Object.entries(b.bySport || {}).map(([sp, x]) => `<tr><td>No site · ${esc(sp)}</td><td>${x.games} jogos escritos (${x.full} com lista completa) · ${x.feedMarkets ?? 0} mercados recebidos · ${x.markets} extra · ${x.prices} preços${x.noPrices ? ` · ⚠️ ${x.noPrices} sem nenhum preço` : ''}${x.unnamed ? ` · ⚠️ ${x.unnamed} sem nome (ids ${esc((x.unnamedIds || []).join(', '))})` : ''}${x.live ? ` · minicampo ${x.tracker} de ${x.live} ao vivo` : ''}</td></tr>`).join('')}
        <tr><td>Minicampos (side feed)</td><td>${b.trackers ? `${b.trackers.widgets} jogos com widgets · lido ${esc(b.trackers.sideAt || 'nunca')}${b.trackers.sideError ? ` · ❌ ${esc(b.trackers.sideError)}` : ''}` : '—'}</td></tr>
        ${Object.entries(b.trackers?.bySport || {}).map(([sport, t]) => `<tr><td>Minicampo · ${esc(sport)}</td><td>${t.withTracker} de ${t.live} ao vivo${t.noWidgets ? ` · ${t.noWidgets} sem widgets` : ''}${Object.keys(t.otherKinds).length ? ` · outros: ${esc(Object.entries(t.otherKinds).map(([k, n]) => `${k} (${n})`).join(', '))}` : ''}${t.example ? `<br><small>${esc(t.example)}</small>` : ''}</td></tr>`).join('')}
        ${(b.leaguesOut || []).length ? `<tr><td>Ligas deixadas de fora (regras da WinHouse)</td><td>${b.leaguesOut.map((x) => `${esc(x.sport)} · ${esc(x.league)} — ${esc(x.reason)} (${x.n})`).join('<br>')}</td></tr>` : ''}
        </tbody></table></div>`;
      if (action === 'fp-set') toast('Fonte principal', r.primary === 'betby' ? 'O site mostra agora os jogos da BETBY.' : 'O site mostra agora os jogos da WinHouse.');
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
    return;
  }
  if (action === 'bl-load' || action === 'bl-link' || action === 'bl-unlink') {
    actionEl.disabled = true;
    try {
      if (action === 'bl-link') await api('/api/admin/betby-link', { method: 'POST', body: { eventId: Number(actionEl.dataset.id), betbyId: actionEl.dataset.bb } });
      if (action === 'bl-unlink') await api(`/api/admin/betby-link/${actionEl.dataset.id}`, { method: 'DELETE' });
      const r = await api('/api/admin/betby-link');
      if (!r.on) { $('#blOut').innerHTML = '<p class="muted">Coletor BETBY desligado.</p>'; actionEl.disabled = false; return; }
      const sports = Object.entries(r.bySport || {}).map(([sp, x]) => `${esc(sp)}: ${x.linked} de ${x.live}`).join(' · ') || 'nenhum jogo ao vivo';
      const how = Object.entries(r.byHow || {}).map(([k, n]) => `${esc(k)} ${n}`).join(' · ') || '—';
      const cand = (g) => (g.candidates || []).map((c) => `<div class="muted">${esc(c.home)} - ${esc(c.away)} · ${esc(c.score)} · ${esc(c.league)} · ${esc(new Date(c.start).toLocaleString('pt-PT'))} · nomes ${c.names}%${c.sameScore ? ' · <b>mesmo resultado</b>' : ''}
          <button class="ghost-btn btn-sm" data-action="bl-link" data-id="${g.id}" data-bb="${esc(c.betbyId)}">Ligar</button></div>`).join('') || '<div class="muted">Sem candidatos da BETBY a essa hora.</div>';
      $('#blOut').innerHTML = `<div class="table-wrap"><table><tbody>
        <tr><td>Ligados ao vivo</td><td>${sports}</td></tr>
        <tr><td>Como foram ligados</td><td>${how} · dicionário: ${r.names} nomes · última volta ${esc(r.lastRunAt || 'nunca')}${r.dropped ? ` · ${r.dropped} desfeitos (resultado diferente)` : ''}</td></tr>
        ${(r.links || []).map((l) => `<tr><td>${esc(l.home)} - ${esc(l.away)}</td><td>BETBY ${esc(l.betby_id)} · ${esc(l.how || '')} <button class="ghost-btn btn-sm" data-action="bl-unlink" data-id="${l.event_id}">Desligar</button></td></tr>`).join('')}
        </tbody></table></div>
        <h4>Sem par (${(r.unlinked || []).length})</h4>
        ${(r.unlinked || []).map((g) => `<div class="panel"><b>${esc(g.home)} - ${esc(g.away)}</b> · ${esc(g.sport)} · ${esc(g.competition || '')} · ${esc(g.score)} ${esc(g.clock || '')}${cand(g)}</div>`).join('') || '<p class="muted">Todos os jogos ao vivo têm par.</p>'}`;
      if (action === 'bl-link') toast('Ligado', 'O jogo ficou ligado e os nomes foram guardados.');
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
    return;
  }
  if (action === 'wo-probe') {
    const box = $('#woProbe');
    actionEl.disabled = true;
    if (box) { box.textContent = 'A perguntar à WinHouse (pode demorar até 1 minuto)…'; box.classList.remove('hidden'); }
    try { const r = await api('/api/admin/winhouse/outrights/probe', { method: 'POST', body: {} }); if (box) box.textContent = JSON.stringify(r, null, 2); }
    catch (err) { if (box) box.textContent = err.message; }
    actionEl.disabled = false;
    return;
  }
  if (action === 'wo-load') {
    try {
      const r = await api('/api/admin/winhouse/outrights');
      $('#woOut').innerHTML = `<div class="table-wrap"><table><tbody>
        ${(r.imported || []).map((e) => `<tr><td>${esc(e.sport)} · ${esc(e.competition)}</td><td><a href="/#/jogo/${e.id}" target="_blank" rel="noopener">${esc(e.home)}</a> · ${esc(new Date(e.start_time).toLocaleString('pt-PT'))} · ${e.prices} preços</td></tr>`).join('') || '<tr><td colspan="2">Nenhum no site ainda.</td></tr>'}
        </tbody></table></div>
        <h4>Enviados pela WinHouse (${(r.seen || []).length})</h4>
        ${(r.seen || []).slice(-10).reverse().map((x) => `<details><summary>${esc(x.sport)} · ${esc(x.league)} · ${esc(x.name)}</summary><pre class="raw">${esc(x.raw)}</pre></details>`).join('') || '<p class="muted">Nenhum visto desde o arranque (a lista de jogos futuros é lida de tempos a tempos).</p>'}`;
    } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'bs-load') {
    try {
      const d = await api('/api/admin/betby-size');
      const sizes = d.sizes || {};
      const auto = d.mode === 'auto';
      const sw = `<div class="bs-mode"><b>Modo:</b>
          <button class="${auto ? 'ghost-btn' : 'primary-btn'} btn-sm" data-action="bs-mode" data-mode="admin">Tamanho do admin${auto ? '' : ' ✓'}</button>
          <button class="${auto ? 'primary-btn' : 'ghost-btn'} btn-sm" data-action="bs-mode" data-mode="auto">Automático (altura do minicampo)${auto ? ' ✓' : ''}</button>
          <p class="muted">${auto ? 'Ligado: <b>Automático</b> — cada minicampo usa a altura que a própria página da BETBY envia. Nos minicampos que não a enviam (ex.: ténis), vale o tamanho abaixo desse desporto.' : 'Ligado: <b>Tamanho do admin</b> — usa só os tamanhos abaixo; a altura que o minicampo envia não conta.'}</p></div>`;
      const msgs = d.trackerMsgs || [];
      const withH = msgs.filter((x) => x.height);
      const diag = `<div class="bs-diag"><b>O minicampo envia a altura?</b> ${!msgs.length ? 'ainda sem dados — abra um jogo ao vivo com minicampo BETBY e volte a carregar aqui.'
        : withH.length ? `✅ sim (${withH.map((x) => `${esc(x.sport)}: ${x.height}px`).slice(0, 5).join(' · ')}) — o modo Automático funciona.`
          : '❌ não — chegam mensagens, mas sem altura; o modo Automático fica no tamanho normal. Use o Tamanho do admin.'}
        ${msgs.length ? `<details><summary>Últimas mensagens (${msgs.length})</summary><small>${msgs.map((x) => `${esc(x.at)} · ${esc(x.sport)} · ${esc(x.sample)}`).join('<br>')}</small></details>` : ''}</div>`;
      const provs = d.providers || {};
      const provNote = Object.keys(provs).length ? `<p class="muted">Modelos de minicampo nos jogos ao vivo agora (cada fornecedor desenha o seu): ${Object.entries(provs).map(([k, n]) => `${esc(k.replace('@', ' · '))} (${n})`).join(', ')}. Cada um tem a sua linha abaixo; sem valor próprio usa o do desporto.</p>`
        : '<p class="muted">Sem jogos BETBY ao vivo com minicampo agora: os tamanhos por fornecedor aparecem aqui quando houver.</p>';
      const provRows = (sp, label) => Object.keys({ ...provs, ...Object.fromEntries(Object.keys(sizes).filter((k) => k.includes('@')).map((k) => [k, 0])) })
        .filter((k) => k.startsWith(`${sp}@`)).sort().map((k) => {
          const own = Number(sizes[k]);
          const v = Number.isFinite(own) ? own : (Number.isFinite(Number(sizes[sp])) ? Number(sizes[sp]) : 100);
          const prov = k.split('@')[1];
          return `<div class="bs-row bs-sub" data-sport="${esc(k)}">
          <span class="bs-name">${esc(label)} · ${esc(prov)}${Number.isFinite(own) ? '' : ' <small class="muted">(usa o do desporto)</small>'}</span>
          <input type="range" data-bs="${esc(k)}" min="40" max="200" step="1" value="${v}">
          <b class="bs-out" id="bsOut-${esc(k)}">${v}%</b>
          <button class="primary-btn btn-sm" data-action="betby-size-save" data-sport="${esc(k)}">Guardar</button>
          <span class="muted bs-msg" id="bsMsg-${esc(k)}"></span></div>`;
        }).join('');
      $('#bsOut').innerHTML = sw + diag + provNote + (d.sports || []).map(([sp, label]) => {
        const v = Number.isFinite(Number(sizes[sp])) ? Number(sizes[sp]) : 100;
        return `<div class="bs-row" data-sport="${esc(sp)}">
          <span class="bs-name">${esc(label)}</span>
          <input type="range" data-bs="${esc(sp)}" min="40" max="200" step="1" value="${v}">
          <b class="bs-out" id="bsOut-${esc(sp)}">${v}%</b>
          <button class="primary-btn btn-sm" data-action="betby-size-save" data-sport="${esc(sp)}">Guardar</button>
          <span class="muted bs-msg" id="bsMsg-${esc(sp)}"></span></div>${provRows(sp, label)}`;
      }).join('') || '<p class="muted">Importador BETBY desligado.</p>';
    } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'bs-mode') {
    try {
      await api('/api/admin/betby-size', { method: 'POST', body: { mode: actionEl.dataset.mode } });
      toast('Minicampo', actionEl.dataset.mode === 'auto' ? 'Modo automático ligado.' : 'Tamanho do admin ligado.');
      document.querySelector('[data-action="bs-load"]')?.click();
    } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'betby-size-save') {
    const sp = actionEl.dataset.sport; const msg = document.getElementById(`bsMsg-${sp}`); const inp = [...document.querySelectorAll('input[data-bs]')].find((x) => x.dataset.bs === sp);
    const v = Number(inp?.value) || 100;
    try {
      await api('/api/admin/betby-size', { method: 'POST', body: { [sp]: v } });
      if (msg) msg.textContent = 'Guardado.';
      toast('Minicampo guardado', `${sp}: ${v}%`);
    } catch (err) { if (msg) msg.textContent = err.message; toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'bb-market') {
    const out = $('#bbRawOut');
    const id = ($('#bbMarketId')?.value || '').trim();
    if (out) { out.textContent = 'A procurar no catálogo…'; out.classList.remove('hidden'); }
    try {
      const r = await api(`/api/admin/betby/market/${encodeURIComponent(id)}`);
      if (out) out.textContent = r.error ? `❌ ${r.error}` : [
        `Mercado ${r.id}: ${r.inCatalog ? `"${r.name}"${r.type ? ` (tipo ${r.type})` : ''}` : 'não está no catálogo'}`,
        r.outcomes.length ? `Opções: ${r.outcomes.join(' · ')}` : 'Opções: —',
        `No feed agora: ${r.inFeed.live} jogos ao vivo · ${r.inFeed.prematch} pré-jogo`,
        ...r.inFeed.samples.map((x) => `  ${x.game} → linhas ${x.lines.join(', ')}\n    ${x.sample}`),
        `Nas listas completas por jogo: ${(r.full || []).length} amostra(s)`,
        ...(r.full || []).map((x) => `  jogo ${x.game} · linhas ${x.variants.join(', ')}\n    cru: ${x.raw}\n    nome: ${x.named ? `${x.named.name} · ${x.named.outcomes.join(' · ')}` : '∅ (sem nome)'}\n    no site: ${x.result.length ? x.result.join(' | ') : x.kind && x.sport === 'futebol' ? `na lista de marcadores (${x.kind})` : '∅ (nada)'}`),
      ].join('\n');
    } catch (err) { if (out) out.textContent = err.message; }
    return;
  }
  if (action === 'bb-unsettled') {
    const out = $('#bbRawOut');
    if (out) { out.textContent = 'A procurar…'; out.classList.remove('hidden'); }
    try {
      const r = await api('/api/admin/betby/unsettled');
      if (out) out.textContent = [
        `Seleções BETBY em aberto em jogos já terminados: ${r.legs}`,
        r.players.length ? `Jogadores (GOAL API): ${r.players.map((p) => `${p.kind}: ${p.n}`).join(' · ')}` : 'Jogadores (GOAL API): nenhum em aberto',
        '',
        ...r.markets.map((m) => `${m.legs}× ${m.sport} · mercado ${m.marketId} "${m.name}"\n    ex.: ${m.example.game} (jogo ${m.example.id}) · linha ${m.example.variant || '—'} · seleção ${m.example.label}`),
      ].join('\n') || 'Nada em aberto.';
    } catch (err) { if (out) out.textContent = err.message; }
    return;
  }
  if (action === 'bb-find') {
    const out = $('#bbRawOut');
    const q = ($('#bbFindQ')?.value || '').trim();
    if (out) { out.textContent = 'A procurar…'; out.classList.remove('hidden'); }
    try {
      const r = await api(`/api/admin/betby/find?q=${encodeURIComponent(q)}`);
      const day = (iso) => (iso ? iso.slice(0, 16).replace('T', ' ') : '—');
      if (out) out.textContent = r.error ? `❌ ${r.error}` : !r.games.length ? `Nada no feed da BETBY com "${q}" (mín. 3 letras).` : [
        `${r.games.length} jogo(s) no feed da BETBY com "${q}":`, '',
        ...r.games.map((g) => `${g.shown ? '✅ no site' : g.why ? `⛔ fora: ${g.why}` : g.ourId ? `⚠️ importado mas não visível (${g.status} · ${g.open} preços abertos)` : '⚠️ ainda não importado'}\n`
          + `   ${day(g.start)} · ${g.sport} · ${g.game || '(sem equipas)'}${g.type !== 'match' ? ` [${g.type}]` : ''}\n`
          + `   BETBY: ${g.category} › ${g.tournament} → nosso nome "${g.competition}" · ${g.feed} · ${g.feedMarkets} mercados no feed${g.ourId ? ` · nosso jogo ${g.ourId}` : ''}`),
      ].join('\n');
    } catch (err) { if (out) out.textContent = err.message; }
    return;
  }
  if (action === 'bb-game') {
    const out = $('#bbRawOut');
    const id = ($('#bbGameId')?.value || '').trim().replace(/^.*jogo\//, '');
    if (out) { out.textContent = 'A ver o jogo…'; out.classList.remove('hidden'); }
    try {
      const r = await api(`/api/admin/betby/game/${encodeURIComponent(id)}`);
      if (out) out.textContent = r.error ? `❌ ${r.error}` : [
        `${r.game} (${r.sport}) · nosso ${r.id} · BETBY ${r.betbyId} · ${r.status} · feed: ${r.inFeed}${r.betbyStatus ? ` (estado ${r.betbyStatus})` : ''} · ${r.feedMarkets} mercados no feed`,
        r.full ? `Lista completa: ${r.full.markets} mercados · recebida há ${r.full.ageS ?? '—'} s · último pedido há ${r.full.triedS ?? '—'} s · ${r.full.fresh ? 'válida' : `VELHA (máx. ${r.full.maxS} s)`}` : 'Lista completa: ainda não pedida',
        r.pace ? `Pedidos à BETBY: último ciclo ${r.pace.got}/${r.pace.asked} responderam${r.pace.pausedUntil ? ` · em pausa até ${r.pace.pausedUntil}` : ''}` : '',
        '',
        ...r.markets.map((m) => `${m.id} ${m.name} [${m.source}] ${m.open}/${m.n} abertas · ${Object.entries(m.reasons).map(([k, v]) => `${k}: ${v}`).join(' · ')}`),
        (r.notShown || []).length ? '\nEnviados pela BETBY mas fora do site:' : '',
        ...(r.notShown || []).map((m) => `${m.id} ${m.name || '(sem nome)'} [${m.source}] → ${m.why}`),
      ].filter((x) => x !== '').join('\n');
    } catch (err) { if (out) out.textContent = err.message; }
    return;
  }
  if (action === 'bb-ws') {
    const out = $('#bbRawOut');
    actionEl.disabled = true;
    if (out) { out.textContent = 'A ouvir o websocket da BETBY durante 12 s…'; out.classList.remove('hidden'); }
    try {
      const send = ($('#bbWsSend')?.value || '').trim();
      const r = await api('/api/admin/betby/ws-probe', { method: 'POST', body: { path: $('#bbWsPath')?.value || '', send: send ? [send] : [], ms: 12_000 } });
      if (out) out.textContent = r.error && !r.url ? `❌ ${r.error}` : [
        `${r.url}`,
        `ligado: ${r.opened ? 'sim' : 'não'} · ${r.seconds} s${r.closed ? ` · fechado (código ${r.closed.code}${r.closed.reason ? `: ${r.closed.reason}` : ''})` : ''}${r.error ? ` · erro: ${r.error}` : ''}`,
        `tipos de mensagem: ${JSON.stringify(r.types)}`,
        '',
        ...(r.frames || []).map((f) => `[${(f.at / 1000).toFixed(1)} s] ${f.dir}${f.bytes ? ` (${f.bytes} B)` : ''}: ${f.text}`),
      ].join('\n');
    } catch (err) { if (out) out.textContent = err.message; }
    actionEl.disabled = false;
    return;
  }
  if (action === 'bb-future') {
    const out = $('#bbRawOut');
    actionEl.disabled = true;
    if (out) { out.textContent = 'A testar as rotas da BETBY (até 13 pedidos)…'; out.classList.remove('hidden'); }
    try {
      const r = await api('/api/admin/betby/future-probe', { method: 'POST', body: {} });
      if (out) {
        const fmt = (b) => Object.entries(b || {}).map(([k, n]) => `${k} dias: ${n}`).join(' · ');
        const lines = r.error ? [`❌ ${r.error}`] : [
          `O QUE TEMOS AGORA (pré-jogo lido): jogos → ${fmt(r.held.matches)}`,
          `   vencedores de competição → ${fmt(r.held.outrights)} · o mais distante: ${r.held.last || '—'}`,
          '',
          `ÍNDICE DO PRÉ-JOGO (HTTP ${r.index.status}): ${JSON.stringify(r.index.keys)}`,
          ...(r.index.statusSample || []).map((x) => `   status: ${x}`),
          '',
          `PRÉ-JOGO V3 (HTTP ${r.v3?.status}): chaves ${JSON.stringify(r.v3?.keys)} · ${r.v3?.fixturesVersions ?? 0} versões de jogos · ${r.v3?.marketsVersions ?? 0} de mercados`,
          r.v3?.fixtures ? `   jogos nas páginas v3: ${r.v3.fixtures.games} → ${fmt(r.v3.fixtures.ahead)}${r.v3.fixtures.far120 ? ` · além de 120 dias: ${r.v3.fixtures.far120.match} jogos, ${r.v3.fixtures.far120.other} vencedores de competição` : ''}` : '',
          r.v3?.sample ? `   amostra: ${r.v3.sample}` : '',
          '',
          ...(r.statusTries || []).map((x) => `${x.status === 200 ? '✅' : '❌'} ${x.path} → HTTP ${x.status}, ${x.bytes} bytes${x.games ? `, ${x.games.games} jogos: ${fmt(x.games.ahead)}` : ''}\n     ${x.preview}`),
          '',
          'ROTAS TESTADAS:',
          ...r.routes.map((x) => `${x.status === 200 ? '✅' : '❌'} ${x.path} → ${x.error || `HTTP ${x.status}${x.blockReason ? ` (bb-rsn ${x.blockReason})` : ''}, ${x.bytes} bytes`}${x.versions ? `, ${x.versions} versões` : ''}${x.games ? `, ${x.games.games} jogos: ${fmt(x.games.ahead)}` : ''}${x.keys ? `\n     chaves: ${x.keys.join(', ')}` : ''}`),
        ];
        out.textContent = lines.join('\n');
      }
    } catch (err) { if (out) out.textContent = err.message; }
    actionEl.disabled = false;
    return;
  }
  if (action === 'bb-sample') {
    const out = $('#bbRawOut');
    actionEl.disabled = true;
    if (out) { out.textContent = 'A ler jogos do feed BETBY…'; out.classList.remove('hidden'); }
    try {
      const r = await api('/api/admin/betby/sample', { method: 'POST', body: {} });
      if (out) out.textContent = r.error ? `❌ ${r.error}` : `✅ ${r.live} ao vivo · ${r.prematch} pré-jogo · catálogo ${r.catalog}\n\n${JSON.stringify(r, null, 2).slice(0, 30000)}`;
    } catch (err) { if (out) out.textContent = err.message; toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
    return;
  }
  if (action === 'bb-side') {
    const out = $('#bbRawOut');
    actionEl.disabled = true;
    if (out) { out.textContent = 'A resolver o side feed (índice → versão → items)…'; out.classList.remove('hidden'); }
    try {
      const r = await api('/api/admin/betby/side', { method: 'POST', body: {} });
      const head = r.error ? `❌ ${r.error}` : `✅ versão ${r.version} · ${r.count ?? '?'} items\n${r.url || ''}`;
      if (out) out.textContent = `${head}\n\n${JSON.stringify(r.items ?? r, null, 2).slice(0, 14000)}`;
    } catch (err) { if (out) out.textContent = err.message; toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
    return;
  }
  if (action === 'bb-raw' || action === 'bb-raw-preset') {
    if (action === 'bb-raw-preset') { const i = $('#bbPath'); if (i) i.value = actionEl.dataset.path || ''; }
    const path = ($('#bbPath')?.value || '').trim();
    if (!path) return toast('Rota', 'Escreva um caminho /api/… ou use um atalho.', 'error');
    const out = $('#bbRawOut');
    actionEl.disabled = true;
    if (out) { out.textContent = `A pedir ${path}…`; out.classList.remove('hidden'); }
    try {
      const r = await api('/api/admin/betby/raw', { method: 'POST', body: { path } });
      const head = r.error ? `❌ ${r.error}`
        : `${r.status === 200 ? '✅' : '⚠️'} HTTP ${r.status ?? '—'}${r.blockReason ? ` · bb-rsn: ${r.blockReason}` : ''} · ${r.bytes ?? 0} bytes\n${r.url || ''}`;
      if (out) out.textContent = `${head}\n\n${JSON.stringify(r.json ?? r.bodyPreview ?? r, null, 2).slice(0, 12000)}`;
    } catch (err) { if (out) out.textContent = err.message; toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
    return;
  }
  if (action === 'cp-check') {
    actionEl.disabled = true;
    try {
      const { steps } = await api('/api/admin/campaigns/check', { method: 'POST', body: {} });
      $('#cpCheck').innerHTML = `<div class="table-wrap"><table><tbody>${steps.map((x) => `<tr><td>${x.ok ? '✅' : '❌'} ${esc(x.name)}</td><td>${esc(x.detail || '')}</td></tr>`).join('')}</tbody></table></div>`;
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
    return;
  }
  if (action === 'cp-test') {
    actionEl.disabled = true;
    try {
      const form = actionEl.closest('form');
      await api('/api/admin/campaigns/test', { method: 'POST', body: campaignBody(form) });
      toast('Teste enviado', form.channel.value === 'email' ? `Veja a caixa de ${state.user.email}.` : form.channel.value === 'sms' ? 'Veja o SMS no telemóvel.' : 'Veja a notificação nos seus telemóveis com avisos ativos.');
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
    return;
  }
  if (action === 'am-op') {
    const form = actionEl.closest('form');
    form.op.value = actionEl.dataset.op;
    form.querySelectorAll('.am-op').forEach((b) => b.classList.toggle('on', b === actionEl));
    form.amount.placeholder = actionEl.dataset.op === 'set' ? 'Novo saldo em €' : 'Valor em €';
    return;
  }
  if (action === 'am-tab') {
    const box = actionEl.closest('.adm-modal');
    box.querySelectorAll('.am-tab').forEach((b) => b.classList.toggle('on', b === actionEl));
    box.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== actionEl.dataset.tab; });
    return;
  }

  if (action === 'user-ban') {
    const banned = actionEl.dataset.banned !== '1';
    if (!confirm(banned ? `Banir ${actionEl.dataset.name}? A conta deixa de entrar no site.` : `Desbanir ${actionEl.dataset.name}?`)) return;
    try {
      await api(`/api/admin/users/${actionEl.dataset.id}/ban`, { method: 'POST', body: { banned } });
      toast('Feito', banned ? 'Conta banida.' : 'Conta desbanida.');
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (action.startsWith('aff-')) {
    const id = actionEl.dataset.id;
    try {
      if (action === 'aff-revshare-approve') {
        const reason = prompt('Justificação da aprovação do período (mínimo 5 caracteres):');
        if (!reason?.trim()) return;
        await api(`/api/admin/affiliates/revshare/${id}/approve`, { method: 'POST', body: { reason } });
        toast('Período aprovado', 'O pagamento continua pendente de uma ação manual.');
        loadTab();
      } else if (action === 'aff-revshare-pay') {
        if (!confirm('Creditar a comissão aprovada na carteira do afiliado?')) return;
        await api(`/api/admin/affiliates/revshare/${id}/pay`, { method: 'POST', body: {} });
        toast('Pagamento registado', 'O crédito ficou no extrato da carteira.');
        loadTab();
      } else if (action === 'aff-revshare-close') {
        const period = document.getElementById('affRevPeriod')?.value;
        if (!period || !confirm(`Fechar o período ${period} para apuramento real? As comissões ficam pendentes de aprovação.`)) return;
        await api('/api/admin/affiliates/revshare/close', { method: 'POST', body: { period } });
        toast('Período fechado', 'As comissões aguardam aprovação manual.');
        loadTab();
      } else if (action === 'aff-revshare-cost') {
        const period = actionEl.dataset.period;
        const cost = prompt('Custo elegível do afiliado neste mês, em euros (ex.: 12,50):');
        if (cost === null) return;
        const reason = prompt('Justificação / referência do custo (mínimo 5 caracteres):');
        if (!reason?.trim()) return;
        await api('/api/admin/affiliates/revshare/cost', { method: 'POST', body: { affiliateUserId: Number(id), period, cost: Number(cost.replace(',', '.')), reason } });
        await api('/api/admin/affiliates/revshare/simulate', { method: 'POST', body: { period } });
        toast('Custo registado', 'A simulação foi recalculada com a dedução.');
        loadTab();
      } else if (action === 'aff-revshare-simulate') {
        const period = document.getElementById('affRevPeriod')?.value;
        if (!period) throw new Error('Escolhe o mês a simular.');
        actionEl.disabled = true;
        const report = await api('/api/admin/affiliates/revshare/simulate', { method: 'POST', body: { period } });
        const rows = report.rows.map((x) => `<tr><td>${esc(x.name)}<br><small class="muted">${esc(x.code)}</small></td><td class="num">${money(x.amounts.sportsStake)}</td><td class="num">${money(x.amounts.sportsPayout)}</td><td class="num">${money(x.amounts.casinoStake)}</td><td class="num">${money(x.amounts.casinoPayout)}</td><td class="num">${money(x.amounts.costs)}</td><td class="num">${money(x.amounts.ggr)}</td><td class="num">${money(x.amounts.ngr)}</td><td class="num">${money(x.amounts.openingCarry)}</td><td class="num"><b>${money(x.amounts.commission)}</b></td><td><button class="ghost-btn btn-sm" data-action="aff-revshare-cost" data-id="${x.affiliateUserId}" data-period="${esc(report.period)}">Registar custo</button></td></tr>`).join('');
        const t = report.totals;
        document.getElementById('affRevshareResult').innerHTML = `<div class="notice"><b>Simulação concluída — ${esc(report.period)}</b><br>Taxa: 20% · Total de comissões simuladas: <b>${money(t.commission)}</b><br>${esc(report.costsWarning)}</div><div class="table-wrap"><table><thead><tr><th>Afiliado</th><th>Apostas desportivas</th><th>Prémios desportivos</th><th>Casino apostado</th><th>Prémios casino</th><th>Custos</th><th>GGR</th><th>NGR</th><th>Carryover</th><th>Comissão</th><th>Custos</th></tr></thead><tbody>${rows || '<tr><td colspan="11">Sem afiliados.</td></tr>'}</tbody></table></div>`;
        toast('Simulação concluída', 'Nenhuma carteira foi creditada e nenhum pagamento foi criado.');
      } else if (action === 'aff-recover') {
        const r = await api('/api/admin/affiliates/recover', { method: 'POST', body: {} });
        toast('Feito', `${r.created} comissão(ões) recuperada(s).`);
      } else if (action === 'aff-status') {
        const status = actionEl.dataset.status;
        const reason = prompt(`Motivo (${({ active: 'reativar', suspended: 'suspender', blocked: 'bloquear' })[status]} o afiliado; fica na auditoria):`);
        if (!reason?.trim()) return;
        await api(`/api/admin/affiliates/${id}/status`, { method: 'POST', body: { status, reason } });
        toast('Feito', 'Estado do afiliado atualizado.');
      } else if (action === 'aff-review') {
        const decision = actionEl.dataset.decision;
        const reason = decision === 'approve' ? (prompt('Nota da aprovação (opcional):') ?? null) : prompt('Motivo (obrigatório):');
        if (reason === null || (decision !== 'approve' && !reason.trim())) return;
        await api(`/api/admin/affiliates/commissions/${id}/review`, { method: 'POST', body: { decision, reason } });
        toast('Feito', 'Comissão atualizada.');
      } else if (action === 'aff-pay') {
        if (!confirm('Pagar esta comissão na carteira do afiliado? Fica um movimento no extrato.')) return;
        await api(`/api/admin/affiliates/commissions/${id}/payout`, { method: 'POST', body: {} });
        toast('Feito', 'Comissão paga.');
      } else if (action === 'aff-reverse') {
        const reason = prompt('Motivo da reversão (ex.: chargeback do depósito de origem):');
        if (!reason?.trim()) return;
        await api(`/api/admin/affiliates/commissions/${id}/reverse`, { method: 'POST', body: { reason } });
        toast('Feito', 'Comissão revertida.');
      }
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
    return;
  }
  if (action === 'am-game-add') {
    const id = Number(actionEl.dataset.id);
    if (!amGames.some((g) => g.id === id)) amGames.push({ id, name: actionEl.dataset.name });
    amRenderGames();
    $('#amGameResults').innerHTML = '';
    $('#amGameSearch').value = '';
    return;
  }
  if (action === 'am-game-remove') {
    amGames = amGames.filter((g) => g.id !== Number(actionEl.dataset.id));
    amRenderGames();
    return;
  }
  if (action === 'fs-game-add') {
    const id = actionEl.dataset.id;
    const tokens = fsTokens();
    if (!tokens.some(([x]) => x === id)) {
      fsWrite([...tokens, [id]]);
      const chips = $('#fsChips');
      if (!chips.querySelector('.fs-chip')) chips.innerHTML = '';
      chips.insertAdjacentHTML('beforeend', fsChip(id, actionEl.dataset.name));
    }
    $('#fsGameResults').innerHTML = '';
    $('#fsGameSearch').value = '';
    return;
  }
  if (action === 'fs-game-remove') {
    const id = actionEl.dataset.id;
    fsWrite(fsTokens().filter(([x]) => x !== id));
    actionEl.closest('.fs-chip')?.remove();
    return;
  }
  if (action.startsWith('fsp-')) { fspAction(action, actionEl); return; }
  if (action === 'fs-audit') {
    const pre = document.getElementById(`fsAudit${actionEl.dataset.id}`);
    if (!pre.classList.toggle('hidden')) {
      const { audit } = await api(`/api/admin/free-spins/${actionEl.dataset.id}/audit`);
      pre.textContent = audit.map((a) => `${fmtDateTime(a.at)}  ${a.action.padEnd(10)} ${a.amount ? money(a.amount).padStart(9) : ''.padStart(9)}  rodadas ${a.spinsLeft ?? '-'}  ${a.txId || ''} ${a.detail || ''}`).join('\n') || 'Sem registos.';
    }
    return;
  }
  if (action === 'bonus-cancel') {
    const reason = prompt('Motivo do cancelamento (fica registado; ex.: fraude confirmada, conta duplicada, violação dos termos):');
    if (reason === null) return;
    try {
      await api(`/api/admin/bonuses/${actionEl.dataset.id}/cancel`, { method: 'POST', body: { reason: reason.trim() } });
      toast('Feito', 'Bónus cancelado (só o saldo de bónus foi removido).');
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'freebet-cancel') {
    if (!confirm('Cancelar esta free bet?')) return;
    try {
      await api(`/api/admin/freebets/${actionEl.dataset.id}/cancel`, { method: 'POST', body: {} });
      toast('Feito', 'Free bet cancelada.');
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'fs-cancel') {
    if (!confirm('Remover estas Free Spins? A atribuição termina (se já jogou, os ganhos são liquidados pela regra). Serve para voltar a testar.')) return;
    try {
      await api(`/api/admin/free-spins/${actionEl.dataset.id}/cancel`, { method: 'POST', body: {} });
      toast('Feito', 'Free Spins removidas.');
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'promo-block') {
    const blocked = actionEl.dataset.blocked === '1';
    const reason = blocked ? prompt('Motivo (ex.: abuso promocional, conta duplicada):') : '';
    if (reason === null) return;
    try {
      await api(`/api/admin/users/${actionEl.dataset.id}/promo-block`, { method: 'POST', body: { blocked, reason } });
      toast('Feito', blocked ? 'Promoções bloqueadas e as ativas canceladas.' : 'Promoções desbloqueadas.');
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'kyc-account') {
    const ok = actionEl.dataset.status === 'approved';
    if (!confirm(ok ? 'Aprovar a verificação de identidade desta conta? Os levantamentos ficam desbloqueados (se tiver vencido uma aposta).' : 'Rejeitar a verificação desta conta? O jogador terá de enviar novos documentos.')) return;
    try {
      await api(`/api/admin/users/${actionEl.dataset.id}/kyc`, { method: 'POST', body: { status: actionEl.dataset.status } });
      toast('Feito', ok ? 'Conta verificada.' : 'Verificação rejeitada.');
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'kyc-doc') {
    try {
      await api(`/api/admin/kyc/${actionEl.dataset.doc}`, { method: 'POST', body: { status: actionEl.dataset.status } });
      toast('Feito', actionEl.dataset.status === 'approved' ? 'Documento validado.' : 'Documento rejeitado.');
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'staff-set') {
    const to = actionEl.dataset.staff;
    const what = { ops: 'passar a ter só o acesso de OPERAÇÃO (/operacao)', full: 'passar a ter o acesso TÉCNICO (tudo)', none: 'ser BLOQUEADO (deixa de conseguir entrar)' }[to];
    if (!confirm(`${actionEl.dataset.name} vai ${what}. Continuar?`)) return;
    try {
      await api(`/api/admin/staff/${actionEl.dataset.id}`, { method: 'POST', body: { staff: to } });
      toast('Feito', 'Acesso atualizado.');
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'logout') {
    await api('/api/auth/logout', { method: 'POST', body: {} }).catch(() => {});
    state.user = null;
    render();
    return;
  }
  if (action === 'catalog-run') {
    actionEl.disabled = true;
    actionEl.textContent = 'A consultar… (pode demorar 1–2 min)';
    try {
      const sample = Number($('#catSample')?.value) || 12;
      const { catalog } = await api('/api/admin/market-catalog/run', { method: 'POST', body: { sample, sport: catalogSport || null } });
      $('#adminMain').innerHTML = marketCatalog({ catalog, running: false });
    } catch (err) { toast('Erro', err.message, 'error'); actionEl.disabled = false; }
    return;
  }
  if (action === 'catalog-copy') {
    try {
      await navigator.clipboard.writeText(JSON.stringify(lastCatalog, null, 1));
      toast('Copiado', 'Cole o resultado na conversa.');
    } catch { toast('Erro', 'Não foi possível copiar automaticamente.', 'error'); }
    return;
  }
  if (action === 'casino-test') {
    actionEl.disabled = true;
    actionEl.textContent = 'A testar…';
    try {
      const { steps } = await api('/api/admin/casino/test', { method: 'POST', body: {} });
      $('#casinoTest').innerHTML = `<br><div class="table-wrap"><table><tbody>${steps.map((s) =>
        `<tr><td>${s.ok ? '✅' : '❌'}</td><td><strong>${esc(s.name)}</strong></td><td>${esc(s.detail)}</td></tr>`).join('')}</tbody></table></div>`;
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
    actionEl.textContent = 'Testar ligação';
  } else if (action === 'totp-setup') {
    try { state.totpSetup = await api('/api/admin/2fa/setup', { method: 'POST', body: {} }); } catch (err) { toast('Erro', err.message, 'error'); }
    loadTab();
  } else if (action === 'totp-enable' || action === 'totp-disable') {
    const code = $('#totpCode')?.value.trim();
    try {
      await api(`/api/admin/2fa/${action === 'totp-enable' ? 'enable' : 'disable'}`, { method: 'POST', body: { code } });
      state.totpSetup = null;
      toast('Segurança', action === 'totp-enable' ? 'Verificação em dois passos ativa.' : 'Verificação em dois passos desligada.');
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); }
  } else if (action === 'backup-now') {
    actionEl.disabled = true;
    actionEl.textContent = 'A copiar…';
    try {
      const { copy } = await api('/api/admin/backups', { method: 'POST', body: {} });
      toast('Cópia feita', `${copy.name} · ${(copy.bytes / 1e6).toFixed(1)} MB`);
    } catch (err) { toast('Erro', err.message, 'error'); }
    loadTab();
  } else if (action === 'settlement-run') {
    actionEl.disabled = true;
    try {
      const { result } = await api('/api/admin/settlement/run', { method: 'POST', body: {} });
      toast('Liquidação executada', `${result.settled} evento(s) liquidado(s), ${result.voided} anulado(s).`);
    } catch (err) { toast('Erro', err.message, 'error'); }
    loadTab();
  } else if (action === 'provider-odds') {
    const box = $(`#rawOdds${actionEl.dataset.id}`);
    try {
      const r = await api(`/api/admin/events/${actionEl.dataset.id}/provider-odds`);
      box.textContent = `Estado: ${r.status} · mercado ao vivo aberto desde: ${r.liveOddsAt || '—'}\n\n${r.raw}`;
      box.classList.remove('hidden');
    } catch (err) { toast('Erro', err.message, 'error'); }
  } else if (action === 'winhouse-raw') {
    const box = $(`#rawOdds${actionEl.dataset.id}`);
    actionEl.disabled = true;
    try {
      const r = await api(`/api/admin/events/${actionEl.dataset.id}/winhouse-raw`);
      box.textContent = r.raw;
      box.classList.remove('hidden');
      try { await navigator.clipboard.writeText(r.raw); toast('Dados WinHouse copiados', 'Cole-os na conversa.'); } catch { /* the text stays on screen to copy */ }
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
  } else if (action === 'winhouse-future') {
    const days = Number($('#whFutureDays')?.value);
    actionEl.disabled = true;
    try {
      const r = await api('/api/admin/winhouse/future', { method: 'POST', body: { days, now: actionEl.dataset.now === '1' } });
      const f = r.future;
      toast(actionEl.dataset.now === '1' && f?.at ? `Jogos futuros: ${f.games} jogos até ${r.futureDays} dias` : `Guardado: ${r.futureDays} dias`);
      render();
    } catch (err) { toast('Erro', err.message, 'error'); } finally { actionEl.disabled = false; }
  } else if (action === 'sanctions-refresh') {
    actionEl.disabled = true;
    actionEl.textContent = 'A atualizar…';
    try {
      const r = await api('/api/admin/risk/sanctions/refresh', { method: 'POST' });
      toast('Listas atualizadas', `${r.found} nova(s) correspondência(s).`);
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); actionEl.disabled = false; actionEl.textContent = 'Atualizar listas agora'; }
  } else if (action === 'sanctions-decide') {
    const confirmed = actionEl.dataset.decision === 'confirmed';
    if (confirmed && !confirm('Confirmar a correspondência? A conta fica bloqueada (perfil Bloqueado).')) return;
    try {
      await api(`/api/admin/risk/sanctions/${actionEl.dataset.id}`, { method: 'POST', body: { decision: actionEl.dataset.decision } });
      toast('Guardado', confirmed ? 'Conta bloqueada.' : 'Marcado como falso positivo.');
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); }
  } else if (action === 'risk-pick') {
    // "Alterar perfil" on a row: fills the player's id in the form above.
    const input = $('#riskUser');
    if (input) { input.value = actionEl.dataset.user; input.scrollIntoView({ behavior: 'smooth', block: 'center' }); input.focus(); }
  } else if (action === 'winhouse-skipped') {
    // The competitions WinHouse sent that the site left out, with the reason and a game of each.
    const box = $('#whOut');
    try {
      const { leagues } = await api(`/api/admin/winhouse/skipped?q=${encodeURIComponent($('#whSkipQ')?.value.trim() || '')}`);
      box.textContent = leagues.length ? leagues.map((l) => `${l.sport} · ${l.league} — ${l.reason} (${l.games} jogo(s), ex.: ${l.example})`).join('\n')
        : 'Nenhuma liga recusada desde o último arranque do servidor.';
      box.classList.remove('hidden');
    } catch (err) { toast('Erro', err.message, 'error'); }
  } else if (action === 'winhouse-health') {
    const box = $('#whOut');
    actionEl.disabled = true;
    actionEl.textContent = 'A testar…';
    try {
      const r = await api('/api/admin/winhouse/health', { method: 'POST', body: { gameId: $('#whGame')?.value.trim() || null } });
      box.textContent = JSON.stringify(r, null, 2);
      box.classList.remove('hidden');
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
    actionEl.textContent = 'Testar WinHouse';
  } else if (action === 'winhouse-markets') {
    const box = $('#whOut');
    actionEl.disabled = true;
    try {
      const r = await api('/api/admin/winhouse/markets', { method: 'POST', body: { gameId: $('#whGame')?.value.trim() || null, live: actionEl.dataset.live === '1' } });
      box.textContent = JSON.stringify(r, null, 2);
      box.classList.remove('hidden');
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
  } else if (action === 'winhouse-discover') {
    const box = $('#whOut');
    actionEl.disabled = true;
    actionEl.textContent = 'A procurar…';
    try {
      const r = await api('/api/admin/winhouse/discover', { method: 'POST', body: { gameId: $('#whGame')?.value.trim() || null } });
      box.textContent = JSON.stringify(r, null, 2);
      box.classList.remove('hidden');
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
    actionEl.textContent = 'Descobrir rotas';
  } else if (action === 'winhouse-auth') {
    const out = $('#whAuthOut');
    actionEl.disabled = true;
    actionEl.textContent = 'A gerar…';
    try {
      const r = await api('/api/admin/winhouse/auth', { method: 'POST', body: { playerId: $('#whAuthPlayer')?.value.trim() || null, signInToken: $('#whAuthSignin')?.value.trim() || null } });
      if (out) out.innerHTML = renderWhAuth(r);
    } catch (err) { toast('Erro', err.message, 'error'); if (out) out.innerHTML = `<p class="pill lost">${esc(err.message)}</p>`; }
    actionEl.disabled = false;
    actionEl.textContent = 'Gerar sessão / ver JWT';
  } else if (action === 'winhouse-video') {
    const box = $('#whOut');
    actionEl.disabled = true;
    try {
      const r = await api('/api/admin/winhouse/video', { method: 'POST', body: { gameId: $('#whGame')?.value.trim() || null } });
      box.textContent = JSON.stringify(r, null, 2);
      box.classList.remove('hidden');
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
  } else if (action === 'winhouse-tracker') {
    const box = $('#whOut');
    actionEl.disabled = true;
    try {
      const r = await api('/api/admin/winhouse/tracker', { method: 'POST', body: { gameId: $('#whGame')?.value.trim() || null, sportId: actionEl.dataset.sportId || null } });
      box.textContent = JSON.stringify(r, null, 2);
      box.classList.remove('hidden');
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
  } else if (action === 'nexray-court') {
    const box = $('#nxOut');
    actionEl.disabled = true;
    if (box) { box.textContent = 'A ligar ao /court e a capturar ~15 s…'; box.classList.remove('hidden'); }
    try {
      const r = await api('/api/admin/nexray/court', { method: 'POST', body: { eventId: $('#nxEid')?.value.trim(), ms: 15000 } });
      const flow = r.xySeen ? `✅ XY PREENCHIDO — ${r.xyFrames}/${r.frameCount} frames com bola, ${r.xyDistinct} posições distintas.` : '⚠️ XY vazio em todas as mensagens capturadas.';
      if (box) box.textContent = `${flow}\n\n${JSON.stringify(r, null, 2)}`;
    } catch (err) { if (box) box.textContent = err.message; toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
  } else if (action === 'special-settle') {
    const word = { won: 'GANHA', lost: 'PERDIDA', void: 'ANULADA' }[actionEl.dataset.result];
    if (!confirm(`Marcar "${actionEl.dataset.label}" como ${word} e liquidar as apostas nessa seleção?`)) return;
    actionEl.disabled = true;
    try {
      const r = await api(`/api/admin/events/${actionEl.dataset.id}/special`, { method: 'POST', body: { code: actionEl.dataset.code, result: actionEl.dataset.result } });
      toast('Seleção liquidada', `${r.settledBets} aposta(s) processada(s).`);
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); actionEl.disabled = false; }
  } else if (action === 'streamed-live-test' || action === 'streamed-live-resolve') {
    const box = $('#streamedLiveOut');
    box.classList.remove('hidden');
    box.textContent = action === 'streamed-live-resolve' ? 'A procurar jogos e a consultar as fontes de vídeo…' : 'A consultar jogos ao vivo…';
    actionEl.disabled = true;
    try {
      const detailed = action === 'streamed-live-resolve';
      const query = detailed ? '?fresh=1&streams=1' : '?fresh=1';
      const result = await api('/api/admin/streamedlive' + query);
      box.textContent = JSON.stringify(result, null, 2);
      if (result.enabled) toast('Teste Streamed.pk', `${result.apiLiveMatches} jogos na fonte; ${result.covered} correspondências nos teus jogos ao vivo.`);
    } catch (err) { box.textContent = err.message; toast('Erro Streamed.pk', err.message, 'error'); }
    finally { actionEl.disabled = false; }
  } else if (action === 'rapid-test') {
    const box = $('#rapidOut');
    box.classList.remove('hidden');
    box.textContent = 'A consultar…';
    try { box.textContent = JSON.stringify(await api(`/api/admin/rapidstream${actionEl.dataset.fresh ? '?fresh=1' : ''}`), null, 2); } catch (err) { box.textContent = err.message; }
  } else if (action === 'rapid-raw') {
    const box = $('#rapidOut');
    box.classList.remove('hidden');
    box.textContent = 'A chamar…';
    try { box.textContent = JSON.stringify(await api(`/api/admin/rapidstream/raw?path=${encodeURIComponent($('#rapidPath').value || '/')}`), null, 2); } catch (err) { box.textContent = err.message; }
  } else if (action === 'rapid-copy') {
    try { await navigator.clipboard.writeText($('#rapidOut')?.textContent || ''); toast('Copiado'); } catch { toast('Erro', 'Não foi possível copiar automaticamente.', 'error'); }
  } else if (action === 'winhouse-copy') {
    try { await navigator.clipboard.writeText($('#whOut')?.textContent || ''); toast('Copiado'); } catch { toast('Erro', 'Não foi possível copiar automaticamente.', 'error'); }
  } else if (action === 'propline-odds') {
    const box = $(`#rawOdds${actionEl.dataset.id}`);
    try {
      const r = await api(`/api/admin/events/${actionEl.dataset.id}/propline-odds`);
      box.textContent = r.raw;
      box.classList.remove('hidden');
    } catch (err) { toast('Erro', err.message, 'error'); }
  } else if (action === 'propline-sync') {
    actionEl.disabled = true;
    try {
      await api('/api/admin/propline/sync', { method: 'POST', body: {} });
      toast('PropLine lido');
    } catch (err) { toast('Erro', err.message, 'error'); }
    loadTab();
  } else if (action === 'feed-sync') {
    actionEl.disabled = true;
    actionEl.textContent = 'A sincronizar…';
    try {
      await api('/api/admin/feed/sync', { method: 'POST', body: {} });
      toast('Sincronização concluída');
    } catch (err) { toast('Erro', err.message, 'error'); }
    loadTab();
  } else if (action === 'casino-split') {
    const on = actionEl.checked;
    if (on && !confirm('Passar os slots para a Palace? A BigBang fica só com os jogos ao vivo.')) { actionEl.checked = false; return; }
    actionEl.disabled = true;
    try {
      const r = await api('/api/admin/casino/mode', { method: 'POST', body: { split: on } });
      toast(on ? 'Slots pela Palace' : 'Tudo pela BigBang', `${r.games} jogos no casino${r.error ? ` · ${r.error}` : ''}`);
    } catch (err) { toast('Erro', err.message, 'error'); }
    loadTab();
  } else if (action === 'casino-fs-palace') {
    const on = actionEl.checked;
    actionEl.disabled = true;
    try {
      const r = await api('/api/admin/casino/fs-palace', { method: 'POST', body: { on } });
      toast(r.fsPalace ? 'Free Spins pela Palace' : 'Free Spins pela BigBang', r.fsPalace ? 'As Free Spins abrem o jogo na Palace (aposta travável).' : 'As Free Spins voltam à BigBang.');
    } catch (err) { actionEl.checked = !on; toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
    loadTab();
  } else if (action === 'casino-premium') {
    actionEl.disabled = true;
    try {
      const r = await api('/api/admin/casino/premium', { method: 'POST', body: { on: actionEl.checked } });
      toast(r.premium ? 'Versões Premium (originais)' : 'Versões Standard', `${r.premiumGames} jogos Premium de ${r.games}`);
    } catch (err) { toast('Erro', err.message, 'error'); }
    loadTab();
  } else if (action === 'bb-jurisdiction') {
    actionEl.disabled = true;
    try {
      const r = await api('/api/admin/casino/bb-jurisdiction', { method: 'POST', body: { key: $('#bbJurKey').value, value: $('#bbJurVal').value } });
      toast('Gravado', r.bbJurisdiction ? `Lançamentos BigBang com ${r.bbJurisdictionKey}=${r.bbJurisdiction}. Abra um slot e veja o botão.` : 'Jurisdição BigBang desligada.');
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
    loadTab();
  } else if (action === 'bb-betparam') {
    actionEl.disabled = true;
    try {
      const r = await api('/api/admin/casino/bb-betparam', { method: 'POST', body: { name: $('#bbBetParam').value } });
      toast('Gravado', r.bbBetParam ? `Free Spins abrem com ${r.bbBetParam}=<aposta>. Entre numa Free Spin e veja se abre a €0,10.` : 'Aposta fixa BigBang desligada.');
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
    loadTab();
  } else if (action === 'bb-launch-inspect') {
    actionEl.disabled = true;
    try {
      const r = await api('/api/admin/casino/bb-launch-inspect', { method: 'POST', body: { name: $('#bbLiName').value, key: $('#bbJurKey').value, value: $('#bbJurVal').value } });
      const out = $('#bbLiOut');
      out.textContent = JSON.stringify(r, null, 2);
      out.classList.remove('hidden');
      toast(r.error ? 'BigBang recusou' : 'Endereço obtido', `${r.game?.name || ''} · enviado: ${r.sent}`, r.error ? 'error' : 'success');
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
  } else if (action === 'bb-launch-open') {
    const tab = window.open('about:blank', '_blank');
    try {
      const r = await api('/api/admin/casino/bb-launch-inspect', { method: 'POST', body: { name: $('#bbLiName').value, key: $('#bbJurKey').value, value: $('#bbJurVal').value, open: true } });
      if (!r.openUrl) throw new Error(r.error || 'A BigBang não devolveu o endereço do jogo.');
      if (tab) tab.location = r.openUrl; else window.location.assign(r.openUrl);
    } catch (err) { tab?.close(); toast('Erro', err.message, 'error'); }
  } else if (action === 'bb-launch-copy') {
    const t = $('#bbLiOut')?.textContent || '';
    if (t) { try { await navigator.clipboard.writeText(t); toast('Copiado', 'Cole aqui na conversa.'); } catch { toast('Erro', 'Selecione o texto e copie à mão.', 'error'); } }
  } else if (action === 'launch-inspect') {
    actionEl.disabled = true;
    try {
      const r = await api('/api/admin/casino/launch-inspect', { method: 'POST', body: { name: $('#liName').value, jurisdiction: $('#liJur').value } });
      const out = $('#liOut');
      out.textContent = JSON.stringify(r, null, 2);
      out.classList.remove('hidden');
      toast(r.jurisdiction.length ? `Jurisdição no endereço: ${r.jurisdiction.join(', ')}` : 'Sem jurisdição no endereço', r.game.name);
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
  } else if (action === 'launch-open') {
    if (!$('#liJur').value.trim()) return toast('Jurisdição', 'Escreva a jurisdição a testar (ex.: UK).', 'error');
    const tab = window.open('about:blank', '_blank');
    try {
      const r = await api('/api/admin/casino/launch-inspect', { method: 'POST', body: { name: $('#liName').value, jurisdiction: $('#liJur').value, open: true } });
      if (!r.openUrl) throw new Error(r.error || 'A Pragmatic não devolveu o endereço do jogo.');
      if (tab) tab.location = r.openUrl; else window.location.assign(r.openUrl);
    } catch (err) { tab?.close(); toast('Erro', err.message, 'error'); }
  } else if (action === 'launch-copy') {
    const t = $('#liOut')?.textContent || '';
    if (t) { try { await navigator.clipboard.writeText(t); toast('Copiado', 'Cole aqui na conversa.'); } catch { toast('Erro', 'Selecione o texto e copie à mão.', 'error'); } }
  } else if (action === 'palace-test') {
    actionEl.disabled = true;
    try {
      const { steps } = await api('/api/admin/casino/palace-test', { method: 'POST', body: {} });
      $('#palaceTest').innerHTML = `<div class="table-wrap"><table><tbody>${steps.map((x) => `<tr><td>${x.ok ? '✅' : '❌'} ${esc(x.name)}</td><td>${esc(x.detail || '')}</td></tr>`).join('')}</tbody></table></div>`;
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
  } else if (action === 'sb-load') {
    actionEl.disabled = true;
    try {
      const { books } = await api('/api/admin/casino/sportsbooks');
      const rows = books.map((b) => `<tr><td><strong>${esc(b.name)}</strong><br><small class="muted">${esc(b.provider)}</small></td>
        <td>${b.id ? `<span class="pill won">no catálogo${b.premium ? ' · Premium' : ''}</span>` : '<span class="pill lost">não encontrado</span>'}</td>
        <td class="num">${b.id ? `<button class="ghost-btn btn-sm" data-action="sb-open" data-id="${b.id}" data-name="${esc(b.name)}">Abrir (admin)</button>` : ''}</td></tr>`).join('');
      $('#sbList').innerHTML = `<div class="table-wrap"><table><thead><tr><th>Jogo</th><th>Estado</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
  } else if (action === 'sb-search') {
    const q = ($('#sbSearch')?.value || '').trim();
    if (q.length < 2) return toast('Procurar', 'Escreve pelo menos 2 letras.', 'error');
    actionEl.disabled = true;
    try {
      const { total, matches } = await api(`/api/admin/casino/search?q=${encodeURIComponent(q)}`);
      const rows = matches.map((b) => `<tr><td><strong>${esc(b.name)}</strong><br><small class="muted">${esc(b.provider)} · ${esc(b.type || '')}${b.premium ? ' · Premium' : ''}</small></td>
        <td><code>${b.id}</code></td>
        <td class="num"><button class="ghost-btn btn-sm" data-action="sb-open" data-id="${b.id}" data-name="${esc(b.name)}">Abrir (admin)</button></td></tr>`).join('');
      $('#sbSearchOut').innerHTML = matches.length
        ? `<p class="muted">${matches.length} resultado(s) · catálogo tem ${total} jogos.</p><div class="table-wrap"><table><thead><tr><th>Jogo</th><th>ID</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`
        : `<div class="notice">Nenhum jogo no catálogo com "${esc(q)}" (catálogo tem ${total} jogos). Se nem assim aparece, estes sportsbooks não vêm no feed de jogos da Big Bang — são um produto à parte e abrem por outra via (API/endpoint diferente).</div>`;
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
  } else if (action === 'sb-open') {
    const tab = window.open('about:blank', '_blank');
    actionEl.disabled = true;
    try {
      const r = await api('/api/admin/casino/sportsbook-launch', { method: 'POST', body: { gameId: Number(actionEl.dataset.id) } });
      if (!r.url) throw new Error('A Big Bang não devolveu o endereço do jogo.');
      if (tab) tab.location = r.url; else window.location.assign(r.url);
      toast('Aberto', `${actionEl.dataset.name} abriu numa aba nova.`);
    } catch (err) { tab?.close(); toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
  } else if (action === 'tg-auto') {
    try {
      await api('/api/admin/telegram/auto', { method: 'POST', body: { on: actionEl.checked } });
      toast(actionEl.checked ? 'Publicação automática ligada' : 'Publicação automática desligada');
    } catch (err) { toast('Erro', err.message, 'error'); }
    loadTab();
  } else if (action === 'tg-ticket') {
    actionEl.disabled = true;
    try {
      const r = await api('/api/admin/telegram/tickets/post', { method: 'POST', body: {} });
      if (r.action === 'posted') toast(r.status === 'sent' ? 'Bilhete publicado' : 'Falhou', r.error || '', r.status === 'sent' ? undefined : 'error');
      else toast('Nada publicado', TG_TICKET_REASON[r.reason] || TG_REASON[r.reason] || r.reason);
    } catch (err) { toast('Erro', err.message, 'error'); }
    loadTab();
  } else if (action === 'tg-promote') {
    actionEl.disabled = true;
    try {
      const r = await api('/api/admin/telegram/promote', { method: 'POST', body: {} });
      if (r.action === 'posted') toast(r.status === 'sent' ? 'Jogo publicado' : 'Falhou', r.error || '', r.status === 'sent' ? undefined : 'error');
      else toast('Nada publicado', TG_REASON[r.reason] || r.reason);
    } catch (err) { toast('Erro', err.message, 'error'); }
    loadTab();
  } else if (action === 'novo-import') {
    const dry = actionEl.dataset.dry === '1';
    if (!dry && !confirm('Importar agora os jogadores do Bet62Novo? Ponha o Bet62Novo em manutenção antes (sem novos depósitos nem apostas).')) return;
    actionEl.disabled = true;
    actionEl.textContent = dry ? 'A simular…' : 'A importar…';
    try {
      novoReport = (await api('/api/admin/import-novo', { method: 'POST', body: { dryRun: dry } })).report;
      toast(dry ? 'Simulação concluída' : 'Importação concluída', `${novoReport.imported} jogador(es)`);
    } catch (err) { toast('Erro', err.message, 'error'); }
    loadTab();
  } else if (action === 'bets-filter') {
    state.betsFilter = actionEl.dataset.filter;
    loadTab();
  } else if (action === 'bet-settle') {
    const card = actionEl.closest('.bet-card');
    const legs = Object.fromEntries([...card.querySelectorAll('.leg-pick')].filter((s) => s.value).map((s) => [s.dataset.leg, s.value]));
    await settleTicket(actionEl.dataset.id, legs, `Liquidar o bilhete #${actionEl.dataset.id} com os resultados escolhidos? O pagamento é feito de imediato.`);
  } else if (action === 'bet-settle-all') {
    const card = actionEl.closest('.bet-card');
    const r = actionEl.dataset.result;
    const legs = Object.fromEntries([...card.querySelectorAll('.leg-pick')].map((s) => [s.dataset.leg, r]));
    const what = { won: 'GANHO (todas as seleções em aberto ganhas, o prémio é pago)', lost: 'PERDIDO', void: 'ANULADO (a aposta é devolvida)' }[r];
    await settleTicket(actionEl.dataset.id, legs, `Marcar o bilhete #${actionEl.dataset.id} como ${what}?`);
  } else if (action === 'bet-reopen') {
    const id = actionEl.dataset.id;
    if (!confirm(`Reabrir o bilhete #${id}?\n\nVolta a "em aberto" (sem ganho/perdido) e o prémio pago é revertido. Serve para corrigir uma liquidação errada.`)) return;
    const note = prompt('Motivo (opcional, fica registado):', '');
    if (note === null) return;
    actionEl.disabled = true;
    try {
      const r = await api(`/api/admin/bets/${id}/reopen`, { method: 'POST', body: { note } });
      toast(`Bilhete #${id}`, r.reversed ? `Reaberto · revertido ${money(r.reversed / 100)}` : 'Reaberto (em aberto).');
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
  } else if (action === 'purge-junk') {
    const n = actionEl.dataset.n;
    if (!confirm(`Apagar ${n} conta(s) de teste sem atividade?\n\nSão contas vazias (saldo €0, sem depósitos/apostas) com email reservado ou nome "Test User". Nenhum cliente real é afetado.`)) return;
    actionEl.disabled = true;
    try {
      const r = await api('/api/admin/users/purge-junk', { method: 'POST', body: {} });
      toast('Limpeza concluída', `${r.deleted} conta(s) de teste apagada(s).`);
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); actionEl.disabled = false; }
  } else if (action === 'casino-reset-test') {
    if (!confirm('Repor o teste da Raspadinha e do Giro da sorte na tua conta?\n\nLimpa o resultado desta semana e as Free Spins/Free Bets geradas pelos testes, para poderes jogar outra vez.')) return;
    actionEl.disabled = true;
    try {
      const r = await api('/api/admin/casino-rewards/reset-test', { method: 'POST', body: {} });
      toast('Teste reposto', `Podes jogar de novo (removidas: ${r.spinsRemoved} Free Spins, ${r.freebetsCancelled} Free Bets, ${r.rewardsCleared} recompensas).`);
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); }
    actionEl.disabled = false;
  } else if (action === 'rv-check') {
    actionEl.disabled = true;
    const r = await api('/api/admin/revolut/check', { method: 'POST', body: {} }).catch((err) => ({ ok: false, error: err.message }));
    const box = document.getElementById('rvCheck');
    if (box) {
      box.innerHTML = r.ok
        ? `<span class="pill won">Ligação OK</span> A Revolut aceitou as credenciais.${r.accounts?.length ? `<br><small class="muted">Contas (copie o ID da conta EUR de onde saem os levantamentos para REVOLUT_PAYOUT_ACCOUNT_ID):</small><ul class="rv-diag">${r.accounts.map((a) => `<li>${a.selected ? '✅ ' : ''}<b>${esc(a.currency)}</b> ${esc(a.name)} ${a.balance !== undefined ? `· saldo ${esc(String(a.balance))}` : ''}<br><code>${esc(a.id)}</code></li>`).join('')}</ul>` : ''}`
        : `<span class="pill lost">Recusada</span> ${esc(r.error || '')}${r.diagnostics?.lastAuthError?.body ? `<br><small>Resposta da Revolut: <code>${esc(r.diagnostics.lastAuthError.body)}</code> · iss enviado: <b>${esc(r.diagnostics.lastAuthError.sentAs?.iss || '')}</b></small>` : ''}`;
    }
    actionEl.disabled = false;
  } else if (action === 'rm-applepay') {
    actionEl.disabled = true;
    const box = document.getElementById('rmCheck');
    try {
      const r = await api('/api/admin/revolut-merchant/apple-pay', { method: 'POST', body: {} });
      if (box) box.innerHTML = `<span class="pill won">Apple Pay ativado</span> Domínio ${esc(r.domain)} registado na Revolut.`;
    } catch (err) { if (box) box.innerHTML = `<span class="pill lost">Falhou</span> ${esc(err.message)}`; }
    actionEl.disabled = false;
  } else if (action === 'rm-check' || action === 'rm-webhook') {
    if (action === 'rm-webhook' && !confirm('Registar o webhook dos pagamentos (cartão / Apple Pay / Google Pay) na Revolut? O segredo aparece uma só vez: copie-o logo para o Railway.')) return;
    actionEl.disabled = true;
    const box = document.getElementById('rmCheck');
    try {
      if (action === 'rm-check') {
        const r = await api('/api/admin/revolut-merchant/check', { method: 'POST', body: {} });
        if (box) box.innerHTML = r.ok ? '<span class="pill won">Chave OK</span> A Revolut aceitou a chave secreta.' : `<span class="pill lost">Recusada</span> ${esc(r.error || '')}`;
      } else {
        const r = await api('/api/admin/revolut-merchant/webhook', { method: 'POST', body: {} });
        if (box) box.innerHTML = `<span class="pill won">Webhook registado</span> ${esc(r.url)}<br>${r.signingSecret ? `<small>Copie agora para <b>REVOLUT_MERCHANT_WEBHOOK_SECRET</b> no Railway (não volta a aparecer):</small><br><code>${esc(r.signingSecret)}</code>` : 'A Revolut não devolveu o segredo: veja-o no painel Merchant da Revolut.'}`;
      }
    } catch (err) { if (box) box.innerHTML = `<span class="pill lost">Falhou</span> ${esc(err.message)}`; }
    actionEl.disabled = false;
  } else if (action === 'rv-webhook') {
    if (!confirm('Registar o webhook dos levantamentos na Revolut? O segredo aparece uma só vez: copie-o logo para o Railway.')) return;
    actionEl.disabled = true;
    const box = document.getElementById('rvCheck');
    try {
      const r = await api('/api/admin/revolut/webhook', { method: 'POST', body: {} });
      if (box) box.innerHTML = `<span class="pill won">Webhook registado</span> ${esc(r.url)}<br>${r.signingSecret ? `<small>Copie agora para <b>REVOLUT_WEBHOOK_SIGNING_SECRET</b> no Railway (não volta a aparecer):</small><br><code>${esc(r.signingSecret)}</code>` : 'A Revolut não devolveu o segredo: veja-o em Revolut Business → APIs → Webhooks.'}`;
    } catch (err) { if (box) box.innerHTML = `<span class="pill lost">Falhou</span> ${esc(err.message)}`; }
    actionEl.disabled = false;
  } else if (['wd-approve', 'wd-reject', 'wd-manual', 'wd-pay'].includes(action)) {
    const verb = { 'wd-approve': 'approve', 'wd-manual': 'approve', 'wd-reject': 'reject', 'wd-pay': 'pay' }[action];
    const ask = {
      'wd-approve': state.revolutOn ? 'Aprovar e enviar o pagamento pela Revolut para o IBAN do jogador?' : 'Aprovar este levantamento (confirmando que a transferência foi feita)?',
      'wd-manual': 'Aprovar sem a Revolut (confirmando que a transferência foi feita à mão)?',
      'wd-reject': 'Rejeitar e devolver o valor ao jogador?',
      'wd-pay': 'Enviar agora este levantamento pela Revolut?',
    }[action];
    if (!confirm(ask)) return;
    try {
      const r = await api(`/api/admin/withdrawals/${actionEl.dataset.id}/${verb}`, { method: 'POST', body: action === 'wd-manual' ? { manual: true } : {} });
      toast(verb === 'reject' ? 'Levantamento rejeitado' : r.payout === 'paid' ? 'Pago pela Revolut' : r.payout ? 'Enviado para a Revolut' : 'Levantamento aprovado');
      loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); loadTab(); }
  }
});

// Free-spins games: searched by name in the casino catalogue.
let fsSearchTimer = null;
document.addEventListener('change', async (e) => {
  if (e.target.dataset?.lg !== undefined) { if (e.target.checked) lgBlocked.delete(e.target.dataset.lg); else lgBlocked.add(e.target.dataset.lg); lgCountText(); return; }
  if (e.target.id === 'tsCourtSport') { tsCourtSport = e.target.value || 'tennis'; if (tsCourtId) buildTsCourt(); return; }
  if (skinEd && e.target.closest?.('.skin-ed')) { skinChange(e.target); return; }
  if (banEd && e.target.closest?.('.ban-ed')) { banChange(e.target); return; }
  if (colEd && e.target.id === 'colProv') { colProvider(e.target.value); return; }
  if (spotEd && e.target.closest?.('.spot-ed')) { spotChange(e.target); return; }
  if (['csFit', 'csCols', 'csSharp'].includes(e.target.id)) { cardPreview(); return; }
  if (e.target.dataset?.action === 'casino-skins') {
    try {
      const r = await api('/api/admin/casino/skins', { method: 'POST', body: { mode: e.target.value } });
      toast('Película', { off: 'Desligada', admin: 'Só para administradores', all: 'Ligada para todos' }[r.mode]);
    } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  // Markets on the site: show / hide one.
  if (e.target.dataset?.action === 'aff-model') {
    const select = e.target;
    const reason = prompt('Motivo da alteração do modelo de comissão deste afiliado (fica na auditoria):');
    if (!reason?.trim()) { loadTab(); return; }
    try {
      await api(`/api/admin/affiliates/${select.dataset.id}/model`, { method: 'POST', body: { model: select.value, reason } });
      toast('Feito', 'Modelo do afiliado atualizado.');
    } catch (err) { toast('Erro', err.message, 'error'); }
    loadTab();
    return;
  }
  if (e.target.dataset?.mvKey) {
    const { mvSport: sport, mvKey: key } = e.target.dataset;
    const hidden = !e.target.checked;
    try {
      await api('/api/admin/market-visibility', { method: 'POST', body: { sport, key, hidden } });
      const m = lastVisibility?.[sport]?.find((x) => x.key === key);
      if (m) m.hidden = hidden;
      $('#adminMain').innerHTML = marketCatalog({ catalog: lastCatalog, running: false });
      toast('Mercados', hidden ? 'Mercado escondido no site.' : 'Mercado visível no site.');
    } catch (err) { e.target.checked = !e.target.checked; toast('Erro', err.message, 'error'); }
    return;
  }
  // Market catalogue: show (and consult) one sport only.
  if (e.target.id === 'catSport') {
    catalogSport = e.target.value;
    $('#adminMain').innerHTML = marketCatalog({ catalog: lastCatalog, running: false });
    return;
  }
  const cp = e.target.dataset?.cp;
  if (!cp) return;
  const form = e.target.form;
  if (cp === 'tpl' && CP_TEMPLATES[e.target.value]) {
    const [subject, body, cta] = CP_TEMPLATES[e.target.value];
    form.subject.value = subject; form.body.value = body; form.ctaText.value = cta;
  }
  campaignCount();
});

document.addEventListener('input', (e) => {
  if (e.target.dataset?.bs) { const o = document.getElementById(`bsOut-${e.target.dataset.bs}`); if (o) o.textContent = `${e.target.value}%`; return; }
  if (e.target.dataset?.cc) { applyCourtCropVars(e.target.dataset.sport); return; }
  if (banEd && (e.target.id === 'banPch' || e.target.id === 'banFocal')) { banChange(e.target); return; }
  if (e.target.id === 'lgSearch') {
    const q = e.target.value.trim().toLowerCase();
    $$('#lgList .lg-row').forEach((r) => { r.style.display = !q || r.dataset.name.includes(q) ? '' : 'none'; });
    $$('#lgList .lg-group').forEach((g) => { g.style.display = [...g.querySelectorAll('.lg-row')].some((r) => r.style.display !== 'none') ? '' : 'none'; });
    return;
  }
  if (['csHeight', 'csWidth', 'csRing', 'csBright', 'csContrast', 'csSat'].includes(e.target.id)) { cardPreview(); artPreview(); return; }
  if (e.target.id === 'csZy' || e.target.id === 'csOy') { artPreview(); return; }
  if (e.target.id === 'csGameSearch') {
    clearTimeout(fsSearchTimer);
    const q = e.target.value.trim();
    fsSearchTimer = setTimeout(async () => {
      const box = $('#csGameResults');
      if (!box) return;
      if (q.length < 2) { box.innerHTML = ''; return; }
      try {
        const r = await api(`/api/casino/games?limit=8&q=${encodeURIComponent(q)}`);
        const list = r.games.filter((g) => g.image);
        box.innerHTML = list.length ? list.map((g) => `<button type="button" class="fs-result" data-action="cs-game-pick" data-image="${esc(g.image)}" data-name="${esc(g.name)}">${esc(g.name)} <small class="muted">${esc(g.provider)}</small></button>`).join('')
          : '<small class="muted">Nenhum jogo com imagem encontrado.</small>';
      } catch (err) { box.innerHTML = `<small class="muted">${esc(err.message)}</small>`; }
    }, 250);
    return;
  }
  if (e.target.id === 'banGameSearch') {
    clearTimeout(fsSearchTimer);
    const q = e.target.value.trim();
    fsSearchTimer = setTimeout(async () => {
      const box = $('#banGameResults');
      if (!box) return;
      if (q.length < 2) { box.innerHTML = ''; return; }
      try {
        const r = await api(`/api/casino/games?limit=8&q=${encodeURIComponent(q)}`);
        box.innerHTML = r.games.length ? r.games.map((g) => `<button type="button" class="fs-result" data-action="ban-game-pick" data-id="${g.id}" data-name="${esc(g.name)}">${esc(g.name)} <small class="muted">${esc(g.provider)}</small></button>`).join('')
          : '<small class="muted">Nenhum jogo encontrado.</small>';
      } catch (err) { box.innerHTML = `<small class="muted">${esc(err.message)}</small>`; }
    }, 250);
    return;
  }
  if (skinEd && e.target.closest?.('.skin-ed')) { skinInput(e.target); return; }
  if (banEd && e.target.closest?.('.ban-ed')) { banPreview(); return; }
  if (colEd && e.target.id === 'colSearch') { colSearch(e.target.value.trim()); return; }
  if (spotEd && e.target.id === 'spotSearch') { spotSearch(e.target.value.trim()); return; }
  if (spotEd && e.target.closest?.('.spot-ed')) { spotPreview(); return; }
  if (e.target.form?.id === 'cpForm' && e.target.name === 'body') { campaignCount(); return; }
  const modal = e.target.id === 'amGameSearch';
  if (e.target.id !== 'fsGameSearch' && !modal) return;
  clearTimeout(fsSearchTimer);
  const q = e.target.value.trim();
  fsSearchTimer = setTimeout(async () => {
    const box = $(modal ? '#amGameResults' : '#fsGameResults');
    if (!box) return;
    if (q.length < 2) { box.innerHTML = ''; return; }
    try {
      const r = await api(`/api/casino/games?limit=8&q=${encodeURIComponent(q)}`);
      box.innerHTML = r.games.length ? r.games.map((g) => `<button type="button" class="fs-result" data-action="${modal ? 'am-game-add' : 'fs-game-add'}" data-id="${g.id}" data-name="${esc(g.name)}">${esc(g.name)} <small class="muted">${esc(g.provider)}${g.type === 'live' ? ' · ao vivo' : ''}</small></button>`).join('')
        : '<small class="muted">Nenhum jogo encontrado.</small>';
    } catch (err) { box.innerHTML = `<small class="muted">${esc(err.message)}</small>`; }
  }, 250);
});

window.addEventListener('hashchange', () => { if (state.user && location.hash.slice(1) !== state.tab) go(location.hash.slice(1)); });

async function init() {
  const [me, config] = await Promise.all([api('/api/me').catch(() => ({ user: null })), api('/api/config').catch(() => null)]);
  state.config = config;
  // An operations login has its own panel.
  if (me.user?.staff === 'ops') { location.replace('/operacao'); return; }
  state.user = me.user?.role === 'admin' ? me.user : null;
  state.tab = TABS.some((t) => t.id === location.hash.slice(1)) ? location.hash.slice(1) : 'painel';
  render();
}
init();

// ---------- películas: covers over parts of casino games ----------
// A cover is made from two screenshots of the same game on the same device: ours (the reference,
// with the parts to hide) and a clean one (e.g. at Betclic). The clean one is laid over ours and
// lined up (drag, size; "diferença" makes the match obvious: aligned = black), then the zone to hide
// is marked. The cover is that zone of the clean picture, at its own resolution.

const SIDE_LABEL = { land: 'Computador (deitado)', port: 'Telemóvel (em pé)' };
let skinEd = null;

function adminSkins(d) {
  const mode = d.mode || 'off';
  const cards = d.skins.map((s) => `<div class="skin-card">
      <div class="skin-thumb"><img src="${esc(s.img)}" alt=""></div>
      <div class="grow"><strong>${esc(s.name)}</strong>${s.fs ? ' <span class="pill won">Free Spins</span>' : ''}<small class="muted">${esc(SIDE_LABEL[s.side])} · ${esc(s.code)}</small>
        <small class="muted">Proporção ${s.ratio.toFixed(3)} · zona ${s.box.map((v) => `${v.toFixed(1)}%`).join(' ')} · ${s.touch ? `aparece ${s.after} s depois de o jogo começar${s.delay ? ` (ou aos ${s.delay} s)` : ''}` : `aparece ${s.delay} s depois de carregar`}</small></div>
      <label class="adm-switch"><input type="checkbox" data-action="skin-enabled" data-id="${s.id}"${s.enabled ? ' checked' : ''}> Ativa</label>
      <button class="ghost-btn btn-sm" data-action="skin-edit" data-id="${s.id}">Editar</button>
      <button class="danger-btn btn-sm" data-action="skin-delete" data-id="${s.id}" data-name="${esc(s.name)}">Apagar</button>
    </div>`).join('');
  return `<div class="panel"><h3>Películas</h3>
      <p class="muted">Tapam partes de um jogo (por exemplo "Comprar Rodadas Grátis") com a arte original do próprio jogo.
        O jogo abre sempre no formato da captura usada, para a película cair no sítio certo.</p>
      <div class="form-actions"><label class="field adm-inline">Mostrar películas <select data-action="casino-skins">
        ${[['off', 'Desligadas'], ['admin', 'Só administradores (teste)'], ['all', 'Ligadas para todos']].map(([v, t]) => `<option value="${v}"${mode === v ? ' selected' : ''}>${t}</option>`).join('')}
      </select></label>
      <button class="primary-btn btn-sm" data-action="skin-new">+ Nova película</button></div>
      <div class="skin-list">${cards || '<p class="muted">Ainda não há películas.</p>'}</div></div>`;
}

// The editor works in "design pixels": the size of the reference screenshot, or of the format chosen
// for the live game (FORMATS). The stage shows them at any size; positions are kept in design pixels.
const FORMATS = { land: { w: 1162, h: 660, label: 'Computador 16:9' }, port: { w: 1206, h: 1884, label: 'Telemóvel em pé' } };

function skinEditorHtml() {
  const e = skinEd;
  return `<div class="form-actions"><button class="ghost-btn btn-sm" data-action="skin-back">‹ Películas</button></div>
    <div class="panel skin-ed"><h3>${e.id ? 'Editar película' : 'Nova película'}</h3>
      <div class="skin-ed-grid">
        <div class="field"><span>1. Jogo</span>
          <div class="fs-search"><input id="skGame" placeholder="Procurar jogo (ex.: Gates of Olympus)…" autocomplete="off" value="${esc(e.name || '')}">
          <div class="fs-results" id="skGameResults"></div></div>
          <small class="muted" id="skGameCode">${e.code ? `Código: ${esc(e.code)}` : 'Escolha o jogo na lista.'}</small>
          <label class="field adm-inline">ou por fornecedor <select id="skProv"><option value="">Escolher fornecedor…</option></select></label></div>
        <label class="field"><span>2. Onde</span><select id="skSide">
          ${Object.entries(SIDE_LABEL).map(([v, t]) => `<option value="${v}"${e.side === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <div class="field"><span>3. O jogo</span>
          <button type="button" class="primary-btn btn-sm" data-action="skin-open-game">▶ Abrir o jogo aqui</button>
          <small class="muted">Ou carregue uma captura do nosso site: <input type="file" id="skRef" accept="image/*"></small></div>
        <label class="field"><span>4. Captura limpa (ex.: Betclic)</span><input type="file" id="skClean" accept="image/*">
          <small class="muted">O mesmo jogo, no mesmo aparelho e na mesma posição, sem o que quer tapar.</small></label>
      </div>
      <div class="sk-prov-games hidden" id="skProvGames"></div>
      <div class="skin-tools">
        <div class="seg">
          <button type="button" class="${e.tool === 'play' ? 'on' : ''}" data-action="skin-tool" data-tool="play">🎮 Usar o jogo</button>
          <button type="button" class="${e.tool === 'move' ? 'on' : ''}" data-action="skin-tool" data-tool="move">✋ Alinhar captura limpa</button>
          <button type="button" class="${e.tool === 'zone' ? 'on' : ''}" data-action="skin-tool" data-tool="zone">▭ Marcar zona a tapar</button></div>
        <label class="field adm-inline">Transparência <input type="range" id="skOp" min="0" max="100" value="${Math.round(e.op * 100)}"></label>
        <label class="field adm-inline">Tamanho <input type="range" id="skScale" min="-200" max="200" value="0"> <input type="number" id="skScaleN" step="0.0005" value="${e.s.toFixed(4)}" class="sk-num"></label>
        <label class="adm-switch"><input type="checkbox" id="skDiff"${e.diff ? ' checked' : ''}> Diferença (alinhado = preto)</label>
        <label class="adm-switch"><input type="checkbox" id="skPreview"${e.preview ? ' checked' : ''}> Ver resultado</label>
      </div>
      <p class="muted">"Usar o jogo" deixa clicar no jogo (fechar o ecrã de entrada). "Alinhar": arraste a captura limpa até coincidir com o jogo
        (setas do teclado: 1 px; Shift: 10 px). "Marcar zona": arraste sobre o que quer tapar. Para o telemóvel, faça-o com o admin aberto no telemóvel.</p>
      <div class="skin-stage-wrap"><div class="skin-stage" id="skStage" tabindex="0"></div>
        <div class="skin-canvas-empty" id="skEmpty"></div></div>
      <h4>5. Editar a imagem da película</h4>
      <p class="muted">Pintar, carimbo, esfumar, desfocar, borracha, restaurar, copiar/cortar/colar (também Ctrl+V de uma imagem),
        espelhar e ajustes de luz, brilho, contraste, realces, sombras, saturação, temperatura, matiz, desfoque, nitidez e bordas.
        Veja o resultado por cima do jogo com "Ver resultado".</p>
      <div class="form-actions"><button type="button" class="ghost-btn btn-sm" data-action="skin-paint">✏️ ${e.paint ? 'Recomeçar a edição a partir da captura' : 'Editar a imagem'}</button></div>
      <div id="skPaint" class="sk-paint"></div>
      <h4>Quando aparece no site</h4>
      <p class="muted">Antes do jogo, a Pragmatic mostra a barra de carregamento e um ecrã de entrada: a película espera por eles.</p>
      <div class="sk-when">
        <label class="field adm-inline">Aparece <select id="skWhen">
          <option value="touch"${e.touch ? ' selected' : ''}>depois de o jogo começar (1.º toque no jogo)</option>
          <option value="time"${e.touch ? '' : ' selected'}>um tempo fixo depois de o jogo carregar</option></select></label>
        <label class="field adm-inline sk-touch-only${e.touch ? '' : ' hidden'}">Atraso depois do toque <input type="number" id="skAfter" min="0" max="30" step="0.1" value="${e.after}" class="sk-num"> s</label>
        <label class="field adm-inline"><span id="skDelayLabel">${e.touch ? 'Se ninguém tocar, aparece na mesma depois de' : 'Aparece'}</span>
          <input type="number" id="skDelay" min="0" max="60" step="0.5" value="${e.delay}" class="sk-num"> s <small class="muted" id="skDelayHint">${e.touch ? '(0 = logo após a intro, ou quando o jogo carrega)' : 'depois de o jogo carregar (0 = logo após a intro / quando o jogo carrega)'}</small></label>
        <label class="adm-switch" title="Ligado: a película impede clicar no que está por baixo (ex.: comprar rodadas). Desligado: só tapa visualmente e deixa clicar — use se a película estiver a travar o jogo."><input type="checkbox" id="skBlock"${e.block ? ' checked' : ''}> Tapar os cliques (impedir comprar rodadas)</label>
        <label class="adm-switch" title="Ligado: esta película só aparece quando o jogo é aberto pelas Free Spins. O jogo aberto normalmente não a mostra (e vice-versa)."><input type="checkbox" id="skFs"${e.fs ? ' checked' : ''}> Só nas Free Spins</label>
        <button type="button" class="ghost-btn btn-sm" data-action="skin-measure">⏱ Medir: carregue quando o jogo começar</button>
        <small class="muted" id="skMeasure">Abra o jogo aqui: o cronómetro conta desde que o jogo carregou.</small>
      </div>
      <details class="sk-msgs"><summary>Mensagens do jogo (para afinar)</summary><pre id="skMsgs" class="raw-odds">Ainda nenhuma: abra o jogo aqui.</pre></details>
      <div class="form-actions"><label class="adm-switch"><input type="checkbox" id="skEnabled"${e.enabled ? ' checked' : ''}> Ativa</label>
        <button class="primary-btn" data-action="skin-save">Guardar película</button></div>
    </div>`;
}

const loadImg = (src) => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error('Não foi possível abrir a imagem.')); i.src = src; });
const readFile = (file) => new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => fail(new Error('Não foi possível ler o ficheiro.')); r.readAsDataURL(file); });
/** A picture as JPEG (for keeping the screenshots small enough to store). */
function asJpeg(img, quality = 0.9) {
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  c.getContext('2d').drawImage(img, 0, 0);
  return c.toDataURL('image/jpeg', quality);
}
/** Design size: the reference screenshot's, else the format of the side (or of the saved cover). */
function skinSize() {
  const e = skinEd;
  if (e.ref) return { w: e.ref.naturalWidth, h: e.ref.naturalHeight };
  const f = FORMATS[e.side];
  if (e.ratio && Math.abs(e.ratio - f.w / f.h) > 0.002) return { w: Math.round(1000 * e.ratio), h: 1000 };
  return { w: f.w, h: f.h };
}

async function openSkinEditor(skin = null) {
  skinEd?.paint?.destroy();
  skinEd = {
    id: skin?.id || null, code: skin?.code || '', name: skin?.name || '', side: skin?.side || 'land', enabled: skin ? skin.enabled : true,
    ref: null, clean: null, refNew: false, cleanNew: false, x: 0, y: 0, s: 1, zone: null, tool: 'move', op: 0.6, diff: false, preview: false,
    box: skin?.box || null, ratio: skin?.ratio || null, cover: skin?.img || null, gameUrl: null,
    delay: skin?.delay ?? 8, touch: skin ? skin.touch : true, after: skin?.after ?? 0.5, block: skin ? skin.block !== false : true, fs: skin ? !!skin.fs : false, loadedAt: null,
  };
  try {
    if (skin?.ref) skinEd.ref = await loadImg(skin.ref);
    if (skin?.clean) skinEd.clean = await loadImg(skin.clean);
    if (skin?.align) Object.assign(skinEd, { x: skin.align.x, y: skin.align.y, s: skin.align.s });
  } catch (err) { toast('Erro', err.message, 'error'); }
  if (skinEd.box) {
    const { w, h } = skinSize(), [l, t, bw, bh] = skinEd.box;
    skinEd.zone = { x: l * w / 100, y: t * h / 100, w: bw * w / 100, h: bh * h / 100 };
  }
  skinEd.tool = skinEd.zone ? 'zone' : 'move';
  $('#adminMain').innerHTML = skinEditorHtml();
  buildStage();
  loadSkinProviders();
}

/** The stage: the game (live) or our screenshot, the clean picture over it, the zone; all in design px. */
function buildStage() {
  const e = skinEd, st = $('#skStage');
  if (!st) return;
  const { w, h } = skinSize();
  st.style.setProperty('--sr', `${w} / ${h}`);
  st.style.setProperty('--srn', String(w / h));
  const bg = e.gameUrl ? `<iframe class="sk-game" src="${esc(e.gameUrl)}" allow="autoplay; fullscreen" referrerpolicy="origin"></iframe>`
    : e.ref ? `<img class="sk-ref" src="${e.ref.src}" alt="" draggable="false">` : '';
  st.innerHTML = `${bg}${e.clean ? `<img class="sk-clean" src="${e.clean.src}" alt="" draggable="false">` : ''}
    <img class="sk-cover hidden" alt="">
    <div class="sk-zone hidden"></div><div class="sk-touch"></div>`;
  $('#skEmpty').textContent = bg ? '' : 'Abra o jogo (passo 3) ou carregue uma captura do nosso site.';
  st.classList.toggle('hidden', !bg && !e.cover && !e.paintUrl);
  // The stopwatch counts from the moment the game's page loaded.
  $('.sk-game', st)?.addEventListener('load', () => { if (skinEd) skinEd.loadedAt = Date.now(); });
  wireStage();
  updateStage();
}

function updateStage() {
  const e = skinEd, st = $('#skStage');
  if (!e || !st) return;
  const { w, h } = skinSize(), pct = (v, d) => `${(v / d) * 100}%`;
  const clean = $('.sk-clean', st);
  if (clean) {
    const cw = e.clean.naturalWidth * e.s, ch = e.clean.naturalHeight * e.s;
    Object.assign(clean.style, { left: pct(e.x, w), top: pct(e.y, h), width: pct(cw, w), height: pct(ch, h) });
    clean.style.opacity = e.preview && e.paintUrl ? 0 : e.preview || e.diff ? 1 : e.op;
    clean.style.mixBlendMode = e.diff && !e.preview ? 'difference' : 'normal';
    // "Ver resultado": only the zone of the clean picture shows, as the players will see it.
    if (e.preview && e.zone) {
      const l = (e.zone.x - e.x) / cw * 100, t = (e.zone.y - e.y) / ch * 100;
      const r = 100 - (e.zone.x + e.zone.w - e.x) / cw * 100, b = 100 - (e.zone.y + e.zone.h - e.y) / ch * 100;
      clean.style.clipPath = `inset(${t}% ${r}% ${b}% ${l}%)`;
    } else clean.style.clipPath = '';
  }
  // The edited cover (or the saved one when there is nothing else to show), over the zone.
  const cover = $('.sk-cover', st), src = e.paintUrl || (!e.ref && !e.gameUrl && !e.clean ? e.cover : null);
  const showCover = !!(src && e.zone && (e.preview || !e.clean));
  cover.classList.toggle('hidden', !showCover);
  if (showCover) {
    if (cover.getAttribute('src') !== src) cover.src = src;
    Object.assign(cover.style, { left: pct(e.zone.x, w), top: pct(e.zone.y, h), width: pct(e.zone.w, w), height: pct(e.zone.h, h) });
  }
  const z = $('.sk-zone', st);
  z.classList.toggle('hidden', !e.zone || e.preview);
  if (e.zone) Object.assign(z.style, { left: pct(e.zone.x, w), top: pct(e.zone.y, h), width: pct(e.zone.w, w), height: pct(e.zone.h, h) });
  // "Usar o jogo": the clicks go to the game underneath.
  $('.sk-touch', st).style.pointerEvents = e.tool === 'play' ? 'none' : 'auto';
}

function wireStage() {
  const st = $('#skStage'), touch = $('.sk-touch', st);
  let drag = null;
  const at = (ev) => { const r = st.getBoundingClientRect(), { w, h } = skinSize(); return { x: (ev.clientX - r.left) * w / r.width, y: (ev.clientY - r.top) * h / r.height }; };
  touch.addEventListener('pointerdown', (ev) => {
    touch.setPointerCapture(ev.pointerId); st.focus();
    drag = { p: at(ev), x: skinEd.x, y: skinEd.y };
  });
  touch.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    const p = at(ev), e = skinEd, { w, h } = skinSize();
    if (e.tool === 'move' && e.clean) { e.x = drag.x + p.x - drag.p.x; e.y = drag.y + p.y - drag.p.y; }
    else if (e.tool === 'zone') {
      const x0 = Math.max(0, Math.min(drag.p.x, p.x)), y0 = Math.max(0, Math.min(drag.p.y, p.y));
      const x1 = Math.min(w, Math.max(drag.p.x, p.x)), y1 = Math.min(h, Math.max(drag.p.y, p.y));
      e.zone = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }
    updateStage();
  });
  const end = () => { drag = null; if (skinEd?.zone && (skinEd.zone.w < 4 || skinEd.zone.h < 4)) skinEd.zone = null; updateStage(); };
  touch.addEventListener('pointerup', end); touch.addEventListener('pointercancel', end);
  st.addEventListener('keydown', (ev) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
    if (!d || !skinEd?.clean) return;
    ev.preventDefault();
    const k = ev.shiftKey ? 10 : 1;
    skinEd.x += d[0] * k; skinEd.y += d[1] * k; updateStage();
  });
}

/** Changes the size of the clean picture keeping the middle of the stage where it is. */
function setSkinScale(s) {
  const e = skinEd;
  if (!e || !(s > 0)) return;
  const { w, h } = skinSize(), cx = w / 2, cy = h / 2;
  e.x = cx - (cx - e.x) * (s / e.s); e.y = cy - (cy - e.y) * (s / e.s); e.s = s;
  const n = $('#skScaleN'); if (n && document.activeElement !== n) n.value = s.toFixed(4);
  updateStage();
}

/** A new clean picture starts fitted to the width of the stage, centred. */
function fitClean() {
  const e = skinEd;
  if (!e.clean) return;
  const { w, h } = skinSize();
  e.s = w / e.clean.naturalWidth; e.x = 0; e.y = (h - e.clean.naturalHeight * e.s) / 2;
  const n = $('#skScaleN'); if (n) n.value = e.s.toFixed(4);
}

/** The marked zone of the clean picture at the clean picture's own resolution (no soft edges). */
function coverBase() {
  const e = skinEd, z = e.zone;
  const sw = z.w / e.s, sh = z.h / e.s;
  const k = Math.min(1, 1600 / Math.max(sw, sh));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k));
  c.getContext('2d').drawImage(e.clean, (z.x - e.x) / e.s, (z.y - e.y) / e.s, sw, sh, 0, 0, c.width, c.height);
  return c;
}

/** The cover: the marked zone of the clean picture, soft edges. */
function skinCover() {
  const e = skinEd, z = e.zone;
  const c = coverBase(), ctx = c.getContext('2d');
  const img = ctx.getImageData(0, 0, c.width, c.height), f = Math.max(2, Math.round(4 * c.width / z.w));
  for (let y = 0; y < c.height; y += 1) {
    for (let x = 0; x < c.width; x += 1) {
      const a = Math.min(1, (x + 0.5) / f, (c.width - x - 0.5) / f, (y + 0.5) / f, (c.height - y - 0.5) / f);
      if (a < 1) img.data[(y * c.width + x) * 4 + 3] *= a;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

async function saveSkin() {
  const e = skinEd;
  if (!e.code) throw new Error('Escolha o jogo (passo 1).');
  if (!e.zone) throw new Error('Marque a zona a tapar.');
  const { w, h } = skinSize();
  const body = { id: e.id, code: e.code, name: e.name, side: $('#skSide').value, enabled: $('#skEnabled').checked,
    delay: Number($('#skDelay').value) || 0, touch: $('#skWhen').value === 'touch', after: Number($('#skAfter').value) || 0, block: $('#skBlock').checked, fs: $('#skFs').checked,
    ratio: w / h, box: [e.zone.x / w * 100, e.zone.y / h * 100, e.zone.w / w * 100, e.zone.h / h * 100] };
  if (e.paint) {
    body.image = e.paint.output().toDataURL('image/png');
    if (e.clean) body.align = { x: e.x, y: e.y, s: e.s };
    if (e.clean && e.cleanNew) body.cleanImage = asJpeg(e.clean, 0.95);
  } else if (e.clean) {
    body.image = skinCover();
    body.align = { x: e.x, y: e.y, s: e.s };
    if (e.cleanNew) body.cleanImage = asJpeg(e.clean, 0.95);
  } else if (!e.id || !e.cover) throw new Error('Carregue a captura limpa (passo 4).');
  if (e.ref && e.refNew) body.refImage = asJpeg(e.ref);
  const r = await api('/api/admin/skins', { method: 'POST', body });
  return r.skin;
}

async function skinAction(action, el) {
  if (action === 'skin-new') { openSkinEditor(); return; }
  if (action === 'skin-back') { skinEd?.paint?.destroy(); loadTab(); return; }
  if (action === 'skin-edit') {
    try { const d = await api('/api/admin/skins'); openSkinEditor(d.skins.find((s) => s.id === Number(el.dataset.id))); } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'skin-enabled') {
    try { await api(`/api/admin/skins/${el.dataset.id}/enabled`, { method: 'POST', body: { on: el.checked } }); toast(el.checked ? 'Película ativa' : 'Película desligada'); } catch (err) { el.checked = !el.checked; toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'skin-delete') {
    if (!confirm(`Apagar a película de ${el.dataset.name}?`)) return;
    try { await api(`/api/admin/skins/${el.dataset.id}/delete`, { method: 'POST', body: {} }); toast('Película apagada'); loadTab(); } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (!skinEd) return;
  if (action === 'skin-tool') {
    skinEd.tool = el.dataset.tool;
    document.querySelectorAll('.skin-ed .seg button').forEach((b) => b.classList.toggle('on', b === el));
    updateStage();
    return;
  }
  if (action === 'skin-pick') {
    skinEd.code = el.dataset.code; skinEd.name = el.dataset.name;
    $('#skGame').value = el.dataset.name; $('#skGameResults').innerHTML = ''; $('#skGameCode').textContent = `Código: ${el.dataset.code}`;
    document.querySelectorAll('.sk-game-card').forEach((c) => c.classList.toggle('on', c.dataset.code === el.dataset.code));
    if (el.classList.contains('sk-game-card')) toast(el.dataset.name, 'Escolhido. Agora: "Abrir o jogo aqui" (passo 3).');
    return;
  }
  if (action === 'skin-open-game') {
    if (!skinEd.code) { toast('Jogo', 'Escolha primeiro o jogo (passo 1).', 'error'); return; }
    el.disabled = true;
    try {
      const r = await api('/api/admin/skins/launch', { method: 'POST', body: { code: skinEd.code } });
      // The live game takes the stage: the format of the side chosen (our screenshot is put aside).
      skinEd.gameUrl = r.url; skinEd.ref = null; skinEd.refNew = false; skinEd.ratio = null; skinEd.tool = 'play';
      document.querySelectorAll('.skin-ed .seg button').forEach((b) => b.classList.toggle('on', b.dataset.tool === 'play'));
      buildStage();
      toast('Jogo aberto', 'Feche o ecrã de entrada do jogo em "Usar o jogo" e depois alinhe e marque a zona.');
    } catch (err) { toast('Erro', err.message, 'error'); }
    el.disabled = false;
    return;
  }
  if (action === 'skin-paint') {
    const e = skinEd;
    if (!e.zone) { toast('Editar', 'Marque primeiro a zona a tapar.', 'error'); return; }
    if (e.paint && !confirm('Recomeçar a edição a partir da captura? Perde o que pintou.')) return;
    let base = null;
    try {
      if (e.clean) base = coverBase();
      else if (e.cover) {
        const img = await loadImg(e.cover);
        base = document.createElement('canvas'); base.width = img.naturalWidth; base.height = img.naturalHeight;
        base.getContext('2d').drawImage(img, 0, 0);
      }
    } catch (err) { toast('Erro', err.message, 'error'); return; }
    if (!base) { toast('Editar', 'Carregue a captura limpa (passo 4).', 'error'); return; }
    e.paint?.destroy();
    const host = $('#skPaint');
    e.paint = createPaint(host, base, { onChange: () => { if (skinEd?.paint) { skinEd.paintUrl = skinEd.paint.output().toDataURL('image/png'); updateStage(); } } });
    e.paintUrl = e.paint.output().toDataURL('image/png');
    e.preview = true; $('#skPreview').checked = true;
    el.textContent = '✏️ Recomeçar a edição a partir da captura';
    updateStage();
    host.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  if (action === 'skin-prov-more') { showProviderGames($('#skProv').value, true); return; }
  if (action === 'skin-measure') {
    if (!skinEd.loadedAt) { toast('Cronómetro', 'Abra primeiro o jogo aqui (passo 3).', 'error'); return; }
    const secs = Math.round((Date.now() - skinEd.loadedAt) / 100) / 10;
    // A fixed time: what was measured plus a little margin (slower phones and connections).
    const pick = Math.ceil((secs + 1.5) * 2) / 2;
    if ($('#skWhen').value === 'time') $('#skDelay').value = pick;
    $('#skMeasure').textContent = `O jogo começou ${secs} s depois de carregar${$('#skWhen').value === 'time' ? ` → tempo fixo ${pick} s (com margem)` : ''}.`;
    return;
  }
  if (action === 'skin-save') {
    el.disabled = true;
    try { await saveSkin(); toast('Película guardada'); loadTab(); } catch (err) { toast('Erro', err.message, 'error'); el.disabled = false; }
  }
}

let skGameTimer = null;
function skinInput(t) {
  const e = skinEd;
  if (t.id === 'skOp') { e.op = Number(t.value) / 100; updateStage(); }
  else if (t.id === 'skScale') { e.sBase ??= e.s; setSkinScale(e.sBase * 2 ** (Number(t.value) / 200)); }
  else if (t.id === 'skScaleN') { const v = Number(t.value); if (v > 0) setSkinScale(v); }
  else if (t.id === 'skGame') {
    clearTimeout(skGameTimer);
    const q = t.value.trim();
    skGameTimer = setTimeout(async () => {
      const box = $('#skGameResults');
      if (!box) return;
      if (q.length < 2) { box.innerHTML = ''; return; }
      try {
        const r = await api(`/api/casino/games?limit=8&q=${encodeURIComponent(q)}`);
        const list = r.games.filter((g) => g.code);
        box.innerHTML = list.length ? list.map((g) => `<button type="button" class="fs-result" data-action="skin-pick" data-code="${esc(g.code)}" data-name="${esc(g.name)}">${esc(g.name)} <small class="muted">${esc(g.provider)} · ${esc(g.code)}</small></button>`).join('')
          : '<small class="muted">Nenhum jogo encontrado.</small>';
      } catch (err) { box.innerHTML = `<small class="muted">${esc(err.message)}</small>`; }
      // The game's code can also be typed as it is (e.g. vs20olympgate).
      if (/^[\w-]{3,80}$/.test(q)) box.insertAdjacentHTML('beforeend', `<button type="button" class="fs-result" data-action="skin-pick" data-code="${esc(q)}" data-name="${esc(q)}">Usar «${esc(q)}» como código do jogo</button>`);
    }, 250);
  }
}

async function skinChange(t) {
  const e = skinEd;
  if (t.id === 'skScale') { e.sBase = null; t.value = 0; return; }
  if (t.id === 'skDiff') { e.diff = t.checked; updateStage(); return; }
  if (t.id === 'skPreview') { e.preview = t.checked; updateStage(); return; }
  if (t.id === 'skProv') { showProviderGames(t.value); return; }
  if (t.id === 'skWhen') {
    const touch = t.value === 'touch';
    document.querySelectorAll('.sk-touch-only').forEach((n) => n.classList.toggle('hidden', !touch));
    $('#skDelayLabel').textContent = touch ? 'Se ninguém tocar, aparece na mesma depois de' : 'Aparece';
    $('#skDelayHint').textContent = touch ? '(0 = logo após a intro, ou quando o jogo carrega)' : 'depois de o jogo carregar (0 = logo após a intro / quando o jogo carrega)';
    return;
  }
  if (t.id === 'skSide') {
    e.side = t.value;
    if (!e.ref) { e.ratio = null; e.zone = null; fitClean(); buildStage(); }
    return;
  }
  if ((t.id === 'skRef' || t.id === 'skClean') && t.files?.[0]) {
    try {
      const img = await loadImg(await readFile(t.files[0]));
      if (t.id === 'skRef') {
        e.ref = img; e.refNew = true; e.zone = null; e.cover = null; e.gameUrl = null;
        e.side = img.naturalWidth > img.naturalHeight ? 'land' : 'port';
        $('#skSide').value = e.side;
        if (e.clean) fitClean();
      } else { e.clean = img; e.cleanNew = true; fitClean(); if (e.tool === 'play') e.tool = 'move'; }
      document.querySelectorAll('.skin-ed .seg button').forEach((b) => b.classList.toggle('on', b.dataset.tool === e.tool));
      buildStage();
    } catch (err) { toast('Erro', err.message, 'error'); }
  }
}

// What the game says to the page around it (postMessage): shown in the editor, to find a "ready" signal.
window.addEventListener('message', (ev) => {
  const f = $('#skStage iframe'), out = $('#skMsgs');
  if (!f || !out || ev.source !== f.contentWindow) return;
  let text = '';
  try { text = typeof ev.data === 'string' ? ev.data : JSON.stringify(ev.data); } catch { text = String(ev.data); }
  if (out.dataset.n === undefined) { out.textContent = ''; out.dataset.n = '0'; }
  out.dataset.n = String(Number(out.dataset.n) + 1);
  out.textContent = `${new Date().toLocaleTimeString('pt-PT')}  ${String(text).slice(0, 300)}\n${out.textContent}`.slice(0, 6000);
});

// ---------- películas: all the games of one provider, to pick from ----------
async function loadSkinProviders() {
  try {
    const [cat, mine] = await Promise.all([api('/api/casino/games?limit=1'), api('/api/admin/skins')]);
    if (!skinEd) return;
    skinEd.withSkin = new Set(mine.skins.map((s) => s.code));
    const sel = $('#skProv');
    if (!sel) return;
    const provs = [...(cat.providers || [])].sort((a, b) => String(a.name).localeCompare(String(b.name), 'pt'));
    sel.insertAdjacentHTML('beforeend', provs.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}${p.count ? ` (${p.count})` : ''}</option>`).join(''));
    const prag = provs.find((p) => /pragmatic/i.test(p.name));
    if (prag && !skinEd.code) { sel.value = prag.id; showProviderGames(prag.id); }
  } catch (err) { toast('Erro', err.message, 'error'); }
}

async function showProviderGames(provider, more = false) {
  const box = $('#skProvGames');
  if (!box || !skinEd) return;
  if (!provider) { box.classList.add('hidden'); box.innerHTML = ''; return; }
  const offset = more ? skinEd.provOffset || 0 : 0;
  if (!more) box.innerHTML = '<p class="muted">A carregar os jogos…</p>';
  box.classList.remove('hidden');
  try {
    const r = await api(`/api/casino/games?limit=60&offset=${offset}&provider=${encodeURIComponent(provider)}`);
    const list = r.games.filter((g) => g.code);
    const cards = list.map((g) => `<button type="button" class="sk-game-card${g.code === skinEd.code ? ' on' : ''}" data-action="skin-pick" data-code="${esc(g.code)}" data-name="${esc(g.name)}">
        <span class="sk-game-img">${g.image ? `<img src="${esc(g.image)}" alt="" loading="lazy">` : '🎰'}</span>
        <span class="sk-game-name">${esc(g.name)}</span>${skinEd.withSkin?.has(g.code) ? '<b class="sk-has">Película ✓</b>' : ''}</button>`).join('');
    skinEd.provOffset = offset + r.games.length;
    const grid = more ? $('.sk-game-grid', box) : null;
    if (grid) grid.insertAdjacentHTML('beforeend', cards);
    else box.innerHTML = `<div class="sk-prov-head"><strong>${r.total} jogos</strong> <small class="muted">Toque num jogo para o escolher.</small></div><div class="sk-game-grid">${cards}</div>`;
    $('.sk-prov-more', box)?.remove();
    if (skinEd.provOffset < r.total) box.insertAdjacentHTML('beforeend', `<button type="button" class="ghost-btn btn-sm sk-prov-more" data-action="skin-prov-more">Mostrar mais (${r.total - skinEd.provOffset})</button>`);
  } catch (err) { box.innerHTML = `<p class="muted">${esc(err.message)}</p>`; }
}

// ---------- banners at the top of the casino ----------
// Each banner: a picture for computers (1920×560) and one for phones (1080×720), title, text, button and
// link, the terms (shown under the banner with 18+), the dates it runs, who sees it and the order.

const BAN_AUD = { all: 'Todos', guest: 'Só visitantes (sem sessão)', user: 'Só jogadores com sessão' };
let banEd = null;
const banState = (b) => {
  const now = new Date().toISOString();
  if (!b.enabled) return ['muted', 'Desligado'];
  if (b.startsAt && b.startsAt > now) return ['warn', `Começa ${fmtDateTime(b.startsAt)}`];
  if (b.endsAt && b.endsAt <= now) return ['muted', 'Terminou'];
  return ['ok-text', b.endsAt ? `No ar até ${fmtDateTime(b.endsAt)}` : 'No ar'];
};

function adminBanners(d) {
  const list = d.banners;
  const rows = list.map((b, i) => {
    const [cls, label] = banState(b);
    return `<div class="ban-card">
      <div class="ban-thumb">${b.model === 'aviator' ? '<span class="ban-thumb-av">✈ Aviator</span>' : b.video?.d ? `<video src="${esc(b.img.d)}" muted loop autoplay playsinline></video>` : `<img src="${esc(b.img.d)}" alt="">`}</div>
      <div class="grow"><strong>${esc(b.title || '(sem título)')}</strong>
        <small class="${cls}">${esc(label)}</small>
        <small class="muted">${esc(BAN_AUD[b.audience])}${b.link ? ` · ${esc(b.link)}` : ''}</small></div>
      <div class="ban-order"><button class="ghost-btn btn-sm" data-action="ban-move" data-id="${b.id}" data-dir="-1" ${i ? '' : 'disabled'} title="Subir">↑</button>
        <button class="ghost-btn btn-sm" data-action="ban-move" data-id="${b.id}" data-dir="1" ${i < list.length - 1 ? '' : 'disabled'} title="Descer">↓</button></div>
      <label class="adm-switch"><input type="checkbox" data-action="ban-enabled" data-id="${b.id}"${b.enabled ? ' checked' : ''}> Ativo</label>
      <button class="ghost-btn btn-sm" data-action="ban-edit" data-id="${b.id}">Editar</button>
      <button class="danger-btn btn-sm" data-action="ban-delete" data-id="${b.id}" data-name="${esc(b.title || 'este banner')}">Apagar</button>
    </div>`;
  }).join('');
  state.banners = list;
  return `<div class="panel"><h3>Banners do casino</h3>
    <p class="muted">Adicione os banners pela ordem desejada (por exemplo, seis). O carrossel não muda sozinho; o jogador navega pelas setas, pontos ou deslizando o dedo.
      Por baixo aparece sempre "18+ Jogue com responsabilidade" e as condições do banner (regras do SRIJ para ofertas).</p>
    <div class="form-actions"><button class="primary-btn btn-sm" data-action="ban-new">+ Novo banner</button>
      <a class="ghost-btn btn-sm" href="/#/casino" target="_blank" rel="noopener">Ver o casino ↗</a></div>
    <div class="ban-list">${rows || '<p class="muted">Ainda não há banners.</p>'}</div></div>`;
}

const toLocal = (iso) => { if (!iso) return ''; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

function openBannerEditor(b = null) {
  banEd = { id: b?.id || null, model: b?.model || 'image', imageD: null, imageM: null, srcD: b?.img.d || null, srcM: b?.img.m && b.img.m !== b.img.d ? b.img.m : null, removeM: false,
    vidD: !!b?.video?.d, vidM: !!(b?.video?.m && b.img.m !== b.img.d),
    style: { pcH: b?.style?.pcH || 29, focal: b?.style?.focal ?? 50, fit: b?.style?.fit || 'cover' } };
  $('#adminMain').innerHTML = `<div class="form-actions"><button class="ghost-btn btn-sm" data-action="ban-back">‹ Banners</button></div>
    <div class="panel ban-ed"><h3>${b ? 'Editar banner' : 'Novo banner'}</h3>
      <div class="ban-grid">
        <label class="field ban-wide"><span>Modelo</span><select id="banModel">
          <option value="image"${banEd.model !== 'aviator' ? ' selected' : ''}>Imagem / vídeo (carregado por si)</option>
          <option value="aviator"${banEd.model === 'aviator' ? ' selected' : ''}>Aviator (animado, sem imagem — nunca corta)</option></select>
          <small class="muted">"Imagem / vídeo" mostra o que carregar (um vídeo toca sem som e em repetição — ideal para ter os peixes a nadar). Use os controlos de tamanho no PC abaixo para a imagem/vídeo vertical aparecer sem cortar. O "Aviator" é desenhado pelo site.</small></label>
        <label class="field ban-img"><span>Imagem ou vídeo para computador</span><input type="file" id="banImgD" accept="image/*,video/mp4,video/webm">
          <small class="muted">Imagem 1920×560 (JPG/WEBP) ou vídeo curto MP4/WEBM (até 12 MB). Para uma imagem/vídeo vertical, suba a "Altura no PC" abaixo para não cortar.</small></label>
        <label class="field ban-img"><span>Imagem ou vídeo para telemóvel (opcional)</span><input type="file" id="banImgM" accept="image/*,video/mp4,video/webm">
          <small class="muted">Recomendado 1080×1440 (vertical). Sem ela, usa a do computador. ${banEd.srcM ? '<button type="button" class="link-btn" data-action="ban-rm-m">Remover</button>' : ''}</small></label>
        <label class="field ban-sea"><span>Altura no PC: <b id="banPchV">${banEd.style.pcH}</b>% da largura</span><input type="range" id="banPch" min="20" max="140" step="1" value="${banEd.style.pcH}">
          <small class="muted">Regula a altura do banner no computador. 29% ≈ faixa larga (padrão); mais alto (~70–120%) mostra uma imagem/vídeo vertical inteiro, sem cortar.</small></label>
        <label class="field ban-sea"><span>Enquadramento vertical no PC: <b id="banFocalV">${banEd.style.focal}</b>%</span><input type="range" id="banFocal" min="0" max="100" step="1" value="${banEd.style.focal}">
          <small class="muted">0 = topo da imagem, 100 = fundo. Só conta quando a imagem é cortada ("Preencher").</small></label>
        <label class="field ban-sea"><span>Ajuste da imagem no PC</span><select id="banFit"><option value="cover"${banEd.style.fit !== 'contain' ? ' selected' : ''}>Preencher (corta para encher)</option><option value="contain"${banEd.style.fit === 'contain' ? ' selected' : ''}>Mostrar inteira (sem cortar)</option></select></label>
        <label class="field"><span>Título</span><input id="banTitle" maxlength="80" value="${esc(b?.title || '')}" placeholder="Ex.: 100 Free Spins no Gates of Olympus"></label>
        <label class="field"><span>Texto</span><input id="banSub" maxlength="160" value="${esc(b?.subtitle || '')}" placeholder="Ex.: Deposite 20 € e receba as rodadas grátis"></label>
        <label class="field"><span>Texto do botão</span><input id="banCta" maxlength="30" value="${esc(b?.cta || '')}" placeholder="Ex.: Jogar agora"></label>
        <label class="field"><span>Ligação</span><input id="banLink" maxlength="300" value="${esc(b?.link || '')}" placeholder="#/casino/jogo/123 · #/promocoes · https://…">
          <small class="muted">Página do site (#/…) ou endereço https://. Vazio = banner sem ligação.</small></label>
        <label class="field ban-wide"><span>Procurar jogo para o botão</span><input id="banGameSearch" placeholder="Ex.: Aviator, Gates of Olympus…" autocomplete="off">
          <small class="muted">Escolha um jogo e a ligação acima passa a abri-lo.</small><div class="fs-results" id="banGameResults"></div></label>
        <label class="field ban-wide"><span>Condições (aparecem por baixo do banner)</span><input id="banTerms" maxlength="300" value="${esc(b?.terms || '')}" placeholder="Ex.: Depósito mín. 20 €. Rodadas de 0,20 €. Validade 7 dias. Termos e condições aplicáveis."></label>
        <label class="field"><span>Começa</span><input type="datetime-local" id="banStart" value="${toLocal(b?.startsAt)}"><small class="muted">Vazio = já.</small></label>
        <label class="field"><span>Termina</span><input type="datetime-local" id="banEnd" value="${toLocal(b?.endsAt)}"><small class="muted">Vazio = sem fim.</small></label>
        <label class="field"><span>Quem vê</span><select id="banAud">${Object.entries(BAN_AUD).map(([v, t]) => `<option value="${v}"${(b?.audience || 'all') === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="adm-switch"><input type="checkbox" id="banEnabled"${b ? (b.enabled ? ' checked' : '') : ' checked'}> Ativo</label>
      </div>
      <h4>Pré-visualização</h4>
      <div class="ban-prev">
        <div><small class="muted">Computador</small><div class="ban-pv d" id="banPvD"></div></div>
        <div><small class="muted">Telemóvel</small><div class="ban-pv m" id="banPvM"></div></div>
      </div>
      <div class="form-actions"><button class="primary-btn" data-action="ban-save">Guardar banner</button></div>
    </div>`;
  banPreview();
}

// The drawn Aviator banner (same markup as the public site), for the admin preview.
function aviatorArt() {
  return `<div class="cban-av" aria-hidden="true">
    <span class="cban-av-glow"></span>
    <svg class="cban-av-curve" viewBox="0 0 100 50" preserveAspectRatio="none" focusable="false">
      <defs>
        <linearGradient id="avLine" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#ff2d55"/><stop offset=".6" stop-color="#ff5e3a"/><stop offset="1" stop-color="#ffb01f"/></linearGradient>
        <linearGradient id="avFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff2d55" stop-opacity=".42"/><stop offset="1" stop-color="#ff2d55" stop-opacity="0"/></linearGradient>
      </defs>
      <path class="cban-av-area" d="M0 50 C 34 49 58 38 78 16 L 99 1 L 99 50 Z" fill="url(#avFill)"/>
      <path class="cban-av-line" d="M0 50 C 34 49 58 38 78 16 L 99 1" fill="none" stroke="url(#avLine)" stroke-width="1.6" stroke-linecap="round"/>
    </svg>
    <svg class="cban-av-plane" viewBox="0 0 24 24" focusable="false"><path d="M1.6 21.2 L22.4 12 L1.6 2.8 L1.6 9.6 L14.6 12 L1.6 14.4 Z" fill="#fff"/></svg>
    <span class="cban-av-mult">2.57×</span>
  </div>`;
}

function banPreview() {
  if (!banEd) return;
  const av = banEd.model === 'aviator';
  $$('.ban-ed .ban-img').forEach((el) => el.style.setProperty('display', av ? 'none' : ''));
  $$('.ban-ed .ban-sea').forEach((el) => el.style.setProperty('display', av ? 'none' : ''));
  const title = $('#banTitle').value.trim(), sub = $('#banSub').value.trim(), cta = $('#banCta').value.trim(), terms = $('#banTerms').value.trim();
  const d = banEd.imageD || banEd.srcD, mOwn = banEd.imageM || (banEd.removeM ? null : banEd.srcM), m = mOwn || d;
  const isVid = (src) => (src === d ? banEd.vidD : banEd.vidM) || /^data:video\//.test(src || '');
  const media = (src) => (isVid(src) ? `<video src="${esc(src)}" autoplay muted loop playsinline></video>` : `<img src="${esc(src)}" alt="">`);
  const copy = title || sub || cta ? `<div class="cban-copy">${title ? `<h2>${esc(title)}</h2>` : ''}${sub ? `<p>${esc(sub)}</p>` : ''}${cta ? `<span class="cban-cta">${esc(cta)}</span>` : ''}</div>` : '';
  const slide = (src, pc) => `<div class="cban-slide${av ? ' cban-av-slide' : ''}${!av && pc ? ' cban-sized' : ''}">${av ? aviatorArt() : (src ? media(src) : '<div class="ban-noimg">Carregue a imagem ou o vídeo</div>')}
    ${copy}</div>
    <p class="cban-terms"><b>18+</b> Jogue com responsabilidade.${terms ? ` ${esc(terms)}` : ''}</p>`;
  $('#banPvD').innerHTML = slide(d, true);
  $('#banPvM').innerHTML = slide(m, false);
  if (!av) {
    // The computer preview follows the height/focus/fit chosen (set here, not inline: strict CSP).
    const pv = $('#banPvD .cban-slide');
    if (pv) {
      pv.style.setProperty('--cban-pch', String(banEd.style.pcH));
      for (const im of $$('img, video', pv)) { im.style.objectFit = banEd.style.fit === 'contain' ? 'contain' : 'cover'; im.style.objectPosition = `50% ${banEd.style.focal}%`; }
    }
  }
}

/** A picture for a banner: at most 2400 px wide, as JPEG (smaller than PNG for photos). A video as it is. */
async function bannerImage(file) {
  if (/^video\//.test(file.type)) {
    if (file.size > 12_000_000) throw new Error('Vídeo demasiado grande (máximo 12 MB).');
    const url = await readFile(file);
    const v = document.createElement('video'); v.muted = true; v.src = url;
    await new Promise((ok) => { v.onloadedmetadata = ok; v.onerror = ok; });
    return { url, w: v.videoWidth || 1, h: v.videoHeight || 1, video: true };
  }
  const img = await loadImg(await readFile(file));
  const k = Math.min(1, 2400 / img.naturalWidth);
  const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return { url: c.toDataURL('image/jpeg', 0.88), w: img.naturalWidth, h: img.naturalHeight };
}

async function banChange(t) {
  if (t.id === 'banModel') { banEd.model = t.value === 'aviator' ? 'aviator' : 'image'; banPreview(); return; }
  if (t.id === 'banPch') { banEd.style.pcH = Number(t.value); const v = $('#banPchV'); if (v) v.textContent = t.value; banPreview(); return; }
  if (t.id === 'banFocal') { banEd.style.focal = Number(t.value); const v = $('#banFocalV'); if (v) v.textContent = t.value; banPreview(); return; }
  if (t.id === 'banFit') { banEd.style.fit = t.value === 'contain' ? 'contain' : 'cover'; banPreview(); return; }
  if ((t.id === 'banImgD' || t.id === 'banImgM') && t.files?.[0]) {
    try {
      const r = await bannerImage(t.files[0]);
      if (t.id === 'banImgD') { banEd.imageD = r.url; banEd.vidD = !!r.video; } else { banEd.imageM = r.url; banEd.vidM = !!r.video; banEd.removeM = false; }
      const want = t.id === 'banImgD' ? 1920 / 560 : 1080 / 1440, ratio = r.w / r.h;
      if (Math.abs(ratio - want) / want > 0.15) toast('Formato', `A imagem tem ${r.w}×${r.h}: é cortada para caber (${t.id === 'banImgD' ? '1920×560' : '1080×1440'} fica perfeito).`);
    } catch (err) { toast('Erro', err.message, 'error'); }
  }
  banPreview();
}

const fromLocal = (v) => (v ? new Date(v).toISOString() : null);

async function banAction(action, el) {
  if (action === 'ban-new') { openBannerEditor(); return; }
  if (action === 'ban-back') { banEd = null; loadTab(); return; }
  if (action === 'ban-edit') { openBannerEditor((state.banners || []).find((b) => b.id === Number(el.dataset.id))); return; }
  if (action === 'ban-rm-m') { banEd.removeM = true; banEd.imageM = null; el.remove(); banPreview(); return; }
  if (action === 'ban-game-pick') {
    const link = $('#banLink'); if (link) link.value = `#/casino/jogo/${el.dataset.id}`;
    $('#banGameResults').innerHTML = ''; const s = $('#banGameSearch'); if (s) s.value = el.dataset.name || '';
    toast('Ligação', `O botão abre «${el.dataset.name || 'o jogo'}».`); banPreview(); return;
  }
  if (action === 'ban-enabled') {
    try { await api(`/api/admin/banners/${el.dataset.id}/enabled`, { method: 'POST', body: { on: el.checked } }); toast(el.checked ? 'Banner ativo' : 'Banner desligado'); loadTab(); } catch (err) { el.checked = !el.checked; toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'ban-delete') {
    if (!confirm(`Apagar ${el.dataset.name}?`)) return;
    try { await api(`/api/admin/banners/${el.dataset.id}/delete`, { method: 'POST', body: {} }); toast('Banner apagado'); loadTab(); } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'ban-move') {
    const ids = (state.banners || []).map((b) => b.id), i = ids.indexOf(Number(el.dataset.id)), j = i + Number(el.dataset.dir);
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    try { await api('/api/admin/banners/order', { method: 'POST', body: { ids } }); loadTab(); } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'ban-save') {
    const model = $('#banModel')?.value === 'aviator' ? 'aviator' : 'image';
    if (model !== 'aviator' && !banEd.id && !banEd.imageD && !banEd.imageM) { toast('Banner', 'Carregue a imagem para computador.', 'error'); return; }
    el.disabled = true;
    try {
      await api('/api/admin/banners', { method: 'POST', body: {
        id: banEd.id, model, title: $('#banTitle').value, subtitle: $('#banSub').value, cta: $('#banCta').value, link: $('#banLink').value.trim(),
        terms: $('#banTerms').value, audience: $('#banAud').value, enabled: $('#banEnabled').checked,
        startsAt: fromLocal($('#banStart').value), endsAt: fromLocal($('#banEnd').value),
        style: banEd.style,
        imageD: banEd.imageD || undefined, imageM: banEd.imageM || undefined, removeM: banEd.removeM || undefined,
      } });
      toast('Banner guardado'); banEd = null; loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); el.disabled = false; }
  }
}

// ---------- coleções: rows of games chosen by the operator ----------
// A title, the games (searched by name or picked from a provider's list) in the order wanted, where the
// row goes in the casino ("no topo" or "depois do Top 10 e Jackpots"), the dates it runs and on/off.

const COL_PLACE = { top: 'No topo do casino (antes de "Em destaque")', middle: 'Depois do "Top 10" e dos "Jackpots"', link: 'Só pela ligação (ex.: o botão de um banner)' };
let colEd = null;

function adminCollections(d) {
  state.collections = d.collections;
  const list = d.collections;
  const rows = list.map((c, i) => {
    const [cls, label] = banState(c);
    return `<div class="ban-card">
      <div class="col-thumbs">${c.games.slice(0, 4).map((g) => `<span>${g.image ? `<img src="${esc(g.image)}" alt="">` : '🎰'}</span>`).join('')}</div>
      <div class="grow"><strong>${esc(c.title)}</strong><small class="${cls}">${esc(label)}</small>
        <small class="muted">${c.games.length} jogos · ${c.place === 'top' ? 'no topo' : c.place === 'link' ? `só pela ligação · #/casino/colecao/${c.id}` : 'depois do Top 10'}</small></div>
      <div class="ban-order"><button class="ghost-btn btn-sm" data-action="col-move" data-id="${c.id}" data-dir="-1" ${i ? '' : 'disabled'}>↑</button>
        <button class="ghost-btn btn-sm" data-action="col-move" data-id="${c.id}" data-dir="1" ${i < list.length - 1 ? '' : 'disabled'}>↓</button></div>
      <label class="adm-switch"><input type="checkbox" data-action="col-enabled" data-id="${c.id}"${c.enabled ? ' checked' : ''}> Ativa</label>
      <button class="ghost-btn btn-sm" data-action="col-edit" data-id="${c.id}">Editar</button>
      <button class="danger-btn btn-sm" data-action="col-delete" data-id="${c.id}" data-name="${esc(c.title)}">Apagar</button></div>`;
  }).join('');
  return `<div class="panel"><h3>Coleções do casino</h3>
    <p class="muted">Filas de jogos escolhidos por si (ex.: "Especial Halloween", "Exclusivos Bet62", "Jogos da semana"), com datas para entrar e sair sozinhas.</p>
    <div class="form-actions"><button class="primary-btn btn-sm" data-action="col-new">+ Nova coleção</button>
      <a class="ghost-btn btn-sm" href="/#/casino" target="_blank" rel="noopener">Ver o casino ↗</a></div>
    <div class="ban-list">${rows || '<p class="muted">Ainda não há coleções.</p>'}</div></div>`;
}

async function openCollectionEditor(c = null) {
  colEd = { id: c?.id || null, games: (c?.games || []).map((g) => ({ ...g })) };
  $('#adminMain').innerHTML = `<div class="form-actions"><button class="ghost-btn btn-sm" data-action="col-back">‹ Coleções</button></div>
    <div class="panel col-ed"><h3>${c ? 'Editar coleção' : 'Nova coleção'}</h3>
      <div class="ban-grid">
        <label class="field"><span>Título</span><input id="colTitle" maxlength="60" value="${esc(c?.title || '')}" placeholder="Ex.: 🎃 Especial Halloween"></label>
        <label class="field"><span>Onde aparece</span><select id="colPlace">${Object.entries(COL_PLACE).map(([v, t]) => `<option value="${v}"${(c?.place || 'middle') === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="field"><span>Começa</span><input type="datetime-local" id="colStart" value="${toLocal(c?.startsAt)}"><small class="muted">Vazio = já.</small></label>
        <label class="field"><span>Termina</span><input type="datetime-local" id="colEnd" value="${toLocal(c?.endsAt)}"><small class="muted">Vazio = sem fim.</small></label>
        <label class="adm-switch"><input type="checkbox" id="colEnabled"${c ? (c.enabled ? ' checked' : '') : ' checked'}> Ativa</label>
      </div>
      <h4>Jogos da coleção <small class="muted" id="colCount"></small></h4>
      <div class="col-chosen" id="colChosen"></div>
      <h4>Juntar jogos</h4>
      <div class="form-actions"><input id="colSearch" class="col-search" placeholder="Procurar jogo (ex.: Halloween, Book, Bonanza)…" autocomplete="off">
        <label class="field adm-inline">ou por fornecedor <select id="colProv"><option value="">Escolher…</option></select></label></div>
      <div class="sk-game-grid col-results" id="colResults"></div>
      <div class="form-actions"><button class="primary-btn" data-action="col-save">Guardar coleção</button></div>
    </div>`;
  colChosen();
  try {
    const cat = await api('/api/casino/games?limit=1');
    const provs = [...(cat.providers || [])].sort((a, b) => String(a.name).localeCompare(String(b.name), 'pt'));
    $('#colProv')?.insertAdjacentHTML('beforeend', provs.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join(''));
  } catch { /* the search still works */ }
}

function colChosen() {
  const box = $('#colChosen');
  if (!box) return;
  $('#colCount').textContent = `(${colEd.games.length})`;
  box.innerHTML = colEd.games.length ? colEd.games.map((g, i) => `<div class="col-item${g.missing ? ' missing' : ''}">
      <span class="col-n">${i + 1}</span><span class="sk-game-img">${g.image ? `<img src="${esc(g.image)}" alt="">` : '🎰'}</span>
      <span class="grow"><strong>${esc(g.name)}</strong><small class="muted">${esc(g.provider || '')}</small></span>
      <button class="ghost-btn btn-sm" data-action="col-up" data-i="${i}" ${i ? '' : 'disabled'} title="Para a frente">←</button>
      <button class="ghost-btn btn-sm" data-action="col-down" data-i="${i}" ${i < colEd.games.length - 1 ? '' : 'disabled'} title="Para trás">→</button>
      <button class="danger-btn btn-sm" data-action="col-rm" data-i="${i}" title="Tirar">✕</button></div>`).join('')
    : '<p class="muted">Ainda sem jogos: procure em baixo e toque nos jogos para os juntar.</p>';
  $$('#colResults .sk-game-card').forEach((b) => b.classList.toggle('on', colEd.games.some((g) => g.id === Number(b.dataset.id))));
}

const colCard = (g) => `<button type="button" class="sk-game-card${colEd.games.some((x) => x.id === g.id) ? ' on' : ''}" data-action="col-add" data-id="${g.id}"
    data-name="${esc(g.name)}" data-provider="${esc(g.provider)}" data-image="${esc(g.image || '')}">
    <span class="sk-game-img">${g.image ? `<img src="${esc(g.image)}" alt="" loading="lazy">` : '🎰'}</span><span class="sk-game-name">${esc(g.name)}</span></button>`;

let colTimer = null;
function colSearch(q) {
  clearTimeout(colTimer);
  colTimer = setTimeout(async () => {
    const box = $('#colResults');
    if (!box) return;
    if (q.length < 2) { box.innerHTML = ''; return; }
    try {
      const r = await api(`/api/casino/games?limit=48&q=${encodeURIComponent(q)}`);
      box.innerHTML = r.games.length ? r.games.map(colCard).join('') : '<p class="muted">Nenhum jogo encontrado.</p>';
    } catch (err) { box.innerHTML = `<p class="muted">${esc(err.message)}</p>`; }
  }, 250);
}
async function colProvider(provider) {
  const box = $('#colResults');
  if (!box || !provider) return;
  box.innerHTML = '<p class="muted">A carregar…</p>';
  try {
    const r = await api(`/api/casino/games?limit=60&provider=${encodeURIComponent(provider)}`);
    box.innerHTML = r.games.map(colCard).join('') + (r.total > r.games.length ? `<p class="muted">Mostram-se os 60 mais populares de ${r.total}: procure pelo nome para os outros.</p>` : '');
  } catch (err) { box.innerHTML = `<p class="muted">${esc(err.message)}</p>`; }
}

async function colAction(action, el) {
  if (action === 'col-new') { openCollectionEditor(); return; }
  if (action === 'col-back') { colEd = null; loadTab(); return; }
  if (action === 'col-edit') { openCollectionEditor((state.collections || []).find((c) => c.id === Number(el.dataset.id))); return; }
  if (action === 'col-enabled') {
    try { await api(`/api/admin/collections/${el.dataset.id}/enabled`, { method: 'POST', body: { on: el.checked } }); toast(el.checked ? 'Coleção ativa' : 'Coleção desligada'); loadTab(); } catch (err) { el.checked = !el.checked; toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'col-delete') {
    if (!confirm(`Apagar a coleção ${el.dataset.name}?`)) return;
    try { await api(`/api/admin/collections/${el.dataset.id}/delete`, { method: 'POST', body: {} }); toast('Coleção apagada'); loadTab(); } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'col-move') {
    const ids = (state.collections || []).map((c) => c.id), i = ids.indexOf(Number(el.dataset.id)), j = i + Number(el.dataset.dir);
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    try { await api('/api/admin/collections/order', { method: 'POST', body: { ids } }); loadTab(); } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (!colEd) return;
  if (action === 'col-add') {
    const id = Number(el.dataset.id);
    if (colEd.games.some((g) => g.id === id)) colEd.games = colEd.games.filter((g) => g.id !== id);
    else colEd.games.push({ id, name: el.dataset.name, provider: el.dataset.provider, image: el.dataset.image || null });
    colChosen();
    return;
  }
  const i = Number(el.dataset.i), g = colEd.games;
  if (action === 'col-rm') { g.splice(i, 1); colChosen(); return; }
  if (action === 'col-up' && i > 0) { [g[i - 1], g[i]] = [g[i], g[i - 1]]; colChosen(); return; }
  if (action === 'col-down' && i < g.length - 1) { [g[i + 1], g[i]] = [g[i], g[i + 1]]; colChosen(); return; }
  if (action === 'col-save') {
    el.disabled = true;
    try {
      await api('/api/admin/collections', { method: 'POST', body: {
        id: colEd.id, title: $('#colTitle').value, place: $('#colPlace').value, enabled: $('#colEnabled').checked,
        startsAt: fromLocal($('#colStart').value), endsAt: fromLocal($('#colEnd').value), games: colEd.games.map((x) => x.id),
      } });
      toast('Coleção guardada'); colEd = null; loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); el.disabled = false; }
  }
}

// ---------- destaques: one game shown big between the casino rows ----------
// The game (searched by name), a line of text, the button, after which row, the dates, who sees it and,
// optionally, a wide picture or short video (without one the site uses the game's own art).

let spotEd = null;

function adminSpotlights(d) {
  state.spotlights = d.spotlights;
  state.spotAfter = d.after;
  const list = d.spotlights;
  const rows = list.map((s, i) => {
    const [cls, label] = banState(s);
    return `<div class="ban-card">
      <div class="ban-thumb spot-thumb">${s.img ? (s.video?.d ? `<video src="${esc(s.img.d)}" muted loop autoplay playsinline></video>` : `<img src="${esc(s.img.d)}" alt="">`)
        : s.game.image ? `<img src="${esc(s.game.image)}" alt="">` : ''}</div>
      <div class="grow"><strong>${esc(s.game.name)}</strong>
        <small>${esc(s.tagline || '(sem frase)')}</small>
        <small class="${cls}">${esc(label)}</small>
        <small class="muted">Depois de "${esc(d.after[s.after] || s.after)}" · ${esc(BAN_AUD[s.audience])}${s.img ? ' · imagem própria' : ' · arte do jogo'}</small></div>
      <div class="ban-order"><button class="ghost-btn btn-sm" data-action="spot-move" data-id="${s.id}" data-dir="-1" ${i ? '' : 'disabled'} title="Subir">↑</button>
        <button class="ghost-btn btn-sm" data-action="spot-move" data-id="${s.id}" data-dir="1" ${i < list.length - 1 ? '' : 'disabled'} title="Descer">↓</button></div>
      <label class="adm-switch"><input type="checkbox" data-action="spot-enabled" data-id="${s.id}"${s.enabled ? ' checked' : ''}> Ativo</label>
      <button class="ghost-btn btn-sm" data-action="spot-edit" data-id="${s.id}">Editar</button>
      <button class="danger-btn btn-sm" data-action="spot-delete" data-id="${s.id}" data-name="${esc(s.game.name)}">Apagar</button>
    </div>`;
  }).join('');
  return `<div class="panel"><h3>Destaques do casino</h3>
    <p class="muted">Um jogo em grande entre as filas do casino, com uma frase e o botão "Joga agora!" (abre o jogo). Sem imagem própria,
      o cartão faz-se com a arte do jogo. Vários destaques no ar ao mesmo tempo aparecem cada um depois da sua fila.</p>
    <div class="form-actions"><button class="primary-btn btn-sm" data-action="spot-new">+ Novo destaque</button>
      <a class="ghost-btn btn-sm" href="/#/casino" target="_blank" rel="noopener">Ver o casino ↗</a></div>
    <div class="ban-list">${rows || '<p class="muted">Ainda não há destaques.</p>'}</div></div>`;
}

function openSpotlightEditor(s = null) {
  spotEd = { id: s?.id || null, game: s?.game || null, imageD: null, imageM: null, srcD: s?.img?.d || null, srcM: s?.img?.m || null,
    vidD: !!s?.video?.d, vidM: !!s?.video?.m, removeD: false, removeM: false };
  const after = state.spotAfter || {};
  $('#adminMain').innerHTML = `<div class="form-actions"><button class="ghost-btn btn-sm" data-action="spot-back">‹ Destaques</button></div>
    <div class="panel ban-ed spot-ed"><h3>${s ? 'Editar destaque' : 'Novo destaque'}</h3>
      <h4>1. O jogo</h4>
      <div id="spotGame" class="spot-game"></div>
      <div class="form-actions"><input id="spotSearch" class="col-search" placeholder="Procurar jogo (ex.: Big Bass, Gates of Olympus)…" autocomplete="off"></div>
      <div class="sk-game-grid col-results" id="spotResults"></div>
      <h4>2. O cartão</h4>
      <div class="ban-grid">
        <label class="field"><span>Frase</span><input id="spotTagline" maxlength="90" value="${esc(s?.tagline || '')}" placeholder="Ex.: Esta avozinha é badass!"></label>
        <label class="field"><span>Texto do botão</span><input id="spotCta" maxlength="30" value="${esc(s?.cta || '')}" placeholder="Joga agora!"></label>
        <label class="field"><span>Aparece depois de</span><select id="spotAfter">${Object.entries(after).map(([v, t]) => `<option value="${v}"${(s?.after || 'novos') === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
        <label class="field"><span>Quem vê</span><select id="spotAud">${Object.entries(BAN_AUD).map(([v, t]) => `<option value="${v}"${(s?.audience || 'all') === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="field"><span>Começa</span><input type="datetime-local" id="spotStart" value="${toLocal(s?.startsAt)}"><small class="muted">Vazio = já.</small></label>
        <label class="field"><span>Termina</span><input type="datetime-local" id="spotEnd" value="${toLocal(s?.endsAt)}"><small class="muted">Vazio = sem fim.</small></label>
        <label class="field"><span>Imagem própria para computador (opcional)</span><input type="file" id="spotImgD" accept="image/*,video/mp4,video/webm">
          <small class="muted">1920×700 ou vídeo curto MP4/WEBM. Sem ela, usa a arte do jogo. ${spotEd.srcD ? '<button type="button" class="link-btn" data-action="spot-rm-d">Remover</button>' : ''}</small></label>
        <label class="field"><span>Imagem própria para telemóvel (opcional)</span><input type="file" id="spotImgM" accept="image/*,video/mp4,video/webm">
          <small class="muted">1080×1170. Sem ela, usa a arte do jogo. ${spotEd.srcM ? '<button type="button" class="link-btn" data-action="spot-rm-m">Remover</button>' : ''}</small></label>
        <label class="adm-switch"><input type="checkbox" id="spotBare"${s?.bare ? ' checked' : ''}> A imagem própria já tem o texto e o botão (não mostrar a frase nem o botão do site por cima)</label>
        <label class="adm-switch"><input type="checkbox" id="spotEnabled"${s ? (s.enabled ? ' checked' : '') : ' checked'}> Ativo</label>
      </div>
      <h4>Pré-visualização</h4>
      <div class="ban-prev spot-prev">
        <div><small class="muted">Computador</small><div class="spot-pv d" id="spotPvD"></div></div>
        <div><small class="muted">Telemóvel</small><div class="spot-pv m" id="spotPvM"></div></div>
      </div>
      <div class="form-actions"><button class="primary-btn" data-action="spot-save">Guardar destaque</button></div>
    </div>`;
  spotGame();
  spotPreview();
}

function spotGame() {
  const g = spotEd?.game;
  const box = $('#spotGame');
  if (!box) return;
  box.innerHTML = g ? `<div class="spot-chosen">${g.image ? `<img src="${esc(g.image)}" alt="">` : '🎰'}<div><strong>${esc(g.name)}</strong><small class="muted">${esc(g.provider || '')}</small></div></div>`
    : '<p class="muted">Procure o jogo abaixo e toque nele.</p>';
}

function spotPreview() {
  if (!spotEd) return;
  const g = spotEd.game || { name: 'Jogo', provider: '', image: null };
  const tag = $('#spotTagline').value.trim(), cta = $('#spotCta').value.trim() || 'Joga agora!';
  const d = spotEd.removeD ? null : spotEd.imageD || spotEd.srcD;
  const m = spotEd.removeM ? null : spotEd.imageM || spotEd.srcM;
  const bare = $('#spotBare').checked;
  const isVid = (src) => (src === spotEd.srcD ? spotEd.vidD : src === spotEd.srcM ? spotEd.vidM : /^data:video\//.test(src || ''));
  const media = (src) => (isVid(src) ? `<video src="${esc(src)}" autoplay muted loop playsinline></video>` : `<img src="${esc(src)}" alt="">`);
  const card = (src) => `<div class="spot${src ? ' own' : ''}"><div class="spot-card"><div class="spot-media">${src ? media(src)
      : g.image ? `<img class="spot-bg" src="${esc(g.image)}" alt=""><img class="spot-wide" src="${esc(g.image)}" alt=""><img class="spot-art" src="${esc(g.image)}" alt="">` : ''}</div>
    ${src && bare ? '' : `<div class="spot-copy">${tag ? `<strong>${esc(tag)}</strong>` : ''}<small>${esc(g.name)}${g.provider ? ` · ${esc(g.provider)}` : ''}</small><span class="spot-cta">${esc(cta)}</span></div>`}</div></div>`;
  $('#spotPvD').innerHTML = card(d);
  $('#spotPvM').innerHTML = card(m);
}

let spotTimer = null;
function spotSearch(q) {
  clearTimeout(spotTimer);
  spotTimer = setTimeout(async () => {
    const box = $('#spotResults');
    if (!box) return;
    if (q.length < 2) { box.innerHTML = ''; return; }
    try {
      const r = await api(`/api/casino/games?limit=36&q=${encodeURIComponent(q)}`);
      box.innerHTML = r.games.length ? r.games.map((g) => `<button type="button" class="sk-game-card${spotEd?.game?.id === g.id ? ' on' : ''}" data-action="spot-pick" data-id="${g.id}"
          data-name="${esc(g.name)}" data-provider="${esc(g.provider)}" data-image="${esc(g.image || '')}">
          <span class="sk-game-img">${g.image ? `<img src="${esc(g.image)}" alt="" loading="lazy">` : '🎰'}</span><span class="sk-game-name">${esc(g.name)}</span></button>`).join('')
        : '<p class="muted">Nenhum jogo encontrado.</p>';
    } catch (err) { box.innerHTML = `<p class="muted">${esc(err.message)}</p>`; }
  }, 250);
}

async function spotChange(t) {
  if ((t.id === 'spotImgD' || t.id === 'spotImgM') && t.files?.[0]) {
    try {
      const r = await bannerImage(t.files[0]);
      if (t.id === 'spotImgD') Object.assign(spotEd, { imageD: r.url, vidD: !!r.video, removeD: false });
      else Object.assign(spotEd, { imageM: r.url, vidM: !!r.video, removeM: false });
    } catch (err) { toast('Erro', err.message, 'error'); }
  }
  spotPreview();
}

async function spotAction(action, el) {
  if (action === 'spot-new') { openSpotlightEditor(); return; }
  if (action === 'spot-back') { spotEd = null; loadTab(); return; }
  if (action === 'spot-edit') { openSpotlightEditor((state.spotlights || []).find((s) => s.id === Number(el.dataset.id))); return; }
  if (action === 'spot-enabled') {
    try { await api(`/api/admin/spotlights/${el.dataset.id}/enabled`, { method: 'POST', body: { on: el.checked } }); toast(el.checked ? 'Destaque ativo' : 'Destaque desligado'); loadTab(); } catch (err) { el.checked = !el.checked; toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'spot-delete') {
    if (!confirm(`Apagar o destaque de ${el.dataset.name}?`)) return;
    try { await api(`/api/admin/spotlights/${el.dataset.id}/delete`, { method: 'POST', body: {} }); toast('Destaque apagado'); loadTab(); } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (action === 'spot-move') {
    const ids = (state.spotlights || []).map((s) => s.id), i = ids.indexOf(Number(el.dataset.id)), j = i + Number(el.dataset.dir);
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    try { await api('/api/admin/spotlights/order', { method: 'POST', body: { ids } }); loadTab(); } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  if (!spotEd) return;
  if (action === 'spot-rm-d') { Object.assign(spotEd, { removeD: true, imageD: null }); el.remove(); spotPreview(); return; }
  if (action === 'spot-rm-m') { Object.assign(spotEd, { removeM: true, imageM: null }); el.remove(); spotPreview(); return; }
  if (action === 'spot-pick') {
    spotEd.game = { id: Number(el.dataset.id), name: el.dataset.name, provider: el.dataset.provider, image: el.dataset.image || null };
    $$('#spotResults .sk-game-card').forEach((b) => b.classList.toggle('on', b === el));
    spotGame();
    spotPreview();
    return;
  }
  if (action === 'spot-save') {
    if (!spotEd.game) { toast('Destaque', 'Escolha o jogo.', 'error'); return; }
    el.disabled = true;
    try {
      await api('/api/admin/spotlights', { method: 'POST', body: {
        id: spotEd.id, gameId: spotEd.game.id, tagline: $('#spotTagline').value, cta: $('#spotCta').value, after: $('#spotAfter').value,
        audience: $('#spotAud').value, enabled: $('#spotEnabled').checked, bare: $('#spotBare').checked, startsAt: fromLocal($('#spotStart').value), endsAt: fromLocal($('#spotEnd').value),
        imageD: spotEd.imageD || undefined, imageM: spotEd.imageM || undefined, removeD: spotEd.removeD || undefined, removeM: spotEd.removeM || undefined,
      } });
      toast('Destaque guardado'); spotEd = null; loadTab();
    } catch (err) { toast('Erro', err.message, 'error'); el.disabled = false; }
  }
}

/** The Revolut Business connection: what is set (never the values), the last refusal and a test button. */
function rvDiagnostics(d) {
  if (!d) return '';
  const row = (ok, label) => `<li>${ok ? '✅' : '❌'} ${label}</li>`;
  const err = d.lastAuthError;
  return `<ul class="rv-diag">
      ${row(true, `REVOLUT_ENVIRONMENT: <b>${esc(d.environment)}</b> (tem de ser o ambiente do certificado: production ou sandbox)`)}
      ${row(d.clientId, 'REVOLUT_CLIENT_ID')}
      ${row(!!d.issuer, `REVOLUT_JWT_ISSUER: <b>${esc(d.issuer || '—')}</b> (o domínio do redirect URI registado na Revolut, sem https://)`)}
      ${row(d.privateKey, 'REVOLUT_PRIVATE_KEY (chave privada PEM válida)')}
      ${row(d.refreshToken, 'REVOLUT_REFRESH_TOKEN')}
      ${row(d.accountId, 'REVOLUT_PAYOUT_ACCOUNT_ID')}
      ${row(d.webhook, 'REVOLUT_WEBHOOK_SIGNING_SECRET')}
    </ul>
    ${err ? `<div class="notice">Última recusa da Revolut (${esc(fmtDateTime(err.at))}): HTTP ${esc(String(err.status))} ${esc(err.error || '')} ${esc(err.description || '')}
      ${err.body ? `<br><small>Resposta da Revolut (${esc(err.host || '')}): <code>${esc(err.body)}</code></small>` : ''}
      ${err.sentAs ? `<br><small>Enviado: iss <b>${esc(err.sentAs.iss)}</b> · client id <b>${esc(err.sentAs.clientId || '—')}</b> · ${esc(err.sentAs.grant)}</small>` : ''}
      <br>${esc(err.hint || '')}</div>` : ''}
    <div class="form-actions"><button class="ghost-btn btn-sm" data-action="rv-check">Testar ligação</button>${d.webhook ? '' : '<button class="ghost-btn btn-sm" data-action="rv-webhook">Registar webhook</button>'}</div>
    <div id="rvCheck"></div>`;
}

/** Revolut Merchant (card, Apple Pay, Google Pay deposits): state, key test and webhook registration. */
function rvMerchantPanel(rm) {
  if (!rm) return '';
  return `<div class="panel rv-panel"><h3>Revolut Merchant — cartão, Apple Pay, Google Pay ${rm.configured ? `<span class="pill won">LIGADA · ${rm.environment === 'production' ? 'produção' : 'sandbox'}</span>` : '<span class="pill void">NÃO CONFIGURADA</span>'}</h3>
    <ul class="rv-diag">
      <li>${rm.configured ? '✅' : '❌'} REVOLUT_MERCHANT_SECRET_KEY (a chave secreta "sk_…" da Merchant API)</li>
      <li>${rm.environment === 'production' ? '✅' : '⚠️'} REVOLUT_MERCHANT_ENVIRONMENT: <b>${esc(rm.environment || 'sandbox')}</b> (production com a chave de produção)</li>
      <li>${rm.webhook ? '✅' : '❌'} REVOLUT_MERCHANT_WEBHOOK_SECRET</li>
      <li>${rm.publicKey ? '✅' : '❌'} REVOLUT_MERCHANT_PUBLIC_KEY (a chave pública "pk_…": cartão, Apple Pay e Google Pay dentro do site; sem ela abre a página da Revolut)</li>
      <li>ℹ️ Indisponíveis no depósito: <b>${esc((rm.off || []).join(', ') || 'nenhum')}</b> (PAY_METHODS_OFF; vazio volta a ligar MB WAY e Multibanco)</li>
    </ul>
    <div class="form-actions"><button class="ghost-btn btn-sm" data-action="rm-check">Testar chave</button>${rm.configured && !rm.webhook ? '<button class="ghost-btn btn-sm" data-action="rm-webhook">Registar webhook</button>' : ''}${rm.configured ? '<button class="ghost-btn btn-sm" data-action="rm-applepay">Ativar Apple Pay no domínio</button>' : ''}</div>
    <div id="rmCheck"></div></div>`;
}
