// Kindline Care Foundation — Cloudflare Worker (D1 + R2 + Static Assets)
// v1.3.0 admin account self-service (email + password) 29 Dec 2026; v1.2.0 platform standards, v1.1.0 UX, v1.0.0 rebuild. No plan gates: every feature unlocked.
import { scryptSync, randomBytes, createHmac, createHash, timingSafeEqual } from 'node:crypto';

const VERSION = '1.3.0';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const slugify = s => String(s||'').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80) || 'item';
const now = () => new Date().toISOString();
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fmtDate = v => { const raw=String(v||''); const d = new Date(raw.length<=10 ? raw+'T00:00:00Z' : raw.replace(' ','T') + (raw.includes('T')||raw.endsWith('Z')?'':'Z')); return isNaN(d) ? esc(String(v||'').slice(0,10)) : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const safeEqual = (a,b) => { const x=Buffer.from(String(a)), y=Buffer.from(String(b)); return x.length===y.length && timingSafeEqual(x,y); };
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
// Per-isolate IP rate limits (best-effort; resets when the isolate recycles).
const rateBuckets = new Map();
function rateLimit(req, bucket, limit, windowMs){
  const ip = req.headers.get('cf-connecting-ip') || (req.headers.get('x-forwarded-for')||'').split(',')[0].trim() || 'unknown';
  const key = bucket+':'+ip, t = Date.now();
  let hits = (rateBuckets.get(key)||[]).filter(x => t-x < windowMs);
  if (hits.length >= limit){ rateBuckets.set(key,hits); return Math.max(1, Math.ceil((windowMs-(t-hits[0]))/1000)); }
  hits.push(t); rateBuckets.set(key,hits);
  if (rateBuckets.size > 5000) for (const [k,v] of rateBuckets) if (!v.length || t-v[v.length-1] >= windowMs) rateBuckets.delete(k);
  return 0;
}
function originOk(req){
  const origin = req.headers.get('origin');
  if (!origin) return true; // non-browser clients send no Origin
  try { return new URL(origin).host === new URL(req.url).host; } catch { return false; }
}
const honeypot = `<div class="hp" aria-hidden="true"><label>Website (leave blank)<input name="website" tabindex="-1" autocomplete="off"></label></div>`;
const successTick = `<div class="successTick" aria-hidden="true"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l7.5 7.5L37 19"/></svg></div>`;
function statValue(st){
  const m = String(st.value).trim().match(/^(\D*?)([\d,]+(?:\.\d+)?)(\D*)$/);
  if (!m) return esc(st.value);
  const num = m[2].replace(/,/g,''), dec = (num.split('.')[1]||'').length;
  return `<span data-count="${num}" data-count-prefix="${esc(m[1])}" data-count-suffix="${esc(m[3])}" data-count-decimals="${dec}">${esc(st.value)}</span>`;
}

const SEED_SETTINGS = {
  site_name:'Kindline Care Foundation',
  tagline:'Restoring Dignity. Creating Opportunity.',
  hero_sub:'Transforming children, widows, and communities in Zambia through education, skills, and sustainable support.',
  vision:'A society where orphans, vulnerable children, and widows live with dignity, safety, and opportunity.',
  mission:'To improve the lives of orphans, vulnerable children, and widows by promoting education, skills development, healthcare, and psychosocial support, while empowering communities to break the cycle of poverty.',
  about_body:'Kindline Care Foundation is a non-profit foundation established to work for positive change in the lives of underprivileged persons, particularly orphans, vulnerable children, and widows.\n\nThe foundation focuses on community-based interventions that restore dignity, create opportunity, and promote sustainable development. We believe in going beyond immediate relief to build long-term resilience and self-reliance.\n\nKindline Care Foundation was born out of a deep concern for the increasing number of vulnerable individuals in our communities who lack basic support systems. We recognised that while charity provides immediate relief, true restoration comes from empowerment and sustainable community integration.',
  contact_email:'info@kindlinecare.org',
  contact_phone:'+260 958 582 293',
  contact_phone2:'+260 762 595 634',
  contact_address:'Mtendere, Lusaka, Zambia',
  service_area:'Chibombo District, Central Province',
  facebook:'https://www.facebook.com/YouthCareFoundation/',
  linkedin:'https://www.linkedin.com/company/kindline-care-foundation/',
  tiktok:'https://www.tiktok.com/@kindlinecarefoundation',
  donate_note:'Every amount helps. Online giving is currently in demo mode while the foundation completes its payment setup — no money moves through this form yet. Bank transfer details below are live.',
  bank_name:'FIRST NATIONAL BANK (FNB)', bank_account_name:'KINDLINE CARE FOUNDATION',
  bank_account_no:'63198221946', bank_branch:'CAIRO ROAD 260050', bank_swift:'FIRNZMLX',
  footer_note:'Restoring dignity and creating opportunity for orphans, vulnerable children, and widows. My care. Your care. Our care.',
};
const SEED_PROGRAMMES = [
  ['wesap','WESAP — Widows Economic Skills Advancement Programme','Economic Empowerment','A structured programme designed to equip widows with practical, market-driven skills that enable them to generate income, become economically self-sufficient, and support themselves and their families.','WESAP is a structured programme designed to equip widows with practical and market-driven skills that enable them to generate income, become self-sufficient economically and support themselves and their families.\n\nThrough skills training, encouragement and practical support, widows rebuild their lives with dignity, hope and independence.','/images/wesap.jpg','heart',1],
  ['child-support-development','Child Support & Development Programme','Education & Wellbeing','Education support, literacy development, and wellbeing for orphans and vulnerable children, enabling them to become confident and responsible members of their communities.','We are dedicated to ensuring that every child has the chance to succeed. Our comprehensive programme offers education support, literacy development, and wellbeing for orphans and vulnerable children, enabling them to become confident and responsible members of their communities.','/images/child-development.jpg','book',2],
  ['community-development','Community Development','Empowering communities to lead','Partnering with communities to build capacity and implement projects for sustainable change — water and sanitation, community health outreach, and infrastructure improvement.','True change happens when communities are empowered to take ownership of the change process. We partner with communities to build capacity and implement projects for sustainable change. This includes water and sanitation projects, community health outreach, and infrastructure improvement to create a safe environment for the community.','/images/volunteers.jpg','users',3],
];
const IMAGE_SLOTS = [
  ['hero','Homepage hero','/images/child-development.jpg'],
  ['about','About photo','/images/volunteers.jpg'],
  ['wesap','WESAP photo','/images/wesap.jpg'],
  ['community','Community photo','/images/volunteers.jpg'],
  ['logo','Logo','/logo.png'],
];
const VALUES = [
  ['Integrity','Upholding honesty, accountability, and transparency in all we do.'],
  ['Compassion','Serving others with empathy, love, and kindness.'],
  ['Respect','Preserving the dignity and rights of every individual.'],
  ['Community','Promoting unity, collaboration, and shared responsibility.'],
  ['Service','Transforming care into meaningful action that impacts lives.'],
];

let seedPromise = null;
function ensureSeed(env){
  if (!seedPromise) seedPromise = doSeed(env).catch(e => { seedPromise = null; throw e; });
  return seedPromise;
}
async function doSeed(env){
  const c = await env.DB.prepare('SELECT COUNT(*) n FROM settings').first();
  if (!c || c.n === 0){
    const stmts = Object.entries(SEED_SETTINGS).map(([k,v]) => env.DB.prepare('INSERT OR IGNORE INTO settings(k,v) VALUES(?,?)').bind(k,v));
    for (const p of SEED_PROGRAMMES) stmts.push(env.DB.prepare('INSERT OR IGNORE INTO programmes(slug,title,subtitle,summary,body,image,icon,sort) VALUES(?,?,?,?,?,?,?,?)').bind(...p));
    for (let i=1;i<=6;i++) stmts.push(env.DB.prepare('INSERT OR IGNORE INTO partners(slot,sort) VALUES(?,?)').bind(i,i));
    stmts.push(env.DB.prepare("INSERT OR IGNORE INTO news(slug,title,excerpt,body,category,image) VALUES('welcome','Welcome to the new Kindline Care Foundation website','Our refreshed website is live — same foundation, clearer story, easier ways to get involved.','Welcome to the refreshed Kindline Care Foundation website.\n\nHere you can learn about our programmes for orphans, vulnerable children and widows, see how to volunteer or partner with us, and support the work in Mtendere, Lusaka and Chibombo District, Central Province.\n\nMy care. Your care. Our care.','Announcement','/images/volunteers.jpg')"));
    await env.DB.batch(stmts);
  }
  const a = await env.DB.prepare('SELECT COUNT(*) n FROM admins').first();
  if ((!a || a.n === 0) && env.ADMIN_PASSWORD){
    await env.DB.prepare('INSERT OR IGNORE INTO admins(email,name,password_hash,role) VALUES(?,?,?,?)')
      .bind(env.ADMIN_EMAIL || 'admin@kindlinecare.org','Administrator',hashPassword(env.ADMIN_PASSWORD),'admin').run();
  }
}
function hashPassword(pw){
  const salt = randomBytes(16);
  const hash = scryptSync(String(pw), salt, 64, {N:16384,r:8,p:1});
  return `scrypt$16384$${salt.toString('base64')}$${hash.toString('base64')}`;
}
function verifyPassword(pw, stored){
  try{
    const [,n,saltB,hashB] = String(stored).split('$');
    const hash = scryptSync(String(pw), Buffer.from(saltB,'base64'), 64, {N:Number(n)||16384,r:8,p:1});
    const exp = Buffer.from(hashB,'base64');
    return hash.length === exp.length && timingSafeEqual(hash, exp);
  }catch{ return false; }
}
const DUMMY_HASH = 'scrypt$16384$v9jPQO7qbyLJCT9//MmFtw==$8GV3NefEPvTAujKiPRO4S5yQaPK5trKRAGviZEgcgJofoGurXeGV+CYDTDqR2//x0DoJqQQrKHHkN4QKuloT2A=='; // verified against when the admin email does not exist (login timing)
function sign(env, data){ return createHmac('sha256', env.SESSION_SECRET || 'dev').update(data).digest('base64url'); }
const pvOf = passwordHash => createHash('sha256').update(String(passwordHash||'')).digest('hex').slice(0,16);
function makeSession(env, email, passwordHash){
  // pv binds the session to the current password hash: changing the password
  // (or deleting the admin) revokes every other session. v1.2.0 sessions
  // issued before this change have no pv and are invalidated once.
  const payload = Buffer.from(JSON.stringify({email, pv: pvOf(passwordHash), exp: Date.now()+1000*60*60*12})).toString('base64url');
  return `${payload}.${sign(env,payload)}`;
}
function readSession(env, req){
  const cookie = req.headers.get('cookie') || '';
  const m = cookie.match(/kc_session=([^;]+)/); if(!m) return null;
  const [payload, sig] = decodeURIComponent(m[1]).split('.');
  if(!payload || !sig || !safeEqual(sign(env,payload), sig)) return null;
  try{ const s = JSON.parse(Buffer.from(payload,'base64url').toString()); return s.exp > Date.now() ? s : null; }catch{ return null; }
}
const csrfFor = (env, session) => session ? sign(env,'csrf:'+session.email+':'+(session.pv||'')).slice(0,32) : '';
// New-password policy (v1.3.0): 12+ chars with some variety; a long passphrase
// (16+) may stay single-case. Returns an error string or '' when acceptable.
function passwordProblem(pw, email){
  const p = String(pw||'');
  if (p.length < 12) return 'Use at least 12 characters.';
  if (/^(.)\1+$/.test(p)) return 'That password is too repetitive — mix different characters or words.';
  const local = String(email||'').split('@')[0].toLowerCase();
  if (local.length >= 3 && p.toLowerCase().includes(local)) return 'Do not include your email name in your password.';
  const classes = [/[a-z]/,/[A-Z]/,/[0-9]/,/[^A-Za-z0-9]/].filter(rx => rx.test(p)).length;
  if (classes < 2 && p.length < 16) return 'Mix character types (for example letters with numbers or symbols), or use a passphrase of 16+ characters.';
  return '';
}
async function logAudit(env, actor, action, detail){
  try{ await env.DB.prepare('INSERT INTO audit(actor,action,detail) VALUES(?,?,?)').bind(actor,action,detail).run(); }
  catch(e){ console.error('audit log failed', action, e && e.message || e); }
}
let settingsCache = null;
async function settings(env){
  if (settingsCache && Date.now()-settingsCache.at < 30000) return settingsCache.value;
  const rows = await env.DB.prepare('SELECT k,v FROM settings').all();
  const s = {...SEED_SETTINGS};
  for (const r of rows.results || []) if (r.v !== '') s[r.k] = r.v;
  settingsCache = {at: Date.now(), value: s};
  return s;
}
async function imageFor(env, slot){
  const row = await env.DB.prepare('SELECT url FROM images WHERE slot=?').bind(slot).first();
  if (row && row.url) return row.url;
  const def = IMAGE_SLOTS.find(i => i[0] === slot);
  return def ? def[2] : '';
}
const ICONS = {
  heart:'<path d="M12 21s-7.5-4.9-10-9.3C.4 8.6 2.3 5 5.7 5c2 0 3.4 1.1 4.3 2.4h4C15 6.1 16.4 5 18.3 5c3.4 0 5.3 3.6 3.7 6.7C19.5 16.1 12 21 12 21z" transform="scale(.92) translate(1,0)"/>',
  book:'<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5v13zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.4 3.4-5 6.5-5s5.7 1.6 6.5 5M16 5.2a3.5 3.5 0 0 1 0 6.1M18.5 15.3c1.6.7 2.6 2.2 3 4.7"/>',
  shield:'<path d="M12 3l7 3v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V6l7-3z"/>',
  hand:'<path d="M7 11.5V6a1.5 1.5 0 0 1 3 0V5a1.5 1.5 0 0 1 3 0v1a1.5 1.5 0 0 1 3 0v6c0 5-3 9-8 9S3 16.5 3.6 13l.9-4.6A1.6 1.6 0 0 1 7 9.2v2.3z"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  phone:'<path d="M5 4h4l2 5-2.5 1.5a12 12 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  pin:'<path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
  arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',
  check:'<path d="m4 12.5 5 5L20 6.5"/>',
  spark:'<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/>',
  grid:'<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
  file:'<path d="M6 2.5h8L19 7.5v14H6z"/><path d="M14 2.5v5h5M9 13h6M9 17h6"/>',
  img:'<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m4 18 5.5-5.5 3 3L17 11l3 3.5"/>',
  inbox:'<path d="M3 13.5 5.5 4h13L21 13.5V20H3z"/><path d="M3 13.5h6l1.2 2h3.6l1.2-2h6"/>',
  money:'<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="3"/>',
  lock:'<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
  x:'<path d="M6 6l12 12M18 6L6 18"/>',
};
const icon = (name, cls='ic') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]||ICONS.heart}</svg>`;

const CSS = `
:root{--mag:#a63d7c;--plum:#7e2a5f;--org:#f7941d;--orgd:#a85a00;--grn:#00a651;--grnd:#00703a;--blu:#0072bc;--blud:#005a96;--ink:#1c2733;--mut:#52616f;--bg:#fbf6ee;--paper:#fffdf9;--card:#fff;--line:#eadfce;--serif:Georgia,'Iowan Old Style','Times New Roman',serif;--sans:ui-sans-system,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;--shadow:0 18px 44px rgba(28,39,51,.10);--r:20px}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;font-family:var(--sans);color:var(--ink);background:var(--bg);line-height:1.65;font-size:16.5px;-webkit-font-smoothing:antialiased}
::selection{background:#f6d9e8}
a{color:var(--blud);text-decoration:none}a:hover{text-decoration:underline;text-underline-offset:3px}
:focus-visible{outline:3px solid var(--org);outline-offset:2px;border-radius:6px}
.skip{position:absolute;left:-9999px;top:0;background:var(--ink);color:#fff;padding:10px 18px;z-index:200;border-radius:0 0 12px 0;font-weight:700}
.skip:focus{left:0;color:#fff}
.wrap{max-width:1200px;margin:0 auto;padding:0 24px}
.rainbow{height:5px;background:linear-gradient(90deg,var(--mag) 0 25%,var(--org) 25% 50%,var(--grn) 50% 75%,var(--blu) 75% 100%)}
header.site{position:sticky;top:0;z-index:100;background:rgba(251,246,238,.88);backdrop-filter:blur(14px) saturate(1.4);border-bottom:1px solid rgba(234,223,206,.9)}
.nav{display:flex;align-items:center;gap:14px;padding:12px 0}
.brand{display:flex;align-items:center;gap:12px;color:var(--ink);flex:none}
.brand:hover{text-decoration:none}
.brand img{height:50px;width:50px;object-fit:contain}
.brand .wm{font-family:var(--serif);font-size:24px;line-height:1;color:var(--plum);letter-spacing:.01em}
.brand .wm b{font-weight:400}
.brand small{display:block;font-family:var(--sans);font-weight:800;color:var(--grnd);font-size:10.5px;letter-spacing:.34em;margin-top:4px}
nav.main{margin-left:auto;display:flex;gap:2px;align-items:center}
nav.main a{color:var(--ink);font-weight:600;padding:9px 12px;border-radius:999px;font-size:15px;position:relative}
nav.main a:hover{background:#f7ead9;text-decoration:none}
nav.main a[aria-current="page"]{color:var(--plum);background:#f9e8f1}
nav.main a[aria-current="page"]::after{content:"";position:absolute;left:14px;right:14px;bottom:4px;height:3px;border-radius:3px;background:linear-gradient(90deg,var(--mag),var(--org))}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:9px;background:linear-gradient(135deg,var(--mag),var(--plum));color:#fff!important;font-weight:700;padding:14px 28px;border-radius:999px;border:0;cursor:pointer;font-size:16px;font-family:inherit;box-shadow:0 12px 26px rgba(126,42,95,.28);transition:transform .18s ease,box-shadow .18s ease}
.btn:hover{text-decoration:none;transform:translateY(-2px);box-shadow:0 16px 32px rgba(126,42,95,.34)}
.btn:active{transform:translateY(0)}
.btn .ic{transition:transform .18s ease}.btn:hover .ic{transform:translateX(3px)}
.btn.alt{background:transparent;color:var(--plum)!important;box-shadow:inset 0 0 0 2px var(--mag)}
.btn.alt:hover{background:#f9e8f1}
.btn.blue{background:linear-gradient(135deg,var(--blu),var(--blud));box-shadow:0 12px 26px rgba(0,90,150,.26)}
.btn.white{background:#fff;color:var(--plum)!important;box-shadow:0 12px 26px rgba(0,0,0,.18)}
.btn.donate{margin-left:10px;padding:12px 24px;flex:none}
.menuBtn{display:none;margin-left:auto;background:#fff;border:1.5px solid var(--line);border-radius:12px;width:48px;height:48px;cursor:pointer;align-items:center;justify-content:center;color:var(--ink)}
.menuBtn svg{width:24px;height:24px}
.drawer{display:none}
.hero{position:relative;overflow:hidden;background:radial-gradient(720px 460px at 88% -10%,#fbe3c8 0,transparent 60%),radial-gradient(640px 520px at -12% 110%,#f6dcec 0,transparent 55%),var(--bg)}
.heroGrid{display:grid;grid-template-columns:1.05fr .95fr;gap:56px;align-items:center;padding:72px 0 84px}
.eyebrow{display:inline-flex;align-items:center;gap:10px;text-transform:uppercase;letter-spacing:.22em;font-weight:800;font-size:12px;color:var(--orgd)}
.eyebrow::before{content:"";width:34px;height:3px;border-radius:3px;background:linear-gradient(90deg,var(--mag),var(--org))}
.hero h1{font-family:var(--serif);font-weight:400;font-size:clamp(44px,5.6vw,72px);line-height:1.04;margin:20px 0 22px;letter-spacing:-.01em}
.hero h1 em{font-style:italic;color:var(--plum)}
.hero .sub2{font-size:20px;color:var(--mut);max-width:560px;margin:0}
.heroMeta{display:flex;gap:10px;flex-wrap:wrap;margin-top:30px}
.chip{display:inline-flex;align-items:center;gap:8px;background:#fff;border:1px solid var(--line);border-radius:999px;padding:8px 16px;font-size:14px;font-weight:650;color:var(--ink)}
.chip .dot{width:9px;height:9px;border-radius:50%}
.heroArt{position:relative}
.heroArt .frame{position:relative;z-index:1;border-radius:220px 220px 28px 28px;overflow:hidden;box-shadow:var(--shadow);aspect-ratio:4/4.6;max-height:600px;width:100%}
.heroArt .frame img{width:100%;height:100%;object-fit:cover;object-position:62% 50%;display:block;transform:scale(1.02)}
.heroArt::before{content:"";position:absolute;inset:22px -22px -22px 22px;border:3px solid var(--org);border-radius:220px 220px 28px 28px;opacity:.55;pointer-events:none}
.heroArt::after{content:"";position:absolute;z-index:0;inset:-24px 40% auto -24px;height:120px;background:radial-gradient(circle,#f3c6dc 2.2px,transparent 2.6px);background-size:18px 18px;opacity:.7;pointer-events:none}
.heroCard{position:absolute;z-index:2;left:-34px;bottom:38px;background:rgba(255,255,255,.96);border:1px solid var(--line);border-radius:18px;padding:16px 20px;box-shadow:var(--shadow);max-width:290px}
.heroCard b{font-family:var(--serif);font-weight:400;font-size:20px;color:var(--plum);display:block;line-height:1.25}
.heroCard span{font-size:13.5px;color:var(--mut)}
.pathways{display:grid;grid-template-columns:repeat(3,1fr);gap:18px;margin:-42px 0 0;position:relative;z-index:2}
.path{background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:24px;display:flex;gap:16px;align-items:flex-start;color:var(--ink);box-shadow:0 12px 30px rgba(28,39,51,.07);transition:transform .18s ease,box-shadow .18s ease}
.path:hover{text-decoration:none;transform:translateY(-4px);box-shadow:var(--shadow)}
.path .disc{width:50px;height:50px;border-radius:16px;display:grid;place-items:center;flex:none;color:#fff}
.path h3{margin:2px 0 4px;font-size:18px}.path p{margin:0;color:var(--mut);font-size:14.5px;line-height:1.5}
section{padding:84px 0}
section.white{background:var(--paper)}
section.tight{padding:56px 0}
.secHead{max-width:760px;margin-bottom:44px}
.secHead.center{margin-left:auto;margin-right:auto;text-align:center}
.secHead.center .eyebrow::after{content:"";width:34px;height:3px;border-radius:3px;background:linear-gradient(90deg,var(--org),var(--mag))}
h2.sec{font-family:var(--serif);font-weight:400;font-size:clamp(32px,4vw,48px);margin:14px 0 12px;line-height:1.12;letter-spacing:-.01em}
h2.sec em{font-style:italic;color:var(--plum)}
.lead{color:var(--mut);font-size:18.5px;margin:0}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:26px}
.gridNews{grid-template-columns:repeat(auto-fill,minmax(320px,384px))}
@media(max-width:560px){.gridNews{grid-template-columns:1fr}}
.card{background:var(--card);border:1px solid var(--line);border-radius:24px;overflow:hidden;box-shadow:0 10px 30px rgba(28,39,51,.05);transition:transform .2s ease,box-shadow .2s ease;display:flex;flex-direction:column}
.card:hover{transform:translateY(-5px);box-shadow:var(--shadow)}
.card .thumb{position:relative;overflow:hidden;aspect-ratio:16/10;flex:none}
.card .thumb img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .5s ease}
.card:hover .thumb img{transform:scale(1.06)}
.card .thumb::after{content:"";position:absolute;inset:auto 0 0;height:56px;background:linear-gradient(transparent,rgba(20,16,24,.42))}
.card .thumb .tag{position:absolute;left:16px;bottom:14px;z-index:2;background:rgba(255,255,255,.94);color:var(--plum);font-weight:800;font-size:11.5px;letter-spacing:.1em;text-transform:uppercase;padding:6px 12px;border-radius:999px}
.card .pad{padding:26px;display:flex;flex-direction:column;flex:1}
.card h3{margin:0 0 10px;font-size:22px;line-height:1.3;font-family:var(--serif);font-weight:400}
.card h3 a{color:var(--ink)}.card h3 a:hover{color:var(--plum);text-decoration:none}
.mut{color:var(--mut)}
.card .more{margin-top:auto;padding-top:16px;font-weight:800;color:var(--plum);display:inline-flex;gap:8px;align-items:center}
.card .more .ic{transition:transform .18s ease}.card:hover .more .ic{transform:translateX(4px)}
.accentBar{height:5px}
.split{display:grid;grid-template-columns:1fr 1fr;gap:60px;align-items:center}
.photoWrap{position:relative}
.photoWrap img.photo{width:100%;aspect-ratio:4/3.4;object-fit:cover;border-radius:28px;display:block;box-shadow:var(--shadow)}
.photoWrap::after{content:"";position:absolute;inset:auto -18px -18px auto;width:46%;height:46%;border-right:3px solid var(--grn);border-bottom:3px solid var(--grn);border-bottom-right-radius:28px;opacity:.5;pointer-events:none}
.vm{display:grid;grid-template-columns:1fr 1fr;gap:26px}
.vmCard{border-radius:26px;padding:38px;position:relative;overflow:hidden}
.vmCard.vision{background:linear-gradient(140deg,#241a2e,#3d2140);color:#f7eef5}
.vmCard.mission{background:#fff;border:1px solid var(--line)}
.vmCard h3{font-family:var(--serif);font-weight:400;font-size:28px;margin:0 0 14px}
.vmCard .big{font-family:var(--serif);font-style:italic;font-size:24px;line-height:1.45;margin:0}
.vmCard p{margin:0;font-size:17px}
.vmCard .mark{position:absolute;right:-26px;bottom:-30px;width:150px;opacity:.14;pointer-events:none}
.values{display:grid;grid-template-columns:repeat(auto-fit,minmax(196px,1fr));gap:18px;margin-top:26px}
.val{background:#fff;border:1px solid var(--line);border-radius:20px;padding:26px 22px;text-align:left;transition:transform .18s ease,box-shadow .18s ease}
.val:hover{transform:translateY(-4px);box-shadow:var(--shadow)}
.val .disc{width:48px;height:48px;border-radius:15px;display:grid;place-items:center;color:#fff;margin-bottom:16px}
.val h4{margin:0 0 6px;font-size:18px}.val p{margin:0;color:var(--mut);font-size:14.5px;line-height:1.55}
.ic{width:21px;height:21px;flex:none}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:20px}
.stat{background:#fff;border:1px solid var(--line);border-top:5px solid var(--blu);border-radius:20px;padding:28px;box-shadow:0 10px 26px rgba(28,39,51,.05)}
.stat b{font-family:var(--serif);font-weight:400;font-size:46px;display:block;line-height:1;color:var(--ink)}
.stat span{font-weight:700}.stat .small{color:var(--mut)}
.partners{display:flex;flex-wrap:wrap;gap:22px;align-items:stretch;justify-content:center}
.partners a,.partners .plogo{background:#fff;border:1px solid var(--line);border-radius:18px;padding:20px 28px;display:grid;place-items:center}
.partners img{height:72px;width:auto;object-fit:contain}
.cta{position:relative;overflow:hidden;background:linear-gradient(125deg,var(--plum),#4a1e46 70%);color:#fff;border-radius:32px;padding:60px;box-shadow:var(--shadow)}
.cta h2{font-family:var(--serif);font-weight:400;margin:0 0 14px;font-size:clamp(32px,4vw,46px);line-height:1.12}
.cta p{font-size:18.5px;color:#f3e2ee;max-width:620px;margin:0}
.cta .mark{position:absolute;right:-40px;top:50%;transform:translateY(-50%) rotate(8deg);width:320px;opacity:.16;pointer-events:none}
.row{display:flex;gap:14px;flex-wrap:wrap;margin-top:30px}
.newsCard{max-width:640px;margin:52px auto 0;text-align:center;background:#fff;border:1px solid var(--line);border-radius:26px;padding:38px;box-shadow:0 12px 32px rgba(28,39,51,.06)}
.newsCard h3{font-family:var(--serif);font-weight:400;font-size:28px;margin:0 0 8px}
.subForm{display:flex;gap:10px;margin-top:20px}
form .field{margin-bottom:18px}
label{font-weight:700;display:block;margin-bottom:7px;font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#3d4b59}
input,textarea,select{width:100%;padding:14px 16px;border:1.5px solid #ddd2c0;border-radius:14px;font:inherit;background:#fffdf8;color:var(--ink);transition:border-color .15s,box-shadow .15s}
input::placeholder,textarea::placeholder{color:#93a1ae}
input:focus,textarea:focus,select:focus{outline:none;border-color:var(--mag);box-shadow:0 0 0 4px rgba(166,61,124,.16);background:#fff}
.formCard{background:#fff;border:1px solid var(--line);border-radius:26px;padding:34px;box-shadow:var(--shadow);position:relative;overflow:hidden}
.formCard::before{content:"";position:absolute;inset:0 0 auto;height:5px;background:linear-gradient(90deg,var(--mag),var(--org),var(--grn),var(--blu))}
.formCard h3{font-family:var(--serif);font-weight:400;font-size:26px;margin:4px 0 20px}
.presets{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:10px 0 18px}
.presets button{padding:14px 8px;border-radius:14px;border:2px solid var(--line);background:#fffdf8;font-weight:800;cursor:pointer;font-size:16px;font-family:inherit;transition:all .15s}
.presets button:hover{border-color:var(--mag);transform:translateY(-2px)}
.presets button.on{border-color:var(--mag);background:linear-gradient(135deg,var(--mag),var(--plum));color:#fff;box-shadow:0 10px 22px rgba(126,42,95,.3)}
.notice{background:#fff6e3;border:1px solid #f0d9a4;border-left:5px solid var(--org);border-radius:16px;padding:18px 20px}
.ok{background:#e9f7ee;border:1px solid #b6e4c8;border-left:5px solid var(--grn);border-radius:16px;padding:18px 20px}
.bankCard{background:linear-gradient(140deg,#1c2733,#26364a);color:#e8eff6;border-radius:22px;padding:28px;font-size:15.5px;box-shadow:var(--shadow)}
.bankCard .k{color:#9fb4c8;font-size:11.5px;letter-spacing:.14em;text-transform:uppercase;font-weight:800}
.bankCard .v{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:17px;margin:2px 0 14px;word-break:break-all}
footer.site{background:#141d28;color:#b9c7d6;padding:72px 0 0;margin-top:0;position:relative}
footer.site::before{content:"";position:absolute;inset:0 0 auto;height:5px;background:linear-gradient(90deg,var(--mag) 0 25%,var(--org) 25% 50%,var(--grn) 50% 75%,var(--blu) 75%)}
footer.site a{color:#eef4fa}
.fgrid{display:grid;grid-template-columns:1.7fr 1fr 1fr 1.3fr;gap:44px}
.fbrand{display:flex;align-items:center;gap:14px;margin-bottom:18px}
.fbrand img{height:56px;width:56px;object-fit:contain;background:#fff;border-radius:16px;padding:6px}
.fbrand .wm{font-family:var(--serif);font-size:26px;color:#fff;line-height:1}
.fbrand small{display:block;font-family:var(--sans);font-weight:800;color:#7fd6a8;font-size:10px;letter-spacing:.34em;margin-top:4px}
footer.site h4{color:#fff;font-size:13px;letter-spacing:.16em;text-transform:uppercase;margin:4px 0 18px}
footer.site .flinks a{display:block;padding:5px 0;color:#b9c7d6}
footer.site .flinks a:hover{color:#fff}
.socials{display:flex;gap:10px;margin-top:20px;flex-wrap:wrap}
.socials a{border:1px solid #33465c;border-radius:999px;padding:8px 16px;font-weight:650;font-size:14px}
.socials a:hover{background:#1f2f42;text-decoration:none}
.fbottom{border-top:1px solid #24344a;margin-top:52px;padding:22px 0;display:flex;gap:16px;flex-wrap:wrap;justify-content:space-between;font-size:14px}
.pagehead{position:relative;overflow:hidden;background:radial-gradient(620px 380px at 92% -20%,#fbe3c8 0,transparent 60%),radial-gradient(520px 420px at -8% 120%,#f6dcec 0,transparent 55%),var(--bg);border-bottom:1px solid var(--line)}
.pagehead .inner{padding:64px 0 58px;max-width:860px}
.pagehead h1{font-family:var(--serif);font-weight:400;font-size:clamp(38px,5vw,60px);margin:16px 0 14px;line-height:1.08;letter-spacing:-.01em}
.pagehead .sub2{font-size:19.5px;color:var(--mut);margin:0;max-width:720px}
.pagehead .mark{position:absolute;right:4%;top:50%;transform:translateY(-50%) rotate(10deg);width:230px;opacity:.13;pointer-events:none}
.crumbs{font-size:13.5px;font-weight:650;color:var(--mut);margin-bottom:6px}
.crumbs a{color:var(--mut)}
.prose p{margin:0 0 18px;font-size:17.5px;color:#2c3a48}
.prose h3{font-family:var(--serif);font-weight:400;font-size:26px;margin:34px 0 10px}
.prose p:first-of-type{font-size:19px}
.contactLine{display:flex;gap:16px;align-items:flex-start;background:#fff;border:1px solid var(--line);border-radius:18px;padding:20px 22px;margin-bottom:14px}
.contactLine .disc{width:46px;height:46px;border-radius:14px;display:grid;place-items:center;color:#fff;flex:none}
.contactLine b{display:block;font-size:13px;letter-spacing:.1em;text-transform:uppercase;color:var(--mut)}
.contactLine span{font-size:17.5px;font-weight:650}
.emptyState{text-align:center;background:#fff;border:1.5px dashed #dccdb4;border-radius:26px;padding:56px 36px;max-width:760px;margin:0 auto}
.emptyState img{width:92px;opacity:.9;margin-bottom:18px}
.emptyState h2{margin-top:0}
.detailHero{border-radius:28px;overflow:hidden;box-shadow:var(--shadow);margin-bottom:40px}
.detailHero img{width:100%;aspect-ratio:16/7.5;object-fit:cover;display:block}
table{width:100%;border-collapse:collapse;background:#fff}
th,td{padding:12px 14px;border-bottom:1px solid var(--line);text-align:left;font-size:14.5px;vertical-align:top}
th{font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:var(--mut);background:#fdf8ef}
.badge{display:inline-block;padding:3px 11px;border-radius:999px;background:#e7f7ee;color:#0d6b38;font-size:12px;font-weight:800;letter-spacing:.04em}
.badge.demo{background:#fff0d6;color:#8a5a00}
.small{font-size:13.5px}
.js .rv{opacity:0;transform:translateY(22px);transition:opacity .6s ease,transform .6s ease}
.js .rv.in{opacity:1;transform:none}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}*,*::before,*::after{transition:none!important;animation:none!important}.js .rv{opacity:1;transform:none}.card:hover,.path:hover,.val:hover,.btn:hover{transform:none}}
.hp{position:absolute!important;left:-9999px!important;width:1px;height:1px;overflow:hidden;opacity:0}
.btn{min-height:48px;transition:transform .18s cubic-bezier(.34,1.56,.64,1),box-shadow .18s ease}
.btn:active{transform:scale(.97)}
nav.main a{display:inline-flex;align-items:center;min-height:44px}
footer.site .flinks a{display:flex;align-items:center;min-height:44px;padding:5px 0}
.socials a{display:inline-flex;align-items:center;min-height:44px}
.presets button{min-height:48px}
.presets button:active{transform:scale(.97)}
input,textarea,select{min-height:48px}
.toastWrap{position:fixed;left:50%;transform:translateX(-50%);bottom:22px;z-index:300;display:flex;flex-direction:column;gap:10px;align-items:center;width:min(94vw,560px)}
.toast{display:flex;align-items:center;gap:14px;background:#17222f;color:#fff;border-radius:16px;padding:14px 18px;box-shadow:0 18px 44px rgba(0,0,0,.28);font-weight:650;opacity:0;transform:translateY(14px);transition:opacity .3s ease,transform .3s cubic-bezier(.34,1.56,.64,1);max-width:100%}
.toast.in{opacity:1;transform:none}
.toast button{background:linear-gradient(135deg,var(--mag),var(--plum));color:#fff;border:0;border-radius:999px;padding:10px 20px;font-weight:800;cursor:pointer;font-family:inherit;min-height:44px}
.toast button.toastClose{background:none;padding:6px 8px;font-size:20px;line-height:1;min-height:44px;min-width:44px}
.successTick{width:76px;height:76px;margin:0 auto 8px}
.successTick svg{width:100%;height:100%;fill:none;stroke:var(--grn);stroke-width:3.4;stroke-linecap:round;stroke-linejoin:round}
.successTick circle{stroke-dasharray:151;stroke-dashoffset:151;animation:tickCircle .6s ease forwards}
.successTick path{stroke-dasharray:34;stroke-dashoffset:34;animation:tickPath .45s .45s ease forwards}
@keyframes tickCircle{to{stroke-dashoffset:0}}
@keyframes tickPath{to{stroke-dashoffset:0}}
.stat b{font-variant-numeric:tabular-nums}
.dangerBtn{color:#b00;background:none;border:0;cursor:pointer;font-weight:700;min-height:44px;padding:8px 10px;font-family:inherit}
.linkBtn{background:none;border:0;cursor:pointer;font-weight:700;color:var(--blu);min-height:44px;padding:8px 10px;font-family:inherit}
/* admin */
.adminShell{display:grid;grid-template-columns:264px 1fr;min-height:100vh;min-height:100svh;background:#f6f1e7}
.adminSide{background:#17222f;color:#c3d2e2;padding:26px 18px;position:sticky;top:0;height:100vh;height:100svh;overflow:auto}
.adminSide .fbrand{margin:0 6px 26px}
.adminSide nav a{display:flex;align-items:center;min-height:44px;gap:11px;color:#c3d2e2;font-weight:600;font-size:15px;padding:11px 14px;border-radius:12px;margin-bottom:3px}
.adminSide nav a:hover{background:#21303f;color:#fff;text-decoration:none}
.adminSide nav a[aria-current="page"]{background:linear-gradient(135deg,var(--mag),var(--plum));color:#fff}
.adminSide .who{border-top:1px solid #2a3c50;margin-top:24px;padding:18px 8px 0;font-size:13.5px;word-break:break-all}
.adminSide .who button{background:none;border:1px solid #3a4f68;color:#fff;border-radius:999px;padding:8px 18px;min-height:44px;font-weight:700;cursor:pointer;margin-top:12px;font-family:inherit}
.adminMain{padding:44px 44px 72px;min-width:0}
.adminMain h1{font-family:var(--serif);font-weight:400;font-size:40px;margin:0 0 8px}
.adminMain .lead{margin-bottom:30px}
.tableWrap{background:#fff;border:1px solid var(--line);border-radius:20px;overflow-x:auto;box-shadow:0 10px 26px rgba(28,39,51,.05);margin-bottom:26px}
.adminMain .card{margin-bottom:22px}
.adminMain .card:hover{transform:none}
.statGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(168px,1fr));gap:16px;margin-bottom:34px}
.statGrid .stat{padding:22px}
.statGrid .stat b{font-size:38px}
.loginWrap{min-height:100vh;min-height:100svh;display:grid;grid-template-columns:1.1fr .9fr}
.loginBrand{background:linear-gradient(150deg,#241a2e,#4a1e46 75%);color:#fff;padding:64px;display:flex;flex-direction:column;justify-content:center;position:relative;overflow:hidden}
.loginBrand .mark{position:absolute;right:-70px;bottom:-70px;width:380px;opacity:.15;transform:rotate(10deg)}
.loginBrand h1{font-family:var(--serif);font-weight:400;font-size:clamp(38px,4.4vw,58px);line-height:1.08;margin:22px 0 16px}
.loginBrand p{color:#eed9e8;font-size:18px;max-width:480px}
.loginFormSide{display:grid;place-items:center;padding:40px 24px;background:var(--bg)}
.loginCard{width:100%;max-width:440px}
@media(max-width:1140px){nav.main a{padding:9px 6px;font-size:14px}.brand .wm{font-size:20px}.brand img{height:44px;width:44px}.btn.donate{padding:11px 18px;margin-left:4px}}
@media(max-width:960px){
 nav.main{display:none}.btn.donate{margin-left:auto}.menuBtn{display:inline-flex;margin-left:10px}
 .drawer{display:block;position:absolute;left:16px;right:16px;top:calc(100% + 8px);background:#fff;border:1px solid var(--line);border-radius:22px;box-shadow:var(--shadow);padding:14px;opacity:0;transform:translateY(-8px);pointer-events:none;transition:opacity .2s ease,transform .2s ease}
 .drawer.open{opacity:1;transform:none;pointer-events:auto}
 .drawer a{display:flex;justify-content:space-between;align-items:center;padding:14px 16px;border-radius:14px;color:var(--ink);font-weight:650;font-size:17px}
 .drawer a:hover,.drawer a[aria-current="page"]{background:#f9e8f1;color:var(--plum);text-decoration:none}
 .heroGrid{grid-template-columns:1fr;gap:44px;padding:52px 0 76px}
 .heroArt{max-width:520px}.heroArt .frame{aspect-ratio:4/3.6}
 .heroCard{left:14px;bottom:16px}
 .pathways{grid-template-columns:1fr;margin-top:-30px}
 .split,.vm{grid-template-columns:1fr;gap:38px}
 .fgrid{grid-template-columns:1fr 1fr}
 section{padding:60px 0}.cta{padding:38px 28px}.cta .mark{width:200px;opacity:.1}
 .pagehead .mark{display:none}.pagehead .inner{padding:48px 0 44px}
 .adminShell{grid-template-columns:1fr}
 .adminSide{position:static;height:auto;padding:18px}
 .adminSide nav{display:flex;overflow-x:auto;gap:6px;padding-bottom:6px}
 .adminSide nav a{flex:none;margin:0}
 .adminSide .who{display:flex;gap:14px;align-items:center}
 .adminSide .who button{margin:0}
 .adminMain{padding:32px 20px 60px}
 .loginWrap{grid-template-columns:1fr}
 .loginBrand{padding:44px 28px}
 .subForm{flex-direction:column}
 .statGrid{grid-template-columns:1fr 1fr}
}
@media(max-width:560px){
 .wrap{padding:0 18px}.brand img{height:44px;width:44px}.brand .wm{font-size:20px}
 .btn.donate{padding:11px 18px;font-size:15px}
 .fgrid{grid-template-columns:1fr;gap:34px}
 .formCard{padding:26px 22px}.presets{grid-template-columns:repeat(3,1fr)}
 .hero h1{font-size:42px}.detailHero img{aspect-ratio:16/10}
}
`;

const NAV = [['/','Home'],['/about','About'],['/programmes','Programmes'],['/impact','Impact'],['/partners','Partners'],['/news','News'],['/get-involved','Get Involved'],['/contact','Contact']];
const isCurrent = (path,href) => href==='/' ? path==='/' : (path===href || path.startsWith(href+'/'));
const SCRIPT = `<script src="/app.js?v=${VERSION}" defer></script>`;
function layout(env, s, {title, desc, path='/', body, noindex=false}){
  const base = 'https://kindlinecare.org';
  const navLinks = NAV.map(([h,l])=>`<a href="${h}"${isCurrent(path,h)?' aria-current="page"':''}>${l}</a>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | Kindline Care Foundation</title><meta name="description" content="${esc(desc||s.hero_sub)}">
<link rel="canonical" href="${base}${path}">${noindex?'<meta name="robots" content="noindex">':''}
<meta property="og:title" content="${esc(title)} | Kindline Care Foundation"><meta property="og:description" content="${esc(desc||s.hero_sub)}">
<meta property="og:image" content="${base}/og-image.jpg"><meta property="og:url" content="${base}${path}"><meta property="og:type" content="website">
<meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#7e2a5f"><meta name="app-version" content="${VERSION}"><link rel="icon" href="/logo-mark.png"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon-192.png"><style>${CSS}</style></head><body>
<a class="skip" href="#main">Skip to content</a>
<header class="site"><div class="rainbow"></div><div class="wrap nav">
<a class="brand" href="/" aria-label="Kindline Care Foundation — home"><img src="/logo-mark.png" alt="" width="50" height="50"><span><span class="wm">Kindline <b>Care</b></span><small>FOUNDATION</small></span></a>
<nav class="main" aria-label="Main">${navLinks}</nav>
<a class="btn donate" href="/donate">Donate</a>
<button class="menuBtn" type="button" aria-expanded="false" aria-controls="drawer" aria-label="Open menu">${icon('menu')}</button>
<nav class="drawer" id="drawer" aria-label="Mobile">${navLinks}<a href="/donate">Donate ${icon('heart')}</a></nav>
</div></header>
<main id="main">${body}</main>
<footer class="site"><div class="wrap"><div class="fgrid">
<div><div class="fbrand"><img src="/logo-mark.png" alt="" width="56" height="56"><span><span class="wm">Kindline Care</span><small>FOUNDATION</small></span></div>
<p>${esc(s.footer_note)}</p>
<div class="socials"><a href="${esc(s.facebook)}" rel="noopener">Facebook</a><a href="${esc(s.linkedin)}" rel="noopener">LinkedIn</a><a href="${esc(s.tiktok)}" rel="noopener">TikTok</a></div></div>
<div><h4>Explore</h4><div class="flinks"><a href="/about">About Us</a><a href="/programmes">Programmes</a><a href="/impact">Impact</a><a href="/partners">Partners</a><a href="/news">News</a></div></div>
<div><h4>Get Involved</h4><div class="flinks"><a href="/donate">Donate</a><a href="/volunteer">Volunteer</a><a href="/get-involved">Ways to Help</a><a href="/contact">Contact</a></div></div>
<div><h4>Contact</h4><div class="flinks"><a href="mailto:${esc(s.contact_email)}">${esc(s.contact_email)}</a><a href="tel:${esc(s.contact_phone.replace(/\s/g,''))}">${esc(s.contact_phone)}</a><a href="tel:${esc(s.contact_phone2.replace(/\s/g,''))}">${esc(s.contact_phone2)}</a></div>
<p>${esc(s.contact_address)}<br>Service area: ${esc(s.service_area)}</p></div>
</div><div class="fbottom"><span>© ${new Date().getFullYear()} Kindline Care Foundation. All rights reserved.</span>
<span><a href="/privacy">Privacy</a> &nbsp;·&nbsp; <a href="/terms">Terms</a> &nbsp;·&nbsp; <a href="/status">Status</a> &nbsp;·&nbsp; <a href="/admin/login">Admin</a></span></div></div></footer>
${SCRIPT}</body></html>`;
}
const pagehead = (kicker,title,sub) => `<div class="pagehead"><img class="mark" src="/logo-mark.png" alt="" aria-hidden="true" width="512" height="512"><div class="wrap"><div class="inner">
<div class="crumbs"><a href="/">Home</a> &nbsp;/&nbsp; ${esc(kicker)}</div>
<div class="eyebrow">${esc(kicker)}</div><h1>${esc(title)}</h1>${sub?`<p class="sub2">${esc(sub)}</p>`:''}</div></div></div>`;
const paras = t => String(t||'').split(/\n{2,}/).map(p=>`<p>${esc(p).replace(/\n/g,'<br>')}</p>`).join('');
const ACCENTS = ['var(--mag)','var(--org)','var(--grn)','var(--blu)'];
const progCard = (p,i=0) => `<article class="card rv"><div class="accentBar" style="background:${ACCENTS[i%4]}"></div>${p.image?`<div class="thumb"><img src="${esc(p.image)}" alt="${esc(p.title)}" loading="lazy" decoding="async" width="800" height="500"><span class="tag">${esc(p.subtitle)}</span></div>`:''}<div class="pad"><h3><a href="/programmes/${esc(p.slug)}">${esc(p.title)}</a></h3><p class="mut" style="margin:0">${esc(p.summary)}</p><a class="more" href="/programmes/${esc(p.slug)}">Learn more ${icon('arrow')}</a></div></article>`;
const newsCard = (n,i=0) => `<article class="card rv"><div class="accentBar" style="background:${ACCENTS[(i+1)%4]}"></div>${n.image?`<div class="thumb"><img src="${esc(n.image)}" alt="${esc(n.title)}" loading="lazy" decoding="async" width="800" height="500"><span class="tag">${esc(n.category)}</span></div>`:''}<div class="pad"><p class="small mut" style="margin:0 0 8px;font-weight:700;letter-spacing:.06em;text-transform:uppercase">${fmtDate(n.created_at)}</p><h3><a href="/news/${esc(n.slug)}">${esc(n.title)}</a></h3><p class="mut" style="margin:0">${esc(n.excerpt)}</p><a class="more" href="/news/${esc(n.slug)}">Read more ${icon('arrow')}</a></div></article>`;
const secHead = (kicker,title,lead,center=false) => `<div class="secHead rv${center?' center':''}"><div class="eyebrow">${esc(kicker)}</div><h2 class="sec">${title}</h2>${lead?`<p class="lead">${lead}</p>`:''}</div>`;
const valuesHtml = () => `<div class="values">${VALUES.map(([n,d],i)=>`<div class="val rv"><div class="disc" style="background:${ACCENTS[i%4]}">${icon(['shield','heart','hand','users','spark'][i%5])}</div><h4>${n}</h4><p>${d}</p></div>`).join('')}</div>`;
const vmHtml = s => `<div class="vm"><div class="vmCard vision rv"><img class="mark" src="/logo-mark.png" alt="" aria-hidden="true" width="512" height="512"><div class="eyebrow" style="color:#f5b8d9">Our Vision</div><p class="big" style="margin-top:16px">“${esc(s.vision)}”</p></div>
<div class="vmCard mission rv"><div class="eyebrow">Our Mission</div><h3 style="margin-top:14px">Empowerment, not just relief</h3><p class="mut">${esc(s.mission)}</p></div></div>`;

async function homePage(env, s){
  const [progs, stats, news, partners, hero, about] = await Promise.all([
    env.DB.prepare('SELECT * FROM programmes WHERE active=1 ORDER BY sort').all(),
    env.DB.prepare('SELECT * FROM impact_stats ORDER BY sort').all(),
    env.DB.prepare('SELECT * FROM news WHERE published=1 ORDER BY created_at DESC LIMIT 3').all(),
    env.DB.prepare("SELECT * FROM partners WHERE logo<>'' ORDER BY slot").all(),
    imageFor(env,'hero'), imageFor(env,'about'),
  ]);
  const progList = progs.results||[];
  const tagline = esc(s.tagline).replace(/Dignity/i,'<em>Dignity</em>').replace(/Opportunity/i,'<em>Opportunity</em>');
  const body = `
  <div class="hero"><div class="wrap"><div class="heroGrid">
  <div><div class="eyebrow">Kindline Care Foundation · Zambia</div>
  <h1>${tagline}</h1><p class="sub2">${esc(s.hero_sub)}</p>
  <div class="row"><a class="btn" href="/donate">Donate now ${icon('heart')}</a><a class="btn alt" href="/programmes">Explore programmes</a></div>
  <div class="heroMeta"><span class="chip"><span class="dot" style="background:var(--mag)"></span>Orphans &amp; vulnerable children</span>
  <span class="chip"><span class="dot" style="background:var(--org)"></span>Widows</span>
  <span class="chip"><span class="dot" style="background:var(--grn)"></span>${esc(s.service_area)}</span></div></div>
  <div class="heroArt"><div class="frame"><img src="${esc(hero)}" alt="Children and community members at a Kindline Care Foundation gathering" fetchpriority="high" decoding="async" width="916" height="534"></div>
  <div class="heroCard"><b>My care. Your care. Our care.</b><span>Community-led support from ${esc(s.contact_address)} to ${esc(s.service_area)}.</span></div></div>
  </div>
  <div class="pathways">
  <a class="path rv" href="/programmes/child-support-development"><span class="disc" style="background:var(--blu)">${icon('book')}</span><span><h3>Children learning</h3><p>Education support, literacy and wellbeing for orphans and vulnerable children.</p></span></a>
  <a class="path rv" href="/programmes/wesap"><span class="disc" style="background:var(--mag)">${icon('heart')}</span><span><h3>Widows rebuilding</h3><p>WESAP skills training that turns practical ability into income and independence.</p></span></a>
  <a class="path rv" href="/programmes/community-development"><span class="disc" style="background:var(--grn)">${icon('users')}</span><span><h3>Communities leading</h3><p>Water, health outreach and local projects owned by the community itself.</p></span></a>
  </div></div></div>
  <section><div class="wrap split"><div class="photoWrap rv"><img class="photo" src="${esc(about)}" alt="A Kindline volunteer talking with children" loading="lazy" decoding="async" width="1080" height="918"></div>
  <div class="rv"><div class="eyebrow">Who we are</div><h2 class="sec">Care that restores <em>dignity</em></h2>
  <p class="lead">Kindline Care Foundation works for positive change in the lives of orphans, vulnerable children, and widows — from Mtendere, Lusaka to ${esc(s.service_area)}.</p>
  <p class="mut" style="font-size:17.5px">Community-based interventions that restore dignity, create opportunity, and promote sustainable development — going beyond immediate relief to build long-term resilience and self-reliance.</p>
  <div class="row"><a class="btn blue" href="/about">About the Foundation ${icon('arrow')}</a></div></div></div></section>
  <section class="white"><div class="wrap">${secHead('What we do','Our <em>programmes</em>','Empowering lives through targeted, community-based interventions — each one built with the people it serves.')}
  <div class="grid">${progList.map((p,i)=>progCard(p,i)).join('')}</div></div></section>
  ${(stats.results||[]).length?`<section><div class="wrap">${secHead('Impact','Change you can <em>see</em>','Verified figures from the Foundation’s work.')}
  <div class="stats">${stats.results.map((st,i)=>`<div class="stat rv" style="border-top-color:${ACCENTS[i%4]}"><b>${statValue(st)}</b><span>${esc(st.label)}</span>${st.description?`<div class="small">${esc(st.description)}</div>`:''}</div>`).join('')}</div></div></section>`:''}
  <section${(stats.results||[]).length?' class="white"':''}><div class="wrap">${secHead('Why we exist','Vision, mission &amp; <em>values</em>','')}
  ${vmHtml(s)}${valuesHtml()}</div></section>
  ${(partners.results||[]).length?`<section class="white"><div class="wrap">${secHead('Our partners','Those who <em>stand with us</em>','',true)}
  <div class="partners">${partners.results.map(p=>p.url?`<a href="${esc(p.url)}" rel="noopener"><img src="${esc(p.logo)}" alt="${esc(p.name||'Partner logo')}" loading="lazy" width="240" height="72"></a>`:`<span class="plogo"><img src="${esc(p.logo)}" alt="${esc(p.name||'Partner logo')}" loading="lazy" width="240" height="72"></span>`).join('')}</div></div></section>`:''}
  ${(news.results||[]).length?`<section class="white"><div class="wrap">${secHead('News & updates','Latest from <em>Kindline</em>','Activities, events and announcements from the Foundation.')}
  <div class="grid gridNews">${news.results.map((n,i)=>newsCard(n,i)).join('')}</div>
  <div class="row"><a class="btn alt" href="/news">All news ${icon('arrow')}</a></div></div></section>`:''}
  <section><div class="wrap"><div class="cta rv"><img class="mark" src="/logo-mark.png" alt="" aria-hidden="true" width="512" height="512">
  <div class="eyebrow" style="color:#f5b8d9">Join the care line</div>
  <h2 style="margin-top:16px">My care. Your care.<br>Our care.</h2>
  <p>Volunteer, partner, or give — every act of care helps a child learn and a widow rebuild with dignity.</p>
  <div class="row"><a class="btn white" href="/get-involved">Get involved ${icon('arrow')}</a><a class="btn alt" href="/volunteer" style="color:#fff!important;box-shadow:inset 0 0 0 2px rgba(255,255,255,.75)">Volunteer</a></div></div>
  <div class="newsCard rv"><h3>Stay in the loop</h3><p class="mut" style="margin:0">Occasional updates from the Foundation. No spam, unsubscribe anytime.</p>
  <form class="subForm" method="post" action="/subscribe">${honeypot}<input type="email" name="email" required placeholder="Your email address" aria-label="Email address" autocomplete="email"><button class="btn blue" type="submit">Subscribe</button></form></div>
  </div></section>`;
  return layout(env,s,{title:'Home',path:'/',body});
}

async function simplePage(env,s,path){
  const about = await imageFor(env,'about');
  if(path==='/about'){
    const body = pagehead('About us','About Kindline Care Foundation','Dedicated to restoring dignity and creating opportunities for the most vulnerable in our society.') + `
    <section><div class="wrap split" style="align-items:start"><div class="rv"><div class="eyebrow">Our story</div><h2 class="sec">Who we <em>are</em></h2><div class="prose">${paras(s.about_body)}</div>
    <div class="heroMeta"><span class="chip"><span class="dot" style="background:var(--blu)"></span>Based in ${esc(s.contact_address)}</span>
    <span class="chip"><span class="dot" style="background:var(--grn)"></span>Serving ${esc(s.service_area)}</span></div></div>
    <div class="photoWrap rv"><img class="photo" src="${esc(about)}" alt="Kindline Care Foundation community" loading="lazy" decoding="async" width="1080" height="918"></div></div></section>
    <section class="white"><div class="wrap">${secHead('Why we exist','Vision, mission &amp; <em>values</em>','')}
    ${vmHtml(s)}${valuesHtml()}</div></section>`;
    return layout(env,s,{title:'About',path,body});
  }
  if(path==='/programmes'){
    const progs = await env.DB.prepare('SELECT * FROM programmes WHERE active=1 ORDER BY sort').all();
    return layout(env,s,{title:'Programmes',path,body:pagehead('What we do','Our Programmes','Empowering lives through targeted, community-based interventions.')+`<section><div class="wrap"><div class="grid">${(progs.results||[]).map((p,i)=>progCard(p,i)).join('')}</div></div></section>`});
  }
  if(path==='/impact'){
    const [stats,stories] = await Promise.all([
      env.DB.prepare('SELECT * FROM impact_stats ORDER BY sort').all(),
      env.DB.prepare('SELECT * FROM stories WHERE published=1 ORDER BY created_at DESC').all()]);
    const body = pagehead('Impact','Our Impact','Education, skills and community-led change for orphans, vulnerable children and widows.') + `<section><div class="wrap">
    ${(stats.results||[]).length?`<div class="stats">${stats.results.map((st,i)=>`<div class="stat rv" style="border-top-color:${ACCENTS[i%4]}"><b>${statValue(st)}</b><span>${esc(st.label)}</span>${st.description?`<div class="small">${esc(st.description)}</div>`:''}</div>`).join('')}</div>`:`<div class="split"><div class="rv"><div class="eyebrow">Dignity first</div><h2 class="sec">Change starts with <em>care</em></h2><p class="lead">From WESAP skills training for widows to education support for vulnerable children, our work in ${esc(s.service_area)} is community-led and dignity-first.</p><div class="row"><a class="btn" href="/programmes">Explore our programmes ${icon('arrow')}</a><a class="btn alt" href="/donate">Support the work</a></div></div><div class="photoWrap rv"><img class="photo" src="${esc(await imageFor(env,'wesap'))}" alt="WESAP participants together outdoors" loading="lazy" decoding="async" width="1080" height="918"></div></div>`}
    ${(stories.results||[]).length?`<div style="margin-top:64px">${secHead('Stories','Lives <em>changed</em>','')}</div><div class="grid">${stories.results.map((st,i)=>`<article class="card rv"><div class="accentBar" style="background:${ACCENTS[i%4]}"></div>${st.image?`<div class="thumb"><img src="${esc(st.image)}" alt="" loading="lazy" width="800" height="500"></div>`:''}<div class="pad"><h3>${esc(st.title)}</h3><p class="mut" style="margin:0">${esc(st.body)}</p>${st.author?`<p class="small" style="margin-top:16px"><strong>${esc(st.author)}</strong>${st.author_role?' · '+esc(st.author_role):''}</p>`:''}</div></article>`).join('')}</div>`:''}
    </div></section>`;
    return layout(env,s,{title:'Impact',path,body});
  }
  if(path==='/partners'){
    const partners = await env.DB.prepare("SELECT * FROM partners WHERE logo<>'' OR name<>'' ORDER BY slot").all();
    const list = partners.results||[];
    const body = pagehead('Partners','Our Partners','Those who stand with us.') + `<section><div class="wrap">
    ${list.length?`<div class="grid">${list.map(p=>`<article class="card"><div class="pad" style="text-align:center">${p.logo?`<img src="${esc(p.logo)}" alt="${esc(p.name)}" style="height:84px;object-fit:contain" width="280" height="84">`:''}<h3>${esc(p.name)}</h3><p class="mut">${esc(p.description)}</p>${p.url?`<a href="${esc(p.url)}" rel="noopener" style="font-weight:800">Visit →</a>`:''}</div></article>`).join('')}</div>`
    :`<div class="emptyState rv"><img src="/logo-mark.png" alt="" width="512" height="512"><div class="eyebrow" style="justify-content:center">Partner with Kindline</div><h2 class="sec">Stand with <em>us</em></h2><p class="lead">We partner with companies, churches, and organisations to amplify impact for orphans, vulnerable children and widows. Partner logos will appear here as partnerships are confirmed.</p><div class="row" style="justify-content:center"><a class="btn" href="/contact">Start a conversation ${icon('arrow')}</a><a class="btn alt" href="/programmes">See the work</a></div></div>`}
    </div></section>`;
    return layout(env,s,{title:'Partners',path,body});
  }
  if(path==='/news'){
    const news = await env.DB.prepare('SELECT * FROM news WHERE published=1 ORDER BY created_at DESC').all();
    return layout(env,s,{title:'News',path,body:pagehead('News','News & Updates','Activities, events and announcements from the Foundation.')+`<section><div class="wrap"><div class="grid gridNews">${(news.results||[]).map((n,i)=>newsCard(n,i)).join('')||'<div class="emptyState rv"><img src="/logo-mark.png" alt="" width="512" height="512"><h2 class="sec">No updates yet</h2><p class="lead">News from the Foundation will appear here.</p></div>'}</div></div></section>`});
  }
  if(path==='/get-involved' || path==='/volunteer'){
    const vol = path==='/volunteer';
    const body = pagehead('Get involved', vol?'Volunteer with Kindline':'Get Involved','Your support transforms lives. Here is how you can make a difference today.') + `
    <section><div class="wrap"><div class="grid">
    <article class="card rv"><div class="accentBar" style="background:var(--grn)"></div><div class="pad"><span class="disc" style="width:52px;height:52px;border-radius:16px;display:grid;place-items:center;color:#fff;background:var(--grn);margin-bottom:18px">${icon('users')}</span><h3>Individual Volunteering</h3><p class="mut" style="margin:0">Join our team of dedicated volunteers. Whether you have specific skills or just a heart to serve, we have a place for you.</p><a class="more" href="#apply">Apply below ${icon('arrow')}</a></div></article>
    <article class="card rv"><div class="accentBar" style="background:var(--mag)"></div><div class="pad"><span class="disc" style="width:52px;height:52px;border-radius:16px;display:grid;place-items:center;color:#fff;background:var(--mag);margin-bottom:18px">${icon('heart')}</span><h3>Sponsor a Child or Widow</h3><p class="mut" style="margin:0">Make a personal impact — sponsorship covers education essentials and small business start-up costs.</p><a class="more" href="/contact">Contact us ${icon('arrow')}</a></div></article>
    <article class="card rv"><div class="accentBar" style="background:var(--blu)"></div><div class="pad"><span class="disc" style="width:52px;height:52px;border-radius:16px;display:grid;place-items:center;color:#fff;background:var(--blu);margin-bottom:18px">${icon('hand')}</span><h3>Corporate Partnerships</h3><p class="mut" style="margin:0">We partner with companies, churches, and other organisations to amplify our impact.</p><a class="more" href="/partners">Partner today ${icon('arrow')}</a></div></article>
    </div>
    <div class="split" id="apply" style="margin-top:72px;align-items:start"><div class="rv"><div class="eyebrow">Volunteer</div><h2 class="sec">Volunteer <em>application</em></h2>
    <p class="lead">Tell us about yourself and how you would like to help. We will get back to you.</p>
    <div class="photoWrap" style="margin-top:26px"><img class="photo" src="${esc(about)}" alt="Kindline volunteers" loading="lazy" decoding="async" width="1080" height="918"></div></div>
    <form method="post" action="/volunteer" class="formCard rv">${honeypot}<h3>Tell us about yourself</h3>
    <div class="field"><label>Full name</label><input name="name" required></div>
    <div class="field"><label>Email</label><input name="email" type="email" required></div>
    <div class="field"><label>Phone</label><input name="phone"></div>
    <div class="field"><label>Location</label><input name="location" placeholder="e.g. Lusaka"></div>
    <div class="field"><label>Skills &amp; interests</label><input name="skills" placeholder="e.g. teaching, tailoring, driving"></div>
    <div class="field"><label>Availability</label><input name="availability" placeholder="e.g. weekends"></div>
    <div class="field"><label>Why Kindline?</label><textarea name="message" rows="4"></textarea></div>
    <button class="btn" type="submit">Submit application</button></form></div></div></section>`;
    return layout(env,s,{title:vol?'Volunteer':'Get Involved',path,body});
  }
  if(path==='/donate'){
    const presets=[10,20,30,50,100,500];
    const body = pagehead('Donate','Your Gift, Their Future','Every kwacha helps a child access education and empowers a widow to rebuild her life with dignity, hope, and independence.') + `
    <section><div class="wrap split" style="align-items:start"><div class="rv">
    <div class="eyebrow">Give today</div><h2 class="sec">Every amount <em>helps</em></h2>
    <p class="lead">Small notes, big change — give in kwacha or any currency. K500 could provide school supplies for one child; K1,000 could support skills training; K1,500 could fund a business starter kit for a widow.</p>
    <div class="notice"><strong>Online giving is in demo mode</strong> while the Foundation completes its payment setup — the form below records a demo pledge and <strong>no money moves</strong>. To give today, use the bank transfer details.</div>
    <h3 style="margin:36px 0 16px;font-family:var(--serif);font-weight:400;font-size:26px">Bank transfer <span class="badge">LIVE</span></h3>
    <div class="bankCard">
    <div class="k">Account Name</div><div class="v">${esc(s.bank_account_name)}</div>
    <div class="k">Account No.</div><div class="v">${esc(s.bank_account_no)}</div>
    <div class="k">Bank</div><div class="v">${esc(s.bank_name)}</div>
    <div class="k">Branch</div><div class="v">${esc(s.bank_branch)}</div>
    <div class="k">Swift Code</div><div class="v" style="margin-bottom:0">${esc(s.bank_swift)}</div></div>
    </div>
    <form method="post" action="/donate" class="formCard rv" id="donateForm">${honeypot}
    <h3>Give online <span class="badge demo">DEMO</span></h3>
    <label>Choose an amount (ZMW)</label>
    <div class="presets">${presets.map(a=>`<button type="button" data-amt="${a}">K${a}</button>`).join('')}</div>
    <div class="field"><label>Amount</label><input name="amount" id="amount" type="number" min="1" max="1000000" step="0.01" required placeholder="e.g. 50"></div>
    <div class="field"><label>Currency</label><select name="currency"><option>ZMW</option><option>USD</option><option>GBP</option><option>EUR</option><option>ZAR</option></select></div>
    <div class="field"><label>Your name</label><input name="name" required></div>
    <div class="field"><label>Email</label><input name="email" type="email" required></div>
    <div class="field"><label>Phone (mobile money)</label><input name="phone" placeholder="+260 ..."></div>
    <input type="hidden" name="idempotency" id="idem">
    <button class="btn" type="submit" style="width:100%;justify-content:center">Give (demo)</button>
    <p class="small mut">${esc(s.donate_note)}</p></form></div></section>
`;
    return layout(env,s,{title:'Donate',path,body});
  }
  if(path==='/contact'){
    const body = pagehead('Contact','Contact Us','We would love to hear from you.') + `
    <section><div class="wrap split" style="align-items:start"><div class="rv">
    <div class="eyebrow">Talk to us</div><h2 class="sec">General <em>enquiries</em></h2>
    <div class="contactLine"><span class="disc" style="background:var(--mag)">${icon('mail')}</span><span><b>Email</b><span><a href="mailto:${esc(s.contact_email)}">${esc(s.contact_email)}</a></span></span></div>
    <div class="contactLine"><span class="disc" style="background:var(--org)">${icon('phone')}</span><span><b>Phone</b><span>${esc(s.contact_phone)}<br>${esc(s.contact_phone2)}</span></span></div>
    <div class="contactLine"><span class="disc" style="background:var(--grn)">${icon('pin')}</span><span><b>Visit</b><span>${esc(s.contact_address)}</span><br><span class="mut" style="font-size:15px;font-weight:500">Service area: ${esc(s.service_area)}</span></span></div>
    <div class="socials"><a href="${esc(s.facebook)}" rel="noopener" style="border-color:var(--line);color:var(--ink)">Facebook</a><a href="${esc(s.linkedin)}" rel="noopener" style="border-color:var(--line);color:var(--ink)">LinkedIn</a><a href="${esc(s.tiktok)}" rel="noopener" style="border-color:var(--line);color:var(--ink)">TikTok</a></div></div>
    <form method="post" action="/contact" class="formCard rv">${honeypot}<h3>Send a message</h3>
    <div class="field"><label>Your name</label><input name="name" required></div>
    <div class="field"><label>Email</label><input name="email" type="email" required></div>
    <div class="field"><label>Subject</label><input name="subject"></div>
    <div class="field"><label>Message</label><textarea name="message" rows="6" required></textarea></div>
    <button class="btn" type="submit">Send message</button></form></div></section>`;
    return layout(env,s,{title:'Contact',path,body});
  }
  if(path==='/privacy' || path==='/terms'){
    const priv = path==='/privacy';
    const body = pagehead('Legal', priv?'Privacy Notice':'Terms of Use','') + `<section><div class="wrap" style="max-width:840px"><div class="prose rv">
    ${priv?`<p>Kindline Care Foundation (${esc(s.contact_address)}; service area ${esc(s.service_area)}) respects your privacy. This notice explains what we collect through this website and how we use it, in line with Zambia's Data Protection Act.</p>
    <h3>What we collect</h3><p>Details you give us through contact, volunteer, newsletter and donation forms (name, email, phone, message), and basic technical logs needed to run the site securely.</p>
    <h3>How we use it</h3><p>To respond to enquiries, process volunteer applications, send updates you subscribed to, and record donations. We do not sell personal data, and donors are never auto-subscribed to the newsletter.</p>
    <h3>Your rights</h3><p>You may ask to see, correct or delete your personal data, and unsubscribe at any time, by emailing <a href="mailto:${esc(s.contact_email)}">${esc(s.contact_email)}</a>.</p>
    <h3>Children</h3><p>We take extra care with children's information and only publish stories or photos with appropriate consent.</p>`
    :`<p>By using kindlinecare.org you agree to these terms. Content on this site belongs to Kindline Care Foundation unless stated otherwise.</p>
    <h3>Donations</h3><p>Online giving may operate in demo mode until payment setup is complete; demo submissions move no money. Bank transfers go directly to the Foundation account shown on the Donate page. Please contact <a href="mailto:${esc(s.contact_email)}">${esc(s.contact_email)}</a> about any donation.</p>
    <h3>Accuracy</h3><p>We work to keep information current but cannot guarantee completeness. Programme details may change.</p>`}
    </div></div></section>`;
    return layout(env,s,{title:priv?'Privacy':'Terms',path,body});
  }
  return null;
}

const ADMIN_NAV = [['/admin','Dashboard','grid'],['/admin/content','Site Content','file'],['/admin/programmes','Programmes','book'],['/admin/news','News','spark'],['/admin/partners','Partners','users'],['/admin/impact','Impact','heart'],['/admin/images','Images','img'],['/admin/submissions','Submissions','inbox'],['/admin/donations','Donations','money'],['/admin/subscribers','Subscribers','mail'],['/admin/users','Admins','lock'],['/admin/account','Account Settings','shield'],['/admin/export','Export','arrow']];
function adminLayout(s, session, title, body, path='/admin'){
  const nav = ADMIN_NAV.map(([h,l,ic])=>`<a href="${h}"${path===h||(h!=='/admin'&&path.startsWith(h+'/'))?' aria-current="page"':''}>${icon(ic)}${l}</a>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><meta name="theme-color" content="#7e2a5f"><meta name="app-version" content="${VERSION}"><title>${esc(title)} · Kindline Admin</title><link rel="icon" href="/logo-mark.png"><link rel="manifest" href="/manifest.webmanifest"><style>${CSS}</style></head><body>
<a class="skip" href="#admin-main">Skip to content</a>
<div class="adminShell"><aside class="adminSide">
<div class="fbrand"><img src="/logo-mark.png" alt="" width="56" height="56"><span><span class="wm">Kindline Care</span><small>ADMIN CMS</small></span></div>
<nav aria-label="Admin">${nav}</nav>
<div class="who"><span>${esc(session?.email||'')}</span>
<form method="post" action="/admin/logout"><button type="submit">Log out</button></form></div>
</aside><main class="adminMain" id="admin-main"><div class="eyebrow">Kindline Admin</div><h1>${esc(title)}</h1>${body}</main></div>
${SCRIPT}</body></html>`;
}
const csrfField = (env,session) => `<input type="hidden" name="_csrf" value="${csrfFor(env,session)}">`;
async function checkCsrf(env, session, form){ return safeEqual(form.get('_csrf')||'', csrfFor(env,session)); }

async function adminPage(env, s, session, path, url){
  const msg = url.searchParams.get('msg') ? `<div class="ok" style="margin-bottom:20px" data-toast="${esc(url.searchParams.get('msg'))}" data-toast-once>${esc(url.searchParams.get('msg'))}</div>` : '';
  if(path==='/admin'){
    const counts = {};
    for (const [k,q] of [['programmes','SELECT COUNT(*) n FROM programmes'],['news','SELECT COUNT(*) n FROM news'],['submissions',"SELECT COUNT(*) n FROM submissions WHERE status='new'"],['volunteers',"SELECT COUNT(*) n FROM submissions WHERE type='volunteer'"],['donations','SELECT COUNT(*) n FROM donations'],['subscribers',"SELECT COUNT(*) n FROM subscribers WHERE status='active'"]]){
      const r = await env.DB.prepare(q).first(); counts[k]=r?r.n:0;
    }
    const recent = await env.DB.prepare('SELECT * FROM submissions ORDER BY created_at DESC LIMIT 8').all();
    const labels={programmes:'Programmes',news:'News posts',submissions:'New submissions',volunteers:'Volunteers',donations:'Donations',subscribers:'Subscribers'};
    const body = msg + `<p class="lead">All features unlocked — no plan gates. Manage the whole site from here.</p>
    <div class="statGrid">${Object.entries(counts).map(([k,v],i)=>`<div class="stat" style="border-top-color:${ACCENTS[i%4]}"><b>${v}</b><span>${labels[k]||k}</span></div>`).join('')}</div>
    <h2 class="sec" style="font-size:30px">Recent submissions</h2>
    <div class="tableWrap"><div class="tableWrap"><table><tr><th>When</th><th>Type</th><th>Name</th><th>Email</th><th>Status</th></tr>
    ${(recent.results||[]).map(r=>`<tr><td>${fmtDate(r.created_at)}</td><td>${esc(r.type)}</td><td>${esc(r.name)}</td><td>${esc(r.email)}</td><td><span class="badge">${esc(r.status)}</span></td></tr>`).join('')||'<tr><td colspan="5">None yet — new contact and volunteer messages will appear here.</td></tr>'}</table></div>
    <div class="row"><a class="btn" href="/admin/news/new">Add news ${icon('arrow')}</a><a class="btn blue" href="/">View site</a><a class="btn alt" href="/admin/images">Update photos</a></div>`;
    return adminLayout(s,session,'Dashboard',body,path);
  }
  if(path==='/admin/content'){
    const fields = Object.keys(SEED_SETTINGS);
    const body = msg + `<form method="post" action="/admin/content">${csrfField(env,session)}
    ${fields.map(k=>`<div class="field"><label>${esc(k)}</label>${String(s[k]).length>90?`<textarea name="${k}" rows="4">${esc(s[k])}</textarea>`:`<input name="${k}" value="${esc(s[k])}">`}</div>`).join('')}
    <button class="btn" type="submit">Save content</button></form>`;
    return adminLayout(s,session,'Site Content & Settings',body,path);
  }
  if(path==='/admin/programmes' || path.startsWith('/admin/programmes/')){
    const id = path.split('/')[3];
    if(id==='new' || (id && /^\d+$/.test(id))){
      const p = id==='new' ? {} : await env.DB.prepare('SELECT * FROM programmes WHERE id=?').bind(id).first() || {};
      const body = msg + `<form method="post" action="/admin/programmes/save">${csrfField(env,session)}<input type="hidden" name="id" value="${esc(p.id||'')}">
      <div class="field"><label>Title</label><input name="title" required value="${esc(p.title||'')}"></div>
      <div class="field"><label>Subtitle</label><input name="subtitle" value="${esc(p.subtitle||'')}"></div>
      <div class="field"><label>Summary</label><textarea name="summary" rows="3">${esc(p.summary||'')}</textarea></div>
      <div class="field"><label>Body</label><textarea name="body" rows="8">${esc(p.body||'')}</textarea></div>
      <div class="field"><label>Image URL (or upload in Images)</label><input name="image" value="${esc(p.image||'')}"></div>
      <div class="field"><label>Sort order</label><input name="sort" type="number" value="${esc(p.sort??0)}"></div>
      <div class="field"><label><input type="checkbox" name="active" value="1" style="width:auto" ${p.active===0?'':'checked'}> Active / visible</label></div>
      <button class="btn" type="submit">Save programme</button></form>`;
      return adminLayout(s,session,id==='new'?'New Programme':'Edit Programme',body,path);
    }
    const rows = await env.DB.prepare('SELECT * FROM programmes ORDER BY sort').all();
    const body = msg + `<p><a class="btn" href="/admin/programmes/new">Add programme</a></p>
    <div class="tableWrap"><table><tr><th>Title</th><th>Active</th><th></th><th></th></tr>
    ${(rows.results||[]).map(p=>`<tr><td><strong>${esc(p.title)}</strong><br><span class="mut small">/programmes/${esc(p.slug)}</span></td><td>${p.active?'Yes':'No'}</td>
    <td><a href="/admin/programmes/${p.id}">Edit</a></td>
    <td><form method="post" action="/admin/programmes/delete" data-confirm="Delete this programme?">${csrfField(env,session)}<input type="hidden" name="id" value="${p.id}"><button class="dangerBtn">Delete</button></form></td></tr>`).join('')}</table></div>`;
    return adminLayout(s,session,'Programmes',body,path);
  }
  if(path==='/admin/news' || path.startsWith('/admin/news/')){
    const id = path.split('/')[3];
    if(id==='new' || (id && /^\d+$/.test(id))){
      const n = id==='new' ? {} : await env.DB.prepare('SELECT * FROM news WHERE id=?').bind(id).first() || {};
      const body = msg + `<form method="post" action="/admin/news/save">${csrfField(env,session)}<input type="hidden" name="id" value="${esc(n.id||'')}">
      <div class="field"><label>Title</label><input name="title" required value="${esc(n.title||'')}"></div>
      <div class="field"><label>Category</label><input name="category" value="${esc(n.category||'Update')}"></div>
      <div class="field"><label>Excerpt</label><textarea name="excerpt" rows="2">${esc(n.excerpt||'')}</textarea></div>
      <div class="field"><label>Body</label><textarea name="body" rows="10">${esc(n.body||'')}</textarea></div>
      <div class="field"><label>Image URL</label><input name="image" value="${esc(n.image||'')}"></div>
      <div class="field"><label><input type="checkbox" name="published" value="1" style="width:auto" ${n.published===0?'':'checked'}> Published</label></div>
      <button class="btn" type="submit">Save news</button></form>`;
      return adminLayout(s,session,id==='new'?'New News Post':'Edit News Post',body,path);
    }
    const rows = await env.DB.prepare('SELECT * FROM news ORDER BY created_at DESC').all();
    const body = msg + `<p><a class="btn" href="/admin/news/new">Add news</a></p>
    <div class="tableWrap"><table><tr><th>Title</th><th>Category</th><th>Published</th><th></th><th></th></tr>
    ${(rows.results||[]).map(n=>`<tr><td><strong>${esc(n.title)}</strong><br><span class="mut small">/news/${esc(n.slug)}</span></td><td>${esc(n.category)}</td><td>${n.published?'Yes':'No'}</td>
    <td><a href="/admin/news/${n.id}">Edit</a></td>
    <td><form method="post" action="/admin/news/delete" data-confirm="Delete this post?">${csrfField(env,session)}<input type="hidden" name="id" value="${n.id}"><button class="dangerBtn">Delete</button></form></td></tr>`).join('')}</table></div>`;
    return adminLayout(s,session,'News',body,path);
  }
  if(path==='/admin/partners'){
    const rows = await env.DB.prepare('SELECT * FROM partners ORDER BY slot').all();
    const body = msg + `<p class="mut">Six partner logo slots. Slots without a logo/name stay hidden on the public site.</p>` +
    (rows.results||[]).map(p=>`<form method="post" action="/admin/partners/save" enctype="multipart/form-data" class="formCard" style="padding:26px;margin-bottom:18px">${csrfField(env,session)}
    <input type="hidden" name="slot" value="${p.slot}"><h3 style="margin-top:0">Partner slot ${p.slot}</h3>
    ${p.logo?`<img src="${esc(p.logo)}" alt="" style="height:64px;object-fit:contain" width="240" height="64"><label style="font-weight:600"><input type="checkbox" name="remove_logo" value="1" style="width:auto"> Remove logo</label>`:''}
    <div class="field"><label>Name</label><input name="name" value="${esc(p.name)}"></div>
    <div class="field"><label>Description</label><input name="description" value="${esc(p.description)}"></div>
    <div class="field"><label>Website URL</label><input name="url" value="${esc(p.url)}"></div>
    <div class="field"><label>Upload logo</label><input type="file" name="logo" accept="image/*"></div>
    <button class="btn" type="submit">Save slot ${p.slot}</button></form>`).join('');
    return adminLayout(s,session,'Partners',body,path);
  }
  if(path==='/admin/impact'){
    const [stats,stories] = await Promise.all([
      env.DB.prepare('SELECT * FROM impact_stats ORDER BY sort').all(),
      env.DB.prepare('SELECT * FROM stories ORDER BY created_at DESC').all()]);
    const body = msg + `<h2>Impact stats</h2><p class="mut">Only add verified figures — nothing is shown publicly until you add it here.</p>
    <div class="tableWrap"><table><tr><th>Value</th><th>Label</th><th>Description</th><th></th></tr>
    ${(stats.results||[]).map(st=>`<tr><td><strong>${esc(st.value)}</strong></td><td>${esc(st.label)}</td><td>${esc(st.description)}</td>
    <td><form method="post" action="/admin/impact/delete-stat">${csrfField(env,session)}<input type="hidden" name="id" value="${st.id}"><button class="dangerBtn">Delete</button></form></td></tr>`).join('')}</table>
    <form method="post" action="/admin/impact/add-stat" class="formCard" style="padding:26px;margin:20px 0">${csrfField(env,session)}
    <div class="field"><label>Value (e.g. 300+)</label><input name="value" required></div>
    <div class="field"><label>Label</label><input name="label" required></div>
    <div class="field"><label>Description</label><input name="description"></div>
    <button class="btn" type="submit">Add stat</button></form>
    <h2>Impact stories</h2>
    <div class="tableWrap"><table><tr><th>Title</th><th>Author</th><th>Published</th><th></th></tr>
    ${(stories.results||[]).map(st=>`<tr><td>${esc(st.title)}</td><td>${esc(st.author)}</td><td>${st.published?'Yes':'No'}</td>
    <td><form method="post" action="/admin/impact/delete-story">${csrfField(env,session)}<input type="hidden" name="id" value="${st.id}"><button class="dangerBtn">Delete</button></form></td></tr>`).join('')}</table>
    <form method="post" action="/admin/impact/add-story" class="formCard" style="padding:26px;margin-top:20px">${csrfField(env,session)}
    <div class="field"><label>Title</label><input name="title" required></div>
    <div class="field"><label>Story</label><textarea name="body" rows="5"></textarea></div>
    <div class="field"><label>Author / name</label><input name="author"></div>
    <div class="field"><label>Author role</label><input name="author_role" placeholder="e.g. WESAP Beneficiary"></div>
    <div class="field"><label>Image URL</label><input name="image"></div>
    <button class="btn" type="submit">Add story</button></form>`;
    return adminLayout(s,session,'Impact',body,path);
  }
  if(path==='/admin/images'){
    const rows = await env.DB.prepare('SELECT * FROM images').all();
    const map = Object.fromEntries((rows.results||[]).map(r=>[r.slot,r.url]));
    const body = msg + `<p class="mut">Upload a photo per slot, or remove it to fall back to the default. Uploads are stored in Cloudflare R2.</p>` +
    IMAGE_SLOTS.map(([slot,label,def])=>`<form method="post" action="/admin/images/save" enctype="multipart/form-data" class="formCard" style="padding:26px;margin-bottom:18px">${csrfField(env,session)}
    <input type="hidden" name="slot" value="${slot}"><h3 style="margin-top:0">${esc(label)}</h3>
    <img src="${esc(map[slot]||def)}" alt="${esc(label)}" style="max-width:340px;width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:14px" width="680" height="510">
    <p class="small mut">${map[slot]?'Custom photo uploaded.':'Using default photo.'}</p>
    <div class="field"><label>Upload new photo</label><input type="file" name="photo" accept="image/*"></div>
    ${map[slot]?`<label style="font-weight:600"><input type="checkbox" name="remove" value="1" style="width:auto"> Remove photo (use default)</label><br>`:''}
    <button class="btn" type="submit" style="margin-top:10px">Save ${esc(label)}</button></form>`).join('');
    return adminLayout(s,session,'Images',body,path);
  }
  if(path==='/admin/submissions'){
    const rows = await env.DB.prepare('SELECT * FROM submissions ORDER BY created_at DESC LIMIT 200').all();
    const body = msg + `<div class="tableWrap"><table><tr><th>When</th><th>Type</th><th>Name / Email / Phone</th><th>Message</th><th>Status</th><th></th></tr>
    ${(rows.results||[]).map(r=>`<tr><td>${fmtDate(r.created_at)}</td><td>${esc(r.type)}</td>
    <td><strong>${esc(r.name)}</strong><br>${esc(r.email)}<br>${esc(r.phone)}<br><span class="mut small">${esc(r.extra)}</span></td>
    <td>${r.subject?`<strong>${esc(r.subject)}</strong><br>`:''}${esc(r.message)}</td><td>${esc(r.status)}</td>
    <td><form method="post" action="/admin/submissions/status">${csrfField(env,session)}<input type="hidden" name="id" value="${r.id}">
    <select name="status"><option ${r.status==='new'?'selected':''}>new</option><option ${r.status==='read'?'selected':''}>read</option><option ${r.status==='replied'?'selected':''}>replied</option><option ${r.status==='approved'?'selected':''}>approved</option><option ${r.status==='rejected'?'selected':''}>rejected</option></select>
    <button class="btn blue" style="padding:8px 16px;margin-top:6px" type="submit">Save</button></form></td></tr>`).join('')||'<tr><td colspan="6">None yet.</td></tr>'}</table></div>`;
    return adminLayout(s,session,'Submissions & Volunteers',body,path);
  }
  if(path==='/admin/donations'){
    const rows = await env.DB.prepare('SELECT * FROM donations ORDER BY created_at DESC LIMIT 200').all();
    const body = msg + `<p class="mut">Demo donations are labelled and excluded from real totals. Live giving starts once Lenco keys are set as Worker secrets.</p>
    <div class="tableWrap"><table><tr><th>When</th><th>Reference</th><th>Donor</th><th>Amount</th><th>Status</th></tr>
    ${(rows.results||[]).map(d=>`<tr><td>${fmtDate(d.created_at)}</td><td>${esc(d.reference)}</td>
    <td><strong>${esc(d.donor_name)}</strong><br>${esc(d.donor_email)}<br>${esc(d.donor_phone)}</td>
    <td>${esc(d.currency)} ${esc(d.amount)}</td><td><span class="badge ${d.status==='demo'?'demo':''}">${esc(d.status)}</span></td></tr>`).join('')||'<tr><td colspan="5">None yet.</td></tr>'}</table></div>`;
    return adminLayout(s,session,'Donations',body,path);
  }
  if(path==='/admin/subscribers'){
    const rows = await env.DB.prepare('SELECT * FROM subscribers ORDER BY created_at DESC LIMIT 500').all();
    const body = msg + `<div class="tableWrap"><table><tr><th>Email</th><th>Name</th><th>Status</th><th>Since</th><th></th></tr>
    ${(rows.results||[]).map(r=>`<tr><td>${esc(r.email)}</td><td>${esc(r.name)}</td><td>${esc(r.status)}</td><td>${fmtDate(r.created_at)}</td>
    <td><form method="post" action="/admin/subscribers/toggle">${csrfField(env,session)}<input type="hidden" name="id" value="${r.id}"><button class="linkBtn">${r.status==='active'?'Unsubscribe':'Reactivate'}</button></form></td></tr>`).join('')||'<tr><td colspan="5">None yet.</td></tr>'}</table></div>`;
    return adminLayout(s,session,'Newsletter Subscribers',body,path);
  }
  if(path==='/admin/users'){
    const rows = await env.DB.prepare('SELECT id,email,name,role,created_at FROM admins ORDER BY id').all();
    const body = msg + `<div class="tableWrap"><table><tr><th>Email</th><th>Name</th><th>Role</th><th>Since</th><th></th></tr>
    ${(rows.results||[]).map(r=>`<tr><td>${esc(r.email)}</td><td>${esc(r.name)}</td><td>${esc(r.role)}</td><td>${fmtDate(r.created_at)}</td>
    <td>${r.email!==session.email?`<form method="post" action="/admin/users/delete" data-confirm="Remove this admin?">${csrfField(env,session)}<input type="hidden" name="id" value="${r.id}"><button class="dangerBtn">Remove</button></form>`:''}</td></tr>`).join('')}</table>
    <form method="post" action="/admin/users/add" class="formCard" style="padding:26px;margin-top:24px">${csrfField(env,session)}
    <h3 style="margin-top:0">Add administrator</h3>
    <div class="field"><label>Email</label><input name="email" type="email" required></div>
    <div class="field"><label>Name</label><input name="name"></div>
    <div class="field"><label>Temporary password — at least 12 characters (share securely; they should change it in Account Settings)</label><input name="password" type="password" required minlength="12" autocomplete="new-password"></div>
    <button class="btn" type="submit">Add admin</button></form>
    <div class="formCard" style="padding:26px;margin-top:24px">
    <h3 style="margin-top:0">Your own email &amp; password</h3>
    <p class="mut" style="margin-top:0">Each administrator manages their own sign-in email and password — nobody can change another admin's credentials here.</p>
    <a class="btn blue" href="/admin/account">Open Account Settings ${icon('arrow')}</a></div>`;
    return adminLayout(s,session,'Administrators',body,path);
  }
  if(path==='/admin/account'){
    const admin = await env.DB.prepare('SELECT email,name,role,created_at FROM admins WHERE email=?').bind(session.email).first();
    return accountPage(env,s,session,admin,{msg:url.searchParams.get('msg')||''});
  }
  return null;
}

// Account Settings (v1.3.0): self-service sign-in email + password for the
// signed-in admin only. Errors re-render with the email fields preserved and
// every password field blank.
function accountPage(env, s, session, admin, {msg='', error='', newEmail='', confirmEmail=''}={}){
  const banner = error
    ? `<div class="notice" role="alert" style="margin-bottom:20px"><strong>Not saved.</strong> ${esc(error)}</div>`
    : msg ? `<div class="ok" style="margin-bottom:20px" data-toast="${esc(msg)}" data-toast-once>${esc(msg)}</div>` : '';
  const body = banner + `
  <p class="lead">You are signed in as <strong>${esc(session.email)}</strong>${admin?.name?` (${esc(admin.name)})`:''} · role: ${esc(admin?.role||'admin')}${admin?.created_at?` · admin since ${fmtDate(admin.created_at)}`:''}.</p>
  <form method="post" action="/admin/account/email" class="formCard" style="padding:26px;margin-bottom:24px" data-confirm="Change your sign-in email? You will be signed out everywhere and must sign in again with the new email.">${csrfField(env,session)}
  <h3 style="margin-top:0">Change sign-in email</h3>
  <p class="mut" style="margin-top:0">The change takes effect <strong>immediately</strong> and <strong>no verification email is sent</strong> — so type the new address carefully. You will be signed out on every device and must sign in again with the new email and your current password. Your old email will stop working straight away.</p>
  <div class="field"><label>Current email</label><input type="email" value="${esc(session.email)}" disabled autocomplete="username"></div>
  <div class="field"><label>New email</label><input name="new_email" type="email" required maxlength="254" value="${esc(newEmail)}" autocomplete="email" placeholder="you@example.org"></div>
  <div class="field"><label>Confirm new email</label><input name="confirm_email" type="email" required maxlength="254" value="${esc(confirmEmail)}" autocomplete="email" placeholder="Type the new email again"></div>
  <div class="field"><label>Current password (required to confirm it is you)</label><input name="current_password" type="password" required autocomplete="current-password"></div>
  <button class="btn" type="submit">Change email &amp; sign me out</button></form>
  <form method="post" action="/admin/account/password" class="formCard" style="padding:26px">${csrfField(env,session)}
  <h3 style="margin-top:0">Change password</h3>
  <p class="mut" style="margin-top:0">Use at least 12 characters — a few words plus a number or symbol works well. Changing your password signs out every other session; this browser stays signed in.</p>
  <div class="field"><label>Current password</label><input name="current_password" type="password" required autocomplete="current-password"></div>
  <div class="field"><label>New password</label><input name="new_password" type="password" required minlength="12" autocomplete="new-password"></div>
  <div class="field"><label>Confirm new password</label><input name="confirm_password" type="password" required minlength="12" autocomplete="new-password"></div>
  <button class="btn blue" type="submit">Change password</button></form>`;
  return adminLayout(s,session,'Account Settings',body,'/admin/account');
}

async function uploadImage(env, file, prefix){
  if(!file || typeof file === 'string' || !file.size) return null;
  if(file.size > 8*1024*1024){ const e=new Error('Image too large (max 8MB)'); e.user=true; throw e; }
  const buf = new Uint8Array(await file.arrayBuffer());
  const ascii = (a,b) => String.fromCharCode(...buf.slice(a,b));
  const isPng = buf.length>8 && buf[0]===0x89 && ascii(1,4)==='PNG' && buf[4]===0x0d && buf[5]===0x0a && buf[6]===0x1a && buf[7]===0x0a;
  const isJpg = buf.length>3 && buf[0]===0xff && buf[1]===0xd8 && buf[2]===0xff;
  const isWebp = buf.length>12 && ascii(0,4)==='RIFF' && ascii(8,12)==='WEBP';
  const isGif = buf.length>6 && (ascii(0,6)==='GIF87a' || ascii(0,6)==='GIF89a');
  if(!isPng && !isJpg && !isWebp && !isGif){ const e=new Error('Only PNG, JPEG, WebP or GIF images are allowed'); e.user=true; throw e; }
  const ext = isPng?'png':isJpg?'jpg':isWebp?'webp':'gif';
  const contentType = isPng?'image/png':isJpg?'image/jpeg':isWebp?'image/webp':'image/gif'; // sniffed, never file.type
  const key = `${prefix}/${Date.now()}-${randomBytes(8).toString('hex')}.${ext}`;
  await env.UPLOADS.put(key, buf, {httpMetadata:{contentType}});
  return '/uploads/'+key;
}

const SEC_HEADERS = {
  'x-content-type-options':'nosniff','x-frame-options':'DENY','referrer-policy':'strict-origin-when-cross-origin',
  'strict-transport-security':'max-age=31536000; includeSubDomains',
  'permissions-policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'content-security-policy':"default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
};
const html = (body, status=200, extra={}) => new Response(body, {status, headers:{
  'content-type':'text/html; charset=utf-8','cache-control':'no-store', ...SEC_HEADERS, ...extra}});
const redirect = (to, extra={}) => new Response(null,{status:303,headers:{location:to,'cache-control':'no-store',...SEC_HEADERS,...extra}});
const json = (obj,status=200,extra={}) => new Response(JSON.stringify(obj),{status,headers:{'content-type':'application/json','cache-control':'no-store',...SEC_HEADERS,...extra}});
function alertError(env, ctx, path, e){
  console.error('kindline error', path, e && e.stack || e);
  if (env.ALERT_WEBHOOK_URL && ctx && ctx.waitUntil){
    ctx.waitUntil(fetch(env.ALERT_WEBHOOK_URL,{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({service:'kindline',version:VERSION,path,error:String(e&&e.message||e).slice(0,500),at:now()}),
      signal:AbortSignal.timeout(3000)}).catch(()=>{}));
  }
}
const tooMany = (retry, asJson=false) => asJson
  ? json({ok:false,error:'too many requests'},429,{'retry-after':String(retry)})
  : html(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Too many requests | Kindline Care Foundation</title><style>${CSS}</style></head><body><main class="wrap" style="padding:72px 24px"><h1 class="sec">Too many requests</h1><p class="lead">Please wait a moment and try again.</p><p><a class="btn" href="/">Back home</a></p></main></body></html>`,429,{'retry-after':String(retry)});

export default {
  async fetch(req, env, ctx){
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/,'') || '/';
    try{
      // Fast paths: no seed/settings work where it is not needed.
      if(path==='/api/health' || path==='/status'){
        let dbOk = true;
        try{ await env.DB.prepare('SELECT 1 AS ok').first(); }catch{ dbOk = false; }
        if(path==='/api/health') return json({ok:dbOk,version:VERSION,env:env.APP_ENV||'production',donations:env.LENCO_SECRET_KEY?'live':'demo',db:dbOk?'ok':'error'}, dbOk?200:503);
        const body = pagehead('Status','Site status','Live health of kindlinecare.org.') + `<section><div class="wrap" style="max-width:760px">
        <div class="${dbOk?'ok':'notice'}">${successTick}<p style="text-align:center;margin:8px 0 0"><strong>${dbOk?'All systems operational':'Database check failed'}</strong></p></div>
        <div class="tableWrap" style="margin-top:26px"><table>
        <tr><th>Version</th><td>${VERSION}</td></tr>
        <tr><th>Environment</th><td>${esc(env.APP_ENV||'production')}</td></tr>
        <tr><th>Database</th><td>${dbOk?'OK':'Unavailable'}</td></tr>
        <tr><th>Online donations</th><td>${env.LENCO_SECRET_KEY?'Live':'Demo mode (bank transfer live)'}</td></tr>
        <tr><th>Checked</th><td>${fmtDate(now())}</td></tr>
        </table></div><p><a class="btn" href="/">Back home</a></p></div></section>`;
        return html(layout(env,{...SEED_SETTINGS},{title:'Status',path,body,noindex:true}), dbOk?200:503);
      }
      if(path==='/robots.txt') return new Response('User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: https://kindlinecare.org/sitemap.xml\n',{headers:{'content-type':'text/plain','cache-control':'public, max-age=86400, stale-while-revalidate=604800',...SEC_HEADERS}});
      if(path==='/sitemap.xml'){
        const [progs,news] = await Promise.all([
          env.DB.prepare('SELECT slug FROM programmes WHERE active=1').all(),
          env.DB.prepare('SELECT slug FROM news WHERE published=1').all()]);
        const urls = ['/','/about','/programmes','/impact','/partners','/news','/get-involved','/volunteer','/donate','/contact','/privacy','/terms','/status',
          ...(progs.results||[]).map(p=>'/programmes/'+p.slug), ...(news.results||[]).map(n=>'/news/'+n.slug)];
        return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(u=>`<url><loc>https://kindlinecare.org${u}</loc></url>`).join('')}</urlset>`,
          {headers:{'content-type':'application/xml','cache-control':'public, max-age=300, stale-while-revalidate=3600',...SEC_HEADERS}});
      }
      if((req.method==='GET'||req.method==='HEAD') && !path.startsWith('/uploads/') && /\.(?:css|js|png|jpe?g|webp|gif|svg|ico|woff2?|webmanifest|txt)$/i.test(path)){
        const asset = await env.ASSETS.fetch(req);
        if(asset.status===404) return new Response('Not found',{status:404,headers:{'cache-control':'no-store',...SEC_HEADERS}});
        const headers = new Headers(asset.headers);
        for (const [k,v] of Object.entries(SEC_HEADERS)) headers.set(k,v);
        if(path==='/manifest.webmanifest') headers.set('content-type','application/manifest+json');
        if(path==='/sw.js') headers.set('cache-control','no-cache');
        else if(url.searchParams.has('v')) headers.set('cache-control','public, max-age=31536000, immutable');
        else headers.set('cache-control','public, max-age=86400, stale-while-revalidate=604800');
        return new Response(asset.body,{status:asset.status,headers});
      }
      if(path.startsWith('/uploads/')){
        const obj = await env.UPLOADS.get(path.slice('/uploads/'.length));
        if(!obj) return new Response('Not found',{status:404,headers:{'cache-control':'no-store',...SEC_HEADERS}});
        return new Response(obj.body,{headers:{'content-type':obj.httpMetadata?.contentType||'application/octet-stream','cache-control':'public, max-age=31536000, immutable',...SEC_HEADERS,'content-security-policy':"default-src 'none'; sandbox"}});
      }
      // Lenco webhook: HMAC verified, idempotent by reference
      if(path==='/webhooks/lenco' && req.method==='POST'){
        const retry = rateLimit(req,'webhook',120,60000);
        if(retry) return tooMany(retry,true);
        const raw = await req.text();
        if(!env.LENCO_WEBHOOK_SECRET) return json({ok:false,error:'webhook not configured'},501);
        const sig = req.headers.get('x-lenco-signature') || '';
        const expect = createHmac('sha256', env.LENCO_WEBHOOK_SECRET).update(raw).digest('hex');
        if(!safeEqual(sig, expect)) return json({ok:false,error:'bad signature'},401);
        let data={}; try{ data=JSON.parse(raw); }catch{ return json({ok:false},400); }
        const ref = data.reference || data.data?.reference;
        const rawStatus = String(data.status || data.data?.status || '').toLowerCase();
        const KNOWN = {successful:'successful',success:'successful',failed:'failed',failure:'failed',pending:'pending',processing:'pending',cancelled:'cancelled',canceled:'cancelled',reversed:'reversed'};
        if(!ref || !KNOWN[rawStatus]) return json({ok:true,ignored:true});
        await env.DB.prepare('UPDATE donations SET status=? WHERE reference=?').bind(KNOWN[rawStatus], ref).run();
        return json({ok:true});
      }

      await ensureSeed(env);
      const s = await settings(env);

      if(req.method==='POST' && ['/contact','/volunteer','/subscribe','/donate'].includes(path)){
        if(!originOk(req)) return html(layout(env,s,{title:'Blocked',path,body:pagehead('Security','Request blocked','Cross-site form submissions are not accepted.')}),403);
        const bucket = path==='/subscribe' ? 'subscribe' : path==='/donate' ? 'donate' : 'forms';
        const retry = rateLimit(req,bucket,10,60000);
        if(retry) return tooMany(retry);
        const form = await req.formData();
        const g = k => String(form.get(k)||'').trim().slice(0,4000);
        const bot = !!g('website'); // honeypot: pretend success, insert nothing
        if(path==='/subscribe'){
          const email = g('email').toLowerCase();
          if(!bot && !EMAIL_RE.test(email)) return html(layout(env,s,{title:'Subscribe',path,body:pagehead('Newsletter','Please check your email','That email address does not look valid.')}),400);
          if(!bot) await env.DB.prepare("INSERT INTO subscribers(email,status) VALUES(?,'active') ON CONFLICT(email) DO UPDATE SET status='active'").bind(email).run();
          return html(layout(env,s,{title:'Subscribed',path,body:pagehead('Newsletter','You are subscribed','Thank you — updates from Kindline Care Foundation will land in your inbox.')+`<section><div class="wrap" data-clear-form="/subscribe" data-toast="You are subscribed — thank you.">${successTick}<p style="text-align:center"><a class="btn" href="/">Back home</a></p></div></section>`}));
        }
        if(path==='/donate'){
          const amount = Math.round(Number(g('amount'))*100)/100;
          const currency = (g('currency')||'ZMW').toUpperCase();
          const email = g('email').toLowerCase();
          if(!bot && (!isFinite(amount) || amount<=0 || amount>1000000 || !['ZMW','USD','GBP','EUR','ZAR'].includes(currency) || !g('name') || !EMAIL_RE.test(email)))
            return html(layout(env,s,{title:'Donate',path,body:pagehead('Donate','Please check the form','A name, valid email, supported currency and an amount above zero (maximum 1,000,000) are required.')}),400);
          const idem = g('idempotency') || null;
          if(!bot && idem && !/^[A-Za-z0-9._-]{8,128}$/.test(idem))
            return html(layout(env,s,{title:'Donate',path,body:pagehead('Donate','Please check the form','Invalid submission reference — please reload the Donate page and try again.')}),400);
          const existing = (!bot && idem) ? await env.DB.prepare('SELECT reference,amount,currency,donor_email FROM donations WHERE idempotency_key=?').bind(idem).first() : null;
          if(existing && (Math.round(Number(existing.amount)*100)/100 !== amount || String(existing.currency).toUpperCase() !== currency || String(existing.donor_email).toLowerCase() !== email))
            return html(layout(env,s,{title:'Donate',path,body:pagehead('Donate','Duplicate submission','This submission reference was already used with different details. Please reload the Donate page to make a new gift.')}),409);
          const reference = existing?.reference || 'KC-'+Date.now().toString(36).toUpperCase()+'-'+randomBytes(4).toString('hex').toUpperCase();
          if(!bot && !existing) await env.DB.prepare('INSERT INTO donations(reference,donor_name,donor_email,donor_phone,amount,currency,status,gateway,idempotency_key) VALUES(?,?,?,?,?,?,?,?,?)')
            .bind(reference,g('name'),email,g('phone'),amount,currency, env.LENCO_SECRET_KEY?'pending':'demo', env.LENCO_SECRET_KEY?'lenco':'demo', idem).run();
          const demo = !env.LENCO_SECRET_KEY;
          return html(layout(env,s,{title:'Thank you',path,body:pagehead('Donate','Thank you for your care',demo?'Your demo pledge was recorded — no money moved. To give today, please use the bank transfer details on the Donate page.':'Your donation was recorded as pending confirmation.')+`<section><div class="wrap" data-clear-form="/donate" data-toast="Thank you for your care.">${successTick}<div class="ok">Reference: <strong>${esc(reference)}</strong> · ${esc(currency)} ${esc(amount.toFixed(2))} ${demo?'<span class="badge demo">DEMO</span>':''}</div><p style="margin-top:20px"><a class="btn" href="/donate">Back to Donate</a></p></div></section>`}));
        }
        const type = path==='/volunteer' ? 'volunteer' : 'contact';
        if(!bot && (!g('name') || !EMAIL_RE.test(g('email'))))
          return html(layout(env,s,{title:'Contact',path,body:pagehead('Contact','Please check the form','A name and valid email are required.')}),400);
        if(!bot){
          const extra = type==='volunteer' ? [g('location')&&'Location: '+g('location'), g('skills')&&'Skills: '+g('skills'), g('availability')&&'Availability: '+g('availability')].filter(Boolean).join(' · ') : '';
          await env.DB.prepare('INSERT INTO submissions(type,name,email,phone,subject,message,extra) VALUES(?,?,?,?,?,?,?)')
            .bind(type,g('name'),g('email'),g('phone'),g('subject'),g('message'),extra).run();
        }
        return html(layout(env,s,{title:'Thank you',path,body:pagehead(type==='volunteer'?'Volunteer':'Contact','Thank you — message received','We will get back to you soon.')+`<section><div class="wrap" data-clear-form="${path}" data-toast="Thank you — message received.">${successTick}<p style="text-align:center"><a class="btn" href="/">Back home</a></p></div></section>`}));
      }

      // Admin auth
      if(path==='/admin/login'){
        if(req.method==='POST'){
          if(!originOk(req)) return html(loginPage(s,'','Request blocked.'),403);
          const retry = rateLimit(req,'login',10,15*60000);
          if(retry) return tooMany(retry);
          const form = await req.formData();
          const email = String(form.get('email')||'').trim().toLowerCase();
          const admin = await env.DB.prepare('SELECT * FROM admins WHERE email=?').bind(email).first();
          const passwordOk = verifyPassword(String(form.get('password')||''), admin ? admin.password_hash : DUMMY_HASH);
          if(admin && passwordOk){
            return redirect('/admin',{'set-cookie':`kc_session=${encodeURIComponent(makeSession(env,email,admin.password_hash))}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=43200`});
          }
          return html(loginPage(s,email,'Incorrect email or password.'),401);
        }
        const notice = url.searchParams.get('notice')==='email-changed'
          ? 'Your sign-in email has been changed and you have been signed out everywhere. Sign in with your new email address and your current password.'
          : '';
        return html(loginPage(s,'','',notice));
      }
      if(path.startsWith('/admin')){
        if(path==='/admin/logout' && req.method==='POST')
          return redirect('/',{'set-cookie':'kc_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'});
        const session = readSession(env, req);
        if(!session) return redirect('/admin/login');
        const sessionAdmin = await env.DB.prepare('SELECT email,password_hash FROM admins WHERE email=?').bind(session.email).first();
        if(!sessionAdmin || !session.pv || !safeEqual(session.pv, pvOf(sessionAdmin.password_hash)))
          return redirect('/admin/login',{'set-cookie':'kc_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'});
        if(path==='/admin/export' && req.method==='GET'){
          const tables=['settings','programmes','news','partners','impact_stats','stories','submissions','subscribers','donations','images'];
          const out={exported_at:now(),version:VERSION};
          for(const t of tables){ const r=await env.DB.prepare(`SELECT * FROM ${t}`).all(); out[t]=r.results; }
          return new Response(JSON.stringify(out,null,2),{headers:{'content-type':'application/json','cache-control':'no-store','content-disposition':'attachment; filename="kindline-export.json"',...SEC_HEADERS}});
        }
        if(req.method==='POST'){
          if(!originOk(req)) return html('Cross-site request blocked',403);
          const form = await req.formData();
          if(!await checkCsrf(env,session,form)) return html('CSRF check failed',403);
          const g=k=>String(form.get(k)||'').trim();
          const done=(to,msg)=>redirect(to+'?msg='+encodeURIComponent(msg));
          try{
            if(path==='/admin/content'){
              const stmts=Object.keys(SEED_SETTINGS).map(k=>env.DB.prepare('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k,g(k)));
              await env.DB.batch(stmts); settingsCache = null; return done('/admin/content','Content saved.');
            }
            if(path==='/admin/programmes/save'){
              const id=g('id'), slug=slugify(g('title'));
              if(id) await env.DB.prepare('UPDATE programmes SET title=?,subtitle=?,summary=?,body=?,image=?,sort=?,active=?,updated_at=CURRENT_TIMESTAMP WHERE id=?')
                .bind(g('title'),g('subtitle'),g('summary'),g('body'),g('image'),Number(g('sort'))||0,form.get('active')?1:0,id).run();
              else await env.DB.prepare('INSERT INTO programmes(slug,title,subtitle,summary,body,image,sort,active) VALUES(?,?,?,?,?,?,?,?)')
                .bind(slug,g('title'),g('subtitle'),g('summary'),g('body'),g('image'),Number(g('sort'))||0,form.get('active')?1:0).run();
              return done('/admin/programmes','Programme saved.');
            }
            if(path==='/admin/programmes/delete'){ await env.DB.prepare('DELETE FROM programmes WHERE id=?').bind(g('id')).run(); return done('/admin/programmes','Programme deleted.'); }
            if(path==='/admin/news/save'){
              const id=g('id');
              if(id) await env.DB.prepare('UPDATE news SET title=?,category=?,excerpt=?,body=?,image=?,published=?,updated_at=CURRENT_TIMESTAMP WHERE id=?')
                .bind(g('title'),g('category'),g('excerpt'),g('body'),g('image'),form.get('published')?1:0,id).run();
              else await env.DB.prepare('INSERT INTO news(slug,title,category,excerpt,body,image,published) VALUES(?,?,?,?,?,?,?)')
                .bind(slugify(g('title'))+'-'+Date.now().toString(36),g('title'),g('category'),g('excerpt'),g('body'),g('image'),form.get('published')?1:0).run();
              return done('/admin/news','News saved.');
            }
            if(path==='/admin/news/delete'){ await env.DB.prepare('DELETE FROM news WHERE id=?').bind(g('id')).run(); return done('/admin/news','News deleted.'); }
            if(path==='/admin/partners/save'){
              const slot=Number(g('slot'));
              let logo=null;
              const cur=await env.DB.prepare('SELECT logo FROM partners WHERE slot=?').bind(slot).first();
              logo = form.get('remove_logo') ? '' : (cur?.logo||'');
              const up=await uploadImage(env,form.get('logo'),'partners');
              if(up) logo=up;
              await env.DB.prepare('UPDATE partners SET name=?,description=?,url=?,logo=? WHERE slot=?').bind(g('name'),g('description'),g('url'),logo,slot).run();
              return done('/admin/partners','Partner slot saved.');
            }
            if(path==='/admin/impact/add-stat'){ await env.DB.prepare('INSERT INTO impact_stats(value,label,description,sort) VALUES(?,?,?,(SELECT COALESCE(MAX(sort),0)+1 FROM impact_stats))').bind(g('value'),g('label'),g('description')).run(); return done('/admin/impact','Stat added.'); }
            if(path==='/admin/impact/delete-stat'){ await env.DB.prepare('DELETE FROM impact_stats WHERE id=?').bind(g('id')).run(); return done('/admin/impact','Stat deleted.'); }
            if(path==='/admin/impact/add-story'){ await env.DB.prepare('INSERT INTO stories(title,body,author,author_role,image) VALUES(?,?,?,?,?)').bind(g('title'),g('body'),g('author'),g('author_role'),g('image')).run(); return done('/admin/impact','Story added.'); }
            if(path==='/admin/impact/delete-story'){ await env.DB.prepare('DELETE FROM stories WHERE id=?').bind(g('id')).run(); return done('/admin/impact','Story deleted.'); }
            if(path==='/admin/images/save'){
              const slot=g('slot');
              if(form.get('remove')) await env.DB.prepare('DELETE FROM images WHERE slot=?').bind(slot).run();
              else { const up=await uploadImage(env,form.get('photo'),'site'); if(up) await env.DB.prepare('INSERT INTO images(slot,url) VALUES(?,?) ON CONFLICT(slot) DO UPDATE SET url=excluded.url,updated_at=CURRENT_TIMESTAMP').bind(slot,up).run(); }
              return done('/admin/images','Image saved.');
            }
            if(path==='/admin/submissions/status'){ await env.DB.prepare('UPDATE submissions SET status=? WHERE id=?').bind(g('status'),g('id')).run(); return done('/admin/submissions','Status saved.'); }
            if(path==='/admin/subscribers/toggle'){
              const r=await env.DB.prepare('SELECT status FROM subscribers WHERE id=?').bind(g('id')).first();
              await env.DB.prepare('UPDATE subscribers SET status=? WHERE id=?').bind(r?.status==='active'?'unsubscribed':'active',g('id')).run();
              return done('/admin/subscribers','Subscriber updated.');
            }
            if(path==='/admin/users/add'){
              const email=g('email').toLowerCase();
              const problem = passwordProblem(form.get('password')||'', email);
              if(!EMAIL_RE.test(email) || problem)
                return done('/admin/users','Admin not added: a valid email and a stronger password are required. '+(problem||''));
              const dupe=await env.DB.prepare('SELECT id FROM admins WHERE email=?').bind(email).first();
              if(dupe) return done('/admin/users','Admin not added: that email is already an administrator.');
              await env.DB.prepare('INSERT INTO admins(email,name,password_hash) VALUES(?,?,?)').bind(email,g('name'),hashPassword(form.get('password'))).run();
              await logAudit(env,session.email,'admin.add',email);
              return done('/admin/users','Admin added.');
            }
            if(path==='/admin/users/delete'){
              const target=await env.DB.prepare('SELECT email FROM admins WHERE id=?').bind(g('id')).first();
              if(!target) return done('/admin/users','That admin no longer exists.');
              if(target.email===session.email) return done('/admin/users','You cannot remove your own admin account.');
              const count=await env.DB.prepare('SELECT COUNT(*) n FROM admins').first();
              if(!count || count.n<=1) return done('/admin/users','The last administrator cannot be removed.');
              await env.DB.prepare('DELETE FROM admins WHERE id=? AND email<>?').bind(g('id'),session.email).run();
              await logAudit(env,session.email,'admin.remove',target.email);
              return done('/admin/users','Admin removed.');
            }
            if(path==='/admin/account/email'){
              const retry = rateLimit(req,'email-change',10,15*60000);
              if(retry) return tooMany(retry);
              const newEmail=String(form.get('new_email')||'').trim().toLowerCase();
              const confirmEmail=String(form.get('confirm_email')||'').trim().toLowerCase();
              const admin=await env.DB.prepare('SELECT email,name,role,created_at,password_hash FROM admins WHERE email=?').bind(session.email).first();
              const fail=(error,status=400)=>html(accountPage(env,s,session,admin,{error,newEmail,confirmEmail}),status);
              if(!admin) return redirect('/admin/login',{'set-cookie':'kc_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'});
              if(newEmail.length>254 || !EMAIL_RE.test(newEmail)) return fail('That new email address does not look valid.');
              if(newEmail!==confirmEmail) return fail('The new email and its confirmation do not match.');
              if(newEmail===session.email) return fail('That is already your sign-in email.');
              if(!verifyPassword(String(form.get('current_password')||''),admin.password_hash))
                return fail('Your current password is incorrect — nothing was changed.',401);
              const dupe=await env.DB.prepare('SELECT id FROM admins WHERE email=?').bind(newEmail).first();
              if(dupe) return fail('That email is already used by another administrator.',409);
              // Rehashing the (verified) current password bumps pv, so every
              // existing session — including this one — is revoked.
              try{
                await env.DB.prepare('UPDATE admins SET email=?,password_hash=? WHERE email=?')
                  .bind(newEmail,hashPassword(form.get('current_password')),session.email).run();
              }catch(e){
                if(/unique|constraint/i.test(String(e&&e.message||e))) return fail('That email is already used by another administrator.',409);
                throw e;
              }
              await logAudit(env,session.email,'admin.email_change',session.email+' -> '+newEmail);
              return redirect('/admin/login?notice=email-changed',{'set-cookie':'kc_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'});
            }
            if(path==='/admin/account/password' || path==='/admin/users/password'){
              const retry = rateLimit(req,'password-change',10,15*60000);
              if(retry) return tooMany(retry);
              // New field names on /admin/account/password; legacy names kept for /admin/users/password.
              const current=String(form.get('current_password') ?? form.get('current') ?? '');
              const next=String(form.get('new_password') ?? form.get('password') ?? '');
              const confirm=form.get('confirm_password');
              const admin=await env.DB.prepare('SELECT email,name,role,created_at,password_hash FROM admins WHERE email=?').bind(session.email).first();
              const fail=(error,status=400)=>html(accountPage(env,s,session,admin,{error}),status);
              if(!admin) return redirect('/admin/login',{'set-cookie':'kc_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'});
              if(!verifyPassword(current,admin.password_hash))
                return fail('Your current password is incorrect — nothing was changed.',401);
              if(confirm!==null && next!==String(confirm)) return fail('The new password and its confirmation do not match.');
              const problem=passwordProblem(next,session.email);
              if(problem) return fail('New password not accepted: '+problem);
              if(next===current) return fail('The new password must be different from your current password.');
              const newHash = hashPassword(next);
              await env.DB.prepare('UPDATE admins SET password_hash=? WHERE email=?').bind(newHash,session.email).run();
              await logAudit(env,session.email,'admin.password_change',session.email);
              // Fresh cookie for this browser; every other session is revoked by the pv change.
              return redirect('/admin/account?msg='+encodeURIComponent('Password changed. Other sessions have been signed out.'),{'set-cookie':`kc_session=${encodeURIComponent(makeSession(env,session.email,newHash))}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=43200`});
            }
          }catch(e){
            if(e && e.user) return html(adminLayout(s,session,'Please check',`<div class="notice">${esc(e.message)}</div><p><a href="/admin">Back to dashboard</a></p>`),400);
            alertError(env,ctx,path,e);
            return html(adminLayout(s,session,'Something went wrong','<div class="notice">The change could not be saved. Please try again.</div><p><a href="/admin">Back to dashboard</a></p>'),500);
          }
          return html('Not found',404);
        }
        const page = await adminPage(env,s,session,path,url);
        if(page) return html(page);
        return html(adminLayout(s,session,'Not found','<p>Page not found.</p>'),404);
      }

      if(path==='/') return html(await homePage(env,s));
      const progMatch = path.match(/^\/programmes\/([a-z0-9-]+)$/);
      if(progMatch){
        const p = await env.DB.prepare('SELECT * FROM programmes WHERE slug=? AND active=1').bind(progMatch[1]).first();
        if(p) return html(layout(env,s,{title:p.title,desc:p.summary,path,body:pagehead(p.subtitle,p.title,p.summary)+`<section><div class="wrap">${p.image?`<div class="detailHero rv"><img src="${esc(p.image)}" alt="${esc(p.title)}" decoding="async" width="1600" height="750"></div>`:''}<div style="max-width:820px"><div class="prose rv">${paras(p.body)}</div><div class="row"><a class="btn" href="/donate">Support this work ${icon('heart')}</a><a class="btn alt" href="/volunteer">Volunteer</a><a class="btn alt" href="/programmes">All programmes</a></div></div></div></section>`}));
      }
      const newsMatch = path.match(/^\/news\/([a-z0-9-]+)$/);
      if(newsMatch){
        const n = await env.DB.prepare('SELECT * FROM news WHERE slug=? AND published=1').bind(newsMatch[1]).first();
        if(n) return html(layout(env,s,{title:n.title,desc:n.excerpt,path,body:pagehead(n.category,n.title,n.excerpt)+`<section><div class="wrap" style="max-width:900px">${n.image?`<div class="detailHero rv"><img src="${esc(n.image)}" alt="${esc(n.title)}" decoding="async" width="1600" height="750"></div>`:''}<div class="prose rv">${paras(n.body)}</div><p class="mut small" style="font-weight:700;letter-spacing:.06em;text-transform:uppercase">${fmtDate(n.created_at)}</p><div class="row"><a class="btn alt" href="/news">All news ${icon('arrow')}</a></div></div></section>`}));
      }
      const page = await simplePage(env,s,path);
      if(page) return html(page);
      return html(layout(env,s,{title:'Not Found',path,body:pagehead('404','Page not found','The page you are looking for does not exist.')+`<section><div class="wrap"><a class="btn" href="/">Back home</a></div></section>`}),404);
    }catch(e){
      alertError(env,ctx,path,e);
      return html(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Something went wrong | Kindline Care Foundation</title><style>${CSS}</style></head><body><main class="wrap" style="padding:72px 24px"><h1 class="sec">Something went wrong</h1><p class="lead">Please try again in a moment. If it keeps happening, email info@kindlinecare.org.</p><p><a class="btn" href="/">Back home</a></p></main></body></html>`,500);
    }
  },
  async scheduled(event, env, ctx){
    await ensureSeed(env);
    const tables=['settings','programmes','news','partners','impact_stats','stories','submissions','subscribers','donations','images'];
    const out={exported_at:now(),version:VERSION};
    for(const t of tables){ const r=await env.DB.prepare(`SELECT * FROM ${t}`).all(); out[t]=r.results; }
    await env.UPLOADS.put(`backups/kindline-${now().slice(0,10)}.json`, JSON.stringify(out), {httpMetadata:{contentType:'application/json'}});
    // Prune backups: keep the newest 14.
    const keys = [];
    let cursor;
    do {
      const page = await env.UPLOADS.list({prefix:'backups/', cursor});
      for (const obj of page.objects) keys.push(obj.key);
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
    keys.sort().reverse();
    for (const key of keys.slice(14)) await env.UPLOADS.delete(key);
  }
};
function loginPage(s,email,error='',notice=''){
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><meta name="theme-color" content="#7e2a5f"><meta name="app-version" content="${VERSION}"><title>Admin Login | Kindline Care Foundation</title>
<link rel="icon" href="/logo-mark.png"><link rel="manifest" href="/manifest.webmanifest"><style>${CSS}</style></head><body>
<a class="skip" href="#main">Skip to content</a>
<div class="loginWrap"><div class="loginBrand"><img class="mark" src="/logo-mark.png" alt="" aria-hidden="true" width="512" height="512">
<div class="fbrand"><img src="/logo-mark.png" alt="" width="56" height="56"><span><span class="wm">Kindline Care</span><small>FOUNDATION</small></span></div>
<div class="eyebrow" style="color:#f5b8d9">Administration</div>
<h1>Restoring dignity.<br>Creating opportunity.</h1>
<p>Sign in to manage programmes, news, partners, photos, submissions and donations — every feature unlocked, no plan gates.</p>
<p class="small" style="color:#d9bcd2">${esc(s.contact_address)} · Serving ${esc(s.service_area)}</p></div>
<main class="loginFormSide" id="main"><div class="loginCard">
<div class="eyebrow">Admin sign in</div><h2 class="sec" style="margin-bottom:24px">Welcome <em>back</em></h2>
${error?`<div class="notice" role="alert" style="margin-bottom:18px">${esc(error)}</div>`:''}
${notice?`<div class="ok" role="status" data-toast="${esc(notice)}" data-toast-once style="margin-bottom:18px">${esc(notice)}</div>`:''}
${loginForm(email)}
<p class="small mut" style="text-align:center;margin-top:20px"><a href="/">← Back to the website</a></p>
</div></main></div>${SCRIPT}</body></html>`;
}
function loginForm(email){
  return `<form method="post" action="/admin/login" class="formCard">
  <div class="field"><label for="login-email">Email</label><input id="login-email" name="email" type="email" required value="${esc(email)}" autocomplete="username" placeholder="admin@kindlinecare.org"></div>
  <div class="field"><label for="login-password">Password</label><input id="login-password" name="password" type="password" required autocomplete="current-password" placeholder="Your password"></div>
  <button class="btn" type="submit" style="width:100%">Sign in ${icon('arrow')}</button></form>`;
}
