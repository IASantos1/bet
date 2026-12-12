import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leagueBlock, leagueReason } from '../server/betbyfeed.js';
import { tourLabel } from '../server/tennistours.js';

test('BETBY tennis: every ATP / WTA / Challenger tournament comes in (even with a WinHouse tennis list), UTR / ITF stay out', () => {
  const block = leagueBlock({ tennisLeagues: 'World Tennis. Darwin' });
  const why = (competition) => leagueReason({ sport: 'tenis', competition, home: 'A B', away: 'C D' }, block);
  for (const c of ['ATP Challenger. Copenhagen, Denmark Men Singles', 'ATP Challenger. La Paz, Bolivia Men Doubles', 'ATP. Next Gen ATP Finals', 'Challenger. Trnava 2']) assert.equal(why(c), null, c);
  assert.equal(why('UTR Pro Series Men'), 'liga fora da lista');
  // Sidebar names, as on the other sportsbooks.
  assert.equal(tourLabel('ATP Challenger. Rio de Janeiro, Brazil Men Doubles'), 'Rio de Janeiro Challenger - Pares');
  assert.equal(tourLabel('ATP Challenger. Monastir 3, Tunisia Men Singles'), 'Monastir 3 Challenger');
});

test('BETBY women\'s tennis on the tours comes in (WTA, Grand Slam women\'s draws, also as competition winners); ITF women stays out', async () => {
  const { wanted } = await import('../server/betbyfeed.js');
  const dict = { sports: { 5: { name: 'Tennis' } }, categories: { G: { name: 'Grand Slam' }, I: { name: 'ITF Women' }, W: { name: 'WTA' } }, tournaments: { AO: { name: 'Australian Open, Women' }, M: { name: 'Monastir' }, D: { name: 'Doha, Qatar' } } };
  const block = leagueBlock({});
  const t = Date.now();
  const out = (c, tr) => wanted({ id: 'o', desc: { type: 'tournament', sport: '5', category: c, tournament: tr, scheduled: t / 1000 + 100 * 86400 } }, dict, t, block);
  assert.ok(out('G', 'AO'));
  assert.equal(out('I', 'M'), null);
  const match = wanted({ id: 'm', state: { status: 0 }, desc: { type: 'match', sport: '5', category: 'W', tournament: 'D', scheduled: t / 1000 + 86400, competitors: [{ name: 'Swiatek I. (W)' }, { name: 'Gauff C. (W)' }] } }, dict, t, block);
  assert.ok(match);
});
