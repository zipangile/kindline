// v1.6.0 payment-settings unit tests: Lenco + Flutterwave + DPO Pay. No network, no real keys:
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
const rows = [{ k: 'site_name', v: 'Kindline' }, { k: 'lenco_config_enc', v: blob }, { k: 'payments_config_enc', v: blob }];
ok('blobs excluded from rows', __test.stripSecretSettings(rows).length === 1 && __test.stripSecretSettings(rows)[0].k === 'site_name');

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

// Gateway normalization: enabled + Live + configured is the only live state
ok('flw disabled not live', __test.normalizeGateway(env, 'flutterwave', { enabled: false, mode: 'live', secretKey: 'FLWSECK_TEST-fake' }).live === false);
ok('flw demo not live', __test.normalizeGateway(env, 'flutterwave', { enabled: true, mode: 'demo', secretKey: 'FLWSECK_TEST-fake' }).live === false);
ok('flw live when enabled+live+key', __test.normalizeGateway(env, 'flutterwave', { enabled: true, mode: 'live', secretKey: 'FLWSECK-fake' }).live === true);
ok('dpo needs token+service type', __test.normalizeGateway(env, 'dpo', { enabled: true, mode: 'live', companyToken: 'fake-token' }).live === false
  && __test.normalizeGateway(env, 'dpo', { enabled: true, mode: 'live', companyToken: 'fake-token', serviceType: '5525' }).live === true);
ok('dpo cleared wipes keys', __test.normalizeGateway(env, 'dpo', { enabled: true, mode: 'live', cleared: true, companyToken: 'x', serviceType: '1' }).companyToken === '');
ok('lenco legacy enabled by default', __test.normalizeGateway(env, 'lenco', { mode: 'live', secretKey: 'sk_fake' }).live === true);

// Flutterwave hosted checkout create + verify (stubbed fetch)
let flwCalls = [];
globalThis.fetch = async (url, opts) => { flwCalls.push([url, opts]);
  return { ok: true, status: 200, json: async () => String(url).includes('/payments')
    ? { status: 'success', data: { link: 'https://checkout.flutterwave.com/v3/hosted/pay/flwlnk-fake' } }
    : { status: 'success', data: { id: 4242, tx_ref: 'KC-TEST', status: 'successful', amount: 50, currency: 'ZMW' } } }; };
const flwCfg = { secretKey: 'FLWSECK_TEST-fake', secretHash: 'fake-secret-hash-0123456789' };
const flwCreate = await __test.flutterwaveCreate(env, flwCfg, { amount: 50, currency: 'ZMW', reference: 'KC-TEST', email: 'a@b.example', name: 'A B', phone: '' }, 'https://kindlinecare.org');
ok('flw create returns hosted link', flwCreate.link.startsWith('https://checkout.flutterwave.com/'));
ok('flw create body tx_ref/redirect', (() => { const b = JSON.parse(flwCalls[0][1].body);
  return b.tx_ref === 'KC-TEST' && b.currency === 'ZMW' && b.redirect_url === 'https://kindlinecare.org/friends/return?gateway=flutterwave'; })());
globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ status: 'success', data: { link: 'https://evil.example/pay' } }) });
ok('flw create rejects foreign link', await __test.flutterwaveCreate(env, flwCfg, { amount: 1, currency: 'ZMW', reference: 'KC-X', email: 'a@b.example', name: 'A' }, 'https://kindlinecare.org').then(() => false, () => true));
globalThis.fetch = async () => ({ ok: false, status: 401, json: async () => ({ status: 'error', message: 'Invalid secret key' }) });
ok('flw create fake key fails safe', await __test.flutterwaveCreate(env, flwCfg, { amount: 1, currency: 'ZMW', reference: 'KC-X', email: 'a@b.example', name: 'A' }, 'https://kindlinecare.org').then(() => false, () => true));

// Flutterwave webhook: verif-hash + flutterwave-signature, bad rejected
const flwRaw = JSON.stringify({ event: 'charge.completed', data: { id: 4242, tx_ref: 'KC-TEST', status: 'successful' } });
const flwSig = createHmac('sha256', flwCfg.secretHash).update(flwRaw).digest('base64');
ok('flw webhook verif-hash ok', __test.flutterwaveWebhookOk(flwCfg, flwRaw, new Headers({ 'verif-hash': flwCfg.secretHash })) === true);
ok('flw webhook signature ok', __test.flutterwaveWebhookOk(flwCfg, flwRaw, new Headers({ 'flutterwave-signature': flwSig })) === true);
ok('flw webhook bad hash rejected', __test.flutterwaveWebhookOk(flwCfg, flwRaw, new Headers({ 'verif-hash': 'wrong' })) === false);
ok('flw webhook unconfigured -> null', __test.flutterwaveWebhookOk({}, flwRaw, new Headers()) === null);

