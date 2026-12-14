// Early Win (promotions.js earlyPayout): the football games that offer it — a big league (tier 1: the top
// five, Liga Portugal, Brasileirão, the UEFA cups, the World Cup / Euro…) or a big club playing (Benfica,
// Real Madrid, Manchester City… in a cup or a smaller league). Before kick-off only.
import { leagueTier } from './leagues.js';
import { isBigTeam } from './featured.js';

/** Does this game offer Early Win? `e`: { sport, competition, home, away, status }. */
export const earlyWinGame = (e) => e?.sport === 'futebol' && e.status === 'scheduled'
  && (leagueTier(e.sport, e.competition) === 1 || isBigTeam(e.home) || isBigTeam(e.away));

// ---- Early Win's own price ----
// "Wins, or leads by N goals at some point in regular time" happens more often than "wins", so it pays less
// than the 1X2 (as in other books: Benfica 1.41 → 1.38, Braga 6.90 → 6.00). The goals of each side are
// fitted as two Poisson rates to the 1X2 (its margin taken out); the goals then come one by one, each
// home's with probability λh / (λh + λa), and we add up the games where the team leads by N at any point
// or wins at the end. The early price keeps the 1X2's own margin: odds × P(win) / P(win or leads by N).

const MAX_GOALS = 14;
const poissonTable = (l) => {
  const p = [Math.exp(-l)];
  for (let i = 1; i <= MAX_GOALS; i++) p.push(p[i - 1] * l / i);
  return p;
};

/** P(home wins), P(away wins) when the goals are Poisson(lh) and Poisson(la). */
function winProbs(lh, la) {
  const ph = poissonTable(lh); const pa = poissonTable(la);
  let hw = 0; let aw = 0;
  for (let i = 0; i <= MAX_GOALS; i++) for (let j = 0; j <= MAX_GOALS; j++) {
    if (i > j) hw += ph[i] * pa[j]; else if (j > i) aw += ph[i] * pa[j];
  }
  return [hw, aw];
}

/** The two rates whose 1X2 is (p1, p2): Newton's method on the two equations. */
function fitRates(p1, p2) {
  let lh = 1.4; let la = 1.1;
  for (let it = 0; it < 40; it++) {
    const [h, a] = winProbs(lh, la);
    const f1 = h - p1; const f2 = a - p2;
    if (Math.abs(f1) + Math.abs(f2) < 1e-7) break;
    const d = 1e-4;
    const [hh, ah] = winProbs(lh + d, la); const [hl, al] = winProbs(lh, la + d);
    const j11 = (hh - h) / d; const j12 = (hl - h) / d; const j21 = (ah - a) / d; const j22 = (al - a) / d;
    const det = j11 * j22 - j12 * j21;
    if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null;
    lh = Math.min(6, Math.max(0.02, lh - (f1 * j22 - f2 * j12) / det));
    la = Math.min(6, Math.max(0.02, la - (f2 * j11 - f1 * j21) / det));
  }
  const [h, a] = winProbs(lh, la);
  return Math.abs(h - p1) + Math.abs(a - p2) < 0.01 ? { lh, la } : null;
}

/** For rates (lh, la): P(home wins), P(away wins), P(home wins or leads by `goals`), the same for away. */
export function earlyProbs(lh, la, goals = 2) {
  const total = lh + la; const ph = lh / total;
  const pn = poissonTable(total);
  // State after n goals: the difference (home − away) and whether each side has led by `goals` yet.
  let states = new Map([['0|0|0', 1]]);
  let hw = 0; let aw = 0; let he = 0; let ae = 0;
  for (let n = 0; n <= MAX_GOALS; n++) {
    for (const [k, p] of states) {
      const [d, rh, ra] = k.split('|').map(Number);
      const w = pn[n] * p;
      if (d > 0) hw += w; if (d < 0) aw += w;
      if (d > 0 || rh) he += w; if (d < 0 || ra) ae += w;
    }
    const next = new Map();
    for (const [k, p] of states) {
      const [d, rh, ra] = k.split('|').map(Number);
      for (const [step, q] of [[1, ph], [-1, 1 - ph]]) {
        const nd = d + step;
        const key = `${nd}|${rh || nd >= goals ? 1 : 0}|${ra || nd <= -goals ? 1 : 0}`;
        next.set(key, (next.get(key) || 0) + p * q);
      }
    }
    states = next;
  }
  return { hw, aw, he, ae };
}

const priceCache = new Map();
/**
 * Early Win prices (x100) for 1X2 prices (x100) `o1`, `oX`, `o2`: { '1', '2' }, or null when they cannot be
 * read as a football match. Each never above the 1X2 price; rounded down to the cent.
 */
export function earlyOddsX100(o1, oX, o2, goals = 2) {
  if (![o1, oX, o2].every((o) => Number.isFinite(o) && o > 100)) return null;
  const key = `${o1}|${oX}|${o2}|${goals}`;
  if (priceCache.has(key)) return priceCache.get(key);
  const s = 100 / o1 + 100 / oX + 100 / o2;
  const fit = fitRates(100 / o1 / s, 100 / o2 / s);
  let out = null;
  if (fit) {
    const p = earlyProbs(fit.lh, fit.la, goals);
    const price = (o, win, early) => Math.max(101, Math.min(o, Math.floor(o * win / early + 1e-9)));
    if (p.he > 0 && p.ae > 0) out = { 1: price(o1, p.hw, p.he), 2: price(o2, p.aw, p.ae) };
  }
  if (priceCache.size > 5000) priceCache.clear();
  priceCache.set(key, out);
  return out;
}

/** Early Win prices (x100) from a game's selections (its active 1X2), or null. */
export function earlyOddsOf(rows, goals = 2) {
  const of = (c) => rows.find((s) => s.market === '1x2' && s.code === c && s.active);
  const [a, x, b] = ['1', 'X', '2'].map(of);
  return a && x && b ? earlyOddsX100(a.odds_x100, x.odds_x100, b.odds_x100, goals) : null;
}
