// scroll/preview-layer.js  v21
// Base layer: perspective grid canvas (continuous scroll) + preview mesh renderer + base-layer console + keyboard shortcuts

// @0.186/ (no .0) keeps the preview in its own importmap scope so LineMaterial.js
// resolves 'three' → three.module.js (WebGL), not the engine's three.webgpu.js.
const ADDONS_BASE = 'https://cdn.jsdelivr.net/npm/three@0.186/examples/jsm/';
const DRACO_PATH  = ADDONS_BASE + 'libs/draco/gltf/';

// ── Preview rotation ──────────────────────────────────────────────────────────
const PREVIEW_SPEED       = 0.15;
const PREVIEW_AXIS_DRIFT  = 0.07;
const PREVIEW_SPEED_MIN   = 0.1;
const PREVIEW_SPEED_MAX   = 3.5;
const PREVIEW_SPEED_CURVE = 2.5;

// ── Grid visibility ───────────────────────────────────────────────────────────
const GRID_LINE_OPACITY  = 0.25;
const GRID_CROSS_OPACITY = 0.70;

// ── Grid colour (complementary WCAG-contrast rule) ───────────────────────────
const GRID_MIN_CONTRAST = 4.5;
const GRID_GREY_SAT     = 0.15;
const GRID_L_LIGHT      = 0.92;
const GRID_L_DARK       = 0.10;

let _lastBgHex   = null;
let _lastGridHex = null;

// ── Continuous grid canvas tunables ───────────────────────────────────────────
const GRID_TUNABLE = {
  parallax:     0.65,    // fraction of scroll speed the grid moves (0=static, 1=locks to page)
  driftFreq1:   0.00048, // primary drift frequency (radians per scroll-px)
  driftFreq2:   0.00019, // secondary (slower) drift frequency
  seed:         3.7,     // phase seed for drift functions
  spacingMin:   38,      // min base horizontal-line spacing (CSS px)
  spacingMax:   85,      // max base horizontal-line spacing
  horizonBase:  0.60,    // base horizon height as fraction of viewport height
  horizonRange: 0.10,    // ±drift range for horizon height
  vpXRange:     0.08,    // ±drift range for vanishing-point X (fraction of width)
  tiltRange:    0.015,   // ±drift range for horizon tilt (radians)
};

// ── Grid canvas state ─────────────────────────────────────────────────────────
let _gridCanvas  = null;
let _gridCtx     = null;
let _gridScrollY = -1;
let _gridDirty   = true;
let _gridPhase   = 0;

function _ensureGridCanvas() {
  if (_gridCanvas) return;
  _gridCanvas = document.createElement('canvas');
  _gridCanvas.id = 'scroll-grid-canvas';
  _gridCanvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;';
  document.body.prepend(_gridCanvas);
  _gridCtx = _gridCanvas.getContext('2d');
  _gridDirty = true;
  window.addEventListener('scroll', () => { _gridDirty = true; _scheduleRaf(); }, { passive: true });
}

// ── Smooth drift helper (sum of two harmonics, returns [-1, 1]) ───────────────
function _gDrift(s, f, seed) {
  return 0.6 * Math.sin(s * f + seed) + 0.4 * Math.sin(s * f * 1.618 + seed * 2.1);
}

// ── Lerp grid color between two hex strings ───────────────────────────────────
function _lerpGridColor(h1, h2, t) {
  if (!h1 || h1.length < 7) return h2 || '#ffffff';
  if (!h2 || h2.length < 7) return h1;
  if (t <= 0) return h1; if (t >= 1) return h2;
  const r1=parseInt(h1.slice(1,3),16), g1=parseInt(h1.slice(3,5),16), b1=parseInt(h1.slice(5,7),16);
  const r2=parseInt(h2.slice(1,3),16), g2=parseInt(h2.slice(3,5),16), b2=parseInt(h2.slice(5,7),16);
  return 'rgb('+Math.round(r1+(r2-r1)*t)+','+Math.round(g1+(g2-g1)*t)+','+Math.round(b1+(b2-b1)*t)+')';
}

function _findZoneBlend(viewCenter, H) {
  const n = _registeredZones.length;
  if (n === 0) return { zA: null, zB: null, t: 0 };
  if (n === 1) return { zA: _registeredZones[0], zB: null, t: 0 };
  // Find the last boundary index k where the blend transition has begun
  // (zones[k]._pageTop - H/2 <= viewCenter)
  let k = 0;
  for (let i = 1; i < n; i++) {
    if ((_registeredZones[i]._pageTop ?? 0) - H * 0.5 <= viewCenter) k = i;
  }
  if (k === 0) return { zA: _registeredZones[0], zB: _registeredZones[1], t: 0 };
  const zA = _registeredZones[k - 1], zB = _registeredZones[k];
  const t  = Math.max(0, Math.min(1, (viewCenter - (zB._pageTop ?? 0)) / H + 0.5));
  return { zA, zB, t };
}

