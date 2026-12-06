
import * as THREE from 'three';
import { OrbitControls }  from 'three/addons/controls/OrbitControls.js';
import { PLYLoader }      from 'three/addons/loaders/PLYLoader.js';
import { OBJLoader }      from 'three/addons/loaders/OBJLoader.js';
import { mergeVertices }  from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { Line2NodeMaterial }  from 'three/webgpu';
import { LineSegments2 }      from 'three/addons/lines/webgpu/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { WireframeGeometry2 } from 'three/addons/lines/WireframeGeometry2.js';
import { mx_noise_vec3, positionLocal, time, uniform } from 'three/tsl';

let GaussianSplatPLYLoader = null;
let GaussianSplatClass     = null;
async function ensureSplatLoaders() {
  if (GaussianSplatPLYLoader) return;
  const [m1, m2] = await Promise.all([
    import('three/addons/loaders/GaussianSplatPLYLoader.js'),
    import('three/addons/objects/GaussianSplat.js'),
  ]);
  GaussianSplatPLYLoader = m1.GaussianSplatPLYLoader;
  GaussianSplatClass     = m2.GaussianSplat;
}

// ── RAL Classic 216 ───────────────────────────────────────────────────────────
const RAL = {
  'Yellow': [
    ['1000','#BEBD7F','Green beige'],['1001','#C2B078','Beige'],['1002','#C6A664','Sand yellow'],
    ['1003','#E5BE01','Signal yellow'],['1004','#CDA434','Golden yellow'],['1005','#A98307','Honey yellow'],
    ['1006','#E4A010','Maize yellow'],['1007','#DC9D00','Daffodil yellow'],['1011','#8A6642','Brown beige'],
    ['1012','#C7B446','Lemon yellow'],['1013','#EAE6CA','Oyster white'],['1014','#E1CC4F','Ivory'],
    ['1015','#E6D690','Light ivory'],['1016','#EDFF21','Sulfur yellow'],['1017','#F5D033','Saffron yellow'],
    ['1018','#F8F32B','Zinc yellow'],['1019','#9E9764','Grey beige'],['1020','#999950','Olive yellow'],
    ['1021','#F3DA0B','Rape yellow'],['1023','#FAD201','Traffic yellow'],['1024','#AEA04B','Ochre yellow'],
    ['1026','#FFFF00','Luminous yellow'],['1027','#9D9101','Curry'],['1028','#F4A900','Melon yellow'],
    ['1032','#D6AE01','Broom yellow'],['1033','#F3A505','Dahlia yellow'],['1034','#EFA94A','Pastel yellow'],
    ['1035','#6A5D4D','Pearl beige'],['1036','#705335','Pearl gold'],['1037','#F39F18','Sun yellow'],
  ],
  'Orange': [
    ['2000','#ED760E','Yellow orange'],['2001','#C93C20','Red orange'],['2002','#CB2821','Vermilion'],
    ['2003','#FF7514','Pastel orange'],['2004','#F44611','Pure orange'],['2005','#FF2301','Luminous orange'],
    ['2007','#FFA420','Luminous bright orange'],['2008','#F75E25','Bright red orange'],
    ['2009','#F54021','Traffic orange'],['2010','#D84B20','Signal orange'],
    ['2011','#EC7C26','Deep orange'],['2012','#E55137','Salmon orange'],['2013','#C35831','Pearl orange'],
  ],
  'Red': [
    ['3000','#AF2B1E','Flame red'],['3001','#A52019','Signal red'],['3002','#A2231D','Carmine red'],
    ['3003','#9B111E','Ruby red'],['3004','#75151E','Purple red'],['3005','#5E2129','Wine red'],
    ['3007','#412227','Black red'],['3009','#642424','Oxide red'],['3011','#781F19','Brown red'],
    ['3012','#C1876B','Beige red'],['3013','#A12312','Tomato red'],['3014','#D36E70','Antique pink'],
    ['3015','#EA899A','Light pink'],['3016','#B32821','Coral red'],['3017','#E63244','Rose'],
    ['3018','#D53032','Strawberry red'],['3020','#CC0605','Traffic red'],['3022','#D95030','Salmon pink'],
    ['3024','#F80000','Luminous red'],['3026','#FE0000','Luminous bright red'],
    ['3027','#C51D34','Raspberry red'],['3028','#CB3234','Pure red'],
    ['3031','#B32428','Orient red'],['3032','#721422','Pearl ruby red'],['3033','#B44C43','Pearl pink'],
  ],
  'Violet': [
    ['4001','#6D3F5B','Red lilac'],['4002','#922B3E','Red violet'],['4003','#DE4C8A','Heather violet'],
    ['4004','#641C34','Claret violet'],['4005','#6C4675','Blue lilac'],['4006','#A03472','Traffic purple'],
    ['4007','#4A192C','Purple violet'],['4008','#924E7D','Signal violet'],['4009','#A18594','Pastel violet'],
    ['4010','#CF3476','Telemagenta'],['4011','#8673A1','Pearl violet'],['4012','#6C6874','Pearl blackberry'],
  ],
  'Blue': [
    ['5000','#354D73','Violet blue'],['5001','#1F3438','Green blue'],['5002','#20214F','Ultramarine blue'],
    ['5003','#1D1E33','Sapphire blue'],['5004','#18171C','Black blue'],['5005','#1E2460','Signal blue'],
    ['5007','#3E5F8A','Brillant blue'],['5008','#26252D','Grey blue'],['5009','#025669','Azure blue'],
    ['5010','#0E294B','Gentian blue'],['5011','#231A24','Steel blue'],['5012','#3B83BD','Light blue'],
    ['5013','#1E213D','Cobalt blue'],['5014','#606E8C','Pigeon blue'],['5015','#2271B3','Sky blue'],
    ['5017','#063971','Traffic blue'],['5018','#3F888F','Turquoise blue'],['5019','#1B5583','Capri blue'],
    ['5020','#1D334A','Ocean blue'],['5021','#256D7B','Water blue'],['5022','#252850','Night blue'],
    ['5023','#49678D','Distant blue'],['5024','#5D9B9B','Pastel blue'],
    ['5025','#2A6478','Pearl gentian blue'],['5026','#102C54','Pearl night blue'],
  ],
  'Green': [
    ['6000','#316650','Patina green'],['6001','#287233','Emerald green'],['6002','#2D572C','Leaf green'],
    ['6003','#424632','Olive green'],['6004','#1F3A3D','Blue green'],['6005','#2F4538','Moss green'],
    ['6006','#3E3B32','Grey olive'],['6007','#343B29','Bottle green'],['6008','#39352A','Brown green'],
    ['6009','#31372B','Fir green'],['6010','#35682D','Grass green'],['6011','#587246','Reseda green'],
    ['6012','#343E40','Black green'],['6013','#6C7156','Reed green'],['6014','#47402E','Yellow olive'],
    ['6015','#3B3C36','Black olive'],['6016','#1E5945','Turquoise green'],['6017','#4C9141','May green'],
    ['6018','#57A639','Yellow green'],['6019','#BDECB6','Pastel green'],['6020','#2E3A23','Chrome green'],
    ['6021','#89AC76','Pale green'],['6022','#25221B','Olive drab'],['6024','#308446','Traffic green'],
    ['6025','#3D642D','Fern green'],['6026','#015D52','Opal green'],['6027','#84C3BE','Light green'],
    ['6028','#2C5545','Pine green'],['6029','#20603D','Mint green'],['6032','#317F43','Signal green'],
    ['6033','#497E76','Mint turquoise'],['6034','#7FB5B5','Pastel turquoise'],
    ['6035','#1C542D','Pearl green'],['6036','#193737','Pearl opal green'],
    ['6037','#008F39','Pure green'],['6038','#00BB2D','Luminous green'],
  ],
  'Grey': [
    ['7000','#78858B','Squirrel grey'],['7001','#8A9597','Silver grey'],['7002','#817F68','Olive grey'],
    ['7003','#7D7F7D','Moss grey'],['7004','#9EA0A1','Signal grey'],['7005','#6C7059','Mouse grey'],
    ['7006','#756F61','Beige grey'],['7008','#745F3D','Khaki grey'],['7009','#5B6259','Green grey'],
    ['7010','#575D57','Tarpaulin grey'],['7011','#555D61','Iron grey'],['7012','#596163','Basalt grey'],
    ['7013','#555F54','Brown grey'],['7015','#51565C','Slate grey'],['7016','#373F43','Anthracite grey'],
    ['7021','#2E3234','Black grey'],['7022','#4C4F4E','Umbra grey'],['7023','#818479','Concrete grey'],
    ['7024','#474A51','Graphite grey'],['7026','#374447','Granite grey'],['7030','#8B8C7A','Stone grey'],
    ['7031','#474B4E','Blue grey'],['7032','#B8B799','Pebble grey'],['7033','#7D8471','Cement grey'],
    ['7034','#8F8B66','Yellow grey'],['7035','#D7D7D7','Light grey'],['7036','#7F7679','Platinum grey'],
    ['7037','#7D7F7D','Dusty grey'],['7038','#B5B8B1','Agate grey'],['7039','#6C6960','Quartz grey'],
    ['7040','#9DA3A6','Window grey'],['7042','#8D948D','Traffic grey A'],['7043','#4E5452','Traffic grey B'],
    ['7044','#CAC4B0','Silk grey'],['7045','#909090','Telegrey 1'],['7046','#82898F','Telegrey 2'],
    ['7047','#D0D0D0','Telegrey 4'],['7048','#898176','Pearl mouse grey'],
  ],
  'Brown': [
    ['8000','#826C34','Green brown'],['8001','#955F20','Ochre brown'],['8002','#6C3B2A','Signal brown'],
    ['8003','#734222','Clay brown'],['8004','#8E402A','Copper brown'],['8007','#59351F','Fawn brown'],
    ['8008','#6F4F28','Olive brown'],['8011','#5B3A29','Nut brown'],['8012','#592321','Red brown'],
    ['8014','#382C1E','Sepia brown'],['8015','#633A34','Chestnut brown'],['8016','#4C2F27','Mahogany brown'],
    ['8017','#45322E','Chocolate brown'],['8019','#403A3A','Grey brown'],['8022','#212121','Black brown'],
    ['8023','#A65E2E','Orange brown'],['8024','#79553D','Beige brown'],
    ['8025','#755C48','Pale brown'],['8028','#4E3B31','Terra brown'],['8029','#763C28','Pearl copper'],
  ],
  'White & Black': [
    ['9001','#FDF4E3','Cream'],['9002','#E7EBDA','Grey white'],['9003','#F4F4F4','Signal white'],
    ['9004','#282828','Signal black'],['9005','#0A0A0A','Jet black'],
    ['9006','#A5A5A5','White aluminium'],['9007','#8F8F8F','Grey aluminium'],
    ['9010','#FFFFFF','Pure white'],['9011','#1C1C1C','Graphite black'],
    ['9012','#F6F6F6','Cleanroom white'],['9016','#F6F6F6','Traffic white'],
    ['9017','#1E1E1E','Traffic black'],['9018','#D7D7D7','Papyrus white'],
    ['9022','#9E9E9E','Pearl light grey'],['9023','#828282','Pearl dark grey'],
  ],
};

// ── Gaussian splat detection ──────────────────────────────────────────────────
const SPLAT_REQUIRED = ['scale_0','scale_1','scale_2','rot_0','rot_1','rot_2','rot_3','f_dc_0','f_dc_1','f_dc_2','opacity'];
function isGaussianSplatPLY(buffer) {
  const bytes = new Uint8Array(buffer);
  const scan = Math.min(bytes.length, 1 << 20);
  const marker = 'end_header';
  let end = scan;
  for (let i = 0; i <= scan - marker.length; i++) {
    let ok = true;
    for (let j = 0; j < marker.length; j++) { if (bytes[i+j] !== marker.charCodeAt(j)) { ok=false; break; } }
    if (ok) { end = i + marker.length; break; }
  }
  const header = new TextDecoder().decode(bytes.subarray(0, end));
  return SPLAT_REQUIRED.every(p => header.includes(p));
}

// ── PLY binary utilities ──────────────────────────────────────────────────────
const PLY_TYPE_SZ = { float:4,int:4,uint:4,double:8,uchar:1,char:1,short:2,ushort:2,int8:1,uint8:1,int16:2,uint16:2,int32:4,uint32:4,float32:4,float64:8 };

function findPLYHeaderEnd(bytes) {
  const pat = [101,110,100,95,104,101,97,100,101,114]; // "end_header"
  outer: for (let i = 0; i <= bytes.length - pat.length; i++) {
    for (let j = 0; j < pat.length; j++) if (bytes[i+j] !== pat[j]) continue outer;
    let e = i + pat.length;
    if (e < bytes.length && bytes[e] === 13) e++;
    if (e < bytes.length && bytes[e] === 10) e++;
    return e;
  }
  return 0;
}

function parsePLYInfo(buffer) {
  const bytes     = new Uint8Array(buffer);
  const headerEnd = findPLYHeaderEnd(bytes);
  const header    = new TextDecoder().decode(bytes.subarray(0, headerEnd));
  const vcM       = header.match(/element vertex (\d+)/);
  const vertCount = vcM ? parseInt(vcM[1]) : 0;
  const vsStart   = header.indexOf('element vertex');
  const vsEnd     = header.indexOf('\nelement ', vsStart + 10);
  const vsec      = vsEnd === -1 ? header.substring(vsStart) : header.substring(vsStart, vsEnd);
  const propRx    = /property (\w+) (\w+)/g;
  const properties = [];
  let stride = 0, m;
  while ((m = propRx.exec(vsec)) !== null) {
    const type = m[1], name = m[2];
    const size = PLY_TYPE_SZ[type] || 4;
    properties.push({ type, name, offset: stride, size });
    stride += size;
  }
  return { headerEnd, vertCount, stride, header, properties };
}

// Fast position parser: uses Float32Array typed view when stride is 4-byte aligned.
function parsePLYPositionsFast(buffer, info) {
  const { headerEnd, vertCount, stride, properties } = info;
  if (vertCount === 0) return new Float32Array(0);
  const xp = properties.find(p => p.name === 'x');
  const yp = properties.find(p => p.name === 'y');
  const zp = properties.find(p => p.name === 'z');
  if (!xp || !yp || !zp) return new Float32Array(0);
  const pos = new Float32Array(vertCount * 3);
  if (xp.size === 4 && yp.size === 4 && zp.size === 4 && stride % 4 === 0) {
    const dataBytes = buffer.slice(headerEnd, headerEnd + vertCount * stride);
    const data = new Float32Array(dataBytes);
    const sf = stride / 4, xf = xp.offset / 4, yf = yp.offset / 4, zf = zp.offset / 4;
    for (let i = 0; i < vertCount; i++) {
      const b = i * sf;
      pos[i*3] = data[b+xf]; pos[i*3+1] = data[b+yf]; pos[i*3+2] = data[b+zf];
    }
  } else {
    const dv = new DataView(buffer);
    for (let i = 0; i < vertCount; i++) {
      const base = headerEnd + i * stride;
      pos[i*3]   = dv.getFloat32(base + xp.offset, true);
      pos[i*3+1] = dv.getFloat32(base + yp.offset, true);
      pos[i*3+2] = dv.getFloat32(base + zp.offset, true);
    }
  }
  return pos;
}

function createSubsetPLY(buffer, indices, info) {
  const bytes     = new Uint8Array(buffer);
  const { headerEnd, stride, header } = info;
  const newHeader = header.replace(/element vertex \d+/, `element vertex ${indices.length}`);
  const newHdrB   = new TextEncoder().encode(newHeader);
  const out       = new Uint8Array(newHdrB.length + indices.length * stride);
  out.set(newHdrB, 0);
  let off = newHdrB.length;
  for (let k = 0; k < indices.length; k++) {
    const src = headerEnd + indices[k] * stride;
    out.set(bytes.subarray(src, src + stride), off);
    off += stride;
  }
  return out.buffer;
}

// ── Seeded reservoir sampling ─────────────────────────────────────────────────
function mulberry32(seed) {
  let s = seed >>> 0;
  return () => { s=(s+0x6D2B79F5)>>>0; let t=Math.imul(s^s>>>15,1|s); t=(t+Math.imul(t^t>>>7,61|t))^t; return ((t^t>>>14)>>>0)/4294967296; };
}
function seededSubset(total, pct, seed) {
  const k = pct >= 100 ? total : Math.max(1, Math.floor(total * pct / 100));
  if (k >= total) {
    const a = new Int32Array(total);
    for (let i = 0; i < total; i++) a[i] = i;
    return a;
  }
  const rand = mulberry32(seed);
  const res  = new Int32Array(k);
  for (let i = 0; i < k; i++) res[i] = i;
  for (let i = k; i < total; i++) { const j = Math.floor(rand()*(i+1)); if (j < k) res[j] = i; }
  return res.sort((a,b) => a-b);
}

// ── Spatial grid + k-nearest-neighbour wireframe ──────────────────────────────
class SpatialGrid {
  constructor(positions, cellSize) {
    this.p = positions; this.cs = cellSize; this.cells = new Map();
    const n = positions.length / 3;
    for (let i = 0; i < n; i++) {
      const key = this._key(positions[i*3], positions[i*3+1], positions[i*3+2]);
      let c = this.cells.get(key);
      if (!c) { c = []; this.cells.set(key, c); }
      c.push(i);
    }
  }
  _key(x,y,z) { return (Math.floor(x/this.cs)|0)+','+(Math.floor(y/this.cs)|0)+','+(Math.floor(z/this.cs)|0); }
  queryNeighbors(i, k) {
    const { p, cs, cells } = this;
    const px=p[i*3], py=p[i*3+1], pz=p[i*3+2];
    const cx=Math.floor(px/cs)|0, cy=Math.floor(py/cs)|0, cz=Math.floor(pz/cs)|0;
    const cands = [];
    for (let dx=-1;dx<=1;dx++) for (let dy=-1;dy<=1;dy++) for (let dz=-1;dz<=1;dz++) {
      const c = cells.get((cx+dx)+','+(cy+dy)+','+(cz+dz));
      if (c) for (const j of c) if (j !== i) cands.push(j);
    }
    const slice = cands.length > 500 ? cands.slice(0, 500) : cands;
    return slice
      .map(j => { const dx=px-p[j*3],dy=py-p[j*3+1],dz=pz-p[j*3+2]; return {j,d2:dx*dx+dy*dy+dz*dz}; })
      .sort((a,b) => a.d2-b.d2).slice(0,k).map(e => e.j);
  }
}

function buildNeighborWireframeGeo(positions, k, maxEdge) {
  const n = positions.length / 3;
  if (n < 2) return null;
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity,minZ=Infinity,maxZ=-Infinity;
  for (let i=0;i<n;i++) { const x=positions[i*3],y=positions[i*3+1],z=positions[i*3+2]; if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;if(z<minZ)minZ=z;if(z>maxZ)maxZ=z; }
  const diag = Math.sqrt((maxX-minX)**2+(maxY-minY)**2+(maxZ-minZ)**2) || 1;
  const grid = new SpatialGrid(positions, diag / Math.cbrt(n) * 2.0);
  const posArr = [], maxD2 = maxEdge * maxEdge, MAX_EDGES = 600_000;
  for (let i=0; i<n && posArr.length/6 < MAX_EDGES; i++) {
    for (const j of grid.queryNeighbors(i, k)) {
      if (j <= i) continue;
      const dx=positions[i*3]-positions[j*3], dy=positions[i*3+1]-positions[j*3+1], dz=positions[i*3+2]-positions[j*3+2];
      if (dx*dx+dy*dy+dz*dz <= maxD2) posArr.push(positions[i*3],positions[i*3+1],positions[i*3+2],positions[j*3],positions[j*3+1],positions[j*3+2]);
    }
  }
  if (!posArr.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(posArr), 3));
  return geo;
}

// ── Main ──────────────────────────────────────────────────────────────────────

