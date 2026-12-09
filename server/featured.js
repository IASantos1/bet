// Ready-made bets on the sports page, drawn at random from the pre-match board:
//   builders  "Construa o seu ganho": one football match, three legs settled together (bet builder):
//             the full-time result, one more market (double chance, both teams to score, cards,
//             corners, shots on target: all settled automatically) and goals over / under 1.5–3.5.
//             Six cards are kept: one whose match starts or whose price closes is replaced by a new one.
//   accas     "Apostas vencedoras" on the sports page: four favourites from different matches
//             (full-time result / winner): football of today, then of the next days; other sports
//             only to complete the six.
//   topAccas  the same on the home page, drawn by priority: a card of the big clubs (BIG_TEAMS)
//             winning first, then the big leagues, then the known second ones (leagueTier 1, 2);
//             the other leagues never.
// A draw is kept for a few minutes (it would reshuffle on every refresh otherwise); a card whose
// match started or whose prices closed is dropped, and the prices shown are always the current ones.
import { MARKETS, selectionLabel, splitSpecial } from './markets.js';
import { config } from './config.js';
import { leagueTier } from './leagues.js';

// The big clubs whose wins come first in "Apostas vencedoras". A team's name is compared without
// accents, in lower case and without "FC", "CF", "AC"… around it, to the whole names below (so
// "Inter Miami", "Barcelona SC" or "Liverpool Montevideo" are not taken for the big ones).
export const BIG_TEAMS = [
  'real madrid', 'barcelona', 'atletico madrid', 'atletico de madrid', 'atl madrid', 'paris saint-germain', 'paris saint germain', 'psg', 'paris sg',
  'juventus', 'milan', 'inter', 'internazionale', 'inter milan', 'atalanta', 'napoli', 'roma',
  'bayern munich', 'bayern munchen', 'bayern', 'borussia dortmund', 'dortmund', 'bayer leverkusen', 'leverkusen',
  'manchester city', 'man city', 'liverpool', 'arsenal', 'chelsea', 'manchester united', 'man united', 'man utd', 'tottenham', 'tottenham hotspur',
  'benfica', 'porto', 'sporting', 'sporting cp', 'sporting clube de portugal', 'braga', 'sporting braga',
  'ajax', 'psv', 'psv eindhoven', 'marseille', 'olympique marseille', 'olympique de marseille', 'monaco', 'lille', 'losc lille',
  'sevilla', 'villarreal', 'athletic club', 'athletic bilbao', 'real sociedad',
];
const BIG = new Set(BIG_TEAMS);
const AFFIX = /^(fc|cf|ac|afc|sc|ssc|as|sl|sv|rc|ca|cd|ud|ogc|bv|vfb|vfl|tsg|1\.?)\s+|\s+(fc|cf|ac|afc|bc|cp)$/g;
const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.']/g, '').replace(/\s+/g, ' ').trim();
export const isBigTeam = (name) => { let n = plain(name); for (let k = 0; k < 2; k++) n = n.replace(AFFIX, '').trim(); return BIG.has(n); };

const TZ = 'Europe/Lisbon';
const dayOf = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(iso));

// The second builder leg: markets that sit alongside a full-time result. Double chance must cover
// the result (1 with 1X or 12): it then adds no risk, so it is priced at 1.00 (see builderOdds).
const SECOND = [
  { key: 'dc', name: 'Dupla hipótese', match: (s) => s.market === 'dc' },
  { key: 'btts', name: 'Ambas as equipas marcam', match: (s) => s.market === 'btts' },
  // The provider's statistics markets the match tracker settles (markets.js statOutcome): totals, half lines.
  { key: 'cards', name: 'Cartões', match: (s) => statLeg(s, /^Cartões Amarelos · Total( [12])?$/i) },
  { key: 'corners', name: 'Cantos', match: (s) => statLeg(s, /^Cantos · Total( [12])?$/i) },
  { key: 'shots', name: 'Remates à baliza', match: (s) => statLeg(s, /^Remates à Baliza · Total( [12])?$/i) },
];
const statLeg = (s, re) => { const sp = s.market === 'x' ? splitSpecial(s.code) : null; return !!sp && re.test(sp.group) && /^(mais|menos) de\s*\(?\s*\d+\.5\s*\)?$/i.test(sp.label.trim()); };
const GOAL_LINES = new Set(['O1.5', 'U1.5', 'O2.5', 'U2.5', 'O3.5', 'U3.5']);

/** A double chance that covers the builder's full-time result (1 + 1X): won whenever that is, so it adds nothing. */
export const impliedLeg = (leg, legs) => leg.market === 'dc' && legs.some((l) => l.market === '1x2' && String(leg.code).includes(l.code));

