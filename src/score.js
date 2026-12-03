// Pure scoring functions (0–100). Both searches run for every pair:
//
//   scorePair   → "someone like me": all about music taste. Compared with my own profile.
//   scoreWanted → "someone I describe": compared with the soulmate I described (optional; once started,
//                 city, age, star sign and top genres are needed, the rest is optional "any")
//
// "Someone like me" (out of 100):
//   Music ................. up to 80
//     shared artists ...... 8 each, max 40 (at least one shared artist is always needed)
//     favourite artist .... +15 the same / +8 one has the other's favourite in their list
//     same-genre artists .. +3 each, max 12: artists you don't share, but in the same main genre
//     shared top genres ... +4 each, max 12
//     similar top genres .. +1 each, max 3: not the same, but the same main genre (indie pop ~ synth pop)
//   Where you live ........ 10 same city / 5 same country
//   Age ................... 10 within 3 years / 7 within 7 / 4 within 12
//   (When you listen, since when on Spotify and star sign don't count here.)
//
// "Someone I describe" (points earned / points possible, only for what was filled in):
//   Artists 40, location 25, age 10, listening time 10, on Spotify since 10, star sign 5,
//   top genres I asked for 10 (5 per genre they also have).
import { COUNTRY_NAME, LISTEN_PHRASE, ZODIAC } from './data.js';

const ZODIAC_NAME = Object.fromEntries(ZODIAC.map(([k, label]) => [k, label.split(' ')[1]]));

// ---------- Safety rule: who may be matched at all, by age ----------
// The younger person decides how big the age gap may be. Under-18s only ever see under-18s, close in age.
// For adults it's generous: SameTune connects people through music taste.
export const AGE_GAP_RULES = [
  // [younger person is under this age, max gap in years]
  [18, 2],
  [20, 4],
  [25, 8],
  [30, 12],
  [40, 18],
  [Infinity, 25],
];
export const MAX_AGE_GAP = AGE_GAP_RULES.at(-1)[1];

export function maxAgeGap(youngerAge) {
  return AGE_GAP_RULES.find(([under]) => youngerAge < under)[1];
}

export function agesCompatible(birthYearA, birthYearB, year = new Date().getFullYear()) {
  const a = year - birthYearA;
  const b = year - birthYearB;
  const younger = Math.min(a, b);
  const older = Math.max(a, b);
  if (younger < 18 && older >= 18) return false;
  return older - younger <= maxAgeGap(younger);
}

function sharedArtists(a, b) {
  return [...a.artists.keys()].filter((id) => b.artists.has(id));
}

// Top genres are stored comma-separated (up to 5)
const genreList = (user) => (user.genres ? String(user.genres).split(',').filter(Boolean) : []);
export function sharedGenres(a, b) {
  const theirs = new Set(genreList(b));
  return genreList(a).filter((g) => theirs.has(g));
}

// ---------- Main genres ----------
// Spotify has thousands of genre names ("indie pop", "deep house", "k-pop"…). Each belongs to one or more
// main genres, found by the words in its name. Genres with the same main genre are "similar".
const MAIN_GENRES = [
  ['hip hop', ['hip hop', 'rap', 'trap', 'drill', 'grime', 'boom bap']],
  ['electronic', ['electronic', 'electronica', 'edm', 'house', 'techno', 'trance', 'dubstep', 'drum and bass', 'dnb',
    'electro', 'ambient', 'idm', 'garage', 'breakbeat', 'downtempo', 'synthwave', 'hardstyle', 'jungle', 'dance']],
  ['metal', ['metal', 'metalcore', 'deathcore', 'djent', 'grindcore']],
  ['punk', ['punk', 'hardcore', 'emo', 'screamo']],
  ['rock', ['rock', 'grunge', 'shoegaze', 'britpop']],
  ['r&b and soul', ['r&b', 'rnb', 'soul', 'funk', 'disco', 'motown']],
  ['jazz', ['jazz', 'bebop', 'swing']],
  ['classical', ['classical', 'orchestra', 'orchestral', 'baroque', 'opera', 'choral', 'chamber']],
  ['country', ['country', 'americana', 'bluegrass']],
  ['folk', ['folk', 'singer-songwriter', 'acoustic']],
  ['latin', ['latin', 'reggaeton', 'salsa', 'bachata', 'cumbia', 'tango', 'samba', 'bossa nova', 'sertanejo', 'urbano', 'corrido']],
  ['reggae', ['reggae', 'dancehall', 'ska', 'dub']],
  ['blues', ['blues']],
  ['pop', ['pop']],
  ['indie', ['indie']],
];
const mainCache = new Map();
export function mainGenres(genre) {
  const g = String(genre || '').toLowerCase();
  if (!mainCache.has(g)) {
    const words = ` ${g.replace(/-/g, ' ')} `;
    mainCache.set(g, new Set(MAIN_GENRES
      .filter(([, keys]) => keys.some((k) => words.includes(` ${k.replace(/-/g, ' ')} `)))
      .map(([main]) => main)));
  }
  return mainCache.get(g);
}
const mainOf = (genres) => new Set(genres.flatMap((g) => [...mainGenres(g)]));
const overlaps = (set, other) => [...set].some((x) => other.has(x));

