// Legal Policies CMS E2E against a running Kindline Worker (v1.4.0).
//   BASE=http://127.0.0.1:8791 ADMIN_PASSWORD=... node test/legal-policies.test.mjs
// Public checks always run; admin checks need ADMIN_PASSWORD (local/preview
// only — the test creates a uniquely-slugged draft policy and leaves it
// unpublished, but do not run it against production).
const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const PW = process.env.ADMIN_PASSWORD || '';
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra); } };
const get = async (p, headers) => { const r = await fetch(BASE + p, { headers }); return { r, t: await r.text() }; };
const fd = obj => { const f = new FormData(); for (const [k, v] of Object.entries(obj)) f.set(k, v); return f; };

const POLICIES = [
  ['terms', 'Terms of Use'], ['privacy', 'Privacy Notice'], ['cookies', 'Cookie Notice'],
  ['donations-policy', 'Donations &amp; Refunds Policy'], ['safeguarding', 'Safeguarding'],
  ['complaints', 'Complaints Policy'], ['accessibility', 'Accessibility Statement'],
  ['data-rights', 'Data Rights'], ['volunteer-code', 'Volunteer Code of Conduct'],
];

// --- Public legal centre + seeded policies ---
const centre = await get('/legal');
ok('GET /legal 200', centre.r.status === 200, 'status ' + centre.r.status);
ok('legal centre lists every policy', POLICIES.every(([slug]) => centre.t.includes(`href="/${slug}"`)));
ok('legal centre canonical', centre.t.includes('rel="canonical" href="https://kindlinecare.org/legal"'));
ok('footer legal links', centre.t.includes('href="/legal"') && centre.t.includes('Legal Centre')
  && centre.t.includes('href="/cookies"') && centre.t.includes('href="/safeguarding"'));

for (const [slug, title] of POLICIES) {
  const { r, t } = await get('/' + slug);
  ok(`GET /${slug} published`, r.status === 200 && t.includes(title), 'status ' + r.status);
  ok(`/${slug} effective 29 Dec 2026`, t.includes('Effective 29 Dec 2026'));
  ok(`/${slug} board-approval caveat`, t.includes('board approval is to be confirmed'));
  ok(`/${slug} no invented registration/DPO`, !/registration (no|number)|TPIN|Data Protection Officer is [A-Z]/.test(t));
  const slash = await get('/' + slug + '/');
  ok(`GET /${slug}/ trailing slash`, slash.r.status === 200);
}
const privacy = await get('/privacy');
ok('privacy cites Zambia DPA No. 3 of 2021 + GDPR', privacy.t.includes('Data Protection Act No. 3 of 2021') && privacy.t.includes('GDPR'));
ok('privacy contacts interpolated', privacy.t.includes('info@kindlinecare.org') && privacy.t.includes('Mtendere') && privacy.t.includes('Chibombo District'));
ok('privacy no auto-subscribe', privacy.t.includes('never auto-subscribed'));
const cookies = await get('/cookies');
ok('cookies actual facts', cookies.t.includes('kc_session') && cookies.t.includes('12 hours')
  && cookies.t.includes('session storage') && cookies.t.includes('service worker')
  && /do not use analytics/i.test(cookies.t));
const donations = await get('/donations-policy');
ok('donations demo + FNB live + refunds', /demo mode/i.test(donations.t) && donations.t.includes('63198221946')
  && donations.t.includes('FIRST NATIONAL BANK') && /refund/i.test(donations.t)
  && donations.t.includes('never subscribes you'));
const safeguarding = await get('/safeguarding');
ok('safeguarding commitment + reporting route', /zero tolerance/i.test(safeguarding.t) && safeguarding.t.includes('+260 958 582 293') && safeguarding.t.includes('Chibombo District'));

const sitemap = await get('/sitemap.xml');
ok('sitemap has /legal + all policies', sitemap.t.includes('/legal</loc>')
  && POLICIES.every(([slug]) => sitemap.t.includes(`kindlinecare.org/${slug}</loc>`)));

