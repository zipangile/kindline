// Kindline Care Foundation — Cloudflare Worker (D1 + R2 + Static Assets)
// v1.7.0 official blue brand (purple retired) + Admin Social Links (7 platforms, SVG icons header/footer/contact) 29 Dec 2026; v1.6.1 logo/nav padding fix (nav horizontal padding restored, logo marks unrotated + aspect-locked) 29 Dec 2026; v1.6.0 Friends page (Donate renamed, /donate redirects) + Flutterwave & DPO Pay alongside Lenco in Admin Payment settings (per-gateway enable/Demo-Live, encrypted keys, hosted checkout, webhook/callback re-verification) 29 Dec 2026; v1.5.0 production Lenco self-serve (Admin Payment settings, MoMo collect/verify, webhook re-verification) + backup-exposure fix + hardening 29 Dec 2026; v1.4.3 viewport/media scaling sweep; v1.4.2 must-change temporary password on first sign-in 29 Dec 2026; v1.4.0 Legal Policies CMS + legal centre 29 Dec 2026; v1.3.0 admin account self-service; v1.2.0 platform standards, v1.1.0 UX, v1.0.0 rebuild. No plan gates: every feature unlocked.
import { scryptSync, randomBytes, createHmac, createHash, timingSafeEqual, createCipheriv, createDecipheriv } from 'node:crypto';
import { SEED_LEGAL_POLICIES, LEGAL_EFFECTIVE_DATE, slugProblem, renderPolicyBody } from './legal-policies.js';

const VERSION = '1.7.0';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const slugify = s => String(s||'').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80) || 'item';
const now = () => new Date().toISOString();
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fmtDate = v => { const raw=String(v||''); const d = new Date(raw.length<=10 ? raw+'T00:00:00Z' : raw.replace(' ','T') + (raw.includes('T')||raw.endsWith('Z')?'':'Z')); return isNaN(d) ? esc(String(v||'').slice(0,10)) : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const fmtDateTime = v => { const raw=String(v||''); return raw ? fmtDate(raw) + (raw.length>10 ? ' · ' + raw.slice(11,16) + ' UTC' : '') : ''; };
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
  social_facebook_url:'https://www.facebook.com/YouthCareFoundation/', social_facebook_enabled:'1',
  social_instagram_url:'', social_instagram_enabled:'0',
  social_x_url:'', social_x_enabled:'0',
  social_linkedin_url:'https://www.linkedin.com/company/kindline-care-foundation/', social_linkedin_enabled:'1',
  social_tiktok_url:'https://www.tiktok.com/@kindlinecarefoundation', social_tiktok_enabled:'1',
  social_youtube_url:'', social_youtube_enabled:'0',
  social_whatsapp_url:'', social_whatsapp_enabled:'0',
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

async function ensureLegalPolicies(env){
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS legal_policies (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL, summary TEXT DEFAULT '', body TEXT DEFAULT '', effective_date TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')), sort INTEGER DEFAULT 0, published_at TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS legal_policy_versions (id INTEGER PRIMARY KEY AUTOINCREMENT, policy_id INTEGER NOT NULL REFERENCES legal_policies(id), version_no INTEGER NOT NULL, slug TEXT NOT NULL, title TEXT NOT NULL, summary TEXT DEFAULT '', body TEXT DEFAULT '', effective_date TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'draft', action TEXT DEFAULT '', actor TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE (policy_id, version_no))`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_legal_policies_status_sort ON legal_policies (status, sort)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_legal_versions_policy ON legal_policy_versions (policy_id, version_no)'),
  ]);
  // INSERT OR IGNORE by slug: seeded once, admin edits never overwritten.
  await env.DB.batch(SEED_LEGAL_POLICIES.map(pol =>
    env.DB.prepare("INSERT OR IGNORE INTO legal_policies(slug,title,summary,body,effective_date,status,sort,published_at) VALUES(?,?,?,?,?,'published',?,CURRENT_TIMESTAMP)")
      .bind(pol.slug, pol.title, pol.summary, pol.body, LEGAL_EFFECTIVE_DATE, pol.sort)));
  // Initial version snapshot for any policy that has none (fresh seed).
  const missing = await env.DB.prepare(`SELECT p.* FROM legal_policies p WHERE NOT EXISTS (SELECT 1 FROM legal_policy_versions v WHERE v.policy_id=p.id)`).all();
  for (const pol of missing.results || []) await snapshotPolicy(env, pol, 'seed', 'system');
}
async function snapshotPolicy(env, pol, action, actor){
  await env.DB.prepare(`INSERT INTO legal_policy_versions(policy_id,version_no,slug,title,summary,body,effective_date,status,action,actor)
    VALUES(?,(SELECT COALESCE(MAX(version_no),0)+1 FROM legal_policy_versions WHERE policy_id=?),?,?,?,?,?,?,?,?)`)
    .bind(pol.id, pol.id, pol.slug, pol.title, pol.summary||'', pol.body||'', pol.effective_date||'', pol.status, action, actor||'').run();
  const v = await env.DB.prepare('SELECT MAX(version_no) n FROM legal_policy_versions WHERE policy_id=?').bind(pol.id).first();
  return v ? v.n : 1;
}
let seedPromise = null;
function ensureSeed(env){
  if (!seedPromise) seedPromise = doSeed(env).catch(e => { seedPromise = null; throw e; });
  return seedPromise;
}
async function doSeed(env){
  await ensureLegalPolicies(env);
  await ensureDonationColumns(env);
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
  for (const r of rows.results || []) if ((r.v !== '' || r.k.startsWith('social_')) && !SECRET_SETTING_KEYS.has(r.k)) s[r.k] = r.v; // encrypted payment keys never merge into site settings
  settingsCache = {at: Date.now(), value: s};
  return s;
}

/* --- Payments: Lenco + Flutterwave + DPO Pay (v1.6.0) -------------------
   Keys are entered by the Foundation in Admin -> Payment settings and stored
   AES-256-GCM encrypted in D1 settings (payments_config_enc; the v1.5.0
   lenco_config_enc blob is read as a fallback and retired on first save),
   derived from SETTINGS_ENCRYPTION_KEY || SESSION_SECRET (>=16, fail-closed).
   Each gateway has its own enable switch and Demo/Live mode; a gateway is
   only offered to donors when enabled + Live + configured. Env LENCO_* are a
   fallback only until a config is saved in Admin; an explicitly saved Demo
   mode (including after "remove keys") always wins over env.
   Lenco = server-side mobile-money collect. Flutterwave = hosted checkout
   (POST api.flutterwave.com/v3/payments, redirect to data.link, verify via
   GET /v3/transactions/{id}/verify or verify_by_reference; webhook
   verif-hash secret hash). DPO Pay = XML createToken/verifyToken against
   secure.3gdirectpay.com/API/v6/ (sandbox host in Demo), redirect to the
   hosted pay page. Card details are only ever entered on the provider's
   hosted page, never here, so CSP needs no provider script origin (only
   form-action redirect origins). A donation only becomes successful after
   an authenticated provider re-verification matching amount/currency/
   reference; webhook/callback payloads are never trusted. */
