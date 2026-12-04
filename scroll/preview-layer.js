// scroll/preview-layer.js
// Base layer: perspective grid SVG + preview mesh renderer + engine-on-tap

const ADDONS_BASE = 'https://cdn.jsdelivr.net/npm/three@0.186.0/examples/jsm/';
const DRACO_PATH  = ADDONS_BASE + 'libs/draco/gltf/';

// ── Preview rotation ──────────────────────────────────────────────────────────
const PREVIEW_SPEED       = 0.15;  // rad/s base
const PREVIEW_AXIS_DRIFT  = 0.07;  // rad/s — how fast the rotation axis wanders
const PREVIEW_SPEED_MIN   = 0.1;   // multiplier floor
const PREVIEW_SPEED_MAX   = 3.5;   // multiplier ceiling (surge)
const PREVIEW_SPEED_CURVE = 2.5;   // power curve bias — long slow stretches, occasional surges

// ── Grid visibility ───────────────────────────────────────────────────────────
const GRID_LINE_OPACITY  = 0.36;   // base for grid/perspective/axis lines (was 0.18)
const GRID_CROSS_OPACITY = 1.0;    // circle + crosshair (was 0.55)

// ── Grid (verbatim from index.html drawField) ─────────────────────────────────
function _daySeed() {
  const d = new Date();
  return d.getFullYear() * 1000 + Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
}
function _seededRand(seed) { const x = Math.sin(seed) * 10000; return x - Math.floor(x); }
const _SEED = _daySeed();

