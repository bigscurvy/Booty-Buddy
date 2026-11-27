// Mock casino mini-games wagering players' scores. All randomness and payouts are decided on the server.
'use strict';
const { randomInt } = require('crypto');

const { norm, str, num, yes, findSheet, objects, pick } = require('./util');

const GAMES = { roulette: 'Roulette', blackjack: 'Blackjack', craps: 'Craps', mines: 'Mines', flip: 'Coin Flip', slots: 'Slots' };
const GAME_ALIASES = { roulette: 'roulette', blackjack: 'blackjack', '21': 'blackjack', craps: 'craps', dice: 'craps', mines: 'mines', minesweeper: 'mines', coinflip: 'flip', flip: 'flip', coin: 'flip', slots: 'slots', slot: 'slots', slotmachine: 'slots' };
const RED = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
const SLOT_SYMBOLS = { cherry: '🍒', lemon: '🍋', bell: '🔔', melon: '🍉', star: '⭐', seven: '7️⃣', diamond: '💎' };
// Paytables tuned to roughly 96% return to player
const SLOTS = {
  low: { label: 'Low risk', weights: { cherry: 12, lemon: 9, bell: 7, melon: 6, star: 4, seven: 2, diamond: 1 }, three: { cherry: 3, lemon: 4, bell: 6, melon: 8, star: 15, seven: 30, diamond: 60 }, twoCherry: 1.8, oneCherry: 1 },
  medium: { label: 'Medium risk', weights: { cherry: 8, lemon: 9, bell: 7, melon: 6, star: 4, seven: 2, diamond: 1 }, three: { cherry: 10, lemon: 12, bell: 20, melon: 28, star: 55, seven: 150, diamond: 500 }, twoCherry: 3, oneCherry: 0 },
  high: { label: 'High risk', weights: { cherry: 5, lemon: 9, bell: 8, melon: 7, star: 5, seven: 2, diamond: 1 }, three: { cherry: 10, lemon: 12, bell: 20, melon: 25, star: 80, seven: 400, diamond: 2000 }, twoCherry: 2, oneCherry: 0 },
};

// ---------------------------------------------------------------- helpers
const SUITS = ['♠', '♥', '♦', '♣']; const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const card = () => ({ r: RANKS[randomInt(13)], s: SUITS[randomInt(4)] });
function handTotal(cards) {
  let t = 0, aces = 0;
  for (const c of cards) { if (c.r === 'A') { aces++; t += 11; } else t += ['J', 'Q', 'K'].includes(c.r) ? 10 : +c.r; }
  while (t > 21 && aces) { t -= 10; aces--; }
  return { total: t, soft: aces > 0 };
}
const edge = d => 1 - d.houseEdge / 100;
const floor2 = x => Math.floor(x * 100 + 1e-9) / 100;
function minesMult(d, mines, k) { let m = edge(d); for (let i = 0; i < k; i++) m *= (25 - i) / (25 - mines - i); return k ? floor2(m) : 0; }
const flipMult = (d, n) => n ? floor2(edge(d) * 2 ** n) : 0;
const rouletteColor = n => n === 0 ? 'green' : RED.includes(n) ? 'red' : 'black';
function spinSlots(risk) {
  const t = SLOTS[risk]; const entries = Object.entries(t.weights); const total = entries.reduce((a, [, w]) => a + w, 0);
  const reel = () => { let r = randomInt(total); for (const [s, w] of entries) { if (r < w) return s; r -= w; } return entries[0][0]; };
  const reels = [reel(), reel(), reel()];
  let mult = 0, line = '';
  if (reels[0] === reels[1] && reels[1] === reels[2]) { mult = t.three[reels[0]]; line = `3× ${SLOT_SYMBOLS[reels[0]]}`; }
  else { const ch = reels.filter(r => r === 'cherry').length; if (ch === 2 && t.twoCherry) { mult = t.twoCherry; line = '2× 🍒'; } else if (ch === 1 && t.oneCherry) { mult = t.oneCherry; line = '1× 🍒'; } }
  return { reels, mult, line };
}


// ---------------------------------------------------------------- craps table
const PLACE_NUMBERS = [4, 5, 6, 8, 9, 10], HARD_NUMBERS = [4, 6, 8, 10];
const crapsFresh = () => ({ point: null, pass: 0, passOdds: 0, dontPass: 0, dontPassOdds: 0,
  comePoints: {}, dontComePoints: {}, place: { 4: 0, 5: 0, 6: 0, 8: 0, 9: 0, 10: 0 }, hard: { 4: 0, 6: 0, 8: 0, 10: 0 },
  working: false, history: [], lastDice: null, lastNotes: [] });
// true odds behind the line, place payouts and the props
const ODDS_WIN = { 4: 2, 10: 2, 5: 1.5, 9: 1.5, 6: 6 / 5, 8: 6 / 5 };          // pass/come odds
const LAY_WIN = { 4: 0.5, 10: 0.5, 5: 2 / 3, 9: 2 / 3, 6: 5 / 6, 8: 5 / 6 };    // don't odds (lay to win less)
const PLACE_WIN = { 4: 9 / 5, 10: 9 / 5, 5: 7 / 5, 9: 7 / 5, 6: 7 / 6, 8: 7 / 6 };
const HARD_WIN = { 4: 7, 10: 7, 6: 9, 8: 9 };
const maxOddsMultiple = n => (n === 4 || n === 10) ? 3 : (n === 5 || n === 9) ? 4 : 5;   // 3-4-5x odds
const intAmt = x => Math.max(0, Math.floor(+x || 0));

