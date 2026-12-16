// scroll/cadzone.js  v54  —  Zone 3 (CAD)
// 1:1 port of Zone4_CAD.html — all stages 1–6, all defaults, full console
// Adaptations: mountCadZone(root,opts), no AudioContext creation, no file-drop,
//              no Space capture, no C key, cad- prefix, cadzone.cfg, ResizeObserver,
//              IntersectionObserver pause, 'cad-toggle-console' event, 'cad-start-audio' event

export function mountCadZone(root, opts = {}) {

// ── URLs ────────────────────────────────────────────────────────────────────
const URLS = {
  sines: 'https://daysof93-cdn.b-cdn.net/Scroll%20page/Zone4/Scroll%20zone%204%20music/organiccad_sines_105bpm_32bars_v2.mp3',
  drums: 'https://daysof93-cdn.b-cdn.net/Scroll%20page/Zone4/Scroll%20zone%204%20music/organiccad_drums_105bpm_32bars_v2.mp3',
  kick:  'https://daysof93-cdn.b-cdn.net/Scroll%20page/Zone4/Scroll%20zone%204%20music/organiccad_kick_105bpm_32bars_v2.mp3',
};
const TRACKS = ['sines', 'drums', 'kick'];
const BPM = 105, BARS = 32;

const DEFAULTS = {
  autoStages: true, stage: 1, len1: 1, len2: 4, len3: 4, len4: 8, len5: 8,
  bg: '#ffffff', bg1: '#F6F6F6', bg2: '#FFFFFF', bg3: '#F6F6F6', bg4: '#F4F4F4', bg5: '#F4F4F4', bg6: '#F5F5FF',
  lineCol: '#000000', lineW: 0.25, vpX: 0.47, vpY: 0.5,
  baseSize: 34, sizeAmt: 2.15,
  maxSquares: 46, spread: 0.38,
  moveAmt: 0.35, moveSnap: 0.35, jitter: 11.5,
  boxCount: 22, sizeVar: 1, depth: 0.62, depthVar: 0.55, depthAmt: 0.61, drift: 0.35, recutThr: 0.85,
  len6: 8, cubeSize: 0.15, splitAmt: 0.32, formIn: 1.5, gap: 2, kickPulse: 1.75, turnEvery: 1, turnTime: 0.08,
  towerSize: 0.33, towerBlocks: 136, flyTime: 0.7, colourAmt: 0.75, grids: 5, faceShade: 0.08,
  orbitSpeed: 14, orbitIn: 2, tilt: 0.22,
  racers: 7, racerSpeed: 1.3, racerTurn: 0.9, racerStair: 1, racerHairpin: 1, racerTrail: 0.9, racerGrid: 47, racersTo: 6,
  trailOpacity: 0.82, trailMusic: 0.51, dots: 1,
  gridSH: false, gridSHEvery: 0.5,
  revealAmt: 0.85, revealSize: 0.05, revealFade: 10.1, revealHold: 4.4, revealFollow: false, racerLineW: 0.3, revealMax: 3, revealGrid: 1,
  cS1: 3, cS2: 0.5, cS3: 0.76, cS4: 1, cS5: 1, cS6: 1, cA1: 0, cA2: 0.11, cA3: 1, cA4: 0, cA5: 0, cA6: 0,
  pcS1: 1.02, pcS2: 1.4, pcS3: 1.37, pcS4: 2.34, pcS5: 1, pcS6: 0.2, pcA1: 0.05, pcA2: 0.13, pcA3: 0.17, pcA4: 0.08, pcA5: 0, pcA6: 0,
  hitThr: 0.55, minGap: 110, volSines: 1, volDrums: 1, volKick: 1,
};
let S = { ...DEFAULTS };
function fromStarts(o) {
  if (o && o.b2 !== undefined && o.len1 === undefined) { const b = [0, o.b2, o.b3, o.b4, o.b5 ?? 20, o.b6 ?? 24]; for (let i = 1; i <= 5; i++) o['len' + i] = Math.max(0, b[i] - b[i - 1]); }
  return o;
}
try { const s = JSON.parse(localStorage.getItem('cadzone.cfg') || 'null'); if (s) S = { ...DEFAULTS, ...fromStarts(s) }; } catch (e) {}
const saveS = () => { try { localStorage.setItem('cadzone.cfg', JSON.stringify(S)); } catch (e) {} };

// ── DOM ──────────────────────────────────────────────────────────────────────
root.classList.add('cad-zone');
const cv = document.createElement('canvas');
cv.className = 'cad-canvas';
root.appendChild(cv);
const statusEl = document.createElement('div');
statusEl.className = 'cad-status';
root.appendChild(statusEl);
const con = document.createElement('div');
con.className = 'cad-console';
root.appendChild(con);
const g = cv.getContext('2d');

let W = 0, H = 0, dpr = 1;
let pat = null;
let pcKey = '';
function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  W = root.clientWidth; H = root.clientHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  pat = null; pcKey = '';
}
const ro = new ResizeObserver(() => resize());
ro.observe(root);
resize();

// ── utils ────────────────────────────────────────────────────────────────────
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let rnd = mulberry32(93);
const rr = (a, b) => a + (b - a) * rnd();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function shadeCol(hex, k) { const [r, g2, b] = hexRgb(hex); return `rgb(${Math.round(r * k)},${Math.round(g2 * k)},${Math.round(b * k)})`; }
function mixCol(a, b, t) { const A1 = hexRgb(a), B1 = hexRgb(b); return '#' + A1.map((v, i) => Math.round(v + (B1[i] - v) * t).toString(16).padStart(2, '0')).join(''); }

// ── audio ────────────────────────────────────────────────────────────────────
let actx = null, bufs = { sines: null, drums: null, kick: null }, srcs = [], gains = {}, ans = {}, playing = false, t0 = 0, loopDur = BARS * 4 * 60 / BPM;
const td = {}, fd = {};
const rawBufs = { sines: null, drums: null, kick: null };
let loadState = 'prefetching';

// Prefetch all 3 tracks immediately on mount
function prefetchAll() {
  TRACKS.forEach(k => {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', URLS[k]); xhr.responseType = 'arraybuffer';
    xhr.onload = () => { if (xhr.status < 400) { rawBufs[k] = xhr.response; if (TRACKS.every(t => rawBufs[t])) loadState = 'ready'; } };
    xhr.onerror = () => {};
    xhr.send();
  });
}
prefetchAll();

function setupCtx(ctx) {
  actx = ctx;
  for (const k of TRACKS) {
    gains[k] = actx.createGain(); ans[k] = actx.createAnalyser(); ans[k].fftSize = 1024; ans[k].smoothingTimeConstant = 0;
    gains[k].connect(ans[k]); ans[k].connect(actx.destination);
    td[k] = new Float32Array(ans[k].fftSize); fd[k] = new Uint8Array(ans[k].frequencyBinCount);
  }
  gains.sines.gain.value = S.volSines; gains.drums.gain.value = S.volDrums; gains.kick.gain.value = S.volKick;
}

async function decodeAndPlay(ctx) {
  if (playing) return;
  if (!actx) setupCtx(ctx);
  if (loadState === 'ready') {
    await _startPlay();
  } else {
    // bytes not ready yet — wait for them
    const check = setInterval(async () => { if (loadState === 'ready') { clearInterval(check); await _startPlay(); } }, 100);
  }
}

async function _startPlay() {
  if (playing || !actx) return;
  try {
    for (const k of TRACKS) {
      if (rawBufs[k] && !bufs[k]) bufs[k] = await actx.decodeAudioData(rawBufs[k].slice(0));
    }
    loopDur = Math.max(...TRACKS.map(k => bufs[k] ? bufs[k].duration : 0));
    if (!bufs.sines || !bufs.drums) return;
    if (actx.state === 'suspended') actx.resume();
    const when = actx.currentTime + 0.05;
    srcs = TRACKS.filter(k => bufs[k]).map(k => { const s = actx.createBufferSource(); s.buffer = bufs[k]; s.loop = true; s.loopEnd = loopDur; s.connect(gains[k]); s.start(when); return s; });
    t0 = when; playing = true; resetCycle(); cells = []; gridsArr = [];
  } catch (e) { console.error('[cadzone] decode error', e); loadState = 'error'; }
}

function stop() { srcs.forEach(s => { try { s.stop(); } catch (e) {} }); srcs = []; playing = false; }
function setVols() { if (gains.sines) { gains.sines.gain.value = S.volSines; gains.drums.gain.value = S.volDrums; gains.kick.gain.value = S.volKick; } }

// Listen for audio context from preview-layer.js
root.addEventListener('cad-start-audio', e => { decodeAndPlay(e.detail); });

