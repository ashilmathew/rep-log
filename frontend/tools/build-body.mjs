// Builds public/3d/body.bin: a realistic adult male body for the 3D exercise demos, from MakeHuman's
// CC0 base mesh, CC0 macro shape targets and CC0 skin weights (https://github.com/makehumancommunity/makehuman).
// Run: node tools/build-body.mjs /path/to/makehuman/makehuman/data
import fs from 'fs';
import path from 'path';

const DATA = process.argv[2] || '/tmp/mh/mh/makehuman/data';
const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname), process.env.OUT_NAME || `../public/3d/body-${process.env.SEX === 'f' ? 'f' : 'm'}.bin`);

/* ── Shape: young adult male, athletic, lean ──────────────────────────────────── */
const SEX = process.env.SEX === 'f' ? 'f' : 'm';
const VAR = process.env.VAR || '';
const g0 = SEX === 'm' ? 'male' : 'female';
const VARS = {
  muscle: { [`universal-${g0}-young-maxmuscle-averageweight`]: 1 },
  slim: { [`universal-${g0}-young-averagemuscle-minweight`]: 1 },
  heavy: { [`universal-${g0}-young-averagemuscle-maxweight`]: 1 },
};
const SHAPE = SEX === 'm' ? {
  'macrodetails/universal-male-young-averagemuscle-averageweight.target': 0.35,
  'macrodetails/universal-male-young-maxmuscle-averageweight.target': 0.35,
  'macrodetails/universal-male-young-averagemuscle-minweight.target': 0.15,
  'macrodetails/universal-male-young-maxmuscle-minweight.target': 0.15,
  'macrodetails/caucasian-male-young.target': 0.4,
  'macrodetails/asian-male-young.target': 0.35,
  'macrodetails/african-male-young.target': 0.25,
  'macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions.target': 0.6,
} : {
  'macrodetails/universal-female-young-averagemuscle-averageweight.target': 0.45,
  'macrodetails/universal-female-young-maxmuscle-averageweight.target': 0.2,
  'macrodetails/universal-female-young-averagemuscle-minweight.target': 0.25,
  'macrodetails/universal-female-young-maxmuscle-minweight.target': 0.1,
  'macrodetails/caucasian-female-young.target': 0.4,
  'macrodetails/asian-female-young.target': 0.35,
  'macrodetails/african-female-young.target': 0.25,
  'macrodetails/proportions/female-young-averagemuscle-averageweight-idealproportions.target': 0.6,
};

/* ── Read the mesh ────────────────────────────────────────────────────────────── */
const obj = fs.readFileSync(path.join(DATA, '3dobjs/base.obj'), 'utf8').split('\n');
const V = []; const faces = []; const groups = {}; let g = '';
for (const line of obj) {
  if (line.startsWith('v ')) { const [, x, y, z] = line.split(/\s+/); V.push([+x, +y, +z]); }
  else if (line.startsWith('g ')) g = line.slice(2).trim();
  else if (line.startsWith('f ')) {
    const ix = line.slice(2).trim().split(/\s+/).map((t) => parseInt(t, 10) - 1);
    (groups[g] ||= []).push(ix); if (g === 'body') faces.push(ix);
  }
}
console.log('verts', V.length, 'body faces', faces.length);

/* ── Apply targets ────────────────────────────────────────────────────────────── */
if (process.env.SHAPE_FILE) { // a fitted body (e.g. from photos): keep ethnicity and proportions, replace the build
  for (const k of Object.keys(SHAPE)) if (k.includes('/universal-')) delete SHAPE[k];
  Object.assign(SHAPE, JSON.parse(fs.readFileSync(process.env.SHAPE_FILE, 'utf8')));
}
if (VAR) { // swap the build part of the shape, keep ethnicity and proportions
  for (const k of Object.keys(SHAPE)) if (k.includes('/universal-')) delete SHAPE[k];
  for (const [k, w] of Object.entries(VARS[VAR])) SHAPE[`macrodetails/${k}.target`] = w;
}
let applied = 0;
for (const [f, w] of Object.entries(SHAPE)) {
  const p = path.join(DATA, 'targets', f);
  if (!fs.existsSync(p)) { console.warn('missing target', f); continue; }
  for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
    if (!line || line[0] === '#') continue;
    const [i, dx, dy, dz] = line.trim().split(/\s+/).map(Number);
    if (Number.isFinite(i) && V[i]) { V[i][0] += dx * w; V[i][1] += dy * w; V[i][2] += dz * w; }
  }
  applied++;
}
console.log('targets applied', applied);

