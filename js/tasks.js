"use strict";
/* ---------- Daily and weekly tasks ---------- */
const pad2 = n => String(n).padStart(2, '0');
const dkey = (d) => { d = d || new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
const weekStart = () => { const x = new Date(); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };   // Monday
function hashStr(s){ let h = 2166136261; for(let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function seeded(seed){ let a = seed; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const rint = (r, lo, hi, step) => { step = step || 1; return lo + step * Math.floor(r() * ((hi - lo) / step + 1)); };           // random whole number in a range
const coinFor = (frac, lo, hi) => Math.round((lo + (hi - lo) * Math.max(0, Math.min(1, frac))) / 5) * 5;                    // harder (bigger) numbers pay more
const lvName = lv => LEVEL_LABEL[lv];
const aN = lv => /^[AEIOU]/.test(lvName(lv)) ? 'an' : 'a';

/* A template: f = id, ev = event it listens to, when(d, p) = does this event count?, inc(d, p) = how much it adds (default 1),
   make(r) = rolls the random numbers and returns {n: target, p: params, text, c: coins}. */
const T_DAILY = {
  A: [   // quick ones, about 10 to 15 minutes
    {f:'minutes', ev:'time', inc:d => d.n, make:r => { const n = rint(r, 10, 20, 5); return {n, text:`Play for ${n} minutes`, c:coinFor((n - 10) / 10, 15, 25)}; }},
    {f:'rolls', ev:'roll', make:r => { const n = rint(r, 20, 40, 5); return {n, text:`Roll the dice ${n} times (10,000 or Alea)`, c:coinFor((n - 20) / 20, 15, 25)}; }},
    {f:'pigplay', ev:'game', when:d => d.mode === 'pig', make:r => { const n = rint(r, 2, 3); return {n, text:`Finish ${n} games of Pig`, c:coinFor(n - 2, 15, 25)}; }},
    {f:'pigbank1', ev:'pigbank', when:(d, p) => d.amount >= p.x, make:r => { const x = rint(r, 12, 22, 2); return {n:1, p:{x}, text:`Bank ${x} or more in a single Pig turn`, c:coinFor((x - 12) / 10, 15, 25)}; }},
    {f:'triples', ev:'roll', when:d => d.triple > 0, inc:d => d.triple, make:r => { const n = rint(r, 2, 4); return {n, text:`Roll three of a kind ${n} times`, c:coinFor((n - 2) / 2, 15, 25)}; }},
    {f:'busts', ev:'bust', make:r => { const n = rint(r, 2, 3); return {n, text:`Bust ${n} times in 10,000 or Alea (it happens)`, c:coinFor(n - 2, 15, 20)}; }},
    {f:'setaside', ev:'keep', inc:d => d.pts, make:r => { const s = rint(r, 2000, 3500, 250); return {n:s, text:`Set aside ${fmt(s)} points of dice in 10,000 or Alea`, c:coinFor((s - 2000) / 1500, 15, 25)}; }}
  ],
  B: [   // about 20 minutes
    {f:'winlv', ev:'game', when:(d, p) => d.mode === 'tenk' && d.won && d.level === p.lv, make:r => { const lv = r() < .5 ? 'easy' : 'medium'; return {n:1, p:{lv}, text:`Win a game of 10,000 against ${aN(lv)} ${lvName(lv)} bot`, c:lv === 'easy' ? 25 : 35}; }},
    {f:'bank1', ev:'bank', when:(d, p) => d.amount >= p.x, make:r => { const x = rint(r, 1000, 1500, 100), n = rint(r, 1, 2); return {n, p:{x}, text:n === 1 ? `Bank ${fmt(x)} or more in a single turn` : `Bank ${fmt(x)} or more in a single turn, ${n} times`, c:coinFor((x - 1000) / 500 + n - 1, 25, 35)}; }},
    {f:'hot1', ev:'hot', make:r => { const n = rint(r, 1, 2); return {n, text:n === 1 ? 'Roll hot dice once' : 'Roll hot dice twice', c:coinFor(n - 1, 25, 35)}; }},
    {f:'alea1', ev:'round', make:r => { const n = rint(r, 1, 2); return {n, text:n === 1 ? 'Win a round of Alea' : 'Win 2 rounds of Alea', c:coinFor(n - 1, 25, 35)}; }},
    {f:'pigwin', ev:'game', when:d => d.mode === 'pig' && d.won, make:r => { const n = rint(r, 1, 2); return {n, text:n === 1 ? 'Win a game of Pig' : 'Win 2 games of Pig', c:coinFor(n - 1, 25, 30)}; }},
    {f:'banks', ev:'bank', make:r => { const n = rint(r, 5, 9); return {n, text:`Bank ${n} times in 10,000 or Alea`, c:coinFor((n - 5) / 4, 25, 30)}; }},
    {f:'gold', ev:'gold', inc:d => d.n, make:r => { const n = rint(r, 10, 20, 5); return {n, text:`Earn ${n} gold in Alea`, c:coinFor((n - 10) / 10, 25, 35)}; }},
    {f:'pigbank2', ev:'pigbank', when:(d, p) => d.amount >= p.x, make:r => { const x = rint(r, 14, 20, 2); return {n:2, p:{x}, text:`Bank ${x} or more in a single Pig turn, twice`, c:coinFor((x - 14) / 6, 25, 35)}; }}
  ],
  C: [   // about 30 minutes
    {f:'wins', ev:'game', when:d => d.won, make:r => { const n = rint(r, 2, 3); return {n, text:`Win ${n} games (10,000 or Pig)`, c:coinFor(n - 2, 40, 50)}; }},
    {f:'banktot', ev:'bank', inc:d => d.amount, make:r => { const n = rint(r, 6000, 10000, 1000); return {n, text:`Bank ${fmt(n)} points in total (10,000 or Alea)`, c:coinFor((n - 6000) / 4000, 40, 55)}; }},
    {f:'winhard', ev:'game', when:(d, p) => d.mode === 'tenk' && d.won && d.level === p.lv, make:r => { const lv = r() < .5 ? 'medium' : 'hard'; return {n:1, p:{lv}, text:`Win a game of 10,000 against ${aN(lv)} ${lvName(lv)} bot`, c:lv === 'hard' ? 55 : 45}; }},
    {f:'bankbig', ev:'bank', when:(d, p) => d.amount >= p.x, make:r => { const x = rint(r, 1800, 3000, 200); return {n:1, p:{x}, text:`Bank ${fmt(x)} or more in a single turn`, c:coinFor((x - 1800) / 1200, 40, 55)}; }},
    {f:'alea3', ev:'round', make:r => { const n = rint(r, 3, 4); return {n, text:`Win ${n} rounds of Alea`, c:coinFor(n - 3, 40, 50)}; }},
    {f:'hot2', ev:'hot', make:r => { const n = rint(r, 2, 3); return {n, text:`Roll hot dice ${n} times`, c:coinFor(n - 2, 40, 50)}; }},
    {f:'pigbig', ev:'pigbank', when:(d, p) => d.amount >= p.x, make:r => { const x = rint(r, 25, 35, 2); return {n:1, p:{x}, text:`Bank ${x} or more in a single Pig turn`, c:coinFor((x - 25) / 10, 40, 55)}; }},
    {f:'pigwins', ev:'game', when:d => d.mode === 'pig' && d.won, make:r => { const n = rint(r, 2, 3); return {n, text:`Win ${n} games of Pig`, c:coinFor(n - 2, 40, 50)}; }}
  ]
};
const T_WEEKLY = [   // about a day of casual play each
  {f:'w_wins', ev:'game', when:d => d.won, make:r => { const n = rint(r, 8, 14); return {n, text:`Win ${n} games (10,000 or Pig)`, c:coinFor((n - 8) / 6, 150, 220)}; }},
  {f:'w_banktot', ev:'bank', inc:d => d.amount, make:r => { const n = rint(r, 40000, 80000, 5000); return {n, text:`Bank ${fmt(n)} points in total (10,000 or Alea)`, c:coinFor((n - 40000) / 40000, 150, 230)}; }},
  {f:'w_hot', ev:'hot', make:r => { const n = rint(r, 6, 10); return {n, text:`Roll hot dice ${n} times`, c:coinFor((n - 6) / 4, 140, 200)}; }},
  {f:'w_busts', ev:'bust', make:r => { const n = rint(r, 20, 35, 5); return {n, text:`Bust ${n} times in 10,000 or Alea`, c:coinFor((n - 20) / 15, 120, 160)}; }},
  {f:'w_hard', ev:'game', when:d => d.mode === 'tenk' && d.won && d.level === 'hard', make:r => { const n = rint(r, 2, 4); return {n, text:`Win ${n} games of 10,000 against Hard bots`, c:coinFor((n - 2) / 2, 180, 260)}; }},
  {f:'w_pig', ev:'game', when:d => d.mode === 'pig' && d.won, make:r => { const n = rint(r, 5, 9); return {n, text:`Win ${n} games of Pig`, c:coinFor((n - 5) / 4, 150, 200)}; }},
  {f:'w_alea', ev:'round', make:r => { const n = rint(r, 10, 18, 2); return {n, text:`Win ${n} rounds of Alea`, c:coinFor((n - 10) / 8, 160, 230)}; }},
  {f:'w_boss', ev:'round', when:d => d.boss, make:r => { const n = rint(r, 2, 4); return {n, text:`Beat ${n} bosses in Alea`, c:coinFor((n - 2) / 2, 170, 240)}; }},
  {f:'w_triples', ev:'roll', when:d => d.triple > 0, inc:d => d.triple, make:r => { const n = rint(r, 20, 35, 5); return {n, text:`Roll three of a kind ${n} times`, c:coinFor((n - 20) / 15, 130, 180)}; }},
  {f:'w_dailies', ev:'dailydone', make:r => { const n = rint(r, 10, 15); return {n, text:`Complete ${n} daily tasks`, c:coinFor((n - 10) / 5, 120, 170)}; }},
  {f:'w_time', ev:'time', inc:d => d.n, make:r => { const n = rint(r, 90, 150, 15); return {n, text:`Play for ${n} minutes`, c:coinFor((n - 90) / 60, 140, 200)}; }},
  {f:'w_bankbig', ev:'bank', when:(d, p) => d.amount >= p.x, make:r => { const x = rint(r, 2000, 3000, 250), n = rint(r, 2, 4); return {n, p:{x}, text:`Bank ${fmt(x)} or more in a single turn, ${n} times`, c:coinFor((x - 2000) / 1000 * .5 + (n - 2) / 2 * .5, 160, 230)}; }},
  {f:'w_streak', ev:'game', max:true, val:d => d.streak || 0, make:r => { const n = rint(r, 3, 4); return {n, text:`Win ${n} games in a row`, c:coinFor(n - 3, 150, 220)}; }},
  {f:'w_pigbank', ev:'pigbank', when:(d, p) => d.amount >= p.x, make:r => { const x = rint(r, 20, 28, 2), n = rint(r, 3, 5); return {n, p:{x}, text:`Bank ${x} or more in a single Pig turn, ${n} times`, c:coinFor((x - 20) / 8 * .5 + (n - 3) / 2 * .5, 150, 210)}; }},
  {f:'w_gold', ev:'gold', inc:d => d.n, make:r => { const n = rint(r, 60, 120, 10); return {n, text:`Earn ${n} gold in Alea`, c:coinFor((n - 60) / 60, 140, 190)}; }},
  {f:'w_reroll', ev:'reroll', make:r => { const n = rint(r, 3, 5); return {n, text:`Earn ${n} free rerolls from doubles`, c:coinFor((n - 3) / 2, 140, 190)}; }},
  {f:'w_games', ev:'game', make:r => { const n = rint(r, 12, 20, 2); return {n, text:`Finish ${n} games (10,000 or Pig)`, c:coinFor((n - 12) / 8, 130, 180)}; }}
];
const DEF = {};
Object.values(T_DAILY).flat().concat(T_WEEKLY).forEach(d => { DEF[d.f] = d; });
const DAILY_BONUS = 25, WEEKLY_BONUS = 100;

function makeTask(def, r){ const m = def.make(r); return {f:def.f, p:m.p || {}, n:m.n, c:m.c, text:m.text, prog:0, claimed:false}; }
function genDaily(key){
  const r = seeded(hashStr('daily' + key));
  return ['A', 'B', 'C'].map(s => makeTask(T_DAILY[s][Math.floor(r() * T_DAILY[s].length)], r));
}
function genWeekly(key){
  const r = seeded(hashStr('weekly' + key)), pool = T_WEEKLY.slice();
  for(let i = pool.length - 1; i > 0; i--){ const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }   // shuffle
  const out = [], evs = new Set();
  pool.forEach(d => { if(out.length < 3 && !evs.has(d.ev)){ out.push(d); evs.add(d.ev); } });                                // three different kinds of goal
  pool.forEach(d => { if(out.length < 3 && !out.includes(d)) out.push(d); });
  return out.map(d => makeTask(d, r));
}
// Rolls the day or week over when the clock says so. Finished-but-unclaimed tasks are paid out automatically so nothing is ever lost.
function ensureTasks(){
  const dk = dkey(), wk = dkey(weekStart());
  let paid = 0;
  const settle = (list, bonusDone, bonus, key, kind) => {
    (list || []).forEach(t => { if(!t.claimed && t.prog >= t.n){ t.claimed = true; paid += t.c; bump(kind === 'd' ? 'tasks_daily' : 'tasks_weekly'); } });
    if(list && list.length && list.every(t => t.claimed) && !bonusDone){ paid += bonus; bump(kind === 'd' ? 'perfect_days' : 'perfect_weeks'); }
  };
  if(T.dk !== dk){ if(T.d) settle(T.d, T.dbonus, DAILY_BONUS, T.dk, 'd'); T.dk = dk; T.d = genDaily(dk); T.dbonus = false; T.swaps = 0; }
  if(T.wk !== wk){ if(T.w) settle(T.w, T.wbonus, WEEKLY_BONUS, T.wk, 'w'); T.wk = wk; T.w = genWeekly(wk); T.wbonus = false; }
  if(paid){ addCoins(paid); toast(`Collected ${fmt(paid)} coins from tasks you finished earlier`); flushAch(); }
  if(paid || !T.saved){ T.saved = 1; saveTasks(); }
}
function taskEvent(name, d){
  let changed = false;
  [].concat(T.d || [], T.w || []).forEach(t => {
    if(t.claimed || t.prog >= t.n) return;
    const def = DEF[t.f]; if(!def || def.ev !== name) return;
    if(def.when && !def.when(d, t.p)) return;
    const before = t.prog;
    t.prog = def.max ? Math.max(t.prog, def.val(d)) : t.prog + (def.inc ? def.inc(d, t.p) : 1);
    if(t.prog > t.n) t.prog = t.n;
    if(t.prog !== before){ changed = true; if(t.prog >= t.n){ toast(`Task complete: ${t.text}. Claim it on the Tasks tab`); sfx('achieve'); } }
  });
  if(changed){ saveTasks(); updateBadge(); if(!$('#screen-tasks').hidden) renderTasks(); }
}
const claimable = () => [].concat(T.d || [], T.w || []).some(t => !t.claimed && t.prog >= t.n) ||
  ((T.d || []).length && T.d.every(t => t.claimed) && !T.dbonus) || ((T.w || []).length && T.w.every(t => t.claimed) && !T.wbonus);
function updateBadge(){ const b = $('.tab[data-tab="screen-tasks"]'); if(b) b.classList.toggle('has-dot', !!claimable() || (typeof passReady === 'function' && passReady().length > 0)); if(typeof renderSide === 'function') renderSide(); }

function coinBurst(el){
  const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  sfx('bank'); try{ stagePulse(PULSE.gold, .5); vfx('coin', x, y, {scale:3, add:true}); sparks(x, y, 12, 'p_spark', GOLD, {speed:220}); }catch(e){}
}
function claimTask(kind, i, el){
  ensureTasks(); const list = kind === 'd' ? T.d : T.w, t = list[i];
  if(!t || t.claimed || t.prog < t.n) return;
  t.claimed = true; addCoins(t.c); bump(kind === 'd' ? 'tasks_daily' : 'tasks_weekly'); gainXP(kind === 'd' ? XP_GAIN.daily : XP_GAIN.weekly);
  if(kind === 'w'){ grantChest('wood'); toast('Weekly task reward: a Wooden Chest (see Inventory)'); }
  if(el) coinBurst(el);
  if(kind === 'd') taskEvent('dailydone', {});
  flushAch(); saveTasks(); updateBadge(); renderTasks();
}
function claimBonus(kind, el){
  const list = kind === 'd' ? T.d : T.w; if(!list.every(t => t.claimed) || (kind === 'd' ? T.dbonus : T.wbonus)) return;
  if(kind === 'd') T.dbonus = true; else T.wbonus = true;
  gainXP(kind === 'd' ? XP_GAIN.dbonus : XP_GAIN.wbonus); grantChest(kind === 'd' ? 'wood' : 'iron'); toast(`Bonus reward: a ${kind === 'd' ? 'Wooden' : 'Iron'} Chest (see Inventory)`);
  addCoins(kind === 'd' ? DAILY_BONUS : WEEKLY_BONUS); bump(kind === 'd' ? 'perfect_days' : 'perfect_weeks');
  if(el) coinBurst(el);
  flushAch(); saveTasks(); updateBadge(); renderTasks();
}
function swapTask(i){                                               // one free swap a day, for a task you have not finished
  ensureTasks(); const t = T.d[i]; if(!t || t.claimed || t.prog >= t.n || T.swaps >= 1) return;
  const slot = ['A', 'B', 'C'][i], used = T.d.map(x => x.f), opts = T_DAILY[slot].filter(d => !used.includes(d.f));
  if(!opts.length) return;
  T.d[i] = makeTask(opts[Math.floor(Math.random() * opts.length)], Math.random); T.swaps++; bump('swaps'); sfx('tick');
  flushAch(); saveTasks(); renderTasks();
}
function until(ms){
  const m = Math.max(1, Math.round(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m % 60}m` : `${m}m`;
}
function taskCard(kind, t, i){
  const done = t.prog >= t.n, pc = Math.round(Math.min(1, t.prog / t.n) * 100), shown = Math.min(t.n, Math.floor(t.prog));
  const side = t.claimed ? '<span class="check">Done</span>' : done ? `<button type="button" class="btn small primary" data-claim="${kind}:${i}">Claim</button>`
    : (kind === 'd' && T.swaps < 1 ? `<button type="button" class="btn small ghost" data-swap="${i}" aria-label="Swap this task">Swap</button>` : '');
  return `<div class="task${done ? ' done' : ''}${t.claimed ? ' claimed' : ''}"><b>${esc(t.text)}</b>
    <div class="side"><span class="reward"><i class="coin"></i>+${t.c}</span>${side}</div>
    <div class="bar"><i style="width:${pc}%"></i></div><div class="t-foot"><span>${fmt(shown)} / ${fmt(t.n)}</span></div></div>`;
}
function bonusCard(kind){
  const list = kind === 'd' ? T.d : T.w, all = list.every(t => t.claimed), got = kind === 'd' ? T.dbonus : T.wbonus, c = kind === 'd' ? DAILY_BONUS : WEEKLY_BONUS;
  const left = list.filter(t => !t.claimed).length;
  return `<div class="task bonus${all && !got ? ' done' : ''}${got ? ' claimed' : ''}"><b>${kind === 'd' ? 'Daily' : 'Weekly'} bonus</b>
    <div class="side"><span class="reward"><i class="coin"></i>+${c}</span>${got ? '<span class="check">Done</span>' : all ? `<button type="button" class="btn small primary" data-bonus="${kind}">Claim</button>` : ''}</div>
    <div class="t-foot"><span>${all ? 'All done. Nice.' : `Claim ${left} more ${left === 1 ? 'task' : 'tasks'} to unlock`}</span></div></div>`;
}
function renderTasks(){
  ensureTasks();
  const now = new Date(), midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), nextWeek = new Date(weekStart().getTime() + 7 * 864e5);
  $('#daily-body').innerHTML = `<p class="reset-in">New tasks in ${until(midnight - now)}${T.swaps < 1 ? ' · one free swap today' : ''}</p>` + T.d.map((t, i) => taskCard('d', t, i)).join('') + bonusCard('d');
  $('#weekly-body').innerHTML = `<p class="reset-in">New tasks in ${until(nextWeek - now)}</p>` + T.w.map((t, i) => taskCard('w', t, i)).join('') + bonusCard('w');
  renderAch(); updateBadge(); updateCoinUI(); try{ renderXPBar(); }catch(e){}
}
$('#screen-tasks').addEventListener('click', e => {
  const c = e.target.closest('[data-claim]'), s = e.target.closest('[data-swap]'), b = e.target.closest('[data-bonus]'), f = e.target.closest('[data-af]');
  if(c){ const [k, i] = c.dataset.claim.split(':'); claimTask(k, +i, c); }
  else if(s) swapTask(+s.dataset.swap);
  else if(b) claimBonus(b.dataset.bonus, b);
  else if(f){ achFilter = f.dataset.af; sfx('tick'); renderAch(); }
});

/* ---------- Achievements screen ---------- */
let achFilter = 'all'; const openCats = new Set(['Getting started']);
const fmtProg = (k, v) => k === 'minutes' ? (v >= 60 ? `${Math.floor(v / 60)}h ${Math.floor(v % 60)}m` : `${Math.floor(v)}m`) : fmt(Math.floor(v));
function achCard(id){
  const a = ACH[id], got = !!ach[id], v = Math.min(L[a.k] || 0, a.t), t = TIER[a.tier];
  return `<div class="acv tier-${a.tier}${got ? ' got' : ''}"><div class="acv-h"><b>${esc(a.n)}</b><span class="tier"><i class="coin"></i>${t.c} · ${t.n}</span></div>
    <span class="acv-d">${esc(a.d)}${a.skin ? ` · unlocks ${SKIN_NAME[a.skin]} dice` : ''}</span>
    ${!got && a.t > 1 ? `<div class="bar"><i style="width:${Math.round(v / a.t * 100)}%"></i></div><small>${fmtProg(a.k, v)} / ${fmtProg(a.k, a.t)}</small>` : ''}</div>`;
}
function renderAch(){
  const ids = Object.keys(ACH), got = ids.filter(i => ach[i]).length, el = $('#ach-body');
  let h = `<div class="ach-sum"><div><b>${got}</b> of ${ids.length} unlocked</div><div class="bar"><i style="width:${got / ids.length * 100}%"></i></div></div>
    <div class="afilter">${[['all', 'All'], ['todo', 'Locked'], ['done', 'Unlocked']].map(([k, n]) => `<button type="button" data-af="${k}" class="${achFilter === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  CATS.forEach(cat => {
    const list = ids.filter(i => ACH[i].cat === cat), n = list.filter(i => ach[i]).length;
    const shown = list.filter(i => achFilter === 'all' || (achFilter === 'done') === !!ach[i]);
    if(shown.length) h += `<details class="ach-cat" data-cat="${cat}"${openCats.has(cat) || achFilter !== 'all' ? ' open' : ''}><summary><span>${cat}</span><em>${n} / ${list.length}</em></summary>${shown.map(achCard).join('')}</details>`;
  });
  el.innerHTML = h;
}
$('#ach-body').addEventListener('toggle', e => { const d = e.target; if(d.dataset && d.dataset.cat){ if(d.open) openCats.add(d.dataset.cat); else openCats.delete(d.dataset.cat); } }, true);

// Called when a whole game ends (after recordGame has updated the win streak).
function trackGame(mode, won, extra){
  if(!countsForStats()) return;
  track('game', Object.assign({mode, won, level:G.opts.level, bots:G.opts.bots, turns:G.hturns || 0, busts:G.hbusts || 0}, extra || {}));
}

ensureTasks(); touchDay(); flushAch(); refreshSkins(); renderTasks();
