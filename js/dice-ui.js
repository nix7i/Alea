"use strict";
/* ---------- 4. Drawing dice ---------- */
// Pip positions as [row, column] on a 3x3 grid inside the die.
const PIPS = {1:[[2,2]], 2:[[1,1],[3,3]], 3:[[1,1],[2,2],[3,3]], 4:[[1,1],[1,3],[3,1],[3,3]],
              5:[[1,1],[1,3],[2,2],[3,1],[3,3]], 6:[[1,1],[2,1],[3,1],[1,3],[2,3],[3,3]]};
const pipsHTML = v => (PIPS[v] || []).map(([r,c]) => `<i style="grid-area:${r}/${c}"></i>`).join('');
/* Dice3D: one reusable 3D cube. Faces 1/6, 2/5, 3/4 are opposite pairs; CSS orients the cube so face v looks at you. */
function dieHTML(v, cls='', i=null, tappable=false){
  const idx = i===null ? '' : ` data-i="${i}"`;
  const label = v ? `Die showing ${v}` : 'Empty die slot';
  const flat = v && (!settings.dice3d || /\bmini\b/.test(cls));
  if(!v || flat) return `<button type="button" class="die ${flat?'flat ':''}${cls}${tappable?' tap':''}" data-v="${v}"${idx} aria-label="${label}"${tappable?'':' tabindex="-1"'}>${pipsHTML(v)}</button>`;
  const cube = v ? `<span class="cube"><span class="spin">${[1,2,3,4,5,6].map(n => `<span class="face f${n}">${pipsHTML(n)}</span>`).join('')}</span></span><span class="sh"></span>` : '';
  return `<button type="button" class="die ${cls}${tappable?' tap':''}" data-v="${v}"${idx} aria-label="${label}"${tappable?'':' tabindex="-1"'}>${cube}</button>`;
}
function fillDice(container){
  $$('[data-faces]', container).forEach(el => { el.innerHTML = el.dataset.faces.split(',').map(v => dieHTML(+v)).join(''); });
}

/* ---------- 5. Dialog (one reusable modal) ---------- */
let modalCancel = null;
function openModal({title, body, actions, onCancel, quiet}){
  if(!quiet) sfx('open');
  $('#modal .sheet').classList.remove('pick'); $('#modal-title').textContent = title;
  $('#modal-body').innerHTML = body || ''; $('#modal-body').onclick = null; $('#modal-body').onchange = null;
  const box = $('#modal-actions'); box.innerHTML = '';
  (actions || []).forEach(a => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn' + (a.primary ? ' primary' : ''); b.textContent = a.label;
    b.addEventListener('click', () => { closeModal(); a.onClick && a.onClick(); });
    box.appendChild(b);
  });
  modalCancel = onCancel || null;
  $('#modal').hidden = false;
  const first = $('#modal-actions .btn.primary') || $('#modal-actions .btn');
  if(first) first.focus();
}
function closeModal(){ if(!$('#modal').hidden) sfx('close'); $('#modal').hidden = true; modalCancel = null; $('#modal .sheet').classList.remove('pick'); }
document.addEventListener('keydown', e => { if(e.key==='Escape' && !$('#modal').hidden && modalCancel){ const f=modalCancel; closeModal(); f(); } });

/* ---------- 6. Rules text (shown in options and in-game) ---------- */
const RULES = {
  tenk: `<ul>
    <li><b>Goal:</b> be first to reach exactly 10,000, or roll six of a kind in one throw for an instant win.</li>
    <li><b>Get on the board:</b> you need 1,000 or more in a single turn before you can bank anything.</li>
    <li><b>Your turn:</b> roll all six dice, set aside scoring dice, then bank or roll the rest. No scoring dice means a bust and you lose the turn's points.</li>
    <li><b>First roll:</b> you pick which scoring dice to keep. From the second roll on, every scoring die is taken for you.</li>
    <li><b>Hot dice:</b> if all six dice score, roll all six again.</li>
    <li><b>Hot numbers:</b> keep three or more of a kind and that number is hot for the next roll only (leave the triple behind and it is not hot). Each die showing it adds 100.</li>
    <li><b>Three pairs:</b> with all six dice, three different pairs (like 2-2 4-4 6-6) score 500 and count as hot dice.</li>
    <li><b>Doubles reroll:</b> if your last 2 dice are a pair, or your last 4 dice are two pairs, and none of them are 1s or 5s, you roll them again for free instead of busting. It happens automatically.</li>
    <li><b>Exact landing:</b> going over 10,000 is a bust.</li></ul>
    <div class="scroll-x"><table><thead><tr><th>Dice</th><th>Points</th><th>3 of a kind</th><th>4</th><th>5</th></tr></thead><tbody>
    <tr><td>Single 1</td><td>100</td><td>1s: 1,000</td><td>2,000</td><td>4,000</td></tr>
    <tr><td>Single 5</td><td>50</td><td>2s: 200</td><td>400</td><td>800</td></tr>
    <tr><td>House (1-5 or 2-6)</td><td>500</td><td>3s: 300</td><td>600</td><td>1,200</td></tr>
    <tr><td>Full House (1-6)</td><td>1,500</td><td>4s: 400</td><td>800</td><td>1,600</td></tr>
    <tr><td>Six of a kind</td><td>Win</td><td>5s: 500</td><td>1,000</td><td>2,000</td></tr>
    <tr><td>Three pairs (6 dice)</td><td>500</td><td>6s: 600</td><td>1,200</td><td>2,400</td></tr></tbody></table></div>`,
  pig: `<ul>
    <li>Roll one die again and again, adding each roll (2 to 6) to your running score.</li>
    <li>Bank any time to lock the score in.</li>
    <li>Roll a 1 before banking and you bust: your score drops to 0.</li>
    <li>Everyone gets one turn. Each next player must beat the highest banked score to win.</li>
    <li>If everyone busts, the game is a tie.</li></ul>`
};