/** A builder's margin for its legs' correlation; one with a player leg (market 'pl', or a BETBY leg) takes the player margin on top. */
export const builderMargin = (legs) => config.builderFactor * (legs.some((l) => l && (l.market === 'pl' || l.betby)) ? config.playerBuilderFactor : 1);

/**
 * Bet builder price: the legs multiplied, less the margin for their correlation. A leg another leg
 * makes certain counts as 1.00. `legs` = [{ market, code, odds }] (or plain odds, all counted).
 */
export const builderOdds = (legs) => Math.round(legs.reduce((a, l) => a * (typeof l === 'number' ? l : impliedLeg(l, legs) ? 1 : l.odds), 1) * builderMargin(legs) * 100) / 100;

/** Legs that cannot stand together in one builder (one makes the other impossible or certain). */
export function builderConflict(legs) {
  const markets = legs.map((l) => (l.market === 'x' ? `x${splitSpecial(l.code)?.id}` : l.market));
  if (new Set(markets).size !== markets.length) return 'Duas seleções do mesmo mercado.';
  const has = (m) => legs.find((l) => l.market === m);
  const result = has('1x2');
  const dc = has('dc');
  if (result && dc && !String(dc.code).includes(result.code)) return 'A dupla hipótese tem de incluir o resultado final escolhido.';
  const btts = has('btts');
  const ou = has('ou');
  // Both teams scoring means at least two goals.
  if (btts?.code === 'Y' && ou && /^U[01](\.5)?$/.test(ou.code)) return 'Ambas marcam e menos de 1.5 golos não podem ser combinados.';
  return null;
}

const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];
const shuffle = (arr, rng) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/**
 * `prefetch(eventIds)`: asks the data feed for those games' full markets (their pages); used when the
 * board does not fill six builder cards, so the next draw (a minute later) has more to choose from.
 */
/**
 * `scorers()`: the anytime scorers known for the next games ([{ eventId, marketId, kind, player, odds,
 * side: 'home' | 'away', live }], the "Jogadores em destaque" list); up to two builder cards then carry
 * one of them: his team winning, both score or goals, and him scoring.
 */
