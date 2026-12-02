// Static option lists for the profile form.

export const ZODIAC = [
  ['aries', '♈ Aries'], ['taurus', '♉ Taurus'], ['gemini', '♊ Gemini'],
  ['cancer', '♋ Cancer'], ['leo', '♌ Leo'], ['virgo', '♍ Virgo'],
  ['libra', '♎ Libra'], ['scorpio', '♏ Scorpio'], ['sagittarius', '♐ Sagittarius'],
  ['capricorn', '♑ Capricorn'], ['aquarius', '♒ Aquarius'], ['pisces', '♓ Pisces'],
];

export const LISTEN_TIMES = [
  ['morning', 'Morning (5–9)'],
  ['daytime', 'Daytime (9–17)'],
  ['evening', 'Evening (17–22)'],
  ['night', 'Night (22–5)'],
  ['all-day', 'All day long'],
];

export const LISTEN_PHRASE = {
  morning: 'in the morning',
  daytime: 'during the day',
  evening: 'in the evening',
  night: 'at night',
  'all-day': 'all day long',
};

export const SPOTIFY_LAUNCH_YEAR = 2008;


const CODES = (
  'AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ ' +
  'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM ' +
  'FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE ' +
  'JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN ' +
  'MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS ' +
  'PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TK ' +
  'TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'
).split(' ');

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
export const COUNTRIES = CODES
  .map((code) => [code, regionNames.of(code)])
  .sort((a, b) => a[1].localeCompare(b[1]));
export const COUNTRY_NAME = Object.fromEntries(COUNTRIES);

// Suggestions only: people can type any city.
export const CITIES = [
  'Amsterdam', 'Athens', 'Atlanta', 'Auckland', 'Austin', 'Bangkok', 'Barcelona', 'Beijing', 'Berlin',
  'Bogotá', 'Boston', 'Brisbane', 'Brussels', 'Bucharest', 'Budapest', 'Buenos Aires', 'Cairo',
  'Cape Town', 'Chicago', 'Cologne', 'Copenhagen', 'Dallas', 'Delhi', 'Denver', 'Dubai', 'Dublin',
  'Edinburgh', 'Frankfurt', 'Gothenburg', 'Hamburg', 'Helsinki', 'Hong Kong', 'Houston', 'Istanbul',
  'Jakarta', 'Johannesburg', 'Kraków', 'Kyiv', 'Lagos', 'Lima', 'Lisbon', 'London', 'Los Angeles',
  'Lyon', 'Madrid', 'Manchester', 'Manila', 'Marseille', 'Melbourne', 'Mexico City', 'Miami', 'Milan',
  'Montreal', 'Mumbai', 'Munich', 'Nairobi', 'New York', 'Oslo', 'Paris', 'Philadelphia', 'Porto',
  'Prague', 'Rio de Janeiro', 'Rome', 'Rotterdam', 'San Francisco', 'Santiago', 'São Paulo', 'Seattle',
  'Seoul', 'Singapore', 'Stockholm', 'Sydney', 'Taipei', 'Tokyo', 'Toronto', 'Vancouver', 'Vienna',
  'Warsaw', 'Zurich', 'Aarhus', 'Odense', 'Aalborg', 'Malmö', 'Bergen',
];

export function cityKey(city) {
  return String(city || '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

// Top genres, as Spotify names them (e.g. in Wrapped). Spotify has thousands of tiny genres and no longer
// offers a list through its API, so this is a fixed list of common ones. Keys are Spotify's own lowercase names.
export const GENRE_GROUPS = [
  ['Pop', ['pop', 'dance pop', 'indie pop', 'art pop', 'electropop', 'synthpop', 'dream pop', 'bedroom pop', 'hyperpop',
    'alt z', 'chamber pop', 'k-pop', 'j-pop', 'latin pop', 'danish pop', 'swedish pop', 'norwegian pop', 'german pop',
    'french pop', 'italian pop', 'spanish pop', 'dutch pop', 'uk pop', 'schlager', 'show tunes']],
  ['Rock', ['rock', 'alternative rock', 'indie rock', 'modern rock', 'classic rock', 'hard rock', 'soft rock', 'garage rock',
    'psychedelic rock', 'progressive rock', 'folk rock', 'post-punk', 'punk', 'pop punk', 'emo', 'grunge', 'shoegaze',
    'new wave', 'permanent wave', 'britpop']],
  ['Metal', ['metal', 'heavy metal', 'alternative metal', 'nu metal', 'metalcore', 'death metal', 'black metal', 'doom metal']],
  ['Hip hop and rap', ['hip hop', 'rap', 'pop rap', 'trap', 'melodic rap', 'conscious hip hop', 'east coast hip hop',
    'west coast rap', 'southern hip hop', 'uk hip hop', 'drill', 'uk drill', 'grime', 'german hip hop', 'french hip hop',
    'danish hip hop', 'swedish hip hop']],
  ['R&B, soul and funk', ['r&b', 'contemporary r&b', 'alternative r&b', 'neo soul', 'soul', 'funk', 'disco', 'motown', 'gospel']],
  ['Electronic and dance', ['electronic', 'edm', 'house', 'deep house', 'tech house', 'progressive house', 'techno',
    'melodic techno', 'trance', 'drum and bass', 'dubstep', 'uk garage', 'big room', 'electro', 'ambient', 'downtempo',
    'trip hop', 'lo-fi beats', 'chillwave', 'synthwave', 'idm']],
  ['Folk, country and singer-songwriter', ['indie folk', 'folk', 'singer-songwriter', 'americana', 'country',
    'contemporary country', 'country pop', 'bluegrass']],
  ['Latin', ['latin', 'reggaeton', 'urbano latino', 'trap latino', 'bachata', 'salsa', 'cumbia', 'regional mexican',
    'corridos tumbados', 'sertanejo', 'mpb', 'funk carioca']],
  ['African and Caribbean', ['afrobeats', 'afropop', 'amapiano', 'dancehall', 'reggae']],
  ['Jazz, blues and classical', ['jazz', 'contemporary jazz', 'smooth jazz', 'blues', 'classical', 'orchestral',
    'neoclassical', 'opera']],
  ['Film, games and more', ['soundtrack', 'video game music', 'anime', 'worship', "children's music", 'comedy']],
];
export const GENRES = GENRE_GROUPS.flatMap(([, list]) => list);
export const GENRE_SET = new Set(GENRES);
// "dance pop" -> "Dance Pop", "r&b" -> "R&B"
export const genreLabel = (g) => g.replace(/(^|[\s-])([a-z])/g, (m, sep, c) => sep + c.toUpperCase()).replace(/R&b/g, 'R&B').replace(/^Edm$/, 'EDM').replace(/^Idm$/, 'IDM').replace(/^Mpb$/, 'MPB').replace(/^Uk /, 'UK ').replace(/^K-pop$/, 'K-Pop').replace(/^J-pop$/, 'J-Pop');
export const MAX_GENRES = 5;
