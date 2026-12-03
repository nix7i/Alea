"use strict";
/* ---------- Shop: chests, dice skins and the collection ----------
   Data: SKINS (skins-data.js, one entry per collectible skin) and CHESTS (below).
   Saved in 'fdh-skins': {own:[skin ids], eq:'equipped skin id or empty string'}.
   Flow of opening a chest: pay -> roll the result right away and save it (so closing the page can never lose it) -> then play the show:
   chest shakes -> opens -> a reel of skins spins and slows down onto the result -> reveal. A duplicate is sold for coins automatically.
   The equipped skin is applied with applyDieSkin(): it sets a CSS variable with the picture, and css/dieskin.css draws it on every die. */
const RNAME = {s:'Starter', c:'Common', u:'Uncommon', r:'Rare', e:'Epic', l:'Legendary'}, RORDER = ['c', 'u', 'r', 'e', 'l'];
const RCOL = {s:'#e8dfc4', c:'#aab4cc', u:'#52d6a4', r:'#4aa8ff', e:'#c77dff', l:'#ffb02e'};
const SELL = {c:45, u:110, r:270, e:650, l:1600};                    // what a duplicate is worth: a bit under the chest it is most often found in
const CHESTS = [
  {id:'wood',   name:'Wooden Chest',  cost:60,   glow:'#d9a066', odds:{c:70, u:24, r:5.5, e:.5, l:0}},
  {id:'iron',   name:'Iron Chest',    cost:150,  glow:'#c9d0e4', odds:{c:40, u:40, r:16, e:3.5, l:.5}},
  {id:'royal',  name:'Royal Chest',   cost:350,  glow:'#ffd35a', odds:{c:15, u:35, r:35, e:13, l:2}},
  {id:'frost',  name:'Frost Chest',   cost:800,  glow:'#8fd8ff', odds:{c:0, u:15, r:45, e:33, l:7}},
  {id:'gilded', name:'Gilded Chest',  cost:2000, glow:'#ffb02e', odds:{c:0, u:0, r:30, e:50, l:20}}
];
// The six starter dice colours: always owned, never drop from chests. 'color' is the key used by the colour themes in css (data-dice).
const STARTERS = [['ivory', 'Ivory'], ['cherry', 'Cherry'], ['ocean', 'Ocean'], ['jade', 'Jade'], ['gold', 'Gold'], ['onyx', 'Onyx']].map(([k, n]) => ({id:'c_' + k, name:n, r:'s', color:k}));
SKINS.unshift(...STARTERS);
const CHEST_SKINS = SKINS.filter(s => s.r !== 's' && !s.pass);       // skins with a 'pass' level come from the battle pass only, never from chests
const SKIN_BY = {}; SKINS.forEach(s => { SKIN_BY[s.id] = s; });
let SH = Object.assign({own:[], eq:'', inv:{}}, loadJSON('fdh-skins', {}));   // inv = chests you own and haven't opened yet, e.g. {wood:2}
if(!SH.inv || typeof SH.inv !== 'object') SH.inv = {};
SH.own = SH.own.filter(id => SKIN_BY[id]);
// Ivory, Cherry and Ocean are always yours. Jade, Gold and Onyx are earned from Alea achievements (the ones with a 'skin' tag in progress.js).
const earnedStarter = k => Object.keys(ACH).some(a => ach[a] && ACH[a].skin === k);
function syncStarters(){ let ch = false; STARTERS.forEach(s => { const ok = ['ivory', 'cherry', 'ocean'].includes(s.color) || earnedStarter(s.color); if(ok && !SH.own.includes(s.id)){ SH.own.push(s.id); ch = true; } });
  if(!SH.v){ SH.v = 2; const bad = STARTERS.filter(s => !earnedStarter(s.color) && !['ivory', 'cherry', 'ocean'].includes(s.color)).map(s => s.id); SH.own = SH.own.filter(id => !bad.includes(id)); ch = true; }   // one-time: take back locked colours given by an earlier version
  if(ch) shSave(); }
if(!SKIN_BY[SH.eq]) SH.eq = 'c_' + (SKIN_VARS[settings.dice] ? settings.dice : 'ivory');                     // first run after the update: keep the colour you were using
const colorDie = (k, n, px) => { const v = SKIN_VARS[k]; return `<span class="die flat noskin" style="--die:${px}px;--die-bg:${v[0]};--pip:${v[1]};--pip-one:${v[2]}" data-v="${n}" aria-hidden="true">${pipsHTML(n)}</span>`; };
const faceOf = (s, n, px) => s.color ? colorDie(s.color, n, px) : skFace(s, n);
const shSave = () => { if(!window.__nuked) saveJSON('fdh-skins', SH); };
// CSS variables holding url() are resolved relative to the CSS file, so make the address absolute first (data: addresses stay as they are)
const absURL = p => /^(data|blob):/.test(p) ? p : new URL(p, location.href).href;
syncStarters();
const skinURL = id => absURL(assetURL('img/skins/' + id + '.png'));
const chestURL = id => absURL(assetURL('img/chests/' + id + '.png'));
const homeChest = r => CHESTS.slice().sort((a, b) => b.odds[r] - a.odds[r] || a.cost - b.cost)[0];      // the chest where a rarity is most common

