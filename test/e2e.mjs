// E2E against a running Kindline Worker. BASE=http://127.0.0.1:8787 ADMIN_PASSWORD=... node test/e2e.mjs
const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const PW = process.env.ADMIN_PASSWORD || '';
let pass = 0, fail = 0;
const ok = (name, cond, extra='') => { if(cond){pass++;console.log('PASS',name);} else {fail++;console.log('FAIL',name,extra);} };
const get = async p => { const r = await fetch(BASE+p); return {r, t: await r.text()}; };

for (const p of ['/','/about','/programmes','/programmes/wesap','/impact','/partners','/news','/news/welcome','/get-involved','/volunteer','/friends','/contact','/legal','/privacy','/terms','/cookies','/donations-policy','/safeguarding','/complaints','/accessibility','/data-rights','/volunteer-code','/status','/robots.txt','/sitemap.xml','/logo.png','/og-image.jpg','/manifest.webmanifest','/sw.js','/app.js','/icon-192.png']){
  const {r} = await get(p); ok('GET '+p, r.status===200, 'status '+r.status);
}
const home = await get('/');
ok('home tagline', home.t.includes('Restoring') && home.t.includes('Dignity') && home.t.includes('Opportunity'));
ok('home programmes', home.t.includes('WESAP') && home.t.includes('Community Development'));
ok('home no placeholder', !/PLACEHOLDER|example\.org|partnerships@kindlinecare/.test(home.t));
ok('home responsive media', home.t.includes('srcset=') && home.t.includes('image/webp') && home.t.includes('sizes=') && !home.t.includes('width="512" height="512"'));
for (const p of ['/images/child-development-480.webp','/images/volunteers-480.jpg','/images/wesap-768.webp','/logo-mark-128.png','/logo-mark-256.png']){
  const {r} = await get(p); ok('GET '+p, r.status===200, 'status '+r.status);
}
ok('home no plan gate', !/GROWTH|PRO plan|premium feature/i.test(home.t));
const donate = await get('/friends');
ok('friends title/heading', donate.t.includes('<title>Friends |') && donate.t.includes('Become a Friend'));
ok('friends presets', ['K10','K20','K30','K50','K100','K500'].every(x=>donate.t.includes(x)));
ok('friends demo labelled', /demo/i.test(donate.t));
ok('friends FNB block', donate.t.includes('63198221946'));
ok('friends nav/cta rename', home.t.includes('href="/friends">Friends</a>') && home.t.includes('Become a Friend') && !home.t.includes('href="/donate"'));
ok('friends canonical/og', donate.t.includes('rel="canonical" href="https://kindlinecare.org/friends"') && donate.t.includes('og:title" content="Friends |'));
const sitemap = await get('/sitemap.xml');
ok('sitemap friends not donate', sitemap.t.includes('/friends</loc>') && !sitemap.t.includes('/donate</loc>'));
let r = await fetch(BASE+'/donate', { redirect: 'manual' });
ok('donate redirects to friends', r.status===301 && (r.headers.get('location')||'').startsWith('/friends'), 'status '+r.status+' loc '+r.headers.get('location'));
const contact = await get('/contact');
ok('contact service area', contact.t.includes('Chibombo District, Central Province') && contact.t.includes('Mtendere'));
ok('official blue brand, no purple', home.t.includes('--brand:#0072bc') && home.t.includes('--brandd:#005a96') && home.t.includes('theme-color" content="#005a96"') && !/#7e2a5f|#a63d7c|#f5b8d9/i.test(home.t));
ok('pagehead logo watermark CSS applies on desktop (no unclosed media)', home.t.includes('.pagehead .mark{position:absolute;right:4%') && !home.t.includes('@media(max-width:1180px){.socials'));
ok('social icons footer/drawer/contact, none in header nav', !home.t.includes('headSocials') && home.t.includes('drawerSocials') && home.t.includes('aria-label="Kindline Care Foundation on Facebook"') && home.t.includes('facebook.com/YouthCareFoundation') && home.t.includes('linkedin.com/company/kindline-care-foundation') && home.t.includes('tiktok.com/@kindlinecarefoundation'));
ok('social icons contact, empty hidden', contact.t.includes('lightSocials') && contact.t.includes('socIc') && !contact.t.includes('on Instagram') && !contact.t.includes('on YouTube'));
const health = await get('/api/health');
ok('health v1.7.2', health.t.includes('"version":"1.7.2"') && health.t.includes('"db":"ok"'), health.t);
ok('health no-store', (health.r.headers.get('cache-control')||'').includes('no-store'));
const csp = home.r.headers.get('content-security-policy')||'';
ok('security headers', csp.includes("script-src 'self';") && csp.includes("frame-ancestors 'none'") && csp.includes("base-uri 'self'") && csp.includes("form-action 'self'") && csp.includes("object-src 'none'") && csp.includes('img-src') && csp.includes('https:'), csp);
ok('hsts + frame deny + permissions', (home.r.headers.get('strict-transport-security')||'').includes('max-age=') && home.r.headers.get('x-frame-options')==='DENY' && (home.r.headers.get('permissions-policy')||'').includes('camera=()'));
ok('html no-store', (home.r.headers.get('cache-control')||'').includes('no-store'));
ok('external app.js, no inline script', home.t.includes('/app.js?v=1.7.2') && !home.t.includes('<script>') && home.t.includes('manifest.webmanifest') && home.t.includes('name="app-version" content="1.7.2"'));
ok('honeypot present', home.t.includes('name="website"') && donate.t.includes('name="website"') && contact.t.includes('name="website"'));
const manifest = await get('/manifest.webmanifest');
ok('manifest valid', (manifest.r.headers.get('content-type')||'').includes('manifest') && manifest.t.includes('Kindline') && manifest.t.includes('512x512'));
const sw = await get('/sw.js');
ok('service worker', sw.t.includes('kindline-v1.7.2') && (sw.r.headers.get('cache-control')||'').includes('no-cache'));
const appjs = await get('/app.js?v=1.7.2');
ok('versioned asset immutable', (appjs.r.headers.get('cache-control')||'').includes('immutable'));
const logo = await get('/logo-mark.png');
ok('static asset cache', (logo.r.headers.get('cache-control')||'').includes('max-age=86400') && (logo.r.headers.get('cache-control')||'').includes('stale-while-revalidate=604800'));
const status = await get('/status');
ok('status page', status.r.status===200 && status.t.includes('1.7.2') && status.t.includes('Database'));
const news = await get('/news');
ok('readable news date', /\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}/.test(news.t));

