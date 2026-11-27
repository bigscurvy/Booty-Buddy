// More game types: Millionaire, Weakest Link, Deal or No Deal, Plinko, Name That Tune, Pyramid/Password, Newlywed, Mind Meld
'use strict';

const { norm, str, num, yes, findSheet, objects, pick } = require('./util');
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const numList = (s, d) => { const l = str(s).split(/[,;\s]+/).map(Number).filter(n => !isNaN(n) && n > 0); return l.length ? l : d; };
const LETTERS = ['A', 'B', 'C', 'D'];
function answerIndex(q) {
  const a = str(q.answer).toUpperCase();
  if (/^[A-D]$/.test(a)) return LETTERS.indexOf(a);
  return q.choices.findIndex(c => c.toLowerCase() === str(q.answer).toLowerCase());
}

// ============================================================ WHO WANTS TO BE A MILLIONAIRE
const DEFAULT_LADDER = [100, 200, 300, 500, 1000, 2000, 4000, 8000, 16000, 32000, 64000, 125000, 250000, 500000, 1000000].map((v, i) => ({ value: v, safe: i === 4 || i === 9 }));
const millionaire = {
  label: 'Who Wants to Be a Millionaire-style',
  parse(wb) {
    let ladder = objects(findSheet(wb, 'Ladder')).map(o => ({ level: num(pick(o, 'Level'), 0), value: num(pick(o, 'Value', 'Amount')), safe: yes(pick(o, 'Safe Haven', 'Safe')) })).filter(l => l.value > 0);
    if (ladder.some(l => l.level)) ladder.sort((a, b) => a.level - b.level);
    ladder = ladder.length ? ladder.map(({ value, safe }) => ({ value, safe })) : DEFAULT_LADDER;
    let auto = 1;
    const questions = objects(findSheet(wb, 'Questions')).map(o => {
      const q = { level: num(pick(o, 'Level'), 0) || auto, question: str(pick(o, 'Question')), choices: LETTERS.map(k => str(o[norm(k)])), answer: str(pick(o, 'Answer')) };
      auto = q.level + 1; return q;
    }).filter(q => q.question);
    const bad = questions.find(q => q.choices.some(c => !c) || answerIndex(q) < 0);
    if (bad) throw new Error(`Millionaire question needs all four choices A-D and an Answer that is a letter or matches a choice: "${bad.question}"`);
    if (!questions.length) throw new Error('No "Questions" sheet with Level / Question / A / B / C / D / Answer columns found.');
    return { ladder, questions };
  },
  init: () => ({ contestant: null, level: 0, used: [], cur: null, shown: 0, locked: null, result: null, removed: [], lifelines: { fifty: true, audience: true, phone: true }, audience: null, finished: false, walked: false }),
  amounts(d, v) {
    const cleared = v.result === 'correct' ? v.level + 1 : v.level;
    const banked = cleared > 0 ? d.ladder[cleared - 1].value : 0;
    let guaranteed = 0; for (let i = 0; i < cleared; i++) if (d.ladder[i].safe) guaranteed = d.ladder[i].value;
    const winnings = v.finished ? (v.result === 'wrong' ? guaranteed : banked) : null;
    return { banked, guaranteed, winnings };
  },
  publicView(d, v, vc) {
    const q = v.cur != null ? d.questions[v.cur] : null;
    return {
      ladder: d.ladder, level: v.level, contestant: v.contestant, contestantName: vc.players.find(p => p.id === v.contestant)?.name || '',
      question: q ? q.question : null, choices: q ? q.choices.map((c, i) => i < v.shown && !v.removed.includes(i) ? c : '') : [],
      shown: v.shown, removed: v.removed, locked: v.locked, result: v.result, correct: v.result && q ? answerIndex(q) : null,
      lifelines: v.lifelines, audience: v.audience, finished: v.finished, walked: v.walked, ...millionaire.amounts(d, v),
    };
  },
  actions: {
    setContestant(d, v, a, ctx) { Object.assign(v, millionaire.init(), { contestant: a.pid, used: v.used }); ctx.note(`${ctx.playerName(a.pid)} is in the hot seat`); },
    nextQuestion(d, v, a, ctx) {
      if (v.finished) throw new Error('This contestant is finished — pick the next contestant');
      if (v.result === 'correct') { v.level++; }
      if (v.level >= d.ladder.length) { v.finished = true; v.result = 'correct'; v.level = d.ladder.length - 1; return; }
      const lvl = v.level + 1;
      let idx = d.questions.findIndex((q, i) => q.level === lvl && !v.used.includes(i));
      if (idx < 0) idx = d.questions.findIndex((q, i) => !v.used.includes(i));
      if (idx < 0) throw new Error('Out of questions — add more rows to the Questions sheet');
      v.used.push(idx); Object.assign(v, { cur: idx, shown: 0, locked: null, result: null, removed: [], audience: null });
      ctx.setStake(d.ladder[v.level].value); ctx.fx('reveal');
    },
    showChoice(d, v, a, ctx) { if (v.cur != null && v.shown < 4) { v.shown++; ctx.fx('click'); } },
    showAllChoices(d, v, a, ctx) { if (v.cur != null) { v.shown = 4; ctx.fx('reveal'); } },
    lock(d, v, a, ctx) { if (v.cur == null || v.result) return; v.locked = a.i; v.shown = 4; ctx.fx('dailydouble'); },
    reveal(d, v, a, ctx) {
      if (v.cur == null || v.locked == null || v.result) return;
      const ok = v.locked === answerIndex(d.questions[v.cur]);
      v.result = ok ? 'correct' : 'wrong'; ctx.stopTimer();
      if (!ok) { v.finished = true; ctx.fx('wrong'); }
      else { ctx.fx(v.level === d.ladder.length - 1 ? 'win' : 'correct'); if (v.level === d.ladder.length - 1) v.finished = true; }
    },
    fifty(d, v, a, ctx) {
      if (!v.lifelines.fifty || v.cur == null) return;
      const ans = answerIndex(d.questions[v.cur]);
      v.removed = shuffle([0, 1, 2, 3].filter(i => i !== ans)).slice(0, 2); v.lifelines.fifty = false; v.shown = 4; ctx.fx('reveal');
    },
    audience(d, v, a, ctx) {
      if (!v.lifelines.audience || v.cur == null) return;
      v.lifelines.audience = false; v.shown = 4;
      ctx.openInput({ prompt: 'Ask the Audience: which answer is right?', kind: 'choice', choices: LETTERS.filter((_, i) => !v.removed.includes(i)), eligible: ctx.players().map(p => p.id).filter(id => id !== v.contestant) });
    },
    audienceShow(d, v, a, ctx) {
      const counts = [0, 0, 0, 0]; let total = 0;
      for (const val of Object.values(ctx.responses())) { const i = LETTERS.indexOf(String(val).toUpperCase()); if (i >= 0) { counts[i]++; total++; } }
      v.audience = counts.map(c => total ? Math.round(c * 100 / total) : 0); ctx.hideInput(); ctx.fx('reveal');
    },
    phone(d, v, a, ctx) { if (!v.lifelines.phone) return; v.lifelines.phone = false; ctx.startTimer(+a.seconds || 30); },
    walkAway(d, v, a, ctx) { if (v.result === 'wrong') return; v.finished = true; v.walked = true; if (v.result !== 'correct') v.result = null; ctx.fx('win'); },
    award(d, v, a, ctx) {
      if (!v.finished || v.awarded) throw new Error(v.awarded ? 'Already awarded' : 'Finish the game first (wrong answer, walk away, or top prize)');
      const w = millionaire.amounts(d, v).winnings; if (v.contestant && w) ctx.addScore(v.contestant, w, 'Millionaire winnings'); v.awarded = true;
    },
    resetLadder(d, v) { Object.assign(v, millionaire.init(), { contestant: v.contestant, used: v.used }); },
  },
};