// --- Cross-links from forms ---
const home = await get('/');
ok('newsletter form -> privacy/cookies', home.t.includes('href="/privacy"') && home.t.includes('href="/cookies"'));
const contact = await get('/contact');
ok('contact form -> privacy/data-rights/complaints',
  contact.t.includes('href="/data-rights"') && contact.t.includes('href="/complaints"'));
const volunteer = await get('/volunteer');
ok('volunteer -> code + safeguarding + privacy',
  volunteer.t.includes('href="/volunteer-code"') && volunteer.t.includes('href="/safeguarding"'));
const donate = await get('/friends');
ok('friends -> donations policy + privacy', donate.t.includes('href="/donations-policy"') && donate.t.includes('href="/privacy"'));

// --- Admin CMS cycle ---
if (!PW) {
  console.log('SKIP admin checks (set ADMIN_PASSWORD)');
} else {
  let r = await fetch(BASE + '/admin/login', { method: 'POST', body: fd({ email: 'admin@kindlinecare.org', password: PW }), redirect: 'manual' });
  const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
  ok('admin login', r.status === 303 && cookie.includes('kc_session'), 'status ' + r.status);
  const H = { cookie };

  const list = await get('/admin/legal', H);
  ok('admin legal list', list.r.status === 200 && list.t.includes('Legal Policies')
    && POLICIES.every(([, title]) => list.t.includes(title.replace('&amp;', '&amp;'))));
  const csrf = (list.t.match(/name="_csrf" value="([^"]+)"/) || [])[1];
  ok('csrf present on legal list', !!csrf);
  const post = (p, obj, headers = H) => fetch(BASE + p, { method: 'POST', headers, body: fd(obj), redirect: 'manual' });

  // Create a draft policy -> hidden publicly, previewable by admin only.
  const slug = 'test-policy-' + Date.now().toString(36);
  r = await post('/admin/legal/save', {
    _csrf: csrf, id: '', title: 'Test Policy Original', slug,
    summary: 'A test policy.', effective_date: '2026-12-29', status: 'draft',
    body: '## Original heading\n\nOriginal body text for the restore test, with **bold** and a [privacy link](/privacy).',
  });
  const loc = r.headers.get('location') || '';
  const id = (loc.match(/\/admin\/legal\/(\d+)/) || [])[1];
  ok('create draft policy', r.status === 303 && !!id, 'status ' + r.status + ' loc ' + loc);

  const pubDraft = await get('/' + slug);
  ok('draft policy public 404', pubDraft.r.status === 404, 'status ' + pubDraft.r.status);
  const centre2 = await get('/legal');
  ok('draft not in legal centre', !centre2.t.includes(slug));
  const preview = await get(`/admin/legal/${id}/preview`, H);
  ok('admin preview of draft', preview.r.status === 200 && preview.t.includes('Admin preview')
    && preview.t.includes('Original body text') && preview.t.includes('<strong>bold</strong>')
    && preview.t.includes('href="/privacy"'));
  r = await fetch(BASE + `/admin/legal/${id}/preview`, { redirect: 'manual' });
  ok('preview requires login', r.status === 303 && (r.headers.get('location') || '').includes('/admin/login'));

  // CSRF + origin protection on legal writes.
  r = await post('/admin/legal/publish', { id });
  ok('publish without CSRF blocked 403', r.status === 403, 'status ' + r.status);
  r = await post('/admin/legal/publish', { _csrf: csrf, id }, { ...H, origin: 'https://evil.example' });
  ok('publish cross-origin blocked 403', r.status === 403, 'status ' + r.status);

  // Publish -> public page live.
  r = await post('/admin/legal/publish', { _csrf: csrf, id });
  ok('publish policy', r.status === 303, 'status ' + r.status);
  const pubLive = await get('/' + slug);
  ok('published policy public 200', pubLive.r.status === 200 && pubLive.t.includes('Test Policy Original'));

  // Edit with XSS payload + unsafe/safe links -> public page updates, escaped.
  r = await post('/admin/legal/save', {
    _csrf: csrf, id, title: 'Test Policy Edited', slug,
    summary: 'Edited.', effective_date: '2026-12-29', status: 'published',
    body: '## Edited\n\n<script>alert(1)</script> <img src=x onerror=alert(2)>\n\n- one\n- two\n\n[evil](javascript:alert(3)) [ok](https://example.org/page) [mail](mailto:info@kindlinecare.org)',
  });
  ok('edit policy saves', r.status === 303, 'status ' + r.status);
  const pubEdited = await get('/' + slug);
  ok('public page reflects edit', pubEdited.t.includes('Test Policy Edited') && pubEdited.t.includes('<li>one</li>'));
  ok('XSS escaped, no raw script/img', pubEdited.t.includes('&lt;script&gt;alert(1)&lt;/script&gt;')
    && !pubEdited.t.includes('<script>alert') && !pubEdited.t.includes('<img src=x'));
  ok('javascript: link neutralised, https/mailto kept', !pubEdited.t.includes('javascript:')
    && pubEdited.t.includes('href="https://example.org/page"') && pubEdited.t.includes('href="mailto:info@kindlinecare.org"'));

  // Slug validation: reserved + duplicate + malformed.
  r = await post('/admin/legal/save', { _csrf: csrf, id: '', title: 'Hijack Attempt', slug: 'admin', summary: '', effective_date: '2026-12-29', status: 'draft', body: 'Trying to hijack the admin route with this body text.' });
  ok('reserved slug rejected 400', r.status === 400 && (await r.text()).includes('reserved'), 'status ' + r.status);
  r = await post('/admin/legal/save', { _csrf: csrf, id: '', title: 'Duplicate Slug', slug: 'privacy', summary: '', effective_date: '2026-12-29', status: 'draft', body: 'Trying to duplicate the privacy slug with this body.' });
  ok('duplicate slug rejected 409', r.status === 409, 'status ' + r.status);
  r = await post('/admin/legal/save', { _csrf: csrf, id: '', title: 'Bad Slug', slug: 'Bad Slug!', summary: '', effective_date: '2026-12-29', status: 'draft', body: 'Malformed slug body text for validation testing.' });
  ok('malformed slug rejected 400', r.status === 400, 'status ' + r.status);

  // Version history + restore original (v1, draft) as a new version.
  const editPage = await get(`/admin/legal/${id}`, H);
  ok('version history shown', editPage.t.includes('Version history') && editPage.t.includes('>v1<')
    && editPage.t.includes('admin@kindlinecare.org'));
  const versionIds = [...editPage.t.matchAll(/name="version_id" value="(\d+)"/g)].map(m => m[1]);
  ok('multiple versions recorded', versionIds.length >= 3, 'count ' + versionIds.length);
  const v1 = versionIds[versionIds.length - 1]; // history is newest-first
  r = await post('/admin/legal/restore', { _csrf: csrf, id, version_id: v1 });
  ok('restore v1', r.status === 303, 'status ' + r.status);
  const pubRestored = await get('/' + slug);
  ok('restored draft hidden publicly again', pubRestored.r.status === 404, 'status ' + pubRestored.r.status);
  const preview2 = await get(`/admin/legal/${id}/preview`, H);
  ok('restored content is original', preview2.t.includes('Test Policy Original') && preview2.t.includes('Original body text'));

  // Republish restored version, then unpublish for cleanup.
  r = await post('/admin/legal/publish', { _csrf: csrf, id });
  const pubAgain = await get('/' + slug);
  ok('republish restored policy', r.status === 303 && pubAgain.r.status === 200 && pubAgain.t.includes('Original body text'));
  r = await post('/admin/legal/unpublish', { _csrf: csrf, id });
  const pubGone = await get('/' + slug);
  ok('unpublish hides policy', r.status === 303 && pubGone.r.status === 404);

  // Audit log visible on the list page.
  const list2 = await get('/admin/legal', H);
  ok('audit log entries', list2.t.includes('legal.create') && list2.t.includes('legal.publish')
    && list2.t.includes('legal.restore') && list2.t.includes('legal.unpublish'));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
