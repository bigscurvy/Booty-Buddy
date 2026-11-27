// Small helpers shared by the Excel parsers.
'use strict';
const norm = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const str = v => (v === undefined || v === null) ? '' : String(v).trim();
const num = (v, d = 0) => { const n = Number(String(v ?? '').replace(/[$,%\s]/g, '')); return str(v) === '' || isNaN(n) ? d : n; };
const yes = v => v === true || /^(y|yes|true|1|x|on)$/i.test(str(v));
function findSheet(wb, ...names) { const keys = Object.keys(wb); for (const n of names) { const k = keys.find(k => norm(k) === norm(n)); if (k) return wb[k]; } return null; }
function objects(rows) {
  if (!rows) return [];
  const hi = rows.findIndex(r => r && r.some(c => str(c) !== '')); if (hi < 0) return [];
  const headers = rows[hi].map(norm); const out = [];
  for (const r of rows.slice(hi + 1)) { if (!r || !r.some(c => str(c) !== '')) continue; const o = {}; headers.forEach((h, i) => { if (h) o[h] = r[i]; }); out.push(o); }
  return out;
}
const pick = (o, ...keys) => { for (const k of keys) if (o[norm(k)] !== undefined && str(o[norm(k)]) !== '') return o[norm(k)]; return ''; };
function readShowSheet(wb) {
  const rows = findSheet(wb, 'Show', 'Settings'); const info = {};
  if (rows) for (const r of rows) if (r && str(r[0])) info[norm(r[0])] = str(r[1]);
  return info;
}
module.exports = { norm, str, num, yes, findSheet, objects, pick, readShowSheet };
