import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const SCENARIOS = {
  normal: {
    arus: 7.9, teg: 221, getar: 2.4, suhu: 48.0, debit: 150, tekan: 3.5, dp: 0.65, ph: 7.2, tandon: 78,
    desc: 'Skenario Normal: seluruh unit pra-pengolahan, blower aerasi, filter RO, dan tandon reuse stabil.',
  },
  perhatian: {
    arus: 9.8, teg: 221, getar: 4.2, suhu: 54.5, debit: 145, tekan: 3.4, dp: 1.35, ph: 8.8, tandon: 62,
    desc: 'Skenario Perhatian: arus melewati 9,5 A, getaran naik, dan Delta-P filter RO meningkat (perlu jadwal backwash).',
  },
  inspeksi: {
    arus: 12.6, teg: 208, getar: 7.4, suhu: 79.0, debit: 92, tekan: 2.0, dp: 1.95, ph: 9.4, tandon: 28,
    desc: 'Skenario Perlu Inspeksi: blower/motor beban berlebih, filter RO tersumbat, dan pH melewati baku mutu.',
  },
};

const PARAMS = {
  arus:   { label: 'Arus Listrik',     unit: 'A',     d: 1, level: (v) => (v >= 11.5 ? 2 : v >= 9.5 ? 1 : 0) },
  teg:    { label: 'Tegangan',         unit: 'V',     d: 0, level: (v) => (v < 200 || v > 240 ? 2 : v < 212 || v > 232 ? 1 : 0) },
  getar:  { label: 'Getaran Motor',    unit: 'mm/s',  d: 1, level: (v) => (v >= 7.0 ? 2 : v >= 4.0 ? 1 : 0) },
  suhu:   { label: 'Suhu Casing',      unit: '°C',    d: 1, level: (v) => (v >= 75 ? 2 : v >= 65 ? 1 : 0) },
  debit:  { label: 'Debit Air',        unit: 'L/mnt', d: 0, level: (v) => (v < 100 ? 2 : v < 120 ? 1 : 0) },
  tekan:  { label: 'Tekanan Pipa',     unit: 'Bar',   d: 1, level: (v) => (v < 2.5 ? 2 : v < 3.0 ? 1 : 0) },
  dp:     { label: 'Delta-P Filter RO',unit: 'Bar',   d: 2, level: (v) => (v >= 1.8 ? 2 : v >= 1.2 ? 1 : 0) },
  ph:     { label: 'pH Air Olahan',    unit: 'pH',    d: 1, level: (v) => (v < 6.0 || v > 9.0 ? 2 : v < 6.3 || v > 8.7 ? 1 : 0) },
  tandon: { label: 'Level Tandon',     unit: '%',     d: 0, level: (v) => (v < 30 ? 2 : v < 50 ? 1 : 0) },
};

const LEVELS = [
  { name: 'Normal', cls: 'b-ok', dot: 'dot-ok', hex: '#10B981' },
  { name: 'Perhatian', cls: 'b-warn', dot: 'dot-warn', hex: '#F59E0B' },
  { name: 'Perlu Inspeksi', cls: 'b-crit', dot: 'dot-crit', hex: '#EF4444' },
];

const COMPS = [
  {
    id: 'panel', n: 1,
    title: 'Panel Kontrol (ESP32, PZEM-004T, OLED)',
    short: 'MCB 2 Pole, CT Clamp 100A, PSU 5V & layar OLED',
    desc: 'Panel IP65 berisi MCB 2 Pole, CT Clamp 100A, PSU 5V, modul PZEM-004T, ESP32, serta OLED lokal. Saat Wi-Fi ruang pompa melemah, buffer lokal menahan data dan menyinkronkannya otomatis.',
    qr: 'ASSET-PNL-001', hw: 'ESP32 + PZEM-004T + OLED', keys: ['arus', 'teg'],
    anchor: [-1.85, 3.95, -2.2], cam: [-0.6, 3.3, 3.6], target: [-1.4, 2.5, -2.2],
  },
  {
    id: 'motor', n: 2,
    title: 'Motor Pompa & Blower (ADXL345 & DS18B20)',
    short: 'Akselerometer getaran & probe suhu casing',
    desc: 'Akselerometer ADXL345 membaca getaran bearing dan probe DS18B20 memantau suhu motor. Deteksi dini lonjakan beban mencegah kerusakan blower aerasi atau pompa distribusi.',
    qr: 'ASSET-PMP-001', hw: 'ADXL345 + DS18B20', keys: ['getar', 'suhu'],
    anchor: [0.75, 1.95, 0.45], cam: [3.2, 2.8, 5.8], target: [0.3, 1.1, 0.2],
  },
  {
    id: 'pipe', n: 3,
    title: 'Jalur Pipa, Sand/Carbon Filter & Unit RO',
    short: 'Water flow YF-S201, pressure & sensor backwash Delta-P',
    desc: 'Jalur discharge melewati sensor YF-S201, transduser tekanan kuningan, tabung Sand & Carbon Filter, dan membran RO. Kenaikan Delta-P memicu jadwal backwash filter sebelum buntu.',
    qr: 'ASSET-RO-001', hw: 'YF-S201 + Pressure + Differential Pressure', keys: ['debit', 'tekan', 'dp'],
    anchor: [2.35, 2.55, -0.75], cam: [3.1, 3.8, 6.5], target: [1.3, 2.2, 0.0],
  },
  {
    id: 'tank', n: 4,
    title: 'Tandon Reuse & Distribusi Hunian',
    short: 'Float switch level, pH outlet & suplai water reuse',
    desc: 'Memantau persediaan air olahan RO dan stabilitas pH sebelum dipompa ke penyiraman taman, carwash warga, dan cooling tower sesuai standar Permen LH/BPLH No. 11 Tahun 2025.',
    qr: 'ASSET-TNK-001', hw: 'Float Switch + pH Probe', keys: ['tandon', 'ph'],
    anchor: [-4.1, 2.8, 0.7], cam: [-0.8, 3.6, 6.4], target: [-3.8, 1.3, 0.6],
  },
];

