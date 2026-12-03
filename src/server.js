import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieSession from 'cookie-session';

import { config } from './config.js';
import { db } from './db.js';
import * as spotify from './spotify.js';
import * as users from './users.js';
import * as views from './views.js';
import * as legal from './legal.js';
import { queueMatching, isQueued, previewMatches } from './matching.js';
import { ban, blockFromMatch, dismissReports, isBanned, openReports, REPORT_REASONS, safetyId } from './safety.js';
import { rateLimit } from './ratelimit.js';
import { needsConfirmation, sendConfirmation, confirmToken } from './emailverify.js';
import { looksLikeEmail, normalEmail, sendAccountLink, useAccountCode, useAccountLink } from './loginlink.js';
import { notifyMutual, notifyShared } from './notify.js';
import { GENRE_SET, LISTEN_TIMES, MAX_GENRES, SPOTIFY_LAUNCH_YEAR, ZODIAC, cityKey, cityLabel, findCity, searchCities, searchGenres } from './data.js';
import { FAKE_ARTISTS, createFakeUser, searchFakeArtists } from './dev.js';
import { DEV_SESSION_MS, checkDevCode, devUnlocked, requestDevCode } from './devgate.js';

const app = express();
app.set('trust proxy', 1); // Caddy runs in front of the app
app.disable('x-powered-by');

// Security headers
app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy':
      "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval'; " +
      "form-action 'self' https://accounts.spotify.com; frame-ancestors 'none'; base-uri 'self'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  });
  next();
});

// For uptime monitors: is the app running and can it read the database?
app.get('/healthz', (req, res) => {
  db.prepare('SELECT 1').get();
  res.type('text').send('ok');
});

// Rate limits per IP address: a general one, and stricter ones for expensive actions
app.use(rateLimit({ windowMs: 5 * 60_000, max: 600 }));
// Each route gets its own counter, so e.g. logging in a few times doesn't block saving a profile
const strictLimit = () => rateLimit({ windowMs: 60_000, max: 20 });
const searchLimit = rateLimit({ windowMs: 60_000, max: 60 });
app.use(express.urlencoded({ extended: false, limit: '20kb' }));
app.use(express.static(fileURLToPath(new URL('../public', import.meta.url))));
// Text recognition for Wrapped screenshots runs in the visitor's browser (tesseract.js). Its files are
// served from our own node_modules, so the screenshots and the page never talk to anyone else.
const nodeModule = (dir) => fileURLToPath(new URL(`../node_modules/${dir}`, import.meta.url));
const vendor = { maxAge: '7d', index: false };
app.use('/vendor/tesseract', express.static(nodeModule('tesseract.js/dist'), vendor));
app.use('/vendor/tesseract-core', express.static(nodeModule('tesseract.js-core'), vendor));
for (const lang of ['eng', 'deu']) {
  app.get(`/vendor/tesseract-lang/${lang}.traineddata.gz`, (req, res) => res.sendFile(
    nodeModule(`@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`), { maxAge: '30d' }));
}
app.use(cookieSession({
  name: 'mt_session',
  keys: [config.sessionSecret],
  // Long, so people rarely need to log in again (that takes an email link)
  maxAge: 180 * 24 * 60 * 60 * 1000,
  sameSite: 'lax',
  httpOnly: true,
  secure: config.isProd,
}));

const stmt = {
  myMatches: db.prepare(`
    SELECT * FROM matches
    WHERE (user_a = :me AND a_state <> -1) OR (user_b = :me AND b_state <> -1)`),
  // New matches for the menu badge; like the matches page, it leaves out people who never verified in time
  unseen: db.prepare(`
    SELECT COUNT(*) AS n FROM matches m
    JOIN users u ON u.id = CASE WHEN m.user_a = :me THEN m.user_b ELSE m.user_a END
    WHERE ((m.user_a = :me AND m.a_seen = 0 AND m.a_state <> -1) OR (m.user_b = :me AND m.b_seen = 0 AND m.b_state <> -1))
      AND ${users.SQL_STILL_SHOWN}`),
  markSeen: db.prepare(`
    UPDATE matches SET
      a_seen = CASE WHEN user_a = :me THEN 1 ELSE a_seen END,
      b_seen = CASE WHEN user_b = :me THEN 1 ELSE b_seen END
    WHERE user_a = :me OR user_b = :me`),
  match: db.prepare('SELECT * FROM matches WHERE id = ?'),
  setA: db.prepare('UPDATE matches SET a_state = ? WHERE id = ?'),
  setB: db.prepare('UPDATE matches SET b_state = ? WHERE id = ?'),
  // Sharing marks the match as "new" for the other person, so their badge lights up
  shareA: db.prepare('UPDATE matches SET a_share = :on, b_seen = CASE WHEN :on = 1 THEN 0 ELSE b_seen END WHERE id = :id'),
  shareB: db.prepare('UPDATE matches SET b_share = :on, a_seen = CASE WHEN :on = 1 THEN 0 ELSE a_seen END WHERE id = :id'),
  devUsers: db.prepare(`
    SELECT u.id, u.spotify_id, u.email, u.city,
      (SELECT COUNT(*) FROM matches m WHERE m.user_a = u.id OR m.user_b = u.id) AS match_count
    FROM users u ORDER BY u.id DESC LIMIT 200`),
};

// Load the logged-in user on every request
app.use((req, res, next) => {
  const uid = req.session?.uid;
  req.user = uid ? users.getUser(uid) : null;
  if (uid && !req.user) req.session = null; // account was deleted
  next();
});

