"use strict";
/* ---------- Alea DATA: gear, bosses, round twists and between-round events ----------
   Everything that makes a run feel different lives in this file as plain data, so adding a new item or boss is one new entry.
   The RULES that use this data are in alea.js (flow and screens) and the bank/bust helpers further down.

   GEAR   kind: die (2 slots) / relic (3 slots) / cursed (2 slots)    r: rarity c(ommon) u(ncommon) r(are)     cost: gold in the shop
          Optional hooks (all optional, only the ones an item needs):
            dice(d,rnd,hot)  changes the rolled dice (d is the array of faces)       pts(p,idx)  changes what a set-aside is worth
            add(ctx)         flat points added to a bank                              mul(ctx)    multiplier on a bank
            start / botStart points you / the bots begin each round with              hotPts      extra points for hot dice
            tint:[i,...] + cls   which die positions get a colour on the table                                                    */
const KIND = {die:'Special die', relic:'Relic', cursed:'Cursed'}, CAP = {die:2, relic:3, cursed:2};
const RARITY = {c:'Common', u:'Uncommon', r:'Rare'};
const best5 = (d, i, hot) => { let b = -1, bv = d[i]; for(let v = 1; v <= 6; v++){ const t = d.slice(); t[i] = v; const sc = evalRoll(t, hot).score; if(sc > b){ b = sc; bv = v; } } return bv; };
const ITEMS = {
  /* ---- special dice ---- */
  wild:{kind:'die',r:'r',cost:14,name:'Wild Die',desc:'Your 3rd die each roll becomes whatever scores best, 60% of the time.',tint:[2],cls:'wildd',
    dice(d,rnd,hot){ if(d.length > 2 && rnd() < .6) d[2] = best5(d, 2, hot); }},
  gold:{kind:'die',r:'c',cost:8,name:'Gold Die',desc:'Your 1st die each roll pays +100 when it scores.',tint:[0],cls:'goldd',
    pts(p,idx){ return idx.includes(0) ? p + 100 : p; }},
  loaded:{kind:'die',r:'c',cost:7,name:'Loaded Die',desc:'Your 2nd die each roll lands on a 1 or 5 half the time.',tint:[1],cls:'loadedd',
    dice(d,rnd){ if(d.length > 1 && rnd() < .5) d[1] = rnd() < .5 ? 1 : 5; }},
  again:{kind:'die',r:'c',cost:8,name:'Second Wind',desc:'Your 4th die rerolls once if it did not land on a 1 or 5.',tint:[3],cls:'againd',
    dice(d,rnd){ if(d.length > 3 && d[3] !== 1 && d[3] !== 5) d[3] = 1 + Math.floor(rnd()*6); }},
  twin:{kind:'die',r:'u',cost:11,name:'Twin Die',desc:'Your 5th die copies your 6th die 40% of the time. Hello, triples.',tint:[4],cls:'twind',
    dice(d,rnd){ if(d.length > 5 && rnd() < .4) d[4] = d[5]; }},
  ember:{kind:'die',r:'u',cost:10,name:'Ember Die',desc:'Your 2nd die pays +50 when it scores.',tint:[1],cls:'emberd',
    pts(p,idx){ return idx.includes(1) ? p + 50 : p; }},
  mirror:{kind:'die',r:'r',cost:13,name:'Mirror Die',desc:'Your 2nd die copies your 1st die every roll.',tint:[0,1],cls:'mirrord',
    dice(d){ if(d.length > 1) d[1] = d[0]; }},
  ace:{kind:'die',r:'u',cost:10,name:'Ace Die',desc:'Your 6th die lands on a 1 a third of the time.',tint:[5],cls:'aced',
    dice(d,rnd){ if(d.length > 5 && rnd() < .34) d[5] = 1; }},
  /* ---- relics ---- */
  bounty:{kind:'relic',r:'c',cost:6,name:'Bounty Hunter',desc:'+3 gold after every round you win.'},
  coin:{kind:'relic',r:'c',cost:7,name:'Lucky Coin',desc:'Hot dice pay +500.',hotPts:500},
  head:{kind:'relic',r:'c',cost:6,name:'Head Start',desc:'Begin every round with +500.',start:500},
  steady:{kind:'relic',r:'c',cost:7,name:'Steady Hands',desc:'+150 every time you bank.',add:()=>150},
  net:{kind:'relic',r:'u',cost:9,name:'Safety Net',desc:'Your first bust each round still banks 30% of the turn.'},
  interest:{kind:'relic',r:'c',cost:8,name:'Piggy Bank',desc:'End of round: 1 gold for every 3 you are holding (max 5).'},
  momentum:{kind:'relic',r:'u',cost:10,name:'Momentum',desc:'Each bank in a row adds +100 to the next one (up to +500). A bust resets it.',add:()=>Math.min(500, 100*RUN.streak)},
  gambit:{kind:'relic',r:'u',cost:9,name:'Opening Gambit',desc:'Your first bank of each round gets +400.',add:()=>RUN.bankedThisRound ? 0 : 400},
  thrift:{kind:'relic',r:'c',cost:8,name:'Coupon Book',desc:'Shop gear costs 20% less and rerolls cost 1 less.'},
  spark:{kind:'relic',r:'c',cost:7,name:'Spark Plug',desc:'Every hot dice also pays 1 gold.'},
  chain:{kind:'relic',r:'r',cost:14,name:'Chain Reaction',desc:'Each hot dice in a turn makes that bank x1.25 bigger.',mul:c=>Math.pow(1.25, c.t.hots || 0)},
  banker:{kind:'relic',r:'u',cost:10,name:'Banker',desc:'Banks of 1,500 or more are 10% bigger.',mul:c=>c.n >= 1500 ? 1.1 : 1},
  longhaul:{kind:'relic',r:'c',cost:8,name:'Long Haul',desc:'Banks after 4 or more rolls get +300.',add:c=>c.t.rollNo >= 4 ? 300 : 0},
  rally:{kind:'relic',r:'u',cost:9,name:'Comeback Kid',desc:'The bank right after a bust is 40% bigger.',mul:()=>RUN.rally ? 1.4 : 1},
  /* ---- cursed (big upside, real downside) ---- */
  glass:{kind:'cursed',r:'c',cost:5,name:'Glass Cannon',desc:'Start each round +1,500, but your banks are cut by 25%.',start:1500,mul:()=>.75},
  devil:{kind:'cursed',r:'c',cost:5,name:"Devil's Deal",desc:'All points you score x1.5, but the bot starts each round +1,000.',botStart:1000,pts:p=>Math.round(p*1.5/50)*50},
  purse:{kind:'cursed',r:'c',cost:4,name:'Greedy Purse',desc:'Banks pay +50%, but you cannot bank under 500.',mul:()=>1.5,minBank:500},
  blood:{kind:'cursed',r:'u',cost:5,name:'Blood Money',desc:'+4 gold after every round, but the bot starts each round +800.',botStart:800,winGold:4},
  thorn:{kind:'cursed',r:'u',cost:6,name:'Thorn Crown',desc:'Hot dice pay +1,000, but every bust also costs you 300 points.',hotPts:1000},
  frail:{kind:'cursed',r:'c',cost:5,name:'Fragile Greed',desc:'Banks are 40% bigger, but no bank can pay more than 2,000.',mul:()=>1.4,cap:2000},
  hourglass:{kind:'cursed',r:'u',cost:6,name:'Borrowed Time',desc:'Start each round +2,000, but every bank you make gives the bot +200.',start:2000}
};
const GLYPH = {"wild": "<path d=\"M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z\"/>", "bounty": "<circle cx=\"12\" cy=\"12\" r=\"8\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M12 2v4M12 18v4M2 12h4M18 12h4\"/>", "glass": "<path d=\"M12 3l7 6-7 12-7-12zM5 9h14\"/>", "gold": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 6.5v11M9.5 9.5a2 2 0 011.5-1h2.2a1.7 1.7 0 010 3.5h-2.4a1.7 1.7 0 000 3.5H13a2 2 0 001.5-1\"/>", "loaded": "<rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"3\"/><path d=\"M12 7.5v8M8.5 12.5L12 16l3.5-3.5\"/>", "coin": "<circle cx=\"9\" cy=\"9\" r=\"3.5\"/><circle cx=\"15\" cy=\"9\" r=\"3.5\"/><circle cx=\"9\" cy=\"15\" r=\"3.5\"/><circle cx=\"15\" cy=\"15\" r=\"3.5\"/>", "head": "<path d=\"M5 6l6 6-6 6M12 6l6 6-6 6\"/>", "steady": "<circle cx=\"12\" cy=\"5\" r=\"2\"/><path d=\"M12 7v14M8 11h8M5 14a7 7 0 0014 0\"/>", "net": "<path d=\"M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z\"/>", "devil": "<path d=\"M5 4c0 4 2 6 4 7M19 4c0 4-2 6-4 7\"/><circle cx=\"12\" cy=\"14\" r=\"6\"/><path d=\"M10 14h.01M14 14h.01\"/>", "purse": "<path d=\"M8 8h8l3 12H5zM9 8c0-4 6-4 6 0\"/>", "again": "<path d=\"M20 12a8 8 0 11-3-6.2M20 4v4h-4\"/>", "twin": "<rect x=\"3\" y=\"7\" width=\"10\" height=\"10\" rx=\"2\"/><rect x=\"11\" y=\"7\" width=\"10\" height=\"10\" rx=\"2\"/>", "ember": "<path d=\"M12 3c1 4 5 5 5 10a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z\"/>", "mirror": "<path d=\"M12 3v18M7 8l-4 4 4 4M17 8l4 4-4 4\"/>", "ace": "<path d=\"M12 3l9 18H3zM12 10v5\"/>", "interest": "<path d=\"M5 12a7 5 0 0114 0v3a7 5 0 01-14 0zM9 6.5L8 4M15 6.5L16 4M12 9v5\"/>", "momentum": "<path d=\"M3 17l5-5 4 3 8-8M15 7h5v5\"/>", "gambit": "<path d=\"M5 20V4h11l-2 4 2 4H5\"/>", "thrift": "<rect x=\"3\" y=\"7\" width=\"18\" height=\"10\" rx=\"2\"/><path d=\"M9 7v10M15 7v10\" stroke-dasharray=\"2 2\"/>", "spark": "<path d=\"M13 2L5 14h6l-1 8 8-12h-6z\"/>", "chain": "<rect x=\"3\" y=\"9\" width=\"9\" height=\"6\" rx=\"3\"/><rect x=\"12\" y=\"9\" width=\"9\" height=\"6\" rx=\"3\"/>", "banker": "<path d=\"M3 10l9-6 9 6zM5 10v8M10 10v8M14 10v8M19 10v8M3 20h18\"/>", "longhaul": "<path d=\"M3 16h18M5 16l2-6h10l2 6M8 20h.01M16 20h.01\"/>", "rally": "<path d=\"M4 20c0-8 4-12 16-12M14 4l6 4-4 6\"/>", "blood": "<path d=\"M12 3c4 5 6 8 6 11a6 6 0 01-12 0c0-3 2-6 6-11z\"/>", "thorn": "<path d=\"M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z\"/>", "frail": "<path d=\"M12 3l-2 6 4 3-3 4 2 5M7 5l3 4\"/>", "hourglass": "<path d=\"M6 3h12M6 21h12M7 3c0 6 5 6 5 9s-5 3-5 9M17 3c0 6-5 6-5 9s5 3 5 9\"/>"};