// ══ [scroll port] HTML template (from PLY_Viewer.html, ids prefixed "plyp-") ═════════════════════
const TEMPLATE = `<div id="plyp-viewer">
  <div id="plyp-canvas-container">
    <div id="plyp-upload-area">
      <div class="upload-hint">Drop a PLY, OBJ or GLB file, or click to browse</div>
      <button id="plyp-upload-btn">OPEN FILE &uarr;</button>
    </div>
    <input type="file" id="plyp-file-input" accept=".ply,.obj,.glb" style="display:none">
    <div id="plyp-loader" class="plyp-loader show">LOADING</div>
    <div id="plyp-drop-overlay">DROP PLY, OBJ OR GLB FILE</div>
    <div id="plyp-status-bar">
      <span class="st-label">FILE <span class="st-val" id="plyp-st-file">—</span></span>
      <span class="st-label">VISIBLE <span class="st-val" id="plyp-st-verts">—</span></span>
      <span class="st-label">FACES <span class="st-val" id="plyp-st-faces">—</span></span>
      <span class="st-label">MODE <span class="st-val" id="plyp-st-mode">—</span></span>
    </div>
  </div>

  <div id="plyp-console">
    <div id="plyp-sb-tab">&#9654;</div>
    <div id="plyp-console-header" style="display:none">
      <span class="con-title">Parameters</span>
      <span id="plyp-console-toggle">&#9662;</span>
    </div>
    <div id="plyp-console-body">

      <!-- FILE -->
      <div class="cs-sec">
        <div class="cs-hdr" data-sec="file">FILE <span class="cs-arr">&#9660;</span></div>
        <div class="cs-body" id="plyp-cs-file">
          <div class="c-row">
            <span class="c-lbl">Load</span>
            <div class="c-ctrl">
              <button class="toggle-btn" data-plyp-click="file-input">LOAD FILE</button>
            </div>
          </div>
          <!-- [scroll port] load from URLs (Bunny) -->
          <div class="c-row c-stack plyp-url-rows">
            <span class="c-lbl">Session URL</span>
            <input class="plyp-url" id="plyp-url-session" type="url" spellcheck="false" placeholder="session.json URL">
            <span class="c-lbl">Mesh URL</span>
            <input class="plyp-url" id="plyp-url-mesh" type="url" spellcheck="false" placeholder="GLB / OBJ URL">
            <span class="c-lbl">Audio URL</span>
            <input class="plyp-url" id="plyp-url-audio" type="url" spellcheck="false" placeholder="MP3 URL">
            <div class="c-ctrl"><button class="toggle-btn" id="plyp-url-load-btn">LOAD</button></div>
          </div>
          <!-- OBJ LIST — obj type only -->
          <div id="plyp-obj-list-section" style="display:none">
            <div id="plyp-obj-list"></div>
            <div class="c-row" id="plyp-obj-fader-row" style="display:none">
              <span class="c-lbl">OBJ</span>
              <div class="c-ctrl">
                <input type="range" id="plyp-obj-fader" min="1" max="1" value="1" step="1">
                <span class="c-val" id="plyp-obj-fader-val">1 / 1</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- LOOK -->
      <div class="cs-sec">
        <div class="cs-hdr" data-sec="look">LOOK <span class="cs-arr">&#9660;</span></div>
        <div class="cs-body" id="plyp-cs-look">
          <div class="c-row">
            <span class="c-lbl">Mesh Colour</span>
            <div class="c-ctrl">
              <div class="c-swatch" id="plyp-mesh-swatch" style="background:#8A9597" title="Click to pick"></div>
              <span class="c-val" id="plyp-mesh-col-label">RAL 7001</span>
            </div>
          </div>
          <div class="c-row">
            <span class="c-lbl">Background</span>
            <div class="c-ctrl">
              <div class="c-swatch" id="plyp-bg-swatch" style="background:#0A0A0A" title="Click to pick"></div>
              <span class="c-val" id="plyp-bg-col-label">RAL 9005</span>
            </div>
          </div>
          <div class="c-row">
            <span class="c-lbl">Vertex Colours</span>
            <div class="c-ctrl">
              <button class="toggle-btn" id="plyp-vtx-col-btn" disabled>N/A</button>
            </div>
          </div>
          <!-- Lights — mesh only -->
          <div class="c-row" id="plyp-lights-row">
            <span class="c-lbl">Lights</span>
            <div class="c-ctrl">
              <button class="toggle-btn on" id="plyp-lights-btn">ON</button>
            </div>
          </div>
        </div>
      </div>

      <!-- GEOMETRY -->
      <div class="cs-sec">
        <div class="cs-hdr" data-sec="geometry">GEOMETRY <span class="cs-arr">&#9660;</span></div>
        <div class="cs-body" id="plyp-cs-geometry">
          <!-- Point size — points only -->
          <div class="c-row" id="plyp-pt-size-row" style="display:none">
            <span class="c-lbl">Point Size</span>
            <div class="c-ctrl">
              <input type="range" id="plyp-pt-size-slider" min="0.5" max="12" value="2" step="0.5">
              <span class="c-val" id="plyp-pt-size-val">2</span>
            </div>
          </div>
          <!-- Density — points, splats, mesh, obj -->
          <div class="c-row" id="plyp-density-row" style="display:none">
            <span class="c-lbl">Density</span>
            <div class="c-ctrl">
              <input type="range" id="plyp-density-slider" min="1" max="100" value="100" step="1">
              <span class="c-val" id="plyp-density-val">100%</span>
              <span class="c-cnt" id="plyp-density-count"></span>
            </div>
            <span id="plyp-density-build-label" style="display:none" class="wf-building">SIMPLIFYING</span>
          </div>
          <!-- TRUNCATE — obj type only -->
          <div class="c-row" id="plyp-truncate-row" style="display:none">
            <span class="c-lbl"></span>
            <div class="c-ctrl">
              <button class="toggle-btn" id="plyp-truncate-btn">TRUNCATE</button>
            </div>
          </div>
          <!-- Clip radius — points + splats only -->
          <div class="c-row" id="plyp-clip-row" style="display:none">
            <span class="c-lbl">Clip Radius</span>
            <div class="c-ctrl">
              <input type="range" id="plyp-clip-slider" min="1" max="100" value="100" step="1">
              <span class="c-val" id="plyp-clip-val">OFF</span>
              <button class="toggle-btn" id="plyp-full-range-btn" style="display:none">FULL RANGE</button>
            </div>
          </div>
          <!-- Wireframe — always visible -->
          <div class="c-row" id="plyp-wireframe-row">
            <span class="c-lbl">Wireframe</span>
            <div class="c-ctrl">
              <button class="toggle-btn" id="plyp-wireframe-btn">OFF</button>
              <button class="toggle-btn on" id="plyp-wf-quad-btn" title="ALL = every triangle edge · QUADS = hide diagonals" style="margin-left:4px;font-size:9px;padding:2px 5px">QUADS</button>
              <span id="plyp-wf-build-label" style="display:none" class="wf-building">BUILDING</span>
            </div>
          </div>
          <!-- WF Width — wireframe ON -->
          <div class="c-row" id="plyp-wf-width-row" style="display:none">
            <span class="c-lbl">WF Width</span>
            <div class="c-ctrl">
              <input type="range" id="plyp-wf-width-slider" min="0.1" max="10" value="1" step="0.1">
              <span class="c-val" id="plyp-wf-width-val">1 px</span>
            </div>
          </div>
          <!-- WF Opacity — wireframe ON -->
          <div class="c-row" id="plyp-wf-opacity-row" style="display:none">
            <span class="c-lbl">WF Opacity</span>
            <div class="c-ctrl">
              <input type="range" id="plyp-wf-opacity-slider" min="0" max="100" value="100" step="1">
              <span class="c-val" id="plyp-wf-opacity-val">100%</span>
            </div>
          </div>
          <!-- Max edge — points/splat + wireframe ON -->
          <div class="c-row" id="plyp-max-edge-row" style="display:none">
            <span class="c-lbl">Max Edge</span>
            <div class="c-ctrl">
              <input type="range" id="plyp-max-edge-slider" min="1" max="100" value="10" step="1">
              <span class="c-val" id="plyp-max-edge-val">10%</span>
            </div>
          </div>
          <!-- WF Only — points/splat + wireframe ON -->
          <div class="c-row" id="plyp-wf-only-row" style="display:none">
            <span class="c-lbl">WF Only</span>
            <div class="c-ctrl">
              <button class="toggle-btn" id="plyp-wf-only-btn">OFF</button>
            </div>
          </div>
          <!-- NOISE DISPLACEMENT — mesh only -->
          <div id="plyp-noise-disp-section" style="display:none">
            <div class="cs-hdr" data-sec="displacement">DISPLACE <span class="cs-arr">&#9660;</span></div>
            <div class="cs-body" id="plyp-cs-displacement">
              <div class="c-row">
                <span class="c-lbl">Noise Displ.</span>
                <div class="c-ctrl">
                  <input type="range" id="plyp-disp-amount-slider" min="0" max="100" value="0" step="1">
                  <span class="c-val" id="plyp-disp-amount-val">0%</span>
                </div>
              </div>
              <div class="c-row">
                <span class="c-lbl">Scale</span>
                <div class="c-ctrl">
                  <input type="range" id="plyp-disp-scale-slider" min="1" max="100" value="20" step="1">
                  <span class="c-val" id="plyp-disp-scale-val">20</span>
                </div>
              </div>
              <div class="c-row">
                <span class="c-lbl">Speed</span>
                <div class="c-ctrl">
                  <input type="range" id="plyp-disp-speed-slider" min="0" max="100" value="0" step="1">
                  <span class="c-val" id="plyp-disp-speed-val">0</span>
                </div>
              </div>
            </div>
          </div>
          <!-- EDGES — mesh only -->
          <div id="plyp-edges-section" style="display:none">
            <div class="cs-hdr" data-sec="edges">EDGES <span class="cs-arr">&#9660;</span></div>
            <div class="cs-body" id="plyp-cs-edges">
              <div class="c-row">
                <span class="c-lbl">Edges</span>
                <div class="c-ctrl">
                  <button class="toggle-btn" id="plyp-edges-btn">OFF</button>
                </div>
              </div>
              <div class="c-row" id="plyp-edges-angle-row" style="display:none">
                <span class="c-lbl">Angle</span>
                <div class="c-ctrl">
                  <input type="range" id="plyp-edges-angle-slider" min="1" max="90" value="30" step="1">
                  <span class="c-val" id="plyp-edges-angle-val">30&deg;</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- SCENE -->
      <div class="cs-sec">
        <div class="cs-hdr" data-sec="scene">SCENE <span class="cs-arr">&#9660;</span></div>
        <div class="cs-body" id="plyp-cs-scene">
          <!-- FOG — mesh only -->
          <div id="plyp-fog-section" style="display:none">
            <div class="cs-hdr" data-sec="fog">FOG <span class="cs-arr">&#9660;</span></div>
            <div class="cs-body" id="plyp-cs-fog">
              <div class="c-row">
                <span class="c-lbl">Fog</span>
                <div class="c-ctrl">
                  <button class="toggle-btn" id="plyp-fog-btn">OFF</button>
                  <div class="c-swatch" id="plyp-fog-swatch" style="background:#D7D7D7" title="Click to pick"></div>
                  <span class="c-val" id="plyp-fog-col-label" style="font-size:7px">RAL 7035</span>
                </div>
              </div>
              <div id="plyp-fog-controls" style="display:none">
                <div class="c-row">
                  <span class="c-lbl">Fog Near</span>
                  <div class="c-ctrl">
                    <input type="range" id="plyp-fog-near-slider" min="0" max="300" value="20" step="1">
                    <span class="c-val" id="plyp-fog-near-val">20%</span>
                  </div>
                </div>
                <div class="c-row">
                  <span class="c-lbl">Fog Far</span>
                  <div class="c-ctrl">
                    <input type="range" id="plyp-fog-far-slider" min="0" max="500" value="100" step="1">
                    <span class="c-val" id="plyp-fog-far-val">100%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div class="c-row">
            <span class="c-lbl">Auto-Rotate</span>
            <div class="c-ctrl">
              <button class="toggle-btn" id="plyp-autorot-btn">OFF</button>
            </div>
          </div>
          <div class="c-row">
            <span class="c-lbl">Rotate Speed</span>
            <div class="c-ctrl">
              <input type="range" id="plyp-rot-speed-slider" min="0.1" max="4" value="1" step="0.1">
              <span class="c-val" id="plyp-rot-speed-val">1.0</span>
            </div>
          </div>
          <div class="c-row">
            <span class="c-lbl"></span>
            <div class="c-ctrl">
              <button id="plyp-reset-btn">RESET VIEW</button>
            </div>
          </div>
        </div>
      </div>

      <!-- PRESETS -->
      <div class="cs-sec">
        <div class="cs-hdr" data-sec="presets">PRESETS <span class="cs-arr">&#9660;</span></div>
        <div class="cs-body" id="plyp-cs-presets">
          <div class="c-row c-stack">
            <div class="preset-grid" id="plyp-preset-grid"></div>
            <div class="preset-io">
              <button class="toggle-btn" id="plyp-preset-add-btn">+</button>
              <button class="toggle-btn" id="plyp-preset-export-btn">EXPORT</button>
              <button class="toggle-btn" id="plyp-preset-import-btn">IMPORT</button>
              <button class="toggle-btn" id="plyp-preset-clear-btn">CLEAR ALL</button>
            </div>
          </div>
          <div class="c-row">
            <span class="c-lbl">Morph</span>
            <div class="c-ctrl">
              <input type="range" id="plyp-morph-slider" min="0" max="100" value="0" step="1">
              <span class="c-val" id="plyp-morph-val">0%</span>
            </div>
          </div>
          <div class="c-row">
            <span class="c-lbl">Lag</span>
            <div class="c-ctrl">
              <input type="range" id="plyp-morph-lag-slider" min="0" max="100" value="0" step="1">
              <span class="c-val" id="plyp-morph-lag-val">0</span>
            </div>
          </div>
        </div>
      </div>

      <!-- AUDIO -->
      <div class="cs-sec">
        <div class="cs-hdr" data-sec="audio">AUDIO <span class="cs-arr">&#9660;</span></div>
        <div class="cs-body" id="plyp-cs-audio">
          <div class="c-row c-stack">
            <div class="audio-drop" id="plyp-audio-drop">DROP AUDIO FILE</div>
            <div class="audio-row" id="plyp-audio-controls" style="display:none">
              <button class="toggle-btn" id="plyp-audio-play-btn">PLAY</button>
              <button class="toggle-btn" id="plyp-audio-loop-btn">LOOP</button>
              <div class="audio-meter-bar"><div class="audio-meter-fill" id="plyp-audio-meter-fill"></div></div>
            </div>
            <div id="plyp-audio-target-mesh" style="display:none">
              <span class="c-lbl">MESH SIZE</span>
              <div class="c-ctrl">
                <div class="dual-range" id="plyp-mesh-dual"></div>
                <span class="c-val" id="plyp-mesh-dual-label">THR 20% &middot; AMT 100%</span>
              </div>
              <span class="c-lbl">WF WIDTH</span>
              <div class="c-ctrl">
                <div class="dual-range" id="plyp-wf-dual"></div>
                <span class="c-val" id="plyp-wf-dual-label">THR 20% &middot; AMT 0%</span>
              </div>
              <span class="c-lbl">MORPH</span>
              <div class="c-ctrl">
                <div class="dual-range" id="plyp-morph-dual"></div>
                <span class="c-val" id="plyp-morph-dual-label">THR 20% &middot; SPD 0.0/s</span>
              </div>
              <div class="c-ctrl" style="gap:4px">
                <button class="toggle-btn on" id="plyp-morph-dir-fwd" style="flex:1;font-size:8px">FWD</button>
                <button class="toggle-btn" id="plyp-morph-dir-bwd" style="flex:1;font-size:8px">BWD</button>
                <button class="toggle-btn" id="plyp-morph-dir-rnd" style="flex:1;font-size:8px">RND</button>
              </div>
              <span class="c-lbl">DISPLACE</span>
              <div class="c-ctrl">
                <div class="dual-range" id="plyp-disp-dual"></div>
                <span class="c-val" id="plyp-disp-dual-label">THR 20% &middot; AMT 0%</span>
              </div>
              <span class="c-lbl">EDGES</span>
              <div class="c-ctrl">
                <div class="dual-range" id="plyp-edges-dual"></div>
                <span class="c-val" id="plyp-edges-dual-label">THR 20% &middot; AMT 0%</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- EXPORT -->
      <div class="cs-sec">
        <div class="cs-hdr" data-sec="export">EXPORT <span class="cs-arr">&#9660;</span></div>
        <div class="cs-body" id="plyp-cs-export">
          <div class="c-row">
            <span class="c-lbl">Resolution</span>
            <div class="c-ctrl">
              <select id="plyp-rec-res" style="font-size:9px;background:#ddd;color:#333;border:1px solid #aaa;padding:2px 4px;letter-spacing:.04em">
                <option value="1920,1080">1920&times;1080</option>
                <option value="1080,1920">1080&times;1920</option>
                <option value="2560,1440">2560&times;1440</option>
                <option value="1440,2560">1440&times;2560</option>
                <option value="3840,2160">3840&times;2160</option>
                <option value="1080,1080">1080&times;1080</option>
                <option value="window">Window size</option>
              </select>
            </div>
          </div>
          <div class="c-row">
            <span class="c-lbl">Format</span>
            <div class="c-ctrl">
              <select id="plyp-rec-format" style="font-size:9px;background:#ddd;color:#333;border:1px solid #aaa;padding:2px 4px;letter-spacing:.04em">
                <option value="video/webm;codecs=vp9">VP9 WebM</option>
                <option value="video/webm;codecs=vp8">VP8 WebM</option>
              </select>
            </div>
          </div>
          <div class="c-row">
            <span class="c-lbl"></span>
            <div class="c-ctrl" style="gap:6px;align-items:center">
              <button class="toggle-btn" id="plyp-rec-audio-btn">WITH AUDIO</button>
              <button class="toggle-btn" id="plyp-rec-btn">REC</button>
              <span class="c-val" id="plyp-rec-timer" style="font-variant-numeric:tabular-nums;min-width:28px">0:00</span>
            </div>
          </div>
          <div class="c-row">
            <span class="c-lbl">Meshes</span>
            <div class="c-ctrl">
              <select id="plyp-pkg-mesh-format" style="font-size:9px;background:#ddd;color:#333;border:1px solid #aaa;padding:2px 4px;letter-spacing:.04em">
                <option value="both" selected>GLB + OBJ</option>
                <option value="glb">GLB only</option>
                <option value="obj">OBJ only</option>
              </select>
            </div>
          </div>
          <div class="c-row">
            <span class="c-lbl">Package</span>
            <div class="c-ctrl" style="gap:6px">
              <button class="toggle-btn" id="plyp-pkg-export-btn">EXPORT</button>
              <button class="toggle-btn" id="plyp-pkg-import-btn">IMPORT</button>
            </div>
          </div>
          <div class='c-row'>
            <span class='c-lbl'>Save all</span>
            <div class='c-ctrl' style='gap:6px'>
              <button class='toggle-btn' id='plyp-saveall-btn'>SAVE ALL</button>
              <button class='toggle-btn' id='plyp-loadall-btn'>LOAD ALL</button>
            </div>
          </div>
        </div>
      </div>

    </div>
  </div>
</div>

<div class="ral-popup" id="plyp-ral-popup"></div>
<div class="ral-tooltip" id="plyp-ral-tooltip"></div>

`;

/**
 * Mount the PLY Player into a zone element.
 * opts: { sessionUrl, meshUrl, forceWebGL, maxPixelRatio, startDensity, audioContext, tapAlreadyRequested, onReady }
 * Returns the zone API (activate / deactivate / loadFromUrls / backend).
 */
export async function mountPlyPlayer(root, opts = {}) {
root.classList.add('plyp');
const _engineWrap = document.createElement('div');
_engineWrap.style.cssText = 'position:absolute;inset:0;';
_engineWrap.innerHTML = TEMPLATE;
root.appendChild(_engineWrap);
const $ = id => document.getElementById('plyp-' + id);
const zone = {
  _active: false, _inView: true, _running: false, _renderQueued: false,
  isActive() { return this._active; }, isInView() { return this._inView; },
  activate() {}, deactivate() {}, setConsole() {}, update() {}, requestRender() {},
  onAudioState() {}, onStage() {}, onProgress() {},
};

const container = $('canvas-container');

const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: !!opts.forceWebGL, alpha: true });
const _isTouchPhone = window.matchMedia('(pointer: coarse)').matches;
renderer.setPixelRatio(_isTouchPhone ? Math.min(window.devicePixelRatio, 2) : window.devicePixelRatio);
renderer.setSize(container.clientWidth, container.clientHeight);
container.appendChild(renderer.domElement);
await renderer.init();
if (typeof renderer.setClearAlpha === 'function') renderer.setClearAlpha(0);
const backendName = renderer.backend && renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2';
console.log('[PLY Player] renderer backend: ' + backendName);

const scene  = new THREE.Scene();
scene.background = null;
const camera = new THREE.PerspectiveCamera(45, container.clientWidth/container.clientHeight, 0.001, 10000);
camera.position.set(0, 0, 3);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.07;
controls.minDistance = 0.0001; controls.maxDistance = 100000;

scene.add(new THREE.AmbientLight(0xffffff, 0.55));
const dirLight = new THREE.DirectionalLight(0xffffff, 1.1);
dirLight.position.set(1.5, 2.5, 2.0);
scene.add(dirLight);

// ── State ─────────────────────────────────────────────────────────────────────
let currentObject  = null;
let currentSplat   = null;
let loadType       = null;
let hasVertexColor = false;
let meshColor      = '#8A9597';
let bgColor        = '#0A0A0A';
let useVtxColors   = false;
let wireframeMode  = false;
let wfQuadMode     = true;   // true = QUADS (EdgesGeometry thresholdAngle≈1°), false = ALL (WireframeGeometry)
let wireframeObj   = null;   // LineSegments2 for kNN wireframe (points/splat)
let wireframeOnly  = false;
let meshWireObj    = null;   // LineSegments2[] for mesh/obj fat wireframe
let lightsOn       = true;
let wfLinewidth    = 1;      // px
let wfOpacity      = 1.0;    // 0–1
let ptSize         = 2;
let autoRotate     = false;
let rotSpeed       = 1.0;
let savedCamPos    = null;
let savedCamTarget = null;
const K_NEIGHBORS  = 3;

// Points state
let rawPositions  = null;
let rawColors     = null;
let rawColorItems = 3;
let totalVerts    = 0;
let fullRadius    = 1;
let visiblePositions = null;

// Splat state
let rawPLYBuffer       = null;
let rawPLYInfo         = null;
let rawPLYPositions    = null;
let rawSplatCenter     = null;
let rawPLYVertCount    = 0;
// Mesh simplification state
let rawMeshGeos      = [];   // indexed geometry clones per child (PLY: 1; OBJ: N)
let meshTotalVerts   = 0;
let meshTotalFaces   = 0;
let meshSimplifyBusy = false;
let meshSimplifyPend = false;
const MIN_FACES = 500; // log-scale floor for density slider

// Density / clip
let densityPct    = 100;
let _startDensityApplied = false;
let splatFullRange = false;
let densitySeed   = 42;
let densityTimer  = null;
let edgeTimer     = null;
// Splat rebuild queue
let rebuildBusy    = false;
let rebuildPending = false;

// Preset state
let presets = Array(20).fill(null);
const PRESET_KEY = 'do93.scroll.plyp.presets';

