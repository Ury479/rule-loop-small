# Acceptance record — 2026-09-30

## Local evidence

- Design-first baseline: nine viewport captures in `../../docs/design/pro-editorial/website-v1/` before production implementation.
- Final responsive checks: all five public pages at 390, 768 and 1440 pixels (15 combinations), no horizontal overflow, one H1 each, no broken images. Machine-readable observations: `responsive-local.json`.
- Browser interactions: sampler unknown evidence and reset; monthly/annual price change; annual Pro intent reaches the form; successful persisted submission; duplicate produces one record and preserves original Pro/annual preference; mobile menu opens, Escape closes it, selecting a link closes it; FAQ works by keyboard.
- Dedicated unavailable-database instance: error visible, email retained, submit button re-enabled. Screenshot: `database-failure.png`.
- Node test suites: validation; persistence/dedupe/backup/deletion/expiry/CSV safety; HTTP origin/HTTPS/body limits/rate limit/storage failure/disabled mode. All passed.
- Lint, TypeScript and production build passed. Next.js upgraded from the proposed 16.2.10 to 16.3.7 after a real dependency audit found known vulnerabilities. Audit after upgrade: zero reported vulnerabilities.
- Local production verification uses Next standalone output. No account, billing, external AI, analytics or email provider is configured.

## Public deployment evidence

- Live release: `20260930-v2`, https://156.225.21.135/ . Homepage, pricing, waitlist, privacy, terms and health endpoint serve successfully through trusted HTTPS.
- Main three pages at 390, 768 and 1440 pixels: all nine live combinations passed overflow/image checks. See `responsive-live.json` and `live-*.png`. Local five-page coverage remains recorded above.
- Real public browser submission and duplicate submission succeeded. Database readback verified one entry with the original Pro/annual preference. Restarting the web container preserved it. The test entry was then deleted; final readback confirmed zero matching test records.
- Four Node test suites pass locally and inside the deployed production image using isolated temporary databases. The fourth suite exercises actual admin CLI export, deletion, backup and offline restore; deleted entries do not reappear after restore. Production subscriber data was not replaced to perform these tests.
- Tested switching v2 to v1 and back to v2. Both release switches passed health checks; v1 remains available for rollback.
- Let's Encrypt trusted IP certificate verified without bypassing TLS checks; current certificate expires 2026-10-06 22:17:16 UTC. Certbot simulated renewal passed. Renewal, backup and maintenance timers are active, and all three service executions report success.
- HTTP redirects to HTTPS; plaintext waitlist POST is rejected. App port is private to the container network. IP preview is noindex, with no analytics configured.
- Existing game services on 8081, 8082 and 8083 and SCC on 3000 still return HTTP 200. Their containers retain their prior multi-week uptime; SCC database remains healthy.
- Final lint and TypeScript checks passed after adding operational tests. Public screenshots include `live-home-desktop.png`, `live-pricing-desktop.png`, `live-home-390.png` and `live-waitlist-success.png`.

## Verification limits

- Reduced-motion support is implemented in CSS; OS-level reduced-motion emulation was not exercised in this browser runtime.
- Backups are on this server only; off-server disaster recovery is not configured.
- Accounts, actual AI, payment and outgoing email are deliberately outside this release. Plan entitlements are explicitly proposals, not shipped functionality.
