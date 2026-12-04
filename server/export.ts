// Prints every booth entry, best first, as CSV (name, phone, email included) for contacting winners.
// On the VPS:  cd /opt/glyde && runuser -u glyde -- node --disable-warning=ExperimentalWarning server/export.ts > /root/glyde-entries.csv
import { db } from './db.ts';
import { csvCell } from './dedupe.ts';

const rows = db.prepare(
  `SELECT RANK() OVER (ORDER BY score DESC, created_at ASC) AS rank, name, phone, email, score, ROUND(wpm, 1) AS wpm,
          ROUND(accuracy, 1) AS accuracy, status, created_at FROM entries ORDER BY score DESC, created_at ASC`,
).all() as Record<string, unknown>[];
const cols = ['rank', 'name', 'phone', 'email', 'score', 'wpm', 'accuracy', 'status', 'created_at'];
console.log(cols.join(','));
for (const r of rows) console.log(cols.map((c) => csvCell(r[c])).join(','));