// Audio state
let audioCtx          = null;
let audioBuffer       = null;
let audioSource       = null;
let audioAnalyser     = null;
let audioPlaying      = false;
let audioLoop         = false;
let audioSmoothedRms  = 0;
let _audioTDBuf       = null;  // time-domain buffer (lazy alloc)
let meshDualRange = null;
let wfDualRange   = null;
let morphDualRange     = null;
let audioMorphPos           = 0;
let audioMorphDir           = 'fwd';
let audioMorphTarget        = 0;
let audioMorphLastMs        = 0;
let audioMorphDragging      = false;
let audioMorphSmoothedRms   = 0;
let audioMorphPeak          = 0.001;
function getAudioMeshThreshold() { return meshDualRange  ? meshDualRange.getThr()  : 0.20; }
function getAudioMeshAmount()    { return meshDualRange  ? meshDualRange.getAmt()  : 1.00; }
function getAudioWFThreshold()   { return wfDualRange    ? wfDualRange.getThr()    : 0.20; }
function getAudioWFAmount()      { return wfDualRange    ? wfDualRange.getAmt()    : 0.00; }
function getAudioMorphThreshold(){ return morphDualRange ? morphDualRange.getThr() : 0.20; }
// Multiple OBJ
let objList = []; // [{name, faceCount, group, rawGeos}]
let currentObjIndex = 0;
// Morph lag
let morphLag = 0;
let morphLagPos = 0;
let morphLagTargetPos = 0;
let morphLagLastMs = 0;
let morphLagNeedsApply = false;
// Recording
let mediaRecorder = null, recChunks = [], recStartTime = 0, recTimerIntv = null;
let recAudioDest = null, recOrigW = 0, recOrigH = 0, recAudioOn = false;
// Package
let objFileByName = {};
let currentPlyFile = null;
let audioFile = null;
// GLB export / import
let meshFormat        = 'both'; // 'glb' | 'obj' | 'both'
let GLTFExporterClass = null;
let GLTFLoaderClass   = null;
let glbMeshoptDecoder = null;
let glbDracoLoader    = null;
// Displacement
let dispAmount = 0;
let dispScale  = 20;
let dispSpeed  = 0;
let dispAmtActive = false;
// Edges
let edgesOn    = false;
let edgeAngle  = 30;
let edgeObjs   = [];
// Fog
let fogOn      = false;
let fogColor   = '#D7D7D7';
let fogNear    = 20;
let fogFar     = 100;
// Audio targets for displacement / edges
let displaceDualRange = null;
let edgesDualRange    = null;
function getAudioDispThreshold()  { return displaceDualRange ? displaceDualRange.getThr() : 0.20; }
function getAudioDispAmount()     { return displaceDualRange ? displaceDualRange.getAmt() : 0.00; }
function getAudioEdgesThreshold() { return edgesDualRange   ? edgesDualRange.getThr()    : 0.20; }
function getAudioEdgesAmount()    { return edgesDualRange   ? edgesDualRange.getAmt()    : 0.00; }
// TSL displacement uniforms
const dispAmountU = uniform(0.0);
const dispScaleU  = uniform(1.0);
const dispSpeedU  = uniform(0.0);
function getAudioMorphSpeed()    {
  if (!morphDualRange) return 0;
  const t = morphDualRange.getAmt(); // 0–1 normalized
  return t <= 0 ? 0 : 0.01 * Math.pow(2000, t); // log 0.01–20 slots/s
}

function initDualRange(containerId, labelId, {thr = 20, amt = 0, amtMax = 300, amtFmt} = {}) {
  const el = $(containerId);
  if (!el) return null;
  el.innerHTML = '<div class="dr-track"></div><div class="dr-h1"></div><div class="dr-h2"></div>';
  const h1 = el.querySelector('.dr-h1'), h2 = el.querySelector('.dr-h2');
  let _thr = thr, _amt = amt;
  const _fmtAmt = amtFmt || (v => v + '%');
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function render() {
    h1.style.left = _thr + '%';
    h2.style.left = (_amt / amtMax * 100).toFixed(1) + '%';
    const lbl = $(labelId);
    if (lbl) lbl.textContent = 'THR ' + _thr + '% · ' + _fmtAmt(_amt);
  }
  function makeDrag(handle, getV, setV, maxV) {
    let sx, sv;
    handle.addEventListener('pointerdown', e => {
      e.stopPropagation(); e.preventDefault();
      handle.setPointerCapture(e.pointerId); sx = e.clientX; sv = getV();
    });
    handle.addEventListener('pointermove', e => {
      if (!handle.hasPointerCapture(e.pointerId)) return;
      const w = el.getBoundingClientRect().width || 100;
      setV(clamp(Math.round(sv + (e.clientX - sx) / w * maxV), 0, maxV)); render();
    });
    handle.addEventListener('pointerup', e => { if (handle.hasPointerCapture(e.pointerId)) handle.releasePointerCapture(e.pointerId); });
  }
  makeDrag(h1, () => _thr, v => { _thr = v; }, 100);
  makeDrag(h2, () => _amt, v => { _amt = v; }, amtMax);
  render();
  return { getThr() { return _thr / 100; }, getAmt() { return _amt / amtMax; },
           raw() { return { thr: _thr, amt: _amt }; },
           set(t, a) { _thr = clamp(Math.round(t), 0, 100); _amt = clamp(Math.round(a), 0, amtMax); render(); } };
}

// ── Displacement (TSL positionNode) ───────────────────────────────────────────
let _dispNodeExpr = null;
function getDispNode() {
  if (!_dispNodeExpr) _dispNodeExpr = positionLocal.add(
    mx_noise_vec3(positionLocal.mul(dispScaleU).add(time.mul(dispSpeedU))).mul(dispAmountU)
  );
  return _dispNodeExpr;
}

function applyDisplacement() {
  if (!currentObject || (loadType !== 'mesh' && loadType !== 'obj')) return;
  const node = dispAmtActive ? getDispNode() : null;
  if (loadType === 'mesh') {
    currentObject.material.positionNode = node; currentObject.material.needsUpdate = true;
    if (meshWireObj) for (const ls of meshWireObj) { ls.material.positionNode = node; ls.material.needsUpdate = true; }
    for (const eo of edgeObjs) { eo.material.positionNode = node; eo.material.needsUpdate = true; }
  } else {
    for (const e of objList) {
      e.group.traverse(c => {
        if (c.isMesh && !c.isLineSegments2) { c.material.positionNode = node; c.material.needsUpdate = true; }
      });
      for (const ls of e.wireObjs) { ls.material.positionNode = node; ls.material.needsUpdate = true; }
      for (const eo of e.edgeObjs) { eo.material.positionNode = node; eo.material.needsUpdate = true; }
    }
  }
}

function updateDispUniforms(audioAddNorm = 0, force = false) {
  const r = fullRadius || 1;
  const audioAmt = audioAddNorm * getAudioDispAmount() * r * 0.5;
  const baseAmt  = dispAmount / 100 * r * 0.5;
  const eff = Math.max(0, baseAmt + audioAmt);
  dispAmountU.value = eff;
  dispScaleU.value  = (dispScale / 20) / r;
  dispSpeedU.value  = dispSpeed / 100 * 2;
  const shouldActive = eff > 0.00001;
  if (force || shouldActive !== dispAmtActive) { dispAmtActive = shouldActive; applyDisplacement(); }
}

// ── Edges ─────────────────────────────────────────────────────────────────────
function makeEdgeNativeMat() {
  const mat = new THREE.LineBasicMaterial({ color: new THREE.Color(meshColor) });
  mat.opacity = 1.0; mat.transparent = false; mat.depthWrite = true; return mat;
}
function makeEdgeLine2Mat() {
  const mat = new Line2NodeMaterial({ color: new THREE.Color(meshColor), linewidth: wfLinewidth });
  mat.alphaToCoverage = true; mat.opacity = 1.0; mat.transparent = false; mat.depthWrite = true; return mat;
}

function buildEdges() {
  removeEdges();
  if (!edgesOn || !currentObject || (loadType !== 'mesh' && loadType !== 'obj')) return;
  const node = dispAmtActive ? getDispNode() : null;
  function makeEdgeObj(geo) {
    if (nativeLines()) {
      const lso = new THREE.LineSegments(new THREE.EdgesGeometry(geo, edgeAngle), makeEdgeNativeMat());
      if (node) { lso.material.positionNode = node; lso.material.needsUpdate = true; }
      return lso;
    } else {
      const eg  = new THREE.EdgesGeometry(geo, edgeAngle);
      const lsg = new LineSegmentsGeometry(); lsg.setPositions(eg.attributes.position.array); eg.dispose();
      const lso = new LineSegments2(lsg, makeEdgeLine2Mat());
      if (node) { lso.material.positionNode = node; lso.material.needsUpdate = true; }
      return lso;
    }
  }
  if (loadType === 'mesh') {
    const lso = makeEdgeObj(currentObject.geometry); currentObject.add(lso); edgeObjs.push(lso);
  } else {
    for (const e of objList) {
      e.edgeObjs = [];
      e.group.traverse(c => {
        if (!c.isMesh || c.isLineSegments2) return;
        const lso = makeEdgeObj(c.geometry); c.add(lso); e.edgeObjs.push(lso);
      });
    }
    edgeObjs = objList[currentObjIndex]?.edgeObjs ?? [];
  }
}

function removeEdges() {
  if (loadType === 'obj') {
    for (const e of objList) {
      for (const eo of e.edgeObjs) { if (eo.parent) eo.parent.remove(eo); eo.geometry.dispose(); eo.material.dispose(); }
      e.edgeObjs = [];
    }
    edgeObjs = [];
    return;
  }
  for (const eo of edgeObjs) { if (eo.parent) eo.parent.remove(eo); eo.geometry.dispose(); eo.material.dispose(); }
  edgeObjs = [];
}

function applyEdgeColor() {
  const allEdge = loadType === 'obj' ? objList.flatMap(e => e.edgeObjs) : edgeObjs;
  for (const eo of allEdge) { eo.material.color.set(meshColor); }
}

function applyEdgeOpacity(normSignal = 0) {
  const amt = getAudioEdgesAmount();
  const opacity = amt > 0 ? normSignal * amt : 1.0;
  for (const eo of edgeObjs) {
    eo.material.opacity     = opacity;
    eo.material.transparent = opacity < 1;
    eo.material.depthWrite  = opacity >= 1;
  }
}

// ── Fog ───────────────────────────────────────────────────────────────────────
let _fogObj = null;
function applyFog() {
  if (fogOn && (loadType === 'mesh' || loadType === 'obj') && currentObject) {
    const r = fullRadius || 1;
    // [scroll port] reuse one Fog object; a new Fog per frame (during morph) forces material rebuilds
    if (!_fogObj) _fogObj = new THREE.Fog(new THREE.Color(fogColor), 1, 2);
    _fogObj.color.set(fogColor); _fogObj.near = fogNear / 100 * r; _fogObj.far = fogFar / 100 * r;
    if (scene.fog !== _fogObj) scene.fog = _fogObj;
  } else if (scene.fog) {
    scene.fog = null;
  }
}

function ensureAudioWFFatLine() {
  if (!wireframeMode || !nativeLines()) return;
  wfLinewidth = 1.01;
  $('wf-width-slider').value = wfLinewidth;
  $('wf-width-val').textContent = '1.0 px';
  if (loadType === 'mesh' || loadType === 'obj') buildAndAddMeshWireframe();
  else rebuildWireframe();
}

// Helpers
function clipPct()    { return parseInt($('clip-slider').value); }
function maxEdgePct() { return parseInt($('max-edge-slider').value); }

function compactNum(n) {
  if (n >= 1e6) return (n/1e6).toFixed(1).replace(/\.0$/,'') + 'M';
  if (n >= 1e3) return (n/1e3).toFixed(1).replace(/\.0$/,'') + 'K';
  return String(n);
}

// Log-scale target face count: 100% → totalFaces, 1% → MIN_FACES
function logTargetFaces(pct, totalFaces) {
  if (pct >= 100 || totalFaces <= MIN_FACES) return totalFaces;
  if (pct <= 1) return MIN_FACES;
  const t = (100 - pct) / 99;
  return Math.max(MIN_FACES, Math.round(totalFaces * Math.pow(MIN_FACES / totalFaces, t)));
}

// Simplify geometry to targetFaces using position-only metric (no UV/normal weights).
// This allows UV-seam vertices to collapse freely, enabling large reductions.
// Always call with the original welded geometry — never an already-reduced one.
function simplifyGeo(origGeo, targetFaces) {
  const origFaces = origGeo.index ? Math.round(origGeo.index.count / 3) : Math.round(origGeo.attributes.position.count / 3);
  if (targetFaces >= origFaces) return origGeo.clone();
  const idx = origGeo.getIndex();
  const pos = origGeo.getAttribute('position');
  const posArr = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { posArr[i*3]=pos.getX(i); posArr[i*3+1]=pos.getY(i); posArr[i*3+2]=pos.getZ(i); }
  const idxArr = new Uint32Array(idx.count);
  for (let i = 0; i < idx.count; i++) idxArr[i] = idx.getX(i);
  const targetIndexCount = Math.max(3, Math.floor(targetFaces / 1) * 3);
  // target_error=1 (unconstrained), no attribute weights → seam vertices collapse freely
  const [newIdx, simplifyError] = MeshoptSimplifier.simplify(idxArr, posArr, 3, targetIndexCount, 1.0);
  const outputFaces = Math.round(newIdx.length / 3);
  let finalIdx = newIdx;
  let method = 'simplify';
  // If topology-preserving simplify couldn't reach within 2× target, fall back to sloppy
  if (outputFaces > targetFaces * 2 && MeshoptSimplifier.simplifySloppy) {
    const [sloppyIdx] = MeshoptSimplifier.simplifySloppy(idxArr, posArr, 3, null, targetIndexCount, 1.0);
    finalIdx = sloppyIdx;
    method = 'simplifySloppy';
  }
  console.log(`[simplifyGeo method=${method}] verts=${pos.count.toLocaleString()}, inputFaces=${origFaces.toLocaleString()}, targetFaces=${targetFaces.toLocaleString()}, outputFaces=${Math.round(finalIdx.length/3).toLocaleString()}, simplifyError=${simplifyError?.toFixed(6)}`);
  const [remap, unique] = MeshoptSimplifier.compactMesh(finalIdx);
  const result = new THREE.BufferGeometry();
  for (const name in origGeo.attributes) {
    const attr = origGeo.getAttribute(name);
    const sz = attr.itemSize;
    const newArr = new attr.array.constructor(unique * sz);
    for (let i = 0; i < remap.length; i++) {
      const t = remap[i]; if (t === 0xffffffff) continue;
      for (let k = 0; k < sz; k++) newArr[t*sz+k] = attr.array[i*sz+k];
    }
    result.setAttribute(name, new THREE.BufferAttribute(newArr, sz, attr.normalized));
  }
  result.setIndex(new THREE.BufferAttribute(finalIdx, 1));
  return result;
}

// ── Scene helpers ─────────────────────────────────────────────────────────────
function saveCam() { savedCamPos = camera.position.clone(); savedCamTarget = controls.target.clone(); }

function disposeScene() {
  removeWireframe();
  removeMeshWireframe();
  removeEdges();
  scene.fog = null;
  // Cancel any in-flight simplify
  meshSimplifyBusy = meshSimplifyPend = false;
  rawMeshGeos.forEach(g => { try { g.dispose(); } catch(e) {} });
  rawMeshGeos = []; meshTotalVerts = meshTotalFaces = 0;

  // Dispose all OBJ groups
  for (const entry of objList) {
    entry.rawGeos.forEach(g => { try { g.dispose(); } catch(e) {} });
    if (entry.group) {
      scene.remove(entry.group);
      entry.group.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
    }
  }
  objList = []; currentObjIndex = 0;
  $('obj-list-section').style.display = 'none';
  $('obj-fader-row').style.display = 'none';
  $('truncate-row').style.display = 'none';

  if (!currentObject) { currentObject = null; currentSplat = null; return; }
  scene.remove(currentObject);
  if (loadType === 'splat') {
    currentObject.geometry.dispose();
    currentObject.material.dispose();
  } else if (loadType !== 'obj') {
    // 'obj' already disposed above; only handle mesh/points here
    currentObject.geometry.dispose();
    if (Array.isArray(currentObject.material)) currentObject.material.forEach(m => m.dispose());
    else currentObject.material.dispose();
  }
  currentObject = null; currentSplat = null;
  rawPositions = rawColors = visiblePositions = null;
  rawPLYBuffer = rawPLYInfo = rawPLYPositions = rawSplatCenter = null;
}

function removeWireframe() {
  if (!wireframeObj) return;
  scene.remove(wireframeObj);
  wireframeObj.geometry.dispose();
  wireframeObj.material.dispose();
  wireframeObj = null;
}

function percentileRadius(positions, pct = 0.90) {
  const n = positions.length / 3;
  const d = new Float32Array(n);
  for (let i=0;i<n;i++) { const x=positions[i*3],y=positions[i*3+1],z=positions[i*3+2]; d[i]=Math.sqrt(x*x+y*y+z*z); }
  d.sort();
  return d[Math.floor(n*pct)] || d[n-1] || 1;
}

function fitCamera(radius) {
  const fov  = camera.fov * (Math.PI / 180);
  const dist = (radius * 2.2) / Math.tan(fov / 2);
  camera.position.set(0, 0, dist);
  camera.near = radius * 0.0005; camera.far = radius * 200;
  camera.updateProjectionMatrix();
  controls.target.set(0, 0, 0); controls.update(); saveCam();
}

function updateStatus(file, faces, mode) {
  $('st-file').textContent  = file;
  $('st-faces').textContent = faces > 0 ? faces.toLocaleString() : '—';
  $('st-mode').textContent  = mode;
  $('upload-area').classList.add('hidden');
}

function updateVisibleCount(visible, total) {
  const el = $('st-verts');
  el.textContent = (total > 0 && visible < total)
    ? visible.toLocaleString() + ' / ' + total.toLocaleString()
    : visible > 0 ? visible.toLocaleString() : '—';
}

// visT / totT are optional (mesh only); omit for point cloud / splat
function updateDensityCount(visV, totV, visT, totT) {
  const el = $('density-count');
  if (!el) return;
  const hasT = visT != null && totT != null;
  if (hasT) {
    const vStr = (totV > 0 && visV < totV) ? compactNum(visV)+'/'+compactNum(totV) : compactNum(totV);
    const tStr = (totT > 0 && Math.round(visT) < Math.round(totT)) ? compactNum(Math.round(visT))+'/'+compactNum(Math.round(totT)) : compactNum(Math.round(totT));
    el.textContent = vStr + ' v · ' + tStr + ' t';
  } else {
    el.textContent = (totV > 0 && visV < totV)
      ? compactNum(visV) + ' / ' + compactNum(totV)
      : compactNum(totV);
  }
}

function updateConsoleForType() {
  const isPC    = loadType === 'points' || loadType === 'splat';
  const isMesh  = loadType === 'mesh' || loadType === 'obj';
  const isSplat = loadType === 'splat';

  $('mesh-swatch').classList.toggle('disabled', isSplat);
  const lightsBtn = $('lights-btn');
  lightsBtn.disabled = !isMesh;
  lightsBtn.textContent = lightsOn ? 'ON' : 'OFF';
  lightsBtn.classList.toggle('on', lightsOn);
  updateVtxColBtn();
  $('pt-size-row').style.display  = loadType === 'points' ? '' : 'none';
  $('clip-row').style.display     = isPC ? '' : 'none';
  $('density-row').style.display  = (isPC || isMesh) ? '' : 'none';

  // Reset density controls
  $('density-slider').value = 100;
  $('density-slider').disabled = false;
  $('density-val').textContent = '100%';
  $('density-count').textContent = '';
  $('density-build-label').style.display = 'none';
  densityPct = 100;

  if (isPC) {
    const clipSlider = $('clip-slider');
    const frBtn = $('full-range-btn');
    if (isSplat) {
      splatFullRange = false;
      frBtn.classList.remove('on');
      frBtn.style.display = '';
      clipSlider.max = 50;
      clipSlider.value = 50;
      $('clip-val').textContent = '50%';
    } else {
      frBtn.style.display = 'none';
      clipSlider.max = 100;
      clipSlider.value = 100;
      $('clip-val').textContent = 'OFF';
    }
  }
  // OBJ-only sections
  const isObj = loadType === 'obj';
  $('obj-list-section').style.display = isObj ? '' : 'none';
  $('truncate-row').style.display = isObj ? '' : 'none';
  if (isObj) { renderObjList(); updateObjFader(); }

  // Mesh-only sections: noise displacement, edges, fog
  $('noise-disp-section').style.display = isMesh ? '' : 'none';
  $('edges-section').style.display      = isMesh ? '' : 'none';
  $('fog-section').style.display        = isMesh ? '' : 'none';

  if (isMesh) {
    updateDispUniforms(0, true);
    buildEdges();
    applyFog();
  } else {
    removeEdges();
    scene.fog = null;
  }

  updateWFSubControls();
}

function updateWFSubControls() {
  const isPC = loadType === 'points' || loadType === 'splat';
  const show = wireframeMode && isPC;
  $('max-edge-row').style.display  = show ? '' : 'none';
  $('wf-only-row').style.display   = show ? '' : 'none';
  $('wf-width-row').style.display  = wireframeMode ? '' : 'none';
  $('wf-opacity-row').style.display = wireframeMode ? '' : 'none';
}

function updateVtxColBtn() {
  const btn = $('vtx-col-btn');
  if (loadType === 'splat' || loadType === 'obj' || !hasVertexColor) {
    btn.textContent = 'N/A'; btn.disabled = true; btn.classList.remove('on');
  } else {
    btn.disabled = false; btn.textContent = useVtxColors ? 'ON' : 'OFF'; btn.classList.toggle('on', useVtxColors);
  }
}

// ── Material helpers ──────────────────────────────────────────────────────────
function applyMaterial() {
  if (!currentObject || loadType === 'splat') return;
  if (loadType === 'obj') {
    for (const e of objList) {
      e.group.traverse(c => {
        if (!c.isMesh) return;
        c.material.color.set(meshColor);
        // [scroll port] colour is a uniform — only flag a rebuild when the wireframe flag really changes
        if (c.material.wireframe !== wireframeMode) { c.material.wireframe = wireframeMode; c.material.needsUpdate = true; }
      });
    }
    return;
  }
  const mat = currentObject.material;
  const useVtx = hasVertexColor && useVtxColors;
  mat.vertexColors = useVtx; mat.color.set(useVtx ? 0xffffff : meshColor);
  if (loadType === 'points') mat.size = ptSize * fullRadius * 0.004;
  mat.needsUpdate = true;
}

function nativeLines()   { return wfLinewidth <= 1; }
function nativeOpacity() { return Math.max(0, Math.min(1, wfOpacity * Math.min(1, wfLinewidth))); }
function makeNativeLineMat() {
  const eff = nativeOpacity();
  const mat = new THREE.LineBasicMaterial({ color: new THREE.Color(meshColor) });
  mat.opacity     = eff;
  mat.transparent = eff < 1;
  mat.depthWrite  = eff >= 1;
  return mat;
}

function makeLine2Mat() {
  const mat = new Line2NodeMaterial({ color: new THREE.Color(meshColor), linewidth: wfLinewidth });
  mat.alphaToCoverage = true;
  mat.opacity    = wfOpacity;
  mat.transparent = wfOpacity < 1;
  mat.depthWrite  = wfOpacity >= 1;
  return mat;
}

function applyWireframeColor() {
  applyEdgeColor();
  const wfList = loadType === 'obj'
    ? [wireframeObj, ...objList.flatMap(e => e.wireObjs)]
    : [wireframeObj, ...(meshWireObj || [])];
  for (const obj of wfList) {
    if (!obj) continue;
    obj.material.color.set(meshColor);
    if (obj.isLineSegments2) {
      obj.material.linewidth    = wfLinewidth;
      obj.material.alphaToCoverage = true;
      obj.material.opacity      = wfOpacity;
      obj.material.transparent  = wfOpacity < 1;
      obj.material.depthWrite   = wfOpacity >= 1;
    } else {
      const eff = nativeOpacity();
      obj.material.opacity      = eff;
      obj.material.transparent  = eff < 1;
      obj.material.depthWrite   = eff >= 1;
    }
  }
}

