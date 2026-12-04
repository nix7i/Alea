"use strict";
/* ---------- Alea account server ----------
   What it does:  1) lets people create an account and sign in (passwords are stored only as bcrypt hashes)
                  2) serves the game files, so the game and the accounts live on one website (no CORS fuss)
   Settings come from environment variables (Render: Environment tab). Nothing secret is ever written in this file:
     DATABASE_URL   Postgres connection string (Neon or Supabase). Without it, a throw-away in-memory database is used (local testing only).
     JWT_SECRET     a long random string that signs login tokens. Required on the real server.
     ADMIN_USER / ADMIN_PASS   your owner account. It may break the normal username rules. Optional.
     ALLOWED_ORIGINS  only if the game is hosted somewhere else (e.g. GitHub Pages): comma separated list of that site's address.
*/
const express = require('express'), path = require('path'), bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken'), crypto = require('crypto');
const PROD = process.env.NODE_ENV === 'production';
const PORT = process.env.PORT || 3000;
const SECRET = process.env.JWT_SECRET || (PROD ? null : crypto.randomBytes(32).toString('hex'));
if(!SECRET){ console.error('JWT_SECRET is not set. Add it in the Render Environment tab.'); process.exit(1); }
const ADMIN_USER = (process.env.ADMIN_USER || '').trim(), ADMIN_PASS = process.env.ADMIN_PASS || '';
const ORIGINS = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);

/* ---- database ---- */
function makePool(){
  const url = process.env.DATABASE_URL;
  if(url){ const {Pool} = require('pg'); return new Pool({connectionString:url, ssl:/localhost|127\.0\.0\.1/.test(url) ? false : {rejectUnauthorized:false}, max:5}); }
  if(PROD){ console.error('DATABASE_URL is not set.'); process.exit(1); }
  const {newDb} = require('pg-mem'); console.log('[dev] no DATABASE_URL, using a temporary in-memory database'); return new (newDb().adapters.createPg().Pool)();
}
const pool = makePool();
const q = (text, params) => pool.query(text, params);

/* ---- rules ---- */
const USER_RE = /^[A-Za-z][A-Za-z0-9_]{2,13}$/;           // 3 to 14 characters (the in-game name box holds 14), starts with a letter
const RESERVED = ['admin', 'administrator', 'owner', 'mod', 'moderator', 'support', 'system', 'alea', 'staff', 'root', 'server', 'dev', 'you', 'bot'];
const WEAK = ['password', '12345678', '123456789', 'qwertyui', 'iloveyou', '11111111', 'password1', 'abcdefgh'];
function checkUsername(u){
  if(typeof u !== 'string' || !USER_RE.test(u)) return 'Usernames are 3 to 14 characters: letters, numbers and underscores, starting with a letter.';
  const l = u.toLowerCase(); if(RESERVED.includes(l) || (ADMIN_USER && l === ADMIN_USER.toLowerCase())) return 'That name is reserved. Pick another.';
  return '';
}
function checkPassword(p, u){
  if(typeof p !== 'string' || p.length < 8) return 'Passwords need at least 8 characters.';
  if(Buffer.byteLength(p) > 72) return 'That password is too long (72 bytes at most).';
  if(WEAK.includes(p.toLowerCase()) || p.toLowerCase() === String(u).toLowerCase()) return 'That password is too easy to guess.';
  return '';
}

/* ---- tiny rate limiter (per IP and per username), enough to stop password guessing ---- */
const hits = new Map();
function limited(key, max, ms){
  const now = Date.now(), arr = (hits.get(key) || []).filter(t => now - t < ms); arr.push(now); hits.set(key, arr); return arr.length > max;
}
setInterval(() => { const now = Date.now(); hits.forEach((arr, k) => { if(!arr.some(t => now - t < 3600e3)) hits.delete(k); }); }, 600e3).unref();

const sign = u => jwt.sign({sub:u.id, n:u.username, a:!!u.is_admin}, SECRET, {expiresIn:'30d'});
const view = u => ({name:u.username, admin:!!u.is_admin});
const DUMMY = bcrypt.hashSync('not-a-real-password', 10);       // compared against when a username doesn't exist, so timing doesn't reveal which names exist

