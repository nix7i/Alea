"use strict";
/* ---------- Coins, lifetime counters, achievements, daily and weekly tasks ----------
   HOW IT FITS TOGETHER (read this first):
   * Every real thing a human player does in a game calls track('eventName', {details}).  Examples: 'roll', 'bank', 'bust', 'hot', 'game'.
   * track() does three jobs:  1) bumps LIFETIME COUNTERS in L (rolls, busts, wins ...)   2) unlocks any ACHIEVEMENT whose counter reached its target
     3) moves the progress of today's DAILY tasks and this week's WEEKLY tasks.
   * Coins live in L.coins. Achievements pay out the moment they unlock; tasks pay out when you press Claim.
   * Daily and weekly tasks are built from a "pool" of templates plus random numbers. The random numbers come from a generator seeded with the
     date, so the tasks stay the same all day (even after a reload) but are different every day. */

const SKIN_NAME = {jade:'Jade', gold:'Gold', onyx:'Onyx'};
const TIER = {e:{n:'Easy', c:10}, m:{n:'Medium', c:30}, h:{n:'Hard', c:100}, x:{n:'Insane', c:400}};   // name and coin reward per difficulty
let L = Object.assign({coins:0}, loadJSON('fdh-life', {}));       // lifetime counters + coin balance
let ach = loadJSON('fdh-ach', {});                                 // which achievements are unlocked
let T = loadJSON('fdh-tasks', {});                                 // today's and this week's tasks
window.__nuked = false;                                            // set by the reset-all-data flow so nothing re-saves afterwards

/* ---- saving (throttled, and never after a data wipe) ---- */
let lifeTimer = 0;
function lifeSave(){ if(window.__nuked) return; clearTimeout(lifeTimer); lifeTimer = setTimeout(() => { if(!window.__nuked) saveJSON('fdh-life', L); }, 300); }
function saveTasks(){ if(!window.__nuked) saveJSON('fdh-tasks', T); }
const flushAll = () => { if(window.__nuked) return; saveJSON('fdh-life', L); saveJSON('fdh-tasks', T); };
window.addEventListener('pagehide', flushAll);
document.addEventListener('visibilitychange', () => { if(document.hidden) flushAll(); });

/* ---- toasts: a small queue so two messages never overwrite each other ---- */
const toastQ = []; let toastBusy = false;
function toast(msg){ toastQ.push(msg); if(toastQ.length > 6) toastQ.shift(); if(!toastBusy) nextToast(); }
function nextToast(){
  const el = $('#toast'), m = toastQ.shift();
  if(!m){ toastBusy = false; el.hidden = true; return; }
  toastBusy = true; el.textContent = m; el.hidden = false; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  setTimeout(nextToast, toastQ.length ? 2300 : 3500);
}

/* ---- counters ---- */
const dirty = new Set();                                            // counters that changed during this event
function bump(k, n){ n = n === undefined ? 1 : n; L[k] = (L[k] || 0) + n; dirty.add(k); }                  // add to a counter
function best(k, v){ if(v > (L[k] || 0)){ L[k] = v; dirty.add(k); } }                                     // keep the highest value ever seen

/* ---- achievements: defined as "ladders" (the same goal at growing targets) ----
   rung = [target, name, tier, extra]   tier: e = easy, m = medium, h = hard, x = insane.  extra can force an id or attach a dice skin reward. */
const ACH = {};
const CATS = ['Getting started', 'Games', 'Streaks', 'Wins with style', 'Banking', 'Hot dice', 'Lucky rolls', 'Busts', 'Pig', 'Alea', 'Collection', 'Dedication', 'Tasks and coins'];
function ladder(cat, k, desc, rungs){
  rungs.forEach(([t, n, tier, x]) => { const id = (x && x.id) || `${k}_${t}`;
    ACH[id] = {n, d:desc(t), tier, k, t, cat}; if(x && x.skin) ACH[id].skin = x.skin; });
}
const one = (a, b) => n => n === 1 ? a : b.replace('%', fmt(n));    // "Win a game" for 1, "Win 10 games" for more
const mins = n => n < 60 ? `${n} minutes` : `${n / 60} hours`;

