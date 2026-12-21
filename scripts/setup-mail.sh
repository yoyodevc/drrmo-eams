#!/usr/bin/env bash
# Turns on real email on the server (Brevo SMTP by default). Run as root, in a terminal:
#   drrmo-setup-mail
# The SMTP key is typed here, hidden, and goes only into the server's .env.
set -euo pipefail
ENV=/var/www/drrmo/shared/.env
CUR=/var/www/drrmo/current

read -rp "SMTP host [smtp-relay.brevo.com]: " HOST; HOST="${HOST:-smtp-relay.brevo.com}"
read -rp "SMTP port [587]: " PORT; PORT="${PORT:-587}"
read -rp "SMTP login (Brevo shows it next to the key): " USERN
read -rsp "SMTP key: " KEY; echo
read -rp "From address (must be a sender verified at your mail provider): " FROM
[ -n "$USERN" ] && [ -n "$KEY" ] && [ -n "$FROM" ] || { echo "Nothing saved: a value was empty"; exit 1; }

cp "$ENV" "$ENV.bak"
setkv() {
  grep -v "^$1=" "$ENV" > "$ENV.tmp" || true
  printf '%s=%s\n' "$1" "$2" >> "$ENV.tmp"
  cat "$ENV.tmp" > "$ENV"; rm -f "$ENV.tmp"
}
setkv MAIL_MAILER smtp
setkv MAIL_HOST "$HOST"
setkv MAIL_PORT "$PORT"
setkv MAIL_ENCRYPTION tls
setkv MAIL_USERNAME "\"$USERN\""
setkv MAIL_PASSWORD "\"$KEY\""
setkv MAIL_FROM_ADDRESS "\"$FROM\""

cd "$CUR"
sudo -u deploy php artisan config:cache >/dev/null
sudo -u deploy php artisan queue:restart >/dev/null
echo "Saved. Old settings are in $ENV.bak. Now register a test account."
