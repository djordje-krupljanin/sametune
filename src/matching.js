// Finds and stores possible matches for one user. Runs whenever someone saves their
// profile or logs in (their top artists may have changed).
//
// Every pair gets three scores:
//   like      "someone like me" (same for both people)
//   mine      how well they fit MY described soulmate
//   theirs    how well I fit THEIR described soulmate
// A pair is stored as soon as any of them reaches the threshold. The matches page then
// shows the highest score, filterable by search type.
//
// Scaling: only users who share an artist (or have / want the right soulmate artist) are
// compared, via indexed lookups, capped at the N with the most overlap.
import { safetyId } from './safety.js';
import { SQL_STILL_SHOWN, expiredUnverified } from './users.js';
import { db, tx } from './db.js';
import { config } from './config.js';
import { scorePair, scoreWanted, agesCompatible, MAX_AGE_GAP } from './score.js';
import { notifyNewMatch } from './notify.js';

const stmt = {
  user: db.prepare('SELECT * FROM users WHERE id = ?'),
  artists: db.prepare(`
    SELECT ua.artist_id, ua.artist_name, ag.genres FROM user_artists ua
    LEFT JOIN artist_genres ag ON ag.artist_id = ua.artist_id
    WHERE ua.user_id = ? ORDER BY ua.rank`),
  // Genres of a list of artists (for a profile that isn't saved yet)
  genresOf: db.prepare('SELECT artist_id, genres FROM artist_genres WHERE artist_id IN (SELECT value FROM json_each(?))'),
  candidates: db.prepare(`
    SELECT c.id, SUM(c.n) AS overlap
    FROM (
      -- people who listen to my artists, or to the artist my described soulmate loves
      SELECT ua.user_id AS id, COUNT(*) AS n
      FROM user_artists ua
      WHERE ua.user_id <> :me
        AND (ua.artist_id IN (SELECT artist_id FROM user_artists WHERE user_id = :me) OR ua.artist_id = :twin)
      GROUP BY ua.user_id
      UNION ALL
      -- people whose described soulmate loves one of my artists
      SELECT u.id, 1 FROM users u
      WHERE u.id <> :me AND u.twin_artist_id IN (SELECT artist_id FROM user_artists WHERE user_id = :me)
    ) c
    JOIN users u ON u.id = c.id
    WHERE u.complete = 1
      AND ABS(u.birth_year - :birth_year) <= ${MAX_AGE_GAP}
      -- people who never verified their Spotify account drop out after 14 days
      AND ${SQL_STILL_SHOWN}
      -- never match people who blocked each other (see safetyId() in safety.js)
      AND NOT EXISTS (
        SELECT 1 FROM blocks b
        WHERE (b.blocker = :me_key AND b.blocked = COALESCE(u.spotify_id, 'account:' || u.id))
           OR (b.blocker = COALESCE(u.spotify_id, 'account:' || u.id) AND b.blocked = :me_key))
    GROUP BY c.id
    ORDER BY overlap DESC
    LIMIT :limit`),
  myMatches: db.prepare('SELECT * FROM matches WHERE user_a = :me OR user_b = :me'),
  insert: db.prepare(`
    INSERT INTO matches (user_a, user_b, like_score, like_reasons, a_desc_score, b_desc_score, a_desc_reasons, b_desc_reasons)
    VALUES (:a, :b, :like_score, :like_reasons, :a_desc_score, :b_desc_score, :a_desc_reasons, :b_desc_reasons)`),
  update: db.prepare(`
    UPDATE matches SET like_score = :like_score, like_reasons = :like_reasons,
      a_desc_score = :a_desc_score, b_desc_score = :b_desc_score,
      a_desc_reasons = :a_desc_reasons, b_desc_reasons = :b_desc_reasons
    WHERE id = :id`),
  remove: db.prepare('DELETE FROM matches WHERE id = ?'),
  // Like "candidates", for a profile that isn't saved yet (its artists come as a JSON list)
  previewCandidates: db.prepare(`
    SELECT c.id, SUM(c.n) AS overlap
    FROM (
      SELECT ua.user_id AS id, COUNT(*) AS n
      FROM user_artists ua
      WHERE ua.artist_id IN (SELECT value FROM json_each(:artists)) OR ua.artist_id = :twin
      GROUP BY ua.user_id
      UNION ALL
      SELECT u.id, 1 FROM users u WHERE u.twin_artist_id IN (SELECT value FROM json_each(:artists))
    ) c
    JOIN users u ON u.id = c.id
    WHERE u.complete = 1
      AND ABS(u.birth_year - :birth_year) <= ${MAX_AGE_GAP}
      AND ${SQL_STILL_SHOWN}
    GROUP BY c.id
    ORDER BY overlap DESC
    LIMIT :limit`),
};

export function loadProfile(id) {
  const user = stmt.user.get(id);
  if (!user) return null;
  const rows = stmt.artists.all(id);
  user.artists = new Map(rows.map((r) => [r.artist_id, r.artist_name]));
  // Genres per artist, where Spotify told us (for "artists in the same genre" in score.js)
  user.artistGenres = new Map(rows.filter((r) => r.genres).map((r) => [r.artist_id, r.genres.split(',')]));
  return user;
}

