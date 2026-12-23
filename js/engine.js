/* The poker engine. The rules, the shuffle, the betting, the side pots and the way the
   opponents think come from the original Pokertown code. Since then the opponents have learned to
   call and re-raise all-ins (aiFaceAllIn) and to bluff a little more.
   Everything you see is drawn by the other files, which this one calls through render(). */
import { $, fmt, log, showBanner, hideBanner, render, UI, flyChips } from './main.js';
import { CAST } from './cast.js';
import { stationName } from './route.js';

const NEXT_HAND_DELAY = 3500;      // ms to admire the result before the next hand is dealt
export const cardText = c => RANKS[c.r] + SUITS[c.s];

const START_CHIPS = 10000;
// Blinds go up every HANDS_PER_LEVEL hands. After the last level they keep doubling.
const HANDS_PER_LEVEL = 20;
const BLIND_LEVELS = [[50,100],[100,200],[150,300],[200,400],[300,600],[400,800],[500,1000],
  [750,1500],[1000,2000],[1500,3000],[2000,4000],[3000,6000],[4000,8000],[5000,10000]];
function blindsForLevel(lvl){
  if (lvl < BLIND_LEVELS.length) return BLIND_LEVELS[lvl];
  const [s, b] = BLIND_LEVELS[BLIND_LEVELS.length - 1], k = 2 ** (lvl - BLIND_LEVELS.length + 1);
  return [s * k, b * k];
}
let SMALL_BLIND = BLIND_LEVELS[0][0];
let BIG_BLIND = BLIND_LEVELS[0][1];
const NUM_SEATS = 7;            // seat 0 = you, seats 1-6 = AI
const AI_THINK_MIN = 3000;      // AI players think for 3-5 seconds before acting
const AI_THINK_MAX = 5000;

const SUITS = ['♠','♥','♦','♣'];
const RANKS = {2:'2',3:'3',4:'4',5:'5',6:'6',7:'7',8:'8',9:'9',10:'10',11:'J',12:'Q',13:'K',14:'A'};
const HAND_NAMES = ['High Card','Pair','Two Pair','Three of a Kind','Straight','Flush','Full House','Four of a Kind','Straight Flush'];
const BOT_NAMES = Object.keys(CAST);      // the passengers, see cast.js

/* ---------------------------------------------------------------------
   RANDOMNESS: cryptographically secure, unbiased Fisher-Yates shuffle
   --------------------------------------------------------------------- */
