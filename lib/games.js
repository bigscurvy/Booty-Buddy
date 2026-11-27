// Game type definitions: Excel parsing, public (player/overlay-safe) views, and host actions.
'use strict';

const { norm, str, num, yes, findSheet, objects, pick, readShowSheet } = require('./util');
const { parseAddons } = require('./addons');

// ---------------------------------------------------------------- JEOPARDY
const jeopardy = {
  label: 'Jeopardy-style',
  parse(wb) {
    const rounds = [];
    for (const [name, rows] of Object.entries(wb)) {
      if (!/^round/i.test(name)) continue;
      const cats = [];
      for (const o of objects(rows)) {
        const cat = str(pick(o, 'Category')); if (!cat) continue;
        let c = cats.find(c => c.name === cat); if (!c) cats.push(c = { name: cat, clues: [] });
        c.clues.push({ value: num(pick(o, 'Value', 'Points'), 0), clue: str(pick(o, 'Clue', 'Question')), answer: str(pick(o, 'Answer', 'Response')), dd: yes(pick(o, 'Daily Double', 'DD')) });
      }
      cats.forEach(c => c.clues.sort((a, b) => a.value - b.value));
      if (cats.length) rounds.push({ name, categories: cats });
    }
    const fin = objects(findSheet(wb, 'Final', 'Final Jeopardy'))[0];
    const final = fin ? { category: str(pick(fin, 'Category')), clue: str(pick(fin, 'Clue', 'Question')), answer: str(pick(fin, 'Answer', 'Response')) } : null;
    if (!rounds.length) throw new Error('No "Round 1" sheet with Category / Value / Clue / Answer columns found.');
    return { rounds, final };
  },
  init: () => ({ round: 0, used: {}, cur: null, stage: 'board' }),
  publicView(d, v) {
    const r = d.rounds[v.round] || d.rounds[0];
    const out = { round: v.round, roundName: r.name, roundCount: d.rounds.length, hasFinal: !!d.final, stage: v.stage,
      categories: r.categories.map((c, ci) => ({ name: c.name, clues: c.clues.map((q, qi) => ({ value: q.value, used: !!v.used[`${v.round}-${ci}-${qi}`] })) })) };
    if (v.cur && (v.stage === 'clue' || v.stage === 'answer' || v.stage === 'dailydouble')) {
      const q = r.categories[v.cur.c].clues[v.cur.q];
      out.current = { category: r.categories[v.cur.c].name, value: q.value, dd: q.dd };
      if (v.stage !== 'dailydouble') out.current.clue = q.clue;
      if (v.stage === 'answer') out.current.answer = q.answer;
    }
    if (d.final && v.stage.startsWith('final')) {
      out.final = { category: d.final.category };
      if (v.stage !== 'final-category') out.final.clue = d.final.clue;
      if (v.stage === 'final-answer') out.final.answer = d.final.answer;
    }
    return out;
  },
  actions: {
    select(g, v, a, ctx) {
      const r = g.rounds[v.round]; const q = r.categories[a.c]?.clues[a.q]; if (!q) return;
      v.cur = { c: a.c, q: a.q }; v.used[`${v.round}-${a.c}-${a.q}`] = true;
      v.stage = q.dd ? 'dailydouble' : 'clue';
      ctx.setStake(q.value); ctx.fx(q.dd ? 'dailydouble' : 'reveal');
    },
    showClue(g, v) { if (v.cur) v.stage = 'clue'; },
    showAnswer(g, v, a, ctx) { if (v.cur) { v.stage = 'answer'; ctx.fx('reveal'); } },
    backToBoard(g, v) { v.stage = 'board'; v.cur = null; },
    unuse(g, v, a) { delete v.used[`${v.round}-${a.c}-${a.q}`]; },
    setRound(g, v, a) { if (g.rounds[a.round]) { v.round = a.round; v.stage = 'board'; v.cur = null; } },
    finalCategory(g, v, a, ctx) { if (g.final) { v.stage = 'final-category'; ctx.fx('dailydouble'); } },
    finalClue(g, v, a, ctx) { if (g.final) { v.stage = 'final-clue'; ctx.fx('reveal'); } },
    finalAnswer(g, v, a, ctx) { if (g.final) { v.stage = 'final-answer'; ctx.fx('reveal'); } },
  },
};