// Top genres that aren't the same but share a main genre, counted from both sides (the smaller count,
// so a+b scores like b+a). Returns the count and the main genres they share.
function similarGenres(a, b) {
  const ga = genreList(a);
  const gb = genreList(b);
  const onlyA = ga.filter((g) => !gb.includes(g));
  const onlyB = gb.filter((g) => !ga.includes(g));
  const mainA = mainOf(onlyA);
  const mainB = mainOf(onlyB);
  const count = Math.min(onlyA.filter((g) => overlaps(mainGenres(g), mainB)).length,
    onlyB.filter((g) => overlaps(mainGenres(g), mainA)).length);
  return { count, mains: [...mainA].filter((m) => mainB.has(m)) };
}

// Artists the two don't share, but in the same main genre (where Spotify told us the artist's genres),
// counted from both sides like similarGenres
function sameGenreArtists(a, b, shared) {
  const own = (p) => [...p.artists.keys()].filter((id) => !shared.includes(id) && p.artistGenres?.has(id));
  const mainsOf = (p, id) => mainOf(p.artistGenres.get(id));
  const ownA = own(a);
  const ownB = own(b);
  if (!ownA.length || !ownB.length) return 0;
  const allA = new Set(ownA.flatMap((id) => [...mainsOf(a, id)]));
  const allB = new Set(ownB.flatMap((id) => [...mainsOf(b, id)]));
  return Math.min(ownA.filter((id) => overlaps(mainsOf(a, id), allB)).length,
    ownB.filter((id) => overlaps(mainsOf(b, id), allA)).length);
}

function sharedText(shared, artists) {
  const names = shared.slice(0, 5).map((id) => artists.get(id));
  const more = shared.length > 5 ? ` +${shared.length - 5} more` : '';
  return `${shared.length} shared artist${shared.length === 1 ? '' : 's'}: ${names.join(', ')}${more}`;
}

// "Someone like me": symmetric comparison of two profiles, mostly about music.
// a / b: user rows plus `artists`, a Map of artist_id -> name (ordered by preference), and optionally
// `artistGenres`, a Map of artist_id -> [Spotify genres]
export function scorePair(a, b) {
  const shared = sharedArtists(a, b);
  if (shared.length === 0) return { score: 0, reasons: [] };

  const reasons = [sharedText(shared, a.artists)];
  let music = Math.min(40, shared.length * 8);
  if (a.fav_artist_id && a.fav_artist_id === b.fav_artist_id) {
    music += 15;
    reasons.push(`Same favourite artist: ${a.artists.get(a.fav_artist_id)}`);
  } else if ((a.fav_artist_id && b.artists.has(a.fav_artist_id)) || (b.fav_artist_id && a.artists.has(b.fav_artist_id))) {
    music += 8;
    reasons.push("One of you listens to the other's favourite artist");
  }
  const sameGenre = sameGenreArtists(a, b, shared);
  if (sameGenre) {
    music += Math.min(12, sameGenre * 3);
    reasons.push(`${sameGenre} more artist${sameGenre === 1 ? '' : 's'} in the same genres`);
  }
  const genres = sharedGenres(a, b);
  if (genres.length) {
    music += Math.min(12, genres.length * 4);
    reasons.push(`${genres.length} shared top genre${genres.length === 1 ? '' : 's'}: ${genres.join(', ')}`);
  }
  const similar = similarGenres(a, b);
  if (similar.count) {
    music += Math.min(3, similar.count);
    reasons.push(`Similar genres: ${similar.mains.join(', ')}`);
  }
  let score = Math.min(80, music);

  if (a.country && a.country === b.country) {
    if (a.city_key && a.city_key === b.city_key) {
      score += 10;
      reasons.push(`Both live in ${a.city}`);
    } else {
      score += 5;
      reasons.push(`Both live in ${COUNTRY_NAME[a.country] || a.country}`);
    }
  }

  const ageGap = Math.abs(a.birth_year - b.birth_year);
  if (ageGap === 0) { score += 10; reasons.push('Same age'); }
  else if (ageGap <= 3) { score += 10; reasons.push('Less than 4 years apart in age'); }
  else if (ageGap <= 7) { score += 7; reasons.push('Less than 8 years apart in age'); }
  else if (ageGap <= 12) { score += 4; reasons.push('Less than 13 years apart in age'); }

  return { score: Math.min(100, score), reasons };
}

