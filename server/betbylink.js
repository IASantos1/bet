// WinHouse ↔ BETBY: which BETBY game is each WinHouse game, so a WinHouse game can show what WinHouse does
// not send — above all the penalty shootout (WinHouse only stops its clock; BETBY sends the shootout's state
// and score). READ ONLY for the WinHouse games: their odds, markets and settlement are never touched; a game
// with no pair stays exactly as it is.
//
// The two have no id in common, and names differ a lot (sponsors, abbreviations, transliterations), so the
// pair is found in layers:
//   1. sport and kick-off first: only BETBY games of the same sport starting within 10 minutes (3 h when
//      the names are strong) — one or two candidates instead of hundreds;
//   2. the live score as proof: same score and same minute (± 3') — the same game, even with other names;
//   3. one team clearly the same is enough (when no other candidate shares it);
//   4. the league / country breaks a tie between two candidates;
//   5. a dictionary of names that learns: every confirmed pair keeps both names ("Shimizu S-Pulse" =
//      "Shimizu"), so next time that game pairs at once;
//   6. the admin links by hand what is left (every manual link teaches the dictionary too).
// A pair whose scores then disagree for a few minutes is dropped (it was the wrong game).

import { nowIso } from './db.js';
import { scoreTeams, SPORT_ID } from './betby-match.js';

const key = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const WINDOW_MS = 10 * 60_000;
const WIDE_MS = 3 * 3600_000;
const STRONG = 0.85; // one team "clearly the same"
const GOOD = 0.6;    // both teams like this: a pair by names
const MISMATCH_MS = 4 * 60_000; // scores disagreeing this long: the pair is dropped
const VIRTUAL = /\((V|E)\)|\bvirtual\b|\bsimulated\b|\bcyber\b|\be-?sports?\b|\bsrl\b|\(\d+x\d+ ?min\)/i;
// The games without a pair are listed by how much the pairing matters (football first: penalties).
const SPORT_ORDER = ['futebol', 'futsal', 'andebol', 'hoquei', 'basquetebol', 'voleibol', 'tenis'];

