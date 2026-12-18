/* =========================================================
   HOKKAI GELATO — the flavour hall (3D parlour) on flavours.html
   • All flavour content is read from the HTML block #hk-flavours
     in flavours.html — edit names, photos, prices there.
   • The hall is pinned just below the header: scrolling the page
     walks you past the counters (also ← → keys, swipe, drag,
     the bottom list, Previous / Next).
   • three.js comes from the CDN named in the import map
     in flavours.html (so the page also opens from a folder).
   ========================================================= */
(async function () {
const THREE = await import('three');
const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
const { RoundedBoxGeometry } = await import('three/addons/geometries/RoundedBoxGeometry.js');

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ---------- read flavours from the HTML ---------- */
function readItem(el, kind) {
  const q = (s) => el.querySelector(':scope > ' + s);
  const qa = (s) => [...el.querySelectorAll(':scope > ' + s)];
  const img = q('img');
  const sizes = qa('.hk-f-sizes > li').map((li) => ({ label: li.dataset.label || 'Regular', note: li.dataset.note || '', price: parseFloat(li.textContent.replace(/[^\d.]/g, '')) || 0 }));
  return {
    kind, id: el.dataset.id || Math.random().toString(36).slice(2),
    name: (q(kind === 'type' ? 'h4' : 'h3') || q('h3') || q('h4'))?.textContent.trim() || '',
    category: el.dataset.category || '', tag: el.dataset.tag || '',
    color: el.dataset.color || '#f4eddc', accent: el.dataset.accent || el.dataset.color || '#e6d7b9',
    topping: el.dataset.topping || '', softServe: el.hasAttribute('data-soft-serve'),
    image: img ? img.getAttribute('src') : '', alt: img ? img.getAttribute('alt') || '' : '',
    description: q('.hk-f-desc')?.textContent.trim() || '',
    notes: qa('.hk-f-notes > li').map((li) => li.textContent.trim()),
    sizes, pairs: q('.hk-f-pairs')?.textContent.trim() || '',
    types: kind === 'flavour' ? qa('[data-type]').map((t) => readItem(t, 'type')) : []
  };
}
const FLAVOURS = $$('#hk-flavours > [data-flavour]').map((el) => readItem(el, 'flavour'));
FLAVOURS.forEach((f) => {
  f.types.forEach((t) => { t.parent = f; t.category = f.category; t.tag = t.tag || f.tag; t.softServe = f.softServe; if (!t.sizes.length) t.sizes = f.sizes; });
  if (!f.sizes.length) f.sizes = f.types[0]?.sizes || [{ label: 'Regular', note: '', price: 0 }];
});
const fromPrice = (f) => Math.min(...(f.types.length ? f.types : [f]).map((x) => x.sizes[0]?.price || 0));

/* ---------- maths ---------- */
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rnd = mulberry32(20261216);
const R = (a = 0, b = 1) => a + (b - a) * rnd();
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const PI = Math.PI;
function hash3(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const L = (a, b, t) => a + (b - a) * t, c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v),
    L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1;
}
const fbm = (x, y, z) => vnoise(x, y, z) * 0.6 + vnoise(x * 2.1, y * 2.1, z * 2.1) * 0.28 + vnoise(x * 4.3, y * 4.3, z * 4.3) * 0.12;
const isMobile = matchMedia('(max-width: 900px)').matches || matchMedia('(pointer: coarse)').matches;

/* ---------- DOM ---------- */
const section = $('.hk-hall');
// every word the hall shows is written on .hk-hall in flavours.html (data-sign-…, data-txt-…)
const T = (k, d = '') => (section.dataset[k] ?? d);            // the pinned stage (sits just below the header)
const pin = section.closest('.fhall');     // the tall scroll track around it
const lockPage = (on) => { document.documentElement.classList.toggle('hk-lock', on); window.HokkaiScroll && window.HokkaiScroll.lock(on); };
const canvas = $('.hk-hall__canvas');
const introEl = $('[data-intro]'), panelEl = $('[data-panel]'), hintEl = $('[data-hint]');
const listEl = $('[data-list]'), typesEl = $('[data-types]');
const progress = (p) => { window.HokkaiLoader && window.HokkaiLoader.set(p); };   // moves the site loader's bar
const tick = () => new Promise((r) => requestAnimationFrame(() => r()));
const two = (n) => String(n).padStart(2, '0');

/* ---------- renderer ---------- */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 1.75));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());

const BG = '#efe3d2';
const scene = new THREE.Scene();
scene.background = new THREE.Color(BG);
scene.fog = new THREE.Fog(BG, 16, 46);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.5;
const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 80);

/* ---------- layout ---------- */
const HALL_W = 7, HALF = HALL_W / 2, HALL_H = 3.4;
const N = FLAVOURS.length;
const CABINS = FLAVOURS.map((f, i) => ({ side: i % 2 === 0 ? -1 : 1, z: -4.5 - i * 5.6 }));
const Z_FRONT = 4.5, Z_BACK = Math.min(-20, CABINS[N - 1].z - 6);
const HALL_L = Z_FRONT - Z_BACK, HALL_ZC = (Z_FRONT + Z_BACK) / 2;
const Z_START = 2.6, Z_END = CABINS[N - 1].z - 1.8;

/* ---------- canvas textures ---------- */
function canvasTex(w, h, draw, { srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO;
  return t;
}
const rep = (tex, x, y) => { const t = tex.clone(); t.repeat.set(x, y); t.needsUpdate = true; return t; };
function woodDraw(base, cols) {
  return (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const rr = mulberry32(3);
    for (let i = 0; i < 260; i++) {
      const x0 = rr() * w, amp = 3 + rr() * 10, ph = rr() * 10;
      g.strokeStyle = cols[(rr() * cols.length) | 0];
      g.globalAlpha = 0.16 + rr() * 0.35; g.lineWidth = 0.8 + rr() * 3;
      g.beginPath();
      for (let y = 0; y <= h; y += 8) {
        const x = x0 + Math.sin(y * 0.005 + ph) * amp + Math.sin(y * 0.019 + ph * 2) * 1.5;
        y ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
  };
}
function terrazzoDraw(base, pal, seed, n, maxR) {
  return (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const rr = mulberry32(seed);
    for (let i = 0; i < 30; i++) {
      const x = rr() * w, y = rr() * h, r = 60 + rr() * 200;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, rr() > 0.5 ? 'rgba(255,255,255,.14)' : 'rgba(150,110,90,.06)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }
    for (let i = 0; i < n; i++) {
      const x = rr() * w, y = rr() * h, r = 0.6 + Math.pow(rr(), 3) * maxR;
      g.fillStyle = pal[(rr() * pal.length) | 0]; g.globalAlpha = 0.5 + rr() * 0.5;
      g.beginPath();
      const k = 5 + ((rr() * 4) | 0);
      for (let j = 0; j < k; j++) {
        const a = (j / k) * PI * 2, rad = r * (0.6 + rr() * 0.6);
        j ? g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad) : g.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
      }
      g.closePath(); g.fill();
    }
    g.globalAlpha = 1;
  };
}
const TEX = {};
function buildTextures() {
  TEX.oak = canvasTex(1024, 1024, woodDraw('#c79a6a', ['#b08154', '#d8ae7f', '#a8774a', '#c18f5d']));
  // "gelato terrazzo": cream base with pistachio, strawberry, cocoa and mango chips
  const chips = ['#e9a8ae', '#b6c28c', '#8a5a44', '#f2c56a', '#fffaf3', '#d8c3ae', '#c98f7a'];
  TEX.floor = canvasTex(1024, 1024, terrazzoDraw('#efe3d6', chips, 13, 6500, 8));
  TEX.top = canvasTex(1024, 1024, terrazzoDraw('#f6f0e8', chips, 21, 3800, 6));
  TEX.plaster = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#f2e7d6'; g.fillRect(0, 0, w, h);
    const rr = mulberry32(9);
    for (let i = 0; i < 40; i++) {
      const x = rr() * w, y = rr() * h, r = 40 + rr() * 140;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, rr() > 0.5 ? 'rgba(255,255,255,.08)' : 'rgba(190,160,130,.025)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }
  });
  TEX.flutes = canvasTex(128, 8, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let x = 0; x < w; x++) {
      const u = ((x % 32) + 0.5) / 32 * 2 - 1, nx = u * 0.92, nz = Math.sqrt(1 - nx * nx);
      for (let y = 0; y < h; y++) { const i = (y * w + x) * 4; img.data[i] = (nx * 0.5 + 0.5) * 255; img.data[i + 1] = 128; img.data[i + 2] = nz * 255; img.data[i + 3] = 255; }
    }
    g.putImageData(img, 0, 0);
  }, { srgb: false });
  TEX.slats = canvasTex(512, 512, (g, w, h) => {
    woodDraw('#d2a97c', ['#bf9264', '#e0bb90', '#b5885a'])(g, w, h);
    for (let y = 0; y < h; y += 64) { g.fillStyle = '#efe3d2'; g.fillRect(0, y, w, 14); g.fillStyle = 'rgba(80,50,30,.25)'; g.fillRect(0, y + 14, w, 3); }
  });
  TEX.waffle = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#d4904a'; g.fillRect(0, 0, w, h);
    g.save(); g.translate(w / 2, h / 2); g.rotate(PI / 4); g.translate(-w, -h);
    for (let x = 0; x < w * 2; x += 24) for (let y = 0; y < h * 2; y += 24) {
      const gr = g.createLinearGradient(x, y, x + 20, y + 20);
      gr.addColorStop(0, '#f1bd72'); gr.addColorStop(1, '#c98436');
      g.fillStyle = gr; g.fillRect(x + 3, y + 3, 18, 18);
    }
    g.restore();
  });
  TEX.leaf = canvasTex(128, 192, (g, w, h) => {
    const p = new Path2D();
    p.moveTo(w / 2, h - 4);
    p.bezierCurveTo(4, h - 40, 0, 40, w / 2 - 4, 26);
    p.bezierCurveTo(w / 2 - 2, 12, w / 2 + 2, 6, w / 2, 2);
    p.bezierCurveTo(w / 2 + 6, 26, w, 40, w - 4, h - 60);
    p.bezierCurveTo(w - 10, h - 30, w / 2 + 10, h - 14, w / 2, h - 4);
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#6d9a3c'); gr.addColorStop(1, '#466e26');
    g.fillStyle = gr; g.fill(p);
    g.strokeStyle = 'rgba(210,230,160,.45)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(w / 2, h - 6); g.quadraticCurveTo(w / 2 + 3, h / 2, w / 2, 8); g.stroke();
  });
}

