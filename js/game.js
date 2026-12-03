"use strict";
/* ---------- 10. Game plumbing shared by both modes ---------- */
// G holds everything about the game currently on screen (null on the menus).
//   G.s       rules state from the engine      G.table   what the dice row shows
//   G.sel     dice the human has tapped         G.resolve set while we wait for a button press
let G = null, gameCounter = 0;
const BOT_NAMES = ['Rosie','Moose','Pip','Juniper','Biscuit','Clover','Dexter','Maple'];
const LEVEL_LABEL = {easy:'Easy', medium:'Medium', hard:'Hard'};
const alive = id => G !== null && G.id === id;            // false once the player quits
const who = p => p.name;
const turnLead = p => G.humans>1 ? `${p.name}, your turn.` : 'Your turn.';

// Pause between steps. Scales with the Bot speed setting; waits while the pause menu is open.
async function pause(id, ms){
  const mul = {slow:1.7, normal:1, fast:.45}[settings.speed] || 1;
  await sleepRaw(ms * mul);
  while(G && G.id===id && G.paused) await sleepRaw(100);
  return alive(id);
}
// Human input: the game loop awaits this; button presses call G.resolve({type:...}).
function awaitAction(){ return new Promise(res => { const g = G; g.resolve = a => { g.resolve = null; res(a); }; render(); }); }  // redraw so buttons enable

function say(text){ G.status = text; }
function logPush(text, kind=''){ G.log.unshift({text, kind}); G.log.length = Math.min(G.log.length, 6); }

function makePlayers(opts){
  const names = [...BOT_NAMES].sort(() => rng()-.5).slice(0, opts.bots);
  const humans = Array.from({length:opts.humans}, (_, i) => {
    const typed = i===0 ? settings.name : opts.names[i-1];
    const name = (typed || '').trim() || (opts.humans===1 ? 'You' : `Player ${i+1}`);
    return {name, isBot:false, level:null, score:0, onBoard:false};
  });
  return [...humans, ...names.map(n => ({name:n, isBot:true, level:opts.level, score:0, onBoard:false}))];
}

function startGame(mode){
  TARGET = 10000; LOOSE = false; GET_ON_BOARD = 1000; RUN = null;
  const opts = options[mode], players = makePlayers(opts);
  G = {id:++gameCounter, mode, humans:opts.humans, opts:{...opts}, s:null, table:{type:'ghost', n:mode==='pig'?1:6}, sel:new Set(),
       status:'', log:[], busy:false, paused:false, resolve:null};
  const screen = $('#screen-game'); screen.dataset.mode = mode;
  $('#g-title').textContent = mode==='tenk' ? '10,000' : 'Pig';
  $('#k-total').textContent = mode==='tenk' ? 'Turn total' : 'Running score';
  show('screen-game');
  sfx('start');
  if(mode==='tenk') tkStart(players); else pigStart(players);
}

