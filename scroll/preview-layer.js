// scroll/preview-layer.js  v17
// Base layer: perspective grid SVG + preview mesh renderer + base-layer console + keyboard shortcuts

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

// ── Grid state (from most-in-view zone) ───────────────────────────────────────
let _gridScale     = 1;
let _gridLineWidth = 1;

// ── Grid drawing ──────────────────────────────────────────────────────────────
function _daySeed() {
  const d = new Date();
  return d.getFullYear() * 1000 + Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
}
function _seededRand(seed) { const x = Math.sin(seed) * 10000; return x - Math.floor(x); }
const _SEED = _daySeed();

function drawField(svg) {
  document.documentElement.style.setProperty('--hair', _gridLineWidth + 'px');
  const w = window.innerWidth, h = window.innerHeight;
  svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
  const camX    = (_seededRand(_SEED + 1) - 0.5) * 40;
  const camTilt = (_seededRand(_SEED + 2) - 0.5) * 0.02;
  const vpX = w * 0.5 + camX, vpY = h * 0.62;
  let lines = '';
  const _lScale = GRID_LINE_OPACITY / 0.18;
  const nH = Math.max(2, Math.round(18 / _gridScale));
  const nV = Math.max(2, Math.round(16 / _gridScale));
  for (let i = 0; i <= nH; i++) {
    const t = i / nH, y = vpY + Math.pow(t, 1.8) * (h - vpY);
    const op = Math.min(1, 0.34 * _lScale * (1 - t * 0.65)).toFixed(3);
    lines += '<line x1="0" y1="' + y + '" x2="' + w + '" y2="' + y + '" stroke="var(--line)" stroke-width="var(--hair)" opacity="' + op + '"/>';
  }
  for (let i = 0; i <= nV; i++) {
    const x = (i / nV) * w;
    lines += '<line x1="' + x + '" y1="' + h + '" x2="' + (vpX + (x - vpX) * 0.12) + '" y2="' + vpY + '" stroke="var(--line)" stroke-width="var(--hair)" opacity="' + GRID_LINE_OPACITY + '"/>';
  }
  const ay = Math.sin(camTilt);
  lines += '<line x1="0" y1="' + vpY + '" x2="' + w + '" y2="' + (vpY + ay * w) + '" stroke="var(--axis-x)" stroke-width="var(--hair)" opacity="' + Math.min(1, 0.48 * _lScale).toFixed(2) + '"/>';
  lines += '<line x1="' + vpX + '" y1="0" x2="' + vpX + '" y2="' + h + '" stroke="var(--axis-y)" stroke-width="var(--hair)" opacity="' + Math.min(1, 0.42 * _lScale).toFixed(2) + '"/>';
  const r = 9;
  lines += '<circle cx="' + vpX + '" cy="' + vpY + '" r="' + r + '" fill="none" stroke="var(--ink)" stroke-width="var(--hair)" stroke-dasharray="2 3" opacity="' + GRID_CROSS_OPACITY + '"/>';
  lines += '<line x1="' + (vpX - r - 4) + '" y1="' + vpY + '" x2="' + (vpX + r + 4) + '" y2="' + vpY + '" stroke="var(--ink)" stroke-width="var(--hair)" opacity="' + GRID_CROSS_OPACITY + '"/>';
  lines += '<line x1="' + vpX + '" y1="' + (vpY - r - 4) + '" x2="' + vpX + '" y2="' + (vpY + r + 4) + '" stroke="var(--ink)" stroke-width="var(--hair)" opacity="' + GRID_CROSS_OPACITY + '"/>';
  svg.innerHTML = lines;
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

function _applyGridColor(bgHex) {
  if (!bgHex || bgHex.length < 7) return;
  if (bgHex === _lastBgHex) return;
  _lastBgHex = bgHex;
  const rr = parseInt(bgHex.slice(1,3),16);
  const gg = parseInt(bgHex.slice(3,5),16);
  const bb = parseInt(bgHex.slice(5,7),16);
  const bgLum = _hexLuminance(bgHex);
  const [bgH, bgS] = _rgbToHsl(rr, gg, bb);
  const gridH = (bgH + 0.5) % 1.0;
  const gridS = bgS < GRID_GREY_SAT ? 0 : bgS;
  const goLight = bgLum <= 0.18;
  let gridHex;
  if (gridS === 0) {
    gridHex = goLight ? '#ffffff' : '#000000';
  } else {
    gridHex = _hslToHex(gridH, gridS, goLight ? GRID_L_LIGHT : GRID_L_DARK);
    if (_wcag(bgLum, _hexLuminance(gridHex)) < GRID_MIN_CONTRAST) gridHex = goLight ? '#ffffff' : '#000000';
  }
  if (gridHex === _lastGridHex) return;
  _lastGridHex = gridHex;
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
  _renderer.setPixelRatio(window.devicePixelRatio);
  _renderer.setSize(window.innerWidth, window.innerHeight);
  _renderer.autoClear = false;
  _renderer.setScissorTest(true);
  _renderer.setClearColor(0x000000, 0);

  window.addEventListener('resize', () => {
    _renderer.setSize(window.innerWidth, window.innerHeight);
    for (const z of _registeredZones) {
      if (z.camera) { z.camera.aspect = window.innerWidth / window.innerHeight; z.camera.updateProjectionMatrix(); }
      if (z.lineMaterial) { z.lineMaterial.resolution.set(window.innerWidth, window.innerHeight); z.lineMaterial.needsUpdate = true; }
      if (z.svg) drawField(z.svg);
    }
  });
  document.addEventListener('visibilitychange', () => { _tabHidden = document.hidden; if (!_tabHidden) _scheduleRaf(); });
}

function _scheduleRaf() {
  if (_rafId || _tabHidden || !_renderer) return;
  _rafId = requestAnimationFrame(_frame);
}

let _lastNow = 0;
function _frame(now) {
  _rafId = null;
  const dt = Math.min((now - _lastNow) / 1000, 0.1);
  _lastNow = now;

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

    const rect = z.element.getBoundingClientRect();
    const sy = window.innerHeight - rect.bottom;
    _renderer.setScissor(rect.left, sy, rect.width, rect.height);
    _renderer.setViewport(rect.left, sy, rect.width, rect.height);
    _renderer.render(z.scene, z.camera);
  }

  if (needsMore) _scheduleRaf();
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
  _gridScale     = z.baseSettings.gridScale     || 1;
  _gridLineWidth = z.baseSettings.gridLineWidth || 1;
  if (z.svg) drawField(z.svg);
  _applyGridColor(z.baseSettings.bgColor || '#0A0A0A');
}