function crapsParseBets(nb) {
  const numMap = (obj, keys) => { const out = {}; for (const k of keys) out[k] = intAmt((obj || {})[k]); return out; };
  return {
    pass: intAmt(nb.pass), dontPass: intAmt(nb.dontPass), passOdds: intAmt(nb.passOdds), dontPassOdds: intAmt(nb.dontPassOdds),
    come: intAmt(nb.come), dontCome: intAmt(nb.dontCome),
    comeOdds: numMap(nb.comeOdds, PLACE_NUMBERS), dontComeOdds: numMap(nb.dontComeOdds, PLACE_NUMBERS),
    place: numMap(nb.place, PLACE_NUMBERS), hard: numMap(nb.hard, HARD_NUMBERS),
    field: intAmt(nb.field), any7: intAmt(nb.any7), anyCraps: intAmt(nb.anyCraps), yo: intAmt(nb.yo), ace2: intAmt(nb.ace2), aces: intAmt(nb.aces), boxcars: intAmt(nb.boxcars), horn: intAmt(nb.horn),
  };
}
const crapsTotal = b => b.pass + b.dontPass + b.passOdds + b.dontPassOdds + b.come + b.dontCome + b.field + b.any7 + b.anyCraps + b.yo + b.ace2 + b.aces + b.boxcars + b.horn
  + Object.values(b.comeOdds).reduce((s, x) => s + x, 0) + Object.values(b.dontComeOdds).reduce((s, x) => s + x, 0)
  + Object.values(b.place).reduce((s, x) => s + x, 0) + Object.values(b.hard).reduce((s, x) => s + x, 0);
const crapsHasAction = c => c.pass || c.dontPass || c.come || c.dontCome || Object.keys(c.comePoints).length || Object.keys(c.dontComePoints).length
  || PLACE_NUMBERS.some(n => c.place[n]) || HARD_NUMBERS.some(n => c.hard[n]);

function crapsValidate(d, c, b) {
  if (c.point != null && (b.pass || b.dontPass)) throw new Error('Pass / Don\'t Pass can only be bet before the point is set');
  if (c.point == null && (b.come || b.dontCome)) throw new Error('Come bets need a point first');
  if (b.passOdds) {
    if (c.point == null || !c.pass) throw new Error('Odds go behind a Pass Line bet once the point is set');
    const max = c.pass * maxOddsMultiple(c.point);
    if (c.passOdds + b.passOdds > max) throw new Error(`Max odds on the ${c.point} is ${max}`);
  }
  if (b.dontPassOdds) {
    if (c.point == null || !c.dontPass) throw new Error("Lay odds go behind a Don't Pass bet once the point is set");
    // you may lay enough to win what the same odds multiple would win on the pass side
    const cap = Math.floor(c.dontPass * maxOddsMultiple(c.point) / LAY_WIN[c.point]);
    if (c.dontPassOdds + b.dontPassOdds > cap) throw new Error(`Max lay odds on the ${c.point} is ${cap}`);
  }
  for (const n of PLACE_NUMBERS) {
    if (b.comeOdds[n] && !c.comePoints[n]) throw new Error(`You have no Come bet on the ${n}`);
    if (b.comeOdds[n]) { const max = c.comePoints[n].bet * maxOddsMultiple(+n); if (c.comePoints[n].odds + b.comeOdds[n] > max) throw new Error(`Max odds on the ${n} is ${max}`); }
    if (b.dontComeOdds[n] && !c.dontComePoints[n]) throw new Error(`You have no Don't Come bet on the ${n}`);
    if (b.dontComeOdds[n]) { const max = Math.floor(c.dontComePoints[n].bet * maxOddsMultiple(+n) / LAY_WIN[n]); if (c.dontComePoints[n].odds + b.dontComeOdds[n] > max) throw new Error(`Max lay odds on the ${n} is ${max}`); }
  }
  if (b.horn && b.horn % 4) throw new Error('Horn bets are split four ways — use a multiple of 4');
}
function crapsApply(c, b) {
  c.pass += b.pass; c.dontPass += b.dontPass; c.passOdds += b.passOdds; c.dontPassOdds += b.dontPassOdds;
  c.come = (c.come || 0) + b.come; c.dontCome = (c.dontCome || 0) + b.dontCome;
  for (const n of PLACE_NUMBERS) {
    c.place[n] += b.place[n];
    if (b.comeOdds[n] && c.comePoints[n]) c.comePoints[n].odds += b.comeOdds[n];
    if (b.dontComeOdds[n] && c.dontComePoints[n]) c.dontComePoints[n].odds += b.dontComeOdds[n];
  }
  for (const n of HARD_NUMBERS) c.hard[n] += b.hard[n];
}