ladder('Getting started', 'tutorial', () => 'Finish the How to play guide', [[1, 'Student', 'e']]);
ladder('Getting started', 'name', () => 'Type your name on the Player tab', [[1, 'Hello, My Name Is', 'e']]);
ladder('Getting started', 'pfp', one('Change your profile picture', 'Change your profile picture % times'), [[1, 'Fresh Face', 'e'], [5, 'Costume Change', 'e'], [25, 'Identity Crisis', 'm']]);
ladder('Getting started', 'rules', () => 'Open the Rules during a game', [[1, 'Fine Print', 'e']]);
ladder('Getting started', 'setting', one('Change a setting', 'Change settings % times'), [[1, 'Tinkerer', 'e'], [25, 'Knob Twiddler', 'm']]);
ladder('Getting started', 'logo', n => `Tap the title dice or logo ${n} times`, [[10, 'Poke the Logo', 'e'], [100, 'Fidget Spinner', 'm'], [500, 'Compulsive Clicker', 'h']]);

ladder('Games', 'games', one('Finish a game', 'Finish % games'), [[1, 'Dice Rookie', 'e'], [10, 'Regular', 'e'], [25, 'Table Fixture', 'm'], [50, 'Dedicated', 'm'], [100, 'Centurion', 'h'], [250, 'Dice Addict', 'h'], [500, 'Touch Grass?', 'x'], [1000, 'Legend of Alea', 'x']]);
ladder('Games', 'wins', one('Win a game', 'Win % games'), [[1, "Beginner's Luck", 'e'], [10, 'Getting Good', 'e'], [25, 'Quarter Century', 'm'], [50, 'Half Century', 'm'], [100, 'Century Club', 'h'], [250, 'Dominator', 'h'], [500, 'Unstoppable', 'x']]);
ladder('Games', 'wins_tenk', one('Win a game of 10,000', 'Win % games of 10,000'), [[1, 'Exactly Right', 'e'], [10, 'Dead On', 'm'], [50, 'Sniper', 'h'], [150, 'Perfect Landing', 'x']]);
ladder('Games', 'wins_pig', one('Win a game of Pig', 'Win % games of Pig'), [[1, 'This Little Piggy', 'e'], [10, 'Bacon Bringer', 'm'], [50, 'Pigmaster', 'h'], [150, 'Pig Overlord', 'x']]);
ladder('Games', 'games_tenk', n => `Finish ${n} games of 10,000`, [[25, 'Ten-K Tourist', 'm'], [100, 'Ten-K Local', 'h'], [500, 'Ten-K Lifer', 'x']]);
ladder('Games', 'games_pig', n => `Finish ${n} games of Pig`, [[25, 'Pig Pen Visitor', 'm'], [100, 'Pig Pen Resident', 'h'], [500, 'Born in the Barn', 'x']]);
ladder('Games', 'wins_easy', n => `Win ${n} games against Easy bots`, [[5, 'Warm-Up', 'e'], [25, 'Easy Does It', 'e'], [100, 'Easy Money', 'm']]);
ladder('Games', 'wins_medium', n => `Win ${n} games against Medium bots`, [[5, 'Stepping Up', 'e'], [25, 'Middle Manager', 'm'], [100, 'Medium Rare', 'h']]);
ladder('Games', 'wins_hard', one('Win a game against a Hard bot', 'Win % games against Hard bots'), [[1, 'Hard Hat', 'm'], [5, 'Bot Breaker', 'h'], [25, 'Hard Knocks', 'h'], [100, 'Silicon Slayer', 'x']]);

ladder('Streaks', 'streak_best', n => `Win ${n} games in a row`, [[2, 'Back to Back', 'e'], [3, 'Hat Trick', 'e'], [5, 'On a Roll', 'm'], [10, 'Heating Up', 'h'], [20, 'Untouchable', 'x'], [50, 'Is This Cheating?', 'x']]);