// ── analysis ─────────────────────────────────────────────────────────────────
const A = { env: 0, sPeak: 0.05, dLvl: 0, dPeak: 0.05, dAvg: 0, hat: 0, hPeak: 1, hit: 0, lastHit: 0, kEnv: 0, kPeak: 0.05, kAvg: 0, kick: 0, lastKick: 0 };
function analyse(dt, now) {
  if (!playing) {
    const beat = 60 / 105, t = now / 1000;
    A.env  = 0.62 + 0.08 * Math.sin(t * 0.25);
    A.hat  = 0;
    A.hit = 0; A.kick = 0;
    const s16 = Math.floor(t / (beat / 4));
    if (s16 !== A._s16) { A._s16 = s16; if (Math.random() < 0.45) { A.hit = 0.6 + Math.random() * 0.22; A.lastHit = now; } }
    const b = Math.floor(t / beat);
    if (b !== A._b) { A._b = b; if (Math.random() < 0.7) { A.kick = 0.9; A.kEnv = 1; A.lastKick = now; } }
    A.kEnv *= Math.exp(-dt / 0.12); A.dLvl = A.hit;
    return;
  }
  const rms = k => { ans[k].getFloatTimeDomainData(td[k]); let s = 0; for (const v of td[k]) s += v * v; return Math.sqrt(s / td[k].length); };
  const s = rms('sines'); A.sPeak = Math.max(s, A.sPeak * Math.exp(-dt / 6));
  const sn = s / (A.sPeak + 1e-6); A.env += (sn - A.env) * (1 - Math.exp(-dt / (sn > A.env ? 0.03 : 0.25)));
  const d = rms('drums'); A.dPeak = Math.max(d, A.dPeak * Math.exp(-dt / 6));
  const dn = d / (A.dPeak + 1e-6);
  A.hit = 0;
  if (dn > S.hitThr && dn > A.dAvg * 1.35 && now - A.lastHit > S.minGap) { A.hit = dn; A.lastHit = now; }
  A.dAvg += (dn - A.dAvg) * (1 - Math.exp(-dt / 0.18)); A.dLvl = dn;
  ans.drums.getByteFrequencyData(fd.drums);
  const hz = actx.sampleRate / ans.drums.fftSize, i0 = Math.floor(5000 / hz); let h = 0;
  for (let i = i0; i < fd.drums.length; i++) h += fd.drums[i]; h /= (fd.drums.length - i0) * 255;
  A.hPeak = Math.max(h, A.hPeak * Math.exp(-dt / 4), 0.02); A.hat += (h / A.hPeak - A.hat) * (1 - Math.exp(-dt / 0.04));
  A.kick = 0;
  if (bufs.kick) {
    const k = rms('kick'); A.kPeak = Math.max(k, A.kPeak * Math.exp(-dt / 8), 0.02);
    const kn = k / A.kPeak;
    if (kn > 0.5 && kn > A.kAvg * 1.5 && k > 0.01 && now - A.lastKick > 150) { A.kick = kn; A.lastKick = now; }
    A.kAvg += (kn - A.kAvg) * (1 - Math.exp(-dt / 0.15));
    A.kEnv += (kn - A.kEnv) * (1 - Math.exp(-dt / (kn > A.kEnv ? 0.01 : 0.12)));
  }
}

// ── objects ──────────────────────────────────────────────────────────────────
let items = [], stage = 1, layoutSeed = 1;
function mk(x, y, w, h, o = {}) {
  return { x, y, tx: x, ty: y, w, h, d: 0, td: 0, born: 0, bornT: 0.35, ph: rnd() * 1000, fq: 0.05 + rnd() * 0.12, kx: 0, ky: 0, alive: 1, ...o };
}
let patA = 1, playT = 0;

// ── halftone pattern ─────────────────────────────────────────────────────────
function vnoise(seed) {
  const R = (i, j) => { const x = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453; return x - Math.floor(x); };
  return (x, y) => { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = R(i, j), b = R(i + 1, j), c = R(i, j + 1), dv = R(i + 1, j + 1); return a + (b - a) * sx + (c - a) * sy + (a - b - c + dv) * sx * sy; };
}
function buildPat() {
  const sp = Math.max(7, Math.min(W, H) / 85), nx = Math.ceil(W / sp) + 1, ny = Math.ceil(H / sp) + 1;
  const n1 = vnoise(Math.random() * 100), n2 = vnoise(Math.random() * 100), n3 = vnoise(Math.random() * 100);
  const bx = 0.62 + (Math.random() - 0.5) * 0.1, by = 0.5 + (Math.random() - 0.5) * 0.1;
  const rx = bx + 0.08, ry = by - 0.08;
  const v = new Float32Array(nx * ny), red = new Uint8Array(nx * ny), jit = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const u = i * sp / W, ww = j * sp / H, k = j * nx + i;
    const dv = Math.hypot((u - bx) * 1.6, (ww - by) * 1.1);
    let f = Math.exp(-dv * dv * 9) * (0.55 + 0.9 * n1(i * 0.12, j * 0.12)) + 0.18 * n2(i * 0.05, j * 0.05) - 0.12;
    if (f > 0.45 && n3(i * 0.35, j * 0.35) < 0.28) f *= 0.35;
    v[k] = Math.max(0, f); jit[k] = 0.7 + Math.random() * 0.6;
    red[k] = Math.hypot((u - rx) * 1.6, (ww - ry) * 1.2) < 0.09 + 0.05 * n2(i * 0.2, j * 0.2) && Math.random() < 0.55 ? 1 : 0;
  }
  pat = { key: W + 'x' + H, sp, nx, ny, v, red, jit };
}
function drawPat(alpha) {
  if (!pat || pat.key !== W + 'x' + H) buildPat();
  const t = performance.now() / 1000;
  const pulse = Math.max(0, Math.min(1, 0.5 + 0.32 * Math.sin(t * 0.7) + 0.22 * Math.sin(t * 1.73 + 1.3)));
  const { sp, nx, ny, v, red, jit } = pat, thr = 0.55 - pulse * 0.4;
  g.save(); g.globalAlpha = alpha;
  g.fillStyle = `rgba(110,110,110,${0.25 + 0.35 * pulse})`;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) g.fillRect(i * sp - 0.6, j * sp - 0.6, 1.2, 1.2);
  g.globalAlpha = alpha * (0.15 + 0.85 * pulse);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, e = (v[k] - thr) / 0.75; if (e <= 0) continue;
    const r = sp * 0.6 * Math.min(1, Math.pow(e, 0.85) * jit[k]); if (r < 0.7) continue;
    g.fillStyle = red[k] && e > 0.3 ? '#d01e1a' : e < 0.18 ? '#7a7a7a' : '#000000';
    g.beginPath(); g.arc(i * sp, j * sp, r, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = alpha;
  g.strokeStyle = `rgba(70,70,70,${0.25 + 0.5 * pulse})`; g.lineWidth = 0.6; g.beginPath();
  for (const lv of [0.1, 0.32]) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = v[j * nx + i] > lv, b = v[j * nx + i + 1] > lv, c = v[(j + 1) * nx + i] > lv, x = (i + 0.5) * sp, y = (j + 0.5) * sp;
    if (a !== b) { g.moveTo(x, y - sp); g.lineTo(x, y); }
    if (a !== c) { g.moveTo(x - sp, y); g.lineTo(x, y); }
  }
  g.stroke(); g.restore();
}

function resetCycle() { items = [mk(0.5, 0.5, 1, 1, { born: 1 })]; stage = 1; stageT = 0; cloud = []; cloudFade = 1; }

// ── 3D point cloud ───────────────────────────────────────────────────────────
let cloud = [], cloudA = 0, cloudFade = 1, stageT = 0;
function buildCloud() {
  const n = 600, bands = ['env', 'hit', 'hat', 'kick'];
  cloud = []; cloudAge = 0;
  for (let i = 0; i < n; i++) {
    const h = [Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1];
    const dl = Math.hypot(...h.map(() => Math.random() - 0.5)) || 1, dir = [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5].map(v => v / dl);
    cloud.push({
      home: h, p: h.slice(), v: [0, 0, 0],
      s: 2 + Math.pow(Math.random(), 2.2) * 12,
      born: -Math.random() * 1.2,
      band: bands[Math.floor(Math.random() * bands.length)],
      gain: 0.4 + Math.random() * 2.6, chance: 0.25 + Math.random() * 0.75, tau: 0.06 + Math.random() * 0.5, j: 0,
      spd: 0.2 + Math.pow(Math.random(), 1.5) * 2.2,
      dir, dirMix: Math.random(),
      sx: 0, sy: 0, svx: 0, svy: 0,
      fall: 0, fy: 0, fv: 0, a: 1, lx: -1e4, ly: -1e4, rank: i / n * 2,
    });
  }
  cloudFade = 1;
}
let cloudAge = 0, cloudSm = 1, cloudAmt = 0;
function updateCloud(dt) {
  const barLen = loopDur / BARS;
  const st = Math.max(1, Math.min(6, stage)), tA = S['cA' + st], gk = 1 - Math.exp(-dt / (barLen * 0.35));
  cloudSm += (S['cS' + st] - cloudSm) * gk; cloudAmt += (tA - cloudAmt) * gk;
  if (!cloud.length && tA > 0.002) buildCloud();
  if (cloud.length && tA <= 0.002 && cloudAmt < 0.003) { cloud = []; return; }
  if (!cloud.length) return;
  cloudA += dt * 0.18; cloudAge += dt;
  const chaos = cloudAge > barLen;
  if (chaos && (A.kick || (A.hit && Math.random() < 0.3))) {
    const n = 1 + Math.floor(Math.random() * 4);
    for (let k = 0; k < n; k++) { const c = cloud[Math.floor(Math.random() * cloud.length)]; if (c && !c.fall && c.born >= 1) { c.fall = 1; c.fv = Math.random() * 60; } }
  }
  const pushers = [];
  if (stage === 3) for (const it of items) {
    const x = it.cx * W, y = it.cy * H;
    if (it._px !== undefined) { const vx = (x - it._px) / Math.max(dt, 1e-3), vy = (y - it._py) / Math.max(dt, 1e-3); if (Math.abs(vx) + Math.abs(vy) > 20) pushers.push({ x, y, vx, vy, r: Math.max(it.w, it.h) * S.baseSize * Math.min(W, H) / 1000 * 1.6 + 40 }); }
    it._px = x; it._py = y;
  } else for (const it of items) it._px = undefined;
  for (let i = cloud.length - 1; i >= 0; i--) {
    const c = cloud[i];
    c.born = Math.min(1, c.born + dt / (barLen * 0.75));
    let trig = 0;
    if (c.band === 'hit' && A.hit) trig = A.hit; else if (c.band === 'kick' && A.kick) trig = A.kick;
    else if (c.band === 'hat' && A.hat > 0.7 && Math.random() < 0.15) trig = A.hat;
    if (stage >= 2 || chaos) {
      if (trig && Math.random() < c.chance) c.j = Math.max(c.j, c.gain * trig * S.sizeAmt / 1.8);
      if (c.band === 'env') c.j = Math.max(c.j, c.gain * 0.6 * A.env * S.sizeAmt / 1.8);
    }
    c.j *= Math.exp(-dt / c.tau);
    if (chaos) {
      const e = trig ? trig : (c.band === 'env' ? A.env * dt * 3 : 0);
      if (e && (trig ? Math.random() < c.chance : true)) for (let k = 0; k < 3; k++) c.v[k] += (c.dir[k] * c.dirMix + (Math.random() - 0.5) * (1 - c.dirMix) * 2) * c.spd * e * 1.4;
      for (let k = 0; k < 3; k++) { c.v[k] += (c.home[k] - c.p[k]) * 1.2 * dt; c.v[k] *= Math.exp(-dt / 0.9); c.p[k] += c.v[k] * dt; }
    }
    for (const q of pushers) { const dx = c.lx - q.x, dy = c.ly - q.y, d2 = dx * dx + dy * dy; if (d2 < q.r * q.r) { const w = 1 - Math.sqrt(d2) / q.r; c.svx += q.vx * w * 0.08; c.svy += q.vy * w * 0.08; } }
    c.svx += -c.sx * 2 * dt; c.svy += -c.sy * 2 * dt; c.svx *= Math.exp(-dt / 0.6); c.svy *= Math.exp(-dt / 0.6);
    c.sx += c.svx * dt; c.sy += c.svy * dt;
    if (c.fall) { c.fv += H * 1.8 * dt; c.fy += c.fv * dt; c.a -= dt / 1.4; if (c.a <= 0 || c.ly > H + 40) cloud.splice(i, 1); }
  }
}
function drawCloud() {
  if (!cloud.length) return;
  const cx0 = W / 2, cy0 = H / 2, R = Math.min(W, H) * 0.28, f = Math.max(W, H) * 1.3;
  const ca = Math.cos(cloudA), sa = Math.sin(cloudA), tl = 0.35, ct = Math.cos(tl), st2 = Math.sin(tl);
  const pts = cloud.map(c => {
    const x = c.p[0] * R, y = c.p[1] * R, z = c.p[2] * R;
    const xr = x * ca + z * sa, zr0 = -x * sa + z * ca, yr = y * ct - zr0 * st2, zr = y * st2 + zr0 * ct;
    const k = f / (f + Math.max(-f * 0.8, zr)); return { x: cx0 + xr * k + c.sx, y: cy0 + yr * k + c.sy + c.fy, z: zr, k, c };
  }).sort((a, b) => b.z - a.z);
  g.fillStyle = '#ffffff'; g.strokeStyle = S.lineCol; g.lineWidth = S.lineW;
  for (const q of pts) {
    q.c.lx = q.x; q.c.ly = q.y;
    const b = Math.max(0, q.c.born); if (b <= 0) continue;
    const sz = q.c.s * q.k * b * cloudFade * cloudSm * (1 + q.c.j);
    if (sz < 0.4) continue;
    const am = Math.min(1, (cloudAmt - q.c.rank) * 12); if (am <= 0) continue;
    g.globalAlpha = Math.max(0, Math.min(1, q.c.a)) * am;
    g.beginPath(); g.rect(q.x - sz / 2, q.y - sz / 2, sz, sz); g.fill(); g.stroke();
  }
  g.globalAlpha = 1;
}

