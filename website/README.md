# RuleLoop public website

Independent English marketing site, pricing preview and persisted waitlist. The product application in the parent directory is not bundled or deployed with this site.

- Public site: https://156.225.21.135/
- Pricing: https://156.225.21.135/pricing
- Waitlist: https://156.225.21.135/waitlist
- Next.js 16.3.7, React 19.2.4, TypeScript; Node 22 with built-in SQLite.
- No live accounts, AI calls, payments, analytics, outbound email or external font requests.
- Original supplied HTML and pricing reference informed the design. Reviewed high-fidelity baseline: `../docs/design/pro-editorial/website-v1/`.

## Local development

```sh
cd website
npm ci
cp .env.example .env.local
# Set CONTACT_EMAIL and a random RATE_LIMIT_SECRET of at least 32 characters.
# Keep SITE_URL=http://127.0.0.1:4179 and ALLOW_INSECURE_LOCALHOST=1 for local testing.
npm run dev
```

Production-mode checks:

```sh
npm test
npm run lint
npm run typecheck
npm run build
npm start
```

`npm start` copies local assets into Next's standalone output and starts on 127.0.0.1:4179. `PORT` may override the port; update `SITE_URL` to match. The launcher resolves the database path before Next changes its working directory. Fonts are locally bundled Fontsource 5.3.0 Cormorant Garamond and DM Sans; licenses accompany the assets.

## Public API

`POST /api/waitlist` accepts JSON:

```json
{"email":"person@example.com","plan":"pro","interval":"annual","source":"pricing","consent":true,"company":""}
```

- `plan`: `free`, `pro`, `unsure`. `interval`: `monthly`, `annual`, `none`; Pro requires monthly/annual and other plans are stored as none.
- `source`: `home`, `pricing`, `waitlist`. No arbitrary URLs or free-text attribution.
- `consent` must be true. `company` is a honeypot and must be empty or absent.
- Emails are trimmed and lowercased; plus aliases and dots are preserved. A unique key prevents duplicate writes. Existing preferences are not overwritten, and emails are not verified for ownership or deliverability.
- New and duplicate submissions both return `200 {"accepted":true}`. No success is returned for rejected or failed writes.
- Errors: 400 invalid input; 403 origin rejected; 413 body over 8 KiB; 415 non-JSON; 429 throttled; 503 disabled, insecure transport or storage unavailable. No raw form data is returned or logged.
- Same-origin requests are required. HTTPS is enforced outside explicitly configured localhost testing. Only the internal Nginx proxy can supply trusted request IP/protocol headers; the Node port is never publicly published.
- SQLite enforces five attempts per ten-minute window per keyed IP hash. Nginx also limits traffic before it reaches the app. Maintenance removes expired hashes at least every ten minutes while services are running.

`GET /api/health` returns 200 only when the database can be opened/read. It does not expose connection details or submitted data. All public pages remain noindex during the IP preview stage.

## Operations

See [deployment and recovery runbook](deploy/RUNBOOK.md). Credentials and contact configuration live only in environment files. The private database, exports and backups must never be copied into Git or the public assets directory.

## Verification

See [acceptance record](evidence/ACCEPTANCE.md) and the screenshots in `evidence/`. Automated tests exercise input validation, persistence, duplicate protection, throttling, failures, CSV safety, expiry, backup/restore and reapplication of deletion records. Browser checks cover layout, keyboard/navigation, pricing state, form success and preserved input on storage failure.
