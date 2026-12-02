"use strict";
/* =====================================================================
   PART A. THE RULES ENGINE
   Pure functions only: no DOM, no timers. Everything here can be tested
   without a browser. The screens (Part B) just call these functions.
   ===================================================================== */
/* ===== ENGINE START ===== */
let TARGET = 10000, LOOSE = false, RUN = null;          // exact score needed to win
let GET_ON_BOARD = 1000;     // must score this much in ONE turn to start banking
const KIND_BASE = {1:1000, 2:200, 3:300, 4:400, 5:500, 6:600};  // value of three of a kind
const WORDS = {1:'a', 2:'two', 3:'three', 4:'four', 5:'five'};

function rollDice(n, rnd){ return Array.from({length:n}, () => 1 + Math.floor(rnd()*6)); }

// counts[face] = how many dice show that face (index 0 unused)
function countsOf(dice){ const c=[0,0,0,0,0,0,0]; for(const d of dice) c[d]++; return c; }

// Faces that appear 3+ times in a roll. These become "hot" for the next roll.
function tripleFaces(dice){ const c=countsOf(dice), out=[]; for(let f=1;f<=6;f++) if(c[f]>=3) out.push(f); return out; }

// Score for one face value showing c times, ignoring straights.
// 3 of a kind = base, 4 = base x2, 5 = base x4. Lone 1s are 100, lone 5s are 50.
function faceScore(f, c){
  if(c >= 3){ const k = Math.min(c,5); return {score: KIND_BASE[f]*(k===3?1:k===4?2:4), used:c, label:`${WORDS[k]} ${f}s`}; }
  if(f===1 && c>0) return {score:100*c, used:c, label:c===1?'a 1':'two 1s'};
  if(f===5 && c>0) return {score:50*c,  used:c, label:c===1?'a 5':'two 5s'};
  return {score:0, used:0, label:''};
}

// Score every face on its own (no straights).
function arrangeFaces(counts){
  let score=0; const used=[0,0,0,0,0,0,0], labels=[];
  for(let f=1; f<=6; f++){ const r=faceScore(f,counts[f]); score+=r.score; used[f]=r.used; if(r.label) labels.push(r.label); }
  return {score, used, labels};
}

// Best way to score a group of dice: try plain faces, House (1-5 or 2-6) and Full House (1-6).
function bestArrangement(counts){
  let best = arrangeFaces(counts);
  const total = a => a.used.reduce((x,y)=>x+y,0);
  // House rule: three pairs (three different numbers, each exactly twice) is worth 500 when all 6 dice are in play.
  if(counts.reduce((a,b)=>a+b,0)===6 && counts.filter(c => c===2).length===3 && 500 > best.score)
    best = {score:500, used:counts.slice(), labels:['three pairs']};
  const tryStraight = (faces, pts, name) => {
    if(!faces.every(f => counts[f] >= 1)) return;
    const rest = counts.slice(); faces.forEach(f => rest[f]--);
    const a = arrangeFaces(rest);
    const used = a.used.slice(); faces.forEach(f => used[f]++);
    const cand = {score: pts + a.score, used, labels:[name, ...a.labels]};
    if(cand.score > best.score || (cand.score === best.score && total(cand) > total(best))) best = cand;
  };
  tryStraight([1,2,3,4,5], 500, 'House');
  tryStraight([2,3,4,5,6], 500, 'House');
  tryStraight([1,2,3,4,5,6], 1500, 'Full House');
  return best;
}

// Turn "used per face" into a true/false flag per die position.
function markUsed(dice, used){ const left=used.slice(); return dice.map(d => left[d]>0 ? (left[d]--, true) : false); }

// Evaluate a whole roll. `hot` = faces that are hot for THIS roll (+100 per matching die).
function evalRoll(dice, hot){
  hot = hot || [];
  const counts = countsOf(dice);
  if(dice.length===6 && counts.some(c => c===6))
    return {instantWin:true, score:0, bonus:0, idxUsed:dice.map(()=>false), used:counts, labels:['six of a kind'], counts, usedCount:0};
  const arr = bestArrangement(counts);
  let score = arr.score, bonus = 0; const used = arr.used.slice(), labels = arr.labels.slice();
  for(const h of hot){ if(counts[h]>0){ const b=100*counts[h]; bonus+=b; used[h]=counts[h]; labels.push(`hot ${h}s +${b}`); } }
  score += bonus;
  const idxUsed = markUsed(dice, used);
  return {instantWin:false, score, bonus, idxUsed, used, labels, counts, usedCount: idxUsed.filter(Boolean).length};
}