for (const p of ['/about/','/programmes/','/programmes/wesap/','/impact/','/partners/','/news/','/news/welcome/','/get-involved/','/volunteer/','/friends/','/contact/','/legal/','/privacy/','/terms/','/cookies/','/admin/login/']){
  const {r} = await get(p); ok('GET slash '+p, r.status===200, 'status '+r.status);
}
ok('home ux shell', home.t.includes('logo-mark-128.png') && home.t.includes('Skip to content') && home.t.includes('menuBtn') && home.t.includes('pathways'));
ok('home no duplicate lockup', !home.t.includes('FOUNDATION · ZAMBIA'));
const about = await get('/about');
ok('about aria-current', about.t.includes('aria-current="page"'));

// forms
const fd = obj => { const f=new FormData(); for(const [k,v] of Object.entries(obj)) f.set(k,v); return f; };
r = await fetch(BASE+'/contact',{method:'POST',body:fd({name:'Test User',email:'test@example.com',subject:'Hello',message:'E2E contact'})});
ok('contact form', r.status===200 && (await r.text()).includes('message received'));
r = await fetch(BASE+'/volunteer',{method:'POST',body:fd({name:'Vol Test',email:'vol@example.com',phone:'+260900000000',location:'Lusaka',skills:'teaching',availability:'weekends',message:'I want to help'})});
ok('volunteer form', r.status===200);
r = await fetch(BASE+'/subscribe',{method:'POST',body:fd({email:'sub@example.com'})});
ok('subscribe', r.status===200);
const idem = 'e2e-'+Date.now();
r = await fetch(BASE+'/friends',{method:'POST',body:fd({amount:'50',currency:'ZMW',name:'Donor Test',email:'donor@example.com',phone:'+260900000001',idempotency:idem})});
const dt = await r.text();
ok('friends demo', r.status===200 && dt.includes('DEMO') && dt.includes('KC-'), dt.slice(0,200));
r = await fetch(BASE+'/friends',{method:'POST',body:fd({amount:'50',currency:'ZMW',name:'Donor Test',email:'donor@example.com',idempotency:idem})});
ok('friends idempotent', r.status===200 && (await r.text()).includes('KC-'));
r = await fetch(BASE+'/friends',{method:'POST',body:fd({amount:'999',currency:'ZMW',name:'Donor Test',email:'donor@example.com',idempotency:idem})});
ok('friends duplicate different amount 409', r.status===409, 'status '+r.status);
r = await fetch(BASE+'/friends',{method:'POST',body:fd({amount:'2000000',currency:'ZMW',name:'Donor Test',email:'donor@example.com',idempotency:idem+'-cap'})});
ok('friends cap 400', r.status===400, 'status '+r.status);
r = await fetch(BASE+'/friends',{method:'POST',body:fd({amount:'50',currency:'XXX',name:'Donor Test',email:'donor@example.com',idempotency:idem+'-cur'})});
ok('friends currency whitelist 400', r.status===400, 'status '+r.status);
r = await fetch(BASE+'/friends',{method:'POST',body:fd({amount:'50',currency:'ZMW',name:'Bot',email:'bot@example.com',website:'http://spam.example',idempotency:idem+'-bot'})});
ok('friends honeypot pretends success', r.status===200 && (await r.text()).includes('Thank you'));
r = await fetch(BASE+'/contact',{method:'POST',body:fd({name:'Bot',email:'bot@example.com',message:'spam',website:'filled'})});
ok('contact honeypot pretends success', r.status===200 && (await r.text()).includes('message received'));
r = await fetch(BASE+'/contact',{method:'POST',headers:{origin:'https://evil.example'},body:fd({name:'Eve',email:'eve@example.com',message:'hi'})});
ok('cross-site origin blocked 403', r.status===403, 'status '+r.status);
r = await fetch(BASE+'/webhooks/lenco',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({reference:'KC-FAKE',status:'successful'})});
ok('webhook forged rejected', [401,501].includes(r.status), 'status '+r.status);
r = await fetch(BASE+'/friends',{method:'POST',body:fd({amount:'50',currency:'ZMW',name:'Tamper',email:'tamper@example.com',gateway:'flutterwave',idempotency:idem+'-gw'})});
ok('friends tampered gateway rejected demo', r.status===400, 'status '+r.status);
r = await fetch(BASE+'/webhooks/flutterwave',{method:'POST',headers:{'content-type':'application/json','verif-hash':'wrong'},body:JSON.stringify({event:'charge.completed',data:{id:1,tx_ref:'KC-FAKE',status:'successful'}})});
ok('flutterwave webhook forged rejected', [401,501].includes(r.status), 'status '+r.status);
r = await fetch(BASE+'/webhooks/dpo',{method:'POST',headers:{'content-type':'application/xml'},body:'<API3G><TransToken>FAKE</TransToken><CompanyRef>KC-FAKE</CompanyRef></API3G>'});
ok('dpo webhook unconfigured rejected', [401,501].includes(r.status), 'status '+r.status);
r = await fetch(BASE+'/friends/return?gateway=flutterwave&tx_ref=KC-NOPE&transaction_id=1');
ok('friends return unknown ref 404', r.status===404, 'status '+r.status);