// ── 2D point cloud ───────────────────────────────────────────────────────────
let pcBuilt = 0, pc = [], pcFade = 1, pcSize = 1, pcAmt = 1;
function buildPC() {
  pcKey = W + 'x' + H; pc = [];
  if (!pcBuilt) { pcBuilt = 1; const st = Math.max(1, Math.min(6, stage)); pcSize = S['pcS' + st]; pcAmt = S['pcA' + st]; }
  const ah = H * 0.78, aw = Math.min(W * 0.73, ah * 0.7), u = aw / 74;
  const pick = r => r < 0.10 ? 0.3 + Math.random() * 0.25 : r < 0.27 ? 0.6 + Math.random() * 0.2 : r < 0.71 ? 1 : r < 0.81 ? 1.5 + Math.random() * 0.5 : r < 0.93 ? 2 + Math.random() : 4;
  const greys = sz => { const r = Math.random();
    if (sz >= 3) return r < 0.55 ? '#000000' : '#606060';
    if (sz < 0.85) return r < 0.45 ? '#000000' : r < 0.85 ? '#232323' : '#606060';
    return r < 0.22 ? '#000000' : r < 0.46 ? '#232323' : r < 0.80 ? '#606060' : '#bdbdbd'; };
  for (let i = 0; i < 840; i++) {
    const sz = pick(Math.random()), snap = sz >= 1 ? u : 1;
    const x = Math.round((W / 2 + (Math.random() - 0.5) * aw) / snap) * snap, y = Math.round((H / 2 + (Math.random() - 0.5) * ah) / snap) * snap;
    const a = Math.random() * Math.PI * 2, sp = (1.5 + Math.random() * 7) * u / 7.3;
    pc.push({ x, y, s: sz * u, col: greys(sz), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      band: ['env', 'hit', 'hat', 'kick'][Math.floor(Math.random() * 4)], gain: 0.15 + Math.pow(Math.random(), 2.5) * 6,
      chance: 0.3 + Math.random() * 0.7, tau: 0.08 + Math.random() * 0.6, j: 0, rank: i / 840 * 2 });
  }
  for (let i = 0; i < pc.length; i++) if (i % 12 === 7) { pc[i].col = '#d9160b'; pc[i].s = Math.max(pc[i].s, u); }
  pc.box = { x0: W / 2 - aw / 2, x1: W / 2 + aw / 2, y0: H / 2 - ah / 2, y1: H / 2 + ah / 2 };
}
function updatePC(dt) {
  if (pcKey !== W + 'x' + H) buildPC();
  const barLen = loopDur / BARS;
  const st = Math.max(1, Math.min(6, stage)), k = 1 - Math.exp(-dt / (barLen * 0.35));
  pcSize += (S['pcS' + st] - pcSize) * k; pcAmt += (S['pcA' + st] - pcAmt) * k;
  pcFade = pcAmt > 0.002 ? 1 : 0;
  if (pcFade <= 0) return;
  const b = pc.box;
  for (const q of pc) {
    q.x += q.vx * dt; q.y += q.vy * dt;
    if (q.x < b.x0) q.x += b.x1 - b.x0; else if (q.x > b.x1) q.x -= b.x1 - b.x0;
    if (q.y < b.y0) q.y += b.y1 - b.y0; else if (q.y > b.y1) q.y -= b.y1 - b.y0;
    if (stage >= 3) {
      let trig = 0;
      if (q.band === 'hit' && A.hit) trig = A.hit; else if (q.band === 'kick' && A.kick) trig = A.kick;
      else if (q.band === 'hat' && A.hat > 0.7 && Math.random() < 0.15) trig = A.hat;
      if (!playing) {
        if (trig && Math.random() < q.chance * 0.25) q.j = Math.max(q.j, q.gain * trig * S.sizeAmt / 1.8 * 0.5);
        if (q.band === 'env') q.j = Math.max(q.j, q.gain * 0.5 * A.env * S.sizeAmt / 1.8 * 0.5);
      } else {
        if (trig && Math.random() < q.chance) q.j = Math.max(q.j, q.gain * trig * S.sizeAmt / 1.8);
        if (q.band === 'env') q.j = Math.max(q.j, q.gain * 0.5 * A.env * S.sizeAmt / 1.8);
      }
    }
    q.j *= Math.exp(-dt / (playing ? q.tau : q.tau * 3));
  }
}
function drawPC() {
  if (pcFade <= 0 || !pc.length) return;
  for (const q of pc) {
    const a = Math.min(1, (pcAmt - q.rank) * 12); if (a <= 0) continue;
    const sz = q.s * pcSize * (1 + q.j); g.globalAlpha = a; g.fillStyle = q.col; g.fillRect(q.x - sz / 2, q.y - sz / 2, sz, sz);
  }
  g.globalAlpha = 1;
}

// ── background crossfade ─────────────────────────────────────────────────────
let curBg = '#F6F6F6';
function updateBg(dt) {
  const want = S['bg' + Math.max(1, Math.min(6, stage))] || S.bg;
  if (curBg.toLowerCase() === want.toLowerCase()) return;
  const a = hexRgb(curBg), b = hexRgb(want), k = 1 - Math.exp(-dt / 0.25);
  const m = a.map((v, i) => Math.round(v + (b[i] - v) * k + (b[i] > v ? 0.5 : b[i] < v ? -0.5 : 0)));
  curBg = '#' + m.map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
  if (Math.abs(m[0] - b[0]) + Math.abs(m[1] - b[1]) + Math.abs(m[2] - b[2]) < 4) curBg = want;
}

function spawnSquare() {
  if (items.length >= S.maxSquares) return;
  const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * S.spread;
  const s = rr(0.45, 1.2);
  items.push(mk(0.5 + Math.cos(a) * r * H / W, 0.5 + Math.sin(a) * r, s, s));
}

function buildBoxes(seed) {
  rnd = mulberry32(seed); layoutSeed = seed;
  const n = Math.round(S.boxCount), keep = items.slice(0, n);
  const out = [];
  for (let i = 0; i < n; i++) {
    const big = rnd() < 0.3;
    const w = rr(0.6, big ? 4.2 : 2.4) * (0.6 + 0.4 * S.sizeVar), h = w * rr(0.55, 1.5);
    let x, y; do { x = rr(0.04, 0.96); y = rr(0.04, 0.96); } while (Math.hypot((x - S.vpX) * W / H, y - S.vpY) < 0.08);
    const dd = clamp(S.depth * (1 - S.depthVar / 2 + rnd() * S.depthVar), 0.05, 0.95);
    const o = keep[i];
    if (o) { o.tx = x; o.ty = y; o.tw = w; o.th = h; o.td = dd; out.push(o); }
    else out.push(mk(x, y, w, h, { tw: w, th: h, td: dd, born: 0 }));
  }
  items = out;
}

