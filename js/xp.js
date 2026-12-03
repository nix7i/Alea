"use strict";
/* ---------- XP, levels and the Battle Pass ----------
   XP lives in L.xp (saved with your other lifetime counters). L.passcl lists the levels whose reward you already claimed.
   L.xpbf = 1 means the one-time "catch-up" for old saves has already run, so it can never give XP twice. */
const PASS_MAX = 50;
const xpToNext = lv => 100 + 12 * lv;                                   // XP needed to go from level lv to lv+1
const XP_AT = lv => { let t = 0; for(let i = 0; i < lv; i++) t += xpToNext(i); return t; };   // total XP needed to reach level lv
const XP_GAIN = {game:10, win:20, round:8, boss:25, clear:100, daily:30, weekly:60, dbonus:60, wbonus:200};   // what each thing is worth
const XP_ACH = {e:20, m:50, h:120, x:300};                              // achievements, by difficulty tier
function levelOf(xp){ let lv = 0; while(lv < PASS_MAX && xp >= XP_AT(lv + 1)) lv++; return lv; }

/* The reward for each level. Skins on every 10th level, chests on most even levels, coins on the odd ones. */
const PASS_SKIN = {}; SKINS.forEach(s => { if(s.pass) PASS_SKIN[s.pass] = s.id; });
const PASS = [null];
for(let l = 1; l <= PASS_MAX; l++){
  let r;
  if(PASS_SKIN[l]) r = {t:'skin', id:PASS_SKIN[l]};
  else if(l === 49) r = {t:'chest', id:'gilded'};
  else if(l === 45) r = {t:'chest', id:'frost'};
  else if(l === 25 || l === 35) r = {t:'chest', id:'royal'};
  else if(l % 5 === 0 || (l > 30 && l % 2 === 0)) r = {t:'chest', id:'iron'};
  else if(l % 2 === 0) r = {t:'chest', id:'wood'};
  else r = {t:'coins', n:40 + l * 5};
  PASS.push(r);
}
const chestName = id => (CHESTS.find(c => c.id === id) || {name:id}).name;
const rewardText = r => r.t === 'coins' ? `${fmt(r.n)} coins` : r.t === 'chest' ? chestName(r.id) : SKIN_BY[r.id].name + ' dice';
const rewardArt = r => r.t === 'coins' ? '<i class="coin big"></i>' : r.t === 'chest' ? `<span class="chest idle" style="--cu:url('${chestURL(r.id)}');--cs:1.5"></span>` : skFace(SKIN_BY[r.id]);

/* ---- gaining XP ---- */
function gainXP(n, why){
  if(!n || n < 0) return; const before = levelOf(L.xp || 0); L.xp = (L.xp || 0) + n; const after = levelOf(L.xp); lifeSave();
  if(after > before){ toast(`Level ${after}! A new battle pass reward is ready.`); sfx('achieve'); }
  renderXPBar(); if(!$('#screen-pass').hidden) renderPass();
}
/* called from track() in progress.js for every counted event (sandbox never reaches it) */
function xpEvent(name, d){
  if(name === 'game') gainXP(XP_GAIN.game + (d.won ? XP_GAIN.win : 0));
  else if(name === 'round') gainXP(XP_GAIN.round + (d.boss ? XP_GAIN.boss : 0));
  else if(name === 'clear') gainXP(XP_GAIN.clear);
}

/* ---- one-time catch-up for saves made before XP existed ---- */
function xpBackfill(){
  if(L.xpbf) return; L.xpbf = 1;                                        // flagged FIRST, so it can never run twice
  let xp = 0; Object.keys(ach).forEach(id => { if(ACH[id]) xp += XP_ACH[ACH[id].tier] || 0; });
  xp += (L.games || 0) * XP_GAIN.game + (L.wins || 0) * XP_GAIN.win + (L.alea_rounds || 0) * XP_GAIN.round + (L.alea_boss || 0) * XP_GAIN.boss + (L.alea_clear || 0) * XP_GAIN.clear
      + (L.tasks_daily || 0) * XP_GAIN.daily + (L.tasks_weekly || 0) * XP_GAIN.weekly + (L.perfect_days || 0) * XP_GAIN.dbonus + (L.perfect_weeks || 0) * XP_GAIN.wbonus;
  L.xp = (L.xp || 0) + xp; lifeSave();
  if(xp > 0) setTimeout(() => openModal({title:'Welcome to the Battle Pass', body:`<p>We counted your past games, tasks and achievements and gave you <b>${fmt(xp)} XP</b>. You are now <b>level ${levelOf(L.xp)}</b>.</p><p>Open the Tasks tab and tap the level bar to claim your rewards. This only happens once.</p>`, actions:[{label:'Nice', primary:true}]}), 900);
}

