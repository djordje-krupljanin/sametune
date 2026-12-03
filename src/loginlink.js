// Sign up and log in with an email link (no passwords).
// Someone enters their email address and gets a single-use link. Opening it logs them in to the account
// with that confirmed address, or creates the account if there is none yet. So the address is always
// confirmed before an account exists, and nobody can sign up with someone else's address.
import crypto from 'node:crypto';
import { db, tx } from './db.js';
import { config } from './config.js';
import { sendRaw } from './notify.js';

const VALID_FOR_MS = 30 * 60 * 1000;
const RESEND_AFTER_MS = 60 * 1000; // at most one link a minute per address, so nobody can flood an inbox
const hash = (token) => crypto.createHash('sha256').update(token).digest('hex');
export const normalEmail = (email) => String(email || '').trim().toLowerCase();
export const looksLikeEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 200;

const stmt = {
  cleanup: db.prepare('DELETE FROM email_links WHERE expires < ?'),
  recent: db.prepare('SELECT 1 FROM email_links WHERE email = ? AND created > ?'),
  add: db.prepare('INSERT INTO email_links (token_hash, email, expires, created) VALUES (?, ?, ?, ?)'),
  take: db.prepare('DELETE FROM email_links WHERE token_hash = ? RETURNING email, expires'),
  forgetLinks: db.prepare('DELETE FROM email_links WHERE email = ?'),
  account: db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE AND email_verified = 1 ORDER BY id LIMIT 1'),
  // Someone may have typed this address into an older account without ever confirming it: it isn't theirs
  dropUnconfirmed: db.prepare('UPDATE users SET email = NULL, notify_email = 0 WHERE email = ? COLLATE NOCASE AND email_verified = 0'),
  create: db.prepare('INSERT INTO users (email, email_verified, notify_email) VALUES (?, 1, 1) RETURNING *'),
};

// Sends a sign-up or login link. The page shown afterwards is the same either way, so nobody can use
// this to find out who has an account.
export async function sendAccountLink(rawEmail) {
  const email = normalEmail(rawEmail);
  const now = Date.now();
  stmt.cleanup.run(now);
  if (stmt.recent.get(email, now - RESEND_AFTER_MS)) return;
  const token = crypto.randomBytes(32).toString('base64url');
  stmt.add.run(hash(token), email, now + VALID_FOR_MS, now);
  const link = `${config.baseUrl}/login/link?token=${token}`;
  const known = Boolean(stmt.account.get(email));
  await sendRaw(
    email,
    known ? 'Your SameTune login link' : 'Confirm your email to create your SameTune account',
    known
      ? `Hi!\n\nOpen this link within 30 minutes to log in to SameTune:\n\n${link}\n\n` +
        `If you didn't ask for this, just ignore this email. Nobody can log in without the link.\n`
      : `Hi!\n\nSomeone (hopefully you) wants to create a SameTune account with this address.\n` +
        `Open this link within 30 minutes to confirm it and create your account:\n\n${link}\n\n` +
        `If this wasn't you, just ignore this email: no account is created.\n`,
  );
}

// Uses up a link. Returns { user, created } or null if the link is wrong or expired.
export function useAccountLink(token) {
  if (typeof token !== 'string' || token.length < 20) return null;
  return tx(() => {
    const row = stmt.take.get(hash(token));
    if (!row || row.expires < Date.now()) return null;
    stmt.forgetLinks.run(row.email); // older links for the same address stop working too
    const existing = stmt.account.get(row.email);
    if (existing) return { user: existing, created: false };
    stmt.dropUnconfirmed.run(row.email);
    return { user: stmt.create.get(row.email), created: true };
  });
}
