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

// Sends one email. Returns true if it was handed over (or printed, without SMTP).
export async function sendRaw(to, subject, text) {
  if (!transport) {
    console.log(`\n[email to ${to}] ${subject}\n${text}\n`);
    return true;
  }
  try {
    await transport.sendMail({
      from: config.smtp.from,
      ...(config.smtp.replyTo && { replyTo: config.smtp.replyTo }),
      to,
      subject,
      text,
    });
    return true;
  } catch (err) {
    console.error('Email failed:', err.message);
    return false;
  }
}

// Only people who turned emails on AND confirmed their address get notifications
const wantsEmail = (user) => Boolean(user?.notify_email && user.email && user.email_verified);

async function send(user, subject, text) {
  if (!wantsEmail(user)) return true;
  return sendRaw(user.email, subject, text);
}

const footer = () =>
  `\n\nSee your matches: ${config.baseUrl}/matches\n` +
  `Don't want these emails? Untick "Email me" on ${config.baseUrl}/profile\n`;

// foundByThem: they don't fit *your* searches that well, but you fit their described soulmate.
export function notifyNewMatch(user, matchId, score, { foundByThem = false } = {}) {
  if (!wantsEmail(user)) return;
  stmt.queue.run(user.id, matchId, score, foundByThem ? 1 : 0);
}

// Both said yes. No usernames here: each person decides on the site whether to share theirs.
export function notifyMutual(user) {
  return send(
    user,
    "It's mutual: you and a musical soulmate both said yes",
    'You and one of your musical soulmates both said "I\'d like to connect".\n\n' +
      'You can now choose whether to share your Spotify username with them. Only if you want to.' + footer(),
  );
}

// The other person chose to share their username with this user
export function notifyShared(user, other) {
  return send(
    user,
    'Your musical soulmate shared their Spotify username',
    `Your musical soulmate chose to share their Spotify profile with you: ${other.spotify_id}\n${other.profile_url}${footer()}`,
  );
}

// One summary email per person with new matches since the last run.
export async function sendDigests() {
  let sent = 0;
  for (const row of stmt.pending.all()) {
    const user = stmt.user.get(row.user_id);
    const found = row.total - row.found_by_them;
    const lines = [];
    if (found) lines.push(`${found} new possible musical soulmate${found === 1 ? '' : 's'}${row.best ? ` (best match: ${row.best}%)` : ''}`);
    if (row.found_by_them) lines.push(`${row.found_by_them} ${row.found_by_them === 1 ? 'person is' : 'people are'} looking for someone just like you`);
    const subject = found
      ? `You have ${found} new possible musical soulmate${found === 1 ? '' : 's'}`
      : 'Someone is looking for someone just like you';
    const ok = await send(user, subject, `Since our last email:\n\n- ${lines.join('\n- ')}\n\n` +
      'If you both say yes, you can each choose whether to share your Spotify username.' + footer());
    if (ok) {
      stmt.done.run(row.user_id, row.last_id);
      sent++;
    }
  }
  return sent;
}
