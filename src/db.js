import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const file = process.env.DATABASE_PATH || 'data/sametune.db';
if (file !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });

export const db = new DatabaseSync(file);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY,
    spotify_id    TEXT UNIQUE,                 -- NULL until the Spotify account is verified
    display_name  TEXT,
    profile_url   TEXT,
    image_url     TEXT,
    email         TEXT,                        -- the account's login address
    notify_email  INTEGER NOT NULL DEFAULT 0,
    confirmed     INTEGER NOT NULL DEFAULT 0,  -- 1 = Spotify account verified (playlist check or Spotify login)
    complete      INTEGER NOT NULL DEFAULT 0,  -- criteria form filled out
    city          TEXT,
    city_key      TEXT,                        -- normalised city for comparing
    country       TEXT,                        -- ISO code, e.g. DK
    birth_year    INTEGER,
    zodiac        TEXT,
    listen_time   TEXT,
    since_year    INTEGER,
    fav_artist_id TEXT,
    created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TEXT
  );

  -- Top artists from Spotify (rank 1..50) plus the chosen favourite (rank 0)
  CREATE TABLE IF NOT EXISTS user_artists (
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    artist_id   TEXT NOT NULL,
    artist_name TEXT NOT NULL,
    rank        INTEGER NOT NULL,
    PRIMARY KEY (user_id, artist_id)
  );
  CREATE INDEX IF NOT EXISTS idx_user_artists_artist ON user_artists(artist_id);
