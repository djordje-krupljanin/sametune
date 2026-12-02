// Email confirmation: no notification email is sent until the person clicked a link
// sent to that address. Stops people from signing up someone else's address.
import crypto from 'node:crypto';
import { db } from './db.js';
import { config } from './config.js';
import { sendRaw } from './notify.js';

const VALID_FOR_MS = 48 * 60 * 60 * 1000;
const hash = (token) => crypto.createHash('sha256').update(token).digest('hex');

const stmt = {
  setToken: db.prepare('UPDATE users SET email_token_hash = ?, email_token_expires = ? WHERE id = ?'),
  byToken: db.prepare('SELECT id, email_token_expires FROM users WHERE email_token_hash = ?'),
  confirm: db.prepare('UPDATE users SET email_verified = 1, email_token_hash = NULL, email_token_expires = NULL WHERE id = ?'),
};

// Any saved address is confirmed: it allows email notifications (if turned on) and logging in with an email link
export const needsConfirmation = (user) => Boolean(user.email && !user.email_verified);

export async function sendConfirmation(user) {
  const token = crypto.randomBytes(32).toString('base64url');
  stmt.setToken.run(hash(token), Date.now() + VALID_FOR_MS, user.id);
  const link = `${config.baseUrl}/verify-email?token=${token}`;
  return sendRaw(
    user.email,
    'Confirm your email for SameTune',
    `Hi!\n\nSomeone (hopefully you) added this address to a SameTune account.\n` +
      `Please confirm by opening this link within 48 hours:\n\n${link}\n\n` +
      `If this wasn't you, just ignore this email: you won't get anything else from us.\n`,
  );
}

// Returns the user id on success, null if the link is wrong or expired
export function confirmToken(token) {
  if (typeof token !== 'string' || token.length < 20) return null;
  const row = stmt.byToken.get(hash(token));
  if (!row || row.email_token_expires < Date.now()) return null;
  stmt.confirm.run(row.id);
  return row.id;
}
