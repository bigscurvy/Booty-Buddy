// Casino table layouts (roulette + craps) drawn the way the real felt is laid out.
// Used by the players' casino page (tappable) and by the Board overlay when a player is being followed (display only).
// Everything is sized in em, so the container's font-size sets how big the table is.
window.CZT = (() => {
  const h = GS.h;
  const fmt = a => a >= 10000 ? Math.round(a / 1000) + 'k' : a >= 1000 ? Math.round(a / 100) / 10 + 'k' : String(a);
  const chip = (amt, cls = '') => amt ? h('span', { class: 'tchip ' + cls }, fmt(amt)) : '';
  document.head.append(h('style', {}, `
.rouT{display:grid;gap:.18em;width:100%;padding:.5em;background:radial-gradient(ellipse at 50% 40%,#1c8a55,#0d5a35 70%,#083d24);border:.22em solid #c9a227;border-radius:.7em;font-weight:800;color:#fff;user-select:none;box-sizing:border-box}
.rouT.h{grid-template-columns:1.25fr repeat(12,1fr) 1.25fr;grid-template-rows:repeat(3,2.7em) 2.2em 2.2em}
.rouT.v{grid-template-columns:1.1fr repeat(3,1.5fr) 1.3fr;grid-auto-rows:2.25em}
.rouT .tcell{position:relative;display:flex;align-items:center;justify-content:center;border:.09em solid #ffffffd9;border-radius:.25em;min-width:0;line-height:1}
.rouT .tcell.red{background:#c7324f}.rouT .tcell.black{background:#1d2a33}.rouT .tcell.green{background:#12a150}
.rouT .tcell.out{background:#0000002e;font-size:.82em;letter-spacing:.04em}
.rouT.v .tcell.vert .lbl{writing-mode:vertical-rl;transform:rotate(180deg)}
.rouT .tcell.win{outline:.22em solid #ffd24a;outline-offset:-.05em;z-index:1;box-shadow:0 0 1em #ffd24a}
.rouT .tcell.win.num{animation:twin .5s 4 alternate}
@keyframes twin{from{filter:brightness(1)}to{filter:brightness(1.7)}}
.tap{cursor:pointer}.tap:active{filter:brightness(1.35)}
.tchip{position:absolute;right:-.3em;top:-.45em;min-width:1.9em;height:1.9em;padding:0 .3em;border-radius:1em;font-size:.68em;font-weight:900;display:flex;align-items:center;justify-content:center;z-index:2;
  background:radial-gradient(circle,#fff 0 45%,#e9e9e9 46% 100%);color:#111;border:.22em dashed #d6213b;box-shadow:0 .15em .3em #0008;box-sizing:border-box}
.tchip.pend{background:radial-gradient(circle,#ffe07a 0 45%,#ffc233 46% 100%);border-color:#fff}
.tchip.come{border-color:#1fa74a;left:-.3em;right:auto}.tchip.low{top:auto;bottom:-.45em}.tchip.was{opacity:.55;border-color:#666}
.crapsT{display:flex;flex-direction:column;gap:.5em;width:100%;color:#fff;font-weight:800;user-select:none}
.crapsT.wide{flex-direction:row;align-items:stretch}.crapsT.wide .ctbl{flex:1.55}.crapsT.wide .cprops{flex:1}
.ctbl,.cprops{background:radial-gradient(ellipse at 50% 40%,#1c8a55,#0d5a35 70%,#083d24);border:.22em solid #c9a227;border-radius:.7em;padding:.5em;display:flex;flex-direction:column;gap:.3em;box-sizing:border-box}
.cprops{display:grid;grid-template-columns:repeat(4,1fr);align-content:start;background:radial-gradient(ellipse at 50% 40%,#17694a,#0a3f2c 70%,#06281c)}
.trow{display:flex;gap:.3em}.trow>*{flex:1}.trow .odds{flex:0 0 32%}
.tspot{position:relative;border:.1em solid #ffffffd9;border-radius:.3em;padding:.45em .3em;text-align:center;min-height:2.6em;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.05;min-width:0}
.tspot b{font-size:1em;letter-spacing:.05em}.tspot small{font-size:.62em;font-weight:600;opacity:.85;margin-top:.15em}
.tspot.pass b,.tspot.come b{font-size:1.25em}.tspot.come{min-height:3.3em;color:#ff5d5d}
.tspot.field{color:#ffe14d;min-height:3.3em}.tspot.field b{font-size:1.15em}
.tspot.dp,.tspot.dcbar{background:#00000030}.tspot.dcbar{flex:0 0 17%;font-size:.72em}
.tspot.odds{background:#ffffff1c;border-style:dashed}
.tspot.dis{opacity:.45}
.tnum{position:relative;border:.1em solid #ffffffd9;border-radius:.3em;min-height:4.4em;display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:0}
.tnum b{font-size:1.35em;color:#ffe14d}.tnum.pt{background:#ffffff26;box-shadow:inset 0 0 0 .15em #ffd24a}
.tnum .tdc{position:absolute;top:.15em;left:0;right:0;text-align:center;font-size:.55em;color:#ffb3c1}
.tnum .tpuck{position:absolute;left:.2em;bottom:.2em;background:#fff;color:#111;border-radius:1em;font-size:.55em;padding:.1em .45em;font-weight:900}
.cprops .tspot{min-height:3em;font-size:.86em;background:#00000026}.cprops .tspot.wide{grid-column:1/-1;color:#ff5d5d}.cprops .tspot.half{grid-column:span 2}
.cprops{gap:.3em}`));

  const ROU_WINS = { straight: (n, v) => n === v, red: (n, v, c) => c === 'red', black: (n, v, c) => c === 'black', odd: n => n > 0 && n % 2 === 1, even: n => n > 0 && n % 2 === 0,
    low: n => n >= 1 && n <= 18, high: n => n >= 19, dozen: (n, v) => n > 0 && Math.ceil(n / 12) === v, column: (n, v) => n > 0 && ((n - 1) % 3) + 1 === v };
  // chips: { 'straight:17': 50, 'red:': 100, 'dozen:2': 25 }   hit: winning number or null   vertical: turn the table on its side for narrow phones
  function roulette({ chips = {}, hit = null, red = [], vertical = false, onBet = null }) {
    const color = n => n === 0 ? 'green' : red.includes(n) ? 'red' : 'black';
    const cell = (label, kind, value, pos, cls) => h('div', { class: `tcell ${cls}${hit != null && ROU_WINS[kind](hit, value, color(hit)) ? ' win' : ''}${onBet ? ' tap' : ''}`, style: pos, onclick: onBet ? () => onBet(kind, value) : null },
      h('span', { class: 'lbl' }, label), chip(chips[kind + ':' + (value ?? '')], onBet ? 'pend' : ''));
    const g = (c, r, cs = 1, rs = 1) => vertical ? `grid-column:${r} / span ${rs};grid-row:${c} / span ${cs}` : `grid-column:${c} / span ${cs};grid-row:${r} / span ${rs}`;
    const t = h('div', { class: 'rouT ' + (vertical ? 'v' : 'h') });
    // real felt: 0 at the head, three rows of twelve (3-6-9… on top), "2 to 1" at the far end, dozens then the even-money bets along the player's side
    const row = n => vertical ? ((n - 1) % 3) + 2 : 3 - ((n - 1) % 3), side = k => vertical ? (k === 4 ? 1 : 5) : k;
    t.append(cell('0', 'straight', 0, g(1, vertical ? 2 : 1, 1, 3), 'green num'));
    for (let n = 1; n <= 36; n++) t.append(cell(n, 'straight', n, g(Math.ceil(n / 3) + 1, row(n)), color(n) + ' num'));
    for (let v = 1; v <= 3; v++) t.append(cell('2 to 1', 'column', v, g(14, vertical ? v + 1 : 4 - v), 'out'));
    for (let d = 1; d <= 3; d++) t.append(cell(['1st 12', '2nd 12', '3rd 12'][d - 1], 'dozen', d, g((d - 1) * 4 + 2, side(4), 4, 1), 'out vert'));
    [['low', '1 to 18'], ['even', 'EVEN'], ['red', 'RED'], ['black', 'BLACK'], ['odd', 'ODD'], ['high', '19 to 36']].forEach(([k, l], i) => t.append(cell(l, k, null, g(i * 2 + 2, side(5), 2, 1), 'out vert' + (k === 'red' ? ' red' : k === 'black' ? ' black' : ''))));
    return t;
  }

  // st: the player's craps state from the server   pending: chips placed but not rolled yet (phone only)   wide: props box beside the layout (stream)
  function craps({ st = {}, pending = {}, onBet = null, wide = false }) {
    const pt = st.point, was = onBet ? {} : st.lastProps || {}, P = pending;
    const pend = (k, n) => n != null ? (P[k] && P[k][n]) || 0 : typeof P[k] === 'number' ? P[k] : 0;
    const spot = (label, sub, kind, n, cls, on, dis) => h('div', { class: `tspot ${cls}${dis ? ' dis' : ''}${onBet ? ' tap' : ''}`, onclick: onBet ? () => onBet(kind, n) : null },
      h('b', {}, label), sub && h('small', {}, sub), chip(on, 'on'), chip(pend(kind, n), 'pend come'), chip(was[kind], 'was'));
    const num = n => { const come = st.comePoints && st.comePoints[n], dc = st.dontComePoints && st.dontComePoints[n];
      return h('div', { class: 'tnum' + (pt === n ? ' pt' : '') + (onBet ? ' tap' : ''), onclick: onBet ? () => onBet('place', n) : null },
        dc && h('span', { class: 'tdc' }, `DON'T ${fmt(dc.bet + dc.odds)}`), h('b', {}, n === 6 ? 'SIX' : n === 9 ? 'NINE' : n), pt === n && h('span', { class: 'tpuck' }, 'ON'),
        chip(st.place && st.place[n], 'on'), come && chip(come.bet + come.odds, 'come'), chip(pend('place', n), 'pend low')); };
    const max = pt && st.pass ? st.pass * (st.maxOdds || 3) : 0;
    const main = h('div', { class: 'ctbl' },
      h('div', { class: 'trow' }, spot("DON'T COME BAR", '', 'dontCome', null, 'dcbar', st.dontCome, !pt), [4, 5, 6, 8, 9, 10].map(num)),
      spot('COME', '', 'come', null, 'come', st.come, !pt),
      spot('FIELD', '2 · 3 · 4 · 9 · 10 · 11 · 12     2 pays double · 12 pays triple', 'field', null, 'field'),
      h('div', { class: 'trow' }, spot("DON'T PASS BAR", '12 pushes', 'dontPass', null, 'dp', st.dontPass, !!pt), pt && st.dontPass ? spot('LAY ODDS', 'behind the bar', 'dontPassOdds', null, 'odds', st.dontPassOdds) : ''),
      h('div', { class: 'trow' }, spot('PASS LINE', '', 'pass', null, 'pass', st.pass, !!pt), pt && st.pass ? spot('ODDS', `max ${fmt(max)}`, 'passOdds', null, 'odds', st.passOdds) : ''));
    const props = h('div', { class: 'cprops' },
      spot('ANY SEVEN', '4 to 1', 'any7', null, 'wide'),
      [6, 10, 8, 4].map(n => spot(`HARD ${n}`, n === 6 || n === 8 ? '9 to 1' : '7 to 1', 'hard', n, '', st.hard && st.hard[n])),
      spot('ACE-DEUCE', '15 to 1', 'ace2', null, ''), spot('ACES', '30 to 1', 'aces', null, ''), spot('BOXCARS', '30 to 1', 'boxcars', null, ''), spot('YO 11', '15 to 1', 'yo', null, ''),
      spot('ANY CRAPS', '7 to 1', 'anyCraps', null, 'half'), spot('HORN', '2 · 3 · 11 · 12', 'horn', null, 'half'));
    return h('div', { class: 'crapsT' + (wide ? ' wide' : '') }, main, props);
  }
  return { roulette, craps, fmt };
})();
