"use strict";
/* ---------- Graphics quality: detect the device, then keep it honest by measuring ----------
   Three tiers. HIGH: shader backdrops at full speed. MEDIUM: shaders at lower resolution and 30 fps. LOW: picture backdrops and lighter effects.
   "Auto" starts from what the device reports (GPU name, cores, memory, phone or not), then watches the real frame rate of the shader backdrop
   and steps down if it struggles. The result is remembered, so the next visit starts at the right tier. */
const TIERS = ['high', 'medium', 'low'];
const Q = {tier:'high', why:'', bench:null};
function detectTier(){
  const cores = navigator.hardwareConcurrency || 8, mem = navigator.deviceMemory || 8;
  const phone = (window.matchMedia && matchMedia('(pointer:coarse)').matches) || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  let gpu = '';
  try{
    const c = document.createElement('canvas'), g = c.getContext('webgl');
    if(!g) return {tier:'low', why:'no WebGL support'};
    const x = g.getExtension('WEBGL_debug_renderer_info'); gpu = x ? String(g.getParameter(x.UNMASKED_RENDERER_WEBGL)) : '';
    const lose = g.getExtension('WEBGL_lose_context'); if(lose) lose.loseContext();
  }catch(e){ return {tier:'low', why:'no WebGL support'}; }
  if(/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return {tier:'low', why:'software graphics'};
  if(cores <= 2 || mem <= 2) return {tier:'low', why:'a low-power device'};
  if(phone) return {tier:'medium', why: cores <= 4 || mem <= 3 ? 'a modest phone' : 'a phone'};
  if(cores <= 4 || mem <= 4) return {tier:'medium', why:'a modest computer'};
  return {tier:'high', why:'a capable device'};
}
function loadTier(){
  let saved = null; try{ saved = JSON.parse(localStorage.getItem('fdh-tier') || 'null'); }catch(e){}
  const d = detectTier();
  // a remembered downgrade (from measuring) wins over the guess, but only for 12 hours: a hot phone cools down
  if(saved && Date.now() - (saved.t || 0) < 12*3600*1000 && TIERS.indexOf(saved.tier) > TIERS.indexOf(d.tier)) return {tier:saved.tier, why:'measured speed on this device'};
  return d;
}
function applyQuality(){
  if(Q.lastSetting && Q.lastSetting !== 'auto' && settings.quality === 'auto'){       // choosing Auto again re-detects from scratch
    try{ localStorage.removeItem('fdh-tier'); }catch(e){} Q.auto = detectTier();
  }
  Q.lastSetting = settings.quality;
  const want = settings.quality === 'auto' ? Q.auto.tier : settings.quality, prev = Q.tier;
  Q.tier = want; Q.why = settings.quality === 'auto' ? Q.auto.why : 'chosen by you';
  if(want === 'low'){ LOW = true; document.documentElement.dataset.perf = 'low'; }
  else if(settings.quality !== 'auto'){ LOW = false; delete document.documentElement.dataset.perf; }   // an explicit High or Medium overrides the light-effects mode
  if(want === 'high') delete document.documentElement.dataset.blur; else document.documentElement.dataset.blur = 'off';   // no live blur over a moving backdrop below High
  const help = $('#quality-help');
  if(help) help.textContent = (settings.quality === 'auto' ? `Auto picked ${want} for ${Q.auto.why}. ` : '') +
    ({high:'Shader backgrounds at full detail and speed.', medium:'Shader backgrounds at lower detail and 30 fps.', low:'Picture backgrounds and lighter effects. Easiest on the battery.'})[want];
  if(prev !== want){ try{ fxResize(); }catch(e){} }
}
Q.auto = loadTier();
// Measure: while a shader backdrop is animating, average the real frame time. If it is slow, step down one tier and remember it.
function qualityWatch(now){
  if(settings.quality !== 'auto' || Q.tier === 'low' || !fx.pat || fx.tr || document.hidden || !settings.motion || !settings.bgAnim) { Q.bench = null; return; }
  const b = Q.bench || (Q.bench = {n:0, sum:0, last:now, start:now, slow:0});
  const dt = now - b.last; b.last = now;
  if(now - b.start < 2800 || dt > 250) { if(dt > 250) b.start = now; return; }       // let the intro and start-up settle; ignore tab switches
  if(vfxLive || PART.length || !$('#modal').hidden) return;                           // explosions and dialogs are not the backdrop's fault: do not count those frames
  b.n++; b.sum += dt;
  if(b.n >= 120){
    const avg = b.sum / b.n; b.slow = avg > 26 ? b.slow + 1 : 0; b.n = 0; b.sum = 0;  // two slow windows in a row, so one hiccup never downgrades you
    if(b.slow >= 2){ Q.bench = null;                                                  // slower than about 38 fps, twice
      const next = TIERS[Math.min(2, TIERS.indexOf(Q.auto.tier) + 1)];
      Q.auto = {tier:next, why:'measured speed on this device'};
      try{ localStorage.setItem('fdh-tier', JSON.stringify({tier:next, t:Date.now()})); }catch(e){}
      applyQuality(); updateMusic();                                                  // updateMusic re-runs the background choice
    }
  }
}
const QPX = {high:3, medium:5, low:6}, QGAP = {high:0, medium:32, low:66};
