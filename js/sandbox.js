"use strict";
/* ---------- Sandbox: free play with every Alea item and your own rules ----------
   It reuses the Alea machinery (RUN with sandbox:true) so all the gear works, but RUN.sandbox makes track() ignore everything,
   so nothing counts toward stats, tasks, achievements or coins. No slot limits, no shop, no gold. */
const SB_DEF = {target:10000, exact:false, board:0, bots:1, level:'medium', boss:'', mod:'', items:[]};
let SB = Object.assign({}, SB_DEF, loadJSON('fdh-sandbox', {}));
const sbSave = () => saveJSON('fdh-sandbox', SB);
const SB_CHOICES = [
  ['target', 'Points to win', [[2500, '2,500'], [5000, '5,000'], [10000, '10,000'], [50000, '50,000'], [1e9, 'Endless']]],
  ['exact', 'How to finish', [[false, 'First to reach'], [true, 'Land exactly']]],
  ['board', 'Needed to get on the board', [[0, 'Anytime'], [500, '500'], [1000, '1,000']]],
  ['bots', 'Bots', [[0, 'None'], [1, '1'], [2, '2'], [3, '3']]],
  ['level', 'Bot level', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']]]
];
function sbRender(){
  $('#sb-rules').innerHTML = SB_CHOICES.map(([k, label, ch]) => `<div class="field"><div class="label">${label}</div><div class="seg" data-sb="${k}" role="radiogroup">${ch.map(([v, t]) => `<button type="button" role="radio" data-v="${v}" aria-checked="${String(SB[k]) === String(v)}">${t}</button>`).join('')}</div></div>`).join('') +
    `<div class="field"><div class="label">Custom points to win</div><input type="number" id="sb-custom" min="100" max="1000000" step="100" inputmode="numeric" placeholder="Any number, e.g. 3000" value="${[2500, 5000, 10000, 50000, 1e9].includes(SB.target) ? '' : SB.target}"></div>
     <div class="field"><div class="label">Boss twist</div><select id="sb-boss"><option value="">None</option>${Object.entries(BOSSES).map(([k, b]) => `<option value="${k}"${SB.boss === k ? ' selected' : ''}>${esc(b.name)}: ${esc(b.note)}</option>`).join('')}</select></div>
     <div class="field"><div class="label">Round twist</div><select id="sb-mod"><option value="">None</option>${Object.entries(MODS).map(([k, m]) => `<option value="${k}"${SB.mod === k ? ' selected' : ''}>${esc(m.name)}: ${esc(m.desc)}</option>`).join('')}</select></div>`;
  const kinds = ['die', 'relic', 'cursed'];
  $('#sb-gear').innerHTML = kinds.map(kd => `<div class="sb-kind k-${kd}"><b>${KIND[kd]}s</b><div>${Object.keys(ITEMS).filter(k => ITEMS[k].kind === kd).map(k => `<button type="button" class="sb-item k-${kd}${SB.items.includes(k) ? ' on' : ''}" data-it="${k}">${gearIcon(k)}<span>${esc(ITEMS[k].name)}</span></button>`).join('')}</div></div>`).join('');
  $('#sb-n').textContent = SB.items.length + ' on'; syncSegs();
}
$('#sb-rules').addEventListener('click', e => { const b = e.target.closest('.seg button'); if(!b) return; const k = b.parentNode.dataset.sb, v = b.dataset.v; sfx('tick');
  SB[k] = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v; sbSave(); sbRender(); });
$('#sb-rules').addEventListener('input', e => { if(e.target.id === 'sb-custom'){ const n = Math.round(+e.target.value / 100) * 100; if(n >= 100 && n <= 1e6){ SB.target = n; sbSave(); $$('#sb-rules .seg[data-sb="target"] button').forEach(b => b.setAttribute('aria-checked', 'false')); } } });
$('#sb-rules').addEventListener('change', e => { if(e.target.id === 'sb-boss'){ SB.boss = e.target.value; sbSave(); } if(e.target.id === 'sb-mod'){ SB.mod = e.target.value; sbSave(); } });
$('#sb-gear').addEventListener('click', e => { const b = e.target.closest('[data-it]'); if(!b) return; const k = b.dataset.it; sfx('tick');
  SB.items = SB.items.includes(k) ? SB.items.filter(x => x !== k) : [...SB.items, k]; sbSave(); sbRender(); $('#sb-cap').innerHTML = `<b>${esc(ITEMS[k].name)}</b>: ${esc(ITEMS[k].desc)}`; });
$('#sb-all').addEventListener('click', () => { SB.items = Object.keys(ITEMS); sbSave(); sbRender(); });
$('#sb-none').addEventListener('click', () => { SB.items = []; sbSave(); sbRender(); });
$('#btn-sandbox').addEventListener('click', () => { sfx('nav'); sbRender(); show('screen-sandbox'); syncSegs(); });
$('#sb-go').addEventListener('click', sandboxStart);

function sandboxStart(){
  const bs = SB.boss ? BOSSES[SB.boss] : null, md = SB.mod ? MODS[SB.mod] : null;
  RUN = {sandbox:true, round:0, gold:0, items:SB.items.slice(), offers:[], rr:0, netUsed:false, turns:0, streak:0, bankedThisRound:false, rally:false, nextStart:0, nextBot:0, inFight:true, heat:0,
    plan:[{raw:SB.target, adj:0, level:SB.level, boss:SB.boss || null, mod:SB.mod || null}]};
  TARGET = SB.target; LOOSE = !SB.exact || SB.target >= 1e9; GET_ON_BOARD = SB.board;
  const me = {name:(settings.name || '').trim() || 'You', isBot:false, level:null, onBoard:SB.board === 0, score:runActive().reduce((a, i) => a + (i.start || 0), 0) + (md && md.start || 0)};
  let lvl = bs && bs.level || SB.level; if(md && md.harder) lvl = LEVELS[Math.min(2, LEVELS.indexOf(lvl) + 1)];
  const botScore = (bs && bs.botStart || 0) + (md && md.botStart || 0) + runActive().reduce((a, i) => a + (i.botStart || 0), 0);
  const n = bs && bs.bots ? bs.bots : SB.bots;                                   // a boss like the Twins forces its own number of bots (but "None" stays none)
  const bots = Array.from({length:SB.bots === 0 ? 0 : n}, (_, i) => ({name:BOT_NAMES[(i * 2 + 1) % BOT_NAMES.length], isBot:true, level:lvl, score:botScore, onBoard:SB.board === 0}));
  G = {id:++gameCounter, mode:'tenk', humans:1, opts:{...options.tenk}, s:null, table:{type:'ghost', n:6}, sel:new Set(), status:'', log:[], busy:false, paused:false, resolve:null};
  $('#screen-game').dataset.mode = 'tenk'; $('#g-title').textContent = 'Sandbox'; $('#k-total').textContent = 'Turn total';
  show('screen-game'); sfx('start');
  G.s = newTenK([me, ...bots], 0); say(SB.target >= 1e9 ? 'Endless game. Open Menu to leave.' : `Race to ${fmt(TARGET)}!`); render(); tkRunGame(G.id);
}
function sandboxEnd(S, w){
  sfx(w.isBot ? 'lose' : 'win'); if(!w.isBot) fxWin();
  openModal({title:`${who(w)} won!`, quiet:true, body:`<p>${S.winReason === 'six' ? 'Six of a kind in one roll.' : 'Target reached.'} Sandbox games are not counted.</p>`,
    actions:[{label:'Play again', primary:true, onClick:() => { G = null; sandboxStart(); }}, {label:'Change setup', onClick:() => { G = null; RUN = null; sbRender(); show('screen-sandbox'); syncSegs(); }}, {label:'Main menu', onClick:quitGame}]});
}