function drawField(svg) {
  const w = window.innerWidth, h = window.innerHeight;
  svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
  const camX   = (_seededRand(_SEED + 1) - 0.5) * 40;
  const camTilt = (_seededRand(_SEED + 2) - 0.5) * 0.02;
  const vpX = w * 0.5 + camX, vpY = h * 0.62;
  let lines = '';
  // All line opacities scale proportionally from GRID_LINE_OPACITY (reference = 0.18 baseline).
  const _lScale = GRID_LINE_OPACITY / 0.18;
  for (let i = 0; i <= 18; i++) {
    const t = i / 18, y = vpY + Math.pow(t, 1.8) * (h - vpY);
    const op = Math.min(1, 0.34 * _lScale * (1 - t * 0.65)).toFixed(3);
    lines += '<line x1="0" y1="' + y + '" x2="' + w + '" y2="' + y + '" stroke="var(--line)" stroke-width="var(--hair)" opacity="' + op + '"/>';
  }
  for (let i = 0; i <= 16; i++) {
    const x = (i / 16) * w;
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

// ── Grid colour (complementary WCAG-contrast rule) ───────────────────────────
const GRID_MIN_CONTRAST = 4.5;   // WCAG AA safety floor
const GRID_GREY_SAT     = 0.15;  // below this bg saturation → neutral (pure white/black)
const GRID_L_LIGHT      = 0.92;  // HSL lightness for grid on dark bg
const GRID_L_DARK       = 0.10;  // HSL lightness for grid on light bg

let _lastBgHex   = null;  // dedup: skip recompute when bg unchanged
let _lastGridHex = null;  // dedup: skip CSS write when grid colour unchanged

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

function _wcag(l1, l2) {
  const hi = Math.max(l1,l2), lo = Math.min(l1,l2);
  return (hi+0.05)/(lo+0.05);
}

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
  const [bgH, bgS, bgL] = _rgbToHsl(rr, gg, bb);

  // Complementary hue; neutralise saturation for near-grey backgrounds
  const gridH = (bgH + 0.5) % 1.0;
  const gridS = bgS < GRID_GREY_SAT ? 0 : bgS;

  // Dark bg → near-white extreme; light bg → near-black extreme
  const goLight = bgLum <= 0.18;
  let gridHex;

  if (gridS === 0) {
    // Neutral bg: skip tinted grey, go straight to pure white/black for maximum contrast
    gridHex = goLight ? '#ffffff' : '#000000';
  } else {
    gridHex = _hslToHex(gridH, gridS, goLight ? GRID_L_LIGHT : GRID_L_DARK);
    // Safety: if the complement extreme still fails WCAG AA, fall back to pure white/black
    if (_wcag(bgLum, _hexLuminance(gridHex)) < GRID_MIN_CONTRAST) {
      gridHex = goLight ? '#ffffff' : '#000000';
    }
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
let _qScratch = null, _vScratch = null; // reused each frame, allocated after _THREE loads
const _registeredZones = [];

async function _ensureRenderer() {
  if (_renderer) return;
  _THREE = await import('https://cdn.jsdelivr.net/npm/three@0.186.0/build/three.module.js');

  const canvas = document.createElement('canvas');
  canvas.id = 'scroll-preview-canvas';
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:1;pointer-events:none;';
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
      if (z.camera) {
        z.camera.aspect = window.innerWidth / window.innerHeight;
        z.camera.updateProjectionMatrix();
      }
    }
  });
  document.addEventListener('visibilitychange', () => {
    _tabHidden = document.hidden;
    if (!_tabHidden) _scheduleRaf();
  });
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
      // Drifting-axis tumble: three slow sines with different periods normalised to a unit axis
      z.axisTime += dt * PREVIEW_AXIS_DRIFT;
      const at = z.axisTime;
      const ax = Math.sin(at * 0.7), ay = Math.sin(at * 1.0 + 1.2), az = Math.sin(at * 0.4 + 2.5);
      const len = Math.sqrt(ax*ax + ay*ay + az*az) || 1;
      if (!_qScratch) { _qScratch = new _THREE.Quaternion(); _vScratch = new _THREE.Vector3(); }
      _vScratch.set(ax/len, ay/len, az/len);
      // Speed surge: three sines (7s/13s/23s) → n in [0,1] → power curve → [SPEED_MIN, SPEED_MAX]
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

// ── Zone setup ────────────────────────────────────────────────────────────────
async function _setupZone(cfg) {
  const z = {
    element:       cfg.element,
    sessionUrl:    cfg.sessionUrl,
    previewUrl:    cfg.previewUrl,
    meshUrl:       cfg.meshUrl,
    startDensity:  cfg.startDensity,
    forceWebGL:    cfg.forceWebGL,
    scene:         null,
    camera:        null,
    pivotGroup:    null,
    axisTime:      0,
    ready:         false,
    engineMounted: false,
    inView:        false,
  };
  _registeredZones.push(z);

  // Fetch session.json — store in DO93_SCROLL.prefetch so engine can reuse the download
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

  // Apply background colour from preset immediately (before mesh loads)
  const bgColor = cur.bgColor || '#0A0A0A';
  z.element.style.background = bgColor;
  _applyGridColor(bgColor);

  // Track background colour changes from the running engine (bubbles up from root)
  z.element.addEventListener('plyp-bg', ev => _applyGridColor(ev.detail));

  // Ensure shared canvas + renderer
  await _ensureRenderer();

  // Build scene (no scene.background — canvas is transparent; zone element carries the bg colour)
  z.scene  = new _THREE.Scene();
  z.camera = new _THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.01, 1000);
  if (Array.isArray(cur.camPos)    && cur.camPos.length    === 3) z.camera.position.fromArray(cur.camPos);
  else                                                             z.camera.position.set(0, 0, 3);
  const tgt = Array.isArray(cur.camTarget) && cur.camTarget.length === 3 ? cur.camTarget : [0, 0, 0];
  z.camera.lookAt(...tgt);

  // Load preview GLB
  const [{ GLTFLoader }, { DRACOLoader }] = await Promise.all([
    import(ADDONS_BASE + 'loaders/GLTFLoader.js'),
    import(ADDONS_BASE + 'loaders/DRACOLoader.js'),
  ]);
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath(DRACO_PATH);
  const loader = new GLTFLoader();
  loader.setDRACOLoader(dracoLoader);

  const meshColor     = cur.meshColor    || '#8A9597';
  const wireframeMode = !!cur.wireframeMode;
  const wireframeOnly = !!cur.wireframeOnly;
  const wfQuadMode    = cur.wfQuadMode !== false;  // default true = EdgesGeometry

  loader.load(z.previewUrl, gltf => {
    gltf.scene.updateMatrixWorld(true);
    const pivotGroup = new _THREE.Group();

    gltf.scene.traverse(c => {
      if (!c.isMesh) return;
      const geo = c.geometry.clone();
      geo.applyMatrix4(c.matrixWorld);
      if (!geo.attributes.normal) geo.computeVertexNormals();

      if (!wireframeOnly) {
        pivotGroup.add(new _THREE.Mesh(geo,
          new _THREE.MeshBasicMaterial({ color: new _THREE.Color(meshColor) })));
      }
      if (wireframeMode) {
        const wfGeo = wfQuadMode
          ? new _THREE.EdgesGeometry(geo, 1)
          : new _THREE.WireframeGeometry(geo);
        pivotGroup.add(new _THREE.LineSegments(wfGeo,
          new _THREE.LineBasicMaterial({ color: new _THREE.Color(meshColor) })));
      }
    });

    // Centre same as loadGLB in ply-player.js
    const box = new _THREE.Box3().setFromObject(pivotGroup);
    const ctr = new _THREE.Vector3();
    box.getCenter(ctr);
    pivotGroup.position.sub(ctr);

    z.scene.add(pivotGroup);
    z.pivotGroup = pivotGroup;
    z.ready = true;

    // Preview visible — start engine asset prefetch (mesh + audio)
    if (S.startPrefetch) S.startPrefetch();

    _scheduleRaf();
  }, undefined, err => console.error('[Preview] GLB load error:', err));

  // IntersectionObserver: only render in-view zones
  const io = new IntersectionObserver(entries => {
    for (const en of entries) {
      z.inView = en.isIntersecting;
      if (z.inView) _scheduleRaf();
    }
  }, { threshold: 0 });
  io.observe(z.element);

  // Tap = first click (a scroll doesn't fire 'click')
  z.element.addEventListener('click', ev => _startEngine(z), { once: true });
}

