import fs from 'node:fs';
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

export function cityKey(city) {
  return String(city || '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const readJson = (file) => JSON.parse(fs.readFileSync(new URL(file, import.meta.url), 'utf8'));
// For searching only: also finds "Århus" when someone types "Aarhus" (Danish/Norwegian å = aa)
const searchKey = (s) => cityKey(s).replace(/aa/g, 'a').replace(/ø/g, 'o').replace(/æ/g, 'ae');

// ---------- Cities ----------
// Every city with 50,000+ people, with its country, biggest first. From GeoNames (geonames.org, CC BY 4.0).
// People pick the closest big city and the country follows from it.
const CITY_LIST = readJson('./cities.json').map(([name, country]) => ({
  name, country, label: `${name}, ${COUNTRY_NAME[country] || country}`, key: searchKey(name),
}));
const CITY_BY_LABEL = new Map(CITY_LIST.map((c) => [c.label.toLowerCase(), c]));

// Up to `limit` cities whose name starts with (or else contains) the search text, biggest first
export function searchCities(q, limit = 8) {
  const k = searchKey(q);
  if (k.length < 2) return [];
  const starts = CITY_LIST.filter((c) => c.key.startsWith(k));
  const rest = starts.length >= limit ? [] : CITY_LIST.filter((c) => !c.key.startsWith(k) && c.key.includes(k));
  return [...starts, ...rest].slice(0, limit).map(({ name, country, label }) => ({ name, country, label }));
}

// "Copenhagen, Denmark" (as picked from the suggestions) -> { name, country }. A bare city name works
// too and gets the biggest city with that name. null if it isn't in the list.
export function findCity(text) {
  const t = String(text || '').trim().replace(/\s+/g, ' ');
  if (!t) return null;
  const exact = CITY_BY_LABEL.get(t.toLowerCase());
  if (exact) return { name: exact.name, country: exact.country, label: exact.label };
  const k = searchKey(t);
  const byName = CITY_LIST.find((c) => c.key === k);
  return byName ? { name: byName.name, country: byName.country, label: byName.label } : null;
}

export const cityLabel = (name, country) => (name ? (country ? `${name}, ${COUNTRY_NAME[country] || country}` : name) : '');

// ---------- Top genres ----------
// Spotify's own genre names (about 6,300, most listened first), from "Every Noise at Once"
// (everynoise.com), which catalogued them. Spotify no longer offers a genre list through its API.
export const GENRES = readJson('./genres.json');
export const GENRE_SET = new Set(GENRES);
export const MAX_GENRES = 5;

export function searchGenres(q, limit = 10) {
  const k = String(q || '').trim().toLowerCase();
  if (k.length < 2) return [];
  const starts = GENRES.filter((g) => g.startsWith(k) || g.includes(' ' + k));
  const rest = starts.length >= limit ? [] : GENRES.filter((g) => g.includes(k) && !starts.includes(g));
  return [...starts, ...rest].slice(0, limit);
}