// ── stage 5–6: cube of cubes → block tower ───────────────────────────────────
let deform = null, deformDone = false;
function deformAmt() { if (!deform) return 0; const t = deform.t, T1 = 0.22, T2 = 0.55;
  if (t < T1) { const e = t / T1; return 1 - (1 - e) * (1 - e); } if (t < T2) return 1;
  const u = t - T2; return Math.exp(-u * 2.6) * Math.cos(u * 8.5); }
let errMul = 1, errMulT = 1, errTilt = 0, errTiltT = 0, cells = [], gridsArr = [], orbA = 0, orbV = 0, dragOrb = 0, turn = null, turnCool = 0, st6 = 0, cubeR = 100;
const PAL = [['#D7262B', 3], ['#F2C230', 3], ['#2B4C9B', 3], ['#111111', 2], ['#9A9A9A', 1.5], ['#FFFFFF', 2]];
function pickCol() { const tot = PAL.reduce((a, q) => a + q[1], 0); let r = rnd() * tot; for (const [c, w] of PAL) { r -= w; if (r <= 0) return c; } return '#FFFFFF'; }

function formCube() {
  cubeR = S.cubeSize * Math.min(W, H);
  const c3 = 2 * cubeR / 3, leaves = [];
  const MAXLEAF = 700;
  const sub = (mn, mx, d) => {
    const size = [0, 1, 2].map(o => mx[o] - mn[o]);
    if (leaves.length < MAXLEAF && d < 8 && rnd() < S.splitAmt * (0.98 - d * 0.1)) {
      const ax = size.indexOf(Math.max(...size)) === 0 && rnd() < 0.5 ? 0 : Math.floor(rnd() * 3);
      const cut = mn[ax] + size[ax] * (0.25 + rnd() * 0.5);
      const a1 = mx.slice(), b0 = mn.slice(); a1[ax] = cut; b0[ax] = cut;
      sub(mn, a1, d + 1); sub(b0, mx, d + 1);
    } else leaves.push([(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2, size[0] / 2, size[1] / 2, size[2] / 2]);
  };
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
    const c = [i * c3, j * c3, k * c3]; sub(c.map(v => v - c3 / 2), c.map(v => v + c3 / 2), 0);
  }
  const unit = Math.min(W, H) / 1000, src = [];
  for (const it of items) { const sc = S.baseSize * unit, w = it.w * sc, h = it.h * sc; src.push({ x: (it.cx ?? it.tx) * W - W / 2, y: (it.cy ?? it.ty) * H - H / 2, w, h, a: w * h }); }
  if (!src.length) src.push({ x: 0, y: 0, w: W * 0.6, h: H * 0.6, a: 1 });
  const tot = src.reduce((a, b) => a + b.a, 0);
  cells = leaves.map(([x, y, z, hx, hy, hz]) => {
    let r = rnd() * tot, b = src[0]; for (const q of src) { r -= q.a; if (r <= 0) { b = q; break; } }
    const s0 = 2 + rnd() * 6;
    return { c: [x, y, z], h: [hx, hy, hz], from: [b.x + (rnd() - 0.5) * b.w, b.y + (rnd() - 0.5) * b.h, 0], fh: s0, t: -rnd() * 0.6, col: '#FFFFFF', colT: 0, tgt: null };
  });
  items = []; gridsArr = []; turn = null; st6 = 0;
}

function buildTower() {
  const n = Math.min(cells.length, Math.round(S.towerBlocks)), B = [];
  const dim = () => { const r = rnd(); return r < 0.5 ? 1 : r < 0.85 ? 2 : r < 0.97 ? 3 : 4; };
  B.push({ p: [0, 0, 0], d: [dim(), dim(), dim()] });
  for (let i = 1; i < n; i++) {
    const a = B[Math.floor(rnd() * B.length)], ax = rnd() < 0.45 ? 1 : rnd() < 0.5 ? 0 : 2, sg = rnd() < 0.5 ? -1 : 1, d = [dim(), dim(), dim()];
    const p = a.p.slice();
    p[ax] = sg > 0 ? a.p[ax] + a.d[ax] : a.p[ax] - d[ax];
    for (const o of [0, 1, 2]) if (o !== ax) p[o] = a.p[o] + Math.floor(rnd() * (a.d[o] + d[o] - 1)) - (d[o] - 1);
    B.push({ p, d });
  }
  let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (const b of B) for (const o of [0, 1, 2]) { mn[o] = Math.min(mn[o], b.p[o]); mx[o] = Math.max(mx[o], b.p[o] + b.d[o]); }
  const ext = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]), u = 2 * S.towerSize * Math.min(W, H) / ext;
  const ctr = [0, 1, 2].map(o => (mn[o] + mx[o]) / 2);
  const order = cells.map((c, i) => i).sort((a, b) => Math.hypot(...cells[a].c) - Math.hypot(...cells[b].c));
  order.forEach((ci, k) => {
    const b = B[k % n], c = cells[ci], extra = k >= n;
    c.tgt = { c: [0, 1, 2].map(o => (b.p[o] + b.d[o] / 2 - ctr[o]) * u), h: extra ? [0, 0, 0] : b.d.map(v => v * u / 2) };
    c.start = { c: c.c.slice(), h: c.h.slice() }; c.k = k / cells.length; c.f = 0; c.col = rnd() < S.colourAmt ? pickCol() : '#FFFFFF';
  });
  gridsArr = [];
  for (let i = 0; i < S.grids; i++) {
    const b = B[Math.floor(rnd() * B.length)], ax = Math.floor(rnd() * 3), o1 = (ax + 1) % 3, o2 = (ax + 2) % 3;
    const n1 = 2 + Math.floor(rnd() * 2), n2 = 3 + Math.floor(rnd() * 3), sg = rnd() < 0.5 ? -1 : 1;
    const base = [0, 1, 2].map(o => (b.p[o] - ctr[o]) * u); base[o2] += sg > 0 ? b.d[o2] * u : -n2 * u;
    gridsArr.push({ base, o1, o2, n1, n2, u, k: 0.3 + rnd() * 0.5 });
  }
  st6 = 0;
}

function rotA(v, a, t) { const c = Math.cos(t), s2 = Math.sin(t), [x, y, z] = v;
  return a === 0 ? [x, y * c - z * s2, y * s2 + z * c] : a === 1 ? [x * c + z * s2, y, -x * s2 + z * c] : [x * c - y * s2, x * s2 + y * c, z]; }

function setStageForce(n) { const o = stage; stage = 0; setStage(n); if (stage === 0) stage = o; }
function setStage(n) {
  if (n === stage) return;
  if (n === 1) { resetCycle(); cells = []; gridsArr = []; }
  if (n === 4) { cells = []; gridsArr = []; if (!items.length) resetCycle(); buildBoxes((Math.random() * 1e9) | 0); }
  if (n === 5) { if (!items.length && !cells.length) buildBoxes((Math.random() * 1e9) | 0); if (!cells.length || stage < 5 || stage === 6) formCube(); }
  if (n === 6) { if (!cells.length) { if (!items.length) buildBoxes((Math.random() * 1e9) | 0); formCube(); cells.forEach(c => c.t = 1); } buildTower(); }
  if (n < 4 && cells.length) { cells = []; gridsArr = []; if (!items.length) resetCycle(); }
  if (n < 4) for (const it of items) { it.td = 0; if (it.tw) { it.tw = it.th = Math.min(it.tw, 1.2); } }
  stage = n; stageT = 0;
}

// ── update ───────────────────────────────────────────────────────────────────
let lastNow = performance.now(), cycLen = 32;
function update(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000); lastNow = now;
  analyse(dt, now);
  const barLen = loopDur / BARS, cyc = Math.max(1, [1, 2, 3, 4, 5, 6].reduce((a, i) => a + S['len' + i], 0));
  const bar = playing ? (((actx.currentTime - t0) / barLen) % cyc + cyc) % cyc : 0;
  cycLen = cyc;
  if (S.autoStages && playing) {
    let e = 0, n = 6;
    for (let i = 1; i <= 5; i++) { e += S['len' + i]; if (bar < e) { n = i; break; } }
    setStage(n);
  } else if (!S.autoStages) setStage(S.stage);
  if (A.hit) {
    if (stage >= 2 && stage < 4) { spawnSquare(); if (A.hit > 0.8) spawnSquare(); }
    if (playing && stage >= 3) for (const it of items) if (rnd() < (stage === 4 ? 0.35 : 0.7)) {
      it.kx = (rnd() - 0.5) * 2 * S.moveAmt * (stage === 4 ? 0.35 : 1); it.ky = (rnd() - 0.5) * 2 * S.moveAmt * (stage === 4 ? 0.35 : 1);
      it.kt = 0;
    }
    if (playing && stage === 4 && A.hit > S.recutThr) buildBoxes((Math.random() * 1e9) | 0);
  }
  const t = now / 1000, kSnap = 1 - Math.exp(-dt / Math.max(0.005, S.moveSnap));
  for (const it of items) {
    it.born = Math.min(1, it.born + dt / it.bornT);
    it.kx *= Math.exp(-dt / 2.5); it.ky *= Math.exp(-dt / 2.5);
    const dr = stage === 4 ? S.drift * 0.03 : 0;
    const nx = dr * Math.sin(t * it.fq * 6.28 + it.ph), ny = dr * Math.cos(t * it.fq * 5.1 + it.ph * 1.7);
    it.cx = lerp(it.cx === undefined ? it.tx : it.cx, it.tx + it.kx + nx, kSnap);
    it.cy = lerp(it.cy === undefined ? it.ty : it.cy, it.ty + it.ky + ny, kSnap);
    if (it.tw !== undefined) { it.w = lerp(it.w, it.tw, kSnap * 0.5); it.h = lerp(it.h, it.th, kSnap * 0.5); }
    it.d = lerp(it.d, it.td, 1 - Math.exp(-dt / 0.6));
  }
  stageT += dt; playT = playing ? playT + dt : 0;
  updateParts(dt, bar);
  updateRacers(dt);
  updateCloud(dt);
  updatePC(dt);
  updateBg(dt);
  return bar;
}

