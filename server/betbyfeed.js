// BETBY as a main source of the board: its matches, names, leagues, live state and main markets written
// as our own events (source 'betby') and selections, so the site shows, prices and settles them like
// any other (markets.js / betting.js). It reads the collector's in-memory stores (betby.js), which follow
// the live and pre-match feeds; it never asks BETBY anything itself.
//
// Feed shape (confirmed from real data, admin → BETBY → "Amostra de jogos BETBY"):
//   desc   { scheduled (unix s), type: 'match', virtual?, sport, category, tournament,
//            competitors: [{ id, name, abbreviation?, country_code? }] }
//   state  { status, match_status, clock?: { match_time: 'MM:SS', stopped?, timestamp } }
//            status: 0 not started · 1 live · 2 suspended · 3 ended · 4 closed (confirmed) · 5 cancelled
//            · 6 delayed · 7 interrupted · 8 postponed · 9 abandoned
//            match_status (Betradar): 6 / 7 halves · 31 half time · 32 awaiting extra time · 41 / 42 extra
//            time · 33 extra time break · 34 awaiting penalties · 50 penalties · 100 ended · 110 after
//            extra time · 120 after penalties · 8–12 tennis sets · 13–16 quarters…
//   score  { home_score, away_score, statistics?: { corners, yellow_cards, red_cards… },
//            period_scores: [{ match_status_code, number, home_score, away_score }],
//            home_gamescore?, away_gamescore?, current_server? (tennis) }
//   markets { marketId: { variant: { outcomeId: { k: odd, b: 1 when blocked } } } }
//
// Which source the site shows is the setting 'feed.primary' ('winhouse' | 'betby'): the other source's
// games stay in the database (their bets settle as before) but leave the lists (app.js loadEvents).
import { nowIso, tx, getSetting } from './db.js';
import { SPORT_ID } from './betby-match.js';
import { blockReason } from './winhouse.js';

export const SOURCE = 'betby';
const SPORT_BY_ID = Object.fromEntries(Object.entries(SPORT_ID).map(([slug, id]) => [id, slug]));

/** The site's main source of games: 'winhouse' (default) or 'betby'. */
export const primarySource = (db) => (getSetting(db, 'feed.primary', 'winhouse') === 'betby' ? 'betby' : 'winhouse');

// Simulated / e-sports fixtures dressed as real ones ("Indiana '98 (Jackson) (E)", "ESB Serie A (2x4 min)").
const FAKE = /\(E\)|\(\d+x\d+ ?min\)|\bE-?soccer\b|\bEbasket|\bcyber|\bvirtual\b|\bsimulated\b|\besports?\b/i;
// The pre-match board: games starting within the next week.
const PREMATCH_DAYS = 7;
// An ended match (status 3) waits this long for BETBY's confirmation (4) before it settles anyway.
const ENDED_GRACE_MS = 10 * 60_000;

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
const lineOf = (variant, key) => { const m = new RegExp(`(?:^|\\|)${key}=(-?\\d+(?:\\.\\d+)?)`).exec(String(variant || '')); return m ? Number(m[1]) : null; };
// Lines our markets settle: whole and half lines (a quarter line — Asian 0.25 / 0.75 — splits the stake).
const plainLine = (x) => x !== null && Math.abs(x * 2 - Math.round(x * 2)) < 1e-9;
const fmt = (x) => String(Math.abs(x)).replace(/\.0+$/, '');

/**
 * One BETBY market → our selections: [{ market, code, outcome }] (outcome: BETBY's outcome id).
 * Only the markets we settle automatically; the rest are left out for now.
 */
