#!/usr/bin/env bash
# Builds Glyde and runs it on the VPS as the `glyde` systemd service (port 6200).
# Safe to re-run: the database in /opt/glyde/data and the generated .env are kept.
# The promo/ folder (video + commercial song) is NOT uploaded.
set -e
cd "$(dirname "$0")"
VPS=${VPS:-root@147.93.28.61}   # override for a new server: VPS=root@NEW_IP bash deploy.sh
PORT=6200

npm run build
tar -czf glyde.tgz dist server shared db package.json package-lock.json
scp -q -o BatchMode=yes glyde.tgz "$VPS:/root/"
rm -f glyde.tgz

ssh -o BatchMode=yes "$VPS" "PORT=$PORT bash -s" <<'REMOTE'
set -e
APP=/opt/glyde
id glyde >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin glyde
mkdir -p "$APP/data"
rm -rf "$APP/dist" "$APP/server" "$APP/shared" "$APP/db"
tar -xzf /root/glyde.tgz -C "$APP"
rm /root/glyde.tgz
# first deploy only: a random session secret that never leaves the server
if [ ! -f "$APP/.env" ]; then
  printf 'GLYDE_SECRET=%s\nPORT=%s\nGLYDE_DB=data/glyde.db\nGLYDE_INSECURE_COOKIE=1\n' "$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')" "$PORT" > "$APP/.env"
fi
cd "$APP" && npm ci --omit=dev --silent
chown -R root:root "$APP"
chown root:glyde "$APP/.env" && chmod 640 "$APP/.env"
chown -R glyde:glyde "$APP/data"
# missions are upserted every deploy; no sample pilots on the real board
runuser -u glyde -- env $(grep -v '^#' "$APP/.env" | xargs) node --disable-warning=ExperimentalWarning server/seed.ts --missions-only

cat > /etc/systemd/system/glyde.service <<UNIT
[Unit]
Description=Glyde typing contest (Kreo)
After=network-online.target
Wants=network-online.target

[Service]
User=glyde
WorkingDirectory=$APP
EnvironmentFile=$APP/.env
ExecStart=/usr/bin/node --disable-warning=ExperimentalWarning server/index.ts --prod
Restart=always
RestartSec=2
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=$APP/data

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable glyde >/dev/null 2>&1
systemctl restart glyde
sleep 3
systemctl is-active glyde
journalctl -u glyde -n 5 --no-pager -o cat
curl -s -o /dev/null -w 'http %{http_code}\n' "http://127.0.0.1:$PORT/api/leaderboard"
REMOTE