function render(req, res, title, body, status = 200) {
  const unseen = req.user?.complete ? stmt.unseen.get({ me: req.user.id }).n : 0;
  // One-time message shown after a redirect ("We sent you a confirmation link…")
  const flash = req.session?.flash || null;
  if (flash) req.session.flash = undefined;
  const reports = isModerator(req.user) ? openReports().length : null;
  res.status(status).type('html').send(views.layout({ title, user: req.user, unseen, reports, body, flash }));
}

// Steps for new people: 1. fill in the profile (Wrapped screenshots help) and see the possible matches, without an
// account (/start) → 2. save it with an email link or code (that creates the account) → matches.
// Verifying the Spotify account (playlist check) comes last: it's needed before saying "I'd like to connect",
// because that can lead to sharing the Spotify username.
const requireUser = (req, res, next) => (req.user ? next() : res.redirect('/login'));
const requireConfirmed = (req, res, next) => (req.user?.confirmed ? next() : res.redirect(req.user ? '/spotify' : '/login'));

function nextStep(user) {
  if (!user.complete) return '/profile';
  return '/matches';
}

const { UNVERIFIED_DAYS, expiredUnverified } = users;

// ---------- Pages ----------

// The logo leads here: the welcome page for everyone (logged in, with buttons into the app)
app.get('/', (req, res) => render(req, res, null, views.home({ devLogin: devUnlocked(req), user: req.user })));

app.get('/privacy', (req, res) => render(req, res, 'Privacy policy', legal.privacy()));
app.get('/terms', (req, res) => render(req, res, 'Terms of use', legal.terms()));
app.get('/about', (req, res) => render(req, res, 'About', legal.about()));
app.get('/faq', (req, res) => render(req, res, 'FAQ', legal.faq()));

// ---------- Log in with an email link or code (no passwords) ----------
// The link creates the account if the address is new (see loginlink.js). New people normally start at /start.

app.get('/login', (req, res) => {
  if (req.user) return res.redirect(nextStep(req.user));
  render(req, res, 'Log in', views.emailLogin());
});
app.get('/signup', (req, res) => res.redirect(req.user ? nextStep(req.user) : '/start'));

app.post('/login', strictLimit(), (req, res) => {
  const email = normalEmail(req.body.email);
  if (!looksLikeEmail(email)) {
    return render(req, res, 'Log in', views.emailLogin({ email, error: 'That email address doesn\'t look right.' }), 400);
  }
  // Not awaited, and the same answer for new and known addresses: neither the reply nor its timing
  // tells anyone who has an account
  sendAccountLink(email).catch((err) => console.error('Email link failed:', err.message));
  render(req, res, 'Check your inbox', views.checkInbox(email));
});

// Email apps sometimes open links to scan them, so the link itself only shows a button
app.get('/login/link', (req, res) => render(req, res, 'Log in', views.loginLink(String(req.query.token || ''))));

app.post('/login/link', strictLimit(), (req, res) => {
  const result = useAccountLink(req.body.token);
  if (!result) {
    return render(req, res, 'Link expired', views.message('This link doesn\'t work anymore',
      'Links work once, for 30 minutes. Ask for a new one.', { href: '/login', label: 'Get a new link' }), 400);
  }
  loggedIn(req, res, result);
});

// The 6-digit code from the same email: logs in the device it's typed on (e.g. the laptop, email read on a phone)
app.post('/login/code', strictLimit(), (req, res) => {
  const email = normalEmail(req.body.email);
  const result = useAccountCode(email, req.body.code);
  if (!result) {
    return render(req, res, 'Check your inbox', views.checkInbox(email, {
      error: 'That code doesn\'t work. Use the code from our newest email, or ask for a new one.',
    }), 400);
  }
  loggedIn(req, res, result);
});

// After a working link or code: log in on this device, and save the profile filled in before, if any
function loggedIn(req, res, result) {
  req.session = { uid: result.user.id }; // a fresh session for the new login
  let user = result.user;
  const draft = result.draft ? safeJson(result.draft) : null;
  if (draft && !user.complete) {
    users.saveProfile(user.id, draft);
    users.acceptTerms(user.id); // agreed to on the form, before seeing the matches
    queueMatching(user.id);
    user = users.getUser(user.id);
    req.session.flash = 'Your profile is saved.';
  } else if (draft) {
    // Never overwrite an existing profile from an email someone else may have asked for
    req.session.flash = 'You already have a profile, so we kept it.';
  } else if (result.created) {
    req.session.flash = 'Your account is created. Now fill in your profile.';
  }
  res.redirect(nextStep(user));
}

function safeJson(text) {
  try { return JSON.parse(text); } catch { return null; }
}