export function mapMarket(marketId, variant, outcomes) {
  const id = String(marketId);
  const out = [];
  const add = (market, code, outcome) => { if (outcome in (outcomes || {})) out.push({ market, code, outcome }); };
  if (id === '1') { add('1x2', '1', '1'); add('1x2', 'X', '2'); add('1x2', '2', '3'); }
  else if (id === '10') { add('dc', '1X', '9'); add('dc', '12', '10'); add('dc', 'X2', '11'); }
  else if (id === '11') { add('dnb', '1', '4'); add('dnb', '2', '5'); }
  else if (id === '29') { add('btts', 'Y', '74'); add('btts', 'N', '76'); }
  else if (id === '186' || id === '219') { add('ml', '1', '4'); add('ml', '2', '5'); } // winner (incl. overtime)
  else if (id === '18' || id === '225' || id === '314') { // total (goals / points incl. overtime / sets)
    const t = lineOf(variant, 'total');
    if (plainLine(t) && t > 0) { add('ou', `O${fmt(t)}`, '12'); add('ou', `U${fmt(t)}`, '13'); }
  } else if (id === '16' || id === '223' || id === '188') { // handicap (goals / points incl. overtime / sets)
    const h = lineOf(variant, 'hcp');
    if (plainLine(h)) { add('hcp', `1${h < 0 ? '-' : '+'}${fmt(h)}`, '1714'); add('hcp', `2${-h < 0 ? '-' : '+'}${fmt(h)}`, '1715'); }
  } else if (id === '202') { // set N winner (tennis)
    const n = lineOf(variant, 'setnr');
    if (n >= 1 && n <= 5) { add('pw', `${n}:1`, '4'); add('pw', `${n}:2`, '5'); }
  }
  return out;
}

/** The site's status of a BETBY game, or null to leave it as it is. */
export function statusOf(state) {
  const s = Number(state?.status);
  if (s === 0 || s === 6) return 'scheduled';
  if (s === 1 || s === 2 || s === 7) return 'live';
  if (s === 3 || s === 4) return 'ended';
  if (s === 5 || s === 9) return 'cancelled';
  return null; // 8 postponed: kept as it was (the settlement engine voids it after its wait)
}

/** The clock shown, from the match status and the running clock: "63'", "45+2'", "Intervalo", "Prol. 98'", "Pénaltis". */
export function clockOf(sport, state, now = Date.now()) {
  const ms = Number(state?.match_status);
  if (ms === 31) return 'Intervalo';
  if (ms === 32 || ms === 33) return 'Prolongamento';
  if (ms === 34 || ms === 50) return 'Pénaltis';
  const c = state?.clock;
  const m = /^(\d+):(\d{2})$/.exec(String(c?.match_time || ''));
  if (!m) return null;
  let secs = Number(m[1]) * 60 + Number(m[2]);
  if (!c.stopped && Number.isFinite(Number(c.timestamp))) secs += Math.max(0, (now - Number(c.timestamp)) / 1000);
  const min = Math.floor(secs / 60);
  if (!['futebol', 'futsal', 'andebol', 'raguebi', 'rugbyunion', 'hoqueicampo'].includes(sport)) return `${min}'`;
  if (sport === 'futebol') {
    if (ms === 6 && min > 45) return `45+${min - 45}'`;
    if (ms === 7 && min > 90) return `90+${min - 90}'`;
    if (ms === 41 || ms === 42) return `Prol. ${min}'`;
  }
  return `${min}'`;
}

const pairOf = (o) => (o && Number.isInteger(Number(o.home)) && Number.isInteger(Number(o.away)) ? [Number(o.home), Number(o.away)] : null);
// Football / futsal periods that are extra time or penalties (not part of regulation time).
const EXTRA_CODES = new Set([40, 41, 42, 50]);

/** Scores of a BETBY game for our columns: final, regulation (after extra time), periods, stats. */
export function scoresOf(sport, score, state) {
  const home = num(score?.home_score); const away = num(score?.away_score);
  const periods = (Array.isArray(score?.period_scores) ? score.period_scores : [])
    .filter((p) => Number.isFinite(Number(p?.home_score)) && Number.isFinite(Number(p?.away_score)))
    .sort((a, b) => Number(a.number) - Number(b.number));
  const football = sport === 'futebol' || sport === 'futsal';
  const regular = football ? periods.filter((p) => !EXTRA_CODES.has(Number(p.match_status_code))) : periods;
  const wentExtra = football && periods.some((p) => EXTRA_CODES.has(Number(p.match_status_code)));
  const reg = wentExtra && regular.length ? regular.reduce((a, p) => [a[0] + Number(p.home_score), a[1] + Number(p.away_score)], [0, 0]) : null;
  const st = score?.statistics || {};
  const stats = { corners: pairOf(st.corners), yellow: pairOf(st.yellow_cards) };
  const ended = statusOf(state) === 'ended';
  return {
    home, away, reg,
    periods: regular.length ? regular.map((p) => [Number(p.home_score), Number(p.away_score)]) : null,
    stats: stats.corners || stats.yellow ? { ...stats, final: ended } : null,
    red: pairOf(st.red_cards),
  };
}

