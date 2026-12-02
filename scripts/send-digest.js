// Sends the daily summary email to everyone with new matches since the last run.
// On the server this runs once a day via deploy/musictwin-digest.timer.
// Usage: npm run digest
import { sendDigests } from '../src/notify.js';

const sent = await sendDigests();
console.log(`Sent ${sent} summary email${sent === 1 ? '' : 's'}.`);
