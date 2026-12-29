// v1.5.0 payment-settings / Lenco unit tests. No network, no real keys:
// fetch is stubbed, DB is faked. Run: node test/payment-settings.test.mjs
import { createHmac } from 'node:crypto';
import worker, { __test } from '../worker/index.js';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra); } };
const env = { SETTINGS_ENCRYPTION_KEY: 'test-encryption-key-0123456789abcdef', SESSION_SECRET: 'test-session-secret-0123456789' };

// Encryption round-trip, masking, fail-closed
const blob = __test.lencoEncrypt(env, { mode: 'demo', secretKey: 'sk_live_fake1234' });
ok('encrypt blob shape', /^v1\./.test(blob) && !blob.includes('sk_live_fake1234'));
ok('decrypt round-trip', __test.lencoDecrypt(env, blob)?.secretKey === 'sk_live_fake1234');
ok('decrypt wrong key -> null', __test.lencoDecrypt({ SETTINGS_ENCRYPTION_KEY: 'another-key-0123456789abcdef!' }, blob) === null);
ok('encrypt fail-closed without secret', (() => { try { __test.lencoEncrypt({}, {}); return false; } catch { return true; } })());
ok('encrypt fail-closed short secret', (() => { try { __test.lencoEncrypt({ SESSION_SECRET: 'short' }, {}); return false; } catch { return true; } })());
ok('mask last-4 only', __test.maskKey('sk_live_fake1234') === '••••••••1234' && __test.maskKey('') === 'Not set');

// Operators / phones
ok('operator mtn', __test.operatorOf('0961234567') === 'mtn' && __test.operatorOf('+260 76 123 4567') === 'mtn');
ok('operator airtel', __test.operatorOf('0971234567') === 'airtel' && __test.operatorOf('0771234567') === 'airtel');
ok('operator zamtel', __test.operatorOf('0951234567') === 'zamtel' && __test.operatorOf('0751234567') === 'zamtel');
ok('operator unknown blank', __test.operatorOf('0111234567') === '');
ok('valid zm phone', __test.validZmPhone('0976123456') && __test.validZmPhone('+260976123456') && !__test.validZmPhone('12345'));

// Backup exposure: only public image prefixes are servable
ok('uploads site image ok', __test.publicUploadKeyOk('site/123-abc.png'));
ok('uploads partner logo ok', __test.publicUploadKeyOk('partners/123-abc.jpg'));
ok('uploads backup blocked', !__test.publicUploadKeyOk('backups/kindline-2026-12-29.json'));
ok('uploads traversal blocked', !__test.publicUploadKeyOk('site/../backups/kindline.json'));
ok('uploads json blocked', !__test.publicUploadKeyOk('site/evil.json'));
ok('uploads bare blocked', !__test.publicUploadKeyOk('kindline-2026-12-29.json'));

// Encrypted blob excluded from settings merge/export/backup rows
const rows = [{ k: 'site_name', v: 'Kindline' }, { k: 'lenco_config_enc', v: blob }];
ok('blob excluded from rows', __test.stripSecretSettings(rows).length === 1 && __test.stripSecretSettings(rows)[0].k === 'site_name');

// Webhook signatures: SHA512 signature key + SHA256 webhook secret
const raw = JSON.stringify({ data: { reference: 'KC-TEST', status: 'successful' } });
const sig512 = createHmac('sha512', 'sigkey').update(raw).digest('hex');
const sig256 = createHmac('sha256', 'hooksecret').update(raw).digest('hex');
ok('webhook sha512 ok', __test.webhookSignatureOk({ signatureKey: 'sigkey' }, raw, sig512) === true);
ok('webhook sha256 ok', __test.webhookSignatureOk({ webhookSecret: 'hooksecret' }, raw, sig256) === true);
ok('webhook bad sig rejected', __test.webhookSignatureOk({ signatureKey: 'sigkey' }, raw, 'deadbeef') === false);
ok('webhook no secret -> null', __test.webhookSignatureOk({}, raw, sig512) === null);