function _makeWFLineObj(geo) {
  if (wfQuadMode) {
    const eg = new THREE.EdgesGeometry(geo, 1);
    if (nativeLines()) return new THREE.LineSegments(eg, makeNativeLineMat());
    const lsg = new LineSegmentsGeometry(); lsg.setPositions(eg.attributes.position.array); eg.dispose();
    return new LineSegments2(lsg, makeLine2Mat());
  } else {
    return nativeLines()
      ? new THREE.LineSegments(new THREE.WireframeGeometry(geo), makeNativeLineMat())
      : new LineSegments2(new WireframeGeometry2(geo), makeLine2Mat());
  }
}

function buildAndAddMeshWireframe() {
  removeMeshWireframe();
  if (loadType === 'mesh') {
    meshWireObj = [];
    const wfObj = _makeWFLineObj(currentObject.geometry);
    currentObject.add(wfObj);
    meshWireObj.push(wfObj);
  } else if (loadType === 'obj') {
    for (const e of objList) {
      e.wireObjs = [];
      e.group.traverse(c => {
        if (!c.isMesh || c.isLineSegments2) return;
        const wfObj = _makeWFLineObj(c.geometry);
        c.add(wfObj);
        e.wireObjs.push(wfObj);
      });
    }
    meshWireObj = objList[currentObjIndex]?.wireObjs.length ? objList[currentObjIndex].wireObjs : null;
  }
  applyMeshMaterialVisibility();
  if (dispAmtActive) applyDisplacement();
}

function removeMeshWireframe() {
  if (loadType === 'obj') {
    for (const e of objList) {
      for (const ls2 of e.wireObjs) { if (ls2.parent) ls2.parent.remove(ls2); ls2.geometry.dispose(); ls2.material.dispose(); }
      e.wireObjs = [];
    }
    meshWireObj = null;
    return;
  }
  if (!meshWireObj) return;
  for (const ls2 of meshWireObj) { if (ls2.parent) ls2.parent.remove(ls2); ls2.geometry.dispose(); ls2.material.dispose(); }
  meshWireObj = null;
}

function applyMeshMaterialVisibility() {
  if (!currentObject || (loadType !== 'mesh' && loadType !== 'obj')) return;
  const vis = !wireframeMode;
  if (loadType === 'mesh') {
    currentObject.material.visible = vis;
  } else {
    for (const e of objList) {
      e.group.traverse(c => {
        if (c.isMesh && !c.isLineSegments2) c.material.visible = vis;
      });
    }
  }
}

function applyLights() {
  if (!currentObject || (loadType !== 'mesh' && loadType !== 'obj')) return;
  const btn = $('lights-btn');
  btn.textContent = lightsOn ? 'ON' : 'OFF';
  btn.classList.toggle('on', lightsOn);
  if (loadType === 'mesh') {
    const useVtx = hasVertexColor && useVtxColors;
    currentObject.material.dispose();
    currentObject.material = lightsOn
      ? new THREE.MeshStandardMaterial({ roughness:0.6, metalness:0.1, vertexColors:useVtx, color: useVtx ? 0xffffff : meshColor })
      : new THREE.MeshBasicMaterial({ vertexColors:useVtx, color: useVtx ? 0xffffff : meshColor });
  } else if (loadType === 'obj') {
    for (const e of objList) {
      e.group.traverse(c => {
        if (!c.isMesh || c.isLineSegments2) return;
        c.material.dispose();
        c.material = lightsOn
          ? new THREE.MeshStandardMaterial({ color: new THREE.Color(meshColor), roughness:0.6, metalness:0.1 })
          : new THREE.MeshBasicMaterial({ color: new THREE.Color(meshColor) });
      });
    }
  }
  applyMeshMaterialVisibility();
  if (dispAmtActive) applyDisplacement();
}

// ── kNN wireframe (points / splat) ───────────────────────────────────────────
async function rebuildWireframe() {
  const lbl = $('wf-build-label');
  const btn = $('wireframe-btn');

  if (!wireframeMode || !visiblePositions || visiblePositions.length < 6) {
    removeWireframe(); updateWFSubControls(); return;
  }

  lbl.style.display = ''; btn.textContent = '...';
  await new Promise(r => setTimeout(r, 10));

  const maxEdge = (maxEdgePct() / 100) * fullRadius;
  const geo = buildNeighborWireframeGeo(visiblePositions, K_NEIGHBORS, maxEdge);
  removeWireframe();
  if (geo) {
    if (nativeLines()) {
      wireframeObj = new THREE.LineSegments(geo, makeNativeLineMat());
    } else {
      const posArr = geo.attributes.position.array;
      geo.dispose();
      const lsg = new LineSegmentsGeometry();
      lsg.setPositions(posArr);
      wireframeObj = new LineSegments2(lsg, makeLine2Mat());
    }
    scene.add(wireframeObj);
    if (wireframeOnly && currentObject) currentObject.visible = false;
  }

  lbl.style.display = 'none'; btn.textContent = 'ON'; btn.classList.add('on');
  updateWFSubControls();
}

// ── Points pipeline: clip FIRST, then density ─────────────────────────────────
function rebuildPointGeometry(positions, colors) {
  if (!currentObject) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  if (colors) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), rawColorItems));
  currentObject.geometry.dispose();
  currentObject.geometry = geo;
}

function applyPointsFilters() {
  if (!rawPositions) return;
  const cp = clipPct();

  let clipPos, clipCol, clipCount;
  $('clip-val').textContent = cp >= 100 ? 'OFF' : cp + '%';
  if (cp >= 100) {
    clipPos = rawPositions; clipCol = rawColors; clipCount = totalVerts;
  } else {
    const maxD2 = ((cp / 100) * fullRadius) ** 2;
    const fp = [], fc = rawColors ? [] : null;
    for (let i = 0; i < totalVerts; i++) {
      const x=rawPositions[i*3], y=rawPositions[i*3+1], z=rawPositions[i*3+2];
      if (x*x+y*y+z*z <= maxD2) {
        fp.push(x,y,z);
        if (fc) for (let c=0;c<rawColorItems;c++) fc.push(rawColors[i*rawColorItems+c]);
      }
    }
    clipPos   = new Float32Array(fp);
    clipCol   = fc ? new Float32Array(fc) : null;
    clipCount = fp.length / 3;
  }

  let finalPos, finalCol;
  if (densityPct >= 100) {
    finalPos = clipPos; finalCol = clipCol;
  } else {
    const idx = seededSubset(clipCount, densityPct, densitySeed);
    finalPos = new Float32Array(idx.length * 3);
    finalCol = clipCol ? new Float32Array(idx.length * rawColorItems) : null;
    for (let k=0; k<idx.length; k++) {
      const i = idx[k];
      finalPos[k*3]=clipPos[i*3]; finalPos[k*3+1]=clipPos[i*3+1]; finalPos[k*3+2]=clipPos[i*3+2];
      if (finalCol) for (let c=0;c<rawColorItems;c++) finalCol[k*rawColorItems+c]=clipCol[i*rawColorItems+c];
    }
  }

  visiblePositions = finalPos;
  rebuildPointGeometry(finalPos, finalCol);
  updateVisibleCount(finalPos.length / 3, totalVerts);
  updateDensityCount(finalPos.length / 3, totalVerts);
  if (wireframeMode) rebuildWireframe();
}

// ── Splat pipeline: clip FIRST, then density ──────────────────────────────────
async function reapplySplatFilters() {
  if (!rawPLYBuffer || !rawPLYInfo) return;

  const cp = clipPct();
  $('clip-val').textContent = cp >= 100 ? 'OFF' : cp + '%';

  let clippedIndices = null;
  if (cp < 100) {
    if (!rawPLYPositions) rawPLYPositions = parsePLYPositionsFast(rawPLYBuffer, rawPLYInfo);
    const maxD2 = ((cp / 100) * fullRadius) ** 2;
    const idx = [];
    for (let i = 0; i < rawPLYVertCount; i++) {
      const dx = rawPLYPositions[i*3]   - rawSplatCenter.x;
      const dy = rawPLYPositions[i*3+1] - rawSplatCenter.y;
      const dz = rawPLYPositions[i*3+2] - rawSplatCenter.z;
      if (dx*dx+dy*dy+dz*dz <= maxD2) idx.push(i);
    }
    clippedIndices = idx;
  }

  const clippedCount = clippedIndices ? clippedIndices.length : rawPLYVertCount;

  let finalIndices;
  if (densityPct >= 100) {
    if (clippedIndices) {
      finalIndices = new Int32Array(clippedIndices);
    } else {
      finalIndices = new Int32Array(rawPLYVertCount);
      for (let i = 0; i < rawPLYVertCount; i++) finalIndices[i] = i;
    }
  } else {
    const denseSub = seededSubset(clippedCount, densityPct, densitySeed);
    finalIndices = new Int32Array(denseSub.length);
    for (let k = 0; k < denseSub.length; k++) {
      finalIndices[k] = clippedIndices ? clippedIndices[denseSub[k]] : denseSub[k];
    }
    finalIndices.sort((a,b) => a-b);
  }

  if (wireframeMode && !rawPLYPositions) rawPLYPositions = parsePLYPositionsFast(rawPLYBuffer, rawPLYInfo);
  if (rawPLYPositions) {
    visiblePositions = new Float32Array(finalIndices.length * 3);
    for (let k = 0; k < finalIndices.length; k++) {
      const i = finalIndices[k];
      visiblePositions[k*3]   = rawPLYPositions[i*3]   - rawSplatCenter.x;
      visiblePositions[k*3+1] = rawPLYPositions[i*3+1] - rawSplatCenter.y;
      visiblePositions[k*3+2] = rawPLYPositions[i*3+2] - rawSplatCenter.z;
    }
  } else {
    visiblePositions = null;
  }

  updateVisibleCount(finalIndices.length, rawPLYVertCount);
  updateDensityCount(finalIndices.length, rawPLYVertCount);

  const subBuf = createSubsetPLY(rawPLYBuffer, finalIndices, rawPLYInfo);
  let geo;
  try { geo = new GaussianSplatPLYLoader().parse(subBuf); }
  catch (e) { console.error('[PLY Viewer] Splat subset rebuild failed:', e); return; }

  const newSplat = new GaussianSplatClass(geo);
  newSplat.position.set(-rawSplatCenter.x, -rawSplatCenter.y, -rawSplatCenter.z);
  if (wireframeOnly) newSplat.visible = false;
  scene.add(newSplat);
  scene.remove(currentObject);
  currentSplat.geometry.dispose();
  currentSplat.material.dispose();
  currentSplat = newSplat;
  currentObject = currentSplat;

  if (wireframeMode && visiblePositions) await rebuildWireframe();
}

async function triggerSplatRebuild() {
  if (rebuildBusy) { rebuildPending = true; return; }
  rebuildBusy = true;
  do { rebuildPending = false; await reapplySplatFilters(); } while (rebuildPending);
  rebuildBusy = false;
}

// ── Mesh density: MeshoptSimplifier direct (position-only, no attribute weights) ─
// Using SimplifyModifier penalises UV-seam collapses via normalWeight/uvWeight,
// preventing large reductions. Calling MeshoptSimplifier.simplify directly with
// target_error=1 and no attribute weights lets seam vertices collapse freely.
// simplifyGeo() always receives the original welded geometry (rawMeshGeos[i]).
async function applyMeshDensity() {
  if (meshSimplifyBusy) { meshSimplifyPend = true; return; }
  if (!currentObject || (loadType !== 'mesh' && loadType !== 'obj') || rawMeshGeos.length === 0) return;

  meshSimplifyBusy = true;
  const buildLbl = $('density-build-label');
  buildLbl.style.display = '';
  $('density-slider').disabled = true;
  await new Promise(r => setTimeout(r, 10));

  try {
    if (loadType !== 'mesh' && loadType !== 'obj') return;

    await MeshoptSimplifier.ready;

    const targetFaces = logTargetFaces(densityPct, meshTotalFaces);
    let totalVisVerts = 0, totalVisTris = 0;

    if (loadType === 'mesh') {
      const resultGeo = simplifyGeo(rawMeshGeos[0], targetFaces);
      resultGeo.computeVertexNormals();
      currentObject.geometry.dispose();
      currentObject.geometry = resultGeo;
      currentObject.material.needsUpdate = true;
      totalVisVerts = resultGeo.attributes.position.count;
      totalVisTris  = resultGeo.index ? resultGeo.index.count / 3 : resultGeo.attributes.position.count / 3;

    } else {
      for (const e of objList) {
        const eTarget = logTargetFaces(densityPct, e.faceCount);
        const meshChildren = [];
        e.group.traverse(c => { if (c.isMesh) meshChildren.push(c); });
        for (let i = 0; i < meshChildren.length; i++) {
          const child   = meshChildren[i];
          const origGeo = e.rawGeos[i];
          if (!origGeo) continue;
          const childFaces  = origGeo.index ? Math.round(origGeo.index.count / 3) : 0;
          const childTarget = e.faceCount > 0 ? Math.max(1, Math.round(eTarget * childFaces / e.faceCount)) : childFaces;
          const resultGeo = simplifyGeo(origGeo, childTarget);
          resultGeo.computeVertexNormals();
          child.geometry.dispose();
          child.geometry = resultGeo;
          child.material.needsUpdate = true;
          if (e === objList[currentObjIndex]) {
            totalVisVerts += resultGeo.attributes.position.count;
            totalVisTris  += resultGeo.index ? resultGeo.index.count / 3 : resultGeo.attributes.position.count / 3;
          }
        }
      }
    }

    if (loadType !== 'mesh' && loadType !== 'obj') return;

    if (wireframeMode) buildAndAddMeshWireframe();
    if (edgesOn) buildEdges();

    totalVisTris = Math.round(totalVisTris);
    updateVisibleCount(totalVisVerts, meshTotalVerts);
    // Show "→ target / actual t" so user sees both target and what simplifier achieved
    const cntEl = $('density-count');
    if (cntEl) {
      if (densityPct >= 100) {
        cntEl.textContent = compactNum(totalVisTris) + ' t';
      } else {
        const tgtStr = compactNum(targetFaces);
        const actStr = compactNum(totalVisTris);
        cntEl.textContent = '→' + tgtStr + ' / ' + actStr + ' t';
      }
    }
    $('st-faces').textContent = totalVisTris.toLocaleString();

    console.log(`[PLY Viewer] Mesh density ${densityPct}% (target ${targetFaces.toLocaleString()} faces): ${totalVisVerts.toLocaleString()} vertices, ${totalVisTris.toLocaleString()} faces`);

  } catch(err) {
    console.error('[PLY Viewer] Mesh simplification failed:', err);
  } finally {
    if (buildLbl) buildLbl.style.display = 'none';
    $('density-slider').disabled = false;
    meshSimplifyBusy = false;
    zone.requestRender();
    if (meshSimplifyPend) { meshSimplifyPend = false; applyMeshDensity(); }
  }
}

// ── Load PLY (mesh or point cloud) ────────────────────────────────────────────
function loadPLY(buffer, filename) {
  disposeScene();
  const geo       = new PLYLoader().parse(buffer);
  const vc        = geo.attributes.position.count;
  const fc        = geo.index ? geo.index.count / 3 : 0;
  hasVertexColor  = !!geo.attributes.color;
  loadType        = fc === 0 ? 'points' : 'mesh';
  console.log(`[PLY Viewer] ${filename} — ${loadType === 'points' ? 'Point cloud' : 'Mesh'} — ${vc.toLocaleString()} vertices, ${fc.toLocaleString()} faces`);

  geo.computeBoundingBox();
  const ctr = new THREE.Vector3();
  geo.boundingBox.getCenter(ctr);
  geo.translate(-ctr.x, -ctr.y, -ctr.z);
  geo.computeBoundingSphere();
  fullRadius = geo.boundingSphere.radius;

  if (loadType === 'points') {
    rawPositions  = new Float32Array(geo.attributes.position.array);
    rawColors     = hasVertexColor ? new Float32Array(geo.attributes.color.array) : null;
    rawColorItems = hasVertexColor ? geo.attributes.color.itemSize : 3;
    totalVerts    = vc;
    visiblePositions = rawPositions;

    const mat = new THREE.PointsMaterial({
      size: ptSize * fullRadius * 0.004, sizeAttenuation: true,
      vertexColors: hasVertexColor && useVtxColors,
    });
    if (!(hasVertexColor && useVtxColors)) mat.color.set(meshColor);
    currentObject = new THREE.Points(geo, mat);
    scene.add(currentObject);

    fitCamera(Math.max(percentileRadius(rawPositions), fullRadius * 0.1));
    updateStatus(filename, 0, 'POINT CLOUD');
    updateVisibleCount(vc, vc);
    updateConsoleForType();
    updateDensityCount(vc, vc);
  } else {
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const useVtxPLY = hasVertexColor && useVtxColors;
    const mat = lightsOn
      ? new THREE.MeshStandardMaterial({ roughness:0.6, metalness:0.1, vertexColors:useVtxPLY })
      : new THREE.MeshBasicMaterial({ vertexColors:useVtxPLY });
    mat.color.set(useVtxPLY ? 0xffffff : meshColor);
    currentObject = new THREE.Mesh(geo, mat);
    scene.add(currentObject);

    // Weld duplicate vertices once; store as source for all subsequent simplifications
    const preMergeVc = geo.attributes.position.count;
    rawMeshGeos    = [mergeVertices(geo.clone())];
    const postMergeVc = rawMeshGeos[0].attributes.position.count;
    console.log(`[loadPLY mesh] verts before weld: ${preMergeVc.toLocaleString()}, after: ${postMergeVc.toLocaleString()}, faces: ${Math.round(fc).toLocaleString()}`);
    meshTotalVerts = vc;
    meshTotalFaces = Math.round(fc);

    fitCamera(fullRadius);
    updateStatus(filename, meshTotalFaces, 'MESH');
    updateVisibleCount(vc, vc);
    updateConsoleForType();
    updateDensityCount(vc, vc, meshTotalFaces, meshTotalFaces);
    if (wireframeMode) buildAndAddMeshWireframe();
  }
}

// ── Load Gaussian splat ───────────────────────────────────────────────────────
async function loadGaussianSplat(buffer, filename) {
  disposeScene();
  loadType = 'splat';

  try { await ensureSplatLoaders(); }
  catch (err) {
    console.error('[PLY Viewer] GaussianSplat unavailable:', err);
    alert('Gaussian splat classes failed to load.\nFalling back to PLYLoader.');
    loadType = null; loadPLY(buffer, filename); return;
  }

  const tLoad0 = performance.now();
  rawPLYBuffer    = buffer;
  rawPLYInfo      = parsePLYInfo(buffer);
  rawPLYVertCount = rawPLYInfo.vertCount;

  let geo;
  try { geo = new GaussianSplatPLYLoader().parse(buffer); }
  catch (err) {
    console.error('[PLY Viewer] GaussianSplatPLYLoader.parse() failed:', err);
    alert('Failed to parse Gaussian splat.\nFalling back to PLYLoader.');
    loadType = null; loadPLY(buffer, filename); return;
  }
  console.log(`[Splat load] parse=${Math.round(performance.now()-tLoad0)}ms  splats=${rawPLYVertCount.toLocaleString()}`);

  currentSplat = new GaussianSplatClass(geo);
  currentSplat.computeBoundingSphere();
  const bs = currentSplat.boundingSphere;
  rawSplatCenter = { x: bs.center.x, y: bs.center.y, z: bs.center.z };
  fullRadius     = bs.radius || 1;
  totalVerts     = rawPLYVertCount;

  currentSplat.position.set(-rawSplatCenter.x, -rawSplatCenter.y, -rawSplatCenter.z);
  currentObject = currentSplat;
  scene.add(currentObject);

  console.log(`[PLY Viewer] ${filename} — Gaussian splat — ${rawPLYVertCount.toLocaleString()} splats, r=${fullRadius.toFixed(3)}`);
  updateStatus(filename, 0, 'GAUSSIAN SPLAT');
  updateVisibleCount(rawPLYVertCount, rawPLYVertCount);
  updateConsoleForType();
  updateDensityCount(rawPLYVertCount, rawPLYVertCount);

  // Apply splat defaults: clip=31%, density=45% — one rebuild
  $('clip-slider').value = 31;
  $('clip-val').textContent = '31%';
  densityPct = 45;
  $('density-slider').value = 45;
  $('density-val').textContent = '45%';
  fitCamera(0.31 * fullRadius);
  triggerSplatRebuild();
}

// ── Load OBJ (additive) ───────────────────────────────────────────────────────
function loadOBJ(text, filename) {
  // If not already in obj mode, clear PLY/splat first
  if (loadType !== 'obj') {
    disposeScene();
    loadType = 'obj';
  }

  const group = new OBJLoader().parse(text);
  let vc = 0, fc = 0;
  const entryRawGeos = [];

  group.traverse(c => {
    if (!c.isMesh) return;
    if (!c.geometry.attributes.normal) c.geometry.computeVertexNormals();
    const preMergeVc = c.geometry.attributes.position.count;
    const merged = mergeVertices(c.geometry.clone());
    if (!merged.attributes.normal) merged.computeVertexNormals();
    const childFaces = merged.index ? Math.round(merged.index.count/3) : 0;
    console.log(`[loadOBJ ${filename} child ${entryRawGeos.length}] verts before weld: ${preMergeVc.toLocaleString()}, after: ${merged.attributes.position.count.toLocaleString()}, faces: ${childFaces.toLocaleString()}`);
    entryRawGeos.push(merged);
    vc += merged.attributes.position.count;
    fc += merged.index ? merged.index.count / 3 : 0;
    c.geometry.dispose();
    c.geometry = merged.clone();
    c.material = lightsOn
      ? new THREE.MeshStandardMaterial({ color: new THREE.Color(meshColor), roughness:0.6, metalness:0.1 })
      : new THREE.MeshBasicMaterial({ color: new THREE.Color(meshColor) });
  });

  const entryFaceCount = Math.round(fc);
  const entry = { name: filename, faceCount: entryFaceCount, group, rawGeos: entryRawGeos, wireObjs: [], edgeObjs: [], totalVerts: vc };
  objList.push(entry);

  // Center the new group
  const box = new THREE.Box3().setFromObject(group);
  const ctr = new THREE.Vector3(); box.getCenter(ctr); group.position.sub(ctr);
  const sp = new THREE.Sphere(); box.getBoundingSphere(sp);

  scene.add(group);

  // If this is the first OBJ, initialize camera and radius
  if (objList.length === 1) {
    fullRadius = sp.radius || 1;
    fitCamera(fullRadius);
  } else {
    // Hide the new group by default; switchToOBJ will show it
    group.visible = false;
  }

  const isFirstOBJ = objList.length === 1;
  // Switch to the newly added OBJ
  switchToOBJ(objList.length - 1);
  // Rebuild wireframe/edges for all entries (lazy build for new entry)
  if (wireframeMode) buildAndAddMeshWireframe();
  if (edgesOn) buildEdges();
  // First load: initialize console sections; additive: list already updated by switchToOBJ
  if (isFirstOBJ) updateConsoleForType();

  console.log(`[PLY Viewer] ${filename} — OBJ — ${vc.toLocaleString()} vertices, ${entryFaceCount.toLocaleString()} faces (slot ${objList.length})`);
}

