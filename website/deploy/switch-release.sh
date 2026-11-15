#!/bin/bash
# Switch only to an already built release. Does not restore or replace the database.
set -Eeuo pipefail
root=/opt/ruleloop-site
release=${1:?Usage: switch-release.sh RELEASE_ID}
[[ "$release" =~ ^[A-Za-z0-9._-]+$ ]] || { echo 'Invalid release ID' >&2; exit 1; }
target="$root/releases/$release"
test -f "$target/deploy/compose.yml"
docker image inspect "ruleloop-site:$release" >/dev/null
previous=$(readlink -f "$root/current")
cp -p "$root/.env" "$root/.env.previous"
compose() { docker compose --env-file "$root/.env" -f "$root/current/deploy/compose.yml" "$@"; }
recover() {
  trap - ERR
  cp -p "$root/.env.previous" "$root/.env"
  ln -sfn "$previous" "$root/current"
  compose up -d --wait --wait-timeout 90 web nginx
  compose exec -T nginx nginx -s reload
  echo 'Release switch failed; previous release restored.' >&2
  exit 1
}
trap recover ERR
sed -i "s/^RELEASE_ID=.*/RELEASE_ID=$release/" "$root/.env"
ln -sfn "$target" "$root/current"
compose up -d --wait --wait-timeout 90 web nginx
compose exec -T nginx nginx -t
compose exec -T nginx nginx -s reload
curl --fail --silent --show-error --retry 5 --retry-connrefused --retry-delay 2 --max-time 10 https://156.225.21.135/api/health
trap - ERR
printf '\nActive release: %s\n' "$release"
