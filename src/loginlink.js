// Log in again by email: a single-use link, sent only to addresses that were confirmed before.
// (Signing up and logging in otherwise works with the playlist check, see /start.)
import crypto from 'node:crypto';
import { db } from './db.js';
import { config } from './config.js';
import { sendRaw } from './notify.js';

const VALID_FOR_MS = 30 * 60 * 1000;
const hash = (token) => crypto.createHash('sha256').update(token).digest('hex');

const stmt = {
  byEmail: db.prepare('SELECT id, spotify_id, login_token_expires FROM users WHERE email = ? COLLATE NOCASE AND email_verified = 1 ORDER BY id DESC LIMIT 3'),
  setToken: db.prepare('UPDATE users SET login_token_hash = ?, login_token_expires = ? WHERE id = ?'),
  byToken: db.prepare('SELECT id, login_token_expires FROM users WHERE login_token_hash = ?'),
  use: db.prepare('UPDATE users SET login_token_hash = NULL, login_token_expires = NULL WHERE id = ?'),
};

// Sends a login link if a confirmed account has this address. Says nothing about whether one does,
// so nobody can use this to find out who is on SameTune.
export async function sendLoginLinks(email) {
  // At most one link every 2 minutes per account, so nobody can flood someone's inbox
  const accounts = stmt.byEmail.all(String(email).trim())
    .filter((a) => !(a.login_token_expires > Date.now() + VALID_FOR_MS - 2 * 60 * 1000));
  if (!accounts.length) return;
  const lines = accounts.map((a) => {
    const token = crypto.randomBytes(32).toString('base64url');
    stmt.setToken.run(hash(token), Date.now() + VALID_FOR_MS, a.id);
    return (accounts.length > 1 ? `@${a.spotify_id}: ` : '') + `${config.baseUrl}/login/link?token=${token}`;
  });
  await sendRaw(
    email,
    'Your SameTune login link',
    `Hi!\n\nOpen this link within 30 minutes to log in to SameTune:\n\n${lines.join('\n')}\n\n` +
      `If you didn't ask for this, just ignore this email. Nobody can log in without the link.\n`,
  );
}

// Returns the user id and uses up the link, or null if it's wrong or expired
export function useLoginToken(token) {
  if (typeof token !== 'string' || token.length < 20) return null;
  const row = stmt.byToken.get(hash(token));
  if (!row || row.login_token_expires < Date.now()) return null;
  stmt.use.run(row.id);
  return row.id;
}