/* ── Joints (centroids of joint helper groups) ────────────────────────────────── */
const skel = JSON.parse(fs.readFileSync(path.join(DATA, 'rigs/default.mhskel'), 'utf8'));
const cen = (ids) => { const c = [0, 0, 0]; for (const i of ids) { c[0] += V[i][0]; c[1] += V[i][1]; c[2] += V[i][2]; } return c.map((x) => x / ids.length); };
const J = {}; for (const [k, ids] of Object.entries(skel.joints)) J[k] = cen(ids);
const head = (b) => J[`${b}____head`], tail = (b) => J[`${b}____tail`];
const grpC = (name) => cen([...new Set(groups[name].flat())]);

/* ── Units, orientation, ground ───────────────────────────────────────────────── */
// MakeHuman units are decimetres. Figure faces +z; its left (.L) should be +x.
const sh = head('upperarm01.L');
const flipX = sh[0] < 0 ? -1 : 1;
const eyeL = grpC('joint-l-eye'), earish = head('head');
const flipZ = eyeL[2] < earish[2] ? -1 : 1;
let minY = Infinity; const bodyIdx = [...new Set(faces.flat())].sort((a, b) => a - b);
for (const i of bodyIdx) minY = Math.min(minY, V[i][1]);
// Uniform scale so hip → ankle matches the rig (0.88 m).
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const legLen = (len(head('upperleg01.L'), head('lowerleg01.L')) + len(head('lowerleg01.L'), head('foot.L'))) / 1;
const S = 0.88 / legLen;
console.log('leg (dm)', legLen.toFixed(2), 'scale', S.toFixed(4), 'flipX', flipX, 'flipZ', flipZ);
const tf = (p) => [p[0] * S * flipX, (p[1] - minY) * S, p[2] * S * flipZ];

/* ── Body vertices only ───────────────────────────────────────────────────────── */
const remap = new Map(); bodyIdx.forEach((v, k) => remap.set(v, k));
const n = bodyIdx.length;
const P = new Float64Array(n * 3);
bodyIdx.forEach((v, k) => { const q = tf(V[v]); P[k * 3] = q[0]; P[k * 3 + 1] = q[1]; P[k * 3 + 2] = q[2]; });
const tris = [];
for (const f of faces) {
  const q = f.map((i) => remap.get(i));
  const tri = (a, b, c) => (flipX * flipZ < 0 ? tris.push(a, c, b) : tris.push(a, b, c));
  tri(q[0], q[1], q[2]); if (q.length === 4) tri(q[0], q[2], q[3]);
}
const JT = {}; for (const k of Object.keys(J)) JT[k] = tf(J[k]);
const H = (b) => JT[`${b}____head`], T = (b) => JT[`${b}____tail`];
const side = (b, s) => `${b}.${s === 0 ? 'L' : 'R'}`; // with flipX applied, .L is the figure's left (+x)

/* ── Skin weights: MakeHuman's 163 bones → the demo rig's 19 ──────────────────── */
const mhw = JSON.parse(fs.readFileSync(path.join(DATA, 'rigs/default_weights.mhw'), 'utf8')).weights;
function mapBone(b) {
  const s = b.endsWith('.L') ? 0 : b.endsWith('.R') ? 1 : 0;
  if (/^(root|spine05|pelvis)/.test(b)) return 0;
  if (/^(spine04|spine03)/.test(b)) return 1;
  if (/^(spine02|spine01|breast)/.test(b)) return 2;
  if (/^neck/.test(b)) return 3;
  if (/^(clavicle|shoulder01)/.test(b)) return 5 + s;
  if (/^upperarm/.test(b)) return 7 + s;
  if (/^lowerarm/.test(b)) return 9 + s;
  if (/^(wrist|metacarpal|finger)/.test(b)) return 11 + s;
  if (/^upperleg/.test(b)) return 13 + s;
  if (/^lowerleg/.test(b)) return 15 + s;
  if (/^(foot|toe)/.test(b)) return 17 + s;
  return 4; // head, jaw, eyes, face muscles, tongue
}
const W = Array.from({ length: n }, () => new Float64Array(19));
const fingerW = {}; // MakeHuman finger bone weights, for curling the fingers into a grip
for (const [b, list] of Object.entries(mhw)) {
  const mb = mapBone(b);
  for (const [vi, w] of list) {
    const k = remap.get(vi); if (k === undefined) continue;
    W[k][mb] += w;
    if (/^finger/.test(b)) (fingerW[b] ||= new Map()).set(k, w);
  }
}

