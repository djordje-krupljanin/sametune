// Pure scoring functions (0–100). Both searches run for every pair:
//
//   scorePair   → "someone like me": compared with my own profile, using where people LIVE NOW
//   scoreWanted → "someone I describe": compared with the soulmate I described (optional; every
//                 criterion in it is optional too, and only the ones filled in count)
//
// Points per criterion (same weights in both searches):
//   Artists ............... up to 40  (always required: a shared artist, or the artist I asked for)
//                           "like me" only: shared top genres add 3 each (max 10) to this block, still max 40
//   Location .............. 25 (same city 25 / same country 10; described: the city I asked for)
//   Age ................... 10
//   Listening time ........ 10
//   On Spotify since ...... 10 same year / 5 one year apart (optional: only if both filled it in)
//   Star sign ............. 5
//   Top genres I asked for  10 (described only: 5 per genre they also have)
import { COUNTRY_NAME, LISTEN_PHRASE, ZODIAC } from './data.js';

const ZODIAC_NAME = Object.fromEntries(ZODIAC.map(([k, label]) => [k, label.split(' ')[1]]));

// ---------- Safety rule: who may be matched at all, by age ----------
// The younger person decides how big the age gap may be. Under-18s only ever see under-18s.
export const AGE_GAP_RULES = [
  // [younger person is under this age, max gap in years]
  [18, 2],
  [20, 3],
  [25, 5],
  [30, 8],
  [40, 12],
  [Infinity, 20],
];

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

// Top genres are stored comma-separated (optional, up to 5)
const genreList = (user) => (user.genres ? String(user.genres).split(',').filter(Boolean) : []);
export function sharedGenres(a, b) {
  const theirs = new Set(genreList(b));
  return genreList(a).filter((g) => theirs.has(g));
}

function sharedText(shared, artists) {
  const names = shared.slice(0, 5).map((id) => artists.get(id));
  const more = shared.length > 5 ? ` +${shared.length - 5} more` : '';
  return `${shared.length} shared artist${shared.length === 1 ? '' : 's'}: ${names.join(', ')}${more}`;
}

// "Someone like me": symmetric comparison of two profiles (location = where they live now).
// a / b: user rows plus `artists`, a Map of artist_id -> name (ordered by preference)
export function scorePair(a, b) {
  const shared = sharedArtists(a, b);
  if (shared.length === 0) return { score: 0, reasons: [] };

  const reasons = [sharedText(shared, a.artists)];
  let artistPts = Math.min(20, shared.length * 4);
  if (a.fav_artist_id && a.fav_artist_id === b.fav_artist_id) {
    artistPts += 20;
    reasons.push(`Same favourite artist: ${a.artists.get(a.fav_artist_id)}`);
  } else if ((a.fav_artist_id && b.artists.has(a.fav_artist_id)) || (b.fav_artist_id && a.artists.has(b.fav_artist_id))) {
    artistPts += 10;
    reasons.push("One of you listens to the other's favourite artist");
  }
  // Shared top genres (from Spotify Wrapped) help people with only a few artists in common
  const genres = sharedGenres(a, b);
  if (genres.length) {
    artistPts += Math.min(10, genres.length * 3);
    reasons.push(`${genres.length} shared top genre${genres.length === 1 ? '' : 's'}: ${genres.join(', ')}`);
  }
  let score = Math.min(40, artistPts);

  if (a.country && a.country === b.country) {
    if (a.city_key && a.city_key === b.city_key) {
      score += 25;
      reasons.push(`Both live in ${a.city}`);
    } else {
      score += 10;
      reasons.push(`Both live in ${COUNTRY_NAME[a.country] || a.country}`);
    }
  }

  const ageGap = Math.abs(a.birth_year - b.birth_year);
  if (ageGap === 0) { score += 10; reasons.push('Same age'); }
  else if (ageGap <= 2) { score += 7; reasons.push('Less than 3 years apart in age'); }
  else if (ageGap <= 5) { score += 4; reasons.push('Less than 6 years apart in age'); }

  if (a.listen_time && a.listen_time === b.listen_time) {
    score += 10;
    reasons.push(`Both listen ${LISTEN_PHRASE[a.listen_time]}`);
  }

  // Optional: only counts when both filled it in
  if (a.since_year && b.since_year) {
    const sinceGap = Math.abs(a.since_year - b.since_year);
    if (sinceGap === 0) { score += 10; reasons.push(`Both on Spotify since ${a.since_year}`); }
    else if (sinceGap === 1) { score += 5; reasons.push('Joined Spotify within a year of each other'); }
  }

  if (a.zodiac && a.zodiac === b.zodiac) {
    score += 5;
    reasons.push(`Both ${ZODIAC_NAME[a.zodiac]}`);
  }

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