// ============================================================ THE WEAKEST LINK
const weakest = {
  label: 'Weakest Link-style',
  parse(wb) {
    const questions = objects(findSheet(wb, 'Questions')).map(o => ({ question: str(pick(o, 'Question')), answer: str(pick(o, 'Answer')), category: str(pick(o, 'Category')) })).filter(q => q.question);
    if (!questions.length) throw new Error('No "Questions" sheet with Question / Answer columns found.');
    const chain = objects(findSheet(wb, 'Chain')).map(o => num(pick(o, 'Value', 'Amount'))).filter(n => n > 0);
    const rounds = objects(findSheet(wb, 'Rounds')).map(o => num(pick(o, 'Seconds', 'Time'))).filter(n => n > 0);
    return { questions, chain: chain.length ? chain : [20, 50, 100, 200, 300, 450, 600, 800, 1000], rounds: rounds.length ? rounds : [180, 170, 160, 150, 140, 130, 120, 90] };
  },
  init: () => ({ round: 0, chain: 0, bank: 0, total: 0, q: 0, turn: null, running: false, ended: false, out: [], stats: {}, showQuestion: false }),
  active: (v, ctx) => ctx.players().filter(p => !v.out.includes(p.id)).map(p => p.id),
  advanceTurn(v, ctx) { const act = weakest.active(v, ctx); if (!act.length) return; const i = act.indexOf(v.turn); v.turn = act[(i + 1) % act.length]; },
  stat(v, pid) { return (v.stats[pid] ||= { correct: 0, wrong: 0, banked: 0 }); },
  endRound(d, v, ctx) { if (!v.running) return; v.running = false; v.ended = true; v.total += v.bank; ctx.stopTimer(); ctx.fx('timeup'); ctx.note(`Round ${v.round + 1} over — banked ${v.bank}`); },
  publicView(d, v, vc) {
    const name = id => vc.players.find(p => p.id === id)?.name || '?';
    const q = d.questions[v.q % d.questions.length];
    const act = vc.players.filter(p => !v.out.includes(p.id));
    let strongest = null, weakestP = null;
    if (v.ended) {
      const ranked = act.map(p => ({ id: p.id, s: weakest.stat(v, p.id) })).sort((a, b) => (b.s.correct - b.s.wrong * 0.5 + b.s.banked / 1000) - (a.s.correct - a.s.wrong * 0.5 + a.s.banked / 1000));
      strongest = ranked[0]?.id || null; weakestP = ranked[ranked.length - 1]?.id || null;
    }
    return { chain: d.chain, step: v.chain, bank: v.bank, total: v.total, round: v.round, roundCount: d.rounds.length, seconds: d.rounds[v.round] || d.rounds[d.rounds.length - 1],
      running: v.running, ended: v.ended, turn: v.turn, turnName: v.turn ? name(v.turn) : '', question: v.showQuestion && v.running ? q.question : null,
      out: v.out, stats: v.ended ? v.stats : {}, strongest, weakest: weakestP, activeCount: act.length };
  },
  actions: {
    startRound(d, v, a, ctx) {
      const act = weakest.active(v, ctx); if (!act.length) throw new Error('Add players first');
      Object.assign(v, { chain: 0, bank: 0, running: true, ended: false, stats: {} });
      if (!act.includes(v.turn)) v.turn = act[0];
      ctx.startTimer(d.rounds[v.round] || d.rounds[d.rounds.length - 1]); ctx.hideInput(); ctx.fx('reveal');
    },
    correct(d, v, a, ctx) {
      if (!v.running) return; weakest.stat(v, v.turn).correct++;
      v.chain = Math.min(v.chain + 1, d.chain.length); ctx.fx('correct');
      if (v.chain === d.chain.length) { v.bank = Math.min(v.bank + d.chain[d.chain.length - 1], d.chain[d.chain.length - 1]); weakest.stat(v, v.turn).banked += d.chain[d.chain.length - 1]; v.chain = 0; weakest.endRound(d, v, ctx); ctx.fx('win'); return; }
      v.q++; weakest.advanceTurn(v, ctx);
    },
    wrong(d, v, a, ctx) { if (!v.running) return; weakest.stat(v, v.turn).wrong++; v.chain = 0; v.q++; weakest.advanceTurn(v, ctx); ctx.fx('wrong'); },
    bank(d, v, a, ctx) {
      if (!v.running || !v.chain) return;
      const top = d.chain[d.chain.length - 1]; const amt = Math.min(d.chain[v.chain - 1], top - v.bank);
      v.bank += amt; weakest.stat(v, v.turn).banked += amt; v.chain = 0; ctx.fx('ding');
      if (v.bank >= top) weakest.endRound(d, v, ctx);
    },
    skipQuestion(d, v) { v.q++; },
    toggleQuestion(d, v) { v.showQuestion = !v.showQuestion; },
    setTurn(d, v, a) { v.turn = a.pid; },
    endRound(d, v, a, ctx) { weakest.endRound(d, v, ctx); },
    openVote(d, v, a, ctx) {
      const act = weakest.active(v, ctx);
      ctx.openInput({ prompt: 'Vote off the Weakest Link', kind: 'choice', choices: act.map(ctx.playerName), eligible: act });
    },
    eliminate(d, v, a, ctx) { if (!v.out.includes(a.pid)) v.out.push(a.pid); if (v.turn === a.pid) weakest.advanceTurn(v, ctx); v.round = Math.min(v.round + 1, d.rounds.length - 1); v.ended = false; ctx.hideInput(); ctx.fx('strike', { count: 1 }); },
    unEliminate(d, v, a) { v.out = v.out.filter(id => id !== a.pid); },
    setRound(d, v, a) { v.round = Math.max(0, Math.min(+a.round || 0, d.rounds.length - 1)); },
  },
  onTimeUp(d, v, ctx) { weakest.endRound(d, v, ctx); },
};

