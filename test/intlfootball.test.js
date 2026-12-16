import { test } from 'node:test';
import assert from 'node:assert/strict';
import { internationalOf } from '../server/intlfootball.js';
import { FOOTBALL_TREE } from '../server/winhouse.js';

test('the clubs\' FIFA Intercontinental Cup (and its earlier rounds) is in, under Internacional', () => {
  for (const n of ['FIFA Intercontinental Cup', 'FIFA Intercontinental Cup, Final', 'Intercontinental Cup', 'FIFA Derby of the Americas', 'FIFA Challenger Cup']) {
    assert.deepEqual(internationalOf(n), { name: 'FIFA Intercontinental Cup', region: 'World' }, n);
  }
  assert.equal(internationalOf('Intercontinental Cup Women'), null);
  assert.ok(FOOTBALL_TREE.find(([r]) => r === 'World')[1].includes('FIFA Intercontinental Cup'));
  assert.deepEqual(internationalOf('FIFA Club World Cup'), { name: 'FIFA Club World Cup', region: 'World' });
});