function switchToOBJ(idx, audioOnly = false) {
  if (idx < 0 || idx >= objList.length) return;
  if (currentObject) currentObject.visible = false;
  currentObjIndex = idx;
  const entry = objList[idx];
  currentObject = entry.group;
  currentObject.visible = true;
  rawMeshGeos = entry.rawGeos;
  meshTotalVerts = entry.totalVerts;
  meshTotalFaces = entry.faceCount;
  meshWireObj = entry.wireObjs.length ? entry.wireObjs : null;
  edgeObjs = entry.edgeObjs;

  if (!audioOnly) {
    updateDispUniforms(0, true);
    applyFog();
    updateStatus(entry.name, entry.faceCount, 'OBJ MESH');
    updateVisibleCount(entry.totalVerts, entry.totalVerts);
    updateDensityCount(entry.totalVerts, entry.totalVerts, entry.faceCount, entry.faceCount);
    densityPct = 100;
    $('density-slider').value = 100;
    $('density-val').textContent = '100%';
    renderObjList();
  }
}

function renderObjList() {
  const listEl = $('obj-list');
  listEl.innerHTML = '';
  objList.forEach((entry, i) => {
    const row = document.createElement('div');
    row.className = 'c-row';
    row.style.cssText = 'align-items:center;gap:4px';
    const num = document.createElement('span');
    num.className = 'c-lbl';
    num.textContent = (i + 1) + '.';
    num.style.cursor = 'pointer';
    num.style.fontWeight = i === currentObjIndex ? 'bold' : 'normal';
    num.addEventListener('click', () => { switchToOBJ(i); });
    const name = document.createElement('span');
    name.className = 'c-val';
    name.style.cssText = 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left;font-size:7px';
    name.textContent = entry.name + ' · ' + entry.faceCount.toLocaleString() + ' t';
    name.style.fontWeight = i === currentObjIndex ? 'bold' : 'normal';
    name.style.cursor = 'pointer';
    name.addEventListener('click', () => { switchToOBJ(i); });
    const rm = document.createElement('button');
    rm.className = 'toggle-btn';
    rm.textContent = '×';
    rm.style.cssText = 'flex:0 0 auto;padding:0 4px;min-width:0;font-size:10px';
    rm.addEventListener('click', () => {
      entry.rawGeos.forEach(g => { try { g.dispose(); } catch(e) {} });
      entry.group.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      scene.remove(entry.group);
      objList.splice(i, 1);
      if (objList.length === 0) {
        disposeScene(); loadType = null;
        $('upload-area').classList.remove('hidden');
        return;
      }
      const newIdx = Math.min(currentObjIndex, objList.length - 1);
      currentObjIndex = -1; // force switch
      switchToOBJ(newIdx);
      updateObjFader();
    });
    row.appendChild(num); row.appendChild(name); row.appendChild(rm);
    listEl.appendChild(row);
  });

  $('obj-list-section').style.display = loadType === 'obj' ? '' : 'none';
  updateObjFader();
}

function updateObjFader() {
  const faderRow = $('obj-fader-row');
  if (objList.length >= 2) {
    faderRow.style.display = '';
    const fader = $('obj-fader');
    fader.min = 1; fader.max = objList.length; fader.value = currentObjIndex + 1;
    $('obj-fader-val').textContent = (currentObjIndex + 1) + ' / ' + objList.length;
  } else {
    faderRow.style.display = 'none';
  }
}

// ── Presets ───────────────────────────────────────────────────────────────────
function capturePreset() {
  return {
    meshColor, meshColorLabel: $('mesh-col-label').textContent,
    bgColor,   bgColorLabel:   $('bg-col-label').textContent,
    useVtxColors, wireframeMode, wfQuadMode, wireframeOnly, lightsOn,
    wfLinewidth, wfOpacity, ptSize,
    clipVal: clipPct(), densityPct,
    maxEdge: maxEdgePct(),
    autoRotate, rotSpeed,
    camPos: camera.position.toArray(), camTarget: controls.target.toArray(),
    dispAmount, dispScale, dispSpeed,
    edgesOn, edgeAngle,
    fogOn, fogColor, fogColorLabel: $('fog-col-label').textContent, fogNear, fogFar,
    objIndex: loadType === 'obj' ? currentObjIndex + 1 : undefined,
  };
}

function savePresetsToStorage() {
  try { localStorage.setItem(PRESET_KEY, JSON.stringify(presets)); } catch(e) {}
}

function loadPresetsFromStorage() {
  try {
    const s = localStorage.getItem(PRESET_KEY);
    if (s) {
      const loaded = JSON.parse(s);
      if (Array.isArray(loaded)) { presets = loaded; while (presets.length < 20) presets.push(null); }
    }
  } catch(e) {}
}

function renderPresetGrid() {
  const grid = $('preset-grid');
  grid.innerHTML = '';
  presets.forEach((p, i) => {
    const btn = document.createElement('button');
    btn.className = 'preset-slot' + (p ? ' filled' : '');
    btn.textContent = p ? (i + 1) : '·';
    btn.title = p ? `Slot ${i+1}  click=recall  shift=overwrite  alt=clear` : `Slot ${i+1}  click=save`;
    btn.addEventListener('click', e => {
      if (e.altKey) {
        presets[i] = null; savePresetsToStorage(); renderPresetGrid();
      } else if (e.shiftKey || !p) {
        presets[i] = capturePreset(); savePresetsToStorage(); renderPresetGrid();
      } else {
        applyPreset(p, { rebuildFilters: true });
      }
    });
    grid.appendChild(btn);
  });
}

function lerpColor(cA, cB, t) {
  const h = c => [parseInt(c.slice(1,3),16), parseInt(c.slice(3,5),16), parseInt(c.slice(5,7),16)];
  const [rA,gA,bA] = h(cA), [rB,gB,bB] = h(cB);
  const mix = (a, b) => Math.round(a*(1-t) + b*t).toString(16).padStart(2,'0');
  return '#' + mix(rA,rB) + mix(gA,gB) + mix(bA,bB);
}

function lerpPresets(pA, pB, t) {
  const lerp = (a, b) => a + (b - a) * t;
  const lerpBool = (a, b) => t < 0.5 ? a : b;
  return {
    meshColor: lerpColor(pA.meshColor, pB.meshColor, t),
    bgColor:   lerpColor(pA.bgColor,   pB.bgColor,   t),
    useVtxColors: lerpBool(pA.useVtxColors, pB.useVtxColors),
    wireframeMode: lerpBool(pA.wireframeMode, pB.wireframeMode),
    wfQuadMode:    lerpBool(pA.wfQuadMode ?? true, pB.wfQuadMode ?? true),
    wireframeOnly: lerpBool(pA.wireframeOnly, pB.wireframeOnly),
    lightsOn:  lerpBool(pA.lightsOn,  pB.lightsOn),
    wfLinewidth: lerp(pA.wfLinewidth, pB.wfLinewidth),
    wfOpacity:   lerp(pA.wfOpacity,   pB.wfOpacity),
    ptSize:    lerp(pA.ptSize,    pB.ptSize),
    clipVal:   Math.round(lerp(pA.clipVal,   pB.clipVal)),
    densityPct:Math.round(lerp(pA.densityPct,pB.densityPct)),
    maxEdge:   Math.round(lerp(pA.maxEdge,   pB.maxEdge)),
    autoRotate:lerpBool(pA.autoRotate, pB.autoRotate),
    rotSpeed:  lerp(pA.rotSpeed,  pB.rotSpeed),
    camPos:    pA.camPos.map((v, i) => lerp(v, pB.camPos[i])),
    camTarget: pA.camTarget.map((v, i) => lerp(v, pB.camTarget[i])),
    dispAmount: lerp(pA.dispAmount ?? 0,   pB.dispAmount ?? 0,   t),
    dispScale:  lerp(pA.dispScale  ?? 20,  pB.dispScale  ?? 20,  t),
    dispSpeed:  lerp(pA.dispSpeed  ?? 0,   pB.dispSpeed  ?? 0,   t),
    edgesOn:    lerpBool(pA.edgesOn  ?? false, pB.edgesOn  ?? false),
    edgeAngle:  Math.round(lerp(pA.edgeAngle ?? 30, pB.edgeAngle ?? 30, t)),
    fogOn:      lerpBool(pA.fogOn ?? false, pB.fogOn ?? false),
    fogColor:   lerpColor(pA.fogColor ?? '#D7D7D7', pB.fogColor ?? '#D7D7D7', t),
    fogNear:    lerp(pA.fogNear ?? 20,  pB.fogNear ?? 20,  t),
    fogFar:     lerp(pA.fogFar  ?? 100, pB.fogFar  ?? 100, t),
    // Cut at midpoint for OBJ index (different OBJs can't be interpolated)
    objIndex:   t < 0.5 ? (pA.objIndex ?? undefined) : (pB.objIndex ?? undefined),
  };
}

function applyPreset(p, { rebuildFilters = true, morphAudioOnly = false } = {}) {
  const _t0 = performance.now(); const _ts = {};

  // Colors
  const prevMesh = meshColor, prevBg = bgColor;
  meshColor = p.meshColor;
  if (!morphAudioOnly) {
    $('mesh-swatch').style.background = meshColor;
    $('mesh-col-label').textContent   = p.meshColorLabel || meshColor;
  }
  bgColor   = p.bgColor;
  if (!morphAudioOnly) {
    $('bg-swatch').style.background = bgColor;
    $('bg-col-label').textContent   = p.bgColorLabel || bgColor;
  }
  if (bgColor !== prevBg) {
    root.style.background = bgColor;
    root.dispatchEvent(new CustomEvent('plyp-bg', { detail: bgColor, bubbles: true }));
  }
  if (meshColor !== prevMesh && currentObject && loadType !== 'splat') applyMaterial();
  if (meshColor !== prevMesh) applyWireframeColor();
  _ts.colors = performance.now() - _t0;

  // Lights (skip during audio morph)
  const _tL = performance.now();
  if (!morphAudioOnly && typeof p.lightsOn === 'boolean' && p.lightsOn !== lightsOn) {
    lightsOn = p.lightsOn;
    if (rebuildFilters) applyLights();
    else { const b = $('lights-btn'); b.textContent = lightsOn ? 'ON' : 'OFF'; b.classList.toggle('on', lightsOn); }
  }
  _ts.lights = performance.now() - _tL;

  // Vertex colors
  const _tV = performance.now();
  if (typeof p.useVtxColors === 'boolean') {
    useVtxColors = p.useVtxColors; if (!morphAudioOnly) updateVtxColBtn();
    if (rebuildFilters && currentObject && loadType !== 'splat' && loadType !== 'obj') applyMaterial();
  }
  _ts.vtxCol = performance.now() - _tV;

  // Auto-rotate
  if (typeof p.autoRotate === 'boolean') {
    autoRotate = p.autoRotate;
    const b = $('autorot-btn'); b.textContent = autoRotate ? 'ON' : 'OFF'; b.classList.toggle('on', autoRotate);
  }

  // Rot speed
  if (typeof p.rotSpeed === 'number') {
    rotSpeed = p.rotSpeed;
    $('rot-speed-slider').value = rotSpeed;
    $('rot-speed-val').textContent = rotSpeed.toFixed(1);
  }

  // WF width
  const _tWW = performance.now();
  if (typeof p.wfLinewidth === 'number') {
    const prevNative = nativeLines();
    wfLinewidth = p.wfLinewidth;
    $('wf-width-slider').value = wfLinewidth;
    $('wf-width-val').textContent = p.wfLinewidth.toFixed(1) + ' px';
    const nowNative = nativeLines();
    // During audio-driven morph never switch native/fat lines: that rebuilds the whole wireframe (~1.3 s freeze on big meshes)
    if (prevNative !== nowNative && wireframeMode && !morphAudioOnly) {
      if (loadType === 'mesh' || loadType === 'obj') buildAndAddMeshWireframe(); else rebuildWireframe();
    }
    applyWireframeColor();
  }
  _ts.wfWidth = performance.now() - _tWW;

  // WF opacity
  const _tWO = performance.now();
  if (typeof p.wfOpacity === 'number') {
    wfOpacity = p.wfOpacity;
    $('wf-opacity-slider').value = Math.round(wfOpacity * 100);
    $('wf-opacity-val').textContent = Math.round(wfOpacity * 100) + '%';
    applyWireframeColor();
  }
  _ts.wfOpacity = performance.now() - _tWO;

  // Wireframe mode toggle — always rebuild geometry on change (skip during audio morph)
  const _tWM = performance.now();
  if (!morphAudioOnly && typeof p.wireframeMode === 'boolean' && p.wireframeMode !== wireframeMode) {
    wireframeMode = p.wireframeMode;
    const btn = $('wireframe-btn');
    btn.textContent = wireframeMode ? 'ON' : 'OFF'; btn.classList.toggle('on', wireframeMode);
    if (loadType === 'mesh' || loadType === 'obj') {
      if (wireframeMode) buildAndAddMeshWireframe(); else { removeMeshWireframe(); applyMeshMaterialVisibility(); }
    } else {
      if (!wireframeMode) {
        removeWireframe();
        if (currentObject) currentObject.visible = true;
        wireframeOnly = false;
        const ob = $('wf-only-btn'); ob.textContent = 'OFF'; ob.classList.remove('on');
      } else { rebuildWireframe(); }
    }
    updateWFSubControls();
  }
  _ts.wfMode = performance.now() - _tWM;

  // WF Quad mode — rebuild if WF is on (skip during audio morph)
  if (!morphAudioOnly && typeof p.wfQuadMode === 'boolean' && p.wfQuadMode !== wfQuadMode) {
    wfQuadMode = p.wfQuadMode;
    const qb = $('wf-quad-btn');
    qb.textContent = wfQuadMode ? 'QUADS' : 'ALL'; qb.classList.toggle('on', wfQuadMode);
    if (wireframeMode && (loadType === 'mesh' || loadType === 'obj')) buildAndAddMeshWireframe();
  }

  // WF Only
  if (typeof p.wireframeOnly === 'boolean' && p.wireframeOnly !== wireframeOnly && wireframeMode) {
    wireframeOnly = p.wireframeOnly;
    const b = $('wf-only-btn'); b.textContent = wireframeOnly ? 'ON' : 'OFF'; b.classList.toggle('on', wireframeOnly);
    if (currentObject) currentObject.visible = !wireframeOnly;
  }

  // Max edge
  const _tME = performance.now();
  if (typeof p.maxEdge === 'number') {
    $('max-edge-slider').value = p.maxEdge;
    $('max-edge-val').textContent = p.maxEdge + '%';
    if (rebuildFilters && wireframeMode && visiblePositions) rebuildWireframe();
  }
  _ts.maxEdge = performance.now() - _tME;

  // Pt size
  if (typeof p.ptSize === 'number') {
    ptSize = p.ptSize;
    $('pt-size-slider').value = ptSize;
    $('pt-size-val').textContent = Number.isInteger(ptSize) ? ptSize : ptSize.toFixed(1);
    if (currentObject && loadType === 'points') currentObject.material.size = ptSize * fullRadius * 0.004;
  }

  // Clip (skip during audio morph — sliders and state stay put)
  const _tC = performance.now();
  let splatNeedsRebuild = false;
  if (!morphAudioOnly && typeof p.clipVal === 'number') {
    const prevClip = clipPct();
    $('clip-slider').value = p.clipVal;
    $('clip-val').textContent = p.clipVal >= 100 ? 'OFF' : p.clipVal + '%';
    if (rebuildFilters) {
      if (loadType === 'points') applyPointsFilters();
      else if (loadType === 'splat' && p.clipVal !== prevClip) splatNeedsRebuild = true;
    }
  }
  _ts.clip = performance.now() - _tC;

  // Density (skip during audio morph — sliders and state stay put)
  const _tD = performance.now();
  if (!morphAudioOnly && typeof p.densityPct === 'number') {
    const prevDensity = densityPct;
    densityPct = p.densityPct;
    $('density-slider').value = densityPct;
    $('density-val').textContent = densityPct + '%';
    if (rebuildFilters) {
      if (loadType === 'mesh' || loadType === 'obj') applyMeshDensity();
      else if (loadType === 'splat' && densityPct !== prevDensity) splatNeedsRebuild = true;
    }
  }
  _ts.density = performance.now() - _tD;

  // Camera
  const _tCam = performance.now();
  if (p.camPos && p.camTarget) {
    camera.position.fromArray(p.camPos); controls.target.fromArray(p.camTarget); controls.update();
  }
  _ts.camera = performance.now() - _tCam;

  if (splatNeedsRebuild) triggerSplatRebuild();

  // Displacement — may interpolate during morphAudioOnly
  if (typeof p.dispAmount === 'number') {
    dispAmount = p.dispAmount;
    $('disp-amount-slider').value = Math.round(dispAmount);
    $('disp-amount-val').textContent = Math.round(dispAmount) + '%';
  }
  if (typeof p.dispScale === 'number') {
    dispScale = p.dispScale;
    $('disp-scale-slider').value = Math.round(dispScale);
    $('disp-scale-val').textContent = Math.round(dispScale);
  }
  if (typeof p.dispSpeed === 'number') {
    dispSpeed = p.dispSpeed;
    $('disp-speed-slider').value = Math.round(dispSpeed);
    $('disp-speed-val').textContent = Math.round(dispSpeed);
  }
  updateDispUniforms(0);

  // Edges on/off and angle — skip during morphAudioOnly
  if (!morphAudioOnly && typeof p.edgesOn === 'boolean' && p.edgesOn !== edgesOn) {
    edgesOn = p.edgesOn;
    const btn = $('edges-btn'); btn.textContent = edgesOn ? 'ON' : 'OFF'; btn.classList.toggle('on', edgesOn);
    $('edges-angle-row').style.display = edgesOn ? '' : 'none';
    if (rebuildFilters) buildEdges();
  }
  if (!morphAudioOnly && typeof p.edgeAngle === 'number' && p.edgeAngle !== edgeAngle) {
    edgeAngle = p.edgeAngle;
    $('edges-angle-slider').value = edgeAngle;
    $('edges-angle-val').textContent = edgeAngle + '°';
    if (rebuildFilters && edgesOn) buildEdges();
  }

  // Fog — on/off and color skip during morphAudioOnly; near/far may interpolate
  if (!morphAudioOnly && typeof p.fogOn === 'boolean' && p.fogOn !== fogOn) {
    fogOn = p.fogOn;
    const btn = $('fog-btn'); btn.textContent = fogOn ? 'ON' : 'OFF'; btn.classList.toggle('on', fogOn);
    $('fog-controls').style.display = fogOn ? '' : 'none';
  }
  if (!morphAudioOnly && p.fogColor) {
    fogColor = p.fogColor;
    $('fog-swatch').style.background = fogColor;
    if (p.fogColorLabel) $('fog-col-label').textContent = p.fogColorLabel;
  }
  if (typeof p.fogNear === 'number') { fogNear = p.fogNear; $('fog-near-slider').value = Math.round(fogNear); $('fog-near-val').textContent = Math.round(fogNear) + '%'; }
  if (typeof p.fogFar  === 'number') { fogFar  = p.fogFar;  $('fog-far-slider').value  = Math.round(fogFar);  $('fog-far-val').textContent  = Math.round(fogFar)  + '%'; }
  applyFog();

  // OBJ index — cut at midpoint; fast visibility toggle during audio morph
  if (typeof p.objIndex === 'number' && loadType === 'obj') {
    const tgtIdx = p.objIndex - 1;
    if (tgtIdx >= 0 && tgtIdx < objList.length && tgtIdx !== currentObjIndex) {
      switchToOBJ(tgtIdx, morphAudioOnly);
    }
  }

  const total = performance.now() - _t0;
  if (rebuildFilters) {
    const fmt = (k, v) => v > 0.1 ? `${k}:${v.toFixed(1)}` : null;
    const parts = [fmt('colors',_ts.colors), fmt('lights',_ts.lights), fmt('vtxCol',_ts.vtxCol),
      fmt('wfWidth',_ts.wfWidth), fmt('wfOpacity',_ts.wfOpacity), fmt('wfMode',_ts.wfMode),
      fmt('maxEdge',_ts.maxEdge), fmt('clip',_ts.clip), fmt('density',_ts.density), fmt('camera',_ts.camera)
    ].filter(Boolean);
    console.log(`[Preset] total:${total.toFixed(1)}ms  ${parts.join('  ')}`);
  }
}

// ── Audio ─────────────────────────────────────────────────────────────────────
function ensureAudioCtx() {
  if (!audioCtx) {
    if (opts.audioContext) {
      audioCtx = opts.audioContext;
    } else {
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}  // iOS: ignore silent switch
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
}
// [scroll port] decode with an OfflineAudioContext so no AudioContext is created before a user gesture
let _decodeCtx = null;
function decodeAudio(ab, ok, fail) {
  if (audioCtx) { audioCtx.decodeAudioData(ab, ok, fail); return; }
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!_decodeCtx) _decodeCtx = new OAC(2, 1, 44100);
  const p = _decodeCtx.decodeAudioData(ab, ok, fail);
  if (p && p.catch) p.catch(() => {});
}