export function findMatchesFor(userId, { notify = true } = {}) {
  const me = loadProfile(userId);
  // Someone who never verified in time is hidden from everyone: don't make (or email about) new matches with them
  if (!me || !me.complete || expiredUnverified(me)) return [];
  const T = config.threshold;

  const existing = new Map();
  for (const m of stmt.myMatches.all({ me: userId })) {
    existing.set(m.user_a === userId ? m.user_b : m.user_a, m);
  }

  const created = [];
  tx(() => {
    const checked = new Set();
    for (const { id } of stmt.candidates.all({ me: userId, me_key: safetyId(me), birth_year: me.birth_year, twin: me.twin_artist_id ?? null, limit: config.candidateLimit })) {
      checked.add(id);
      const other = loadProfile(id);
      const match = existing.get(id);
      // Safety rule first: ages too far apart (or a minor and an adult) never match,
      // and an existing match is removed, e.g. after someone changed their birth year
      if (!agesCompatible(me.birth_year, other.birth_year)) {
        if (match) stmt.remove.run(match.id);
        continue;
      }
      const like = scorePair(me, other);
      const mine = scoreWanted(me, other);
      const theirs = scoreWanted(other, me);

      if (like.score >= T || mine.score >= T || theirs.score >= T) {
        const iAmA = userId < id;
        const [a, b] = iAmA ? [mine, theirs] : [theirs, mine];
        const row = {
          like_score: like.score,
          like_reasons: JSON.stringify(like.reasons),
          a_desc_score: a.score,
          b_desc_score: b.score,
          a_desc_reasons: JSON.stringify(a.reasons),
          b_desc_reasons: JSON.stringify(b.reasons),
        };
        if (match) {
          stmt.update.run({ id: match.id, ...row });
        } else {
          const { lastInsertRowid } = stmt.insert.run({ a: iAmA ? userId : id, b: iAmA ? id : userId, ...row });
          created.push({
            other,
            matchId: Number(lastInsertRowid),
            mine: Math.max(like.score, mine.score),
            theirs: Math.max(like.score, theirs.score),
          });
        }
      } else if (match && match.a_state === 0 && match.b_state === 0) {
        stmt.remove.run(match.id); // no longer a match and nobody has answered yet
      }
    }
    // Old matches with people who are no longer candidates at all
    for (const [otherId, match] of existing) {
      if (checked.has(otherId)) continue;
      const unanswered = match.a_state === 0 && match.b_state === 0;
      const other = stmt.user.get(otherId);
      if (unanswered || !other || !agesCompatible(me.birth_year, other.birth_year)) stmt.remove.run(match.id);
    }
  });

  if (notify) {
    for (const { other, matchId, mine, theirs } of created) {
      notifyNewMatch(me, matchId, mine, { foundByThem: mine < T });
      notifyNewMatch(other, matchId, theirs, { foundByThem: theirs < T });
    }
  }
  return created;
}

// ---------- Matches for a profile that isn't saved (yet) ----------
// New visitors see their possible matches before they have an account. Nothing is stored and nobody is
// told: the same scoring as findMatchesFor, for a profile as readProfileForm() in server.js makes it.
export function previewMatches(p) {
  const me = {
    id: 0,
    city: p.city, city_key: p.city_key, country: p.country, birth_year: p.birth_year,
    zodiac: p.zodiac, listen_time: p.listen_time, since_year: p.since_year,
    fav_artist_id: p.fav?.id ?? null, genres: p.genres?.length ? p.genres.join(',') : null,
    twin_genres: p.twin.genres?.length ? p.twin.genres.join(',') : null,
    twin_city: p.twin.city, twin_city_key: p.twin.city_key, twin_country: p.twin.country,
    twin_age_min: p.twin.age_min, twin_age_max: p.twin.age_max, twin_zodiac: p.twin.zodiac,
    twin_listen_time: p.twin.listen_time, twin_since_year: p.twin.since_year,
    twin_artist_id: p.twin.artist?.id ?? null, twin_artist_name: p.twin.artist?.name ?? null,
    // Like a saved profile: the artists plus the favourite
    artists: new Map([...p.artists.map((a) => [a.id, a.name]), ...(p.fav ? [[p.fav.id, p.fav.name]] : [])]),
  };
  const ids = JSON.stringify([...me.artists.keys()]);
  me.artistGenres = new Map(stmt.genresOf.all(ids).map((r) => [r.artist_id, r.genres.split(',')]));
  const T = config.threshold;
  const found = [];
  for (const { id } of stmt.previewCandidates.all({
    artists: ids, twin: me.twin_artist_id,
    birth_year: me.birth_year, limit: config.candidateLimit,
  })) {
    const other = loadProfile(id);
    if (!agesCompatible(me.birth_year, other.birth_year)) continue;
    const like = scorePair(me, other);
    const mine = scoreWanted(me, other);
    const theirs = scoreWanted(other, me);
    if (like.score >= T || mine.score >= T || theirs.score >= T) found.push({ other, like, mine, theirs });
  }
  return found;
}

// ---------- Background matching ----------
// Saving a profile shouldn't wait for matching. Users are queued and matched one at a time
// right after the response is sent. (With many servers, swap this for a real job queue.)
const queue = new Set();
let working = false;

export function queueMatching(userId) {
  queue.add(userId);
  if (!working) {
    working = true;
    setImmediate(work);
  }
}

export const isQueued = (userId) => queue.has(userId);

function work() {
  const next = queue.values().next();
  if (next.done) {
    working = false;
    return;
  }
  queue.delete(next.value);
  try {
    findMatchesFor(next.value);
  } catch (err) {
    console.error(`Matching for user ${next.value} failed:`, err);
  }
  setImmediate(work);
}
