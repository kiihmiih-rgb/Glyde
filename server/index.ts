import express, { type Request, type Response, type NextFunction } from 'express';
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, migrate } from './db.ts';
import { replay } from '../shared/engine.ts';
import { samePhone, sameEmail, cleanName } from './dedupe.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PROD = process.argv.includes('--prod');
const PORT = Number(process.env.PORT ?? 5173);
// production listens on this machine only: the public reaches it through Caddy (see HANDOFF.md)
const HOST = process.env.HOST ?? (PROD ? '127.0.0.1' : 'localhost');
let SECRET = process.env.GLYDE_SECRET ?? '';
if (SECRET.length < 32) {
  if (PROD) throw new Error('GLYDE_SECRET (32+ chars) is required with --prod. See .env.example');
  SECRET = randomBytes(32).toString('hex');
  console.warn('! GLYDE_SECRET not set: using a throwaway secret, run tickets reset on restart');
}

migrate();

// ---------- run tickets: signed proof of "this start, this paragraph, issued at this time" ----------
const TICKET_TTL_MS = 30 * 60 * 1000;
const sign = (body: string) => createHmac('sha256', SECRET).update(body).digest('base64url');
const ticket = (sid: number, pid: number) => {
  const body = Buffer.from(JSON.stringify({ sid, pid, iat: Date.now(), n: randomBytes(6).toString('base64url') })).toString('base64url');
  return `${body}.${sign(body)}`;
};
function readTicket(raw: unknown): { sid: number; pid: number; iat: number } | null {
  if (typeof raw !== 'string' || raw.length > 200) return null;
  const [body, mac] = raw.split('.');
  if (!body || !mac) return null;
  const a = Buffer.from(mac), b = Buffer.from(sign(body));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const { sid, pid, iat } = JSON.parse(Buffer.from(body, 'base64url').toString());
    return Number.isInteger(sid) && Number.isInteger(pid) && Number.isFinite(iat) && Date.now() - iat < TICKET_TTL_MS ? { sid, pid, iat } : null;
  } catch { return null; }
}

// ponytail: in-memory per-IP limiter; swap for a shared store if you run more than one process
const hits = new Map<string, { n: number; reset: number }>();
function limit(req: Request, res: Response, next: NextFunction) {
  const key = req.ip ?? '?', now = Date.now(), h = hits.get(key);
  if (hits.size > 10_000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k); // keep memory bounded
  if (!h || h.reset < now) hits.set(key, { n: 1, reset: now + 60_000 });
  else if (++h.n > 30) return void res.status(429).json({ error: 'Too many tries. Wait a minute.' });
  next();
}

type Passage = { id: number; code: string; text: string; scene: string; distance_au: number };
const allPassages = () => db.prepare('SELECT id, code, text, scene, distance_au FROM passages ORDER BY id').all() as Passage[];

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 'loopback'); // Caddy on this machine sets X-Forwarded-For; req.ip is the real player
app.use((_req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  });
  // dev needs Vite's inline HMR client, so the strict policy is production only
  if (PROD) res.set('Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; " +
    "connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  next();
});
app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.use(express.json({ limit: '200kb' }));

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

const rankOf = (score: number) =>
  (db.prepare('SELECT COUNT(*) AS n FROM entries WHERE score > ?').get(score) as { n: number }).n + 1;
const total = () => (db.prepare('SELECT COUNT(*) AS n FROM entries').get() as { n: number }).n;

/** a saved score for this phone OR email (however it was formatted) */
// ponytail: scans every entry (only entries saved before migration 003 lack a start row); fine for a booth's few thousand players
function priorEntry(phone: string, email: string) {
  const p10 = samePhone(phone), em = sameEmail(email);
  return (db.prepare('SELECT score, phone, email FROM entries').all() as { score: number; phone: string; email: string }[])
    .find((r) => samePhone(r.phone) === p10 || sameEmail(r.email) === em);
}

