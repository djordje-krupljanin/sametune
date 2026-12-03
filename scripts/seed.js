// Creates fake users with both profiles filled in so you can try matching locally.
// Usage: npm run seed            (40 users)
//        npm run seed -- 500     (any number)
import { createFakeUser, rng, FAKE_ARTISTS } from '../src/dev.js';
import { saveProfile, getTopArtists, confirmUser } from '../src/users.js';
import { findMatchesFor } from '../src/matching.js';
import { ZODIAC, LISTEN_TIMES, cityKey } from '../src/data.js';

const count = Number(process.argv[2] || 40);
const rand = rng(42);
const pick = (list) => list[Math.floor(rand() * list.length)];

const PLACES = [
  ['Copenhagen', 'DK'], ['Copenhagen', 'DK'], ['Århus', 'DK'], ['Berlin', 'DE'],
  ['London', 'GB'], ['Amsterdam', 'NL'], ['Stockholm', 'SE'],
];
// A small pool, so fake users share genres often enough to see it in the match reasons
const SEED_GENRES = ['indie pop', 'alternative rock', 'hip hop', 'electronica', 'art pop', 'r&b', 'shoegaze', 'techno'];
const HANDLES = ['luna', 'max', 'freja', 'noah', 'ida', 'oscar', 'alma', 'emil', 'clara', 'felix', 'nora', 'leo'];

const ids = [];
for (let i = 0; i < count; i++) {
  const handle = `${pick(HANDLES)}.${String(1000 + i)}`;
  const user = createFakeUser(handle, rand);
  confirmUser(user.id);
  const top = getTopArtists(user.id);
  const [city, country] = pick(PLACES);
  const [twinCity, twinCountry] = pick(PLACES);
  const ageMin = 20 + Math.floor(rand() * 12);
  saveProfile(user.id, {
    city,
    city_key: cityKey(city),
    country,
    birth_year: 1988 + Math.floor(rand() * 18),
    zodiac: pick(ZODIAC)[0],
    listen_time: pick(LISTEN_TIMES)[0],
    since_year: 2012 + Math.floor(rand() * 9),
    email: null,
    notify_email: false,
    // Two thirds give 1-5 top genres, the rest none (genres are optional)
    genres: rand() < 0.67 ? [...new Set(Array.from({ length: 1 + Math.floor(rand() * 5) }, () => pick(SEED_GENRES)))] : [],
    fav: top[Math.floor(rand() * 3)],
    // Two thirds describe a soulmate (it's optional), the rest leave it empty
    twin: rand() < 0.34 ? {} : {
      ...(rand() < 0.5 ? { city: twinCity, city_key: cityKey(twinCity), country: twinCountry } : {}),
      age_min: ageMin,
      age_max: ageMin + 6 + Math.floor(rand() * 6),
      zodiac: rand() < 0.3 ? pick(ZODIAC)[0] : null,
      listen_time: pick(LISTEN_TIMES)[0],
      since_year: rand() < 0.3 ? 2012 + Math.floor(rand() * 9) : null,
      artist: pick(FAKE_ARTISTS),
    },
  });
  ids.push(user.id);
}

let total = 0;
for (const id of ids) total += findMatchesFor(id, { notify: false }).length;
console.log(`Seeded ${count} fake users and found ${total} matches between them.`);
