# Kindline Care Foundation — kindlinecare.org

**The live app is the Cloudflare Worker** in `worker/index.js` (+ `worker/legal-policies.js`),
with D1 (database), R2 (uploaded images + private nightly backups) and static assets in
`public/`. Version 1.7.1 (29 Dec 2026): official **blue** brand (#0072bc / deep #005a96, purple retired) and **Admin → Social Links** — Facebook, Instagram, X, LinkedIn, TikTok, YouTube and WhatsApp URLs with show/hide, SVG icons in footer/mobile menu/Contact (none in header nav), live immediately with no redeploy. Version 1.6.0: the Donate page is now **Friends**
(`/friends`; `/donate` redirects there), and **Admin → Payment settings** covers three
gateways — **Lenco** mobile money, **Flutterwave** hosted checkout and **DPO Pay** hosted
checkout — each with its own enable switch, Demo/Live mode, encrypted keys (last-4 only),
test connection and clear-keys, no redeploy. Donors choose between the live gateways on the
Friends page; disabled/Demo/unconfigured gateways are never offered. Online giving stays
honestly in Demo until the Foundation adds its own live keys and tests. Bank transfer is live.

The legacy Next.js app in `src/` is **not** the live site and is not deployed; it is kept
for reference only. Do not deploy it (the old Fly CI workflow has been replaced with
test-only CI).

## Run / test / deploy

```bash
npm run worker:dev            # local Worker (preview config, local D1/R2)
npm run test:payments         # payment-settings unit tests: Lenco/Flutterwave/DPO (fake keys, no network)
BASE=http://127.0.0.1:8787 ADMIN_PASSWORD=... npm run test:worker   # E2E vs running Worker
BASE=http://127.0.0.1:8787 ADMIN_PASSWORD=... npm run test:legal    # legal CMS E2E
npx wrangler d1 migrations apply kindline-preview --config wrangler.preview.toml --remote
npm run worker:deploy:preview # preview Worker
npx wrangler d1 migrations apply kindline-prod --config wrangler.production.toml --remote
npm run worker:deploy         # production (kindlinecare.org + www)
```

Secrets (via `wrangler secret put`, never committed): `SESSION_SECRET`,
`SETTINGS_ENCRYPTION_KEY` (encrypts saved gateway keys), `ADMIN_PASSWORD` (first seed only).
Optional: `RESEND_API_KEY` + `EMAIL_FROM` enable donation receipt/admin-alert email;
without them no email is sent. Gateway keys belong in Admin → Payment settings, not env.
Webhooks: `/webhooks/lenco`, `/webhooks/flutterwave` (secret hash = `verif-hash`);
DPO returns donors to `/friends/return?gateway=dpo` and is re-verified server-side.

Admin: https://kindlinecare.org/admin — content, legal policies, programmes, news,
social links, partners, impact, images, submissions, donations, payment settings, subscribers, admins.
