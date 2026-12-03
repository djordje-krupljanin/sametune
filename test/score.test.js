import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scorePair, mainGenres } from '../src/score.js';

const base = {
  city: 'Copenhagen', city_key: 'copenhagen', country: 'DK', birth_year: 1998,
  zodiac: 'leo', listen_time: 'night', since_year: 2015, fav_artist_id: 'a1',
};
const person = (overrides, artists) => ({ ...base, ...overrides, artists: new Map(artists) });

test('no shared artist means no match, even if everything else is identical', () => {
  const a = person({}, [['a1', 'Radiohead']]);
  const b = person({ fav_artist_id: 'b1' }, [['b1', 'Björk']]);
  assert.deepEqual(scorePair(a, b), { score: 0, reasons: [] });
});

test('a full musical match in the same city and age scores 100', () => {
  const shared = [['a1', 'Radiohead'], ['a2', 'Björk'], ['a3', 'Robyn'], ['a4', 'MØ'], ['a5', 'SZA']];
  const a = person({ genres: 'indie pop,shoegaze,techno,synth pop' }, [...shared, ['x1', 'X1'], ['x2', 'X2'], ['x3', 'X3'], ['x4', 'X4']]);
  const b = person({ genres: 'indie pop,shoegaze,techno,art pop' }, [...shared, ['y1', 'Y1'], ['y2', 'Y2'], ['y3', 'Y3'], ['y4', 'Y4']]);
  a.artistGenres = new Map(['x1', 'x2', 'x3', 'x4'].map((id) => [id, ['indie rock']]));
  b.artistGenres = new Map(['y1', 'y2', 'y3', 'y4'].map((id) => [id, ['alternative rock']]));
  // Music: 5 shared (40) + same favourite (15) + 4 same-genre artists (12) + 3 shared genres (12) + 1 similar (1) = 80
  const { score, reasons } = scorePair(a, b);
  assert.equal(score, 100);
  assert.ok(reasons.includes('Same favourite artist: Radiohead'));
  assert.ok(reasons.includes('4 more artists in the same genres'));
  assert.ok(reasons.includes('Similar genres: pop'));
  assert.ok(reasons.includes('Both live in Copenhagen'));
});

test('score is symmetric', () => {
  const a = person({}, [['a1', 'Radiohead'], ['a2', 'Björk']]);
  const b = person({ country: 'SE', city: 'Malmö', city_key: 'malmo', birth_year: 1995, fav_artist_id: 'a2' }, [['a2', 'Björk'], ['a1', 'Radiohead']]);
  assert.equal(scorePair(a, b).score, scorePair(b, a).score);
});

test('partial similarity gives a partial score', () => {
  const a = person({}, [['a1', 'Radiohead'], ['x', 'X']]);
  const b = person(
    { city: 'Aarhus', city_key: 'aarhus', birth_year: 2002, zodiac: 'virgo', listen_time: 'morning', since_year: 2016, fav_artist_id: 'z' },
    [['a1', 'Radiohead'], ['z', 'Z']],
  );
  // 1 shared (8) + a's favourite in b's list (8) + same country (5) + age gap 4 (7)
  assert.equal(scorePair(a, b).score, 28);
});

// ---- "The twin I describe" ----
import { scoreWanted } from '../src/score.js';

const YEAR = 2026;
const seeker = (twin, artists = [['a1', 'Radiohead']]) => ({
  ...base, match_mode: 'custom', artists: new Map(artists),
  twin_city: null, twin_city_key: null, twin_country: null, twin_age_min: null, twin_age_max: null,
  twin_zodiac: null, twin_listen_time: null, twin_since_year: null, twin_artist_id: null, twin_artist_name: null,
  ...twin,
});

test('described soulmate: candidate needs a shared artist or the artist I asked for', () => {
  const me = seeker({ twin_artist_id: 'b1', twin_artist_name: 'Björk' });
  const nobody = person({ fav_artist_id: 'z' }, [['z', 'Z']]);
  assert.equal(scoreWanted(me, nobody, YEAR).score, 0);
  // Has the artist even though they share none of my artists
  const fan = person({ fav_artist_id: 'b1' }, [['b1', 'Björk']]);
  assert.ok(scoreWanted(me, fan, YEAR).score > 0);
});

test('described soulmate: a perfect fit scores 100, "any" criteria are not counted', () => {
  const me = seeker({
    twin_city: 'Berlin', twin_city_key: 'berlin', twin_country: 'DE',
    twin_age_min: 25, twin_age_max: 30, twin_zodiac: 'pisces', twin_listen_time: 'morning',
    twin_artist_id: 'b1', twin_artist_name: 'Björk',
  }, [['a1', 'A'], ['a2', 'B'], ['a3', 'C'], ['a4', 'D'], ['a5', 'E']]);
  const perfect = person(
    { city: 'Berlin', city_key: 'berlin', country: 'DE', birth_year: 1998, zodiac: 'pisces', listen_time: 'morning', fav_artist_id: 'b1' },
    [['b1', 'Björk'], ['a1', 'A'], ['a2', 'B'], ['a3', 'C'], ['a4', 'D'], ['a5', 'E']],
  );
  const { score, reasons } = scoreWanted(me, perfect, YEAR);
  assert.equal(score, 100);
  assert.ok(reasons.includes('Björk is their favourite artist'));
  assert.ok(reasons.includes('Lives in Berlin'));
  assert.ok(reasons.includes('Is a Pisces'));
});

