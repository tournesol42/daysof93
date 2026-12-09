// scroll/coloursplash.js  v33
// 1:1 port of Coloursplash.html source (geometry, areas, OKLCH, echo, con, presets, morph, shape+undo, keys)
// Zone adaptations: transparent canvas, root bg + plyp-bg, CDN mesh/session/audio, shared AudioCtx, IntersectionObserver pause
// export mountColoursplash(root, opts)

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.186.0/build/three.module.js';
const ADDONS    = 'https://cdn.jsdelivr.net/npm/three@0.186/examples/jsm/';
const MAXC = 8, NSLOTS = 20;
const MAX_TAPS = 16, MAX_FTAPS = 12;
const CON_MAX = 40, CON_SEGS = 8000;

// ── BARCODE_PREVIEW (zone 3 preview: vertical bars over white bg) ─────────────
const BARCODE_PREVIEW = {
  // fader values (Tommy's Assemblage export, barcode mode, seed 679)
  pieces: 0.13, spread: 0.556, displace: 0.716, zoom: 0, opacity: 1,
  mono: 0, lines: 0.377, reveal: 0, bright: 0.5,
  // small-handle values
  bcGapVar: 0.634, bcDir: 0.484, bcSlit: 0, bcGuard: 0, bcHeight: 1,
  // visual
  seed: 679, border: 'black', borderWidth: 0.25,
  // box margins (fraction of zone dims)
  marginLR: 0.07, marginTB: 0.05,
  // re-cut bars on each glitch
  recutOnGlitch: true,
};

// ── OKLCH helpers (ported verbatim from source) ─────────────────────────────
function hexToOklch(hex) {
  hex = hex.replace('#','');
  const toL = c => { c /= 255; return c <= 0.04045 ? c/12.92 : Math.pow((c+0.055)/1.055, 2.4); };
  const r = toL(parseInt(hex.slice(0,2),16));
  const g = toL(parseInt(hex.slice(2,4),16));
  const b = toL(parseInt(hex.slice(4,6),16));
  const lc = Math.cbrt(0.4122214708*r+0.5363325363*g+0.0514459929*b);
  const mc = Math.cbrt(0.2119034982*r+0.6806995451*g+0.1073969566*b);
  const sc = Math.cbrt(0.0883024619*r+0.2817188376*g+0.6299787005*b);
  const L = 0.2104542553*lc+0.7936177850*mc-0.0040720468*sc;
  const A = 1.9779984951*lc-2.4285922050*mc+0.4505937099*sc;
  const B = -0.0259040371*lc+0.7827717662*mc-0.8068957660*sc;
  return [L, Math.hypot(A,B), Math.atan2(B,A)*180/Math.PI];
}

function oklchToLin(L, C, h) {
  for (let i = 0; i < 40; i++) {
    const a = C*Math.cos(h*Math.PI/180), b = C*Math.sin(h*Math.PI/180);
    const l = (L+0.3963377774*a+0.2158037573*b)**3;
    const m = (L-0.1055613458*a-0.0638541728*b)**3;
    const s = (L-0.0894841775*a-1.2914855480*b)**3;
    const R =  4.0767416621*l-3.3077115913*m+0.2309699292*s;
    const G = -1.2684380046*l+2.6097574011*m-0.3413193965*s;
    const B = -0.0041960863*l-0.7034186147*m+1.7076147010*s;
    if ((R>=-0.0001&&R<=1.0001&&G>=-0.0001&&G<=1.0001&&B>=-0.0001&&B<=1.0001)||C<=0.001)
      return [Math.max(0,Math.min(1,R)), Math.max(0,Math.min(1,G)), Math.max(0,Math.min(1,B))];
    C *= 0.92;
  }
  return [L, L, L];
}