function updateParts(dt, bar) {
  const formedNow = stage === 5 && cells.length && cells.every(c => c.t >= 1);
  if (formedNow && (A.kick || (A.hit && Math.random() < 0.8))) {
    const r = Math.random();
    if (r < 0.15) errMulT = 0;
    else if (r < 0.85) errMulT = (Math.random() < 0.5 ? -1 : 1) * (0.3 + Math.pow(Math.random(), 1.6) * 12);
    if (Math.random() < 0.35) orbA += (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 2.2);
    if (Math.random() < 0.7) errTiltT = (Math.random() - 0.5) * 2.4;
  }
  if (!formedNow) { errMulT = 1; errTiltT = 0; }
  errMul += (errMulT - errMul) * (1 - Math.exp(-dt / (formedNow ? 0.04 : 0.3))); errTilt += (errTiltT - errTilt) * (1 - Math.exp(-dt / (formedNow ? 0.06 : 0.3)));
  const want = stage >= 5 ? S.orbitSpeed * Math.PI / 180 * errMul : 0;
  orbV += (want - orbV) * (1 - Math.exp(-dt / (formedNow ? 0.03 : Math.max(0.1, S.orbitIn * loopDur / BARS / 3))));
  orbA += orbV * dt;
  if (stage < 5) { orbA *= Math.exp(-dt / 0.3); dragOrb *= Math.exp(-dt / 0.3); }
  if (!cells.length) return;
  const barLen = loopDur / BARS;
  if (stage !== 5) { deform = null; deformDone = false; }
  if (stage === 5) {
    for (const c of cells) c.t = Math.min(1, c.t + dt / Math.max(0.05, S.formIn * barLen));
    if (!deform && !deformDone && !turn && A.kick && stageT > S.len5 * barLen * 0.4 && cells.every(c => c.t >= 1)) {
      deform = { t: 0 }; deformDone = true;
      for (const c of cells) {
        const L = Math.hypot(...c.c) || 1, m = cubeR * (0.5 + Math.random() * 1.1);
        c.dv = c.c.map(v => v / L * m + (Math.random() - 0.5) * cubeR * 0.5); c.ws = 0.4 + Math.random() * 1.2;
      }
    }
    if (deform) { deform.t += dt; if (deform.t > 2.6) deform = null; }
    turnCool -= dt;
    const formed = cells.every(c => c.t >= 1);
    if (!turn && !deform && formed && A.kick && turnCool <= 0) {
      turn = { ax: Math.floor(Math.random() * 3), layer: Math.floor(Math.random() * 3) - 1, dir: Math.random() < 0.5 ? -1 : 1, t: 0 };
      turnCool = S.turnEvery * barLen / 4;
    }
    if (turn) {
      turn.t = Math.min(1, turn.t + dt / Math.max(0.05, S.turnTime));
      if (turn.t >= 1) {
        const c3 = 2 * cubeR / 3;
        for (const c of cells) if (Math.abs(c.c[turn.ax] - turn.layer * c3) < c3 / 2 - 0.01) {
          c.c = rotA(c.c, turn.ax, turn.dir * Math.PI / 2).map(v => Math.round(v * 1000) / 1000);
          const o = [0, 1, 2].filter(i => i !== turn.ax); const hh = c.h.slice(); c.h[o[0]] = hh[o[1]]; c.h[o[1]] = hh[o[0]];
        }
        turn = null;
      }
    }
  }
  if (stage === 6) {
    st6 += dt;
    const dur = Math.max(barLen, S.len6 * barLen * 0.7);
    if (A.kick) st6 += dur * 0.05;
    const prog = st6 / dur;
    for (const c of cells) if (c.tgt && prog >= c.k) {
      c.f = Math.min(1, c.f + dt / Math.max(0.05, S.flyTime * barLen / 2));
      const e = c.f * c.f * (3 - 2 * c.f);
      for (const o of [0, 1, 2]) { c.c[o] = lerp(c.start.c[o], c.tgt.c[o], e); c.h[o] = lerp(c.start.h[o], c.tgt.h[o], e); }
      if (c.f >= 1) c.colT = Math.min(1, c.colT + dt / 0.6);
    }
  }
  const endPull = S.autoStages && playing && bar > cycLen - 1 ? bar - (cycLen - 1) : 0;
  if (endPull > 0) for (const c of cells) for (const o of [0, 1, 2]) { c.c[o] *= Math.exp(-dt * endPull * 6); c.h[o] *= Math.exp(-dt * endPull * 6); }
}

// ── racers ───────────────────────────────────────────────────────────────────
let racers = [], reveals = [], shLast = -1;
let gridSync = () => null;
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
function gridStep() { return Math.min(W, H) / S.racerGrid; }
function makeRacers() {
  const gs = gridStep(), nx = Math.floor(W / gs), ny = Math.floor(H / gs);
  racers = [];
  for (let i = 0; i < S.racers; i++) {
    const x = Math.floor(Math.random() * nx), y = Math.floor(Math.random() * ny);
    racers.push({ x, y, d: Math.floor(Math.random() * 4), sp: 2 + Math.random() * 8, pts: [[x * gs, y * gs]], len: 0, gs });
  }
}
function updateRacers(dt) {
  if (S.gridSH && playing) {
    const barNo = Math.floor((actx.currentTime - t0) / (loopDur / BARS) / Math.max(0.25, S.gridSHEvery));
    if (barNo !== shLast) { shLast = barNo; S.racerGrid = 8 + Math.floor(Math.random() * 53); const sync = gridSync(); sync && sync(); }
  }
  if (racers.length !== Math.round(S.racers)) makeRacers();
  else if (racers[0] && Math.abs(racers[0].gs - gridStep()) > 0.5) {
    const ng = gridStep();
    for (const r of racers) { const px = r.x * r.gs, py = r.y * r.gs; r.x = Math.round(px / ng); r.y = Math.round(py / ng); r.gs = ng; r.pts.push([px, py], [r.x * ng, r.y * ng]); r.run = 0; }
  }
  const gs = gridStep(), nx = Math.floor(W / gs), ny = Math.floor(H / gs), maxLen = S.racerTrail * Math.max(W, H);
  for (const r of racers) {
    let move = r.sp * S.racerSpeed * (1 + 0.6 * A.env) * dt;
    while (move > 0) {
      const fx = r.x - Math.floor(r.x), fy = r.y - Math.floor(r.y), [dx, dy] = DIRS[r.d];
      const toNode = dx ? (dx > 0 ? 1 - fx || 1 : fx || 1) : (dy > 0 ? 1 - fy || 1 : fy || 1);
      const step = Math.min(move, toNode); r.x += dx * step; r.y += dy * step; move -= step; r.len += step * gs;
      if (step === toNode) {
        r.x = Math.round(r.x); r.y = Math.round(r.y);
        const out = d => { const [a, b] = DIRS[d]; return r.x + a < 1 || r.x + a > nx - 1 || r.y + b < 1 || r.y + b > ny - 1; };
        let nd = r.d;
        r.run = (r.run ?? 0) - 1;
        if (r.run <= 0) {
          const mean = 1 + (1 - S.racerTurn) * 9;
          let side;
          if (r.hair) {
            side = r.last; r.hair = false;
            r.run = Math.max(3, Math.round(r.prevRun * (0.6 + Math.random() * 0.8)));
          } else if (r.prevRun >= 4 && Math.random() < S.racerHairpin) {
            side = r.last ? -r.last : (Math.random() < 0.5 ? 1 : -1); r.hair = true;
            r.run = 1 + (Math.random() < 0.3 ? 1 : 0);
          } else {
            side = r.last ? -r.last : (Math.random() < 0.5 ? 1 : -1);
            if (r.last && r.prevRun > 5 && Math.random() > S.racerStair) side = r.last;
            r.run = Math.max(1, Math.round(-Math.log(1 - Math.random() * 0.999) * mean));
          }
          nd = (r.d + (side > 0 ? 1 : 3)) % 4; r.last = side;
          if (!r.hair) r.prevRun = r.run;
        }
        let guard = 0; while (out(nd) && guard++ < 4) nd = (nd + (Math.random() < 0.5 ? 1 : 3)) % 4;
        if (out(nd)) nd = (r.d + 2) % 4;
        if (nd !== r.d) { r.pts.push([r.x * gs, r.y * gs]); r.d = nd; if (Math.random() < 0.15) r.sp = 2 + Math.random() * 8; }
      }
    }
    let total = 0; const head = [r.x * gs, r.y * gs];
    for (let i = r.pts.length - 1; i >= 0; i--) {
      const a1 = i === r.pts.length - 1 ? head : r.pts[i + 1], b1 = r.pts[i]; total += Math.hypot(a1[0] - b1[0], a1[1] - b1[1]);
      if (total > maxLen && i > 0) { r.pts.splice(0, i); break; }
    }
  }
  if ((A.hit || A.kick) && stage <= S.racersTo) {
    const n = 1 + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0; i < n && reveals.length < S.revealMax; i++) {
      const r = racers[Math.floor(Math.random() * racers.length)], m = Math.min(W, H);
      const w = m * S.revealSize * (0.5 + Math.random()), h = m * S.revealSize * (0.4 + Math.random() * 0.9);
      const cx = r ? r.x * r.gs + (Math.random() - 0.5) * w : Math.random() * W, cy = r ? r.y * r.gs + (Math.random() - 0.5) * h : Math.random() * H;
      reveals.push({ x: cx - w / 2, y: cy - h / 2, w, h, a: S.revealAmt * (0.3 + Math.random() * 0.7), tau: S.revealFade * (0.5 + Math.random()), hold: S.revealHold * (0.6 + Math.random() * 0.8), r, ox: cx - (r ? r.x * r.gs : cx), oy: cy - (r ? r.y * r.gs : cy) });
    }
  }
  for (const v of reveals) {
    if (v.hold > 0) v.hold -= dt; else v.a *= Math.exp(-dt / Math.max(0.05, v.tau));
    if (v.r && S.revealFollow) { const tx = v.r.x * v.r.gs + v.ox * 0.4 - v.w / 2, ty = v.r.y * v.r.gs + v.oy * 0.4 - v.h / 2; const k = 1 - Math.exp(-dt / 0.35); v.x += (tx - v.x) * k; v.y += (ty - v.y) * k; }
  }
  reveals = reveals.filter(v => v.a > 0.01);
}
let trailPulse = 0;
function drawRacers() {
  if (stage > S.racersTo) return;
  const gs = gridStep();
  if (A.hit || A.kick) trailPulse = 1;
  trailPulse *= 0.93;
  g.strokeStyle = S.lineCol; g.lineWidth = Math.max(0.1, S.lineW * 0.7);
  for (const v of reveals) {
    if (S.revealGrid > 0) {
      g.save(); g.beginPath(); g.rect(v.x, v.y, v.w, v.h); g.clip();
      g.globalAlpha = v.a * S.revealGrid; g.beginPath();
      for (let x = Math.ceil(v.x / gs) * gs; x < v.x + v.w; x += gs) { g.moveTo(x, v.y); g.lineTo(x, v.y + v.h); }
      for (let y = Math.ceil(v.y / gs) * gs; y < v.y + v.h; y += gs) { g.moveTo(v.x, y); g.lineTo(v.x + v.w, y); }
      g.stroke(); g.restore();
    }
    if (S.dots > 0) {
      if (!v.dots) { v.dots = []; const n = 2 + Math.floor(Math.random() * 4); for (let k = 0; k < n; k++) v.dots.push([Math.round((v.x + Math.random() * v.w) / gs) * gs, Math.round((v.y + Math.random() * v.h) / gs) * gs]); }
      g.globalAlpha = v.a * S.dots; for (const [x, y] of v.dots) g.strokeRect(x - 1.5, y - 1.5, 3, 3);
    }
    g.globalAlpha = v.a * 0.5; const t = 5; g.beginPath();
    for (const [cx, cy, sx, sy] of [[v.x, v.y, 1, 1], [v.x + v.w, v.y, -1, 1], [v.x, v.y + v.h, 1, -1], [v.x + v.w, v.y + v.h, -1, -1]]) { g.moveTo(cx + sx * t, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + sy * t); }
    g.stroke();
  }
  const maxLen = S.racerTrail * Math.max(W, H), base = S.trailOpacity * (1 - S.trailMusic + S.trailMusic * (0.35 + 0.65 * trailPulse));
  g.lineWidth = S.racerLineW; g.lineCap = 'butt';
  for (const r of racers) {
    const path = r.pts.concat([[r.x * gs, r.y * gs]]);
    let dist = 0;
    for (let i = path.length - 1; i > 0; i--) {
      const [ax, ay] = path[i], [bx, by] = path[i - 1], L = Math.hypot(bx - ax, by - ay); if (L < 0.01) continue;
      const n = Math.max(1, Math.ceil(L / gs));
      for (let k = 0; k < n; k++) {
        const t0v = k / n, t1 = (k + 1) / n, d = dist + L * t0v;
        if (d > maxLen) break;
        g.globalAlpha = base * Math.pow(1 - d / maxLen, 1.3);
        g.beginPath(); g.moveTo(ax + (bx - ax) * t0v, ay + (by - ay) * t0v); g.lineTo(ax + (bx - ax) * t1, ay + (by - ay) * t1); g.stroke();
      }
      dist += L; if (dist > maxLen) break;
    }
  }
  g.globalAlpha = 1; g.lineWidth = S.lineW;
}