// ============================================================ DEAL OR NO DEAL
const DEFAULT_CASES = [0.01, 1, 5, 10, 25, 50, 75, 100, 200, 300, 400, 500, 750, 1000, 5000, 10000, 25000, 50000, 75000, 100000, 200000, 300000, 400000, 500000, 750000, 1000000];
const dond = {
  label: 'Deal or No Deal-style',
  parse(wb) {
    let amounts = objects(findSheet(wb, 'Values', 'Cases', 'Amounts')).map(o => num(pick(o, 'Amount', 'Value'), NaN)).filter(n => !isNaN(n));
    if (amounts.length < 4) amounts = DEFAULT_CASES;
    amounts.sort((a, b) => a - b);
    let rounds = objects(findSheet(wb, 'Rounds')).map(o => ({ open: num(pick(o, 'Cases To Open', 'Open'), 1), pct: num(pick(o, 'Banker Percent', 'Percent'), 50) })).filter(r => r.open > 0);
    if (!rounds.length) rounds = [6, 5, 4, 3, 2, 1, 1, 1, 1].map((open, i) => ({ open, pct: [12, 22, 33, 45, 58, 70, 80, 88, 95][i] }));
    return { amounts, rounds };
  },
  init: d => ({ contents: shuffle(d.amounts), contestant: null, mine: null, opened: [], round: 0, toOpen: d.rounds[0].open, offer: null, offers: [], dealt: null, finished: false, swapped: false }),
  remaining: (d, v) => v.contents.filter((_, i) => !v.opened.includes(i)),
  publicView(d, v, vc) {
    const openedAmts = v.opened.map(i => v.contents[i]);
    const counts = {}; openedAmts.forEach(a => counts[a] = (counts[a] || 0) + 1);
    const board = d.amounts.map(a => { const gone = counts[a] > 0; if (gone) counts[a]--; return { amount: a, gone }; });
    const unopenedOthers = v.contents.map((_, i) => i).filter(i => i !== v.mine && !v.opened.includes(i));
    return { caseCount: v.contents.length, mine: v.mine, opened: Object.fromEntries(v.opened.map(i => [i, v.contents[i]])), board, round: v.round, toOpen: v.toOpen,
      offer: v.offer, offers: v.offers, dealt: v.dealt, finished: v.finished, mineAmount: v.finished ? v.contents[v.mine] : null, finalTwo: v.mine != null && unopenedOthers.length === 1 && !v.finished,
      contestantName: vc.players.find(p => p.id === v.contestant)?.name || '' };
  },
  actions: {
    setContestant(d, v, a) { v.contestant = a.pid; },
    pickMine(d, v, a, ctx) { if (v.mine != null || v.opened.length) throw new Error('Case already chosen'); v.mine = +a.i; ctx.fx('click'); },
    open(d, v, a, ctx) {
      const i = +a.i; if (v.mine == null) throw new Error('Pick the contestant\'s own case first');
      if (i === v.mine || v.opened.includes(i) || v.finished || v.offer != null) return;
      if (v.toOpen <= 0) throw new Error('Call the banker first');
      v.opened.push(i); v.toOpen--;
      const amt = v.contents[i]; const median = d.amounts[Math.floor(d.amounts.length / 2)];
      ctx.fx(amt >= median ? 'wrong' : 'ding', { count: 1 });
      if (v.toOpen === 0) ctx.note('Round complete — call the banker');
    },
    callBanker(d, v, a, ctx) {
      const rem = dond.remaining(d, v); const avg = rem.reduce((s, x) => s + x, 0) / rem.length;
      const pct = (d.rounds[v.round] || d.rounds[d.rounds.length - 1]).pct;
      const raw = avg * pct / 100; const step = raw >= 10000 ? 1000 : raw >= 1000 ? 100 : raw >= 100 ? 10 : 1;
      v.offer = Math.max(1, Math.round(raw / step) * step); ctx.fx('dailydouble');
    },
    setOffer(d, v, a, ctx) { v.offer = Math.max(0, +a.amount || 0); ctx.fx('dailydouble'); },
    deal(d, v, a, ctx) { if (v.offer == null) return; v.dealt = v.offer; v.finished = true; ctx.fx('win'); },
    noDeal(d, v, a, ctx) {
      if (v.offer == null) return; v.offers.push(v.offer); v.offer = null; v.round++;
      const left = v.contents.length - v.opened.length - 1;
      v.toOpen = Math.min((d.rounds[v.round] || d.rounds[d.rounds.length - 1]).open, Math.max(0, left - 1));
      ctx.fx('buzzer');
    },
    swap(d, v, a, ctx) {
      const other = v.contents.map((_, i) => i).find(i => i !== v.mine && !v.opened.includes(i));
      if (other == null) return; v.opened.push(v.mine); v.mine = other; v.opened = v.opened.filter(i => i !== other); v.swapped = true; ctx.fx('click');
    },
    revealMine(d, v, a, ctx) {
      if (v.mine == null) return;
      const other = v.contents.map((_, i) => i).filter(i => i !== v.mine && !v.opened.includes(i));
      v.opened.push(...other); v.finished = true; ctx.fx('win');
    },
    award(d, v, a, ctx) {
      if (!v.finished || v.awarded) throw new Error(v.awarded ? 'Already awarded' : 'Finish the game first');
      const amt = v.dealt ?? v.contents[v.mine]; if (v.contestant) ctx.addScore(v.contestant, Math.round(amt), v.dealt != null ? 'Deal' : 'Case'); v.awarded = true;
    },
    phoneVote(d, v, a, ctx) { ctx.openInput({ prompt: `Offer: $${(v.offer || 0).toLocaleString()} — Deal or No Deal?`, kind: 'choice', choices: ['DEAL', 'NO DEAL'] }); },
  },
};

