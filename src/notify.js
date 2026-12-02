// Email notifications.
//  - New matches are collected and sent as ONE daily summary email (sendDigests, run by a timer).
//  - "It's mutual" is sent right away, because it's the moment people are waiting for.
// Without SMTP settings, emails are printed to the console instead.
// In-app notifications (the badge on "Matches") work without any of this.
import nodemailer from 'nodemailer';
import { config } from './config.js';
import { db } from './db.js';

const transport = config.smtp.host
  ? nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
    })
  : null;

const stmt = {
  queue: db.prepare('INSERT INTO pending_emails (user_id, match_id, score, found_by_them) VALUES (?, ?, ?, ?)'),
  pending: db.prepare(`
    SELECT user_id, MAX(id) AS last_id, COUNT(*) AS total, SUM(found_by_them) AS found_by_them,
      MAX(CASE WHEN found_by_them = 0 THEN score END) AS best
    FROM pending_emails GROUP BY user_id`),
  user: db.prepare('SELECT * FROM users WHERE id = ?'),
  done: db.prepare('DELETE FROM pending_emails WHERE user_id = ? AND id <= ?'),
};

// Returns true if the email was handed over (or printed, without SMTP)
async function send(user, subject, text) {
  if (!user.notify_email || !user.email) return true;
  if (!transport) {
    console.log(`\n[email to ${user.email}] ${subject}\n${text}\n`);
    return true;
  }
  try {
    await transport.sendMail({ from: config.smtp.from, to: user.email, subject, text });
    return true;
  } catch (err) {
    console.error(`Email to user ${user.id} failed:`, err.message);
    return false;
  }
}

const footer = () =>
  `\n\nSee your matches: ${config.baseUrl}/matches\n` +
  `Don't want these emails? Untick "Email me" on ${config.baseUrl}/profile\n`;

// foundByThem: they don't fit *your* searches that well, but you fit their described twin.
export function notifyNewMatch(user, matchId, score, { foundByThem = false } = {}) {
  if (!user.notify_email || !user.email) return;
  stmt.queue.run(user.id, matchId, score, foundByThem ? 1 : 0);
}

export function notifyMutual(user, other) {
  return send(
    user,
    "It's mutual: meet your music twin",
    `You and your music twin both said yes.\n\nTheir Spotify username is ${other.spotify_id}: ${other.profile_url}${footer()}`,
  );
}

// One summary email per person with new matches since the last run.
export async function sendDigests() {
  let sent = 0;
  for (const row of stmt.pending.all()) {
    const user = stmt.user.get(row.user_id);
    const twins = row.total - row.found_by_them;
    const lines = [];
    if (twins) lines.push(`${twins} new possible music twin${twins === 1 ? '' : 's'}${row.best ? ` (best match: ${row.best}%)` : ''}`);
    if (row.found_by_them) lines.push(`${row.found_by_them} ${row.found_by_them === 1 ? 'person is' : 'people are'} looking for someone just like you`);
    const subject = twins
      ? `You have ${twins} new possible music twin${twins === 1 ? '' : 's'}`
      : 'Someone is looking for someone just like you';
    const ok = await send(user, subject, `Since our last email:\n\n- ${lines.join('\n- ')}\n\n` +
      (config.reveal === 'mutual' ? 'If you both say yes, you will see each other\'s Spotify username.' : '') + footer());
    if (ok) {
      stmt.done.run(row.user_id, row.last_id);
      sent++;
    }
  }
  return sent;
}
