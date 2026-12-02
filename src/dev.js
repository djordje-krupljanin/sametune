// Fake data for testing without Spotify. Used by /dev/* routes and scripts/seed.js.
import { upsertSpotifyUser } from './users.js';

export const FAKE_ARTISTS = [
  'Radiohead', 'Taylor Swift', 'Kendrick Lamar', 'Billie Eilish', 'Arctic Monkeys', 'Frank Ocean',
  'Daft Punk', 'Lana Del Rey', 'Tame Impala', 'Beyoncé', 'The Weeknd', 'Phoebe Bridgers', 'Björk',
  'Fleetwood Mac', 'SZA', 'Bon Iver', 'Massive Attack', 'Fred again..', 'Mitski', 'Bad Bunny',
  'Lorde', 'Tyler, The Creator', 'Aurora', 'MØ', 'Robyn', 'The Cure', 'Kraftwerk', 'Charli xcx',
  'Fontaines D.C.', 'Little Simz', 'Rosalía', 'Nils Frahm',
].map((name) => ({ id: 'fake-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, ''), name }));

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
