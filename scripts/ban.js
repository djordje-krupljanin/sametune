// Deletes an account and stops that Spotify username from signing up again.
// Usage: npm run ban -- <spotify-username> "reason"
import { ban } from '../src/safety.js';

const [spotifyId, reason = null] = process.argv.slice(2);
if (!spotifyId) {
  console.error('Usage: npm run ban -- <spotify-username> "reason"');
  process.exit(1);
}
const hadAccount = ban(spotifyId, reason);
console.log(`Banned ${spotifyId}.${hadAccount ? ' Their account and matches were deleted.' : ' (They had no account right now.)'}`);
