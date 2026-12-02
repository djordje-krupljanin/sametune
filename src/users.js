import { db, tx } from './db.js';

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
  // Username proven with the playlist check: no email, country, picture or artists from Spotify,
  // so existing values are kept. The person proved the account is theirs, so it's confirmed right away.
  upsertVerified: db.prepare(`
    INSERT INTO users (spotify_id, display_name, profile_url, confirmed)
    VALUES (:spotify_id, :display_name, :profile_url, 1)
    ON CONFLICT (spotify_id) DO UPDATE SET
      display_name = excluded.display_name,
      profile_url  = excluded.profile_url,
      confirmed    = 1
    RETURNING *`),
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
      -- a changed email address has to be confirmed again (SQLite compares with the old value here)
      email_verified = CASE WHEN email IS :email THEN email_verified ELSE 0 END,
      email = :email, notify_email = :notify_email,
      spotify_country = CASE WHEN spotify_country_verified = 1 THEN spotify_country ELSE :spotify_country END,
      twin_country = :twin_country, twin_age_min = :twin_age_min, twin_age_max = :twin_age_max,
      twin_zodiac = :twin_zodiac, twin_listen_time = :twin_listen_time, twin_since_year = :twin_since_year,
      twin_artist_id = :twin_artist_id, twin_artist_name = :twin_artist_name,
      complete = 1, updated_at = CURRENT_TIMESTAMP
    WHERE id = :id`),
};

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

export const upsertVerifiedUser = (profile) => stmt.upsertVerified.get({
  spotify_id: profile.spotify_id,
  display_name: profile.display_name ?? null,
  profile_url: profile.profile_url ?? null,
});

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
      fav_artist_id: p.fav.id,
      genres: p.genres?.length ? p.genres.join(',') : null,
      email: p.email ?? null,
      notify_email: p.notify_email ? 1 : 0,
      spotify_country: p.spotify_country ?? null,
      twin_country: p.twin?.country ?? null,
      twin_age_min: p.twin?.age_min ?? null,
      twin_age_max: p.twin?.age_max ?? null,
      twin_zodiac: p.twin?.zodiac ?? null,
      twin_listen_time: p.twin?.listen_time ?? null,
      twin_since_year: p.twin?.since_year ?? null,
      twin_artist_id: p.twin?.artist?.id ?? null,
      twin_artist_name: p.twin?.artist?.name ?? null,
    });
    stmt.clearFav.run(id);
    // Artists picked in the form (people without "Log in with Spotify" have no top artists from Spotify)
    if (p.artists) setTopArtists(id, p.artists);
    stmt.addArtist.run(id, p.fav.id, p.fav.name, 0);
  });
}
