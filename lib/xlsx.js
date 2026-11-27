// Minimal, dependency-free .xlsx reader.
// Returns { "Sheet Name": [ [cell, cell, ...], ... ], ... } with values as strings/numbers.
'use strict';
const zlib = require('zlib');

function unzip(buf) {
  // Find End Of Central Directory record
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Not a valid .xlsx file (zip directory not found)');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = {};
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOff = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    const lNameLen = buf.readUInt16LE(localOff + 26);
    const lExtraLen = buf.readUInt16LE(localOff + 28);
    const start = localOff + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(start, start + compSize);
    files[name] = () => method === 0 ? raw : zlib.inflateRawSync(raw);
  }
  return files;
}

const decode = s => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&amp;/g, '&');

const textOf = xml => {
  let out = '';
  const re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g; let m;
  while ((m = re.exec(xml))) out += m[1];
  // skip phonetic runs
  return decode(out);
};

function colIndex(ref) {
  const letters = ref.replace(/[0-9]/g, '');
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function readXlsx(buf) {
  const files = unzip(buf);
  const get = name => { const k = Object.keys(files).find(f => f.toLowerCase() === name.toLowerCase()); return k ? files[k]().toString('utf8') : null; };
  const wb = get('xl/workbook.xml');
  if (!wb) throw new Error('Not a valid .xlsx file (workbook missing)');
  const rels = get('xl/_rels/workbook.xml.rels') || '';
  const relMap = {};
  rels.replace(/<Relationship\b([^>]*)\/?>/g, (_, a) => {
    const id = (a.match(/\bId="([^"]+)"/) || [])[1];
    const target = (a.match(/\bTarget="([^"]+)"/) || [])[1];
    if (id && target) relMap[id] = target.replace(/^\/?xl\//, '').replace(/^\//, '');
  });
  const shared = [];
  const ss = get('xl/sharedStrings.xml');
  if (ss) ss.replace(/<si>([\s\S]*?)<\/si>/g, (_, si) => { shared.push(textOf(si.replace(/<rPh[\s\S]*?<\/rPh>/g, ''))); });

  const out = {};
  wb.replace(/<sheet\b([^>]*)\/?>/g, (_, a) => {
    const name = decode((a.match(/\bname="([^"]*)"/) || [])[1] || '');
    const rid = (a.match(/\br:id="([^"]+)"/) || a.match(/\bid="([^"]+)"/) || [])[1];
    const target = relMap[rid];
    if (!target) return;
    const xml = get('xl/' + target);
    if (!xml) return;
    const rows = [];
    const rowRe = /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g; let rm;
    while ((rm = rowRe.exec(xml))) {
      const rIdx = +((rm[1].match(/\br="(\d+)"/) || [])[1] || rows.length + 1) - 1;
      const row = [];
      const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g; let cm; let auto = 0;
      while ((cm = cellRe.exec(rm[2] || ''))) {
        const attrs = cm[1]; const inner = cm[2] || '';
        const ref = (attrs.match(/\br="([A-Z]+\d+)"/) || [])[1];
        const ci = ref ? colIndex(ref) : auto; auto = ci + 1;
        const t = (attrs.match(/\bt="([^"]+)"/) || [])[1];
        const v = (inner.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
        let val = '';
        if (t === 's') val = shared[+v] ?? '';
        else if (t === 'inlineStr') val = textOf(inner);
        else if (t === 'b') val = v === '1';
        else if (t === 'str' || t === 'e') val = v != null ? decode(v) : '';
        else if (v != null) { const num = Number(v); val = isNaN(num) ? decode(v) : num; }
        row[ci] = val;
      }
      for (let i = 0; i < row.length; i++) if (row[i] === undefined) row[i] = '';
      rows[rIdx] = row;
    }
    for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
    out[name] = rows;
  });
  return out;
}

module.exports = { readXlsx };