const FALLBACK_PFD_STAGES = [
  { id: 'pra', n: 1, title: '1. Pra-Pengolahan (Grease Trap & Equalizing)', short: 'Grease Trap, Grit Chamber & Equalizing Tank', desc: 'Penstabilan debit limbah dapur dan toilet.', qr: 'ASSET-TNK-002', hw: 'Ultrasonic Level + YF-S201', keys: ['tandon', 'debit'] },
  { id: 'bio', n: 2, title: '2. Biologis Extended Aeration & Lumpur', short: 'Blower Pump, Aeration & Sedimentation Tank', desc: 'Suplai oksigen biologis dan jalur lumpur.', qr: 'ASSET-BLW-001', hw: 'PZEM-004T + ADXL345 + DS18B20 + pH', keys: ['arus', 'getar', 'suhu', 'ph'] },
  { id: 'ro', n: 3, title: '3. Filtrasi Lanjutan & Reverse Osmosis (RO)', short: 'Clarifier, Sand/Carbon Filter & Membran RO', desc: 'Penyaringan berlapis dan jadwal backwash filter.', qr: 'ASSET-RO-001', hw: 'Differential Pressure + TDS/pH', keys: ['dp', 'tekan', 'ph'] },
  { id: 'reuse', n: 4, title: '4. Treated Water Tank & Distribusi Reuse', short: 'Carwash, Taman & Cooling Tower', desc: 'Distribusi air daur ulang sesuai baku mutu 2025.', qr: 'ASSET-TNK-001', hw: 'Float Level + Pressure + Debit Reuse', keys: ['tandon', 'debit', 'tekan'] },
];

const HOME = { cam: [7.2, 4.8, 8.8], target: [0.0, 1.6, -0.2] };

const $ = (s) => document.querySelector(s);
const fmt = (v, d) => v.toFixed(d).replace('.', ',');

const getPfdStages = () => (window.TERAS_DATA && window.TERAS_DATA.PFD_STAGES) || FALLBACK_PFD_STAGES;

const state = {
  mode: '3d',
  sc: 'normal',
  sel: 'pipe',
  pfdSel: 'bio',
  paused: matchMedia('(prefers-reduced-motion: reduce)').matches,
  live: { ...SCENARIOS.normal },
};

const itemLevel = (item) => Math.max(...item.keys.map((k) => PARAMS[k].level(state.live[k])));
const overallLevel = () => Math.max(...COMPS.map(itemLevel));

const list = $('#sim-list');
const markersEl = $('#sim-markers');
const simCanvasWrap = $('#sim-canvas');
const pfdCanvasWrap = $('#pfd-canvas');

COMPS.forEach((c) => {
  const m = document.createElement('button');
  m.type = 'button';
  m.className = 'marker';
  m.dataset.id = c.id;
  m.setAttribute('aria-label', `Komponen ${c.n}: ${c.title}`);
  m.textContent = c.n;
  markersEl.appendChild(m);
});

const slArus = $('#sl-arus');
const slGetar = $('#sl-getar');
const slSuhu = $('#sl-suhu');
const slDp = $('#sl-dp');
const slPh = $('#sl-ph');
const slTandon = $('#sl-tandon');

function syncSliders() {
  const v = state.live;
  slArus.value = v.arus;
  slGetar.value = v.getar;
  slSuhu.value = v.suhu;
  slDp.value = v.dp;
  slPh.value = v.ph;
  slTandon.value = v.tandon;
  $('#out-arus').textContent = fmt(v.arus, 1) + ' A';
  $('#out-getar').textContent = fmt(v.getar, 1) + ' mm/s';
  $('#out-suhu').textContent = fmt(v.suhu, 1) + ' °C';
  $('#out-dp').textContent = fmt(v.dp, 2) + ' Bar';
  $('#out-ph').textContent = fmt(v.ph, 1);
  $('#out-tandon').textContent = fmt(v.tandon, 0) + '%';
}

