"use strict";
/* ---------- 7. Screen navigation ---------- */
/* The five hub tabs, in tab-bar order. The tab bar is only visible on these screens. */
const HUB = ['screen-settings', 'screen-tasks', 'screen-play', 'screen-shop', 'screen-user'];
function show(id){
  document.documentElement.dataset.scr = id;
  const prevEl = $$('.screen').find(s => !s.hidden), prev = prevEl ? prevEl.id : null;
  $$('.screen').forEach(s => { s.hidden = s.id !== id; });
  const sh = $('.shell'); if(sh){ sh.scrollTop = 0; sh.classList.toggle('lock', !!$('#' + id + '.fit')); }
  const bar = $('#tabbar'), isHub = HUB.includes(id), wasHub = HUB.includes(prev);
  if(bar){
    bar.hidden = !isHub;
    if(isHub){
      const idx = HUB.indexOf(id); bar.style.setProperty('--ti', idx);
      $$('.tab', bar).forEach(t => { const on = t.dataset.tab === id; t.classList.toggle('on', on); t.setAttribute('aria-current', on ? 'page' : 'false'); });
      if(settings.motion){
        const sc = $('#' + id);
        if(wasHub && prev !== id){                                     // switching tabs: slide in from the side the new tab is on
          sc.style.setProperty('--dir', idx > HUB.indexOf(prev) ? 1 : -1);
          sc.classList.remove('tabslide'); void sc.offsetWidth; sc.classList.add('tabslide'); setTimeout(() => sc.classList.remove('tabslide'), 420);
          const t = $('.tab.on', bar); if(t){ t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop'); }
        } else if(!wasHub){                                            // entering the hub: the bar rises from the bottom
          bar.classList.remove('enter-bar'); void bar.offsetWidth; bar.classList.add('enter-bar'); setTimeout(() => bar.classList.remove('enter-bar'), 600);
        }
      }
    }
  }
  if(id === 'screen-user') renderStats();
  if(id === 'screen-tasks') renderTasks();
  if(id === 'screen-shop' && typeof renderShop === 'function') renderShop();
  renderSide();
  updateMusic(); if(!(isHub && wasHub)) enterScreen(id); syncSegs(); requestAnimationFrame(fitScreens);
}
document.addEventListener('click', e => {
  const t = e.target.closest('.tab'); if(!t) return;
  if(t.classList.contains('on')){ sfx('tick'); t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop'); return; }   // tapping the open tab just bounces it
  sfx('nav'); show(t.dataset.tab);
});
document.addEventListener('click', e => {                                                     // Tasks: Daily / Weekly / Achievements
  const b = e.target.closest('#screen-tasks .subtabs button'); if(!b) return; sfx('tick');
  $$('#screen-tasks .subtabs button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
  $$('#screen-tasks .sub').forEach(p => { p.hidden = p.id !== 'sub-' + b.dataset.sub; });
  if(settings.motion){ const p = $('#sub-' + b.dataset.sub); p.classList.remove('enter'); void p.offsetWidth; p.classList.add('enter'); setTimeout(() => p.classList.remove('enter'), 500); }
});
document.addEventListener('click', e => {
  const go = e.target.closest('[data-go]');
  if(go){ sfx(go.classList.contains('ghost') ? 'back' : 'nav'); show(go.dataset.go); }
});

/* ---------- 8. Settings screen ---------- */
function syncSettingsUI(){
  $('#set-name').value = settings.name;
  $('#set-musicvol').value = settings.musicVol; $('#set-sfxvol').value = settings.sfxVol; $('#set-bg').value = settings.bg;
  $$('.seg[data-setting]').forEach(seg => {
    const key = seg.dataset.setting;
    $$('button', seg).forEach(b => b.setAttribute('aria-checked', String(String(settings[key]) === b.dataset.v)));
  });
  $('#dice-preview').innerHTML = [1,3,5,6].map(v => dieHTML(v)).join('');
}
$('#set-musicvol').addEventListener('input', e => { settings.musicVol = +e.target.value; saveJSON('fdh-settings', settings); applyVolumes(); });
$('#set-sfxvol').addEventListener('input', e => { settings.sfxVol = +e.target.value; saveJSON('fdh-settings', settings); applyVolumes(); });
$('#set-sfxvol').addEventListener('change', () => sfx('score'));       // play a sample when you let go of the slider
$('#set-bg').innerHTML = '<option value="auto">Auto (changes with the screen)</option><option value="off">Off</option>' +
  '<optgroup label="Shaders">' + Object.entries(FX_NAMES).map(([k,v]) => `<option value="${k}">${v}</option>`).join('') + '</optgroup><optgroup label="Pictures">' +
  Object.entries(BG_NAMES).map(([k,v]) => `<option value="${k}">${v}</option>`).join('') + '</optgroup>';
$('#set-bg').addEventListener('change', e => { settings.bg = e.target.value; saveJSON('fdh-settings', settings); updateMusic(); track('setting'); });
$('#set-name').addEventListener('input', e => { settings.name = e.target.value.slice(0,14); saveJSON('fdh-settings', settings); if(settings.name.trim()) track('name'); });
$$('.seg[data-setting]').forEach(seg => seg.addEventListener('click', e => {
  const b = e.target.closest('button'); if(!b) return;
  const key = seg.dataset.setting, v = b.dataset.v;
  settings[key] = (v==='true') ? true : (v==='false') ? false : v;
  saveJSON('fdh-settings', settings); applySettings(); syncSettingsUI(); applyVolumes(); updateMusic(); sfx('toggle'); track('setting');
}));

/* ---------- 8b. Stats (saved on this device; only games with one human against bots count) ---------- */
const clone = o => JSON.parse(JSON.stringify(o));
const STATS_DEFAULT = {tenk:{games:0, wins:0, bestTurn:0, busts:0}, pig:{games:0, wins:0, bestBank:0, busts:0},
  levels:{easy:{g:0,w:0}, medium:{g:0,w:0}, hard:{g:0,w:0}}, streak:0, bestStreak:0, history:[]};
let stats = (() => { try{ const raw = localStorage.getItem('fdh-stats'); return raw ? Object.assign(clone(STATS_DEFAULT), JSON.parse(raw)) : clone(STATS_DEFAULT); }catch(e){ return clone(STATS_DEFAULT); } })();
const saveStats = () => saveJSON('fdh-stats', stats);
const countsForStats = () => !!G && G.humans===1 && G.opts.bots>0;      // pass-and-play games are not tracked

function recordGame(mode, won, detail){
  if(!countsForStats()) return;
  const m = stats[mode], lv = stats.levels[G.opts.level];
  m.games++; lv.g++;
  if(won){ m.wins++; lv.w++; stats.streak++; stats.bestStreak = Math.max(stats.bestStreak, stats.streak); } else stats.streak = 0;
  stats.history.unshift({mode, won, level:G.opts.level, bots:G.opts.bots, detail, t:Date.now()});
  stats.history.length = Math.min(stats.history.length, 15);
  saveStats();
}
function recordTurn(mode, amount, bust){
  if(!countsForStats()) return;
  if(bust) stats[mode].busts++;
  else if(mode==='tenk') stats.tenk.bestTurn = Math.max(stats.tenk.bestTurn, amount);
  else stats.pig.bestBank = Math.max(stats.pig.bestBank, amount);
  saveStats();
}
const pct = (w,g) => g ? Math.round(w/g*100) + '%' : '–';
function ago(t){
  const m = Math.round((Date.now()-t)/60000);
  return m<1 ? 'just now' : m<60 ? `${m} min ago` : m<1440 ? `${Math.round(m/60)} h ago` : `${Math.round(m/1440)} d ago`;
}

/* ---------- Player: profile pictures ----------
   Three sprite sheets (atlases) of portraits, plus a flat die in any dice colour you own. A picture is stored as a short code:
   "mon:12" / "fan:3" / "por:150" (sheet:index) or "die:gold:5" (dice colour : number showing). */
// Each set is a sprite sheet ("atlas"). Monsters are grouped the way the pack groups them: [label, first tile, how many].
const AV = {mon:{n:30, cols:10, rows:3, label:'Monsters', groups:[['Main characters', 0, 3], ['Field monsters', 3, 6], ['Cave monsters', 9, 6], ['Hell monsters', 15, 6], ['Bosses', 21, 9]]}, fan:{n:42, cols:12, rows:4, label:'Fantasy'}, por:{n:200, cols:20, rows:10, label:'Portraits'}};
['mon', 'fan', 'por'].forEach(k => document.documentElement.style.setProperty('--atlas-' + k, `url(${assetURL('img/av/' + k + '.png')})`));
const SKIN_VARS = {ivory:['#fbf5e6','#1d2144','#d6453d'], cherry:['#d6453d','#fff7e8','#fff7e8'], ocean:['#3f7fd9','#f4f9ff','#ffd166'],
                   jade:['#3fae8a','#f4fff9','#ffd166'], gold:['#f5b82e','#2a1c00','#e63946'], onyx:['#2b2f48','#f5f0e0','#e63946']};
const SKIN_LABEL = {ivory:'Ivory', cherry:'Cherry', ocean:'Ocean', jade:'Jade', gold:'Gold', onyx:'Onyx'};
// Every skin you own in the Shop (the six starter colours and everything from chests) can be a profile picture.
const shopReady = () => typeof SH !== 'undefined' && typeof SKIN_BY !== 'undefined';
const SKIN_ORDER = 'sleruc';                                       // starter, legendary, epic, rare, uncommon, common
const ownedSkins = () => shopReady() ? SKINS.filter(s => SH.own.includes(s.id)).sort((a, b) => SKIN_ORDER.indexOf(a.r) - SKIN_ORDER.indexOf(b.r)).map(s => s.id) : ['c_ivory'];
let profile = loadJSON('fdh-profile', {avatar:'die:ivory:6'});
function parseAvatar(code){
  const p = String(code || '').split(':');
  if(p[0] === 'die'){ const id = SKIN_VARS[p[1]] ? 'c_' + p[1] : p[1];                    // older saves said die:ivory:6
    if(ownedSkins().includes(id)) return {kind:'die', skin:id, n:Math.min(6, Math.max(1, +p[2] || 6))}; }
  if(AV[p[0]] && +p[1] >= 0 && +p[1] < AV[p[0]].n) return {kind:p[0], i:+p[1]};
  return {kind:'die', skin:'c_ivory', n:6};
}
function avatarHTML(code, size){
  const a = parseAvatar(code), sz = `--s:${size}px`;
  if(a.kind === 'die'){ const sk = shopReady() && SKIN_BY[a.skin];
    if(sk && !sk.color) return `<span class="pfp dpfp imgdie" style="${sz};--die-bg:#3a3f6a">${skFace(sk, a.n)}</span>`;          // a collected picture skin
    const v = SKIN_VARS[sk ? sk.color : 'ivory']; return `<span class="pfp dpfp" style="${sz};--die-bg:${v[0]};--pip:${v[1]};--pip-one:${v[2]}"><span class="die flat noskin" aria-hidden="true">${pipsHTML(a.n)}</span></span>`; }
  const S = AV[a.kind];
  return `<span class="pfp" style="${sz}"><span class="pi ${a.kind}" style="--cols:${S.cols};--rows:${S.rows};--c:${a.i % S.cols};--r:${Math.floor(a.i / S.cols)}"></span></span>`;
}
function refreshAvatars(){
  const pa = parseAvatar(profile.avatar); if(shopReady() && pa.kind === 'die' && profile.avatar !== `die:${pa.skin}:${pa.n}`){ profile.avatar = `die:${pa.skin}:${pa.n}`; saveJSON('fdh-profile', profile); }   // also upgrades old codes
  const big = $('#pfp-big'); if(big) big.innerHTML = avatarHTML(profile.avatar, 92);
  const ti = $('.tab[data-tab="screen-user"] .ti'); if(ti) ti.innerHTML = avatarHTML(profile.avatar, 28);
}
function setAvatar(code){ track('pfp'); profile.avatar = code; saveJSON('fdh-profile', profile); refreshAvatars(); }

// The picker (reuses the dialog)
let pickTab = 'dice';
function pickRender(){
  const cur = parseAvatar(profile.avatar), num = cur.kind === 'die' ? cur.n : 6;
  $('#pick-prev').innerHTML = avatarHTML(profile.avatar, 64);
  $('#pick-name').textContent = cur.kind === 'die' ? `${shopReady() ? SKIN_BY[cur.skin].name : 'Ivory'} die, showing ${cur.n}` : `${AV[cur.kind].label} #${cur.i + 1}`;
  $$('#pick-tabs button').forEach(b => { const on = b.dataset.pk === pickTab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  let h = '';
  if(pickTab === 'dice'){ let lastR = ''; h = ownedSkins().map(k => { const sk = SKIN_BY[k], code = `die:${k}:${num}`, head = sk.r !== lastR ? `<p class="pfp-h">${RNAME[sk.r]}</p>` : ''; lastR = sk.r;
    return head + `<button type="button" class="pfp-tile${cur.kind === 'die' && cur.skin === k ? ' sel' : ''}" data-av="${code}" aria-label="${esc(sk.name)} die">${avatarHTML(code, 54)}<span class="cap">${esc(sk.name)}</span></button>`; }).join(''); }
  else { const S = AV[pickTab]; for(let i = 0; i < S.n; i++){ const gh = S.groups && S.groups.find(g => g[1] === i); if(gh) h += `<p class="pfp-h">${gh[0]}</p>`; const code = `${pickTab}:${i}`; h += `<button type="button" class="pfp-tile${profile.avatar === code ? ' sel' : ''}" data-av="${code}" aria-label="${S.label} ${i + 1}">${avatarHTML(code, 54)}</button>`; } }
  $('#pick-grid').innerHTML = h;
  const nb = $('#pick-num'); nb.hidden = cur.kind !== 'die'; $('#pick-sel').value = String(num);
}
function openPicker(){
  const cur = parseAvatar(profile.avatar); pickTab = cur.kind === 'die' ? 'dice' : cur.kind;
  openModal({title:'Profile picture', actions:[{label:'Done', primary:true}], body:`
    <div class="pick-top"><span id="pick-prev"></span><div><b>Looking good</b><span class="n" id="pick-name"></span></div></div>
    <div class="subtabs" id="pick-tabs" role="tablist">${['dice', 'mon', 'fan', 'por'].map(k => `<button type="button" role="tab" data-pk="${k}">${k === 'dice' ? 'Dice' : AV[k].label}</button>`).join('')}</div>
    <div class="pfp-grid" id="pick-grid"></div>
    <div class="pick-num" id="pick-num" hidden><label class="label" for="pick-sel">Number on the die</label>
      <select id="pick-sel">${[1, 2, 3, 4, 5, 6].map(n => `<option value="${n}">${n}</option>`).join('')}</select></div>`});
  $('#modal .sheet').classList.add('pick');          // picker layout: only the grid scrolls
  pickRender();
  const body = $('#modal-body');
  body.onclick = e => {
    const t = e.target.closest('[data-av]'), tab = e.target.closest('[data-pk]');
    if(t){ sfx('pick'); setAvatar(t.dataset.av); pickRender(); }
    else if(tab){ sfx('tick'); pickTab = tab.dataset.pk; pickRender(); }
  };
  body.onchange = e => { if(e.target.id === 'pick-sel'){ const c = parseAvatar(profile.avatar); if(c.kind === 'die'){ sfx('tick'); setAvatar(`die:${c.skin}:${e.target.value}`); pickRender(); } } };
}
$('#pfp-open').addEventListener('click', () => { sfx('nav'); openPicker(); });

/* ---------- Player: reset all data (two confirmations, then a hold, then fireworks of destruction) ---------- */
function resetStep1(){
  openModal({title:'Reset data?', body:'<p>Are you sure?</p>', actions:[{label:'Keep my data', primary:true}, {label:'Reset...', onClick:resetStep2}]});
}
function resetStep2(){
  openModal({title:'Last chance', body:`<p><b>Are you REALLY sure you want to trash ALL of your save data?</b></p>
    <ul class="reset-list"><li>Stats and game history</li>${typeof ACCT !== 'undefined' && ACCT ? '<li>Your cloud save too, because you are signed in</li>' : ''}<li>Achievements and unlocked dice colours</li><li>Your name and profile picture</li><li>All settings</li></ul>
    <button type="button" class="btn danger hold" id="hold-reset"><span class="fill"></span><span class="lbl">Hold to trash everything</span></button>`,
    actions:[{label:'No! Keep everything', primary:true}]});
  const b = $('#hold-reset'), fill = $('.fill', b); let t0 = 0, raf = 0;
  const stop = () => { t0 = 0; cancelAnimationFrame(raf); b.style.setProperty('--p', 0); };
  const tick = now => { const p = Math.min(1, (now - t0) / 2000); b.style.setProperty('--p', p); if(p >= 1){ stop(); closeModal(); nukeData(); } else raf = requestAnimationFrame(tick); };
  const start = e => { if(t0) return; if(e.type === 'keydown' && e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); t0 = performance.now(); sfx('tick'); raf = requestAnimationFrame(tick); };
  ['pointerdown', 'keydown'].forEach(ev => b.addEventListener(ev, start));
  ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur'].forEach(ev => b.addEventListener(ev, stop));
}
// A silly original scream: a sawtooth voice swept up and then down through a vowel-like filter, with a wobble.
function scream(){
  if(!ensureAudio() || !actx || !audioUnlocked) return;
  try{
    const t = actx.currentTime, o = actx.createOscillator(), f = actx.createBiquadFilter(), g = actx.createGain(), lfo = actx.createOscillator(), lg = actx.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(760, t + .25); o.frequency.exponentialRampToValueAtTime(150, t + 1.25);
    f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(1500, t + .3); f.frequency.linearRampToValueAtTime(600, t + 1.2);
    lfo.frequency.value = 9; lg.gain.value = 22; lfo.connect(lg); lg.connect(o.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.5, t + .05); g.gain.setValueAtTime(.5, t + .9); g.gain.linearRampToValueAtTime(0, t + 1.3);
    o.connect(f); f.connect(g); g.connect(sfxBus || actx.destination); o.start(t); lfo.start(t); o.stop(t + 1.35); lfo.stop(t + 1.35);
  }catch(e){}
}
function nukeData(){
  window.__nuked = true;                          // stop the tracker re-saving anything after the wipe
  // wipe first, so even closing the tab mid-explosion leaves nothing behind
  try{ Object.keys(localStorage).filter(k => k.startsWith('fdh-') && !['fdh-acct', 'fdh-sync'].includes(k)).forEach(k => localStorage.removeItem(k)); }catch(e){}
  document.body.classList.add('nuke'); sfx('nuke'); scream();
  if(settings.motion){
    const N = LOW ? 14 : 30;
    for(let i = 0; i < N; i++) setTimeout(() => {
      const x = FR.x + FR.w * (.08 + rng() * .84), y = FR.y + FR.h * (.06 + rng() * .88), nm = ['boom', 'blast', 'bighit'][i % 3];
      vfx(nm, x, y, {scale:2 + rng() * 2.6, add:true, force:true}); sparks(x, y, 10, 'p_flare', GOLD, {speed:260, g:60, size:30});
      if(i % 3 === 0) sfx('boom');
    }, i * (1800 / N));
  }
  setTimeout(() => { $('#flash').classList.add('go'); sfx('nuke'); }, 2000);
  setTimeout(() => { try{ Object.keys(localStorage).filter(k => k.startsWith('fdh-') && !['fdh-acct', 'fdh-sync'].includes(k)).forEach(k => localStorage.removeItem(k)); }catch(e){} try{ location.reload(); }catch(e){} }, 2800);
  setTimeout(() => { document.body.classList.remove('nuke'); $('#flash').classList.remove('go'); show('screen-menu'); }, 4200);   // only reached if the reload was blocked
}
$('#btn-reset').addEventListener('click', () => { sfx('open'); resetStep1(); });

function renderStats(){
  const tile = (n,t) => `<div class="stat-tile"><span class="n">${n}</span><span class="t">${t}</span></div>`;
  const a = stats.tenk, b = stats.pig, total = a.games + b.games;
  let h = `<div class="label">Overall</div><div class="stat-grid">
    ${tile(total, 'Games played')}${tile(pct(a.wins+b.wins, total), 'Win rate')}${tile(stats.streak, 'Win streak')}${tile(stats.bestStreak, 'Best streak')}</div>
    <div class="label">Collection</div><div class="stat-grid">
    ${tile(fmt(L.coins), 'Coins')}${tile(Object.keys(ach).length + '/' + Object.keys(ACH).length, 'Achievements')}${tile(fmt((L.tasks_daily||0) + (L.tasks_weekly||0)), 'Tasks done')}${tile(fmt(L.days||0), 'Days played')}</div>
    <div class="label">10,000</div><div class="stat-grid">
    ${tile(`${a.wins}/${a.games}`, 'Wins')}${tile(fmt(a.bestTurn), 'Best banked turn')}${tile(a.busts, 'Busts')}</div>
    <div class="label">Pig</div><div class="stat-grid">
    ${tile(`${b.wins}/${b.games}`, 'Wins')}${tile(b.bestBank, 'Best bank')}${tile(b.busts, 'Busts')}</div>
    <div class="label">Wins by bot skill</div>` +
    ['easy','medium','hard'].map(k => `<div class="lvl-row"><span>${LEVEL_LABEL[k]}</span><span>${stats.levels[k].w} of ${stats.levels[k].g} (${pct(stats.levels[k].w, stats.levels[k].g)})</span></div>`).join('') +
    `<div class="label">Recent games</div>` +
    (stats.history.length ? '<ul class="hist">' + stats.history.map(g =>
      `<li><span><span class="res ${g.won?'w':'l'}">${g.won?'Won':'Lost'}</span> ${g.mode==='tenk'?'10,000':'Pig'} vs ${g.bots} ${LEVEL_LABEL[g.level]} bot${g.bots>1?'s':''}${g.detail?' · '+esc(g.detail):''}</span><span class="when">${ago(g.t)}</span></li>`).join('') + '</ul>'
      : '<p class="empty">No games yet. Play one against the bots and it shows up here.</p>');
  $('#stats-body').innerHTML = h;
}
/* ---------- 9. Game options screen ---------- */
const LEVEL_HELP = {
  tenk: {easy:'Banks early and grabs the most points available. Friendly.',
         medium:'Weighs risk, though a little erratic. A fair match.',
         hard:'Keeps dice in hand, plays the endgame carefully, and takes risks when you are close to winning.'},
  pig:  {easy:'Banks around 11 to 17 and ignores the score to beat.',
         medium:'Chases the leader, then banks. Looks at how many players are still to go.',
         hard:'Pushes further when more players follow it, and never banks below the score to beat.'}
};
// Humans share this device (pass-and-play). Humans plus bots must be 2 to 4 players.
const COUNT_DEFS = [
  {key:'humans', label:'Human players', choices:[[1,'1'],[2,'2'],[3,'3'],[4,'4']], help:v => v===1 ? 'Just you.' : `${v} people share this device and pass it around.`},
  {key:'bots',   label:'Bots', choices:[[0,'0'],[1,'1'],[2,'2'],[3,'3']], help:v => v===0 ? 'No bots.' : `${v} bot${v>1?'s':''} at the table.`}
];
function normalizeCounts(o, changed){
  if(o.humans + o.bots < 2){ if(changed==='humans') o.bots = 1; else o.humans = 2 - o.bots; }
  if(o.humans + o.bots > 4){ if(changed==='humans') o.bots = 4 - o.humans; else o.humans = 4 - o.bots; }
}
const OPTION_DEFS = {
  tenk: [
    ...COUNT_DEFS,
    {key:'level', label:'Bot skill', choices:[['easy','Easy'],['medium','Medium'],['hard','Hard']], help:v => LEVEL_HELP.tenk[v]},
    {key:'start', label:'Who goes first', choices:[['rolloff','Roll-off'],['first','Player 1'],['random','Random']],
      help:v => v==='rolloff' ? 'House rule: everyone rolls one die, highest goes first, ties re-roll.' : v==='first' ? 'Player 1 takes the first turn.' : 'The first player is picked at random.'}],
  pig: [
    ...COUNT_DEFS,
    {key:'level', label:'Bot skill', choices:[['easy','Easy'],['medium','Medium'],['hard','Hard']], help:v => LEVEL_HELP.pig[v]},
    {key:'order', label:'Turn order', choices:[['random','Random'],['first','I go first'],['last','I go last']],
      help:v => v==='last' ? 'Going last is an edge: you know the exact score to beat.' : v==='first' ? 'Going first means you set the bar with no information.' : 'Seats are shuffled.'}]
};
let optMode = 'tenk';
function renderOptions(mode){
  optMode = mode;
  $('#opt-title').textContent = mode==='tenk' ? '10,000' : 'Pig';
  $('#opt-sub').textContent = mode==='tenk' ? 'Race to exactly 10,000 against bots.' : 'One die, one turn each. Beat the highest bank.';
  $('#opt-rules').innerHTML = RULES[mode];
  const box = $('#opt-fields');
  box.innerHTML = OPTION_DEFS[mode].map(f => `
    <div class="field"><div class="label" id="lbl-${f.key}">${f.label}</div>
      <div class="seg" role="radiogroup" aria-labelledby="lbl-${f.key}" data-key="${f.key}">
        ${f.choices.map(([v,t]) => `<button type="button" role="radio" data-v="${v}">${t}</button>`).join('')}</div>
      <p class="help" id="help-${f.key}"></p></div>`).join('');
  syncOptionsUI();
}
function syncOptionsUI(){
  const cur = options[optMode];
  OPTION_DEFS[optMode].forEach(f => {
    $$(`.seg[data-key="${f.key}"] button`, $('#opt-fields')).forEach(b => b.setAttribute('aria-checked', String(String(cur[f.key]) === b.dataset.v)));
    $(`#help-${f.key}`).textContent = (f.key==='level' && cur.bots===0) ? 'No bots in this game.' : f.help(cur[f.key]);
  });
  renderNames();
}
// Name fields for human players 2 to 4 (player 1 uses the name from Settings).
function renderNames(){
  const cur = options[optMode], box = $('#opt-names');
  if(cur.humans < 2){ box.innerHTML = ''; return; }
  let h = `<div class="label">Player names</div><p class="help">Player 1 is ${esc(playerName() === 'You' ? 'you (change your name in Settings)' : playerName())}.</p>`;
  for(let i=2; i<=cur.humans; i++)
    h += `<input type="text" data-name="${i-2}" maxlength="14" autocomplete="off" aria-label="Player ${i} name" placeholder="Player ${i}" value="${esc(cur.names[i-2] || '')}">`;
  box.innerHTML = h;
}
$('#opt-names').addEventListener('input', e => {
  const el = e.target.closest('input[data-name]'); if(!el) return;
  options[optMode].names[+el.dataset.name] = el.value.slice(0,14);
  saveJSON('fdh-opt-' + optMode, options[optMode]);
});
$('#opt-fields').addEventListener('click', e => {
  const b = e.target.closest('button'); if(!b) return;
  const key = b.closest('.seg').dataset.key;
  options[optMode][key] = (key==='bots' || key==='humans') ? +b.dataset.v : b.dataset.v;
  if(key==='bots' || key==='humans') normalizeCounts(options[optMode], key);
  saveJSON('fdh-opt-' + optMode, options[optMode]); syncOptionsUI(); sfx('toggle');
});
$$('.mode-card[data-mode]').forEach(c => c.addEventListener('click', () => { sfx('nav'); if(c.dataset.mode==='run'){ runOpen(); return; } renderOptions(c.dataset.mode); show('screen-options'); }));
$('#opt-start').addEventListener('click', () => { startGame(optMode); });
