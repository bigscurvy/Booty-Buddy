// Shared client helpers for all pages
window.GS = (() => {
  const qs = new URLSearchParams(location.search);
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v; else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'html') el.innerHTML = v; else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : String(kid));
    return el;
  };
  const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  function hostKey() { const k = qs.get('key'); if (k) store.set('gs-host-key', k); return k || store.get('gs-host-key') || ''; }
  // Live updates: Server-Sent Events, with automatic polling fallback for phones on
  // networks (or proxies) where streaming connections don't get through.
  function connect({ role = 'public', token = '', onState, onFx, onHello, onStatus }) {
    let es = null, poll = null, lastSse = 0, lastFxSeq = 0, helloDone = false, closed = false, pageV = null;
    const isOverlay = location.pathname.startsWith('/overlay/');
    // a page left open across an update (an OBS browser source, a phone) reloads itself so it never runs old code against a new server
    // ?screen=title (the layout editor's preview) shows that screen and its layout instead of whatever is live
    const forced = role !== 'host' && qs.get('screen');
    const got = s => { if (forced) { s.screen = forced; s.layout = (s.layouts || {})[forced] || {}; } if (role !== 'host' && s.v) { if (!pageV) pageV = s.v; else if (pageV !== s.v) { location.reload(); return; } } onState && onState(s); };
    const url = path => {
      const u = new URL(path, location.origin);
      u.searchParams.set('role', role);
      if (role === 'host') u.searchParams.set('key', hostKey());
      if (token) u.searchParams.set('token', token);
      u.searchParams.set('cv', '1'); u.searchParams.set('pg', location.pathname + location.search);   // lets the host panel see which overlay pages are open and current
      return u;
    };
    // Spread the long-lived connections over the kit's extra ports so one browser (OBS!) can hold more than six at once:
    // host panel → +5, layout-editor previews → +4, nameplates 1-4 → +1, 5-8 → +2, 9-12 → +3, the five main overlays stay on the main port.
    let shard = 0, shardOk = false;
    if (location.port && (isOverlay || role === 'host')) {
      const slot = /\/overlay\/player/.test(location.pathname) ? Math.max(1, +qs.get('slot') || 1) : 0;
      shard = role === 'host' ? 5 : demo ? 4 : slot ? 1 + Math.min(2, Math.floor((slot - 1) / 4)) : 0;
    }
    const fire = f => {
      if (!f || f.seq <= lastFxSeq) return; lastFxSeq = f.seq;
      // host pressed "Save layout & refresh" / "Reload overlays": only pages that were already open when it was pressed reload
      if (f.name === 'reload') { if (isOverlay && f.t > performance.timeOrigin + 1500 && Date.now() - f.t < 10000) location.reload(); return; }
      onFx && onFx(f);
    };
    function openSse() {
      const u = url('/events'); if (shard) u.port = String(+location.port + shard);
      try { es = new EventSource(u); } catch { return startPoll(); }
      es.addEventListener('state', e => { shardOk = true; lastSse = Date.now(); stopPoll(); onStatus && onStatus(true); got(JSON.parse(e.data)); });
      es.addEventListener('fx', e => fire(JSON.parse(e.data)));
      es.addEventListener('hello', e => { helloDone = true; onHello && onHello(JSON.parse(e.data)); });
      es.onopen = () => onStatus && onStatus(true);
      es.onerror = () => {
        // the extra port isn't there (taken by another program): go back to the main one
        if (shard && !shardOk) { shard = 0; try { es.close(); } catch {} es = null; if (!closed) openSse(); return; }
        onStatus && onStatus(false);
        if (es && es.readyState === 2) { try { es.close(); } catch {} es = null; startPoll(); if (!closed) setTimeout(() => { if (!closed && !es) openSse(); }, 5000); }
      };
    }
    async function tick() {
      try {
        const r = await fetch(url('/api/state'), { cache: 'no-store' });
        if (!r.ok) throw new Error('state ' + r.status);
        const s = await r.json();
        onStatus && onStatus(true);
        if (!helloDone) { helloDone = true; onHello && onHello({ pid: s.you ?? null, serverTime: Date.now() }); }
        got(s);
        (s.recentFx || []).forEach(fire);
      } catch { onStatus && onStatus(false); }
    }
    function startPoll() { if (poll || closed) return; poll = setInterval(tick, 1500); tick(); }
    function stopPoll() { if (poll) { clearInterval(poll); poll = null; } }
    openSse();
    // if the stream never delivers (blocked, buffered by a proxy, asleep), fall back to polling
    const watchdog = setInterval(() => { if (!closed && Date.now() - lastSse > 8000) startPoll(); }, 2000);
    return {
      reconnect(newToken) { token = newToken; helloDone = false; try { es && es.close(); } catch {} es = null; stopPoll(); openSse(); tick(); },
      close() { closed = true; clearInterval(watchdog); stopPoll(); try { es && es.close(); } catch {} },
    };
  }
  async function host(action, data = {}) {
    const r = await fetch('/api/host', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Host-Key': hostKey() }, body: JSON.stringify({ action, ...data }) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.statusText); return j.result;
  }
  const fmt = n => (n < 0 ? '-' : '') + '$' + Math.abs(Math.round(n)).toLocaleString();
  const money = (n, prefix = qs.get('currency') ?? '') => (n < 0 ? '-' : '') + prefix + Math.abs(Math.round(n)).toLocaleString();
  const media = src => !src ? '' : /^https?:|^data:/.test(src) ? src : '/media/' + encodeURIComponent(src);
  // ---- theme: colours, fonts and decoration chosen in the host panel, applied to every overlay as CSS variables
  const FONT_STACK = { display: "'Impact','Arial Narrow Bold',sans-serif", body: "'Segoe UI','Helvetica Neue',Arial,sans-serif" };
  const WEB_FONTS = { display: ['Anton', 'Bebas Neue', 'Alfa Slab One', 'Righteous', 'Bungee', 'Luckiest Guy', 'Bangers', 'Oswald', 'Black Ops One', 'Monoton', 'Press Start 2P', 'Fredoka', 'Lilita One', 'Russo One', 'Mountains of Christmas', 'Lobster'],
    body: ['Inter', 'Poppins', 'Montserrat', 'Nunito', 'Fredoka', 'Roboto Condensed', 'Oswald', 'Rubik'] };
  const fontsLoaded = {};
  function loadFont(name) {
    // Google web font if we know it; otherwise the name is used as-is, so any font installed on this PC works too
    if (!name || fontsLoaded[name] || ![...WEB_FONTS.display, ...WEB_FONTS.body].includes(name)) return;
    fontsLoaded[name] = 1;
    document.head.append(h('link', { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css?family=' + encodeURIComponent(name).replace(/%20/g, '+') + ':400,600,800&display=swap' }));
  }
  const alpha = (hex, pct) => hex + Math.round(Math.max(0, Math.min(100, pct)) * 2.55).toString(16).padStart(2, '0');
  // ---- layout: each movable overlay piece sits in a full-size wrapper that the host can shift, scale or hide
  const demo = qs.get('demo') === '1';      // ?demo=1 (the layout editor's preview) shows sample content for every piece
  function lay(key, origin, ...els) {
    const w = h('div', { class: 'lay', 'data-lay': key, style: `position:absolute;inset:0;pointer-events:none;transform-origin:${origin}` });
    els[0].before(w); w.append(...els); return w;
  }
  function applyLayout(s) {
    const L = s?.layout || {};
    document.querySelectorAll('.lay[data-lay]').forEach(w => {
      const o = L[w.dataset.lay] || {};
      w.style.transform = `translate(${o.x || 0}px,${o.y || 0}px) scale(${(o.scale || 100) / 100})`;
      w.style.display = o.hidden && !demo ? 'none' : ''; w.style.opacity = o.hidden && demo ? '.3' : '';
    });
  }
  let themeSig = '';
  function applyTheme(s) {
    applyLayout(s);
    const root = document.documentElement, t = s?.theme;
    const sig = JSON.stringify([t, s?.show?.accent]); if (sig === themeSig) return; themeSig = sig;
    if (t && t.colors) {
      const c = t.colors, set = (k, v) => root.style.setProperty(k, v);
      set('--panel', alpha(c.panel, t.panelOpacity)); set('--panel-2', alpha(c.panel2, t.panelOpacity)); set('--panel-solid', c.panel); set('--panel-2-solid', c.panel2);
      set('--tile', c.tile); set('--tile-2', c.tile2); set('--tile-edge', c.tileEdge); set('--tile-line', c.tileLine);
      set('--text', c.text); set('--muted', c.muted); set('--good', c.good); set('--bad', c.bad);
      set('--door', c.door); set('--wof-frame', c.wofFrame); set('--wof-tile', c.wofTile); set('--accent', c.accent);
      set('--radius', t.radius + 'px');
      loadFont(t.displayFont); loadFont(t.bodyFont);
      set('--display', `'${t.displayFont}',${FONT_STACK.display}`); set('--body', `'${t.bodyFont}',${FONT_STACK.body}`);
      set('--backdrop-img', t.backdropImage ? `url('${media(t.backdropImage)}')` : 'none');
      root.dataset.panel = t.panelStyle; root.dataset.backdrop = t.backdrop; root.dataset.titlefx = t.titleFx; root.dataset.marquee = t.marquee ? '1' : '0';
    }
    if (s?.show?.accent) root.style.setProperty('--accent', s.show.accent);
  }
  const playerById = (s, id) => s.players.find(p => p.id === id);
  const buzzLeader = s => { const o = s.buzz.order.find(o => !s.buzz.excluded.includes(o.pid)); return o ? playerById(s, o.pid) : null; };
  return { qs, h, store, hostKey, connect, host, fmt, money, media, applyTheme, applyLayout, lay, demo, WEB_FONTS, playerById, buzzLeader };
})();