// ---------- Step 2: verify the Spotify account with a playlist (once per account) ----------
// The person creates a playlist named with a code we show them and pastes its link. Only the owner of a
// Spotify account can create playlists in it, so the playlist's owner is their verified username.
// Works with any number of users: it only uses the app's own Spotify credentials, not a Spotify login.

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L: easy to read and type
const CODE_VALID_MS = 24 * 60 * 60 * 1000; // a day: time to finish later or on another device
const playlistName = (code) => `SameTune ${code}`;
const squash = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// The code is kept with the account, so it stays the same while someone switches to Spotify and back,
// and also when they make the playlist on their phone and finish on their computer
const verifyStmt = {
  set: db.prepare('UPDATE users SET verify_code = ?, verify_expires = ? WHERE id = ?'),
  clear: db.prepare('UPDATE users SET verify_code = NULL, verify_expires = NULL WHERE id = ?'),
};
function verifyCode(req) {
  const { id, verify_code: saved, verify_expires: expires } = req.user;
  if (saved && expires > Date.now() && /^[A-Z2-9]{6}$/.test(saved)) return saved;
  const code = Array.from(crypto.randomBytes(6), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
  const until = Date.now() + CODE_VALID_MS;
  verifyStmt.set.run(code, until, id);
  Object.assign(req.user, { verify_code: code, verify_expires: until });
  return code;
}

const spotifyPage = (req, extra = {}) => views.verify({
  name: config.spotifyConfigured ? playlistName(verifyCode(req)) : null,
  configured: config.spotifyConfigured,
  spotifyLogin: config.spotifyLogin,
  ...extra,
});

app.get('/spotify', requireUser, (req, res) => {
  if (req.user.confirmed) return res.redirect(nextStep(req.user));
  render(req, res, 'Verify Spotify', spotifyPage(req));
});

// Shared by the playlist check and "Log in with Spotify": links the username, or says why it can't
function connectSpotify(req, res, profile, topArtists = null) {
  if (isBanned(profile.spotify_id)) {
    return render(req, res, 'Account blocked', views.message('Account blocked', 'This Spotify account can\'t use SameTune.'), 403);
  }
  const owner = users.getUserBySpotify(profile.spotify_id);
  if (owner && owner.id !== req.user.id && !owner.email_verified && !req.user.complete) {
    const user = users.adoptOldAccount(owner.id, req.user);
    req.session.uid = user.id;
    verifyStmt.clear.run(user.id);
    return user;
  }
  if (owner && owner.id !== req.user.id) {
    return render(req, res, 'Verify Spotify', spotifyPage(req, {
      error: `The Spotify account @${profile.spotify_id} is already connected to another SameTune account. Each Spotify account can only be used once. To use it, log in with that account's email address.`,
    }), 409);
  }
  const user = users.linkSpotify(req.user.id, profile, topArtists);
  verifyStmt.clear.run(req.user.id); // a code works only once
  return user;
}

app.post('/spotify', requireUser, strictLimit(), async (req, res, next) => {
  if (req.user.confirmed) return res.redirect(nextStep(req.user));
  if (!config.spotifyConfigured) return res.redirect('/spotify');
  const code = verifyCode(req);
  const name = playlistName(code);
  const link = String(req.body.link || '').slice(0, 500);
  const fail = (error) => render(req, res, 'Verify Spotify', spotifyPage(req, { link, error }), 400);
  try {
    const id = await spotify.readPlaylistLink(link);
    if (!id) {
      return fail('That doesn\'t look like a link to a Spotify playlist. In Spotify, open the playlist, tap ⋯ → Share → Copy link, and paste it here.');
    }
    const playlist = await spotify.getPlaylist(id);
    if (!playlist) {
      return fail('We couldn\'t open that playlist. Make sure it\'s public: in Spotify, open the playlist, tap ⋯ and choose "Make public" (or "Add to profile").');
    }
    if (!squash(`${playlist.name} ${playlist.description}`).includes(code)) {
      return fail(`That playlist is called "${playlist.name}". Rename it to "${name}" and press "Check" again.`);
    }
    const user = connectSpotify(req, res, playlist.owner);
    if (!user) return; // a page explaining why was already shown
    req.session.flash = `Verified as @${user.spotify_id}! You can delete the "${name}" playlist now.`;
    res.redirect(nextStep(user));
  } catch (err) {
    next(err);
  }
});

// ---------- Optional: connect with "Log in with Spotify" (only with SPOTIFY_LOGIN=1, see config.js) ----------

app.get('/spotify/login', requireUser, strictLimit(), (req, res) => {
  if (!config.spotifyLogin || req.user.confirmed) return res.redirect('/spotify');
  const state = crypto.randomBytes(16).toString('hex');
  req.session.oauthState = state;
  res.redirect(spotify.authorizeUrl(state, { showDialog: true }));
});

app.get('/callback', requireUser, strictLimit(), async (req, res, next) => {
  if (!config.spotifyLogin || req.user.confirmed) return res.redirect('/spotify');
  try {
    const { code, state, error } = req.query;
    const expected = req.session.oauthState;
    req.session.oauthState = undefined;
    if (error) return res.redirect('/spotify');
    if (!code || !state || state !== expected) {
      return render(req, res, 'Login failed', views.message('Spotify login failed', 'That link expired or didn\'t work. Please try again.', { href: '/spotify', label: 'Back' }), 400);
    }
    const token = await spotify.exchangeCode(String(code));
    let profile;
    try {
      profile = await spotify.getMe(token.access_token);
    } catch (err) {
      // In development mode Spotify lets anyone through its login screen, then answers 403
      // for accounts that aren't on the app's User Management list.
      if (err.status !== 403) throw err;
      console.warn('Spotify login refused (403): account is probably not on the User Management list.');
      return render(req, res, 'Closed test', views.message('Spotify login is in a closed test',
        'Right now only a few invited Spotify accounts can use "Log in with Spotify". Please connect your account with the playlist instead: it works for everyone.', { href: '/spotify', label: 'Use the playlist' }), 403);
    }
    const top = await spotify.getTopArtists(token.access_token);
    const user = connectSpotify(req, res, profile, top);
    if (!user) return;
    req.session.flash = `Done! Your Spotify account @${user.spotify_id} is connected.`;
    res.redirect(nextStep(user));
  } catch (err) {
    next(err);
  }
});

app.post('/logout', (req, res) => {
  req.session = null;
  res.redirect('/');
});

// ---------- Profile / criteria ----------

const ZODIAC_KEYS = new Set(ZODIAC.map(([k]) => k));
const LISTEN_KEYS = new Set(LISTEN_TIMES.map(([k]) => k));
const ARTIST_ID = /^[A-Za-z0-9-]{1,40}$/;

// Spotify genre names from the form, lower case, no duplicates (at most MAX_GENRES are allowed)
const readGenres = (raw) => [...new Set([].concat(raw || []).map((g) => String(g).toLowerCase()).filter((g) => GENRE_SET.has(g)))];

// Needed for matching (marked with * on the form): city, birth year, star sign, top genres and at least
// 3 artists. Everything else is optional. The soulmate is optional as a whole, but once someone starts
// describing one, its city, age and star sign are needed too (their genres are optional: the Audio Twin
// screenshot has none).
function readProfileForm(body, user, artists, favName = null) {
  const year = new Date().getFullYear();
  const errors = [];
  if (artists.length < MIN_ARTISTS) errors.push(`Please add at least ${MIN_ARTISTS} artists you listen to a lot.`);
  const values = {
    city_label: String(body.city || '').trim().slice(0, 120),
    birth_year: Number.parseInt(body.birth_year, 10),
    zodiac: String(body.zodiac || ''),
    listen_time: String(body.listen_time || ''),
    since_year: Number.parseInt(body.since_year, 10),
    fav_artist: String(body.fav_artist || ''),
    fav_artist_name: String(body.fav_artist_name || '').trim().slice(0, 100),
    email: user.email || '', // the account's login address (not changed here)
    notify_email: body.notify_email === 'on',
  };
  // Top genres from Spotify Wrapped: only Spotify's genre names, 1 to 5
  values.genres = readGenres(body.genre);
  if (!values.genres.length) errors.push('Please add at least one top genre.');
  if (values.genres.length > MAX_GENRES) errors.push(`Please choose at most ${MAX_GENRES} genres.`);

  // The closest big city; the country comes with it
  const city = findCity(values.city_label);
  if (!city) errors.push('Please pick the closest big city from the suggestions.');
  else Object.assign(values, { city: city.name, country: city.country, city_label: city.label });

  if (Number.isNaN(values.birth_year)) errors.push('Please choose the year you were born.');
  else if (!(values.birth_year >= year - 100 && values.birth_year <= year - config.minAge)) {
    errors.push(`You need to be at least ${config.minAge} to use SameTune.`);
  }
  if (!ZODIAC_KEYS.has(values.zodiac)) errors.push('Please choose your star sign.');
  // Optional: when they listen and since when they use Spotify (empty = not given)
  const listenTime = LISTEN_KEYS.has(values.listen_time) ? values.listen_time : null;
  const sinceYear = values.since_year >= SPOTIFY_LAUNCH_YEAR && values.since_year <= year ? values.since_year : null;
  values.agree = body.agree === 'on';
  if (!user.terms_accepted_at && !values.agree) {
    errors.push(`Please confirm that you're at least ${config.minAge} and agree to the terms and privacy policy.`);
  }

  // Favourite artist (optional): one of their own artists, or one picked via search
  const fav = readArtist(user, values.fav_artist, favName, artists);

  // "Someone I describe": the soulmate profile. Optional; once started, the * fields are needed.
  // The other fields may stay empty, which means "any".
  const optInt = (x) => (x === undefined || x === '' ? null : Number.parseInt(x, 10));
  Object.assign(values, {
    twin_city_label: String(body.twin_city || '').trim().slice(0, 120),
    twin_age_min: optInt(body.twin_age_min),
    twin_age_max: optInt(body.twin_age_max),
    twin_zodiac: String(body.twin_zodiac || ''),
    twin_listen_time: String(body.twin_listen_time || ''),
    twin_since_year: optInt(body.twin_since_year),
    twin_artist: String(body.twin_artist || ''),
  });
  const twinCity = values.twin_city_label ? findCity(values.twin_city_label) : null;
  if (values.twin_city_label && !twinCity) errors.push('Your soulmate: please pick a city from the suggestions.');
  if (twinCity) values.twin_city_label = twinCity.label;
  const validAge = (a) => a === null || (a >= config.minAge && a <= 100);
  const twin = {
    city: twinCity?.name ?? null,
    city_key: twinCity ? cityKey(twinCity.name) : null,
    country: twinCity?.country ?? null,
    age_min: validAge(values.twin_age_min) ? values.twin_age_min : null,
    age_max: validAge(values.twin_age_max) ? values.twin_age_max : null,
    zodiac: ZODIAC_KEYS.has(values.twin_zodiac) ? values.twin_zodiac : null,
    listen_time: LISTEN_KEYS.has(values.twin_listen_time) ? values.twin_listen_time : null,
    since_year: values.twin_since_year >= SPOTIFY_LAUNCH_YEAR && values.twin_since_year <= year ? values.twin_since_year : null,
    // "An artist both of you listen to": one of your own artists
    artist: artists.find((a) => a.id === values.twin_artist) || null,
  };
  if (twin.age_min !== null && twin.age_max !== null && twin.age_min > twin.age_max) [twin.age_min, twin.age_max] = [twin.age_max, twin.age_min];
  // Started describing a soulmate? Then the * fields are needed.
  const started = values.twin_city_label || twin.age_min !== null || twin.age_max !== null || twin.zodiac
    || twin.listen_time || twin.since_year !== null || twin.artist;
  if (started) {
    if (!values.twin_city_label) errors.push('Your soulmate: please pick a city.');
    if (twin.age_min === null && twin.age_max === null) errors.push('Your soulmate: please choose an age.');
    if (!twin.zodiac) errors.push('Your soulmate: please choose a star sign.');
  }

  return {
    values,
    errors,
    profile: {
      ...values, listen_time: listenTime, since_year: sinceYear,
      city_key: cityKey(values.city), email: values.email || null, fav, twin, artists,
    },
  };
}

// An artist is either one of the user's own (name looked up) or one picked via search. `name` must come
// from us (see readFavourite), never from the browser: other people see it in "Same favourite artist: …".
function readArtist(user, id, name, artists = []) {
  if (!ARTIST_ID.test(id)) return null;
  const picked = artists.find((a) => a.id === id);
  if (picked) return picked;
  const known = users.getArtistName(user.id, id);
  if (known) return { id, name: known };
  return name ? { id, name } : null;
}

// The favourite artist's name when it was picked via search: asked from Spotify (or the dev test artists)
async function readFavourite(body, user, artists) {
  const id = String(body.fav_artist || '');
  if (!ARTIST_ID.test(id) || artists.some((a) => a.id === id) || users.getArtistName(user.id, id)) return null;
  return (await lookupArtists([id]))[0]?.name || null;
}

// Names for artist ids we don't know yet: the fake test artists in dev mode, otherwise Spotify
async function lookupArtists(ids) {
  const fake = config.devFakeLogin ? ids.map((id) => FAKE_ARTISTS.find((a) => a.id === id)).filter(Boolean) : [];
  const real = ids.filter((id) => !fake.some((a) => a.id === id));
  return [...fake, ...(real.length && config.spotifyConfigured ? await spotify.artistNames(real) : [])];
}

const MIN_ARTISTS = 3;
const MAX_ARTISTS = 50;

// The "Artists you listen to most" list: ids from the form, names from our own records or Spotify
// (never from the browser, because other people see these names).
async function readArtistList(body, user) {
  const ids = [...new Set([].concat(body.artist || []).map(String).filter((id) => ARTIST_ID.test(id)))].slice(0, MAX_ARTISTS);
  const mine = new Map(users.getTopArtists(user.id).map((a) => [a.id, a.name]));
  const unknown = ids.filter((id) => !mine.has(id));
  const found = unknown.length ? await lookupArtists(unknown) : [];
  const names = new Map([...mine, ...found.map((a) => [a.id, a.name])]);
  return ids.filter((id) => names.has(id)).map((id) => ({ id, name: names.get(id) }));
}

app.get('/profile', requireUser, (req, res) => {
  const u = req.user;
  const values = {
    ...u, fav_artist: u.fav_artist_id, twin_artist: u.twin_artist_id,
    city_label: cityLabel(u.city, u.country), twin_city_label: cityLabel(u.twin_city, u.twin_country),
  };
  const favName = u.fav_artist_id ? users.getArtistName(u.id, u.fav_artist_id) : null;
  render(req, res, 'Profile', views.profileForm({ user: u, topArtists: users.getTopArtists(u.id), values, favName }));
});

// ---------- New visitors: profile first, matches right away, the email only to save ----------
// Nothing is stored until they save with their email. The filled-in profile travels with the page as a
// signed "draft" (so nobody can slip in artist names we didn't check), then waits with the login email
// for up to 30 minutes, and is saved when the link or code is used (see loggedIn above).

const VISITOR = { id: 0, email: null, terms_accepted_at: null };
const DRAFT_VALID_MS = 6 * 60 * 60 * 1000;
const draftSig = (payload) => crypto.createHmac('sha256', config.sessionSecret).update(`draft:${payload}`).digest('base64url');
function signDraft(profile) {
  const payload = Buffer.from(JSON.stringify({ t: Date.now(), p: profile })).toString('base64url');
  return `${payload}.${draftSig(payload)}`;
}
function readDraft(token) {
  const [payload, sig] = String(token || '').split('.');
  if (!payload || !sig) return null;
  const good = Buffer.from(draftSig(payload));
  const given = Buffer.from(sig);
  if (good.length !== given.length || !crypto.timingSafeEqual(good, given)) return null;
  const data = safeJson(Buffer.from(payload, 'base64url').toString());
  return data && Date.now() - data.t < DRAFT_VALID_MS ? data.p : null;
}

const startForm = (req, res, { values, topArtists = [], favName = null, errors = [] }, status = 200) =>
  render(req, res, 'Find your matches', views.profileForm({ user: null, topArtists, values, favName, errors }), status);

app.get('/start', (req, res) => {
  if (req.user) return res.redirect(req.user.complete ? '/matches' : '/profile');
  startForm(req, res, { values: { notify_email: true } });
});

// The filled-in form: show the possible matches right away, store nothing
app.post('/start', strictLimit(), async (req, res, next) => {
  if (req.user) return res.redirect('/profile');
  let artists, favName;
  try {
    artists = await readArtistList(req.body, VISITOR);
    favName = await readFavourite(req.body, VISITOR, artists);
  } catch (err) {
    return next(err);
  }
  const { values, errors, profile } = readProfileForm(req.body, VISITOR, artists, favName);
  if (errors.length) return startForm(req, res, { values, topArtists: artists, errors }, 400);
  render(req, res, 'Your possible matches', previewPage(profile));
});

function previewPage(profile, { email = '', error = null } = {}) {
  const T = config.threshold;
  const list = previewMatches(profile).map(({ other, like, mine, theirs }) => {
    const kind = like.score >= mine.score ? 'like' : 'described';
    return {
      other, like: like.score, desc: mine.score, theirDesc: theirs.score, kind,
      score: Math.max(like.score, mine.score),
      reasons: kind === 'like' ? like.reasons : mine.reasons,
      fitsBoth: like.score >= T && mine.score >= T,
      foundByThem: like.score < T && mine.score < T,
    };
  });
  list.sort((x, y) => (y.other.confirmed - x.other.confirmed) || y.score - x.score || y.theirDesc - x.theirDesc);
  return views.preview({ list, draft: signDraft(profile), email, error });
}

// "Edit my answers" on the preview page: the form again, as it was
app.post('/start/edit', strictLimit(), (req, res) => {
  const p = readDraft(req.body.draft);
  if (!p) return res.redirect('/start');
  startForm(req, res, { values: p, topArtists: p.artists, favName: p.fav?.name });
});

// "Save my profile": the email with a link and code; the profile is saved once one of them is used
app.post('/start/save', strictLimit(), (req, res) => {
  const p = readDraft(req.body.draft);
  if (!p) {
    return render(req, res, 'Please try again', views.message('That took a bit too long',
      'Please fill in your profile again.', { href: '/start', label: 'Start again' }), 400);
  }
  const email = normalEmail(req.body.email);
  if (!looksLikeEmail(email)) {
    return render(req, res, 'Your possible matches', previewPage(p, { email, error: 'That email address doesn\'t look right.' }), 400);
  }
  sendAccountLink(email, { draft: JSON.stringify(p) }).catch((err) => console.error('Email link failed:', err.message));
  render(req, res, 'Check your inbox', views.checkInbox(email, { saving: true }));
});

app.post('/profile', requireUser, strictLimit(), async (req, res, next) => {
  let artists, favName;
  try {
    artists = await readArtistList(req.body, req.user);
    favName = await readFavourite(req.body, req.user, artists);
  } catch (err) {
    return next(err);
  }
  const { values, errors, profile } = readProfileForm(req.body, req.user, artists, favName);
  if (errors.length) {
    return render(req, res, 'Profile', views.profileForm({ user: req.user, topArtists: artists, values, errors }), 400);
  }
  users.saveProfile(req.user.id, profile);
  users.acceptTerms(req.user.id);
  // Older accounts may have an email address that was never confirmed: send a link (unless one is on its way)
  const saved = users.getUser(req.user.id);
  const linkPending = saved.email === req.user.email && saved.email_token_expires > Date.now();
  if (needsConfirmation(saved) && !linkPending) {
    sendConfirmation(saved);
    req.session.flash = `We sent a confirmation link to ${saved.email}. Click it to confirm your address.`;
  }
  queueMatching(req.user.id); // runs right after this response, so saving stays fast
  res.redirect('/matches');
});

app.post('/profile/resend-email', requireUser, strictLimit(), async (req, res) => {
  if (needsConfirmation(req.user)) {
    await sendConfirmation(req.user);
    req.session.flash = `We sent a new confirmation link to ${req.user.email}.`;
  }
  res.redirect('/profile');
});

app.get('/verify-email', strictLimit(), (req, res) => {
  const userId = confirmToken(req.query.token);
  if (!userId) {
    return render(req, res, 'Link expired', views.message('This link doesn\'t work anymore',
      'Confirmation links expire after 48 hours. Log in and use "Send the link again" on your profile.'), 400);
  }
  render(req, res, 'Email confirmed', views.message('Email confirmed 🎉',
    'You can now log in with an email link. If you turned on emails, you\'ll also get a short summary when there are new matches.', { href: '/matches', label: 'See my matches' }));
});

// ---------- Feedback ----------
// Only for logged-in people with a confirmed email. Stored with the date and the account; read on the
// server with `sametune feedback`. At most a few a day per person, so nobody can fill the database.

const FEEDBACK_MAX = 2000;
const FEEDBACK_PER_DAY = 5;
const feedbackStmt = {
  add: db.prepare('INSERT INTO feedback (user_id, text) VALUES (?, ?)'),
  today: db.prepare("SELECT COUNT(*) AS n FROM feedback WHERE user_id = ? AND created_at > datetime('now', '-1 day')"),
};
const requireEmail = (req, res, next) => (req.user?.email_verified ? next() : res.redirect(req.user ? '/profile' : '/login'));

app.get('/feedback', requireEmail, (req, res) => render(req, res, 'Feedback', views.feedback()));

app.post('/feedback', requireEmail, strictLimit(), (req, res) => {
  const text = String(req.body.text || '').replace(/\r\n/g, '\n').trim().slice(0, FEEDBACK_MAX);
  if (!text) return render(req, res, 'Feedback', views.feedback({ error: 'Please write something first.' }), 400);
  if (feedbackStmt.today.get(req.user.id).n >= FEEDBACK_PER_DAY) {
    return render(req, res, 'Feedback', views.feedback({ text, error: 'That\'s enough for today, thank you! Try again tomorrow.' }), 429);
  }
  feedbackStmt.add.run(req.user.id, text);
  req.session.flash = 'Thanks for your feedback!';
  res.redirect(nextStep(req.user));
});

app.post('/account/delete', requireUser, (req, res) => {
  users.deleteUser(req.user.id);
  req.session = null;
  req.user = null;
  render(req, res, 'Account deleted', views.message('Account deleted', 'Your profile, artists and matches are deleted.'));
});

// ---------- Matches ----------

const MATCH_VIEWS = ['both', 'like', 'described'];

app.get('/matches', requireUser, (req, res) => {
  if (!req.user.complete) return res.redirect('/profile');
  const me = req.user.id;
  const T = config.threshold;

  // Filter: both (default) / like (someone like me) / described (someone I describe). Remembered per login.
  let view = String(req.query.view || '');
  if (MATCH_VIEWS.includes(view)) req.session.view = view;
  else view = MATCH_VIEWS.includes(req.session.view) ? req.session.view : 'both';

  const all = stmt.myMatches.all({ me }).map((m) => {
    const iAmA = m.user_a === me;
    const other = users.getUser(iAmA ? m.user_b : m.user_a);
    const like = m.like_score;
    const desc = iAmA ? m.a_desc_score : m.b_desc_score;
    return {
      id: m.id,
      like,
      desc,
      theirDesc: iAmA ? m.b_desc_score : m.a_desc_score,
      likeReasons: JSON.parse(m.like_reasons),
      descReasons: JSON.parse(iAmA ? m.a_desc_reasons : m.b_desc_reasons),
      other,
      mine: iAmA ? m.a_state : m.b_state,
      mutual: m.a_state === 1 && m.b_state === 1,
      isNew: !(iAmA ? m.a_seen : m.b_seen),
      myShare: Boolean(iAmA ? m.a_share : m.b_share),
      theirShare: Boolean(iAmA ? m.b_share : m.a_share),
    };
  }).filter((m) => !expiredUnverified(m.other)); // never verified their Spotify in time: not shown anymore

  const counts = {
    both: all.length,
    like: all.filter((m) => m.like >= T).length,
    described: all.filter((m) => m.desc >= T).length,
  };
  const list = all
    .filter((m) => view === 'both' || (view === 'like' ? m.like >= T : m.desc >= T))
    .map((m) => {
      // Which search does this card show? In "both", the one with the highest probability.
      const kind = view === 'both' ? (m.like >= m.desc ? 'like' : 'described') : view;
      const score = kind === 'like' ? m.like : m.desc;
      return {
        ...m,
        kind,
        score,
        reasons: kind === 'like' ? m.likeReasons : m.descReasons,
        fitsBoth: m.like >= T && m.desc >= T,
        foundByThem: m.like < T && m.desc < T, // only their described soulmate led to me
      };
    });
  // Verified people first, then the closest match first
  list.sort((x, y) => (y.other.confirmed - x.other.confirmed) || y.score - x.score || y.theirDesc - x.theirDesc);
  const body = views.matches({
    list, view, counts, searching: isQueued(me), reportReasons: REPORT_REASONS,
    meVerified: Boolean(req.user.confirmed), unverifiedDays: UNVERIFIED_DAYS,
  });
  stmt.markSeen.run({ me });
  render(req, res, 'Matches', body);
});

app.post('/matches/:id/respond', requireUser, (req, res) => {
  const m = stmt.match.get(Number(req.params.id));
  const me = req.user.id;
  if (!m || (m.user_a !== me && m.user_b !== me)) return res.redirect('/matches');
  const value = req.body.answer === 'yes' ? 1 : -1;
  // Saying yes can lead to sharing a Spotify username, so the account must be proven first
  if (value === 1 && !req.user.confirmed) {
    req.session.flash = 'Verify your Spotify first. It takes a minute.';
    return res.redirect('/spotify');
  }
  const iAmA = m.user_a === me;
  (iAmA ? stmt.setA : stmt.setB).run(value, m.id);
  const theirs = iAmA ? m.b_state : m.a_state;
  if (value === 1 && theirs === 1) {
    const other = users.getUser(iAmA ? m.user_b : m.user_a);
    notifyMutual(req.user, other);
    notifyMutual(other, req.user);
  }
  res.redirect('/matches');
});

// A match where both said yes, seen from the logged-in user. null if it isn't theirs or isn't mutual.
function myMutualMatch(req) {
  const m = stmt.match.get(Number(req.params.id));
  const me = req.user.id;
  if (!m || (m.user_a !== me && m.user_b !== me) || m.a_state !== 1 || m.b_state !== 1) return null;
  const iAmA = m.user_a === me;
  return { m, iAmA, other: users.getUser(iAmA ? m.user_b : m.user_a) };
}

// Share (or stop sharing) my Spotify username with this one match
app.post('/matches/:id/share', requireConfirmed, strictLimit(), (req, res) => {
  const x = myMutualMatch(req);
  if (!x) return res.redirect('/matches');
  const on = req.body.share === 'on' ? 1 : 0;
  const before = x.iAmA ? x.m.a_share : x.m.b_share;
  (x.iAmA ? stmt.shareA : stmt.shareB).run({ on, id: x.m.id });
  if (on && !before) notifyShared(x.other, req.user);
  res.redirect(`/matches#match-${x.m.id}`);
});

app.post('/matches/:id/block', requireUser, strictLimit(), (req, res) => {
  const m = stmt.match.get(Number(req.params.id));
  const me = req.user.id;
  if (!m || (m.user_a !== me && m.user_b !== me)) return res.redirect('/matches');
  const other = users.getUser(m.user_a === me ? m.user_b : m.user_a);
  const reason = req.body.kind === 'report' ? String(req.body.reason || 'other') : null;
  blockFromMatch(req.user, other, m.id, reason);
  if (reason) console.log(`[report] ${safetyId(req.user)} reported ${safetyId(other)} (${reason})`);
  res.redirect('/matches');
});

// ---------- City and genre suggestions (profile form, also for visitors on /start) ----------

app.get('/api/cities', searchLimit, (req, res) => res.json(searchCities(String(req.query.q || '').slice(0, 60))));
app.get('/api/genres', searchLimit, (req, res) => res.json(searchGenres(String(req.query.q || '').slice(0, 60))));

// ---------- Artist search (for the artist fields) ----------

app.get('/api/artists', searchLimit, async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 60);
  if (q.length < 2) return res.json([]);
  try {
    if (config.spotifyConfigured) return res.json(await spotify.searchArtists(q));
    if (config.devFakeLogin) return res.json(searchFakeArtists(q));
    res.json([]);
  } catch (err) {
    console.error('Artist search failed:', err.message);
    res.status(502).json([]);
  }
});