// ============================================================ PLINKO
const plinko = {
  label: 'Plinko-style',
  parse(wb, info) {
    let slots = objects(findSheet(wb, 'Slots')).map(o => ({ value: num(pick(o, 'Value', 'Amount'), 0), label: str(pick(o, 'Label')), color: str(pick(o, 'Color')) }));
    if (slots.length < 3) slots = [100, 500, 1000, 0, 10000, 0, 1000, 500, 100].map(v => ({ value: v, label: '', color: '' }));
    slots.forEach(s => { if (!s.label) s.label = s.value ? '$' + s.value.toLocaleString() : '$0'; });
    const rows = Math.max(4, Math.min(20, num(info.rows, 12)));
    return { slots, rows: rows % 2 ? rows + 1 : rows, chips: Math.max(1, num(info.chips, 5)) };
  },
  init: () => ({ contestant: null, drop: null, total: 0, dropsUsed: 0, history: [] }),
  duration: d => d.rows * 380 + 700,
  publicView(d, v, vc) {
    const landed = v.drop && vc.now - v.drop.at > plinko.duration(d);
    return { slots: d.slots.map(s => ({ label: s.label, color: s.color, value: s.value })), rows: d.rows, chips: d.chips, drop: v.drop, landed: !!landed, duration: plinko.duration(d),
      total: v.total, chipsLeft: Math.max(0, d.chips - v.dropsUsed), history: v.history.slice(-8), contestantName: vc.players.find(p => p.id === v.contestant)?.name || '' };
  },
  actions: {
    setContestant(d, v, a) { Object.assign(v, plinko.init(), { contestant: a.pid }); },
    drop(d, v, a, ctx) {
      if (v.drop && Date.now() - v.drop.at < plinko.duration(d)) throw new Error('Chip still dropping');
      const n = d.slots.length; const pickI = Math.max(0, Math.min(n - 1, +a.pick || 0));
      let x = pickI + 0.5; const path = [x];
      for (let r = 0; r < d.rows; r++) { x += Math.random() < 0.5 ? -0.5 : 0.5; if (x < 0.5) x = 1; if (x > n - 0.5) x = n - 1; path.push(x); }
      const slot = Math.floor(path[path.length - 1]);
      v.drop = { pick: pickI, path, slot, at: Date.now(), id: Math.random().toString(36).slice(2) }; v.dropsUsed++;
      ctx.fx('click');
      ctx.later(plinko.duration(d), () => {
        const val = d.slots[slot].value; v.total += val; v.history.push({ slot, value: val }); ctx.setStake(val);
        ctx.fx(val >= Math.max(...d.slots.map(s => s.value)) ? 'win' : val > 0 ? 'ding' : 'zonk', { count: 1 }); ctx.note(`Landed in ${d.slots[slot].label}`);
      });
    },
    award(d, v, a, ctx) { if (v.contestant && v.total) { ctx.addScore(v.contestant, v.total, 'Plinko'); v.total = 0; } },
    resetChips(d, v) { v.dropsUsed = 0; v.total = 0; v.history = []; },
    addChip(d, v) { v.dropsUsed = Math.max(0, v.dropsUsed - 1); },
  },
};