/** The competition's name: the country / category and the tournament ("Israel. Premier League"). */
export function competitionOf(dict, desc) {
  const t = dict?.tournaments?.[String(desc?.tournament)]?.name || '';
  const c = dict?.categories?.[String(desc?.category)]?.name || '';
  if (!t) return c || 'BETBY';
  if (!c || /international|world|internacional|^other/i.test(c) || t.toLowerCase().includes(c.toLowerCase())) return t;
  return `${c}. ${t}`;
}

/** Is this feed event a real match we show (not an outright, a simulated game or a sport we do not have)? */
export function wanted(ev, dict, now = Date.now()) {
  const d = ev?.desc;
  if (!d || d.type !== 'match' || d.virtual) return null;
  const sport = SPORT_BY_ID[String(d.sport)];
  if (!sport) return null;
  const [h, a] = Array.isArray(d.competitors) ? d.competitors : [];
  if (!h?.name || !a?.name) return null;
  const competition = competitionOf(dict, d);
  if (FAKE.test(`${competition} ${h.name} ${a.name}`)) return null;
  const start = Number(d.scheduled) * 1000;
  if (!Number.isFinite(start)) return null;
  if (Number(ev.state?.status ?? 0) === 0 && start - now > PREMATCH_DAYS * 86_400_000) return null;
  if (blockReason({ sport, league: competition, name: `${h.name} - ${a.name}`, home_team: h.name, away_team: a.name })) return null;
  return { sport, competition: competition.slice(0, 80), home: String(h.name).slice(0, 80), away: String(a.name).slice(0, 80), start: new Date(start).toISOString() };
}

