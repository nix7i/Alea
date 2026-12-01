"use strict";
/* ---------------------------------------------------------------------
   Asset loader. Two ways to find the pictures and sounds:
   1) Project mode (normal): real files in the assets/ folder next to index.html.
   2) Single-file build: tools/build_single.py embeds every file as base64 in window.EMBEDDED_ASSETS.
   The rest of the game only ever calls assetURL() and assetBytes(), so it does not care which mode is running. */
const ASSETS = window.EMBEDDED_ASSETS || null;
const ALIAS = {};                 // optional renames: ALIAS['old/name.png'] = 'new/name.png'
const _url = {};
const mimeOf = p => p.endsWith('.mp3') ? 'audio/mpeg' : p.endsWith('.gif') ? 'image/gif' : 'image/png';
function assetURL(p){
  p = ALIAS[p] || p;
  if(!ASSETS) return 'assets/' + p;
  if(_url[p]) return _url[p];
  if(p.endsWith('.mp3')){ const b = atob(ASSETS[p]), u = new Uint8Array(b.length); for(let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return _url[p] = URL.createObjectURL(new Blob([u], {type:'audio/mpeg'})); }
  return _url[p] = 'data:' + mimeOf(p) + ';base64,' + ASSETS[p];
}
// Returns a Promise of the file's bytes (used to decode sound effects).
function assetBytes(p){
  p = ALIAS[p] || p;
  if(!ASSETS) return fetch('assets/' + p).then(r => { if(!r.ok) throw new Error('missing asset ' + p); return r.arrayBuffer(); });
  const b = atob(ASSETS[p]), u = new Uint8Array(b.length); for(let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return Promise.resolve(u.buffer);
}