test('described soulmate: someone like me would fail, someone like the description wins', () => {
  const me = seeker({ twin_city: 'Berlin', twin_city_key: 'berlin', twin_country: 'DE', twin_age_min: 40, twin_age_max: 50, twin_listen_time: 'morning' });
  const likeMe = person({}, [['a1', 'Radiohead']]); // Copenhagen, 28, night owl
  const likeDescription = person({ country: 'DE', city: 'Berlin', city_key: 'berlin', birth_year: 1981, listen_time: 'morning' }, [['a1', 'Radiohead']]);
  assert.ok(scoreWanted(me, likeDescription, YEAR).score > scoreWanted(me, likeMe, YEAR).score);
  // ...and the "someone like me" search ranks them the other way round
  assert.ok(scorePair(me, likeMe).score > scorePair(me, likeDescription).score);
});

test('described soulmate: same city counts fully, same country partly', () => {
  const me = seeker({ twin_city: 'Berlin', twin_city_key: 'berlin', twin_country: 'DE' });
  const berlin = person({ country: 'DE', city: 'Berlin', city_key: 'berlin' }, [['a1', 'Radiohead']]);
  const munich = person({ country: 'DE', city: 'Munich', city_key: 'munich' }, [['a1', 'Radiohead']]);
  assert.ok(scoreWanted(me, berlin, YEAR).reasons.includes('Lives in Berlin'));
  assert.ok(scoreWanted(me, munich, YEAR).reasons.includes('Lives in Germany'));
  assert.ok(scoreWanted(me, berlin, YEAR).score > scoreWanted(me, munich, YEAR).score);
});

test('described soulmate is optional: nothing described means no "someone I describe" score', () => {
  const artists = [['a1', 'A'], ['a2', 'B'], ['a3', 'C'], ['a4', 'D'], ['a5', 'E']];
  const me = seeker({}, artists);
  assert.deepEqual(scoreWanted(me, person({}, artists), YEAR), { score: 0, reasons: [] });
  // ...while "someone like me" still works: 5 shared (40) + same favourite (15) + same city (10) + same age (10)
  assert.equal(scorePair(me, person({}, artists)).score, 75);
});

// ---- Safety rule: age gaps ----
import { agesCompatible, maxAgeGap } from '../src/score.js';

test('the younger the person, the smaller the allowed age gap', () => {
  assert.equal(maxAgeGap(16), 2);
  assert.equal(maxAgeGap(19), 4);
  assert.equal(maxAgeGap(22), 8);
  assert.equal(maxAgeGap(27), 12);
  assert.equal(maxAgeGap(35), 18);
  assert.equal(maxAgeGap(50), 25);
});

test('minors are only ever matched with minors', () => {
  const born = (age) => YEAR - age;
  assert.ok(agesCompatible(born(16), born(17), YEAR));
  assert.ok(!agesCompatible(born(17), born(18), YEAR)); // one year apart, but one is an adult
  assert.ok(!agesCompatible(born(16), born(40), YEAR));
  assert.ok(!agesCompatible(born(15), born(17) - 1, YEAR)); // 15 and 18
});

test('adult age gaps follow the younger person', () => {
  const born = (age) => YEAR - age;
  assert.ok(agesCompatible(born(19), born(23), YEAR));   // 4 years, younger is 19: ok
  assert.ok(!agesCompatible(born(19), born(24), YEAR));  // 5 years: too much at 19
  assert.ok(agesCompatible(born(28), born(40), YEAR));   // 12 years at 28: ok
  assert.ok(!agesCompatible(born(28), born(41), YEAR));
  assert.ok(agesCompatible(born(45), born(70), YEAR));   // 25 years at 45: ok
  assert.ok(!agesCompatible(born(45), born(71), YEAR));
  assert.ok(agesCompatible(born(30), born(30), YEAR));   // same age always ok
});

// ---- Top genres (optional, "someone like me" only) ----

