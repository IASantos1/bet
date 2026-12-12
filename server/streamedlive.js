// Read-only Streamed.pk diagnostic. It never imports or changes bookmaker events.
const BASE = 'https://streamed.pk/api';
const SPORT = {
  futebol: 'football', football: 'football',
  basquetebol: 'basketball', basketball: 'basketball',
  tenis: 'tennis', tennis: 'tennis',
  criquete: 'cricket', cricket: 'cricket',
  baseball: 'baseball', beisebol: 'baseball',
  hockey: 'hockey', hoquei: 'hockey',
  rugby: 'rugby', golf: 'golf', mma: 'mma', boxing: 'boxing',
  boxe: 'boxing', volleyball: 'volleyball', voleibol: 'volleyball',
  handball: 'handball', andebol: 'handball', motorsport: 'motorsport',
  cycling: 'cycling', ciclismo: 'cycling',
};
const STOP = new Set(['fc','cf','sc','ac','afc','club','the','and','de','da','do','team','u19','u20','u21','u23']);
const norm = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const tokens = (v) => norm(v).split(/\s+/).filter((x) => x && !STOP.has(x));
function similarity(a, b) {
  const x = tokens(a), y = tokens(b);
  if (!x.length || !y.length) return 0;
  const A = new Set(x), B = new Set(y);
  const overlap = [...A].filter((v) => B.has(v)).length;
  return overlap / Math.max(A.size, B.size);
}
function teamPair(m) {
  const home = m?.teams?.home?.name || m?.home || '';
  const away = m?.teams?.away?.name || m?.away || '';
  if (home && away) return [home, away];
  const title = String(m?.title || '');
  const parts = title.split(/\s+(?:vs?\.?|v\.?|versus|[-–—])\s+/i);
  return parts.length >= 2 ? [parts[0], parts.slice(1).join(' ')] : ['', ''];
}
function matchScore(event, match) {
  const [h, a] = teamPair(match);
  if (!h || !a) return 0;
  const direct = (similarity(event.home, h) + similarity(event.away, a)) / 2;
  const reverse = (similarity(event.home, a) + similarity(event.away, h)) / 2;
  return Math.max(direct, reverse);
}
export function createStreamedLive({ fetchImpl = globalThis.fetch, cacheSeconds = 30 } = {}) {
  let cache = { at: 0, matches: [] };
  async function get(path) {
    const response = await fetchImpl(`${BASE}${path}`, {
      headers: { accept: 'application/json', referer: 'https://streamed.pk/', 'user-agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`Streamed.pk respondeu HTTP ${response.status}.`);
    return response.json();
  }
  async function liveMatches({ fresh = false } = {}) {
    if (!fresh && Date.now() - cache.at < cacheSeconds * 1000) return cache;
    const matches = await get('/matches/live');
    if (!Array.isArray(matches)) throw new Error('A API Streamed.pk não devolveu uma lista de jogos.');
    cache = { at: Date.now(), matches };
    return cache;
  }
  async function diagnose(events, { fresh = false, resolveStreams = false } = {}) {
    const result = await liveMatches({ fresh });
    const covered = [];
    for (const event of events) {
      const sportKey = norm(event.sport);
      const sport = SPORT[sportKey.replace(/ /g, '')] || SPORT[sportKey];
      // Never compare across sports when this site's sport has no Streamed.pk mapping.
      if (!sport) continue;
      const candidates = result.matches
        .filter((m) => norm(m.category) === norm(sport))
        .map((match) => ({ match, score: matchScore(event, match) }))
        .sort((a, b) => b.score - a.score);
      const best = candidates[0];
      if (!best || best.score < 0.72) continue;
      const m = best.match;
      const item = {
        eventId: event.id, sport: event.sport, game: `${event.home} × ${event.away}`,
        streamedGame: m.title || teamPair(m).join(' × '), category: m.category,
        score: Math.round(best.score * 100) / 100, matchId: m.id,
        watchUrl: m.id ? `https://streamed.pk/watch/${encodeURIComponent(m.id)}` : null,
        sourceCount: Array.isArray(m.sources) ? m.sources.length : 0,
        streams: [],
      };
      if (resolveStreams && covered.length < 8 && Array.isArray(m.sources)) {
        for (const source of m.sources.slice(0, 5)) {
          if (!/^[a-z0-9_-]{1,40}$/i.test(String(source.source || '')) || !source.id) continue;
          try {
            const streams = await get(`/stream/${encodeURIComponent(source.source)}/${encodeURIComponent(source.id)}`);
            if (Array.isArray(streams)) item.streams.push(...streams.filter((v) => typeof v.embedUrl === 'string' && /^https:\/\//i.test(v.embedUrl))
              .map((v) => ({ source: v.source || source.source, streamNo: v.streamNo, language: v.language, hd: !!v.hd, embedUrl: v.embedUrl })));
          } catch (error) {
            item.streamErrors = [...(item.streamErrors || []), `${source.source}: ${error.message}`];
          }
        }
      } else if (resolveStreams && covered.length >= 8) item.streamLookupSkipped = 'Limite de segurança: consulta detalhada limitada a 8 jogos por teste.';
      covered.push(item);
    }
    return {
      provider: 'Streamed.pk', fetchedAt: new Date(result.at).toISOString(),
      apiLiveMatches: result.matches.length, ourLiveEvents: events.length,
      covered: covered.length, unmatched: events.length - covered.length, matches: covered,
      sample: result.matches.slice(0, 12).map((m) => ({
        title: m.title, category: m.category, sources: Array.isArray(m.sources) ? m.sources.length : 0,
        teams: m.teams || null,
      })),
      note: 'Diagnóstico apenas: não cria eventos, não altera odds, mercados, apostas nem liquidação.',
    };
  }
  return { diagnose };
}
