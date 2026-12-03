import { db, tx } from './db.js';

// People who never verify their Spotify account stop showing up for others after this many days.
// Used on the matches page, in the new-match count and in matching itself.
export const UNVERIFIED_DAYS = 14;
// The same rule in SQL, for a users row called "u"
export const SQL_STILL_SHOWN = `(u.confirmed = 1 OR u.created_at >= datetime('now', '-${UNVERIFIED_DAYS} days'))`;
const ageInDays = (sqlTime) => (Date.now() - Date.parse(`${String(sqlTime).replace(' ', 'T')}Z`)) / 86_400_000;
export const expiredUnverified = (user) => !user.confirmed && ageInDays(user.created_at) > UNVERIFIED_DAYS;

const stmt = {
  upsert: db.prepare(`
    INSERT INTO users (spotify_id, display_name, profile_url, image_url, email, spotify_country, spotify_country_verified)
    VALUES (:spotify_id, :display_name, :profile_url, :image_url, :email, :spotify_country, :spotify_country IS NOT NULL)
    ON CONFLICT (spotify_id) DO UPDATE SET
      display_name = excluded.display_name,
      profile_url  = excluded.profile_url,
      image_url    = excluded.image_url,
      email        = COALESCE(users.email, excluded.email),
      spotify_country = COALESCE(excluded.spotify_country, users.spotify_country),
      spotify_country_verified = MAX(users.spotify_country_verified, excluded.spotify_country_verified)
    RETURNING *`),
  // The logged-in account proved it owns this Spotify username (playlist check or Spotify login)
  linkSpotify: db.prepare(`
    UPDATE users SET spotify_id = :spotify_id, display_name = :display_name, profile_url = :profile_url,
      image_url = COALESCE(:image_url, image_url),
      spotify_country = COALESCE(:spotify_country, spotify_country),
      spotify_country_verified = MAX(spotify_country_verified, :spotify_country IS NOT NULL),
      confirmed = 1
    WHERE id = :id
    RETURNING *`),
  bySpotify: db.prepare('SELECT * FROM users WHERE spotify_id = ?'),
  byId: db.prepare('SELECT * FROM users WHERE id = ?'),
  clearTop: db.prepare('DELETE FROM user_artists WHERE user_id = ? AND rank > 0'),
  clearFav: db.prepare('DELETE FROM user_artists WHERE user_id = ? AND rank = 0'),
  addArtist: db.prepare('INSERT OR IGNORE INTO user_artists (user_id, artist_id, artist_name, rank) VALUES (?, ?, ?, ?)'),
  topArtists: db.prepare('SELECT artist_id AS id, artist_name AS name FROM user_artists WHERE user_id = ? AND rank > 0 ORDER BY rank'),
  artistName: db.prepare('SELECT artist_name AS name FROM user_artists WHERE user_id = ? AND artist_id = ?'),
  confirm: db.prepare('UPDATE users SET confirmed = 1 WHERE id = ?'),
  acceptTerms: db.prepare('UPDATE users SET terms_accepted_at = COALESCE(terms_accepted_at, CURRENT_TIMESTAMP) WHERE id = ?'),
  remove: db.prepare('DELETE FROM users WHERE id = ?'),
  saveProfile: db.prepare(`
    UPDATE users SET
      city = :city, city_key = :city_key, country = :country, birth_year = :birth_year,
      zodiac = :zodiac, listen_time = :listen_time, since_year = :since_year,
      fav_artist_id = :fav_artist_id, genres = :genres,
      notify_email = :notify_email,
      twin_city = :twin_city, twin_city_key = :twin_city_key, twin_country = :twin_country, twin_age_min = :twin_age_min, twin_age_max = :twin_age_max,
      twin_zodiac = :twin_zodiac, twin_listen_time = :twin_listen_time, twin_since_year = :twin_since_year,
      twin_artist_id = :twin_artist_id, twin_artist_name = :twin_artist_name, twin_genres = :twin_genres,
      complete = 1, updated_at = CURRENT_TIMESTAMP
    WHERE id = :id`),
};

// Artist genres from Spotify (see the artist_genres table). An empty list never replaces a known one.
const genreStmt = {
  save: db.prepare('INSERT INTO artist_genres (artist_id, genres) VALUES (?, ?) ON CONFLICT (artist_id) DO UPDATE SET genres = excluded.genres'),
};
export function saveArtistGenres(artists) {
  for (const a of artists) {
    const genres = (a.genres || []).map((g) => String(g).toLowerCase().replace(/,/g, ' ').trim()).filter(Boolean).slice(0, 10);
    if (a.id && genres.length) genreStmt.save.run(a.id, genres.join(','));
  }
}

