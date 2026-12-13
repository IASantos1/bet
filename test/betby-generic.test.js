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
