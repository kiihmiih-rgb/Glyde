# Kreo Glyde: Typing Contest

A walk-up typing contest for a Kreo event booth, with a space theme. A player enters their name, phone and email, then types a random paragraph for **30 seconds**. Their score goes on a live leaderboard. **One try per person.**

- Live: **http://147.93.28.61:1212**
- Leaderboard: http://147.93.28.61:1212/#board (also the "Leaderboard" button)
- Other docs: [HANDOFF.md](HANDOFF.md) (for the next developer) and [EVENT-DAY.md](EVENT-DAY.md) (for booth staff)

## Quick start (local)

Needs **Node 22.18+**. Node 24 is recommended. Uses the built-in `node:sqlite` and runs the TypeScript server directly, so the server has no build step.

```powershell
npm install
copy .env.example .env      # optional locally; set GLYDE_SECRET to 32+ random chars
npm run db:seed             # creates data/glyde.db and loads the 18 paragraphs
npm run db:samples          # optional: fake leaderboard entries for local testing
npm run dev                 # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Express and Vite in one process, with hot reload |
| `npm run build` then `npm start` | Production: serves `dist/`. Needs `GLYDE_SECRET`. |
| `npm run db:migrate` | Applies new `db/migrations/*.sql` files |
| `npm run db:seed` | Migrates, then updates the 18 paragraphs in place. Entries are kept. |
| `npm run db:samples` | Seeds, then adds 8 fake entries (local only) |
| `npm run db:reset` | **Deletes the database file**, then migrates and seeds |
| `npm run export` | Prints every entry, including phone and email, as CSV |
| `npm run allow-retry -- <phone or email>` | Lets a player whose page crashed mid-run start once more (only if no score was saved) |
| `npm test` | Scoring engine, duplicate-detection, name-cleaning and CSV-safety tests (13) |
| `npm run smoke -- <url>` | 20 end-to-end API checks against a running server (~35 s) |
| `npm run typecheck` | Runs `tsc` over the client, server and shared code |
| `bash deploy.sh` | Builds and deploys to the VPS. See HANDOFF.md. |

`.env` variables:
- `GLYDE_SECRET`: signs run tickets. Required with `--prod`.
- `PORT`: default 5173 (6200 on the VPS).
- `GLYDE_DB`: default `data/glyde.db`.
- `HOST`: production listens on `127.0.0.1` by default, so put Caddy or another proxy in front.

## How a run works

1. **Who's Playing?** The player enters name, phone, email and the consent tick. `POST /api/start` validates them and checks one-try-per-person. If they have already played *or already started a run*, they are stopped here. If not, the server records the start (**starting is the one try**), picks a random paragraph and returns a signed **run ticket**.
2. **Typing.** The 30-second clock starts on the first key. The run ends when time runs out, the paragraph is finished, or the hull reaches 0%.
3. **Results.** The browser sends the ticket and the raw keystroke log to `POST /api/entries`. The server replays the log and saves the official score. The results screen then shows the player's rank on a 3D podium.

## Scoring

```
Score = floor( (WPM × 10) × (Hull / 100)² × WarpBonus + CompletionBonus )
```

- **WPM**: correct characters ÷ 5, per minute. A timed-out run is always measured over the full 30 seconds, so stopping early never helps.
- **Hull**: starts at 100. Pressing SPACE commits a word, and every wrong, missing or extra character left in it costs 2%. At 0% the run ends as `HULL_BREACH`.
- **Warp**: a streak of clean words raises the multiplier from ×1 to ×5, one step every 5 words. "Clean" means no wrong key was pressed, even if it was fixed. `WarpBonus` is the multiplier averaged over the run.
- **Completion bonus**: 1000, only for finishing the whole paragraph (about 80 words) inside 30 seconds without a breach.

The paragraphs are 75 to 81 words each, so almost everyone is still typing when the clock runs out.

## Fairness and anti-cheat

- **The browser never sends a score.** The server replays the keystroke log through the same engine (`shared/engine.ts`).
- **Logs it rejects:** empty, out of order, too long, or faster than 320 WPM. It also rejects a run that claims to have taken longer than the real time since the paragraph was handed out, which stops instant fake logs. Keys after the 30-second mark are ignored.
- **The paragraph is picked by the server.** It is bound to a signed ticket that expires after 30 minutes and can be used only once (`run_token` is UNIQUE).
- **One try per person:**
  - **Starting** a run uses up the try, so closing the tab during a bad run doesn't give a second chance. The database enforces this with unique indexes in `starts`.
  - Staff can free a player whose page crashed: `npm run allow-retry`.
  - **Phone numbers** match on their last 10 digits.
  - **Emails** match ignoring case and `+tags`. For Gmail and Googlemail, dots are ignored too.
  - The rules live in `server/dedupe.ts`, with tests.
- **Paste and drop** are blocked in the typing box.
- **Per-IP limit** on the start and save endpoints: 30 requests a minute.
- **Phone and email** never leave the server. The leaderboard API returns names only.
- **More hardening:**
  - security headers (CSP, no framing, nosniff)
  - JSON-only errors with no stack traces
  - names cleaned of invisible and control characters
  - an Excel-safe CSV export
  - private file permissions on the database
  - the app listens on localhost only
  - HANDOFF.md section 4 has the full list

## Project layout

```
db/migrations/        001 (old account tables, unused) · 002 (passages, entries) · 003 (starts: one try enforced at start)
server/index.ts       Express API: /api/start, /api/entries, /api/leaderboard; Vite middleware in dev
server/seed.ts        the 18 paragraphs (edit them here, then re-run the seed or deploy)
server/dedupe.ts      phone/email matching, name cleaning, CSV-safe cells
server/export.ts      CSV of all entries for contacting winners (formula-safe)
server/retry.ts       staff tool: free a player whose page crashed mid-run
test/smoke.mjs        end-to-end API checks (npm run smoke)
shared/engine.ts      typing state machine, 30 s limit, score formula (used by browser and server)
src/views/            PlayerForm (details) · FlightDeck (typing) · Debrief (results) · Board (leaderboard)
src/components/       Terminal, StarChart, TelemetryTape, Odometer, Switch, …
src/fx/               Intro (5 s title), Hyperspace, RankMonument (3D podium), confetti, dust, ghost
src/music.ts          lo-fi music generated in the browser (MUSIC switch)
src/sound.ts          key-click sound effects (KEY SOUNDS switch)
promo/                event promo video (see below); not deployed
deploy.sh             one-command deploy to the VPS
```

## Extra features

- **Intro:** a 5-second title sequence plays once per browser session. Open `/?intro` to force it. Any key or click skips it.
- **Booth record ghost:** the best run on this screen is stored in the browser and shown as a "BEST" ship racing the player.
- **Streak pops and warp callouts:** pop-ups at the cursor and warp-level callouts while typing.
- **Confetti:** for a top-3 finish or a new booth record.
- **Music and key sounds:** the header switches turn them on or off. The settings are remembered.
- **Reduced motion:** big animations are skipped when the OS "reduce motion" setting is on.

## Promo video (`promo/`)

- `kreo-glyde-promo.mp4`: the 32-second 1920×1080 event promo, with audio.
- `index.html`: the source. It's HTML and GSAP, and every frame is a pure function of time. `?debug=1` shows a scrub bar; `?clean=1` is for frame export.
- **End card:** change the end-card text in `END_LINE` at the top of the script.
- `BRIEF.md`: the approved style brief and scene rundown.
- **Song:** the promo uses "Run Away With Me" (Carly Rae Jepsen), 0:41 to 1:13. It is a commercial track, so **Kreo needs a licence** to play it at the event or post it online. The cut is `promo/song-cut.m4a`.