// ---------------------------------------------------------------- FAMILY FEUD
const feud = {
  label: 'Family Feud-style',
  parse(wb) {
    const rounds = []; let cur = null;
    for (const o of objects(findSheet(wb, 'Rounds', 'Survey', 'Surveys'))) {
      const rn = str(pick(o, 'Round')); const q = str(pick(o, 'Question', 'Survey'));
      if ((rn && (!cur || rn !== cur.id)) || (q && (!cur || q !== cur.question))) {
        cur = { id: rn || String(rounds.length + 1), question: q, multiplier: num(pick(o, 'Multiplier'), 1), answers: [] }; rounds.push(cur);
      }
      if (!cur) continue;
      if (q && !cur.question) cur.question = q;
      const ans = str(pick(o, 'Answer')); if (ans) cur.answers.push({ text: ans, points: num(pick(o, 'Points'), 0) });
    }
    rounds.forEach(r => r.answers.sort((a, b) => b.points - a.points));
    if (!rounds.length) throw new Error('No "Rounds" sheet with Round / Question / Answer / Points columns found.');
    return { rounds };
  },
  init: () => ({ round: 0, revealed: [], strikes: 0, pot: 0, showQuestion: true }),
  publicView(d, v) {
    const r = d.rounds[v.round];
    return { round: v.round, roundCount: d.rounds.length, question: v.showQuestion ? r.question : '', multiplier: r.multiplier, strikes: v.strikes, pot: v.pot,
      answers: r.answers.map((a, i) => v.revealed[i] ? { text: a.text, points: a.points, revealed: true } : { revealed: false }) };
  },
  actions: {
    reveal(g, v, a, ctx) {
      const r = g.rounds[v.round]; const ans = r.answers[a.i]; if (!ans || v.revealed[a.i]) return;
      v.revealed[a.i] = true; if (!a.noPoints) v.pot += ans.points * (r.multiplier || 1); ctx.fx('ding');
    },
    hide(g, v, a) { const r = g.rounds[v.round]; if (v.revealed[a.i]) { v.revealed[a.i] = false; v.pot = Math.max(0, v.pot - r.answers[a.i].points * (r.multiplier || 1)); } },
    revealAllNoPoints(g, v, a, ctx) { g.rounds[v.round].answers.forEach((_, i) => v.revealed[i] = true); ctx.fx('reveal'); },
    strike(g, v, a, ctx) { v.strikes = Math.min(3, v.strikes + 1); ctx.fx('strike', { count: v.strikes }); },
    clearStrikes(g, v) { v.strikes = 0; },
    toggleQuestion(g, v) { v.showQuestion = !v.showQuestion; },
    awardPot(g, v, a, ctx) { if (ctx.addScore(a.playerId, v.pot, 'Feud pot')) { v.pot = 0; ctx.fx('win'); } },
    setRound(g, v, a) { if (g.rounds[a.round]) Object.assign(v, feud.init(), { round: a.round }); },
  },
};

// ---------------------------------------------------------------- WHEEL
const DEFAULT_WEDGES = [
  [500, '#e63946'], [600, '#f4a261'], [700, '#2a9d8f'], [800, '#e9c46a'], ['BANKRUPT', '#111111'], [300, '#457b9d'], [900, '#8338ec'], [500, '#06d6a0'],
  [650, '#ff006e'], ['LOSE A TURN', '#ffffff'], [400, '#3a86ff'], [550, '#fb5607'], [2500, '#ffbe0b'], [350, '#2a9d8f'], [600, '#e63946'], [450, '#8338ec'],
  [700, '#06d6a0'], [300, '#fb5607'], [800, '#3a86ff'], [5000, '#c0c0c0'], [500, '#ff006e'], [900, '#f4a261'], [400, '#457b9d'], [1000, '#e9c46a'],
].map(([v, c]) => ({ label: String(v), value: typeof v === 'number' ? v : 0, color: c }));