// ============================================================ NAME THAT TUNE
const tune = {
  label: 'Name That Tune-style',
  parse(wb, info) {
    const songs = objects(findSheet(wb, 'Songs')).map(o => ({ title: str(pick(o, 'Title', 'Song')), artist: str(pick(o, 'Artist')), file: str(pick(o, 'File', 'Audio')),
      start: num(pick(o, 'Start', 'Start Seconds'), 0), seconds: num(pick(o, 'Seconds', 'Clip Seconds'), 10), points: num(pick(o, 'Points'), 100), category: str(pick(o, 'Category')), image: str(pick(o, 'Image')) })).filter(s => s.title);
    if (!songs.length) throw new Error('No "Songs" sheet with Title / Artist / File / Start / Seconds columns found.');
    const po = norm(info.playon || 'obs'); const playOn = po.includes('both') ? 'both' : po.includes('phone') ? 'phones' : 'obs';
    return { songs, playOn };
  },
  init: d => ({ song: 0, clip: null, playing: false, revealed: false, playOn: d.playOn || 'obs' }),
  publicView(d, v) {
    const s = d.songs[v.song];
    return { song: v.song, count: d.songs.length, category: s.category, points: s.points, playing: v.playing, clip: v.playing ? v.clip : null, playOn: v.playOn,
      revealed: v.revealed, title: v.revealed ? s.title : null, artist: v.revealed ? s.artist : null, image: v.revealed ? s.image : null };
  },
  stop(v, ctx) { if (v.playing) { v.playing = false; ctx.fx('tune-stop'); } clearTimeout(v._t); },
  actions: {
    setSong(d, v, a, ctx) { tune.stop(v, ctx); if (d.songs[a.song]) { v.song = a.song; v.revealed = false; ctx.setStake(d.songs[a.song].points); } },
    play(d, v, a, ctx) {
      const s = d.songs[v.song]; if (!s.file) throw new Error('This song has no File in the Excel sheet');
      tune.stop(v, ctx);
      const seconds = +a.seconds || s.seconds;
      v.clip = { src: ctx.mediaToken(s.file), start: s.start, seconds, at: Date.now(), id: Math.random().toString(36).slice(2) };
      v.playing = true; ctx.setStake(s.points); ctx.fx('tune-play', { ...v.clip, playOn: v.playOn });
      const id = v.clip.id;
      ctx.later(seconds * 1000 + 300, () => { if (v.clip?.id === id && v.playing) { v.playing = false; ctx.fx('tune-stop'); } });
    },
    stop(d, v, a, ctx) { tune.stop(v, ctx); },
    reveal(d, v, a, ctx) { tune.stop(v, ctx); v.revealed = true; ctx.fx('reveal'); },
    playFull(d, v, a, ctx) { tune.actions.play(d, v, { seconds: 600 }, ctx); },
    setPlayOn(d, v, a) { if (['obs', 'phones', 'both'].includes(a.where)) v.playOn = a.where; },
    collectBids(d, v, a, ctx) { ctx.openInput({ prompt: 'I can name that tune in ___ seconds', kind: 'number' }); },
  },
  onBuzz(d, v, ctx) { tune.stop(v, ctx); },
};

