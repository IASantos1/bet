// "Construa o seu ganho": the six builder models and their price with the legs' correlation.
//
// A builder's legs are on one match, and many go together (the home side winning and over 1.5 goals; over 7.5
// corners and the home side's over 3.5): multiplying their prices would pay as if they were independent. A small
// model of the match is fitted to the book's own prices —
//   goals:            two Poisson counts (home, away) fitted to the 1X2 and a goals line; the 1st half is a share
//                     of them (from its 0.5 line when priced, else 45 %);
//   corners / cards / shots on target: one Poisson count per side, fitted to its own line (or the total split);
// — and the builder is priced down by  P(legs one by one, in the model) / P(legs together, in the model), never up
// (at most 1). Legs of different families, and legs the model does not read, count as independent. When the model
// says the legs cannot all happen, the builder is refused. Pure arithmetic on the prices the site already has.
import { splitSpecial } from './markets.js';

const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const fact = [1]; for (let i = 1; i <= 80; i++) fact[i] = fact[i - 1] * i;
const pois = (l, k) => Math.exp(-l) * l ** k / fact[k];
const poisVec = (l, n) => Array.from({ length: n + 1 }, (_, k) => pois(l, k));
const tailOver = (l, line) => { let p = 0; for (let k = 0; k <= Math.floor(line); k++) p += pois(l, k); return 1 - p; };

// ---------- reading the legs ----------
const LINE = /^(mais|menos|over|under) de\s*\(?\s*(\d+(?:[.,]\d+)?)\s*\)?$/;
export function lineOf(label) { const m = LINE.exec(plain(label)); return m ? { over: /^(mais|over)/.test(m[1]), line: Number(m[2].replace(',', '.')) } : null; }
const named = (text, team) => { const t = plain(team); return t.length >= 3 && plain(text).includes(t); };
const HT = /(1\.?\s*[ªa]?\s*parte|1\s*[°º]\s*tempo|primeira parte|primeiro tempo|1st half|first half|intervalo|half.?time)/;
const SECOND_HALF = /(2\.?\s*[ªa]?\s*parte|2\s*[°º]\s*tempo|segunda parte|segundo tempo|2nd half|second half)/;
const DC = /(dupla|hipotese|double chance)/;
// Statistics markets that are not a plain over / under of a count.
const STAT_OTHER = /(1x2|handicap|corrida|race|primeir|first|ultim|last|exat|exact|impar|\bpar\b|odd|even|minuto|minute|intervalo de|vence|mais cantos|most|qual|which|&|\/)/;
const t3 = (s, code) => (code === '1' ? s[0] > s[1] : code === '2' ? s[0] < s[1] : s[0] === s[1]);
const cmp = (v, o) => (o.over ? v > o.line : v < o.line);
const ouCode = (code) => { const m = /^([OU])(\d+(?:\.5)?)$/.exec(code); return m ? { over: m[1] === 'O', line: Number(m[2]) } : null; };

/** "1" / "X" / "2" / "1X" / "X2" / "12" of a 1st-half result or double-chance label (by team names too). */
function halfCodes(lab, home, away) {
  const l = plain(lab);
  if (/^(1|x|2|1x|x2|12)$/.test(l)) return l.toUpperCase();
  const h = named(l, home) || /\b(casa|home)\b/.test(l);
  const a = named(l, away) || /\b(fora|away|visitante)\b/.test(l);
  const d = /empate|draw/.test(l);
  return (h ? '1' : '') + (d ? 'X' : '') + (a ? '2' : '') || null;
}

/**
 * What a leg says, for the model: { fam: 'goals', test(ft, ht) } on the goals, or { fam: 'corners' | 'cards' |
 * 'shots', side: 'home' | 'away' | 'total', over, line } on a count; null when the model does not read it.
 */
