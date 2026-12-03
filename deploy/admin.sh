#!/usr/bin/env bash
# Day-to-day commands on the server. setup.sh installs this as the `sametune` command.
# Run as root (or with sudo):
#   sametune status                      is it running? when do backups/emails run next?
#   sametune logs                        live log (Ctrl+C to stop)
#   sametune reports                     open reports from users
#   sametune reports --dismiss <user>    mark reports about <user> as handled
#   sametune feedback [--since YYYY-MM-DD] [--json]   feedback people sent (Markdown)
#   sametune ban <user> "reason"         delete an account and block that username
#   sametune backup                      make a backup right now
#   sametune digest                      send the summary emails right now
#   sametune restart                     restart the website (after editing settings)
#   sametune update                      install the newest version from GitHub
set -euo pipefail

APP_DIR=/opt/sametune/app
ENV_FILE=/etc/sametune/sametune.env

run() {
  local script=$1
  shift
  cd "$APP_DIR"
  sudo -u sametune -H /usr/local/bin/node --env-file="$ENV_FILE" --no-warnings=ExperimentalWarning "scripts/$script.js" "$@"
}

cmd=${1:-help}
[[ $# -gt 0 ]] && shift
case "$cmd" in
  status)  systemctl status sametune --no-pager --lines=5; echo; systemctl list-timers 'sametune*' --no-pager ;;
  logs)    journalctl -u sametune -f ;;
  reports) run reports "$@" ;;
  feedback) run feedback "$@" ;;
  ban)     run ban "$@" ;;
  backup)  run backup ;;
  digest)  run send-digest ;;
  restart) systemctl restart sametune && echo "Restarted." ;;
  update)  bash "$APP_DIR/deploy/update.sh" ;;
  *)       sed -n '2,14p' "$0" | sed 's/^# \{0,1\}//' ;;
esac