// First-roll "selective scoring": is this chosen group of dice a legal keep? Every chosen die must score.
function evalSelection(dice, idx){
  if(!idx.length) return {valid:false, score:0, labels:[]};
  const counts = countsOf(idx.map(i => dice[i]));
  if(counts.some(c => c===6)) return {valid:false, score:0, labels:[]};
  const arr = bestArrangement(counts);
  const usedTotal = arr.used.reduce((a,b)=>a+b,0);
  return {valid: arr.score>0 && usedTotal===idx.length, score: arr.score, labels: arr.labels};
}

// Every legal keep for a first roll (at most 63 groups of 6 dice).
function enumerateSelections(dice){
  const out=[], n=dice.length;
  for(let mask=1; mask<(1<<n); mask++){
    const idx=[]; for(let i=0;i<n;i++) if(mask & (1<<i)) idx.push(i);
    const e = evalSelection(dice, idx);
    if(e.valid) out.push({idx, score:e.score, labels:e.labels});
  }
  return out;
}

/* ---------- One 10,000 turn ---------- */
// House rule: when the dice left are ALL pairs (2 dice = one pair, 4 dice = two different pairs) and no pair is
// 1s or 5s, a roll that would bust is thrown again for free instead. 1s and 5s are excluded because they score anyway.
function isFreeReroll(dice){
  const c = countsOf(dice), faces = [];
  for(let f=1; f<=6; f++) if(c[f]>0) faces.push(f);
  if(faces.some(f => f===1 || f===5)) return false;
  if(dice.length===2) return faces.length===1 && c[faces[0]]===2;
  if(dice.length===4) return faces.length===2 && faces.every(f => c[f]===2);
  return false;
}
function newTurn(){
  return {total:0, held:[], rollNo:0, hot:[], diceLeft:6, roll:null, phase:'roll', hotDice:false, endReason:null};
}
function newTenK(players, first){ return {players, cur:first, turn:newTurn(), winner:null, winReason:null}; }

// Can the current player bank right now?
function tkCanBank(S){
  const p=S.players[S.cur], t=S.turn;
  return t.total>0 && (p.onBoard || t.total>=GET_ON_BOARD) && (LOOSE || p.score+t.total<=TARGET) && !(RUN && !p.isBot && t.total<runMin());
}

// Roll the dice that are still in play. Sets turn.phase to one of:
//  'reroll' (doubles: roll the same dice again, no bust)  'over' (six of a kind, instant win)  'bust' (nothing scores / forced over 10,000)
//  'select' (first roll: you choose what to keep)  'auto' (later rolls: all scoring dice are taken)
function tkRoll(S, rnd){                      // wrapper: rolls, then tells the tracker (human rolls only)
  const r = tkRoll0(S, rnd), p = S.players[S.cur], t = S.turn;
  if(!p.isBot) track('roll', {dice:r.dice, ev:r.ev, rollNo:t.rollNo, free:t.phase === 'reroll'});
  return r;
}
function tkRoll0(S, rnd){
  const t=S.turn, p=S.players[S.cur];
  if(t.hotDice){ t.held=[]; t.hotDice=false; }      // hot dice: pick all six back up
  t.rollNo++;
  const dice = rollDice(t.diceLeft, rnd);
  if(RUN && !p.isBot) runDice(dice, rnd, t.hot);
  const hotNow = t.hot;                              // hot numbers that apply to THIS roll
  const ev = evalRoll(dice, hotNow);
  t.roll = {dice, ev, hotNow, options:null};
  // 3+ of a kind makes that number hot for the NEXT roll only. A number already hot cannot refresh itself.
  t.hot = tripleFaces(dice).filter(f => !hotNow.includes(f));
  if(ev.instantWin){ S.winner=S.cur; S.winReason='six'; t.phase='over'; return t.roll; }
  if(ev.score===0){
    if(isFreeReroll(dice)){ t.hot = hotNow; t.phase='reroll'; return t.roll; }   // free reroll: hot window is kept
    t.phase='bust'; t.endReason='nothing'; return t.roll;
  }
  if(t.rollNo===1){
    t.roll.options = enumerateSelections(dice);
    const minOpt = Math.min(...t.roll.options.map(o => o.score));
    if(!LOOSE && p.score + t.total + minOpt > TARGET){ t.phase='bust'; t.endReason='over'; return t.roll; }
    t.phase='select';
  } else t.phase='auto';
  return t.roll;
}

