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
       <div class="acct-btns"><button type="button" class="btn small" data-ac="out">Sign out</button>${ACCT.admin ? '<button type="button" class="btn small primary" data-ac="dev">Dev panel</button>' : ''}</div>`
    : `<div class="acct-btns"><button type="button" class="btn small" data-ac="login">Sign in</button><button type="button" class="btn small primary" data-ac="register">Create account</button></div>
       <span class="help">An account is needed for Online. Offline play never needs one.</span>`;
}
function setAccount(a){
  if(a && !ACCT) settings.prevName = settings.name;                                     // remember the offline name so signing out can give it back
  if(!a && ACCT && typeof settings.prevName === 'string'){ settings.name = settings.prevName; delete settings.prevName; saveJSON('fdh-settings', settings); }
  ACCT = a; try{ if(a) localStorage.setItem('fdh-acct', JSON.stringify(a)); else localStorage.removeItem('fdh-acct'); }catch(e){} applyAccount();
}
function signOut(){
  openModal({title:'Sign out?', body:'<p>You can sign back in any time. Your progress on this device stays here.</p>', actions:[{label:'Stay signed in'}, {label:'Sign out', primary:true, onClick:() => { setAccount(null); toast('Signed out'); }}]});
}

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
    $('#auth-form').reset(); show('screen-user');
  }catch(x){ err.textContent = x.msg || 'Something went wrong.'; sfx('back'); }
  finally{ clearTimeout(slow); authBusy = false; go.disabled = false; authRender(); }
});

/* ---- the buttons on the Player tab ---- */
$('#acct-box').addEventListener('click', e => {
  const b = e.target.closest('[data-ac]'); if(!b) return; sfx('nav'); const a = b.dataset.ac;
  if(a === 'login' || a === 'register') openAuth(a); else if(a === 'out') signOut(); else if(a === 'dev' && ACCT && ACCT.admin) devOpen();
});

/* ---- Online: open to everyone, but it needs an account ---- */
$('#btn-online').addEventListener('click', () => {
  sfx('nav');
  if(ACCT) return openModal({title:'Online', body:`<p>You are signed in as <b>${esc(ACCT.name)}</b>. Online game modes are being built next, so there is nothing to join just yet.</p>`, actions:[{label:'OK', primary:true}]});
  openModal({title:'Create an account', body:'<p>Online play needs an account. It is free and only takes a moment.</p><p>Tap the button and we will take you to the Player tab.</p>', onCancel:() => {},
    actions:[{label:'Not now'}, {label:'Go to Player tab', primary:true, onClick:() => { show('screen-user'); const box = $('#acct-box'); box.classList.remove('flash'); void box.offsetWidth; box.classList.add('flash'); }}]});
});

/* ---- on startup: quietly check the saved login is still good (never sign out just because the server is asleep or offline) ---- */
applyAccount();
if(ACCT) api('GET', '/api/me').then(r => { if(r.user.name !== ACCT.name || r.user.admin !== ACCT.admin){ ACCT.name = r.user.name; ACCT.admin = r.user.admin; setAccount(ACCT); } })
  .catch(x => { if(x && x.status === 401){ setAccount(null); toast('Please sign in again'); } });