function startAudio() {
  if (!audioBuffer || audioPlaying) return;
  ensureAudioCtx();
  if (!audioAnalyser) {
    audioAnalyser = audioCtx.createAnalyser();
    audioAnalyser.fftSize = 256;
    audioAnalyser.smoothingTimeConstant = 0;
    _audioTDBuf = new Uint8Array(audioAnalyser.fftSize);
  }
  audioSource = audioCtx.createBufferSource();
  audioSource.buffer = audioBuffer;
  audioSource.loop = audioLoop;
  audioSource.connect(audioAnalyser);
  audioAnalyser.connect(audioCtx.destination);
  audioSource.onended = () => {
    if (!audioLoop) {
      audioPlaying = false; audioSmoothedRms = 0;
      const btn = $('audio-play-btn');
      btn.textContent = 'PLAY'; btn.classList.remove('on');
      $('audio-meter-fill').style.width = '0%';
      if (currentObject) currentObject.scale.set(1, 1, 1);
      zone.onAudioState('ready');
    }
  };
  document.dispatchEvent(new CustomEvent('do93-stop-audio', { detail: root }));
  audioSource.start();
  audioPlaying = true;
  const btn = $('audio-play-btn');
  btn.textContent = 'STOP'; btn.classList.add('on');
  zone.onAudioState('playing');
}

function stopAudio() {
  if (!audioPlaying) return;
  if (audioSource) { audioSource.onended = null; try { audioSource.stop(); } catch(e) {} audioSource = null; }
  audioPlaying = false; audioSmoothedRms = 0; audioMorphSmoothedRms = 0; audioMorphPeak = 0.001;
  updateDispUniforms(0); applyEdgeOpacity(0);
  const btn = $('audio-play-btn');
  btn.textContent = 'PLAY'; btn.classList.remove('on');
  $('audio-meter-fill').style.width = '0%';
  if (currentObject) currentObject.scale.set(1, 1, 1);
  applyWireframeColor();
  zone.onAudioState(audioBuffer ? 'ready' : 'none');
}

// Stop when another zone starts audio; also cancel any deferred play
document.addEventListener('do93-stop-audio', e => {
  if (e.detail !== root) {
    stopAudio();
    _tapWantsPlay = false;
    _tapStarted = false;
  }
});

function loadAudioFile(f) {
  audioFile = f;
  stopAudio();
  zone.onAudioState('decoding');
  const r = new FileReader();
  r.onload = ev => {
    decodeAudio(ev.target.result.slice(0), buf => {
      audioBuffer = buf;
      const drop = $('audio-drop');
      drop.textContent = f.name; drop.classList.add('has-file');
      $('audio-controls').style.display = '';
      const tgt = $('audio-target-mesh');
      tgt.style.cssText = 'display:flex; flex-direction:column; gap:3px; margin-top:3px';
      meshDualRange  = initDualRange('mesh-dual',  'mesh-dual-label',  {thr: 20, amt: 100, amtMax: 300});
      wfDualRange    = initDualRange('wf-dual',    'wf-dual-label',    {thr: 20, amt: 0,   amtMax: 20});
      morphDualRange = initDualRange('morph-dual', 'morph-dual-label', {thr: 20, amt: 0, amtMax: 20,
        amtFmt: v => { const s = v === 0 ? 0 : 0.01 * Math.pow(2000, v / 20); return 'AMT ' + (s < 1 ? s.toFixed(2) : s.toFixed(1)) + '/s'; }});
      displaceDualRange = initDualRange('disp-dual',  'disp-dual-label',  {thr: 20, amt: 0, amtMax: 100});
      edgesDualRange    = initDualRange('edges-dual', 'edges-dual-label', {thr: 20, amt: 0, amtMax: 100});
      const _mSlider = parseInt($('morph-slider').value);
      const _mFilled = presets.filter(Boolean);
      audioMorphPos = _mFilled.length >= 2 ? (_mSlider / 100) * (_mFilled.length - 1) : 0;
      morphLagTargetPos = audioMorphPos; morphLagPos = audioMorphPos;
      audioMorphLastMs = 0;
      zone.onAudioState('ready');
    }, err => { zone.onAudioState('error'); alert('Could not decode audio: ' + err); });
  };
  r.readAsArrayBuffer(f);
}

// ── GLB helpers ───────────────────────────────────────────────────────────────
async function ensureGLTFExporter() {
  if (!GLTFExporterClass) {
    const m = await import('three/addons/exporters/GLTFExporter.js');
    GLTFExporterClass = m.GLTFExporter;
  }
}

function glbCompressionInfo(buffer) {
  try {
    const dv = new DataView(buffer);
    const len = dv.getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, len)));
    const ext = json.extensionsUsed || [];
    const c = ext.filter(e => /draco|meshopt|quantiz|texture/i.test(e));
    return c.length ? c.join(', ') : 'none';
  } catch (e) { return 'unknown (not a valid GLB header)'; }
}

async function ensureGLTFLoader() {
  if (!GLTFLoaderClass) {
    const [lm, dm, drm] = await Promise.all([
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/libs/meshopt_decoder.module.js').catch(() => ({ MeshoptDecoder: null })),
      import('three/addons/loaders/DRACOLoader.js').catch(() => ({ DRACOLoader: null })),
    ]);
    GLTFLoaderClass = lm.GLTFLoader;
    glbMeshoptDecoder = dm.MeshoptDecoder;
    if (drm.DRACOLoader) {
      glbDracoLoader = new drm.DRACOLoader();
      glbDracoLoader.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.186.0/examples/jsm/libs/draco/gltf/');
    }
    if (glbMeshoptDecoder?.ready) await glbMeshoptDecoder.ready.catch(() => {});
  }
}

async function _tryMeshoptCompressGLB(glbArrayBuffer) {
  try {
    const [coreM, fnM, extM, encMod] = await Promise.all([
      import('@gltf-transform/core'),
      import('@gltf-transform/functions'),
      import('@gltf-transform/extensions'),
      import('https://cdn.jsdelivr.net/npm/meshoptimizer@0.22.0/meshopt_encoder.module.js'),
    ]);
    const MeshoptEncoder = encMod.MeshoptEncoder || encMod.default;
    await MeshoptEncoder.ready;
    const EXT = extM.EXTMeshoptCompression || extM.MeshoptCompression;
    const io = new coreM.WebIO()
      .registerExtensions([EXT])
      .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
    const doc = await io.readBinary(new Uint8Array(glbArrayBuffer));
    await doc.transform(fnM.reorder({ encoder: MeshoptEncoder }));
    const result = await io.writeBinary(doc);
    return result.buffer;
  } catch(e) {
    console.warn('[GLB] meshopt compression skipped:', e.message, '— using uncompressed GLB');
    return null;
  }
}

// ── Load GLB (additive, same selector as OBJ) ─────────────────────────────────
async function loadGLB(buffer, filename) {
  if (loadType !== 'obj') {
    disposeScene();
    loadType = 'obj';
  }

  await ensureGLTFLoader();
  const loader = new GLTFLoaderClass();
  if (glbMeshoptDecoder) loader.setMeshoptDecoder(glbMeshoptDecoder);
  if (glbDracoLoader) loader.setDRACOLoader(glbDracoLoader);

  const gltf = await new Promise((res, rej) => loader.parse(buffer, '', res, rej))
    .catch(err => { console.error('[GLB] Load failed. Compression used: ' + glbCompressionInfo(buffer), err); throw err; });
  gltf.scene.updateMatrixWorld(true);

  const group = new THREE.Group();
  let vc = 0, fc = 0;
  const entryRawGeos = [];

  gltf.scene.traverse(c => {
    if (!c.isMesh) return;
    const geo = c.geometry.clone();
    geo.applyMatrix4(c.matrixWorld);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const merged = mergeVertices(geo);
    if (!merged.attributes.normal) merged.computeVertexNormals();
    entryRawGeos.push(merged);
    vc += merged.attributes.position.count;
    fc += merged.index ? merged.index.count / 3 : 0;
    const mesh = new THREE.Mesh(merged.clone(), lightsOn
      ? new THREE.MeshStandardMaterial({ color: new THREE.Color(meshColor), roughness: 0.6, metalness: 0.1 })
      : new THREE.MeshBasicMaterial({ color: new THREE.Color(meshColor) }));
    group.add(mesh);
  });

  if (!entryRawGeos.length) { alert('No mesh data found in ' + filename); return; }

  const entryFaceCount = Math.round(fc);
  const entry = { name: filename, faceCount: entryFaceCount, group, rawGeos: entryRawGeos, wireObjs: [], edgeObjs: [], totalVerts: vc };
  objList.push(entry);

  const box = new THREE.Box3().setFromObject(group);
  const ctr = new THREE.Vector3(); box.getCenter(ctr); group.position.sub(ctr);
  const sp = new THREE.Sphere(); box.getBoundingSphere(sp);
  scene.add(group);

  if (objList.length === 1) { fullRadius = sp.radius || 1; fitCamera(fullRadius); }
  else group.visible = false;

  const isFirst = objList.length === 1;
  switchToOBJ(objList.length - 1);
  if (wireframeMode) buildAndAddMeshWireframe();
  if (edgesOn) buildEdges();
  if (isFirst) updateConsoleForType();
  console.log(`[PLY Viewer] ${filename} — GLB — ${vc.toLocaleString()} vertices, ${entryFaceCount.toLocaleString()} faces (slot ${objList.length})`);
}

// ── File handling ─────────────────────────────────────────────────────────────
function handleFile(file) {
  const n = file.name.toLowerCase();
  if (n.endsWith('.ply')) {
    currentPlyFile = file;
    const r = new FileReader();
    r.onload = e => { const buf=e.target.result; isGaussianSplatPLY(buf) ? loadGaussianSplat(buf,file.name) : loadPLY(buf,file.name); };
    r.readAsArrayBuffer(file);
  } else if (n.endsWith('.obj')) {
    objFileByName[file.name] = file;
    const r = new FileReader();
    r.onload = e => loadOBJ(e.target.result, file.name);
    r.readAsText(file);
  } else if (n.endsWith('.glb')) {
    objFileByName[file.name] = file;
    const r = new FileReader();
    r.onload = e => loadGLB(e.target.result, file.name).catch(err => { console.error(err); alert('Failed to load GLB: ' + err.message); });
    r.readAsArrayBuffer(file);
  } else { alert('Please drop a .ply, .obj, or .glb file.'); }
}

const fileInput = $('file-input');
$('upload-btn').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', e => { const f=e.target.files[0]; if(f) handleFile(f); fileInput.value=''; });

const viewer = $('viewer');
root.querySelectorAll('[data-plyp-click]').forEach(b => b.addEventListener('click', () => $(b.dataset.plypClick).click()));
const dropOverlay = $('drop-overlay');
let dragCnt = 0;
viewer.addEventListener('dragenter', e => { e.preventDefault(); dragCnt++; dropOverlay.classList.add('show'); });
viewer.addEventListener('dragleave', e => { e.preventDefault(); if(--dragCnt<=0){dragCnt=0;dropOverlay.classList.remove('show');} });
viewer.addEventListener('dragover', e => e.preventDefault());
viewer.addEventListener('drop', e => {
  e.preventDefault(); dragCnt=0; dropOverlay.classList.remove('show');
  const files = Array.from(e.dataTransfer.files);
  if (!files.length) return;
  // If all dropped files are OBJ/GLB, load them all additively
  const allMesh = files.every(f => /\.(obj|glb)$/i.test(f.name));
  if (allMesh && files.length > 1) {
    files.forEach(f => {
      objFileByName[f.name] = f;
      if (f.name.toLowerCase().endsWith('.glb')) {
        const r = new FileReader();
        r.onload = ev => loadGLB(ev.target.result, f.name).catch(e => console.error(e));
        r.readAsArrayBuffer(f);
      } else {
        const r = new FileReader();
        r.onload = ev => loadOBJ(ev.target.result, f.name);
        r.readAsText(f);
      }
    });
  } else {
    handleFile(files[0]);
  }
});

// ── Render loop ───────────────────────────────────────────────────────────────
// [scroll port] frame() is the original loop body; zone.update() decides whether the loop runs
function frame() {
  if (autoRotate && currentObject) currentObject.rotation.y += 0.005 * rotSpeed;
  if (currentSplat) currentSplat.updateSort(renderer, camera);
  controls.update();

  // Audio modulation
  if (audioAnalyser && audioPlaying && _audioTDBuf) {
    audioAnalyser.getByteTimeDomainData(_audioTDBuf);
    let sum = 0;
    for (let i = 0; i < _audioTDBuf.length; i++) { const v = (_audioTDBuf[i] - 128) / 128; sum += v * v; }
    const rms = Math.sqrt(sum / _audioTDBuf.length);
    const alpha = rms > audioSmoothedRms ? 0.5 : 0.08;
    audioSmoothedRms = audioSmoothedRms * (1 - alpha) + rms * alpha;
    $('audio-meter-fill').style.width = Math.min(100, audioSmoothedRms * 400).toFixed(1) + '%';
    // Mesh size
    if (currentObject) {
      const thrM  = getAudioMeshThreshold();
      const exM   = Math.max(0, audioSmoothedRms - thrM);
      const normM = thrM < 1 ? exM / Math.max(0.01, 1 - thrM) : 0;
      currentObject.scale.set(1 + normM * getAudioMeshAmount(), 1 + normM * getAudioMeshAmount(), 1 + normM * getAudioMeshAmount());
    }
    // WF width
    const amtWF = getAudioWFAmount();
    if (amtWF > 0 && wireframeMode && wireframeObj) {
      ensureAudioWFFatLine();
      const thrWF  = getAudioWFThreshold();
      const exWF   = Math.max(0, audioSmoothedRms - thrWF);
      const normWF = thrWF < 1 ? exWF / Math.max(0.01, 1 - thrWF) : 0;
      const twf = Math.max(1.01, wfLinewidth + normWF * amtWF * 20);
      if (wireframeObj.material && wireframeObj.material.linewidth !== undefined) wireframeObj.material.linewidth = twf;
    }
    // Morph — morph-specific smoother: fast attack, faster release than main RMS
    { const ma = rms > audioMorphSmoothedRms ? 0.5 : 0.25;
      audioMorphSmoothedRms = audioMorphSmoothedRms * (1 - ma) + rms * ma; }
    // Auto-gain: running peak, slow decay (~3%/s at 60fps)
    if (audioMorphSmoothedRms > audioMorphPeak) audioMorphPeak = audioMorphSmoothedRms;
    else audioMorphPeak = Math.max(0.001, audioMorphPeak * 0.9995);
    const morphMaxSpd = getAudioMorphSpeed();
    if (morphMaxSpd > 0 && !audioMorphDragging) {
      const _mFilled = presets.filter(Boolean);
      if (_mFilled.length >= 2) {
        const now = performance.now();
        const dt = audioMorphLastMs > 0 ? Math.min(0.1, (now - audioMorphLastMs) / 1000) : 0;
        audioMorphLastMs = now;
        const thrMo  = getAudioMorphThreshold();
        const normRms = audioMorphSmoothedRms / audioMorphPeak;
        const exMo    = Math.max(0, normRms - thrMo);
        const normMo  = Math.min(1, thrMo < 1 ? (exMo / Math.max(0.001, 1 - thrMo)) ** 2 : 0);
        const spd     = normMo * morphMaxSpd;
        if (spd > 0 && dt > 0) {
          const n = _mFilled.length;
          const prevFloor = Math.floor(audioMorphPos) % n;
          if (audioMorphDir === 'fwd') {
            audioMorphPos += spd * dt;
            if (audioMorphPos >= n) audioMorphPos -= n;
          } else if (audioMorphDir === 'bwd') {
            audioMorphPos -= spd * dt;
            if (audioMorphPos < 0) audioMorphPos += n;
          } else {
            audioMorphPos = ((audioMorphPos % n) + n) % n;
            const delta = audioMorphTarget - audioMorphPos;
            if (Math.abs(delta) < 0.02) {
              const reach = Math.max(0.1, normMo * (n - 1));
              audioMorphTarget = ((audioMorphPos + (Math.random() * 2 - 1) * reach) % n + n) % n;
            } else {
              audioMorphPos += Math.min(Math.abs(delta), spd * dt) * Math.sign(delta);
            }
          }
          const posInRange = ((audioMorphPos % n) + n) % n;
          const sliderPct = posInRange / (n - 1) * 100;
          $('morph-slider').value = sliderPct.toFixed(1);
          $('morph-val').textContent = Math.round(sliderPct) + '%';
          morphLagTargetPos = posInRange;
          morphLagNeedsApply = true;
        }
      }
    }
    // Displacement audio target
    if (currentObject && (loadType === 'mesh' || loadType === 'obj')) {
      const amtD = getAudioDispAmount();
      if (amtD > 0) {
        const thrD  = getAudioDispThreshold();
        const exD   = Math.max(0, audioSmoothedRms - thrD);
        const normD = thrD < 1 ? exD / Math.max(0.01, 1 - thrD) : 0;
        updateDispUniforms(normD);
      } else {
        updateDispUniforms(0);
      }
    }
    // Edges opacity audio target
    if (edgeObjs.length > 0) {
      const amtE = getAudioEdgesAmount();
      if (amtE > 0) {
        const thrE  = getAudioEdgesThreshold();
        const exE   = Math.max(0, audioSmoothedRms - thrE);
        const normE = thrE < 1 ? exE / Math.max(0.01, 1 - thrE) : 0;
        applyEdgeOpacity(normE);
      }
    }
  }

  // Morph lag + apply (runs every frame; works with or without audio)
  if (morphLagNeedsApply || Math.abs(morphLagPos - morphLagTargetPos) > 0.0005) {
    const _mFilled = presets.filter(Boolean);
    if (_mFilled.length >= 2) {
      const now = performance.now();
      const dt = morphLagLastMs > 0 ? Math.min(0.1, (now - morphLagLastMs) / 1000) : 0;
      morphLagLastMs = now;
      const tau = morphLag / 100 * 3.0;
      const alpha = (tau > 0.001 && dt > 0) ? dt / (tau + dt) : 1.0;
      morphLagPos += (morphLagTargetPos - morphLagPos) * alpha;
      if (Math.abs(morphLagPos - morphLagTargetPos) < 0.0005) { morphLagPos = morphLagTargetPos; morphLagNeedsApply = false; }
      const n = _mFilled.length;
      const pos = Math.max(0, Math.min(n - 1, morphLagPos));
      const idxA = Math.min(Math.floor(pos), n - 2);
      const tl = pos - idxA;
      applyPreset(lerpPresets(_mFilled[idxA], _mFilled[idxA + 1], tl), { rebuildFilters: false, morphAudioOnly: true });
    } else if (_mFilled.length === 1 && morphLagNeedsApply) {
      morphLagNeedsApply = false;
      applyPreset(_mFilled[0], { rebuildFilters: false });
    } else {
      morphLagNeedsApply = false;
    }
  }

  renderer.render(scene, camera);
}

function onResize() {
  const w=container.clientWidth, h=container.clientHeight;
  if (!w || !h) return;
  camera.aspect=w/h; camera.updateProjectionMatrix(); renderer.setSize(w,h);
  zone.requestRender();
}
const _ro = new ResizeObserver(onResize); _ro.observe(container);

// ── Sidebar toggle ────────────────────────────────────────────────────────────
const SB_KEY = 'do93.scroll.plyp.sidebar';
let _sbStored = null; try { _sbStored = localStorage.getItem(SB_KEY); } catch (e) {}
// [scroll port] console closed unless this browser has opened it before
let sidebarOpen = _sbStored === '1';
function setSidebar(open, store = true) {
  sidebarOpen = open;
  root.classList.toggle('sb-closed', !open);
  $('sb-tab').textContent = open ? '▶' : '◀';
  if (store) { try { localStorage.setItem(SB_KEY, open ? '1' : '0'); } catch (e) {} }
  zone.setConsole(open);
}
if (!sidebarOpen) setSidebar(false, false);
$('sb-tab').addEventListener('click', () => setSidebar(!sidebarOpen));
const _onKey = e => {
  if (!zone.isInView()) return;
  if (e.key === 'Tab' && !e.target.matches('input, select, textarea, [contenteditable]')) {
    e.preventDefault(); setSidebar(!sidebarOpen);
  }
};
document.addEventListener('keydown', _onKey);
document.addEventListener('plyp-toggle-console', () => { if (!zone.isInView()) return; setSidebar(!sidebarOpen); });

$('mesh-swatch').addEventListener('click', e => { if (loadType==='splat') return; openRAL(e,'mesh'); });
$('bg-swatch').addEventListener('click',   e => openRAL(e,'bg'));
$('fog-swatch').addEventListener('click',  e => openRAL(e,'fog'));

// ── Noise Displacement ────────────────────────────────────────────────────────
$('disp-amount-slider').addEventListener('input', () => {
  dispAmount = parseInt($('disp-amount-slider').value);
  $('disp-amount-val').textContent = dispAmount + '%';
  updateDispUniforms(0);
});
$('disp-scale-slider').addEventListener('input', () => {
  dispScale = parseInt($('disp-scale-slider').value);
  $('disp-scale-val').textContent = dispScale;
  updateDispUniforms(0);
});
$('disp-speed-slider').addEventListener('input', () => {
  dispSpeed = parseInt($('disp-speed-slider').value);
  $('disp-speed-val').textContent = dispSpeed;
  updateDispUniforms(0);
});

// ── Edges ─────────────────────────────────────────────────────────────────────
$('edges-btn').addEventListener('click', () => {
  edgesOn = !edgesOn;
  const btn = $('edges-btn'); btn.textContent = edgesOn ? 'ON' : 'OFF'; btn.classList.toggle('on', edgesOn);
  $('edges-angle-row').style.display = edgesOn ? '' : 'none';
  buildEdges();
});
$('edges-angle-slider').addEventListener('input', () => {
  edgeAngle = parseInt($('edges-angle-slider').value);
  $('edges-angle-val').textContent = edgeAngle + '°';
});
$('edges-angle-slider').addEventListener('change', () => {
  edgeAngle = parseInt($('edges-angle-slider').value);
  if (edgesOn) buildEdges();
});

// ── Fog ───────────────────────────────────────────────────────────────────────
$('fog-btn').addEventListener('click', () => {
  fogOn = !fogOn;
  const btn = $('fog-btn'); btn.textContent = fogOn ? 'ON' : 'OFF'; btn.classList.toggle('on', fogOn);
  $('fog-controls').style.display = fogOn ? '' : 'none';
  applyFog();
});
$('fog-near-slider').addEventListener('input', () => {
  fogNear = parseInt($('fog-near-slider').value);
  $('fog-near-val').textContent = fogNear + '%';
  applyFog();
});
$('fog-far-slider').addEventListener('input', () => {
  fogFar = parseInt($('fog-far-slider').value);
  $('fog-far-val').textContent = fogFar + '%';
  applyFog();
});

