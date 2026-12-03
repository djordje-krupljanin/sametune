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

// Safety records use the Spotify username, so they survive someone deleting and re-creating an account.
// Accounts that haven't verified a Spotify account yet are recorded as "account:<id>" instead.
export const safetyId = (user) => user.spotify_id || `account:${user.id}`;
const ACCOUNT_KEY = /^account:(\d+)$/;

const stmt = {
  block: db.prepare('INSERT OR IGNORE INTO blocks (blocker, blocked) VALUES (?, ?)'),
  report: db.prepare('INSERT INTO reports (reporter, reported, reason) VALUES (?, ?, ?)'),
  removeMatch: db.prepare('DELETE FROM matches WHERE id = ?'),
  isBanned: db.prepare('SELECT 1 FROM banned WHERE spotify_id = ?'),
  ban: db.prepare('INSERT OR REPLACE INTO banned (spotify_id, reason) VALUES (?, ?)'),
  deleteUser: db.prepare('DELETE FROM users WHERE spotify_id = ?'),
  deleteAccount: db.prepare('DELETE FROM users WHERE id = ? AND spotify_id IS NULL'),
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
    stmt.block.run(safetyId(me), safetyId(other));
    if (REASON_KEYS.has(reason)) stmt.report.run(safetyId(me), safetyId(other), reason);
    stmt.removeMatch.run(matchId);
  });
}

export const isBanned = (spotifyId) => Boolean(stmt.isBanned.get(spotifyId));

// Removes the account and keeps the username from signing up again
export function ban(spotifyId, reason = null) {
  return tx(() => {
    stmt.ban.run(spotifyId, reason);
    stmt.markHandled.run(spotifyId);
    const account = ACCOUNT_KEY.exec(spotifyId);
    if (account) return stmt.deleteAccount.run(Number(account[1])).changes > 0; // not verified yet: no username
    return stmt.deleteUser.run(spotifyId).changes > 0;
  });
}

export const openReports = () => stmt.openReports.all();
export const dismissReports = (spotifyId) => stmt.markHandled.run(spotifyId).changes;
