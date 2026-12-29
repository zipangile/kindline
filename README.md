# Kindline Care Foundation — kindlinecare.org

**The live app is the Cloudflare Worker** in `worker/index.js` (+ `worker/legal-policies.js`),
with D1 (database), R2 (uploaded images + private nightly backups) and static assets in
`public/`. Version 1.5.0 (29 Dec 2026): production Lenco self-serve — the Foundation enters
its own Lenco keys in **Admin → Payment settings** (encrypted in D1, Demo/Live switch and
test connection, no redeploy); online giving stays honestly in Demo until those live keys
are added and tested. Bank transfer is live.

The legacy Next.js app in `src/` is **not** the live site and is not deployed; it is kept
for reference only. Do not deploy it (the old Fly CI workflow has been replaced with
test-only CI).

## Run / test / deploy

```bash
npm run worker:dev            # local Worker (preview config, local D1/R2)
npm run test:payments         # Lenco/payment-settings unit tests (fake keys, no network)
BASE=http://127.0.0.1:8787 ADMIN_PASSWORD=... npm run test:worker   # E2E vs running Worker
BASE=http://127.0.0.1:8787 ADMIN_PASSWORD=... npm run test:legal    # legal CMS E2E
npx wrangler d1 migrations apply kindline-preview --config wrangler.preview.toml --remote
npm run worker:deploy:preview # preview Worker
npx wrangler d1 migrations apply kindline-prod --config wrangler.production.toml --remote
npm run worker:deploy         # production (kindlinecare.org + www)
```

Secrets (via `wrangler secret put`, never committed): `SESSION_SECRET`,
`SETTINGS_ENCRYPTION_KEY` (encrypts saved Lenco keys), `ADMIN_PASSWORD` (first seed only).
Optional: `RESEND_API_KEY` + `EMAIL_FROM` enable donation receipt/admin-alert email;
without them no email is sent. Lenco keys belong in Admin → Payment settings, not env.

Admin: https://kindlinecare.org/admin — content, legal policies, programmes, news,
partners, impact, images, submissions, donations, payment settings, subscribers, admins.
