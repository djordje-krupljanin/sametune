// Sign up and log in by email (no passwords).
// Someone enters their email address and gets an email with a single-use link AND a 6-digit code.
//  - The link: for reading the email on the same device (tap it, done).
//  - The code: for reading it on another device, e.g. asked on a laptop, email read on a phone. They type
//    the code on the laptop, so the laptop gets logged in instead of the phone.
// Either one logs them in to the account with that confirmed address, or creates the account if there is
// none yet. So the address is always confirmed before an account exists.
//
// New visitors fill in their profile and see their matches first, without an account. When they save it,
// the profile (a "draft") waits here with their email and is only saved once the link or code is used.
import crypto from 'node:crypto';
import { db, tx } from './db.js';
import { config } from './config.js';
import { sendRaw } from './notify.js';

const VALID_FOR_MS = 30 * 60 * 1000;
const RESEND_AFTER_MS = 60 * 1000; // at most one email a minute per address, so nobody can flood an inbox
const MAX_CODE_TRIES = 5;          // wrong codes before that email's code stops working
// Beyond "one a minute": at most this many login emails per address per hour and per day. A real person
// needs one or two; this stops someone from sending an address our emails all day long.
const MAX_PER_HOUR = 3;
const MAX_PER_DAY = 10;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const hash = (token) => crypto.createHash('sha256').update(token).digest('hex');
export const normalEmail = (email) => String(email || '').trim().toLowerCase();
export const looksLikeEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 200;

const stmt = {
  cleanup: db.prepare('DELETE FROM email_links WHERE expires < ?'),
  recent: db.prepare('SELECT 1 FROM email_links WHERE email = ? AND created > ?'),
  add: db.prepare('INSERT INTO email_links (token_hash, email, expires, created, code_hash, draft) VALUES (?, ?, ?, ?, ?, ?)'),
  take: db.prepare('DELETE FROM email_links WHERE token_hash = ? RETURNING email, expires, draft'),
  // The newest email for this address: only its code counts
  latest: db.prepare('SELECT token_hash, code_hash, expires, tries, draft FROM email_links WHERE email = ? ORDER BY created DESC LIMIT 1'),
  wrongCode: db.prepare('UPDATE email_links SET tries = tries + 1 WHERE token_hash = ? RETURNING tries'),
  dropLink: db.prepare('DELETE FROM email_links WHERE token_hash = ?'),
  forgetLinks: db.prepare('DELETE FROM email_links WHERE email = ?'),
  account: db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE AND email_verified = 1 ORDER BY id LIMIT 1'),
  // Someone may have typed this address into an older account without ever confirming it: it isn't theirs
  dropUnconfirmed: db.prepare('UPDATE users SET email = NULL, notify_email = 0 WHERE email = ? COLLATE NOCASE AND email_verified = 0'),
  create: db.prepare('INSERT INTO users (email, email_verified, notify_email) VALUES (?, 1, 1) RETURNING *'),
  oldSends: db.prepare('DELETE FROM email_sends WHERE sent < ?'),
  sends: db.prepare('SELECT COUNT(*) AS day, COUNT(CASE WHEN sent > :hour THEN 1 END) AS hour FROM email_sends WHERE email_hash = :h AND sent > :day'),
  addSend: db.prepare('INSERT INTO email_sends (email_hash, sent) VALUES (?, ?)'),
};

// Counts a login email for this address. false if it already got too many: then none is sent. The page
// shown is the same either way, so this doesn't tell anyone anything about the address.
function mayEmail(email, now) {
  stmt.oldSends.run(now - DAY_MS);
  const h = hash(`sends:${email}`);
  const { day, hour } = stmt.sends.get({ h, day: now - DAY_MS, hour: now - HOUR_MS });
  if (day >= MAX_PER_DAY || hour >= MAX_PER_HOUR) {
    console.log('[login email] limit reached for an address, not sent');
    return false;
  }
  stmt.addSend.run(h, now);
  return true;
}

// Sends a sign-up or login email. The page shown afterwards is the same either way, so nobody can use
// this to find out who has an account. `draft`: a filled-in profile (JSON) to save once it's used.
export async function sendAccountLink(rawEmail, { draft = null } = {}) {
  const email = normalEmail(rawEmail);
  const now = Date.now();
  stmt.cleanup.run(now);
  if (stmt.recent.get(email, now - RESEND_AFTER_MS)) return;
  if (!mayEmail(email, now)) return;
  const token = crypto.randomBytes(32).toString('base64url');
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  stmt.add.run(hash(token), email, now + VALID_FOR_MS, now, hash(`${email}:${code}`), draft);
  const link = `${config.baseUrl}/login/link?token=${token}`;
  const known = Boolean(stmt.account.get(email));
  let intro;
  if (known) intro = 'Here\'s how to log in to SameTune.';
  else if (draft) intro = 'Here\'s how to save your SameTune profile.';
  else intro = 'Here\'s how to create your SameTune account.';
  const ignore = known
    ? 'Didn\'t ask for this? Just ignore this email. Nobody can log in without the link or code.'
    : 'Didn\'t ask for this? Just ignore this email. No account is created.';
  await sendRaw(
    email,
    known ? `Your SameTune login code: ${code}` : `Your SameTune code: ${code}`,
    `Hi!\n\n${intro}\n\n` +
      `On this device, open this link:\n${link}\n\n` +
      `On another device, like your computer, type this code there:\n${code}\n\n` +
      `Both work once, within 30 minutes.\n\n${ignore}\n`,
  );
}

// Logs in to the account of a confirmed address, or creates it. Every email for that address stops working.
function finishLogin(email, draft) {
  stmt.forgetLinks.run(email);
  const existing = stmt.account.get(email);
  if (existing) return { user: existing, created: false, draft };
  stmt.dropUnconfirmed.run(email);
  return { user: stmt.create.get(email), created: true, draft };
}

// Uses up a link. Returns { user, created, draft } or null if the link is wrong or expired.
export function useAccountLink(token) {
  if (typeof token !== 'string' || token.length < 20) return null;
  return tx(() => {
    const row = stmt.take.get(hash(token));
    if (!row || row.expires < Date.now()) return null;
    return finishLogin(row.email, row.draft);
  });
}

// Uses the 6-digit code from the newest email to that address. Returns { user, created, draft } or null.
// 5 wrong codes use it up; together with "one email a minute" that makes guessing hopeless.
export function useAccountCode(rawEmail, rawCode) {
  const email = normalEmail(rawEmail);
  const code = String(rawCode || '').replace(/\D/g, '');
  if (!looksLikeEmail(email) || code.length !== 6) return null;
  return tx(() => {
    const row = stmt.latest.get(email);
    if (!row?.code_hash || row.expires < Date.now() || row.tries >= MAX_CODE_TRIES) return null;
    const ok = crypto.timingSafeEqual(Buffer.from(hash(`${email}:${code}`)), Buffer.from(row.code_hash));
    if (!ok) {
      if (stmt.wrongCode.get(row.token_hash).tries >= MAX_CODE_TRIES) stmt.dropLink.run(row.token_hash);
      return null;
    }
    return finishLogin(email, row.draft);
  });
}