// ---------- Moderators: open reports only ----------
// People listed in MODERATOR_EMAILS (with a confirmed address) see the open reports and can dismiss them or
// ban a username. They don't see emails, profiles, matches or who reported: only what's needed to decide.

const isModerator = (user) => Boolean(user?.email_verified && config.moderatorEmails.has(String(user.email).toLowerCase()));
const requireModerator = (req, res, next) => (isModerator(req.user) ? next() : res.status(404).type('text').send('Not found'));
const REASON_LABEL = Object.fromEntries(REPORT_REASONS);
// A Spotify username, or "account:<id>" for an account that hadn't verified Spotify yet (see safety.js)
const SPOTIFY_ID = /^(account:\d+|[A-Za-z0-9._-]{1,64})$/;

app.get('/moderate', requireModerator, (req, res) => {
  const reports = openReports().map((r) => ({
    ...r,
    reasons: String(r.reasons || '').split(',').map((k) => REASON_LABEL[k] || k),
    profile_url: users.getUserBySpotify(r.reported)?.profile_url || null,
  }));
  render(req, res, 'Reports', views.moderate(reports));
});

app.post('/moderate/dismiss', requireModerator, strictLimit(), (req, res) => {
  const id = String(req.body.spotify_id || '');
  if (SPOTIFY_ID.test(id)) {
    dismissReports(id);
    console.log(`[moderation] ${req.user.email} dismissed the reports about ${id}`);
    req.session.flash = `Reports about @${id} marked as handled.`;
  }
  res.redirect('/moderate');
});