// ── draw ─────────────────────────────────────────────────────────────────────
function draw() {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = curBg; g.fillRect(0, 0, W, H);
  g.lineWidth = S.lineW; g.strokeStyle = S.lineCol; g.lineJoin = 'miter';
  const vx = S.vpX * W, vy = S.vpY * H;
  const unit = Math.min(W, H) / 1000;
  const breathe = stage === 4 ? 1 + 0.12 * S.sizeAmt * A.env : 1 + S.sizeAmt * A.env;
  const jit = stage >= 3 ? S.jitter * A.hat : 0;
  { const want = stage <= 3 ? (playing ? 0.6 : 1) : 0, k = 1 - Math.exp(-(1 / 60) / (want === 0 ? 0.6 : 0.35));
    patA += (want - patA) * k; if (patA > 0.004) drawPat(patA); }
  drawPC();
  drawRacers();
  drawCloud();
  g.lineWidth = S.lineW; g.strokeStyle = S.lineCol;
  const list = items.slice().sort((a, b) => (a.w * a.h * (1 - a.d)) - (b.w * b.h * (1 - b.d)));
  for (const it of list) {
    const sc = S.baseSize * unit * breathe * it.born;
    const hw = it.w * sc / 2, hh = it.h * sc / 2;
    const cx = it.cx * W + (jit ? (Math.random() - 0.5) * jit : 0), cy = it.cy * H + (jit ? (Math.random() - 0.5) * jit : 0);
    const F = [[cx - hw, cy - hh], [cx + hw, cy - hh], [cx + hw, cy + hh], [cx - hw, cy + hh]];
    const d = clamp(it.d * (1 + S.depthAmt * (A.env - 0.5)), 0, 0.97);
    if (d > 0.002) {
      const B2 = F.map(([x, y]) => [vx + (x - vx) * (1 - d), vy + (y - vy) * (1 - d)]);
      const quad = (i, j) => { g.beginPath(); g.moveTo(...F[i]); g.lineTo(...F[j]); g.lineTo(...B2[j]); g.lineTo(...B2[i]); g.closePath(); g.fillStyle = curBg; g.fill(); g.stroke(); };
      if (vy < F[0][1]) quad(0, 1);
      if (vy > F[2][1]) quad(3, 2);
      if (vx < F[0][0]) quad(0, 3);
      if (vx > F[1][0]) quad(1, 2);
    }
    g.beginPath(); g.rect(F[0][0], F[0][1], hw * 2, hh * 2); g.fillStyle = d > 0.002 ? curBg : '#ffffff'; g.fill(); g.stroke();
  }
  if (cells.length) drawCells();
}

function drawCells() {
  const cx0 = W / 2, cy0 = H / 2, f = Math.max(W, H) * 1.3;
  const a = orbA + dragOrb, ca = Math.cos(a), sa = Math.sin(a), tl = (S.tilt + errTilt) * (stage >= 5 ? 1 : 0), ct = Math.cos(tl), st2 = Math.sin(tl);
  const toCam = (x, y, z) => { const xr = x * ca + z * sa, zr0 = -x * sa + z * ca; return [xr, y * ct - zr0 * st2, y * st2 + zr0 * ct]; };
  const proj = v => { const k = f / (f + v[2]); return [cx0 + v[0] * k, cy0 + v[1] * k]; };
  const pulse = 1 + S.kickPulse * 0.1 * A.kEnv;
  const c3 = 2 * cubeR / 3;
  const FACES = [[0, 1, 2, 3, [0, 0, -1]], [5, 4, 7, 6, [0, 0, 1]], [4, 0, 3, 7, [-1, 0, 0]], [1, 5, 6, 2, [1, 0, 0]], [4, 5, 1, 0, [0, -1, 0]], [3, 2, 6, 7, [0, 1, 0]]];
  const list = [];
  for (const c of cells) {
    let cc, hh, form = 1;
    if (stage === 5 && c.t < 1) {
      form = Math.max(0, c.t); const e = form * form * (3 - 2 * form);
      cc = [0, 1, 2].map(o => lerp(c.from[o], c.c[o], e)); hh = [lerp(c.fh, c.h[0], e), lerp(c.fh, c.h[1], e), lerp(0, c.h[2], e)];
    } else { cc = c.c; hh = c.h; }
    const dA = deform && c.dv ? deformAmt() : 0;
    if (dA) { cc = cc.map((v, o) => v + c.dv[o] * dA); hh = hh.map(v => v * (1 + 0.35 * c.ws * dA)); }
    if (Math.max(...hh) < 0.8) continue;
    const g0 = Math.min(S.gap, Math.min(...hh) * 0.4);
    hh = hh.map(v => Math.max(0.3, v * pulse - g0));
    let rot = null;
    if (turn && Math.abs(c.c[turn.ax] - turn.layer * c3) < c3 / 2 - 0.01) { const e = turn.t * turn.t * (3 - 2 * turn.t); rot = turn.dir * Math.PI / 2 * e; }
    const corners = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]
      .map(([x, y, z]) => { let v = [cc[0] + x * hh[0], cc[1] + y * hh[1], cc[2] + z * hh[2]]; if (rot !== null) v = rotA(v, turn.ax, rot); return toCam(...v); });
    let ctr = cc; if (rot !== null) ctr = rotA(cc, turn.ax, rot);
    const cv2 = toCam(...ctr);
    const solid = stage === 6 ? (c.f || 0) : 0;
    list.push({ corners, depth: cv2[2], col: c.colT > 0 ? mixCol(curBg, c.col, c.colT) : curBg, rot, ax: turn && turn.ax, solid });
  }
  list.sort((u, v) => v.depth - u.depth);
  g.strokeStyle = S.lineCol;
  for (const gr of gridsArr) {
    const vis = clamp((st6 / Math.max(0.1, S.len6 * loopDur / BARS * 0.7) - gr.k) * 3, 0, 1); if (vis <= 0) continue;
    g.globalAlpha = vis;
    const P2 = (i, j) => { const v = gr.base.slice(); v[gr.o1] += i * gr.u; v[gr.o2] += j * gr.u; return proj(toCam(...v)); };
    for (let i = 0; i <= gr.n1; i++) { g.beginPath(); const a1 = P2(i, 0), b1 = P2(i, gr.n2); g.moveTo(...a1); g.lineTo(...b1); g.stroke(); }
    for (let j = 0; j <= gr.n2; j++) { g.beginPath(); const a1 = P2(0, j), b1 = P2(gr.n1, j); g.moveTo(...a1); g.lineTo(...b1); g.stroke(); }
    g.globalAlpha = 1;
  }
  for (const it of list) {
    const Q = it.corners.map(proj);
    for (const F of FACES) {
      const C = it.corners, m = [0, 1, 2].map(o => (C[F[0]][o] + C[F[2]][o]) / 2);
      const e1 = [0, 1, 2].map(o => C[F[1]][o] - C[F[0]][o]), e2 = [0, 1, 2].map(o => C[F[3]][o] - C[F[0]][o]);
      const nrm = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const dot = nrm[0] * m[0] + nrm[1] * m[1] + nrm[2] * (m[2] + f);
      if (dot <= 0) {
        if (it.solid < 1) { g.globalAlpha = 1 - it.solid; g.beginPath(); g.moveTo(...Q[F[0]]); for (let q = 1; q < 4; q++) g.lineTo(...Q[F[q]]); g.closePath(); g.stroke(); g.globalAlpha = 1; }
        continue;
      }
      if (it.solid <= 0) { g.beginPath(); g.moveTo(...Q[F[0]]); for (let q = 1; q < 4; q++) g.lineTo(...Q[F[q]]); g.closePath(); g.stroke(); continue; }
      const ny = nrm[1] / (Math.hypot(...nrm) || 1), nx = nrm[0] / (Math.hypot(...nrm) || 1);
      const k = 1 - S.faceShade * (1 + ny) - S.faceShade * 0.5 * Math.abs(nx);
      g.fillStyle = shadeCol(it.col, clamp(k, 0.5, 1));
      g.globalAlpha = it.solid; g.beginPath(); g.moveTo(...Q[F[0]]); for (let q = 1; q < 4; q++) g.lineTo(...Q[F[q]]); g.closePath(); g.fill();
      g.globalAlpha = 1; g.stroke();
    }
  }
}

