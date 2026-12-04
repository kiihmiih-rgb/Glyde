// Booth staff tool: let one player start again after their page crashed mid-run.
// Only works if no score was saved for them.   npm run allow-retry -- "+91 98765 43210"   (or their email)
import { db, migrate } from './db.ts';
import { samePhone, sameEmail } from './dedupe.ts';

migrate(() => {});
const who = process.argv[2] ?? '';
if (!who) { console.error('usage: npm run allow-retry -- <phone or email>'); process.exit(1); }
const key = who.includes('@') ? { col: 'email_norm', val: sameEmail(who) } : { col: 'phone10', val: samePhone(who) };
const start = db.prepare(`SELECT id, name FROM starts WHERE ${key.col} = ?`).get(key.val) as { id: number; name: string } | undefined;
if (!start) { console.log('No unfinished start found for that phone/email.'); process.exit(0); }
if (db.prepare('SELECT 1 FROM entries WHERE start_id = ?').get(start.id)) { console.log(`${start.name} already has a saved score. One try per person, nothing changed.`); process.exit(1); }
db.prepare('DELETE FROM starts WHERE id = ?').run(start.id);
console.log(`${start.name} can start again.`);
