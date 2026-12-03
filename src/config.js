const env = process.env;
const isProd = env.NODE_ENV === 'production';
const port = Number(env.PORT || 3000);

export const config = {
  isProd,
  port,
  // Only listen on this machine; Caddy in front handles the outside world and HTTPS
  host: env.HOST || '127.0.0.1',
  contactEmail: env.CONTACT_EMAIL || '',
  // Shown on the About, Privacy and Terms pages
  operatorName: env.OPERATOR_NAME || '',
  operatorAddress: env.OPERATOR_ADDRESS || '',      // optional; required in some countries (e.g. Germany)
  operatorCountry: env.OPERATOR_COUNTRY || '',      // whose law applies to the terms
  sourceUrl: env.SOURCE_URL || '',                  // link to the GitHub repository
  hostingProvider: env.HOSTING_PROVIDER || '',      // e.g. "Hetzner Online GmbH (Germany)"
  emailProvider: env.EMAIL_PROVIDER || '',          // e.g. "Brevo (France)"
  // Accounts (by confirmed email) that may see and handle reports at /moderate. Nothing else of the database.
  moderatorEmails: new Set(String(env.MODERATOR_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)),
  backupDir: env.BACKUP_DIR || 'backups',
  backupKeepDays: Number(env.BACKUP_KEEP_DAYS ?? 14),
  baseUrl: (env.BASE_URL || `http://127.0.0.1:${port}`).replace(/\/$/, ''),
  spotifyClientId: env.SPOTIFY_CLIENT_ID || '',
  spotifyClientSecret: env.SPOTIFY_CLIENT_SECRET || '',
  sessionSecret: env.SESSION_SECRET || '',
  threshold: Number(env.MATCH_THRESHOLD ?? 60),
  candidateLimit: Number(env.CANDIDATE_LIMIT ?? 2000),
  minAge: Number(env.MIN_AGE ?? 16),
  // The test-user page needs both: DEV_FAKE_LOGIN=1 and the one address that may unlock it with an emailed code
  devLoginEmail: String(env.DEV_LOGIN_EMAIL || '').trim().toLowerCase(),
  devFakeLogin: env.DEV_FAKE_LOGIN === '1' && !isProd && Boolean(String(env.DEV_LOGIN_EMAIL || '').trim()),
  smtp: {
    host: env.SMTP_HOST || '',
    port: Number(env.SMTP_PORT || 587),
    user: env.SMTP_USER || '',
    pass: env.SMTP_PASS || '',
    from: env.MAIL_FROM || env.SMTP_USER || '',
    // Where replies go when people answer a noreply@ email (e.g. support@sametune.app). Empty = no Reply-To.
    replyTo: env.MAIL_REPLY_TO || '',
  },
};

config.spotifyConfigured = Boolean(config.spotifyClientId && config.spotifyClientSecret);
// "Log in with Spotify" (OAuth). Off by default: in Spotify's development mode only 5 allowlisted
// accounts can use it. Without it, people verify their username with a playlist (see /spotify).
config.spotifyLogin = config.spotifyConfigured && env.SPOTIFY_LOGIN === '1';

if (isProd && (!config.sessionSecret || config.sessionSecret === 'change-me')) {
  throw new Error('Set SESSION_SECRET to a long random string before running in production.');
}
if (isProd) {
  const missing = ['OPERATOR_NAME', 'CONTACT_EMAIL', 'HOSTING_PROVIDER'].filter((k) => !env[k]);
  if (missing.length) console.warn(`⚠️  Fill in ${missing.join(', ')}: the privacy page and terms need them.`);
}
if (env.DEV_FAKE_LOGIN === '1' && !isProd && !config.devLoginEmail) {
  console.warn('⚠️  DEV_FAKE_LOGIN=1 but DEV_LOGIN_EMAIL is empty: the test-user page stays off.');
}
if (!config.sessionSecret || config.sessionSecret === 'change-me') {
  config.sessionSecret = 'dev-only-insecure-secret';
}