/* ---- equipping a skin (and drawing it) ---- */
function applyDieSkin(){
  const root = document.documentElement, s = SKIN_BY[SH.eq];
  if(!s || !SH.own.includes(s.id)) return applyDieSkin(SH.eq = 'c_ivory');
  if(s.color){ delete root.dataset.dieimg; root.style.removeProperty('--skimg'); if(settings.dice !== s.color){ settings.dice = s.color; saveJSON('fdh-settings', settings); } applySettings(); return; }   // a starter colour
  root.style.setProperty('--skimg', `url("${skinURL(s.id)}")`); root.dataset.dieimg = s.px ? 'px' : 'sm';
}
const skFace = (s, n = 6) => `<span class="skface${s.px ? ' px' : ''}" style="--img:url('${skinURL(s.id)}');--n:${n - 1}"></span>`;

/* ---- picking a result ---- */
function pickRarity(odds){ let t = rng() * RORDER.reduce((a, r) => a + odds[r], 0); for(const r of RORDER){ t -= odds[r]; if(t < 0 && odds[r] > 0) return r; } return RORDER.find(r => odds[r] > 0); }
const pickSkin = r => { const p = SKINS.filter(s => s.r === r && !s.pass); return p[Math.floor(rng() * p.length)]; };

/* ---- chest inventory: chests from tasks and the battle pass wait here until you open them (free) ---- */
const invCount = () => CHESTS.reduce((n, c) => n + (SH.inv[c.id] || 0), 0);
function grantChest(cid, n = 1){ if(!CHESTS.some(c => c.id === cid)) return; SH.inv[cid] = (SH.inv[cid] || 0) + n; shSave(); try{ renderShop(); }catch(e){} }
function grantSkin(id){ if(!SKIN_BY[id] || SH.own.includes(id)) return false; SH.own.push(id); shSave(); try{ renderShop(); refreshAvatars(); }catch(e){} return true; }