/* ---- bosses: one random mid boss (round 4) and one random final boss (round 8) per run, both shown on the road from the start ----
   silence: a gear kind that is switched OFF during that fight   botStart / bots / cap / tax / clock / steal: the twist, see runBank and runAfterBank   */
const BOSSES = {
  tax:{name:'Tax Collector', note:'you lose 15% of every bank.', tax:.15},
  clock:{name:'The Clockmaker', note:'the bot gains +300 after each of your turns.', clock:300},
  hexer:{name:'The Hexer', note:'your special dice are switched off.', silence:'die'},
  pick:{name:'Pickpocket', note:'steals 8% of every bank you make.', steal:.08},
  house:{name:'The House', note:'starts with +1,500 and plays hard.', botStart:1500, level:'hard'},
  silencer:{name:'The Silencer', note:'your relics are switched off. The bot starts +800.', silence:'relic', botStart:800},
  purifier:{name:'The Purifier', note:'your cursed items are switched off. The bot starts +700.', silence:'cursed', botStart:700},
  twins:{name:'The Twins', note:'two bots race you, each starting +500.', bots:2, botStart:500, targetAdj:-500},
  void:{name:'The Void', note:'no bank can pay more than 2,500. Hard bot.', cap:2500, level:'hard'}
};
const BOSS_POOL = {mid:['tax', 'clock', 'hexer', 'pick'], final:['house', 'silencer', 'purifier', 'twins', 'void']};

