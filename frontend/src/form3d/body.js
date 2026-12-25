// Realistic demo body: an adult male mesh (MakeHuman base mesh, shape targets and skin weights, all CC0),
// prepared offline by tools/build-body.mjs into public/3d/body.bin, and posed each frame from the joint
// positions the animation code already computes. Each limb bone is stretched to the rig's segment length, so
// hands land exactly on the bar and feet on the floor.
import * as THREE from 'three';

export const MG = { none: 0, delt: 1, pec: 2, lat: 3, glute: 4, core: 5, arm: 6, forearm: 7, thigh: 8, calf: 9, trap: 10 };
const R = { skin: 0, shirt: 1, shorts: 2, shoe: 3, hair: 4, sole: 5, brow: 6, lip: 7, sock: 8 };
const NB = 19;
const BODY_URL = (sex) => `/3d/body-${sex}.bin?v=mh3`;
/** Skin tones offered in Settings, light → deep. */
export const SKINS = [0xe3b99a, 0xc99573, 0xb07d5b, 0x8d5d3f, 0x5e3b27];
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/* ── Data ──────────────────────────────────────────────────────────────────────── */
export function parseBody(buf) { return parse(buf); }
function parse(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x31424852) throw new Error('bad body file');
  const mlen = dv.getUint32(4, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, mlen)));
  const n = meta.n, nt = meta.tris;
  const pad4 = (b) => (b + 3) & ~3;
  let off = pad4(8 + mlen);
  const take = (Ctor, count) => { const a = new Ctor(buf, off, count); off = pad4(off + a.byteLength); return a; };
  return {
    meta, n, nt,
    pos: take(Float32Array, n * 3), idx: take(Uint16Array, nt * 3),
    si: take(Uint8Array, n * 4), sw: take(Uint8Array, n * 4),
    region: take(Uint8Array, n), mg: take(Uint8Array, n), mgw: take(Uint8Array, n), ao: take(Uint8Array, n),
    deltas: Object.fromEntries((meta.deltas || []).map((k) => [k, take(Int16Array, n * 3)])),
  };
}
const DATA = {}, PENDING = {};
// Your own body ("Me"), made from your photos: kept only on this device, never on the website.
const idb = (mode, fn) => new Promise((res, rej) => {
  const rq = indexedDB.open('replog-3d', 1);
  rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
  rq.onerror = () => rej(rq.error);
  rq.onsuccess = () => { const tx = rq.result.transaction('kv', mode); const r = fn(tx.objectStore('kv')); tx.oncomplete = () => res(r?.result); tx.onerror = () => rej(tx.error); };
});
export async function saveMyBody(buf) { parse(buf.slice(0)); await idb('readwrite', (st) => st.put(buf, 'me')); delete DATA.me; delete PENDING.me; }
export async function clearMyBody() { await idb('readwrite', (st) => st.delete('me')); delete DATA.me; delete PENDING.me; }
export async function hasMyBody() { try { return !!(await idb('readonly', (st) => st.get('me'))); } catch { return false; } }
export function loadBodyData(sex = 'm') {
  sex = sex === 'f' ? 'f' : sex === 'me' ? 'me' : 'm';
  if (DATA[sex]) return Promise.resolve(DATA[sex]);
  if (PENDING[sex]) return PENDING[sex];
  const inline = typeof window !== 'undefined' && window.REPLOG_BODY_B64?.[sex]; // single-file builds embed the meshes
  const src = sex === 'me' ? idb('readonly', (st) => st.get('me')).then((b) => { if (!b) throw new Error('no body'); return b; })
    : inline ? Promise.resolve(Uint8Array.from(atob(inline), (c) => c.charCodeAt(0)).buffer)
    : fetch(BODY_URL(sex)).then((r) => { if (!r.ok) throw new Error('body ' + r.status); return r.arrayBuffer(); });
  PENDING[sex] = src.then((b) => (DATA[sex] = parse(b))).catch((e) => { PENDING[sex] = null; if (sex === 'me') return loadBodyData('m'); throw e; });
  return PENDING[sex];
}
export const bodyReady = (sex = 'm') => !!DATA[sex];