/** "63'" / "45+2'" → minutes, or null. */
const minuteOf = (clock) => { const m = /^(\d+)(?:\+(\d+))?'/.exec(String(clock || '').trim()); return m ? Number(m[1]) + Number(m[2] || 0) : null; };

/** BETBY's running minute from its clock ('MM:SS', and the timestamp it was read at). */
function betbyMinute(state, now) {
  const c = state?.clock;
  const m = /^(\d+):(\d{2})$/.exec(String(c?.match_time || ''));
  if (!m) return null;
  let secs = Number(m[1]) * 60 + Number(m[2]);
  if (!c.stopped && Number.isFinite(Number(c.timestamp))) secs += Math.max(0, (now - Number(c.timestamp)) / 1000);
  return Math.floor(secs / 60);
}

/** The penalty shootout score of a BETBY game ([home, away]), or null. */
export function shootoutOf(score) {
  const p = (Array.isArray(score?.period_scores) ? score.period_scores : []).find((x) => Number(x?.match_status_code) === 50);
  return p && Number.isFinite(Number(p.home_score)) && Number.isFinite(Number(p.away_score)) ? [Number(p.home_score), Number(p.away_score)] : null;
}

export function createBetbyLink(db, { betby, goalApi = null, log = () => {}, now = () => Date.now() } = {}) {
  const on = Boolean(betby?.on);
  const getLink = db.prepare('SELECT * FROM betby_links WHERE event_id = ?');
  const putLink = db.prepare(`INSERT INTO betby_links (event_id, betby_id, swapped, how, score, created_at) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(event_id) DO UPDATE SET betby_id = excluded.betby_id, swapped = excluded.swapped, how = excluded.how, score = excluded.score, created_at = excluded.created_at`);
  const dropLink = db.prepare('DELETE FROM betby_links WHERE event_id = ?');
  const getName = db.prepare('SELECT theirs FROM betby_names WHERE sport = ? AND ours = ?');
  const putName = db.prepare(`INSERT INTO betby_names (sport, ours, theirs, hits, updated_at) VALUES (?, ?, ?, 1, ?)
    ON CONFLICT(sport, ours) DO UPDATE SET theirs = excluded.theirs, hits = betby_names.hits + 1, updated_at = excluded.updated_at`);
  const mismatch = new Map(); // our id → since when the scores disagree
  const state = { lastRunAt: null, linked: 0, newLinks: 0, dropped: 0, byHow: {} };

  const teamsOf = (ev) => { const c = ev?.desc?.competitors; return Array.isArray(c) && c.length >= 2 ? [c[0]?.name || '', c[1]?.name || ''] : null; };
  const betbyEvent = (id) => betby.stores.live.get(String(id)) || betby.stores.prematch.get(String(id)) || null;
  const leagueText = (ev) => `${betby.dict?.categories?.[String(ev?.desc?.category)]?.name || ''} ${betby.dict?.tournaments?.[String(ev?.desc?.tournament)]?.name || ''}`;

  // Layer 5: a name the dictionary knows counts as the same.
  function nameScore(sport, ours, theirs) {
    const learned = getName.get(sport, key(ours))?.theirs;
    if (learned && key(learned) === key(theirs)) return 1;
    return scoreTeams(ours, theirs);
  }

  /** The candidates of one of our games, each with its evidence. */
  function candidates(e, t = now(), { all = false, alt = null } = {}) {
    const sportId = SPORT_ID[e.sport];
    if (!sportId) return [];
    const start = Date.parse(e.start_time);
    const ourMin = minuteOf(e.clock);
    const out = [];
    for (const feed of ['live', 'prematch']) {
      for (const ev of betby.stores[feed].values()) {
        if (feed === 'prematch' && betby.stores.live.has(ev.id)) continue;
        const d = ev?.desc;
        if (!d || d.type !== 'match' || d.virtual || String(d.sport) !== sportId) continue;
        const names = teamsOf(ev);
        if (!names) continue;
        // Virtual / e-sports games ("Rajasthan (V)", "Virtual Cricket", "(E)") are never a real game's pair.
        if (VIRTUAL.test(`${names[0]} ${names[1]} ${leagueText(ev)}`)) continue;
        const gap = Number.isFinite(start) ? Math.abs(Number(d.scheduled) * 1000 - start) : 0;
        if (gap > WIDE_MS) continue;
        // Our names, and (football) the GOAL API's names of the same game as a second key.
        const ns = (ours, other, theirs) => Math.max(nameScore(e.sport, ours, theirs), other ? scoreTeams(other, theirs) : 0);
        const straight = [ns(e.home, alt?.home, names[0]), ns(e.away, alt?.away, names[1])];
        const crossed = [ns(e.home, alt?.home, names[1]), ns(e.away, alt?.away, names[0])];
        const swapped = Math.min(...crossed) > Math.min(...straight) || (Math.min(...crossed) === Math.min(...straight) && crossed[0] + crossed[1] > straight[0] + straight[1]);
        const [sh, sa] = swapped ? crossed : straight;
        // Layer 2: the live score and minute (in our orientation).
        const bh = Number(ev.score?.home_score); const ba = Number(ev.score?.away_score);
        const theirs = swapped ? [ba, bh] : [bh, ba];
        const live = e.status === 'live' && Number(ev.state?.status) === 1;
        const sameScore = live && Number.isInteger(e.home_score) && Number.isInteger(e.away_score) && theirs[0] === e.home_score && theirs[1] === e.away_score;
        const bm = betbyMinute(ev.state, t);
        const sameMinute = sameScore && ourMin !== null && bm !== null && Math.abs(ourMin - bm) <= 3;
        // Both in play with another score: not this game, whatever the names say.
        const otherScore = live && Number.isInteger(e.home_score) && Number.isInteger(e.away_score) && Number.isFinite(bh) && Number.isFinite(ba) && !sameScore;
        if (otherScore && !all) continue;
        // Layer 4: the league / country in common (a tie-break only).
        const league = scoreTeams(e.competition, leagueText(ev));
        out.push({ ev, id: ev.id, names, swapped, sh, sa, gap, sameScore, sameMinute, league });
      }
    }
    return out;
  }

  /** Picks the pair for one of our games from its candidates, or null; { c, how }. */
  function choose(list) {
    const near = list.filter((c) => c.gap <= WINDOW_MS);
    const rank = (a, b) => (b.sh + b.sa) - (a.sh + a.sa) || b.league - a.league || a.gap - b.gap;
    // Both names good (within 10 min, or 3 h when both are strong).
    const byNames = list.filter((c) => Math.min(c.sh, c.sa) >= GOOD && (c.gap <= WINDOW_MS || Math.min(c.sh, c.sa) >= STRONG)).sort(rank);
    if (byNames.length) return { c: byNames[0], how: 'nomes' };
    // Same score and minute, the only such game at that time — and the score must say something: at
    // least two goals, or a name that also looks alike (0-0 at the same minute is common).
    const telling = (c) => c.sameMinute && ((Number(c.ev.score?.home_score) + Number(c.ev.score?.away_score) >= 2) || Math.max(c.sh, c.sa) >= 0.4);
    const byScore = near.filter(telling);
    if (byScore.length === 1) return { c: byScore[0], how: 'placar' };
    if (byScore.length > 1) {
      const best = byScore.sort((a, b) => Math.max(b.sh, b.sa) - Math.max(a.sh, a.sa) || b.league - a.league)[0];
      if (Math.max(best.sh, best.sa) >= 0.5) return { c: best, how: 'placar' };
    }
    // One team clearly the same, and no other candidate at that time shares it.
    const one = near.filter((c) => Math.max(c.sh, c.sa) >= STRONG);
    if (one.length === 1) return { c: one[0], how: 'uma equipa' };
    if (one.length > 1) {
      const sorted = one.sort((a, b) => b.league - a.league || a.gap - b.gap);
      if (sorted[0].league > sorted[1].league + 0.2) return { c: sorted[0], how: 'liga' };
    }
    return null;
  }

  function learn(e, names, swapped) {
    const [h, a] = swapped ? [names[1], names[0]] : names;
    const at = nowIso();
    if (key(e.home) !== key(h)) putName.run(e.sport, key(e.home), h, at);
    if (key(e.away) !== key(a)) putName.run(e.sport, key(e.away), a, at);
  }

  /** Links the WinHouse games in play (and about to start); checks the links already made. */
  function run() {
    if (!on) return state;
    const t = now();
    const rows = db.prepare(`SELECT id, sport, competition, home, away, start_time, status, home_score, away_score, clock FROM events
      WHERE source = 'winhouse' AND (status = 'live' OR (status = 'scheduled' AND start_time < ?)) LIMIT 600`).all(new Date(t + 15 * 60_000).toISOString());
    let linked = 0; let fresh = 0; let dropped = 0;
    const taken = new Set(db.prepare('SELECT betby_id FROM betby_links').all().map((r) => String(r.betby_id)));
    for (const e of rows) {
      const link = getLink.get(e.id);
      if (link) {
        const ev = betbyEvent(link.betby_id);
        // A wrong pair shows in the score: disagreeing for a few minutes (both in play) drops it.
        if (ev && e.status === 'live' && Number(ev.state?.status) === 1 && link.how !== 'manual') {
          const bh = Number(ev.score?.home_score); const ba = Number(ev.score?.away_score);
          const theirs = link.swapped ? [ba, bh] : [bh, ba];
          if (Number.isInteger(e.home_score) && (theirs[0] !== e.home_score || theirs[1] !== e.away_score)) {
            if (!mismatch.has(e.id)) mismatch.set(e.id, t);
            if (t - mismatch.get(e.id) > MISMATCH_MS) { dropLink.run(e.id); mismatch.delete(e.id); dropped += 1; continue; }
          } else mismatch.delete(e.id);
        }
        linked += 1;
        continue;
      }
      // A BETBY game already paired with another of ours is not a candidate.
      const pick = choose(candidates(e, t).filter((c) => !taken.has(String(c.id))));
      if (!pick) continue;
      taken.add(String(pick.c.id));
      putLink.run(e.id, pick.c.id, pick.c.swapped ? 1 : 0, pick.how, Math.round(((pick.c.sh + pick.c.sa) / 2) * 100) / 100, nowIso());
      learn(e, pick.c.names, pick.c.swapped);
      state.byHow[pick.how] = (state.byHow[pick.how] || 0) + 1;
      linked += 1; fresh += 1;
    }
    for (const id of mismatch.keys()) if (!rows.some((r) => r.id === id)) mismatch.delete(id);
    Object.assign(state, { lastRunAt: nowIso(), linked, newLinks: fresh, dropped, games: rows.length });
    return state;
  }

  /**
   * The GOAL API as a bridge (football): for a WinHouse game still without a pair, the GOAL API fixture of
   * the same game (its names line up with WinHouse's — the link the player markets already use) gives a
   * second set of names to find it in BETBY. Its links are kept per game, so this costs few requests;
   * each game is asked at most every 10 minutes, a few per round.
   */
  const bridged = new Map(); // our id → when the GOAL API was last asked for it
  async function bridge({ max = 8 } = {}) {
    if (!on || !goalApi?.link) return 0;
    const t = now();
    const rows = db.prepare(`SELECT e.id, e.sport, e.competition, e.home, e.away, e.start_time, e.status, e.home_score, e.away_score, e.clock FROM events e
      LEFT JOIN betby_links l ON l.event_id = e.id
      WHERE e.source = 'winhouse' AND e.sport = 'futebol' AND l.event_id IS NULL AND (e.status = 'live' OR (e.status = 'scheduled' AND e.start_time < ?)) LIMIT 200`)
      .all(new Date(t + 15 * 60_000).toISOString())
      .filter((e) => t - (bridged.get(e.id) || 0) > 10 * 60_000).slice(0, max);
    const taken = new Set(db.prepare('SELECT betby_id FROM betby_links').all().map((r) => String(r.betby_id)));
    let made = 0;
    for (const e of rows) {
      bridged.set(e.id, t);
      const fx = await goalApi.link(e).catch(() => null);
      const alt = fx?.home?.name && fx?.away?.name ? { home: fx.home.name, away: fx.away.name } : null;
      if (!alt) continue;
      const pick = choose(candidates(e, t, { alt }).filter((c) => !taken.has(String(c.id))));
      if (!pick) continue;
      putLink.run(e.id, pick.c.id, pick.c.swapped ? 1 : 0, 'GOAL API', Math.round(((pick.c.sh + pick.c.sa) / 2) * 100) / 100, nowIso());
      learn(e, pick.c.names, pick.c.swapped);
      taken.add(String(pick.c.id));
      state.byHow['GOAL API'] = (state.byHow['GOAL API'] || 0) + 1;
      made += 1;
    }
    for (const id of bridged.keys()) if (t - bridged.get(id) > 6 * 3600_000) bridged.delete(id);
    return made;
  }

  /**
   * What BETBY says of one of our WinHouse games in play, in our orientation, or null: the clock to show
   * while it is in extra-time break or penalties, and the shootout score.
   */
  function liveOf(eventId) {
    if (!on) return null;
    const link = getLink.get(eventId);
    if (!link) return null;
    const ev = betby.stores.live.get(String(link.betby_id));
    if (!ev) return null;
    const ms = Number(ev.state?.match_status);
    const pens = shootoutOf(ev.score);
    const shootout = pens ? (link.swapped ? [pens[1], pens[0]] : pens) : null;
    let clock = null;
    if (ms === 34 || ms === 50 || ms === 120) clock = shootout ? `Pénaltis ${shootout[0]}-${shootout[1]}` : 'Pénaltis';
    else if (ms === 32 || ms === 33) clock = 'Prolongamento';
    return { matchStatus: Number.isFinite(ms) ? ms : null, clock, shootout, betbyId: link.betby_id };
  }

  /** Admin: the links, and the games in play left without a pair with their best candidates. */
  function report() {
    const t = now();
    const taken = new Set(db.prepare('SELECT betby_id FROM betby_links').all().map((r) => String(r.betby_id)));
    const rank = (sp) => { const i = SPORT_ORDER.indexOf(sp); return i < 0 ? 99 : i; };
    const live = db.prepare("SELECT id, sport, competition, home, away, start_time, status, home_score, away_score, clock FROM events WHERE source = 'winhouse' AND status = 'live' ORDER BY sport, start_time LIMIT 400").all()
      .sort((a, b) => rank(a.sport) - rank(b.sport));
    const bySport = {};
    const unlinked = [];
    for (const e of live) {
      const link = getLink.get(e.id);
      const s = (bySport[e.sport] ||= { live: 0, linked: 0 });
      s.live += 1;
      if (link) { s.linked += 1; continue; }
      if (unlinked.length >= 40) continue;
      // Only candidates with something going for them (a name alike, or the same score with goals in it),
      // and never a BETBY game already paired with another of ours.
      const cands = candidates(e, t, { all: true }).filter((c) => c.gap <= WIDE_MS && !taken.has(String(c.id))
        && (Math.max(c.sh, c.sa) >= 0.3 || (c.sameScore && Number(c.ev.score?.home_score) + Number(c.ev.score?.away_score) >= 2)))
        .sort((a, b) => Number(b.sameScore) - Number(a.sameScore) || (b.sh + b.sa) - (a.sh + a.sa) || a.gap - b.gap).slice(0, 3)
        .map((c) => ({ betbyId: c.id, home: c.names[0], away: c.names[1], league: leagueText(c.ev).trim(), start: new Date(Number(c.ev.desc.scheduled) * 1000).toISOString(),
          score: `${c.ev.score?.home_score ?? '-'}-${c.ev.score?.away_score ?? '-'}`, names: Math.round(((c.sh + c.sa) / 2) * 100), sameScore: c.sameScore }));
      unlinked.push({ id: e.id, sport: e.sport, competition: e.competition, home: e.home, away: e.away, start: e.start_time, score: `${e.home_score ?? '-'}-${e.away_score ?? '-'}`, clock: e.clock, candidates: cands });
    }
    const links = db.prepare(`SELECT l.event_id, l.betby_id, l.how, l.score, e.home, e.away FROM betby_links l JOIN events e ON e.id = l.event_id
      WHERE e.source = 'winhouse' AND e.status = 'live' ORDER BY l.created_at DESC LIMIT 30`).all();
    return { on, ...state, bySport, unlinked, links, names: db.prepare('SELECT COUNT(*) AS n FROM betby_names').get().n };
  }

  /** Admin (layer 6): link a game by hand (and teach the dictionary), or remove a link. */
  function linkByHand(eventId, betbyId) {
    const e = db.prepare("SELECT id, sport, home, away FROM events WHERE id = ? AND source = 'winhouse'").get(eventId);
    const ev = betbyEvent(betbyId);
    if (!e || !ev) return false;
    const names = teamsOf(ev);
    if (!names) return false;
    // A BETBY game is one game: already paired with another of ours, it must be unlinked there first.
    const other = db.prepare('SELECT event_id FROM betby_links WHERE betby_id = ? AND event_id <> ?').get(String(betbyId), e.id);
    if (other) return 'taken';
    const swapped = scoreTeams(e.home, names[1]) + scoreTeams(e.away, names[0]) > scoreTeams(e.home, names[0]) + scoreTeams(e.away, names[1]);
    putLink.run(e.id, String(betbyId), swapped ? 1 : 0, 'manual', 1, nowIso());
    learn(e, names, swapped);
    return true;
  }
  /** Removes a pair, and the names it taught the dictionary (a wrong pair taught wrong names). */
  function unlink(eventId) {
    const link = getLink.get(eventId);
    const e = db.prepare('SELECT sport, home, away FROM events WHERE id = ?').get(eventId);
    const ev = link ? betbyEvent(link.betby_id) : null;
    const names = ev ? teamsOf(ev) : null;
    if (e && names) {
      const del = db.prepare('DELETE FROM betby_names WHERE sport = ? AND ours = ? AND theirs IN (?, ?)');
      del.run(e.sport, key(e.home), names[0], names[1]);
      del.run(e.sport, key(e.away), names[0], names[1]);
    }
    return dropLink.run(eventId).changes > 0;
  }
  /** Repair: a BETBY game paired with more than one of ours (an older manual mistake) keeps none of them. */
  function repair() {
    const dup = db.prepare('SELECT betby_id FROM betby_links GROUP BY betby_id HAVING COUNT(*) > 1').all();
    for (const { betby_id: id } of dup) for (const r of db.prepare("SELECT event_id FROM betby_links WHERE betby_id = ? AND how = 'manual'").all(id)) unlink(r.event_id);
    return dup.length;
  }
  if (on) { try { repair(); } catch { /* table empty */ } }

  return { on, run, bridge, liveOf, report, linkByHand, unlink, _internal: { candidates, choose } };
}
