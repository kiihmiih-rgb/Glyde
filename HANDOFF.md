# Handoff: Kreo Glyde

Status as of **4 December 2026**: built, security-hardened, deployed and live at **http://147.93.28.61**. The leaderboard is empty, ready for launch.

Start with [README.md](README.md) for setup, scoring and the code map. This file covers what the code doesn't tell you: how production is wired up, the decisions behind it, and what's still open.

---

## 1. Production setup

| Thing | Value |
|---|---|
| Server | VPS `147.93.28.61`, SSH as `root` with a key (no password in this repo) |
| Public URL | `http://147.93.28.61` (plain HTTP, no domain yet) |
| App folder | `/opt/glyde` (code), `/opt/glyde/data/glyde.db` (SQLite database) |
| Service | systemd unit `glyde`, runs as user `glyde`, `node server/index.ts --prod` on **127.0.0.1:6200**. Only Caddy can reach it; the port is closed to the internet. |
| Secrets | `/opt/glyde/.env` (generated on the first deploy; holds `GLYDE_SECRET`). Never copied off the server. |
| Web server | **Caddy** (shared with other sites on this VPS) forwards port **80** (main link, no port number) and port **1212** (old link, kept as a backup) **→ 6200** |
| Node | 22.x on the VPS (≥ 22.18 needed for `node:sqlite` + TypeScript stripping) |

**Separate from the Kreo Discord bot.** The bot lives in `/opt/kreo-bot` and keeps its data in JSON files. Glyde has its own folder, database and service, and neither one touches the other.

### Caddy (shared, edit with care)

`/etc/caddy/Caddyfile` also serves other projects (surfturf, viper, tuesday, and others). Glyde's block sits between markers:

```
# glyde-begin
http://:1212 {
	encode gzip
	reverse_proxy 127.0.0.1:6200
}
http://147.93.28.61 {
	encode gzip
	reverse_proxy 127.0.0.1:6200
}
# glyde-end
```

After editing, run `caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile`, then `systemctl reload caddy`. Back up the file first (`cp Caddyfile Caddyfile.bak-glyde-$(date +%s)`).

**Why port 80:** some mobile and office networks (Airtel mobile data was seen doing this) drop connections to non-standard ports like 1212, so the main link is on port 80, which every network allows. Port 443 (HTTPS) needs a domain; the owner chose to stay on plain HTTP for now (see open items).

### Deploying

```bash
bash deploy.sh        # from this folder, on a machine with the SSH key
```

It builds the app, uploads `dist/ server/ shared/ db/` and the package files, then:
- installs production dependencies
- re-seeds the paragraphs (an update in place; entries are kept)
- rewrites the systemd unit and restarts `glyde`
- locks `data/` so only the `glyde` user can read it (folder 700, files 600)
- prints `active`, `http 200` and `listening on 127.0.0.1:6200`

It **never** changes the contents of `data/` or the secret in `.env`, and it does not upload `promo/`. New database migrations run automatically when the service starts.

### Day-to-day commands on the VPS

```bash
systemctl status glyde                 # is it running
journalctl -u glyde -n 50 --no-pager   # logs
systemctl restart glyde

# export every entry (with phone/email) to contact winners
cd /opt/glyde && runuser -u glyde -- node --disable-warning=ExperimentalWarning server/export.ts > /root/glyde-entries.csv

# back up the database (safe while running)
cd /opt/glyde && runuser -u glyde -- node -e "new (require('node:sqlite').DatabaseSync)('data/glyde.db').exec(\"VACUUM INTO 'data/glyde-$(date +%F).db'\")"

# a player's page crashed mid-run, so they're stuck on "already started a run": let them start once more
# (only works if no score was saved for them)
cd /opt/glyde && runuser -u glyde -- node --disable-warning=ExperimentalWarning server/retry.ts "+91 98765 43210"   # or their email
```

Backups in `/opt/glyde/data/`:
- `glyde.db.bak-1796136866` was taken before the launch reset (2 test entries from the old rules).
- `glyde.db.pre-security-1796393849` was taken before the 4 December security update (empty board).