// ── Main grid canvas draw ─────────────────────────────────────────────────────
function _drawGridCanvas(scrollY) {
  if (!_gridCanvas || !_gridCtx) return;
  const dpr = Math.min(window.devicePixelRatio, 2);
  const W = window.innerWidth, H = window.innerHeight;
  const cw = Math.round(W * dpr), ch = Math.round(H * dpr);
  if (_gridCanvas.width !== cw || _gridCanvas.height !== ch) {
    _gridCanvas.width = cw; _gridCanvas.height = ch;
  }
  const ctx = _gridCtx;
  ctx.clearRect(0, 0, _gridCanvas.width, _gridCanvas.height);
  ctx.save();
  ctx.scale(dpr, dpr);

  // Per-zone lazy offset caching
  for (const z of _registeredZones) {
    if (z._pageTop === undefined) z._pageTop = z.element.offsetTop;
    if (z._pageH   === undefined) z._pageH   = z.element.offsetHeight || H;
  }

  // N-zone blend: find the pair straddling the view centre
  const viewCenter = scrollY + H * 0.5;
  const { zA, zB, t: blendT } = _findZoneBlend(viewCenter, H);
  const _zp = (z, key, def) => (z && z.baseSettings && z.baseSettings[key] != null) ? z.baseSettings[key] : def;

  // Fill background (grid canvas is z-index:0 — it paints the page bg so zone elements stay transparent)
  const bgFill = zA
    ? (zB && blendT > 0
        ? _lerpGridColor(zA._bgColor || '#0A0A0A', zB._bgColor || '#0A0A0A', blendT)
        : zA._bgColor || '#0A0A0A')
    : '#0A0A0A';
  ctx.globalAlpha = 1;
  ctx.fillStyle = bgFill;
  ctx.fillRect(0, 0, W, H);

  // Blended grid color
  const gridColor = zA
    ? (zB && blendT > 0
        ? _lerpGridColor(zA._gridColor || '#ffffff', zB._gridColor || '#ffffff', blendT)
        : zA._gridColor || '#ffffff')
    : '#ffffff';

  // Blended scale/lineWidth/opacity
  const gridScale     = _zp(zA,'gridScale',1)     + (_zp(zB,'gridScale',1)     - _zp(zA,'gridScale',1))     * blendT;
  const gridLineWidth = _zp(zA,'gridLineWidth',1)  + (_zp(zB,'gridLineWidth',1) - _zp(zA,'gridLineWidth',1)) * blendT;
  const gridOpacity   = _zp(zA,'gridOpacity',1)    + (_zp(zB,'gridOpacity',1)   - _zp(zA,'gridOpacity',1))   * blendT;

  // Drifting grid params (deterministic function of scrollY)
  const G = GRID_TUNABLE;
  const s = scrollY;
  const vpXFrac  = 0.5  + _gDrift(s, G.driftFreq1, G.seed)         * G.vpXRange;
  const vpYFrac  = G.horizonBase + _gDrift(s, G.driftFreq1, G.seed + 1.3) * G.horizonRange;
  const tilt     = _gDrift(s, G.driftFreq2, G.seed + 2.6)           * G.tiltRange;
  const spacingN = (_gDrift(s, G.driftFreq2, G.seed + 0.7) * 0.5 + 0.5); // 0..1
  const lineSpacing = G.spacingMin + spacingN * (G.spacingMax - G.spacingMin);

  const vpX = W * Math.max(0.2, Math.min(0.8, vpXFrac));
  const vpY = H * Math.max(0.35, Math.min(0.80, vpYFrac));

  // Integrated parallax phase: accumulate scroll increments so drifting lineSpacing doesn't
  // cause the lines to jump or reverse far down the page
  if (_gridScrollY >= 0) {
    _gridPhase = ((_gridPhase + (scrollY - _gridScrollY) * G.parallax / lineSpacing) % 1 + 1) % 1;
  }
  const phase = _gridPhase;

  const nH = Math.max(2, Math.round(18 / gridScale));
  const nV = Math.max(2, Math.round(16 / gridScale));

  ctx.lineWidth = gridLineWidth;
  ctx.strokeStyle = gridColor;

  if (gridOpacity > 0.001) {
    const go = gridOpacity;

    // Horizontal lines (parallax: slide toward horizon as page scrolls down)
    for (let i = 0; i <= nH; i++) {
      const t = (i + 1 - phase) / nH;
      if (t <= 0 || t > 1.001) continue;
      const tC = Math.min(t, 1);
      const y = vpY + Math.pow(tC, 1.8) * (H - vpY);
      ctx.globalAlpha = Math.min(1, 0.47 * (1 - tC * 0.65)) * go;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    // Vertical lines (radial from VP, static relative to viewport)
    ctx.globalAlpha = GRID_LINE_OPACITY * go;
    for (let i = 0; i <= nV; i++) {
      const x = (i / nV) * W;
      ctx.beginPath();
      ctx.moveTo(x, H);
      ctx.lineTo(vpX + (x - vpX) * 0.12, vpY);
      ctx.stroke();
    }

    // Horizon axis (slightly tilted)
    ctx.globalAlpha = 0.48 * go;
    ctx.beginPath();
    ctx.moveTo(0, vpY); ctx.lineTo(W, vpY + Math.sin(tilt) * W);
    ctx.stroke();

    // Vertical axis
    ctx.globalAlpha = 0.42 * go;
    ctx.beginPath(); ctx.moveTo(vpX, 0); ctx.lineTo(vpX, H); ctx.stroke();

    // VP marker
    const r = 9;
    ctx.globalAlpha = GRID_CROSS_OPACITY * go;
    ctx.beginPath(); ctx.arc(vpX, vpY, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(vpX - r - 4, vpY); ctx.lineTo(vpX + r + 4, vpY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(vpX, vpY - r - 4); ctx.lineTo(vpX, vpY + r + 4); ctx.stroke();
  }

  ctx.restore();
}

// ── Grid colour helpers ───────────────────────────────────────────────────────
function _rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r,g,b), min = Math.min(r,g,b), l = (max+min)/2;
  if (max === min) return [0, 0, l];
  const d = max - min, s = l > 0.5 ? d/(2-max-min) : d/(max+min);
  let h = max === r ? (g-b)/d + (g<b?6:0) : max === g ? (b-r)/d+2 : (r-g)/d+4;
  return [h/6, s, l];
}

function _hslToHex(h, s, l) {
  let r, g, b;
  if (s === 0) { r = g = b = l; }
  else {
    const q = l<0.5 ? l*(1+s) : l+s-l*s, p = 2*l-q;
    const hue2 = t => { if (t<0) t+=1; if (t>1) t-=1;
      return t<1/6 ? p+(q-p)*6*t : t<1/2 ? q : t<2/3 ? p+(q-p)*(2/3-t)*6 : p; };
    r = hue2(h+1/3); g = hue2(h); b = hue2(h-1/3);
  }
  return '#' + [r,g,b].map(x => Math.round(x*255).toString(16).padStart(2,'0')).join('');
}

function _wcag(l1, l2) { const hi = Math.max(l1,l2), lo = Math.min(l1,l2); return (hi+0.05)/(lo+0.05); }

function _hexLuminance(hex) {
  const r = parseInt(hex.slice(1,3),16)/255;
  const g = parseInt(hex.slice(3,5),16)/255;
  const b = parseInt(hex.slice(5,7),16)/255;
  const lin = c => c <= 0.04045 ? c/12.92 : Math.pow((c+0.055)/1.055, 2.4);
  return 0.2126*lin(r) + 0.7152*lin(g) + 0.0722*lin(b);
}

function _computeGridColor(bgHex) {
  if (!bgHex || bgHex.length < 7) return '#ffffff';
  const rr = parseInt(bgHex.slice(1,3),16);
  const gg = parseInt(bgHex.slice(3,5),16);
  const bb = parseInt(bgHex.slice(5,7),16);
  const bgLum = _hexLuminance(bgHex);
  const [bgH, bgS] = _rgbToHsl(rr, gg, bb);
  const gridH = (bgH + 0.5) % 1.0;
  const gridS = bgS < GRID_GREY_SAT ? 0 : bgS;
  const goLight = bgLum <= 0.18;
  if (gridS === 0) return goLight ? '#ffffff' : '#000000';
  let gridHex = _hslToHex(gridH, gridS, goLight ? GRID_L_LIGHT : GRID_L_DARK);
  if (_wcag(bgLum, _hexLuminance(gridHex)) < GRID_MIN_CONTRAST) gridHex = goLight ? '#ffffff' : '#000000';
  return gridHex;
}

function _updateBodyBg() {
  const z0 = _registeredZones[0];
  const bg = (z0 && z0._bgColor) || '#0A0A0A';
  document.body.style.background = bg;
  document.documentElement.style.background = bg;
}

function _applyGridColor(bgHex) {
  if (!bgHex || bgHex.length < 7) return;
  if (bgHex === _lastBgHex) return;
  _lastBgHex = bgHex;
  const gridHex = _computeGridColor(bgHex);
  if (gridHex === _lastGridHex) return;
  _lastGridHex = gridHex;
  // Keep CSS vars for any other consumers; grid canvas uses _computeGridColor directly
  const root = document.documentElement;
  root.style.setProperty('--line',   gridHex);
  root.style.setProperty('--axis-x', gridHex);
  root.style.setProperty('--axis-y', gridHex);
  root.style.setProperty('--ink',    gridHex);
}

// ── Shared WebGL canvas (one per page) ───────────────────────────────────────
let _THREE = null, _renderer = null, _rafId = null, _tabHidden = false;
let _LineSegments2 = null, _LineSegmentsGeometry = null, _LineMaterial = null;
let _qScratch = null, _vScratch = null;
const _registeredZones = [];
let _mostInViewZone = null;

async function _ensureRenderer() {
  if (_renderer) return;
  _THREE = await import('https://cdn.jsdelivr.net/npm/three@0.186/build/three.module.js');

  [{ LineSegments2: _LineSegments2 }, { LineSegmentsGeometry: _LineSegmentsGeometry }, { LineMaterial: _LineMaterial }] = await Promise.all([
    import(ADDONS_BASE + 'lines/LineSegments2.js'),
    import(ADDONS_BASE + 'lines/LineSegmentsGeometry.js'),
    import(ADDONS_BASE + 'lines/LineMaterial.js'),
  ]);

  const canvas = document.createElement('canvas');
  canvas.id = 'scroll-preview-canvas';
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:2;pointer-events:none;';
  document.body.prepend(canvas);

  _renderer = new _THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  _renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  _renderer.setSize(window.innerWidth, window.innerHeight);
  _renderer.autoClear = false;
  _renderer.setScissorTest(true);
  _renderer.setClearColor(0x000000, 0);

  window.addEventListener('resize', () => {
    _renderer.setSize(window.innerWidth, window.innerHeight);
    // Invalidate cached zone positions (offsetTop changes on resize)
    for (const z of _registeredZones) { z._pageTop = undefined; z._pageH = undefined; }
    for (const z of _registeredZones) {
      if (z.camera) { z.camera.aspect = window.innerWidth / window.innerHeight; z.camera.updateProjectionMatrix(); }
      if (z.lineMaterial) { z.lineMaterial.resolution.set(window.innerWidth, window.innerHeight); z.lineMaterial.needsUpdate = true; }
    }
    _gridDirty = true;
  });
  document.addEventListener('visibilitychange', () => { _tabHidden = document.hidden; if (!_tabHidden) _scheduleRaf(); });
}

function _scheduleRaf() {
  if (_rafId || _tabHidden) return;
  _rafId = requestAnimationFrame(_frame);
}

let _lastNow = 0;
function _frame(now) {
  _rafId = null;
  const dt = Math.min((now - _lastNow) / 1000, 0.1);
  _lastNow = now;

  // Grid canvas: redraw when dirty (scroll, resize, settings change)
  const scrollY = window.scrollY;
  if (_gridCanvas && _gridCtx && (_gridDirty || scrollY !== _gridScrollY)) {
    _drawGridCanvas(scrollY);
    _gridScrollY = scrollY;
    _gridDirty = false;
  }

  if (_renderer) {
    _renderer.clear();
    let needsMore = false;

    for (const z of _registeredZones) {
      if (!z.ready || z.engineMounted || !z.inView) continue;
      needsMore = true;
      if (z.pivotGroup) {
        z.axisTime += dt * PREVIEW_AXIS_DRIFT;
        const at = z.axisTime;
        const ax = Math.sin(at * 0.7), ay = Math.sin(at * 1.0 + 1.2), az = Math.sin(at * 0.4 + 2.5);
        const len = Math.sqrt(ax*ax + ay*ay + az*az) || 1;
        if (!_qScratch) { _qScratch = new _THREE.Quaternion(); _vScratch = new _THREE.Vector3(); }
        _vScratch.set(ax/len, ay/len, az/len);
        const _sr = Math.sin(2*Math.PI*now/7000) + Math.sin(2*Math.PI*now/13000) + Math.sin(2*Math.PI*now/23000);
        const _sn = Math.pow((_sr + 3) / 6, PREVIEW_SPEED_CURVE);
        const _sm = PREVIEW_SPEED_MIN + _sn * (PREVIEW_SPEED_MAX - PREVIEW_SPEED_MIN);
        _qScratch.setFromAxisAngle(_vScratch, PREVIEW_SPEED * _sm * dt);
        z.pivotGroup.quaternion.premultiply(_qScratch);
      }

      // Use cached page position to avoid getBoundingClientRect layout reads
      if (z._pageTop === undefined) z._pageTop = z.element.offsetTop;
      if (z._pageH   === undefined) z._pageH   = z.element.offsetHeight || window.innerHeight;
      const rectTop    = z._pageTop - scrollY;
      const rectHeight = z._pageH;
      const scissorY   = window.innerHeight - (rectTop + rectHeight);
      _renderer.setScissor(0, scissorY, window.innerWidth, rectHeight);
      _renderer.setViewport(0, scissorY, window.innerWidth, rectHeight);
      _renderer.render(z.scene, z.camera);
    }

    if (needsMore) _scheduleRaf();
  }
}

// ── LocalStorage helpers ──────────────────────────────────────────────────────
const _lsKey = id => 'do93.scroll.base.' + id;
function _lsSave(id, s) { try { localStorage.setItem(_lsKey(id), JSON.stringify(s)); } catch (_) {} }
function _lsLoad(id) { try { const v = localStorage.getItem(_lsKey(id)); return v ? JSON.parse(v) : null; } catch (_) { return null; } }

// ── Most-in-view tracking ─────────────────────────────────────────────────────
function _updateMostInView() {
  let best = null, bestR = -1;
  for (const z of _registeredZones) { if (z.inViewRatio > bestR) { bestR = z.inViewRatio; best = z; } }
  if (best !== _mostInViewZone) {
    _mostInViewZone = best;
    _applyGridFromZone(best);
    _updateConsoleZone(best);
  }
}

function _applyGridFromZone(z) {
  if (!z) return;
  _applyGridColor(z.baseSettings.bgColor || '#0A0A0A');
  _gridDirty = true; _scheduleRaf();
}

// ── Zone setup ────────────────────────────────────────────────────────────────
async function _setupZone(cfg) {
  _ensureGridCanvas();

  const zoneId = cfg.element.dataset.zone || cfg.element.id || 'zone-0';
  const bl = cfg.baseLayer || {};
  const baseDefaults = {
    meshColor:     bl.meshColor     != null ? bl.meshColor     : '#8A9597',
    bgColor:       bl.bgColor       != null ? bl.bgColor       : '#0A0A0A',
    meshLineWidth: bl.meshLineWidth != null ? bl.meshLineWidth : 1,
    gridScale:     bl.gridScale     != null ? bl.gridScale     : 1,
    gridLineWidth: bl.gridLineWidth != null ? bl.gridLineWidth : 1,
    gridOpacity:   bl.gridOpacity   != null ? bl.gridOpacity   : 1,
  };

  const saved    = _lsLoad(zoneId);
  const settings = saved ? { ...baseDefaults, ...saved } : { ...baseDefaults };

  const z = {
    element:       cfg.element,
    zoneId,
    sessionUrl:    cfg.sessionUrl,
    previewUrl:    cfg.previewUrl,
    meshUrl:       cfg.meshUrl,
    startDensity:  cfg.startDensity,
    forceWebGL:    cfg.forceWebGL,
    baseDefaults,
    baseSettings:  settings,
    _bgColor:      settings.bgColor,
    _gridColor:    _computeGridColor(settings.bgColor),
    _pageTop:      undefined,
    _pageH:        undefined,
    scene:         null,
    camera:        null,
    pivotGroup:    null,
    fillMaterial:  null,
    lineMaterial:  null,
    axisTime:      0,
    inView:        false,
    inViewRatio:   0,
    ready:         false,
    engineMounted: false,
    consoleEvent:  cfg.consoleEvent  || null,
    engineLoader:  cfg.engineLoader  || null,
    skipPreview:   cfg.skipPreview   || false,
  };
  _registeredZones.push(z);

  // Grid canvas paints the bg; zone elements stay transparent.
  // Update body/html bg to match zone 0 so iOS overscroll blends correctly.
  _applyGridColor(settings.bgColor);
  _updateBodyBg();
  _gridDirty = true;
  z.element.addEventListener('plyp-bg', ev => {
    z._bgColor    = ev.detail;
    z._gridColor  = _computeGridColor(ev.detail);
    _applyGridColor(ev.detail);
    _updateBodyBg();
    _gridDirty = true; _scheduleRaf();
  });

  // Tap → engine and IntersectionObserver registered HERE so they work even if preview fails
  z.element.addEventListener('click', () => _startEngine(z), { once: true });
  const thresholds = Array.from({ length: 11 }, (_, i) => i / 10);
  const io = new IntersectionObserver(entries => {
    for (const en of entries) { z.inView = en.isIntersecting; z.inViewRatio = en.intersectionRatio; if (z.inView) _scheduleRaf(); }
    _updateMostInView();
  }, { threshold: thresholds });
  io.observe(z.element);

  // skipPreview zones (e.g. zone 2) run their own engine from the start
  if (z.skipPreview) return;

  // Preview mesh init — failure here must not prevent tap → engine
  try {
    const S = window.DO93_SCROLL || {};
    if (S.xhr && S.prefetch && !S.prefetch[z.sessionUrl]) {
      S.prefetch[z.sessionUrl] = S.xhr(z.sessionUrl, 'text');
      S.prefetch[z.sessionUrl].promise.catch(() => {});
    }
    let sessText = null;
    try {
      sessText = S.prefetch && S.prefetch[z.sessionUrl]
        ? await S.prefetch[z.sessionUrl].promise
        : await fetch(z.sessionUrl).then(r => r.text());
    } catch (e) { console.warn('[Preview] session fetch failed', e); }

    const cur = sessText ? (JSON.parse(sessText).current || {}) : {};
    // bgColor and meshColor come from scroll.html config or localStorage only —
    // session.json is authoritative for camera/wireframe params, not colour.

    await _ensureRenderer();

    z.scene  = new _THREE.Scene();
    z.camera = new _THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.01, 1000);
    if (Array.isArray(cur.camPos) && cur.camPos.length === 3) z.camera.position.fromArray(cur.camPos);
    else z.camera.position.set(0, 0, 3);
    const tgt = Array.isArray(cur.camTarget) && cur.camTarget.length === 3 ? cur.camTarget : [0, 0, 0];
    z.camera.lookAt(...tgt);

    const [{ GLTFLoader }, { DRACOLoader }] = await Promise.all([
      import(ADDONS_BASE + 'loaders/GLTFLoader.js'),
      import(ADDONS_BASE + 'loaders/DRACOLoader.js'),
    ]);
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath(DRACO_PATH);
    const loader = new GLTFLoader();
    loader.setDRACOLoader(dracoLoader);

    const wireframeOnly = !!cur.wireframeOnly;
    const wfQuadMode    = cur.wfQuadMode !== false;

    loader.load(z.previewUrl, gltf => {
      gltf.scene.updateMatrixWorld(true);
      const pivotGroup = new _THREE.Group();

      z.fillMaterial = new _THREE.MeshBasicMaterial({ color: new _THREE.Color(settings.meshColor) });
      z.lineMaterial = new _LineMaterial({ color: settings.meshColor, linewidth: settings.meshLineWidth });
      z.lineMaterial.resolution.set(window.innerWidth, window.innerHeight);

      gltf.scene.traverse(c => {
        if (!c.isMesh) return;
        const geo = c.geometry.clone();
        geo.applyMatrix4(c.matrixWorld);
        if (!geo.attributes.normal) geo.computeVertexNormals();

        if (!wireframeOnly) {
          pivotGroup.add(new _THREE.Mesh(geo, z.fillMaterial));
        }
        const edgesGeo = wfQuadMode ? new _THREE.EdgesGeometry(geo, 1) : new _THREE.EdgesGeometry(geo);
        const lsGeo = new _LineSegmentsGeometry();
        lsGeo.fromEdgesGeometry(edgesGeo);
        edgesGeo.dispose();
        pivotGroup.add(new _LineSegments2(lsGeo, z.lineMaterial));
      });

      const box = new _THREE.Box3().setFromObject(pivotGroup);
      const ctr = new _THREE.Vector3();
      box.getCenter(ctr);
      pivotGroup.position.sub(ctr);

      z.scene.add(pivotGroup);
      z.pivotGroup = pivotGroup;
      z.ready = true;

      if (S.startPrefetch) S.startPrefetch();
      _scheduleRaf();
    }, undefined, err => console.error('[Preview] GLB load error:', err));
  } catch (e) {
    console.error('[Preview] setup failed — tap-to-start still works:', e);
  }
}

