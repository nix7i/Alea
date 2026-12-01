"use strict";
/* =====================================================================
   PART B. THE SCREENS
   Everything below talks to the page: menus, settings, dice drawing,
   sound, and the loops that play a game turn by turn.
   ===================================================================== */

/* ---------- 1. Small helpers ---------- */
const $  = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => [...r.querySelectorAll(s)];
const fmt = n => n.toLocaleString('en-US');
const rng = Math.random;
const sleepRaw = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// localStorage can throw (private windows etc.), so every access is wrapped.
function loadJSON(key, fallback){ try{ const raw=localStorage.getItem(key); return raw ? {...fallback, ...JSON.parse(raw)} : {...fallback}; }catch(e){ return {...fallback}; } }
function saveJSON(key, val){ try{ localStorage.setItem(key, JSON.stringify(val)); }catch(e){} }

/* The phone frame: effects use viewport coordinates, so we convert them to frame coordinates through FR. */
const FR = {x: 0, y: 0, w: innerWidth, h: innerHeight};
function syncFrame(){ const r = document.body.getBoundingClientRect(); FR.x = r.left; FR.y = r.top; FR.w = r.width; FR.h = r.height; try{ sizePart(); }catch(e){} try{ fxResize(); }catch(e){} }   // (sizePart is not ready during start-up)
addEventListener('resize', syncFrame); syncFrame();

/* ---------- 2. Settings and game options (remembered between visits) ---------- */
const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const settings = loadJSON('fdh-settings', {name:'', dice:'ivory', speed:'normal', sound:true, music:true, sfxVol:80, musicVol:55, bg:'auto', bgAnim:true, quality:'auto', motion:true, hints:true, dice3d:true});
const options = {
  tenk: loadJSON('fdh-opt-tenk', {humans:1, bots:2, level:'medium', start:'rolloff', names:[]}),
  pig:  loadJSON('fdh-opt-pig',  {humans:1, bots:2, level:'medium', order:'random', names:[]})
};
// Older saved options used 'you' / 'bot' for who goes first.
if(!['rolloff','first','random'].includes(options.tenk.start)) options.tenk.start = options.tenk.start==='you' ? 'first' : 'random';
if(!Array.isArray(options.tenk.names)) options.tenk.names = [];
if(!Array.isArray(options.pig.names)) options.pig.names = [];
function applySettings(){
  document.documentElement.dataset.dice = settings.dice;
  document.documentElement.dataset.motion = settings.motion ? 'on' : 'off';
  try{ applyQuality(); }catch(e){}
  refreshStaticDice(); if(G) render();
}
try{ if(!localStorage.getItem('fdh-motion-v2')){ localStorage.setItem('fdh-motion-v2', '1'); settings.motion = true; saveJSON('fdh-settings', settings); } }catch(e){}
if(reduceMotion){ const mh = $('#motion-help'); if(mh) mh.hidden = false; }
const playerName = () => (settings.name || '').trim() || 'You';
