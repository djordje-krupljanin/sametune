// Prints the feedback people sent, newest first, as Markdown (easy to read, or to hand to Claude).
// Usage: npm run feedback                      everything
//        npm run feedback -- --since 2026-12-01 only from that day on
//        npm run feedback -- --json             as JSON instead
// On the server: sametune feedback [--since …] [--json]. To keep a copy on your own computer:
//        ssh root@<server> sametune feedback > feedback.md
// It contains email addresses: keep the copy private and don't commit it to the repository.
import { db } from '../src/db.js';

const args = process.argv.slice(2);
const sinceAt = args.indexOf('--since');
const since = sinceAt >= 0 ? args[sinceAt + 1] : null;
if (sinceAt >= 0 && !/^\d{4}-\d{2}-\d{2}$/.test(since || '')) {
  console.error('Usage: npm run feedback -- --since YYYY-MM-DD');
  process.exit(1);
}

const rows = db.prepare(`
  SELECT f.id, f.created_at, f.text, u.id AS user_id, u.email, u.spotify_id
  FROM feedback f JOIN users u ON u.id = f.user_id
  WHERE f.created_at >= COALESCE(?, '')
  ORDER BY f.created_at DESC, f.id DESC`).all(since);

if (args.includes('--json')) {
  console.log(JSON.stringify(rows, null, 2));
} else if (!rows.length) {
  console.log(since ? `No feedback since ${since}.` : 'No feedback yet.');
} else {
  console.log(`# SameTune feedback${since ? ` since ${since}` : ''} (${rows.length})\n`);
  for (const r of rows) {
    const who = [`account ${r.user_id}`, r.email, r.spotify_id ? `@${r.spotify_id}` : null].filter(Boolean).join(' · ');
    console.log(`## ${r.created_at} UTC · ${who}\n`);
    console.log(`${r.text}\n`);
  }
}