function crapsResolve(d, c, b, sum, hard) {
  let ret = 0, action = 0; const notes = [];
  // contract bets are returned with their winnings; place/hardway bets stay up and pay the odds only
  const settleWin = (amount, mult, text) => { action += amount; ret += Math.floor(amount * mult); if (text) notes.push(text); };
  const keepWin = (amount, ratio, text) => { action += amount; ret += Math.floor(amount * ratio); if (text) notes.push(text); };
  const settleLose = (amount, text) => { action += amount; if (text) notes.push(text); };

  // ---- one-roll props
  if (b.field) { const m = sum === 2 ? 3 : sum === 12 ? 4 : [3, 4, 9, 10, 11].includes(sum) ? 2 : 0; m ? settleWin(b.field, m, `Field pays ${m - 1}:1`) : settleLose(b.field, 'Field loses'); }
  if (b.any7) sum === 7 ? settleWin(b.any7, 5, 'Any 7 pays 4:1') : settleLose(b.any7, 'Any 7 loses');
  if (b.anyCraps) [2, 3, 12].includes(sum) ? settleWin(b.anyCraps, 8, 'Any Craps pays 7:1') : settleLose(b.anyCraps, 'Any Craps loses');
  if (b.yo) sum === 11 ? settleWin(b.yo, 16, 'Yo 11 pays 15:1') : settleLose(b.yo, 'Yo loses');
  if (b.ace2) sum === 3 ? settleWin(b.ace2, 16, 'Ace-deuce pays 15:1') : settleLose(b.ace2, 'Ace-deuce loses');
  if (b.aces) sum === 2 ? settleWin(b.aces, 31, 'Snake eyes pays 30:1') : settleLose(b.aces, 'Snake eyes loses');
  if (b.boxcars) sum === 12 ? settleWin(b.boxcars, 31, 'Boxcars pays 30:1') : settleLose(b.boxcars, 'Boxcars loses');
  if (b.horn) {
    const part = b.horn / 4; action += b.horn;
    const m = (sum === 2 || sum === 12) ? 31 : (sum === 3 || sum === 11) ? 16 : 0;
    if (m) { ret += Math.floor(part * m); notes.push(`Horn hits the ${sum}`); } else notes.push('Horn loses');
  }

  const comeOut = c.point == null;
  const working = !comeOut || c.working;

  // ---- hardways and place bets (off on the come-out unless turned on)
  if (working) {
    for (const n of HARD_NUMBERS) {
      if (!c.hard[n]) continue;
      if (sum === n && hard) keepWin(c.hard[n], HARD_WIN[n], `Hard ${n} pays ${HARD_WIN[n]}:1`);
      else if ((sum === n && !hard) || sum === 7) { settleLose(c.hard[n], `Hard ${n} loses`); c.hard[n] = 0; }
    }
    for (const n of PLACE_NUMBERS) {
      if (!c.place[n]) continue;
      if (sum === +n) keepWin(c.place[n], PLACE_WIN[n], `Place ${n} pays ${n === 6 || n === 8 ? '7:6' : n === 5 || n === 9 ? '7:5' : '9:5'}`);
      else if (sum === 7) { settleLose(c.place[n], `Place ${n} loses`); c.place[n] = 0; }
    }
  } else if (sum === 7 && (PLACE_NUMBERS.some(n => c.place[n]) || HARD_NUMBERS.some(n => c.hard[n]))) notes.push('Place & hardways were off for the come-out');

  // ---- come / don't come points already on the table
  for (const n of Object.keys(c.comePoints)) {
    const bet = c.comePoints[n];
    if (sum === +n) {
      settleWin(bet.bet, 2, `Come ${n} wins`);
      if (bet.odds) settleWin(bet.odds, 1 + ODDS_WIN[n], `Come odds on ${n} pay true`);
      delete c.comePoints[n];
    } else if (sum === 7) { settleLose(bet.bet + bet.odds, `Come ${n} loses`); delete c.comePoints[n]; }
  }
  for (const n of Object.keys(c.dontComePoints)) {
    const bet = c.dontComePoints[n];
    if (sum === 7) {
      settleWin(bet.bet, 2, `Don't Come ${n} wins`);
      if (bet.odds) settleWin(bet.odds, 1 + LAY_WIN[n], `Lay odds on ${n} pay`);
      delete c.dontComePoints[n];
    } else if (sum === +n) { settleLose(bet.bet + bet.odds, `Don't Come ${n} loses`); delete c.dontComePoints[n]; }
  }

  // ---- new come / don't come chips travel on this roll
  if (c.come) {
    if ([7, 11].includes(sum)) settleWin(c.come, 2, 'Come bet wins');
    else if ([2, 3, 12].includes(sum)) settleLose(c.come, 'Come bet craps out');
    else { (c.comePoints[sum] ||= { bet: 0, odds: 0 }).bet += c.come; notes.push(`Come bet travels to the ${sum}`); }
    c.come = 0;
  }
  if (c.dontCome) {
    if (sum === 7 || sum === 11) settleLose(c.dontCome, "Don't Come loses");
    else if (sum === 2 || sum === 3) settleWin(c.dontCome, 2, "Don't Come wins");
    else if (sum === 12) settleWin(c.dontCome, 1, "Don't Come pushes on 12");
    else { (c.dontComePoints[sum] ||= { bet: 0, odds: 0 }).bet += c.dontCome; notes.push(`Don't Come moves behind the ${sum}`); }
    c.dontCome = 0;
  }

  // ---- the line
  if (comeOut) {
    if ([7, 11].includes(sum)) {
      if (c.pass) { settleWin(c.pass, 2, 'Pass Line wins'); c.pass = 0; }
      if (c.dontPass) { settleLose(c.dontPass, "Don't Pass loses"); c.dontPass = 0; }
    } else if ([2, 3, 12].includes(sum)) {
      if (c.pass) { settleLose(c.pass, `Craps ${sum} — Pass loses`); c.pass = 0; }
      if (c.dontPass) {
        if (sum === 12) settleWin(c.dontPass, 1, "Push on 12 — Don't Pass returned");
        else settleWin(c.dontPass, 2, "Don't Pass wins");
        c.dontPass = 0;
      }
    } else if (c.pass || c.dontPass) { c.point = sum; notes.push(`Point is ${sum}`); }
  } else if (sum === c.point) {
    if (c.pass) { settleWin(c.pass, 2, `Hit the ${sum} — Pass wins`); if (c.passOdds) settleWin(c.passOdds, 1 + ODDS_WIN[c.point], 'Odds pay true'); }
    if (c.dontPass) settleLose(c.dontPass + c.dontPassOdds, "Don't Pass loses");
    c.pass = c.passOdds = c.dontPass = c.dontPassOdds = 0; c.point = null;
  } else if (sum === 7) {
    if (c.dontPass) { settleWin(c.dontPass, 2, "Seven out — Don't Pass wins"); if (c.dontPassOdds) settleWin(c.dontPassOdds, 1 + LAY_WIN[c.point], 'Lay odds pay'); }
    if (c.pass) settleLose(c.pass + c.passOdds, 'Seven out — Pass loses');
    c.pass = c.passOdds = c.dontPass = c.dontPassOdds = 0; c.point = null;
  }
  if (!notes.length) notes.push(`Rolled ${sum}`);
  return { ret, action, notes };
}

