// Instagram banners in BET62's look (igcontent.js): a 1080×1350 JPEG (Instagram's 4:5 feed size; it only takes
// JPEG) drawn from an SVG — the home side's photo (public/img/teams) or the stadium, the green BET62 bar, the
// competition, both shirts in their house colours (kits.js), the kick-off in Lisbon time and the 1X2 prices
// exactly as given. Nothing is invented here: every word and number comes from `game`.
// SVG → pixels with resvg (fonts from server/assets/fonts, so the server needs no system fonts), → JPEG with jpeg-js.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jpeg from 'jpeg-js';

// resvg is a native module: loaded here with a guard so that, should its binary ever fail to load on the server,
// only banner drawing fails (with this message) — never the whole site's start-up.
let Resvg = null;
let resvgError = null;
try { ({ Resvg } = await import('@resvg/resvg-js')); } catch (err) { resvgError = err; }

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FONTS = ['fredoka-latin-700-normal.ttf', 'roboto-latin-400-normal.ttf', 'roboto-latin-700-normal.ttf']
  .map((f) => path.join(HERE, 'assets', 'fonts', f));
const PUBLIC = path.join(HERE, '..', 'public');

export const BANNER_W = 1080;
export const BANNER_H = 1350;

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const HEX = /^#[0-9a-f]{6}$/i;

// The site's shirt (public/app.js wornShirt), simpler: body, stripes / sleeves, cuffs and collar.
const SHIRT_BODY = 'M70 15C57 19 42 23 31 30L7 76Q20 87 37 90L47 72C50 104 46 152 50 190Q100 203 150 190C154 152 150 104 153 72L163 90Q180 87 193 76L169 30C158 23 143 19 130 15C124 29 113 37 100 37S76 29 70 15Z';
const SHIRT_SLEEVES = 'M31 30L7 76Q20 87 37 90L47 72C47 58 43 44 31 30ZM169 30L193 76Q180 87 163 90L153 72C153 58 157 44 169 30Z';
const SHIRT_CUFFS = 'M7 76Q20 87 37 90L39 84Q22 81 10 70ZM193 76Q180 87 163 90L161 84Q178 81 190 70Z';
function shirt(id, kit, x, y, scale) {
  const [a0, b0, extra = ''] = Array.isArray(kit) ? kit : [];
  const a = HEX.test(a0 || '') ? a0 : '#9aa4b1';
  const b = HEX.test(b0 || '') ? b0 : (a.toLowerCase() === '#ffffff' ? '#111827' : '#ffffff');
  const [kind, c] = String(extra).split(':');
  const pattern = !HEX.test(c || '') ? ''
    : kind === 'stripes' ? `<g clip-path="url(#${id})" fill="${c}">${[58, 84, 110, 136].map((sx) => `<rect x="${sx}" y="0" width="13" height="210"/>`).join('')}</g>`
      : kind === 'sleeves' ? `<path d="${SHIRT_SLEEVES}" fill="${c}"/>` : '';
  return `<g transform="translate(${x} ${y}) scale(${scale})"><clipPath id="${id}"><path d="${SHIRT_BODY}"/></clipPath>
    <path d="${SHIRT_BODY}" fill="${a}"/>${pattern}<path d="${SHIRT_CUFFS}" fill="${b}"/>
    <path d="M70 15C76 29 87 37 100 37S124 29 130 15" fill="none" stroke="${b}" stroke-width="9" stroke-linecap="round"/>
    <path d="${SHIRT_BODY}" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="3" stroke-linejoin="round"/></g>`;
}

/** A picture from /public as a data: URI (the team photo / stadium), or null. */
function pictureUri(rel) {
  if (!rel || !/^img\/[\w/.-]+\.jpe?g$/.test(rel)) return null;
  try { return `data:image/jpeg;base64,${fs.readFileSync(path.join(PUBLIC, rel)).toString('base64')}`; } catch { return null; }
}

/** Font size so `text` fits `width` (Fredoka 700 is about 0.56 em per character). */
const fit = (text, max, width) => Math.max(34, Math.min(max, Math.floor(width / (0.56 * Math.max(1, String(text).length)))));

const fmtOdds = (o) => (Number(o) > 1 ? Number(o).toFixed(2) : '—');