export function legModel(l, home, away) {
  const c = String(l.code);
  switch (l.market) {
    case '1x2': return /^[1X2]$/.test(c) ? { fam: 'goals', test: (ft) => t3(ft, c) } : null;
    case 'dc': return /^(1X|12|X2)$/.test(c) ? { fam: 'goals', test: (ft) => [...c].some((k) => t3(ft, k)) } : null;
    case 'btts': return c === 'Y' || c === 'N' ? { fam: 'goals', test: (ft) => (c === 'Y') === (ft[0] > 0 && ft[1] > 0) } : null;
    case 'ou': { const o = ouCode(c); return o ? { fam: 'goals', test: (ft) => cmp(ft[0] + ft[1], o) } : null; }
    case 'tou': { const m = /^([12])([OU]\d+(?:\.5)?)$/.exec(c); const o = m && ouCode(m[2]); return o ? { fam: 'goals', test: (ft) => cmp(ft[Number(m[1]) - 1], o) } : null; }
    case 'x': {
      const sp = splitSpecial(c);
      if (!sp) return null;
      const g = plain(sp.group);
      if (/prolongamento|penalt|desempate|extra|overtime/.test(g) || SECOND_HALF.test(g)) return null;
      const half = HT.test(g);
      // Which side a count is about: "Cantos · Total 1" (WinHouse), "<team> total de cantos" (BETBY), casa / fora.
      const isHome = named(g, home) || / 1$/.test(g) || /\b(casa|home)\b/.test(g);
      const isAway = named(g, away) || / 2$/.test(g) || /\b(fora|away|visitante)\b/.test(g);
      const fam = /\bcantos?\b|corner/.test(g) ? 'corners' : /cartao|cartoes|\bcards?\b|booking/.test(g) ? 'cards'
        : /remates a baliza|shots on target/.test(g) ? 'shots' : null;
      if (fam) {
        const o = lineOf(sp.label);
        if (!o || half || (isHome && isAway) || STAT_OTHER.test(g)) return null;
        return { fam, side: isHome ? 'home' : isAway ? 'away' : 'total', over: o.over, line: o.line };
      }
      if (!half || /remate|shot|marcador|scorer|jogador|player|minuto|minute|exat|exact|correct|impar|\bpar\b|odd|even|handicap/.test(g)) return null;
      // The 1st half's double chance / result ("1.ª parte - dupla hipótese": "SC Braga ou empate"; "1.ª parte - 1x2": "1").
      if (DC.test(g)) { const k = halfCodes(sp.label, home, away); return k && k.length === 2 ? { fam: 'goals', test: (ft, ht) => [...k].some((x) => t3(ht, x)) } : null; }
      if (/1x2|resultado|vencedor|winner/.test(g)) { const k = halfCodes(sp.label, home, away); return k && k.length === 1 ? { fam: 'goals', test: (ft, ht) => t3(ht, k) } : null; }
      // The 1st half's goals ("1.ª parte - total", "1.ª Parte · Total"): the match's, not one team's.
      if (/total|golos|goals/.test(g) && !isHome && !isAway) { const o = lineOf(sp.label); return o ? { fam: 'goals', test: (ft, ht) => cmp(ht[0] + ht[1], o) } : null; }
      return null;
    }
    default: return null;
  }
}

// ---------- fitting the match ----------
/** The book's probabilities without its margin, from prices that cover every outcome. */
const fair = (odds) => { const inv = odds.map((o) => 1 / o); const s = inv.reduce((a, b) => a + b, 0); return inv.map((x) => x / s); };
const G = 10;