// ── Apply settings to a zone (live update + localStorage) ────────────────────
function _applySettings(z, patch) {
  Object.assign(z.baseSettings, patch);
  _lsSave(z.zoneId, z.baseSettings);

  if (patch.meshColor !== undefined) {
    if (z.fillMaterial) z.fillMaterial.color.set(patch.meshColor);
    if (z.lineMaterial) { z.lineMaterial.color.set(patch.meshColor); z.lineMaterial.needsUpdate = true; }
  }
  if (patch.meshLineWidth !== undefined && z.lineMaterial) {
    z.lineMaterial.linewidth = patch.meshLineWidth;
    z.lineMaterial.needsUpdate = true;
  }
  if (patch.bgColor !== undefined) {
    z._bgColor   = patch.bgColor;
    _lastBgHex   = null; // force grid colour recompute
    z._gridColor = _computeGridColor(patch.bgColor);
    _applyGridColor(patch.bgColor);
    _updateBodyBg();
    _gridDirty = true;
  }
  if (patch.gridScale !== undefined || patch.gridLineWidth !== undefined) {
    _gridDirty = true;
  }
  if (!z.engineMounted) _scheduleRaf();
}

// ── Base-layer console ────────────────────────────────────────────────────────
let _consoleEl   = null;
let _consoleZone = null;
let _consoleOpen = false;
const _$ = id => document.getElementById(id);