/* ---------- 11. Rendering ---------- */
function render(){
  if(!G) return;
  renderBoard(); renderTable(); renderControls(); updateMusic();
  $('#status').textContent = G.status || '';
  $('#log').innerHTML = G.log.map(l => `<li class="${l.kind}">${esc(l.text)}</li>`).join('');
}
function renderBoard(){
  const S = G.s, over = G.mode==='tenk' ? S.winner!==null : S.done;
  const lead = G.mode==='pig' ? pigBest(S).who : null;
  const bHTML = S.players.map((p,i) => {
    const cur = i===S.cur && !over;
    const name = `<div class="pname"><span>${esc(who(p))}</span>${p.isBot?`<span class="plevel">${LEVEL_LABEL[p.level]}</span>`:''}</div>`;
    if(G.mode==='tenk') return `<div class="pcard${cur?' turn':over?'':' wait'}">${name}<div class="pscore">${fmt(p.score)}</div>
      <div class="bar"><i style="width:${TARGET >= 1e9 ? 0 : Math.min(100,p.score/TARGET*100)}%"></i></div>
      <div class="ptag">${p.onBoard ? (TARGET >= 1e9 ? 'Endless' : fmt(TARGET-p.score)+' to go') : 'Not on the board'}</div></div>`;
    const val = p.final===null ? (cur ? S.running : '–') : (p.bust ? 'BUST' : p.final);
    const tag = p.final===null ? (cur ? 'Rolling' : 'Waiting') : (p.bust ? 'Rolled a 1' : 'Banked');
    return `<div class="pcard${cur?' turn':over?'':' wait'}${lead===i?' lead':''}">${name}<div class="pscore">${val}</div><div class="ptag">${tag}</div></div>`;
  }).join('');
  boardSet(bHTML, S);
}
// Which look does each die get? Depends on the phase of the turn.
function tkMarks(tb){
  const t = tb.t, r = tb.r;
  return r.dice.map((v,i) => {
    if(G.sel.has(i)) return 'sel';
    if(t.phase==='select') return settings.hints ? (r.ev.idxUsed[i] ? 'cand' : 'dead') : '';
    if(t.phase==='auto')   return r.ev.idxUsed[i] ? 'use' : 'dead';
    if(t.phase==='bust')   return 'bust';
    if(t.phase==='reroll') return 'use';
    return '';
  });
}
function renderTable(){
  const row = $('#dice-row'), tb = G.table;
  row.classList.toggle('pig', G.mode==='pig');
  if(tb.type==='ghost') row.innerHTML = Array.from({length:tb.n}, () => dieHTML(0,'ghost')).join('');
  else if(tb.type==='anim') row.innerHTML = tb.vals.map((v,i) => dieHTML(v,'tossing' + runTint(i))).join('');
  else {
    const marks = G.mode==='tenk' ? tkMarks(tb) : tb.vals.map(() => tb.mark || '');
    const canTap = G.mode==='tenk' && tb.t.phase==='select' && !!G.resolve && !G.busy;
    const trips = G.mode==='tenk' ? tripleFaces(tb.vals) : [];
    const landCls = '';
    row.innerHTML = tb.vals.map((v,i) => {
      const isHot = G.mode==='tenk' && tb.r.hotNow.includes(v), isTrip = trips.includes(v);
      const cur = G.s.players[G.s.cur], cls = runTint(i) + ' ' + (marks[i] || '') + (isHot ? ' hotdie' : '') + (isHot || isTrip ? ' foil' : '') + (isTrip ? ' trip' : '') + landCls;
      return dieHTML(v, cls, i, canTap);
    }).join('');
  }
  {
    const now = performance.now(), el = tb.landAt ? now - tb.landAt : 1e9;
    $$('.die', row).forEach((d, k) => {
      d.style.setProperty('--idle-d', -((now + k*700) % 4200) + 'ms');
      if(tb.type==='roll' || tb.type==='anim') d.style.setProperty('--a', (((G.lastSeed||0) + k*53) % 9 - 4) + 'deg');
      if(d.classList.contains('land')) d.style.setProperty('--ld', -(el - k*30) + 'ms');
    });
  }
  if(G.mode==='tenk'){
    const t = G.s.turn;
    tally($('#v-total'), t.total);
    $('#held-row').innerHTML = t.held.length ? t.held.map(v => dieHTML(v,'mini')).join('') : '<span class="held-empty">Nothing yet</span>';
    const pills = [];
    if(t.hot.length && (t.phase==='decide' || t.phase==='roll')) pills.push(`<span class="pill hot">${icon('fire')} Hot next roll: ${t.hot.join(', ')} (+100 each)</span>`);
    if(t.hotDice) pills.push(`<span class="pill hot">${icon('fire')} Hot dice: roll all six</span>`);
    if(t.rollNo>=3 && t.phase!=='bust' && t.phase!=='over') pills.push(`<span class="pill hot">${icon('fire')} ${t.rollNo} rolls deep</span>`);
    if(RUN && !G.s.players[G.s.cur].isBot) pills.push(...runPills());
    setPills(pills.join(''));
  } else {
    tally($('#v-total'), G.s.running);
    const b = pigBest(G.s);
    setPills(b.score>0 ? `<span class="pill info">To beat: ${b.score} (${esc(who(G.s.players[b.who]))})</span>` : '<span class="pill info">No score to beat yet</span>');
  }
}
function renderControls(){
  const S = G.s, P = $('#btn-primary'), X = $('#btn-secondary');
  const over = G.mode==='tenk' ? S.winner!==null : S.done;
  const mine = !over && !S.players[S.cur].isBot;
  const waiting = mine && !!G.resolve && !G.busy && !G.paused;
  if(G.mode==='tenk'){
    const t = S.turn;
    if(t.phase==='select' && waiting){
      const ev = evalSelection(t.roll.dice, [...G.sel]);
      P.innerHTML = btnHTML('tokens', ev.valid ? `Set aside ${fmt(ev.score)}` : 'Set aside');
      P.disabled = !ev.valid; X.innerHTML = btnHTML('hand', 'Take all scoring'); X.disabled = false;
    } else {
      P.innerHTML = btnHTML('dice', t.rollNo===0 ? 'Roll 6 dice' : t.hotDice ? 'Roll all 6 dice' : `Roll ${t.diceLeft} ${t.diceLeft===1?'die':'dice'}`);
      P.disabled = !(waiting && (t.phase==='roll' || t.phase==='decide'));
      X.innerHTML = btnHTML('tokens', t.total>0 ? `Bank ${fmt(t.total)}` : 'Bank');
      X.disabled = !(waiting && t.phase==='decide' && tkCanBank(S));
    }
  } else {
    P.innerHTML = btnHTML('dice1', 'Roll'); P.disabled = !waiting;
    X.innerHTML = btnHTML('tokens', S.running>0 ? `Bank ${S.running}` : 'Bank'); X.disabled = !(waiting && S.running>0);
  }
}