export function createFeatured(db, { ttlMs = 10 * 60_000, retryMs = 60_000, rng = Math.random, now = () => Date.now(), prefetch = null, scorers = null, hiddenSource = () => '' } = {}) {
  let cache = null; // { at, builders, accas } — selection ids only; prices and labels are read fresh

  // (The games of the source the site does not show — WinHouse or BETBY — are left out.)
  const upcoming = (fromMs, untilMs) => db.prepare(`SELECT id, sport, competition, home, away, start_time FROM events
      WHERE status = 'scheduled' AND start_time > ? AND start_time < ? AND source <> ? ORDER BY start_time`)
    .all(new Date(fromMs).toISOString(), new Date(untilMs).toISOString(), hiddenSource() || '');
  const selectionsOf = (eventId) => db.prepare('SELECT id, market, code, odds_x100 FROM selections WHERE event_id = ? AND active = 1').all(eventId);

  function drawBuilders(t) {
    const out = [];
    // The next 48 hours first; later games (up to 4 days) only when those do not fill six cards.
    const football = (from, until) => shuffle(upcoming(from, until).filter((e) => e.sport === 'futebol'), rng);
    const events = [...football(t + 10 * 60_000, t + 48 * 3600_000), ...football(t + 48 * 3600_000 - 1, t + 4 * 86_400_000)];
    const lacking = []; // games with a result to bet on but without their page's markets yet
    // Up to two cards with a scorer: his team winning, both score (or goals over 1.5 / 2.5), him scoring.
    const withPlayer = [];
    const known = new Map(events.map((e) => [e.id, e]));
    for (const p of shuffle((scorers?.() || []).filter((p) => !p.live && p.kind === 'anytime_scorer' && p.odds >= 1.4 && p.odds <= 4 && known.has(p.eventId)), rng)) {
      if (withPlayer.length >= 2) break;
      if (withPlayer.some((c) => c.eventId === p.eventId)) continue;
      const sels = selectionsOf(p.eventId);
      const result = sels.find((s) => s.market === '1x2' && s.code === (p.side === 'away' ? '2' : '1') && s.odds_x100 <= 500);
      const seconds = sels.filter((s) => (s.market === 'btts' && s.code === 'Y') || (s.market === 'ou' && (s.code === 'O1.5' || s.code === 'O2.5')));
      if (!result || !seconds.length) continue;
      const second = pick(seconds, rng);
      withPlayer.push({ eventId: p.eventId, legs: [result.id, second.id], second: second.market === 'btts' ? 'Ambas as equipas marcam' : 'Golos',
        player: { marketId: p.marketId, kind: p.kind, player: p.player, odds: p.odds, side: p.side === 'away' ? 'away' : 'home' } });
    }
    for (const e of events) {
      if (out.length + withPlayer.length >= 6) break;
      if (withPlayer.some((c) => c.eventId === e.id)) continue;
      const sels = selectionsOf(e.id);
      // A result that is not a long shot (the card should look like a real bet).
      const results = sels.filter((s) => s.market === '1x2' && s.odds_x100 <= 500);
      const goals = sels.filter((s) => s.market === 'ou' && GOAL_LINES.has(s.code));
      const seconds = SECOND.map((m) => ({ m, sels: sels.filter(m.match) })).filter((x) => x.sels.length);
      if (results.length && (!goals.length || !seconds.length)) lacking.push(e.id);
      if (!results.length || !goals.length || !seconds.length) continue;
      for (let tries = 0; tries < 6; tries++) {
        const second = pick(seconds, rng);
        const result = pick(results, rng);
        // Double chance: one that covers the result picked.
        const options = second.m.key === 'dc' ? second.sels.filter((s) => s.code.includes(result.code)) : second.sels;
        if (!options.length) continue;
        const legs = [result, pick(options, rng), pick(goals, rng)];
        if (!builderConflict(legs)) { out.push({ eventId: e.id, legs: legs.map((l) => l.id), second: second.m.name }); break; }
      }
    }
    if (out.length + withPlayer.length < 6 && prefetch && lacking.length) {
      try { prefetch(lacking.slice(0, 12)); } catch { /* the next draw tries again */ }
    }
    // The scorer cards second and fourth.
    const mixed = [...out];
    withPlayer.forEach((c, i) => mixed.splice(Math.min(mixed.length, 1 + i * 2), 0, c));
    return mixed;
  }

  /**
   * Four-leg multiples, football first:
   *   1. football games of today (as many cards as they fill);
   *   2. football of the next days (tomorrow first) for the cards still missing;
   *   3. only then whole cards of one other sport each (tennis, then basketball, then the rest),
   *      today's games first.
   * A card never mixes sports; a match is in one card only.
   */
  function drawAccas(t, { top = false } = {}) {
    const today = dayOf(new Date(t).toISOString());
    const tomorrow = dayOf(new Date(t + 86_400_000).toISOString());
    const favourite = (e) => {
      const sels = selectionsOf(e.id).filter((s) => s.market === '1x2' || s.market === 'ml');
      const main = sels.some((s) => s.market === '1x2') ? '1x2' : 'ml';
      // A big club winning may be priced lower (from 1.08); the rest from 1.15. Never above 1.95.
      const bigSide = (s) => (s.code === '1' ? isBigTeam(e.home) : s.code === '2' ? isBigTeam(e.away) : false);
      const best = sels.filter((s) => s.market === main && s.code !== 'X' && s.odds_x100 >= (top && bigSide(s) ? 108 : 115) && s.odds_x100 <= 195)
        .sort((a, b) => a.odds_x100 - b.odds_x100)[0];
      if (!best) return null;
      // Home page priority: a big club winning (3), a big league (2), a known second league (1).
      const tier = leagueTier(e.sport, e.competition);
      const rank = !top ? 0 : e.sport === 'futebol' && bigSide(best) ? 3 : tier === 1 ? 2 : tier === 2 ? 1 : 0;
      if (top && !rank) return null;
      return { eventId: e.id, sel: best.id, sport: e.sport, rank, today: dayOf(e.start_time) === today, tomorrow: dayOf(e.start_time) === tomorrow };
    };
    const pool = upcoming(t + 10 * 60_000, t + 4 * 86_400_000).map(favourite).filter(Boolean);
    const used = new Set();
    const cards = [];
    // As many four-leg cards as `list` fills (unused matches only), up to six in all; on the home
    // page by priority (in random order within each).
    const fill = (list, todayOnly, big = false) => {
      const free = shuffle(list.filter((c) => !used.has(c.eventId)), rng).sort((a, b) => b.rank - a.rank);
      while (cards.length < 6 && free.length >= 4) {
        const legs = free.splice(0, 4);
        legs.forEach((c) => used.add(c.eventId));
        cards.push({ legs: legs.map((c) => c.sel), today: todayOnly, sport: legs[0].sport, big });
      }
    };
    const football = pool.filter((c) => c.sport === 'futebol');
    // Home page: first the big clubs' card(s), today's, or with the next days' when today has fewer than four.
    if (top) {
      const bigs = football.filter((c) => c.rank === 3);
      fill(bigs.filter((c) => c.today), true, true);
      if (!cards.length) fill(bigs, false, true);
    }
    fill(football.filter((c) => c.today), true);
    // Then tomorrow's football, then the days after (a card may join the two when one runs short).
    fill(football.filter((c) => c.tomorrow), false);
    fill(football.filter((c) => !c.today), false);
    const others = ['tenis', 'basquetebol', ...new Set(pool.map((c) => c.sport).filter((sp) => !['futebol', 'tenis', 'basquetebol'].includes(sp)))];
    for (const sp of others) {
      if (cards.length >= 6) break;
      const list = pool.filter((c) => c.sport === sp);
      fill(list.filter((c) => c.today), true);
      fill(list, false);
    }
    return cards;
  }

  // Current prices and labels; null when a leg closed or its match started.
  const getLeg = db.prepare(`SELECT s.id, s.market, s.code, s.odds_x100, s.active, e.id AS event_id, e.sport, e.competition, e.home, e.away, e.start_time, e.status
      FROM selections s JOIN events e ON e.id = s.event_id WHERE s.id = ?`);
  function legView(id) {
    const r = getLeg.get(id);
    if (!r || !r.active || r.status !== 'scheduled' || new Date(r.start_time).getTime() <= now()) return null;
    const x = r.market === 'x' ? splitSpecial(r.code) : null;
    return {
      selectionId: r.id, eventId: r.event_id, market: r.market, code: r.code, odds: r.odds_x100 / 100,
      marketName: x ? x.group : MARKETS[r.market]?.name || r.market, label: selectionLabel(r.market, r.code, r.home, r.away),
      sport: r.sport, competition: r.competition, home: r.home, away: r.away, startTime: r.start_time,
    };
  }
  const resolve = (ids) => { const legs = ids.map(legView); return legs.every(Boolean) ? legs : null; };
  // A builder card's scorer leg at his current price, or null when he is no longer offered.
  const playerLeg = (p, legs) => {
    const cur = (scorers?.() || []).find((q) => q.eventId === legs[0].eventId && String(q.marketId) === String(p.marketId) && q.player === p.player && !q.live);
    if (!cur || !(cur.odds > 1)) return null;
    const l = legs[0];
    return { selectionId: null, eventId: l.eventId, market: 'pl', code: p.player, odds: cur.odds, marketName: 'Marca a qualquer momento', label: p.player,
      sport: l.sport, competition: l.competition, home: l.home, away: l.away, startTime: l.startTime,
      betby: { eventId: l.eventId, marketId: p.marketId, kind: p.kind, player: p.player, side: p.side } };
  };
  const resolveBuilder = (b) => {
    const legs = resolve(b.legs);
    if (!legs || !b.player) return legs;
    const pl = playerLeg(b.player, legs);
    return pl ? [...legs, pl] : null;
  };

  function get(retry = true) {
    const t = now();
    // A short draw (right after a restart the board is still filling: games' pages, with markets like
    // both teams to score, are read over the first minutes) is tried again after a minute, not kept 10.
    const full = cache && cache.builders.length >= 6 && cache.accas.length >= 6;
    if (!cache || t - cache.at > (full ? ttlMs : retryMs)) cache = { at: t, builders: drawBuilders(t), accas: drawAccas(t), topAccas: drawAccas(t, { top: true }) };
    let builders = cache.builders.map((b) => ({ ...b, legs: resolveBuilder(b) })).filter((b) => b.legs);
    let accas = cache.accas.map((a) => ({ ...a, legs: resolve(a.legs) })).filter((a) => a.legs);
    let topAccas = cache.topAccas.map((a) => ({ ...a, legs: resolve(a.legs) })).filter((a) => a.legs);
    // Cards dropped (a match started, a price closed): draw again rather than show fewer.
    if (retry && (builders.length < cache.builders.length || accas.length < cache.accas.length || topAccas.length < cache.topAccas.length)) {
      cache = null;
      return get(false);
    }
    builders = builders.map((b) => {
      const l = b.legs[0];
      const legs = b.legs.map((x) => (impliedLeg(x, b.legs) ? { ...x, implied: true } : x));
      return { eventId: b.eventId, match: `${l.home} × ${l.away}`, competition: l.competition, startTime: l.startTime, legs, odds: builderOdds(b.legs) };
    });
    const accaOut = (a) => ({
      today: a.today, big: !!a.big, legs: a.legs, odds: Math.round(a.legs.reduce((p, l) => p * l.odds, 1) * 100) / 100,
      lastStart: a.legs.map((l) => l.startTime).sort().at(-1),
    });
    return { builders, accas: accas.map(accaOut), topAccas: topAccas.map(accaOut), builderFactor: config.builderFactor };
  }

  return { get, reset: () => { cache = null; } };
}