function fitGoals(sels, home, away) {
  const by = (m, code) => sels.find((s) => s.market === m && s.code === code)?.odds;
  const r = ['1', 'X', '2'].map((c) => by('1x2', c));
  if (r.some((x) => !(x > 1))) return null;
  const [p1, , p2] = fair(r);
  const L = [2.5, 1.5, 3.5, 0.5, 4.5].map((ln) => ({ ln, o: by('ou', `O${ln}`), u: by('ou', `U${ln}`) })).find((x) => x.o > 1 && x.u > 1);
  const pOver = L ? fair([L.o, L.u])[0] : null;
  let best = null;
  for (let h = 0.15; h <= 4.01; h += 0.05) {
    for (let a = 0.15; a <= 4.01; a += 0.05) {
      const ph = poisVec(h, G); const pa = poisVec(a, G);
      let w1 = 0; let w2 = 0; let over = 0;
      for (let i = 0; i <= G; i++) for (let j = 0; j <= G; j++) {
        const p = ph[i] * pa[j];
        if (i > j) w1 += p; else if (i < j) w2 += p;
        if (L && i + j > L.ln) over += p;
      }
      const err = (w1 - p1) ** 2 + (w2 - p2) ** 2 + (L ? (over - pOver) ** 2 : 0);
      if (!best || err < best.err) best = { err, h, a };
    }
  }
  // The 1st half's share of the goals: from its 0.5 line when both sides are priced, else 45 %.
  let share = 0.45;
  const half = { o: null, u: null };
  for (const s of sels) {
    if (s.market !== 'x') continue;
    const sp = splitSpecial(s.code);
    const g = sp ? plain(sp.group) : '';
    if (!sp || !HT.test(g) || !/total/.test(g) || named(g, home) || named(g, away) || / [12]$/.test(g) || /canto|corner|cart|card|remate|shot/.test(g)) continue;
    const o = lineOf(sp.label);
    if (o && o.line === 0.5) half[o.over ? 'o' : 'u'] = s.odds;
  }
  if (half.o > 1 && half.u > 1) {
    const s = -Math.log(1 - fair([half.o, half.u])[0]) / (best.h + best.a);
    if (Number.isFinite(s) && s > 0.25 && s < 0.65) share = s;
  }
  return { h: best.h, a: best.a, share };
}

/** A Poisson mean such that P(count > line) = p. */
function meanFor(line, p) {
  let lo = 0.01; let hi = 50;
  for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (tailOver(mid, line) < p) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
function fitCounts(sels, fam, home, away) {
  const lines = { home: new Map(), away: new Map(), total: new Map() };
  for (const s of sels) {
    if (s.market !== 'x') continue;
    const m = legModel(s, home, away);
    if (!m || m.fam !== fam) continue;
    const e = lines[m.side].get(m.line) || { line: m.line };
    e[m.over ? 'o' : 'u'] = s.odds;
    lines[m.side].set(m.line, e);
  }
  // One side priced only: its price less an ordinary 7 % margin.
  const pOver = (e) => (e.o > 1 && e.u > 1 ? fair([e.o, e.u])[0] : e.o > 1 ? Math.min(0.97, 0.93 / e.o) : Math.max(0.03, 1 - 0.93 / e.u));
  const both = (e) => (e.o > 1 && e.u > 1 ? 1 : 0);
  const mean = (map) => { const e = [...map.values()].sort((a, b) => both(b) - both(a))[0]; return e ? meanFor(e.line, pOver(e)) : null; };
  let h = mean(lines.home); let a = mean(lines.away);
  const tot = mean(lines.total);
  if (h === null && a === null && tot === null) return null;
  if (h === null && a === null) { h = tot / 2; a = tot / 2; } else if (h === null) h = Math.max(0.2, (tot ?? a * 2) - a); else if (a === null) a = Math.max(0.2, (tot ?? h * 2) - h);
  return { h, a };
}

// ---------- the probabilities ----------
function goalsProb(tests, fit) {
  const n = 7; // goals per half and side
  const h1 = poisVec(fit.h * fit.share, n); const a1 = poisVec(fit.a * fit.share, n);
  const h2 = poisVec(fit.h * (1 - fit.share), n); const a2 = poisVec(fit.a * (1 - fit.share), n);
  const each = tests.map(() => 0); let all = 0;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    const pHt = h1[i] * a1[j]; const ht = [i, j];
    for (let k = 0; k <= n; k++) for (let m = 0; m <= n; m++) {
      const p = pHt * h2[k] * a2[m]; const ft = [i + k, j + m];
      let ok = true;
      for (let x = 0; x < tests.length; x++) { if (tests[x](ft, ht)) each[x] += p; else ok = false; }
      if (ok) all += p;
    }
  }
  return { each, all };
}
function countsProb(legs, fit) {
  const n = Math.min(70, Math.ceil(Math.max(fit.h, fit.a) * 3 + 15));
  const ph = poisVec(fit.h, n); const pa = poisVec(fit.a, n);
  const val = (l, i, j) => (l.side === 'home' ? i : l.side === 'away' ? j : i + j);
  const each = legs.map(() => 0); let all = 0;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    const p = ph[i] * pa[j];
    let ok = true;
    legs.forEach((l, x) => { if (cmp(val(l, i, j), l)) each[x] += p; else ok = false; });
    if (ok) all += p;
  }
  return { each, all };
}