function _buildConsole() {
  const style = document.createElement('style');
  style.textContent = `
#sbl-console {
  position: fixed; top: 0; left: 0; bottom: 0; width: 300px;
  background: #c9c9c9; border-right: 1px solid #999;
  font-family: 'Space Mono','Courier New',monospace; font-size: 12px; color: #111;
  z-index: 30; display: flex; flex-direction: column;
  transform: translateX(-100%); transition: transform 0.2s ease;
  overflow: hidden; user-select: none;
}
#sbl-console.sbl-open { transform: translateX(0); }
#sbl-hdr { padding: 12px 16px; border-bottom: 1px solid #999; font-size: 9px;
  font-weight: 700; letter-spacing: 0.22em; text-transform: uppercase; color: #444; }
#sbl-hdr span { color: #111; }
#sbl-body { flex: 1; overflow-y: auto; padding: 16px;
  display: flex; flex-direction: column; gap: 20px; }
#sbl-body::-webkit-scrollbar { width: 4px; }
#sbl-body::-webkit-scrollbar-track { background: #bbb; }
#sbl-body::-webkit-scrollbar-thumb { background: #666; }
.sbl-sec { display: flex; flex-direction: column; gap: 10px; }
.sbl-sec-hdr { font-size: 11px; font-weight: 700; letter-spacing: 0.18em; color: #444;
  text-transform: uppercase; padding-bottom: 5px; border-bottom: 1px solid #aaa; }
.sbl-row { display: flex; align-items: center; gap: 8px; min-height: 26px; }
.sbl-lbl { font-size: 11px; letter-spacing: 0.1em; color: #555; text-transform: uppercase;
  min-width: 86px; flex-shrink: 0; }
.sbl-ctrl { flex: 1; display: flex; align-items: center; gap: 7px; min-width: 0; }
.sbl-val { font-size: 12px; font-weight: 700; color: #111; min-width: 36px; text-align: right; flex-shrink: 0; }
.sbl-swatch { width: 20px; height: 20px; border: 1px solid #888; cursor: pointer; flex-shrink: 0; }
.sbl-swatch:hover { border-color: #333; }
.sbl-hex { font-family: inherit; font-size: 11px; background: #bbb; color: #222;
  border: 1px solid #888; padding: 2px 5px; width: 72px; flex-shrink: 0; }
.sbl-picker { opacity: 0; width: 1px; height: 1px; border: none; padding: 0; cursor: pointer; }
#sbl-body input[type=range] { -webkit-appearance: none; flex: 1; height: 2px; min-width: 0;
  background: #888; outline: none; cursor: pointer; }
#sbl-body input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 8px; height: 18px;
  background: #333; border-radius: 0; }
#sbl-body input[type=range]::-webkit-slider-thumb:hover { background: #000; }
.sbl-actions { display: flex; flex-direction: column; gap: 6px; padding-top: 4px; }
.sbl-actions button { font-family: inherit; font-size: 10px; font-weight: 700;
  letter-spacing: 0.18em; text-transform: uppercase; background: none;
  border: 1px solid #888; color: #555; padding: 7px 10px; cursor: pointer; width: 100%; }
.sbl-actions button:hover { border-color: #333; color: #111; }
  `;
  document.head.appendChild(style);

  _consoleEl = document.createElement('div');
  _consoleEl.id = 'sbl-console';
  _consoleEl.innerHTML = `
<div id="sbl-hdr">BASE LAYER — <span id="sbl-zone-name">—</span></div>
<div id="sbl-body">
  <div class="sbl-sec">
    <div class="sbl-sec-hdr">Mesh</div>
    <div class="sbl-row">
      <div class="sbl-lbl">Colour</div>
      <div class="sbl-ctrl">
        <div class="sbl-swatch" id="sbl-mesh-sw"></div>
        <input class="sbl-hex" id="sbl-mesh-hex" type="text" maxlength="7" spellcheck="false">
        <input class="sbl-picker" id="sbl-mesh-pick" type="color">
      </div>
    </div>
    <div class="sbl-row">
      <div class="sbl-lbl">Line px</div>
      <div class="sbl-ctrl">
        <input id="sbl-mlw-sl" type="range" min="0.5" max="6" step="0.1">
        <div class="sbl-val" id="sbl-mlw-val"></div>
      </div>
    </div>
  </div>
  <div class="sbl-sec">
    <div class="sbl-sec-hdr">Background</div>
    <div class="sbl-row">
      <div class="sbl-lbl">Colour</div>
      <div class="sbl-ctrl">
        <div class="sbl-swatch" id="sbl-bg-sw"></div>
        <input class="sbl-hex" id="sbl-bg-hex" type="text" maxlength="7" spellcheck="false">
        <input class="sbl-picker" id="sbl-bg-pick" type="color">
      </div>
    </div>
  </div>
  <div class="sbl-sec">
    <div class="sbl-sec-hdr">Grid</div>
    <div class="sbl-row">
      <div class="sbl-lbl">Scale</div>
      <div class="sbl-ctrl">
        <input id="sbl-gs-sl" type="range" min="0.25" max="4" step="0.05">
        <div class="sbl-val" id="sbl-gs-val"></div>
      </div>
    </div>
    <div class="sbl-row">
      <div class="sbl-lbl">Line px</div>
      <div class="sbl-ctrl">
        <input id="sbl-glw-sl" type="range" min="0.5" max="3" step="0.1">
        <div class="sbl-val" id="sbl-glw-val"></div>
      </div>
    </div>
    <div class="sbl-row">
      <div class="sbl-lbl">Opacity</div>
      <div class="sbl-ctrl">
        <input id="sbl-go-sl" type="range" min="0" max="1" step="0.01">
        <div class="sbl-val" id="sbl-go-val"></div>
      </div>
    </div>
  </div>
  <div class="sbl-actions">
    <button id="sbl-reset">↺  Reset to defaults</button>
    <button id="sbl-export">Export JSON</button>
    <button id="sbl-export-all">Export All Zones</button>
    <button id="sbl-import-btn">Import JSON</button>
    <input id="sbl-import-file" type="file" accept=".json" style="display:none">
  </div>
</div>
  `;
  document.body.appendChild(_consoleEl);
  _bindConsole();
}