`);

// Added with ALTER so databases from earlier versions keep working.
//  - spotify_country: the country of the Spotify account (can differ from where someone lives).
//    "verified" = it came from Spotify itself rather than from the form.
//  - twin_*: the "someone I describe" profile. NULL = "any".
const TWIN_COLUMNS = {
  spotify_country: 'TEXT',
  spotify_country_verified: 'INTEGER NOT NULL DEFAULT 0',
  match_mode: "TEXT NOT NULL DEFAULT 'me'", // unused since both searches always run
  twin_city: 'TEXT',
  twin_city_key: 'TEXT',
  twin_country: 'TEXT',
  twin_age_min: 'INTEGER',
  twin_age_max: 'INTEGER',
  twin_zodiac: 'TEXT',
  twin_listen_time: 'TEXT',
  twin_since_year: 'INTEGER',
  twin_artist_id: 'TEXT',
  twin_artist_name: 'TEXT',
  twin_genres: 'TEXT', // no longer used (the soulmate's genres were dropped); kept so old databases still open
  terms_accepted_at: 'TEXT', // ticked "I'm old enough and agree to the terms and privacy policy"
  email_verified: 'INTEGER NOT NULL DEFAULT 0', // clicked the confirmation link
  email_token_hash: 'TEXT',      // SHA-256 of the confirmation link token (the token itself is never stored)
  email_token_expires: 'INTEGER', // ms since epoch
  login_token_hash: 'TEXT',      // SHA-256 of an emailed login link token (single use)
  login_token_expires: 'INTEGER', // ms since epoch
  genres: 'TEXT', // up to 5 top genres (Spotify's names, from Wrapped), comma-separated; NULL = none given
  verify_code: 'TEXT',        // the playlist code: kept with the account so it's the same on every device
  verify_expires: 'INTEGER',  // ms since epoch
};
const userColumns = new Set(db.prepare('PRAGMA table_info(users)').all().map((c) => c.name));
for (const [name, type] of Object.entries(TWIN_COLUMNS)) {
  if (!userColumns.has(name)) db.exec(`ALTER TABLE users ADD COLUMN ${name} ${type}`);
}
// Older versions without the soulmate profile: those profiles must be filled in again
if (userColumns.size && !userColumns.has('spotify_country')) db.exec('UPDATE users SET complete = 0');
db.exec('CREATE INDEX IF NOT EXISTS idx_users_twin_artist ON users(twin_artist_id)');
// Accounts used to start with a Spotify username (NOT NULL). Now they start with an email address and
// the username is added once verified, so older databases get the column rebuilt as nullable.
// Done the way SQLite recommends: foreign keys off, copy into a new table, swap, check, foreign keys on.
const spotifyCol = db.prepare('PRAGMA table_info(users)').all().find((c) => c.name === 'spotify_id');
if (spotifyCol?.notnull) {
  const { sql } = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'").get();
  const newSql = sql
    .replace(/^CREATE TABLE "?users"?/, 'CREATE TABLE users_new')
    .replace(/spotify_id(\s+)TEXT NOT NULL UNIQUE/, 'spotify_id$1TEXT UNIQUE');
  const cols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name).join(', ');
  db.exec('PRAGMA foreign_keys = OFF');
  db.exec('BEGIN');
  try {
    db.exec(newSql);
    db.exec(`INSERT INTO users_new (${cols}) SELECT ${cols} FROM users`);
    db.exec('DROP TABLE users');
    db.exec('ALTER TABLE users_new RENAME TO users');
    if (db.prepare('PRAGMA foreign_key_check').all().length) throw new Error('foreign key check failed');
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
}
db.exec('CREATE INDEX IF NOT EXISTS idx_users_twin_artist ON users(twin_artist_id)');
db.exec('CREATE INDEX IF NOT EXISTS idx_users_email ON users(email COLLATE NOCASE)');
// One account per confirmed email address (it's the login). Skipped if an old database has duplicates.
try {
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_verified ON users(email COLLATE NOCASE) WHERE email_verified = 1');
} catch (err) {
  console.warn('⚠️  Some confirmed email addresses are used by more than one account:', err.message);
}

// Sign-up and login links: the account is created (or found) when the link is opened
db.exec(`
  CREATE TABLE IF NOT EXISTS email_links (
    token_hash TEXT PRIMARY KEY,   -- SHA-256 of the token in the link (the token itself is never stored)
    email      TEXT NOT NULL,
    expires    INTEGER NOT NULL,   -- ms since epoch
    created    INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_email_links_email ON email_links(email COLLATE NOCASE);
`);
// Each email also has a 6-digit code for logging in on another device than the one reading the email
const linkColumns = new Set(db.prepare('PRAGMA table_info(email_links)').all().map((c) => c.name));
if (!linkColumns.has('code_hash')) db.exec('ALTER TABLE email_links ADD COLUMN code_hash TEXT');
if (!linkColumns.has('tries')) db.exec('ALTER TABLE email_links ADD COLUMN tries INTEGER NOT NULL DEFAULT 0');
// Feedback from logged-in people (with a confirmed email). Deleted with the account.
// Read it on the server with `sametune feedback` (scripts/feedback.js).
db.exec(`
  CREATE TABLE IF NOT EXISTS feedback (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    text       TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP   -- UTC
  );
  CREATE INDEX IF NOT EXISTS idx_feedback_user ON feedback(user_id, created_at);
`);
// Genres of artists, as Spotify gives them (search and artist lookups). Used for "artists in the same genre"
// in "someone like me". Spotify doesn't always send genres, so this is filled in whenever it does.
db.exec(`
  CREATE TABLE IF NOT EXISTS artist_genres (
    artist_id TEXT PRIMARY KEY,
    genres    TEXT NOT NULL       -- comma-separated Spotify genre names
  );
`);
// When login emails went out, per address, so nobody can flood someone's inbox (see loginlink.js).
// Only a hash of the address, kept for a day.
db.exec(`
  CREATE TABLE IF NOT EXISTS email_sends (
    email_hash TEXT NOT NULL,
    sent       INTEGER NOT NULL      -- ms since epoch
  );
  CREATE INDEX IF NOT EXISTS idx_email_sends ON email_sends(email_hash, sent);
`);
// A profile filled in before having an account ("see your matches first"): saved once the link or code is used
if (!linkColumns.has('draft')) db.exec('ALTER TABLE email_links ADD COLUMN draft TEXT');

// Older versions stored the scores differently: drop them (matches are rebuilt on the next save/login).
const matchColumns = new Set(db.prepare('PRAGMA table_info(matches)').all().map((c) => c.name));
if (matchColumns.size && !matchColumns.has('like_score')) db.exec('DROP TABLE matches');

db.exec(`
  -- One row per pair, with both searches:
  --   like_score     "someone like me": compares where they live etc. (the same for both people)
  --   a_desc_score   "someone I describe": how well B fits A's described soulmate (b_desc_score: the reverse)
  -- state: 0 = no answer yet, 1 = wants to connect, -1 = not interested
  CREATE TABLE IF NOT EXISTS matches (
    id             INTEGER PRIMARY KEY,
    user_a         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_b         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    like_score     INTEGER NOT NULL,
    like_reasons   TEXT NOT NULL,
    a_desc_score   INTEGER NOT NULL,
    b_desc_score   INTEGER NOT NULL,
    a_desc_reasons TEXT NOT NULL,
    b_desc_reasons TEXT NOT NULL,
    a_state    INTEGER NOT NULL DEFAULT 0,
    b_state    INTEGER NOT NULL DEFAULT 0,
    a_seen     INTEGER NOT NULL DEFAULT 0,
    b_seen     INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (user_a, user_b),
    CHECK (user_a < user_b)
  );
  CREATE INDEX IF NOT EXISTS idx_matches_b ON matches(user_b);
`);

// After a mutual "yes", each person decides for themselves whether to share their Spotify username.
// There is deliberately no chat or messaging. Added with ALTER for existing databases.
const MATCH_EXTRA_COLUMNS = {
  a_share: 'INTEGER NOT NULL DEFAULT 0', // 1 = A shares their Spotify username with B
  b_share: 'INTEGER NOT NULL DEFAULT 0',
};
const currentMatchColumns = new Set(db.prepare('PRAGMA table_info(matches)').all().map((c) => c.name));
for (const [name, type] of Object.entries(MATCH_EXTRA_COLUMNS)) {
  if (!currentMatchColumns.has(name)) db.exec(`ALTER TABLE matches ADD COLUMN ${name} ${type}`);
}
// An earlier version had preset icebreaker messages; they were removed (no chat at all)
for (const old of ['a_icebreaker', 'b_icebreaker']) {
  if (currentMatchColumns.has(old)) db.exec(`ALTER TABLE matches DROP COLUMN ${old}`);
}

db.exec(`
  -- New matches waiting for the daily summary email (scripts/send-digest.js)
  CREATE TABLE IF NOT EXISTS pending_emails (
    id            INTEGER PRIMARY KEY,
    user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    match_id      INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    score         INTEGER NOT NULL,
    found_by_them INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_pending_emails_user ON pending_emails(user_id);

  -- Safety records use Spotify usernames, so they survive someone deleting and re-creating an account
  CREATE TABLE IF NOT EXISTS blocks (
    blocker    TEXT NOT NULL,
    blocked    TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (blocker, blocked)
  );
  CREATE INDEX IF NOT EXISTS idx_blocks_blocked ON blocks(blocked);

  CREATE TABLE IF NOT EXISTS reports (
    id         INTEGER PRIMARY KEY,
    reporter   TEXT NOT NULL,
    reported   TEXT NOT NULL,
    reason     TEXT NOT NULL,
    handled    INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS banned (
    spotify_id TEXT PRIMARY KEY,
    reason     TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

export function tx(fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