ladder('Wins with style', 'win_shutout', one('Win 10,000 while every bot is under 2,000', 'Win 10,000 with every bot under 2,000, % times'), [[1, 'Shut Out', 'm'], [10, 'Whitewash', 'h'], [50, 'Humiliation', 'x']]);
ladder('Wins with style', 'win_close', one('Win 10,000 while a bot sits at 9,000 or more', 'Win 10,000 with a bot at 9,000+, % times'), [[1, 'Photo Finish', 'm'], [10, 'Heart Attack', 'h'], [25, 'Nerves of Steel', 'x']]);
ladder('Wins with style', 'win_t8', one('Win 10,000 in 8 of your turns or fewer', 'Win 10,000 in 8 turns or fewer, % times'), [[1, 'Speed Run', 'h'], [10, 'Fast Hands', 'x']]);
ladder('Wins with style', 'win_t6', () => 'Win 10,000 in 6 of your turns or fewer', [[1, 'Warp Speed', 'x']]);
ladder('Wins with style', 'win_clean', one('Win 10,000 without busting once', 'Win 10,000 without a single bust, % times'), [[1, 'Clean Sheet', 'h'], [10, 'Flawless', 'x']]);

ladder('Banking', 'bank_best', n => `Bank ${fmt(n)} or more in a single turn`, [[1000, 'Getting On Board', 'e'], [1500, 'Nice Haul', 'e'], [2000, 'Big Spender', 'm', {id:'big'}], [3000, 'Heavy Hitter', 'm'], [4000, 'Big Game Hunter', 'h'], [5000, 'High Roller', 'h'], [7000, 'Whale', 'x'], [9500, 'So Close to a Win', 'x']]);
ladder('Banking', 'bank_total', n => `Bank ${fmt(n)} points in total`, [[10000, 'Pocket Money', 'e'], [50000, 'Saving Up', 'e'], [100000, 'Six Figures', 'm'], [250000, 'Fat Stacks', 'm'], [500000, 'Half a Million', 'h'], [1000000, 'Millionaire', 'x'], [5000000, 'Dice Tycoon', 'x']]);
ladder('Banking', 'banks', n => `Bank ${fmt(n)} times`, [[10, 'Careful Saver', 'e'], [50, 'Regular Deposit', 'e'], [250, 'Banker', 'm'], [1000, 'Federal Reserve', 'h']]);
ladder('Banking', 'peak', n => `Reach a turn total of ${fmt(n)}, even if you bust after`, [[2500, 'Pushing It', 'm'], [5000, 'Living Dangerously', 'h'], [8000, 'Absolute Madlad', 'x']]);
ladder('Banking', 'turn_rolls', n => `Roll ${n} times in a single turn`, [[5, 'Rolling Along', 'e'], [8, 'Marathon Turn', 'm'], [12, 'Just One More', 'h'], [16, "Can't Stop, Won't Stop", 'x']]);

ladder('Hot dice', 'hot', one('Roll hot dice', 'Roll hot dice % times'), [[1, 'On Fire', 'e', {id:'hot'}], [5, 'Warming Hands', 'e'], [25, 'Hot Streak', 'm'], [100, 'Inferno', 'h'], [250, 'Walking Furnace', 'x'], [500, 'The Sun', 'x']]);
ladder('Hot dice', 'hot_turn', n => `Roll hot dice ${n} times in a single turn`, [[2, 'Double Hot', 'm'], [3, 'Triple Threat', 'h'], [4, 'Spontaneous Combustion', 'x']]);
ladder('Hot dice', 'hot_first', one('Roll hot dice on the very first roll of a turn', 'Roll hot dice on a first roll, % times'), [[1, 'Instant Heat', 'h'], [5, 'Born Lucky', 'x']]);
ladder('Hot dice', 'hotnum', n => `Score ${n} dice with a hot number bonus`, [[10, 'Number Cruncher', 'e'], [100, 'Hot Numbers Fan', 'm'], [500, 'Heat Seeker', 'h']]);