function wheelRows(puzzle) {
  const words = puzzle.toUpperCase().split(/\s+/).filter(Boolean); const rows = [];
  let line = '';
  for (const w of words) {
    if (!line) line = w; else if ((line + ' ' + w).length <= 14) line += ' ' + w; else { rows.push(line); line = w; }
  }
  if (line) rows.push(line);
  return rows;
}
const wheel = {
  label: 'Wheel of Fortune-style',
  parse(wb) {
    const puzzles = objects(findSheet(wb, 'Puzzles')).map(o => ({ category: str(pick(o, 'Category')), puzzle: str(pick(o, 'Puzzle', 'Answer')).toUpperCase() })).filter(p => p.puzzle);
    if (!puzzles.length) throw new Error('No "Puzzles" sheet with Category / Puzzle columns found.');
    const bad = puzzles.find(p => wheelRows(p.puzzle).length > 4 || p.puzzle.split(/\s+/).some(w => w.length > 14));
    if (bad) throw new Error(`Puzzle too long for the 4-row board: "${bad.puzzle}" (max 4 rows of 14 letters, words up to 14).`);
    let wedges = objects(findSheet(wb, 'Wheel', 'Wedges')).map(o => ({ label: str(pick(o, 'Label')) || str(pick(o, 'Value')), value: num(pick(o, 'Value'), 0), color: str(pick(o, 'Color')) || '#3a86ff' })).filter(w => w.label);
    if (wedges.length < 2) wedges = DEFAULT_WEDGES;
    return { puzzles, wedges };
  },
  init: () => ({ puzzle: 0, guessed: [], solved: false, showWheel: false, spin: { rotation: 0, index: null, at: 0 } }),
  publicView(d, v) {
    const p = d.puzzles[v.puzzle];
    const rows = wheelRows(p.puzzle).map(line => [...line].map(ch => {
      if (ch === ' ') return { blank: true };
      if (!/[A-Z]/.test(ch)) return { ch, shown: true };
      const shown = v.solved || v.guessed.includes(ch); return shown ? { ch, shown: true } : { shown: false };
    }));
    return { puzzle: v.puzzle, puzzleCount: d.puzzles.length, category: p.category, rows, guessed: v.guessed, solved: v.solved, showWheel: !!v.showWheel,
      wedges: d.wedges.map(w => ({ label: w.label, color: w.color })), spin: v.spin, landed: v.spin.index != null && Date.now() - v.spin.at > 6000 ? d.wedges[v.spin.index].label : null };
  },
  actions: {
    guess(g, v, a, ctx) {
      const L = str(a.letter).toUpperCase(); if (!/^[A-Z]$/.test(L) || v.guessed.includes(L)) return;
      v.guessed.push(L); const count = [...g.puzzles[v.puzzle].puzzle].filter(c => c === L).length;
      ctx.fx(count ? 'ding' : 'buzzer', { count, letter: L }); ctx.note(`${L}: ${count} found`);
      return { count };
    },
    unguess(g, v, a) { v.guessed = v.guessed.filter(l => l !== str(a.letter).toUpperCase()); },
    solve(g, v, a, ctx) { v.solved = true; v.showWheel = false; ctx.fx('win'); },
    toggleWheel(g, v) { v.showWheel = !v.showWheel; },
    spin(g, v, a, ctx) {
      const n = g.wedges.length; const index = Math.floor(Math.random() * n);
      const seg = 360 / n; const jitter = (Math.random() - 0.5) * seg * 0.7;
      // wedge i centered at i*seg (clockwise from top); rotate wheel so it's under the top pointer
      const target = 360 - (index * seg) + jitter;
      const base = v.spin.rotation - (v.spin.rotation % 360) + 360 * 5;
      v.spin = { rotation: base + target, index, at: Date.now() };
      v.showWheel = true; const w = g.wedges[index]; ctx.fx('spin');
      ctx.later(6000, () => { ctx.setStake(w.value); ctx.note(`Wheel landed on ${w.label}`); ctx.fx(w.value ? 'ding' : 'buzzer'); });
    },
    setPuzzle(g, v, a) { if (g.puzzles[a.puzzle]) Object.assign(v, wheel.init(), { puzzle: a.puzzle, spin: { ...v.spin, index: null } }); },
  },
};

