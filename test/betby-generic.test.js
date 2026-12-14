import { test } from 'node:test';
import assert from 'node:assert/strict';
import { betbyDecide, betbyResult } from '../server/betbysettle.js';

const ev = (o) => ({ status: 'finished', home: 'Sinner', away: 'Alcaraz', ...o });
const d = (r, marketId, variant, outcomeId, group) => betbyDecide({ marketId, variant, outcomeId, group, label: '' }, r);

test('tennis: set totals / handicaps, match games, a player games, set winner, total sets', () => {
  const r = betbyResult(ev({ sport: 'tenis', home_score: 2, away_score: 1, period_scores: JSON.stringify([[6, 4], [3, 6], [7, 5]]) }));
  assert.equal(d(r, 204, 'setnr=1|total=7.5', '12', '1.º set - total de jogos'), 'won'); // 10 games
  assert.equal(d(r, 204, 'setnr=2|total=9.5', '12', '2.º set - total de jogos'), 'lost'); // 9 games
  assert.equal(d(r, 189, 'total=30.5', '13', 'Total de jogos'), 'lost'); // 31 games
  assert.equal(d(r, 189, 'total=31.5', '13', 'Total de jogos'), 'won');
  assert.equal(d(r, 190, 'total=15.5', '12', 'Sinner total de jogos'), 'won'); // 16
  assert.equal(d(r, 191, 'total=15.5', '12', 'Alcaraz total de jogos'), 'lost'); // 15
  assert.equal(d(r, 187, 'hcp=-1.5', '1714', 'Handicap de jogos'), 'lost'); // 16-15
  assert.equal(d(r, 187, 'hcp=-1.5', '1715', 'Handicap de jogos'), 'won');
  assert.equal(d(r, 202, 'setnr=2', '5', '2.º set - vencedor'), 'won');
  assert.equal(d(r, 314, 'total=2.5', '12', 'Total de sets'), 'won');
  assert.equal(d(r, 188, 'hcp=-1.5', '1714', 'Handicap de sets'), 'lost');
});

test('tennis: a set not finished, a retirement, a tie-break market wait for the operator', () => {
  const live = betbyResult({ status: 'live', sport: 'tenis', home: 'A', away: 'B', home_score: 1, away_score: 0, period_scores: JSON.stringify([[6, 4], [3, 2]]) });
  assert.equal(d(live, 204, 'setnr=1|total=9.5', '12', '1.º set - total de jogos'), 'won'); // 1st set over
  assert.equal(d(live, 204, 'setnr=2|total=4.5', '12', '2.º set - total de jogos'), null); // still on
  const ret = betbyResult(ev({ sport: 'tenis', retired: 1, home_score: 1, away_score: 0, period_scores: JSON.stringify([[6, 4], [2, 1]]) }));
  assert.equal(d(ret, 189, 'total=20.5', '13', 'Total de jogos'), null);
  const r = betbyResult(ev({ sport: 'tenis', home_score: 2, away_score: 0, period_scores: JSON.stringify([[7, 6], [6, 3]]) }));
  assert.equal(d(r, 999, 'setnr=1', '74', '1.º set - tie-break'), null);
});

test('basketball: totals incl. overtime, quarters, halves, regular time after overtime', () => {
  const base = { sport: 'basquetebol', home: 'Lakers', away: 'Celtics' };
  const r = betbyResult(ev({ ...base, home_score: 100, away_score: 95, period_scores: JSON.stringify([[25, 20], [30, 25], [20, 30], [25, 20]]) }));
  assert.equal(d(r, 225, 'total=190.5', '12', 'Total (incl. prolongamento)'), 'won');
  assert.equal(d(r, 236, 'quarternr=1|total=44.5', '12', '1.º quarto - total'), 'won'); // 45
  assert.equal(d(r, 235, 'quarternr=3', '3', '3.º quarto - 1x2'), 'won');
  assert.equal(d(r, 68, 'total=99.5', '13', '1.ª parte - total'), 'lost'); // 100
  assert.equal(d(r, 66, 'hcp=-5.5', '1714', '1.ª parte - handicap'), 'won'); // 55-45
  assert.equal(d(r, 227, 'total=99.5', '12', 'Lakers total (incl. prolongamento)'), 'won');
  // Overtime: 1x2 regular time from the four quarters (a draw).
  const ot = betbyResult(ev({ ...base, home_score: 110, away_score: 105, wh_overtime: 1, period_scores: JSON.stringify([[25, 25], [25, 25], [25, 25], [25, 25], [10, 5]]) }));
  assert.equal(d(ot, 18, 'total=199.5', '12', 'Total'), 'won'); // 200 in regular time
  assert.equal(d(ot, 225, 'total=214.5', '12', 'Total (incl. prolongamento)'), 'won'); // 215
});