/* ---- app ---- */
const app = express();
app.set('trust proxy', 1);                                      // Render sits behind a proxy; this makes req.ip the real visitor
app.disable('x-powered-by');
app.use('/api/save', express.json({limit:'400kb'}));            // saves are bigger than logins
app.use(express.json({limit:'2kb'}));
app.use((req, res, next) => {
  res.set({'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer', 'X-Frame-Options':'SAMEORIGIN'});
  const o = req.headers.origin;
  if(o && ORIGINS.includes(o)){ res.set({'Access-Control-Allow-Origin':o, 'Vary':'Origin', 'Access-Control-Allow-Headers':'Content-Type, Authorization', 'Access-Control-Allow-Methods':'GET, POST, PUT, DELETE, OPTIONS'}); }
  if(req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.get('/api/health', (req, res) => res.json({ok:true, alea:true}));

app.post('/api/register', async (req, res) => {
  try{
    if(limited('reg:' + req.ip, 8, 3600e3)) return res.status(429).json({error:'Too many sign-ups from here. Try again later.'});
    const {username, password} = req.body || {};
    const e = checkUsername(username) || checkPassword(password, username); if(e) return res.status(400).json({error:e});
    const hash = await bcrypt.hash(password, 11);
    try{
      const r = await q('INSERT INTO users (username, username_lc, pass_hash) VALUES ($1,$2,$3) RETURNING id, username, is_admin', [username, username.toLowerCase(), hash]);
      const u = r.rows[0]; res.json({token:sign(u), user:view(u)});
    }catch(err){ if(err && err.code === '23505') return res.status(409).json({error:'That username is taken.'}); throw err; }
  }catch(err){ console.error('register', err); res.status(500).json({error:'Something went wrong on the server.'}); }
});

app.post('/api/login', async (req, res) => {
  try{
    const {username, password} = req.body || {}; if(typeof username !== 'string' || typeof password !== 'string') return res.status(400).json({error:'Enter your username and password.'});
    const lc = username.trim().toLowerCase();
    if(limited('ip:' + req.ip, 20, 600e3) || limited('u:' + lc, 8, 600e3)) return res.status(429).json({error:'Too many tries. Wait a few minutes and try again.'});
    const r = await q('SELECT id, username, pass_hash, is_admin FROM users WHERE username_lc = $1', [lc]), u = r.rows[0];
    const ok = await bcrypt.compare(password, u ? u.pass_hash : DUMMY);
    if(!u || !ok) return res.status(401).json({error:'Wrong username or password.'});
    q('UPDATE users SET last_login = now() WHERE id = $1', [u.id]).catch(() => {});
    res.json({token:sign(u), user:view(u)});
  }catch(err){ console.error('login', err); res.status(500).json({error:'Something went wrong on the server.'}); }
});

app.get('/api/me', async (req, res) => {
  try{
    const m = /^Bearer (.+)$/.exec(req.headers.authorization || ''); if(!m) return res.status(401).json({error:'Not signed in.'});
    let t; try{ t = jwt.verify(m[1], SECRET); }catch(e){ return res.status(401).json({error:'Please sign in again.'}); }
    const r = await q('SELECT id, username, is_admin FROM users WHERE id = $1', [t.sub]), u = r.rows[0];
    if(!u) return res.status(401).json({error:'That account no longer exists.'});
    res.json({user:view(u)});
  }catch(err){ console.error('me', err); res.status(500).json({error:'Something went wrong on the server.'}); }
});
/* ---- cloud save: one save per account. Only these browser-storage keys are accepted, as text, up to ~350 KB in total ---- */
const SAVE_KEYS = ['fdh-ach', 'fdh-life', 'fdh-profile', 'fdh-skins', 'fdh-stats', 'fdh-tasks', 'fdh-tut', 'fdh-tut-run'];
async function authed(req, res, next){                           // proves who is calling and that the account still exists
  try{
    const m = /^Bearer (.+)$/.exec(req.headers.authorization || ''); if(!m) return res.status(401).json({error:'Not signed in.'});
    let t; try{ t = jwt.verify(m[1], SECRET); }catch(e){ return res.status(401).json({error:'Please sign in again.'}); }
    const r = await q('SELECT id, username, pass_hash, is_admin FROM users WHERE id = $1', [t.sub]); if(!r.rows[0]) return res.status(401).json({error:'That account no longer exists.'});
    req.user = r.rows[0]; next();
  }catch(err){ console.error('auth', err); res.status(500).json({error:'Something went wrong on the server.'}); }
}
const stamp = d => new Date(d).toISOString();
app.get('/api/save', authed, async (req, res) => {
  try{
    const r = await q('SELECT data, updated_at FROM saves WHERE user_id = $1', [req.user.id]), row = r.rows[0];
    res.json({save:row ? {data:JSON.parse(row.data), updated:stamp(row.updated_at)} : null});
  }catch(err){ console.error('save get', err); res.status(500).json({error:'Something went wrong on the server.'}); }
});
app.put('/api/save', authed, async (req, res) => {
  try{
    if(limited('save:' + req.user.id, 60, 600e3)) return res.status(429).json({error:'Saving too fast. Try again in a moment.'});
    const {data, base, force} = req.body || {};
    if(!data || typeof data !== 'object' || Array.isArray(data)) return res.status(400).json({error:'Bad save.'});
    let size = 0; const clean = {};
    for(const k of Object.keys(data)){ if(!SAVE_KEYS.includes(k) || typeof data[k] !== 'string') return res.status(400).json({error:'Bad save.'}); size += data[k].length; clean[k] = data[k]; }
    if(size > 350000) return res.status(413).json({error:'That save is too big.'});
    const cur = (await q('SELECT updated_at FROM saves WHERE user_id = $1', [req.user.id])).rows[0];
    // Another device saved since this one last looked? Then do not overwrite it unless the player explicitly chose to.
    if(cur && !force && !(base && new Date(base).getTime() === new Date(cur.updated_at).getTime())) return res.status(409).json({error:'Your account has a newer save.', conflict:true});
    const json = JSON.stringify(clean);
    const w = cur ? await q('UPDATE saves SET data = $1, updated_at = now() WHERE user_id = $2 RETURNING updated_at', [json, req.user.id])
                  : await q('INSERT INTO saves (user_id, data) VALUES ($1, $2) RETURNING updated_at', [req.user.id, json]);
    res.json({updated:stamp(w.rows[0].updated_at)});
  }catch(err){ console.error('save put', err); res.status(500).json({error:'Something went wrong on the server.'}); }
});

/* ---- delete account: needs the password again; removes the account and its save for good ---- */
app.delete('/api/account', authed, async (req, res) => {
  try{
    if(limited('del:' + req.user.id, 5, 600e3)) return res.status(429).json({error:'Too many tries. Wait a few minutes.'});
    if(req.user.is_admin) return res.status(403).json({error:'The owner account cannot be deleted here.'});
    const {password} = req.body || {}; if(typeof password !== 'string' || !(await bcrypt.compare(password, req.user.pass_hash))) return res.status(401).json({error:'Wrong password.'});
    await q('DELETE FROM saves WHERE user_id = $1', [req.user.id]); await q('DELETE FROM users WHERE id = $1', [req.user.id]);
    res.json({ok:true});
  }catch(err){ console.error('delete', err); res.status(500).json({error:'Something went wrong on the server.'}); }
});
app.use('/api', (req, res) => res.status(404).json({error:'Not found.'}));

/* ---- the game files (only the folders the game needs; the server folder is never served) ---- */
const ROOT = path.join(__dirname, '..');
['css', 'js', 'assets'].forEach(d => app.use('/' + d, express.static(path.join(ROOT, d), {maxAge:PROD ? '1h' : 0})));
app.get('/', (req, res) => res.sendFile(path.join(ROOT, 'index.html')));

/* ---- start ---- */
async function start(){
  await q(`CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY, username TEXT NOT NULL, username_lc TEXT NOT NULL UNIQUE, pass_hash TEXT NOT NULL,
    is_admin BOOLEAN NOT NULL DEFAULT false, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), last_login TIMESTAMPTZ)`);
  await q(`CREATE TABLE IF NOT EXISTS saves (user_id INTEGER PRIMARY KEY, data TEXT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  if(ADMIN_USER && ADMIN_PASS){                                  // your owner account lives in the settings, so changing ADMIN_PASS there changes the password on the next start
    const hash = await bcrypt.hash(ADMIN_PASS, 11), lc = ADMIN_USER.toLowerCase(), r = await q('SELECT id FROM users WHERE username_lc = $1', [lc]);
    if(r.rows.length) await q('UPDATE users SET pass_hash = $1, is_admin = true, username = $2 WHERE id = $3', [hash, ADMIN_USER, r.rows[0].id]);
    else await q('INSERT INTO users (username, username_lc, pass_hash, is_admin) VALUES ($1,$2,$3,true)', [ADMIN_USER, lc, hash]);
    console.log('Admin account ready.');
  }
  app.listen(PORT, () => console.log(`Alea server on http://localhost:${PORT}`));
}
if(require.main === module) start().catch(e => { console.error(e); process.exit(1); });
module.exports = {app, start, q};
