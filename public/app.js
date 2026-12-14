// Bet62 frontend — vanilla JS single-page app talking to the JSON API in /server.

import { CLIPS, SITUATION_CLIP, GOAL_HOLD, clipFormat, scorer, situationClip, restartSeen, marketsReopened, createClipGate, createCornerWatch } from './trkclips.js';
import { qualityTier, zoneTier, DANGER } from './trk3dmath.js';
import { colourSportIcon } from './sporticons.js';
import { celebrate } from './winfx.js';

const SPORT_META = {
  futebol: { name: 'Futebol', icon: '⚽' },
  basquetebol: { name: 'Basquetebol', icon: '🏀' },
  tenis: { name: 'Ténis', icon: '🎾' },
  hoquei: { name: 'Hóquei no Gelo', icon: '🏒' },
  dardos: { name: 'Dardos', icon: '🎯' },
  voleibol: { name: 'Voleibol', icon: '🏐' },
  andebol: { name: 'Andebol', icon: '🤾' },
  futsal: { name: 'Futsal', icon: '⚽' },
  tenismesa: { name: 'Ténis de mesa', icon: '🏓' },
  badminton: { name: 'Badminton', icon: '🏸' },
  futamericano: { name: 'Futebol Americano', icon: '🏈' },
  basebol: { name: 'Basebol', icon: '⚾' },
  raguebi: { name: 'Râguebi', icon: '🏉' },
  criquete: { name: 'Críquete', icon: '🏏' },
  boxe: { name: 'Boxe', icon: '🥊' },
  mma: { name: 'MMA', icon: '🥋' },
  golfe: { name: 'Golfe', icon: '⛳' },
  aussierules: { name: 'Futebol Australiano', icon: '🦘' },
  ciclismo: { name: 'Ciclismo', icon: '🚴' },
  snooker: { name: 'Snooker', icon: '🎱' },
  hoqueicampo: { name: 'Hóquei em Campo', icon: '🏑' },
  polo: { name: 'Polo Aquático', icon: '🤽' },
  squash: { name: 'Squash', icon: '🎾' },
  lacrosse: { name: 'Lacrosse', icon: '🥍' },
  formula1: { name: 'Fórmula 1', icon: '🏎️' },
  motogp: { name: 'MotoGP', icon: '🏍️' },
  bowling: { name: 'Bowling', icon: '🎳' },
  rugbyunion: { name: 'Rugby Union', icon: '🏉' },
  floorball: { name: 'Floorball', icon: '🏑' },
  voleipraia: { name: 'Voleibol de Praia', icon: '🏐' },
  futpraia: { name: 'Futebol de Praia', icon: '⚽' },
  bandy: { name: 'Bandy', icon: '🏒' },
  gaelico: { name: 'Futebol Gaélico', icon: '🏐' },
  hurling: { name: 'Hurling', icon: '🏑' },
  netball: { name: 'Netball', icon: '🏐' },
  pesapallo: { name: 'Pesäpallo', icon: '⚾' },
  kabaddi: { name: 'Kabaddi', icon: '🤼' },
  curling: { name: 'Curling', icon: '🥌' },
  xadrez: { name: 'Xadrez', icon: '♟️' },
  esqui: { name: 'Desportos de Inverno', icon: '⛷️' },
  motorismo: { name: 'Desportos Motorizados', icon: '🏁' },
  softbol: { name: 'Softbol', icon: '🥎' },
  cavalos: { name: 'Corridas de Cavalos', icon: '🏇' },
  atletismo: { name: 'Atletismo', icon: '🏃' },
  basquete3x3: { name: 'Basquetebol 3x3', icon: '🏀' },
  surf: { name: 'Surf', icon: '🏄' },
  sumo: { name: 'Sumo', icon: '🤼' },
  vela: { name: 'Vela', icon: '⛵' },
  padel: { name: 'Padel', icon: '🎾' },
};
/** Sport icons (filter tiles): Phosphor Icons (bold, MIT) as "P:" paths on a 256 grid, "F:" the same
 * with a line under it (futsal), "S:" filled shapes and plain strings line drawings on a 24 grid. */
const SPORT_SVG = {
  popular: 'S:<rect x="3.5" y="3.5" width="4.4" height="4.4" rx=".8"/><rect x="9.8" y="3.5" width="4.4" height="4.4" rx=".8"/><rect x="16.1" y="3.5" width="4.4" height="4.4" rx=".8"/><rect x="3.5" y="9.8" width="4.4" height="4.4" rx=".8"/><rect x="9.8" y="9.8" width="4.4" height="4.4" rx=".8"/><rect x="16.1" y="9.8" width="4.4" height="4.4" rx=".8"/><rect x="3.5" y="16.1" width="4.4" height="4.4" rx=".8"/><rect x="9.8" y="16.1" width="4.4" height="4.4" rx=".8"/><rect x="16.1" y="16.1" width="4.4" height="4.4" rx=".8"/>',
  futebol: 'P:M128,20A108,108,0,1,0,236,128,108.12,108.12,0,0,0,128,20Zm71.88,151.42h-24L166.1,158l11.3-32.94L193.15,120l18.6,14.26A83.42,83.42,0,0,1,199.88,171.42ZM44.25,134.21,62.85,120l15.75,5.11L89.9,158l-9.75,13.42h-24A83.42,83.42,0,0,1,44.25,134.21ZM111.85,148l-9.54-27.77L128,102.56l25.69,17.67L144.15,148Zm80.66-73.73-6.78,22.85-15.81,5.14L140,81.69V65.46l21.22-14.59A84.27,84.27,0,0,1,192.51,74.27ZM94.78,50.87,116,65.46V81.69L86.08,102.26,70.27,97.12,63.49,74.27A84.27,84.27,0,0,1,94.78,50.87Zm13.58,158.79-8.62-24.37L109.39,172h37.22l9.65,13.29-8.62,24.37a83.59,83.59,0,0,1-39.28,0Z',
  futsal: 'F:M128,20A108,108,0,1,0,236,128,108.12,108.12,0,0,0,128,20Zm71.88,151.42h-24L166.1,158l11.3-32.94L193.15,120l18.6,14.26A83.42,83.42,0,0,1,199.88,171.42ZM44.25,134.21,62.85,120l15.75,5.11L89.9,158l-9.75,13.42h-24A83.42,83.42,0,0,1,44.25,134.21ZM111.85,148l-9.54-27.77L128,102.56l25.69,17.67L144.15,148Zm80.66-73.73-6.78,22.85-15.81,5.14L140,81.69V65.46l21.22-14.59A84.27,84.27,0,0,1,192.51,74.27ZM94.78,50.87,116,65.46V81.69L86.08,102.26,70.27,97.12,63.49,74.27A84.27,84.27,0,0,1,94.78,50.87Zm13.58,158.79-8.62-24.37L109.39,172h37.22l9.65,13.29-8.62,24.37a83.59,83.59,0,0,1-39.28,0Z',
  andebol: 'P:M128,20A108,108,0,1,0,236,128,108.12,108.12,0,0,0,128,20Zm71.88,151.42h-24L166.1,158l11.3-32.94L193.15,120l18.6,14.26A83.42,83.42,0,0,1,199.88,171.42ZM44.25,134.21,62.85,120l15.75,5.11L89.9,158l-9.75,13.42h-24A83.42,83.42,0,0,1,44.25,134.21ZM111.85,148l-9.54-27.77L128,102.56l25.69,17.67L144.15,148Zm80.66-73.73-6.78,22.85-15.81,5.14L140,81.69V65.46l21.22-14.59A84.27,84.27,0,0,1,192.51,74.27ZM94.78,50.87,116,65.46V81.69L86.08,102.26,70.27,97.12,63.49,74.27A84.27,84.27,0,0,1,94.78,50.87Zm13.58,158.79-8.62-24.37L109.39,172h37.22l9.65,13.29-8.62,24.37a83.59,83.59,0,0,1-39.28,0Z',
  basquetebol: 'P:M128,20A108,108,0,1,0,236,128,108.12,108.12,0,0,0,128,20ZM60,177.28A83.59,83.59,0,0,1,44.87,140H75.14A83.1,83.1,0,0,1,60,177.28ZM44.87,116A83.59,83.59,0,0,1,60,78.72,83.1,83.1,0,0,1,75.14,116ZM116,211.13a83.63,83.63,0,0,1-39-16.46A106.94,106.94,0,0,0,99.34,140H116ZM116,116H99.34A106.94,106.94,0,0,0,77,61.33a83.63,83.63,0,0,1,39-16.46Zm80-37.28A83.59,83.59,0,0,1,211.13,116H180.86A83.1,83.1,0,0,1,196,78.72ZM140,211.13V140h16.66A106.94,106.94,0,0,0,179,194.67,83.63,83.63,0,0,1,140,211.13ZM156.66,116H140V44.87a83.63,83.63,0,0,1,39,16.46A106.94,106.94,0,0,0,156.66,116ZM196,177.28A83.1,83.1,0,0,1,180.86,140h30.27A83.59,83.59,0,0,1,196,177.28Z',
  voleibol: 'P:M128,20A108,108,0,1,0,236,128,108.12,108.12,0,0,0,128,20ZM96.83,50a83.49,83.49,0,0,1,17.92-5A84,84,0,0,1,161.26,116H134.93Zm38.1,90h76.2a83.37,83.37,0,0,1-4.69,18,84.07,84.07,0,0,1-84.68,4.79Zm76.2-24H185.29a107.43,107.43,0,0,0-14.4-49.71A108.71,108.71,0,0,0,159.5,50.15,84.21,84.21,0,0,1,211.13,116ZM76.07,62.05,89,84.39a107.44,107.44,0,0,0-35.85,37.32,108.9,108.9,0,0,0-8.28,18A83.65,83.65,0,0,1,76.07,62.05ZM62.79,180.87A84,84,0,0,1,101,105.2L114.14,128,76.07,194A84.68,84.68,0,0,1,62.79,180.87Zm34,25.11,12.92-22.37A107.41,107.41,0,0,0,160,196a109,109,0,0,0,19.59-1.78A83.72,83.72,0,0,1,96.83,206Z',
  tenis: '<circle cx="12" cy="12" r="9"/><path d="M6 5.3a9 9 0 0 1 0 13.4M18 5.3a9 9 0 0 0 0 13.4"/>',
  hoquei: '<path d="M18.5 3l-6.2 15.2a2 2 0 0 1-1.9 1.3H6.5a1.5 1.5 0 0 1 0-3h3l5.6-13.5"/><ellipse cx="5" cy="11" rx="2.4" ry="1.2"/>',
  dardos: 'P:M229.26,90.4a108,108,0,0,1-177.63,114A108,108,0,0,1,195.41,43.63l20.1-20.11a12,12,0,0,1,17,17l-96,96a12,12,0,1,1-17-17l24-24a36,36,0,1,0,19.76,39.65,12,12,0,0,1,23.53,4.74,60,60,0,1,1-25.73-62L178.3,60.74a84,84,0,1,0,28.46,38,12,12,0,1,1,22.5-8.35Z',
  tenismesa: 'P:M243.93,195.71a20,20,0,0,0-8-14.41L203,155.17l12.1-12.1a43.66,43.66,0,0,0,12.11-39.4,103.52,103.52,0,0,0-36.81-60.23A106.19,106.19,0,0,0,122.52,20,104.29,104.29,0,0,0,20,122.52a106.17,106.17,0,0,0,23.43,67.85,103.52,103.52,0,0,0,60.23,36.81,43.64,43.64,0,0,0,39.39-12.11L155.17,203l26.13,32.95a20,20,0,0,0,14.41,8c.55,0,1.1.07,1.66.07a20,20,0,0,0,14.13-5.86l26.64-26.64A19.94,19.94,0,0,0,243.93,195.71ZM44,122.86C44.6,80,80,44.6,122.86,44a81.92,81.92,0,0,1,65.2,31L75,188.06a81.92,81.92,0,0,1-31-65.2ZM197.71,218l-32.1-40.49A12,12,0,0,0,156.9,173l-.69,0a12,12,0,0,0-8.49,3.51L126.09,198.1h0a19.72,19.72,0,0,1-17.75,5.54,76.28,76.28,0,0,1-11.68-3.33L200.31,96.66a76.28,76.28,0,0,1,3.33,11.68,19.72,19.72,0,0,1-5.54,17.75l-21.63,21.63a12,12,0,0,0,1,17.89L218,197.71Z',
  badminton: '<path d="M8 14l-3-9 4 1 3-3 3 3 4-1-3 9z"/><path d="M8 14h8M9 14v2a3 3 0 0 0 6 0v-2"/>',
  futamericano: '<ellipse cx="12" cy="12" rx="10" ry="5.6" transform="rotate(-45 12 12)"/><path d="M9.5 14.5l5-5M10.3 11.7l2 2M12.3 9.7l2 2"/>',
  basebol: '<circle cx="12" cy="12" r="9"/><path d="M7 4.6a9 9 0 0 1 0 14.8M17 4.6a9 9 0 0 0 0 14.8M5.2 9h2.6M5.2 15h2.6M16.2 9h2.6M16.2 15h2.6"/>',
  raguebi: '<ellipse cx="12" cy="12" rx="10" ry="6"/><path d="M2.6 12h18.8M9 10.3v3.4M12 10.3v3.4M15 10.3v3.4"/>',
  criquete: '<path d="M14.5 3.5l3 3-9 9-3-3z"/><path d="M5.5 12.5l-2.5 2.5 3 3 2.5-2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
  boxe: '<path d="M7 11V8a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v5a5 5 0 0 1-5 5H9.5A3.5 3.5 0 0 1 6 14.5V13a2 2 0 0 1 1-2z"/><path d="M7 11h5a2 2 0 0 1 0 4H9M8 18v3h9v-3"/>',
  mma: '<path d="M8.3 3h7.4L21 8.3v7.4L15.7 21H8.3L3 15.7V8.3z"/><path d="M8 12h8M12 8v8"/>',
  resultados: 'P:M229,45a12,12,0,0,0-12.85,1.84c-24.71,21.41-44.53,13.31-74.82-1.68C113.19,31.27,78.17,13.94,40.14,46.88A12,12,0,0,0,36,56V224a12,12,0,0,0,24,0V181.71c22.84-17.13,42.1-9.11,70.68,5,16.23,8,34.74,17.2,54.8,17.2,14.72,0,30.28-4.94,46.38-18.88A12,12,0,0,0,236,176V56A12,12,0,0,0,229,45ZM185.48,83.91A63,63,0,0,0,212,78.08v32.15c-11,8.26-21.2,10.67-32,9.37V83.66C181.81,83.81,183.64,83.91,185.48,83.91ZM156,78.08v34.09c-4.64-2-9.5-4.4-14.68-7A255.21,255.21,0,0,0,116,93.83V59.75c4.64,2,9.5,4.4,14.68,7A252.91,252.91,0,0,0,156,78.08ZM92,52.32V88.24a63.33,63.33,0,0,0-32,5.61V61.68C71,53.42,81.2,51,92,52.32ZM86.52,148A63,63,0,0,0,60,153.86V121.7c11-8.25,21.2-10.66,32-9.36v35.94C90.19,148.13,88.36,148,86.52,148ZM116,153.86V119.77c4.64,2,9.5,4.4,14.68,7A252.91,252.91,0,0,0,156,138.1v34.09c-4.64-2.05-9.5-4.4-14.68-7A250.66,250.66,0,0,0,116,153.86Zm64,25.76V143.68c1.81.14,3.64.24,5.48.24A62.85,62.85,0,0,0,212,138.07v32.19C201,178.52,190.8,180.92,180,179.62Z',
};
function sportIcon(k) {
  const colour = colourSportIcon(k);
  if (colour) return colour;
  const v = SPORT_SVG[k];
  // Sports with no drawn icon of their own fall back to their emoji, not to the football.
  if (!v) return `<span class="sport-emoji" aria-hidden="true">${SPORT_META[k]?.icon || '🏆'}</span>`;
  const kind = v.slice(0, 2);
  if (kind === 'P:' || kind === 'F:') {
    const paths = v.slice(2).split('|').map((d) => `<path d="${d}"/>`).join('');
    return kind === 'P:' ? `<svg viewBox="0 0 256 256" width="30" height="30" fill="currentColor" aria-hidden="true">${paths}</svg>`
      : `<svg viewBox="0 0 256 256" width="30" height="30" fill="currentColor" aria-hidden="true"><g transform="translate(30 10) scale(.766)">${paths}</g><rect x="44" y="226" width="168" height="18" rx="9"/></svg>`;
  }
  if (kind === 'S:') return `<svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor" aria-hidden="true">${v.slice(2)}</svg>`;
  return `<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${v}</svg>`;
}
/** A sport's colour icon at a given size (lists, headings, menu), its emoji when it has none. */
const sportBadge = (k, size = 18) => colourSportIcon(k, size) || SPORT_META[k]?.icon || '🏆';
// The tennis mini court (live tracker) is hidden for now; true shows it again (its code is kept).
const TENNIS_COURT = false;
// Site sport → the 3D court engine's sport name (public/court3d.js).
const SPORT3D = { tenis: 'tennis', basquetebol: 'basketball', criquete: 'cricket' };
const CODE_LABEL = { 1: 'Casa', X: 'Empate', 2: 'Fora' };
const TX_LABEL = {
  deposit: 'Depósito', withdrawal: 'Levantamento', withdrawal_refund: 'Levantamento devolvido',
  casino_out: 'Para o casino', casino_in: 'Do casino',
  bet: 'Aposta', payout: 'Prémio', refund: 'Reembolso', bonus_convert: 'Bónus convertido', chargeback: 'Depósito revertido',
  cashout: 'Cash out', casino_bet: 'Casino (aposta)', casino_win: 'Casino (ganho)', free_spin_win: 'Ganhos de Free Spins', vip_reward: 'Recompensa VIP', race_prize: 'Prémio de corrida',
};
const STATUS_LABEL = {
  open: 'Em aberto', won: 'Ganha', lost: 'Perdida', void: 'Anulada', cashout: 'Cash out', pending: 'Pendente', approved: 'Aprovado',
  rejected: 'Rejeitado', scheduled: 'Agendado', live: 'Ao vivo', finished: 'Terminado', cancelled: 'Cancelado',
};

const state = {
  user: null,
  config: null,
  events: [],
  eventsLoaded: false,
  casino: { enabled: false, games: [], providers: [], loaded: false },
  casinoHeroGames: [], casinoHeroLoading: false, casinoHeroAt: 0,
  casinoFilter: { provider: '', category: '', q: '' },
  casinoBlocks: 4, // how many lobby row-blocks are shown (CASINO_ROW_BLOCK); grows as the page scrolls
  casinoSession: null, casinoGame: null,
  fsExpanded: false,
  liveTv: false, liveSport: '',
  leagueTree: null, sideOpen: {}, leagueView: null, sportsSideQuery: '',
  casinoRewards: null, casinoRewardsAt: 0, casinoRewardsLoading: false, casinoRewardsUserId: null,
  match: { id: null, data: null, extras: null, insights: null, picks: null, statTab: 'aovivo', tab: 'mercados', cat: 'todos', view: 'tracker', es: null, timer: null, ball: null, trail: [], actions: [], live: null, streaming: false, momHalf: 'auto' },
  slip: loadSlip(), builder: loadBuilder(), featured: null,
  promos: null, campaigns: null, freebetId: null,
  mode: 'single',
  sport: '',
  previousOdds: new Map(),
};

// ---------- utilities ----------

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(Number(n) || 0);
const fmtOdds = (n) => Number(n).toFixed(2);
const initials = (name) => String(name || 'U').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

function fmtWhen(iso) {
  const d = new Date(iso);
  const time = d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
  const today = new Date();
  const tomorrow = new Date(Date.now() + 86_400_000);
  if (d.toDateString() === today.toDateString()) return `Hoje ${time}`;
  if (d.toDateString() === tomorrow.toDateString()) return `Amanhã ${time}`;
  // Within the coming week: the weekday ("Dom 01:45"), one word like "Hoje" / "Amanhã"; later, the date.
  const days = (d - today) / 86_400_000;
  if (days > 0 && days < 6) {
    const wd = d.toLocaleDateString('pt-PT', { weekday: 'short' }).replace('.', '');
    return `${wd.charAt(0).toUpperCase()}${wd.slice(1, 3)} ${time}`;
  }
  return `${d.toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit' })} ${time}`;
}
const fmtDateTime = (iso) => (iso ? new Date(iso).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const fmtDateShort = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');

function toLocalInput(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function loadSlip() {
  try {
    const v = JSON.parse(localStorage.getItem('bet62_slip') || '[]');
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}
function saveSlip() {
  try {
    localStorage.setItem('bet62_slip', JSON.stringify(state.slip));
    if (state.builder) localStorage.setItem('bet62_builder', JSON.stringify(state.builder)); else localStorage.removeItem('bet62_builder');
  } catch { /* storage unavailable */ }
}
function loadBuilder() {
  try { const v = JSON.parse(localStorage.getItem('bet62_builder') || 'null'); return v && Array.isArray(v.legs) ? v : null; } catch { return null; }
}

// The same read asked twice at once (a poll and a render) goes to the server once.
const inflight = new Map();
/**
 * One API call. A read gives up after `timeoutMs` and, when the network failed (not the server),
 * is tried once more; a write is never repeated (it could be applied twice).
 */
// Site visits for the admin dashboard: an anonymous id kept in this browser (no personal data), the page
// shown (its first part: desporto, casino, jogo…) and whether it is a new view or the open page's heartbeat.
const visitorId = (() => {
  const fresh = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
  try { let v = localStorage.getItem('bet62_v'); if (!v || !/^[a-z0-9]{8,40}$/.test(v)) { v = fresh(); localStorage.setItem('bet62_v', v); } return v; } catch { return fresh(); }
})();
function visitBeacon(view) {
  const page = (location.hash.replace(/^#\/?/, '').split(/[/?]/)[0] || 'inicio').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30) || 'inicio';
  fetch('/api/visit', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ v: visitorId, p: page, view }) }).catch(() => {});
}

function api(path, { method = 'GET', body, timeoutMs = method === 'GET' ? 15_000 : 30_000 } = {}) {
  if (method !== 'GET') return apiOnce(path, { method, body, timeoutMs });
  if (inflight.has(path)) return inflight.get(path);
  const p = apiOnce(path, { method, timeoutMs })
    .catch((err) => (err.network ? new Promise((r) => setTimeout(r, 600)).then(() => apiOnce(path, { method, timeoutMs })) : Promise.reject(err)))
    .finally(() => inflight.delete(path));
  inflight.set(path, p);
  return p;
}

async function apiOnce(path, { method = 'GET', body, timeoutMs = 15_000 } = {}) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), timeoutMs) : null;
  let res;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctl?.signal,
    });
  } catch (cause) {
    const err = new Error(ctl?.signal.aborted ? 'O servidor demorou demasiado a responder. Tente novamente.' : 'Sem ligação. Verifique a internet e tente novamente.');
    err.network = true;
    err.cause = cause;
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    const err = new Error(data?.error || 'Ocorreu um erro. Tente novamente.');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

function toast(title, msg = '', type = 'ok') {
  const el = document.createElement('div');
  el.className = `toast${type === 'error' ? ' error' : ''}`;
  el.innerHTML = `<strong>${esc(title)}</strong>${msg ? `<span>${esc(msg)}</span>` : ''}`;
  $('#toastWrap').append(el);
  setTimeout(() => el.remove(), 4200);
}

// ---------- modal ----------

function openModal(title, bodyHtml, { wide = false } = {}) {
  const modal = $('#modal');
  modal.className = `modal${wide ? ' wide' : ''}`;
  modal.innerHTML = `<div class="modal-head"><h2>${esc(title)}</h2><button class="modal-close" data-action="close-modal" aria-label="Fechar">×</button></div><div class="modal-body">${bodyHtml}</div>`;
  $('#modalBackdrop').classList.remove('hidden');
  setTimeout(() => $('input', modal)?.focus(), 30);
}
function closeModal() {
  $('#modalBackdrop').classList.add('hidden');
  $('#modal').innerHTML = '';
}
// Email confirmation: a code entry shown when a deposit is blocked for an unverified email.
function openEmailVerify() {
  openModal('Confirme o seu email', `<div class="email-verify">
      <p>Enviámos um código de 6 dígitos para <b>${esc(state.user?.email || 'o seu email')}</b>. Introduza-o para ativar a conta e poder depositar.</p>
      <input id="emailCode" inputmode="numeric" maxlength="6" placeholder="000000" autocomplete="one-time-code" class="ev-input">
      <div class="form-actions"><button class="primary-btn" data-action="email-verify">Confirmar</button><button class="ghost-btn" data-action="email-resend">Reenviar código</button></div>
      <p class="muted ev-msg" id="emailVerifyMsg"></p>
    </div>`);
}

/**
 * Asks every registered player whether they want promotions by email and SMS (those from before the
 * sign-up box, or who never answered); a "not now" is asked again 30 days later. Closing the window
 * asks again on a later visit. Only those who say yes receive the campaigns.
 */
const PROMO_ASK_AGAIN_MS = 30 * 86_400_000;
function askPromos() {
  const u = state.user;
  if (!u || u.role !== 'user' || state.promoAsked || u.prefs?.notifyPromos) return;
  if (u.prefs?.promoAsked && u.promoAskedAt && Date.now() - Date.parse(u.promoAskedAt) < PROMO_ASK_AGAIN_MS) return;
  if (u.excludedUntil && new Date(u.excludedUntil) > new Date()) return;
  if (!$('#modalBackdrop').classList.contains('hidden') || playingCasino()) return;
  state.promoAsked = true;
  openModal('Promoções e bónus', `<div class="promo-ask">
    <div class="promo-ask-icon">🎁</div>
    <p><b>Quer receber as nossas promoções por email${u.phone ? ' e SMS' : ''}?</b></p>
    <p class="muted">FreeBets, Free Spins, bónus de depósito e odds aumentadas — só para quem aceita. Pode desligar a qualquer momento em Perfil → Notificações.</p>
    <div class="promo-ask-acts"><button class="outline-btn" data-action="promo-answer" data-yes="0">Agora não</button><button class="primary-btn" data-action="promo-answer" data-yes="1">Sim, quero receber</button></div>
  </div>`);
}

// ---------- passkeys: "entrar com a cara / impressão digital" (WebAuthn) ----------
// The device (Face ID / Touch ID / Windows Hello) checks the biometric and signs a challenge; the biometric
// never leaves the phone. See server/webauthn.js. These helpers convert between the browser's ArrayBuffers
// and the base64url strings the API uses.
const wbToB64url = (buf) => {
  let s = '';
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const wbFromB64url = (str) => {
  const s = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
};
const passkeySupported = () => !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create);
let platformAuthOK = false; // a built-in biometric (Face ID / fingerprint) is present on this device
async function detectPlatformAuth() {
  try { platformAuthOK = passkeySupported() && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); }
  catch { platformAuthOK = false; }
  return platformAuthOK;
}
// A passkey is set up AND the device can use it — so a quick face unlock on return is possible.
const passkeyReady = () => platformAuthOK && !!state.user?.hasPasskey;

async function enrollPasskey(label) {
  if (!passkeySupported()) throw new Error('Este dispositivo não suporta chaves de acesso.');
  const opt = await api('/api/me/passkey/options', { method: 'POST', body: {} });
  const cred = await navigator.credentials.create({
    publicKey: {
      challenge: wbFromB64url(opt.challenge),
      rp: opt.rp,
      user: { id: wbFromB64url(opt.user.id), name: opt.user.name, displayName: opt.user.displayName },
      pubKeyCredParams: opt.pubKeyCredParams,
      authenticatorSelection: opt.authenticatorSelection,
      attestation: opt.attestation,
      timeout: opt.timeout,
      excludeCredentials: (opt.excludeCredentials || []).map((c) => ({ type: c.type, id: wbFromB64url(c.id) })),
    },
  });
  if (!cred) throw new Error('Registo cancelado.');
  const r = cred.response;
  const { passkeys } = await api('/api/me/passkey/register', {
    method: 'POST',
    body: {
      label,
      credential: { id: cred.id, response: {
        attestationObject: wbToB64url(r.attestationObject),
        clientDataJSON: wbToB64url(r.clientDataJSON),
        transports: r.getTransports ? r.getTransports() : [],
      } },
    },
  });
  if (state.user) state.user.hasPasskey = true;
  return passkeys;
}

// Remember the last account used on this device, so the Face ID prompt targets only that email (the phone
// shows just that passkey, not every account saved for the site).
const LAST_EMAIL = 'bet62.lastEmail';
const rememberEmail = (e) => { try { if (e) localStorage.setItem(LAST_EMAIL, e); } catch { /* private mode */ } };
const rememberedEmail = () => { try { return localStorage.getItem(LAST_EMAIL) || ''; } catch { return ''; } };

async function passkeyLogin(email) {
  if (!passkeySupported()) throw new Error('Este dispositivo não suporta chaves de acesso.');
  const opt = await api('/api/auth/passkey/options', { method: 'POST', body: email ? { email } : {} });
  const cred = await navigator.credentials.get({
    publicKey: {
      challenge: wbFromB64url(opt.challenge),
      rpId: opt.rpId,
      userVerification: opt.userVerification,
      timeout: opt.timeout,
      allowCredentials: (opt.allowCredentials || []).map((c) => ({ type: c.type, id: wbFromB64url(c.id) })),
    },
  });
  if (!cred) throw new Error('Autenticação cancelada.');
  const r = cred.response;
  const { user } = await api('/api/auth/passkey/login', {
    method: 'POST',
    body: { credential: { id: cred.id, response: {
      authenticatorData: wbToB64url(r.authenticatorData),
      clientDataJSON: wbToB64url(r.clientDataJSON),
      signature: wbToB64url(r.signature),
      userHandle: r.userHandle ? wbToB64url(r.userHandle) : null,
    } } },
  });
  rememberEmail(user.email);
  return user;
}

// After signing in (by password) once, offer to set up Face ID so the next time is one tap. Asked once per
// account per device; "agora não" is remembered so we do not nag.
const ENROLL_ASKED = 'bet62.pkAsked';
function enrollAskedKey() { return `${ENROLL_ASKED}.${state.user?.id || '?'}`; }
function hasAskedEnroll() { try { return localStorage.getItem(enrollAskedKey()) === '1'; } catch { return false; } }
function markAskedEnroll() { try { localStorage.setItem(enrollAskedKey(), '1'); } catch { /* private mode */ } }
let pkStale = false; // a passkey login just failed because the server has no matching key → re-offer setup
function maybeOfferEnroll(force = false) {
  if (!state.user || state.user.role !== 'user') return;
  if (!platformAuthOK || state.user.hasPasskey || (!force && hasAskedEnroll())) return;
  if (!$('#modalBackdrop').classList.contains('hidden') || playingCasino()) return;
  openModal('Entrar mais rápido', `<div class="pk-offer">
      <div class="pk-face" aria-hidden="true">🙂</div>
      <h3>Ative o Face ID / impressão digital</h3>
      <p class="muted">Da próxima vez entra num toque, sem escrever o email nem a palavra-passe. A sua biometria fica no dispositivo — nunca é enviada para a BET62.</p>
      <div class="pk-offer-acts">
        <button class="outline-btn" data-action="pk-skip">Agora não</button>
        <button class="primary-btn" data-action="pk-enroll">Ativar</button>
      </div>
    </div>`);
}

// ---------- inactivity lock + face unlock ----------
// After a while idle, the session is closed and a lock screen takes over. Coming back shows only the face
// unlock; the email/password appear after three failed tries. Opening the app after a very long time asks
// for the password up front, still with face as an alternative.
const LOCK_IDLE_MS = 15 * 60_000;   // close the session after this long with no activity
const LOCK_LONG_MS = 8 * 3_600_000; // "a very long time" away → ask for the password first
const LAST_SEEN = 'bet62.lastSeen';
let lastActive = Date.now();
let lockShown = false;
let faceFails = 0;
function touchActivity() {
  lastActive = Date.now();
  try { if (state.user) localStorage.setItem(LAST_SEEN, String(Date.now())); } catch { /* private mode */ }
}
function lastSeenAgo() {
  try { const t = Number(localStorage.getItem(LAST_SEEN) || 0); return t ? Date.now() - t : 0; } catch { return 0; }
}
// Lock whenever the account is idle long enough AND a passkey makes the return a single tap (so we never
// trap a player who has not set Face ID up behind a password every 15 minutes).
function maybeLock() {
  if (lockShown || !state.user || playingCasino()) return;
  if (!passkeyReady()) return;
  if (Date.now() - lastActive >= LOCK_IDLE_MS) lockNow(lastSeenAgo() >= LOCK_LONG_MS ? 'long' : 'idle');
}
async function lockNow(reason) {
  if (lockShown || !state.user) return;
  lockShown = true;
  faceFails = 0;
  rememberEmail(state.user.email); // so the unlock face prompt shows only this account
  // Close the server session: while locked, nothing is reachable without unlocking again.
  await api('/api/auth/logout', { method: 'POST', body: {} }).catch(() => {});
  state.user = null;
  updateHeader();
  renderLock(reason);
}
function renderLock(reason) {
  let el = $('#lockScreen');
  if (!el) { el = document.createElement('div'); el.id = 'lockScreen'; document.body.append(el); }
  const showPass = reason === 'long' || !platformAuthOK;
  el.className = 'lock-screen';
  el.innerHTML = `
    <div class="lock-card">
      <div class="lock-logo">BET<span>62</span></div>
      <div class="lock-face" aria-hidden="true">${platformAuthOK ? '🙂' : '🔒'}</div>
      <h2 class="lock-title">Sessão bloqueada</h2>
      <p class="lock-sub">${platformAuthOK ? 'Desbloqueie com o seu rosto ou impressão digital.' : 'Inicie sessão para continuar.'}</p>
      ${platformAuthOK ? '<button class="primary-btn btn-block lock-face-btn" data-action="lock-face">Desbloquear</button>' : ''}
      <div class="lock-pass ${showPass ? '' : 'hidden'}">
        <div class="lock-or">${platformAuthOK ? 'ou com email e palavra-passe' : ''}</div>
        <form data-form="unlock" novalidate>
          <div class="form-error hidden"></div>
          <div class="field"><label>Email</label><input name="email" type="email" required autocomplete="email" placeholder="nome@email.com"></div>
          <div class="field"><label>Palavra-passe</label><input name="password" type="password" required autocomplete="current-password" placeholder="••••••••"></div>
          <input name="code" type="hidden">
          <button class="outline-btn btn-block">Entrar</button>
        </form>
      </div>
    </div>`;
  document.body.classList.add('locked');
  if (platformAuthOK && reason !== 'long') setTimeout(tryUnlockFace, 350); // the face prompt opens on its own
}
async function tryUnlockFace() {
  const el = $('#lockScreen');
  const btn = el?.querySelector('.lock-face-btn');
  if (btn) btn.disabled = true;
  try {
    const user = await passkeyLogin(rememberedEmail());
    finishUnlock(user);
  } catch (err) {
    faceFails++;
    if (btn) btn.disabled = false;
    // Three misses (or the device cannot do it): reveal the email + palavra-passe.
    if (faceFails >= 3) {
      const pass = el?.querySelector('.lock-pass');
      pass?.classList.remove('hidden');
      const sub = el?.querySelector('.lock-sub');
      if (sub) sub.textContent = 'Não foi possível reconhecer. Use o email e a palavra-passe.';
    } else if (err?.message && err.name !== 'NotAllowedError') {
      const sub = el?.querySelector('.lock-sub');
      if (sub) sub.textContent = err.message;
    }
  }
}
function finishUnlock(user) {
  state.user = user;
  rememberEmail(user.email);
  lockShown = false;
  faceFails = 0;
  touchActivity();
  document.body.classList.remove('locked');
  $('#lockScreen')?.remove();
  updateHeader(); renderSlip(); render({ keepScroll: true });
  toast('Sessão desbloqueada', `Bem-vindo de volta, ${user.name.split(' ')[0]}.`);
}

function openAuth(mode) {
  if (mode === 'register') {
    const max = new Date();
    max.setFullYear(max.getFullYear() - 18);
    openModal('Criar conta', `
      <form data-form="register" novalidate>
        <div class="form-error hidden"></div>
        <div data-reg-step="1">
          <div class="field"><label>Nome completo</label><input name="name" required autocomplete="name" placeholder="Nome e apelido"></div>
          <div class="form-grid">
            <div class="field"><label>Email</label><input name="email" type="email" required autocomplete="email" placeholder="nome@email.com"></div>
            <div class="field"><label>Data de nascimento</label><input name="birthdate" type="date" required max="${max.toISOString().slice(0, 10)}"></div>
          </div>
          <div class="form-grid">
            <div class="field"><label>Nacionalidade</label><input name="nationality" required placeholder="Portuguesa"></div>
            <div class="field"><label>Profissão</label><input name="profession" required placeholder="Ex.: Professor"></div>
          </div>
          <div class="field"><label>Telemóvel (recomendado)</label><input name="phone" autocomplete="tel" placeholder="+351 900 000 000"></div>
          <button type="button" class="primary-btn btn-block" data-reg-next>SEGUINTE</button>
        </div>
        <div data-reg-step="2" class="hidden">
          <div class="form-grid">
            <div class="field"><label>País de residência</label><input name="country" required placeholder="Portugal"></div>
            <div class="field"><label>Código postal</label><input name="postalCode" required inputmode="numeric" placeholder="0000-000"></div>
          </div>
          <div class="field"><label>Morada completa</label><input name="address" required placeholder="Rua, número, andar, localidade"></div>
          <div class="form-grid">
            <div class="field"><label>Nº Cartão de Cidadão / passaporte</label><input name="idNumber" required placeholder="00000000 0 ZX0"></div>
            <div class="field"><label>NIF</label><input name="nif" required inputmode="numeric" maxlength="9" placeholder="123456789"></div>
          </div>
          <div class="field"><label>Palavra-passe</label><input name="password" type="password" minlength="8" required autocomplete="new-password" placeholder="mín. 8 caracteres"></div>
          <label class="check"><input name="acceptTerms" type="checkbox" required> <span>Tenho 18 anos ou mais e aceito os termos e condições e a política de privacidade.</span></label>
          <label class="check"><input name="promos" type="checkbox"> <span>Quero receber promoções e ofertas por email e SMS (pode desligar a qualquer momento).</span></label>
          <label class="check"><input name="bonus" type="checkbox" checked> <span>Deseja ativar o bónus de boas-vindas? (100 Free Spins no 1.º depósito de €20)</span></label>
          <div class="reg-actions">
            <button type="button" class="outline-btn" data-reg-back>Voltar</button>
            <button class="primary-btn">CRIAR CONTA</button>
          </div>
        </div>
      </form>
      <div class="modal-switch">Já tem conta? <button data-action="login">Entrar</button></div>`);
    // Two-step sign-up: the required fields of step 1 gate "Seguinte" before step 2 shows.
    const regForm = $('#modal form[data-form="register"]');
    const stepEls = $$('[data-reg-step]', regForm);
    const showStep = (i) => stepEls.forEach((s, n) => s.classList.toggle('hidden', n !== i));
    $('[data-reg-next]', regForm).addEventListener('click', () => {
      if ($$('[required]', stepEls[0]).every((el) => el.checkValidity() && el.reportValidity())) showStep(1);
    });
    $('[data-reg-back]', regForm).addEventListener('click', () => showStep(0));
  } else {
    const face = platformAuthOK;
    openModal('Entrar', `
      ${face ? `<div class="pk-login">
        <button class="primary-btn btn-block pk-login-btn" data-action="passkey-login"><span aria-hidden="true">🙂</span> Entrar com Face ID / impressão digital</button>
        <div class="pk-hint hidden" id="pkHint"></div>
        <div class="pk-login-or">ou com email e palavra-passe</div>
      </div>` : ''}
      <form data-form="login" novalidate class="${face ? 'pk-collapsed' : ''}">
        <div class="form-error hidden"></div>
        <div class="field"><label>Email</label><input name="email" type="email" required autocomplete="email" placeholder="nome@email.com"></div>
        <div class="field"><label>Palavra-passe</label><input name="password" type="password" required autocomplete="current-password" placeholder="••••••••"></div>
        <button class="primary-btn btn-block">ENTRAR</button>
      </form>
      <div class="modal-switch">Ainda não tem conta? <button data-action="register">Registar</button></div>`);
  }
}

function openSearch() {
  openModal('Pesquisar', `<input class="search-input" id="searchInput" placeholder="Equipa ou competição…" autocomplete="off"><div id="searchResults"></div>`, { wide: true });
  renderSearch('');
}
function toggleCasinoSearch(force) {
  const panel = $('#casinoSearchPanel');
  const input = $('#casinoHeaderSearch');
  if (!panel || !input) return;
  const open = force ?? panel.classList.contains('hidden');
  panel.classList.toggle('hidden', !open);
  $('#casinoSearchBtn')?.setAttribute('aria-expanded', String(open));
  if (open) {
    input.value = state.casinoFilter.q || '';
    setTimeout(() => input.focus(), 0);
  }
}
function renderSearch(q) {
  const box = $('#searchResults');
  if (!box) return;
  const term = q.trim().toLowerCase();
  const found = state.events.filter((e) => !term || `${e.home} ${e.away} ${e.competition}`.toLowerCase().includes(term)).slice(0, 12);
  box.innerHTML = found.length
    ? `<div class="comp-block">${found.map(eventRow).join('')}</div>`
    : '<div class="empty">Nenhum evento encontrado.</div>';
}

// ---------- event markup ----------

const isOpen = (e) => e.status === 'live' || (e.status === 'scheduled' && new Date(e.startTime) > new Date());
// An Early Win pick is the 1X2 team at Early Win's price: its button is apart from the plain 1X2's.
const inSlip = (selId, early = false) => state.slip.some((s) => s.selectionId === selId && !!s.early === early);
// A slip item's stable id: a WinHouse selection, or a BETBY player market (event + market + player).
const itemKey = (s) => (s.betby ? `bb:${s.eventId}:${s.betby.marketId}:${s.betby.player}` : `sel:${s.selectionId}`);
const BETBY_KIND_LABEL = { anytime_scorer: 'Marca a qualquer momento', scorer_2plus: 'Marca 2 ou mais', hattrick: 'Hat-trick', anytime_assist: 'Assistência', to_be_carded: 'Recebe cartão', to_be_sent_off: 'Expulso', first_scorer: 'Primeiro marcador', last_scorer: 'Último marcador' };

// In play, a favourite this short means the main market is as good as gone: the other markets are the bet.
const SHORT_FAVOURITE = 1.05;

function oddsButtons(e, { labels = 'code' } = {}) {
  const sels = e.selections;
  const open = sels.filter((s) => s.active);
  // The main market with an outcome missing (the feed priced only "2" of a moneyline — a lopsided game whose
  // favourite it does not price): never a lone button; the game's other markets instead.
  const incomplete = sels.length > 0 && !(sels.some((s) => s.code === '1') && sels.some((s) => s.code === '2'));
  if (e.status === 'live') {
    const mainGone = !open.length || open.length < sels.length || incomplete || open.some((s) => s.odds <= SHORT_FAVOURITE);
    // Main market closed or not worth it (a big lead), other markets open: straight to them.
    if (mainGone && e.marketCount > 0) return `<a class="odds-state bet-now" href="#/jogo/${e.id}">Aposte já</a>`;
    // Nothing open (goal, penalty, card, VAR…): suspended until the book reopens.
    if (!open.length) return `<div class="odds-state suspended" aria-disabled="true">${isShootout(e) ? 'Penáltis' : 'Suspenso'}</div>`;
  } else if (sels.length && (incomplete || !open.length)) {
    // Before the game, the same: a main market missing an outcome or all closed → the other markets, else a note.
    if (e.marketCount > 0 && isOpen(e)) return `<a class="odds-state bet-now" href="#/jogo/${e.id}">Aposte já</a>`;
    if (incomplete) return '<div class="odds-off">Apostas indisponíveis neste jogo</div>';
    return '<div class="odds-state suspended" aria-disabled="true">Suspenso</div>';
  }
  // No main market but others to bet on (pre-match too): straight to them, as in play.
  if (!sels.length && e.marketCount > 0 && isOpen(e)) return `<a class="odds-state bet-now" href="#/jogo/${e.id}">Aposte já</a>`;
  if (!sels.length) return '<div class="odds-off">Apostas indisponíveis neste jogo</div>';
  return `<div class="odds${sels.length === 2 ? ' two' : ''}">${sels.map((s) => {
    const prev = state.previousOdds.get(s.id);
    const move = prev && prev !== s.odds ? (s.odds > prev ? ' up' : ' down') : '';
    const locked = !s.active || !isOpen(e);
    const label = labels === 'name' ? (s.code === '1' ? tname(e, 'home') : s.code === '2' ? tname(e, 'away') : 'Empate') : s.code;
    return `<button class="odd-btn${inSlip(s.id) ? ' selected' : ''}${move}${locked ? ' locked' : ''}" data-sel="${s.id}" ${locked ? 'disabled' : ''}>
      <small>${esc(label)}</small>${locked ? '🔒' : fmtOdds(s.odds)}</button>`;
  }).join('')}</div>`;
}

/** Club badge from the data provider, falling back to initials (see the image error listener). */
// A team without a badge: its real kit picture, else a shirt in its real kit colours (both found
// with the badge, teamlogos.js);
// the house's colours for the clubs set in server/kits.js; a plain neutral shirt while none is known.
const SAFE_HEX = /^#[0-9a-f]{6}$/i;
function kitOf(name, kit) {
  const [a, b] = Array.isArray(kit) ? kit.filter((c) => SAFE_HEX.test(c)) : [];
  if (a) return [a, b || (a.toLowerCase() === '#ffffff' ? '#111827' : '#ffffff')];
  return ['#9aa4b1', '#d7dce3'];
}
// The shirt as if worn (200×206): shoulders that slope, sleeves angled down with a cuff, a fuller chest
// and a curved hem, lit like cloth over a body (light in the middle, shade at the sides and the hem,
// the inside of the collar). The banner one adds the folds and the badge; the small ones keep it simple.
const SHIRT_BODY = 'M70 15C57 19 42 23 31 30L7 76Q20 87 37 90L47 72C50 104 46 152 50 190Q100 203 150 190C154 152 150 104 153 72L163 90Q180 87 193 76L169 30C158 23 143 19 130 15C124 29 113 37 100 37S76 29 70 15Z';
const SHIRT_SLEEVES = 'M31 30L7 76Q20 87 37 90L47 72C47 58 43 44 31 30ZM169 30L193 76Q180 87 163 90L153 72C153 58 157 44 169 30Z';
const SHIRT_CUFFS = 'M7 76Q20 87 37 90L39 84Q22 81 10 70ZM193 76Q180 87 163 90L161 84Q178 81 190 70Z';
let jerseyN = 0;
function wornShirt(cls, [a, b], kit, { big = false, badge = '' } = {}) {
  const [kind, extra] = String((Array.isArray(kit) && kit[2]) || '').split(':');
  const id = `ks${++jerseyN}`;
  const pattern = !SAFE_HEX.test(extra || '') ? ''
    : kind === 'stripes' ? `<g clip-path="url(#${id}c)" fill="${extra}">${[58, 84, 110, 136].map((x) => `<rect x="${x}" y="0" width="13" height="210"/>`).join('')}</g>`
      : kind === 'sleeves' ? `<path d="${SHIRT_SLEEVES}" fill="${extra}"/>` : '';
  const folds = big ? '<g fill="none" stroke-linecap="round"><g stroke="#000" stroke-opacity=".16" stroke-width="2.2"><path d="M56 96C66 108 70 124 68 140"/><path d="M146 100C136 114 134 128 136 146"/><path d="M80 168C92 174 108 174 122 168"/></g>'
    + '<g stroke="#fff" stroke-opacity=".14" stroke-width="1.8"><path d="M60 92C70 104 74 120 72 136"/><path d="M84 172C96 177 108 177 118 173"/></g></g>' : '';
  const trim = big ? 7 : 11;
  return `<svg class="${cls}" viewBox="0 0 200 206" aria-hidden="true"><defs><clipPath id="${id}c"><path d="${SHIRT_BODY}"/></clipPath>
      <linearGradient id="${id}x" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".45"/><stop offset=".26" stop-color="#000" stop-opacity="0"/><stop offset=".46" stop-color="#fff" stop-opacity=".22"/><stop offset=".7" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".53"/></linearGradient>
      <radialGradient id="${id}r" cx=".38" cy=".3" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <linearGradient id="${id}y" x1="0" x2="0" y1="0" y2="1"><stop offset=".7" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient></defs>
    <path d="${SHIRT_BODY}" fill="${a}"/>${pattern}
    <g clip-path="url(#${id}c)"><path d="${SHIRT_SLEEVES}" fill="#000" opacity=".12"/><path d="${SHIRT_CUFFS}" fill="${b}"/>
      <rect width="200" height="210" fill="url(#${id}x)"/><rect width="200" height="210" fill="url(#${id}r)"/><rect width="200" height="210" fill="url(#${id}y)"/>
      <path d="M47 72C50 104 46 152 50 190M153 72C150 104 154 152 150 190" stroke="#000" stroke-opacity=".22" stroke-width="3" fill="none"/></g>
    ${folds}<path d="M76 16C82 26 90 30 100 30S118 26 124 16C118 22 110 25 100 25S82 22 76 16Z" fill="rgba(0,0,0,.5)"/>
    <path d="M70 15C76 29 87 37 100 37S124 29 130 15" fill="none" stroke="${b}" stroke-width="${trim}" stroke-linecap="round"/>${badge}
    <path d="${SHIRT_BODY}" fill="none" stroke="rgba(0,0,0,.4)" stroke-width="${big ? 2 : 5}" stroke-linejoin="round"/></svg>`;
}
// Pictures that failed to load: the next refresh draws their replacement straight away (no blink).
const BROKEN_IMG = new Set();
function teamBadge(logo, name, size = '', fallback = null, kit = null, alt = null) {
  if (logo && BROKEN_IMG.has(logo)) {
    if (alt && !BROKEN_IMG.has(alt)) { logo = alt; alt = null; }
    else if (fallback && !BROKEN_IMG.has(fallback)) { logo = fallback; fallback = null; size = `${size} flag`.trim(); }
    else logo = null;
  }
  // No badge: show nothing (just the team name) — no drawn shirt, no initials.
  if (!logo) return '';
  const cls = `team-icon${size ? ` ${size}` : ''}`;
  const kitAttr = kit === false ? ' data-kit="none"' : Array.isArray(kit) ? ` data-kit="${esc(kit.join(','))}"` : '';
  return `<div class="${cls} has-logo" data-initials="${esc(initials(name))}" data-name="${esc(name)}"${kitAttr}><img class="team-logo" src="${esc(logo)}" alt="" loading="lazy"${fallback ? ` data-fallback="${esc(fallback)}"` : ''}${alt && alt !== logo ? ` data-alt="${esc(alt)}"` : ''}></div>`;
}

// Flags as images (Windows does not draw flag emoji). The provider uses non-ISO codes for the
// home nations (darts): EN England, SX Scotland, WA/WL Wales.
const FLAG_CODE = { EN: 'gb-eng', SX: 'gb-sct', WA: 'gb-wls', WL: 'gb-wls' };
const flagUrl = (cc) => {
  const code = String(cc || '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return null;
  return `https://flagcdn.com/w80/${FLAG_CODE[code] || code.toLowerCase()}.png`;
};

// Sidebar countries (names as the league tree has them) → flag codes; regions get an icon instead.
const COUNTRY_FLAG = {
  argentina: 'ar', australia: 'au', austria: 'at', belgium: 'be', brazil: 'br', canada: 'ca', chile: 'cl', colombia: 'co',
  'czech republic': 'cz', denmark: 'dk', ecuador: 'ec', england: 'gb-eng', scotland: 'gb-sct', wales: 'gb-wls', finland: 'fi',
  france: 'fr', germany: 'de', greece: 'gr', israel: 'il', italy: 'it', japan: 'jp', mexico: 'mx', netherlands: 'nl', norway: 'no',
  paraguay: 'py', peru: 'pe', poland: 'pl', portugal: 'pt', romania: 'ro', serbia: 'rs', 'south korea': 'kr', spain: 'es',
  sweden: 'se', switzerland: 'ch', turkey: 'tr', 'united states': 'us', uruguay: 'uy', ireland: 'ie', croatia: 'hr',
  ukraine: 'ua', russia: 'ru', china: 'cn', 'saudi arabia': 'sa', egypt: 'eg', morocco: 'ma', bolivia: 'bo',
  venezuela: 've', iceland: 'is', hungary: 'hu', slovakia: 'sk', slovenia: 'si', bulgaria: 'bg', cyprus: 'cy', qatar: 'qa',
};
Object.assign(COUNTRY_FLAG, {
  angola: 'ao', bahrain: 'bh', belarus: 'by', 'bosnia and herzegovina': 'ba', kazakhstan: 'kz', 'costa rica': 'cr', estonia: 'ee',
  georgia: 'ge', guatemala: 'gt', honduras: 'hn', 'faroe islands': 'fo', india: 'in', indonesia: 'id', iran: 'ir',
  'northern ireland': 'gb-nir', jamaica: 'jm', jordan: 'jo', kuwait: 'kw', luxembourg: 'lu', 'north macedonia': 'mk',
  montenegro: 'me', nicaragua: 'ni', nigeria: 'ng', 'new zealand': 'nz', panama: 'pa', singapore: 'sg', thailand: 'th',
  tanzania: 'tz', tunisia: 'tn', uzbekistan: 'uz', vietnam: 'vn', philippines: 'ph', lithuania: 'lt', rwanda: 'rw', malaysia: 'my', 'hong kong': 'hk', 'chinese taipei': 'tw', macau: 'mo',
});
// Countries whose cups are listed too (footballdivisions.js CUP_ONLY).
Object.assign(COUNTRY_FLAG, {
  russia: 'ru', bolivia: 'bo', lithuania: 'lt', latvia: 'lv', malta: 'mt', moldova: 'md', albania: 'al', armenia: 'am',
  azerbaijan: 'az', kosovo: 'xk', andorra: 'ad', 'san marino': 'sm', gibraltar: 'gi', liechtenstein: 'li', 'el salvador': 'sv',
  'dominican republic': 'do', algeria: 'dz', 'south africa': 'za', ghana: 'gh', kenya: 'ke', zambia: 'zm', uganda: 'ug',
  cameroon: 'cm', senegal: 'sn', 'ivory coast': 'ci', mozambique: 'mz', 'cape verde': 'cv', iraq: 'iq',
  'united arab emirates': 'ae', oman: 'om', lebanon: 'lb', syria: 'sy', malaysia: 'my', 'hong kong': 'hk', myanmar: 'mm',
  cambodia: 'kh', bangladesh: 'bd', mongolia: 'mn', kyrgyzstan: 'kg', tajikistan: 'tj', turkmenistan: 'tm', philippines: 'ph',
  rwanda: 'rw', ethiopia: 'et', libya: 'ly', sudan: 'sd', zimbabwe: 'zw', botswana: 'bw', haiti: 'ht',
  'trinidad and tobago': 'tt', cuba: 'cu', 'chinese taipei': 'tw', macau: 'mo', brunei: 'bn', nepal: 'np', 'sri lanka': 'lk',
  pakistan: 'pk', palestine: 'ps', yemen: 'ye',
});
const REGION_ICON = { africa: '🌍', europe: '🌍', 'south america': '🌎', 'north america': '🌎', asia: '🌏', world: '🌐', atp: '🎾', wta: '🎾', challengers: '🎾' };
// Sidebar countries in Portuguese (the league tree names them in English, as the provider does).
const COUNTRY_PT = {
  germany: 'Alemanha', angola: 'Angola', 'saudi arabia': 'Arábia Saudita', argentina: 'Argentina', australia: 'Austrália',
  austria: 'Áustria', bahrain: 'Bahrein', belgium: 'Bélgica', belarus: 'Bielorrússia', 'bosnia and herzegovina': 'Bósnia e Herzegovina',
  brazil: 'Brasil', bulgaria: 'Bulgária', canada: 'Canadá', kazakhstan: 'Cazaquistão', 'czech republic': 'Chéquia', chile: 'Chile',
  china: 'China', cyprus: 'Chipre', colombia: 'Colômbia', 'south korea': 'Coreia do Sul', 'costa rica': 'Costa Rica',
  croatia: 'Croácia', denmark: 'Dinamarca', egypt: 'Egipto', ecuador: 'Equador', scotland: 'Escócia', slovakia: 'Eslováquia',
  slovenia: 'Eslovénia', spain: 'Espanha', 'united states': 'Estados Unidos da América', estonia: 'Estónia', europe: 'Europa',
  finland: 'Finlândia', france: 'França', georgia: 'Geórgia', greece: 'Grécia', guatemala: 'Guatemala', honduras: 'Honduras',
  hungary: 'Hungria', 'faroe islands': 'Ilhas Faroé', india: 'Índia', indonesia: 'Indonésia', england: 'Inglaterra',
  world: 'Internacional', iran: 'Irão', ireland: 'Irlanda', 'northern ireland': 'Irlanda do Norte', iceland: 'Islândia',
  israel: 'Israel', italy: 'Itália', jamaica: 'Jamaica', japan: 'Japão', jordan: 'Jordânia', kuwait: 'Kuwait',
  luxembourg: 'Luxemburgo', 'north macedonia': 'Macedónia do Norte', morocco: 'Marrocos', mexico: 'México',
  montenegro: 'Montenegro', nicaragua: 'Nicarágua', nigeria: 'Nigéria', norway: 'Noruega', 'new zealand': 'Nova Zelândia',
  wales: 'País de Gales', netherlands: 'Países Baixos', panama: 'Panamá', paraguay: 'Paraguai', peru: 'Peru', poland: 'Polónia',
  portugal: 'Portugal', qatar: 'Qatar', romania: 'Roménia', serbia: 'Sérvia', singapore: 'Singapura', sweden: 'Suécia',
  switzerland: 'Suíça', thailand: 'Tailândia', tanzania: 'Tanzânia', tunisia: 'Tunísia', turkey: 'Turquia', ukraine: 'Ucrânia',
  uruguay: 'Uruguai', uzbekistan: 'Uzbequistão', venezuela: 'Venezuela', vietnam: 'Vietname', africa: 'África',
  'south america': 'América do Sul', 'north america': 'América do Norte', asia: 'Ásia', russia: 'Rússia', bolivia: 'Bolívia',
  philippines: 'Filipinas', rwanda: 'Ruanda', lithuania: 'Lituânia', malaysia: 'Malásia', 'hong kong': 'Hong Kong', 'chinese taipei': 'Taipé Chinesa', macau: 'Macau',
};
Object.assign(COUNTRY_PT, {
  russia: 'Rússia', bolivia: 'Bolívia', lithuania: 'Lituânia', latvia: 'Letónia', malta: 'Malta', moldova: 'Moldávia',
  albania: 'Albânia', armenia: 'Arménia', azerbaijan: 'Azerbaijão', kosovo: 'Kosovo', andorra: 'Andorra',
  'san marino': 'São Marino', gibraltar: 'Gibraltar', liechtenstein: 'Liechtenstein', 'el salvador': 'El Salvador',
  'dominican republic': 'República Dominicana', algeria: 'Argélia', 'south africa': 'África do Sul', ghana: 'Gana',
  kenya: 'Quénia', zambia: 'Zâmbia', uganda: 'Uganda', cameroon: 'Camarões', senegal: 'Senegal',
  'ivory coast': 'Costa do Marfim', mozambique: 'Moçambique', 'cape verde': 'Cabo Verde', iraq: 'Iraque',
  'united arab emirates': 'Emirados Árabes Unidos', oman: 'Omã', lebanon: 'Líbano', syria: 'Síria', malaysia: 'Malásia',
  'hong kong': 'Hong Kong', myanmar: 'Myanmar', cambodia: 'Camboja', bangladesh: 'Bangladesh', mongolia: 'Mongólia',
  kyrgyzstan: 'Quirguistão', tajikistan: 'Tajiquistão', turkmenistan: 'Turquemenistão', philippines: 'Filipinas',
  rwanda: 'Ruanda', ethiopia: 'Etiópia', libya: 'Líbia', sudan: 'Sudão', zimbabwe: 'Zimbabué', botswana: 'Botsuana',
  haiti: 'Haiti', 'trinidad and tobago': 'Trindade e Tobago', cuba: 'Cuba', 'chinese taipei': 'Taipé Chinesa', macau: 'Macau',
  brunei: 'Brunei', nepal: 'Nepal', 'sri lanka': 'Sri Lanka', pakistan: 'Paquistão', palestine: 'Palestina', yemen: 'Iémen',
});
const countryLabel = (country) => COUNTRY_PT[String(country || '').toLowerCase().trim()] || country;

/** A round flag for a sidebar country (or a globe for a continent / world competitions). */
function countryFlag(country) {
  const k = String(country || '').toLowerCase().trim();
  const code = COUNTRY_FLAG[k];
  if (code) return `<img class="side-flag" src="https://flagcdn.com/w40/${code}.png" alt="" loading="lazy">`;
  return `<span class="side-flag globe" aria-hidden="true">${REGION_ICON[k] || '🌐'}</span>`;
}

/** Club badge or player photo; for players, the country flag when there is no photo. */
function sideBadge(e, side, size = '') {
  // A national team: its country's flag (from the server), never a club badge or a shirt.
  if (e[`${side}Flag`]) return teamBadge(e[`${side}Flag`], e[side], `${size} flag`.trim());
  const flag = flagUrl(e[`${side}Country`]);
  const logo = e[`${side}Logo`];
  if (!logo && flag) return teamBadge(flag, e[side], `${size} flag`.trim());
  // No logo: show no badge at all (just the name) — no shirt, no kit picture. Flags above still apply.
  const solo = ['tenis', 'tenismesa', 'badminton', 'dardos', 'boxe', 'mma'].includes(e.sport);
  // Player photos (and any player picture) are round.
  return teamBadge(logo, e[side], flag || solo ? `${size} player`.trim() : size, flag, solo ? false : e[`${side}Kit`], e[`${side}LogoAlt`]);
}

function matchCard(e, extraClass = '') {
  const modifier = typeof extraClass === 'string' && extraClass ? ` ${extraClass}` : '';
  return `<article class="match-card clickable${modifier}" data-open="${e.id}">
    <div class="match-top"><span>${esc(e.competition)}</span><span>${e.status === 'live' ? liveClock(e) : esc(fmtWhen(e.startTime))}</span></div>
    <div class="teams">
      <div class="team">${sideBadge(e, 'home')}${esc(tname(e, 'home'))}${redCard(e, 'home')}</div>
      <div class="vs">${e.status !== 'live' ? 'VS' : e.sport === 'tenis' ? `<b>${esc((tennisPoints(e.tennis?.point) || ['', '']).join(' - ')) || '·'}</b>` : `<b>${e.homeScore ?? 0}-${e.awayScore ?? 0}</b>`}</div>
      <div class="team">${sideBadge(e, 'away')}${esc(tname(e, 'away'))}${redCard(e, 'away')}</div>
    </div>
    ${oddsButtons(e)}
  </article>`;
}

// ---------- match banners (home): the stadium photo, both teams' shirts, the time and the 1X2 ----------

// A team's three letters on its shirt's badge ("SL Benfica" → BEN, "Gil Vicente FC" → GIL): not the club's crest.
const ABBR_SKIP = /^(fc|cf|ac|afc|sc|sl|cd|ud|ca|rc|ss|ssc|as|us|sv|vfb|vfl|tsg|fk|nk|sk|ks|bk|if|ik|aik|real|sporting|club|clube|cd|1\.?)$/i;
/** The team's name to show: the short one when it is long (server/shortnames.js). */
const tname = (e, side) => e?.[`${side}Short`] || e?.[side] || '';
function teamAbbr(name) {
  const words = String(name || '').normalize('NFD').replace(/[̀-ͯ]/g, '').split(/\s+/).filter(Boolean);
  const main = words.find((w) => !ABBR_SKIP.test(w) && /[a-z]/i.test(w)) || words[0] || '?';
  return main.replace(/[^a-z]/gi, '').slice(0, 3).toUpperCase();
}
function bannerShirt(name, kit, side = 'away', logo = null) {
  // The badge where a shirt has it: the wearer's left chest (the right of the picture); the home shirt
  // lies over the away one so both stay in view.
  const bx = 128;
  const [a, b] = kitOf(name, kit);
  const badge = logo ? `<image href="${esc(logo)}" x="${bx - 20}" y="58" width="40" height="40" preserveAspectRatio="xMidYMid meet"/>`
    : `<circle cx="${bx}" cy="78" r="15" fill="${b}" stroke="${a}" stroke-width="2.5"/><text x="${bx}" y="81.5" text-anchor="middle" font-size="10" font-weight="800" fill="${a}" font-family="system-ui,sans-serif">${esc(teamAbbr(name))}</text>`;
  return wornShirt('mb-shirt', [a, b], kit, { big: true, badge });
}
/** The competition's country, for its flag on the banner: "England. Premier League" → England, else the sidebar tree's. */
function compCountry(e) {
  const lead = /^([^.]+)\.\s/.exec(e.competition)?.[1];
  if (lead && COUNTRY_FLAG[lead.toLowerCase().trim()]) return lead;
  for (const c of state.leagueTree?.[e.sport] || []) if (c.leagues.some((l) => l.name === e.competition)) return c.country;
  return null;
}
// The home team's photo as the banner background (public/img/teams/<slug>.jpg); the stadium otherwise. Matched
// on the exact name once club prefixes/suffixes are dropped, so "Manchester City", women's or youth sides never
// borrow another club's photo.
const TEAM_PHOTO = {
  'man-united': ['manchester united', 'man united', 'man utd', 'manchester utd'],
  'rb-leipzig': ['rb leipzig', 'leipzig', 'rasenballsport leipzig'],
  sevilla: ['sevilla'],
  atalanta: ['atalanta'],
  napoli: ['napoli'],
  roma: ['roma'],
  betis: ['real betis', 'betis', 'real betis balompie'],
  chelsea: ['chelsea'],
  tottenham: ['tottenham', 'tottenham hotspur', 'spurs'],
  juventus: ['juventus', 'juve'],
  frankfurt: ['eintracht frankfurt', 'frankfurt', 'e frankfurt', 'eintr frankfurt'],
  arsenal: ['arsenal'],
  lille: ['lille', 'losc', 'losc lille', 'lille osc'],
  lyon: ['lyon', 'olympique lyonnais', 'olympique lyon', 'ol lyon'],
  'real-madrid': ['real madrid', 'real madrid cf'],
  barcelona: ['barcelona', 'barca'],
  leverkusen: ['bayer leverkusen', 'leverkusen', 'bayer 04 leverkusen', 'b leverkusen'],
  atletico: ['atletico madrid', 'atletico de madrid', 'atl madrid', 'club atletico de madrid'],
  liverpool: ['liverpool'],
  osasuna: ['osasuna', 'ca osasuna', 'club atletico osasuna'],
  malaga: ['malaga', 'malaga club de futbol'],
  mallorca: ['mallorca', 'rcd mallorca', 'real mallorca'],
  cordoba: ['cordoba', 'cordoba club de futbol'],
  rayo: ['rayo vallecano', 'rayo', 'rayo vallecano de madrid'],
  'aston-villa': ['aston villa', 'a villa'],
  marseille: ['marseille', 'olympique marseille', 'olympique de marseille'],
  psv: ['psv', 'psv eindhoven'],
  dortmund: ['borussia dortmund', 'dortmund', 'bvb', 'b dortmund'],
  elche: ['elche', 'elche club de futbol'],
  benfica: ['benfica', 'sl benfica', 'sport lisboa e benfica', 's l benfica'],
  milan: ['milan', 'associazione calcio milan'],
  porto: ['porto', 'futebol clube do porto'],
  braga: ['braga', 'sporting braga', 'sporting clube de braga', 's braga'],
  sporting: ['sporting', 'sporting cp', 'sporting lisbon', 'sporting lisboa', 'sporting clube de portugal'],
  'man-city': ['manchester city', 'man city', 'manchester c'],
  villarreal: ['villarreal', 'villarreal club de futbol'],
  bayern: ['bayern', 'bayern munich', 'bayern munchen', 'bayern muenchen', 'bayern de munique', 'bayern munique'],
  'crystal-palace': ['crystal palace', 'crystal palace london'],
  alaves: ['alaves', 'deportivo alaves', 'd alaves', 'dep alaves'],
  levante: ['levante', 'levante ud', 'levante union deportiva'],
  girona: ['girona', 'girona futbol club'],
};
// Other clubs that share a photo club's name once "fc/sc…" is dropped (Barcelona SC is Ecuadorian).
const PHOTO_NOT = new Set(['barcelona sc', 'barcelona s c', 'barcelona guayaquil']);
// Clubs with more than one photo (lyon.jpg, lyon-2.jpg…): each game always gets the same one, picked from its id.
const PHOTO_VARIANTS = { lyon: 2, sevilla: 3 };
const teamKey = (n) => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ')
  .split(/\s+/).filter((w) => w && !/^(fc|cf|ac|afc|ssc|sc|as|bc|calcio)$/.test(w)).join(' ');
const PHOTO_BY_NAME = new Map(Object.entries(TEAM_PHOTO).flatMap(([slug, names]) => names.map((n) => [n, slug])));
const teamPhoto = (e, side) => {
  const raw = (n) => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const name = e[side], short = e[`${side}Short`];
  if (PHOTO_NOT.has(raw(name)) || PHOTO_NOT.has(raw(short))) return null;
  const slug = PHOTO_BY_NAME.get(teamKey(name)) || PHOTO_BY_NAME.get(teamKey(short));
  if (!slug) return null;
  const n = PHOTO_VARIANTS[slug] || 1;
  const i = n > 1 ? [...String(e.id)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0) % n : 0;
  return i ? `${slug}-${i + 1}` : slug;
};
// The banner shows the stronger side's photo: the home team's, unless the away team is the favourite (lower
// 1X2 price) or only the away team has one — Gil Vicente x Sporting CP shows Sporting.
const bannerPhoto = (e) => {
  const home = teamPhoto(e, 'home');
  const away = teamPhoto(e, 'away');
  if (!away) return home;
  if (!home) return away;
  const price = (code) => (e.selections || []).find((x) => x.code === code)?.odds || 0;
  const p1 = price('1'), p2 = price('2');
  return p1 > 1 && p2 > 1 && p2 < p1 ? away : home;
};
function matchBanner(e) {
  if (e.outright) return '';
  const sels = e.selections || [];
  const photo = bannerPhoto(e);
  const country = compCountry(e);
  // Each outcome's chance from the prices (the margin taken out), as a bar under its button.
  const inv = sels.map((x) => (x.odds > 1 ? 1 / x.odds : 0));
  const sum = inv.reduce((t, v) => t + v, 0) || 1;
  const fav = inv.indexOf(Math.max(...inv));
  // In play with the 1X2 closed (or not worth it) and other markets open: "Aposte já", as in the list.
  const open = sels.filter((x) => x.active);
  const betNow = e.status === 'live' && e.marketCount > 0 && (!open.length || open.length < sels.length || open.some((x) => x.odds <= SHORT_FAVOURITE));
  // "Amanhã 20:45": the day small on top, the hour under it.
  const w = String(fmtWhen(e.startTime));
  const cut = w.lastIndexOf(' ');
  const when = e.status === 'live' ? `<span class="mb-score">${e.homeScore ?? 0} - ${e.awayScore ?? 0}</span>${liveClock(e)}`
    : cut > 0 ? `<span class="mb-day">${esc(w.slice(0, cut))}</span><span class="mb-time">${esc(w.slice(cut + 1))}</span>` : `<span class="mb-time">${esc(w)}</span>`;
  return `<div class="mb-card"><article class="mb-banner${photo ? ` mb-photo tp-${photo}` : ''}">
    <a class="mb-head" href="#/jogo/${e.id}">${sportBadge(e.sport, 22)}${country ? countryFlag(country) : ''}<span>${esc(leagueShort(e.competition))}</span><strong class="brand-word small mb-brand">BET<span>62</span></strong></a>
    <a class="mb-shirts" href="#/jogo/${e.id}" aria-label="${esc(`${e.home} vs ${e.away}`)}"><span class="mb-kit home">${bannerShirt(tname(e, 'home'), e.homeKit, 'home', e.homeFlag || e.homeLogo || e.homeLogoAlt)}</span><span class="mb-kit away">${bannerShirt(tname(e, 'away'), e.awayKit, 'away', e.awayFlag || e.awayLogo || e.awayLogoAlt)}</span></a>
    <a class="mb-teams" href="#/jogo/${e.id}"><b title="${esc(e.home)}">${esc(tname(e, 'home'))}</b><span class="mb-when">${when}</span><b title="${esc(e.away)}">${esc(tname(e, 'away'))}</b></a>
  </article>
  ${betNow ? `<div class="mb-odds one"><a class="odds-state bet-now mb-betnow" href="#/jogo/${e.id}">Aposte já</a></div>` : `<div class="mb-odds">${sels.map((x, i) => {
      const locked = !x.active || !isOpen(e);
      const title = x.code === '1' ? e.home : x.code === '2' ? e.away : 'Empate';
      return `<div class="mb-pick"><button class="odd-btn mb-odd${inSlip(x.id) ? ' selected' : ''}${locked ? ' locked' : ''}" data-sel="${x.id}" title="${esc(title)}" ${locked ? 'disabled' : ''}><small>${x.code === '1' || x.code === '2' ? x.code : 'X'}</small>${locked ? '🔒' : fmtOdds(x.odds)}</button>
        <svg class="mb-bar${i === fav ? ' fav' : ''}" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="6" rx="3"/><rect class="mb-fill" width="${Math.max(3, Math.round((inv[i] / sum) * 100))}" height="6" rx="3"/></svg></div>`;
    }).join('')}</div>`}</div>`;
}
/** The banners' games: football with the full 1X2, live or in the next 3 days, the big ones first. */
function bannerEvents(limit = 6) {
  const until = Date.now() + 3 * 86_400_000;
  const ok = state.events.filter((e) => e.sport === 'futebol' && (e.selections || []).length === 3 && (e.selections || []).every((x) => x.code === '1' || x.code === 'X' || x.code === '2')
    && (e.status === 'live' || (e.status === 'scheduled' && new Date(e.startTime).getTime() < until)));
  const rank = (a, b) => (b.featured - a.featured) || (!!b.bigTeam - !!a.bigTeam) || ((a.tier ?? 9) - (b.tier ?? 9)) || a.startTime.localeCompare(b.startTime);
  // Big and medium leagues only (the operator's featured games too), and both shirts in their own colours.
  const coloured = (kit) => Array.isArray(kit) && SAFE_HEX.test(kit[0] || '');
  return ok.filter((e) => (e.featured || (e.tier ?? 9) <= 2) && coloured(e.homeKit) && coloured(e.awayKit)).sort(rank).slice(0, limit);
}
function bannerSection() {
  const list = bannerEvents();
  return list.length ? `<section class="section mb-section">${carousel('carBanner', list.map(matchBanner))}</section>` : '';
}

function homeSpotlight(event) {
  return `<div class="home-feature" data-ball="${esc(event.sport)}">
    <div class="home-feature-label">JOGO EM DESTAQUE</div>
    ${matchCard(event, 'home-feature-match')}
    <a class="home-feature-link" href="#/jogo/${event.id}">Ver jogo completo <span aria-hidden="true">→</span></a>
  </div>`;
}

/** In play: the match time in red after a pulsing dot (45', S1, Q3, P2…) instead of "AO VIVO". */
// Sports played in sets: the clock is the set being played ("2.º set"); tennis from its board, the
// others from the sets already won. Basketball ("Q3 04:12"), ice hockey ("2.º P 12:30") and the
// minute sports ("67'") come ready from the server.
const SET_SPORTS = new Set(['tenis', 'tenismesa', 'badminton', 'voleibol']);
const currentSet = (e) => (e.sport === 'tenis' && e.tennis?.set) || (Number(e.homeScore) || 0) + (Number(e.awayScore) || 0) + 1;
// A penalty shootout (the server's clock "Pénaltis", from WinHouse's tracker or its stopped clock).
const isShootout = (e) => e?.status === 'live' && /p[eé]nalt|shoot.?out|\bpen\b/i.test(String(e.clock || ''));
const clockLabel = (e) => (SET_SPORTS.has(e.sport) ? `${currentSet(e)}.º set` : e.clock || 'Ao vivo');
function liveClock(e) {
  const text = clockLabel(e);
  return `<span class="live-clock"><i class="pulse-dot"></i>${esc(text)}</span>`;
}

/** Tennis in play: the set being played and the point (15 / 30 / 40 / AD) under it. */
function tennisLiveCell(e) {
  const t = e.tennis || {};
  const pts = tennisPoints(t.point);
  // Games of each set played (6-4, 7-5…), the set in play outlined — so a tennis game with no mini-field
  // still shows the full set-by-set score in the header, as it did before.
  const sets = (t.sets || []).map(([h, a], i) => `<span class="${i === t.sets.length - 1 ? 'cur' : ''}"><small>S${i + 1}</small>${esc(String(h))}-${esc(String(a))}</span>`).join('');
  return `${liveClock(e)}${sets ? `<span class="tn-sets-row">${sets}</span>` : ''}<span class="tn-point">${pts ? `${esc(pts[0])} - ${esc(pts[1])}` : ''}</span>`;
}

/** Tennis on a card (live page, lists): who serves, the games of the set being played (in gold) and
 * the point (15 / 30 / 40 / AD) in a grey box shared by both players. */
function tennisCardPoint(e, side) {
  const t = e.tennis || {};
  const i = side === 'home' ? 0 : 1;
  const cur = (t.sets || [])[(t.sets || []).length - 1];
  const pts = tennisPoints(t.point);
  // Fixed columns (serve dot, games, point) so the two players' numbers sit exactly one under the other.
  return `<span class="tn-card ${side}"><i class="tn-serve${t.server === side ? '' : ' off'}"${t.server === side ? ' title="Ao serviço"' : ''}></i><em>${cur ? esc(String(cur[i])) : ''}</em><strong>${pts ? esc(pts[i]) : ''}</strong></span>`;
}
/** Above the two players: which set the games are from ("S2"), over the games column. */
const tennisCardHead = (e) => `<div class="tn-head"><span></span><span class="tn-card head"><i class="tn-serve off"></i><em>S${currentSet(e)}</em><strong></strong></span></div>`;

/** Per-player tennis line: sets won, games in the current set and the point, with the server marked. */
function tennisSide(e, side) {
  const t = e.tennis || {};
  const i = side === 'home' ? 0 : 1;
  const cur = (t.sets || [])[(t.sets || []).length - 1];
  const pts = tennisPoints(t.point);
  return `<span class="tn-line">${t.server === side ? '<i class="tn-serve" title="Ao serviço"></i>' : ''}<b>${side === 'home' ? e.homeScore ?? 0 : e.awayScore ?? 0}</b>${cur ? `<em>${cur[i]}</em>` : ''}${pts ? `<strong>${esc(pts[i])}</strong>` : ''}</span>`;
}

/** A side's red cards in play: a small red card with how many (nothing when none). */
function redCard(e, side) {
  const n = Number(e.redCards?.[side]) || 0;
  return n > 0 ? ` <i class="red-card" title="${n} ${n === 1 ? 'cartão vermelho' : 'cartões vermelhos'}">${n}</i>` : '';
}

function liveCard(e) {
  if (e.sport === 'tenis') {
    return `<article class="live-card clickable" data-open="${e.id}">
    <div class="match-top">${liveClock(e)}<span>${esc(e.competition)}</span></div>
    <div class="live-teams tn-board">${tennisCardHead(e)}<div><span>${sideBadge(e, 'home', 'mini')}${esc(tname(e, 'home'))}</span>${tennisCardPoint(e, 'home')}</div><div><span>${sideBadge(e, 'away', 'mini')}${esc(tname(e, 'away'))}</span>${tennisCardPoint(e, 'away')}</div></div>
    ${oddsButtons(e, { labels: 'name' })}
  </article>`;
  }
  return `<article class="live-card clickable" data-open="${e.id}">
    <div class="match-top">${liveClock(e)}<span>${esc(e.competition)}</span></div>
    <div class="live-teams"><div><span>${sideBadge(e, 'home', 'mini')}${esc(tname(e, 'home'))}${redCard(e, 'home')}</span><b>${e.homeScore ?? 0}</b></div><div><span>${sideBadge(e, 'away', 'mini')}${esc(tname(e, 'away'))}${redCard(e, 'away')}</span><b>${e.awayScore ?? 0}</b></div></div>
    ${oddsButtons(e, { labels: 'name' })}
  </article>`;
}

function eventRow(e) {
  // A competition's winner (Formula 1, the World Cup…): its title, the date and "Aposta já" (the field
  // is on its page).
  if (e.outright) {
    return `<div class="event-row outright-row clickable" data-open="${e.id}">
      <div class="event-time">${esc(fmtWhen(e.startTime)).replace(' ', '<br>')}</div>
      <div class="event-teams outright-title"><div><span>${esc(e.home)}</span></div></div>
      <a class="outright-btn" href="#/jogo/${e.id}">Aposta já</a>
    </div>`;
  }
  const tennisLive = e.status === 'live' && e.sport === 'tenis';
  const when = e.status === 'live'
    ? liveClock(e)
    : esc(fmtWhen(e.startTime)).replace(' ', '<br>');
  const score = (side) => (tennisLive ? tennisCardPoint(e, side === 'h' ? 'home' : 'away')
    : e.status === 'live' ? `<b>${side === 'h' ? e.homeScore ?? 0 : e.awayScore ?? 0}</b>` : '');
  return `<div class="event-row clickable" data-open="${e.id}">
    <div class="event-time">${when}</div>
    <div class="event-teams">
      <div><span>${sideBadge(e, 'home', 'mini')}${esc(tname(e, 'home'))}${redCard(e, 'home')}</span>${score('h')}</div>
      <div><span>${sideBadge(e, 'away', 'mini')}${esc(tname(e, 'away'))}${redCard(e, 'away')}</span>${score('a')}</div>
    </div>
    ${oddsButtons(e)}
  </div>`;
}

/** `insert` (html) goes right after the `after`-th event of the list (the block is split there). */
// ---------- Favourites: leagues and teams the player marks with a star (kept on this device) ----------
const FAV_KEY = 'bet62_favs';
function loadFavs() {
  try { const v = JSON.parse(localStorage.getItem(FAV_KEY) || 'null'); return { leagues: Array.isArray(v?.leagues) ? v.leagues : [], teams: Array.isArray(v?.teams) ? v.teams : [] }; }
  catch { return { leagues: [], teams: [] }; }
}
const favs = loadFavs();
const saveFavs = () => { try { localStorage.setItem(FAV_KEY, JSON.stringify(favs)); } catch { /* private mode: this visit only */ } };
const favTeamKey = (sport, name) => `${sport}|${String(name || '').toLowerCase().trim()}`;
const isFavLeague = (sport, comp) => favs.leagues.includes(`${sport}|${comp}`);
const isFavTeam = (sport, name) => favs.teams.includes(favTeamKey(sport, name));
/** A game of a favourite league or team. */
const isFavEvent = (e) => isFavLeague(e.sport, e.competition) || isFavTeam(e.sport, e.home) || isFavTeam(e.sport, e.away);
function toggleFav(list, key) {
  const i = favs[list].indexOf(key);
  if (i >= 0) favs[list].splice(i, 1); else favs[list].push(key);
  saveFavs();
  return i < 0;
}
const favStar = (on, action, key, label) => `<button type="button" class="fav-star${on ? ' on' : ''}" data-action="${action}" data-key="${esc(key)}" aria-pressed="${on}" title="${on ? `Retirar ${label} dos favoritos` : `Juntar ${label} aos favoritos`}">${on ? '★' : '☆'}</button>`;

function groupByCompetition(events, { after = 0, insert = '', limit = Infinity } = {}) {
  const groups = new Map();
  // Favourite leagues / teams first, then the usual order.
  const ordered = [...events].sort((a, b) => (Number(isFavEvent(b)) - Number(isFavEvent(a))) || (sportRank(a.sport) - sportRank(b.sport)) || byPriority(a, b));
  for (const e of ordered) {
    const key = `${e.sport}|${e.competition}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  let seen = 0;
  let pending = !!insert && after > 0;
  const html = [...groups.entries()].slice(0, limit).map(([key, list]) => {
    const [sport, comp] = key.split('|');
    const logo = list.find((e) => e.leagueLogo)?.leagueLogo;
    const icon = logo
      ? `<span class="league-logo" data-sport-icon="${esc(sport)}"><img class="league-img${sport === 'futebol' ? sponsorCut(comp) : ''}" src="${esc(logo)}" alt="" loading="lazy"></span>`
      : `<span class="league-logo">${sportBadge(sport)}</span>`;
    const head = (n) => `<div class="comp-head"><span class="comp-name">${icon}${esc(comp)}</span><span class="comp-side">${favStar(isFavLeague(sport, comp), 'fav-league', `${sport}|${comp}`, 'a liga')}<span>${n}</span></span></div>`;
    if (pending && seen + list.length >= after) {
      const cut = after - seen;
      seen += list.length;
      pending = false;
      const rest = list.slice(cut);
      return `<div class="comp-block">${head(list.length)}${list.slice(0, cut).map(eventRow).join('')}</div>${insert}`
        + (rest.length ? `<div class="comp-block">${head(list.length)}${rest.map(eventRow).join('')}</div>` : '');
    }
    seen += list.length;
    return `<div class="comp-block">${head(list.length)}${list.map(eventRow).join('')}</div>`;
  }).join('');
  return pending ? html + insert : html;
}

function footer() {
  return `<footer class="site-footer">
    <div><strong class="brand-word small">BET<span>62</span></strong><p>Apostas desportivas, ao vivo e casino num único lugar.</p><p>Pagamentos: MB WAY · Multibanco · Cartão</p></div>
    <div><strong>Apostas</strong><a href="#/desporto">Desporto</a><a href="#/ao-vivo">Ao Vivo</a><a href="#/desporto/resultados">Resultados</a><a href="#/casino">Casino</a></div>
    <div><strong>A minha conta</strong><a href="#/perfil/carteira">Carteira</a><a href="#/perfil/apostas">As minhas apostas</a><a href="#/perfil">Dados pessoais</a></div>
    <div><strong>Informações</strong><a href="#/perfil/jogo-responsavel">Jogo responsável</a><a href="#/promocoes">Promoções</a></div>
    <div class="copyright"><span>© ${new Date().getFullYear()} Bet62${state.config?.version ? ` · versão ${esc(state.config.version)}` : ''}</span><span><span class="age">18+</span>Proibido a menores de 18 anos. Jogue com responsabilidade.</span></div>
  </footer>`;
}

// ---------- pages ----------

// Sports in the order the site shows them: football always first.
const SPORT_ORDER = ['futebol', 'basquetebol', 'tenis', 'futamericano', 'hoquei', 'boxe', 'voleibol', 'andebol', 'dardos', 'mma', 'raguebi', 'futsal',
  'basebol', 'criquete', 'tenismesa', 'badminton', 'rugbyunion', 'golfe', 'aussierules', 'ciclismo', 'snooker', 'hoqueicampo', 'polo', 'squash',
  'lacrosse', 'formula1', 'motogp', 'bowling', 'floorball', 'voleipraia', 'futpraia', 'bandy', 'gaelico', 'hurling', 'netball', 'pesapallo',
  'kabaddi', 'curling', 'xadrez', 'esqui', 'motorismo', 'softbol', 'cavalos', 'atletismo', 'basquete3x3', 'surf', 'sumo', 'vela', 'padel'];
const sportRank = (s) => { const i = SPORT_ORDER.indexOf(s); return i < 0 ? 99 : i; };

/** Live: the operator's featured, then by league (big 1, medium 2, small 3, the rest), then the earliest. */
const liveRank = (a, b) => (b.featured - a.featured) || ((a.tier ?? 9) - (b.tier ?? 9)) || a.startTime.localeCompare(b.startTime);
/** Featured by the operator first, then big leagues (tier), then the earliest. */
const byPriority = (a, b) => (b.featured - a.featured) || ((a.tier ?? 9) - (b.tier ?? 9)) || a.startTime.localeCompare(b.startTime);

/**
 * Home page highlights: big-league football first (all of it, up to the limit), then the best
 * event of each other sport, big leagues first. Without big-league football, the best football
 * matches still lead. Only events with odds are listed.
 */
function pickHighlights(events, limit = 12) {
  const out = [];
  const add = (e) => { if (e && out.length < limit && !out.includes(e)) out.push(e); };
  const pool = [...events].sort(byPriority);
  pool.filter((e) => e.featured).forEach(add);
  const football = pool.filter((e) => e.sport === 'futebol');
  const bigFootball = football.filter((e) => e.tier <= 2);
  (bigFootball.length ? bigFootball : football.slice(0, 3)).forEach(add);
  const others = [...new Set(pool.map((e) => e.sport))].filter((sp) => sp !== 'futebol').sort((a, b) => sportRank(a) - sportRank(b));
  for (const sp of others) add(pool.find((e) => e.sport === sp));
  // Room left and big leagues elsewhere: more of them.
  pool.filter((e) => e.tier <= 2).forEach(add);
  return out;
}

function carousel(id, cards) {
  return `<div class="carousel" id="${id}">
    <button class="car-btn prev" data-action="car-prev" data-target="${id}" aria-label="Anterior">‹</button>
    <div class="car-track" data-hscroll="${id}">${cards.join('')}</div>
    <button class="car-btn next" data-action="car-next" data-target="${id}" aria-label="Seguinte">›</button>
  </div>`;
}

// The side menu's invitation card: the offer and the link to copy or share.
function affSideHtml() {
  const a = state.affHome;
  if (!a?.enabled || !a.referralUrl || a.uid !== state.user?.id) return '';
  const url = esc(a.referralUrl);
  const pitch = a.model === 'revshare'
    ? `Convide amigos e receba ${a.commission.rate}% do que eles perderem do depósito`
    : `Convide amigos e receba ${a.commission.rate}% do 1.º depósito deles`;
  return `<section class="aff-side">
    <div class="aff-side-top"><span class="aff-side-badge"><b>${a.commission.rate}%</b></span>
      <div><small>🎁 Programa de convites</small><b>${pitch}</b></div></div>
    <div class="aff-side-link">${url.replace(/^https?:\/\//, '')}</div>
    <div class="aff-side-btns"><button class="aff-btn copy" data-aff-copy="${url}" data-aff-label="Link copiado">Copiar link</button>
      ${navigator.share ? `<button class="aff-btn share" data-aff-share="${url}">Partilhar</button>` : ''}</div>
    <a class="aff-side-more" href="#/perfil/afiliados">Ver regras e comissões ›</a></section>`;
}
function renderSideInvite() {
  const box = $('#sideInvite');
  if (!box) return;
  if (state.user && state.affHome?.uid !== state.user.id) { loadAffHome(); return; }
  const html = state.user ? affSideHtml() : '';
  if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
}
async function loadAffHome() {
  const uid = state.user.id;
  state.affHome = { uid };
  try { state.affHome = { ...(await api('/api/affiliates/me')), uid }; } catch { state.affHome = { enabled: false, uid }; }
  renderSideInvite();
  // The profile's menu shows "Programa de Afiliados" only to an affiliate: redrawn once known.
  if (state.affHome.enrolled && currentRoute().page === 'perfil') render();
}

// Home: the leagues people look for first (then the busiest others), as cards with a round badge.
const TOP_LEAGUES = [
  ['futebol', /premier league/i, 'england'], ['futebol', /la ?liga|primera divisi/i, 'spain'], ['futebol', /s[eé]rie a/i, 'italy'],
  ['futebol', /bundesliga/i, 'germany'], ['futebol', /ligue 1/i, 'france'], ['futebol', /liga portugal|primeira liga|betclic/i, 'portugal'],
  ['futebol', /champions league/i, null], ['futebol', /europa league/i, null], ['futebol', /conference league/i, null],
  ['futebol', /eredivisie/i, 'netherlands'], ['futebol', /s[eé]rie a|brasileir/i, 'brazil'],
  ['basquetebol', /\bnba\b/i, null], ['basquetebol', /euroleague|euroliga/i, null],
  ['futamericano', /\bnfl\b/i, null], ['hoquei', /\bnhl\b/i, null], ['andebol', /ehf champions league|^champions league/i, null], ['voleibol', /superlega|cev champions league/i, null],
];
function popularLeagues(max = 16, only = '') {
  const all = [];
  for (const [sport, tree] of Object.entries(state.leagueTree || {})) {
    if (only && sport !== only) continue;
    for (const c of tree) for (const l of c.leagues) if (l.count) all.push({ sport, country: c.country, ...l });
  }
  const picked = [];
  const used = new Set();
  const take = (l) => { if (l && !used.has(`${l.sport}|${l.name}`)) { used.add(`${l.sport}|${l.name}`); picked.push(l); } };
  for (const [sport, re, country] of TOP_LEAGUES) {
    take(all.find((l) => l.sport === sport && re.test(l.name) && (!country || String(l.country).toLowerCase() === country)));
  }
  for (const l of [...all].sort((a, b) => b.count - a.count)) { if (picked.length >= max) break; take(l); }
  return picked.slice(0, max);
}
// Official logos (API-Football league ids, served from /league-logo/<id>): [regex on the league's own
// name, country or null, id]. Football only; the others keep the country's flag.
const LEAGUE_LOGOS = [
  [/^premier league$/i, 'england', 39], [/^championship$/i, 'england', 40], [/^fa cup$/i, 'england', 45],
  [/^(la ?liga|primera divisi[oó]n)$/i, 'spain', 140], [/segunda divisi[oó]n|la ?liga 2|laliga2/i, 'spain', 141], [/copa del rey/i, 'spain', 143],
  [/^s[eé]rie a$/i, 'italy', 135], [/^s[eé]rie b$/i, 'italy', 136], [/coppa italia/i, 'italy', 137],
  [/^bundesliga$/i, 'germany', 78], [/^2\.? ?bundesliga$/i, 'germany', 79], [/dfb.?pokal/i, 'germany', 81],
  [/^ligue 1$/i, 'france', 61], [/^ligue 2$/i, 'france', 62], [/coupe de france/i, 'france', 66],
  [/^(primeira liga|liga portugal( betclic)?|betclic)$/i, 'portugal', 94], [/(segunda liga|liga portugal 2)/i, 'portugal', 95], [/ta[cç]a de portugal/i, 'portugal', 96],
  [/^eredivisie$/i, 'netherlands', 88], [/eerste divisie/i, 'netherlands', 89], [/(pro league|jupiler)/i, 'belgium', 144],
  [/^premiership$/i, 'scotland', 179], [/s[uü]per lig/i, 'turkey', 203], [/super league/i, 'greece', 197], [/super league/i, 'switzerland', 207],
  [/^bundesliga$/i, 'austria', 218], [/superliga/i, 'denmark', 119], [/allsvenskan/i, 'sweden', 113], [/eliteserien/i, 'norway', 103],
  [/ekstraklasa/i, 'poland', 106], [/(czech liga|first league|chance liga)/i, 'czech republic', 345],
  [/champions league/i, null, 2], [/europa league/i, null, 3], [/conference league/i, null, 848], [/libertadores/i, null, 13],
  [/sudamericana/i, null, 11], [/world cup/i, null, 1], [/(euro championship|^euro\b)/i, null, 4], [/nations league/i, null, 5],
  [/^s[eé]rie a$|brasileir/i, 'brazil', 71], [/^s[eé]rie b$/i, 'brazil', 72], [/liga profesional|primera divisi[oó]n/i, 'argentina', 128],
  [/^(mls|major league soccer)$/i, 'usa', 253], [/liga mx/i, 'mexico', 262], [/(pro league|saudi)/i, 'saudi arabia', 307], [/j1 league/i, 'japan', 98],
];
// Liga Portugal's official logo ends in its sponsor's band (a bookmaker): it is shown cut above it.
const sponsorCut = (name) => (/(primeira liga|liga portugal|liga betclic)/i.test(String(name || '')) && !/(\b2\b|segunda|ta[cç]a)/i.test(String(name || '')) ? ' cut-sponsor' : '');
const leagueLogoId = (l) => (l.sport !== 'futebol' ? null : LEAGUE_LOGOS.find(([re, country]) => re.test(leagueShort(l.name))
  && (!country || String(l.country || '').toLowerCase().trim() === country))?.[2] || null);
const ICON_LEAGUE_SPORTS = new Set(['mma', 'boxe', 'criquete', 'dardos']);
// American football and baseball are left out: API-Sports serves a broken "image not available"
// placeholder for their league logos (e.g. NFL), so these fall back to the country flag like the others.
const LOGO_SPORTS = new Set(['basquetebol', 'hoquei', 'voleibol', 'andebol', 'raguebi']);
function leagueBadge(l) {
  const k = String(l.country || '').toLowerCase().trim();
  const code = COUNTRY_FLAG[k];
  const flag = code ? `https://flagcdn.com/w80/${code}.png` : '';
  const logo = leagueLogoId(l);
  // The league's own logo; if it cannot be loaded, the country's flag takes its place.
  // Other sports: looked up by name on the server (API-Sports of that sport).
  const src = logo ? `/league-logo/${logo}` : LOGO_SPORTS.has(l.sport)
    ? `/league-logo/0?s=${l.sport}&n=${encodeURIComponent(l.name)}&c=${encodeURIComponent(l.country || '')}` : '';
  if (src) return `<span class="lg-badge logo"><img class="lg-logo${l.sport === 'futebol' ? sponsorCut(l.name) : ''}" src="${esc(src)}" data-flag="${esc(flag)}" data-icon="${REGION_ICON[k] || '🌍'}" alt="" loading="lazy" decoding="async"></span>`;
  // Fights, cricket and darts have no league logos (API-Sports has none): the sport's own icon.
  if (ICON_LEAGUE_SPORTS.has(l.sport)) return `<span class="lg-badge sport">${sportIcon(l.sport)}</span>`;
  const pic = flag ? `<img src="${flag}" alt="" loading="lazy" decoding="async">` : `<i>${REGION_ICON[k] || (l.sport === 'tenis' ? '🎾' : '🌍')}</i>`;
  return `<span class="lg-badge">${pic}</span>`;
}
// A league's name on its card: "UFC Fight Night. 31.10.26" is the event, not the date; WinHouse's
// boxing "Fights" is the sport's.
function leagueCardName(l) {
  const short = leagueShort(l.name);
  if (/^\d{1,2}\.\d{1,2}\.\d{2,4}$/.test(short)) return String(l.name).split('.')[0].trim();
  if (l.sport === 'boxe' && /^fights?$/i.test(short)) return 'Combates de boxe';
  return short;
}
// The leagues people look for first, as cards (home page; the sports page, of the sport chosen there).
function leagueRow(sport = '') {
  const leagues = popularLeagues(16, sport);
  if (!leagues.length) return '';
  // Two rows that scroll sideways when there are many; one row when only a few.
  return `<section class="lg-row${leagues.length <= 6 ? ' one' : ''}" data-hscroll="leagueRow" aria-label="Ligas">
    ${leagues.map((l) => `<a class="lg-card" href="#/desporto/liga/${encodeURIComponent(l.name)}">${leagueBadge(l)}<b>${esc(l.label || leagueCardName(l))}</b></a>`).join('')}
  </section>`;
}

/** The top of the home page: the casino's games as round icons in a row that scrolls sideways. */
function casinoBubbles() {
  const games = state.casinoLobby?.rows?.[0]?.games?.length ? state.casinoLobby.rows[0].games
    : state.casino.enabled ? (state.casino.games || []).slice(0, 12) : [];
  if (!games.length) return '';
  return `<section class="cb-row" data-hscroll="casinoRow" aria-label="Jogos de casino">
    ${games.slice(0, 15).map((g) => `<button class="cb-game" data-game-id="${g.id}"><span class="cb-ring">${g.image ? `<img src="${esc(g.image)}" alt="" loading="lazy" decoding="async">` : '<i>🎰</i>'}</span><small>${esc(String(g.name).replace(/[™®©]/g, '').trim())}</small></button>`).join('')}
    <a class="cb-game cb-all" href="#/casino"><span class="cb-ring"><i>›</i></span><small>Ver todos</small></a>
  </section>`;
}

function homePage() {
  const livePool = pickHighlights(state.events.filter((e) => e.status === 'live'));
  const upcomingPool = pickHighlights(state.events.filter((e) => e.status === 'scheduled'));
  const spotlight = livePool[0] || upcomingPool.find((e) => e.featured) || upcomingPool[0] || null;
  const live = livePool.filter((e) => e.id !== spotlight?.id);
  const upcoming = upcomingPool.filter((e) => e.id !== spotlight?.id);
  if (!state.featured || Date.now() - state.featured.at > 60_000) loadFeatured();
  if (state.user) ensureCasinoRewards();
  const hero = state.user ? '' : `<section class="hero${spotlight ? ' hero-has-feature' : ''}">
      <div class="hero-copy"><div class="eyebrow">A NOVA EXPERIÊNCIA DE APOSTAS</div><h1>Mais mercados.<br>Mais emoção.</h1><p>Uma plataforma clássica, rápida e simples para acompanhar desporto, apostas ao vivo e casino num único lugar.</p>
        <div class="hero-actions"><button class="primary-btn" data-action="register">Criar conta</button><a class="outline-btn" href="#/desporto">Explorar desporto</a></div>
      </div>${spotlight ? homeSpotlight(spotlight) : ''}
    </section>`;
  const memberSpotlight = state.user && spotlight ? `<section class="section">${homeSpotlight(spotlight)}</section>` : '';
  const upcomingSection = upcoming.length || (!spotlight && !upcomingPool.length)
    ? `<section class="section"><div class="section-head"><h2>Eventos em destaque</h2><a href="#/desporto">Todos os eventos ›</a></div>${upcoming.length ? carousel('carPre', upcoming.map(matchCard)) : emptyEvents()}</section>`
    : '';
  return `${casinoBubbles()}${promoBanners()}${leagueRow()}${state.user ? memberSpotlight : hero}
    ${live.length ? `<section class="section"><div class="section-head"><h2><span class="live-dot"></span>Ao Vivo agora</h2><a href="#/ao-vivo">Ver todos ›</a></div>${carousel('carLive', live.map(liveCard))}</section>` : ''}
    ${favSection()}
    ${builderSection()}
    ${upcomingSection}
    ${accaSection({ home: true })}
    ${betsFeedSection()}
    ${footer()}`;
}

/** Home: the games of the player's favourite leagues and teams (live first). */
function favSection() {
  if (!favs.leagues.length && !favs.teams.length) return '';
  const list = state.events.filter((e) => !e.outright && (e.status === 'live' || e.status === 'scheduled') && isFavEvent(e))
    .sort((a, b) => (Number(b.status === 'live') - Number(a.status === 'live')) || a.startTime.localeCompare(b.startTime)).slice(0, 12);
  if (!list.length) return '';
  return `<section class="section"><div class="section-head"><h2>★ Os seus favoritos</h2></div>${carousel('carFav', list.map((e) => (e.status === 'live' ? liveCard(e) : matchCard(e))))}</section>`;
}

// ---------- "Apostas da comunidade": the latest big bets and wins, names masked ----------
let feedLoading = false;
async function loadBetsFeed() {
  if (feedLoading) return;
  feedLoading = true;
  try {
    const r = await api('/api/bets-feed');
    state.betsFeed = { at: Date.now(), list: Array.isArray(r?.bets) ? r.bets : [] };
    if (currentRoute().page === 'home') render({ keepScroll: true });
  } catch { /* the page works without it */ } finally { feedLoading = false; }
}
const FEED_STATUS = { open: ['Em jogo', ''], won: ['Ganhou', 'won'], lost: ['Perdeu', 'lost'], void: ['Anulada', ''] };
function agoText(iso) {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : `há ${Math.round(m / 60)} h`;
}
function feedCard(b, i) {
  const [st, cls] = FEED_STATUS[b.status] || ['', ''];
  const canCopy = b.legs.some((l) => l.copy);
  const end = b.status === 'won' ? ['Ganhou', money(b.payout)] : ['Retorno potencial', money(b.potential)];
  return `<article class="feed-card ${cls}">
    <div class="feed-top"><span class="feed-who">${esc(b.who)}</span><span class="feed-when">${esc(agoText(b.at))}</span>${st ? `<span class="feed-state ${cls}">${esc(st)}</span>` : ''}</div>
    <ul class="feed-legs">${b.legs.slice(0, 4).map((l) => `<li class="${esc(l.status || '')}"><span><b>${esc(l.label || '')}</b><small>${esc(l.marketName || '')}${l.match ? ` · ${esc(l.match)}` : ''}</small></span><em>${fmtOdds(l.odds)}</em></li>`).join('')}
      ${b.legs.length > 4 ? `<li class="feed-more">+${b.legs.length - 4} seleções</li>` : ''}</ul>
    <div class="feed-foot"><span>Aposta <b>${money(b.stake)}</b> · odd <b>${fmtOdds(b.odds)}</b></span><span>${end[0]} <b>${end[1]}</b></span></div>
    ${canCopy ? `<button type="button" class="outline-btn feed-copy" data-action="feed-copy" data-i="${i}">Copiar aposta</button>` : ''}
  </article>`;
}
function betsFeedSection() {
  if (!state.betsFeed || Date.now() - state.betsFeed.at > 30_000) loadBetsFeed();
  const list = state.betsFeed?.list || [];
  if (!list.length) return '';
  return `<section class="section"><div class="section-head"><h2>🔥 Apostas da comunidade</h2></div>${carousel('carFeed', list.map(feedCard))}</section>`;
}
/** Copies a community bet's picks still open into the slip (today's odds). */
function copyFeedBet(i) {
  const b = state.betsFeed?.list?.[i];
  if (!b) return;
  const picks = b.legs.filter((l) => l.copy);
  if (!picks.length) return;
  state.builder = null;
  for (const l of picks) {
    state.slip = state.slip.filter((s) => s.eventId !== l.eventId);
    state.slip.push({ selectionId: l.copy.selectionId, eventId: l.eventId, market: l.market, marketName: l.marketName, code: l.code, label: l.label, odds: l.copy.odds, match: l.match, competition: '', sport: l.sport });
  }
  autoMode(); saveSlip(); syncSelectedButtons(); renderSlip(); setSlipOpen(true);
  toast('Boletim', `${picks.length} ${picks.length === 1 ? 'seleção copiada' : 'seleções copiadas'} (odds de agora).`);
}

const emptyEvents = () => `<div class="panel empty">${state.eventsLoaded ? 'Sem eventos disponíveis de momento.' : 'A carregar eventos…'}</div>`;

/** One league (from the sidebar): all its games of the next month, live first. */
function leaguePage(name) {
  // The sport whose sidebar tree lists this league (football when the tree is not loaded yet).
  const [sport, country, label] = Object.entries(state.leagueTree || {}).map(([sp, tree]) => {
    const group = tree.find((c) => c.leagues.some((l) => l.name === name));
    return [sp, group?.country, group?.leagues.find((l) => l.name === name)?.label];
  }).find(([, c]) => c) || ['futebol', null, null];
  const v = state.leagueView;
  if (!v || v.name !== name || v.sport !== sport || Date.now() - v.at > 30_000) {
    const keep = v?.name === name && v.sport === sport ? v.events : null;
    state.leagueView = { name, sport, events: keep, at: Date.now() };
    api(`/api/events?sport=${encodeURIComponent(sport)}&competition=${encodeURIComponent(name)}`).then(({ events }) => {
      if (state.leagueView?.name !== name) return;
      state.leagueView.events = events;
      if (currentRoute().sub === 'liga') render({ keepScroll: true });
    }).catch(() => { if (state.leagueView?.name === name && !state.leagueView.events) state.leagueView.events = []; });
  }
  const events = state.leagueView.events;
  const live = (events || []).filter((e) => e.status === 'live');
  const next = (events || []).filter((e) => e.status !== 'live');
  return `<div class="page-title"><h1>${esc(label || leagueShort(name))}</h1><p>${esc(countryLabel(country) || SPORT_META[sport]?.name || 'Futebol')} · jogos ao vivo e do próximo mês.</p></div>
    <div class="sport-strip"><a class="sport-pill" href="#/desporto">‹ Todo o desporto</a></div>
    ${events === null ? '<div class="loading">A carregar…</div>' : !events.length ? '<div class="panel empty">Sem jogos desta liga com odds de momento.</div>'
      : `${live.length ? `<section class="section"><div class="section-head"><h2><span class="live-dot"></span>Ao vivo</h2></div>${groupByCompetition(live)}</section>` : ''}
         ${next.length ? `<section class="section"><div class="section-head"><h2>Próximos jogos</h2><span>${next.length}</span></div>${groupByCompetition(next)}</section>` : ''}`}
    ${footer()}`;
}

function sportsPage(sub, rest = '') {
  if (sub === 'resultados') return resultsPage();
  if (sub === 'liga' && rest) return leaguePage(decodeURIComponent(rest));
  const sports = [...new Set(state.events.map((e) => e.sport))].sort((a, b) => sportRank(a) - sportRank(b));
  const list = state.events.filter((e) => !state.sport || e.sport === state.sport);
  // How many league blocks are shown (more load as the page is scrolled); back to the first ones on another sport.
  if (state.sportsShown?.sport !== (state.sport || '')) state.sportsShown = { sport: state.sport || '', n: SPORTS_BLOCK };
  const shown = state.sportsShown.n;
  const blocks = new Set(list.map((e) => `${e.sport}|${e.competition}`)).size;
  if (!state.featured || Date.now() - state.featured.at > 60_000) loadFeatured();
  // The big games' banners under the sports strip (football; all sports or football chosen).
  const banners = !state.sport || state.sport === 'futebol' ? bannerSection() : '';
  // Featured scorers (football only): single "Marcador" bets, under "Construa o seu ganho". An empty
  // list (still being built on the server) is retried sooner than a filled one.
  const football = !state.sport || state.sport === 'futebol';
  const scAge = state.scorers ? Date.now() - state.scorers.at : Infinity;
  if (football && scAge > (state.scorers?.list?.length ? 120_000 : 20_000)) loadScorers();
  return `<div class="page-title"><h1>Desporto</h1>${banners ? '' : '<p>Todos os eventos pré-jogo e ao vivo com odds disponíveis.</p>'}</div>
    <div class="sport-tiles" data-hscroll="sportStrip">
      <button class="sport-tile${!state.sport ? ' active' : ''}" data-sport="">${sportIcon('popular')}<span>Popular</span></button>
      ${sports.map((s) => `<button class="sport-tile${state.sport === s ? ' active' : ''}" data-sport="${esc(s)}">${sportIcon(s)}<span>${esc(SPORT_META[s]?.name || s)}</span></button>`).join('')}
      <a class="sport-tile" href="#/desporto/resultados">${sportIcon('resultados')}<span>Resultados</span></a>
    </div>
    ${banners}
    ${builderSection()}
    ${football ? scorersSection() : ''}
    <section class="section">${list.length ? groupByCompetition(list, { after: 4, insert: accaSection(), limit: shown }) : emptyEvents()}
      ${blocks > shown ? `<div class="sports-more" id="sportsMore"><div class="loading">A carregar mais jogos…</div></div>` : ''}</section>
    ${blocks > shown ? '' : footer()}`;
}

// The sports page shows its leagues a few blocks at a time: the next ones as the page reaches the end.
// The live page does the same with its games, 12 at a time.
const SPORTS_BLOCK = 8;
const LIVE_BLOCK = 12;
let sportsObserver = null;
function watchSportsMore() {
  sportsObserver?.disconnect();
  const el = $('#sportsMore') || $('#liveMore');
  if (!el || !('IntersectionObserver' in window)) return;
  sportsObserver = new IntersectionObserver((entries) => {
    if (!entries.some((x) => x.isIntersecting)) return;
    sportsObserver.disconnect();
    if (el.id === 'liveMore') state.liveShown.n += LIVE_BLOCK; else state.sportsShown.n += SPORTS_BLOCK;
    render({ keepScroll: true });
  }, { rootMargin: '400px 0px' });
  sportsObserver.observe(el);
}

// ---------- ready-made bets (sports page) ----------

let featuredLoading = false;
async function loadFeatured() {
  if (featuredLoading) return;
  featuredLoading = true;
  try {
    const f = await api('/api/featured');
    state.featured = { ...f, at: Date.now() };
    const { page, sub } = currentRoute();
    if ((page === 'desporto' && !sub) || page === 'home') render({ keepScroll: true });
  } catch { /* the board works without it */ } finally { featuredLoading = false; }
}

const shortWhen = (iso) => fmtWhen(iso).replace(' ', ', ');

let scorersLoading = false;
async function loadScorers() {
  if (scorersLoading) return;
  scorersLoading = true;
  try {
    const r = await api('/api/featured-scorers');
    state.scorers = { list: r.scorers || [], at: Date.now() };
    const { page, sub } = currentRoute();
    if ((page === 'desporto' && !sub) || page === 'home') render({ keepScroll: true });
  } catch { /* the board works without it */ } finally { scorersLoading = false; }
}

// "Jogadores em destaque": the surest anytime scorers across the next games, each a single "Marcador" bet.
function scorersSection() {
  const list = state.scorers?.list;
  if (!list?.length) return '';
  return `<section class="section scorers-sec"><div class="section-head"><h2>Jogadores em destaque</h2><small>Ligas grandes · marca a qualquer momento</small></div>
    ${carousel('scorerCar', list.map(scorerCard))}</section>`;
}

function scorerCard(s, i) {
  const ev = state.events.find((x) => x.id === s.eventId);
  const inSlip = state.slip.some((x) => x.betby && x.eventId === s.eventId && String(x.betby.marketId) === String(s.marketId) && x.betby.player === s.player);
  const badge = (side, name) => (ev ? sideBadge(ev, side, 'sm') : `<span class="sc-dot">${esc((name || '?').slice(0, 1))}</span>`);
  const face = `<div class="sc-emblem${s.photo ? ' has-photo' : ''}">${s.photo ? `<img class="sc-face" src="${esc(s.photo)}" alt="" loading="lazy">` : ''}<span class="sc-ball" aria-hidden="true">⚽</span></div>`;
  // The player's own team (badge + name) when we know which side he is on; otherwise the fixture.
  const team = s.side === 'home' ? s.home : s.side === 'away' ? s.away : null;
  const clubLine = s.side
    ? `<div class="sc-club">${badge(s.side, team)}<span>${esc(team)}</span></div>`
    : `<div class="sc-club"><span class="sc-vs">${esc(s.home)} <i>v</i> ${esc(s.away)}</span></div>`;
  const kit = [s.kitBody ? `data-kit="${esc(s.kitBody)}"` : '', s.kitTrim ? `data-kit2="${esc(s.kitTrim)}"` : ''].filter(Boolean).join(' ');
  return `<div class="scorer-card${s.live ? ' is-live' : ''}" ${kit}>
    <span class="sc-rank">${s.live ? '<i class="sc-livedot"></i>AO VIVO' : `#${i + 1}`}</span>
    ${face}
    <div class="sc-name">${esc(s.player)}</div>
    ${clubLine}
    <div class="sc-when">${s.live ? 'A decorrer' : esc(shortWhen(s.startTime))}</div>
    <button class="sc-odd${inSlip ? ' on' : ''}" data-scorer="${i}"><small>Marcador</small><strong>${fmtOdds(s.odds)}</strong></button>
  </div>`;
}

// Kit colours can't go in an inline style (the CSP forbids it), so they are set here after each render.
function applyScorerKits() {
  for (const el of $$('.scorer-card[data-kit]')) {
    el.style.setProperty('--kit', el.dataset.kit);
    if (el.dataset.kit2) el.style.setProperty('--kit2', el.dataset.kit2);
  }
}

// A featured scorer added as a single BETBY "Marcador" pick (combines in the slip like any other).
function addScorerPick(i) {
  const s = state.scorers?.list?.[i];
  if (!s) return;
  const key = `bb:${s.eventId}:${s.marketId}:${s.player}`;
  const idx = state.slip.findIndex((x) => itemKey(x) === key);
  if (idx >= 0) state.slip.splice(idx, 1);
  else state.slip.push({
    betby: { eventId: s.eventId, marketId: s.marketId, kind: s.kind, player: s.player, side: null }, odds: Number(s.odds),
    label: s.player, market: 'betby', marketName: BETBY_KIND_LABEL[s.kind] || 'Marcador',
    match: `${s.home} vs ${s.away}`, competition: 'Marcador', eventId: s.eventId,
  });
  autoMode(); saveSlip(); renderSlip();
  render({ keepScroll: true });
  if (idx < 0) setSlipOpen(true);
}

function builderCard(b, i) {
  return `<div class="combo-card builder" data-ball="${esc(b.legs[0]?.sport || 'futebol')}">
    <div class="combo-head"><div><strong>${esc(b.match)}</strong><small>${esc(shortWhen(b.startTime))}</small></div><span class="combo-icon">${ICON_SLIP}</span></div>
    <ul class="combo-legs">${b.legs.map((l) => `<li><span>${esc(l.marketName)} - </span><b>${esc(l.label)}</b></li>`).join('')}</ul>
    <button class="combo-btn" data-builder="${i}"><strong>${fmtOdds(b.odds)}</strong><small>CRIADOR DE APOSTAS</small></button>
  </div>`;
}

function accaCard(a, i, list = 'accas') {
  return `<div class="combo-card acca${a.big ? ' big' : ''}" data-ball="${esc(a.legs[0]?.sport || 'futebol')}">
    ${a.big ? '<div class="acca-badge">⭐ Grandes favoritos</div>' : ''}
    ${a.legs.map((l) => `<div class="acca-leg">
      <div class="acca-when">${sportBadge(l.sport, 14)} ${esc(shortWhen(l.startTime))}, ${esc(l.home)} - ${esc(l.away)}</div>
      <div class="acca-pick"><div><small>${esc(l.market === 'ml' ? 'Vencedor' : 'Resultado no fim do tempo regulamentar')}</small><b>${esc(l.label)}</b></div><span>${fmtOdds(l.odds)}</span></div>
    </div>`).join('')}
    <div class="acca-last">Início do último jogo: ${esc(shortWhen(a.lastStart))}</div>
    <div class="acca-foot"><span>Odds totais <b>${fmtOdds(a.odds)}</b></span><button class="primary-btn" data-acca="${i}" data-acca-list="${list}">Adicionar ao boletim</button></div>
  </div>`;
}

// "Construa o seu ganho" under the page title; "Apostas vencedoras" after the first four events.
function builderSection() {
  const b = state.featured?.builders;
  return b?.length ? `<section class="section"><div class="section-head"><h2>Construa o seu ganho</h2></div>${carousel('builderCar', b.map(builderCard))}</section>` : '';
}
// The sports page has the usual draw; the home page its own, the big clubs and leagues first.
function accaSection({ home = false } = {}) {
  const list = home ? 'topAccas' : 'accas';
  const a = state.featured?.[list];
  return a?.length ? `<div class="acca-section"><div class="section-head"><h2>🏆 Apostas vencedoras</h2></div>${carousel(home ? 'accaTopCar' : 'accaCar', a.map((x, i) => accaCard(x, i, list)))}</div>` : '';
}

/** A bet builder goes into the slip on its own (its legs are one bet on one match). */
function addBuilder(i) {
  const b = state.featured?.builders?.[i];
  if (!b) return;
  if (state.slip.length) toast('Boletim', 'O criador de apostas substituiu as seleções anteriores.');
  state.slip = [];
  state.builder = { eventId: b.eventId, match: b.match, competition: b.competition, startTime: b.startTime, legs: b.legs.map((l) => ({ ...l })), combo: legKey(b.legs) };
  saveSlip(); syncSelectedButtons(); renderSlip(); setSlipOpen(true);
}
// The picks of a ready-made bet, to tell later whether the slip still holds exactly them.
const legKey = (legs) => legs.map((l) => (l.betby ? `bb:${l.betby.marketId}:${l.betby.player}` : String(l.selectionId))).sort().join('-');
/** 'acca' while the slip is exactly one of the "Apostas vencedoras" as a multiple. */
const slipOrigin = () => (state.mode === 'multiple' && state.slip[0]?.acca && state.slip[0].acca === legKey(state.slip) ? 'acca' : undefined);

/** A ready-made multiple: its four picks into the slip (replacing other picks on those matches). */
function addAcca(i, list = 'accas') {
  const a = state.featured?.[list === 'topAccas' ? 'topAccas' : 'accas']?.[i];
  if (!a) return;
  state.builder = null;
  const events = new Set(a.legs.map((l) => l.eventId));
  state.slip = state.slip.filter((s) => !events.has(s.eventId));
  const acca = legKey(a.legs);
  for (const l of a.legs) {
    state.slip.push({ acca, selectionId: l.selectionId, eventId: l.eventId, market: l.market, marketName: l.marketName, code: l.code, label: l.label, odds: l.odds, match: `${l.home} vs ${l.away}`, competition: l.competition });
  }
  state.mode = 'multiple';
  saveSlip(); syncSelectedButtons(); renderSlip(); setSlipOpen(true);
  toast('Adicionado ao boletim', `Múltipla de ${a.legs.length} seleções`);
}

/** Shares a link: the phone's share sheet where there is one, else it is copied. */
async function shareLink(url, text) {
  if (navigator.share) {
    try { await navigator.share({ title: 'Bet62', text, url }); return; } catch (err) { if (err?.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); toast('Link copiado', 'Envie-o a quem quiser: abre o bilhete na Bet62.'); }
  catch { window.prompt('Copie o link do bilhete:', url); }
}

/**
 * A placed ticket shared on its own: "Partilhar" opens just the ticket, drawn as a picture in the
 * stories format (1080×1920), with its link; the phone's share sheet sends the picture (Instagram,
 * WhatsApp…), or it is saved, or the link is copied. The amounts can be left out of the picture.
 */
async function shareBet(id, text = null, bet = null) {
  const b = (state.myBets || []).find((x) => x.id === id) || bet;
  let url;
  try { ({ url } = await api(`/api/bets/${id}/share`, { method: 'POST', body: {} })); } catch (err) { toast('Partilhar', err.message, 'error'); return; }
  const msg = text || (b?.status === 'won' ? `Bilhete vencedor na Bet62 🏆 (odd ${fmtOdds(b.totalOdds)})` : 'Vê o meu bilhete na Bet62');
  if (!b) return shareLink(url, msg);
  openModal('Partilhar bilhete', `<div class="tk-share-box">
      <img class="tk-share-pic" id="tkSharePic" alt="O bilhete, como vai ser partilhado">
      <label class="check"><input type="checkbox" id="tkShareMoney" checked> Mostrar os valores (aposta e retorno)</label>
      <div class="tk-share-acts">
        <button type="button" class="primary-btn" id="tkShareGo">↗ Partilhar</button>
        <button type="button" class="outline-btn" id="tkShareSave">⬇ Guardar imagem</button>
        <button type="button" class="ghost-btn" id="tkShareLink">🔗 Copiar link</button>
      </div></div>`);
  const pic = $('#tkSharePic');
  let blob = null;
  const draw = async () => {
    blob = await ticketPicture(b, url, { money: $('#tkShareMoney')?.checked });
    // As a data: URL (the page's security rules allow those for pictures, not blob: ones).
    if (pic && blob) pic.src = await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(blob); });
  };
  await draw();
  $('#tkShareMoney')?.addEventListener('change', draw);
  const file = () => new File([blob], `bilhete-bet62-${b.ref || b.id}.png`, { type: 'image/png' });
  $('#tkShareGo')?.addEventListener('click', async () => {
    const f = blob && file();
    if (f && navigator.canShare?.({ files: [f] })) {
      try { await navigator.share({ files: [f], title: 'Bet62', text: `${msg} ${url}` }); return; } catch (err) { if (err?.name === 'AbortError') return; }
    }
    shareLink(url, msg);
  });
  $('#tkShareSave')?.addEventListener('click', () => {
    if (!blob) return;
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: file().name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Imagem guardada', 'Publique-a nos stories ou envie-a a quem quiser.');
  });
  $('#tkShareLink')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(url); toast('Link copiado', 'Abre só este bilhete na Bet62.'); } catch { window.prompt('Copie o link do bilhete:', url); }
  });
}

/** Where a pick stands, in words (for the picture): kick-off, minute and score, or the result. */
function legStateText(l, open) {
  if (open && l.eventStatus === 'live') return `● ${l.clock || 'Ao vivo'}${l.score ? ` · ${l.score}` : ''}`;
  if (l.eventStatus === 'finished') return `Terminado${l.score ? ` · ${l.score}` : ''}`;
  if (l.eventStatus === 'cancelled') return 'Jogo cancelado';
  if (l.eventStatus === 'live') return `Ao vivo${l.score ? ` · ${l.score}` : ''}`;
  return fmtWhen(l.startTime);
}

/**
 * The ticket drawn on a 1080×1920 canvas (the stories format): a PNG Blob. Fixed zones, so it never
 * overlaps: the ticket on top, the footer at the bottom, its rows sized to
 * fit however many picks it has (the rest counted as "+ N seleções"); the BET62 mark large and faint behind the picks.
 */
async function ticketPicture(b, url, { money: showMoney = true } = {}) {
  const W = 1080, H = 1920, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  try { await document.fonts?.ready; } catch { /* system font */ }
  const F = (w, px) => `${w} ${px}px Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
  const LIME = '#7cff6b', TEXT = '#e8eaed', SUB = '#9aa3ad', CARD = '#20262c', LINE = '#343b43', RED = '#ff6b81';
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
  const fit = (t, max) => { let s = String(t || ''); if (g.measureText(s).width <= max) return s; while (s.length > 1 && g.measureText(`${s}…`).width > max) s = s.slice(0, -1); return `${s}…`; };
  const brand = (cx, y, px, alpha = 1) => {
    g.save(); g.globalAlpha = alpha; g.font = F(900, px); g.textAlign = 'left';
    const bw = g.measureText('BET').width, nw = g.measureText('62').width, bx = cx - (bw + nw) / 2;
    g.fillStyle = '#ffffff'; g.fillText('BET', bx, y);
    g.fillStyle = LIME; if (alpha === 1) { g.shadowColor = 'rgba(124,255,107,.6)'; g.shadowBlur = 30; }
    g.fillText('62', bx + bw, y); g.restore();
  };
  // Background: dark, a lime glow at the top.
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0d1a12'); bg.addColorStop(0.45, '#14191e'); bg.addColorStop(1, '#0f1317');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W / 2, 110, 20, W / 2, 110, 700); glow.addColorStop(0, 'rgba(124,255,107,.28)'); glow.addColorStop(1, 'rgba(124,255,107,0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, 900);
  // Zones: the ticket between y 90 and 1680 (the BET62 mark is in its background); the footer below.
  const [badge] = TICKET_BADGE[b.status] || TICKET_BADGE.open;
  const [kind] = TICKET_KIND[b.origin] || TICKET_KIND[b.type] || TICKET_KIND.single;
  const open = b.status === 'open';
  const legs = b.legs || [];
  const x = 60, w = W - 120, zoneTop = 90, maxH = 1680 - zoneTop;
  const headH = 170, moneyH = 170, padB = 40;
  const room = maxH - headH - moneyH - 30 - padB;
  const MIN = 112, MAX = 170;
  let shown = legs, rowH = Math.min(MAX, Math.floor(room / Math.max(1, legs.length)));
  if (rowH < MIN) { const n = Math.max(1, Math.floor((room - 56) / MIN)); shown = legs.slice(0, n); rowH = Math.min(MAX, Math.floor((room - 56) / n)); }
  const more = legs.length - shown.length;
  const h = headH + shown.length * rowH + (more ? 56 : 0) + 30 + moneyH + padB;
  // A short ticket sits in the middle of its zone (no empty band under it).
  const top = zoneTop + Math.max(0, Math.round((maxH - h) / 2));
  g.fillStyle = CARD; rr(x, top, w, h, 40); g.fill();
  // The BET62 mark, faint and tilted, behind the picks.
  g.save(); rr(x, top, w, h, 40); g.clip();
  g.translate(W / 2, top + h / 2); g.rotate(-0.32); brand(0, 100, Math.min(320, h * 0.42), 0.08); g.restore();
  g.strokeStyle = LINE; g.lineWidth = 3; rr(x, top, w, h, 40); g.stroke();
  g.fillStyle = LIME; rr(x, top, w, 10, [40, 40, 0, 0]); g.fill();
  // Head: what it is, how many picks, its status.
  g.textAlign = 'left'; g.fillStyle = TEXT; g.font = F(900, 56);
  g.fillText(fit(kind, w - 420), x + 50, top + 98);
  g.fillStyle = SUB; g.font = F(600, 34);
  g.fillText(`${legs.length} ${legs.length === 1 ? 'seleção' : 'seleções'}${b.boostPct ? ` · Boost +${b.boostPct}%` : ''}`, x + 50, top + 146);
  const st = { open: ['#3a3210', '#f5c542'], won: ['#103a1d', LIME], lost: ['#3a1218', RED], void: ['#2a2f35', SUB], cashout: ['#10303a', '#5fd4ff'] }[b.status] || ['#2a2f35', SUB];
  g.font = F(800, 34); const tw = g.measureText(badge).width + 64;
  g.fillStyle = st[0]; rr(x + w - 50 - tw, top + 62, tw, 66, 33); g.fill();
  g.fillStyle = st[1]; g.textAlign = 'center'; g.fillText(badge, x + w - 50 - tw / 2, top + 107);
  // The picks: three lines when there is room (pick, market · match, when), else the "when" under the odd.
  const full = rowH >= 140;
  const big = full ? 42 : rowH >= 124 ? 38 : 34, small = full ? 30 : rowH >= 124 ? 27 : 25;
  let y = top + headH;
  for (const l of shown) {
    g.strokeStyle = LINE; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 40, y); g.lineTo(x + w - 40, y); g.stroke();
    const live = open && l.eventStatus === 'live';
    const mark = { won: ['✓', LIME], lost: ['✕', RED], void: ['—', SUB] }[l.status];
    const mid = y + rowH / 2;
    g.beginPath(); g.arc(x + 80, mid, 22, 0, Math.PI * 2);
    g.strokeStyle = mark ? mark[1] : live ? RED : '#5b636c'; g.lineWidth = 4; g.stroke();
    if (mark) { g.fillStyle = mark[1]; g.font = F(900, 28); g.textAlign = 'center'; g.fillText(mark[0], x + 80, mid + 10); }
    const textW = w - 330, oddX = x + w - 50;
    const when = legStateText(l, open);
    g.textAlign = 'left';
    if (full) {
      g.fillStyle = TEXT; g.font = F(800, big); g.fillText(fit(l.label || l.code, textW), x + 130, mid - 22);
      g.fillStyle = SUB; g.font = F(500, small); g.fillText(fit(`${l.marketName && l.market !== '1x2' ? l.marketName : 'Resultado final'} · ${l.match}`, textW), x + 130, mid + 18);
      g.fillStyle = live ? RED : '#7d868f'; g.font = F(700, small - 2); g.fillText(fit(when, textW), x + 130, mid + 56);
      g.textAlign = 'right'; g.fillStyle = TEXT; g.font = F(900, big + 6); g.fillText(fmtOdds(l.odds), oddX, mid + 16);
    } else {
      g.fillStyle = TEXT; g.font = F(800, big); g.fillText(fit(l.label || l.code, textW), x + 130, mid - 8);
      g.fillStyle = SUB; g.font = F(500, small); g.fillText(fit(`${l.marketName && l.market !== '1x2' ? l.marketName : 'Resultado final'} · ${l.match}`, textW), x + 130, mid + 30);
      g.textAlign = 'right'; g.fillStyle = TEXT; g.font = F(900, big + 4); g.fillText(fmtOdds(l.odds), oddX, mid - 4);
      g.fillStyle = live ? RED : '#7d868f'; g.font = F(700, small - 3); g.fillText(fit(when, 230), oddX, mid + 30);
    }
    y += rowH;
  }
  if (more) { g.textAlign = 'center'; g.fillStyle = SUB; g.font = F(700, 32); g.fillText(`+ ${more} ${more === 1 ? 'seleção' : 'seleções'}`, W / 2, y + 40); y += 56; }
  // The money (or just the odds), each value fitted to its column.
  const by = y + 30;
  g.fillStyle = 'rgba(15,19,23,.85)'; rr(x + 36, by, w - 72, moneyH, 28); g.fill();
  const done = b.status === 'won' || b.status === 'cashout';
  const ret = done ? (Number(b.payout) || 0) + (Number(b.boost) || 0) : Number(b.potential) || 0;
  const cells = showMoney
    ? [['Aposta', money(b.stake)], ['Odd total', fmtOdds(b.totalOdds)], [done ? 'Ganho' : open ? 'Retorno potencial' : 'Retorno', money(ret)]]
    : [['Odd total', fmtOdds(b.totalOdds)]];
  const cw = (w - 72) / cells.length;
  cells.forEach(([k, v], i) => {
    const cx = x + 36 + cw * i + cw / 2, last = i === cells.length - 1;
    g.textAlign = 'center'; g.fillStyle = SUB; g.font = F(600, 30); g.fillText(fit(k, cw - 24), cx, by + 60);
    let px = last ? 56 : 50; g.font = F(900, px);
    while (px > 30 && g.measureText(v).width > cw - 30) { px -= 2; g.font = F(900, px); }
    g.fillStyle = last && (done || showMoney) ? LIME : TEXT; g.fillText(v, cx, by + 130);
  });
  // Footer, in its own zone under the ticket.
  g.textAlign = 'center'; g.fillStyle = TEXT; g.font = F(800, 38);
  g.fillText(open ? 'Faça a mesma aposta na Bet62' : 'Aposte na Bet62', W / 2, 1755);
  g.fillStyle = LIME; g.font = F(900, 46); g.fillText(new URL(url).host, W / 2, 1815);
  g.fillStyle = '#6f7780'; g.font = F(600, 26); g.fillText(`${b.ref || ''}  ·  18+  ·  Jogue com responsabilidade`, W / 2, 1875);
  return new Promise((ok) => c.toBlob(ok, 'image/png'));
}

/** #/b/<token>: a ticket someone shared; its picks still open can be copied into the slip. */
function sharedBetPage(token) {
  const cur = state.sharedBet;
  if (cur?.token !== token) {
    state.sharedBet = { token };
    api(`/api/shared-bets/${encodeURIComponent(token)}`)
      .then((d) => { state.sharedBet = { token, ticket: d.ticket }; })
      .catch((err) => { state.sharedBet = { token, error: err.message }; })
      .finally(() => { if (currentRoute().page === 'b') render({ keepScroll: true }); });
    return '<div class="loading">A carregar o bilhete…</div>';
  }
  if (cur.error) return `<div class="panel empty">${esc(cur.error)}<div class="hero-actions"><a class="outline-btn" href="#/desporto">Ver jogos</a></div></div>${footer()}`;
  if (!cur.ticket) return '<div class="loading">A carregar o bilhete…</div>';
  const t = cur.ticket;
  const open = t.legs.filter((l) => l.selectionId).map((l) => l.selectionId);
  return `<div class="page-title"><h1>🎟️ Bilhete partilhado</h1><p>Um bilhete da Bet62, com as odds e o resultado de cada seleção.</p></div>
    <div class="tickets shared-ticket">${ticketCard(t)}</div>
    <div class="hero-actions shared-actions">${open.length ? `<a class="primary-btn" href="#/bilhete/${open.join('-')}">Copiar ${open.length === t.legs.length ? 'as apostas' : `${open.length} ${open.length === 1 ? 'seleção' : 'seleções'} em aberto`} para o boletim</a>` : ''}
      <a class="outline-btn" href="#/desporto">Ver jogos</a></div>${footer()}`;
}

/**
 * A ticket shared from the Telegram channel (#/bilhete/12-34-56): its picks go into the slip at
 * the current prices (a closed one, or a game already started, is left out), then the sports page.
 */
async function openSharedTicket(ids) {
  location.replace('#/desporto');
  try {
    const { legs, missing } = await api(`/api/slip-legs?ids=${encodeURIComponent(ids)}`);
    if (!legs.length) { toast('Bilhete', 'Os jogos deste bilhete já começaram ou as odds fecharam.'); return; }
    state.builder = null;
    const events = new Set(legs.map((l) => l.eventId));
    state.slip = state.slip.filter((s) => !events.has(s.eventId));
    for (const l of legs) {
      state.slip.push({ selectionId: l.selectionId, eventId: l.eventId, market: l.market, marketName: l.marketName, code: l.code, label: l.label, odds: l.odds, match: `${l.home} vs ${l.away}`, competition: l.competition });
    }
    state.mode = state.slip.length >= 2 ? 'multiple' : 'single';
    saveSlip(); syncSelectedButtons(); renderSlip(); setSlipOpen(true);
    toast('Bilhete adicionado ao boletim', missing ? `${legs.length} seleções (${missing} já não disponível)` : `${legs.length} seleções`);
  } catch (err) { toast('Bilhete', err.message, 'error'); }
}

// A leg the others make certain (double chance covering the result) counts as 1.00, as on the server.
const impliedLeg = (l, legs) => l.market === 'dc' && legs.some((r) => r.market === '1x2' && String(l.code).includes(r.code));
// A card of "Melhores escolhas" carries its boost (b.boost.pct), priced as the server does.
// A builder with a scorer (a BETBY leg) takes the player margin on top, as on the server.
const builderTotal = (b) => Math.round(b.legs.reduce((p, l) => p * (impliedLeg(l, b.legs) ? 1 : l.odds), 1) * (state.config?.builderFactor ?? 1)
  * (b.legs.some((l) => l.betby) ? state.config?.playerBuilderFactor ?? 1 : 1) * (1 + (b.boost?.pct || 0) / 100) * 100) / 100;

function resultsPage() {
  setTimeout(async () => {
    try {
      const { events } = await api('/api/results');
      const box = $('#resultsBox');
      if (!box) return;
      box.innerHTML = events.length
        ? `<div class="comp-block">${events.map((e) => `<div class="event-row">
            <div class="event-time">${esc(fmtWhen(e.startTime)).replace(' ', '<br>')}</div>
            <div class="event-teams"><div><span>${esc(tname(e, 'home'))}</span><b>${e.homeScore}</b></div><div><span>${esc(tname(e, 'away'))}</span><b>${e.awayScore}</b></div></div>
            <div><span class="result-pill">${esc(e.competition)}</span></div></div>`).join('')}</div>`
        : '<div class="panel empty">Ainda não há resultados.</div>';
    } catch (err) { toast('Erro', err.message, 'error'); }
  });
  return `<div class="page-title"><h1>Resultados</h1><p>Jogos terminados recentemente.</p></div>
    <div class="sport-strip"><a class="sport-pill" href="#/desporto">‹ Voltar ao desporto</a></div>
    <section class="section" id="resultsBox"><div class="loading">A carregar…</div></section>${footer()}`;
}

const ICON_SLIP = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 10h6M8 14h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="16.5" cy="10" r="1.4" fill="currentColor"/></svg>';
const ICON_TV = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="6" width="19" height="13" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 2.5l4 3.5 4-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 10v5l4.5-2.5z" fill="currentColor"/></svg>';
const ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 8v8l6-4z" fill="currentColor"/></svg>';
const ICON_EXPAND = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const expandBtn = () => `<button class="expand-btn" data-expand title="Expandir" aria-label="Expandir">${ICON_EXPAND}</button>`;
const ICON_STATS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
const ICON_PITCH = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 5v14M2 9.5h3v5H2M22 9.5h-3v5h3" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="2.4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';

function livePage() {
  const all = state.events.filter((e) => e.status === 'live');
  // TV on: only games with live video. Then the sport chosen in the strip.
  const withTv = state.liveTv ? all.filter((e) => e.stream) : all;
  const present = [...new Set(withTv.map((e) => e.sport))].sort((a, b) => sportRank(a) - sportRank(b));
  if (state.liveSport && !present.includes(state.liveSport)) state.liveSport = '';
  const live = state.liveSport ? withTv.filter((e) => e.sport === state.liveSport) : withTv;
  const tvCount = all.filter((e) => e.stream).length;
  const strip = `<div class="sport-tiles live-sports" data-hscroll="liveSports">
      <button class="sport-tile${!state.liveSport ? ' active' : ''}" data-live-sport="">${sportIcon('popular')}<span>Todos</span><i class="tile-n">${withTv.length}</i></button>
      ${present.map((sp) => `<button class="sport-tile${state.liveSport === sp ? ' active' : ''}" data-live-sport="${esc(sp)}">${sportIcon(sp)}<span>${esc(SPORT_META[sp]?.name || sp)}</span><i class="tile-n">${withTv.filter((e) => e.sport === sp).length}</i></button>`).join('')}
    </div>`;
  // Football first, then the other sports; in each, by league: big, medium, small, the rest.
  const sports = [...new Set(live.map((e) => e.sport))].sort((a, b) => sportRank(a) - sportRank(b));
  // A few games at a time (more as the page is scrolled); back to the first ones on another filter.
  const key = `${state.liveSport || ''}|${state.liveTv ? 1 : 0}`;
  if (state.liveShown?.key !== key) state.liveShown = { key, n: LIVE_BLOCK };
  let left = state.liveShown.n;
  const moreLive = live.length > left;
  const blocks = sports.map((sp) => {
    const list = live.filter((e) => e.sport === sp).sort(liveRank).slice(0, Math.max(0, left));
    left -= list.length;
    if (!list.length) return '';
    return `<section class="section"><div class="section-head"><h2>${sportBadge(sp, 22)} ${esc(SPORT_META[sp]?.name || sp)} <small class="muted">${list.length}</small></h2></div>
      <div class="live-grid grid">${list.map(liveCard).join('')}</div></section>`;
  }).join('');
  const empty = state.liveTv ? 'Nenhum jogo com transmissão ao vivo neste momento.' : 'Não há eventos ao vivo neste momento.';
  // The live data provider is down: its games are hidden (they would show a frozen clock) until it is back.
  const down = state.config?.liveDown
    ? '<div class="panel live-down">⏳ <b>Jogos ao vivo temporariamente indisponíveis.</b> Estamos a receber os dados novamente — os jogos voltam a aparecer aqui em breve. As suas apostas estão guardadas.</div>' : '';
  return `<div class="page-title live-title"><div><h1><span class="live-dot"></span>Ao Vivo</h1></div>
      <button class="tv-toggle${state.liveTv ? ' active' : ''}" data-live-tv title="Só jogos com transmissão" aria-pressed="${state.liveTv}">${ICON_TV}<small>${tvCount}</small></button></div>
    ${down}
    ${all.length ? strip : ''}
    ${live.length ? blocks : `<div class="panel empty">${state.eventsLoaded ? empty : 'A carregar…'}</div>`}
    ${moreLive ? '<div class="sports-more" id="liveMore"><div class="loading">A carregar mais jogos…</div></div>' : footer()}`;
}


function casinoGameCard(g, i) {
  return `<button class="game-card" data-game="${i}">
    <div class="game-art">${g.image ? gameArt(g.image) : '🎰'}</div>
    <div class="game-info"><strong>${esc(g.name)}</strong><small>${esc(g.provider)} · ${esc(g.category)}</small></div></button>`;
}

const CASINO_PAGE = 48;
// A provider, a tab or a search: the first page, then more load by themselves as the list is scrolled
// (infinite scroll). With thousands of games, loading them all at once froze the page.
const CASINO_ALL = 72;
// The lobby (the home casino view) is drawn one block of rows at a time; more blocks render as the page
// is scrolled, so the many provider rows never all hit the DOM at once.
const CASINO_ROW_BLOCK = 4;

/** A lobby card (BigBang): opens the game's page. */
const isExclusive = (id) => !!state.casinoLobby?.exclusive?.includes(id);
const lobbyCard = (g) => `<button class="game-card" data-game-id="${g.id}" title="${esc(g.name)}">
    <div class="game-art">${g.image ? gameArt(g.image) : '🎰'}${isExclusive(g.id) ? '<span class="excl-badge">Exclusivo</span>' : ''}</div>
    <div class="game-info"><strong>${esc(g.name)}</strong><small>${esc(g.provider)}</small></div></button>`;

// ---------- "Os meus jogos": played recently (open straight away, ▶) and favourites (♥) ----------
function ensureCasinoMine(force = false) {
  if (!state.user) { state.casinoMine = null; return; }
  const who = state.user.id;
  if (!force && state.casinoMine?.for === who && Date.now() - state.casinoMine.at < 60_000) return;
  state.casinoMine = { ...(state.casinoMine?.for === who ? state.casinoMine : { recent: [], favorites: [] }), for: who, at: Date.now() };
  api('/api/casino/mine').then((r) => {
    if (state.user?.id !== who) return;
    const ids = (x) => JSON.stringify([x.recent, x.favorites, x.forYou || [], ...(x.because || []).map((b) => b.games)].map((l) => l.map((g) => g.id)));
    const before = ids(state.casinoMine);
    Object.assign(state.casinoMine, { recent: r.recent || [], favorites: r.favorites || [], forYou: r.forYou || [], because: r.because || [] });
    const now = ids(state.casinoMine);
    if (now !== before && currentRoute().page === 'casino' && currentRoute().sub !== 'jogar') render({ keepScroll: true });
  }).catch(() => {});
}
const isFavorite = (id) => !!state.casinoMine?.favorites.some((g) => g.id === id);
/** A game played recently: one touch opens it again (the ▶ on the picture). */
const recentCard = (g) => `<button class="game-card recent-card" data-play-id="${g.id}" title="Jogar outra vez">
    <div class="game-art">${g.image ? gameArt(g.image) : '🎰'}<span class="play-badge" aria-hidden="true">▶</span></div>
    <div class="game-info"><strong>${esc(g.name)}</strong><small>${g.playedAt ? playedAgo(g.playedAt) : esc(g.provider)}</small></div></button>`;
/** "há 5 minutos", "há 1 hora", "há 3 dias". */
function playedAgo(iso) {
  const m = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (m < 60) return `há ${m} ${m === 1 ? 'minuto' : 'minutos'}`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} ${h === 1 ? 'hora' : 'horas'}`;
  const d = Math.round(h / 24);
  return `há ${d} ${d === 1 ? 'dia' : 'dias'}`;
}

// The casino's tabs, as chips above the banner: the lobby first, then the kinds of game most looked
// for (Slots, Casino ao Vivo, Roleta, Blackjack…), then the rest of the house tabs that have games.
const CAT_ICON = {
  '': '✨', slots: '🎰', 'ao-vivo': '🔴', roleta: '🎡', blackjack: '🃏', jackpots: '💰', crash: '🚀', populares: '🔥', novos: '🆕',
  baccarat: '🎴', megaways: '⚡', instantaneos: '🎯', mesa: '♠️', exclusivos: '⭐', 'alta-volatilidade': '🌋', 'jackpot-progressivo': '🏆',
};
const CAT_ORDER = ['slots', 'ao-vivo', 'roleta', 'blackjack', 'jackpots', 'crash', 'populares', 'novos'];
function casinoCats() {
  const cats = (state.casinoLobby?.categories || []).map((c) => ({ ...c, at: CAT_ORDER.includes(c.key) ? CAT_ORDER.indexOf(c.key) : 99 }))
    .sort((a, b) => a.at - b.at);
  return state.casino.bigbang && cats.length ? [{ key: '', label: 'Início' }, ...cats]
    : [{ key: '', label: 'Todos' }, { key: 'Slots', label: 'Slots' }, { key: 'Ao Vivo', label: 'Ao Vivo' }];
}
function casinoProviderMark(provider, className = 'casino-provider-mark') {
  const q = String.fromCharCode(34);
  return provider && provider.logo
    ? '<img class=' + q + className + q + ' src=' + q + esc(provider.logo) + q + ' alt=' + q + q + ' loading=' + q + 'lazy' + q + ' decoding=' + q + 'async' + q + '>'
    : '<span class=' + q + className + ' casino-provider-fallback' + q + ' aria-hidden=' + q + 'true' + q + '>&#127922;</span>';
}
// A width step class for a progress bar (0–100% in tens) — avoids inline styles (CSP).
const pwClass = (pct) => `pw-${Math.min(100, Math.max(0, Math.round((Number(pct) || 0) / 10) * 10))}`;
function promoCard({ type, icon, eyebrow, title, copy, cta, action, disabled, pct = null, ready = false, desc = '' }) {
  const bar = pct === null ? '' : `<div class="pb-progress"><i class="${pwClass(pct)}"></i></div>`;
  const descLine = desc ? `<span class="pb-desc">${esc(desc)}</span>` : '';
  return `<article class="promo-banner pb-${type}${ready ? ' pb-ready' : ''}">
      <span class="pb-shine" aria-hidden="true"></span>
      <div class="pb-icon" aria-hidden="true">${icon}</div>
      <div class="pb-body"><small class="pb-eyebrow">${eyebrow}</small><strong class="pb-title">${esc(title)}</strong>${descLine}<p class="pb-copy">${copy}</p>${bar}</div>
      <button class="pb-cta" data-action="${action}"${disabled ? ' disabled' : ''}>${esc(cta)}</button>
    </article>`;
}
function casinoPromoData() {
  const r = state.casinoRewards || {};
  const firstChecked = !state.user || !!r.firstDeposit;
  const firstDone = !!state.user && firstChecked && (r.firstDeposit ? r.firstDeposit.hasDeposited : !state.user.firstDeposit);
  const firstUnavailable = !!state.user && firstChecked && !firstDone && r.firstDeposit?.eligible === false;
  const firstLabel = !state.user ? 'Iniciar sessão' : !firstChecked ? 'A verificar' : firstDone ? 'Indisponível' : firstUnavailable ? 'Indisponível' : 'Ativar bónus';
  const firstCopy = !state.user ? 'Entre para consultar a oferta.' : !firstChecked ? 'A verificar a elegibilidade da conta…' : firstDone
    ? 'Bónus indisponível: o primeiro depósito já foi realizado.'
    : firstUnavailable ? `Oferta temporariamente indisponível: ${esc(r.firstDeposit.reason || 'elegibilidade não confirmada')}.`
    : r.firstDeposit?.signupAccepted ? 'Oferta selecionada no registo. Deposite €20 para receber 100 Free Spins.'
      : 'Deposite €20 e receba <b>100 Free Spins</b> no primeiro depósito.';
  const deposited = Number(r.weeklyDepositCents || 0) / 100;
  const scratch = r.scratch || {};
  const scratchCopy = !state.user ? 'Inicie sessão para ver o seu progresso semanal.'
    : scratch.used ? 'Já utilizou a raspadinha desta semana.'
      : scratch.eligible ? '<b>Desbloqueada!</b> Raspe e ganhe rodadas grátis.'
        : deposited >= 10 && scratch.reason ? `Disponível após resolver: ${esc(scratch.reason)}.`
        : `Deposite mais <b>${money(Math.max(0, 10 - deposited))}</b> esta semana para desbloquear.`;
  const wheel = r.wheel || {};
  const wheelCopy = !state.user ? 'Inicie sessão para ver o seu progresso semanal.'
    : wheel.configured ? wheel.used ? 'Já utilizou o giro desta semana.' : wheel.eligible ? '<b>Pronto!</b> Rode a roleta e ganhe rodadas.'
      : deposited >= 15 && wheel.reason ? `Disponível após resolver: ${esc(wheel.reason)}.`
        : `Deposite mais <b>${money(Math.max(0, 15 - deposited))}</b> esta semana.`
      : `Depósitos esta semana: ${money(deposited)}. Prémios em configuração.`;
  return [{ type: 'first', icon: '🎁', eyebrow: 'BOAS-VINDAS · €20 → 100 FS', title: 'Primeiro depósito', copy: firstCopy,
      cta: firstLabel, action: 'casino-first-deposit', disabled: !firstChecked || firstDone || firstUnavailable, ready: !firstDone && !firstUnavailable && !!state.user },
    { type: 'scratch', icon: '🎟️', eyebrow: `RASPADINHA · ${money(deposited)} / €10`, title: 'Raspadinha da semana', desc: 'Free Spins + Free Bets', copy: scratchCopy,
      cta: scratch.used ? 'Já utilizada' : 'Raspar', action: 'casino-weekly-scratch', disabled: !scratch.eligible, pct: deposited / 10 * 100, ready: !!scratch.eligible },
    { type: 'wheel', icon: '🎡', eyebrow: `GIRO DA SORTE · ${money(deposited)} / €15`, title: 'Giro da sorte', desc: 'Free Spins', copy: wheelCopy,
      cta: wheel.used ? 'Já utilizado' : wheel.configured ? 'Girar' : 'Em breve', action: 'casino-weekly-wheel', disabled: !wheel.eligible, pct: deposited / 15 * 100, ready: !!wheel.eligible }];
}
const casinoPromoCards = () => casinoPromoData().map(promoCard).join('');

// The casino's top banners (one big and two stacked on a computer, a carousel on a phone): the
// Christmas week (its Christmas collection), "Descubra os seus bónus" (the VIP page) and the monthly
// ranking. Their pictures move with the mouse on a computer and with the scroll / swipe on a phone
// (--mx/--my/--px/--py, set by watchPromoHero).
// The Christmas banner opens the casino's own list with the Christmas games (a search: no banners on top).
const natalLink = () => 'data-action="casino-natal"';

function casinoPromoHero() {
  const cta = (label, attrs) => {
    const tag = attrs.startsWith('href') ? 'a' : 'button';
    return `<${tag} class="ph-cta" ${attrs}><span>${esc(label)}</span><i aria-hidden="true">›</i></${tag}>`;
  };
  // A carousel of pictures (title and art in each), every one the same height, with only our button over it:
  // the Christmas week (2:1 on a computer, 1080 × 940 on a phone), then the bonuses and the monthly race.
  const card = ({ type, pc, phone, title, button, first }) => `<article class="ph-card ph-pic ph-${type}">
      <picture class="ph-picture">${phone ? `<source media="(max-width: 900px)" srcset="/img/promo/${phone}">` : ''}<img class="ph-img" src="/img/promo/${pc}" alt="" aria-hidden="true"${first ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async"></picture>
      <h2 class="sr-only">${esc(title)}</h2>${button}
    </article>`;
  const cards = [
    card({ type: 'natal', pc: 'pc-natal.jpg', phone: 'm-natal.jpg', title: 'Semana de Natal: descubra as slots. Divirta-se, prémios esperam por si!', button: cta('Participar já', natalLink()), first: true }),
    card({ type: 'vip', pc: 'm-bonus.jpg', title: 'Bónus de depósito: descubra os seus bónus', button: cta('Obter bónus', 'href="#/bonus"') }),
    card({ type: 'rank', pc: 'm-rank.jpg', title: 'Classificação mensal', button: cta('Participar', 'href="#/classificacao/mensal"') }),
  ];
  setTimeout(watchPromoHero, 0);
  return `<section class="ph ph-carousel" aria-roledescription="carrossel" aria-label="Promoções do casino">
    <div class="ph-track" id="phTrack">${cards.join('')}</div>
    <button class="ph-nav prev" data-action="ph-go" data-dir="-1" aria-label="Anterior">‹</button>
    <button class="ph-nav next" data-action="ph-go" data-dir="1" aria-label="Seguinte">›</button>
    <div class="ph-dots" aria-hidden="true">${cards.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>
  </section>`;
}
/** The banner card nearest the carousel's left edge. */
const phIndex = (t) => { const kids = [...t.children]; let best = 0; kids.forEach((k, i) => { if (Math.abs(k.offsetLeft - t.offsetLeft - t.scrollLeft) < Math.abs(kids[best].offsetLeft - t.offsetLeft - t.scrollLeft)) best = i; }); return best; };
function phGo(dir) {
  const t = document.getElementById('phTrack');
  if (!t) return;
  const kids = [...t.children];
  const atEnd = t.scrollLeft + t.clientWidth >= t.scrollWidth - 4;
  const i = dir > 0 && atEnd ? 0 : Math.max(0, Math.min(kids.length - 1, phIndex(t) + dir));
  t.scrollTo({ left: kids[i].offsetLeft - t.offsetLeft, behavior: 'smooth' });
}
// The banners' pictures follow the mouse (computer) or the page / carousel scroll (phone).
let promoHeroRaf = 0;
function promoHeroScroll() {
  if (promoHeroRaf) return;
  promoHeroRaf = requestAnimationFrame(() => {
    promoHeroRaf = 0;
    const vh = window.innerHeight || 1;
    const vw = window.innerWidth || 1;
    for (const card of document.querySelectorAll('.ph-card')) {
      const r = card.getBoundingClientRect();
      const py = Math.max(-1, Math.min(1, ((r.top + r.height / 2) - vh / 2) / (vh / 2)));
      const px = Math.max(-1, Math.min(1, ((r.left + r.width / 2) - vw / 2) / (vw / 2)));
      card.style.setProperty('--py', py.toFixed(3));
      card.style.setProperty('--px', px.toFixed(3));
    }
  });
}
function watchPromoHero() {
  const track = document.getElementById('phTrack');
  if (!track || track.dataset.watch) return;
  track.dataset.watch = '1';
  track.addEventListener('scroll', promoHeroScroll, { passive: true });
  for (const card of track.querySelectorAll('.ph-card')) {
    card.addEventListener('mousemove', (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', (((e.clientX - r.left) / r.width) * 2 - 1).toFixed(3));
      card.style.setProperty('--my', (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(3));
    });
    card.addEventListener('mouseleave', () => { card.style.setProperty('--mx', '0'); card.style.setProperty('--my', '0'); });
  }
  promoHeroScroll();
}
window.addEventListener('scroll', () => { if (document.getElementById('phTrack')) promoHeroScroll(); }, { passive: true });

// ---------- "Corridas de apostas" (#/classificacao/diario|semanal|mensal, server/races.js) ----------
const RACE_TABS = [['diario', 'daily', 'Diário', 'diária'], ['semanal', 'weekly', 'Semanalmente', 'semanal'], ['mensal', 'monthly', 'Mensal', 'mensal']];
const raceTab = (sub) => RACE_TABS.find((t) => t[0] === sub) || RACE_TABS[1];
async function ensureRace(kind, force = false) {
  const uid = state.user?.id || null;
  const r = state.race;
  if (!force && r && r.kind === kind && r.uid === uid && (Date.now() - r.at < 60_000 || r.loading)) return;
  state.race = { ...(r && r.kind === kind && r.uid === uid ? r : {}), kind, uid, at: Date.now(), loading: true };
  try { const d = await api(`/api/races?kind=${kind}`); state.race = { ...d.race, on: d.on, kind, uid, at: Date.now(), loading: false }; }
  catch (err) { state.race = { ...state.race, loading: false, error: err.message }; }
  if (currentRoute().page === 'classificacao') render({ keepScroll: true });
}
// The countdown's four numbers, from the race's end.
function raceLeft(endsAt) {
  const ms = Math.max(0, Date.parse(endsAt || '') - Date.now());
  if (!Number.isFinite(ms)) return null;
  const s = Math.floor(ms / 1000);
  return [Math.floor(s / 86_400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0'));
}
setInterval(() => {
  const r = state.race;
  if (!r?.active || currentRoute().page !== 'classificacao') return;
  const left = raceLeft(r.endsAt);
  document.querySelectorAll('[data-cd]').forEach((el) => { el.textContent = left ? left[Number(el.dataset.cd)] : '—'; });
  if (left && left.every((x) => x === '00')) ensureRace(r.kind, true);
}, 1000);
function boardPage(sub) {
  const [slug, kind, tabLabel, adj] = raceTab(sub);
  ensureRace(kind);
  const r = state.race?.kind === kind ? state.race : null;
  const on = r?.active;
  const left = on ? raceLeft(r.endsAt) : null;
  const pts = (n) => `${new Intl.NumberFormat('pt-PT').format(n || 0)} pts`;
  const medal = (pos) => (pos === 1 ? vipMedal('ouro', 'sm') : pos === 2 ? vipMedal('prata', 'sm') : pos === 3 ? vipMedal('bronze', 'sm') : `<span class="lb-n">${pos}</span>`);
  const cd = (i, label) => `<div class="rc-cd-box"><b data-cd="${i}">${left ? left[i] : '—'}</b><small>${label}</small></div>`;
  const ends = on ? new Intl.DateTimeFormat('pt-PT', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Lisbon' }).format(new Date(r.endsAt)) : '';
  const hero = `<section class="lb-hero"><img class="lb-trophy" src="/img/promo/natal-trophy.jpg" alt="" aria-hidden="true">
      <div><small class="ph-pill">🏆 Corridas de apostas</small><h1>Corrida <em>${esc(adj)}</em></h1>
        <p>Acompanhe o resultado das suas apostas e a classificação atual. Veja o prémio total da corrida selecionada, o horário de encerramento e os primeiros colocados.</p>
        <details class="vip-how"><summary>Como funcionam os pontos</summary><div>
          <p>Cada <b>€1 apostado com dinheiro real</b> no casino ou no desporto durante a corrida vale <b>1 ponto</b>. Free bets, saldo de bónus e apostas anuladas não contam.</p>
          <p>A corrida diária vai das 00:00 às 24:00, a semanal de segunda a domingo e a mensal do dia 1 ao último dia do mês (hora de Lisboa).</p>
          <p>No fim, os lugares da tabela de prémios recebem o prémio em <b>saldo real</b>. Jogue com responsabilidade. 18+</p></div></details>
        ${state.user ? '' : '<button class="primary-btn" data-action="vip-login">Entrar para participar</button>'}</div></section>`;
  const tabs = `<nav class="rc-tabs" aria-label="Corridas">${RACE_TABS.map(([sl, k, label]) => `<a href="#/classificacao/${sl}" class="${sl === slug ? 'active' : ''}">${esc(label)}${r?.on?.[k] ? ' <i aria-hidden="true"></i>' : ''}</a>`).join('')}</nav>`;
  const panel = `<section class="rc-panel">
      <div class="rc-prize"><small>Prémio ${esc(adj)} da corrida</small><b>${on ? money(r.prize) : '—'}</b></div>
      <div class="rc-cd"><small>A corrida termina em</small><div class="rc-cd-row">${cd(0, 'Dias')}<span>:</span>${cd(1, 'Horas')}<span>:</span>${cd(2, 'Minutos')}<span>:</span>${cd(3, 'Segundos')}</div>${on ? `<p class="rc-ends">Encerra ${esc(ends)}</p>` : ''}</div>
      ${!r || (r.loading && !('active' in r)) ? '<div class="loading">A carregar…</div>' : on ? '' : `<p class="rc-none">Nenhuma corrida ${esc(adj)} está disponível no momento.</p>`}
    </section>`;
  let board = '';
  if (on) {
    const me = r.me ? `<section class="lb-me"><span>A sua posição</span><b>${r.me.pos ? `${r.me.pos}.º` : '—'}</b><span>${pts(r.me.points)}${r.me.prize ? ` · prémio ${money(r.me.prize)}` : ''}</span>
        ${r.me.pos ? '' : '<small>Aposte durante a corrida para entrar na classificação.</small>'}</section>` : '';
    const shown = state.raceAll ? r.top : r.top.slice(0, 10);
    const list = r.top.length ? `<ol class="lb-list">${shown.map((x) => `<li class="${x.me ? 'me' : ''}${x.pos <= 3 ? ` top${x.pos}` : ''}">${medal(x.pos)}<span class="lb-name">${esc(x.name)}${x.me ? ' <em>(você)</em>' : ''}</span><span class="lb-prize">${x.prize ? money(x.prize) : ''}</span><b>${pts(x.points)}</b></li>`).join('')}</ol>`
      : '<p class="vip-empty">Ainda ninguém pontuou nesta corrida. Seja o primeiro!</p>';
    const payouts = `<div class="rc-pay"><h3>Lugares vencedores</h3><ol>${r.payouts.map((p) => `<li><span>${p.pos}.º lugar</span><b>${money(p.amount)}</b></li>`).join('')}</ol></div>`;
    board = `${me}<section class="section vip-sec"><div class="vip-head"><div><h2>Classificação do casino</h2><p>${r.players} ${r.players === 1 ? 'jogador' : 'jogadores'} na corrida.</p></div>
        ${r.top.length > 10 ? `<button class="vip-btn" data-action="race-all">${state.raceAll ? 'Ver menos' : 'Ver classificação'}</button>` : ''}</div>
        <div class="rc-board">${list}${payouts}</div></section>`;
  }
  const how = `<section class="section vip-sec"><div class="vip-head"><div><h2>Como funcionam as corridas</h2></div></div><div class="rc-how">
      <article><span>🎰</span><h3>Jogue jogos elegíveis</h3><p>As apostas contabilizadas na corrida selecionada contribuem para a sua pontuação.</p></article>
      <article><span>📊</span><h3>Verifique a sua posição</h3><p>Confira a classificação atual e a sua posição no quadro.</p></article>
      <article><span>🏆</span><h3>Veja os lugares vencedores</h3><p>A tabela de prémios publicada mostra quais posições recebem um prémio.</p></article></div></section>`;
  return `<div class="vip-page"><div class="page-title"><h1>Corridas de apostas</h1></div>${hero}${tabs}${panel}${board}${how}</div>${footer()}`;
}

// ---------- "Descubra os seus bónus": the VIP programme (#/bonus, server/vip.js) ----------
const VIP_ROMAN = ['I', 'II', 'III', 'IV', 'V'];
const fmtXp = (n) => `${new Intl.NumberFormat('pt-PT').format(Math.max(0, Math.round(n || 0)))} XP`;
const fmtPct = (n) => `${String(n).replace('.', ',')}%`;
const vipMedal = (tier, cls = '') => `<img class="vip-medal ${cls}" src="/img/vip/${esc(tier)}.svg" alt="" aria-hidden="true">`;
// A bar's width in whole % as a class (no inline styles: CSP).
const vipBar = (pct, cls = '') => `<div class="vip-bar ${cls}"><i class="vw-${Math.min(100, Math.max(0, Math.round(Number(pct) || 0)))}"></i></div>`;
async function ensureVip(force = false) {
  const uid = state.user?.id || null;
  const v = state.vip;
  if (!force && v && v.uid === uid && (Date.now() - v.at < 30_000 || v.loading)) return;
  state.vip = { ...(v && v.uid === uid ? v : {}), uid, at: Date.now(), loading: true };
  try {
    const d = await api('/api/vip');
    state.vip = { ...d, uid, at: Date.now(), loading: false };
  } catch (err) { state.vip = { ...state.vip, loading: false, error: err.message }; }
  if (currentRoute().page === 'bonus') render({ keepScroll: true });
}
function vipPage() {
  ensureVip();
  if (state.user) ensureCasinoRewards();
  const v = state.vip;
  if (!v?.tiers) return `<div class="page-title"><h1>Os seus bónus</h1></div><div class="loading">${v?.error ? esc(v.error) : 'A carregar…'}</div>${footer()}`;
  const me = v.me;
  const levels = v.levels || [];
  const how = `<details class="vip-how"><summary>Como funciona</summary><div>
      <p><b>XP:</b> ganha ${v.me?.config?.xpPerEuro ?? 1} XP por cada €1 apostado com dinheiro real no casino e no desporto (free bets e saldo de bónus não contam).</p>
      <p><b>Margem da casa elegível:</b> ${fmtPct(v.me?.config?.casinoEdge ?? 3)} do valor apostado no casino e ${fmtPct(v.me?.config?.sportsEdge ?? 5)} no desporto.</p>
      <p><b>Bónus de subida de escalão:</b> ao alcançar um novo nível recebe a percentagem desse nível sobre a margem da casa do XP que o levou até lá.</p>
      <p><b>Reembolso:</b> a percentagem do seu escalão sobre a margem da casa: metade acumula a cada aposta (rakeback imediato, resgate quando quiser) e a outra metade chega no dia seguinte (reembolso diário, recolha até ao fim desse dia).</p>
      <p>Todas as recompensas são pagas em <b>saldo real</b>. Jogue com responsabilidade. 18+</p></div></details>`;
  // The top card: the player's tier and progress (or the way in).
  const hero = me ? `<section class="vip-hero">
      <div class="vip-hero-top">${vipMedal(me.level.tier, 'xl')}
        <div class="vip-hero-txt"><small>O teu escalão</small><h1>${esc(me.level.name)}</h1><p>Confira o seu escalão, o seu progresso e as recompensas disponíveis num só lugar.</p></div>
        <span class="vip-pct">${me.progress}%</span></div>
      ${vipBar(me.progress, 'lg')}
      <div class="vip-hero-row"><span>${me.next ? `<b>${fmtXp(me.toNext)}</b> até ao escalão seguinte` : 'Escalão máximo alcançado'}</span>${me.next ? `<span>${fmtXp(me.next.xp)}</span>` : ''}</div>
      ${me.next ? `<div class="vip-hero-next">${vipMedal(me.next.tier, 'sm')}<span><b>${esc(me.next.name)}</b> · ${fmtPct(me.next.pct)} da margem da casa elegível</span></div>` : ''}
      ${how}</section>`
    : `<section class="vip-hero"><div class="vip-hero-top">${vipMedal('bronze', 'xl')}
        <div class="vip-hero-txt"><small>Programa VIP</small><h1>Descubra os seus bónus</h1><p>Entre para ver o seu escalão, o seu progresso e as recompensas disponíveis num só lugar.</p></div></div>
        <div class="vip-hero-cta"><button class="primary-btn" data-action="vip-login">Entrar</button></div>${how}</section>`;
  // "Bónus de subida de escalão": the next level and the ones after it, each bar filling as XP grows.
  let lvl = '';
  if (me) {
    const cur = levels[me.level.i];
    const upcoming = levels.slice(me.level.i + 1, me.level.i + 5);
    const toward = (l) => (l.xp > cur.xp ? Math.min(100, Math.floor(((me.xp - cur.xp) / (l.xp - cur.xp)) * 100)) : 100);
    lvl = `<section class="section vip-sec"><div class="vip-head"><div><h2>Bónus de subida de escalão</h2><p>Acompanhe o seu progresso e recolha as recompensas disponíveis por subir de nível.</p></div></div>
      ${me.next ? `<article class="vip-goal">${vipMedal(me.next.tier, 'md')}<div class="vip-goal-txt"><small>Alcance o ${esc(me.next.name)}</small><b>${fmtPct(me.next.pct)} da margem da casa elegível</b></div>
        <div class="vip-goal-xp"><small>${fmtXp(me.next.xp)}</small>${vipBar(me.progress)}<span>Progresso ${me.progress}%</span></div></article>` : ''}
      <div class="vip-steps">${upcoming.map((l) => `<div class="vip-step vt-${esc(l.tier)}">${vipBar(toward(l), 'thin')}<b>${fmtPct(l.pct)}</b><small>da margem da casa elegível</small>
        <span>${vipMedal(l.tier, 'xs')}${esc(l.name)}</span></div>`).join('')}</div>
      <div class="vip-credit"><p>Quando atinges um escalão elegível, recebes um crédito. O montante creditado aparece aqui.</p>
        <div><b>${me.levelUpAmount > 0 ? money(me.levelUpAmount) : '—'}</b><button class="vip-btn" data-action="vip-claim" data-kind="levelup"${me.levelUpAmount > 0 ? '' : ' disabled'}>Recolher</button></div></div></section>`;
  }
  // "Reembolso": the daily refund and the instant rakeback.
  const any = me && (me.levelUpAmount > 0 || me.instant > 0 || me.daily.amount > 0);
  const refund = me ? `<section class="section vip-sec"><div class="vip-head"><div><h2>Reembolso</h2><p>Consulte as suas recompensas e recolha-as quando estiverem disponíveis.</p></div>
      <button class="vip-btn big" data-action="vip-claim" data-kind="all"${any ? '' : ' disabled'}>Recolher as recompensas disponíveis</button></div>
      <div class="vip-rb">
        <article class="vip-rb-card"><span class="vip-rb-ico" aria-hidden="true">📅</span><h3>Reembolso diário</h3><p>O teu crédito diário aparece aqui quando estiver disponível.</p>
          <div class="vip-rb-amt"><small>Reembolso de hoje</small><b>${me.daily.amount > 0 ? money(me.daily.amount) : '—'}</b></div>
          <button class="vip-btn" data-action="vip-claim" data-kind="daily"${me.daily.amount > 0 ? '' : ' disabled'}>${me.daily.taken ? 'Recolhido hoje' : 'Recolher a recompensa diária'}</button></article>
        <article class="vip-rb-card"><span class="vip-rb-ico" aria-hidden="true">⚡</span><h3>Rakeback imediato</h3><p>Acumula a cada aposta; resgate quando quiser.</p>
          <div class="vip-rb-amt"><small>Saldo acumulado</small><b>${money(me.instant)}</b></div>
          <button class="vip-btn" data-action="vip-claim" data-kind="instant"${me.instant > 0 ? '' : ' disabled'}>Resgatar</button></article>
      </div><p class="vip-note">Consulta o prazo de recolha: o reembolso diário recolhe-se até ao fim do próprio dia; o rakeback imediato não tem prazo.</p></section>` : '';
  // "Os teus bónus periódicos": the weekly scratch card, the lucky wheel and the welcome offer.
  const periodic = me ? `<section class="section vip-sec"><div class="vip-head"><div><h2>Os teus bónus periódicos</h2><p>Os seus bónus periódicos ativos e a respetiva disponibilidade.</p></div></div>
      ${state.casino?.enabled === false ? '<p class="vip-empty">Não tens bónus periódicos ativos na tua conta.</p>' : `<div class="promo-rail">${casinoPromoCards()}</div>`}</section>` : '';
  // "Escalões VIP": every tier, its levels and rewards.
  const tiers = `<section class="section vip-sec"><div class="vip-head"><div><h2>Escalões VIP</h2><p>Explore os níveis da BET62 e as recompensas disponíveis em cada nível.</p></div><span class="vip-all">Todos os níveis</span></div>
    <div class="vip-tiers">${v.tiers.map((t) => {
      const mine = me && me.level.tier === t.key;
      const tl = levels.filter((l) => l.tier === t.key);
      return `<article class="vip-tier vt-${esc(t.key)}${mine ? ' mine' : ''}">
        <div class="vip-tier-top">${vipMedal(t.key, 'lg')}<div><b>${esc(t.name)}</b>${mine ? '<span class="vip-you">Você</span>' : ''}</div></div>
        <div class="vip-tier-lvl"><span>${esc(t.name)} I</span><small>${fmtXp(t.xp)}</small></div>
        <div class="vip-romans">${tl.map((l) => `<i class="${me && me.xp >= l.xp ? 'on' : ''}" title="${esc(l.name)} · ${fmtXp(l.xp)}">${VIP_ROMAN[tl.indexOf(l)]}</i>`).join('')}</div>
        <ul><li><b>${fmtPct(t.pct)}</b> da margem da casa elegível <small>Bónus de subida de escalão</small></li><li><b>${fmtPct(t.rakeback)}</b> Reembolso sobre as apostas</li></ul>
      </article>`;
    }).join('')}</div></section>`;
  return `<div class="vip-page">${hero}${lvl}${refund}${periodic}${tiers}</div>${footer()}`;
}

// The promotions banners as a home-page section (shown below the casino games row).
function promoBanners() {
  if (state.casino?.enabled === false) return '';
  return `<section class="section promo-sec"><div class="section-head"><h2>Promoções do casino</h2><a href="#/casino">Ir ao casino ›</a></div>
      <div class="promo-rail">${casinoPromoCards()}</div></section>`;
}
function casinoBrowseTools(f) {
  const providers = (state.casino.providers || []).filter((p) => !p.maintenance);
  const inTabs = new Set(TAB_ORDER.map(([k]) => k));
  const kinds = casinoCats().filter((c) => c.key && !inTabs.has(c.key));
  const kindNow = kinds.find((c) => c.key === f.category);
  const chev = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
  return `<section class="casino-browse-tools cbt-row" aria-label="Pesquisar e escolher jogos">
    <label class="casino-search-field"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"></circle><path d="m16 16 4 4"></path></svg><input id="casinoSearch" type="search" placeholder="Pesquisar jogos" value="${esc(f.q || '')}" autocomplete="off" enterkeyhint="search"></label>
    <label class="cb-select${kindNow ? ' on' : ''}"><select data-casino-sel="cat" aria-label="Mais tipos de jogo"><option value="">Populares</option>${kinds.map((c) => `<option value="${esc(c.key)}"${c.key === f.category ? ' selected' : ''}>${esc(c.label)}</option>`).join('')}</select>${chev}</label>
    <label class="cb-select${f.provider ? ' on' : ''}"><select data-casino-sel="prov" aria-label="Fornecedor"><option value="">Todos os fornecedores</option>${providers.map((p) => `<option value="${esc(p.id)}"${String(f.provider) === String(p.id) ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select>${chev}</label>
  </section>`;
}
async function ensureCasinoRewards(force = false) {
  if (!state.user) { state.casinoRewards = null; state.casinoRewardsUserId = null; return; }
  if (state.casinoRewardsUserId !== state.user.id) {
    state.casinoRewards = null;
    state.casinoRewardsAt = 0;
    state.casinoRewardsUserId = state.user.id;
  }
  if (state.casinoRewardsLoading || (!force && Date.now() - state.casinoRewardsAt < 30_000)) return;
  state.casinoRewardsLoading = true;
  const userId = state.user.id;
  try {
    const rewards = await api('/api/me/casino-rewards');
    if (state.user?.id !== userId) return;
    state.casinoRewards = rewards;
    state.casinoRewardsUserId = userId;
    state.casinoRewardsAt = Date.now();
    const route = currentRoute();
    if (route.page === 'home' || (route.page === 'casino' && route.sub !== 'jogo')) render({ keepScroll: true });
  } catch { /* reward cards keep their safe, locked state until the summary is available */ }
  finally { state.casinoRewardsLoading = false; }
}
// The tabs as in the casino's design: "Início de Jogos", then these kinds of game in this order (each
// shown when the lobby has it); the other kinds are in the "Populares" menu beside the search.
const TAB_ORDER = [['', 'Início de Jogos', 'home'], ['exclusivos', 'Jogos originais', 'gem'], ['slots', 'Caça-níqueis', 'slots'], ['ao-vivo', 'Casino ao Vivo', 'live'],
  ['concursos', 'Concursos ao vivo', 'trophy'], ['mesa', 'Jogos de mesa', 'cards'], ['novos', 'Novidades', 'star'], ['blackjack', 'Blackjack', 'spade'], ['roleta', 'Roleta', 'wheel']];
const TAB_ICON = {
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10"/><path d="M10 20v-5h4v5"/>',
  gem: '<path d="M6 3h12l3 6-9 12L3 9Z"/><path d="M3 9h18M9 3l3 18 3-18"/>',
  slots: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 5v14M16 5v14"/><path d="M4.5 10.5h2l-1.4 3M10.5 10.5h3l-2 3M17.5 10.5h2l-1.4 3"/>',
  live: '<circle cx="9" cy="8" r="3"/><path d="M3 20c.6-3.4 3-5 6-5s5.4 1.6 6 5"/><circle cx="18" cy="9" r="2.2"/><path d="M16.5 14.6c2.3.2 3.8 1.8 4.5 4.4"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0Z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4M8.5 20h7M10 17h4"/>',
  cards: '<rect x="4" y="5" width="10" height="14" rx="1.5" transform="rotate(-10 9 12)"/><rect x="10" y="5" width="10" height="14" rx="1.5"/><path d="M15 10.5l1.6 2-1.6 2-1.6-2Z"/>',
  star: '<path d="m12 3 2.6 5.6 6 .6-4.5 4.1 1.3 6L12 16.3 6.6 19.3l1.3-6L3.4 9.2l6-.6Z"/>',
  spade: '<path d="M12 3c3 4 7 6 7 10a4 4 0 0 1-6.5 3.1L13 20h-2l.5-3.9A4 4 0 0 1 5 13c0-4 4-6 7-10Z"/>',
  wheel: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/><path d="M12 3.5V9M12 15v5.5M3.5 12H9M15 12h5.5M6 6l3.9 3.9M14.1 14.1 18 18M18 6l-3.9 3.9M9.9 14.1 6 18"/>',
};
const tabIcon = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TAB_ICON[k] || TAB_ICON.star}</svg>`;
function casinoTabs(f) {
  const have = new Set(casinoCats().map((c) => c.key));
  const tabs = TAB_ORDER.filter(([k]) => !k || have.has(k) || !state.casino.bigbang);
  return `<nav class="casino-chips" data-hscroll="casinoChips" aria-label="Tipos de jogo">${tabs.map(([key, label, icon]) => `<button class="casino-chip${(f.category || '') === key && !f.provider && !f.q ? ' active' : ''}" data-casino-cat="${esc(key)}">
    ${tabIcon(icon)}${esc(label)}</button>`).join('')}</nav>`;
}

async function loadCasinoLobby() {
  loadFreeSpins();
  try {
    state.casinoLobby = await api('/api/casino/lobby');
  } catch { state.casinoLobby = null; }
  const { page, sub } = currentRoute();
  if ((page === 'casino' && !sub) || page === 'home') render({ keepScroll: true });
}

/** The player's free spins: the games to pick from (only the picked one once chosen). */
async function loadFreeSpins() {
  if (!state.user) { state.fsActive = null; state.fsExpanded = false; return; }
  state.fsAt = Date.now();
  try {
    const active = await api('/api/me/free-spins/active');
    if (state.fsActive?.freeSpins?.id !== active?.freeSpins?.id) state.fsExpanded = false;
    state.fsActive = active;
  } catch { state.fsActive = null; state.fsExpanded = false; }
  const { page, sub } = currentRoute();
  if (page === 'casino' && !sub) render({ keepScroll: true });
}

/** The player's free spins, fetched on arrival (another player, or a while since the last look). */
function ensureFreeSpins() {
  if (state.user && (state.fsFor !== state.user.id || Date.now() - (state.fsAt || 0) > 30_000)) {
    state.fsFor = state.user.id;
    state.fsAt = Date.now();
    loadFreeSpins();
  }
}

// ---------- banners at the top of the casino (Admin → Banners) ----------
// Loaded again when the visitor signs in or out (some banners are only for guests or for players).
function ensureCasinoBanners() {
  const who = state.user ? `u${state.user.id}` : 'guest';
  if (state.cbanFor === who && Date.now() - (state.cbanAt || 0) < 5 * 60_000) return;
  state.cbanFor = who;
  state.cbanAt = Date.now();
  api('/api/casino/banners').then((r) => {
    const before = JSON.stringify(state.casinoBanners || []);
    state.casinoBanners = r.banners || [];
    if (JSON.stringify(state.casinoBanners) !== before && currentRoute().page === 'casino' && currentRoute().sub !== 'jogar') render({ keepScroll: true });
  }).catch(() => {});
}

// ---------- destaques: one game shown big between the rows (Admin → Destaques do casino) ----------
function ensureSpotlights() {
  const who = state.user ? `u${state.user.id}` : 'guest';
  if (state.spotFor === who && Date.now() - (state.spotAt || 0) < 5 * 60_000) return;
  state.spotFor = who;
  state.spotAt = Date.now();
  api('/api/casino/spotlights').then((r) => {
    const before = JSON.stringify(state.spotlights || []);
    state.spotlights = r.spotlights || [];
    if (JSON.stringify(state.spotlights) !== before && currentRoute().page === 'casino' && !currentRoute().sub) render({ keepScroll: true });
  }).catch(() => {});
}
/**
 * The card: the operator's wide picture or video when there is one; otherwise the game's own art,
 * blurred as the background and whole on the side. The line of text and "Joga agora!" (opens the game).
 */
function spotlightCard(s) {
  const g = s.game;
  const vid = (src, cls) => `<video class="${cls}" src="${esc(src)}" autoplay muted loop playsinline preload="metadata"></video>`;
  const own = (src, isVid) => (isVid ? vid(src, 'spot-own') : `<img class="spot-own" src="${esc(src)}" alt="" loading="lazy">`);
  // Without its own picture: on computers the art fills the right of the card (fading into the text side);
  // on phones it stands whole.
  const art = g.image ? `<img class="spot-bg" src="${esc(g.image)}" alt="" loading="lazy"><img class="spot-wide" src="${esc(g.image)}" alt="" loading="lazy">
      <img class="spot-art" src="${esc(g.image)}" alt="" loading="lazy">` : '';
  const d = s.img?.d, m = s.img?.m;
  return `<section class="section spot${d ? ' own-d' : ''}${m ? ' own-m' : ''}${s.bare ? ' bare' : ''}" data-key="spot${s.id}">
    <a class="spot-card" href="#/casino/jogo/${g.id}" aria-label="${esc(`${g.name}: ${s.cta || 'Joga agora!'}`)}">
      <div class="spot-media dk">${d ? own(d, s.video?.d) : art}</div>
      <div class="spot-media mb">${m ? own(m, s.video?.m) : art}</div>
      <div class="spot-copy">${s.tagline ? `<strong>${esc(s.tagline)}</strong>` : ''}<small>${esc(g.name)} · ${esc(g.provider)}</small>
        <span class="spot-cta">${esc(s.cta || 'Joga agora!')}</span></div>
    </a></section>`;
}

/** The carousel: one slide per banner (its phone picture on small screens), arrows, dots and the terms. */
// A built-in, drawn Aviator banner (model === 'aviator'): night sky, a rising red multiplier curve and a
// little plane climbing it, with a pulsing multiplier. All vector/CSS, so it is crisp and fills any size
// (computer or phone) without ever cropping. The admin's title/text/button overlay on top as usual.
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

function casinoBanners() {
  const list = state.casinoBanners || [];
  if (!list.length) return '';
  const slide = (b, i) => {
    const ext = /^https:/i.test(b.link);
    const tag = b.link ? `a href="${esc(b.link)}"${ext ? ' target="_blank" rel="noopener"' : ''}` : 'div';
    const copy = b.title || b.subtitle || b.cta
      ? `<div class="cban-copy">${b.title ? `<h2>${esc(b.title)}</h2>` : ''}${b.subtitle ? `<p>${esc(b.subtitle)}</p>` : ''}${b.cta ? `<span class="cban-cta">${esc(b.cta)}</span>` : ''}</div>` : '';
    if (b.model === 'aviator') return `<${tag} class="cban-slide cban-av-slide" data-cban="${i}">${aviatorArt()}${copy}</${tag.split(' ')[0]}>`;
    // A video plays muted in a loop (as a picture would show); computer and phone can differ.
    const vid = (src, cls) => `<video class="${cls}" src="${esc(src)}" autoplay muted loop playsinline preload="${i ? 'metadata' : 'auto'}" aria-label="${esc(b.title || 'Promoção')}"></video>`;
    const media = b.video?.d || b.video?.m
      ? `${b.video.d ? vid(b.img.d, 'cban-d') : `<img class="cban-d" src="${esc(b.img.d)}" alt="${esc(b.title || 'Promoção')}">`}${b.img.m !== b.img.d ? (b.video.m ? vid(b.img.m, 'cban-m') : `<img class="cban-m" src="${esc(b.img.m)}" alt="">`) : ''}`
      : `<picture><source media="(max-width: 700px)" srcset="${esc(b.img.m)}"><img src="${esc(b.img.d)}" alt="${esc(b.title || 'Promoção')}" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}></picture>`;
    // PC size/fit tuned in the admin (height, vertical focus, cover/contain) — applied after render (CSP).
    const s = b.style || {};
    const sized = Number(s.pcH) && Number(s.pcH) !== 29;
    return `<${tag} class="cban-slide${b.img.m !== b.img.d && (b.video?.d || b.video?.m) ? ' two' : ''}" data-cban="${i}"${sized || s.fit === 'contain' || (s.focal ?? 50) !== 50 ? ` data-pch="${Number(s.pcH) || 29}" data-focal="${s.focal ?? 50}" data-fit="${s.fit === 'contain' ? 'contain' : 'cover'}"` : ''}>${media}${copy}</${tag.split(' ')[0]}>`;
  };
  const many = list.length > 1;
  return `<section class="cban" aria-roledescription="carrossel" aria-label="Promoções do casino">
    <div class="cban-track" id="cbanTrack" data-hscroll="cban">${list.map(slide).join('')}</div>
    ${many ? `<button class="cban-btn prev" data-action="cban-go" data-dir="-1" aria-label="Anterior">‹</button>
      <button class="cban-btn next" data-action="cban-go" data-dir="1" aria-label="Seguinte">›</button>
      <div class="cban-dots">${list.map((_, i) => `<button class="${i ? '' : 'on'}" data-action="cban-dot" data-i="${i}" aria-label="Banner ${i + 1}"></button>`).join('')}</div>` : ''}
  </section>
  <p class="cban-terms" id="cbanTerms">${cbanTerms(list[0])}</p>`;
}
const cbanTerms = (b) => `<b>18+</b> Jogue com responsabilidade.${b?.terms ? ` ${esc(b.terms)}` : ''}`;
/** Which slide is showing (the track scrolls by whole slides). */
const cbanIndex = (t) => Math.round(t.scrollLeft / Math.max(1, t.clientWidth));
function cbanGo(i) {
  const t = $('#cbanTrack');
  if (!t) return;
  const n = t.children.length;
  t.scrollTo({ left: ((i % n) + n) % n * t.clientWidth, behavior: 'smooth' });
}
// The dots and terms follow the slide on screen (by arrow, dot or swipe).
document.addEventListener('scroll', (e) => {
  if (e.target?.id !== 'cbanTrack') return;
  const i = cbanIndex(e.target);
  $$('.cban-dots button').forEach((b, k) => b.classList.toggle('on', k === i));
  const terms = $('#cbanTerms');
  const b = (state.casinoBanners || [])[i];
  if (terms && b) terms.innerHTML = cbanTerms(b);
}, true);
// The promotions banners' dots follow the card on screen (phone carousel).
document.addEventListener('scroll', (e) => {
  if (e.target?.id !== 'phTrack') return;
  const t = e.target;
  const i = t.scrollLeft + t.clientWidth >= t.scrollWidth - 4 ? t.children.length - 1 : phIndex(t);
  $$('.ph-dots i').forEach((d, k) => d.classList.toggle('on', k === i));
}, true);
/** A personal, expandable casino banner shown only while the player has active free spins. */
function freeSpinsBar() {
  const d = state.fsActive;
  const games = Array.isArray(d?.games) ? d.games : [];
  if (!d?.freeSpins || !games.length) return '';
  const s = d.freeSpins;
  const chosen = s.chosenGame ? games[0] : null;
  const expanded = Boolean(state.fsExpanded);
  const previewGames = games.slice(0, 5);
  const count = Number(s.spinsLeft ?? s.spins) || 0;
  const gameCards = previewGames.map((g) => `<button class="fs-showcase-game" type="button" data-action="fs-pick" data-id="${esc(g.id)}">
      <span class="fs-showcase-art">${g.image ? `<img src="${esc(g.image)}" alt="" loading="lazy">` : '<span class="fs-showcase-fallback" aria-hidden="true">🎰</span>'}
        <span class="fs-showcase-tag">FREE SPINS</span><span class="fs-showcase-play" aria-hidden="true">▶</span></span>
      <span class="fs-showcase-info"><strong title="${esc(g.name)}">${esc(g.name)}</strong>
        <small><span>${esc(g.provider)}</span><b>${fsCount(count)}</b></small></span>
      <span class="fs-showcase-action">${chosen ? 'Jogar agora' : 'Escolher jogo'} <i aria-hidden="true">↗</i></span>
    </button>`).join('');
  const intro = chosen
    ? `As suas Free Spins estão no jogo ${esc(chosen.name)}.`
    : `Escolha 1 dos ${games.length} jogos elegíveis para começar.`;
  return `<section class="fs-banner${expanded ? ' is-open' : ''}" aria-label="Free Spins disponíveis">
    <div class="fs-banner-light" aria-hidden="true"></div>
    <button class="fs-banner-toggle" type="button" data-action="fs-toggle" aria-expanded="${expanded}" aria-controls="fsGameReveal">
      <span class="fs-emblem" aria-hidden="true"><i class="fs-orbit"></i><span class="fs-token"><b>FS</b></span><i class="fs-spark">✦</i></span>
      <span class="fs-banner-copy"><span class="fs-kicker"><i></i> OFERTA ATIVA NO CASINO</span>
        <strong>As tuas Free Spins estão prontas</strong><small>${intro}</small></span>
      <span class="fs-count"><b>${count}</b><small>Free Spins</small></span>
      <span class="fs-cta">${expanded ? 'Fechar jogos' : chosen ? 'Jogar agora' : 'Entrar'}<i aria-hidden="true">${expanded ? '−' : '→'}</i></span>
    </button>
    <div class="fs-reveal"${expanded ? '' : ' hidden'} id="fsGameReveal">
      <div class="fs-reveal-head"><div><span>ESCOLHE A TUA EXPERIÊNCIA</span><strong>${chosen ? 'O teu jogo de Free Spins' : `${previewGames.length} jogos disponíveis`}</strong></div>
        <small>${chosen ? 'Joga quando quiseres' : 'As Free Spins valem em qualquer um deles'}</small></div>
      <div class="fs-showcase">${gameCards}</div>
      ${games.length > 5 ? `<button class="fs-more-games" type="button" data-action="fs-more">Ver todos os ${games.length} jogos disponíveis <span aria-hidden="true">→</span></button>` : ''}
      <p class="fs-note">Válidas até ${esc(fmtDateTime(s.expiresAt))} · Os ganhos passam a saldo real quando as Free Spins terminam.</p>
    </div>
  </section>`;
}

function openFreeSpins() {
  const d = state.fsActive;
  if (!d?.freeSpins) return;
  const s = d.freeSpins;
  const intro = s.chosenGame
    ? 'Este é o jogo das suas Free Spins. Pode sair e voltar quando quiser: as Free Spins por jogar ficam guardadas.'
    : `Escolha o jogo onde quer usar as suas ${fsCount(s.spinsLeft)}. Depois de escolher, as Free Spins ficam nesse jogo até terminarem.`;
  openModal('Jogos disponíveis para Free Spins', `<p class="muted">${intro}</p>
    <div class="fs-pick">${d.games.map((g) => `<button class="fs-game" data-action="fs-pick" data-id="${g.id}">
      <span class="fs-art">${g.image ? `<img src="${esc(g.image)}" alt="" loading="lazy">` : '🎰'}</span>
      <strong>${esc(g.name)}</strong><small>${esc(g.provider)}</small></button>`).join('')}</div>
    <p class="muted fs-note">Válidas até ${esc(fmtDateTime(s.expiresAt))}. Os ganhos passam a saldo real quando as Free Spins terminam.</p>`);
}

function casinoHeroCard(g, i = 0) {
  if (!g) return '';
  const q = String.fromCharCode(34);
  const art = g.image ? '<img class=' + q + 'casino-hero-image' + q + ' src=' + q + esc(g.image) + q + ' alt=' + q + q + (i ? ' loading=' + q + 'lazy' + q : ' fetchpriority=' + q + 'high' + q) + ' decoding=' + q + 'async' + q + '>' : '';
  return '<button type=' + q + 'button' + q + ' class=' + q + 'casino-hero' + (g.heroAspectRatio === '3 / 2' ? ' casino-hero-tall' : '') + q + ' data-game-id=' + q + esc(g.id) + q + ' aria-label=' + q + esc('Abrir ' + g.name) + q + '>' +
    '<span class=' + q + 'casino-hero-media' + q + '>' + art + '</span>' +
    '<span class=' + q + 'casino-hero-copy' + q + '><em>Ver jogo <i aria-hidden=' + q + 'true' + q + '>></i></em></span>' +
    '</button>';
}
// Require every token to appear in the game's compact name, in any order: the catalogue may spell a
// title "Gates of Olympus Xmas 1000" while the operator writes "Gates of Olympus 1000 Xmas".
const heroArtHas = (...tokens) => (k) => tokens.every((t) => k.includes(t));
const CASINO_HERO_ART = [
  { key: 'Gates of Olympus Xmas 1000', query: 'Gates of Olympus', image: '/casino/banners/hero-gates-of-olympus-1000-xmas.jpg', aspectRatio: '2 / 1', match: heroArtHas('gatesofolympus', 'xmas', '1000') },
  { key: 'Zeus vs Hades - Gods of War 250', query: 'Zeus vs Hades', image: '/casino/banners/hero-zeus-vs-hades-250.jpg', aspectRatio: '3 / 2', match: heroArtHas('zeusvshades', 'godsofwar', '250') },
  { key: 'Le Zeus', query: 'Le Zeus', image: '/casino/banners/hero-le-zeus.jpg', aspectRatio: '2 / 1', match: heroArtHas('lezeus') },
  { key: 'Sweet Bonanza 2500', query: 'Sweet Bonanza', image: '/casino/banners/hero-sweet-bonanza-2500.jpg', aspectRatio: '2 / 1', match: heroArtHas('sweetbonanza', '2500') },
  { key: 'The Dog House - No Dog Left Behind', query: 'Dog House', image: '/casino/banners/hero-the-dog-house.jpg', aspectRatio: '2 / 1', match: heroArtHas('doghouse', 'nodogleftbehind') },
  { key: 'Big Bass Splash 1000', query: 'Big Bass Splash', image: '/casino/banners/hero-big-bass-splash-1000.jpg', aspectRatio: '3 / 2', match: heroArtHas('bigbasssplash', '1000') },
];
const casinoHeroGameKey = (name) => String(name || '').toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '');
function ensureCasinoHeroGames() {
  if (state.casinoHeroLoading || Date.now() - state.casinoHeroAt < 5 * 60_000) return;
  state.casinoHeroLoading = true;
  Promise.all(CASINO_HERO_ART.filter((art) => art.query).map(async (art) => {
    const qs = new URLSearchParams({ offset: '0', limit: '100', q: art.query });
    const result = await api(`/api/casino/games?${qs}`);
    return (result.games || []).filter((g) => art.match(casinoHeroGameKey(g.name)));
  })).then((groups) => {
    state.casinoHeroGames = groups.flat();
    state.casinoHeroAt = Date.now();
    const r = currentRoute();
    if (r.page === 'casino' && !r.sub && !state.casinoFilter.provider && !state.casinoFilter.category && !state.casinoFilter.q && !state.casinoView) render({ keepScroll: true });
  }).catch(() => {
    state.casinoHeroAt = Date.now() - 4 * 60_000;
  }).finally(() => { state.casinoHeroLoading = false; });
}
function casinoHeroCarousel(games) {
  const pool = games || [];
  const seen = new Set();
  const unique = pool.filter((g) => {
    if (!g?.id || seen.has(String(g.id))) return false;
    seen.add(String(g.id));
    return true;
  });
  const chosen = new Set();
  const artFirst = CASINO_HERO_ART.flatMap((art) => {
    const matches = unique.filter((g) => !chosen.has(String(g.id)) && art.match(casinoHeroGameKey(g.name)));
    const game = matches.find((g) => casinoHeroGameKey(g.name) === casinoHeroGameKey(art.key)) || matches[0];
    if (!game) return [];
    chosen.add(String(game.id));
    return [{ ...game, image: art.image, heroAspectRatio: art.aspectRatio }];
  });
  const list = artFirst;
  if (!list.length) return '';
  const many = list.length > 1;
  return `<section class="casino-hero-carousel" aria-roledescription="carrossel" aria-label="Jogos em destaque">
    <div class="casino-hero-track" id="casinoHeroTrack" data-hscroll="casinoHero">${list.map(casinoHeroCard).join('')}</div>
    ${many ? `<button class="casino-hero-nav prev" data-action="casino-hero-go" data-dir="-1" aria-label="Jogo anterior">‹</button>
      <button class="casino-hero-nav next" data-action="casino-hero-go" data-dir="1" aria-label="Jogo seguinte">›</button>
      <div class="casino-hero-dots">${list.map((_, i) => `<button class="${i ? '' : 'on'}" data-action="casino-hero-dot" data-i="${i}" aria-label="Jogo em destaque ${i + 1}" aria-current="${i === 0}"></button>`).join('')}</div>` : ''}
  </section>`;
}
/** Distance between two slides (card width + gap): the carousel shows more than one card at once. */
const casinoHeroStep = (track) => {
  const [a, b] = track.children;
  return a && b ? b.offsetLeft - a.offsetLeft : track.clientWidth;
};
const casinoHeroIndex = (track) => Math.round(track.scrollLeft / Math.max(1, casinoHeroStep(track)));
function casinoHeroGo(i) {
  const track = $('#casinoHeroTrack');
  if (!track) return;
  const count = track.children.length;
  track.scrollTo({ left: (((i % count) + count) % count) * casinoHeroStep(track), behavior: 'smooth' });
}
document.addEventListener('scroll', (e) => {
  if (e.target?.id !== 'casinoHeroTrack') return;
  const active = casinoHeroIndex(e.target);
  $$('.casino-hero-dots button').forEach((button, i) => {
    const on = i === active;
    button.classList.toggle('on', on);
    button.setAttribute('aria-current', String(on));
  });
}, true);

function casinoPage() {
  const c = state.casino;
  ensureFreeSpins();
  ensureCasinoBanners();
  ensureSpotlights();
  ensureCasinoMine();
  ensureCasinoRewards();
  if (!c.enabled) {
    return `<div class="page-title"><h1>Casino</h1><p>Jogos, mesas e entretenimento num só espaço.</p></div>
      <div class="notice"><strong>${c.loaded ? 'Casino em integração.' : 'A carregar…'}</strong> ${c.loaded ? 'Os jogos ficam disponíveis assim que o fornecedor de casino for ligado à plataforma.' : ''}</div>
      ${footer()}`;
  }
  const f = state.casinoFilter;
  const filtered = f.provider || f.category || f.q;
  if (!c.games.length && !filtered && !c.loading) {
    return `<div class="page-title"><h1>Casino</h1></div>
      <div class="notice"><strong>Casino sem jogos de momento.</strong> ${esc(c.error || '')}
      ${state.user?.role === 'admin' ? '<br><br><a class="mini-btn" href="/admin#casino">Diagnosticar em Administração → Casino</a>' : ''}</div>
      ${footer()}`;
  }
  const more = c.games.length < c.total;
  // The lobby: rows of games that scroll sideways, each with "Ver todos".
  const rows = c.bigbang && !filtered ? state.casinoLobby?.rows || [] : [];
  // Top 10: the place on the corner of each game.
  const topCard = (g, k) => `<div class="top-card"><span class="top-n" aria-hidden="true">${k + 1}</span>${lobbyCard(g)}</div>`;
  // "Ver todos": a tab, a provider or a collection's own page.
  const seeAll = (r, i) => (r.key === 'collection' ? `<a class="see-all" href="#/casino/colecao/${r.id}">Ver todos</a>`
    : r.key === 'provider' ? `<button class="see-all" data-casino-prov="${esc(r.provider)}">Ver todos</button>`
    : r.more ? `<button class="see-all" data-casino-cat="${esc(r.more)}">Ver todos</button>`
    : `<button class="see-all" data-casino-list="${i}">Ver todos</button>`);
  // A row shows its first 12; "Ver todos" opens all of them.
  const ROW_MAX = 12;
  const row = (r, i, cards = r.games.slice(0, ROW_MAX).map(lobbyCard)) => {
    const provider = r.key === 'provider' ? state.casino.providers.find((p) => String(p.id) === String(r.provider)) : null;
    return '<section class=' + String.fromCharCode(34) + 'section casino-row' + (r.layout === 'top' ? ' casino-top' : '') + (r.key === 'recent' ? ' casino-recent' : '') + String.fromCharCode(34) + '>' +
      '<div class=' + String.fromCharCode(34) + 'section-head' + String.fromCharCode(34) + '><h2>' + (provider ? casinoProviderMark(provider) : '') + esc(r.title) + '</h2>' + seeAll(r, i) + '</div>' +
      carousel('casinoRow' + i, cards) + '</section>';
  };
  // The order of the big operators: the week's picks, then the player's own (played recently, the
  // seasonal collection, "Sabemos que vais gostar", "Porque jogaste …", favourites), then the rest.
  const m = state.user ? state.casinoMine : null;
  const picks = rows.filter((r) => r.key === 'destaques');
  const lead = rows.slice(0, rows.findIndex((r) => r.key === 'destaques') + 1 || 0).filter((r) => r.key === 'collection');
  const rest = rows.filter((r) => !picks.includes(r) && !lead.includes(r));
  const because = m?.because || [];
  // A tab, a provider or a search shows its own grid: none of the lobby's rows (the player's own
  // included, or they would take the grid's place).
  const order = filtered ? [] : [
    ...picks,
    m?.recent.length && { key: 'recent', title: 'Jogaste recentemente', games: m.recent },
    ...lead,
    m?.forYou?.length >= 3 && { key: 'foryou', title: 'Sabemos que vais gostar', games: m.forYou },
    because[0] && { key: 'because', title: `Porque jogaste ${because[0].game.name}`, games: because[0].games },
    m?.favorites.length && { key: 'favs', title: 'Os teus favoritos', games: m.favorites },
    because[1] && { key: 'because', title: `Porque jogaste ${because[1].game.name}`, games: because[1].games },
    ...rest,
  ].filter(Boolean);
  // Destaques after the row they were set to follow (after the second row when that one is not shown).
  const spots = state.spotlights || [];
  const placed = new Set();
  // Draw one block of rows at a time; the rest render as the page is scrolled (watchCasinoRowsMore).
  const shown = order.slice(0, Math.max(CASINO_ROW_BLOCK, state.casinoBlocks || CASINO_ROW_BLOCK));
  const lobbyRows = shown.map((r, i) => {
    const html = r.layout === 'top' ? row(r, i, r.games.map(topCard)) : r.key === 'recent' ? row(r, i, r.games.slice(0, ROW_MAX).map(recentCard)) : row(r, i);
    const here = spots.filter((x) => !placed.has(x.id) && (x.after === r.key || (i === 1 && !order.some((o) => o.key === x.after))));
    here.forEach((x) => placed.add(x.id));
    return html + here.map(spotlightCard).join('');
  }).join('');
  const moreRows = order.length > shown.length;
  const lobby = lobbyRows && moreRows
    ? `${lobbyRows}<div class="load-more"><button class="outline-btn" data-action="casino-rows-more" id="casinoRowsMore">Mostrar mais jogos</button></div>`
    : lobbyRows;
  state.casinoRows = order;
  // "Ver todos" of a row without a tab of its own (Sabemos que vais gostar, Porque jogaste…, Top 10…):
  // all its games in a grid.
  const view = state.casinoView;
  if (view && !filtered) {
    return `${casinoTabs({ category: null })}<div class="section-head casino-prov-head"><h2>${esc(view.title)} <small class="muted">· ${view.games.length} jogos</small></h2>
        <button class="link-btn" data-casino-cat="">‹ Voltar ao casino</button></div>
      <section class="section"><div class="game-grid grid">${view.games.map(view.recent ? recentCard : lobbyCard).join('')}</div></section>
      ${footer()}`;
  }
  // One provider or one tab open: its name, how many games and the way back to the lobby.
  const prov = c.bigbang && f.provider ? c.providers.find((p) => String(p.id) === f.provider) : null;
  const cat = c.bigbang && !prov && f.category ? (state.casinoLobby?.categories || []).find((x) => x.key === f.category) : null;
  const theme = !cat && f.category ? state.casinoLobby?.rows?.find((r) => r.more === f.category) : null;
  const head = f.q ? `Resultados para “${f.q}”` : prov?.name || cat?.label || theme?.title;
  const provHead = head ? `<div class="section-head casino-prov-head"><h2>${esc(head)} <small class="muted">· ${c.total} jogos</small></h2>
      <button class="link-btn" data-casino-cat="">‹ Voltar ao casino</button></div>` : '';
  // The featured games lead the page; promotions follow before the category and provider controls,
  // followed by the lobby rows.
  return `${filtered ? '' : casinoPromoHero()}${filtered ? '' : casinoBanners()}${casinoTabs(f)}${casinoBrowseTools(f)}${filtered ? '' : freeSpinsBar()}
    ${lobby || `${provHead}<section class="section">
      <div class="game-grid grid" id="casinoGrid">${c.games.length ? c.games.map(casinoGameCard).join('') : `<div class="empty">${c.loading ? 'A carregar…' : 'Sem jogos neste filtro.'}</div>`}</div>
      ${more ? `<div class="load-more"><button class="outline-btn" data-action="casino-more" id="casinoMore" ${c.loading ? 'disabled' : ''}>${c.loading ? 'A carregar…' : `Mostrar mais jogos (${c.games.length} de ${c.total})`}</button></div>` : ''}
    </section>`}
    ${footer()}`;
}

/** A collection's own page (#/casino/colecao/ID, e.g. the button of a banner): its games. */
function casinoCollectionPage(id) {
  const cur = state.casinoCollection;
  if (cur?.id !== id || Date.now() - cur.at > 5 * 60_000) {
    state.casinoCollection = { id, at: Date.now(), data: cur?.id === id ? cur.data : null };
    api(`/api/casino/collection/${id}`).then((d) => { if (state.casinoCollection?.id === id) state.casinoCollection.data = d; })
      .catch((err) => { if (state.casinoCollection?.id === id) state.casinoCollection.data = { error: err.message }; })
      .finally(() => { const r = currentRoute(); if (r.page === 'casino' && r.sub === 'colecao' && Number(r.rest) === id) render({ keepScroll: true }); });
  }
  const d = state.casinoCollection.data;
  const chips = casinoTabs({ category: null });
  if (!d) return `${chips}<div class="loading">A carregar…</div>`;
  if (d.error) return `${chips}<div class="panel empty">${esc(d.error)}<div class="hero-actions"><a class="outline-btn" href="#/casino">Voltar ao casino</a></div></div>${footer()}`;
  return `${chips}<div class="section-head casino-prov-head"><h2>${esc(d.title)} <small class="muted">· ${d.games.length} jogos</small></h2>
      <a class="link-btn" href="#/casino">‹ Voltar ao casino</a></div>
    <section class="section"><div class="game-grid grid">${d.games.map(lobbyCard).join('')}</div></section>
    ${footer()}`;
}

/** Loads the next block of games (or the first block after a filter change). */
// Each new filter (a tab, a provider, a search) replaces the request still on its way: only the answer
// to the latest one is shown ("Mostrar mais" waits for the one loading).
let casinoReq = 0;
async function loadCasino({ reset = false } = {}) {
  const c = state.casino;
  if (c.loading && !reset) return;
  const f = state.casinoFilter;
  const offset = reset ? 0 : c.games.length;
  const mine = ++casinoReq;
  c.loading = true;
  if (reset) { c.games = []; state.casinoBlocks = CASINO_ROW_BLOCK; }
  if (currentRoute().page === 'casino' && currentRoute().sub !== 'jogar') render({ keepScroll: true });
  try {
    const all = f.provider || f.category || f.q;
    const qs = new URLSearchParams({ offset, limit: all ? CASINO_ALL : CASINO_PAGE, provider: f.provider || '', category: f.category || '', q: f.q || '' });
    const data = await api(`/api/casino/games?${qs}`);
    if (mine !== casinoReq) return; // another filter was chosen meanwhile
    state.casino = { ...data, games: reset ? data.games : [...state.casino.games, ...data.games], loaded: true, loading: false };
  } catch {
    if (mine !== casinoReq) return;
    state.casino = { enabled: false, games: [], providers: [], total: 0, loaded: true, loading: false };
  }
  const { page, sub } = currentRoute();
  if (page === 'home' || (page === 'casino' && sub !== 'jogar')) {
    const searchId = ['casinoSearch', 'casinoHeaderSearch'].includes(document.activeElement?.id) ? document.activeElement.id : '';
    render({ keepScroll: true });
    if (searchId) { const el = document.getElementById(searchId); el?.focus(); el?.setSelectionRange(el.value.length, el.value.length); }
  }
}

// A tab, provider or search shows all its games: the next ones load by themselves as the page reaches
// the end of the list ("Mostrar mais jogos" stays for a tap).
let moreObserver = null;
function watchCasinoMore() {
  const el = $('#casinoMore');
  if (!el || !('IntersectionObserver' in window)) return;
  moreObserver?.disconnect();
  moreObserver = new IntersectionObserver((entries) => {
    if (entries.some((x) => x.isIntersecting) && !state.casino.loading) loadCasino();
  }, { rootMargin: '600px 0px' });
  moreObserver.observe(el);
}

// The lobby's rows render in blocks; the next block comes into the DOM as the page nears the sentinel.
let rowsObserver = null;
function showMoreRows() {
  if (state.casinoRows && state.casinoBlocks < state.casinoRows.length) {
    state.casinoBlocks += CASINO_ROW_BLOCK;
    render({ keepScroll: true });
  }
}
function watchCasinoRowsMore() {
  const el = $('#casinoRowsMore');
  rowsObserver?.disconnect();
  if (!el || !('IntersectionObserver' in window)) return;
  rowsObserver = new IntersectionObserver((entries) => {
    if (entries.some((x) => x.isIntersecting)) showMoreRows();
  }, { rootMargin: '800px 0px' });
  rowsObserver.observe(el);
}

/** Opens a game inside Bet62. The balance follows the player into the casino automatically. */
async function openGame(index) {
  const g = state.casino.games[index];
  if (!g) return;
  if (!state.user) return openAuth('login');
  state.casinoSession = { name: g.name, provider: g.provider, code: g.code, url: null };
  location.hash = '#/casino/jogar';
  try {
    const r = await api('/api/casino/launch', { method: 'POST', body: { providerId: g.providerId, gameCode: g.code } });
    if (!state.casinoSession) return; // the player already left
    state.casinoSession.url = r.url;
    state.user.balance = r.balance;
    state.user.casinoActive = true;
    updateHeader();
    if (currentRoute().sub === 'jogar') render({ keepScroll: true });
  } catch (err) {
    state.casinoSession = null;
    toast('Casino', err.message, 'error');
    location.hash = '#/casino';
  }
}

/** Leaving the game: the casino balance comes back to the wallet. */
async function closeCasino({ keepalive = false } = {}) {
  if (!state.user?.casinoActive) return;
  state.user.casinoActive = false;
  try {
    const res = await fetch('/api/casino/close', {
      method: 'POST', credentials: 'same-origin', keepalive, headers: { 'Content-Type': 'application/json' }, body: '{}',
    });
    const r = await res.json();
    if (typeof r.balance === 'number' && state.user) {
      state.user.balance = r.balance;
      updateHeader();
    }
    loadFreeSpins();
  } catch { state.user && (state.user.casinoActive = true); }
}

/** Free spins are shown as a count ("5 Free Spins"), never in money (to us each one is worth its bet). */
const fsCount = (n) => `${Number(n) || 0} ${Number(n) === 1 ? 'Free Spin' : 'Free Spins'}`;
const fsRounds = (g) => `${g.fsLeft ?? 0}${g.fsSpins ? ` de ${g.fsSpins}` : ''}`;

/** While a game is open, the header shows the live casino balance (and the free-spins rounds left in its bar). */
async function refreshCasinoBalance() {
  const sess = state.casinoSession;
  if (!state.user || sess?.demo) return;
  try {
    const w = await api(`/api/casino/wallet${sess?.fs ? `?fs=${sess.fs}` : ''}`);
    if (state.user) {
      state.user.balance = w.balance;
      updateHeader();
    }
    if (sess?.fs && w.freeSpins && state.casinoSession === sess) {
      const was = [sess.fsLeft, sess.fsEnded];
      sess.fsLeft = w.freeSpins.spinsLeft;
      sess.fsSpins = w.freeSpins.spins;
      sess.fsWon = w.freeSpins.won;
      sess.fsEnded = w.freeSpins.ended;
      sess.fsBet = w.freeSpins.bet;
      sess.fsPalace = w.freeSpins.palace;
      if (w.freeSpins.betTooHigh !== !!sess.fsWarn) { sess.fsWarn = w.freeSpins.betTooHigh; render({ keepScroll: true }); }
      const el = $('#fsBal');
      if (el) el.textContent = fsRounds(sess);
      updateHeader();
      // The last Free Spin just played: let it finish on screen (the win animation) before the game is
      // covered. We mark the moment the count hit zero and hold the "used up" cover back ~3 s, then
      // redraw so it appears once the last round has shown.
      if (was[0] > 0 && sess.fsLeft === 0 && !sess.fsEnded && !sess.fsZeroAt) {
        sess.fsZeroAt = Date.now();
        setTimeout(() => { if (state.casinoSession === sess && currentRoute().page === 'casino') render({ keepScroll: true }); }, 3100);
      }
      if (sess.fsLeft > 0) sess.fsZeroAt = null; // more spins arrived (e.g. a bugged round came back)
      // The last round played: the game is covered (no more spins) until the free spins end.
      if ((was[0] > 0) !== (sess.fsLeft > 0) || was[1] !== sess.fsEnded) {
        render({ keepScroll: true });
        if (sess.fsEnded) { loadFreeSpins(); state.promos = null; }
      }
    }
  } catch { /* next tick retries */ }
}

// ---------- one game's page (BigBang): Jogar, Testar, Free Spins ----------

/**
 * The game servers' connection opened ahead (DNS, TLS) while the player looks at the game page, so
 * "Jogar" starts loading at once; then the origin of each game opened, for the next one.
 */
// The game's page loaded (load does not bubble: caught on the way down): the cover goes.
const uncoverGame = () => {
  if (state.casinoSession) state.casinoSession.loaded = true;
  $('#casinoCover')?.classList.add('gone');
};
document.addEventListener('load', (e) => {
  if (e.target?.id !== 'casinoFrame') return;
  setTimeout(uncoverGame, 300);
  armSkin();
}, true);

// A featured-scorer photo that fails to load: drop it so the ⚽ emblem shows instead of a broken image.
document.addEventListener('error', (e) => {
  const img = e.target;
  if (img?.classList?.contains('sc-face')) { img.closest('.sc-emblem')?.classList.remove('has-photo'); img.remove(); }
}, true);

// A cover waits for the game itself: Pragmatic first shows its loading bar and an intro screen, which the
// cover must not sit on. Set per cover in Admin → Películas: either once the game starts (\`after\` s
// after the first touch inside it, the one that closes the intro; never before 2 s after the page
// loaded), with \`delay\` s after loading as a fallback when nobody touches (0 = none); or \`delay\` s
// after the page loaded. A message from the game saying it is ready also shows it.
let skinTimer = null;
// The game's intro / loading bar (Pragmatic) runs for about this long after the frame loads; the cover
// never appears before it, so it never sits on the intro video. After it, the cover comes right away.
const SKIN_INTRO_MS = 2500;
/**
 * A game's cover filling its card edge to edge (object-fit: fill): its whole width always shows (the
 * name is never cut) and a lower cover is stretched to the card's height, so no border is left.
 */
/** The casino cards chosen in the admin: height (% of the width), cover fit, games per row, picture tuning. */
/** Per-banner PC sizing (set here, not inline, so the strict CSP allows it): on the computer the
 * banner height and the picture/video's focus and fit follow the admin's choices. The phone keeps
 * the portrait banner. */
function applyBannerStyles() {
  for (const el of $$('.cban-slide[data-pch]')) {
    el.classList.add('cban-sized');
    el.style.setProperty('--cban-pch', String(Number(el.dataset.pch) || 29));
    for (const img of $$('img, video', el)) {
      img.style.objectFit = el.dataset.fit === 'contain' ? 'contain' : 'cover';
      img.style.objectPosition = `50% ${Math.min(100, Math.max(0, Number(el.dataset.focal) || 50))}%`;
    }
  }
}
function applyCasinoCards(c) {
  const root = document.documentElement;
  if (!c) return;
  root.style.setProperty('--card-h', String(c.height || 133));
  // Width (100 = normal) of the cards, and the size of the home page's casino circles.
  root.style.setProperty('--card-w', String((c.width || 100) / 100));
  root.classList.toggle('card-wide', (c.width || 100) !== 100);
  root.style.setProperty('--cb-size', `${c.ring || 120}px`);
  if (c.fit && c.fit !== 'fill') root.dataset.cardFit = c.fit; else delete root.dataset.cardFit;
  root.classList.toggle('card-cols', c.cols > 0);
  if (c.cols > 0) root.style.setProperty('--card-cols', String(c.cols));
  // Brightness, contrast, colour (100 = as it comes) and sharpness (0 = off): no filter at all when untouched.
  const tuned = (c.bright ?? 100) !== 100 || (c.contrast ?? 100) !== 100 || (c.sat ?? 100) !== 100 || c.sharp > 0;
  root.classList.toggle('card-tune', tuned);
  root.style.setProperty('--card-b', String((c.bright ?? 100) / 100));
  root.style.setProperty('--card-c', String((c.contrast ?? 100) / 100));
  root.style.setProperty('--card-s', String((c.sat ?? 100) / 100));
  if (c.sharp > 0) root.dataset.cardSharp = String(c.sharp); else delete root.dataset.cardSharp;
}
/**
 * Covers the admin fixed one by one (stretched in height, moved up or down): a rule per picture in our
 * own stylesheet (CSSOM, allowed by the CSP), matched by data-art on the <img>.
 */
const artFix = new Map();
function applyCasinoArt(list) {
  artFix.clear();
  const sheet = [...document.styleSheets].find((x) => /\/styles\.css/.test(x.href || ''));
  if (!sheet) return;
  (list || []).forEach((a, i) => {
    artFix.set(a.image, i);
    try { sheet.insertRule(`.game-card .game-img[data-art="${i}"] { transform: translateY(${Number(a.oy) || 0}%) scaleY(${(Number(a.zy) || 100) / 100}); }`, sheet.cssRules.length); } catch { /* bad rule: the cover stays as it is */ }
  });
}
const gameArt = (src) => `<img class="game-img" src="${esc(src)}"${artFix.has(src) ? ` data-art="${artFix.get(src)}"` : ''} alt="" loading="lazy" decoding="async">`;
const skinSide = (s) => (matchMedia('(orientation: portrait)').matches ? s?.port : s?.land);
function showSkin() {
  const g = state.casinoSession;
  if (!g || g.skinReady) return;
  g.skinReady = true;
  $('.skin-wrap')?.classList.remove('skin-wait');
}
function armSkin() {
  const g = state.casinoSession, side = g && skinSide(gameSkin(g));
  clearTimeout(skinTimer);
  if (!side || g.skinReady) return;
  g.frameAt = Date.now();
  // Always schedule a fall-back from load, so the cover never fails to appear: the admin's delay, or,
  // when it is 0, right after the intro. A "loaded" message from the game (or a touch) shows it sooner.
  const d = side.delay > 0 ? side.delay * 1000 : SKIN_INTRO_MS;
  skinTimer = setTimeout(showSkin, d);
}
function skinSoon(ms) {
  const g = state.casinoSession;
  if (!g?.frameAt || g.skinReady) return;
  clearTimeout(skinTimer);
  // Never before the intro is done (SKIN_INTRO_MS), so the cover is never placed over the intro video.
  skinTimer = setTimeout(showSkin, Math.max(ms, g.frameAt + SKIN_INTRO_MS - Date.now()));
}
// A touch inside the game moves the focus into its frame: this page loses it. That first touch is the one
// that closes the game's intro video and enters the slot — so it marks that we are past the intro.
window.addEventListener('blur', () => setTimeout(() => {
  const g = state.casinoSession;
  const side = skinSide(gameSkin(g || {}));
  if (document.activeElement?.id === 'casinoFrame' && side?.touch) { g.touched = true; skinSoon(side.after * 1000); }
}));
window.addEventListener('message', (e) => {
  const f = $('#casinoFrame');
  if (!f || e.source !== f.contentWindow) return;
  const text = typeof e.data === 'string' ? e.data : (() => { try { return JSON.stringify(e.data); } catch { return ''; } })();
  if (state.user?.role === 'admin') console.info('[jogo → site]', String(text).slice(0, 300));
  // A "ready / loaded" message means the game finished loading: show the cover as soon as it arrives.
  // The SKIN_INTRO_MS floor in skinSoon keeps it off the intro video even if the message fires early.
  const g = state.casinoSession; const side = skinSide(gameSkin(g || {}));
  if (side && /game.?ready|loaded|load.?(end|complete)|game.?start|spin|balance|init/i.test(text)) skinSoon(0);
});

const warmOrigins = new Set();
function warmOrigin(url) {
  let origin;
  try { origin = new URL(url).origin; } catch { return; }
  if (warmOrigins.has(origin)) return;
  warmOrigins.add(origin);
  const link = document.createElement('link');
  link.rel = 'preconnect';
  link.href = origin;
  document.head.append(link);
}

function casinoGamePage(id) {
  warmOrigin('https://bigbangcasino.bet');
  if (state.casinoGame?.id !== id) {
    state.casinoGame = { id, data: null };
    api(`/api/casino/game/${id}`).then((d) => {
      if (state.casinoGame?.id !== id) return;
      state.casinoGame.data = d;
      // Opened from "Jogados recentemente": the game starts straight away.
      if (state.casinoAutoPlay === id) { state.casinoAutoPlay = null; if (state.user) { playCasino('real'); return; } }
      // "Jogar" ready ahead: the player created at BigBang now (once), so the real game opens with one call.
      if (state.user && !state.casinoPrepared) { state.casinoPrepared = true; api('/api/casino/prepare', { method: 'POST', body: {} }).catch(() => { state.casinoPrepared = false; }); }
      // "Testar" ready ahead: the demo's address asked now, while the player reads the page.
      state.casinoGame.demo = d.game?.demo === false ? Promise.resolve(null) : api('/api/casino/launch', { method: 'POST', body: { gameId: id, demo: true } })
        .then((r) => { warmOrigin(r.url); return r; }).catch(() => null);
      render({ keepScroll: true });
    }).catch((err) => {
      if (state.casinoGame?.id !== id) return;
      state.casinoGame.data = { error: err.message };
      render({ keepScroll: true });
    });
  }
  const d = state.casinoGame.data;
  if (!d) return '<div class="loading">A carregar…</div>';
  if (d.error) return `<div class="panel empty">${esc(d.error)}<div class="hero-actions"><a class="outline-btn" href="#/casino">Voltar ao casino</a></div></div>${footer()}`;
  const g = d.game;
  const fs = d.freeSpins;
  const art = g.image ? `<img src="${esc(g.image)}" alt="" class="game-img" loading="lazy" decoding="async">` : '<span class="cg-emoji">🎰</span>';
  const tags = [g.category, g.premium ? 'Premium' : null, g.provider].filter(Boolean);
  const rel = (x) => `<a class="cg-rel" href="#/casino/jogo/${x.id}"><span class="cg-rel-art">${x.image ? `<img src="${esc(x.image)}" alt="" loading="lazy" class="game-img">` : '🎰'}</span><strong>${esc(x.name)}</strong></a>`;
  return `<div class="cg">
      <div class="cg-hero">
        ${g.image ? `<img class="cg-bg" src="${esc(g.image)}" alt="" loading="lazy" decoding="async">` : ''}
        <a class="cg-close" href="#/casino" aria-label="Fechar">×</a>
        <div class="cg-art">${art}</div>
      </div>
      <div class="cg-body">
        <h1>${esc(g.name)}${state.user ? `<button class="cg-fav${isFavorite(g.id) ? ' on' : ''}" data-action="cg-fav" data-id="${g.id}" aria-pressed="${isFavorite(g.id)}" title="${isFavorite(g.id) ? 'Tirar dos favoritos' : 'Juntar aos favoritos'}">${isFavorite(g.id) ? '♥' : '♡'}</button>` : ''}</h1>
        <div class="cg-provider">${esc(g.provider)}</div>
        <p class="cg-tags">${tags.map(esc).join(', ')}</p>
        <div class="cg-actions">
          ${fs?.eligible ? `<button class="cg-btn fs" data-cg-play="fs">🎁 Jogar com Free Spins <small>${fs.spinsLeft} disponíveis</small></button>` : ''}
          <button class="cg-btn play" data-cg-play="real"><span class="cg-play-ico">▶</span> Jogar</button>
          ${g.demo !== false ? '<button class="cg-btn demo" data-cg-play="demo">Testar</button>' : ''}
        </div>
        ${fs && !fs.eligible ? '<p class="cg-note">As suas Free Spins são para outro jogo — veja os jogos disponíveis no topo do <a href="#/casino">Casino</a>.</p>' : ''}
        ${g.demo !== false ? '<p class="cg-note">Testar abre o jogo em modo demonstração, com saldo virtual: nenhum dinheiro real é usado.</p>' : ''}
      </div>
      ${d.related.length ? `<section class="section"><div class="section-head"><h2>Do mesmo estilo</h2></div>${carousel('cgRelated', d.related.map(rel))}</section>` : ''}
    </div>${footer()}`;
}

/** Opens the game shown: 'real' (the player's balance), 'demo' (virtual money) or 'fs' (free spins). */
async function playCasino(mode) {
  const d = state.casinoGame?.data;
  const g = d?.game;
  if (!g) return;
  if (mode !== 'demo' && !state.user) return openAuth('login');
  state.casinoSession = { name: g.name, provider: g.provider, code: g.code || null, image: g.image || null, url: null, gameId: g.id, demo: mode === 'demo', fs: mode === 'fs' ? d.freeSpins?.id : null,
    fsLeft: d.freeSpins?.spinsLeft ?? null, fsSpins: d.freeSpins?.spins ?? null, fsBet: d.freeSpins?.spinValue ?? null, fsWon: 0, fsEnded: false };
  location.hash = '#/casino/jogar';
  try {
    const ahead = mode === 'demo' ? await state.casinoGame?.demo : null;
    const r = ahead || await api('/api/casino/launch', { method: 'POST', body: { gameId: g.id, demo: mode === 'demo', freeSpins: mode === 'fs' ? d.freeSpins?.id : undefined } });
    if (!state.casinoSession) return;
    warmOrigin(r.url);
    state.casinoSession.url = r.url;
    // A Palace slot (Transfer mode): the balance is in that casino until the game closes.
    if (r.transfer && state.user) { state.user.casinoActive = true; state.user.balance = r.balance; updateHeader(); }
    // Never covered for long: a game whose page does not report loading shows itself anyway.
    setTimeout(uncoverGame, 20_000);
    if (r.freeSpins) { Object.assign(state.casinoSession, { fsLeft: r.freeSpins.spinsLeft, fsSpins: r.freeSpins.spins }); updateHeader(); }
    // This game goes to the front of "Jogados recentemente" (seen when the player comes back).
    if (mode !== 'demo' && state.casinoMine) {
      state.casinoMine.recent = [g, ...state.casinoMine.recent.filter((x) => x.id !== g.id)];
      state.casinoMine.at = 0;
    }
    if (currentRoute().sub === 'jogar') render({ keepScroll: true });
  } catch (err) {
    state.casinoSession = null;
    if (err.status === 401) { location.hash = `#/casino/jogo/${g.id}`; openAuth('login'); return; }
    if (err.data?.needsDeposit) { toast('Saldo insuficiente', 'Faça um depósito para jogar com dinheiro real, ou use Testar.', 'error'); location.hash = '#/perfil/carteira'; return; }
    toast('Casino', err.message, 'error');
    location.hash = `#/casino/jogo/${g.id}`;
  }
}

// ---------- casino player (the game runs inside the page) ----------

/**
 * Covers ("películas") over parts of some games, made in Admin → Películas from the game's own
 * artwork. The game frame keeps the proportion the cover was made for, so it always lands on the
 * same spot; the cover also takes the clicks there. land: computer, landscape; port: phone upright.
 * box: left, top, width, height in % of the frame.
 */
function gameSkin(g) {
  const mode = state.config?.casinoSkins;
  if (g.demo || !g.code || !(mode === 'all' || (mode === 'admin' && state.user?.role === 'admin'))) return null;
  // Free-spins launches use the covers marked for Free Spins; a normal launch uses the normal covers.
  const inFs = !!g.fs;
  const mine = (state.config?.skins || []).filter((s) => s.code === g.code && !!s.fs === inFs);
  if (!mine.length) return null;
  const side = (k) => {
    const list = mine.filter((s) => s.side === k);
    return list.length ? { ratio: list[0].ratio, covers: list, delay: list[0].delay ?? 8, touch: list[0].touch !== false, after: list[0].after ?? 0.5 } : null;
  };
  return { land: side('land'), port: side('port') };
}
function skinned(g, frame) {
  const s = gameSkin(g);
  if (!s) return frame;
  const covers = (side) => (s[side]?.covers || []).map((c) => {
    const [l, t, w, h] = c.box;
    // block === false → only visual, lets clicks through (never freezes the game).
    return `<img class="skin-${side}${c.block === false ? ' sk-pass' : ''}" src="${esc(c.img)}" alt="" draggable="false" data-box="${[l, t, w, h].join(',')}">`;
  }).join('');
  const vars = [s.land ? s.land.ratio : '', s.port ? s.port.ratio : ''].join(',');
  const cls = ['skin-wrap', s.land && 'sk-land', s.port && 'sk-port', !g.skinReady && 'skin-wait'].filter(Boolean).join(' ');
  return `<div class="${cls}"><div class="skin-box" data-ratios="${vars}">${frame}${covers('land')}${covers('port')}</div></div>`;
}
/** Places the covers (the CSP refuses style="" in the page's HTML; the CSSOM is fine). */
function placeSkins() {
  for (const box of $$('.skin-box[data-ratios]')) {
    const [rl, rp] = box.dataset.ratios.split(',');
    if (rl) box.style.setProperty('--rl', rl);
    if (rp) box.style.setProperty('--rp', rp);
  }
  for (const img of $$('.skin-land[data-box], .skin-port[data-box]')) {
    const [l, t, w, h] = img.dataset.box.split(',');
    Object.assign(img.style, { left: `${l}%`, top: `${t}%`, width: `${w}%`, height: `${h}%` });
  }
}

function casinoPlayPage() {
  const g = state.casinoSession;
  if (!g) {
    setTimeout(() => { location.hash = '#/casino'; });
    return '<div class="loading">A voltar ao casino…</div>';
  }
  // The game's own loading shows black for seconds: our cover (its picture, a spinner) stays until
  // the game's page has loaded (or 20 s), over the frame that loads beneath it.
  const cover = `<div class="casino-loading${g.url ? ' over' : ''}" id="casinoCover">${g.image ? `<img src="${esc(g.image)}" alt="" class="casino-cover-img">` : ''}<div class="spinner"></div><strong>${esc(g.name)}</strong><span class="muted">${g.url ? 'A carregar o jogo…' : 'A abrir o jogo…'}</span></div>`;
  if (!g.url) return `<div class="casino-player">${cover}</div>`;
  const mode = g.demo ? '<span class="cbar-tag">DEMO · saldo virtual</span>'
    : g.fs ? `<span class="cbar-tag fs">FREE SPINS · <b id="fsBal">${fsRounds(g)}</b></span>` : '';
  // Every round played: the game is covered; when they end, what they won is already real balance.
  // The last round is given ~3 s to play out on screen first (fsZeroAt), so its win animation is not
  // cut off by the cover — only after that (or once it has truly ended) does the overlay come up.
  const fsSettling = g.fsLeft === 0 && !g.fsEnded && g.fsZeroAt && Date.now() - g.fsZeroAt < 3000;
  const fsDone = !g.fs || (g.fsLeft > 0 && !g.fsEnded) || g.fsLeft === null || fsSettling ? ''
    : `<div class="fs-done"><div class="fs-done-box">${g.fsEnded
      ? `<strong>Free Spins terminadas</strong><span>${g.fsWon > 0 ? `Ganhou <b>${money(g.fsWon)}</b>: já está no seu saldo real.` : 'Desta vez não houve ganhos.'}</span>
        <a class="cg-btn play" href="#/casino">Voltar ao casino</a>`
      : '<div class="spinner"></div><strong>Free Spins usadas</strong><span>A confirmar os ganhos…</span>'}</div></div>`;
  // Free spins are played at a fixed bet: said when the game opens, and again (louder) when the
  // player raises it in the game (BigBang refuses the spin; at Palace it uses several Free Spins).
  const bet = money(g.fsBet || 0.2);
  // Onde ajustar a aposta no jogo (controlo de aposta / ícone de moedas, no fundo do jogo).
  const how = `Toque no valor da <b>APOSTA</b> (ícone de moedas, em baixo) e escolha <b>${bet}</b>`;
  const fsNote = !g.fs || g.fsEnded ? ''
    : g.fsWarn ? `<div class="fs-bet-note warn" role="alert">⚠️ As Free Spins usam a aposta fixa de <b>${bet}</b> por rodada. ${g.fsPalace
      ? `Uma aposta maior gasta várias Free Spins de uma vez (cada ${bet} conta como 1).` : 'A rodada não foi aceite e nenhuma Free Spin foi gasta.'} ${how} para continuar.</div>`
      : `<div class="fs-bet-note">⚠️ Ajuste a aposta para <b>${bet}</b> antes de girar: ${how}. Cada rodada usa 1 Free Spin.</div>`;
  // The game iframe lives in #casinoStage, a fixed data-keep mount filled by JS (mountCasinoFrame) only
  // when the URL changes. Safari reloads an iframe on ANY DOM move, and the provider's launch link is
  // single-use, so the bar / bet note / cover / end overlay must never shift or rebuild the iframe.
  return `<div class="casino-player">
    ${g.gameId ? `<div class="casino-bar"><a href="#/casino/jogo/${g.gameId}" class="cbar-back">‹ Sair</a><strong>${esc(g.name)}</strong>${mode}</div>` : ''}
    <div class="fs-note-slot">${fsNote}</div>
    <div id="casinoStage" class="casino-stage" data-keep></div>
    ${g.loaded ? '' : cover}${fsDone}
  </div>`;
}

// Mount (or replace) the game iframe in the fixed stage, only when the launch URL actually changes.
// Never called by morph — so the single-use link never reloads on a routine re-render.
function mountCasinoFrame() {
  const g = state.casinoSession;
  const stage = $('#casinoStage');
  if (!stage || !g?.url) return;
  if (stage.dataset.url === g.url && stage.querySelector('#casinoFrame')) return;
  stage.dataset.url = g.url;
  stage.innerHTML = skinned(g, `<iframe id="casinoFrame" class="casino-frame" src="${esc(g.url)}" title="${esc(g.name)}"
    allow="fullscreen; autoplay; clipboard-write; encrypted-media" allowfullscreen referrerpolicy="origin"></iframe>`);
}

// ---------- promotions (terms and amounts always come from the server) ----------

let promosLoading = null;
function loadPromos() {
  promosLoading ||= api('/api/promotions').then(({ campaigns, mine }) => {
    state.campaigns = campaigns;
    state.promos = mine;
    renderSlip();
    const { page, sub } = currentRoute();
    updateHeader();
    // Only pages made of these numbers are redrawn (never a page with a form being filled in).
    if (page === 'promocoes' || (page === 'perfil' && sub === 'promocoes')) render({ keepScroll: true });
  }).catch(() => {}).finally(() => { promosLoading = null; });
  return promosLoading;
}

const pct = (a, b) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);
const dateShort = (iso) => new Date(iso).toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** One campaign's [eyebrow, title, text, terms], as configured in the admin. */
function campaignInfo(c) {
  const base = c.rolloverBase === 'bonus' ? 'bónus' : 'depósito + bónus';
  const cap = [c.maxCountStake !== null && c.maxCountStake !== undefined ? money(c.maxCountStake) : null, c.maxCountPct ? `${c.maxCountPct}% do bónus` : null].filter(Boolean);
  return {
    welcome: ['BOAS-VINDAS', `${c.percent}% até ${money(c.maxBonus)}`, `No primeiro depósito elegível, a partir de ${money(c.minDeposit)}.`,
      [`Rollover ${c.rolloverMult}× (${base})`, `Odd mínima ${fmtOdds(c.minOdds)}`, `Válido ${c.validityDays} dias`, cap.length ? `Conta até ${cap.join(' ou ')} por aposta (o menor)` : null, 'Pré-jogo e ao vivo', 'Free bets e apostas anuladas não contam']],
    firstBet: ['PRIMEIRA APOSTA', `Protegida até ${money(c.maxRefund)}`, `Se a primeira aposta (mín. ${money(c.minStake)}, odd ≥ ${fmtOdds(c.minOdds)}) perder, recebe o valor em free bet.`,
      [`Free bet válida ${c.validityDays} dias`, 'Uma vez por jogador', 'O valor da free bet não é devolvido, só os ganhos']],
    reload: ['SEMANAL', `Reload ${c.percent}% até ${money(c.maxBonus)}`, `Uma vez por semana, em depósitos a partir de ${money(c.minDeposit)}.`,
      [`Rollover ${c.rolloverMult}× (${base})`, `Odd mínima ${fmtOdds(c.minOdds)}`, `Válido ${c.validityDays} dias`, 'Não acumula com o bónus de boas-vindas']],
    cashback: ['SEMANAL', `Cashback ${c.percent}% até ${money(c.max)}`, `Sobre as perdas líquidas da semana (mín. ${money(c.minLoss)}), creditado à segunda-feira.`,
      [`Rollover ${c.rolloverMult}×`, `Odd mínima ${fmtOdds(c.minOdds)}`, `Válido ${c.validityDays} dias`, 'Free bets, bónus e apostas anuladas não contam']],
    accaBoost: ['MÚLTIPLAS', `Boost até +${Math.max(0, ...(c.tiers || []).map(([, p]) => p))}% nos ganhos`, `Quanto mais seleções na múltipla, maior o boost: ${(c.tiers || []).map(([n, p]) => `${n} seleções → +${p}%`).join(' · ')}.`,
      [`Cada seleção com odd ≥ ${fmtOdds(c.minOdds)}`, 'O boost é sobre os ganhos (retorno menos a aposta) e é pago em saldo real', `Até ${money(c.maxBoost)} por aposta`, 'Só apostas com saldo real (não free bets nem bónus)', 'Uma seleção anulada deixa de contar para o boost']],
    earlyPayout: ['EARLY WIN', `+${c.goals} golos · pagamento imediato`, `Aposte numa equipa antes do jogo: se ficar ${c.goals} golos à frente, ganha logo, aconteça o que acontecer depois.`,
      ['Futebol: ligas grandes e jogos das grandes equipas (mercado "Early Win" do jogo)', 'Escolha a equipa no mercado "Early Win", antes do início: tem odd própria, um pouco abaixo do Resultado final', `Ganha se a equipa vencer ou se ficar ${c.goals} golos à frente em qualquer momento`, 'Em simples e múltiplas (na múltipla, essa seleção fica ganha)', 'Só no tempo regular', 'Não no criador de apostas']],
    casinoFs: ['CASINO', `Free Spins no ${c.firstDepositOnly ? '1.º depósito' : 'depósito'}`, `Escolha "Free Spins casino" ao depositar: ${(c.tiers || []).map(([d, n]) => `${money(d)} → ${n} rodadas`).join(' · ')}.`,
      [c.firstDepositOnly ? 'Só no primeiro depósito' : null, 'Cada rodada à aposta do jogo (ex.: €0,20 ou €0,10)', `Válidas ${c.validityDays} dias`, `Em ${c.games} jogo(s) selecionado(s)`, 'Tudo o que ganhar com as Free Spins passa a saldo real', 'Não acumula com outra promoção no mesmo depósito']],
    depositFb: ['DESPORTO', `Free Bet no ${c.firstDepositOnly ? '1.º depósito' : 'depósito'}`, `Escolha "Free Bet desporto" ao depositar: ${(c.tiers || []).map(([d, n]) => `${money(d)} → ${money(n)}`).join(' · ')}.`,
      [c.firstDepositOnly ? 'Só no primeiro depósito' : null, `Odd mínima ${fmtOdds(c.minOdds)}`, `Válida ${c.validityDays} dias`, 'Aposta-se o valor inteiro da Free Bet de uma vez', 'O lucro é pago em saldo real (o valor da Free Bet não)', 'Não acumula com outra promoção no mesmo depósito']],
  }[c.id] || null;
}

/** One campaign's card: what it gives and its conditions. */
function campaignCard(c) {
  const info = campaignInfo(c);
  if (!info) return '';
  const [eyebrow, title, text, terms] = info;
  // Each kind its own colour and icon in a bubble; the title in the rounded face; the conditions open on a tap.
  return `<div class="promo-card t-${esc(c.id)}${c.open ? '' : ' off'}">
    <div class="pc-top"><span class="pc-bubble" aria-hidden="true">${PROMO_ICON[c.id] || ''}</span><span class="pc-eyebrow">${eyebrow}</span>
      <span class="pc-state">${c.open ? 'Ativa' : 'Indisponível'}</span></div>
    <h3 class="pc-title">${esc(title)}</h3><p>${esc(text)}</p>
    <details class="pc-terms"><summary>Ver condições</summary>
      <ul class="promo-terms">${terms.filter(Boolean).map((t) => `<li>${esc(t)}</li>`).join('')}</ul></details></div>`;
}
const promoSvg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
// The campaigns' icons: line drawings like the rest of the site.
const PROMO_ICON = {
  welcome: promoSvg('<path d="M12 3l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.8z"/>'),
  firstBet: promoSvg('<path d="M12 3l8 3v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>'),
  reload: promoSvg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'),
  cashback: promoSvg('<circle cx="12" cy="12" r="9"/><path d="M14.8 9.2c-.5-.9-1.6-1.4-2.8-1.4-1.7 0-2.8.9-2.8 2.1 0 2.9 5.8 1.4 5.8 4.3 0 1.2-1.2 2.1-3 2.1-1.3 0-2.4-.5-2.9-1.4M12 6v1.8M12 16.2V18"/>'),
  accaBoost: promoSvg('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
  earlyPayout: promoSvg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/><path d="m16 3 2 2"/>'),
  casinoFs: promoSvg('<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8" cy="8" r="1.4" fill="currentColor"/><circle cx="16" cy="8" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="8" cy="16" r="1.4" fill="currentColor"/><circle cx="16" cy="16" r="1.4" fill="currentColor"/>'),
  depositFb: promoSvg('<path d="M4 7a2 2 0 0 0 2-2h12a2 2 0 0 0 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 0-2 2H6a2 2 0 0 0-2-2v-3a2 2 0 0 0 0-4z"/><path d="M10 6v2M10 11v2M10 16v2"/>'),
};

/** A running bonus: balance, rollover progress (as the server counts it), expiry. */
function bonusCard(b) {
  return `<div class="bonus-card">
    <div class="bonus-head"><strong>${esc(b.name)}</strong><span class="pf-badge verified">Ativo</span></div>
    <div class="bonus-nums"><div><small>Saldo de bónus</small><b>${money(b.balance)}</b></div><div><small>Rollover</small><b>${money(b.rolloverProgress)} / ${money(b.rolloverTarget)}</b></div><div><small>Falta</small><b>${money(b.remaining)}</b></div></div>
    <div class="stat-bar bonus-bar"><i class="w${Math.floor(pct(b.rolloverProgress, b.rolloverTarget) / 5) * 5}"></i></div>
    <small class="muted">Odd mínima ${fmtOdds(b.minOdds)}${b.maxCountStake !== null ? ` · conta até ${money(b.maxCountStake)} por aposta` : ''} · expira a ${esc(dateShort(b.expiresAt))}</small>
  </div>`;
}

/** Active casino free spins: their balance, the games they work in, and ending them (winnings paid). */
function spinsCard(f) {
  const wagering = f.conversion?.type === 'wagering';
  return `<div class="bonus-card">
    <div class="bonus-head"><strong>🎰 Casino · ${fsCount(f.spins)}</strong><span class="pf-badge verified">Ativas</span></div>
    <div class="bonus-nums"><div><small>Free Spins por jogar</small><b>${f.spinsLeft} de ${f.spins}</b></div><div><small>Aposta por rodada</small><b>${money(f.spinValue)}</b></div><div><small>Ganhos ${wagering ? '(pendentes)' : '(saldo real)'}</small><b class="green">${money(f.winnings)}</b></div></div>
    ${f.state === 'SUSPENDED' ? '<p class="fs-bet-note warn">Promoção suspensa temporariamente: as rodadas ficam guardadas.</p>' : ''}
    <small class="muted">Jogos: ${f.games.map((g) => `<a href="#/casino/jogo/${g.id}">${esc(g.name || `#${g.id}`)}</a>`).join(', ')} · expiram a ${esc(dateShort(f.expiresAt))} · ${wagering
      ? `os ganhos ficam pendentes até apostar ${f.conversion.multiplier}× o seu valor com saldo real em ${f.conversion.days} dias`
      : 'os ganhos passam a saldo real quando terminarem'}</small>
    <div class="pf-actions"><button class="outline-btn" data-action="fs-claim" data-id="${f.id}">Terminar${wagering ? '' : ` e receber ganhos (${money(f.winnings)})`}</button></div>
  </div>`;
}

/** The player's money by kind, never mixed: real, promotional, promotional winnings pending, withdrawable. */
function walletKinds(w) {
  return `<div class="pf-stats wallet-kinds"><div><small>Saldo real</small><strong>${money(w.real)}</strong></div><div><small>Saldo promocional</small><strong>${money(w.promotional)}</strong></div>
    <div><small>Ganhos promocionais pendentes</small><strong>${money(w.pendingPromo)}</strong></div><div><small>Saldo levantável</small><strong class="green">${money(w.withdrawable)}</strong></div></div>`;
}
/** Free Spins winnings waiting on an approved wagering rule: what is left to bet and until when. */
function wagerCard(f) {
  const w = f.wager;
  const pctDone = w.required ? Math.min(100, Math.round((w.done / w.required) * 100)) : 0;
  return `<div class="bonus-card">
    <div class="bonus-head"><strong>🎰 Ganhos das Free Spins · ${money(w.pending)}</strong><span class="pf-badge">Pendentes</span></div>
    <div class="bonus-nums"><div><small>Apostado</small><b>${money(w.done)} / ${money(w.required)}</b></div><div><small>Falta</small><b>${money(Math.max(0, w.required - w.done))}</b></div><div><small>Até</small><b>${esc(dateShort(w.until))}</b></div></div>
    <div class="stat-bar bonus-bar"><i class="w${Math.floor(pctDone / 5) * 5}"></i></div>
    <small class="muted">Contam as apostas com saldo real ${f.conversion?.games === 'all' ? 'em qualquer jogo de casino' : 'nos jogos da promoção'}${f.conversion?.maxCountCents ? `, até ${money(f.conversion.maxCountCents / 100)} por aposta` : ''}; apostas anuladas não contam. Cumprido o requisito, os ganhos passam a saldo real; se o prazo terminar, perdem-se.</small>
  </div>`;
}

const BONUS_STATUS = { active: 'Ativo', completed: 'Cumprido', expired: 'Expirado', cancelled: 'Cancelado', used: 'Usada' };
function myPromosView() {
  const m = state.promos;
  if (!m) { loadPromos(); return '<div class="loading">A carregar…</div>'; }
  const free = usableFreebets();
  const past = m.bonuses.filter((b) => b.status !== 'active');
  return `<div class="pf-stats"><div><small>Saldo de bónus</small><strong>${money(m.bonusBalance)}</strong></div><div><small>Free bets</small><strong>${money(m.freebetBalance)}</strong></div>
      <div><small>Primeira aposta protegida</small><strong>${m.firstBetUsed ? 'Utilizada' : 'Disponível'}</strong></div></div>
    ${m.wallets ? walletKinds(m.wallets) : ''}
    ${m.activeSpins ? spinsCard(m.activeSpins) : ''}
    ${(m.spins || []).filter((s) => s.wager?.status === 'pending').map(wagerCard).join('')}
    ${m.active.length ? m.active.map(bonusCard).join('') : m.activeSpins ? '' : '<p class="muted">Sem bónus ativos. Veja as campanhas em <a href="#/promocoes">Promoções</a>.</p>'}
    ${free.length ? `<h4>Free bets</h4><div class="pf-list">${free.map((f) => `<div class="pf-row"><div><b>${money(f.amount)}</b><small>Válida até ${esc(fmtDateTime(f.expiresAt))}${f.minOdds > 1 ? ` · odd mínima ${fmtOdds(f.minOdds)}` : ''} · escolha-a no boletim</small></div><span class="pf-badge verified">Disponível</span></div>`).join('')}</div>` : ''}
    ${past.length ? `<h4>Histórico</h4><div class="pf-list">${past.map((b) => `<div class="pf-row"><div><b>${esc(b.name)} · ${money(b.amount)}</b><small>${esc(dateShort(b.createdAt))}${b.cancelReason ? ` · ${esc(b.cancelReason)}` : ''}</small></div><span class="pf-badge">${BONUS_STATUS[b.status]}</span></div>`).join('')}</div>` : ''}
    ${m.ledger.length ? `<h4>Movimentos promocionais</h4><div class="table-wrap"><table><thead><tr><th>Data</th><th>Descrição</th><th class="num">Valor</th></tr></thead><tbody>
      ${m.ledger.slice(0, 15).map((l) => `<tr><td>${esc(fmtDateTime(l.createdAt))}</td><td>${esc(l.description)}</td><td class="num ${l.amount >= 0 ? 'green' : ''}">${l.type === 'rollover_progress' ? '' : `${l.amount >= 0 ? '+' : ''}${money(l.amount)}`}</td></tr>`).join('')}
    </tbody></table></div>` : ''}`;
}

function promosPage() {
  if (!state.campaigns) loadPromos();
  // Only the promotions that are on show up; a disabled or out-of-window one disappears entirely (never
  // an "Indisponível" card). Turning one on/off in the admin makes it appear/disappear here on its own.
  const cards = (state.campaigns || []).filter((c) => c.open).map(campaignCard).join('');
  return `<div class="page-title"><h1>Promoções</h1><p>Ofertas e campanhas da Bet62.</p></div>
    ${state.user ? `<section class="section"><details class="promo-mine"${state.promosOpen ? ' open' : ''} data-promos-toggle>
      <summary class="section-head"><h2>As minhas promoções</h2><span class="promo-chev" aria-hidden="true">⌄</span></summary>
      <div class="panel pf-panel">${myPromosView()}</div></details></section>` : ''}
    <section class="section"><div class="section-head"><h2>Campanhas</h2></div>
      ${state.campaigns ? (cards ? `<div class="promo-grid grid">${cards}</div>` : '<p class="muted">Sem promoções ativas de momento.</p>') : '<div class="loading">A carregar…</div>'}</section>
    <section class="section notice">Só uma promoção de depósito ativa de cada vez. O saldo de bónus não pode ser levantado: passa a saldo real quando o rollover é cumprido; ao expirar ou ser cancelado, só o saldo de bónus é removido. Pedir um levantamento com um bónus de depósito ativo cancela esse bónus. Promoções sujeitas a verificação de elegibilidade (conta ativa, sem autoexclusão, sem contas duplicadas, depósito confirmado e não revertido).</section>
    ${footer()}`;
}

// ---------- account ----------

// The profile's icons: line drawings in the bottom bar's style (24 px grid, 1.8 stroke, current colour).
const PF_ICON_PATHS = {
  pessoais: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/>',
  carteira: '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18"/><circle cx="16.5" cy="15" r="1.2" fill="currentColor"/><path d="M7 6V4.5h10V6"/>',
  apostas: '<path d="M4 7a2 2 0 0 0 2-2h12a2 2 0 0 0 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 0-2 2H6a2 2 0 0 0-2-2v-3a2 2 0 0 0 0-4z"/><path d="M10 6v2M10 11v2M10 16v2"/>',
  promocoes: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v9h14v-9M12 8v13"/><path d="M12 8c-1.5-3.5-5.5-4-5.5-1.5S9.5 8 12 8c2.5 0 5.5 0 5.5-1.5S13.5 4.5 12 8"/>',
  afiliados: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.5c3 0 5 1.6 5 4.5"/>',
  verificacao: '<path d="M12 3l8 3v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  seguranca: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/><circle cx="12" cy="16" r="1.3" fill="currentColor"/>',
  preferencias: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  limites: '<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>',
  atividade: '<path d="M3 20h18"/><path d="M6.5 16v-4M11 16V7M15.5 16v-6M20 16V4"/>',
  pagamento: '<path d="M3 10 12 4l9 6"/><path d="M5.5 10v8M10 10v8M14 10v8M18.5 10v8M3 20h18"/>',
  notificacoes: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  sessoes: '<rect x="7" y="3" width="10" height="18" rx="2.2"/><path d="M11 18h2"/>',
  suporte: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.7.3-1 .8-1 1.5v.6"/><circle cx="12" cy="16.9" r=".9" fill="currentColor"/>',
  privacidade: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  admin: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3.5 17.5l3 3 5.8-5.8a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-.5-.5-2.5z"/>',
  sair: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="m10 16-4-4 4-4M6 12h10"/>',
};
const pfIcon = (id) => `<span class="pf-ico"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${PF_ICON_PATHS[id] || ''}</svg></span>`;
// The sections grouped as a player looks for them.
const PROFILE_GROUPS = [
  ['conta', 'Conta'], ['dinheiro', 'Dinheiro e apostas'], ['seguranca', 'Segurança'], ['jogo', 'Jogo responsável'], ['ajuda', 'Ajuda'],
];
const PROFILE_GROUP_OF = {
  pessoais: 'conta', verificacao: 'conta', preferencias: 'conta', notificacoes: 'conta', privacidade: 'conta',
  carteira: 'dinheiro', apostas: 'dinheiro', promocoes: 'dinheiro', pagamento: 'dinheiro', afiliados: 'dinheiro', atividade: 'dinheiro',
  seguranca: 'seguranca', sessoes: 'seguranca', limites: 'jogo', suporte: 'ajuda',
};
// The profile, as in Bet62Novo: a header card, then sections (side menu on a computer, accordion on a phone).
const PROFILE_SECTIONS = [
  { id: 'pessoais', label: 'Informações pessoais', title: 'Informações Pessoais', text: 'Gestão e atualização dos seus dados pessoais, garantindo a exatidão e conformidade com os requisitos legais aplicáveis.' },
  { id: 'carteira', label: 'Carteira', title: 'Carteira', text: 'Depósitos por MB WAY, Multibanco ou cartão, levantamentos por IBAN e todos os movimentos da conta.' },
  { id: 'apostas', label: 'As minhas apostas', title: 'As Minhas Apostas', text: 'Todas as suas apostas, em aberto e resolvidas.' },
  { id: 'promocoes', label: 'Promoções e bónus', title: 'Promoções Ativas', text: 'Saldo de bónus, progresso do rollover (calculado pelo servidor) e free bets.' },
  { id: 'afiliados', label: 'Programa de Afiliados', title: 'Programa de Afiliados', text: 'Convide amigos com o seu link: recebe 20% do dinheiro depositado que os jogadores referenciados perderem.' },
  { id: 'verificacao', label: 'Verificação de identidade', title: 'Verificação de Identidade (KYC)', text: 'Complete a verificação para desbloquear levantamentos. A verificação demora normalmente entre 24 e 72 horas.' },
  { id: 'seguranca', label: 'Definições de segurança', title: 'Definições de Segurança', text: 'Proteção da conta: palavra-passe e controlo dos acessos.' },
  { id: 'preferencias', label: 'Preferências de conta', title: 'Preferências de Conta', text: 'Definições gerais da conta.' },
  { id: 'limites', label: 'Limites e autoexclusão', title: 'Limites e Autoexclusão', text: 'Limites de depósito, aposta e perda, pausas e autoexclusão para uma experiência de jogo responsável.' },
  { id: 'atividade', label: 'Histórico de atividade', title: 'Histórico de Atividade', text: 'Resumo da sua atividade na plataforma: apostas realizadas e resultados obtidos.' },
  { id: 'pagamento', label: 'Dados bancários', title: 'Dados Bancários para Levantamento', text: 'Guarde os seus dados bancários para facilitar os pedidos de levantamento.' },
  { id: 'notificacoes', label: 'Notificações', title: 'Notificações', text: 'Preferências de comunicação e alertas da sua conta.' },
  { id: 'sessoes', label: 'Sessões ativas', title: 'Sessões Ativas', text: 'Dispositivos com sessão iniciada na sua conta.' },
  { id: 'suporte', label: 'Suporte e assistência', title: 'Suporte e Assistência', text: 'Canais de contacto para esclarecimento de dúvidas relacionadas com a conta.' },
  { id: 'privacidade', label: 'Privacidade', title: 'Configurações de Privacidade', text: 'Preferências relativas ao tratamento e proteção dos seus dados pessoais.' },
];
const PROFILE_ALIAS = { '': 'pessoais', 'jogo-responsavel': 'limites' };
const phoneLayout = () => matchMedia('(max-width: 760px)').matches;
const memberId = (u) => `BET62-${String(u.id).padStart(6, '0')}`;

function accountPage(sub) {
  if (!state.user) {
    return `<div class="panel empty"><p>Inicie sessão para ver a sua conta.</p><div class="hero-actions"><button class="primary-btn" data-action="login">Entrar</button><button class="outline-btn" data-action="register">Criar conta</button></div></div>${footer()}`;
  }
  const u = state.user;
  if (state.affHome?.uid !== u.id) setTimeout(loadAffHome); // is this player an affiliate? (the menu waits for it)
  let active = PROFILE_SECTIONS.find((s) => s.id === (PROFILE_ALIAS[sub] ?? sub))?.id || 'pessoais';
  if (active === 'afiliados' && !(state.affHome?.uid === u.id && state.affHome.enrolled)) active = 'pessoais';
  const excluded = u.excludedUntil && new Date(u.excludedUntil) > new Date();
  const head = `<div class="pf-head">
    <div class="pf-avatar${u.avatar ? ' emblem' : ''}">${u.avatar ? `<img src="/media/avatar-${esc(u.avatar)}.webp" alt="" width="160" height="160">` : esc(initials(u.name))}</div>
    <div class="pf-who"><strong>${esc(u.name)}</strong><span>${esc(u.email)}</span><small>${memberId(u)}</small></div>
    <div class="pf-balance"><small>Saldo disponível</small><strong>${money(u.balance)}</strong>
      ${excluded ? `<em>Autoexcluído até ${esc(new Date(u.excludedUntil).toLocaleDateString('pt-PT'))}</em>` : ''}</div>
  </div>`;
  const extra = `${u.role === 'admin' ? `<a class="pf-link" href="/admin">${pfIcon('admin')}<span>Administração</span></a>` : ''}<button class="pf-link" data-action="logout">${pfIcon('sair')}<span>Terminar sessão</span></button>`;
  // The sections in their groups, each group under its heading.
  // "Programa de Afiliados" only for a player the operator made an affiliate.
  const isAffiliate = state.affHome?.uid === u.id && !!state.affHome.enrolled;
  const grouped = (row) => PROFILE_GROUPS.map(([g, title]) => {
    const list = PROFILE_SECTIONS.filter((s) => PROFILE_GROUP_OF[s.id] === g && (s.id !== 'afiliados' || isAffiliate));
    return list.length ? `<div class="pf-group"><h4 class="pf-group-title">${title}</h4>${list.map(row).join('')}</div>` : '';
  }).join('');
  const card = (s) => `<div class="pf-card"><div class="pf-card-head"><h3>${s.title}</h3><p>${s.text}</p></div>${profileSection(s.id)}</div>`;
  let body;
  if (phoneLayout()) {
    const open = state.profileCollapsed ? null : active;
    body = `<div class="pf-acc">${grouped((s) => `<div class="pf-acc-item${s.id === open ? ' open' : ''}" id="pf-${s.id}">
        <a class="pf-acc-head" href="#/perfil/${s.id}" data-pf-acc="${s.id}">${pfIcon(s.id)}<span>${s.label}</span><i>▾</i></a>
        ${s.id === open ? `<div class="pf-acc-body">${card(s)}</div>` : ''}</div>`)}
      <div class="pf-acc-extra">${extra}</div></div>`;
  } else {
    body = `<div class="pf-grid"><nav class="pf-nav">${grouped((s) => `<a href="#/perfil/${s.id}" class="${s.id === active ? 'active' : ''}">${pfIcon(s.id)}<span>${s.label}</span>${s.id === active ? '<i>›</i>' : ''}</a>`)}
        <div class="pf-sep"></div>${extra}</nav>
      <div class="pf-main" id="accountMain">${card(PROFILE_SECTIONS.find((s) => s.id === active))}</div></div>`;
  }
  return `<div class="pf">${head}${body}</div>${footer()}`;
}

function profileSection(id) {
  switch (id) {
    case 'carteira': return walletView();
    case 'apostas': return betsView();
    case 'promocoes': return myPromosView();
    case 'afiliados': setTimeout(loadAffiliates); return '<div id="affBox"><div class="loading">A carregar…</div></div>';
    case 'verificacao': setTimeout(loadKyc); return '<div id="kycBox"><div class="loading">A carregar…</div></div>';
    case 'seguranca': return securityView();
    case 'preferencias': return preferencesView();
    case 'limites': return responsibleView();
    case 'atividade': setTimeout(loadStats); return '<div id="statsBox"><div class="loading">A carregar…</div></div>';
    case 'pagamento': return bankView();
    case 'notificacoes': return `${prefToggles([
      ['notifyResults', 'Resultados das apostas por email', 'Aviso quando uma aposta é resolvida'],
      ['notifyPromos', 'Promoções por email', 'Ofertas e campanhas'],
      ['notifySms', 'Promoções por SMS', 'Ofertas e campanhas (precisa de telefone na conta)'],
      ['notifyPush', 'Avisos no telemóvel', 'Quando uma aposta ganha e quando um levantamento é aprovado ou pago'],
      ['notifyPushPromos', 'Promoções no telemóvel', 'Ofertas e campanhas, só entre as 09:00 e as 21:00'],
    ])}${pushDeviceBox()}`;
    case 'sessoes': setTimeout(loadSessions); return '<div id="sessionsBox"><div class="loading">A carregar…</div></div>';
    case 'suporte': return supportView();
    case 'privacidade': return `${prefToggles([
      ['cookiesAnalytics', 'Cookies analíticos', 'Dados de utilização para melhorar a plataforma'],
      ['cookiesMarketing', 'Cookies de marketing', 'Personalização de anúncios e conteúdos'],
      ['shareData', 'Partilha de dados com parceiros', 'Dados partilhados com entidades afiliadas'],
    ])}
      <div class="pf-actions"><a class="outline-btn" href="/api/me/export" download>⬇ Descarregar os meus dados</a>
        <button class="danger-outline" data-action="delete-account">🗑 Eliminar conta</button></div>`;
    default: return personalView();
  }
}

function personalView() {
  const u = state.user;
  return `<form data-form="profile"><div class="form-grid">
      <div class="field"><label>Nome completo</label><input name="name" value="${esc(u.name)}" required autocomplete="name"></div>
      <div class="field"><label>Telemóvel</label><input name="phone" type="tel" value="${esc(u.phone || '')}" placeholder="+351 900 000 000" autocomplete="tel"></div>
      <div class="field"><label>Email</label><input value="${esc(u.email)}" readonly></div>
      <div class="field"><label>Data de nascimento</label><input value="${esc(u.birthdate ? new Date(u.birthdate).toLocaleDateString('pt-PT') : '')}" readonly></div>
      <div class="field"><label>ID de membro</label><input value="${memberId(u)}" readonly></div>
      <div class="field"><label>Membro desde</label><input value="${esc(new Date(u.createdAt).toLocaleDateString('pt-PT', { day: '2-digit', month: 'long', year: 'numeric' }))}" readonly></div>
    </div><div class="form-actions"><button class="primary-btn">Guardar alterações</button></div></form>
    <p class="muted small">O email e a data de nascimento não podem ser alterados aqui: contacte o suporte.</p>`;
}

const KYC_STATE = {
  approved: ['verified', 'Verificado'], pending: ['pending', 'Pendente'], rejected: ['rejected', 'Recusado'],
  given: ['verified', 'Indicado'], missing: ['none', 'Não enviado'], none: ['none', 'Em falta'],
};
const badge = (label, st, sub = '') => `<div class="pf-row"><div><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</div><span class="pf-badge ${KYC_STATE[st][0]}">${KYC_STATE[st][1]}</span></div>`;

let kycJustSent = false; // set right after a successful upload, to show the confirmation + time once
async function loadKyc() {
  let k;
  try { k = await api('/api/me/kyc'); } catch (err) { toast('Erro', err.message, 'error'); return; }
  const box = $('#kycBox');
  if (!box) return;
  // Right after sending: a clear confirmation with the verification time, shown once at the top.
  const sentNote = kycJustSent && k.status !== 'approved'
    ? '<div class="pf-note ok kyc-sent"><strong>✅ Documento(s) enviado(s) com sucesso!</strong> A sua verificação está em análise e demora normalmente <strong>entre 24 e 72 horas</strong>. Avisamos assim que estiver concluída.</div>'
    : '';
  kycJustSent = false;
  // A slot's state: its best document (approved, else pending, else rejected).
  const slot = (kinds) => {
    const docs = k.documents.filter((d) => kinds.includes(d.kind)).map((d) => d.status);
    return docs.includes('approved') ? 'approved' : docs.includes('pending') ? 'pending' : docs.includes('rejected') ? 'rejected' : 'missing';
  };
  const u = state.user;
  const notice = {
    approved: '<div class="pf-note ok"><strong>Conta verificada.</strong> Os levantamentos estão desbloqueados.</div>',
    pending: '<div class="pf-note warn"><strong>Documentos em análise.</strong> A verificação demora normalmente entre 24 e 72 horas.</div>',
    rejected: '<div class="pf-note bad"><strong>Verificação recusada.</strong> Envie documentos legíveis e dentro da validade.</div>',
  }[k.status] || '<div class="pf-note">Para desbloquear levantamentos: fotografe o seu documento de identificação (frente e verso) e envie um comprovativo de IBAN ou extrato bancário.</div>';
  const idState = slot(['Documento (frente)', 'Documento (verso)', 'Passaporte']);
  const bankState = slot(['Comprovativo de IBAN / morada']);
  const canSend = (st) => st === 'missing' || st === 'rejected';
  box.innerHTML = `${sentNote}${notice}
    <div class="pf-list">
      ${badge('Email', 'given', esc(u.email))}
      ${badge('NIF', u.nif ? 'given' : 'none', u.nif ? esc(u.nif) : 'Indique-o em Dados bancários')}
    </div>
    <div class="kyc-step">
      <div class="kyc-step-head"><span class="kyc-num">1</span><div><b>Documento de identificação</b><small>Cartão de Cidadão ou outro documento — frente e verso, fotografado com a câmara.</small></div>
        <span class="pf-badge ${KYC_STATE[idState][0]}">${KYC_STATE[idState][1]}</span></div>
      ${canSend(idState) ? '<button class="primary-btn kyc-cam-btn" data-action="kyc-camera">📷 Fotografar documento (frente e verso)</button>'
        : `<p class="kyc-done">${idState === 'approved' ? '✅ Documento verificado.' : '✅ Fotografias enviadas — em análise.'}</p>`}
    </div>
    <div class="kyc-step">
      <div class="kyc-step-head"><span class="kyc-num">2</span><div><b>Comprovativo de IBAN ou extrato bancário</b><small>Documento do banco com o seu nome e o IBAN (PDF ou imagem, máx. 5 MB).</small></div>
        <span class="pf-badge ${KYC_STATE[bankState][0]}">${KYC_STATE[bankState][1]}</span></div>
      ${canSend(bankState) ? `<form data-form="kyc"><input type="hidden" name="kind" value="address">
        <div class="field"><input name="file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required></div>
        <div class="form-actions"><button class="primary-btn">Enviar comprovativo</button></div></form>`
        : `<p class="kyc-done">${bankState === 'approved' ? '✅ Comprovativo verificado.' : '✅ Comprovativo enviado — em análise.'}</p>`}
    </div>
    ${k.documents.length ? `<h4>Documentos enviados</h4><div class="pf-list">${k.documents.map((d) => `<div class="pf-row"><div><b>${esc(d.kind)}</b><small>${esc(d.fileName)} · ${esc(fmtDateTime(d.createdAt))}</small></div>
      <span class="pf-badge ${KYC_STATE[d.status][0]}">${KYC_STATE[d.status][1]}</span></div>`).join('')}</div>` : ''}`;
}

/**
 * Identity document through the camera only: the front, then the back, each checked before going on;
 * both are sent together. No file upload: the document has to be photographed there and then.
 */
async function kycCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    toast('Câmara', 'Este navegador não dá acesso à câmara. Abra o site no telemóvel (Chrome ou Safari).', 'error');
    return;
  }
  const steps = [['id_front', 'Frente do documento', 'Coloque a FRENTE do documento dentro do retângulo.'], ['id_back', 'Verso do documento', 'Agora vire o documento e fotografe o VERSO.']];
  const shots = [];
  const el = document.createElement('div');
  el.className = 'cam';
  el.innerHTML = `<div class="cam-top"><b class="cam-title"></b><button class="cam-x" aria-label="Fechar">×</button></div>
    <p class="cam-hint"></p>
    <div class="cam-view"><video playsinline autoplay muted></video><img class="cam-shot" alt=""><i class="cam-frame"></i></div>
    <div class="cam-acts"></div>`;
  document.body.appendChild(el);
  const video = el.querySelector('video');
  const img = el.querySelector('.cam-shot');
  const acts = el.querySelector('.cam-acts');
  let stream = null;
  const stop = () => { stream?.getTracks().forEach((t) => t.stop()); el.remove(); };
  el.querySelector('.cam-x').onclick = stop;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    video.srcObject = stream;
  } catch (err) {
    stop();
    toast('Câmara', err?.name === 'NotAllowedError' ? 'Permita o acesso à câmara para fotografar o documento (nas definições do navegador).' : 'Não foi possível abrir a câmara.', 'error');
    return;
  }
  const grab = () => {
    const w = video.videoWidth || 1280;
    const h = video.videoHeight || 720;
    const scale = Math.min(1, 1600 / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.round(w * scale); c.height = Math.round(h * scale);
    c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85);
  };
  const live = (i) => {
    el.querySelector('.cam-title').textContent = `${i + 1}/2 · ${steps[i][1]}`;
    el.querySelector('.cam-hint').textContent = steps[i][2];
    img.hidden = true; video.hidden = false;
    acts.innerHTML = '<button class="cam-shoot" aria-label="Tirar foto"></button>';
    acts.querySelector('.cam-shoot').onclick = () => {
      const shot = grab();
      img.src = shot; img.hidden = false; video.hidden = true;
      el.querySelector('.cam-hint').textContent = 'A foto está nítida e o documento aparece inteiro?';
      acts.innerHTML = '<button class="outline-btn cam-redo">Repetir</button><button class="primary-btn cam-ok">Usar foto</button>';
      acts.querySelector('.cam-redo').onclick = () => live(i);
      acts.querySelector('.cam-ok').onclick = () => { shots[i] = shot; i === 0 ? live(1) : review(); };
    };
  };
  const review = () => {
    stream?.getTracks().forEach((t) => t.stop());
    el.querySelector('.cam-title').textContent = 'Frente e verso';
    el.querySelector('.cam-hint').textContent = 'Confirme as duas fotografias e envie.';
    el.querySelector('.cam-view').innerHTML = `<div class="cam-pair">${shots.map((s, n) => `<figure><img src="${s}" alt=""><figcaption>${n ? 'Verso' : 'Frente'}</figcaption></figure>`).join('')}</div>`;
    acts.innerHTML = '<button class="outline-btn cam-again">Repetir tudo</button><button class="primary-btn cam-send">Enviar</button>';
    acts.querySelector('.cam-again').onclick = () => { stop(); kycCamera(); };
    acts.querySelector('.cam-send').onclick = async (ev) => {
      ev.target.disabled = true; ev.target.textContent = 'A enviar…';
      try {
        for (const [n, [kind]] of steps.entries()) {
          await api('/api/me/kyc', { method: 'POST', body: { kind, mimeType: 'image/jpeg', fileName: `${kind === 'id_front' ? 'frente' : 'verso'}.jpg`, data: shots[n].split(',')[1] } });
        }
        el.querySelector('.cam-view').innerHTML = '<div class="cam-okmsg">✅<b>Documento enviado</b><span>A verificação demora normalmente entre 24 e 72 horas.</span></div>';
        el.querySelector('.cam-hint').textContent = '';
        acts.innerHTML = '<button class="primary-btn cam-close">OK</button>';
        acts.querySelector('.cam-close').onclick = () => { el.remove(); kycJustSent = true; loadKyc(); };
        if (state.user.kycStatus !== 'approved') state.user.kycStatus = 'pending';
      } catch (err) {
        ev.target.disabled = false; ev.target.textContent = 'Enviar';
        toast('Erro', err.message, 'error');
      }
    };
  };
  live(0);
}

function securityView() {
  setTimeout(loadPasskeys);
  return `<div class="pf-box"><h4>🙂 Entrar com a cara / impressão digital</h4>
      <p class="muted small">Entre num toque, sem escrever o email nem a palavra-passe. Usa o Face ID / Touch ID / Windows Hello do próprio dispositivo — a sua biometria nunca sai do aparelho.</p>
      <div id="passkeysBox"><div class="loading">A carregar…</div></div>
    </div>
    <h4>Alterar palavra-passe</h4>
    <form data-form="password"><div class="form-grid">
      <div class="field"><label>Palavra-passe atual</label><input name="currentPassword" type="password" required autocomplete="current-password"></div>
      <div class="field"><label>Nova palavra-passe (mín. 8 caracteres)</label><input name="newPassword" type="password" minlength="8" required autocomplete="new-password"></div>
      <div class="field"><label>Confirmar nova palavra-passe</label><input name="confirmPassword" type="password" minlength="8" required autocomplete="new-password"></div>
    </div><div class="form-actions"><button class="primary-btn">Alterar palavra-passe</button></div></form>
    <div class="pf-note">Ao alterar a palavra-passe, as sessões abertas noutros dispositivos são terminadas. Veja-as em <a href="#/perfil/sessoes">Sessões ativas</a>.</div>`;
}
function renderPasskeys(list) {
  const box = $('#passkeysBox');
  if (!box) return;
  const canAdd = passkeySupported();
  const rows = (list || []).map((p) => `<div class="pf-row plain pk-row"><div><b>${esc(p.name || 'Chave de acesso')}</b><small>Adicionada em ${esc(fmtDateShort(p.created_at))}${p.last_used_at ? ` · usada ${esc(fmtDateShort(p.last_used_at))}` : ''}</small></div>
      <button class="pf-del" data-action="pk-remove" data-id="${p.id}">Remover</button></div>`).join('');
  box.innerHTML = `${rows || '<p class="muted small">Ainda não tem nenhuma chave de acesso neste dispositivo.</p>'}
    ${canAdd ? '<button class="outline-btn btn-block pk-add-btn" data-action="pk-add">➕ Adicionar Face ID / impressão digital</button>'
      : '<p class="muted small">Este dispositivo ou navegador não suporta chaves de acesso.</p>'}`;
}
async function loadPasskeys() {
  if (!$('#passkeysBox')) return;
  try {
    const { passkeys } = await api('/api/me/passkeys');
    if (state.user) state.user.hasPasskey = passkeys.length > 0;
    renderPasskeys(passkeys);
  } catch { renderPasskeys([]); }
}

function preferencesView() {
  return `<div class="pf-box"><h4>📈 Formato de odds</h4><div class="pf-chips"><span class="pf-chip on">Decimal (2.50)</span></div>
      <small class="muted">As odds são apresentadas em formato decimal.</small></div>
    <div class="pf-box"><h4>🌐 Idioma e região</h4>
      <div class="pf-row plain"><div><b>Idioma</b><small>Português (Portugal)</small></div><span class="pf-tag">🇵🇹 PT</span></div>
      <div class="pf-row plain"><div><b>Fuso horário</b><small>Europe/Lisbon</small></div><span class="pf-tag">WET/WEST</span></div>
      <div class="pf-row plain"><div><b>Moeda</b><small>Euro</small></div><span class="pf-tag">€ EUR</span></div></div>`;
}

function responsibleView() {
  const u = state.user;
  const excluded = u.excludedUntil && new Date(u.excludedUntil) > new Date();
  setTimeout(loadLimits);
  return `<p class="muted">Apostar deve ser uma forma de entretenimento. Faça pausas e nunca aposte dinheiro de que precise. Se sentir que perdeu o controlo, procure apoio especializado.</p>
    <div class="pf-box"><h4>🔒 Limites pessoais</h4><div id="limitsBox"><div class="loading">A carregar…</div></div></div>
    <div class="pf-box"><h4>⚠️ Pausa e autoexclusão</h4>
    ${excluded ? `<div class="pf-note warn"><strong>Autoexclusão ativa</strong> até ${esc(fmtDateTime(u.excludedUntil))}. Durante este período não é possível apostar nem depositar; os levantamentos continuam disponíveis.</div>` : `
      <p class="muted small">A autoexclusão é imediata e não pode ser anulada antes do fim. Os levantamentos continuam disponíveis.</p>
      <div class="pf-excl">${[[1, 'Pausa 24 horas'], [3, 'Pausa 72 horas'], [7, '1 semana'], [30, '1 mês'], [90, '3 meses'], [180, '6 meses'], [365, '1 ano']]
        .map(([d, l]) => `<button class="pf-excl-btn" data-exclude="${d}" data-label="${l}">${l}</button>`).join('')}</div>`}
    </div>
    <div class="pf-note">Ajuda com problemas de jogo: <strong>SICAD — Linha Vida 1414</strong> (chamada anónima e confidencial).</div>`;
}

const LIMIT_FIELDS = [['depositDay', 'Depósito diário'], ['depositWeek', 'Depósito semanal'], ['depositMonth', 'Depósito mensal'], ['betMax', 'Aposta máxima'], ['lossWeek', 'Perda semanal']];
async function loadLimits() {
  let r;
  try { r = await api('/api/me/limits'); } catch (err) { toast('Erro', err.message, 'error'); return; }
  const box = $('#limitsBox');
  if (!box) return;
  const l = r.limits;
  box.innerHTML = `<form data-form="limits"><div class="form-grid">${LIMIT_FIELDS.map(([k, label]) => `<div class="field"><label>${label} (€)</label>
      <input name="${k}" type="number" min="1" step="1" inputmode="decimal" placeholder="Sem limite" value="${l[k] ?? ''}">
      ${l.pending[k] ? `<small class="muted">Passa a ${l.pending[k].value === null ? 'sem limite' : money(l.pending[k].value)} em ${esc(fmtDateTime(l.pending[k].at))}</small>` : ''}</div>`).join('')}
    </div><div class="form-actions"><button class="primary-btn">Guardar limites</button></div></form>
    <small class="muted">Baixar um limite aplica-se de imediato; subir ou retirar um limite só produz efeito 24 horas depois.</small>`;
}

async function loadStats() {
  let s;
  try { s = await api('/api/me/stats'); } catch (err) { toast('Erro', err.message, 'error'); return; }
  const box = $('#statsBox');
  if (!box) return;
  box.innerHTML = `<div class="pf-stats">
      <div><small>Apostas feitas</small><strong>${s.bets}</strong></div>
      <div><small>Total apostado</small><strong>${money(s.staked)}</strong></div>
      <div><small>Total ganho</small><strong class="green">${money(s.won)}</strong></div>
      <div><small>Maior ganho</small><strong class="gold">${money(s.biggestWin)}</strong></div>
      <div><small>Taxa de vitória</small><strong>${s.winRate}%</strong></div>
      <div><small>Total depositado</small><strong>${money(s.deposits)}</strong></div>
    </div>
    <div class="pf-actions"><a class="outline-btn" href="#/perfil/apostas">Ver as minhas apostas</a><a class="outline-btn" href="#/perfil/carteira">Ver movimentos</a></div>`;
}

function bankView() {
  const u = state.user;
  return `<form data-form="bank"><div class="form-grid">
      <div class="field"><label>IBAN</label><input name="iban" value="${esc(u.iban || '')}" placeholder="PT50 0000 0000 0000 0000 0000 0" autocomplete="off"></div>
      <div class="field"><label>Titular da conta</label><input name="ibanName" value="${esc(u.ibanName || u.name)}" autocomplete="name"></div>
      <div class="field"><label>NIF</label><input name="nif" value="${esc(u.nif || '')}" inputmode="numeric" maxlength="9" placeholder="123456789"></div>
    </div><div class="form-actions"><button class="primary-btn">Guardar dados bancários</button></div></form>
    <div class="pf-note">🔒 Os levantamentos são pagos apenas para contas em nome do titular da conta Bet62.</div>`;
}

/** This phone's notifications: on, off in the browser, to turn on, or (iPhone) the app to install first. */
function pushDeviceBox() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let text, btn = '';
  if (!pushSupported()) {
    text = ios && !installed ? 'No iPhone, os avisos funcionam com a app instalada: no Safari, toque em Partilhar → Adicionar ao ecrã principal e abra a Bet62 a partir do ícone.' : 'Este navegador não recebe avisos.';
    if (ios && !installed && window.bet62InstallGuide) btn = '<button class="primary-btn btn-sm" data-action="install-guide">Como instalar</button>';
  }
  else if (Notification.permission === 'granted') text = '✅ Este dispositivo recebe os avisos.';
  else if (Notification.permission === 'denied') text = 'Os avisos estão bloqueados neste navegador: permita-os nas definições do site (cadeado ao lado do endereço).';
  else { text = 'Este dispositivo ainda não recebe os avisos.'; btn = '<button class="primary-btn btn-sm" data-action="push-yes">Ativar neste dispositivo</button>'; }
  return `<div class="pf-note push-device"><span>${text}</span>${btn}</div>`;
}

function prefToggles(items) {
  const p = state.user.prefs || {};
  return `<div class="pf-list">${items.map(([k, label, sub]) => `<div class="pf-row"><div><b>${label}</b><small>${sub}</small></div>
    <button class="pf-toggle${p[k] ? ' on' : ''}" data-pref="${k}" role="switch" aria-checked="${!!p[k]}" aria-label="${label}"><i></i></button></div>`).join('')}</div>`;
}

const deviceName = (ua) => {
  if (!ua) return 'Dispositivo desconhecido';
  const os = /iPhone|iPad/.test(ua) ? 'iPhone / iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Outro';
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
  return `${br} · ${os}`;
};

// ---------- affiliate programme ----------

const AFF_STATE = {
  active: ['verified', 'Ativo'], pending: ['', 'Pendente de ativação'], suspended_balance: ['warn', 'Suspenso (saldo)'],
  suspended: ['warn', 'Suspenso'], blocked: ['bad', 'Bloqueado'],
};
const COMMISSION_LABEL = { pending: 'Em análise', approved: 'Aprovada', paid: 'Paga', reversed: 'Revertida', rejected: 'Rejeitada' };
const REFERRAL_LABEL = { pending: 'Registado', qualified: 'Qualificado', rejected: 'Não elegível' };

async function loadAffiliates() {
  let me; let stats; let refs; let coms; let earn;
  try {
    [me, stats, refs, coms, earn] = await Promise.all([
      api('/api/affiliates/me'), api('/api/affiliates/me/stats'), api('/api/affiliates/me/referrals?size=20'), api('/api/affiliates/me/commissions'),
      api('/api/affiliates/me/earnings').catch(() => null),
    ]);
  } catch (err) { toast('Erro', err.message, 'error'); return; }
  const box = $('#affBox');
  if (!box) return;
  const isRev = me.model === 'revshare';
  // An NGR affiliate: their own panel (link, people brought, this month so far, to receive, paid).
  if (isRev && me.enrolled && earn?.enrolled) { box.innerHTML = ngrAffiliatePanel(me, stats, refs, earn); return; }
  if (!me.enabled) {
    const msg = me.enrolled === false
      ? 'O programa de afiliados é por convite. Se quiser participar, fale connosco pelo suporte.'
      : isRev
        ? 'O programa de Revenue Share ainda não está ativo. O modelo prevê 20% do depósito perdido pelos convidados.'
        : 'O programa de convites ainda não está ativo. O modelo prevê 10% do 1.º depósito de cada convidado.';
    box.innerHTML = `<div class="notice">${msg}</div>`;
    return;
  }
  const [cls, label] = AFF_STATE[me.status] || ['', me.status];
  const sums = [
    ['Visitas ao link', stats.clicks], ['Convidados', stats.referrals], ['Taxa', `${me.commission.rate}%`],
  ].map(([name, value]) => `<div class="aff-sum"><small>${name}</small><b>${value}</b></div>`).join('');
  const summaryLine = isRev
    ? 'A comissão é apurada mensalmente sobre o dinheiro depositado que os convidados perderam. Não existe requisito de depósito próprio nem de saldo mínimo do afiliado.'
    : `Recebe ${me.commission.rate}% do primeiro depósito elegível de cada convidado, creditado na sua carteira após aprovação.`;
  const rules = isRev ? `<ul>
      <li>Recebe ${me.commission.rate}% do <b>dinheiro depositado que perderem</b> os jogadores que se registaram através do seu link (não do valor apostado).</li>
      <li>O cálculo considera apenas dinheiro real no sportsbook e casino; bónus, apostas anuladas e Free Spins são excluídos.</li>
      <li>Custos elegíveis são deduzidos ao GGR. Resultados negativos transitam para os períodos seguintes antes de voltar a gerar comissão.</li>
      <li>O apuramento é mensal e as comissões ficam sujeitas a revisão e aprovação manual.</li>
      <li>Não é permitido convidar-se a si próprio nem criar contas duplicadas. Um convidado fica associado ao primeiro código com que se registou.</li>
    </ul>` : `<ul>
      <li>Recebe ${me.commission.rate}% do <b>primeiro depósito elegível</b> de cada convidado que se registou através do seu link.</li>
      <li>A comissão é aprovada e paga manualmente na sua carteira, depois de o depósito ser confirmado.</li>
      <li>Para poder ganhar, precisa de um depósito próprio confirmado e de saldo elegível na sua conta.</li>
      <li>Não é permitido convidar-se a si próprio nem criar contas duplicadas. Um convidado fica associado ao primeiro código com que se registou.</li>
    </ul>`;
  box.innerHTML = `
    <div class="aff-link">
      <small>O seu link de convite</small>
      <div class="aff-url"><input readonly value="${esc(me.referralUrl)}" aria-label="Link de convite"><button class="primary-btn" data-aff-copy="${esc(me.referralUrl)}">Copiar</button>${navigator.share ? `<button class="outline-btn" data-aff-share="${esc(me.referralUrl)}">Partilhar</button>` : ''}</div>
      <div class="aff-code">Código: <b>${esc(me.referralCode)}</b> <span class="pf-badge ${cls}">${label}</span></div>
      ${me.reason ? `<p class="muted small">${esc(me.reason)}</p>` : ''}
    </div>
    <h4 class="aff-h">Resumo do programa</h4>
    <div class="aff-sums">${sums}</div>
    <p class="muted small">${summaryLine}</p>
    <h4 class="aff-h">Convidados</h4>
    ${refs.items.length ? `<div class="pf-list">${refs.items.map((r) => `<div class="pf-row"><div><b>${esc(r.name)}</b><small>${esc(fmtDateTime(r.registeredAt))}</small></div>
      <span class="pf-badge">${REFERRAL_LABEL[r.status] || 'Registado'}</span></div>`).join('')}</div>
      ${refs.total > refs.items.length ? `<p class="muted small">A mostrar ${refs.items.length} de ${refs.total}.</p>` : ''}` : '<p class="muted small">Ainda não tem convidados.</p>'}
    <h4 class="aff-h">${isRev ? 'Histórico anterior' : 'Comissões de primeiro depósito'}</h4>
    ${coms.items.length ? `<div class="pf-list">${coms.items.map((c) => `<div class="pf-row"><div><b>${money(Number(c.amount))}</b><small>${esc(fmtDateTime(c.createdAt))}${isRev ? ' · modelo anterior de primeiro depósito' : ''}</small></div><span class="pf-badge ${c.status === 'paid' ? 'verified' : ''}">${COMMISSION_LABEL[c.status] || c.status}</span></div>`).join('')}</div>` : `<p class="muted small">${isRev ? 'Sem comissões históricas do modelo anterior.' : 'Ainda não tem comissões.'}</p>`}
    <details class="aff-rules"><summary>Regras do programa</summary>${rules}</details>`;
}

const NGR_MONTH_STATUS = { pending_approval: 'Em aprovação', approved: 'Aprovada · a pagar', paid: 'Paga', rejected: 'Sem comissão' };
const monthName = (p) => { const [y, m] = String(p).split('-').map(Number); return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('pt-PT', { month: 'long', year: 'numeric', timeZone: 'UTC' }); };
/** The NGR affiliate's panel in the profile. */
function ngrAffiliatePanel(me, stats, refs, earn) {
  const [cls, label] = AFF_STATE[me.status] || ['', me.status];
  const cur = earn.current;
  const eur = (v) => money(Number(v || 0));
  const tile = (name, value, sub = '') => `<div class="aff-sum"><small>${name}</small><b>${value}</b>${sub ? `<em>${sub}</em>` : ''}</div>`;
  const live = me.enabled; // production: commissions are paid
  return `
    <div class="aff-link">
      <small>O seu link de afiliado</small>
      <div class="aff-url"><input readonly value="${esc(me.referralUrl)}" aria-label="Link de afiliado"><button class="primary-btn" data-aff-copy="${esc(me.referralUrl)}">Copiar</button>${navigator.share ? `<button class="outline-btn" data-aff-share="${esc(me.referralUrl)}">Partilhar</button>` : ''}</div>
      <div class="aff-code">Código: <b>${esc(me.referralCode)}</b> <span class="pf-badge ${cls}">${label}</span></div>
      ${me.reason ? `<p class="muted small">${esc(me.reason)}</p>` : ''}
    </div>
    ${live ? '' : '<div class="notice">O programa ainda está em preparação: os valores abaixo são uma estimativa e as comissões só são pagas quando o programa estiver ativo.</div>'}
    <h4 class="aff-h">Resumo</h4>
    <div class="aff-sums">
      ${tile('Visitas ao link', stats.clicks)}
      ${tile('Pessoas registadas', stats.referrals)}
      ${tile('A receber', eur(earn.toReceive), 'meses fechados')}
      ${tile('Já recebido', eur(earn.paid))}
    </div>
    <h4 class="aff-h">Este mês${cur ? ` · ${esc(monthName(cur.period))}` : ''}</h4>
    ${cur ? `<div class="aff-sums">
      ${tile('Jogadores seus', cur.players)}
      ${tile('Depositado', eur(cur.deposits))}
      ${tile('Depósito perdido', eur(cur.lost))}
      ${tile('Comissão estimada', eur(cur.commission), '20% do depósito perdido')}
    </div>${Number(cur.carry) < 0 ? `<p class="muted small">Saldo negativo de meses anteriores (${eur(cur.carry)}) é descontado antes de haver comissão.</p>` : ''}
    <p class="muted small">Estimativa: o valor final é apurado no fecho do mês e aprovado pela BET62 antes de ser pago na sua carteira.</p>` : '<p class="muted small">Sem dados deste mês ainda.</p>'}
    ${earn.months.length ? `<h4 class="aff-h">Meses anteriores</h4><div class="pf-list">${earn.months.map((m) => `<div class="pf-row"><div><b>${esc(monthName(m.period))}</b><small>Depósito perdido ${eur(m.ngr)}</small></div>
      <div class="aff-month"><b>${eur(m.commission)}</b><span class="pf-badge ${m.status === 'paid' ? 'verified' : ''}">${NGR_MONTH_STATUS[m.status] || esc(m.status)}</span></div></div>`).join('')}</div>` : ''}
    <h4 class="aff-h">Pessoas que se registaram pelo seu link</h4>
    ${refs.items.length ? `<div class="pf-list">${refs.items.map((r) => `<div class="pf-row"><div><b>${esc(r.name)}</b><small>${esc(fmtDateTime(r.registeredAt))}</small></div>
      <span class="pf-badge">${REFERRAL_LABEL[r.status] || 'Registado'}</span></div>`).join('')}</div>
      ${refs.total > refs.items.length ? `<p class="muted small">A mostrar ${refs.items.length} de ${refs.total}.</p>` : ''}` : '<p class="muted small">Ainda ninguém se registou pelo seu link. Partilhe-o!</p>'}
    <details class="aff-rules"><summary>Como funciona</summary><ul>
      <li>Recebe <b>20% do dinheiro depositado que perderem</b> os jogadores que se registaram pelo seu link — não do valor apostado.</li>
      <li>Exemplo: um jogador deposita 20 €, aposta os 20 € e perde → recebe 20% de 20 € = <b>4 €</b>. Mesmo que ele vá apostando e ganhando várias vezes antes de perder, conta só o que perdeu do depósito.</li>
      <li>Dinheiro que fica na conta dele não conta; bónus, créditos e free spins perdidos também não.</li>
      <li>Um mês negativo passa para o seguinte e é descontado antes de voltar a haver comissão.</li>
      <li>No fim de cada mês a comissão é apurada, aprovada pela BET62 e paga na sua carteira.</li>
      <li>Não é permitido registar-se pelo próprio link nem criar contas duplicadas.</li>
    </ul></details>`;
}

async function loadSessions() {
  let r;
  try { r = await api('/api/me/sessions'); } catch (err) { toast('Erro', err.message, 'error'); return; }
  const box = $('#sessionsBox');
  if (!box) return;
  const others = r.sessions.filter((s) => !s.current).length;
  box.innerHTML = `<div class="pf-list">${r.sessions.map((s) => `<div class="pf-row"><div><b>${/Mobi|Android|iPhone/.test(s.device || '') ? '📱' : '💻'} ${esc(deviceName(s.device))}</b>
      <small>Início: ${esc(fmtDateTime(s.createdAt))}</small></div>${s.current ? '<span class="pf-badge verified">Este dispositivo</span>' : ''}</div>`).join('')}</div>
    ${others ? `<div class="pf-actions"><button class="danger-outline" data-action="end-sessions">Terminar as outras ${others} sessões</button></div>` : '<p class="muted small">Não há outras sessões abertas.</p>'}`;
}

function supportView() {
  const c = state.config || {};
  const rows = [
    c.supportEmail && ['✉️', 'Email de suporte', `<a href="mailto:${esc(c.supportEmail)}">${esc(c.supportEmail)}</a>`, 'Resposta até 24 horas úteis'],
    c.supportPhone && ['📞', 'Linha de apoio', `<a href="tel:${esc(c.supportPhone.replace(/\s+/g, ''))}">${esc(c.supportPhone)}</a>`, ''],
    ['🕒', 'Horário de atendimento', '24 horas, 7 dias por semana', ''],
    ['🛡️', 'Jogo responsável', 'SICAD — Linha Vida 1414', 'Apoio anónimo e confidencial'],
  ].filter(Boolean);
  return `<div class="pf-list">${rows.map(([i, l, v, s]) => `<div class="pf-row plain"><span class="pf-ico big">${i}</span><div class="grow"><small>${l}</small><b>${v}</b>${s ? `<small>${s}</small>` : ''}</div></div>`).join('')}</div>
    <div class="pf-actions"><a class="outline-btn" href="#/perfil/limites">Limites e autoexclusão</a><a class="outline-btn" href="#/perfil/privacidade">Privacidade</a></div>`;
}

/** An element of the wallet forms: the one in the open wallet window first, else the one on the page. */
const walletEl = (sel) => $(`#modal ${sel}`) || $(sel);

const DEPOSIT_PRESETS = [10, 20, 50, 100, 200];
// The deposit methods' logos; which ones are offered comes from the server (config.payMethods):
// MB WAY and Multibanco, then card, Apple Pay and Google Pay (Revolut) when it is set.
const PAY_LOGO = {
  mbway: { name: 'MB WAY', src: 'https://sandbox.eupago.pt/backoffice/files/assets/images/servicos/mbway_Logo.svg' },
  multibanco: { name: 'Multibanco', src: 'https://sandbox.eupago.pt/backoffice/files/assets/images/servicos/multibanco_Logo.svg' },
  cartao: { name: 'Cartão Visa / Mastercard', src: 'https://sandbox.eupago.pt/backoffice/files/assets/images/servicos/cartao_credito_Logo.svg' },
  applepay: { name: 'Apple Pay', src: '/img/pay/apple-pay.svg' },
  googlepay: { name: 'Google Pay', src: '/img/pay/google-pay.svg' },
};
// Each device shows only the wallet it can use: Apple Pay where Safari has it (iPhone, iPad, Mac),
// Google Pay everywhere else (Android, Chrome) — never Google Pay on an iPhone, where Google does not offer it.
const isApple = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const walletOk = (m) => {
  if (m === 'applepay') { try { return !!window.ApplePaySession?.canMakePayments?.(); } catch { return false; } }
  if (m === 'googlepay') return !isApple() && !(window.ApplePaySession && /safari/i.test(navigator.userAgent) && !/chrome|crios|android/i.test(navigator.userAgent));
  return true;
};
const payMethods = () => ((state.config || {}).payMethods || ['mbway', 'multibanco', 'cartao']).filter((m) => PAY_LOGO[m] && walletOk(m));
function depositFormHtml() {
  const c = state.config || {};
  if (c.paymentsMode === 'disabled') return '<div class="notice">Os depósitos ficam disponíveis assim que um fornecedor de pagamentos for configurado.</div>';
  return `${c.paymentsMode === 'demo' ? '<div class="notice"><strong>Modo demonstração:</strong> nenhum pagamento real é processado; o valor é creditado de imediato.</div><br>' : ''}
    ${c.paymentsMode === 'eupago' ? '<div class="notice">Pagamentos processados pela Eupago. Escolha um método de pagamento.</div><br>' : ''}
    <form data-form="deposit" class="deposit-form" data-bonus="off">
      <input type="hidden" name="promo" value="none">
      <div class="methods payment-methods" role="radiogroup" aria-label="Método de pagamento">${(() => {
        const off = new Set(c.payMethodsOff || []);
        const first = payMethods().find((m) => !off.has(m));
        // The ones available first; those switched off at the end of the row.
        return [...payMethods().filter((m) => !off.has(m)), ...payMethods().filter((m) => off.has(m))].map((m) => off.has(m)
          ? `<label class="method payment-method-logo off" aria-disabled="true" title="${PAY_LOGO[m].name}: temporariamente indisponível"><input type="radio" name="method" value="${m}" disabled><img src="${PAY_LOGO[m].src}" alt="${PAY_LOGO[m].name}"><small class="pm-off">Indisponível</small></label>`
          : `<label class="method payment-method-logo"><input type="radio" name="method" value="${m}"${m === first ? ' checked' : ''}><img src="${PAY_LOGO[m].src}" alt="${PAY_LOGO[m].name}" title="${PAY_LOGO[m].name}"></label>`).join('');
      })()}</div>
      <label class="bonus-toggle" for="bonusSwitch">
        <span class="bonus-toggle-text"><b>🎁 Deposite €20 e ativa o bónus</b><small>Deposita €20 e ganha 100 Free Spins</small></span>
        <span class="switch"><input type="checkbox" id="bonusSwitch" role="switch" aria-label="Ativar bónus de 100 Free Spins"><span class="switch-track"><span class="switch-thumb"></span></span></span>
      </label>
      <div class="amount-presets">${DEPOSIT_PRESETS.map((v) => `<button type="button" data-amount="${v}">€${v}</button>`).join('')}</div>
      <div class="form-grid">
        <div class="field"><label>Valor (€${c.minDeposit ?? 5} – €${c.maxDeposit ?? 5000})</label><input name="amount" type="number" min="${c.minDeposit ?? 5}" max="${c.maxDeposit ?? 5000}" step="0.01" value="20" required inputmode="decimal"></div>
        <div class="field mbway-only"><label>Telemóvel MB WAY</label><input name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="912 345 678" value="${esc(state.user.phone || '')}"></div>
      </div>
      <div class="card-slot hidden" id="cardSlot"></div>
      <div class="form-actions"><button class="primary-btn">Depositar</button></div>
      <div class="deposit-offer" id="depositOffer"></div>
    </form>
    <div id="depositPanel"></div>`;
}

function withdrawFormHtml() {
  const c = state.config || {};
  const min = c.minWithdraw ?? 20;
  const instant = c.instantWithdraw ?? 200;
  setTimeout(withdrawGate);
  return `<div class="pf-note warn">Mínimo €${min}. De €${min} a €${instant}: levantamento instantâneo. Acima de €${instant}: processado em 24 a 72 horas.
      Transferência bancária para uma conta em seu nome. Para levantar é necessário ter a identidade verificada e vencer uma aposta depois do último depósito.</div>
    <div id="withdrawGate"></div>
    <form data-form="withdraw"><div class="form-grid">
      <div class="field"><label>Valor (mín. €${min})</label><input name="amount" type="number" min="${min}" step="0.01" required inputmode="decimal"></div>
      <div class="field"><label>IBAN</label><input name="iban" required placeholder="PT50 0000 0000 0000 0000 0000 0" value="${esc(state.user.iban || '')}"></div>
    </div><div class="form-actions"><button class="outline-btn">Pedir levantamento</button></div></form>`;
}

function walletView() {
  setTimeout(loadWallet);
  setTimeout(depositOffer);
  // Back from a bank check (3-D Secure) that left the page: follow that deposit.
  const back = currentRoute().query.get('deposito');
  if (back) setTimeout(() => { history.replaceState(null, '', '#/perfil/carteira'); watchDeposit(back); });
  return `<div class="stat-grid"><div class="stat"><small>Saldo real (levantável)</small><strong id="walletBalance">${money(state.user.balance)}</strong></div>
      <div class="stat"><small>Saldo de bónus</small><strong>${money(state.user.bonus || 0)}</strong></div>
      <div class="stat"><small>Free bets</small><strong>${money(state.user.freebet || 0)}</strong></div></div>
    <h3>Depositar</h3>
    ${depositFormHtml()}
    <h3>Levantar</h3>
    ${withdrawFormHtml()}
    <div id="walletLists"><div class="loading">A carregar movimentos…</div></div>`;
}

/** The wallet window (the balance pill in the header): Depósito / Levantamento, in the middle of the screen. */
function openWalletModal(tab = 'deposit') {
  if (!state.user) return openAuth('login');
  const modal = $('#modal');
  modal.className = 'modal wallet-modal';
  const dep = tab === 'deposit';
  modal.innerHTML = `<div class="wm-head">
      <span class="wm-icon ${dep ? 'dep' : 'wd'}">${dep ? '+' : '↑'}</span>
      <div><strong>${dep ? 'Depósito' : 'Levantamento'}</strong><small>${dep ? payMethods().map((m) => ({ cartao: 'Cartão' })[m] || PAY_LOGO[m].name).join(' · ') : 'Transferência bancária · IBAN'}</small></div>
      <div class="wm-bal"><small>Saldo atual</small><b>${money(state.user.balance)}</b></div>
      <button class="modal-close" data-action="close-modal" aria-label="Fechar">×</button></div>
    <div class="wm-tabs"><button class="${dep ? 'active dep' : ''}" data-wallet-tab="deposit">+ DEPOSITAR</button><button class="${dep ? '' : 'active wd'}" data-wallet-tab="withdraw">↑ LEVANTAR</button></div>
    <div class="modal-body">${dep ? depositFormHtml() : withdrawFormHtml()}</div>`;
  $('#modalBackdrop').classList.remove('hidden');
  if (dep) setTimeout(depositOffer);
}

// ---------- deposits through Stripe, inside the page ----------

/**
 * The payment step, in place of the form: once the player has chosen the method, the amount and the
 * promotion and tapped Depositar, only the payment shows (one pay button), with a way back.
 */
function depositPanel(html) {
  const box = walletEl('#depositPanel');
  if (!box) return box;
  const form = box.parentElement?.querySelector('form.deposit-form');
  form?.classList.toggle('hidden', !!html);
  const back = /pay-box ok/.test(html) ? 'Fazer outro depósito' : /pay-box error/.test(html) ? 'Tentar de novo' : 'Alterar valor ou método';
  box.innerHTML = html ? `<button type="button" class="link-btn dp-back">← ${back}</button>${html}` : '';
  box.querySelector('.dp-back')?.addEventListener('click', () => { state.depositWatch = null; depositPanel(''); cardSlotSync(form); });
  if (html) (box.closest('.modal-body') || box).scrollTop = 0;
  return box;
}

function depositDone(r) {
  state.depositWatch = null;
  state.user.balance = r.balance;
  state.casinoRewards = null;
  state.casinoRewardsAt = 0;
  depositPanel(`<div class="pay-box ok"><strong>Depósito confirmado</strong><span>${money(r.amount)} creditados na sua conta.</span></div>`);
  toast('Depósito confirmado', `Novo saldo: ${money(r.balance)}`);
  updateHeader(); loadWallet(); refreshMe();
}

/** Asks for the deposit's state until it is final (or the player leaves the wallet). */
async function watchDeposit(id, { every = 5000, forMs = 10 * 60_000 } = {}) {
  state.depositWatch = id;
  const until = Date.now() + forMs;
  while (state.depositWatch === id && Date.now() < until) {
    let r;
    try { r = await api(`/api/wallet/deposit/${encodeURIComponent(id)}`); } catch { r = null; }
    if (state.depositWatch !== id) return;
    if (r?.status === 'paid') return depositDone(r);
    if (r && ['failed', 'expired', 'mismatch'].includes(r.status)) {
      state.depositWatch = null;
      depositPanel(`<div class="pay-box error"><strong>Pagamento não concluído</strong><span>${r.method === 'mbway' ? 'O pedido MB WAY foi recusado ou expirou.' : 'O pagamento não foi confirmado.'} Pode tentar de novo.</span></div>`);
      return;
    }
    if (r && !walletEl('#depositPanel')?.innerHTML.trim()) depositPanel('<div class="pay-box"><strong>A aguardar confirmação do pagamento…</strong></div>');
    await new Promise((ok) => setTimeout(ok, every));
    if (!walletEl('#depositPanel')) { state.depositWatch = null; return; }
  }
}

let stripeJs = null;
function loadStripeJs() {
  stripeJs ||= new Promise((ok, fail) => {
    if (window.Stripe) return ok(window.Stripe);
    const el = document.createElement('script');
    el.src = 'https://js.stripe.com/v3/';
    el.onload = () => ok(window.Stripe);
    el.onerror = () => { stripeJs = null; fail(new Error('Não foi possível carregar o formulário de pagamento.')); };
    document.head.append(el);
  });
  return stripeJs;
}

/**
 * The card form in our own layout: card number, expiry and CVC are our fields (each one a small
 * Stripe frame, so the card data never touches our server), plus Stripe's Link button above them.
 */
// ---------- Revolut inside our page: card form, saved cards, Apple Pay / Google Pay ----------
let revolutJs = null;
function loadRevolutJs(mode) {
  revolutJs ||= new Promise((ok, fail) => {
    if (window.RevolutCheckout) return ok(window.RevolutCheckout);
    const el = document.createElement('script');
    el.src = mode === 'prod' ? 'https://merchant.revolut.com/embed.js' : 'https://sandbox-merchant.revolut.com/embed.js';
    el.onload = () => (window.RevolutCheckout ? ok(window.RevolutCheckout) : fail(new Error('Pagamento indisponível.')));
    el.onerror = () => { revolutJs = null; fail(new Error('Não foi possível carregar o pagamento seguro.')); };
    document.head.append(el);
  });
  return revolutJs;
}
const depositBody = (d, method) => ({ amount: d.amount, method, phone: d.phone, promo: d.promo || 'none' });
const rvError = (e) => ({ 'error.declined': 'O cartão foi recusado.', 'error.insufficient-funds': 'Saldo insuficiente no cartão.', 'error.expired-card': 'O cartão expirou.',
  'error.incorrect-cvv-code': 'Código CVV errado.', 'error.3ds-failed': 'A confirmação do banco falhou.', 'error.do-not-honour': 'O banco recusou o pagamento.' })[e?.type] || e?.message || 'O pagamento não foi concluído.';

/**
 * Card in one step: choosing Cartão opens the card form right under the amount (Revolut's card
 * field needs an order, so one is made then, as a draft); the form's own Depositar button sets the
 * order to the amount and promotion chosen and pays with the saved card picked or the card typed.
 */
function cardSlotSync(form) {
  const slot = form?.querySelector('#cardSlot');
  if (!slot) return;
  const on = !!state.config?.revolut && form.method?.value === 'cartao';
  slot.classList.toggle('hidden', !on);
  if (!on) return;
  if (!form._card) return cardSlotOpen(form);
  // A new amount before the card is typed: a new order for it (after the card, the order is changed on paying).
  const c = form._card;
  const amount = Number(form.amount?.value);
  if (c.ready && !c.complete && c.amount !== amount && amount >= (state.config.minDeposit ?? 5) && amount <= (state.config.maxDeposit ?? 5000)) {
    clearTimeout(c.redo);
    c.redo = setTimeout(() => { if (form._card === c && !c.complete) cardSlotOpen(form); }, 700);
  }
}

async function cardSlotOpen(form, note = '') {
  const slot = form.querySelector('#cardSlot');
  try { form._card?.field?.destroy?.(); } catch { /* already gone */ }
  const c = (form._card = { ready: false, complete: false });
  slot.innerHTML = '<div class="pay-box card"><small class="muted">A abrir o formulário seguro do cartão…</small></div>';
  const err = (t) => { const e = slot.querySelector('#rvErr'); if (e) e.textContent = t || ''; };
  try {
    const d = formData(form);
    const [res, saved, RC] = await Promise.all([
      api('/api/wallet/deposit', { method: 'POST', body: { ...depositBody(d, 'cartao'), prepare: true } }),
      api('/api/wallet/cards').catch(() => ({ cards: [] })),
      loadRevolutJs(state.config.revolut.mode),
    ]);
    if (form._card !== c) return;
    if (!res.revolut?.token) throw new Error('Não foi possível abrir o pagamento por cartão.');
    Object.assign(c, { id: res.payment.id, token: res.revolut.token, cards: saved.cards || [], amount: Number(d.amount) });
    slot.innerHTML = `<div class="pay-box card">
      ${note ? `<div class="notice">${esc(note)}</div>` : ''}
      ${c.cards.length ? `<div class="rv-saved" role="radiogroup" aria-label="Cartão">${c.cards.map((k, i) => `<div class="rv-card-row">
          <label class="rv-pick"><input type="radio" name="rvCardPick" value="${esc(k.id)}"${i === 0 && !note ? ' checked' : ''}><span class="rv-brand">${esc(k.brand)}</span> •••• ${esc(k.last4)}${k.expiry ? ` <small>${esc(k.expiry)}</small>` : ''}</label>
          <button type="button" class="link-btn rv-forget" data-card="${esc(k.id)}" aria-label="Esquecer este cartão">Esquecer</button></div>`).join('')}
        <label class="rv-pick"><input type="radio" name="rvCardPick" value="new"${note ? ' checked' : ''}> Outro cartão</label></div>` : ''}
      <div class="rv-new">
        <div class="rv-card-field" id="rvCard"></div>
        <label class="check rv-save"><input type="checkbox" id="rvSave" checked> Guardar este cartão para os próximos depósitos</label>
      </div>
      <small class="pay-err" id="rvErr" role="alert"></small>
      <small class="muted pay-safe">🔒 Visa · Mastercard — pagamento seguro processado pela Revolut.</small></div>`;
    const pickNew = () => slot.querySelector('.rv-new').classList.toggle('hidden', !!c.cards.length && slot.querySelector('input[name="rvCardPick"]:checked')?.value !== 'new');
    slot.querySelectorAll('input[name="rvCardPick"]').forEach((r) => r.addEventListener('change', pickNew));
    pickNew();
    slot.querySelectorAll('.rv-forget').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Esquecer este cartão? Terá de o introduzir de novo no próximo depósito.')) return;
      await api(`/api/wallet/cards/${encodeURIComponent(b.dataset.card)}`, { method: 'DELETE' }).catch(() => {});
      c.cards = c.cards.filter((k) => k.id !== b.dataset.card);
      const row = b.closest('.rv-card-row');
      const wasPicked = row.querySelector('input:checked');
      row.remove();
      if (!c.cards.length) slot.querySelector('.rv-saved')?.remove();
      else if (wasPicked) slot.querySelector('input[name="rvCardPick"]').checked = true;
      pickNew();
    }));
    const inst = await RC(c.token, state.config.revolut.mode);
    c.field = inst.createCardField({
      target: slot.querySelector('#rvCard'), locale: 'pt', theme: document.documentElement.classList.contains('light') ? 'light' : 'dark',
      onStatusChange: (st) => { c.complete = !!st.completed; },
      onValidation: (errors) => err(errors?.[0]?.message || ''),
      onSuccess: () => { c.settle?.(true); form._card = null; depositPanel('<div class="pay-box"><strong>A confirmar o pagamento…</strong></div>'); watchDeposit(c.id, { every: 1500, forMs: 5 * 60_000 }); },
      onError: (e) => { c.settle?.(false); err(rvError(e)); },
    });
    c.ready = true;
  } catch (e) {
    if (form._card !== c) return;
    form._card = null;
    slot.innerHTML = `<div class="pay-box card"><small class="pay-err" role="alert">${esc(e.message)}</small><button type="button" class="ghost-btn rv-retry">Tentar de novo</button></div>`;
    slot.querySelector('.rv-retry').addEventListener('click', () => cardSlotOpen(form));
  }
}

async function cardSlotPay(form, d) {
  const c = form._card;
  if (!c?.ready) throw new Error('O formulário do cartão ainda está a abrir. Aguarde um momento.');
  const slot = form.querySelector('#cardSlot');
  const err = (t) => { const e = slot.querySelector('#rvErr'); if (e) e.textContent = t || ''; };
  const pick = c.cards.length ? slot.querySelector('input[name="rvCardPick"]:checked')?.value : 'new';
  if (!pick) throw new Error('Escolha o cartão.');
  if (pick === 'new' && !c.complete) throw new Error('Preencha os dados do cartão.');
  err('');
  // The order takes the amount and promotion chosen now (checked against the limits again).
  await api(`/api/wallet/deposit/${encodeURIComponent(c.id)}/amount`, { method: 'POST', body: depositBody(d, 'cartao') });
  if (pick !== 'new') {
    const r = await api(`/api/wallet/deposit/${encodeURIComponent(c.id)}/saved-card`, { method: 'POST', body: { cardId: pick } });
    if (r.status === 'paid') { form._card = null; return depositDone(r); }
    if (r.fallback) { form._card = null; return cardSlotOpen(form, 'O banco pediu para confirmar este pagamento: introduza o cartão.'); }
    form._card = null;
    depositPanel('<div class="pay-box"><strong>A confirmar o pagamento…</strong></div>');
    return watchDeposit(c.id, { every: 2000, forMs: 3 * 60_000 });
  }
  // Waits for Revolut's answer (3-D Secure included), so the button stays busy meanwhile.
  await new Promise((done) => {
    c.settle = (ok) => { c.settle = null; done(ok); };
    c.field.submit({ name: state.user.name, email: state.user.email, ...(slot.querySelector('#rvSave')?.checked ? { savePaymentMethodFor: 'customer' } : {}) });
  });
}

/** Apple Pay / Google Pay: the device's own button inside our panel; the order is made when it is tapped. */
async function revolutWallet(d) {
  const rv = state.config.revolut;
  const name = d.method === 'applepay' ? 'Apple Pay' : 'Google Pay';
  const box = depositPanel(`<div class="pay-box card"><div class="pay-head"><strong>${name}</strong><b>${money(Number(d.amount))}</b></div>
    <div class="rv-wallet" id="rvWallet"></div><small class="pay-err" id="rvErr" role="alert"></small>
    <small class="muted pay-safe">🔒 Pagamento seguro processado pela Revolut.</small></div>`);
  if (!box) return;
  const err = (t) => { const e = box.querySelector('#rvErr'); if (e) e.textContent = t || ''; };
  let depositId = null;
  try {
    const RC = await loadRevolutJs(rv.mode);
    const payments = await RC.payments({ publicToken: rv.publicKey, mode: rv.mode, locale: 'pt' });
    const pr = payments.paymentRequest(box.querySelector('#rvWallet'), {
      amount: Math.round(Number(d.amount) * 100), currency: 'EUR',
      preferredPaymentMethod: d.method === 'applepay' ? 'applePay' : 'googlePay',
      buttonStyle: { size: 'large', radius: 'small', action: 'pay' },
      createOrder: async () => {
        const res = await api('/api/wallet/deposit', { method: 'POST', body: depositBody(d, d.method) });
        depositId = res.payment.id;
        return { publicId: res.revolut.token };
      },
      onSuccess: () => { depositPanel('<div class="pay-box"><strong>A confirmar o pagamento…</strong></div>'); if (depositId) watchDeposit(depositId, { every: 1500, forMs: 5 * 60_000 }); },
      onError: (e) => err(rvError(e)),
    });
    const can = await pr.canMakePayment();
    if (!can) { err(`${name} não está disponível neste aparelho ou navegador. Escolha outro método.`); return; }
    await pr.render();
  } catch (e) { err(e.message); }
}

async function showCardForm(p, clientSecret, publishableKey) {
  depositPanel('<div class="pay-box"><strong>A carregar o formulário seguro…</strong></div>');
  const Stripe = await loadStripeJs();
  const stripe = Stripe(publishableKey);
  const css = getComputedStyle(document.documentElement);
  const v = (n, d) => css.getPropertyValue(n).trim() || d;
  const returnUrl = `${location.origin}/#/perfil/carteira?deposito=${encodeURIComponent(p.id)}`;
  depositPanel(`<div class="pay-box card">
    <div class="pay-head"><strong>Pagamento por cartão</strong><b>${money(p.amount)}</b></div>
    <div class="link-pay hidden" id="linkPay"><div id="linkButton"></div><div class="pay-or"><span>ou pague com cartão</span></div></div>
    <div class="field"><label for="cardNumber">Número do cartão</label><div class="stripe-field" id="cardNumber"></div></div>
    <div class="pay-row">
      <div class="field"><label for="cardExpiry">Data de validade</label><div class="stripe-field" id="cardExpiry"></div></div>
      <div class="field"><label for="cardCvc">Código CVC</label><div class="stripe-field" id="cardCvc"></div></div>
    </div>
    <small class="pay-err" id="cardErr" role="alert"></small>
    <button class="primary-btn pay-btn" id="cardPay" disabled>Depositar ${money(p.amount)}</button>
    <small class="muted pay-safe">🔒 Pagamento seguro processado pela Eupago.</small></div>`);

  const done = (status) => {
    depositPanel('<div class="pay-box"><strong>A confirmar o pagamento…</strong></div>');
    watchDeposit(p.id, { every: status === 'succeeded' ? 1500 : 5000 });
  };

  // Card fields.
  const cardEls = stripe.elements({ locale: 'pt' });
  const style = {
    base: {
      color: v('--text', '#e8eaed'), iconColor: v('--text-2', '#b0b7bf'), fontSize: '16px', fontWeight: '500',
      fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      fontSmoothing: 'antialiased', '::placeholder': { color: v('--text-4', '#676f79') },
    },
    invalid: { color: v('--down', '#e95a74'), iconColor: v('--down', '#e95a74') },
  };
  const fields = {
    cardNumber: cardEls.create('cardNumber', { style, showIcon: true, placeholder: '1234 1234 1234 1234' }),
    cardExpiry: cardEls.create('cardExpiry', { style, placeholder: 'MM/AA' }),
    cardCvc: cardEls.create('cardCvc', { style, placeholder: 'CVC' }),
  };
  const complete = {};
  const errors = {};
  const refresh = () => {
    const err = walletEl('#cardErr');
    if (err) err.textContent = Object.values(errors).find(Boolean) || '';
    const btn = walletEl('#cardPay');
    if (btn && !btn.dataset.busy) btn.disabled = !Object.keys(fields).every((k) => complete[k]);
  };
  for (const [id, el] of Object.entries(fields)) {
    el.mount(walletEl(`#${id}`));
    el.on('change', (e) => { complete[id] = e.complete; errors[id] = e.error?.message || ''; refresh(); });
  }
  walletEl('#cardPay').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true; btn.dataset.busy = '1'; btn.textContent = 'A processar…';
    const again = () => { delete btn.dataset.busy; btn.textContent = `Depositar ${money(p.amount)}`; refresh(); };
    try {
      // 3-D Secure, when the bank asks for it, opens over the page and comes back here.
      const { error, paymentIntent } = await stripe.confirmCardPayment(clientSecret, { payment_method: { card: fields.cardNumber }, return_url: returnUrl });
      if (error) { toast('Pagamento recusado', error.message || 'Verifique os dados do cartão.', 'error'); return again(); }
      done(paymentIntent?.status);
    } catch (err) {
      toast('Pagamento', err.message, 'error');
      again();
    }
  });

  // Link: Stripe's own button (shown only when Link is available for this payment).
  try {
    const linkEls = stripe.elements({ clientSecret, locale: 'pt', appearance: { theme: 'night', variables: { borderRadius: '6px' } } });
    const ece = linkEls.create('expressCheckout', {
      paymentMethods: { link: 'auto', applePay: 'never', googlePay: 'never' },
      buttonHeight: 44,
    });
    ece.on('ready', ({ availablePaymentMethods } = {}) => {
      if (availablePaymentMethods?.link) walletEl('#linkPay')?.classList.remove('hidden');
    });
    ece.on('confirm', async () => {
      const { error, paymentIntent } = await stripe.confirmPayment({ elements: linkEls, confirmParams: { return_url: returnUrl }, redirect: 'if_required' });
      if (error) return toast('Pagamento recusado', error.message || 'O pagamento com Link não foi concluído.', 'error');
      done(paymentIntent?.status);
    });
    ece.mount(walletEl('#linkButton'));
  } catch { /* no Link: the card fields alone */ }
}

async function loadWallet() {
  try {
    const w = await api('/api/wallet');
    state.user.balance = w.balance;
    updateHeader();
    const box = $('#walletLists');
    if (!box) return;
    if ($('#walletBalance')) $('#walletBalance').textContent = money(w.balance);
    box.innerHTML = `
      ${w.withdrawals.length ? `<h3>Levantamentos</h3><div class="table-wrap"><table><thead><tr><th>Data</th><th>IBAN</th><th>Estado</th><th class="num">Valor</th></tr></thead><tbody>
        ${w.withdrawals.map((x) => `<tr><td>${esc(fmtDateTime(x.createdAt))}</td><td>${esc(x.iban)}</td><td><span class="pill ${x.status}">${STATUS_LABEL[x.status]}</span></td><td class="num">${money(x.amount)}</td></tr>`).join('')}
      </tbody></table></div>` : ''}
      <h3>Movimentos</h3>
      ${w.transactions.length ? `<div class="table-wrap"><table><thead><tr><th>Data</th><th>Descrição</th><th class="num">Valor</th><th class="num">Saldo</th></tr></thead><tbody>
        ${w.transactions.map((t) => `<tr><td>${esc(fmtDateTime(t.createdAt))}</td><td>${esc(TX_LABEL[t.type] || t.type)}<br><small class="muted">${esc(t.description)}</small></td>
          <td class="num ${t.amount >= 0 ? 'green' : ''}">${t.amount >= 0 ? '+' : ''}${money(t.amount)}</td><td class="num">${money(t.balanceAfter)}</td></tr>`).join('')}
      </tbody></table></div>` : '<div class="empty">Ainda não há movimentos.</div>'}`;
  } catch (err) { toast('Erro', err.message, 'error'); }
}

// ---------- my bets: tickets (open / settled / cash out / void) ----------

const BET_TABS = [['abertas', 'Em aberto'], ['resolvidas', 'Resolvidas'], ['cashout', 'Cash Out'], ['anuladas', 'Anuladas']];
const inTab = (b, t) => (t === 'abertas' ? b.status === 'open' : t === 'cashout' ? b.status === 'cashout' : t === 'anuladas' ? b.status === 'void' : b.status === 'won' || b.status === 'lost');

function betsView() {
  if (!state.myBets) loadBets();
  return `<div id="betsList">${myBetsHtml()}</div>`;
}

/** "As minhas apostas" (the ticket button in the header). */
function myBetsPage() {
  if (!state.user) return `<div class="panel empty"><p>Inicie sessão para ver as suas apostas.</p><div class="hero-actions"><button class="primary-btn" data-action="login">Entrar</button></div></div>${footer()}`;
  if (!state.myBets) loadBets();
  return `<div class="page-title"><h1>🎟️ As minhas apostas</h1><p>Os seus bilhetes, com o placar e o relógio dos jogos a decorrer.</p></div>
    <div id="betsList">${myBetsHtml()}</div>${footer()}`;
}

function myBetsHtml() {
  const bets = state.myBets;
  if (!bets) return '<div class="loading">A carregar apostas…</div>';
  const tab = state.betsTab || 'abertas';
  const list = bets.filter((b) => inTab(b, tab));
  const empty = { abertas: 'Sem apostas em aberto.', resolvidas: 'Sem apostas resolvidas.', cashout: 'Sem apostas com cash out.', anuladas: 'Sem apostas anuladas.' }[tab];
  return `<div class="mb-tabs">${BET_TABS.map(([k, l]) => { const n = bets.filter((b) => inTab(b, k)).length;
      return `<button class="${k === tab ? 'active' : ''}" data-bets-tab="${k}">${l}${n ? `<b>${n}</b>` : ''}</button>`; }).join('')}</div>
    ${list.length ? `<div class="tickets">${list.map(ticketCard).join('')}</div>`
      : `<div class="mb-empty"><div>🎟️</div><p>${empty}</p>${tab === 'abertas' ? '<a class="outline-btn" href="#/desporto">Escolher um jogo</a>' : ''}</div>`}`;
}

async function loadBets({ quiet = false } = {}) {
  try {
    const { bets } = await api('/api/bets'); // BETBY legs come inside each ticket now
    state.myBets = bets;
    updateHeader();
    // Don't redraw while the player confirms a cash out.
    if (state.cashoutConfirm) return;
    const box = $('#betsList');
    if (box) box.innerHTML = myBetsHtml();
  } catch (err) { if (!quiet) toast('Erro', err.message, 'error'); }
}

const TICKET_BADGE = { open: ['Em aberto', 'pending'], won: ['Ganha', 'won'], lost: ['Perdida', 'lost'], void: ['Anulada', 'void'], cashout: ['Cash Out', 'cashout'] };
// What the ticket is: the player's own picks, a bet builder, or one of the ready-made bets (its colour and icon).
const TICKET_KIND = {
  single: ['Simples', '🎯', 'own'], multiple: ['Múltipla', '🔗', 'own'], builder: ['Criador de apostas', '🧩', 'builder'],
  betby: ['Mercado de jogador', '⚽', 'own'],
  combo: ['Construa o seu ganho', '🧩', 'builder'], pick: ['Melhores escolhas', '🔥', 'pick'], acca: ['Apostas vencedoras', '🏆', 'acca'],
};
const LEG_MARK = { won: '✓', lost: '✕', void: '—' };

/** Where a pick's match stands: its kick-off, the clock and score in play, or the final score. */
function legState(l, open) {
  if (open && l.eventStatus === 'live') return `<span class="bt-live"><i class="pulse-dot"></i>${esc(l.clock || 'Ao vivo')}${l.score ? ` · ${esc(l.score)}` : ''}</span>`;
  if (l.eventStatus === 'finished') return `Terminado${l.score ? ` · ${esc(l.score)}` : ''}`;
  if (l.eventStatus === 'cancelled') return 'Jogo cancelado';
  if (l.eventStatus === 'live') return `Ao vivo${l.score ? ` · ${esc(l.score)}` : ''}`;
  return esc(fmtWhen(l.startTime));
}

/** One ticket: what it is (own picks, builder, ready-made), its status, each pick with where its match stands, the money, cash out, reference. */
function ticketCard(b) {
  const [badge, cls] = TICKET_BADGE[b.status] || TICKET_BADGE.open;
  const open = b.status === 'open';
  const builder = b.type === 'builder';
  const [title, icon, tone] = TICKET_KIND[b.origin] || TICKET_KIND[b.type] || TICKET_KIND.single;
  const n = b.legs.length;
  const first = b.legs[0];
  // A builder is one match: it is named once, at the top, with where it stands on a line of its own (a
  // long name is cut short, never the clock and score).
  const sub = builder ? `${sportBadge(first.sport, 14)} ${esc(first.match)}`
    : n > 1 ? `${tone === 'own' ? '' : '🔗 Combinação · '}${n} seleções` : esc(first.competition || '');
  const done = b.legs.filter((l) => l.status !== 'open').length;
  const bar = n > 1 ? `<div class="bt-bar" title="${done} de ${n} resolvidas">${b.legs.map((l) => `<i class="${l.status}"></i>`).join('')}</div>` : '';
  const legs = b.legs.map((l) => {
    const live = open && l.eventStatus === 'live';
    return `<a class="bt-leg ${l.status}${live ? ' live' : ''}" href="#/jogo/${l.eventId}">
      <span class="bt-mark">${LEG_MARK[l.status] || ''}</span>
      <span class="bt-pick"><strong>${esc(l.label || CODE_LABEL[l.code])}</strong>
        <small>${esc(l.earlyGoals ? `Early Win · +${l.earlyGoals} golos ou vence` : l.marketName && l.market !== '1x2' ? l.marketName : 'Resultado final')}${builder ? '' : ` · ${esc(l.match)}`}</small>
        ${builder ? '' : `<small class="bt-when">${legState(l, open)}</small>`}${l.early ? '<small class="bt-early">⚡ Early Win · pago antecipadamente</small>' : ''}</span>
      <b class="bt-odd">${fmtOdds(l.odds)}</b></a>`;
  }).join('');
  const ret = open ? ['Retorno potencial', money(b.potential), '']
    : b.status === 'lost' ? ['Retorno', money(0), 'red']
      : b.status === 'void' ? ['Reembolso', money(b.payout), '']
        : b.status === 'cashout' ? ['Cash out', money(b.payout), 'gold'] : ['Ganhou', money(b.payout), 'green'];
  const profit = open ? null : (b.freebet ? b.payout : b.payout - b.stake);
  const tags = [b.pickPct ? `<span class="bt-tag boost">🔥 ${b.pickPct >= 20 ? 'Super Boost' : 'Boost'} +${b.pickPct}% incluído na odd</span>` : '', b.boostPct ? `<span class="bt-tag boost">🚀 ${b.boostPct >= 20 ? 'Super Boost' : 'Boost'} +${b.boostPct}%${b.boost ? ` · ${money(b.boost)}` : ''}</span>` : '',
    b.freebet ? '<span class="bt-tag">🎁 Free bet</span>' : '', b.bonusStake ? `<span class="bt-tag">${money(b.bonusStake)} com bónus</span>` : '',
    b.protected ? '<span class="bt-tag">🛡️ Primeira aposta protegida</span>' : ''].join('');
  return `<div class="ticket ${cls} t-${tone}">
    <div class="bt-head"><span class="bt-ic">${icon}</span>
      <div class="bt-title"><strong>${title}${n > 1 && !builder ? ` <em>${n}</em>` : ''}</strong><small>${sub}</small>${builder ? `<span class="bt-when">${legState(first, open)}</span>` : ''}</div>
      <span class="bt-status ${cls}">${badge}</span></div>
    ${bar}${tags ? `<div class="bt-tags">${tags}</div>` : ''}
    <div class="bt-legs">${legs}</div>
    <div class="bt-sum">
      <div><small>Aposta</small><b>${money(b.stake)}</b></div>
      <div><small>Odd total</small><b>${fmtOdds(b.totalOdds)}</b></div>
      <div class="ret"><small>${ret[0]}</small><b class="${ret[2]}">${ret[1]}</b></div>
    </div>
    ${profit !== null && profit !== 0 ? `<div class="bt-profit ${profit > 0 ? 'green' : 'red'}">${profit > 0 ? 'Lucro' : 'Prejuízo'} ${profit > 0 ? '+' : ''}${money(profit)}</div>` : ''}
    ${b.id ? cashoutBlock(b) : ''}
    <div class="bt-foot"><button class="tk-ref" data-copy="${esc(b.ref)}" title="Copiar referência">Ref ${esc(b.ref)}</button>
      <span>${esc(fmtDateTime(b.settledAt && !open ? b.settledAt : b.createdAt))}</span>
      ${b.id ? `<button class="tk-share" data-share-bet="${b.id}">↗ Partilhar</button>` : ''}</div>
  </div>`;
}

function cashoutBlock(b) {
  if (b.status === 'cashout') return '<div class="co-btn locked">🔒 Cash out efetuado</div>';
  if (b.status !== 'open') return '';
  const c = b.cashout;
  if (!c || c.status === 'unavailable') return `<div class="co-btn locked">🔒 Cash out indisponível${c?.reason ? ` · ${esc(c.reason)}` : ''}</div>`;
  if (c.status === 'suspended') return `<div class="co-btn locked">🔒 Cash out suspenso${c.reason ? ` · ${esc(c.reason)}` : ''}</div>`;
  if (state.cashoutConfirm === b.id) {
    return `<div class="co-confirm"><div><small>Cash out</small><b>${money(c.value)}</b></div>
      <button class="ghost-btn" data-cashout-cancel>Cancelar</button><button class="co-yes" data-cashout-do="${b.id}" data-value="${c.value}">CONFIRMAR</button></div>`;
  }
  return `<button class="co-btn" data-cashout="${b.id}">↻ Cash Out ${money(c.value)}</button>`;
}

async function doCashout(id, value) {
  try {
    const r = await api(`/api/bets/${id}/cashout`, { method: 'POST', body: { value } });
    state.cashoutConfirm = null;
    state.user = r.user;
    toast('Cash out efetuado', `${money(r.value)} creditados no saldo.`);
    updateHeader();
    state.betsTab = 'cashout';
    await loadBets();
  } catch (err) {
    state.cashoutConfirm = null;
    toast('Cash out', err.message, 'error');
    await loadBets();
  }
}

// ---------- bet slip ----------

/** Finds a selection shown anywhere (lists carry 1X2; the match page carries every market). */
function findSelection(selId) {
  const m = state.match.data;
  if (m) {
    for (const mk of m.markets || []) {
      const sel = mk.selections.find((s) => s.id === selId);
      if (sel) return { ev: m, sel: { ...sel, marketName: mk.name } };
    }
  }
  for (const ev of state.events) {
    const sel = ev.selections.find((s) => s.id === selId);
    if (sel) return { ev, sel: { ...sel, marketName: 'Resultado final' } };
  }
  return null;
}

function toggleSelection(selId, early = false) {
  const found = findSelection(selId);
  if (!found) return;
  const { ev, sel } = found;
  const earlyOdds = early ? ev.earlyOdds?.[sel.code] : null;
  if (early && !earlyOdds) return;
  state.builder = null; // a pick of its own replaces a bet builder
  const idx = state.slip.findIndex((s) => s.selectionId === selId && !!s.early === early);
  if (idx >= 0) {
    state.slip.splice(idx, 1);
  } else {
    // One pick per event: choosing another outcome replaces the previous one.
    state.slip = state.slip.filter((s) => s.eventId !== ev.id);
    const goals = state.config?.earlyPayout?.goals || 2;
    state.slip.push({
      selectionId: sel.id, eventId: ev.id, market: sel.market || '1x2', marketName: early ? `Early Win · +${goals} golos ou vence` : sel.marketName, code: sel.code, sport: ev.sport,
      ...(early ? { early: true } : {}),
      label: early ? tname(ev, sel.code === '1' ? 'home' : 'away') : sel.label, odds: early ? earlyOdds : sel.odds, match: ev.outright ? ev.home : `${tname(ev, 'home')} vs ${tname(ev, 'away')}`, competition: ev.competition,
    });
  }
  autoMode();
  saveSlip();
  syncSelectedButtons();
  renderSlip();
}

/** Until the user picks a tab, 2+ picks default to a multiple and fewer to singles. */
function autoMode() {
  let touched = false;
  try { touched = !!localStorage.getItem('classicbet_mode_touched'); } catch { /* ignore */ }
  if (!touched) state.mode = state.slip.length >= 2 ? 'multiple' : 'single';
}

function syncSelectedButtons() {
  $$('.odd-btn[data-sel]').forEach((b) => b.classList.toggle('selected', inSlip(Number(b.dataset.sel), !!b.dataset.early)));
}

/** Refreshes slip entries against the latest event data (price moves, closed markets). */
function reconcileSlip() {
  for (const item of state.slip) {
    if (item.betby) { item.closed = false; continue; } // confirmed server-side at placement
    const found = findSelection(item.selectionId);
    const ev = found?.ev || state.events.find((e) => e.id === item.eventId);
    const sel = found?.sel;
    // Other markets are only known while their match page is open; otherwise the server checks them.
    if (!sel && ev && (item.market || '1x2') !== '1x2') {
      item.closed = !isOpen(ev);
      continue;
    }
    // An Early Win pick: at Early Win's price, while the game still offers it.
    const price = item.early ? found?.ev?.earlyOdds?.[item.code] : sel?.odds;
    item.closed = !ev || !sel || !sel.active || !isOpen(ev) || !price;
    // A odd atualiza-se sozinha (sem botão "aceitar"); só bloqueamos quando a seleção fica indisponível.
    if (sel && !item.closed) item.odds = price;
    item.newOdds = undefined;
  }
}

// ---------- free bets in the slip ----------

/** The player's free bets that can be used now (the server re-checks everything when the bet is placed). */
const usableFreebets = () => (state.promos?.freebets || []).filter((f) => f.status === 'active' && Date.parse(f.expiresAt) > Date.now())
  .sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt));
/** The free bet chosen in the slip, when the slip is one bet (a multiple, a builder or a single pick). */
function chosenFreebet() {
  if (!state.freebetId || !state.user) return null;
  const oneBet = state.builder || state.mode === 'multiple' || state.slip.length === 1;
  return oneBet ? usableFreebets().find((f) => f.id === state.freebetId) || null : null;
}
/** Shows the free-bet picker; a chosen free bet fixes the stake (its own amount). */
function freebetUi() {
  const list = usableFreebets();
  const oneBet = state.builder || state.mode === 'multiple' || state.slip.length === 1;
  const show = !!state.user && list.length > 0 && oneBet;
  $('#freebetPick').classList.toggle('hidden', !show);
  const fb = chosenFreebet();
  // The switch: left real money, right the free bet (the one that expires first).
  const sw = $('#fbSwitch');
  sw.classList.toggle('on', !!fb);
  sw.setAttribute('aria-checked', fb ? 'true' : 'false');
  const next = fb || list[0];
  $('#fbInfo').textContent = !show ? '' : fb
    ? `Freebet de ${money(fb.amount)} · válida até ${new Date(fb.expiresAt).toLocaleDateString('pt-PT')}${fb.minOdds > 1 ? ` · odd mín. ${fmtOdds(fb.minOdds)}` : ''}. Só os ganhos são pagos.`
    : list.length > 1 ? `Tem ${list.length} freebets disponíveis. Deslize para usar.` : `Tem uma freebet de ${money(next.amount)} disponível. Deslize para usar.`;
  $('#stake').disabled = !!fb;
  $$('.quick-stakes button').forEach((b) => { b.disabled = !!fb; });
  if (fb) $('#stake').value = fb.amount;
}

function slipTotals() {
  const fb = chosenFreebet();
  const stake = fb ? fb.amount : Number(String($('#stake').value).replace(',', '.')) || 0;
  const items = state.slip;
  // A free bet pays only the winnings (its stake is not returned).
  const net = (p) => (fb ? Math.max(0, p - stake) : p);
  if (state.builder) {
    const odds = builderTotal(state.builder);
    return { stake, total: stake, odds, potential: net(Math.min(stake * odds, state.config?.maxPayout ?? Infinity)), freebet: fb };
  }
  if (state.mode === 'multiple') {
    const odds = items.reduce((a, s) => a * s.odds, 1);
    const base = Math.min(stake * odds, state.config?.maxPayout ?? Infinity);
    // Multiple boost (not with a free bet): its % of the winnings, paid on top.
    const boost = fb ? null : multipleBoost(items);
    const extra = boost?.pct ? Math.min(Math.floor((base - stake) * boost.pct) / 100, boost.max) : 0;
    return { stake, total: stake, odds, potential: net(base) + extra, freebet: fb, boost, boostAmount: extra };
  }
  if (fb && items.length === 1) return { stake, total: stake, odds: null, potential: net(Math.min(stake * items[0].odds, state.config?.maxPayout ?? Infinity)), freebet: fb };
  const potential = items.reduce((a, s) => a + Math.min(stake * s.odds, state.config?.maxPayout ?? Infinity), 0);
  // One pick: the boost box already shows how many more make a boosted multiple.
  return { stake, total: stake * items.length, odds: null, potential, boost: items.length === 1 && !fb ? multipleBoost(items) : null, boostAmount: 0 };
}

/**
 * The multiple boost for these picks: { pct, count, next: { n, pct, more } | null, minOdds, max }, or
 * null while the campaign is off. Only picks priced at minOdds or more count.
 */
function multipleBoost(items) {
  const c = state.config?.accaBoost;
  if (!c?.tiers?.length) return null;
  const count = items.filter((s) => s.odds >= c.minOdds).length;
  let pct = 0;
  for (const [n, p] of c.tiers) if (count >= n) pct = p;
  const nxt = c.tiers.find(([n]) => n > count);
  return { pct, count, minOdds: c.minOdds, max: c.maxBoost, next: nxt ? { n: nxt[0], pct: nxt[1], more: nxt[0] - count } : null };
}

/**
 * The boost box of the slip: "add N more events for X%", a line filling up with the picks (the
 * picks each step needs above it, its % below) and the boost of this multiple.
 */
function renderBoost(t) {
  const el = $('#slipBoost');
  const b = !state.builder && (state.mode === 'multiple' || state.slip.length === 1) ? t.boost : null;
  el.classList.toggle('hidden', !b);
  if (!b) return;
  const tiers = state.config.accaBoost.tiers;
  const head = b.next
    ? `Adicione mais ${b.next.more} ${b.next.more === 1 ? 'evento' : 'eventos'} para um bónus de ganho de ${b.next.pct}%`
    : `Bónus máximo de ${b.pct}% atingido 🔥`;
  el.innerHTML = `<div class="boost-head">🚀 ${esc(head)}</div>
    <div class="boost-scale">${tiers.map(([n]) => `<span class="${b.count >= n ? 'on' : ''}">${n}</span>`).join('')}</div>
    <div class="boost-line"><i></i></div>
    <div class="boost-scale pct">${tiers.map(([n, p]) => `<span class="${b.count >= n ? 'on' : ''}">${p}%</span>`).join('')}</div>
    <div class="boost-foot"><span>🚀 Boost de múltipla</span><b><span class="boost-pct">${b.pct}%</span> = ${money(t.boostAmount || 0)}</b></div>`;
  // The line reaches each step's mark as its picks are added (the CSP refuses style="", the CSSOM is fine).
  const last = tiers.length - 1;
  const at = (i) => (last ? i / last : 1);
  let fill = 0;
  if (b.count >= tiers[last][0]) fill = 1;
  else if (b.count < tiers[0][0]) fill = (b.count / tiers[0][0]) * 0.04;
  else {
    const i = tiers.findIndex(([n], k) => b.count >= n && b.count < tiers[k + 1][0]);
    fill = at(i) + ((b.count - tiers[i][0]) / (tiers[i + 1][0] - tiers[i][0])) * (at(i + 1) - at(i));
  }
  $('.boost-line i', el).style.width = `${Math.max(fill, b.count ? 0.03 : 0) * 100}%`;
}

/** The empty slip's space put to use: the campaigns running now (up to three), each a link to Promoções. */
let slipPromosAsked = false;
function slipPromos() {
  if (!state.campaigns) { if (!slipPromosAsked) { slipPromosAsked = true; loadPromos(); } return ''; }
  const open = state.campaigns.filter((c) => c.open && campaignInfo(c)).slice(0, 3);
  if (!open.length) return '';
  return `<div class="slip-promos"><div class="slip-promos-head">Promoções ativas</div>${open.map((c) => {
    const [eyebrow, title] = campaignInfo(c);
    return `<a class="slip-promo promo-card t-${esc(c.id)}" href="#/promocoes"><span class="pc-bubble" aria-hidden="true">${PROMO_ICON[c.id] || ''}</span>
      <span class="sp-text"><small class="pc-eyebrow">${eyebrow}</small><b>${esc(title)}</b></span><i aria-hidden="true">›</i></a>`;
  }).join('')}<a class="slip-promos-all" href="#/promocoes">Ver todas as promoções</a></div>`;
}

function renderBuilderSlip() {
  $('#slipBoost').classList.add('hidden');
  const b = state.builder;
  const n = b.legs.length;
  $('#betCount').textContent = 'Criador de apostas';
  $('#slipFabCount').textContent = n;
  $('#slipFab').classList.toggle('hidden', false);
  $$('.bet-tabs button').forEach((x) => x.classList.remove('active'));
  const bev = state.events.find((e) => e.id === b.eventId);
  if (bev && isOpen(bev)) b.closed = false; // evento reabriu → volta a permitir apostar
  const closed = b.closed || (bev ? !isOpen(bev) : false);
  $('#betItems').innerHTML = `<div class="bet-item${closed ? ' closed' : ''}">
      ${b.boost ? `<div class="pick-ribbon in-slip${b.boost.pct >= 20 ? ' super' : ''}">${ICON_ROCKET}${b.boost.pct}% ${b.boost.pct >= 20 ? 'SUPER BOOST' : 'BOOST'}</div>` : ''}
      <div class="bet-item-top"><span>${esc(b.competition)} · ${b.boost ? 'Melhor escolha' : 'Criador de apostas'}</span><span><span class="odd">${fmtOdds(builderTotal(b))}</span><button class="remove-bet" data-remove-builder aria-label="Remover">×</button></span></div>
      <strong>${esc(b.match)}</strong>
      ${b.legs.map((l) => `<div class="selection">${esc(l.label)} <small class="muted">· ${esc(l.marketName)}</small></div>`).join('')}
      ${closed ? '<div class="note red">Indisponível de momento — aguarde ou remova.</div>' : ''}
    </div>`;
  $('#betFooter').classList.remove('hidden');
  freebetUi();
  const t = slipTotals();
  $('#oddsLabel').textContent = 'Cotação do criador';
  $('#totalOdds').textContent = fmtOdds(t.odds);
  $('#stakeLabel').textContent = 'Valor da aposta';
  $('#totalStake').textContent = money(t.total);
  $('#potential').textContent = money(t.potential);
  $('#slipError').classList.add('hidden');
  const btn = $('#placeBet');
  btn.disabled = closed;
  btn.textContent = closed ? 'INDISPONÍVEL' : state.user ? 'APOSTAR AGORA' : 'ENTRAR PARA APOSTAR';
  btn.dataset.state = 'place';
}

/** The early payout note of the slip: a pre-match football 1X2 pick on a team is paid once it leads by N goals. */
function renderEarlyPayout() {
  const el = $('#slipEarly');
  if (!el) return;
  const c = state.config?.earlyPayout;
  const ok = c && !state.builder && state.slip.some((s) => s.early);
  el.classList.toggle('hidden', !ok);
  if (ok) el.innerHTML = `⚡ <b>Early Win</b> · +${esc(String(c.goals))} golos de vantagem = pagamento imediato`;
}

function renderSlip() {
  if (state.builder) return renderBuilderSlip();
  reconcileSlip();
  const n = state.slip.length;
  $('#betCount').textContent = `${n} ${n === 1 ? 'seleção' : 'seleções'}`;
  $('#slipFabCount').textContent = n;
  $('#slipFab').classList.toggle('hidden', n === 0);
  $$('.bet-tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === state.mode));
  $('#betItems').innerHTML = n
    ? state.slip.map((s) => `<div class="bet-item${s.closed ? ' closed' : ''}">
        <div class="bet-item-top"><span>${esc(s.competition)}</span><span><span class="odd">${fmtOdds(s.odds)}</span><button class="remove-bet" data-remove="${esc(itemKey(s))}" aria-label="Remover">×</button></span></div>
        <strong>${esc(s.match)}</strong><div class="selection">${esc(s.label || CODE_LABEL[s.code])}${s.marketName && (s.market !== '1x2' || s.early) ? ` <small class="muted">· ${esc(s.marketName)}</small>` : ''}</div>
        ${s.closed ? '<div class="note red">Indisponível de momento — remova ou aguarde.</div>' : ''}
      </div>`).join('')
    : `<div class="empty-bet"><div>🎟️</div><strong>O seu boletim está vazio</strong><span>Selecione uma odd para começar a sua aposta.</span></div>${slipPromos()}`;
  $('#betFooter').classList.toggle('hidden', n === 0);
  if (!n) return;

  freebetUi();
  const t = slipTotals();
  $('#oddsLabel').textContent = state.mode === 'multiple' ? 'Cotação total' : 'Apostas simples';
  $('#totalOdds').textContent = state.mode === 'multiple' ? fmtOdds(t.odds) : `${n} × ${money(t.stake)}`;
  $('#stakeLabel').textContent = state.mode === 'multiple' ? 'Valor da aposta' : 'Valor por aposta';
  $('#totalStake').textContent = money(t.total);
  $('#potential').textContent = money(t.potential);
  renderBoost(t);
  renderEarlyPayout();

  const closed = state.slip.some((s) => s.closed);
  const btn = $('#placeBet');
  let error = '';
  if (state.mode === 'multiple' && n < 2) error = 'Uma múltipla precisa de pelo menos 2 seleções.';
  // Seleção indisponível não é "erro" vermelho: o próprio botão fica "INDISPONÍVEL".
  $('#slipError').textContent = error;
  $('#slipError').classList.toggle('hidden', !error);
  btn.disabled = !!error || closed;
  btn.textContent = closed ? 'INDISPONÍVEL' : state.user ? 'APOSTAR AGORA' : 'ENTRAR PARA APOSTAR';
  btn.dataset.state = 'place';
}

async function placeBet(retry = 0) {
  const btn = $('#placeBet');
  if (!state.user) return openAuth('login');
  // Seleção indisponível (lance crítico / mercado fechado): não aposta, o botão já mostra "INDISPONÍVEL".
  if (state.slip.some((s) => s.closed) || state.builder?.closed) { renderSlip(); return; }
  const { stake, freebet } = slipTotals();
  btn.disabled = true;
  btn.textContent = 'A PROCESSAR…';
  try {
    const b = state.builder;
    const res = await api('/api/bets', {
      method: 'POST',
      body: b
        ? { mode: 'builder', stake, freebetId: freebet?.id, pickKey: b.boost?.key, origin: b.combo && b.combo === legKey(b.legs) ? 'combo' : undefined, selections: b.legs.map((l) => (l.betby ? { betby: l.betby, odds: l.odds } : { selectionId: l.selectionId, odds: l.odds })) }
        : { mode: state.mode, stake, freebetId: freebet?.id, origin: slipOrigin(), selections: state.slip.map((s) => (s.betby ? { betby: s.betby, odds: s.odds } : { selectionId: s.selectionId, odds: s.odds, ...(s.early ? { early: true } : {}) })) },
    });
    if (res.user) state.user = res.user; else state.user.balance = res.balance;
    if (freebet) { state.freebetId = null; loadPromos(); }
    loadBets({ quiet: true });
    state.slip = [];
    state.builder = null;
    saveSlip();
    toast('Aposta registada', `${res.betIds.length > 1 ? `${res.betIds.length} apostas` : `Aposta #${res.betIds[0]}`} · saldo ${money(res.balance)}`);
    updateHeader();
    syncSelectedButtons();
    if (currentRoute().page === 'jogo') render({ keepScroll: true });
    setSlipOpen(false);
  } catch (err) {
    if (err.data?.closed) {
      // Mercado fechado / lance crítico → marca indisponível (botão "INDISPONÍVEL"), não aposta.
      for (const id of err.data.closed) {
        const item = state.slip.find((s) => s.selectionId === id) || state.builder?.legs.find((l) => l.selectionId === id);
        if (item) item.closed = true;
      }
      if (state.builder && err.data.closed.length) state.builder.closed = true;
      saveSlip();
      await refreshEvents({ full: true });
      toast('Indisponível', 'Uma seleção ficou indisponível neste momento.', 'error');
    } else if (err.data?.changes) {
      // Odds mudaram entre o clique e o servidor → aceita automaticamente e reenvia uma vez.
      for (const c of err.data.changes) {
        const item = state.slip.find((s) => s.selectionId === c.selectionId) || state.builder?.legs.find((l) => l.selectionId === c.selectionId);
        if (item) item.odds = c.odds;
      }
      saveSlip();
      await refreshEvents({ full: true });
      if (retry < 1) { renderSlip(); return placeBet(retry + 1); }
      toast('Odds atualizadas', 'As odds mudaram; toque novamente para confirmar.', 'error');
    } else if (err.status === 401) {
      openAuth('login');
    } else {
      toast('Aposta não registada', err.message, 'error');
    }
  } finally {
    renderSlip();
  }
}

// ---------- header / routing ----------

function updateHeader() {
  const u = state.user;
  $('#loginBtn').classList.toggle('hidden', !!u);
  $('#registerBtn').classList.toggle('hidden', !!u);
  $('#balanceBtn').classList.toggle('hidden', !u);
  $('#myBetsBtn').classList.toggle('hidden', !u);
  if (!u) { $('#freebetPill').classList.add('hidden'); state.myBets = null; }
  $('#profileBtn').classList.toggle('hidden', !u);
  if (u) {
    // Playing free spins: the header shows how many are left ("5 Free Spins"), never a balance.
    const fsg = state.casinoSession;
    $('#headerBalance').textContent = fsg?.fs && !fsg.fsEnded && fsg.fsLeft !== null ? fsCount(fsg.fsLeft) : money(u.balance);
    // Open tickets on the ticket button.
    const open = (state.myBets || []).filter((b) => b.status === 'open').length;
    $('#myBetsCount').textContent = open || '';
    $('#myBetsCount').classList.toggle('hidden', !open);
    // Free bets beside the balance (shown only, not a button): "5,00 F".
    const fb = Number(u.freebet) || 0;
    $('#freebetPill').classList.toggle('hidden', !fb);
    $('#headerFreebet').textContent = `${fb.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} F`;
    // The player's emblem (the one on the profile page); the initials only if there is none.
    const pb = $('#profileBtn');
    pb.classList.toggle('emblem', !!u.avatar);
    pb.innerHTML = u.avatar ? `<img src="/media/avatar-${esc(u.avatar)}.webp" alt="" width="38" height="38">` : esc(initials(u.name));
  }
}

// "England. Premier League" → "Premier League" under the England heading.
// "WTA. Beijing" → "WTA Beijing" (the tour is part of the name).
const leagueShort = (name) => String(name).replace(/^(ATP|WTA)\.\s+/, '$1 ').replace(/^[^.]+\.\s+(?=\S)/, '');

/** A sport's countries and leagues in the sidebar (opened by clicking the sport). */
function sideTree(sport) {
  const tree = state.leagueTree?.[sport];
  if (!tree || !state.sideOpen[sport]) return '';
  const { page, sub, rest } = currentRoute();
  const current = page === 'desporto' && sub === 'liga' ? decodeURIComponent(rest) : null;
  // Tennis tours (ATP, WTA, Challengers) keep the server's order, ahead of the countries.
  const sorted = [...tree.filter((c) => c.tour), ...tree.filter((c) => !c.tour).sort((a, b) => countryLabel(a.country).localeCompare(countryLabel(b.country), 'pt'))];
  return `<div class="side-tree">${sorted.map(({ country, leagues }) => {
    const total = leagues.reduce((n, l) => n + l.count, 0);
    const open = state.sideOpen[`${sport}|${country}`] || leagues.some((l) => l.name === current);
    return `<button class="side-country${open ? ' open' : ''}${total ? '' : ' none'}" data-side-country="${esc(`${sport}|${country}`)}">
        <i class="caret">${open ? '▾' : '▸'}</i>${countryFlag(country)}${esc(countryLabel(country))}<b>${total || ''}</b></button>
      ${open ? leagues.map((l) => `<a class="side-league${l.name === current ? ' active' : ''}${l.count ? '' : ' none'}" href="#/desporto/liga/${encodeURIComponent(l.name)}">
        ${l.flag ? `<img class="side-flag small" src="https://flagcdn.com/w40/${esc(l.flag)}.png" alt="" loading="lazy">` : ''}${esc(l.label || leagueShort(l.name))}<b>${l.count || ''}</b></a>`).join('') : ''}`;
  }).join('')}</div>`;
}

function sideSearchResults(query) {
  const key = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const q = key(query);
  const countries = Object.entries(state.leagueTree || {}).flatMap(([sport, tree]) => tree
    .filter((entry) => key(`${countryLabel(entry.country)} ${sport} ${SPORT_META[sport]?.name}`).includes(q))
    .map((entry) => ({ sport, ...entry }))).slice(0, 8);
  const leagues = Object.entries(state.leagueTree || {}).flatMap(([sport, tree]) => tree.flatMap((entry) =>
    entry.leagues.filter((league) => key(`${league.label || leagueShort(league.name)} ${league.name} ${countryLabel(entry.country)} ${sport}`).includes(q))
      .map((league) => ({ sport, country: entry.country, ...league })))).slice(0, 12);
  const events = state.events.filter((event) => key(`${event.home} ${event.away} ${event.competition} ${SPORT_META[event.sport]?.name || event.sport}`).includes(q)).slice(0, 12);
  if (!countries.length && !leagues.length && !events.length) return '<p class="side-search-empty">Nenhum jogo, liga ou país encontrado.</p>';
  return `<div class="side-search-group">${countries.map((entry) => `<button class="side-search-country" data-side-search-country="${esc(`${entry.sport}|${entry.country}`)}">${sportBadge(entry.sport, 16)} ${esc(countryLabel(entry.country))}<span>${esc(SPORT_META[entry.sport]?.name || entry.sport)}</span></button>`).join('')}</div>
    <div class="side-search-group">${leagues.map((entry) => `<a href="#/desporto/liga/${encodeURIComponent(entry.name)}" class="side-search-league">${sportBadge(entry.sport, 16)} ${esc(entry.label || leagueShort(entry.name))}<span>${esc(countryLabel(entry.country))}</span></a>`).join('')}</div>
    <div class="side-search-group">${events.map((event) => `<a href="#/jogo/${event.id}" class="side-search-event">${sportBadge(event.sport, 16)} <b>${esc(event.home)} – ${esc(event.away)}</b><span>${esc(leagueShort(event.competition))}</span></a>`).join('')}</div>`;
}

function renderSidebar() {
  renderSideInvite();
  const counts = {};
  for (const e of state.events) counts[e.sport] = (counts[e.sport] || 0) + 1;
  const query = state.sportsSideQuery.trim();
  const links = $('#sportLinks');
  const results = $('#sportSearchResults');
  if (links) links.classList.toggle('hidden', !!query);
  if (results) results.innerHTML = query ? sideSearchResults(query) : '';
  $('#sportLinks').innerHTML = Object.entries(SPORT_META)
    .map(([k, v]) => {
      const tree = !!state.leagueTree?.[k];
      return `<a class="side-link" href="#/desporto" data-sport-link="${k}"${tree ? ` data-side-open="${k}"` : ''}><span>${sportBadge(k, 20)}</span> ${v.name} <b>${counts[k] || ''}</b>${tree ? `<i class="caret">${state.sideOpen[k] ? '▾' : '▸'}</i>` : ''}</a>${sideTree(k)}`;
    }).join('');
  const live = state.events.filter((e) => e.status === 'live').length;
  $('#liveCount').textContent = live || '';
}

/**
 * Sets `root` to `html` but keeps the element #keepId (and its ancestors) in place: everything
 * around it is replaced, it and its children stay untouched. Falls back to innerHTML when the new
 * page has no such element.
 */
/**
 * Brings `root` to the given HTML changing only what differs: a refresh (odds, clock, score) touches
 * just those nodes, so badges, casino pictures and buttons stay as they are instead of being built
 * again (which made every picture blink). Children are matched in order, or by a key (id, link,
 * data-key…) when a list gains or loses a row, so the rows below keep their pictures too.
 */
const nodeKey = (n) => (n.nodeType === 1 ? n.id || n.getAttribute('data-key') || n.getAttribute('data-event-id') || n.getAttribute('data-game-id')
  || n.getAttribute('data-hscroll') || (n.tagName === 'A' ? n.getAttribute('href') : null) || null : null);
function morphNode(cur, next) {
  if (cur.nodeType !== 1) { if (cur.nodeValue !== next.nodeValue) cur.nodeValue = next.nodeValue; return; }
  for (const a of [...cur.attributes]) if (!next.hasAttribute(a.name)) cur.removeAttribute(a.name);
  for (const a of [...next.attributes]) if (cur.getAttribute(a.name) !== a.value) cur.setAttribute(a.name, a.value);
  if (cur.tagName === 'IFRAME' || cur.tagName === 'VIDEO' || cur.tagName === 'CANVAS') return;
  // A live mount point (the mini-field, filled by JS after the render): keep its children untouched, or a
  // refresh would wipe the widget and the iframe/canvas inside would reload — the blinking mini-field bug.
  if (cur.hasAttribute('data-keep')) return;
  morphChildren(cur, next);
}
function morphChildren(parent, nextParent) {
  const next = [...nextParent.childNodes];
  const keyed = new Map();
  for (const c of parent.childNodes) { const k = nodeKey(c); if (k && !keyed.has(`${c.tagName}|${k}`)) keyed.set(`${c.tagName}|${k}`, c); }
  const placed = new Set();
  next.forEach((n, i) => {
    let cur = parent.childNodes[i] || null;
    const k = nodeKey(n);
    const match = k ? keyed.get(`${n.tagName}|${k}`) : null;
    if (match && match !== cur && !placed.has(match)) { parent.insertBefore(match, cur); cur = match; }
    const same = cur && !placed.has(cur) && cur.nodeType === n.nodeType
      && (n.nodeType !== 1 || (cur.tagName === n.tagName && nodeKey(cur) === k));
    if (same) morphNode(cur, n);
    else { parent.insertBefore(n, cur); cur = n; }
    placed.add(cur);
  });
  while (parent.childNodes.length > next.length) parent.lastChild.remove();
}
function morph(root, html) {
  const fresh = document.createElement('template');
  fresh.innerHTML = html;
  morphChildren(root, fresh.content);
}

function currentRoute() {
  const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const [page = '', sub = '', ...rest] = path.split('/');
  return { page: page || 'home', sub, rest: rest.join('/'), query: new URLSearchParams(query) };
}

function render({ keepScroll = false } = {}) {
  const { page, sub, rest } = currentRoute();
  if (page === 'bilhete') { openSharedTicket(sub); return; }
  const pages = {
    b: () => sharedBetPage(sub),
    home: homePage, desporto: () => sportsPage(sub, rest), 'ao-vivo': livePage, casino: () => (sub === 'jogo' && rest ? casinoGamePage(Number(rest)) : sub === 'colecao' && rest ? casinoCollectionPage(Number(rest)) : casinoPage()),
    promocoes: promosPage, bonus: vipPage, classificacao: () => boardPage(sub), perfil: () => accountPage(sub), jogo: () => matchPage(sub), apostas: myBetsPage,
  };
  if (page !== 'jogo') leaveMatch();
  const immersive = page === 'casino' && sub === 'jogar';
  // Leaving a game brings its balance back; while one is open the header follows the casino balance.
  if (!immersive) {
    state.casinoSession = null;
    clearInterval(state.casinoTimer);
    state.casinoTimer = null;
    if (state.user?.casinoActive) closeCasino();
  } else if (!state.casinoTimer) {
    // The balance follows each spin (every 2 s); in a background tab every 30 s, which also tells the
    // server the game is still open (otherwise it brings the balance back after 3 minutes).
    let tick = 0;
    state.casinoTimer = setInterval(() => {
      tick += 1;
      if (state.casinoSession?.url && (!document.hidden || tick % 15 === 0)) refreshCasinoBalance();
    }, 2_000);
  }
  document.body.classList.toggle('immersive', immersive);
  // The casino has no sports menu nor bet slip: its pages take the whole width.
  document.body.classList.toggle('casino-mode', page === 'casino' && !immersive);
  document.body.classList.toggle('on-promos', page === 'promocoes');
  if (page !== 'casino') toggleCasinoSearch(false);
  // Carousels (and the casino row) keep their position when the page refreshes itself (odds, live
  // scores): only the person scrolling moves them, never the refresh.
  const carScroll = keepScroll ? $$('#content [data-hscroll]').map((t) => [t.dataset.hscroll, t.scrollLeft]) : [];
  const html = immersive ? casinoPlayPage() : (pages[page] || homePage)();
  // A refresh of the same page changes only what moved (odds, score, clock): badges, pictures and the
  // live mini-field (marked data-keep, so morph leaves its iframe/canvas alone) stay as they are instead
  // of being rebuilt — which made the sport icon and the mini-field blink on every match-page refresh.
  // The match page always refreshes in place (it polls every few seconds); a new page is built whole.
  if ($('#content').dataset.page === page && (keepScroll || page === 'jogo')) morph($('#content'), html);
  else $('#content').innerHTML = html;
  $('#content').dataset.page = page;
  for (const [key, left] of carScroll) { const t = $(`#content [data-hscroll="${key}"]`); if (t) t.scrollLeft = left; }
  if (page === 'jogo') afterMatchRender();
  if (immersive) { mountCasinoFrame(); placeSkins(); }
  applyBannerStyles();
  applyScorerKits();
  watchCasinoMore();
  watchCasinoRowsMore();
  watchSportsMore();
  $$('[data-route]').forEach((a) => a.classList.toggle('active', a.dataset.route === page));
  if (!keepScroll) window.scrollTo({ top: 0 });
  showMaintenance(page);
  // Assistente de ajuda (o robô): só aparece na página de Perfil, não na home/ao-vivo/desporto.
  const hw = $('#helpWidget');
  if (hw) { const onProfile = page === 'perfil'; hw.classList.toggle('hidden', !onProfile); if (!onProfile) helpToggle(false); }
}

// Maintenance (switched in the admin): a full screen over the site, or over sports only (the casino,
// my bets and the account stay open, reached from the screen's buttons). Admins see the site with a
// strip saying the screen is on.
const MAINT_SPORTS = new Set(['home', 'desporto', 'ao-vivo', 'jogo', 'b']);
function showMaintenance(page) {
  const m = state.config?.maintenance;
  $('#maintenance')?.remove();
  $('#maintStrip')?.remove();
  document.body.classList.remove('maint-on');
  if (!m) return;
  if (state.user?.role === 'admin') {
    document.body.insertAdjacentHTML('beforeend', `<div id="maintStrip" class="maint-strip">🛠️ Manutenção ativa (${m.scope === 'all' ? 'site todo' : 'desporto'}): os jogadores veem o ecrã de manutenção. <a href="/admin#feed">Desligar no admin</a></div>`);
    return;
  }
  if (m.scope !== 'all' && !MAINT_SPORTS.has(page)) return;
  document.body.classList.add('maint-on');
  const links = m.scope === 'all' ? '' : `<div class="maint-links"><a class="primary-btn" href="#/casino">Ir para o Casino</a>
    ${state.user ? '<a class="ghost-btn" href="#/apostas">As minhas apostas</a>' : ''}</div>`;
  document.body.insertAdjacentHTML('beforeend', `<div id="maintenance" class="maint" role="alertdialog" aria-live="polite">
    <div class="maint-box"><span class="brand-word">BET<span>62</span></span>
      <div class="maint-icon" aria-hidden="true">🛠️</div>
      <h1>Estamos em manutenção</h1>
      <p class="maint-soon">Brevemente disponível.</p>
      ${m.message ? `<p class="maint-msg">${esc(m.message)}</p>` : ''}
      ${m.scope === 'all' ? '' : '<p class="maint-note">As apostas desportivas estão em pausa. As suas apostas em aberto continuam guardadas.</p>'}
      ${links}</div></div>`);
}

/** The phone menu: opened and closed by its button (or a swipe), never by a page refresh. */
function setSideMenu(open) {
  $('#leftSidebar').classList.toggle('open', open);
  $('#menuBtn')?.setAttribute('aria-expanded', String(open));
}

/** Re-renders only pages that show odds, and never while the user is typing. */
let swipingUntil = 0;
for (const ev of ['touchstart', 'touchmove', 'wheel']) {
  document.addEventListener(ev, (e) => { if (e.target.closest?.('[data-hscroll]')) swipingUntil = Date.now() + 1500; }, { passive: true });
}
document.addEventListener('scroll', (e) => { if (e.target.matches?.('[data-hscroll]')) swipingUntil = Date.now() + 1500; }, { capture: true, passive: true });

function refreshView() {
  const { page } = currentRoute();
  if (!['home', 'desporto', 'ao-vivo'].includes(page)) return;
  // Someone is swiping a carousel: this refresh waits for the next one, the gesture is not cut.
  if (Date.now() < swipingUntil) return;
  if (document.activeElement && $('#content').contains(document.activeElement) && document.activeElement.matches('input, select')) return;
  render({ keepScroll: true });
  if (!$('#modalBackdrop').classList.contains('hidden') && $('#searchInput')) renderSearch($('#searchInput').value);
}

async function loadLeagues() {
  try {
    const { leagues } = await api('/api/leagues');
    const first = !state.leagueTree;
    state.leagueTree = leagues;
    renderSidebar();
    // A league page opened before the trees arrived: now its sport is known.
    const r = currentRoute();
    if (first && (r.sub === 'liga' || r.page === 'home' || (r.page === 'desporto' && !r.sub))) render({ keepScroll: true });
  } catch { /* the sidebar works without it */ }
}

/**
 * The board. The whole of it (pre-match up to two weeks ahead and live) is read at most every 30 s
 * (or when asked: coming back to the page, odds changed on a bet); in between, every poll reads only
 * the live games, a far smaller answer, and lays them over the last pre-match list. A finished game
 * leaves "Ao vivo" on the next poll; a pre-match game whose start has passed drops off.
 */
let board = { events: [], at: 0 };
async function refreshEvents({ full = false, prefetched = null } = {}) {
  try {
    let events;
    if (prefetched || full || !state.eventsLoaded || Date.now() - board.at > 30_000) {
      ({ events } = prefetched ? await prefetched : await api('/api/events'));
      board = { events, at: Date.now() };
    } else {
      const { events: live } = await api('/api/events?status=live');
      const liveIds = new Set(live.map((e) => e.id));
      const now = new Date().toISOString();
      events = [...live, ...board.events.filter((e) => e.status !== 'live' && !liveIds.has(e.id) && e.startTime > now)]
        .sort((a, b) => (a.startTime < b.startTime ? -1 : a.startTime > b.startTime ? 1 : 0));
    }
    state.previousOdds = new Map(state.events.flatMap((e) => e.selections.map((s) => [s.id, s.odds])));
    state.events = events;
    state.eventsLoaded = true;
    renderSidebar();
    renderSlip();
    refreshView();
  } catch { /* keep last data; next poll retries */ }
}

async function refreshMe() {
  try {
    const { user } = await api('/api/me');
    state.user = user;
    if (user) { loadPromos(); loadBets({ quiet: true }); checkWins(); pushCheck(); } else state.promos = null;
  } catch (err) {
    // Only a real sign-out clears the account; a dropped connection keeps the last balance shown.
    if (err.status === 401) state.user = null;
  }
  updateHeader();
}

// ---------- won bets: the full-screen "Ganhou!" (winfx.js) and the notifications on the phone ----------

let winsBusy = false;
async function checkWins() {
  if (!state.user || winsBusy || playingCasino() || document.hidden || $('.win-fx')) return;
  winsBusy = true;
  try {
    const { wins } = await api('/api/me/wins');
    if (wins?.length) {
      celebrate(wins, {
        money, esc, sportIcon: (k) => sportBadge(k, 18),
        onShare: (b) => shareBet(b.id, `Bilhete premiado na Bet62 🏆 ${money((Number(b.payout) || 0) + (Number(b.boost) || 0))} com odd ${fmtOdds(b.totalOdds)}`, b),
        onClose: (ids) => { api('/api/me/wins/seen', { method: 'POST', body: { ids } }).catch(() => {}); refreshMe(); },
      });
    }
  } catch { /* the next poll tries again */ } finally { winsBusy = false; }
}

// Web Push (server/push.js): asked after signing in (pushCheck), again 30 days after a "not now".
const PUSH_ASKED = 'bet62_push_asked';
let pushChecked = false;
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const urlB64 = (b64) => {
  const raw = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};
async function pushKey() {
  if (state.pushKey === undefined) state.pushKey = (await api('/api/push/key').catch(() => ({}))).key || null;
  return state.pushKey;
}
async function pushSubscribe() {
  const key = await pushKey();
  if (!key) return false;
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  // Made under other keys (the site's changed): replaced.
  const same = sub?.options?.applicationServerKey && btoa(String.fromCharCode(...new Uint8Array(sub.options.applicationServerKey))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') === key;
  if (sub && !same) { await sub.unsubscribe().catch(() => {}); sub = null; }
  sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64(key) });
  await api('/api/me/push', { method: 'POST', body: { subscription: sub.toJSON() } });
  return true;
}
// Every signed-in player, old accounts included, is asked here (6 s after the page opens) until they
// answer; a "not now" waits 30 days:
// - notifications not allowed yet: allow them, for won bets and (their own choice) promotions too;
// - allowed already but promotions off: whether to get the promotions on the phone as well;
// - iPhone in Safari, where push needs the app on the home screen: how to install it.
const PUSH_PROMO_ASKED = 'bet62_push_promo_asked';
const PUSH_ASK_AGAIN_MS = 30 * 86_400_000;
const askedRecently = (k) => { try { return Date.now() - Number(localStorage.getItem(k) || 0) < PUSH_ASK_AGAIN_MS; } catch { return false; } };
const markAsked = (k) => { try { localStorage.setItem(k, String(Date.now())); } catch { /* ignore */ } };
const iosNotInstalled = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !(matchMedia('(display-mode: standalone)').matches || navigator.standalone === true);
function pushModal(html) {
  setTimeout(() => {
    // Something else on screen: asked on a later visit (or the next sign-in check).
    if (!state.user || !$('#modalBackdrop').classList.contains('hidden') || $('.win-fx') || playingCasino()) { pushChecked = false; return; }
    openModal('Avisos da Bet62', `<div class="promo-ask"><div class="promo-ask-icon" aria-hidden="true">🔔</div>${html}</div>`);
  }, 6000);
}
async function pushCheck() {
  const u = state.user;
  if (pushChecked || !u || u.role !== 'user') return;
  if (u.excludedUntil && new Date(u.excludedUntil) > new Date()) return;
  pushChecked = true;
  if (!pushSupported()) {
    if (iosNotInstalled() && window.bet62InstallGuide && !askedRecently(PUSH_ASKED)) {
      pushModal(`<p><b>Receba os avisos e as promoções no iPhone.</b></p>
        <p class="muted">No iPhone, os avisos só chegam com a Bet62 no ecrã principal: no Safari, toque em Partilhar → Adicionar ao ecrã principal e abra a app pelo ícone.</p>
        <div class="promo-ask-acts"><button class="primary-btn" data-action="push-install">Como instalar</button><button class="outline-btn" data-action="push-no">Agora não</button></div>`);
    }
    return;
  }
  if (!(await pushKey())) return;
  if (Notification.permission === 'granted') {
    pushSubscribe().catch(() => {});
    if (!u.prefs?.notifyPushPromos && !askedRecently(PUSH_PROMO_ASKED)) {
      pushModal(`<p><b>Quer receber também as promoções no telemóvel?</b></p>
        <p class="muted">FreeBets, Free Spins, bónus e odds aumentadas, só entre as 09:00 e as 21:00. Pode desligar quando quiser em Perfil → Notificações.</p>
        <div class="promo-ask-acts"><button class="primary-btn" data-action="push-promos-yes">Sim, quero receber</button><button class="outline-btn" data-action="push-promos-no">Agora não</button></div>`);
    }
    return;
  }
  if (Notification.permission !== 'default' || askedRecently(PUSH_ASKED)) return;
  pushModal(`<p><b>Saiba logo quando a sua aposta ganhar.</b></p>
    <p class="muted">Avisamos no telemóvel quando um bilhete é ganho, mesmo com a app fechada, e, se quiser, quando houver promoções. Pode desligar quando quiser.</p>
    <div class="promo-ask-acts"><button class="primary-btn" data-action="push-yes" data-promos="1">Ativar avisos e promoções</button><button class="outline-btn" data-action="push-yes">Só as apostas</button><button class="outline-btn" data-action="push-no">Agora não</button></div>`);
}
async function pushPromos(on) {
  markAsked(PUSH_PROMO_ASKED);
  try {
    const { user } = await api('/api/me', { method: 'PATCH', body: { prefs: on ? { notifyPush: true, notifyPushPromos: true } : { notifyPushPromos: false } } });
    state.user = user;
    if (currentRoute().sub === 'notificacoes') render({ keepScroll: true });
  } catch { /* asked again on a later visit */ }
}
async function pushYes(promos = false) {
  markAsked(PUSH_ASKED);
  closeModal();
  try {
    if ((await Notification.requestPermission()) !== 'granted') { toast('Avisos desligados', 'Pode ativá-los nas definições do navegador.', 'error'); return; }
    await pushSubscribe();
    if (promos) await pushPromos(true);
    toast('Avisos ativados', promos ? 'Vai saber logo quando a sua aposta ganhar e quando houver promoções.' : 'Vai saber logo quando a sua aposta ganhar.');
    if (currentRoute().sub === 'notificacoes') render({ keepScroll: true });
  } catch (err) { toast('Erro', err.message || 'Não foi possível ativar os avisos.', 'error'); }
}

/**
 * Coming back to the page (tab shown again, app reopened, phone unlocked, back online): fetch
 * everything fresh at once instead of waiting for the next poll, so old data never stays on screen.
 */
let lastResume = 0;
/**
 * A casino game is open full screen. The sports board, the leagues and the account are not
 * refreshed meanwhile: on phones (and Safari) the game's frame shares the page's thread, and
 * fetching and redrawing them every few seconds made the games stutter. Only the balance is kept fresh.
 */
const playingCasino = () => { const r = currentRoute(); return r.page === 'casino' && r.sub === 'jogar' && !!state.casinoSession; };

/**
 * A new version was deployed: a screen asks the player to update (the page loads again, with the
 * new scripts and icon). Not over a casino game or a payment being confirmed; "Mais tarde" asks
 * again on the next check (every 5 minutes, or on coming back to the app).
 */
let updateSnooze = 0;
function updateReady(version) {
  state.updateTo = version;
  if ($('#updateAsk') || Date.now() < updateSnooze || state.casinoSession || playingCasino() || state.depositWatch) return;
  const el = document.createElement('div');
  el.id = 'updateAsk';
  el.className = 'update-ask';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-labelledby', 'updateAskTitle');
  el.innerHTML = `<div class="update-card">
    <img src="/icon-192.png?v=3" alt="" width="72" height="72">
    <h3 id="updateAskTitle">Nova versão disponível</h3>
    <p>A Bet62 tem uma atualização com melhorias. Atualize para continuar com a versão mais recente.</p>
    <button type="button" class="primary-btn" data-update="now">Atualizar agora</button>
    <button type="button" class="link-btn" data-update="later">Mais tarde</button></div>`;
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-update]');
    if (!b) return;
    if (b.dataset.update === 'later') { updateSnooze = Date.now() + 10 * 60_000; el.remove(); return; }
    b.disabled = true; b.textContent = 'A atualizar…';
    try { await (await navigator.serviceWorker?.getRegistration())?.update(); } catch { /* the page reloads anyway */ }
    window.location.reload();
  });
  document.body.append(el);
  el.querySelector('[data-update="now"]').focus();
}

async function resume() {
  if (document.hidden || Date.now() - lastResume < 2000) return;
  // Reopened after being idle: lock first, so the return goes through Face ID before anything loads.
  maybeLock();
  if (lockShown) return;
  // Back from the game's frame (a click outside it focuses the page): only the balance.
  if (playingCasino()) { refreshCasinoBalance(); return; }
  lastResume = Date.now();
  try {
    const c = await api('/api/config');
    // A deploy happened while away: load the new version.
    if (state.config?.version && c.version && c.version !== state.config.version) updateReady(c.version);
  } catch { /* offline: the polls retry */ }
  await Promise.all([refreshMe(), refreshEvents({ full: true }), loadLeagues()]);
  const { page, sub } = currentRoute();
  if (page === 'jogo' && state.match.id) loadMatch(state.match.id, { quiet: true });
  if (page === 'perfil' && sub === 'carteira') loadWallet();
  renderSlip();
}

// ---------- event handlers ----------

function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}
function showFormError(form, msg) {
  const box = $('.form-error', form);
  if (box) { box.textContent = msg; box.classList.remove('hidden'); } else toast('Erro', msg, 'error');
}

const formHandlers = {
  async login(form) {
    const d = formData(form);
    let user;
    try {
      ({ user } = await api('/api/auth/login', { method: 'POST', body: { email: d.email, password: d.password, code: d.code } }));
    } catch (err) {
      // An administrator with two-step sign-in: the code field appears.
      if (err.data?.need2fa && !$('input[name="code"]', form)) {
        const field = document.createElement('div');
        field.className = 'field';
        field.innerHTML = '<label>Código de verificação</label><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000">';
        $('button', form).before(field);
      }
      throw err;
    }
    state.user = user;
    rememberEmail(user.email);
    closeModal();
    touchActivity();
    toast('Sessão iniciada', `Bem-vindo, ${user.name.split(' ')[0]}.`);
    updateHeader(); renderSlip(); render({ keepScroll: true });
    // Offer Face ID (so next time is one tap); if a passkey login just failed for lack of a server key,
    // re-offer even if asked before, so the stale key is replaced. Otherwise ask about promotions.
    if (platformAuthOK && !user.hasPasskey && (pkStale || !hasAskedEnroll())) { const f = pkStale; pkStale = false; setTimeout(() => maybeOfferEnroll(f), 900); }
    else setTimeout(askPromos, 2500);
  },
  // The lock screen's email + palavra-passe fallback: sign in and lift the lock.
  async unlock(form) {
    const d = formData(form);
    const { user } = await api('/api/auth/login', { method: 'POST', body: { email: d.email, password: d.password, code: d.code } });
    finishUnlock(user);
  },
  async register(form) {
    const d = formData(form);
    const { user } = await api('/api/auth/register', {
      method: 'POST',
      body: { name: d.name, email: d.email, birthdate: d.birthdate, phone: d.phone, nationality: d.nationality, profession: d.profession, country: d.country, address: d.address, postalCode: d.postalCode, idNumber: d.idNumber, nif: d.nif, password: d.password, acceptTerms: form.acceptTerms.checked, promos: form.promos.checked, welcomeBonusAccepted: form.bonus?.checked === true, ref: referralCode() || undefined },
    });
    state.user = user;
    rememberEmail(user.email);
    state.pendingBonus = form.bonus?.checked === true;
    closeModal();
    touchActivity();
    toast('Conta criada', 'Faça o seu primeiro depósito para começar a apostar.');
    updateHeader(); renderSlip();
    location.hash = '#/perfil/carteira';
    // Offer Face ID for the next sign-in (one tap, no email/password).
    if (platformAuthOK && !user.hasPasskey) setTimeout(maybeOfferEnroll, 1400);
  },
  async profile(form) {
    const d = formData(form);
    const { user } = await api('/api/me', { method: 'PATCH', body: { name: d.name, phone: d.phone } });
    state.user = user;
    updateHeader();
    toast('Dados atualizados');
  },
  async limits(form) {
    const d = formData(form);
    await api('/api/me/limits', { method: 'PUT', body: Object.fromEntries(LIMIT_FIELDS.map(([k]) => [k, d[k] === '' ? null : d[k]])) });
    toast('Limites guardados');
    loadLimits();
  },
  async bank(form) {
    const d = formData(form);
    const { user } = await api('/api/me', { method: 'PATCH', body: { iban: d.iban, ibanName: d.ibanName, nif: d.nif } });
    state.user = user;
    toast('Dados bancários guardados');
    render({ keepScroll: true });
  },
  async kyc(form) {
    const file = form.file.files[0];
    if (!file) throw new Error('Escolha um ficheiro.');
    if (file.size > 5 * 1024 * 1024) throw new Error('Ficheiro demasiado grande (máximo 5 MB).');
    const data = await new Promise((ok, fail) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result).split(',')[1] || '');
      r.onerror = () => fail(new Error('Não foi possível ler o ficheiro.'));
      r.readAsDataURL(file);
    });
    await api('/api/me/kyc', { method: 'POST', body: { kind: form.kind.value, mimeType: file.type, fileName: file.name, data } });
    if (state.user.kycStatus !== 'approved') state.user.kycStatus = 'pending';
    toast('Comprovativo enviado', 'A verificação demora normalmente entre 24 e 72 horas.');
    kycJustSent = true;
    loadKyc();
  },
  async password(form) {
    const d = formData(form);
    if (d.newPassword !== d.confirmPassword) throw new Error('As palavras-passe novas não coincidem.');
    await api('/api/me/password', { method: 'POST', body: { currentPassword: d.currentPassword, newPassword: d.newPassword } });
    form.reset();
    toast('Palavra-passe alterada', 'As outras sessões foram terminadas.');
  },
  async deposit(form) {
    const d = formData(form);
    // Card, Apple Pay and Google Pay inside our page (Revolut's widget), when its public key is set.
    if (state.config?.revolut && ['applepay', 'googlepay'].includes(d.method)) return revolutWallet(d);
    if (state.config?.revolut && d.method === 'cartao') return cardSlotPay(form, d);
    const res = await api('/api/wallet/deposit', { method: 'POST', body: { amount: d.amount, method: d.method, phone: d.phone, promo: d.promo || 'none' } });
    if (res.payment) {
      const p = res.payment;
      state.depositWatch = null;
      if (p.status === 'paid') return depositDone({ ...p, balance: res.balance });
      if (['cartao', 'applepay', 'googlepay'].includes(p.method)) {
        if (p.redirectUrl && /^https:\/\//i.test(p.redirectUrl)) {
          const providerUrl = new URL(p.redirectUrl);
          // Revolut's checkout page (card, Apple Pay, Google Pay): back to the wallet when paid.
          if (providerUrl.hostname === 'revolut.com' || providerUrl.hostname.endsWith('.revolut.com')) {
            location.assign(providerUrl.href);
            return;
          }
          if (providerUrl.hostname === 'eupago.pt' || providerUrl.hostname.endsWith('.eupago.pt')) {
            location.assign(providerUrl.href);
            return;
          }
          throw new Error('A Eupago devolveu um endereço de pagamento não reconhecido. Contacte o suporte.');
        }
        if (res.clientSecret && res.publishableKey) return showCardForm(p, res.clientSecret, res.publishableKey);
        throw new Error('Não foi possível abrir o pagamento por cartão. Confirme a configuração do serviço Cartão de Crédito na Eupago.');
      }
      if (p.method === 'multibanco') {
        depositPanel(`<div class="pay-box mb"><strong>Referência Multibanco</strong>
          <dl><dt>Entidade</dt><dd>${esc(p.entity || '—')}</dd><dt>Referência</dt><dd>${esc(String(p.reference || '—').replace(/(\d{3})(?=\d)/g, '$1 '))}</dd><dt>Valor</dt><dd>${money(p.amount)}</dd>
          ${p.expiresAt ? `<dt>Válida até</dt><dd>${esc(fmtDateTime(p.expiresAt))}</dd>` : ''}</dl>
          <span>Pague num multibanco ou no homebanking. O saldo é creditado automaticamente após o pagamento.</span></div>`);
        return watchDeposit(p.id, { every: 15_000, forMs: 60 * 60_000 });
      }
      depositPanel(`<div class="pay-box"><strong>Pedido MB WAY enviado</strong><span>Confirme o pagamento de ${money(p.amount)} na app MB WAY (tem cerca de 4 minutos).</span></div>`);
      return watchDeposit(p.id, { every: 4000, forMs: 6 * 60_000 });
    }
    if (res.user) state.user = res.user; else state.user.balance = res.balance;
    if (form.closest('#modal')) closeModal();
    toast('Depósito efetuado', `Novo saldo: ${money(res.balance)}${res.bonus ? ` · ${res.bonus.name}: ${res.bonus.spins ? `${res.bonus.spins} rodadas grátis` : money(res.bonus.amount)}` : ''}`);
    updateHeader(); loadWallet(); loadPromos();
  },
  async withdraw(form) {
    const d = formData(form);
    let res;
    try {
      res = await api('/api/wallet/withdraw', { method: 'POST', body: { amount: d.amount, iban: d.iban } });
    } catch (err) {
      // Not allowed yet (identity not verified, no bet won since the last deposit…): said in a notification.
      if (err.data?.code) { toast('Levantamento indisponível', err.message, 'error'); withdrawGate(); return; }
      // A deposit bonus is running: withdrawing cancels it, so the player confirms first.
      if (!err.data?.bonusActive || !confirm(`${err.message}\n\nContinuar com o levantamento?`)) throw err;
      res = await api('/api/wallet/withdraw', { method: 'POST', body: { amount: d.amount, iban: d.iban, forfeitBonus: true } });
      loadPromos(); refreshMe();
    }
    state.user.balance = res.balance;
    form.reset();
    if (form.closest('#modal')) closeModal();
    if (res.payout === 'paid' || res.payout === 'processing') {
      toast('Levantamento processado', res.payout === 'paid' ? 'Pago automaticamente: o valor deve chegar à sua conta em poucos minutos.' : 'Aprovado e em pagamento automático: o valor chega à sua conta em breve.');
    } else if (res.payout === 'failed') {
      toast('Levantamento recebido', 'O seu pedido está a ser tratado pela nossa equipa.');
    } else {
      toast(res.instant ? 'Levantamento aprovado' : 'Levantamento pedido',
        res.instant ? 'Levantamento instantâneo: a transferência segue para o seu IBAN.' : 'Acima de €' + ((state.config || {}).instantWithdraw ?? 200) + ': processado pela equipa em 24 a 72 horas.');
    }
    updateHeader(); loadWallet();
  },
};

document.addEventListener('submit', async (e) => {
  const form = e.target.closest('form[data-form]');
  if (!form) return;
  e.preventDefault();
  const handler = formHandlers[form.dataset.form];
  if (!handler) return;
  const buttons = $$('button', form);
  buttons.forEach((b) => { b.disabled = true; });
  try {
    await handler(form, e.submitter);
  } catch (err) {
    if (err.data?.code === 'EMAIL_UNVERIFIED') { openEmailVerify(); return; }
    // A payment that could not start: back to the form, with the reason.
    if (form.dataset.form === 'deposit' && form.classList.contains('hidden')) depositPanel('');
    showFormError(form, err.message);
  } finally {
    buttons.forEach((b) => { b.disabled = false; });
  }
});

// ---- Weekly rewards: real scratch card + round lucky wheel, with a won-value animation ----
function rewardHeadline(reward) {
  if (!reward) return 'Prémio';
  if (reward.type === 'none') return 'Não foi desta vez';
  if (reward.type === 'free_spins') { const s = reward.details?.spins || reward.details?.grant?.spins; return s ? `${s} Free Spins` : 'Free Spins'; }
  if (reward.type === 'freebet') return `Free Bet ${money((reward.amountCents || 0) / 100)}`;
  if (reward.type === 'scratch') return reward.details?.name || 'Raspadinha extra';
  return reward.details?.name || 'Prémio';
}
function rewardSub(reward) {
  if (!reward) return '';
  if (reward.type === 'free_spins') return `Valor promocional ${money((reward.amountCents || 0) / 100)}`;
  if (reward.type === 'freebet') return 'Creditada na tua conta';
  if (reward.type === 'scratch') return 'Raspa para revelar';
  return '';
}
function rewardNote(reward) {
  if (!reward) return '';
  if (reward.type === 'none') return 'Infelizmente não ganhaste bónus. Tenta outra vez na próxima semana.';
  if (reward.type === 'free_spins') return 'Rodadas grátis creditadas — sujeitas às regras do casino.';
  if (reward.type === 'freebet') return 'Free Bet creditada na tua conta.';
  if (reward.type === 'scratch') return 'Ganhaste uma raspadinha extra. Raspa para revelar o prémio.';
  return 'Prémio registado.';
}
// Count-up of the won value; spins for Free Spins, euros for a Free Bet.
function countUpWin(el, reward, ms = 1000) {
  if (!el) return;
  const spins = reward.type === 'free_spins' ? Number(reward.details?.spins || reward.details?.grant?.spins || 0) : 0;
  const to = spins || (reward.type === 'freebet' ? (reward.amountCents || 0) : 0);
  const fmt = spins ? (n) => `${Math.round(n)}` : (n) => money(n / 100);
  if (!to) { el.textContent = rewardHeadline(reward); return; }
  const unit = spins ? ' Free Spins' : '';
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / ms);
    el.textContent = fmt(to * (1 - Math.pow(1 - k, 3))) + unit;
    if (k < 1) requestAnimationFrame(step); else el.textContent = fmt(to) + unit;
  };
  requestAnimationFrame(step);
}
function playWinReveal(box, reward, { scratchFollow = false } = {}) {
  if (!box) return;
  const lose = reward.type === 'none';
  box.innerHTML = `<div class="rw-win${lose ? ' rw-lose' : ''}">
      <div class="rw-win-rays" aria-hidden="true"></div>
      <div class="rw-win-badge" aria-hidden="true">${lose ? '😔' : '🎉'}</div>
      <div class="rw-win-value">${esc(rewardHeadline(reward))}</div>
      <div class="rw-win-note">${esc(rewardNote(reward))}</div>
      ${scratchFollow ? '<button class="primary-btn rw-win-btn" data-action="casino-wheel-scratch">Raspar prémio</button>' : ''}
    </div>`;
  const win = box.querySelector('.rw-win');
  requestAnimationFrame(() => win && win.classList.add('show'));
  if (!scratchFollow && !lose) countUpWin(box.querySelector('.rw-win-value'), reward);
  try { navigator.vibrate?.(lose ? 60 : reward.type === 'scratch' ? 20 : [12, 40, 60]); } catch { /* ignore */ }
}

// --- Scratch card (match-3): a 3×3 grid of 9 symbols on the "Boa Sorte" art; 3 equal = win, else lose ---
function scratchCardMarkup(reward) {
  const cells = (reward.details?.panels || []).slice(0, 9);
  while (cells.length < 9) cells.push('5');
  const grid = cells.map((v) => `<div class="sc-cell"><span class="sc-val">${esc(String(v))}</span></div>`).join('');
  return `<div class="scratch-wrap">
      <div class="scratch-card"><div class="sc-grid">${grid}<canvas class="sc-cover" aria-label="Raspadinha"></canvas></div></div>
      <p class="scratch-hint">Passa o dedo por cima para raspar — 3 valores iguais e ganhas!</p>
      <div class="scratch-reveal"></div>
    </div>`;
}
// One cover over the whole grid, so a single swipe scratches across every square.
function initScratchCard(card, onAllDone) {
  const canvas = card.querySelector('.sc-cover');
  const area = canvas && canvas.parentElement;
  if (!canvas || !area) { onAllDone(); return; }
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.width = Math.max(1, Math.round(area.offsetWidth * dpr));
  const h = canvas.height = Math.max(1, Math.round(area.offsetHeight * dpr));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const g = ctx.createLinearGradient(0, 0, w, h); // one continuous silver scratch surface
  g.addColorStop(0, '#cdd4e0'); g.addColorStop(0.5, '#9aa2b1'); g.addColorStop(1, '#c0c8d5');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'destination-out';
  const r = Math.round(18 * dpr);
  let drawing = false, done = false, last = 0, px = 0, py = 0;
  const at = (e) => { const b = canvas.getBoundingClientRect(); return [(e.clientX - b.left) * (w / b.width), (e.clientY - b.top) * (h / b.height)]; };
  const dot = (x, y) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
  const line = (x, y) => { ctx.lineWidth = r * 2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke(); dot(x, y); px = x; py = y; };
  const cleared = () => { const d = ctx.getImageData(0, 0, w, h).data; let gone = 0, n = 0; for (let i = 3; i < d.length; i += 160) { n++; if (d[i] === 0) gone++; } return n ? gone / n : 0; };
  const finish = () => { done = true; canvas.classList.add('cleared'); setTimeout(() => { canvas.remove(); onAllDone(); }, 300); };
  const down = (e) => { if (done) return; drawing = true; [px, py] = at(e); dot(px, py); try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ } e.preventDefault(); };
  const move = (e) => { if (!drawing || done) return; const [x, y] = at(e); line(x, y); if (performance.now() - last > 120) { last = performance.now(); if (cleared() > 0.55) finish(); } e.preventDefault(); };
  const up = () => { if (!drawing || done) return; drawing = false; if (cleared() > 0.5) finish(); };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
}
async function openScratchGame(source = 'weekly') {
  if (!state.user) { openAuth('login'); return; }
  let result;
  try { result = await api('/api/me/casino-rewards/scratch', { method: 'POST', body: { source } }); }
  catch (err) { toast('Não foi possível raspar', err.message, 'error'); return; }
  state.casinoRewards = result.summary;
  state.user = result.user;
  updateHeader();
  loadFreeSpins();
  render({ keepScroll: true });
  const reward = result.reward;
  openModal(source === 'wheel' ? 'Raspadinha do Giro' : 'Raspadinha da semana', scratchCardMarkup(reward));
  const card = document.querySelector('#modal .scratch-card');
  const box = document.querySelector('#modal .scratch-reveal');
  if (!card) { playWinReveal(box, reward); return; }
  initScratchCard(card, () => {
    // Highlight the three matching cells on a win (the won symbol: B5…B25 for Free Spins, F1…F10 for Free Bets).
    const winLabel = reward.type !== 'none' ? String(reward.details?.label || '') : null;
    if (winLabel) card.querySelectorAll('.sc-cell').forEach((c) => { if (c.querySelector('.sc-val')?.textContent === winLabel) c.classList.add('match'); });
    playWinReveal(box, reward);
  });
}

// --- Lucky wheel: a round, gold-framed roulette (SVG) that spins and lands on the won segment ---
const WHEEL_COLORS = ['#2f7fd6', '#35a94b', '#e8509b', '#e0322f', '#e9b43a', '#f06eb0', '#7a3f9e', '#3b3f9e', '#1f9c8a', '#d6762e', '#9c3f6b', '#5f8f3a'];
function wheelShortLabel(p) {
  if (!p) return '';
  if (p.type === 'none') return '0';
  if (p.type === 'freebet') return `€${Math.round((p.amountCents || 0) / 100)}`;
  if (p.type === 'scratch') return '✦';
  const m = String(p.name || '').match(/\d+/); // the spin count from the name, else from the value (€0,10/spin)
  return m ? m[0] : String(Math.round((p.amountCents || 0) / 10));
}
// All slices the same size (equal spacing). The real chance stays in the weights (the server picks the prize);
// the wheel just stops on the won slice, so a low-probability value simply lands rarely, not on a thin slice.
function wheelSegments(prizes) {
  const n = Math.max(1, prizes.length);
  const seg = 360 / n;
  return prizes.map((p, i) => { const a0 = -90 + i * seg; return { a0, a1: a0 + seg, mid: a0 + seg / 2, span: seg }; });
}
function wheelSvg(prizes) {
  const cx = 150, cy = 150, R = 132;
  const rad = (d) => (d * Math.PI) / 180;
  const segs = wheelSegments(prizes);
  const slices = prizes.map((p, i) => {
    const { a0, a1, mid, span } = segs[i];
    const x0 = (cx + R * Math.cos(rad(a0))).toFixed(1), y0 = (cy + R * Math.sin(rad(a0))).toFixed(1);
    const x1 = (cx + R * Math.cos(rad(a1))).toFixed(1), y1 = (cy + R * Math.sin(rad(a1))).toFixed(1);
    const lr = span < 34 ? 0.78 : 0.66; // push the label outward on a thin slice
    const lx = (cx + R * lr * Math.cos(rad(mid))).toFixed(1), ly = (cy + R * lr * Math.sin(rad(mid))).toFixed(1);
    const label = wheelShortLabel(p);
    const fs = (label.length <= 2 ? 30 : label.length === 3 ? 23 : 18) * (span < 28 ? 0.8 : 1);
    const fill = p.type === 'none' ? '#55606e' : WHEEL_COLORS[i % WHEEL_COLORS.length]; // losing slice: muted grey
    return `<path d="M${cx} ${cy} L${x0} ${y0} A${R} ${R} 0 ${span > 180 ? 1 : 0} 1 ${x1} ${y1} Z" fill="${fill}" stroke="#f6e3a8" stroke-width="1.5"/>
      <text x="${lx}" y="${ly}" transform="rotate(${(mid + 90).toFixed(1)} ${lx} ${ly})" text-anchor="middle" dominant-baseline="central" font-size="${fs.toFixed(0)}" font-weight="900" fill="#ffffff" stroke="#0003" stroke-width="0.7" paint-order="stroke">${esc(label)}</text>`;
  }).join('');
  return `<svg class="wheel-svg" viewBox="0 0 300 300" role="img" aria-label="Roleta de prémios">
      <defs><radialGradient id="whub" cx="50%" cy="38%" r="62%"><stop offset="0" stop-color="#ffeaa8"/><stop offset="1" stop-color="#c6983c"/></radialGradient></defs>
      <circle cx="150" cy="150" r="147" fill="#2a1840"/>
      <circle cx="150" cy="150" r="147" fill="none" stroke="#caa63f" stroke-width="8"/>
      <circle cx="150" cy="150" r="138" fill="none" stroke="#f6e3a8" stroke-width="2.5" stroke-dasharray="1.5 5.5"/>
      <g class="wheel-rot">${slices}</g>
      <circle cx="150" cy="150" r="30" fill="url(#whub)" stroke="#8a6b22" stroke-width="2"/>
      <circle cx="150" cy="150" r="9" fill="#fff6d8" stroke="#b9912f" stroke-width="1.5"/>
      <path d="M150 40 L133 6 L167 6 Z" fill="#ffd964" stroke="#b9912f" stroke-width="2"/>
    </svg>`;
}
function wheelMarkup(prizes) {
  const list = (prizes && prizes.length) ? prizes
    : [{ name: '20' }, { name: '5' }, { name: '10' }, { name: '15' }, { name: '20' }, { name: '5' }, { name: '10' }, { name: '15' }];
  return `<div class="wheel-wrap">
      <div class="wheel-stage">${wheelSvg(list)}</div>
      <div class="wheel-reveal"><p class="muted">Carrega em GIRAR para rodar a roleta.</p></div>
      <div class="wheel-actions"><button class="primary-btn wheel-go" data-action="casino-wheel-spin-center">GIRAR</button></div>
    </div>`;
}
function openWheelGame() {
  if (!state.user) { openAuth('login'); return; }
  openModal('Giro da sorte', wheelMarkup(state.casinoRewards?.wheel?.display || []));
}
function runWheel(display, i, reward) {
  const g = document.querySelector('#modal .wheel-rot');
  const box = document.querySelector('#modal .wheel-reveal');
  if (!g) { playWinReveal(box, reward, { scratchFollow: reward.type === 'scratch' }); return; }
  const seg = wheelSegments(display)[i] || { mid: 0, span: 360 / Math.max(1, display.length) };
  const jitter = (Math.random() - 0.5) * seg.span * 0.6; // stop a little off-centre, within the segment
  const deg = 360 * 6 - (seg.mid + 90) + jitter; // bring the won segment under the top pointer
  g.style.transition = 'none';
  g.style.transform = 'rotate(0deg)';
  void g.getBoundingClientRect(); // reflow so the spin runs from zero
  g.style.transition = 'transform 4.4s cubic-bezier(.08,.62,.12,1)';
  g.style.transform = `rotate(${deg}deg)`;
  try { navigator.vibrate?.([0, 30, 40, 30, 55, 30, 80, 40, 120]); } catch { /* ignore */ }
  const done = () => { g.removeEventListener('transitionend', done); playWinReveal(box, reward, { scratchFollow: reward.type === 'scratch' }); };
  g.addEventListener('transitionend', done);
}
async function spinWheel(btn) {
  if (btn) { btn.disabled = true; btn.textContent = '…'; }
  let result;
  try { result = await api('/api/me/casino-rewards/wheel', { method: 'POST', body: {} }); }
  catch (err) { toast('Não foi possível girar', err.message, 'error'); if (btn) { btn.disabled = false; btn.textContent = 'GIRAR'; } return; }
  state.casinoRewards = result.summary;
  state.user = result.user;
  updateHeader();
  loadFreeSpins();
  render({ keepScroll: true });
  const actions = document.querySelector('#modal .wheel-actions');
  if (actions) actions.remove();
  const reward = result.reward;
  const display = state.casinoRewards?.wheel?.display?.length ? state.casinoRewards.wheel.display : (reward.details?.prizes || []);
  const i = Math.max(0, display.findIndex((p) => p.name === reward.details?.name));
  runWheel(display, i, reward);
}

document.addEventListener('click', async (e) => {
  const odd = e.target.closest('.odd-btn[data-sel]');
  if (odd) { toggleSelection(Number(odd.dataset.sel), !!odd.dataset.early); return; }

  const opener = e.target.closest('[data-open]');
  if (opener && !e.target.closest('a, button')) { location.hash = `#/jogo/${opener.dataset.open}`; return; }
  const matchTab = e.target.closest('[data-match-tab]');
  if (matchTab) { state.match.tab = matchTab.dataset.matchTab; render({ keepScroll: true }); return; }
  const liveTv = e.target.closest('[data-live-tv]');
  if (liveTv) { state.liveTv = !state.liveTv; render({ keepScroll: true }); return; }
  const liveSport = e.target.closest('[data-live-sport]');
  if (liveSport) { state.liveSport = liveSport.dataset.liveSport; render({ keepScroll: true }); return; }
  const matchView = e.target.closest('[data-match-view]');
  if (matchView) { state.match.view = matchView.dataset.matchView; render({ keepScroll: true }); return; }
  const expand = e.target.closest('[data-expand]');
  if (expand) { toggleExpand(expand.closest('.trk, .stream-box')); return; }
  const marketCatBtn = e.target.closest('[data-market-cat]');
  if (marketCatBtn) { state.match.cat = marketCatBtn.dataset.marketCat; render({ keepScroll: true }); centerActiveCat(); return; }
  const statTabBtn = e.target.closest('[data-stat-tab]');
  if (statTabBtn) { state.match.statTab = statTabBtn.dataset.statTab; render({ keepScroll: true }); return; }
  const momHalfBtn = e.target.closest('[data-mom-half]');
  if (momHalfBtn) { state.match.momHalf = momHalfBtn.dataset.momHalf; render({ keepScroll: true }); return; }
  const standBtn = e.target.closest('[data-stand-view]');
  if (standBtn) { state.match.standView = standBtn.dataset.standView; render({ keepScroll: true }); return; }

  const remove = e.target.closest('[data-remove]');
  if (remove) {
    state.slip = state.slip.filter((s) => itemKey(s) !== remove.dataset.remove);
    saveSlip(); autoMode(); syncSelectedButtons(); renderSlip();
    if (currentRoute().page === 'jogo') render({ keepScroll: true });
    return;
  }

  const bpBtn = e.target.closest('[data-bp]');
  if (bpBtn) { addBetbyPick(bpBtn.dataset); return; }
  const scorerBtn = e.target.closest('[data-scorer]');
  if (scorerBtn) { addScorerPick(Number(scorerBtn.dataset.scorer)); return; }
  const pickBtn = e.target.closest('[data-pick]');
  if (pickBtn) { addPick(Number(pickBtn.dataset.pick)); return; }
  const builderBtn = e.target.closest('[data-builder]');
  if (builderBtn) { addBuilder(Number(builderBtn.dataset.builder)); return; }
  const accaBtn = e.target.closest('[data-acca]');
  if (accaBtn) { addAcca(Number(accaBtn.dataset.acca), accaBtn.dataset.accaList); return; }
  if (e.target.closest('[data-remove-builder]')) { state.builder = null; saveSlip(); renderSlip(); return; }

  const sport = e.target.closest('[data-sport]');
  if (sport) { state.sport = sport.dataset.sport; render({ keepScroll: true }); return; }
  const sportLink = e.target.closest('[data-sport-link]');
  if (sportLink) {
    // A sport with a league tree opens / closes its countries as well.
    if (sportLink.dataset.sideOpen) { state.sideOpen[sportLink.dataset.sideOpen] = !state.sideOpen[sportLink.dataset.sideOpen]; renderSidebar(); }
    state.sport = sportLink.dataset.sportLink;
    if (location.hash === '#/desporto') render();
    return;
  }
  const sideSearchCountry = e.target.closest('[data-side-search-country]');
  if (sideSearchCountry) {
    const [sport, country] = sideSearchCountry.dataset.sideSearchCountry.split('|');
    state.sideOpen[sport] = true;
    state.sideOpen[`${sport}|${country}`] = true;
    state.sportsSideQuery = '';
    $('#sportsSideSearch').value = '';
    state.sport = sport;
    renderSidebar();
    return;
  }
  const sideCountry = e.target.closest('[data-side-country]');
  if (sideCountry) { const k = sideCountry.dataset.sideCountry; state.sideOpen[k] = !state.sideOpen[k]; renderSidebar(); return; }
  // A league or page picked in the phone menu: go there and put the menu away (expanding a sport or
  // a country above keeps it open).
  if (e.target.closest('#leftSidebar a[href]:not([data-sport-link])')) setSideMenu(false);

  const replay = e.target.closest('[data-play-id]');
  if (replay) {
    const id = Number(replay.dataset.playId);
    state.casinoAutoPlay = id;
    // Already loaded (came back from it): play now; else the game page plays it as soon as it loads.
    if (state.casinoGame?.id === id && state.casinoGame.data?.game) { state.casinoAutoPlay = null; playCasino('real'); }
    else location.hash = `#/casino/jogo/${id}`;
    return;
  }
  const gameId = e.target.closest('[data-game-id]');
  if (gameId) { location.hash = `#/casino/jogo/${gameId.dataset.gameId}`; return; }
  const game = e.target.closest('[data-game]');
  if (game && !game.matches('form')) {
    // BigBang: the game's own page first (Jogar / Testar); the older aggregator opens it straight away.
    const g = state.casino.games[Number(game.dataset.game)];
    if (state.casino.bigbang && g) location.hash = `#/casino/jogo/${g.id}`; else openGame(Number(game.dataset.game));
    return;
  }
  const betsTab = e.target.closest('[data-bets-tab]');
  if (betsTab) { state.betsTab = betsTab.dataset.betsTab; state.cashoutConfirm = null; const box = $('#betsList'); if (box) box.innerHTML = myBetsHtml(); return; }
  const coAsk = e.target.closest('[data-cashout]');
  if (coAsk) { state.cashoutConfirm = Number(coAsk.dataset.cashout); $('#betsList').innerHTML = myBetsHtml(); return; }
  if (e.target.closest('[data-cashout-cancel]')) { state.cashoutConfirm = null; $('#betsList').innerHTML = myBetsHtml(); return; }
  const coDo = e.target.closest('[data-cashout-do]');
  if (coDo) { coDo.disabled = true; coDo.textContent = 'A CONFIRMAR…'; doCashout(Number(coDo.dataset.cashoutDo), Number(coDo.dataset.value)); return; }
  const affCopy = e.target.closest('[data-aff-copy]');
  if (affCopy) { navigator.clipboard?.writeText(affCopy.dataset.affCopy).then(() => toast(affCopy.dataset.affLabel || 'Link copiado', affCopy.dataset.affCopy)).catch(() => {}); return; }
  const affShare = e.target.closest('[data-aff-share]');
  if (affShare) { navigator.share?.({ title: 'Bet62', text: 'Junta-te a mim na Bet62', url: affShare.dataset.affShare }).catch(() => {}); return; }
  const shareBetBtn = e.target.closest('[data-share-bet]');
  if (shareBetBtn) { shareBet(Number(shareBetBtn.dataset.shareBet)); return; }
  const copy = e.target.closest('[data-copy]');
  if (copy) { navigator.clipboard?.writeText(copy.dataset.copy).then(() => toast('Referência copiada', copy.dataset.copy)).catch(() => {}); return; }
  const walletTab = e.target.closest('[data-wallet-tab]');
  if (walletTab) { openWalletModal(walletTab.dataset.walletTab); return; }
  const preset = e.target.closest('.amount-presets [data-amount]');
  if (preset) {
    const input = preset.closest('form').amount;
    input.value = preset.dataset.amount;
    $$('[data-amount]', preset.parentElement).forEach((b) => b.classList.toggle('active', b === preset));
    depositOffer();
    return;
  }
  const cgPlay = e.target.closest('[data-cg-play]');
  if (cgPlay) { playCasino(cgPlay.dataset.cgPlay); return; }
  // A tab or provider (from the chips, a row or the casino menu): its games on the casino page.
  const list = e.target.closest('[data-casino-list]');
  if (list) {
    const r = (state.casinoRows || [])[Number(list.dataset.casinoList)];
    if (r) { state.casinoView = { title: r.title, games: r.games, recent: r.key === 'recent' }; render(); window.scrollTo({ top: 0 }); }
    return;
  }
  const cat = e.target.closest('[data-casino-cat]');
  const prov = !cat && e.target.closest('[data-casino-prov]');
  if (cat || prov) {
    state.casinoView = null;
    Object.assign(state.casinoFilter, cat ? { category: cat.dataset.casinoCat, provider: '', q: '' } : { provider: prov.dataset.casinoProv, category: '', q: '' });
    const box = document.querySelector('.casino-search-field input');
    if (box) box.value = '';
    setSideMenu(false);
    if (location.hash !== '#/casino') location.hash = '#/casino';
    loadCasino({ reset: true });
    window.scrollTo({ top: 0 });
    return;
  }
  if (e.target.closest('[data-close-menu]')) { setSideMenu(false); return; }

  // Profile: the phone accordion (a tap on the open section closes it), switches and buttons.
  const acc = e.target.closest('[data-pf-acc]');
  if (acc) {
    e.preventDefault();
    const id = acc.dataset.pfAcc;
    const wasOpen = acc.parentElement.classList.contains('open');
    state.profileCollapsed = wasOpen;
    if (!wasOpen) history.replaceState(null, '', `#/perfil/${id}`);
    render({ keepScroll: true });
    if (!wasOpen) $(`#pf-${id}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    return;
  }
  const promoAnswer = e.target.closest('[data-action="promo-answer"]');
  if (promoAnswer) {
    const yes = promoAnswer.dataset.yes === '1';
    closeModal();
    try {
      const { user } = await api('/api/me', { method: 'PATCH', body: { prefs: { notifyPromos: yes, notifySms: yes, promoAsked: true } } });
      state.user = user;
      if (yes) toast('Obrigado!', `Vai receber as nossas promoções por email${user.prefs?.notifySms ? ' e SMS' : ''}.`);
    } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }
  const pref = e.target.closest('[data-pref]');
  if (pref) {
    const k = pref.dataset.pref;
    const on = !pref.classList.contains('on');
    pref.classList.toggle('on', on);
    pref.setAttribute('aria-checked', String(on));
    try {
      const { user } = await api('/api/me', { method: 'PATCH', body: { prefs: { [k]: on } } });
      state.user = user;
      if (on && (k === 'notifyPush' || k === 'notifyPushPromos') && pushSupported() && Notification.permission === 'default') pushYes();
    } catch (err) {
      pref.classList.toggle('on', !on);
      pref.setAttribute('aria-checked', String(!on));
      toast('Erro', err.message, 'error');
    }
    return;
  }
  const excl = e.target.closest('[data-exclude]');
  if (excl) {
    if (!confirm(`Ativar autoexclusão por ${excl.dataset.label}? Não pode ser anulada antes do fim.`)) return;
    try {
      const { user } = await api('/api/me/self-exclusion', { method: 'POST', body: { days: Number(excl.dataset.exclude) } });
      state.user = user;
      toast('Autoexclusão ativada');
      render({ keepScroll: true });
    } catch (err) { toast('Erro', err.message, 'error'); }
    return;
  }

  const actionEl = e.target.closest('[data-action]');
  if (!actionEl) return;
  const action = actionEl.dataset.action;
  if (action === 'close-modal') closeModal();
  else if (action === 'login') openAuth('login');
  else if (action === 'register') openAuth('register');
  else if (action === 'fav-league' || action === 'fav-team') {
    e.preventDefault(); e.stopPropagation();
    const on = toggleFav(action === 'fav-league' ? 'leagues' : 'teams', actionEl.dataset.key);
    toast('Favoritos', on ? 'Juntado aos favoritos: aparece primeiro nas listas.' : 'Retirado dos favoritos.');
    render({ keepScroll: true });
  }
  else if (action === 'feed-copy') copyFeedBet(Number(actionEl.dataset.i));
  else if (action === 'passkey-login') {
    actionEl.disabled = true;
    try {
      const typed = $('#modal input[name="email"]')?.value.trim().toLowerCase();
      const user = await passkeyLogin(typed || rememberedEmail());
      state.user = user;
      closeModal();
      touchActivity();
      toast('Sessão iniciada', `Bem-vindo, ${user.name.split(' ')[0]}.`);
      updateHeader(); renderSlip(); render({ keepScroll: true });
    } catch (err) {
      actionEl.disabled = false;
      // Cancelling the Face ID prompt is not an error worth shouting about; just fall back to the form.
      const form = $('#modal form[data-form="login"]');
      form?.classList.remove('pk-collapsed');
      if (err?.name === 'NotAllowedError' || err?.name === 'AbortError') return;
      // A key the server does not know (reinstalled app, new device, or set up before a reset): guide to
      // email + palavra-passe. After they sign in, we re-offer Face ID, which replaces the stale key.
      const hint = $('#pkHint');
      if (err?.status === 401) pkStale = true;
      const msg = err?.status === 401
        ? 'Essa chave já não está ativa aqui. Entre com email e palavra-passe — a seguir pode voltar a ativar o Face ID.'
        : (err?.message || 'Tente com email e palavra-passe.');
      if (hint) { hint.textContent = msg; hint.classList.remove('hidden'); } else toast('Entre com email e palavra-passe', msg);
      setTimeout(() => $('#modal input[name="email"]')?.focus(), 30);
    }
  }
  else if (action === 'pk-enroll') {
    actionEl.disabled = true;
    try { await enrollPasskey(); markAskedEnroll(); closeModal(); toast('Face ID ativado', 'Da próxima vez entra num toque.'); }
    catch (err) { actionEl.disabled = false; if (err?.name !== 'NotAllowedError') toast('Não foi possível', err.message || 'Tente novamente.', 'error'); }
  }
  else if (action === 'pk-skip') { markAskedEnroll(); closeModal(); setTimeout(askPromos, 600); }
  else if (action === 'lock-face') tryUnlockFace();
  else if (action === 'pk-add') {
    actionEl.disabled = true;
    try { await enrollPasskey(); toast('Chave de acesso adicionada'); loadPasskeys(); }
    catch (err) { if (err?.name !== 'NotAllowedError') toast('Não foi possível', err.message || 'Tente novamente.', 'error'); }
    finally { actionEl.disabled = false; }
  }
  else if (action === 'pk-remove') {
    if (!confirm('Remover esta chave de acesso? Deixará de poder entrar com ela neste dispositivo.')) return;
    try { const { passkeys } = await api(`/api/me/passkeys/${actionEl.dataset.id}`, { method: 'DELETE' }); state.user.hasPasskey = passkeys.length > 0; renderPasskeys(passkeys); toast('Chave removida'); }
    catch (err) { toast('Erro', err.message, 'error'); }
  }
  else if (action === 'casino-first-deposit') {
    if (!state.user) { openAuth('login'); return; }
    state.pendingBonus = true;
    location.hash = '#/perfil/carteira';
  }
  else if (action === 'vip-login') openAuth('login');
  else if (action === 'ph-go') phGo(Number(actionEl.dataset.dir) || 1);
  else if (action === 'casino-natal') {
    Object.assign(state.casinoFilter, { category: '', provider: '', q: 'christmas' });
    state.casinoView = null;
    if (location.hash !== '#/casino') location.hash = '#/casino';
    loadCasino({ reset: true });
    window.scrollTo({ top: 0 });
  }
  else if (action === 'race-all') { state.raceAll = !state.raceAll; render({ keepScroll: true }); }
  else if (action === 'vip-claim') {
    if (!state.user) { openAuth('login'); return; }
    actionEl.disabled = true;
    try {
      const r = await api('/api/vip/claim', { method: 'POST', body: { kind: actionEl.dataset.kind || 'all' } });
      if (r.user) state.user = r.user;
      if (state.vip) state.vip.me = r.me;
      updateHeader();
      toast('Recompensa recolhida', `${money(r.paid)} creditados no seu saldo.`);
    } catch (err) { toast('Recompensas', err.message, 'error'); ensureVip(true); }
    render({ keepScroll: true });
  }
  else if (action === 'casino-weekly-scratch') { if (!state.user) { openAuth('login'); return; } await openScratchGame('weekly'); }
  else if (action === 'casino-weekly-wheel') openWheelGame();
  else if (action === 'email-verify') {
    const code = document.getElementById('emailCode')?.value.trim();
    try {
      const r = await api('/api/me/email/verify', { method: 'POST', body: { code } });
      if (r.user) state.user = r.user;
      updateHeader();
      closeModal();
      toast('Email confirmado', 'A sua conta está ativa — já pode depositar.');
    } catch (err) { const m = document.getElementById('emailVerifyMsg'); if (m) m.textContent = err.message; }
  }
  else if (action === 'email-resend') {
    try { await api('/api/me/email/resend', { method: 'POST', body: {} }); toast('Código reenviado', 'Verifique o seu email (e o spam).'); }
    catch (err) { const m = document.getElementById('emailVerifyMsg'); if (m) m.textContent = err.message; }
  }
  else if (action === 'casino-wheel-spin-center') await spinWheel(actionEl);
  else if (action === 'casino-wheel-scratch') await openScratchGame('wheel');
  else if (action === 'push-yes') pushYes(actionEl.dataset.promos === '1');
  else if (action === 'install-guide') window.bet62InstallGuide?.();
  else if (action === 'push-install') { markAsked(PUSH_ASKED); closeModal(); window.bet62InstallGuide?.(); }
  else if (action === 'push-no') { markAsked(PUSH_ASKED); closeModal(); }
  else if (action === 'push-promos-yes') { closeModal(); pushPromos(true).then(() => toast('Obrigado!', 'Vai receber as promoções no telemóvel.')); }
  else if (action === 'push-promos-no') { closeModal(); pushPromos(false); }
  else if (action === 'cban-go') { const t = $('#cbanTrack'); if (t) cbanGo(cbanIndex(t) + Number(actionEl.dataset.dir)); }
  else if (action === 'cban-dot') cbanGo(Number(actionEl.dataset.i));
  else if (action === 'casino-hero-go') { const t = $('#casinoHeroTrack'); if (t) casinoHeroGo(casinoHeroIndex(t) + Number(actionEl.dataset.dir)); }
  else if (action === 'casino-hero-dot') casinoHeroGo(Number(actionEl.dataset.i));
  else if (action === 'cg-fav') {
    const id = Number(actionEl.dataset.id), on = !isFavorite(id);
    const g = state.casinoGame?.id === id ? state.casinoGame.data?.game : null;
    // Shown at once; put back if the server refuses.
    const m = state.casinoMine;
    if (m) m.favorites = on ? [g || { id, name: '', provider: '' }, ...m.favorites] : m.favorites.filter((x) => x.id !== id);
    render({ keepScroll: true });
    api('/api/casino/favorite', { method: 'POST', body: { gameId: id, on } })
      .then(() => { toast(on ? 'Juntado aos favoritos' : 'Tirado dos favoritos'); ensureCasinoMine(true); })
      .catch((err) => { toast('Erro', err.message, 'error'); ensureCasinoMine(true); });
  }
  else if (action === 'car-prev' || action === 'car-next') {
    const track = $(`#${actionEl.dataset.target} .car-track`);
    if (track) track.scrollBy({ left: (action === 'car-next' ? 1 : -1) * Math.max(260, track.clientWidth * 0.85), behavior: 'smooth' });
  } else if (action === 'casino-more') {
    loadCasino();
  } else if (action === 'casino-rows-more') {
    showMoreRows();
  } else if (action === 'logout') {
    await api('/api/auth/logout', { method: 'POST', body: {} }).catch(() => {});
    state.user = null;
    toast('Sessão terminada');
    updateHeader(); renderSlip();
    location.hash = '#/';
    render();
  } else if (action === 'kyc-camera') {
    kycCamera();
  } else if (action === 'fs-toggle') {
    const d = state.fsActive;
    if (!state.fsExpanded && d?.freeSpins?.chosenGame && d.games?.[0]) {
      location.hash = `#/casino/jogo/${d.games[0].id}`;
    } else {
      state.fsExpanded = !state.fsExpanded;
      render({ keepScroll: true });
    }
  } else if (action === 'fs-more') {
    openFreeSpins();
  } else if (action === 'fs-pick') {
    const d = state.fsActive;
    const g = d?.games.find((x) => String(x.id) === actionEl.dataset.id);
    if (!g) return;
    if (!d.freeSpins.chosenGame) {
      if (!confirm(`Usar as Free Spins em ${g.name}? Depois de escolher não é possível trocar de jogo.`)) return;
      try {
        await api(`/api/me/free-spins/${d.freeSpins.id}/choose`, { method: 'POST', body: { gameId: g.id } });
        d.freeSpins.chosenGame = g.id;
        d.games = [g];
      } catch (err) { toast('Free Spins', err.message, 'error'); return; }
    }
    closeModal();
    state.fsExpanded = false;
    location.hash = `#/casino/jogo/${g.id}`;
  } else if (action === 'fs-claim') {
    if (!confirm('Terminar as Free Spins? Os ganhos passam a saldo real; as rodadas por jogar deixam de estar disponíveis.')) return;
    try {
      const r = await api(`/api/me/free-spins/${actionEl.dataset.id}/claim`, { method: 'POST', body: {} });
      state.user = r.user;
      toast('Free Spins terminadas', r.paid > 0 ? `${money(r.paid)} de ganhos creditados no saldo.` : 'Sem ganhos a pagar.');
      updateHeader(); loadPromos(); loadFreeSpins();
    } catch (err) { toast('Erro', err.message, 'error'); }
  } else if (action === 'end-sessions') {
    try {
      const { ended } = await api('/api/me/sessions/end-others', { method: 'POST', body: {} });
      toast('Sessões terminadas', `${ended} ${ended === 1 ? 'sessão terminada' : 'sessões terminadas'}.`);
      loadSessions();
    } catch (err) { toast('Erro', err.message, 'error'); }
  } else if (action === 'delete-account') {
    const c = state.config || {};
    toast('Eliminar conta', c.supportEmail ? `Para eliminar a conta, contacte ${c.supportEmail}.` : 'Para eliminar a conta, contacte o suporte.');

  }
});

// A casino thumbnail that fails to load shows the generic art instead.
document.addEventListener('error', (e) => {
  if (e.target instanceof HTMLImageElement && e.target.classList.contains('game-img')) e.target.replaceWith('🎰');
}, true);

// A sidebar flag that fails to load becomes a globe (same size, so the list does not jump).
document.addEventListener('error', (e) => {
  const img = e.target;
  // A league logo that fails: the country's flag instead (or the globe).
  if (img instanceof HTMLImageElement && img.classList.contains('lg-logo')) {
    const badge = img.parentElement;
    badge?.classList.remove('logo');
    if (img.dataset.flag) { img.classList.remove('lg-logo'); img.src = img.dataset.flag; delete img.dataset.flag; } else img.replaceWith(Object.assign(document.createElement('i'), { textContent: img.dataset.icon || '🌍' }));
    return;
  }
  if (!(img instanceof HTMLImageElement) || !img.classList.contains('side-flag')) return;
  const globe = document.createElement('span');
  globe.className = 'side-flag globe';
  globe.textContent = '🌐';
  img.replaceWith(globe);
}, true);

// A badge that fails to load (the provider answers 204/404 when it has none) becomes initials.
document.addEventListener('error', (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.classList.contains('team-logo')) return;
  BROKEN_IMG.add(img.getAttribute('src'));
  // The feed's badge did not load: the one found here (API-Football…).
  if (img.dataset.alt) {
    img.src = img.dataset.alt;
    delete img.dataset.alt;
    return;
  }
  // No player photo: show the flag instead.
  if (img.dataset.fallback) {
    img.src = img.dataset.fallback;
    delete img.dataset.fallback;
    img.parentElement.classList.add('flag');
    return;
  }
  // No badge after all: remove it, leaving just the team name (no shirt, no initials).
  img.parentElement.remove();
}, true);
// A league badge that fails to load falls back to the sport icon.
document.addEventListener('error', (e) => {
  const img = e.target;
  if (img instanceof HTMLImageElement && img.classList.contains('league-img')) img.parentElement.innerHTML = sportBadge(img.parentElement.dataset.sportIcon);
  // The match page's faint league emblem: without one, nothing behind the teams.
  if (img instanceof HTMLImageElement && img.classList.contains('match-hero-bg')) img.remove();
}, true);
const heroBgModes = new Map(); // emblem src → mode, so a re-render (morph) keeps it
// How the match page draws the league emblem behind the teams, from its corners: a logo on a transparent
// background as a plain silhouette ('sil'); one printed on a light or a dark square in grey, blended so
// the square itself disappears ('lt' / 'dk'); one on transparent corners that is itself a light panel
// ('slt') blended like the light square, so only the emblem shows.
function heroBgMode(img) {
  try {
    const n = 24, c = document.createElement('canvas'); c.width = n; c.height = n;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, n, n);
    const d = g.getImageData(0, 0, n, n).data;
    let solid = 0, lum = 0;
    for (const [x, y] of [[0, 0], [n - 1, 0], [0, n - 1], [n - 1, n - 1], [n >> 1, 0], [0, n >> 1], [n - 1, n >> 1], [n >> 1, n - 1]]) {
      const i = (y * n + x) * 4;
      if (d[i + 3] > 200) { solid += 1; lum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; }
    }
    if (solid < 5) {
      // Transparent corners, but the emblem may itself be a light panel (Serie A, Liga Portugal): its
      // white must blend away too ('slt'), or it shows as a white block behind the score.
      let shown = 0, light = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 128) continue;
        shown += 1;
        if (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] > 215) light += 1;
      }
      return shown && light / shown > 0.35 ? 'slt' : 'sil';
    }
    return lum / solid > 128 ? 'lt' : 'dk';
  } catch { return 'sil'; } // another site's image without CORS: logos from there come on a transparent background
}
// A 204 response is a "successful" empty image: treat zero-size loads the same way.
document.addEventListener('load', (e) => {
  const img = e.target;
  if (img instanceof HTMLImageElement && img.classList.contains('match-hero-bg') && img.naturalWidth) {
    const src = img.getAttribute('src');
    if (!heroBgModes.has(src)) heroBgModes.set(src, heroBgMode(img));
    img.dataset.bg = heroBgModes.get(src);
  }
  if (img instanceof HTMLImageElement && (img.classList.contains('team-logo') || img.classList.contains('league-img')) && !img.naturalWidth) img.dispatchEvent(new Event('error'));
}, true);

// "As minhas promoções" opens and closes; remembered while the app is open.
document.addEventListener('toggle', (e) => {
  if (e.target.matches?.('[data-promos-toggle]')) state.promosOpen = e.target.open;
}, true);

let casinoSearchTimer = null;
document.addEventListener('input', (e) => {
  if (e.target.id === 'sportsSideSearch') {
    state.sportsSideQuery = e.target.value;
    renderSidebar();
  }
  if (['casinoSearch', 'casinoHeaderSearch'].includes(e.target.id)) {
    const query = e.target.value;
    for (const input of $$('#casinoSearch, #casinoHeaderSearch')) if (input !== e.target) input.value = query;
    clearTimeout(casinoSearchTimer);
    casinoSearchTimer = setTimeout(() => {
      Object.assign(state.casinoFilter, { q: query.trim(), category: '', provider: '' });
      state.casinoView = null;
      if (location.hash !== '#/casino') location.hash = '#/casino';
      loadCasino({ reset: true });
    }, 350);
  }
  if (e.target.id === 'searchInput') renderSearch(e.target.value);
  if (e.target.id === 'stake') renderSlip();
  if (e.target.closest('form[data-form="deposit"]')) depositOffer();
});
document.addEventListener('change', (e) => {
  // The casino's "Populares" (more kinds of game) and "Todos os fornecedores" menus.
  const sel = e.target.closest?.('[data-casino-sel]');
  if (sel) {
    state.casinoView = null;
    Object.assign(state.casinoFilter, sel.dataset.casinoSel === 'cat' ? { category: sel.value, provider: '', q: '' } : { provider: sel.value, category: '', q: '' });
    loadCasino({ reset: true });
    return;
  }
  if (e.target.id === 'bonusSwitch') applyBonus(e.target.closest('form[data-form="deposit"]'), e.target.checked);
  if (e.target.closest('form[data-form="deposit"]')) depositOffer();
});

/** The deposit bonus switch: on → lock the deposit to €20 and claim the 100 Free Spins; off → no promotion. */
function applyBonus(form, on) {
  if (!form) return;
  form.dataset.bonus = on ? 'on' : 'off';
  const promo = form.querySelector('input[name="promo"]');
  if (promo) promo.value = on ? 'casino' : 'none';
  const amt = form.amount;
  if (amt) {
    if (on) { amt.value = '20'; amt.min = '20'; amt.readOnly = true; }
    else { amt.readOnly = false; amt.min = String((state.config || {}).minDeposit ?? 5); }
  }
  $$('.amount-presets [data-amount]', form).forEach((b) => b.classList.toggle('active', on && b.dataset.amount === '20'));
}

// What the deposit typed would earn (decided again by the server when the payment is confirmed).
let offerTimer = null;
/** Why the player cannot withdraw yet (the wallet's withdraw form): a notice, and the button off. */
async function withdrawGate() {
  const box = $('#withdrawGate');
  if (!box || !state.user) return;
  let g;
  try { g = await api('/api/wallet/withdraw/eligibility'); } catch { return; }
  const box2 = $('#withdrawGate');
  if (!box2) return;
  const button = box2.parentElement?.querySelector('form[data-form="withdraw"] button');
  if (button) button.disabled = !g.eligible;
  box2.innerHTML = g.eligible ? '' : `<div class="pf-note bad"><b>Levantamento indisponível.</b> ${esc(g.message)}${g.code === 'KYC_REQUIRED' ? ' <a href="#/perfil/verificacao" data-action="close-modal">Verificar identidade</a>' : ''}</div>`;
}

function depositOffer() {
  // Coming straight from sign-up with the bonus opted in: switch it on and lock the amount to €20.
  if (state.pendingBonus) {
    const f = walletEl('form[data-form="deposit"]');
    if (f) {
      const sw = f.querySelector('#bonusSwitch');
      if (sw) sw.checked = true;
      applyBonus(f, true);
    }
    state.pendingBonus = false;
  }
  cardSlotSync(walletEl('form[data-form="deposit"]'));
  clearTimeout(offerTimer);
  offerTimer = setTimeout(async () => {
    const form = walletEl('form[data-form="deposit"]');
    const box = walletEl('#depositOffer');
    if (!form || !box) return;
    const promo = form.promo?.value || 'none';
    if (promo === 'none') { box.innerHTML = ''; return; }
    try {
      const o = await api(`/api/promotions/offer?amount=${encodeURIComponent(form.amount.value)}&method=${encodeURIComponent(form.method.value)}&promo=${promo}`);
      const dep = money(Number(form.amount.value) || 0);
      const tiers = (fmt) => (o.tiers?.length ? `<small class="offer-tiers">${o.tiers.map(([d, n]) => `${money(d)} → ${fmt(n)}`).join(' · ')}</small>` : '');
      box.innerHTML = o.freebet > 0
        ? `<div class="offer ok">🎟️ Deposite <b>${dep}</b> e ganhe <b>${money(o.freebet)} em Free Bet</b> (odd mínima ${fmtOdds(o.minOdds)}). O lucro é pago em saldo real.${tiers(money)}</div>`
        : o.spins > 0
        ? `<div class="offer ok">🎰 Deposite <b>${dep}</b> e ganhe <b>${o.spins} Free Spins</b>. Os ganhos passam a saldo real.${tiers((n) => `${n} rodadas`)}</div>`
        : o.bonus > 0
          ? `<div class="offer ok">🎁 ${esc(o.name)}: <b>+${money(o.bonus)}</b> em saldo de bónus após a confirmação do pagamento.</div>`
          : `<small class="muted">${esc(o.name)}: ${esc(o.reason || 'não aplicável')}.</small>`;
    } catch { box.innerHTML = ''; }
  }, 300);
}

function setSlipOpen(open) {
  $('#betslip').classList.toggle('open', open);
  document.body.classList.toggle('slip-open', open);
}

// Closing the tab or navigating away while playing: bring the balance back (best effort; the
// server also reclaims it before any bet, withdrawal or wallet view).
window.addEventListener('pagehide', () => {
  if (state.casinoSession) closeCasino({ keepalive: true });
});

// ---------- help assistant (FAQ chat, answers from the site's real settings) ----------
const helpNorm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const PAY_LABEL = { mbway: 'MB WAY', multibanco: 'Multibanco', cartao: 'Cartão', applepay: 'Apple Pay', googlepay: 'Google Pay' };
// ---- live data the chat can show, straight from the site (no external service) ----
const odds1x2 = (e) => { const m = {}; (e.selections || []).forEach((s) => { if (['1', 'X', '2'].includes(s.code)) m[s.code] = s.odds; }); return m; };
/** One match as a tappable line: teams, league, time/live and the 1X2 odds, linking to the match page. */
function chatMatchLine(e) {
  const o = odds1x2(e);
  const when = e.status === 'live' ? '🔴 ao vivo' : esc(fmtWhen(e.startTime));
  const odds = ['1', 'X', '2'].map((c) => (o[c] ? `<span>${c}<b>${fmtOdds(o[c])}</b></span>` : '')).join('');
  return `<a class="help-match" href="#/jogo/${e.id}" data-help-go><b>${esc(e.home)}</b> <i>×</i> <b>${esc(e.away)}</b><small>${esc(leagueShort(e.competition))} · ${when}</small>${odds ? `<span class="help-odds">${odds}</span>` : ''}</a>`;
}
/** Today's football: live now first, then the ones starting today, with odds. */
function chatFootballToday() {
  const evs = (state.events || []).filter((e) => e.sport === 'futebol');
  const end = new Date(); end.setHours(23, 59, 59, 999);
  const live = evs.filter((e) => e.status === 'live');
  const soon = evs.filter((e) => e.status === 'scheduled' && new Date(e.startTime) <= end).sort((a, b) => a.startTime.localeCompare(b.startTime));
  if (!live.length && !soon.length) return 'De momento não há jogos de futebol para hoje. Vê todos em <b>Desporto</b>. <a href="#/desporto" data-help-go>Abrir Desporto →</a>';
  let html = '';
  if (live.length) html += `<b>🔴 Ao vivo agora (${live.length})</b>${live.slice(0, 6).map(chatMatchLine).join('')}`;
  if (soon.length) html += `<b>📅 Hoje (${soon.length})</b>${soon.slice(0, 6).map(chatMatchLine).join('')}`;
  return `${html}<div class="help-more"><a href="#/desporto" data-help-go>Ver todo o desporto →</a></div>`;
}
/** Matches whose team or league matches the text (live first, then by time). */
function chatSearchGames(term) {
  const n = helpNorm(term);
  if (n.length < 2) return [];
  return (state.events || []).filter((e) => helpNorm(`${e.home} ${e.away} ${e.competition}`).includes(n))
    .sort((a, b) => (b.status === 'live') - (a.status === 'live') || a.startTime.localeCompare(b.startTime)).slice(0, 8);
}
/** A one-tap link to search news about a club (opens in a new tab — no external service needed). */
const chatNewsLink = (term) => `<div class="help-more"><a href="https://www.google.com/search?q=${encodeURIComponent(`${term} futebol notícias`)}" target="_blank" rel="noopener">🔎 Ver mais notícias de “${esc(term)}” no Google →</a></div>`;
const chatNewsItem = (x) => `<a class="help-news" href="${esc(x.link)}" target="_blank" rel="noopener"><b>${esc(x.title)}</b><small>${esc(x.source || '')}${x.date ? ` · ${esc(x.date)}` : ''}</small></a>`;
/** Real recent news about a club, inside the chat (free Google News RSS via the server). */
async function helpNews(term) {
  const m = $('#helpMsgs'); if (!m) return;
  const d = document.createElement('div'); d.className = 'help-b bot';
  d.innerHTML = `<b>📰 Notícias de “${esc(term)}”</b><div class="help-news-load">A procurar…</div>`;
  m.appendChild(d); m.scrollTop = m.scrollHeight;
  try {
    const { news } = await api(`/api/news?q=${encodeURIComponent(term)}`);
    d.innerHTML = (news && news.length)
      ? `<b>📰 Notícias de “${esc(term)}”</b>${news.map(chatNewsItem).join('')}${chatNewsLink(term)}`
      : `Não encontrei notícias recentes de “${esc(term)}”.${chatNewsLink(term)}`;
  } catch { d.innerHTML = `Não consegui carregar as notícias agora.${chatNewsLink(term)}`; }
  m.scrollTop = m.scrollHeight;
}
/** The help topics: a chip label, the words that match them, and the answer (built from state.config). */
function helpTopics() {
  const c = state.config || {};
  const methods = (c.payMethods || ['mbway', 'multibanco', 'cartao']).map((m) => PAY_LABEL[m] || m).join(', ') || 'MB WAY, Multibanco, Cartão';
  return [
    { id: 'verificacao', label: '📄 Documentos / Verificação', keywords: ['documento', 'verificacao', 'verificar', 'kyc', 'identidade', 'cartao de cidadao', 'comprovativo', 'iban', 'validar', 'validacao', 'conta verificada'],
      answer: () => `<b>Verificação de identidade (KYC)</b><br>Envie em <b>Perfil → Verificação</b>:<br>• <b>Documento de identificação</b> (Cartão de Cidadão ou passaporte) — frente e verso.<br>• <b>Comprovativo de IBAN</b> (documento do banco com o seu nome e IBAN) ou extrato.<br>A verificação demora normalmente <b>entre 24 e 72 horas</b>. Avisamos assim que estiver concluída.` },
    { id: 'levantamento', label: '💸 Levantamentos / Prazos', keywords: ['levantamento', 'levantar', 'saque', 'sacar', 'retirar', 'retirada', 'prazo', 'receber', 'quanto tempo', 'demora', 'pagamento'],
      answer: () => `<b>Levantamentos</b><br>• Valor mínimo: <b>${money(c.minWithdraw ?? 20)}</b>.<br>• Até <b>${money(c.instantWithdraw ?? 200)}</b> é pago <b>na hora</b>; acima disso a equipa decide em <b>24–72 h</b>.<br>• Precisa de ter a <b>conta verificada (KYC)</b> e de ter <b>ganho uma aposta depois do último depósito</b>.<br>• Só um levantamento de cada vez.` },
    { id: 'deposito', label: '➕ Depósitos / Métodos', keywords: ['deposito', 'depositar', 'carregar', 'metodo', 'metodos', 'mbway', 'multibanco', 'cartao', 'pagar', 'como pago', 'apple pay', 'google pay'],
      answer: () => `<b>Depósitos</b><br>• Métodos: <b>${methods}</b>.<br>• Depósito mínimo: <b>${money(c.minDeposit ?? 10)}</b>.<br>• O saldo fica disponível assim que o pagamento é confirmado.` },
    { id: 'apostas', label: '🎯 Apostas', keywords: ['aposta', 'apostar', 'aposta minima', 'odd', 'cotacao', 'bilhete', 'boletim', 'multipla', 'simples', 'valor minimo'],
      answer: () => `<b>Apostas</b><br>• Aposta mínima: <b>${money(c.minStake ?? 0.2)}</b>; máxima: <b>${money(c.maxStake ?? 1000)}</b>.<br>• Escolha as odds nos jogos (vão para o boletim) e finalize em “Apostar”.<br>• Pode fazer apostas simples ou múltiplas.` },
    { id: 'jogos-hoje', label: '⚽ Jogos de hoje / ao vivo', keywords: ['jogos de hoje', 'jogo hoje', 'hoje', 'ao vivo', 'agora', 'que jogos', 'futebol hoje', 'jogos'],
      answer: () => chatFootballToday() },
    { id: 'procurar-desporto', label: '🔎 Procurar equipa / liga', keywords: ['procurar equipa', 'procurar liga', 'equipa', 'time', 'liga', 'ligas', 'campeonato', 'clube', 'noticias', 'noticia'],
      answer: () => 'Escreve aqui o nome da <b>equipa</b> ou <b>liga</b> (ex.: <i>Benfica, Porto, Premier League</i>) e eu mostro os próximos jogos com as odds. Também te dou um atalho para procurares notícias do clube.' },
    { id: 'procurar-jogos', label: '🎰 Jogos do casino', keywords: ['procurar jogo', 'pesquisar jogo', 'encontrar jogo', 'slot', 'slots', 'casino', 'fornecedor', 'big bass', 'aviator', 'gates', 'sweet bonanza', 'roleta'],
      answer: () => '<b>Jogos do casino</b><br>Vá a <b>Casino</b> e use a barra <i>“Procurar jogo ou fornecedor…”</i> no topo — pode filtrar por Slots, Ao Vivo, Crash e por fornecedor. <a href="#/casino" data-help-go>Abrir o Casino →</a>' },
    { id: 'bonus', label: '🎁 Bónus / Free Spins', keywords: ['bonus', 'free spin', 'free spins', 'rodada', 'rodadas', 'promo', 'promocao', 'promocoes', 'giros', 'rollover'],
      answer: () => '<b>Bónus e Free Spins</b><br>Veja as promoções ativas em <b>Promoções</b>. As Free Spins de boas-vindas (quando ativas) dão rodadas grátis ao fazer o 1.º depósito. O saldo de bónus passa a saldo real quando o rollover é cumprido; pedir um levantamento com um bónus ativo cancela o bónus.' },
    { id: 'responsavel', label: '🛡️ Jogo responsável', keywords: ['responsavel', 'limite', 'limites', 'autoexclusao', 'autoexcluir', 'pausa', 'vicio', 'dependencia', 'ajuda'],
      answer: () => '<b>Jogo responsável</b><br>Em <b>Perfil → Jogo responsável</b> pode definir limites e autoexcluir-se por um período. Ajuda: <b>SICAD — Linha Vida 1414</b> (anónima e confidencial).' },
  ];
}
const helpChips = () => `<div class="help-chips">${helpTopics().map((t) => `<button type="button" data-help-topic="${t.id}">${t.label}</button>`).join('')}</div>`;
const HELP_MSG_TTL = 60000; // mensagens somem sozinhas após ~60s
function helpBubble(html, who) {
  const m = $('#helpMsgs'); if (!m) return;
  const d = document.createElement('div'); d.className = `help-b ${who}`; d.innerHTML = html;
  m.appendChild(d); m.scrollTop = m.scrollHeight;
  d._helpTimer = setTimeout(() => {
    d.classList.add('fade-out');
    setTimeout(() => { d.remove(); }, 600);
  }, HELP_MSG_TTL);
}
const helpUser = (t) => helpBubble(esc(t), 'me');
const helpBot = (html) => helpBubble(html, 'bot');
function helpWelcome() { helpBot(`Olá! 👋 Sou o assistente da <b>BET62</b>. Em que posso ajudar? Escolha um tema ou escreva a sua dúvida.${helpChips()}`); }
// Palavras de "recheio" que removemos para descobrir o clube/assunto das notícias.
const NEWS_STOP = ['noticias', 'noticia', 'news', 'novidades', 'novidade', 'novas', 'sobre', 'do', 'da', 'de', 'dos', 'das', 'o', 'a', 'os', 'as', 'para', 'pra', 'no', 'na', 'em', 'ultimas', 'ultima', 'recentes', 'qual', 'quais', 'que', 'ha', 'tem', 'futebol', 'jogo', 'jogos', 'hoje', 'ver', 'quero', 'saber', 'mostra', 'mostrar', 'me'];
function newsTerm(text) {
  const words = helpNorm(text).replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean);
  const kept = words.filter((w) => !NEWS_STOP.includes(w));
  // Mantém a grafia original das palavras que sobraram, se possível.
  const orig = text.trim().split(/\s+/).filter((w) => kept.includes(helpNorm(w).replace(/[^\p{L}\p{N}]/gu, '')));
  const term = (orig.join(' ') || kept.join(' ')).trim();
  return term.length >= 2 ? term : 'futebol Portugal';
}
function helpAnswer(text) {
  const n = helpNorm(text);
  // Pedido explícito de notícias → busca já as notícias (do clube/assunto), sem cair no atalho de ajuda.
  if (/notici|news|novidade/.test(n)) {
    const t = newsTerm(text);
    const games = chatSearchGames(t);
    if (games.length) helpBot(`<b>Próximos jogos de “${esc(t)}”:</b>${games.map(chatMatchLine).join('')}`);
    helpNews(t); return;
  }
  let best = null, score = 0;
  for (const t of helpTopics()) { const s = t.keywords.reduce((a, k) => a + (n.includes(helpNorm(k)) ? 1 : 0), 0); if (s > score) { score = s; best = t; } }
  if (best && score > 1) { helpBot(best.answer()); return; }
  const term = text.trim();
  // A team or league name → show its games (with odds) and real recent news about the club.
  const games = chatSearchGames(text);
  if (games.length) { helpBot(`<b>Encontrei ${games.length} jogo(s) para “${esc(term)}”:</b>${games.map(chatMatchLine).join('')}`); helpNews(term); return; }
  if (best && score > 0) { helpBot(best.answer()); return; }
  helpBot(`Não encontrei jogos para “${esc(term)}”. Vou ver se há notícias 👇`); helpNews(term);
}
function helpSupport() {
  const sup = state.config?.supportEmail;
  if (sup) { window.location.href = `mailto:${sup}?subject=${encodeURIComponent('Pedido de ajuda — BET62')}`; return; }
  const ph = state.config?.supportPhone;
  toast('Suporte', ph ? `Contacte o suporte: ${ph}` : 'Veja os contactos em Perfil → Suporte.');
}
function helpToggle(open) {
  const p = $('#helpPanel'); if (!p) return;
  const show = open === undefined ? !p.classList.contains('on') : open;
  p.classList.toggle('on', show);
  p.setAttribute('aria-hidden', show ? 'false' : 'true');
  $('#helpFab')?.classList.toggle('hidden', show);
  if (show && !$('#helpMsgs').children.length) helpWelcome();
  if (show) setTimeout(() => $('#helpText')?.focus(), 60);
}
function mountHelp() {
  if ($('#helpWidget')) return;
  const el = document.createElement('div');
  el.id = 'helpWidget';
  el.classList.add('hidden'); // o assistente só aparece na página de Perfil (ver render())
  el.innerHTML = `<button id="helpFab" class="help-fab" aria-label="Ajuda e dúvidas — assistente">
      <svg class="help-fab-bot" viewBox="0 0 80 80" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="hbHead" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3f7fb"/><stop offset="1" stop-color="#b4c0cf"/></linearGradient>
          <linearGradient id="hbEye" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8bf2c0"/><stop offset="1" stop-color="#17c268"/></linearGradient>
        </defs>
        <line x1="40" y1="9" x2="40" y2="20" stroke="#8e9bad" stroke-width="3" stroke-linecap="round"/>
        <circle cx="40" cy="8" r="4.5" fill="url(#hbEye)"/>
        <rect x="8" y="36" width="7" height="17" rx="3.5" fill="#9aa7b8"/>
        <rect x="65" y="36" width="7" height="17" rx="3.5" fill="#9aa7b8"/>
        <rect x="14" y="20" width="52" height="46" rx="17" fill="url(#hbHead)" stroke="#5b6775" stroke-width="2"/>
        <rect x="21" y="28" width="38" height="30" rx="13" fill="#0f1b26"/>
        <circle cx="31" cy="43" r="6" fill="url(#hbEye)"/><circle cx="47" cy="43" r="6" fill="url(#hbEye)"/>
        <circle cx="29" cy="41" r="1.8" fill="#eafff4"/><circle cx="45" cy="41" r="1.8" fill="#eafff4"/>
        <rect x="31" y="51" width="18" height="3.4" rx="1.7" fill="#1f8f5a" opacity=".85"/>
      </svg>
      <span class="help-fab-tip">Ajuda</span></button>
    <section id="helpPanel" class="help-panel" aria-hidden="true" aria-label="Assistente de ajuda">
      <header class="help-head"><span class="help-dot"></span><div class="help-title"><b>Assistente BET62</b><small>Dúvidas com resposta imediata</small></div><button class="help-x" aria-label="Fechar">✕</button></header>
      <div class="help-msgs" id="helpMsgs"></div>
      <form class="help-input" id="helpForm"><input id="helpText" placeholder="Escreva a sua dúvida…" autocomplete="off" maxlength="200"><button class="help-send" aria-label="Enviar">➤</button></form>
      <div class="help-foot"><button type="button" class="help-support" id="helpSupport">✉️ Falar com o suporte</button></div>
    </section>`;
  document.body.appendChild(el);
  $('#helpFab').addEventListener('click', () => helpToggle());
  $('.help-x', el).addEventListener('click', () => helpToggle(false));
  $('#helpSupport').addEventListener('click', helpSupport);
  $('#helpForm').addEventListener('submit', (e) => { e.preventDefault(); const t = $('#helpText').value.trim(); if (!t) return; helpUser(t); $('#helpText').value = ''; setTimeout(() => helpAnswer(t), 180); });
  $('#helpMsgs').addEventListener('click', (e) => {
    // An internal link (a match, the casino, the sports page): open it and close the chat.
    const link = e.target.closest('a[data-help-go]');
    if (link && (link.getAttribute('href') || '').startsWith('#/')) { helpToggle(false); return; }
    const b = e.target.closest('[data-help-topic]'); if (!b) return;
    const top = helpTopics().find((x) => x.id === b.dataset.helpTopic); if (!top) return;
    helpUser(top.label.replace(/^\S+\s/, '')); setTimeout(() => helpBot(top.answer()), 180);
  });
}

function bindChrome() {
  mountHelp();
  $('#loginBtn').addEventListener('click', () => openAuth('login'));
  $('#registerBtn').addEventListener('click', () => openAuth('register'));
  $('#searchBtn').addEventListener('click', openSearch);
  $('#casinoSearchBtn').addEventListener('click', () => toggleCasinoSearch());
  $('#casinoSearchClose').addEventListener('click', () => toggleCasinoSearch(false));
  $('#menuBtn').addEventListener('click', () => setSideMenu(!$('#leftSidebar').classList.contains('open')));
  $('#closeMenu').addEventListener('click', () => setSideMenu(false));
  // Computer: the left menu sticks once its end is in view (see .side-sticky): its top is the top bar's
  // bottom when it fits in the window, else as far up as needed for its last link to show.
  const sticky = $('#sideSticky');
  const placeSide = () => {
    const topbar = $('.topbar')?.offsetHeight || 68;
    const gap = 18;
    const top = Math.min(topbar + gap, window.innerHeight - sticky.offsetHeight - gap);
    document.documentElement.style.setProperty('--side-top', `${Math.round(top)}px`);
  };
  new ResizeObserver(placeSide).observe(sticky);
  window.addEventListener('resize', placeSide);
  placeSide();
  // A swipe to the left on the open menu closes it.
  const side = $('#leftSidebar');
  let touch = null;
  side.addEventListener('touchstart', (e) => { const t = e.touches[0]; touch = { x: t.clientX, y: t.clientY }; }, { passive: true });
  side.addEventListener('touchend', (e) => {
    if (!touch) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touch.x;
    const dy = t.clientY - touch.y;
    touch = null;
    if (dx < -60 && Math.abs(dx) > Math.abs(dy) * 1.5) setSideMenu(false);
  }, { passive: true });
  $('#slipFab').addEventListener('click', () => setSlipOpen(true));
  $('#closeSlip').addEventListener('click', () => setSlipOpen(false));
  $('#clearBets').addEventListener('click', () => { state.slip = []; state.builder = null; saveSlip(); autoMode(); syncSelectedButtons(); renderSlip(); });
  $('#placeBet').addEventListener('click', placeBet);
  $$('.bet-tabs button').forEach((b) => b.addEventListener('click', () => {
    if (state.builder) return; // a bet builder is one bet
    state.mode = b.dataset.tab;
    try { localStorage.setItem('classicbet_mode_touched', '1'); } catch { /* ignore */ }
    renderSlip();
  }));
  $$('.quick-stakes button').forEach((b) => b.addEventListener('click', () => { $('#stake').value = b.dataset.stake; renderSlip(); }));
  $('#balanceBtn').addEventListener('click', () => openWalletModal('deposit'));
  $('#fbSwitch').addEventListener('click', () => {
    // Real money ↔ free bet: the one that expires first, or the next one when the player switches again.
    state.freebetId = chosenFreebet() ? null : usableFreebets()[0]?.id ?? null;
    renderSlip();
  });
  $('#modalBackdrop').addEventListener('click', (e) => { if (e.target.id === 'modalBackdrop') closeModal(); });
  // Enter applies the casino search and closes the phone menu.
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && ['casinoSearch', 'casinoHeaderSearch'].includes(e.target.id)) {
      e.target.blur();
      if (e.target.id === 'casinoSearch') setSideMenu(false);
    }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeModal(); setSlipOpen(false); const big = $('.expanded'); if (big) toggleExpand(big); } });
  window.addEventListener('hashchange', () => { state.profileCollapsed = false; render(); visitBeacon(true); });
  visitBeacon(true);
  // While the page is open and in view: a heartbeat a minute (who is on the site now, admin → Painel).
  setInterval(() => { if (!document.hidden) visitBeacon(false); }, 60_000);
  // The bottom bar (and the top menu): the tab lights up and the page changes as soon as it is touched,
  // not when the finger lifts.
  document.addEventListener('pointerdown', (e) => {
    const a = e.target.closest?.('.mobile-nav a[href], .topnav a[href]');
    if (!a || e.button > 0) return;
    $$('[data-route]').forEach((x) => x.classList.toggle('active', x.dataset.route === a.dataset.route));
    const hash = a.getAttribute('href');
    if (hash.startsWith('#') && location.hash !== hash) requestAnimationFrame(() => { location.hash = hash; });
  }, { passive: true });
  // A game touched (or hovered): its page starts loading before the tap ends.
  const ahead = (ev) => { const id = Number(ev.target.closest?.('[data-open]')?.dataset.open); if (id > 0 && state.match.id !== id) prefetchMatch(id); };
  document.addEventListener('pointerdown', ahead, { passive: true });
  // With a mouse, only a game the pointer rests on (not every card it crosses).
  let hover = null;
  document.addEventListener('mouseover', (ev) => {
    clearTimeout(hover);
    hover = setTimeout(() => ahead(ev), 150);
  }, { passive: true });
  // Phone / installed app: the page never zooms (Safari ignores user-scalable=no, so pinches are stopped here;
  // double taps are stopped by touch-action in the CSS, focusing a field by 16px text).
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  // The profile is a side menu on a computer and an accordion on a phone: redrawn when that changes.
  matchMedia('(max-width: 760px)').addEventListener('change', () => { if (currentRoute().page === 'perfil') render({ keepScroll: true }); });
  // The live widget sits above the slip on wide screens and inside the match page on narrow ones.
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (currentRoute().page === 'jogo') mountLiveWidget(); }, 150);
  });
}

// ---------- match page (#/jogo/<id>): markets, statistics, 2D tracker, live stream ----------

const SITUATION_LABEL = {
  dangerous_attack: 'Ataque perigoso', attack: 'Ataque', possession: 'Posse de bola', safe: 'Posse segura',
  goal: 'GOLO!', corner: 'Canto', freekick: 'Livre', throwin: 'Lançamento lateral', offside: 'Fora de jogo',
  goalkeeper_saved: 'Defesa do guarda-redes', shotoffwoodwork: 'Bola no ferro',
  goalkick: 'Pontapé de baliza', penalty: 'Penálti', shot: 'Remate', halftime: 'Intervalo', var: 'Revisão VAR',
};
const INCIDENT_ICON = { goal: '⚽', yellow: '🟨', red: '🟥', sub: '🔁', var: '📺' };
const ACTION_LABEL = {
  pass: 'Passe', take_on: 'Drible', tackle: 'Desarme', interception: 'Interceção', save: 'Defesa', clearance: 'Alívio',
  miss: 'Remate ao lado', post: 'Bola no poste', attempt_saved: 'Remate defendido', goal: '⚽ Golo', temp_goal: 'Possível golo',
  temp_attempt: 'Remate', foul: 'Falta', out: 'Bola fora', corner_awarded: 'Canto', offside_pass: 'Fora de jogo', card: 'Cartão',
  player_off: 'Substituição (sai)', player_on: 'Substituição (entra)', ball_recovery: 'Recuperação', dispossessed: 'Perda de bola',
  aerial: 'Duelo aéreo', challenge: 'Disputa', keeper_pickup: 'Guarda-redes agarra', penalty_faced: 'Penálti', period_start: 'Início do período',
  period_end: 'Fim do período', deleted_event: 'Lance anulado', rescinded_card: 'Cartão anulado',
  shot_on_target: 'Remate à baliza', shot_off_target: 'Remate para fora', substitution: 'Substituição',
};

function leaveMatch() {
  const m = state.match;
  m.es?.close();
  clearInterval(m.timer);
  stopRapid();
  clearTimeout(m.clipTimer);
  drop3D(); dropCourt3D(); dropBetby();
  Object.assign(m, { score: null, kickoff: null, cornerWatch: null, clipGate: null, clipToken: null, clipTimer: null, clipHold: null });
  Object.assign(m, { id: null, data: null, extras: null, insights: null, picks: null, statTab: 'aovivo', tab: 'mercados', cat: 'todos', view: 'tracker', es: null, courtAsked: false, courtFailed: false, timer: null, ball: null, prevBall: null, actions: [], live: null, streaming: false, widget: null, widgetKind: null, streamEl: null, streamKey: null, momHalf: 'auto' });
  clearTimeout(m.streamTimer);
  // The mini-field slots are JS-managed and kept across refreshes (data-keep), so clear them by hand when
  // the match is left or swapped — otherwise the previous game's field would linger until the new one mounts.
  $('#sideTracker')?.replaceChildren();
  $('#content #trackerInline')?.replaceChildren();
}

// A match page read ahead: when the finger touches a game (or the mouse rests on it), its page is
// already on its way, so opening it shows everything at once. Kept a few seconds only.
const prefetched = new Map(); // id → { at, promise }
const betbyWarm = new Map(); // id → last warm (ms): throttle the player-market pre-fetch
function prefetchMatch(id) {
  // Football player markets too: warm them on tap/hover so the "Marcador" tab is already filled on open.
  // The server holds the answer ~12 s and api() de-dupes in-flight GETs, so the real load reads it at once.
  const ev = state.events.find((x) => x.id === id);
  if (!ev || ev.sport === 'futebol') {
    const last = betbyWarm.get(id);
    if (!last || Date.now() - last > 8_000) {
      betbyWarm.set(id, Date.now());
      api(`/api/events/${id}/betby-markets`).catch(() => {});
      if (betbyWarm.size > 40) betbyWarm.delete(betbyWarm.keys().next().value);
    }
  }
  const hit = prefetched.get(id);
  if (hit && Date.now() - hit.at < 8_000) return;
  const promise = api(`/api/events/${id}`);
  promise.catch(() => prefetched.delete(id));
  prefetched.set(id, { at: Date.now(), promise });
  if (prefetched.size > 20) prefetched.delete(prefetched.keys().next().value);
}
function takePrefetched(id) {
  const hit = prefetched.get(id);
  prefetched.delete(id);
  return hit && Date.now() - hit.at < 8_000 ? hit.promise : null;
}

/**
 * The match page before its own answer arrives: the game as the lists already have it (teams,
 * score, clock, main market), so the page shows at once; the full page replaces it in a moment.
 */
function matchFromList(id) {
  const e = state.events.find((x) => x.id === id);
  if (!e) return null;
  const main = e.selections[0]?.market || '1x2';
  return { ...e, partial: true, markets: e.selections.length ? [{ market: main, name: main === 'ml' ? 'Vencedor' : 'Resultado final', selections: e.selections }] : [] };
}

async function loadMatch(id, { quiet = false } = {}) {
  try {
    const { event, pending } = await (takePrefetched(id) || api(`/api/events/${id}`));
    if (state.match.id !== id) return;
    // The full markets were still on their way: ask again in a second.
    if (pending) setTimeout(() => { if (state.match.id === id) loadMatch(id, { quiet: true }); }, 1_000);
    const wasLive = state.match.data?.status === 'live';
    // Tennis: the live board (sets, point) from the stream stays when the polled event has none yet.
    if (event.sport === 'tenis' && !event.tennis && state.match.data?.id === event.id && state.match.data.tennis) event.tennis = state.match.data.tennis;
    state.match.data = event;
    noteScore(event);
    // The goal held on the pitch until betting opens again (the goal suspended it).
    const open = [...(event.selections || []), ...(event.markets || []).flatMap((x) => x.selections || [])].some((x) => x.active);
    if (state.match.clipHold && marketsReopened(state.match.clipHold, open)) state.match.clipHold.release();
    if (event.status !== 'scheduled') loadMatchExtras(id);
    if (event.sport === 'futebol' && !state.match.insights) loadMatchInsights(id);
    if (event.sport === 'futebol' && event.status === 'scheduled' && !state.match.picks) loadMatchPicks(id);
    if (event.status === 'live' && (!wasLive || !state.match.es)) startMatchStream(id);
    renderSlip();
    if (currentRoute().page === 'jogo') render({ keepScroll: true });
  } catch (err) {
    if (!quiet) toast('Jogo', err.message, 'error');
  }
}

async function loadMatchExtras(id) {
  try {
    const extras = await api(`/api/events/${id}/stats`);
    if (state.match.id !== id) return;
    state.match.extras = extras;
    if (currentRoute().page === 'jogo' && state.match.tab !== 'tracker') render({ keepScroll: true });
  } catch { /* extras are optional */ }
}

// Head-to-head, league table and last five games (GOAL API); asked once per match page.
/** "Melhores escolhas": the match's boosted ready-made builders (shown above its markets). */
async function loadMatchPicks(id) {
  state.match.picks = [];
  try {
    const { picks } = await api(`/api/events/${id}/picks`);
    if (state.match.id !== id) return;
    state.match.picks = picks;
    if (picks.length && currentRoute().page === 'jogo' && state.match.tab !== 'estatisticas') render({ keepScroll: true });
  } catch { /* the page works without them */ }
}

const ICON_ROCKET = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2c.8-.8.8-2.2 0-3s-2.2-.8-3 0z"/><path d="M12 15l-3-3a22 22 0 0 1 2-4A12.9 12.9 0 0 1 22 2c0 2.7-.8 7.5-6 11a22 22 0 0 1-4 2z"/><path d="M9 12H4s.5-3 2-4c1.6-1.1 5 0 5 0M12 15v5s3-.5 4-2c1.1-1.6 0-5 0-5"/></svg>';

function pickCard(p, i) {
  return `<div class="pick-card${p.super ? ' super' : ''}">
    <div class="pick-top"><span class="pick-ribbon${p.super ? ' super' : ''}">${ICON_ROCKET}${p.pct}% ${p.super ? 'SUPER BOOST' : 'BOOST'}</span>
      ${p.popular ? `<span class="pick-hot">🔥 ${esc(p.popular)}</span>` : ''}</div>
    <ul class="pick-legs">${p.legs.map((l) => `<li><span>${esc(l.marketName)} - </span><b>${esc(l.label)}</b></li>`).join('')}</ul>
    <button class="pick-btn" data-pick="${i}"><s>${fmtOdds(p.odds)}</s><b>${fmtOdds(p.boosted)}</b></button>
  </div>`;
}
function picksSection() {
  const p = state.match.picks;
  return p?.length ? `<section class="picks-section"><h2 class="picks-title">MELHORES ESCOLHAS</h2>${carousel('picksCar', p.map(pickCard))}</section>` : '';
}
/** A card of "Melhores escolhas" into the slip, as a builder with its boost. */
function addPick(i) {
  const e = state.match.data;
  const p = state.match.picks?.[i];
  if (!e || !p) return;
  if (state.slip.length || state.builder) toast('Boletim', 'A melhor escolha substituiu as seleções anteriores.');
  state.slip = [];
  state.builder = { eventId: e.id, match: `${tname(e, 'home')} × ${tname(e, 'away')}`, competition: e.competition, startTime: e.startTime, legs: p.legs.map((l) => ({ ...l })), boost: { key: p.key, pct: p.pct } };
  saveSlip(); syncSelectedButtons(); renderSlip(); setSlipOpen(true);
}

async function loadMatchInsights(id) {
  state.match.insights = { loading: true };
  try {
    const insights = await api(`/api/events/${id}/insights`);
    if (state.match.id !== id) return;
    state.match.insights = insights;
    if (currentRoute().page === 'jogo' && state.match.tab === 'estatisticas') render({ keepScroll: true });
  } catch { if (state.match.id === id) state.match.insights = {}; }
}

function startMatchStream(id) {
  const m = state.match;
  m.es?.close();
  if (typeof EventSource !== 'function') return;
  const es = new EventSource(`/api/events/${id}/live`);
  m.es = es;
  const on = (type, fn) => es.addEventListener(type, (ev) => { try { fn(JSON.parse(ev.data)); } catch { /* bad frame */ } });
  on('snapshot', (s) => {
    m.streaming = !!s.following;
    if (s.event) applyLiveEvent(s.event, { quiet: true });
    for (const d of s.livedata || []) pushBall(d);
    // Opened during a corner: its kick still plays the clip (older frames never do).
    m.cornerWatch = createCornerWatch();
    if (m.ball?.situation === 'corner') m.cornerWatch.frame(m.ball);
    m.prevBall = null;
    m.actions = (s.actions || []).slice(-15);
    if (s.analytics) m.analytics = s.analytics;
    updateTracker();
    updateActionsList();
  });
  on('event', (e) => { applyLiveEvent(e); refreshDashboard(); });
  on('analytics', (a) => { m.analytics = a; refreshDashboard(); });
  on('livedata', (d) => {
    const before = m.ball;
    pushBall(d);
    if (d.situation !== 'goal') m.kickoff = null;
    // The goal celebration holds until the game goes again.
    const hold = m.clipHold;
    if (hold) {
      if (d.situation === 'goal') hold.sawGoal = true;
      hold.var?.(d.situation === 'var');
      if (restartSeen(hold, d.situation, Date.now())) hold.release();
    }
    updateTracker();
    // A goal, or a corner being taken (the kick, not the award): the 3D clip over the pitch.
    m.cornerWatch ||= createCornerWatch();
    if (situationClip(before, d) === 'goal') { m.cornerWatch.reset(); celebrateGoal(d.side); return; }
    const corner = m.cornerWatch.frame(m.ball);
    if (corner) { playClip(corner); return; }
    // Outros lances: toca o clipe próprio quando a situação muda (lateral, livre, penálti, baliza, fora de jogo).
    const sit = d.situation;
    if (sit && sit !== before?.situation && SITUATION_CLIP[sit]) playClip(SITUATION_CLIP[sit]);
  });
  on('action', (a) => {
    m.actions.push(a); m.actions = m.actions.slice(-15); updateActionsList();
    if (a?.type === 'card') flashCard(a.team, a.card || a.color || a.cardColor);
    else if (a?.type === 'shot_on_target') playClip('shot'); // "remate" à baliza
  });
  on('odds', () => loadMatch(id, { quiet: true }));
  // No stream (match not covered by the live socket): the page keeps polling instead.
  es.onerror = () => { if (es.readyState === EventSource.CLOSED) m.es = null; };
}

/** The live dashboard follows the match while it is open (at most once a second). */
let dashAt = 0;
function refreshDashboard() {
  const m = state.match;
  if (currentRoute().page !== 'jogo' || m.tab !== 'estatisticas' || m.statTab !== 'aovivo') return;
  if (Date.now() - dashAt < 1000) return;
  dashAt = Date.now();
  render({ keepScroll: true });
}

function applyLiveEvent(e, { quiet = false } = {}) {
  const d = state.match.data;
  if (!d) return;
  const scored = d.homeScore !== e.homeScore || d.awayScore !== e.awayScore;
  d.homeScore = e.homeScore;
  d.awayScore = e.awayScore;
  noteScore(d, { quiet });
  d.clock = e.clock || d.clock;
  if (e.server) d.server = e.server;
  state.match.live = e.stats || state.match.live;
  const score = $('#matchScore');
  if (score) score.textContent = `${d.homeScore ?? 0} - ${d.awayScore ?? 0}`;
  const clock = $('#matchClock span');
  if (clock) clock.textContent = d.sport === 'tenis' ? d.clock || '' : clockLabel(d);
  const w = state.match.widget;
  if (w && state.match.widgetKind === 'football') {
    $('#trkHomeScore', w).textContent = d.homeScore ?? 0;
    $('#trkAwayScore', w).textContent = d.awayScore ?? 0;
    $('#trkClock', w).textContent = d.clock || '';
  }
  if (scored && d.sport === 'futebol') {
    toast('Golo!', `${d.home} ${d.homeScore} - ${d.awayScore} ${d.away}`);
    loadMatch(d.id, { quiet: true }); // markets were suspended; fetch their new state
  } else if (scored && d.sport === 'tenis') toast('Set', `${d.home} ${d.homeScore} - ${d.awayScore} ${d.away}`);
  if (d.sport === 'tenis') {
    if (e.point !== undefined || e.sets) d.tennis = { set: e.sets?.length || d.tennis?.set || 1, point: e.point ?? null, server: e.server ?? null, sets: e.sets || d.tennis?.sets || [] };
    updateServe(d);
    updateTennisCourt();
    const cell = $('#matchTennis');
    if (cell) cell.innerHTML = tennisLiveCell(d);
  }
}

/** Tennis: who is serving, from the live frames. */
function updateServe(e) {
  $$('[data-serve]').forEach((el) => el.classList.toggle('serving', el.dataset.serve === e.server));
}

/**
 * Ball fixes arrive "attacking left→right" for the side in possession (provider docs), so on our
 * fixed pitch — home attacking left→right — an away fix is mirrored on both axes.
 */
function toPitch(p, side) {
  if (p?.x === null || p?.x === undefined || p?.y === null || p?.y === undefined) return null;
  const clamp = (v) => Math.max(1, Math.min(99, Number(v)));
  return side === 'away' ? { x: clamp(100 - p.x), y: clamp(100 - p.y) } : { x: clamp(p.x), y: clamp(p.y) };
}

function pushBall(d) {
  const m = state.match;
  const spot = toPitch(d, d.side);
  if (!spot) {
    m.ball = { ...(m.ball || {}), situation: d.situation, side: d.side, commentary: d.commentary };
    return;
  }
  m.prevBall = m.ball?.x !== undefined && m.ball?.x !== null ? { x: m.ball.x, y: m.ball.y } : null;
  m.ball = { ...d, ...spot };
}

function matchPage(sub) {
  const id = Number(sub);
  const m = state.match;
  if (!Number.isInteger(id) || id <= 0) return '<div class="panel empty">Jogo não encontrado.</div>';
  if (m.id !== id) {
    leaveMatch();
    m.id = id;
    m.data = matchFromList(id);
    m.betby = null;
    setTimeout(() => loadMatch(id));
    setTimeout(() => loadBetbyMarkets(id));
    // Markets and score keep refreshing while the page is open (the stream adds real time on top).
    m.timer = setInterval(() => {
      if (document.hidden || state.match.id !== id) return;
      const live = state.match.data?.status === 'live';
      loadMatch(id, { quiet: true });
      if (live) loadMatchExtras(id);
    }, 5_000);
  }
  const e = m.data;
  if (!e) return '<div class="loading">A carregar o jogo…</div>';

  const live = e.status === 'live';
  // With the embedded mini-court (ténis/críquete), the widget already shows the score/sets/point below,
  // so drop the redundant score header on top of the match page (the live-list event cards keep theirs).
  const courtEmbed = live && !!e.court;
  const center = courtEmbed
    ? ''
    : live
    ? `<div class="match-score" id="matchScore">${e.homeScore ?? 0} - ${e.awayScore ?? 0}</div>${e.sport === 'tenis' ? `<div class="tn-sets" id="matchClock"><span>${esc(e.clock || '')}</span></div>` : `<div class="live-clock big" id="matchClock"><i class="pulse-dot"></i><span>${esc(clockLabel(e))}</span></div>`}
       ${e.sport === 'tenis' ? `<div class="tn-cell tn-hero" id="matchTennis">${tennisLiveCell(e)}</div>` : ''}`
    : e.status === 'finished'
      ? `<div class="match-score">${e.homeScore} - ${e.awayScore}</div><div class="muted">Terminado</div>`
      : `<div class="match-kickoff">${esc(fmtWhen(e.startTime))}</div><div class="muted">${esc(new Date(e.startTime).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' }))}</div>`;
  const football = e.sport === 'futebol';
  const tabs = [['mercados', 'Mercados'], ['estatisticas', 'Estatísticas']];
  if (!tabs.some(([k]) => k === m.tab)) m.tab = 'mercados';
  const body = m.tab === 'estatisticas' ? (football ? matchStatsView(e) : sportStatsView(e)) : marketsView(e);

  // The league's emblem, large and faint behind the match (its own logo, else the official one by name).
  const leagueId = !e.leagueLogo ? leagueLogoId({ sport: e.sport, name: e.competition, country: compCountry(e) }) : null;
  // Any other league (every sport with league logos): looked up by name on the server, kept there.
  const heroLogo = e.leagueLogo || (leagueId ? `/league-logo/${leagueId}`
    : e.sport === 'futebol' || LOGO_SPORTS.has(e.sport) ? `/league-logo/0?s=${encodeURIComponent(e.sport)}&n=${encodeURIComponent(e.competition)}&c=${encodeURIComponent(compCountry(e) || '')}` : '');
  return `<a class="back-link" href="#/${live ? 'ao-vivo' : 'desporto'}">‹ Voltar</a>
    <section class="match-hero">
      <div class="match-comp">${heroLogo ? `<span class="league-logo" data-sport-icon="${esc(e.sport)}"><img class="league-img${e.sport === 'futebol' ? sponsorCut(e.competition) : ''}" src="${esc(heroLogo)}" alt=""></span>` : sportBadge(e.sport)} ${esc(e.competition)}</div>
      ${e.outright ? `<div class="match-teams outright-hero"><strong>${esc(e.home)}</strong><span>${esc(fmtWhen(e.startTime))}</span></div>` : `<div class="match-teams">
        <div class="match-team">${sideBadge(e, 'home', 'big')}<strong>${esc(tname(e, 'home'))}${redCard(e, 'home')}${e.sport === 'tenis' && live ? ' <i class="serve-dot" data-serve="home" title="Ao serviço"></i>' : ''}</strong>${favStar(isFavTeam(e.sport, e.home), 'fav-team', favTeamKey(e.sport, e.home), tname(e, 'home'))}</div>
        <div class="match-center">${center}</div>
        <div class="match-team">${sideBadge(e, 'away', 'big')}<strong>${esc(tname(e, 'away'))}${redCard(e, 'away')}${e.sport === 'tenis' && live ? ' <i class="serve-dot" data-serve="away" title="Ao serviço"></i>' : ''}</strong>${favStar(isFavTeam(e.sport, e.away), 'fav-team', favTeamKey(e.sport, e.away), tname(e, 'away'))}</div>
      </div>`}
      <div id="trackerInline" class="tracker-inline" data-keep></div>
    </section>
    <div class="match-views">
      ${live ? `<button class="${m.view === 'stream' ? 'active' : ''}${hasTv(e) ? '' : ' none'}" data-match-view="stream" title="${hasTv(e) ? 'Transmissão ao vivo' : 'Sem transmissão para este jogo'}">${ICON_PLAY}<span>Live</span></button>
      <button class="${m.view !== 'stream' ? 'active' : ''}" data-match-view="tracker" title="Tracker">${ICON_PITCH}<span>Tracker</span></button>` : ''}
      <button class="${m.tab === 'estatisticas' ? 'active' : ''}" data-match-tab="${m.tab === 'estatisticas' ? 'mercados' : 'estatisticas'}" title="${m.tab === 'estatisticas' ? 'Voltar aos mercados' : 'Estatísticas do jogo'}">${ICON_STATS}<span>Estatísticas</span></button>
    </div>
    ${m.tab === 'estatisticas' ? '<button class="stats-back" data-match-tab="mercados">‹ Voltar aos mercados</button>' : ''}
    ${e.status === 'finished' || e.status === 'cancelled' ? afterMatchSection(e) : ''}
    <div class="match-body">${body}</div>
    ${footer()}`;
}

/** A game that is over: other games to bet on now — live ones of the same sport first, then other live, then the next ones. */
function afterMatchSection(e) {
  const pool = state.events.filter((x) => x.id !== e.id && !x.outright);
  const live = pool.filter((x) => x.status === 'live').sort((a, b) => (Number(b.sport === e.sport) - Number(a.sport === e.sport)) || liveRank(a, b));
  const next = pool.filter((x) => x.status === 'scheduled' && x.sport === e.sport).sort(byPriority).slice(0, 6);
  const list = [...live.slice(0, 8), ...next].slice(0, 10);
  if (!list.length) return '';
  return `<section class="section after-match"><div class="after-pills"><span class="pill-done">Jogo terminado</span>
      <a class="pill-go" href="#/${live.length ? 'ao-vivo' : 'desporto'}">${live.length ? '<i class="pulse-dot"></i>' : ''}Aposte agora</a></div>
    ${carousel('carAfter', list.map((x) => (x.status === 'live' ? liveCard(x) : matchCard(x))))}</section>`;
}

// BETBY player markets (marcador, 2+, 3+…) that WinHouse does not have, settled by us from GOAL API.
// Kept in state.match.betby and shown under the "Marcador" tab of the match page's market menu.
async function loadBetbyMarkets(id) {
  let data;
  try { data = await api(`/api/events/${id}/betby-markets`); } catch { return; }
  if (state.match.id !== id) return;
  state.match.betby = data?.markets?.length ? data : { markets: [] };
  if (currentRoute().page === 'jogo') render({ keepScroll: true });
}

// The "Marcador" tab body: each player market, split into the two teams (lineups) and ordered by odds.
function betbyMarketsHtml(e) {
  const data = state.match.betby;
  if (!data?.markets?.length) return '';
  const teams = data.teams || {};
  const byOdds = (a, b) => a.odds - b.odds;
  const inSlipBetby = (marketId, player) => state.slip.some((s) => s.betby && s.eventId === e.id && String(s.betby.marketId) === String(marketId) && s.betby.player === player);
  const btn = (mk, o) => `<button class="bp-out${inSlipBetby(mk.marketId, o.player) ? ' on' : ''}" data-bp data-k="${esc(mk.kind)}" data-m="${esc(mk.marketId)}" data-p="${esc(o.player)}" data-o="${o.odds}" data-side="${esc(o.side || '')}"><span>${esc(o.player)}</span><b>${o.odds.toFixed(2)}</b></button>`;
  const marketHtml = (mk) => {
    const home = mk.outcomes.filter((o) => o.side === 'home').sort(byOdds);
    const away = mk.outcomes.filter((o) => o.side === 'away').sort(byOdds);
    const rest = mk.outcomes.filter((o) => !o.side).sort(byOdds);
    const cols = (home.length || away.length)
      ? `<div class="bp-cols">
          <div class="bp-col"><div class="bp-team">${esc(teams.home || '')}</div>${home.map((o) => btn(mk, o)).join('')}</div>
          <div class="bp-col"><div class="bp-team">${esc(teams.away || '')}</div>${away.map((o) => btn(mk, o)).join('')}</div>
        </div>${rest.length ? `<div class="bp-outs">${rest.map((o) => btn(mk, o)).join('')}</div>` : ''}`
      : `<div class="bp-outs">${rest.map((o) => btn(mk, o)).join('')}</div>`;
    return `<div class="bp-market"><div class="bp-name">${esc(mk.name)}</div>${cols}</div>`;
  };
  return `<div class="betby-player"><div class="bp-head"><span>Mercados de jogador</span><small>BET62 · combina no mesmo boletim</small></div>${data.markets.map(marketHtml).join('')}</div>`;
}

// Add (or remove) a BETBY player pick to the MAIN betslip, so it combines with WinHouse picks in one ticket.
function addBetbyPick(ds) {
  const e = state.match.data;
  if (!e) return;
  const key = `bb:${e.id}:${ds.m}:${ds.p}`;
  const i = state.slip.findIndex((s) => itemKey(s) === key);
  if (i >= 0) state.slip.splice(i, 1);
  else state.slip.push({
    betby: { eventId: e.id, marketId: ds.m, kind: ds.k, player: ds.p, side: ds.side || null }, odds: Number(ds.o),
    label: ds.p, market: 'betby', marketName: BETBY_KIND_LABEL[ds.k] || ds.k,
    match: `${e.home} vs ${e.away}`, competition: 'Mercado de jogador', eventId: e.id,
  });
  autoMode(); saveSlip(); renderSlip();
  if (currentRoute().page === 'jogo') render({ keepScroll: true });
  if (i < 0) setSlipOpen(true);
}

// Market menu of the match page, in this order. Our own markets by type; the provider's ('x') by name.
const MARKET_CATS = [
  ['todos', 'Todos'], ['principais', 'Principais'], ['golos', 'Golos'], ['handicap', 'Handicap'], ['equipa', 'Equipa'],
  ['combinadas', 'Combinadas'], ['resultados', 'Resultados'], ['periodos', 'Períodos'], ['especiais', 'Especiais'],
  ['marcadores', 'Marcadores'], ['cantos', 'Cantos e cartões'],
];
const CAT_BY_MARKET = {
  '1x2': 'principais', dc: 'principais', dnb: 'principais', ml: 'principais',
  ou: 'golos', btts: 'golos', oe: 'golos', gou: 'golos', goe: 'golos',
  hcp: 'handicap', ghcp: 'handicap', tou: 'equipa', cs: 'resultados',
  pw: 'periodos', pou: 'periodos', phcp: 'periodos', poe: 'periodos', pbtts: 'periodos',
};
const CAT_BY_NAME = [
  ['cantos', /corner|card|booking|canto|cart[aã]o/],
  ['marcadores', /scorer|player|marcador|jogador/],
  ['periodos', /\b(half|halves|quarter|period|set|innings?)\b|intervalo|parte\b|tempo\b/],
  ['combinadas', /&|\+|\band\b|combo|\be\b.*\b(total|golos)/],
  ['handicap', /handicap/],
  ['equipa', /\bteam [12]\b|home team|away team|individual|equipa/],
  ['golos', /goal|total|both|btts|golo|odd|even|multi|will score|exact number/],
  ['resultados', /result|score|exact|margin|winner|draw|1x2|double chance|\bwin/],
];

// Other sports have their own menu: tennis is won by sets and games (no goals, corners or cards),
// basketball by points and quarters, volleyball / table tennis by sets and points.
const SPORT_CATS = {
  tenis: {
    cats: [['todos', 'Todos'], ['principais', 'Principais'], ['sets', 'Sets'], ['jogos', 'Jogos'], ['resultados', 'Resultados exatos'], ['especiais', 'Especiais']],
    // Tennis 'ou' / 'hcp' are counted in sets, 'gou' / 'ghcp' and a set's own totals in games.
    byMarket: { ml: 'principais', '1x2': 'principais', ou: 'sets', hcp: 'sets', pw: 'sets', cs: 'resultados',
      gou: 'jogos', ghcp: 'jogos', oe: 'jogos', goe: 'jogos', tou: 'jogos', pou: 'jogos', phcp: 'jogos', poe: 'jogos' },
    // A set's winner or total is a set market; the match winner ("Vencedor do jogo") a main one.
    byName: [['resultados', /exact|correct score|resultado exato|set score/], ['sets', /\bsets?\b|tie.?break/],
      ['principais', /winner|vencedor|\bwin/], ['jogos', /\bgames?\b|jogos?\b|total|handicap|odd|even/]],
  },
  basquetebol: {
    cats: [['todos', 'Todos'], ['principais', 'Principais'], ['pontos', 'Pontos'], ['handicap', 'Handicap'], ['equipa', 'Equipa'], ['periodos', 'Quartos e partes'],
      ['marcadores', 'Jogadores'], ['especiais', 'Especiais']],
    byMarket: { ml: 'principais', '1x2': 'principais', dnb: 'principais', ou: 'pontos', oe: 'pontos', hcp: 'handicap', tou: 'equipa',
      pw: 'periodos', pou: 'periodos', phcp: 'periodos', poe: 'periodos' },
    byName: [['marcadores', /player|jogador|points? by|rebound|assist/], ['periodos', /quarter|half|period|parte|quarto/],
      ['equipa', /\bteam [12]\b|home team|away team|individual|equipa/], ['handicap', /handicap|spread/], ['pontos', /total|points?|pontos|odd|even/],
      ['principais', /winner|vencedor|money ?line|\bwin|1x2/]],
  },
};
for (const sp of ['voleibol', 'tenismesa', 'badminton']) {
  SPORT_CATS[sp] = {
    cats: [['todos', 'Todos'], ['principais', 'Principais'], ['sets', 'Sets'], ['pontos', 'Pontos'], ['handicap', 'Handicap'], ['resultados', 'Resultados exatos'], ['especiais', 'Especiais']],
    byMarket: { ml: 'principais', '1x2': 'principais', ou: 'pontos', oe: 'pontos', hcp: 'handicap', cs: 'resultados', pw: 'sets', pou: 'sets', phcp: 'sets', poe: 'sets' },
    byName: [['resultados', /exact|correct score|resultado exato|set score/], ['sets', /\bsets?\b/], ['handicap', /handicap/],
      ['pontos', /total|points?|pontos|odd|even/], ['principais', /winner|vencedor|\bwin/]],
  };
}
const catsOf = (sport) => SPORT_CATS[sport] || null;
// Football's menu also serves ice hockey, handball and futsal (goals, periods).
const marketCatsFor = (sport) => catsOf(sport)?.cats || MARKET_CATS;

function marketCat(mk, sport) {
  const own = catsOf(sport);
  if (own) {
    if (mk.market !== 'x') return own.byMarket[mk.market] || 'especiais';
    const name = String(mk.name || '').toLowerCase();
    return own.byName.find(([, re]) => re.test(name))?.[0] || 'especiais';
  }
  if (mk.market !== 'x') return CAT_BY_MARKET[mk.market] || 'especiais';
  const name = String(mk.name || '').toLowerCase();
  return CAT_BY_NAME.find(([, re]) => re.test(name))?.[0] || 'especiais';
}

/** Tracker / video full screen: the browser's full screen where it has one for elements, else a page overlay. */
function toggleExpand(box) {
  if (!box) return;
  if (document.fullscreenElement) { document.exitFullscreen?.(); return; }
  if (box.classList.contains('expanded')) { box.classList.remove('expanded'); document.body.classList.remove('no-scroll'); return; }
  const overlay = () => { box.classList.add('expanded'); document.body.classList.add('no-scroll'); };
  if (box.requestFullscreen) box.requestFullscreen().catch(overlay); else overlay();
}

/** Why this viewer may not watch (signed out / no balance), or null. The server checks the same. */
function streamLock() {
  if (!state.user) return { text: 'Inicie sessão para ver a transmissão ao vivo.', btn: '<button class="primary-btn" data-action="login">Entrar</button>' };
  if (!(Number(state.user.balance) > 0)) return { text: 'Saldo insuficiente. Deposite para ver a transmissão ao vivo.', btn: '<a class="primary-btn" href="#/perfil/carteira">Depositar</a>' };
  return null;
}

const streamLockHtml = (l) => `<span>${ICON_TV}</span><p><strong>${l.text}</strong></p>${l.btn}`;

/** The match's live video box: locked, or waiting for WinHouse's player address (loadStream). */
function streamBox(e) {
  const lock = hasTv(e) ? streamLock() : null;
  if (lock) return `<div class="stream-box empty locked">${streamLockHtml(lock)}</div>`;
  return `<div class="stream-box empty"><span>${ICON_PLAY}</span><p>${hasTv(e) ? 'A abrir a transmissão…' : 'Sem transmissão ao vivo para este jogo.'}</p></div>`;
}

/**
 * Whether a live match may have video: WinHouse says so (e.stream), or, on trial, the RapidAPI
 * streaming source is on and it is football (whether that source has the game is asked on opening).
 */
const hasTv = (e) => !!e && (!!e.stream || (!!state.config?.rapidStream && e.sport === 'futebol' && e.status === 'live'));

// ---- trial video source (RapidAPI): HTTPS HLS streams played here with hls.js (Safari plays HLS itself) ----
let hlsLoading = null;
function loadHlsJs() {
  if (window.Hls) return Promise.resolve(window.Hls);
  if (!hlsLoading) {
    hlsLoading = new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = '/vendor/hls-1.5.20.min.js';
      s.onload = () => ok(window.Hls);
      s.onerror = () => { hlsLoading = null; fail(new Error('hls.js')); };
      document.head.appendChild(s);
    });
  }
  return hlsLoading;
}

// FLV servers play with mpegts.js (also loaded only when needed). Phones without MSE (iPhone) skip them.
let mpegtsLoading = null;
function loadMpegts() {
  if (window.mpegts) return Promise.resolve(window.mpegts);
  if (!mpegtsLoading) {
    mpegtsLoading = new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = '/vendor/mpegts-1.7.3.min.js';
      s.onload = () => ok(window.mpegts);
      s.onerror = () => { mpegtsLoading = null; fail(new Error('mpegts.js')); };
      document.head.appendChild(s);
    });
  }
  return mpegtsLoading;
}

function stopRapid() {
  const r = state.match.rapid;
  if (!r) return;
  clearTimeout(r.watchdog);
  try { r.hls?.destroy(); } catch { /* already gone */ }
  try { r.flv?.destroy(); } catch { /* already gone */ }
  state.match.rapid = null;
}

/** Plays server `i` of the list in the box; on a fatal error, the next one. */
async function playRapid(el, servers, i, why = '') {
  const m = state.match;
  stopRapid();
  if (m.streamEl !== el) return;
  if (i >= servers.length) {
    el.className = 'stream-box empty';
    // The last server's reason, small: what to tell the support when a stream will not open.
    el.innerHTML = `<span>${ICON_PLAY}</span><p>Nenhum servidor desta transmissão abriu. Tente daqui a pouco.</p>${why ? `<small class="muted">${esc(why)}</small>` : ''}`;
    return;
  }
  const r = { servers, i, hls: null, why: '', got: false, since: Date.now() };
  m.rapid = r;
  el.className = 'stream-box rapid';
  // Just the picture: no server buttons or expand square on top (a server that fails gives way to
  // the next one by itself; the player's own controls have full screen).
  el.innerHTML = '<video playsinline controls autoplay muted></video>';
  const video = el.querySelector('video');
  const next = (reason) => {
    if (m.rapid !== r || m.streamEl !== el) return;
    clearTimeout(r.watchdog);
    playRapid(el, servers, i + 1, reason || r.why);
  };
  // A server with no picture in 12 s gives way to the next one; one whose video is still arriving
  // (segments loaded) is given up to 40 s on a slow connection.
  const watch = () => {
    r.watchdog = setTimeout(() => {
      if (r.got && Date.now() - r.since < 40_000) return watch();
      next(r.why || (r.got ? 'o vídeo chega devagar demais' : 'sem resposta do servidor de vídeo'));
    }, r.got ? 8_000 : 12_000);
  };
  watch();
  // Picture ready (even if the browser holds autoplay back: its play button then starts it).
  const ok = () => clearTimeout(r.watchdog);
  video.addEventListener('playing', ok, { once: true });
  video.addEventListener('loadeddata', ok, { once: true });
  if (servers[i].kind === 'flv') {
    try {
      const mpegts = await loadMpegts();
      if (m.rapid !== r || m.streamEl !== el) return;
      if (!mpegts?.isSupported()) throw new Error('mse');
      const flv = mpegts.createPlayer({ type: 'flv', isLive: true, url: new URL(servers[i].url, location.href).href }, { enableWorker: false, liveBufferLatencyChasing: true });
      r.flv = flv;
      flv.on(mpegts.Events.ERROR, (type, detail) => next(`flv: ${type} ${detail || ''}`.trim()));
      flv.attachMediaElement(video);
      flv.load();
      flv.play()?.catch?.(() => {});
    } catch (err) { next(`flv: ${err.message}`); }
    return;
  }
  let Hls = null;
  const startHlsJs = () => startHlsJsFor(m, el, r, video, Hls, next);
  const hlsJs = async () => {
    try { Hls = Hls || await loadHlsJs(); } catch { /* none */ }
    return m.rapid === r && m.streamEl === el && !!Hls?.isSupported();
  };
  const loadNative = (thenHlsJs) => {
    video.src = servers[i].url;
    video.addEventListener('error', async () => {
      const why = `hls nativo: erro ${video.error?.code ?? ''}`.trim();
      // The device's own player could not (e.g. decode error 3): hls.js on the same server next,
      // where the device has it (iOS 17+), before giving up on the server.
      if (thenHlsJs && m.rapid === r && await hlsJs()) { r.why = why; video.removeAttribute('src'); video.load(); return startHlsJs(); }
      next(why);
    }, { once: true });
  };
  // Safari / iOS play HLS themselves (well); elsewhere hls.js, even where the browser says it could
  // (Chrome on Android now does, but chokes on some live streams hls.js plays).
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Safari\//.test(navigator.userAgent) && !/Chrome|Chromium|CriOS|FxiOS|Edg|Android/.test(navigator.userAgent));
  if (apple && video.canPlayType('application/vnd.apple.mpegurl')) return loadNative(true);
  if (!(await hlsJs())) {
    if (m.rapid !== r || m.streamEl !== el) return;
    if (video.canPlayType('application/vnd.apple.mpegurl')) return loadNative(false);
    return next('este navegador não reproduz HLS');
  }
  startHlsJs();
}

/** hls.js for server `r.i` in `video` (the one place the stream is wired to it). */
function startHlsJsFor(m, el, r, video, Hls, next) {
  const servers = r.servers;
  const i = r.i;
  // Ordinary (not low-latency) live streams: 14 s behind the edge (counted in seconds: these hosts
  // declare 6 s segments but send 2 s ones). Closer than that the player ran dry and stuttered;
  // no speeding up (it ate the buffer). Give up on a dead playlist quickly, keep 30 s of buffer.
  const hls = new Hls({
    enableWorker: false, lowLatencyMode: false, liveSyncDuration: 14, liveMaxLatencyDuration: 45, maxBufferLength: 30, backBufferLength: 30,
    manifestLoadingTimeOut: 10000, manifestLoadingMaxRetry: 2, levelLoadingTimeOut: 10000, levelLoadingMaxRetry: 4,
    fragLoadingTimeOut: 20000, fragLoadingMaxRetry: 4,
  });
  r.hls = hls;
  let recovered = false;
  let netTries = 0;
  // Data flowing again: the stream host's hiccup is over.
  const flowing = () => { r.got = true; netTries = 0; };
  hls.on(Hls.Events.FRAG_LOADED, flowing);
  hls.on(Hls.Events.LEVEL_LOADED, () => { netTries = 0; });
  hls.on(Hls.Events.ERROR, (_ev, data) => {
    const code = data?.response?.code;
    r.why = `hls: ${data?.details || data?.type || 'erro'}${code ? ` (${code})` : ''}`;
    if (!data?.fatal) return;
    // A media error (decoding / buffer) is tried once more before giving up on the server.
    if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) { recovered = true; hls.recoverMediaError(); return; }
    // The stream host slow to give the next playlist / segment (it happens mid-match): load again,
    // waiting a little longer each time, rather than dropping a stream that was playing.
    if (data.type === Hls.ErrorTypes.NETWORK_ERROR && r.got && netTries < 6) {
      netTries += 1;
      setTimeout(() => { if (m.rapid === r && m.streamEl === el) hls.startLoad(); }, 1500 * netTries);
      return;
    }
    next(r.why);
  });
  hls.loadSource(servers[i].url);
  hls.attachMedia(video);
}

/** The trial source's streams for this match (/api/live2/:id), or why there are none. */
async function loadRapid(e, el) {
  const m = state.match;
  try {
    const r = await api(`/api/live2/${e.id}`);
    if (m.streamEl !== el) return;
    if (!r.servers?.length) throw new Error('none');
    playRapid(el, r.servers, 0);
  } catch (err) {
    if (m.streamEl !== el) return;
    const reason = err.data?.reason;
    if (reason === 'login' || reason === 'balance') {
      el.className = 'stream-box empty locked';
      el.innerHTML = streamLockHtml(reason === 'login' ? { text: 'Inicie sessão para ver a transmissão ao vivo.', btn: '<button class="primary-btn" data-action="login">Entrar</button>' } : { text: 'Saldo insuficiente. Deposite para ver a transmissão ao vivo.', btn: '<a class="primary-btn" href="#/perfil/carteira">Depositar</a>' });
      return;
    }
    const p = el.querySelector('p');
    if (p) p.textContent = err.status === 404 ? 'Sem transmissão ao vivo para este jogo.' : 'Transmissão indisponível de momento. Tente daqui a pouco.';
  }
}

const streamFrame = (url) => `${expandBtn()}<iframe src="${esc(url)}" title="Transmissão ao vivo" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="no-referrer"></iframe>`;

/**
 * The live video of a game with TV: /api/live/:id gives WinHouse's player address (it expires);
 * asked again a minute before it does, as the book itself does.
 */
async function loadStream(e, el) {
  const m = state.match;
  clearTimeout(m.streamTimer);
  try {
    const r = await api(`/api/live/${e.id}`);
    if (m.streamEl !== el || !r.embed_url) return;
    const frame = el.querySelector('iframe');
    if (frame) { if (frame.src !== r.embed_url) frame.src = r.embed_url; } else { el.classList.remove('empty'); el.innerHTML = streamFrame(r.embed_url); }
    const wait = Math.max(30, Number(r.expires_at) - Date.now() / 1000 - 60) * 1000;
    m.streamTimer = setTimeout(() => { if (m.streamEl === el && el.isConnected) loadStream(e, el); }, Math.min(wait, 30 * 60_000));
  } catch (err) {
    if (m.streamEl !== el) return;
    // Signed out or out of balance (e.g. the session ended): the player goes, the reason shows.
    const reason = err.data?.reason;
    if (reason === 'login' || reason === 'balance') {
      el.className = 'stream-box empty locked';
      el.innerHTML = streamLockHtml(reason === 'login' ? { text: 'Inicie sessão para ver a transmissão ao vivo.', btn: '<button class="primary-btn" data-action="login">Entrar</button>' } : { text: 'Saldo insuficiente. Deposite para ver a transmissão ao vivo.', btn: '<a class="primary-btn" href="#/perfil/carteira">Depositar</a>' });
      return;
    }
    if (el.querySelector('iframe')) return;
    const p = el.querySelector('p');
    if (p) p.textContent = 'Transmissão indisponível de momento. Tente daqui a pouco.';
  }
}

function marketsView(e) {
  // The page as the list had it: its main market now, the others in a moment.
  if (e.partial) return `${e.markets.length ? marketBlocks(e, e.markets) : ''}<div class="panel empty loading-more">A carregar todos os mercados…</div>`;
  const m = state.match;
  const wh = e.markets || [];
  // BETBY player markets (Marcador): their own tab, kept even when WinHouse has no markets (suspended live).
  const betbyMk = state.match.betby?.markets || [];
  const betbyCount = betbyMk.reduce((n, mk) => n + mk.outcomes.length, 0);
  if (!wh.length && !betbyMk.length) {
    return `<div class="panel empty">${e.status === 'live' ? `<span class="odds-state suspended">${isShootout(e) ? 'Desempate por penáltis' : 'Suspenso'}</span>` : 'Ainda não há mercados para este jogo.'}</div>`;
  }
  const counts = new Map();
  for (const mk of wh) counts.set(marketCat(mk, e.sport), (counts.get(marketCat(mk, e.sport)) || 0) + 1);
  if (m.cat !== 'todos' && m.cat !== 'marcador' && !counts.has(m.cat)) m.cat = 'todos';
  if (m.cat === 'marcador' && !betbyMk.length) m.cat = 'todos';
  // No WinHouse markets right now but there are player markets: show the Marcador tab by default.
  if (!wh.length && betbyMk.length) m.cat = 'marcador';
  let chips = wh.length ? marketCatsFor(e.sport).filter(([k]) => k === 'todos' || counts.has(k))
    .map(([k, l]) => `<button class="${m.cat === k ? 'active' : ''}" data-market-cat="${k}">${l}<small>${k === 'todos' ? wh.length : counts.get(k)}</small></button>`).join('') : '';
  if (betbyMk.length) chips += `<button class="${m.cat === 'marcador' ? 'active' : ''}" data-market-cat="marcador">Marcador<small>${betbyCount}</small></button>`;
  if (m.cat === 'marcador') return `<div class="market-cats" data-hscroll="market-cats">${chips}</div>${betbyMarketsHtml(e)}`;
  const shown = m.cat === 'todos' ? wh : wh.filter((mk) => marketCat(mk, e.sport) === m.cat);
  return `${m.cat === 'todos' && e.status === 'scheduled' ? picksSection() : ''}<div class="market-cats" data-hscroll="market-cats">${chips}</div>${marketBlocks(e, shown)}`;
}

// Early Win's lightning bolt (a line drawing, filled, like the site's other icons).
const EARLY_BOLT = '<svg class="early-bolt" viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 2 4 13.5h6.5L9.5 22 20 9.5h-6.6z"/></svg>';
// A correct-score option: "2:1", "2 - 1", "6:3".
const SCORE_LABEL = /^\s*\d+\s*[:-]\s*\d+\s*$/;
function marketBlocks(e, markets) {
  const locked = !isOpen(e);
  // Presentation-only translations: provider codes, selection IDs and odds remain untouched.
  const displayMarketName = (value) => {
    const raw = String(value || '');
    const key = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (key === 'total e ambas marcam') return 'Total de golos e ambas marcam';
    if (key.includes('total por tempos')) return 'Total de golos por partes';
    if (key.includes('total de golos por tempos')) return 'Total de golos por partes';
    if (key === '3 vias total') return 'Total de golos — 3 opções';
    if (key.includes('expected goals') && key.includes('handikap')) return raw.replace(/Expected Goals/i, 'Golos Esperados').replace(/Handikap/i, 'Handicap');
    if (key.includes('expected goals') && key.includes('totali')) return raw.replace(/Expected Goals/i, 'Golos Esperados').replace(/Totali/i, 'Total');
    // "Equipa 1", "Total Individual 1", "Total 2"… → the team's name.
    const team = (n) => String((n === '1' ? e.home : e.away) || `Equipa ${n}`);
    return raw.replace(/\b(?:Equipa|Team)\s([12])\b/g, (_, n) => team(n))
      .replace(/\b(Individual|Total)(\s+3 vias)?\s([12])\b(?!\s*[.,]\d)/g, (_, w, v, n) => `${w}${v || ''} · ${team(n)}`);
  };
  const displaySelectionLabel = (value) => {
    let label = String(value ?? '');
    const replacements = [
      [/goal number\s*-\s*scored by kicking/ig, 'Golo marcado com o pé'],
      [/goal number\s*-\s*me kokë/ig, 'Golo marcado de cabeça'],
      [/goal number\s*-\s*to be scored from a direct free kick/ig, 'Golo de livre direto'],
      [/goal number\s*-\s*penalty/ig, 'Penálti'],
      [/goal number\s*-\s*own goal/ig, 'Autogolo'],
      [/both to score\s*\+\s*to/ig, 'Ambas marcam + Mais de'],
      [/both to score\s*\+\s*tu/ig, 'Ambas marcam + Menos de'],
      [/both to score/ig, 'Ambas marcam'],
      [/first half/ig, 'primeira parte'],
      [/second half/ig, 'segunda parte'],
      [/up to and including/ig, 'Até inclusive'],
      [/up to part time/ig, 'Até ao intervalo'],
      [/or after/ig, 'ou depois'],
      [/or fewer/ig, 'ou menos'],
      [/points or more/ig, 'pontos ou mais'],
      [/two goals will not be scored/ig, 'Não serão marcados dois golos'],
      [/three goals will not be scored/ig, 'Não serão marcados três golos'],
      [/four goals will not be scored/ig, 'Não serão marcados quatro golos'],
      [/no goals/ig, 'Nenhum golo'],
      [/não goals/ig, 'Nenhum golo'],
      [/team 1/ig, String(e.home || 'Equipa 1')],
      [/team 2/ig, String(e.away || 'Equipa 2')],
      [/corner awarded for time wasting by the portieri/ig, 'Canto assinalado por perda de tempo do guarda-redes'],
      [/2\+ canceled match goals/ig, 'Dois ou mais golos anulados no jogo']
    ];
    for (const [pattern, text] of replacements) label = label.replace(pattern, text);
    return label;
  };
  const btn = (s, label = displaySelectionLabel(s.label)) => {
    const off = locked || !s.active;
    return `<button class="odd-btn market-odd${inSlip(s.id) ? ' selected' : ''}${off ? ' locked' : ''}" data-sel="${s.id}" ${off ? 'disabled' : ''}>
      <small>${esc(String(label).replace(/\s*\(([+-]?\d+(?:[.,]\d+)?)\)/g, ' $1'))}</small>${off ? '🔒' : fmtOdds(s.odds)}</button>`;
  };
  // "Mais de (2.5)", "Exatamente (3)", "Menos de (2)": the option and its line.
  const withLine = (label) => {
    const m = /^(.*?)\s*\(\s*([+-]?\d+(?:[.,]\d+)?)\s*\)\s*$/.exec(label);
    return m && m[1] ? { base: m[1].trim(), line: m[2].replace(',', '.') } : null;
  };
  // Football goal lines: only the half ones (0.5 · 1.5 · 2.5 · 3.5…), never 1 / 2 / 3 (or quarters), as long as
  // the market has half lines at all.
  const halfGoalLines = (lines, unit) => {
    if (unit !== 'golos' || !['futebol', 'futsal'].includes(e.sport)) return lines;
    const half = lines.filter((l) => Math.abs((Math.abs(Number(l)) % 1) - 0.5) < 1e-9);
    return half.length ? half : lines;
  };
  const shortBase = (b) => ({ 'mais de': 'Mais', 'menos de': 'Menos', exatamente: 'Exato' })[b.toLowerCase()] || b;
  const blocks = markets.map((mk) => {
    let grid;
    // Period markets carry "<n>:" before the code (set / half); the grids work on the code after it.
    const bare = (s) => s.code.replace(/^\d:/, '');
    // WinHouse's unmapped markets (x) also carry line-based prices: corners/cards totals,
    // first/second-half totals, and other Over/Under markets. Group paired outcomes by line just
    // like our native OU markets, without changing the provider feed or settlement rules.
    const providerLine = (s) => {
      const raw = String(s.label || s.code?.split('~').at(-1) || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const match = /^\s*(mais de|menos de|over|under|above|below)\s*\(?\s*(\d+(?:[.,]\d+)?)\s*\)?\s*$/i.exec(raw);
      if (!match) return null;
      return { side: /^(mais|over|above)/i.test(match[1]) ? 'over' : 'under', line: Number(match[2].replace(',', '.')) };
    };
    const providerLines = mk.market === 'x' ? mk.selections.map((s) => ({ s, parsed: providerLine(s) })) : [];
    const lineGroups = new Map();
    for (const item of providerLines) {
      if (!item.parsed) continue;
      if (!lineGroups.has(item.parsed.line)) lineGroups.set(item.parsed.line, {});
      lineGroups.get(item.parsed.line)[item.parsed.side] = item.s;
    }
    const hasProviderLinePairs = providerLines.length > 1 && providerLines.every((item) => item.parsed)
      && [...lineGroups.values()].some((pair) => pair.over && pair.under);
    if (hasProviderLinePairs) {
      const title = String(mk.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const unit = /corner|canto/.test(title) ? 'cantos'
        : /card|booking|cartao/.test(title) ? 'cartoes'
        : /goal|golo|half|tempo|parte/.test(title) ? 'golos' : '';
      const keep = new Set(halfGoalLines([...lineGroups.keys()], unit === 'golos' ? 'golos' : ''));
      grid = [...lineGroups.entries()].filter(([line]) => keep.has(line)).sort((a, b) => a[0] - b[0]).map(([line, pair]) => {
        const label = unit ? `${line} ${unit}` : `Linha ${line}`;
        return `<div class="market-line"><span class="market-line-label">${esc(label)}</span>
          <div class="odds two">${pair.over ? btn(pair.over, 'Mais') : '<span></span>'}${pair.under ? btn(pair.under, 'Menos') : '<span></span>'}</div></div>`;
      }).join('');
    } else if (mk.market === '1x2' || mk.market === 'dc' || (mk.market === 'pw' && mk.selections.some((s) => bare(s) === 'X'))) {
      // Full-time result and double chance by their codes: 1 · X · 2 and 1X · 12 · X2 (in that order).
      const order = mk.market === 'dc' ? ['1X', '12', 'X2'] : ['1', 'X', '2'];
      const sels = order.map((c) => mk.selections.find((s) => bare(s) === c)).filter(Boolean);
      grid = `<div class="odds">${sels.map((s) => btn(s, bare(s))).join('')}</div>`;
    } else if (mk.market === 'tou') {
      // Team totals ("1O1.5" = home over 1.5, "2U2" = away under 2): one section per team, home
      // first, Mais on the left and Menos on the right, one row per line.
      const unit = { basquetebol: 'pontos', tenis: 'jogos' }[e.sport] || 'golos';
      grid = [['1', e.home], ['2', e.away]].map(([side, team]) => {
        const mine = mk.selections.filter((s) => bare(s)[0] === side);
        if (!mine.length) return '';
        const lines = [...new Set(mine.map((s) => bare(s).slice(2)))].sort((a, b) => a - b);
        const rows = lines.map((line) => {
          const over = mine.find((s) => bare(s) === `${side}O${line}`);
          const under = mine.find((s) => bare(s) === `${side}U${line}`);
          return `<div class="market-line"><span class="market-line-label">${esc(`${line} ${Number(line) === 1 ? unit.replace(/s$/, '') : unit}`)}</span>
            <div class="odds two price-only">${over ? btn(over, '') : '<span></span>'}${under ? btn(under, '') : '<span></span>'}</div></div>`;
        }).join('');
        return `<div class="market-team">${esc(team)}</div>
          <div class="market-line market-line-head"><span></span><div class="odds two"><span>Mais</span><span>Menos</span></div></div>${rows}`;
      }).join('');
    } else if (mk.market === 'ou' || mk.market === 'gou' || mk.market === 'pou') {
      const unit = mk.market === 'gou' || (mk.market === 'pou' && e.sport === 'tenis') ? 'jogos'
        : { tenis: 'sets', basquetebol: 'pontos', dardos: 'legs' }[e.sport] || 'golos';
      const all = [...new Set(mk.selections.map((s) => bare(s).slice(1)))].sort((a, b) => a - b);
      const lines = halfGoalLines(all, unit);
      grid = lines.map((line) => {
        const over = mk.selections.find((s) => bare(s) === `O${line}`);
        const under = mk.selections.find((s) => bare(s) === `U${line}`);
        return `<div class="market-line"><span class="market-line-label">${esc(line)} ${unit}</span>
          <div class="odds two">${over ? btn(over, 'Mais') : '<span></span>'}${under ? btn(under, 'Menos') : '<span></span>'}</div></div>`;
      }).join('');
    } else if (mk.market === 'hcp' || mk.market === 'ghcp' || mk.market === 'phcp') {
      // Keep the provider's exact selections/IDs and odds; only make the line and team names clearer.
      // Football: only the half lines (-1.5 · +0.5 · +2.5…), in order, as for the goal totals.
      const allRows = [...new Set(mk.selections.filter((s) => bare(s)[0] === '1').map((s) => bare(s).slice(1)))];
      const rows = mk.market === 'hcp' ? halfGoalLines(allRows, 'golos').sort((a, b) => Number(a) - Number(b)) : allRows;
      const handicapLabel = (value) => {
        const n = Number(value);
        if (!Number.isFinite(n)) return value;
        return n === 0 ? '0.0' : `${n > 0 ? '+' : ''}${n.toFixed(1)}`;
      };
      const oppositeLine = (line) => (/^[+-]?0(?:\.0+)?$/.test(line) ? '+0' : `${line[0] === '-' ? '+' : '-'}${line.replace(/^[+-]/, '')}`);
      const homeRows = rows.map((line) => {
        const one = mk.selections.find((s) => bare(s) === `1${line}`);
        const opposite = oppositeLine(line);
        const two = mk.selections.find((s) => bare(s) === `2${opposite}`);
        return `<div class="odds two handicap-odds">${one ? btn(one, handicapLabel(line)) : '<span></span>'}${two ? btn(two, handicapLabel(opposite)) : '<span></span>'}</div>`;
      }).join('');
      grid = `<div class="handicap-teams"><span>${esc(tname(e, 'home'))}</span><span>${esc(tname(e, 'away'))}</span></div>${homeRows}`;
    } else {
      // The same option twice (same name and price) shows once.
      const seen = new Set();
      const sels = mk.selections.filter((s) => { const k = `${displaySelectionLabel(s.label)}|${s.odds}`; if (seen.has(k)) return false; seen.add(k); return true; });
      const parsed = sels.map((s) => ({ s, p: withLine(displaySelectionLabel(s.label)) }));
      const bases = [...new Set(parsed.map((x) => x.p?.base))];
      const lines = [...new Set(parsed.map((x) => x.p?.line))];
      // "Freiburg: Mais de (1.5)" — over/under per team: one block per team (home first), Mais on
      // the left and Menos on the right, one row per line.
      const perTeam = sels.map((s) => {
        const m = /^(.+?):\s*(mais de|menos de|over|under)\s*\(?\s*([+-]?\d+(?:[.,]\d+)?)\s*\)?\s*$/i.exec(displaySelectionLabel(s.label));
        return m ? { s, team: m[1].trim(), over: /^(mais|over)/i.test(m[2]), line: m[3].replace(',', '.') } : null;
      });
      const teams = [...new Set(perTeam.map((x) => x?.team))].sort((a, b) => (b === e.home) - (a === e.home));
      const byTeam = sels.map((s) => {
        const m = /^(.+?):\s*(.+)$/.exec(displaySelectionLabel(s.label));
        return m && [e.home, e.away].includes(m[1].trim()) ? { s, team: m[1].trim(), rest: m[2].trim() } : null;
      });
      const titleKey = String(mk.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const unitOf = () => (/corner|canto/.test(titleKey) ? 'cantos' : /card|booking|cartao/.test(titleKey) ? 'cartões' : 'golos');
      const lineName = (line, unit) => `${line} ${Number(line) === 1 ? unit.replace(/s$/, '').replace(/õe$/, 'ão') : unit}`;
      if (mk.market === 'x' && perTeam.length > 1 && perTeam.every(Boolean) && teams.length <= 2) {
        const unit = unitOf();
        grid = teams.map((team) => {
          const mine = perTeam.filter((x) => x.team === team);
          const rows = [...new Set(mine.map((x) => x.line))].sort((a, b) => a - b).map((line) => {
            const over = mine.find((x) => x.line === line && x.over);
            const under = mine.find((x) => x.line === line && !x.over);
            return `<div class="market-line"><span class="market-line-label">${esc(lineName(line, unit))}</span>
              <div class="odds two price-only">${over ? btn(over.s, '') : '<span></span>'}${under ? btn(under.s, '') : '<span></span>'}</div></div>`;
          }).join('');
          return `<div class="market-team">${esc(team)}</div>
            <div class="market-line market-line-head"><span></span><div class="odds two"><span>Mais</span><span>Menos</span></div></div>${rows}`;
        }).join('');
      } else if (mk.market === 'x' && byTeam.length > 1 && byTeam.every(Boolean) && new Set(byTeam.map((x) => x.team)).size === 2) {
        // "Freiburg: Sim", "Jablonec: 2 - 3"… any per-team options: one block per team, home first.
        grid = [e.home, e.away].map((team) => {
          const mine = byTeam.filter((x) => x.team === team);
          const cls = mine.some((x) => x.rest.length > 12) ? ' list' : mine.length === 2 ? ' two' : '';
          return `<div class="market-team">${esc(team)}</div><div class="odds${cls}">${mine.map((x) => btn(x.s, x.rest)).join('')}</div>`;
        }).join('');
      } else if (mk.market === 'x' && parsed.length > 2 && parsed.every((x) => x.p) && lines.length > 1 && bases.length <= 3) {
        // Options on lines (Mais / Exato / Menos): one row per line, the line on the left.
        const title = String(mk.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        const unit = /corner|canto/.test(title) ? 'cantos' : /card|booking|cartao/.test(title) ? 'cartões' : /goal|golo|total|tempo|parte/.test(title) ? 'golos' : '';
        // The options named once on top (Mais · Exato · Menos); each row only the prices.
        const cols = bases.length === 2 ? ' two' : '';
        const head = `<div class="market-line market-line-head"><span></span><div class="odds${cols}">${bases.map((b) => `<span>${esc(shortBase(b))}</span>`).join('')}</div></div>`;
        grid = head + lines.sort((a, b) => a - b).map((line) => {
          const cells = bases.map((b) => { const x = parsed.find((y) => y.p.line === line && y.p.base === b); return x ? btn(x.s, '') : '<span></span>'; }).join('');
          const name = unit ? `${line} ${Number(line) === 1 ? unit.replace(/s$/, '').replace(/õe$/, 'ão') : unit}` : `Linha ${line}`;
          return `<div class="market-line"><span class="market-line-label">${esc(name)}</span>
            <div class="odds${cols} price-only">${cells}</div></div>`;
        }).join('');
      } else if (sels.filter((s) => SCORE_LABEL.test(displaySelectionLabel(s.label))).length >= 3
        && sels.filter((s) => !SCORE_LABEL.test(displaySelectionLabel(s.label))).length <= 3) {
        // Correct score (6:3, 2:1…): a column per side — the home player's / team's wins on the left, the
        // draws in the middle (football), the away side's wins on the right, each in score order; the
        // few other options ("Outro resultado"…) underneath, one per row.
        const scoreSels = sels.filter((s) => SCORE_LABEL.test(displaySelectionLabel(s.label)));
        const others = sels.filter((s) => !SCORE_LABEL.test(displaySelectionLabel(s.label)));
        // Football: the usual scores only — wins up to 3:1 (1:0 2:0 2:1 3:0 3:1), draws up to 4:4, losses up to
        // 1:3. In play, the score now and the scores one goal away always show too, whatever they are.
        const H = Number(e.homeScore) || 0; const A = Number(e.awayScore) || 0;
        const usual = (a, b) => (a === b ? a <= 4 : Math.max(a, b) < 3 || (Math.max(a, b) === 3 && Math.min(a, b) <= 1));
        const near = (a, b) => e.status === 'live' && a >= H && b >= A && a + b <= H + A + 1;
        const sc = scoreSels.map((s) => { const [a, b] = displaySelectionLabel(s.label).match(/\d+/g).map((n) => Number(n)); return { s, a, b }; })
          .filter((x) => e.sport !== 'futebol' || usual(x.a, x.b) || near(x.a, x.b));
        const home = sc.filter((x) => x.a > x.b).sort((x, y) => x.a - y.a || x.b - y.b);
        const draw = sc.filter((x) => x.a === x.b).sort((x, y) => x.a - y.a);
        const away = sc.filter((x) => x.a < x.b).sort((x, y) => x.b - y.b || x.a - y.a);
        const col = (title, list) => `<div class="cs-col"><div class="cs-head">${esc(title)}</div><div class="odds list">${list.map((x) => btn(x.s, `${x.a}:${x.b}`)).join('')}</div></div>`;
        const cols = [col(tname(e, 'home'), home), ...(draw.length ? [col('Empate', draw)] : []), col(tname(e, 'away'), away)];
        grid = `<div class="cs-grid cs-${cols.length}">${cols.join('')}</div>${others.length ? `<div class="odds list cs-other">${others.map((s) => btn(s)).join('')}</div>` : ''}`;
      } else if (sels.some((s) => displaySelectionLabel(s.label).length > 12)) {
        // Long names (combined markets, team names): one option per row, the name in full.
        grid = `<div class="odds list">${sels.map((s) => btn(s)).join('')}</div>`;
      } else {
        grid = `<div class="odds${sels.length === 2 ? ' two' : ''}">${sels.map((s) => btn(s)).join('')}</div>`;
      }
    }
    return { name: displayMarketName(mk.name), grid, market: mk.market, sels: mk.selections };
  }).filter(Boolean);
  // Early Win (big leagues / big clubs, before kick-off): the 1X2's two teams again, right under it, with
  // the promise — 2 goals ahead and the pick is paid at once.
  const ep = state.config?.earlyPayout;
  const i1x2 = blocks.findIndex((b) => b.market === '1x2');
  if (ep && e.earlyOdds && e.status === 'scheduled' && i1x2 >= 0) {
    const one = blocks[i1x2].sels.find((s) => s.code === '1'); const two = blocks[i1x2].sels.find((s) => s.code === '2');
    // Its own price, lower than the 1X2's (the team also wins if it leads by N at any point).
    const ebtn = (s, label) => {
      const off = locked || !s.active || !e.earlyOdds[s.code];
      return `<button class="odd-btn market-odd${inSlip(s.id, true) ? ' selected' : ''}${off ? ' locked' : ''}" data-sel="${s.id}" data-early="1" ${off ? 'disabled' : ''}>
        <small>${esc(label)}</small>${off ? '🔒' : fmtOdds(e.earlyOdds[s.code])}</button>`;
    };
    if (one && two) {
      blocks.splice(i1x2 + 1, 0, { early: true, name: 'Early Win',
        grid: `<div class="odds two">${ebtn(one, tname(e, 'home'))}${ebtn(two, tname(e, 'away'))}</div>` });
    }
  }
  // The same market once per team ("Total Individual 3 vias · Freiburg" and "… · Jablonec",
  // "Freiburg Marca N Golos" and "Jablonec Marca N Golos"): one block, a section per team, home first.
  const teamRe = (t) => new RegExp(`(^|\\s·\\s|\\s)${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|\\s)`);
  const keyOf = (name) => {
    for (const [side, team] of [['home', e.home], ['away', e.away]]) {
      if (team && teamRe(team).test(name)) return { side, team, key: name.replace(teamRe(team), '$1{T}') };
    }
    return null;
  };
  const tagged = blocks.map((b) => ({ ...b, k: keyOf(b.name) }));
  const used = new Set();
  return tagged.map((b, i) => {
    if (used.has(i)) return '';
    if (b.early) {
      // One golden pill — the bolt, "Early Win" and the promise together — on a card that glows and floats a little.
      return `<div class="market-block early-win"><div class="market-head early-head"><span class="early-pill">${EARLY_BOLT}<b>Early Win</b><i></i>+${esc(String(state.config.earlyPayout.goals))} golos · pagamento imediato</span></div>${b.grid}</div>`;
    }
    const j = b.k ? tagged.findIndex((o, n) => n !== i && !used.has(n) && o.k && o.k.key === b.k.key && o.k.side !== b.k.side) : -1;
    if (j < 0) return `<div class="market-block"><div class="market-head">${esc(b.name)}</div>${b.grid}</div>`;
    used.add(j);
    const [home, away] = b.k.side === 'home' ? [b, tagged[j]] : [tagged[j], b];
    const title = b.k.key.replace(/\s·\s\{T\}/, '').replace(/^\{T\}\s/, 'Equipa ').replace('{T}', 'Equipa').replace(/\s+/g, ' ').trim();
    return `<div class="market-block"><div class="market-head">${esc(title)}</div>
      <div class="market-team">${esc(tname(e, 'home'))}</div>${home.grid}<div class="market-team">${esc(tname(e, 'away'))}</div>${away.grid}</div>`;
  }).join('');
}

// The statistics tab of a football match: the live statistics, then H2H (head-to-head and each
// team's last five games) and the league table. A menu entry only shows when it has data.
function matchStatsView(e) {
  const m = state.match;
  const ins = m.insights || {};
  const tabs = [];
  if (e.status !== 'scheduled') tabs.push(['aovivo', e.status === 'live' ? 'Ao vivo' : 'Jogo']);
  const hasLineups = (ins.lineups?.home?.starters?.length || ins.lineups?.away?.starters?.length);
  if (hasLineups) tabs.push(['equipas', 'Titulares']);
  if (ins.h2h || ins.form?.home || ins.form?.away || ins.venue) tabs.push(['h2h', 'H2H']);
  if (ins.standings?.rows?.length) tabs.push(['classificacao', 'Classificação']);
  if (!tabs.length) {
    return ins.loading ? '<div class="loading">A carregar estatísticas…</div>' : '<div class="panel empty">As estatísticas aparecem quando o jogo começar.</div>';
  }
  if (!tabs.some(([k]) => k === m.statTab)) m.statTab = tabs[0][0];
  const menu = tabs.length > 1 ? `<div class="market-cats stat-tabs" data-hscroll="stat-tabs">${tabs.map(([k, l]) => `<button class="${m.statTab === k ? 'active' : ''}" data-stat-tab="${k}">${l}</button>`).join('')}</div>` : '';
  const body = m.statTab === 'h2h' ? h2hView(e, ins) : m.statTab === 'classificacao' ? standingsView(e, ins.standings)
    : m.statTab === 'equipas' ? lineupsView(e, ins.lineups, ins.players) : liveStatsView(e);
  return menu + body;
}

const RESULT_LABEL = { W: 'V', D: 'E', L: 'D' };
const shortDate = (d) => { const t = Date.parse(d); return Number.isFinite(t) ? new Date(t).toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit', year: '2-digit' }) : ''; };

function h2hView(e, ins) {
  const h = ins.h2h;
  const pct = (n) => (h.total ? Math.round((n / h.total) * 100) : 0);
  const direct = h ? `<div class="panel"><h3>Confronto direto · ${h.total} jogo${h.total === 1 ? '' : 's'}</h3>
    <div class="h2h-sum"><div><b>${h.homeWins}</b><span>${esc(tname(e, 'home'))}</span></div><div><b>${h.draws}</b><span>Empates</span></div><div><b>${h.awayWins}</b><span>${esc(tname(e, 'away'))}</span></div></div>
    <div class="h2h-bar"><i class="h" data-w="${pct(h.homeWins)}"></i><i class="d" data-w="${pct(h.draws)}"></i><i class="a" data-w="${pct(h.awayWins)}"></i></div>
    <p class="muted h2h-goals">Golos: ${h.homeGoals} - ${h.awayGoals} · média ${h.avgGoals} por jogo</p>
    ${h.recent.map((r) => `<div class="h2h-game"><span class="muted">${esc(shortDate(r.date))}</span><span class="h2h-teams">${esc(r.home)} <b>${r.homeScore} - ${r.awayScore}</b> ${esc(r.away)}</span></div>`).join('')}
  </div>` : '';
  const form = (side) => {
    const f = ins.form?.[side];
    if (!f) return '';
    return `<div class="panel"><h3>${esc(tname(e, side))} · últimos ${f.games.length} jogos</h3>
      <div class="form-sum"><span class="fr W">${f.won} V</span><span class="fr D">${f.drawn} E</span><span class="fr L">${f.lost} D</span></div>
      ${f.games.map((g) => `<div class="h2h-game"><span class="fr ${g.result}">${RESULT_LABEL[g.result]}</span><span class="h2h-teams">${g.home ? 'vs' : 'em'} ${esc(g.opponent)} <b>${esc(g.score)}</b></span><span class="muted">${esc(shortDate(g.date))}</span></div>`).join('')}
    </div>`;
  };
  return `<div class="insight-stack">${direct}${venueView(e, ins.venue)}${form('home')}${form('away')}</div>`;
}

/** At home and away: the home side's record at home next to the away side's record away. */
function venueView(e, v) {
  if (!v) return '';
  const side = (s, name, where) => {
    if (!s) return `<div class="venue-col"><h4>${esc(name)} <small class="muted">${where}</small></h4><p class="muted">Sem dados.</p></div>`;
    const pct = (n) => (s.played ? Math.round((n / s.played) * 100) : 0);
    return `<div class="venue-col"><h4>${esc(name)} <small class="muted">${where}</small></h4>
      <div class="form-sum"><span class="fr W">${s.won} V</span><span class="fr D">${s.drawn} E</span><span class="fr L">${s.lost} D</span></div>
      <div class="h2h-bar"><i class="h" data-w="${pct(s.won)}"></i><i class="d" data-w="${pct(s.drawn)}"></i><i class="l" data-w="${pct(s.lost)}"></i></div>
      <p class="muted h2h-goals">${s.source === 'season' ? 'Época' : `Últimos ${s.played} jogos`}: ${pct(s.won)}% de vitórias${s.goalsFor !== null && s.goalsFor !== undefined ? ` · golos ${s.goalsFor}-${s.goalsAgainst}` : ''}</p>
      ${s.games.map((g) => `<div class="h2h-game"><span class="fr ${g.result}">${RESULT_LABEL[g.result]}</span><span class="h2h-teams">${g.home ? 'vs' : 'em'} ${esc(g.opponent)} <b>${esc(g.score)}</b></span><span class="muted">${esc(shortDate(g.date))}</span></div>`).join('')}
    </div>`;
  };
  return `<div class="panel"><h3>Em casa e fora</h3><div class="venue-grid">${side(v.home, tname(e, 'home'), 'em casa')}${side(v.away, tname(e, 'away'), 'fora')}</div></div>`;
}

// A starter's position line: goalkeeper, defender, midfielder or forward (GOAL API gives these names).
const posCat = (p) => {
  const s = String(p?.position || '').toLowerCase();
  if (/goal|guarda|keeper|\bgk\b/.test(s)) return 'gk';
  if (/def|back|zagueiro|lateral/.test(s)) return 'def';
  if (/forward|attack|strik|avan|ponta|wing/.test(s)) return 'fwd';
  if (/mid|meio|midfield/.test(s)) return 'mid';
  return 'mid';
};

/** The starting XI on a mini pitch (away on top, home below) with the bench listed underneath.
 * A ⚽ (with the count) marks a player who has scored, from the GOAL API match report. */
function lineupsView(e, lu, players) {
  if (!lu) return '<div class="panel empty">Sem formações para este jogo.</div>';
  // How many goals each player scored, looked up by name (surname) / id — to mark the scorers on the pitch.
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const surnameOf = (s) => { const t = norm(s).split(' ').filter(Boolean); return t[t.length - 1] || ''; };
  const scorers = new Map(); // surname -> goals, plus full name
  for (const p of (Array.isArray(players) ? players : [])) {
    if (!p.goals) continue;
    scorers.set(norm(p.name), p.goals);
    if (surnameOf(p.name)) scorers.set(surnameOf(p.name), Math.max(scorers.get(surnameOf(p.name)) || 0, p.goals));
  }
  const goalsOf = (p) => scorers.get(norm(p.name)) || scorers.get(surnameOf(p.name)) || 0;
  const group = (starters) => { const g = { gk: [], def: [], mid: [], fwd: [] }; for (const p of (starters || [])) g[posCat(p)].push(p); return g; };
  const home = group(lu.home?.starters);
  const away = group(lu.away?.starters);
  const cell = (p) => { const g = goalsOf(p); return `<div class="pp"><span class="pp-av${p.image ? '' : ' no'}">${p.image ? `<img src="${esc(p.image)}" alt="" loading="lazy">` : ''}<b>${esc(String(p.number ?? ''))}</b>${g ? `<i class="pp-goal">⚽${g > 1 ? g : ''}</i>` : ''}</span><span class="pp-name">${esc(p.name)}</span></div>`; };
  const row = (arr) => (arr.length ? `<div class="pitch-line">${arr.map(cell).join('')}</div>` : '');
  const pitch = `<div class="pitch">
    <div class="pitch-team top">${esc(tname(e, 'away'))}</div>
    <div class="pitch-half">${row(away.gk)}${row(away.def)}${row(away.mid)}${row(away.fwd)}</div>
    <div class="pitch-half">${row(home.fwd)}${row(home.mid)}${row(home.def)}${row(home.gk)}</div>
    <div class="pitch-team bottom">${esc(tname(e, 'home'))}</div>
  </div>`;
  const subCol = (side, name) => {
    const bench = lu[side]?.bench || [];
    return `<div class="lu-col"><h4>${esc(name)}</h4>${bench.length ? bench.map((p) => `<div class="lu-row"><span class="lu-num">${esc(String(p.number ?? ''))}</span>${p.image ? `<img class="lu-img" src="${esc(p.image)}" alt="" loading="lazy">` : ''}<span class="lu-name">${esc(p.name)}</span></div>`).join('') : '<p class="muted">—</p>'}</div>`;
  };
  const anyStart = home.gk.length || home.def.length || away.gk.length || away.def.length;
  return `${anyStart ? `<div class="panel pitch-panel">${pitch}</div>` : ''}
    <div class="panel"><h3>Suplentes</h3><div class="lu-grid">${subCol('home', tname(e, 'home'))}${subCol('away', tname(e, 'away'))}</div></div>`;
}

function standingsView(e, t) {
  const key = (n) => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const side = (r) => r.side || (key(r.team) === key(e.home) ? 'home' : key(r.team) === key(e.away) ? 'away' : null);
  // Geral / Casa / Fora: the same table, with each team's games at home or away only (when the
  // league table splits them), ranked by those points.
  const split = t.rows.some((r) => r.home && r.away);
  const view = split && ['home', 'away'].includes(state.match.standView) ? state.match.standView : 'all';
  const rows = view === 'all' ? t.rows : t.rows.filter((r) => r[view]).map((r) => ({ ...r, ...r[view] }))
    .sort((x, y) => (y.points - x.points) || ((y.goalsFor - y.goalsAgainst) - (x.goalsFor - x.goalsAgainst)) || (y.goalsFor - x.goalsFor))
    .map((r, i) => ({ ...r, position: i + 1 }));
  const menu = split ? `<div class="market-cats stand-tabs">${[['all', 'Geral'], ['home', 'Casa'], ['away', 'Fora']]
    .map(([k, l]) => `<button class="${view === k ? 'active' : ''}" data-stand-view="${k}">${l}</button>`).join('')}</div>` : '';
  return `<div class="panel"><h3>${esc(t.name || 'Classificação')}</h3>${menu}<div class="table-wrap"><table class="standings">
    <thead><tr><th>#</th><th>Equipa</th><th class="num">J</th><th class="num"><span class="fr W">V</span></th><th class="num"><span class="fr D">E</span></th><th class="num"><span class="fr L">D</span></th><th class="num">G</th><th class="num">Pts</th></tr></thead>
    <tbody>${rows.map((r) => `<tr class="${side(r) ? 'ours' : ''}"><td>${r.position}</td><td class="st-team">${esc(r.team)}</td><td class="num">${r.played ?? ''}</td>
      <td class="num"><span class="fr W">${r.won ?? 0}</span></td><td class="num"><span class="fr D">${r.drawn ?? 0}</span></td><td class="num"><span class="fr L">${r.lost ?? 0}</span></td>
      <td class="num">${r.goalsFor ?? ''}-${r.goalsAgainst ?? ''}</td><td class="num"><b>${r.points ?? ''}</b></td></tr>`).join('')}</tbody>
  </table></div></div>`;
}

// ---------- live dashboard (football): possession, pressure, dangerous attacks, heat map, shots, momentum ----------
// From the WinHouse tracker: the stats as they come in, and the history the server builds while the
// match is followed (server/whtracker.js `analytics`). Home in white, away in green.

const LD_KEYS = { possession: 'ball_possession' };
/** [home, away] of one statistic: the live stream first, then the stats answer. */
function ldStat(key) {
  const l = state.match.live;
  if (l?.home && l?.away && l.home[key] !== undefined && l.away[key] !== undefined) return [Number(l.home[key]) || 0, Number(l.away[key]) || 0];
  const st = (state.match.extras?.stats || []).find((x) => x.key === (LD_KEYS[key] || key));
  return st ? [Number(st.home) || 0, Number(st.away) || 0] : null;
}
const ldDonut = (share, { size = 120, stroke = 14 } = {}) => {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const h = Math.max(0, Math.min(1, share)) * c;
  return `<svg class="ld-donut" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ld-away-stroke" stroke-width="${stroke}" fill="none"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ld-home-stroke ld-arc" stroke-width="${stroke}" fill="none" stroke-dasharray="${h.toFixed(1)} ${(c - h).toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})" stroke-linecap="round"/></svg>`;
};
const ldTeam = (e, side) => esc(tname(e, side));
const ldLegend = (e) => `<div class="ld-legend"><span class="ld-h">${ldTeam(e, 'home')}</span><span class="ld-a">${ldTeam(e, 'away')}</span></div>`;

function ldPitch(cells, w, h, side) {
  const max = Math.max(1, ...cells);
  const cw = 120 / w;
  const ch = 78 / h;
  const rects = cells.map((v, i) => (v ? `<rect x="${((i % w) * cw).toFixed(2)}" y="${(Math.floor(i / w) * ch).toFixed(2)}" width="${cw.toFixed(2)}" height="${ch.toFixed(2)}" class="ld-heat" fill-opacity="${(0.15 + 0.75 * (v / max)).toFixed(2)}" fill="${v / max > 0.66 ? '#ffd23d' : v / max > 0.33 ? '#b6f23a' : '#4fe049'}"/>` : '')).join('');
  return `<svg class="ld-pitch ${side}" viewBox="0 0 120 78" aria-hidden="true"><rect width="120" height="78" class="ld-grass"/>${rects}
    <g class="ld-lines" fill="none"><rect x="1" y="1" width="118" height="76"/><line x1="60" y1="1" x2="60" y2="77"/><circle cx="60" cy="39" r="9"/>
    <rect x="1" y="20" width="16" height="38"/><rect x="103" y="20" width="16" height="38"/><rect x="1" y="30" width="6" height="18"/><rect x="113" y="30" width="6" height="18"/></g></svg>`;
}

// A card whose data has not come in yet: kept in place (the panel does not jump), with a note.
const ldWaiting = (icon, title, { wide = false, text = 'A recolher dados do jogo…' } = {}) => `<div class="ld-card${wide ? ' ld-wide' : ''} ld-wait"><div class="ld-head"><span class="ld-ic">${icon}</span><h4>${title}</h4></div>
  <div class="ld-skel"><span></span><p>${text}</p></div></div>`;

/** A line per team over the match: the dangerous attacks, or (`xg`) the expected goals with the current value large. */
function ldSeries(a, e, { xg = null } = {}) {
  const [kh, ka] = xg ? ['xh', 'xa'] : ['dh', 'da'];
  const title = xg ? 'xG (golos esperados)' : 'Ataques perigosos ao longo do jogo';
  const icon = xg ? '📈' : '⚡';
  const rows = (a?.series || []).filter((r) => r[kh] !== null && r[ka] !== null && r[kh] !== undefined).map((r) => ({ m: r.m, dh: r[kh], da: r[ka] }));
  const now = xg ? `<div class="ld-xg"><div><b class="ld-h">${xg[0].toFixed(2)}</b><small>${ldTeam(e, 'home')}</small></div><div class="ld-a-side"><b class="ld-a">${xg[1].toFixed(2)}</b><small>${ldTeam(e, 'away')}</small></div></div>` : '';
  if (rows.length < 2) {
    return xg ? `<div class="ld-card ld-wide"><div class="ld-head"><span class="ld-ic">${icon}</span><h4>${title}</h4></div>${now}<p class="ld-note">O gráfico ao longo do jogo enche-se à medida que o jogo avança.</p></div>`
      : ldWaiting(icon, title, { wide: true });
  }
  const end = Math.max(90, rows.at(-1).m);
  const top = Math.max(xg ? 1 : 4, ...rows.map((r) => Math.max(r.dh, r.da)));
  const X = (m) => 30 + (m / end) * 360;
  const Y = (v) => 120 - (v / top) * 105;
  const line = (k) => [`${X(0)},${Y(0)}`, ...rows.map((r) => `${X(r.m).toFixed(1)},${Y(r[k]).toFixed(1)}`)].join(' ');
  const last = rows.at(-1);
  const ticks = [0, 15, 30, 45, 60, 75, 90].map((m) => `<text x="${X(m)}" y="136" class="ld-tick">${m}'</text><line x1="${X(m)}" y1="15" x2="${X(m)}" y2="120" class="ld-grid"/>`).join('');
  return `<div class="ld-card ld-wide"><div class="ld-head"><span class="ld-ic">${icon}</span><h4>${title}</h4>${ldLegend(e)}</div>${now}
    <svg class="ld-chart" viewBox="0 0 400 142" aria-hidden="true">${ticks}<line x1="30" y1="120" x2="390" y2="120" class="ld-axis"/>
      <polyline points="${line('da')}" class="ld-away-stroke ld-line" fill="none"/><polyline points="${line('dh')}" class="ld-home-stroke ld-line" fill="none"/>
      <circle cx="${X(last.m)}" cy="${Y(last.da)}" r="4" class="ld-away-fill"/><circle cx="${X(last.m)}" cy="${Y(last.dh)}" r="4" class="ld-home-fill"/></svg></div>`;
}

// A continuous "momentum" series for minutes 0..lastMin. Real pressure (home−away per tracked minute) is
// used where it exists; the kick-off, the gaps and the quiet minutes are filled with a gentle simulation
// that leans to whoever has the ball (possession). This way the graph starts at the opening whistle, never
// breaks, and never spikes where nothing happened — the real peaks still stand out above the simulation.
function momentumSeries(a, e) {
  const rows = (a?.momentum || []).slice().sort((p, q) => p.m - q.m);
  const pos = ldStat('possession');
  const clockMin = (() => { const mm = String(e.clock || '').match(/(\d+)/); return mm ? Math.min(90, +mm[1]) : 0; })();
  const lastMin = Math.max(1, Math.min(90, Math.max(clockMin, rows.at(-1)?.m || 0)));
  const realBy = new Map(rows.map((r) => [Math.round(r.m), (r.home || 0) - (r.away || 0)]));
  const bias = pos && (pos[0] + pos[1]) ? (pos[0] - pos[1]) / (pos[0] + pos[1]) : 0; // −1..1 toward home
  const top = Math.max(3, ...rows.map((r) => Math.abs((r.home || 0) - (r.away || 0))));
  // Deterministic noise seeded by the event id, so the simulation is stable across re-renders.
  let seed = 2166136261 >>> 0;
  for (const ch of String(e.id || '1')) seed = ((seed ^ ch.charCodeAt(0)) * 16777619) >>> 0;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const minSim = top * 0.12;          // a flat minute still shows this much, so there are no gaps
  const target = bias * top * 0.3;    // where the simulation leans (possession)
  const out = [];
  let w = target;
  for (let mn = 0; mn <= lastMin; mn++) {
    w += (rnd() - 0.5) * top * 0.2 + (target - w) * 0.12; // gentle mean-reverting walk
    let v = w;
    if (realBy.has(mn)) { v = realBy.get(mn); w = v * 0.55 + w * 0.45; } // snap to the real value, keep momentum
    if (Math.abs(v) < minSim) v = (v < 0 || (v === 0 && bias < 0)) ? -minSim : minSim; // keep it continuous
    out.push({ m: mn, v });
  }
  return { out, top };
}

// Just the chart (0' → HT → 90'), reused by the stats card and by the tracker fallback (momentumWidget).
function momentumSvg(a, e) {
  const { out, top } = momentumSeries(a, e);
  const X = (m) => 30 + (m / 90) * 360;
  const bw = 360 / 92;
  const bars = out.map(({ m, v }) => {
    const hgt = Math.max(1.5, Math.min(34, (Math.abs(v) / top) * 34));
    return `<rect x="${(X(m) - bw / 2).toFixed(1)}" y="${v > 0 ? (40 - hgt).toFixed(1) : '40'}" width="${Math.max(1.2, bw - 0.7).toFixed(1)}" height="${hgt.toFixed(1)}" rx="1" class="${v > 0 ? 'ld-home-fill' : 'ld-away-fill'}"/>`;
  }).join('');
  const htX = X(45).toFixed(1);
  const tick = (m, label, anchor) => `<text x="${X(m).toFixed(1)}" y="88" class="ld-tick"${anchor ? ` text-anchor="${anchor}"` : ''}>${label}</text>`;
  return `<svg class="ld-chart" viewBox="0 0 400 92" aria-hidden="true"><line x1="30" y1="40" x2="390" y2="40" class="ld-axis"/>
      <line x1="${htX}" y1="6" x2="${htX}" y2="74" class="ld-ht"/>${bars}
      ${tick(0, "0'")}${tick(45, 'HT', 'middle')}${tick(90, "90'", 'end')}</svg>`;
}

function ldMomentum(a, e) {
  if (!(a?.momentum || []).length && !ldStat('possession')) return ldWaiting('〰️', 'Momento do jogo', { wide: true });
  // The whole match on one axis: 0' → HT (45') → 90', continuous from the kick-off (no 1.ª/2.ª selector).
  return `<div class="ld-card ld-wide"><div class="ld-head"><span class="ld-ic">〰️</span><h4>Momento do jogo</h4>${ldLegend(e)}</div>
    ${momentumSvg(a, e)}
    <p class="ld-note">Quem está a pressionar, do apito inicial ao fim — ataques, ataques perigosos, remates e cantos.</p></div>`;
}

// The shots on a goal frame: on target inside, off target around it (a picture of the count, not where they were taken).
function ldGoal(onH, offH, onA, offA) {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const dots = (n, inside, cls) => Array.from({ length: Math.min(n, 25) }, () => {
    const x = inside ? 22 + rnd() * 116 : (rnd() < 0.5 ? 4 + rnd() * 14 : 142 + rnd() * 14);
    const y = inside ? 14 + rnd() * 44 : 6 + rnd() * 52;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.6" class="${cls}"/>`;
  }).join('');
  return `<svg class="ld-goal" viewBox="0 0 160 66" aria-hidden="true"><path d="M18 62V10h124v52" class="ld-post" fill="none"/>
    <g class="ld-net">${[...Array(12).keys()].map((i) => `<line x1="${22 + i * 10}" y1="10" x2="${22 + i * 10}" y2="62"/>`).join('')}${[...Array(5).keys()].map((i) => `<line x1="18" y1="${18 + i * 10}" x2="142" y2="${18 + i * 10}"/>`).join('')}</g>
    ${dots(onH, true, 'ld-home-fill')}${dots(onA, true, 'ld-away-fill')}${dots(offH, false, 'ld-home-fill ld-off')}${dots(offA, false, 'ld-away-fill ld-off')}</svg>`;
}

function liveDashboard(e) {
  const m = state.match;
  const a = m.analytics;
  const pos = ldStat('possession');
  const da = ldStat('dangerous_attacks');
  const on = ldStat('shots_on_target');
  const off = ldStat('shots_off_target');
  // WinHouse football: the whole panel at once, each card filling in as its data arrives.
  if (!pos && !da && !on && !a && e.source !== 'winhouse') return '';
  // A new dangerous attack: its counter pulses once.
  const prev = m.ldPrev || {};
  const pulse = (k, v) => (prev[k] !== undefined && v > prev[k] ? ' ld-pulse' : '');
  const cards = [];
  if (pos) {
    const t = pos[0] + pos[1] || 100;
    cards.push(`<div class="ld-card"><div class="ld-head"><span class="ld-ic">◔</span><h4>Posse de bola</h4></div>
      <div class="ld-split"><b class="ld-h">${Math.round((pos[0] / t) * 100)}%</b>${ldDonut(pos[0] / t)}<b class="ld-a">${Math.round((pos[1] / t) * 100)}%</b></div>${ldLegend(e)}</div>`);
  } else cards.push(ldWaiting('◔', 'Posse de bola'));
  if (da) {
    const t = da[0] + da[1] || 1;
    cards.push(`<div class="ld-card"><div class="ld-head"><span class="ld-ic">⚡</span><h4>Ataques perigosos</h4></div>
      <div class="ld-count"><div><b class="ld-h${pulse('dh', da[0])}">${da[0]}</b><small>${ldTeam(e, 'home')}</small></div><div class="ld-a-side"><b class="ld-a${pulse('da', da[1])}">${da[1]}</b><small>${ldTeam(e, 'away')}</small></div></div>
      <svg class="ld-bar" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="6" rx="3" class="ld-away-fill"/><rect width="${((da[0] / t) * 100).toFixed(1)}" height="6" rx="3" class="ld-home-fill"/></svg></div>`);
  } else cards.push(ldWaiting('⚡', 'Ataques perigosos'));
  // xG: the real figure WinHouse passes on (SofaScore); without it, the dangerous attacks chart alone.
  const xg = ldStat('xg');
  const hasXg = xg && (xg[0] > 0 || xg[1] > 0 || (a?.series || []).some((r) => r.xh > 0 || r.xa > 0));
  const series = (hasXg ? ldSeries(a, e, { xg }) : '') + ldSeries(a, e);
  if (a?.heat && (a.heat.home.some(Boolean) || a.heat.away.some(Boolean))) {
    cards.push(`<div class="ld-card ld-wide"><div class="ld-head"><span class="ld-ic">🔥</span><h4>Pressão ofensiva</h4></div>
      <div class="ld-pitches"><figure>${ldPitch(a.heat.home, a.w, a.h, 'home')}<figcaption>${ldTeam(e, 'home')} <small>→</small></figcaption></figure>
      <figure>${ldPitch(a.heat.away, a.w, a.h, 'away')}<figcaption><small>←</small> ${ldTeam(e, 'away')}</figcaption></figure></div>
      <p class="ld-note">Onde cada equipa joga quando tem a bola (${ldTeam(e, 'home')} ataca para a direita).</p></div>`);
  } else cards.push(ldWaiting('🔥', 'Pressão ofensiva', { wide: true, text: 'O mapa enche-se à medida que a bola circula…' }));
  if (on || off) {
    const [oh, oa] = on || [0, 0];
    const [fh, fa] = off || [0, 0];
    cards.push(`<div class="ld-card"><div class="ld-head"><span class="ld-ic">🎯</span><h4>Remates</h4></div>
      <div class="ld-split"><div class="ld-side"><b class="ld-h">${oh + fh}</b><small>${ldTeam(e, 'home')}</small></div>${ldGoal(oh, fh, oa, fa)}<div class="ld-side"><b class="ld-a">${oa + fa}</b><small>${ldTeam(e, 'away')}</small></div></div>
      <p class="ld-note">Dentro da baliza: à baliza · fora: ao lado.</p></div>`);
    if (on) {
      const t = oh + oa;
      cards.push(`<div class="ld-card"><div class="ld-head"><span class="ld-ic">🧤</span><h4>Remates à baliza</h4></div>
        <div class="ld-split"><div class="ld-side"><b class="ld-h">${oh}</b><small>${ldTeam(e, 'home')}</small></div>${ldDonut(t ? oh / t : 0.5, { size: 100, stroke: 12 })}<div class="ld-side"><b class="ld-a">${oa}</b><small>${ldTeam(e, 'away')}</small></div></div></div>`);
    } else cards.push(ldWaiting('🧤', 'Remates à baliza'));
  } else cards.push(ldWaiting('🎯', 'Remates'), ldWaiting('🧤', 'Remates à baliza'));
  m.ldPrev = { dh: da?.[0], da: da?.[1] };
  return `<div class="ld-grid">${cards.slice(0, 2).join('')}${series}${cards.slice(2).join('')}${ldMomentum(a, e)}</div>`;
}

function liveStatsView(e) {
  const x = state.match.extras;
  const dash = e.sport === 'futebol' ? liveDashboard(e) : '';
  // The panel does not wait for the statistics answer (it fills in from the live stream too).
  if (!x) return dash || '<div class="loading">A carregar estatísticas…</div>';
  // With the dashboard on top, the list below keeps only what it does not show (corners, cards…).
  const shown = dash ? new Set(['ball_possession', 'dangerous_attacks', 'shots_on_target', 'shots_off_target', 'xg']) : new Set();
  const stats = (x.stats?.length ? x.stats : liveStatsFallback()).filter((s) => !shown.has(s.key));
  const bars = stats.map((s) => {
    const total = (s.home || 0) + (s.away || 0);
    const hp = total ? Math.round(((s.home || 0) / total) * 100) : 50;
    const fmt = (v) => (s.key === 'xg' ? Number(v).toFixed(2) : `${v}${s.unit || ''}`);
    return `<div class="stat-row"><div class="stat-vals"><b>${esc(fmt(s.home))}</b><span>${esc(s.label)}</span><b>${esc(fmt(s.away))}</b></div>
      <div class="stat-bar"><i class="w${Math.round(hp / 5) * 5}"></i></div></div>`;
  }).join('');
  const inc = (x.incidents || []).map((i) => `<div class="incident ${i.side || ''}"><span class="inc-min">${esc(i.minuteLabel || (i.minute !== null && i.minute !== undefined ? `${i.minute}'` : ''))}</span>
    <span class="inc-icon">${INCIDENT_ICON[i.type] || '•'}</span><span>${esc(i.player || '')}${i.side ? ` <small class="muted">(${esc(tname(e, i.side))})</small>` : ''}</span></div>`).join('');
  return `${dash}<div class="grid match-stats-grid">
    <div class="panel"><h3>${dash ? 'Outras estatísticas' : 'Estatísticas'}</h3>${bars || '<p class="muted">Sem estatísticas para este jogo.</p>'}</div>
    <div class="panel"><h3>Cronologia</h3>${inc || '<p class="muted">Sem golos nem cartões até agora.</p>'}</div>
  </div>`;
}

/** Live socket stats (possession, shots, corners, xG) when the REST stats are not in yet. */
function liveStatsFallback() {
  const l = state.match.live;
  if (!l?.home || !l?.away) return [];
  return [['possession', 'Posse de bola', '%'], ['xg', 'Golos esperados (xG)', ''], ['shots_total', 'Remates', ''], ['corners', 'Cantos', '']]
    .filter(([k]) => l.home[k] !== undefined && l.away[k] !== undefined)
    .map(([k, label, unit]) => ({ key: k === 'possession' ? 'ball_possession' : k, label, unit, home: Number(l.home[k]), away: Number(l.away[k]) }));
}

function sportStatsView(e) {
  const x = state.match.extras;
  if (e.status === 'scheduled') return '<div class="panel empty">As estatísticas aparecem quando o jogo começar.</div>';
  if (e.source === 'manual') return '<div class="panel empty">Sem estatísticas para este evento.</div>';
  if (!x) return '<div class="loading">A carregar estatísticas…</div>';
  const bars = (stats) => stats.map((st) => {
    const total = st.home + st.away;
    const hp = total ? (st.home / total) * 100 : 50;
    return `<div class="stat-row"><div class="stat-vals"><b>${esc(`${st.home}${st.unit || ''}`)}</b><span>${esc(st.label)}</span><b>${esc(`${st.away}${st.unit || ''}`)}</b></div>
      <div class="stat-bar"><i data-w="${hp}"></i></div></div>`;
  }).join('');
  const groups = [...(x.sets || [])];
  // Serve statistics streamed during a tennis match — shown as a live head-to-head panel (BET62 colours).
  let livePanel = '';
  const live = state.match.live;
  if (e.sport === 'tenis' && live?.home && live?.away) {
    const liveStats = Object.keys(live.home).filter((k) => Number.isFinite(Number(live.home[k])) && Number.isFinite(Number(live.away[k])))
      .map((k) => ({ label: TENNIS_STAT[k] || k.replace(/_/g, ' '), home: Number(live.home[k]), away: Number(live.away[k]), unit: /pct/.test(k) ? '%' : '' }));
    if (liveStats.length) livePanel = tennisLivePanel(liveStats, e);
  } else if (e.sport === 'basquetebol' && live?.home && live?.away) {
    livePanel = basketLivePanel(live, e);
  }
  const sideName = (k) => (k === 'home' ? e.home : k === 'away' ? e.away : '');
  const tables = (x.tables || []).map((t) => `<div class="panel"><h3>${esc(t.title || sideName(t.side))}</h3><div class="table-wrap"><table>
    <thead><tr>${t.columns.map(([, l], i) => `<th${i ? ' class="num"' : ''}>${esc(l === 'Casa' ? tname(e, 'home') : l === 'Fora' ? tname(e, 'away') : l)}</th>`).join('')}</tr></thead>
    <tbody>${t.rows.map((r) => `<tr>${t.columns.map(([k], i) => `<td${i ? ' class="num"' : ''}>${esc(r[k] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`).join('');
  const detail = x.setsDetail || e.clock;
  const title = e.sport === 'tenis' ? 'Parciais' : 'Resultado';
  const body = groups.map((g) => `<div class="panel"><h3>${esc(g.set)}</h3>${bars(g.stats)}</div>`).join('') + tables;
  return `<div class="insight-stack">${detail ? `<div class="panel"><h3>${title}</h3><p class="sets-detail">${esc(detail)}</p></div>` : ''}
    ${livePanel}
    ${body || (livePanel ? '' : '<div class="panel empty">Sem estatísticas detalhadas para este jogo.</div>')}</div>`;
}

// One live head-to-head row: home value (green) · label · away value (pink), over a bar sized by the home
// share. Bar widths are set through the CSSOM from data-w (afterMatchRender), since the CSP forbids inline
// styles. { home, away, label, unit }.
function lvsRow(s) {
  const total = Number(s.home) + Number(s.away);
  const hp = total > 0 ? Math.max(4, Math.min(96, Math.round((Number(s.home) / total) * 100))) : 50;
  return `<div class="lvs-row">
    <div class="lvs-top"><b class="h">${esc(`${s.home}${s.unit || ''}`)}</b><span>${esc(s.label)}</span><b class="a">${esc(`${s.away}${s.unit || ''}`)}</b></div>
    <div class="lvs-bar"><i class="h" data-w="${hp}"></i></div>
  </div>`;
}
const lvsHead = (e) => `<div class="lvs-head"><span class="lvs-dot" aria-hidden="true"></span>Estatísticas ao vivo
  <span class="lvs-teams"><em class="h">${esc(tname(e, 'home'))}</em> · <em class="a">${esc(tname(e, 'away'))}</em></span></div>`;

// Live head-to-head stats panel for a tennis match (aces, breaks, 1st-serve %…), in the site's colours.
function tennisLivePanel(stats, e) {
  return `<div class="panel lvs">${lvsHead(e)}${stats.map(lvsRow).join('')}</div>`;
}

// Live basketball panel: the score by quarter, then a head-to-head (points, share, best period). The ball
// is not provided by the feed, so this is the live read of the game. Built from the quarter stats the
// tracker streams (state.match.live).
function basketLivePanel(live, e) {
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const qKeys = Object.keys(live.home || {}).filter((k) => /^(q\d|ot\d?)$/i.test(k)).sort((a, b) => a.localeCompare(b));
  const th = num(e.homeScore), ta = num(e.awayScore);
  const hq = qKeys.map((k) => num(live.home[k])), aq = qKeys.map((k) => num(live.away[k]));
  const grid = qKeys.length ? `<div class="bq">
    <div class="bq-row bq-head"><span></span>${qKeys.map((k) => `<b>${esc(k.toUpperCase())}</b>`).join('')}<b>T</b></div>
    <div class="bq-row"><span class="h">${esc(tname(e, 'home'))}</span>${hq.map((v) => `<i>${v}</i>`).join('')}<i class="tot">${th}</i></div>
    <div class="bq-row"><span class="a">${esc(tname(e, 'away'))}</span>${aq.map((v) => `<i>${v}</i>`).join('')}<i class="tot">${ta}</i></div>
  </div>` : '';
  const tot = th + ta;
  const stats = [
    { label: 'Pontos', home: th, away: ta },
    { label: '% dos pontos', home: tot ? Math.round((th / tot) * 100) : 50, away: tot ? Math.round((ta / tot) * 100) : 50, unit: '%' },
  ];
  if (hq.length) stats.push({ label: 'Melhor período', home: Math.max(...hq), away: Math.max(...aq) });
  return `<div class="panel lvs">${lvsHead(e)}${basketMomentum(e)}${grid}${stats.map(lvsRow).join('')}</div>`;
}

// "Corrida do jogo": the lead (home − away) over the sequence of scoring events, from the points timeline
// the tracker streams (state.match.extras.incidents). Each event moves the lead by one — the feed emits one
// event per point — so the curve tracks the real swing: green area where home leads, pink where away does.
function basketMomentum(e) {
  const inc = (state.match.extras?.incidents || []).filter((a) => a.type === 'goal' && (a.side === 'home' || a.side === 'away'));
  if (inc.length < 4) return '';
  let h = 0, a = 0; const lead = [0];
  for (const ev of inc) { if (ev.side === 'home') h++; else a++; lead.push(h - a); }
  const W = 320, H = 116, pad = 14, n = lead.length;
  const span = Math.max(Math.max(...lead), -Math.min(...lead), 3) + 1;
  const x = (i) => pad + i * (W - 2 * pad) / (n - 1);
  const y = (v) => H / 2 - (v / span) * (H / 2 - pad);
  const linePath = lead.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const yz = y(0), zf = (yz / H).toFixed(3), last = lead[n - 1];
  const area = `${linePath} L${x(n - 1).toFixed(1)} ${yz.toFixed(1)} L${x(0).toFixed(1)} ${yz.toFixed(1)} Z`;
  const col = last >= 0 ? '#51c580' : '#ff6890';
  const leadLabel = `${last > 0 ? '+' : ''}${last}`;
  const leader = last > 0 ? tname(e, 'home') : last < 0 ? tname(e, 'away') : 'Empate';
  const cls = last > 0 ? 'h' : last < 0 ? 'a' : '';
  return `<div class="bm-wrap">
    <div class="bm-head"><span>Corrida do jogo</span><b class="${cls}">${last === 0 ? 'Empate' : `${esc(leader)} ${leadLabel}`}</b></div>
    <svg class="bm" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Vantagem ao longo do jogo">
      <defs><linearGradient id="bmg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#51c580" stop-opacity=".4"/><stop offset="${zf}" stop-color="#51c580" stop-opacity="0"/>
        <stop offset="${zf}" stop-color="#ff6890" stop-opacity="0"/><stop offset="1" stop-color="#ff6890" stop-opacity=".4"/>
      </linearGradient></defs>
      <line x1="${pad}" y1="${yz.toFixed(1)}" x2="${W - pad}" y2="${yz.toFixed(1)}" stroke="#3e444b" stroke-width="1" stroke-dasharray="3 4"/>
      <path d="${area}" fill="url(#bmg)"/>
      <path d="${linePath}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${x(n - 1).toFixed(1)}" cy="${y(last).toFixed(1)}" r="3.5" fill="${col}"/>
    </svg></div>`;
}

const TENNIS_STAT = {
  aces: 'Ases', double_faults: 'Duplas faltas', first_serve_pct: '1.º serviço (%)', first_serve_won_pct: 'Pontos ganhos no 1.º serviço (%)',
  second_serve_won_pct: 'Pontos ganhos no 2.º serviço (%)', break_points_saved_pct: 'Break points salvos (%)',
  break_points_won_pct: 'Break points convertidos (%)', breaks: 'Breaks', service_points_won: 'Pontos ganhos no serviço',
};

// ---------- live widget: football mini-pitch / tennis court ----------
// Lives above the bet slip on wide screens (between the top menu and the slip) and above the
// tabs of the match page on narrow ones. One node per match, moved between the two slots, so
// the ball keeps animating across re-renders.

// A real football (the 12 pentagons and 20 hexagons of a truncated icosahedron, seams curved
// along the sphere, shaded), the same as the app icon's.
const BALL_SVG = `<svg viewBox="0 0 64 64" class="trk-ball-svg" aria-hidden="true"><defs><radialGradient id="trkbs" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".55" stop-color="#000" stop-opacity=".05"/><stop offset=".85" stop-color="#000" stop-opacity=".28"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></radialGradient><radialGradient id="trkbh" cx="34%" cy="27%" r="30%"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><clipPath id="trkbc"><circle cx="32" cy="32" r="30"/></clipPath></defs><circle cx="32" cy="32" r="31.2" fill="#0d1114" opacity=".35"/><g clip-path="url(#trkbc)"><circle cx="32" cy="32" r="30" fill="#f4f6f8"/><polygon points="2.6,38.3 3.2,40.4 3.8,42.3 4.5,44.0 5.2,45.6 4.5,44.0 3.8,42.4 3.3,40.8 2.9,39.1 2.3,36.2 2.0,33.2 2.0,30.3 2.3,27.3 2.4,26.9 2.4,26.5 2.5,26.1 2.6,25.7 2.1,28.6 2.0,31.7 2.1,34.9" fill="#15191d" stroke="#15191d" stroke-width="0.6" stroke-linejoin="round"/><polygon points="29.3,61.7 26.3,61.2 23.4,60.5 20.5,59.4 17.8,58.1 16.5,57.6 15.3,56.9 14.2,56.1 13.1,55.3 14.7,56.5 16.6,57.7 18.6,58.8 20.9,59.8 23.8,60.8 26.6,61.5 29.4,61.8 32.1,62.0 31.3,61.9 30.6,61.9 30.0,61.9" fill="#15191d" stroke="#15191d" stroke-width="0.6" stroke-linejoin="round"/><polygon points="12.5,9.5 12.9,8.8 13.4,8.3 14.0,7.9 14.6,7.5 12.9,8.8 11.2,10.2 9.6,12.0 7.9,14.0 6.0,16.8 4.5,19.8 3.4,22.7 2.6,25.7 2.5,26.1 2.4,26.5 2.4,26.9 2.3,27.3 2.8,25.1 3.6,23.0 4.7,20.9 6.0,19.0 7.3,16.3 8.8,13.8 10.5,11.5" fill="none" stroke="#9aa3ad" stroke-width="0.6" stroke-linejoin="round"/><polygon points="59.6,20.2 58.1,17.2 56.2,14.3 54.0,11.7 51.6,9.2 50.2,8.1 48.8,7.2 47.5,6.3 46.2,5.6 47.4,6.3 48.6,7.0 49.6,8.0 50.4,9.2 52.6,11.3 54.6,13.6 56.3,16.1 57.8,18.7 59.1,20.1 60.0,21.6 60.6,23.2 61.1,24.8 60.8,23.7 60.5,22.6 60.1,21.5" fill="none" stroke="#9aa3ad" stroke-width="0.6" stroke-linejoin="round"/><polygon points="20.9,59.8 23.8,60.8 26.6,61.5 29.4,61.8 32.1,62.0 31.3,61.9 30.6,61.9 30.0,61.9 29.3,61.7 31.4,61.5 33.5,61.1 35.5,60.3 37.6,59.2 32.5,60.3 27.4,60.4 22.5,59.7 17.8,58.1 16.5,57.6 15.3,56.9 14.2,56.1 13.1,55.3 14.7,56.5 16.6,57.7 18.6,58.8" fill="none" stroke="#9aa3ad" stroke-width="0.6" stroke-linejoin="round"/><polygon points="50.4,9.2 49.6,8.0 48.6,7.0 47.4,6.3 46.2,5.6 43.5,4.2 40.6,3.2 37.6,2.5 34.6,2.1 32.5,2.0 30.4,2.0 28.2,2.2 25.9,2.6 27.4,2.3 28.9,2.1 30.4,2.3 31.9,3.3 34.4,4.0 36.8,4.9 39.2,6.2 41.6,7.7 44.0,7.7 46.3,7.9 48.4,8.5" fill="none" stroke="#9aa3ad" stroke-width="0.6" stroke-linejoin="round"/><polygon points="7.2,42.5 5.7,41.8 4.5,41.0 3.6,40.1 2.9,39.1 3.3,40.8 3.8,42.4 4.5,44.0 5.2,45.6 6.8,48.3 8.7,50.9 10.8,53.2 13.1,55.3 14.2,56.1 15.3,56.9 16.5,57.6 17.8,58.1 16.8,56.9 15.9,55.5 15.2,53.8 14.7,52.0 12.5,49.8 10.5,47.5 8.8,45.1" fill="none" stroke="#9aa3ad" stroke-width="0.6" stroke-linejoin="round"/><polygon points="58.8,37.7 57.6,40.3 56.1,42.7 54.3,45.0 52.4,47.2 51.7,49.6 50.9,51.8 49.9,53.8 48.7,55.6 49.6,55.7 50.4,55.5 51.0,55.1 51.6,54.6 53.7,52.6 55.6,50.4 57.3,48.0 58.8,45.4 59.8,43.2 60.6,41.0 61.2,38.8 61.6,36.6 61.3,36.9 60.8,37.3 60.0,37.5" fill="none" stroke="#9aa3ad" stroke-width="0.6" stroke-linejoin="round"/><polygon points="31.9,3.3 34.4,4.0 36.8,4.9 39.2,6.2 41.6,7.7 44.0,7.7 46.3,7.9 48.4,8.5 50.4,9.2 49.6,8.0 48.6,7.0 47.4,6.3 46.2,5.6 43.5,4.2 40.6,3.2 37.6,2.5 34.6,2.1 34.0,2.0 33.3,2.2 32.6,2.6" fill="#15191d" stroke="#15191d" stroke-width="0.6" stroke-linejoin="round"/><polygon points="58.8,37.7 60.0,37.5 60.8,37.3 61.3,36.9 61.6,36.6 61.9,33.6 61.9,30.7 61.7,27.7 61.1,24.8 60.6,23.2 60.0,21.6 59.1,20.1 57.8,18.7 57.9,20.5 57.7,22.5 57.2,24.6 56.5,26.7 57.5,29.4 58.2,32.2 58.7,35.0" fill="#15191d" stroke="#15191d" stroke-width="0.6" stroke-linejoin="round"/><polygon points="61.1,24.8 60.6,23.2 60.0,21.6 59.1,20.1 57.8,18.7 57.9,20.5 57.7,22.5 57.2,24.6 56.5,26.7 54.6,26.2 52.5,25.8 50.2,25.4 47.7,25.1 51.5,28.2 54.7,31.4 57.2,34.6 58.8,37.7 60.0,37.5 60.8,37.3 61.3,36.9 61.6,36.6 61.9,33.6 61.9,30.7 61.7,27.7" fill="none" stroke="#9aa3ad" stroke-width="0.6" stroke-linejoin="round"/><polygon points="19.4,14.9 19.6,12.6 19.9,10.5 20.3,8.6 20.8,7.0 18.5,7.2 16.3,7.7 14.3,8.5 12.5,9.5 10.5,11.5 8.8,13.8 7.3,16.3 6.0,19.0 6.7,19.6 7.7,20.4 8.9,21.3 10.3,22.3 12.3,20.3 14.5,18.4 16.9,16.6" fill="#15191d" stroke="#15191d" stroke-width="0.6" stroke-linejoin="round"/><polygon points="43.6,45.7 41.4,47.8 39.1,49.8 36.8,51.5 34.4,53.1 35.3,55.0 36.1,56.7 36.9,58.1 37.6,59.2 35.5,60.3 33.5,61.1 31.4,61.5 29.3,61.7 34.4,61.5 39.4,60.4 44.2,58.4 48.7,55.6 49.9,53.8 50.9,51.8 51.7,49.6 52.4,47.2 50.4,47.1 48.3,46.8 46.0,46.3" fill="none" stroke="#9aa3ad" stroke-width="0.6" stroke-linejoin="round"/><polygon points="12.5,9.5 10.5,11.5 8.8,13.8 7.3,16.3 6.0,19.0 6.7,19.6 7.7,20.4 8.9,21.3 10.3,22.3 10.1,25.2 10.2,28.1 10.4,31.1 10.9,34.1 12.2,29.0 14.1,24.0 16.5,19.3 19.4,14.9 19.6,12.6 19.9,10.5 20.3,8.6 20.8,7.0 18.5,7.2 16.3,7.7 14.3,8.5" fill="none" stroke="#9aa3ad" stroke-width="0.6" stroke-linejoin="round"/><polygon points="43.6,45.7 41.4,47.8 39.1,49.8 36.8,51.5 34.4,53.1 35.3,55.0 36.1,56.7 36.9,58.1 37.6,59.2 40.5,58.7 43.4,57.9 46.1,56.9 48.7,55.6 49.9,53.8 50.9,51.8 51.7,49.6 52.4,47.2 50.4,47.1 48.3,46.8 46.0,46.3" fill="#15191d" stroke="#15191d" stroke-width="0.6" stroke-linejoin="round"/><polygon points="41.6,7.7 39.2,6.2 36.8,4.9 34.4,4.0 31.9,3.3 29.0,3.8 26.2,4.6 23.4,5.6 20.8,7.0 20.3,8.6 19.9,10.5 19.6,12.6 19.4,14.9 21.7,15.8 24.2,16.8 26.6,18.0 29.2,19.3 32.0,18.1 34.8,17.1 37.5,16.3 40.3,15.6 40.7,13.3 41.1,11.2 41.4,9.3" fill="none" stroke="#9aa3ad" stroke-width="0.6" stroke-linejoin="round"/><polygon points="23.0,49.5 22.3,46.9 21.6,44.2 21.1,41.4 20.7,38.4 18.0,37.4 15.5,36.3 13.1,35.2 10.9,34.1 9.6,36.3 8.6,38.4 7.8,40.5 7.2,42.5 8.8,45.1 10.5,47.5 12.5,49.8 14.7,52.0 16.5,51.6 18.6,51.1 20.7,50.4" fill="#15191d" stroke="#15191d" stroke-width="0.6" stroke-linejoin="round"/><polygon points="23.0,49.5 22.3,46.9 21.6,44.2 21.1,41.4 20.7,38.4 18.0,37.4 15.5,36.3 13.1,35.2 10.9,34.1 10.4,31.1 10.2,28.1 10.1,25.2 10.3,22.3 8.4,27.3 7.2,32.4 6.8,37.5 7.2,42.5 8.8,45.1 10.5,47.5 12.5,49.8 14.7,52.0 16.5,51.6 18.6,51.1 20.7,50.4" fill="none" stroke="#9aa3ad" stroke-width="0.6" stroke-linejoin="round"/><polygon points="29.8,31.0 32.7,31.9 35.6,32.8 38.5,33.8 41.2,34.6 43.1,32.2 44.7,29.8 46.3,27.5 47.7,25.1 50.2,25.4 52.5,25.8 54.6,26.2 56.5,26.7 53.3,23.4 49.5,20.4 45.1,17.8 40.3,15.6 37.5,16.3 34.8,17.1 32.0,18.1 29.2,19.3 29.3,22.1 29.4,25.0 29.6,28.0" fill="none" stroke="#9aa3ad" stroke-width="0.6" stroke-linejoin="round"/><polygon points="20.7,38.4 21.1,41.4 21.6,44.2 22.3,46.9 23.0,49.5 25.8,50.7 28.6,51.7 31.5,52.5 34.4,53.1 36.8,51.5 39.1,49.8 41.4,47.8 43.6,45.7 43.2,43.1 42.6,40.3 42.0,37.5 41.2,34.6 38.5,33.8 35.6,32.8 32.7,31.9 29.8,31.0 27.4,32.9 25.1,34.8 22.8,36.6" fill="none" stroke="#9aa3ad" stroke-width="0.6" stroke-linejoin="round"/><polygon points="29.8,31.0 32.7,31.9 35.6,32.8 38.5,33.8 41.2,34.6 43.1,32.2 44.7,29.8 46.3,27.5 47.7,25.1 46.0,22.6 44.2,20.1 42.3,17.8 40.3,15.6 37.5,16.3 34.8,17.1 32.0,18.1 29.2,19.3 29.3,22.1 29.4,25.0 29.6,28.0" fill="#15191d" stroke="#15191d" stroke-width="0.6" stroke-linejoin="round"/><circle cx="32" cy="32" r="30" fill="url(#trkbs)"/><circle cx="32" cy="32" r="30" fill="url(#trkbh)"/></g><circle cx="32" cy="32" r="30" fill="none" stroke="#0d1114" stroke-opacity=".55" stroke-width="0.9"/></svg>`;

function footballWidget(e) {
  const flags = ['tl', 'tr', 'bl', 'br'].map((c) => `<i class="trk-corner c-${c}"></i><i class="trk-flag f-${c}"></i>`).join('');
  return `<div class="trk" data-kind="football">
    <div class="trk-head"><span class="trk-team"><i class="trk-dot home"></i>${esc(tname(e, 'home'))}</span>
      <span class="trk-score"><b id="trkHomeScore">${e.homeScore ?? 0}</b><span>-</span><b id="trkAwayScore">${e.awayScore ?? 0}</b><small id="trkClock">${esc(e.clock || '')}</small></span>
      <span class="trk-team away">${esc(tname(e, 'away'))}<i class="trk-dot away"></i></span></div>
    <div class="trk-turf"><div class="trk-pitch" id="trkPitch">
      <div class="trk-mark" aria-hidden="true">BET<span>62</span></div>
      <div class="trk-arrow" id="trkArrow"></div>
      <i class="trk-half"></i><i class="trk-circle"></i><i class="trk-spot"></i>
      <i class="trk-box l"></i><i class="trk-box r"></i><i class="trk-six l"></i><i class="trk-six r"></i>
      <i class="trk-pen l"></i><i class="trk-pen r"></i><i class="trk-arc l"></i><i class="trk-arc r"></i>
      ${flags}
      <div class="trk-goal l"><i></i></div><div class="trk-goal r"><i></i></div>
      <div class="trk-trails" id="trkTrails"></div>
      <div class="trk-3d" id="trk3dHost"></div>
      <div class="trk-ball" id="trkBall">${BALL_SVG}</div>
      <div class="trk-player" id="trkPlayer" hidden></div>
      <div class="trk-badge" id="trkBadge"><i class="trk-badge-bar"></i><div><b id="trkBadgeTeam"></b><small id="trkBadgeText"></small></div></div>
      <div class="trk-card" id="trkCard" aria-hidden="true"></div>
      <p class="trk-3d-off">Campo 3D indisponível neste aparelho.</p>
      <div class="trk-clip" id="trkClip" aria-hidden="true"><video id="trkClipVideo" muted playsinline preload="none" disablepictureinpicture></video>
        <div class="trk-clip-goal"><b id="trkClipLabel">GOLO!</b><span>BET62</span></div></div>
    </div></div>
    <p class="trk-note" id="trkNote"></p>
  </div>`;
}

function tennisWidget(e) {
  return `<div class="trk" data-kind="tennis">${expandBtn()}
    <div class="trk-head"><span class="trk-team">${sideBadge(e, 'home', 'mini')}${esc(tname(e, 'home'))}</span>
      <span class="trk-score"><b id="trkSetLabel">S1</b><small id="trkPoint">—</small></span>
      <span class="trk-team away">${esc(tname(e, 'away'))}${sideBadge(e, 'away', 'mini')}</span></div>
    <div class="court-wrap"><div class="court" id="trkCourt">
      <i class="court-alley top"></i><i class="court-alley bottom"></i><i class="court-service l"></i><i class="court-service r"></i>
      <i class="court-center l"></i><i class="court-center r"></i><i class="court-net"></i>
      <div class="court-ball" id="trkTennisBall"></div>
    </div></div>
    <div class="court-sets" id="trkSets"></div>
    <p class="trk-note">A bola marca quem serve e de que lado do campo (pares/ímpares de pontos).</p>
  </div>`;
}

// The live 3D court (tennis / basketball / cricket): the TheSports 3D widget, embedded as an iframe. The
// match page asks /api/events/:id/court-widget for the URL (resolved from the match's tracker).
function courtWidget(e) {
  return `<div class="trk" data-kind="court">${expandBtn()}
    <div class="trk-head"><span class="trk-team">${sideBadge(e, 'home', 'mini')}${esc(tname(e, 'home'))}</span>
      <span class="trk-score"><b id="courtHomeScore">${e.homeScore ?? 0}</b><span>-</span><b id="courtAwayScore">${e.awayScore ?? 0}</b></span>
      <span class="trk-team away">${esc(tname(e, 'away'))}${sideBadge(e, 'away', 'mini')}</span></div>
    <div class="court3d-turf"><iframe id="courtFrame" class="court3d-frame" title="Campo 3D ao vivo" allowtransparency="true" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin" loading="lazy"></iframe>
      <p class="trk-3d-off" id="courtOff">Campo 3D indisponível para este jogo.</p></div>
    <p class="trk-note" id="courtNote">A carregar o campo ao vivo…</p>
  </div>`;
}

// Fallback for a live game with no court (tennis/cricket) and no football pitch: the team names and score
// up top, and the "Momento do jogo" pressure graph below, so there's always a live read of the game.
function momentumWidget(e) {
  return `<div class="trk trk-mom-card" data-kind="momentum">
    <div class="trk-head"><span class="trk-team">${sideBadge(e, 'home', 'mini')}${esc(tname(e, 'home'))}</span>
      <span class="trk-score"><b id="momHomeScore">${e.homeScore ?? 0}</b><span>-</span><b id="momAwayScore">${e.awayScore ?? 0}</b><small id="momClock">${esc(e.clock || '')}</small></span>
      <span class="trk-team away">${esc(tname(e, 'away'))}${sideBadge(e, 'away', 'mini')}</span></div>
    <div class="trk-mom" id="trkMom">${momentumSvg(state.match.analytics, e)}</div>
    <p class="trk-note">Momento do jogo — quem está a pressionar, do apito ao fim.</p>
  </div>`;
}
function ensureMomentum() {
  const m = state.match, w = m.widget, e = m.data;
  if (!w || m.widgetKind !== 'momentum' || !e) return;
  const host = $('#trkMom', w);
  if (host) host.innerHTML = momentumSvg(m.analytics, e);
  const set = (id, v) => { const el = $(id, w); if (el) el.textContent = v; };
  set('#momHomeScore', e.homeScore ?? 0); set('#momAwayScore', e.awayScore ?? 0); set('#momClock', e.clock || '');
}

// BETBY mini-field (minicampo): BETBY's own live tracker page for a BETBY game, in every sport it covers
// (football, basketball, tennis, ice hockey…). The server sends its address as `betbyTracker`.
function betbyWidget(e) {
  return `<div class="trk" data-kind="betby">${expandBtn()}
    <div class="trk-head"><span class="trk-team">${sideBadge(e, 'home', 'mini')}${esc(tname(e, 'home'))}</span>
      <span class="trk-score"><b>${e.homeScore ?? 0}</b><span>-</span><b>${e.awayScore ?? 0}</b></span>
      <span class="trk-team away">${esc(tname(e, 'away'))}${sideBadge(e, 'away', 'mini')}</span></div>
    <div class="betby-turf"><iframe id="betbyFrame" class="betby-frame" title="Minicampo ao vivo" scrolling="no" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-popups" loading="lazy" allow="fullscreen"></iframe></div>
  </div>`;
}
// The tracker stacks a scoreboard, the field and an icon bar: about 0.72 × width + 150 px, less for a flat
// court (per sport, from the server) — or, with the admin's switch on 'auto', the page's own height message.
// The admin's switch: 'admin' = the per-sport sizes only (the tracker's height messages ignored); 'auto' = the
// tracker's own height only (the sizes ignored). One never mixes with the other.
const betbyAutoSize = () => state.config?.betbyTracker?.sizeMode === 'auto';
// The provider drawing the mini-field (statscore, betgenius, oddin…), from its address: each has its own layout.
function betbyProvider(url) {
  try {
    const u = new URL(String(url || ''));
    const p = u.searchParams.get('providers');
    if (p) { const id = String(JSON.parse(p)?.id || '').toLowerCase(); if (/^[a-z0-9_-]{2,20}$/.test(id)) return id; }
    const host = u.hostname.toLowerCase().split('.');
    return host.length >= 2 ? host[host.length - 2] : null;
  } catch { return null; }
}
function betbySizePct() {
  if (betbyAutoSize()) return null;
  return betbyAdminPct();
}
function betbyAdminPct() {
  const sizes = state.config?.betbyTracker?.sizes || {};
  const sport = state.match.data?.sport;
  const prov = betbyProvider(state.match.betbyUrl);
  const own = Number(prov ? sizes[`${sport}@${prov}`] : NaN);
  if (Number.isFinite(own) && own > 0) return own;
  const pct = Number(sizes[sport]);
  return Number.isFinite(pct) && pct > 0 ? pct : null;
}
// Automatic mode: the height BETBY reported last time for this sport + provider, so the mini-field opens
// at its size (no dark band while it loads). This device's own memory first (same width), then what the
// site learned from every player (adjusted to this width: the field grows with it, the bars do not).
const BB_HEIGHTS = 'bet62_bbh';
const bbKey = () => `${state.match.data?.sport || ''}@${betbyProvider(state.match.betbyUrl) || ''}`;
function learnedBetbyHeight(w) {
  const k = bbKey();
  try {
    const own = JSON.parse(localStorage.getItem(BB_HEIGHTS) || '{}')[`${k}@${Math.round(w / 10)}`];
    if (Number(own) > 150) return Number(own);
  } catch { /* no storage */ }
  const site = state.config?.betbyTracker?.learned?.[k];
  if (site && Number(site.h) > 150 && Number(site.w) > 0) return Math.round(Number(site.h) + 0.72 * (w - Number(site.w)));
  return null;
}
function rememberBetbyHeight(w, h) {
  try {
    const all = JSON.parse(localStorage.getItem(BB_HEIGHTS) || '{}');
    all[`${bbKey()}@${Math.round(w / 10)}`] = Math.round(h);
    const keys = Object.keys(all);
    if (keys.length > 60) delete all[keys[0]];
    localStorage.setItem(BB_HEIGHTS, JSON.stringify(all));
  } catch { /* no storage */ }
}
function sizeBetbyFrame(frame) {
  const turf = frame?.parentElement;
  const w = turf ? turf.clientWidth : frame?.clientWidth;
  if (!frame || !(w > 0)) return;
  const known = betbyAutoSize() ? learnedBetbyHeight(w) : null;
  if (known) { frame.style.height = `${known}px`; return; }
  // Automatic, but this sport's mini-field never told us its height (tennis): the admin's size for it, if set.
  const pct = betbySizePct() || (betbyAutoSize() ? betbyAdminPct() : null);
  frame.style.height = `${Math.round((0.72 * w + 150) * (pct ? pct / 100 : 1))}px`;
}
function betbyMsgHeight(data) {
  if (typeof data === 'number') return data;
  // BETBY's own frame: { source: 'bt-frame', message: { type: 'bt-frame-height-changed', payload: 413.01 } }.
  const msg = data && typeof data === 'object' ? data.message : null;
  if (msg && typeof msg === 'object' && /height/i.test(String(msg.type || ''))) {
    const h = Number(msg.payload?.height ?? msg.payload);
    return Number.isFinite(h) ? h : NaN;
  }
  if (msg && typeof msg === 'object') return NaN; // other bt-frame messages (loaded, widget loaded…)
  if (data && typeof data === 'object') return Number(data.height ?? data.frameHeight ?? data.scrollHeight ?? data?.payload?.height ?? NaN);
  if (typeof data === 'string' && /height/i.test(data)) {
    try { const o = JSON.parse(data); const h = Number(o.height ?? o.frameHeight ?? NaN); if (Number.isFinite(h)) return h; } catch { /* not JSON */ }
    const m = data.match(/(\d{3,4})/);
    return m ? Number(m[1]) : NaN;
  }
  return NaN;
}
function ensureBetbySize() {
  const m = state.match;
  const frame = m.widget && $('#betbyFrame', m.widget);
  if (!frame) return;
  if (!m.betbySized) sizeBetbyFrame(frame);
  if (m.betbyRO) return; // already watching this frame
  if (typeof ResizeObserver === 'function') {
    m.betbyRO = new ResizeObserver(() => { if (!m.betbySized) sizeBetbyFrame(frame); });
    m.betbyRO.observe(frame.parentElement || frame);
  }
  // Its height messages are taken only from the page's own site (Statscore's tracker, Betgenius…).
  let origin = null;
  try { origin = new URL(m.betbyUrl || '').origin; } catch { origin = state.config?.betbyTracker?.origin || null; }
  m.betbyMsg = (ev) => {
    if (!origin || ev.origin !== origin || state.match.widget !== m.widget) return;
    // The first 3 messages of each mini-field go to the admin (Minicampo BETBY — tamanho): does BETBY send its height?
    m.betbyReported = (m.betbyReported || 0) + 1;
    // …and the first height it sends, however late it comes.
    const hasHeight = Number.isFinite(betbyMsgHeight(ev.data));
    if (m.betbyReported <= 3 || (hasHeight && !m.betbyHeightReported)) {
      if (hasHeight) m.betbyHeightReported = true;
      let sample = '';
      try { sample = typeof ev.data === 'string' ? ev.data : JSON.stringify(ev.data); } catch { sample = String(ev.data); }
      fetch('/api/betby-tracker-msg', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sport: state.match.data?.sport || '', sample: String(sample).slice(0, 300), height: betbyMsgHeight(ev.data) || null }) }).catch(() => {});
    }
    if (!betbyAutoSize()) return;
    const h = betbyMsgHeight(ev.data);
    if (Number.isFinite(h) && h > 150 && h < 2400) {
      m.betbySized = true;
      frame.style.height = `${Math.round(h)}px`;
      // Kept for the next time (this device), and once per game for the site (every player's first view).
      const w = frame.parentElement?.clientWidth || frame.clientWidth;
      if (w > 0) {
        rememberBetbyHeight(w, h);
        if (!m.betbyHeightSent) {
          m.betbyHeightSent = true;
          fetch('/api/betby-tracker-height', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ key: bbKey(), w: Math.round(w), h: Math.round(h) }) }).catch(() => {});
        }
      }
    }
  };
  window.addEventListener('message', m.betbyMsg);
}
function dropBetby() {
  const m = state.match;
  m.betbyRO?.disconnect();
  if (m.betbyMsg) window.removeEventListener('message', m.betbyMsg);
  Object.assign(m, { betbyRO: null, betbyMsg: null, betbySized: false, betbyUrl: null, betbyReported: 0, betbyHeightSent: false, betbyHeightReported: false });
}

// Tennis with no mini-field from BETBY: a scoreboard — each player's sets, the games of every set, the
// point and who serves.
function tennisBoardHtml(e) {
  const t = e.tennis || {};
  const sets = t.sets || [];
  const pts = tennisPoints(t.point);
  const row = (side, i) => `<tr><th>${t.server === side ? '<i class="tn-serve" title="Ao serviço"></i>' : '<i class="tn-serve off"></i>'}${sideBadge(e, side, 'mini')}<span>${esc(tname(e, side))}</span></th>
    <td class="tb-sets">${esc(String(side === 'home' ? e.homeScore ?? 0 : e.awayScore ?? 0))}</td>
    ${sets.map((g, k) => `<td class="${k === sets.length - 1 ? 'cur' : ''}">${esc(String(g[i]))}</td>`).join('')}
    <td class="tb-pt">${pts ? esc(pts[i]) : ''}</td></tr>`;
  return `<table class="tb-table"><thead><tr><th>${liveClock(e)}</th><td>Sets</td>${sets.map((_, k) => `<td>S${k + 1}</td>`).join('')}<td>Ponto</td></tr></thead>
    <tbody>${row('home', 0)}${row('away', 1)}</tbody></table>`;
}
const tennisBoardWidget = (e) => `<div class="trk tb-card" data-kind="tennisboard"><div class="tb-body" id="tbBody">${tennisBoardHtml(e)}</div></div>`;

/** Mounts / moves the widget for the current match into the right slot. */
function mountLiveWidget() {
  const m = state.match;
  const e = m.data;
  const wide = window.matchMedia('(min-width: 1001px)').matches;
  const slot = wide ? $('#sideTracker') : $('#trackerInline');
  // Live video chosen: it takes the tracker's place (beside the slip on wide screens, in the header on phones).
  if (e?.status === 'live' && m.view === 'stream') {
    // Signing in, or the balance crossing zero, opens or closes the player.
    const lock = hasTv(e) ? streamLock() : null;
    const key = `${e.id}|${hasTv(e)}|${lock ? lock.text : 'open'}`;
    if (!m.streamEl || m.streamKey !== key) {
      stopRapid();
      const holder = document.createElement('div');
      holder.innerHTML = streamBox(e);
      m.streamEl = holder.firstElementChild;
      m.streamKey = key;
      if (hasTv(e) && !lock) (e.stream ? loadStream : loadRapid)(e, m.streamEl);
    }
    if (slot && m.streamEl.parentElement !== slot) slot.replaceChildren(m.streamEl);
    return;
  }
  // Leaving the video: the trial player stops (no stream left downloading in the background).
  if (m.rapid) { stopRapid(); m.streamEl?.remove(); m.streamEl = null; m.streamKey = null; }
  // Tennis and cricket use the live SportScore court (TheSports feed). Football uses OUR OWN pitch (WinHouse
  // ball data). Every other sport falls back to the pressure graph ("Momento do jogo"), so a live game is
  // never left with an empty tracker area. (The BETBY mini-field was removed; its player markets stay.)
  const native = e?.status === 'live' && e.court && !state.match.courtFailed && (e.sport === 'criquete' || e.sport === 'tenis') ? 'court' : null;
  const isFootball = e?.status === 'live' && e.sport === 'futebol';
  // Our native football mini-field (2D): a live football game the provider covers (ball position / situations).
  const nativePitch = isFootball && !!e.liveTracker;
  // A BETBY game with BETBY's mini-field: that one, in every sport.
  const kind = e?.status !== 'live' ? null
    : e.betbyTracker ? 'betby'
      : native ? native
        : isFootball ? (nativePitch ? 'football' : 'momentum')
          : e.sport === 'tenis' ? 'tennisboard'
            : 'momentum';
  if (!kind) {
    drop3D(); dropCourt3D(); dropBetby();
    m.widget?.remove();
    m.widget = null;
    if (m.streamEl?.parentElement) m.streamEl.remove();
    return;
  }
  if (!m.widget || m.widgetKind !== kind || (kind === 'betby' && m.betbyUrl !== e.betbyTracker)) {
    drop3D(); dropCourt3D(); dropBetby();
    m.widget?.remove();
    const holder = document.createElement('div');
    holder.innerHTML = kind === 'court' ? courtWidget(e) : kind === 'football' ? footballWidget(e) : kind === 'betby' ? betbyWidget(e) : kind === 'tennisboard' ? tennisBoardWidget(e) : momentumWidget(e);
    m.widget = holder.firstElementChild;
    m.widgetKind = kind;
    if (kind === 'betby') { m.betbyUrl = e.betbyTracker; const f = $('#betbyFrame', m.widget); if (f) f.src = e.betbyTracker; }
  }
  if (slot && m.widget.parentElement !== slot) slot.replaceChildren(m.widget);
  if (kind === 'betby') {
    // The score above the field follows the game (the field itself is BETBY's page).
    const b = m.widget.querySelectorAll('.trk-score b');
    if (b.length === 2) { b[0].textContent = e.homeScore ?? 0; b[1].textContent = e.awayScore ?? 0; }
    ensureBetbySize();
  } else if (kind === 'tennisboard') { const b = $('#tbBody', m.widget); if (b) b.innerHTML = tennisBoardHtml(e); }
  else if (kind === 'court') ensureCourt3D();
  else if (kind === 'football') updateTracker({ instant: true }); // 2D, same idea as our own pitch
  else if (kind === 'momentum') ensureMomentum();
}

// ---------- the football pitch in 3D (public/trk3d.js, loaded when first needed) ----------
// The football tracker is 3D only (the 2D drawing is hidden and not driven); a device that cannot
// draw it gets a short note in its place, the statistics and actions below stay.
let pitch3dModule = null;
let pitch3dFailed = false;

function ensure3D() {
  const m = state.match;
  const w = m.widget;
  if (!w || m.widgetKind !== 'football') return;
  w.classList.toggle('no3d', pitch3dFailed);
  if (m.pitch3d || m.pitch3dLoading || pitch3dFailed) return;
  m.pitch3dLoading = true;
  (pitch3dModule ||= import('./trk3d.js')).then(({ createPitch3D }) => {
    m.pitch3dLoading = false;
    if (m.widget !== w || m.pitch3d) return;
    const badge = $('#trkBadge', w);
    const plabel = $('#trkPlayer', w);
    const quality = qualityTier({
      coarse: !!window.matchMedia?.('(pointer: coarse)').matches, width: window.innerWidth,
      cores: navigator.hardwareConcurrency || 4, saveData: !!navigator.connection?.saveData, memory: navigator.deviceMemory || 4,
    });
    const pitch = createPitch3D($('#trk3dHost', w), {
      quality,
      // The label follows the ball as the camera sees it.
      onFrame: ({ x, y }) => {
        badge.style.left = `${Math.min(80, Math.max(20, x))}%`;
        badge.style.top = `${Math.min(96, Math.max(26, y))}%`;
        if (plabel && !plabel.hidden) {
          plabel.style.left = `${Math.min(80, Math.max(20, x))}%`;
          plabel.style.top = `${Math.min(96, Math.max(26, y))}%`;
        }
      },
    });
    if (!pitch) { pitch3dFailed = true; w.classList.add('no3d'); return; }
    m.pitch3d = pitch;
    updateTracker({ instant: true });
  }).catch(() => { m.pitch3dLoading = false; pitch3dFailed = true; pitch3dModule = null; w.classList.add('no3d'); });
}

function drop3D() {
  const m = state.match;
  m.pitch3d?.destroy();
  m.pitch3d = null;
}

// ---------- the live 3D court for tennis / basketball / cricket (TheSports widget, embedded) ----------
// Ask the server for the match's widget URL and load it into the iframe. Done once per match.
function ensureCourt3D() {
  const m = state.match;
  const w = m.widget;
  if (!w || m.widgetKind !== 'court' || m.courtAsked) return;
  m.courtAsked = true;
  const note = $('#courtNote', w);
  // No court must ever hang on "a carregar": if the widget URL does not resolve quickly (slow SportScore read,
  // no matching fixture, or a sport whose widget will not render), fall back to the momentum graph instead.
  const toMomentum = () => {
    if (m.widget !== w || m.widgetKind !== 'court') return;
    m.courtFailed = true; // mountLiveWidget then picks the momentum graph for this match
    mountLiveWidget();
  };
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => { ctl?.abort(); toMomentum(); }, 8000);
  fetch(`/api/events/${m.id}/court-widget`, { signal: ctl?.signal })
    .then((r) => (r.status === 200 ? r.json() : null))
    .then((d) => {
      clearTimeout(timer);
      if (m.widget !== w || m.widgetKind !== 'court') return;
      const frame = $('#courtFrame', w);
      if (d?.url && frame) {
        frame.src = d.url;
        // Frame the court: the widget renders at a fixed size (court-size), the box is a window over it
        // (court-box clips the band below), court-up slides it to clip the band above. Set by the admin.
        const turf = frame.parentElement, c = d.crop || {};
        // Desktop uses its own values (the mini-court column is a different width); phones use the base ones.
        const wide = window.matchMedia('(min-width: 1001px)').matches;
        if (turf) {
          turf.style.setProperty('--court-size', (wide ? c.pcSize : c.size) ?? 112);
          turf.style.setProperty('--court-box', (wide ? c.pcBox : c.box) ?? 96);
          turf.style.setProperty('--court-up', (wide ? c.pcUp : c.up) ?? 0);
        }
        if (note) note.textContent = 'Campo ao vivo.';
      } else {
        toMomentum(); // no tracker for this game → show the momentum graph, not an empty court
      }
    })
    .catch(() => { clearTimeout(timer); toMomentum(); });
}

function dropCourt3D() {
  const m = state.match;
  m.courtAsked = false;
  // NOTE: courtFailed is NOT reset here (dropCourt3D runs while swapping to the momentum widget); it is reset
  // only when the match changes, so the court is tried once per match and does not flicker every render.
  const frame = m.widget && $('#courtFrame', m.widget);
  if (frame) { try { frame.src = 'about:blank'; } catch { /* gone */ } }
}

function afterMatchRender() {
  // Bar widths are data, set through the CSSOM (the CSP forbids inline styles).
  if (state.match.data?.sport === 'tenis') updateServe(state.match.data);
  $$('#content [data-w]').forEach((el) => { el.style.width = `${Math.max(0, Math.min(100, Number(el.dataset.w) || 0))}%`; });
  // NOTE: the market category bar is NOT auto-scrolled here. Doing it on every refresh (every few seconds)
  // dragged the bar back to the active chip ("Todos") and the player could never reach the ones further
  // right. The bar is centred on the active chip only when the player taps one (centerActiveCat).
  mountLiveWidget();
}

// Bring the active market-category chip into view — called only on a tap, never on a refresh.
function centerActiveCat() {
  const cat = $('.market-cats .active');
  if (cat) cat.parentElement.scrollLeft = cat.offsetLeft - (cat.parentElement.clientWidth - cat.offsetWidth) / 2;
}

function updateTracker({ instant = false } = {}) {
  const m = state.match;
  const w = m.widget;
  if (!w || m.widgetKind !== 'football') return;
  const e = m.data;
  $('#trkHomeScore', w).textContent = e.homeScore ?? 0;
  $('#trkAwayScore', w).textContent = e.awayScore ?? 0;
  $('#trkClock', w).textContent = e.clock || '';
  const b = m.ball;
  const note = $('#trkNote', w);
  note.textContent = m.es ? (m.streaming ? (b?.commentary || '') : 'A aguardar dados de posição deste jogo…')
    : 'Posição da bola indisponível (jogo sem cobertura ao vivo do fornecedor).';
  const ball = $('#trkBall', w);
  const arrow = $('#trkArrow', w);
  const badge = $('#trkBadge', w);
  const plabel = $('#trkPlayer', w);
  const p3 = m.pitch3d;
  if (!b || b.x === undefined || b.x === null) {
    ball.classList.add('idle');
    arrow.style.clipPath = 'polygon(0 0, 0 0, 0 0)';
    badge.classList.remove('on');
    plabel.hidden = true;
    p3?.setBall({ hidden: true });
    return;
  }
  // After a goal's clip: the ball back on the centre spot for the kick-off (no "GOLO!" left on the
  // pitch while the tracker has nothing newer to say).
  if (b.situation === 'goal' && m.kickoff) {
    ball.classList.remove('idle');
    ball.classList.add('instant', 'resting');
    ball.style.left = '50%';
    ball.style.top = '50%';
    arrow.style.clipPath = 'polygon(0 0, 0 0, 0 0)';
    const ko = m.kickoff.side;
    badge.classList.toggle('on', !!ko);
    badge.classList.toggle('away', ko === 'away');
    badge.classList.remove('hot');
    $('#trkBadgeTeam', w).textContent = ko === 'away' ? tname(e, 'away') : ko === 'home' ? tname(e, 'home') : '';
    $('#trkBadgeText', w).textContent = 'Pontapé de saída';
    badge.style.left = '50%';
    badge.style.top = '92%';
    plabel.hidden = true;
    p3?.setBall({ x: 50, y: 50, side: ko || 'home', resting: true, instant: true });
    m.prevBall = null;
    return;
  }
  // Half time: the ball rests on the centre spot, no arrow, no trail; the badge says "Intervalo".
  if (b.situation === 'halftime') {
    ball.classList.remove('idle');
    ball.classList.add('instant', 'resting');
    ball.style.left = '50%';
    ball.style.top = '50%';
    arrow.style.clipPath = 'polygon(0 0, 0 0, 0 0)';
    badge.classList.add('on');
    badge.classList.remove('away', 'hot');
    $('#trkBadgeTeam', w).textContent = '';
    $('#trkBadgeText', w).textContent = 'Intervalo';
    badge.style.left = '50%';
    badge.style.top = '92%';
    plabel.hidden = true;
    p3?.setBall({ x: 50, y: 50, resting: true, instant: true });
    m.prevBall = null;
    return;
  }
  ball.classList.remove('idle', 'resting');
  ball.classList.toggle('instant', instant);
  ball.style.left = `${b.x}%`;
  ball.style.top = `${b.y}%`;

  // The name of the player on the ball (tracker's `ball_player`), hugging it. The 3D pitch's own
  // frame callback (ensure3D) then keeps it on the 3D ball; here it already sits by the 2D ball.
  if (b.player) {
    plabel.textContent = b.player;
    plabel.hidden = false;
    plabel.style.left = `${b.x}%`;
    plabel.style.top = `${b.y}%`;
  } else plabel.hidden = true;

  // Momentum arrow: from the attacking side's own goal line to the ball, stronger when dangerous.
  const side = b.side === 'away' ? 'away' : 'home';
  const danger = DANGER.has(b.situation);
  const depth = side === 'home' ? b.x : 100 - b.x;
  const tier = zoneTier(b.situation, depth);
  const near = side === 'home' ? 0 : 100;
  const dir = b.x >= near ? 1 : -1;
  const body = dir === 1 ? Math.max(near, b.x - 6) : Math.min(near, b.x + 6);
  arrow.style.clipPath = `polygon(${near}% 0%, ${body}% 0%, ${b.x}% 50%, ${body}% 100%, ${near}% 100%)`;
  arrow.className = `trk-arrow ${side} ${tier}`;
  p3?.setBall({ x: b.x, y: b.y, side, tier, situation: b.situation, instant });

  // Situation badge floating near the ball.
  badge.classList.add('on');
  badge.classList.toggle('away', side === 'away');
  badge.classList.toggle('hot', danger);
  $('#trkBadgeTeam', w).textContent = tname(e, side === 'away' ? 'away' : 'home');
  $('#trkBadgeText', w).textContent = SITUATION_LABEL[b.situation] || (b.situation ? String(b.situation).replaceAll('_', ' ') : 'Em jogo');
  badge.style.left = '50%';
  badge.style.top = '92%';

  // Fading trail behind the ball, from where it was to where it is (a comet that dissolves).
  const from = m.prevBall;
  if (!instant && from) {
    const pitch = $('#trkPitch', w).getBoundingClientRect();
    const dx = ((b.x - from.x) / 100) * pitch.width;
    const dy = ((b.y - from.y) / 100) * pitch.height;
    const len = Math.hypot(dx, dy);
    if (len > 6) {
      const box = $('#trkTrails', w);
      const trail = document.createElement('i');
      trail.className = `trk-trail ${danger ? 'hot' : ''}`;
      trail.style.left = `${from.x}%`;
      trail.style.top = `${from.y}%`;
      trail.style.width = `${len}px`;
      trail.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
      box.append(trail);
      trail.addEventListener('animationend', () => trail.remove());
      // A dot at each point along the ball's path, so the comet reads as a continuous trail (as in the mockup).
      const steps = Math.min(12, Math.max(3, Math.round(len / 9)));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const dot = document.createElement('i');
        dot.className = `trk-trail-dot ${danger ? 'hot' : ''}`;
        dot.style.left = `${from.x + (b.x - from.x) * t}%`;
        dot.style.top = `${from.y + (b.y - from.y) * t}%`;
        box.append(dot);
        dot.addEventListener('animationend', () => dot.remove());
      }
      while (box.children.length > 60) box.firstElementChild.remove();
    }
  }
  m.prevBall = null;
}

// ---------- 3D clips over the mini-pitch (goal celebration, corner) ----------
const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The clips are fetched once, in the background, when a live mini-pitch first opens (not on data saver). */
let clipsWarm = false;
let clipExt;
const clipExtension = () => {
  if (clipExt === undefined) {
    const probe = document.createElement('video');
    clipExt = typeof probe.canPlayType === 'function' ? clipFormat((t) => probe.canPlayType(t)) : null;
  }
  return clipExt;
};
function warmClips() {
  if (clipsWarm || navigator.connection?.saveData || !clipExtension()) return;
  clipsWarm = true;
  for (const { src } of Object.values(CLIPS)) {
    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.href = `${src}.${clipExtension()}`;
    document.head.append(link);
  }
}

/**
 * Score seen on the match page: a goal starts the celebration. The highest score seen per side is
 * kept, so the polled score and the live one disagreeing for a moment never celebrate a goal twice.
 */
function noteScore(d, { quiet = false } = {}) {
  const m = state.match;
  const now = { home: Number(d.homeScore) || 0, away: Number(d.awayScore) || 0 };
  const who = quiet || d.status !== 'live' || !d.liveTracker ? null : scorer(m.score, now);
  m.score = m.score ? { home: Math.max(m.score.home, now.home), away: Math.max(m.score.away, now.away) } : now;
  if (who) celebrateGoal(who);
}

/**
 * The goal clip, held on its celebration until the tracker shows the game going again; then the 2D
 * pitch shows play as it is (or, when the hold ran out with the tracker still on "goal", the ball on
 * the centre spot for the kick-off of the side that conceded).
 */
function celebrateGoal(side) {
  const m = state.match;
  const kickoff = side === 'home' ? 'away' : side === 'away' ? 'home' : null;
  playClip('goal', {
    hold: true,
    onEnd: () => { if (m.ball?.situation === 'goal') { m.kickoff = { side: kickoff }; updateTracker({ instant: true }); } },
  });
}

/**
 * Plays one clip over the pitch and goes back to the 2D view when it ends. Skipped (straight to
 * `onEnd`) when nobody would see it: tab hidden, video view open, reduced motion, no codec. A clip that
 * does not start within 3 s (slow network, autoplay refused) is dropped; a tap closes it. With `hold`
 * (the goal), the clip stops on the ball resting in the net with a "GOLO!" moving over it — no replay —
 * until `m.clipHold.release()` (markets open again, the game going again) or GOAL_HOLD.maxMs; a VAR
 * review keeps it and says so.
 */
// Event clips whose video file is not there (yet): once one fails to load we stop asking for it this
// session, so a missing clip makes no noise. Goal/corner always exist, so they are never suppressed.
const clipMissing = new Set();
function playClip(kind, { onEnd, hold = false } = {}) {
  const m = state.match;
  const clip = CLIPS[kind];
  m.clipGate ||= createClipGate();
  if (!clip || clipMissing.has(kind) || !m.clipGate.want(kind)) { onEnd?.(); return; }
  const w = m.widget;
  const box = w && $('#trkClip', w);
  const video = w && $('#trkClipVideo', w);
  if (!video || m.widgetKind !== 'football' || !w.isConnected || document.hidden || reducedMotion() || !clipExtension()) {
    m.clipGate.start(kind, 0);
    onEnd?.();
    return;
  }
  m.clipGate.start(kind, hold ? GOAL_HOLD.maxMs : clip.ms + 4500);
  clearTimeout(m.clipTimer);
  const token = {};
  m.clipToken = token;
  const label = $('#trkClipLabel', w);
  box.classList.remove('held', 'var');
  // Held: frozen once the ball is in the net; released early the clip just plays to its end.
  m.clipHold = hold ? {
    since: Date.now(), sawGoal: false, restarted: false, frozen: false,
    release: () => { if (m.clipHold?.frozen) finish(); else if (m.clipHold) m.clipHold.restarted = true; },
    var: (on) => { box.classList.toggle('var', on); if (label) label.textContent = on ? 'REVISÃO VAR' : 'GOLO!'; },
  } : null;
  const finish = () => {
    if (m.clipToken !== token) return;
    m.clipToken = null;
    m.clipHold = null;
    clearTimeout(m.clipTimer);
    m.clipGate?.stop();
    box.classList.remove('on', 'held', 'var');
    video.ontimeupdate = null;
    video.pause();
    onEnd?.();
  };
  video.ontimeupdate = () => {
    const h = m.clipHold;
    if (m.clipToken !== token || !h || h.frozen || h.restarted || video.currentTime < GOAL_HOLD.freezeAt - 0.25) return;
    // The ball at rest in the net, before the clip's own text: the picture stops, our "GOLO!" moves.
    h.frozen = true;
    video.pause();
    video.currentTime = GOAL_HOLD.freezeAt;
    if (label) label.textContent = 'GOLO!';
    box.classList.add('held');
  };
  video.onended = () => { if (m.clipToken === token && !m.clipHold?.frozen) finish(); };
  video.onerror = () => { if (kind !== 'goal' && !String(kind).startsWith('corner')) clipMissing.add(kind); finish(); };
  // (the box may still be showing a clip this one cut short: started is per clip)
  let started = false;
  video.onplaying = () => {
    if (m.clipToken !== token || started) return;
    started = true;
    box.classList.add('on');
    clearTimeout(m.clipTimer);
    m.clipTimer = setTimeout(finish, hold ? GOAL_HOLD.maxMs : clip.ms + 1500);
  };
  box.onclick = finish;
  m.clipTimer = setTimeout(finish, 3000);
  video.muted = true;
  const src = `${clip.src}.${clipExtension()}`;
  if (video.getAttribute('src') !== src) video.src = src;
  else video.currentTime = 0;
  video.play()?.catch?.(finish);
}

function updateActionsList() {
  const box = state.match.widget && $('#trackerActions', state.match.widget);
  if (!box) return;
  const e = state.match.data;
  const items = [...state.match.actions].reverse().slice(0, 4);
  box.innerHTML = items.map((a) => `<div class="trk-action ${a.team || ''}"><span>${esc(a.minuteLabel || (a.minute !== null && a.minute !== undefined ? `${a.minute}'` : ''))}</span><b>${esc(ACTION_LABEL[a.type] || String(a.type || '').replaceAll('_', ' '))}</b>
    <small>${esc(a.player || (a.team === 'home' ? e?.home : a.team === 'away' ? e?.away : ''))}</small></div>`).join('');
}

// A card the referee shows: our own animation on the pitch (yellow or red), ~2.5 s.
function flashCard(team, color) {
  const w = state.match.widget;
  if (!w || state.match.widgetKind !== 'football') return;
  const card = $('#trkCard', w);
  if (!card) return;
  card.classList.toggle('red', String(color || '').toLowerCase().includes('red') || String(color || '').toLowerCase().includes('verm'));
  card.classList.remove('show');
  void card.offsetWidth; // reinicia a animação
  card.classList.add('show');
}

const POINT_VALUE = { 0: 0, 15: 1, 30: 2, 40: 3, A: 4, AD: 4 };
/** Tennis point as shown to the user: 15 / 30 / 40 / AD. */
const fmtPoint = (p) => (String(p).toUpperCase() === 'A' ? 'AD' : String(p));

function tennisPoints(point) {
  const [h, a] = String(point || '').split('-').map((x) => x.trim());
  return h === undefined || a === undefined || h === '' ? null : [fmtPoint(h), fmtPoint(a)];
}

function updateTennisCourt() {
  const m = state.match;
  const w = m.widget;
  if (!w || m.widgetKind !== 'tennis') return;
  const t = m.data.tennis || {};
  const pts = tennisPoints(t.point);
  $('#trkSetLabel', w).textContent = `S${t.set || 1}`;
  $('#trkPoint', w).textContent = pts ? `${pts[0]} - ${pts[1]}` : '—';
  $('#trkSets', w).innerHTML = (t.sets || []).map(([h, a], i) => `<span class="${i === (t.sets.length - 1) ? 'cur' : ''}"><small>S${i + 1}</small>${h}-${a}</span>`).join('');
  const ball = $('#trkTennisBall', w);
  if (!t.server) { ball.classList.add('idle'); return; }
  // Server at their baseline; deuce court after an even number of points, ad court after odd.
  const raw = String(t.point || '0-0').split('-').map((x) => x.trim().toUpperCase());
  const played = raw.reduce((n, p) => n + (POINT_VALUE[p] ?? (Number(p) || 0)), 0);
  const deuce = played % 2 === 0;
  const home = t.server === 'home';
  ball.classList.remove('idle');
  ball.style.left = home ? '3%' : '97%';
  // Facing the net from the left, the right-hand (deuce) court is the bottom half; from the right, the top.
  ball.style.top = home ? (deuce ? '70%' : '30%') : (deuce ? '30%' : '70%');
}

// A referral link (bet62.plus/GAB052 → /?ref=GAB052): the code is kept for the registration (the
// server also keeps it in a cookie and decides), the address is cleaned and the sign-up form opens.
const REF_KEY = 'b62_ref';
function referralCode() { try { return sessionStorage.getItem(REF_KEY) || ''; } catch { return ''; } }
function captureReferral() {
  const code = new URLSearchParams(location.search).get('ref');
  if (!code || !/^[A-Za-z]{3}\d{3}$/.test(code)) return false;
  try { sessionStorage.setItem(REF_KEY, code.toUpperCase()); } catch { /* private mode */ }
  history.replaceState(null, '', location.pathname + location.hash);
  return true;
}

/** Light theme from 07:00 to 19:00 (the visitor's clock), dark otherwise; no switch to press. */
function applyTheme() {
  const h = new Date().getHours();
  const light = h >= 7 && h < 19;
  document.documentElement.classList.toggle('light', light);
  // As on the BETBY site: theme-color is the page colour; iOS paints the status bar from the solid top edge of
  // the green menu bar under it (a sideways gradient there made it fall back to a frosted, darker tint).
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', light ? '#eceff3' : '#0a0e17');
}

async function init() {
  applyTheme();
  setInterval(applyTheme, 60_000);
  const referred = captureReferral();
  bindChrome();
  autoMode();
  renderSlip();
  // The board is asked for at once, alongside the settings and the account (not after them).
  const boardReq = api('/api/events');
  boardReq.catch(() => {});
  const [config] = await Promise.all([api('/api/config').catch(() => null), refreshMe(), detectPlatformAuth()]);
  state.config = config;
  // Face unlock: track activity, close the session after a long idle, and — if the app was reopened after a
  // long absence — lock straight away so the return goes through Face ID.
  ['pointerdown', 'keydown', 'touchstart', 'visibilitychange'].forEach((ev) => document.addEventListener(ev, () => { if (!document.hidden) touchActivity(); }, { passive: true }));
  if (state.user) {
    touchActivity();
    const away = lastSeenAgo();
    if (passkeyReady() && away >= LOCK_IDLE_MS) lockNow(away >= LOCK_LONG_MS ? 'long' : 'idle');
  }
  setInterval(maybeLock, 30_000);
  applyCasinoCards(config?.casinoCards);
  applyCasinoArt(config?.casinoArt);
  // A new deploy changes the version: reload once so nobody keeps an old page open for hours.
  setInterval(async () => {
    try {
      const c = await api('/api/config');
      if (state.config?.version && c.version && c.version !== state.config.version) updateReady(c.version);
    } catch { /* offline for a moment */ }
  }, 5 * 60_000);
  // Maintenance switched on or off in the admin: the screen comes and goes within a minute.
  setInterval(async () => {
    if (document.hidden) return;
    try {
      const c = await api('/api/config');
      if (JSON.stringify(c.maintenance || null) !== JSON.stringify(state.config?.maintenance || null)) {
        state.config = { ...state.config, maintenance: c.maintenance || null };
        showMaintenance(currentRoute().page);
      }
      // The live provider went down or came back: the live page says so.
      if (!!c.liveDown !== !!state.config?.liveDown) {
        state.config = { ...state.config, liveDown: !!c.liveDown };
        if (currentRoute().page === 'ao-vivo') render({ keepScroll: true });
      }
      // Casino covers (películas) turned on/off or edited in the admin: reflect within a minute, so the
      // operator does not have to reload the whole app to see a new cover on a game.
      if (c.casinoSkins !== state.config?.casinoSkins || JSON.stringify(c.skins || []) !== JSON.stringify(state.config?.skins || [])) {
        state.config = { ...state.config, casinoSkins: c.casinoSkins, skins: c.skins || [] };
      }
    } catch { /* offline for a moment */ }
  }, 60_000);
  if (config) $('#stake').min = config.minStake;
  // A game left open when the tab was closed: bring that balance back now.
  if (state.user?.casinoActive && !(currentRoute().page === 'casino' && currentRoute().sub === 'jogar')) closeCasino();
  render();
  if (referred && !state.user) openAuth('register');
  setTimeout(askPromos, 4000);
  // The casino's lists wait for the board, unless the casino is the page opened.
  const casinoFirst = currentRoute().page === 'casino';
  if (casinoFirst) { loadCasino({ reset: true }); loadCasinoLobby(); }
  await refreshEvents({ prefetched: boardReq });
  document.dispatchEvent(new Event('bet62:ready'));
  if (!casinoFirst) { loadCasino({ reset: true }); loadCasinoLobby(); }
  loadLeagues();
  setInterval(() => { if (!document.hidden && !playingCasino()) loadLeagues(); }, 60_000);
  // My bets: scores, clocks and cash-out values kept fresh while the tickets are on screen.
  setInterval(() => {
    const { page, sub } = currentRoute();
    if (!document.hidden && state.user && (page === 'apostas' || (page === 'perfil' && sub === 'apostas'))) loadBets({ quiet: true });
  }, 10_000);
  // Live events refresh every 10s; the rest of the board rides along.
  setInterval(() => { if (!document.hidden && !playingCasino()) refreshEvents(); }, 5_000);
  // Keep the balance fresh (settlements and admin credits happen server-side).
  setInterval(() => { if (!document.hidden && state.user && !playingCasino()) refreshMe(); }, 20_000);
  // Back to the page: refresh everything right away (hidden tab, reopened app, back/forward cache).
  document.addEventListener('visibilitychange', () => { if (!document.hidden) resume(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) resume(); });
  window.addEventListener('focus', resume);
  window.addEventListener('online', resume);
}

// Rede de segurança: se o arranque falhar a meio (um pedido que rebenta, config em falta), a página
// renderiza na mesma em vez de ficar presa no "A carregar…". O caminho normal não muda.
init().catch((err) => {
  console.error('Arranque falhou:', err);
  try { render(); } catch { /* shell mínimo já está visível */ }
});