test('ice hockey periods, handball halves, volleyball set points, odd / even', () => {
  const h = betbyResult(ev({ sport: 'hoquei', home: 'A', away: 'B', home_score: 3, away_score: 2, period_scores: JSON.stringify([[1, 0], [1, 1], [1, 1]]) }));
  assert.equal(d(h, 446, 'periodnr=2|total=1.5', '12', '2.º período - total'), 'won');
  assert.equal(d(h, 26, '', '70', 'Ímpar/par'), 'won'); // 5 goals
  const a = betbyResult(ev({ sport: 'andebol', home: 'A', away: 'B', home_score: 30, away_score: 28, period_scores: JSON.stringify([[15, 14], [15, 14]]) }));
  assert.equal(d(a, 60, '', '1', '1.ª parte - 1x2'), 'won');
  const v = betbyResult(ev({ sport: 'voleibol', home: 'A', away: 'B', home_score: 3, away_score: 1, period_scores: JSON.stringify([[25, 20], [23, 25], [25, 18], [25, 22]]) }));
  assert.equal(d(v, 310, 'setnr=2|total=45.5', '12', '2.º set - total de pontos'), 'won'); // 48
  assert.equal(d(v, 312, 'total=180.5', '13', 'Total de pontos'), 'lost'); // 183
});

test('markets not about the score and unknown specifiers wait for the operator', () => {
  const r = betbyResult(ev({ sport: 'basquetebol', home: 'A', away: 'B', home_score: 90, away_score: 80, period_scores: JSON.stringify([[20, 20], [20, 20], [25, 20], [25, 20]]) }));
  assert.equal(d(r, 999, 'total=10.5|from=1|to=10', '12', 'Total de pontos 1-10'), null);
  assert.equal(d(r, 999, 'pointnr=20', '4', 'Corrida para 20 pontos'), null);
  assert.equal(d(r, 999, 'total=2.5', '12', 'Jogador X - assistências'), null);
  const dart = betbyResult(ev({ sport: 'dardos', home: 'A', away: 'B', home_score: 3, away_score: 1, period_scores: '[]' }));
  assert.equal(d(dart, 999, 'total=3.5', '12', 'Total de sets'), null);
});

test('tennis in play: total sets decided once the deciding set starts; a 2-0 ends it the other way', () => {
  const live = betbyResult({ status: 'live', sport: 'tenis', home: 'A', away: 'B', home_score: 1, away_score: 1, period_scores: JSON.stringify([[6, 4], [3, 6], [1, 0]]) });
  assert.equal(d(live, 999, 'total=2.5', '12', 'Total de sets'), 'won');
  assert.equal(d(live, 999, 'total=2.5', '13', 'Total de sets'), 'lost');
  const two = betbyResult({ status: 'live', sport: 'tenis', home: 'A', away: 'B', home_score: 1, away_score: 1, period_scores: JSON.stringify([[6, 4], [3, 6]]) });
  assert.equal(d(two, 999, 'total=2.5', '12', 'Total de sets'), null);
  const end = betbyResult(ev({ sport: 'tenis', home_score: 2, away_score: 0, period_scores: JSON.stringify([[6, 4], [6, 3]]) }));
  assert.equal(d(end, 999, 'total=2.5', '12', 'Total de sets'), 'lost');
  assert.equal(d(end, 999, 'total=2.5', '13', 'Total de sets'), 'won');
});

