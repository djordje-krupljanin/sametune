#!/usr/bin/env bash
# Day-to-day commands on the server. setup.sh installs this as the `musictwin` command.
# Run as root (or with sudo):
#   musictwin status                      is it running? when do backups/emails run next?
#   musictwin logs                        live log (Ctrl+C to stop)
#   musictwin reports                     open reports from users
#   musictwin reports --dismiss <user>    mark reports about <user> as handled
#   musictwin ban <user> "reason"         delete an account and block that username
#   musictwin backup                      make a backup right now
#   musictwin digest                      send the summary emails right now
#   musictwin restart                     restart the website (after editing settings)
#   musictwin update                      install the newest version from GitHub
set -euo pipefail

APP_DIR=/opt/musictwin/app
ENV_FILE=/etc/musictwin/musictwin.env

run() {
  local script=$1
  shift
  cd "$APP_DIR"
  sudo -u musictwin -H /usr/local/bin/node --env-file="$ENV_FILE" --no-warnings=ExperimentalWarning "scripts/$script.js" "$@"
}

cmd=${1:-help}
[[ $# -gt 0 ]] && shift
case "$cmd" in
  status)  systemctl status musictwin --no-pager --lines=5; echo; systemctl list-timers 'musictwin*' --no-pager ;;
  logs)    journalctl -u musictwin -f ;;
  reports) run reports "$@" ;;
  ban)     run ban "$@" ;;
  backup)  run backup ;;
  digest)  run send-digest ;;
  restart) systemctl restart musictwin && echo "Restarted." ;;
  update)  bash "$APP_DIR/deploy/update.sh" ;;
  *)       sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//' ;;
esac
