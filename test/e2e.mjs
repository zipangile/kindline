// E2E against a running Kindline Worker. BASE=http://127.0.0.1:8787 ADMIN_PASSWORD=... node test/e2e.mjs
const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const PW = process.env.ADMIN_PASSWORD || '';
let pass = 0, fail = 0;
const ok = (name, cond, extra='') => { if(cond){pass++;console.log('PASS',name);} else {fail++;console.log('FAIL',name,extra);} };
const get = async p => { const r = await fetch(BASE+p); return {r, t: await r.text()}; };

for (const p of ['/','/about','/programmes','/programmes/wesap','/impact','/partners','/news','/news/welcome','/get-involved','/volunteer','/donate','/contact','/privacy','/terms','/robots.txt','/sitemap.xml','/logo.png','/og-image.jpg']){
  const {r} = await get(p); ok('GET '+p, r.status===200, 'status '+r.status);
}
const home = await get('/');
ok('home tagline', home.t.includes('Restoring') && home.t.includes('Dignity') && home.t.includes('Opportunity'));
ok('home programmes', home.t.includes('WESAP') && home.t.includes('Community Development'));
ok('home no placeholder', !/PLACEHOLDER|example\.org|partnerships@kindlinecare/.test(home.t));
ok('home no plan gate', !/GROWTH|PRO plan|premium feature/i.test(home.t));
const donate = await get('/donate');
ok('donate presets', ['K10','K20','K30','K50','K100','K500'].every(x=>donate.t.includes(x)));
ok('donate demo labelled', /demo/i.test(donate.t));
ok('donate FNB block', donate.t.includes('63198221946'));
const contact = await get('/contact');
ok('contact service area', contact.t.includes('Chibombo District, Central Province') && contact.t.includes('Mtendere'));
const health = await get('/api/health');
ok('health v1.1.0', health.t.includes('"version":"1.1.0"'), health.t);

for (const p of ['/about/','/programmes/','/programmes/wesap/','/impact/','/partners/','/news/','/news/welcome/','/get-involved/','/volunteer/','/donate/','/contact/','/privacy/','/terms/','/admin/login/']){
  const {r} = await get(p); ok('GET slash '+p, r.status===200, 'status '+r.status);
}
ok('home ux shell', home.t.includes('logo-mark.png') && home.t.includes('Skip to content') && home.t.includes('menuBtn') && home.t.includes('pathways'));
ok('home no duplicate lockup', !home.t.includes('FOUNDATION · ZAMBIA'));
const about = await get('/about');
ok('about aria-current', about.t.includes('aria-current="page"'));

// forms
const fd = obj => { const f=new FormData(); for(const [k,v] of Object.entries(obj)) f.set(k,v); return f; };
let r = await fetch(BASE+'/contact',{method:'POST',body:fd({name:'Test User',email:'test@example.com',subject:'Hello',message:'E2E contact'})});
ok('contact form', r.status===200 && (await r.text()).includes('message received'));
r = await fetch(BASE+'/volunteer',{method:'POST',body:fd({name:'Vol Test',email:'vol@example.com',phone:'+260900000000',location:'Lusaka',skills:'teaching',availability:'weekends',message:'I want to help'})});
ok('volunteer form', r.status===200);
r = await fetch(BASE+'/subscribe',{method:'POST',body:fd({email:'sub@example.com'})});
ok('subscribe', r.status===200);
const idem = 'e2e-'+Date.now();
r = await fetch(BASE+'/donate',{method:'POST',body:fd({amount:'50',currency:'ZMW',name:'Donor Test',email:'donor@example.com',phone:'+260900000001',idempotency:idem})});
const dt = await r.text();
ok('donate demo', r.status===200 && dt.includes('DEMO') && dt.includes('KC-'), dt.slice(0,200));
r = await fetch(BASE+'/donate',{method:'POST',body:fd({amount:'50',currency:'ZMW',name:'Donor Test',email:'donor@example.com',idempotency:idem})});
ok('donate idempotent', r.status===200 && (await r.text()).includes('KC-'));
r = await fetch(BASE+'/webhooks/lenco',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({reference:'KC-FAKE',status:'successful'})});
ok('webhook forged rejected', [401,501].includes(r.status), 'status '+r.status);

// admin
r = await fetch(BASE+'/admin',{redirect:'manual'});
ok('admin requires login', r.status===303);
if (PW){
  r = await fetch(BASE+'/admin/login',{method:'POST',body:fd({email:'admin@kindlinecare.org',password:PW}),redirect:'manual'});
  const cookie = (r.headers.get('set-cookie')||'').split(';')[0];
  ok('admin login', r.status===303 && cookie.includes('kc_session'), 'status '+r.status);
  const H = {cookie};
  for (const p of ['/admin','/admin/content','/admin/programmes','/admin/news','/admin/partners','/admin/impact','/admin/images','/admin/submissions','/admin/donations','/admin/subscribers','/admin/users']){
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
  const exp = await fetch(BASE+'/admin/export',{headers:H});
  ok('export json', exp.status===200 && (await exp.text()).includes('programmes'));
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail?1:0);