test('football corners and cards from the statistics: an over passed in play is won; the rest at the end', () => {
  const base = { sport: 'futebol', home: 'Benfica', away: 'Porto' };
  // 1st half (6): 5 corners so far.
  const h1 = betbyResult({ ...base, status: 'live', home_score: 0, away_score: 0, match_stats: JSON.stringify({ corners: [3, 2], yellow: [1, 0] }), red_home: 0, red_away: 0 }, 6);
  assert.equal(d(h1, 166, 'total=4.5', '12', 'Total de cantos'), 'won');
  assert.equal(d(h1, 166, 'total=4.5', '13', 'Total de cantos'), 'lost');
  assert.equal(d(h1, 166, 'total=8.5', '12', 'Total de cantos'), null); // not yet
  assert.equal(d(h1, 999, 'total=2.5', '12', 'Benfica total de cantos'), 'won');
  assert.equal(d(h1, 999, 'total=2.5', '12', 'Porto total de cantos'), null);
  assert.equal(d(h1, 999, 'total=4.5', '12', '1.ª parte - total de cantos'), 'won');
  assert.equal(d(h1, 999, '', '1', 'Cantos 1x2'), null);
  // Full time, regular time, final statistics: 9 corners, 3 yellows, no red.
  const ft = betbyResult({ ...base, status: 'finished', home_score: 1, away_score: 1, match_stats: JSON.stringify({ corners: [5, 4], yellow: [2, 1], final: true }), red_home: 0, red_away: 0 });
  assert.equal(d(ft, 166, 'total=9.5', '13', 'Total de cantos'), 'won');
  assert.equal(d(ft, 166, 'total=9.5', '12', 'Total de cantos'), 'lost');
  assert.equal(d(ft, 139, 'total=3.5', '13', 'Total de cartões'), 'won');
  // A red card: the exact count is the operator's; an over passed still pays.
  const red = betbyResult({ ...base, status: 'finished', home_score: 1, away_score: 1, match_stats: JSON.stringify({ corners: [5, 4], yellow: [2, 1], final: true }), red_home: 1, red_away: 0 });
  assert.equal(d(red, 139, 'total=4.5', '13', 'Total de cartões'), null);
  assert.equal(d(red, 139, 'total=3.5', '12', 'Total de cartões'), 'won');
  // Final statistics missing: an under waits.
  const noFinal = betbyResult({ ...base, status: 'finished', home_score: 1, away_score: 1, match_stats: JSON.stringify({ corners: [5, 4] }), red_home: 0, red_away: 0 });
  assert.equal(d(noFinal, 166, 'total=9.5', '13', 'Total de cantos'), null);
});

test('football timeline: markets by minute, the Nth goal / corner, races, corners 1x2 / handicap / halves', () => {
  const z = { y: [0, 0], r: [0, 0] };
  const ticks = [
    { t: 0, p: 1, s: [0, 0], c: [0, 0], ...z, u: 600 },
    { t: 610, p: 1, s: [1, 0], c: [0, 0], ...z, u: 1200 }, // goal Benfica 10:10
    { t: 1210, p: 1, s: [1, 0], c: [1, 0], ...z, u: 2000 }, // corner Benfica
    { t: 2010, p: 1, s: [1, 0], c: [1, 1], ...z, u: 2760 }, // corner Porto (1st half stoppage seen)
    { t: 2700, p: 1.5, s: [1, 0], c: [1, 1], ...z },
    { t: 2700, p: 2, s: [1, 0], c: [1, 1], ...z, u: 3700 },
    { t: 3710, p: 2, s: [1, 1], c: [1, 1], ...z, u: 4200 }, // goal Porto 61:50
    { t: 4210, p: 2, s: [1, 1], c: [2, 1], ...z, u: 5500 }, // corner Benfica 70:10
  ];
  const r = betbyResult({ sport: 'futebol', home: 'Benfica', away: 'Porto', status: 'finished', home_score: 1, away_score: 1,
    match_stats: JSON.stringify({ corners: [2, 1], yellow: [0, 0], final: true }), red_home: 0, red_away: 0, bb_ticks: JSON.stringify(ticks) });
  const L = (marketId, variant, outcomeId, group, label = '') => betbyDecide({ marketId, variant, outcomeId, group, label }, r);
  assert.equal(L(999, 'total=0.5|from=1|to=15', '12', 'Total de golos 1-15 min'), 'won');
  assert.equal(L(999, 'total=0.5|from=16|to=30', '12', 'Total de golos 16-30 min'), 'lost');
  assert.equal(L(999, 'total=0.5|from=60|to=69.59', '12', '10 min - total de golos 60-69.59'), 'won');
  assert.equal(L(592, 'total=0.5|from=60|to=69.59', '13', '10 min - total de cantos 60-69.59'), 'won'); // the corner came at 70:10
  assert.equal(L(8, 'goalnr=1', '6', '1.º golo', 'Benfica'), 'won');
  assert.equal(L(8, 'goalnr=2', '8', '2.º golo', 'Porto'), 'won');
  assert.equal(L(8, 'goalnr=3', '7', '3.º golo', 'nenhum'), 'won');
  assert.equal(L(8, 'goalnr=3', '6', '3.º golo', 'Benfica'), 'lost');
  assert.equal(L(162, 'cornernr=1', '6', '1.º canto', 'Benfica'), 'won');
  assert.equal(L(999, 'cornernr=2', '6', 'Corrida para 2 cantos', 'Benfica'), 'won');
  assert.equal(L(999, '', '1', 'Cantos 1x2'), 'won');
  assert.equal(L(999, 'hcp=-0.5', '1714', 'Handicap de cantos'), 'won');
  assert.equal(L(999, 'total=1.5', '12', '1.ª parte - total de cantos'), 'won');
  assert.equal(L(999, 'total=0.5', '13', '2.ª parte - total de cantos'), 'lost');
});

