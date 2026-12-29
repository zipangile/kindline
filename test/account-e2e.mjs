// Account self-service E2E (v1.3.0): email + password change against a running Worker.
// Usage: BASE=https://kindlinecare-preview.sobhuxa.workers.dev \
//        ADMIN_EMAIL=<test-admin email> ADMIN_PASSWORD=<test-admin password> \
//        DUPE_EMAIL=admin@kindlinecare.org node test/account-e2e.mjs
// Changes the test admin's email and password, verifies old credentials fail and
// new ones work, then restores the original email and password.
const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const EMAIL = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const PW = process.env.ADMIN_PASSWORD || '';
const DUPE = (process.env.DUPE_EMAIL || 'admin@kindlinecare.org').trim().toLowerCase();
if (!EMAIL || !PW) { console.error('ADMIN_EMAIL and ADMIN_PASSWORD are required'); process.exit(2); }
const NEW_EMAIL = 'account-e2e-' + Date.now().toString(36) + '@example.org';
const NEW_PW = PW + '-Rotated-42!';
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra); } };
const fd = obj => { const f = new FormData(); for (const [k, v] of Object.entries(obj)) f.set(k, v); return f; };
const cookieOf = r => (r.headers.get('set-cookie') || '').split(';')[0];

async function login(email, password) {
  const r = await fetch(BASE + '/admin/login', { method: 'POST', body: fd({ email, password }), redirect: 'manual' });
  return { r, cookie: cookieOf(r) };
}
async function csrfFor(cookie) {
  const t = await (await fetch(BASE + '/admin/account', { headers: { cookie } })).text();
  return { t, csrf: (t.match(/name="_csrf" value="([^"]+)"/) || [])[1] };
}
const post = (path, cookie, fields) =>
  fetch(BASE + path, { method: 'POST', headers: { cookie }, body: fd(fields), redirect: 'manual' });

// --- login + account page ---
let { r, cookie } = await login(EMAIL, 'definitely-wrong-password');
ok('login wrong password rejected', r.status === 401, 'status ' + r.status);
({ r, cookie } = await login(EMAIL, PW));
ok('login works', r.status === 303 && cookie.includes('kc_session'), 'status ' + r.status);
let { t: page, csrf } = await csrfFor(cookie);
ok('account page in sidebar + forms', page.includes('Account Settings') && page.includes('/admin/account/email') && page.includes('/admin/account/password'));
ok('account page labels no verification email / immediate', /no verification email is sent/i.test(page) && /immediately/i.test(page));
ok('csrf present', !!csrf);

// --- email change: rejections preserve email input, blank passwords ---
r = await post('/admin/account/email', cookie, { _csrf: csrf, new_email: NEW_EMAIL, confirm_email: NEW_EMAIL, current_password: 'wrong-current-password' });
let body = await r.text();
ok('email change wrong current password 401', r.status === 401 && body.includes('current password is incorrect'), 'status ' + r.status);
ok('error preserves email input, not passwords', body.includes(`value="${NEW_EMAIL}"`) && !body.includes('wrong-current-password'));

r = await post('/admin/account/email', cookie, { _csrf: csrf, new_email: 'not-an-email', confirm_email: 'not-an-email', current_password: PW });
ok('email change invalid email 400', r.status === 400 && (await r.text()).includes('does not look valid'), 'status ' + r.status);

r = await post('/admin/account/email', cookie, { _csrf: csrf, new_email: NEW_EMAIL, confirm_email: 'other-' + NEW_EMAIL, current_password: PW });
ok('email change confirm mismatch 400', r.status === 400 && (await r.text()).includes('do not match'), 'status ' + r.status);

if (DUPE && DUPE !== EMAIL) {
  r = await post('/admin/account/email', cookie, { _csrf: csrf, new_email: DUPE, confirm_email: DUPE, current_password: PW });
  ok('email change duplicate rejected 409', r.status === 409 && (await r.text()).includes('already used by another administrator'), 'status ' + r.status);
}

r = await post('/admin/account/email', cookie, { _csrf: 'bogus', new_email: NEW_EMAIL, confirm_email: NEW_EMAIL, current_password: PW });
ok('email change CSRF enforced 403', r.status === 403, 'status ' + r.status);

// --- email change: success (normalizes case/space), sessions revoked ---
const oldCookie = cookie;
r = await post('/admin/account/email', cookie, { _csrf: csrf, new_email: '  ' + NEW_EMAIL.toUpperCase() + ' ', confirm_email: NEW_EMAIL, current_password: PW });
ok('email change success -> login notice', r.status === 303 && (r.headers.get('location') || '').includes('/admin/login?notice=email-changed'), r.headers.get('location'));
ok('email change clears session cookie', (r.headers.get('set-cookie') || '').includes('Max-Age=0'));
const noticePage = await (await fetch(BASE + '/admin/login?notice=email-changed')).text();
ok('login shows email-changed notice', noticePage.includes('sign-in email has been changed'));
r = await fetch(BASE + '/admin', { headers: { cookie: oldCookie }, redirect: 'manual' });
ok('old session revoked after email change', r.status === 303 && (r.headers.get('location') || '').includes('/admin/login'));

({ r } = await login(EMAIL, PW));
ok('old email login fails', r.status === 401, 'status ' + r.status);
({ r, cookie } = await login(NEW_EMAIL, PW));
ok('new email login works (normalized lowercase)', r.status === 303 && cookie.includes('kc_session'), 'status ' + r.status);

// --- password change ---
({ csrf } = await csrfFor(cookie));
const second = await login(NEW_EMAIL, PW); // second session, must be revoked
r = await post('/admin/account/password', cookie, { _csrf: csrf, current_password: 'wrong-current-password', new_password: NEW_PW, confirm_password: NEW_PW });
ok('password change wrong current 401', r.status === 401, 'status ' + r.status);
r = await post('/admin/account/password', cookie, { _csrf: csrf, current_password: PW, new_password: NEW_PW, confirm_password: NEW_PW + 'x' });
ok('password change confirm mismatch 400', r.status === 400 && (await r.text()).includes('do not match'), 'status ' + r.status);
r = await post('/admin/account/password', cookie, { _csrf: csrf, current_password: PW, new_password: 'short1!', confirm_password: 'short1!' });
ok('password change too short 400', r.status === 400 && (await r.text()).includes('at least 12'), 'status ' + r.status);
r = await post('/admin/account/password', cookie, { _csrf: csrf, current_password: PW, new_password: 'abcdefghijkl', confirm_password: 'abcdefghijkl' });
ok('password change weak single-class 400', r.status === 400 && (await r.text()).includes('Mix character types'), 'status ' + r.status);
r = await post('/admin/account/password', cookie, { _csrf: csrf, current_password: PW, new_password: NEW_PW, confirm_password: NEW_PW });
ok('password change success -> account toast', r.status === 303 && decodeURIComponent(r.headers.get('location') || '').includes('Password changed'), r.headers.get('location'));
const freshCookie = cookieOf(r);
ok('password change reissues current session', freshCookie.includes('kc_session'));
r = await fetch(BASE + '/admin', { headers: { cookie: second.cookie }, redirect: 'manual' });
ok('other session revoked after password change', r.status === 303 && (r.headers.get('location') || '').includes('/admin/login'));
r = await fetch(BASE + '/admin/account', { headers: { cookie: freshCookie } });
ok('reissued session works', r.status === 200);
({ r } = await login(NEW_EMAIL, PW));
ok('old password login fails', r.status === 401, 'status ' + r.status);
({ r, cookie } = await login(NEW_EMAIL, NEW_PW));
ok('new password login works', r.status === 303 && cookie.includes('kc_session'), 'status ' + r.status);

// --- restore original password, then original email ---
({ csrf } = await csrfFor(cookie));
r = await post('/admin/account/password', cookie, { _csrf: csrf, current_password: NEW_PW, new_password: PW, confirm_password: PW });
ok('password restored', r.status === 303, 'status ' + r.status);
cookie = cookieOf(r);
({ csrf } = await csrfFor(cookie));
r = await post('/admin/account/email', cookie, { _csrf: csrf, new_email: EMAIL, confirm_email: EMAIL, current_password: PW });
ok('email restored', r.status === 303, 'status ' + r.status);
({ r } = await login(EMAIL, PW));
ok('original credentials work again', r.status === 303, 'status ' + r.status);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