function secureRandomInt(max){            // uniform integer in [0, max)
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / max) * max;   // rejection sampling removes modulo bias
  let x;
  do { crypto.getRandomValues(buf); x = buf[0]; } while (x >= limit);
  return x % max;
}
function newDeck(){
  const d = [];
  for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) d.push({r, s});
  return d;
}
function shuffle(deck){                   // Fisher-Yates (Durstenfeld)
  for (let i = deck.length - 1; i > 0; i--){
    const j = secureRandomInt(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
function freshShuffledDeck(){
  // A brand-new 52-card deck every hand, shuffled 7 times (like 7 riffles; one secure pass is already perfectly random)
  const d = newDeck();
  for (let k = 0; k < 7; k++) shuffle(d);
  return d;
}

/* ---------------------------------------------------------------------
   HAND EVALUATION
   --------------------------------------------------------------------- */
function eval5(c){
  const rs = c.map(x => x.r).sort((a, b) => b - a);
  const flush = c[0].s === c[1].s && c[1].s === c[2].s && c[2].s === c[3].s && c[3].s === c[4].s;
  const cnt = {};
  for (const r of rs) cnt[r] = (cnt[r] || 0) + 1;
  const groups = Object.keys(cnt).map(r => [cnt[r], +r]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  let straightHigh = 0;
  if (groups.length === 5){
    if (rs[0] - rs[4] === 4) straightHigh = rs[0];
    else if (rs[0] === 14 && rs[1] === 5) straightHigh = 5;   // wheel A-2-3-4-5
  }
  let cat, tb;
  if (straightHigh && flush){ cat = 8; tb = [straightHigh]; }
  else if (groups[0][0] === 4){ cat = 7; tb = [groups[0][1], groups[1][1]]; }
  else if (groups[0][0] === 3 && groups[1][0] === 2){ cat = 6; tb = [groups[0][1], groups[1][1]]; }
  else if (flush){ cat = 5; tb = rs; }
  else if (straightHigh){ cat = 4; tb = [straightHigh]; }
  else if (groups[0][0] === 3){ cat = 3; tb = groups.map(g => g[1]); }
  else if (groups[0][0] === 2 && groups[1][0] === 2){ cat = 2; tb = groups.map(g => g[1]); }
  else if (groups[0][0] === 2){ cat = 1; tb = groups.map(g => g[1]); }
  else { cat = 0; tb = rs; }
  let score = cat;
  for (let i = 0; i < 5; i++) score = score * 16 + (tb[i] || 0);
  return score;
}
const COMBOS = {};
function combos(n){
  if (COMBOS[n]) return COMBOS[n];
  const out = [];
  for (let a = 0; a < n; a++) for (let b = a+1; b < n; b++) for (let c = b+1; c < n; c++)
    for (let d = c+1; d < n; d++) for (let e = d+1; e < n; e++) out.push([a,b,c,d,e]);
  return COMBOS[n] = out;
}
function bestHand(cards){                // best 5 of 5-7 cards -> {score, cards}
  let best = -1, bestCards = null;
  for (const idx of combos(cards.length)){
    const five = idx.map(i => cards[i]);
    const s = eval5(five);
    if (s > best){ best = s; bestCards = five; }
  }
  return {score: best, cards: bestCards};
}
function handCategory(score){ return Math.floor(score / 1048576); }   // 16^5
function handName(score){
  const cat = handCategory(score);
  if (cat === 8 && Math.floor(score / 65536) % 16 === 14) return 'Royal Flush';
  return HAND_NAMES[cat];
}

/* Monte-Carlo equity estimate used by the AI */
function estimateEquity(hole, board, nOpp, iters){
  const used = new Set([...hole, ...board].map(c => c.r * 4 + c.s));
  const rest = newDeck().filter(c => !used.has(c.r * 4 + c.s));
  let total = 0;
  for (let it = 0; it < iters; it++){
    const need = nOpp * 2 + (5 - board.length);
    for (let i = 0; i < need; i++){                 // partial shuffle (speed matters here, not crypto)
      const j = i + Math.floor(Math.random() * (rest.length - i));
      const t = rest[i]; rest[i] = rest[j]; rest[j] = t;
    }
    let k = 0;
    const fullBoard = board.slice();
    while (fullBoard.length < 5) fullBoard.push(rest[k++]);
    const mine = bestHand([...hole, ...fullBoard]).score;
    let best = 0, ties = 0, lost = false;
    for (let o = 0; o < nOpp; o++){
      const s = bestHand([rest[k++], rest[k++], ...fullBoard]).score;
      if (s > mine){ lost = true; break; }
      if (s === mine) ties++;
    }
    if (!lost) total += 1 / (ties + 1);
  }
  return total / iters;
}

/* ---------------------------------------------------------------------
   GAME STATE
   --------------------------------------------------------------------- */
const usedNames = new Set();
function pickBotName(){
  const free = BOT_NAMES.filter(n => !usedNames.has(n));
  const name = free.length ? free[secureRandomInt(free.length)] : 'Passenger ' + (100 + secureRandomInt(900));
  usedNames.add(name);
  return name;
}
function makeBot(){
  return {
    name: pickBotName(), isHuman: false, chips: START_CHIPS,
    // personality
    tight: 0.8 + Math.random() * 0.45,     // >1 plays fewer hands
    aggr: 0.25 + Math.random() * 0.6,      // chance to raise instead of call
    bluff: 0.10 + Math.random() * 0.16,   // how often this bot bluffs
  };
}

const G = {
  players: [],
  dealer: -1,
  deck: [],
  board: [],
  currentBet: 0,
  minRaise: BIG_BLIND,
  handNo: 0,
  rebuys: 0,
  street: 0,
  turn: -1,
  showdown: false,
  revealAll: false,
  sbSeat: -1, bbSeat: -1,
  displayPot: null,
};

function initPlayers(){
  G.players = [{name: 'YOU', isHuman: true, chips: START_CHIPS}];
  for (let i = 1; i < NUM_SEATS; i++) G.players.push(makeBot());
  G.players.forEach(resetPlayerForHand);
}
function resetPlayerForHand(p){
  p.shoves = (p.shoves || 0) * 0.85;            // the table slowly forgets who has been pushing all in
  p.hand = []; p.bet = 0; p.total = 0; p.folded = false; p.allIn = false;
  p.acted = false; p.lastAction = ''; p.bluffing = false; p.winner = false; p.bestCards = null; p.handLabel = '';
  p.inHand = p.chips > 0;
}

const live = () => G.players.filter(p => p.inHand && !p.folded);           // still contesting the pot
const canAct = () => live().filter(p => !p.allIn);                           // can still bet
const potTotal = () => G.players.reduce((s, p) => s + p.total, 0);
const human = () => G.players[0];
function nextSeat(from, pred){
  for (let k = 1; k <= NUM_SEATS; k++){
    const i = (from + k) % NUM_SEATS;
    if (pred(G.players[i])) return i;
  }
  return -1;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------------------------------------------------------------------
   BETTING ACTIONS
   --------------------------------------------------------------------- */
function putChips(p, amt){
  amt = Math.min(amt, p.chips);
  p.chips -= amt; p.bet += amt; p.total += amt;
  if (p.chips === 0) p.allIn = true;
  return amt;
}
function doAction(p, action, raiseTo){
  const toCall = G.currentBet - p.bet;
  p.acted = true;
  if (action === 'allin'){
    raiseTo = p.bet + p.chips;
    if (raiseTo <= G.currentBet) action = 'call';
    else action = 'raise';
  }
  if (action === 'fold'){
    p.folded = true; p.lastAction = 'FOLD';
    log(`<b>${p.name}</b> folds`);
  } else if (action === 'check'){
    p.lastAction = 'CHECK';
    log(`<b>${p.name}</b> checks`);
  } else if (action === 'call'){
    const amt = putChips(p, toCall);
    p.lastAction = p.allIn ? 'ALL IN' : 'CALL';
    log(`<b>${p.name}</b> ${p.allIn ? 'calls all in for' : 'calls'} ${fmt(amt)}`);
  } else if (action === 'raise'){
    raiseTo = Math.min(Math.max(raiseTo, G.currentBet + G.minRaise), p.bet + p.chips);
    const wasBet = G.currentBet === 0;
    const raiseSize = raiseTo - G.currentBet;
    putChips(p, raiseTo - p.bet);
    if (raiseSize >= G.minRaise) G.minRaise = raiseSize;
    G.currentBet = Math.max(G.currentBet, p.bet);
    // a raise re-opens the action for everyone else
    G.players.forEach(o => { if (o !== p && o.inHand && !o.folded && !o.allIn) o.acted = false; });
    p.lastAction = p.allIn ? 'ALL IN' : (wasBet ? 'BET ' : 'RAISE ') + fmt(p.bet);
    if (p.allIn){ p.lastAction = 'ALL IN'; p.shoves = (p.shoves || 0) + 1; }
    log(`<b>${p.name}</b> ${p.allIn ? 'goes ALL IN' : wasBet ? 'bets' : 'raises to'} ${fmt(p.bet)}`);
  }
  render();
}

/* ---------------------------------------------------------------------
   AI BRAIN
   --------------------------------------------------------------------- */
function roundTo10(x){ return Math.max(10, Math.round(x / 10) * 10); }
/* Facing an all-in, or a bet worth nearly half the stack. The question is no longer "can I beat the whole
   table?" but "am I ahead of the player who pushed, and is the price right?" */
const NERVE = 0.030;         // raise this to be called more often, lower it for more folds
function aiFaceAllIn(p, toCall, pot){
  const cost = Math.min(toCall, p.chips), pusher = G.players.reduce((a, o) => o !== p && o.inHand && !o.folded && (!a || o.bet > a.bet) ? o : a, null);
  const committed = live().filter(o => o !== p && (o.allIn || o.bet >= G.currentBet)).length;     // only the players really in for it
  const eq = estimateEquity(p.hand, G.board, Math.max(1, Math.min(4, committed)), 320), price = cost / (pot + cost);
  const behind = Math.max(0, live().length - 1 - committed);                                       // players who could still wake up with a hand
  // people get suspicious of somebody who pushes all the time
  const suspicion = Math.min(0.06, 0.02 * Math.max(0, (pusher && pusher.shoves || 0) - 1));
  const feel = eq - price * (committed > 1 ? 0.92 : 1) + NERVE - 0.05 * (G.board.length ? 1.5 : 1) + suspicion - (p.tight - 1) * 0.10 - 0.021 * behind + (Math.random() - 0.5) * 0.10;
  const canCover = p.chips > toCall, r = Math.random();
  if (feel > 0.02 && r < 0.42 + feel * 3.6) return canCover && Math.random() < 0.65 ? ['allin'] : ['call'];
  if (Math.random() < p.bluff * 0.36 / (Math.max(1, committed) + 0.3 * behind)){ p.bluffing = true; return ['allin']; }    // no hand, all heart
  return ['fold'];
}
function aiDecide(p){
  const toCall = G.currentBet - p.bet;
  const pot = potTotal();
  if (toCall > 0 && toCall >= p.chips * 0.45) return aiFaceAllIn(p, toCall, pot);
  const opps = live().length - 1;
  const simOpps = Math.max(1, Math.min(opps, 4));
  const eq = estimateEquity(p.hand, G.board, simOpps, G.board.length ? 260 : 220);
  const fair = 1 / (simOpps + 1);
  const noise = 1 + (Math.random() * 0.3 - 0.15);
  const strength = (eq / fair) * noise / p.tight;      // >1 = better than an average hand here
  const potOdds = toCall > 0 ? toCall / (pot + toCall) : 0;
  const stackAfterCall = p.chips - toCall;
  const r = Math.random();

  const raiseAmount = mult => {
    const size = Math.max(G.minRaise, roundTo10((pot + toCall) * mult));
    return G.currentBet + size;
  };
  const decideRaise = target => {
    if (target - p.bet >= p.chips * 0.65) return ['allin'];       // if it's most of the stack, just shove
    return ['raise', target];
  };

  // Monster hands: sometimes slow-play, usually build the pot; very strong late = shove
  if (eq > 0.82 && G.board.length >= 3 && r < 0.35 + p.aggr * 0.4) return ['allin'];

  // Bluffing: more likely with fewer opponents (more fold equity) and with a draw (semi-bluff)
  const draw = G.board.length >= 3 && G.board.length < 5 && hasDraw(p.hand, G.board);
  const bluffChance = p.bluff * (opps <= 1 ? 2.2 : opps === 2 ? 1.5 : opps >= 4 ? 0.6 : 1) * (draw ? 2.5 : 1);

  if (toCall === 0){
    if (strength > 1.55 && r < 0.45 + p.aggr * 0.5) return decideRaise(raiseAmount(0.45 + Math.random() * 0.55));
    if (r < bluffChance || (p.bluffing && r < 0.4)){          // start a bluff, or keep telling the story
      p.bluffing = true;
      if (Math.random() < 0.05) return ['allin'];             // now and then, the big one
      return decideRaise(raiseAmount(0.5 + Math.random() * 0.5));
    }
    return ['check'];
  }

  // Facing a bet
  if (toCall >= p.chips){                                       // call would be all-in
    return (eq > potOdds * 1.05 * p.tight && strength > 1.05) || eq > 0.6 ? ['call'] : ['fold'];
  }
  if (strength > 2.1 && r < p.aggr + 0.15 && stackAfterCall > 0) return decideRaise(raiseAmount(0.6 + Math.random() * 0.6));
  const cheap = toCall <= BIG_BLIND * 2.5 && G.board.length === 0;
  if (eq >= potOdds * p.tight || (cheap && strength > 0.95)) return ['call'];
  if (draw && toCall < pot * 0.6 && r < 0.55) return r < bluffChance ? decideRaise(raiseAmount(0.9)) : ['call'];   // chase / semi-bluff a draw
  if (toCall < pot * 0.5 && r < bluffChance * 0.5){ p.bluffing = true; return decideRaise(raiseAmount(0.8 + Math.random() * 0.6)); }  // bluff-raise
  if (toCall < pot * 0.35 && r < bluffChance) return ['call'];                                                     // float
  if (p.bluffing && G.board.length < 5 && toCall < p.chips * 0.25 && r < 0.35) return ['call'];                     // stay on the story
  return ['fold'];
}

function hasDraw(hole, board){             // flush draw or open-ended straight draw
  const cards = [...hole, ...board];
  const suitCnt = [0,0,0,0]; cards.forEach(c => suitCnt[c.s]++);
  if (Math.max(...suitCnt) === 4) return true;
  const rs = new Set(cards.map(c => c.r)); if (rs.has(14)) rs.add(1);
  for (let lo = 1; lo <= 10; lo++){
    let n = 0; for (let k = 0; k < 5; k++) if (rs.has(lo + k)) n++;
    if (n === 4 && rs.has(lo) !== rs.has(lo + 4)) return true;
  }
  return false;
}

/* ---------------------------------------------------------------------
   HUMAN INPUT
   --------------------------------------------------------------------- */
let humanResolve = null;
function awaitHuman(){
  return new Promise(res => { humanResolve = res; setupControls(); });
}
function humanAct(action, raiseTo){
  if (!humanResolve) return;
  const res = humanResolve; humanResolve = null;
  $('controls').classList.add('off');
  res([action, raiseTo]);
}
function setupControls(){
  const p = human();
  const toCall = G.currentBet - p.bet;
  const ctl = $('controls');
  ctl.classList.remove('off');
  $('btnNext').style.display = 'none';
  ['btnFold','btnCheck','btnAllIn'].forEach(id => $(id).style.display = '');
  document.querySelector('.raise').style.display = '';
  $('btnCheck').textContent = toCall > 0 ? (toCall >= p.chips ? `Call ${fmt(p.chips)} (All In)` : `Call ${fmt(toCall)}`) : 'Check';
  $('btnFold').disabled = toCall === 0 ? false : false;
  const maxTo = p.bet + p.chips;
  const minTo = Math.min(G.currentBet + G.minRaise, maxTo);
  const canRaise = maxTo > G.currentBet && toCall < p.chips;
  const sl = $('raiseSlider'), inp = $('raiseInput');
  sl.min = minTo; sl.max = maxTo; sl.value = minTo; inp.min = minTo; inp.max = maxTo; inp.value = minTo;
  $('btnRaise').textContent = G.currentBet === 0 ? 'Bet' : 'Raise to';
  [$('btnRaise'), sl, inp, $('btnHalf'), $('btnPot')].forEach(el => el.disabled = !canRaise);
}
function clampRaise(v){
  const p = human();
  const maxTo = p.bet + p.chips, minTo = Math.min(G.currentBet + G.minRaise, maxTo);
  v = Math.round(+v || 0);
  return Math.max(minTo, Math.min(maxTo, v));
}
function setRaise(v){ v = clampRaise(v); $('raiseSlider').value = v; $('raiseInput').value = v; }

/* ---------------------------------------------------------------------
   HAND FLOW
   --------------------------------------------------------------------- */
async function bettingRound(){
  if (G.street > 0){
    G.players.forEach(p => { p.bet = 0; if (!p.allIn && !p.folded) p.lastAction = ''; });
    G.currentBet = 0; G.minRaise = BIG_BLIND;
  }
  G.players.forEach(p => { p.acted = false; });
  const done = () => canAct().every(p => p.acted && p.bet === G.currentBet) || live().length <= 1;
  // nobody (or only one player who's already matched) can bet: skip
  if (canAct().length <= 1 && canAct().every(p => p.bet >= G.currentBet)) return;

  let idx = G.street === 0 ? G.bbSeat : G.dealer;
  while (!done()){
    idx = nextSeat(idx, p => p.inHand && !p.folded && !p.allIn);
    if (idx < 0) break;
    const p = G.players[idx];
    if (p.acted && p.bet === G.currentBet) continue;
    G.turn = idx; render();
    let decision;
    if (p.isHuman){
      UI.turnTimer(idx, 0);
      const prevLabel = p.lastAction; p.lastAction = 'YOUR TURN'; render();
      $('controls').classList.add('myturn');
      decision = await awaitHuman();
      $('controls').classList.remove('myturn');
      p.lastAction = prevLabel;
    } else {
      const prevLabel = p.lastAction;
      const think = AI_THINK_MIN + Math.random() * (AI_THINK_MAX - AI_THINK_MIN);
      UI.turnTimer(idx, think);
      p.lastAction = 'THINKING…'; render();
      await sleep(think);
      p.lastAction = prevLabel;
      decision = aiDecide(p);
      if (decision[0] === 'check' && G.currentBet > p.bet) decision = ['fold'];
    }
    doAction(p, decision[0], decision[1]);
  }
  G.turn = -1;
  // collect bets into the pot visually
  await sleep(350);
}

function dealBoard(n){
  G.deck.pop();                                  // burn card
  for (let i = 0; i < n; i++) G.board.push(G.deck.pop());
}

async function playHand(){
  G.handNo++;
  const level = Math.floor((G.handNo - 1) / HANDS_PER_LEVEL);
  [SMALL_BLIND, BIG_BLIND] = blindsForLevel(level);
  if (level > 0 && (G.handNo - 1) % HANDS_PER_LEVEL === 0){
    log(`<span class="w">Now arriving: ${stationName(level)}. Blinds go up to ${fmt(SMALL_BLIND)} / ${fmt(BIG_BLIND)}.</span>`);
    showBanner(`<div>Now arriving: ${stationName(level)}</div><div>Blinds are now <span class="wn">${fmt(SMALL_BLIND)} / ${fmt(BIG_BLIND)}</span></div>`);
    UI.arrive(level);
    render(); await sleep(2200);
  }
  G.board = []; G.showdown = false; G.revealAll = false; G.street = 0;
  G.players.forEach(resetPlayerForHand);
  hideBanner();
  // rotate dealer button to the next player with chips
  G.dealer = nextSeat(G.dealer, p => p.inHand);
  const active = G.players.filter(p => p.inHand).length;
  if (active === 2){ G.sbSeat = G.dealer; }                            // heads-up: dealer posts small blind
  else G.sbSeat = nextSeat(G.dealer, p => p.inHand);
  G.bbSeat = nextSeat(G.sbSeat, p => p.inHand);

  G.deck = freshShuffledDeck();
  log(`<span class="w">Hand ${G.handNo}. Fresh deck, shuffled.</span>`);

  const sb = G.players[G.sbSeat], bb = G.players[G.bbSeat];
  putChips(sb, SMALL_BLIND); sb.lastAction = 'SB ' + fmt(sb.bet);
  putChips(bb, BIG_BLIND); bb.lastAction = 'BB ' + fmt(bb.bet);
  G.currentBet = BIG_BLIND; G.minRaise = BIG_BLIND;
  log(`<b>${sb.name}</b> posts SB ${SMALL_BLIND}, <b>${bb.name}</b> posts BB ${BIG_BLIND}`);

  // deal two cards each, one at a time, starting left of the dealer
  for (let round = 0; round < 2; round++){
    let i = G.dealer;
    for (let k = 0; k < NUM_SEATS; k++){
      i = (i + 1) % NUM_SEATS;
      if (G.players[i].inHand){ G.players[i].hand.push(G.deck.pop()); render(); await sleep(170); }
    }
  }
  render();
  await sleep(400);

  const streets = [[0, 'PRE-FLOP'], [3, 'FLOP'], [1, 'TURN'], [1, 'RIVER']];
  for (let s = 0; s < 4; s++){
    G.street = s;
    if (s > 0){
      dealBoard(streets[s][0]);
      log(`${streets[s][1]}: ${G.board.map(cardText).join(' ')}`);
      render();
      await sleep(G.revealAll ? 1500 : 900);
    }
    await bettingRound();
    if (live().length === 1) break;
    if (canAct().length <= 1 && !G.revealAll){        // everyone's all in: flip the cards and run it out
      G.revealAll = true; render();
    }
  }
  await finishHand();
}

async function finishHand(){
  G.turn = -1;
  const contenders = live();
  const awards = [];          // {winners:[player], amount, label}
  const lines = [];
  const verb = ws => ws.length > 1 ? 'SPLIT' : ws[0].isHuman ? 'WIN' : 'WINS';
  const names = ws => ws.map(w => `<span class="wn">${w.name}</span>`).join(' &amp; ');
  if (contenders.length === 1){
    const w = contenders[0];
    const pot = potTotal();
    awards.push({winners: [w], amount: pot});
    log(`<span class="w"><b>${w.name}</b> ${w.isHuman ? 'win' : 'wins'} ${fmt(pot)}</span>`);
    lines.push(`${names([w])} ${verb([w])} ${fmt(pot)}`);
  } else {
    G.showdown = true;
    contenders.forEach(p => {
      const bh = bestHand([...p.hand, ...G.board]);
      p.score = bh.score; p.bestCards = bh.cards; p.handLabel = handName(bh.score);
    });
    // build main pot + side pots from each player's total contribution
    const levels = [...new Set(contenders.map(p => p.total))].sort((a, b) => a - b);
    let prev = 0;
    for (const lvl of levels){
      let amount = 0;
      G.players.forEach(p => { amount += Math.max(0, Math.min(p.total, lvl) - prev); });
      const eligible = contenders.filter(p => p.total >= lvl);
      prev = lvl;
      if (amount <= 0) continue;
      if (eligible.length === 1){ awards.push({winners: eligible, amount, uncalled: true}); continue; }   // uncalled chips go back
      const top = Math.max(...eligible.map(p => p.score));
      const winners = eligible.filter(p => p.score === top);
      const label = awards.some(a => !a.uncalled) ? 'SIDE POT' : 'MAIN POT';
      awards.push({winners, amount});
      log(`<span class="w">${winners.map(w => w.name).join(' & ')} ${verb(winners).toLowerCase()} ${label.toLowerCase()} ${fmt(amount)} with ${winners[0].handLabel}</span>`);
      lines.push(`${names(winners)} ${verb(winners)} ${label} ${fmt(amount)} WITH ${winners[0].handLabel.toUpperCase()}`);
    }
    contenders.forEach(p => log(`${p.name}: ${p.hand.map(cardText).join(' ')} — ${p.handLabel}`));
  }
  awards.forEach(a => { if (!a.uncalled) a.winners.forEach(w => w.winner = true); });

  // freeze the pot display, clear contributions, then announce
  G.displayPot = potTotal();
  G.players.forEach(p => { p.total = 0; p.bet = 0; });
  showBanner(lines.map(l => `<div>${l}</div>`).join(''));
  render();
  await sleep(1100);

  // pay out: uncalled bets go straight back, pots fly to their winners as chips
  for (const a of awards){
    const shares = splitPot(a.amount, a.winners);
    if (a.uncalled){ a.winners[0].chips += a.amount; G.displayPot -= a.amount; render(); continue; }
    await Promise.all(shares.map(([w, amt]) => flyChips(w, amt)));
  }
  G.displayPot = null;
  render();
  await sleep(500);
}

function splitPot(amount, winners){
  const share = Math.floor(amount / winners.length);
  let odd = amount - share * winners.length;
  // odd chips go to the first winner left of the dealer
  const ordered = winners.slice().sort((a, b) =>
    ((G.players.indexOf(a) - G.dealer + NUM_SEATS) % NUM_SEATS) - ((G.players.indexOf(b) - G.dealer + NUM_SEATS) % NUM_SEATS));
  return ordered.map(w => { const amt = share + (odd > 0 ? 1 : 0); if (odd > 0) odd--; return [w, amt]; });
}


function replaceBustedBots(){
  for (let i = 1; i < NUM_SEATS; i++){
    const p = G.players[i];
    if (p.chips <= 0){
      const nb = makeBot(); usedNames.delete(p.name);      // the newcomer is always somebody else
      log(`<b>${p.name}</b> gets off the train. <b>${nb.name}</b> takes the seat with ${fmt(START_CHIPS)}.`);
      G.players[i] = nb; resetPlayerForHand(nb); nb.inHand = false;
    }
  }
}

function waitForNextHand(){
  return new Promise(res => {
    const ctl = $('controls');
    ctl.classList.remove('off');
    ['btnFold','btnCheck','btnAllIn'].forEach(id => $(id).style.display = 'none');
    document.querySelector('.raise').style.display = 'none';
    const nb = $('btnNext'); nb.style.display = '';
    nb.onclick = () => {
      nb.style.display = 'none';
      ['btnFold','btnCheck','btnAllIn'].forEach(id => $(id).style.display = '');
      document.querySelector('.raise').style.display = '';
      ctl.classList.add('off');
      res();
    };
  });
}
function waitForRebuy(){
  return new Promise(res => {
    $('rebuyOverlay').classList.add('show');
    $('btnRebuy').onclick = () => {
      human().chips += START_CHIPS; G.rebuys++;
      log(`<span class="w">You re-buy for ${fmt(START_CHIPS)}.</span>`);
      $('rebuyOverlay').classList.remove('show');
      render(); res();
    };
  });
}

async function gameLoop(){
  while (true){
    await playHand();
    await sleep(NEXT_HAND_DELAY);              // deal the next hand automatically
    replaceBustedBots();
    if (human().chips <= 0) await waitForRebuy();
  }
}

export { G, START_CHIPS, HANDS_PER_LEVEL, NUM_SEATS, SMALL_BLIND, BIG_BLIND, RANKS, SUITS,
  eval5, bestHand, handName, shuffle, freshShuffledDeck, secureRandomInt, estimateEquity,
  potTotal, human, clampRaise, setRaise, humanAct, initPlayers, gameLoop };
export const isWaitingForYou = () => !!humanResolve;
