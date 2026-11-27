#!/usr/bin/env node
// Booty Buddy server — no npm install needed. Run: node server.js
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const { spawn } = require('child_process');
const { readXlsx } = require('./lib/xlsx');
const { qrSvg } = require('./lib/qr');
const { TYPES, loadWorkbook } = require('./lib/games');
const { PRESETS, ENUMS, defaultTheme, sanitize: sanitizeTheme, findPreset } = require('./lib/themes');
const { initAddons, publicAddons, addonAction } = require('./lib/addons');
const { buildShow, listShowFolders, hasLineup } = require('./lib/lineup');

const KIT_VERSION = '1.0.0';
const CLIENT_CV = 1;     // bump (here and in public/shared.js) when overlay pages need new code; an open page that reports less is running a stale copy
const LAYOUT_KEYS = ['board', 'scores', 'lowerThird', 'buzz', 'timer', 'banner'];   // overlay pieces the host can move / resize / hide
const ROOT = __dirname;
const DATA = path.join(ROOT, 'data');
const PUBLIC = path.join(ROOT, 'public');
const MEDIA = path.join(ROOT, 'media');
const GAMES = path.join(ROOT, 'games');
fs.mkdirSync(DATA, { recursive: true });

// ------------------------------------------------------------------ config
const CONFIG_FILE = path.join(DATA, 'config.json');
let config = {};
try { config = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')); } catch {}
config = Object.assign({ port: 3000, hostKey: crypto.randomBytes(4).toString('hex'), autoTunnel: true }, config);
if (process.env.PORT) config.port = +process.env.PORT;
fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));

// ------------------------------------------------------------------ state
const PLAYER_COLORS = ['#ff4d6d', '#4dabf7', '#51cf66', '#ffd43b', '#b197fc', '#ff922b', '#22d3ee', '#f783ac', '#94d82d', '#e599f7', '#20c997', '#ffa8a8'];   // 12 distinct colours
// Browsers (and OBS, which is one browser for all its sources) allow only 6 live connections to one address. Five overlays plus twelve
// nameplates is 17, so the kit also answers on the next few ports and the pages spread their live connections across them (see shared.js).
const EXTRA_PORTS = 5;
// Layouts are kept per screen (title, join, game, …) so moving things on the Game screen leaves the Title screen alone.
// "feeds" are OBS sources (cameras, captures, images) the host placed from the layout editor; the Host Panel moves them inside OBS.
const SCREENS = ['title', 'join', 'game', 'scores', 'lineup', 'blank'];
const clone = o => JSON.parse(JSON.stringify(o));
const perScreen = (src, flat) => Object.fromEntries(SCREENS.map(k => [k, clone((src && src[k]) || flat || {})]));
// data/layout.json: what "Save layout" last wrote — the starting layout for every new show
const LAYOUT_FILE = path.join(DATA, 'layout.json');
let savedLayout = { layouts: perScreen(), feeds: [], feedLayouts: perScreen() };
try {
  const j = JSON.parse(fs.readFileSync(LAYOUT_FILE, 'utf8')) || {};
  savedLayout = j.layouts ? { layouts: perScreen(j.layouts), feeds: j.feeds || [], feedLayouts: perScreen(j.feedLayouts) } : { layouts: perScreen(null, j), feeds: [], feedLayouts: perScreen() };   // flat file: one layout for every screen
} catch {}
const fresh = () => ({
  show: { title: 'Game Night', subtitle: 'Live on stream', accent: '#ffc233' },
  screen: 'title',
  players: [],
  buzz: { status: 'closed', armedAt: 0, order: [], excluded: [] },
  stake: 100,
  timer: { duration: 30, endsAt: 0, running: false, remaining: 30 },
  input: emptyInput(),
  lowerThird: { visible: false, title: '', subtitle: '' },
  game: null, view: {}, addonView: {},
  lineup: null,            // a multi-game show: { name, source, title, items:[{ title, type, label, game, view, … }], index }
  theme: defaultTheme(),
  layouts: clone(savedLayout.layouts), feeds: clone(savedLayout.feeds), feedLayouts: clone(savedLayout.feedLayouts),              // { scores: { x, y, scale, hidden }, … } offsets in 1920×1080 pixels
  mediaWarnings: [],
  teams: [],
  log: [], note: '',
  joinUrl: '',
  settings: { negativeScores: true, rearmOnWrong: true, answerSeconds: 0, showJoinLink: false, maxPlayers: 12, scoreRows: 'auto' },
});
function emptyInput() { return { open: false, closed: false, prompt: '', kind: 'text', choices: [], responses: {}, revealed: false, winners: [], eligible: null }; }

const STATE_FILE = path.join(DATA, 'state.json');
const STATE_BACKUP = path.join(DATA, 'state.backup.json');
let state = fresh();
function restore(file) {
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  state = Object.assign(fresh(), saved); state.buzz = fresh().buzz; state.timer.running = false; state.settings = { ...fresh().settings, ...state.settings };
  state.theme = sanitizeTheme(state.theme); state.addonView ||= {};
  if (!saved.layouts) state.layouts = perScreen(null, saved.layout);      // a save from before per-screen layouts: same layout on every screen
  state.layouts = perScreen(state.layouts); state.feedLayouts = perScreen(state.feedLayouts); state.feeds ||= []; delete state.layout;
}
// If the last save was cut short (crash, power, cloud sync grabbing the file) fall back to the copy made at the previous start.
// A deleted state.json means "start fresh", so the backup is only used when the file exists but can't be read.
try { restore(STATE_FILE); try { fs.copyFileSync(STATE_FILE, STATE_BACKUP); } catch {} }
catch (e) { const broken = fs.existsSync(STATE_FILE); if (broken) console.log('  (could not read state.json: ' + e.message + ')'); try { if (broken && fs.existsSync(STATE_BACKUP)) { restore(STATE_BACKUP); console.log('  (state.json was unreadable — restored the backup from the previous start)'); } } catch { state = fresh(); } }