// ── Zone setup ────────────────────────────────────────────────────────────────
async function _setupZone(cfg) {
  const zoneId = cfg.element.dataset.zone || cfg.element.id || 'zone-0';
  const bl = cfg.baseLayer || {};
  const baseDefaults = {
    meshColor:     bl.meshColor     != null ? bl.meshColor     : '#8A9597',
    bgColor:       bl.bgColor       != null ? bl.bgColor       : '#0A0A0A',
    meshLineWidth: bl.meshLineWidth != null ? bl.meshLineWidth : 1,
    gridScale:     bl.gridScale     != null ? bl.gridScale     : 1,
    gridLineWidth: bl.gridLineWidth != null ? bl.gridLineWidth : 1,
  };

  const saved    = _lsLoad(zoneId);
  const settings = saved ? { ...baseDefaults, ...saved } : { ...baseDefaults };

  const zoneSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  zoneSvg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  zoneSvg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:1;pointer-events:none;';
  cfg.element.appendChild(zoneSvg);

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
    svg:           zoneSvg,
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

  // Apply bg immediately — synchronous, before any async that could fail
  z.element.style.background = settings.bgColor;
  _applyGridColor(settings.bgColor);
  drawField(zoneSvg);
  z.element.addEventListener('plyp-bg', ev => {
    z.element.style.background = ev.detail;
    _applyGridColor(ev.detail);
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
    z.element.style.background = patch.bgColor;
    _lastBgHex = null; // force grid colour recompute
    _applyGridColor(patch.bgColor);
  }
  if ((patch.gridScale !== undefined || patch.gridLineWidth !== undefined) && z === _mostInViewZone) {
    _gridScale     = z.baseSettings.gridScale     || 1;
    _gridLineWidth = z.baseSettings.gridLineWidth || 1;
    if (z.svg) drawField(z.svg);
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

  let mountPlyPlayer;
  try {
    ({ mountPlyPlayer } = await import('/scroll/ply-player.js?v=19'));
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
