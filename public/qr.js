// Tiny QR code generator (byte mode, error correction level M, versions 1-6).
// Runs in the browser (window.QR) and in Node (require). No dependencies.
'use strict';
const utf8 = s => Array.from(new TextEncoder().encode(String(s)));

// total codewords, EC codewords per block, number of blocks  (level M, versions 1-6)
const VERSIONS = {
  1: { total: 26, ec: 10, blocks: 1, align: [] },
  2: { total: 44, ec: 16, blocks: 1, align: [6, 18] },
  3: { total: 70, ec: 26, blocks: 1, align: [6, 22] },
  4: { total: 100, ec: 18, blocks: 2, align: [6, 26] },
  5: { total: 134, ec: 24, blocks: 2, align: [6, 30] },
  6: { total: 172, ec: 16, blocks: 4, align: [6, 34] },
};

// ---- GF(256) arithmetic for Reed-Solomon
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const mul = (a, b) => (a && b) ? EXP[LOG[a] + LOG[b]] : 0;

function rsGenerator(n) {
  let poly = [1];
  for (let i = 0; i < n; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) { next[j] ^= poly[j]; next[j + 1] ^= mul(poly[j], EXP[i]); }
    poly = next;
  }
  return poly;
}
function rsEncode(data, ecLen) {
  const gen = rsGenerator(ecLen); const res = new Array(ecLen).fill(0);
  for (const byte of data) {
    const factor = byte ^ res[0];
    res.shift(); res.push(0);
    if (factor) for (let i = 0; i < ecLen; i++) res[i] ^= mul(gen[i + 1], factor);
  }
  return res;
}

function encodeBytes(text, version) {
  const bytes = utf8(text);
  const v = VERSIONS[version];
  const dataCodewords = v.total - v.ec * v.blocks;
  const bits = [];
  const push = (value, len) => { for (let i = len - 1; i >= 0; i--) bits.push((value >> i) & 1); };
  push(0b0100, 4); push(bytes.length, 8);
  for (const b of bytes) push(b, 8);
  for (let i = 0; i < 4 && bits.length < dataCodewords * 8; i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const codewords = [];
  for (let i = 0; i < bits.length; i += 8) codewords.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let i = 0; codewords.length < dataCodewords; i++) codewords.push(i % 2 ? 0x11 : 0xec);
  // split into blocks, Reed-Solomon each, then interleave
  const perBlock = Math.floor(dataCodewords / v.blocks), extra = dataCodewords % v.blocks;
  const dataBlocks = [], ecBlocks = []; let at = 0;
  for (let b = 0; b < v.blocks; b++) {
    const len = perBlock + (b >= v.blocks - extra ? 1 : 0);
    const block = codewords.slice(at, at + len); at += len;
    dataBlocks.push(block); ecBlocks.push(rsEncode(block, v.ec));
  }
  const out = [];
  for (let i = 0; i < Math.max(...dataBlocks.map(b => b.length)); i++) for (const b of dataBlocks) if (i < b.length) out.push(b[i]);
  for (let i = 0; i < v.ec; i++) for (const b of ecBlocks) out.push(b[i]);
  return out;
}

function capacity(version) { const v = VERSIONS[version]; return v.total - v.ec * v.blocks - 2; }