/* ---------- Motion + perf helpers ---------- */
let LOW = (navigator.hardwareConcurrency||8) <= 4 || (navigator.deviceMemory||4) <= 2;
if(LOW) document.documentElement.dataset.perf = 'low';
setTimeout(() => { let n=0, t0=0; const f = t => { if(!t0) t0 = t; if(++n < 40) return requestAnimationFrame(f);
  if((t-t0)/n > 26){ LOW = true; document.documentElement.dataset.perf = 'low'; } }; requestAnimationFrame(f); }, 2500);
function playIntro(sc){
  if(sc.classList.contains('intro')) return;
  sc.classList.add('intro');
  setTimeout(() => { const sh = $('.shell'); sh.classList.add('thud'); setTimeout(() => sh.classList.remove('thud'), 260); try{ sfx('score'); }catch(e){} try{ const h = $('#menu-dice .die'); if(h){ const c = ctr(h); vfx('starburst', c.x, c.y, {scale:2.4, add:true}); sparks(c.x, c.y, 14, 'p_flare', GOLD, {speed:220, g:0, size:36}); } }catch(e){} }, 360);
  setTimeout(() => sc.classList.remove('intro'), 2000);
}
function refreshStaticDice(){
  fillDice(document);
  const m = $('#menu-dice'); if(m){ m.innerHTML = dieHTML(1); m.querySelector('.die').style.setProperty('--a', '-6deg'); }
}
let introDone = false;
function enterScreen(id){
  const sc = $('#'+id); if(!sc || !settings.motion) return;
  if(id === 'screen-menu' && !introDone){            // first launch: wait for a painted frame, then cast
    introDone = true; sc.classList.add('pre');
    const ready = document.readyState === 'complete' ? Promise.resolve() : new Promise(r => addEventListener('load', r, {once:true}));
    const fonts = () => document.fonts ? document.fonts.ready : Promise.resolve();
    let started = false;
    const go = () => { if(started) return; started = true; requestAnimationFrame(() => requestAnimationFrame(() => { sc.classList.remove('pre'); playIntro(sc); })); };
    ready.then(fonts).then(go); setTimeout(go, 2500);
    return;
  }
  const L = []; [...sc.children].forEach(c => { if(c.classList.contains('menu') || c.classList.contains('modes')) L.push(...c.children); else L.push(c); });
  L.forEach((c,i) => { c.style.setProperty('--i', i); c.classList.add('enter'); });
  setTimeout(() => L.forEach(c => c.classList.remove('enter')), 700 + L.length*40);
}
function bgWarp(){ const b = $('#bg'); b.classList.remove('warp'); void b.offsetWidth; b.classList.add('warp'); setTimeout(() => b.classList.remove('warp'), 600); }
function shockwave(){
  if(!settings.motion) return; const fx = $('#fx'), t = $('.table'), v = $('#v-total'); if(!fx || !t) return;
  const tr = t.getBoundingClientRect(), b = v.getBoundingClientRect(), e = document.createElement('div'); e.className = 'ring';
  e.style.left = (b.left - tr.left + b.width/2) + 'px'; e.style.top = (b.top - tr.top + b.height/2) + 'px'; fx.appendChild(e);
  e.animate([{transform:'scale(.3)',opacity:.9},{transform:'scale(3.4)',opacity:0}], {duration:700, easing:'ease-out'}).onfinish = () => e.remove();
}
function confetti(){
  if(!settings.motion) return; const b = $('#btn-secondary'); if(!b) return;
  const r = b.getBoundingClientRect(), n = LOW ? 7 : 14, cols = ['#ffb627','#fff7e8','#ffd35a','#ffffff'];
  for(let i=0; i<n; i++){
    const e = document.createElement('i'), z = 7 + Math.random()*7; e.className = 'conf';
    e.style.cssText = `left:${r.left + r.width/2 - FR.x}px;top:${r.top - FR.y}px;width:${z}px;height:${z}px;background:${cols[i%4]}`;
    document.body.appendChild(e);
    e.animate([{transform:'translate(0,0) rotate(0)',opacity:1},
      {transform:`translate(${(Math.random()-.5)*220}px,${-90-Math.random()*130}px) rotate(${Math.random()*540}deg)`,opacity:1,offset:.55},
      {transform:`translate(${(Math.random()-.5)*260}px,${30+Math.random()*60}px) rotate(${Math.random()*720}deg)`,opacity:0}],
      {duration:900+Math.random()*400, easing:'cubic-bezier(.2,.7,.4,1)'}).onfinish = () => e.remove();
  }
}
function snapAside(idx, held){
  if(!settings.motion || !idx || !idx.length) return;
  const rr = $('#held-row').getBoundingClientRect(); if(!rr.width) return;
  idx.forEach((k,n) => {
    const d = $(`#dice-row .die[data-i="${k}"]`); if(!d) return;
    const r = d.getBoundingClientRect(), c = d.cloneNode(true);
    c.className = 'die snap'; c.removeAttribute('data-i');
    c.style.cssText = `position:fixed;left:${r.left - FR.x}px;top:${r.top - FR.y}px;width:${r.width}px;height:${r.height}px;margin:0;z-index:40;pointer-events:none;animation:none;transition:none;--die:${r.width}px`;
    document.body.appendChild(c);
    const tx = rr.left + 15 + (held+n)*36 - (r.left + r.width/2), ty = rr.top + rr.height/2 - (r.top + r.height/2), s = 30/r.width;
    c.animate([{transform:'translate(0,0) scale(1)',boxShadow:'0 0 0 rgba(255,200,60,0)'},
      {transform:`translate(${tx*.15}px,${ty*.2-8}px) scale(.82)`,boxShadow:'0 0 18px 5px rgba(255,200,60,.85)',offset:.3},
      {transform:`translate(${tx}px,${ty}px) scale(${s})`,boxShadow:'0 0 12px 3px rgba(255,200,60,.6)'}],
      {duration:420, delay:n*40, easing:'cubic-bezier(.4,0,.2,1)', fill:'both'}).onfinish = () => c.remove();
  });
}
let segQ = 0;
function syncSegs(){
  cancelAnimationFrame(segQ);
  segQ = requestAnimationFrame(() => $$('.seg').forEach(g => {
    const a = g.querySelector('[aria-checked="true"]'); if(!a || !a.offsetWidth) return;
    g.style.setProperty('--x', a.offsetLeft + 'px'); g.style.setProperty('--w', a.offsetWidth + 'px'); g.classList.add('on');
    if(!g._r){ g._r = 1; requestAnimationFrame(() => g.classList.add('ready')); }
  }));
}
{ const mo = new MutationObserver(syncSegs);
  ['#screen-settings','#screen-options'].forEach(q => { const e = $(q); if(e) mo.observe(e, {subtree:true, attributes:true, attributeFilter:['aria-checked'], childList:true}); });
  addEventListener('resize', syncSegs); }