/* ---- the level bar (top of Tasks) ---- */
function renderXPBar(){
  const el = $('#xpbar'); if(!el) return; const xp = L.xp || 0, lv = levelOf(xp), maxed = lv >= PASS_MAX;
  const have = xp - XP_AT(lv), need = maxed ? 1 : xpToNext(lv), ready = passReady().length;
  el.innerHTML = `<span class="xp-lv"><small>LEVEL</small><b>${lv}</b></span><span class="xp-mid"><span class="xp-track"><i style="width:${maxed ? 100 : Math.min(100, have / need * 100)}%"></i></span>
    <small>${maxed ? 'Max level reached' : `${fmt(have)} / ${fmt(need)} XP`} · Battle pass${ready ? ` · <b class="xp-ready">${ready} to claim</b>` : ''}</small></span><span class="xp-go" aria-hidden="true">›</span>`;
}
const passReady = () => { const lv = levelOf(L.xp || 0), got = L.passcl || [], out = []; for(let l = 1; l <= lv; l++) if(!got.includes(l)) out.push(l); return out; };

/* ---- claiming ---- */
function claimLevel(l, quiet){
  L.passcl = L.passcl || []; if(l > levelOf(L.xp || 0) || L.passcl.includes(l)) return false;
  L.passcl.push(l); const r = PASS[l];
  if(r.t === 'coins') addCoins(r.n); else if(r.t === 'chest') grantChest(r.id); else grantSkin(r.id);
  lifeSave(); if(!quiet){ sfx('bank'); toast(`Level ${l}: ${rewardText(r)}${r.t === 'chest' ? ' (in your Inventory)' : ''}`); }
  return true;
}
function claimAll(){ const list = passReady(); if(!list.length) return; list.forEach(l => claimLevel(l, true)); sfx('bank'); toast(`Claimed ${list.length} rewards`); renderPass(); renderXPBar(); }

/* ---- the Battle Pass screen: a tall list, one row per level ---- */
function renderPass(){
  const xp = L.xp || 0, lv = levelOf(xp), got = L.passcl || [], ready = passReady().length;
  $('#pass-sum').innerHTML = `<b>Level ${lv}</b> <small>${fmt(xp)} XP total</small>`;
  const all = $('#pass-all'); all.disabled = !ready; all.textContent = ready ? `Claim all (${ready})` : 'Nothing to claim';
  $('#pass-list').innerHTML = PASS.slice(1).map((r, i) => { const l = i + 1, done = got.includes(l), open = l <= lv && !done, big = r.t === 'skin';
    return `<div class="pl${done ? ' done' : ''}${open ? ' open' : ''}${l > lv ? ' lock' : ''}${big ? ' big' : ''}${l === lv + 1 ? ' next' : ''}" data-lv="${l}"><span class="pl-n">${l}</span><span class="pl-art">${rewardArt(r)}</span>
      <span class="pl-txt"><b>${esc(rewardText(r))}</b><small>${r.t === 'skin' ? 'Exclusive skin' : r.t === 'chest' ? 'Chest' : 'Coins'}</small></span>
      ${open ? `<button type="button" class="btn small primary" data-pc="${l}">Claim</button>` : `<span class="pl-st">${done ? 'Claimed' : l === lv + 1 ? fmt(XP_AT(l) - xp) + ' XP to go' : 'Locked'}</span>`}</div>`; }).join('');
}
function openPass(){ renderPass(); show('screen-pass'); const t = $('#pass-list .open, #pass-list .next'); if(t) setTimeout(() => t.scrollIntoView({block:'center'}), 60); }
$('#xpbar').addEventListener('click', () => { sfx('tick'); openPass(); });
$('#screen-pass').addEventListener('click', e => {
  const c = e.target.closest('[data-pc]'); if(c){ if(claimLevel(+c.dataset.pc)){ renderPass(); renderXPBar(); } return; }
  if(e.target.closest('#pass-all')) claimAll();
});

xpBackfill(); renderXPBar();
