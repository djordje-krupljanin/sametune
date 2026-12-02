// Blocking, reporting and banning.
import { db, tx } from './db.js';

export const REPORT_REASONS = [
  ['spam', 'Spam or advertising'],
  ['harassment', 'Harassment or hateful behaviour'],
  ['fake', 'Fake profile or pretending to be someone'],
  ['underage', 'Seems to be under the minimum age'],
  ['other', 'Something else'],
];
const REASON_KEYS = new Set(REPORT_REASONS.map(([k]) => k));

const stmt = {
  block: db.prepare('INSERT OR IGNORE INTO blocks (blocker, blocked) VALUES (?, ?)'),
  report: db.prepare('INSERT INTO reports (reporter, reported, reason) VALUES (?, ?, ?)'),
  removeMatch: db.prepare('DELETE FROM matches WHERE id = ?'),
  isBanned: db.prepare('SELECT 1 FROM banned WHERE spotify_id = ?'),
  ban: db.prepare('INSERT OR REPLACE INTO banned (spotify_id, reason) VALUES (?, ?)'),
  deleteUser: db.prepare('DELETE FROM users WHERE spotify_id = ?'),
  markHandled: db.prepare('UPDATE reports SET handled = 1 WHERE reported = ?'),
  openReports: db.prepare(`
    SELECT reported, COUNT(*) AS reports, GROUP_CONCAT(DISTINCT reason) AS reasons,
      MIN(created_at) AS first, MAX(created_at) AS last
    FROM reports WHERE handled = 0 GROUP BY reported ORDER BY reports DESC, last DESC`),
};

// Blocks the other person in a match (both ways: neither sees the other again).
// With a valid reason it's also reported to the site owner.
export function blockFromMatch(me, other, matchId, reason) {
  tx(() => {
    stmt.block.run(me.spotify_id, other.spotify_id);
    if (REASON_KEYS.has(reason)) stmt.report.run(me.spotify_id, other.spotify_id, reason);
    stmt.removeMatch.run(matchId);
  });
}

export const isBanned = (spotifyId) => Boolean(stmt.isBanned.get(spotifyId));

// Removes the account and keeps the username from signing up again
export function ban(spotifyId, reason = null) {
  return tx(() => {
    stmt.ban.run(spotifyId, reason);
    stmt.markHandled.run(spotifyId);
    return stmt.deleteUser.run(spotifyId).changes > 0;
  });
}

export const openReports = () => stmt.openReports.all();
export const dismissReports = (spotifyId) => stmt.markHandled.run(spotifyId).changes;