function _bindConsole() {
  function setupColour(swId, hexId, pickId, key) {
    const sw = _$(swId), hex = _$(hexId), pick = _$(pickId);
    sw.addEventListener('click', () => pick.click());
    pick.addEventListener('input', () => {
      const v = pick.value; sw.style.background = v; hex.value = v;
      if (_consoleZone) _applySettings(_consoleZone, { [key]: v });
    });
    hex.addEventListener('change', () => {
      const v = hex.value.trim();
      if (!/^#[0-9a-fA-F]{6}$/.test(v)) return;
      sw.style.background = v; pick.value = v;
      if (_consoleZone) _applySettings(_consoleZone, { [key]: v });
    });
  }
  setupColour('sbl-mesh-sw', 'sbl-mesh-hex', 'sbl-mesh-pick', 'meshColor');
  setupColour('sbl-bg-sw',   'sbl-bg-hex',   'sbl-bg-pick',   'bgColor');

  function setupSlider(slId, valId, key, fmt) {
    const sl = _$(slId), val = _$(valId);
    sl.addEventListener('input', () => {
      const v = parseFloat(sl.value); val.textContent = fmt(v);
      if (_consoleZone) _applySettings(_consoleZone, { [key]: v });
    });
  }
  setupSlider('sbl-mlw-sl',  'sbl-mlw-val',  'meshLineWidth', v => v.toFixed(1));
  setupSlider('sbl-gs-sl',   'sbl-gs-val',   'gridScale',     v => v.toFixed(2));
  setupSlider('sbl-glw-sl',  'sbl-glw-val',  'gridLineWidth', v => v.toFixed(1));
  setupSlider('sbl-go-sl',   'sbl-go-val',   'gridOpacity',   v => v.toFixed(2));

  _$('sbl-reset').addEventListener('click', () => {
    if (!_consoleZone) return;
    const d = { ..._consoleZone.baseDefaults };
    _consoleZone.baseSettings = { ...d };
    try { localStorage.removeItem(_lsKey(_consoleZone.zoneId)); } catch (_) {}
    _applySettings(_consoleZone, d);
    _updateConsoleZone(_consoleZone);
  });

  _$('sbl-export').addEventListener('click', () => {
    if (!_consoleZone) return;
    _dlJSON('scroll-base-' + _consoleZone.zoneId + '.json',
      { zone: _consoleZone.zoneId, savedAt: new Date().toISOString(), ..._consoleZone.baseSettings });
  });
  _$('sbl-export-all').addEventListener('click', () => {
    const data = { savedAt: new Date().toISOString(), zones: {} };
    for (const z of _registeredZones) data.zones[z.zoneId] = { ...z.baseSettings };
    _dlJSON('scroll-base-all.json', data);
  });

  _$('sbl-import-btn').addEventListener('click', () => _$('sbl-import-file').click());
  _$('sbl-import-file').addEventListener('change', e => {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const data = JSON.parse(ev.target.result);
        if (data.zone) {
          const z = _registeredZones.find(z => z.zoneId === data.zone);
          if (z) { _applySettings(z, data); if (z === _consoleZone) _updateConsoleZone(z); }
        }
        if (data.zones) {
          for (const [id, s] of Object.entries(data.zones)) {
            const z = _registeredZones.find(z => z.zoneId === id);
            if (z) { _applySettings(z, s); if (z === _consoleZone) _updateConsoleZone(z); }
          }
        }
      } catch (err) { console.error('[BaseConsole] Import failed', err); }
      e.target.value = '';
    };
    reader.readAsText(file);
  });
}

