"use strict";
/* ---------- Alea: the roguelike run ----------
   Data (gear, bosses, twists, events) is in alea-data.js. This file holds the RULES (how gear changes dice and banks), the run screen and the tutorial.
   RUN is null outside Alea. During a run it holds: round, gold, items[], plan[] (8 rounds, each with a target, bot level, optional boss and twist),
   offers[] (shop), heat, and small per-round counters (streak, bankedThisRound, rally ...). */
const BASE_ROUNDS = [{t:2500,l:'easy'},{t:3000,l:'easy'},{t:3500,l:'medium'},{t:4000,l:'medium'},{t:4500,l:'medium'},{t:5000,l:'medium'},{t:5500,l:'hard'},{t:6500,l:'hard'}];
const LEVELS = ['easy', 'medium', 'hard'], MAXHEAT = 5;
const pickOf = a => a[Math.floor(rng() * a.length)];
let runBest = Object.assign({best:0, wins:0, heat:0, sel:0}, loadJSON('fdh-run', {}));

/* ---- what is switched on right now? A boss can silence a whole kind of gear, but only during its fight (RUN.inFight) ---- */
const roundBoss = () => RUN && RUN.plan && RUN.plan[RUN.round] && RUN.plan[RUN.round].boss ? BOSSES[RUN.plan[RUN.round].boss] : null;
const roundMod = () => RUN && RUN.plan && RUN.plan[RUN.round] && RUN.plan[RUN.round].mod ? MODS[RUN.plan[RUN.round].mod] : null;
const silenced = kind => { const b = roundBoss(); return !!(RUN && RUN.inFight && b && b.silence === kind); };
const rHas = id => !!RUN && RUN.items.includes(id) && !silenced(ITEMS[id].kind);
const runActive = () => RUN ? RUN.items.filter(rHas).map(k => ITEMS[k]) : [];
const fightMod = () => RUN && RUN.inFight ? roundMod() : null;               // twists only count while the round is being played
const fightBoss = () => RUN && RUN.inFight ? roundBoss() : null;
const runMin = () => Math.max(0, ...runActive().map(i => i.minBank || 0), (fightMod() || {}).minBank || 0);
const runTarget = d => Math.max(1500, Math.round(d.raw * (1 + .07 * RUN.heat) / 100) * 100 + d.adj);