export function createBetbyFeed(db, { betby, log = () => {}, now = () => Date.now() } = {}) {
  const on = Boolean(betby?.on);
  const synced = new Map(); // BETBY id → the collector's updatedAt last written
  const endedSince = new Map(); // BETBY id → when it was first seen ended (status 3)
  const state = { lastSyncAt: null, events: 0, selections: 0, finished: 0, skipped: 0, error: null };

  const findEvent = db.prepare('SELECT id, status FROM events WHERE source = ? AND external_id = ?');
  const insertEvent = db.prepare(`INSERT INTO events (sport, competition, home, away, start_time, status, home_score, away_score, clock, source, external_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const updateEvent = db.prepare(`UPDATE events SET sport = ?, competition = ?, home = ?, away = ?, start_time = ?, status = ?, home_score = ?, away_score = ?, clock = ?,
      reg_home_score = ?, reg_away_score = ?, period_scores = ?, match_stats = COALESCE(?, match_stats), red_home = ?, red_away = ?, live_odds_at = ?, updated_at = ? WHERE id = ?`);
  const upsertSel = db.prepare(`INSERT INTO selections (event_id, market, code, odds_x100, active) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(event_id, market, code) DO UPDATE SET odds_x100 = excluded.odds_x100, active = excluded.active`);
  const selsOf = db.prepare('SELECT id, market, code FROM selections WHERE event_id = ?');
  const closeSel = db.prepare('UPDATE selections SET active = 0 WHERE id = ?');

  /** Writes one feed event (when it changed since the last sync). Returns 'skip' | 'ok' | 'finished'. */
  function writeOne(ev, info, t) {
    const st = statusOf(ev.state);
    let status = st === 'ended' ? 'live' : st;
    if (st === 'ended') {
      // Confirmed (4), or ended (3) long enough: finished, and its bets settle (settlement.js).
      if (!endedSince.has(ev.id)) endedSince.set(ev.id, t);
      if (Number(ev.state?.status) === 4 || t - endedSince.get(ev.id) >= ENDED_GRACE_MS) status = 'finished';
    } else endedSince.delete(ev.id);
    const sc = scoresOf(info.sport, ev.score, ev.state);
    const row = findEvent.get(SOURCE, ev.id);
    if (row && (row.status === 'finished' || row.status === 'cancelled')) return 'skip';
    if (!status) status = row?.status || 'scheduled';
    const live = status === 'live';
    const clock = live ? clockOf(info.sport, ev.state, t) : status === 'finished' ? 'Final' : null;
    const at = nowIso();
    let id = row?.id;
    if (!id) id = Number(insertEvent.run(info.sport, info.competition, info.home, info.away, info.start, status, sc.home, sc.away, clock, SOURCE, ev.id, at, at).lastInsertRowid);
    // Prices: our selections from its markets; a blocked or missing price is closed.
    const priced = new Map();
    for (const [mid, variants] of Object.entries(ev.markets || {})) {
      for (const [variant, outcomes] of Object.entries(variants || {})) {
        for (const s of mapMarket(mid, variant, outcomes)) {
          const cell = outcomes[s.outcome] || {};
          const k = Number(cell.k);
          const valid = Number.isFinite(k) && k > 1.0;
          // A blocked price is kept (closed) with its last odd; one without an odd is left out.
          priced.set(`${s.market}|${s.code}`, { ...s, odds: valid ? Math.round(k * 100) : null, open: valid && cell.b !== 1 && status !== 'finished' });
        }
      }
    }
    for (const p of priced.values()) if (p.odds && p.odds > 100) upsertSel.run(id, p.market, p.code, p.odds, p.open ? 1 : 0);
    for (const s of selsOf.all(id)) if (!priced.get(`${s.market}|${s.code}`)?.open) closeSel.run(s.id);
    updateEvent.run(info.sport, info.competition, info.home, info.away, info.start, status, sc.home, sc.away, clock,
      sc.reg?.[0] ?? null, sc.reg?.[1] ?? null, sc.periods ? JSON.stringify(sc.periods) : null,
      sc.stats ? JSON.stringify({ ...sc.stats, at }) : null, sc.red?.[0] ?? null, sc.red?.[1] ?? null,
      live && priced.size ? at : null, at, id);
    state.selections += priced.size;
    return status === 'finished' ? 'finished' : 'ok';
  }

  /** Writes the games that changed since the last call; quick when nothing moved. */
  function sync() {
    if (!on) return state;
    const t = now();
    let events = 0; let finished = 0; let skipped = 0;
    state.selections = 0;
    const dict = betby.dict || {};
    try {
      tx(db, () => {
        const seen = new Set();
        for (const feed of ['live', 'prematch']) {
          for (const ev of betby.stores[feed].values()) {
            if (seen.has(ev.id)) continue; // a game in both feeds: the live one wins
            seen.add(ev.id);
            // Unchanged and not in play: nothing to write (a live game is written every time: its clock runs).
            if (synced.get(ev.id) === ev.updatedAt && !endedSince.has(ev.id) && Number(ev.state?.status) !== 1) continue;
            const info = wanted(ev, dict, t);
            if (!info) { skipped += 1; continue; }
            const r = writeOne(ev, info, t);
            synced.set(ev.id, ev.updatedAt);
            if (r === 'finished') finished += 1;
            if (r !== 'skip') events += 1;
          }
        }
        // Games gone from both feeds before they started: their prices close.
        for (const id of [...synced.keys()]) {
          if (seen.has(id)) continue;
          synced.delete(id);
          const row = findEvent.get(SOURCE, id);
          if (row && row.status === 'scheduled') db.prepare('UPDATE selections SET active = 0 WHERE event_id = ?').run(row.id);
        }
      });
      Object.assign(state, { lastSyncAt: nowIso(), events, finished, skipped, error: null });
      if (finished) log(`BETBY: ${finished} jogo(s) terminado(s)`);
    } catch (err) { state.error = err.message; log(`BETBY importador: ${err.message}`); }
    return state;
  }

  const status = () => ({
    on, primary: primarySource(db), ...state,
    games: db.prepare("SELECT status, COUNT(*) AS n FROM events WHERE source = 'betby' GROUP BY status").all(),
  });
  return { on, sync, status };
}