ladder('Lucky rolls', 'six', one('Roll six of a kind', 'Roll six of a kind % times'), [[1, 'Sixes Wild', 'h', {id:'six'}], [3, 'Loaded Dice?', 'x'], [10, 'Statistical Anomaly', 'x']]);
ladder('Lucky rolls', 'triples', n => `Roll three or more of a kind ${fmt(n)} times`, [[10, "Three's Company", 'e'], [50, 'Triple Trouble', 'm'], [250, 'Triple Crown', 'm'], [1000, 'Triple Everything', 'h']]);
ladder('Lucky rolls', 'quads', one('Roll four of a kind', 'Roll four of a kind % times'), [[1, 'Four of a Kind', 'e'], [10, 'Quad Squad', 'm'], [50, 'Quadruple Threat', 'h']]);
ladder('Lucky rolls', 'fives', one('Roll five of a kind', 'Roll five of a kind % times'), [[1, 'High Five', 'm'], [5, 'Give Me Five', 'h'], [20, 'Five Star', 'x']]);
ladder('Lucky rolls', 'fullhouse', one('Roll a Full House (1 to 6)', 'Roll a Full House % times'), [[1, 'Full House', 'm'], [10, 'Straight Shooter', 'h'], [50, 'Ladder Climber', 'x']]);
ladder('Lucky rolls', 'house', one('Roll a House (five in a row)', 'Roll a House % times'), [[1, 'Straight Talk', 'e'], [10, 'House Hunter', 'm'], [50, 'Housing Market', 'h']]);
ladder('Lucky rolls', 'threepairs', one('Roll three pairs', 'Roll three pairs % times'), [[1, 'Pair of Pairs', 'e'], [10, 'Matchmaker', 'm'], [50, "Noah's Ark", 'h']]);
ladder('Lucky rolls', 'reroll', one('Earn a free reroll from doubles', 'Earn % free rerolls from doubles'), [[1, 'Second Chance', 'e'], [10, 'Do-Over', 'm'], [50, 'Doubles Dealer', 'h']]);
ladder('Lucky rolls', 'rolls', n => `Roll the dice ${fmt(n)} times (10,000 and Alea)`, [[50, 'Dice Thrower', 'e'], [500, 'Roller', 'e'], [2500, 'Wrist Workout', 'm'], [10000, 'Carpal Tunnel', 'h'], [50000, 'Hands of Stone', 'x']]);
ladder('Lucky rolls', 'ones', n => `Roll ${fmt(n)} ones`, [[100, 'Number One', 'e'], [1000, 'Ones Galore', 'm'], [10000, 'One-Track Mind', 'h']]);

ladder('Busts', 'busts', one('Bust', 'Bust % times (10,000 and Alea)'), [[1, 'Oops', 'e'], [10, 'Gravity Wins', 'e'], [50, 'Seasoned Loser', 'm'], [250, 'Professional Farkler', 'h'], [1000, 'Bust Bandit', 'x']]);
ladder('Busts', 'bust_lost', n => `Lose ${fmt(n)} points to busts in total`, [[10000, 'Pocket Lint', 'e'], [50000, 'Leaky Wallet', 'm'], [200000, 'Burning Money', 'h'], [1000000, 'Money Pit', 'x']]);
ladder('Busts', 'bust_big', n => `Lose ${fmt(n)} or more in a single bust`, [[1500, 'Ouch', 'e'], [3000, 'Painful', 'm'], [5000, 'Catastrophe', 'h'], [8000, 'Never Speak of This', 'x']]);
ladder('Busts', 'bust_over', one('Go over the target and bust', 'Go over the target and bust % times'), [[1, 'Overshot', 'e'], [10, 'Overeager', 'm'], [50, 'Overdrive', 'h']]);
ladder('Busts', 'bust_first', one('Bust on the first roll of a turn', 'Bust on a first roll, % times'), [[1, 'Dead on Arrival', 'm'], [10, 'Cursed', 'h'], [50, 'The Dice Hate You', 'x']]);