**Wiping the leaderboard before an event** (back up first):
```bash
cd /opt/glyde && cp data/glyde.db data/glyde.db.bak-$(date +%s)
runuser -u glyde -- node --disable-warning=ExperimentalWarning -e "const d=new (require('node:sqlite').DatabaseSync)('data/glyde.db'); d.exec('DELETE FROM entries; DELETE FROM starts;')"
```
Wiping both tables also lets everyone play again: the one-try check looks at saved scores *and* started runs.

### Moving to a new server

`server-backup/` holds everything from the old server, as of 1 December 2026:

| File | What it is | Goes to (new server) |
|---|---|---|
| `glyde.db` | Live database: 18 paragraphs, all entries, a consistent snapshot | `/opt/glyde/data/glyde.db` |
| `.env` | **Secret.** Holds `GLYDE_SECRET` and `PORT=6200` | `/opt/glyde/.env` |
| `glyde.db.bak-1796136866` | Pre-launch backup (2 old test entries) | keep somewhere safe; not needed to run |
| `glyde.service` | systemd unit (deploy.sh recreates it anyway) | `/etc/systemd/system/glyde.service` |
| `Caddyfile-glyde-block.txt` | The Caddy block that serves ports 80 and 1212 (replace the IP in it with the new one) | append to `/etc/caddy/Caddyfile` |

Steps (Ubuntu/Debian; needs **Node 22.18+** and Caddy):

```bash
# 0. on the OLD server, take a fresh copy right before switching (entries may have changed since this zip)
cd /opt/glyde && node -e "new (require('node:sqlite').DatabaseSync)('data/glyde.db').exec(\"VACUUM INTO '/root/glyde.db'\")"
#    then copy /root/glyde.db down and use it instead of server-backup/glyde.db

# 1. on the NEW server: put the data and secret in place first
mkdir -p /opt/glyde/data
#    (scp server-backup/glyde.db  ->  /opt/glyde/data/glyde.db)
#    (scp server-backup/.env      ->  /opt/glyde/.env)

# 2. from this folder on your PC: deploy to the new address (keeps the .env and data you just placed)
VPS=root@NEW_IP bash deploy.sh

# 3. on the NEW server: serve it on port 80 and 1212 (or a domain, see section 3); change 147.93.28.61 to NEW_IP in the block first
cat server-backup/Caddyfile-glyde-block.txt >> /etc/caddy/Caddyfile   # after copying it over
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile && systemctl reload caddy
#    open the ports if a firewall is on:  ufw allow 80/tcp && ufw allow 1212/tcp

# 4. check
curl -s http://NEW_IP/api/leaderboard
```

Then point the booth at `http://NEW_IP`, update the address in README.md and EVENT-DAY.md, and change the default `VPS=` line at the top of `deploy.sh`. Keep the **same `.env`** so the secret stays the same. A new secret only matters to players who are mid-run at the moment you switch: their run tickets stop working.

---

## 2. Decisions and the reasons behind them

- **Booth mode with no accounts or passwords.** Walk-up players at an event shouldn't have to sign up. Details are collected **before** the run so the one-try check stops repeat players before they type.
- **Starting a run *is* the one try** (`starts` table, migration 003). Before this rule, someone could close the tab during a bad run and start over with the same details, because nothing was saved until the run ended. The cost: if a player's page genuinely crashes, staff free them with `server/retry.ts` (above).
- **30-second runs with ~80-word paragraphs.** Everyone plays for the same length of time, so scores are comparable and the queue moves. The paragraphs are long enough that nobody runs out of text.
- **One try per person is matched on phone OR email.** Matching tolerates different formatting (`+91 98765 43210` = `09876543210`, `A.B+x@gmail.com` = `ab@gmail.com`). It doesn't stop someone who uses a different phone *and* a different email. For a booth that is acceptable; staff can also watch the screen.
- **Server-side replay instead of trusting the browser's score.** It's the simplest way to stop someone sending a fake score from the browser console. On top of that, the server rejects:
  - runs that claim to have taken longer than the real time since the paragraph was handed out, which stops instant fake logs
  - speeds over 320 WPM
  - tampered tickets
  - re-used tickets