// admin
r = await fetch(BASE+'/admin',{redirect:'manual'});
ok('admin requires login', r.status===303);
if (PW){
  r = await fetch(BASE+'/admin/login',{method:'POST',body:fd({email:'admin@kindlinecare.org',password:PW}),redirect:'manual'});
  const cookie = (r.headers.get('set-cookie')||'').split(';')[0];
  ok('admin login', r.status===303 && cookie.includes('kc_session'), 'status '+r.status);
  const H = {cookie};
  for (const p of ['/admin','/admin/content','/admin/legal','/admin/programmes','/admin/news','/admin/partners','/admin/impact','/admin/images','/admin/submissions','/admin/donations','/admin/payments','/admin/subscribers','/admin/users','/admin/account']){
    const rr = await fetch(BASE+p,{headers:H}); ok('admin GET '+p, rr.status===200, 'status '+rr.status);
  }
  const dash = await (await fetch(BASE+'/admin/images',{headers:H})).text();
  const csrf = (dash.match(/name="_csrf" value="([^"]+)"/)||[])[1];
  ok('csrf present', !!csrf);
  // upload a 1x1 png to hero slot, verify served, then remove
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=','base64');
  const up = new FormData(); up.set('_csrf',csrf); up.set('slot','hero');
  up.set('photo', new Blob([png],{type:'image/png'}), 'test.png');
  r = await fetch(BASE+'/admin/images/save',{method:'POST',headers:H,body:up,redirect:'manual'});
  ok('image upload', r.status===303, 'status '+r.status);
  const home2 = await get('/');
  const m = home2.t.match(/\/uploads\/site\/[^\"]+\.png/);
  ok('uploaded image on home', !!m);
  if (m){ const ir = await fetch(BASE+m[0]); ok('uploaded image served', ir.status===200); }
  const rm = new FormData(); rm.set('_csrf',csrf); rm.set('slot','hero'); rm.set('remove','1');
  r = await fetch(BASE+'/admin/images/save',{method:'POST',headers:H,body:rm,redirect:'manual'});
  ok('image remove-photo', r.status===303);
  // fake image rejected
  const bad = new FormData(); bad.set('_csrf',csrf); bad.set('slot','hero');
  bad.set('photo', new Blob(['not an image'],{type:'image/png'}), 'fake.png');
  r = await fetch(BASE+'/admin/images/save',{method:'POST',headers:H,body:bad});
  ok('fake image rejected', r.status===400, 'status '+r.status);
  // content save roundtrip
  const cf = new FormData(); cf.set('_csrf',csrf);
  const contentPage = await (await fetch(BASE+'/admin/content',{headers:H})).text();
  ok('content page fields', contentPage.includes('contact_email') && contentPage.includes('service_area'));
  const badUser = new FormData(); badUser.set('_csrf',csrf); badUser.set('email','not-an-email'); badUser.set('name','Bad'); badUser.set('password','short');
  r = await fetch(BASE+'/admin/users/add',{method:'POST',headers:H,body:badUser,redirect:'manual'});
  ok('users/add validates email+password', r.status===303 && decodeURIComponent(r.headers.get('location')||'').includes('not added'), r.headers.get('location'));
  if (/127\.0\.0\.1|localhost/.test(BASE)){
    // Session revocation: second session dies when the password changes.
    r = await fetch(BASE+'/admin/login',{method:'POST',body:fd({email:'admin@kindlinecare.org',password:PW}),redirect:'manual'});
    const cookie2 = (r.headers.get('set-cookie')||'').split(';')[0];
    const usersPage = await (await fetch(BASE+'/admin/users',{headers:H})).text();
    const csrf2 = (usersPage.match(/name="_csrf" value="([^"]+)"/)||[])[1];
    const pwForm = new FormData(); pwForm.set('_csrf',csrf2); pwForm.set('current',PW); pwForm.set('password',PW+'-rotated-1');
    r = await fetch(BASE+'/admin/users/password',{method:'POST',headers:H,body:pwForm,redirect:'manual'});
    const cookie3 = (r.headers.get('set-cookie')||'').split(';')[0];
    ok('password change reissues session', r.status===303 && cookie3.includes('kc_session'));
    const stale = await fetch(BASE+'/admin',{headers:{cookie:cookie2},redirect:'manual'});
    ok('old session revoked after password change', stale.status===303 && (stale.headers.get('location')||'').includes('/admin/login'));
    const fresh = await fetch(BASE+'/admin',{headers:{cookie:cookie3}});
    ok('new session works', fresh.status===200);
    // restore original password for repeat local runs
    const usersPage2 = await (await fetch(BASE+'/admin/users',{headers:{cookie:cookie3}})).text();
    const csrf3 = (usersPage2.match(/name="_csrf" value="([^"]+)"/)||[])[1];
    const back = new FormData(); back.set('_csrf',csrf3); back.set('current',PW+'-rotated-1'); back.set('password',PW);
    r = await fetch(BASE+'/admin/users/password',{method:'POST',headers:{cookie:cookie3},body:back,redirect:'manual'});
    ok('password restored', r.status===303);
  }
  const exp = await fetch(BASE+'/admin/export',{headers:H});
  ok('export json', exp.status===200 && (await exp.text()).includes('programmes'));
}
if (PW){
  let saw429 = false, retryAfter = '';
  for (let i=0;i<12 && !saw429;i++){
    const rr = await fetch(BASE+'/admin/login',{method:'POST',body:fd({email:'admin@kindlinecare.org',password:'wrong-password-'+i}),redirect:'manual'});
    if (rr.status===429){ saw429 = true; retryAfter = rr.headers.get('retry-after')||''; }
  }
  ok('login rate limit 429 + Retry-After', saw429 && Number(retryAfter)>0, 'retry-after '+retryAfter);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail?1:0);
