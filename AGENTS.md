# Kindline — agent instructions

**Live app = Cloudflare Worker** (`worker/index.js` + `worker/legal-policies.js`, D1 + R2 +
`public/` assets). `wrangler.preview.toml` = preview, `wrangler.production.toml` =
production (kindlinecare.org + www custom domains). The legacy Next.js `src/` tree is
reference only — never deploy it; CI is test-only (`.github/workflows/ci.yml`).

- Version bumps with every user-facing change: `package.json`, Worker `VERSION`,
  `public/sw.js` cache + `public/app.js` header, and version assertions in `test/e2e.mjs`.
- Deploy order: migration (preview D1) → preview deploy → verify health/routes/auth →
  production migration → production deploy → verify apex+www health + screenshots.
  Commands are in `README.md`.
- Payments: gateway keys (Lenco, Flutterwave, DPO Pay) live encrypted in D1 via
  Admin → Payment settings (`payments_config_enc`; legacy `lenco_config_enc` read as
  fallback and retired on save; AES-256-GCM, `kindline-lenco-settings-v1:` derivation).
  Each gateway has its own enable + Demo/Live; donors only see enabled+Live+configured
  gateways on `/friends` (`/donate` 301s there; POST alias + `/api/donate/:ref/status`
  kept). Never put real keys in code, env files, logs, exports or backups; both blobs are
  excluded from settings merge/export/backup. A donation becomes successful only after
  provider re-verification matching amount/currency/reference. Demo is the honest default
  until the Foundation adds its own live keys and tests. Never use another organisation's
  keys for Kindline.
- Backups (`backups/` in R2) are private: `/uploads/*` serves only `site/` and
  `partners/` images. Keep it that way.
- Legal policies are seeded from `worker/legal-policies.js` (INSERT OR IGNORE) and edited
  in Admin → Legal Policies; seed wording changes must also be applied to live D1 rows.
  Board-approval caveat stays; never invent registration/TPIN details.
- Explicit staging only; respect other sessions' work; untracked screenshots are not yours.