function session(v, pid) { return (v.sessions[pid] ||= {}); }
function limits(d, v, game) {
  const g = d.games[game];
  return { min: v.minOverride ?? g.min ?? d.minBet, max: v.maxOverride ?? g.max ?? d.maxBet };
}
function takeBet(d, v, ctx, pid, game, amount) {
  if (!v.open) throw new Error('The casino is closed right now');
  if (!d.games[game]?.enabled || v.disabled.includes(game)) throw new Error(`${GAMES[game]} is closed`);
  amount = Math.floor(+amount);
  const { min, max } = limits(d, v, game);
  if (!amount || amount < min) throw new Error(`Minimum bet is ${min}`);
  if (amount > max) throw new Error(`Maximum bet is ${max}`);
  const p = ctx.player(pid); if (!p) throw new Error('Join the game first');
  if (amount > p.score) throw new Error(p.score > 0 ? `You only have ${p.score} points` : 'You have no points to bet');
  ctx.adjustScore(pid, -amount);
  const st = (v.stats[pid] ||= { wagered: 0, won: 0, rounds: 0, best: 0 }); st.wagered += amount;
  return amount;
}
function settle(d, v, ctx, pid, game, bet, mult, detail, opts = {}) {
  // craps passes an explicit payout: winnings can land on a roll where no new chips were bet
  const payout = Math.min(Math.floor(opts.payout != null ? opts.payout : bet * mult + 1e-9), d.maxPayout);
  if (payout > 0) ctx.adjustScore(pid, payout);
  const logBet = opts.logBet ?? bet;
  ctx.logScore(pid, payout - logBet, `Casino ${GAMES[game]}`);
  const st = (v.stats[pid] ||= { wagered: 0, won: 0, rounds: 0, best: 0 });
  st.won += payout; st.rounds++; const realMult = bet ? payout / bet : 0; if (realMult > st.best) st.best = floor2(realMult);
  const round = { id: randomInt(1e9).toString(36), t: Date.now(), pid, name: ctx.playerName(pid), game, bet, payout, mult: bet ? floor2(payout / bet) : 0, detail };
  v.feed.push(round); if (v.feed.length > 40) v.feed.shift();
  v.last = round;
  if (bet && payout / bet >= d.bigWin && payout > bet) { v.bigWin = round; ctx.fx('win'); }
  return round;
}