let saveTimer = null;
// write to a temp file and swap it in, so a crash mid-write can never leave a half-written state.json
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { const tmp = STATE_FILE + '.tmp'; fs.writeFile(tmp, JSON.stringify(state), err => { if (!err) fs.rename(tmp, STATE_FILE, e => { if (e) fs.copyFile(tmp, STATE_FILE, () => {}); }); }); }, 400);
}

// themes the host saved from the control panel
const THEMES_FILE = path.join(DATA, 'themes.json');
let customThemes = {};
try { customThemes = JSON.parse(fs.readFileSync(THEMES_FILE, 'utf8')) || {}; } catch {}
const saveThemes = () => fs.writeFile(THEMES_FILE, JSON.stringify(customThemes, null, 2), () => {});
const isHex = c => /^#[0-9a-f]{6}$/i.test(String(c || ''));
function applyThemeByName(name) {
  const f = findPreset(name, customThemes); if (!f) return false;
  // a built-in theme the host has edited and saved lives in customThemes under the built-in's key and wins over the original
  const t = customThemes[f.key] ? sanitizeTheme(customThemes[f.key]) : f.theme;
  state.theme = { ...t, preset: f.key, edited: false }; state.show.accent = state.theme.colors.accent; return true;
}

// ------------------------------------------------------------------ realtime (Server-Sent Events)
const clients = new Set();
let fxSeq = 0;
const pings = new Map();
function publicPlayers() { return state.players.map(({ token, ...p }) => ({ ...p, online: isOnline(p.id), ping: Date.now() - (pings.get(p.id)?.t || 0) < 30000 ? pings.get(p.id).ms : null })); }
const seenPolling = new Map();
function isOnline(pid) {
  for (const c of clients) if (c.pid === pid) return true;
  return Date.now() - (seenPolling.get(pid) || 0) < 6000;
}
function publicState() {
  const inp = state.input;
  const g = state.game;
  let gameView = null, addons = null;
  if (g) { try { gameView = TYPES[g.type].publicView(g.data, state.view, viewCtx()); } catch (e) { gameView = { error: e.message }; } }
  if (g) { try { addons = publicAddons(g.addons, state.addonView, viewCtx()); } catch { addons = null; } }
  const L = state.lineup;
  return {
    v: KIT_VERSION, show: state.show, theme: state.theme, layout: state.layouts[state.screen] || {}, layouts: state.layouts, screen: state.screen, players: publicPlayers(),
    lineup: L ? { name: L.name, title: L.title, index: L.index, items: L.items.map(it => ({ title: it.title, label: it.label, type: it.type, visited: !!it.visited })) } : null, stake: state.stake, timer: state.timer, lowerThird: state.lowerThird, joinUrl: state.joinUrl,
    buzz: { status: state.buzz.status, armedAt: state.buzz.armedAt, order: state.buzz.order.map(o => ({ pid: o.pid, ms: Math.max(0, Math.round(o.at - state.buzz.armedAt)) })), excluded: state.buzz.excluded },
    teams: state.teams, settings: state.settings,
    input: { open: inp.open, closed: inp.closed, prompt: inp.prompt, kind: inp.kind, choices: inp.choices, revealed: inp.revealed, winners: inp.winners, eligible: inp.eligible,
      submitted: Object.keys(inp.responses), responses: inp.revealed ? inp.responses : {} },
    game: g ? { type: g.type, label: g.label, title: g.title, subtitle: g.subtitle, view: gameView, addons } : null,
  };
}
function hostState() {
  const pub = publicState();
  return { ...pub, host: true, input: { ...pub.input, responses: state.input.responses }, gameData: state.game ? state.game.data : null, view: state.view, file: state.game?.file,
    log: state.log.slice(-25), note: state.note, settings: state.settings, games: listGames(), showFolders: listShowFolders(GAMES), port: config.port, lanUrls: lanUrls(), version: KIT_VERSION, root: ROOT,
    feeds: state.feeds, feedLayouts: state.feedLayouts, screens: SCREENS,
    overlays: [...clients].filter(c => c.role !== 'host' && c.page.startsWith('/overlay/') && !/[?&]demo=1/.test(c.page)).map(c => ({ page: c.page, ok: c.cv >= CLIENT_CV })),
    addonData: state.game?.addons || null, addonView: state.addonView, mediaWarnings: state.mediaWarnings || [],
    lineupHost: state.lineup ? { source: state.lineup.source, items: state.lineup.items.map(it => ({ notes: it.notes, resetScores: it.resetScores, file: it.game.file })) } : null,
    themes: { presets: Object.entries(PRESETS).map(([key, p]) => ({ key, label: (customThemes[key] || p).label, colors: (customThemes[key] || p).colors, builtin: true, modified: !!customThemes[key] })),
      custom: Object.entries(customThemes).filter(([key]) => !PRESETS[key]).map(([key, p]) => ({ key, label: p.label || key, colors: p.colors })), enums: ENUMS } };
}
function viewCtx() { return { players: state.players.map(({ token, ...p }) => p), teams: state.teams, input: state.input, now: Date.now() }; }
// Some games show secret info to one player only (e.g. the clue-giver's word in Pyramid)
function withPrivate(pub, pid) {
  const g = state.game; const fn = g && pid && TYPES[g.type].privateView;
  if (!fn) return pub;
  try { return { ...pub, private: fn(g.data, state.view, pid, viewCtx()) }; } catch { return pub; }
}
function gameHook(name, ...args) {
  const g = state.game; const fn = g && TYPES[g.type][name];
  if (fn) { try { fn(g.data, state.view, gameCtx(), ...args); } catch (e) { console.error(name, e.message); } }
}
function send(c, event, data) { c.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); }
let broadcastQueued = false;
function changed() {
  save();
  if (broadcastQueued) return; broadcastQueued = true;
  setImmediate(() => {
    broadcastQueued = false;
    const pub = publicState(); const host = hostState();
    for (const c of clients) send(c, 'state', c.role === 'host' ? host : withPrivate(pub, c.pid));
  });
}
const recentFx = [];
function fx(name, data = {}) {
  const msg = { name, data, seq: ++fxSeq, t: Date.now() };
  recentFx.push(msg); if (recentFx.length > 8) recentFx.shift();
  for (const c of clients) send(c, 'fx', msg);
}
setInterval(() => { for (const c of clients) c.res.write(': ping\n\n'); }, 15000);

