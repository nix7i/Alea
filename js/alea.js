"use strict";
/* ---------- Alea (first slice) + tutorial ---------- */
const ROUNDS = [{target:2500,level:'easy'},{target:3000,level:'easy'},{target:3500,level:'medium'},
  {target:4000,level:'medium',boss:'Tax Collector',note:'you lose 15% of every bank.',tax:.15},{target:4500,level:'medium'},{target:5000,level:'medium'},{target:5500,level:'hard'},
  {target:6500,level:'hard',boss:'The House',note:'starts with +1,500 and plays hard.',botStart:1500}];
const KIND = {die:'Special die', relic:'Relic', cursed:'Cursed'}, CAP = {die:2, relic:3, cursed:2};
const ITEMS = {
  wild:{kind:'die',name:'Wild Die',cost:10,desc:'Your 3rd die each roll becomes whatever scores best, 60% of the time.'},
  bounty:{kind:'relic',name:'Bounty Hunter',cost:5,desc:'+3 gold after every round you win.'},
  glass:{kind:'cursed',name:'Glass Cannon',cost:4,desc:'Start each round +1,500, but your banks are cut by 25%.'},
  gold:{kind:'die',name:'Gold Die',cost:8,desc:'Your 1st die each roll pays +100 when it scores.'},
  loaded:{kind:'die',name:'Loaded Die',cost:6,desc:'Your 2nd die each roll lands on a 1 or 5 half the time.'},
  coin:{kind:'relic',name:'Lucky Coin',cost:6,desc:'Hot dice pay +500.'},
  head:{kind:'relic',name:'Head Start',cost:5,desc:'Begin every round with +500.'},
  steady:{kind:'relic',name:'Steady Hands',cost:6,desc:'+150 every time you bank.'},
  net:{kind:'relic',name:'Safety Net',cost:7,desc:'Your first bust each round still banks 30% of the turn.'},
  devil:{kind:'cursed',name:"Devil's Deal",cost:4,desc:'All points you score x1.5, but the bot starts each round +1,000.'},
  purse:{kind:'cursed',name:'Greedy Purse',cost:3,desc:'Banks pay +50%, but you cannot bank under 500.'}
};
const rHas = id => !!RUN && RUN.items.includes(id);
function runTint(i){ const c = G && G.s && G.s.players[G.s.cur]; if(!RUN || !c || c.isBot) return ''; return i === 0 && rHas('gold') ? ' goldd' : i === 1 && rHas('loaded') ? ' loadedd' : i === 2 && rHas('wild') ? ' wildd' : ''; }
function runDice(d, rnd, hot){
  if(rHas('loaded') && d.length > 1 && rnd() < .5) d[1] = rnd() < .5 ? 1 : 5;
  if(rHas('wild') && d.length > 2 && rnd() < .6){ let best = -1, bv = d[2];
    for(let v = 1; v <= 6; v++){ const t = d.slice(); t[2] = v; const sc = evalRoll(t, hot).score; if(sc > best){ best = sc; bv = v; } }
    d[2] = bv; }
}
function runPts(pts, idx){ if(rHas('gold') && idx.includes(0)) pts += 100; if(rHas('devil')) pts = Math.round(pts*1.5/50)*50; return pts; }
function runBank(n){ if(rHas('purse')) n = Math.round(n*1.5); if(rHas('steady')) n += 150; if(rHas('glass')) n = Math.round(n*.75); const tx = ROUNDS[RUN.round].tax; if(tx) n = Math.round(n*(1-tx)); return n; }
let runBest = loadJSON('fdh-run', {best:0, wins:0});
function runOffers(){ const pool = Object.keys(ITEMS).filter(k => !RUN.items.includes(k)).sort(() => rng()-.5); RUN.offers = pool.slice(0, 3); }
function runOpen(){
  RUN = {round:0, gold:8, items:[], offers:[], netUsed:false, turns:0}; runOffers(); track('run');
  show('screen-run'); renderRun();
  if(!localStorage.getItem('fdh-tut-run')) setTimeout(() => startTutorial('run'), 500);
}
const GLYPH = {"wild": "<path d=\"M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z\"/>", "bounty": "<circle cx=\"12\" cy=\"12\" r=\"8\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M12 2v4M12 18v4M2 12h4M18 12h4\"/>", "glass": "<path d=\"M12 3l7 6-7 12-7-12zM5 9h14\"/>", "gold": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 6.5v11M9.5 9.5a2 2 0 011.5-1h2.2a1.7 1.7 0 010 3.5h-2.4a1.7 1.7 0 000 3.5H13a2 2 0 001.5-1\"/>", "loaded": "<rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"3\"/><path d=\"M12 7.5v8M8.5 12.5L12 16l3.5-3.5\"/>", "coin": "<circle cx=\"9\" cy=\"9\" r=\"3.5\"/><circle cx=\"15\" cy=\"9\" r=\"3.5\"/><circle cx=\"9\" cy=\"15\" r=\"3.5\"/><circle cx=\"15\" cy=\"15\" r=\"3.5\"/>", "head": "<path d=\"M5 6l6 6-6 6M12 6l6 6-6 6\"/>", "steady": "<circle cx=\"12\" cy=\"5\" r=\"2\"/><path d=\"M12 7v14M8 11h8M5 14a7 7 0 0014 0\"/>", "net": "<path d=\"M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z\"/>", "devil": "<path d=\"M5 4c0 4 2 6 4 7M19 4c0 4-2 6-4 7\"/><circle cx=\"12\" cy=\"14\" r=\"6\"/><path d=\"M10 14h.01M14 14h.01\"/>", "purse": "<path d=\"M8 8h8l3 12H5zM9 8c0-4 6-4 6 0\"/>"};
const gearIcon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${GLYPH[k] || ''}</svg>`;
let gearSel = null;
function renderGear(){
  const R = RUN, order = ['die', 'relic', 'cursed'];
  $('#gear-n').textContent = `${R.items.length}/${order.reduce((a, k) => a + CAP[k], 0)}`;
  $('#run-gear').innerHTML = '<div class="slots">' + order.map((kind, gi) => {
    const own = R.items.filter(k => ITEMS[k].kind === kind);
    return Array.from({length: CAP[kind]}, (_, i) => { const k = own[i], gap = i === 0 && gi > 0 ? ' gap' : '';
      return k ? `<button type="button" class="slot k-${kind} filled${gap}${gearSel === k ? ' sel' : ''}" data-gear="${k}" aria-label="${esc(ITEMS[k].name)}: ${esc(ITEMS[k].desc)}">${gearIcon(k)}</button>`
               : `<span class="slot k-${kind}${gap}" aria-label="Empty ${KIND[kind]} slot"></span>`; }).join('');
  }).join('') + '</div><p class="help" id="gear-cap"></p>';
  const g = gearSel && R.items.includes(gearSel) ? ITEMS[gearSel] : null;
  $('#gear-cap').innerHTML = g ? `<b>${esc(g.name)}</b>: ${esc(g.desc)}` : (R.items.length ? 'Tap a slot to see what it does.' : 'Empty slots: 2 dice, 3 relics, 2 cursed. Buy gear above.');
}
$('#run-gear').addEventListener('click', e => { const b = e.target.closest('[data-gear]'); if(!b) return; sfx('tick'); gearSel = gearSel === b.dataset.gear ? null : b.dataset.gear; renderGear(); });
function renderRun(){
  const R = RUN, d = ROUNDS[R.round], n = k => R.items.filter(i => ITEMS[i].kind === k).length;
  $('#run-gold').textContent = `${R.gold} gold`;
  $('#run-next').innerHTML = `<b>Round ${R.round+1} of ${ROUNDS.length}</b><br>Race ${/^[AEIOU]/.test(LEVEL_LABEL[d.level]) ? 'an' : 'a'} ${LEVEL_LABEL[d.level]} bot to ${fmt(d.target)}.${d.boss ? `<br><span class="boss">Boss, ${esc(d.boss)}: ${d.note}</span>` : ''}<br><small>Best: ${runBest.best} ${runBest.best === 1 ? 'round' : 'rounds'} cleared, ${runBest.wins} ${runBest.wins === 1 ? 'run' : 'runs'} won</small>`;
  $('#run-shop').innerHTML = R.offers.map(k => { const it = ITEMS[k], own = R.items.includes(k), full = n(it.kind) >= CAP[it.kind], can = !own && !full && R.gold >= it.cost;
    return `<button class="item k-${it.kind}" data-buy="${k}"${can ? '' : ' disabled'}><span class="badge">${KIND[it.kind]}</span><b>${it.name}</b><span>${it.desc}</span><em>${own ? 'Owned' : full ? 'No free slot' : it.cost + ' gold'}</em></button>`; }).join('');
  renderGear();
}
$('#run-shop').addEventListener('click', e => { const b = e.target.closest('[data-buy]'); if(!b || b.disabled) return;
  const it = ITEMS[b.dataset.buy]; RUN.gold -= it.cost; RUN.items.push(b.dataset.buy); track('buy'); sfx('bank'); renderRun(); });
$('#run-back').addEventListener('click', () => { sfx('back'); show('screen-mode'); });
$('#run-help').addEventListener('click', () => startTutorial('run'));
$('#run-go').addEventListener('click', runStartRound);
function runStartRound(){
  const R = RUN, d = ROUNDS[R.round]; TARGET = d.target; LOOSE = true; GET_ON_BOARD = 0; R.netUsed = false; R.turns = 0;
  const me = {name:(settings.name||'').trim() || 'You', isBot:false, level:null, score:(rHas('head') ? 500 : 0) + (rHas('glass') ? 1500 : 0), onBoard:true};
  const bot = {name:BOT_NAMES[(R.round*3) % BOT_NAMES.length], isBot:true, level:d.level, score:(d.botStart||0) + (rHas('devil') ? 1000 : 0), onBoard:true};
  G = {id:++gameCounter, mode:'tenk', humans:1, opts:{...options.tenk}, s:null, table:{type:'ghost', n:6}, sel:new Set(), status:'', log:[], busy:false, paused:false, resolve:null};
  $('#screen-game').dataset.mode = 'tenk'; $('#g-title').textContent = `Run ${R.round+1}/${ROUNDS.length}`; $('#k-total').textContent = 'Turn total';
  show('screen-game'); sfx('start');
  G.s = newTenK([me, bot], 0); say(`Race to ${fmt(TARGET)}!${d.boss ? ' ' + d.boss + ': ' + d.note : ''}`); render(); tkRunGame(G.id);
}
function runRoundEnd(S, w){
  const R = RUN; render();
  const again = {label:'New run', primary:true, onClick:() => { G = null; runOpen(); }}, home = {label:'Main menu', onClick:quitGame};
  if(w.isBot){ sfx('lose'); runBest.best = Math.max(runBest.best, R.round); saveJSON('fdh-run', runBest);
    openModal({title:'Run over', quiet:true, body:`<p>${esc(who(w))} reached ${fmt(TARGET)} first. You cleared ${R.round} of ${ROUNDS.length} rounds.</p>`, actions:[again, home]}); return; }
  sfx('win'); fxWin(); const bossRound = !!ROUNDS[R.round].boss;
  const gain = 5 + R.round + (R.turns <= 5 ? 3 : 0) + (rHas('bounty') ? 3 : 0); R.gold += gain; R.round++; track('round', {boss:bossRound, fast:R.turns <= 5, roundNo:R.round}); track('gold', {n:gain});
  runBest.best = Math.max(runBest.best, R.round);
  if(R.round >= ROUNDS.length){ track('clear'); runBest.wins++; saveJSON('fdh-run', runBest);
    openModal({title:'Run complete!', quiet:true, body:`<div class="win-icon">${icon('crown')}</div><p>You beat all ${ROUNDS.length} rounds, boss included.</p>`, actions:[again, home]}); return; }
  saveJSON('fdh-run', runBest);
  openModal({title:'Round won!', quiet:true, body:`<div class="win-icon">${icon('crown')}</div><p>You earned <b>${gain} gold</b>${R.turns <= 5 ? ' (fast win bonus)' : ''}.</p>`,
    actions:[{label:'To the shop', primary:true, onClick:() => { G = null; runOffers(); show('screen-run'); renderRun(); }}]});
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
    {t:'Gold and the shop', x:'Winning earns gold, and faster wins pay more. Spend it between rounds on gear. You have slots for 2 dice, 3 relics and 2 cursed items.', d:[6,3]},
    {t:'Three kinds of gear', x:'Special dice change your first or second die each roll. Relics are steady bonuses. Cursed items give a big boost with a real downside.', d:[1,5,6]},
    {t:'Bosses', x:'Round 4 and round 8 are bosses with a twist. Good luck, and beat the House.', d:[6,6]}]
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
