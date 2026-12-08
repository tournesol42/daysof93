/* scroll/assemblage.js  v44 — Assemblage zone engine (Zone 2)
   mountAssemblage(root, opts)
   Always BARCODE mode, barAxis='h' (horizontal bars), seed=68296.
   No audio, no tap — runs when in view, pauses when off-screen. */

export function mountAssemblage(root, opts = {}) {

  /* ── Elastic scroll config ──────────────────────────────────────────── */
  const ELASTIC_DEFAULT = {
    gain:      0.0014,
    maxSpread: 1.8,
    stiffness: 34,
    damping:   4.5,
    phaseLag:  0.41,
  };
  const ELASTIC = { ...ELASTIC_DEFAULT };

  /* ── BC fader defaults (barcode mode) ──────────────────────────────── */
  const CFG_DEFAULT = {
    // fader main values
    pieces:   0.064,
    spread:   0.227,
    displace: 0.693,
    zoom:     0.00,
    opacity:  0.552,
    mono:     0.15,
    lines:    0.00,
    reveal:   0.061,
    bright:   0.50,
    // fader small-handle values
    bcGapVar: 1,
    bcDir:    0.299,
    bcSlit:   0.00,
    bcGuard:  0.497,
    bcHeight: 0.379,
    // motion knobs
    speed:    0.212,
    travel:   0.381,
    snap:     0.148,
    breathe:  0.071,
    chaos:    0.201,
    // visual
    seed:        68296,
    bg:          '#0d0c0c',
    border:      'white',
    borderWidth: 0.35,
  };

  const LS_KEY = 'do93.scroll.as.v3';
  let CFG = { ...CFG_DEFAULT };
  try {
    const s = localStorage.getItem(LS_KEY);
    if (s) {
      const saved = JSON.parse(s);
      if (saved._elastic) Object.assign(ELASTIC, saved._elastic);
      const { _elastic, ...cfgSaved } = saved;
      CFG = { ...CFG_DEFAULT, ...cfgSaved };
    }
  } catch (_) {}
  function saveCFG() {
    try { localStorage.setItem(LS_KEY, JSON.stringify({ ...CFG, _elastic: { ...ELASTIC } })); } catch (_) {}
  }

  const P  = () => ({ pieces: CFG.pieces, spread: CFG.spread, displace: CFG.displace,
                       zoom: CFG.zoom, opacity: CFG.opacity, mono: CFG.mono,
                       lines: CFG.lines, reveal: CFG.reveal, bright: CFG.bright });
  const MV = () => ({ speed: CFG.speed, travel: CFG.travel, snap: CFG.snap,
                       breathe: CFG.breathe, chaos: CFG.chaos });

  /* ── RNG / noise ────────────────────────────────────────────────────── */
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hash01(a, b) {
    let h = Math.imul((a | 0) ^ 0x9E3779B1, 0x85EBCA6B) ^ Math.imul((b | 0) + 0x632BE5AB, 0xC2B2AE35);
    h ^= h >>> 13; h = Math.imul(h, 0x27D4EB2F); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  const TAU = Math.PI * 2;
  function noise1(t, off, f) {
    return Math.sin(TAU * f * t + off) * 0.5
         + Math.sin(TAU * f * 2.17 * t + off * 1.3) * 0.3
         + Math.sin(TAU * f * 0.43 * t + off * 0.7) * 0.2;
  }
  function tri(x) { const f = x - Math.floor(x); return f < 0.5 ? f * 4 - 1 : 3 - f * 4; }
  const easeOut = p => { const q = 1 - Math.min(1, Math.max(0, p)); return 1 - q * q; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ── Canvas setup ───────────────────────────────────────────────────── */
  const canvas = document.createElement('canvas');
  canvas.className = 'as-canvas';
  root.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  const scratch = document.createElement('canvas');
  const sctx = scratch.getContext('2d');

  /* ── Zone geometry ──────────────────────────────────────────────────── */
  let zW = 0, zH = 0, dpr = 1;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    zW = root.clientWidth || window.innerWidth;
    zH = root.clientHeight || window.innerHeight;
    canvas.width  = Math.round(zW * dpr);
    canvas.height = Math.round(zH * dpr);
    needsRegen = true;
    dirty = true;
  }

  /* ── Image loading ──────────────────────────────────────────────────── */
  let img = null;
  function loadImage(src, cors) {
    const im = new Image();
    if (cors) im.crossOrigin = 'anonymous';
    im.onload  = () => { img = im; needsRegen = true; dirty = true; };
    im.onerror = () => { if (cors) loadImage(src, false); };
    im.src = src;
  }
  loadImage(opts.imageUrl || 'https://daysof93-cdn.b-cdn.net/assemblage.png', true);

  /* ── Band layout ────────────────────────────────────────────────────── */
  // Place band as high as possible: cy so that at maxSpread + overshoot the top
  // stripe stays just inside the zone top (2% margin).
  const BAND_OVERSHOOT = 0.2;  // extra headroom above maxSpread for spring bounce

  function barcodeBox() {
    if (!zW || !zH) return { x: 0, y: 0, w: 1, h: 1 };
    const restH  = zH * 0.30;
    const bandH  = restH + (zH * 0.85 - restH) * clamp(CFG.bcHeight, 0, 1);
    const h      = Math.max(2, Math.round(bandH));
    const margin = zH * 0.02;
    const halfH  = h / 2;
    const cyRaw  = margin + halfH * (ELASTIC.maxSpread + BAND_OVERSHOOT);
    const cy     = clamp(Math.round(cyRaw), Math.round(margin + halfH), Math.round(zH - margin - halfH));
    return { x: 0, y: Math.round(cy - halfH), w: zW, h };
  }

  /* ── State ──────────────────────────────────────────────────────────── */
  let pieces    = [];
  let srcMap    = { k: 1, regCx: 0, regCy: 0 };
  let needsRegen = true, dirty = true;
  let mt = 0, mSpeedSm = 1;

  /* ── Barcode generation ─────────────────────────────────────────────── */
  function generateBarcode() {
    if (!img || zW < 1 || zH < 1) return;
    needsRegen = false;
    pieces = [];
    const IW = img.naturalWidth, IH = img.naturalHeight;
    const p    = P();
    const seed = Math.round(CFG.seed);
    const rnd  = mulberry32(seed * 6151 + 29);
    const box  = barcodeBox();
    // barAxis='h': bars stacked top→bottom, Lu=height, Lc=width
    const Lu = box.h, Lc = box.w;
    const N = Math.round(8 + Math.pow(p.pieces, 1.5) * 292);

    // bar widths: EQUAL → RANDOM → EXP/LOG  (small handle = direction of ramp)
    const kR = Math.min(1, p.displace * 2), kE = Math.max(0, p.displace * 2 - 1);
    const a = 1 - 2 * CFG.bcDir;
    const ws = [];
    for (let i = 0; i < N; i++) {
      const t = N > 1 ? i / (N - 1) : 0.5;
      const g = a * t + (1 - Math.abs(a)) * (1 - Math.abs(2 * t - 1));
      ws.push(Math.exp(kR * (1 - kE) * 1.5 * (rnd() * 2 - 1) + kE * 4 * g));
    }
    const mean = ws.reduce((s, w) => s + w, 0) / N;

    // gaps: TIGHT → WIDE; small handle = variation
    const gapR = Math.pow(p.spread, 1.3) * 2.2;
    const gs = [];
    for (let i = 0; i < N - 1; i++)
      gs.push(gapR * mean * Math.exp(CFG.bcGapVar * 2.2 * (rnd() * 2 - 1)));
    const total = ws.reduce((s, w) => s + w, 0) + gs.reduce((s, g) => s + g, 0);
    const k = Lu / total;

    // guard bars (EVEN → STEPPED; small handle extends them)
    const guardIdx = new Set();
    if (CFG.bcGuard > 0.01 && N >= 6)
      [0, Math.floor(N / 2) - 1, N - 2].forEach(j => { guardIdx.add(j); guardIdx.add(j + 1); });
    const guardExt = CFG.bcGuard * 0.22 * Lc;

    srcMap = {
      k:      Math.min(IW / box.w, IH / box.h) / (1 + p.zoom * 2.5),
      regCx:  box.x + box.w / 2,
      regCy:  box.y + box.h / 2,
    };
    const mr    = mulberry32(seed * 977 + 3);
    const phase = rnd() * TAU;
    let u = box.y;

    for (let i = 0; i < N; i++) {
      const wu   = Math.max(0.35, ws[i] * k);
      const step = Math.floor(rnd() * 4) / 3;
      let lc     = Lc * (1 - p.lines * 0.6 * step);
      if (guardIdx.has(i)) lc += guardExt;
      const sl   = CFG.bcSlit * (0.6 * Math.sin(i * 0.35 + phase) + 0.4 * (rnd() * 2 - 1));
      const m    = {
        o1: mr() * 1000, o2: mr() * 1000, o3: mr() * 1000,
        o4: mr() * 1000, o5: mr() * 1000,
        fq: 0.06 + mr() * 0.22, au: 0.4 + mr() * 0.9, av: mr(),
        slide: mr() < 0.3, snapRoll: mr(), ghostRoll: mr(), intv: 0.6 + mr() * 0.8,
      };
      pieces.push({
        idx:   i,
        x:     box.x,
        y:     u,
        w:     lc,
        h:     wu,
        sdx:   sl * IW * 0.12,
        sdy:   sl * IH * 0.18,
        alpha: Math.min(1, (0.25 + p.opacity * 0.75) * (0.85 + rnd() * 0.15)),
        mono:  clamp(p.mono + (rnd() - 0.5) * 0.3, 0, 1),
        m,
      });
      u += wu + (i < N - 1 ? gs[i] * k : 0);
    }
    updateMotionRects();
  }

  /* ── Motion ─────────────────────────────────────────────────────────── */
  function motionActive() {
    const M = MV();
    return M.speed > 0.001 && (M.travel > 0 || M.snap > 0 || M.breathe > 0 || M.chaos > 0);
  }

  function advanceMotion(dt) {
    const M  = MV();
    const rt = performance.now() * 0.001;
    const drv = Math.tanh((Math.sin(TAU * 0.15 * rt) * 0.6 + Math.sin(TAU * 0.22 * rt + 1.3) * 0.4) * 1.2);
    const burst = (M.chaos > 0.2 && Math.sin(TAU * 0.1 * rt + 0.7) > 0.85) ? 1.6 : 1;
    const target = Math.exp(drv * 1.8 * M.chaos) * burst;
    mSpeedSm += (target - mSpeedSm) * 0.1;
    mt += dt * Math.pow(M.speed, 1.6) * 2.2 * mSpeedSm;
  }

  function motionRect(pc, T) {
    const M = MV(), m = pc.m;
    if (!m || (M.travel <= 0 && M.snap <= 0 && M.breathe <= 0 && M.chaos <= 0))
      return { x: pc.x, y: pc.y, w: pc.w, h: pc.h };
    let t = T;
    // stutter
    if (M.chaos > 0 && hash01(pc.idx * 31 + 7, Math.floor(T * 1.5)) < M.chaos * 0.35)
      t = Math.floor(T * 7) / 7;

    // barcode amp (bars rest fully when speed=0)
    const amp = Math.min(1, M.speed * 4);
    const A   = M.travel * 230 * 0.5, Ac = M.travel * 70 * 0.2;
    let du = m.slide
      ? A * m.au * tri(t * m.fq * 0.6 + m.o1 * 0.001)
      : A * m.au * noise1(t, m.o1, m.fq);
    let dv = Ac * m.av * noise1(t, m.o2, m.fq * 1.3);

    // snap: jump between held positions
    if (m.snapRoll < M.snap) {
      const interval = (2.6 - 2.2 * M.snap) * m.intv;
      const tt = t + m.o4 * 0.01;
      const kk = Math.floor(tt / interval), tin = tt - kk * interval;
      const cur  = hash01(pc.idx, kk)     * 2 - 1;
      const prev = hash01(pc.idx, kk - 1) * 2 - 1;
      const v    = prev + (cur - prev) * easeOut(tin / 0.12);
      const A2   = Math.max(A, 70 * M.snap);
      du = du * 0.25 + A2 * 1.3 * v;
      dv += Ac * 0.5 * v;
    }
    // re-cut: sudden teleport along axis
    if (M.chaos > 0) {
      const rint = 7 - 5 * M.chaos;
      const kk = Math.floor((t + m.o5 * 0.01) / rint);
      if (hash01(pc.idx + 500, kk) < M.chaos)
        du += (hash01(pc.idx + 700, kk) - 0.5) * 2 * (120 + A);
    }
    // breathe: window grows/shrinks
    const b   = M.breathe * 0.6;
    const sa  = Math.max(0.25, 1 + b * noise1(t, m.o2 + 50, m.fq * 0.8));
    const sc  = Math.max(0.25, 1 + b * noise1(t, m.o3 + 90, m.fq * 0.9));

    du *= amp; dv *= amp;
    const sa2 = 1 + (sa - 1) * amp, sc2 = 1 + (sc - 1) * amp;
    // barAxis='h' (sv=true): du → y-motion, dv → x-motion
    const dy = du, dx = dv;
    const w = pc.w * sc2, h = pc.h * sa2;
    const cx = pc.x + pc.w / 2 + dx, cy = pc.y + pc.h / 2 + dy;
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }

  function updateMotionRects() {
    pieces.forEach(pc => { pc.cur = motionRect(pc, mt); });
  }

  /* ── Elastic scroll spring ──────────────────────────────────────────── */
  let _prevScrollY  = window.scrollY;
  let _scrollVelSm  = 0;
  let _spread       = 1;
  let _spreadVel    = 0;

  function tickSpring(dt) {
    const scrollY  = window.scrollY;
    const rawDelta = (scrollY - _prevScrollY) / (dt + 1e-6);
    _prevScrollY   = scrollY;
    _scrollVelSm  += (rawDelta - _scrollVelSm) * (1 - Math.exp(-dt * 8));
    const target   = Math.min(ELASTIC.maxSpread, 1 + ELASTIC.gain * Math.abs(_scrollVelSm));
    const springF  = (target - _spread) * ELASTIC.stiffness - _spreadVel * ELASTIC.damping;
    _spreadVel    += springF * dt;
    _spread       += _spreadVel * dt;
    _spread        = Math.max(0.7, _spread);
  }

  /* ── Drawing ────────────────────────────────────────────────────────── */
  function applyBrightness(cw, ch) {
    const b = CFG.bright;
    if (Math.abs(b - 0.5) < 0.002) return;
    sctx.globalCompositeOperation = 'source-atop';
    sctx.fillStyle = b < 0.5
      ? `rgba(0,0,0,${(0.5 - b) * 2})`
      : `rgba(255,255,255,${(b - 0.5) * 2})`;
    sctx.fillRect(0, 0, cw, ch);
    sctx.globalCompositeOperation = 'source-over';
  }

  function drawPiece(g, pc, rb) {
    if (!img) return;
    const IW = img.naturalWidth, IH = img.naturalHeight;
    let sw = rb.w * srcMap.k, sh = rb.h * srcMap.k;
    const fit = Math.min(1, IW / (sw || 1), IH / (sh || 1));
    sw *= fit; sh *= fit;
    const scx = IW / 2 + (rb.x + rb.w / 2 - srcMap.regCx) * srcMap.k + pc.sdx;
    const scy = IH / 2 + (rb.y + rb.h / 2 - srcMap.regCy) * srcMap.k + pc.sdy;
    const sx  = clamp(scx - sw / 2, 0, Math.max(0, IW - sw));
    const sy  = clamp(scy - sh / 2, 0, Math.max(0, IH - sh));
    const cw  = Math.max(1, Math.ceil(rb.w * dpr));
    const ch  = Math.max(1, Math.ceil(rb.h * dpr));
    if (scratch.width < cw || scratch.height < ch) {
      scratch.width  = Math.max(scratch.width,  cw);
      scratch.height = Math.max(scratch.height, ch);
    }
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.globalAlpha = 1;
    sctx.globalCompositeOperation = 'source-over';
    sctx.clearRect(0, 0, cw, ch);
    if (sw > 0.5 && sh > 0.5) sctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
    if (pc.mono > 0.01) {
      sctx.globalCompositeOperation = 'saturation';
      sctx.fillStyle = `rgba(128,128,128,${pc.mono})`;
      sctx.fillRect(0, 0, cw, ch);
    }
    applyBrightness(cw, ch);
    g.save();
    g.globalAlpha = pc.alpha;
    g.drawImage(scratch, 0, 0, cw, ch, rb.x, rb.y, rb.w, rb.h);
    g.restore();
  }

  function elasticRb(pc, bandCy, halfBandH) {
    const cur    = pc.cur || pc;
    const origCy = cur.y + cur.h / 2;
    const dNorm  = halfBandH > 0 ? Math.abs(origCy - bandCy) / halfBandH : 0;
    const eff    = 1 + (_spread - 1) * clamp(1 - ELASTIC.phaseLag * dNorm, 0.1, 1);
    const rawCy  = bandCy + (origCy - bandCy) * eff;
    // clamp to zone bounds so stripes are never cut at the edges
    const margin = zH * 0.02;
    const newCy  = clamp(rawCy, margin + cur.h / 2, zH - margin - cur.h / 2);
    return { x: cur.x, y: newCy - cur.h / 2, w: cur.w, h: cur.h };
  }

  function drawScene(g) {
    if (!pieces.length || !img) return;
    const box      = barcodeBox();
    const bandCy   = box.y + box.h / 2;
    const halfBandH = Math.max(1, box.h / 2);

    pieces.forEach(pc => drawPiece(g, pc, elasticRb(pc, bandCy, halfBandH)));

    if (CFG.border !== 'off' && CFG.borderWidth > 0) {
      const col = { black: '#000', white: '#fff', orange: '#FF6B00' }[CFG.border] || '#fff';
      g.save();
      g.strokeStyle = col;
      g.lineWidth   = CFG.borderWidth;
      pieces.forEach(pc => {
        const rb = elasticRb(pc, bandCy, halfBandH);
        g.strokeRect(rb.x, rb.y, rb.w, rb.h);
      });
      g.restore();
    }
  }

  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = CFG.bg;
    ctx.fillRect(0, 0, zW, zH);
    drawScene(ctx);
  }

  /* ── RAF loop ───────────────────────────────────────────────────────── */
  let rafId = null, inView = false, lastT = 0;

  function scheduleRaf() {
    if (rafId || !inView) return;
    rafId = requestAnimationFrame(tick);
  }
  function tick(now) {
    rafId = null;
    if (!inView) return;
    if (lastT === 0) lastT = now;
    const dt = Math.min(0.1, (now - lastT) / 1000);
    lastT = now;

    tickSpring(dt);
    if (needsRegen) { generateBarcode(); dirty = true; }
    if (motionActive()) { advanceMotion(dt); updateMotionRects(); dirty = true; }
    if (Math.abs(_spread - 1) > 0.001 || Math.abs(_spreadVel) > 0.001) dirty = true;

    if (dirty) { dirty = false; render(); }
    scheduleRaf();
  }

  /* ── IntersectionObserver ────────────────────────────────────────────── */
  const io = new IntersectionObserver(entries => {
    inView = entries[0].isIntersecting;
    if (inView) { lastT = 0; scheduleRaf(); }
  }, { threshold: 0.01 });
  io.observe(root);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && inView) { lastT = 0; scheduleRaf(); }
  });

  /* ── ResizeObserver ─────────────────────────────────────────────────── */
  const ro = new ResizeObserver(() => { resize(); scheduleRaf(); });
  ro.observe(root);

  /* ── Emit bg ─────────────────────────────────────────────────────────── */
  function emitBg() {
    root.dispatchEvent(new CustomEvent('plyp-bg', { bubbles: true, detail: CFG.bg }));
  }
  emitBg();

  /* ── Zone console ───────────────────────────────────────────────────── */
  const BC_LABELS = [
    'FEW → MANY', 'TIGHT → WIDE', 'EQUAL → EXP', 'FULL → NEAR',
    'GHOST → SOLID', 'COLOUR → MONO', 'EVEN → STEPPED', 'HIDDEN → REVEAL', 'BLACK → WHITE',
  ];
  const BC_KEYS  = ['pieces','spread','displace','zoom','opacity','mono','lines','reveal','bright'];
  const H2_KEYS  = ['bcHeight','bcGapVar','bcDir','bcSlit',null,null,'bcGuard',null,null];
  const H2_NAMES = ['HEIGHT','GAP VAR','DIR','SLIT',null,null,'GUARD',null,null];
  const MOT_KEYS = ['speed','travel','snap','breathe','chaos'];
  const MOT_LBL  = ['SPEED','TRAVEL','SNAP','BREATHE','CHAOS'];

  function rangeRow(key, label, min, max, step, val) {
    const v = typeof val === 'number' ? val : CFG[key];
    return `<div class="as-row" data-key="${key}">
      <label>${label}</label>
      <input type="range" min="${min}" max="${max}" step="${step}" value="${v}">
      <span class="as-val">${Number(v).toFixed(step < 0.01 ? 4 : 2)}</span>
    </div>`;
  }

  function buildConsoleHTML() {
    let bars = BC_KEYS.map((k, i) => rangeRow(k, BC_LABELS[i], 0, 1, 0.001, CFG[k])).join('');
    H2_KEYS.forEach((k, i) => {
      if (k) bars += rangeRow(k, '↳ ' + H2_NAMES[i], 0, 1, 0.001, CFG[k]);
    });
    const mot = MOT_KEYS.map((k, i) => rangeRow(k, MOT_LBL[i], 0, 1, 0.001, CFG[k])).join('');
    const bOpts = ['white','black','orange','off'].map(v =>
      `<option value="${v}"${CFG.border === v ? ' selected' : ''}>${v.toUpperCase()}</option>`).join('');
    const el = ELASTIC;
    return `
<div class="as-console-head">ASSEMBLAGE <button class="as-close">×</button></div>
<div class="as-console-body">
  <details open><summary>BARS</summary>${bars}</details>
  <details open><summary>MOTION</summary>${mot}</details>
  <details open><summary>SEED</summary>
    <div class="as-row as-row-2">
      <label>SEED</label>
      <input type="number" class="as-seed-num" value="${CFG.seed}" min="0" max="99999" step="1">
    </div>
    <div class="as-btns">
      <button class="as-btn" id="as-new-cut">NEW CUT</button>
      <button class="as-btn" id="as-copy-settings">COPY SETTINGS</button>
      <button class="as-btn" id="as-reset-defaults">RESET</button>
    </div>
  </details>
  <details><summary>VISUAL</summary>
    <div class="as-row as-row-2" data-key="bg">
      <label>BG</label>
      <input type="color" value="${CFG.bg}">
    </div>
    <div class="as-row as-row-2" data-key="border">
      <label>BORDER</label>
      <select>${bOpts}</select>
    </div>
    ${rangeRow('borderWidth','BORDER W', 0, 4, 0.05, CFG.borderWidth)}
  </details>
  <details><summary>ELASTIC</summary>
    ${rangeRow('el-gain',  'GAIN',      0,    0.005, 0.0001, el.gain)}
    ${rangeRow('el-max',   'MAX SPREAD',1,    8,     0.1,    el.maxSpread)}
    ${rangeRow('el-stiff', 'STIFFNESS', 1,    80,    1,      el.stiffness)}
    ${rangeRow('el-damp',  'DAMPING',   1,    20,    0.5,    el.damping)}
    ${rangeRow('el-phase', 'PHASE LAG', 0,    1,     0.01,   el.phaseLag)}
  </details>
</div>`;
  }

  const cons = document.createElement('div');
  cons.className = 'as-console';
  cons.innerHTML = buildConsoleHTML();
  root.appendChild(cons);

  // stop console events from bubbling to the zone element's click/pointerdown listeners
  cons.addEventListener('wheel',       e => { e.stopPropagation(); }, { passive: false });
  cons.addEventListener('click',       e => { e.stopPropagation(); });
  cons.addEventListener('pointerdown', e => { e.stopPropagation(); });

  /* ── Console input wiring ───────────────────────────────────────────── */
  const REGEN_KEYS = new Set([
    'pieces','spread','displace','zoom','lines',
    'bcHeight','bcGapVar','bcDir','bcSlit','bcGuard',
  ]);
  const EL_MAP = { 'el-gain':'gain','el-max':'maxSpread','el-stiff':'stiffness','el-damp':'damping','el-phase':'phaseLag' };

  cons.addEventListener('input', e => {
    const row = e.target.closest('[data-key]');
    if (!row) return;
    const key = row.dataset.key;
    if (key in EL_MAP) {
      ELASTIC[EL_MAP[key]] = parseFloat(e.target.value);
      const valEl = row.querySelector('.as-val');
      if (valEl) valEl.textContent = EL_MAP[key] === 'gain'
        ? ELASTIC.gain.toFixed(4)
        : Number(e.target.value).toFixed(EL_MAP[key] === 'stiffness' || EL_MAP[key] === 'damping' ? 0 : 2);
      if (EL_MAP[key] === 'maxSpread') needsRegen = true;  // band position depends on maxSpread
      saveCFG();
      dirty = true;
      return;
    }
    if (e.target.type === 'range') {
      const v = parseFloat(e.target.value);
      CFG[key] = v;
      const valEl = row.querySelector('.as-val');
      if (valEl) valEl.textContent = v.toFixed(key === 'borderWidth' ? 2 : 2);
      if (REGEN_KEYS.has(key)) needsRegen = true;
      dirty = true;
      saveCFG();
    }
  });

  cons.addEventListener('change', e => {
    const row = e.target.closest('[data-key]');
    if (!row) return;
    const key = row.dataset.key;
    if (key === 'bg') {
      CFG.bg = e.target.value; dirty = true; emitBg(); saveCFG();
    } else if (key === 'border') {
      CFG.border = e.target.value; dirty = true; saveCFG();
    }
  });

  function wirePerElementHandlers() {
    const seedEl = cons.querySelector('.as-seed-num');
    if (seedEl) {
      seedEl.addEventListener('change', () => {
        CFG.seed = Math.max(0, Math.round(parseFloat(seedEl.value) || 0));
        seedEl.value = CFG.seed;
        needsRegen = true; dirty = true; saveCFG(); scheduleRaf();
      });
    }

    const newCutBtn = cons.querySelector('#as-new-cut');
    if (newCutBtn) {
      newCutBtn.addEventListener('click', () => {
        CFG.seed = Math.floor(Math.random() * 90000) + 1000;
        if (seedEl) seedEl.value = CFG.seed;
        needsRegen = true; dirty = true; saveCFG(); scheduleRaf();
      });
    }

    const closeBtn = cons.querySelector('.as-close');
    if (closeBtn) closeBtn.addEventListener('click', () => cons.classList.remove('as-console-open'));

    const copyBtn = cons.querySelector('#as-copy-settings');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        const payload = { ...CFG, _elastic: { ...ELASTIC } };
        const json = JSON.stringify(payload, null, 2);
        navigator.clipboard.writeText(json).catch(() => {});
        const a = document.createElement('a');
        a.href = 'data:application/json,' + encodeURIComponent(json);
        a.download = 'assemblage-zone2-settings.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      });
    }

    const resetBtn = cons.querySelector('#as-reset-defaults');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        CFG = { ...CFG_DEFAULT };
        Object.assign(ELASTIC, ELASTIC_DEFAULT);
        cons.innerHTML = buildConsoleHTML();
        wirePerElementHandlers();
        needsRegen = true; dirty = true;
        saveCFG(); scheduleRaf(); emitBg();
      });
    }
  }

  wirePerElementHandlers();

  document.addEventListener('as-toggle-console', () => cons.classList.toggle('as-console-open'));

  /* ── Init ───────────────────────────────────────────────────────────── */
  resize();
}