// ── render loop ──────────────────────────────────────────────────────────────
let rafId = null, visible = true;
let fpsCount = 0, fpsT = performance.now(), fps = 0;
function frame(now) {
  rafId = requestAnimationFrame(frame);
  if (!visible) return;
  const bar = update(now);
  draw();
  fpsCount++;
  if (now - fpsT > 1000) { fps = fpsCount; fpsCount = 0; fpsT = now; }
  const ls = loadState === 'prefetching' ? ' · loading audio…' : loadState === 'error' ? ' · audio error' : '';
  statusEl.innerHTML = `zone 3 · stage <b>${stage}</b>${S.autoStages ? '' : ' (manual)'} · bar <b>${playing ? Math.floor(bar) + 1 : '–'}</b>/${cycLen} · items <b>${items.length + cells.length}</b>${ls}`;
  const mS = con.querySelector('.cad-m-s'), mD = con.querySelector('.cad-m-d'), mK = con.querySelector('.cad-m-k');
  if (mS) { mS.style.width = (A.env * 100).toFixed(0) + '%'; mD.style.width = (A.dLvl * 100).toFixed(0) + '%'; mK.style.width = (A.kEnv * 100).toFixed(0) + '%'; }
}
resetCycle(); items[0].cx = 0.5; items[0].cy = 0.5;
setStage(4);
rafId = requestAnimationFrame(frame);

// ── IntersectionObserver: pause off-screen, close console when scrolled away ──
const io = new IntersectionObserver(entries => {
  for (const e of entries) {
    visible = e.isIntersecting;
    if (!e.isIntersecting && con.classList.contains('open')) {
      con.classList.remove('open');
      cv.classList.remove('cad-console-open');
      cv.style.touchAction = 'pan-y';
    }
  }
}, { threshold: 0.01 });
io.observe(root);

// ── console toggle (Z key via preview-layer) ─────────────────────────────────
document.addEventListener('cad-toggle-console', () => {
  const open = con.classList.toggle('open');
  cv.classList.toggle('cad-console-open', open);
  cv.style.touchAction = open ? 'none' : 'pan-y';
});

// ── drag-to-orbit (stages 5–6, console open only) ───────────────────────────
let dragX = null, dragMoved = false;
cv.addEventListener('pointermove', e => {
  if (dragX !== null && stage >= 5 && con.classList.contains('open')) {
    const dx = e.clientX - dragX; if (Math.abs(dx) > 3) dragMoved = true;
    dragOrb += dx * 0.008; dragX = e.clientX;
  }
});
cv.addEventListener('pointerup', () => { dragX = null; });
cv.addEventListener('pointerdown', e => {
  if (stage >= 5 && con.classList.contains('open')) { dragX = e.clientX; dragMoved = false; }
});

// ── keyboard (1–6, A, R — console open only) ─────────────────────────────────
document.addEventListener('keydown', e => {
  if (!con.classList.contains('open')) return;
  if (e.target.tagName === 'INPUT') return;
  if (/^[1-6]$/.test(e.key)) { S.autoStages = false; S.stage = +e.key; saveS(); syncAll(); stageBtns(); }
  else if (e.key === 'a' || e.key === 'A') { S.autoStages = true; saveS(); stageBtns(); }
  else if (e.key === 'r' || e.key === 'R') { if (stage === 4) buildBoxes((Math.random() * 1e9) | 0); }
});

// ── console build ─────────────────────────────────────────────────────────────
const ROWS = [];
function sec(t, note) { con.insertAdjacentHTML('beforeend', `<div class="sec">${t}</div>` + (note ? `<div class="note">${note}</div>` : '')); }
function slider(k, label, min, max, step, fmt = v => (+v).toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0), after) {
  const r = document.createElement('div'); r.className = 'row';
  r.innerHTML = `<label title="${label}">${label}</label><input type="range" min="${min}" max="${max}" step="${step}"><span class="v"></span>`;
  const inp = r.querySelector('input'), v = r.querySelector('.v');
  const sync = () => { inp.value = S[k]; v.textContent = fmt(S[k]); };
  inp.oninput = () => { S[k] = parseFloat(inp.value); v.textContent = fmt(S[k]); saveS(); after && after(); };
  inp.ondblclick = () => { S[k] = DEFAULTS[k]; sync(); saveS(); after && after(); };
  con.appendChild(r); ROWS.push(sync); sync();
}
function btns(list) { const d = document.createElement('div'); d.className = 'btns'; list.forEach(([t, fn, id]) => { const b = document.createElement('button'); b.textContent = t; if (id) b.id = id; b.onclick = fn; d.appendChild(b); }); con.appendChild(d); }
function colour(k, label) {
  const r = document.createElement('div'); r.className = 'row';
  r.innerHTML = `<label>${label}</label><input type="color"><span class="v"></span>`;
  const inp = r.querySelector('input'), v = r.querySelector('.v');
  const sync = () => { inp.value = S[k]; v.textContent = S[k].toUpperCase(); };
  inp.oninput = () => { S[k] = inp.value; v.textContent = S[k].toUpperCase(); saveS(); };
  con.appendChild(r); ROWS.push(sync); sync();
}
const syncAll = () => { ROWS.forEach(f => f()); stageBtns(); };
function stageBtns() { [1, 2, 3, 4, 5, 6].forEach(n => { const b = con.querySelector('#cad-st' + n); if (b) b.classList.toggle('on', !S.autoStages && S.stage === n); }); const a = con.querySelector('#cad-st-a'); if (a) a.classList.toggle('on', S.autoStages); }

sec('Play');
btns([['Play / stop', () => playing ? stop() : (actx ? _startPlay() : null), 'cad-play-btn']]);
con.insertAdjacentHTML('beforeend', '<div class="note">sines</div><div class="meter"><i class="cad-m-s"></i></div><div class="note">drums</div><div class="meter"><i class="cad-m-d"></i></div><div class="note">kick</div><div class="meter"><i class="cad-m-k"></i></div>');
slider('volSines', 'Vol sines', 0, 1.5, 0.01, v => Math.round(v * 100) + '%', setVols);
slider('volDrums', 'Vol drums', 0, 1.5, 0.01, v => Math.round(v * 100) + '%', setVols);
slider('volKick', 'Vol kick', 0, 1.5, 0.01, v => Math.round(v * 100) + '%', setVols);

sec('Stages', 'Auto = stages follow the 32-bar loop. 1 square → births → jumps → 3D boxes → shatter → gravity.');
btns([['Auto', () => { S.autoStages = true; saveS(); stageBtns(); }, 'cad-st-a'], ...[1, 2, 3, 4, 5, 6].map(n => [String(n), () => { S.autoStages = false; S.stage = n; saveS(); stageBtns(); }, 'cad-st' + n])]);
const restNote = document.createElement('div'); restNote.className = 'note';
const updRest = () => { const used = [1, 2, 3, 4, 5, 6].reduce((a, i) => a + S['len' + i], 0); restNote.textContent = `Whole cycle: ${used} bars (music loop = ${BARS})`; };
[['len1', 'Stage 1 · 1 square'], ['len2', 'Stage 2 · births'], ['len3', 'Stage 3 · jumps'], ['len4', 'Stage 4 · 3D boxes'], ['len5', 'Stage 5 · cube'], ['len6', 'Stage 6 · tower']]
  .forEach(([k, l]) => slider(k, l, 0, 64, 1, v => Math.round(v) + ' bars', updRest));
