// Ready-made bets on the sports page, drawn at random from the pre-match board:
//   builders  "Construa o seu ganho": one football match, three legs settled together (bet builder), on the six
//             models of builderprice.js in their order (the home win with goals, home or draw in a closed game, the
//             first half, corners, cards, shots on target), priced with the legs' correlation.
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
import { BUILDER_MODELS, builderCorrelation, lineOf, modelLegs } from './builderprice.js';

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

/** A double chance that covers the builder's full-time result (1 + 1X): won whenever that is, so it adds nothing. */
export const impliedLeg = (leg, legs) => leg.market === 'dc' && legs.some((l) => l.market === '1x2' && String(leg.code).includes(l.code));

/** A builder's margin for its legs' correlation; one with a player leg (market 'pl', or a BETBY leg) takes the player margin on top. */
export const builderMargin = (legs) => config.builderFactor * (legs.some((l) => l && (l.market === 'pl' || l.betby)) ? config.playerBuilderFactor : 1);

/**
 * Bet builder price: the legs multiplied, less the margin, times `corr` (builderprice.js: their correlation, ≤ 1).
 * A leg another leg makes certain counts as 1.00. `legs` = [{ market, code, odds }] (or plain odds, all counted).
 */
export const builderOdds = (legs, corr = 1) => Math.round(legs.reduce((a, l) => a * (typeof l === 'number' ? l : impliedLeg(l, legs) ? 1 : l.odds), 1) * builderMargin(legs) * corr * 100) / 100;

