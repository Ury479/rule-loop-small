#!/bin/sh
set -eu
cd /opt/ruleloop-site/current
compose() { docker compose --env-file /opt/ruleloop-site/.env -f deploy/compose.yml "$@"; }
case "${1:-}" in
  renew) compose run --rm certbot renew --quiet; compose exec -T nginx nginx -t; compose exec -T nginx nginx -s reload ;;
  backup) compose exec -T web node scripts/waitlist-admin.mjs backup ;;
  maintain) compose exec -T web node scripts/waitlist-admin.mjs maintain ;;
  *) echo 'Usage: operate.sh renew|backup|maintain' >&2; exit 1 ;;
esac
