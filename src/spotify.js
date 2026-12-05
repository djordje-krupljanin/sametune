// Minimal Spotify Web API client: OAuth login, profile, top artists, artist search.
import { config } from './config.js';
import { saveArtistGenres } from './users.js';

const ACCOUNTS = 'https://accounts.spotify.com';
const API = 'https://api.spotify.com/v1';
// user-read-private gives the account's country (Spotify doesn't store a city)
const SCOPES = 'user-read-private user-read-email user-top-read';

export const redirectUri = () => `${config.baseUrl}/callback`;

function basicAuth() {
  return 'Basic ' + Buffer.from(`${config.spotifyClientId}:${config.spotifyClientSecret}`).toString('base64');
}

export function authorizeUrl(state, { showDialog = false } = {}) {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: config.spotifyClientId,
    scope: SCOPES,
    redirect_uri: redirectUri(),
    state,
  });
  if (showDialog) params.set('show_dialog', 'true');
  return `${ACCOUNTS}/authorize?${params}`;
}

async function tokenRequest(body) {
  const res = await fetch(`${ACCOUNTS}/api/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: basicAuth() },
    body: new URLSearchParams(body),
  });
  if (!res.ok) throw new Error(`Spotify token request failed (${res.status}): ${await res.text()}`);
  return res.json();
}

export function exchangeCode(code) {
  return tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: redirectUri() });
}

async function api(path, token) {
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    const err = new Error(`Spotify API ${path} failed (${res.status}): ${await res.text()}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function getMe(token) {
  const me = await api('/me', token);
  return {
    spotify_id: me.id,
    display_name: me.display_name || me.id,
    profile_url: me.external_urls?.spotify || `https://open.spotify.com/user/${encodeURIComponent(me.id)}`,
    image_url: me.images?.[0]?.url || null,
    email: me.email || null,
    // Not every app gets this field; if it's missing, people pick it in the form instead
    spotify_country: /^[A-Z]{2}$/.test(me.country || '') ? me.country : null,
  };
}

// Up to 50 artists, most-listened first. Falls back to all-time listening for newer accounts.
export async function getTopArtists(token) {
  const seen = new Map();
  for (const range of ['medium_term', 'long_term']) {
    const data = await api(`/me/top/artists?time_range=${range}&limit=50`, token);
    saveArtistGenres(data.items || []);
    for (const a of data.items || []) if (!seen.has(a.id)) seen.set(a.id, a.name);
    if (seen.size >= 20) break;
  }
  return [...seen].slice(0, 50).map(([id, name]) => ({ id, name }));
}

let appToken = { value: null, expires: 0 };
async function getAppToken() {
  if (appToken.value && Date.now() < appToken.expires) return appToken.value;
  const t = await tokenRequest({ grant_type: 'client_credentials' });
  appToken = { value: t.access_token, expires: Date.now() + (t.expires_in - 60) * 1000 };
  return appToken.value;
}

export async function searchArtists(query) {
  const token = await getAppToken();
  const params = new URLSearchParams({ q: query, type: 'artist', limit: '10' });
  const data = await api(`/search?${params}`, token);
  saveArtistGenres(data.artists?.items || []); // for "artists in the same genre" (see score.js)
  const artists = (data.artists?.items || []).map((a) => ({ id: a.id, name: a.name }));
  rememberArtists(artists);
  return artists;
}

// ---------- Playlist check (proves someone owns a Spotify username, no Spotify login needed) ----------
// Uses only the app's own credentials (client credentials), so the development-mode user limit doesn't apply.

const PLAYLIST_ID = /^[A-Za-z0-9]{22}$/;
const SHORT_LINK_HOSTS = new Set(['spotify.link', 'spoti.fi']);

function playlistIdFrom(text) {
  const s = String(text || '').trim();
  if (PLAYLIST_ID.test(s)) return s;
  const uri = s.match(/^spotify:(?:user:[^:]+:)?playlist:([A-Za-z0-9]{22})$/);
  if (uri) return uri[1];
  let url;
  try { url = new URL(s); } catch { return null; }
  if (url.hostname !== 'open.spotify.com' && url.hostname !== 'play.spotify.com') return null;
  // e.g. /playlist/ID, /intl-de/playlist/ID, /user/name/playlist/ID
  const m = url.pathname.match(/\/playlist\/([A-Za-z0-9]{22})(?:\/|$)/);
  return m ? m[1] : null;
}

// Accepts whatever people paste: an open.spotify.com link (with ?si=…), a spotify:playlist: URI,
// a bare id, or a spotify.link short link (followed to the real link). Returns the playlist id or null.
export async function readPlaylistLink(text) {
  const direct = playlistIdFrom(text);
  if (direct) return direct;
  // The share text on phones can include more than the link: take the first URL in it
  let url;
  try { url = new URL(String(text || '').match(/https?:\/\/\S+/)?.[0] || ''); } catch { return null; }
  if (playlistIdFrom(url.href)) return playlistIdFrom(url.href);
  for (let hop = 0; hop < 3 && SHORT_LINK_HOSTS.has(url.hostname); hop++) {
    try {
      const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(5000) });
      const next = res.headers.get('location');
      if (!next) return null;
      url = new URL(next, url);
    } catch {
      return null;
    }
    const id = playlistIdFrom(url.href);
    if (id) return id;
  }
  return null;
}

// The playlist's name, description and owner. null if it doesn't exist or isn't public.
export async function getPlaylist(id) {
  if (!PLAYLIST_ID.test(id)) return null;
  const token = await getAppToken();
  const fields = 'id,name,description,owner(id,display_name,external_urls)';
  try {
    const p = await api(`/playlists/${id}?fields=${encodeURIComponent(fields)}`, token);
    if (!p?.owner?.id) return null;
    return {
      name: p.name || '',
      description: p.description || '',
      owner: {
        spotify_id: p.owner.id,
        display_name: p.owner.display_name || p.owner.id,
        profile_url: p.owner.external_urls?.spotify || `https://open.spotify.com/user/${encodeURIComponent(p.owner.id)}`,
      },
    };
  } catch (err) {
    if (err.status === 404 || err.status === 400 || err.status === 403) return null;
    throw err;
  }
}

// ---------- Artist names we can trust ----------
// Names typed into the browser can't be trusted (they're shown to other people), so artist ids
// are looked up: first in the names Spotify gave us in recent searches, otherwise one by one.

const knownArtists = new Map(); // id -> name, from search results
const KNOWN_MAX = 50_000;
export function rememberArtists(list) {
  for (const a of list) {
    if (knownArtists.size >= KNOWN_MAX) knownArtists.delete(knownArtists.keys().next().value);
    knownArtists.set(a.id, a.name);
  }
}

// Returns [{ id, name }] for the ids Spotify knows, in the same order. Unknown ids are left out.
export async function artistNames(ids) {
  const out = [];
  let token = null;
  for (const id of ids) {
    if (knownArtists.has(id)) { out.push({ id, name: knownArtists.get(id) }); continue; }
    if (!/^[A-Za-z0-9]{22}$/.test(id)) continue;
    token ??= await getAppToken();
    try {
      const a = await api(`/artists/${id}`, token);
      if (a?.id) saveArtistGenres([a]);
      if (a?.id && a.name) { rememberArtists([{ id: a.id, name: a.name }]); out.push({ id: a.id, name: a.name }); }
    } catch (err) {
      if (err.status !== 404 && err.status !== 400) throw err;
    }
  }
  return out;
}