// "The soulmate I describe": how well does candidate `c` fit the soulmate profile of `me`?
// Criteria left on "any" (null) don't count, so the score is points earned / points possible.
// Did this person describe a soulmate at all? Without any criterion, the described search is off.
export const describesSoulmate = (me) => Boolean(me.twin_city_key || me.twin_age_min != null || me.twin_age_max != null
  || me.twin_listen_time || me.twin_since_year != null || me.twin_zodiac || me.twin_artist_id || me.twin_genres);

export function scoreWanted(me, c, year = new Date().getFullYear()) {
  if (!describesSoulmate(me)) return { score: 0, reasons: [] };
  const shared = sharedArtists(me, c);
  const twinArtist = me.twin_artist_id;
  const hasTwinArtist = Boolean(twinArtist && c.artists.has(twinArtist));
  if (!shared.length && !hasTwinArtist) return { score: 0, reasons: [] };

  const reasons = [];
  let earned = 0;
  let possible = 40;

  // Artists
  let artistPts = Math.min(20, shared.length * 4);
  if (twinArtist) {
    if (c.fav_artist_id === twinArtist) {
      artistPts += 20;
      reasons.push(`${me.twin_artist_name} is their favourite artist`);
    } else if (hasTwinArtist) {
      artistPts += 15;
      reasons.push(`Has ${me.twin_artist_name} in their top artists`);
    }
  } else if (me.fav_artist_id && c.artists.has(me.fav_artist_id)) {
    artistPts += c.fav_artist_id === me.fav_artist_id ? 20 : 10;
    reasons.push(c.fav_artist_id === me.fav_artist_id ? 'Same favourite artist' : 'Has your favourite artist in their top artists');
  }
  if (shared.length) reasons.push(sharedText(shared, me.artists));
  earned += Math.min(40, artistPts);

  // Location: where they live, compared with the city I asked for
  if (me.twin_city_key) {
    possible += 25;
    if (c.city_key === me.twin_city_key && c.country === me.twin_country) {
      earned += 25;
      reasons.push(`Lives in ${c.city}`);
    } else if (me.twin_country && c.country === me.twin_country) {
      earned += 10;
      reasons.push(`Lives in ${COUNTRY_NAME[c.country] || c.country}`);
    }
  }

  // Age range
  if (me.twin_age_min != null || me.twin_age_max != null) {
    possible += 10;
    const age = year - c.birth_year;
    const lo = me.twin_age_min ?? 0;
    const hi = me.twin_age_max ?? 200;
    if (age >= lo && age <= hi) {
      earned += 10;
      reasons.push(`Is ${age}: in the age range you asked for`);
    } else if (age >= lo - 2 && age <= hi + 2) {
      earned += 4;
      reasons.push(`Is ${age}: just outside the age range you asked for`);
    }
  }

  if (me.twin_listen_time) {
    possible += 10;
    if (c.listen_time === me.twin_listen_time) {
      earned += 10;
      reasons.push(`Listens ${LISTEN_PHRASE[c.listen_time]}`);
    }
  }

  // The genres I asked for, among their top genres: 5 points each, at most 10
  const wantedGenres = genreList({ genres: me.twin_genres });
  if (wantedGenres.length) {
    possible += 10;
    const theirs = new Set(genreList(c));
    const hits = wantedGenres.filter((g) => theirs.has(g));
    if (hits.length) {
      earned += Math.min(10, hits.length * 5);
      reasons.push(`Likes ${hits.join(', ')}`);
    }
  }

  if (me.twin_since_year != null) {
    possible += 10;
    const gap = c.since_year ? Math.abs(c.since_year - me.twin_since_year) : Infinity;
    if (gap === 0) { earned += 10; reasons.push(`On Spotify since ${c.since_year}`); }
    else if (gap === 1) { earned += 5; reasons.push(`On Spotify since ${c.since_year}: one year off`); }
  }

  if (me.twin_zodiac) {
    possible += 5;
    if (c.zodiac === me.twin_zodiac) {
      earned += 5;
      reasons.push(`Is a ${ZODIAC_NAME[c.zodiac]}`);
    }
  }

  return { score: Math.round((earned / possible) * 100), reasons };
}
