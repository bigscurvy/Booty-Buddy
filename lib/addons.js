// Add-ons: reusable pieces (wheel, plinko board, dice) that can be bolted onto ANY game from its Excel file.
// A workbook gets an add-on by including its sheet / Show-sheet setting — see README "Build your own game modes".
'use strict';
const { norm, str, num, findSheet, objects, pick } = require('./util');

const WHEEL_MODES = { points: 'points', stake: 'points', value: 'points', multiplier: 'multiplier', multiply: 'multiplier', category: 'category', categories: 'category',
  players: 'players', player: 'players', display: 'display', text: 'display', none: 'display' };
const PALETTE = ['#e63946', '#f4a261', '#2a9d8f', '#e9c46a', '#457b9d', '#8338ec', '#06d6a0', '#ff006e', '#3a86ff', '#fb5607', '#ffbe0b', '#c0c0c0'];
const SPIN_MS = 6000, DICE_MS = 1400;

// ---------------------------------------------------------------- parse
function parseAddons(wb, info, type) {
  const out = {};
  // ---- wheel (the Wheel of Fortune type already owns its own wheel)
  if (type !== 'wheel') {
    const mode = WHEEL_MODES[norm(info.wheelmode)] || null;
    const wedges = objects(findSheet(wb, 'Wheel', 'Wedges', 'Spinner')).map((o, i) => ({ label: str(pick(o, 'Label', 'Text', 'Name')) || str(pick(o, 'Value')), value: num(pick(o, 'Value', 'Points', 'Multiplier'), 0), color: str(pick(o, 'Color')) || PALETTE[i % PALETTE.length] })).filter(w => w.label);
    if (wedges.length >= 2 || mode === 'players') out.wheel = { mode: mode || 'points', wedges };
  }
  // ---- plinko board (the Plinko type owns the "Slots" sheet; as an add-on the sheet is called "Plinko")
  if (type !== 'plinko') {
    const slots = objects(findSheet(wb, 'Plinko', 'Plinko Slots')).map(o => ({ value: num(pick(o, 'Value', 'Amount'), 0), label: str(pick(o, 'Label')), color: str(pick(o, 'Color')) }));
    if (slots.length >= 3) {
      slots.forEach(s => { if (!s.label) s.label = s.value.toLocaleString(); });
      const rows = Math.max(4, Math.min(20, num(info.plinkorows || info.rows, 12)));
      const pm = norm(info.plinkomode);
      out.plinko = { slots, rows: rows % 2 ? rows + 1 : rows, mode: pm.includes('mult') ? 'multiplier' : pm.includes('display') ? 'display' : 'points' };
    }
  }
  // ---- dice
  const dn = num(info.dice, 0);
  if (dn >= 1) {
    const dm = norm(info.dicemode);
    out.dice = { count: Math.min(6, Math.floor(dn)), mode: dm.includes('mult') ? 'multiplier' : dm.includes('point') || dm.includes('stake') ? 'points' : 'display', per: num(info.dicevalue || info.dicepointsperpip, 100) };
  }
  return out;
}

const initAddons = addons => {
  const v = {};
  if (addons?.wheel) v.wheel = { show: false, spin: { rotation: 0, index: null, at: 0 }, wedges: null, base: null, picked: null, result: null };
  if (addons?.plinko) v.plinko = { show: false, drop: null, total: 0, history: [], base: null };
  if (addons?.dice) v.dice = { show: false, roll: null, at: 0, id: '', base: null };
  return v;
};

const plinkoMs = d => d.rows * 380 + 700;
function playerWedges(players) { return players.map(p => ({ label: p.name, value: 0, color: p.color, pid: p.id })); }
function wheelWedges(d, v, players) { return d.mode === 'players' ? (v.wedges || playerWedges(players)) : d.wedges; }

// ---------------------------------------------------------------- what overlays & phones may see
function publicAddons(addons, view, vc) {
  if (!addons || !view) return null; const out = {};
  if (addons.wheel && view.wheel) {
    const v = view.wheel, w = wheelWedges(addons.wheel, v, vc.players);
    out.wheel = { mode: addons.wheel.mode, showWheel: !!v.show, wedges: w.map(x => ({ label: x.label, color: x.color })), spin: v.spin,
      landed: v.spin.index != null && vc.now - v.spin.at > SPIN_MS && w[v.spin.index] ? w[v.spin.index].label : null };
  }
  if (addons.plinko && view.plinko) {
    const v = view.plinko, d = addons.plinko;
    out.plinko = { show: !!v.show, slots: d.slots.map(s => ({ label: s.label, color: s.color, value: s.value })), rows: d.rows, chips: 0, drop: v.drop, landed: !!(v.drop && vc.now - v.drop.at > plinkoMs(d)),
      duration: plinkoMs(d), total: v.total, chipsLeft: null, history: v.history.slice(-8), contestantName: '' };
  }
  if (addons.dice && view.dice) { const v = view.dice; out.dice = { show: !!v.show, count: addons.dice.count, roll: v.roll, at: v.at, id: v.id, ms: DICE_MS }; }
  return out;
}