// ---------------------------------------------------------------- game operations
const ops = {
  // ---- ROULETTE (European, single zero)
  'roulette.spin'(d, v, a, ctx, pid) {
    const bets = (Array.isArray(a.bets) ? a.bets : []).map(b => ({ kind: String(b.kind), value: b.value != null ? +b.value : null, amount: Math.floor(+b.amount) })).filter(b => b.amount > 0);
    if (!bets.length) throw new Error('Place a chip on the table first');
    const valid = b => ({ straight: Number.isInteger(b.value) && b.value >= 0 && b.value <= 36, red: 1, black: 1, odd: 1, even: 1, low: 1, high: 1, dozen: [1, 2, 3].includes(b.value), column: [1, 2, 3].includes(b.value) })[b.kind];
    if (!bets.every(valid)) throw new Error('Invalid bet');
    const total = bets.reduce((s, b) => s + b.amount, 0);
    takeBet(d, v, ctx, pid, 'roulette', total);
    const n = randomInt(37); const color = rouletteColor(n);
    const wins = b => ({ straight: n === b.value, red: color === 'red', black: color === 'black', odd: n > 0 && n % 2 === 1, even: n > 0 && n % 2 === 0, low: n >= 1 && n <= 18, high: n >= 19,
      dozen: n > 0 && Math.ceil(n / 12) === b.value, column: n > 0 && ((n - 1) % 3) + 1 === b.value })[b.kind];
    const pays = { straight: 36, red: 2, black: 2, odd: 2, even: 2, low: 2, high: 2, dozen: 3, column: 3 };
    const ret = bets.reduce((s, b) => s + (wins(b) ? b.amount * pays[b.kind] : 0), 0);
    const ses = session(v, pid); ses.roulette = { n, color, history: [n, ...(ses.roulette?.history || [])].slice(0, 12), ret, total, bets };
    const r = settle(d, v, ctx, pid, 'roulette', total, ret / total, { n, color, bets: bets.length });
    return { n, color, payout: r.payout, total };
  },

  // ---- BLACKJACK (dealer stands on all 17s, blackjack pays 3:2, double on first two cards)
  'bj.deal'(d, v, a, ctx, pid) {
    const ses = session(v, pid); if (ses.bj?.active) throw new Error('Finish your current hand');
    const bet = takeBet(d, v, ctx, pid, 'blackjack', a.amount);
    const bj = ses.bj = { bet, player: [card(), card()], dealer: [card(), card()], active: true, result: null, doubled: false };
    const p = handTotal(bj.player).total, dl = handTotal(bj.dealer).total;
    if (p === 21 || dl === 21) return ops._bjFinish(d, v, ctx, pid, p === 21 && dl === 21 ? 'push' : p === 21 ? 'blackjack' : 'lose');
    return { active: true };
  },
  'bj.hit'(d, v, a, ctx, pid) {
    const bj = session(v, pid).bj; if (!bj?.active) throw new Error('Deal a hand first');
    bj.player.push(card());
    const t = handTotal(bj.player).total;
    if (t > 21) return ops._bjFinish(d, v, ctx, pid, 'bust');
    if (t === 21) return ops['bj.stand'](d, v, a, ctx, pid);
    return { active: true };
  },
  'bj.double'(d, v, a, ctx, pid) {
    const bj = session(v, pid).bj; if (!bj?.active || bj.player.length !== 2) throw new Error('You can only double on your first two cards');
    const p = ctx.player(pid); if (p.score < bj.bet) throw new Error('Not enough points to double');
    ctx.adjustScore(pid, -bj.bet); v.stats[pid].wagered += bj.bet; bj.bet *= 2; bj.doubled = true;
    bj.player.push(card());
    if (handTotal(bj.player).total > 21) return ops._bjFinish(d, v, ctx, pid, 'bust');
    return ops['bj.stand'](d, v, a, ctx, pid);
  },
  'bj.stand'(d, v, a, ctx, pid) {
    const bj = session(v, pid).bj; if (!bj?.active) throw new Error('Deal a hand first');
    while (handTotal(bj.dealer).total < 17) bj.dealer.push(card());
    const p = handTotal(bj.player).total, dl = handTotal(bj.dealer).total;
    return ops._bjFinish(d, v, ctx, pid, dl > 21 || p > dl ? 'win' : p === dl ? 'push' : 'lose');
  },
  _bjFinish(d, v, ctx, pid, result) {
    const bj = session(v, pid).bj; bj.active = false; bj.result = result;
    const mult = { blackjack: 2.5, win: 2, push: 1, lose: 0, bust: 0 }[result];
    const r = settle(d, v, ctx, pid, 'blackjack', bj.bet, mult, { player: bj.player, dealer: bj.dealer, result, pTotal: handTotal(bj.player).total, dTotal: handTotal(bj.dealer).total });
    return { active: false, result, payout: r.payout };
  },

  // ---- CRAPS (full table: line bets with odds, come/don't come, place, hardways, one-roll props)
  'craps.roll'(d, v, a, ctx, pid) {
    const ses = session(v, pid); const c = ses.craps ||= crapsFresh();
    const add = crapsParseBets(a.bets || {});
    const total = crapsTotal(add);
    crapsValidate(d, c, add);
    if (total) takeBet(d, v, ctx, pid, 'craps', total);
    else if (!v.open) throw new Error('The casino is closed right now');
    else if (!crapsHasAction(c)) throw new Error('Place a bet first');
    crapsApply(c, add);
    const d1 = randomInt(6) + 1, d2 = randomInt(6) + 1, sum = d1 + d2, hard = d1 === d2;
    const { ret, action, notes } = crapsResolve(d, c, add, sum, hard);
    c.lastDice = [d1, d2]; c.lastNotes = notes; c.lastProps = { field: add.field, any7: add.any7, anyCraps: add.anyCraps, yo: add.yo, ace2: add.ace2, aces: add.aces, boxcars: add.boxcars, horn: add.horn }; c.history = [sum, ...c.history].slice(0, 12);
    // chips left the balance when they were placed, so the feed line is this roll's chips vs what came back
    const round = settle(d, v, ctx, pid, 'craps', total, total ? ret / total : 0, { dice: [d1, d2], sum, point: c.point, notes }, { logBet: total, payout: ret });
    if (!total && !ret) { v.stats[pid].rounds--; v.feed.pop(); v.last = v.feed[v.feed.length - 1] || null; }
    return { dice: [d1, d2], sum, point: c.point, notes, payout: round.payout };
  },
  'craps.takeDown'(d, v, a, ctx, pid) {
    const c = session(v, pid).craps; if (!c) return { refunded: 0 };
    let back = 0;
    const what = a.what || 'all';
    if (what === 'place' || what === 'all') { for (const n of PLACE_NUMBERS) { back += c.place[n]; c.place[n] = 0; } }
    if (what === 'hard' || what === 'all') { for (const n of HARD_NUMBERS) { back += c.hard[n]; c.hard[n] = 0; } }
    if (what === 'odds' || what === 'all') {
      back += c.passOdds + c.dontPassOdds; c.passOdds = c.dontPassOdds = 0;
      for (const n of Object.keys(c.comePoints)) { back += c.comePoints[n].odds; c.comePoints[n].odds = 0; }
      for (const n of Object.keys(c.dontComePoints)) { back += c.dontComePoints[n].odds; c.dontComePoints[n].odds = 0; }
    }
    if (back) ctx.adjustScore(pid, back);
    if (back) ctx.logScore(pid, back, 'Casino Craps (bets taken down)');
    return { refunded: back };
  },
  'craps.working'(d, v, a, ctx, pid) { const c = session(v, pid).craps ||= crapsFresh(); c.working = !!a.on; return { working: c.working }; },

  // ---- MINES (5x5, choose 1-24 mines)
  'mines.start'(d, v, a, ctx, pid) {
    const ses = session(v, pid); if (ses.mines?.active) throw new Error('Finish or cash out your current game');
    const mines = Math.max(1, Math.min(24, Math.floor(+a.mines || 3)));
    const bet = takeBet(d, v, ctx, pid, 'mines', a.amount);
    const cells = [...Array(25).keys()]; for (let i = 24; i > 0; i--) { const j = randomInt(i + 1); [cells[i], cells[j]] = [cells[j], cells[i]]; }
    ses.mines = { bet, mines, at: cells.slice(0, mines), revealed: [], active: true, hit: null, payout: 0 };
    return { active: true };
  },
  'mines.reveal'(d, v, a, ctx, pid) {
    const m = session(v, pid).mines; const i = Math.floor(+a.i);
    if (!m?.active) throw new Error('Place a bet to start');
    if (!(i >= 0 && i < 25) || m.revealed.includes(i)) return { active: true };
    if (m.at.includes(i)) { m.active = false; m.hit = i; settle(d, v, ctx, pid, 'mines', m.bet, 0, { mines: m.mines, revealed: m.revealed, at: m.at, hit: i }); return { mine: true, active: false }; }
    m.revealed.push(i);
    if (m.revealed.length === 25 - m.mines) return ops['mines.cashout'](d, v, a, ctx, pid);
    return { gem: true, active: true, mult: minesMult(d, m.mines, m.revealed.length) };
  },
  'mines.cashout'(d, v, a, ctx, pid) {
    const m = session(v, pid).mines; if (!m?.active) throw new Error('Nothing to cash out');
    if (!m.revealed.length) throw new Error('Reveal at least one tile first');
    m.active = false; const mult = minesMult(d, m.mines, m.revealed.length);
    const r = settle(d, v, ctx, pid, 'mines', m.bet, mult, { mines: m.mines, revealed: m.revealed, at: m.at, hit: null });
    m.payout = r.payout; return { active: false, payout: r.payout, mult };
  },

  // ---- COIN FLIP (win streaks multiply: ~1.98x, 3.96x, 7.92x…)
  'flip.start'(d, v, a, ctx, pid) {
    const ses = session(v, pid); if (ses.flip?.active) throw new Error('Cash out or keep flipping first');
    const bet = takeBet(d, v, ctx, pid, 'flip', a.amount);
    ses.flip = { bet, streak: 0, active: true, history: [], lastSide: null };
    return ops['flip.next'](d, v, a, ctx, pid);
  },
  'flip.next'(d, v, a, ctx, pid) {
    const f = session(v, pid).flip; if (!f?.active) throw new Error('Place a bet to start');
    const side = a.side === 'tails' ? 'tails' : 'heads';
    const result = randomInt(2) ? 'heads' : 'tails'; f.history.push(result); f.lastSide = side;
    if (result !== side) { f.active = false; settle(d, v, ctx, pid, 'flip', f.bet, 0, { history: f.history, streak: f.streak, lost: true }); return { result, win: false, active: false }; }
    f.streak++;
    if (f.streak >= d.maxFlips) return { ...ops['flip.cashout'](d, v, a, ctx, pid), result, win: true };
    return { result, win: true, active: true, mult: flipMult(d, f.streak) };
  },
  'flip.cashout'(d, v, a, ctx, pid) {
    const f = session(v, pid).flip; if (!f?.active || !f.streak) throw new Error('Nothing to cash out');
    f.active = false; const mult = flipMult(d, f.streak);
    const r = settle(d, v, ctx, pid, 'flip', f.bet, mult, { history: f.history, streak: f.streak, lost: false });
    return { active: false, payout: r.payout, mult };
  },

  // ---- SLOTS (3 reels, low / medium / high risk paytables)
  'slots.spin'(d, v, a, ctx, pid) {
    const risk = SLOTS[a.risk] ? a.risk : 'medium';
    const bet = takeBet(d, v, ctx, pid, 'slots', a.amount);
    const s = spinSlots(risk);
    session(v, pid).slots = { ...s, risk, bet };
    const r = settle(d, v, ctx, pid, 'slots', bet, s.mult, { reels: s.reels, risk, line: s.line });
    return { reels: s.reels, symbols: s.reels.map(x => SLOT_SYMBOLS[x]), mult: s.mult, line: s.line, payout: r.payout };
  },
};