// ---------------------------------------------------------------- PRICE IS RIGHT
const price = {
  label: 'Price Is Right-style',
  parse(wb) {
    const items = objects(findSheet(wb, 'Items', 'Prizes')).map(o => ({ name: str(pick(o, 'Item', 'Name')), description: str(pick(o, 'Description')), price: num(pick(o, 'Price', 'Actual Price'), 0), image: str(pick(o, 'Image')) })).filter(i => i.name);
    if (!items.length) throw new Error('No "Items" sheet with Item / Description / Price / Image columns found.');
    return { items };
  },
  init: () => ({ item: 0, revealed: false }),
  publicView(d, v) {
    const it = d.items[v.item];
    return { item: v.item, itemCount: d.items.length, name: it.name, description: it.description, image: it.image, revealed: v.revealed, price: v.revealed ? it.price : null };
  },
  actions: {
    openBids(g, v, a, ctx) { v.revealed = false; ctx.openInput({ prompt: `Bid on: ${g.items[v.item].name}`, kind: 'number' }); ctx.fx('reveal'); },
    reveal(g, v, a, ctx) {
      v.revealed = true; const actual = g.items[v.item].price;
      const bids = ctx.responses(); let best = null;
      for (const [pid, val] of Object.entries(bids)) { const b = num(val, NaN); if (isNaN(b) || b > actual) continue; if (!best || b > best.b) best = { pid, b }; }
      ctx.input.revealed = true; ctx.input.closed = true;
      ctx.input.winners = best ? Object.entries(bids).filter(([, val]) => num(val, NaN) === best.b).map(([p]) => p) : [];
      ctx.fx(best ? 'win' : 'buzzer');
      return { winners: ctx.input.winners };
    },
    setItem(g, v, a) { if (g.items[a.item]) { v.item = a.item; v.revealed = false; } },
  },
};

// ---------------------------------------------------------------- LET'S MAKE A DEAL
const deal = {
  label: "Let's Make a Deal-style",
  parse(wb) {
    const deals = []; let cur = null;
    for (const o of objects(findSheet(wb, 'Deals'))) {
      const id = str(pick(o, 'Deal')) || (cur ? cur.id : '1');
      if (!cur || id !== cur.id) { cur = { id, title: '', prompt: '', cashOffer: 0, doors: [] }; deals.push(cur); }
      if (str(pick(o, 'Title'))) cur.title = str(pick(o, 'Title'));
      if (str(pick(o, 'Prompt'))) cur.prompt = str(pick(o, 'Prompt'));
      if (str(pick(o, 'Cash Offer'))) cur.cashOffer = num(pick(o, 'Cash Offer'));
      const prize = str(pick(o, 'Prize'));
      if (prize) cur.doors.push({ label: str(pick(o, 'Door', 'Door Label')) || `Door #${cur.doors.length + 1}`, prize, value: num(pick(o, 'Value'), 0), zonk: yes(pick(o, 'Zonk')), image: str(pick(o, 'Image')) });
    }
    if (!deals.length) throw new Error('No "Deals" sheet with Deal / Title / Door / Prize columns found.');
    return { deals };
  },
  init: () => ({ deal: 0, opened: [], selected: null, offerShown: false }),
  publicView(d, v) {
    const dl = d.deals[v.deal];
    return { deal: v.deal, dealCount: d.deals.length, title: dl.title, prompt: dl.prompt, selected: v.selected, offer: v.offerShown ? dl.cashOffer : null,
      doors: dl.doors.map((dr, i) => v.opened[i] ? { label: dr.label, opened: true, prize: dr.prize, value: dr.value, zonk: dr.zonk, image: dr.image } : { label: dr.label, opened: false }) };
  },
  actions: {
    select(g, v, a, ctx) { v.selected = v.selected === a.i ? null : a.i; ctx.fx('click'); },
    open(g, v, a, ctx) { const dr = g.deals[v.deal].doors[a.i]; if (!dr) return; v.opened[a.i] = true; ctx.fx(dr.zonk ? 'zonk' : 'win'); },
    close(g, v, a) { v.opened[a.i] = false; },
    toggleOffer(g, v, a, ctx) { v.offerShown = !v.offerShown; if (v.offerShown) ctx.fx('reveal'); },
    setDeal(g, v, a) { if (g.deals[a.deal]) Object.assign(v, deal.init(), { deal: a.deal }); },
  },
};

