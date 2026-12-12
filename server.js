#!/usr/bin/env node
/**
 * Kindline Care Foundation — website + admin, zero-dependency Node 24.
 * No Supabase, no Prisma, no external database: SQLite on the Fly volume.
 *
 * Env:
 *   PORT                 (default 3000)
 *   DATA_DIR             (default ./data) — SQLite + uploads; mount a Fly volume
 *   ADMIN_PASSWORD       (default "kindline-admin" — CHANGE IN PRODUCTION)
 *   SESSION_SECRET       (default dev secret — CHANGE IN PRODUCTION)
 *   LENCO_SECRET_KEY     Lenco API secret; without it donations run in DEMO mode
 *   LENCO_WEBHOOK_SECRET HMAC secret for /webhooks/lenco
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const PUBLIC_DIR = path.join(__dirname, 'public-site');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'kindline-admin';
const SESSION_SECRET = process.env.SESSION_SECRET || 'dev-only-change-me';
const LENCO_SECRET_KEY = process.env.LENCO_SECRET_KEY || '';
const LENCO_WEBHOOK_SECRET = process.env.LENCO_WEBHOOK_SECRET || '';
const LENCO_API_BASE = process.env.LENCO_API_BASE || 'https://api.lenco.co/access/v2';
const DEMO_PAYMENTS = !LENCO_SECRET_KEY;

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'kindline.db'));
db.exec(`
CREATE TABLE IF NOT EXISTS programmes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, slug TEXT UNIQUE NOT NULL,
  summary TEXT, body TEXT, image TEXT, sort INTEGER DEFAULT 0, published INTEGER DEFAULT 1,
  created_at TEXT, updated_at TEXT);
CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL DEFAULT 'news',
  title TEXT NOT NULL, slug TEXT UNIQUE NOT NULL, excerpt TEXT, body TEXT, image TEXT,
  published INTEGER DEFAULT 1, created_at TEXT, updated_at TEXT);
CREATE TABLE IF NOT EXISTS impact_stats (
  id INTEGER PRIMARY KEY AUTOINCREMENT, value TEXT NOT NULL, label TEXT NOT NULL, sort INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS donations (
  id INTEGER PRIMARY KEY AUTOINCREMENT, reference TEXT UNIQUE NOT NULL,
  donor_name TEXT, donor_email TEXT, donor_phone TEXT, amount_zmw INTEGER NOT NULL,
  programme TEXT, message TEXT, provider TEXT DEFAULT 'lenco', provider_id TEXT,
  status TEXT DEFAULT 'pending', created_at TEXT, updated_at TEXT);
CREATE TABLE IF NOT EXISTS volunteers (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL,
  phone TEXT, area TEXT, message TEXT, status TEXT DEFAULT 'new', created_at TEXT);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL,
  subject TEXT, body TEXT, status TEXT DEFAULT 'new', created_at TEXT);
CREATE TABLE IF NOT EXISTS subscribers (
  id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE NOT NULL, created_at TEXT);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
`);

const now = () => new Date().toISOString();
const slugify = s => String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item-' + Date.now();

// ---------- Seed (first run only) ----------
if (db.prepare('SELECT COUNT(*) n FROM programmes').get().n === 0) {
  const ts = now();
  const prog = db.prepare('INSERT INTO programmes (title,slug,summary,body,image,sort,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)');
  prog.run('Education Support', 'education-support',
    'Keeping vulnerable children in school with fees support, uniforms, learning materials and mentorship.',
    'Our Education Support programme walks with vulnerable children and their families in Mtendere and Chibombo District — covering school costs, providing uniforms and materials, and pairing learners with mentors so they stay in class and thrive.',
    'images/child-development.jpg', 1, ts, ts);
  prog.run('WESAP — Women Empowerment', 'wesap',
    'Skills, savings groups and small-business support that help women build independent livelihoods.',
    'WESAP equips women with practical skills, village savings groups and start-up support, turning small enterprises into steady household income and stronger families.',
    'images/wesap.jpg', 2, ts, ts);
  prog.run('Community Development', 'community-development',
    'Working with communities on health, nutrition and local projects that families choose for themselves.',
    'From community health outreach to nutrition support and local infrastructure projects, we partner with residents to identify priorities and deliver lasting change together.',
    'images/volunteers.jpg', 3, ts, ts);
  const post = db.prepare('INSERT INTO posts (type,title,slug,excerpt,body,image,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)');
  post.run('news', 'Welcome to the new Kindline website', 'welcome-new-website',
    'Our online home has a fresh look — same mission: Love, Care, Share.',
    'We have rebuilt our website to make it easier to follow our programmes, read impact stories, volunteer and give. Thank you for standing with the children and families we serve in Mtendere and Chibombo District.',
    'images/volunteers.jpg', ts, ts);
  const stat = db.prepare('INSERT INTO impact_stats (value,label,sort) VALUES (?,?,?)');
  stat.run('500+', 'Children supported in school', 1);
  stat.run('120+', 'Women in empowerment groups', 2);
  stat.run('2', 'Districts served — Lusaka & Chibombo', 3);
  stat.run('40+', 'Active community volunteers', 4);
  console.log('[seed] starter content created');
}

// ---------- Lenco ----------
function lencoRequest(pathname, method, body) {
  return new Promise((resolve, reject) => {
    const url = new URL(LENCO_API_BASE + pathname);
    const payload = body ? JSON.stringify(body) : null;
    const headers = { 'Authorization': 'Bearer ' + LENCO_SECRET_KEY };
    if (payload) { headers['Content-Type'] = 'application/json'; headers['Content-Length'] = Buffer.byteLength(payload); }
    const req = require('https').request(
      { hostname: url.hostname, path: url.pathname + url.search, method, headers },
      res => {
        let data = '';
        res.on('data', c => { data += c; if (data.length > 262144) req.destroy(new Error('Response too large')); });
        res.on('end', () => {
          try {
            const j = JSON.parse(data);
            if (j.status === true || j.status === 'success') resolve(j.data || j);
            else reject(new Error('Lenco error: ' + (j.message || data)));
          } catch (e) { reject(new Error('Lenco parse error: ' + e.message)); }
        });
      });
    req.on('error', reject);
    req.setTimeout(20000, () => req.destroy(new Error('Lenco request timeout')));
    if (payload) req.write(payload);
    req.end();
  });
}
function normalizePhone(raw) {
  let phone = String(raw || '').replace(/[\s+-]/g, '');
  if (/^0/.test(phone)) phone = '260' + phone.slice(1);
  return /^(260)(9[67]|7[5-7])[0-9]{7}$/.test(phone) ? phone : null;
}

// ---------- HTTP helpers ----------
function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}
function readBody(req, limit = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', c => { data += c; if (data.length > limit) { req.destroy(); reject(new Error('Body too large')); } });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}
async function readJson(req) { const raw = await readBody(req); return raw ? JSON.parse(raw) : {}; }
function signSession() {
  const exp = Date.now() + 1000 * 60 * 60 * 12;
  const payload = Buffer.from(JSON.stringify({ role: 'admin', exp })).toString('base64url');
  return payload + '.' + crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
}
function isAdmin(req) {
  const cookie = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith('kindline_admin='));
  if (!cookie) return false;
  const [payload, sig] = cookie.slice('kindline_admin='.length).split('.');
  if (!payload || !sig) return false;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  try { return JSON.parse(Buffer.from(payload, 'base64url')).exp > Date.now(); } catch { return false; }
}
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp' };
function serveFile(res, file) {
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const cache = /\.(jpg|jpeg|png|svg|ico|webp)$/.test(file) ? 'public, max-age=2592000, immutable' : 'no-cache';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': cache });
    res.end(data);
  });
}

// Generic admin CRUD config: table -> allowed fields
const CRUD = {
  programmes: ['title', 'summary', 'body', 'image', 'sort', 'published'],
  posts: ['type', 'title', 'excerpt', 'body', 'image', 'published'],
  'impact-stats': ['value', 'label', 'sort'],
};
const TABLE = { programmes: 'programmes', posts: 'posts', 'impact-stats': 'impact_stats' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  try {
    if (p === '/api/health') return sendJson(res, 200, { ok: true, demo_payments: DEMO_PAYMENTS });

    // ---- Public content ----
    if (p === '/api/content' && req.method === 'GET') {
      return sendJson(res, 200, {
        programmes: db.prepare('SELECT * FROM programmes WHERE published=1 ORDER BY sort,id').all(),
        news: db.prepare("SELECT * FROM posts WHERE published=1 AND type='news' ORDER BY id DESC LIMIT 12").all(),
        blog: db.prepare("SELECT * FROM posts WHERE published=1 AND type='blog' ORDER BY id DESC LIMIT 12").all(),
        stats: db.prepare('SELECT * FROM impact_stats ORDER BY sort,id').all(),
      });
    }
    const postMatch = p.match(/^\/api\/posts\/([a-z0-9-]+)$/);
    if (postMatch && req.method === 'GET') {
      const post = db.prepare('SELECT * FROM posts WHERE slug=? AND published=1').get(postMatch[1]);
      return post ? sendJson(res, 200, post) : sendJson(res, 404, { error: 'Post not found.' });
    }

    // ---- Public forms ----
    if (p === '/api/contact' && req.method === 'POST') {
      const b = await readJson(req);
      if (!b.name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email || '') || !b.body)
        return sendJson(res, 400, { error: 'Please complete your name, a valid email and your message.' });
      db.prepare('INSERT INTO messages (name,email,subject,body,created_at) VALUES (?,?,?,?,?)')
        .run(String(b.name), String(b.email), String(b.subject || ''), String(b.body), now());
      return sendJson(res, 201, { ok: true });
    }
    if (p === '/api/volunteer' && req.method === 'POST') {
      const b = await readJson(req);
      if (!b.name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email || ''))
        return sendJson(res, 400, { error: 'Please complete your name and a valid email.' });
      db.prepare('INSERT INTO volunteers (name,email,phone,area,message,created_at) VALUES (?,?,?,?,?,?)')
        .run(String(b.name), String(b.email), String(b.phone || ''), String(b.area || ''), String(b.message || ''), now());
      return sendJson(res, 201, { ok: true });
    }
    if (p === '/api/subscribe' && req.method === 'POST') {
      const b = await readJson(req);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email || ''))
        return sendJson(res, 400, { error: 'Enter a valid email address.' });
      db.prepare('INSERT OR IGNORE INTO subscribers (email,created_at) VALUES (?,?)').run(String(b.email), now());
      return sendJson(res, 201, { ok: true });
    }

    // ---- Donations (Lenco) ----
    if (p === '/api/donate' && req.method === 'POST') {
      const b = await readJson(req);
      const amount = Math.round(Number(b.amount));
      const phone = normalizePhone(b.phone);
      const operator = String(b.operator || '').toLowerCase();
      if (!Number.isFinite(amount) || amount < 5) return sendJson(res, 400, { error: 'Minimum donation is K5.' });
      if (!phone) return sendJson(res, 400, { error: 'Enter a valid Zambian mobile money number (09xx / 07xx).' });
      if (!['mtn', 'airtel', 'zamtel'].includes(operator)) return sendJson(res, 400, { error: 'Choose your operator (MTN, Airtel or Zamtel).' });
      const reference = 'KL-' + Date.now().toString(36).toUpperCase() + '-' + crypto.randomBytes(2).toString('hex').toUpperCase();
      const ts = now();
      const info = db.prepare(`INSERT INTO donations
        (reference,donor_name,donor_email,donor_phone,amount_zmw,programme,message,provider,status,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?, 'pending',?,?)`).run(
        reference, String(b.name || 'Anonymous'), String(b.email || ''), phone, amount,
        String(b.programme || 'Where most needed'), String(b.message || ''),
        DEMO_PAYMENTS ? 'demo' : 'lenco', ts, ts);
      const donation = db.prepare('SELECT * FROM donations WHERE id=?').get(info.lastInsertRowid);
      if (DEMO_PAYMENTS) {
        setTimeout(() => {
          const fresh = db.prepare('SELECT * FROM donations WHERE id=?').get(donation.id);
          if (fresh && fresh.status === 'pending')
            db.prepare("UPDATE donations SET status='successful', updated_at=? WHERE id=?").run(now(), donation.id);
        }, 6000);
        return sendJson(res, 202, { reference, amount_zmw: amount, status: 'pending', demo: true,
          message: 'Demo mode: donation will confirm automatically in a few seconds.' });
      }
      try {
        const data = await lencoRequest('/collections/mobile-money', 'POST', {
          amount, currency: 'ZMW', reference, phone, operator, country: 'ZM', bearer: 'merchant',
        });
        db.prepare('UPDATE donations SET provider_id=?, updated_at=? WHERE id=?')
          .run(String(data.id || ''), now(), donation.id);
        if (data.status === 'successful')
          db.prepare("UPDATE donations SET status='successful', updated_at=? WHERE id=?").run(now(), donation.id);
        return sendJson(res, 202, { reference, amount_zmw: amount,
          status: data.status === 'successful' ? 'successful' : 'pending',
          message: 'Check your phone and approve the mobile money prompt.' });
      } catch (e) {
        db.prepare("UPDATE donations SET status='failed', updated_at=? WHERE id=?").run(now(), donation.id);
        return sendJson(res, 502, { error: 'Donation could not be started: ' + e.message });
      }
    }
    const donMatch = p.match(/^\/api\/donate\/(KL-[A-Z0-9-]+)$/);
    if (donMatch && req.method === 'GET') {
      const d = db.prepare('SELECT * FROM donations WHERE reference=?').get(donMatch[1]);
      if (!d) return sendJson(res, 404, { error: 'Donation not found.' });
      if (d.status === 'pending' && d.provider === 'lenco' && d.provider_id) {
        try {
          const v = await lencoRequest('/collections/' + encodeURIComponent(d.provider_id), 'GET');
          if (v.status === 'successful' || v.status === 'failed')
            db.prepare('UPDATE donations SET status=?, updated_at=? WHERE id=?').run(v.status, now(), d.id);
        } catch (e) { /* webhook/poll will resolve */ }
      }
      const fresh = db.prepare('SELECT * FROM donations WHERE id=?').get(d.id);
      return sendJson(res, 200, { reference: fresh.reference, status: fresh.status, amount_zmw: fresh.amount_zmw });
    }
    if (p === '/webhooks/lenco' && req.method === 'POST') {
      const raw = await readBody(req);
      if (LENCO_WEBHOOK_SECRET) {
        const sig = req.headers['x-lenco-signature'] || '';
        const expected = crypto.createHmac('sha256', LENCO_WEBHOOK_SECRET).update(raw).digest('hex');
        if (sig !== expected) { res.writeHead(401); return res.end('Invalid signature'); }
      }
      try {
        const evt = JSON.parse(raw);
        const data = evt.data || {};
        const d = db.prepare('SELECT * FROM donations WHERE provider_id=? OR reference=?')
          .get(String(data.id || ''), String(data.reference || ''));
        if (d && d.status === 'pending' && (data.status === 'successful' || data.status === 'failed')) {
          let status = data.status;
          if (status === 'successful' && d.provider_id) {
            const v = await lencoRequest('/collections/' + encodeURIComponent(d.provider_id), 'GET').catch(() => null);
            if (v) status = v.status;
          }
          if (status === 'successful' || status === 'failed')
            db.prepare('UPDATE donations SET status=?, updated_at=? WHERE id=?').run(status, now(), d.id);
        }
      } catch (e) { console.error('[webhook]', e.message); }
      return sendJson(res, 200, { ok: true });
    }

    // ---- Admin auth ----
    if (p === '/api/admin/login' && req.method === 'POST') {
      const b = await readJson(req);
      const ok = typeof b.password === 'string' && crypto.timingSafeEqual(
        crypto.createHash('sha256').update(b.password).digest(),
        crypto.createHash('sha256').update(ADMIN_PASSWORD).digest());
      if (!ok) return sendJson(res, 401, { error: 'Incorrect password.' });
      res.writeHead(200, { 'Content-Type': 'application/json',
        'Set-Cookie': `kindline_admin=${signSession()}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${60 * 60 * 12}` });
      return res.end(JSON.stringify({ ok: true }));
    }
    if (p === '/api/admin/logout' && req.method === 'POST') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Set-Cookie': 'kindline_admin=; HttpOnly; Path=/; Max-Age=0' });
      return res.end(JSON.stringify({ ok: true }));
    }

    // ---- Admin API ----
    if (p.startsWith('/api/admin/')) {
      if (!isAdmin(req)) return sendJson(res, 401, { error: 'Not signed in.' });

      if (p === '/api/admin/stats' && req.method === 'GET') {
        const q = sql => db.prepare(sql).get().n;
        return sendJson(res, 200, {
          donations_zmw: q("SELECT COALESCE(SUM(amount_zmw),0) n FROM donations WHERE status='successful'"),
          donations: q("SELECT COUNT(*) n FROM donations WHERE status='successful'"),
          volunteers: q('SELECT COUNT(*) n FROM volunteers'),
          new_volunteers: q("SELECT COUNT(*) n FROM volunteers WHERE status='new'"),
          messages: q('SELECT COUNT(*) n FROM messages'),
          new_messages: q("SELECT COUNT(*) n FROM messages WHERE status='new'"),
          subscribers: q('SELECT COUNT(*) n FROM subscribers'),
          demo_payments: DEMO_PAYMENTS,
        });
      }
      if (p === '/api/admin/donations' && req.method === 'GET')
        return sendJson(res, 200, { donations: db.prepare('SELECT * FROM donations ORDER BY id DESC LIMIT 300').all() });
      if (p === '/api/admin/volunteers' && req.method === 'GET')
        return sendJson(res, 200, { volunteers: db.prepare('SELECT * FROM volunteers ORDER BY id DESC LIMIT 300').all() });
      if (p === '/api/admin/messages' && req.method === 'GET')
        return sendJson(res, 200, { messages: db.prepare('SELECT * FROM messages ORDER BY id DESC LIMIT 300').all() });
      if (p === '/api/admin/subscribers' && req.method === 'GET')
        return sendJson(res, 200, { subscribers: db.prepare('SELECT * FROM subscribers ORDER BY id DESC LIMIT 1000').all() });

      const statusMatch = p.match(/^\/api\/admin\/(volunteers|messages)\/(\d+)$/);
      if (statusMatch && req.method === 'PATCH') {
        const b = await readJson(req);
        const allowed = ['new', 'read', 'contacted', 'active', 'archived'];
        if (!allowed.includes(b.status)) return sendJson(res, 400, { error: 'Invalid status.' });
        db.prepare(`UPDATE ${statusMatch[1]} SET status=? WHERE id=?`).run(b.status, Number(statusMatch[2]));
        return sendJson(res, 200, { ok: true });
      }

      // Image upload (base64 JSON) -> volume
      if (p === '/api/admin/upload' && req.method === 'POST') {
        const b = await readJson(req);
        const m = String(b.data || '').match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/);
        if (!m) return sendJson(res, 400, { error: 'Upload a PNG, JPG or WebP image.' });
        const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
        const name = Date.now().toString(36) + '-' + crypto.randomBytes(3).toString('hex') + '.' + ext;
        fs.writeFileSync(path.join(UPLOAD_DIR, name), Buffer.from(m[2], 'base64'));
        return sendJson(res, 201, { url: '/uploads/' + name });
      }

      // Generic CRUD
      const crudMatch = p.match(/^\/api\/admin\/(programmes|posts|impact-stats)(?:\/(\d+))?$/);
      if (crudMatch) {
        const table = TABLE[crudMatch[1]];
        const fields = CRUD[crudMatch[1]];
        const id = crudMatch[2] ? Number(crudMatch[2]) : null;
        if (req.method === 'GET' && !id) {
          const order = table === 'posts' ? 'id DESC' : 'sort,id';
          return sendJson(res, 200, { items: db.prepare(`SELECT * FROM ${table} ORDER BY ${order}`).all() });
        }
        if (req.method === 'POST' && !id) {
          const b = await readJson(req);
          const cols = fields.filter(f => b[f] !== undefined);
          const vals = cols.map(f => b[f]);
          if (table !== 'impact_stats') {
            cols.push('slug'); vals.push(slugify(b.title || 'item') + '-' + crypto.randomBytes(2).toString('hex'));
            cols.push('created_at', 'updated_at'); vals.push(now(), now());
          }
          const info = db.prepare(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...vals);
          return sendJson(res, 201, db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(info.lastInsertRowid));
        }
        if (req.method === 'PATCH' && id) {
          const b = await readJson(req);
          const cols = fields.filter(f => b[f] !== undefined);
          if (!cols.length) return sendJson(res, 400, { error: 'Nothing to update.' });
          const sets = cols.map(f => f + '=?').join(',');
          const vals = cols.map(f => b[f]);
          if (table !== 'impact_stats') { vals.push(now()); }
          db.prepare(`UPDATE ${table} SET ${sets}${table !== 'impact_stats' ? ',updated_at=?' : ''} WHERE id=?`).run(...vals, id);
          return sendJson(res, 200, db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(id));
        }
        if (req.method === 'DELETE' && id) {
          db.prepare(`DELETE FROM ${table} WHERE id=?`).run(id);
          return sendJson(res, 200, { ok: true });
        }
      }
      return sendJson(res, 404, { error: 'Unknown admin endpoint.' });
    }

    if (p.startsWith('/api/')) return sendJson(res, 404, { error: 'Unknown endpoint.' });

    // Uploads from volume
    if (p.startsWith('/uploads/')) {
      const file = path.normalize(path.join(UPLOAD_DIR, p.slice('/uploads/'.length)));
      if (!file.startsWith(UPLOAD_DIR)) { res.writeHead(403); return res.end('Forbidden'); }
      return serveFile(res, file);
    }
    // Static site
    let file = p === '/' ? '/index.html' : p;
    file = path.normalize(path.join(PUBLIC_DIR, file));
    if (!file.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end('Forbidden'); }
    if (!path.extname(file)) file += '.html';
    return serveFile(res, file);
  } catch (e) {
    console.error('[server]', e);
    return sendJson(res, 500, { error: 'Server error: ' + e.message });
  }
});

server.listen(PORT, () => {
  console.log(`Kindline listening on :${PORT} (payments: ${DEMO_PAYMENTS ? 'DEMO — set LENCO_SECRET_KEY for live' : 'Lenco live'})`);
  if (ADMIN_PASSWORD === 'kindline-admin') console.warn('WARNING: default ADMIN_PASSWORD in use — set ADMIN_PASSWORD env.');
});
