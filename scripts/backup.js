// Makes a consistent copy of the database (safe while the site is running) and
// deletes backups older than BACKUP_KEEP_DAYS. On the server this runs every night
// via deploy/musictwin-backup.timer.
// Usage: npm run backup
import fs from 'node:fs';
import path from 'node:path';
import { db } from '../src/db.js';
import { config } from '../src/config.js';

const dir = path.resolve(config.backupDir);
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const file = path.join(dir, `musictwin-${stamp}.db`);
db.prepare('VACUUM INTO ?').run(file);
fs.chmodSync(file, 0o600);
console.log(`Backup written: ${file} (${(fs.statSync(file).size / 1024).toFixed(0)} KB)`);

const cutoff = Date.now() - config.backupKeepDays * 24 * 60 * 60 * 1000;
for (const name of fs.readdirSync(dir)) {
  if (!/^musictwin-.*\.db$/.test(name)) continue;
  const full = path.join(dir, name);
  if (fs.statSync(full).mtimeMs < cutoff) {
    fs.unlinkSync(full);
    console.log(`Removed old backup: ${name}`);
  }
}