/* ---- hooks called by the 10,000 engine (engine.js / tenk.js) ---- */
function runTint(i){ const c = G && G.s && G.s.players[G.s.cur]; if(!RUN || !c || c.isBot) return ''; const it = runActive().find(x => x.tint && x.tint.includes(i)); return it ? ' tinted ' + it.cls : ''; }
function runDice(d, rnd, hot){ runActive().forEach(it => it.dice && it.dice(d, rnd, hot)); }
function runPts(p, idx){ runActive().forEach(it => { if(it.pts) p = it.pts(p, idx); }); return p; }
function runHot(){                                                                  // bonus points for hot dice (and gold from Spark Plug)
  let b = (fightMod() || {}).hotPts || 0; runActive().forEach(it => { b += it.hotPts || 0; });
  if(rHas('spark')) RUN.gold += 1;
  return b;
}
// The bank pipeline: flat bonuses first, then multipliers, then the caps. Result is rounded to 50.
function runBank(n, t){
  const act = runActive(), ctx = {t, n}, b = fightBoss(), m = fightMod();
  act.forEach(it => { if(it.add) ctx.n += it.add(ctx); });
  let mul = 1; act.forEach(it => { if(it.mul) mul *= it.mul(ctx); });
  if(b && b.tax) mul *= 1 - b.tax; if(m && m.tax) mul *= 1 - m.tax;
  n = Math.round(ctx.n * mul / 50) * 50;
  let cap = Infinity; act.forEach(it => { if(it.cap) cap = Math.min(cap, it.cap); }); if(b && b.cap) cap = Math.min(cap, b.cap);
  return Math.max(0, Math.min(n, cap));
}
function runBots(S){ return S.players.filter(q => q.isBot); }
function runBotCheck(S, humanIdx){                                                   // a bot may have been pushed over the target by a boss/curse
  if(S.winner !== null) return; const h = S.players[humanIdx];
  if(h.score >= TARGET) return;
  S.players.forEach((q, i) => { if(q.isBot && q.score >= TARGET && S.winner === null){ S.winner = i; S.winReason = 'race'; } });
}
function runClock(S){ const b = fightBoss(); if(b && b.clock) runBots(S).forEach(q => { q.score += b.clock; }); }
function runAfterBank(S, p, n){
  const R = RUN, b = fightBoss(); R.turns++; R.streak++; R.bankedThisRound = true; R.rally = false;
  if(rHas('hourglass')) runBots(S).forEach(q => { q.score += 200; });
  if(b && b.steal){ const s = Math.round(n * b.steal / 50) * 50; p.score -= s; runBots(S)[0].score += s; logPush(`${b.name} stole ${fmt(s)}`, 'bad'); }
  runClock(S); runBotCheck(S, S.cur);
}
function runBust(S, p, lost){
  const R = RUN, m = fightMod(); R.turns++; R.streak = 0; if(rHas('rally')) R.rally = true;
  if(rHas('net') && !R.netUsed && lost > 0){ R.netUsed = true; const g = Math.floor(lost * .3 / 50) * 50; p.score += g; logPush(`Safety Net saved ${fmt(g)}`, 'good'); }
  if(rHas('thorn')){ p.score = Math.max(0, p.score - 300); logPush('Thorn Crown cost you 300', 'bad'); }
  if(m && m.bust){ p.score = Math.max(0, p.score - m.bust); logPush(`${m.name}: -${m.bust}`, 'bad'); }
  runClock(S); runBotCheck(S, S.cur);
}
function runPills(){
  const out = runActive().filter(i => i.kind === 'die' && i.tint).map(i => `<span class="pill info">${i.name}: die ${i.tint.map(x => x + 1).join(' + ')}</span>`);
  const b = fightBoss(), m = fightMod(); if(b) out.push(`<span class="pill info">Boss: ${b.name}</span>`); if(m) out.push(`<span class="pill info">${m.name}</span>`);
  return out;
}

/* ---- starting a run ---- */
function runPlan(){
  const mid = pickOf(BOSS_POOL.mid), fin = pickOf(BOSS_POOL.final);
  return BASE_ROUNDS.map((b, i) => { const boss = i === 3 ? mid : i === 7 ? fin : null; const mod = !boss && i > 0 && rng() < .55 ? pickOf(Object.keys(MODS)) : null;
    return {raw:b.t, level:b.l, boss, mod, adj:(boss ? BOSSES[boss].targetAdj || 0 : 0) + (mod ? MODS[mod].targetAdj || 0 : 0)}; });
}
function runOpen(){
  RUN = {round:0, gold:8, items:[], offers:[], rr:0, netUsed:false, turns:0, streak:0, bankedThisRound:false, rally:false, nextStart:0, nextBot:0, inFight:false,
    heat:Math.min(runBest.sel || 0, runBest.heat), plan:runPlan()};
  runOffers(true); track('run'); show('screen-run'); renderRun();
  if(!localStorage.getItem('fdh-tut-run')) setTimeout(() => startTutorial('run'), 500);
}

