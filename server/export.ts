// Prints every booth entry, best first, as CSV (name, phone, email included) for contacting winners.
// On the VPS:  cd /opt/glyde && runuser -u glyde -- node server/export.ts > entries.csv
import { db } from './db.ts';

const rows = db.prepare(
  `SELECT RANK() OVER (ORDER BY score DESC, created_at ASC) AS rank, name, phone, email, score, ROUND(wpm, 1) AS wpm,
          ROUND(accuracy, 1) AS accuracy, status, created_at FROM entries ORDER BY score DESC, created_at ASC`,
).all() as Record<string, unknown>[];
const cols = ['rank', 'name', 'phone', 'email', 'score', 'wpm', 'accuracy', 'status', 'created_at'];
const cell = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
console.log(cols.join(','));
for (const r of rows) console.log(cols.map((c) => cell(r[c])).join(','));