$('vtx-col-btn').addEventListener('click', () => {
  if (!hasVertexColor || loadType==='splat' || loadType==='obj') return;
  useVtxColors = !useVtxColors; updateVtxColBtn(); applyMaterial();
});

$('wireframe-btn').addEventListener('click', async () => {
  if (!currentObject) return;
  wireframeMode = !wireframeMode;
  const btn = $('wireframe-btn');
  if (loadType === 'mesh' || loadType === 'obj') {
    btn.textContent = wireframeMode ? 'ON' : 'OFF'; btn.classList.toggle('on', wireframeMode);
    if (wireframeMode) buildAndAddMeshWireframe(); else { removeMeshWireframe(); applyMeshMaterialVisibility(); }
    updateWFSubControls();
  } else {
    if (!wireframeMode) {
      removeWireframe(); btn.textContent = 'OFF'; btn.classList.remove('on');
      if (currentObject) currentObject.visible = true;
      wireframeOnly = false;
      $('wf-only-btn').textContent = 'OFF';
      $('wf-only-btn').classList.remove('on');
      updateWFSubControls();
    } else {
      await rebuildWireframe();
    }
  }
});

$('wf-quad-btn').addEventListener('click', () => {
  if (!currentObject || (loadType !== 'mesh' && loadType !== 'obj')) return;
  wfQuadMode = !wfQuadMode;
  const qb = $('wf-quad-btn');
  qb.textContent = wfQuadMode ? 'QUADS' : 'ALL'; qb.classList.toggle('on', wfQuadMode);
  if (wireframeMode) buildAndAddMeshWireframe();
});

$('lights-btn').addEventListener('click', () => {
  if (!currentObject || (loadType !== 'mesh' && loadType !== 'obj')) return;
  lightsOn = !lightsOn;
  applyLights();
});

$('wf-width-slider').addEventListener('input', () => {
  const prevNative = nativeLines();
  wfLinewidth = parseFloat($('wf-width-slider').value);
  $('wf-width-val').textContent = wfLinewidth + ' px';
  const nowNative = nativeLines();
  if (prevNative !== nowNative && wireframeMode) {
    if (loadType === 'mesh' || loadType === 'obj') buildAndAddMeshWireframe();
    else rebuildWireframe();
  }
  applyWireframeColor();
});

$('wf-opacity-slider').addEventListener('input', () => {
  wfOpacity = parseInt($('wf-opacity-slider').value) / 100;
  $('wf-opacity-val').textContent = Math.round(wfOpacity * 100) + '%';
  applyWireframeColor();
});

$('max-edge-slider').addEventListener('input', () => {
  $('max-edge-val').textContent = maxEdgePct() + '%';
  if (!wireframeMode || !visiblePositions) return;
  if (edgeTimer) clearTimeout(edgeTimer);
  edgeTimer = setTimeout(() => { edgeTimer=null; rebuildWireframe(); }, 350);
});

$('wf-only-btn').addEventListener('click', () => {
  if (!wireframeMode || !wireframeObj) return;
  wireframeOnly = !wireframeOnly;
  const btn = $('wf-only-btn');
  btn.textContent = wireframeOnly ? 'ON' : 'OFF'; btn.classList.toggle('on', wireframeOnly);
  if (currentObject) currentObject.visible = !wireframeOnly;
});

$('pt-size-slider').addEventListener('input', () => {
  ptSize = parseFloat($('pt-size-slider').value);
  $('pt-size-val').textContent = Number.isInteger(ptSize) ? ptSize : ptSize.toFixed(1);
  if (currentObject && loadType === 'points') currentObject.material.size = ptSize * fullRadius * 0.004;
});

$('clip-slider').addEventListener('input', () => {
  const cp = parseInt($('clip-slider').value);
  $('clip-val').textContent = cp >= 100 ? 'OFF' : cp + '%';
  if (loadType === 'points') applyPointsFilters();
});
$('clip-slider').addEventListener('change', () => {
  if (loadType === 'splat') triggerSplatRebuild();
});

$('full-range-btn').addEventListener('click', () => {
  if (loadType !== 'splat') return;
  splatFullRange = !splatFullRange;
  const btn = $('full-range-btn');
  const slider = $('clip-slider');
  btn.classList.toggle('on', splatFullRange);
  if (splatFullRange) {
    slider.max = 100;
  } else {
    const needsClamp = parseInt(slider.value) > 50;
    slider.max = 50;
    if (needsClamp) {
      slider.value = 50;
      $('clip-val').textContent = '50%';
      triggerSplatRebuild();
    }
  }
});

$('density-slider').addEventListener('input', () => {
  densityPct = parseInt($('density-slider').value);
  $('density-val').textContent = densityPct + '%';
  if (loadType === 'points') {
    if (densityTimer) clearTimeout(densityTimer);
    densityTimer = setTimeout(() => { densityTimer = null; applyPointsFilters(); }, 400);
  } else if (loadType === 'mesh' || loadType === 'obj') {
    if (densityTimer) clearTimeout(densityTimer);
    densityTimer = setTimeout(() => { densityTimer = null; applyMeshDensity(); }, 400);
  }
});
$('density-slider').addEventListener('change', () => {
  if (loadType === 'splat') triggerSplatRebuild();
});

$('autorot-btn').addEventListener('click', () => {
  autoRotate = !autoRotate;
  const btn = $('autorot-btn');
  btn.textContent = autoRotate ? 'ON' : 'OFF'; btn.classList.toggle('on', autoRotate);
});

$('rot-speed-slider').addEventListener('input', () => {
  rotSpeed = parseFloat($('rot-speed-slider').value);
  $('rot-speed-val').textContent = rotSpeed.toFixed(1);
});

$('reset-btn').addEventListener('click', () => {
  if (!currentObject) return;
  if (loadType !== 'splat') currentObject.rotation.set(0,0,0);
  if (loadType === 'obj') currentObject.position.set(0,0,0);
  if (loadType === 'splat') {
    const cp = parseInt($('clip-slider').value);
    fitCamera((cp / 100) * fullRadius);
  } else {
    if (!savedCamPos) return;
    camera.position.copy(savedCamPos); controls.target.copy(savedCamTarget); controls.update();
  }
});

// ── Preset event listeners ────────────────────────────────────────────────────
// ── OBJ fader ─────────────────────────────────────────────────────────────────
$('obj-fader').addEventListener('input', () => {
  const idx = parseInt($('obj-fader').value) - 1;
  $('obj-fader-val').textContent = (idx + 1) + ' / ' + objList.length;
  if (idx !== currentObjIndex) switchToOBJ(idx);
});

// ── Truncate ──────────────────────────────────────────────────────────────────
$('truncate-btn').addEventListener('click', () => {
  if (loadType !== 'obj' || !currentObject) return;
  const meshChildren = [];
  currentObject.traverse(c => { if (c.isMesh) meshChildren.push(c); });
  let curFaces = 0;
  meshChildren.forEach(c => { curFaces += c.geometry.index ? Math.round(c.geometry.index.count / 3) : Math.round(c.geometry.attributes.position.count / 3); });
  if (!confirm(`Truncate to ${curFaces.toLocaleString()} faces? Can't be undone this session.`)) return;

  const entry = objList[currentObjIndex];
  // Replace rawGeos with current (reduced) geometry clones
  const newRawGeos = meshChildren.map(c => c.geometry.clone());
  entry.rawGeos.forEach(g => { try { g.dispose(); } catch(e) {} });
  entry.rawGeos = newRawGeos;
  rawMeshGeos = newRawGeos;
  entry.faceCount = curFaces;

  // Recalculate totals
  let vc = 0, fc = 0;
  newRawGeos.forEach(g => {
    vc += g.attributes.position.count;
    fc += g.index ? g.index.count / 3 : 0;
  });
  meshTotalVerts = vc;
  meshTotalFaces = Math.round(fc);

  densityPct = 100;
  $('density-slider').value = 100;
  $('density-val').textContent = '100%';
  updateDensityCount(meshTotalVerts, meshTotalVerts, meshTotalFaces, meshTotalFaces);
  updateStatus(entry.name, meshTotalFaces, 'OBJ MESH');
  if (wireframeMode) buildAndAddMeshWireframe();
  if (edgesOn) buildEdges();
  renderObjList();
});

// ── Morph Lag ─────────────────────────────────────────────────────────────────
$('morph-lag-slider').addEventListener('input', () => {
  morphLag = parseInt($('morph-lag-slider').value);
  $('morph-lag-val').textContent = morphLag;
});

$('preset-add-btn').addEventListener('click', () => {
  presets.push(null); savePresetsToStorage(); renderPresetGrid();
});

$('preset-export-btn').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(presets, null, 2)], { type: 'application/json' }));
  a.download = 'ply_viewer_presets.json'; a.click(); URL.revokeObjectURL(a.href);
});

$('preset-import-btn').addEventListener('click', () => {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json';
  inp.onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = ev => {
      try {
        const loaded = JSON.parse(ev.target.result);
        if (Array.isArray(loaded)) {
          presets = loaded; while (presets.length < 20) presets.push(null);
          savePresetsToStorage(); renderPresetGrid();
        }
      } catch(e) { alert('Invalid preset file.'); }
    };
    r.readAsText(f);
  };
  inp.click();
});

$('preset-clear-btn').addEventListener('click', () => {
  if (!confirm(`Clear all ${presets.length} preset slots? Can't be undone.`)) return;
  presets = new Array(presets.length).fill(null);
  savePresetsToStorage(); renderPresetGrid();
});

$('morph-slider').addEventListener('mousedown', () => { audioMorphDragging = true; });
$('morph-slider').addEventListener('mouseup', () => {
  const filled = presets.filter(Boolean);
  if (filled.length >= 2) {
    const val = parseInt($('morph-slider').value);
    const pos = (val / 100) * (filled.length - 1);
    audioMorphPos = pos;
    // Sync lag to prevent snap when audio morph resumes
    morphLagTargetPos = pos; morphLagPos = pos;
  }
  audioMorphDragging = false;
});

$('morph-slider').addEventListener('input', () => {
  const val = parseInt($('morph-slider').value);
  $('morph-val').textContent = val + '%';
  const filled = presets.filter(Boolean);
  if (!filled.length) return;
  morphLagTargetPos = filled.length === 1 ? 0 : val / 100 * (filled.length - 1);
  morphLagNeedsApply = true;
});

$('morph-slider').addEventListener('change', () => {
  if (!presets.some(Boolean)) return;
  if (loadType === 'splat') triggerSplatRebuild();
  else if (loadType === 'mesh' || loadType === 'obj') applyMeshDensity();
  else if (loadType === 'points') applyPointsFilters();
});

['fwd','bwd','rnd'].forEach(dir => {
  $('morph-dir-' + dir).addEventListener('click', () => {
    audioMorphDir = dir;
    ['fwd','bwd','rnd'].forEach(d => $('morph-dir-' + d).classList.toggle('on', d === dir));
    if (dir === 'rnd') {
      const filled = presets.filter(Boolean);
      if (filled.length >= 2) audioMorphTarget = Math.floor(Math.random() * filled.length);
    }
  });
});

// ── Audio event listeners ─────────────────────────────────────────────────────
const audioDrop = $('audio-drop');

audioDrop.addEventListener('dragenter', e => { e.preventDefault(); e.stopPropagation(); audioDrop.classList.add('dragover'); });
audioDrop.addEventListener('dragleave', e => { e.stopPropagation(); audioDrop.classList.remove('dragover'); });
audioDrop.addEventListener('dragover',  e => { e.preventDefault(); e.stopPropagation(); });
audioDrop.addEventListener('drop', e => {
  e.preventDefault(); e.stopPropagation(); audioDrop.classList.remove('dragover');
  const f = e.dataTransfer.files[0]; if (!f) return;
  if (!/\.(mp3|wav|aiff?|m4a|ogg)$/i.test(f.name)) { alert('Unsupported audio format.'); return; }
  loadAudioFile(f);
});

audioDrop.addEventListener('click', () => {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.mp3,.wav,.aiff,.aif,.m4a,.ogg';
  inp.onchange = e => { const f = e.target.files[0]; if (f) loadAudioFile(f); };
  inp.click();
});

$('audio-play-btn').addEventListener('click', () => {
  if (audioPlaying) stopAudio(); else { zone.activate(); startAudio(); }
});

$('audio-loop-btn').addEventListener('click', () => {
  audioLoop = !audioLoop;
  const btn = $('audio-loop-btn');
  btn.classList.toggle('on', audioLoop);
  if (audioSource) audioSource.loop = audioLoop;
});

// ── Export event listeners ────────────────────────────────────────────────────
$('rec-audio-btn').addEventListener('click', () => {
  recAudioOn = !recAudioOn;
  $('rec-audio-btn').classList.toggle('on', recAudioOn);
});

$('rec-btn').addEventListener('click', () => {
  if (mediaRecorder && mediaRecorder.state === 'recording') stopRecording();
  else startRecording();
});

$('pkg-mesh-format').addEventListener('change', e => { meshFormat = e.target.value; });
$('pkg-export-btn').addEventListener('click', () => exportPackage().catch(e => { console.error(e); alert('Export failed: '+e.message); }));
$('saveall-btn').addEventListener('click', () => saveAll().catch(e => { console.error(e); alert('Save All failed: ' + e.message); }));
$('loadall-btn').addEventListener('click', () => loadAll().catch(e => { console.error(e); alert('Load All failed: ' + e.message); }));
$('pkg-import-btn').addEventListener('click', () => importPackage().catch(e => { console.error(e); alert('Import failed: '+e.message); }));

// ── Collapsible sections ──────────────────────────────────────────────────────
const CS_KEY = 'do93.scroll.plyp.sections';
(function initSections() {
  let state = {};
  try { state = JSON.parse(localStorage.getItem(CS_KEY)) || {}; } catch {}
  root.querySelectorAll('.cs-hdr').forEach(hdr => {
    const sec = hdr.dataset.sec;
    const body = $('cs-' + sec);
    if (!body) return;
    const arr = hdr.querySelector('.cs-arr');
    if (state[sec] === true) { body.style.display = 'none'; arr.textContent = '▸'; }
    hdr.addEventListener('click', () => {
      let st = {};
      try { st = JSON.parse(localStorage.getItem(CS_KEY)) || {}; } catch {}
      const closing = body.style.display !== 'none';
      body.style.display = closing ? 'none' : '';
      arr.textContent = closing ? '▸' : '▾';
      st[sec] = closing;
      try { localStorage.setItem(CS_KEY, JSON.stringify(st)); } catch {}
    });
  });
})();

// Block console wheel events from reaching OrbitControls
$('console').addEventListener('wheel', e => e.stopPropagation(), { passive: false });

// ── Init presets ──────────────────────────────────────────────────────────────
loadPresetsFromStorage();
renderPresetGrid();

// ── RAL picker ────────────────────────────────────────────────────────────────
let ralTarget  = null;
const ralPopup = $('ral-popup');
const ralTip   = $('ral-tooltip');

(function buildPicker() {
  let h = '';
  for (const [cat, colors] of Object.entries(RAL)) {
    h += `<span class="ral-cat-label">${cat}</span><div class="ral-swatches">`;
    colors.forEach(([code,hex,name]) => { h += `<div class="ral-sw" style="background:${hex}" data-code="${code}" data-hex="${hex}" data-name="${name}"></div>`; });
    h += '</div>';
  }
  ralPopup.innerHTML = h;
})();

function openRAL(e, target) {
  e.stopPropagation(); ralTarget = target;
  const cur = target === 'mesh' ? meshColor : target === 'fog' ? fogColor : bgColor;
  ralPopup.querySelectorAll('.ral-sw').forEach(s => s.classList.toggle('selected', s.dataset.hex.toUpperCase() === cur.toUpperCase()));
  const rect = e.currentTarget.getBoundingClientRect();
  ralPopup.style.left = 'auto';
  ralPopup.style.right = Math.max(0, window.innerWidth - rect.right) + 'px';
  const sb = window.innerHeight - rect.bottom - 6;
  if (sb >= 380) { ralPopup.style.top = rect.bottom+6+'px'; ralPopup.style.bottom='auto'; }
  else           { ralPopup.style.bottom = window.innerHeight-rect.top+6+'px'; ralPopup.style.top='auto'; }
  ralPopup.classList.add('open');
}

ralPopup.addEventListener('click', e => {
  const sw = e.target.closest('.ral-sw'); if (!sw) return;
  const { hex, code } = sw.dataset;
  if (ralTarget === 'mesh') {
    meshColor = hex;
    $('mesh-swatch').style.background = hex;
    $('mesh-col-label').textContent = 'RAL ' + code;
    if (currentObject && loadType !== 'splat') applyMaterial();
    applyWireframeColor();
  } else if (ralTarget === 'fog') {
    fogColor = hex;
    $('fog-swatch').style.background = hex;
    $('fog-col-label').textContent = 'RAL ' + code;
    applyFog();
  } else {
    bgColor = hex;
    $('bg-swatch').style.background = hex;
    $('bg-col-label').textContent = 'RAL ' + code;
    root.style.background = hex;
    root.dispatchEvent(new CustomEvent('plyp-bg', { detail: hex, bubbles: true }));
  }
  ralPopup.querySelectorAll('.ral-sw').forEach(s => s.classList.remove('selected'));
  sw.classList.add('selected');
  ralPopup.classList.remove('open'); ralTip.style.display = 'none';
});

ralPopup.addEventListener('mousemove', e => {
  const sw = e.target.closest('.ral-sw');
  if (sw) { ralTip.textContent=`RAL ${sw.dataset.code} — ${sw.dataset.name}`; ralTip.style.display='block'; ralTip.style.left=e.clientX+14+'px'; ralTip.style.top=e.clientY-10+'px'; }
  else ralTip.style.display = 'none';
});
ralPopup.addEventListener('mouseleave', () => ralTip.style.display = 'none');
document.addEventListener('click', e => {
  if (!ralPopup.contains(e.target) && e.target!==$('mesh-swatch') && e.target!==$('bg-swatch') && e.target!==$('fog-swatch'))
    { ralPopup.classList.remove('open'); ralTip.style.display = 'none'; }
});

// ── Recording (from days-of-glitch.html) ──────────────────────────────────────
function startRecording() {
  recChunks = [];
  const resVal = $('rec-res').value;
  const cont = $('canvas-container');
  recOrigW = cont.clientWidth; recOrigH = cont.clientHeight;
  let rW, rH;
  if (resVal === 'window') { rW = recOrigW; rH = recOrigH; }
  else { [rW, rH] = resVal.split(',').map(Number); }
  renderer.setSize(rW, rH);
  camera.aspect = rW / rH; camera.updateProjectionMatrix();

  const mime = $('rec-format').value;
  const usedMime = MediaRecorder.isTypeSupported(mime) ? mime : 'video/webm';
  const videoStream = renderer.domElement.captureStream(30);

  let stream = videoStream;
  if (recAudioOn && audioCtx && audioAnalyser) {
    recAudioDest = audioCtx.createMediaStreamDestination();
    audioAnalyser.connect(recAudioDest);
    stream = new MediaStream([...videoStream.getTracks(), ...recAudioDest.stream.getTracks()]);
  }

  mediaRecorder = new MediaRecorder(stream, { mimeType: usedMime, videoBitsPerSecond: 25000000 });
  mediaRecorder.ondataavailable = e => { if (e.data.size > 0) recChunks.push(e.data); };
  mediaRecorder.onstop = () => {
    clearInterval(recTimerIntv); recTimerIntv = null;
    renderer.setSize(recOrigW, recOrigH);
    camera.aspect = recOrigW / recOrigH; camera.updateProjectionMatrix();
    if (recAudioDest && audioAnalyser) { try { audioAnalyser.disconnect(recAudioDest); } catch(e){} recAudioDest = null; }
    $('rec-btn').textContent = 'REC';
    $('rec-btn').classList.remove('on');
    const blob = new Blob(recChunks, { type: usedMime });
    const p2 = v => String(v).padStart(2,'0');
    const nd = new Date();
    const ts = nd.getFullYear()+p2(nd.getMonth()+1)+p2(nd.getDate())+'_'+p2(nd.getHours())+p2(nd.getMinutes())+p2(nd.getSeconds());
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'plyviewer_'+ts+'.webm';
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  mediaRecorder.start(100);
  recStartTime = Date.now();
  $('rec-btn').textContent = 'STOP';
  $('rec-btn').classList.add('on');
  recTimerIntv = setInterval(() => {
    const s = Math.floor((Date.now() - recStartTime) / 1000);
    $('rec-timer').textContent = Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
  }, 500);
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
}

// ── Package export / import ───────────────────────────────────────────────────
function _pkgTimestamp() {
  const p = v => String(v).padStart(2,'0'), d = new Date();
  return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'_'+p(d.getHours())+p(d.getMinutes());
}

async function _loadLameJS() {
  if (window.lamejs) return;
  await new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.all.js';
    s.onload = res; s.onerror = rej;
    document.head.appendChild(s);
  });
}

async function _loadJSZip() {
  if (window.JSZip) return;
  await new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
    s.onload = res; s.onerror = rej;
    document.head.appendChild(s);
  });
}

async function _encodeMP3(audioBuf) {
  await _loadLameJS();
  const { Mp3Encoder } = lamejs;
  const nCh = audioBuf.numberOfChannels;
  const sr = audioBuf.sampleRate;
  const enc = new Mp3Encoder(nCh, sr, 320);
  const blockSize = 1152;
  const L = audioBuf.getChannelData(0);
  const R = nCh > 1 ? audioBuf.getChannelData(1) : L;
  const toInt16 = f => { const v = Math.max(-1, Math.min(1, f)); return v < 0 ? v * 32768 : v * 32767; };
  const parts = [];
  for (let i = 0; i < L.length; i += blockSize) {
    const lBlock = new Int16Array(Math.min(blockSize, L.length - i));
    const rBlock = new Int16Array(lBlock.length);
    for (let j = 0; j < lBlock.length; j++) { lBlock[j] = toInt16(L[i+j]); rBlock[j] = toInt16(R[i+j]); }
    const d = nCh > 1 ? enc.encodeBuffer(lBlock, rBlock) : enc.encodeBuffer(lBlock);
    if (d.length > 0) parts.push(d);
  }
  const flush = enc.flush(); if (flush.length > 0) parts.push(flush);
  return new Blob(parts, { type: 'audio/mpeg' });
}