/* ---------- materials ---------- */
const M = {};
function buildMaterials() {
  M.oak = new THREE.MeshStandardMaterial({ map: TEX.oak, roughness: 0.48 });
  M.floor = new THREE.MeshStandardMaterial({ map: rep(TEX.floor, HALL_W / 1.2, HALL_L / 1.2), roughness: 0.22 });
  M.top = (w, d) => new THREE.MeshPhysicalMaterial({ map: rep(TEX.top, w / 0.9, d / 0.9), roughness: 0.25, clearcoat: 0.5, clearcoatRoughness: 0.25 });
  M.topSmall = new THREE.MeshPhysicalMaterial({ map: TEX.top, roughness: 0.25, clearcoat: 0.5 });
  M.slats = new THREE.MeshStandardMaterial({ map: rep(TEX.slats, HALL_W / 1.0, HALL_L / 1.0), roughness: 0.6 });
  M.plaster = new THREE.MeshStandardMaterial({ map: rep(TEX.plaster, HALL_L / 3, 1), roughness: 0.95 });
  M.plasterPlain = new THREE.MeshStandardMaterial({ map: TEX.plaster, roughness: 0.95 });
  M.wainscot = new THREE.MeshStandardMaterial({ color: '#b9c59c', roughness: 0.55, normalMap: rep(TEX.flutes, HALL_L / 0.18, 1), normalScale: new THREE.Vector2(0.8, 0.8) });
  M.steel = new THREE.MeshStandardMaterial({ color: '#e1dfda', metalness: 1, roughness: 0.22 });
  M.brass = new THREE.MeshStandardMaterial({ color: '#c9a067', metalness: 1, roughness: 0.28 });
  M.copper = new THREE.MeshStandardMaterial({ color: '#cf8457', metalness: 1, roughness: 0.25 });
  M.cord = new THREE.MeshStandardMaterial({ color: '#3a2a20', roughness: 0.6 });
  M.glass = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.02, transparent: true, opacity: 0.12, envMapIntensity: 2, side: THREE.DoubleSide, depthWrite: false });
  M.velvet = new THREE.MeshPhysicalMaterial({ color: '#d59ba0', roughness: 0.9, sheen: 1, sheenColor: new THREE.Color('#f6d3d6'), sheenRoughness: 0.5 });
  M.ceramic = new THREE.MeshPhysicalMaterial({ color: '#f6f0e6', roughness: 0.32, clearcoat: 0.6 });
  M.cup = new THREE.MeshPhysicalMaterial({ color: '#fbf7ef', roughness: 0.4, clearcoat: 0.25, side: THREE.DoubleSide });
  M.waffle = new THREE.MeshStandardMaterial({ map: TEX.waffle, roughness: 0.75 });
  M.choc = new THREE.MeshPhysicalMaterial({ color: '#3d1f12', roughness: 0.18, clearcoat: 1 });
  M.leaf = new THREE.MeshStandardMaterial({ map: TEX.leaf, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.55 });
  M.opal = new THREE.MeshStandardMaterial({ color: '#fffaf0', emissive: '#ffe7c4', emissiveIntensity: 1.9, roughness: 0.35 });
  M.glow = new THREE.MeshBasicMaterial({ color: '#fff1da', toneMapped: false });
  M.pick = new THREE.MeshBasicMaterial({ visible: false });
  M.topping = {
    pistachio: new THREE.MeshStandardMaterial({ color: '#8aa03c', roughness: 0.7 }),
    strawberry: new THREE.MeshPhysicalMaterial({ color: '#c42c3c', roughness: 0.35, clearcoat: 0.6 }),
    mango: new THREE.MeshPhysicalMaterial({ color: '#f3a21c', roughness: 0.4, clearcoat: 0.4 }),
    chocolate: new THREE.MeshStandardMaterial({ color: '#2a160e', roughness: 0.45 })
  };
}
const gelCache = new Map();
function gelatoMat(hex) {
  if (!gelCache.has(hex)) gelCache.set(hex, new THREE.MeshPhysicalMaterial({
    color: hex, roughness: 0.55, sheen: 0.5, sheenColor: new THREE.Color('#fff6e8'), sheenRoughness: 0.7, clearcoat: 0.12, clearcoatRoughness: 0.5 }));
  return gelCache.get(hex);
}
// paint colours: each counter is tinted with its flavour
function paint(hex, mixWhite) { const c = new THREE.Color(hex); return c.lerp(new THREE.Color('#fbf6ee'), mixWhite); }