const MASKS = [
  (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => (r * c) % 2 + (r * c) % 3 === 0,
  (r, c) => ((r * c) % 2 + (r * c) % 3) % 2 === 0, (r, c) => ((r + c) % 2 + (r * c) % 3) % 2 === 0,
];

function buildMatrix(version, codewords, mask) {
  const size = version * 4 + 17;
  const m = Array.from({ length: size }, () => new Array(size).fill(null)); // null = free
  const set = (r, c, v) => { if (r >= 0 && c >= 0 && r < size && c < size) m[r][c] = v; };
  const finder = (r0, c0) => {
    for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
      const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
      const dark = inside && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
      set(r0 + r, c0 + c, dark ? 1 : 0);
    }
  };
  finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
  for (let i = 8; i < size - 8; i++) { m[6][i] = i % 2 === 0 ? 1 : 0; m[i][6] = i % 2 === 0 ? 1 : 0; }
  const al = VERSIONS[version].align;
  for (const r of al) for (const c of al) {
    if ((r <= 8 && c <= 8) || (r <= 8 && c >= size - 9) || (r >= size - 9 && c <= 8)) continue;
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++)
      m[r + dr][c + dc] = (Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0)) ? 1 : 0;
  }
  m[size - 8][8] = 1; // always-dark module
  // reserve format areas
  const reserved = [];
  for (let i = 0; i <= 8; i++) { reserved.push([8, i], [i, 8]); }
  for (let i = 0; i < 8; i++) { reserved.push([8, size - 1 - i], [size - 1 - i, 8]); }
  for (const [r, c] of reserved) if (m[r][c] === null) m[r][c] = 0;
  // data placement, zig-zag from bottom right
  let bitIndex = 0; const bitAt = i => (codewords[i >> 3] >> (7 - (i & 7))) & 1;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col = 5;
    for (let i = 0; i < size; i++) {
      const row = upward ? size - 1 - i : i;
      for (let k = 0; k < 2; k++) {
        const c = col - k;
        if (m[row][c] !== null) continue;
        let bit = bitIndex < totalBits ? bitAt(bitIndex) : 0; bitIndex++;
        if (MASKS[mask](row, c)) bit ^= 1;
        m[row][c] = bit;
      }
    }
    upward = !upward;
  }
  // format information (EC level M = 0b00) with BCH(15,5) and mask pattern 101010000010010
  let fmt = (0b00 << 3) | mask, rem = fmt;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ (((rem >> 9) & 1) * 0b10100110111);
  const bitsFmt = ((fmt << 10) | rem) ^ 0b101010000010010;
  const fbit = i => (bitsFmt >> i) & 1;   // bit 14 is placed first
  for (let i = 0; i <= 5; i++) m[8][i] = fbit(14 - i);
  m[8][7] = fbit(8); m[8][8] = fbit(7); m[7][8] = fbit(6);
  for (let i = 0; i <= 5; i++) m[5 - i][8] = fbit(5 - i);
  for (let i = 0; i <= 6; i++) m[size - 1 - i][8] = fbit(14 - i);
  for (let i = 0; i <= 7; i++) m[8][size - 8 + i] = fbit(7 - i);
  return m;
}

function penalty(m) {
  const n = m.length; let score = 0;
  const run = line => { let s = 0, last = -1, len = 0; for (const v of line) { if (v === last) { len++; if (len === 5) s += 3; else if (len > 5) s++; } else { last = v; len = 1; } } return s; };
  for (let i = 0; i < n; i++) { score += run(m[i]); score += run(m.map(r => r[i])); }
  for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) {
    const v = m[r][c]; if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) score += 3;
  }
  const pat = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], pat2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
  const hasPat = (line, i, p) => p.every((v, k) => line[i + k] === v);
  for (let i = 0; i < n; i++) {
    const row = m[i], col = m.map(r => r[i]);
    for (let j = 0; j + 11 <= n; j++) { if (hasPat(row, j, pat) || hasPat(row, j, pat2)) score += 40; if (hasPat(col, j, pat) || hasPat(col, j, pat2)) score += 40; }
  }
  const dark = m.flat().filter(v => v).length, total = n * n;
  score += Math.floor(Math.abs(dark * 100 / total - 50) / 5) * 10;
  return score;
}

function qrMatrix(text, forceVersion, forceMask) {
  const len = utf8(text).length;
  let version = forceVersion;
  if (!version) { version = Object.keys(VERSIONS).map(Number).find(v => capacity(v) >= len); if (!version) throw new Error('Text too long for this QR code (max ~106 characters)'); }
  if (capacity(version) < len) throw new Error('Text too long for this QR version');
  const codewords = encodeBytes(text, version);
  if (forceMask != null) return buildMatrix(version, codewords, forceMask);
  let best = null, bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) { const m = buildMatrix(version, codewords, mask); const p = penalty(m); if (p < bestScore) { bestScore = p; best = m; } }
  return best;
}

function qrSvg(text, { size = 512, margin = 4, dark = '#000000', light = '#ffffff', round = false } = {}) {
  const m = qrMatrix(text);
  const n = m.length, total = n + margin * 2;
  let path = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (m[r][c]) path += `M${c + margin} ${r + margin}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges">` +
    `<rect width="${total}" height="${total}" fill="${light}"/><path d="${path}" fill="${dark}"/></svg>`;
}

const API = { qrMatrix, qrSvg, capacity };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
if (typeof window !== 'undefined') window.QR = API;
