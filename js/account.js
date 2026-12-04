"use strict";
/* ---------- Accounts (sign in / create account) ----------
   The account itself lives on the server (server/server.js). The game only keeps a login token on this device
   (ACCT = {token, name, admin}) and sends it along when it needs to prove who you are.
   Signed in:  the Player tab is named after you, your in-game name is your username, and Online opens.
   Signed out: everything offline works exactly as before. */
let ACCT = null;                                                       // (loadJSON always returns an object, so read this one by hand)
try{ const a = JSON.parse(localStorage.getItem('fdh-acct') || 'null'); if(a && typeof a.token === 'string' && typeof a.name === 'string') ACCT = a; }catch(e){}
const apiBase = () => String(window.ALEA_API || '').replace(/\/$/, '');

/* One helper for every server call. Throws {status, msg} for errors the server explained, or {offline:true, msg} when no server answered. */
async function api(method, path, body){
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 75000);     // a sleeping free server can need ~a minute to wake up
  try{
    const res = await fetch(apiBase() + path, {method, signal:ctl.signal, headers:{'Content-Type':'application/json', ...(ACCT ? {Authorization:'Bearer ' + ACCT.token} : {})}, body:body ? JSON.stringify(body) : undefined});
    let j; try{ j = await res.json(); }catch(e){ throw {offline:true}; }                // an answer that isn't JSON means there is no account server at this address
    if(!res.ok) throw {status:res.status, msg:j.error || 'Something went wrong.'};
    return j;
  }catch(e){
    if(e && e.status) throw e;
    throw {offline:true, msg:'Cannot reach the account server from here. Accounts work on the hosted version of the game (and when the server is running).'};
  }finally{ clearTimeout(timer); }
}

/* ---- keep every part of the UI in step with the signed-in state ---- */
function applyAccount(){
  const lbl = $('.tab[data-tab="screen-user"] .tl'); if(lbl){ lbl.textContent = ACCT ? ACCT.name : 'Player'; lbl.style.fontSize = ACCT && ACCT.name.length > 7 ? '.54rem' : ''; }
  const inp = $('#set-name'); inp.readOnly = !!ACCT; inp.classList.toggle('locked', !!ACCT);
  if(ACCT){ settings.name = ACCT.name; saveJSON('fdh-settings', settings); }
  inp.value = settings.name;
  $('#acct-box').innerHTML = ACCT
    ? `<span class="help">Signed in as <b>${esc(ACCT.name)}</b>${ACCT.admin ? ' (owner)' : ''}. Your name in games is your username.</span>
       <div class="acct-btns"><button type="button" class="btn small" data-ac="out">Sign out</button>${ACCT.admin ? '<button type="button" class="btn small primary" data-ac="dev">Dev panel</button>' : ''}</div>
       <span class="help cloud-state" id="cloud-state"></span>${ACCT.admin ? '' : '<button type="button" class="linkbtn" data-ac="del">Delete account</button>'}`
    : `<div class="acct-btns"><button type="button" class="btn small" data-ac="login">Sign in</button><button type="button" class="btn small primary" data-ac="register">Create account</button></div>
       <span class="help">An account is needed for Online. Offline play never needs one.</span>`;
}
function setAccount(a){
  if(a && !ACCT) settings.prevName = settings.name;                                     // remember the offline name so signing out can give it back
  if(!a && ACCT && typeof settings.prevName === 'string'){ settings.name = settings.prevName; delete settings.prevName; saveJSON('fdh-settings', settings); }
  ACCT = a; try{ if(a) localStorage.setItem('fdh-acct', JSON.stringify(a)); else localStorage.removeItem('fdh-acct'); }catch(e){} applyAccount();
}
function signOut(){
  openModal({title:'Sign out?', body:'<p>Your progress is saved to your account. Signing out clears it from this device, and you get it all back when you sign in again.</p>', actions:[{label:'Stay signed in', primary:true}, {label:'Sign out', onClick:async () => {
    toast('Saving your progress...'); const ok = await cloudPush();
    if(ok) return leaveAccount();
    openModal({title:'Could not save', body:'<p>We could not reach the server to save your latest progress. If you sign out now, anything since your last save is lost.</p>', actions:[{label:'Stay signed in', primary:true}, {label:'Sign out anyway', onClick:leaveAccount}]});
  }}]});
}
function leaveAccount(){ wipeProgress(); setAccount(null); toast('Signed out'); setTimeout(() => location.reload(), 350); }

