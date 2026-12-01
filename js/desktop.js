"use strict";
/* ---------- Desktop immersion ----------
   On a wide window the game stays a phone-sized column, but the space around it comes alive:
   1) STAGE   a soft, blurred copy of the current backdrop fills the whole window and flashes in the colour of what just happened
   2) SIDE    a "Today" card (coins and daily tasks) on the left, "This session" and the keyboard keys on the right
   3) KEYS    Space rolls, B banks, 1 to 6 pick dice, and so on, so a mouse hand is never needed for the core loop
   Everything here is cosmetic and sits OUTSIDE the phone frame, so the phone layout is untouched. Phones never see any of it. */

var WIDE = matchMedia('(min-width:560px)');
var SESSION = {rolls:0, banked:0, best:0, hot:0, busts:0, wins:0, games:0};     // this visit only, resets on reload
var STAGE = {el:null, cv:null, ctx:null, last:0};

function stageInit(){
  const el = document.createElement('div'); el.id = 'stage'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<canvas width="64" height="36"></canvas><div class="pulse"></div>';
  document.documentElement.appendChild(el);
  STAGE.el = el; STAGE.cv = el.querySelector('canvas'); STAGE.ctx = STAGE.cv.getContext('2d');
  const side = (id, cls) => { const s = document.createElement('aside'); s.id = id; s.className = 'side ' + cls; s.setAttribute('aria-hidden', 'true'); document.documentElement.appendChild(s); return s; };
  STAGE.left = side('side-l', 'left'); STAGE.right = side('side-r', 'right');
  stageResize(); addEventListener('resize', stageResize);
  // when the backdrop is a picture instead of a shader, copy that picture (blurred by CSS) instead
  const bg = $('#bg'); new MutationObserver(stageSync).observe(bg, {attributes:true, subtree:true, attributeFilter:['style', 'hidden']});
  stageSync();
}
function stageResize(){ if(!STAGE.cv) return; STAGE.cv.height = Math.max(24, Math.round(64 * innerHeight / Math.max(1, innerWidth))); STAGE.last = 0; }
function stageSync(){
  const bg = $('#bg'), img = bg.style.backgroundImage, usingFx = !!(fx.cv && !fx.cv.hidden && !bg.hidden);
  STAGE.el.classList.toggle('pic', !usingFx && !bg.hidden && !!img && img !== 'none');
  STAGE.el.style.backgroundImage = usingFx ? 'none' : (img || 'none');
}
// Called by the shader loop after each backdrop frame. Draws a tiny copy (soft on purpose), as often as the device can afford.
function stageMirror(force){
  if(!WIDE.matches || !STAGE.ctx || !fx.cv || fx.cv.hidden) return;
  const now = performance.now(), gap = force ? 400 : ({high:70, medium:280, low:1500}[Q.tier] || 280);
  if(now - STAGE.last < gap) return; STAGE.last = now;
  const s = fx.cv, c = STAGE.cv, wa = c.width / c.height, sa = s.width / s.height;
  let sw = s.width, sh = s.height; if(sa > wa) sw = sh * wa; else sh = sw / wa;               // crop the phone-shaped image to the window's shape
  try{ STAGE.ctx.drawImage(s, (s.width - sw) / 2, (s.height - sh) / 2, sw, sh, 0, 0, c.width, c.height); }catch(e){}
}
// A soft flash of colour around the phone: gold for a bank, red for a bust ...
function stagePulse(color, power){
  if(!WIDE.matches || !STAGE.el || !settings.motion) return;
  const p = STAGE.el.querySelector('.pulse'); p.style.setProperty('--pc', color);
  try{ p.getAnimations().forEach(a => a.cancel()); p.animate([{opacity:Math.min(1, power)}, {opacity:0}], {duration:950, easing:'ease-out'}); }catch(e){}
}
const PULSE = {gold:'255,196,60', red:'255,70,60', orange:'255,140,40', violet:'170,110,255', green:'90,220,140'};

// Tracker hook (called at the end of track()): updates the session numbers and picks a pulse colour.
function deskEvent(name, d){
  switch(name){
    case 'roll': SESSION.rolls++; break;
    case 'pigroll': SESSION.rolls++; break;
    case 'bank': SESSION.banked += d.amount; SESSION.best = Math.max(SESSION.best, d.amount); if(d.amount >= 1000) stagePulse(PULSE.gold, .35 + Math.min(.5, d.amount / 8000)); break;
    case 'pigbank': SESSION.banked += d.amount; if(d.amount >= 15) stagePulse(PULSE.gold, .3 + Math.min(.4, d.amount / 80)); break;
    case 'hot': SESSION.hot++; stagePulse(PULSE.orange, .6); break;
    case 'bust': SESSION.busts++; stagePulse(PULSE.red, d.lost >= 1000 ? .7 : .4); break;
    case 'pigbust': SESSION.busts++; stagePulse(PULSE.red, .4); break;
    case 'game': SESSION.games++; if(d.won){ SESSION.wins++; stagePulse(PULSE.gold, .9); } break;
    case 'round': stagePulse(PULSE.gold, .8); break;
  }
  renderSide();
}

