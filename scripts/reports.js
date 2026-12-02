// Shows open reports, grouped by the reported Spotify username.
// Usage: npm run reports
//        npm run reports -- --dismiss <spotify-username>   (looked at it, no action needed)
// To remove someone for good: npm run ban -- <spotify-username> "reason"
import { openReports, dismissReports } from '../src/safety.js';

const args = process.argv.slice(2);
if (args[0] === '--dismiss') {
  if (!args[1]) {
    console.error('Usage: npm run reports -- --dismiss <spotify-username>');
    process.exit(1);
  }
  console.log(`Dismissed ${dismissReports(args[1])} report(s) about ${args[1]}.`);
  process.exit(0);
}

const rows = openReports();
if (!rows.length) {
  console.log('No open reports. 🎉');
} else {
  console.log(`${rows.length} reported account(s):\n`);
  for (const r of rows) {
    console.log(`  ${r.reported}`);
    console.log(`    ${r.reports} report(s) · reasons: ${r.reasons} · first ${r.first} · last ${r.last}`);
    console.log(`    Spotify profile: https://open.spotify.com/user/${encodeURIComponent(r.reported)}\n`);
  }
  console.log('Ban:     npm run ban -- <username> "reason"');
  console.log('Dismiss: npm run reports -- --dismiss <username>');
}
