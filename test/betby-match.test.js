// BETBY name matching (betby-match.js): the scorer that lines our games up with BETBY events for the player
// markets. Club prefixes/suffixes, added cities, transliterations and one-letter spelling slips still match;
// genuinely different clubs do not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreTeams, sameTeam, SPORT_ID } from '../server/betby-match.js';

test('team-name matching: club prefixes/suffixes, added cities and transliterated names still match', () => {
  assert.ok(sameTeam('Gence', 'Gence BC'));
  assert.ok(sameTeam('Zemun', 'FK Zemun'));
  assert.ok(sameTeam('Utebo', 'Utebo FC'));
  assert.ok(sameTeam('Sabadell', 'CE Sabadell FC'));
  assert.ok(sameTeam('Besiktas', 'Besiktas'));
  assert.ok(sameTeam('Real Union', 'Real Union de Irun'));
  assert.ok(sameTeam('Radnicki 1923', 'FK Radnicki 1923 Kragujevac'));
  assert.ok(sameTeam('Kolossos Rodou', 'BC Kolossos Rhodes'));
  assert.ok(sameTeam('Capital City Go-Go', 'Capital City GO-GO'));
  // Different clubs that merely share a city must NOT match on their own.
  assert.ok(!sameTeam('Real Madrid', 'Atletico Madrid'));
  assert.ok(!sameTeam('Sporting', 'Benfica'));
});

test('scoreTeams: a confident match scores higher than a weak one, non-matches near zero', () => {
  assert.ok(scoreTeams('Benfica', 'SL Benfica') >= 0.6);
  assert.ok(scoreTeams('Benfica', 'SL Benfica') > scoreTeams('Real Madrid', 'Atletico Madrid'));
  assert.ok(scoreTeams('Sporting', 'Benfica') < 0.5);
});

test('team-name matching: Greek/Polish club prefixes and one-letter spelling slips still match', () => {
  // The "AO" prefix plus a single-letter transliteration slip ("ss" vs "s").
  assert.ok(sameTeam('Vrilissiakos', 'AO Vrilisiakos'));
  assert.ok(sameTeam('AO Dymis', 'Dymis'));
  assert.ok(sameTeam('AZS Uniwersytet Gdansk', 'AZS Uniwersytet Gdansk'));
  assert.ok(sameTeam('Kifisias', 'GS Kifisias'));
  // But a one-letter tolerance must NOT fuse two genuinely different clubs/short words.
  assert.ok(!sameTeam('Real Madrid', 'Atletico Madrid'));
  assert.ok(!sameTeam('Porto', 'Parto')); // short words (<6): no fuzzy, stay apart
  assert.ok(!sameTeam('Sporting', 'Benfica'));
});

test('SPORT_ID maps our slugs to the provider ids', () => {
  assert.equal(SPORT_ID.futebol, '1');
  assert.equal(SPORT_ID.basquetebol, '2');
  assert.equal(SPORT_ID.tenis, '5');
  assert.equal(SPORT_ID.criquete, '21');
});
