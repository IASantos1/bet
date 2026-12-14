// Server-side BETBY market collector (in-process, no second service, no volume). It polls the BETBY
// live / prematch feeds and the market descriptions catalog so we can offer and settle ourselves the
// player markets WinHouse does not have. Adapted from the standalone betby-collector; here it keeps the
// per-event market state in memory (markets are ephemeral) and the catalog that turns market / outcome
// ids into readable names (and player names). It only runs when BETBY_COLLECT=1 and the BETBY account
// has authorized the server's IP — otherwise the feed answers 503 with header bb-rsn: bc.
//
// Feed shape (from the collector's README, confirmed against a real index):
//   /api/v4/{feed}/brand/{brand}/{locale}/0  -> a version index: { top_events_versions, rest_events_versions }
//   /api/v4/{feed}/brand/{brand}/{locale}/{version} -> { events: { eventId: delta | null } }
//   delta = { state, score, markets: { marketId: { variant: { outcomeId: { k: odd, b: 1=blocked } } } } }
// Team / competition names are NOT in the feed; the descriptions catalog carries market and player names.

import { scoreTeams, SPORT_ID } from './betby-match.js';

const SPORT_BY_ID = Object.fromEntries(Object.entries(SPORT_ID).map(([slug, id]) => [id, slug]));
const PAIR_MIN = 0.5;  // each side must score at least this in the chosen orientation
const PAIR_GOOD = 0.6; // the pair's average score to accept the match (same thresholds as the mini-field)

const digestField = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// Market types (catalog field market_type) that are player markets — the ones WinHouse does not have
// and we settle ourselves from GOAL API. Taken from the sister project's live match page.
const PLAYER_TYPES = new Set(['PlayerProps', 'PlayerPropsPlus', 'PlayerPropsPlus2', 'PlayerPropsH2H',
  'PlayerPropsTotal', 'PlayerPropsCombo', 'PlayerPropsExtra', 'PlayerPropsYesNo', 'PlayerPropsPrebuilt',
  'PlayerPropsOddEven', 'PlayerPropsEP', 'PlayersH2H']);
const isPlayerType = (t) => Boolean(t && PLAYER_TYPES.has(String(t)));
// The positional providers whose tracker page draws the live mini-field.
const TRACKER_PROVIDERS = new Set(['statscore', 'oddin', 'betgenius']);

// Map a BETBY player market to a grader kind (server/playermarkets.js) we can settle from GOAL API.
// By market id first (confirmed from a real match: 40 anytime scorer, 898 2+, 899 3+), then by name.
const MARKET_KIND_BY_ID = { 40: 'anytime_scorer', 898: 'scorer_2plus', 899: 'hattrick', 39: 'last_scorer' };
function kindOf(marketId, marketName = '', variant = '') {
  const id = Number(marketId);
  // A team's Nth scorer (50804/50805 "{$competitor1} {!goalnr} marcador") or any other market by goal number
  // is not the match's first / anytime scorer: none of our graders decides it (the operator settles it).
  if (id === 50804 || id === 50805) return null;
  if (id !== 38 && specifiersOf(variant).goalnr !== undefined) return null;
  // Market 38 is the Nth goalscorer (variant goalnr): only the FIRST goalscorer is one we settle.
  if (id === 38) return specifiersOf(variant).goalnr === '1' ? 'first_scorer' : null;
  const byId = MARKET_KIND_BY_ID[id];
  if (byId) return byId;
  const n = String(marketName).toLowerCase();
  if (/\bexpuls|sent.?off|cart[aã]o vermelho|red card/.test(n)) return 'to_be_sent_off';
  if (/advertido|amarelo|booked|carded|cart[aã]o|booking/.test(n)) return 'to_be_carded';
  if (/assist[êe]ncia|\bassist/.test(n)) return 'anytime_assist';
  if (/[uú]ltimo marcador|last goalscorer/.test(n)) return 'last_scorer';
  if (/primeiro marcador|1.?\s*marcador|first goalscorer/.test(n)) return 'first_scorer';
  if (/3\s*\+|hat.?trick|tr[êe]s ou mais/.test(n)) return 'hattrick';
  if (/2\s*\+|dois ou mais|marcar 2/.test(n)) return 'scorer_2plus';
  if (/marcador em qualquer|qualquer altura|a qualquer momento|anytime|a marcar\b|to score/.test(n)) return 'anytime_scorer';
  return null; // a player market we do not settle (yet)
}

// Fill the BETBY name template markers ({$competitor1}, {total}, {hcp}…) with plain text; drop the rest.
// {!setnr} is an ordinal ("1.º"), {+hcp} a signed line ("+1.5"), {-hcp} the same line from the other side.
function fillTemplate(template, values) {
  return String(template || '').replace(/\{[^}]+\}/g, (tok) => {
    const raw = tok.slice(1, -1).trim();
    const mark = /^[!%$+-]/.test(raw) ? raw[0] : '';
    const key = (mark ? raw.slice(1) : raw).toLowerCase();
    if (key === 'competitor1') return values.competitor1 || '';
    if (key === 'competitor2') return values.competitor2 || '';
    const v = values[key];
    if (v == null) return '';
    const n = Number(v);
    if (mark === '!' && Number.isFinite(n)) return `${n}.º`;
    if ((mark === '+' || mark === '-') && Number.isFinite(n)) { const x = mark === '-' ? -n : n; return `${x > 0 ? '+' : ''}${x}`; }
    return String(v);
  }).replace(/\s+/g, ' ').trim();
}

// The name template of a market: the per-event description's, unless the catalog's own template uses a
// specifier of this variant ({!goalnr}, {total}…) the description has already filled in for another line.
function nameTemplate(descEntry, entry, variant) {
  const own = String(entry?.name || ''); const desc = String(descEntry?.name || '');
  if (!desc) return own;
  const keys = Object.keys(specifiersOf(variant));
  const used = (t) => new Set((t.match(/\{[^}]+\}/g) || []).map((tok) => tok.slice(1, -1).replace(/^[!%$+-]/, '').trim().toLowerCase()).filter((k) => keys.includes(k)));
  const mine = used(own); const theirs = used(desc);
  return [...mine].some((k) => !theirs.has(k)) ? own : desc;
}

// Market names the catalog leaves half in English (cricket): "innings 1.º - Pakistan total" →
// "1.ª entrada - total de corridas de Pakistan".
function ptMarketName(name) {
  return String(name || '')
    .replace(/\binnings (\d+)\.º/gi, '$1.ª entrada')
    .replace(/^(\d+\.ª entrada) - (.+) total$/i, '$1 - total de corridas de $2')
    .replace(/^(\d+\.ª entrada) total$/i, '$1 - total de corridas');
}

// The specifiers of a feed variant ("total=2.5|hcp=-1") as a map.
function specifiersOf(variant) {
  const out = {};
  for (const part of String(variant || '').split('|')) { const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim(); }
  return out;
}

// The feed deltas carry only the top markets (1x2, totals). The full market list of an event — scorer,
// cards, player props — comes from a per-event endpoint. BETBY's exact path varies, so we try the
// candidates the sister project discovered, in order, and keep the first that returns markets.
const EVENT_CANDIDATES = [
  '{base}/api/v4/{feed}/brand/{brand}/event/{locale}/{id}',
  '{base}/api/v4/{feed}/brand/{brand}/{locale}/event/{id}',
  '{base}/api/v4/{feed}/brand/{brand}/{locale}/events/{id}',
  '{base}/api/v4/{feed}/brand/{brand}/{locale}/match/{id}',
  '{base}/api/v4/event/brand/{brand}/{locale}/{id}',
  '{base}/api/v3/{feed}/brand/{brand}/{locale}/event/{id}',
  '{base}/api/v2/{feed}/brand/{brand}/{locale}/event/{id}',
  '{base}/api/v1/events/brand/{brand}/event/{id}/{locale}',
];