/* ── Curl fingers into a loose grip ───────────────────────────────────────────── */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nz = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
function rotAbout(p, o, axis, ang) { // Rodrigues
  const v = sub(p, o), c = Math.cos(ang), s = Math.sin(ang);
  return add(o, add(add(mul(v, c), mul(cross(axis, v), s)), mul(axis, dot(axis, v) * (1 - c))));
}
const GRIP = { 2: [1.4, 1.65, 1.0], 3: [1.45, 1.7, 1.05], 4: [1.45, 1.7, 1.05], 5: [1.4, 1.65, 1.0] };
const palmNormal = [];
for (let s2 = 0; s2 < 2; s2++) {
  const L = (b) => side(b, s2);
  const k = nz(sub(H(L('finger5-1')), H(L('finger2-1'))));                    // across the knuckles, index → pinky
  const d = nz(sub(T(L('finger3-1')), H(L('finger3-1'))));                     // along the middle finger
  // Palm side: the thumb tip sits toward the palm.
  let pn = nz(cross(d, k));
  const thumb = sub(T(L('finger1-3')), H(L('metacarpal2')));
  if (dot(thumb, pn) < 0) pn = mul(pn, -1);
  palmNormal[s2] = pn;
  // Rotation axis so fingertips curl toward the palm.
  let axis = nz(cross(d, pn)); // rotating d about axis by +θ moves it toward pn when axis = d × pn
  for (const f of [2, 3, 4, 5]) {
    const chain = [1, 2, 3].map((j) => L(`finger${f}-${j}`));
    const angs = GRIP[f];
    for (let i = 0; i < n; i++) {
      let p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; let moved = false; let q = p.slice();
      // Blend: each finger bone's weight moves the vertex by that bone's cumulative transform.
      let acc = [0, 0, 0], wsum = 0;
      for (let j = 0; j < 3; j++) {
        const w = fingerW[chain[j]]?.get(i); if (!w) continue;
        let r = p.slice();
        for (let jj = j; jj >= 0; jj--) r = rotAbout(r, H(chain[jj]), axis, angs[jj]);
        acc = add(acc, mul(r, w)); wsum += w; moved = true;
      }
      if (!moved) continue;
      q = add(acc, mul(p, Math.max(0, 1 - wsum)));
      if (wsum > 1) q = mul(acc, 1 / wsum);
      P[i * 3] = q[0]; P[i * 3 + 1] = q[1]; P[i * 3 + 2] = q[2];
    }
  }
  // Thumb wraps a little over the grip.
  const tchain = [1, 2, 3].map((j) => L(`finger1-${j}`));
  const taxis = nz(cross(nz(sub(T(tchain[0]), H(tchain[0]))), pn));
  for (let i = 0; i < n; i++) {
    let acc = [0, 0, 0], wsum = 0; const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
    for (let j = 0; j < 3; j++) { const w = fingerW[tchain[j]]?.get(i); if (!w) continue; let r = p.slice(); for (let jj = j; jj >= 0; jj--) r = rotAbout(r, H(tchain[jj]), taxis, [0.45, 0.6, 0.5][jj]); acc = add(acc, mul(r, w)); wsum += w; }
    if (!wsum) continue; const q = add(acc, mul(p, Math.max(0, 1 - wsum))); P[i * 3] = q[0]; P[i * 3 + 1] = q[1]; P[i * 3 + 2] = q[2];
  }
  void axis;
}

/* ── Adjacency, normals ───────────────────────────────────────────────────────── */
const nbr = Array.from({ length: n }, () => new Set());
for (let t = 0; t < tris.length; t += 3) for (let e = 0; e < 3; e++) { const a = tris[t + e], b = tris[t + (e + 1) % 3]; nbr[a].add(b); nbr[b].add(a); }
function normals() {
  const N = new Float64Array(n * 3);
  for (let t = 0; t < tris.length; t += 3) {
    const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]];
    const pa = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]], pb = [P[b * 3], P[b * 3 + 1], P[b * 3 + 2]], pc = [P[c * 3], P[c * 3 + 1], P[c * 3 + 2]];
    const fn = cross(sub(pb, pa), sub(pc, pa));
    for (const v of [a, b, c]) { N[v * 3] += fn[0]; N[v * 3 + 1] += fn[1]; N[v * 3 + 2] += fn[2]; }
  }
  for (let i = 0; i < n; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; N[i * 3] /= l; N[i * 3 + 1] /= l; N[i * 3 + 2] /= l; }
  return N;
}

