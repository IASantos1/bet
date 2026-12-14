// Early Win (promotions.js earlyPayout): the football games that offer it — a big league (tier 1: the top
// five, Liga Portugal, Brasileirão, the UEFA cups, the World Cup / Euro…) or a big club playing (Benfica,
// Real Madrid, Manchester City… in a cup or a smaller league). Before kick-off only.
import { leagueTier } from './leagues.js';
import { isBigTeam } from './featured.js';

/** Does this game offer Early Win? `e`: { sport, competition, home, away, status }. */
export const earlyWinGame = (e) => e?.sport === 'futebol' && e.status === 'scheduled'
  && (leagueTier(e.sport, e.competition) === 1 || isBigTeam(e.home) || isBigTeam(e.away));