/* ---- side cards ---- */
var sideQueued = false;
function renderSide(){
  if(sideQueued || !STAGE || !STAGE.left || !WIDE.matches) return; sideQueued = true;
  requestAnimationFrame(() => { sideQueued = false; drawSide(); });
}
function drawSide(){
  const tasks = (T.d || []).map(t => {
    const done = t.prog >= t.n, pc = Math.round(Math.min(1, t.prog / t.n) * 100);
    return `<div class="sd-task${t.claimed ? ' claimed' : done ? ' done' : ''}"><span>${esc(t.text)}</span><div class="bar"><i style="width:${pc}%"></i></div>
      <small>${t.claimed ? 'Claimed' : done ? 'Ready to claim' : `${fmt(Math.min(t.n, Math.floor(t.prog)))} / ${fmt(t.n)}`}</small></div>`;
  }).join('');
  const wdone = (T.w || []).filter(t => t.claimed).length;
  STAGE.left.innerHTML = `<h4>Today</h4><div class="sd-coins"><i class="coin"></i><b>${fmt(L.coins)}</b><span>coins</span></div>${tasks}
    <p class="sd-foot">Weekly: ${wdone} of ${(T.w || []).length} done${claimable() ? ' · something to claim' : ''}</p>`;
  const row = (n, t) => `<div><b>${n}</b><span>${t}</span></div>`;
  STAGE.right.innerHTML = `<h4>This session</h4><div class="sd-grid">${row(fmt(SESSION.rolls), 'Rolls')}${row(fmt(SESSION.banked), 'Banked')}${row(fmt(SESSION.best), 'Best bank')}${row(SESSION.hot, 'Hot dice')}${row(SESSION.busts, 'Busts')}${row(SESSION.wins + '/' + SESSION.games, 'Wins')}</div>
    <p class="sd-foot">Win streak: <b>${stats.streak}</b> · best ${stats.bestStreak}</p>
    <h4>Keys</h4><div class="sd-keys">
    <div><kbd>Space</kbd><span>Roll / keep</span></div><div><kbd>B</kbd><span>Bank</span></div><div><kbd>A</kbd><span>Take all scoring</span></div>
    <div><kbd>1</kbd>-<kbd>6</kbd><span>Pick a die</span></div><div><kbd>R</kbd><span>Rules</span></div><div><kbd>&larr;</kbd><kbd>&rarr;</kbd><span>Switch tabs</span></div>
    <div><kbd>Esc</kbd><span>Back</span></div><div><kbd>F</kbd><span>Fullscreen</span></div></div>`;
}

/* ---- keyboard ---- */
function toggleFullscreen(){
  try{ if(document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); }catch(e){}
}
document.addEventListener('keydown', e => {
  if(e.ctrlKey || e.metaKey || e.altKey) return;
  if(/^(INPUT|TEXTAREA|SELECT|BUTTON|SUMMARY|A)$/.test(e.target.tagName)) return;      // let focused controls behave normally
  const k = e.key, modalOpen = !$('#modal').hidden, inGame = !$('#screen-game').hidden && G;
  if(k === 'f' || k === 'F'){ toggleFullscreen(); return; }
  if(modalOpen || !$('#tut').hidden) return;
  if(inGame){
    const sel = G.mode === 'tenk' && G.s.turn && G.s.turn.phase === 'select';
    if(k === ' ' || k === 'Enter'){ e.preventDefault(); const b = $('#btn-primary'); if(!b.disabled) b.click(); }
    else if((k === 'b' || k === 'B') && !sel){ const b = $('#btn-secondary'); if(!b.disabled) b.click(); }
    else if((k === 'a' || k === 'A') && sel){ const b = $('#btn-secondary'); if(!b.disabled) b.click(); }
    else if(/^[1-6]$/.test(k)){ const d = $$('#dice-row .die.tap').find(x => +x.dataset.i === +k - 1); if(d) d.click(); }
    else if(k === 'r' || k === 'R') $('#g-rules').click();
    return;
  }
  const cur = $$('.screen').find(s => !s.hidden), idx = cur ? HUB.indexOf(cur.id) : -1;
  if(idx >= 0 && (k === 'ArrowLeft' || k === 'ArrowRight')){ const n = HUB[idx + (k === 'ArrowRight' ? 1 : -1)]; if(n){ sfx('nav'); show(n); } }
  else if(k === 'Escape' && cur){ const back = $('.top .btn[data-go]', cur) || $('#run-back', cur); if(back && !back.hidden) back.click(); }
});
// clicking the Today card jumps to Tasks (only between games)
document.addEventListener('click', e => { if(e.target.closest && e.target.closest('#side-l') && !G){ sfx('nav'); show('screen-tasks'); } });

stageInit(); renderSide();
