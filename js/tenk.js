"use strict";
/* ---------- 15. 10,000: the turn loop ---------- */
async function tkStart(players){
  const id = G.id;
  G.s = newTenK(players, 0);
  const opt = G.opts.start;
  let first = 0, rounds = null;
  if(opt==='random') first = Math.floor(rng()*players.length);
  else if(opt==='rolloff'){ const r = rollOff(players.length, rng); first = r.first; rounds = r.rounds; }
  G.s.cur = first;
  say(`${who(players[first])} goes first.`); render();
  if(rounds){
    const body = rounds.map((rd,k) => `<div class="ro-round"><span class="ro-label">Round ${k+1}</span>${rd.map(r =>
      `<span><b>${esc(who(players[r.i]))}</b>${dieHTML(r.v,'mini')}</span>`).join('')}</div>`).join('');
    await new Promise(res => openModal({title:'Opening roll', body: body + `<p><b>${esc(who(players[first]))}</b> goes first.</p>`,
      actions:[{label:'Start game', primary:true, onClick:res}], onCancel:res}));
    if(!alive(id)) return;
  }
  await tkRunGame(id);
}
async function tkRunGame(id){
  while(alive(id) && G.s.winner===null) await tkPlayTurn(id);
  if(!alive(id)) return;
  const S = G.s, w = S.players[S.winner];
  if(RUN) return runRoundEnd(S, w);
  sfx('win'); fxWin(); render();
  recordGame('tenk', !w.isBot, S.winReason==='six' ? 'six of a kind' : `${fmt(S.players[0].score)} pts`);
  trackGame('tenk', !w.isBot, {six:S.winReason === 'six', shutout:!w.isBot && S.players.slice(1).every(q => q.score <= 2000), close:!w.isBot && S.players.slice(1).some(q => q.score >= 9000)});
  endOfGame(`${who(w)} won!`, S.winReason==='six'
    ? `<p>Six of a kind in one roll. Instant win.</p>`
    : `<p>${esc(who(w))} landed on exactly 10,000.</p>`);
}