/* ── Shoe outline: slices of the foot (heel → toe) for the shoe shell built at load time ── */
const footOf = (i) => (W[i][17] + W[i][18]) / (W[i].reduce((a, b) => a + b, 0) || 1);
const shoes = [];
for (let sd = 0; sd < 2; sd++) {
  const pts = []; for (let i = 0; i < n; i++) { const x = P[i * 3]; if ((sd === 0) !== (x > 0)) continue; if (P[i * 3 + 1] < 0.1 && (footOf(i) > 0.3 || P[i * 3 + 1] < 0.06)) pts.push([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]); }
  const z0 = Math.min(...pts.map((q) => q[2])), z1 = Math.max(...pts.map((q) => q[2]));
  const NS = 14, sl = [];
  for (let k = 0; k <= NS; k++) {
    const zc = z0 + ((z1 - z0) * k) / NS, band = (z1 - z0) / NS * 0.75;
    const qs = pts.filter((q) => Math.abs(q[2] - zc) <= band); if (!qs.length) { sl.push(null); continue; }
    const low = qs.filter((q) => q[1] < 0.07);
    const xs = (low.length ? low : qs).map((q) => q[0]);
    sl.push([zc, Math.min(...xs), Math.max(...xs), Math.max(...qs.map((q) => q[1]))]);
  }
  for (let k = 0; k <= NS; k++) if (!sl[k]) sl[k] = sl[k - 1] || sl[k + 1];
  shoes.push({ z0, z1, sl });
}
console.log('shoe L', shoes[0].z0.toFixed(3), shoes[0].z1.toFixed(3), shoes[0].sl.map((q) => (q[2] - q[1]).toFixed(3)).join(' '));

/* ── Regions (clothes, hair) ──────────────────────────────────────────────────── */
const REG = { skin: 0, shirt: 1, shorts: 2, shoe: 3, hair: 4, sole: 5, brow: 6, lip: 7, sock: 8 };
const eyeLT = tf(grpC('joint-l-eye')), eyeRT = tf(grpC('joint-r-eye')), mouth = tf(grpC('joint-mouth'));
const eyeY = (eyeLT[1] + eyeRT[1]) / 2, eyeZ = (eyeLT[2] + eyeRT[2]) / 2;
const pelvisJ = H('spine05'), neckJ = H('neck01'), shL = H('upperarm01.L'), shR = H('upperarm01.R');
const waistY = pelvisJ[1] + 0.07, crewY = neckJ[1] - 0.035;
const dom = (i) => { let b = 0, m = -1; for (let k = 0; k < 19; k++) if (W[i][k] > m) { m = W[i][k]; b = k; } return b; };
const segT = (p, a, b) => { const ab = sub(b, a); return dot(sub(p, a), ab) / dot(ab, ab); };
const region = new Uint8Array(n);
const N0 = normals();
for (let i = 0; i < n; i++) {
  const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; const b = dom(i); let r = REG.skin;
  if (b === 4 || b === 3) {
    const nearEye = (e) => Math.abs(p[0] - e[0]) < 0.024 && p[1] > e[1] + 0.012 && p[1] < e[1] + 0.024 && p[2] > e[2] - 0.006;
    const ear = Math.abs(p[0]) > 0.066 && p[1] < eyeY + 0.03;
    if (b === 4 && !ear && (p[1] > eyeY + 0.048 || (p[2] < eyeZ - 0.075 && p[1] > eyeY - 0.045) || (p[2] < eyeZ - 0.05 && p[1] > eyeY + 0.005))) r = REG.hair;
    else if (nearEye(eyeLT) || nearEye(eyeRT)) r = REG.brow;
    else if (Math.abs(p[0] - mouth[0]) < 0.024 && Math.abs(p[1] - mouth[1]) < 0.0075 && p[2] > mouth[2] - 0.012) r = REG.lip;
  } else if (b <= 2 || b === 5 || b === 6) {
    r = p[1] < waistY ? REG.shorts : REG.shirt;
    if (r === REG.shirt && p[1] > crewY && Math.abs(p[0]) < 0.07 && p[2] > neckJ[2] - 0.01) r = REG.skin; // crew neck
  } else if (b === 7 || b === 8) { const sj = b === 7 ? shL : shR; const ej = H(b === 7 ? 'lowerarm01.L' : 'lowerarm01.R'); r = segT(p, sj, ej) < 0.42 ? REG.shirt : REG.skin; }
  else if (b === 13 || b === 14) { const hj = H(b === 13 ? 'upperleg01.L' : 'upperleg01.R'), kj = H(b === 13 ? 'lowerleg01.L' : 'lowerleg01.R'); r = segT(p, hj, kj) < 0.55 ? REG.shorts : REG.skin; }
  else if (b === 17 || b === 18 || ((b === 15 || b === 16) && p[1] < H(b === 15 ? 'foot.L' : 'foot.R')[1] + 0.03)) r = p[1] < 0.022 ? REG.sole : REG.shoe;
  else if ((b === 15 || b === 16) && p[1] < H(b === 15 ? 'foot.L' : 'foot.R')[1] + 0.09) r = REG.sock;
  if (b <= 2 && p[1] < waistY) r = REG.shorts;
  region[i] = r;
}