/** "Hoje · 20:45" / "Amanhã · 18:00" / "sáb., 20/12 · 15:00", in Lisbon time. */
export function kickoffLabel(iso, now = Date.now()) {
  const tz = 'Europe/Lisbon';
  const day = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
  const t = new Date(iso).getTime();
  const hm = new Intl.DateTimeFormat('pt-PT', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t));
  if (day(t) === day(now)) return `Hoje · ${hm}`;
  if (day(t) === day(now + 86_400_000)) return `Amanhã · ${hm}`;
  const d = new Intl.DateTimeFormat('pt-PT', { timeZone: tz, weekday: 'short', day: '2-digit', month: '2-digit' }).format(new Date(t));
  return `${d} · ${hm}`;
}

/**
 * The SVG of one game's banner. `game`: { competition, home, away, startTime, odds: { 1, X, 2 }, homeKit, awayKit,
 * photo ('img/teams/benfica.jpg' or null) }. `now` only decides "Hoje" / "Amanhã".
 */
export function bannerSvg(game, { now = Date.now() } = {}) {
  const W = BANNER_W; const H = BANNER_H;
  const bg = pictureUri(game.photo) || pictureUri('img/banner-stadium.jpg');
  const home = String(game.home || ''); const away = String(game.away || '');
  const hs = fit(home, 76, 470); const as = fit(away, 76, 470);
  const odds = [['1', game.odds?.['1']], ['X', game.odds?.X], ['2', game.odds?.['2']]].filter(([c, o]) => c !== 'X' || o);
  const bw = odds.length === 2 ? 465 : 300;
  const box = (i, [code, o]) => {
    const x = 60 + i * (bw + 30);
    return `<g><rect x="${x}" y="1010" width="${bw}" height="150" rx="26" fill="#0f141c" fill-opacity=".88" stroke="#ffffff" stroke-opacity=".14" stroke-width="2"/>
      <text x="${x + bw / 2}" y="1058" text-anchor="middle" font-family="Roboto" font-weight="700" font-size="30" fill="#aab4c0">${code === 'X' ? 'Empate' : code}</text>
      <text x="${x + bw / 2}" y="1130" text-anchor="middle" font-family="Fredoka" font-weight="700" font-size="66" fill="#ffc83d">${esc(fmtOdds(o))}</text></g>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="shade" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stop-color="#05080d" stop-opacity=".55"/><stop offset=".35" stop-color="#05080d" stop-opacity=".15"/>
      <stop offset=".62" stop-color="#05080d" stop-opacity=".78"/><stop offset="1" stop-color="#05080d" stop-opacity=".97"/></linearGradient>
    <linearGradient id="bar" x1="0" x2="1"><stop offset="0" stop-color="#14792d"/><stop offset="1" stop-color="#1f9a3c"/></linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="#0a0e17"/>
  ${bg ? `<image href="${bg}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice"/>` : ''}
  <rect width="${W}" height="${H}" fill="url(#shade)"/>
  <rect width="${W}" height="128" fill="url(#bar)"/>
  <g transform="translate(60 92) skewX(-10)"><text font-family="Fredoka" font-weight="700" font-size="74" fill="#ffffff">BET<tspan fill="#7cff6b">62</tspan></text></g>
  <text x="${W - 60}" y="80" text-anchor="end" font-family="Roboto" font-weight="700" font-size="30" fill="#ffffff" fill-opacity=".9">bet62.plus</text>
  <rect x="60" y="176" width="${Math.min(W - 120, 60 + String(game.competition || '').length * 19)}" height="62" rx="31" fill="#0a0e17" fill-opacity=".72"/>
  <text x="90" y="218" font-family="Roboto" font-weight="700" font-size="32" fill="#ffffff">${esc(game.competition || '')}</text>
  ${shirt('kh', game.homeKit, 120, 560, 1.45)}${shirt('ka', game.awayKit, 670, 560, 1.45)}
  <text x="270" y="905" text-anchor="middle" font-family="Fredoka" font-weight="700" font-size="${hs}" fill="#ffffff">${esc(home)}</text>
  <text x="810" y="905" text-anchor="middle" font-family="Fredoka" font-weight="700" font-size="${as}" fill="#ffffff">${esc(away)}</text>
  <text x="${W / 2}" y="700" text-anchor="middle" font-family="Fredoka" font-weight="700" font-size="64" fill="#7cff6b">VS</text>
  <text x="${W / 2}" y="970" text-anchor="middle" font-family="Roboto" font-weight="700" font-size="40" fill="#ffffff">${esc(kickoffLabel(game.startTime, now))}</text>
  ${odds.map((o, i) => box(i, o)).join('')}
  <text x="${W / 2}" y="1225" text-anchor="middle" font-family="Roboto" font-weight="400" font-size="28" fill="#cfd6df">Odds no momento da publicação · podem mudar</text>
  <rect x="0" y="${H - 86}" width="${W}" height="86" fill="#05080d"/>
  <text x="${W / 2}" y="${H - 32}" text-anchor="middle" font-family="Roboto" font-weight="700" font-size="30" fill="#ffffff">18+ · Jogue com responsabilidade · bet62.plus</text>
</svg>`;
}

function toJpeg(svg, width, quality) {
  if (!Resvg) throw new Error(`Gerador de banners indisponível no servidor: ${resvgError?.message || 'resvg em falta'}`);
  const r = new Resvg(svg, { fitTo: { mode: 'width', value: width }, font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Roboto' } });
  const img = r.render();
  return jpeg.encode({ data: img.pixels, width: img.width, height: img.height }, quality).data;
}

/** The feed banner as a JPEG Buffer (1080×1350). */
export function renderBanner(game, { now = Date.now(), quality = 86 } = {}) {
  return toJpeg(bannerSvg(game, { now }), BANNER_W, quality);
}

// ---------- Instagram Story (9:16) ----------
// 1080×1920. Instagram covers about the top 250 px (profile, progress bar) and the bottom 250 px (reply box) of a
// Story, so everything that matters sits between them; the brand bar and the site address may sit under them.
export const STORY_W = 1080;
export const STORY_H = 1920;

const FORM_COLOUR = { W: '#38d07a', D: '#9aa4b1', L: '#ef4f6b' };
const FORM_LETTER = { W: 'V', D: 'E', L: 'D' };
const ordinal = (n) => `${n}.º`;

/** An image given as a data: URI (generated art, a downloaded badge); anything else is ignored. */
const dataUri = (u) => (typeof u === 'string' && /^data:image\/(png|jpeg|svg\+xml|gif);base64,[A-Za-z0-9+/=]+$/.test(u) ? u : null);

/** "HOJE, 21/04" / "AMANHÃ, 22/04" / "SÁB., 25/04" and "21:00", in Lisbon time. */
export function storyWhen(iso, now = Date.now()) {
  const tz = 'Europe/Lisbon';
  const day = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
  const t = new Date(iso).getTime();
  const dm = new Intl.DateTimeFormat('pt-PT', { timeZone: tz, day: '2-digit', month: '2-digit' }).format(new Date(t));
  const hm = new Intl.DateTimeFormat('pt-PT', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t));
  const word = day(t) === day(now) ? 'HOJE' : day(t) === day(now + 86_400_000) ? 'AMANHÃ'
    : new Intl.DateTimeFormat('pt-PT', { timeZone: tz, weekday: 'short' }).format(new Date(t)).toUpperCase();
  return { day: `${word}, ${dm}`, time: hm };
}

/**
 * The Story SVG — a match-day poster: the generated scene full-bleed (two fictional players), the competition,
 * both club badges with a metallic VS, the names in big italic capitals, date and time, the 1X2 in a gold frame,
 * each side's last five (with goals scored / conceded) and the table / head-to-head, then BET62 and 18+.
 * `game`: competition, home, away, startTime, odds { 1, X, 2 }, art / homeLogo / awayLogo (data: URIs),
 * homeKit / awayKit, stats { form, goals, table, h2h }. Each part is drawn only with its data; every word and number
 * comes from `game`.
 */
export function storySvg(game, { now = Date.now() } = {}) {
  const W = STORY_W; const H = STORY_H;
  const art = dataUri(game.art);
  const bg = art || pictureUri(game.photo) || pictureUri('img/banner-stadium.jpg');
  const home = String(game.home || ''); const away = String(game.away || '');
  const st = game.stats || {};
  const up = (t) => String(t).toLocaleUpperCase('pt-PT');
  const comp = String(game.competition || '');
  const cut = comp.indexOf('. ');
  const country = cut > 0 ? comp.slice(0, cut) : '';
  const league = cut > 0 ? comp.slice(cut + 2) : comp;
  const fitSize = (text, max, width, k = 0.62) => Math.max(26, Math.min(max, Math.floor(width / (k * Math.max(1, String(text).length)))));
  const { day, time } = storyWhen(game.startTime, now);
  const metal = 'url(#metal)';
  const italic = (x, y, inner) => `<g transform="translate(${x} ${y}) skewX(-9)">${inner}</g>`;
  const bigText = (x, y, text, size, fill = metal, anchor = 'middle') => italic(x, y,
    `<text x="0" y="0" text-anchor="${anchor}" font-family="Fredoka" font-weight="700" font-size="${size}" fill="${fill}" stroke="#0a0f18" stroke-opacity=".55" stroke-width="${Math.max(2, size / 26)}" paint-order="stroke">${esc(text)}</text>`);
  const box = (x, y, w, h, r = 24) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#070b12" fill-opacity=".86" stroke="url(#gold)" stroke-width="3"/>`;

  // 1) The competition: its emblem when we have it, else its name.
  const leagueLogo = dataUri(game.leagueLogo);
  const top = leagueLogo
    ? `<circle cx="${W / 2}" cy="150" r="104" fill="url(#halo)"/><image href="${leagueLogo}" x="${W / 2 - 85}" y="65" width="170" height="170" preserveAspectRatio="xMidYMid meet"/>`
    : `${country ? `<text x="${W / 2}" y="112" text-anchor="middle" font-family="Roboto" font-weight="700" font-size="30" fill="#ffffff" fill-opacity=".85" letter-spacing="4">${esc(up(country))}</text>` : ''}
       ${bigText(W / 2, 192, up(league), fitSize(up(league), 74, W - 160, 0.64))}`;
  // 2) Both crests with the VS, then 3) each name under its crest, side by side.
  // No badge: the football shirt in its colours; in the other sports (players, clubs without a crest) the initials.
  const initials = (name) => String(name || '').replace(/[^\p{L}\s-]/gu, ' ').split(/[\s-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toLocaleUpperCase('pt-PT');
  const crest = (uri, cx, cy, kit, id, name) => (dataUri(uri)
    ? `<circle cx="${cx}" cy="${cy}" r="120" fill="url(#halo)"/><image href="${dataUri(uri)}" x="${cx - 100}" y="${cy - 100}" width="200" height="200" preserveAspectRatio="xMidYMid meet"/>`
    : (game.sport && game.sport !== 'futebol')
      ? `<circle cx="${cx}" cy="${cy}" r="120" fill="url(#halo)"/><circle cx="${cx}" cy="${cy}" r="92" fill="#0b1018" fill-opacity=".9" stroke="url(#gold)" stroke-width="5"/>
         <text x="${cx}" y="${cy + 30}" text-anchor="middle" font-family="Fredoka" font-weight="700" font-size="86" fill="url(#metal)">${esc(initials(name))}</text>`
      : `<circle cx="${cx}" cy="${cy}" r="120" fill="url(#halo)"/>${shirt(id, kit, cx - 95, cy - 92, 0.95)}`);
  const nameSize = Math.min(fitSize(up(home), 54, 440, 0.62), fitSize(up(away), 54, 440, 0.62));
  // 4) Date and time.
  const bandY = 650;
  // 5) Odds.
  const oddsY = 744;
  // 1 X 2, or 1 and 2 (no draw: basketball, tennis…).
  const odds = [['1', game.odds?.['1']], ['X', game.odds?.X], ['2', game.odds?.['2']]].filter(([c, o]) => c !== 'X' || o);
  const cols = odds.length;
  const oddsSvg = `<rect x="60" y="${oddsY}" width="${W - 120}" height="150" rx="26" fill="#070b12" fill-opacity=".86" stroke="url(#gold)" stroke-width="4"/>
    <path d="${Array.from({ length: cols - 1 }, (_, i) => `M${60 + ((i + 1) * (W - 120)) / cols} ${oddsY + 18}v114`).join('')}" stroke="#f5c542" stroke-opacity=".55" stroke-width="2"/>
    ${odds.map(([c, o], i) => {
      const cx = 60 + ((W - 120) / cols) * (i + 0.5);
      return `<text x="${cx}" y="${oddsY + 46}" text-anchor="middle" font-family="Fredoka" font-weight="700" font-size="36" fill="#f5c542">${c}</text>${bigText(cx, oddsY + 124, fmtOdds(o), 80)}`;
    }).join('')}`;
  // 6) Last five of each side (with goals scored / conceded).
  const FORM_FILL = { W: '#1fae55', D: '#e8a317', L: '#d3263f' };
  const cardsY = oddsY + 170;
  const hasForm = !!(st.form?.home?.length || st.form?.away?.length);
  const cardH = st.goals ? 196 : 162;
  const card = (x, side, name) => {
    const list = Array.isArray(st.form?.[side]) ? st.form[side].slice(0, 5) : [];
    if (!list.length) return '';
    const g = st.goals?.[side];
    const w = (W - 120 - 24) / 2;
    const short = up(name).length > 16 ? up(name).slice(0, 15) + '…' : up(name);
    const startX = x + w / 2 - ((list.length - 1) * 66) / 2;
    return `${box(x, cardsY, w, cardH)}
      <text x="${x + w / 2}" y="${cardsY + 42}" text-anchor="middle" font-family="Roboto" font-weight="700" font-size="27" fill="#ffffff">ÚLTIMOS 5 JOGOS</text>
      <text x="${x + w / 2}" y="${cardsY + 76}" text-anchor="middle" font-family="Fredoka" font-weight="700" font-size="29" fill="#f5c542">${esc(short)}</text>
      ${list.map((r, i) => `<circle cx="${startX + i * 66}" cy="${cardsY + 122}" r="26" fill="${FORM_FILL[r] || '#5b6470'}" stroke="#ffffff" stroke-opacity=".35" stroke-width="2"/>
        <text x="${startX + i * 66}" y="${cardsY + 133}" text-anchor="middle" font-family="Fredoka" font-weight="700" font-size="29" fill="#ffffff">${FORM_LETTER[r] || '?'}</text>`).join('')}
      ${g ? `<text x="${x + w / 2}" y="${cardsY + 180}" text-anchor="middle" font-family="Roboto" font-weight="700" font-size="26" fill="#e6ebf1">Golos: ${g.for}  |  Sofridos: ${g.against}</text>` : ''}`;
  };
  const cards = `${card(60, 'home', home)}${card(60 + (W - 120 - 24) / 2 + 24, 'away', away)}`;
  let y = hasForm ? cardsY + cardH + 18 : cardsY;
  // Table and head-to-head (real data only).
  const facts = [];
  const pos = (r) => (r ? `${r.position}.º${Number.isFinite(r.points) ? ` (${r.points} pts)` : ''}` : '—');
  if (st.table?.home || st.table?.away) facts.push(['CLASSIFICAÇÃO', `${home} ${pos(st.table.home)}  ·  ${away} ${pos(st.table.away)}`]);
  if (st.h2h?.total) facts.push([`CONFRONTO DIRETO (${st.h2h.total} JOGOS)`, `${home} ${st.h2h.homeWins} V  ·  ${st.h2h.draws} E  ·  ${away} ${st.h2h.awayWins} V`]);
  let factsSvg = '';
  if (facts.length) {
    factsSvg = `${box(60, y, W - 120, 22 + facts.length * 72, 22)}
      ${facts.map(([label, text], i) => `<text x="96" y="${y + 40 + i * 72}" font-family="Fredoka" font-weight="700" font-size="23" fill="#f5c542">${esc(label)}</text>
        <text x="96" y="${y + 78 + i * 72}" font-family="Roboto" font-weight="700" font-size="${fitSize(text, 27, W - 192, 0.52)}" fill="#ffffff">${esc(text)}</text>`).join('')}`;
    y += 22 + facts.length * 72 + 18;
  }
  // 7) The analysis line (OpenAI's text, checked against the data), wrapped.
  let textSvg = '';
  const bt = String(game.bannerText || '').trim();
  if (bt) {
    const size = 31; const per = Math.floor((W - 192) / (size * 0.5));
    const lines = [];
    for (const word of bt.split(/\s+/)) {
      const last = lines[lines.length - 1];
      if (last && (last + ' ' + word).length <= per) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word);
    }
    const shown = lines.slice(0, 5);
    if (lines.length > 5) shown[4] = `${shown[4].replace(/[\s,.;:]*\S*$/, '')}…`;
    const h = 66 + shown.length * 42;
    const room = 1696 - y;
    if (h <= room) {
      textSvg = `${box(60, y, W - 120, h, 22)}
        <text x="96" y="${y + 44}" font-family="Fredoka" font-weight="700" font-size="25" fill="#7cff6b" letter-spacing="1">ANÁLISE BET62</text>
        ${shown.map((l, i) => `<text x="96" y="${y + 88 + i * 42}" font-family="Roboto" font-weight="700" font-size="${size}" fill="#ffffff">${esc(l)}</text>`).join('')}`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="shade" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stop-color="#04070d" stop-opacity=".7"/><stop offset=".12" stop-color="#04070d" stop-opacity=".15"/>
      <stop offset=".3" stop-color="#04070d" stop-opacity=".35"/><stop offset=".4" stop-color="#04070d" stop-opacity=".75"/>
      <stop offset="1" stop-color="#04070d" stop-opacity=".96"/></linearGradient>
    <linearGradient id="metal" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#e3e8ee"/><stop offset="1" stop-color="#9aa6b2"/></linearGradient>
    <linearGradient id="gold" x1="0" x2="1"><stop offset="0" stop-color="#b8860b"/><stop offset=".5" stop-color="#ffd45a"/><stop offset="1" stop-color="#b8860b"/></linearGradient>
    <linearGradient id="vs" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#cfd6de"/><stop offset=".52" stop-color="#8d98a4"/><stop offset="1" stop-color="#e7ecf1"/></linearGradient>
    <radialGradient id="halo"><stop offset="0" stop-color="#ffffff" stop-opacity=".28"/><stop offset=".6" stop-color="#7cc4ff" stop-opacity=".12"/><stop offset="1" stop-color="#000000" stop-opacity="0"/></radialGradient>
    <linearGradient id="band" x1="0" x2="1"><stop offset="0" stop-color="#04070d" stop-opacity="0"/><stop offset=".12" stop-color="#04070d" stop-opacity=".85"/><stop offset=".88" stop-color="#04070d" stop-opacity=".85"/><stop offset="1" stop-color="#04070d" stop-opacity="0"/></linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="#070a10"/>
  ${bg ? `<image href="${bg}" x="0" y="0" width="${W}" height="${art ? 1100 : H}" preserveAspectRatio="xMidYMid slice"/>` : ''}
  <rect width="${W}" height="${H}" fill="url(#shade)"/>
  ${top}
  ${crest(game.homeLogo, 260, 420, game.homeKit, 'sh', home)}${crest(game.awayLogo, W - 260, 420, game.awayKit, 'sa', away)}
  ${bigText(W / 2, 460, 'VS', 110, 'url(#vs)')}
  ${bigText(260, 600, up(home), nameSize)}
  ${bigText(W - 260, 600, up(away), nameSize)}
  <rect x="0" y="${bandY}" width="${W}" height="78" fill="url(#band)"/>
  <g transform="translate(250 ${bandY + 16})" fill="none" stroke="#ffffff" stroke-width="4"><rect x="0" y="6" width="44" height="40" rx="6"/><path d="M0 18h44M11 0v12M33 0v12"/></g>
  <text x="312" y="${bandY + 55}" font-family="Fredoka" font-weight="700" font-size="44" fill="#ffffff">${esc(day)}</text>
  <path d="M${W / 2 + 150} ${bandY + 13}v52" stroke="#ffffff" stroke-opacity=".45" stroke-width="3"/>
  <g transform="translate(${W / 2 + 190} ${bandY + 18})" fill="none" stroke="#ffffff" stroke-width="4"><circle cx="21" cy="21" r="21"/><path d="M21 9v13l9 6"/></g>
  <text x="${W / 2 + 248}" y="${bandY + 55}" font-family="Fredoka" font-weight="700" font-size="44" fill="#ffffff">${esc(time)}</text>
  ${oddsSvg}
  ${cards}
  ${factsSvg}
  ${textSvg}
  <path d="M-20 ${H} L130 1716 L186 1716 L36 ${H} Z M56 ${H} L206 1716 L234 1716 L84 ${H} Z" fill="#f5c542" fill-opacity=".9"/>
  <path d="M${W + 20} ${H} L${W - 130} 1716 L${W - 186} 1716 L${W - 36} ${H} Z M${W - 56} ${H} L${W - 206} 1716 L${W - 234} 1716 L${W - 84} ${H} Z" fill="#f5c542" fill-opacity=".9"/>
  ${italic(W / 2, 1832, `<text x="0" y="0" text-anchor="middle" font-family="Fredoka" font-weight="700" font-size="138" fill="url(#metal)" stroke="#0a0f18" stroke-opacity=".6" stroke-width="5" paint-order="stroke">BET<tspan fill="#7cff6b">62</tspan></text>`)}
  <text x="${W / 2}" y="1874" text-anchor="middle" font-family="Roboto" font-weight="700" font-size="25" fill="#ffffff" letter-spacing="3">APOSTAS COM RESPONSABILIDADE</text>
  <text x="${W / 2}" y="1905" text-anchor="middle" font-family="Roboto" font-weight="400" font-size="19" fill="#cfd6df">Odds no momento da publicação · sujeitas a alteração · bet62.plus</text>
  <circle cx="${W - 96}" cy="1778" r="42" fill="#04070d" stroke="#ffffff" stroke-width="5"/>
  <text x="${W - 96}" y="1791" text-anchor="middle" font-family="Fredoka" font-weight="700" font-size="36" fill="#ffffff">18+</text>
</svg>`;
}

/** The Story as a JPEG Buffer (1080×1920). */
export function renderStory(game, { now = Date.now(), quality = 86 } = {}) {
  return toJpeg(storySvg(game, { now }), STORY_W, quality);
}

/** A badge (data: URI) as a 512×512 PNG Buffer — the reference picture OpenAI takes — or null. */
export function badgePng(uri) {
  const src = dataUri(uri);
  if (!src || !Resvg) return null;
  try {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><image href="${src}" x="16" y="16" width="480" height="480" preserveAspectRatio="xMidYMid meet"/></svg>`;
    return Buffer.from(new Resvg(svg, { fitTo: { mode: 'width', value: 512 }, background: 'rgba(255,255,255,0)' }).render().asPng());
  } catch { return null; }
}

/**
 * A poster OpenAI generated (2:3, e.g. 1024×1536) placed whole on a 1080×1920 Story: nothing of it is cut — it fills
 * the width, centred, over the same picture enlarged and blurred. JPEG Buffer.
 */
export function storyFromPoster(png, { quality = 90 } = {}) {
  const uri = `data:image/png;base64,${Buffer.from(png).toString('base64')}`;
  const ph = Math.round(STORY_W * 1.5);
  const y = Math.round((STORY_H - ph) / 2);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${STORY_W}" height="${STORY_H}" viewBox="0 0 ${STORY_W} ${STORY_H}">
    <defs><filter id="b" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="28"/></filter></defs>
    <rect width="${STORY_W}" height="${STORY_H}" fill="#05080d"/>
    <image href="${uri}" x="-80" y="-80" width="${STORY_W + 160}" height="${STORY_H + 160}" preserveAspectRatio="xMidYMid slice" filter="url(#b)" opacity=".75"/>
    <rect width="${STORY_W}" height="${STORY_H}" fill="#05080d" fill-opacity=".35"/>
    <image href="${uri}" x="0" y="${y}" width="${STORY_W}" height="${ph}" preserveAspectRatio="xMidYMid meet"/>
  </svg>`;
  return toJpeg(svg, STORY_W, quality);
}

/** A square picture OpenAI generated (1024×1024) as a 1080×1080 JPEG (an Instagram feed post). */
export function squareFromPng(png, { quality = 90 } = {}) {
  const uri = `data:image/png;base64,${Buffer.from(png).toString('base64')}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080"><image href="${uri}" x="0" y="0" width="1080" height="1080" preserveAspectRatio="xMidYMid slice"/></svg>`;
  return toJpeg(svg, 1080, quality);
}