/* ---- delete account (asks for the password again) ---- */
function deleteAccount(){
  openModal({title:'Delete account?', body:`<p>This permanently deletes <b>${esc(ACCT.name)}</b> and its cloud save. It cannot be undone. Type your password to confirm.</p><input type="password" id="del-pass" autocomplete="current-password" maxlength="72">`,
    actions:[{label:'Keep my account', primary:true}, {label:'Delete forever', onClick:async () => {
      const pw = $('#del-pass').value; if(!pw) return toast('Enter your password to delete');
      try{ await api('DELETE', '/api/account', {password:pw}); wipeProgress(); setAccount(null); toast('Account deleted'); setTimeout(() => location.reload(), 600); }
      catch(x){ toast(x.msg || 'Could not delete the account'); }
    }}]});
  setTimeout(() => { const i = $('#del-pass'); if(i) i.focus(); }, 80);
}

/* ---------- Cloud save ----------
   Everything in SYNC_KEYS is your progress. It is copied to your account in the background, and loaded back when you sign in elsewhere.
   fdh-sync remembers what the server held the last time we talked: {name, at (server time of that save), hash (of our copy)}. With it we can tell
   "nothing changed" from "another device saved" from "both changed" (which asks you). */
const SYNC_KEYS = ['fdh-ach', 'fdh-life', 'fdh-profile', 'fdh-skins', 'fdh-stats', 'fdh-tasks', 'fdh-tut', 'fdh-tut-run'];
let cloudReady = false, cloudPaused = false, cloudBusy = false, cloudMeta = null;
try{ cloudMeta = JSON.parse(localStorage.getItem('fdh-sync') || 'null'); }catch(e){}
const metaOK = () => !!(cloudMeta && ACCT && cloudMeta.name === ACCT.name);
function setMeta(m){ cloudMeta = m; try{ if(m) localStorage.setItem('fdh-sync', JSON.stringify(m)); else localStorage.removeItem('fdh-sync'); }catch(e){} }
function snapshot(){ const o = {}; SYNC_KEYS.forEach(k => { try{ const v = localStorage.getItem(k); if(v !== null) o[k] = v; }catch(e){} }); return o; }
function hashOf(o){ const s = SYNC_KEYS.map(k => k + '=' + (o[k] || '')).join('\n'); let h = 5381; for(let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return h + ':' + s.length; }
function summary(o){                                          // a quick description of a save, for the "which one?" question
  const j = k => { try{ return JSON.parse(o[k] || '{}') || {}; }catch(e){ return {}; } };
  const life = j('fdh-life'), xp = life.xp || 0, own = (j('fdh-skins').own || []).filter(id => !String(id).startsWith('c_')).length, ach = Object.keys(j('fdh-ach')).length;
  return {coins:life.coins || 0, games:life.games || 0, xp, level:levelOf(xp), skins:own, ach, has:!!((life.games || 0) || xp || (life.coins || 0) || own || ach > 3)};
}
const describe = (sm, when) => `Level ${sm.level}, ${fmt(sm.coins)} coins, ${sm.games} games, ${sm.ach} achievements${when ? ` (saved ${new Date(when).toLocaleString([], {month:'short', day:'numeric', hour:'numeric', minute:'2-digit'})})` : ''}`;
function wipeProgress(){                                       // clears this device's progress (settings like volume stay). __nuked stops the game re-saving over it.
  window.__nuked = true; setMeta(null);
  try{ Object.keys(localStorage).filter(k => SYNC_KEYS.includes(k) || k === 'fdh-run' || k === 'fdh-sandbox' || k.startsWith('fdh-opt-')).forEach(k => localStorage.removeItem(k)); }catch(e){}
}
function setCloudNote(t){ const el = $('#cloud-state'); if(el) el.textContent = t; }

/* Send our progress up. Returns true when the server has exactly what we have. */
async function cloudPush(force){
  if(!ACCT || window.__nuked || cloudBusy || cloudPaused || (!cloudReady && !force)) return false;
  const snap = snapshot(), h = hashOf(snap);
  if(metaOK() && cloudMeta.hash === h && !force) return true;
  cloudBusy = true;
  try{
    const r = await api('PUT', '/api/save', {data:snap, base:metaOK() ? cloudMeta.at : null, force:!!force});
    setMeta({name:ACCT.name, at:r.updated, hash:h}); setCloudNote('Saved to your account'); return true;
  }catch(x){
    if(x && x.status === 409){ cloudBusy = false; cloudReconcile(); return false; }          // another device saved in between: sort it out properly
    setCloudNote('Could not reach the server. Will retry.'); return false;
  }finally{ cloudBusy = false; }
}

function applyCloud(cloud){                                   // replace this device's progress with the cloud copy, then restart the game so it reads it
  window.__nuked = true;
  try{ SYNC_KEYS.forEach(k => localStorage.removeItem(k)); Object.keys(cloud.data).forEach(k => { if(SYNC_KEYS.includes(k)) localStorage.setItem(k, cloud.data[k]); }); }catch(e){}
  setMeta({name:ACCT.name, at:cloud.updated, hash:hashOf(cloud.data)}); toast('Loaded your saved progress'); setTimeout(() => location.reload(), 500);
}
function askWhich(cloud, local){
  const cs = summary(cloud.data), ls = summary(local); cloudPaused = true;
  openModal({title:'Which progress do you want?', body:`<p>Your account already has a save, and this device has different progress.</p><p><b>Account save:</b><br>${describe(cs, cloud.updated)}</p><p><b>This device:</b><br>${describe(ls)}</p><p class="help">Choosing this device replaces the account save.</p>`,
    onCancel:() => { toast('Cloud saving is paused until you reopen the game'); },
    actions:[{label:'Use account save', primary:true, onClick:() => { cloudPaused = false; applyCloud(cloud); }}, {label:'Use this device', onClick:async () => { cloudPaused = false; cloudReady = true; const ok = await cloudPush(true); toast(ok ? 'Account save replaced' : 'Could not save. Will retry.'); }}]});
}
/* Compare this device with the account's save and decide what to do. Runs at startup, after signing in, and when you come back to the game. */
async function cloudReconcile(){
  if(!ACCT || window.__nuked) return;
  let cloud; try{ cloud = (await api('GET', '/api/save')).save; }catch(x){ if(x && x.status === 401) return; setCloudNote('Could not reach the server. Will retry.'); return; }
  const local = snapshot(), lh = hashOf(local), ls = summary(local);
  if(!cloud){ cloudReady = true; if(ls.has) await cloudPush(true); else setCloudNote('Saved to your account'); return; }
  const same = metaOK() && new Date(cloudMeta.at).getTime() === new Date(cloud.updated).getTime();
  if(same){ cloudReady = true; setCloudNote('Saved to your account'); return cloudPush(); }                         // in step: just keep uploading changes
  if(hashOf(cloud.data) === lh){ setMeta({name:ACCT.name, at:cloud.updated, hash:lh}); cloudReady = true; setCloudNote('Saved to your account'); return; }
  const changed = !metaOK() || cloudMeta.hash !== lh;
  if(!ls.has || (metaOK() && !changed)) return applyCloud(cloud);                                                  // this device had nothing new: take the account's progress
  askWhich(cloud, local);                                                                                          // both sides changed: ask
}
setInterval(() => { if(ACCT && cloudReady) cloudPush(); }, 12000);
document.addEventListener('visibilitychange', () => {
  if(!ACCT) return;
  if(document.hidden){ cloudPush(); }
  else if(HUB.includes(document.documentElement.dataset.scr) && !cloudPaused) cloudReconcile();                    // never reload in the middle of a game
});

/* ---- the sign-in / create-account screen ---- */
let authMode = 'login', authBusy = false;
function openAuth(mode){ authMode = mode; $('#auth-form').reset(); authRender(); $('#auth-err').textContent = ''; show('screen-auth'); setTimeout(() => $('#auth-user').focus(), 80); }
function authRender(){
  const reg = authMode === 'register';
  $$('#auth-tabs button').forEach(b => { const on = b.dataset.m === authMode; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  $('#auth-pass2-wrap').hidden = !reg; $('#auth-rules').hidden = !reg; $('#auth-go').textContent = reg ? 'Create account' : 'Sign in';
  $('#auth-pass').autocomplete = reg ? 'new-password' : 'current-password';
}
function authCheck(u, p, p2){                                 // same rules as the server, so mistakes are caught instantly (the server re-checks everything)
  if(!/^[A-Za-z][A-Za-z0-9_]{2,13}$/.test(u)) return 'Usernames are 3 to 14 characters: letters, numbers and underscores, starting with a letter.';
  if(p.length < 8) return 'Passwords need at least 8 characters.';
  if(p !== p2) return 'The two passwords do not match.';
  return '';
}
$('#auth-tabs').addEventListener('click', e => { const b = e.target.closest('button'); if(!b || authBusy) return; sfx('tick'); authMode = b.dataset.m; authRender(); $('#auth-err').textContent = ''; });
$('#auth-show').addEventListener('change', e => { $('#auth-pass').type = $('#auth-pass2').type = e.target.checked ? 'text' : 'password'; });
$('#auth-form').addEventListener('submit', async e => {
  e.preventDefault(); if(authBusy) return;
  const u = $('#auth-user').value.trim(), p = $('#auth-pass').value, reg = authMode === 'register', err = $('#auth-err');
  const bad = reg ? authCheck(u, p, $('#auth-pass2').value) : (!u || !p ? 'Enter your username and password.' : '');
  if(bad){ err.textContent = bad; sfx('back'); return; }
  authBusy = true; err.textContent = ''; const go = $('#auth-go'); go.disabled = true; go.textContent = 'Working...';
  const slow = setTimeout(() => { err.textContent = 'Waking the server up. The first try can take up to a minute...'; }, 4000);
  try{
    const r = await api('POST', reg ? '/api/register' : '/api/login', {username:u, password:p});
    setAccount({token:r.token, name:r.user.name, admin:r.user.admin}); sfx('achieve'); toast(reg ? `Welcome, ${r.user.name}!` : `Signed in as ${r.user.name}`);
    $('#auth-form').reset(); show('screen-user'); cloudReady = false; cloudPaused = false; await cloudReconcile();
  }catch(x){ err.textContent = x.msg || 'Something went wrong.'; sfx('back'); }
  finally{ clearTimeout(slow); authBusy = false; go.disabled = false; authRender(); }
});

/* ---- the buttons on the Player tab ---- */
$('#acct-box').addEventListener('click', e => {
  const b = e.target.closest('[data-ac]'); if(!b) return; sfx('nav'); const a = b.dataset.ac;
  if(a === 'login' || a === 'register') openAuth(a); else if(a === 'out') signOut(); else if(a === 'del') deleteAccount(); else if(a === 'dev' && ACCT && ACCT.admin) devOpen();
});

/* ---- Online: open to everyone, but it needs an account ---- */
$('#btn-online').addEventListener('click', () => {
  sfx('nav');
  if(ACCT) return openModal({title:'Online', body:`<p>You are signed in as <b>${esc(ACCT.name)}</b>. Online game modes are being built next, so there is nothing to join just yet.</p>`, actions:[{label:'OK', primary:true}]});
  openModal({title:'Create an account', body:'<p>Online play needs an account. It is free and only takes a moment.</p><p>Tap the button and we will take you to the Player tab.</p>', onCancel:() => {},
    actions:[{label:'Not now'}, {label:'Go to Player tab', primary:true, onClick:() => { show('screen-user'); const box = $('#acct-box'); box.classList.remove('flash'); void box.offsetWidth; box.classList.add('flash'); }}]});
});

/* ---- on startup: check the saved login is still good (never sign out just because the server is asleep or offline), then line the cloud save up ---- */
applyAccount();
if(ACCT) api('GET', '/api/me')
  .then(r => { if(r.user.name !== ACCT.name || r.user.admin !== ACCT.admin){ ACCT.name = r.user.name; ACCT.admin = r.user.admin; setAccount(ACCT); } return cloudReconcile(); })
  .catch(x => { if(x && x.status === 401){ setAccount(null); setMeta(null); toast('Please sign in again'); } });
