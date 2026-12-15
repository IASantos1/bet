// Instagram content centre: four times a day (Europe/Lisbon, the times set in the panel) it reads the site's
// own games and prices, asks OpenAI to pick the most relevant and write the captions, draws each banner in
// BET62's look (igbanner.js) and queues the posts for approval in the operations panel. Approving one publishes
// it through the Instagram connection already made (instagram-store.js: the encrypted token, read here only).
//
// Safety, by design:
//   - Nothing is invented: candidates are real games from our events table with their real, open 1X2; OpenAI
//     only chooses among them by id, and every caption is checked — any price or time in it must be the game's
//     own, no "guaranteed" wins, 18+ always there. A failed check drops the caption, it never "fixes" it.
//   - Approval mode (the default) never publishes on its own: only "Aprovar e publicar" by a person does.
//     Automatic mode (set by a technical admin) publishes right after the analysis, with the same checks.
//   - Before any publish the game is checked again: still to start (not too close to kick-off), and every price
//     on the banner still exactly the current one; otherwise the post is marked outdated and can be redone.
//   - One live post per game (its teams and Lisbon day), enforced by a unique index; one publish at a time.
//   - A post is 'published' only once Meta returns the media id (or the container reports PUBLISHED and the
//     media is found on the account). Every step is logged; failed runs and posts can be repeated.
import { randomBytes } from 'node:crypto';
import { getSetting, setSetting } from './db.js';
import { promoTier, lisbonNow } from './telegram.js';
import { isBigTeam } from './featured.js';
import { leagueTier } from './leagues.js';
import { houseKit } from './kits.js';
import { nationalSides } from './nations.js';
import { readableTeam } from './teamnames.js';
import { teamPhoto } from '../public/teamphotos.js';
import { renderBanner, renderStory, kickoffLabel, storyWhen, badgePng, storyFromPoster } from './igbanner.js';
import { DEFAULT_OPENAI_MODEL, DEFAULT_IMAGE_MODEL } from './openai.js';

const GRAPH = 'https://graph.facebook.com/v27.0';
const CONFIG_KEY = 'igcontent.config';
const RAN_KEY = 'igcontent.ran';
export const IG_DEFAULTS = Object.freeze({
  enabled: false,
  mode: 'approval', // 'approval' | 'auto'
  // Each time covers the games starting until the next one (the last until midnight): 07:00 → 07:00–13:00, …
  times: ['07:00', '13:00', '17:00'],
  timezone: 'Europe/Lisbon',
  // One poster per sport at each time: the best game of a big league, else of a medium one.
  sports: ['futebol', 'basquetebol', 'tenis', 'hoquei'],
  postsPerRun: 4,
  hoursAhead: 24,
  minLeadMinutes: 30,
  maxAgeHours: 8,
  model: '',
  format: 'story', // 'story' (9:16, Instagram Stories) | 'feed' (4:5 post)
  design: 'ai', // 'ai': OpenAI draws the whole poster (then checked against the data) | 'template': our layout
  aiArt: true, // template design: the scene behind it drawn by OpenAI; off = the stadium
  // What the AI pictures show: 'crests' = only the clubs' crests, no people at all; 'players' = two fictional athletes.
  posterStyle: 'crests',
  imageModel: '',
  // OpenAI credits: the quality of the AI pictures (high ≈ 3–4× the cost of medium) and daily caps.
  imageQuality: 'high',
  maxImagesPerDay: 30,
  maxTextPerDay: 400,
});