function renderListItems() {
  const items = state.mode === 'pfd' ? getPfdStages() : COMPS;
  const activeId = state.mode === 'pfd' ? state.pfdSel : state.sel;
  list.innerHTML = items.map((c) => {
    const lv = itemLevel(c);
    const lObj = LEVELS[lv];
    return `<li><button type="button" class="sim-item" data-id="${c.id}" aria-current="${String(c.id === activeId)}"><span class="sim-n">${c.n}</span><span class="sim-item-text"><b>${c.title}</b><small>${c.short}</small></span><span class="dot ${lObj.dot}" title="${lObj.name}" aria-hidden="true"></span></button></li>`;
  }).join('');
}

function renderPfdIndicators() {
  const v = state.live;
  const stages = getPfdStages();
  stages.forEach((st) => {
    const lv = itemLevel(st);
    const dot = $(`#pfd-dot-${st.id}`);
    if (dot) dot.setAttribute('fill', LEVELS[lv].hex);
    const node = $(`.pfd-node[data-pfd="${st.id}"]`);
    if (node) node.setAttribute('aria-pressed', String(st.id === state.pfdSel));
  });

  const praTxt = $('#pfd-val-pra');
  if (praTxt) praTxt.textContent = `Level ${fmt(v.tandon, 0)}% · Debit ${fmt(v.debit, 0)} L/mnt`;

  const bioArus = $('#pfd-val-bio-arus');
  if (bioArus) bioArus.textContent = `${fmt(v.arus, 1)} A · ${fmt(v.getar, 1)} mm/s`;

  const bioTxt = $('#pfd-val-bio');
  if (bioTxt) {
    const bioLv = itemLevel(stages[1]);
    bioTxt.textContent = `Suhu ${fmt(v.suhu, 1)} °C · pH ${fmt(v.ph, 1)} · Blower ${LEVELS[bioLv].name}`;
  }

  const roTxt = $('#pfd-val-ro');
  if (roTxt) roTxt.textContent = `Delta-P ${fmt(v.dp, 2)} Bar · Pipa ${fmt(v.tekan, 1)} Bar`;

  const roFoot = $('#pfd-val-ro-foot');
  if (roFoot) {
    const roLv = PARAMS.dp.level(v.dp);
    roFoot.textContent = roLv === 2 ? 'Filter Jenuh: Wajib Backwash' : roLv === 1 ? 'Delta-P Naik: Jadwalkan Backwash' : 'Delta-P: Normal · Siap Reuse';
  }

  const reuseTxt = $('#pfd-val-reuse');
  if (reuseTxt) reuseTxt.textContent = `Level ${fmt(v.tandon, 0)}%`;

  pfdCanvasWrap.classList.toggle('pfd-paused', state.paused);
}

function renderSide() {
  const v = state.live;
  const maxLv = overallLevel();
  const liveDot = $('#sim-live-dot');
  if (liveDot) liveDot.className = 'dot ' + LEVELS[maxLv].dot;

  COMPS.forEach((c) => {
    const lv = itemLevel(c);
    const mk = markersEl.querySelector(`[data-id="${c.id}"]`);
    if (mk) {
      mk.style.setProperty('--st', LEVELS[lv].hex);
      mk.setAttribute('aria-pressed', String(c.id === state.sel));
    }
  });

  renderListItems();
  renderPfdIndicators();

  const pool = state.mode === 'pfd' ? getPfdStages() : COMPS;
  const targetId = state.mode === 'pfd' ? state.pfdSel : state.sel;
  const c = pool.find((x) => x.id === targetId) || pool[0];
  const lv = itemLevel(c);

  $('#sd-kicker').textContent = state.mode === 'pfd' ? 'Detail Tahap Proses STP & RO' : 'Detail Komponen 3D';
  $('#sd-title').textContent = c.title;
  $('#sd-desc').textContent = c.desc;
  $('#sd-qr').textContent = c.qr;
  $('#sd-hw').textContent = c.hw;

  const b = $('#sd-badge');
  b.className = 'badge ' + LEVELS[lv].cls;
  b.innerHTML = `<span class="dot ${LEVELS[lv].dot}" aria-hidden="true"></span>${LEVELS[lv].name}`;

  $('#sd-reads').innerHTML = c.keys.map((k) => {
    const p = PARAMS[k];
    const l = LEVELS[p.level(v[k])];
    return `<li><span>${p.label}</span><b>${fmt(v[k], p.d)} <small>${p.unit}</small></b><span class="badge ${l.cls}"><span class="dot ${l.dot}" aria-hidden="true"></span>${l.name}</span></li>`;
  }).join('');

  const createBtn = $('#sd-create-ticket');
  createBtn.hidden = lv === 0;
  if (lv > 0) {
    createBtn.textContent = lv === 2 ? 'Buat Tiket Perlu Inspeksi ke Antrean' : 'Buat Tiket Perhatian ke Antrean';
  }

  $('#sim-desc').textContent = state.sc === 'custom'
    ? `Uji manual aktif: Arus ${fmt(v.arus, 1)} A, Getaran ${fmt(v.getar, 1)} mm/s, Delta-P ${fmt(v.dp, 2)} Bar, pH ${fmt(v.ph, 1)}, Tandon ${fmt(v.tandon, 0)}%.`
    : SCENARIOS[state.sc].desc;

  document.querySelectorAll('[data-sc]').forEach((x) => {
    x.setAttribute('aria-pressed', String(x.dataset.sc === state.sc));
  });
  document.querySelectorAll('[data-sim-mode]').forEach((x) => {
    x.setAttribute('aria-pressed', String(x.dataset.simMode === state.mode));
  });
  syncSliders();
}