/**
 * The correlation factor of a builder: { factor } (0.05–1), or { impossible: true } when the model says its legs
 * cannot all happen. `legs`: [{ market, code }] of one football match (legs made certain by another, a double chance
 * covering the result, are left out by the caller); `sels`: that match's open selections [{ market, code, odds }].
 */
export function correlationFactor(legs, sels, home, away) {
  const fams = { goals: [], corners: [], cards: [], shots: [] };
  for (const l of legs) { const m = legModel(l, home, away); if (m) fams[m.fam].push(m); }
  let factor = 1;
  if (fams.goals.length >= 2) {
    const fit = fitGoals(sels, home, away);
    if (fit) {
      const { each, all } = goalsProb(fams.goals.map((m) => m.test), fit);
      if (all < 1e-6) return { impossible: true, factor: 0 };
      factor *= each.reduce((a, b) => a * b, 1) / all;
    }
  }
  for (const fam of ['corners', 'cards', 'shots']) {
    if (fams[fam].length < 2) continue;
    const fit = fitCounts(sels, fam, home, away);
    if (!fit) continue;
    const { each, all } = countsProb(fams[fam], fit);
    if (all < 1e-6) return { impossible: true, factor: 0 };
    factor *= each.reduce((a, b) => a * b, 1) / all;
  }
  return { factor: Math.min(1, Math.max(0.05, Math.round(factor * 1000) / 1000)) };
}

/**
 * The same for a builder on the site: `legs` are selection rows ({ market, code }; scorer legs and legs another
 * makes certain, `implied(leg, legs)`, are skipped). Football only (other sports: 1). Cached a minute per match and legs.
 */
