import express, { type Request, type Response, type NextFunction } from 'express';
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, migrate } from './db.ts';
import { replay } from '../shared/engine.ts';
import { samePhone, sameEmail } from './dedupe.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PROD = process.argv.includes('--prod');
const PORT = Number(process.env.PORT ?? 5173);
let SECRET = process.env.GLYDE_SECRET ?? '';
if (SECRET.length < 32) {
  if (PROD) throw new Error('GLYDE_SECRET (32+ chars) is required with --prod. See .env.example');
  SECRET = randomBytes(32).toString('hex');
  console.warn('! GLYDE_SECRET not set: using a throwaway secret, run tickets reset on restart');
}

migrate();

// ---------- run tickets: the server picks the paragraph, so nobody can choose an easy one ----------
const TICKET_TTL_MS = 30 * 60 * 1000;
const sign = (body: string) => createHmac('sha256', SECRET).update(body).digest('base64url');
type Contact = { name: string; phone: string; email: string };
const ticket = (pid: number, c: Contact) => {
  const body = Buffer.from(JSON.stringify({ pid, c, iat: Date.now(), n: randomBytes(6).toString('base64url') })).toString('base64url');
  return `${body}.${sign(body)}`;
};
function readTicket(raw: unknown): { pid: number; c: Contact } | null {
  if (typeof raw !== 'string' || raw.length > 1000) return null;
  const [body, mac] = raw.split('.');
  if (!body || !mac) return null;
  const a = Buffer.from(mac), b = Buffer.from(sign(body));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const { pid, c, iat } = JSON.parse(Buffer.from(body, 'base64url').toString());
    return Number.isInteger(pid) && c && Date.now() - iat < TICKET_TTL_MS ? { pid, c } : null;
  } catch { return null; }
}

// ponytail: in-memory per-IP limiter; swap for a shared store if you run more than one process
const hits = new Map<string, { n: number; reset: number }>();
function limit(req: Request, res: Response, next: NextFunction) {
  const key = req.ip ?? '?', now = Date.now(), h = hits.get(key);
  if (!h || h.reset < now) hits.set(key, { n: 1, reset: now + 60_000 });
  else if (++h.n > 30) return void res.status(429).json({ error: 'Too many tries. Wait a minute.' });
  next();
}

type Passage = { id: number; code: string; text: string; scene: string; distance_au: number };
const allPassages = () => db.prepare('SELECT id, code, text, scene, distance_au FROM passages ORDER BY id').all() as Passage[];

const app = express();
app.set('trust proxy', 'loopback');
app.use(express.json({ limit: '200kb' }));

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

const rankOf = (score: number) =>
  (db.prepare('SELECT COUNT(*) AS n FROM entries WHERE score > ?').get(score) as { n: number }).n + 1;
const total = () => (db.prepare('SELECT COUNT(*) AS n FROM entries').get() as { n: number }).n;

/** one try per person: blocked if the phone OR the email (or both) was used before, however it was formatted */
// ponytail: scans every entry; fine for a booth's few thousand players, add canonical columns + index if it grows
function priorEntry(c: Contact) {
  const p10 = samePhone(c.phone), em = sameEmail(c.email);
  return (db.prepare('SELECT score, phone, email FROM entries').all() as { score: number; phone: string; email: string }[])
    .find((r) => samePhone(r.phone) === p10 || sameEmail(r.email) === em);
}
const already = (res: Response, score: number) =>
  void res.status(409).json({ error: 'You have already played before. One try per person.', rank: rankOf(score), score });

// Step 1, before the run: check the player's details, then hand out a random paragraph + a signed ticket carrying them.
app.post('/api/start', limit, (req, res) => {
  const name = String(req.body?.name ?? '').trim().replace(/\s+/g, ' ');
  const phone = String(req.body?.phone ?? '').replace(/[^\d+]/g, '');
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  if (name.length < 2 || name.length > 40) return void res.status(400).json({ field: 'name', error: 'Enter your name (2 to 40 characters).' });
  if (!/^\+?\d{7,15}$/.test(phone)) return void res.status(400).json({ field: 'phone', error: 'Enter a phone number with 7 to 15 digits, e.g. +91 98765 43210.' });
  if (!EMAIL.test(email)) return void res.status(400).json({ field: 'email', error: 'Enter an email like you@example.com.' });
  if (req.body?.consent !== true) return void res.status(400).json({ field: 'consent', error: 'Tick the box so Kreo can contact you if you win.' });
  const prior = priorEntry({ name, phone, email });
  if (prior) return already(res, prior.score);

  const list = allPassages();
  if (!list.length) return void res.status(503).json({ error: 'No paragraphs loaded. Run the seed.' });
  const passage = list[randomInt(list.length)];
  res.json({ passage, ticket: ticket(passage.id, { name, phone, email }) });
});

// Step 2, after the run: the browser sends the raw keystroke log, never a score; the server replays it with the same engine.
app.post('/api/entries', limit, (req, res) => {
  const t = readTicket(req.body?.ticket);
  if (!t) return void res.status(422).json({ error: 'This run expired. Please start again.' });
  const passage = db.prepare('SELECT id, code, text FROM passages WHERE id = ?').get(t.pid) as Passage | undefined;
  if (!passage) return void res.status(422).json({ error: 'Unknown paragraph.' });
  const { name, phone, email } = t.c;
  const prior = priorEntry(t.c); // same details started twice on two screens
  if (prior) return already(res, prior.score);

  const r = replay(passage.text, 'COMMANDER', req.body?.events);
  if ('error' in r) return void res.status(422).json({ error: `Run could not be verified (${String(r.error).toLowerCase()}).` });
  const f = r.flight;
  const accuracy = f.keystrokes ? ((f.keystrokes - f.wrongKeystrokes) / f.keystrokes) * 100 : 0;
  try {
    db.prepare(`INSERT INTO entries (name, phone, email, passage_id, score, wpm, accuracy, hull, max_streak, status, run_token)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(name, phone, email, passage.id, r.parts.score, +r.wpm.toFixed(2), +accuracy.toFixed(1), f.hull, f.maxStreak, f.status, req.body.ticket);
  } catch (e) {
    if (String(e).includes('UNIQUE')) return void res.status(409).json({ error: 'This run or contact was already used. One try per person.' });
    throw e;
  }
  res.status(201).json({ score: r.parts.score, parts: r.parts, wpm: r.wpm, accuracy, rank: rankOf(r.parts.score), total: total() });
});

// Public board: names only. Phone and email never leave the server (see `npm run export`).
app.get('/api/leaderboard', (_req, res) => {
  const rows = db.prepare(
    `SELECT e.id, e.score AS mission_score, e.wpm AS thrust_wpm, e.accuracy, e.hull AS hull_integrity, e.max_streak AS max_warp_streak,
            e.status, e.created_at AS completed_at, e.name AS callsign, e.name AS patch_seed, p.code AS sector_code, '' AS title
     FROM entries e JOIN passages p ON p.id = e.passage_id
     ORDER BY e.score DESC, e.created_at ASC LIMIT 100`,
  ).all();
  res.json({ rows, totals: { flights: total(), pilots: total() } });
});

app.use('/api', (_req, res) => void res.status(404).json({ error: 'Not found' }));

if (PROD) {
  app.use(express.static(resolve(root, 'dist')));
  app.get(/.*/, (_req, res) => res.sendFile(resolve(root, 'dist/index.html')));
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'spa' });
  app.use(vite.middlewares);
}

app.listen(PORT, () => console.log(`GLYDE booth on http://localhost:${PORT}${PROD ? '' : '  (dev)'}`));