ladder('Pig', 'pig_rolls', n => `Roll the die ${fmt(n)} times in Pig`, [[100, 'Pig Roller', 'e'], [1000, 'Hog Wild', 'm'], [5000, 'Pig Farmer', 'h']]);
ladder('Pig', 'pig_banks', n => `Bank ${n} times in Pig`, [[10, 'Piggy Bank', 'e'], [50, 'Sow Saver', 'm'], [250, 'Hog Banker', 'h']]);
ladder('Pig', 'pig_best', n => `Bank ${n} or more in a single Pig turn`, [[20, 'Warm Pig', 'e'], [30, 'Hot Hog', 'm'], [45, 'Wild Boar', 'h'], [60, 'Sky High Swine', 'h'], [80, 'Flying Pig', 'x']]);
ladder('Pig', 'pig_streak', n => `Roll ${n} times in one Pig turn and bank it`, [[8, 'Brave Piglet', 'e'], [12, 'Bold Boar', 'm'], [16, 'Reckless Hog', 'h'], [20, 'Pork Chop Kamikaze', 'x']]);
ladder('Pig', 'pig_busts', one('Bust in Pig', 'Bust % times in Pig'), [[1, 'Snout Out', 'e'], [10, 'Squealer', 'e'], [50, 'Bacon Bits', 'm'], [200, 'Sizzling Rasher', 'h']]);
ladder('Pig', 'pig_lostbig', n => `Lose ${n} or more points in a single Pig bust`, [[30, 'Spilt Slop', 'm'], [50, 'Pigsty Disaster', 'h']]);

ladder('Alea', 'alea_runs', one('Start an Alea run', 'Start % Alea runs'), [[1, 'Into the Fire', 'e'], [10, 'Run It Back', 'e'], [50, 'Roguelike Regular', 'm'], [200, 'Rogue Legend', 'h']]);
ladder('Alea', 'alea_rounds', one('Win a round in Alea', 'Win % rounds in Alea'), [[1, 'First Blood', 'e', {id:'round'}], [10, 'Round Robin', 'e'], [25, 'Gauntlet Runner', 'm'], [50, 'Round Trip', 'm'], [100, 'Century of Rounds', 'h'], [250, 'Round Table', 'x']]);
ladder('Alea', 'alea_boss', one('Beat a boss in Alea', 'Beat % bosses in Alea'), [[1, 'Boss Slayer', 'm', {id:'boss'}], [5, 'Boss Hunter', 'm'], [15, 'Boss Collector', 'h'], [40, 'Boss Farmer', 'x']]);
ladder('Alea', 'alea_clear', one('Clear a full Alea', 'Clear a full Alea % times'), [[1, 'House Down', 'h', {id:'clear', skin:'jade'}], [3, 'Hat Trick of Houses', 'h'], [10, 'Demolition Crew', 'x', {skin:'gold'}], [25, 'The House Always Loses', 'x']]);
ladder('Alea', 'alea_hardclear', n => `Clear Alea on Heat 3 or higher ${n} ${n === 1 ? 'time' : 'times'}`, [[1, 'Turning Up the Heat', 'h'], [3, 'Heat Walker', 'x'], [10, 'Master of the House', 'x', {skin:'onyx'}]]);
ladder('Alea', 'alea_best', n => `Win ${n} rounds in a single run`, [[3, 'Warming Up', 'e'], [5, 'Deep Run', 'm'], [7, 'Almost Home', 'h']]);
ladder('Alea', 'alea_gold', n => `Earn ${fmt(n)} gold in Alea`, [[50, 'Pocket Change', 'e'], [250, 'Piggy Bank Raid', 'm'], [1000, 'Gold Digger', 'h'], [5000, 'Dragon Hoard', 'x']]);
ladder('Alea', 'alea_buy', n => `Buy ${n} items in the Alea shop`, [[5, 'Window Shopper', 'e'], [25, 'Shopaholic', 'm'], [100, 'Retail Therapy', 'h']]);
ladder('Collection', 'chests', one('Open a chest', 'Open % chests'), [[1, 'Unboxing', 'e'], [10, 'Treasure Hunter', 'e'], [50, 'Chest Fiend', 'm'], [200, 'Locksmith', 'h']]);
ladder('Collection', 'chest_epic', one('Pull an epic or legendary skin', 'Pull % epic or legendary skins'), [[1, 'Shiny!', 'm'], [10, 'Lucky Streak', 'h']]);
ladder('Collection', 'chest_leg', one('Pull a legendary skin', 'Pull % legendary skins'), [[1, 'Legend Has It', 'h'], [5, 'Living Legend', 'x']]);
ladder('Collection', 'chest_dupe', one('Sell a duplicate skin', 'Sell % duplicate skins'), [[1, 'Déjà Vu', 'e'], [25, 'Resale Value', 'm']]);
ladder('Collection', 'skin_col', n => `Collect ${n} different dice skins`, [[5, 'Starter Set', 'e'], [15, 'Dice Collector', 'm'], [30, 'Dice Hoarder', 'h'], [43, 'Complete Set', 'x']]);
ladder('Collection', 'skinequip', one('Equip a collected dice skin', 'Equip skins % times'), [[1, 'Fresh Look', 'e']]);
ladder('Alea', 'alea_heat', n => `Clear Alea on Heat ${n}`, [[1, 'Feeling the Heat', 'h'], [3, 'Scorched', 'x'], [5, 'Inferno', 'x']]);
ladder('Alea', 'alea_boss_kinds', n => `Beat ${n} different bosses`, [[2, 'Boss Sampler', 'm'], [5, 'Boss Rush', 'h'], [9, 'Know Your Enemy', 'x']]);
ladder('Alea', 'alea_events', n => `Meet ${n} random events between rounds`, [[1, 'A Stranger Appears', 'e'], [15, 'Wanderer', 'm'], [60, 'Seen It All', 'h']]);
ladder('Alea', 'alea_sold', n => `Sell ${n} pieces of gear`, [[1, 'Garage Sale', 'e'], [20, 'Liquidator', 'm']]);
ladder('Alea', 'alea_shopreroll', n => `Reroll the shop ${n} times`, [[1, 'Not Quite', 'e'], [25, 'Window Shopper Pro', 'm'], [100, 'Choosy', 'h']]);
ladder('Alea', 'alea_interest', n => `Earn ${n} gold from interest`, [[10, 'Compound Interest', 'e'], [100, 'Money Works for You', 'm'], [500, 'Trust Fund', 'h']]);
ladder('Alea', 'alea_full', one('Clear Alea with every gear slot filled', 'Clear Alea with every slot filled % times'), [[1, 'Fully Loaded', 'h'], [5, 'Hoarder', 'x']]);
ladder('Alea', 'alea_bare', one('Clear Alea without buying any gear', 'Clear Alea with no gear % times'), [[1, 'Naked Run', 'x']]);
ladder('Alea', 'alea_fast', one('Win an Alea round in 5 turns or fewer', 'Win % Alea rounds in 5 turns or fewer'), [[1, 'Speedy Gonzales', 'e'], [10, 'Quick Draw', 'm'], [40, 'Blink and Miss It', 'h']]);