/* ---------- 3D scene (built lazily when Simulasi 3D opens) ---------- */
let started = false;
let simViewOpen = false;
let visible = false;
let renderer, scene, camera, controls;
let last = 0, elapsed = 0;
let motorGroup, casingMat, motorMat, waterMesh, oled, oledCtx, oledTex, partMesh, roStatusMat;
let fly = null;
const particles = [];
const flowPaths = [];
const V = (a) => new THREE.Vector3(...a);

function initScene() {
  const wrap = simCanvasWrap;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch (e) {
    $('#sim-fallback').hidden = false;
    return false;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label', 'Model 3D instalasi pompa booster, filter pasir/karbon, dan unit RO TERAS. Seret untuk memutar, gunakan tombol panah untuk menggeser, gulir untuk zoom.');
  canvas.tabIndex = 0;
  wrap.prepend(canvas);

  scene = new THREE.Scene();
  scene.background = new THREE.Color('#0B172A');
  scene.fog = new THREE.Fog('#0B172A', 18, 38);

  camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(...HOME.cam);

  controls = new OrbitControls(camera, canvas);
  controls.target.set(...HOME.target);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.minDistance = 3.2;
  controls.maxDistance = 18;
  controls.listenToKeyEvents(canvas);
  controls.addEventListener('start', () => (fly = null));

  scene.add(new THREE.HemisphereLight('#E2EEFF', '#1E293B', 1.25));
  const sun = new THREE.DirectionalLight('#FFFFFF', 2.2);
  sun.position.set(6, 11, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 8, bottom: -6, near: 1, far: 30 });
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const rim = new THREE.DirectionalLight('#60A5FA', 0.85);
  rim.position.set(-7, 5, -5);
  scene.add(rim);

  const M = (c, r = 0.5, m = 0.15, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...extra });
  const steel = M('#94A3B8', 0.35, 0.45);
  const pipeMat = M('#CBD5E1', 0.25, 0.2, { transparent: true, opacity: 0.46 });
  const dark = M('#1E293B', 0.5, 0.35);

  const box = (w, h, d, mat, x, y, z, parent = scene) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const cylX = (r, len, mat, x, y, z, parent = scene, seg = 40) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
    m.rotation.z = Math.PI / 2;
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const cylY = (r, len, mat, x, y, z, parent = scene, seg = 32) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const pipe = (a, b, r, mat, parent = scene) => {
    const A = V(a), B = V(b), d = B.clone().sub(A), len = d.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 28), mat);
    m.position.copy(A.clone().add(B).multiplyScalar(0.5));
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    parent.add(m);
    return m;
  };
  const joint = (p, r, mat) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat);
    m.position.set(...p);
    scene.add(m);
  };

  // Floor & engineering grid
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 22), M('#102038', 0.92, 0.05));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const grid = new THREE.GridHelper(22, 22, '#24416B', '#183052');
  grid.position.y = 0.01;
  scene.add(grid);

  // 1. Control Panel (Back-Center Wall)
  const board = new THREE.Group();
  scene.add(board);
  box(3.0, 2.15, 0.14, M('#F8FAFC', 0.55, 0.05), -1.4, 2.65, -2.3, board).userData.comp = 'panel';
  box(3.12, 2.27, 0.06, M('#64748B', 0.45, 0.4), -1.4, 2.65, -2.36, board);
  const bz = -2.21;
  [-2.5, -2.26].forEach((x) => {
    box(0.18, 0.5, 0.22, M('#E2E8F0'), x, 2.15, bz + 0.06, board);
    box(0.08, 0.12, 0.08, dark, x, 2.28, bz + 0.18, board);
  });
  box(0.46, 0.28, 0.16, M('#FFFFFF', 0.35), -2.35, 2.85, bz + 0.04, board).userData.comp = 'panel';
  box(0.32, 0.09, 0.02, M('#0066CC'), -2.35, 2.85, bz + 0.13, board);
  const ct = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.08, 20, 36), dark);
  ct.position.set(-1.5, 2.22, bz + 0.08);
  ct.userData.comp = 'panel';
  board.add(ct);
  box(0.75, 0.46, 0.05, M('#10B981', 0.45, 0.1), -1.4, 3.0, bz + 0.03, board).userData.comp = 'panel';
  box(0.24, 0.24, 0.06, dark, -1.32, 3.0, bz + 0.08, board);
  box(0.26, 0.15, 0.07, steel, -1.68, 3.06, bz + 0.08, board);
  box(0.55, 0.42, 0.2, M('#0284C7', 0.45, 0.15), -0.45, 2.2, bz + 0.08, board);

  const oc = document.createElement('canvas');
  oc.width = 512;
  oc.height = 256;
  oledCtx = oc.getContext('2d');
  oledTex = new THREE.CanvasTexture(oc);
  oledTex.colorSpace = THREE.SRGBColorSpace;
  box(0.76, 0.44, 0.05, dark, -0.45, 3.0, bz + 0.04, board).userData.comp = 'panel';
  oled = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.36), new THREE.MeshBasicMaterial({ map: oledTex }));
  oled.position.set(-0.45, 3.0, bz + 0.075);
  oled.userData.comp = 'panel';
  board.add(oled);

  [['#EF4444', [-2.35, 2.55], [-1.5, 2.46]], ['#F59E0B', [-1.4, 2.75], [-0.55, 2.42]], ['#0F294A', [-0.45, 2.75], [-0.45, 2.42]]].forEach(([c, a, b]) => {
    pipe([a[0], a[1], bz + 0.12], [b[0], b[1], bz + 0.12], 0.015, M(c), board);
  });
  pipe([-1.4, 1.52, -2.28], [0.2, 1.52, 0.2], 0.025, dark);

  // 2. Motor & Booster Pump (Center)
  box(3.3, 0.22, 1.45, M('#F1F5F9', 0.7, 0.08), 0.3, 0.12, 0.2);
  box(3.42, 0.08, 1.55, M('#334155', 0.7, 0.2), 0.3, 0.04, 0.2);
  motorGroup = new THREE.Group();
  scene.add(motorGroup);
  motorMat = M('#0369A1', 0.32, 0.4, { emissive: new THREE.Color('#7F1D1D'), emissiveIntensity: 0 });
  cylX(0.58, 1.55, motorMat, 0.85, 0.95, 0.2, motorGroup, 48).userData.comp = 'motor';
  for (let i = 0; i < 8; i++) cylX(0.62, 0.045, M('#075985', 0.38, 0.4), 0.22 + i * 0.17, 0.95, 0.2, motorGroup, 48);
  cylX(0.5, 0.2, dark, 1.72, 0.95, 0.2, motorGroup);
  box(0.5, 0.28, 0.46, M('#1E293B', 0.45, 0.4), 0.85, 1.62, 0.2, motorGroup).userData.comp = 'motor';
  box(1.1, 0.16, 0.82, M('#1E293B', 0.55, 0.4), 0.85, 0.32, 0.2, motorGroup);
  box(0.18, 0.05, 0.18, M('#10B981'), 0.22, 1.48, 0.48, motorGroup).userData.comp = 'motor';
  cylX(0.18, 0.38, steel, 0.02, 0.95, 0.2, scene);

  casingMat = M('#0284C7', 0.35, 0.4, { emissive: new THREE.Color('#7F1D1D'), emissiveIntensity: 0 });
  const casing = cylX(0.74, 0.58, casingMat, -0.35, 0.95, 0.2);
  casing.userData.comp = 'motor';
  cylX(0.46, 0.18, steel, -0.72, 0.95, 0.2);

  // 3. Piping, Flange Sensors, Twin Sand/Carbon Filter Vessels & RO Housing
  pipe([-2.9, 0.95, 0.2], [-0.8, 0.95, 0.2], 0.19, pipeMat);
  cylX(0.28, 0.09, steel, -0.82, 0.95, 0.2);
  const dpts = [[-0.35, 1.68, 0.2], [-0.35, 2.95, 0.2], [4.1, 2.95, 0.2], [4.1, 1.85, 0.2]];
  for (let i = 0; i < dpts.length - 1; i++) {
    const p = pipe(dpts[i], dpts[i + 1], 0.18, pipeMat);
    p.userData.comp = 'pipe';
  }
  joint(dpts[1], 0.19, pipeMat);
  joint(dpts[2], 0.19, pipeMat);

  box(0.46, 0.46, 0.46, dark, -0.35, 2.22, 0.2).userData.comp = 'pipe';
  box(0.2, 0.12, 0.28, M('#0066CC'), -0.35, 2.22, 0.46).userData.comp = 'pipe';
  const pt = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.4, 20), M('#D97706', 0.28, 0.78));
  pt.position.set(0.65, 3.24, 0.2);
  pt.userData.comp = 'pipe';
  scene.add(pt);
  const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 6), steel);
  hex.position.set(0.65, 3.04, 0.2);
  hex.userData.comp = 'pipe';
  scene.add(hex);

  // Twin vertical Sand/Carbon Filter vessels & horizontal RO membrane tube behind discharge line
  roStatusMat = M('#10B981', 0.35, 0.3);
  const filterBlue = M('#0F4C81', 0.38, 0.25);
  box(2.35, 0.14, 1.2, M('#334155', 0.6, 0.3), 2.55, 0.07, -0.95).userData.comp = 'pipe';
  cylY(0.32, 1.45, filterBlue, 1.9, 0.85, -0.95).userData.comp = 'pipe';
  cylY(0.34, 0.14, dark, 1.9, 1.62, -0.95).userData.comp = 'pipe';
  cylY(0.32, 1.45, filterBlue, 2.7, 0.85, -0.95).userData.comp = 'pipe';
  cylY(0.34, 0.14, dark, 2.7, 1.62, -0.95).userData.comp = 'pipe';
  // Horizontal RO membrane pressure housing
  cylX(0.18, 1.35, M('#E2E8F0', 0.22, 0.55), 2.75, 2.1, -0.95).userData.comp = 'pipe';
  box(0.26, 0.12, 0.26, roStatusMat, 2.3, 1.78, -0.95).userData.comp = 'pipe';
  pipe([1.9, 2.95, 0.2], [1.9, 1.68, -0.95], 0.07, pipeMat).userData.comp = 'pipe';
  pipe([2.7, 2.1, -0.95], [2.7, 2.95, 0.2], 0.07, pipeMat).userData.comp = 'pipe';

  // 4. Underground Tank (Left) & Housing Distribution Reuse Block (Right)
  const tankMat = M('#38BDF8', 0.15, 0.1, { transparent: true, opacity: 0.28 });
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 2.4, 56, 1, true), tankMat);
  tank.position.set(-4.2, 1.2, 0.7);
  tank.userData.comp = 'tank';
  scene.add(tank);

  const rimMat = M('#64748B', 0.45, 0.5);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(1.49, 1.49, 0.07, 56), rimMat);
  lid.position.set(-4.2, 2.43, 0.7);
  scene.add(lid);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.49, 1.49, 0.07, 56), rimMat);
  base.position.set(-4.2, 0.04, 0.7);
  scene.add(base);

  waterMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.38, 2.3, 56), M('#06B6D4', 0.12, 0.1, { transparent: true, opacity: 0.78 }));
  waterMesh.geometry.translate(0, 1.15, 0);
  waterMesh.position.set(-4.2, 0.05, 0.7);
  waterMesh.userData.comp = 'tank';
  scene.add(waterMesh);
  box(0.14, 0.14, 0.34, M('#F59E0B'), -2.75, 1.75, 0.4).userData.comp = 'tank';

  // Housing reuse manifold block on right
  box(2.0, 1.8, 2.0, M('#F8FAFC', 0.65, 0.05), 4.7, 0.9, 0.2).userData.comp = 'tank';
  box(2.15, 0.24, 2.15, M('#0F294A', 0.5, 0.2), 4.7, 1.92, 0.2).userData.comp = 'tank';
  box(0.8, 0.4, 0.12, M('#10B981', 0.3, 0.1), 4.7, 1.1, 1.22);

  scene.traverse((o) => {
    if (o.isMesh && o.material !== oled.material) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  waterMesh.castShadow = false;

  flowPaths.push([V([-2.9, 0.95, 0.2]), V([-0.75, 0.95, 0.2])]);
  flowPaths.push(dpts.map(V));
  const pg = new THREE.SphereGeometry(0.085, 12, 10);
  partMesh = new THREE.InstancedMesh(pg, new THREE.MeshBasicMaterial({ color: '#7DD3FC' }), 48);
  scene.add(partMesh);
  for (let i = 0; i < 48; i++) particles.push({ path: i < 14 ? 0 : 1, t: Math.random() });

  new ResizeObserver(resize).observe(wrap);
  resize();

  canvas.addEventListener('pointerdown', (e) => (canvas._down = [e.clientX, e.clientY]));
  canvas.addEventListener('pointerup', (e) => {
    if (!canvas._down || Math.hypot(e.clientX - canvas._down[0], e.clientY - canvas._down[1]) > 4) return;
    const r = canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const hit = ray.intersectObjects(scene.children, true).find((h) => {
      let o = h.object;
      while (o) {
        if (o.userData.comp) return true;
        o = o.parent;
      }
      return false;
    });
    if (hit) {
      let o = hit.object;
      while (o && !o.userData.comp) o = o.parent;
      selectItem(o.userData.comp);
    }
  });

  return true;
}

function resize() {
  const wrap = simCanvasWrap;
  const w = wrap.clientWidth;
  const h = wrap.clientHeight;
  if (!w || !h || !renderer) return;
  const aspect = w / h;
  renderer.setSize(w, h, false);
  renderer.domElement.style.width = w + 'px';
  renderer.domElement.style.height = h + 'px';
  camera.fov = aspect < 0.85 ? 58 : aspect < 1.25 ? 50 : 42;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
}

function drawOled() {
  if (!oledCtx) return;
  const v = state.live;
  const lv = LEVELS[overallLevel()];
  oledCtx.fillStyle = '#040914';
  oledCtx.fillRect(0, 0, 512, 256);
  oledCtx.strokeStyle = lv.hex;
  oledCtx.lineWidth = 6;
  oledCtx.strokeRect(8, 8, 496, 240);

  oledCtx.fillStyle = '#E2E8F0';
  oledCtx.font = '700 32px sans-serif';
  oledCtx.fillText(`TEG  ${fmt(v.teg, 0)} V`, 28, 62);
  oledCtx.fillText(`ARUS ${fmt(v.arus, 1)} A`, 28, 110);
  oledCtx.fillText(`DP   ${fmt(v.dp, 2)} Bar`, 28, 158);

  oledCtx.fillStyle = lv.hex;
  oledCtx.font = '800 34px sans-serif';
  oledCtx.fillText(lv.name.toUpperCase(), 28, 218);
  oledTex.needsUpdate = true;
}

const BASE_CASING = new THREE.Color('#0284C7');
const HOT_CASING = new THREE.Color('#B91C1C');
const BASE_MOTOR = new THREE.Color('#0369A1');
const HOT_MOTOR = new THREE.Color('#991B1B');

function applyPhysics() {
  if (!started) return;
  const v = state.live;
  drawOled();
  const heatRatio = Math.max(0, Math.min(1, (v.suhu - 58) / 24));
  casingMat.color.lerpColors(BASE_CASING, HOT_CASING, heatRatio);
  motorMat.color.lerpColors(BASE_MOTOR, HOT_MOTOR, heatRatio);
  casingMat.emissiveIntensity = heatRatio * 0.28;
  motorMat.emissiveIntensity = heatRatio * 0.18;
  waterMesh.scale.y = Math.max(0.08, v.tandon / 100);
  motorGroup.userData.amp = v.getar * 0.0036;
  motorGroup.userData.speed = v.debit / 150;
  if (roStatusMat) {
    roStatusMat.color.set(LEVELS[PARAMS.dp.level(v.dp)].hex);
  }
}

const tmp = new THREE.Object3D();
const pos = new THREE.Vector3();

function pathPoint(path, t, out) {
  const pts = flowPaths[path];
  const segs = pts.length - 1;
  const f = t * segs;
  const i = Math.min(Math.floor(f), segs - 1);
  return out.lerpVectors(pts[i], pts[i + 1], f - i);
}

function frame() {
  if (!visible) return;
  requestAnimationFrame(frame);
  const now = performance.now() / 1000;
  const dt = Math.min(now - last, 0.05);
  last = now;
  elapsed += dt;

  if (!state.paused) {
    const sp = motorGroup.userData.speed ?? 1;
    const amp = motorGroup.userData.amp ?? 0;
    motorGroup.position.set(Math.sin(elapsed * 52) * amp, Math.sin(elapsed * 61) * amp * 0.7, 0);
    waterMesh.rotation.y = Math.sin(elapsed * 0.9) * 0.04;
    particles.forEach((p, i) => {
      p.t = (p.t + dt * 0.18 * sp) % 1;
      pathPoint(p.path, p.t, pos);
      tmp.position.copy(pos);
      tmp.updateMatrix();
      partMesh.setMatrixAt(i, tmp.matrix);
    });
    partMesh.instanceMatrix.needsUpdate = true;
  }

  if (fly) {
    fly.k = Math.min(1, fly.k + dt * 1.8);
    const e = 1 - Math.pow(1 - fly.k, 3);
    camera.position.lerpVectors(fly.fromC, fly.toC, e);
    controls.target.lerpVectors(fly.fromT, fly.toT, e);
    if (fly.k >= 1) fly = null;
  }

  controls.update();
  renderer.render(scene, camera);
  placeMarkers();
}

function placeMarkers() {
  const wrap = simCanvasWrap;
  const w = wrap.clientWidth;
  const h = wrap.clientHeight;
  COMPS.forEach((c) => {
    pos.set(...c.anchor).project(camera);
    const m = markersEl.querySelector(`[data-id="${c.id}"]`);
    if (!m) return;
    const px = ((pos.x + 1) / 2) * w;
    const py = ((1 - pos.y) / 2) * h;
    const out = pos.z > 1 || px < 28 || px > w - 28 || py < 28 || py > h - 28;
    m.style.transform = `translate(${px}px, ${py}px) translate(-50%, -50%)`;
    m.style.visibility = out ? 'hidden' : 'visible';
  });
}

function flyTo(cam, target) {
  if (!camera) return;
  fly = { k: 0, fromC: camera.position.clone(), toC: V(cam), fromT: controls.target.clone(), toT: V(target) };
}

function zoomBy(factor) {
  if (!camera || !controls) return;
  fly = null;
  const offset = camera.position.clone().sub(controls.target);
  const nextLen = Math.max(controls.minDistance, Math.min(controls.maxDistance, offset.length() * factor));
  offset.setLength(nextLen);
  camera.position.copy(controls.target).add(offset);
  controls.update();
}

function selectItem(id, move = true) {
  if (state.mode === 'pfd') {
    state.pfdSel = id;
    renderSide();
    return;
  }
  state.sel = id;
  renderSide();
  const c = COMPS.find((x) => x.id === id);
  if (move && c) flyTo(c.cam, c.target);
}

function setMode(nextMode) {
  state.mode = nextMode === 'pfd' ? 'pfd' : '3d';
  const show3d = state.mode === '3d';
  simCanvasWrap.hidden = !show3d;
  pfdCanvasWrap.hidden = show3d;
  syncRenderLoop();
  renderSide();
}

function setScenario(sc) {
  state.sc = sc;
  state.live = { ...SCENARIOS[sc] };
  const currentComp = COMPS.find((c) => c.id === state.sel);
  if (sc === 'perhatian' && currentComp && itemLevel(currentComp) === 0) {
    state.sel = 'motor';
  }
  renderSide();
  applyPhysics();
}

function onManualSlider() {
  const arus = parseFloat(slArus.value);
  const getar = parseFloat(slGetar.value);
  const suhu = parseFloat(slSuhu.value);
  const dp = parseFloat(slDp.value);
  const ph = parseFloat(slPh.value);
  const tandon = parseInt(slTandon.value, 10);

  const debit = Math.round(Math.max(70, Math.min(165, 158 - Math.max(0, arus - 8.5) * 14 - Math.max(0, dp - 1.0) * 20 - Math.max(0, 35 - tandon) * 1.1)));
  const tekan = Number(Math.max(1.6, Math.min(3.8, 3.6 - Math.max(0, arus - 9.0) * 0.35 - Math.max(0, 35 - tandon) * 0.03)).toFixed(1));
  const teg = arus >= 11.5 ? 209 : 221;

  state.sc = 'custom';
  state.live = { arus, teg, getar, suhu, debit, tekan, dp, ph, tandon };
  renderSide();
  applyPhysics();
}

function syncRenderLoop() {
  const shouldRun3d = simViewOpen && state.mode === '3d';
  if (shouldRun3d && !started) {
    started = initScene();
    if (started) applyPhysics();
  }
  const was = visible;
  visible = shouldRun3d && started;
  if (visible && !was) {
    last = performance.now() / 1000;
    resize();
    frame();
  }
}

/* ---------- UI wiring ---------- */
list.addEventListener('click', (e) => {
  const b = e.target.closest('[data-id]');
  if (b) selectItem(b.dataset.id);
});
markersEl.addEventListener('click', (e) => {
  const b = e.target.closest('[data-id]');
  if (b) selectItem(b.dataset.id);
});
document.querySelectorAll('[data-sim-mode]').forEach((b) => {
  b.addEventListener('click', () => setMode(b.dataset.simMode));
});
document.querySelectorAll('[data-sc]').forEach((b) => {
  b.addEventListener('click', () => setScenario(b.dataset.sc));
});

const pfdSvg = $('#pfd-svg');
if (pfdSvg) {
  pfdSvg.addEventListener('click', (e) => {
    const node = e.target.closest('.pfd-node');
    if (node) selectItem(node.dataset.pfd);
  });
  pfdSvg.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      const node = e.target.closest('.pfd-node');
      if (node) {
        e.preventDefault();
        selectItem(node.dataset.pfd);
      }
    }
  });
}

