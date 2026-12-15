// Team photos (public/img/teams/<slug>.jpg): shared by the site's match banners (app.js) and the server's
// Instagram banners (server/igcontent.js), so both pick the same picture.
// The home team's photo as the banner background (public/img/teams/<slug>.jpg); the stadium otherwise. Matched
// on the exact name once club prefixes/suffixes are dropped, so "Manchester City", women's or youth sides never
// borrow another club's photo.
export const TEAM_PHOTO = {
  'man-united': ['manchester united', 'man united', 'man utd', 'manchester utd'],
  'rb-leipzig': ['rb leipzig', 'leipzig', 'rasenballsport leipzig'],
  sevilla: ['sevilla'],
  atalanta: ['atalanta'],
  napoli: ['napoli'],
  roma: ['roma'],
  betis: ['real betis', 'betis', 'real betis balompie'],
  chelsea: ['chelsea'],
  tottenham: ['tottenham', 'tottenham hotspur', 'spurs'],
  juventus: ['juventus', 'juve'],
  frankfurt: ['eintracht frankfurt', 'frankfurt', 'e frankfurt', 'eintr frankfurt'],
  arsenal: ['arsenal'],
  lille: ['lille', 'losc', 'losc lille', 'lille osc'],
  lyon: ['lyon', 'olympique lyonnais', 'olympique lyon', 'ol lyon'],
  'real-madrid': ['real madrid', 'real madrid cf'],
  barcelona: ['barcelona', 'barca'],
  leverkusen: ['bayer leverkusen', 'leverkusen', 'bayer 04 leverkusen', 'b leverkusen'],
  atletico: ['atletico madrid', 'atletico de madrid', 'atl madrid', 'club atletico de madrid'],
  liverpool: ['liverpool'],
  osasuna: ['osasuna', 'ca osasuna', 'club atletico osasuna'],
  malaga: ['malaga', 'malaga club de futbol'],
  mallorca: ['mallorca', 'rcd mallorca', 'real mallorca'],
  cordoba: ['cordoba', 'cordoba club de futbol'],
  rayo: ['rayo vallecano', 'rayo', 'rayo vallecano de madrid'],
  'aston-villa': ['aston villa', 'a villa'],
  marseille: ['marseille', 'olympique marseille', 'olympique de marseille'],
  psv: ['psv', 'psv eindhoven'],
  dortmund: ['borussia dortmund', 'dortmund', 'bvb', 'b dortmund'],
  elche: ['elche', 'elche club de futbol'],
  benfica: ['benfica', 'sl benfica', 'sport lisboa e benfica', 's l benfica'],
  milan: ['milan', 'associazione calcio milan'],
  porto: ['porto', 'futebol clube do porto'],
  braga: ['braga', 'sporting braga', 'sporting clube de braga', 's braga'],
  sporting: ['sporting', 'sporting cp', 'sporting lisbon', 'sporting lisboa', 'sporting clube de portugal'],
  'man-city': ['manchester city', 'man city', 'manchester c'],
  villarreal: ['villarreal', 'villarreal club de futbol'],
  bayern: ['bayern', 'bayern munich', 'bayern munchen', 'bayern muenchen', 'bayern de munique', 'bayern munique'],
  'crystal-palace': ['crystal palace', 'crystal palace london'],
  alaves: ['alaves', 'deportivo alaves', 'd alaves', 'dep alaves'],
  levante: ['levante', 'levante ud', 'levante union deportiva'],
  girona: ['girona', 'girona futbol club'],
};
// Other clubs that share a photo club's name once "fc/sc…" is dropped (Barcelona SC is Ecuadorian).
const PHOTO_NOT = new Set(['barcelona sc', 'barcelona s c', 'barcelona guayaquil']);
// Clubs with more than one photo (lyon.jpg, lyon-2.jpg…): each game always gets the same one, picked from its id.
const PHOTO_VARIANTS = { lyon: 2, sevilla: 3 };
const teamKey = (n) => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ')
  .split(/\s+/).filter((w) => w && !/^(fc|cf|ac|afc|ssc|sc|as|bc|calcio)$/.test(w)).join(' ');
const PHOTO_BY_NAME = new Map(Object.entries(TEAM_PHOTO).flatMap(([slug, names]) => names.map((n) => [n, slug])));
export const teamPhoto = (e, side) => {
  const raw = (n) => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const name = e[side], short = e[`${side}Short`];
  if (PHOTO_NOT.has(raw(name)) || PHOTO_NOT.has(raw(short))) return null;
  const slug = PHOTO_BY_NAME.get(teamKey(name)) || PHOTO_BY_NAME.get(teamKey(short));
  if (!slug) return null;
  const n = PHOTO_VARIANTS[slug] || 1;
  const i = n > 1 ? [...String(e.id)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0) % n : 0;
  return i ? `${slug}-${i + 1}` : slug;
};
