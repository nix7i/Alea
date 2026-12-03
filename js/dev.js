"use strict";
/* ---------- Developer panel (owner only) ----------
   Type the secret passphrase into the "Your name" box on the Player tab and the panel opens (the name box is cleared again).
   The passphrase is NOT in this file. Only a salted, slowed-down hash of it is (DEV_HASH), so reading the source does not reveal it.
   It is not remembered between visits on purpose: you type it again each time. Honest limit: this is a browser game, so anyone can
   change THEIR OWN save with the browser tools. This only hides the shortcut; it cannot protect a future online leaderboard (that needs a server). */
const DEV_HASH = '563906287e807d582f87007ef27f587990d370d49e6f39c3efb5b3ca51bd61db', DEV_LEN = 12;
// -- SHA-256 on text, written out so it works on plain http and file:// too (crypto.subtle needs https) --
const SHA_K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
function sha256(bytes){
  const l = bytes.length, n = ((l + 9 + 63) >> 6) << 6, m = new Uint8Array(n); m.set(bytes); m[l] = 0x80;
  const dv = new DataView(m.buffer); dv.setUint32(n - 4, l * 8 >>> 0); dv.setUint32(n - 8, Math.floor(l / 0x20000000));
  let h = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]; const w = new Uint32Array(64), r = (x, k) => (x >>> k) | (x << (32 - k));
  for(let o = 0; o < n; o += 64){
    for(let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for(let i = 16; i < 64; i++){ const a = w[i-15], b = w[i-2]; w[i] = (w[i-16] + (r(a,7) ^ r(a,18) ^ (a >>> 3)) + w[i-7] + (r(b,17) ^ r(b,19) ^ (b >>> 10))) >>> 0; }
    let [a, b, c, d, e, f, g, hh] = h;
    for(let i = 0; i < 64; i++){ const t1 = (hh + (r(e,6) ^ r(e,11) ^ r(e,25)) + ((e & f) ^ (~e & g)) + SHA_K[i] + w[i]) >>> 0, t2 = ((r(a,2) ^ r(a,13) ^ r(a,22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0; }
    h = [a, b, c, d, e, f, g, hh].map((v, i) => (h[i] + v) >>> 0);
  }
  const out = new Uint8Array(32), ov = new DataView(out.buffer); h.forEach((v, i) => ov.setUint32(i * 4, v)); return out;
}
// slowed down on purpose (30,000 rounds) so guessing a passphrase offline is expensive
function devHash(pass){
  let x = new TextEncoder().encode('alea-dev-v1|' + pass);
  for(let i = 0; i < 30000; i++){ const y = new Uint8Array(x.length + 4); y.set(x); y.set([i & 255, i >> 8 & 255, 7, 1], x.length); x = sha256(y); }
  return Array.from(x, b => b.toString(16).padStart(2, '0')).join('');
}
/* ---- the secret trigger ---- */
$('#set-name').addEventListener('input', e => {
  const v = e.target.value; if(v.length !== DEV_LEN) return;
  if(devHash(v) !== DEV_HASH) return;
  e.target.value = ''; settings.name = ''; saveJSON('fdh-settings', settings); sfx('achieve'); devOpen();
});

/* ---- the panel ---- */
let devEl = null;
function devNums(){                                   // every plain number in stats (this device's game records) and L (lifetime counters)
  const rows = []; [['stats', stats], ['L', L]].forEach(([src, o]) => Object.keys(o).forEach(k => { if(typeof o[k] === 'number' && !(src === 'L' && k === 'coins')) rows.push({src, k, v:o[k]}); }));
  return rows.sort((a, b) => a.k.localeCompare(b.k));
}
function devOpen(){
  if(devEl) devEl.remove();
  devEl = document.createElement('div'); devEl.id = 'dev'; document.body.appendChild(devEl);
  const rows = devNums();
  devEl.innerHTML = `<div class="dev-box"><div class="dev-top"><h2>Dev panel</h2><button type="button" class="btn small" id="dev-x">Close</button></div>
    <p class="help">Changes apply when you press Apply. Only you can open this.</p>
    <div class="dev-row"><label for="dev-coins">Coins</label><input id="dev-coins" type="number" inputmode="numeric" value="${L.coins}"><button type="button" class="btn small primary" data-q="coins">Apply</button></div>
    <div class="dev-quick"><button type="button" class="btn small" data-q="skins">Unlock all skins</button><button type="button" class="btn small" data-q="noskins">Remove all skins</button>
      <button type="button" class="btn small" data-q="heat">Max Alea heat</button><button type="button" class="btn small" data-q="coins99">+10,000 coins</button></div>
    <input id="dev-find" type="search" placeholder="Filter stats (e.g. wins, bank, hot)">
    <div class="dev-list" id="dev-list">${rows.map(r => `<label class="dev-stat" data-k="${r.k}"><span>${r.k}${r.src === 'stats' ? ' <i>(record)</i>' : ''}</span><input type="number" data-src="${r.src}" data-key="${r.k}" value="${r.v}" data-orig="${r.v}" inputmode="decimal"></label>`).join('')}</div>
    <button type="button" class="btn primary big" data-q="apply">Apply stat changes</button></div>`;
  devEl.addEventListener('click', e => {
    if(e.target.id === 'dev-x'){ devEl.remove(); devEl = null; return; }
    const q = e.target.closest('[data-q]'); if(!q) return; const a = q.dataset.q;
    if(a === 'coins'){ L.coins = Math.max(0, Math.round(+$('#dev-coins').value || 0)); }
    else if(a === 'coins99'){ L.coins += 10000; $('#dev-coins').value = L.coins; }
    else if(a === 'skins'){ SH.own = SKINS.map(s => s.id); shSave(); }
    else if(a === 'noskins'){ SH.own = STARTERS.filter(s => ['ivory', 'cherry', 'ocean'].includes(s.color)).map(s => s.id); SH.eq = 'c_ivory'; shSave(); applyDieSkin(); }
    else if(a === 'heat'){ runBest.heat = MAXHEAT; saveJSON('fdh-run', runBest); }
    else if(a === 'apply'){ $$('#dev-list input').forEach(i => { const o = i.dataset.src === 'L' ? L : stats, n = +i.value; if(isFinite(n) && i.value !== i.dataset.orig){ o[i.dataset.key] = n; i.dataset.orig = i.value; } }); saveStats(); }
    lifeSave(); updateCoinUI(); renderShop(); sfx('bank'); toast && toast('Saved');
  });
  $('#dev-find').addEventListener('input', e => { const f = e.target.value.trim().toLowerCase(); $$('#dev-list .dev-stat').forEach(l => { l.hidden = !!f && !l.dataset.k.toLowerCase().includes(f); }); });
}