// ------------------------------------------------------------------ helpers
const player = id => state.players.find(p => p.id === id);
function addScore(pid, delta, reason = '') {
  const p = player(pid); if (!p || !delta) return false;
  p.score += delta; if (!state.settings.negativeScores && p.score < 0) p.score = 0;
  state.log.push({ id: crypto.randomUUID(), pid, name: p.name, delta, reason, t: Date.now() });
  if (state.log.length > 200) state.log.shift();
  fx(delta > 0 ? 'score-up' : 'score-down', { pid, delta });
  return true;
}
function listGames() {
  try { return fs.readdirSync(GAMES).filter(f => /\.xlsx$/i.test(f) && !f.startsWith('~$')).sort(); } catch { return []; }
}
function lanUrls() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const i of list || []) if (i.family === 'IPv4' && !i.internal) out.push(`http://${i.address}:${config.port}`);
  return out;
}
let answerTimerHandle = null, timeupHandle = null;
function startTimer(seconds) {
  clearTimeout(timeupHandle);
  const s = Math.max(1, +seconds || state.timer.duration);
  state.timer = { duration: s, endsAt: Date.now() + s * 1000, running: true, remaining: s };
  timeupHandle = setTimeout(() => { state.timer.running = false; state.timer.remaining = 0; fx('timeup'); gameHook('onTimeUp'); changed(); }, s * 1000);
  fx('timer-start');
}
function stopTimer() {
  clearTimeout(timeupHandle);
  if (state.timer.running) state.timer.remaining = Math.max(0, Math.ceil((state.timer.endsAt - Date.now()) / 1000));
  state.timer.running = false;
}
function arm(keepExcluded) {
  clearTimeout(finalizeHandle);
  state.buzz = { status: 'armed', armedAt: Date.now(), order: [], excluded: keepExcluded ? state.buzz.excluded : [] };
  fx('armed');
}
let finalizeHandle = null;
// Opaque links for media (so a song's file name can't give away the answer)
const mediaTokens = new Map();
function mediaToken(file) {
  file = String(file || '').trim(); if (!file) return '';
  if (/^https?:\/\//i.test(file)) return file;
  const t = crypto.randomBytes(9).toString('hex'); mediaTokens.set(t, file);
  if (mediaTokens.size > 500) mediaTokens.delete(mediaTokens.keys().next().value);
  return '/m/' + t;
}
function gameCtx() {
  return {
    fx, changed, addScore, note: n => { state.note = n; },
    setStake: v => { state.stake = +v || 0; }, stake: () => state.stake,
    openInput: o => { state.input = { ...emptyInput(), open: true, prompt: o.prompt || '', kind: o.kind || 'text', choices: o.choices || [], eligible: o.eligible || null }; fx('input-open'); },
    closeInput: () => { state.input.closed = true; },
    revealInput: () => { state.input.revealed = true; state.input.closed = true; },
    hideInput: () => { state.input = emptyInput(); },
    responses: () => state.input.responses,
    get input() { return state.input; },
    startTimer, stopTimer, arm: () => arm(false), clearBuzz: () => actions.clearBuzz(),
    players: () => state.players, player, playerName: id => player(id)?.name || '?',
    // quiet score moves for mini-games: stake is taken when a bet starts, one net log line when it settles
    adjustScore: (pid, delta) => { const p = player(pid); if (p) p.score += delta; },
    logScore: (pid, delta, reason) => { const p = player(pid); if (!p || !delta) return; state.log.push({ id: crypto.randomUUID(), pid, name: p.name, delta, reason, t: Date.now() }); if (state.log.length > 200) state.log.shift(); },
    teams: () => state.teams, teamOf: pid => state.teams.find(t => t.members.includes(pid)),
    mediaToken,
    later: (ms, fn) => { const g = state.game; return setTimeout(() => { if (state.game !== g) return; fn(); changed(); }, ms); },
  };
}

// ------------------------------------------------------------------ host actions
const actions = {
  setShow: a => { Object.assign(state.show, pickKeys(a, ['title', 'subtitle', 'accent'])); if (isHex(a.accent)) state.theme.colors.accent = a.accent.toLowerCase(); },
  // ---- theme: pick a preset, or send any part of a theme to change it live
  setTheme: a => {
    if (a.preset) { if (!applyThemeByName(a.preset)) throw new Error('Unknown theme: ' + a.preset); return; }
    state.theme = sanitizeTheme({ ...(a.theme || {}), edited: true }, state.theme);     // keeps .preset, so the edit can be saved back to that theme
    if (isHex(a.theme?.colors?.accent)) state.show.accent = state.theme.colors.accent;
  },
  // ---- layout: move / resize / hide the pieces of the overlays, per screen (edited from the Host Panel's layout editor)
  setLayout: a => {
    if (!LAYOUT_KEYS.includes(a.key)) throw new Error('Unknown layout element ' + a.key);
    const L = state.layouts[scr(a.screen)];
    const cur = { x: 0, y: 0, scale: 100, hidden: false, ...(L[a.key] || {}) };
    cur.x = lnum(a.x, -1920, 1920, cur.x); cur.y = lnum(a.y, -1080, 1080, cur.y); cur.scale = lnum(a.scale, 20, 300, cur.scale); if (a.hidden != null) cur.hidden = !!a.hidden;
    L[a.key] = cur;
  },
  // key given: that piece on that screen. No key: every piece (and OBS source) on that screen.
  resetLayout: a => { const k = scr(a.screen); if (a.key) delete state.layouts[k][a.key]; else { state.layouts[k] = {}; } },
  copyLayout: a => { const from = scr(a.from); for (const k of SCREENS) if (k !== from) { state.layouts[k] = clone(state.layouts[from]); state.feedLayouts[k] = clone(state.feedLayouts[from]); } },
  // write the layouts to data/layout.json and tell every overlay page (OBS browser sources included) to reload itself
  saveLayout: () => {
    savedLayout = clone({ layouts: state.layouts, feeds: state.feeds, feedLayouts: state.feedLayouts }); fs.writeFileSync(LAYOUT_FILE, JSON.stringify(savedLayout, null, 2)); fx('reload');
    return { overlays: [...clients].filter(c => c.role !== 'host').length };
  },
  reloadOverlays: () => { fx('reload'); return { overlays: [...clients].filter(c => c.role !== 'host').length }; },
  // ---- OBS sources placed from the layout editor (rect = left, top, width, height on the 1920×1080 canvas)
  addFeed: a => {
    const source = String(a.source || '').trim().slice(0, 120); if (!source) throw new Error('Pick an OBS source');
    if (state.feeds.some(f => f.source === source)) throw new Error('That source is already in the layout editor');
    const id = 'f' + crypto.randomBytes(3).toString('hex'); state.feeds.push({ id, source });
    const r = feedRect(a.rect || {}, { x: 60, y: 60, w: 480, h: 270, hidden: false });
    for (const k of SCREENS) state.feedLayouts[k][id] = { ...r };     // starts in the same place on every screen
    return { id };
  },
  removeFeed: a => { state.feeds = state.feeds.filter(f => f.id !== a.id); for (const k of SCREENS) delete state.feedLayouts[k][a.id]; },
  setFeed: a => {
    if (!state.feeds.some(f => f.id === a.id)) throw new Error('Unknown OBS source');
    const L = state.feedLayouts[scr(a.screen)]; L[a.id] = feedRect(a, L[a.id] || { x: 60, y: 60, w: 480, h: 270, hidden: false });
  },
  saveTheme: a => {
    const name = String(a.name || '').trim().slice(0, 40); if (!name) throw new Error('Give the theme a name');
    if (findPreset(name, customThemes)) throw new Error('There is already a theme with that name — pick another, or use "Save changes"');
    const t = sanitizeTheme(state.theme); if (isHex(state.show.accent)) t.colors.accent = state.show.accent.toLowerCase();
    customThemes[name] = { ...t, label: name, preset: name, edited: false }; state.theme = { ...state.theme, preset: name, label: name, edited: false }; saveThemes();
  },
  // save the current look back onto the theme it came from (built-in or your own) — it becomes that theme's new default
  updateTheme: () => {
    const key = state.theme.preset; if (!key || !(PRESETS[key] || customThemes[key])) throw new Error('This look is not from a saved theme yet — use "Save as new theme"');
    const label = (customThemes[key] || PRESETS[key]).label || key;
    const t = sanitizeTheme(state.theme); if (isHex(state.show.accent)) t.colors.accent = state.show.accent.toLowerCase();
    customThemes[key] = { ...t, label, preset: key, edited: false }; state.theme = { ...state.theme, label, edited: false }; saveThemes();
    return { label };
  },
  renameTheme: a => {
    const key = String(a.key || ''), name = String(a.name || '').trim().slice(0, 40);
    if (!name) throw new Error('Type the new name'); if (!(PRESETS[key] || customThemes[key])) throw new Error('Unknown theme');
    const clash = findPreset(name, customThemes); if (clash && clash.key !== key) throw new Error('Another theme already has that name');
    customThemes[key] = { ...(customThemes[key] || sanitizeTheme(PRESETS[key])), label: name, preset: key }; if (state.theme.preset === key) state.theme.label = name; saveThemes();
  },
  // deleting one of your own themes removes it; "deleting" a built-in you changed puts the original back
  deleteTheme: a => { const key = a.name; delete customThemes[key]; saveThemes(); if (state.theme.preset === key) { if (PRESETS[key]) applyThemeByName(key); else state.theme.preset = 'custom'; } },
  setScreen: a => { state.screen = a.screen; },
  setJoinUrl: a => { state.joinUrl = String(a.url || '').trim(); },
  setting: a => { if (a.key in state.settings) state.settings[a.key] = a.value; },
  addPlayer: a => {
    const name = String(a.name || '').trim().slice(0, 24); if (!name) throw new Error('Name required');
    const p = newPlayer(name); return { id: p.id };
  },
  removePlayer: a => { state.players = state.players.filter(p => p.id !== a.id); state.teams.forEach(t => t.members = t.members.filter(m => m !== a.id)); renumber(); },
  addTeam: a => { const t = { id: crypto.randomUUID().slice(0, 6), name: String(a.name || `Team ${state.teams.length + 1}`).slice(0, 30), members: (a.members || []).filter(player) }; state.teams.push(t); return { id: t.id }; },
  updateTeam: a => {
    const t = state.teams.find(t => t.id === a.id); if (!t) return;
    if (a.name != null) t.name = String(a.name).slice(0, 30) || t.name;
    if (a.members) { const m = a.members.filter(player); state.teams.forEach(o => { if (o !== t) o.members = o.members.filter(x => !m.includes(x)); }); t.members = m; }
  },
  removeTeam: a => { state.teams = state.teams.filter(t => t.id !== a.id); },
  autoTeams: a => {
    const size = Math.max(1, +a.size || 2); state.teams = [];
    for (let i = 0; i < state.players.length; i += size) {
      const m = state.players.slice(i, i + size);
      state.teams.push({ id: crypto.randomUUID().slice(0, 6), name: m.map(p => p.name).join(' & '), members: m.map(p => p.id) });
    }
  },
  renamePlayer: a => { const p = player(a.id); if (p) p.name = String(a.name).trim().slice(0, 24) || p.name; },
  setColor: a => { const p = player(a.id); if (p) p.color = a.color; },
  setScore: a => { const p = player(a.id); if (p) addScore(p.id, (+a.score || 0) - p.score, 'Set score'); },
  addScore: a => { addScore(a.id, +a.delta || 0, a.reason || 'Manual'); },
  movePlayer: a => {
    const i = state.players.findIndex(p => p.id === a.id); const j = i + (a.dir < 0 ? -1 : 1);
    if (i < 0 || j < 0 || j >= state.players.length) return;
    [state.players[i], state.players[j]] = [state.players[j], state.players[i]]; renumber();
  },
  kickToken: a => { const p = player(a.id); if (p) p.token = crypto.randomBytes(12).toString('hex'); },
  resetScores: () => { state.players.forEach(p => p.score = 0); state.log = []; },
  undo: () => { const l = state.log.pop(); if (l) { const p = player(l.pid); if (p) p.score -= l.delta; } },
  setStake: a => { state.stake = +a.value || 0; },
  arm: () => arm(false),
  rearm: () => arm(true),
  clearBuzz: () => { clearTimeout(finalizeHandle); state.buzz = { status: 'closed', armedAt: 0, order: [], excluded: [] }; },
  lockBuzz: () => { if (state.buzz.status === 'armed') state.buzz.status = state.buzz.order.length ? 'won' : 'closed'; },
  judge: a => {
    const first = state.buzz.order.find(o => !state.buzz.excluded.includes(o.pid));
    const pid = a.id || first?.pid; if (!pid) throw new Error('Nobody has buzzed in');
    const value = a.value != null ? +a.value : state.stake;
    stopTimer();
    if (a.correct) { addScore(pid, value, 'Correct'); fx('correct', { pid }); state.buzz.status = 'closed'; }
    else {
      addScore(pid, -value, 'Wrong'); fx('wrong', { pid });
      if (!state.buzz.excluded.includes(pid)) state.buzz.excluded.push(pid);
      const next = state.buzz.order.find(o => !state.buzz.excluded.includes(o.pid));
      if (next) { fx('buzz', { pid: next.pid, next: true }); maybeAnswerTimer(); }
      else if (state.settings.rearmOnWrong) arm(true);
      else state.buzz.status = 'closed';
    }
  },
  timerStart: a => startTimer(a.seconds),
  timerStop: () => stopTimer(),
  timerReset: a => { stopTimer(); state.timer.remaining = +a.seconds || state.timer.duration; state.timer.duration = state.timer.remaining; },
  openInput: a => { state.input = { ...emptyInput(), open: true, prompt: a.prompt || '', kind: a.kind || 'text', choices: a.kind === 'choice' ? (a.choices?.length ? a.choices : ['A', 'B', 'C', 'D']) : [] }; fx('input-open'); },
  closeInput: () => { state.input.closed = true; },
  revealInput: () => { state.input.revealed = true; state.input.closed = true; fx('reveal'); },
  hideInput: () => { state.input = emptyInput(); },
  markWinner: a => { const w = state.input.winners; const i = w.indexOf(a.id); if (i >= 0) w.splice(i, 1); else w.push(a.id); },
  lowerThird: a => { Object.assign(state.lowerThird, pickKeys(a, ['visible', 'title', 'subtitle'])); },
  fx: a => { fx(String(a.name), a.data || {}); },
  // Loads a single game workbook, a workbook with a Lineup sheet, or a folder of workbooks (the last two are multi-game shows)
  loadGame: a => {
    const name = path.basename(String(a.file || '')); const full = path.join(GAMES, name);
    if (!name || !fs.existsSync(full)) throw new Error('Not found in the games folder: ' + name);
    if (fs.statSync(full).isDirectory()) return loadShow(name);
    const wb = readXlsx(fs.readFileSync(full));
    if (hasLineup(wb)) return loadShow(name);
    state.lineup = null; setGame(loadWorkbook(wb, name)); checkMedia();
  },
  reloadGame: () => {
    // re-read the Excel file(s) after you edit them, keeping board progress
    const show = { ...state.show };
    if (state.lineup) {
      stashSegment(); const old = state.lineup;
      const fresh2 = buildShow(GAMES, old.source, { readXlsx, loadWorkbook });
      fresh2.items.forEach((it, i) => { const o = old.items[i]; if (o && o.type === it.type) { it.view = o.view; it.addonView = o.addonView; it.visited = o.visited; } });
      state.lineup = fresh2; fresh2.index = Math.min(Math.max(old.index, 0), fresh2.items.length - 1);
      const it = fresh2.items[fresh2.index]; setGame(it.game, { view: it.view, addonView: it.addonView }); it.view = it.addonView = null; it.visited = true;
      state.show = show; checkMedia(); return;
    }
    if (!state.game?.file || !fs.existsSync(path.join(GAMES, state.game.file))) throw new Error('Game file not found in games folder');
    const keepView = state.view, keepAddons = state.addonView, keepType = state.game.type;
    actions.loadGame({ file: state.game.file });
    if (state.game.type === keepType) { state.view = keepView; state.addonView = { ...initAddons(state.game.addons), ...keepAddons }; state.show = show; }
  },
  unloadGame: () => { state.game = null; state.view = {}; state.addonView = {}; state.lineup = null; state.mediaWarnings = []; },
  resetGameView: () => { if (state.game) { state.view = TYPES[state.game.type].init(state.game.data); state.addonView = initAddons(state.game.addons); } },
  // ---- run of show
  lineupGo: a => goSegment(+a.index),
  lineupNext: () => { const L = state.lineup; if (!L) throw new Error('No show loaded'); if (L.index >= L.items.length - 1) throw new Error('That was the last game in the show'); goSegment(L.index + 1); },
  lineupPrev: () => { const L = state.lineup; if (!L) throw new Error('No show loaded'); if (L.index <= 0) throw new Error('This is the first game'); goSegment(L.index - 1); },
  // ---- add-ons (wheel / plinko / dice attached to the current game)
  addon: a => {
    const g = state.game; if (!g) throw new Error('No game loaded');
    return addonAction(g.addons, state.addonView, a, gameCtx(), { type: TYPES[g.type], data: g.data, view: state.view });
  },
  game: a => {
    const g = state.game; if (!g) throw new Error('No game loaded');
    const fn = TYPES[g.type].actions[a.name]; if (!fn) throw new Error('Unknown game action ' + a.name);
    return fn(g.data, state.view, a, gameCtx());
  },
  factoryReset: () => { const keep = { players: state.players.map(p => ({ ...p, score: 0 })), joinUrl: state.joinUrl, show: state.show, theme: state.theme, layouts: state.layouts, feeds: state.feeds, feedLayouts: state.feedLayouts }; state = Object.assign(fresh(), keep); },
};
function setGame(game, saved = {}) {
  clearTimeout(finalizeHandle); stopTimer();
  state.buzz = { status: 'closed', armedAt: 0, order: [], excluded: [] }; state.input = emptyInput(); state.lowerThird.visible = false;
  state.game = game; state.view = saved.view || TYPES[game.type].init(game.data);
  state.addonView = { ...initAddons(game.addons), ...(saved.addonView || {}) };
  if (game.title) state.show.title = game.title;
  state.show.subtitle = game.subtitle || '';
  if (game.theme) applyThemeByName(game.theme);
  if (isHex(game.accent)) { state.show.accent = game.accent; }
  state.note = `Loaded ${game.label}: ${game.title}`;
}
// ---- multi-game shows
function loadShow(source) {
  const show = buildShow(GAMES, source, { readXlsx, loadWorkbook });
  state.lineup = show;
  if (show.theme) applyThemeByName(show.theme);
  if (isHex(show.accent)) state.show.accent = show.accent;
  goSegment(0, true); checkMedia();
  state.note = `Loaded show "${show.title}" — ${show.items.length} games`;
  return { show: show.title, games: show.items.length };
}
// keep the board progress of the game we're leaving, so going back to it picks up where it was
function stashSegment() { const L = state.lineup, cur = L && L.items[L.index]; if (cur && state.game) { cur.view = state.view; cur.addonView = state.addonView; } }
function goSegment(i, initial) {
  const L = state.lineup; if (!L) throw new Error('No show loaded');
  const it = L.items[i]; if (!it) throw new Error('No such game in the lineup');
  stashSegment(); L.index = i;
  setGame(it.game, { view: it.view, addonView: it.addonView });
  if (it.resetScores && !it.visited) { state.players.forEach(p => p.score = 0); state.log = []; }
  it.visited = true; it.view = null; it.addonView = null;
  if (!initial) state.screen = 'title';          // scores carry over; the stream shows the next game's title card until you click Game
  state.note = `Game ${i + 1} of ${L.items.length}: ${it.title}`;
}
function checkMedia() {
  const games = state.lineup ? state.lineup.items.map(it => it.game) : state.game ? [state.game] : [];
  const missing = new Set();
  for (const g of games) for (const f of g.media || []) { try { if (!fs.existsSync(path.join(MEDIA, f))) missing.add(f); } catch {} }
  state.mediaWarnings = [...missing].slice(0, 40);
}
const scr = k => SCREENS.includes(k) ? k : SCREENS.includes(state.screen) ? state.screen : 'game';
const lnum = (v, lo, hi, d) => v == null || isNaN(+v) ? d : Math.max(lo, Math.min(hi, Math.round(+v)));
function feedRect(a, cur) { return { x: lnum(a.x, -1920, 3840, cur.x), y: lnum(a.y, -1080, 2160, cur.y), w: lnum(a.w, 20, 3840, cur.w), h: lnum(a.h, 20, 2160, cur.h), hidden: a.hidden != null ? !!a.hidden : !!cur.hidden }; }
function maybeAnswerTimer() { if (+state.settings.answerSeconds > 0) startTimer(+state.settings.answerSeconds); }
function pickKeys(o, keys) { const r = {}; for (const k of keys) if (o[k] !== undefined) r[k] = o[k]; return r; }
function renumber() { state.players.forEach((p, i) => p.slot = i + 1); }
function newPlayer(name) {
  const p = { id: crypto.randomUUID().slice(0, 8), token: crypto.randomBytes(12).toString('hex'), name, score: 0, slot: state.players.length + 1, color: PLAYER_COLORS[state.players.length % PLAYER_COLORS.length] };
  state.players.push(p); return p;
}

// ------------------------------------------------------------------ player endpoints
function handleBuzz(p, lat) {
  const b = state.buzz;
  if (b.status === 'closed') return { ok: false, status: 'closed' };
  if (b.excluded.includes(p.id)) return { ok: false, status: 'excluded' };
  if (b.order.some(o => o.pid === p.id)) return { ok: true, status: 'already' };
  const now = Date.now();
  const at = Math.max(b.armedAt, now - Math.min(Math.max(+lat || 0, 0), 250));
  const entry = { pid: p.id, at };
  if (b.status === 'armed') {
    b.order.push(entry); b.order.sort((x, y) => x.at - y.at);
    if (b.order.length === 1) {
      // short collection window so latency compensation can re-order near-simultaneous buzzes
      finalizeHandle = setTimeout(() => {
        if (state.buzz.status !== 'armed') return;
        state.buzz.status = 'won'; fx('buzz', { pid: state.buzz.order[0].pid }); gameHook('onBuzz', state.buzz.order[0].pid); maybeAnswerTimer(); changed();
      }, 250);
    }
  } else b.order.push(entry);
  changed();
  return { ok: true, status: 'in', position: b.order.findIndex(o => o.pid === p.id) + 1 };
}

// ------------------------------------------------------------------ http
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.flac': 'audio/flac', '.aac': 'audio/aac', '.opus': 'audio/ogg', '.oga': 'audio/ogg', '.weba': 'audio/webm', '.webm': 'video/webm', '.mp4': 'video/mp4', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
function json(res, code, obj) { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); }
function body(req, limit = 20e6) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > limit) { reject(new Error('Upload too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks))); req.on('error', reject);
  });
}
function serveFile(res, base, rel) {
  const file = path.normalize(path.join(base, decodeURIComponent(rel)));
  if (!file.startsWith(base)) return json(res, 403, { error: 'forbidden' });
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const range = /bytes=(\d*)-(\d*)/.exec(res.req.headers.range || '');
    if (range && st.size) {
      let start = range[1] === '' ? Math.max(0, st.size - +range[2]) : +range[1];
      let end = range[1] !== '' && range[2] !== '' ? Math.min(+range[2], st.size - 1) : st.size - 1;
      if (start > end || start >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
}
const isHost = (req, url) => (req.headers['x-host-key'] || url.searchParams.get('key')) === config.hostKey;

const handler = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');      // overlay pages read their live stream from a neighbouring port
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    if (p === '/events') {
      const role = url.searchParams.get('role') === 'host' && isHost(req, url) ? 'host' : 'public';
      if (url.searchParams.get('role') === 'host' && role !== 'host') return json(res, 401, { error: 'bad host key' });
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      const tok = url.searchParams.get('token'); const pl = tok && state.players.find(x => x.token === tok);
      // which page this is (for the host panel's "is OBS up to date?" check); falls back to the Referer if the page didn't say
      let page = url.searchParams.get('pg') || ''; if (!page) { try { const r = new URL(req.headers.referer); page = r.pathname + r.search; } catch {} }
      const c = { res, role, pid: pl ? pl.id : null, page, cv: +url.searchParams.get('cv') || 0 };
      clients.add(c); if (page.startsWith('/overlay/')) changed(); send(c, 'hello', { pid: c.pid, serverTime: Date.now() });
      send(c, 'state', role === 'host' ? hostState() : withPrivate(publicState(), c.pid));
      if (c.pid) changed();
      req.on('close', () => { clients.delete(c); if (c.pid || c.page.startsWith('/overlay/')) changed(); });
      return;
    }
    if (p === '/api/ping') {
      const tok = url.searchParams.get('token'); const ms = Math.round(+url.searchParams.get('rtt'));
      if (tok && ms > 0 && ms < 60000) { const pl = state.players.find(x => x.token === tok); if (pl) { const prev = pings.get(pl.id); pings.set(pl.id, { ms, t: Date.now() }); if (!prev || Math.abs(prev.ms - ms) > 15) changed(); } }
      return json(res, 200, { t: Date.now() });
    }
    if (p === '/api/health') {
      const expect = ['lib/util.js', 'lib/themes.js', 'lib/addons.js', 'lib/lineup.js', 'public/qr.js', 'public/tables.js', 'public/casino.html', 'public/buzz.html', 'public/host.html', 'public/shared.js', 'public/overlay/board.html', 'public/overlay/sfx.html', 'lib/qr.js', 'lib/casino.js', 'lib/games.js', 'lib/games2.js', 'lib/xlsx.js'];
      const missing = expect.filter(f => !fs.existsSync(path.join(ROOT, f)));
      return json(res, 200, { version: KIT_VERSION, root: isHost(req, url) ? ROOT : undefined, node: process.version, missing, games: listGames().length });
    }
    if (p === '/api/state') {
      // same payload the live stream sends — used by phones that can't hold a streaming connection
      if (url.searchParams.get('role') === 'host') {
        if (!isHost(req, url)) return json(res, 401, { error: 'bad host key' });
        return json(res, 200, { ...hostState(), you: null, recentFx });
      }
      const tok = url.searchParams.get('token'); const pl = tok && state.players.find(x => x.token === tok);
      if (pl) { const was = isOnline(pl.id); seenPolling.set(pl.id, Date.now()); if (!was) changed(); }
      return json(res, 200, { ...withPrivate(publicState(), pl ? pl.id : null), you: pl ? pl.id : null, recentFx });
    }
    if (p === '/api/join' && req.method === 'POST') {
      const a = JSON.parse((await body(req, 1e4)).toString() || '{}');
      let pl = a.token && state.players.find(x => x.token === a.token);
      const name = String(a.name || '').trim().slice(0, 24);
      if (!pl && name) {
        pl = state.players.find(x => x.name.toLowerCase() === name.toLowerCase());
        if (pl && isOnline(pl.id)) return json(res, 409, { error: 'Someone is already playing as that name. Pick another or ask the host.' });
        if (pl) pl.token = crypto.randomBytes(12).toString('hex');
        else if (state.players.length >= (+state.settings.maxPlayers || 12)) return json(res, 403, { error: `The game is full (${state.players.length} players). Ask the host to make room.` });
        else pl = newPlayer(name);
      }
      if (!pl) return json(res, 400, { error: 'Enter your name' });
      changed(); return json(res, 200, { id: pl.id, token: pl.token, name: pl.name });
    }
    if ((p === '/api/buzz' || p === '/api/submit') && req.method === 'POST') {
      const a = JSON.parse((await body(req, 1e4)).toString() || '{}');
      const pl = state.players.find(x => x.token === a.token);
      if (!pl) return json(res, 401, { error: 'Not joined', rejoin: true });
      if (p === '/api/buzz') return json(res, 200, handleBuzz(pl, a.lat));
      const inp = state.input;
      if (!inp.open || inp.closed) return json(res, 400, { error: 'Answers are closed' });
      if (inp.eligible && !inp.eligible.includes(pl.id)) return json(res, 403, { error: "You're not answering this one" });
      inp.responses[pl.id] = String(a.value ?? '').slice(0, 200); fx('submitted', { pid: pl.id }); changed();
      return json(res, 200, { ok: true });
    }
    if (p === '/api/play' && req.method === 'POST') {
      // buttons some games put on a player's phone (e.g. Pyramid clue-giver: Got it / Pass)
      const a = JSON.parse((await body(req, 1e4)).toString() || '{}');
      const pl = state.players.find(x => x.token === a.token);
      if (!pl) return json(res, 401, { error: 'Not joined', rejoin: true });
      const g = state.game; const fn = g && TYPES[g.type].playerActions?.[a.name];
      if (!fn) return json(res, 400, { error: 'Not available right now' });
      const result = fn(g.data, state.view, a, gameCtx(), pl.id); changed(); return json(res, 200, { ok: true, result });
    }
    if (p.startsWith('/m/')) { const f = mediaTokens.get(p.slice(3)); return f ? serveFile(res, MEDIA, f) : json(res, 404, { error: 'expired' }); }
    if (p === '/api/host' && req.method === 'POST') {
      if (!isHost(req, url)) return json(res, 401, { error: 'bad host key' });
      const a = JSON.parse((await body(req, 1e5)).toString() || '{}');
      const fn = actions[a.action]; if (!fn) return json(res, 400, { error: 'unknown action ' + a.action });
      const result = fn(a); changed(); return json(res, 200, { ok: true, result });
    }
    if (p === '/api/import' && req.method === 'POST') {
      if (!isHost(req, url)) return json(res, 401, { error: 'bad host key' });
      const name = path.basename(url.searchParams.get('name') || 'upload.xlsx');
      const buf = await body(req);
      const wbUp = readXlsx(buf);
      if (hasLineup(wbUp)) {   // a show file has to live in the games folder so its game files can be found next to it
        fs.writeFileSync(path.join(GAMES, name), buf); const r = loadShow(name); changed();
        return json(res, 200, { ok: true, type: 'show', title: `${r.show} (${r.games} games)` });
      }
      const game = loadWorkbook(wbUp, name);
      if (url.searchParams.get('save') === '1') fs.writeFileSync(path.join(GAMES, name), buf);
      state.lineup = null; setGame(game); checkMedia(); changed(); return json(res, 200, { ok: true, type: game.type, title: game.title });
    }
    if (p === '/qr.svg') {
      const text = url.searchParams.get('text') || state.joinUrl || (lanUrls()[0] ? lanUrls()[0] + '/buzz' : '');
      if (!text) return json(res, 404, { error: 'No join link yet' });
      try {
        const svg = qrSvg(text, { size: Math.max(64, Math.min(2000, +url.searchParams.get('size') || 512)), margin: url.searchParams.get('margin') != null ? +url.searchParams.get('margin') : 4,
          dark: (url.searchParams.get('dark') || '#000000').slice(0, 24), light: (url.searchParams.get('light') || '#ffffff').slice(0, 24) });
        res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'no-store' });
        return res.end(svg);
      } catch (e) { return json(res, 400, { error: e.message }); }
    }
    if (p === '/api/sounds') { let files = []; try { files = fs.readdirSync(path.join(MEDIA, 'sounds')).filter(f => /\.(mp3|wav|ogg|m4a|flac|aac|opus)$/i.test(f)); } catch {} return json(res, 200, files); }
    if (p.startsWith('/media/')) return serveFile(res, MEDIA, p.slice(7));
    if (p === '/' ) { res.writeHead(302, { Location: '/buzz' }); return res.end(); }
    if (p === '/host' || p === '/buzz' || p === '/casino') return serveFile(res, PUBLIC, p + '.html');
    if (/^\/overlay\/[a-z-]+$/.test(p)) return serveFile(res, PUBLIC, p + '.html');
    return serveFile(res, PUBLIC, p.slice(1));
  } catch (e) {
    return json(res, 400, { error: e.message });
  }
};
const server = http.createServer(handler);
// extra ports for live connections only; if one is taken the pages fall back to the main port by themselves
for (let i = 1; i <= EXTRA_PORTS; i++) http.createServer(handler).on('error', () => {}).listen(config.port + i);

