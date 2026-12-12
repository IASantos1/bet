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