/* ---------- geometry ---------- */
function moundGeo(seed) {
  const geo = new THREE.SphereGeometry(1, 72, 26, 0, PI * 2, 0, PI / 2);
  const p = geo.attributes.position, v = new THREE.Vector3();
  const px = Math.sin(seed) * 0.35, pz = Math.cos(seed * 1.7) * 0.2;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const th = Math.atan2(v.z, v.x);
    const n = fbm(v.x * 2.4 + seed, v.y * 2.4, v.z * 2.4 + seed);
    const ridge = Math.sin(th * 4 + v.y * 8 + seed * 3) * 0.07 * (0.2 + v.y);
    const k = 1 + ridge + n * 0.14;
    const peak = 0.45 * Math.exp(-((v.x - px) ** 2 + (v.z - pz) ** 2) * 5);
    p.setXYZ(i, v.x * k, Math.max(0, v.y * (1 + n * 0.5) + peak * v.y), v.z * k);
  }
  geo.computeVertexNormals();
  return geo;
}
function scoopGeo(seed, detail = 1) {
  const geo = new THREE.SphereGeometry(1, Math.round(128 * detail), Math.round(96 * detail));
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const th = Math.atan2(v.z, v.x);
    const n = fbm(v.x * 2.2 + seed, v.y * 2.2, v.z * 2.2);
    const fine = vnoise(v.x * 9 + seed, v.y * 9, v.z * 9) * 0.012;
    const lower = smooth(-0.05, -0.55, v.y);
    const ruffle = lower * (0.1 + 0.05 * Math.sin(th * 3 + seed)) * (0.55 + 0.45 * Math.sin(th * 15 + n * 4));
    const k = 1 + n * 0.07 + fine + ruffle;
    p.setXYZ(i, v.x * k, v.y * (1 + n * 0.05) - lower * 0.06, v.z * k);
  }
  geo.computeVertexNormals();
  return geo;
}
function swirlGeo() {
  const pts = [], NP = 160, turns = 3.1;
  for (let i = 0; i <= NP; i++) {
    const t = i / NP, a = t * turns * PI * 2, r = 0.46 * Math.pow(1 - t, 0.85);
    pts.push(new THREE.Vector3(Math.cos(a) * r, t * 0.95, Math.sin(a) * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const TS = 420, RS = 24;
  const geo = new THREE.TubeGeometry(curve, TS, 0.22, RS, false);
  const p = geo.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i <= TS; i++) {
    const t = i / TS; curve.getPointAt(t, c);
    const taper = (1 - 0.7 * t * t) * (1 - smooth(0.9, 1, t) * 0.85);
    for (let j = 0; j <= RS; j++) {
      const idx = i * (RS + 1) + j; v.fromBufferAttribute(p, idx);
      v.sub(c).multiplyScalar(taper * (1 + Math.sin((j / RS) * PI * 12) * 0.06)).add(c);
      p.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}
function cupProfile() {
  const pts = [new THREE.Vector2(0.0001, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0.52, 0.015)];
  for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(new THREE.Vector2(0.525 + 0.22 * t, 0.03 + 0.86 * t)); }
  pts.push(new THREE.Vector2(0.765, 0.905), new THREE.Vector2(0.77, 0.93), new THREE.Vector2(0.74, 0.935), new THREE.Vector2(0.72, 0.9));
  return pts;
}
function archShape(w, straight) {
  const s = new THREE.Shape(), r = w / 2;
  s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, straight); s.absarc(0, straight, r, 0, PI, false); s.lineTo(-r, 0);
  return s;
}
const GEO = {};
function buildGeometries() {
  GEO.mounds = [0.7, 2.3, 4.1, 5.6].map(moundGeo);
  GEO.scoopSmall = scoopGeo(3.3, 0.4);
  GEO.leaf = new THREE.PlaneGeometry(1, 1.5).translate(0, 0.75, 0);
  GEO.bit = new THREE.DodecahedronGeometry(1, 0);
  GEO.cube = new RoundedBoxGeometry(1, 1, 1, 2, 0.18);
  GEO.slice = new THREE.SphereGeometry(1, 12, 8, 0, PI);
  GEO.shard = new THREE.BoxGeometry(1, 0.18, 0.7);
  GEO.cup = new THREE.LatheGeometry(cupProfile(), 48);
  GEO.swirl = swirlGeo();
  GEO.cone = new THREE.ConeGeometry(0.32, 1, 48, 1, true).rotateX(PI).translate(0, 0.5, 0);
  GEO.coneRim = new THREE.TorusGeometry(0.32, 0.025, 8, 48).rotateX(PI / 2).translate(0, 1, 0);
  GEO.bowl = new THREE.LatheGeometry([new THREE.Vector2(0.0001, 0), new THREE.Vector2(0.35, 0), new THREE.Vector2(0.55, 0.12),
    new THREE.Vector2(0.68, 0.36), new THREE.Vector2(0.72, 0.5), new THREE.Vector2(0.69, 0.5), new THREE.Vector2(0.64, 0.38)], 48);
  GEO.arch = new THREE.ExtrudeGeometry(archShape(2.5, 1.9), { depth: 0.04, bevelEnabled: false, curveSegments: 48 });
  GEO.archFrame = new THREE.ExtrudeGeometry(archShape(2.62, 1.9), { depth: 0.03, bevelEnabled: false, curveSegments: 48 });
}

/* ---------- helpers ---------- */
class Scatter {
  constructor(geo, mat) { this.geo = geo; this.mat = mat; this.list = []; }
  add(pos, rot, scale) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ'));
    const s = typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : scale;
    m.compose(pos, q, s); this.list.push(m);
  }
  build(parent, shadow = true) {
    if (!this.list.length) return;
    const im = new THREE.InstancedMesh(this.geo, this.mat, this.list.length);
    this.list.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = shadow; im.receiveShadow = true; parent.add(im);
  }
}
function mesh(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
function toppingScatter() {
  const s = {
    pistachio: new Scatter(GEO.bit, M.topping.pistachio), strawberry: new Scatter(GEO.slice, M.topping.strawberry),
    mango: new Scatter(GEO.cube, M.topping.mango), chocolate: new Scatter(GEO.shard, M.topping.chocolate)
  };
  s.build = (parent, shadow = false) => ['pistachio', 'strawberry', 'mango', 'chocolate'].forEach((k) => s[k].build(parent, shadow));
  return s;
}
function addTopping(s, type, pos, k = 1) {
  if (!s[type]) return;
  const rot = [R(0, PI * 2), R(-1, 1), R(-1, 1)];
  if (type === 'pistachio') s.pistachio.add(pos, rot, new THREE.Vector3(R(0.006, 0.011) * k, R(0.004, 0.007) * k, R(0.006, 0.01) * k));
  if (type === 'strawberry') s.strawberry.add(pos, rot, new THREE.Vector3(R(0.01, 0.014) * k, R(0.008, 0.011) * k, R(0.006, 0.008) * k));
  if (type === 'mango') s.mango.add(pos, rot, R(0.012, 0.018) * k);
  if (type === 'chocolate') s.chocolate.add(pos, rot, new THREE.Vector3(R(0.02, 0.035) * k, R(0.012, 0.02) * k, R(0.02, 0.03) * k));
}
function addPothos(leaves, x, y, z, hang = 0.8, vines = 3) {
  for (let k = 0; k < 14; k++) {
    const a = R(0, PI * 2);
    leaves.add(new THREE.Vector3(x + Math.cos(a) * 0.04, y, z + Math.sin(a) * 0.04), [a, R(-1.2, -0.3), R(-0.3, 0.3)], R(0.05, 0.075));
  }
  for (let v = 0; v < vines; v++) {
    let px = x + R(-0.08, 0.08), pz = z + R(0.02, 0.1), py = y;
    const len = hang * R(0.55, 1), drift = R(-0.03, 0.03);
    for (let s = 0; py > y - len; s++) {
      py -= R(0.035, 0.055); px += drift + Math.sin(s * 0.7 + v) * 0.01; pz += 0.004;
      leaves.add(new THREE.Vector3(px, py, pz), [(s % 2 ? 1 : -1) * R(0.4, 1.1), R(2.2, 2.9), R(-0.4, 0.4)], R(0.04, 0.062));
    }
  }
}

/* ---------- text textures ---------- */
const SERIF = '"Instrument Serif", "Times New Roman", serif';
const SANS = 'Manrope, system-ui, sans-serif';
const ls = (g, v) => { if ('letterSpacing' in g) g.letterSpacing = v; };
function splitName(name) {
  const parts = name.split(' ');
  return parts.length > 1 ? [parts.slice(0, -1).join(' '), parts[parts.length - 1]] : ['', name];
}
function plaqueTexture(f, i) {
  return canvasTex(1024, 400, (g, w, h) => {
    g.fillStyle = '#fbf6ee'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(196,135,74,.6)'; g.lineWidth = 3; g.strokeRect(22, 22, w - 44, h - 44);
    g.textAlign = 'center';
    g.fillStyle = '#b5773c'; g.font = `800 30px ${SANS}`; ls(g, '8px');
    g.fillText(`N° ${two(i + 1)}  ·  ${f.category.toUpperCase()}  ·  ${f.tag.toUpperCase()}`, w / 2, 96); ls(g, '0px');
    const [a, b] = splitName(f.name);
    let size = 132;
    const meas = () => { g.font = `400 ${size}px ${SERIF}`; const wa = g.measureText(a ? a + ' ' : '').width; g.font = `italic 400 ${size}px ${SERIF}`; return [wa, g.measureText(b).width]; };
    while (meas()[0] + meas()[1] > w - 130 && size > 40) size -= 4;
    const [wa, wb] = meas(), x0 = w / 2 - (wa + wb) / 2;
    // the flavour name, drawn a little heavier so it reads clearly while you walk past
    const bold = (txt, x, y, col) => { g.fillStyle = col; g.strokeStyle = col; g.lineWidth = Math.max(2, size * 0.034); g.lineJoin = 'round'; g.strokeText(txt, x, y); g.fillText(txt, x, y); };
    g.textAlign = 'left';
    g.font = `400 ${size}px ${SERIF}`; if (a) bold(a + ' ', x0, 240, '#2f1f17');
    g.font = `italic 400 ${size}px ${SERIF}`; bold(b, x0 + wa, 240, '#b5773c');
    g.textAlign = 'center'; g.fillStyle = '#4e3528'; g.font = `800 36px ${SANS}`; ls(g, '3px');
    const price = f.types.length ? `${f.types.length} ${T('txtTypes').toUpperCase()}  ·  ${T('txtFrom').toUpperCase()} ₹${fromPrice(f)}` : `₹${f.sizes[0].price}  ·  ${(f.sizes[0].note || '').toUpperCase()}`;
    g.fillText(price, w / 2, 326); ls(g, '0px');
  });
}
function signTexture() {
  return canvasTex(2048, 1024, (g, w, h) => {
    g.textAlign = 'center'; g.fillStyle = '#3e2a20';
    g.font = `400 300px ${SERIF}`; ls(g, '40px'); g.fillText(T('sign1'), w / 2 + 20, 430);
    ls(g, '10px'); g.fillStyle = '#c4874a';
    g.font = `400 140px "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif`; g.fillText(T('sign2'), w / 2, 640);
    ls(g, '26px'); g.fillStyle = '#6a4b3c'; g.font = `700 64px ${SANS}`; g.fillText(T('sign3'), w / 2 + 13, 820); ls(g, '0px');
  });
}

/* ---------- studio shots (stand-in photo when an image file is missing) ---------- */
async function makeStudioShots(items) {
  const size = 900;
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(size, size, false);
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  const s = new THREE.Scene();
  const bg = document.createElement('canvas'); bg.width = bg.height = 512;
  const bgg = bg.getContext('2d');
  const grd = bgg.createRadialGradient(300, 170, 10, 256, 256, 420);
  grd.addColorStop(0, '#fffaf2'); grd.addColorStop(0.6, '#f1e3d2'); grd.addColorStop(1, '#e2cdb8');
  bgg.fillStyle = grd; bgg.fillRect(0, 0, 512, 512);
  const bgt = new THREE.CanvasTexture(bg); bgt.colorSpace = THREE.SRGBColorSpace;
  s.background = bgt;
  const pm = new THREE.PMREMGenerator(r);
  s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  s.environmentIntensity = 0.6;
  const key = new THREE.DirectionalLight('#fff0dc', 2.6);
  key.position.set(-3, 5, 3); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 15 });
  s.add(key);
  s.add(new THREE.HemisphereLight('#fff6ea', '#d9c1a8', 1.0));
  const rim = new THREE.DirectionalLight('#ffe0c0', 1.4); rim.position.set(3, 3, -3); s.add(rim);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(12, 0.4, 6), new THREE.MeshPhysicalMaterial({ map: rep(TEX.top, 6, 3), roughness: 0.25, clearcoat: 0.5 }));
  counter.position.set(0, -0.2, -1.2); counter.receiveShadow = true; s.add(counter);
  const stand = new THREE.Group(); s.add(stand);
  mesh(new THREE.CylinderGeometry(0.5, 0.55, 0.05, 48), M.brass, 0.15, 0.025, 0, stand);
  mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.6, 12), M.brass, 0.45, 0.8, 0, stand);
  mesh(new THREE.TorusGeometry(0.3, 0.02, 8, 48).rotateX(PI / 2), M.brass, 0, 1.55, 0, stand);
  mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.16, 8).rotateZ(PI / 2), M.brass, 0.37, 1.55, 0, stand);
  const cone = mesh(GEO.cone, M.waffle, 0, 0.32, 0, stand); cone.scale.set(1.08, 1.45, 1.08);
  mesh(GEO.coneRim, M.waffle, 0, 0.32, 0, stand).scale.set(1.08, 1.45, 1.08);
  const TOPY = 0.32 + 1.45;
  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
  cam.position.set(0.2, 2.25, 6.6); cam.lookAt(0, 1.45, 0);
  const urls = [];
  for (const it of items) {
    const grp = new THREE.Group(); s.add(grp);
    rnd = mulberry32(it.id.length * 97 + 13);
    if (it.softServe) {
      const sw = mesh(GEO.swirl, gelatoMat(it.color), 0, TOPY - 0.05, 0, grp); sw.scale.setScalar(1.05);
    } else {
      mesh(scoopGeo(it.id.length * 1.37), gelatoMat(it.color), 0, TOPY + 0.32, 0, grp).scale.setScalar(0.5);
      if (it.topping) {
        const ts = toppingScatter();
        for (let k = 0; k < 26; k++) {
          const dir = new THREE.Vector3(R(-1, 1), R(0.25, 1), R(0, 1)).normalize();
          addTopping(ts, it.topping, dir.multiplyScalar(0.52).add(new THREE.Vector3(0, TOPY + 0.32, 0)), 5.2);
        }
        ts.build(grp, true);
      }
    }
    r.render(s, cam);
    urls.push(cv.toDataURL('image/jpeg', 0.92));
    s.remove(grp);
    await tick();
  }
  pm.dispose(); r.dispose(); r.forceContextLoss();
  rnd = mulberry32(20261216);
  return urls;
}
function loadImg(src) {
  return new Promise((res) => {
    if (!src) return res(null);
    const im = new Image();
    im.onload = () => res(im); im.onerror = () => res(null); im.src = src;
  });
}
function loadScript(src) {
  return new Promise((res) => { const sc = document.createElement('script'); sc.src = src; sc.onload = res; sc.onerror = res; document.head.appendChild(sc); });
}
function webglSafe(img) {
  try { const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 1, 1); g.getImageData(0, 0, 1, 1); return true; }
  catch { return false; }
}
function photoTexture(img) {
  const t = new THREE.Texture(img);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO;
  const a = img.naturalWidth / img.naturalHeight;
  if (a > 1) { t.repeat.set(1 / a, 1); t.offset.set((1 - 1 / a) / 2, 0); }
  else if (a < 1) { t.repeat.set(1, a); t.offset.set(0, (1 - a) / 2); }
  t.needsUpdate = true;
  return t;
}

