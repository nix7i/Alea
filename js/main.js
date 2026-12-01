"use strict";
$$('#menu-dice, .logo').forEach(e => { e.style.cursor = 'pointer'; e.addEventListener('click', () => { track('logo'); if(settings.motion && introDone) playIntro($('#screen-menu')); }); });
{ const v = $('#ver'); if(v) v.textContent = GAME_VERSION; }
show('screen-menu');