ladder('Dedication', 'minutes', n => `Play for ${mins(n)}`, [[10, 'Just Getting Started', 'e'], [60, 'An Hour Well Spent', 'e'], [180, 'Lost Track of Time', 'm'], [600, 'Ten Hour Club', 'h'], [1500, 'A Full Day of Dice', 'x'], [6000, 'Dice Hermit', 'x']]);
ladder('Dedication', 'days', n => `Play on ${n} different days`, [[2, 'Welcome Back', 'e'], [7, 'Creature of Habit', 'm'], [14, 'Fortnight', 'm'], [30, 'A Month of Dice', 'h'], [60, 'Two Months Strong', 'h'], [100, 'Triple Digits', 'x'], [365, 'Annual Pass', 'x']]);
ladder('Dedication', 'daystreak', n => `Play ${n} days in a row`, [[3, 'Three-Peat', 'e'], [7, 'Week Warrior', 'm'], [14, 'Two-Week Streak', 'h'], [30, 'Monthly Devotion', 'x'], [100, 'Obsessed', 'x']]);

ladder('Tasks and coins', 'tasks_daily', n => `Complete ${n} daily ${n === 1 ? 'task' : 'tasks'}`, [[1, 'Daily Grind', 'e'], [10, 'Ten Chores', 'e'], [50, 'Reliable', 'm'], [100, 'Clockwork', 'h'], [365, 'Employee of the Year', 'x']]);
ladder('Tasks and coins', 'tasks_weekly', n => `Complete ${n} weekly ${n === 1 ? 'task' : 'tasks'}`, [[1, 'Weekly Warrior', 'e'], [5, 'Five Weeks Running', 'm'], [20, 'Veteran', 'h'], [50, 'Lifer', 'x']]);
ladder('Tasks and coins', 'perfect_days', one('Finish all three daily tasks in one day', 'Finish all three daily tasks on % days'), [[1, 'Clean Sweep', 'e'], [7, 'Perfect Week', 'm'], [30, 'Perfect Month', 'h'], [100, 'Perfectionist', 'x']]);
ladder('Tasks and coins', 'perfect_weeks', one('Finish all three weekly tasks in one week', 'Finish all three weekly tasks in % weeks'), [[1, 'Weekly Sweep', 'm'], [4, 'Four-Week Flawless', 'h'], [12, 'Quarter Master', 'x']]);
ladder('Tasks and coins', 'coins_earned', n => `Earn ${fmt(n)} coins in total`, [[100, 'First Coins', 'e'], [500, 'Pocket Full', 'e'], [2500, 'Coin Collector', 'm'], [10000, 'Rolling in It', 'h'], [50000, 'Scrooge', 'h'], [250000, "Dragon's Treasury", 'x']]);
ladder('Tasks and coins', 'swaps', one('Swap a daily task', 'Swap daily tasks % times'), [[1, 'Not Feeling It', 'e'], [20, 'Picky Eater', 'm']]);