async function exportPackage() {
  if (!objList.length && !presets.filter(Boolean).length) { alert('Nothing to export.'); return; }
  const fmt = meshFormat;
  const folderName = 'PLY_Package_' + _pkgTimestamp();

  // ── Build GLBs ───────────────────────────────────────────────────────────────
  const glbBlobs = {}; // glbName → Blob
  if (fmt !== 'obj') {
    await ensureGLTFExporter();
    for (const entry of objList) {
      const tmpScene = new THREE.Scene();
      let hasMesh = false;
      entry.group.traverse(c => {
        if (!c.isMesh || c.isLineSegments2) return;
        tmpScene.add(new THREE.Mesh(c.geometry, new THREE.MeshStandardMaterial({ color: new THREE.Color(meshColor), roughness: 0.6, metalness: 0.1 })));
        hasMesh = true;
      });
      if (!hasMesh) continue;
      const baseName = entry.name.replace(/\.[^.]+$/, '');
      const glbName  = baseName + '.glb';
      const glbBuffer = await new Promise((res, rej) => new GLTFExporterClass().parse(tmpScene, res, rej, { binary: true }));
      let curFaces = 0;
      entry.group.traverse(c => {
        if (!c.isMesh || c.isLineSegments2) return;
        curFaces += c.geometry.index ? Math.round(c.geometry.index.count / 3) : Math.round(c.geometry.attributes.position.count / 3);
      });
      const compressed = await _tryMeshoptCompressGLB(glbBuffer);
      const finalBuffer = compressed || glbBuffer;
      glbBlobs[glbName] = new Blob([finalBuffer], { type: 'model/gltf-binary' });
      console.log(`[Export GLB] ${glbName}: ${curFaces.toLocaleString()} faces, ${(glbBuffer.byteLength/1024).toFixed(1)} KB raw → ${(finalBuffer.byteLength/1024).toFixed(1)} KB${compressed ? ' (meshopt)' : ' (uncompressed)'}`);
    }
  }

  // ── presets.json ─────────────────────────────────────────────────────────────
  const meshNames = objList.map(e => fmt === 'obj' ? e.name : e.name.replace(/\.[^.]+$/, '') + '.glb');
  const presetsData = {
    slotCount: presets.length,
    slots: presets.map((pr, i) => pr ? { ...pr, _slot: i } : null),
    meshFormat: fmt,
    meshFiles: meshNames,
    ...(fmt === 'both' ? { sourceFiles: objList.map(e => 'source/' + e.name) } : {}),
    objFiles: objList.map(e => e.name),
    audioFile: audioFile ? audioFile.name.replace(/\.[^.]+$/, '') + '.mp3' : null,
  };

  let useDir = false, dirHandle = null;
  if (typeof window.showDirectoryPicker === 'function') {
    try {
      const root = await window.showDirectoryPicker({ mode: 'readwrite' });
      dirHandle = await root.getDirectoryHandle(folderName, { create: true });
      useDir = true;
    } catch(e) { if (e.name === 'AbortError') return; }
  }

  if (useDir) {
    const pjFh = await dirHandle.getFileHandle('presets.json', { create: true });
    const pjW = await pjFh.createWritable(); await pjW.write(JSON.stringify(presetsData, null, 2)); await pjW.close();
    for (const [name, blob] of Object.entries(glbBlobs)) {
      const fh = await dirHandle.getFileHandle(name, { create: true });
      const w = await fh.createWritable(); await w.write(blob); await w.close();
    }
    if (fmt !== 'glb') {
      const targetDir = fmt === 'both'
        ? await dirHandle.getDirectoryHandle('source', { create: true })
        : dirHandle;
      for (const e of objList) {
        const rf = objFileByName[e.name]; if (!rf) continue;
        const fh = await targetDir.getFileHandle(e.name, { create: true });
        const w = await fh.createWritable(); await w.write(rf); await w.close();
      }
    }
    if (audioFile) {
      const isMP3 = audioFile.type === 'audio/mpeg' || audioFile.name.toLowerCase().endsWith('.mp3');
      const fname = audioFile.name.replace(/\.[^.]+$/, '') + '.mp3';
      const blob = isMP3 ? audioFile : await _encodeMP3(audioBuffer);
      const fh = await dirHandle.getFileHandle(fname, { create: true });
      const w = await fh.createWritable(); await w.write(blob); await w.close();
    }
    alert('Package saved: ' + folderName);
  } else {
    await _loadJSZip();
    const zip = new JSZip();
    zip.file('presets.json', JSON.stringify(presetsData, null, 2));
    for (const [name, blob] of Object.entries(glbBlobs)) zip.file(name, blob);
    if (fmt !== 'glb') {
      const prefix = fmt === 'both' ? 'source/' : '';
      for (const e of objList) { const rf = objFileByName[e.name]; if (rf) zip.file(prefix + e.name, rf); }
    }
    if (audioFile) {
      const isMP3 = audioFile.type === 'audio/mpeg' || audioFile.name.toLowerCase().endsWith('.mp3');
      const fname = audioFile.name.replace(/\.[^.]+$/, '') + '.mp3';
      const blob = isMP3 ? audioFile : await _encodeMP3(audioBuffer);
      zip.file(fname, blob);
    }
    const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(zipBlob);
    a.download = folderName + '.zip'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
}

// ── Save All / Load All (full session) ───────────────────────────────────────
async function saveAll() {
  if (typeof window.showDirectoryPicker !== 'function') { alert('Save All needs Chrome or Edge (folder access).'); return; }
  let root;
  try { root = await window.showDirectoryPicker({ mode: 'readwrite' }); }
  catch (e) { if (e.name === 'AbortError') return; throw e; }
  const folderName = 'PLY_Session_' + _pkgTimestamp();
  const dir = await root.getDirectoryHandle(folderName, { create: true });
  const writeFile = async (name, data) => {
    const fh = await dir.getFileHandle(name, { create: true });
    const w = await fh.createWritable(); await w.write(data); await w.close();
  };
  const meshFiles = [];
  for (const e of objList) {
    const f = objFileByName[e.name];
    if (f) { await writeFile(f.name, f); meshFiles.push(f.name); }
    else console.warn('[Save All] original file missing for', e.name);
  }
  let plyName = null;
  if (loadType && loadType !== 'obj' && currentPlyFile) { await writeFile(currentPlyFile.name, currentPlyFile); plyName = currentPlyFile.name; }
  let audioName = null;
  if (audioFile) { await writeFile(audioFile.name, audioFile); audioName = audioFile.name; }
  const dr = r => (r && r.raw) ? r.raw() : null;
  const state = {
    type: 'ply-viewer-session', version: 1, savedAt: new Date().toISOString(),
    loadType, current: capturePreset(),
    live: {
      morphLag, morphSlider: parseInt($('morph-slider').value), audioMorphDir, audioLoop,
      audioMod: { mesh: dr(meshDualRange), wf: dr(wfDualRange), morph: dr(morphDualRange), disp: dr(displaceDualRange), edges: dr(edgesDualRange) },
    },
    files: { meshes: meshFiles, ply: plyName, audio: audioName },
    presets: { slotCount: presets.length, slots: presets },
  };
  await writeFile('session.json', JSON.stringify(state, null, 2));
  console.log('[Save All] ' + folderName + ': ' + meshFiles.length + ' mesh file(s)' + (plyName ? ', PLY' : '') + (audioName ? ', audio' : '') + ', ' + presets.filter(Boolean).length + ' presets');
  alert('Saved: ' + folderName);
}

async function loadAll() {
  if (typeof window.showDirectoryPicker !== 'function') { alert('Load All needs Chrome or Edge (folder access).'); return; }
  let dir;
  try { dir = await window.showDirectoryPicker({ mode: 'read' }); }
  catch (e) { if (e.name === 'AbortError') return; throw e; }
  const getFile = async name => { try { return await (await dir.getFileHandle(name)).getFile(); } catch (e) { return null; } };
  const sf = await getFile('session.json');
  if (!sf) { alert('No session.json in this folder. Pick a PLY_Session folder.'); return; }
  const st = JSON.parse(await sf.text());
  await loadSession(st, getFile);
}

// [scroll port] shared by Load All (folder) and LOAD (URLs). Same steps as the original Load All;
// presets/live settings are applied before the meshes and the audio decode runs in parallel with
// the mesh build, so Play is ready as early as possible.
async function loadSession(st, getFile) {
  const files = st.files || {};
  stopAudio();
  disposeScene(); loadType = null; objFileByName = {}; currentPlyFile = null;
  if (st.presets) {
    const slots = st.presets.slots || [];
    presets = new Array(st.presets.slotCount || 20).fill(null).map((_, i) => slots[i] || null);
    savePresetsToStorage(); renderPresetGrid();
  }
  const lv = st.live || {};
  const ls = $('morph-lag-slider');
  ls.value = lv.morphLag ?? 0; ls.dispatchEvent(new Event('input'));
  if (lv.audioMorphDir) $('morph-dir-' + lv.audioMorphDir).click();
  $('morph-slider').value = lv.morphSlider ?? 0;
  $('morph-val').textContent = Math.round(lv.morphSlider ?? 0) + '%';
  const audioDone = (async () => {
    if (!files.audio) return;
    const f = await getFile(files.audio);
    if (!f) { console.warn('[Load All] missing', files.audio); return; }
    audioBuffer = null; meshDualRange = null;
    loadAudioFile(f);
    for (let i = 0; i < 300 && !(audioBuffer && meshDualRange); i++) await new Promise(r => setTimeout(r, 50));
    if (lv.audioLoop !== undefined && lv.audioLoop !== audioLoop) $('audio-loop-btn').click();
    const am = lv.audioMod || {};
    const setDR = (r, v) => { if (r && v && r.set) r.set(v.thr, v.amt); };
    setDR(meshDualRange, am.mesh); setDR(wfDualRange, am.wf); setDR(morphDualRange, am.morph);
    setDR(displaceDualRange, am.disp); setDR(edgesDualRange, am.edges);
  })();
  if (files.ply) {
    const f = await getFile(files.ply);
    if (f) {
      currentPlyFile = f;
      const buf = await f.arrayBuffer();
      if (isGaussianSplatPLY(buf)) await loadGaussianSplat(buf, f.name); else loadPLY(buf, f.name);
    } else console.warn('[Load All] missing', files.ply);
  }
  for (const name of (files.meshes || [])) {
    const f = await getFile(name);
    if (!f) { console.warn('[Load All] missing', name); continue; }
    objFileByName[name] = f;
    zone.onStage('building mesh');
    await new Promise(r => setTimeout(r, 30));  // let the stage label paint before the heavy build
    if (name.toLowerCase().endsWith('.glb')) await loadGLB(f.__ab || await f.arrayBuffer(), name).catch(e => console.error(e));
    else loadOBJ(await f.text(), name);
    f.__ab = null;
  }
  if (st.current) {
    if (!_startDensityApplied && typeof opts.startDensity === 'number') {
      st.current = Object.assign({}, st.current, { densityPct: opts.startDensity });
      _startDensityApplied = true;
    }
    zone.onStage('applying look'); await new Promise(r => setTimeout(r, 30));
    applyPreset(st.current, { rebuildFilters: true });
    await new Promise(r => setTimeout(r, 0));
    while (meshSimplifyBusy) await new Promise(r => setTimeout(r, 50));
  }
  zone.requestRender();
  zone.onStage(null);
  if (opts.onReady) opts.onReady();
  await audioDone;
  const _mf = presets.filter(Boolean);
  audioMorphPos = _mf.length >= 2 ? (parseInt($('morph-slider').value) / 100) * (_mf.length - 1) : 0;
  morphLagTargetPos = audioMorphPos; morphLagPos = audioMorphPos;
  console.log('[Load All] session from ' + (st.savedAt || '?') + ' loaded');
}

async function importPackage() {
  let entries = null, getFile = null;
  const hasDP = typeof window.showDirectoryPicker === 'function';

  if (hasDP) {
    try {
      const root = await window.showDirectoryPicker({ mode: 'read' });
      entries = {};
      for await (const [name, handle] of root.entries()) entries[name] = handle;
      getFile = async name => { const h = entries[name]; return h?.kind === 'file' ? h.getFile() : null; };
    } catch(e) { if (e.name === 'AbortError') return; entries = null; }
  }

  if (!entries) {
    // ZIP fallback
    await _loadJSZip();
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.zip';
    inp.click();
    await new Promise(res => inp.addEventListener('change', res, { once: true }));
    if (!inp.files[0]) return;
    const zip = await JSZip.loadAsync(inp.files[0]);
    entries = {};
    zip.forEach((path, zf) => { entries[zf.name] = zf; });
    getFile = async name => {
      const zf = entries[name]; if (!zf) return null;
      const ab = await zf.async('arraybuffer');
      return new File([ab], name);
    };
  }

  const pjFile = await getFile('presets.json');
  if (!pjFile) { alert('No presets.json found in package.'); return; }
  const presetsData = JSON.parse(await pjFile.text());

  // ── Determine which mesh files to load ───────────────────────────────────────
  const fmt = presetsData.meshFormat || 'obj';
  let meshFiles   = presetsData.meshFiles  || presetsData.objFiles || [];
  let useOriginals = false;

  if (fmt === 'both') {
    const sourceFiles = presetsData.sourceFiles || [];
    if (sourceFiles.length) {
      useOriginals = confirm('Load originals (OBJ) or web-optimised (GLB)?\nOK = GLB   Cancel = OBJ');
      if (!useOriginals) {
        // load source/ OBJs matched by base filename
        meshFiles = sourceFiles;
      }
    }
  }

  // ── Load meshes ───────────────────────────────────────────────────────────────
  for (const meshPath of meshFiles) {
    const name = meshPath.split('/').pop();
    const f = await getFile(meshPath) || await getFile(name);
    if (!f) { console.warn('[importPackage] mesh not found:', meshPath); continue; }
    if (name.toLowerCase().endsWith('.glb')) {
      const ab = await f.arrayBuffer();
      await loadGLB(ab, name).catch(e => console.error('[importPackage] GLB load failed:', e));
    } else {
      objFileByName[name] = f;
      const text = await f.text();
      loadOBJ(text, name);
    }
  }

  // ── Load audio ────────────────────────────────────────────────────────────────
  if (presetsData.audioFile) {
    const f = await getFile(presetsData.audioFile);
    if (f) loadAudioFile(f);
  }

  // ── Load presets ──────────────────────────────────────────────────────────────
  if (presetsData.slots) {
    presets = new Array(presetsData.slotCount ?? 20).fill(null);
    presetsData.slots.forEach((pr, i) => { if (pr) { const { _slot, ...rest } = pr; presets[_slot ?? i] = rest; } });
    savePresetsToStorage(); renderPresetGrid();
  }
  alert('Package imported.');
}

// ══ [scroll port] Zone glue: activation, render gating, loader, Play button, URL loading ══════════
const canvasEl   = renderer.domElement;
const loaderEl   = $('loader');
let _progress = {};      // label -> {loaded,total}
let _stage    = null;
let _audioState = 'none';
let _loaderRaf = 0;

function _fmtMB(n) { return (n / 1048576).toFixed(1); }
function _drawLoader() {
  _loaderRaf = 0;
  const lines = [];
  for (const [k, p] of Object.entries(_progress)) {
    if (p.done) continue;
    lines.push(k + '  ' + _fmtMB(p.loaded) + (p.total ? ' / ' + _fmtMB(p.total) + ' MB' : ' MB'));
  }
  if (_stage) lines.push(_stage);
  loaderEl.textContent = lines.join('\n');
  loaderEl.classList.toggle('show', lines.length > 0);
}
function _queueLoader() { if (!_loaderRaf) _loaderRaf = requestAnimationFrame(_drawLoader); }

// Music starts on the first tap/click on the zone's canvas (no button). A scroll is not a tap.
// A tap before the audio is decoded unlocks the AudioContext in that gesture (iOS needs this);
// playback then starts as soon as decoding is done.
let _tapWantsPlay = false, _tapStarted = false;
function _syncPlay() {
  if (_tapWantsPlay && !_tapStarted && _audioState === 'ready' && !audioPlaying) { _tapStarted = true; startAudio(); }
}

Object.assign(zone, {
  // Mouse/touch control of the model (rotate/zoom/pan) only while the console is open.
  // Console closed: the page scrolls over the zone and the model can't be moved.
  setConsole(open) {
    zone._active = !!open;
    root.classList.toggle('plyp-active', zone._active);
    controls.enabled = zone._active;
    canvasEl.style.touchAction = zone._active ? 'none' : 'pan-y';
    zone.update();
  },
  activate() { zone.update(); },
  deactivate() { zone.update(); },
  update() {
    const run = zone._inView && !document.hidden && (zone._active || audioPlaying);
    if (run === zone._running) return;
    zone._running = run;
    renderer.setAnimationLoop(run ? frame : null);
    if (!run) { morphLagLastMs = 0; audioMorphLastMs = 0; }
  },
  requestRender() {
    if (zone._running || zone._renderQueued) return;
    zone._renderQueued = true;
    requestAnimationFrame(() => {
      zone._renderQueued = false;
      if (zone._running || document.hidden) return;
      controls.update();
      renderer.render(scene, camera);
    });
  },
  onAudioState(s) {
    _audioState = s;
    _syncPlay();
    zone.update();
  },
  onStage(s) { _stage = s ? s.toUpperCase() : null; _queueLoader(); },
  onProgress(label, loaded, total, done) { _progress[label] = { loaded, total, done }; _queueLoader(); },
  backend: backendName,
});

zone.setConsole(sidebarOpen);
canvasEl.addEventListener('click', () => {
  if (_tapStarted) return;
  _tapWantsPlay = true;
  ensureAudioCtx();
  _syncPlay();
});

const _io = new IntersectionObserver(entries => {
  for (const en of entries) {
    zone._inView = en.isIntersecting;
    zone.update();
    if (zone._inView) zone.requestRender();
    if (!zone._inView && zone._active) zone.setConsole(false);
  }
}, { threshold: 0 });
_io.observe(root);
const _onVis = () => zone.update();
document.addEventListener('visibilitychange', _onVis);

// ── URL loading (Bunny) ─────────────────────────────────────────────────────────────────────────
const BOOT = window.DO93_SCROLL || {};
const xhrGet = BOOT.xhr || ((url, type) => {
  const job = { loaded: 0, total: 0, listeners: [] };
  job.promise = new Promise((res, rej) => {
    const x = new XMLHttpRequest();
    x.open('GET', url); x.responseType = type;
    x.onprogress = ev => { job.loaded = ev.loaded; job.total = ev.lengthComputable ? ev.total : 0; job.listeners.forEach(f => f(job)); };
    x.onload = () => (x.status >= 200 && x.status < 300) ? res(x.response) : rej(new Error('HTTP ' + x.status + ' ' + url));
    x.onerror = () => rej(new Error('Network error ' + url));
    x.send();
  });
  return job;
});
function getJob(url, type) {
  const pf = BOOT.prefetch && BOOT.prefetch[url];
  if (pf) { delete BOOT.prefetch[url]; return pf; }
  return xhrGet(url, type);
}
function trackJob(job, label) {
  const f = j => zone.onProgress(label, j.loaded, j.total, false);
  job.listeners.push(f); f(job);
  return job.promise.then(r => { zone.onProgress(label, 0, 0, true); return r; },
                          e => { zone.onProgress(label, 0, 0, true); throw e; });
}
const baseName = u => decodeURIComponent(new URL(u, location.href).pathname.split('/').pop());

async function loadFromUrls(sessionUrl, meshUrl, audioUrl) {
  sessionUrl = (sessionUrl || '').trim(); meshUrl = (meshUrl || '').trim(); audioUrl = (audioUrl || '').trim();
  if (!sessionUrl && !meshUrl && !audioUrl) return;
  let st;
  if (BOOT.startPrefetch) BOOT.startPrefetch();  // make sure the page prefetch owns the downloads (no duplicates)
  if (sessionUrl) {
    zone.onStage('loading session');
    const txt = await trackJob(getJob(sessionUrl, 'text'), 'SESSION');
    st = JSON.parse(txt);
  } else {
    st = { files: { meshes: [], ply: null, audio: null } };
  }
  st.files = st.files || {};
  const urlByName = {};
  const _base = new URL(sessionUrl || location.href, location.href).href;
  const resolve = n => new URL(n, _base).href;
  if (meshUrl) { const n = baseName(meshUrl); urlByName[n] = meshUrl; st.files.meshes = [n]; st.files.ply = null; }
  else for (const n of (st.files.meshes || [])) urlByName[n] = resolve(n);
  if (!meshUrl && st.files.ply) urlByName[st.files.ply] = resolve(st.files.ply);
  if (audioUrl) { const n = baseName(audioUrl); urlByName[n] = audioUrl; st.files.audio = n; }
  else if (st.files.audio) urlByName[st.files.audio] = resolve(st.files.audio);
  $('url-mesh').placeholder  = (st.files.meshes && st.files.meshes[0]) ? urlByName[st.files.meshes[0]] : 'GLB / OBJ URL';
  $('url-audio').placeholder = st.files.audio ? urlByName[st.files.audio] : 'MP3 URL';
  // start every download at once (audio first: it is small and gates Play)
  const jobs = {};
  if (st.files.audio) { _audioState = 'loading'; _syncPlay(); }
  for (const [n, u] of Object.entries(urlByName)) {
    const isText = /\.obj$/i.test(n);
    jobs[n] = trackJob(getJob(u, isText ? 'text' : 'arraybuffer'), /\.(mp3|wav|aiff?|m4a|ogg)$/i.test(n) ? 'AUDIO' : 'MESH');
  }
  const getFile = async name => {
    if (!jobs[name]) return null;
    try {
      const data = await jobs[name];
      const f = new File([data], name);
      if (data instanceof ArrayBuffer) f.__ab = data;
      return f;
    } catch (e) { console.error('[PLY Player] ' + e.message); return null; }
  };
  await loadSession(st, getFile);
}

$('url-load-btn').addEventListener('click', () => {
  loadFromUrls($('url-session').value, $('url-mesh').value, $('url-audio').value)
    .catch(e => { console.error(e); zone.onStage(null); alert('Load failed: ' + e.message); });
});

zone.loadFromUrls = loadFromUrls;
zone._debug = { scene, camera, renderer, get presets() { return presets; } };
zone.requestRender();
if (opts.audioContext) ensureAudioCtx();
if (opts.tapAlreadyRequested) _tapWantsPlay = true;
if (opts.sessionUrl) {
  $('url-session').value = opts.sessionUrl;
  $('upload-area').classList.add('hidden');
  loadFromUrls(opts.sessionUrl, opts.meshUrl || null, null).catch(e => { console.error('[PLY Player] session load failed:', e); zone.onStage('load failed'); });
}

return zone;
}