/* ---------- room ---------- */
const world = new THREE.Group();
scene.add(world);
const WAIN = 1.1;
function buildRoom() {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALL_W, HALL_L), M.floor);
  floor.rotation.x = -PI / 2; floor.position.set(0, 0, HALL_ZC); floor.receiveShadow = true; world.add(floor);
  [-1.05, 1.05].forEach((x) => {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.03, HALL_L - 1), M.brass);
    s.rotation.x = -PI / 2; s.position.set(x, 0.002, HALL_ZC); s.receiveShadow = true; world.add(s);
  });
  [-1, 1].forEach((side) => {
    const x = side * HALF, ry = side < 0 ? PI / 2 : -PI / 2;
    const w = new THREE.Mesh(new THREE.PlaneGeometry(HALL_L, WAIN), M.wainscot);
    w.position.set(x, WAIN / 2, HALL_ZC); w.rotation.y = ry; w.receiveShadow = true; world.add(w);
    const up = new THREE.Mesh(new THREE.PlaneGeometry(HALL_L, HALL_H - WAIN), M.plaster);
    up.position.set(x, WAIN + (HALL_H - WAIN) / 2, HALL_ZC); up.rotation.y = ry; up.receiveShadow = true; world.add(up);
    mesh(new THREE.BoxGeometry(0.05, 0.04, HALL_L), M.oak, x - side * 0.025, WAIN + 0.02, HALL_ZC, world).castShadow = false;
    mesh(new THREE.BoxGeometry(0.02, 0.07, HALL_L), M.brass, x - side * 0.01, 0.035, HALL_ZC, world).castShadow = false;
    mesh(new THREE.BoxGeometry(0.1, 0.07, HALL_L), M.oak, x - side * 0.05, HALL_H - 0.035, HALL_ZC, world).castShadow = false;
  });
  [[Z_BACK, 0], [Z_FRONT, PI]].forEach(([z, ry]) => {
    const dz = ry ? -0.001 : 0.001;
    const wm = M.wainscot.clone(); wm.normalMap = rep(TEX.flutes, HALL_W / 0.18, 1);
    const w = new THREE.Mesh(new THREE.PlaneGeometry(HALL_W, WAIN), wm); w.position.set(0, WAIN / 2, z + dz); w.rotation.y = ry; world.add(w);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(HALL_W, HALL_H - WAIN), M.plasterPlain); p.position.set(0, WAIN + (HALL_H - WAIN) / 2, z + dz); p.rotation.y = ry; world.add(p);
  });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(HALL_W, HALL_L), M.slats);
  ceil.rotation.x = PI / 2; ceil.position.set(0, HALL_H, HALL_ZC); world.add(ceil);
  for (let z = 1; z > Z_BACK + 2; z -= 7.5) {
    const l = new THREE.PointLight('#ffe2bd', 5, 10, 2); l.position.set(0, 3.1, z); world.add(l);
    pendant(world, 0, 2.6, z, 0.16);
  }
  buildEndWall();
}
function pendant(parent, x, y, z, r = 0.12) {
  mesh(new THREE.CylinderGeometry(0.004, 0.004, HALL_H - y, 6), M.cord, x, y + (HALL_H - y) / 2, z, parent).castShadow = false;
  mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.06, 24), M.brass, x, y + r * 0.95, z, parent).castShadow = false;
  const globe = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), M.opal); globe.position.set(x, y, z); parent.add(globe);
}
function cupStack(parent, x, y, z, n) {
  const geo = new THREE.CylinderGeometry(0.048, 0.037, 0.1, 28, 1, true);
  for (let i = 0; i < n; i++) mesh(geo, M.cup, x, y + 0.05 + i * 0.022, z, parent);
  mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.004, 28), M.cup, x, y + 0.002, z, parent);
}
function bowlStack(parent, x, y, z, n) {
  for (let i = 0; i < n; i++) mesh(GEO.bowl, M.ceramic, x, y + i * 0.03, z, parent).scale.setScalar(0.14);
}
function jar(parent, x, y, z, fill) {
  mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.1, 24), new THREE.MeshStandardMaterial({ color: fill, roughness: 0.8 }), x, y + 0.052, z, parent);
  mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.15, 24), M.glass, x, y + 0.075, z, parent).castShadow = false;
  mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.022, 24), M.oak, x, y + 0.16, z, parent);
}
function shelfRow(parent, x0, x1, y, z, seed) {
  rnd = mulberry32(seed);
  const fills = ['#c49565', '#a8b56e', '#7a4a33', '#e8b7a8', '#f0cf86', '#e9dcc5'];
  let x = x0 + 0.07;
  while (x < x1 - 0.07) {
    const t = R();
    if (t < 0.35) { cupStack(parent, x + 0.02, y, z, 6 + ((R() * 4) | 0)); x += 0.13; }
    else if (t < 0.55) { bowlStack(parent, x + 0.05, y, z, 3); x += 0.2; }
    else if (t < 0.85) { jar(parent, x + 0.02, y, z, fills[(R() * fills.length) | 0]); x += 0.13; }
    else {
      mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.06, 20), M.brass, x + 0.03, y + 0.03, z, parent);
      for (let k = 0; k < 4; k++) { const c = mesh(new THREE.ConeGeometry(0.024, 0.12, 16), M.waffle, x + 0.03 + Math.cos(k * 1.6) * 0.022, y + 0.1, z + Math.sin(k * 1.6) * 0.022, parent); c.rotation.x = PI; }
      x += 0.15;
    }
  }
}
function buildEndWall() {
  const g = new THREE.Group(); g.position.set(0, 0, Z_BACK); world.add(g);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.5), new THREE.MeshStandardMaterial({ map: signTexture(), transparent: true, roughness: 0.7 }));
  sign.position.set(0, 2.4, 0.02); g.add(sign);
  const bw = 3.8;
  mesh(new THREE.BoxGeometry(bw, 0.92, 0.62), [M.ceramic, M.ceramic, M.ceramic, M.ceramic, fluteMat(bw, '#efe3cf'), M.ceramic], 0, 0.56, 0.33, g);
  mesh(new THREE.BoxGeometry(bw - 0.1, 0.1, 0.56), M.oak, 0, 0.05, 0.34, g);
  mesh(new RoundedBoxGeometry(bw + 0.08, 0.06, 0.72, 2, 0.015), M.top(bw, 0.72), 0, 1.05, 0.36, g);
  [-1, 1].forEach((sx) => [1.55, 2.1].forEach((y, k) => {
    mesh(new THREE.BoxGeometry(1.0, 0.04, 0.26), M.oak, sx * 2.55, y, 0.13, g);
    shelfRow(g, sx * 2.55 - 0.48, sx * 2.55 + 0.48, y + 0.02, 0.13, 50 + k + sx);
  }));
  cupStack(g, -1.3, 1.08, 0.35, 8); cupStack(g, -1.05, 1.08, 0.35, 6);
  pendant(g, -0.8, 2.0, 0.75); pendant(g, 0.8, 2.0, 0.75);
}
const fluteCache = new Map();
function fluteMat(w, hex) {
  const k = w + hex;
  if (!fluteCache.has(k)) fluteCache.set(k, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.55, normalMap: rep(TEX.flutes, w / 0.18, 1), normalScale: new THREE.Vector2(0.85, 0.85) }));
  return fluteCache.get(k);
}

