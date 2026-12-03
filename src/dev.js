// Fake data for testing without Spotify. Used by /dev/* routes and scripts/seed.js.
import { upsertSpotifyUser, saveArtistGenres } from './users.js';

// [name, a Spotify-style genre] so "artists in the same genre" can be tried locally too
export const FAKE_ARTISTS = [
  ['Radiohead', 'alternative rock'], ['Taylor Swift', 'pop'], ['Kendrick Lamar', 'hip hop'], ['Billie Eilish', 'art pop'],
  ['Arctic Monkeys', 'indie rock'], ['Frank Ocean', 'alternative r&b'], ['Daft Punk', 'french house'],
  ['Lana Del Rey', 'art pop'], ['Tame Impala', 'psychedelic rock'], ['Beyoncé', 'r&b'], ['The Weeknd', 'canadian pop'],
  ['Phoebe Bridgers', 'indie folk'], ['Björk', 'art pop'], ['Fleetwood Mac', 'soft rock'], ['SZA', 'r&b'],
  ['Bon Iver', 'indie folk'], ['Massive Attack', 'trip hop'], ['Fred again..', 'house'], ['Mitski', 'indie rock'],
  ['Bad Bunny', 'reggaeton'], ['Lorde', 'art pop'], ['Tyler, The Creator', 'hip hop'], ['Aurora', 'art pop'],
  ['MØ', 'electropop'], ['Robyn', 'dance pop'], ['The Cure', 'new wave rock'], ['Kraftwerk', 'electronic'],
  ['Charli xcx', 'dance pop'], ['Fontaines D.C.', 'post-punk'], ['Little Simz', 'uk hip hop'], ['Rosalía', 'latin pop'],
  ['Nils Frahm', 'ambient'],
].map(([name, genre]) => ({ id: 'fake-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, ''), name, genres: [genre] }));

// Stores the fake artists' genres, like Spotify lookups do for real artists (seed script and /dev/new)
export const rememberFakeGenres = () => saveArtistGenres(FAKE_ARTISTS);

// Small deterministic random generator so seeds are reproducible
export function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

export function pickArtists(rand, count) {
  const pool = [...FAKE_ARTISTS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

export function createFakeUser(handle, rand = Math.random) {
  rememberFakeGenres();
  return upsertSpotifyUser(
    {
      spotify_id: handle,
      display_name: handle.replace(/[._-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      profile_url: `https://open.spotify.com/user/${handle}`,
      image_url: null,
      email: `${handle}@example.test`,
    },
    pickArtists(rand, 15),
  );
}

export function searchFakeArtists(q) {
  const needle = q.toLowerCase();
  return FAKE_ARTISTS.filter((a) => a.name.toLowerCase().includes(needle)).slice(0, 8);
}