/* ---------- Juice: odometer, floating numbers, bust effects ---------- */
const FX = {until:0};
function odo(el, from, to, big, delay=0){
  if(el._raf) cancelAnimationFrame(el._raf);
  el.textContent = fmt(from);
  const t0 = performance.now() + delay, D = big ? 650 : 400;
  el.classList.add('tally'); el.classList.toggle('big', !!big);
  const step = now => {
    if(now < t0){ el._raf = requestAnimationFrame(step); return; }
    const k = Math.min(1, (now-t0)/D), e = 1 - Math.pow(1-k, 3);
    el.textContent = fmt(Math.round(from + (to-from)*e));
    if(k<1) el._raf = requestAnimationFrame(step);
    else { el._raf = 0; el.classList.remove('tally','big'); }
  };
  el._raf = requestAnimationFrame(step);
}
function tally(el, to){
  if(el._to === to) return;
  const from = el._to === undefined ? to : el._to;
  el._to = to;
  if(!settings.motion || to <= from){ if(el._raf){ cancelAnimationFrame(el._raf); el._raf = 0; el.classList.remove('tally','big'); } el.textContent = fmt(to); return; }
  odo(el, from, to, to-from >= 1000, Math.max(0, FX.until - performance.now()));
}
function setPills(html){ const el = $('#pills'); if(el._h !== html){ el._h = html; el.innerHTML = html; } }
function boardSet(html, S){
  const b = $('#board');
  if(b._h === html) return;
  b._h = html; b.innerHTML = html;
  const n = S.players.length; b.style.gridTemplateColumns = `repeat(${n <= 3 ? n : 2}, minmax(0, 1fr))`;   // fixed columns (up to 3 across), so the cards never jump between 3-across and 2+1 when the window size changes
  if(G.mode !== 'tenk') return;
  const prev = G.shown || (G.shown = []);
  $$('.pscore', b).forEach((el, i) => {
    const to = S.players[i].score, from = prev[i] === undefined ? to : prev[i];
    prev[i] = to;
    if(settings.motion && to > from) odo(el, from, to, to-from >= 1000, Math.max(0, FX.until - performance.now()));
  });
}
function floatScore(text, fromEl, toEl, kind, dy=0){
  if(!settings.motion) return;
  const table = $('.table'), fx = $('#fx'); if(!table || !fx || !fromEl) return;
  const tr = table.getBoundingClientRect(), a = fromEl.getBoundingClientRect();
  const sx = a.left + a.width/2 - tr.left, sy = a.top + a.height/2 - tr.top + dy;
  const el = document.createElement('div'); el.className = 'float ' + (kind||'chip'); el.textContent = text;
  el.style.left = sx + 'px'; el.style.top = sy + 'px'; fx.appendChild(el);
  let ex = 0, ey = -70;
  if(toEl){ const b = toEl.getBoundingClientRect(); ex = b.left + b.width/2 - tr.left - sx; ey = b.top + b.height/2 - tr.top - sy; FX.until = performance.now() + 750; }
  const c = '-50%';
  el.animate([
    {transform:`translate(${c},${c}) scale(.2) rotate(-10deg)`, opacity:0, offset:0, easing:'cubic-bezier(.34,1.56,.64,1)'},
    {transform:`translate(${c},${c}) scale(1.35) rotate(6deg)`, opacity:1, offset:.2},
    {transform:`translate(${c},${c}) scale(1.1) rotate(-5deg)`, opacity:1, offset:.36},
    {transform:`translate(${c},${c}) scale(1.2) rotate(4deg)`, opacity:1, offset:.5, easing:'ease-in'},
    {transform:`translate(calc(${c} + ${ex}px),calc(${c} + ${ey}px)) scale(${toEl?.55:.9}) rotate(0deg)`, opacity:toEl?.25:0, offset:1}
  ], {duration:toEl?950:1100, fill:'forwards'}).onfinish = () => el.remove();
}
function bustFx(lost){
  if(!settings.motion) return;
  const table = $('.table'), fx = $('#fx'); if(!table || !fx) return;
  fxBust(table);
  const fl = document.createElement('div'); fl.className = 'flash'; fx.appendChild(fl);
  fl.animate([{opacity:0},{opacity:.6,offset:.15},{opacity:.25,offset:.5},{opacity:0}], {duration:750, easing:'ease-out'}).onfinish = () => fl.remove();
  table.classList.remove('shake'); void table.offsetWidth; table.classList.add('shake');
  setTimeout(() => table.classList.remove('shake'), 520);
  if(lost > 0){
    const tr = table.getBoundingClientRect(), b = $('#v-total').getBoundingClientRect();
    [...('-' + fmt(lost))].forEach((ch, i) => {
      const sp = document.createElement('span'); sp.className = 'shard'; sp.textContent = ch;
      sp.style.left = (b.left - tr.left + 10 + i*20) + 'px'; sp.style.top = (b.top - tr.top + 4) + 'px'; fx.appendChild(sp);
      sp.animate([{transform:'translate(0,0) rotate(0)', opacity:1},
        {transform:`translate(${(Math.random()-.5)*60}px,${90+Math.random()*70}px) rotate(${(Math.random()-.5)*160}deg)`, opacity:0}],
        {duration:900+Math.random()*350, delay:i*40, easing:'cubic-bezier(.5,0,.9,.6)', fill:'both'}).onfinish = () => sp.remove();
    });
  }
}