server.listen(config.port, () => {
  const L = `http://localhost:${config.port}`;
  console.log(`\n  ==============  BOOTY BUDDY v${KIT_VERSION}  ==============`);
  console.log(`  Running from: ${ROOT}`);
  console.log(`  HOST PANEL (keep private):  ${L}/host?key=${config.hostKey}`);
  console.log(`  Overlays for OBS:           ${L}/overlay/board   (see docs/OBS-Guide)`);
  console.log(`  Players on your network:    ${lanUrls().map(u => u + '/buzz').join('  ') || '(none)'}`);
  console.log('  Remote players need a tunnel link — see README.\n');
  if (config.autoTunnel) startTunnel();
  if (process.argv.includes('--open')) {
    const url = `${L}/host?key=${config.hostKey}`;
    const cmd = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['explorer', [url]] : ['xdg-open', [url]];
    try { spawn(cmd[0], cmd[1], { detached: true, stdio: 'ignore', windowsHide: true }).on('error', () => {}).unref(); } catch {}
  }
});
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${config.port} is busy. Is the server already running? Change "port" in data/config.json.` : e); process.exit(1); });

// ------------------------------------------------------------------ optional Cloudflare quick tunnel
function startTunnel() {
  const candidates = [path.join(ROOT, process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared'), '/opt/homebrew/bin/cloudflared', '/usr/local/bin/cloudflared',
    'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe', 'C:\\Program Files\\cloudflared\\cloudflared.exe', 'cloudflared'];
  const exe = candidates.find(c => c === 'cloudflared' || fs.existsSync(c));
  let child;
  try { child = spawn(exe, ['tunnel', '--no-autoupdate', '--url', `http://localhost:${config.port}`], { windowsHide: true }); } catch { return; }
  child.on('error', () => console.log('  (Tip: install "cloudflared" to get an automatic public buzzer link for remote players. See README.)\n'));
  const onData = d => {
    const m = String(d).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (m && state.joinUrl !== m[0] + '/buzz') {
      state.joinUrl = m[0] + '/buzz'; changed();
      console.log(`  PUBLIC PLAYER LINK: ${state.joinUrl}\n  (Send this to players in Discord. It changes each time you restart.)\n`);
    }
  };
  child.stdout.on('data', onData); child.stderr.on('data', onData);
  const kill = () => { try { child.kill(); } catch {} };
  process.on('exit', kill); process.on('SIGINT', () => { kill(); process.exit(0); }); process.on('SIGTERM', () => { kill(); process.exit(0); });
}