const LENCO_API = 'https://api.lenco.co/access/v2';
const FLUTTERWAVE_API = 'https://api.flutterwave.com/v3';
const SECRET_SETTING_KEYS = new Set(['lenco_config_enc', 'payments_config_enc']);
const GATEWAY_IDS = ['lenco', 'flutterwave', 'dpo'];
const GATEWAY_LABELS = { lenco: 'Lenco mobile money', flutterwave: 'Flutterwave', dpo: 'DPO Pay' };
function lencoEncKey(env){
  const base = env.SETTINGS_ENCRYPTION_KEY || env.SESSION_SECRET;
  if (!base || String(base).length < 16) return null;
  return createHash('sha256').update('kindline-lenco-settings-v1:' + base).digest();
}
function lencoEncrypt(env, obj){
  const key = lencoEncKey(env); if (!key) throw new Error('encryption-unavailable');
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return 'v1.' + iv.toString('base64url') + '.' + c.getAuthTag().toString('base64url') + '.' + ct.toString('base64url');
}
function lencoDecrypt(env, blob){
  try{
    const key = lencoEncKey(env); if (!key) return null;
    const [v, iv, tag, ct] = String(blob || '').split('.'); if (v !== 'v1') return null;
    const d = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
    d.setAuthTag(Buffer.from(tag, 'base64url'));
    return JSON.parse(Buffer.concat([d.update(Buffer.from(ct, 'base64url')), d.final()]).toString('utf8'));
  }catch{ return null; }
}
const maskKey = k => !k ? 'Not set' : '••••••••' + String(k).slice(-4);
async function paymentsStored(env){
  try{
    const row = await env.DB.prepare("SELECT v FROM settings WHERE k='payments_config_enc'").first();
    if (row && row.v){
      const obj = lencoDecrypt(env, row.v);
      if (obj && obj.gateways) return obj;
    }
    const legacy = await env.DB.prepare("SELECT v FROM settings WHERE k='lenco_config_enc'").first();
    if (legacy && legacy.v){
      const lenco = lencoDecrypt(env, legacy.v);
      if (lenco) return { gateways: { lenco }, updatedAt: lenco.updatedAt || '', updatedBy: lenco.updatedBy || '', legacy: true };
    }
  }catch{}
  return null;
}
const lencoStored = async env => (await paymentsStored(env))?.gateways?.lenco || null;
function normalizeGateway(env, id, st){
  st = st || {};
  const cleared = !!st.cleared;
  let g;
  if (id === 'lenco'){
    const secretKey = cleared ? '' : (st.secretKey || env.LENCO_SECRET_KEY || '');
    g = { publicKey: cleared ? '' : (st.publicKey || env.LENCO_PUBLIC_KEY || ''), secretKey,
      webhookSecret: cleared ? '' : (st.webhookSecret || env.LENCO_WEBHOOK_SECRET || ''),
      signatureKey: cleared ? '' : (st.signatureKey || env.LENCO_SIGNATURE_KEY || ''),
      configured: !!secretKey };
    // Pre-v1.6.0 configs have no enabled flag: Lenco stays enabled.
    g.enabled = st.enabled !== false;
    g.mode = st.mode === 'live' || (!st.mode && !cleared && env.LENCO_SECRET_KEY) ? 'live' : 'demo';
  } else if (id === 'flutterwave'){
    g = { publicKey: cleared ? '' : (st.publicKey || ''), secretKey: cleared ? '' : (st.secretKey || ''),
      encryptionKey: cleared ? '' : (st.encryptionKey || ''), secretHash: cleared ? '' : (st.secretHash || '') };
    g.configured = !!g.secretKey;
    g.enabled = st.enabled === true;
    g.mode = st.mode === 'live' ? 'live' : 'demo';
  } else {
    g = { companyToken: cleared ? '' : (st.companyToken || ''), serviceType: cleared ? '' : (st.serviceType || '') };
    g.configured = !!(g.companyToken && g.serviceType);
    g.enabled = st.enabled === true;
    g.mode = st.mode === 'live' ? 'live' : 'demo';
  }
  g.id = id; g.label = GATEWAY_LABELS[id]; g.cleared = cleared;
  g.live = !!(g.enabled && g.mode === 'live' && g.configured);
  g.lastTest = st.lastTest || null;
  g.updatedAt = st.updatedAt || ''; g.updatedBy = st.updatedBy || '';
  return g;
}
async function paymentsConfig(env){
  const st = await paymentsStored(env);
  const gateways = {};
  for (const id of GATEWAY_IDS) gateways[id] = normalizeGateway(env, id, st?.gateways?.[id]);
  const liveGateways = GATEWAY_IDS.filter(id => gateways[id].live);
  return { gateways, liveGateways, anyLive: liveGateways.length > 0,
    mode: liveGateways.length ? 'live' : 'demo',
    updatedAt: st?.updatedAt || '', updatedBy: st?.updatedBy || '' };
}
async function lencoConfig(env){
  const cfg = (await paymentsConfig(env)).gateways.lenco;
  return { ...cfg, mode: cfg.live ? 'live' : 'demo', source: cfg.configured ? 'admin' : 'none' };
}
const lencoLive = async env => (await paymentsConfig(env)).anyLive;
async function savePayments(env, stored){
  const blob = lencoEncrypt(env, stored); // throws when encryption unavailable
  // Retire the legacy v1.5.0 blob so no duplicate copy of Lenco keys lingers.
  const retired = lencoEncrypt(env, { mode: 'demo', cleared: true, publicKey: '', secretKey: '', webhookSecret: '', signatureKey: '' });
  await env.DB.batch([
    env.DB.prepare("INSERT INTO settings(k,v) VALUES('payments_config_enc',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(blob),
    env.DB.prepare("INSERT INTO settings(k,v) VALUES('lenco_config_enc',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(retired),
  ]);
  settingsCache = null;
}
// Zambian mobile prefixes: MTN 096/076, Airtel 097/077, Zamtel 095/075.
function operatorOf(phone){
  const p = String(phone || '').replace(/\D/g, '').replace(/^260/, '0');
  if (/^09[6]/.test(p) || /^076/.test(p)) return 'mtn';
  if (/^097/.test(p) || /^077/.test(p)) return 'airtel';
  if (/^095/.test(p) || /^075/.test(p)) return 'zamtel';
  return '';
}
const normalizePhone = phone => '260' + String(phone || '').replace(/\D/g, '').replace(/^260/, '').replace(/^0/, '');
const validZmPhone = phone => /^260(9[567]|7[567])\d{7}$/.test(normalizePhone(phone));
async function lencoCollect(env, cfg, d){
  if (!(cfg.live || cfg.mode === 'live')) return { demo: true };
  const r = await fetch(LENCO_API + '/collections/mobile-money', {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { Authorization: 'Bearer ' + cfg.secretKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: d.amount, currency: 'ZMW', reference: d.reference, phone: normalizePhone(d.phone), operator: d.operator, country: 'ZM', bearer: 'merchant' }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j && j.message) || ('Payment provider error (HTTP ' + r.status + ')'));
  return { provider_id: (j.data && j.data.id) || '' };
}
async function lencoVerify(env, cfg, row){
  if (!cfg.secretKey) return null;
  const url = row.provider_id
    ? LENCO_API + '/collections/' + encodeURIComponent(row.provider_id)
    : LENCO_API + '/collections/status/' + encodeURIComponent(row.reference);
  const r = await fetch(url, { signal: AbortSignal.timeout(10000), headers: { Authorization: 'Bearer ' + cfg.secretKey } });
  const j = await r.json().catch(() => ({}));
  return (j && j.data) || null;
}
/* Flutterwave Standard (hosted) checkout. The donor pays on
   checkout.flutterwave.com; we only ever verify server-side. */
async function flutterwaveCreate(env, cfg, d, origin){
  const r = await fetch(FLUTTERWAVE_API + '/payments', {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { Authorization: 'Bearer ' + cfg.secretKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tx_ref: d.reference, amount: d.amount, currency: d.currency,
      redirect_url: origin + '/friends/return?gateway=flutterwave',
      customer: { email: d.email, name: d.name, phonenumber: d.phone || undefined },
      customizations: { title: 'Kindline Care Foundation', description: 'Gift to Kindline Care Foundation' },
      meta: { reference: d.reference, source: 'kindline-friends' },
    }),
  });
  const j = await r.json().catch(() => ({}));
  const link = j && j.data && j.data.link;
  if (!r.ok || j.status !== 'success' || !link)
    throw new Error((j && j.message) || ('Payment provider error (HTTP ' + r.status + ')'));
  const u = new URL(link);
  if (u.protocol !== 'https:' || !/(^|\.)flutterwave\.com$/.test(u.hostname))
    throw new Error('Payment provider returned an unexpected checkout link');
  return { link, provider_id: '' };
}
async function flutterwaveVerify(env, cfg, row, txId){
  if (!cfg.secretKey) return null;
  const id = String(txId || row.provider_id || '').trim();
  const url = /^\d+$/.test(id)
    ? FLUTTERWAVE_API + '/transactions/' + encodeURIComponent(id) + '/verify'
    : FLUTTERWAVE_API + '/transactions/verify_by_reference?tx_ref=' + encodeURIComponent(row.reference);
  const r = await fetch(url, { signal: AbortSignal.timeout(10000), headers: { Authorization: 'Bearer ' + cfg.secretKey } });
  const j = await r.json().catch(() => ({}));
  return (j && j.status === 'success' && j.data) || null;
}
/* DPO Pay (API3G XML): createToken -> hosted pay page -> verifyToken.
   Demo mode talks to the DPO sandbox host with a test Company Token;
   Live mode talks to the live host. The token must match the mode. */
const dpoEndpoints = mode => mode === 'live'
  ? { api: 'https://secure.3gdirectpay.com/API/v6/', pay: 'https://secure.3gdirectpay.com/payv3.php?ID=' }
  : { api: 'https://secure1.sandbox.directpay.online/API/v6/', pay: 'https://secure1.sandbox.directpay.online/payv2.php?ID=' };
const xmlEsc = v => String(v ?? '').replace(/[<>&"']/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
const xmlTag = (xml, tag) => {
  const m = String(xml || '').match(new RegExp('<' + tag + '>([\\s\\S]*?)</' + tag + '>'));
  return m ? m[1].replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&').trim() : '';
};
async function dpoRequest(cfg, innerXml){
  const r = await fetch(dpoEndpoints(cfg.mode).api, {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/xml' },
    body: '<?xml version="1.0" encoding="utf-8"?><API3G><CompanyToken>' + xmlEsc(cfg.companyToken) + '</CompanyToken>' + innerXml + '</API3G>',
  });
  const text = await r.text().catch(() => '');
  if (!r.ok) throw new Error('Payment provider error (HTTP ' + r.status + ')');
  return text;
}
async function dpoCreate(env, cfg, d, origin){
  const [first, ...rest] = String(d.name || 'Friend').trim().split(/\s+/);
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const xml = await dpoRequest(cfg, '<Request>createToken</Request><Transaction>'
    + '<PaymentAmount>' + Number(d.amount).toFixed(2) + '</PaymentAmount>'
    + '<PaymentCurrency>' + xmlEsc(d.currency) + '</PaymentCurrency>'
    + '<CompanyRef>' + xmlEsc(d.reference) + '</CompanyRef>'
    + '<RedirectURL>' + xmlEsc(origin + '/friends/return?gateway=dpo') + '</RedirectURL>'
    + '<BackURL>' + xmlEsc(origin + '/friends') + '</BackURL>'
    + '<CompanyRefUnique>1</CompanyRefUnique><PTL>24</PTL>'
    + '<CustomerEmail>' + xmlEsc(d.email) + '</CustomerEmail>'
    + '<CustomerFirstName>' + xmlEsc(first) + '</CustomerFirstName>'
    + '<CustomerLastName>' + xmlEsc(rest.join(' ') || first) + '</CustomerLastName>'
    + (d.phone ? '<CustomerPhone>' + xmlEsc(d.phone) + '</CustomerPhone>' : '')
    + '</Transaction><Services><Service><ServiceType>' + xmlEsc(cfg.serviceType) + '</ServiceType>'
    + '<ServiceDescription>Gift to Kindline Care Foundation</ServiceDescription>'
    + '<ServiceDate>' + today + '</ServiceDate></Service></Services>');
  const result = xmlTag(xml, 'Result'), token = xmlTag(xml, 'TransToken');
  if (result !== '000' || !token)
    throw new Error(xmlTag(xml, 'ResultExplanation') || ('DPO Pay could not start that payment (result ' + (result || 'unknown') + ')'));
  return { link: dpoEndpoints(cfg.mode).pay + encodeURIComponent(token), provider_id: token };
}
async function dpoVerify(env, cfg, row){
  if (!cfg.companyToken || !row.provider_id) return null;
  const xml = await dpoRequest(cfg, '<Request>verifyToken</Request><TransactionToken>' + xmlEsc(row.provider_id) + '</TransactionToken>');
  return { Result: xmlTag(xml, 'Result'), ResultExplanation: xmlTag(xml, 'ResultExplanation'),
    TransactionApproved: xmlTag(xml, 'TransactionApproved'), CompanyRef: xmlTag(xml, 'CompanyRef'),
    TransactionAmount: xmlTag(xml, 'TransactionAmount') || xmlTag(xml, 'PaymentAmount'),
    TransactionCurrency: xmlTag(xml, 'TransactionCurrency') || xmlTag(xml, 'PaymentCurrency'),
    TransToken: xmlTag(xml, 'TransToken') };
}
/* State only ever moves pending -> successful|failed, and only after an
   authenticated provider re-verification whose amount/currency/reference
   match our record. A successful donation is never downgraded. */
async function refreshDonation(env, cfgOrPayments, row, opts = {}){
  if (!row || row.status !== 'pending') return row ? row.status : 'unknown';
  const gateway = GATEWAY_IDS.includes(row.gateway) ? row.gateway : 'lenco';
  const cfg = cfgOrPayments?.gateways ? cfgOrPayments.gateways[gateway] : cfgOrPayments;
  if (!cfg) return row.status;
  let ok = false, failed = false, mismatch = false, providerId = '';
  try{
    if (gateway === 'flutterwave'){
      const d = await flutterwaveVerify(env, cfg, row, opts.txId);
      if (!d) return row.status;
      const refOk = d.tx_ref === row.reference;
      const curOk = String(d.currency || '').toUpperCase() === String(row.currency || 'ZMW').toUpperCase();
      const amtOk = Number(d.amount) >= Number(row.amount) - 0.005;
      providerId = d.id ? String(d.id) : '';
      if (String(d.status).toLowerCase() === 'successful'){ ok = refOk && curOk && amtOk; mismatch = !ok; }
      else if (String(d.status).toLowerCase() === 'failed' && refOk) failed = true;
    } else if (gateway === 'dpo'){
      const d = await dpoVerify(env, cfg, row);
      if (!d) return row.status;
      const refOk = !d.CompanyRef || d.CompanyRef === row.reference;
      const curOk = !d.TransactionCurrency || d.TransactionCurrency.toUpperCase() === String(row.currency || 'ZMW').toUpperCase();
      const amtOk = !d.TransactionAmount || Math.abs(Number(d.TransactionAmount) - Number(row.amount)) < 0.005;
      if (d.Result === '000' && d.TransactionApproved === '1'){ ok = refOk && curOk && amtOk; mismatch = !ok; }
      else if (d.TransactionApproved === '0' && /declin|cancel|fail|reject/i.test(d.ResultExplanation || '')) failed = true;
    } else {
      const d = await lencoVerify(env, cfg, row);
      if (!d) return row.status;
      const amtOk = d.amount === undefined || Math.abs(Number(d.amount) - Number(row.amount)) < 0.005;
      const curOk = !d.currency || String(d.currency).toUpperCase() === String(row.currency || 'ZMW').toUpperCase();
      const refOk = !d.reference || d.reference === row.reference;
      const st = String(d.status || '').toLowerCase();
      providerId = d.id || '';
      if (st === 'successful'){ ok = amtOk && curOk && refOk; mismatch = !ok; }
      else if (st === 'failed' && amtOk && curOk && refOk) failed = true;
    }
  }catch{ return row.status; }
  if (ok){
    await env.DB.prepare("UPDATE donations SET status='successful', provider_id=COALESCE(NULLIF(provider_id,''),?) WHERE id=? AND status='pending'")
      .bind(providerId || row.provider_id || '', row.id).run();
    return 'successful';
  }
  if (failed){
    await env.DB.prepare("UPDATE donations SET status='failed' WHERE id=? AND status='pending'").bind(row.id).run();
    return 'failed';
  }
  if (mismatch) await logAudit(env, gateway, 'donation.verify_mismatch', row.reference + ' provider amount/currency/reference mismatch');
  return row.status;
}
/* Lenco webhook signatures: signature key HMAC-SHA512, saved webhook secret
   HMAC-SHA256. Either configured secret verifying is enough. */
function webhookSignatureOk(cfg, raw, sig){
  const checks = [];
  if (cfg.signatureKey) checks.push(createHmac('sha512', cfg.signatureKey).update(raw).digest('hex'));
  if (cfg.webhookSecret) checks.push(createHmac('sha256', cfg.webhookSecret).update(raw).digest('hex'));
  if (!checks.length) return null; // no secret configured
  return checks.some(expected => safeEqual(String(sig || '').toLowerCase(), expected));
}
/* Flutterwave v3 webhook: the dashboard secret hash arrives verbatim in the
   verif-hash header (newer integrations send flutterwave-signature, a
   base64 HMAC-SHA256 of the raw body keyed with the secret hash). Either
   verifying is enough; the payload is still never trusted. */
function flutterwaveWebhookOk(cfg, raw, headers){
  if (!cfg || !cfg.secretHash) return null;
  const verif = headers.get('verif-hash') || '';
  if (verif && safeEqual(verif, cfg.secretHash)) return true;
  const sig = headers.get('flutterwave-signature') || '';
  if (sig && safeEqual(sig, createHmac('sha256', cfg.secretHash).update(raw).digest('base64'))) return true;
  return false;
}
const publicUploadKeyOk = key => /^(site|partners)\/[A-Za-z0-9._-]+\.(png|jpe?g|webp|gif)$/i.test(String(key || ''));
const stripSecretSettings = rows => (rows || []).filter(r => !SECRET_SETTING_KEYS.has(r.k));
async function ensureDonationColumns(env){
  try{
    const info = await env.DB.prepare('PRAGMA table_info(donations)').all();
    const cols = new Set((info.results || []).map(r => r.name));
    if (!cols.has('provider_id')) await env.DB.prepare("ALTER TABLE donations ADD COLUMN provider_id TEXT DEFAULT ''").run();
    if (!cols.has('operator')) await env.DB.prepare("ALTER TABLE donations ADD COLUMN operator TEXT DEFAULT ''").run();
  }catch(e){ console.error('donation columns guard', e && e.message || e); }
}
async function notifyDonation(env, ctx, don, status){
  // Best-effort email only when Resend is actually configured; never faked.
  if (!env.RESEND_API_KEY || !ctx || !ctx.waitUntil) return;
  const from = env.EMAIL_FROM || 'Kindline Care Foundation <info@kindlinecare.org>';
  const send = (to, subject, text) => fetch('https://api.resend.com/emails', {
    method: 'POST', signal: AbortSignal.timeout(8000),
    headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to, subject, text }),
  }).catch(() => {});
  ctx.waitUntil((async () => {
    if (status === 'successful' && don.donor_email)
      await send(don.donor_email, 'Thank you for your gift to Kindline Care Foundation',
        `Thank you, ${don.donor_name || 'friend'}.\n\nYour gift of ${don.currency} ${Number(don.amount).toFixed(2)} (reference ${don.reference}) has been received. Restoring dignity. Creating opportunity.\n\nKindline Care Foundation`);
    const adminTo = env.ADMIN_EMAIL || 'admin@kindlinecare.org';
    await send(adminTo, `Kindline donation ${status}: ${don.reference}`,
      `Donation ${don.reference}: ${don.currency} ${Number(don.amount).toFixed(2)} from ${don.donor_name} <${don.donor_email}> is now ${status}. See Admin -> Donations.`);
  })());
}
async function imageFor(env, slot){
  const row = await env.DB.prepare('SELECT url FROM images WHERE slot=?').bind(slot).first();
  if (row && row.url) return row.url;
  const def = IMAGE_SLOTS.find(i => i[0] === slot);
  return def ? def[2] : '';
}

/* Social links (v1.7.0): editable in Admin -> Social Links, stored as
   social_<id>_url / social_<id>_enabled settings (no redeploy). Empty or
   disabled links are hidden everywhere. Legacy facebook/linkedin/tiktok
   settings remain as fallback until the social keys are first saved. */
const SOCIAL_PLATFORMS = [
  ['facebook','Facebook',['facebook.com','fb.com','fb.watch'],'https://www.facebook.com/YourPage'],
  ['instagram','Instagram',['instagram.com'],'https://www.instagram.com/yourhandle'],
  ['x','X',['x.com','twitter.com'],'https://x.com/yourhandle'],
  ['linkedin','LinkedIn',['linkedin.com'],'https://www.linkedin.com/company/your-company/'],
  ['tiktok','TikTok',['tiktok.com'],'https://www.tiktok.com/@yourhandle'],
  ['youtube','YouTube',['youtube.com','youtu.be'],'https://www.youtube.com/@yourchannel'],
  ['whatsapp','WhatsApp',['wa.me','api.whatsapp.com','chat.whatsapp.com','whatsapp.com'],'https://wa.me/260900000000'],
];
const SOCIAL_ICONS = {
  facebook:'<path d="M13.5 21v-7h2.4l.4-3h-2.8V9.1c0-.9.3-1.5 1.6-1.5h1.3V4.9c-.6-.1-1.4-.2-2.2-.2-2.2 0-3.7 1.3-3.7 3.8V11H8v3h2.5v7h3z"/>',
  instagram:'<rect x="3.5" y="3.5" width="17" height="17" rx="4.5" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="17.2" cy="6.8" r="1.3"/>',
  x:'<path d="M17.7 3H21l-7.3 8.3L22 21h-6.7l-5.2-6.3L4.2 21H1l7.8-8.9L2 3h6.9l4.7 5.7L17.7 3zm-1.2 16h1.9L7.1 4.9H5.1L16.5 19z"/>',
  linkedin:'<path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9h4v12H3zM9 9h3.8v1.7h.1c.5-1 1.8-2 3.8-2 4 0 4.8 2.6 4.8 6V21h-4v-5.5c0-1.3 0-3-1.9-3s-2.2 1.4-2.2 2.9V21H9z"/>',
  tiktok:'<path d="M16.6 3c.4 2 1.8 3.6 3.9 3.9v3c-1.5 0-2.9-.5-3.9-1.3v6.6c0 3.4-2.4 5.8-5.7 5.8A5.6 5.6 0 0 1 5.2 15c0-3.2 2.6-5.7 5.9-5.5v3.1c-1.5-.3-2.9.7-2.9 2.3 0 1.4 1.1 2.5 2.6 2.5 1.6 0 2.7-1.1 2.7-2.9V3h3.1z"/>',
  youtube:'<path d="M22 8.2a2.8 2.8 0 0 0-2-2C18.3 5.8 12 5.8 12 5.8s-6.3 0-8 .4a2.8 2.8 0 0 0-2 2A29 29 0 0 0 1.6 12 29 29 0 0 0 2 15.8a2.8 2.8 0 0 0 2 2c1.7.4 8 .4 8 .4s6.3 0 8-.4a2.8 2.8 0 0 0 2-2 29 29 0 0 0 .4-3.8 29 29 0 0 0-.4-3.8zM9.8 15.3V8.7L15.5 12z"/>',
  whatsapp:'<path d="M12 2.8a9.2 9.2 0 0 0-7.9 13.9L2.8 21.2l4.6-1.2A9.2 9.2 0 1 0 12 2.8zm5.2 13.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.4-.7-2.9-1.2-4.7-4.1-4.9-4.3-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.4.6-.4.5c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1.1 2.2 1.4 2.5 1.6.3.1.5.1.7-.1l1-1.2c.2-.3.4-.2.7-.1l2.1 1c.3.2.5.3.6.4 0 .1 0 .7-.2 1.2z"/>',
};
const socialIcon = id => `<svg class="socIc" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${SOCIAL_ICONS[id]||''}</svg>`;
function socialUrl(s, id){
  const v = s['social_'+id+'_url'];
  return (v === undefined ? (s[id] || '') : v).trim();
}
function socialLinks(s){
  return SOCIAL_PLATFORMS
    .map(([id,label]) => ({id,label,url:socialUrl(s,id),enabled:s['social_'+id+'_enabled'] !== '0'}))
    .filter(l => l.enabled && /^https:\/\//i.test(l.url));
}
const socialsHtml = (s, cls='socials') => {
  const links = socialLinks(s);
  return links.length ? `<div class="${cls}">${links.map(l=>`<a href="${esc(l.url)}" rel="noopener" target="_blank" aria-label="Kindline Care Foundation on ${l.label}">${socialIcon(l.id)}<span>${l.label}</span></a>`).join('')}</div>` : '';
};
const headSocialsHtml = s => {
  const links = socialLinks(s);
  return links.length ? `<div class="headSocials">${links.map(l=>`<a href="${esc(l.url)}" rel="noopener" target="_blank" aria-label="Kindline Care Foundation on ${l.label}" title="${l.label}">${socialIcon(l.id)}</a>`).join('')}</div>` : '';
};
function socialUrlProblem(id, label, hosts, url){
  if (!url) return '';
  if (url.length > 300) return label + ' link is too long.';
  let u; try { u = new URL(url); } catch { return label + ' link is not a valid URL — paste the full https:// address.'; }
  if (u.protocol !== 'https:') return label + ' link must start with https://.';
  const host = u.hostname.toLowerCase().replace(/^www\./,'');
  if (!hosts.some(h => host === h || host.endsWith('.'+h)))
    return label + ' link must be a ' + hosts[0] + ' address.';
  return '';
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
  share:'<circle cx="6" cy="12" r="2.6"/><circle cx="17.5" cy="5.5" r="2.6"/><circle cx="17.5" cy="18.5" r="2.6"/><path d="m8.3 10.8 6.9-4M8.3 13.2l6.9 4"/>',
  x:'<path d="M6 6l12 12M18 6L6 18"/>',
};
const icon = (name, cls='ic') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]||ICONS.heart}</svg>`;

const CSS = `
:root{--brand:#0072bc;--brandd:#005a96;--org:#f7941d;--orgd:#a85a00;--grn:#00a651;--grnd:#00703a;--blu:#0072bc;--blud:#005a96;--ink:#1c2733;--mut:#52616f;--bg:#fbf6ee;--paper:#fffdf9;--card:#fff;--line:#eadfce;--serif:Georgia,'Iowan Old Style','Times New Roman',serif;--sans:ui-sans-system,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;--shadow:0 18px 44px rgba(28,39,51,.10);--r:20px}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;font-family:var(--sans);color:var(--ink);background:var(--bg);line-height:1.65;font-size:16.5px;-webkit-font-smoothing:antialiased}
::selection{background:#d3e7f6}
a{color:var(--blud);text-decoration:none}a:hover{text-decoration:underline;text-underline-offset:3px}
:focus-visible{outline:3px solid var(--org);outline-offset:2px;border-radius:6px}
.skip{position:absolute;left:-9999px;top:0;background:var(--ink);color:#fff;padding:10px 18px;z-index:200;border-radius:0 0 12px 0;font-weight:700}
.skip:focus{left:0;color:#fff}
.wrap{max-width:1200px;margin:0 auto;padding:0 24px}
.rainbow{height:5px;background:linear-gradient(90deg,var(--brand) 0 25%,var(--org) 25% 50%,var(--grn) 50% 75%,var(--blu) 75% 100%)}
header.site{position:sticky;top:0;z-index:100;background:rgba(251,246,238,.88);backdrop-filter:blur(14px) saturate(1.4);border-bottom:1px solid rgba(234,223,206,.9)}
.nav{display:flex;align-items:center;gap:10px;padding:12px 24px}
.brand{display:flex;align-items:center;gap:12px;color:var(--ink);flex:none}
.brand:hover{text-decoration:none}
.brand img{height:50px;width:50px;aspect-ratio:1;object-fit:contain;flex:none}
.brand .wm{font-family:var(--serif);font-size:24px;line-height:1;color:var(--brandd);letter-spacing:.01em}
.brand .wm b{font-weight:400}
.brand small{display:block;font-family:var(--sans);font-weight:800;color:var(--grnd);font-size:10.5px;letter-spacing:.34em;margin-top:4px}
nav.main{margin-left:auto;display:flex;gap:2px;align-items:center}
nav.main a{color:var(--ink);font-weight:600;padding:9px 9px;border-radius:999px;font-size:14.5px;position:relative;white-space:nowrap}
nav.main a:hover{background:#f7ead9;text-decoration:none}
nav.main a[aria-current="page"]{color:var(--brandd);background:#e2eff9}
nav.main a[aria-current="page"]::after{content:"";position:absolute;left:14px;right:14px;bottom:4px;height:3px;border-radius:3px;background:linear-gradient(90deg,var(--brand),var(--org))}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:9px;background:linear-gradient(135deg,var(--brand),var(--brandd));color:#fff!important;font-weight:700;padding:14px 28px;border-radius:999px;border:0;cursor:pointer;font-size:16px;font-family:inherit;box-shadow:0 12px 26px rgba(0,90,150,.28);transition:transform .18s ease,box-shadow .18s ease}
.btn:hover{text-decoration:none;transform:translateY(-2px);box-shadow:0 16px 32px rgba(0,90,150,.34)}
.btn:active{transform:translateY(0)}
.btn .ic{transition:transform .18s ease}.btn:hover .ic{transform:translateX(3px)}
.btn.alt{background:transparent;color:var(--brandd)!important;box-shadow:inset 0 0 0 2px var(--brand)}
.btn.alt:hover{background:#e2eff9}
.btn.blue{background:linear-gradient(135deg,var(--blu),var(--blud));box-shadow:0 12px 26px rgba(0,90,150,.26)}
.btn.white{background:#fff;color:var(--brandd)!important;box-shadow:0 12px 26px rgba(0,0,0,.18)}
.btn.donate{margin-left:4px;padding:11px 20px;flex:none}
.menuBtn{display:none;margin-left:auto;background:#fff;border:1.5px solid var(--line);border-radius:12px;width:48px;height:48px;cursor:pointer;align-items:center;justify-content:center;color:var(--ink)}
.menuBtn svg{width:24px;height:24px}
.drawer{display:none}
.hero{position:relative;overflow:hidden;background:radial-gradient(720px 460px at 88% -10%,#fbe3c8 0,transparent 60%),radial-gradient(640px 520px at -12% 110%,#d9ebf8 0,transparent 55%),var(--bg)}
.heroGrid{display:grid;grid-template-columns:1.05fr .95fr;gap:56px;align-items:center;padding:72px 0 84px}
.eyebrow{display:inline-flex;align-items:center;gap:10px;text-transform:uppercase;letter-spacing:.22em;font-weight:800;font-size:12px;color:var(--orgd)}
.eyebrow::before{content:"";width:34px;height:3px;border-radius:3px;background:linear-gradient(90deg,var(--brand),var(--org))}
.hero h1{font-family:var(--serif);font-weight:400;font-size:clamp(44px,5.6vw,72px);line-height:1.04;margin:20px 0 22px;letter-spacing:-.01em}
.hero h1 em{font-style:italic;color:var(--brandd)}
.hero .sub2{font-size:20px;color:var(--mut);max-width:560px;margin:0}
.heroMeta{display:flex;gap:10px;flex-wrap:wrap;margin-top:30px}
.chip{display:inline-flex;align-items:center;gap:8px;background:#fff;border:1px solid var(--line);border-radius:999px;padding:8px 16px;font-size:14px;font-weight:650;color:var(--ink)}
.chip .dot{width:9px;height:9px;border-radius:50%}
.heroArt{position:relative}
.heroArt .frame{position:relative;z-index:1;border-radius:220px 220px 28px 28px;overflow:hidden;box-shadow:var(--shadow);aspect-ratio:4/4.6;max-height:600px;width:100%}
.heroArt .frame img{width:100%;height:100%;object-fit:cover;object-position:62% 50%;display:block;transform:scale(1.02)}
.heroArt::before{content:"";position:absolute;inset:22px -22px -22px 22px;border:3px solid var(--org);border-radius:220px 220px 28px 28px;opacity:.55;pointer-events:none}
.heroArt::after{content:"";position:absolute;z-index:0;inset:-24px 40% auto -24px;height:120px;background:radial-gradient(circle,#bcdcf3 2.2px,transparent 2.6px);background-size:18px 18px;opacity:.7;pointer-events:none}
.heroCard{position:absolute;z-index:2;left:-34px;bottom:38px;background:rgba(255,255,255,.96);border:1px solid var(--line);border-radius:18px;padding:16px 20px;box-shadow:var(--shadow);max-width:290px}
.heroCard b{font-family:var(--serif);font-weight:400;font-size:20px;color:var(--brandd);display:block;line-height:1.25}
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
.secHead.center .eyebrow::after{content:"";width:34px;height:3px;border-radius:3px;background:linear-gradient(90deg,var(--org),var(--brand))}
h2.sec{font-family:var(--serif);font-weight:400;font-size:clamp(32px,4vw,48px);margin:14px 0 12px;line-height:1.12;letter-spacing:-.01em}
h2.sec em{font-style:italic;color:var(--brandd)}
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
.card .thumb .tag{position:absolute;left:16px;bottom:14px;z-index:2;background:rgba(255,255,255,.94);color:var(--brandd);font-weight:800;font-size:11.5px;letter-spacing:.1em;text-transform:uppercase;padding:6px 12px;border-radius:999px}
.card .pad{padding:26px;display:flex;flex-direction:column;flex:1}
.card h3{margin:0 0 10px;font-size:22px;line-height:1.3;font-family:var(--serif);font-weight:400}
.card h3 a{color:var(--ink)}.card h3 a:hover{color:var(--brandd);text-decoration:none}
.mut{color:var(--mut)}
.card .more{margin-top:auto;padding-top:16px;font-weight:800;color:var(--brandd);display:inline-flex;gap:8px;align-items:center}
.card .more .ic{transition:transform .18s ease}.card:hover .more .ic{transform:translateX(4px)}
.accentBar{height:5px}
.split{display:grid;grid-template-columns:1fr 1fr;gap:60px;align-items:center}
.photoWrap{position:relative}
.photoWrap img.photo{width:100%;aspect-ratio:4/3.4;object-fit:cover;border-radius:28px;display:block;box-shadow:var(--shadow)}
.photoWrap::after{content:"";position:absolute;inset:auto -18px -18px auto;width:46%;height:46%;border-right:3px solid var(--grn);border-bottom:3px solid var(--grn);border-bottom-right-radius:28px;opacity:.5;pointer-events:none}
.vm{display:grid;grid-template-columns:1fr 1fr;gap:26px}
.vmCard{border-radius:26px;padding:38px;position:relative;overflow:hidden}
.vmCard.vision{background:linear-gradient(140deg,#0e2a42,#123a5c);color:#eef5fb}
.vmCard.mission{background:#fff;border:1px solid var(--line)}
.vmCard h3{font-family:var(--serif);font-weight:400;font-size:28px;margin:0 0 14px}
.vmCard .big{font-family:var(--serif);font-style:italic;font-size:24px;line-height:1.45;margin:0}
.vmCard p{margin:0;font-size:17px}
.vmCard .mark{position:absolute;right:-26px;bottom:-30px;width:150px;height:150px;aspect-ratio:1;object-fit:contain;opacity:.14;pointer-events:none}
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
.cta{position:relative;overflow:hidden;background:linear-gradient(125deg,var(--brandd),#003d66 70%);color:#fff;border-radius:32px;padding:60px;box-shadow:var(--shadow)}
.cta h2{font-family:var(--serif);font-weight:400;margin:0 0 14px;font-size:clamp(32px,4vw,46px);line-height:1.12}
.cta p{font-size:18.5px;color:#e6f1fa;max-width:620px;margin:0}
.cta .mark{position:absolute;right:-40px;top:50%;transform:translateY(-50%);width:320px;height:320px;aspect-ratio:1;object-fit:contain;opacity:.16;pointer-events:none}
.row{display:flex;gap:14px;flex-wrap:wrap;margin-top:30px}
.newsCard{max-width:640px;margin:52px auto 0;text-align:center;background:#fff;border:1px solid var(--line);border-radius:26px;padding:38px;box-shadow:0 12px 32px rgba(28,39,51,.06)}
.newsCard h3{font-family:var(--serif);font-weight:400;font-size:28px;margin:0 0 8px}
.subForm{display:flex;gap:10px;margin-top:20px}
form .field{margin-bottom:18px}
label{font-weight:700;display:block;margin-bottom:7px;font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#3d4b59}
input,textarea,select{width:100%;padding:14px 16px;border:1.5px solid #ddd2c0;border-radius:14px;font:inherit;background:#fffdf8;color:var(--ink);transition:border-color .15s,box-shadow .15s}
input::placeholder,textarea::placeholder{color:#93a1ae}
input:focus,textarea:focus,select:focus{outline:none;border-color:var(--brand);box-shadow:0 0 0 4px rgba(0,114,188,.16);background:#fff}
.formCard{background:#fff;border:1px solid var(--line);border-radius:26px;padding:34px;box-shadow:var(--shadow);position:relative;overflow:hidden}
.formCard::before{content:"";position:absolute;inset:0 0 auto;height:5px;background:linear-gradient(90deg,var(--brand),var(--org),var(--grn),var(--blu))}
.formCard h3{font-family:var(--serif);font-weight:400;font-size:26px;margin:4px 0 20px}
.presets{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:10px 0 18px}
.presets button{padding:14px 8px;border-radius:14px;border:2px solid var(--line);background:#fffdf8;font-weight:800;cursor:pointer;font-size:16px;font-family:inherit;transition:all .15s}
.presets button:hover{border-color:var(--brand);transform:translateY(-2px)}
.presets button.on{border-color:var(--brand);background:linear-gradient(135deg,var(--brand),var(--brandd));color:#fff;box-shadow:0 10px 22px rgba(0,90,150,.3)}
.notice{background:#fff6e3;border:1px solid #f0d9a4;border-left:5px solid var(--org);border-radius:16px;padding:18px 20px}
.err{background:#fdecec;border:1px solid #f3c2c2;border-left:5px solid #b3261e;border-radius:16px;padding:18px 20px}
.ok{background:#e9f7ee;border:1px solid #b6e4c8;border-left:5px solid var(--grn);border-radius:16px;padding:18px 20px}
.bankCard{background:linear-gradient(140deg,#1c2733,#26364a);color:#e8eff6;border-radius:22px;padding:28px;font-size:15.5px;box-shadow:var(--shadow)}
.bankCard .k{color:#9fb4c8;font-size:11.5px;letter-spacing:.14em;text-transform:uppercase;font-weight:800}
.bankCard .v{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:17px;margin:2px 0 14px;overflow-wrap:anywhere}
footer.site{background:#141d28;color:#b9c7d6;padding:72px 0 0;margin-top:0;position:relative}
footer.site::before{content:"";position:absolute;inset:0 0 auto;height:5px;background:linear-gradient(90deg,var(--brand) 0 25%,var(--org) 25% 50%,var(--grn) 50% 75%,var(--blu) 75%)}
footer.site a{color:#eef4fa}
.fgrid{display:grid;grid-template-columns:1.6fr .85fr .85fr .95fr 1.25fr;gap:38px}
.fbrand{display:flex;align-items:center;gap:14px;margin-bottom:18px}
.fbrand img{height:56px;width:56px;aspect-ratio:1;object-fit:contain;flex:none;background:#fff;border-radius:16px;padding:6px}
.fbrand .wm{font-family:var(--serif);font-size:26px;color:#fff;line-height:1}
.fbrand small{display:block;font-family:var(--sans);font-weight:800;color:#7fd6a8;font-size:10px;letter-spacing:.34em;margin-top:4px}
footer.site h4{color:#fff;font-size:13px;letter-spacing:.16em;text-transform:uppercase;margin:4px 0 18px}
footer.site .flinks a{display:block;padding:5px 0;color:#b9c7d6}
footer.site .flinks a:hover{color:#fff}
.socials{display:flex;gap:10px;margin-top:20px;flex-wrap:wrap}
.socIc{width:19px;height:19px;flex:none}
.socials a{gap:8px}
.headSocials{display:flex;gap:4px;align-items:center}
.headSocials a{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:999px;color:var(--brandd)}
.headSocials a:hover{background:#e2eff9;text-decoration:none}
@media(max-width:1180px){.headSocials{display:none}}
.socials a{border:1px solid #33465c;border-radius:999px;padding:8px 16px;font-weight:650;font-size:14px}
.socials a:hover{background:#1f2f42;text-decoration:none}
.lightSocials a{border-color:var(--line);color:var(--brandd);background:#fff}
.lightSocials a:hover{background:#e2eff9}
.drawerSocials{margin:10px 4px 4px}
.drawerSocials a{border:1px solid var(--line);color:var(--brandd)}
.fbottom{border-top:1px solid #24344a;margin-top:52px;padding:22px 0;display:flex;gap:16px;flex-wrap:wrap;justify-content:space-between;font-size:14px}
.pagehead{position:relative;overflow:hidden;background:radial-gradient(620px 380px at 92% -20%,#fbe3c8 0,transparent 60%),radial-gradient(520px 420px at -8% 120%,#d9ebf8 0,transparent 55%),var(--bg);border-bottom:1px solid var(--line)}
.pagehead .inner{padding:64px 0 58px;max-width:860px}
.pagehead h1{font-family:var(--serif);font-weight:400;font-size:clamp(38px,5vw,60px);margin:16px 0 14px;line-height:1.08;letter-spacing:-.01em}
.pagehead .sub2{font-size:19.5px;color:var(--mut);margin:0;max-width:720px}
.pagehead .mark{position:absolute;right:4%;top:50%;transform:translateY(-50%);width:230px;height:230px;aspect-ratio:1;object-fit:contain;opacity:.13;pointer-events:none}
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
.emptyState img{width:92px;height:92px;aspect-ratio:1;object-fit:contain;opacity:.9;margin-bottom:18px}
.emptyState h2{margin-top:0}
.detailHero{border-radius:28px;overflow:hidden;box-shadow:var(--shadow);margin-bottom:40px}
.detailHero img{width:100%;aspect-ratio:16/9;object-fit:cover;object-position:50% 38%;display:block}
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
.toast button{background:linear-gradient(135deg,var(--brand),var(--brandd));color:#fff;border:0;border-radius:999px;padding:10px 20px;font-weight:800;cursor:pointer;font-family:inherit;min-height:44px}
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
.legalNav{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 34px}
.legalNav a{display:inline-flex;align-items:center;min-height:44px;padding:8px 16px;border:1.5px solid var(--line);border-radius:999px;background:#fff;color:var(--ink);font-weight:650;font-size:14.5px}
.legalNav a:hover{border-color:var(--brand);text-decoration:none}
.legalNav a[aria-current="page"]{background:linear-gradient(135deg,var(--brand),var(--brandd));color:#fff;border-color:transparent}
.legalMeta{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:0 0 30px;color:var(--mut);font-size:14.5px;font-weight:650}
.legalBody{font-size:17.5px;line-height:1.75;color:#2c3a48;max-width:820px}
.legalBody p{margin:0 0 18px}
.legalBody h2{font-family:var(--serif);font-weight:400;font-size:29px;line-height:1.2;margin:40px 0 12px;color:var(--ink)}
.legalBody h3{font-family:var(--serif);font-weight:400;font-size:23px;margin:30px 0 10px;color:var(--ink)}
.legalBody h4{font-size:17px;margin:24px 0 8px}
.legalBody ul,.legalBody ol{margin:0 0 18px;padding-left:26px}
.legalBody li{margin-bottom:8px}
.legalBody blockquote{margin:0 0 18px;padding:16px 22px;border-left:5px solid var(--org);background:#fff6e3;border-radius:0 16px 16px 0}
.legalBody blockquote p{margin:0}
.legalBody hr{border:0;border-top:1px solid var(--line);margin:34px 0}
.legalBody code{background:#f3ead9;border-radius:6px;padding:1px 7px;font-size:.92em}
.previewBanner{background:#fff0d6;border:1px solid #f0d9a4;border-left:5px solid var(--org);border-radius:16px;padding:16px 20px;margin-bottom:28px;font-weight:650}
.badge.draft{background:#eceff3;color:#52616f}
@media(max-width:640px){.legalNav{flex-wrap:nowrap;overflow-x:auto;padding-bottom:8px;margin-bottom:24px;scrollbar-width:thin}.legalNav a{flex:none;white-space:nowrap}}
.formNote{font-size:14.5px;color:var(--mut);margin-top:14px}
.formNote a{font-weight:700}
@media print{
 header.site,footer.site,.legalNav,.toastWrap,.skip{display:none!important}
 body{background:#fff;font-size:12pt}
 section{padding:12px 0}
 .pagehead{border:0;background:#fff}
 .pagehead .inner{padding:12px 0}
 .legalBody{max-width:none}
 a{color:#000;text-decoration:none}
}
/* admin */
.adminShell{display:grid;grid-template-columns:264px 1fr;min-height:100vh;min-height:100svh;background:#f6f1e7}
.adminSide{background:#17222f;color:#c3d2e2;padding:26px 18px;position:sticky;top:0;height:100vh;height:100svh;overflow:auto}
.adminSide .fbrand{margin:0 6px 26px}
.adminSide nav a{display:flex;align-items:center;min-height:44px;gap:11px;color:#c3d2e2;font-weight:600;font-size:15px;padding:11px 14px;border-radius:12px;margin-bottom:3px}
.adminSide nav a:hover{background:#21303f;color:#fff;text-decoration:none}
.adminSide nav a[aria-current="page"]{background:linear-gradient(135deg,var(--brand),var(--brandd));color:#fff}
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
.loginBrand{background:linear-gradient(150deg,#0e2a42,#003d66 75%);color:#fff;padding:64px;display:flex;flex-direction:column;justify-content:center;position:relative;overflow:hidden}
.loginBrand .mark{position:absolute;right:-70px;bottom:-70px;width:380px;height:380px;aspect-ratio:1;object-fit:contain;opacity:.15}
.loginBrand h1{font-family:var(--serif);font-weight:400;font-size:clamp(38px,4.4vw,58px);line-height:1.08;margin:22px 0 16px}
.loginBrand p{color:#dbeaf6;font-size:18px;max-width:480px}
.loginFormSide{display:grid;place-items:center;padding:40px 24px;background:var(--bg)}
.loginCard{width:100%;max-width:440px}
@media(max-width:1140px){nav.main a{padding:9px 6px;font-size:14px}.brand .wm{font-size:20px}.brand img{height:44px;width:44px}.btn.donate{padding:11px 18px;margin-left:4px}}
@media(max-width:960px){
 nav.main{display:none}.btn.donate{margin-left:auto}.menuBtn{display:inline-flex;margin-left:auto}
 .drawer{display:block;position:absolute;left:16px;right:16px;top:calc(100% + 8px);background:#fff;border:1px solid var(--line);border-radius:22px;box-shadow:var(--shadow);padding:14px;opacity:0;transform:translateY(-8px);pointer-events:none;transition:opacity .2s ease,transform .2s ease}
 .drawer.open{opacity:1;transform:none;pointer-events:auto}
 .drawer a{display:flex;justify-content:space-between;align-items:center;padding:14px 16px;border-radius:14px;color:var(--ink);font-weight:650;font-size:17px}
 .drawer a:hover,.drawer a[aria-current="page"]{background:#e2eff9;color:var(--brandd);text-decoration:none}
 .heroGrid{grid-template-columns:1fr;gap:44px;padding:52px 0 76px}
 .heroArt{max-width:520px}.heroArt .frame{aspect-ratio:4/3.6}
 .heroCard{left:14px;bottom:16px}
 .pathways{grid-template-columns:1fr;margin-top:-30px}
 .split,.vm{grid-template-columns:1fr;gap:38px}
 .fgrid{grid-template-columns:1fr 1fr}
 section{padding:60px 0}.cta{padding:38px 28px}.cta .mark{width:200px;height:200px;opacity:.1}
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
 .wrap{padding:0 18px}.nav{padding:12px 18px}.brand img{height:44px;width:44px}.brand .wm{font-size:20px}
 .btn.donate{padding:11px 18px;font-size:15px}
 .fgrid{grid-template-columns:1fr;gap:34px}
 .formCard{padding:26px 22px}.presets{grid-template-columns:repeat(3,1fr)}
 .hero h1{font-size:42px}.detailHero img{aspect-ratio:16/10}
}

/* --- media scaling + small-viewport fixes (v1.4.3) --- */
img{max-width:100%;height:auto}
picture{display:block}
.heroArt .frame picture,.card .thumb picture{width:100%;height:100%}
.grid{grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr))}
.gridNews{grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),384px))}
.values{grid-template-columns:repeat(auto-fit,minmax(min(196px,100%),1fr))}
.stats{grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr))}
.stat{min-width:0;overflow-wrap:anywhere}
.statGrid{grid-template-columns:repeat(auto-fit,minmax(min(168px,100%),1fr))}
.menuBtn{flex:none}
.adminSide .who button{white-space:nowrap;flex:none}
.adminSide .who{overflow-wrap:anywhere}
.previewBanner a{display:inline-block;padding:10px 4px}
.contactLine a{display:inline-block;padding:10px 0}
.brand{min-width:0}
.brand .wm,.brand small,.fbrand .wm,.fbrand small{white-space:nowrap}
.card h3 a{display:inline-block;padding:9px 0}
.card .more{min-height:44px}
.crumbs a{display:inline-flex;align-items:center;min-height:44px;padding:0 4px}
.fbottom a{display:inline-flex;align-items:center;min-height:44px;padding:0 4px}
.partners img{max-width:100%}
.path{min-height:44px}
@media(max-width:960px){
 .photoWrap{max-width:560px;margin-inline:auto;width:100%}
 .statGrid{grid-template-columns:repeat(2,minmax(0,1fr))}
 .adminMain h1{font-size:34px}
}
@media(max-width:560px){
 .heroArt .frame{aspect-ratio:4/3.2;border-radius:160px 160px 24px 24px}
 .heroArt .frame img{object-position:58% 38%}
 .heroArt::before{inset:16px -12px -12px 12px;border-radius:160px 160px 24px 24px}
 .heroCard{left:14px;right:14px;max-width:none;padding:14px 16px}
 .heroCard b{font-size:18px}
 .heroArt .frame{aspect-ratio:4/3.6}
 .photoWrap img.photo{aspect-ratio:4/3.1}
 .photoWrap::after{inset:auto -8px -8px auto}
 .cta{padding:34px 24px}
 .vmCard{padding:28px 24px}
 .emptyState{padding:40px 22px}
 .newsCard{padding:30px 22px}
 .loginBrand{padding:36px 24px}
 .adminMain{padding:26px 16px 52px}
 .statGrid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
 .statGrid .stat{padding:16px}
 .statGrid .stat b{font-size:30px}
 table th,table td{padding:10px 11px}
}
@media(max-width:430px){
 .wrap{padding:0 16px}
 .brand img{height:40px;width:40px}
 .brand .wm{font-size:18px}
 .brand small{font-size:9px;letter-spacing:.26em}
 .btn.donate{display:none}.menuBtn{margin-left:auto}
 .nav{gap:10px;padding:10px 16px}
 .hero h1{font-size:38px}
 .presets{grid-template-columns:repeat(3,1fr)}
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
<meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#005a96"><meta name="app-version" content="${VERSION}"><link rel="icon" type="image/png" href="/logo-mark-128.png"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon-192.png"><style>${CSS}</style></head><body>
<a class="skip" href="#main">Skip to content</a>
<header class="site"><div class="rainbow"></div><div class="wrap nav">
<a class="brand" href="/" aria-label="Kindline Care Foundation — home">${LOGO_IMG(50)}<span><span class="wm">Kindline <b>Care</b></span><small>FOUNDATION</small></span></a>
<nav class="main" aria-label="Main">${navLinks}</nav>
${headSocialsHtml(s)}<a class="btn donate" href="/friends">Friends</a>
<button class="menuBtn" type="button" aria-expanded="false" aria-controls="drawer" aria-label="Open menu">${icon('menu')}</button>
<nav class="drawer" id="drawer" aria-label="Mobile">${navLinks}<a href="/friends">Friends ${icon('heart')}</a>${socialsHtml(s,'socials drawerSocials')}</nav>
</div></header>
<main id="main">${body}</main>
<footer class="site"><div class="wrap"><div class="fgrid">
<div><div class="fbrand">${LOGO_IMG(56)}<span><span class="wm">Kindline Care</span><small>FOUNDATION</small></span></div>
<p>${esc(s.footer_note)}</p>
${socialsHtml(s)}</div>
<div><h4>Explore</h4><div class="flinks"><a href="/about">About Us</a><a href="/programmes">Programmes</a><a href="/impact">Impact</a><a href="/partners">Partners</a><a href="/news">News</a></div></div>
<div><h4>Get Involved</h4><div class="flinks"><a href="/friends">Friends</a><a href="/volunteer">Volunteer</a><a href="/get-involved">Ways to Help</a><a href="/contact">Contact</a></div></div>
<div><h4>Legal</h4><div class="flinks"><a href="/legal">Legal Centre</a><a href="/privacy">Privacy Notice</a><a href="/terms">Terms of Use</a><a href="/cookies">Cookie Notice</a><a href="/donations-policy">Donations &amp; Refunds</a><a href="/safeguarding">Safeguarding</a><a href="/complaints">Complaints</a><a href="/accessibility">Accessibility</a><a href="/data-rights">Your Data Rights</a><a href="/volunteer-code">Volunteer Code</a></div></div>
<div><h4>Contact</h4><div class="flinks"><a href="mailto:${esc(s.contact_email)}">${esc(s.contact_email)}</a><a href="tel:${esc(s.contact_phone.replace(/\s/g,''))}">${esc(s.contact_phone)}</a><a href="tel:${esc(s.contact_phone2.replace(/\s/g,''))}">${esc(s.contact_phone2)}</a></div>
<p>${esc(s.contact_address)}<br>Service area: ${esc(s.service_area)}</p></div>
</div><div class="fbottom"><span>© ${new Date().getFullYear()} Kindline Care Foundation. All rights reserved.</span>
<span><a href="/legal">Legal Centre</a> &nbsp;·&nbsp; <a href="/privacy">Privacy</a> &nbsp;·&nbsp; <a href="/terms">Terms</a> &nbsp;·&nbsp; <a href="/cookies">Cookies</a> &nbsp;·&nbsp; <a href="/status">Status</a> &nbsp;·&nbsp; <a href="/admin/login">Admin</a></span></div></div></footer>
${SCRIPT}</body></html>`;
}
const pagehead = (kicker,title,sub) => `<div class="pagehead">${MARK_IMG}<div class="wrap"><div class="inner">
<div class="crumbs"><a href="/">Home</a> &nbsp;/&nbsp; ${esc(kicker)}</div>
<div class="eyebrow">${esc(kicker)}</div><h1>${esc(title)}</h1>${sub?`<p class="sub2">${esc(sub)}</p>`:''}</div></div></div>`;
const paras = t => String(t||'').split(/\n{2,}/).map(p=>`<p>${esc(p).replace(/\n/g,'<br>')}</p>`).join('');
const ACCENTS = ['var(--brand)','var(--org)','var(--grn)','var(--brandd)'];

/* Responsive derivatives for the bundled photos. Admin-uploaded /uploads/
   images have no derivatives, so they render as a plain <img> and scale via
   the object-fit/aspect-ratio CSS. */
const DERIV = {
  '/images/child-development.jpg': [480, 768, 916],
  '/images/volunteers.jpg': [480, 777],
  '/images/wesap.jpg': [480, 768, 1080],
};
function pic(src, {alt='', cls='', sizes='100vw', loading='lazy', w=800, h=500, fp=false} = {}){
  const widths = DERIV[src];
  const attrs = `${cls?` class="${cls}"`:''} alt="${esc(alt)}" ${loading?`loading="${loading}" `:''}decoding="async" width="${w}" height="${h}"${fp?' fetchpriority="high"':''}`;
  if(!widths) return `<img src="${esc(src)}"${attrs}>`;
  const base = src.replace(/\.jpg$/, '');
  const jpg = widths.map(x => `${x === widths[widths.length-1] ? src : `${base}-${x}.jpg`} ${x}w`).join(', ');
  const webp = widths.map(x => `${x === widths[widths.length-1] ? `${base}.webp` : `${base}-${x}.webp`} ${x}w`).join(', ');
  return `<picture><source type="image/webp" srcset="${webp}" sizes="${sizes}"><img src="${esc(src)}" srcset="${jpg}" sizes="${sizes}"${attrs}></picture>`;
}
const LOGO_IMG = (px) => `<img src="/logo-mark-128.png" srcset="/logo-mark-128.png 128w, /logo-mark-256.png 256w" sizes="${px}px" alt="" width="${px}" height="${px}">`;
const MARK_IMG = `<img class="mark" src="/logo-mark-256.png" alt="" aria-hidden="true" width="256" height="256" loading="lazy" decoding="async">`;
const progCard = (p,i=0) => `<article class="card rv"><div class="accentBar" style="background:${ACCENTS[i%4]}"></div>${p.image?`<div class="thumb">${pic(p.image,{alt:p.title,sizes:'(max-width:640px) calc(100vw - 36px), (max-width:1100px) 50vw, 384px',w:800,h:500})}<span class="tag">${esc(p.subtitle)}</span></div>`:''}<div class="pad"><h3><a href="/programmes/${esc(p.slug)}">${esc(p.title)}</a></h3><p class="mut" style="margin:0">${esc(p.summary)}</p><a class="more" href="/programmes/${esc(p.slug)}">Learn more ${icon('arrow')}</a></div></article>`;
const newsCard = (n,i=0) => `<article class="card rv"><div class="accentBar" style="background:${ACCENTS[(i+1)%4]}"></div>${n.image?`<div class="thumb">${pic(n.image,{alt:n.title,sizes:'(max-width:640px) calc(100vw - 36px), 384px',w:800,h:500})}<span class="tag">${esc(n.category)}</span></div>`:''}<div class="pad"><p class="small mut" style="margin:0 0 8px;font-weight:700;letter-spacing:.06em;text-transform:uppercase">${fmtDate(n.created_at)}</p><h3><a href="/news/${esc(n.slug)}">${esc(n.title)}</a></h3><p class="mut" style="margin:0">${esc(n.excerpt)}</p><a class="more" href="/news/${esc(n.slug)}">Read more ${icon('arrow')}</a></div></article>`;
const secHead = (kicker,title,lead,center=false) => `<div class="secHead rv${center?' center':''}"><div class="eyebrow">${esc(kicker)}</div><h2 class="sec">${title}</h2>${lead?`<p class="lead">${lead}</p>`:''}</div>`;
const valuesHtml = () => `<div class="values">${VALUES.map(([n,d],i)=>`<div class="val rv"><div class="disc" style="background:${ACCENTS[i%4]}">${icon(['shield','heart','hand','users','spark'][i%5])}</div><h4>${n}</h4><p>${d}</p></div>`).join('')}</div>`;
const vmHtml = s => `<div class="vm"><div class="vmCard vision rv">${MARK_IMG}<div class="eyebrow" style="color:#a9d2f0">Our Vision</div><p class="big" style="margin-top:16px">“${esc(s.vision)}”</p></div>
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
  <div class="row"><a class="btn" href="/friends">Become a Friend ${icon('heart')}</a><a class="btn alt" href="/programmes">Explore programmes</a></div>
  <div class="heroMeta"><span class="chip"><span class="dot" style="background:var(--brand)"></span>Orphans &amp; vulnerable children</span>
  <span class="chip"><span class="dot" style="background:var(--org)"></span>Widows</span>
  <span class="chip"><span class="dot" style="background:var(--grn)"></span>${esc(s.service_area)}</span></div></div>
  <div class="heroArt"><div class="frame">${pic(hero,{alt:'Children and community members at a Kindline Care Foundation gathering',sizes:'(max-width:960px) min(520px, calc(100vw - 36px)), 540px',loading:'',fp:true,w:916,h:534})}</div>
  <div class="heroCard"><b>My care. Your care. Our care.</b><span>Community-led support from ${esc(s.contact_address)} to ${esc(s.service_area)}.</span></div></div>
  </div>
  <div class="pathways">
  <a class="path rv" href="/programmes/child-support-development"><span class="disc" style="background:var(--blu)">${icon('book')}</span><span><h3>Children learning</h3><p>Education support, literacy and wellbeing for orphans and vulnerable children.</p></span></a>
  <a class="path rv" href="/programmes/wesap"><span class="disc" style="background:var(--brand)">${icon('heart')}</span><span><h3>Widows rebuilding</h3><p>WESAP skills training that turns practical ability into income and independence.</p></span></a>
  <a class="path rv" href="/programmes/community-development"><span class="disc" style="background:var(--grn)">${icon('users')}</span><span><h3>Communities leading</h3><p>Water, health outreach and local projects owned by the community itself.</p></span></a>
  </div></div></div>
  <section><div class="wrap split"><div class="photoWrap rv">${pic(about,{alt:'A Kindline volunteer talking with children',cls:'photo',sizes:'(max-width:960px) calc(100vw - 36px), 560px',w:1080,h:918})}</div>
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
  <section><div class="wrap"><div class="cta rv">${MARK_IMG}
  <div class="eyebrow" style="color:#a9d2f0">Join the care line</div>
  <h2 style="margin-top:16px">My care. Your care.<br>Our care.</h2>
  <p>Volunteer, partner, or give — every act of care helps a child learn and a widow rebuild with dignity.</p>
  <div class="row"><a class="btn white" href="/get-involved">Get involved ${icon('arrow')}</a><a class="btn alt" href="/volunteer" style="color:#fff!important;box-shadow:inset 0 0 0 2px rgba(255,255,255,.75)">Volunteer</a></div></div>
  <div class="newsCard rv"><h3>Stay in the loop</h3><p class="mut" style="margin:0">Occasional updates from the Foundation. No spam, <a href="/unsubscribe">unsubscribe anytime</a>.</p>
  <form class="subForm" method="post" action="/subscribe">${honeypot}<input type="email" name="email" required placeholder="Your email address" aria-label="Email address" autocomplete="email"><button class="btn blue" type="submit">Subscribe</button></form>
  <p class="formNote">We use your email only to send updates you asked for. See our <a href="/privacy">Privacy Notice</a> and <a href="/cookies">Cookie Notice</a>.</p></div>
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
    <div class="photoWrap rv">${pic(about,{alt:'Kindline Care Foundation community',cls:'photo',sizes:'(max-width:960px) calc(100vw - 36px), 560px',w:1080,h:918})}</div></div></section>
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
    ${(stats.results||[]).length?`<div class="stats">${stats.results.map((st,i)=>`<div class="stat rv" style="border-top-color:${ACCENTS[i%4]}"><b>${statValue(st)}</b><span>${esc(st.label)}</span>${st.description?`<div class="small">${esc(st.description)}</div>`:''}</div>`).join('')}</div>`:`<div class="split"><div class="rv"><div class="eyebrow">Dignity first</div><h2 class="sec">Change starts with <em>care</em></h2><p class="lead">From WESAP skills training for widows to education support for vulnerable children, our work in ${esc(s.service_area)} is community-led and dignity-first.</p><div class="row"><a class="btn" href="/programmes">Explore our programmes ${icon('arrow')}</a><a class="btn alt" href="/friends">Support the work</a></div></div><div class="photoWrap rv">${pic(await imageFor(env,'wesap'),{alt:'WESAP participants together outdoors',cls:'photo',sizes:'(max-width:960px) calc(100vw - 36px), 560px',w:1080,h:918})}</div></div>`}
    ${(stories.results||[]).length?`<div style="margin-top:64px">${secHead('Stories','Lives <em>changed</em>','')}</div><div class="grid">${stories.results.map((st,i)=>`<article class="card rv"><div class="accentBar" style="background:${ACCENTS[i%4]}"></div>${st.image?`<div class="thumb">${pic(st.image,{alt:'',sizes:'(max-width:640px) calc(100vw - 36px), (max-width:1100px) 50vw, 384px',w:800,h:500})}</div>`:''}<div class="pad"><h3>${esc(st.title)}</h3><p class="mut" style="margin:0">${esc(st.body)}</p>${st.author?`<p class="small" style="margin-top:16px"><strong>${esc(st.author)}</strong>${st.author_role?' · '+esc(st.author_role):''}</p>`:''}</div></article>`).join('')}</div>`:''}
    </div></section>`;
    return layout(env,s,{title:'Impact',path,body});
  }
  if(path==='/partners'){
    const partners = await env.DB.prepare("SELECT * FROM partners WHERE logo<>'' OR name<>'' ORDER BY slot").all();
    const list = partners.results||[];
    const body = pagehead('Partners','Our Partners','Those who stand with us.') + `<section><div class="wrap">
    ${list.length?`<div class="grid">${list.map(p=>`<article class="card"><div class="pad" style="text-align:center">${p.logo?`<img src="${esc(p.logo)}" alt="${esc(p.name)}" style="height:84px;width:auto;max-width:100%;object-fit:contain" width="280" height="84" loading="lazy" decoding="async">`:''}<h3>${esc(p.name)}</h3><p class="mut">${esc(p.description)}</p>${p.url?`<a href="${esc(p.url)}" rel="noopener" style="font-weight:800">Visit →</a>`:''}</div></article>`).join('')}</div>`
    :`<div class="emptyState rv"><img src="/logo-mark-256.png" srcset="/logo-mark-128.png 128w, /logo-mark-256.png 256w" sizes="92px" alt="" width="92" height="92" loading="lazy"><div class="eyebrow" style="justify-content:center">Partner with Kindline</div><h2 class="sec">Stand with <em>us</em></h2><p class="lead">We partner with companies, churches, and organisations to amplify impact for orphans, vulnerable children and widows. Partner logos will appear here as partnerships are confirmed.</p><div class="row" style="justify-content:center"><a class="btn" href="/contact">Start a conversation ${icon('arrow')}</a><a class="btn alt" href="/programmes">See the work</a></div></div>`}
    </div></section>`;
    return layout(env,s,{title:'Partners',path,body});
  }
  if(path==='/news'){
    const news = await env.DB.prepare('SELECT * FROM news WHERE published=1 ORDER BY created_at DESC').all();
    return layout(env,s,{title:'News',path,body:pagehead('News','News & Updates','Activities, events and announcements from the Foundation.')+`<section><div class="wrap"><div class="grid gridNews">${(news.results||[]).map((n,i)=>newsCard(n,i)).join('')||'<div class="emptyState rv"><img src="/logo-mark-256.png" srcset="/logo-mark-128.png 128w, /logo-mark-256.png 256w" sizes="92px" alt="" width="92" height="92" loading="lazy"><h2 class="sec">No updates yet</h2><p class="lead">News from the Foundation will appear here.</p></div>'}</div></div></section>`});
  }
  if(path==='/get-involved' || path==='/volunteer'){
    const vol = path==='/volunteer';
    const body = pagehead('Get involved', vol?'Volunteer with Kindline':'Get Involved','Your support transforms lives. Here is how you can make a difference today.') + `
    <section><div class="wrap"><div class="grid">
    <article class="card rv"><div class="accentBar" style="background:var(--grn)"></div><div class="pad"><span class="disc" style="width:52px;height:52px;border-radius:16px;display:grid;place-items:center;color:#fff;background:var(--grn);margin-bottom:18px">${icon('users')}</span><h3>Individual Volunteering</h3><p class="mut" style="margin:0">Join our team of dedicated volunteers. Whether you have specific skills or just a heart to serve, we have a place for you.</p><a class="more" href="#apply">Apply below ${icon('arrow')}</a></div></article>
    <article class="card rv"><div class="accentBar" style="background:var(--brand)"></div><div class="pad"><span class="disc" style="width:52px;height:52px;border-radius:16px;display:grid;place-items:center;color:#fff;background:var(--brand);margin-bottom:18px">${icon('heart')}</span><h3>Sponsor a Child or Widow</h3><p class="mut" style="margin:0">Make a personal impact — sponsorship covers education essentials and small business start-up costs.</p><a class="more" href="/contact">Contact us ${icon('arrow')}</a></div></article>
    <article class="card rv"><div class="accentBar" style="background:var(--blu)"></div><div class="pad"><span class="disc" style="width:52px;height:52px;border-radius:16px;display:grid;place-items:center;color:#fff;background:var(--blu);margin-bottom:18px">${icon('hand')}</span><h3>Corporate Partnerships</h3><p class="mut" style="margin:0">We partner with companies, churches, and other organisations to amplify our impact.</p><a class="more" href="/partners">Partner today ${icon('arrow')}</a></div></article>
    </div>
    <div class="split" id="apply" style="margin-top:72px;align-items:start"><div class="rv"><div class="eyebrow">Volunteer</div><h2 class="sec">Volunteer <em>application</em></h2>
    <p class="lead">Tell us about yourself and how you would like to help. We will get back to you.</p>
    <div class="photoWrap" style="margin-top:26px">${pic(about,{alt:'Kindline volunteers',cls:'photo',sizes:'(max-width:960px) calc(100vw - 36px), 560px',w:1080,h:918})}</div></div>
    <form method="post" action="/volunteer" class="formCard rv">${honeypot}<h3>Tell us about yourself</h3>
    <div class="field"><label>Full name</label><input name="name" required></div>
    <div class="field"><label>Email</label><input name="email" type="email" required></div>
    <div class="field"><label>Phone</label><input name="phone"></div>
    <div class="field"><label>Location</label><input name="location" placeholder="e.g. Lusaka"></div>
    <div class="field"><label>Skills &amp; interests</label><input name="skills" placeholder="e.g. teaching, tailoring, driving"></div>
    <div class="field"><label>Availability</label><input name="availability" placeholder="e.g. weekends"></div>
    <div class="field"><label>Why Kindline?</label><textarea name="message" rows="4"></textarea></div>
    <button class="btn" type="submit">Submit application</button>
    <p class="formNote">By applying you agree to our <a href="/volunteer-code">Volunteer Code of Conduct</a> and <a href="/safeguarding">Safeguarding &amp; Child Protection Policy</a>. How we handle your details: <a href="/privacy">Privacy Notice</a>.</p></form></div></div></section>`;
    return layout(env,s,{title:vol?'Volunteer':'Get Involved',path,body});
  }
  if(path==='/friends'){
    const payments = await paymentsConfig(env);
    const liveIds = payments.liveGateways;
    const live = liveIds.length > 0;
    const onlyLenco = live && liveIds.every(id => id === 'lenco');
    const presets=[10,20,30,50,100,500];
    const liveNames = liveIds.map(id => GATEWAY_LABELS[id]).join(' · ');
    const gatewayField = liveIds.length > 1
      ? `<div class="field"><label>How would you like to give?</label>${liveIds.map((id,i)=>`<label style="font-weight:600;display:block;margin:6px 0"><input type="radio" name="gateway" value="${id}" style="width:auto" ${i===0?'checked':''}> ${esc(GATEWAY_LABELS[id])}${id==='lenco'?' — approve a prompt on your phone':id==='flutterwave'?' — card or mobile money on Flutterwave’s secure page':' — card or mobile money on DPO Pay’s secure page'}</label>`).join('')}</div>`
      : live ? `<input type="hidden" name="gateway" value="${liveIds[0]}">` : '';
    const body = pagehead('Friends','Become a Friend of Kindline','Friends give so a child can learn and a widow can rebuild her life with dignity, hope, and independence. Every kwacha helps.') + `
    <section><div class="wrap split" style="align-items:start"><div class="rv">
    <div class="eyebrow">Give today</div><h2 class="sec">Every amount <em>helps</em></h2>
    <p class="lead">Small notes, big change — give in kwacha or any currency. K500 could provide school supplies for one child; K1,000 could support skills training; K1,500 could fund a business starter kit for a widow.</p>
    ${live
      ? `<div class="ok"><strong>Online giving is live</strong> via ${esc(liveNames)}. ${onlyLenco ? 'You approve the mobile-money prompt on your own phone, and we never see your PIN.' : 'Card details are entered only on the payment provider’s secure page — never on this website.'} Bank transfer is also available below.</div>`
      : `<div class="notice"><strong>Online giving is in demo mode</strong> while the Foundation completes its payment setup — the form below records a demo pledge and <strong>no money moves</strong>. To give today, use the bank transfer details.</div>`}
    <h3 style="margin:36px 0 16px;font-family:var(--serif);font-weight:400;font-size:26px">Bank transfer <span class="badge">LIVE</span></h3>
    <div class="bankCard">
    <div class="k">Account Name</div><div class="v">${esc(s.bank_account_name)}</div>
    <div class="k">Account No.</div><div class="v">${esc(s.bank_account_no)}</div>
    <div class="k">Bank</div><div class="v">${esc(s.bank_name)}</div>
    <div class="k">Branch</div><div class="v">${esc(s.bank_branch)}</div>
    <div class="k">Swift Code</div><div class="v" style="margin-bottom:0">${esc(s.bank_swift)}</div></div>
    </div>
    <form method="post" action="/friends" class="formCard rv" id="donateForm">${honeypot}
    <h3>Give online ${live ? '<span class="badge">LIVE</span>' : '<span class="badge demo">DEMO</span>'}</h3>
    <label>Choose an amount (ZMW)</label>
    <div class="presets">${presets.map(a=>`<button type="button" data-amt="${a}">K${a}</button>`).join('')}</div>
    <div class="field"><label>Amount</label><input name="amount" id="amount" type="number" min="1" max="1000000" step="0.01" required placeholder="e.g. 50"></div>
    <div class="field"><label>Currency</label><select name="currency">${onlyLenco ? '<option>ZMW</option>' : '<option>ZMW</option><option>USD</option><option>GBP</option><option>EUR</option><option>ZAR</option>'}</select>${onlyLenco ? '<p class="small mut">Mobile-money giving is in Zambian kwacha (ZMW). For other currencies, please use bank transfer.</p>' : ''}</div>
    ${gatewayField}
    <div class="field"><label>Your name</label><input name="name" required></div>
    <div class="field"><label>Email</label><input name="email" type="email" required></div>
    <div class="field"><label>Phone${onlyLenco ? ' (mobile money)' : live ? ' (mobile money — required for Lenco)' : ' — optional in demo mode'}</label><input name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="0976 000 000" ${onlyLenco ? 'required' : ''}>${liveIds.includes('lenco') ? '<p class="small mut">For Lenco: MTN, Airtel or Zamtel. Your name, number and amount are shared with Lenco and your operator to request your approval; we never see your PIN.</p>' : ''}</div>
    <input type="hidden" name="idempotency" id="idem">
    <button class="btn" type="submit" style="width:100%;justify-content:center">${live ? 'Give now' : 'Give (demo)'}</button>
    <p class="small mut">${esc(live && /demo/i.test(s.donate_note) ? 'Every amount helps. Nothing is taken without your approval on your phone or on the provider’s secure page. Bank transfer details are also available on this page.' : (!live && !/demo/i.test(s.donate_note) ? s.donate_note + ' Online giving is currently in demo mode — no money moves through this form yet.' : s.donate_note))}</p>
    <p class="formNote">Please read our <a href="/donations-policy">Donations &amp; Refunds Policy</a> before giving. Your details are handled under our <a href="/privacy">Privacy Notice</a> — donors are never auto-subscribed to the newsletter.</p></form></div></section>
`;
    return layout(env,s,{title:'Friends',desc:'Become a Friend of Kindline Care Foundation — give online by mobile money or card, or by bank transfer, to support orphans, vulnerable children and widows in Zambia.',path,body});
  }
  if(path==='/contact'){
    const body = pagehead('Contact','Contact Us','We would love to hear from you.') + `
    <section><div class="wrap split" style="align-items:start"><div class="rv">
    <div class="eyebrow">Talk to us</div><h2 class="sec">General <em>enquiries</em></h2>
    <div class="contactLine"><span class="disc" style="background:var(--brand)">${icon('mail')}</span><span><b>Email</b><span><a href="mailto:${esc(s.contact_email)}">${esc(s.contact_email)}</a></span></span></div>
    <div class="contactLine"><span class="disc" style="background:var(--org)">${icon('phone')}</span><span><b>Phone</b><span>${esc(s.contact_phone)}<br>${esc(s.contact_phone2)}</span></span></div>
    <div class="contactLine"><span class="disc" style="background:var(--grn)">${icon('pin')}</span><span><b>Visit</b><span>${esc(s.contact_address)}</span><br><span class="mut" style="font-size:15px;font-weight:500">Service area: ${esc(s.service_area)}</span></span></div>
    ${socialsHtml(s,'socials lightSocials')}</div>
    <form method="post" action="/contact" class="formCard rv">${honeypot}<h3>Send a message</h3>
    <div class="field"><label>Your name</label><input name="name" required></div>
    <div class="field"><label>Email</label><input name="email" type="email" required></div>
    <div class="field"><label>Subject</label><input name="subject"></div>
    <div class="field"><label>Message</label><textarea name="message" rows="6" required></textarea></div>
    <button class="btn" type="submit">Send message</button>
    <p class="formNote">We use your details only to respond to your message. See our <a href="/privacy">Privacy Notice</a>, <a href="/data-rights">Your Data Rights</a> and <a href="/complaints">Complaints Policy</a>.</p></form></div></section>`;
    return layout(env,s,{title:'Contact',path,body});
  }
  return null;
}

const ADMIN_NAV = [['/admin','Dashboard','grid'],['/admin/content','Site Content','file'],['/admin/social','Social Links','share'],['/admin/legal','Legal Policies','shield'],['/admin/programmes','Programmes','book'],['/admin/news','News','spark'],['/admin/partners','Partners','users'],['/admin/impact','Impact','heart'],['/admin/images','Images','img'],['/admin/submissions','Submissions','inbox'],['/admin/donations','Donations','money'],['/admin/payments','Payment settings','money'],['/admin/subscribers','Subscribers','mail'],['/admin/users','Admins','lock'],['/admin/account','Account Settings','shield'],['/admin/export','Export','arrow']];
function adminLayout(s, session, title, body, path='/admin'){
  const nav = ADMIN_NAV.map(([h,l,ic])=>`<a href="${h}"${path===h||(h!=='/admin'&&path.startsWith(h+'/'))?' aria-current="page"':''}>${icon(ic)}${l}</a>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><meta name="theme-color" content="#005a96"><meta name="app-version" content="${VERSION}"><title>${esc(title)} · Kindline Admin</title><link rel="icon" type="image/png" href="/logo-mark-128.png"><link rel="manifest" href="/manifest.webmanifest"><style>${CSS}</style></head><body>
<a class="skip" href="#admin-main">Skip to content</a>
<div class="adminShell"><aside class="adminSide">
<div class="fbrand">${LOGO_IMG(56)}<span><span class="wm">Kindline Care</span><small>ADMIN CMS</small></span></div>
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
    for (const [k,q] of [['programmes','SELECT COUNT(*) n FROM programmes'],['news','SELECT COUNT(*) n FROM news'],['submissions',"SELECT COUNT(*) n FROM submissions WHERE status='new'"],['volunteers',"SELECT COUNT(*) n FROM submissions WHERE type='volunteer'"],['donations','SELECT COUNT(*) n FROM donations'],['subscribers',"SELECT COUNT(*) n FROM subscribers WHERE status='active'"],['legal',"SELECT COUNT(*) n FROM legal_policies WHERE status='published'"]]){
      const r = await env.DB.prepare(q).first(); counts[k]=r?r.n:0;
    }
    const recent = await env.DB.prepare('SELECT * FROM submissions ORDER BY created_at DESC LIMIT 8').all();
    const labels={programmes:'Programmes',news:'News posts',submissions:'New submissions',volunteers:'Volunteers',donations:'Donations',subscribers:'Subscribers',legal:'Published policies'};
    const body = msg + `<p class="lead">All features unlocked — no plan gates. Manage the whole site from here.</p>
    <div class="statGrid">${Object.entries(counts).map(([k,v],i)=>`<div class="stat" style="border-top-color:${ACCENTS[i%4]}"><b>${v}</b><span>${labels[k]||k}</span></div>`).join('')}</div>
    <h2 class="sec" style="font-size:30px">Recent submissions</h2>
    <div class="tableWrap"><div class="tableWrap"><table><tr><th>When</th><th>Type</th><th>Name</th><th>Email</th><th>Status</th></tr>
    ${(recent.results||[]).map(r=>`<tr><td>${fmtDate(r.created_at)}</td><td>${esc(r.type)}</td><td>${esc(r.name)}</td><td>${esc(r.email)}</td><td><span class="badge">${esc(r.status)}</span></td></tr>`).join('')||'<tr><td colspan="5">None yet — new contact and volunteer messages will appear here.</td></tr>'}</table></div>
    <div class="row"><a class="btn" href="/admin/news/new">Add news ${icon('arrow')}</a><a class="btn blue" href="/">View site</a><a class="btn alt" href="/admin/images">Update photos</a></div>`;
    return adminLayout(s,session,'Dashboard',body,path);
  }
  if(path==='/admin/content'){
    const fields = Object.keys(SEED_SETTINGS).filter(k => !k.startsWith('social_') && !['facebook','linkedin','tiktok'].includes(k));
    const body = msg + `<form method="post" action="/admin/content">${csrfField(env,session)}
    ${fields.map(k=>`<div class="field"><label>${esc(k)}</label>${String(s[k]).length>90?`<textarea name="${k}" rows="4">${esc(s[k])}</textarea>`:`<input name="${k}" value="${esc(s[k])}">`}</div>`).join('')}
    <button class="btn" type="submit">Save content</button></form>`;
    return adminLayout(s,session,'Site Content & Settings',body,path);
  }
  if(path==='/admin/social'){
    const err = url.searchParams.get('err') ? `<div class="err" style="margin-bottom:20px">${esc(url.searchParams.get('err'))}</div>` : '';
    const body = msg + err + `<p class="lead">Social links shown in the header, footer, mobile menu and Contact page. Paste the full https:// address, tick Show, and save — changes go live immediately, no redeploy. Leave a link blank or untick Show to hide it.</p>
    <form method="post" action="/admin/social/save">${csrfField(env,session)}
    ${SOCIAL_PLATFORMS.map(([id,label,hosts,ph])=>`<div class="formCard" style="padding:20px 24px;margin-bottom:14px"><h3 style="margin:0 0 12px;display:flex;align-items:center;gap:10px;color:var(--brandd)">${socialIcon(id)} ${label}</h3>
    <div class="field"><label>${label} URL</label><input name="social_${id}_url" type="url" inputmode="url" placeholder="${ph}" value="${esc(socialUrl(s,id))}"></div>
    <label style="font-weight:650"><input type="checkbox" name="social_${id}_enabled" value="1" style="width:auto" ${s['social_'+id+'_enabled']!=='0'?'checked':''}> Show ${label} on the website</label></div>`).join('')}
    <button class="btn" type="submit">Save social links</button></form>`;
    return adminLayout(s,session,'Social Links',body,path);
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
    ${p.logo?`<img src="${esc(p.logo)}" alt="" style="height:64px;width:auto;max-width:100%;object-fit:contain" width="240" height="64" loading="lazy"><label style="font-weight:600"><input type="checkbox" name="remove_logo" value="1" style="width:auto"> Remove logo</label>`:''}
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
    <img src="${esc(map[slot]||def)}" alt="${esc(label)}" style="max-width:340px;width:100%;aspect-ratio:4/3;object-fit:${slot==='logo'?'contain':'cover'};${slot==='logo'?'background:#fff;padding:18px;':''}border-radius:14px" width="680" height="510" loading="lazy" decoding="async">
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
    const payments = await paymentsConfig(env);
    const rows = await env.DB.prepare('SELECT * FROM donations ORDER BY created_at DESC LIMIT 200').all();
    const body = msg + (payments.anyLive
      ? `<p class="mut">Online giving is <strong>live</strong> via ${esc(payments.liveGateways.map(id=>GATEWAY_LABELS[id]).join(', '))}. Pending gifts confirm only after provider re-verification (webhook/callback or Refresh); demo gifts are labelled and excluded from real totals.</p>`
      : `<p class="mut">Online giving is in <strong>demo mode</strong> — demo pledges move no money and are excluded from real totals. Add the Foundation's own gateway keys in <a href="/admin/payments">Payment settings</a>, test the connection, enable the gateway and switch it to Live. Bank transfer is live.</p>`)
    + `<div class="tableWrap"><table><tr><th>When</th><th>Reference</th><th>Donor</th><th>Amount</th><th>Gateway</th><th>Status</th><th></th></tr>
    ${(rows.results||[]).map(d=>`<tr><td>${fmtDate(d.created_at)}</td><td>${esc(d.reference)}${d.operator?`<br><span class="mut small">${esc(d.operator)}</span>`:''}</td>
    <td><strong>${esc(d.donor_name)}</strong><br>${esc(d.donor_email)}<br>${esc(d.donor_phone)}</td>
    <td>${esc(d.currency)} ${esc(d.amount)}</td><td>${esc(GATEWAY_LABELS[d.gateway]||d.gateway||'demo')}</td><td><span class="badge ${d.status==='demo'?'demo':''}">${esc(d.status)}</span></td>
    <td>${d.status==='pending'?`<form method="post" action="/admin/donations/refresh">${csrfField(env,session)}<input type="hidden" name="reference" value="${esc(d.reference)}"><button class="linkBtn">Refresh</button></form>`:''}</td></tr>`).join('')||'<tr><td colspan="7">None yet.</td></tr>'}</table></div>`;
    return adminLayout(s,session,'Donations',body,path);
  }
  if(path==='/admin/payments'){
    const payments = await paymentsConfig(env);
    const err = url.searchParams.get('err') || '';
    const keyField = (label, name, value) => `<div class="field"><label>${esc(label)} — currently ${esc(maskKey(value))}</label><input name="${name}" type="password" autocomplete="off" maxlength="512" placeholder="${esc(maskKey(value))}"></div>`;
    const card = (id, title, blurb, fields, notes) => {
      const cfg = payments.gateways[id];
      const test = cfg.lastTest ? `<p class="small mut">Last connection test: ${cfg.lastTest.ok?'passed':'failed'} · ${esc(fmtDateTime(cfg.lastTest.at))} — ${esc(cfg.lastTest.message||'')}</p>` : '';
      return `<div class="formCard" style="margin-top:24px"><h3 style="margin-top:0">${esc(title)} ${cfg.live?'<span class="badge">LIVE</span>':cfg.enabled?'<span class="badge demo">DEMO</span>':'<span class="badge demo">DISABLED</span>'}</h3>
      <p class="mut">${blurb}</p>
      <form method="post" action="/admin/payments/save">${csrfField(env,session)}<input type="hidden" name="gateway" value="${id}">
      ${fields}
      <div class="field"><label style="display:flex;gap:9px;align-items:flex-start"><input type="checkbox" name="enabled" value="1" style="width:auto" ${cfg.enabled?'checked':''}> Enabled — offer this gateway on the Friends page (when Live and configured)</label></div>
      <div class="field"><label>Mode</label><select name="mode">
        <option value="demo" ${cfg.mode!=='live'?'selected':''}>Demo — move no money through this gateway</option>
        <option value="live" ${cfg.mode==='live'?'selected':''}>Live — take real donations through this gateway</option></select>
      <p class="small mut">Recommended: save keys in Demo, run Test connection, then enable + switch to Live and make one small test donation. Disabled or Demo gateways are never offered to donors.</p></div>
      <button class="btn" type="submit">Save ${esc(title)} settings</button></form>
      <div style="margin-top:22px"><h4 style="margin:0 0 8px">Test connection</h4>${test}
      <form method="post" action="/admin/payments/test">${csrfField(env,session)}<input type="hidden" name="gateway" value="${id}"><button class="btn blue" type="submit">Test connection to ${esc(title)}</button></form>
      ${notes}</div>
      <div style="margin-top:22px"><h4 style="margin:0 0 8px">Remove keys</h4>
      <p class="mut">Removes the saved ${esc(title)} keys, disables the gateway and returns it to demo mode immediately.</p>
      <form method="post" action="/admin/payments/clear" data-confirm="Remove saved ${esc(title)} keys and disable this gateway?">${csrfField(env,session)}<input type="hidden" name="gateway" value="${id}"><button class="dangerBtn" type="submit">Remove saved keys (back to demo)</button></form></div></div>`;
    };
    const L = payments.gateways.lenco, F = payments.gateways.flutterwave, D = payments.gateways.dpo;
    const body = msg + (err ? `<div class="notice" role="alert" style="margin-bottom:20px">${esc(err)}</div>` : '')
    + `<p class="lead">Payment gateways for the <a href="/friends">Friends</a> page. Keys are encrypted on the server, shown only as the last 4 characters, and take effect immediately — <strong>no redeploy needed</strong>. Leave a key field blank to keep its current value. Never send secret keys by WhatsApp or email; paste them only here, and only ever use the Foundation's own accounts.</p>
    <div class="${payments.anyLive?'ok':'notice'}" style="margin-bottom:20px">Online giving is currently <strong>${payments.anyLive?'LIVE via '+esc(payments.liveGateways.map(id=>GATEWAY_LABELS[id]).join(', ')):'in DEMO mode (no money moves)'}</strong>${payments.updatedAt?` · settings last saved ${esc(fmtDateTime(payments.updatedAt))}${payments.updatedBy?' by '+esc(payments.updatedBy):''}`:''}. Donors choose between the live gateways on the Friends page; bank transfer stays available either way.</div>`
    + card('lenco', 'Lenco', 'Zambian mobile money (MTN, Airtel, Zamtel) in ZMW. The donor approves a prompt on their own phone; we never see their PIN. Paste keys from the Foundation’s own Lenco dashboard (Developers / API keys).',
        keyField('Lenco public key','public_key',L.publicKey) + keyField('Lenco secret key','secret_key',L.secretKey)
        + keyField('Lenco signature key (for webhook verification)','signature_key',L.signatureKey)
        + keyField('Webhook secret (only if Lenco gives you one)','webhook_secret',L.webhookSecret),
        `<p class="small mut" style="margin-top:16px">Webhook URL for the Lenco dashboard: <strong>https://kindlinecare.org/webhooks/lenco</strong></p>
         <p class="small mut"><strong>IP whitelisting:</strong> this site runs on Cloudflare Workers, which use shared, changing egress IP addresses — there is no single fixed IP to whitelist. If Lenco requires IP whitelisting, contact Lenco and Zipangile support (support@zipangile.tech) before switching to Live; do not keep retrying a rejected test.</p>`)
    + card('flutterwave', 'Flutterwave', 'Hosted checkout for card and mobile money — the donor pays on Flutterwave’s secure page, never on this website. Paste keys from the Foundation’s own Flutterwave dashboard (Settings → API Keys), and set a long random secret hash under Settings → Webhooks.',
        keyField('Flutterwave public key','public_key',F.publicKey) + keyField('Flutterwave secret key','secret_key',F.secretKey)
        + keyField('Flutterwave encryption key (optional, stored for completeness)','encryption_key',F.encryptionKey)
        + keyField('Webhook secret hash (the value you set in Flutterwave → Settings → Webhooks)','secret_hash',F.secretHash),
        `<p class="small mut" style="margin-top:16px">Webhook URL for the Flutterwave dashboard: <strong>https://kindlinecare.org/webhooks/flutterwave</strong> — set the same secret hash there and here; Flutterwave sends it back in the <code>verif-hash</code> header. Test keys only work in Demo expectations: use live keys only when switching to Live, then make a small test donation. Zambia pricing/fees are set by Flutterwave on the Foundation’s account — confirm them in the dashboard before going Live.</p>`)
    + card('dpo', 'DPO Pay', 'Hosted payment page for card and mobile money — the donor pays on DPO Pay’s secure page, never on this website. Enter the Company Token and numeric Service Type DPO issued to the Foundation’s own merchant account.',
        keyField('DPO Company Token','company_token',D.companyToken) + keyField('DPO Service Type (numeric code from DPO)','service_type',D.serviceType),
        `<p class="small mut" style="margin-top:16px">No webhook URL needs configuring for the basic flow: DPO redirects the donor back to <strong>https://kindlinecare.org/friends/return?gateway=dpo</strong> and the site re-verifies the token with DPO before recording a gift as received. <strong>Demo mode uses DPO’s sandbox</strong> (test Company Token + test Service Type); <strong>Live mode uses DPO’s live system</strong> (live token) — the token must match the mode. DPO fees are quoted per merchant account — confirm the Foundation’s rate with DPO before going Live.</p>`);
    return adminLayout(s,session,'Payment settings',body,path);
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
    <div class="field"><label>Temporary password — at least 12 characters (share securely; they must change it on first sign-in)</label><input name="password" type="password" required minlength="12" autocomplete="new-password"></div>
    <button class="btn" type="submit">Add admin</button></form>
    <div class="formCard" style="padding:26px;margin-top:24px">
    <h3 style="margin-top:0">Your own email &amp; password</h3>
    <p class="mut" style="margin-top:0">Each administrator manages their own sign-in email and password — nobody can change another admin's credentials here.</p>
    <a class="btn blue" href="/admin/account">Open Account Settings ${icon('arrow')}</a></div>`;
    return adminLayout(s,session,'Administrators',body,path);
  }
  if(path==='/admin/account'){
    const admin = await env.DB.prepare('SELECT * FROM admins WHERE email=?').bind(session.email).first();
    return accountPage(env,s,session,admin,{msg:url.searchParams.get('msg')||''});
  }
  if(path==='/admin/legal' || path.startsWith('/admin/legal/')){
    return legalAdminPage(env,s,session,path,url);
  }
  return null;
}

// --- Legal Policies CMS (v1.4.0) -------------------------------------------
// Public: /legal centre + /<slug> for published policies (drafts 404).
// Admin: /admin/legal list/edit/preview, publish/unpublish, version history
// with restore, audit log. Bodies render through renderPolicyBody (escaped,
// safe markdown subset) with {{settings}} placeholders interpolated.
async function publishedPolicies(env){
  const rows = await env.DB.prepare("SELECT * FROM legal_policies WHERE status='published' ORDER BY sort, title").all();
  return rows.results || [];
}
const legalNav = (policies, current='') => `<nav class="legalNav" aria-label="Legal policies">
<a href="/legal"${current==='/legal'?' aria-current="page"':''}>Legal Centre</a>
${policies.map(pol=>`<a href="/${esc(pol.slug)}"${current==='/'+pol.slug?' aria-current="page"':''}>${esc(pol.title)}</a>`).join('')}</nav>`;
async function legalCentrePage(env, s){
  const policies = await publishedPolicies(env);
  const body = pagehead('Legal','Legal Centre','Our policies in one place — how we handle your information, donations, safeguarding, complaints and more.')
  + `<section><div class="wrap">${legalNav(policies,'/legal')}
  <div class="prose rv" style="max-width:820px"><p>Kindline Care Foundation is based in ${esc(s.contact_address)} and serves ${esc(s.service_area)}. These website policies explain, in plain language, how we work and the standards we hold ourselves to. They are general information, not legal advice. Formal board approval of each policy is to be confirmed by the Foundation and recorded in the policy once minuted.</p>
  <p>Questions about any policy: <a href="mailto:${esc(s.contact_email)}">${esc(s.contact_email)}</a> or ${esc(s.contact_phone)} / ${esc(s.contact_phone2)}.</p></div>
  <div class="grid" style="margin-top:40px">${policies.map((pol,i)=>`<article class="card rv"><div class="accentBar" style="background:${ACCENTS[i%4]}"></div><div class="pad">
  <h3><a href="/${esc(pol.slug)}">${esc(pol.title)}</a></h3>
  <p class="mut" style="margin:0">${esc(pol.summary)}</p>
  <p class="small mut" style="margin:14px 0 0;font-weight:700;letter-spacing:.05em;text-transform:uppercase">Effective ${fmtDate(pol.effective_date)}</p>
  <a class="more" href="/${esc(pol.slug)}">Read policy ${icon('arrow')}</a></div></article>`).join('') || '<div class="emptyState"><h2 class="sec">No policies published yet</h2><p class="lead">Policies will appear here once published.</p></div>'}</div>
  </div></section>`;
  return layout(env,s,{title:'Legal Centre',desc:'Kindline Care Foundation policies: privacy, terms, cookies, donations and refunds, safeguarding, complaints, accessibility, data rights and volunteer code of conduct.',path:'/legal',body});
}
function legalPolicyPage(env, s, pol, policies, {preview=false}={}){
  const body = pagehead('Legal', pol.title, pol.summary)
  + `<section><div class="wrap">${legalNav(policies,'/'+pol.slug)}
  ${preview?`<div class="previewBanner" role="status">Admin preview — this is how the policy ${pol.status==='published'?'currently appears':'will appear once published'} to the public. Status: <strong>${esc(pol.status)}</strong>. <a href="/admin/legal/${pol.id}">Back to editing</a></div>`:''}
  <div class="legalMeta"><span class="chip"><span class="dot" style="background:var(--grn)"></span>Effective ${fmtDate(pol.effective_date)}</span>
  <span>Last updated ${fmtDate(pol.updated_at)}</span>
  <button class="linkBtn" type="button" data-print>Print this policy</button></div>
  <article class="legalBody rv">${renderPolicyBody(pol.body, s)}</article>
  <div class="row" style="margin-top:44px"><a class="btn alt" href="/legal">All policies ${icon('arrow')}</a><a class="btn alt" href="/contact">Ask a question</a></div>
  </div></section>`;
  return layout(env,s,{title:pol.title,desc:pol.summary,path:'/'+pol.slug,body,noindex:preview});
}
function legalEditPage(env, s, session, pol, versions, {error='', msg=''}={}){
  const isNew = !pol.id;
  const banner = error
    ? `<div class="notice" role="alert" style="margin-bottom:20px"><strong>Not saved.</strong> ${esc(error)}</div>`
    : msg ? `<div class="ok" style="margin-bottom:20px" data-toast="${esc(msg)}" data-toast-once>${esc(msg)}</div>` : '';
  const body = banner + `
  <p class="lead">${isNew?'Create a new policy. It starts as a draft unless you publish it.':'Edit this policy. Every save creates a new version you can restore later.'}</p>
  <form method="post" action="/admin/legal/save" class="formCard" style="padding:26px;margin-bottom:24px">${csrfField(env,session)}
  <input type="hidden" name="id" value="${esc(pol.id||'')}">
  <div class="field"><label>Title</label><input name="title" required maxlength="160" value="${esc(pol.title||'')}" placeholder="e.g. Privacy Notice"></div>
  <div class="field"><label>Slug (web address: kindlinecare.org/&lt;slug&gt;)</label><input name="slug" required maxlength="80" value="${esc(pol.slug||'')}" placeholder="e.g. privacy" pattern="[a-z0-9]+(-[a-z0-9]+)*">
  <p class="small mut" style="margin:6px 0 0">Lowercase letters, numbers and hyphens. Core addresses (admin, friends, donate, contact, legal…) are reserved. Changing a slug changes the public link — old links will stop working.</p></div>
  <div class="field"><label>Summary (shown in the Legal Centre and search results)</label><textarea name="summary" rows="2" maxlength="500">${esc(pol.summary||'')}</textarea></div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:18px">
  <div class="field"><label>Effective date</label><input name="effective_date" type="date" required value="${esc(String(pol.effective_date||'').slice(0,10))}"></div>
  <div class="field"><label>Status</label><select name="status">
  <option value="draft"${pol.status==='published'?'':' selected'}>Draft — hidden from the public</option>
  <option value="published"${pol.status==='published'?' selected':''}>Published — live on the website</option></select></div></div>
  <div class="field"><label>Policy body</label><textarea name="body" rows="26" required maxlength="60000" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:14.5px;line-height:1.6">${esc(pol.body||'')}</textarea>
  <p class="small mut" style="margin:6px 0 0">Plain text with simple formatting: <code>## Heading</code>, <code>- bullet</code>, <code>1. numbered</code>, <code>**bold**</code>, <code>*italic*</code>, <code>[link text](/privacy)</code> (internal, https:// and mailto: links only). Raw HTML is shown as text, never run. Placeholders filled from Site Content: <code>{{contact_email}}</code>, <code>{{contact_phone}}</code>, <code>{{contact_phone2}}</code>, <code>{{contact_address}}</code>, <code>{{service_area}}</code>, <code>{{bank_account_name}}</code>, <code>{{bank_account_no}}</code>, <code>{{bank_name}}</code>, <code>{{bank_branch}}</code>, <code>{{bank_swift}}</code>.</p></div>
  <button class="btn" type="submit">${isNew?'Create policy':'Save policy'}</button>
  ${isNew?'':`<a class="btn blue" href="/admin/legal/${pol.id}/preview" style="margin-left:10px">Preview</a>
  ${pol.status==='published'?`<a class="btn alt" href="/${esc(pol.slug)}" style="margin-left:10px">View live page</a>`:''}`}
  </form>
  ${isNew?'':`<div class="formCard" style="padding:26px;margin-bottom:24px">
  <h3 style="margin-top:0">${pol.status==='published'?'Unpublish':'Publish'} this policy</h3>
  <p class="mut" style="margin-top:0">${pol.status==='published'
    ? 'Unpublishing hides the policy from the public immediately (its address returns “page not found”). The content and version history are kept, and you can republish at any time.'
    : 'Publishing makes the policy live at kindlinecare.org/'+esc(pol.slug)+' and lists it in the Legal Centre, footer links and sitemap.'}</p>
  <form method="post" action="/admin/legal/${pol.status==='published'?'unpublish':'publish'}" data-confirm="${pol.status==='published'?'Unpublish this policy? It will disappear from the public website.':'Publish this policy on the public website?'}">${csrfField(env,session)}
  <input type="hidden" name="id" value="${pol.id}">
  <button class="btn ${pol.status==='published'?'alt':''}" type="submit">${pol.status==='published'?'Unpublish':'Publish now'}</button></form></div>
  <h2 class="sec" style="font-size:30px">Version history</h2>
  <p class="mut">Every save, publish, unpublish and restore is snapshotted. Restoring a version copies it back as a new version — nothing is lost.</p>
  <div class="tableWrap"><table><tr><th>Version</th><th>When</th><th>Action</th><th>By</th><th>Title / slug / status</th><th></th></tr>
  ${(versions||[]).map(v=>`<tr><td><strong>v${v.version_no}</strong></td><td>${fmtDateTime(v.created_at)}</td><td>${esc(v.action)}</td><td>${esc(v.actor)}</td>
  <td>${esc(v.title)}<br><span class="mut small">/${esc(v.slug)} · ${esc(v.status)} · effective ${fmtDate(v.effective_date)}</span></td>
  <td><form method="post" action="/admin/legal/restore" data-confirm="Restore version ${v.version_no}? The current content stays in history as its own version.">${csrfField(env,session)}
  <input type="hidden" name="id" value="${pol.id}"><input type="hidden" name="version_id" value="${v.id}">
  <button class="linkBtn" type="submit">Restore</button></form></td></tr>`).join('') || '<tr><td colspan="6">No versions yet.</td></tr>'}
  </table></div>`}`;
  return adminLayout(s,session,isNew?'New Legal Policy':'Edit Legal Policy',body,'/admin/legal');
}
async function legalAdminPage(env, s, session, path, url){
  const msg = url.searchParams.get('msg') || '';
  if(path==='/admin/legal'){
    const [rows, audit] = await Promise.all([
      env.DB.prepare(`SELECT p.*, (SELECT COUNT(*) FROM legal_policy_versions v WHERE v.policy_id=p.id) versions FROM legal_policies p ORDER BY p.sort, p.title`).all(),
      env.DB.prepare("SELECT * FROM audit WHERE action LIKE 'legal.%' ORDER BY created_at DESC, id DESC LIMIT 20").all()]);
    const body = (msg?`<div class="ok" style="margin-bottom:20px" data-toast="${esc(msg)}" data-toast-once>${esc(msg)}</div>`:'')
    + `<p class="lead">Every policy on the public website, editable here. Drafts are hidden from the public; previews are admin-only. Published policies appear in the <a href="/legal">Legal Centre</a>, footer and sitemap.</p>
    <p><a class="btn" href="/admin/legal/new">Add policy</a></p>
    <div class="tableWrap"><table><tr><th>Policy</th><th>Status</th><th>Effective</th><th>Updated</th><th>Versions</th><th></th><th></th><th></th></tr>
    ${(rows.results||[]).map(pol=>`<tr><td><strong>${esc(pol.title)}</strong><br><span class="mut small">/${esc(pol.slug)}</span></td>
    <td><span class="badge ${pol.status==='published'?'':'draft'}">${esc(pol.status)}</span></td>
    <td>${fmtDate(pol.effective_date)}</td><td>${fmtDate(pol.updated_at)}</td><td>${pol.versions}</td>
    <td><a href="/admin/legal/${pol.id}">Edit</a></td>
    <td><a href="/admin/legal/${pol.id}/preview">Preview</a>${pol.status==='published'?` · <a href="/${esc(pol.slug)}">Live</a>`:''}</td>
    <td><form method="post" action="/admin/legal/${pol.status==='published'?'unpublish':'publish'}" data-confirm="${pol.status==='published'?'Unpublish':'Publish'} “${esc(pol.title)}”?">${csrfField(env,session)}
    <input type="hidden" name="id" value="${pol.id}"><button class="linkBtn" type="submit">${pol.status==='published'?'Unpublish':'Publish'}</button></form></td></tr>`).join('') || '<tr><td colspan="8">No policies yet.</td></tr>'}
    </table></div>
    <h2 class="sec" style="font-size:30px">Recent legal activity</h2>
    <div class="tableWrap"><table><tr><th>When</th><th>Action</th><th>By</th><th>Detail</th></tr>
    ${(audit.results||[]).map(a=>`<tr><td>${fmtDateTime(a.created_at)}</td><td>${esc(a.action)}</td><td>${esc(a.actor)}</td><td>${esc(a.detail)}</td></tr>`).join('') || '<tr><td colspan="4">No legal policy changes recorded yet.</td></tr>'}
    </table></div>`;
    return adminLayout(s,session,'Legal Policies',body,path);
  }
  if(path==='/admin/legal/new'){
    return legalEditPage(env,s,session,{status:'draft',effective_date:LEGAL_EFFECTIVE_DATE},[],{msg});
  }
  const m = path.match(/^\/admin\/legal\/(\d+)(\/preview)?$/);
  if(m){
    const pol = await env.DB.prepare('SELECT * FROM legal_policies WHERE id=?').bind(m[1]).first();
    if(!pol) return null;
    if(m[2]) return legalPolicyPage(env,s,pol,await publishedPolicies(env),{preview:true});
    const versions = await env.DB.prepare('SELECT * FROM legal_policy_versions WHERE policy_id=? ORDER BY version_no DESC').bind(pol.id).all();
    return legalEditPage(env,s,session,pol,versions.results||[],{msg});
  }
  return null;
}

// Account Settings (v1.3.0): self-service sign-in email + password for the
// signed-in admin only. Errors re-render with the email fields preserved and
// every password field blank.
function accountPage(env, s, session, admin, {msg='', error='', newEmail='', confirmEmail=''}={}){
  const mustChange = admin?.must_change_password
    ? `<div class="notice" role="alert" style="margin-bottom:20px"><strong>Please choose a new password now.</strong> You signed in with a temporary password. For security, the rest of the admin area stays locked until you set your own password using the Change password form below.</div>`
    : '';
  const banner = mustChange + (error
    ? `<div class="notice" role="alert" style="margin-bottom:20px"><strong>Not saved.</strong> ${esc(error)}</div>`
    : msg ? `<div class="ok" style="margin-bottom:20px" data-toast="${esc(msg)}" data-toast-once>${esc(msg)}</div>` : '');
  const lead = `
  <p class="lead">You are signed in as <strong>${esc(session.email)}</strong>${admin?.name?` (${esc(admin.name)})`:''} · role: ${esc(admin?.role||'admin')}${admin?.created_at?` · admin since ${fmtDate(admin.created_at)}`:''}.</p>`;
  const emailForm = `
  <form method="post" action="/admin/account/email" class="formCard" style="padding:26px;margin-bottom:24px" data-confirm="Change your sign-in email? You will be signed out everywhere and must sign in again with the new email.">${csrfField(env,session)}
  <h3 style="margin-top:0">Change sign-in email</h3>
  <p class="mut" style="margin-top:0">The change takes effect <strong>immediately</strong> and <strong>no verification email is sent</strong> — so type the new address carefully. You will be signed out on every device and must sign in again with the new email and your current password. Your old email will stop working straight away.</p>
  <div class="field"><label>Current email</label><input type="email" value="${esc(session.email)}" disabled autocomplete="username"></div>
  <div class="field"><label>New email</label><input name="new_email" type="email" required maxlength="254" value="${esc(newEmail)}" autocomplete="email" placeholder="you@example.org"></div>
  <div class="field"><label>Confirm new email</label><input name="confirm_email" type="email" required maxlength="254" value="${esc(confirmEmail)}" autocomplete="email" placeholder="Type the new email again"></div>
  <div class="field"><label>Current password (required to confirm it is you)</label><input name="current_password" type="password" required autocomplete="current-password"></div>
  <button class="btn" type="submit">Change email &amp; sign me out</button></form>`;
  const passwordForm = `
  <form method="post" action="/admin/account/password" class="formCard" style="padding:26px;margin-bottom:24px">${csrfField(env,session)}
  <h3 style="margin-top:0">Change password</h3>
  <p class="mut" style="margin-top:0">Use at least 12 characters — a few words plus a number or symbol works well. Changing your password signs out every other session; this browser stays signed in.</p>
  <div class="field"><label>Current password</label><input name="current_password" type="password" required autocomplete="current-password"></div>
  <div class="field"><label>New password</label><input name="new_password" type="password" required minlength="12" autocomplete="new-password"></div>
  <div class="field"><label>Confirm new password</label><input name="confirm_password" type="password" required minlength="12" autocomplete="new-password"></div>
  <button class="btn blue" type="submit">Change password</button></form>`;
  const body = banner + lead + (admin?.must_change_password ? passwordForm + emailForm : emailForm + passwordForm);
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
  'content-security-policy':"default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://checkout.flutterwave.com https://secure.3gdirectpay.com https://secure1.sandbox.directpay.online; object-src 'none'",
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
        const payments = dbOk ? await paymentsConfig(env) : null;
        const donationsMode = payments ? payments.mode : 'demo';
        const gatewayStates = payments ? Object.fromEntries(GATEWAY_IDS.map(id=>[id, payments.gateways[id].live?'live':payments.gateways[id].enabled?'demo':'disabled'])) : {};
        if(path==='/api/health') return json({ok:dbOk,version:VERSION,env:env.APP_ENV||'production',donations:donationsMode,gateways:gatewayStates,db:dbOk?'ok':'error'}, dbOk?200:503);
        const body = pagehead('Status','Site status','Live health of kindlinecare.org.') + `<section><div class="wrap" style="max-width:760px">
        <div class="${dbOk?'ok':'notice'}">${successTick}<p style="text-align:center;margin:8px 0 0"><strong>${dbOk?'All systems operational':'Database check failed'}</strong></p></div>
        <div class="tableWrap" style="margin-top:26px"><table>
        <tr><th>Version</th><td>${VERSION}</td></tr>
        <tr><th>Environment</th><td>${esc(env.APP_ENV||'production')}</td></tr>
        <tr><th>Database</th><td>${dbOk?'OK':'Unavailable'}</td></tr>
        <tr><th>Online donations</th><td>${donationsMode==='live'?'Live via '+esc(payments.liveGateways.map(id=>GATEWAY_LABELS[id]).join(', ')):'Demo mode (bank transfer live)'}</td></tr>
        <tr><th>Checked</th><td>${fmtDate(now())}</td></tr>
        </table></div><p><a class="btn" href="/">Back home</a></p></div></section>`;
        return html(layout(env,{...SEED_SETTINGS},{title:'Status',path,body,noindex:true}), dbOk?200:503);
      }
      if(path==='/favicon.ico') return redirect('/logo-mark-128.png');
      if(path==='/robots.txt') return new Response('User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nDisallow: /uploads/\nDisallow: /webhooks/\nSitemap: https://kindlinecare.org/sitemap.xml\n',{headers:{'content-type':'text/plain','cache-control':'public, max-age=86400, stale-while-revalidate=604800',...SEC_HEADERS}});
      if(path==='/sitemap.xml'){
        await ensureSeed(env);
        const [progs,news,policies] = await Promise.all([
          env.DB.prepare('SELECT slug,updated_at FROM programmes WHERE active=1').all(),
          env.DB.prepare('SELECT slug,created_at FROM news WHERE published=1').all(),
          env.DB.prepare("SELECT slug,updated_at FROM legal_policies WHERE status='published' ORDER BY sort").all()]);
        const lm = d => { const v=String(d||'').slice(0,10); return /^\d{4}-\d{2}-\d{2}$/.test(v) ? `<lastmod>${v}</lastmod>` : ''; };
        const entries = ['/','/about','/programmes','/impact','/partners','/news','/get-involved','/volunteer','/friends','/contact','/legal'].map(u=>[u,''])
          .concat((policies.results||[]).map(p=>['/'+p.slug,p.updated_at]),
                  (progs.results||[]).map(p=>['/programmes/'+p.slug,p.updated_at]),
                  (news.results||[]).map(n=>['/news/'+n.slug,n.created_at]));
        return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries.map(([u,d])=>`<url><loc>https://kindlinecare.org${u}</loc>${lm(d)}</url>`).join('')}</urlset>`,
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
        let key = '';
        try{ key = decodeURIComponent(path.slice('/uploads/'.length)); }catch{ key = ''; }
        // Only admin-uploaded public images are served. Nightly backups
        // (backups/...) and any other R2 prefix are private: 404, always.
        if(!publicUploadKeyOk(key)) return new Response('Not found',{status:404,headers:{'cache-control':'no-store',...SEC_HEADERS}});
        const obj = await env.UPLOADS.get(key);
        if(!obj) return new Response('Not found',{status:404,headers:{'cache-control':'no-store',...SEC_HEADERS}});
        return new Response(obj.body,{headers:{'content-type':obj.httpMetadata?.contentType||'application/octet-stream','cache-control':'public, max-age=31536000, immutable',...SEC_HEADERS,'content-security-policy':"default-src 'none'; sandbox"}});
      }
      // Lenco webhook (+ alias): signature-verified when a signature key or
      // webhook secret is configured; payload status is NEVER trusted — it
      // only triggers an authenticated provider re-verification.
      if((path==='/webhooks/lenco' || path==='/api/lenco/webhook') && req.method==='POST'){
        const retry = rateLimit(req,'webhook',120,60000);
        if(retry) return tooMany(retry,true);
        const raw = await req.text();
        await ensureSeed(env);
        const cfg = await lencoConfig(env);
        const sig = req.headers.get('x-lenco-signature') || '';
        const sigOk = webhookSignatureOk(cfg, raw, sig);
        if(sigOk === null && !cfg.secretKey) return json({ok:false,error:'webhook not configured'},501);
        if(sigOk === false){
          await logAudit(env,'lenco','webhook.rejected','bad signature');
          return json({ok:false,error:'bad signature'},401);
        }
        let data={}; try{ data=JSON.parse(raw); }catch{ return json({ok:false,error:'invalid json'},400); }
        const ref = data.reference || data.data?.reference;
        await logAudit(env,'lenco','webhook.received',String(ref||'').slice(0,80));
        if(ref){
          const row = await env.DB.prepare('SELECT * FROM donations WHERE reference=?').bind(ref).first();
          if(row){
            const before = row.status;
            const after = await refreshDonation(env, cfg, row);
            if(after !== before) notifyDonation(env, ctx, row, after);
          }
        }
        return json({ok:true});
      }
      // Flutterwave webhook: verif-hash (or flutterwave-signature) checked
      // when a secret hash is saved; payload status is NEVER trusted — it
      // only triggers an authenticated transaction re-verification.
      if(path==='/webhooks/flutterwave' && req.method==='POST'){
        const retry = rateLimit(req,'webhook',120,60000);
        if(retry) return tooMany(retry,true);
        const raw = await req.text();
        await ensureSeed(env);
        const payments = await paymentsConfig(env);
        const okSig = flutterwaveWebhookOk(payments.gateways.flutterwave, raw, req.headers);
        if(okSig === null) return json({ok:false,error:'webhook not configured'},501);
        if(okSig === false){
          await logAudit(env,'flutterwave','webhook.rejected','bad verif-hash');
          return json({ok:false,error:'bad signature'},401);
        }
        let data={}; try{ data=JSON.parse(raw); }catch{ return json({ok:false,error:'invalid json'},400); }
        const ref = data.data?.tx_ref || data.tx_ref;
        await logAudit(env,'flutterwave','webhook.received',String(ref||'').slice(0,80));
        if(ref){
          const row = await env.DB.prepare('SELECT * FROM donations WHERE reference=?').bind(ref).first();
          if(row && row.gateway==='flutterwave'){
            const before = row.status;
            const after = await refreshDonation(env, payments, row, {txId: data.data?.id});
            if(after !== before) notifyDonation(env, ctx, row, after);
          }
        }
        return json({ok:true});
      }
      // DPO Pay payment-token notification (PTN): DPO sends no signature, so
      // the ping is only a trigger — verifyToken server-side is the truth.
      if(path==='/webhooks/dpo' && req.method==='POST'){
        const retry = rateLimit(req,'webhook',120,60000);
        if(retry) return tooMany(retry,true);
        const raw = await req.text();
        await ensureSeed(env);
        const payments = await paymentsConfig(env);
        if(!payments.gateways.dpo.configured) return json({ok:false,error:'webhook not configured'},501);
        const token = xmlTag(raw,'TransToken') || xmlTag(raw,'TransactionToken');
        const ref = xmlTag(raw,'CompanyRef') || xmlTag(raw,'Reference');
        await logAudit(env,'dpo','webhook.received',String(ref||token||'').slice(0,80));
        let row = null;
        if(ref) row = await env.DB.prepare('SELECT * FROM donations WHERE reference=?').bind(ref).first();
        if(!row && token) row = await env.DB.prepare('SELECT * FROM donations WHERE provider_id=? AND gateway=?').bind(token,'dpo').first();
        if(row && row.gateway==='dpo'){
          const before = row.status;
          const after = await refreshDonation(env, payments, row);
          if(after !== before) notifyDonation(env, ctx, row, after);
        }
        return json({ok:true});
      }
      // Donation status refresh (donor thank-you page + manual checks).
      const donStatus = path.match(/^\/api\/(?:donate|friends)\/([A-Za-z0-9-]+)\/status$/);
      if(donStatus && req.method==='GET'){
        const retry = rateLimit(req,'donate-status',60,60000);
        if(retry) return tooMany(retry,true);
        await ensureSeed(env);
        const row = await env.DB.prepare('SELECT * FROM donations WHERE reference=?').bind(donStatus[1]).first();
        if(!row) return json({ok:false,error:'not found'},404);
        const payments = await paymentsConfig(env);
        const before = row.status;
        const status = await refreshDonation(env, payments, row);
        if(status !== before) notifyDonation(env, ctx, row, status);
        return json({ok:true,reference:row.reference,status,amount:Number(row.amount),currency:row.currency});
      }

      await ensureSeed(env);
      const s = await settings(env);

      if(path==='/donate' && req.method==='GET')
        return new Response(null,{status:301,headers:{location:'/friends'+url.search,'cache-control':'public, max-age=86400',...SEC_HEADERS}});
      // Hosted-checkout return (Flutterwave redirect_url / DPO RedirectURL).
      // Query parameters are never trusted: the donation is re-verified with
      // the provider before it can become successful.
      if(path==='/friends/return' && req.method==='GET'){
        const retry = rateLimit(req,'friends-return',60,60000);
        if(retry) return tooMany(retry);
        const gateway = url.searchParams.get('gateway') || '';
        const ref = url.searchParams.get('tx_ref') || url.searchParams.get('Reference') || url.searchParams.get('reference') || '';
        const token = url.searchParams.get('TransToken') || '';
        let row = null;
        if(ref) row = await env.DB.prepare('SELECT * FROM donations WHERE reference=?').bind(ref).first();
        if(!row && token) row = await env.DB.prepare('SELECT * FROM donations WHERE provider_id=?').bind(token).first();
        if(!row || (gateway && row.gateway !== gateway))
          return html(layout(env,s,{title:'Friends',path:'/friends',body:pagehead('Friends','We could not find that gift','The payment reference was not recognised. If money left your account, please contact us with your payment reference so we can reconcile it.')+`<section><div class="wrap"><p><a class="btn" href="/friends">Back to Friends</a></p></div></section>`}),404);
        const payments = await paymentsConfig(env);
        const before = row.status;
        const status = await refreshDonation(env, payments, row, {txId: url.searchParams.get('transaction_id') || ''});
        if(status !== before) notifyDonation(env, ctx, row, status);
        const amount = Number(row.amount);
        const heading = status==='successful' ? 'Thank you for your care' : status==='failed' ? 'That payment was not completed' : 'Thank you — confirming your gift';
        const sub = status==='successful' ? 'Your gift has been received and verified. Restoring dignity. Creating opportunity.'
          : status==='failed' ? 'Nothing was charged. You can try again on the Friends page or use bank transfer.'
          : 'Your payment is still being confirmed with the provider. This page checks automatically — keep your reference safe.';
        return html(layout(env,s,{title:'Thank you',path:'/friends',body:pagehead('Friends',heading,sub)
          +`<section><div class="wrap" data-clear-form="/friends" data-toast="Thank you for your care." ${status==='pending'?`data-donate-ref="${esc(row.reference)}"`:''}>${successTick}
          <div class="ok">Reference: <strong>${esc(row.reference)}</strong> · ${esc(row.currency)} ${esc(amount.toFixed(2))} ${status==='pending'?'<span class="badge">CONFIRMING</span>':status==='successful'?'<span class="badge">RECEIVED</span>':''}</div>
          ${status==='pending'?`<p class="mut" data-donate-status>Confirming with the payment provider… this page checks automatically.</p>`:''}
          <p style="margin-top:20px"><a class="btn" href="/friends">Back to Friends</a></p></div></section>`}));
      }
      if(path==='/unsubscribe'){
        const emailQ = (url.searchParams.get('email')||'').toLowerCase();
        const tokenQ = url.searchParams.get('token')||'';
        if(req.method==='GET' && emailQ && tokenQ && safeEqual(tokenQ, sign(env,'unsub:'+emailQ).slice(0,32))){
          await env.DB.prepare("UPDATE subscribers SET status='unsubscribed' WHERE email=?").bind(emailQ).run();
          return html(layout(env,s,{title:'Unsubscribed',path,body:pagehead('Newsletter','You are unsubscribed','You will no longer receive Kindline Care Foundation updates. Thank you for your support.')+`<section><div class="wrap" data-toast="You are unsubscribed.">${successTick}<p style="text-align:center"><a class="btn" href="/">Back home</a></p></div></section>`}));
        }
        if(req.method==='POST'){
          if(!originOk(req)) return html(layout(env,s,{title:'Blocked',path,body:pagehead('Security','Request blocked','Cross-site form submissions are not accepted.')}),403);
          const retry = rateLimit(req,'unsubscribe',10,60000);
          if(retry) return tooMany(retry);
          const form = await req.formData();
          const email = String(form.get('email')||'').trim().toLowerCase();
          if(EMAIL_RE.test(email)) await env.DB.prepare("UPDATE subscribers SET status='unsubscribed' WHERE email=?").bind(email).run();
          return html(layout(env,s,{title:'Unsubscribed',path,body:pagehead('Newsletter','You are unsubscribed','If that address was subscribed, it has been removed. Thank you for your support.')+`<section><div class="wrap" data-clear-form="/unsubscribe" data-toast="You are unsubscribed.">${successTick}<p style="text-align:center"><a class="btn" href="/">Back home</a></p></div></section>`}));
        }
        return html(layout(env,s,{title:'Unsubscribe',path,noindex:true,body:pagehead('Newsletter','Unsubscribe','Enter the email address you subscribed with and we will remove it.')+`<section><div class="wrap" style="max-width:560px"><form method="post" action="/unsubscribe" class="formCard">${honeypot}<div class="field"><label>Email address</label><input name="email" type="email" required autocomplete="email"></div><button class="btn" type="submit">Unsubscribe</button><p class="formNote">Donors are never auto-subscribed. See our <a href="/privacy">Privacy Notice</a>.</p></form></div></section>`}));
      }
      if(req.method==='POST' && ['/contact','/volunteer','/subscribe','/friends','/donate'].includes(path)){
        if(!originOk(req)) return html(layout(env,s,{title:'Blocked',path,body:pagehead('Security','Request blocked','Cross-site form submissions are not accepted.')}),403);
        const bucket = path==='/subscribe' ? 'subscribe' : (path==='/friends'||path==='/donate') ? 'donate' : 'forms';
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
        if(path==='/friends' || path==='/donate'){
          const payments = await paymentsConfig(env);
          const amount = Math.round(Number(g('amount'))*100)/100;
          const currency = (g('currency')||'ZMW').toUpperCase();
          const email = g('email').toLowerCase();
          const phone = g('phone');
          const operator = operatorOf(phone);
          const chosen = (g('gateway')||'').toLowerCase();
          const badForm = msg => html(layout(env,s,{title:'Friends',path:'/friends',body:pagehead('Friends','Please check the form',msg)+`<section><div class="wrap"><p><a class="btn" href="/friends">Back to Friends</a></p></div></section>`}),400);
          if(!bot && (!isFinite(amount) || amount<=0 || amount>1000000 || !['ZMW','USD','GBP','EUR','ZAR'].includes(currency) || !g('name') || !EMAIL_RE.test(email)))
            return badForm('A name, valid email, supported currency and an amount above zero (maximum 1,000,000) are required.');
          // A tampered gateway choice is never honoured: only an enabled,
          // Live, configured gateway can take real money.
          let gateway = 'demo';
          if(!bot && payments.anyLive){
            if(chosen && !payments.liveGateways.includes(chosen))
              return badForm('That payment option is not available right now. Please reload the Friends page and choose from the options shown.');
            gateway = chosen || payments.liveGateways[0];
          } else if(!bot && chosen && chosen !== 'demo' && GATEWAY_IDS.includes(chosen)){
            return badForm('That payment option is not available right now — online giving is in demo mode. Please reload the Friends page.');
          }
          const live = gateway !== 'demo';
          if(!bot && live && gateway==='lenco' && currency !== 'ZMW')
            return badForm('Mobile-money giving is in Zambian kwacha (ZMW) only. For other currencies, please use bank transfer or another payment option on the Friends page.');
          if(!bot && live && gateway==='lenco' && (!validZmPhone(phone) || !operator))
            return badForm('A valid Zambian mobile-money number (MTN 096/076, Airtel 097/077 or Zamtel 095/075) is required for Lenco giving — the approval prompt is sent to that phone.');
          const idem = g('idempotency') || null;
          if(!bot && idem && !/^[A-Za-z0-9._-]{8,128}$/.test(idem))
            return badForm('Invalid submission reference — please reload the Friends page and try again.');
          const existing = (!bot && idem) ? await env.DB.prepare('SELECT * FROM donations WHERE idempotency_key=?').bind(idem).first() : null;
          if(existing && (Math.round(Number(existing.amount)*100)/100 !== amount || String(existing.currency).toUpperCase() !== currency || String(existing.donor_email).toLowerCase() !== email))
            return html(layout(env,s,{title:'Friends',path:'/friends',body:pagehead('Friends','Duplicate submission','This submission reference was already used with different details. Please reload the Friends page to make a new gift.')}),409);
          const reference = existing?.reference || 'KC-'+Date.now().toString(36).toUpperCase()+'-'+randomBytes(4).toString('hex').toUpperCase();
          if(!bot && !existing){
            await env.DB.prepare('INSERT INTO donations(reference,donor_name,donor_email,donor_phone,amount,currency,status,gateway,idempotency_key,operator) VALUES(?,?,?,?,?,?,?,?,?,?)')
              .bind(reference,g('name'),email,phone,amount,currency, live?'pending':'demo', gateway, idem, live&&gateway==='lenco'?operator:'').run();
            if(live){
              try{
                const cfg = payments.gateways[gateway];
                const origin = new URL(req.url).origin;
                let r;
                if(gateway==='lenco') r = await lencoCollect(env, cfg, {amount, reference, phone, operator});
                else if(gateway==='flutterwave') r = await flutterwaveCreate(env, cfg, {amount, currency, reference, email, name:g('name'), phone}, origin);
                else r = await dpoCreate(env, cfg, {amount, currency, reference, email, name:g('name'), phone}, origin);
                if(r.provider_id) await env.DB.prepare('UPDATE donations SET provider_id=? WHERE reference=?').bind(r.provider_id, reference).run();
                await logAudit(env,'donor','donation.collect_started',reference+' '+gateway+' '+currency+' '+amount.toFixed(2));
                if(r.link) return new Response(null,{status:303,headers:{location:r.link,'cache-control':'no-store',...SEC_HEADERS}});
              }catch(e){
                await env.DB.prepare("UPDATE donations SET status='failed' WHERE reference=? AND status='pending'").bind(reference).run();
                await logAudit(env,'donor','donation.collect_failed',reference+' '+gateway+' '+String(e&&e.message||e).slice(0,160));
                return html(layout(env,s,{title:'Friends',path:'/friends',body:pagehead('Friends','We could not start that payment','The payment could not be started, so nothing was charged. Please check your details and try again, or use the bank transfer details on the Friends page.')+`<section><div class="wrap"><div class="notice">Reference: <strong>${esc(reference)}</strong> · ${esc(currency)} ${esc(amount.toFixed(2))}</div><p style="margin-top:20px"><a class="btn" href="/friends">Back to Friends</a></p></div></section>`}),502);
              }
            }
          }
          const demo = existing ? existing.status==='demo' : !live;
          const pending = existing ? existing.status==='pending' : live;
          return html(layout(env,s,{title:'Thank you',path:'/friends',body:pagehead('Friends','Thank you for your care',
            demo ? 'Your demo pledge was recorded — no money moved. To give today, please use the bank transfer details on the Friends page.'
                 : gateway==='lenco' ? 'Approve the mobile-money prompt on your phone to complete your gift. Check the amount before approving — nothing is taken without your approval.'
                 : 'Your gift is being confirmed with the payment provider. Keep your reference safe.')
            +`<section><div class="wrap" data-clear-form="/friends" data-toast="Thank you for your care." ${pending?`data-donate-ref="${esc(reference)}"`:''}>${successTick}
            <div class="ok">Reference: <strong>${esc(reference)}</strong> · ${esc(currency)} ${esc(amount.toFixed(2))} ${demo?'<span class="badge demo">DEMO</span>':pending?'<span class="badge">PENDING APPROVAL</span>':''}</div>
            ${pending?`<p class="mut" data-donate-status>Waiting for confirmation… this page checks automatically. You can also keep your reference and contact us if confirmation does not arrive.</p>`:''}
            <p style="margin-top:20px"><a class="btn" href="/friends">Back to Friends</a></p></div></section>`}));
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
            const dest = admin.must_change_password ? '/admin/account?must_change=1' : '/admin';
            return redirect(dest,{'set-cookie':`kc_session=${encodeURIComponent(makeSession(env,email,admin.password_hash))}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=43200`});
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
        const sessionAdmin = await env.DB.prepare('SELECT * FROM admins WHERE email=?').bind(session.email).first();
        if(!sessionAdmin || !session.pv || !safeEqual(session.pv, pvOf(sessionAdmin.password_hash)))
          return redirect('/admin/login',{'set-cookie':'kc_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'});
        // v1.4.2: a temporary password must be replaced before anything else.
        // Only Account Settings (view), the password change itself, and logout
        // (handled above) are reachable until the flag clears.
        if(sessionAdmin.must_change_password
           && !(path==='/admin/account' && req.method==='GET')
           && !(path==='/admin/account/password' && req.method==='POST')
           && !(path==='/admin/users/password' && req.method==='POST'))
          return redirect('/admin/account?must_change=1');
        if(path==='/admin/export' && req.method==='GET'){
          const tables=['settings','programmes','news','partners','impact_stats','stories','submissions','subscribers','donations','images','legal_policies','legal_policy_versions','audit'];
          const out={exported_at:now(),version:VERSION};
          for(const t of tables){ const r=await env.DB.prepare(`SELECT * FROM ${t}`).all(); out[t]= t==='settings' ? stripSecretSettings(r.results) : r.results; }
          return new Response(JSON.stringify(out,null,2),{headers:{'content-type':'application/json','cache-control':'no-store','content-disposition':'attachment; filename="kindline-export.json"',...SEC_HEADERS}});
        }
        if(req.method==='POST'){
          if(!originOk(req)) return html('Cross-site request blocked',403);
          const form = await req.formData();
          if(!await checkCsrf(env,session,form)) return html('CSRF check failed',403);
          const g=k=>String(form.get(k)||'').trim();
          const done=(to,msg)=>redirect(to+'?msg='+encodeURIComponent(msg));
          try{
            if(path.startsWith('/admin/legal/')){
              const retry = rateLimit(req,'legal-admin',60,60000);
              if(retry) return tooMany(retry);
              const versionsOf = async id => (await env.DB.prepare('SELECT * FROM legal_policy_versions WHERE policy_id=? ORDER BY version_no DESC').bind(id).all()).results || [];
              if(path==='/admin/legal/save'){
                const id = g('id');
                const pol = {
                  id: id || '', title: g('title').slice(0,160), slug: g('slug').toLowerCase().slice(0,80),
                  summary: g('summary').slice(0,500), body: String(form.get('body')||'').slice(0,60000),
                  effective_date: g('effective_date'), status: g('status')==='published' ? 'published' : 'draft',
                };
                const fail = async (error, status=400) =>
                  html(legalEditPage(env,s,session,pol, id ? await versionsOf(id) : [], {error}), status);
                if(pol.title.length < 3) return fail('Give the policy a title of at least 3 characters.');
                const sp = slugProblem(pol.slug);
                if(sp) return fail(sp);
                if(!/^\d{4}-\d{2}-\d{2}$/.test(pol.effective_date) || isNaN(new Date(pol.effective_date+'T00:00:00Z')))
                  return fail('Choose a valid effective date.');
                if(pol.body.trim().length < 20) return fail('The policy body is too short — write the full policy text.');
                const dupe = await env.DB.prepare('SELECT id,title FROM legal_policies WHERE slug=? AND id<>?').bind(pol.slug, id||0).first();
                if(dupe) return fail(`That slug is already used by “${dupe.title}”. Choose a different slug.`, 409);
                let saved;
                try{
                  if(id){
                    const cur = await env.DB.prepare('SELECT * FROM legal_policies WHERE id=?').bind(id).first();
                    if(!cur) return done('/admin/legal','That policy no longer exists.');
                    await env.DB.prepare(`UPDATE legal_policies SET slug=?,title=?,summary=?,body=?,effective_date=?,status=?,
                      published_at=CASE WHEN ?='published' THEN COALESCE(published_at,CURRENT_TIMESTAMP) ELSE published_at END,
                      updated_at=CURRENT_TIMESTAMP WHERE id=?`)
                      .bind(pol.slug,pol.title,pol.summary,pol.body,pol.effective_date,pol.status,pol.status,id).run();
                  } else {
                    const sortRow = await env.DB.prepare('SELECT COALESCE(MAX(sort),0)+1 n FROM legal_policies').first();
                    await env.DB.prepare(`INSERT INTO legal_policies(slug,title,summary,body,effective_date,status,sort,published_at)
                      VALUES(?,?,?,?,?,?,?,CASE WHEN ?='published' THEN CURRENT_TIMESTAMP END)`)
                      .bind(pol.slug,pol.title,pol.summary,pol.body,pol.effective_date,pol.status,sortRow?sortRow.n:99,pol.status).run();
                  }
                }catch(e){
                  if(/unique|constraint/i.test(String(e&&e.message||e)))
                    return fail('That slug is already in use. Choose a different slug.', 409);
                  throw e;
                }
                saved = await env.DB.prepare('SELECT * FROM legal_policies WHERE slug=?').bind(pol.slug).first();
                const vno = await snapshotPolicy(env, saved, id ? 'save' : 'create', session.email);
                await logAudit(env, session.email, id ? 'legal.update' : 'legal.create',
                  `${saved.title} (/${saved.slug}, ${saved.status}, v${vno})`);
                return done('/admin/legal/'+saved.id, `Policy saved as version ${vno} (${saved.status}).`);
              }
              if(path==='/admin/legal/publish' || path==='/admin/legal/unpublish'){
                const publish = path.endsWith('/publish');
                const cur = await env.DB.prepare('SELECT * FROM legal_policies WHERE id=?').bind(g('id')).first();
                if(!cur) return done('/admin/legal','That policy no longer exists.');
                await env.DB.prepare(`UPDATE legal_policies SET status=?,
                  published_at=CASE WHEN ?='published' THEN CURRENT_TIMESTAMP ELSE published_at END,
                  updated_at=CURRENT_TIMESTAMP WHERE id=?`)
                  .bind(publish?'published':'draft', publish?'published':'draft', cur.id).run();
                const saved = await env.DB.prepare('SELECT * FROM legal_policies WHERE id=?').bind(cur.id).first();
                const vno = await snapshotPolicy(env, saved, publish?'publish':'unpublish', session.email);
                await logAudit(env, session.email, publish?'legal.publish':'legal.unpublish',
                  `${saved.title} (/${saved.slug}, v${vno})`);
                return done('/admin/legal', publish
                  ? `“${saved.title}” is now published at /${saved.slug}.`
                  : `“${saved.title}” is unpublished and hidden from the public.`);
              }
              if(path==='/admin/legal/restore'){
                const cur = await env.DB.prepare('SELECT * FROM legal_policies WHERE id=?').bind(g('id')).first();
                const ver = await env.DB.prepare('SELECT * FROM legal_policy_versions WHERE id=? AND policy_id=?')
                  .bind(g('version_id'), g('id')).first();
                if(!cur || !ver) return done('/admin/legal','That policy version no longer exists.');
                const sp = slugProblem(ver.slug);
                if(sp) return done('/admin/legal/'+cur.id, 'Restore blocked: '+sp);
                const dupe = await env.DB.prepare('SELECT id,title FROM legal_policies WHERE slug=? AND id<>?').bind(ver.slug, cur.id).first();
                if(dupe) return done('/admin/legal/'+cur.id,
                  `Restore blocked: the slug /${ver.slug} is now used by “${dupe.title}”. Rename that policy first.`);
                await env.DB.prepare(`UPDATE legal_policies SET slug=?,title=?,summary=?,body=?,effective_date=?,status=?,
                  published_at=CASE WHEN ?='published' THEN COALESCE(published_at,CURRENT_TIMESTAMP) ELSE published_at END,
                  updated_at=CURRENT_TIMESTAMP WHERE id=?`)
                  .bind(ver.slug,ver.title,ver.summary,ver.body,ver.effective_date,ver.status,ver.status,cur.id).run();
                const saved = await env.DB.prepare('SELECT * FROM legal_policies WHERE id=?').bind(cur.id).first();
                const vno = await snapshotPolicy(env, saved, 'restore', session.email);
                await logAudit(env, session.email, 'legal.restore',
                  `${saved.title} (/${saved.slug}, restored v${ver.version_no} as v${vno}, ${saved.status})`);
                return done('/admin/legal/'+cur.id, `Restored version ${ver.version_no} as new version ${vno} (${saved.status}).`);
              }
              return html('Not found',404);
            }
            if(path==='/admin/content'){
              const keys=Object.keys(SEED_SETTINGS).filter(k=>!k.startsWith('social_') && !['facebook','linkedin','tiktok'].includes(k));
              const stmts=keys.map(k=>env.DB.prepare('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k,g(k)));
              await env.DB.batch(stmts); settingsCache = null; return done('/admin/content','Content saved.');
            }
            if(path==='/admin/social/save'){
              const retry = rateLimit(req,'social-admin',20,15*60000);
              if(retry) return tooMany(retry);
              const stmts = [], shown = [];
              for (const [id,label,hosts] of SOCIAL_PLATFORMS){
                const urlv = g('social_'+id+'_url').trim();
                const problem = socialUrlProblem(id,label,hosts,urlv);
                if (problem) return redirect('/admin/social?err='+encodeURIComponent(problem+' Nothing was saved.'));
                const enabled = form.get('social_'+id+'_enabled') ? '1' : '0';
                if (enabled==='1' && urlv) shown.push(label);
                stmts.push(env.DB.prepare('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind('social_'+id+'_url',urlv));
                stmts.push(env.DB.prepare('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind('social_'+id+'_enabled',enabled));
              }
              await env.DB.batch(stmts); settingsCache = null;
              await logAudit(env, session.email, 'social.update', 'shown: '+(shown.join(', ')||'none'));
              return done('/admin/social','Social links saved — live on the site now ('+(shown.join(', ')||'none shown')+').');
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
            if(path==='/admin/donations/refresh'){
              const row = await env.DB.prepare('SELECT * FROM donations WHERE reference=?').bind(g('reference')).first();
              if(row){ const payments = await paymentsConfig(env); const after = await refreshDonation(env, payments, row);
                return done('/admin/donations', 'Donation '+row.reference+' is '+after+'.'); }
              return done('/admin/donations','That donation no longer exists.');
            }
            if(path.startsWith('/admin/payments/')){
              const retry = rateLimit(req,'payments-admin',10,15*60000);
              if(retry) return tooMany(retry);
              const failPay = msg => redirect('/admin/payments?err='+encodeURIComponent(msg));
              const gateway = GATEWAY_IDS.includes(g('gateway')) ? g('gateway') : 'lenco';
              const label = GATEWAY_LABELS[gateway];
              const stored = (await paymentsStored(env)) || { gateways: {} };
              stored.gateways = stored.gateways || {};
              const cur = stored.gateways[gateway] || {};
              const persist = async () => {
                stored.updatedAt = now(); stored.updatedBy = session.email;
                await savePayments(env, stored);
              };
              if(path==='/admin/payments/save'){
                const fieldMap = gateway==='lenco'
                  ? {publicKey:'public_key', secretKey:'secret_key', webhookSecret:'webhook_secret', signatureKey:'signature_key'}
                  : gateway==='flutterwave'
                  ? {publicKey:'public_key', secretKey:'secret_key', encryptionKey:'encryption_key', secretHash:'secret_hash'}
                  : {companyToken:'company_token', serviceType:'service_type'};
                const next = { ...cur, cleared: false, lastTest: cur.lastTest || null,
                  enabled: !!form.get('enabled'), mode: g('mode')==='live' ? 'live' : 'demo',
                  updatedAt: now(), updatedBy: session.email };
                for (const [key, field] of Object.entries(fieldMap)){
                  const v = g(field);
                  if (v.length > 512) return failPay('That key looks too long — check you pasted only the key. Nothing was saved.');
                  next[key] = v || cur[key] || '';
                }
                if(gateway==='dpo' && next.serviceType && !/^\d+$/.test(next.serviceType))
                  return failPay('The DPO Service Type is a numeric code issued by DPO. Nothing was saved.');
                const configured = gateway==='dpo' ? !!(next.companyToken && next.serviceType) : !!next.secretKey;
                if(next.mode==='live' && !configured && !(gateway==='lenco' && env.LENCO_SECRET_KEY))
                  return failPay('Live mode needs the ' + label + ' keys first. Save the keys in Demo mode, test the connection, then switch to Live.');
                stored.gateways[gateway] = next;
                try{ await persist(); }
                catch{ return failPay('Secure key storage is not configured on the server yet — contact Zipangile support. Nothing was saved.'); }
                const setUnset = Object.keys(fieldMap).map(k => k+'='+(next[k]?'set':'unset')).join(' ');
                await logAudit(env, session.email, 'payments.settings_saved',
                  gateway+' mode='+next.mode+' enabled='+(next.enabled?'yes':'no')+' '+setUnset);
                return done('/admin/payments', label + ' settings saved — ' + (next.enabled && next.mode==='live' && configured ? 'this gateway is LIVE on the Friends page.' : 'this gateway is not offered to donors until it is enabled, configured and Live.'));
              }
              if(path==='/admin/payments/clear'){
                stored.gateways[gateway] = gateway==='dpo'
                  ? {mode:'demo', enabled:false, cleared:true, companyToken:'', serviceType:'', lastTest:null, updatedAt:now(), updatedBy:session.email}
                  : {mode:'demo', enabled:false, cleared:true, publicKey:'', secretKey:'', webhookSecret:'', signatureKey:'', encryptionKey:'', secretHash:'', lastTest:null, updatedAt:now(), updatedBy:session.email};
                try{ await persist(); }
                catch{ return failPay('Secure key storage is not configured on the server yet — contact Zipangile support. Nothing was changed.'); }
                await logAudit(env, session.email, 'payments.settings_cleared', gateway+' saved keys removed; disabled + demo mode (env fallback disabled)');
                return done('/admin/payments','Saved ' + label + ' keys removed — gateway disabled and back in demo mode.');
              }
              if(path==='/admin/payments/test'){
                const payments = await paymentsConfig(env);
                const cfg = payments.gateways[gateway];
                if(!cfg.configured) return failPay('No ' + label + ' keys saved yet — add the keys first, then test.');
                let ok=false, msg='';
                try{
                  if(gateway==='lenco'){
                    const r = await fetch(LENCO_API + '/collections/status/KINDLINE-CONNECTION-TEST',
                      {signal:AbortSignal.timeout(10000), headers:{Authorization:'Bearer '+cfg.secretKey}});
                    if(r.status===401 || r.status===403) msg='Lenco rejected the key (HTTP '+r.status+') — wrong key, wrong environment (test vs live), or this server IP is not whitelisted in Lenco. Contact Lenco and Zipangile support before switching to Live; do not keep retrying.';
                    else if(r.status===404){ ok=true; msg='Connected to Lenco — key accepted (test reference not found, as expected).'; }
                    else if(r.ok){ ok=true; msg='Connected to Lenco — key accepted.'; }
                    else msg='Lenco answered HTTP '+r.status+' — try again, and contact support if it persists.';
                  } else if(gateway==='flutterwave'){
                    const r = await fetch(FLUTTERWAVE_API + '/transactions/verify_by_reference?tx_ref=KINDLINE-CONNECTION-TEST',
                      {signal:AbortSignal.timeout(10000), headers:{Authorization:'Bearer '+cfg.secretKey}});
                    const j = await r.json().catch(() => ({}));
                    if(r.status===401 || r.status===403) msg='Flutterwave rejected the secret key (HTTP '+r.status+') — check it is the Foundation’s key and matches the mode (test keys for testing, live keys for Live).';
                    else if(r.status===404 || /not found|no transaction/i.test(String(j.message||''))){ ok=true; msg='Connected to Flutterwave — secret key accepted (test reference not found, as expected).'; }
                    else if(r.ok && j.status==='success'){ ok=true; msg='Connected to Flutterwave — secret key accepted.'; }
                    else msg='Flutterwave answered HTTP '+r.status+(j.message?' — '+String(j.message).slice(0,120):'')+'. Check the key, then try again.';
                  } else {
                    const xml = await dpoRequest(cfg, '<Request>verifyToken</Request><TransactionToken>KINDLINE-CONNECTION-TEST</TransactionToken>');
                    const result = xmlTag(xml,'Result'), expl = xmlTag(xml,'ResultExplanation');
                    if(result==='801' || /company token/i.test(expl)) msg='DPO Pay rejected the Company Token — check the token and that it matches the mode (test token in Demo/sandbox, live token in Live).';
                    else if(result){ ok=true; msg='Connected to DPO Pay — Company Token accepted (test transaction token not found, as expected; result '+result+').'; }
                    else msg='DPO Pay answered without a result code — check the Company Token and mode, then try again.';
                  }
                }catch{ msg='Could not reach ' + label + ' — check again in a few minutes.'; }
                if(stored.gateways[gateway]){
                  stored.gateways[gateway] = { ...stored.gateways[gateway], lastTest:{ok, message:msg, at:now()} };
                  try{ await persist(); }catch{}
                }
                await logAudit(env, session.email, 'payments.test', gateway+' '+(ok?'ok':'failed')+' '+msg.slice(0,160));
                return ok ? done('/admin/payments', msg) : failPay(msg);
              }
              return html('Not found',404);
            }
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
              await env.DB.prepare('INSERT INTO admins(email,name,password_hash,must_change_password) VALUES(?,?,?,1)').bind(email,g('name'),hashPassword(form.get('password'))).run();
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
              const admin=await env.DB.prepare('SELECT * FROM admins WHERE email=?').bind(session.email).first();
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
              const admin=await env.DB.prepare('SELECT * FROM admins WHERE email=?').bind(session.email).first();
              const fail=(error,status=400)=>html(accountPage(env,s,session,admin,{error}),status);
              if(!admin) return redirect('/admin/login',{'set-cookie':'kc_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'});
              if(!verifyPassword(current,admin.password_hash))
                return fail('Your current password is incorrect — nothing was changed.',401);
              if(confirm!==null && next!==String(confirm)) return fail('The new password and its confirmation do not match.');
              const problem=passwordProblem(next,session.email);
              if(problem) return fail('New password not accepted: '+problem);
              if(next===current) return fail('The new password must be different from your current password.');
              const newHash = hashPassword(next);
              await env.DB.prepare('UPDATE admins SET password_hash=?,must_change_password=0 WHERE email=?').bind(newHash,session.email).run();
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
        if(p) return html(layout(env,s,{title:p.title,desc:p.summary,path,body:pagehead(p.subtitle,p.title,p.summary)+`<section><div class="wrap">${p.image?`<div class="detailHero rv">${pic(p.image,{alt:p.title,sizes:'(max-width:1248px) calc(100vw - 48px), 1152px',loading:'',fp:true,w:1600,h:750})}</div>`:''}<div style="max-width:820px"><div class="prose rv">${paras(p.body)}</div><div class="row"><a class="btn" href="/friends">Support this work ${icon('heart')}</a><a class="btn alt" href="/volunteer">Volunteer</a><a class="btn alt" href="/programmes">All programmes</a></div></div></div></section>`}));
      }
      const newsMatch = path.match(/^\/news\/([a-z0-9-]+)$/);
      if(newsMatch){
        const n = await env.DB.prepare('SELECT * FROM news WHERE slug=? AND published=1').bind(newsMatch[1]).first();
        if(n) return html(layout(env,s,{title:n.title,desc:n.excerpt,path,body:pagehead(n.category,n.title,n.excerpt)+`<section><div class="wrap" style="max-width:900px">${n.image?`<div class="detailHero rv">${pic(n.image,{alt:n.title,sizes:'(max-width:948px) calc(100vw - 48px), 852px',loading:'',fp:true,w:1600,h:750})}</div>`:''}<div class="prose rv">${paras(n.body)}</div><p class="mut small" style="font-weight:700;letter-spacing:.06em;text-transform:uppercase">${fmtDate(n.created_at)}</p><div class="row"><a class="btn alt" href="/news">All news ${icon('arrow')}</a></div></div></section>`}));
      }
      const page = await simplePage(env,s,path);
      if(page) return html(page);
      if(path==='/legal') return html(await legalCentrePage(env,s));
      const legalMatch = path.match(/^\/([a-z0-9]+(?:-[a-z0-9]+)*)$/);
      if(legalMatch){
        const pol = await env.DB.prepare("SELECT * FROM legal_policies WHERE slug=? AND status='published'").bind(legalMatch[1]).first();
        if(pol) return html(legalPolicyPage(env,s,pol,await publishedPolicies(env)));
        // Draft policies fall through to the public 404: not listed, not
        // guessable, previewable only from the admin CMS.
      }
      return html(layout(env,s,{title:'Not Found',path,body:pagehead('404','Page not found','The page you are looking for does not exist.')+`<section><div class="wrap"><a class="btn" href="/">Back home</a></div></section>`}),404);
    }catch(e){
      alertError(env,ctx,path,e);
      return html(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Something went wrong | Kindline Care Foundation</title><style>${CSS}</style></head><body><main class="wrap" style="padding:72px 24px"><h1 class="sec">Something went wrong</h1><p class="lead">Please try again in a moment. If it keeps happening, email info@kindlinecare.org.</p><p><a class="btn" href="/">Back home</a></p></main></body></html>`,500);
    }
  },
  async scheduled(event, env, ctx){
    await ensureSeed(env);
    const tables=['settings','programmes','news','partners','impact_stats','stories','submissions','subscribers','donations','images','legal_policies','legal_policy_versions','audit'];
    const out={exported_at:now(),version:VERSION};
    for(const t of tables){ const r=await env.DB.prepare(`SELECT * FROM ${t}`).all(); out[t]= t==='settings' ? stripSecretSettings(r.results) : r.results; }
    await env.UPLOADS.put(`backups/kindline-${now().slice(0,10)}-${randomBytes(12).toString('hex')}.json`, JSON.stringify(out), {httpMetadata:{contentType:'application/json'}});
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
<meta name="robots" content="noindex"><meta name="theme-color" content="#005a96"><meta name="app-version" content="${VERSION}"><title>Admin Login | Kindline Care Foundation</title>
<link rel="icon" type="image/png" href="/logo-mark-128.png"><link rel="manifest" href="/manifest.webmanifest"><style>${CSS}</style></head><body>
<a class="skip" href="#main">Skip to content</a>
<div class="loginWrap"><div class="loginBrand"><img class="mark" src="/logo-mark.png" alt="" aria-hidden="true" width="512" height="512" decoding="async">
<div class="fbrand">${LOGO_IMG(56)}<span><span class="wm">Kindline Care</span><small>FOUNDATION</small></span></div>
<div class="eyebrow" style="color:#a9d2f0">Administration</div>
<h1>Restoring dignity.<br>Creating opportunity.</h1>
<p>Sign in to manage programmes, news, partners, photos, submissions and donations — every feature unlocked, no plan gates.</p>
<p class="small" style="color:#b3d2ea">${esc(s.contact_address)} · Serving ${esc(s.service_area)}</p></div>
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

export const __test = { lencoEncrypt, lencoDecrypt, maskKey, operatorOf, normalizePhone, validZmPhone, webhookSignatureOk, flutterwaveWebhookOk, publicUploadKeyOk, stripSecretSettings, refreshDonation, lencoCollect, flutterwaveCreate, flutterwaveVerify, dpoCreate, dpoVerify, dpoEndpoints, xmlEsc, xmlTag, normalizeGateway, paymentsConfig, VERSION };