// Set dice aside. `idx` = dice chosen (first roll only; later rolls take every scoring die).
function tkSetAside(S, idx){
  const t=S.turn, p=S.players[S.cur], r=t.roll;
  let pts, labels;
  if(t.rollNo===1){
    const e = evalSelection(r.dice, idx);
    if(!e.valid) return {ok:false};
    pts=e.score; labels=e.labels;
  } else {
    idx = r.ev.idxUsed.map((u,i)=>u?i:-1).filter(i=>i>=0);
    pts=r.ev.score; labels=r.ev.labels;
  }
  if(RUN && !p.isBot) pts = runPts(pts, idx);
  t.total += pts;
  idx.forEach(i => t.held.push(r.dice[i]));
  // A number only stays hot if the three-or-more of a kind was actually TAKEN. Skipping the triple (keeping only 1s and 5s, say) cancels it.
  const taken = countsOf(idx.map(i => r.dice[i]));
  t.hot = t.hot.filter(f => taken[f] >= 3);
  t.diceLeft -= idx.length;
  if(t.diceLeft===0){ t.diceLeft=6; t.hotDice=true; if(!p.isBot) track('hot', {hots:(t.hots = (t.hots || 0) + 1), first:t.rollNo === 1}); if(RUN && !p.isBot){ const hb = runHot(); if(hb){ t.total += hb; pts += hb; } } }   // all six scored: hot dice
  if(!p.isBot) track('keep', {pts, total:t.total, bonus:t.rollNo > 1 ? r.ev.bonus : 0});
  const proj = p.score + t.total;
  if(LOOSE && proj >= TARGET){ p.score=proj; p.onBoard=true; S.winner=S.cur; S.winReason='race'; t.phase='over'; return {ok:true, pts, labels, idx, result:'win'}; }
  if(proj > TARGET){ t.phase='bust'; t.endReason='over'; return {ok:true, pts, labels, idx, result:'over'}; }
  if(proj === TARGET){ p.score=TARGET; p.onBoard=true; S.winner=S.cur; S.winReason='exact'; t.phase='over'; return {ok:true, pts, labels, idx, result:'win'}; }
  t.phase='decide';
  return {ok:true, pts, labels, idx, result:'ok'};
}

function tkEndTurn(S){ S.cur=(S.cur+1)%S.players.length; S.turn=newTurn(); }
function tkBank(S){ const p=S.players[S.cur], t=S.turn; let n=t.total; if(RUN && !p.isBot) n=runBank(n, t); if(!p.isBot) track('bank', {amount:n, rolls:t.rollNo});
  p.score+=n; p.onBoard=true; if(RUN && !p.isBot) runAfterBank(S, p, n);
  if(LOOSE && p.score>=TARGET){ S.winner=S.cur; S.winReason='race'; } tkEndTurn(S); return n; }

// Opening roll-off: everyone rolls a die, highest goes first, ties re-roll.
function rollOff(n, rnd){
  let contenders=[...Array(n).keys()]; const rounds=[];
  for(;;){
    const rolls = contenders.map(i => ({i, v:1+Math.floor(rnd()*6)}));
    rounds.push(rolls);
    const top = Math.max(...rolls.map(r=>r.v));
    contenders = rolls.filter(r=>r.v===top).map(r=>r.i);
    if(contenders.length===1) return {first:contenders[0], rounds};
  }
}

/* ---------- 10,000 bot brains ---------- */
// Value of keeping more dice to roll again (index = dice left after setting aside; 0 means hot dice).
const DICE_BONUS = [350, 0, 40, 100, 180, 260, 0];

