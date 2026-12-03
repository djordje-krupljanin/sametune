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
import { scorePair, scoreWanted, agesCompatible } from './score.js';
import { notifyNewMatch } from './notify.js';

const stmt = {
  user: db.prepare('SELECT * FROM users WHERE id = ?'),
  artists: db.prepare('SELECT artist_id, artist_name FROM user_artists WHERE user_id = ? ORDER BY rank'),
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
      AND ABS(u.birth_year - :birth_year) <= 20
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
};

export function loadProfile(id) {
  const user = stmt.user.get(id);
  if (!user) return null;
  user.artists = new Map(stmt.artists.all(id).map((r) => [r.artist_id, r.artist_name]));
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
