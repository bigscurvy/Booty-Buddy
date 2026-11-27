// Overlay themes: built-in presets plus whatever the host saves from the control panel.
'use strict';
const KEYS = ['accent', 'panel', 'panel2', 'tile', 'tile2', 'tileEdge', 'tileLine', 'text', 'muted', 'good', 'bad', 'door', 'wofFrame', 'wofTile'];
const C = (...v) => Object.fromEntries(KEYS.map((k, i) => [k, v[i]]));
const base = { backdropImage: '', displayFont: 'Anton', bodyFont: 'Inter', radius: 18, panelOpacity: 93, panelStyle: 'solid', backdrop: 'none', marquee: false, titleFx: 'none' };
const PRESETS = {
  classic: { label: 'Classic Blue', ...base,
    colors: C('#ffc233', '#0b1340', '#16226b', '#0f1c8a', '#2446c7', '#060c3d', '#9fb3ff', '#ffffff', '#aab3e6', '#2ee59d', '#ff4d6d', '#7a1fa2', '#0a3d2e', '#1ba34f') },
  vegas: { label: 'Vegas Gold', ...base, displayFont: 'Alfa Slab One', panelStyle: 'gold', backdrop: 'vegas', marquee: true, titleFx: 'shine',
    colors: C('#ffd24a', '#140c05', '#2b1a08', '#3a0a0f', '#8a1420', '#120406', '#f7d77a', '#fff8e1', '#d9c49a', '#3ddc84', '#ff5a5f', '#8a1420', '#2b1a08', '#b8860b') },
  neon: { label: 'Neon Night', ...base, displayFont: 'Righteous', bodyFont: 'Poppins', panelStyle: 'neon', backdrop: 'grid', titleFx: 'neon', radius: 14, panelOpacity: 88,
    colors: C('#00f0ff', '#0a0420', '#1b0b3d', '#1a0b4f', '#5b1fd1', '#06021a', '#ff3df2', '#ffffff', '#b9a8ff', '#39ff88', '#ff2e6e', '#5b1fd1', '#120637', '#ff3df2') },
  retro: { label: 'Retro 70s', ...base, displayFont: 'Bungee', bodyFont: 'Nunito', panelStyle: 'flat', backdrop: 'starburst', titleFx: 'extrude', radius: 30, panelOpacity: 100,
    colors: C('#ffb000', '#4a1d0a', '#7a3411', '#b8480f', '#e8742a', '#35140a', '#ffe1a8', '#fff3dc', '#f2c999', '#9bd35a', '#e2452b', '#b8480f', '#4a1d0a', '#e8742a') },
  crimson: { label: 'Showtime Red', ...base, displayFont: 'Bebas Neue', panelStyle: 'gold', backdrop: 'curtain', marquee: true, titleFx: 'shine',
    colors: C('#ffd166', '#3d0610', '#6e0c1c', '#8f1226', '#c8263f', '#2a040b', '#ffd9a0', '#ffffff', '#f0b8c0', '#4ade80', '#ff7a7a', '#1d3f9c', '#3d0610', '#c8263f') },
  emerald: { label: 'Emerald Casino', ...base, displayFont: 'Alfa Slab One', bodyFont: 'Montserrat', panelStyle: 'gold', backdrop: 'spotlights',
    colors: C('#f4c95d', '#052e22', '#0b4a36', '#0a5c3f', '#16845b', '#031c15', '#bfe8cf', '#ffffff', '#a8d5bf', '#7dffb0', '#ff6b6b', '#0b4a36', '#052e22', '#16845b') },
  candy: { label: 'Candy Pop', ...base, displayFont: 'Luckiest Guy', bodyFont: 'Fredoka', panelStyle: 'flat', backdrop: 'dots', titleFx: 'bounce', radius: 36, panelOpacity: 100,
    colors: C('#ffe14d', '#7a1fa2', '#c2379c', '#ff4fa3', '#ff86c2', '#5b1280', '#ffffff', '#ffffff', '#ffd6ef', '#5dfdcb', '#ff3d3d', '#16b8c9', '#7a1fa2', '#16b8c9') },
  mono: { label: 'Clean Slate', ...base, displayFont: 'Oswald', bodyFont: 'Inter', panelStyle: 'glass', backdrop: 'gradient', radius: 10, panelOpacity: 80,
    colors: C('#ffffff', '#12151c', '#232834', '#232834', '#3a4254', '#0b0d12', '#8a93a8', '#ffffff', '#aab2c5', '#4ade80', '#f87171', '#3a4254', '#12151c', '#4b556b') },
};
// ---- holiday themes
Object.assign(PRESETS, {
  christmas: { label: 'Classic Christmas', ...base, displayFont: 'Mountains of Christmas', bodyFont: 'Nunito', panelStyle: 'gold', backdrop: 'snow', marquee: true, titleFx: 'shine', radius: 22,
    colors: C('#ffd166', '#0b3d1f', '#14602f', '#a3121f', '#d62839', '#5c0a12', '#ffe9a8', '#ffffff', '#cfe8d2', '#7dffb0', '#ff6b6b', '#a3121f', '#5c0a12', '#14602f') },
  winter: { label: 'Winter Wonderland', ...base, displayFont: 'Bebas Neue', bodyFont: 'Poppins', panelStyle: 'glass', backdrop: 'snow', titleFx: 'shine', radius: 26, panelOpacity: 78,
    colors: C('#bfe9ff', '#0c2340', '#1d4e89', '#1d4e89', '#4a90d9', '#08182e', '#e6f6ff', '#ffffff', '#b5d3ee', '#7dffd0', '#ff8fa3', '#4a90d9', '#0c2340', '#4a90d9') },
  candycane: { label: 'Candy Cane', ...base, displayFont: 'Luckiest Guy', bodyFont: 'Fredoka', panelStyle: 'flat', backdrop: 'candycane', titleFx: 'bounce', radius: 34, panelOpacity: 100,
    colors: C('#fff3c4', '#b0101c', '#e02433', '#0f6b3a', '#1c9a57', '#083d21', '#ffffff', '#ffffff', '#ffd9dc', '#9dffb8', '#ffe14d', '#0f6b3a', '#7a0b14', '#0f6b3a') },
  holidaylights: { label: 'Holiday Lights', ...base, displayFont: 'Righteous', bodyFont: 'Montserrat', panelStyle: 'solid', backdrop: 'xmaslights', marquee: true, titleFx: 'neon', radius: 18, panelOpacity: 90,
    colors: C('#ffcf5c', '#0a1a2f', '#122b4a', '#12402b', '#1f7a4d', '#071c13', '#ffcf5c', '#ffffff', '#a9bfd6', '#5dfdcb', '#ff5d5d', '#8f1226', '#0a1a2f', '#1f7a4d') },
});
const ENUMS = {
  panelStyle: ['solid', 'glass', 'neon', 'gold', 'flat', 'outline'],
  backdrop: ['none', 'gradient', 'spotlights', 'stage', 'studio', 'starburst', 'curtain', 'grid', 'sunset', 'lasers', 'aurora', 'bokeh', 'dots', 'stripes', 'checker', 'confetti', 'felt', 'vegas', 'snow', 'candycane', 'xmaslights', 'image'],
  titleFx: ['none', 'shine', 'neon', 'extrude', 'bounce'],
};
const clone = o => JSON.parse(JSON.stringify(o));
const defaultTheme = () => ({ preset: 'classic', ...clone(PRESETS.classic) });
const norm = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Merge a (possibly partial, possibly hand-edited) theme over a known-good one; anything invalid is dropped.
function sanitize(patch, onto = defaultTheme()) {
  const t = clone(onto); patch = patch || {};
  for (const k of KEYS) { const v = patch.colors?.[k]; if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) t.colors[k] = v.toLowerCase(); }
  for (const [k, list] of Object.entries(ENUMS)) if (list.includes(patch[k])) t[k] = patch[k];
  for (const k of ['displayFont', 'bodyFont']) if (typeof patch[k] === 'string' && /^[\w .'-]{1,40}$/.test(patch[k].trim())) t[k] = patch[k].trim();
  if (patch.radius != null && !isNaN(+patch.radius)) t.radius = Math.max(0, Math.min(60, Math.round(+patch.radius)));
  if (patch.panelOpacity != null && !isNaN(+patch.panelOpacity)) t.panelOpacity = Math.max(0, Math.min(100, Math.round(+patch.panelOpacity)));
  if (patch.marquee != null) t.marquee = !!patch.marquee;
  // a picture from the media folder (or an https link) used when backdrop is "image"
  if (typeof patch.backdropImage === 'string') t.backdropImage = patch.backdropImage.replace(/['"()\\<>\s]+/g, m => /^\s+$/.test(m) ? ' ' : '').trim().slice(0, 300);
  t.backdropImage ||= '';
  if (typeof patch.preset === 'string') t.preset = patch.preset.slice(0, 40);
  if (typeof patch.label === 'string') t.label = patch.label.slice(0, 40);
  t.edited = !!patch.edited;      // changed since it was picked, not yet saved back to its theme
  return t;
}
// Find a preset by key or label ("Vegas Gold", "vegas", a saved custom name…)
function findPreset(name, custom = {}) {
  const n = norm(name); if (!n) return null;
  for (const [k, p] of Object.entries(custom)) if (norm(k) === n || norm(p.label) === n) return { key: k, theme: sanitize(p) };
  for (const [k, p] of Object.entries(PRESETS)) if (norm(k) === n || norm(p.label) === n) return { key: k, theme: sanitize(p) };
  return null;
}
module.exports = { PRESETS, ENUMS, KEYS, defaultTheme, sanitize, findPreset };