const cache = new Map();
export function builderCorrelation(db, eventId, legs, { implied = () => false } = {}) {
  const own = legs.filter((l) => l && l.market !== 'pl' && !l.betby && !implied(l, legs));
  if (!eventId || own.length < 2) return { factor: 1 };
  const key = `${eventId}|${own.map((l) => `${l.market}:${l.code}`).sort().join(',')}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 60_000) return hit.v;
  const ev = db.prepare('SELECT sport, home, away FROM events WHERE id = ?').get(eventId);
  let v = { factor: 1 };
  if (ev && ev.sport === 'futebol') {
    const sels = db.prepare('SELECT market, code, odds_x100 FROM selections WHERE event_id = ? AND active = 1').all(eventId)
      .map((s) => ({ market: s.market, code: s.code, odds: s.odds_x100 / 100 }));
    v = correlationFactor(own, sels, ev.home, ev.away);
  }
  if (cache.size > 2000) cache.clear();
  cache.set(key, { at: Date.now(), v });
  return v;
}
export const clearCorrelationCache = () => cache.clear();

// ---------- the six models ----------
// Each leg: what it is and the line asked (that line, else the nearest the match has, same direction). Models of
// organising markets, not predictions; a model a match cannot fill (its markets missing) is not drawn there.
export const BUILDER_MODELS = [
  { n: 1, title: 'Vitória da casa com golos', legs: [
    { name: 'Resultado final', kind: 'market', market: '1x2', code: '1' },
    { name: 'Total de golos', kind: 'goals', over: true, line: 1.5 },
    { name: 'Ambas as equipas marcam', kind: 'market', market: 'btts', code: 'Y' }] },
  { n: 2, title: 'Casa segura, jogo fechado', legs: [
    { name: 'Dupla hipótese', kind: 'market', market: 'dc', code: '1X' },
    { name: 'Total de golos', kind: 'goals', over: false, line: 3.5 },
    { name: 'Ambas as equipas marcam', kind: 'market', market: 'btts', code: 'N' }] },
  { n: 3, title: 'Primeira parte', legs: [
    { name: 'Resultado ao intervalo', kind: 'htdc', codes: '1X' },
    { name: 'Golos na primeira parte', kind: 'htgoals', over: true, line: 0.5 },
    { name: 'Golos na primeira parte', kind: 'htgoals', over: false, line: 2.5 }] },
  { n: 4, title: 'Cantos', legs: [
    { name: 'Total de cantos', kind: 'count', fam: 'corners', side: 'total', over: true, line: 7.5 },
    { name: 'Cantos da equipa da casa', kind: 'count', fam: 'corners', side: 'home', over: true, line: 3.5 },
    { name: 'Cantos da equipa visitante', kind: 'count', fam: 'corners', side: 'away', over: true, line: 2.5 }] },
  { n: 5, title: 'Cartões', legs: [
    { name: 'Total de cartões', kind: 'count', fam: 'cards', side: 'total', over: true, line: 2.5 },
    { name: 'Cartões da equipa da casa', kind: 'count', fam: 'cards', side: 'home', over: true, line: 0.5 },
    { name: 'Cartões da equipa visitante', kind: 'count', fam: 'cards', side: 'away', over: true, line: 0.5 }] },
  // Total shots (on and off target) are settled by no feed: the model takes the shots on target the tracker counts.
  { n: 6, title: 'Remates', legs: [
    { name: 'Remates à baliza', kind: 'count', fam: 'shots', side: 'total', over: true, line: 5.5 },
    { name: 'Remates à baliza da casa', kind: 'count', fam: 'shots', side: 'home', over: true, line: 2.5 },
    { name: 'Remates à baliza do visitante', kind: 'count', fam: 'shots', side: 'away', over: true, line: 1.5 }] },
];

// The nearest line: the same first, then the closest (the safer side on a tie: a lower "over", a higher "under").
const nearestLine = (list, spec) => [...list].sort((a, b) => {
  const d = Math.abs(a.line - spec.line) - Math.abs(b.line - spec.line);
  return d || (spec.over ? a.line - b.line : b.line - a.line);
})[0] || null;
// A line far from the one asked would change the model: goals within 1, counts within 2.
const MAX_GAP = { goals: 1, htgoals: 1, count: 2 };

/**
 * The selections of a model on one match ([selection rows] in the model's order), or null when the match cannot
 * fill it. `sels`: the match's open selections [{ id, market, code, odds_x100 }].
 */
export function modelLegs(model, sels, home, away) {
  const out = [];
  for (const spec of model.legs) {
    let found = null;
    if (spec.kind === 'market') found = sels.find((s) => s.market === spec.market && s.code === spec.code) || null;
    else if (spec.kind === 'goals') {
      const list = sels.filter((s) => s.market === 'ou').map((s) => ({ s, ...ouCode(s.code) })).filter((x) => Number.isFinite(x.line) && x.over === spec.over);
      const best = nearestLine(list, spec);
      found = best && Math.abs(best.line - spec.line) <= MAX_GAP.goals ? best.s : null;
    } else {
      const list = [];
      for (const s of sels) {
        if (s.market !== 'x') continue;
        const m = legModel(s, home, away);
        if (!m) continue;
        const sp = splitSpecial(s.code);
        const g = plain(sp.group);
        if (spec.kind === 'htdc') {
          if (HT.test(g) && DC.test(g) && halfCodes(sp.label, home, away) === spec.codes) list.push({ s, line: 0 });
        } else if (spec.kind === 'htgoals') {
          const o = lineOf(sp.label);
          if (m.fam === 'goals' && HT.test(g) && !DC.test(g) && o && o.over === spec.over) list.push({ s, line: o.line });
        } else if (m.fam === spec.fam && m.side === spec.side && m.over === spec.over) list.push({ s, line: m.line });
      }
      const best = spec.kind === 'htdc' ? list[0] : nearestLine(list, spec);
      found = best && (spec.kind === 'htdc' || Math.abs(best.line - spec.line) <= MAX_GAP[spec.kind]) ? best.s : null;
    }
    // A price that is no bet at all (1.01) or a long shot: the model is not drawn on this match.
    if (!found || found.odds_x100 < 102 || found.odds_x100 > 1500) return null;
    if (out.some((s) => s.id === found.id)) return null;
    out.push(found);
  }
  return out;
}