// ── Engine on tap ─────────────────────────────────────────────────────────────
async function _startEngine(z) {
  if (z.engineMounted) return;
  z.engineMounted = true;

  // Create AudioContext in this gesture (iOS unlock)
  let audioCtx = null;
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (_) {}
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch (_) {}

  // Dynamically import PLY Player (not loaded before tap)
  let mountPlyPlayer;
  try {
    ({ mountPlyPlayer } = await import('/scroll/ply-player.js?v=11'));
  } catch (e) {
    console.error('[scroll] Failed to load PLY Player:', e);
    z.engineMounted = false;
    return;
  }

  // Zone starts invisible over the preview — will fade in when engine is ready
  Object.assign(z.element.style, {
    opacity:    '0',
    transition: 'none',
    position:   'relative',
    zIndex:     '2',
  });

  mountPlyPlayer(z.element, {
    sessionUrl:          z.sessionUrl,
    meshUrl:             z.meshUrl,
    startDensity:        z.startDensity,
    forceWebGL:          z.forceWebGL,
    audioContext:        audioCtx,
    tapAlreadyRequested: true,
    onReady() {
      // Crossfade: engine fades in over 0.6 s, then stop preview for this zone
      z.element.style.transition = 'opacity 0.6s ease';
      z.element.style.opacity    = '1';
      setTimeout(() => {
        z.ready = false;
        // Task 1: move grid inside zone's stacking context so it sits above the engine
        // canvas (z-index:auto) but below status-bar (z-index:4) / console (z-index:20).
        // .plyp has contain:layout which traps position:fixed children; use absolute instead
        // (zone is 100vw × 100svh, so inset:0 gives the same viewport coverage).
        const gridSvg = document.getElementById('scroll-field');
        if (gridSvg) {
          Object.assign(gridSvg.style, {
            position:      'absolute',
            inset:         '0',
            width:         '100%',
            height:        '100%',
            zIndex:        '3',
            pointerEvents: 'none',
          });
          z.element.appendChild(gridSvg);
          drawField(gridSvg);
        }
      }, 700);
    },
  }).catch(e => {
    console.error('[scroll] PLY Player mount failed:', e);
    z.element.style.opacity = '1';
    z.engineMounted = false;
  });
}

// ── Public API ────────────────────────────────────────────────────────────────
export function initPreviewLayer(zones) {
  // Grid SVG (redrawn on resize)
  const gridSvg = document.getElementById('scroll-field');
  if (gridSvg) {
    drawField(gridSvg);
    window.addEventListener('resize', () => drawField(gridSvg));
  }
  // Start each zone's base layer
  zones.forEach(cfg => _setupZone(cfg));
}