export async function mountColoursplash(root, opts = {}) {

  // ── DOM ─────────────────────────────────────────────────────────────────────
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
    <div id="cs-hint" class="cs-hint">Tap to play · Z = console · Shift+drag = shape</div>
    <input type="file" id="cs-preset-input" accept=".json" style="display:none">
  `;
  const W = id => wrap.querySelector('#' + id);
  const body = W('cs-console-body');
  let consoleOpen = false;

  // ── Three.js imports ────────────────────────────────────────────────────────
  const THREE = await import(THREE_URL);
  const [
    { OrbitControls },
    { GLTFLoader },
    { DRACOLoader },
    { mergeGeometries },
  ] = await Promise.all([
    import(ADDONS + 'controls/OrbitControls.js'),
    import(ADDONS + 'loaders/GLTFLoader.js'),
    import(ADDONS + 'loaders/DRACOLoader.js'),
    import(ADDONS + 'utils/BufferGeometryUtils.js'),
  ]);

  // ── DEFAULTS ────────────────────────────────────────────────────────────────
  const DEFAULTS = {
    colors:['#3DAA5C','#E5505A','#F5C518','#F0B070','#F2A0AA','#A9A27E','#8FBF7A','#5B8DB8'],
    nColors:7, areaSeed:93, shadeSeed:7, shadeRange:0.5, hueDrift:0.25, edgeMix:0.12,
    rotate:0, changeTime:0.8, shiftRate:0, falloff:0.6, shading:0.25,
    lines:true, lineColor:'#1E1E1E', lineOpacity:0.7, bg:'#E9E5D8',
    autoRotate:true, rotSpeed:0.25, scale:1, draftColor:'#1E1E1E',
    echoOn:true, echoTaps:6, echoDelay:0.12, echoFeedback:0.75, echoOpacity:0.6, echoParts:'all',
    fEchoOn:false, fEchoTaps:4, fEchoDelay:0.15, fEchoFeedback:0.6, fEchoOpacity:0.5,
    fEchoParts:'random', fEchoAmount:0.3, fEchoSeed:5, fEchoColor:'past',
    conOn:true, conCount:8, conLength:3, conSeed:21, conOpacity:0.45, conMarks:true,
    spOn:false, spCount:7, spSize:1.8, spSeed:93, spOpacity:0.3,
  };
  const S = JSON.parse(JSON.stringify(DEFAULTS));

  // ── Renderer / scene / camera ────────────────────────────────────────────────
  const renderer = new THREE.WebGLRenderer({ antialias:true, alpha:true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(wrap.clientWidth||800, wrap.clientHeight||600);
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.style.cssText = 'display:block;position:absolute;inset:0;width:100%!important;height:100%!important;touch-action:pan-y;';
  wrap.insertBefore(renderer.domElement, wrap.firstChild);

  // Barcode overlay: 2D canvas above WebGL canvas, below hint/console
  const bcOverlay = document.createElement('canvas');
  bcOverlay.style.cssText = 'display:block;position:absolute;inset:0;width:100%!important;height:100%!important;pointer-events:none;z-index:1;';
  renderer.domElement.after(bcOverlay);
  const bcOctx = bcOverlay.getContext('2d');
  root.dispatchEvent(new CustomEvent('plyp-bg',{bubbles:true,detail:'#FFFFFF'}));

  const scene = new THREE.Scene();
  scene.background = null;

  const camera = new THREE.PerspectiveCamera(40, (wrap.clientWidth||1)/(wrap.clientHeight||1), 0.01, 100);
  camera.position.set(0, 0, 3.4);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enabled = false; // enabled only while console is open
  renderer.domElement.style.touchAction = 'pan-y'; // OrbitControls sets none; override back

  const pivot = new THREE.Group();
  scene.add(pivot);

  // ── Preview mode (before first tap) ─────────────────────────────────────────
  const GLITCH={minI:3,maxI:10,snapsMin:2,snapsMax:4,durMin:80,durMax:250,angMin:10,angMax:40};
  let _prevMode=true,_prevFade=0,_prevAxisT=0,_prevBg='#A5A5A5';
  const _prevQ=new THREE.Quaternion(),_prevV=new THREE.Vector3();
  const _prevCamP=new THREE.Vector3(),_prevCamT=new THREE.Vector3();
  let _prevLook=null,_sessBg='';
  const _sessCamP=new THREE.Vector3(),_sessCamT=new THREE.Vector3();
  let _glitchT=0,_glitchNext=GLITCH.minI+Math.random()*(GLITCH.maxI-GLITCH.minI);
  let _glitchActive=false,_glitchElapsed=0,_glitchN=0,_glitchInterval=0,_glitchFired=0;
  const _gQ=new THREE.Quaternion(),_gAx=new THREE.Vector3();

  function applyPreviewLook(look){
    _prevBg=look.bg||'#A5A5A5';
    recall(look);
    for(const k of ['spOn','spCount','spSize','spSeed','spOpacity'])
      if(look[k]!==undefined) S[k]=look[k];
    setCamPreset(look);
    _prevCamP.copy(camera.position);
    _prevCamT.copy(controls.target);
    root.dispatchEvent(new CustomEvent('plyp-bg',{bubbles:true,detail:bcOverlayActive?'#FFFFFF':_prevBg}));
  }

  function updateCameraForAspect() {
    const aspect = camera.aspect;
    const refHalfTanH = Math.tan(20 * Math.PI / 180);
    camera.fov = aspect < 1 ? 2*Math.atan(refHalfTanH/aspect)*180/Math.PI : 40;
    camera.updateProjectionMatrix();
  }

  new ResizeObserver(() => {
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (!w||!h) return;
    camera.aspect = w/h;
    updateCameraForAspect();
    renderer.setSize(w, h);
    if(bcOverlayActive) bcNeedsRegen=true;
    scheduleRaf();
  }).observe(wrap);

  // ── Material ─────────────────────────────────────────────────────────────────
  const uniforms = { uMix:{ value:0.0 }, uShade:{ value:0.25 } };
  const material = new THREE.ShaderMaterial({
    vertexShader:`
      attribute vec3 aColA; attribute vec3 aColB; attribute float aSel;
      varying vec3 vA; varying vec3 vB; varying float vSel; varying vec3 vN;
      void main(){vA=aColA;vB=aColB;vSel=aSel;vN=normalize(normalMatrix*normal);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`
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
    uniforms,
    side: THREE.DoubleSide,
  });
  const lineMat = new THREE.LineBasicMaterial({ color:S.lineColor, transparent:true, opacity:S.lineOpacity });
  const echoMat = new THREE.LineBasicMaterial({ vertexColors:true, transparent:true, depthWrite:false });
  const conMat  = new THREE.LineBasicMaterial({ transparent:true, depthWrite:false });

  // ── Mesh state ───────────────────────────────────────────────────────────────
  let meshObj=null, linesObj=null, geo=null, meshName='demo', meshId=0;
  let triFace, faceTris=[], faceAdj=[], faceCenter=[];
  let vWeld;
  let featEdges=[], featEdgeTris=[];
  let basePos, offs;
  let weldTris=[];
  let faceArea, faceR1, faceR2, faceR3, faceRB;
  let faceSel;

  // ── RNG (source's XOR-shift) ─────────────────────────────────────────────────
  function rng(seed) { let s=(seed>>>0)||1; return()=>{ s^=s<<13; s>>>=0; s^=s>>17; s^=s<<5; s>>>=0; return s/4294967296; }; }
  function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}

  // ── Barcode overlay state ─────────────────────────────────────────────────────
  let bcPieces=[], bcSeed=BARCODE_PREVIEW.seed, bcOverlayActive=true;
  let bcZW=0, bcZH=0, bcDpr=1, bcNeedsRegen=true;

  // ── Geometry prep ────────────────────────────────────────────────────────────
  function prepareGeometry(srcGeos) {
    const parts = srcGeos.map(g => { const x=g.index?g.toNonIndexed():g.clone(); for(const k of Object.keys(x.attributes)) if(k!=='position') x.deleteAttribute(k); return x; });
    const g = parts.length>1 ? mergeGeometries(parts,false) : parts[0];
    g.computeBoundingBox(); const c=new THREE.Vector3(); g.boundingBox.getCenter(c); g.translate(-c.x,-c.y,-c.z);
    g.computeBoundingSphere(); const r=g.boundingSphere.radius||1; g.scale(1/r,1/r,1/r);
    g.computeVertexNormals();
    return g;
  }

  function buildTopology(g) {
    const pos=g.attributes.position.array, nV=pos.length/3, nTri=nV/3;
    const q=v=>Math.round(v*1e4);
    const keyToW=new Map(); vWeld=new Int32Array(nV); const bp=[];
    for(let v=0;v<nV;v++){
      const k=q(pos[v*3])+','+q(pos[v*3+1])+','+q(pos[v*3+2]);
      let w=keyToW.get(k); if(w===undefined){w=bp.length/3; keyToW.set(k,w); bp.push(pos[v*3],pos[v*3+1],pos[v*3+2]);}
      vWeld[v]=w;
    }
    basePos=new Float32Array(bp); offs=new Float32Array(bp.length);
    weldTris=Array.from({length:basePos.length/3},()=>[]);
    for(let v=0;v<nV;v++) weldTris[vWeld[v]].push(v);
    const nrm=g.attributes.normal.array;
    const parent=new Int32Array(nTri); for(let i=0;i<nTri;i++) parent[i]=i;
    const find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
    const edgeMap=new Map();
    for(let t=0;t<nTri;t++) for(let e=0;e<3;e++){
      const a=vWeld[t*3+e],b=vWeld[t*3+(e+1)%3]; const key=a<b?a+'|'+b:b+'|'+a;
      let arr=edgeMap.get(key); if(!arr) edgeMap.set(key,arr=[]); arr.push(t);
    }
    featEdges=[]; featEdgeTris=[];
    for(const [key,arr] of edgeMap.entries()){
      let coplanar=false;
      if(arr.length===2){
        const[a,b]=arr; const d=nrm[a*9]*nrm[b*9]+nrm[a*9+1]*nrm[b*9+1]+nrm[a*9+2]*nrm[b*9+2];
        if(d>0.9995){coplanar=true; const ra=find(a),rb=find(b); if(ra!==rb) parent[ra]=rb;}
      }
      if(!coplanar){const[wa,wb]=key.split('|').map(Number); featEdges.push(wa,wb); featEdgeTris.push(arr);}
    }
    const rootToFace=new Map(); triFace=new Int32Array(nTri); faceTris=[];
    for(let t=0;t<nTri;t++){const r=find(t); let f=rootToFace.get(r); if(f===undefined){f=faceTris.length; rootToFace.set(r,f); faceTris.push([]);} faceTris[f].push(t); triFace[t]=f;}
    const nF=faceTris.length;
    faceAdj=Array.from({length:nF},()=>new Set());
    for(const arr of edgeMap.values()) for(let i=0;i<arr.length;i++) for(let j=i+1;j<arr.length;j++){const fa=triFace[arr[i]],fb=triFace[arr[j]]; if(fa!==fb){faceAdj[fa].add(fb);faceAdj[fb].add(fa);}}
    computeFaceCenters();
    faceArea=new Int32Array(nF); faceR1=new Float32Array(nF); faceR2=new Float32Array(nF); faceR3=new Float32Array(nF); faceRB=new Float32Array(nF);
    faceSel=new Uint8Array(nF);
    g.setAttribute('aColA',new THREE.BufferAttribute(new Float32Array(nV*3),3));
    g.setAttribute('aColB',new THREE.BufferAttribute(new Float32Array(nV*3),3));
    g.setAttribute('aSel', new THREE.BufferAttribute(new Float32Array(nV),1));
  }

  function computeFaceCenters() {
    const pos=geo.attributes.position.array;
    faceCenter=faceTris.map(tris=>{const c=new THREE.Vector3(); let n=0; for(const t of tris) for(let k=0;k<3;k++){c.x+=pos[t*9+k*3];c.y+=pos[t*9+k*3+1];c.z+=pos[t*9+k*3+2];n++;} return c.divideScalar(n);});
  }

  // ── Organic areas: k-means on face centres ──────────────────────────────────
  function assignAreas() {
    const n=Math.max(1,Math.min(MAXC,S.nColors)), R=rng(S.areaSeed), nF=faceTris.length;
    const cents=[]; const used=new Set();
    for(let i=0;i<n;i++){let f; for(let k=0;k<20;k++){f=Math.floor(R()*nF); if(!used.has(f)) break;} used.add(f); cents.push(faceCenter[f].clone());}
    for(let it=0;it<12;it++){
      const sum=cents.map(()=>new THREE.Vector3()), cnt=new Array(n).fill(0);
      for(let f=0;f<nF;f++){let bi=0,bd=Infinity; for(let i=0;i<n;i++){const d=faceCenter[f].distanceToSquared(cents[i]); if(d<bd){bd=d;bi=i;}} faceArea[f]=bi; sum[bi].add(faceCenter[f]); cnt[bi]++;}
      for(let i=0;i<n;i++) if(cnt[i]) cents[i].copy(sum[i].divideScalar(cnt[i]));
    }
  }

  function rollShades(seed, onlyFaces) {
    const R=rng(seed);
    const list=onlyFaces||faceTris.map((_,i)=>i);
    for(const f of list){faceR1[f]=R();faceR2[f]=R();faceR3[f]=R();faceRB[f]=R();}
  }

  function computeFaceColors(st=S) {
    const n=Math.max(1,Math.min(MAXC,st.nColors)), nF=faceTris.length, out=new Float32Array(nF*3);
    const bases=[]; for(let i=0;i<n;i++) bases.push(hexToOklch(st.colors[i]));
    for(let f=0;f<nF;f++){
      let area=faceArea[f];
      if(faceRB[f]<st.edgeMix){
        for(const nb of faceAdj[f]) if(faceArea[nb]!==area){area=faceArea[nb];break;}
      }
      const ci=(((area+st.rotate)%n)+n)%n;
      const[L,C,h]=bases[ci];
      const L2=Math.min(0.98,Math.max(0.06,L+(faceR1[f]-0.5)*st.shadeRange*0.42));
      const C2=Math.max(0,C*(1+(faceR2[f]-0.5)*st.shadeRange*0.7));
      const h2=h+(faceR3[f]-0.5)*st.hueDrift*48;
      const[r,g,b]=oklchToLin(L2,C2,h2); out[f*3]=r;out[f*3+1]=g;out[f*3+2]=b;
    }
    return out;
  }

  // ── Crossfade ────────────────────────────────────────────────────────────────
  let fade=null;
  function writeColAttr(name,faceCols){
    const a=geo.attributes[name].array;
    for(let t=0;t<triFace.length;t++){const f=triFace[t]; for(let k=0;k<3;k++){const i=(t*3+k)*3; a[i]=faceCols[f*3];a[i+1]=faceCols[f*3+1];a[i+2]=faceCols[f*3+2];}}
    geo.attributes[name].needsUpdate=true;
  }
  function bakeCurrentIntoA(){
    const A=geo.attributes.aColA.array,B=geo.attributes.aColB.array,m=uniforms.uMix.value;
    for(let i=0;i<A.length;i++) A[i]=A[i]+(B[i]-A[i])*m;
    geo.attributes.aColA.needsUpdate=true;
  }
  function setColors(faceCols,time=S.changeTime){
    if(!geo) return;
    bakeCurrentIntoA(); writeColAttr('aColB',faceCols);
    if(time<=0.01){uniforms.uMix.value=1;fade=null;}
    else{uniforms.uMix.value=0;fade={t0:performance.now(),dur:time*1000};}
  }
  function recolor(time){if(geo) setColors(computeFaceColors(),time);}

  function generate(){S.areaSeed=(Math.random()*1e9)|0; assignAreas(); recolor();}
  function shuffleShades(){S.shadeSeed=(Math.random()*1e9)|0; rollShades(S.shadeSeed); recolor();}
  function rotateColors(steps){S.rotate+=steps; recolor(); syncUI();}
  function shiftFaces(n){
    if(!faceTris.length) return; const R=rng((Math.random()*1e9)|0); const list=[];
    for(let i=0;i<Math.max(1,Math.round(n));i++) list.push(Math.floor(R()*faceTris.length));
    rollShades((Math.random()*1e9)|0,list); recolor(Math.min(S.changeTime,0.4));
  }

  // ── Shape ────────────────────────────────────────────────────────────────────
  let linesDirty=false, shapeVersion=0;
  function applyShape(){
    if(!geo) return;
    const p=geo.attributes.position.array;
    for(let v=0;v<vWeld.length;v++){const w=vWeld[v]; p[v*3]=basePos[w*3]+offs[w*3]; p[v*3+1]=basePos[w*3+1]+offs[w*3+1]; p[v*3+2]=basePos[w*3+2]+offs[w*3+2];}
    geo.attributes.position.needsUpdate=true; geo.computeVertexNormals(); geo.computeBoundingSphere();
    shapeVersion++; linesDirty=true;
  }
  function rebuildLines(){
    if(linesObj){pivot.remove(linesObj);linesObj.geometry.dispose();}
    linesObj=new THREE.LineSegments(new THREE.EdgesGeometry(geo,1),lineMat); linesObj.renderOrder=1; linesObj.visible=S.lines; pivot.add(linesObj);
    linesDirty=false;
  }
  function writeSel(){
    const a=geo.attributes.aSel.array; for(let t=0;t<triFace.length;t++){const s=faceSel[triFace[t]]; a[t*3]=a[t*3+1]=a[t*3+2]=s;}
    geo.attributes.aSel.needsUpdate=true;
    if(S.echoParts==='selected'&&featEdges.length) rebuildEchoEdges();
    if(S.fEchoParts==='selected'&&faceTris.length) rebuildFaceEchoes();
    W('cs-st-sel').textContent=faceSel.reduce((a,b)=>a+b,0);
  }

  // ── Mesh loading ─────────────────────────────────────────────────────────────
  const undoStack=[];
  const morphCache=new Map();
  function setMesh(srcGeos,name,file){
    if(meshObj){pivot.remove(meshObj);meshObj.geometry.dispose();}
    geo=prepareGeometry(srcGeos); buildTopology(geo); meshId++;
    meshObj=new THREE.Mesh(geo,material); pivot.add(meshObj);
    rebuildLines();
    meshName=name; undoStack.length=0; morphCache.clear();
    assignAreas(); rollShades(S.shadeSeed);
    const cols=computeFaceColors(); writeColAttr('aColA',cols); writeColAttr('aColB',cols); uniforms.uMix.value=1; fade=null;
    writeSel(); applyLook();
    history.length=0; lastSnapVersion=-1; rebuildEchoEdges(); rebuildFaceEchoes(); pickConEdges(); if(!conObj) rebuildCon();
    W('cs-st-mesh').textContent=name; W('cs-st-faces').textContent=faceTris.length.toLocaleString(); W('cs-st-tris').textContent=triFace.length.toLocaleString();
  }
  function demoMesh(){
    const g=new THREE.IcosahedronGeometry(1,2); const p=g.attributes.position; const R=rng(5); const m=new Map();
    for(let i=0;i<p.count;i++){const k=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>v.toFixed(4)).join(); if(!m.has(k)) m.set(k,0.75+R()*0.5); const s=m.get(k); p.setXYZ(i,p.getX(i)*s,p.getY(i)*s*1.35,p.getZ(i)*s);}
    return[g];
  }
  const draco=new DRACOLoader(); draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.186.0/examples/jsm/libs/draco/gltf/');
  const gltfLoader=new GLTFLoader(); gltfLoader.setDRACOLoader(draco);
  function geosFromObject(root3){root3.updateMatrixWorld(true);const out=[]; root3.traverse(o=>{if(o.isMesh&&o.geometry){const g=o.geometry.clone();g.applyMatrix4(o.matrixWorld);out.push(g);}});return out;}

  // ── XHR load helper ──────────────────────────────────────────────────────────
  function xhrLoad(url){
    return new Promise((res,rej)=>{
      const xhr=new XMLHttpRequest(); xhr.open('GET',url,true); xhr.responseType='arraybuffer';
      xhr.onload=()=>xhr.status===200?res(xhr.response):rej(new Error('HTTP '+xhr.status));
      xhr.onerror=()=>rej(new Error('XHR error')); xhr.send();
    });
  }
  async function loadMeshUrl(url){
    const ab=await xhrLoad(url);
    const gltf=await new Promise((res,rej)=>gltfLoader.parse(ab,'',res,rej));
    const geos=geosFromObject(gltf.scene);
    if(!geos.length) throw new Error('No mesh');
    setMesh(geos,url.split('/').pop().split('?')[0],null);
  }

  // ── Shape editing ────────────────────────────────────────────────────────────
  const raycaster=new THREE.Raycaster(); const ndc=new THREE.Vector2();
  let drag=null;
  function pick(e){
    const r=renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX-r.left)/r.width)*2-1,-((e.clientY-r.top)/r.height)*2+1);
    raycaster.setFromCamera(ndc,camera);
    const hit=raycaster.intersectObject(meshObj,false)[0];
    return hit||null;
  }
  function worldToLocalVec(v){return pivot.worldToLocal(v.clone());}
  function weightsAround(centersW){
    const nW=basePos.length/3,w=new Float32Array(nW),rad=Math.max(0.0001,S.falloff);
    const cur=i=>[basePos[i*3]+offs[i*3],basePos[i*3+1]+offs[i*3+1],basePos[i*3+2]+offs[i*3+2]];
    const cps=centersW.map(cur); const sel=new Set(centersW);
    for(let i=0;i<nW;i++){
      if(sel.has(i)){w[i]=1;continue;}
      const p=cur(i); let dmin=Infinity;
      for(const c of cps){const d=Math.hypot(p[0]-c[0],p[1]-c[1],p[2]-c[2]); if(d<dmin) dmin=d;}
      const x=dmin/rad; w[i]=x>=1?0:(1-x*x)*(1-x*x);
    }
    return w;
  }
  renderer.domElement.addEventListener('pointerdown',e=>{
    if(!e.shiftKey||!consoleOpen||!meshObj||e.button!==0) return;
    const hit=pick(e); if(!hit) return;
    e.preventDefault(); e.stopPropagation();
    controls.enabled=false; renderer.domElement.setPointerCapture(e.pointerId);
    const t=Math.floor(hit.faceIndex),f=triFace[t];
    let centers;
    if(faceSel[f]){
      const set=new Set(); for(let ff=0;ff<faceSel.length;ff++) if(faceSel[ff]) for(const tt of faceTris[ff]) for(let k=0;k<3;k++) set.add(vWeld[tt*3+k]);
      centers=[...set];
    }else{
      const local=worldToLocalVec(hit.point); let best=0,bd=Infinity;
      for(let k=0;k<3;k++){const w=vWeld[t*3+k]; const d=Math.hypot(basePos[w*3]+offs[w*3]-local.x,basePos[w*3+1]+offs[w*3+1]-local.y,basePos[w*3+2]+offs[w*3+2]-local.z); if(d<bd){bd=d;best=w;}}
      centers=[best];
    }
    const normal=new THREE.Vector3(); camera.getWorldDirection(normal);
    drag={plane:new THREE.Plane().setFromNormalAndCoplanarPoint(normal,hit.point),start:hit.point.clone(),centers,weights:null,startOffs:offs.slice(),moved:false,face:f,downX:e.clientX,downY:e.clientY};
  });
  renderer.domElement.addEventListener('pointermove',e=>{
    if(!drag) return;
    if(!drag.moved&&Math.hypot(e.clientX-drag.downX,e.clientY-drag.downY)<4) return;
    if(!drag.moved){drag.moved=true; undoStack.push(drag.startOffs); if(undoStack.length>40) undoStack.shift(); drag.weights=weightsAround(drag.centers);}
    const r=renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX-r.left)/r.width)*2-1,-((e.clientY-r.top)/r.height)*2+1); raycaster.setFromCamera(ndc,camera);
    const p=new THREE.Vector3(); if(!raycaster.ray.intersectPlane(drag.plane,p)) return;
    const d=worldToLocalVec(p).sub(worldToLocalVec(drag.start));
    const w=drag.weights,so=drag.startOffs;
    for(let i=0;i<w.length;i++){const k=w[i]; offs[i*3]=so[i*3]+d.x*k; offs[i*3+1]=so[i*3+1]+d.y*k; offs[i*3+2]=so[i*3+2]+d.z*k;}
    shapeDirty=true;
  });
  function endDrag(e){
    if(!drag) return;
    if(!drag.moved){faceSel[drag.face]=faceSel[drag.face]?0:1; writeSel();}
    else{computeFaceCenters(); morphCache.clear();}
    drag=null; controls.enabled=true;
  }
  renderer.domElement.addEventListener('pointerup',endDrag);
  renderer.domElement.addEventListener('pointercancel',endDrag);
  renderer.domElement.addEventListener('wheel',e=>{
    if(!e.shiftKey||!consoleOpen) return; e.preventDefault(); e.stopImmediatePropagation();
    S.falloff=Math.min(3,Math.max(0.02,S.falloff*(e.deltaY>0||e.deltaX>0?0.92:1.08)));
    sliders.falloff&&sliders.falloff(); flash('Falloff '+S.falloff.toFixed(2));
  },{capture:true,passive:false});
  let shapeDirty=false;
  function undoShape(){const prev=undoStack.pop(); if(!prev) return; offs.set(prev); shapeDirty=true; computeFaceCentersSoon=true;}
  let computeFaceCentersSoon=false;
  function resetShape(){if(!offs) return; undoStack.push(offs.slice()); offs.fill(0); shapeDirty=true; computeFaceCentersSoon=true;}
  function clearSel(){if(faceSel){faceSel.fill(0); writeSel();}}

  // ── Draft lines ───────────────────────────────────────────────────────────────
  let echoObj=null, echoEdges=[];
  const history=[]; const _hm=new THREE.Matrix4(),_em=new THREE.Matrix4();
  let lastSnapVersion=-1,lastSnap=null;
  function rebuildEchoEdges(){
    echoEdges=featEdges;
    if(S.echoParts==='selected'&&faceSel&&faceSel.some(v=>v)){
      const out=[]; for(let i=0;i<featEdgeTris.length;i++) if(featEdgeTris[i].some(t=>faceSel[triFace[t]])) out.push(featEdges[i*2],featEdges[i*2+1]);
      echoEdges=out;
    }
    if(echoObj){scene.remove(echoObj);echoObj.geometry.dispose();echoObj=null;}
    const nSeg=(echoEdges.length/2)*MAX_TAPS; if(!nSeg) return;
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(nSeg*6),3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color',   new THREE.BufferAttribute(new Float32Array(nSeg*8),4).setUsage(THREE.DynamicDrawUsage));
    echoObj=new THREE.LineSegments(g,echoMat); echoObj.frustumCulled=false; echoObj.renderOrder=2; scene.add(echoObj);
  }
  function recordHistory(now){
    if(shapeVersion!==lastSnapVersion){lastSnap=offs?offs.slice():null; lastSnapVersion=shapeVersion;}
    pivot.updateMatrixWorld(true); camera.updateMatrixWorld(true);
    _hm.multiplyMatrices(camera.matrixWorldInverse,pivot.matrixWorld);
    history.push({t:now,m:Float32Array.from(_hm.elements),offs:lastSnap,fc:fEchoFaces.length?snapFaceCols():null});
    while(history.length>2&&now-history[0].t>8000) history.shift();
  }
  function sampleHistory(t){
    let lo=0,hi=history.length-1; if(hi<0) return null; if(t<=history[0].t) return history[0];
    while(lo<hi){const mid=(lo+hi+1)>>1; if(history[mid].t<=t) lo=mid; else hi=mid-1;}
    return history[lo];
  }
  const draftCol=new THREE.Color();
  function updateEchoes(now,delayMul){
    if(!echoObj) return;
    const pos=echoObj.geometry.attributes.position.array,col=echoObj.geometry.attributes.color.array;
    const taps=S.echoOn?Math.max(0,Math.min(MAX_TAPS,Math.round(S.echoTaps))):0;
    draftCol.set(S.draftColor);
    const nE=echoEdges.length/2; let p=0,c=0;
    for(let k=1;k<=MAX_TAPS;k++){
      const h=k<=taps?sampleHistory(now-k*S.echoDelay*1000*delayMul):null;
      const a=h?S.echoOpacity*Math.pow(S.echoFeedback,k-1):0;
      const e=h?_em.fromArray(h.m).premultiply(camera.matrixWorld).elements:null,o=h?h.offs:null;
      for(let i=0;i<nE;i++) for(let j=0;j<2;j++){
        if(!h){pos[p++]=0;pos[p++]=0;pos[p++]=0;col[c++]=0;col[c++]=0;col[c++]=0;col[c++]=0;continue;}
        const w=echoEdges[i*2+j];
        const x=basePos[w*3]+(o?o[w*3]:0),y=basePos[w*3+1]+(o?o[w*3+1]:0),z=basePos[w*3+2]+(o?o[w*3+2]:0);
        pos[p++]=e[0]*x+e[4]*y+e[8]*z+e[12]; pos[p++]=e[1]*x+e[5]*y+e[9]*z+e[13]; pos[p++]=e[2]*x+e[6]*y+e[10]*z+e[14];
        col[c++]=draftCol.r;col[c++]=draftCol.g;col[c++]=draftCol.b;col[c++]=a;
      }
    }
    echoObj.geometry.attributes.position.needsUpdate=true; echoObj.geometry.attributes.color.needsUpdate=true;
  }

  // ── Colour echoes — solid face copies at earlier moments ─────────────────────
  const fEchoMat=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide});
  let fEchoObj=null,fEchoFaces=[],fEchoTris=[];
  function rebuildFaceEchoes(){
    if(fEchoObj){scene.remove(fEchoObj);fEchoObj.geometry.dispose();fEchoObj=null;}
    fEchoFaces=[];fEchoTris=[]; if(!faceTris.length) return;
    const nF=faceTris.length;
    if(S.fEchoParts==='selected'){if(faceSel) for(let f=0;f<nF;f++) if(faceSel[f]) fEchoFaces.push(f);}
    else if(S.fEchoParts==='random'){
      const R=rng(S.fEchoSeed),idx=Array.from({length:nF},(_,i)=>i);
      for(let i=nF-1;i>0;i--){const j=Math.floor(R()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]];}
      fEchoFaces=idx.slice(0,Math.max(1,Math.round(nF*S.fEchoAmount)));
    }else fEchoFaces=Array.from({length:nF},(_,i)=>i);
    fEchoFaces.forEach((f,fi)=>{for(const t of faceTris[f]) fEchoTris.push(t,fi);});
    for(const h of history) h.fc=null;
    const nT=fEchoTris.length/2; if(!nT) return;
    const g=new THREE.BufferGeometry(),nVt=nT*3*MAX_FTAPS;
    g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(nVt*3),3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color',   new THREE.BufferAttribute(new Float32Array(nVt*4),4).setUsage(THREE.DynamicDrawUsage));
    fEchoObj=new THREE.Mesh(g,fEchoMat); fEchoObj.frustumCulled=false; fEchoObj.renderOrder=1; scene.add(fEchoObj);
  }
  function snapFaceCols(){
    const A=geo.attributes.aColA.array,B=geo.attributes.aColB.array,m=uniforms.uMix.value,out=new Float32Array(fEchoFaces.length*3);
    fEchoFaces.forEach((f,i)=>{const v=faceTris[f][0]*9; for(let c=0;c<3;c++) out[i*3+c]=A[v+c]+(B[v+c]-A[v+c])*m;});
    return out;
  }
  function updateFaceEchoes(now,delayMul){
    if(!fEchoObj) return;
    const pos=fEchoObj.geometry.attributes.position.array,col=fEchoObj.geometry.attributes.color.array;
    const taps=S.fEchoOn?Math.max(0,Math.min(MAX_FTAPS,Math.round(S.fEchoTaps))):0;
    const nowCols=taps&&S.fEchoColor!=='past'?snapFaceCols():null;
    draftCol.set(S.draftColor);
    const nT=fEchoTris.length/2; let p=0,c=0;
    for(let k=1;k<=MAX_FTAPS;k++){
      const h=k<=taps?sampleHistory(now-k*S.fEchoDelay*1000*delayMul):null;
      if(!h){pos.fill(0,p,p+nT*9);col.fill(0,c,c+nT*12);p+=nT*9;c+=nT*12;continue;}
      const a=S.fEchoOpacity*Math.pow(S.fEchoFeedback,k-1);
      const e=_em.fromArray(h.m).premultiply(camera.matrixWorld).elements,o=h.offs;
      const fc=S.fEchoColor==='past'?(h.fc||nowCols||snapFaceCols()):nowCols;
      for(let i=0;i<nT;i++){
        const t=fEchoTris[i*2],fi=fEchoTris[i*2+1];
        const r2=S.fEchoColor==='line'?draftCol.r:fc[fi*3],g2=S.fEchoColor==='line'?draftCol.g:fc[fi*3+1],b2=S.fEchoColor==='line'?draftCol.b:fc[fi*3+2];
        for(let j=0;j<3;j++){
          const w=vWeld[t*3+j];
          const x=basePos[w*3]+(o?o[w*3]:0),y=basePos[w*3+1]+(o?o[w*3+1]:0),z=basePos[w*3+2]+(o?o[w*3+2]:0);
          pos[p++]=e[0]*x+e[4]*y+e[8]*z+e[12]; pos[p++]=e[1]*x+e[5]*y+e[9]*z+e[13]; pos[p++]=e[2]*x+e[6]*y+e[10]*z+e[14];
          col[c++]=r2;col[c++]=g2;col[c++]=b2;col[c++]=a;
        }
      }
    }
    fEchoObj.geometry.attributes.position.needsUpdate=true; fEchoObj.geometry.attributes.color.needsUpdate=true;
  }

  // ── Construction lines ───────────────────────────────────────────────────────
  let conObj=null, conEls=[];
  function pickConEdges(){
    conEls=[]; if(!featEdges.length) return;
    const R=rng(S.conSeed),nE=featEdges.length/2,nW=basePos.length/3;
    const len=i=>{const a=featEdges[i*2],b=featEdges[i*2+1]; return Math.hypot(basePos[a*3]-basePos[b*3],basePos[a*3+1]-basePos[b*3+1],basePos[a*3+2]-basePos[b*3+2]);};
    const longEdges=Array.from({length:nE},(_,i)=>i).sort((x,y)=>len(y)-len(x)).slice(0,Math.max(4,Math.ceil(nE*0.4)));
    const pick=arr=>arr[Math.floor(R()*arr.length)];
    const sgn=()=>(R()<0.5?-1:1);
    for(let i=0;i<CON_MAX;i++){
      const r=R(); let el;
      if(r<0.3)       el={type:'guide',e:pick(longEdges),off:(0.1+R()*0.35)*sgn(),ext:0.5+R()*1.2,dashed:R()<0.35};
      else if(r<0.45) el={type:'fan',v:Math.floor(R()*nW),ang:R()*Math.PI*2,dist:1.4+R()*1.8,k:3+Math.floor(R()*4),spread:0.15+R()*0.4,over:0.3+R()*0.8};
      else if(r<0.7)  el={type:'dim',e:pick(longEdges),off:(0.14+R()*0.22)*sgn(),tri:R()<0.5};
      else             el={type:'datum',v:Math.floor(R()*nW),vertical:R()<0.3,tilt:(R()-0.5)*0.25,shift:(0.06+R()*0.2)*sgn(),len:0.8+R()*1.6,ticks:R()<0.5,dashed:R()<0.25};
      el.circle=R()<0.12; el.cpos=R();
      conEls.push(el);
    }
  }
  function rebuildCon(){
    if(conObj){scene.remove(conObj);conObj.geometry.dispose();conObj=null;}
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(CON_SEGS*6),3).setUsage(THREE.DynamicDrawUsage));
    conObj=new THREE.LineSegments(g,conMat); conObj.frustumCulled=false; conObj.renderOrder=2; scene.add(conObj);
  }
  const _a=new THREE.Vector3(),_r=new THREE.Vector3(),_u=new THREE.Vector3(),_o=new THREE.Vector3();
  function updateCon(){
    if(!conObj) return;
    conMat.color.set(S.draftColor); conMat.opacity=S.conOpacity;
    const pos=conObj.geometry.attributes.position.array; let p=0;
    const done=()=>{conObj.geometry.setDrawRange(0,p/3); conObj.geometry.attributes.position.needsUpdate=true;};
    if(!S.conOn||!offs||!conEls.length){p=0;done();return;}
    pivot.updateMatrixWorld(true);
    _r.set(1,0,0).applyQuaternion(camera.quaternion); _u.set(0,1,0).applyQuaternion(camera.quaternion);
    _o.setFromMatrixPosition(pivot.matrixWorld);
    const v2=w=>{_a.set(basePos[w*3]+offs[w*3],basePos[w*3+1]+offs[w*3+1],basePos[w*3+2]+offs[w*3+2]).applyMatrix4(pivot.matrixWorld).sub(_o); return[_a.dot(_r),_a.dot(_u)];};
    const put=(x,y)=>{pos[p++]=_o.x+_r.x*x+_u.x*y; pos[p++]=_o.y+_r.y*x+_u.y*y; pos[p++]=_o.z+_r.z*x+_u.z*y;};
    const seg=(x1,y1,x2,y2)=>{if(p+6>pos.length)return;put(x1,y1);put(x2,y2);};
    const line=(x1,y1,x2,y2,dashed)=>{
      if(!dashed){seg(x1,y1,x2,y2);return;}
      const L=Math.hypot(x2-x1,y2-y1),n=Math.max(1,Math.floor(L/0.06));
      for(let i=0;i<n;i+=2){const t0=i/n,t1=Math.min(1,(i+1)/n);seg(x1+(x2-x1)*t0,y1+(y2-y1)*t0,x1+(x2-x1)*t1,y1+(y2-y1)*t1);}
    };
    const tick=(x,y,dx,dy,s)=>S.conMarks&&seg(x-dx*s,y-dy*s,x+dx*s,y+dy*s);
    const tri=(x,y,dx,dy,s)=>{
      if(!S.conMarks) return;
      const px=-dy,py=dx;
      seg(x+dx*s,y+dy*s,x-dx*s*0.6+px*s*0.7,y-dy*s*0.6+py*s*0.7);
      seg(x-dx*s*0.6+px*s*0.7,y-dy*s*0.6+py*s*0.7,x-dx*s*0.6-px*s*0.7,y-dy*s*0.6-py*s*0.7);
      seg(x-dx*s*0.6-px*s*0.7,y-dy*s*0.6-py*s*0.7,x+dx*s,y+dy*s);
    };
    const circle=(x,y,rr)=>{if(!S.conMarks)return;for(let k=0;k<16;k++){const a0=k/16*Math.PI*2,a1=(k+1)/16*Math.PI*2;seg(x+Math.cos(a0)*rr,y+Math.sin(a0)*rr,x+Math.cos(a1)*rr,y+Math.sin(a1)*rr);}};
    const L=S.conLength,ms=0.03,n=Math.min(conEls.length,Math.round(S.conCount));
    for(let i=0;i<n;i++){
      const el=conEls[i];
      if(el.type==='guide'||el.type==='dim'){
        const[ax,ay]=v2(featEdges[el.e*2]),[bx,by]=v2(featEdges[el.e*2+1]);
        let dx=bx-ax,dy=by-ay; const len=Math.hypot(dx,dy)||1; dx/=len;dy/=len;
        const nx=-dy*el.off,ny=dx*el.off;
        if(el.type==='guide'){
          const e=L*el.ext;
          line(ax+nx-dx*e,ay+ny-dy*e,bx+nx+dx*e,by+ny+dy*e,el.dashed);
          if(el.circle) circle(ax+nx+(bx-ax)*el.cpos,ay+ny+(by-ay)*el.cpos,ms*1.8);
        }else{
          const ux=nx/Math.abs(el.off),uy=ny/Math.abs(el.off),g=0.04*Math.sign(el.off);
          seg(ax+ux*g,ay+uy*g,ax+nx*1.15,ay+ny*1.15);
          seg(bx+ux*g,by+uy*g,bx+nx*1.15,by+ny*1.15);
          seg(ax+nx,ay+ny,bx+nx,by+ny);
          const tdx=(dx+ux)*0.7,tdy=(dy+uy)*0.7;
          tick(ax+nx,ay+ny,tdx,tdy,ms); tick(bx+nx,by+ny,tdx,tdy,ms);
          if(el.tri) tri((ax+bx)/2+nx,(ay+by)/2+ny,-ux,-uy,ms*1.2);
        }
      }else if(el.type==='fan'){
        const[vx,vy]=v2(el.v); const cx=Math.cos(el.ang),cy=Math.sin(el.ang);
        const fx=vx+cx*el.dist,fy=vy+cy*el.dist;
        for(let k=0;k<el.k;k++){
          const t=el.k>1?k/(el.k-1)-0.5:0;
          const tx=vx-cy*el.spread*t,ty=vy+cx*el.spread*t;
          let dx=tx-fx,dy=ty-fy; const d=Math.hypot(dx,dy)||1; dx/=d;dy/=d;
          seg(fx,fy,tx+dx*L*el.over,ty+dy*L*el.over);
        }
        if(el.circle) circle(fx,fy,ms*1.4);
      }else{
        const[vx,vy]=v2(el.v);
        const ang=(el.vertical?Math.PI/2:0)+el.tilt; const dx=Math.cos(ang),dy=Math.sin(ang),px=-dy,py=dx;
        const ox=vx+px*el.shift,oy=vy+py*el.shift,h=L*el.len;
        line(ox-dx*h,oy-dy*h,ox+dx*h,oy+dy*h,el.dashed);
        if(el.ticks) for(let k=-3;k<=3;k++){if(!k)continue;const tt=k/3*h*0.8;tick(ox+dx*tt,oy+dy*tt,px,py,k%3===0?ms*1.6:ms*0.8);}
        if(el.circle) circle(ox+dx*h*(el.cpos-0.5),oy+dy*h*(el.cpos-0.5),ms*1.8);
      }
    }
    done();
  }

  // ── Look (zone: dispatches plyp-bg so grid canvas repaints bg) ──────────────
  function applyLook(){
    if(_prevFade>=1) root.dispatchEvent(new CustomEvent('plyp-bg',{bubbles:true,detail:S.bg}));
    uniforms.uShade.value=S.shading;
    lineMat.color.set(S.lineColor); lineMat.opacity=S.lineOpacity; if(linesObj) linesObj.visible=S.lines;
    pivot.scale.setScalar(S.scale);
  }

  // ── Audio ─────────────────────────────────────────────────────────────────────
  let actx=null,analyser=null,abuf=null,asrc=null,aPlaying=false,aLoop=true;
  let fdata=null, bassPrev=0, bassF=0;
  const lastHit={};
  const AUD={
    hitRotate:{thr:0.55,amt:0},
    hitShades:{thr:0.70,amt:0},
    hitShift: {thr:0.45,amt:0},
    envScale: {thr:0.10,amt:0,resp:0.5},
    envMorph: {thr:0.10,amt:0,resp:0.5},
    envEcho:  {thr:0.10,amt:0,resp:0.5},
    hitMorph: {thr:0.55,amt:0},
    minGap:120, morphDir:'fwd', morphLag:0.4,
    morphOn:true,
    simple:{style:'both',amount:0.3,wild:0.5},
    attack:0, release:0,
    amtMod:{on:true,baseMin:0.05,baseMax:0.4,spikeMax:4,every:12,speed:1,hand:0},
  };
  const MOD={drift:0.3,dTarget:0.3,dT:0,rate:1,rTarget:1,rT:0,spike:0,phase:'idle',att:0.1,hold:0,fall:2,peak:0,next:0};
  function amtModStep(dt,now){
    const m=AUD.amtMod; if(!m.on||!aPlaying||!AUD.morphOn) return;
    MOD.rT-=dt; if(MOD.rT<=0){MOD.rTarget=0.2*Math.pow(15,Math.random());MOD.rT=2+Math.random()*6;}
    MOD.rate+=(MOD.rTarget-MOD.rate)*(1-Math.exp(-dt/1.5));
    const sp=MOD.rate*m.speed;
    MOD.dT-=dt*sp; if(MOD.dT<=0){MOD.dTarget=Math.pow(Math.random(),1.6);MOD.dT=0.5+Math.random()*2.5;}
    MOD.drift+=(MOD.dTarget-MOD.drift)*(1-Math.exp(-dt*sp/0.8));
    const lo=Math.min(m.baseMin,m.baseMax),hi=Math.max(m.baseMin,m.baseMax);
    const base=lo+(hi-lo)*MOD.drift;
    const gap=()=>now+m.every*1000*(0.3+Math.random()*2.2);
    if(!MOD.next) MOD.next=gap();
    if(MOD.phase==='idle'&&now>=MOD.next){MOD.phase='att';MOD.peak=m.spikeMax*(0.6+0.4*Math.random());MOD.att=0.05+Math.random()*0.1;MOD.hold=Math.random()*0.8;MOD.fall=1+Math.random()*3;}
    if(MOD.phase==='att'){MOD.spike+=dt/MOD.att; if(MOD.spike>=1){MOD.spike=1;MOD.phase='hold';}}
    else if(MOD.phase==='hold'){MOD.hold-=dt; if(MOD.hold<=0) MOD.phase='fall';}
    else if(MOD.phase==='fall'){MOD.spike*=Math.exp(-dt*4/MOD.fall); if(MOD.spike<0.01){MOD.spike=0;MOD.phase='idle';MOD.next=gap();}}
    const v=base+(Math.max(base,MOD.peak)-base)*MOD.spike;
    const inp=wrap.querySelector('#cs-hitMorphAmt'); if(inp&&inp.matches(':active')) return;
    AUD.hitMorph.amt=Math.max(0.05,Math.min(4,v)); sliders.hitMorphAmt&&sliders.hitMorphAmt();
  }
  function ensureCtx(){
    if(!actx){
      actx=opts.audioCtx||new(window.AudioContext||window.webkitAudioContext)();
      analyser=actx.createAnalyser(); analyser.fftSize=2048; analyser.smoothingTimeConstant=0;
      analyser.connect(actx.destination); fdata=new Uint8Array(analyser.frequencyBinCount);
    }
    if(actx.state==='suspended') actx.resume();
  }
  async function loadAudioUrl(url){
    ensureCtx(); stopAudio();
    const ab=await xhrLoad(url);
    abuf=await new Promise((res,rej)=>actx.decodeAudioData(ab.slice(0),res,rej));
  }
  let _audioStarting=false;
  function startAudio(){
    if(!abuf) return; ensureCtx(); stopAudio();
    _audioStarting=true;
    document.dispatchEvent(new CustomEvent('do93-stop-audio',{detail:root}));
    _audioStarting=false;
    asrc=actx.createBufferSource(); asrc.buffer=abuf; asrc.loop=aLoop;
    asrc.connect(analyser);
    asrc.onended=()=>{if(asrc&&!asrc.loop){aPlaying=false;syncPlayBtn();}};
    asrc.start(); aPlaying=true; syncPlayBtn();
  }
  function stopAudio(){
    if(asrc){try{asrc.onended=null;asrc.stop();}catch(e){} asrc.disconnect();asrc=null;}
    aPlaying=false; syncPlayBtn();
  }
  function syncPlayBtn(){const b=W('cs-audio-play'); if(b){b.textContent=aPlaying?'STOP':'PLAY'; b.classList.toggle('on',aPlaying);}}
  function readBass(){if(!analyser||!aPlaying) return 0; analyser.getByteFrequencyData(fdata); const hz=actx.sampleRate/analyser.fftSize,top=Math.max(2,Math.round(150/hz)); let s=0; for(let i=1;i<=top;i++) s+=fdata[i]; return s/top/255;}
  const envState={envScale:0,envMorph:0,envEcho:0};
  const lerp=(a,b,t)=>a+(b-a)*t;
  function routeEnv(key,bass,dt){
    const r=AUD[key]; const g=Math.max(0,(bass-r.thr)/Math.max(0.01,1-r.thr));
    const rel=lerp(0.8,0.005,Math.pow(r.resp??0.5,0.6));
    const e=envState[key]; envState[key]=g>e?g:e+(g-e)*(1-Math.exp(-dt/rel));
    return envState[key];
  }
  let morphActive=false,morphPos=0,morphTarget=0,pingDir=1;
  function morphDirStep(step){
    const nF=filled().length;
    if(AUD.morphDir==='fwd') morphTarget+=step; else if(AUD.morphDir==='bwd') morphTarget-=step;
    else{morphTarget+=step*pingDir; if(morphTarget>=nF-1){morphTarget=nF-1;pingDir=-1;} if(morphTarget<=0){morphTarget=0;pingDir=1;}}
    morphActive=true;
  }
  function applySimple(){
    const{style,amount:a,wild:w}=AUD.simple,glide=style!=='jumps',jumps=style!=='glide';
    AUD.envMorph.amt=glide?a:0; AUD.envMorph.thr=0.1;
    const m=AUD.amtMod; m.on=jumps&&w>0;
    m.baseMin=0.05; m.baseMax=0.1+a*1.4; m.spikeMax=Math.min(4,1+w*3); m.every=Math.round(30-w*24); m.speed=0.5+w;
    AUD.hitMorph.amt=jumps?(m.on?m.baseMax:0.1+a*1.9):0; m.hand=AUD.hitMorph.amt;
    if(m.on) MOD.next=0;
    syncUI();
  }
  function audioHits(bass,now){
    const fire=(key,fn)=>{const r=AUD[key]; if(r.amt<=0)return; if(bass>=r.thr&&bassPrev<r.thr&&now-(lastHit[key]||0)>AUD.minGap){lastHit[key]=now;fn(r.amt);}};
    const morphing=AUD.morphOn&&(AUD.envMorph.amt>0||AUD.hitMorph.amt>0)&&filled().length>=2;
    if(AUD.morphOn&&filled().length>=2) fire('hitMorph',a=>morphDirStep(a));
    if(!morphing) fire('hitRotate',a=>rotateColors(Math.max(1,Math.round(a))));
    if(!morphing) fire('hitShades',a=>{if(Math.random()<a) shuffleShades();});
    fire('hitShift',a=>shiftFaces(a));
  }
  document.addEventListener('do93-stop-audio',e=>{if(e.detail!==root&&!_audioStarting) stopAudio();});

  // ── Presets + morph ──────────────────────────────────────────────────────────
  // ── Preset camera — distance log-lerp + quaternion slerp (no zoom swing, no flip) ──
  const _cA={p:new THREE.Vector3(),t:new THREE.Vector3(),q:new THREE.Quaternion()},_cB={p:new THREE.Vector3(),t:new THREE.Vector3(),q:new THREE.Quaternion()};
  const _m4=new THREE.Matrix4(),_dA=new THREE.Vector3(),_dB=new THREE.Vector3(),_qd=new THREE.Quaternion(),_qI=new THREE.Quaternion();
  const _qF=new THREE.Quaternion(),_qT=new THREE.Quaternion(),_qR=new THREE.Quaternion(),_zAx=new THREE.Vector3(0,0,1);
  let camDriven=false;
  function camOf(P,out){
    out.p.fromArray(P.cam); out.t.fromArray(P.camTarget||[0,0,0]);
    if(P.camQuat) out.q.fromArray(P.camQuat);
    else{_m4.lookAt(out.p,out.t,camera.up); out.q.setFromRotationMatrix(_m4);}
    return out;
  }
  function setCamBetween(A,B,t){
    camOf(A,_cA); camOf(B,_cB);
    const tgt=_cA.t.clone().lerp(_cB.t,t);
    _dA.subVectors(_cA.p,_cA.t); _dB.subVectors(_cB.p,_cB.t);
    const la=Math.max(1e-4,_dA.length()),lb=Math.max(1e-4,_dB.length());
    const dist=Math.exp(lerp(Math.log(la),Math.log(lb),t));
    _dA.divideScalar(la); _dB.divideScalar(lb);
    _qd.setFromUnitVectors(_dA,_dB); _qI.identity().slerp(_qd,t);
    const dir=_dA.clone().applyQuaternion(_qI);
    controls.target.copy(tgt); camera.position.copy(tgt).addScaledVector(dir,dist);
    // orientation: carry A's view along the arc, then blend only the roll towards B
    _qF.copy(_qd).multiply(_cA.q);
    _qT.copy(_qF).invert().multiply(_cB.q);
    let roll=2*Math.atan2(_qT.z,_qT.w); if(roll>Math.PI) roll-=2*Math.PI; if(roll<-Math.PI) roll+=2*Math.PI;
    _qR.setFromAxisAngle(_zAx,roll*t);
    camera.quaternion.copy(_qI).multiply(_cA.q).multiply(_qR);
    camDriven=true;
  }
  function setCamPreset(P){camOf(P,_cA); controls.target.copy(_cA.t); camera.position.copy(_cA.p); camera.quaternion.copy(_cA.q); camDriven=true;}

  // space lines — CAD drafting marks in world space (not attached to the mesh), so a moving camera reads as movement
  const spMat = new THREE.LineBasicMaterial({ transparent: true, depthWrite: false });
  let spObj = null, spKey = '';
  function rebuildSpace() {
    const key = S.spCount + '|' + S.spSize + '|' + S.spSeed; if (spObj && key === spKey) return; spKey = key;
    if (spObj) { scene.remove(spObj); spObj.geometry.dispose(); spObj = null; }
    const R = S.spSize, rnd = rng(S.spSeed), v = [], fl = -R * 0.55;
    const seg = (a, b) => v.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    const pick = a => a[Math.floor(rnd() * a.length)], rr = (a, b) => a + (b - a) * rnd();
    const types = ['axis', 'axis', 'arc', 'plumb', 'dash', 'corners', 'frame', 'dash'];
    for (let n = 0; n < S.spCount; n++) {
      const t = n === 0 ? 'corners' : pick(types);
      if (t === 'axis') {
        const ax = Math.floor(rnd() * 3), o = [rr(-R, R), rr(fl, R * 0.6), rr(-R, R)]; if (ax !== 1) o[1] = rnd() < 0.5 ? fl : o[1];
        const L = rr(1.6, 2.8) * R, a = o.slice(), b = o.slice(); a[ax] = -L / 2; b[ax] = L / 2; seg(a, b);
        const step = R / 6, tk = 0.035 * R, pa = ax === 1 ? 0 : 1;
        for (let x = -L / 2 + step; x < L / 2; x += step) { const p = o.slice(); p[ax] = x; const q = p.slice(); q[pa] += (Math.round(x / step) % 4 === 0 ? 2.2 : 1) * tk; seg(p, q); }
      } else if (t === 'arc') {
        const r = rr(0.7, 1.5) * R, a0 = rr(0, 6.283), span = rr(1, 3.4), N = 64, cx = rr(-0.3, 0.3) * R, cz = rr(-0.3, 0.3) * R;
        for (let i = 0; i < N; i++) { const a = a0 + span * i / N, b = a0 + span * (i + 1) / N; seg([cx + Math.cos(a) * r, fl, cz + Math.sin(a) * r], [cx + Math.cos(b) * r, fl, cz + Math.sin(b) * r]); }
        seg([cx - 0.05 * R, fl, cz], [cx + 0.05 * R, fl, cz]); seg([cx, fl, cz - 0.05 * R], [cx, fl, cz + 0.05 * R]);
      } else if (t === 'plumb') {
        const x = rr(-R, R), z = rr(-R, R), h = rr(0.6, 1.6) * R, c = 0.06 * R;
        seg([x, fl, z], [x, fl + h, z]); seg([x - c, fl, z], [x + c, fl, z]); seg([x, fl, z - c], [x, fl, z + c]); seg([x - c * 0.5, fl + h, z], [x + c * 0.5, fl + h, z]);
      } else if (t === 'dash') {
        const a = [rr(-R, R), rr(fl, R), rr(-R, R)], b = [rr(-R, R), rr(fl, R), rr(-R, R)], N = 18;
        for (let i = 0; i < N; i += 2) { const u = i / N, w = (i + 1) / N; seg(a.map((q, k) => q + (b[k] - q) * u), a.map((q, k) => q + (b[k] - q) * w)); }
      } else if (t === 'corners') {
        const L = 0.22 * R;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = [sx * R, fl, sz * R]; seg(p, [p[0] - sx * L, fl, p[2]]); seg(p, [p[0], fl, p[2] - sz * L]); }
      } else if (t === 'frame') {
        const ax = rnd() < 0.5 ? 0 : 2, d = (rnd() < 0.5 ? -1 : 1) * R, H = rr(0.8, 1.5) * R;
        const P = (u, y) => ax === 0 ? [u, y, d] : [d, y, u];
        seg(P(-R, fl), P(-R, fl + H)); seg(P(-R, fl + H), P(rr(-0.2, 0.8) * R, fl + H));
        seg(P(R, fl), P(R, fl + 0.18 * R));
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    spObj = new THREE.LineSegments(g, spMat); spObj.frustumCulled = false; spObj.renderOrder = 0; scene.add(spObj);
  }
  function updateSpace() {
    if (!S.spOn) { if (spObj) spObj.visible = false; return; }
    rebuildSpace(); spObj.visible = true; spMat.color.set(S.draftColor); spMat.opacity = S.spOpacity;
  }
  const GLOBAL_KEYS = new Set(['spOn', 'spCount', 'spSize', 'spSeed', 'spOpacity']);

  let presetCam=true;
  try{const _pc=localStorage.getItem('do93.scroll.cs.presetCam'); if(_pc!==null) presetCam=_pc==='1';}catch(e){}
  const PRESET_KEY='do93.scroll.cs.presets';
  const SEC_KEY='do93.scroll.cs.sections';
  let presets=new Array(NSLOTS).fill(null);
  let storeMode=false,curPreset=-1;
  let morphPair='';
  function capture(){
    return{...JSON.parse(JSON.stringify(S)),hitMorph:{thr:AUD.hitMorph.thr,amt:AUD.hitMorph.amt},shape:offs?Array.from(offs,v=>Math.round(v*1e4)/1e4):null,cam:camera.position.toArray(),camTarget:controls.target.toArray(),camQuat:camera.quaternion.toArray()};
  }
  function shapeFits(p){return p&&p.shape&&offs&&p.shape.length===offs.length;}
  function recall(p){
    const prevArea=S.areaSeed,prevN=S.nColors,prevShade=S.shadeSeed,prevCon=S.conSeed,prevParts=S.echoParts,prevF=S.fEchoParts+'|'+S.fEchoAmount+'|'+S.fEchoSeed;
    for(const k of Object.keys(DEFAULTS)) if(p[k]!==undefined&&!GLOBAL_KEYS.has(k)) S[k]=JSON.parse(JSON.stringify(p[k]));
    if(presetCam&&p.cam) setCamPreset(p);
    if(geo){
      if(S.areaSeed!==prevArea||S.nColors!==prevN) assignAreas();
      if(S.shadeSeed!==prevShade) rollShades(S.shadeSeed);
      if(shapeFits(p)){undoStack.push(offs.slice()); offs.set(p.shape); shapeDirty=true; computeFaceCentersSoon=true;}
      recolor();
    }
    if(geo&&S.conSeed!==prevCon) pickConEdges();
    if(geo&&S.echoParts!==prevParts) rebuildEchoEdges();
    if(geo&&S.fEchoParts+'|'+S.fEchoAmount+'|'+S.fEchoSeed!==prevF) rebuildFaceEchoes();
    applyLook(); syncUI();
  }
  const filled=()=>presets.map((p,i)=>p?i:-1).filter(i=>i>=0);
  const lerpHex=(a,b,t)=>'#'+new THREE.Color(a).lerp(new THREE.Color(b),t).getHexString();
  function presetColors(i){
    const key=i+':'+meshId; if(morphCache.has(key)) return morphCache.get(key);
    const p=presets[i]; const keepA=faceArea.slice(),k1=faceR1.slice(),k2=faceR2.slice(),k3=faceR3.slice(),kb=faceRB.slice();
    const save={areaSeed:S.areaSeed,nColors:S.nColors,shadeSeed:S.shadeSeed};
    S.areaSeed=p.areaSeed;S.nColors=p.nColors;S.shadeSeed=p.shadeSeed; assignAreas(); rollShades(p.shadeSeed);
    const cols=computeFaceColors(p);
    faceArea.set(keepA);faceR1.set(k1);faceR2.set(k2);faceR3.set(k3);faceRB.set(kb); Object.assign(S,save);
    morphCache.set(key,cols); return cols;
  }
  function applyMorph(pos){
    const f=filled(); if(f.length<2||!geo) return;
    const n=f.length,p=((pos%n)+n)%n,i0=Math.floor(p),i1=(i0+1)%n,t=p-i0;
    const A=presets[f[i0]],B=presets[f[i1]];
    const pair=f[i0]+'>'+f[i1]+':'+meshId;
    if(pair!==morphPair){writeColAttr('aColA',presetColors(f[i0]));writeColAttr('aColB',presetColors(f[i1]));morphPair=pair;fade=null;}
    uniforms.uMix.value=t;
    for(const k of['shading','lineOpacity','rotSpeed','scale','echoDelay','echoFeedback','echoOpacity','conLength','conOpacity','fEchoDelay','fEchoFeedback','fEchoOpacity'])
      if(A[k]!==undefined&&B[k]!==undefined) S[k]=lerp(A[k],B[k],t);
    // on/off switches morph as a fade: an OFF side counts as opacity 0; discrete settings come from the nearer preset
    const N=t<0.5?A:B;
    const fadeOn=(onK,opK)=>{if(A[onK]===undefined||B[onK]===undefined) return;
      const a=A[onK]?A[opK]:0,b=B[onK]?B[opK]:0; S[onK]=!!(A[onK]||B[onK]); S[opK]=lerp(a,b,t);};
    fadeOn('fEchoOn','fEchoOpacity'); fadeOn('echoOn','echoOpacity'); fadeOn('conOn','conOpacity');
    for(const k of['fEchoTaps','fEchoColor','echoTaps']) if(N[k]!==undefined) S[k]=N[k];
    if(N.fEchoParts!==undefined&&(N.fEchoParts!==S.fEchoParts||N.fEchoAmount!==S.fEchoAmount||N.fEchoSeed!==S.fEchoSeed)){
      S.fEchoParts=N.fEchoParts; S.fEchoAmount=N.fEchoAmount; S.fEchoSeed=N.fEchoSeed; rebuildFaceEchoes();}
    S.bg=lerpHex(A.bg,B.bg,t); S.lineColor=lerpHex(A.lineColor,B.lineColor,t);
    if(A.draftColor&&B.draftColor) S.draftColor=lerpHex(A.draftColor,B.draftColor,t);
    if(shapeFits(A)&&shapeFits(B)){for(let i=0;i<offs.length;i++) offs[i]=lerp(A.shape[i],B.shape[i],t); shapeDirty=true;}
    if(presetCam&&A.cam&&B.cam) setCamBetween(A,B,t);
    applyLook();
  }
  function savePresetsLocal(){try{localStorage.setItem(PRESET_KEY,JSON.stringify(presets));}catch(e){} morphCache.clear();morphPair='';}
  function loadPresetsLocal(){try{const p=JSON.parse(localStorage.getItem(PRESET_KEY)); if(Array.isArray(p)) presets=p.concat(new Array(NSLOTS).fill(null)).slice(0,NSLOTS);}catch(e){}}

  // ── Session ──────────────────────────────────────────────────────────────────
  function applySession(st){
    if(Array.isArray(st.presets)){presets=st.presets.concat(new Array(NSLOTS).fill(null)).slice(0,NSLOTS); savePresetsLocal();}
    if(st.audio) for(const k of Object.keys(AUD)) if(st.audio[k]!==undefined) AUD[k]=typeof AUD[k]==='object'?{...AUD[k],...st.audio[k]}:st.audio[k];
    AUD.morphOn=true; // website rule: auto morph always on
    S.spOn=true;
    AUD.simple={style:'both',amount:1.0,wild:0.83}; applySimple();
    if(st.current) recall(st.current);
    // Always apply session camera regardless of presetCam
    if(st.current?.cam){camera.position.fromArray(st.current.cam); if(st.current.camTarget) controls.target.fromArray(st.current.camTarget);}
    renderPresets(); syncUI();
  }
  function download(name,text){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}

  // ── UI builder ───────────────────────────────────────────────────────────────
  function $(id){return wrap.querySelector('#'+id);}
  function section(id,title){
    const s=document.createElement('div');s.className='cs-sec';s.id='cs-sec-'+id;
    s.innerHTML=`<div class="cs-hdr"><span>${title}</span><span>▾</span></div><div class="cs-body"></div>`;
    s.querySelector('.cs-hdr').onclick=()=>{s.classList.toggle('collapsed');saveSections();};
    body.appendChild(s); return s.querySelector('.cs-body');
  }
  function row(parent,label,html){const r=document.createElement('div');r.className='c-row';r.innerHTML=`<span class="c-lbl">${label}</span><div class="c-ctrl">${html}</div>`;parent.appendChild(r);return r;}
  const sliders={},sliderEls={};
  function slider(parent,key,label,min,max,step,fmt,get,set,onEnd){
    const r=row(parent,label,`<input type="range" min="${min}" max="${max}" step="${step}"><span class="c-val"></span>`);
    const inp=r.querySelector('input'),val=r.querySelector('.c-val');
    const sync=()=>{const v=get();inp.value=v;val.textContent=fmt(v);};
    inp.oninput=()=>{set(parseFloat(inp.value));val.textContent=fmt(parseFloat(inp.value));};
    if(onEnd) inp.onchange=onEnd;
    sliderEls[key]=r; sliders[key]=sync; sync(); return r;
  }
  function btns(parent,list){const d=document.createElement('div');d.className='btn-row';list.forEach(([t,fn,id])=>{const b=document.createElement('button');b.className='toggle-btn';b.textContent=t;if(id)b.id=id;b.onclick=fn;d.appendChild(b);});parent.appendChild(d);return d;}
  function selectRow(parent,label,id,opts2,get,set){const r=row(parent,label,`<select id="${id}">${opts2.map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select>`);const s=r.querySelector('select');s.value=get();s.onchange=()=>set(s.value);sliders[id]=()=>{s.value=get();};return s;}
  function note(parent,text){const d=document.createElement('div');d.className='c-sub';d.textContent=text;parent.appendChild(d);}
  const f0=v=>String(Math.round(v)),f1=v=>(+v).toFixed(1),f2=v=>(+v).toFixed(2),pct=v=>Math.round(v*100)+'%',sec=v=>(+v).toFixed(1)+' s';
  const ralLabel=hex=>(hex||'').toUpperCase();
  const toHex=c=>'#'+new THREE.Color(c).getHexString();
  function pickColour(el,cur,cb){window.d93OpenCC(el,toHex(cur),hex=>{cb(hex);syncUI();});}
  function group(parent,title,toggleHtml){
    const g=document.createElement('div');g.className='grp';parent.appendChild(g);
    const h=row(g,title,`${toggleHtml||''}<button class="toggle-btn more-btn">more ▸</button>`);h.classList.add('grp-hdr');
    const main=document.createElement('div');main.className='grp-main';g.appendChild(main);
    const more=document.createElement('div');more.className='grp-more';more.style.display='none';g.appendChild(more);
    const mb=h.querySelector('.more-btn');mb.onclick=()=>{const on=more.style.display==='none';more.style.display=on?'flex':'none';mb.textContent=on?'less ▾':'more ▸';mb.classList.toggle('on',on);};
    return {main,more};
  }
  const msFmt=v=>Math.round(v*1000)+' ms';
  function route(parent,key,label,amtMax,amtStep,amtFmt,thrUsed=true,respUsed=false){
    const d=document.createElement('div');d.className='route';d.innerHTML=`<div class="c-sub">${label}</div>`;parent.appendChild(d);
    if(thrUsed) slider(d,key+'Thr','<span class="mini">THR</span>',0,1,0.01,f2,()=>AUD[key].thr,v=>AUD[key].thr=v);
    slider(d,key+'Amt','<span class="mini">AMT</span>',0,amtMax,amtStep,amtFmt,()=>AUD[key].amt,v=>{AUD[key].amt=v; if(key==='hitMorph'){AUD.amtMod.hand=v;if(AUD.amtMod.on){AUD.amtMod.baseMax=v;sliders.modBaseMax&&sliders.modBaseMax();}}});
    if(respUsed) slider(d,key+'Resp','<span class="mini">RESP</span>',0,1,0.01,v=>v<0.15?'smooth':v>0.85?'tight':pct(v),()=>AUD[key].resp??0.5,v=>AUD[key].resp=v);
    return d;
  }

  // ── console layout ───────────────────────────────────────────────────────────
  // PRESETS
  let sb=section('presets','Presets');
  const grid=document.createElement('div');grid.className='preset-grid';sb.appendChild(grid);
  btns(sb,[['Store',()=>{storeMode=!storeMode;$('cs-store-btn').classList.toggle('on',storeMode);},'cs-store-btn'],['Clear all',()=>{if(confirm('Clear all presets?')){presets.fill(null);savePresetsLocal();renderPresets();}}]]);
  note(sb,'Click = recall · Store + click = save · Shift+click = clear · ● = saved in presets');
  row(sb,'Camera',`<button class="toggle-btn" id="cs-pcam-btn">OFF</button><span class="c-sub" style="margin:0">presets move the view</span>`);
  $('cs-pcam-btn').onclick=()=>{presetCam=!presetCam;try{localStorage.setItem('do93.scroll.cs.presetCam',presetCam?'1':'0');}catch(e){}syncUI();};
  slider(sb,'morph','Morph',0,100,0.1,v=>f0(v)+'%',
    ()=>{const n=filled().length;return n>=2?(((morphPos%n)+n)%n)/n*100:0;},
    v=>{const n=filled().length;if(n<2)return;morphPos=morphTarget=v/100*n;morphActive=true;applyMorph(morphPos);syncUI(true);});
  {const G=group(sb,'Auto morph','');
    note(G.main,'The music moves through the presets');
    selectRow(G.main,'Style','cs-m-style',[['both','Glide + jumps'],['glide','Glide'],['jumps','Jumps']],()=>AUD.simple.style,v=>{AUD.simple.style=v;applySimple();});
    slider(G.main,'mAmount','Amount',0,1,0.01,pct,()=>AUD.simple.amount,v=>{AUD.simple.amount=v;applySimple();});
    slider(G.main,'mWild','Wildness',0,1,0.01,v=>v<=0?'steady':pct(v),()=>AUD.simple.wild,v=>{AUD.simple.wild=v;applySimple();});
    selectRow(G.main,'Direction','cs-m-dir',[['fwd','Forward'],['bwd','Backward'],['ping','Ping-pong']],()=>AUD.morphDir,v=>AUD.morphDir=v);
    var advBox=G.more;
  }
  route(advBox,'envMorph','Bass level → glide (presets per second)',20,0.05,v=>v<=0?'off':f2(v),true,true);
  {const rd=route(advBox,'hitMorph','Bass hit → jump (presets per hit)',4,0.05,v=>v<=0?'off':f2(v));
    row(rd,'<span class="mini">RANDOM JUMPS</span>',`<button class="toggle-btn" id="cs-mod-btn">ON</button>`);
    $('cs-mod-btn').classList.toggle('on',AUD.amtMod.on);
    $('cs-mod-btn').onclick=()=>{const m=AUD.amtMod;m.on=!m.on;if(m.on){m.hand=AUD.hitMorph.amt;MOD.next=0;}else{AUD.hitMorph.amt=m.hand;}syncUI();};
    sliders.modBtn=()=>{$('cs-mod-btn').textContent=AUD.amtMod.on?'ON':'OFF';$('cs-mod-btn').classList.toggle('on',AUD.amtMod.on);};
    slider(rd,'modBaseMin','<span class="mini">BASE MIN</span>',0.05,2,0.05,f2,()=>AUD.amtMod.baseMin,v=>AUD.amtMod.baseMin=v);
    slider(rd,'modBaseMax','<span class="mini">BASE MAX</span>',0.05,4,0.05,f2,()=>AUD.amtMod.baseMax,v=>AUD.amtMod.baseMax=v);
    slider(rd,'modSpikeMax','<span class="mini">SPIKE MAX</span>',0.5,4,0.05,f2,()=>AUD.amtMod.spikeMax,v=>AUD.amtMod.spikeMax=v);
    slider(rd,'modEvery','<span class="mini">SPIKE EVERY</span>',2,60,1,v=>f0(v)+' s',()=>AUD.amtMod.every,v=>{AUD.amtMod.every=v;if(MOD.phase==='idle')MOD.next=0;});
    slider(rd,'modSpeed','<span class="mini">SPEED</span>',0.1,3,0.05,f2,()=>AUD.amtMod.speed,v=>AUD.amtMod.speed=v);
  }
  slider(advBox,'morphLag','Morph lag',0,3,0.05,sec,()=>AUD.morphLag,v=>AUD.morphLag=v);

  // COLOURS
  sb=section('colours','Colours');
  const swRow=document.createElement('div');swRow.className='base-row';sb.appendChild(swRow);
  for(let i=0;i<MAXC;i++){
    const d=document.createElement('div');d.className='base-sw';d.id='cs-base-'+i;d.title='Base colour '+(i+1);
    d.onclick=e=>{e.stopPropagation();if(i>=S.nColors)return;pickColour(d,S.colors[i],hex=>{S.colors[i]=hex;recolor(0.25);});};
    swRow.appendChild(d);
  }
  slider(sb,'nColors','Colours',2,MAXC,1,f0,()=>S.nColors,v=>{if((v|0)!==S.nColors){S.nColors=v|0;if(geo){assignAreas();recolor();}syncUI();}});
  btns(sb,[['Generate',generate],['Shuffle shades',shuffleShades]]);
  slider(sb,'shadeRange','Shade range',0,1,0.01,pct,()=>S.shadeRange,v=>{S.shadeRange=v;recolor(0);});
  slider(sb,'hueDrift','Hue drift',0,1,0.01,pct,()=>S.hueDrift,v=>{S.hueDrift=v;recolor(0);});
  slider(sb,'shading','Shading',0,1,0.01,pct,()=>S.shading,v=>{S.shading=v;applyLook();});
  {const G=group(sb,'Colour changes','');
    row(G.main,'Rotate colours',`<button class="toggle-btn" id="cs-rot-down">◀</button><button class="toggle-btn" id="cs-rot-up">▶</button><span class="c-val" id="cs-rot-val">0</span>`);
    $('cs-rot-down').onclick=()=>rotateColors(-1); $('cs-rot-up').onclick=()=>rotateColors(1);
    slider(G.main,'shiftRate','Face shifts',0,30,0.5,v=>v<=0?'off':f1(v)+'/s',()=>S.shiftRate,v=>S.shiftRate=v);
    slider(G.more,'changeTime','Change time',0,4,0.05,v=>v<0.01?'cut':sec(v),()=>S.changeTime,v=>S.changeTime=v);
    slider(G.more,'edgeMix','Edge mix',0,0.6,0.01,pct,()=>S.edgeMix,v=>{S.edgeMix=v;recolor(0);});
    btns(G.more,[['Shift faces now',()=>shiftFaces(Math.max(1,faceTris.length*0.06))]]);
  }
  {const G=group(sb,'Colour echoes',`<button class="toggle-btn" id="cs-fecho-btn">OFF</button>`);
    $('cs-fecho-btn').onclick=()=>{S.fEchoOn=!S.fEchoOn;if(S.fEchoOn) for(const h of history) h.fc=null;syncUI();};
    sliders.fechoBtn=()=>{$('cs-fecho-btn').textContent=S.fEchoOn?'ON':'OFF';$('cs-fecho-btn').classList.toggle('on',S.fEchoOn);};
    slider(G.main,'fEchoOpacity','Opacity',0,1,0.01,pct,()=>S.fEchoOpacity,v=>S.fEchoOpacity=v);
    slider(G.main,'fEchoDelay','Delay time',0.01,1,0.005,msFmt,()=>S.fEchoDelay,v=>S.fEchoDelay=v);
    slider(G.more,'fEchoFeedback','Feedback',0,1,0.01,pct,()=>S.fEchoFeedback,v=>S.fEchoFeedback=v);
    slider(G.more,'fEchoTaps','Taps',1,MAX_FTAPS,1,f0,()=>S.fEchoTaps,v=>S.fEchoTaps=v);
    selectRow(G.more,'Faces','cs-fecho-parts',[['random','Random faces'],['all','Whole mesh'],['selected','Selected faces']],()=>S.fEchoParts,v=>{S.fEchoParts=v;rebuildFaceEchoes();});
    slider(G.more,'fEchoAmount','Amount (random)',0.02,1,0.01,pct,()=>S.fEchoAmount,v=>S.fEchoAmount=v,()=>{if(S.fEchoParts==='random') rebuildFaceEchoes();});
    btns(G.more,[['New faces',()=>{S.fEchoSeed=(Math.random()*1e9)|0;rebuildFaceEchoes();}]]);
    selectRow(G.more,'Colour','cs-fecho-col',[['past','Colour of that moment'],['now','Current colour'],['line','Draft colour']],()=>S.fEchoColor,v=>S.fEchoColor=v);
  }

  // SHAPE
  sb=section('shape','Shape');
  note(sb,'Shift+drag corner = pull/push · Shift+click = select faces · Shift+wheel = falloff · Esc = clear · Cmd+Z = undo');
  slider(sb,'scale','Scale',0.2,3,0.01,f2,()=>S.scale,v=>{S.scale=v;applyLook();});
  slider(sb,'falloff','Falloff',0.02,3,0.01,f2,()=>S.falloff,v=>S.falloff=v);
  btns(sb,[['Undo',undoShape],['Clear selection',clearSel],['Reset shape',resetShape]]);
  {const G=group(sb,'Auto rotate',`<button class="toggle-btn" id="cs-rot-btn">ON</button>`);
    $('cs-rot-btn').onclick=()=>{S.autoRotate=!S.autoRotate;syncUI();};
    slider(G.main,'rotSpeed','Speed',-2,2,0.01,f2,()=>S.rotSpeed,v=>S.rotSpeed=v);
  }

  // LINES
  sb=section('lines','Lines');
  {const G=group(sb,'Mesh lines',`<button class="toggle-btn" id="cs-lines-btn">ON</button>`);
    $('cs-lines-btn').onclick=()=>{S.lines=!S.lines;applyLook();syncUI();};
    slider(G.main,'lineOpacity','Opacity',0,1,0.01,pct,()=>S.lineOpacity,v=>{S.lineOpacity=v;applyLook();});
    row(G.main,'Colour',`<div class="c-swatch" id="cs-line-sw"></div><span class="c-val ral-lbl" id="cs-line-sw-lbl"></span>`);
    $('cs-line-sw').onclick=e=>{e.stopPropagation();pickColour($('cs-line-sw'),S.lineColor,hex=>{S.lineColor=hex;applyLook();});};
  }
  row(sb,'Draft colour',`<div class="c-swatch" id="cs-draft-sw"></div><span class="c-val ral-lbl" id="cs-draft-sw-lbl"></span>`);
  $('cs-draft-sw').onclick=e=>{e.stopPropagation();pickColour($('cs-draft-sw'),S.draftColor,hex=>{S.draftColor=hex;});};
  {const G=group(sb,'Line echoes',`<button class="toggle-btn" id="cs-echo-btn">ON</button>`);
    $('cs-echo-btn').onclick=()=>{S.echoOn=!S.echoOn;syncUI();};
    slider(G.main,'echoOpacity','Opacity',0,1,0.01,pct,()=>S.echoOpacity,v=>S.echoOpacity=v);
    slider(G.main,'echoDelay','Delay time',0.01,1,0.005,msFmt,()=>S.echoDelay,v=>S.echoDelay=v);
    slider(G.more,'echoFeedback','Feedback',0,1,0.01,pct,()=>S.echoFeedback,v=>S.echoFeedback=v);
    slider(G.more,'echoTaps','Taps',1,MAX_TAPS,1,f0,()=>S.echoTaps,v=>S.echoTaps=v);
    selectRow(G.more,'Parts','cs-echo-parts',[['all','Whole mesh'],['selected','Selected faces']],()=>S.echoParts,v=>{S.echoParts=v;rebuildEchoEdges();});
  }
  {const G=group(sb,'Construction',`<button class="toggle-btn" id="cs-con-btn">ON</button>`);
    $('cs-con-btn').onclick=()=>{S.conOn=!S.conOn;syncUI();};
    slider(G.main,'conOpacity','Opacity',0,1,0.01,pct,()=>S.conOpacity,v=>S.conOpacity=v);
    slider(G.main,'conLength','Length',0.2,8,0.05,f2,()=>S.conLength,v=>S.conLength=v);
    slider(G.more,'conCount','Count',1,CON_MAX,1,f0,()=>S.conCount,v=>S.conCount=v);
    row(G.more,'Marks',`<button class="toggle-btn" id="cs-con-marks">MARKS</button>`);$('cs-con-marks').onclick=()=>{S.conMarks=!S.conMarks;syncUI();};
    btns(G.more,[['New lines',()=>{S.conSeed=(Math.random()*1e9)|0;pickConEdges();}]]);
  }

  // SPACE
  sb=section('space','Space');
  row(sb,'Background',`<div class="c-swatch" id="cs-bg-sw"></div><span class="c-val ral-lbl" id="cs-bg-sw-lbl"></span>`);
  $('cs-bg-sw').onclick=e=>{e.stopPropagation();pickColour($('cs-bg-sw'),S.bg,hex=>{S.bg=hex;applyLook();});};
  {const G=group(sb,'Space lines',`<button class="toggle-btn" id="sp-btn">OFF</button>`);
    $('sp-btn').onclick=()=>{S.spOn=!S.spOn;syncUI();};
    sliders.spBtn=()=>{$('sp-btn').textContent=S.spOn?'ON':'OFF';$('sp-btn').classList.toggle('on',S.spOn);};
    slider(G.main,'spOpacity','Opacity',0,1,0.01,pct,()=>S.spOpacity,v=>S.spOpacity=v);
    slider(G.more,'spCount','Elements',1,16,1,f0,()=>S.spCount,v=>S.spCount=v);
    slider(G.more,'spSize','Room size',1.2,5,0.05,f2,()=>S.spSize,v=>S.spSize=v);
    btns(G.more,[['New layout',()=>{S.spSeed=(Math.random()*1e9)|0;}]]);
  }
  btns(sb,[['Reset view',()=>{camera.position.set(0,0,3.4);controls.target.set(0,0,0);pivot.rotation.set(0,0,0);}]]);

  // AUDIO
  sb=section('audio','Audio');
  row(sb,'Transport',`<button class="toggle-btn" id="cs-audio-play">PLAY</button><button class="toggle-btn on" id="cs-audio-loop">LOOP</button><div class="meter"><i id="cs-meter"></i></div>`);
  $('cs-audio-play').onclick=()=>aPlaying?stopAudio():startAudio();
  $('cs-audio-loop').onclick=()=>{aLoop=!aLoop;if(asrc)asrc.loop=aLoop;$('cs-audio-loop').classList.toggle('on',aLoop);};
  {const G=group(sb,'Bass reactions','');
    route(G.main,'hitRotate','Bass hit → rotate colours (steps)',4,1,v=>v<0.5?'off':f0(v));
    route(G.main,'hitShades','Bass hit → shuffle shades (chance)',1,0.01,v=>v<=0?'off':pct(v));
    route(G.main,'hitShift','Bass hit → face shifts (faces)',40,1,v=>v<0.5?'off':f0(v));
    route(G.main,'envScale','Bass level → scale',1,0.01,v=>v<=0?'off':f2(v),true,true);
    route(G.main,'envEcho','Bass level → echo delay (stretch)',4,0.01,v=>v<=0?'off':f2(v),true,true);
    slider(G.more,'audAttack','Attack (all)',0,500,1,v=>f0(v)+' ms',()=>AUD.attack,v=>AUD.attack=v);
    slider(G.more,'audRelease','Release (all)',0,2000,5,v=>f0(v)+' ms',()=>AUD.release,v=>AUD.release=v);
    slider(G.more,'minGap','Min gap (hits)',10,1000,5,v=>f0(v)+' ms',()=>AUD.minGap,v=>AUD.minGap=v);
  }

  // FILE
  sb=section('file','File');
  btns(sb,[['Load file',()=>W('cs-preset-input').click()]]);
  note(sb,'Look = only the current settings on screen (no presets, no audio)');
  btns(sb,[['Save look',()=>download('coloursplash-look.json',JSON.stringify({type:'coloursplash-look',savedAt:new Date().toISOString(),look:capture()},null,1))],['Load look',()=>W('cs-preset-input').click()]]);
  btns(sb,[['Export presets',()=>download('coloursplash-presets.json',JSON.stringify({type:'coloursplash-presets',presets},null,1))],['Import presets',()=>W('cs-preset-input').click()]]);

  // ● in-preset markers
  {const mark=el=>{const r=el&&el.closest('.c-row');if(r) r.classList.add('in-preset');};
    for(const k of Object.keys(DEFAULTS)) if(!GLOBAL_KEYS.has(k)&&sliderEls[k]) mark(sliderEls[k]);
    ['cs-fecho-btn','cs-echo-btn','cs-con-btn','cs-con-marks','cs-lines-btn','cs-rot-btn','cs-line-sw','cs-draft-sw','cs-bg-sw','cs-echo-parts','cs-fecho-parts','cs-fecho-col','cs-rot-up'].forEach(id=>mark($(id)));
    swRow.classList.add('in-preset-row');
  }
  wrap.querySelectorAll('.grp').forEach(g=>{if(!g.querySelector('.grp-more').children.length) g.querySelector('.more-btn').style.display='none';});

  function renderPresets(){
    grid.innerHTML='';
    presets.forEach((p,i)=>{
      const b=document.createElement('button');b.className='preset-slot'+(p?' filled':'')+(i===curPreset?' cur':'');b.textContent=i+1;
      if(p) b.style.boxShadow=`inset 0 -4px 0 ${p.colors[0]}`;
      b.onclick=e=>{
        if(e.shiftKey) presets[i]=null;
        else if(storeMode||!p){presets[i]=capture();storeMode=false;$('cs-store-btn').classList.remove('on');curPreset=i;}
        else{curPreset=i;morphActive=false;morphPair='';recall(p);}
        savePresetsLocal();renderPresets();
      };
      grid.appendChild(b);
    });
  }
  function syncUI(skipMorph){
    for(const[k,fn]of Object.entries(sliders)) if(!(skipMorph&&k==='morph')) fn();
    for(let i=0;i<MAXC;i++){const d=$('cs-base-'+i);d.style.background=S.colors[i];d.classList.toggle('off',i>=S.nColors);}
    const sw=(id,hex)=>{$(id).style.background=toHex(hex);$(id+'-lbl').textContent=ralLabel(toHex(hex));};
    sw('cs-bg-sw',S.bg);sw('cs-line-sw',S.lineColor);sw('cs-draft-sw',S.draftColor);
    const tg=(id,on)=>{const el=$(id);if(!el)return;el.textContent=on?'ON':'OFF';el.classList.toggle('on',on);};
    tg('cs-echo-btn',S.echoOn);tg('cs-con-btn',S.conOn);tg('cs-fecho-btn',S.fEchoOn);tg('cs-mod-btn',AUD.amtMod.on);$('cs-con-marks').classList.toggle('on',S.conMarks);
    sliders.spBtn&&sliders.spBtn();
    $('cs-lines-btn').textContent=S.lines?'ON':'OFF';$('cs-lines-btn').classList.toggle('on',S.lines);
    $('cs-rot-btn').textContent=S.autoRotate?'ON':'OFF';$('cs-rot-btn').classList.toggle('on',S.autoRotate);
    $('cs-rot-val').textContent=S.rotate;
    $('cs-pcam-btn').textContent=presetCam?'ON':'OFF';$('cs-pcam-btn').classList.toggle('on',presetCam);
  }
  let flashT=0;
  const HINT='Tap to play · Z = console · Shift+drag = shape';
  function flash(t){W('cs-hint').textContent=t;flashT=performance.now();}
  function saveSections(){try{localStorage.setItem(SEC_KEY,JSON.stringify([...wrap.querySelectorAll('.cs-sec.collapsed')].map(s=>s.id)));}catch(e){}}
  try{(JSON.parse(localStorage.getItem(SEC_KEY))||[]).forEach(id=>$('cs-'+id.replace(/^cs-/,''))?.classList.add('collapsed'));}catch(e){}

  // console toggle
  function toggleConsole(){
    consoleOpen=!consoleOpen;
    W('cs-console').classList.toggle('open',consoleOpen);
    W('cs-sb-tab').textContent=consoleOpen?'▶':'◀';
    controls.enabled = consoleOpen;
    renderer.domElement.style.touchAction = consoleOpen ? 'none' : 'pan-y';
  }
  W('cs-sb-tab').onclick=toggleConsole;
  document.addEventListener('cs-toggle-console', toggleConsole);

  // preset file import
  W('cs-preset-input').onchange=e=>{
    const f=e.target.files[0]; if(!f) return;
    f.text().then(txt=>{
      try{const st=JSON.parse(txt);
        if(st.type==='coloursplash-session') applySession(st);
        else if(st.type==='coloursplash-look'){recall(st.look);renderPresets();syncUI();flash('Look loaded');}
        else if(st.presets){presets=st.presets.concat(new Array(NSLOTS).fill(null)).slice(0,NSLOTS);savePresetsLocal();renderPresets();}
      }catch(err){console.error(err);}
      e.target.value='';
    });
  };

  // ── Keyboard ─────────────────────────────────────────────────────────────────
  // Shift pauses orbiting — only while console open
  document.addEventListener('keydown',e=>{if(e.key==='Shift'&&consoleOpen) controls.enabled=false;});
  document.addEventListener('keyup',  e=>{if(e.key==='Shift'&&!drag) controls.enabled=consoleOpen;});
  document.addEventListener('blur',   ()=>{if(!drag) controls.enabled=consoleOpen;});

  document.addEventListener('keydown',e=>{
    if(e.target.matches('input,select,textarea')) return;
    // Cmd+Z — undo shape (console must be open, colour picker must be closed)
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){
      if(consoleOpen&&!document.getElementById('d93cc')?.classList.contains('open')){
        e.preventDefault(); undoShape();
      }
      return;
    }
    if(e.metaKey||e.ctrlKey) return;
    // remaining keys only while console is open
    if(!consoleOpen) return;
    if(e.key==='ArrowRight') rotateColors(1);
    else if(e.key==='ArrowLeft') rotateColors(-1);
    else if(e.key.toLowerCase()==='g') generate();
    else if(e.key.toLowerCase()==='s') shuffleShades();
    else if(e.key===' '){e.preventDefault();aPlaying?stopAudio():startAudio();}
    else if(e.key==='Escape') clearSel();
  });

  // ── Barcode overlay: generate bar layout ─────────────────────────────────────
  function generateBcPieces(seed) {
    if (!bcZW || !bcZH) return;
    const bp = BARCODE_PREVIEW;
    const box = { x: bcZW*bp.marginLR, y: bcZH*bp.marginTB,
                  w: bcZW*(1-2*bp.marginLR), h: bcZH*(1-2*bp.marginTB) };
    const p = { pieces:bp.pieces, spread:bp.spread, displace:bp.displace,
                zoom:bp.zoom, opacity:bp.opacity, mono:bp.mono,
                lines:bp.lines, reveal:bp.reveal, bright:bp.bright };
    const rnd = mulberry32(seed * 6151 + 29);
    // vertical bars: Lu=width (filled by bars+gaps), Lc=height (bar length)
    const Lu = box.w, Lc = box.h;
    const N = Math.round(8 + Math.pow(p.pieces, 1.5) * 292);
    // bar widths
    const kR = Math.min(1, p.displace*2), kE = Math.max(0, p.displace*2-1);
    const a = 1 - 2*bp.bcDir;
    const ws = [];
    for (let i = 0; i < N; i++) {
      const t = N>1 ? i/(N-1) : 0.5;
      const g = a*t + (1-Math.abs(a))*(1-Math.abs(2*t-1));
      ws.push(Math.exp(kR*(1-kE)*1.5*(rnd()*2-1) + kE*4*g));
    }
    const mean = ws.reduce((s,w)=>s+w,0)/N;
    // gaps
    const gapR = Math.pow(p.spread,1.3)*2.2;
    const gs = [];
    for (let i = 0; i < N-1; i++)
      gs.push(gapR*mean*Math.exp(bp.bcGapVar*2.2*(rnd()*2-1)));
    const total = ws.reduce((s,w)=>s+w,0) + gs.reduce((s,g)=>s+g,0);
    const k = Lu/total;
    // guard bars
    const guardIdx = new Set();
    if (bp.bcGuard>0.01 && N>=6)
      [0,Math.floor(N/2)-1,N-2].forEach(j=>{guardIdx.add(j);guardIdx.add(j+1);});
    const guardExt = bp.bcGuard*0.22*Lc;
    bcPieces = [];
    let u = box.x;
    for (let i = 0; i < N; i++) {
      const wu = Math.max(0.35, ws[i]*k);
      const step = Math.floor(rnd()*4)/3;
      let lc = Lc*(1-p.lines*0.6*step);
      if (guardIdx.has(i)) lc += guardExt;
      bcPieces.push({
        x: u, y: box.y, w: wu, h: lc,
        tx: box.x + (box.w/N)*i, tw: box.w/N,  // expanded targets
      });
      u += wu + (i < N-1 ? gs[i]*k : 0);
    }
    bcPieces._box = box;
  }

  // ── Barcode overlay: draw each frame ─────────────────────────────────────────
  function drawBcOverlay() {
    if (!bcOverlayActive || !inView) return;
    // regen bars if needed
    if (bcNeedsRegen) {
      bcDpr = Math.min(window.devicePixelRatio||1, 2);
      bcZW = wrap.clientWidth || bcZW;
      bcZH = wrap.clientHeight || bcZH;
      if (!bcZW || !bcZH) return;
      const pw = Math.round(bcZW*bcDpr), ph = Math.round(bcZH*bcDpr);
      if (bcOverlay.width!==pw || bcOverlay.height!==ph) {
        bcOverlay.width=pw; bcOverlay.height=ph;
      }
      generateBcPieces(bcSeed);
      bcNeedsRegen = false;
    }
    if (!bcPieces.length) return;
    const box = bcPieces._box;
    // animation params from transition
    let expandT = 0, alpha = 1;
    if (!_prevMode) {
      if (_prevFade >= 1) {
        bcOverlayActive = false;
        bcOverlay.style.display = 'none';
        return;
      }
      const ft = _prevFade*_prevFade*(3-2*_prevFade);
      expandT = Math.min(1, ft*2);           // bars expand in first half
      alpha = 1 - Math.max(0, (ft-0.5)*2);  // fade out in second half
    }
    bcOctx.setTransform(bcDpr, 0, 0, bcDpr, 0, 0);
    // white background
    bcOctx.globalCompositeOperation = 'source-over';
    bcOctx.globalAlpha = alpha;
    bcOctx.fillStyle = '#FFFFFF';
    bcOctx.fillRect(0, 0, bcZW, bcZH);
    // fill each bar with scene bg colour (WebGL canvas bg is transparent, so holes → white)
    bcOctx.globalCompositeOperation = 'source-over';
    bcOctx.globalAlpha = alpha;
    bcOctx.fillStyle = S.bg;
    for (const bar of bcPieces) {
      let bx=bar.x, bw=bar.w, bh=bar.h;
      if (expandT>0) {
        bx = bar.x + (bar.tx-bar.x)*expandT;
        bw = bar.w + (bar.tw-bar.w)*expandT;
        bh = bar.h + (box.h-bar.h)*expandT;
      }
      bcOctx.fillRect(bx, bar.y, bw, bh);
    }
    // borders (thin black lines at bar edges)
    if (BARCODE_PREVIEW.borderWidth>0) {
      bcOctx.globalCompositeOperation = 'source-over';
      bcOctx.globalAlpha = alpha;
      bcOctx.strokeStyle = '#000000';
      bcOctx.lineWidth = BARCODE_PREVIEW.borderWidth/bcDpr;
      bcOctx.imageSmoothingEnabled = false;
      for (const bar of bcPieces) {
        let bx=bar.x, bw=bar.w, bh=bar.h;
        if (expandT>0) {
          bx = bar.x + (bar.tx-bar.x)*expandT;
          bw = bar.w + (bar.tw-bar.w)*expandT;
          bh = bar.h + (box.h-bar.h)*expandT;
        }
        bcOctx.strokeRect(bx, bar.y, bw, bh);
      }
    }
    bcOctx.globalCompositeOperation = 'source-over';
    bcOctx.globalAlpha = 1;
  }

  // ── Frame loop ────────────────────────────────────────────────────────────────
  let inView=false, rafId=null;
  let last=performance.now(),fpsAcc=0,fpsN=0,shiftAcc=0,env=0;
  function scheduleRaf(){if(rafId||!inView) return; rafId=requestAnimationFrame(frame);}
  function frame(now){
    rafId=null;
    if(!inView){return;}
    const dt=Math.min(0.1,(now-last)/1000); last=now;
    if(!_prevMode&&_prevFade<1){
      _prevFade=Math.min(1,_prevFade+dt);
      const ft=_prevFade*_prevFade*(3-2*_prevFade);
      root.dispatchEvent(new CustomEvent('plyp-bg',{bubbles:true,detail:lerpHex(bcOverlayActive?'#FFFFFF':_prevBg,_sessBg||S.bg,ft)}));
      if(_sessCamP.lengthSq()>0){camera.position.lerpVectors(_prevCamP,_sessCamP,ft);controls.target.lerpVectors(_prevCamT,_sessCamT,ft);}
    }
    const rawBass=readBass();
    {const tc=rawBass>bassF?AUD.attack:AUD.release; bassF=tc<1?rawBass:bassF+(rawBass-bassF)*(1-Math.exp(-dt*1000/tc));}
    const bass=bassF;
    env=bass>env?bass:lerp(env,bass,1-Math.exp(-dt/0.08));
    amtModStep(dt,now);
    if(aPlaying){audioHits(bass,now);} bassPrev=bass;
    const mi=W('cs-meter'); if(mi) mi.style.width=(env*100).toFixed(0)+'%';
    if(fade){const t=Math.min(1,(now-fade.t0)/fade.dur); uniforms.uMix.value=t*t*(3-2*t); if(t>=1) fade=null;}
    if(S.shiftRate>0&&geo){shiftAcc+=S.shiftRate*dt; if(shiftAcc>=1){shiftFaces(Math.floor(shiftAcc));shiftAcc-=Math.floor(shiftAcc);}}
    const eScale=routeEnv('envScale',bass,dt),eMorph=routeEnv('envMorph',bass,dt),eEcho=routeEnv('envEcho',bass,dt);
    pivot.scale.setScalar(S.scale*(1+(AUD.envScale.amt>0?eScale*AUD.envScale.amt*0.5:0)));
    const nF=filled().length;
    if(aPlaying&&AUD.morphOn&&AUD.envMorph.amt>0&&nF>=2) morphDirStep(eMorph*AUD.envMorph.amt*dt);
    const lagEff=AUD.amtMod.on&&AUD.morphOn?AUD.morphLag+(0.04-AUD.morphLag)*Math.min(1,MOD.spike):AUD.morphLag;
    if(morphActive&&nF>=2){
      const kl=lagEff<0.01?1:1-Math.exp(-dt/lagEff);
      const prev=morphPos; morphPos=lerp(morphPos,morphTarget,kl);
      if(Math.abs(morphPos-prev)>1e-5){applyMorph(morphPos);sliders.morph&&sliders.morph();}
    }
    if(shapeDirty){applyShape();shapeDirty=false;}
    if(computeFaceCentersSoon&&!drag){computeFaceCenters();computeFaceCentersSoon=false;}
    if(linesDirty) rebuildLines();
    if(_prevFade<1){
      _prevAxisT+=dt*0.07;
      const at=_prevAxisT,pax=Math.sin(at*0.7),pay=Math.sin(at*1.0+1.2),paz=Math.sin(at*0.4+2.5);
      const plen=Math.sqrt(pax*pax+pay*pay+paz*paz)||1;
      _prevV.set(pax/plen,pay/plen,paz/plen);
      _prevQ.setFromAxisAngle(_prevV,(_prevMode?1:1-_prevFade)*0.15*dt);
      pivot.quaternion.premultiply(_prevQ);
      if(_prevMode){
        if(_glitchActive){
          _glitchElapsed+=dt;
          while(_glitchFired<_glitchN&&_glitchElapsed>=_glitchFired*_glitchInterval){
            const ang=(GLITCH.angMin+Math.random()*(GLITCH.angMax-GLITCH.angMin))*Math.PI/180*(Math.random()<0.5?1:-1);
            _gAx.set(Math.random()*2-1,Math.random()*2-1,Math.random()*2-1).normalize();
            _gQ.setFromAxisAngle(_gAx,ang);pivot.quaternion.premultiply(_gQ);_glitchFired++;
          }
          if(_glitchFired>=_glitchN)_glitchActive=false;
        }else{
          _glitchT+=dt;
          if(_glitchT>=_glitchNext){
            _glitchT=0;_glitchNext=GLITCH.minI+Math.random()*(GLITCH.maxI-GLITCH.minI);
            _glitchN=GLITCH.snapsMin+Math.floor(Math.random()*(GLITCH.snapsMax-GLITCH.snapsMin+1));
            const dur=(GLITCH.durMin+Math.random()*(GLITCH.durMax-GLITCH.durMin))/1000;
            _glitchInterval=_glitchN>1?dur/(_glitchN-1):dur;
            _glitchElapsed=0;_glitchFired=0;
            if(BARCODE_PREVIEW.recutOnGlitch&&bcOverlayActive){bcSeed=(Math.random()*1e9)|0;bcNeedsRegen=true;}
            _glitchActive=true;
          }
        }
      }
    } else if(S.autoRotate&&!drag){
      pivot.rotation.y+=S.rotSpeed*dt;
    }
    if(camDriven) camDriven=false; else controls.update();
    if(geo){recordHistory(now);const dm=1+(AUD.envEcho.amt>0?eEcho*AUD.envEcho.amt:0);updateEchoes(now,dm);updateFaceEchoes(now,dm);updateCon();}
    updateSpace();
    renderer.render(scene,camera);
    if(bcOverlayActive) drawBcOverlay();
    fpsAcc+=dt;fpsN++;
    if(fpsAcc>0.5){const fps=W('cs-st-fps');if(fps)fps.textContent=Math.round(fpsN/fpsAcc);fpsAcc=0;fpsN=0;}
    if(flashT&&now-flashT>2500){W('cs-hint').textContent=HINT;flashT=0;}
    rafId=requestAnimationFrame(frame);
  }

  // IntersectionObserver — pause when off-screen; close console if scrolled away
  new IntersectionObserver(entries=>{
    inView=entries[0].isIntersecting;
    if(inView&&!rafId) scheduleRaf();
    if(!inView&&consoleOpen) toggleConsole();
  },{threshold:0.01}).observe(root);

  // tap-to-start audio
  renderer.domElement.addEventListener('click',()=>{
    _prevMode=false;
    if(!aPlaying&&abuf) startAudio();
    else if(!abuf&&!aPlaying) ensureCtx(); // unlock AudioContext early
  });

  // ── Init ──────────────────────────────────────────────────────────────────────
  loadPresetsLocal();
  setMesh(demoMesh(),'demo',null);
  renderPresets(); syncUI();

  // Load session + mesh from CDN
  const sessionUrl = opts.sessionUrl || opts.CS_SESSION || '';
  const meshUrl    = opts.meshUrl    || opts.CS_MESH_URL || '';
  const audioUrl   = opts.audioUrl   || opts.CS_AUDIO_URL || '';

  const previewLookUrl=opts.previewLookUrl||opts.CS_PREVIEW_LOOK||'';
  if(previewLookUrl){
    fetch(previewLookUrl).then(r=>r.json()).then(d=>{
      _prevLook=d.look||d;
      if(_prevMode&&geo) applyPreviewLook(_prevLook);
    }).catch(e=>console.warn('CS preview look load failed:',e));
  }
  if(sessionUrl){
    fetch(sessionUrl).then(r=>r.json()).then(st=>{
      applySession(st);
      _sessBg=S.bg;
      _sessCamP.copy(camera.position); _sessCamT.copy(controls.target);
      if(_prevLook&&_prevMode) applyPreviewLook(_prevLook);
    }).catch(e=>console.warn('CS session load failed:',e));
  }
  if(meshUrl){
    loadMeshUrl(meshUrl).then(()=>{
      if(_prevLook&&_prevMode) applyPreviewLook(_prevLook);
    }).catch(e=>console.warn('CS mesh load failed:',e));
  }
  if(audioUrl){
    // Prefetch audio bytes; decode on first tap to avoid blocking
    xhrLoad(audioUrl).then(ab=>{
      if(!actx) ensureCtx();
      return new Promise((res,rej)=>actx.decodeAudioData(ab.slice(0),res,rej));
    }).then(buf=>{
      abuf=buf;
      W('cs-hint').textContent=HINT;
    }).catch(e=>console.warn('CS audio load failed:',e));
  }

  // expose internals for Z/C console (compatible with existing scroll page)
  root._cs={S,AUD,generate,shuffleShades,rotateColors,shiftFaces,presets:()=>presets,offs:()=>offs,undoShape,resetShape,applyLook};
}