function _updateConsoleZone(z) {
  if (!_consoleEl || !z) return;
  _consoleZone = z;
  const s = z.baseSettings;
  _$('sbl-zone-name').textContent = z.zoneId;
  _$('sbl-mesh-sw').style.background  = s.meshColor; _$('sbl-mesh-hex').value  = s.meshColor; _$('sbl-mesh-pick').value  = s.meshColor;
  _$('sbl-bg-sw').style.background    = s.bgColor;   _$('sbl-bg-hex').value    = s.bgColor;   _$('sbl-bg-pick').value    = s.bgColor;
  _$('sbl-mlw-sl').value  = s.meshLineWidth;  _$('sbl-mlw-val').textContent  = (+s.meshLineWidth).toFixed(1);
  _$('sbl-gs-sl').value   = s.gridScale;      _$('sbl-gs-val').textContent   = (+s.gridScale).toFixed(2);
  _$('sbl-glw-sl').value  = s.gridLineWidth;  _$('sbl-glw-val').textContent  = (+s.gridLineWidth).toFixed(1);
  _$('sbl-go-sl').value   = s.gridOpacity;    _$('sbl-go-val').textContent   = (+s.gridOpacity).toFixed(2);
}

function _dlJSON(filename, data) {
  const a = document.createElement('a');
  a.href = 'data:application/json,' + encodeURIComponent(JSON.stringify(data, null, 2));
  a.download = filename; a.click();
}