/* ---------- Fit to screen: play screens shrink a little instead of scrolling ---------- */
function fitScreens(){
  const sh = $('.shell'); if(!sh) return;
  $$('.screen.fit').forEach(el => {
    if(el.hidden) return;
    const cur = parseFloat(el.style.getPropertyValue('--z')) || 1, H = el.scrollHeight;   // H is in unscaled layout pixels
    const z = Math.max(.4, Math.min(1, sh.clientHeight / H));
    if(Math.abs(z - cur) > .008) el.style.setProperty('--z', z.toFixed(3));
  });
}
let fitQueued = false;
const queueFit = () => { if(fitQueued) return; fitQueued = true; requestAnimationFrame(() => { fitQueued = false; fitScreens(); }); };
addEventListener('resize', queueFit); addEventListener('orientationchange', queueFit);
$$('.screen.fit').forEach(el => new MutationObserver(queueFit).observe(el, {childList: true, subtree: true, characterData: true}));
setTimeout(queueFit, 50); setTimeout(queueFit, 600);   // once more after fonts and icons settle
// Belt and braces against accidental selection and double-tap zoom.
document.addEventListener('selectstart', e => { if(!e.target.closest || !e.target.closest('input,textarea')) e.preventDefault(); });
document.addEventListener('dblclick', e => { if(!e.target.closest('input,textarea')) e.preventDefault(); });
document.addEventListener('contextmenu', e => { if(!e.target.closest('input,textarea')) e.preventDefault(); });