// Plays one whole turn (for a human or a bot) and returns when it ends.
async function tkPlayTurn(id){
  const S = G.s, p = S.players[S.cur], bot = p.isBot, t = S.turn;
  G.sel = new Set(); G.busy = false; G.table = {type:'ghost', n:6}; sfx('turn');
  say(bot ? `${who(p)} is up.` : `${turnLead(p)} Roll all six dice.`); render();
  if(bot && !(await pause(id, 800))) return;
  let rollNow = bot;                       // bots roll straight away; humans wait for the Roll button

  for(;;){
    // ---- Step 1: ROLL ----
    if(!rollNow){
      const a = await awaitAction(); if(!alive(id)) return;
      if(a.type !== 'roll') continue;
    }
    rollNow = false; G.busy = true; render(); sfx('roll');
    const r = tkRoll(S, rng);
    if(!(await animateRoll(id, r.dice))) return;
    G.table = {type:'roll', vals:r.dice, r, t, landAt:performance.now()};
    logPush(`${who(p)} rolled ${r.dice.join(' ')}`);
    if(t.phase==='reroll'){                                  // doubles: free reroll, automatic (no button)
      const msg = `Doubles! ${who(p)} gets a free reroll of ${r.dice.length} dice.`;
      say(msg); logPush(msg, 'hot'); sfx('reroll'); fxReroll($('#dice-row')); render();
      if(!(await pause(id, 1500))) return;
      rollNow = true; continue;
    }

    if(t.phase==='over'){ say('SIX OF A KIND!'); render(); await pause(id, 1200); return; }
    if(t.phase==='bust'){ await tkBust(id, p, t); return; }

    // ---- Step 2: SET DICE ASIDE ----
    let idx;
    if(t.phase==='select'){
      if(bot){
        say(`${who(p)} is choosing dice.`); render(); if(!(await pause(id, 800))) return;
        idx = botPickSelection(S, p.level, rng); G.sel = new Set(idx); render(); if(!(await pause(id, 800))) return;
      } else {
        G.busy = false; say('First roll: tap the dice you want to keep, or take all scoring.'); render();
        for(;;){
          const a = await awaitAction(); if(!alive(id)) return;
          if(a.type==='confirm' && evalSelection(r.dice, [...G.sel]).valid){ idx = [...G.sel]; break; }
        }
        G.busy = true;
      }
    } else {                                                 // later rolls: scoring dice are taken automatically
      say(`${r.ev.labels.join(' + ')} for ${fmt(r.ev.score)}.`); render();
      if(!(await pause(id, bot ? 900 : 1000))) return;
    }
    snapAside(idx || r.ev.idxUsed.map((u,i) => u ? i : -1).filter(i => i >= 0), t.held.length);
    const res = tkSetAside(S, idx);
    G.sel = new Set();
    logPush(`${who(p)} set aside ${res.labels.join(' + ')} for ${fmt(res.pts)}`, 'good');
    if(res.result==='over'){ await tkBust(id, p, t); return; }
    if(res.result==='win'){ G.table = {type:'ghost', n:0}; render(); return; }
    if(t.hot.length){ logPush(`${t.hot.join(' and ')}${t.hot.length>1?' are':' is'} hot on the next roll`, 'hot'); sfx('hot'); }   // only announced once the triple is really kept
    floatScore('+' + fmt(res.pts), $('#dice-row'), $('#v-total'), 'chip');
    fxScore($('#dice-row'));
    if(t.hotDice){ floatScore('HOT DICE!', $('#dice-row'), null, 'mult', -46); shockwave(); confetti(); fxHotDice($('#dice-row')); }
    sfx(t.hotDice ? 'hotdice' : 'score');
    G.table = {type:'ghost', n:t.diceLeft};
    const need = !p.onBoard && t.total<GET_ON_BOARD ? ` You need ${fmt(GET_ON_BOARD-t.total)} more in this turn to get on the board.` : '';
    say(t.hotDice ? `Hot dice! All six scored. Turn total ${fmt(t.total)}.` : `Turn total ${fmt(t.total)}, ${t.diceLeft} ${t.diceLeft===1?'die':'dice'} left.${bot?'':need}`);

    // ---- Step 3: BANK or ROLL AGAIN ----
    if(bot){
      render(); if(!(await pause(id, 900))) return;
      if(botShouldBank(S, p.level, rng)){ await tkDoBank(id, p); return; }
      rollNow = true;
    } else {
      G.busy = false; render();
      const a = await awaitAction(); if(!alive(id)) return;
      if(a.type==='bank' && tkCanBank(S)){ await tkDoBank(id, p); return; }
      rollNow = a.type==='roll';
    }
  }
}
async function tkDoBank(id, p){
  const S = G.s, t = S.turn, amount = t.total;
  G.busy = true; sfx('bank');
  if(!p.isBot && !RUN) recordTurn('tenk', amount, false);
  floatScore('+' + fmt(amount), $('#v-total'), $$('#board .pcard')[S.cur], 'chip');
  if(amount >= 1000){ shockwave(); confetti(); }
  fxBank($$('#board .pcard')[S.cur], amount);
  const got = tkBank(S);
  logPush(`${who(p)} banked ${fmt(got)} (score ${fmt(p.score)})`, 'good');
  say(`${who(p)} banked ${fmt(got)}.`); G.table = {type:'ghost', n:6}; render();
  await pause(id, 900);
}
async function tkBust(id, p, t){
  const S = G.s, lost = t.total;
  sfx('bust'); G.busy = true;
  if(RUN && !p.isBot){ RUN.turns++; if(rHas('net') && !RUN.netUsed && lost>0){ RUN.netUsed = true; const g = Math.floor(lost*.3/50)*50; p.score += g; logPush(`Safety Net saved ${fmt(g)}`, 'good'); } }
  if(!p.isBot) track('bust', {lost, over:t.endReason === 'over', first:t.rollNo === 1});
  if(!p.isBot && !RUN) recordTurn('tenk', 0, true);
  const msg = t.endReason==='over'
    ? `${who(p)} would go over 10,000. Bust${lost?`, lost ${fmt(lost)}`:''}.`
    : `No scoring dice. ${who(p)} busted${lost?` and lost ${fmt(lost)}`:''}.`;
  say(msg); logPush(msg, 'bad'); render(); bustFx(lost);
  if(!(await pause(id, 1600))) return;
  tkEndTurn(S);
}