// ---------------------------------------------------------------- host actions:  { action:'addon', addon:'wheel', name:'spin' }
const apply = (mode, ctx, v, value, what) => {
  if (mode === 'points') { ctx.setStake(value); ctx.note(`${what} → ${value} points at stake`); }
  else if (mode === 'multiplier') {
    // if nobody has touched the stake since our last multiply, multiply the original again rather than compounding
    const cur = ctx.stake(), b = v.base && v.base.r === cur ? v.base.b : cur;
    v.base = { b, r: b * value }; ctx.setStake(b * value); ctx.note(`${what} → ${b} × ${value} = ${b * value} at stake`);
  }
  else ctx.note(what);
};
const ACTIONS = {
  wheel: {
    spin(d, v, a, ctx, main) {
      if (Date.now() - v.spin.at < SPIN_MS) throw new Error('The wheel is still spinning');
      if (d.mode === 'players') v.wedges = playerWedges(ctx.players());
      const w = wheelWedges(d, v, ctx.players()); const n = w.length;
      if (n < 2) throw new Error(d.mode === 'players' ? 'Need at least two players for the player wheel' : 'The Wheel sheet needs at least two rows');
      const index = Math.floor(Math.random() * n), seg = 360 / n, jitter = (Math.random() - 0.5) * seg * 0.7;
      const base = v.spin.rotation - (v.spin.rotation % 360) + 360 * 5;
      v.spin = { rotation: base + 360 - index * seg + jitter, index, at: Date.now() }; v.show = true; v.picked = null; v.result = null;
      ctx.fx('spin');
      ctx.later(SPIN_MS, () => {
        const hit = w[index]; v.result = { label: hit.label, value: hit.value };
        if (d.mode === 'players') { v.picked = hit.pid; ctx.note(`Wheel picked ${hit.label}`); ctx.fx('ding', { count: 1 }); }
        else if (d.mode === 'category') {
          const ok = main && main.type.pickCategory && main.type.pickCategory(main.data, main.view, hit.label, ctx);
          ctx.note(ok ? `Wheel landed on ${hit.label} — question ready` : `Wheel landed on ${hit.label} (no unused question in that category)`); ctx.fx(ok ? 'ding' : 'buzzer', { count: 1 });
        } else { apply(d.mode, ctx, v, hit.value, `Wheel landed on ${hit.label}`); ctx.fx(hit.value || d.mode === 'display' ? 'ding' : 'buzzer', { count: 1 }); }
      });
    },
    toggle(d, v) { v.show = !v.show; },
  },
  plinko: {
    drop(d, v, a, ctx) {
      if (v.drop && Date.now() - v.drop.at < plinkoMs(d)) throw new Error('Chip still dropping');
      const n = d.slots.length, pickI = Math.max(0, Math.min(n - 1, +a.pick || 0));
      let x = pickI + 0.5; const path = [x];
      for (let r = 0; r < d.rows; r++) { x += Math.random() < 0.5 ? -0.5 : 0.5; if (x < 0.5) x = 1; if (x > n - 0.5) x = n - 1; path.push(x); }
      const slot = Math.floor(path[path.length - 1]);
      v.drop = { pick: pickI, path, slot, at: Date.now(), id: Math.random().toString(36).slice(2) }; v.show = true; ctx.fx('click');
      ctx.later(plinkoMs(d), () => {
        const s = d.slots[slot]; v.total += s.value; v.history.push({ slot, value: s.value });
        apply(d.mode, ctx, v, s.value, `Chip landed in ${s.label}`); ctx.fx(s.value > 0 ? 'ding' : 'zonk', { count: 1 });
      });
    },
    toggle(d, v) { v.show = !v.show; },
    reset(d, v) { v.total = 0; v.history = []; v.drop = null; v.base = null; },
  },
  dice: {
    roll(d, v, a, ctx) {
      if (Date.now() - v.at < DICE_MS) throw new Error('Dice still rolling');
      v.roll = Array.from({ length: d.count }, () => 1 + Math.floor(Math.random() * 6)); v.at = Date.now(); v.id = Math.random().toString(36).slice(2); v.show = true; ctx.fx('click');
      const sum = v.roll.reduce((s, x) => s + x, 0);
      ctx.later(DICE_MS, () => { apply(d.mode, ctx, v, d.mode === 'points' ? sum * d.per : sum, `Rolled ${v.roll.join(' + ')}${d.count > 1 ? ' = ' + sum : ''}`); ctx.fx('ding', { count: 1 }); });
    },
    toggle(d, v) { v.show = !v.show; },
  },
};
function addonAction(addons, view, a, ctx, main) {
  const d = addons?.[a.addon], v = view?.[a.addon], fn = ACTIONS[a.addon]?.[a.name];
  if (!d || !v) throw new Error(`This game has no ${a.addon} add-on`);
  if (!fn) throw new Error('Unknown add-on action ' + a.name);
  return fn(d, v, a, ctx, main);
}
module.exports = { parseAddons, initAddons, publicAddons, addonAction };