/* ---------- a flavour counter ---------- */
const pickables = [], typePicks = [], cabinFx = [];
function buildCabin(i, f) {
  const c = CABINS[i];
  const g = new THREE.Group();
  g.position.set(c.side * HALF, 0, c.z);
  g.rotation.y = c.side < 0 ? PI / 2 : -PI / 2;
  world.add(g);
  rnd = mulberry32(100 + i * 31);
  const leaves = new Scatter(GEO.leaf, M.leaf);
  const tops = toppingScatter();
  const dark = new THREE.Color(f.color).getHSL({}).l < 0.35;
  const tint = paint(f.color, dark ? 0.35 : 0.45);
  const tintDeep = paint(f.color, dark ? 0.1 : 0.15);

  /* painted arch niche tinted with the flavour */
  const archFrame = new THREE.Mesh(GEO.archFrame, M.oak); archFrame.position.set(0, 0, 0.005); g.add(archFrame);
  const archMat = new THREE.MeshStandardMaterial({ map: TEX.plaster, color: tint, roughness: 0.92 });
  const arch = new THREE.Mesh(GEO.arch, archMat); arch.position.set(0, 0, 0.02); arch.receiveShadow = true; g.add(arch);

  /* oak shelving either side */
  [[-2.18, -1.38], [1.38, 2.18]].forEach(([a, b], k) => {
    const cx = (a + b) / 2, w = b - a;
    mesh(new THREE.BoxGeometry(w + 0.04, 2.0, 0.03), M.oak, cx, 2.1, 0.015, g);
    [1.55, 2.12, 2.69].forEach((y, r) => {
      mesh(new THREE.BoxGeometry(w, 0.035, 0.26), M.oak, cx, y, 0.15, g);
      shelfRow(g, a, b, y + 0.018, 0.15, 200 + i * 17 + k * 5 + r);
    });
  });
  rnd = mulberry32(100 + i * 31);
  const potX = c.side < 0 ? -1.8 : 1.8;
  addPothos(leaves, potX, 3.08, 0.18, 1.0, 4);
  mesh(new THREE.CylinderGeometry(0.08, 0.065, 0.13, 24), M.ceramic, potX, 3.0, 0.15, g);
  mesh(new THREE.BoxGeometry(0.8, 0.035, 0.26), M.oak, potX, 2.93, 0.15, g);

  /* framed photo on the back wall: the flavour's real photo (Classic shows its first type) */
  const frames = [];
  const items = f.types.length ? [f.types[0]] : [f];
  const grid = false;
  items.forEach((it, k) => {
    const size = grid ? 0.6 : 1.12;
    const cols = 2;
    const fx = grid ? ((k % cols) - 0.5) * 0.7 : 0;
    const fy = grid ? 2.5 - Math.floor(k / cols) * 0.7 : 2.2;
    const frame = new THREE.Group(); frame.position.set(fx, fy, 0.07); g.add(frame);
    mesh(new RoundedBoxGeometry(size + 0.08, size + 0.08, 0.045, 2, 0.008), M.oak, 0, 0, 0, frame);
    const pm = new THREE.MeshStandardMaterial({ map: it.tex, roughness: 0.42, emissive: '#ffffff', emissiveMap: it.tex, emissiveIntensity: 0.18 });
    const photo = new THREE.Mesh(new THREE.PlaneGeometry(size, size), pm); photo.position.z = 0.024; frame.add(photo);
    if (grid) {
      const tp = new THREE.Mesh(new THREE.BoxGeometry(size + 0.1, size + 0.1, 0.3), M.pick);
      tp.position.set(fx, fy, 0.15); tp.userData = { fi: i, ti: k }; g.add(tp); typePicks.push(tp);
    }
    frames.push({ frame, pm, z0: 0.07 });
  });

  /* fluted counter in the flavour colour, terrazzo top */
  const CW = 3.9, CZ0 = 0.74, CZ1 = 1.54, CD = CZ1 - CZ0, CZm = (CZ0 + CZ1) / 2;
  const body = new THREE.MeshStandardMaterial({ color: tintDeep, roughness: 0.6 });
  mesh(new THREE.BoxGeometry(CW - 0.1, 0.1, CD - 0.08), M.oak, 0, 0.05, CZm - 0.04, g);
  mesh(new THREE.BoxGeometry(CW, 0.9, CD), [body, body, body, body, fluteMat(CW, '#' + tintDeep.getHexString()), body], 0, 0.55, CZm, g);
  mesh(new THREE.BoxGeometry(CW + 0.02, 0.025, 0.02), M.brass, 0, 0.115, CZ1 + 0.005, g);
  mesh(new RoundedBoxGeometry(CW + 0.1, 0.07, CD + 0.12, 3, 0.02), M.top(CW, CD), 0, 1.035, CZm + 0.03, g);
  const TOP = 1.07;

  /* glass display box with gelato */
  const DW = 2.7, DZ0 = 0.86, DZ1 = 1.52, DH = 0.36, baseY = TOP + 0.05;
  mesh(new THREE.BoxGeometry(DW, 0.05, DZ1 - DZ0), M.steel, 0, TOP + 0.025, (DZ0 + DZ1) / 2, g);
  const gF = new THREE.Mesh(new THREE.PlaneGeometry(DW, DH), M.glass); gF.position.set(0, baseY + DH / 2, DZ1); g.add(gF);
  const gT = new THREE.Mesh(new THREE.PlaneGeometry(DW, DZ1 - DZ0 - 0.12), M.glass); gT.rotation.x = -PI / 2; gT.position.set(0, baseY + DH, (DZ0 + DZ1) / 2 + 0.06); g.add(gT);
  [-1, 1].forEach((sx) => {
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(DZ1 - DZ0, DH), M.glass); sg.rotation.y = PI / 2; sg.position.set(sx * DW / 2, baseY + DH / 2, (DZ0 + DZ1) / 2); g.add(sg);
    mesh(new THREE.BoxGeometry(0.014, DH, 0.014), M.brass, sx * DW / 2, baseY + DH / 2, DZ1, g);
    mesh(new THREE.BoxGeometry(0.014, DH, 0.014), M.brass, sx * DW / 2, baseY + DH / 2, DZ0 + 0.12, g);
  });
  mesh(new THREE.BoxGeometry(DW, 0.012, 0.012), M.brass, 0, baseY + DH, DZ1, g);
  if (f.softServe) {
    items.forEach((it, k) => {
      const x = -0.96 + (k % 4) * 0.64, z = k < 4 ? 1.18 : 1.36;
      mesh(GEO.cup, M.cup, x, baseY, z, g).scale.setScalar(0.11);
      const sw = mesh(GEO.swirl, gelatoMat(it.color), x, baseY + 0.095, z, g); sw.scale.setScalar(0.13); sw.rotation.y = R(0, PI * 2);
    });
  } else {
    const base = new THREE.Color(f.color), acc = new THREE.Color(f.accent);
    const panGeo = new THREE.BoxGeometry(0.6, 0.1, 0.27);
    for (let row = 0; row < 2; row++) for (let k = 0; k < 4; k++) {
      const x = -0.96 + k * 0.64, z = row ? 1.33 : 1.04;
      mesh(panGeo, M.steel, x, baseY - 0.01, z, g);
      const col = base.clone().lerp(acc, R(0, 0.35)).offsetHSL(0, 0, R(-0.03, 0.03));
      const m = mesh(GEO.mounds[(k + row * 2) % 4], gelatoMat('#' + col.getHexString()), x, baseY + 0.035, z, g);
      m.scale.set(0.29, R(0.075, 0.1), 0.122); m.rotation.y = R(-0.15, 0.15) + (R() > 0.5 ? PI : 0);
      if (f.topping) for (let t = 0; t < 14; t++) {
        const a = R(0, PI * 2), d = Math.sqrt(R(0, 0.8));
        addTopping(tops, f.topping, new THREE.Vector3(x + Math.cos(a) * d * 0.26, baseY + 0.035 + Math.sqrt(1 - d * d) * m.scale.y, z + Math.sin(a) * d * 0.1));
      }
    }
  }

  /* counter props: cone on a brass stand, copper sauce bowl, topping tray, scoop */
  const coneX = -1.65, coneZ = 1.15;
  mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.012, 32), M.brass, coneX, TOP + 0.006, coneZ, g);
  mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.2, 8), M.brass, coneX + 0.07, TOP + 0.1, coneZ, g);
  mesh(new THREE.TorusGeometry(0.05, 0.004, 6, 24).rotateX(PI / 2), M.brass, coneX, TOP + 0.2, coneZ, g);
  mesh(GEO.cone, M.waffle, coneX, TOP + 0.04, coneZ, g).scale.set(0.17, 0.2, 0.17);
  mesh(GEO.coneRim, M.waffle, coneX, TOP + 0.04, coneZ, g).scale.set(0.17, 0.2, 0.17);
  if (f.softServe) mesh(GEO.swirl, gelatoMat(items[0].color), coneX, TOP + 0.235, coneZ, g).scale.setScalar(0.12);
  else {
    mesh(GEO.scoopSmall, gelatoMat(f.color), coneX, TOP + 0.29, coneZ, g).scale.setScalar(0.065);
    if (f.topping) for (let t = 0; t < 12; t++) {
      const dir = new THREE.Vector3(R(-1, 1), R(0.2, 1), R(-1, 1)).normalize();
      addTopping(tops, f.topping, dir.multiplyScalar(0.067).add(new THREE.Vector3(coneX, TOP + 0.29, coneZ)), 0.9);
    }
  }
  mesh(GEO.bowl, M.copper, 1.62, TOP, 1.2, g).scale.setScalar(0.16);
  mesh(new THREE.CircleGeometry(0.1, 32).rotateX(-PI / 2), M.choc, 1.62, TOP + 0.068, 1.2, g).castShadow = false;
  const tray = mesh(new THREE.BoxGeometry(0.26, 0.03, 0.18), M.steel, 1.62, TOP + 0.015, 1.43, g); tray.rotation.y = 0.2;
  const trayType = f.topping || 'pistachio';
  for (let t = 0; t < 40; t++) addTopping(tops, trayType, new THREE.Vector3(1.62 + R(-0.11, 0.11), TOP + 0.034, 1.43 + R(-0.07, 0.07)), 0.85);
  const sc = new THREE.Group(); sc.position.set(1.15, TOP + 0.02, 1.48); sc.rotation.y = 0.5; g.add(sc);
  mesh(new THREE.SphereGeometry(0.035, 20, 10, 0, PI * 2, 0, PI / 2).rotateX(PI / 2.4), M.steel, 0, 0.02, 0, sc);
  mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.2, 12).rotateZ(PI / 2), M.steel, 0.13, 0.012, 0, sc);

  /* name plaque */
  const plaque = new THREE.Group(); plaque.position.set(0, 0.6, CZ1 + 0.012); g.add(plaque);
  mesh(new RoundedBoxGeometry(1.46, 0.6, 0.02, 2, 0.008), M.brass, 0, 0, 0, plaque);
  const pTex = plaqueTexture(f, i);
  const plaqueMat = new THREE.MeshStandardMaterial({ map: pTex, roughness: 0.55, emissive: '#ffffff', emissiveMap: pTex, emissiveIntensity: 0.22 });
  mesh(new THREE.PlaneGeometry(1.4, 0.547), plaqueMat, 0, 0, 0.011, plaque).castShadow = false;

  /* opal pendants */
  pendant(g, -0.95, 2.2, 1.25); pendant(g, 0.95, 2.2, 1.25);
  const light = new THREE.PointLight('#ffdcb0', 6, 6.5, 2); light.position.set(0, 2.0, 1.4); g.add(light);

  leaves.build(g); tops.build(g);
  const pick = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.9, 1.6), M.pick);
  pick.position.set(0, 1.45, 0.85); pick.userData = { fi: i }; g.add(pick); pickables.push(pick);
  cabinFx[i] = { frames, plaqueMat, plaque, light, h: 0, target: 0, hiType: -1 };
}

