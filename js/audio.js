"use strict";
/* ---------- 3. Audio: sound effects, music and animated backgrounds ---------- */
// All audio files live next to this page (audio/sfx, audio/music). Everything goes through the Web Audio API
// so the two volume sliders work on phones too. Browsers only allow sound after a first tap, so setup waits for that.
const icon = (n, cls='') => `<svg class="ico ${cls}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const btnHTML = (n, t) => `${icon(n)}<span>${esc(t)}</span>`;

// Each effect is one or more "layers". A layer picks a random file from f, plays at volume v after d seconds.
const SFX = {
  tick:[{f:['click'],v:.7}], achieve:[{f:['oneup2'],v:.5},{f:['iglass'],v:.35,d:.05}],           nav:[{f:['nav'],v:.7}],            back:[{f:['back'],v:.7}],
  toggle:[{f:['toggle'],v:.7}],        pick:[{f:['pick'],v:.8}],          open:[{f:['modalopen'],v:.6}],
  close:[{f:['modalclose'],v:.6}],     start:[{f:['shuffle'],v:.8}],      turn:[{f:['slide1','slide2','slide3'],v:.35}],
  land:[{f:['die1','die2','die3','die4'],v:.5},{f:['iw1','iw2','iw3'],v:.35}],   roll:[{f:['throw1','throw2','throw3'],v:1}],   rollone:[{f:['die1','die2','die3','die4'],v:1}],
  reroll:[{f:['grab1','grab2'],v:.9},{f:['tele1','tele2'],v:.5,d:.08}],
  score:[{f:['stack1','stack2','stack3','stack4','stack5','stack6'],v:.85},{f:['coin1','coin2','coin3','coin4'],v:.3,d:.04}],
  bank:[{f:['handle1'],v:.9},{f:['ok2'],v:.5,d:.12},{f:['coin1','coin2','coin3','coin4'],v:.5,d:.2},{f:['ip1','ip2'],v:.25,d:.12}],
  bust:[{f:['err5'],v:.6},{f:['ex_s1','ex_s2'],v:.6},{f:['ipunch'],v:.5}],
  hot:[{f:['pluck2'],v:.8},{f:['blip1','blip2','blip3'],v:.35,d:.05}],
  hotdice:[{f:['shake2'],v:.6},{f:['pow1','pow2','pow3'],v:.65,d:.1},{f:['ex_t1','ex_t2'],v:.4,d:.12},{f:['ibell'],v:.3,d:.25}],
  boom:[{f:['ex_t1','ex_t2','ex_s1','ex_s2','ex_m2'],v:.55}],
  nuke:[{f:['ex_l1'],v:.9},{f:['ex_m1'],v:.7,d:.12},{f:['napalm1'],v:.6,d:.25},{f:['lose1'],v:.6,d:.3}],
  lose:[{f:['lose1'],v:.7},{f:['ex_m2'],v:.3}],
  win:[{f:['oneup1','oneup2'],v:.55},{f:['ex_m1','ex_m2'],v:.45,d:.3},{f:['ex_l1'],v:.35,d:.7},{f:['ok4'],v:.8},{f:['handle5'],v:.9,d:.2},{f:['packopen1'],v:.7,d:.45}]
};
const SFX_FILES = [...new Set(Object.values(SFX).flat().flatMap(l => l.f))];
const MUSIC_FILES = {main:'audio/music/main.mp3', shop:'audio/music/shop.mp3', celestial:'audio/music/celestial.mp3',
                     arcana:'audio/music/arcana.mp3', boss:'audio/music/boss.mp3'};

let actx = null, sfxBus = null, musicBus = null, audioUnlocked = false;
const buffers = {}, loadingFx = {}, mus = {};
let musicWant = null;

function ensureAudio(){
  if(actx) return true;
  try{
    const AC = window.AudioContext || window.webkitAudioContext; if(!AC) return false;
    actx = new AC();
    sfxBus = actx.createGain(); sfxBus.connect(actx.destination);
    musicBus = actx.createGain(); musicBus.connect(actx.destination);
    applyVolumes(); return true;
  }catch(e){ return false; }
}
function applyVolumes(){
  if(!actx) return;
  sfxBus.gain.value   = settings.sound ? settings.sfxVol/100   : 0;
  musicBus.gain.value = settings.music ? settings.musicVol/100 : 0;
}
function loadSfx(id){
  if(buffers[id] || loadingFx[id] || !actx) return;
  loadingFx[id] = true;
  Promise.resolve().then(() => assetBytes(`audio/sfx/${id}.mp3`))
    .then(ab => new Promise((ok, no) => actx.decodeAudioData(ab, ok, no)))
    .then(buf => { buffers[id] = buf; }).catch(() => { loadingFx[id] = false; });
}
function sfx(name){
  if(!settings.sound || !ensureAudio()) return;
  if(actx.state === 'suspended') actx.resume();
  (SFX[name] || []).forEach(l => {
    const id = l.f[Math.floor(rng()*l.f.length)], buf = buffers[id];
    if(!buf){ loadSfx(id); return; }
    const src = actx.createBufferSource(), g = actx.createGain();
    src.buffer = buf; g.gain.value = l.v; src.connect(g); g.connect(sfxBus);
    src.start(actx.currentTime + (l.d || 0));
  });
}

/* Music: five tracks, one <audio> element each, crossfaded with gain nodes. */
function musicNode(name){
  if(mus[name]) return mus[name];
  const el = new Audio(); el.src = assetURL(MUSIC_FILES[name]); el.loop = true; el.preload = 'auto';
  const g = actx.createGain(); g.gain.value = 0;
  actx.createMediaElementSource(el).connect(g); g.connect(musicBus);
  return (mus[name] = {el, g, playing:false});
}
function fadeTo(m, v, secs){
  const now = actx.currentTime; m.g.gain.cancelScheduledValues(now);
  m.g.gain.setValueAtTime(m.g.gain.value, now); m.g.gain.linearRampToValueAtTime(v, now + secs);
}
function syncMusic(){
  if(!actx || !audioUnlocked) return;
  const name = settings.music ? musicWant : null;
  for(const k in mus){ const m = mus[k]; if(k !== name && m.playing){ m.playing = false; fadeTo(m, 0, 1.2); setTimeout(() => { if(!m.playing) m.el.pause(); }, 1400); } }
  if(!name) return;
  const m = musicNode(name);
  if(m.playing && !m.el.paused) return;
  m.playing = true; fadeTo(m, 1, 1.2);
  m.el.play().catch(() => { m.playing = false; });
}
// Which track fits where we are? Main menu, shop for side screens, Arcana for 10,000, Celestial for Pig, Boss for the final stretch.
function musicContext(){
  const scr = $$('.screen').find(s => !s.hidden), id = scr ? scr.id : 'screen-menu';
  if(id === 'screen-menu' || HUB.includes(id) && id !== 'screen-shop') return 'main';
  if(id === 'screen-shop') return 'shop';
  if(id !== 'screen-game' || !G || !G.s) return 'shop';
  const S = G.s;
  if(G.mode === 'tenk') return Math.max(...S.players.map(p => p.score)) >= 8000 ? 'boss' : 'arcana';
  return (!S.done && S.pos === S.order.length-1 && pigBest(S).score >= 20) ? 'boss' : 'celestial';
}
const BG_NAMES = {circles05:'Purple hole', circles06:'Diamonds', kaleido03:'Kaleidoscope', lines01:'Stripes', sea02:'Mint waves',
  sea03:'Salmon waves', squares01:'Squares', tiles01:'Blue checker', tiles05:'Brown checker', weird03:'Whirlpool'};
const BG_AUTO = {main:'weird03', shop:'kaleido03', arcana:'circles06', celestial:'tiles01'};
let bgShown = '';