// ============================================================ PYRAMID / PASSWORD
const pyramid = {
  label: 'Pyramid / Password-style',
  parse(wb, info) {
    const cats = [];
    for (const o of objects(findSheet(wb, 'Categories', 'Words'))) {
      const name = str(pick(o, 'Category')); const word = str(pick(o, 'Word'));
      let c = name ? cats.find(c => c.name === name) : cats[cats.length - 1];
      if (!c && name) cats.push(c = { name, hint: '', words: [] });
      if (!c) continue;
      if (str(pick(o, 'Hint'))) c.hint = str(pick(o, 'Hint'));
      if (word) c.words.push(word);
      for (let k = 1; k <= 12; k++) { const w = str(o['word' + k]); if (w) c.words.push(w); }
    }
    const good = cats.filter(c => c.words.length);
    if (!good.length) throw new Error('No "Categories" sheet with Category / Word columns found.');
    const password = norm(info.mode).includes('password');
    return { categories: good, seconds: num(info.seconds, 30), password, startPoints: num(info.passwordstartpoints || info.startpoints, 10), pointsPerWord: num(info.pointsperword, password ? 0 : 1) };
  },
  init: () => ({ cat: null, used: [], queue: [], got: [], passed: 0, running: false, done: false, team: null, giver: null, value: 0, results: [] }),
  current: v => v.queue[0] || null,
  finish(d, v, ctx) { if (!v.running && v.done) return; v.running = false; v.done = true; ctx.stopTimer(); v.results.push({ team: v.team, cat: v.cat, got: v.got.length }); ctx.fx('timeup'); },
  publicView(d, v, vc) {
    const team = vc.teams.find(t => t.id === v.team);
    const c = v.cat != null ? d.categories[v.cat] : null;
    return { password: d.password, seconds: d.seconds, categories: d.categories.map((c, i) => ({ name: c.name, used: v.used.includes(i), count: c.words.length })), cat: v.cat, catName: c?.name || '', hint: c?.hint || '',
      running: v.running, done: v.done, got: v.got.length, total: c ? c.words.length : 0, words: v.done && c ? c.words.map(w => ({ w, got: v.got.includes(w) })) : null,
      teamName: team?.name || '', giverName: vc.players.find(p => p.id === v.giver)?.name || '', value: v.value, results: v.results.slice(-6), lastGot: v.lastGot || null };
  },
  privateView(d, v, pid, vc) {
    if (v.giver !== pid || v.cat == null) {
      const team = vc.teams.find(t => t.id === v.team);
      return team && team.members.includes(pid) && v.cat != null ? { role: 'guesser' } : null;
    }
    return { role: 'giver', word: (v.running || d.password) && !v.done ? pyramid.current(v) : null, left: v.queue.length, running: v.running, password: d.password, value: v.value };
  },
  actions: {
    setTeam(d, v, a, ctx) {
      const team = ctx.teams().find(t => t.id === a.teamId); if (!team) throw new Error('Pick a team (make teams in the Teams card)');
      v.team = team.id; v.giver = a.giver && team.members.includes(a.giver) ? a.giver : team.members[0] || null;
    },
    setGiver(d, v, a) { v.giver = a.pid; },
    selectCategory(d, v, a, ctx) {
      const c = d.categories[a.i]; if (!c) return; ctx.stopTimer();
      Object.assign(v, { cat: +a.i, queue: [...c.words], got: [], passed: 0, running: false, done: false, value: d.startPoints, lastGot: null });
      if (!v.used.includes(+a.i)) v.used.push(+a.i); ctx.fx('reveal');
    },
    start(d, v, a, ctx) { if (v.cat == null) throw new Error('Pick a category'); v.running = true; v.done = false; if (!d.password) ctx.startTimer(d.seconds); ctx.fx('timer-start'); },
    correct(d, v, a, ctx) {
      if (v.cat == null || v.done || (!v.running && !d.password)) return;
      const w = v.queue.shift(); v.got.push(w); v.lastGot = w; ctx.fx('ding', { count: 1 });
      if (d.password) { const team = ctx.teams().find(t => t.id === v.team); if (team) team.members.filter(m => m !== v.giver).forEach(m => ctx.addScore(m, v.value, 'Password')); if (team && v.giver) ctx.addScore(v.giver, v.value, 'Password'); v.value = d.startPoints; }
      if (!v.queue.length) { pyramid.finish(d, v, ctx); if (!d.password && v.got.length === d.categories[v.cat].words.length) ctx.fx('win'); }
    },
    pass(d, v, a, ctx) { if (v.cat == null || v.done || v.queue.length < 1) return; v.queue.push(v.queue.shift()); v.passed++; ctx.fx('click'); },
    wrongGuess(d, v, a, ctx) { if (!d.password) return; v.value = Math.max(1, v.value - 1); ctx.fx('buzzer'); },
    stop(d, v, a, ctx) { pyramid.finish(d, v, ctx); },
    awardTeam(d, v, a, ctx) {
      const team = ctx.teams().find(t => t.id === v.team); if (!team) throw new Error('No team selected');
      const pts = +a.points || v.got.length * (d.pointsPerWord || 1); team.members.forEach(m => ctx.addScore(m, pts, 'Pyramid'));
    },
  },
  playerActions: {
    correct(d, v, a, ctx, pid) { if (pid !== v.giver) throw new Error('Only the clue-giver can do that'); pyramid.actions.correct(d, v, a, ctx); },
    pass(d, v, a, ctx, pid) { if (pid !== v.giver) throw new Error('Only the clue-giver can do that'); pyramid.actions.pass(d, v, a, ctx); },
  },
  onTimeUp(d, v, ctx) { if (v.running) pyramid.finish(d, v, ctx); },
};

