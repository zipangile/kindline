// Must-change temporary password E2E (v1.4.2): the test admin must already
// exist with must_change_password=1. Verifies login lands on Account Settings,
// the rest of /admin stays locked, and changing the password unlocks it.
// Usage: BASE=http://127.0.0.1:8787 ADMIN_EMAIL=<temp admin> \
//        ADMIN_PASSWORD=<temporary password> node test/must-change-e2e.mjs
// Leaves the admin on a rotated password (printed nowhere); delete or reset
// the test admin afterwards.
const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const EMAIL = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const PW = process.env.ADMIN_PASSWORD || '';
if (!EMAIL || !PW) { console.error('ADMIN_EMAIL and ADMIN_PASSWORD are required'); process.exit(2); }
const NEW_PW = PW + '-Own-42!';
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra); } };
const fd = obj => { const f = new FormData(); for (const [k, v] of Object.entries(obj)) f.set(k, v); return f; };
const cookieOf = r => (r.headers.get('set-cookie') || '').split(';')[0];

let r = await fetch(BASE + '/admin/login', { method: 'POST', body: fd({ email: EMAIL, password: PW }), redirect: 'manual' });
const cookie = cookieOf(r);
ok('temp login redirects to account settings', r.status === 303 && (r.headers.get('location') || '').includes('/admin/account?must_change=1'), r.headers.get('location'));
ok('temp login sets session', cookie.includes('kc_session'));

for (const p of ['/admin', '/admin/users', '/admin/content', '/admin/export']) {
  r = await fetch(BASE + p, { headers: { cookie }, redirect: 'manual' });
  ok('locked GET ' + p, r.status === 303 && (r.headers.get('location') || '').includes('/admin/account?must_change=1'), 'status ' + r.status + ' ' + r.headers.get('location'));
}

r = await fetch(BASE + '/admin/account', { headers: { cookie } });
const page = await r.text();
ok('account settings reachable', r.status === 200, 'status ' + r.status);
ok('must-change banner shown', page.includes('Please choose a new password now'));
const csrf = (page.match(/name="_csrf" value="([^"]+)"/) || [])[1];
ok('csrf present', !!csrf);

// Email change and admin-add stay locked until the password is replaced.
r = await fetch(BASE + '/admin/account/email', { method: 'POST', headers: { cookie }, body: fd({ _csrf: csrf, new_email: 'sneaky@example.org', confirm_email: 'sneaky@example.org', current_password: PW }), redirect: 'manual' });
ok('email change locked', r.status === 303 && (r.headers.get('location') || '').includes('must_change=1'), 'status ' + r.status);
r = await fetch(BASE + '/admin/users/add', { method: 'POST', headers: { cookie }, body: fd({ _csrf: csrf, email: 'sneaky2@example.org', name: 'Sneaky', password: 'Sneaky-Password-42!' }), redirect: 'manual' });
ok('admin add locked', r.status === 303 && (r.headers.get('location') || '').includes('must_change=1'), 'status ' + r.status);

// Wrong current password does not clear the flag.
r = await fetch(BASE + '/admin/account/password', { method: 'POST', headers: { cookie }, body: fd({ _csrf: csrf, current_password: 'wrong-current-password', new_password: NEW_PW, confirm_password: NEW_PW }), redirect: 'manual' });
ok('wrong current password 401', r.status === 401, 'status ' + r.status);
r = await fetch(BASE + '/admin', { headers: { cookie }, redirect: 'manual' });
ok('still locked after failed change', r.status === 303 && (r.headers.get('location') || '').includes('must_change=1'));

// Correct change unlocks everything and the temp password dies.
r = await fetch(BASE + '/admin/account/password', { method: 'POST', headers: { cookie }, body: fd({ _csrf: csrf, current_password: PW, new_password: NEW_PW, confirm_password: NEW_PW }), redirect: 'manual' });
ok('password change success', r.status === 303 && decodeURIComponent(r.headers.get('location') || '').includes('Password changed'), r.headers.get('location'));
const fresh = cookieOf(r);
r = await fetch(BASE + '/admin', { headers: { cookie: fresh } });
ok('dashboard unlocked after change', r.status === 200, 'status ' + r.status);
r = await fetch(BASE + '/admin/account', { headers: { cookie: fresh } });
ok('banner gone after change', !(await r.text()).includes('Please choose a new password now'));
r = await fetch(BASE + '/admin/login', { method: 'POST', body: fd({ email: EMAIL, password: PW }), redirect: 'manual' });
ok('temporary password no longer works', r.status === 401, 'status ' + r.status);
r = await fetch(BASE + '/admin/login', { method: 'POST', body: fd({ email: EMAIL, password: NEW_PW }), redirect: 'manual' });
ok('new password login goes to dashboard', r.status === 303 && (r.headers.get('location') || '') === '/admin', r.headers.get('location'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