// Collect gating: demo never calls Lenco
let fetchCalls = [];
globalThis.fetch = async (url, opts) => { fetchCalls.push([url, opts]); return { ok: true, status: 200, json: async () => ({ data: { id: 'prov-1', status: 'successful', amount: 50, currency: 'ZMW', reference: 'KC-TEST' } }) }; };
const demoCollect = await __test.lencoCollect(env, { mode: 'demo', secretKey: 'x' }, { amount: 50, reference: 'KC-TEST', phone: '0976123456', operator: 'airtel' });
ok('collect demo gated (no fetch)', demoCollect.demo === true && fetchCalls.length === 0);
const liveCollect = await __test.lencoCollect(env, { mode: 'live', secretKey: 'sk_fake' }, { amount: 50, reference: 'KC-TEST', phone: '0976123456', operator: 'airtel' });
ok('collect live posts mobile-money', liveCollect.provider_id === 'prov-1' && String(fetchCalls[0][0]).includes('/collections/mobile-money'));
ok('collect body zmw/operator/phone', (() => { const b = JSON.parse(fetchCalls[0][1].body); return b.currency === 'ZMW' && b.operator === 'airtel' && b.phone === '260976123456' && b.reference === 'KC-TEST'; })());

// Refresh: re-verification, mismatch, no downgrade
function fakeEnv() {
  const updates = [];
  return { updates, DB: { prepare: sql => ({ bind: (...a) => ({ run: async () => { updates.push([sql, a]); }, first: async () => null, all: async () => ({ results: [] }) }) }) } };
}
const cfg = { mode: 'live', secretKey: 'sk_fake' };
let fe = fakeEnv();
let st = await __test.refreshDonation(fe, cfg, { id: 1, reference: 'KC-TEST', amount: 50, currency: 'ZMW', status: 'pending', provider_id: 'prov-1' });
ok('refresh successful on match', st === 'successful' && fe.updates.some(([q]) => q.includes("status='successful'") && q.includes("status='pending'")));

globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ data: { id: 'prov-1', status: 'successful', amount: 999, currency: 'ZMW', reference: 'KC-TEST' } }) });
fe = fakeEnv();
st = await __test.refreshDonation(fe, cfg, { id: 1, reference: 'KC-TEST', amount: 50, currency: 'ZMW', status: 'pending', provider_id: 'prov-1' });
ok('refresh amount mismatch stays pending', st === 'pending' && !fe.updates.some(([q]) => q.includes("status='successful'")));

globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ data: { status: 'failed', amount: 50, currency: 'ZMW', reference: 'KC-TEST' } }) });
fe = fakeEnv();
st = await __test.refreshDonation(fe, cfg, { id: 1, reference: 'KC-TEST', amount: 50, currency: 'ZMW', status: 'successful', provider_id: 'prov-1' });
ok('refresh never downgrades successful', st === 'successful' && fe.updates.length === 0);

// Full worker: backup key 404s unauthenticated even if object exists
const workerEnv = {
  ...env, APP_ENV: 'test',
  DB: { prepare: () => ({ bind: () => ({ first: async () => null, all: async () => ({ results: [] }), run: async () => {} }), first: async () => ({ ok: 1, n: 1 }), all: async () => ({ results: [] }) }), batch: async () => [] },
  UPLOADS: { get: async () => ({ body: 'SECRET-BACKUP', httpMetadata: { contentType: 'application/json' } }) },
  ASSETS: { fetch: async () => new Response('asset', { status: 200 }) },
};
let res = await worker.fetch(new Request('https://kindlinecare.org/uploads/backups/kindline-2026-12-29.json'), workerEnv, {});
ok('worker backup url 404', res.status === 404 && !(await res.text()).includes('SECRET-BACKUP'));
res = await worker.fetch(new Request('https://kindlinecare.org/favicon.ico'), workerEnv, {});
ok('favicon redirects to png', res.status === 303 && (res.headers.get('location') || '').includes('logo-mark'));
res = await worker.fetch(new Request('https://kindlinecare.org/robots.txt'), workerEnv, {});
const robots = await res.text();
ok('robots disallows api/uploads/webhooks', robots.includes('Disallow: /api/') && robots.includes('Disallow: /uploads/') && robots.includes('Disallow: /webhooks/'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
