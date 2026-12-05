// scroll/coloursplash.js  v21
// Zone 2 — Coloursplash: coloured 3-D mesh with draft lines, audio, presets
// export mountColoursplash(root, opts)

const THREE_URL   = 'https://cdn.jsdelivr.net/npm/three@0.186.0/build/three.module.js';
const ADDONS      = 'https://cdn.jsdelivr.net/npm/three@0.186/examples/jsm/';
const PRESET_KEY  = 'do93.scroll.cs.presets';
const SEC_KEY     = 'do93.scroll.cs.sections';
const MAXC = 8, NSLOTS = 20;

// ── OKLCH helpers ────────────────────────────────────────────────────────────
function hexToOklch(hex) {
  hex = hex.replace('#','');
  const r = parseInt(hex.slice(0,2),16)/255, g = parseInt(hex.slice(2,4),16)/255, b = parseInt(hex.slice(4,6),16)/255;
  const lr = r<=0.04045?r/12.92:Math.pow((r+0.055)/1.055,2.4);
  const lg = g<=0.04045?g/12.92:Math.pow((g+0.055)/1.055,2.4);
  const lb = b<=0.04045?b/12.92:Math.pow((b+0.055)/1.055,2.4);
  const X=0.4122214708*lr+0.5363325363*lg+0.0514459929*lb;
  const Y=0.2119034982*lr+0.6806995451*lg+0.1073969566*lb;
  const Z=0.0883024619*lr+0.2817188376*lg+0.6299787005*lb;
  const l=Math.cbrt(X),m=Math.cbrt(Y),s=Math.cbrt(Z);
  const L=0.2104542553*l+0.7936177850*m-0.0040720468*s;
  const a=1.9779984951*l-2.4285922050*m+0.4505937099*s;
  const bb=-0.0259040371*l+0.7827717662*m-0.8068957660*s;
  const C=Math.sqrt(a*a+bb*bb), H=Math.atan2(bb,a)*180/Math.PI;
  return {L,C,H:(H<0?H+360:H)};
}
function oklchToLin(L,C,H) {
  const h2=H*Math.PI/180, a=C*Math.cos(h2), b=C*Math.sin(h2);
  const l=(L+0.3963377774*a+0.2158037573*b)**3;
  const m=(L-0.1055613458*a-0.0638541728*b)**3;
  const s=(L-0.0894841775*a-1.2914855480*b)**3;
  const R=+4.0767416621*l-3.3077115913*m+0.2309699292*s;
  const G=-1.2684380046*l+2.6097574011*m-0.3413193965*s;
  const B=-0.0041960863*l-0.7034186147*m+1.7076147010*s;
  const lin2srgb=x=>x<=0.0031308?12.92*x:1.055*Math.pow(Math.max(0,x),1/2.4)-0.055;
  const ri=Math.round(Math.max(0,Math.min(255,lin2srgb(R)*255)));
  const gi=Math.round(Math.max(0,Math.min(255,lin2srgb(G)*255)));
  const bi=Math.round(Math.max(0,Math.min(255,lin2srgb(B)*255)));
  return '#'+[ri,gi,bi].map(x=>x.toString(16).padStart(2,'0')).join('');
}
function hexToRgb01(h){h=h.replace('#','');return[parseInt(h.slice(0,2),16)/255,parseInt(h.slice(2,4),16)/255,parseInt(h.slice(4,6),16)/255];}

// seeded rng
function mkRng(seed){let s=seed^0x9e3779b9;return()=>{s=(s^(s>>>16))*0x45d9f3b;s=(s^(s>>>16))*0x45d9f3b;s^=(s>>>16);return(s>>>0)/4294967296;};}