test('shared top genres add 4 points each, at most 12', () => {
  const a = person({ genres: 'indie pop,art pop,shoegaze' }, [['a1', 'Radiohead'], ['x', 'X']]);
  const b = person(
    { city: 'Aarhus', city_key: 'aarhus', birth_year: 2002, zodiac: 'virgo', listen_time: 'morning', since_year: 2016, fav_artist_id: 'z',
      genres: 'shoegaze,indie pop,techno' },
    [['a1', 'Radiohead'], ['z', 'Z']],
  );
  // Same pair as "partial similarity" (28) plus 2 shared genres (8). Art pop and techno aren't similar.
  const { score, reasons } = scorePair(a, b);
  assert.equal(score, 36);
  assert.ok(reasons.includes('2 shared top genres: indie pop, shoegaze'));
  assert.equal(scorePair(b, a).score, 36);

  const five = 'pop,rock,techno,jazz,folk';
  const c = person({ genres: five, fav_artist_id: 'q' }, [['a1', 'Radiohead']]);
  const d = person({ genres: five, fav_artist_id: 'r' }, [['a1', 'Radiohead']]);
  // 1 shared artist (8) + 5 genres capped at 12 + same city (10) + same age (10)
  assert.equal(scorePair(c, d).score, 40);
});

test('genres alone never make a match, and missing genres cost nothing', () => {
  const a = person({ genres: 'pop,rock' }, [['a1', 'Radiohead']]);
  const b = person({ genres: 'pop,rock', fav_artist_id: 'b1' }, [['b1', 'Björk']]);
  assert.equal(scorePair(a, b).score, 0);

  const artists = [['a1', 'Radiohead'], ['a2', 'Björk'], ['a3', 'Robyn'], ['a4', 'MØ'], ['a5', 'SZA']];
  assert.equal(scorePair(person({ genres: null }, artists), person({ genres: 'pop' }, artists)).score, 75);
});

test('main genres come from the words in a genre name', () => {
  assert.deepEqual([...mainGenres('indie pop')].sort(), ['indie', 'pop']);
  assert.deepEqual([...mainGenres('k-pop')], ['pop']);
  assert.deepEqual([...mainGenres('deep house')], ['electronic']);
  assert.deepEqual([...mainGenres('pop rap')].sort(), ['hip hop', 'pop']);
  assert.equal(mainGenres('vaporwave').size, 0);
});

test('similar top genres (same main genre) add 1 point each, at most 3', () => {
  const a = person({ genres: 'indie pop,deep house,trap' }, [['a1', 'Radiohead']]);
  const b = person({ genres: 'synth pop,techno,drill,jazz', fav_artist_id: 'b9' }, [['a1', 'Radiohead']]);
  const without = scorePair(person({}, [['a1', 'Radiohead']]), person({ fav_artist_id: 'b9' }, [['a1', 'Radiohead']])).score;
  const { score, reasons } = scorePair(a, b);
  assert.equal(score - without, 3);
  assert.ok(reasons.includes('Similar genres: pop, electronic, hip hop'));
  assert.equal(scorePair(b, a).score, score);
});

test('artists in the same main genre add 3 points each, at most 12', () => {
  const mine = [['a1', 'Radiohead'], ['x1', 'X1'], ['x2', 'X2'], ['x3', 'X3'], ['x4', 'X4'], ['x5', 'X5']];
  const theirs = [['a1', 'Radiohead'], ['y1', 'Y1'], ['y2', 'Y2'], ['y3', 'Y3'], ['y4', 'Y4'], ['y5', 'Y5']];
  const a = person({}, mine);
  const b = person({ fav_artist_id: 'y1' }, theirs);
  const without = scorePair(a, b).score;
  a.artistGenres = new Map(mine.slice(1).map(([id]) => [id, ['deep house']]));
  b.artistGenres = new Map(theirs.slice(1).map(([id]) => [id, ['techno']]));
  assert.equal(scorePair(a, b).score - without, 12);
  assert.equal(scorePair(b, a).score, scorePair(a, b).score);
  // Unknown genres (Spotify didn't send any) simply don't count
  b.artistGenres = new Map();
  assert.equal(scorePair(a, b).score, without);
});

test('when you listen, Spotify since and star sign do not count for "someone like me"', () => {
  const artists = [['a1', 'Radiohead']];
  const same = scorePair(person({}, artists), person({ fav_artist_id: 'b' }, artists)).score;
  const different = scorePair(person({}, artists),
    person({ fav_artist_id: 'b', listen_time: 'morning', since_year: 2020, zodiac: 'virgo' }, artists)).score;
  assert.equal(same, different);
});

test('described soulmate: the top genres asked for count 5 each, at most 10', () => {
  const me = person({ twin_genres: 'shoegaze,techno,jazz' }, [['a1', 'Radiohead']]);
  const shared = [['a1', 'Radiohead'], ['a2', 'X']];
  const none = scoreWanted(me, person({ genres: 'pop' }, shared));
  const one = scoreWanted(me, person({ genres: 'pop,techno' }, shared));
  const all = scoreWanted(me, person({ genres: 'shoegaze,techno,jazz' }, shared));
  assert.ok(one.score > none.score && all.score > one.score);
  assert.ok(one.reasons.includes('Likes techno'));
  // Artists 4 + 20 (same favourite) of 40, genres 10 of 10
  assert.equal(all.score, Math.round(((24 + 10) / 50) * 100));
});