/* ---- the shop ---- */
const price = it => rHas('thrift') ? Math.max(1, Math.ceil(it.cost * .8)) : it.cost;
const rerollCost = () => Math.max(0, 2 + RUN.rr - (rHas('thrift') ? 1 : 0));
function runOffers(fresh){
  const R = RUN; if(fresh) R.rr = 0;
  const pool = Object.keys(ITEMS).filter(k => !R.items.includes(k));
  const w = k => ({c:Math.max(2, 10 - R.round), u:4 + R.round, r:1 + R.round * .9})[ITEMS[k].r];       // rare gear shows up more as the run goes on
  R.offers = [];
  while(R.offers.length < 3 && pool.length){ let t = pool.reduce((a, k) => a + w(k), 0) * rng(), i = 0; for(; i < pool.length - 1; i++){ t -= w(pool[i]); if(t <= 0) break; } R.offers.push(pool.splice(i, 1)[0]); }
}
let gearSel = null;
const gearIcon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${GLYPH[k] || ''}</svg>`;
function renderGear(){
  const R = RUN, order = ['die', 'relic', 'cursed'], nb = R.plan[R.round].boss ? BOSSES[R.plan[R.round].boss] : null;
  $('#gear-n').textContent = `${R.items.length}/${order.reduce((a, k) => a + CAP[k], 0)}`;
  $('#run-gear').innerHTML = '<div class="slots">' + order.map((kind, gi) => {
    const own = R.items.filter(k => ITEMS[k].kind === kind), mute = nb && nb.silence === kind ? ' mute' : '';
    return Array.from({length: CAP[kind]}, (_, i) => { const k = own[i], gap = i === 0 && gi > 0 ? ' gap' : '';
      return k ? `<button type="button" class="slot k-${kind} r-${ITEMS[k].r} filled${gap}${mute}${gearSel === k ? ' sel' : ''}" data-gear="${k}" aria-label="${esc(ITEMS[k].name)}: ${esc(ITEMS[k].desc)}">${gearIcon(k)}</button>`
               : `<span class="slot k-${kind}${gap}${mute}" aria-label="Empty ${KIND[kind]} slot"></span>`; }).join('');
  }).join('') + '</div><p class="help" id="gear-cap"></p>';
  const k = gearSel && R.items.includes(gearSel) ? gearSel : null, g = k && ITEMS[k];
  $('#gear-cap').innerHTML = g ? `<b>${esc(g.name)}</b> <small>${RARITY[g.r]}</small>: ${esc(g.desc)} <button type="button" class="sell" data-sell="${k}">Sell +${Math.floor(g.cost / 2)}</button>`
    : (R.items.length ? 'Tap a slot to see what it does.' : 'Empty slots: 2 dice, 3 relics, 2 cursed. Buy gear above.') + (nb && nb.silence ? ` <span class="boss">${nb.name} will switch off your ${KIND[nb.silence].toLowerCase()}s.</span>` : '');
}
$('#run-gear').addEventListener('click', e => {
  const s = e.target.closest('[data-sell]');
  if(s){ const k = s.dataset.sell; RUN.items = RUN.items.filter(x => x !== k); RUN.gold += Math.floor(ITEMS[k].cost / 2); gearSel = null; sfx('bank'); track('sell'); renderRun(); return; }
  const b = e.target.closest('[data-gear]'); if(!b) return; sfx('tick'); gearSel = gearSel === b.dataset.gear ? null : b.dataset.gear; renderGear();
});
function renderRun(){
  const R = RUN, d = R.plan[R.round], n = k => R.items.filter(i => ITEMS[i].kind === k).length, bs = d.boss && BOSSES[d.boss], md = d.mod && MODS[d.mod];
  const lvl = LEVEL_LABEL[bs && bs.level || d.level], tgt = runTarget(d);
  $('#run-gold').textContent = `${R.gold} gold`;
  const road = R.plan.map((r, i) => `<i class="pip${i < R.round ? ' done' : ''}${i === R.round ? ' cur' : ''}${r.boss ? ' boss' : ''}" title="${r.boss ? esc(BOSSES[r.boss].name) : 'Round ' + (i + 1)}"></i>`).join('');
  const bossNames = R.plan.map((r, i) => r.boss ? `${i + 1}: ${BOSSES[r.boss].name}` : '').filter(Boolean).join(' · ');
  const heat = R.round === 0 && runBest.heat > 0 ? `<div class="heat"><span>Heat <b>${R.heat}</b></span><button type="button" class="btn small ghost" data-heat="-1"${R.heat <= 0 ? ' disabled' : ''} aria-label="Lower heat">-</button><button type="button" class="btn small ghost" data-heat="1"${R.heat >= runBest.heat ? ' disabled' : ''} aria-label="Raise heat">+</button><small>${R.heat ? `targets +${R.heat * 7}%, bots start +${R.heat * 150}` : 'normal'}</small></div>` : '';
  $('#run-next').innerHTML = `<div class="road">${road}</div><small class="road-n">Bosses ${esc(bossNames)}</small>
    <div><b>Round ${R.round + 1} of ${R.plan.length}</b> · race ${/^[AEIOU]/.test(lvl) ? 'an' : 'a'} ${lvl} bot to ${fmt(tgt)}.</div>
    ${bs ? `<div class="boss">Boss, ${esc(bs.name)}: ${esc(bs.note)}</div>` : ''}${md ? `<div class="twist">Twist, ${esc(md.name)}: ${esc(md.desc)}</div>` : ''}${heat}`;
  const rc = rerollCost();
  $('#run-reroll').textContent = `Reroll ${rc ? rc + ' gold' : 'free'}`; $('#run-reroll').disabled = R.gold < rc;
  $('#run-shop').innerHTML = R.offers.map(k => { const it = ITEMS[k], own = R.items.includes(k), full = n(it.kind) >= CAP[it.kind], c = price(it), can = !own && !full && R.gold >= c;
    return `<button class="item k-${it.kind} r-${it.r}" data-buy="${k}"${can ? '' : ' disabled'}><span class="badge">${KIND[it.kind]} <small>${RARITY[it.r]}</small></span><b>${it.name}</b><span>${it.desc}</span><em>${own ? 'Owned' : full ? 'No free slot (sell one)' : c + ' gold'}</em></button>`; }).join('');
  renderGear();
}
$('#run-shop').addEventListener('click', e => { const b = e.target.closest('[data-buy]'); if(!b || b.disabled) return;
  const it = ITEMS[b.dataset.buy]; RUN.gold -= price(it); RUN.items.push(b.dataset.buy); track('buy'); sfx('bank'); renderRun(); });
$('#run-reroll').addEventListener('click', () => { const c = rerollCost(); if(RUN.gold < c) return; RUN.gold -= c; RUN.rr++; runOffers(false); sfx('roll'); track('shopreroll'); renderRun(); });
$('#run-next').addEventListener('click', e => { const b = e.target.closest('[data-heat]'); if(!b || b.disabled) return; RUN.heat = Math.max(0, Math.min(runBest.heat, RUN.heat + +b.dataset.heat)); runBest.sel = RUN.heat; saveJSON('fdh-run', runBest); sfx('tick'); renderRun(); });
$('#run-back').addEventListener('click', () => { sfx('back'); show('screen-mode'); });
$('#run-help').addEventListener('click', () => startTutorial('run'));
$('#run-go').addEventListener('click', runStartRound);

/* ---- playing a round ---- */
function runStartRound(){
  const R = RUN, d = R.plan[R.round], bs = d.boss ? BOSSES[d.boss] : null, md = d.mod ? MODS[d.mod] : null;
  R.inFight = true; R.netUsed = false; R.turns = 0; R.streak = 0; R.bankedThisRound = false; R.rally = false;
  TARGET = runTarget(d); LOOSE = true; GET_ON_BOARD = 0;
  const me = {name:(settings.name || '').trim() || 'You', isBot:false, level:null, onBoard:true, score:runActive().reduce((a, i) => a + (i.start || 0), 0) + (md && md.start || 0) + R.nextStart};
  let lvl = bs && bs.level || d.level; if(md && md.harder) lvl = LEVELS[Math.min(2, LEVELS.indexOf(lvl) + 1)];
  const botScore = (bs && bs.botStart || 0) + (md && md.botStart || 0) + runActive().reduce((a, i) => a + (i.botStart || 0), 0) + R.heat * 150 + R.nextBot;
  R.nextStart = 0; R.nextBot = 0;
  const bots = Array.from({length:bs && bs.bots || 1}, (_, i) => ({name:BOT_NAMES[(R.round * 3 + i * 2) % BOT_NAMES.length], isBot:true, level:lvl, score:botScore, onBoard:true}));
  G = {id:++gameCounter, mode:'tenk', humans:1, opts:{...options.tenk}, s:null, table:{type:'ghost', n:6}, sel:new Set(), status:'', log:[], busy:false, paused:false, resolve:null};
  $('#screen-game').dataset.mode = 'tenk'; $('#g-title').textContent = `Round ${R.round + 1}/${R.plan.length}${bs ? ' · ' + bs.name : md ? ' · ' + md.name : ''}`; $('#k-total').textContent = 'Turn total';
  show('screen-game'); sfx('start');
  G.s = newTenK([me, ...bots], 0); say(`Race to ${fmt(TARGET)}!${bs ? ' ' + bs.name + ': ' + bs.note : md ? ' ' + md.name + ': ' + md.desc : ''}`); render(); tkRunGame(G.id);
}
const toShop = () => { G = null; runOffers(true); gearSel = null; show('screen-run'); renderRun(); };
function runInterest(){ const g = RUN.gold; return rHas('interest') ? Math.min(5, Math.floor(g / 3)) : Math.min(3, Math.floor(g / 5)); }
function runRoundEnd(S, w){
  const R = RUN, d = R.plan[R.round]; R.inFight = false; render();
  if(R.sandbox) return sandboxEnd(S, w);
  const again = {label:'New run', primary:true, onClick:() => { G = null; runOpen(); }}, home = {label:'Main menu', onClick:quitGame};
  if(w.isBot){ sfx('lose'); runBest.best = Math.max(runBest.best, R.round); saveJSON('fdh-run', runBest);
    openModal({title:'Run over', quiet:true, body:`<p>${esc(who(w))} reached ${fmt(TARGET)} first. You cleared ${R.round} of ${R.plan.length} rounds${R.heat ? ` on Heat ${R.heat}` : ''}.</p>`, actions:[again, home]}); return; }
  sfx('win'); fxWin();
  const fast = R.turns <= 5, md = d.mod ? MODS[d.mod] : null;
  const gain = 5 + R.round + (fast ? 3 : 0) + (d.boss ? 3 : 0) + R.items.reduce((a, k) => a + (ITEMS[k].winGold || 0) + (k === 'bounty' ? 3 : 0), 0) + (md && md.gold || 0);
  R.gold += gain; const interest = runInterest(); R.gold += interest;
  const coins = 6 + (d.boss ? 4 : 0) + R.heat * 2; addCoins(coins);
  R.round++; track('round', {boss:!!d.boss, bossId:d.boss, fast, roundNo:R.round, heat:R.heat}); track('gold', {n:gain + interest}); if(interest) track('interest', {n:interest});
  runBest.best = Math.max(runBest.best, R.round);
  if(R.round >= R.plan.length){
    const bonus = 40 * (1 + R.heat); addCoins(bonus); runBest.wins++; if(R.heat >= runBest.heat && runBest.heat < MAXHEAT) runBest.heat = R.heat + 1; saveJSON('fdh-run', runBest);
    track('clear', {heat:R.heat, full:R.items.length >= 7, bare:R.items.length === 0});
    openModal({title:'Run complete!', quiet:true, body:`<div class="win-icon">${icon('crown')}</div><p>You beat all ${R.plan.length} rounds${R.heat ? ` on Heat ${R.heat}` : ''}. <b>+${bonus + coins} coins.</b></p>${R.heat + 1 === runBest.heat ? `<p>Heat ${runBest.heat} unlocked!</p>` : ''}`, actions:[again, home]}); return; }
  saveJSON('fdh-run', runBest);
  const body = `<div class="win-icon">${icon('crown')}</div><p>You earned <b>${gain} gold</b>${fast ? ' (fast win bonus)' : ''}${interest ? ` and <b>${interest} interest</b>` : ''}, plus <b>${coins} coins</b>.</p>`;
  const next = () => { const ev = !d.boss && rng() < .5 ? pickOf(EVENTS) : null; ev ? runEvent(ev) : toShop(); };
  openModal({title:d.boss ? `${BOSSES[d.boss].name} defeated!` : 'Round won!', quiet:true, body, actions:[{label:'Continue', primary:true, onClick:next}]});
}
function runEvent(ev){
  const R = RUN, chs = ev.ch(R), off = chs.filter(c => c.off);
  openModal({title:ev.title, quiet:true, body:`<p>${esc(ev.text)}</p>${off.map(c => `<p class="help">${esc(c.label)}</p>`).join('')}`,
    actions:chs.filter(c => !c.off).map((c, i) => ({label:c.label, primary:i === 0, onClick:() => { const msg = c.run(R); track('event');
      openModal({title:ev.title, quiet:true, body:`<p>${esc(msg || 'Onward.')}</p>`, actions:[{label:'To the shop', primary:true, onClick:toShop}]}); }}))});
}
const TUT = {
  basics:[
    {t:'The goal', x:'Be first to reach exactly 10,000 points. Roll six of a kind in one throw and you win on the spot.', d:[6,6,6,6,6,6]},
    {t:'What scores', x:'A single 1 is worth 100 and a single 5 is worth 50. Other single dice score nothing.', d:[1,5]},
    {t:'Three of a kind', x:'Three 1s are worth 1,000. Other triples are the number times 100, so three 4s are 400. Four of a kind doubles it and five quadruples it.', d:[4,4,4]},
    {t:'Your turn', x:'Roll all six dice and set aside the scoring ones. On the first roll you tap the dice you want to keep. After that, every scoring die is taken for you.', d:[1,5,3,2]},
    {t:'Bank or push your luck', x:'Bank to lock in your turn total. Roll the rest to earn more, but if no dice score you bust and lose everything from that turn.', d:[2,3,4]},
    {t:'Hot dice', x:'If all six dice score, pick them all back up and keep rolling.', d:[1,1,1,5,5,5]},
    {t:'Hot numbers and doubles', x:'Keep three or more of a kind and that number is hot on the next roll (skip the triple and it does not count): each die showing it adds 100. A pair of leftover dice can also earn a free reroll instead of a bust.', d:[3,3,3]},
    {t:'Getting on and landing', x:'You need 1,000 in a single turn before you can bank, and you must land on exactly 10,000. Going over is a bust.', d:[1,1,1]}],
  run:[
    {t:'Welcome to Alea', x:'Race a bot to a target score. Win the round to move on. Lose once and the run is over. A full run is 8 rounds.', d:[1,6,5]},
    {t:'Looser rules', x:'Targets are lower than 10,000. You do not need to land exactly, and you can bank from your very first turn. First to the target wins.', d:[5,5,1]},
    {t:'Gold and the shop', x:'Winning earns gold, plus interest on what you save. Spend it between rounds on gear, reroll the shop for 2 gold, or tap a slot to sell gear for half. Slots: 2 dice, 3 relics, 2 cursed.', d:[6,3]},
    {t:'Three kinds of gear', x:'Special dice change one of your dice each roll. Relics are steady bonuses. Cursed items give a big boost with a real downside. There are lots of them, so every run plays differently.', d:[1,5,6]},
    {t:'Bosses and twists', x:'Round 4 and round 8 have a boss, picked at random and shown on the road at the top. Some switch a kind of gear off, so do not rely on just one. Other rounds can have a twist, and between rounds you may meet a random event.', d:[6,6]},
    {t:'Heat', x:'Clear a run and you unlock Heat: harder bots and higher targets in exchange for more coins. Pick it before round 1.', d:[3,3,3]}]
};
let tutKey = null, tutI = 0;
function startTutorial(k){ tutKey = k; tutI = 0; $('#tut').hidden = false; tutRender(); }
function tutClose(){ $('#tut').hidden = true; try{ localStorage.setItem(tutKey === 'run' ? 'fdh-tut-run' : 'fdh-tut', '1'); }catch(e){} }
function tutRender(){
  const L = TUT[tutKey], st = L[tutI];
  $('#tut-dice').innerHTML = st.d.map(v => dieHTML(v)).join(''); $('#tut-title').textContent = st.t; $('#tut-text').textContent = st.x;
  $('#tut-dots').innerHTML = L.map((_, i) => `<i class="${i === tutI ? 'on' : ''}"></i>`).join('');
  $('#tut-back').disabled = tutI === 0; $('#tut-next').textContent = tutI === L.length-1 ? 'Done' : 'Next';
}
$('#tut-next').addEventListener('click', () => { sfx('nav'); if(tutI >= TUT[tutKey].length-1){ track('tutorial'); tutClose(); } else { tutI++; tutRender(); } });
$('#tut-back').addEventListener('click', () => { sfx('back'); if(tutI > 0){ tutI--; tutRender(); } });
$('#tut-skip').addEventListener('click', tutClose);
$('#btn-tut').addEventListener('click', () => { sfx('nav'); startTutorial('basics'); });
try{ if(!localStorage.getItem('fdh-tut')) setTimeout(() => { if(!$('#screen-menu').hidden) startTutorial('basics'); }, 2800); }catch(e){}
