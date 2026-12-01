# Handoff: Kreo Glyde

Status as of **1 December 2026**: built, deployed and live at **http://147.93.28.61:1212**. The leaderboard was cleared for launch and starts empty.

Start with [README.md](README.md) for setup, scoring and the code map. This file covers what the code doesn't tell you: how production is wired up, the decisions behind it, and what's still open.

---

## 1. Production setup

| Thing | Value |
|---|---|
| Server | VPS `147.93.28.61`, SSH as `root` with a key (no password in this repo) |
| Public URL | `http://147.93.28.61:1212` (plain HTTP, no domain yet) |
| App folder | `/opt/glyde` (code), `/opt/glyde/data/glyde.db` (SQLite database) |
| Service | systemd unit `glyde`, runs as user `glyde`, `node server/index.ts --prod` on **port 6200** (also reachable directly at :6200) |
| Secrets | `/opt/glyde/.env` (generated on the first deploy; holds `GLYDE_SECRET`). Never copied off the server. |
| Web server | **Caddy** (shared with other sites on this VPS) forwards port **1212 → 6200** |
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
# glyde-end
```

After editing, run `caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile`, then `systemctl reload caddy`. Back up the file first (`cp Caddyfile Caddyfile.bak-glyde-$(date +%s)`).

**Known network issue:** some mobile and office networks (Airtel mobile data was seen doing this) drop connections to non-standard ports like 1212. The server answers, but the reply never reaches the phone. If players can't open the site, ask them to use Wi-Fi. The permanent fix is to serve it on port 80/443. That is a one-line Caddy change (`http://147.93.28.61 { … }`), or better, a domain with automatic HTTPS (`glyde.example.com { reverse_proxy 127.0.0.1:6200 }`). The owner chose to keep port 1212 only.

### Deploying

```bash
bash deploy.sh        # from this folder, on a machine with the SSH key
```

It builds the app, uploads `dist/ server/ shared/ db/` and the package files, then:
- installs production dependencies
- re-seeds the paragraphs (an update in place; entries are kept)
- rewrites the systemd unit and restarts `glyde`
- prints `active` and `http 200`

It **never** touches `data/` or `.env`, and it does not upload `promo/`.

### Day-to-day commands on the VPS

```bash
systemctl status glyde                 # is it running
journalctl -u glyde -n 50 --no-pager   # logs
systemctl restart glyde

# export every entry (with phone/email) to contact winners
cd /opt/glyde && runuser -u glyde -- node --disable-warning=ExperimentalWarning server/export.ts > /root/glyde-entries.csv

# back up the database (safe while running)
cp /opt/glyde/data/glyde.db /root/glyde-$(date +%F).db
```

A backup taken just before the launch reset is at `/opt/glyde/data/glyde.db.bak-1796136866`. It holds 2 test entries from the old rules.

**Wiping the leaderboard before an event** (back up first):
```bash
cd /opt/glyde && cp data/glyde.db data/glyde.db.bak-$(date +%s)
runuser -u glyde -- node --disable-warning=ExperimentalWarning -e "new (require('node:sqlite').DatabaseSync)('data/glyde.db').prepare('DELETE FROM entries').run()"
```
Wiping it also lets everyone play again, because the one-try check looks at saved entries.

### Moving to a new server

`server-backup/` holds everything from the old server, as of 1 December 2026:

| File | What it is | Goes to (new server) |
|---|---|---|
| `glyde.db` | Live database: 18 paragraphs, all entries, a consistent snapshot | `/opt/glyde/data/glyde.db` |
| `.env` | **Secret.** Holds `GLYDE_SECRET` and `PORT=6200` | `/opt/glyde/.env` |
| `glyde.db.bak-1796136866` | Pre-launch backup (2 old test entries) | keep somewhere safe; not needed to run |
| `glyde.service` | systemd unit (deploy.sh recreates it anyway) | `/etc/systemd/system/glyde.service` |
| `Caddyfile-glyde-block.txt` | The Caddy block that serves port 1212 | append to `/etc/caddy/Caddyfile` |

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

# 3. on the NEW server: serve it on port 1212 (or a domain, see section 3)
cat server-backup/Caddyfile-glyde-block.txt >> /etc/caddy/Caddyfile   # after copying it over
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile && systemctl reload caddy
#    open the port if a firewall is on:  ufw allow 1212/tcp

# 4. check
curl -s http://NEW_IP:1212/api/leaderboard
```

Then point the booth at `http://NEW_IP:1212`, update the address in README.md and EVENT-DAY.md, and change the default `VPS=` line at the top of `deploy.sh`. Keep the **same `.env`** so the secret stays the same. A new secret only matters to players who are mid-run at the moment you switch: their run tickets stop working.

---

## 2. Decisions and the reasons behind them

- **Booth mode with no accounts or passwords.** Walk-up players at an event shouldn't have to sign up. Details are collected **before** the run so the one-try check stops repeat players before they type. The details travel inside a signed ticket, and nothing is saved until the run is verified.
- **30-second runs with ~80-word paragraphs.** Everyone plays for the same length of time, so scores are comparable and the queue moves. The paragraphs are long enough that nobody runs out of text.
- **One try per person is matched on phone OR email.** Matching tolerates different formatting (`+91 98765 43210` = `09876543210`, `A.B+x@gmail.com` = `ab@gmail.com`). It doesn't stop someone who uses a different phone *and* a different email. For a booth that is acceptable; staff can also watch the screen.
- **Server-side replay instead of trusting the browser's score.** It's the simplest way to stop someone sending a fake score from the browser console.
- **The leaderboard shows names only.** Phone and email are only available through the CSV export on the server.
- **Visual style:** a skeuomorphic × maximalist look (stitched devices, screws, glossy screens, stickers) on dusty purple `#887694`, charcoal and gold. Corners are square, with curves as accents only; the owner rejected the soft "AI-looking" rounded style. Chart grid lines were removed on request.
- **Everything is generated:** music, sound effects and visuals are made in code (Web Audio, SVG, canvas). There are no stock audio or image files apart from the Kreo logo.

## 3. Open items and ideas

- [ ] **Domain + HTTPS.** Point a domain (e.g. `glyde.kreo.in`) at the VPS and add a Caddy site block. That fixes the mobile-network port problem and the browser's "Not secure" label.
- [ ] **Song licence** for "Run Away With Me" in the promo, before playing it publicly or posting it.
- [ ] **Promo end card:** add the event date and venue (`END_LINE` in `promo/index.html`, then re-export).
- [ ] **Scale ceiling:** the duplicate check scans all entries on every start and save. That's fine for thousands of players. For far more, add normalized `phone10` and `email_norm` columns with unique indexes (there's a `ponytail:` comment at the spot).
- [ ] **Rate limiter** is in-memory, per process. Fine for one service instance.
- [ ] **Legacy tables** `users`, `missions` and `flight_logs` (migration 001) are from the earlier account version and are unused. Keep them or drop them in a new migration.
- Idea: a "winners" admin page protected by Caddy `basicauth`, instead of running the CSV export over SSH.

## 4. Testing checklist after changes

1. `npm test` (11 tests) and `npm run typecheck`
2. `npm run dev`, then run through these:
   - fill the form
   - type a few words
   - let the clock hit 0
   - check that it shows "Time's Up!" and the score saves with a rank
3. Start again with the same phone written differently. It should show "You've Already Played Before" on the form.
4. Check that the leaderboard shows names only, with no phone or email.
5. `bash deploy.sh` should print `active` and `http 200`. Then open http://147.93.28.61:1212.