// Find the markets object anywhere in a per-event response (shape varies): the sister project's extractMarkets.
function extractMarkets(payload, eventId) {
  const seen = new Set();
  const preferred = ['markets', String(eventId), 'events', 'event', 'response', 'result', 'payload', 'data', 'body'];
  const visit = (value, depth = 0) => {
    if (!value || typeof value !== 'object' || depth > 8 || seen.has(value)) return null;
    seen.add(value);
    if (Array.isArray(value)) { for (const item of value) { const f = visit(item, depth + 1); if (f) return f; } return null; }
    if (value.markets && typeof value.markets === 'object' && !Array.isArray(value.markets)) return value.markets;
    for (const key of preferred) { if (key !== 'markets' && key in value) { const f = visit(value[key], depth + 1); if (f) return f; } }
    for (const [key, child] of Object.entries(value)) { if (!preferred.includes(key) && key !== 'markets') { const f = visit(child, depth + 1); if (f) return f; } }
    return null;
  };
  return visit(payload);
}

export function createBetby(cfg = {}, { fetchImpl = globalThis.fetch, log = () => {} } = {}) {
  const baseUrl = String(cfg.baseUrl || 'https://demoapi.betby.com').replace(/\/+$/, '');
  const brandId = cfg.brandId || '';
  const locale = cfg.locale || 'en-gb';
  const marketLocale = cfg.marketLocale || 'pt';
  const timeoutMs = Math.max(1000, Number(cfg.timeoutMs || 12000));
  const on = Boolean(cfg.collect && brandId);

  const paths = {
    live: `/api/v4/live/brand/${brandId}/${locale}/0`,
    prematch: `/api/v4/prematch/brand/${brandId}/${locale}/0`,
  };
  const stores = { live: new Map(), prematch: new Map() };
  const feeds = { live: {}, prematch: {} };
  const dict = { sports: {}, categories: {}, tournaments: {} }; // names from the feed payloads
  const sportName = (id) => dict.sports[String(id)]?.name || null;
  const mergeDict = (payload) => { for (const k of ['sports', 'categories', 'tournaments']) if (payload?.[k] && typeof payload[k] === 'object') Object.assign(dict[k], payload[k]); };
  let catalog = null; // { at, markets: Map(marketId -> { name, kind, outcomes: Map(outcomeId -> name) }) }
  let catalogRaw = null; // first slice of the raw catalog, for the diagnostic
  let lastError = null;
  let lastRunAt = null;
  let lastOkAt = null;
  let running = false;

  async function requestJson(feed, url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, { headers: { accept: 'application/json', 'user-agent': 'BET62-collector/1.0' }, signal: controller.signal });
      const text = await res.text();
      const blockReason = res.headers.get('bb-rsn');
      if (feed) feeds[feed] = { ...feeds[feed], url, httpStatus: res.status, blockReason, bodyPreview: text.slice(0, 200), checkedAt: new Date().toISOString() };
      if (!res.ok) throw new Error(`HTTP ${res.status}${blockReason ? ` (bb-rsn: ${blockReason})` : ''}`);
      try { return JSON.parse(text); } catch { throw new Error('resposta não é JSON'); }
    } finally { clearTimeout(timer); }
  }

  // Merge one feed payload's deltas into the per-event store.
  function applyDeltas(store, payload) {
    const events = payload && typeof payload === 'object' ? payload.events : null;
    if (!events || typeof events !== 'object' || Array.isArray(events)) return 0;
    let applied = 0;
    for (const [id, delta] of Object.entries(events)) {
      applied += 1;
      if (delta === null) { store.delete(id); continue; }
      if (!delta || typeof delta !== 'object') continue;
      const cur = store.get(id) ?? { id, markets: {} };
      if (delta.state) cur.state = { ...cur.state, ...delta.state };
      if (delta.score) cur.score = { ...cur.score, ...delta.score };
      if (delta.markets && typeof delta.markets === 'object') {
        for (const [marketId, variants] of Object.entries(delta.markets)) {
          if (variants === null) { delete cur.markets[marketId]; continue; }
          const merged = { ...cur.markets[marketId] };
          for (const [variant, outcomes] of Object.entries(variants)) {
            if (outcomes === null) delete merged[variant]; else merged[variant] = outcomes;
          }
          cur.markets[marketId] = merged;
        }
      }
      for (const [k, v] of Object.entries(delta)) if (!['state', 'score', 'markets'].includes(k)) cur[k] = v;
      cur.updatedAt = Date.now();
      store.set(id, cur);
    }
    return applied;
  }

  const versionsOf = (index) => {
    if (!index || typeof index !== 'object') return [];
    const list = [...(Array.isArray(index.top_events_versions) ? index.top_events_versions : []),
      ...(Array.isArray(index.rest_events_versions) ? index.rest_events_versions : [])];
    // Oldest first: the pages are applied in this order (a later one changes an earlier one).
    return [...new Set(list.map(String).filter((v) => /^\d+$/.test(v)))].sort((x, y) => (BigInt(x) < BigInt(y) ? -1 : BigInt(x) > BigInt(y) ? 1 : 0));
  };

  // BETBY's feed comes as SNAPSHOTS (as the BET62APOSTASESPORTIVAS reader found): the index lists a few
  // versions (top / rest) and each one is the complete picture of its games; every ~30 s new versions
  // come and the old ones leave. So the board is REBUILT from the current versions, never merged into
  // the previous one: a market or a line that is not there any more (suspended in a dangerous moment,
  // gone after a goal — "over 4.5" at 4-2) disappears instead of staying with its old odd, and a game
  // that is not there leaves. A market whose content did not change keeps its object (the importer
  // works a market out again only when its object changes) and a game's updatedAt moves only on a change.
  const applied = { live: new Set(), prematch: new Set() };
  const readAt = { live: 0, prematch: 0 };
  const READ_EVERY = { live: 0, prematch: 60_000 }; // the pre-match picture is big: once a minute
  function rebuild(store, payloads, now = Date.now()) {
    // The pages are applied in order (oldest version first) and JOINED: a game in two pages keeps what the
    // first gave unless the second changes it — a page with only the game's clock (state) never wipes its
    // markets — and a null removes (a game, a market, a line). Then each game is compared with what we had.
    const merged = new Map();
    for (const payload of payloads) {
      const events = payload?.events;
      if (!events || typeof events !== 'object' || Array.isArray(events)) continue;
      for (const [id, raw] of Object.entries(events)) {
        if (raw === null) { merged.delete(id); continue; }
        if (!raw || typeof raw !== 'object') continue;
        const cur = merged.get(id) || { markets: {} };
        for (const [m, variants] of Object.entries(raw.markets || {})) {
          if (variants === null) { delete cur.markets[m]; continue; }
          if (!variants || typeof variants !== 'object') continue;
          const mk = { ...(cur.markets[m] || {}) };
          for (const [v, outcomes] of Object.entries(variants)) {
            if (outcomes === null) delete mk[v];
            else if (outcomes && typeof outcomes === 'object') mk[v] = outcomes;
          }
          if (Object.keys(mk).length) cur.markets[m] = mk; else delete cur.markets[m];
        }
        for (const k of Object.keys(raw)) if (k !== 'markets' && raw[k] != null) cur[k] = raw[k];
        merged.set(id, cur);
      }
    }
    const next = new Map();
    for (const [id, raw] of merged) {
      const old = store.get(id);
      const markets = {};
      let changed = !old;
      for (const [m, clean] of Object.entries(raw.markets)) {
        const prev = old?.markets?.[m];
        if (prev && JSON.stringify(prev) === JSON.stringify(clean)) markets[m] = prev; else { markets[m] = clean; changed = true; }
      }
      if (old && Object.keys(old.markets || {}).some((m) => !(m in markets))) changed = true;
      const ev = { ...(old || {}), id, markets };
      for (const k of Object.keys(raw)) if (k !== 'markets') ev[k] = raw[k];
      if (!raw.desc && old?.desc) ev.desc = old.desc;
      if (!raw.state && old?.state) ev.state = old.state;
      if (!raw.score && old?.score) ev.score = old.score;
      const sc = (x) => `${x?.home_score ?? ''}-${x?.away_score ?? ''}`;
      if (old && sc(old.score) !== sc(ev.score)) { ev.scoreChangedAt = now; changed = true; }
      // A new phase (half time, extra time, penalties, a new set / quarter…): BETBY opens other markets.
      if (old?.state && ev.state && old.state.match_status !== ev.state.match_status) ev.phaseChangedAt = now;
      if (old && (JSON.stringify(old.state) !== JSON.stringify(ev.state) || JSON.stringify(old.score) !== JSON.stringify(ev.score))) changed = true;
      ev.updatedAt = changed ? now : old.updatedAt;
      next.set(id, ev);
    }
    // In place (the importer holds this Map): games gone leave, the rest take their new picture.
    for (const id of [...store.keys()]) if (!next.has(id)) store.delete(id);
    for (const [id, ev] of next) store.set(id, ev);
  }

  async function fetchFeed(feed) {
    if (Date.now() - readAt[feed] < READ_EVERY[feed]) return;
    const indexUrl = baseUrl + paths[feed];
    const index = await requestJson(feed, indexUrl);
    const store = stores[feed];
    mergeDict(index);
    const base = indexUrl.slice(0, indexUrl.lastIndexOf('/'));
    const versions = versionsOf(index);
    readAt[feed] = Date.now();
    // The same versions as last time: nothing changed.
    const same = versions.length === applied[feed].size && versions.every((v) => applied[feed].has(v));
    if (!same) {
      const pages = new Array(versions.length).fill(null);
      let i = 0;
      await Promise.all(Array.from({ length: Math.min(6, versions.length) }, async () => {
        while (i < versions.length) { const k = i++; pages[k] = await requestJson(feed, `${base}/${versions[k]}`).catch(() => null); }
      }));
      // Only a complete set of pages makes the new picture (a missing one would drop its games).
      if (pages.every(Boolean)) {
        for (const p of pages) mergeDict(p);
        await new Promise((r) => setImmediate(r));
        rebuild(store, pages);
        applied[feed] = new Set(versions);
      } else throw new Error('algumas versões falharam');
    }
    feeds[feed] = { ...feeds[feed], ok: true, error: null, events: store.size, indexKeys: Object.keys(index || {}).slice(0, 12), versions: versions.length };
  }

  // The brand's market descriptions catalog, served whole in one request and keyed by market id:
  //   { marketId: { id, name, market_type, variants: { variant: [{ outcomes: [{ id, name }] }] }, ... } }
  // name / outcome name carry markers ({$competitor1}, {total}…); market_type tells a player market.
  // (Confirmed against the sister project's lib/betby.ts.) Kept as-is for name lookup at settlement.
  async function fetchCatalog() {
    const url = `${baseUrl}/api/v3/descriptions/brand/${brandId}/markets/${marketLocale}`;
    const raw = await requestJson('', url);
    catalogRaw = JSON.stringify(raw).slice(0, 1200);
    const markets = new Map();
    const entries = Array.isArray(raw) ? raw.map((m) => [m?.id, m]) : raw && typeof raw === 'object' ? Object.entries(raw.markets || raw.data || raw) : [];
    for (const [id, m] of entries) {
      if (!m || typeof m !== 'object' || id == null) continue;
      markets.set(String(id), { id: String(id), name: m.name || null, market_type: m.market_type || m.marketType || m.type || null, variants: m.variants || null });
    }
    catalog = { at: Date.now(), markets };
    return markets.size;
  }

  // The catalog outcome names for a market+variant (the sister project's catalogOutcomes): the exact
  // variant, else the market's only variant group. Works on both the static catalog entry and a
  // per-event description entry (same shape). Returns [{ id, name }] or null.
  function catalogOutcomes(entry, variant) {
    const vs = entry?.variants;
    if (!vs || typeof vs !== 'object') return null;
    const group = vs[variant] ?? vs[`variant=${variant}`] ?? Object.values(vs)[0];
    return Array.isArray(group) ? group[0]?.outcomes || null : null;
  }

  // Per-event descriptions: the REAL player names for a match (the static catalog has only generic
  // market names; players differ per game). Shape: { markets: { marketId: { name, variants } } }.
  // Cached per event (players barely change during a match).
  const eventDescs = new Map(); // eventId -> { at, markets: Map(marketId -> entry) }
  async function fetchEventDescriptions(eventId) {
    const hit = eventDescs.get(eventId);
    if (hit && Date.now() - hit.at < (hit.markets.size ? 60 : 10) * 60_000) return hit;
    const url = `${baseUrl}/api/v3/descriptions/brand/${brandId}/event/${encodeURIComponent(eventId)}/${marketLocale}`;
    const raw = await requestJson('', url).catch(() => null);
    const markets = new Map();
    const src = raw?.markets && typeof raw.markets === 'object' ? raw.markets : null;
    if (src) for (const [mid, m] of Object.entries(src)) if (m && typeof m === 'object') markets.set(String(mid), m);
    const entry = { at: Date.now(), markets };
    eventDescs.set(eventId, entry);
    return entry;
  }

  // The full markets of one event (scorer, cards, player props) from the per-event endpoint. The working
  // URL template is discovered and kept. The {feed} segment of the per-event endpoint is often ignored
  // (the event id is enough), so each template is tried with BOTH the event's feed and the other — a live
  // game whose live path has no full markets still gets them from the prematch path.
  let eventTpl = null;
  let tplMisses = 0; let tplMissAt = 0;
  const eventMarketsCache = new Map(); // eventId -> { at, markets }
  async function fetchEventMarkets(feed, eventId) {
    const hit = eventMarketsCache.get(eventId);
    if (hit && Date.now() - hit.at < 30_000) return hit.markets;
    const feeds = feed === 'live' ? ['live', 'prematch'] : ['prematch', 'live'];
    const fill = (t, f) => t.replace('{base}', baseUrl).replace('{feed}', f).replace('{brand}', brandId).replace('{locale}', locale).replace('{id}', eventId);
    let why = null;
    const tryOne = async (t, f) => {
      const raw = await requestJson('', fill(t, f)).catch((e) => { why = e.message; return null; });
      const m = raw ? extractMarkets(raw, eventId) : null;
      if (raw && !(m && Object.keys(m).length)) why = 'respondeu sem mercados';
      return m && Object.keys(m).length ? m : null;
    };
    let markets = null;
    if (eventTpl) for (const f of feeds) { markets = await tryOne(eventTpl, f); if (markets) break; }

    // Discovering the path costs up to 16 requests: after three misses in a row, wait 10 minutes.
    if (!markets && !eventTpl && !(tplMisses >= 3 && Date.now() - tplMissAt < 10 * 60_000)) {
      outer: for (const t of EVENT_CANDIDATES) for (const f of feeds) { const m = await tryOne(t, f); if (m) { eventTpl = t; markets = m; break outer; } }
      if (markets) tplMisses = 0; else { tplMisses += 1; tplMissAt = Date.now(); }
    }
    if (markets) { eventMarketsCache.set(eventId, { at: Date.now(), markets }); eventFetch.ok += 1; eventFetch.streak = 0; eventFetch.lastOkAt = new Date().toISOString(); }
    else if (why) { eventFetch.fail += 1; eventFetch.streak += 1; eventFetch.lastError = why; eventFetch.lastErrorAt = new Date().toISOString(); }
    else eventFetch.skipped += 1; // no request made (the path is being looked for again later)
    return markets;
  }
  // How the per-game markets requests are going (admin): answered, failed, the last error (HTTP status,
  // BETBY's bb-rsn block reason) and the failures in a row.
  const eventFetch = { ok: 0, fail: 0, skipped: 0, streak: 0, lastError: null, lastErrorAt: null, lastOkAt: null };

  // The team names of a feed event, from its desc.competitors (the feed DOES carry them in desc).
  function teamsOf(ev) {
    const c = ev?.desc?.competitors;
    if (!Array.isArray(c) || c.length < 2) return { home: null, away: null };
    return { home: c[0]?.name || null, away: c[1]?.name || null };
  }

  /**
   * The player markets of one feed event, named from the catalog: for every market whose catalog
   * market_type is a PlayerProps type, each outcome with its player name and current odd. Shape:
   *   [{ marketId, marketType, marketName, variant, outcomes: [{ id, name, odd, blocked }] }]
   * Empty when the catalog is not loaded or the event has no player markets.
   */
  function eventPlayerMarkets(ev, marketsOverride = null) {
    if (!ev || !catalog?.markets) return [];
    const teams = teamsOf(ev);
    const tmpl = (variant) => ({ ...specifiersOf(variant), competitor1: teams.home || '', competitor2: teams.away || '' });
    const perEvent = eventDescs.get(ev.id)?.markets || null; // real player names, when fetched
    const markets = marketsOverride || ev.markets || {};
    const out = [];
    for (const [marketId, variants] of Object.entries(markets)) {
      const entry = catalog.markets.get(String(marketId)) || catalog.markets.get(String(Number(marketId)));
      if (!entry || !isPlayerType(entry.market_type)) continue;
      const descEntry = perEvent?.get(String(marketId)) || perEvent?.get(String(Number(marketId))) || null;
      for (const [variant, outcomes] of Object.entries(variants || {})) {
        if (!outcomes || typeof outcomes !== 'object') continue;
        // Player names from the per-event descriptions first, generic catalog names as fallback.
        const names = catalogOutcomes(descEntry, variant) || catalogOutcomes(entry, variant);
        const list = [];
        for (const [outcomeId, cell] of Object.entries(outcomes)) {
          const named = names?.find((x) => String(x.id) === String(outcomeId))?.name;
          list.push({ id: String(outcomeId), name: named ? fillTemplate(named, tmpl(variant)) : null, odd: cell?.k != null ? Number(cell.k) : null, blocked: cell?.b === 1 });
        }
        const marketName = fillTemplate(nameTemplate(descEntry, entry, variant), tmpl(variant)) || `Mercado ${marketId}`;
        if (list.length) out.push({ marketId: String(marketId), marketType: entry.market_type, marketName, variant, kind: kindOf(marketId, marketName, variant), outcomes: list });
      }
    }
    return out;
  }

  /**
   * The player markets of a football match, with real player names, ready to offer and to settle. Fetches
   * the full per-event markets (scorer/cards are not in the feed) and the per-event descriptions (names),
   * then names and maps them to our grader kinds. Only markets we can settle (a known kind) are returned.
   */
  async function footballPlayerMarkets(ev) {
    if (!on || !ev?.id) return [];
    const feed = stores.live.has(ev.id) ? 'live' : 'prematch';
    const [full] = await Promise.all([fetchEventMarkets(feed, ev.id).catch(() => null), fetchEventDescriptions(ev.id).catch(() => null)]);
    return eventPlayerMarkets(ev, full || ev.markets).filter((m) => m.kind);
  }

  /**
   * The BETBY event that is our game, or null. Same evaluation as the mini-field engine: both team names
   * scored in either orientation (the stronger orientation wins), a soft sport gate, and kick-off within
   * 12 h. `our` = { sport, home, away, start }. Returns { event, feed, score, swapped } for the best match.
   */
  function matchEvent(our) {
    if (!on || !our?.home || !our?.away) return null;
    // The team names to match the BETBY event against: our WinHouse names, plus any alternatives (the GOAL
    // API names of the same game). WinHouse and BETBY name teams differently; the GOAL API names align with
    // WinHouse and are a second key, so a game BETBY names its own way still links through GOAL.
    const pairs = [{ home: our.home, away: our.away }, ...(Array.isArray(our.altNames) ? our.altNames : [])]
      .filter((p) => p && p.home && p.away);
    const ourStart = our.start ? Date.parse(our.start) : NaN;
    let best = null;
    for (const feed of ['live', 'prematch']) {
      for (const be of stores[feed].values()) {
        const beSport = be?.desc?.sport != null ? SPORT_BY_ID[String(be.desc.sport)] : undefined;
        if (beSport && our.sport && beSport !== our.sport) continue; // soft sport gate
        const t = teamsOf(be);
        if (!t.home || !t.away) continue;
        const bbStart = be?.desc?.scheduled ? be.desc.scheduled * 1000 : NaN;
        const gap = Number.isFinite(ourStart) && Number.isFinite(bbStart) ? Math.abs(ourStart - bbStart) : 0;
        if (gap > 12 * 3600_000) continue; // same teams, different fixture
        // Best score across every name pair (our names and the GOAL API names), either orientation.
        for (const p of pairs) {
          const sh = scoreTeams(p.home, t.home), sa = scoreTeams(p.away, t.away);
          const xh = scoreTeams(p.home, t.away), xa = scoreTeams(p.away, t.home);
          const straightMin = Math.min(sh, sa), swapMin = Math.min(xh, xa);
          const swapped = swapMin > straightMin;
          const minSide = swapped ? swapMin : straightMin;
          const avg = swapped ? (xh + xa) / 2 : (sh + sa) / 2;
          if (minSide < PAIR_MIN || avg < PAIR_GOOD) continue;
          if (!best || avg > best.score + 1e-6 || (Math.abs(avg - best.score) <= 1e-6 && gap < best.gap)) best = { event: be, feed, score: avg, swapped, gap };
        }
      }
    }
    return best;
  }

  /**
   * One market of a feed event with its names (catalog, and the per-event descriptions for players):
   * { name, type, player, kind, outcome(id) → name | null }, or null when the catalog does not know it.
   */
  function namedMarket(ev, marketId, variant) {
    const descEntry = eventDescs.get(ev.id)?.markets?.get(String(marketId)) || null;
    const entry = catalog?.markets?.get(String(marketId)) || catalog?.markets?.get(String(Number(marketId))) || descEntry;
    if (!entry) return null;
    const teams = teamsOf(ev);
    const spec = specifiersOf(variant);
    const vals = { ...spec, competitor1: teams.home || '', competitor2: teams.away || '' };
    // The outcome names: the variant's own group first ("variant=sr:correct_score:bestof:3" is looked up
    // by its whole key, by the variant alone and "variant=…"), then every other group of the market.
    const outcomesOf = (e) => {
      const vs = e?.variants;
      if (!vs || typeof vs !== 'object') return [];
      const own = [variant, spec.variant, spec.variant && `variant=${spec.variant}`].filter(Boolean).map((k) => vs[k]).find(Array.isArray);
      return [own, ...Object.values(vs)].filter(Array.isArray).flatMap((g) => g.flatMap((x) => (Array.isArray(x?.outcomes) ? x.outcomes : [])));
    };
    const names = [...outcomesOf(descEntry), ...outcomesOf(entry)];
    const name = ptMarketName(fillTemplate(nameTemplate(descEntry, entry, variant), vals));
    const player = isPlayerType(entry.market_type);
    return {
      name, template: nameTemplate(descEntry, entry, variant), type: entry.market_type || null, player, kind: player ? kindOf(marketId, name, variant) : null,
      outcome: (oid) => {
        const n = names.find((x) => String(x?.id) === String(oid))?.name;
        if (n) return fillTemplate(n, vals);
        // A competition winner's outcome is a competitor ("sr:competitor:1234"): its name from the event's list.
        const cm = /^sr:(?:competitor|player|team):(\d+)$/i.exec(String(oid));
        if (cm && Array.isArray(ev?.desc?.competitors)) {
          const c = ev.desc.competitors.find((x) => String(x?.id) === String(oid) || String(x?.id) === cm[1]);
          if (c?.name) return String(c.name);
        }
        // Unnamed range / score outcomes carry their value in the id ("sr:exact_games:6", "sr:correct_score:6:4").
        const m = /^sr:[a-z_]+:(.+)$/i.exec(String(oid));
        return m ? m[1].replace(/_/g, ' ') : null;
      },
    };
  }

  // The side feed: per game, the widgets BETBY shows beside it — among them the positional provider
  // (Statscore / Oddin / Betgenius) and its own event id, which open the live mini-field (minicampo).
  // Cursor 0 gives the current version; each answer gives the next one. Read on its own timer so a slow
  // answer never holds the markets back.
  const widgets = new Map(); // BETBY event id → [widget]
  let sideVersion = null; let sideAt = 0; let sideBusy = false; let sideError = null;
  const sideUrl = (cursor) => `${baseUrl}/api/v1/side/brand/${brandId}/${cursor}`;
  function applySide(payload) {
    const items = payload?.items;
    if (!Array.isArray(items)) return;
    for (const item of items) {
      if (!Array.isArray(item) || item.length !== 2) continue;
      const key = item[0];
      if (!Array.isArray(key) || key.length !== 2 || key[1] !== 'widget') continue;
      const id = String(key[0]);
      if (item[1] == null) widgets.delete(id); else if (Array.isArray(item[1])) widgets.set(id, item[1]);
    }
  }
  async function refreshSide() {
    if (!on || sideBusy || Date.now() - sideAt < 20_000) return;
    sideBusy = true;
    try {
      if (sideVersion == null) {
        const index = await requestJson('', sideUrl(0));
        applySide(index);
        if (index?.version != null) sideVersion = String(index.version);
      }
      if (sideVersion != null) {
        const side = await requestJson('', sideUrl(sideVersion));
        applySide(side);
        if (side?.version != null) sideVersion = String(side.version);
      }
      sideError = null;
    } catch (e) { sideVersion = null; sideError = e.message; } finally { sideAt = Date.now(); sideBusy = false; }
  }
  // The widget that opens the mini-field: a known positional provider with its own event id (Statscore
  // and Betgenius use numbers, Oddin "od:match:123").
  const trackerWidget = (list) => (Array.isArray(list)
    ? list.find((x) => x && TRACKER_PROVIDERS.has(String(x.id).toLowerCase()) && x.event_id != null && /^[\w:.-]{3,60}$/.test(String(x.event_id))) || null
    : null);
  // A widget sent as a ready page (Betgenius' cricket scoreboard: { id, type, url }): embedded as it is,
  // but only an https page of the providers' own sites (the feed is not ours to trust blindly).
  const WIDGET_HOSTS = /(^|\.)(betgenius\.com|oddin\.gg|statscore\.com|invisiblesport\.com|betby\.com)$/i;
  const pageWidget = (list) => {
    if (!Array.isArray(list)) return null;
    const ok = (x) => { try { const u = new URL(String(x?.url || '')); return u.protocol === 'https:' && WIDGET_HOSTS.test(u.hostname); } catch { return false; } };
    // A scoreboard / tracker first; a statistics page only when there is nothing else.
    return list.find((x) => ok(x) && !/statistic/i.test(String(x.type || ''))) || list.find(ok) || null;
  };
  /** The live mini-field (tracker page) of a BETBY game, or null when BETBY has none for it. */
  function trackerFor(eventId) {
    const list = widgets.get(String(eventId));
    const w = trackerWidget(list);
    if (!w) { const pg = pageWidget(list); return pg ? new URL(String(pg.url)).href : null; }
    if (!cfg.tracker) return null;
    const ev = stores.live.get(String(eventId)) || stores.prematch.get(String(eventId));
    const sportId = ev?.desc?.sport;
    if (sportId == null) return null;
    const eid = /^\d+$/.test(String(w.event_id)) ? Number(w.event_id) : String(w.event_id);
    const providers = JSON.stringify({ id: String(w.id).toLowerCase(), sportId: String(sportId), lang: String(cfg.trackerLang || cfg.locale || 'en').toLowerCase(), liveEvent: true, eventId: eid });
    return `${String(cfg.tracker).replace(/\/+$/, '')}/tracker.html?providers=${encodeURIComponent(providers)}`;
  }

  /**
   * Admin: the mini-fields of the live games, per sport — how many games, how many have one, and for the
   * rest what the side feed sends (widget kinds), so a sport without them can be explained.
   */
  function trackerReport() {
    const bySport = {};
    for (const ev of stores.live.values()) {
      if (Number(ev?.state?.status) !== 1 || ev?.desc?.type !== 'match' || ev?.desc?.virtual) continue;
      const name = sportName(ev.desc.sport) || `#${ev.desc.sport}`;
      const r = (bySport[name] ||= { live: 0, withTracker: 0, noWidgets: 0, otherKinds: {}, example: null });
      r.live += 1;
      const list = widgets.get(String(ev.id));
      if (trackerWidget(list) || pageWidget(list)) { r.withTracker += 1; continue; }
      if (!Array.isArray(list) || !list.length) { r.noWidgets += 1; continue; }
      for (const w of list) { const k = `${w?.id ?? '?'}${w?.type ? `/${w.type}` : ''}`; r.otherKinds[k] = (r.otherKinds[k] || 0) + 1; }
      if (!r.example) r.example = JSON.stringify(list).slice(0, 300);
    }
    return { widgets: widgets.size, sideError, sideAt: sideAt ? new Date(sideAt).toISOString() : null, bySport };
  }

  async function poll() {
    if (!on || running) return;
    refreshSide().catch(() => {});
    running = true;
    lastRunAt = new Date().toISOString();
    try {
      if (!catalog || Date.now() - catalog.at > 30 * 60_000) await fetchCatalog().catch((e) => { lastError = `catálogo: ${e.message}`; });
      const errs = [];
      for (const feed of Object.keys(paths)) {
        try { await fetchFeed(feed); } catch (e) { feeds[feed] = { ...feeds[feed], ok: false, error: e.message }; errs.push(`${feed}: ${e.message}`); }
      }
      // Fetch the real player names for live games that have player markets (cached ~10 min each).
      const livePm = [...stores.live.values()].filter((ev) => eventPlayerMarkets(ev).length).slice(0, 30);
      for (const ev of livePm) await fetchEventDescriptions(ev.id).catch(() => {});
      lastError = errs.length ? errs.join(' | ') : null;
      if (!errs.length) lastOkAt = new Date().toISOString();
    } finally { running = false; }
  }

  // Admin diagnostic: is it on, does the server reach BETBY (or 503 bc), store sizes, and raw samples of
  // a feed event's markets and of the descriptions catalog — so the player-market parser can be built.
  async function diagnose() {
    const steps = [{ name: 'Coletor BETBY', ok: on, detail: on ? `ligado · brand ${brandId} · ${baseUrl}` : 'desligado (BETBY_COLLECT=1 + BETBY_BRAND_ID para ligar)' }];
    if (!on) return steps;
    steps.push({ name: 'Último ciclo', ok: Boolean(lastOkAt), detail: `corrido: ${lastRunAt || 'nunca'} · ok: ${lastOkAt || 'nunca'}${lastError ? ` · erro: ${lastError}` : ''}` });
    for (const feed of Object.keys(paths)) {
      const f = feeds[feed];
      const blocked = f?.blockReason ? ` · bb-rsn: ${f.blockReason}` : '';
      steps.push({ name: `Feed ${feed}`, ok: Boolean(f?.ok), detail: f ? `HTTP ${f.httpStatus ?? '?'}${blocked} · ${stores[feed].size} jogos${f.error ? ` · ${f.error}` : ''}` : 'ainda não pedido' });
    }
    // A sample live event's markets (ids), so we see the real market/outcome id structure.
    const sample = [...stores.live.values()].find((e) => Object.keys(e.markets || {}).length) || [...stores.prematch.values()].find((e) => Object.keys(e.markets || {}).length);
    if (sample) {
      const mids = Object.keys(sample.markets).slice(0, 6);
      steps.push({ name: 'Exemplo de mercados (ids)', ok: true, detail: `jogo ${sample.id}: ${mids.length} mercados · ${JSON.stringify(sample.markets[mids[0]]).slice(0, 300)}` });
    }
    steps.push({ name: 'Catálogo de nomes', ok: Boolean(catalog?.markets?.size), detail: catalog ? `${catalog.markets.size} mercados com nome` : 'não carregado' });
    if (catalogRaw) steps.push({ name: 'Catálogo cru (forma)', ok: true, detail: catalogRaw });
    // Probe SEVERAL real football matches (1x2 present, two teams — not outrights). The feed carries only
    // top markets, so fetch each one's full per-event markets and look for scorer / card / player markets.
    // Small leagues often have none; the big leagues do — so scan up to 8 and report which have them.
    {
      const isFoot = (ev) => /soccer|football|futebol/i.test(sportName(ev?.desc?.sport) || '');
      const isMatch = (ev) => ev.markets && ('1' in ev.markets) && Array.isArray(ev?.desc?.competitors) && ev.desc.competitors.length === 2;
      const describe = (mid) => { const e = catalog?.markets?.get(String(mid)) || catalog?.markets?.get(String(Number(mid))); return `${mid}:${e?.name || '?'}${e?.market_type ? `[${e.market_type}]` : ''}`; };
      const looksPlayer = (mid) => { const e = catalog?.markets?.get(String(mid)) || catalog?.markets?.get(String(Number(mid))); return isPlayerType(e?.market_type) || /scorer|goal ?scorer|marcador|golo|card|booking|cart[aã]o|player|jogador|assist/i.test(e?.name || '') || /scorer|player|card|booking|goal/i.test(e?.market_type || ''); };
      const matches = [...stores.live.values(), ...stores.prematch.values()].filter((e) => isFoot(e) && isMatch(e))
        .sort((a, b) => Object.keys(b.markets).length - Object.keys(a.markets).length).slice(0, 8);
      if (!matches.length) {
        steps.push({ name: 'Jogos de futebol (mercados)', ok: false, detail: 'nenhum jogo de futebol real (com 1x2) no feed agora' });
      } else {
        let withPlayers = 0; let maxMarkets = 0; let best = null;
        for (const ev of matches) {
          const feed = stores.live.has(ev.id) ? 'live' : 'prematch';
          const full = await fetchEventMarkets(feed, ev.id).catch(() => null);
          const mids = Object.keys({ ...ev.markets, ...(full || {}) });
          maxMarkets = Math.max(maxMarkets, mids.length);
          const players = mids.filter(looksPlayer);
          if (players.length) { withPlayers += 1; if (!best) best = { ev, mids, players }; }
        }
        steps.push({ name: 'Endpoint de mercados por evento', ok: Boolean(eventTpl), detail: eventTpl ? `funciona: ${eventTpl}` : `nenhum dos ${EVENT_CANDIDATES.length} candidatos respondeu` });
        steps.push({ name: 'Futebol com mercados de jogador (completos)', ok: withPlayers > 0, detail: `${withPlayers} de ${matches.length} jogos sondados têm · até ${maxMarkets} mercados por jogo` });
        if (best) {
          const t = teamsOf(best.ev);
          steps.push({ name: `Exemplo: ${t.home || '?'} - ${t.away || '?'}`, ok: true, detail: best.players.slice(0, 14).map(describe).join(' · ') });
          steps.push({ name: 'Todos os mercados desse jogo', ok: true, detail: best.mids.slice(0, 30).map(describe).join(' · ').slice(0, 900) });
          // Named, settleable player markets of that match (full markets + player names + grader kind).
          const pm = await footballPlayerMarkets(best.ev).catch(() => []);
          const lines = pm.slice(0, 4).map((m) => `${m.marketName} →${m.kind}: ${m.outcomes.filter((o) => o.name).slice(0, 3).map((o) => `${o.name}${o.odd ? ` @${o.odd}` : ''}`).join(', ')}`);
          steps.push({ name: 'Mercados liquidáveis (com nomes)', ok: pm.length > 0, detail: lines.join(' · ') || 'nenhum mapeado ainda' });
        } else {
          const ex = matches[0]; const feed = stores.live.has(ex.id) ? 'live' : 'prematch';
          const full = await fetchEventMarkets(feed, ex.id).catch(() => null);
          const mids = Object.keys({ ...ex.markets, ...(full || {}) });
          steps.push({ name: 'Mercados do maior jogo sondado', ok: true, detail: mids.slice(0, 30).map(describe).join(' · ').slice(0, 900) });
        }
      }
    }
    // Player markets across the live + prematch stores. Player NAMES live in the per-event descriptions
    // (not the static catalog), so fetch those for the first few player-market games before resolving.
    const pmEvents = [];
    for (const store of [stores.live, stores.prematch]) for (const ev of store.values()) if (eventPlayerMarkets(ev).length) pmEvents.push(ev);
    // Count player-market games per sport (named when the dictionary has it) so we see if football is there.
    const bySport = new Map();
    const isFootball = (ev) => /soccer|football|futebol/i.test(sportName(ev?.desc?.sport) || '');
    for (const ev of pmEvents) { const key = sportName(ev?.desc?.sport) || `#${ev?.desc?.sport ?? '?'}`; bySport.set(key, (bySport.get(key) || 0) + 1); }
    steps.push({ name: 'Mercados de jogador por desporto', ok: pmEvents.length > 0, detail: [...bySport].sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n} (${c})`).join(' · ') || 'nenhum' });
    // Prefer football events for the examples (that is what we can settle); fetch their player names.
    const ordered = [...pmEvents].sort((a, b) => Number(isFootball(b)) - Number(isFootball(a)));
    for (const ev of ordered.slice(0, 6)) await fetchEventDescriptions(ev.id).catch(() => {});
    const footballPm = pmEvents.filter(isFootball);
    steps.push({ name: 'Futebol com mercados de jogador', ok: footballPm.length > 0, detail: footballPm.length ? `${footballPm.length} jogos de futebol` : 'nenhum jogo de futebol com mercados de jogador agora' });
    let named = 0; const examples = [];
    for (const ev of ordered) {
      const withName = eventPlayerMarkets(ev).find((m) => m.outcomes.some((o) => o.name));
      if (!withName) continue;
      named += 1;
      if (examples.length < 3) { const t = teamsOf(ev); examples.push({ t, sport: sportName(ev?.desc?.sport) || ev?.desc?.sport || '?', m: withName }); }
    }
    steps.push({ name: 'Nomes resolvidos', ok: named > 0, detail: `${named} de ${pmEvents.length} jogos (nos buscados)` });
    for (const ex of examples) {
      const sel = ex.m.outcomes.slice(0, 4).map((o) => `${o.name || `#${o.id}`}${o.odd ? ` @${o.odd}` : ''}`).join(' · ');
      steps.push({ name: `Exemplo (${ex.sport}): ${ex.t.home || '?'} - ${ex.t.away || '?'}`, ok: true, detail: `${ex.m.marketName} [${ex.m.marketType}]: ${sel}` });
    }
    return steps;
  }

  const status = () => ({ on, lastRunAt, lastOkAt, lastError, live: stores.live.size, prematch: stores.prematch.size, markets: catalog?.markets?.size || 0,
    trackers: widgets.size, sideError, eventPath: eventTpl, eventFetch: { ...eventFetch } });

  // Admin route discovery: fetch ONE path from the configured BETBY base URL (the demo API by default)
  // and return the raw answer, so the operator can learn which routes exist and the shape of their data
  // (to evaluate what we can build). The host is ALWAYS the configured BETBY base — the admin value is a
  // PATH only, never another host (no SSRF). {brand}/{locale} are filled in for convenience. Diagnostic
  // only; nothing here is served to players, and serving licensed data live still needs a proper licence.
  const KNOWN_PATHS = {
    'Índice live': `/api/v4/live/brand/${brandId}/${locale}/0`,
    'Índice prematch': `/api/v4/prematch/brand/${brandId}/${locale}/0`,
    'Catálogo de mercados': `/api/v3/descriptions/brand/${brandId}/markets/${marketLocale}`,
    // The "side" feed maps each game to its tracker widget: { provider (statscore/betgenius/oddin),
    // event_id } — i.e. which positional provider + id BETBY uses for that game's mini-field/XY.
    'Side feed (trackers)': `/api/v1/side/brand/${brandId}/0`,
  };
  /**
   * Games far ahead (admin): how far the pre-match feed we read goes, what its index carries besides the
   * versions, and which candidate routes answer with games — and how many 30 / 120 / 180+ days ahead.
   * Read only; a dozen requests at most, on the admin's click.
   */
  async function futureProbe() {
    const now = Date.now();
    const buckets = () => ({ '0-7': 0, '7-30': 0, '30-120': 0, '120-180': 0, '180+': 0 });
    const put = (b, scheduled) => {
      const d = (Number(scheduled) * 1000 - now) / 86_400_000;
      if (!Number.isFinite(d)) return;
      b[d < 7 ? '0-7' : d < 30 ? '7-30' : d < 120 ? '30-120' : d < 180 ? '120-180' : '180+'] += 1;
    };
    // What we hold now.
    const held = { matches: buckets(), outrights: buckets(), last: null };
    for (const ev of stores.prematch.values()) {
      const s = Number(ev?.desc?.scheduled);
      put(ev?.desc?.type === 'match' ? held.matches : held.outrights, s);
      if (Number.isFinite(s) && (!held.last || s > held.last)) held.last = s;
    }
    held.last = held.last ? new Date(held.last * 1000).toISOString() : null;
    // Any games inside an answer (objects with desc.scheduled), counted by how far ahead.
    const countGames = (json) => {
      const b = buckets(); const far = { match: 0, other: 0 }; let n = 0; let seen = 0;
      const walk = (x, depth) => {
        if (!x || typeof x !== 'object' || depth > 6 || seen > 200_000) return;
        seen += 1;
        // A game: desc.scheduled (v4), or its own scheduled / start time (other shapes), in seconds or ms.
        const when = x.desc && typeof x.desc === 'object' && x.desc.scheduled != null ? x.desc.scheduled : x.scheduled ?? x.start_time ?? x.startTime ?? null;
        const sec = typeof when === 'string' && !/^\d+$/.test(when) ? Date.parse(when) / 1000 : Number(when) > 1e12 ? Number(when) / 1000 : Number(when);
        if (Number.isFinite(sec) && sec > 1e9) {
          n += 1; put(b, sec);
          // Beyond 120 days: real matches or competition winners?
          if ((sec * 1000 - now) / 86_400_000 >= 120) far[x.desc?.type === 'match' || x.type === 'match' ? 'match' : 'other'] += 1;
          return;
        }
        for (const v of Array.isArray(x) ? x : Object.values(x)) walk(v, depth + 1);
      };
      walk(json, 0);
      return n ? { games: n, ahead: b, far120: far } : null;
    };
    const index = await raw(paths.prematch);
    const indexKeys = index?.json && typeof index.json === 'object' ? Object.fromEntries(Object.entries(index.json).slice(0, 20)
      .map(([k, v]) => [k, Array.isArray(v) ? `lista (${v.length})` : v && typeof v === 'object' ? `objeto (${Object.keys(v).length} chaves: ${Object.keys(v).slice(0, 6).join(', ')})` : String(v).slice(0, 60)])) : null;
    const b = brandId; const l = locale;
    const candidates = [
      `/api/v4/prematch/brand/${b}/${l}/0`, `/api/v3/prematch/brand/${b}/${l}/0`, `/api/v2/prematch/brand/${b}/${l}/0`,
      `/api/v4/early/brand/${b}/${l}/0`, `/api/v4/prematch_early/brand/${b}/${l}/0`, `/api/v4/longterm/brand/${b}/${l}/0`,
      `/api/v4/long_term/brand/${b}/${l}/0`, `/api/v4/outright/brand/${b}/${l}/0`, `/api/v4/outrights/brand/${b}/${l}/0`,
      `/api/v4/upcoming/brand/${b}/${l}/0`, `/api/v4/calendar/brand/${b}/${l}/0`, `/api/v4/prematch/brand/${b}/${l}/all`,
    ];
    const routes = [];
    for (const path of candidates) {
      const r = await raw(path);
      routes.push({ path, status: r.status ?? null, error: r.error || null, blockReason: r.blockReason || null, bytes: r.bytes ?? 0,
        keys: r.json && typeof r.json === 'object' && !Array.isArray(r.json) ? Object.keys(r.json).slice(0, 10) : null,
        versions: r.json ? versionsOf(r.json).length : 0, games: r.json ? countGames(r.json) : null });
    }
    // The index's "status" map (103 entries): a few of them as they come, to learn what they are.
    const st = index?.json?.status && typeof index.json.status === 'object' ? Object.entries(index.json.status) : [];
    const statusSample = st.slice(0, 6).map(([k, v]) => `${k} = ${JSON.stringify(v).slice(0, 160)}`);
    // v3 pre-match: its fixtures pages (fixtures_versions), counted by how far ahead.
    const v3 = await raw(`/api/v3/prematch/brand/${b}/${l}/0`);
    const v3info = { status: v3.status ?? null, keys: v3.json ? Object.keys(v3.json) : null, fixtures: null, markets: null, sample: null };
    if (v3.json) {
      const listOf = (k) => (Array.isArray(v3.json[k]) ? v3.json[k].map(String) : []);
      const fx = listOf('fixtures_versions'); const mk = listOf('markets_versions');
      v3info.fixturesVersions = fx.length; v3info.marketsVersions = mk.length;
      const all = buckets(); const far120 = { match: 0, other: 0 }; let games = 0; let firstPage = null;
      for (const v of fx.slice(0, 12)) {
        const page = await raw(`/api/v3/prematch/brand/${b}/${l}/${v}`);
        if (!firstPage && page.json) firstPage = page.json;
        const c = page.json ? countGames(page.json) : null;
        if (c) { games += c.games; for (const [k, n] of Object.entries(c.ahead)) all[k] += n; far120.match += c.far120.match; far120.other += c.far120.other; }
        if (!c && page.json && !v3info.sample) v3info.sample = JSON.stringify(page.json).slice(0, 600);
      }
      v3info.fixtures = { games, ahead: all, far120 };
      if (firstPage && !v3info.sample) v3info.sample = JSON.stringify(firstPage).slice(0, 600);
    }
    // A status entry as a page of the v4 pre-match (by its key and by its value).
    const statusTries = [];
    for (const [k, v] of st.slice(0, 2)) {
      for (const seg of [k, typeof v === 'string' || typeof v === 'number' ? String(v) : null].filter(Boolean)) {
        if (!/^[\w-]{1,40}$/.test(seg)) continue;
        const r = await raw(`/api/v4/prematch/brand/${b}/${l}/${seg}`);
        statusTries.push({ path: `/api/v4/prematch/brand/${b}/${l}/${seg}`, status: r.status ?? null, bytes: r.bytes ?? 0, games: r.json ? countGames(r.json) : null,
          preview: r.json ? JSON.stringify(r.json).slice(0, 300) : (r.bodyPreview || r.error || '').slice(0, 200) });
      }
    }
    return { held, index: { status: index?.status ?? null, keys: indexKeys, statusSample }, v3: v3info, statusTries, routes };
  }

  /**
   * Admin diagnostic: opens one of the BETBY demo websockets (on the configured feed host only) for a few
   * seconds and records what comes — to learn its message format before using it. Optional messages
   * to send once open (e.g. a subscribe). Read only; nothing is applied.
   */
  async function wsProbe({ path = '', send = [], ms = 12_000, WebSocketImpl = globalThis.WebSocket } = {}) {
    let p = String(path || '').trim().replaceAll('{brand}', brandId).replaceAll('{locale}', locale);
    if (!p.startsWith('/')) p = `/${p}`;
    if (p.startsWith('//') || p.includes('..') || p.length > 400 || !/^\/[A-Za-z0-9/_.\-?=&%:@{}]*$/.test(p)) return { error: 'Caminho inválido (só o caminho, /api/…).' };
    if (!WebSocketImpl) return { error: 'WebSocket indisponível neste Node.' };
    const url = `${baseUrl.replace(/^http/, 'ws')}${p}`;
    const frames = []; const types = {};
    let opened = false; let closed = null; let error = null;
    const started = Date.now();
    await new Promise((resolve) => {
      let ws;
      try { ws = new WebSocketImpl(url); } catch (e) { error = String(e?.message || e); return resolve(); }
      const stop = setTimeout(() => { try { ws.close(); } catch { /* gone */ } resolve(); }, Math.min(30_000, Math.max(3_000, ms)));
      ws.onopen = () => {
        opened = true;
        for (const m of (Array.isArray(send) ? send : []).slice(0, 5)) { try { ws.send(String(m).slice(0, 2000)); frames.push({ at: Date.now() - started, dir: 'enviado', text: String(m).slice(0, 300) }); } catch { /* ignore */ } }
      };
      ws.onmessage = async (ev) => {
        let text = typeof ev.data === 'string' ? ev.data : '';
        if (!text && ev.data && typeof ev.data.text === 'function') text = await ev.data.text().catch(() => '');
        if (!text && ev.data) text = `[binário ${ev.data.byteLength ?? ev.data.size ?? '?'} bytes]`;
        // socket.io keep-alive: answer the ping so the server keeps talking.
        if (text === '2') { try { ws.send('3'); } catch { /* ignore */ } }
        let type = text.slice(0, 2);
        try { const j = JSON.parse(text.replace(/^\d+/, '')); type = Array.isArray(j) ? String(j[0]) : String(j?.type ?? j?.event ?? j?.t ?? type); } catch { /* not JSON */ }
        types[type] = (types[type] || 0) + 1;
        if (frames.length < 40) frames.push({ at: Date.now() - started, dir: 'recebido', bytes: text.length, text: text.slice(0, 900) });
      };
      ws.onerror = (e) => { error = String(e?.message || e?.error?.message || 'erro'); };
      ws.onclose = (e) => { closed = { code: e?.code ?? null, reason: String(e?.reason || '').slice(0, 200) }; clearTimeout(stop); resolve(); };
    });
    return { url, opened, closed, error, seconds: Math.round((Date.now() - started) / 1000), types, frames };
  }

  /**
   * Admin: one market of the BETBY catalog by its id — its name, type and outcomes as the catalog gives them,
   * plus how it shows in the live / pre-match feeds right now (games, lines, prices).
   */
  async function marketInfo(marketId) {
    const id = String(marketId || '').replace(/\D/g, '').slice(0, 8);
    if (!id) return { error: 'Indique o número do mercado.' };
    if (!catalog || Date.now() - catalog.at > 30 * 60_000) await fetchCatalog().catch(() => {});
    const entry = catalog?.markets?.get(id) || null;
    const outcomes = [];
    for (const g of Object.values(entry?.variants || {})) for (const x of (Array.isArray(g) ? g : [])) for (const o of (x?.outcomes || [])) if (outcomes.length < 30) outcomes.push(`${o.id} = ${o.name}`);
    const inFeed = { live: 0, prematch: 0, samples: [] };
    for (const feed of ['live', 'prematch']) {
      for (const ev of stores[feed].values()) {
        const m = ev?.markets?.[id];
        if (!m) continue;
        inFeed[feed] += 1;
        if (inFeed.samples.length < 4) inFeed.samples.push({ game: (() => { const t = teamsOf(ev); return t?.home ? `${t.home} - ${t.away}` : ev.id; })(), lines: Object.keys(m).slice(0, 5), sample: JSON.stringify(m).slice(0, 300) });
      }
    }
    return { id, inCatalog: !!entry, name: entry?.name || null, type: entry?.market_type || null, outcomes, inFeed };
  }

  async function raw(path) {
    let p = String(path || '').trim().replaceAll('{brand}', brandId).replaceAll('{locale}', locale).replaceAll('{marketLocale}', marketLocale);
    if (!p.startsWith('/')) p = `/${p}`;
    if (p.startsWith('//') || p.includes('..') || p.length > 400 || !/^\/[A-Za-z0-9/_.\-?=&%:@{}]*$/.test(p)) {
      return { error: 'Caminho inválido: tem de ser um caminho (/api/…) do próprio feed BETBY, não um URL.', base: baseUrl, known: KNOWN_PATHS };
    }
    const url = `${baseUrl}${p}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, { headers: { accept: 'application/json', 'user-agent': 'BET62-collector/1.0' }, signal: controller.signal });
      const text = await res.text();
      const out = { url, base: baseUrl, status: res.status, blockReason: res.headers.get('bb-rsn') || null, contentType: res.headers.get('content-type') || null, bytes: text.length, known: KNOWN_PATHS };
      try { out.json = JSON.parse(text); } catch { out.bodyPreview = text.slice(0, 4000); }
      return out;
    } catch (e) {
      return { url, base: baseUrl, error: String(e?.message || e), known: KNOWN_PATHS };
    } finally { clearTimeout(timer); }
  }

  // The side feed in two steps: cursor 0 returns only an index (its `version`); the real per-game
  // tracker entries (`items`: which positional provider + event id backs each game's mini-field/XY)
  // come from requesting that version as the cursor. Does both and returns the items. Diagnostic only.
  async function sideItems() {
    const index = await raw(`/api/v1/side/brand/${brandId}/0`);
    const version = index?.json?.version;
    if (version == null) return { error: 'Índice do side feed sem versão.', index };
    const data = await raw(`/api/v1/side/brand/${brandId}/${version}`);
    const items = data?.json?.items;
    return { version, url: data?.url, status: data?.status, bytes: data?.bytes,
      count: Array.isArray(items) ? items.length : null, items: items ?? data?.json ?? data?.bodyPreview ?? null };
  }

  /**
   * Admin: a few games exactly as the feed sends them (desc, state, score, the first markets with their
   * catalog names) and the dictionary's first entries — the shape the importer reads, from real data.
   */
  function sample() {
    const pick = (store, sportId, n) => [...store.values()].filter((e) => !sportId || String(e?.desc?.sport) === sportId).slice(0, n);
    const view = (ev) => {
      const mids = Object.keys(ev.markets || {}).slice(0, 6);
      return {
        id: ev.id, desc: ev.desc, state: ev.state, score: ev.score,
        otherKeys: Object.keys(ev).filter((k) => !['id', 'desc', 'state', 'score', 'markets', 'updatedAt'].includes(k)),
        marketCount: Object.keys(ev.markets || {}).length,
        markets: Object.fromEntries(mids.map((m) => {
          const entry = catalog?.markets?.get(String(m));
          const variants = ev.markets[m] || {};
          const v1 = Object.keys(variants)[0];
          return [m, { name: entry?.name || null, type: entry?.market_type || null, variants: Object.keys(variants).slice(0, 4), first: v1 ? { [v1]: variants[v1] } : null,
            outcomeNames: v1 ? (catalogOutcomes(entry, v1) || []).slice(0, 6) : null }];
        })),
      };
    };
    const first = (o, n = 3) => Object.fromEntries(Object.entries(o || {}).slice(0, n));
    return {
      on, live: stores.live.size, prematch: stores.prematch.size, catalog: catalog?.markets?.size || 0,
      dict: { sports: first(dict.sports, 40), categories: first(dict.categories), tournaments: first(dict.tournaments) },
      liveFootball: pick(stores.live, '1', 2).map(view), liveBasketball: pick(stores.live, '2', 1).map(view), liveTennis: pick(stores.live, '5', 1).map(view),
      prematchFootball: pick(stores.prematch, '1', 2).map(view),
    };
  }

  return { on, poll, diagnose, sample, status, raw, futureProbe, wsProbe, marketInfo, sideItems, stores, dict, namedMarket, trackerFor, trackerReport, refreshSide, eventPlayerMarkets, footballPlayerMarkets, matchEvent, teamsOf, fetchEventDescriptions, fetchEventMarkets, _internal: { kindOf, nameTemplate, ptMarketName, applyDeltas, rebuild, versionsOf, fillTemplate, isPlayerType, catalogOutcomes, setCatalog: (c) => { catalog = c; }, setEventDesc: (id, markets) => eventDescs.set(id, { at: Date.now(), markets }), applySide } };
}