// counter -> achievement ids (sorted by target), so an event only checks the achievements it could have changed
const BYKEY = {};
Object.keys(ACH).forEach(id => (BYKEY[ACH[id].k] = BYKEY[ACH[id].k] || []).push(id));

function addCoins(n){ L.coins += n; bump('coins_earned', n); updateCoinUI(); lifeSave(); }
function updateCoinUI(){ $$('.coin-n').forEach(e => { e.textContent = fmt(L.coins); }); if(typeof renderSide === 'function') renderSide(); }
function achieve(id){
  if(ach[id]) return; ach[id] = 1; saveJSON('fdh-ach', ach);
  const a = ACH[id], c = TIER[a.tier].c; addCoins(c);
  toast(`Achievement: ${a.n} · +${c} coins${a.skin ? ` · ${SKIN_NAME[a.skin]} dice unlocked` : ''}`);
  sfx('achieve'); try{ stagePulse(PULSE.violet, .6); }catch(e){} vfx('gem', FR.x + FR.w/2, FR.y + 64, {scale:3, add:true}); sparks(FR.x + FR.w/2, FR.y + 64, 14, 'p_spark', GOLD, {speed:240});
  try{ gainXP(XP_ACH[a.tier]); }catch(e){}
  refreshSkins(); if(!$('#screen-tasks').hidden) renderAch();
}
function flushAch(){                                                // unlock everything whose counter reached its target
  let guard = 0;
  while(dirty.size && guard++ < 6){ const keys = [...dirty]; dirty.clear(); keys.forEach(k => (BYKEY[k] || []).forEach(id => { if(!ach[id] && (L[k] || 0) >= ACH[id].t) achieve(id); })); }
}
function refreshSkins(){ try{ syncStarters(); refreshAvatars(); }catch(e){} $$('[data-skin]').forEach(b => { const open = Object.keys(ACH).some(k => ach[k] && ACH[k].skin === b.dataset.skin); b.disabled = !open; }); syncSegs(); }