/* ---- the Shop screen ---- */
let shopTab = 'chests';
function renderShop(){
  const el = $('#shop-body'); if(!el) return;
  $$('#shop-tabs button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.v === shopTab)));
  $('#shop-tabs [data-v="coll"]').textContent = `Inventory${invCount() ? ' (' + invCount() + ')' : ''}`;
  el.innerHTML = shopTab === 'chests' ? chestsHTML() : collectionHTML(); syncSegs(); requestAnimationFrame(syncSegs);
}
function chestsHTML(){
  return '<p class="sub">Open chests to find dice skins. Better chests have better odds. Doubles are sold for coins.</p>' + CHESTS.map(c => {
    const can = L.coins >= c.cost;
    return `<article class="chest-card" style="--glow:${c.glow}"><div class="cc-art"><span class="chest idle" style="--cu:url('${chestURL(c.id)}');--cs:2.4"></span></div>
      <div class="cc-info"><h3>${c.name}</h3><div class="odds">${RORDER.filter(r => c.odds[r] > 0).map(r => `<span style="--c:${RCOL[r]}">${RNAME[r]} ${c.odds[r]}%</span>`).join('')}</div>
      <button type="button" class="btn ${can ? 'primary' : ''}" data-open="${c.id}"${can ? '' : ' disabled'}><i class="coin"></i> ${fmt(c.cost)}${can ? '' : ` <small>(${fmt(c.cost - L.coins)} more)</small>`}</button></div></article>`; }).join('');
}
function collectionHTML(){
  const got = SH.own.filter(id => !SKIN_BY[id].color).length;
  const mine = CHESTS.filter(c => SH.inv[c.id] > 0);
  const inv = `<h4 class="coll-h" style="--c:#f2b84b">Your chests <small>${invCount()}</small></h4>` + (mine.length ? `<div class="inv-row">${mine.map(c => `<button type="button" class="inv-chest" style="--glow:${c.glow}" data-free="${c.id}"><span class="chest idle" style="--cu:url('${chestURL(c.id)}');--cs:1.6"></span><b>${c.name}</b><em>x${SH.inv[c.id]}</em><small>Tap to open</small></button>`).join('')}</div>` : '<p class="sub">No chests waiting. Complete tasks and climb the battle pass to earn them.</p>');
  const pass = SKINS.filter(s => s.pass).sort((a, b) => a.pass - b.pass);
  const passHTML = `<h4 class="coll-h" style="--c:#f2b84b">Battle pass <small>${pass.filter(s => SH.own.includes(s.id)).length}/${pass.length}</small></h4><div class="coll-grid">${pass.map(s => { const own = SH.own.includes(s.id);
    return `<button type="button" class="sk r-${s.r}${own ? '' : ' locked'}${SH.eq === s.id ? ' eq' : ''}" style="--c:${RCOL[s.r]}" data-sk="${s.id}" aria-label="${own ? esc(s.name) : 'Locked skin'}">${skFace(s)}<span>${own ? esc(s.name) : 'Level ' + s.pass}</span>${SH.eq === s.id ? '<em>On</em>' : ''}</button>`; }).join('')}</div>`;
  return inv + `<div class="coll-top"><b>${got} of ${CHEST_SKINS.length} chest skins</b></div>` +
    SKIN_ORDER.split('').map(r => { const list = SKINS.filter(s => s.r === r && !s.pass), n = list.filter(s => SH.own.includes(s.id)).length;
      return `<h4 class="coll-h" style="--c:${RCOL[r]}">${RNAME[r]} <small>${n}/${list.length}</small></h4><div class="coll-grid">${list.map(s => { const own = SH.own.includes(s.id);
        return `<button type="button" class="sk r-${r}${own ? '' : ' locked'}${SH.eq === s.id ? ' eq' : ''}" data-sk="${s.id}" aria-label="${own ? esc(s.name) : 'Locked skin'}">${s.color ? `<span class="skdie">${colorDie(s.color, 5, 40)}</span>` : skFace(s)}<span>${own ? esc(s.name) : '???'}</span>${SH.eq === s.id ? '<em>On</em>' : ''}</button>`; }).join('')}</div>`; }).join('') + passHTML;
}
function skinModal(id){
  const s = SKIN_BY[id], own = SH.own.includes(id), home = homeChest(s.r);
  const chests = CHESTS.filter(c => c.odds[s.r] > 0).map(c => c.name).join(', ');
  if(!own && s.color){ const a = Object.values(ACH).find(x => x.skin === s.color); openModal({title:`${s.name} dice`, quiet:true, body:`<p>Locked. Unlock it with the achievement <b>${esc(a ? a.n : '')}</b>: ${esc(a ? a.d : '')}.</p>`, actions:[{label:'OK', primary:true}]}); return; }
  if(!own && s.pass){ openModal({title:s.name, quiet:true, body:`<p>Battle pass reward. Reach <b>level ${s.pass}</b> and claim it.</p>`, actions:[{label:'OK', primary:true}]}); return; }
  if(!own){ openModal({title:'Locked skin', quiet:true, body:`<p><b style="color:${RCOL[s.r]}">${RNAME[s.r]}</b> skin. Found in: ${esc(chests)}.</p>`, actions:[{label:'OK', primary:true}]}); return; }
  openModal({title:s.name, quiet:true, body:`<p><b style="color:${RCOL[s.r]}">${RNAME[s.r]}</b> skin. ${s.color ? 'Always yours.' : s.pass ? 'Battle pass exclusive.' : `A duplicate sells for ${fmt(SELL[s.r])} coins.`}</p><div class="faces6">${[1, 2, 3, 4, 5, 6].map(n => s.color ? `<span class="skdie">${colorDie(s.color, n, 40)}</span>` : skFace(s, n)).join('')}</div>`,
    actions:[{label:SH.eq === id ? 'Equipped' : 'Equip', primary:true, onClick:() => { SH.eq = id; shSave(); applyDieSkin(); sfx('pick'); track('skinequip'); renderShop(); }}, {label:'Close'}]});
}
$('#screen-shop').addEventListener('click', e => {
  const t = e.target.closest('#shop-tabs button'); if(t){ sfx('tick'); shopTab = t.dataset.v; renderShop(); return; }
  const o = e.target.closest('[data-open]'); if(o && !o.disabled){ openChest(o.dataset.open); return; }
  const f = e.target.closest('[data-free]'); if(f){ openChest(f.dataset.free, true); return; }
  const k = e.target.closest('[data-sk]'); if(k){ sfx('tick'); skinModal(k.dataset.sk); }
});

/* ---- opening a chest ---- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
let opening = false;
async function openChest(cid, free){
  const c = CHESTS.find(x => x.id === cid); if(opening || !c) return; if(free ? !(SH.inv[cid] > 0) : L.coins < c.cost) return; opening = true;
  if(free) SH.inv[cid]--; else L.coins -= c.cost; const r = pickRarity(c.odds), skin = pickSkin(r), dupe = SH.own.includes(skin.id), refund = dupe ? SELL[r] : 0;
  if(dupe) L.coins += refund; else SH.own.push(skin.id);
  updateCoinUI(); lifeSave(); shSave(); track('chest', {tier:cid, r, dupe, owned:SH.own.filter(id => !SKIN_BY[id].color).length});          // everything is saved BEFORE the show starts
  const ov = document.createElement('div'); ov.className = 'cfx'; ov.style.setProperty('--glow', c.glow);
  ov.innerHTML = `<div class="cfx-burst"></div><div class="cfx-stage"><span class="chest cfx-chest" style="--cu:url('${chestURL(c.id)}');--cs:5"></span>
    <div class="cfx-reel" hidden><i class="cfx-mark"></i><div class="cfx-track"></div></div><div class="cfx-res" hidden></div></div>`;
  document.body.appendChild(ov); requestAnimationFrame(() => ov.classList.add('on'));
  const chest = $('.cfx-chest', ov), fr = n => { chest.style.backgroundPosition = `${n * 100 / 9}% 0`; }, fast = !settings.motion;
  // 1. the chest rattles
  fr(0); sfx('reroll'); if(!fast){ chest.classList.add('shake'); await sleep(900); sfx('reroll'); await sleep(600); chest.classList.remove('shake'); } else await sleep(250);
  // 2. it opens (frames 5 to 9 of the strip)
  sfx('hotdice'); ov.classList.add('flash'); for(let i = 5; i <= 9; i++){ fr(i); await sleep(fast ? 40 : 110); } await sleep(fast ? 60 : 300);
  // 3. the reel
  chest.classList.add('away'); const reel = $('.cfx-reel', ov), strip = $('.cfx-track', ov); reel.hidden = false;
  const N = 46, W = 38, STEP = 92, tiles = Array.from({length:N}, (_, i) => i === W ? skin : pickSkin(pickRarity(c.odds)));
  strip.innerHTML = tiles.map(s => `<div class="rt" style="--c:${RCOL[s.r]}">${skFace(s)}<small>${esc(s.name)}</small></div>`).join('');
  const half = reel.clientWidth / 2, rest = half - (W * STEP + 40) + (rng() - .5) * 36; strip.style.transform = `translateX(${half - 40}px)`; void strip.offsetWidth;
  const dur = fast ? 1200 : 5200; strip.style.transition = `transform ${dur}ms cubic-bezier(.1,.62,.1,1)`; strip.style.transform = `translateX(${rest}px)`;
  let last = -1, t0 = performance.now();
  await new Promise(done => { const tick = () => { const m = new DOMMatrix(getComputedStyle(strip).transform), idx = Math.floor((half - m.m41) / STEP);
      if(idx !== last){ last = idx; sfx('tick'); } if(performance.now() - t0 < dur + 80) requestAnimationFrame(tick); else done(); }; tick(); });
  // 4. the reveal
  const win = $$('.rt', strip)[W]; win.classList.add('win'); $$('.rt', strip).forEach(t => { if(t !== win) t.classList.add('dim'); }); await sleep(fast ? 100 : 650);
  const big = r === 'l' || r === 'e'; sfx(big ? 'win' : r === 'r' ? 'achieve' : 'bank'); if(big){ try{ fxWin(); }catch(e){} try{ stagePulse(PULSE.gold, .9); }catch(e){} }
  reel.hidden = true; const res = $('.cfx-res', ov); res.hidden = false; res.style.setProperty('--c', RCOL[r]);
  res.innerHTML = `<small class="rar">${RNAME[r]}</small><h2>${esc(skin.name)}</h2><div class="faces6">${[1, 2, 3, 4, 5, 6].map(n => skFace(skin, n)).join('')}</div>
    <p class="${dupe ? 'dup' : 'new'}">${dupe ? `Duplicate, sold for <b>+${fmt(refund)}</b> coins` : 'NEW SKIN!'}</p>
    <div class="cfx-act">${dupe ? '' : '<button type="button" class="btn primary" data-a="eq">Equip</button>'}${free ? (SH.inv[cid] > 0 ? `<button type="button" class="btn" data-a="again">Open another (${SH.inv[cid]} left)</button>` : '') : `<button type="button" class="btn${L.coins >= c.cost ? '' : ' ghost'}" data-a="again"${L.coins >= c.cost ? '' : ' disabled'}>Open another <i class="coin"></i>${fmt(c.cost)}</button>`}<button type="button" class="btn ghost" data-a="x">Done</button></div>`;
  res.classList.add('pop');
  res.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if(!b || b.disabled) return; const a = b.dataset.a;
    if(a === 'eq'){ SH.eq = skin.id; shSave(); applyDieSkin(); sfx('pick'); b.textContent = 'Equipped'; b.disabled = true; return; }
    ov.classList.remove('on'); setTimeout(() => { ov.remove(); opening = false; renderShop(); if(a === 'again') openChest(cid, free); }, 250); });
}
applyDieSkin(); renderShop(); try{ refreshAvatars(); }catch(e){}