/* ---------- 12. Dice rolling animation ---------- */
const DIE_ORI = {1:[0,0], 2:[0,-90], 3:[-90,0], 4:[90,0], 5:[0,90], 6:[0,180]};   // [rotateX, rotateY] that shows face v
async function animateRoll(id, finalVals){
  G.lastSeed = Math.floor(rng()*997);
  G.table = {type:'anim', vals: finalVals};
  render();
  if(!settings.motion){ await sleepRaw(120); return alive(id); }
  const dice = $$('#dice-row .die'), T = 640, STAG = 50, n = dice.length, tray = $('.table');
  if(tray) tray.classList.add('tossing');
  dice.forEach((d,k) => {
    const cube = d.querySelector('.spin'), sh = d.querySelector('.sh');
    const [rx, ry] = DIE_ORI[+d.dataset.v] || [0,0], turns = () => (2 + Math.floor(rng()*2)) * 360 * (rng()<.5 ? -1 : 1), delay = k*STAG;
    if(cube) cube.animate([
      {transform:`rotateX(${rx+turns()}deg) rotateY(${ry+turns()}deg) rotateZ(${turns()}deg)`},
      {transform:`rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(0deg)`}
    ], {duration:T-70, delay, easing:'cubic-bezier(.25,1.2,.4,1)', fill:'backwards'});
    const hop = 62 + rng()*26;
    d.animate([
      {transform:`translate(${-24-rng()*18}px,-18px) scale(.9)`, offset:0, easing:'cubic-bezier(.2,.8,.3,1)'},
      {transform:`translate(0,${-hop}px) scale(1.26)`, offset:.38, easing:'cubic-bezier(.6,0,.9,.5)'},
      {transform:'translate(0,0) scale(.97)', offset:.7, easing:'cubic-bezier(.2,.8,.3,1)'},
      {transform:'translate(0,-12px) scale(1.04)', offset:.84, easing:'cubic-bezier(.6,0,.9,.5)'},
      {transform:'translate(0,0) scale(1)', offset:1}
    ], {duration:T, delay, fill:'backwards'});
    if(sh) sh.animate([
      {transform:'scale(.7)', opacity:.25, offset:0}, {transform:'scale(1.5)', opacity:.18, offset:.38},
      {transform:'scale(.9,.8)', opacity:.75, offset:.7}, {transform:'scale(1.1)', opacity:.4, offset:.84}, {transform:'scale(1)', opacity:.5, offset:1}
    ], {duration:T, delay, fill:'backwards'});
    setTimeout(() => { if(alive(id)){ sfx('land'); const row = d.offsetParent ? d.offsetParent.getBoundingClientRect() : d.getBoundingClientRect(), kk = d.offsetParent && d.offsetParent.offsetWidth ? row.width/d.offsetParent.offsetWidth : 1, gx = row.left + (d.offsetLeft + d.offsetWidth/2)*kk, gy = row.top + (d.offsetTop + d.offsetHeight)*kk + 2, r = {width: d.offsetWidth};   /* layout position = the true ground, unaffected by the hop/tumble transforms */ if(!LOW && rng() < .6) vfx('dust', gx, gy, {scale: Math.max(1.2, r.width/44), speed:1.3, bottom:true, under:true}); } }, delay + T*.7);
  });
  setTimeout(() => { const t = $('.table'); if(t && alive(id)){ t.classList.remove('bump'); void t.offsetWidth; t.classList.add('bump'); setTimeout(() => t.classList.remove('bump'), 220); } }, (n-1)*STAG + T*.7);
  await sleepRaw((n-1)*STAG + T - 60);
  if(tray) tray.classList.remove('tossing');
  return alive(id);
}

