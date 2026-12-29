// Kindline Care Foundation — Cloudflare Worker (D1 + R2 + Static Assets)
// v1.0.0 rebuild 29 Dec 2026. No plan gates: every feature unlocked.
import { scryptSync, randomBytes, createHmac, timingSafeEqual } from 'node:crypto';

const VERSION = '1.0.0';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const slugify = s => String(s||'').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80) || 'item';
const now = () => new Date().toISOString();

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

async function ensureSeed(env){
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
function sign(env, data){ return createHmac('sha256', env.SESSION_SECRET || 'dev').update(data).digest('base64url'); }
function makeSession(env, email){
  const payload = Buffer.from(JSON.stringify({email, exp: Date.now()+1000*60*60*12})).toString('base64url');
  return `${payload}.${sign(env,payload)}`;
}
function readSession(env, req){
  const cookie = req.headers.get('cookie') || '';
  const m = cookie.match(/kc_session=([^;]+)/); if(!m) return null;
  const [payload, sig] = decodeURIComponent(m[1]).split('.');
  if(!payload || !sig || sign(env,payload) !== sig) return null;
  try{ const s = JSON.parse(Buffer.from(payload,'base64url').toString()); return s.exp > Date.now() ? s : null; }catch{ return null; }
}
const csrfFor = (env, session) => session ? sign(env,'csrf:'+session.email).slice(0,32) : '';
async function settings(env){
  const rows = await env.DB.prepare('SELECT k,v FROM settings').all();
  const s = {...SEED_SETTINGS};
  for (const r of rows.results || []) if (r.v !== '') s[r.k] = r.v;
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
};
const icon = (name, cls='ic') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]||ICONS.heart}</svg>`;

const CSS = `
:root{--mag:#a63d7c;--org:#f7941d;--grn:#00a651;--blu:#0072bc;--ink:#17202b;--mut:#5b6b7c;--bg:#fffaf4;--card:#fff;--line:#eee3d8}
*{box-sizing:border-box}body{margin:0;font-family:ui-sans-system,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:var(--ink);background:var(--bg);line-height:1.6}
a{color:var(--blu);text-decoration:none}a:hover{text-decoration:underline}
.wrap{max-width:1180px;margin:0 auto;padding:0 20px}
header.site{position:sticky;top:0;z-index:50;background:rgba(255,255,255,.96);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
.nav{display:flex;align-items:center;gap:18px;padding:10px 0}
.brand{display:flex;align-items:center;gap:12px;color:var(--ink);font-weight:800}
.brand img{height:64px;width:auto;object-fit:contain}
.brand small{display:block;font-weight:600;color:var(--mut);font-size:12px;letter-spacing:.04em}
nav.main{margin-left:auto;display:flex;gap:4px;flex-wrap:wrap}
nav.main a{color:var(--ink);font-weight:600;padding:8px 11px;border-radius:999px;font-size:15px}
nav.main a:hover{background:#fdf0e2;text-decoration:none}
.btn{display:inline-flex;align-items:center;gap:8px;background:var(--mag);color:#fff!important;font-weight:700;padding:13px 26px;border-radius:999px;border:0;cursor:pointer;font-size:16px;box-shadow:0 8px 20px rgba(166,61,124,.25)}
.btn:hover{background:#8f3268;text-decoration:none}
.btn.alt{background:#fff;color:var(--mag)!important;box-shadow:inset 0 0 0 2px var(--mag)}
.btn.blue{background:var(--blu);box-shadow:0 8px 20px rgba(0,114,188,.25)}
.hero{position:relative;color:#fff;overflow:hidden}
.hero img.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.hero .shade{position:absolute;inset:0;background:linear-gradient(100deg,rgba(10,35,60,.88) 30%,rgba(166,61,124,.55))}
.hero .inner{position:relative;padding:96px 0 104px;max-width:760px}
.kicker{text-transform:uppercase;letter-spacing:.18em;font-weight:800;font-size:13px;color:var(--org)}
.hero h1{font-size:clamp(38px,6vw,64px);line-height:1.05;margin:14px 0 18px}
.hero p{font-size:20px;color:#f3f7fb;max-width:620px}
.row{display:flex;gap:14px;flex-wrap:wrap;margin-top:30px}
section{padding:72px 0}
h2.sec{font-size:clamp(28px,4vw,42px);margin:8px 0 14px;line-height:1.15}
.lead{color:var(--mut);font-size:18px;max-width:720px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:24px;margin-top:36px}
.card{background:var(--card);border:1px solid var(--line);border-radius:22px;overflow:hidden;box-shadow:0 10px 30px rgba(23,32,43,.06)}
.card img.top{width:100%;height:200px;object-fit:cover;display:block}
.card .pad{padding:24px}
.card h3{margin:6px 0 8px;font-size:21px;line-height:1.3}
.sub{color:var(--mag);font-weight:800;text-transform:uppercase;letter-spacing:.08em;font-size:12px}
.mut{color:var(--mut)}
.split{display:grid;grid-template-columns:1fr 1fr;gap:44px;align-items:center}
.split img.photo{width:100%;border-radius:26px;object-fit:cover;max-height:460px;box-shadow:0 18px 44px rgba(23,32,43,.16)}
.vm{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:30px}
.vm .card{padding:30px}
.vm h3{font-size:24px;margin-top:0}
.values{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:18px;margin-top:32px}
.val{background:#fff;border:1px solid var(--line);border-radius:18px;padding:22px;text-align:center}
.val .ic{width:34px;height:34px;color:var(--mag)}
.ic{width:20px;height:20px;flex:none}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:20px;margin-top:32px}
.stat{background:linear-gradient(140deg,var(--blu),#004d80);color:#fff;border-radius:20px;padding:28px}
.stat b{font-size:40px;display:block;line-height:1}
.partners{display:flex;flex-wrap:wrap;gap:36px;align-items:center;justify-content:center;margin-top:30px}
.partners img{height:72px;width:auto;object-fit:contain}
.cta{background:linear-gradient(120deg,var(--mag),#7c2a5c);color:#fff;border-radius:28px;padding:48px}
.cta h2{margin-top:0;font-size:34px}
form .field{margin-bottom:16px}
label{font-weight:700;display:block;margin-bottom:6px;font-size:14px}
input,textarea,select{width:100%;padding:12px 14px;border:1.5px solid #d9e2ec;border-radius:12px;font:inherit;background:#fff}
input:focus,textarea:focus,select:focus{outline:2px solid var(--blu);border-color:transparent}
.presets{display:flex;flex-wrap:wrap;gap:10px;margin:10px 0 16px}
.presets button{padding:10px 18px;border-radius:999px;border:2px solid var(--line);background:#fff;font-weight:800;cursor:pointer;font-size:15px}
.presets button.on{border-color:var(--mag);background:#fbeef5;color:var(--mag)}
.notice{background:#fff4e0;border:1px solid #f5d9a8;border-radius:14px;padding:16px 18px}
.ok{background:#e7f7ee;border:1px solid #b6e4c8;border-radius:14px;padding:16px 18px}
footer.site{background:#101c28;color:#cbd6e2;padding:60px 0 34px;margin-top:0}
footer.site a{color:#fff}
.fgrid{display:grid;grid-template-columns:2fr 1fr 1fr 1.4fr;gap:36px}
footer.site img{height:84px;background:#fff;border-radius:14px;padding:8px}
.pagehead{background:linear-gradient(110deg,#0a2e4f,var(--blu));color:#fff;padding:70px 0}
.pagehead h1{font-size:clamp(34px,5vw,52px);margin:10px 0}
.prose p{margin:0 0 16px;font-size:17px}
table{width:100%;border-collapse:collapse;background:#fff}
th,td{padding:10px 12px;border-bottom:1px solid var(--line);text-align:left;font-size:14px;vertical-align:top}
.adminbar{background:#101c28;color:#fff;padding:14px 0}
.adminbar a{color:#fff;margin-right:16px;font-weight:600;font-size:14px}
.badge{display:inline-block;padding:2px 10px;border-radius:999px;background:#e7f7ee;color:#13713c;font-size:12px;font-weight:800}
.badge.demo{background:#fff4e0;color:#8a5a00}
.small{font-size:13px}
@media(max-width:860px){.split,.vm{grid-template-columns:1fr}.fgrid{grid-template-columns:1fr 1fr}nav.main{display:none}.brand img{height:52px}.hero .inner{padding:64px 0 72px}section{padding:52px 0}.cta{padding:30px}}
`;

function layout(env, s, {title, desc, path='/', body, noindex=false}){
  const base = 'https://kindlinecare.org';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | Kindline Care Foundation</title><meta name="description" content="${esc(desc||s.hero_sub)}">
<link rel="canonical" href="${base}${path}">${noindex?'<meta name="robots" content="noindex">':''}
<meta property="og:title" content="${esc(title)} | Kindline Care Foundation"><meta property="og:description" content="${esc(desc||s.hero_sub)}">
<meta property="og:image" content="${base}/og-image.jpg"><meta property="og:url" content="${base}${path}"><meta property="og:type" content="website">
<meta name="twitter:card" content="summary_large_image"><link rel="icon" href="/logo.png"><style>${CSS}</style></head><body>
<header class="site"><div class="wrap nav"><a class="brand" href="/"><img src="/logo.png" alt="Kindline Care Foundation logo"><span>Kindline Care<small>FOUNDATION · ZAMBIA</small></span></a>
<nav class="main"><a href="/">Home</a><a href="/about">About</a><a href="/programmes">Programmes</a><a href="/impact">Impact</a><a href="/partners">Partners</a><a href="/news">News</a><a href="/get-involved">Get Involved</a><a href="/contact">Contact</a></nav>
<a class="btn" href="/donate" style="margin-left:8px;padding:11px 22px">Donate</a></div></header>
<main>${body}</main>
<footer class="site"><div class="wrap"><div class="fgrid">
<div><img src="/logo.png" alt="Kindline Care Foundation"><p>${esc(s.footer_note)}</p>
<p><a href="${esc(s.facebook)}" rel="noopener">Facebook</a> · <a href="${esc(s.linkedin)}" rel="noopener">LinkedIn</a> · <a href="${esc(s.tiktok)}" rel="noopener">TikTok</a></p></div>
<div><h4>Explore</h4><p><a href="/about">About Us</a><br><a href="/programmes">Programmes</a><br><a href="/impact">Impact</a><br><a href="/partners">Partners</a><br><a href="/news">News</a></p></div>
<div><h4>Get Involved</h4><p><a href="/donate">Donate</a><br><a href="/volunteer">Volunteer</a><br><a href="/get-involved">Ways to Help</a><br><a href="/contact">Contact</a></p></div>
<div><h4>Contact</h4><p>${esc(s.contact_email)}<br>${esc(s.contact_phone)}<br>${esc(s.contact_phone2)}<br>${esc(s.contact_address)}<br>Service area: ${esc(s.service_area)}</p></div>
</div><hr style="border-color:#24344a;margin:34px 0 18px"><p class="small">© ${new Date().getFullYear()} Kindline Care Foundation. All rights reserved. · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="/admin/login">Admin</a></p></div></footer>
</body></html>`;
}
const pagehead = (kicker,title,sub) => `<div class="pagehead"><div class="wrap"><div class="kicker">${esc(kicker)}</div><h1>${esc(title)}</h1>${sub?`<p style="font-size:19px;color:#dcebf7;max-width:720px">${esc(sub)}</p>`:''}</div></div>`;
const paras = t => String(t||'').split(/\n{2,}/).map(p=>`<p>${esc(p).replace(/\n/g,'<br>')}</p>`).join('');
const progCard = p => `<article class="card">${p.image?`<img class="top" src="${esc(p.image)}" alt="${esc(p.title)}">`:''}<div class="pad"><div class="sub">${esc(p.subtitle)}</div><h3>${esc(p.title)}</h3><p class="mut">${esc(p.summary)}</p><a href="/programmes/${esc(p.slug)}" style="font-weight:800">Learn more →</a></div></article>`;
const newsCard = n => `<article class="card">${n.image?`<img class="top" src="${esc(n.image)}" alt="${esc(n.title)}">`:''}<div class="pad"><div class="sub">${esc(n.category)} · ${esc(String(n.created_at||'').slice(0,10))}</div><h3>${esc(n.title)}</h3><p class="mut">${esc(n.excerpt)}</p><a href="/news/${esc(n.slug)}" style="font-weight:800">Read more →</a></div></article>`;

async function homePage(env, s){
  const [progs, stats, news, partners, hero, about] = await Promise.all([
    env.DB.prepare('SELECT * FROM programmes WHERE active=1 ORDER BY sort').all(),
    env.DB.prepare('SELECT * FROM impact_stats ORDER BY sort').all(),
    env.DB.prepare('SELECT * FROM news WHERE published=1 ORDER BY created_at DESC LIMIT 3').all(),
    env.DB.prepare("SELECT * FROM partners WHERE logo<>'' ORDER BY slot").all(),
    imageFor(env,'hero'), imageFor(env,'about'),
  ]);
  const body = `
  <div class="hero"><img class="bg" src="${esc(hero)}" alt="Kindline Care Foundation community"><div class="shade"></div>
  <div class="wrap"><div class="inner"><div class="kicker">Kindline Care Foundation · Zambia</div>
  <h1>${esc(s.tagline)}</h1><p>${esc(s.hero_sub)}</p>
  <div class="row"><a class="btn" href="/donate">Donate Now</a><a class="btn alt" href="/impact">See Our Impact</a></div></div></div></div>
  <section><div class="wrap split"><img class="photo" src="${esc(about)}" alt="Kindline volunteers with the community">
  <div><div class="kicker">Who we are</div><h2 class="sec">Care that restores dignity</h2>
  <p class="lead">Kindline Care Foundation works for positive change in the lives of orphans, vulnerable children, and widows — from Mtendere, Lusaka to ${esc(s.service_area)}.</p>
  <p class="mut">Community-based interventions that restore dignity, create opportunity, and promote sustainable development — going beyond immediate relief to build long-term resilience and self-reliance.</p>
  <p><a class="btn blue" href="/about">About the Foundation</a></p></div></div></section>
  <section style="background:#fff"><div class="wrap"><div class="kicker">What we do</div><h2 class="sec">Our Programmes</h2>
  <p class="lead">Empowering lives through targeted, community-based interventions.</p>
  <div class="grid">${(progs.results||[]).map(progCard).join('')}</div></div></section>
  ${(stats.results||[]).length?`<section><div class="wrap"><div class="kicker">Impact</div><h2 class="sec">Change you can see</h2><div class="stats">${stats.results.map(st=>`<div class="stat"><b>${esc(st.value)}</b>${esc(st.label)}${st.description?`<div class="small" style="opacity:.85">${esc(st.description)}</div>`:''}</div>`).join('')}</div></div></section>`:''}
  <section style="background:#fff"><div class="wrap"><div class="vm">
  <div class="card"><h3>Our Vision</h3><p style="font-size:19px"><em>${esc(s.vision)}</em></p></div>
  <div class="card"><h3>Our Mission</h3><p>${esc(s.mission)}</p></div></div>
  <div class="values">${VALUES.map(([n,d])=>`<div class="val">${icon('heart')}<h4 style="margin:10px 0 6px">${n}</h4><p class="mut small">${d}</p></div>`).join('')}</div></div></section>
  ${(partners.results||[]).length?`<section><div class="wrap" style="text-align:center"><div class="kicker">Our Partners</div><h2 class="sec">Those who stand with us</h2><div class="partners">${partners.results.map(p=>p.url?`<a href="${esc(p.url)}" rel="noopener"><img src="${esc(p.logo)}" alt="${esc(p.name||'Partner logo')}"></a>`:`<img src="${esc(p.logo)}" alt="${esc(p.name||'Partner logo')}">`).join('')}</div></div></section>`:''}
  ${(news.results||[]).length?`<section style="background:#fff"><div class="wrap"><div class="kicker">News &amp; updates</div><h2 class="sec">Latest from Kindline</h2><div class="grid">${news.results.map(newsCard).join('')}</div></div></section>`:''}
  <section><div class="wrap"><div class="cta"><h2>My care. Your care. Our care.</h2>
  <p style="font-size:18px;max-width:640px">Volunteer, partner, or give — every act of care helps a child learn and a widow rebuild with dignity.</p>
  <div class="row"><a class="btn alt" href="/get-involved">Get Involved</a><a class="btn" href="/volunteer" style="background:#fff;color:var(--mag)!important">Volunteer</a></div></div>
  <div style="max-width:640px;margin:44px auto 0;text-align:center"><h3>Stay in the loop</h3><p class="mut">Occasional updates from the Foundation. No spam, unsubscribe anytime.</p>
  <form method="post" action="/subscribe" style="display:flex;gap:10px"><input type="email" name="email" required placeholder="Your email address" aria-label="Email address"><button class="btn blue" type="submit">Subscribe</button></form></div>
  </div></section>`;
  return layout(env,s,{title:'Home',path:'/',body});
}

async function simplePage(env,s,path){
  const about = await imageFor(env,'about');
  if(path==='/about'){
    const body = pagehead('About us','About Kindline Care Foundation','Dedicated to restoring dignity and creating opportunities for the most vulnerable in our society.') + `
    <section><div class="wrap split"><div><h2 class="sec">Who we are</h2><div class="prose">${paras(s.about_body)}</div>
    <p><strong>Based in:</strong> ${esc(s.contact_address)}<br><strong>Service area:</strong> ${esc(s.service_area)}</p></div>
    <img class="photo" src="${esc(about)}" alt="Kindline Care Foundation community"></div></section>
    <section style="background:#fff"><div class="wrap"><div class="vm">
    <div class="card"><h3>Our Vision</h3><p style="font-size:19px"><em>${esc(s.vision)}</em></p></div>
    <div class="card"><h3>Our Mission</h3><p>${esc(s.mission)}</p></div></div>
    <h2 class="sec" style="text-align:center;margin-top:56px">Our Core Values</h2>
    <div class="values">${VALUES.map(([n,d])=>`<div class="val">${icon('shield')}<h4 style="margin:10px 0 6px">${n}</h4><p class="mut small">${d}</p></div>`).join('')}</div></div></section>`;
    return layout(env,s,{title:'About',path,body});
  }
  if(path==='/programmes'){
    const progs = await env.DB.prepare('SELECT * FROM programmes WHERE active=1 ORDER BY sort').all();
    return layout(env,s,{title:'Programmes',path,body:pagehead('What we do','Our Programmes','Empowering lives through targeted, community-based interventions.')+`<section><div class="wrap"><div class="grid">${(progs.results||[]).map(progCard).join('')}</div></div></section>`});
  }
  if(path==='/impact'){
    const [stats,stories] = await Promise.all([
      env.DB.prepare('SELECT * FROM impact_stats ORDER BY sort').all(),
      env.DB.prepare('SELECT * FROM stories WHERE published=1 ORDER BY created_at DESC').all()]);
    const body = pagehead('Impact','Our Impact','Education, skills and community-led change for orphans, vulnerable children and widows.') + `<section><div class="wrap">
    ${(stats.results||[]).length?`<div class="stats">${stats.results.map(st=>`<div class="stat"><b>${esc(st.value)}</b>${esc(st.label)}${st.description?`<div class="small" style="opacity:.85">${esc(st.description)}</div>`:''}</div>`).join('')}</div>`:`<div class="split"><div><h2 class="sec">Change starts with care</h2><p class="lead">From WESAP skills training for widows to education support for vulnerable children, our work in ${esc(s.service_area)} is community-led and dignity-first.</p><p><a class="btn" href="/programmes">Explore our programmes</a></p></div><img class="photo" src="${esc(await imageFor(env,'wesap'))}" alt="WESAP participants"></div>`}
    ${(stories.results||[]).length?`<h2 class="sec" style="margin-top:56px">Stories</h2><div class="grid">${stories.results.map(st=>`<article class="card">${st.image?`<img class="top" src="${esc(st.image)}" alt="">`:''}<div class="pad"><h3>${esc(st.title)}</h3><p class="mut">${esc(st.body)}</p>${st.author?`<p class="small"><strong>${esc(st.author)}</strong>${st.author_role?' · '+esc(st.author_role):''}</p>`:''}</div></article>`).join('')}</div>`:''}
    </div></section>`;
    return layout(env,s,{title:'Impact',path,body});
  }
  if(path==='/partners'){
    const partners = await env.DB.prepare("SELECT * FROM partners WHERE logo<>'' OR name<>'' ORDER BY slot").all();
    const list = partners.results||[];
    const body = pagehead('Partners','Our Partners','Those who stand with us.') + `<section><div class="wrap">
    ${list.length?`<div class="grid">${list.map(p=>`<article class="card"><div class="pad" style="text-align:center">${p.logo?`<img src="${esc(p.logo)}" alt="${esc(p.name)}" style="height:84px;object-fit:contain">`:''}<h3>${esc(p.name)}</h3><p class="mut">${esc(p.description)}</p>${p.url?`<a href="${esc(p.url)}" rel="noopener" style="font-weight:800">Visit →</a>`:''}</div></article>`).join('')}</div>`
    :`<div style="max-width:720px"><h2 class="sec">Partner with Kindline</h2><p class="lead">We partner with companies, churches, and organisations to amplify impact for orphans, vulnerable children and widows.</p><p><a class="btn" href="/contact">Start a conversation</a></p></div>`}
    </div></section>`;
    return layout(env,s,{title:'Partners',path,body});
  }
  if(path==='/news'){
    const news = await env.DB.prepare('SELECT * FROM news WHERE published=1 ORDER BY created_at DESC').all();
    return layout(env,s,{title:'News',path,body:pagehead('News','News & Updates','Activities, events and announcements from the Foundation.')+`<section><div class="wrap"><div class="grid">${(news.results||[]).map(newsCard).join('')||'<p class="mut">No updates yet.</p>'}</div></div></section>`});
  }
  if(path==='/get-involved' || path==='/volunteer'){
    const vol = path==='/volunteer';
    const body = pagehead('Get involved', vol?'Volunteer with Kindline':'Get Involved','Your support transforms lives. Here is how you can make a difference today.') + `
    <section><div class="wrap"><div class="grid">
    <article class="card"><div class="pad">${icon('users')}<h3>Individual Volunteering</h3><p class="mut">Join our team of dedicated volunteers. Whether you have specific skills or just a heart to serve, we have a place for you.</p><a href="/volunteer" style="font-weight:800">Apply below →</a></div></article>
    <article class="card"><div class="pad">${icon('heart')}<h3>Sponsor a Child or Widow</h3><p class="mut">Make a personal impact — sponsorship covers education essentials and small business start-up costs.</p><a href="/contact" style="font-weight:800">Contact us →</a></div></article>
    <article class="card"><div class="pad">${icon('hand')}<h3>Corporate Partnerships</h3><p class="mut">We partner with companies, churches, and other organisations to amplify our impact.</p><a href="/contact" style="font-weight:800">Partner today →</a></div></article>
    </div>
    <div class="split" style="margin-top:56px;align-items:start"><div><h2 class="sec">Volunteer application</h2>
    <p class="lead">Tell us about yourself and how you would like to help. We will get back to you.</p>
    <img class="photo" src="${esc(about)}" alt="Kindline volunteers" style="margin-top:20px"></div>
    <form method="post" action="/volunteer" class="card" style="padding:28px">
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
    <section><div class="wrap split" style="align-items:start"><div>
    <h2 class="sec">Every amount helps</h2>
    <p class="lead">Small notes, big change — give in kwacha or any currency. K500 could provide school supplies for one child; K1,000 could support skills training; K1,500 could fund a business starter kit for a widow.</p>
    <div class="notice"><strong>Online giving is in demo mode</strong> while the Foundation completes its payment setup — the form below records a demo pledge and <strong>no money moves</strong>. To give today, use the bank transfer details.</div>
    <h3 style="margin-top:32px">Bank transfer (live)</h3>
    <div class="card" style="padding:22px;font-family:ui-monospace,monospace;font-size:15px">
    Account Name: ${esc(s.bank_account_name)}<br>Account No.: ${esc(s.bank_account_no)}<br>Bank: ${esc(s.bank_name)}<br>Branch: ${esc(s.bank_branch)}<br>Swift Code: ${esc(s.bank_swift)}</div>
    </div>
    <form method="post" action="/donate" class="card" style="padding:28px" id="donateForm">
    <h3 style="margin-top:0">Give online <span class="badge demo">DEMO</span></h3>
    <label>Choose an amount (ZMW)</label>
    <div class="presets">${presets.map(a=>`<button type="button" data-amt="${a}">K${a}</button>`).join('')}</div>
    <div class="field"><label>Amount</label><input name="amount" id="amount" type="number" min="1" step="any" required placeholder="e.g. 50"></div>
    <div class="field"><label>Currency</label><select name="currency"><option>ZMW</option><option>USD</option><option>GBP</option><option>EUR</option><option>ZAR</option></select></div>
    <div class="field"><label>Your name</label><input name="name" required></div>
    <div class="field"><label>Email</label><input name="email" type="email" required></div>
    <div class="field"><label>Phone (mobile money)</label><input name="phone" placeholder="+260 ..."></div>
    <input type="hidden" name="idempotency" id="idem">
    <button class="btn" type="submit" style="width:100%;justify-content:center">Give (demo)</button>
    <p class="small mut">${esc(s.donate_note)}</p></form></div></section>
    <script>
    document.querySelectorAll('.presets button').forEach(b=>b.onclick=()=>{document.getElementById('amount').value=b.dataset.amt;document.querySelectorAll('.presets button').forEach(x=>x.classList.remove('on'));b.classList.add('on')});
    document.getElementById('idem').value=(crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random());
    </script>`;
    return layout(env,s,{title:'Donate',path,body});
  }
  if(path==='/contact'){
    const body = pagehead('Contact','Contact Us','We would love to hear from you.') + `
    <section><div class="wrap split" style="align-items:start"><div>
    <h2 class="sec">General enquiries</h2>
    <p style="font-size:18px">${icon('mail')} <a href="mailto:${esc(s.contact_email)}">${esc(s.contact_email)}</a></p>
    <p style="font-size:18px">${icon('phone')} ${esc(s.contact_phone)}<br><span style="margin-left:28px">${esc(s.contact_phone2)}</span></p>
    <p style="font-size:18px">${icon('pin')} ${esc(s.contact_address)}<br><span class="mut" style="margin-left:28px">Service area: ${esc(s.service_area)}</span></p>
    <p><a href="${esc(s.facebook)}" rel="noopener">Facebook</a> · <a href="${esc(s.linkedin)}" rel="noopener">LinkedIn</a> · <a href="${esc(s.tiktok)}" rel="noopener">TikTok</a></p></div>
    <form method="post" action="/contact" class="card" style="padding:28px">
    <div class="field"><label>Your name</label><input name="name" required></div>
    <div class="field"><label>Email</label><input name="email" type="email" required></div>
    <div class="field"><label>Subject</label><input name="subject"></div>
    <div class="field"><label>Message</label><textarea name="message" rows="6" required></textarea></div>
    <button class="btn" type="submit">Send message</button></form></div></section>`;
    return layout(env,s,{title:'Contact',path,body});
  }
  if(path==='/privacy' || path==='/terms'){
    const priv = path==='/privacy';
    const body = pagehead('Legal', priv?'Privacy Notice':'Terms of Use','') + `<section><div class="wrap" style="max-width:820px"><div class="prose">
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

function adminLayout(s, session, title, body){
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(title)} · Kindline Admin</title><style>${CSS}</style></head><body>
<div class="adminbar"><div class="wrap" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">
<strong style="margin-right:14px">Kindline Admin</strong>
<a href="/admin">Dashboard</a><a href="/admin/content">Site Content</a><a href="/admin/programmes">Programmes</a>
<a href="/admin/news">News</a><a href="/admin/partners">Partners</a><a href="/admin/impact">Impact</a>
<a href="/admin/images">Images</a><a href="/admin/submissions">Submissions</a><a href="/admin/donations">Donations</a>
<a href="/admin/subscribers">Subscribers</a><a href="/admin/users">Admins</a><a href="/admin/export">Export</a>
<span style="margin-left:auto" class="small">${esc(session?.email||'')}</span>
<form method="post" action="/admin/logout" style="display:inline"><button style="background:none;border:0;color:#fff;font-weight:700;cursor:pointer">Log out</button></form>
</div></div><section style="padding:40px 0"><div class="wrap"><h1 style="margin-top:0">${esc(title)}</h1>${body}</div></section></body></html>`;
}
const csrfField = (env,session) => `<input type="hidden" name="_csrf" value="${csrfFor(env,session)}">`;
async function checkCsrf(env, session, form){ return form.get('_csrf') === csrfFor(env,session); }

async function adminPage(env, s, session, path, url){
  const msg = url.searchParams.get('msg') ? `<div class="ok" style="margin-bottom:20px">${esc(url.searchParams.get('msg'))}</div>` : '';
  if(path==='/admin'){
    const counts = {};
    for (const [k,q] of [['programmes','SELECT COUNT(*) n FROM programmes'],['news','SELECT COUNT(*) n FROM news'],['submissions',"SELECT COUNT(*) n FROM submissions WHERE status='new'"],['volunteers',"SELECT COUNT(*) n FROM submissions WHERE type='volunteer'"],['donations','SELECT COUNT(*) n FROM donations'],['subscribers',"SELECT COUNT(*) n FROM subscribers WHERE status='active'"]]){
      const r = await env.DB.prepare(q).first(); counts[k]=r?r.n:0;
    }
    const recent = await env.DB.prepare('SELECT * FROM submissions ORDER BY created_at DESC LIMIT 8').all();
    const body = msg + `<p class="lead">All features unlocked — no plan gates. Manage the whole site from here.</p>
    <div class="stats">${Object.entries(counts).map(([k,v])=>`<div class="stat"><b>${v}</b>${k}</div>`).join('')}</div>
    <h2 style="margin-top:40px">Recent submissions</h2>
    <table><tr><th>When</th><th>Type</th><th>Name</th><th>Email</th><th>Status</th></tr>
    ${(recent.results||[]).map(r=>`<tr><td>${esc(String(r.created_at).slice(0,16))}</td><td>${esc(r.type)}</td><td>${esc(r.name)}</td><td>${esc(r.email)}</td><td>${esc(r.status)}</td></tr>`).join('')||'<tr><td colspan="5">None yet.</td></tr>'}</table>
    <p style="margin-top:24px"><a class="btn" href="/admin/news/new">Add news</a> <a class="btn blue" href="/" >View site</a></p>`;
    return adminLayout(s,session,'Dashboard',body);
  }
  if(path==='/admin/content'){
    const fields = Object.keys(SEED_SETTINGS);
    const body = msg + `<form method="post" action="/admin/content">${csrfField(env,session)}
    ${fields.map(k=>`<div class="field"><label>${esc(k)}</label>${String(s[k]).length>90?`<textarea name="${k}" rows="4">${esc(s[k])}</textarea>`:`<input name="${k}" value="${esc(s[k])}">`}</div>`).join('')}
    <button class="btn" type="submit">Save content</button></form>`;
    return adminLayout(s,session,'Site Content & Settings',body);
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
      return adminLayout(s,session,id==='new'?'New Programme':'Edit Programme',body);
    }
    const rows = await env.DB.prepare('SELECT * FROM programmes ORDER BY sort').all();
    const body = msg + `<p><a class="btn" href="/admin/programmes/new">Add programme</a></p>
    <table><tr><th>Title</th><th>Active</th><th></th><th></th></tr>
    ${(rows.results||[]).map(p=>`<tr><td><strong>${esc(p.title)}</strong><br><span class="mut small">/programmes/${esc(p.slug)}</span></td><td>${p.active?'Yes':'No'}</td>
    <td><a href="/admin/programmes/${p.id}">Edit</a></td>
    <td><form method="post" action="/admin/programmes/delete" onsubmit="return confirm('Delete this programme?')">${csrfField(env,session)}<input type="hidden" name="id" value="${p.id}"><button style="color:#b00;background:none;border:0;cursor:pointer;font-weight:700">Delete</button></form></td></tr>`).join('')}</table>`;
    return adminLayout(s,session,'Programmes',body);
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
      return adminLayout(s,session,id==='new'?'New News Post':'Edit News Post',body);
    }
    const rows = await env.DB.prepare('SELECT * FROM news ORDER BY created_at DESC').all();
    const body = msg + `<p><a class="btn" href="/admin/news/new">Add news</a></p>
    <table><tr><th>Title</th><th>Category</th><th>Published</th><th></th><th></th></tr>
    ${(rows.results||[]).map(n=>`<tr><td><strong>${esc(n.title)}</strong><br><span class="mut small">/news/${esc(n.slug)}</span></td><td>${esc(n.category)}</td><td>${n.published?'Yes':'No'}</td>
    <td><a href="/admin/news/${n.id}">Edit</a></td>
    <td><form method="post" action="/admin/news/delete" onsubmit="return confirm('Delete this post?')">${csrfField(env,session)}<input type="hidden" name="id" value="${n.id}"><button style="color:#b00;background:none;border:0;cursor:pointer;font-weight:700">Delete</button></form></td></tr>`).join('')}</table>`;
    return adminLayout(s,session,'News',body);
  }
  if(path==='/admin/partners'){
    const rows = await env.DB.prepare('SELECT * FROM partners ORDER BY slot').all();
    const body = msg + `<p class="mut">Six partner logo slots. Slots without a logo/name stay hidden on the public site.</p>` +
    (rows.results||[]).map(p=>`<form method="post" action="/admin/partners/save" enctype="multipart/form-data" class="card" style="padding:20px;margin-bottom:18px">${csrfField(env,session)}
    <input type="hidden" name="slot" value="${p.slot}"><h3 style="margin-top:0">Partner slot ${p.slot}</h3>
    ${p.logo?`<img src="${esc(p.logo)}" alt="" style="height:64px;object-fit:contain"><label style="font-weight:600"><input type="checkbox" name="remove_logo" value="1" style="width:auto"> Remove logo</label>`:''}
    <div class="field"><label>Name</label><input name="name" value="${esc(p.name)}"></div>
    <div class="field"><label>Description</label><input name="description" value="${esc(p.description)}"></div>
    <div class="field"><label>Website URL</label><input name="url" value="${esc(p.url)}"></div>
    <div class="field"><label>Upload logo</label><input type="file" name="logo" accept="image/*"></div>
    <button class="btn" type="submit">Save slot ${p.slot}</button></form>`).join('');
    return adminLayout(s,session,'Partners',body);
  }
  if(path==='/admin/impact'){
    const [stats,stories] = await Promise.all([
      env.DB.prepare('SELECT * FROM impact_stats ORDER BY sort').all(),
      env.DB.prepare('SELECT * FROM stories ORDER BY created_at DESC').all()]);
    const body = msg + `<h2>Impact stats</h2><p class="mut">Only add verified figures — nothing is shown publicly until you add it here.</p>
    <table><tr><th>Value</th><th>Label</th><th>Description</th><th></th></tr>
    ${(stats.results||[]).map(st=>`<tr><td><strong>${esc(st.value)}</strong></td><td>${esc(st.label)}</td><td>${esc(st.description)}</td>
    <td><form method="post" action="/admin/impact/delete-stat">${csrfField(env,session)}<input type="hidden" name="id" value="${st.id}"><button style="color:#b00;background:none;border:0;cursor:pointer;font-weight:700">Delete</button></form></td></tr>`).join('')}</table>
    <form method="post" action="/admin/impact/add-stat" class="card" style="padding:20px;margin:20px 0">${csrfField(env,session)}
    <div class="field"><label>Value (e.g. 300+)</label><input name="value" required></div>
    <div class="field"><label>Label</label><input name="label" required></div>
    <div class="field"><label>Description</label><input name="description"></div>
    <button class="btn" type="submit">Add stat</button></form>
    <h2>Impact stories</h2>
    <table><tr><th>Title</th><th>Author</th><th>Published</th><th></th></tr>
    ${(stories.results||[]).map(st=>`<tr><td>${esc(st.title)}</td><td>${esc(st.author)}</td><td>${st.published?'Yes':'No'}</td>
    <td><form method="post" action="/admin/impact/delete-story">${csrfField(env,session)}<input type="hidden" name="id" value="${st.id}"><button style="color:#b00;background:none;border:0;cursor:pointer;font-weight:700">Delete</button></form></td></tr>`).join('')}</table>
    <form method="post" action="/admin/impact/add-story" class="card" style="padding:20px;margin-top:20px">${csrfField(env,session)}
    <div class="field"><label>Title</label><input name="title" required></div>
    <div class="field"><label>Story</label><textarea name="body" rows="5"></textarea></div>
    <div class="field"><label>Author / name</label><input name="author"></div>
    <div class="field"><label>Author role</label><input name="author_role" placeholder="e.g. WESAP Beneficiary"></div>
    <div class="field"><label>Image URL</label><input name="image"></div>
    <button class="btn" type="submit">Add story</button></form>`;
    return adminLayout(s,session,'Impact',body);
  }
  if(path==='/admin/images'){
    const rows = await env.DB.prepare('SELECT * FROM images').all();
    const map = Object.fromEntries((rows.results||[]).map(r=>[r.slot,r.url]));
    const body = msg + `<p class="mut">Upload a photo per slot, or remove it to fall back to the default. Uploads are stored in Cloudflare R2.</p>` +
    IMAGE_SLOTS.map(([slot,label,def])=>`<form method="post" action="/admin/images/save" enctype="multipart/form-data" class="card" style="padding:20px;margin-bottom:18px">${csrfField(env,session)}
    <input type="hidden" name="slot" value="${slot}"><h3 style="margin-top:0">${esc(label)}</h3>
    <img src="${esc(map[slot]||def)}" alt="${esc(label)}" style="max-width:340px;width:100%;border-radius:14px">
    <p class="small mut">${map[slot]?'Custom photo uploaded.':'Using default photo.'}</p>
    <div class="field"><label>Upload new photo</label><input type="file" name="photo" accept="image/*"></div>
    ${map[slot]?`<label style="font-weight:600"><input type="checkbox" name="remove" value="1" style="width:auto"> Remove photo (use default)</label><br>`:''}
    <button class="btn" type="submit" style="margin-top:10px">Save ${esc(label)}</button></form>`).join('');
    return adminLayout(s,session,'Images',body);
  }
  if(path==='/admin/submissions'){
    const rows = await env.DB.prepare('SELECT * FROM submissions ORDER BY created_at DESC LIMIT 200').all();
    const body = msg + `<table><tr><th>When</th><th>Type</th><th>Name / Email / Phone</th><th>Message</th><th>Status</th><th></th></tr>
    ${(rows.results||[]).map(r=>`<tr><td>${esc(String(r.created_at).slice(0,16))}</td><td>${esc(r.type)}</td>
    <td><strong>${esc(r.name)}</strong><br>${esc(r.email)}<br>${esc(r.phone)}<br><span class="mut small">${esc(r.extra)}</span></td>
    <td>${r.subject?`<strong>${esc(r.subject)}</strong><br>`:''}${esc(r.message)}</td><td>${esc(r.status)}</td>
    <td><form method="post" action="/admin/submissions/status">${csrfField(env,session)}<input type="hidden" name="id" value="${r.id}">
    <select name="status"><option ${r.status==='new'?'selected':''}>new</option><option ${r.status==='read'?'selected':''}>read</option><option ${r.status==='replied'?'selected':''}>replied</option><option ${r.status==='approved'?'selected':''}>approved</option><option ${r.status==='rejected'?'selected':''}>rejected</option></select>
    <button class="btn blue" style="padding:8px 16px;margin-top:6px" type="submit">Save</button></form></td></tr>`).join('')||'<tr><td colspan="6">None yet.</td></tr>'}</table>`;
    return adminLayout(s,session,'Submissions & Volunteers',body);
  }
  if(path==='/admin/donations'){
    const rows = await env.DB.prepare('SELECT * FROM donations ORDER BY created_at DESC LIMIT 200').all();
    const body = msg + `<p class="mut">Demo donations are labelled and excluded from real totals. Live giving starts once Lenco keys are set as Worker secrets.</p>
    <table><tr><th>When</th><th>Reference</th><th>Donor</th><th>Amount</th><th>Status</th></tr>
    ${(rows.results||[]).map(d=>`<tr><td>${esc(String(d.created_at).slice(0,16))}</td><td>${esc(d.reference)}</td>
    <td><strong>${esc(d.donor_name)}</strong><br>${esc(d.donor_email)}<br>${esc(d.donor_phone)}</td>
    <td>${esc(d.currency)} ${esc(d.amount)}</td><td><span class="badge ${d.status==='demo'?'demo':''}">${esc(d.status)}</span></td></tr>`).join('')||'<tr><td colspan="5">None yet.</td></tr>'}</table>`;
    return adminLayout(s,session,'Donations',body);
  }
  if(path==='/admin/subscribers'){
    const rows = await env.DB.prepare('SELECT * FROM subscribers ORDER BY created_at DESC LIMIT 500').all();
    const body = msg + `<table><tr><th>Email</th><th>Name</th><th>Status</th><th>Since</th><th></th></tr>
    ${(rows.results||[]).map(r=>`<tr><td>${esc(r.email)}</td><td>${esc(r.name)}</td><td>${esc(r.status)}</td><td>${esc(String(r.created_at).slice(0,10))}</td>
    <td><form method="post" action="/admin/subscribers/toggle">${csrfField(env,session)}<input type="hidden" name="id" value="${r.id}"><button style="background:none;border:0;cursor:pointer;font-weight:700;color:var(--blu)">${r.status==='active'?'Unsubscribe':'Reactivate'}</button></form></td></tr>`).join('')||'<tr><td colspan="5">None yet.</td></tr>'}</table>`;
    return adminLayout(s,session,'Newsletter Subscribers',body);
  }
  if(path==='/admin/users'){
    const rows = await env.DB.prepare('SELECT id,email,name,role,created_at FROM admins ORDER BY id').all();
    const body = msg + `<table><tr><th>Email</th><th>Name</th><th>Role</th><th>Since</th><th></th></tr>
    ${(rows.results||[]).map(r=>`<tr><td>${esc(r.email)}</td><td>${esc(r.name)}</td><td>${esc(r.role)}</td><td>${esc(String(r.created_at).slice(0,10))}</td>
    <td>${r.email!==session.email?`<form method="post" action="/admin/users/delete" onsubmit="return confirm('Remove this admin?')">${csrfField(env,session)}<input type="hidden" name="id" value="${r.id}"><button style="color:#b00;background:none;border:0;cursor:pointer;font-weight:700">Remove</button></form>`:''}</td></tr>`).join('')}</table>
    <form method="post" action="/admin/users/add" class="card" style="padding:20px;margin-top:24px">${csrfField(env,session)}
    <h3 style="margin-top:0">Add administrator</h3>
    <div class="field"><label>Email</label><input name="email" type="email" required></div>
    <div class="field"><label>Name</label><input name="name"></div>
    <div class="field"><label>Temporary password (share securely, they should change it)</label><input name="password" type="password" required minlength="10"></div>
    <button class="btn" type="submit">Add admin</button></form>
    <form method="post" action="/admin/users/password" class="card" style="padding:20px;margin-top:24px">${csrfField(env,session)}
    <h3 style="margin-top:0">Change my password</h3>
    <div class="field"><label>Current password</label><input name="current" type="password" required></div>
    <div class="field"><label>New password</label><input name="password" type="password" required minlength="10"></div>
    <button class="btn blue" type="submit">Change password</button></form>`;
    return adminLayout(s,session,'Administrators',body);
  }
  return null;
}

async function uploadImage(env, file, prefix){
  if(!file || typeof file === 'string' || !file.size) return null;
  if(file.size > 8*1024*1024) throw new Error('Image too large (max 8MB)');
  const buf = new Uint8Array(await file.arrayBuffer());
  const isPng = buf[0]===0x89 && buf[1]===0x50;
  const isJpg = buf[0]===0xff && buf[1]===0xd8;
  const isWebp = buf[0]===0x52 && buf[8]===0x57;
  const isGif = buf[0]===0x47 && buf[1]===0x49;
  if(!isPng && !isJpg && !isWebp && !isGif) throw new Error('Only PNG, JPEG, WebP or GIF images are allowed');
  const ext = isPng?'png':isJpg?'jpg':isWebp?'webp':'gif';
  const key = `${prefix}/${Date.now()}-${Math.random().toString(36).slice(2,8)}.${ext}`;
  await env.UPLOADS.put(key, buf, {httpMetadata:{contentType:file.type||'image/'+ext}});
  return '/uploads/'+key;
}

const html = (body, status=200, extra={}) => new Response(body, {status, headers:{
  'content-type':'text/html; charset=utf-8',
  'x-content-type-options':'nosniff','x-frame-options':'SAMEORIGIN','referrer-policy':'strict-origin-when-cross-origin',
  'content-security-policy':"default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-ancestors 'self'",
  ...extra}});
const redirect = to => new Response(null,{status:303,headers:{location:to}});
const json = (obj,status=200) => new Response(JSON.stringify(obj),{status,headers:{'content-type':'application/json','x-content-type-options':'nosniff'}});

export default {
  async fetch(req, env){
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/,'') || '/';
    try{
      await ensureSeed(env);
      const s = await settings(env);

      if(path==='/api/health') return json({ok:true,version:VERSION,env:env.APP_ENV||'production',donations:env.LENCO_SECRET_KEY?'live':'demo'});
      if(path==='/robots.txt') return new Response('User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: https://kindlinecare.org/sitemap.xml\n',{headers:{'content-type':'text/plain'}});
      if(path==='/sitemap.xml'){
        const [progs,news] = await Promise.all([
          env.DB.prepare('SELECT slug FROM programmes WHERE active=1').all(),
          env.DB.prepare('SELECT slug FROM news WHERE published=1').all()]);
        const urls = ['/','/about','/programmes','/impact','/partners','/news','/get-involved','/volunteer','/donate','/contact','/privacy','/terms',
          ...(progs.results||[]).map(p=>'/programmes/'+p.slug), ...(news.results||[]).map(n=>'/news/'+n.slug)];
        return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(u=>`<url><loc>https://kindlinecare.org${u}</loc></url>`).join('')}</urlset>`,
          {headers:{'content-type':'application/xml'}});
      }
      if(path.startsWith('/uploads/')){
        const obj = await env.UPLOADS.get(path.slice('/uploads/'.length));
        if(!obj) return new Response('Not found',{status:404});
        return new Response(obj.body,{headers:{'content-type':obj.httpMetadata?.contentType||'application/octet-stream','cache-control':'public, max-age=31536000, immutable','x-content-type-options':'nosniff'}});
      }
      // Lenco webhook: HMAC verified, idempotent by reference
      if(path==='/webhooks/lenco' && req.method==='POST'){
        const raw = await req.text();
        if(!env.LENCO_WEBHOOK_SECRET) return json({ok:false,error:'webhook not configured'},501);
        const sig = req.headers.get('x-lenco-signature') || '';
        const expect = createHmac('sha256', env.LENCO_WEBHOOK_SECRET).update(raw).digest('hex');
        const a=Buffer.from(sig), b=Buffer.from(expect);
        if(a.length!==b.length || !timingSafeEqual(a,b)) return json({ok:false,error:'bad signature'},401);
        let data={}; try{ data=JSON.parse(raw); }catch{ return json({ok:false},400); }
        const ref = data.reference || data.data?.reference;
        const status = String(data.status || data.data?.status || '').toLowerCase();
        if(ref) await env.DB.prepare('UPDATE donations SET status=? WHERE reference=?').bind(status==='successful'||status==='success'?'successful':status||'pending', ref).run();
        return json({ok:true});
      }

      if(req.method==='POST' && ['/contact','/volunteer','/subscribe','/donate'].includes(path)){
        const form = await req.formData();
        const g = k => String(form.get(k)||'').trim().slice(0,4000);
        if(path==='/subscribe'){
          const email = g('email').toLowerCase();
          if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return html(layout(env,s,{title:'Subscribe',path,body:pagehead('Newsletter','Please check your email','That email address does not look valid.')}),400);
          await env.DB.prepare("INSERT INTO subscribers(email,status) VALUES(?,'active') ON CONFLICT(email) DO UPDATE SET status='active'").bind(email).run();
          return html(layout(env,s,{title:'Subscribed',path,body:pagehead('Newsletter','You are subscribed','Thank you — updates from Kindline Care Foundation will land in your inbox.')+`<section><div class="wrap"><a class="btn" href="/">Back home</a></div></section>`}));
        }
        if(path==='/donate'){
          const amount = Number(g('amount'));
          if(!amount || amount<=0 || !g('name') || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(g('email')))
            return html(layout(env,s,{title:'Donate',path,body:pagehead('Donate','Please check the form','A name, valid email and amount above zero are required.')}),400);
          const idem = g('idempotency') || null;
          const existing = idem ? await env.DB.prepare('SELECT reference FROM donations WHERE idempotency_key=?').bind(idem).first() : null;
          const reference = existing?.reference || 'KC-'+Date.now().toString(36).toUpperCase()+'-'+Math.random().toString(36).slice(2,6).toUpperCase();
          if(!existing) await env.DB.prepare('INSERT INTO donations(reference,donor_name,donor_email,donor_phone,amount,currency,status,gateway,idempotency_key) VALUES(?,?,?,?,?,?,?,?,?)')
            .bind(reference,g('name'),g('email'),g('phone'),amount,g('currency')||'ZMW', env.LENCO_SECRET_KEY?'pending':'demo', env.LENCO_SECRET_KEY?'lenco':'demo', idem).run();
          const demo = !env.LENCO_SECRET_KEY;
          return html(layout(env,s,{title:'Thank you',path,body:pagehead('Donate','Thank you for your care',demo?'Your demo pledge was recorded — no money moved. To give today, please use the bank transfer details on the Donate page.':'Your donation was recorded as pending confirmation.')+`<section><div class="wrap"><div class="ok">Reference: <strong>${esc(reference)}</strong> · ${esc(g('currency')||'ZMW')} ${esc(amount)} ${demo?'<span class="badge demo">DEMO</span>':''}</div><p style="margin-top:20px"><a class="btn" href="/donate">Back to Donate</a></p></div></section>`}));
        }
        const type = path==='/volunteer' ? 'volunteer' : 'contact';
        if(!g('name') || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(g('email')))
          return html(layout(env,s,{title:'Contact',path,body:pagehead('Contact','Please check the form','A name and valid email are required.')}),400);
        const extra = type==='volunteer' ? [g('location')&&'Location: '+g('location'), g('skills')&&'Skills: '+g('skills'), g('availability')&&'Availability: '+g('availability')].filter(Boolean).join(' · ') : '';
        await env.DB.prepare('INSERT INTO submissions(type,name,email,phone,subject,message,extra) VALUES(?,?,?,?,?,?,?)')
          .bind(type,g('name'),g('email'),g('phone'),g('subject'),g('message'),extra).run();
        return html(layout(env,s,{title:'Thank you',path,body:pagehead(type==='volunteer'?'Volunteer':'Contact','Thank you — message received','We will get back to you soon.')+`<section><div class="wrap"><a class="btn" href="/">Back home</a></div></section>`}));
      }

      // Admin auth
      if(path==='/admin/login'){
        if(req.method==='POST'){
          const form = await req.formData();
          const email = String(form.get('email')||'').trim().toLowerCase();
          const admin = await env.DB.prepare('SELECT * FROM admins WHERE email=?').bind(email).first();
          if(admin && verifyPassword(String(form.get('password')||''), admin.password_hash)){
            return new Response(null,{status:303,headers:{location:'/admin','set-cookie':`kc_session=${encodeURIComponent(makeSession(env,email))}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=43200`}});
          }
          return html(layout(env,s,{title:'Admin Login',path,noindex:true,body:pagehead('Admin','Sign in','')+`<section><div class="wrap" style="max-width:460px"><div class="notice" style="margin-bottom:18px">Incorrect email or password.</div>${loginForm(email)}</div></section>`}),401);
        }
        return html(layout(env,s,{title:'Admin Login',path,noindex:true,body:pagehead('Admin','Sign in','Kindline Care Foundation administration.')+`<section><div class="wrap" style="max-width:460px">${loginForm('')}</div></section>`}));
      }
      if(path.startsWith('/admin')){
        const session = readSession(env, req);
        if(!session) return redirect('/admin/login');
        if(path==='/admin/logout' && req.method==='POST')
          return new Response(null,{status:303,headers:{location:'/','set-cookie':'kc_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'}});
        if(path==='/admin/export' && req.method==='GET'){
          const tables=['settings','programmes','news','partners','impact_stats','stories','submissions','subscribers','donations','images'];
          const out={exported_at:now(),version:VERSION};
          for(const t of tables){ const r=await env.DB.prepare(`SELECT * FROM ${t}`).all(); out[t]=r.results; }
          return new Response(JSON.stringify(out,null,2),{headers:{'content-type':'application/json','content-disposition':'attachment; filename="kindline-export.json"'}});
        }
        if(req.method==='POST'){
          const form = await req.formData();
          if(!await checkCsrf(env,session,form)) return html('CSRF check failed',403);
          const g=k=>String(form.get(k)||'').trim();
          const done=(to,msg)=>redirect(to+'?msg='+encodeURIComponent(msg));
          try{
            if(path==='/admin/content'){
              const stmts=Object.keys(SEED_SETTINGS).map(k=>env.DB.prepare('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k,g(k)));
              await env.DB.batch(stmts); return done('/admin/content','Content saved.');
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
              await env.DB.prepare('INSERT INTO admins(email,name,password_hash) VALUES(?,?,?)').bind(g('email').toLowerCase(),g('name'),hashPassword(g('password'))).run();
              return done('/admin/users','Admin added.');
            }
            if(path==='/admin/users/delete'){ await env.DB.prepare('DELETE FROM admins WHERE id=? AND email<>?').bind(g('id'),session.email).run(); return done('/admin/users','Admin removed.'); }
            if(path==='/admin/users/password'){
              const admin=await env.DB.prepare('SELECT * FROM admins WHERE email=?').bind(session.email).first();
              if(!admin || !verifyPassword(g('current'),admin.password_hash)) return done('/admin/users','Current password incorrect.');
              await env.DB.prepare('UPDATE admins SET password_hash=? WHERE email=?').bind(hashPassword(g('password')),session.email).run();
              return done('/admin/users','Password changed.');
            }
          }catch(e){ return html(adminLayout(s,session,'Error',`<div class="notice">${esc(e.message||e)}</div><p><a href="/admin">Back to dashboard</a></p>`),400); }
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
        if(p) return html(layout(env,s,{title:p.title,desc:p.summary,path,body:pagehead(p.subtitle,p.title,p.summary)+`<section><div class="wrap split" style="align-items:start"><div class="prose">${paras(p.body)}</div>${p.image?`<img class="photo" src="${esc(p.image)}" alt="${esc(p.title)}">`:''}</div><div class="wrap" style="margin-top:36px"><a class="btn" href="/donate">Support this work</a> <a class="btn alt" href="/volunteer">Volunteer</a></div></section>`}));
      }
      const newsMatch = path.match(/^\/news\/([a-z0-9-]+)$/);
      if(newsMatch){
        const n = await env.DB.prepare('SELECT * FROM news WHERE slug=? AND published=1').bind(newsMatch[1]).first();
        if(n) return html(layout(env,s,{title:n.title,desc:n.excerpt,path,body:pagehead(n.category,n.title,n.excerpt)+`<section><div class="wrap" style="max-width:860px">${n.image?`<img src="${esc(n.image)}" alt="" style="width:100%;border-radius:22px;margin-bottom:28px">`:''}<div class="prose">${paras(n.body)}</div><p class="mut small">${esc(String(n.created_at).slice(0,10))}</p></div></section>`}));
      }
      const page = await simplePage(env,s,path);
      if(page) return html(page);
      // static assets
      const asset = await env.ASSETS.fetch(req);
      if(asset.status!==404) return asset;
      return html(layout(env,s,{title:'Not Found',path,body:pagehead('404','Page not found','The page you are looking for does not exist.')+`<section><div class="wrap"><a class="btn" href="/">Back home</a></div></section>`}),404);
    }catch(e){
      return html(`<h1>Something went wrong</h1><p>${esc(e.message||e)}</p>`,500);
    }
  },
  async scheduled(event, env){
    await ensureSeed(env);
    const tables=['settings','programmes','news','partners','impact_stats','stories','submissions','subscribers','donations','images'];
    const out={exported_at:now(),version:VERSION};
    for(const t of tables){ const r=await env.DB.prepare(`SELECT * FROM ${t}`).all(); out[t]=r.results; }
    await env.UPLOADS.put(`backups/kindline-${now().slice(0,10)}.json`, JSON.stringify(out), {httpMetadata:{contentType:'application/json'}});
  }
};
function loginForm(email){
  return `<form method="post" action="/admin/login" class="card" style="padding:28px">
  <div class="field"><label>Email</label><input name="email" type="email" required value="${esc(email)}" autocomplete="username"></div>
  <div class="field"><label>Password</label><input name="password" type="password" required autocomplete="current-password"></div>
  <button class="btn" type="submit" style="width:100%;justify-content:center">Sign in</button></form>`;
}