test('football timeline: a gap in our reads across the window, or a game first seen under way, waits', () => {
  const z = { y: [0, 0], r: [0, 0], c: [0, 0] };
  const gap = [{ t: 0, p: 1, s: [0, 0], ...z, u: 600 }, { t: 1500, p: 1, s: [1, 0], ...z, u: 2700 }]; // goal somewhere 10:00–25:00
  const r = betbyResult({ sport: 'futebol', home: 'A1', away: 'B1', status: 'finished', home_score: 1, away_score: 0, bb_ticks: JSON.stringify(gap) });
  assert.equal(betbyDecide({ marketId: 999, variant: 'total=0.5|from=1|to=15', outcomeId: '12', group: 'Total de golos 1-15 min', label: '' }, r), null);
  const late = [{ t: 1800, p: 1, s: [1, 0], ...z, u: 2700 }];
  const r2 = betbyResult({ sport: 'futebol', home: 'A1', away: 'B1', status: 'finished', home_score: 1, away_score: 0, bb_ticks: JSON.stringify(late) });
  assert.equal(betbyDecide({ marketId: 8, variant: 'goalnr=1', outcomeId: '6', group: '1.º golo', label: 'A1' }, r2), null);
});

test('penalty shootout markets from the shootout score', () => {
  const base = { sport: 'futebol', home: 'Alianza Lima', away: 'Universitario de Deportes', home_score: 1, away_score: 1, red_home: 0, red_away: 0, wh_overtime: 1 };
  const live = betbyResult({ ...base, status: 'live', match_stats: JSON.stringify({ pens: [5, 3] }) }, 50);
  assert.equal(d(live, 999, 'total=7.5', '12', 'Desempate por penáltis - total'), 'won');
  assert.equal(d(live, 999, 'total=4.5', '12', 'Desempate por penáltis - Alianza Lima total'), 'won');
  assert.equal(d(live, 999, '', '4', 'Desempate por penáltis - vencedor'), null); // not over yet
  const end = betbyResult({ ...base, status: 'finished', match_stats: JSON.stringify({ pens: [5, 4], final: true }) }, 120);
  assert.equal(d(end, 999, '', '4', 'Desempate por penáltis - vencedor'), 'won');
  assert.equal(d(end, 999, '', '5', 'Desempate por penáltis - vencedor'), 'lost');
  assert.equal(d(end, 999, 'total=9.5', '13', 'Desempate por penáltis - total'), 'won');
  assert.equal(d(end, 999, 'total=4.5', '13', 'Desempate por penáltis - Universitario de Deportes total'), 'won');
  assert.equal(d(end, 999, '', '70', 'Desempate por penáltis - Alianza Lima ímpar/par'), 'won');
  assert.equal(d(end, 999, 'penaltynr=5', '74', 'Desempate por penáltis - Alianza Lima penálti convertido'), null);
});