con.appendChild(restNote); updRest(); ROWS.push(updRest);

function perStage(title, note, pS, pA, maxA) {
  sec(title, note);
  let ed = 1; const d = document.createElement('div'); d.className = 'btns'; const bs = [];
  for (let i = 1; i <= 6; i++) { const b = document.createElement('button'); b.textContent = 'Stage ' + i; b.onclick = () => { ed = i; sy(); }; d.appendChild(b); bs.push(b); }
  con.appendChild(d);
  const mk2 = (pre, label, min, max, step) => {
    const r = document.createElement('div'); r.className = 'row';
    r.innerHTML = `<label>${label}</label><input type="range" min="${min}" max="${max}" step="${step}"><span class="v"></span>`;
    const inp = r.querySelector('input'), v = r.querySelector('.v');
    const sync = () => { inp.value = S[pre + ed]; v.textContent = (+S[pre + ed]).toFixed(2); };
    inp.oninput = () => { S[pre + ed] = parseFloat(inp.value); v.textContent = (+inp.value).toFixed(2); saveS(); };
    inp.ondblclick = () => { S[pre + ed] = DEFAULTS[pre + ed]; sync(); saveS(); };
    con.appendChild(r); return sync;
  };
  const s1 = mk2(pS, 'Size', 0.2, 3, 0.01), s2 = mk2(pA, 'Amount', 0, maxA, 0.01);
  const sy = () => { s1(); s2(); bs.forEach((b, i) => b.classList.toggle('on', i + 1 === ed)); };
  ROWS.push(sy); sy();
}
perStage('2D point cloud', 'Pick a stage, then set its size and amount. Amount 1 = like the reference.', 'pcS', 'pcA', 2);
perStage('3D point cloud', 'Pick a stage, then set its size and amount. Amount 1 ≈ 300 squares. Each time it appears it orbits calmly for 1 bar, then the music makes it chaotic.', 'cS', 'cA', 2);
sec('Squares', 'Sines → size · drum hits → new squares, X/Y jumps · hats → jitter');
slider('baseSize', 'Size', 5, 120, 1);
slider('sizeAmt', 'Size by sound', 0, 4, 0.05);
slider('maxSquares', 'Max squares', 1, 60, 1);
slider('spread', 'Birth spread', 0.02, 0.5, 0.01);
slider('moveAmt', 'Jump distance', 0, 0.5, 0.01);
slider('moveSnap', 'Jump speed', 0.01, 0.6, 0.01, v => Math.round(v * 1000) + ' ms');
slider('jitter', 'Hat jitter', 0, 20, 0.5);

sec('Boxes (stage 4)', 'Strong drum hits re-cut the whole layout');
slider('boxCount', 'Boxes', 4, 80, 1);
slider('sizeVar', 'Size variety', 0, 2, 0.05);
slider('depth', 'Depth', 0.05, 0.95, 0.01);
slider('depthVar', 'Depth variety', 0, 1, 0.01);
slider('depthAmt', 'Depth by sound', 0, 1, 0.01);
slider('drift', 'Drift', 0, 2, 0.01);
slider('recutThr', 'Re-cut threshold', 0.5, 1.2, 0.01, v => v >= 1.19 ? 'off' : (+v).toFixed(2));
btns([['New layout (R)', () => { if (stage === 4) buildBoxes((Math.random() * 1e9) | 0); }]]);

sec('Cube + tower (stage 5–6)', 'Stage 5: the squares fly into one big cube of uneven cubes; kicks turn its layers. Stage 6: they stack into a block tower and get their colours as they land.');
slider('cubeSize', 'Cube size', 0.08, 0.4, 0.01);
slider('splitAmt', 'Uneven (split)', 0, 1, 0.01);
slider('formIn', 'Cube forms in', 0.25, 8, 0.25, v => (+v).toFixed(2) + ' bars');
slider('gap', 'Gap', 0, 6, 0.1, v => (+v).toFixed(1) + ' px');
slider('kickPulse', 'Kick pulse', 0, 2, 0.05);
slider('turnEvery', 'Turn at most every', 0.5, 8, 0.5, v => (+v).toFixed(1) + ' beats');
slider('turnTime', 'Turn speed', 0.08, 1.5, 0.01, v => Math.round(v * 1000) + ' ms');
slider('towerSize', 'Tower size', 0.1, 0.6, 0.01);
slider('towerBlocks', 'Tower blocks', 10, 200, 1);
slider('flyTime', 'Fly time', 0.1, 4, 0.05, v => (+v).toFixed(2) + ' bars');
slider('colourAmt', 'Coloured', 0, 1, 0.01, v => Math.round(v * 100) + '%');
slider('grids', 'Wire grids', 0, 8, 1);
slider('faceShade', 'Face shading', 0, 0.3, 0.01);
slider('orbitSpeed', 'Orbit speed', -60, 60, 1, v => Math.round(v) + '°/s');
slider('orbitIn', 'Orbit ease-in', 0.25, 8, 0.25, v => (+v).toFixed(2) + ' bars');
slider('tilt', 'Camera tilt', -0.8, 0.8, 0.01);
btns([['Form cube again', () => { if (stage >= 5) setStageForce(5); }], ['New tower', () => { if (stage === 6) buildTower(); }]]);

sec('Racers', 'Riders snake over an invisible grid, leaving long trails that fade toward the tail. Music hits show patches of the grid (windows) for a moment.');
slider('racers', 'Riders', 0, 12, 1);
slider('racerSpeed', 'Speed', 0.1, 4, 0.05);
slider('racerTurn', 'Turns', 0, 1, 0.01, v => Math.round(v * 100) + '%');
slider('racerStair', 'Staircase', 0, 1, 0.01, v => Math.round(v * 100) + '%');
slider('racerHairpin', 'Narrow U-turns', 0, 1, 0.01, v => Math.round(v * 100) + '%');
btns([['Windows follow riders', () => { S.revealFollow = !S.revealFollow; saveS(); const b = con.querySelector('#cad-rf-btn'); if (b) b.classList.toggle('on', S.revealFollow); }, 'cad-rf-btn']]);
slider('racerTrail', 'Trail length', 0.2, 6, 0.1);
slider('racerGrid', 'Grid (cells)', 8, 60, 1);
{ const f = ROWS[ROWS.length - 1]; gridSync = () => f; }
btns([['Grid random (S&H)', () => { S.gridSH = !S.gridSH; saveS(); const b = con.querySelector('#cad-sh-btn'); if (b) b.classList.toggle('on', S.gridSH); }, 'cad-sh-btn']]);
slider('gridSHEvery', 'S&H every', 0.25, 8, 0.25, v => (+v).toFixed(2) + ' bars');
slider('trailOpacity', 'Trail opacity', 0, 1, 0.01);
slider('trailMusic', 'Trail flares on hits', 0, 1, 0.01, v => Math.round(v * 100) + '%');
slider('dots', 'Dots in patches', 0, 1, 0.01);
slider('revealAmt', 'Window opacity', 0, 1, 0.01);
slider('revealSize', 'Window size', 0.05, 0.6, 0.01);
slider('revealHold', 'Window stays', 0, 12, 0.1, v => (+v).toFixed(1) + ' s');
slider('revealFade', 'Window fade', 0.1, 12, 0.05, v => (+v).toFixed(2) + ' s');
slider('racerLineW', 'Rider line width', 0.1, 2, 0.05);
slider('revealMax', 'Windows at once', 1, 8, 1);
slider('revealGrid', 'Grid in window', 0, 1, 0.01);
slider('racersTo', 'Racers until stage', 1, 6, 1);

sec('Look');
// Use native color input for lineCol; use d93OpenCC for bg swatches
colour('lineCol', 'Lines');
con.insertAdjacentHTML('beforeend', '<div class="note">Background per stage — click a swatch for RAL / Neon / Mixer</div>');
{ const r = document.createElement('div'); r.className = 'btns';
  for (let i = 1; i <= 6; i++) {
    const w = document.createElement('div'); w.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:2px;font-size:9px;color:#666';
    const sw = document.createElement('div'); sw.style.cssText = 'width:30px;height:20px;border:1px solid #888;cursor:pointer';
    const sync = () => { sw.style.background = S['bg' + i]; };
    sw.onclick = e => { e.stopPropagation(); if (window.d93OpenCC) window.d93OpenCC(sw, S['bg' + i], hex => { S['bg' + i] = String(hex).slice(0, 7); sync(); saveS(); }); };
    w.appendChild(sw); w.appendChild(document.createTextNode(String(i))); r.appendChild(w); ROWS.push(sync); sync();
  }
  con.appendChild(r);
}
slider('lineW', 'Line width', 0.25, 2, 0.05);
slider('vpX', 'Vanish point X', 0, 1, 0.01);
slider('vpY', 'Vanish point Y', 0, 1, 0.01);

sec('Audio reaction');
slider('hitThr', 'Hit threshold', 0.2, 1, 0.01);
slider('minGap', 'Min gap (hits)', 30, 600, 5, v => Math.round(v) + ' ms');

sec('File');
btns([
  ['Save look', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ type: 'cadzone-look', look: S }, null, 1)], { type: 'application/json' }));
    a.download = 'cadzone-look.json'; a.click();
  }],
  ['Load look', () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json';
    inp.onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try { const j = JSON.parse(await f.text()); if (j.type === 'cadzone-look') { S = { ...DEFAULTS, ...fromStarts(j.look) }; saveS(); syncAll(); setVols(); } } catch {}
    };
    inp.click();
  }],
  ['Reset all', () => { S = { ...DEFAULTS }; saveS(); syncAll(); setVols(); }]
]);

syncAll();
{ const b = con.querySelector('#cad-rf-btn'); if (b) b.classList.toggle('on', S.revealFollow); const c2 = con.querySelector('#cad-sh-btn'); if (c2) c2.classList.toggle('on', S.gridSH); }

} // end mountCadZone