function refundAll(d, v, ctx) {
  let n = 0;
  for (const [pid, ses] of Object.entries(v.sessions)) {
    for (const k of ['bj', 'mines', 'flip']) if (ses[k]?.active) { ctx.adjustScore(pid, ses[k].bet); ses[k].active = false; ses[k].result = 'refunded'; n++; }
    if (ses.craps) {
      const c = ses.craps;
      let back = (c.pass || 0) + (c.passOdds || 0) + (c.dontPass || 0) + (c.dontPassOdds || 0) + (c.come || 0) + (c.dontCome || 0);
      for (const o of Object.values(c.comePoints || {})) back += o.bet + o.odds;
      for (const o of Object.values(c.dontComePoints || {})) back += o.bet + o.odds;
      for (const x of Object.values(c.place || {})) back += x;
      for (const x of Object.values(c.hard || {})) back += x;
      if (back) { ctx.adjustScore(pid, back); n++; }
      ses.craps = crapsFresh();
    }
  }
  return n;
}

const casino = {
  label: 'Casino (mini-games)',
  parse(wb, info) {
    const games = {}; for (const g of Object.keys(GAMES)) games[g] = { enabled: false, min: null, max: null };
    const rows = objects(findSheet(wb, 'Games'));
    if (!rows.length) Object.values(games).forEach(g => g.enabled = true);
    for (const o of rows) {
      const key = GAME_ALIASES[norm(pick(o, 'Game'))]; if (!key) continue;
      games[key] = { enabled: str(pick(o, 'Enabled')) === '' ? true : yes(pick(o, 'Enabled')), min: pick(o, 'Min Bet') !== '' ? num(pick(o, 'Min Bet')) : null, max: pick(o, 'Max Bet') !== '' ? num(pick(o, 'Max Bet')) : null };
    }
    if (!Object.values(games).some(g => g.enabled)) throw new Error('Turn on at least one game in the "Games" sheet (Enabled = Y)');
    return { games, minBet: num(info.minbet, 10), maxBet: num(info.maxbet, 1000), houseEdge: Math.max(0, Math.min(10, num(info.houseedge, 1))),
      maxPayout: num(info.maxpayout, 100000), bigWin: num(info.bigwinmultiplier || info.bigwin, 10), maxFlips: Math.max(1, Math.min(20, num(info.maxflips, 10))) };
  },
  init: () => ({ open: true, sessions: {}, feed: [], stats: {}, last: null, bigWin: null, disabled: [], minOverride: null, maxOverride: null, highlight: null, showFeed: false }),
  publicView(d, v, vc) {
    const name = id => vc.players.find(p => p.id === id);
    const board = Object.entries(v.stats).map(([pid, s]) => ({ pid, name: name(pid)?.name || '?', color: name(pid)?.color, score: name(pid)?.score ?? 0, net: s.won - s.wagered, wagered: s.wagered, rounds: s.rounds, best: s.best }))
      .sort((a, b) => b.net - a.net);
    return {
      open: v.open, houseEdge: d.houseEdge, maxPayout: d.maxPayout, bigWinMult: d.bigWin, maxFlips: d.maxFlips,
      games: Object.fromEntries(Object.entries(d.games).map(([k, g]) => [k, { name: GAMES[k], enabled: g.enabled && !v.disabled.includes(k), ...limits(d, v, k) }])),
      feed: v.feed.slice(-14).reverse(), last: v.last, highlight: v.highlight || null, showFeed: !!v.showFeed, spot: casino.spotlight(d, v, vc), bigWin: v.bigWin && vc.now - v.bigWin.t < 8000 ? v.bigWin : null, board,
      slots: Object.fromEntries(Object.entries(SLOTS).map(([k, t]) => [k, { label: t.label, three: t.three, twoCherry: t.twoCherry, oneCherry: t.oneCherry }])), symbols: SLOT_SYMBOLS, red: RED,
      minesTable: null,
    };
  },
  // The highlighted player's table, live, for the stream. Built from the same view their own phone gets,
  // so it never shows more than they can see (dealer's hole card and mine positions stay hidden mid-hand).
  spotlight(d, v, vc) {
    const p = v.highlight && vc.players.find(x => x.id === v.highlight); if (!p) return null;
    const ses = v.sessions[p.id] || {}, pv = casino.privateView(d, v, p.id), st = v.stats[p.id] || { wagered: 0, won: 0, rounds: 0, best: 0 };
    const game = ses.lastGame || null;
    const key = { blackjack: 'bj' }[game] || game;
    return { pid: p.id, name: p.name, color: p.color, score: p.score, game, gameName: game ? GAMES[game] : '', seq: ses.seq || 0, at: ses.lastAt || 0,
      net: st.won - st.wagered, wagered: st.wagered, rounds: st.rounds, best: st.best, state: key ? pv[key] || null : null,
      recent: v.feed.filter(r => r.pid === p.id).slice(-6).reverse() };
  },
  privateView(d, v, pid) {
    const s = v.sessions[pid] || {};
    const out = { stats: v.stats[pid] || null };
    if (s.bj) {
      const b = s.bj;
      out.bj = { bet: b.bet, active: b.active, result: b.result, player: b.player, pTotal: handTotal(b.player).total,
        dealer: b.active ? [b.dealer[0], { hidden: true }] : b.dealer, dTotal: b.active ? handTotal([b.dealer[0]]).total : handTotal(b.dealer).total, canDouble: b.active && b.player.length === 2 };
    }
    if (s.mines) {
      const m = s.mines;
      out.mines = { bet: m.bet, mines: m.mines, active: m.active, revealed: m.revealed, hit: m.hit, at: m.active ? null : m.at, payout: m.payout,
        mult: minesMult(d, m.mines, m.revealed.length), nextMult: minesMult(d, m.mines, m.revealed.length + 1) };
    }
    if (s.flip) { const f = s.flip; out.flip = { bet: f.bet, active: f.active, streak: f.streak, history: f.history, mult: flipMult(d, f.streak), nextMult: flipMult(d, f.streak + 1) }; }
    if (s.craps) {
      const c = s.craps;
      out.craps = { point: c.point, pass: c.pass, passOdds: c.passOdds, dontPass: c.dontPass, dontPassOdds: c.dontPassOdds, come: c.come || 0, dontCome: c.dontCome || 0,
        comePoints: c.comePoints || {}, dontComePoints: c.dontComePoints || {}, place: c.place || {}, hard: c.hard || {}, working: !!c.working,
        lastDice: c.lastDice || null, notes: c.lastNotes || [], history: c.history || [], lastProps: c.lastProps || {},
        maxOdds: c.point ? maxOddsMultiple(c.point) : null };
    }
    if (s.roulette) out.roulette = s.roulette;
    if (s.slots) out.slots = { reels: s.slots.reels, mult: s.slots.mult, line: s.slots.line, risk: s.slots.risk, bet: s.slots.bet };
    out.minesTable = [1, 3, 5, 10, 24].map(m => ({ mines: m, first: minesMult(d, m, 1) }));
    return out;
  },
  actions: {
    setOpen(d, v, a, ctx) { v.open = !!a.open; ctx.fx(v.open ? 'reveal' : 'click'); },
    toggleGame(d, v, a) { v.disabled = v.disabled.includes(a.game) ? v.disabled.filter(g => g !== a.game) : [...v.disabled, a.game]; },
    setLimits(d, v, a) { v.minOverride = a.min ? Math.max(1, Math.floor(+a.min)) : null; v.maxOverride = a.max ? Math.max(1, Math.floor(+a.max)) : null; },
    resetStats(d, v) { v.stats = {}; v.feed = []; v.last = null; v.bigWin = null; },
    refundOpen(d, v, a, ctx) { return { refunded: refundAll(d, v, ctx) }; },
    highlight(d, v, a, ctx) { v.highlight = a.pid && ctx.player(a.pid) ? a.pid : null; ctx.fx(v.highlight ? 'reveal' : 'click'); ctx.note(v.highlight ? `Following ${ctx.playerName(v.highlight)} at the casino` : 'Casino: showing the leaderboard'); },
    setFeed(d, v, a) { v.showFeed = !!a.on; },
  },
  playerActions: {
    play(d, v, a, ctx, pid) {
      const fn = ops[a.op]; if (!fn || a.op.startsWith('_')) throw new Error('Unknown move');
      const result = fn(d, v, a, ctx, pid);
      // remember what this player touched last so the stream can follow them
      const ses = session(v, pid); ses.lastGame = { bj: 'blackjack' }[a.op.split('.')[0]] || a.op.split('.')[0]; ses.lastAt = Date.now(); ses.seq = (ses.seq || 0) + 1;
      return result;
    },
  },
};

module.exports = { casino, SLOTS, handTotal, minesMult };