/* ---- round twists: about half the normal rounds after the first have one. You see it when the round is next in line. ---- */
const MODS = {
  tax:{name:'Tax Season', desc:'your banks are 10% smaller.', tax:.10},
  headwind:{name:'Headwind', desc:'the bot starts +700.', botStart:700},
  tailwind:{name:'Tailwind', desc:'you start +700.', start:700},
  rich:{name:'High Stakes', desc:'a smarter bot, but +5 gold if you win.', harder:true, gold:5},
  fragile:{name:'Thin Ice', desc:'every bust costs an extra 250 points.', bust:250},
  swift:{name:'Sprint', desc:'the target is 1,000 lower.', targetAdj:-1000},
  marathon:{name:'Marathon', desc:'the target is 1,000 higher, but +4 gold if you win.', targetAdj:1000, gold:4},
  picky:{name:'Picky Bank', desc:'you cannot bank under 400.', minBank:400},
  heat:{name:'Heat Wave', desc:'hot dice pay +300.', hotPts:300}
};

/* ---- between-round events (about half of the wins lead to one). Each choice: label, run(R) returns the result text ---- */
const pickItem = (R, kind) => { const p = Object.keys(ITEMS).filter(k => !R.items.includes(k) && (!kind || ITEMS[k].kind === kind)); return p.length ? p[Math.floor(rng() * p.length)] : null; };
const freeSlot = (R, k) => R.items.filter(i => ITEMS[i].kind === ITEMS[k].kind).length < CAP[ITEMS[k].kind];
const EVENTS = [
  {id:'camp', title:'Campfire', text:'A quiet fire. You can rest or restock.',
    ch:R => [{label:'Rest: next round starts +700', run:R => { R.nextStart += 700; return 'You start the next round with +700.'; }}, {label:'Take 3 gold', run:R => { R.gold += 3; return 'You pocket 3 gold.'; }}]},
  {id:'bet', title:"Gambler's Table", text:'A stranger offers an even bet: 5 gold for a 50% shot at 15.',
    ch:R => [R.gold >= 5 ? {label:'Bet 5 gold', run:R => { R.gold -= 5; if(rng() < .5){ R.gold += 15; return 'You won! +15 gold.'; } return 'Snake eyes. -5 gold.'; }} : {label:'Not enough gold', off:true}, {label:'Walk away', run:()=>'You keep your gold.'}]},
  {id:'merch', title:'Wandering Merchant', text:'He swears this one is half price.',
    ch:R => { const k = pickItem(R), it = k && ITEMS[k], cost = it ? Math.ceil(it.cost / 2) : 0;
      return [it && R.gold >= cost && freeSlot(R, k) ? {label:`Buy ${it.name} for ${cost} gold`, run:R => { R.gold -= cost; R.items.push(k); track('buy'); return `${it.name} is yours.`; }} : {label:it ? `${it.name} (${cost} gold): no room or gold` : 'Sold out', off:true}, {label:'Decline', run:()=>'He shrugs and moves on.'}]; }},
  {id:'idol', title:'Cursed Idol', text:'It hums quietly. Take it for free?',
    ch:R => { const k = pickItem(R, 'cursed'); return [k && freeSlot(R, k) ? {label:`Take ${ITEMS[k].name}`, run:R => { R.items.push(k); return `${ITEMS[k].name}: ${ITEMS[k].desc}`; }} : {label:'No room for it', off:true}, {label:'Leave it', run:()=>'You leave it humming.'}]; }},
  {id:'smith', title:'Dice Smith', text:'He will melt down one piece of your gear into something new of the same kind.',
    ch:R => R.items.length ? [{label:'Reforge a random item', run:R => { const old = R.items[Math.floor(rng() * R.items.length)], k = pickItem(R, ITEMS[old].kind); if(!k) return 'Nothing new to forge.'; R.items[R.items.indexOf(old)] = k; return `${ITEMS[old].name} became ${ITEMS[k].name}.`; }}, {label:'No thanks', run:()=>'Fine, fine.'}] : [{label:'You have nothing to reforge', off:true}, {label:'Leave', run:()=>''}]},
  {id:'shrine', title:'Shrine of Greed', text:'Sacrifice one item and the shrine pays 12 gold.',
    ch:R => R.items.length ? [{label:'Sacrifice a random item', run:R => { const k = R.items.splice(Math.floor(rng() * R.items.length), 1)[0]; R.gold += 12; return `${ITEMS[k].name} is gone. +12 gold.`; }}, {label:'Leave', run:()=>'The shrine goes dim.'}] : [{label:'Nothing to sacrifice', off:true}, {label:'Leave', run:()=>''}]},
  {id:'rival', title:'The Rival', text:'A rival offers 10 gold if you let the next bot start +1,000.',
    ch:R => [{label:'Take the deal', run:R => { R.gold += 10; R.nextBot += 1000; return '+10 gold. The next bot starts +1,000.'; }}, {label:'Refuse', run:()=>'Honour intact.'}]},
  {id:'find', title:'Lucky Find', text:'Something glints in the dirt.',
    ch:R => [{label:'Pick it up: +8 gold', run:R => { R.gold += 8; return '+8 gold.'; }}]}
];
