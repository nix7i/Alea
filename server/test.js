"use strict";
/* Quick self-test: run with `npm test`. Uses a temporary in-memory database and checks the account rules and login flow. */
process.env.PORT = '3911'; process.env.ADMIN_USER = 'Boss_9'; process.env.ADMIN_PASS = 'correct horse battery';
const {start} = require('./server.js'); const B = 'http://localhost:3911'; let bad = 0;
const post = (p, b, h = {}) => fetch(B + p, {method:'POST', headers:{'Content-Type':'application/json', ...h}, body:JSON.stringify(b)}).then(async r => ({s:r.status, j:await r.json()}));
const t = (name, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); if(!ok) bad++; };
(async () => {
  await start();
  t('health', (await fetch(B + '/api/health').then(r => r.json())).alea === true);
  t('game page served', (await fetch(B + '/')).status === 200);
  t('server folder not served', (await fetch(B + '/server/server.js')).status === 404);
  let r = await post('/api/register', {username:'ab', password:'longenough1'}); t('short name rejected', r.s === 400);
  r = await post('/api/register', {username:'1abc', password:'longenough1'}); t('name must start with a letter', r.s === 400);
  r = await post('/api/register', {username:'Admin', password:'longenough1'}); t('reserved name rejected', r.s === 400);
  r = await post('/api/register', {username:'boss_9', password:'longenough1'}); t('admin name protected', r.s === 400);
  r = await post('/api/register', {username:'Mia_7', password:'short'}); t('short password rejected', r.s === 400);
  r = await post('/api/register', {username:'Mia_7', password:'mia_7'.padEnd(8, 'x')}); t('register ok', r.s === 200 && r.j.user.name === 'Mia_7' && !r.j.user.admin);
  const tok = r.j.token;
  r = await post('/api/register', {username:'mia_7', password:'longenough1'}); t('duplicate (any case) rejected', r.s === 409);
  r = await post('/api/login', {username:'MIA_7', password:'mia_7xxx'}); t('login case-insensitive', r.s === 200 && r.j.user.name === 'Mia_7');
  r = await post('/api/login', {username:'Mia_7', password:'wrongwrong'}); t('wrong password 401', r.s === 401);
  r = await post('/api/login', {username:'nobody', password:'wrongwrong'}); t('unknown user 401 (same message)', r.s === 401 && r.j.error === 'Wrong username or password.');
  r = await fetch(B + '/api/me', {headers:{Authorization:'Bearer ' + tok}}).then(async x => ({s:x.status, j:await x.json()})); t('me with token', r.s === 200 && r.j.user.name === 'Mia_7');
  r = await fetch(B + '/api/me', {headers:{Authorization:'Bearer nope'}}).then(x => x.status); t('me with bad token 401', r === 401);
  r = await post('/api/login', {username:'boss_9', password:'correct horse battery'}); t('admin login + flag', r.s === 200 && r.j.user.admin === true);
  for(let i = 0; i < 9; i++) r = await post('/api/login', {username:'Mia_7', password:'guessguess' + i}); t('guessing gets rate limited', r.s === 429);
  console.log(bad ? bad + ' FAILED' : 'All passed'); process.exit(bad ? 1 : 0);
})();
