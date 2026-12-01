"use strict";
/* ---------- 17. Start-up ---------- */
applySettings();
syncSettingsUI();
fillDice(document);
$('#menu-dice').innerHTML = dieHTML(1);
$('#menu-dice .die').style.setProperty('--a', '-6deg');