- **The leaderboard shows names only.** Phone and email are only available through the CSV export on the server.
- **Visual style:** a skeuomorphic × maximalist look (stitched devices, screws, glossy screens, stickers) on dusty purple `#887694`, charcoal and gold. Corners are square, with curves as accents only; the owner rejected the soft "AI-looking" rounded style. Chart grid lines were removed on request.
- **Everything is generated:** music, sound effects and visuals are made in code (Web Audio, SVG, canvas). There are no stock audio or image files apart from the Kreo logo.

## 3. Open items and ideas

- [ ] **Domain + HTTPS.** Point a domain (e.g. `glyde.kreo.in`) at the VPS and add a Caddy site block. That fixes the mobile-network port problem and the browser's "Not secure" label.
- [ ] **Song licence** for "Run Away With Me" in the promo, before playing it publicly or posting it.
- [ ] **Promo end card:** add the event date and venue (`END_LINE` in `promo/index.html`, then re-export).
- [ ] **Remote fake players:** the site is public, so anyone online can enter made-up details and play. A determined script-writer could fake a believable human run. **Before giving out a prize, call the winner and check they played at the booth.**
- [ ] **Names aren't moderated.** Someone could enter a rude name. Remove an entry with the same `DELETE` pattern as above, using `WHERE id = …`.
- [ ] **Scale ceiling:** the start check also scans entries saved before migration 003 (a `ponytail:` comment marks the spot). That's fine for thousands of players.
- [ ] **Rate limiter** is in-memory, per process. Fine for one service instance.
- [ ] **Legacy tables** `users`, `missions` and `flight_logs` (migration 001) are from the earlier account version and are unused. Keep them or drop them in a new migration.
- Idea: a "winners" admin page protected by Caddy `basicauth`, instead of running the CSV export over SSH.

## 4. Security measures (4 December 2026 review)

- **Network:** the app listens on 127.0.0.1 only, and Caddy is the only way in. The player's real IP comes from `X-Forwarded-For`, and the per-IP limit is 30 requests a minute on start and save.
- **Headers:** a strict Content-Security-Policy (scripts from this site only, no framing), `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` and `Cache-Control: no-store` on the API. The `X-Powered-By` header is removed.
- **Errors:** short JSON messages only, never stack traces. Node runs with `NODE_ENV=production`.
- **Input:**
  - names are stripped of control and invisible characters
  - all fields are type-checked
  - JSON bodies are capped at 200 KB
  - keystroke logs are capped by paragraph length
- **Data at rest:** `data/` is readable only by the `glyde` user, and the service runs with `UMask=0077` and systemd sandboxing. The VPS is shared with other projects, which is why this matters.
- **CSV export:** names and emails that start with `= + - @` are made safe, so Excel and Sheets never run them as formulas.
- **Privacy:** the leaderboard API returns names only.
- **Still plain HTTP:** form details travel unencrypted until a domain and HTTPS are set up (open items).

## 5. Testing checklist after changes

1. `npm test` (13 tests) and `npm run typecheck`
2. `npm run dev`, then run through these:
   - fill the form
   - type a few words
   - let the clock hit 0
   - check that it shows "Time's Up!" and the score saves with a rank
3. Start again with the same phone written differently. It should show "You've Already Played Before" on the form.
4. Check that the leaderboard shows names only, with no phone or email.
5. `npm run smoke -- http://localhost:5173` runs 20 API checks in about 35 seconds. They cover validation, one-try-at-start, tampered, instant and superhuman runs, a real timed save, no re-use, and no data leaks.
6. `bash deploy.sh` should print `active`, `http 200` and `listening on 127.0.0.1:6200`. Then open http://147.93.28.61.
7. Optional: `npm run smoke -- http://147.93.28.61` against the live site. Then remove its test player:
   ```bash
   cd /opt/glyde && runuser -u glyde -- node -e "const d=new (require('node:sqlite').DatabaseSync)('data/glyde.db'); for (const t of ['entries','starts']) d.prepare(\"DELETE FROM \"+t+\" WHERE name LIKE 'Test %' AND email LIKE 't%@example.com'\").run()"
   ```