export async function mountColoursplash(root, opts = {}) {
  // ── DOM setup ────────────────────────────────────────────────────────────────
  root.classList.add('cs-zone');
  const wrap = document.createElement('div');
  wrap.className = 'cs-wrap';
  root.appendChild(wrap);
  wrap.innerHTML = `
    <div id="cs-console" class="cs-console">
      <div id="cs-sb-tab" class="cs-sb-tab">◀</div>
      <div id="cs-console-body" class="cs-console-body"></div>
      <div class="cs-status-bar">
        <span>Mesh <b id="cs-st-mesh">—</b></span>
        <span>Faces <b id="cs-st-faces">0</b></span>
        <span>Tris <b id="cs-st-tris">0</b></span>
        <span>Sel <b id="cs-st-sel">0</b></span>
        <span>FPS <b id="cs-st-fps">0</b></span>
      </div>
    </div>
    <div id="cs-hint" class="cs-hint">Tap to play · Z = console</div>
    <div id="cs-drop-overlay" class="cs-drop-overlay">Drop GLB or audio</div>
    <input type="file" id="cs-file-input" accept=".glb,.gltf,.obj,.mp3,.wav,.ogg,.m4a,.aif,.aiff" multiple style="display:none">
    <input type="file" id="cs-preset-input" accept=".json" style="display:none">
  `;
  const W = id => wrap.querySelector('#' + id);
  const body = W('cs-console-body');

  // ── Three.js imports (plain WebGL via direct URL) ─────────────────────────
  const THREE = await import(THREE_URL);
  const [
    { OrbitControls },
    { GLTFLoader },
    { DRACOLoader },
    { OBJLoader },
    { mergeGeometries },
  ] = await Promise.all([
    import(ADDONS + 'controls/OrbitControls.js'),
    import(ADDONS + 'loaders/GLTFLoader.js'),
    import(ADDONS + 'loaders/DRACOLoader.js'),
    import(ADDONS + 'loaders/OBJLoader.js'),
    import(ADDONS + 'utils/BufferGeometryUtils.js'),
  ]);

  // ── DEFAULTS / State ──────────────────────────────────────────────────────
  const DEFAULTS = {
    colors:['#3DAA5C','#E5505A','#F5C518','#F0B070','#F2A0AA','#A9A27E','#8FBF7A','#5B8DB8'],
    nColors:7, areaSeed:93, shadeSeed:7, shadeRange:0.5, hueDrift:0.25, edgeMix:0.12,
    rotate:0, changeTime:0.8, shiftRate:0, falloff:0.6, shading:0.25,
    lines:true, lineColor:'#1E1E1E', lineOpacity:0.7, bg:'#E9E5D8',
    autoRotate:true, rotSpeed:0.25, scale:1, draftColor:'#1E1E1E',
    echoOn:true, echoTaps:6, echoDelay:0.12, echoFeedback:0.75, echoOpacity:0.6, echoParts:'all',
    conOn:true, conCount:8, conLength:3, conSeed:21, conOpacity:0.45, conMarks:true,
  };
  const S = JSON.parse(JSON.stringify(DEFAULTS));

  // ── Renderer / scene / camera ─────────────────────────────────────────────
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(wrap.clientWidth || 800, wrap.clientHeight || 600);
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.style.cssText = 'display:block;position:absolute;inset:0;width:100%!important;height:100%!important;touch-action:none;';
  wrap.insertBefore(renderer.domElement, wrap.firstChild);

  const scene = new THREE.Scene();
  scene.background = null;

  const camera = new THREE.PerspectiveCamera(40, (wrap.clientWidth||1)/(wrap.clientHeight||1), 0.01, 100);
  camera.position.set(0, 0, 3.4);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;

  const pivot = new THREE.Group();
  scene.add(pivot);

  function updateCameraForAspect() {
    const aspect = camera.aspect;
    // Fit by width on portrait: maintain the same horizontal angular coverage as aspect=1 at FOV=40
    // hFOV_ref = 2*atan(tan(20°)*1) ≈ 36.9°; on portrait widen vFOV so hFOV stays ≥ hFOV_ref
    const refHalfTanH = Math.tan(20 * Math.PI / 180); // = tan(vFOV/2) at aspect=1
    if (aspect < 1) {
      camera.fov = 2 * Math.atan(refHalfTanH / aspect) * 180 / Math.PI;
    } else {
      camera.fov = 40;
    }
    camera.updateProjectionMatrix();
  }

  new ResizeObserver(() => {
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    updateCameraForAspect();
    renderer.setSize(w, h);
    scheduleRaf();
  }).observe(wrap);

  // ── Material (ShaderMaterial with face colour interpolation) ──────────────
  const meshMat = new THREE.ShaderMaterial({
    vertexShader: `
      attribute vec3 aColA; attribute vec3 aColB; attribute float aSel;
      varying vec3 vA; varying vec3 vB; varying float vSel; varying vec3 vN;
      void main(){vA=aColA;vB=aColB;vSel=aSel;vN=normalize(normalMatrix*normal);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader: `
      uniform float uMix; uniform float uShade;
      varying vec3 vA; varying vec3 vB; varying float vSel; varying vec3 vN;
      void main(){
        vec3 col=mix(vA,vB,uMix);
        float l=max(dot(normalize(vN),normalize(vec3(0.35,0.6,0.75))),0.0);
        col*=mix(1.0,0.55+0.55*l,uShade);
        if(vSel>0.5&&mod(gl_FragCoord.x+gl_FragCoord.y,7.0)<2.0)col=mix(col,vec3(0.0),0.65);
        gl_FragColor=vec4(col,1.0);
        #include <colorspace_fragment>
      }`,
    uniforms: { uMix:{ value:0.0 }, uShade:{ value:0.25 } },
  });

  const lineMat = new THREE.LineBasicMaterial({ color:0x1E1E1E, transparent:true, opacity:0.7 });
  const echoMat = new THREE.LineBasicMaterial({ color:0x1E1E1E, transparent:true, opacity:0.5, depthWrite:false });
  const conMat  = new THREE.LineBasicMaterial({ color:0x1E1E1E, transparent:true, opacity:0.45, depthWrite:false });

  // ── Mesh state ────────────────────────────────────────────────────────────
  let meshObj = null, meshGeo = null;
  let faceCount = 0, triCount = 0;
  let faceGroups = []; // {indices:[i0,i1,...], area, center, color}
  let colorAssign = []; // faceGroups[i] → color index
  let shadeAssign = []; // faceGroups[i] → shade offset
  let selectedFaces = new Set();
  let meshName = '—';

  // ── Lines / echo / construction ───────────────────────────────────────────
  let linesObj = null;
  let echoObjs = [];
  let echoHistory = []; // {matrix, opacity}
  let conObj = null;

  // ── Camera presets ────────────────────────────────────────────────────────
  let presetCam = true;
  try { const _pc = localStorage.getItem('do93.scroll.cs.presetCam'); if (_pc !== null) presetCam = _pc === '1'; } catch(e) {}

  // ── Morph / presets ───────────────────────────────────────────────────────
  const presets = new Array(NSLOTS).fill(null);
  let morphPos = 0, morphTarget = 0, morphActive = false, pingDir = 1, morphPair = '';
  const morphCache = new Map();

  // ── Audio ─────────────────────────────────────────────────────────────────
  let actx = null, analyser = null, fdata = null;
  let asrc = null, aPlaying = false, abuf = null, aBuf_raw = null;
  let bassPrev = 0;
  const lastHit = {};
  const envState = { envScale: 0, envMorph: 0, envEcho: 0 };
  const AUD = {
    hitRotate: { thr: 0.55, amt: 0 },
    hitShades: { thr: 0.70, amt: 0 },
    hitShift:  { thr: 0.45, amt: 0 },
    envScale:  { thr: 0.10, amt: 0, resp: 0.5 },
    envMorph:  { thr: 0.10, amt: 0, resp: 0.5 },
    envEcho:   { thr: 0.10, amt: 0, resp: 0.5 },
    hitMorph:  { thr: 0.55, amt: 0 },
    minGap: 120, morphDir: 'fwd', morphLag: 0.4,
  };

  // ── RAF state ─────────────────────────────────────────────────────────────
  let rafId = null, inView = false, tabHidden = false;
  let lastT = 0, fps = 0, fpsN = 0, fpsT = 0;
  let mixT = 0, shiftAcc = 0;
  let colorA = [], colorB = [];
  let consoleOpen = false;

  // ── Helpers ───────────────────────────────────────────────────────────────
  const lerp = (a, b, t) => a + (b - a) * t;
  const lerpHex = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
  const filled = () => presets.map((p, i) => p ? i : -1).filter(i => i >= 0);

  function el(tag, attrs={}, children=[]) {
    const e = document.createElement(tag);
    for(const [k,v] of Object.entries(attrs)) {
      if (k === 'style') Object.assign(e.style, v);
      else if (k.startsWith('on')) e[k] = v;
      else e.setAttribute(k, v);
    }
    for (const c of children) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    return e;
  }

  // ── Build face topology from BufferGeometry ───────────────────────────────
  function buildTopology(geo) {
    const pos = geo.attributes.position;
    const idx = geo.index ? geo.index.array : null;
    const tCount = idx ? idx.length/3 : pos.count/3;
    triCount = tCount;

    // Build coplanar face groups (merge triangles sharing normal + plane)
    const normals = [];
    const v = (i) => [pos.getX(i), pos.getY(i), pos.getZ(i)];
    for (let t = 0; t < tCount; t++) {
      const a = idx ? idx[t*3] : t*3;
      const b = idx ? idx[t*3+1] : t*3+1;
      const c = idx ? idx[t*3+2] : t*3+2;
      const pa = v(a), pb = v(b), pc = v(c);
      const ab = [pb[0]-pa[0],pb[1]-pa[1],pb[2]-pa[2]];
      const ac = [pc[0]-pa[0],pc[1]-pa[1],pc[2]-pa[2]];
      const nx = ab[1]*ac[2]-ab[2]*ac[1];
      const ny = ab[2]*ac[0]-ab[0]*ac[2];
      const nz = ab[0]*ac[1]-ab[1]*ac[0];
      const len = Math.sqrt(nx*nx+ny*ny+nz*nz);
      normals.push(len > 0 ? [nx/len,ny/len,nz/len] : [0,1,0]);
    }

    // k-means style: group triangles by normal dot-product + area
    const EPS = 0.01;
    const groups = []; // each = {tris:[triIdx], normal}
    const triGroup = new Int32Array(tCount).fill(-1);
    for (let t = 0; t < tCount; t++) {
      const n = normals[t];
      let found = -1;
      for (let g = 0; g < groups.length; g++) {
        const gn = groups[g].normal;
        if (Math.abs(n[0]-gn[0])<EPS && Math.abs(n[1]-gn[1])<EPS && Math.abs(n[2]-gn[2])<EPS) {
          found = g; break;
        }
      }
      if (found < 0) { found = groups.length; groups.push({ tris:[], normal:n }); }
      groups[found].tris.push(t);
      triGroup[t] = found;
    }

    // Build faceGroups with area + center
    faceGroups = groups.map(g => {
      let area = 0;
      const cx = new Float32Array(3);
      for (const t of g.tris) {
        const a = idx ? idx[t*3] : t*3;
        const b = idx ? idx[t*3+1] : t*3+1;
        const c = idx ? idx[t*3+2] : t*3+2;
        const pa = v(a), pb = v(b), pc = v(c);
        const ab = [pb[0]-pa[0],pb[1]-pa[1],pb[2]-pa[2]];
        const ac = [pc[0]-pa[0],pc[1]-pa[1],pc[2]-pa[2]];
        const crossLen = Math.sqrt(
          (ab[1]*ac[2]-ab[2]*ac[1])**2 +
          (ab[2]*ac[0]-ab[0]*ac[2])**2 +
          (ab[0]*ac[1]-ab[1]*ac[0])**2
        );
        area += crossLen * 0.5;
        cx[0] += (pa[0]+pb[0]+pc[0])/3;
        cx[1] += (pa[1]+pb[1]+pc[1])/3;
        cx[2] += (pa[2]+pb[2]+pc[2])/3;
      }
      const n = g.tris.length;
      return { tris: g.tris, normal: g.normal, area, center: [cx[0]/n, cx[1]/n, cx[2]/n] };
    });
    faceCount = faceGroups.length;
  }

  // ── Assign areas → color slots ────────────────────────────────────────────
  function assignAreas() {
    const nC = Math.max(1, Math.min(MAXC, S.nColors));
    const rng = mkRng(S.areaSeed);
    const totalArea = faceGroups.reduce((s,g) => s + g.area, 0);
    // Assign by area weight with some rng
    const buckets = new Float32Array(nC);
    colorAssign = faceGroups.map((g, i) => {
      // weighted random by area
      const w = g.area / totalArea;
      const r = rng();
      return Math.floor((r + w * S.falloff) * nC) % nC;
    });
    rollShades();
  }

  function rollShades() {
    const rng = mkRng(S.shadeSeed);
    shadeAssign = faceGroups.map(() => (rng() * 2 - 1) * S.shadeRange);
  }

  // ── Compute face colours with OKLCH shade variation ───────────────────────
  function faceHexAt(faceIdx, colorBuf) {
    const nC = Math.max(1, Math.min(MAXC, S.nColors));
    const ci = colorAssign[faceIdx] % nC;
    const hex = colorBuf[ci] || S.colors[0];
    try {
      const okl = hexToOklch(hex);
      okl.L = Math.max(0.05, Math.min(0.99, okl.L + shadeAssign[faceIdx] * 0.18));
      okl.H = (okl.H + shadeAssign[faceIdx] * S.hueDrift * 30 + 360) % 360;
      return oklchToLin(okl.L, okl.C, okl.H);
    } catch(e) { return hex; }
  }

  // ── Build/update vertex colour attributes ─────────────────────────────────
  function setColors(srcColors, dstColors) {
    if (!meshGeo || !faceGroups.length) return;
    const idx = meshGeo.index ? meshGeo.index.array : null;
    const tCount = idx ? idx.length/3 : meshGeo.attributes.position.count/3;
    const nV = meshGeo.attributes.position.count;

    let aA = meshGeo.attributes.aColA;
    let aB = meshGeo.attributes.aColB;
    if (!aA) {
      aA = new THREE.BufferAttribute(new Float32Array(nV*3),3);
      aB = new THREE.BufferAttribute(new Float32Array(nV*3),3);
      meshGeo.setAttribute('aColA', aA);
      meshGeo.setAttribute('aColB', aB);
    }

    // Build face→tri mapping
    const triToFace = new Int32Array(tCount);
    faceGroups.forEach((g,fi) => { for (const t of g.tris) triToFace[t] = fi; });

    for (let t = 0; t < tCount; t++) {
      const fi = triToFace[t];
      const hA = faceHexAt(fi, srcColors);
      const hB = faceHexAt(fi, dstColors || srcColors);
      const [rA,gA,bA] = hexToRgb01(hA);
      const [rB,gB,bB] = hexToRgb01(hB);
      for (let v = 0; v < 3; v++) {
        const vi = idx ? idx[t*3+v] : t*3+v;
        aA.setXYZ(vi, rA, gA, bA);
        aB.setXYZ(vi, rB, gB, bB);
      }
    }
    aA.needsUpdate = true;
    aB.needsUpdate = true;

    if (!meshGeo.attributes.aSel) {
      meshGeo.setAttribute('aSel', new THREE.BufferAttribute(new Float32Array(nV), 1));
    }
  }

  // ── Selection vertex attribute ─────────────────────────────────────────────
  function updateSelAttr() {
    if (!meshGeo) return;
    const idx = meshGeo.index ? meshGeo.index.array : null;
    const tCount = idx ? idx.length/3 : meshGeo.attributes.position.count/3;
    const nV = meshGeo.attributes.position.count;
    let aSel = meshGeo.attributes.aSel;
    if (!aSel) { aSel = new THREE.BufferAttribute(new Float32Array(nV),1); meshGeo.setAttribute('aSel',aSel); }
    const triToFace = new Int32Array(tCount);
    faceGroups.forEach((g,fi) => { for(const t of g.tris) triToFace[t]=fi; });
    for (let t = 0; t < tCount; t++) {
      const fi = triToFace[t];
      const sel = selectedFaces.has(fi) ? 1 : 0;
      for (let v = 0; v < 3; v++) { const vi = idx ? idx[t*3+v] : t*3+v; aSel.setX(vi, sel); }
    }
    aSel.needsUpdate = true;
  }

  // ── Wireframe lines ────────────────────────────────────────────────────────
  function rebuildLines() {
    if (linesObj) { pivot.remove(linesObj); linesObj.geometry.dispose(); linesObj = null; }
    if (!meshGeo || !S.lines) return;
    const edges = new THREE.EdgesGeometry(meshGeo, 15);
    linesObj = new THREE.LineSegments(edges, lineMat.clone());
    pivot.add(linesObj);
    applyLook();
  }

  // ── Construction lines ─────────────────────────────────────────────────────
  function rebuildConstruction() {
    if (conObj) { scene.remove(conObj); conObj.geometry.dispose(); conObj = null; }
    if (!S.conOn || !faceGroups.length) return;
    const rng = mkRng(S.conSeed);
    const pts = [];
    const nC = Math.min(S.conCount, faceGroups.length);
    for (let i = 0; i < nC; i++) {
      const fi = Math.floor(rng() * faceGroups.length);
      const c = faceGroups[fi].center;
      const len = S.conLength * 0.4;
      const ang = rng() * Math.PI * 2;
      const ax = Math.cos(ang)*len, ay = Math.sin(ang)*len;
      pts.push(c[0]-ax, c[1]-ay, c[2], c[0]+ax, c[1]+ay, c[2]);
      if (S.conMarks) {
        const ms = 0.03;
        pts.push(c[0]-ms,c[1],c[2], c[0]+ms,c[1],c[2]);
        pts.push(c[0],c[1]-ms,c[2], c[0],c[1]+ms,c[2]);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    conObj = new THREE.LineSegments(geo, conMat.clone());
    conObj.material.color.set(S.draftColor);
    conObj.material.opacity = S.conOpacity;
    scene.add(conObj);
  }

  // ── Echo ───────────────────────────────────────────────────────────────────
  function tickEcho(dt, delayMul = 1) {
    if (!S.echoOn || !meshObj) return;
    // push current transform
    const mat = new THREE.Matrix4().copy(pivot.matrixWorld);
    echoHistory.push({ matrix: mat, t: 0 });
    if (echoHistory.length > S.echoTaps) echoHistory.splice(0, echoHistory.length - S.echoTaps);
    // update echo meshes
    while (echoObjs.length < echoHistory.length) {
      const eg = meshGeo.clone();
      const em = new THREE.LineSegments(new THREE.EdgesGeometry(eg, 15), echoMat.clone());
      em.material.color.set(S.lineColor);
      scene.add(em);
      echoObjs.push(em);
    }
    while (echoObjs.length > echoHistory.length) {
      const rem = echoObjs.pop(); scene.remove(rem); rem.geometry.dispose();
    }
    for (let i = 0; i < echoObjs.length; i++) {
      const e = echoHistory[i];
      const frac = i / Math.max(1, echoHistory.length - 1);
      echoObjs[i].matrixAutoUpdate = false;
      echoObjs[i].matrix.copy(e.matrix);
      const delay = (echoHistory.length - 1 - i) * S.echoDelay * delayMul;
      echoObjs[i].material.opacity = S.echoOpacity * Math.pow(S.echoFeedback, echoHistory.length - 1 - i) * S.lineOpacity;
      echoObjs[i].material.color.set(S.draftColor);
    }
  }

  function clearEcho() {
    for (const e of echoObjs) { scene.remove(e); e.geometry.dispose(); }
    echoObjs = []; echoHistory = [];
  }

  // ── Load geometry ──────────────────────────────────────────────────────────
  async function loadMesh(url) {
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath(ADDONS + 'libs/draco/gltf/');
    const loader = new GLTFLoader();
    loader.setDRACOLoader(dracoLoader);

    return new Promise((resolve, reject) => {
      loader.load(url, gltf => {
        const meshes = [];
        gltf.scene.traverse(n => { if (n.isMesh) meshes.push(n); });
        if (!meshes.length) return reject(new Error('No mesh in GLB'));
        // merge all geometries
        const geos = meshes.map(m => {
          const g = m.geometry.clone();
          g.applyMatrix4(m.matrixWorld);
          return g;
        });
        const merged = geos.length > 1 ? mergeGeometries(geos) : geos[0];
        // ensure normals
        if (!merged.attributes.normal) merged.computeVertexNormals();
        resolve(merged);
      }, undefined, reject);
    });
  }

  async function setMesh(url, name) {
    meshName = name || url.split('/').pop().replace(/\?.*$/,'');
    const st = W('cs-st-mesh'); if(st) st.textContent = '…';
    try {
      const geo = await loadMesh(url);
      if (meshObj) { pivot.remove(meshObj); meshGeo.dispose(); meshObj = null; meshGeo = null; }
      clearEcho();

      // Centre + normalise by bounding sphere radius (matches source exactly)
      geo.computeBoundingBox();
      const box = geo.boundingBox;
      const center = new THREE.Vector3();
      box.getCenter(center);
      geo.translate(-center.x, -center.y, -center.z);
      geo.computeBoundingSphere();
      const r = (geo.boundingSphere && geo.boundingSphere.radius) || 1;
      geo.scale(1 / r, 1 / r, 1 / r);

      meshGeo = geo;
      buildTopology(geo);
      assignAreas();

      colorA = [...S.colors];
      colorB = [...S.colors];
      setColors(colorA, colorA);

      meshObj = new THREE.Mesh(geo, meshMat);
      pivot.add(meshObj);

      rebuildLines();
      rebuildConstruction();

      const st2 = W('cs-st-mesh'); if(st2) st2.textContent = meshName.slice(0,16);
      const sf = W('cs-st-faces'); if(sf) sf.textContent = faceCount;
      const st3 = W('cs-st-tris'); if(st3) st3.textContent = triCount;
      scheduleRaf();
    } catch(e) {
      console.error('[coloursplash] mesh load error', e);
      const st2 = W('cs-st-mesh'); if(st2) st2.textContent = 'err';
    }
  }

  // ── Colour change cycle ────────────────────────────────────────────────────
  function triggerColorShift() {
    colorA = colorB.slice();
    // shuffle target using shiftRate influence
    const nC = Math.max(1, Math.min(MAXC, S.nColors));
    colorB = S.colors.slice(0, nC);
    // vary with OKLCH drift
    colorB = colorB.map(h => {
      try {
        const ok = hexToOklch(h);
        ok.H = (ok.H + (Math.random()-0.5)*S.hueDrift*60+360)%360;
        return oklchToLin(ok.L, ok.C, ok.H);
      } catch(e) { return h; }
    });
    setColors(colorA, colorB);
    mixT = 0;
  }

  // ── Apply look (bg, lines, shading) ───────────────────────────────────────
  function applyLook() {
    // Set zone background (transparent canvas, bg on element)
    root.style.background = S.bg;
    // Emit plyp-bg for grid colour
    root.dispatchEvent(new CustomEvent('plyp-bg', { bubbles:true, detail: S.bg }));

    // Lines
    if (linesObj) {
      linesObj.visible = S.lines;
      linesObj.material.color.set(S.lineColor);
      linesObj.material.opacity = S.lineOpacity;
      linesObj.material.needsUpdate = true;
    }
    // Shading
    meshMat.uniforms.uShade.value = S.shading;
    // Scale (via pivot, not meshObj — geometry is already normalised)
    pivot.scale.setScalar(S.scale);
    scheduleRaf();
  }

  // ── Load session JSON ──────────────────────────────────────────────────────
  function applySessionS(src) {
    // Apply all matching S-keys from src object
    for (const k of Object.keys(S)) if (src[k] !== undefined) S[k] = JSON.parse(JSON.stringify(src[k]));
  }

  async function applySession(st) {
    if (!st) return;
    // Presets array
    if (Array.isArray(st.presets)) {
      for (let i = 0; i < Math.min(st.presets.length, NSLOTS); i++) presets[i] = st.presets[i];
      savePresetsLocal();
    }
    // Audio routes
    if (st.audio) {
      for (const k of Object.keys(AUD)) {
        if (st.audio[k] !== undefined) AUD[k] = typeof AUD[k] === 'object' ? { ...AUD[k], ...st.audio[k] } : st.audio[k];
      }
    }
    // Current look (applies S values + camera)
    if (st.current) {
      applySessionS(st.current);
      if (st.current.cam) { camera.position.fromArray(st.current.cam); controls.target.fromArray(st.current.camTarget || [0,0,0]); controls.update(); }
      return;
    }
    // Legacy flat session format
    applySessionS(st);
    if (st.camera) { camera.position.fromArray(st.camera.position); controls.target.fromArray(st.camera.target || [0,0,0]); controls.update(); }
  }

  // ── Presets ────────────────────────────────────────────────────────────────
  function loadPresetsLocal() {
    try {
      const saved = JSON.parse(localStorage.getItem(PRESET_KEY) || 'null');
      if (Array.isArray(saved)) {
        for (let i = 0; i < Math.min(saved.length, NSLOTS); i++) presets[i] = saved[i];
      }
    } catch(e) {}
  }
  function savePresetsLocal() {
    try { localStorage.setItem(PRESET_KEY, JSON.stringify(presets)); } catch(e) {}
  }
  function capturePreset(slot) {
    presets[slot] = {
      colors: S.colors.slice(), nColors: S.nColors,
      areaSeed: S.areaSeed, shadeSeed: S.shadeSeed,
      shadeRange: S.shadeRange, hueDrift: S.hueDrift,
      bg: S.bg, lineColor: S.lineColor, lineOpacity: S.lineOpacity,
      draftColor: S.draftColor, lines: S.lines, shading: S.shading,
      rotSpeed: S.rotSpeed, scale: S.scale,
      echoDelay: S.echoDelay, echoFeedback: S.echoFeedback, echoOpacity: S.echoOpacity,
      conLength: S.conLength, conOpacity: S.conOpacity,
      cam: camera.position.toArray(), camTarget: controls.target.toArray(),
    };
    morphCache.clear(); morphPair = '';
    savePresetsLocal();
    renderPresetThumbs();
  }
  function recallPreset(slot) {
    const p = presets[slot]; if (!p) return;
    const prevColors = colorB.slice();
    if (p.colors) S.colors = p.colors.slice();
    if (p.nColors != null) S.nColors = p.nColors;
    if (p.areaSeed != null) S.areaSeed = p.areaSeed;
    if (p.shadeSeed != null) S.shadeSeed = p.shadeSeed;
    if (p.shadeRange != null) S.shadeRange = p.shadeRange;
    if (p.hueDrift != null) S.hueDrift = p.hueDrift;
    if (p.bg != null) S.bg = p.bg;
    if (p.lineColor != null) S.lineColor = p.lineColor;
    if (p.lineOpacity != null) S.lineOpacity = p.lineOpacity;
    if (p.draftColor != null) S.draftColor = p.draftColor;
    if (p.lines != null) S.lines = p.lines;
    if (p.shading != null) S.shading = p.shading;
    if (p.rotSpeed != null) S.rotSpeed = p.rotSpeed;
    if (p.scale != null) S.scale = p.scale;
    if (p.echoDelay != null) S.echoDelay = p.echoDelay;
    if (p.echoFeedback != null) S.echoFeedback = p.echoFeedback;
    if (p.echoOpacity != null) S.echoOpacity = p.echoOpacity;
    if (p.conLength != null) S.conLength = p.conLength;
    if (p.conOpacity != null) S.conOpacity = p.conOpacity;
    if (presetCam && p.cam) { camera.position.fromArray(p.cam); if (p.camTarget) controls.target.fromArray(p.camTarget); controls.update(); }
    assignAreas(); rollShades();
    colorA = prevColors; colorB = S.colors.slice(0, Math.min(MAXC, S.nColors));
    setColors(colorA, colorB); mixT = 0;
    applyLook(); syncUI();
  }
  function renderPresetThumbs() {
    const pg = body.querySelector('.preset-grid'); if (!pg) return;
    for (let i = 0; i < NSLOTS; i++) {
      const slot = pg.children[i]; if (!slot) continue;
      const p = presets[i];
      if (p) {
        slot.classList.add('filled');
        slot.textContent = '';
        const cv = document.createElement('canvas'); cv.width=60; cv.height=32;
        const ctx = cv.getContext('2d');
        const nC = Math.min(MAXC, p.nColors || 7);
        for (let j = 0; j < nC; j++) {
          ctx.fillStyle = p.colors[j] || '#888';
          ctx.fillRect(j*(60/nC),0,60/nC,32);
        }
        slot.appendChild(cv);
      } else {
        slot.classList.remove('filled');
        slot.textContent = i+1;
      }
    }
  }

  // ── Audio ─────────────────────────────────────────────────────────────────
  function xhrLoad(url) {
    return new Promise((res, rej) => {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', url);
      xhr.responseType = 'arraybuffer';
      xhr.onload = () => res(xhr.response);
      xhr.onerror = () => rej(new Error('XHR error'));
      xhr.send();
    });
  }

  async function prefetchAudio(url) {
    try { aBuf_raw = await xhrLoad(url); } catch(e) { console.warn('[coloursplash] audio prefetch error', e); }
  }

  async function decodeAndStart() {
    if (!actx || !aBuf_raw) return;
    try {
      abuf = await actx.decodeAudioData(aBuf_raw.slice(0));
      startAudio();
    } catch(e) { console.warn('[coloursplash] decode error', e); }
  }

  function startAudio() {
    if (!abuf || !actx) return;
    stopAudio();
    if (!analyser) {
      analyser = actx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0;
      analyser.connect(actx.destination);
      fdata = new Uint8Array(analyser.frequencyBinCount);
    }
    asrc = actx.createBufferSource();
    asrc.buffer = abuf;
    asrc.loop = true;
    asrc.connect(analyser);
    asrc.start();
    aPlaying = true;
    document.dispatchEvent(new CustomEvent('do93-stop-audio', { detail: root }));
    root.classList.add('cs-active');
    syncPlayBtn();
  }

  function stopAudio() {
    if (asrc) { try { asrc.onended = null; asrc.stop(); } catch(e){} asrc.disconnect(); asrc = null; }
    aPlaying = false;
    syncPlayBtn();
  }

  function readBass() {
    if (!analyser || !aPlaying || !fdata) return 0;
    analyser.getByteFrequencyData(fdata);
    const hz = actx.sampleRate / analyser.fftSize;
    const top = Math.max(2, Math.round(150 / hz));
    let s = 0; for (let i = 1; i <= top; i++) s += fdata[i];
    return s / top / 255;
  }

  function routeEnv(key, bass, dt) {
    const r = AUD[key];
    const g = Math.max(0, (bass - r.thr) / Math.max(0.01, 1 - r.thr));
    const rel = lerp(0.8, 0.005, Math.pow(r.resp ?? 0.5, 0.6));
    const e = envState[key];
    envState[key] = g > e ? g : e + (g - e) * (1 - Math.exp(-dt / rel));
    return envState[key];
  }

  function morphDirStep(step) {
    const nF = filled().length;
    if (AUD.morphDir === 'fwd') morphTarget += step;
    else if (AUD.morphDir === 'bwd') morphTarget -= step;
    else {
      morphTarget += step * pingDir;
      if (morphTarget >= nF - 1) { morphTarget = nF - 1; pingDir = -1; }
      if (morphTarget <= 0) { morphTarget = 0; pingDir = 1; }
    }
    morphActive = true;
  }

  function audioHits(bass, now) {
    const fire = (key, fn) => {
      const r = AUD[key]; if (r.amt <= 0) return;
      if (bass >= r.thr && bassPrev < r.thr && now - (lastHit[key] || 0) > AUD.minGap) {
        lastHit[key] = now; fn(r.amt);
      }
    };
    const morphing = (AUD.envMorph.amt > 0 || AUD.hitMorph.amt > 0) && filled().length >= 2;
    if (filled().length >= 2) fire('hitMorph', a => morphDirStep(a));
    if (!morphing) fire('hitRotate', a => rotateColors(Math.max(1, Math.round(a))));
    if (!morphing) fire('hitShades', a => { if (Math.random() < a) shuffleShades(); });
    fire('hitShift', a => shiftFaces(a));
  }

  function rotateColors(steps) {
    const nC = Math.max(1, Math.min(MAXC, S.nColors));
    colorAssign = colorAssign.map(ci => ((ci + Math.round(steps)) % nC + nC) % nC);
    colorA = colorB.slice(); colorB = S.colors.slice(0, nC);
    setColors(colorA, colorB); mixT = 0; scheduleRaf();
  }

  function shuffleShades() {
    S.shadeSeed = (Math.random() * 1e9) | 0;
    rollShades();
    colorA = colorB.slice(); setColors(colorA, colorA); scheduleRaf();
  }

  function shiftFaces(n) {
    if (!faceGroups.length) return;
    const nC = Math.max(1, Math.min(MAXC, S.nColors));
    const count = Math.max(1, Math.round(n));
    for (let i = 0; i < count; i++) {
      const fi = Math.floor(Math.random() * faceGroups.length);
      colorAssign[fi] = Math.floor(Math.random() * nC);
      shadeAssign[fi] = (Math.random() * 2 - 1) * S.shadeRange;
    }
    colorA = colorB.slice(); setColors(colorA, colorA); scheduleRaf();
  }

  // ── Morph helpers ─────────────────────────────────────────────────────────
  function computePresetFaceColors(preset) {
    if (!faceGroups.length || !preset) return null;
    const savedColorAssign = colorAssign.slice();
    const savedShadeAssign = shadeAssign.slice();
    const savedColors = S.colors.slice();
    const savedNColors = S.nColors, savedAreaSeed = S.areaSeed, savedShadeSeed = S.shadeSeed;
    if (preset.colors) S.colors = preset.colors.slice();
    if (preset.nColors != null) S.nColors = preset.nColors;
    if (preset.areaSeed != null) S.areaSeed = preset.areaSeed;
    if (preset.shadeSeed != null) S.shadeSeed = preset.shadeSeed;
    assignAreas(); rollShades();
    const nF = faceGroups.length;
    const buf = new Float32Array(nF * 3);
    for (let fi = 0; fi < nF; fi++) {
      const [r, g, b] = hexToRgb01(faceHexAt(fi, S.colors));
      buf[fi*3] = r; buf[fi*3+1] = g; buf[fi*3+2] = b;
    }
    colorAssign = savedColorAssign; shadeAssign = savedShadeAssign;
    S.colors = savedColors; S.nColors = savedNColors;
    S.areaSeed = savedAreaSeed; S.shadeSeed = savedShadeSeed;
    return buf;
  }

  function writePresetToAttr(attrName, faceBuf) {
    if (!meshGeo || !faceBuf) return;
    const idx = meshGeo.index ? meshGeo.index.array : null;
    const tCount = idx ? idx.length/3 : meshGeo.attributes.position.count/3;
    const nV = meshGeo.attributes.position.count;
    let attr = meshGeo.attributes[attrName];
    if (!attr) { attr = new THREE.BufferAttribute(new Float32Array(nV*3), 3); meshGeo.setAttribute(attrName, attr); }
    const triToFace = new Int32Array(tCount);
    faceGroups.forEach((g, fi) => { for (const t of g.tris) triToFace[t] = fi; });
    for (let t = 0; t < tCount; t++) {
      const fi = triToFace[t];
      const r = faceBuf[fi*3], g = faceBuf[fi*3+1], b = faceBuf[fi*3+2];
      for (let v = 0; v < 3; v++) {
        const vi = idx ? idx[t*3+v] : t*3+v;
        attr.setXYZ(vi, r, g, b);
      }
    }
    attr.needsUpdate = true;
  }

  function applyMorph(pos) {
    const f = filled();
    if (f.length < 2 || !meshGeo) return;
    const n = f.length, p = ((pos % n) + n) % n;
    const i0 = Math.floor(p), i1 = (i0 + 1) % n, t = p - i0;
    const A = presets[f[i0]], B = presets[f[i1]];
    const pairKey = f[i0] + '>' + f[i1];
    if (pairKey !== morphPair) {
      let bufA = morphCache.get(f[i0]); if (!bufA) { bufA = computePresetFaceColors(A); morphCache.set(f[i0], bufA); }
      let bufB = morphCache.get(f[i1]); if (!bufB) { bufB = computePresetFaceColors(B); morphCache.set(f[i1], bufB); }
      writePresetToAttr('aColA', bufA); writePresetToAttr('aColB', bufB);
      morphPair = pairKey;
    }
    meshMat.uniforms.uMix.value = t;
    for (const k of ['shading','lineOpacity','rotSpeed','scale','echoDelay','echoFeedback','echoOpacity','conLength','conOpacity']) {
      if (A[k] !== undefined && B[k] !== undefined) S[k] = lerp(A[k], B[k], t);
    }
    if (A.bg && B.bg) S.bg = lerpHex(A.bg, B.bg, t);
    if (A.lineColor && B.lineColor) S.lineColor = lerpHex(A.lineColor, B.lineColor, t);
    if (A.draftColor && B.draftColor) S.draftColor = lerpHex(A.draftColor, B.draftColor, t);
    if (presetCam && A.cam && B.cam) {
      camera.position.fromArray(A.cam.map((v, i2) => lerp(v, B.cam[i2], t)));
      if (A.camTarget && B.camTarget) controls.target.fromArray(A.camTarget.map((v, i2) => lerp(v, B.camTarget[i2], t)));
    }
    applyLook();
  }

  document.addEventListener('do93-stop-audio', e => { if (e.detail !== root) stopAudio(); });

  root.addEventListener('cs-start-audio', e => {
    const ctx = e.detail;
    if (ctx) {
      actx = ctx;
      if (ctx.state === 'suspended') ctx.resume().catch(()=>{});
    } else {
      actx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (abuf) { startAudio(); }
    else if (aBuf_raw) { decodeAndStart(); }
    else if (opts.audioUrl) { prefetchAudio(opts.audioUrl).then(decodeAndStart); }
  });

  // ── RAF loop ──────────────────────────────────────────────────────────────
  function scheduleRaf() {
    if (!rafId && inView && !tabHidden) rafId = requestAnimationFrame(raf);
  }

  function raf(t) {
    rafId = null;
    if (!inView || tabHidden) return;
    rafId = requestAnimationFrame(raf);
    const dt = lastT ? Math.min((t - lastT) / 1000, 0.1) : 0.016;
    lastT = t;

    // FPS
    fpsN++; fpsT += dt;
    if (fpsT >= 0.5) { fps = Math.round(fpsN/fpsT); fpsN=0; fpsT=0; const f=W('cs-st-fps'); if(f)f.textContent=fps; }

    // Audio
    const bass = readBass();
    if (aPlaying) audioHits(bass, t);
    bassPrev = bass;

    // Env routes
    const eScale = routeEnv('envScale', bass, dt);
    const eMorph = routeEnv('envMorph', bass, dt);
    const eEcho  = routeEnv('envEcho',  bass, dt);

    // Scale modulation
    if (pivot && meshObj) {
      const baseScale = S.scale;
      pivot.scale.setScalar(baseScale * (1 + (AUD.envScale.amt > 0 ? eScale * AUD.envScale.amt * 0.5 : 0)));
    }

    // Env morph drive
    const nF = filled().length;
    if (aPlaying && AUD.envMorph.amt > 0 && nF >= 2) morphDirStep(eMorph * AUD.envMorph.amt * dt);

    // Morph position chase
    if (morphActive && nF >= 2) {
      const kl = AUD.morphLag < 0.01 ? 1 : 1 - Math.exp(-dt / AUD.morphLag);
      const prev = morphPos;
      morphPos = lerp(morphPos, morphTarget, kl);
      if (Math.abs(morphPos - prev) > 1e-5) applyMorph(morphPos);
    }

    // Auto-rotate
    if (S.autoRotate && pivot) pivot.rotation.y += S.rotSpeed * dt;

    // Color shift (time-based, only when not morphing)
    if (!morphActive && S.changeTime > 0) {
      mixT += dt / S.changeTime;
      if (mixT >= 1) { mixT=0; triggerColorShift(); }
      else meshMat.uniforms.uMix.value = Math.min(1, mixT);
    }
    if (S.shiftRate > 0) {
      shiftAcc += dt * S.shiftRate;
      if (shiftAcc >= 1) { shiftAcc=0; rollShades(); colorA=colorB.slice(); setColors(colorA,colorA); }
    }

    // Echo with env-driven delay stretch
    if (meshObj) tickEcho(dt, 1 + (AUD.envEcho.amt > 0 ? eEcho * AUD.envEcho.amt : 0));

    controls.update();
    renderer.render(scene, camera);
  }

  // IntersectionObserver: pause RAF when out of view
  new IntersectionObserver(entries => {
    for (const e of entries) inView = e.isIntersecting;
    if (inView) scheduleRaf();
    else { if (rafId) { cancelAnimationFrame(rafId); rafId=null; } }
  }, { threshold: 0.01 }).observe(root);

  document.addEventListener('visibilitychange', () => {
    tabHidden = document.hidden;
    if (!tabHidden && inView) scheduleRaf();
    else if (tabHidden && rafId) { cancelAnimationFrame(rafId); rafId=null; }
  });

  // ── Raycaster / shape editing ─────────────────────────────────────────────
  const raycaster = new THREE.Raycaster();
  let dragStart = null, dragFaceIdx = -1;

  renderer.domElement.addEventListener('pointerdown', e => {
    if (!consoleOpen) return; // Shift+drag only while console open
    if (!e.shiftKey || !meshObj || e.button !== 0) return;
    e.preventDefault();
    const rect = renderer.domElement.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera({ x, y }, camera);
    const hits = raycaster.intersectObject(meshObj);
    if (!hits.length) return;
    dragStart = { x: e.clientX, y: e.clientY };
    // Find face group
    const fi = hits[0].face ? Math.floor(hits[0].face.a / 3) : -1;
    if (fi >= 0 && fi < faceGroups.length) {
      if (selectedFaces.has(fi)) selectedFaces.delete(fi);
      else selectedFaces.add(fi);
      updateSelAttr();
      const ss = W('cs-st-sel'); if(ss) ss.textContent = selectedFaces.size;
      scheduleRaf();
    }
    renderer.domElement.setPointerCapture(e.pointerId);
  });

  // ── Console toggle ────────────────────────────────────────────────────────
  function toggleConsole() {
    consoleOpen = !consoleOpen;
    const con = W('cs-console'); if(con) con.classList.toggle('cs-open', consoleOpen);
    const tab = W('cs-sb-tab'); if(tab) tab.textContent = consoleOpen ? '▶' : '◀';
    scheduleRaf();
  }

  const sbTab = W('cs-sb-tab');
  if (sbTab) sbTab.addEventListener('click', toggleConsole);
  document.addEventListener('cs-toggle-console', e => {
    // Only toggle if this zone is most in view — handled externally
    toggleConsole();
  });

  // ── Keyboard shortcuts ────────────────────────────────────────────────────
  document.addEventListener('keydown', e => {
    if (!inView) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === 'Escape' && selectedFaces.size) {
      selectedFaces.clear(); updateSelAttr(); scheduleRaf();
    }
    if (e.key === 'Delete' && selectedFaces.size && consoleOpen) {
      // Re-assign selected faces to a random colour slot
      for (const fi of selectedFaces) colorAssign[fi] = Math.floor(Math.random()*Math.min(MAXC,S.nColors));
      selectedFaces.clear();
      colorA = colorB.slice();
      setColors(colorA, colorA);
      updateSelAttr();
      scheduleRaf();
    }
  });

  // ── Drop / file input ─────────────────────────────────────────────────────
  root.addEventListener('dragover', e => { e.preventDefault(); W('cs-drop-overlay').classList.add('active'); });
  root.addEventListener('dragleave', e => { if (!root.contains(e.relatedTarget)) W('cs-drop-overlay').classList.remove('active'); });
  root.addEventListener('drop', e => {
    e.preventDefault();
    W('cs-drop-overlay').classList.remove('active');
    for (const file of e.dataTransfer.files) handleFile(file);
  });

  function handleFile(file) {
    const name = file.name.toLowerCase();
    if (name.match(/\.(glb|gltf|obj)$/)) {
      const url = URL.createObjectURL(file);
      setMesh(url, file.name);
    } else if (name.match(/\.(mp3|wav|ogg|m4a|aif|aiff)$/)) {
      const reader = new FileReader();
      reader.onload = async ev => {
        aBuf_raw = ev.target.result;
        abuf = null; // force re-decode
        if (actx) decodeAndStart();
      };
      reader.readAsArrayBuffer(file);
    }
  }

  W('cs-file-input').addEventListener('change', e => {
    for (const f of e.target.files) handleFile(f);
    e.target.value = '';
  });

  // ── Sync play button ──────────────────────────────────────────────────────
  function syncPlayBtn() {
    const btn = body.querySelector('[data-cs-play]');
    if (btn) btn.textContent = aPlaying ? 'Stop' : 'Play';
  }

  // ── UI builder ────────────────────────────────────────────────────────────
  function section(title, children, key) {
    const sec = document.createElement('div');
    sec.className = 'cs-sec';
    // restore collapse state
    let secStates = {};
    try { secStates = JSON.parse(localStorage.getItem(SEC_KEY)||'{}'); } catch(e) {}
    if (secStates[key] === true) sec.classList.add('collapsed');
    const hdr = document.createElement('div');
    hdr.className = 'cs-hdr';
    hdr.innerHTML = `<span>${title}</span><span class="cs-toggle-arrow">${sec.classList.contains('collapsed')?'▸':'▾'}</span>`;
    hdr.addEventListener('click', () => {
      sec.classList.toggle('collapsed');
      hdr.querySelector('.cs-toggle-arrow').textContent = sec.classList.contains('collapsed') ? '▸' : '▾';
      let ss = {}; try { ss = JSON.parse(localStorage.getItem(SEC_KEY)||'{}'); } catch(e) {}
      ss[key] = sec.classList.contains('collapsed');
      try { localStorage.setItem(SEC_KEY, JSON.stringify(ss)); } catch(e) {}
    });
    sec.appendChild(hdr);
    const bd = document.createElement('div'); bd.className = 'cs-body';
    for (const c of children) bd.appendChild(c);
    sec.appendChild(bd);
    return sec;
  }

  function row(label, ctrl) {
    const r = document.createElement('div'); r.className = 'c-row';
    const l = document.createElement('span'); l.className = 'c-lbl'; l.textContent = label;
    r.appendChild(l); r.appendChild(ctrl);
    return r;
  }

  function slider(label, key, min, max, step, fmt) {
    const wrap2 = document.createElement('div'); wrap2.className = 'c-row';
    const l = document.createElement('span'); l.className = 'c-lbl'; l.textContent = label;
    const sl = document.createElement('input'); sl.type = 'range';
    sl.min=min; sl.max=max; sl.step=step; sl.value=S[key];
    const val = document.createElement('span'); val.className = 'c-val';
    val.textContent = fmt ? fmt(S[key]) : S[key];
    sl.oninput = () => {
      S[key] = parseFloat(sl.value);
      val.textContent = fmt ? fmt(S[key]) : sl.value;
      if (['shading','changeTime','shiftRate','falloff'].includes(key)) meshMat.uniforms.uShade.value = S.shading;
      if (key==='areaSeed'||key==='nColors'||key==='falloff') { assignAreas(); colorA=colorB=S.colors.slice(0,S.nColors); setColors(colorA,colorA); }
      if (key==='shadeSeed'||key==='shadeRange') { rollShades(); colorA=colorB=S.colors.slice(0,S.nColors); setColors(colorA,colorA); }
      if (key==='scale') pivot.scale.setScalar(S.scale);
      if (key==='lineOpacity' && linesObj) { linesObj.material.opacity=S.lineOpacity; linesObj.material.needsUpdate=true; }
      if (key==='conCount'||key==='conLength'||key==='conSeed'||key==='conOpacity'||key==='conMarks') rebuildConstruction();
      scheduleRaf();
    };
    sl.setAttribute('data-cs-key', key);
    wrap2.appendChild(l); wrap2.appendChild(sl); wrap2.appendChild(val);
    return wrap2;
  }

  function toggleBtn(label, key, onLabel, offLabel) {
    const btn = document.createElement('button'); btn.className = 'toggle-btn' + (S[key]?' on':'');
    btn.textContent = S[key] ? (onLabel||'On') : (offLabel||'Off');
    btn.setAttribute('data-cs-toggle', key);
    btn.addEventListener('click', () => {
      S[key] = !S[key];
      btn.classList.toggle('on', S[key]);
      btn.textContent = S[key] ? (onLabel||'On') : (offLabel||'Off');
      if (key==='lines') rebuildLines();
      if (key==='echoOn') clearEcho();
      if (key==='conOn') rebuildConstruction();
      if (key==='autoRotate' && !S.autoRotate) {}
      scheduleRaf();
    });
    return row(label, btn);
  }

  function btns(label, choices, key) {
    const gr = document.createElement('div'); gr.className = 'btn-row';
    for (const [lbl, val] of choices) {
      const b = document.createElement('button'); b.className = 'toggle-btn' + (S[key]===val?' on':'');
      b.textContent = lbl;
      b.addEventListener('click', () => {
        S[key] = val;
        gr.querySelectorAll('.toggle-btn').forEach((bb,i) => bb.classList.toggle('on', choices[i][1]===val));
        if (key==='echoParts') clearEcho();
        scheduleRaf();
      });
      gr.appendChild(b);
    }
    return row(label, gr);
  }

  function selectRow(label, choices, key) {
    const sel = document.createElement('select');
    for (const [lbl, val] of choices) {
      const opt = document.createElement('option'); opt.value=val; opt.textContent=lbl;
      if (S[key]===val) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.addEventListener('change', () => {
      S[key] = sel.value;
      scheduleRaf();
    });
    return row(label, sel);
  }

  function swatch(hex, onChange) {
    const sw = document.createElement('div'); sw.className = 'c-swatch'; sw.style.background = hex;
    sw.addEventListener('click', () => {
      if (window.d93OpenCC) window.d93OpenCC(sw, hex, h => { onChange(h); });
    });
    return sw;
  }

  // ── Build UI sections ─────────────────────────────────────────────────────
  function buildUI() {
    body.innerHTML = '';

    // ─ Colours section
    const colorBody = [];

    // Palette swatches
    const baseRow = document.createElement('div'); baseRow.className = 'base-row';
    for (let i = 0; i < MAXC; i++) {
      const sw = document.createElement('div');
      sw.className = 'base-sw' + (i >= S.nColors ? ' off' : '');
      sw.style.background = S.colors[i] || '#888';
      sw.setAttribute('data-cs-sw', i);
      sw.addEventListener('click', () => {
        if (i >= S.nColors) return;
        if (window.d93OpenCC) window.d93OpenCC(sw, S.colors[i], h => {
          S.colors[i] = h; sw.style.background = h;
          colorA = colorB.slice(); colorB = S.colors.slice(0,S.nColors);
          setColors(colorA, colorB); mixT=0; scheduleRaf();
        });
      });
      baseRow.appendChild(sw);
    }
    colorBody.push(baseRow);
    colorBody.push(slider('N Colours','nColors',1,MAXC,1,v=>Math.round(v)));
    colorBody.push(slider('Area Seed','areaSeed',1,999,1,v=>Math.round(v)));
    colorBody.push(slider('Shade Seed','shadeSeed',1,999,1,v=>Math.round(v)));
    colorBody.push(slider('Shade Range','shadeRange',0,1,0.01,v=>v.toFixed(2)));
    colorBody.push(slider('Hue Drift','hueDrift',0,1,0.01,v=>v.toFixed(2)));
    colorBody.push(slider('Edge Mix','edgeMix',0,1,0.01,v=>v.toFixed(2)));
    colorBody.push(slider('Falloff','falloff',0,1,0.01,v=>v.toFixed(2)));
    colorBody.push(slider('Change Time','changeTime',0.1,10,0.1,v=>v.toFixed(1)+'s'));
    colorBody.push(slider('Shift Rate','shiftRate',0,5,0.05,v=>v.toFixed(2)));

    // Line colour + bg colour
    const lineRow = document.createElement('div'); lineRow.className = 'c-row';
    const lbl1 = document.createElement('span'); lbl1.className='c-lbl'; lbl1.textContent='Line / BG';
    const lsw = swatch(S.lineColor, h => { S.lineColor=h; if(linesObj){linesObj.material.color.set(h);linesObj.material.needsUpdate=true;} scheduleRaf(); });
    const bgsw = swatch(S.bg, h => { S.bg=h; applyLook(); });
    lineRow.appendChild(lbl1); lineRow.appendChild(lsw); lineRow.appendChild(bgsw);
    colorBody.push(lineRow);
    colorBody.push(slider('Line Opacity','lineOpacity',0,1,0.01,v=>v.toFixed(2)));
    colorBody.push(slider('Shading','shading',0,1,0.01,v=>v.toFixed(2)));
    colorBody.push(toggleBtn('Lines','lines','Show','Hide'));

    body.appendChild(section('Colour', colorBody, 'colour'));

    // ─ Rotate section
    const rotBody = [];
    rotBody.push(toggleBtn('Auto-rotate','autoRotate','On','Off'));
    rotBody.push(slider('Speed','rotSpeed',0,2,0.01,v=>v.toFixed(2)));
    rotBody.push(slider('Scale','scale',0.1,3,0.01,v=>v.toFixed(2)));

    // Reset camera
    const resetBtn = document.createElement('button'); resetBtn.className='toggle-btn'; resetBtn.textContent='Reset Camera';
    resetBtn.addEventListener('click',()=>{ camera.position.set(0,0,3.4); controls.target.set(0,0,0); controls.update(); scheduleRaf(); });
    rotBody.push(row('Camera', resetBtn));

    body.appendChild(section('View', rotBody, 'view'));

    // ─ Echo section
    const echoBody = [];
    echoBody.push(toggleBtn('Echo','echoOn','On','Off'));
    echoBody.push(slider('Taps','echoTaps',1,16,1,v=>Math.round(v)));
    echoBody.push(slider('Delay','echoDelay',0.02,1,0.01,v=>v.toFixed(2)+'s'));
    echoBody.push(slider('Feedback','echoFeedback',0,1,0.01,v=>v.toFixed(2)));
    echoBody.push(slider('Opacity','echoOpacity',0,1,0.01,v=>v.toFixed(2)));
    echoBody.push(btns('Parts',[['All','all'],['Lines','lines'],['Mesh','mesh']],'echoParts'));

    body.appendChild(section('Echo', echoBody, 'echo'));

    // ─ Construction lines section
    const conBody = [];
    conBody.push(toggleBtn('Guides','conOn','On','Off'));
    conBody.push(slider('Count','conCount',1,24,1,v=>Math.round(v)));
    conBody.push(slider('Length','conLength',0.5,8,0.1,v=>v.toFixed(1)));
    conBody.push(slider('Seed','conSeed',1,999,1,v=>Math.round(v)));
    conBody.push(slider('Opacity','conOpacity',0,1,0.01,v=>v.toFixed(2)));
    conBody.push(toggleBtn('Markers','conMarks','On','Off'));
    const draftRow = document.createElement('div'); draftRow.className='c-row';
    const dlbl = document.createElement('span'); dlbl.className='c-lbl'; dlbl.textContent='Draft Colour';
    const dsw = swatch(S.draftColor, h => { S.draftColor=h; if(conObj){conObj.material.color.set(h); conObj.material.needsUpdate=true;} scheduleRaf(); });
    draftRow.appendChild(dlbl); draftRow.appendChild(dsw);
    conBody.push(draftRow);

    body.appendChild(section('Construction', conBody, 'construction'));

    // ─ Audio section
    const audBody = [];
    const audDrop = document.createElement('div'); audDrop.className='audio-drop'; audDrop.textContent='Drop audio file';
    audDrop.addEventListener('click', () => W('cs-file-input').click());
    audBody.push(audDrop);

    const playBtn = document.createElement('button'); playBtn.className='toggle-btn'; playBtn.textContent=aPlaying?'Stop':'Play';
    playBtn.setAttribute('data-cs-play','1');
    playBtn.addEventListener('click',()=>{
      if (aPlaying) stopAudio();
      else {
        if (!actx) actx = new (window.AudioContext||window.webkitAudioContext)();
        if (abuf) startAudio();
        else if (aBuf_raw) decodeAndStart();
      }
    });
    audBody.push(row('Playback', playBtn));

    // Audio route helper: creates THR + AMT sliders (+ RESP if respUsed)
    function makeRoute(parent, key, label, amtMax, amtStep, amtFmt, thrUsed=true, respUsed=false) {
      const sec2 = document.createElement('div'); sec2.className='c-row'; sec2.style.flexWrap='wrap';
      const lbl2 = document.createElement('span'); lbl2.className='c-lbl'; lbl2.style.width='100%'; lbl2.textContent=label;
      sec2.appendChild(lbl2);
      const mkSl = (caption, get, set, min2, max2, step2, fmt2) => {
        const wrap2 = document.createElement('div'); wrap2.className='c-row'; wrap2.style.paddingLeft='8px';
        const l3 = document.createElement('span'); l3.className='c-lbl'; l3.textContent=caption; l3.style.minWidth='36px';
        const sl2 = document.createElement('input'); sl2.type='range'; sl2.min=min2; sl2.max=max2; sl2.step=step2; sl2.value=get();
        const v2 = document.createElement('span'); v2.className='c-val'; v2.textContent=fmt2(parseFloat(sl2.value));
        sl2.oninput = () => { set(parseFloat(sl2.value)); v2.textContent=fmt2(parseFloat(sl2.value)); };
        wrap2.appendChild(l3); wrap2.appendChild(sl2); wrap2.appendChild(v2); sec2.appendChild(wrap2);
      };
      const r = AUD[key];
      if (thrUsed) mkSl('thr', ()=>r.thr, v=>{r.thr=v;}, 0, 1, 0.01, v=>v.toFixed(2));
      mkSl('amt', ()=>r.amt, v=>{r.amt=v;}, 0, amtMax, amtStep, amtFmt);
      if (respUsed) mkSl('resp', ()=>r.resp??0.5, v=>{r.resp=v;}, 0, 1, 0.01, v=>v.toFixed(2));
      parent.appendChild(sec2);
    }

    const rb = document.createElement('div');
    makeRoute(rb, 'hitRotate', 'Bass hit → rotate colours (steps)', 4, 1, v=>v<0.5?'off':Math.round(v).toString());
    makeRoute(rb, 'hitShades', 'Bass hit → shuffle shades (chance)', 1, 0.01, v=>v<=0?'off':(v*100).toFixed(0)+'%');
    makeRoute(rb, 'hitShift',  'Bass hit → face shifts (faces)', 40, 1, v=>v<0.5?'off':Math.round(v).toString());
    makeRoute(rb, 'hitMorph',  'Bass hit → preset morph jump (presets)', 4, 0.05, v=>v<=0?'off':v.toFixed(2));
    makeRoute(rb, 'envScale',  'Bass level → scale', 1, 0.01, v=>v<=0?'off':v.toFixed(2), true, true);
    makeRoute(rb, 'envMorph',  'Bass level → morph speed (presets/s)', 20, 0.05, v=>v<=0?'off':v.toFixed(2), true, true);
    makeRoute(rb, 'envEcho',   'Bass level → echo delay stretch', 4, 0.01, v=>v<=0?'off':v.toFixed(2), true, true);

    // minGap, morphDir, morphLag
    const mgRow = document.createElement('div'); mgRow.className='c-row';
    const mgL = document.createElement('span'); mgL.className='c-lbl'; mgL.textContent='Min gap';
    const mgSl = document.createElement('input'); mgSl.type='range'; mgSl.min=10; mgSl.max=1000; mgSl.step=5; mgSl.value=AUD.minGap;
    const mgV = document.createElement('span'); mgV.className='c-val'; mgV.textContent=AUD.minGap+'ms';
    mgSl.oninput = () => { AUD.minGap=parseFloat(mgSl.value); mgV.textContent=AUD.minGap+'ms'; };
    mgRow.appendChild(mgL); mgRow.appendChild(mgSl); mgRow.appendChild(mgV); rb.appendChild(mgRow);

    const mdRow = document.createElement('div'); mdRow.className='c-row';
    const mdL = document.createElement('span'); mdL.className='c-lbl'; mdL.textContent='Morph dir';
    const mdSel = document.createElement('select');
    [['Forward','fwd'],['Backward','bwd'],['Ping-pong','ping']].forEach(([n,v])=>{
      const o=document.createElement('option'); o.value=v; o.textContent=n; if(AUD.morphDir===v)o.selected=true; mdSel.appendChild(o);
    });
    mdSel.onchange = () => { AUD.morphDir=mdSel.value; };
    mdRow.appendChild(mdL); mdRow.appendChild(mdSel); rb.appendChild(mdRow);

    const mlRow = document.createElement('div'); mlRow.className='c-row';
    const mlL = document.createElement('span'); mlL.className='c-lbl'; mlL.textContent='Morph lag';
    const mlSl = document.createElement('input'); mlSl.type='range'; mlSl.min=0; mlSl.max=3; mlSl.step=0.05; mlSl.value=AUD.morphLag;
    const mlV = document.createElement('span'); mlV.className='c-val'; mlV.textContent=AUD.morphLag.toFixed(2)+'s';
    mlSl.oninput = () => { AUD.morphLag=parseFloat(mlSl.value); mlV.textContent=AUD.morphLag.toFixed(2)+'s'; };
    mlRow.appendChild(mlL); mlRow.appendChild(mlSl); mlRow.appendChild(mlV); rb.appendChild(mlRow);

    audBody.push(rb);
    body.appendChild(section('Audio', audBody, 'audio'));

    // ─ Presets section
    const presBody = [];
    const pg = document.createElement('div'); pg.className='preset-grid';
    for (let i = 0; i < NSLOTS; i++) {
      const slot = document.createElement('div'); slot.className='preset-slot'; slot.textContent=i+1;
      (function(si){
        slot.addEventListener('click', e => {
          if (e.shiftKey || e.metaKey) capturePreset(si);
          else recallPreset(si);
        });
        slot.title = `Slot ${si+1} — click: recall, Shift+click: save`;
      })(i);
      pg.appendChild(slot);
    }
    presBody.push(pg);
    renderPresetThumbs();
    const pLabel = document.createElement('div');
    pLabel.style.cssText='font-size:8px;color:#777;margin-top:2px;';
    pLabel.textContent='Click = recall · Shift+click = save';
    presBody.push(pLabel);

    // Preset Camera toggle
    const pcBtn = document.createElement('button');
    pcBtn.className = 'toggle-btn' + (presetCam ? ' on' : '');
    pcBtn.textContent = presetCam ? 'ON' : 'OFF';
    pcBtn.setAttribute('id', 'cs-pcam-btn');
    pcBtn.addEventListener('click', () => {
      presetCam = !presetCam;
      pcBtn.classList.toggle('on', presetCam);
      pcBtn.textContent = presetCam ? 'ON' : 'OFF';
      try { localStorage.setItem('do93.scroll.cs.presetCam', presetCam ? '1' : '0'); } catch(e) {}
    });
    const pcRow = document.createElement('div'); pcRow.className='c-row';
    const pcLbl = document.createElement('span'); pcLbl.className='c-lbl'; pcLbl.textContent='Camera';
    pcRow.appendChild(pcLbl); pcRow.appendChild(pcBtn);
    presBody.push(pcRow);

    // Export/import
    const expBtn = document.createElement('button'); expBtn.className='toggle-btn'; expBtn.textContent='Export';
    expBtn.addEventListener('click',()=>{
      const blob=new Blob([JSON.stringify(presets,null,2)],{type:'application/json'});
      const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='cs-presets.json'; a.click();
    });
    const impBtn = document.createElement('button'); impBtn.className='toggle-btn'; impBtn.textContent='Import';
    impBtn.addEventListener('click',()=>W('cs-preset-input').click());
    W('cs-preset-input').addEventListener('change',e=>{
      const f=e.target.files[0]; if(!f)return;
      const r=new FileReader(); r.onload=ev=>{
        try{const d=JSON.parse(ev.target.result);for(let i=0;i<Math.min(d.length,NSLOTS);i++)presets[i]=d[i];savePresetsLocal();renderPresetThumbs();}catch(ex){}
      }; r.readAsText(f); e.target.value='';
    });
    const gr = document.createElement('div'); gr.className='btn-row';
    gr.appendChild(expBtn); gr.appendChild(impBtn);
    presBody.push(gr);

    body.appendChild(section('Presets', presBody, 'presets'));

    // ─ Mesh section
    const meshBody = [];
    const meshBtn = document.createElement('button'); meshBtn.className='toggle-btn'; meshBtn.textContent='Load GLB / OBJ';
    meshBtn.addEventListener('click',()=>W('cs-file-input').click());
    meshBody.push(row('File', meshBtn));
    body.appendChild(section('Mesh', meshBody, 'mesh'));
  }

  function syncUI() {
    // Update sliders
    body.querySelectorAll('[data-cs-key]').forEach(el2 => {
      const k = el2.getAttribute('data-cs-key');
      if (S[k] !== undefined) { el2.value = S[k]; const v = el2.nextSibling; if(v&&v.classList.contains('c-val')) v.textContent=S[k]; }
    });
    // Update toggles
    body.querySelectorAll('[data-cs-toggle]').forEach(btn => {
      const k = btn.getAttribute('data-cs-toggle');
      if (S[k] !== undefined) btn.classList.toggle('on', !!S[k]);
    });
    // Update swatches
    body.querySelectorAll('[data-cs-sw]').forEach(sw => {
      const i = parseInt(sw.getAttribute('data-cs-sw'));
      sw.style.background = S.colors[i] || '#888';
      sw.classList.toggle('off', i >= S.nColors);
    });
    scheduleRaf();
  }

  // ── Init sequence ──────────────────────────────────────────────────────────
  buildUI();
  loadPresetsLocal();

  // Apply background immediately so the zone isn't blank before mesh loads
  root.style.background = S.bg;
  root.dispatchEvent(new CustomEvent('plyp-bg', { bubbles:true, detail: S.bg }));

  // Load session JSON then mesh
  if (opts.sessionUrl) {
    try {
      const resp = await fetch(opts.sessionUrl);
      const json = await resp.json();
      await applySession(json);
      root.style.background = S.bg;
      root.dispatchEvent(new CustomEvent('plyp-bg', { bubbles:true, detail: S.bg }));
    } catch(e) { console.warn('[coloursplash] session load failed', e); }
  }

  if (opts.meshUrl) await setMesh(opts.meshUrl, 'coloursplash3.glb');

  // Pre-fetch audio (audio URL override over session.json)
  if (opts.audioUrl) prefetchAudio(opts.audioUrl);

  buildUI(); // rebuild after session applied
  renderPresetThumbs();
}