/* ---------- 13. Button and dice taps ---------- */
$('#btn-primary').addEventListener('click', () => {
  if(!G || !G.resolve) return;
  const sel = G.mode==='tenk' && G.s.turn.phase==='select';
  G.resolve({type: sel ? 'confirm' : 'roll'});
});
$('#btn-secondary').addEventListener('click', () => {
  if(!G || !G.resolve) return;
  if(G.mode==='tenk' && G.s.turn.phase==='select'){        // "Take all scoring": select every scoring die
    G.sel = new Set(G.s.turn.roll.ev.idxUsed.map((u,i) => u ? i : -1).filter(i => i>=0)); sfx('pick'); render();
  } else G.resolve({type:'bank'});
});
$('#dice-row').addEventListener('click', e => {
  const d = e.target.closest('.die.tap'); if(!d || !G || !G.resolve) return;
  const i = +d.dataset.i;
  if(G.sel.has(i)) G.sel.delete(i); else G.sel.add(i);
  sfx('pick'); render();
  const ev = evalSelection(G.s.turn.roll.dice, [...G.sel]);
  say(G.sel.size===0 ? 'Tap the dice you want to keep, or take all scoring.'
      : ev.valid ? `Keeping ${ev.labels.join(' + ')} for ${fmt(ev.score)}.` : 'Every die you keep has to score. Try a different group.');
  render();
});

/* ---------- 14. Menu, rules and quitting mid-game ---------- */
function quitGame(){
  if(G){ const r = G.resolve; G.resolve = null; const id = G.id; G = null; if(r) r({type:'abort', id}); }
  if(RUN && RUN.sandbox) RUN = null;                                // leaving a sandbox game re-enables tracking
  closeModal(); show('screen-play');
}
$('#g-menu').addEventListener('click', () => {
  if(!G) return; G.paused = true; render();
  const resume = () => { if(G){ G.paused = false; render(); } };
  openModal({title:'Paused', body:'<p>Leave this game? Your progress will be lost.</p>', onCancel:resume,
    actions:[{label:'Keep playing', primary:true, onClick:resume}, {label:'Quit to menu', onClick:quitGame}]});
});
$('#g-rules').addEventListener('click', () => {
  if(!G) return; track('rules'); G.paused = true; render();
  const resume = () => { if(G){ G.paused = false; render(); } };
  openModal({title: G.mode==='tenk' ? 'Rules: 10,000' : 'Rules: Pig', body:RULES[G.mode], onCancel:resume,
    actions:[{label:'Back to the game', primary:true, onClick:resume}]});
});
function endOfGame(title, body){
  const mode = G.mode;
  openModal({title, quiet:true, body: (/won!$/.test(title) ? `<div class="win-icon">${icon('crown')}</div>` : '') + body, actions:[
    {label:'Play again', primary:true, onClick:() => startGame(mode)},
    {label:'Main menu', onClick:quitGame}]});
}