// ============================================================ NEWLYWED / COUPLES
const matchNorm = s => { let t = String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''); if (t.length > 3 && t.endsWith('s')) t = t.slice(0, -1); return t; };
const newlywed = {
  label: 'Newlywed / Couples-style',
  parse(wb) {
    const questions = objects(findSheet(wb, 'Questions')).map(o => ({ question: str(pick(o, 'Question')), promptA: str(pick(o, 'Prompt A', 'Partner 1 Prompt')), promptB: str(pick(o, 'Prompt B', 'Partner 2 Prompt')), points: num(pick(o, 'Points'), 10), round: str(pick(o, 'Round')) })).filter(q => q.question);
    if (!questions.length) throw new Error('No "Questions" sheet with Question / Points columns found.');
    return { questions };
  },
  init: () => ({ q: 0, stage: 'hidden', revealed: [], match: {}, awarded: {} }),
  publicView(d, v, vc) {
    const q = d.questions[v.q]; const inp = vc.input;
    const teams = vc.teams.map(t => {
      const shown = v.revealed.includes(t.id);
      return { id: t.id, name: t.name, members: t.members.map(m => ({ name: vc.players.find(p => p.id === m)?.name || '?', answer: shown ? (inp.responses[m] ?? '—') : null, locked: m in inp.responses })), revealed: shown, match: shown ? !!v.match[t.id] : null };
    });
    return { q: v.q, count: d.questions.length, stage: v.stage, question: v.stage === 'hidden' ? null : q.question, points: q.points, round: q.round, teams };
  },
  privateView(d, v, pid, vc) {
    const q = d.questions[v.q]; const t = vc.teams.find(t => t.members.includes(pid));
    if (!t || v.stage === 'hidden') return null;
    const i = t.members.indexOf(pid); const partner = vc.players.find(p => p.id === t.members[1 - i])?.name || 'your partner';
    const prompt = (i === 0 ? q.promptA : q.promptB) || q.question;
    return { role: 'partner', prompt: prompt.replace(/\{partner\}/gi, partner), partner };
  },
  actions: {
    setQuestion(d, v, a, ctx) { if (!d.questions[a.q]) return; Object.assign(v, newlywed.init(), { q: a.q }); ctx.hideInput(); ctx.setStake(d.questions[a.q].points); },
    showQuestion(d, v, a, ctx) { v.stage = 'question'; ctx.fx('reveal'); },
    openAnswers(d, v, a, ctx) {
      v.stage = 'answering'; v.revealed = []; v.match = {};
      ctx.openInput({ prompt: d.questions[v.q].question, kind: 'text', eligible: ctx.teams().flatMap(t => t.members) });
    },
    revealTeam(d, v, a, ctx) {
      const t = ctx.teams().find(t => t.id === a.teamId); if (!t) return;
      ctx.closeInput(); v.stage = 'revealing';
      const ans = t.members.map(m => ctx.responses()[m]);
      v.match[t.id] = ans.length >= 2 && ans.every(x => x && matchNorm(x) === matchNorm(ans[0]));
      if (!v.revealed.includes(t.id)) v.revealed.push(t.id);
      ctx.fx(v.match[t.id] ? 'correct' : 'wrong');
    },
    revealAll(d, v, a, ctx) { for (const t of ctx.teams()) if (!v.revealed.includes(t.id)) newlywed.actions.revealTeam(d, v, { teamId: t.id }, ctx); },
    toggleMatch(d, v, a) { v.match[a.teamId] = !v.match[a.teamId]; },
    award(d, v, a, ctx) {
      const pts = d.questions[v.q].points; let n = 0;
      for (const t of ctx.teams()) if (v.match[t.id] && !v.awarded[t.id]) { t.members.forEach(m => ctx.addScore(m, pts, 'Match')); v.awarded[t.id] = true; n++; }
      if (n) ctx.fx('win'); return { teams: n };
    },
  },
};