function buildLounge(side, z, k) {
  const g = new THREE.Group();
  g.position.set(side * HALF, 0, z); g.rotation.y = side < 0 ? PI / 2 : -PI / 2; world.add(g);
  const W = 3.3;
  mesh(new THREE.BoxGeometry(W, 0.38, 0.52), M.oak, 0, 0.19, 0.3, g);
  mesh(new RoundedBoxGeometry(W - 0.04, 0.11, 0.54, 4, 0.045), M.velvet, 0, 0.44, 0.31, g);
  for (let j = 0; j < 3; j++) mesh(new RoundedBoxGeometry(W / 3 - 0.04, 0.55, 0.11, 4, 0.05), M.velvet, -W / 3 + j * W / 3, 0.8, 0.11, g);
  mesh(new THREE.BoxGeometry(W + 0.1, 0.04, 0.16), M.oak, 0, 1.1, 0.08, g);
  const cols = FLAVOURS.map((f) => f.color);
  [-0.85, 0.85].forEach((x, j) => {
    mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.035, 48), M.topSmall, x, 0.75, 0.95, g);
    mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 16), M.brass, x, 0.37, 0.95, g);
    mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.02, 32), M.brass, x, 0.01, 0.95, g);
    mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 32), M.velvet, x, 0.5, 1.5, g);
    mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.46, 12), M.brass, x, 0.23, 1.5, g);
    mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.02, 32), M.brass, x, 0.01, 1.5, g);
    mesh(GEO.cup, M.cup, x + 0.1, 0.77, 0.9, g).scale.setScalar(0.07);
    mesh(GEO.scoopSmall, gelatoMat(cols[(k + j) % cols.length]), x + 0.1, 0.84, 0.9, g).scale.setScalar(0.045);
  });
  const sconce = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 12, 0, PI * 2, 0, PI / 2), M.opal);
  sconce.position.set(0, 2.0, 0.12); sconce.rotation.x = PI; g.add(sconce);
  mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 20).rotateX(PI / 2), M.brass, 0, 2.0, 0.02, g);
}

/* ---------- lights ---------- */
const sun = new THREE.DirectionalLight('#fff1de', 1.0);
function buildLights() {
  scene.add(new THREE.HemisphereLight('#fff6ea', '#d8c2a6', 0.95));
  sun.castShadow = true;
  sun.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 20 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
}

/* ---------- camera walk (slow & smooth) ---------- */
const state = { z: Z_START, tz: Z_START, mx: 0, my: 0, smx: 0, smy: 0, active: -1, intro: true, type: 0 };
const tgt = new THREE.Vector3(), F = new THREE.Vector3(), C = new THREE.Vector3();
let shadowZ = Infinity, needsRender = true;
const nearest = (z) => { let b = 0, d = Infinity; CABINS.forEach((c, i) => { const k = Math.abs(z - c.z); if (k < d) { d = k; b = i; } }); return b; };
/* the page scroll walks the hall: stop 0 = the entrance, stop i + 1 = counter i.
   Each stop holds for a moment, then the camera glides to the next one. */
const STOPS = [Z_START, ...CABINS.map((c) => c.z)], SEG = STOPS.length - 1;
pin.style.setProperty('--steps', SEG);
const stickTop = () => parseFloat(getComputedStyle(section).top) || 0;
function track() {
  const top = pin.getBoundingClientRect().top + window.scrollY - stickTop();
  return [top, Math.max(1, pin.offsetHeight - section.offsetHeight)];
}
function zAt(p) {
  const u = clamp(p, 0, 1) * SEG, k = Math.min(SEG - 1, Math.floor(u));
  return STOPS[k] + (STOPS[k + 1] - STOPS[k]) * smooth(0.2, 0.8, u - k);
}
const pinned = () => { const r = pin.getBoundingClientRect(); return r.top <= stickTop() + 2 && r.bottom >= section.offsetHeight + stickTop() - 2; };
function fromScroll() {
  const [top, len] = track();
  state.tz = zAt((window.scrollY - top) / len);
  document.body.classList.toggle('in-hall', pinned());
}
const scrollForStop = (s) => { const [top, len] = track(); return top + len * (s / SEG); };
function scrollToStop(s, instant) {
  const y = scrollForStop(clamp(s, 0, SEG));
  if (window.HokkaiScroll) window.HokkaiScroll.to(y, instant); else window.scrollTo({ top: y, behavior: instant ? 'auto' : 'smooth' });
}
function goTo(i, instant) { scrollToStop(clamp(i, 0, N - 1) + 1, instant); }
function updateCamera(dt) {
  state.z += (state.tz - state.z) * (1 - Math.exp(-dt * 1.35));
  state.smx += (state.mx - state.smx) * (1 - Math.exp(-dt * 1.8));
  state.smy += (state.my - state.smy) * (1 - Math.exp(-dt * 1.8));
  let best = 0, bw = 0;
  CABINS.forEach((c, i) => { const w = 1 - smooth(0, 3.6, Math.abs(state.z - c.z)); if (w > bw) { bw = w; best = i; } });
  const e = bw * bw * (3 - 2 * bw), side = CABINS[best].side;
  const portrait = camera.aspect < 0.9;
  const off = portrait ? 1.55 : 1.3;
  camera.position.set(-side * off * e, 1.6, state.z);
  F.set(camera.position.x * 0.4, 1.45, state.z - 8);
  C.set(side * 2.4, 1.55, CABINS[best].z - 0.1);
  tgt.lerpVectors(F, C, e);
  tgt.x += state.smx * 0.32; tgt.y -= state.smy * 0.16;
  camera.lookAt(tgt);
  if (Math.abs(state.z - shadowZ) > 0.3) {
    shadowZ = state.z;
    sun.position.set(1.4, 10, state.z - 5); sun.target.position.set(0, 0, state.z - 6.2); sun.target.updateMatrixWorld();
    renderer.shadowMap.needsUpdate = true;
  }
  const intro = state.z > CABINS[0].z + 3.2;
  const a = nearest(state.z);
  if (intro !== state.intro || a !== state.active) { state.intro = intro; state.active = a; setActiveUI(a, intro); }
  return Math.abs(state.tz - state.z) > 0.0004 || Math.abs(state.mx - state.smx) > 0.0004 || Math.abs(state.my - state.smy) > 0.0004;
}

/* ---------- picking / hover ---------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let hover = null;
function pickAt(cx, cy) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const th = ray.intersectObjects(typePicks, false)[0];
  if (th && th.distance < 9) return th.object.userData;
  const hit = ray.intersectObjects(pickables, false)[0];
  return hit && hit.distance < 9 ? hit.object.userData : null;
}
function setHover(h) {
  const key = h ? `${h.fi}/${h.ti ?? -1}` : '';
  if (key === (hover ? `${hover.fi}/${hover.ti ?? -1}` : '')) return;
  hover = h; section.classList.toggle('is-hover', !!h);
  cabinFx.forEach((fx, k) => { fx.target = h && k === h.fi ? 1 : 0; fx.hiType = h && k === h.fi ? (h.ti ?? -1) : -1; });
}
function updateFx(dt) {
  let moving = false;
  cabinFx.forEach((fx) => {
    const d = fx.target - fx.h;
    if (Math.abs(d) > 0.001) { fx.h += d * (1 - Math.exp(-dt * 6)); moving = true; }
    fx.frames.forEach((fr, k) => {
      const on = fx.h * (fx.hiType < 0 || fx.hiType === k ? 1 : 0.25);
      fr.pm.emissiveIntensity = 0.18 + on * 0.2;
      fr.frame.position.z = fr.z0 + on * 0.03;
    });
    fx.plaqueMat.emissiveIntensity = 0.22 + fx.h * 0.14;
    fx.plaque.position.z = 1.552 + fx.h * 0.02;
    fx.light.intensity = 6 + fx.h * 2.5;
  });
  return moving;
}

/* ---------- input ---------- */
let modalOpen = false, cartOpen = false;
const hallInView = () => pinned();
window.addEventListener('scroll', fromScroll, { passive: true });
window.addEventListener('resize', fromScroll);
fromScroll(); state.z = state.tz;
let down = null, pendingHover = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, sy: window.scrollY, moved: false, type: e.pointerType }; });
window.addEventListener('pointermove', (e) => {
  const r = section.getBoundingClientRect();
  if (e.pointerType === 'mouse') {
    state.mx = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
    state.my = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
  }
  if (down) {
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (Math.hypot(dx, dy) > 8) down.moved = true;
    // mouse: drag sideways to walk (it moves the page scroll, so everything stays in step)
    if (down.moved && down.type === 'mouse' && Math.abs(dx) > Math.abs(dy)) {
      const [, len] = track();
      window.HokkaiScroll ? window.HokkaiScroll.to(down.sy - dx * (len / SEG) / 260, true) : window.scrollTo(0, down.sy - dx * 3);
    }
  } else if (e.pointerType === 'mouse' && e.target === canvas) pendingHover = [e.clientX, e.clientY];
});
window.addEventListener('pointerup', (e) => {
  if (down) {
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (!down.moved && e.target === canvas) { const h = pickAt(e.clientX, e.clientY); if (h) openModal(h.fi, h.ti ?? (h.fi === state.active ? state.type : 0)); }
    // touch: a sideways swipe steps one counter (up / down swipes scroll the page as usual)
    else if (down.type !== 'mouse' && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) goTo(state.intro ? 0 : state.active + (dx < 0 ? 1 : -1));
  }
  down = null;
});
window.addEventListener('pointercancel', () => { down = null; });
canvas.addEventListener('pointerleave', () => setHover(null));
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeModal(); closeCart(); return; }
  if (modalOpen || cartOpen || !hallInView() || document.body.classList.contains('panel-open')) return;
  if (/input|textarea|select/i.test(document.activeElement.tagName)) return;
  const k = e.key.toLowerCase();
  if (k === 'arrowright' || k === 'd') { e.preventDefault(); goTo(state.intro ? 0 : state.active + 1); }
  else if (k === 'arrowleft' || k === 'a') { e.preventDefault(); if (state.intro || state.active === 0) scrollToStop(0); else goTo(state.active - 1); }
  else if (k === 'enter' && !state.intro && e.target === document.body) openModal(state.active, state.type);
});