/* ── Muscle groups (for highlighting worked muscles): soft ellipses on the torso, whole segments on limbs ── */
const MG = { delt: 1, pec: 2, lat: 3, glute: 4, core: 5, arm: 6, forearm: 7, thigh: 8, calf: 9, trap: 10 };
const mg = new Uint8Array(n); const mgwF = new Float64Array(n);
const shY = (shL[1] + shR[1]) / 2;
const sm = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const ellM = (p, cx, cy, rx, ry) => 1 - ((Math.abs(p[0]) - cx) ** 2) / (rx * rx) - ((p[1] - cy) ** 2) / (ry * ry);
for (let i = 0; i < n; i++) {
  const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; const b = dom(i); const nz = N0[i * 3 + 2], ny = N0[i * 3 + 1];
  const cand = [];
  const torso = b <= 3 || b === 5 || b === 6 || ((b === 7 || b === 8) && segT(p, b === 7 ? shL : shR, H(b === 7 ? 'lowerarm01.L' : 'lowerarm01.R')) < 0.15) || ((b === 13 || b === 14) && p[1] > pelvisJ[1] - 0.2);
  if (torso) {
    cand.push([MG.pec, ellM(p, 0.085, shY - 0.085, 0.095, 0.075) * sm(0.15, 0.45, nz)]);
    cand.push([MG.core, ellM(p, 0, pelvisJ[1] + 0.17, 0.12, 0.18) * sm(0.2, 0.5, nz)]);
    cand.push([MG.trap, ellM(p, 0.06, shY + 0.03, 0.13, 0.11) * sm(0.0, 0.35, -nz + Math.max(0, ny) * 0.6) * (p[1] > shY - 0.1 ? 1 : 0)]);
    cand.push([MG.lat, ellM(p, 0.115, shY - 0.21, 0.08, 0.15) * sm(-0.05, 0.3, -nz + Math.abs(N0[i * 3]) * 0.3)]);
    cand.push([MG.glute, ellM(p, 0.085, pelvisJ[1] - 0.085, 0.1, 0.1) * sm(0.05, 0.35, -nz)]);
    const ds = Math.min(len(p, shL), len(p, shR)); cand.push([MG.delt, (1 - (ds * ds) / (0.095 * 0.095)) * (p[1] > shY - 0.16 ? 1 : 0)]);
  }
  let best = 0, bv = 0; for (const [g2, v] of cand) if (v > bv) { bv = v; best = g2; }
  if (best) { mg[i] = best; mgwF[i] = sm(0, 0.45, bv); continue; }
  if (b === 7 || b === 8) { mg[i] = MG.arm; mgwF[i] = 1; }
  else if (b === 9 || b === 10) { mg[i] = MG.forearm; mgwF[i] = 1; }
  else if (b === 13 || b === 14) { if (p[1] < pelvisJ[1] - 0.12) { mg[i] = MG.thigh; mgwF[i] = 1; } }
  else if (b === 15 || b === 16) { mg[i] = MG.calf; mgwF[i] = 1; }
}
// Soften limb edges along the mesh.
let mgw = mgwF;
for (let it = 0; it < 3; it++) {
  const nw = new Float64Array(n);
  for (let i = 0; i < n; i++) { if (!mg[i]) continue; let s2 = mgw[i], c = 1; for (const j of nbr[i]) { s2 += mg[j] === mg[i] ? mgw[j] : 0; c++; } nw[i] = Math.max(mg[i] <= 5 || mg[i] === 10 ? 0 : 0, s2 / c); }
  mgw = nw;
}

