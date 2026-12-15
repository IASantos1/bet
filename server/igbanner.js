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
  const odds = [['1', game.odds?.['1']], ['X', game.odds?.X], ['2', game.odds?.['2']]];
  const box = (i, [code, o]) => {
    const x = 60 + i * 330;
    return `<g><rect x="${x}" y="1010" width="300" height="150" rx="26" fill="#0f141c" fill-opacity=".88" stroke="#ffffff" stroke-opacity=".14" stroke-width="2"/>
      <text x="${x + 150}" y="1058" text-anchor="middle" font-family="Roboto" font-weight="700" font-size="30" fill="#aab4c0">${code === 'X' ? 'Empate' : code}</text>
      <text x="${x + 150}" y="1130" text-anchor="middle" font-family="Fredoka" font-weight="700" font-size="66" fill="#ffc83d">${esc(fmtOdds(o))}</text></g>`;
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

/** The banner as a JPEG Buffer (1080×1350). */
export function renderBanner(game, { now = Date.now(), quality = 86 } = {}) {
  if (!Resvg) throw new Error(`Gerador de banners indisponível no servidor: ${resvgError?.message || 'resvg em falta'}`);
  const svg = bannerSvg(game, { now });
  const r = new Resvg(svg, { fitTo: { mode: 'width', value: BANNER_W }, font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Roboto' } });
  const img = r.render();
  return jpeg.encode({ data: img.pixels, width: img.width, height: img.height }, quality).data;
}
