"use strict";
/* ---------- 16. Pig: the turn loop ---------- */
async function pigStart(players){
  const id = G.id, n = players.length;
  let order = [...Array(n).keys()];
  if(G.opts.order==='last') order = [...order.slice(1), 0];
  else if(G.opts.order==='random') order.sort(() => rng()-.5);
  G.s = newPig(players, order);
  say(`${who(players[order[0]])} goes first.`); render();
  await pigRunGame(id);
}
async function pigRunGame(id){
  while(alive(id) && !G.s.done) await pigPlayTurn(id);
  if(!alive(id)) return;
  const S = G.s, res = S.result;
  const list = '<ul>' + S.players.map(p => `<li>${esc(who(p))}: ${p.bust ? 'busted (0)' : p.final}</li>`).join('') + '</ul>';
  G.table = {type:'ghost', n:1}; sfx(res.type==='win' ? 'win' : 'bust'); if(res.type==='win') fxWin(); render();
  const me = S.players[0];
  recordGame('pig', res.type==='win' && !S.players[res.winners[0]].isBot, `${me.bust ? 'bust' : me.final} vs best ${res.score}`);
  trackGame('pig', res.type==='win' && !S.players[res.winners[0]].isBot, {});
  const names = res.winners.map(i => esc(who(S.players[i]))).join(' and ');
  if(res.type==='win') endOfGame(`${who(S.players[res.winners[0]])} won!`, `<p>Highest bank: ${res.score}.</p>${list}`);
  else if(res.type==='tie') endOfGame('It is a tie!', `<p>${names} both banked ${res.score}.</p>${list}`);
  else endOfGame('Everyone busted', `<p>Nobody banked a point. The game is a tie.</p>${list}`);
}
function pigHint(){
  const S = G.s, b = pigBest(S), run = S.running;
  if(run===0) return b.score>0 ? `Beat ${b.score} to take the lead.` : 'Roll to build a score. A 1 loses everything.';
  if(b.score===0) return `Running score ${run}. Bank it or push your luck.`;
  const name = who(S.players[b.who]);
  return run<=b.score ? `Running score ${run}. You need ${b.score+1-run} more to beat ${name}'s ${b.score}.`
                      : `Running score ${run}, ahead of ${name}'s ${b.score}. Bank it or push on?`;
}
async function pigPlayTurn(id){
  const S = G.s, p = S.players[S.cur], bot = p.isBot;
  G.table = {type:'ghost', n:1}; G.busy = false; sfx('turn');
  say(bot ? `${who(p)} is up.` : `${turnLead(p)} ` + pigHint()); render();
  if(bot && !(await pause(id, 800))) return;

  let nr = 0;                                   // rolls so far this Pig turn
  for(;;){
    let act;
    if(bot){ act = pigBotAction(S, p.level, rng); if(!(await pause(id, 650))) return; }
    else { G.busy = false; render(); const a = await awaitAction(); if(!alive(id)) return; act = a.type; }

    if(act==='bank' && S.running>0){
      const ci = S.cur, v = pigBank(S); sfx('bank');
      if(!bot){ recordTurn('pig', v, false); track('pigbank', {amount:v, rolls:nr}); }
      floatScore('+' + v, $('#v-total'), $$('#board .pcard')[ci], 'chip'); fxBank($$('#board .pcard')[ci], v);
      logPush(`${who(p)} banked ${v}`, 'good'); say(`${who(p)} banked ${v}.`); G.busy = true; render();
      await pause(id, 1000); return;
    }
    if(act!=='roll') continue;
    G.busy = true; render(); sfx('rollone');
    const v = 1 + Math.floor(rng()*6);                       // roll first, animate, then apply to the rules state
    if(!(await animateRoll(id, [v]))) return;
    const r = pigRoll(S, () => (v-1)/6 + 0.001);
    if(!bot){ nr++; track('pigroll', {v}); }
    if(r.bust){
      G.table = {type:'roll', vals:[v], mark:'bust', landAt:performance.now()}; sfx('bust');
      if(!bot){ recordTurn('pig', 0, true); track('pigbust', {lost:r.lost || 0}); }
      const msg = `${who(p)} rolled a 1${r.lost?` and lost ${r.lost}`:''}. Bust!`;
      say(msg); logPush(msg, 'bad'); render(); bustFx(r.lost || 0);
      await pause(id, 1500); return;
    }
    G.table = {type:'roll', vals:[v], mark:'', landAt:performance.now()}; sfx('score');
    logPush(`${who(p)} rolled a ${v} (running ${S.running})`);
    say(bot ? `${who(p)} rolled a ${v}. Running score ${S.running}.` : `${G.humans>1 ? who(p) : 'You'} rolled a ${v}. ${pigHint()}`);
  }
}