/* ── Ambient occlusion-ish cavity term ────────────────────────────────────────── */
const N = normals(); const ao = new Uint8Array(n);
{
  const cav = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let c = [0, 0, 0]; for (const j of nbr[i]) { c[0] += P[j * 3]; c[1] += P[j * 3 + 1]; c[2] += P[j * 3 + 2]; }
    const m = nbr[i].size || 1; const d = [c[0] / m - P[i * 3], c[1] / m - P[i * 3 + 1], c[2] / m - P[i * 3 + 2]];
    cav[i] = d[0] * N[i * 3] + d[1] * N[i * 3 + 1] + d[2] * N[i * 3 + 2];
  }
  // Smooth the cavity a little and turn it into darkening.
  let cv = cav; for (let it = 0; it < 4; it++) { const nc = new Float64Array(n); for (let i = 0; i < n; i++) { let s = cv[i], k = 1; for (const j of nbr[i]) { s += cv[j]; k++; } nc[i] = s / k; } cv = nc; }
  for (let i = 0; i < n; i++) ao[i] = Math.round(255 * Math.max(0.55, Math.min(1, 1 - cv[i] * 160)));
}

/* ── Bind segments for the 19 rig bones + hand grip points + eyes ─────────────── */
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const hipC = mid(H('upperleg01.L'), H('upperleg01.R'));
const segs = [];
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const neckB = H('neck01'), headB = H('head'), headT = T('head');
segs[0] = [hipC, lerp3(hipC, neckB, 0.23)];
segs[1] = [segs[0][1], lerp3(hipC, neckB, 0.52)];
segs[2] = [segs[1][1], neckB];
segs[3] = [neckB, headB];
segs[4] = [headB, headT];
for (let s2 = 0; s2 < 2; s2++) {
  const L = (b) => side(b, s2);
  segs[5 + s2] = [H(L('clavicle')), H(L('upperarm01'))];
  segs[7 + s2] = [H(L('upperarm01')), H(L('lowerarm01'))];
  segs[9 + s2] = [H(L('lowerarm01')), H(L('wrist'))];
  segs[11 + s2] = [H(L('wrist')), T(L('metacarpal3'))];
  segs[13 + s2] = [H(L('upperleg01')), H(L('lowerleg01'))];
  segs[15 + s2] = [H(L('lowerleg01')), H(L('foot'))];
  segs[17 + s2] = [H(L('foot')), T(L('foot'))];
}
// Grip point: centre of the curled fingers, nudged toward the palm.
const grip = [];
for (let s2 = 0; s2 < 2; s2++) {
  const L = (b) => side(b, s2);
  let c = [0, 0, 0], k = 0;
  for (let i = 0; i < n; i++) { if (dom(i) !== 11 + s2) continue; const fw = ['finger2-2', 'finger3-2', 'finger4-2', 'finger5-2', 'finger2-1', 'finger3-1', 'finger4-1', 'finger5-1'].reduce((a, b) => a + (fingerW[L(b)]?.get(i) || 0), 0); if (fw < 0.5) continue; c = add(c, [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]); k++; }
  c = mul(c, 1 / k);
  grip[s2] = add(c, mul(palmNormal[s2], -0.004));
}
const meta = {
  v: 'mh-1', sex: SEX, n, mouth: mouth, height: Math.max(...Array.from({ length: n }, (_, i) => P[i * 3 + 1])), stature: process.env.STATURE ? +process.env.STATURE : undefined, look: process.env.LOOK ? JSON.parse(process.env.LOOK) : undefined, tris: tris.length / 3,
  segs: segs.map((s2) => [...s2[0], ...s2[1]]),
  grip, shoes, knuckles: [0, 1].map((s2) => nz(sub(H(side('finger5-1', s2)), H(side('finger2-1', s2))))), deltas: [], eyes: [eyeLT, eyeRT], eyeR: 0.0118,
  scale: S,
  credit: 'Body mesh, shape targets and skin weights: MakeHuman (makehumancommunity.org), CC0.',
};