[slArus, slGetar, slSuhu, slDp, slPh, slTandon].forEach((sl) => {
  sl.addEventListener('input', onManualSlider);
});
$('#slider-reset').addEventListener('click', () => setScenario('normal'));

$('#sim-zoom-in').addEventListener('click', () => zoomBy(0.8));
$('#sim-zoom-out').addEventListener('click', () => zoomBy(1.25));
$('#sim-reset').addEventListener('click', () => flyTo(HOME.cam, HOME.target));
$('#sim-pause').addEventListener('click', (e) => {
  state.paused = !state.paused;
  e.currentTarget.setAttribute('aria-pressed', String(state.paused));
  e.currentTarget.textContent = state.paused ? 'Lanjut' : 'Jeda';
  if (state.paused && motorGroup) motorGroup.position.set(0, 0, 0);
  renderPfdIndicators();
});
if (state.paused) {
  $('#sim-pause').setAttribute('aria-pressed', 'true');
  $('#sim-pause').textContent = 'Lanjut';
}

$('#sd-create-ticket').addEventListener('click', () => {
  const pool = state.mode === 'pfd' ? getPfdStages() : COMPS;
  const targetId = state.mode === 'pfd' ? state.pfdSel : state.sel;
  const c = pool.find((x) => x.id === targetId) || pool[0];
  const lv = itemLevel(c);
  const v = state.live;
  const summary = c.keys.map((k) => `${PARAMS[k].label} ${fmt(v[k], PARAMS[k].d)} ${PARAMS[k].unit}`).join(' & ');
  document.dispatchEvent(new CustomEvent('teras:create-ticket', {
    detail: { level: lv, compTitle: c.title.split(' (')[0], summary, qr: c.qr },
  }));
});

document.addEventListener('teras:view', (e) => {
  simViewOpen = Boolean(e.detail.sim);
  if (simViewOpen && e.detail.mode) {
    state.mode = e.detail.mode === 'pfd' ? 'pfd' : '3d';
    simCanvasWrap.hidden = state.mode !== '3d';
    pfdCanvasWrap.hidden = state.mode !== 'pfd';
  }
  syncRenderLoop();
  if (simViewOpen && e.detail.comp) {
    if (state.mode === '3d') selectItem(e.detail.comp, started);
  }
  renderSide();
});

renderSide();