const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const lisbonDay = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
const lisbonHm = (iso) => new Intl.DateTimeFormat('pt-PT', { timeZone: 'Europe/Lisbon', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
/** One key per real-world game: its teams and Lisbon day (the same game from two feeds is one game). */
export const dedupeKey = (ev) => `match:${fold(ev.home)}|${fold(ev.away)}|${lisbonDay(ev.start_time)}`;

/** The sports the centre posts, with the words its prompts use. */
export const IG_SPORTS = {
  futebol: { label: 'Futebol', players: 'footballers', scene: 'a huge packed football stadium at night', kit: 'shirt' },
  basquetebol: { label: 'Basquetebol', players: 'basketball players', scene: 'a packed basketball arena with bright court lights', kit: 'jersey' },
  tenis: { label: 'Ténis', players: 'tennis players', scene: 'a packed tennis stadium court under lights', kit: 'tennis outfit' },
  hoquei: { label: 'Hóquei no gelo', players: 'ice hockey players wearing helmets', scene: 'a packed ice hockey arena with the rink lit', kit: 'hockey jersey' },
};
// Never a youth, reserve, amateur, lower-tour or simulated competition.
const NOT_PROMOTED = /\bsub-?\d{1,2}\b|\bu-?\d{2}\b|junior|youth|juvenil|amador|amateur|reserv|\bitf\b|challenger|\butr\b|e-?sports?|virtual|simulat|\bsrl\b|\bcyber/i;
/** 'grande' (a big league: tier 1) / 'média' (tier 2) / null for a game of any of the centre's sports. */
export function sportTier(ev) {
  if (!IG_SPORTS[ev?.sport] || NOT_PROMOTED.test(`${ev.competition} ${ev.home} ${ev.away}`)) return null;
  if (ev.sport === 'futebol') {
    const t = promoTier(ev.competition, ev.home, ev.away);
    if (t) return t;
  }
  const n = leagueTier(ev.sport, ev.competition);
  return n === 1 ? 'grande' : n === 2 ? 'média' : null;
}

/** A Lisbon wall-clock time ("2026-12-16", "07:00") as a UTC ms instant. */
export function lisbonInstant(date, hm) {
  const guess = Date.parse(`${date}T${hm}:00Z`);
  const off = (ms) => {
    const v = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Lisbon', timeZoneName: 'shortOffset' }).formatToParts(new Date(ms)).find((x) => x.type === 'timeZoneName')?.value || 'GMT';
    const m = /GMT([+-]\d+)(?::(\d+))?/.exec(v);
    return m ? (Number(m[1]) * 60 + Math.sign(Number(m[1])) * Number(m[2] || 0)) * 60_000 : 0;
  };
  return guess - off(guess - off(guess));
}
/**
 * The games a time covers: from it until the next configured time, the last one until midnight (Lisbon). Without a
 * time (an analysis started by hand: "Analisar agora") from now until the end of the day (at least 6 hours).
 * { from, to, label } in ms.
 */
export function slotWindow(times, slot, nowMs) {
  const { date, time } = lisbonNow(nowMs);
  const nextDay = new Date(Date.parse(`${date}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const midnight = lisbonInstant(nextDay, '00:00');
  if (!slot) return { from: nowMs, to: Math.max(midnight, nowMs + 6 * 3_600_000), label: `${time}–24:00` };
  const list = [...(times || [])].sort();
  const next = list.find((t) => t > slot);
  const from = lisbonInstant(date, slot);
  const to = next ? lisbonInstant(date, next) : midnight;
  return { from, to: Math.max(to, from + 3_600_000), label: `${slot}–${next || '24:00'}` };
}

/** The configuration, cleaned (times "HH:MM", sorted, at most 8; numbers within sane bounds). */
export function igConfig(db) {
  const c = { ...IG_DEFAULTS, ...(getSetting(db, CONFIG_KEY, {}) || {}) };
  c.times = [...new Set((Array.isArray(c.times) ? c.times : []).filter((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)))].sort().slice(0, 8);
  c.mode = c.mode === 'auto' ? 'auto' : 'approval';
  c.timezone = 'Europe/Lisbon';
  const num = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Math.round(Number(v)))) : d);
  c.postsPerRun = num(c.postsPerRun, 1, 8, IG_DEFAULTS.postsPerRun);
  c.sports = [...new Set((Array.isArray(c.sports) ? c.sports : IG_DEFAULTS.sports).filter((x) => IG_SPORTS[x]))];
  if (!c.sports.length) c.sports = [...IG_DEFAULTS.sports];
  c.hoursAhead = num(c.hoursAhead, 2, 48, IG_DEFAULTS.hoursAhead);
  c.minLeadMinutes = num(c.minLeadMinutes, 5, 240, IG_DEFAULTS.minLeadMinutes);
  c.maxAgeHours = num(c.maxAgeHours, 1, 24, IG_DEFAULTS.maxAgeHours);
  c.model = typeof c.model === 'string' ? c.model.trim().slice(0, 60) : '';
  c.imageModel = typeof c.imageModel === 'string' ? c.imageModel.trim().slice(0, 60) : '';
  c.format = c.format === 'feed' ? 'feed' : 'story';
  c.design = c.design === 'template' ? 'template' : 'ai';
  c.aiArt = c.aiArt !== false;
  c.posterStyle = c.posterStyle === 'players' ? 'players' : 'crests';
  c.imageQuality = ['low', 'medium', 'high'].includes(c.imageQuality) ? c.imageQuality : IG_DEFAULTS.imageQuality;
  c.maxImagesPerDay = num(c.maxImagesPerDay, 0, 500, IG_DEFAULTS.maxImagesPerDay);
  c.maxTextPerDay = num(c.maxTextPerDay, 0, 5000, IG_DEFAULTS.maxTextPerDay);
  c.enabled = !!c.enabled;
  return c;
}
export function saveIgConfig(db, input, { canAuto = false } = {}) {
  const cur = igConfig(db);
  const next = { ...cur };
  for (const k of ['enabled', 'aiArt']) if (input?.[k] !== undefined) next[k] = !!input[k];
  for (const k of ['postsPerRun', 'hoursAhead', 'minLeadMinutes', 'maxAgeHours', 'model', 'format', 'imageModel', 'design', 'imageQuality', 'maxImagesPerDay', 'maxTextPerDay', 'posterStyle']) if (input?.[k] !== undefined) next[k] = input[k];
  if (Array.isArray(input?.times)) next.times = input.times;
  if (Array.isArray(input?.sports)) next.sports = input.sports;
  if (input?.mode !== undefined) {
    if (input.mode === 'auto' && cur.mode !== 'auto' && !canAuto) {
      throw Object.assign(new Error('Só um administrador técnico pode ligar a publicação automática.'), { status: 403 });
    }
    next.mode = input.mode;
  }
  setSetting(db, CONFIG_KEY, next);
  return igConfig(db);
}

// ---------- captions: checked against the game, never trusted blindly ----------

const NO_PROMISES = /garantid|sem risco|lucro (certo|garantido)|dinheiro f[aá]cil|aposta (segura|certa)|certeza absoluta|n[aã]o (h[aá]|tem) como perder|100\s*%\s*(certo|seguro)/i;
export const RESPONSIBLE = '18+ · Jogue com responsabilidade.';

/**
 * { ok, caption, problems } — `game`: the snapshot (home, away, start_time, odds { 1, X, 2 }). Every decimal number
 * in the text must be one of the game's prices, every hour its kick-off; no promises of winning; at most 10 hashtags
 * and 2200 characters (Instagram's limit). The 18+ line is added when missing.
 */
export function checkCaption(text, game) {
  const problems = [];
  let caption = String(text || '').replace(/\r/g, '').trim();
  if (caption.length < 30) problems.push('legenda curta demais');
  const prices = new Set(Object.values(game.odds || {}).filter((o) => o > 1).flatMap((o) => [o.toFixed(2), o.toFixed(2).replace('.', ',')]));
  for (const m of caption.matchAll(/\b\d{1,3}[.,]\d{1,2}\b/g)) {
    const v = m[0].replace(',', '.');
    const two = Number(v).toFixed(2);
    if (!prices.has(m[0]) && !prices.has(two) && !prices.has(two.replace('.', ','))) problems.push(`número que não é odd do jogo: ${m[0]}`);
  }
  const ko = lisbonHm(game.start_time);
  for (const m of caption.matchAll(/\b([01]?\d|2[0-3])\s*[:h]\s*([0-5]\d)\b/g)) {
    if (`${m[1].padStart(2, '0')}:${m[2]}` !== ko) problems.push(`hora que não é a do jogo: ${m[0]}`);
  }
  if (NO_PROMISES.test(caption)) problems.push('promete ganhos (proibido)');
  const teams = [game.home, game.away].map(fold).filter(Boolean);
  const flat = fold(caption);
  if (teams.length && !teams.some((t) => flat.includes(t.slice(0, Math.min(t.length, 6))))) problems.push('não menciona as equipas');
  const tags = caption.match(/#[\p{L}\p{N}_]+/gu) || [];
  if (tags.length > 10) problems.push('mais de 10 hashtags');
  if (!/18\s*\+/.test(caption)) caption = `${caption}\n\n${RESPONSIBLE}`;
  if (caption.length > 2200) problems.push('mais de 2200 caracteres');
  return { ok: problems.length === 0, caption, problems };
}

/**
 * The short text printed on the poster: { ok, text, problems }. Like the caption, every price and hour in it must be the
 * game's own, and every table position ("16.º") one of the two teams' real positions; no promises; at most 220 chars.
 */
export function checkBannerText(text, game, stats = null) {
  const problems = [];
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length < 20) problems.push('texto curto demais');
  if (t.length > 220) problems.push('mais de 220 caracteres');
  if (/#|https?:|www\./i.test(t)) problems.push('tem hashtags ou links');
  const base = checkCaption(`${t} ${game.home} 18+`, game);
  for (const p of base.problems) if (!/curta|equipas|hashtags|2200/.test(p)) problems.push(p);
  const positions = new Set([stats?.table?.home?.position, stats?.table?.away?.position].filter(Number.isFinite));
  for (const m of t.matchAll(/\b(\d{1,2})\s*(?:\.\s*)?[ºª°o](?![a-z])/gi)) {
    if (!positions.has(Number(m[1]))) problems.push(`posição que não é a das equipas: ${m[0]}`);
  }
  return { ok: problems.length === 0, text: t, problems };
}

/** A promotion's caption (AI studio): no promises of winning, at most 10 hashtags and 2200 characters, 18+ always. */
export function checkPromoCaption(text) {
  const problems = [];
  let caption = String(text || '').replace(/\r/g, '').trim();
  if (caption.length < 10) problems.push('legenda curta demais');
  if (NO_PROMISES.test(caption)) problems.push('promete ganhos (proibido)');
  if ((caption.match(/#[\p{L}\p{N}_]+/gu) || []).length > 10) problems.push('mais de 10 hashtags');
  if (!/18\s*\+/.test(caption)) caption = `${caption}\n\n${RESPONSIBLE}`;
  if (caption.length > 2200) problems.push('mais de 2200 caracteres');
  return { ok: problems.length === 0, caption, problems };
}

const ANALYSIS_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['analysis', 'posts'],
  properties: {
    analysis: { type: 'string' },
    posts: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['event_id', 'reason', 'caption', 'banner_text'],
        properties: { event_id: { type: 'integer' }, reason: { type: 'string' }, caption: { type: 'string' }, banner_text: { type: 'string' } },
      },
    },
  },
};
const SYSTEM = `És o gestor de redes sociais da BET62, uma casa de apostas desportivas em Portugal. Escreves em português de Portugal.
Recebes uma lista de jogos REAIS do site (futebol, basquetebol, ténis, hóquei no gelo), cada um com o seu id, desporto, competição,
equipas ou jogadores, hora (Lisboa) e odds atuais (1 X 2, ou só 1 e 2 quando não há empate); alguns trazem
estatísticas reais (últimos 5 jogos: V vitória, E empate, D derrota; classificação; confronto direto). Usa-as na escolha e podes citá-las.
Regras obrigatórias:
- Escolhe apenas jogos da lista, pelo id. Nunca inventes jogos, horários, odds, lesões, notícias, estatísticas, classificações ou resultados:
  só podes usar as estatísticas que vêm na lista, exatamente como estão.
- Só podes citar as odds e a hora exatamente como estão na lista (podes não citar nenhuma).
- Nunca prometas ganhos nem digas que uma aposta é segura, certa ou garantida.
- Legenda curta e apelativa (até 500 caracteres), 3 a 6 hashtags relevantes, termina com "18+ · Jogue com responsabilidade."
- Na análise (2 a 4 frases), explica porque escolheste esses jogos (relevância, equipas, competição, interesse).
- banner_text: o texto que vai no próprio cartaz, 1 ou 2 frases curtas (até 190 caracteres), informativo e neutro, só com factos
  da lista (posição na tabela, forma recente, confronto direto); ex.: "O Al-Fateh (16.º) luta para fugir à zona de despromoção
  frente ao Al-Kholood (9.º). Ambas as equipas vêm de resultados difíceis." Sem hashtags, sem emojis, sem odds.`;

// ---------- real stats, badges and the generated scene ----------

/** The parts of GOAL API's insights the Story shows: last five results, table row, head-to-head. Only real data. */
export function compactStats(ins, ev) {
  if (!ins) return null;
  const form = (f) => (Array.isArray(f?.games) ? f.games.map((g) => g.result).filter((r) => ['W', 'D', 'L'].includes(r)).slice(0, 5) : []);
  const same = (a, b) => { const x = fold(a); const y = fold(b); return !!x && !!y && (x === y || x.includes(y) || y.includes(x)); };
  const rows = Array.isArray(ins.standings?.rows) ? ins.standings.rows : [];
  const row = (name) => { const r = rows.find((t) => same(t.team, name)); return r && Number.isFinite(r.position) ? { position: r.position, points: Number.isFinite(r.points) ? r.points : null } : null; };
  // Goals scored / conceded in those five games, from their scores ("2-1": home side first).
  const goals = (f) => {
    const games = Array.isArray(f?.games) ? f.games.slice(0, 5) : [];
    let gf = 0; let ga = 0; let n = 0;
    for (const g of games) {
      const [a, b] = String(g.score || '').split(/\s*[-:]\s*/).map(Number);
      if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
      gf += g.home === false ? b : a; ga += g.home === false ? a : b; n += 1;
    }
    return n === games.length && n > 0 ? { for: gf, against: ga } : null;
  };
  const out = {};
  const fh = form(ins.form?.home); const fa = form(ins.form?.away);
  if (fh.length || fa.length) out.form = { home: fh, away: fa };
  const gh = goals(ins.form?.home); const gaw = goals(ins.form?.away);
  if (gh || gaw) out.goals = { home: gh, away: gaw };
  const th = row(ev.home); const ta = row(ev.away);
  if (th || ta) out.table = { home: th, away: ta };
  if (ins.h2h?.total) out.h2h = { total: ins.h2h.total, homeWins: ins.h2h.homeWins, draws: ins.h2h.draws, awayWins: ins.h2h.awayWins };
  return Object.keys(out).length ? out : null;
}

// A kit colour in words, for the image prompt (the art model reads words better than hex codes).
const COLOUR_NAMES = [['#ffffff', 'white'], ['#000000', 'black'], ['#d50000', 'red'], ['#8b0000', 'dark red'], ['#7b1e3c', 'claret'], ['#1565c0', 'blue'],
  ['#87ceeb', 'sky blue'], ['#0b1f4b', 'navy blue'], ['#1b8a3a', 'green'], ['#0b5d2a', 'dark green'], ['#ffd400', 'yellow'], ['#d4a017', 'gold'],
  ['#ff7a00', 'orange'], ['#6a1b9a', 'purple'], ['#9e9e9e', 'grey']];
export function colourName(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(String(hex || ''))) return null;
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r, g, b] = rgb(hex);
  let best = null; let d = Infinity;
  for (const [h, name] of COLOUR_NAMES) { const [x, y, z] = rgb(h); const e = (r - x) ** 2 + (g - y) ** 2 + (b - z) ** 2; if (e < d) { d = e; best = name; } }
  return best;
}
const kitWords = (kit, garment = 'shirt') => {
  if (!Array.isArray(kit)) return null;
  const a = colourName(kit[0]); const b = colourName(kit[1]);
  const [kind, c] = String(kit[2] || '').split(':');
  if (!a) return null;
  if (kind === 'stripes' && colourName(c)) return `${a} and ${colourName(c)} vertical-striped ${garment}`;
  return `${a} ${garment}${b && b !== a ? ` with ${b} details` : ''}`;
};
const SPORT_EN = { futebol: 'football', basquetebol: 'basketball', tenis: 'tennis', hoquei: 'ice hockey' };
const emptyScene = (sp) => sp.scene.replace(/\bpacked\s+/, '').replace(/^a ([aeiou])/i, 'an $1');
/** The prompt for the scene: no text, no badges, no real people — the real data is drawn on top by igbanner.js. */
export function artPrompt(homeKit, awayKit, sport = 'futebol', style = 'players') {
  const sp = IG_SPORTS[sport] || IG_SPORTS.futebol;
  if (style !== 'players') {
    return [
      `Premium ${SPORT_EN[sport] || 'football'} match-day poster background, vertical, photorealistic, cinematic.`,
      `${emptyScene(sp)[0].toUpperCase()}${emptyScene(sp).slice(1)}, EMPTY — absolutely no people: no players, athletes, fans, faces, bodies or silhouettes.`,
      'Blue floodlights, light beams, haze, sparkles and bokeh; the upper half glows for two club crests to be placed on it; the lower 40% fades into dark, left clear for graphics.',
      'Absolutely no text, letters, numbers, logos or crests anywhere in the image. High contrast, ultra detailed.',
    ].join(' ');
  }
  const h = kitWords(homeKit, sp.kit) || `a light-coloured ${sp.kit}`;
  const a = kitWords(awayKit, sp.kit) || `a dark-coloured ${sp.kit}`;
  return [
    `Premium ${SPORT_EN[sport] || 'football'} match-day poster artwork, vertical, photorealistic, cinematic sports-campaign style.`,
    `Two different fictional professional ${sp.players} (invented people, not resembling any real athlete or celebrity), heroic low-angle portraits from the chest up, standing side by side and slightly turned towards each other, confident serious expressions looking into the distance: the one on the left wears ${h}, the one on the right wears ${a}.`,
    `Behind them ${sp.scene} with blue lights, light beams, haze, sparkles and bokeh.`,
    'Plain shirts with no club badges, no crests, no logos, no sponsors, no numbers, no names. Absolutely no text, letters, numbers or logos anywhere in the image.',
    'The two players occupy the upper 60% of the frame; the lower 40% fades into dark stadium and grass, left clear for graphics. Dramatic rim lighting, high contrast, ultra detailed.',
  ].join(' ');
}

// ---------- the poster OpenAI draws whole ----------
const LETTER = { W: 'V', D: 'E', L: 'D' };
const upPt = (t) => String(t || '').toLocaleUpperCase('pt-PT');
/** Everything the poster must show, exactly: the texts OpenAI writes and the check reads back. */
export function posterFacts(cand, stats, now = Date.now()) {
  const comp = String(cand.ev.competition || '');
  const cut = comp.indexOf('. ');
  const { day, time } = storyWhen(cand.ev.start_time, now);
  return {
    league: upPt(cut > 0 ? comp.slice(cut + 2) : comp), home: upPt(cand.home), away: upPt(cand.away), day, time,
    odds: Object.fromEntries(Object.entries(cand.odds).map(([k, v]) => [k, v.toFixed(2)])), sport: cand.sport || cand.ev.sport,
    formHome: (stats?.form?.home || []).map((r) => LETTER[r]).join(''), formAway: (stats?.form?.away || []).map((r) => LETTER[r]).join(''),
    goalsHome: stats?.goals?.home || null, goalsAway: stats?.goals?.away || null,
  };
}
/** The prompt for the full poster (the reference pictures: 1st the home crest, 2nd the away crest, when given). */
export function posterPrompt(f, { homeKit, awayKit, crests = false, leagueEmblem = false, style = 'crests' } = {}) {
  const people = style === 'players';
  const sp = IG_SPORTS[f.sport] || IG_SPORTS.futebol;
  const kitH = kitWords(homeKit, sp.kit) || `a light-coloured ${sp.kit}`;
  const kitA = kitWords(awayKit, sp.kit) || `a dark-coloured ${sp.kit}`;
  const formLine = (team, form, g) => (form ? `a card titled "ÚLTIMOS 5 JOGOS" with "${team}" under it and exactly ${form.length} round badges reading, left to right, ${form.split('').map((x) => `"${x}"`).join(', ')} (green for "V", amber for "E", red for "D")${g ? `, and below "Golos: ${g.for} | Sofridos: ${g.against}"` : ''}` : null);
  const cards = [formLine(f.home, f.formHome, f.goalsHome), formLine(f.away, f.formAway, f.goalsAway)].filter(Boolean);
  return [
    `Design a premium vertical ${SPORT_EN[f.sport] || 'football'} match-day poster for the sports-betting brand BET62, for an Instagram Story (portrait 2:3). Photorealistic, cinematic, top-tier sports-campaign look: ${people ? sp.scene : `${emptyScene(sp)}, empty`}, blue lights, light beams, sparkles, metallic silver bold italic typography, thin gold frames.`,
    people ? `Two fictional ${sp.players} (invented people — they must not resemble any real athlete or celebrity), heroic chest-up portraits behind the top part, left one wearing ${kitH}, right one wearing ${kitA}; plain clothing with no badges, sponsors or numbers.`
      : `ABSOLUTELY NO PEOPLE anywhere: no players, athletes, fans, faces, bodies, hands or silhouettes. The heroes of the poster are ${crests ? 'the two club crests, large and glowing, each on a pedestal of light' : 'the two team names in huge metallic letters'}, over ${emptyScene(sp)} that is empty, with dramatic lights.`,
    'Layout from top to bottom, compact, with every text written EXACTLY as given inside quotes (Portuguese, same digits, same punctuation) and no other words or numbers anywhere:',
    leagueEmblem ? '1) at the very top, centred, the competition emblem copied faithfully from the third reference image (no competition name text);'
      : `1) at the very top the competition name "${f.league}" in metallic letters (no official competition logo);`,
    crests ? `2) right below it, in the upper part of the poster, the two club crests side by side${people ? '' : ', LARGE (each about a third of the poster\'s width)'}, copied faithfully from the reference images (first image = left/home club, second image = right/away club), with a large metallic "VS" between them;`
      : `2) right below it, in the upper part, a large metallic "VS" between ${people ? 'the two players' : 'the two team names'} (no club crests);`,
    `3) directly under each crest, side by side on ONE line, the team names in medium bold capitals: "${f.home}" under the left crest and "${f.away}" under the right crest;`,
    `4) then a dark band with a calendar icon and "${f.day}", a divider, a clock icon and "${f.time}";`,
    f.odds.X ? `5) a gold-framed odds panel with three columns labelled "1", "X", "2" showing exactly "${f.odds[1]}", "${f.odds.X}", "${f.odds[2]}";`
      : `5) a gold-framed odds panel with two columns labelled "1" and "2" showing exactly "${f.odds[1]}" and "${f.odds[2]}" (no draw);`,
    cards.length ? `6) ${cards.join('; and ')};` : '',
    f.bannerText ? `7) below them a dark text box titled "ANÁLISE BET62" containing exactly this text, in clear white letters: "${f.bannerText}";` : '',
    '8) at the bottom the logo "BET62" in heavy italic letters ("BET" metallic white, "62" bright green #7CFF6B), under it "APOSTAS COM RESPONSABILIDADE", and a round "18+" badge on the right, with gold diagonal stripes in the corners.',
    'Keep all texts large, sharp and fully inside the frame. No other logos, no sponsors, no watermarks, no extra text.',
  ].filter(Boolean).join(' ');
}

const READ_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['home_team', 'away_team', 'date', 'time', 'odds_1', 'odds_x', 'odds_2', 'form_home', 'form_away', 'goals_home', 'goals_away', 'has_18_plus'],
  properties: {
    home_team: { type: 'string' }, away_team: { type: 'string' }, date: { type: 'string' }, time: { type: 'string' },
    odds_1: { type: 'string' }, odds_x: { type: 'string' }, odds_2: { type: 'string' },
    form_home: { type: 'string' }, form_away: { type: 'string' }, goals_home: { type: 'string' }, goals_away: { type: 'string' },
    has_18_plus: { type: 'boolean' },
  },
};
/** What the poster shows (as read back) against what it must show: { ok, problems }. */
export function checkPoster(read, f) {
  const problems = [];
  const num = (v) => String(v || '').replace(',', '.').replace(/[^\d.]/g, '');
  for (const [k, label] of [['1', 'odd 1'], ['X', 'odd X'], ['2', 'odd 2']].filter(([k]) => f.odds[k])) {
    const got = num(read[`odds_${k.toLowerCase()}`]);
    if (got !== f.odds[k]) problems.push(`${label}: mostra "${read[`odds_${k.toLowerCase()}`] || '—'}" em vez de ${f.odds[k]}`);
  }
  if (num(read.time).replace('.', ':') !== f.time.replace(':', '') && String(read.time || '').replace(/\s/g, '').replace('h', ':') !== f.time) problems.push(`hora: "${read.time || '—'}" em vez de ${f.time}`);
  const dm = f.day.split(', ')[1];
  if (!String(read.date || '').includes(dm)) problems.push(`data: "${read.date || '—'}" em vez de ${f.day}`);
  const same = (a, b) => { const x = fold(a); const y = fold(b); return !!x && (x === y || x.includes(y) || y.includes(x)); };
  if (!same(read.home_team, f.home)) problems.push(`equipa da casa: "${read.home_team || '—'}"`);
  if (!same(read.away_team, f.away)) problems.push(`equipa de fora: "${read.away_team || '—'}"`);
  const letters = (v) => String(v || '').toUpperCase().replace(/[^VED]/g, '');
  if (f.formHome && letters(read.form_home) !== f.formHome) problems.push(`forma ${f.home}: "${read.form_home || '—'}" em vez de ${f.formHome}`);
  if (f.formAway && letters(read.form_away) !== f.formAway) problems.push(`forma ${f.away}: "${read.form_away || '—'}" em vez de ${f.formAway}`);
  const goals = (v) => (String(v || '').match(/\d+/g) || []).join('-');
  if (f.goalsHome && goals(read.goals_home) !== `${f.goalsHome.for}-${f.goalsHome.against}`) problems.push(`golos ${f.home}: "${read.goals_home || '—'}"`);
  if (f.goalsAway && goals(read.goals_away) !== `${f.goalsAway.for}-${f.goalsAway.against}`) problems.push(`golos ${f.away}: "${read.goals_away || '—'}"`);
  if (!read.has_18_plus) problems.push('falta o 18+');
  return { ok: problems.length === 0, problems };
}

/** A badge URL (https) downloaded and turned into a data: URI the banner can embed, or null. */
async function badgeData(url, fetchImpl, localImage = null) {
  if (typeof url !== 'string') return null;
  // A badge kept on our own server (API-Football's, saved once: /team-logo/…, /league-logo/…): read directly.
  if (/^\/[\w./?=&%-]+$/.test(url) && localImage) {
    try { const f = await localImage(url); return f?.body ? toDataUri(Buffer.from(f.body)) : null; } catch { return null; }
  }
  if (!/^https:\/\/[^\s"'<>]+$/.test(url)) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetchImpl(url, { signal: ctl.signal });
    if (!res.ok) return null;
    return toDataUri(Buffer.from(await res.arrayBuffer()));
  } catch { return null; } finally { clearTimeout(timer); }
}
function toDataUri(buf) {
  if (!buf.length || buf.length > 1_000_000) return null;
  const type = buf[0] === 0x89 && buf[1] === 0x50 ? 'png' : buf[0] === 0xff && buf[1] === 0xd8 ? 'jpeg' : buf.slice(0, 4).toString() === 'GIF8' ? 'gif'
    : /<svg[\s>]/i.test(buf.slice(0, 2048).toString('utf8')) ? 'svg+xml' : null;
  return type ? `data:image/${type};base64,${buf.toString('base64')}` : null;
}

// ---------- the centre ----------

export function createIgContent(db, {
  env = process.env, fetchImpl = globalThis.fetch, openai = null, tokenStore = () => null, shownSql = () => '1 = 1',
  publicBase = '', now = () => Date.now(), log = () => {}, sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  render = renderBanner, renderStoryImpl = renderStory,
  // From the app (the same sources as the site's game cards): each side's badge URL and kit colours, and the
  // GOAL API insights (last five, table, head-to-head). All optional: what is missing is simply not shown.
  badgesOf = () => null, localImage = null, kitOf = (ev, side) => houseKit('futebol', ev[side]), insightsOf = async () => null, leagueLogoOf = () => null,
} = {}) {
  const at = () => new Date(now()).toISOString();
  const logRow = db.prepare('INSERT INTO ig_log (at, run_id, post_id, action, actor, detail) VALUES (?, ?, ?, ?, ?, ?)');
  const note = (action, { run = null, post = null, actor = null, detail = null } = {}) => logRow.run(at(), run, post, action, actor, detail == null ? null : String(detail).slice(0, 1000));
  const setPost = (id, fields) => {
    const keys = Object.keys(fields);
    db.prepare(`UPDATE ig_posts SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).run(...keys.map((k) => fields[k]), at(), id);
  };
  const postRow = (id) => db.prepare('SELECT * FROM ig_posts WHERE id = ?').get(id);
  const base = () => String(publicBase || (() => { try { return new URL(env.INSTAGRAM_REDIRECT_URI).origin; } catch { return ''; } })()).replace(/\/$/, '');

  /** The 1X2 of a game as it is now: { odds: { 1, X, 2 }, ids } (only open prices), or null. */
  /** The game's main market as it is now: the full 1X2, else the winner (1 / 2, sports without a draw); null if closed. */
  function pricesNow(eventId) {
    const rows = db.prepare("SELECT market, code, odds_x100, active FROM selections WHERE event_id = ? AND market IN ('1x2', 'ml') AND code IN ('1', 'X', '2')").all(eventId);
    const open = (m) => Object.fromEntries(rows.filter((r) => r.market === m && r.active && r.odds_x100 > 100).map((r) => [r.code, r.odds_x100 / 100]));
    const x = open('1x2');
    if (x['1'] && x.X && x['2']) return { market: '1x2', odds: { 1: x['1'], X: x.X, 2: x['2'] } };
    const m = open('ml');
    if (m['1'] && m['2']) return { market: 'ml', odds: { 1: m['1'], 2: m['2'] } };
    return null;
  }
  const names = (ev) => {
    const nat = nationalSides(ev.home, ev.away);
    return nat ? { home: nat.home.pt, away: nat.away.pt } : { home: readableTeam(ev.home, ev.sport), away: readableTeam(ev.away, ev.sport) };
  };

  /** The candidates now: real football games shown on the site, big / medium leagues, full open 1X2, not posted yet. */
  /**
   * The candidates of a period: real games of the configured sports shown on the site, starting in the window (and not
   * too soon), with an open main market, not posted yet. Per sport only big leagues when it has any there, else medium
   * ones; at most 5 per sport, the most relevant first.
   */
  function candidates(cfg, window = null) {
    const t = now();
    const w = window || { from: t, to: t + cfg.hoursAhead * 3_600_000 };
    const from = new Date(Math.max(w.from, t + cfg.minLeadMinutes * 60_000)).toISOString();
    const to = new Date(w.to).toISOString();
    const sports = cfg.sports.filter((x) => IG_SPORTS[x]);
    const rows = db.prepare(`SELECT e.* FROM events e WHERE e.sport IN (${sports.map(() => '?').join(',')}) AND e.status = 'scheduled' AND e.start_time > ? AND e.start_time <= ? AND ${shownSql('e.')}
      ORDER BY e.start_time LIMIT 1500`).all(...sports, from, to);
    const bets = db.prepare("SELECT COUNT(*) AS n FROM bet_legs WHERE event_id = ?");
    const taken = db.prepare("SELECT 1 FROM ig_posts WHERE dedupe_key = ? AND status IN ('pending', 'publishing', 'published')");
    const out = [];
    const seen = new Set();
    for (const ev of rows) {
      const tier = sportTier(ev);
      if (!tier) continue;
      const key = dedupeKey(ev);
      if (seen.has(key) || taken.get(key)) continue;
      const p = pricesNow(ev.id);
      if (!p) continue;
      seen.add(key);
      const n = names(ev);
      const big = isBigTeam(ev.home) || isBigTeam(ev.away);
      const betsN = bets.get(ev.id).n;
      const score = (tier === 'grande' ? 30 : 10) + (big ? 30 : 0) + (ev.featured ? 20 : 0) + Math.min(30, betsN * 3);
      out.push({ ev, key, tier, big, bets: betsN, score, ...n, odds: p.odds, market: p.market, sport: ev.sport });
    }
    const best = [];
    for (const sp of sports) {
      const all = out.filter((c) => c.sport === sp);
      const top = all.some((c) => c.tier === 'grande') ? all.filter((c) => c.tier === 'grande') : all;
      best.push(...top.sort((a, b) => b.score - a.score || a.ev.start_time.localeCompare(b.ev.start_time)).slice(0, 5));
    }
    return best;
  }

  /** The frozen data of a post: what the banner and caption show, compared again before publishing. */
  const snapshotOf = (c) => ({
    eventId: c.ev.id, competition: c.ev.competition, home: c.home, away: c.away, rawHome: c.ev.home, rawAway: c.ev.away,
    start_time: c.ev.start_time, odds: c.odds, market: c.market || '1x2', sport: c.sport || c.ev.sport, tier: c.tier, bigTeam: c.big, bets: c.bets,
    stats: c.stats || null, bannerText: c.bannerText || null,
  });

  /** The real stats of a candidate (GOAL API, cached there), kept on it; null when there are none. */
  async function statsOf(cand) {
    if (cand.stats !== undefined) return cand.stats;
    cand.stats = compactStats(await Promise.resolve(insightsOf(cand.ev)).catch(() => null), cand.ev);
    return cand.stats;
  }

  /**
   * Draws a post's image: a Story (9:16: the generated scene, both badges, real stats) or a feed banner (4:5).
   * The scene never decides anything shown: names, date, odds and stats are drawn by us from the data. `notes`
   * collects what could not be added (no scene, no badge), for the run's analysis.
   */
  async function drawPost(cand, cfg, notes) {
    const photo = teamPhoto({ id: cand.ev.id, home: cand.ev.home }, 'home') || teamPhoto({ id: cand.ev.id, away: cand.ev.away }, 'away');
    const homeKit = kitOf(cand.ev, 'home'); const awayKit = kitOf(cand.ev, 'away');
    const base = { sport: cand.sport || cand.ev.sport, competition: cand.ev.competition, home: cand.home, away: cand.away, startTime: cand.ev.start_time, odds: cand.odds,
      homeKit, awayKit, photo: photo ? `img/teams/${photo}.jpg` : null };
    if (cfg.format === 'feed') return { image: render(base, { now: now() }), artModel: null };
    const badges = (await badgesOf(cand.ev)) || {};
    const [homeLogo, awayLogo, leagueLogo, stats] = await Promise.all([badgeData(badges.home, fetchImpl, localImage), badgeData(badges.away, fetchImpl, localImage),
      badgeData(await leagueLogoOf(cand.ev), fetchImpl, localImage), statsOf(cand)]);
    const extra = { homeLogo, awayLogo, leagueLogo, stats, bannerText: cand.bannerText || null };
    // The whole poster drawn by OpenAI, then read back and checked against the data (2 tries).
    if (cfg.design === 'ai' && openai?.image) {
      const facts = { ...posterFacts(cand, stats, now()), bannerText: cand.bannerText || null };
      const refs = [badgePng(homeLogo), badgePng(awayLogo)];
      const crests = !!(refs[0] && refs[1]);
      const leagueRef = crests ? badgePng(leagueLogo) : null;
      const prompt = posterPrompt(facts, { homeKit, awayKit, crests, leagueEmblem: !!leagueRef, style: cfg.posterStyle });
      let last = null;
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const r = await openai.image({ prompt, model: cfg.imageModel || DEFAULT_IMAGE_MODEL, quality: cfg.imageQuality, feature: 'cartaz',
            references: crests ? [{ png: refs[0], name: 'home-crest.png' }, { png: refs[1], name: 'away-crest.png' }, ...(leagueRef ? [{ png: leagueRef, name: 'league-emblem.png' }] : [])] : [] });
          let verify;
          try {
            const { data } = await openai.json({ feature: 'verificacao',
              system: 'You read posters. Transcribe exactly what is written on this football poster; never correct or guess — if something is not visible, answer an empty string.',
              user: [{ type: 'text', text: 'Read the poster: home team (left/first), away team, the date text, the time, the three odds under "1", "X", "2", the five form letters of each team in order (V/E/D), each team\'s "Golos | Sofridos" numbers, and whether "18+" is shown.' },
                { type: 'image_url', image_url: { url: `data:image/png;base64,${r.png.toString('base64')}` } }],
              schema: READ_SCHEMA, name: 'poster_read', model: cfg.model || openai.model || DEFAULT_OPENAI_MODEL,
            });
            verify = checkPoster(data, facts);
          } catch (err) { verify = { ok: false, problems: [`não foi possível verificar o cartaz (${String(err?.message || err).slice(0, 120)})`] }; }
          last = { image: storyFromPoster(r.png), artModel: r.model, verify: { ...verify, attempts: attempt, design: 'ai' } };
          if (verify.ok) return last;
          notes.push(`${cand.home} - ${cand.away}: cartaz IA (tentativa ${attempt}) não confere — ${verify.problems.join('; ')}`);
        } catch (err) {
          notes.push(`${cand.home} - ${cand.away}: cartaz IA indisponível (${String(err?.message || err).slice(0, 160)}) — usado o modelo BET62`);
          break;
        }
      }
      if (last) return last; // shown with its problems; approval is blocked until it is redone
      return { image: renderStoryImpl({ ...base, ...extra }, { now: now() }), artModel: null, verify: { ok: true, design: 'template', problems: [] } };
    }
    let art = null; let artModel = null;
    if (cfg.aiArt && openai?.image) {
      try {
        const r = await openai.image({ prompt: artPrompt(homeKit, awayKit, cand.sport || cand.ev.sport, cfg.posterStyle), model: cfg.imageModel || DEFAULT_IMAGE_MODEL, quality: cfg.imageQuality === 'high' ? 'medium' : cfg.imageQuality, feature: 'arte' });
        art = `data:image/png;base64,${r.png.toString('base64')}`; artModel = r.model;
      } catch (err) { notes.push(`${cand.home} - ${cand.away}: imagem IA indisponível (${String(err?.message || err).slice(0, 160)}) — usado o fundo do estádio`); }
    }
    if (!homeLogo || !awayLogo) notes.push(`${cand.home} - ${cand.away}: ${!homeLogo && !awayLogo ? 'sem emblemas' : 'sem emblema de uma equipa'} (${(cand.sport || 'futebol') === 'futebol' ? 'mostrada a camisola' : 'mostradas as iniciais'})`);
    return { image: renderStoryImpl({ ...base, art, ...extra }, { now: now() }), artModel, verify: { ok: true, design: 'template', problems: [] } };
  }

  async function makePost({ runId, cand, caption, reason, model, notes = [], style = null }) {
    const cfg = { ...igConfig(db), ...(['crests', 'players'].includes(style) ? { posterStyle: style } : {}) };
    const { image, artModel, verify = null } = await drawPost(cand, cfg, notes);
    const snap = snapshotOf(cand);
    try {
      const { lastInsertRowid } = db.prepare(`INSERT INTO ig_posts (run_id, event_id, dedupe_key, status, caption, reason, model, snapshot, image, image_key, format, verify, created_at, updated_at)
        VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(runId, cand.ev.id, cand.key, caption, reason || null, [model, artModel].filter(Boolean).join(' + ') || null,
        JSON.stringify(snap), image, randomBytes(18).toString('hex'), cfg.format, verify ? JSON.stringify(verify) : null, at(), at());
      const id = Number(lastInsertRowid);
      note('criada', { run: runId, post: id, detail: `${cand.home} - ${cand.away}` });
      return id;
    } catch (err) {
      if (/UNIQUE/i.test(err.message)) { note('duplicada_ignorada', { run: runId, detail: `${cand.home} - ${cand.away}` }); return null; }
      throw err;
    }
  }

  let analysing = false;
  /** Starts an analysis without waiting for it (the panel's button: AI images take a while). false when one runs. */
  function analyseInBackground(opts) {
    if (analysing) return false;
    analyse(opts).catch((err) => log(`análise: ${err?.message || err}`));
    return true;
  }
  /** One analysis: candidates → OpenAI (pick + captions) → checked → banners → posts. Returns the run row. */
  async function analyse(opts = {}) {
    if (analysing) throw Object.assign(new Error('Já está a correr uma análise. Aguarde que termine.'), { status: 409 });
    analysing = true;
    try { return await analyseNow(opts); } finally { analysing = false; }
  }
  async function analyseNow({ trigger = 'manual', slot = null, actor = null, style = null } = {}) {
    const cfg = igConfig(db);
    const win = slotWindow(cfg.times, slot, now());
    const { lastInsertRowid } = db.prepare("INSERT INTO ig_runs (slot, trigger, status, started_at) VALUES (?, ?, 'running', ?)").run(slot, trigger, at());
    const runId = Number(lastInsertRowid);
    note('analise_iniciada', { run: runId, actor, detail: slot ? `horário ${slot}` : trigger });
    const created = [];
    const problems = [];
    try {
      if (!openai?.enabled) throw new Error('OPENAI_API_KEY em falta no Railway.');
      const cands = candidates(cfg, win);
      db.prepare('UPDATE ig_runs SET considered = ? WHERE id = ?').run(cands.length, runId);
      if (!cands.length) {
        db.prepare("UPDATE ig_runs SET status = 'done', analysis = ?, finished_at = ? WHERE id = ?").run(`Sem jogos elegíveis no período ${win.label} (ligas grandes ou médias de ${cfg.sports.map((x) => IG_SPORTS[x].label).join(', ')}, mercado principal aberto, ainda não publicados).`, at(), runId);
        note('analise_concluida', { run: runId, detail: '0 jogos elegíveis' });
        return db.prepare('SELECT * FROM ig_runs WHERE id = ?').get(runId);
      }
      // The real stats (GOAL API) of the most relevant ones go with them, so OpenAI analyses real form and tables.
      await Promise.all(cands.slice(0, 6).map((c) => statsOf(c)));
      const FORM_PT = { W: 'V', D: 'E', L: 'D' };
      const list = cands.map((c) => ({
        id: c.ev.id, desporto: IG_SPORTS[c.sport].label, competicao: c.ev.competition, casa: c.home, fora: c.away, dia_hora_lisboa: kickoffLabel(c.ev.start_time, now()),
        odds: Object.fromEntries(Object.entries(c.odds).map(([k, v]) => [k, v.toFixed(2)])),
        liga: c.tier, equipa_grande: c.big, apostas_no_site: c.bets,
        ...(c.stats ? { estatisticas_reais: {
          ultimos_5: c.stats.form ? { casa: c.stats.form.home.map((r) => FORM_PT[r]).join(''), fora: c.stats.form.away.map((r) => FORM_PT[r]).join('') } : undefined,
          classificacao: c.stats.table ? { casa: c.stats.table.home, fora: c.stats.table.away } : undefined,
          confronto_direto: c.stats.h2h || undefined,
        } } : {}),
      }));
      const { data, model } = await openai.json({ feature: 'analise',
        system: SYSTEM, name: 'instagram_posts', schema: ANALYSIS_SCHEMA, model: cfg.model || openai.model || DEFAULT_OPENAI_MODEL,
        user: `Período ${win.label} (Lisboa). Escolhe UM jogo por desporto presente na lista — o mais relevante, famoso e com mais interesse
(equipas grandes, ligas de topo) — no máximo ${cfg.postsPerRun}, e escreve a legenda e o texto do cartaz de cada um.\nJogos (JSON):\n${JSON.stringify(list)}`,
      });
      const byId = new Map(cands.map((c) => [c.ev.id, c]));
      const used = new Set();
      for (const p of (Array.isArray(data?.posts) ? data.posts : []).slice(0, 10)) {
        if (created.length >= cfg.postsPerRun) break; // invalid picks do not use up a place
        const cand = byId.get(Number(p.event_id));
        if (!cand) { problems.push(`a OpenAI escolheu um jogo fora da lista (id ${p.event_id}) — ignorado`); continue; }
        if (used.has(cand.key)) continue;
        if (used.has(`sport:${cand.sport}`)) { problems.push(`${cand.home} - ${cand.away}: já há um jogo de ${IG_SPORTS[cand.sport].label} neste período — ignorado`); continue; }
        const chk = checkCaption(p.caption, { home: cand.home, away: cand.away, start_time: cand.ev.start_time, odds: cand.odds });
        if (!chk.ok) { problems.push(`${cand.home} - ${cand.away}: legenda recusada (${chk.problems.join('; ')})`); continue; }
        await statsOf(cand);
        const bt = checkBannerText(p.banner_text, { home: cand.home, away: cand.away, start_time: cand.ev.start_time, odds: cand.odds }, cand.stats);
        cand.bannerText = bt.ok ? bt.text : null;
        if (!bt.ok && p.banner_text) problems.push(`${cand.home} - ${cand.away}: texto do cartaz recusado (${bt.problems.join('; ')}) — cartaz sem texto`);
        const id = await makePost({ runId, cand, caption: chk.caption, reason: String(p.reason || '').slice(0, 500), model, notes: problems, style });
        if (id) { created.push(id); used.add(cand.key); used.add(`sport:${cand.sport}`); }
      }
      const analysis = [String(data?.analysis || '').slice(0, 2000), ...problems.map((x) => `⚠ ${x}`)].filter(Boolean).join('\n');
      db.prepare("UPDATE ig_runs SET status = 'done', created = ?, analysis = ?, finished_at = ? WHERE id = ?").run(created.length, analysis, at(), runId);
      note('analise_concluida', { run: runId, detail: `${created.length} publicação(ões) criada(s) de ${cands.length} jogo(s)` });
    } catch (err) {
      const msg = String(err?.message || err).slice(0, 500);
      db.prepare("UPDATE ig_runs SET status = 'failed', created = ?, error = ?, finished_at = ? WHERE id = ?").run(created.length, msg, at(), runId);
      note('analise_falhou', { run: runId, detail: msg });
      log(`análise ${runId} falhou: ${msg}`);
    }
    // Automatic mode only: publish what was just made (each one checked again first).
    if (igConfig(db).mode === 'auto') for (const id of created) await publish(id, { actor: 'automático' }).catch(() => {});
    return db.prepare('SELECT * FROM ig_runs WHERE id = ?').get(runId);
  }

  /** Is the post still true? { ok, reason } — game still to start (not too close) and every price unchanged. */
  function freshness(post) {
    const cfg = igConfig(db);
    // A promotion (AI studio) has no game: only its age counts (a week).
    if (post.kind === 'promo') return now() - Date.parse(post.created_at) > 7 * 86_400_000 ? { ok: false, reason: 'a imagem tem mais de 7 dias' } : { ok: true };
    const snap = JSON.parse(post.snapshot);
    const ev = db.prepare('SELECT status, start_time FROM events WHERE id = ?').get(post.event_id);
    if (!ev) return { ok: false, reason: 'o jogo já não existe no site' };
    if (ev.status !== 'scheduled') return { ok: false, reason: 'o jogo já começou ou foi cancelado' };
    if (ev.start_time !== snap.start_time) return { ok: false, reason: `a hora do jogo mudou (${kickoffLabel(ev.start_time, now())})` };
    if (Date.parse(ev.start_time) - now() < cfg.minLeadMinutes * 60_000) return { ok: false, reason: `faltam menos de ${cfg.minLeadMinutes} min para o início` };
    if (now() - Date.parse(post.created_at) > cfg.maxAgeHours * 3_600_000) return { ok: false, reason: `a publicação tem mais de ${cfg.maxAgeHours} h` };
    const cur = pricesNow(post.event_id);
    if (!cur) return { ok: false, reason: 'o mercado principal do jogo está fechado agora' };
    const codes = Object.keys(snap.odds);
    if ((snap.market || '1x2') !== cur.market) return { ok: false, reason: 'o mercado principal do jogo mudou' };
    const moved = codes.filter((c) => Math.round((cur.odds[c] || 0) * 100) !== Math.round(snap.odds[c] * 100));
    if (moved.length) return { ok: false, reason: `odds mudaram: ${moved.map((c) => `${c} ${snap.odds[c].toFixed(2)} → ${cur.odds[c].toFixed(2)}`).join(', ')}` };
    return { ok: true };
  }

  // ---------- Meta (Instagram API with Facebook Login: graph.facebook.com) ----------
  async function graph(method, pathName, params) {
    const url = new URL(`${GRAPH}/${pathName}`);
    const init = { method };
    if (method === 'GET') for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
    else { init.headers = { 'Content-Type': 'application/x-www-form-urlencoded' }; init.body = new URLSearchParams(params); }
    const res = await fetchImpl(url, init);
    const text = await res.text().catch(() => '');
    let data = {};
    try { data = JSON.parse(text.replace(/"(id|creation_id)"\s*:\s*(\d{15,})/g, '"$1":"$2"')); } catch { /* not JSON */ }
    if (!res.ok || data.error) {
      const e = new Error(String(data.error?.error_user_msg || data.error?.message || `HTTP ${res.status}`).slice(0, 300));
      e.code = data.error?.code; e.subcode = data.error?.error_subcode;
      throw e;
    }
    return data;
  }

  /** After a publish whose answer was lost: the account's recent media with exactly this caption, or null. */
  async function findPublished(igId, token, caption) {
    const recent = await graph('GET', `${igId}/media`, { fields: 'id,caption,permalink,timestamp', limit: 10, access_token: token }).catch(() => null);
    return (recent?.data || []).find((m) => String(m.caption || '').trim() === caption.trim()) || null;
  }

  let busy = false;
  /** Publishes one post (approval: by a person; auto mode: right after the analysis). Returns the post row. */
  async function publish(id, { actor = null } = {}) {
    if (busy) throw Object.assign(new Error('Já está a ser publicada outra publicação. Tente daqui a pouco.'), { status: 409 });
    const post = postRow(id);
    if (!post) throw Object.assign(new Error('Publicação não encontrada.'), { status: 404 });
    if (!['pending', 'failed'].includes(post.status)) throw Object.assign(new Error(`Esta publicação está "${post.status}".`), { status: 409 });
    // A poster OpenAI drew that did not match the data (an odd, the time, a team…) is never published.
    const verify = post.verify ? JSON.parse(post.verify) : null;
    if (verify && !verify.ok) throw Object.assign(new Error(`O cartaz não confere com os dados (${(verify.problems || []).join('; ')}). Refaça-o.`), { status: 409 });
    const fresh = freshness(post);
    if (!fresh.ok) {
      setPost(id, { status: 'stale', error: fresh.reason });
      note('desatualizada', { post: id, actor, detail: fresh.reason });
      return postRow(id);
    }
    // Claim it (pending/failed → publishing) so two clicks / processes cannot both publish it.
    const claim = db.prepare("UPDATE ig_posts SET status = 'publishing', attempts = attempts + 1, decided_by = COALESCE(decided_by, ?), decided_at = COALESCE(decided_at, ?), error = NULL, updated_at = ? WHERE id = ? AND status IN ('pending', 'failed')")
      .run(actor, at(), at(), id);
    if (!claim.changes) throw Object.assign(new Error('Outra ação já está a tratar esta publicação.'), { status: 409 });
    busy = true;
    note('publicacao_iniciada', { post: id, actor });
    try {
      const saved = tokenStore()?.read?.();
      if (!saved?.accessToken) throw new Error('Instagram não está ligado (painel técnico → Instagram → Ligar).');
      const token = saved.accessToken;
      const igId = String(saved.instagramAccounts?.[0]?.id || saved.userId || '');
      if (!igId) throw new Error('Conta do Instagram desconhecida: ligue de novo no painel técnico.');
      const site = base();
      if (!/^https:\/\//.test(site)) throw new Error('Endereço público do site em falta (PUBLIC_URL), necessário para a Meta ir buscar a imagem.');
      // The account's 24-hour publishing allowance (Meta: about 100 API posts a day).
      const limit = await graph('GET', `${igId}/content_publishing_limit`, { fields: 'quota_usage,config', access_token: token }).catch(() => null);
      const usage = limit?.data?.[0];
      if (usage && Number(usage.config?.quota_total) > 0 && Number(usage.quota_usage) >= Number(usage.config.quota_total)) {
        throw new Error(`Limite diário de publicações da Meta atingido (${usage.quota_usage}/${usage.config.quota_total}).`);
      }
      let container = post.container_id;
      if (container) {
        // A retry: the container from before, if Meta still has it (they expire after 24 h).
        const st = await graph('GET', container, { fields: 'status_code', access_token: token }).catch(() => null);
        if (st?.status_code === 'PUBLISHED') return await confirmLost(id, igId, token, post.caption, actor);
        if (!st || st.status_code === 'ERROR' || st.status_code === 'EXPIRED') container = null;
      }
      if (!container) {
        // A Story is published as media_type STORIES (Stories carry no caption); a feed post with its caption.
        const params = post.format === 'story'
          ? { image_url: `${site}/ig-media/${post.image_key}.jpg`, media_type: 'STORIES', access_token: token }
          : { image_url: `${site}/ig-media/${post.image_key}.jpg`, caption: post.caption, access_token: token };
        const c = await graph('POST', `${igId}/media`, params);
        container = String(c.id || '');
        if (!container) throw new Error('A Meta não devolveu o contentor da publicação.');
        setPost(id, { container_id: container });
      }
      // Wait for the container to be ready (FINISHED), at most ~1 minute.
      let status = '';
      for (let i = 0; i < 12; i++) {
        status = (await graph('GET', container, { fields: 'status_code', access_token: token })).status_code;
        if (status === 'FINISHED' || status === 'PUBLISHED' || status === 'ERROR' || status === 'EXPIRED') break;
        await sleep(5000);
      }
      if (status === 'PUBLISHED') return await confirmLost(id, igId, token, post.caption, actor);
      if (status !== 'FINISHED') throw new Error(`A Meta não preparou a imagem (estado: ${status || 'desconhecido'}).`);
      let media;
      try {
        media = await graph('POST', `${igId}/media_publish`, { creation_id: container, access_token: token });
      } catch (err) {
        // Meta sometimes answers an error although the post went out: ask the container before calling it failed.
        const st = await graph('GET', container, { fields: 'status_code', access_token: token }).catch(() => null);
        if (st?.status_code === 'PUBLISHED') return await confirmLost(id, igId, token, post.caption, actor);
        throw err;
      }
      const mediaId = String(media?.id || '');
      if (!mediaId) throw new Error('A Meta não confirmou a publicação (sem id).');
      const info = await graph('GET', mediaId, { fields: 'permalink,timestamp', access_token: token }).catch(() => ({}));
      setPost(id, { status: 'published', media_id: mediaId, permalink: info.permalink || null, published_at: at(), error: null });
      note('publicada', { post: id, actor, detail: info.permalink || mediaId });
      return postRow(id);
    } catch (err) {
      const msg = String(err?.message || err).replace(/[A-Za-z0-9_-]{60,}/g, '…').slice(0, 400);
      setPost(id, { status: 'failed', error: msg });
      note('publicacao_falhou', { post: id, actor, detail: msg });
      log(`publicação ${id} falhou: ${msg}`);
      return postRow(id);
    } finally {
      busy = false;
    }
  }
  /** The container says PUBLISHED but the answer was lost: published once the media is found on the account. */
  async function confirmLost(id, igId, token, caption, actor) {
    // A Story has no caption to find it by: the container's PUBLISHED (Meta's own answer) is the confirmation.
    if (postRow(id)?.format === 'story') {
      setPost(id, { status: 'published', published_at: at(), error: null });
      note('publicada', { post: id, actor, detail: 'Story (a Meta indica o contentor como publicado)' });
      return postRow(id);
    }
    const m = await findPublished(igId, token, caption);
    if (m) {
      setPost(id, { status: 'published', media_id: String(m.id), permalink: m.permalink || null, published_at: m.timestamp ? new Date(m.timestamp).toISOString() : at(), error: null });
      note('publicada', { post: id, actor, detail: `${m.permalink || m.id} (confirmada na conta)` });
    } else {
      // Never published twice: the container is spent; a person checks the account.
      setPost(id, { status: 'published', error: 'A Meta indica o contentor como publicado, mas a publicação não foi encontrada nas últimas 10 da conta. Confirme no Instagram.' });
      note('publicada_sem_confirmacao_da_conta', { post: id, actor });
    }
    return postRow(id);
  }

  function reject(id, { actor = null, reason = '' } = {}) {
    const r = db.prepare("UPDATE ig_posts SET status = 'rejected', decided_by = ?, decided_at = ?, error = ?, updated_at = ? WHERE id = ? AND status IN ('pending', 'failed', 'stale')")
      .run(actor, at(), reason ? String(reason).slice(0, 300) : null, at(), id);
    if (!r.changes) throw Object.assign(new Error('Só se rejeita uma publicação pendente, falhada ou desatualizada.'), { status: 409 });
    note('rejeitada', { post: id, actor, detail: reason || null });
    return postRow(id);
  }

  /** Edits the caption of a pending post (checked like OpenAI's). */
  function editCaption(id, text, { actor = null } = {}) {
    const post = postRow(id);
    if (!post || post.status !== 'pending') throw Object.assign(new Error('Só se edita uma publicação pendente.'), { status: 409 });
    const chk = post.kind === 'promo' ? checkPromoCaption(text) : checkCaption(text, JSON.parse(post.snapshot));
    if (!chk.ok) throw Object.assign(new Error(`Legenda recusada: ${chk.problems.join('; ')}`), { status: 400 });
    setPost(id, { caption: chk.caption });
    note('legenda_editada', { post: id, actor });
    return postRow(id);
  }

  /** An outdated / failed post redone with today's prices: a new analysis for that game alone (fresh banner + caption). */
  async function redo(id, { actor = null, style = null } = {}) {
    const post = postRow(id);
    if (style && post?.status === 'pending' && post.kind !== 'promo') { // a new look for a post still waiting: the old one is set aside
      setPost(id, { status: 'stale', error: style === 'crests' ? 'Refeito só com os emblemas.' : 'Refeito com atletas.' });
      post.status = 'stale';
    }
    if (post?.kind === 'promo') throw Object.assign(new Error('Uma promoção refaz-se no Estúdio IA (peça a alteração no chat).'), { status: 409 });
    const badCheck = post?.status === 'pending' && post.verify && !JSON.parse(post.verify).ok;
    if (!post || (!['stale', 'failed'].includes(post.status) && !badCheck)) throw Object.assign(new Error('Só se refaz uma publicação desatualizada, falhada ou com o cartaz errado.'), { status: 409 });
    if (post.status !== 'stale') { setPost(id, { status: 'stale', error: badCheck ? 'Cartaz refeito (não conferia com os dados).' : post.error }); }
    const cfg = igConfig(db);
    const cand = candidates({ ...cfg, minLeadMinutes: Math.max(0, cfg.minLeadMinutes - 30) }).find((c) => c.ev.id === post.event_id);
    if (!cand) throw Object.assign(new Error('O jogo já não pode ser publicado (começou, mudou ou o 1X2 está fechado).'), { status: 409 });
    if (!openai?.enabled) throw Object.assign(new Error('OPENAI_API_KEY em falta no Railway.'), { status: 409 });
    const { data, model } = await openai.json({ feature: 'analise',
      system: SYSTEM, name: 'instagram_posts', schema: ANALYSIS_SCHEMA, model: cfg.model || openai.model || DEFAULT_OPENAI_MODEL,
      user: `Escreve a legenda e o texto do cartaz para este jogo (só este).\nJogos (JSON):\n${JSON.stringify([{ id: cand.ev.id, competicao: cand.ev.competition, casa: cand.home, fora: cand.away, dia_hora_lisboa: kickoffLabel(cand.ev.start_time, now()), desporto: IG_SPORTS[cand.sport]?.label, odds: Object.fromEntries(Object.entries(cand.odds).map(([k, v]) => [k, v.toFixed(2)])), ...(await statsOf(cand) ? { estatisticas_reais: cand.stats } : {}) }])}`,
    });
    const p = (data?.posts || []).find((x) => Number(x.event_id) === cand.ev.id);
    const chk = checkCaption(p?.caption, { home: cand.home, away: cand.away, start_time: cand.ev.start_time, odds: cand.odds });
    if (!chk.ok) throw Object.assign(new Error(`Legenda recusada: ${chk.problems.join('; ')}`), { status: 422 });
    await statsOf(cand);
    const bt = checkBannerText(p?.banner_text, { home: cand.home, away: cand.away, start_time: cand.ev.start_time, odds: cand.odds }, cand.stats);
    cand.bannerText = bt.ok ? bt.text : null;
    const newId = await makePost({ runId: post.run_id, cand, caption: chk.caption, reason: p.reason, model, style });
    note('refeita', { post: id, actor, detail: `nova publicação ${newId}` });
    return postRow(newId);
  }

  /**
   * A promotion image from the AI studio into the approval queue: the same approval, checks and publishing as a game's
   * post, without a game. `verify` is the studio's check of the texts on the image (not ok → cannot be approved).
   */
  function addPromo({ image, caption, format = 'story', title = 'Promoção', chatId = null, msgId, actor = null, verify = null, model = null }) {
    const chk = checkPromoCaption(caption || title);
    if (db.prepare("SELECT 1 FROM ig_posts WHERE dedupe_key = ? AND status IN ('pending', 'publishing', 'published')").get(`promo:${msgId}`)) {
      throw Object.assign(new Error('Esta imagem já está na fila de aprovação (ou já foi publicada).'), { status: 409 });
    }
    const { lastInsertRowid } = db.prepare(`INSERT INTO ig_posts (run_id, event_id, dedupe_key, status, caption, reason, model, snapshot, image, image_key, format, verify, kind, created_at, updated_at)
      VALUES (NULL, 0, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, 'promo', ?, ?)`).run(`promo:${msgId}`, chk.caption, 'Criada no Estúdio IA', model,
      JSON.stringify({ kind: 'promo', title, chatId }), image, randomBytes(18).toString('hex'), format === 'feed' ? 'feed' : 'story', verify ? JSON.stringify(verify) : null, at(), at());
    const id = Number(lastInsertRowid);
    note('criada', { post: id, actor, detail: `Promoção: ${title}` });
    return postRow(id);
  }

  /** Pending posts of games that already started (or too old): marked outdated, never published late. */
  function expire() {
    // A publish cut short (the server restarted mid-way): failed, so it can be repeated — the retry asks Meta
    // about its container first, so it is never published twice.
    const cut = new Date(now() - 10 * 60_000).toISOString();
    for (const p of db.prepare("SELECT id FROM ig_posts WHERE status = 'publishing' AND updated_at < ?").all(cut)) {
      if (busy) break;
      setPost(p.id, { status: 'failed', error: 'Publicação interrompida (o servidor reiniciou). Repita: a Meta é consultada antes de voltar a publicar.' });
      note('publicacao_interrompida', { post: p.id });
    }
    for (const p of db.prepare("SELECT * FROM ig_posts WHERE status = 'pending'").all()) {
      const f = freshness(p);
      if (!f.ok && !/^odds mudaram/.test(f.reason)) { setPost(p.id, { status: 'stale', error: f.reason }); note('desatualizada', { post: p.id, detail: f.reason }); }
    }
  }

  /** The scheduler's minute: a configured time just reached (or missed by less than 30 min) runs once that day. */
  async function tick() {
    const cfg = igConfig(db);
    expire();
    if (!cfg.enabled) return null;
    const { date, time } = lisbonNow(now());
    const ran = getSetting(db, RAN_KEY, {}) || {};
    const toMin = (hm) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3));
    const due = cfg.times.filter((t) => toMin(time) >= toMin(t) && toMin(time) - toMin(t) < 30 && ran[t] !== date);
    if (!due.length) return null;
    const slot = due[due.length - 1];
    for (const t of due) ran[t] = date;
    setSetting(db, RAN_KEY, ran);
    return analyse({ trigger: 'horario', slot });
  }

  function start({ everyMs = 60_000 } = {}) {
    let running = false;
    const timer = setInterval(() => {
      if (running) return;
      running = true;
      tick().catch((err) => log(`agendador: ${err?.message || err}`)).finally(() => { running = false; });
    }, everyMs);
    timer.unref?.();
    return () => clearInterval(timer);
  }

  // ---------- for the panel ----------
  const pub = (p, withFresh = false) => {
    const snap = JSON.parse(p.snapshot);
    if (p.kind === 'promo') {
      return {
        id: p.id, kind: 'promo', status: p.status, format: p.format || 'story', caption: p.caption, reason: p.reason, model: p.model,
        promo: { title: snap.title, chatId: snap.chatId || null }, image: `/api/admin/ig-content/posts/${p.id}/image`, permalink: p.permalink, mediaId: p.media_id,
        attempts: p.attempts, error: p.error, decidedBy: p.decided_by, decidedAt: p.decided_at, publishedAt: p.published_at, createdAt: p.created_at,
        verify: p.verify ? JSON.parse(p.verify) : null,
      };
    }
    return {
      id: p.id, runId: p.run_id, eventId: p.event_id, status: p.status, format: p.format || 'feed', caption: p.caption, reason: p.reason, model: p.model,
      game: { competition: snap.competition, home: snap.home, away: snap.away, startTime: snap.start_time, kickoff: kickoffLabel(snap.start_time, now()), odds: snap.odds, stats: snap.stats || null, bannerText: snap.bannerText || null },
      image: `/api/admin/ig-content/posts/${p.id}/image`, permalink: p.permalink, mediaId: p.media_id, attempts: p.attempts, error: p.error,
      decidedBy: p.decided_by, decidedAt: p.decided_at, publishedAt: p.published_at, createdAt: p.created_at,
      fresh: withFresh && p.status === 'pending' ? freshness(p) : undefined,
      verify: p.verify ? JSON.parse(p.verify) : null,
    };
  };
  function overview() {
    const cfg = igConfig(db);
    const saved = (() => { try { return tokenStore()?.status?.() || null; } catch { return null; } })();
    return {
      config: cfg,
      running: analysing,
      openai: !!openai?.enabled,
      instagram: saved?.connected ? { connected: true, account: saved.instagramAccounts?.[0]?.username || saved.userId } : { connected: false },
      publicBase: base() || null,
      pending: db.prepare("SELECT * FROM ig_posts WHERE status = 'pending' ORDER BY id DESC LIMIT 30").all().map((p) => pub(p, true)),
      problems: db.prepare("SELECT * FROM ig_posts WHERE status IN ('failed', 'stale', 'publishing') ORDER BY id DESC LIMIT 30").all().map((p) => pub(p)),
      history: db.prepare("SELECT * FROM ig_posts WHERE status IN ('published', 'rejected') ORDER BY id DESC LIMIT 40").all().map((p) => pub(p)),
      runs: db.prepare('SELECT * FROM ig_runs ORDER BY id DESC LIMIT 20').all(),
      log: db.prepare('SELECT * FROM ig_log ORDER BY id DESC LIMIT 60').all(),
    };
  }
  const image = (id) => db.prepare('SELECT image FROM ig_posts WHERE id = ?').get(id)?.image || null;
  /** The public image Meta downloads (unguessable key; only while the post can still be / was published). */
  const publicImage = (key) => db.prepare("SELECT image FROM ig_posts WHERE image_key = ? AND status IN ('pending', 'publishing', 'published', 'failed')").get(key)?.image || null;

  return Object.freeze({ analyse, analyseInBackground, addPromo, publish, reject, editCaption, redo, freshness, candidates: (c) => candidates(c || igConfig(db)), tick, start, overview, image, publicImage, expire });
}