if (VAR) { fs.writeFileSync(`/tmp/bodyvar-${SEX}-${VAR}.f32`, Buffer.from(new Float32Array(P).buffer)); console.log('variant', VAR, 'written'); process.exit(0); }
// Build deltas (other body types) relative to this mesh, in 0.1 mm steps.
const deltas = {};
for (const v of process.env.SHAPE_FILE ? [] : ['muscle', 'slim', 'heavy']) {
  const f = `/tmp/bodyvar-${SEX}-${v}.f32`; if (!fs.existsSync(f)) continue;
  const q = new Float32Array(new Uint8Array(fs.readFileSync(f)).buffer); const d = new Int16Array(n * 3);
  for (let i = 0; i < n * 3; i++) d[i] = Math.max(-32767, Math.min(32767, Math.round((q[i] - P[i]) * 10000)));
  deltas[v] = d;
}
meta.deltas = Object.keys(deltas);
/* ── Pack ─────────────────────────────────────────────────────────────────────── */
// Order skin index/weights, top 4.
const si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
for (let i = 0; i < n; i++) {
  const ws = [...W[i]].map((w, b) => [b, w]).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = ws.reduce((a, x) => a + x[1], 0) || 1;
  let acc = 0;
  ws.forEach(([b, w], k) => { si[i * 4 + k] = b; const q = k < 3 ? Math.round((w / sum) * 255) : 255 - acc; sw[i * 4 + k] = Math.max(0, q); acc += k < 3 ? Math.round((w / sum) * 255) : 0; });
}
const pos = new Float32Array(P);
const idx = new Uint16Array(tris);
const mgwU = new Uint8Array(n); for (let i = 0; i < n; i++) mgwU[i] = Math.round(mgw[i] * 255);
const metaBuf = Buffer.from(JSON.stringify(meta));
const pad4 = (b) => (b + 3) & ~3;
const parts = [pos, idx, si, sw, region, mg, mgwU, ao, ...Object.values(deltas)];
const head0 = 8; let off = pad4(head0 + metaBuf.length);
const offsets = []; for (const a of parts) { offsets.push(off); off = pad4(off + a.byteLength); }
const out = Buffer.alloc(off);
out.writeUInt32LE(0x31424852, 0); out.writeUInt32LE(metaBuf.length, 4); metaBuf.copy(out, head0);
parts.forEach((a, k) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).copy(out, offsets[k]));
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out);
const height = Math.max(...Array.from({ length: n }, (_, i) => P[i * 3 + 1]));
console.log('wrote', OUT, (out.length / 1024).toFixed(0), 'KB', 'verts', n, 'tris', tris.length / 3, 'height', height.toFixed(3), 'm');
console.log('segs lengths', segs.map((s2) => len(s2.slice(0, 3) ? s2[0] : 0, s2[1]).toFixed(3)).join(' '));
console.log('grip', grip.map((g2) => g2.map((x) => x.toFixed(3)).join(',')));
if (process.env.DBG) {
  const fv = []; for (let i = 0; i < n; i++) if (dom(i) === 17) fv.push(i);
  const xs = fv.map((i) => P[i * 3]), zs = fv.map((i) => P[i * 3 + 2]), ys = fv.map((i) => P[i * 3 + 1]);
  console.log('foot L verts', fv.length, 'x', Math.min(...xs).toFixed(3), Math.max(...xs).toFixed(3), 'y', Math.min(...ys).toFixed(3), Math.max(...ys).toFixed(3), 'z', Math.min(...zs).toFixed(3), Math.max(...zs).toFixed(3));
  console.log('shoeV', shoeV.length, 'fingerW keys', Object.keys(fingerW).length, 'regions', [0,1,2,3,4,5,6,7,8].map((r) => region.filter((x) => x === r).length).join(' '));
  const tip = (b) => T(b); console.log('finger3 tail (bind)', T('finger3-3.L'), 'wrist', H('wrist.L'), 'palm n', palmNormal[0]);
  let mx = 0, best = -1; const fl = fingerW['finger3-3.L']; for (const [k, w] of fl) if (w > mx) { mx = w; best = k; }
  console.log('fingertip vert now', [P[best * 3], P[best * 3 + 1], P[best * 3 + 2]].map((x) => x.toFixed(3)));
}
