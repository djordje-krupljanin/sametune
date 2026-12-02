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