// Flutterwave refresh: match -> successful, mismatch stays pending
globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ status: 'success', data: { id: 4242, tx_ref: 'KC-TEST', status: 'successful', amount: 50, currency: 'ZMW' } }) });
fe = fakeEnv();
st = await __test.refreshDonation(fe, { gateways: { flutterwave: flwCfg } }, { id: 2, reference: 'KC-TEST', amount: 50, currency: 'ZMW', status: 'pending', gateway: 'flutterwave', provider_id: '' }, { txId: '4242' });
ok('flw refresh successful on match', st === 'successful');
globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ status: 'success', data: { id: 4242, tx_ref: 'KC-OTHER', status: 'successful', amount: 50, currency: 'ZMW' } }) });
fe = fakeEnv();
st = await __test.refreshDonation(fe, { gateways: { flutterwave: flwCfg } }, { id: 2, reference: 'KC-TEST', amount: 50, currency: 'ZMW', status: 'pending', gateway: 'flutterwave', provider_id: '' }, { txId: '4242' });
ok('flw refresh tx_ref mismatch stays pending', st === 'pending');

// DPO XML create + verify (stubbed fetch)
ok('xml escape', __test.xmlEsc('<a>&"') === '&lt;a&gt;&amp;&quot;');
ok('xml tag parse', __test.xmlTag('<API3G><Result>000</Result></API3G>', 'Result') === '000');
ok('dpo endpoints demo sandbox / live', __test.dpoEndpoints('demo').api.includes('sandbox') && __test.dpoEndpoints('live').api.includes('secure.3gdirectpay.com'));
let dpoCalls = [];
globalThis.fetch = async (url, opts) => { dpoCalls.push([url, opts]);
  return { ok: true, status: 200, text: async () => opts.body.includes('createToken')
    ? '<?xml version="1.0"?><API3G><Result>000</Result><ResultExplanation>Transaction created</ResultExplanation><TransToken>FAKE-TOKEN-1234</TransToken></API3G>'
    : '<?xml version="1.0"?><API3G><Result>000</Result><ResultExplanation>Transaction Paid</ResultExplanation><TransactionApproved>1</TransactionApproved><CompanyRef>KC-TEST</CompanyRef><TransactionAmount>50.00</TransactionAmount><TransactionCurrency>ZMW</TransactionCurrency></API3G>' }; };
const dpoCfg = { companyToken: 'fake-company-token', serviceType: '5525', mode: 'live' };
const dpoCreate = await __test.dpoCreate(env, dpoCfg, { amount: 50, currency: 'ZMW', reference: 'KC-TEST', email: 'a@b.example', name: 'A B', phone: '' }, 'https://kindlinecare.org');
ok('dpo create returns hosted link + token', dpoCreate.provider_id === 'FAKE-TOKEN-1234' && dpoCreate.link.includes('payv3.php?ID=FAKE-TOKEN-1234'));
ok('dpo create xml shape', dpoCalls[0][1].body.includes('<Request>createToken</Request>') && dpoCalls[0][1].body.includes('<CompanyRef>KC-TEST</CompanyRef>')
  && dpoCalls[0][1].body.includes('<ServiceType>5525</ServiceType>') && dpoCalls[0][1].body.includes('/friends/return?gateway=dpo'));
fe = fakeEnv();
st = await __test.refreshDonation(fe, { gateways: { dpo: dpoCfg } }, { id: 3, reference: 'KC-TEST', amount: 50, currency: 'ZMW', status: 'pending', gateway: 'dpo', provider_id: 'FAKE-TOKEN-1234' });
ok('dpo refresh successful on approved match', st === 'successful');
globalThis.fetch = async () => ({ ok: true, status: 200, text: async () => '<API3G><Result>000</Result><TransactionApproved>1</TransactionApproved><CompanyRef>KC-TEST</CompanyRef><TransactionAmount>999.00</TransactionAmount><TransactionCurrency>ZMW</TransactionCurrency></API3G>' });
fe = fakeEnv();
st = await __test.refreshDonation(fe, { gateways: { dpo: dpoCfg } }, { id: 3, reference: 'KC-TEST', amount: 50, currency: 'ZMW', status: 'pending', gateway: 'dpo', provider_id: 'FAKE-TOKEN-1234' });
ok('dpo refresh amount mismatch stays pending', st === 'pending');
globalThis.fetch = async () => ({ ok: true, status: 200, text: async () => '<API3G><Result>801</Result><ResultExplanation>Invalid company token</ResultExplanation></API3G>' });
ok('dpo create fake token fails safe', await __test.dpoCreate(env, dpoCfg, { amount: 1, currency: 'ZMW', reference: 'KC-X', email: 'a@b.example', name: 'A' }, 'https://kindlinecare.org').then(() => false, () => true));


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