// ============================================================ MIND MELD (two words → find the connecting word, 3 attempts)
const mindmeld = {
  label: 'Mind Meld (match the word)',
  parse(wb, info) {
    const starters = objects(findSheet(wb, 'Starters', 'Words')).map(o => [str(pick(o, 'Word 1', 'Word A', 'First Word')), str(pick(o, 'Word 2', 'Word B', 'Second Word'))]).filter(p => p[0] && p[1]);
    if (!starters.length) throw new Error('No "Starters" sheet with Word 1 / Word 2 columns found.');
    const points = numList(info.pointsbyattempt || info.points, [5, 3, 1]);
    return { starters, points, attempts: points.length };
  },
  init: () => ({ round: 0, stage: 'ready', teams: {}, sameForAll: true }),
  publicView(d, v, vc) {
    const teams = vc.teams.map(t => {
      const s = v.teams[t.id];
      return { id: t.id, name: t.name, memberNames: t.members.map(m => vc.players.find(p => p.id === m)?.name || '?'), members: t.members,
        words: s?.words || null, attempt: s?.attempt || 1, status: s?.status || 'waiting', history: s?.history || [], points: s?.points || 0,
        locked: t.members.map(m => m in vc.input.responses) };
    });
    return { round: v.round, roundCount: d.starters.length, stage: v.stage, points: d.points, attempts: d.attempts, teams };
  },
  actions: {
    startRound(d, v, a, ctx) {
      if (!ctx.teams().length) throw new Error('Make teams of two first (Teams card → Auto-pair)');
      if (a.round != null) v.round = Math.max(0, Math.min(+a.round, d.starters.length - 1));
      v.teams = {}; v.stage = 'ready';
      ctx.teams().forEach((t, i) => { const pair = d.starters[(v.round + (a.different ? i : 0)) % d.starters.length]; v.teams[t.id] = { words: [...pair], attempt: 1, status: 'playing', history: [], points: 0 }; });
      ctx.hideInput(); ctx.fx('reveal');
    },
    openAnswers(d, v, a, ctx) {
      const playing = ctx.teams().filter(t => v.teams[t.id]?.status === 'playing');
      if (!playing.length) throw new Error('No teams still playing — start the next round');
      v.stage = 'answering';
      ctx.openInput({ prompt: 'Type the word that connects your two words', kind: 'text', eligible: playing.flatMap(t => t.members) });
    },
    reveal(d, v, a, ctx) {
      if (v.stage !== 'answering') return;
      const r = ctx.responses(); let matches = 0;
      for (const t of ctx.teams()) {
        const s = v.teams[t.id]; if (!s || s.status !== 'playing') continue;
        const ans = t.members.slice(0, 2).map(m => str(r[m]));
        const match = ans.length === 2 && ans[0] && ans[1] && matchNorm(ans[0]) === matchNorm(ans[1]);
        const repeat = ans.some(x => x && s.words.some(w => matchNorm(w) === matchNorm(x)));
        s.history.push({ attempt: s.attempt, words: [...s.words], answers: ans, match, repeat });
        if (match) { s.status = 'matched'; s.points = d.points[s.attempt - 1] || 0; t.members.forEach(m => ctx.addScore(m, s.points, `Mind Meld try ${s.attempt}`)); matches++; }
        else if (s.attempt >= d.attempts) s.status = 'failed';
        else { s.words = [ans[0] || s.words[0], ans[1] || s.words[1]]; s.attempt++; }
      }
      ctx.revealInput(); v.stage = 'revealed'; ctx.fx(matches ? 'win' : 'wrong');
      return { matches };
    },
    override(d, v, a, ctx) {
      const t = ctx.teams().find(t => t.id === a.teamId); const s = t && v.teams[t.id]; if (!s) return;
      const last = s.history[s.history.length - 1]; if (!last || last.match) return;
      last.match = true; last.overridden = true; s.status = 'matched'; s.attempt = last.attempt; s.words = [...last.words];
      s.points = d.points[last.attempt - 1] || 0; t.members.forEach(m => ctx.addScore(m, s.points, 'Mind Meld (host override)')); ctx.fx('correct');
    },
    nextAttempt(d, v, a, ctx) { ctx.hideInput(); mindmeld.actions.openAnswers(d, v, a, ctx); },
    nextRound(d, v, a, ctx) { mindmeld.actions.startRound(d, v, { round: (v.round + 1) % d.starters.length, different: a.different }, ctx); },
  },
};

module.exports = { millionaire, weakest, dond, plinko, tune, pyramid, newlywed, mindmeld };