// First roll: which dice should the bot keep?
function botPickSelection(S, level, rnd){
  const p=S.players[S.cur], t=S.turn, opts=t.roll.options, base=p.score+t.total;
  if(level==='easy' && rnd() < .3){ const lg = opts.filter(o => base+o.score < TARGET), pl = lg.length ? lg : opts; return pl[Math.floor(rnd()*pl.length)].idx; }   // easy bots sometimes just misplay
  const exact = opts.find(o => base+o.score === TARGET);        // landing exactly on 10,000 wins
  if(exact) return exact.idx;
  const legal = opts.filter(o => base+o.score < TARGET);
  const pool = legal.length ? legal : opts;
  const weight = level==='hard' ? 1 : level==='medium' ? 0.7 : 0;  // easy bots are greedy: keep max points
  let best=null, bestV=-1;
  for(const o of pool){
    const left = t.roll.dice.length - o.idx.length;
    const v = o.score + weight*DICE_BONUS[left] + (level==='easy' ? rnd()*30 : 0);
    if(v>bestV){ bestV=v; best=o; }
  }
  return best.idx;
}

// Bank at this turn total? Thresholds depend on how many dice are left to roll.
const BANK_AT = {
  easy:   {6:700,  5:550,  4:450,  3:350, 2:300, 1:250},
  medium: {6:1600, 5:1200, 4:900,  3:650, 2:450, 1:350},
  hard:   {6:2000, 5:1200, 4:800,  3:500, 2:350, 1:300}
};
function botShouldBank(S, level, rnd){
  if(!tkCanBank(S)) return false;
  if(level==='easy' && rnd() < .25) return rnd() < .5;          // easy bots sometimes bank or roll on a whim
  const p=S.players[S.cur], t=S.turn;
  const dist = TARGET - (p.score + t.total);
  let th = BANK_AT[level][t.diceLeft];
  if(level==='easy') th *= (0.7 + rnd()*0.6) * 0.7;
  else if(level==='medium') th *= 0.6 + rnd()*0.8;               // medium is a bit erratic
  else {
    const oppBest = Math.max(...S.players.filter((_,i)=>i!==S.cur).map(o=>o.score));
    if(oppBest >= 9000 && oppBest > p.score) th *= 2;          // opponent about to win: take risks
    else if(p.score > oppBest + 2500) th *= 0.75;               // comfortably ahead: play safe
    if(dist <= 500) return true;                                  // close to the finish: stop gambling
  }
  return t.total >= th;
}

/* ---------- Pig ---------- */
function newPig(players, order){
  players.forEach(p => { p.final=null; p.bust=false; });
  return {players, order, pos:0, cur:order[0], running:0, done:false, result:null};
}
function pigBest(S){ let score=0, who=null; S.players.forEach((p,i)=>{ if(p.final!==null && p.final>score){ score=p.final; who=i; } }); return {score, who}; }
function pigFinish(S, value, bust){
  const p=S.players[S.cur]; p.final=value; p.bust=bust; S.running=0; S.pos++;
  if(S.pos >= S.order.length){ S.done=true; S.result=pigOutcome(S); } else S.cur=S.order[S.pos];
}
function pigOutcome(S){
  const top = Math.max(...S.players.map(p=>p.final));
  const winners = S.players.map((p,i)=>p.final===top?i:-1).filter(i=>i>=0);
  if(top===0) return {type:'alltie', winners, score:0};
  return {type: winners.length>1 ? 'tie' : 'win', winners, score:top};
}
// A 1 busts: the player scores 0 and their turn ends. Anything else adds to the running score.
function pigRoll(S, rnd){
  const v = 1 + Math.floor(rnd()*6);
  if(v===1){ const lost=S.running; pigFinish(S,0,true); return {v, bust:true, lost}; }
  S.running += v; return {v, bust:false};
}
function pigBank(S){ const v=S.running; pigFinish(S,v,false); return v; }

// Returns 'roll' or 'bank'.
function pigBotAction(S, level, rnd){
  const run=S.running, best=pigBest(S).score, after=S.order.length-1-S.pos;  // after = players still to go
  if(run===0) return 'roll';
  if(level==='easy') return run >= 11 + Math.floor(rnd()*7) ? 'bank' : 'roll';  // ignores the score to beat
  if(best>0 && run<=best) return 'roll';        // must beat the leader; banking less is a sure loss
  if(after===0) return 'bank';                  // last to play and already ahead: stop
  const goal = Math.min(30, (level==='hard' ? 20 : 17) + (level==='hard' ? 4 : 2)*after);
  return run >= goal ? 'bank' : 'roll';
}
/* ===== ENGINE END ===== */