// ---------------------------------------------------------------- TRIVIA / GENERIC
const trivia = {
  label: 'Trivia / Quiz (generic)',
  parse(wb) {
    const questions = objects(findSheet(wb, 'Questions')).map(o => ({
      category: str(pick(o, 'Category')), question: str(pick(o, 'Question', 'Prompt')), answer: str(pick(o, 'Answer')),
      points: num(pick(o, 'Points', 'Value'), 100), image: str(pick(o, 'Image')),
      choices: ['A', 'B', 'C', 'D'].map(k => str(o[norm(k)])).filter(Boolean),
    })).filter(q => q.question);
    if (!questions.length) throw new Error('No "Questions" sheet with Question / Answer columns found.');
    return { questions };
  },
  init: () => ({ q: 0, stage: 'question', asked: [] }),
  // used by the wheel add-on in Category mode: jump to the next question of that category that hasn't been shown yet
  pickCategory(d, v, label, ctx) {
    const want = norm(label); v.asked ||= [];
    const i = d.questions.findIndex((q, i) => norm(q.category) === want && !v.asked.includes(i));
    if (i < 0) return false;
    v.q = i; v.stage = 'hidden'; ctx.setStake(d.questions[i].points); return true;
  },
  publicView(d, v) {
    const q = d.questions[v.q];
    return { q: v.q, count: d.questions.length, stage: v.stage, category: q.category, points: q.points, image: q.image,
      question: v.stage === 'hidden' ? '' : q.question, choices: v.stage === 'hidden' ? [] : q.choices, answer: v.stage === 'answer' ? q.answer : null };
  },
  actions: {
    setQuestion(g, v, a, ctx) { if (g.questions[a.q]) { v.q = a.q; v.stage = 'hidden'; if (!a.keepStake) ctx.setStake(g.questions[a.q].points); } },
    showQuestion(g, v, a, ctx) { v.stage = 'question'; (v.asked ||= []).includes(v.q) || v.asked.push(v.q); if (!a.keepStake) ctx.setStake(g.questions[v.q].points); ctx.fx('reveal'); },
    showAnswer(g, v, a, ctx) { v.stage = 'answer'; ctx.fx('reveal'); },
    openChoices(g, v, a, ctx) { const q = g.questions[v.q]; ctx.openInput({ prompt: q.question, kind: q.choices.length ? 'choice' : 'text', choices: q.choices.map((_, i) => 'ABCD'[i]) }); },
    awardCorrect(g, v, a, ctx) {
      const q = g.questions[v.q]; const correct = q.answer.trim().toLowerCase();
      const winners = [];
      for (const [pid, val] of Object.entries(ctx.responses())) {
        const s = String(val).trim().toLowerCase(); const idx = 'abcd'.indexOf(s);
        const match = s === correct || (idx >= 0 && q.choices[idx] && (q.choices[idx].toLowerCase() === correct || 'abcd'[idx] === correct));
        if (match) { winners.push(pid); ctx.addScore(pid, q.points, 'Trivia correct'); }
      }
      ctx.input.revealed = true; ctx.input.closed = true; ctx.input.winners = winners; ctx.fx(winners.length ? 'win' : 'buzzer');
      return { winners };
    },
  },
};

// ---------------------------------------------------------------- CUSTOM (a blank stage for add-ons: wheel, plinko, dice, phone answers, buzzers)
const custom = {
  label: 'Custom (build-your-own)',
  parse(wb) {
    const cards = objects(findSheet(wb, 'Cards', 'Prompts', 'Slides', 'Rounds')).map(o => ({ title: str(pick(o, 'Title', 'Heading', 'Round')), text: str(pick(o, 'Text', 'Prompt', 'Question', 'Description')), answer: str(pick(o, 'Answer', 'Host Note')), points: num(pick(o, 'Points', 'Value'), 0), image: str(pick(o, 'Image')) })).filter(c => c.title || c.text || c.image);
    return { cards };
  },
  init: () => ({ i: 0, shown: true, answer: false }),
  publicView(d, v) {
    const c = d.cards[v.i];
    return { i: v.i, count: d.cards.length, card: c && v.shown ? { title: c.title, text: c.text, image: c.image, points: c.points, answer: v.answer ? c.answer : null } : null };
  },
  actions: {
    setCard(g, v, a, ctx) { if (!g.cards[a.i]) return; v.i = a.i; v.shown = true; v.answer = false; if (g.cards[a.i].points) ctx.setStake(g.cards[a.i].points); ctx.fx('reveal'); },
    toggleCard(g, v) { v.shown = !v.shown; },
    toggleAnswer(g, v, a, ctx) { v.answer = !v.answer; if (v.answer) ctx.fx('reveal'); },
  },
};

