// Minimal Spotify Web API client: OAuth login, profile, top artists, artist search.
import { config } from './config.js';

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
  if (!res.ok) throw new Error(`Spotify API ${path} failed (${res.status}): ${await res.text()}`);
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
  const params = new URLSearchParams({ q: query, type: 'artist', limit: '8' });
  const data = await api(`/search?${params}`, token);
  return (data.artists?.items || []).map((a) => ({ id: a.id, name: a.name }));
}
