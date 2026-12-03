// The test-user page (/dev/login) is only for the person running the server.
// They enter their address (DEV_LOGIN_EMAIL in the settings) and get a 6-digit code by email.
// Any other address gets the same "code sent" page, so the page doesn't reveal which address works.
import crypto from 'node:crypto';
import { config } from './config.js';
import { sendRaw } from './notify.js';
import { normalEmail } from './loginlink.js';

const CODE_VALID_MS = 10 * 60_000;
const RESEND_AFTER_MS = 60_000;     // at most one code a minute
const MAX_TRIES = 5;                // wrong guesses before a code stops working
const LOCKOUT_MS = 15 * 60_000;     // no new code for a while after a code was used up by wrong guesses
export const DEV_SESSION_MS = 12 * 60 * 60_000; // a correct code unlocks this browser for 12 hours

const hash = (code) => crypto.createHash('sha256').update(code).digest();
let pending = null;   // { hash, expires, tries, sent }: only one code at a time (there's only one owner)
let lockedUntil = 0;

export async function requestDevCode(rawEmail) {
  if (!config.devLoginEmail || normalEmail(rawEmail) !== config.devLoginEmail) return;
  const now = Date.now();
  if (now < lockedUntil) return;
  if (pending && now - pending.sent < RESEND_AFTER_MS) return;
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  pending = { hash: hash(code), expires: now + CODE_VALID_MS, tries: 0, sent: now };
  console.log('[dev login] code requested');
  await sendRaw(
    config.devLoginEmail,
    `SameTune dev login code: ${code}`,
    `Your code for the SameTune test-user page:\n\n${code}\n\nIt works for 10 minutes.\n\n` +
      `If you didn't ask for this, someone knows your address and tried to open /dev/login. ` +
      `They can't get in without this code.\n`,
  );
}

// True if the code is right. Every code works once; 5 wrong guesses also use it up.
export function checkDevCode(raw) {
  const code = String(raw || '').replace(/\D/g, '');
  if (!pending || pending.expires < Date.now()) {
    pending = null;
    return false;
  }
  pending.tries += 1;
  const ok = code.length === 6 && crypto.timingSafeEqual(hash(code), pending.hash);
  if (ok) {
    pending = null;
    console.log('[dev login] unlocked');
  } else if (pending.tries >= MAX_TRIES) {
    pending = null;
    lockedUntil = Date.now() + LOCKOUT_MS;
    console.warn('[dev login] too many wrong codes: locked for 15 minutes');
  }
  return ok;
}

export const devUnlocked = (req) => Boolean(config.devFakeLogin && req.session?.devUntil > Date.now());