/* ---------- UI: bottom flavour list ---------- */
$('[data-walk-in]').addEventListener('click', () => goTo(0));
$('[data-prev]').addEventListener('click', () => { if (state.intro || state.active === 0) scrollToStop(0); else goTo(state.active - 1); });
$('[data-next]').addEventListener('click', () => goTo(state.intro ? 0 : state.active + 1));
$('[data-p-open]').addEventListener('click', () => openModal(state.active, state.type));
setTimeout(() => hintEl.classList.add('is-hidden'), 15000);

function buildList() {
  listEl.innerHTML = FLAVOURS.map((f, i) => `
    <button class="hk-card" type="button" data-card="${i}">
      <img src="${f.src}" alt="" />
      <span><b>${f.name}</b><small>${f.types.length ? `${f.types.length} ${T('txtTypes')} · ${T('txtFrom')} ₹${fromPrice(f)}` : `₹${f.sizes[0].price}`}</small></span>
    </button>`).join('');
  $$('[data-card]', listEl).forEach((b) => b.addEventListener('click', () => {
    const i = +b.dataset.card;
    if (i === state.active && !state.intro && Math.abs(state.z - CABINS[i].z) < 0.5) openModal(i, state.type); else goTo(i);
  }));
}
function buildTypes(i) {
  const f = FLAVOURS[i];
  typesEl.innerHTML = f.types.map((t, k) => `
    <button class="hk-type" type="button" data-type-i="${k}">
      <img src="${t.src}" alt="" /><span><b>${t.name}</b><small>₹${t.sizes[0].price}</small></span>
    </button>`).join('');
  $$('[data-type-i]', typesEl).forEach((b) => b.addEventListener('click', () => { state.type = +b.dataset.typeI; openModal(i, state.type); }));
}
let panelT;
function setActiveUI(i, intro) {
  $$('[data-card]', listEl).forEach((b, k) => b.classList.toggle('is-active', !intro && k === i));
  const card = $(`[data-card="${i}"]`, listEl);
  if (card && !intro) listEl.scrollTo({ left: card.offsetLeft - listEl.clientWidth / 2 + card.clientWidth / 2, behavior: 'smooth' });
  introEl.classList.toggle('is-on', intro);
  const f = FLAVOURS[i];
  const showTypes = !intro && f.types.length > 0;
  if (showTypes) { buildTypes(i); state.type = 0; }
  typesEl.classList.toggle('is-on', showTypes);
  setTimeout(resize, 60);
  clearTimeout(panelT);
  panelEl.classList.remove('is-on');
  if (intro) return;
  panelT = setTimeout(() => {
    const [a, b] = splitName(f.name);
    $('[data-p-eyebrow]').textContent = `${two(i + 1)} / ${two(N)} · ${f.category} · ${f.tag}`;
    $('[data-p-name]').innerHTML = `${a ? a + ' ' : ''}<em>${b}</em>`;
    $('[data-p-desc]').textContent = f.description;
    $('[data-p-price]').textContent = f.types.length ? `${f.types.length} ${T('txtTypes')} · ${T('txtFrom')} ₹${fromPrice(f)}` : `₹${f.sizes[0].price} · ${f.sizes[0].label.toLowerCase()} ${f.sizes[0].note}`;
    $('[data-p-open]').textContent = f.types.length ? T('txtSeeTypes') : T('txtDetails');
    panelEl.classList.add('is-on');
  }, 450);
}

/* ---------- details popup ---------- */
const modal = $('[data-modal]');
const fmt = (n) => '₹' + Number(n).toLocaleString('en-IN');
const sel = { fi: 0, ti: 0, size: 0, qty: 1 };
const current = () => { const f = FLAVOURS[sel.fi]; return f.types.length ? f.types[sel.ti] : f; };
function fillModal(swap) {
  const f = FLAVOURS[sel.fi], it = current();
  const img = $('[data-m-img]');
  if (swap && img.getAttribute('src') !== it.src) { img.classList.add('is-swap'); setTimeout(() => { img.src = it.src; img.classList.remove('is-swap'); }, 280); }
  else img.src = it.src;
  img.alt = it.alt || it.name;
  $('[data-m-index]').textContent = two(sel.fi + 1);
  $('[data-m-eyebrow]').textContent = f.types.length ? `${f.name} · ${f.types.length} types` : `${f.category} · ${f.tag}`;
  const [a, b] = splitName(it.name);
  $('[data-m-name]').innerHTML = `${a ? a + ' ' : ''}<em>${b}</em>`;
  const tw = $('[data-m-types-wrap]');
  if (f.types.length) {
    tw.hidden = false;
    $('[data-m-types]').innerHTML = f.types.map((t, k) => `<button type="button" data-mt="${k}" class="${k === sel.ti ? 'is-on' : ''}"><img src="${t.src}" alt="" />${t.name}</button>`).join('');
    $$('[data-mt]').forEach((btn) => btn.addEventListener('click', () => { sel.ti = +btn.dataset.mt; sel.size = 0; state.type = sel.ti; fillModal(true); }));
  } else tw.hidden = true;
  $('[data-m-desc]').textContent = it.description;
  $('[data-m-notes]').innerHTML = it.notes.map((n) => `<li>${n}</li>`).join('');
  $('[data-m-sizes]').innerHTML = it.sizes.map((s, k) => `<button type="button" data-size="${k}" class="${k === sel.size ? 'is-on' : ''}"><b>${s.label}</b><small>${s.note}</small><em>${fmt(s.price)}</em></button>`).join('');
  $$('[data-size]').forEach((btn) => btn.addEventListener('click', () => { sel.size = +btn.dataset.size; fillModal(); }));
  $('[data-m-qty]').textContent = sel.qty;
  const tot = $('[data-m-total]'); if (tot) tot.textContent = fmt((it.sizes[sel.size]?.price || 0) * sel.qty);
  const pairs = it.pairs || f.pairs;
  $('[data-m-pairs]').innerHTML = pairs ? `${T('txtPairs')} <b>${pairs}</b>` : '';
}
function openModal(fi, ti = 0) {
  Object.assign(sel, { fi, ti: FLAVOURS[fi].types.length ? clamp(ti, 0, FLAVOURS[fi].types.length - 1) : 0, size: 0, qty: 1 });
  fillModal();
  if (Math.abs(state.z - CABINS[fi].z) > 0.5) goTo(fi);
  modal.classList.add('is-open'); modal.setAttribute('aria-hidden', 'false'); modalOpen = true; lockPage(true);
  setHover(null); hintEl.classList.add('is-hidden');
  setTimeout(() => $('.hk-modal__x').focus({ preventScroll: true }), 60);
}
function closeModal() { if (!modalOpen) return; modal.classList.remove('is-open'); modal.setAttribute('aria-hidden', 'true'); modalOpen = false; if (!cartOpen) lockPage(false); }
$$('[data-modal-close]').forEach((b) => b.addEventListener('click', closeModal));
$$('[data-qty]', modal).forEach((b) => b.addEventListener('click', () => { sel.qty = clamp(sel.qty + +b.dataset.qty, 1, 20); fillModal(); }));
// previous / next walks through every flavour and every type
const flat = []; FLAVOURS.forEach((f, fi) => (f.types.length ? f.types : [f]).forEach((t, ti) => flat.push([fi, ti])));
const stepModal = (d) => { const k = flat.findIndex(([a, b]) => a === sel.fi && b === sel.ti); const [fi, ti] = flat[(k + d + flat.length) % flat.length]; openModal(fi, ti); };
$('[data-m-prev]').addEventListener('click', () => stepModal(-1));
$('[data-m-next]').addEventListener('click', () => stepModal(1));
$('[data-m-add]').addEventListener('click', (e) => {
  const f = FLAVOURS[sel.fi], it = current(), s = it.sizes[sel.size];
  cart.add({ fi: sel.fi, fid: f.id, tid: f.types.length ? it.id : '', size: sel.size, qty: sel.qty });
  const btn = e.currentTarget; btn.classList.add('is-added'); btn.textContent = T('txtAdded');
  setTimeout(() => { btn.classList.remove('is-added'); btn.innerHTML = `${T('txtAdd')} · <span data-m-total></span>`; fillModal(); }, 1400);
  toast(`${it.name} ${T('txtAddedToast')} · ${sel.qty} × ${s.label}`);
});

