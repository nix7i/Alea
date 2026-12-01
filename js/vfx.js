"use strict";
/* =====================================================================
   VFX: sprite-sheet effects, glow particles, drifting dust, tap ripples, parallax
   Sheets come from the PVFX Foundry and Brackeys packs (CC0). VFX_DEF lists each sheet's frame size and per-frame timings.
   ===================================================================== */
let vfxLive = 0;
const ctr = el => { const r = el.getBoundingClientRect(); return {x: r.left + r.width/2, y: r.top + r.height/2, w: r.width, h: r.height, top: r.top, bottom: r.bottom}; };

// Plays one sheet once at screen position (x, y). o: scale (screen px per sprite px), add (glow blend), delay, speed, bottom (anchor at feet), rot.
function vfx(name, x, y, o = {}){
  const d = VFX_DEF[name]; if(!d || !settings.motion || vfxLive > (LOW ? 10 : 24) && !o.force) return;
  const s = o.scale || 3, sp = o.speed || 1, el = document.createElement('div');
  el.className = 'vfx' + (o.add && !LOW ? ' add' : '');
  el.style.cssText = `left:${x - FR.x}px;top:${y - FR.y}px;width:${d.fw*s}px;height:${d.fh*s}px;visibility:hidden;translate:-50% ${o.bottom ? '-92%' : '-50%'};` +
    `background-image:url(${assetURL('vfx/' + name + '.png')});background-size:${d.w*s}px ${d.h*s}px;` + (o.rot ? `rotate:${o.rot}deg;` : '');
  let host = document.body;
  if(o.under){                                     // behind-the-dice layer: convert screen coords to table coords
    const u = $('#under'), t = u && u.parentElement;
    if(u && t && !t.closest('[hidden]')){ const tr = t.getBoundingClientRect(); host = u; el.style.left = (x - tr.left) + 'px'; el.style.top = (y - tr.top) + 'px'; }
  }
  host.appendChild(el); vfxLive++;
  const ends = []; let acc = 0; d.d.forEach(ms => { acc += ms/sp; ends.push(acc); });   // each frame keeps its own duration
  const t0 = performance.now() + (o.delay || 0); let shown = -1;
  const tick = now => {
    const t = now - t0;
    if(t >= acc){ el.remove(); vfxLive--; return; }
    if(t >= 0){
      const i = ends.findIndex(e => t < e);
      if(i !== shown){ shown = i; el.style.backgroundPosition = `${-(i % d.cols)*d.fw*s}px ${-Math.floor(i / d.cols)*d.fh*s}px`; el.style.visibility = 'visible'; }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* Glow particles: soft white textures tinted gold / blue / red and drawn additively on one canvas. */
const PART = [], TEX = {}, TINT = {};
let partCv = null, partCx = null, partRaf = 0, partLast = 0;
function texImg(name){ if(!TEX[name]){ const im = new Image(); im.src = assetURL('vfx/' + name + '.png'); TEX[name] = im; } return TEX[name]; }
function tinted(name, color){
  const k = name + color; if(TINT[k]) return TINT[k];
  const im = texImg(name); if(!im.complete || !im.naturalWidth) return null;
  const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  return TINT[k] = c;
}
function sizePart(){ if(!partCv) return; partCv.width = FR.w; partCv.height = FR.h; }
function sparks(x, y, n, tex, color, o = {}){
  if(!settings.motion) return;
  x -= FR.x; y -= FR.y;
  if(!partCv){ partCv = document.createElement('canvas'); partCv.id = 'parts'; document.body.appendChild(partCv); partCx = partCv.getContext('2d'); sizePart(); addEventListener('resize', sizePart); }
  n = LOW ? Math.ceil(n/2) : n;
  for(let i = 0; i < n; i++){
    const a = o.up ? -Math.PI/2 + (rng()-.5)*1.7 : rng()*Math.PI*2, v = (o.speed || 260) * (.35 + rng()*.85);
    PART.push({x, y, vx: Math.cos(a)*v, vy: Math.sin(a)*v, g: o.g === undefined ? 480 : o.g, t: 0, life: (o.life || .85) * (.7 + rng()*.6),
      s: (o.size || 30) * (.6 + rng()*.9), tex, color, rot: rng()*6.28, vr: (rng()-.5)*7});
  }
  if(!partRaf){ partLast = performance.now(); partRaf = requestAnimationFrame(partStep); }
}
function partStep(now){
  const dt = Math.min(.05, (now - partLast)/1000); partLast = now;
  partCx.clearRect(0, 0, partCv.width, partCv.height); partCx.globalCompositeOperation = 'lighter';
  for(let i = PART.length - 1; i >= 0; i--){
    const p = PART[i]; p.t += dt;
    if(p.t >= p.life){ PART.splice(i, 1); continue; }
    p.vy += p.g*dt; p.vx *= .985; p.x += p.vx*dt; p.y += p.vy*dt; p.rot += p.vr*dt;
    const img = tinted(p.tex, p.color); if(!img) continue;
    const k = p.t/p.life, sc = p.s * (1 - k*.5);
    partCx.globalAlpha = Math.max(0, 1 - k*k);
    partCx.save(); partCx.translate(p.x, p.y); partCx.rotate(p.rot); partCx.drawImage(img, -sc/2, -sc/2, sc, sc); partCx.restore();
  }
  partCx.globalAlpha = 1;
  partRaf = PART.length ? requestAnimationFrame(partStep) : 0;
  if(!PART.length) partCx.clearRect(0, 0, partCv.width, partCv.height);
}

/* Reusable effect recipes, called from the game loops. */
const GOLD = '#ffc83a', BLUE = '#35b6ff', RED = '#ff4c40', WHITE = '#fff4d6';
function fxScore(el){ const c = ctr(el); vfx('star', c.x, c.y, {scale: 3.4}); sparks(c.x, c.y, 10, 'p_spark', GOLD, {speed: 230, size: 26}); }
function fxHotDice(el){
  const c = ctr(el); vfx('phoenix', c.x, c.y + 24, {scale: 3.4, add: true}); vfx('starburst', c.x, c.y, {scale: 2.6, add: true, delay: 120});
  sparks(c.x, c.y, 26, 'p_flare', GOLD, {speed: 340, size: 42, up: true, g: 360}); sparks(c.x, c.y, 14, 'p_circle', RED, {speed: 260, size: 30});
}
function fxReroll(el){ const c = ctr(el); vfx('vortex', c.x, c.y, {scale: 2.2, add: true}); vfx('arcane', c.x, c.y, {scale: 3.4, add: true, delay: 200}); sparks(c.x, c.y, 12, 'p_magic', BLUE, {speed: 200, g: 0}); }
function fxBank(card, amount){
  if(!card) return; const c = ctr(card), d = FX.until - performance.now();
  const wait = Math.max(0, d) + 50, n = amount >= 1000 ? 4 : 2;
  for(let i = 0; i < n; i++) vfx('coin', c.x + (i-(n-1)/2)*34, c.y - 10, {scale: 3, delay: wait + i*110});
  setTimeout(() => sparks(c.x, c.y, 16, 'p_spark', GOLD, {speed: 260, up: true, size: 28}), wait);
  if(amount >= 2000) vfx('levelup', c.x, c.y - 30, {scale: 3, add: true, delay: wait});
}
function fxBust(el){
  const c = ctr(el); vfx('blast', c.x, c.y, {scale: 2.8, add: true}); vfx('boom', c.x, c.y + 10, {scale: 4.4, delay: 60});
  sparks(c.x, c.y, 18, 'p_circle', RED, {speed: 300, g: 620, size: 24});
}
function fxWin(){
  for(let i = 0; i < 6; i++) vfx('firework', FR.x + FR.w*(.15 + rng()*.7), FR.y + FR.h*(.18 + rng()*.35), {scale: 5, add: true, delay: i*260});
  vfx('levelup', FR.x + FR.w/2, FR.y + FR.h*.45, {scale: 6, add: true, delay: 150});
  sparks(FR.x + FR.w/2, FR.y + FR.h*.5, 40, 'p_flare', GOLD, {speed: 420, size: 46, up: true, g: 420, life: 1.3});
}

/* Tap ripple: a little pixel ring wherever you touch. */
document.addEventListener('pointerdown', e => { if(settings.motion && e.isPrimary) vfx('ripple', e.clientX, e.clientY, {scale: 2.6, add: true, speed: 1.2}); }, {passive: true});

/* Glints: every so often a sparkle crosses a foil (hot or three-of-a-kind) die and a letter of the wordmark. */
setInterval(() => {
  if(!settings.motion || document.hidden || LOW && rng() < .5) return;
  const foil = $$('#dice-row .die.foil'), game = !$('#screen-game').hidden;
  if(game && foil.length){ const c = ctr(foil[Math.floor(rng()*foil.length)]); vfx('glint', c.x + (rng()-.5)*c.w*.5, c.y + (rng()-.5)*c.h*.5, {scale: 1.8, add: true}); }
  else if(!$('#screen-menu').hidden){ const L = $$('.logo span'); if(L.length){ const c = ctr(L[Math.floor(rng()*L.length)]); vfx('glint', c.x + (rng()-.5)*c.w*.6, c.y + (rng()-.5)*c.h*.6, {scale: 2.2, add: true}); } }
}, 3200);

/* (Background parallax and ambient dust were removed: the background stays still and the screen stays clean.) */