// Step 1, before the run: check the details, record the start (this IS the one try), hand out a random paragraph.
app.post('/api/start', limit, (req, res) => {
  const name = cleanName(req.body?.name);
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.replace(/[^\d+]/g, '') : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (name.length < 2 || name.length > 40) return void res.status(400).json({ field: 'name', error: 'Enter your name (2 to 40 characters).' });
  if (!/^\+?\d{7,15}$/.test(phone)) return void res.status(400).json({ field: 'phone', error: 'Enter a phone number with 7 to 15 digits, e.g. +91 98765 43210.' });
  if (!EMAIL.test(email)) return void res.status(400).json({ field: 'email', error: 'Enter an email like you@example.com.' });
  if (req.body?.consent !== true) return void res.status(400).json({ field: 'consent', error: 'Tick the box so Kreo can contact you if you win.' });

  const prior = priorEntry(phone, email);
  if (prior) return void res.status(409).json({ error: 'You have already played before. One try per person.', rank: rankOf(prior.score), score: prior.score });

  const list = allPassages();
  if (!list.length) return void res.status(503).json({ error: 'No paragraphs loaded. Run the seed.' });
  const passage = list[randomInt(list.length)];
  try {
    const { lastInsertRowid } = db.prepare('INSERT INTO starts (name, phone, email, phone10, email_norm, passage_id) VALUES (?, ?, ?, ?, ?, ?)')
      .run(name, phone, email, samePhone(phone), sameEmail(email), passage.id);
    res.json({ passage, ticket: ticket(Number(lastInsertRowid), passage.id) });
  } catch (e) {
    if (!String(e).includes('UNIQUE')) throw e;
    res.status(409).json({ error: 'This phone number or email has already started a run. It’s one try per person. If the page crashed, ask the booth staff.' });
  }
});

// Step 2, after the run: the browser sends the raw keystroke log, never a score; the server replays it with the same engine.
app.post('/api/entries', limit, (req, res) => {
  const t = readTicket(req.body?.ticket);
  if (!t) return void res.status(422).json({ error: 'This run expired. Please ask the booth staff.' });
  const start = db.prepare('SELECT id, name, phone, email, passage_id FROM starts WHERE id = ?').get(t.sid) as
    { id: number; name: string; phone: string; email: string; passage_id: number } | undefined;
  if (!start || start.passage_id !== t.pid) return void res.status(422).json({ error: 'This run is no longer valid.' });
  const passage = db.prepare('SELECT id, text FROM passages WHERE id = ?').get(t.pid) as { id: number; text: string } | undefined;
  if (!passage) return void res.status(422).json({ error: 'Unknown paragraph.' });

  const r = replay(passage.text, 'COMMANDER', req.body?.events);
  if ('error' in r) return void res.status(422).json({ error: `Run could not be verified (${String(r.error).toLowerCase()}).` });
  const f = r.flight;
  // the run can't have taken longer than the real time since the paragraph was handed out (stops instant fake logs)
  if (f.lastT - (f.startT ?? 0) > Date.now() - t.iat + 1500) return void res.status(422).json({ error: 'Run could not be verified (timing).' });
  const accuracy = f.keystrokes ? ((f.keystrokes - f.wrongKeystrokes) / f.keystrokes) * 100 : 0;
  let id: number;
  try {
    id = Number(db.prepare(`INSERT INTO entries (name, phone, email, passage_id, score, wpm, accuracy, hull, max_streak, status, run_token, start_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(start.name, start.phone, start.email, passage.id, r.parts.score, +r.wpm.toFixed(2), +accuracy.toFixed(1), f.hull, f.maxStreak, f.status, req.body.ticket, start.id)
      .lastInsertRowid);
  } catch (e) {
    if (!String(e).includes('UNIQUE')) throw e;
    const prior = priorEntry(start.phone, start.email);
    return void res.status(409).json({ error: 'This run was already saved. One try per person.', ...(prior && { rank: rankOf(prior.score), score: prior.score }) });
  }
  res.status(201).json({ id, score: r.parts.score, parts: r.parts, wpm: r.wpm, accuracy, rank: rankOf(r.parts.score), total: total() });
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
  app.use(express.static(resolve(root, 'dist'), { index: false }));
  app.get(/.*/, (_req, res) => res.sendFile(resolve(root, 'dist/index.html')));
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'spa' });
  app.use(vite.middlewares);
}

// last: bad JSON, oversized bodies and bugs get a short JSON answer, never a stack trace
app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
  const status = err.status && err.status < 500 ? err.status : 500;
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Something went wrong. Please try again.' : 'Bad request.' });
});

app.listen(PORT, HOST, () => console.log(`GLYDE booth on http://${HOST}:${PORT}${PROD ? '' : '  (dev)'}`));