export const getUser = (id) => stmt.byId.get(id) || null;
export const getTopArtists = (id) => stmt.topArtists.all(id);
export const getArtistName = (userId, artistId) => stmt.artistName.get(userId, artistId)?.name || null;
export const confirmUser = (id) => stmt.confirm.run(id);
export const acceptTerms = (id) => stmt.acceptTerms.run(id);
export const deleteUser = (id) => stmt.remove.run(id);

function setTopArtists(userId, artists) {
  stmt.clearTop.run(userId);
  artists.forEach((a, i) => stmt.addArtist.run(userId, a.id, a.name, i + 1));
}

export const getUserBySpotify = (spotifyId) => stmt.bySpotify.get(spotifyId) || null;

// An account from before email sign-up (made with the playlist alone, no confirmed email) whose owner now
// signed up with an email and proved the same Spotify username again: the new, still empty account is
// removed and its confirmed email moves to the old one, so the old profile and matches are kept.
export function adoptOldAccount(oldId, newUser) {
  return tx(() => {
    stmt.remove.run(newUser.id);
    db.prepare("UPDATE users SET email = ?, email_verified = 1, notify_email = 1, confirmed = 1 WHERE id = ?").run(newUser.email, oldId);
    return stmt.byId.get(oldId);
  });
}

// Adds the verified Spotify username to an account. Spotify login also brings the top artists.
export function linkSpotify(userId, profile, topArtists = null) {
  return tx(() => {
    const user = stmt.linkSpotify.get({
      id: userId,
      spotify_id: profile.spotify_id,
      display_name: profile.display_name ?? profile.spotify_id,
      profile_url: profile.profile_url ?? null,
      image_url: profile.image_url ?? null,
      spotify_country: profile.spotify_country ?? null,
    });
    if (topArtists?.length) setTopArtists(userId, topArtists);
    // Blocks and reports made before verifying used "account:<id>": move them to the username (see safety.js)
    const old = `account:${userId}`;
    for (const sql of [
      'UPDATE OR IGNORE blocks SET blocker = ? WHERE blocker = ?',
      'UPDATE OR IGNORE blocks SET blocked = ? WHERE blocked = ?',
      'UPDATE reports SET reporter = ? WHERE reporter = ?',
      'UPDATE reports SET reported = ? WHERE reported = ?',
    ]) db.prepare(sql).run(profile.spotify_id, old);
    db.prepare('DELETE FROM blocks WHERE blocker = ? OR blocked = ?').run(old, old); // duplicates left over
    return user;
  });
}

// Called on every login: creates the user the first time, refreshes profile + top artists after that.
export function upsertSpotifyUser(profile, topArtists) {
  return tx(() => {
    const user = stmt.upsert.get({
      spotify_id: profile.spotify_id,
      display_name: profile.display_name ?? null,
      profile_url: profile.profile_url ?? null,
      image_url: profile.image_url ?? null,
      email: profile.email ?? null,
      spotify_country: profile.spotify_country ?? null,
    });
    setTopArtists(user.id, topArtists);
    return user;
  });
}

export function saveProfile(id, p) {
  tx(() => {
    stmt.saveProfile.run({
      id,
      city: p.city,
      city_key: p.city_key,
      country: p.country,
      birth_year: p.birth_year,
      zodiac: p.zodiac,
      listen_time: p.listen_time,
      since_year: p.since_year,
      fav_artist_id: p.fav?.id ?? null, // optional
      genres: p.genres?.length ? p.genres.join(',') : null,
      notify_email: p.notify_email ? 1 : 0,
      twin_city: p.twin?.city ?? null,
      twin_city_key: p.twin?.city_key ?? null,
      twin_country: p.twin?.country ?? null,
      twin_age_min: p.twin?.age_min ?? null,
      twin_age_max: p.twin?.age_max ?? null,
      twin_zodiac: p.twin?.zodiac ?? null,
      twin_listen_time: p.twin?.listen_time ?? null,
      twin_since_year: p.twin?.since_year ?? null,
      twin_artist_id: p.twin?.artist?.id ?? null,
      twin_artist_name: p.twin?.artist?.name ?? null,
      twin_genres: null, // no longer asked: Spotify's Audio Twin has no genres
    });
    stmt.clearFav.run(id);
    // Artists picked in the form (people without "Log in with Spotify" have no top artists from Spotify)
    if (p.artists) setTopArtists(id, p.artists);
    if (p.fav) stmt.addArtist.run(id, p.fav.id, p.fav.name, 0);
  });
}