/* ---------- cart (saved in this browser) ---------- */
const CART_KEY = 'hokkai-cart-v2';
const findItem = (x) => {
  const f = FLAVOURS.find((ff) => ff.id === x.fid); if (!f) return null;
  const it = x.tid ? f.types.find((t) => t.id === x.tid) : f; if (!it) return null;
  return { f, it, s: it.sizes[x.size] || it.sizes[0] };
};
const cart = {
  items: (() => { try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { return []; } })(),
  save() { try { localStorage.setItem(CART_KEY, JSON.stringify(this.items)); } catch { /* storage off */ } renderCart(); },
  add(x) {
    const key = `${x.fid}|${x.tid}|${x.size}`;
    const ex = this.items.find((y) => y.key === key);
    if (ex) ex.qty = Math.min(50, ex.qty + x.qty); else this.items.push({ key, fid: x.fid, tid: x.tid, size: x.size, qty: x.qty });
    this.save();
    const c = $('[data-cart-count]'); c.classList.remove('is-bump'); void c.offsetWidth; c.classList.add('is-bump');
  },
  set(key, qty) {
    const it = this.items.find((x) => x.key === key); if (!it) return;
    it.qty = qty; if (it.qty <= 0) this.items = this.items.filter((x) => x.key !== key);
    this.save();
  }
};
const cartEl = $('[data-cart]');
function renderCart() {
  cart.items = cart.items.filter((x) => findItem(x));
  const count = cart.items.reduce((s, x) => s + x.qty, 0);
  const cc = $('[data-cart-count]'); cc.textContent = count; cc.classList.toggle('is-on', count > 0);
  let total = 0;
  $('[data-cart-list]').innerHTML = cart.items.map((x) => {
    const { f, it, s } = findItem(x); const line = s.price * x.qty; total += line;
    return `<li class="hk-cart__item"><img src="${it.src || ''}" alt="" />
      <div><b>${it.name}</b><small>${it !== f ? f.name + ' · ' : ''}${s.label}${s.note ? ' · ' + s.note : ''}</small>
      <div class="hk-qty"><button type="button" data-ck="${x.key}" data-d="-1">−</button><span>${x.qty}</span><button type="button" data-ck="${x.key}" data-d="1">+</button></div></div>
      <div class="hk-cart__price">${fmt(line)}<button type="button" data-rm="${x.key}">${T('txtRemove')}</button></div></li>`;
  }).join('');
  $('[data-cart-total]').textContent = fmt(total);
  enqBtn.dataset.product = cart.items.map((x) => { const { f, it, s } = findItem(x); return `${x.qty} × ${it !== f ? f.name + ' – ' : ''}${it.name} (${s.label}${s.note ? ', ' + s.note : ''})`; }).join('; ') + (cart.items.length ? ` — total ${fmt(total)}` : '');
  cartEl.classList.toggle('is-empty', !cart.items.length);
  $$('[data-ck]').forEach((b) => b.addEventListener('click', () => { const it = cart.items.find((x) => x.key === b.dataset.ck); if (it) cart.set(it.key, it.qty + +b.dataset.d); }));
  $$('[data-rm]').forEach((b) => b.addEventListener('click', () => cart.set(b.dataset.rm, 0)));
}
function openCart() { closeModal(); cartEl.classList.add('is-open'); cartEl.setAttribute('aria-hidden', 'false'); cartOpen = true; lockPage(true); }
function closeCart() { if (!cartOpen) return; cartEl.classList.remove('is-open'); cartEl.setAttribute('aria-hidden', 'true'); cartOpen = false; if (!modalOpen) lockPage(false); }
// "Enquire to order" opens the site's enquiry pop-up with the cart written into the message (main.js reads data-product)
const enqBtn = $('[data-cart-enquire]');
enqBtn.addEventListener('click', () => closeCart());
$$('[data-cart-open]').forEach((b) => b.addEventListener('click', openCart));
$$('[data-cart-close]').forEach((b) => b.addEventListener('click', closeCart));
const toastEl = $('[data-toast]'); let toastT;
function toast(msg) { toastEl.textContent = msg; toastEl.classList.add('is-on'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('is-on'), 2400); }

/* ---------- resize + loop ---------- */
function resize() {
  const w = section.clientWidth, h = section.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const portrait = camera.aspect < 0.9;
  camera.fov = portrait ? 64 : (camera.aspect < 1.3 ? 56 : 50);
  // keep the counter clear of the text: desktop shifts the scene right, phones shift it up
  if (portrait) {
    const ui = $('.hk-dock').offsetHeight + Math.max(panelEl.offsetHeight, introEl.offsetHeight);
    camera.setViewOffset(w, h, 0, clamp(ui * 0.62, h * 0.1, h * 0.32), w, h);
  }
  else if (w > 900) camera.setViewOffset(w, h, -w * 0.14, h * 0.07, w, h);
  else camera.setViewOffset(w, h, -w * 0.1, h * 0.08, w, h);
  camera.updateProjectionMatrix();
  section.style.setProperty('--dock-h', $('.hk-dock').offsetHeight + 24 + 'px');
  needsRender = true;
}
let resizeT; window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(resize, 120); });
let last = performance.now(), running = true, looping = false;
function loop(now) {
  if (!running || !built) { looping = false; return; }
  looping = true;
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (pendingHover && !modalOpen) { setHover(pickAt(...pendingHover)); pendingHover = null; }
  const a = updateCamera(dt), b = updateFx(dt);
  if (a || b || needsRender || renderer.shadowMap.needsUpdate) { renderer.render(scene, camera); needsRender = false; }
  requestAnimationFrame(loop);
}
new IntersectionObserver(([en]) => {
  if (en.isIntersecting && (!running || !looping)) { running = true; last = performance.now(); needsRender = true; if (!looping && built) requestAnimationFrame(loop); }
  if (!en.isIntersecting) running = false;
}).observe(section);

/* ---------- boot ---------- */
async function boot() {
  progress(0.05);
  try {
    await Promise.race([Promise.all([
      document.fonts.load('400 60px "Instrument Serif"'), document.fonts.load('italic 400 60px "Instrument Serif"'),
      document.fonts.load('700 30px Manrope')]), new Promise((r) => setTimeout(r, 2500))]);
  } catch { /* fonts optional */ }
  progress(0.15);
  buildTextures(); buildMaterials(); buildGeometries();
  progress(0.3); await tick();
  // every photo: your file if it loads, else a studio render. Photos opened from a folder (file://)
  // show in the list & popup but the 3D frames use the render (browsers block local files in 3D).
  const all = []; FLAVOURS.forEach((f) => { all.push(f); f.types.forEach((t) => all.push(t)); });
  let loaded = await Promise.all(all.map((it) => loadImg(it.image)));
  let safe = loaded.map((im) => !!im && webglSafe(im));
  // opened straight from the folder (file://) browsers won't let 3D use the photo files,
  // so we use the copies kept in assets/js/flav-photos.js (same photos, made for this).
  if (safe.some((x) => !x)) {
    await loadScript('assets/js/flav-photos.js');
    const P = window.HOKKAI_PHOTOS || {};
    const alt = await Promise.all(all.map((it, k) => (!safe[k] && P[it.image] ? loadImg(P[it.image]) : null)));
    alt.forEach((im, k) => { if (im && webglSafe(im)) { loaded[k] = im; safe[k] = true; all[k].embedded = true; } });
  }
  const need = all.filter((it, k) => !safe[k]);
  const shots = need.length ? await makeStudioShots(need) : [];
  let si = 0;
  for (let k = 0; k < all.length; k++) {
    const it = all[k];
    if (safe[k]) { it.src = it.embedded ? loaded[k].src : it.image; it.tex = photoTexture(loaded[k]); }
    else { const url = shots[si++]; it.src = loaded[k] ? it.image : url; it.tex = photoTexture(await loadImg(url)); }
  }
  progress(0.6); await tick();
  buildRoom();
  FLAVOURS.forEach((f, i) => buildCabin(i, f));
  CABINS.forEach((c, k) => buildLounge(-c.side, c.z, k));
  buildLights();
  progress(0.85); await tick();
  buildList(); renderCart(); resize();
  renderer.compile(scene, camera);
  updateCamera(0.016); setActiveUI(0, true);
  renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera);
  progress(1);
  built = true;
  requestAnimationFrame(loop);
}

/* ---------- for the page (assets/js/flavours.js): menu links like flavours.html#pistachio ---------- */
let built = false, pendingShow;
function show(fi, ti = 0, fromLoad) {
  clearTimeout(pendingShow); closeModal(); closeCart();
  goTo(fi);
  // open its details once the walk has arrived (the scroll has settled)
  let last = -1, still = 0; const t0 = performance.now();
  const wait = () => {
    const y = Math.round(window.scrollY);
    still = y === last ? still + 1 : 0; last = y;
    if ((still >= 3 && performance.now() - t0 > 400) || performance.now() - t0 > 4000) openModal(fi, ti);
    else pendingShow = setTimeout(wait, 80);
  };
  pendingShow = setTimeout(wait, fromLoad ? 300 : 120);
}
window.HKHall = { flavours: FLAVOURS, goTo, show, open: openModal, openCart,
  find(slug) { // "pistachio" or "soft-serve--twist" → [flavour, type]
    const [a, b] = slug.split('--'); const fi = FLAVOURS.findIndex((f) => f.id === a);
    if (fi < 0) return null; const ti = b ? Math.max(0, FLAVOURS[fi].types.findIndex((t) => t.id === b)) : 0; return [fi, ti]; } };
document.dispatchEvent(new CustomEvent('hk:hall'));

// build the parlour straight away, behind the site loader (the same loader as the home page);
// the loader lifts once it is ready
const done = () => document.dispatchEvent(new CustomEvent('hk:hall-built'));
boot().then(done, (err) => { console.error(err); done(); });
})().catch((err) => {   // e.g. no internet for three.js: lift the loader anyway
  console.error(err); document.dispatchEvent(new CustomEvent('hk:hall-built'));
});