/* ---- the event hub ---- */
const GAME_EV = new Set(['roll', 'keep', 'bank', 'bust', 'hot', 'game', 'pigroll', 'pigbank', 'pigbust', 'time']);   // only counted while a real game (one human vs bots, or Alea) is running
function track(name, d){
  d = d || {};
  if(RUN && RUN.sandbox) return;                                  // sandbox games never count for anything
  if(GAME_EV.has(name) && !(G && (RUN || countsForStats()))) return;
  ensureTasks(); touchDay();
  d.mode = d.mode || (RUN ? 'alea' : (G && G.mode) || 'tenk');
  switch(name){
    case 'roll': {
      bump('rolls'); best('turn_rolls', d.rollNo || 0);
      const c = countsOf(d.dice); bump('ones', c[1]);
      if(d.ev.instantWin){ bump('six'); break; }
      const faces = c.slice(1), trip = faces.filter(x => x >= 3).length;
      d.triple = trip; if(trip) bump('triples', trip);
      if(faces.includes(4)) bump('quads'); if(faces.includes(5)) bump('fives');
      const lab = d.ev.labels.join('|');
      if(lab.includes('Full House')) bump('fullhouse'); else if(lab.includes('House')) bump('house');
      if(lab.includes('three pairs')) bump('threepairs');
      if(d.free){ bump('reroll'); taskEvent('reroll', d); }
      break; }
    case 'keep': bump('keeps'); best('peak', d.total || 0); if(d.bonus) bump('hotnum', d.bonus / 100); break;
    case 'hot': bump('hot'); best('hot_turn', d.hots || 1); if(d.first) bump('hot_first'); break;
    case 'bank': bump('banks'); bump('bank_total', d.amount); best('bank_best', d.amount); if(G) G.hturns = (G.hturns || 0) + 1; break;
    case 'bust': bump('busts'); bump('bust_lost', d.lost || 0); best('bust_big', d.lost || 0); if(d.over) bump('bust_over'); if(d.first) bump('bust_first');
      if(G){ G.hturns = (G.hturns || 0) + 1; G.hbusts = (G.hbusts || 0) + 1; } break;
    case 'pigroll': bump('pig_rolls'); break;
    case 'pigbank': bump('pig_banks'); best('pig_best', d.amount); best('pig_streak', d.rolls || 0); break;
    case 'pigbust': bump('pig_busts'); best('pig_lostbig', d.lost || 0); break;
    case 'game':
      bump('games'); bump('games_' + d.mode);
      if(d.won){
        bump('wins'); bump('wins_' + d.mode); bump('wins_' + d.level);
        if(d.mode === 'tenk'){
          if(d.shutout) bump('win_shutout'); if(d.close) bump('win_close');
          if(!d.six){ if(d.turns <= 8) bump('win_t8'); if(d.turns <= 6) bump('win_t6'); if(d.busts === 0) bump('win_clean'); }
        }
      }
      best('streak_best', stats.bestStreak); d.streak = stats.streak; break;
    case 'run': bump('alea_runs'); break;
    case 'round': bump('alea_rounds'); if(d.boss){ bump('alea_boss'); L.bosskinds = L.bosskinds || {}; L.bosskinds[d.bossId] = 1; best('alea_boss_kinds', Object.keys(L.bosskinds).length); } if(d.fast) bump('alea_fast'); best('alea_best', d.roundNo || 0); break;
    case 'clear': bump('alea_clear'); if(d.heat) best('alea_heat', d.heat); if(d.heat >= 3) bump('alea_hardclear'); if(d.full) bump('alea_full'); if(d.bare) bump('alea_bare'); break;
    case 'chest': bump('chests'); if(d.r === 'e' || d.r === 'l') bump('chest_epic'); if(d.r === 'l') bump('chest_leg'); if(d.dupe) bump('chest_dupe'); else best('skin_col', d.owned); break;
    case 'skinequip': bump('skinequip'); break;
    case 'interest': bump('alea_interest', d.n); break;
    case 'event': bump('alea_events'); break;
    case 'sell': bump('alea_sold'); break;
    case 'shopreroll': bump('alea_shopreroll'); break;
    case 'gold': bump('alea_gold', d.n); break;
    case 'buy': bump('alea_buy'); break;
    case 'time': bump('minutes', d.n || .25); break;
    case 'name': if(!L.name) bump('name'); break;
    default: bump(name);                                            // tutorial, pfp, rules, setting, logo, swaps ...
  }
  flushAch(); taskEvent(name, d); lifeSave();
  try{ xpEvent(name, d); }catch(e){}
  try{ deskEvent(name, d); }catch(e){}
}
// Counts the day you played, and how many days in a row.
function touchDay(){
  const today = dkey(); if(L.lastDay === today) return;
  const y = new Date(); y.setDate(y.getDate() - 1);
  L.dayStreak = L.lastDay === dkey(y) ? (L.dayStreak || 0) + 1 : 1; L.lastDay = today;
  bump('days'); best('daystreak', L.dayStreak); flushAch(); lifeSave();
}
// Time played: every 15 seconds while a game is open and in front of you.
setInterval(() => { if(G && !G.paused && !document.hidden && !$('#screen-game').hidden) track('time', {n:.25}); ensureTasks(); if(!$('#screen-tasks').hidden) renderTasks(); }, 15000);