app.post('/moderate/ban', requireModerator, strictLimit(), (req, res) => {
  const id = String(req.body.spotify_id || '');
  const reason = String(req.body.reason || '').trim().slice(0, 200) || null;
  if (SPOTIFY_ID.test(id)) {
    ban(id, reason);
    console.log(`[moderation] ${req.user.email} banned ${id} (${reason || 'no reason given'})`);
    req.session.flash = `@${id} is banned: the account is deleted and the username can't sign up again.`;
  }
  res.redirect('/moderate');
});

// ---------- Dev-only fake login ----------
// Locked: only DEV_LOGIN_EMAIL can unlock it, with a 6-digit code sent there (see devgate.js).

if (config.devFakeLogin) {
  console.warn('⚠️  DEV_FAKE_LOGIN is on: /dev/login lets you log in as any user after an emailed code. Never use this in production.');

  // Fake logins keep the unlock, so switching between test users doesn't need a new code
  const devSession = (req, uid) => ({ uid, devUntil: req.session?.devUntil });
  const requireDev = (req, res, next) => (devUnlocked(req) ? next() : res.redirect('/dev/login'));

  app.get('/dev/login', (req, res) => {
    if (devUnlocked(req)) return render(req, res, 'Dev login', views.devLogin(stmt.devUsers.all()));
    render(req, res, 'Dev login', views.devGate({ asked: Boolean(req.session?.devAsked) }));
  });

  app.post('/dev/code/send', strictLimit(), async (req, res) => {
    await requestDevCode(req.body.email);
    req.session.devAsked = true;
    res.redirect('/dev/login');
  });

  app.post('/dev/code', strictLimit(), (req, res) => {
    if (!checkDevCode(req.body.code)) {
      return render(req, res, 'Dev login', views.devGate({ asked: true, error: 'Wrong or expired code. Ask for a new one if needed.' }), 400);
    }
    req.session.devUntil = Date.now() + DEV_SESSION_MS;
    req.session.devAsked = null;
    res.redirect('/dev/login');
  });

  app.post('/dev/login/:id', requireDev, (req, res) => {
    const user = users.getUser(Number(req.params.id));
    if (!user) return res.redirect('/dev/login');
    req.session = devSession(req, user.id);
    res.redirect(nextStep(user));
  });

  app.post('/dev/new', requireDev, (req, res) => {
    const user = createFakeUser(`tester-${crypto.randomBytes(3).toString('hex')}`);
    users.confirmUser(user.id); // fake users skip the email and Spotify steps
    req.session = devSession(req, user.id);
    res.redirect('/profile');
  });
}

// ---------- Errors ----------

app.use((req, res) => render(req, res, 'Not found', views.message('Not found', 'That page doesn\'t exist.'), 404));

app.use((err, req, res, _next) => {
  console.error(err);
  render(req, res, 'Something went wrong', views.message('Something went wrong', 'Please try again in a moment.'), 500);
});

app.listen(config.port, config.host, () => {
  console.log(`SameTune running at ${config.baseUrl}`);
  if (!config.spotifyConfigured) console.log('Spotify is not configured yet: see README.md');
});