/** Legs that cannot stand together in one builder (one makes the other impossible or certain). */
export function builderConflict(legs) {
  const markets = legs.map((l) => (l.market === 'x' ? `x${splitSpecial(l.code)?.id}~${splitSpecial(l.code)?.group}` : l.market));
  // Two lines of one over / under market go together only as a range ("mais de 0.5" and "menos de 2.5").
  const seen = new Map();
  for (let i = 0; i < legs.length; i++) {
    if (!seen.has(markets[i])) { seen.set(markets[i], [legs[i]]); continue; }
    seen.get(markets[i]).push(legs[i]);
  }
  for (const group of seen.values()) {
    if (group.length === 1) continue;
    const lines = group.map(lineLeg);
    const over = lines.filter((x) => x?.over); const under = lines.filter((x) => x && !x.over);
    if (group.length !== 2 || over.length !== 1 || under.length !== 1) return 'Duas seleções do mesmo mercado.';
    if (over[0].line >= under[0].line) return 'Essas duas linhas do mesmo mercado não podem acontecer juntas.';
  }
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

// An over / under leg's direction and line ("O2.5", "mais de 0.5"), or null.
const lineLeg = (l) => {
  if (l.market === 'ou') { const m = /^([OU])(\d+(?:\.5)?)$/.exec(l.code); return m ? { over: m[1] === 'O', line: Number(m[2]) } : null; }
  return l.market === 'x' ? lineOf(splitSpecial(l.code)?.label) : null;
};

// A provider label as a card shows it: "mais de (7.5)" → "Mais de 7.5", "1X" → "<home> ou empate".
const tidyLabel = (l) => {
  if (l.market !== 'x') return l.label;
  const t = String(l.label).replace(/\s*\(\s*([\d.,]+)\s*\)\s*$/, ' $1').trim();
  const codes = { 1: l.home, X: 'Empate', 2: l.away, '1X': `${l.home} ou empate`, X2: `Empate ou ${l.away}`, 12: `${l.home} ou ${l.away}` };
  return codes[t.toUpperCase()] || t.charAt(0).toUpperCase() + t.slice(1);
};

const shuffle = (arr, rng) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/**
 * `prefetch(eventIds)`: asks the data feed for those games' full markets (their pages); used when the
 * board does not fill six builder cards, so the next draw (a minute later) has more to choose from.
 */
export function createFeatured(db, { ttlMs = 10 * 60_000, retryMs = 60_000, rng = Math.random, now = () => Date.now(), prefetch = null, shownSql = () => '1 = 1' } = {}) {
  let cache = null; // { at, builders, accas } — selection ids only; prices and labels are read fresh

  // (Only the games of the sources the site shows: see app.js shownSql.)
  const upcoming = (fromMs, untilMs) => db.prepare(`SELECT id, sport, competition, home, away, start_time FROM events
      WHERE status = 'scheduled' AND start_time > ? AND start_time < ? AND ${shownSql() || '1 = 1'} ORDER BY start_time`)
    .all(new Date(fromMs).toISOString(), new Date(untilMs).toISOString());
  const selectionsOf = (eventId) => db.prepare('SELECT id, market, code, odds_x100 FROM selections WHERE event_id = ? AND active = 1').all(eventId);

  // "Construa o seu ganho": the six models (builderprice.js BUILDER_MODELS) in their order, one match per card.
  // Each model takes the next match (the next 48 hours first, in random order) that has its markets; when a
  // model fits no match, the models that do fill the six cards again (still in model order).
  function drawBuilders(t) {
    const football = (from, until) => shuffle(upcoming(from, until).filter((e) => e.sport === 'futebol'), rng);
    const events = [...football(t + 10 * 60_000, t + 48 * 3600_000), ...football(t + 48 * 3600_000 - 1, t + 4 * 86_400_000)];
    const selsOfEvent = new Map();
    const sels = (e) => { if (!selsOfEvent.has(e.id)) selsOfEvent.set(e.id, selectionsOf(e.id)); return selsOfEvent.get(e.id); };
    const legsFor = (e, m) => {
      const legs = modelLegs(m, sels(e), e.home, e.away);
      if (!legs || builderConflict(legs)) return null;
      if (builderCorrelation(db, e.id, legs, { implied: impliedLeg }).impossible) return null;
      return legs;
    };
    const cards = [];
    const used = new Set();
    for (let progress = true; progress && cards.length < 6;) {
      progress = false;
      for (const m of BUILDER_MODELS) {
        if (cards.length >= 6) break;
        for (const e of events) {
          if (used.has(e.id)) continue;
          const legs = legsFor(e, m);
          if (!legs) continue;
          used.add(e.id);
          cards.push({ eventId: e.id, model: m.n, title: m.title, names: m.legs.map((l) => l.name), legs: legs.map((l) => l.id) });
          progress = true;
          break;
        }
      }
    }
    // Games with a result to bet on but no page markets yet (goals, halves, corners…): their pages are asked for.
    if (cards.length < 6 && prefetch) {
      const lacking = events.filter((e) => !used.has(e.id) && sels(e).some((s) => s.market === '1x2') && !sels(e).some((s) => s.market === 'ou' || s.market === 'x')).map((e) => e.id);
      if (lacking.length) { try { prefetch(lacking.slice(0, 12)); } catch { /* the next draw tries again */ } }
    }
    return cards.sort((a, b) => a.model - b.model);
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
  function get(retry = true) {
    const t = now();
    // A short draw (right after a restart the board is still filling: games' pages, with markets like
    // both teams to score, are read over the first minutes) is tried again after a minute, not kept 10.
    const full = cache && cache.builders.length >= 6 && cache.accas.length >= 6;
    if (!cache || t - cache.at > (full ? ttlMs : retryMs)) cache = { at: t, builders: drawBuilders(t), accas: drawAccas(t), topAccas: drawAccas(t, { top: true }) };
    let builders = cache.builders.map((b) => ({ ...b, legs: resolve(b.legs) })).filter((b) => b.legs);
    let accas = cache.accas.map((a) => ({ ...a, legs: resolve(a.legs) })).filter((a) => a.legs);
    let topAccas = cache.topAccas.map((a) => ({ ...a, legs: resolve(a.legs) })).filter((a) => a.legs);
    // Cards dropped (a match started, a price closed): draw again rather than show fewer.
    if (retry && (builders.length < cache.builders.length || accas.length < cache.accas.length || topAccas.length < cache.topAccas.length)) {
      cache = null;
      return get(false);
    }
    builders = builders.map((b) => {
      const l = b.legs[0];
      const legs = b.legs.map((x, i) => ({ ...x, ...(b.names?.[i] ? { marketName: b.names[i], label: tidyLabel(x) } : {}), ...(impliedLeg(x, b.legs) ? { implied: true } : {}) }));
      const corr = builderCorrelation(db, b.eventId, b.legs, { implied: impliedLeg }).factor || 1;
      return { eventId: b.eventId, model: b.model, title: b.title, match: `${l.home} × ${l.away}`, competition: l.competition, startTime: l.startTime, legs, corr, odds: builderOdds(b.legs, corr) };
    });
    const accaOut = (a) => ({
      today: a.today, big: !!a.big, legs: a.legs, odds: Math.round(a.legs.reduce((p, l) => p * l.odds, 1) * 100) / 100,
      lastStart: a.legs.map((l) => l.startTime).sort().at(-1),
    });
    return { builders, accas: accas.map(accaOut), topAccas: topAccas.map(accaOut), builderFactor: config.builderFactor };
  }

  return { get, reset: () => { cache = null; } };
}