/* ── Materials ─────────────────────────────────────────────────────────────────── */
function patchHighlight(mat, uni) {
  // Muscle id is exact per vertex; only the 0–1 glow is interpolated, so worked muscles light up as whole shapes.
  // Heat mode colours each muscle by its own value (red → amber → green) instead of one highlight colour.
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uHL: uni.uHL, uHLCol: uni.uHLCol, uHeat: uni.uHeat });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float mgroup;\nattribute float mgw;\nattribute float vrough;\nuniform float uHL[12];\nuniform float uHeat;\nvarying float vOn;\nvarying float vVal;\nvarying float vR;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = vrough;\n{ int gi = int(mgroup + 0.5); vOn = 0.0; vVal = 0.0; for (int q = 1; q < 12; q++) { if (q == gi) { vVal = uHL[q]; vOn = uHeat > 0.5 ? step(0.001, uHL[q]) * mgw : uHL[q] * mgw; } } }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uHLCol;\nuniform float uHeat;\nvarying float vOn;\nvarying float vVal;\nvarying float vR;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= vR;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float on = smoothstep(0.05, 0.95, vOn); vec3 hc = uHLCol;
          if (uHeat > 0.5) { float v = clamp(vVal, 0.0, 1.0); hc = v < 0.5 ? mix(vec3(1.0, 0.33, 0.27), vec3(1.0, 0.68, 0.2), v * 2.0) : mix(vec3(1.0, 0.68, 0.2), vec3(0.5, 0.92, 0.22), (v - 0.5) * 2.0); }
          float k = uHeat > 0.5 ? 0.85 : 0.6; diffuseColor.rgb = mix(diffuseColor.rgb, hc, on * k); totalEmissiveRadiance += hc * on * (uHeat > 0.5 ? 0.35 : 0.25); }`);
  };
  mat.customProgramCacheKey = () => 'replog-hl7';
}

/** Ponytail: a tapered tube hanging from the back of the head (points in head-bone space). */
function makeTail(pts, r0) {
  const curve = new THREE.CatmullRomCurve3(pts); const TS = 24, RS = 12;
  const g = new THREE.TubeGeometry(curve, TS, r0, RS, false); const p = g.attributes.position;
  for (let k = 0; k <= TS; k++) {
    const u = k / TS, c = curve.getPoint(u), sc = 1 - 0.7 * u * u;
    for (let j = 0; j <= RS; j++) { const i = k * (RS + 1) + j; p.setXYZ(i, c.x + (p.getX(i) - c.x) * sc, c.y + (p.getY(i) - c.y) * sc, c.z + (p.getZ(i) - c.z) * sc); }
  }
  g.computeVertexNormals(); return g;
}

/** Trainer shell lofted along the foot (heel → toe) from the outline slices measured offline. */
function makeShoe({ z0, z1, sl: raw }, upper) {
  let sl = raw.map((q) => q.slice());
  for (let pass = 0; pass < 3; pass++) sl = sl.map((q, k) => q.map((v, j) => (j === 0 ? v : 0.25 * sl[Math.max(0, k - 1)][j] + 0.5 * v + 0.25 * sl[Math.min(sl.length - 1, k + 1)][j])));
  const NS = sl.length - 1, M = 28, STEPS = 34;
  const at = (z) => { // interpolate the outline at z (clamped)
    const u = Math.min(NS, Math.max(0, ((z - z0) / (z1 - z0)) * NS)); const k = Math.min(NS - 1, Math.floor(u)), f = u - k;
    return sl[k].map((v, j) => v + (sl[k + 1][j] - v) * f);
  };
  const za = z0 - 0.012, zb = z1 + 0.016, pos = [], col = [];
  const sole = new THREE.Color(0xf0eee8), trim = upper.clone().lerp(new THREE.Color(0xffffff), 0.12);
  for (let k = 0; k <= STEPS; k++) {
    const u = k / STEPS, z = za + (zb - za) * u;
    const [, x0, x1, yt] = at(z); const t = (z - z0) / (z1 - z0);
    const cap = Math.min(1, Math.sqrt(Math.max(0.0001, Math.min(u, 1 - u)) / 0.09));
    const cx = (x0 + x1) / 2, hw = ((x1 - x0) / 2 + 0.009) * Math.sqrt(cap);
    let h = t < 0.42 ? 0.1 : Math.max(0.05, 0.1 - (t - 0.42) * 0.11);
    h = Math.max(h, Math.min(yt, 0.1) + 0.008) * (u > 0.5 ? 0.08 + 0.92 * Math.sqrt(cap) : 0.2 + 0.8 * Math.sqrt(cap));
    for (let j = 0; j < M; j++) {
      const th = (j / M) * Math.PI * 2, c = Math.cos(th), s2 = Math.sin(th);
      const ex = Math.sign(c) * Math.abs(c) ** 0.55, ey = Math.sign(s2) * Math.abs(s2) ** (s2 < 0 ? 0.35 : 0.8);
      const y = Math.max(0.001, h / 2 + (h / 2) * ey);
      pos.push(cx + hw * ex, y, z);
      const cc = y < 0.024 ? sole : y < 0.03 ? trim : upper; col.push(cc.r, cc.g, cc.b);
    }
  }
  const idx = [];
  for (let k = 0; k < STEPS; k++) for (let j = 0; j < M; j++) {
    const a = k * M + j, b = k * M + ((j + 1) % M), c = a + M, d = b + M; idx.push(a, b, c, b, d, c);
  }
  const capC = (k, flip) => { const ci = pos.length / 3; let cx = 0, cy = 0, cz = 0; for (let j = 0; j < M; j++) { cx += pos[(k * M + j) * 3]; cy += pos[(k * M + j) * 3 + 1]; cz += pos[(k * M + j) * 3 + 2]; } pos.push(cx / M, cy / M, cz / M + (flip ? 0.004 : -0.004)); { let r = 0, g2 = 0, b2 = 0; for (let j = 0; j < M; j++) { const q = (k * M + j) * 3; r += col[q]; g2 += col[q + 1]; b2 += col[q + 2]; } col.push(r / M, g2 / M, b2 / M); } for (let j = 0; j < M; j++) { const a = k * M + j, b = k * M + ((j + 1) % M); if (flip) idx.push(b, a, ci); else idx.push(a, b, ci); } };
  capC(0, false); capC(STEPS, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Body types offered in Settings, as amounts of the stored build deltas. */
export const BUILDS = { slim: { slim: 0.85, muscle: -0.2 }, average: { muscle: -0.45 }, athletic: {}, muscular: { muscle: 0.9 }, heavy: { heavy: 0.75, muscle: -0.3 } };

export function createBody(scene, G, opts = {}) {
  const { skinTone = 0xb98463, shirt = 0x2c3e50, shorts = 0x1c1d22, shoe = 0x343943, build = 'athletic', top = 'tee', bottom = 'shorts', ghost = false } = opts;
  const { n, meta } = G;
  const hair = opts.hair || (meta.sex === 'f' ? 'bun' : 'short');
  const geo = new THREE.BufferGeometry();
  const P = new Float32Array(G.pos);
  for (const [k, w] of Object.entries((typeof build === 'string' ? BUILDS[build] : build) || {})) { const d = G.deltas[k]; if (!d || !w) continue; for (let i = 0; i < n * 3; i++) P[i] += (d[i] / 10000) * w; }
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  // Bare feet stay inside the shoes, so their triangles are dropped.
  const keep = []; const ps = G.pos;
  for (let t = 0; t < G.idx.length; t += 3) { const a = G.idx[t], b = G.idx[t + 1], c = G.idx[t + 2]; if (ps[a * 3 + 1] < 0.075 && ps[b * 3 + 1] < 0.075 && ps[c * 3 + 1] < 0.075) continue; keep.push(a, b, c); }
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(keep), 1));
  geo.computeVertexNormals();
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Uint16Array.from(G.si), 4));
  const sw = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) sw[i] = G.sw[i] / 255;
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  geo.setAttribute('mgroup', new THREE.BufferAttribute(Float32Array.from(G.mg), 1));
  const mgw = new Float32Array(n); for (let i = 0; i < n; i++) mgw[i] = G.mgw[i] / 255;
  geo.setAttribute('mgw', new THREE.BufferAttribute(mgw, 1));

  // Paint: clothing, hair and lips per vertex, softened along the mesh so edges read as clean lines.
  const skin = new THREE.Color(skinTone);
  const pal = {
    [R.skin]: [skin, 0.6], [R.shirt]: [new THREE.Color(shirt), 0.92], [R.shorts]: [new THREE.Color(shorts), 0.82],
    [R.shoe]: [new THREE.Color(0xe6e4de), 0.95], [R.hair]: [new THREE.Color(0x17120f), 0.95], [R.sole]: [new THREE.Color(0xe6e4de), 0.95], [R.sock]: [new THREE.Color(0xe6e4de), 0.95],
    [R.brow]: [new THREE.Color(0x2a1d16), 0.95], [R.lip]: [skin.clone().lerp(new THREE.Color(0x8a4a44), 0.35), 0.5],
  };
  if (bottom === 'joggers') pal[R.shorts] = [new THREE.Color(0x3a3d45), 0.96];
  if (bottom === 'leggings') pal[R.shorts] = [new THREE.Color(0x15151a), 0.5];
  if (hair === 'curly') pal[R.hair] = [new THREE.Color(0x0f0b09), 0.95];
  if (hair === 'buzz') pal[R.hair] = [skin.clone().lerp(new THREE.Color(0x17120f), 0.55), 0.85];
  if (hair === 'bald') pal[R.hair] = [skin.clone().multiplyScalar(0.97), 0.55];
  // Clothing styles: re-cut the shirt and shorts along the bind skeleton.
  const SG = meta.segs.map((a) => [new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(a[3], a[4], a[5])]);
  const gripP = meta.grip.map((a) => new THREE.Vector3(...a));
  const tOn = (p, a, b) => { const ab = b.clone().sub(a); return p.clone().sub(a).dot(ab) / ab.lengthSq(); };
  const shX = Math.abs(SG[7][0].x), shY = SG[7][0].y, vp = new THREE.Vector3();
  const beard = opts.beard || 'none';
  // Mouth: found from the face profile (nose tip = most forward point between eye level and 12 cm below; lips just under it).
  let MO = null;
  { const ey = (meta.eyes[0][1] + meta.eyes[1][1]) / 2; let tip = null;
    for (let i = 0; i < n; i++) { const x = G.pos[i * 3], y = G.pos[i * 3 + 1], z = G.pos[i * 3 + 2]; if (Math.abs(x) < 0.008 && y < ey - 0.01 && y > ey - 0.12 && (!tip || z > tip[2])) tip = [x, y, z]; }
    if (tip) MO = new THREE.Vector3(0, tip[1] - 0.027, tip[2] - 0.012); }
  const beardCol = skin.clone().lerp(new THREE.Color(0x120d0a), beard === 'beard' ? 0.78 : 0.42);
  pal[9] = [beardCol, 0.92];
  const isBeard = (p, b) => {
    if (!MO || beard === 'none' || (b !== 4 && b !== 3)) return false;
    const dx = Math.abs(p.x - MO.x), dy = p.y - MO.y, front = p.z > MO.z - 0.075;
    if (dx < 0.027 && dy > 0.005 && dy < 0.015 && p.z > MO.z - 0.012) return true;               // moustache
    if (dy < -0.008 && dy > -0.075 && front && dx < 0.05) return true;                           // chin and under the jaw
    return dy < -0.002 && dy > -0.05 && dx >= 0.05 && dx < 0.066 && p.z > MO.z - 0.06;          // along the jawline
  };
  const regionOf = (i) => {
    let r = G.region[i];
    if (MO && (r === R.lip || r === R.skin) && G.si[i * 4] === 4) { // lips sit around the mouth line
      vp.set(G.pos[i * 3], G.pos[i * 3 + 1], G.pos[i * 3 + 2]);
      r = Math.abs(vp.y - MO.y) < 0.0085 && Math.abs(vp.x) < 0.026 - Math.abs(vp.y - MO.y) && vp.z > MO.z - 0.014 ? R.lip : R.skin;
      if (r === R.skin && G.region[i] !== R.skin && G.region[i] !== R.lip) r = G.region[i];
    }
    if (r === R.skin && beard !== 'none') { vp.set(G.pos[i * 3], G.pos[i * 3 + 1], G.pos[i * 3 + 2]); if (isBeard(vp, G.si[i * 4])) return 9; } if (r !== R.skin && r !== R.shirt && r !== R.shorts) return r;
    const b = G.si[i * 4]; if (b === 3 || b === 4 || b >= 17) return r;
    vp.set(G.pos[i * 3], G.pos[i * 3 + 1], G.pos[i * 3 + 2]); const sd = vp.x > 0 ? 0 : 1;
    if (top === 'long') { if (b === 7 || b === 8) return R.shirt; if ((b === 9 || b === 10) && tOn(vp, SG[9 + sd][0], gripP[sd]) < 0.64) return R.shirt; }
    if (top === 'none' && r === R.shirt) return R.skin;
    if (top === 'tank' && r === R.shirt) { if (b >= 5 && b <= 8) return R.skin; if (b <= 2 && Math.abs(vp.x) > shX * 0.66 && vp.y > shY - 0.14) return R.skin; }
    if (bottom !== 'shorts') { if (b === 13 || b === 14) return R.shorts; if ((b === 15 || b === 16) && tOn(vp, SG[15 + sd][0], SG[15 + sd][1]) < 0.86) return R.shorts; }
    return r;
  };
  const col = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const [c, r] = pal[regionOf(i)] || pal[R.skin]; col[i * 4] = c.r; col[i * 4 + 1] = c.g; col[i * 4 + 2] = c.b; col[i * 4 + 3] = r; }
  const idx = G.idx;
  {
    const acc = new Float32Array(n * 4), cnt = new Uint16Array(n);
    for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) {
      const a2 = idx[t + e], b2 = idx[t + ((e + 1) % 3)];
      for (let k = 0; k < 4; k++) { acc[a2 * 4 + k] += col[b2 * 4 + k]; acc[b2 * 4 + k] += col[a2 * 4 + k]; }
      cnt[a2]++; cnt[b2]++;
    }
    for (let i = 0; i < n; i++) { const c2 = cnt[i]; if (!c2) continue; for (let k = 0; k < 4; k++) col[i * 4 + k] = (col[i * 4 + k] * c2 + acc[i * 4 + k]) / (c2 * 2); }
  }
  const rgb = new Float32Array(n * 3), rough = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const occ = 0.35 + 0.65 * (G.ao[i] / 255);
    rgb[i * 3] = col[i * 4] * occ; rgb[i * 3 + 1] = col[i * 4 + 1] * occ; rgb[i * 3 + 2] = col[i * 4 + 2] * occ; rough[i] = col[i * 4 + 3];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  geo.setAttribute('vrough', new THREE.BufferAttribute(rough, 1));
  geo.computeBoundingSphere();

  const uni = { uHL: { value: new Array(12).fill(0) }, uHLCol: { value: new THREE.Color(0xc8ff2e) }, uHeat: { value: 0 } };
  // The ghost (start position) is a faint, see-through copy with no highlight.
  const ghostMat = ghost ? new THREE.MeshStandardMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.2, depthWrite: false, roughness: 0.6 }) : null;
  const mat = ghostMat || new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 1, metalness: 0, sheen: 0.35, sheenRoughness: 0.7, sheenColor: new THREE.Color(0x9a7f70), envMapIntensity: 0.75 });
  if (!ghost) patchHighlight(mat, uni);

  /* ── Bind skeleton ── */
  const S = meta.segs.map((a) => [v3(a[0], a[1], a[2]), v3(a[3], a[4], a[5])]);
  const gripB = meta.grip.map((a) => v3(...a));
  const P0 = S[0][0].clone().add(v3(0, 0.04, 0));            // the rig's pelvis point sits 4 cm above the hip joints
  const N0 = S[3][0];
  const SPB = N0.y - P0.y;                                   // bind pelvis → neck
  const rel = (p) => p.clone().sub(P0);                       // bind point in body coordinates (x left, y up, z front)
  const bindJ = {
    F: { s: v3(0, 1, 0), f: v3(0, 0, 1), r: v3(1, 0, 0), at: (x, y, z) => P0.clone().add(v3(x, y, z)) },
    head: v3(0, 1, 0),
    sh: [S[7][0], S[8][0]], el: [S[9][0], S[10][0]], gr: gripB,
    hip: [S[13][0], S[14][0]], kn: [S[15][0], S[16][0]], an: [S[17][0], S[18][0]],
    toe: [v3(0, 0, 1), v3(0, 0, 1)], ePole: [v3(0, 0, 1), v3(0, 0, 1)], kPole: [v3(0, 0, 1), v3(0, 0, 1)],
  };
  const torsoOff = [0, 1, 2].map((i) => rel(S[i][0]));
  const neckOff = rel(N0), clavOff = [rel(S[5][0]), rel(S[6][0])];
  const headOff = S[4][0].clone().sub(N0);                    // in the neck bone's bind frame (identity basis)
  const L = (i) => S[i][0].distanceTo(S[i][1]);
  const bindLen = {
    ua: [L(7), L(8)], fa: [S[9][0].distanceTo(gripB[0]), S[10][0].distanceTo(gripB[1])],
    th: [L(13), L(14)], sn: [L(15), L(16)], cl: [L(5), L(6)],
  };

  const root = new THREE.Group(); scene.add(root);
  const bones = Array.from({ length: NB }, () => { const b = new THREE.Bone(); root.add(b); return b; });
  const tmpM = new THREE.Matrix4();
  const setBone = (b, start, ydir, zhint, sy = 1) => {
    const Y = ydir.clone().normalize(); let Z = zhint.clone().sub(Y.clone().multiplyScalar(zhint.dot(Y)));
    if (Z.lengthSq() < 1e-8) Z = Math.abs(Y.y) < 0.9 ? v3(0, 1, 0).cross(Y) : v3(1, 0, 0).cross(Y);
    Z.normalize(); const X = new THREE.Vector3().crossVectors(Y, Z);
    tmpM.makeBasis(X, Y, Z); b.quaternion.setFromRotationMatrix(tmpM); b.position.copy(start); b.scale.set(1, sy, 1);
  };
  const qT = new THREE.Quaternion(); const kLocal = [null, null];
  const pj = (a, b) => b.clone().sub(a);
  const perp = (v, axis) => v.clone().sub(axis.clone().multiplyScalar(v.dot(axis)));

  /** Place every bone from rig joints. `bind` = true while building the rest pose (no stretching). */
  function place(J, bind) {
    const F = J.F, s = F.s, f = F.f;
    const ks = bind ? 1 : 0.52 / SPB;
    const hd = (J.head || s).clone().normalize();
    for (let i = 0; i < 3; i++) setBone(bones[i], F.at(torsoOff[i].x, torsoOff[i].y * ks, torsoOff[i].z), s, f, ks);
    const br = J.breath || 0; // chest rises and widens slightly on the in-breath
    bones[2].scale.set(1 + 0.025 * br, ks, 1 + 0.045 * br); bones[1].scale.set(1 + 0.01 * br, ks, 1 + 0.02 * br);
    const neckP = F.at(neckOff.x, neckOff.y * ks, neckOff.z);
    setBone(bones[3], neckP, s.clone().lerp(hd, 0.5).normalize(), f);
    const headP = neckP.clone().add(headOff.clone().applyQuaternion(bones[3].quaternion));
    setBone(bones[4], headP, hd, f);
    for (let i = 0; i < 2; i++) {
      const cs = F.at(clavOff[i].x, clavOff[i].y * ks, clavOff[i].z);
      setBone(bones[5 + i], cs, pj(cs, J.sh[i]), f, bind ? 1 : cs.distanceTo(J.sh[i]) / bindLen.cl[i]);
      // Arm: the elbow hinge axis keeps the twist stable whether the arm is bent or straight.
      const u = pj(J.sh[i], J.el[i]).normalize(), w = pj(J.el[i], J.gr[i]).normalize();
      const fold = perp(w, u); const pole = perp(J.ePole[i].clone().normalize(), u).negate();
      const fa = Math.min(1, fold.length() / 0.15);
      const zu = (fa > 0 ? fold.clone().normalize().multiplyScalar(fa) : v3()).addScaledVector(pole.lengthSq() > 1e-8 ? pole.normalize() : f, 1 - fa);
      setBone(bones[7 + i], J.sh[i], u, zu.lengthSq() > 1e-8 ? zu : f, bind ? 1 : J.sh[i].distanceTo(J.el[i]) / bindLen.ua[i]);
      const hinge = new THREE.Vector3().crossVectors(u, perp(zu, u).normalize());
      const zf = new THREE.Vector3().crossVectors(hinge, w);
      const kf = bind ? 1 : J.el[i].distanceTo(J.gr[i]) / bindLen.fa[i];
      setBone(bones[9 + i], J.el[i], w, zf, kf);
      setBone(bones[11 + i], J.el[i], w, zf, kf); // hand rides with the forearm (grip point fixed)
      // Forearm twist: turn the hand so the knuckles run along the bar or handle it holds.
      const gd = !bind && J.gripDir?.[i];
      if (gd && kLocal[i]) {
        const tg = perp(gd.clone().normalize(), w); const kp = perp(kLocal[i].clone().applyQuaternion(bones[11 + i].quaternion), w);
        if (tg.lengthSq() > 1e-4 && kp.lengthSq() > 1e-4) {
          tg.normalize(); kp.normalize();
          let a = Math.atan2(new THREE.Vector3().crossVectors(kp, tg).dot(w), kp.dot(tg));
          if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI;
          a = Math.max(-1.4, Math.min(1.4, a));
          bones[11 + i].quaternion.premultiply(qT.setFromAxisAngle(w, a));
          bones[9 + i].quaternion.premultiply(qT.setFromAxisAngle(w, a * 0.5));
        }
      }
      // Leg: same idea, with the knee hinge.
      const t = pj(J.hip[i], J.kn[i]).normalize(), shv = pj(J.kn[i], J.an[i]).normalize();
      const kfo = perp(shv, t).negate(); const kp = perp(J.kPole[i].clone().normalize(), t);
      const ka = Math.min(1, kfo.length() / 0.15);
      const zt = (ka > 0 ? kfo.clone().normalize().multiplyScalar(ka) : v3()).addScaledVector(kp.lengthSq() > 1e-8 ? kp.normalize() : f, 1 - ka);
      setBone(bones[13 + i], J.hip[i], t, zt.lengthSq() > 1e-8 ? zt : f, bind ? 1 : J.hip[i].distanceTo(J.kn[i]) / bindLen.th[i]);
      const kh = new THREE.Vector3().crossVectors(t, perp(zt, t).normalize());
      setBone(bones[15 + i], J.kn[i], shv, new THREE.Vector3().crossVectors(kh, shv), bind ? 1 : J.kn[i].distanceTo(J.an[i]) / bindLen.sn[i]);
      const toe = (J.toe[i] || f).clone().normalize(); const upv = shv.clone().negate();
      const fdir = perp(toe, upv).lengthSq() > 1e-4 ? perp(toe, upv).normalize().addScaledVector(upv, -0.28) : toe;
      setBone(bones[17 + i], J.an[i], fdir, upv);
    }
    root.updateMatrixWorld(true);
  }
  root.parent?.updateMatrixWorld(true); // the parent group may be scaled (shorter person)
  place(bindJ, true);
  if (meta.knuckles) for (let i = 0; i < 2; i++) kLocal[i] = new THREE.Vector3(...meta.knuckles[i]).applyQuaternion(bones[11 + i].quaternion.clone().invert());
  const skeleton = new THREE.Skeleton(bones);
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.castShadow = !ghost; mesh.receiveShadow = !ghost; mesh.frustumCulled = false; if (ghost) mesh.renderOrder = 2;
  root.add(mesh); mesh.updateMatrixWorld(true); mesh.bind(skeleton, mesh.matrixWorld.clone());

  // Curly hair: a lumpy shell over the scalp that moves with the head.
  let hairShell = null;
  if (hair === 'curly' && !ghost) {
    const tri = [], map = new Map(), hp2 = [], hs = [], hw2 = [];
    const nrm = geo.attributes.normal;
    const noise = (x, y, z) => Math.sin(x * 97 + Math.sin(z * 61) * 2) * Math.sin(y * 83 + Math.cos(x * 71) * 2) * Math.sin(z * 89 + y * 13);
    for (let t = 0; t < G.idx.length; t += 3) {
      const v = [G.idx[t], G.idx[t + 1], G.idx[t + 2]]; if (!v.every((k) => G.region[k] === R.hair)) continue;
      for (const k of v) {
        if (!map.has(k)) {
          map.set(k, hp2.length / 3); const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2];
          const up = Math.max(0, nrm.getY(k)); const off = 0.018 + 0.016 * up + 0.012 * noise(x, y, z);
          hp2.push(x + nrm.getX(k) * off, y + nrm.getY(k) * off, z + nrm.getZ(k) * off);
          for (let j = 0; j < 4; j++) { hs.push(G.si[k * 4 + j]); hw2.push(G.sw[k * 4 + j] / 255); }
        }
        tri.push(map.get(k));
      }
    }
    if (tri.length) {
      const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hp2, 3)); hg.setIndex(tri);
      hg.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(hs, 4)); hg.setAttribute('skinWeight', new THREE.Float32BufferAttribute(hw2, 4)); hg.computeVertexNormals();
      hairShell = new THREE.SkinnedMesh(hg, new THREE.MeshPhysicalMaterial({ color: 0x120e0b, roughness: 0.85, sheen: 0.7, sheenColor: new THREE.Color(0x4a3a30), sheenRoughness: 0.45, side: THREE.DoubleSide }));
      hairShell.castShadow = true; hairShell.frustumCulled = false; root.add(hairShell); hairShell.bind(skeleton, mesh.matrixWorld.clone());
    }
  }

  // Eyes ride on the head bone.
  const headB = bones[4];
  const scleraM = new THREE.MeshPhysicalMaterial({ color: 0xe9e4dc, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 });
  const irisM = new THREE.MeshPhysicalMaterial({ color: 0x3a2618, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 });
  const pupilM = new THREE.MeshBasicMaterial({ color: 0x050403 });
  const eyeG = new THREE.SphereGeometry(1, 24, 16);
  const toHead = (p) => p.clone().applyMatrix4(headB.matrix.clone().invert()); // bones sit directly under the body root
  for (const e of ghost ? [] : meta.eyes) {
    const c = v3(...e), r = meta.eyeR;
    const sc = new THREE.Mesh(eyeG, scleraM); sc.position.copy(toHead(c)); sc.scale.setScalar(r); headB.add(sc);
    const ir = new THREE.Mesh(eyeG, irisM); ir.position.copy(toHead(c.clone().add(v3(0, 0, r * 0.78)))); ir.scale.set(r * 0.5, r * 0.5, r * 0.28); headB.add(ir);
    const pu = new THREE.Mesh(eyeG, pupilM); pu.position.copy(toHead(c.clone().add(v3(0, 0, r * 0.9)))); pu.scale.set(r * 0.2, r * 0.2, r * 0.14); headB.add(pu);
  }

  // Hair: bun, ponytail or long tail tied back, riding on the head bone.
  const hairM = ghostMat || new THREE.MeshPhysicalMaterial({ color: 0x1d1612, roughness: 0.75, sheen: 0.6, sheenColor: new THREE.Color(0x5a4a40), sheenRoughness: 0.5 });
  const tieM = ghostMat || new THREE.MeshStandardMaterial({ color: 0x2c3e50, roughness: 0.6 });
  const extraGeo = [];
  const ec = v3(0, (meta.eyes[0][1] + meta.eyes[1][1]) / 2, (meta.eyes[0][2] + meta.eyes[1][2]) / 2);
  const hp = (x, y, z) => toHead(ec.clone().add(v3(x, y, z)));
  const addHair = (geo2, m2, pos, sc) => { extraGeo.push(geo2); const o = new THREE.Mesh(geo2, m2); if (pos) o.position.copy(pos); if (sc) o.scale.set(...sc); o.castShadow = !ghost; headB.add(o); return o; };
  if (hair === 'bun') {
    addHair(new THREE.SphereGeometry(1, 24, 16), hairM, hp(0, 0.055, -0.175), [0.05, 0.045, 0.042]);
    addHair(new THREE.TorusGeometry(0.03, 0.008, 8, 20), tieM, hp(0, 0.05, -0.14)).rotation.x = 0.5;
  } else if (hair === 'pony' || hair === 'long') {
    const L = hair === 'long' ? 1.7 : 1;
    const pts = [hp(0, 0.045, -0.13), hp(0, 0.03, -0.175), hp(0, -0.04 * L, -0.195), hp(0, -0.11 * L, -0.18), hp(0, -0.17 * L, -0.16)];
    addHair(makeTail(pts, hair === 'long' ? 0.03 : 0.024), hairM);
    addHair(new THREE.TorusGeometry(0.022, 0.007, 8, 20), tieM, hp(0, 0.04, -0.145)).rotation.x = 0.9;
  }

  // Trainers: a lofted shell around each foot's outline, riding on the foot bone.
  const shoeMat = ghostMat || new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, vertexColors: true, roughness: 0.6, sheen: 0.4, sheenColor: new THREE.Color(0x888888), envMapIntensity: 0.8 });
  const shoeGeos = meta.shoes.map((sh, i) => {
    const g = makeShoe(sh, new THREE.Color(shoe));
    g.applyMatrix4(bones[17 + i].matrix.clone().invert());
    const m = new THREE.Mesh(g, shoeMat); m.castShadow = !ghost; m.receiveShadow = !ghost; bones[17 + i].add(m);
    return g;
  });

  /**
   * Pose from the rig's joints.
   * J: { F (frame), head (dir), sh[2], el[2], gr[2] (grip point), hip[2], kn[2], an[2], toe[2] (dir), ePole[2], kPole[2] }
   */
  const pose = (J) => place(J, false);

  return {
    mesh, root, pose,
    highlight(keys, color = 0xc8ff2e) { uni.uHeat.value = 0; uni.uHLCol.value.set(color); const a = uni.uHL.value; a.fill(0); for (const k of keys || []) { const m = MG[k]; if (m) a[m] = 1; } },
    /** Heat map: { delt: 0..1, … }; 0 or missing = no colour. */
    heat(map) { uni.uHeat.value = 1; const a = uni.uHL.value; a.fill(0); for (const [k, v] of Object.entries(map || {})) { const m = MG[k]; if (m) a[m] = Math.max(0.001, Math.min(1, v)); } },
    dispose() { geo.dispose(); mat.dispose(); if (hairShell) { hairShell.geometry.dispose(); hairShell.material.dispose(); } shoeMat.dispose(); hairM.dispose(); tieM.dispose(); shoeGeos.forEach((g) => g.dispose()); extraGeo.forEach((g) => g.dispose()); scleraM.dispose(); irisM.dispose(); pupilM.dispose(); eyeG.dispose(); scene.remove(root); },
    stats: { verts: n, tris: G.nt },
  };
}
