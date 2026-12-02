#!/usr/bin/env bash
# Soundmate: install the newest version from GitHub and restart.
# Run on the server as root:  bash /opt/musictwin/app/deploy/update.sh
set -euo pipefail

APP_USER=musictwin
APP_DIR=/opt/musictwin/app

if [[ $EUID -ne 0 ]]; then
  echo "Please run as root (e.g. with sudo)."
  exit 1
fi

echo "==> Backup first, just in case"
systemctl start musictwin-backup.service

echo "==> Getting the newest code"
sudo -u "$APP_USER" -H git -C "$APP_DIR" pull --ff-only
(cd "$APP_DIR" && sudo -u "$APP_USER" -H npm ci --omit=dev)
chmod +x "$APP_DIR"/deploy/*.sh

echo "==> Updating services and restarting"
cp "$APP_DIR"/deploy/*.service "$APP_DIR"/deploy/*.timer /etc/systemd/system/
systemctl daemon-reload
systemctl restart musictwin.service
sleep 2
if curl -fsS http://127.0.0.1:3000/healthz >/dev/null; then
  echo "✅ Updated and running."
else
  echo "⚠️  The site doesn't respond. Check the log: journalctl -u musictwin -n 50"
  exit 1
fi