export function toggleBaseConsole() {
  if (!_consoleEl) return;
  _consoleOpen = !_consoleOpen;
  _consoleEl.classList.toggle('sbl-open', _consoleOpen);
}

// ── Keyboard ──────────────────────────────────────────────────────────────────
function _initKeyboard() {
  document.addEventListener('keydown', e => {
    if (e.target.matches('input, select, textarea, [contenteditable]')) return;
    if (e.key === 'c' || e.key === 'C') { e.preventDefault(); toggleBaseConsole(); }
    else if (e.key === 'z' || e.key === 'Z') {
      e.preventDefault();
      if (_mostInViewZone && (_mostInViewZone.engineMounted || _mostInViewZone.skipPreview)) {
        const ev = _mostInViewZone.consoleEvent || 'plyp-toggle-console';
        document.dispatchEvent(new CustomEvent(ev));
      }
    }
  });
}

// ── Engine on tap ─────────────────────────────────────────────────────────────
async function _startEngine(z) {
  if (z.engineMounted) return;
  z.engineMounted = true;

  let audioCtx = null;
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (_) {}
  try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch (_) {}

  if (z.engineLoader) {
    z.engineLoader(z.element, audioCtx);
    return;
  }

  // Only mount PLY Player for zones explicitly configured with sessionUrl + meshUrl
  if (!z.sessionUrl || !z.meshUrl) return;

  let mountPlyPlayer;
  try {
    ({ mountPlyPlayer } = await import('/scroll/ply-player.js?v=40'));
  } catch (e) { console.error('[scroll] Failed to load PLY Player:', e); z.engineMounted = false; return; }

  Object.assign(z.element.style, { opacity: '0', transition: 'none', position: 'relative', zIndex: '2' });

  mountPlyPlayer(z.element, {
    sessionUrl:          z.sessionUrl,
    meshUrl:             z.meshUrl,
    startDensity:        z.startDensity,
    forceWebGL:          z.forceWebGL,
    audioContext:        audioCtx,
    tapAlreadyRequested: true,
    onReady() {
      z.element.style.transition = 'opacity 0.6s ease';
      z.element.style.opacity    = '1';
      setTimeout(() => { z.ready = false; }, 700);
    },
  }).catch(e => {
    console.error('[scroll] PLY Player mount failed:', e);
    z.element.style.opacity = '1';
    z.engineMounted = false;
  });
}

// ── Public API ────────────────────────────────────────────────────────────────
export function initPreviewLayer(zones) {
  _buildConsole();
  _initKeyboard();
  zones.forEach(cfg => _setupZone(cfg));
}
