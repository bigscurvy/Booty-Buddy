// A "show" is several games played back to back with scores carried through.
// It comes from ONE workbook with a "Lineup" sheet, or from a FOLDER of game workbooks inside games/.
'use strict';
const fs = require('fs');
const path = require('path');
const { norm, str, yes, findSheet, objects, pick, readShowSheet } = require('./util');

const isXlsx = f => /\.xlsx$/i.test(f) && !f.startsWith('~$');
const natural = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
const LINEUP_NAMES = ['Lineup', 'Line Up', 'Run of Show', 'Running Order'];
const hasLineup = wb => !!findSheet(wb, ...LINEUP_NAMES);

// Sheets named "<prefix> <Sheet>" (e.g. "J Round 1", "WOF Puzzles") become a workbook of their own with the prefix removed.
function subWorkbook(wb, prefix) {
  const out = {}; const p = norm(prefix);
  for (const [name, rows] of Object.entries(wb)) {
    const m = /^(\S+?)[\s\-_:.|]+(.+)$/.exec(name.trim());
    if (m && norm(m[1]) === p) out[m[2].trim()] = rows;
  }
  return out;
}

// Returns { name, title, source, items:[{ title, type, label, game, notes, resetScores, theme }] }
function buildShow(gamesDir, source, { readXlsx, loadWorkbook }) {
  const full = path.join(gamesDir, source);
  if (!full.startsWith(gamesDir) || !fs.existsSync(full)) throw new Error(`"${source}" was not found in the games folder`);
  const read = file => readXlsx(fs.readFileSync(file));
  let manifest = null, manifestDir = gamesDir, files = [];
  if (fs.statSync(full).isDirectory()) {
    manifestDir = full;
    files = fs.readdirSync(full).filter(isXlsx).sort(natural);
    if (!files.length) throw new Error(`The folder "${source}" has no .xlsx game files in it`);
    for (const f of files) { let wb; try { wb = read(path.join(full, f)); } catch { continue; } if (hasLineup(wb)) { manifest = { wb, file: f }; break; } }
  } else {
    const wb = read(full);
    if (!hasLineup(wb)) throw new Error(`"${source}" has no Lineup sheet`);
    manifest = { wb, file: path.basename(source) }; manifestDir = path.dirname(full);
  }

  const showInfo = manifest ? readShowSheet(manifest.wb) : {};
  let rows;
  if (manifest) {
    rows = objects(findSheet(manifest.wb, ...LINEUP_NAMES)).map((o, i) => ({
      order: Number(pick(o, 'Order', '#', 'No')) || i + 1, i,
      file: str(pick(o, 'File', 'Game File', 'Workbook')), prefix: str(pick(o, 'Sheet Prefix', 'Prefix', 'Sheets', 'Tab Prefix')),
      overrides: { gametype: str(pick(o, 'Game Type', 'Type', 'Game')), title: str(pick(o, 'Title')), subtitle: str(pick(o, 'Subtitle')), accentcolor: str(pick(o, 'Accent Color', 'Accent')), theme: str(pick(o, 'Theme')) },
      notes: str(pick(o, 'Notes', 'Host Notes')), resetScores: yes(pick(o, 'Reset Scores', 'Reset')), skip: str(pick(o, 'Enabled', 'Play')) !== '' && !yes(pick(o, 'Enabled', 'Play')),
    })).filter(r => !r.skip && (r.file || r.prefix)).sort((a, b) => a.order - b.order || a.i - b.i);
    if (!rows.length) throw new Error('The Lineup sheet is empty. Add one row per game with a File or a Sheet Prefix.');
  } else rows = files.map(f => ({ file: f, prefix: '', overrides: {}, notes: '', resetScores: false }));

  const items = [], errors = [];
  rows.forEach((r, n) => {
    const tag = `Game ${n + 1}${r.file ? ` (${r.file})` : ` (sheets "${r.prefix} …")`}`;
    try {
      let wb, fileName;
      if (r.file) {
        const f = /\.xlsx$/i.test(r.file) ? r.file : r.file + '.xlsx';
        const found = [path.join(manifestDir, f), path.join(gamesDir, f)].find(p => p.startsWith(gamesDir) && fs.existsSync(p));
        if (!found) throw new Error(`file not found — put "${f}" next to the lineup file or in the games folder`);
        wb = read(found); fileName = path.basename(f);
        if (r.prefix) wb = subWorkbook(wb, r.prefix);
      } else {
        wb = subWorkbook(manifest.wb, r.prefix);
        if (!Object.keys(wb).length) throw new Error(`no sheets start with "${r.prefix} " — name them like "${r.prefix} Questions"`);
        fileName = (r.overrides.title || r.prefix) + '.xlsx';
      }
      const ov = Object.fromEntries(Object.entries(r.overrides).filter(([, v]) => v !== ''));
      const game = loadWorkbook(wb, fileName, ov);
      items.push({ title: game.title, type: game.type, label: game.label, game, notes: r.notes, resetScores: !!r.resetScores, view: null, addonView: null, visited: false });
    } catch (e) { errors.push(`${tag}: ${e.message}`); }
  });
  if (errors.length) throw new Error('Show not loaded — fix these first:  ' + errors.join('  |  '));
  const name = path.basename(source).replace(/\.xlsx$/i, '');
  return { name, source, title: showInfo.title || name, subtitle: showInfo.subtitle || '', theme: showInfo.theme || '', accent: showInfo.accentcolor || showInfo.accent || '', items, index: -1 };
}

// Folders inside games/ that hold workbooks can be loaded as a show.
function listShowFolders(gamesDir) {
  try { return fs.readdirSync(gamesDir, { withFileTypes: true }).filter(d => d.isDirectory() && !d.name.startsWith('.') && !d.name.startsWith('_')).map(d => d.name)
    .filter(n => { try { return fs.readdirSync(path.join(gamesDir, n)).some(isXlsx); } catch { return false; } }).sort(natural); } catch { return []; }
}
module.exports = { buildShow, listShowFolders, hasLineup };
