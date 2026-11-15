# RuleLoop deployment and recovery

## Layout and isolation

- Releases: `/opt/ruleloop-site/releases/<release-id>`; active symlink: `/opt/ruleloop-site/current`.
- Root-only environment: `/opt/ruleloop-site/.env` (0600). Contains SITE_URL, CONTACT_EMAIL, WAITLIST_ENABLED, RATE_LIMIT_SECRET, RELEASE_ID, NODE_IMAGE, NGINX_IMAGE, CERTBOT_IMAGE. Never print this file or attach it to a report.
- Data: `/var/lib/ruleloop-site` (0700, UID/GID 1000). Waitlist database, separate deletion ledger and seven-day backups live here.
- Independent Compose project: `ruleloop-site`. Web runs as Node's unprivileged user. Only Nginx publishes 80/443. Existing `game-*` and `scc-*` services and volumes are untouched.
- `images.env` records exact official image digests. Runtime versions inspected for this release: Node 22.23.3, Nginx 1.30.5, Certbot 5.4.0.
- IP certificate: Let's Encrypt, `shortlived` profile. A short certificate is expected; automatic renewal is essential.

For all commands below, log in through the existing authorized SSH access and define:

```sh
cd /opt/ruleloop-site/current
rl() { docker compose --env-file /opt/ruleloop-site/.env -f /opt/ruleloop-site/current/deploy/compose.yml "$@"; }
```

## Inspect and restart

```sh
rl ps
curl --fail https://156.225.21.135/api/health
rl exec -T web node scripts/waitlist-admin.mjs count
systemctl list-timers 'ruleloop-*'
```

To restart the web service, use `rl restart web`, then verify health. If the container is recreated, reload Nginx after web is healthy so its upstream resolves to the current container address.

```sh
rl up -d --wait --wait-timeout 90 web
rl exec -T nginx nginx -t
rl exec -T nginx nginx -s reload
```

## Release and rollback

Upload only the website directory into a **new** release path. Exclude `.env*`, node_modules, .next, data, exports, evidence and databases. Do not overwrite a previous source release or re-use its image tag. Copy the public runtime image pins from `deploy/images.env` when deliberately updating them; never change RATE_LIMIT_SECRET casually, since deletion recovery depends on it.

```sh
cd /opt/ruleloop-site/releases/NEW_RELEASE
RELEASE_ID=NEW_RELEASE docker compose --env-file /opt/ruleloop-site/.env -f deploy/compose.yml build web
./deploy/switch-release.sh NEW_RELEASE
```

The switch script updates only this project's release and recreates web with a health-check gate. On failure it restores the previous environment and release and reloads Nginx. A successful switch retains the previous source/image. To explicitly roll back, invoke the same script with a retained release ID:

```sh
/opt/ruleloop-site/current/deploy/switch-release.sh PREVIOUS_RELEASE
```

Rollback is a code change, **not** database restoration. This release uses an additive initial schema; future incompatible migrations require their own recovery design. Retain at least the current and immediately previous images; do not run global Docker prune as part of deploying this site.

## Waitlist export and deletion

```sh
umask 077
rl exec -T web node scripts/waitlist-admin.mjs export > /root/ruleloop-export.csv
```

Exports are private CSV files with spreadsheet-formula prefixes neutralized. Retrieve through an authorized SSH file transfer and remove the export when no longer needed. Never place it inside the website or serve it publicly.

Verify that deletion/correction requests come from the submitted address. Avoid writing addresses into shell history:

```sh
read -r -p 'Email to delete: ' requested_email
printf '%s\n' "$requested_email" | rl exec -T web node scripts/waitlist-admin.mjs delete --stdin
unset requested_email
```

The command outputs only a deletion count and stores a keyed deletion marker for the backup recovery window. For a correction, verify the request, delete the old entry and let the person resubmit. This site does not send confirmation messages.

## Backups, expiry and restore

```sh
/opt/ruleloop-site/current/deploy/operate.sh backup
/opt/ruleloop-site/current/deploy/operate.sh maintain
```

- `ruleloop-backup.timer`: daily at 03:20 server time (UTC), persists across reboots. Uses SQLite's online backup API, not a raw copy of an open WAL database.
- `ruleloop-maintain.timer`: every ten minutes; removes expired rate-limit entries, waitlist records older than 180 days and backups older than seven days.
- Backups are local to this server: they support rollback/recovery from application mistakes, **not loss of the entire server/disk**. Off-server disaster recovery is not configured.
- `deletions.sqlite` is deliberately separate from the waitlist backup. Preserve it and RATE_LIMIT_SECRET when restoring.
- Restore rejects backups outside the seven-day recovery window, checks integrity, reapplies deletion markers and removes expired records before the service returns. A later opt-in after an older deletion is preserved.

Restore is disruptive and must be done with web stopped. Substitute an actual backup filename, and use `rl run`, not `exec`, while web is stopped:

```sh
rl stop web
rl run --rm --no-deps web node scripts/waitlist-admin.mjs restore /data/backups/waitlist-TIMESTAMP.sqlite --offline
rl up -d --wait --wait-timeout 90 web
rl exec -T nginx nginx -s reload
curl --fail https://156.225.21.135/api/health
```

The explicit `--offline` is an operator assertion; do not use it while another process has the target database open. First rehearse on a separate database path/container when restoring real subscriber data. Never restore a backup without the deletion ledger.

## HTTPS renewal

`ruleloop-renew.timer` checks twice daily with randomized delay. `operate.sh renew` runs Certbot and validates/reloads Nginx. Confirm the timer remains active after infrastructure changes:

```sh
systemctl status ruleloop-renew.timer --no-pager
journalctl -u ruleloop-renew.service --since '7 days ago' --no-pager
rl run --rm certbot renew --dry-run
```

The certificate uses an HTTP webroot challenge; port 80 and `/.well-known/acme-challenge/` must stay reachable. All other HTTP pages redirect to HTTPS; HTTP waitlist submissions are rejected. If renewal/HTTPS breaks, set WAITLIST_ENABLED=false, recreate web and restore trusted HTTPS before enabling collection. Never tell visitors to bypass certificate warnings.

## First installation notes

Start with `bootstrap.conf` and WAITLIST_ENABLED=false. After a successful staging issuance, request the production IP certificate using Certbot `--ip-address 156.225.21.135 --preferred-profile shortlived --webroot --webroot-path /var/www/acme`. Switch to `https.conf`, validate and reload Nginx, verify HTTPS from outside the server, then enable the waitlist. Install the three supplied service/timer pairs under `/etc/systemd/system`, reload systemd and enable the timers. Do not expose the Node or SQLite service directly.