const TYPES = { custom, jeopardy, feud, wheel, price, deal, trivia, ...require('./games2'), casino: require('./casino').casino };

function detectType(wb, info) {
  const t = norm(info.gametype || info.type);
  if (['custom', 'mashup', 'buildyourown', 'freeform', 'mix'].includes(t)) return Object.keys(wb).map(norm).includes('questions') ? 'trivia' : 'custom';
  const alias = { jeopardy: 'jeopardy', familyfeud: 'feud', feud: 'feud', wheel: 'wheel', wheeloffortune: 'wheel', priceisright: 'price', thepriceisright: 'price', price: 'price', letsmakeadeal: 'deal', deal: 'deal', trivia: 'trivia', quiz: 'trivia', generic: 'trivia',
    millionaire: 'millionaire', whowantstobeamillionaire: 'millionaire', weakestlink: 'weakest', theweakestlink: 'weakest', dealornodeal: 'dond', dond: 'dond',
    plinko: 'plinko', namethattune: 'tune', tune: 'tune', pyramid: 'pyramid', password: 'pyramid', pyramidpassword: 'pyramid', '100000pyramid': 'pyramid',
    newlywed: 'newlywed', newlywedgame: 'newlywed', thenewlywedgame: 'newlywed', couples: 'newlywed', mindmeld: 'mindmeld', medium: 'mindmeld', matchtheword: 'mindmeld', casino: 'casino', casinonight: 'casino', minigames: 'casino', mockcasino: 'casino' };
  if (alias[t]) return alias[t];
  const names = Object.keys(wb).map(norm);
  if (names.includes('games')) return 'casino';
  if (names.includes('ladder')) return 'millionaire';
  if (names.includes('chain')) return 'weakest';
  if (names.includes('slots')) return 'plinko';
  if (names.includes('songs')) return 'tune';
  if (names.includes('starters')) return 'mindmeld';
  if (names.includes('categories')) return 'pyramid';
  if (names.includes('values') || names.includes('cases')) return 'dond';
  if (names.some(n => n.startsWith('round') && n !== 'rounds')) return 'jeopardy';
  if (names.includes('rounds')) return 'feud';
  if (names.includes('puzzles')) return 'wheel';
  if (names.includes('items')) return 'price';
  if (names.includes('deals')) return 'deal';
  if (names.includes('questions')) return 'trivia';
  throw new Error('Could not tell what kind of game this is. Add a "Show" sheet with "Game Type" set to one of: Jeopardy, Family Feud, Wheel of Fortune, Price is Right, Lets Make a Deal, Trivia, Millionaire, Weakest Link, Deal or No Deal, Plinko, Name That Tune, Pyramid, Password, Newlywed, Mind Meld, Casino, Custom.');
}

// Image / audio files named in the workbook that aren't in the media folder (so you find out before the show, not during)
function mediaRefs(data) {
  const out = new Set();
  (function walk(o) {
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === 'string' && (k === 'image' || k === 'file') && v && !/^(https?:|data:)/i.test(v)) out.add(v);
      else if (typeof v === 'object') walk(v);
    }
  })(data);
  return [...out];
}

// overrides: Show-sheet settings supplied from a Lineup row (game type, title, …) — they win over the workbook's own Show sheet
function loadWorkbook(wb, fileName, overrides = {}) {
  const info = { ...readShowSheet(wb), ...overrides };
  const type = detectType(wb, info);
  const data = TYPES[type].parse(wb, info);
  return { type, label: TYPES[type].label, file: fileName, title: info.title || fileName.replace(/\.xlsx$/i, ''), subtitle: info.subtitle || '', accent: info.accentcolor || info.accent || '', theme: info.theme || '',
    data, addons: parseAddons(wb, info, type), media: mediaRefs(data) };
}

module.exports = { TYPES, loadWorkbook };
