#!/usr/bin/env bash
# SameTune: one-time setup for a fresh Ubuntu 24.04 server.
#
# Run on the server as root:
#   bash setup.sh <your-domain> <git-repo-url>
# Example:
#   bash setup.sh sametune.app https://github.com/djordje-krupljanin/sametune.git
#
# Safe to run again: it skips or updates what's already there.
set -euo pipefail

DOMAIN="${1:-}"
REPO="${2:-}"
if [[ -z "$DOMAIN" || -z "$REPO" ]]; then
  echo "Usage: bash setup.sh <your-domain> <git-repo-url>"
  exit 1
fi
if [[ $EUID -ne 0 ]]; then
  echo "Please run as root (e.g. with sudo)."
  exit 1
fi

NODE_MAJOR=26              # Node.js LTS line
APP_USER=sametune
APP_HOME=/opt/sametune
APP_DIR=$APP_HOME/app      # the code
DATA_DIR=/var/lib/sametune # database + backups
ENV_DIR=/etc/sametune
ENV_FILE=$ENV_DIR/sametune.env

step() { echo; echo "==> $*"; }

step "Updating the system and installing basics"
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get -y upgrade
apt-get install -y git curl ca-certificates xz-utils openssl ufw unattended-upgrades \
  debian-keyring debian-archive-keyring apt-transport-https gnupg

step "Turning on automatic security updates"
dpkg-reconfigure -f noninteractive unattended-upgrades

step "Firewall: only SSH, HTTP and HTTPS"
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

step "Installing Node.js $NODE_MAJOR (official build, checksum-verified)"
case "$(uname -m)" in
  x86_64) ARCH=x64 ;;
  aarch64) ARCH=arm64 ;;
  *) echo "Unsupported CPU type: $(uname -m)"; exit 1 ;;
esac
BASE="https://nodejs.org/dist/latest-v${NODE_MAJOR}.x"
SUMS=$(curl -fsSL "$BASE/SHASUMS256.txt")
TARBALL=$(grep -o "node-v[0-9.]*-linux-${ARCH}\.tar\.xz" <<<"$SUMS" | head -1)
TMP=$(mktemp -d)
curl -fsSL "$BASE/$TARBALL" -o "$TMP/$TARBALL"
(cd "$TMP" && grep " $TARBALL\$" <<<"$SUMS" | sha256sum -c -)
rm -rf /opt/node
mkdir -p /opt/node
tar -xJf "$TMP/$TARBALL" -C /opt/node --strip-components=1
rm -rf "$TMP"
for bin in node npm npx; do ln -sf "/opt/node/bin/$bin" "/usr/local/bin/$bin"; done
echo "Node.js $(node --version)"

step "Installing Caddy (web server with automatic HTTPS)"
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
    | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
    > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update
  apt-get install -y caddy
fi

step "Creating the '$APP_USER' user and folders"
if ! id -u "$APP_USER" >/dev/null 2>&1; then
  useradd --system --home "$APP_HOME" --create-home --shell /usr/sbin/nologin "$APP_USER"
fi
mkdir -p "$DATA_DIR" "$ENV_DIR"
chown "$APP_USER:$APP_USER" "$DATA_DIR"
chmod 700 "$DATA_DIR"

step "Getting the code"
if [[ -d "$APP_DIR/.git" ]]; then
  sudo -u "$APP_USER" -H git -C "$APP_DIR" pull --ff-only
else
  sudo -u "$APP_USER" -H git clone "$REPO" "$APP_DIR"
fi
(cd "$APP_DIR" && sudo -u "$APP_USER" -H npm ci --omit=dev)
chmod +x "$APP_DIR"/deploy/*.sh
ln -sf "$APP_DIR/deploy/admin.sh" /usr/local/bin/sametune

step "Settings file ($ENV_FILE)"
if [[ ! -f "$ENV_FILE" ]]; then
  cat > "$ENV_FILE" <<EOF
# SameTune settings. After editing: systemctl restart sametune
NODE_ENV=production
BASE_URL=https://$DOMAIN
HOST=127.0.0.1
PORT=3000
SESSION_SECRET=$(openssl rand -hex 32)

# From https://developer.spotify.com/dashboard
SPOTIFY_CLIENT_ID=
SPOTIFY_CLIENT_SECRET=
# 1 = also offer "Log in with Spotify" (max 5 allowlisted accounts in development mode). Leave at 0.
SPOTIFY_LOGIN=0

# Shown on the About, Privacy and Terms pages
CONTACT_EMAIL=support@sametune.app
# Login emails (comma-separated) of people who may handle reports at https://sametune.app/moderate
MODERATOR_EMAILS=
# --- Who runs it (shown on the About, Privacy and Terms pages) ---
OPERATOR_NAME=
# Optional; some countries (e.g. Germany, Austria) require a postal address on every public website
OPERATOR_ADDRESS=
# Whose law applies to the terms, e.g. Denmark
OPERATOR_COUNTRY=
# Link to the GitHub repository
SOURCE_URL=
# Companies that process data for you, e.g. "Hetzner Online GmbH (Germany)" and "Brevo (France)"
HOSTING_PROVIDER=
EMAIL_PROVIDER=

MATCH_THRESHOLD=60
MIN_AGE=16

# Email (optional). Without SMTP_HOST, emails are only written to the log.
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
MAIL_FROM="SameTune <noreply@sametune.app>"
MAIL_REPLY_TO=support@sametune.app

DATABASE_PATH=$DATA_DIR/sametune.db
BACKUP_DIR=$DATA_DIR/backups
BACKUP_KEEP_DAYS=14
DEV_FAKE_LOGIN=0
EOF
  echo "Created $ENV_FILE (with a new random SESSION_SECRET)."
else
  echo "$ENV_FILE already exists: left unchanged."
fi
chown "root:$APP_USER" "$ENV_FILE"
chmod 640 "$ENV_FILE"

step "Background services: website, nightly backup, daily email"
cp "$APP_DIR"/deploy/*.service "$APP_DIR"/deploy/*.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now sametune.service sametune-backup.timer sametune-digest.timer
systemctl restart sametune.service

step "HTTPS for $DOMAIN"
sed "s/YOUR_DOMAIN/$DOMAIN/g" "$APP_DIR/deploy/Caddyfile" > /etc/caddy/Caddyfile
systemctl reload caddy || systemctl restart caddy

cat <<EOF

✅ Setup done.

Next steps (see DEPLOY.md):
  1. Add your Spotify keys and contact email:   nano $ENV_FILE
  2. Restart the site:                          systemctl restart sametune
  3. In the Spotify dashboard, add this redirect URI:
       https://$DOMAIN/callback
  4. Open https://$DOMAIN (HTTPS can take a minute the first time)

Day-to-day: type  sametune  to see all commands (status, logs, reports, ban, backup, update).
EOF
