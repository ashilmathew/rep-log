// 3D mannequin rig: builds the body, places it from a pose, draws props, runs the viewer.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createBody, loadBodyData, SKINS, BUILDS } from './body.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const D = Math.PI / 180;
export const lerp = (a, b, t) => a + (b - a) * t;
export const lv = (a, b, t) => new THREE.Vector3().lerpVectors(a, b, t);
export const nrm = (x, y, z) => V(x, y, z).normalize();
export const SP = 0.52, SH = 0.205, HP = 0.105, UA = 0.27, FA = 0.355, TH = 0.44, SN = 0.44;
const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - ((-2 * u + 2) ** 2) / 2);
const Y = V(0, 1, 0);

// Body frame: s = spine (pelvis → neck), f = chest facing, r = the figure's left.
export function frame(pelvis, spine, fwd, o = {}) {
  const s = spine.clone().normalize();
  const f = fwd.clone().sub(s.clone().multiplyScalar(fwd.dot(s))).normalize();
  const r = new THREE.Vector3().crossVectors(s, f).normalize();
  const neck = pelvis.clone().addScaledVector(s, SP);
  const sh = [1, -1].map((g) => neck.clone().addScaledVector(r, g * SH).addScaledVector(s, -0.095 + (o.shrug || 0)).addScaledVector(f, o.protract || 0));
  const hip = [1, -1].map((g) => pelvis.clone().addScaledVector(r, g * HP).addScaledVector(s, -0.04));
  // Point in body coordinates: x to the figure's left, y along the spine from the pelvis, z to the front.
  const at = (x, y, z) => pelvis.clone().addScaledVector(r, x).addScaledVector(s, y).addScaledVector(f, z);
  const dir = (x, y, z) => V().addScaledVector(r, x).addScaledVector(s, y).addScaledVector(f, z).normalize();
  return { pelvis, s, f, r, neck, sh, hip, at, dir };
}

// Two-bone IK: joint between S and T, bending toward the pole direction.
export function ik(S, T, a, b, pole) {
  const d0 = new THREE.Vector3().subVectors(T, S); const d = d0.length() || 1e-4; const dir = d0.divideScalar(d);
  const dc = Math.min(Math.max(d, Math.abs(a - b) + 1e-3), a + b - 1e-4);
  const Tc = S.clone().addScaledVector(dir, dc);
  const x = (a * a - b * b + dc * dc) / (2 * dc); const h = Math.sqrt(Math.max(0, a * a - x * x));
  let p = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir)));
  if (p.lengthSq() < 1e-8) p = V(0, 1, 0).cross(dir); p.normalize();
  return { M: S.clone().addScaledVector(dir, x).addScaledVector(p, h), T: Tc };
}

export function mountViewer(container, { onPhase, look = {}, heat = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  container.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(38, 1, 0.05, 50);
  const controls = new OrbitControls(cam, renderer.domElement);
  Object.assign(controls, { enableDamping: true, enablePan: false, minDistance: 1.4, maxDistance: 7, maxPolarAngle: 88 * D });
  // Studio lighting: soft reflections from a room environment, a warm key light, a cool rim light.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environment = envTex; pmrem.dispose();
  scene.environmentIntensity = 0.55;
  scene.add(new THREE.HemisphereLight(0xfff4e8, 0x2a2c33, 0.9));
  const sun = new THREE.DirectionalLight(0xfff1e0, 2.4);
  sun.position.set(2.5, 4.5, 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 0.5, far: 12 });
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xcfdcff, 1.6); rim.position.set(-3, 2.4, -3); scene.add(rim);
  // Rubber gym floor: a soft-edged dark mat under the figure.
  const matTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    const g = x.createRadialGradient(128, 128, 20, 128, 128, 128); g.addColorStop(0, 'rgba(58,60,66,1)'); g.addColorStop(0.72, 'rgba(46,48,54,0.95)'); g.addColorStop(1, 'rgba(40,42,48,0)');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) { const a = Math.random() * 0.06; x.fillStyle = `rgba(255,255,255,${a})`; x.fillRect(Math.random() * 256, Math.random() * 256, 1, 1); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const floor = new THREE.Mesh(new THREE.CircleGeometry(2.6, 64), new THREE.MeshStandardMaterial({ map: matTex, transparent: true, roughness: 0.92, metalness: 0, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.001; floor.receiveShadow = true; scene.add(floor);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(3.4, 64), new THREE.ShadowMaterial({ opacity: 0.28 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.52, 96), new THREE.MeshBasicMaterial({ color: 0x888890, transparent: true, opacity: 0.25 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.002; scene.add(ring);
  // Everything that moves (person, props) lives in one group, so the whole set can be drawn at the person's real height.
  const world = new THREE.Group(); scene.add(world);
  let WS = look.sex === 'f' ? 0.92 : 1; world.scale.setScalar(WS);

  const M = (c, r = 0.55, m = 0.05) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  const MAT = { skin: M(0xd9d9df), joint: M(0xb9b9c2), dark: M(0x232327, 0.78), steel: M(0xc9ccd2, 0.26, 1.0), pad: M(0x1d1d22, 0.55), rubber: M(0x1b1b1f, 0.85), hub: M(0xb8bcc4, 0.3, 1.0), wood: M(0x8a6a4a, 0.8), mat: M(0x2d3a12, 0.9), wall: M(0x55555e, 0.9), towel: M(0x4f7bd6, 0.9), foam: M(0x2f6fd0, 0.85), water: new THREE.MeshStandardMaterial({ color: 0x3d8bd9, transparent: true, opacity: 0.26, roughness: 0.15, depthWrite: false }) };
  const glow = new THREE.MeshStandardMaterial({ color: 0xc8ff2e, emissive: 0x6f9a00, emissiveIntensity: 0.55, roughness: 0.45 });
  const CYL = new THREE.CylinderGeometry(1, 1, 1, 18), SPH = new THREE.SphereGeometry(1, 24, 16), BOX = new THREE.BoxGeometry(1, 1, 1);
  const mk = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; world.add(m); return m; };
  const seg = (r) => { const m = mk(CYL, MAT.skin); m.userData.r = r; return m; };
  const ball = (r, mat = MAT.joint) => { const m = mk(SPH, mat); m.scale.setScalar(r); return m; };
  const ell = (sx, sy, sz) => { const m = mk(SPH, MAT.skin); m.scale.set(sx, sy, sz); return m; };
  const place = (m, a, b, r) => {
    const d = new THREE.Vector3().subVectors(b, a); const L = d.length() || 1e-4; const rr = r ?? m.userData.r;
    m.position.copy(a).addScaledVector(d, 0.5); m.scale.set(rr, L, rr); m.quaternion.setFromUnitVectors(Y, d.divideScalar(L));
  };
  const two = (fn) => [fn(), fn()];
  const B = {
    chest: ell(0.19, 0.2, 0.12), abs: ell(0.155, 0.16, 0.105), pelvis: ell(0.17, 0.1, 0.115), neck: seg(0.055), head: ball(0.115, MAT.skin),
    ua: two(() => seg(0.052)), fa: two(() => seg(0.042)), hand: two(() => ball(0.048, MAT.skin)),
    th: two(() => seg(0.075)), sn: two(() => seg(0.055)), foot: two(() => mk(BOX, MAT.skin)),
    jS: two(() => ball(0.06)), jE: two(() => ball(0.045)), jH: two(() => ball(0.075)), jK: two(() => ball(0.058)), jA: two(() => ball(0.045)),
    delt: two(() => ball(0.068, MAT.skin)), pec: two(() => ell(0.085, 0.07, 0.035)), lat: two(() => ell(0.05, 0.15, 0.07)),
    glute: two(() => ell(0.085, 0.085, 0.065)), core: ell(0.08, 0.13, 0.03), calf: two(() => ell(0.05, 0.11, 0.05)), trap: two(() => ell(0.07, 0.04, 0.05)),
  };
  B.foot.forEach((f) => f.scale.set(0.09, 0.06, 0.22));
  // Realistic body: swapped in as soon as it is built (mannequin shows until then).
  let body = null, ghostBody = null, curHL = [], lastPose = null, ghostOn = false, heatMap = null, bodyData = null;
  const bodyOpts = { skinTone: SKINS[look.skin ?? 2] ?? SKINS[2], build: BUILDS[look.build] ? look.build : 'athletic', hair: look.hair, top: look.top, bottom: look.bottom, beard: look.beard };
  loadBodyData(look.sex).then((d) => {
    if (!alive) return;
    try {
      bodyData = d;
      if (d.meta.stature && d.meta.height) { // your own body: drawn at your real height
        WS = d.meta.stature / d.meta.height; world.scale.setScalar(WS); world.updateMatrixWorld(true); setView(view);
        if (look.skin == null && d.meta.look?.skin) bodyOpts.skinTone = d.meta.look.skin;
        if (look.hair == null && d.meta.look?.hair) bodyOpts.hair = d.meta.look.hair;
        if (look.beard == null && d.meta.look?.beard) bodyOpts.beard = d.meta.look.beard;
        bodyOpts.build = {}; // the fitted shape is already yours
      }
      body = createBody(world, d, bodyOpts);
      for (const v of Object.values(B)) (Array.isArray(v) ? v : [v]).forEach((m) => { m.visible = false; });
      if (heatMap) body.heat(heatMap); else body.highlight(curHL); if (lastPose) body.pose(lastPose);
      if (ghostOn) makeGhost();
    } catch (e) { body = null; console.warn('3D body unavailable', e); }
  }).catch(() => {});
  function makeGhost() { if (!ghostBody && bodyData) ghostBody = createBody(world, bodyData, { ...bodyOpts, ghost: true }); if (ghostBody) ghostBody.root.visible = ghostOn; }
  const GROUPS = { delt: B.delt, pec: B.pec, lat: B.lat, glute: B.glute, core: [B.core], arm: B.ua, forearm: B.fa, thigh: B.th, calf: B.calf, trap: B.trap };

  // Prop pools, reused every frame.
  const pools = {};
  const take = (kind, make) => { const p = pools[kind] ||= { list: [], used: 0 }; if (p.used >= p.list.length) p.list.push(make()); const m = p.list[p.used++]; m.visible = true; return m; };
  const HEX = new THREE.CylinderGeometry(1, 1, 1, 6), DISC = new THREE.CylinderGeometry(1, 1, 1, 40);
  const makeDb = () => { const g = new THREE.Group(); const h = new THREE.Mesh(CYL, MAT.steel); h.scale.set(0.016, 0.16, 0.016); h.castShadow = true; g.add(h); for (const s of [-1, 1]) { const p = new THREE.Mesh(HEX, MAT.rubber); p.scale.set(0.055, 0.06, 0.055); p.position.y = s * 0.1; p.castShadow = true; g.add(p); const c = new THREE.Mesh(DISC, MAT.hub); c.scale.set(0.022, 0.062, 0.022); c.position.y = s * 0.1; g.add(c); } world.add(g); return g; };
  // Bumper plate: black rubber disc with a steel hub.
  const makePlate = () => { const g = new THREE.Group(); const d = new THREE.Mesh(DISC, MAT.rubber); d.castShadow = true; g.add(d); const h = new THREE.Mesh(DISC, MAT.hub); h.scale.set(0.24, 1.08, 0.24); g.add(h); const r = new THREE.Mesh(new THREE.TorusGeometry(0.93, 0.05, 8, 48), MAT.rubber); r.rotation.x = Math.PI / 2; g.add(r); world.add(g); return g; };
  const makeKb = () => { const g = new THREE.Group(); const b = new THREE.Mesh(SPH, MAT.dark); b.scale.setScalar(0.085); b.position.y = -0.1; b.castShadow = true; g.add(b); const h = new THREE.Mesh(CYL, MAT.dark); h.scale.set(0.012, 0.1, 0.012); h.rotation.z = Math.PI / 2; g.add(h); for (const sx of [-1, 1]) { const l = new THREE.Mesh(CYL, MAT.dark); l.scale.set(0.012, 0.05, 0.012); l.position.set(sx * 0.05, -0.03, 0); g.add(l); } world.add(g); return g; };
  const basis = new THREE.Matrix4();
  function drawItems(items) {
    for (const p of Object.values(pools)) { p.used = 0; }
    for (const it of items || []) {
      const [kind] = it;
      if (kind === 'box') { // ['box', center, [sx,sy,sz], rotX, mat, rotY]
        const m = take('box', () => { const b = mk(BOX, MAT.pad); b.receiveShadow = true; return b; });
        m.material = MAT[it[4] || 'pad']; m.position.copy(it[1]); m.scale.set(...it[2]); m.rotation.set(it[3] || 0, it[5] || 0, 0);
      } else if (kind === 'obox') { // oriented box: ['obox', center, [sx,sy,sz], [x,y,z axes], mat]
        const m = take('box', () => { const b = mk(BOX, MAT.pad); b.receiveShadow = true; return b; });
        m.material = MAT[it[4] || 'pad']; m.position.copy(it[1]); m.scale.set(...it[2]); m.rotation.set(0, 0, 0);
        basis.makeBasis(...it[3]); m.quaternion.setFromRotationMatrix(basis);
      } else if (kind === 'db') { const m = take('db', makeDb); m.position.copy(it[1]); m.quaternion.setFromUnitVectors(Y, it[2].clone().normalize()); }
      else if (kind === 'kb') { const m = take('kb', makeKb); m.position.copy(it[1]); }
      else if (kind === 'bar' || kind === 'rod') { const m = take('rod', () => mk(CYL, MAT.steel)); m.material = MAT[it[4] || 'steel']; place(m, it[1], it[2], it[3] || 0.014); }
      else if (kind === 'plate') { const m = take('plate', makePlate); const d = it[2].clone().normalize(); m.position.copy(it[1]); m.scale.set(it[3] || 0.2, 0.045, it[3] || 0.2); m.quaternion.setFromUnitVectors(Y, d); }
      else if (kind === 'ball') { const m = take('ball', () => mk(SPH, MAT.dark)); m.position.copy(it[1]); m.scale.setScalar(it[2] || 0.05); m.material = MAT[it[3] || 'dark']; }
      else if (kind === 'line') {
        const m = take('line', () => { const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3)); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x9aa0a8 })); world.add(l); return l; });
        const pos = m.geometry.attributes.position; pos.setXYZ(0, it[1].x, it[1].y, it[1].z); pos.setXYZ(1, it[2].x, it[2].y, it[2].z); pos.needsUpdate = true; m.geometry.computeBoundingSphere();
      }
    }
    for (const p of Object.values(pools)) for (let i = p.used; i < p.list.length; i++) p.list[i].visible = false;
  }
  const items = []; // helper for barbells
  const orient = (m, F, at) => { basis.makeBasis(F.r, F.s, F.f); m.quaternion.setFromRotationMatrix(basis); m.position.copy(at); };

  function apply(p, breath = 0) {
    const F = p.F;
    orient(B.chest, F, F.at(0, 0.36, 0)); orient(B.abs, F, F.at(0, 0.13, 0)); orient(B.pelvis, F, F.at(0, -0.02, 0)); orient(B.core, F, F.at(0, 0.16, 0.095));
    place(B.neck, F.neck, F.neck.clone().addScaledVector(F.s, 0.1));
    const hd = p.head || F.s; B.head.position.copy(F.neck).addScaledVector(hd, 0.21).addScaledVector(F.f, 0.02);
    const JE = [], JG = [], JK = [], JA = [];
    [1, -1].forEach((g, i) => {
      orient(B.pec[i], F, F.at(g * 0.085, 0.41, 0.1)); orient(B.lat[i], F, F.at(g * 0.15, 0.3, -0.04)); orient(B.glute[i], F, F.at(g * 0.075, -0.06, -0.08));
      orient(B.trap[i], F, F.at(g * 0.1, 0.5, -0.03).addScaledVector(F.s, p.shrug || 0));
      const S = F.sh[i]; const arm = ik(S, p.hands[i], UA, FA, p.ePole[i]);
      JE[i] = arm.M; JG[i] = arm.T;
      place(B.ua[i], S, arm.M); place(B.fa[i], arm.M, arm.T); B.hand[i].position.copy(arm.T); B.jS[i].position.copy(S); B.jE[i].position.copy(arm.M);
      B.delt[i].position.copy(S).addScaledVector(F.r, g * 0.025).addScaledVector(F.s, 0.01);
      const H = F.hip[i]; const leg = ik(H, p.feet[i], TH, SN, p.kPole[i]);
      JK[i] = leg.M; JA[i] = leg.T;
      place(B.th[i], H, leg.M); place(B.sn[i], leg.M, leg.T); B.jH[i].position.copy(H); B.jK[i].position.copy(leg.M); B.jA[i].position.copy(leg.T);
      const shin = new THREE.Vector3().subVectors(leg.T, leg.M).normalize();
      B.calf[i].position.copy(leg.M).lerp(leg.T, 0.35); B.calf[i].quaternion.setFromUnitVectors(Y, shin);
      const z = (p.toe?.[i] || F.f).clone().normalize(); const up = Math.abs(z.dot(shin)) > 0.97 ? F.f.clone() : shin.clone().negate();
      const x = new THREE.Vector3().crossVectors(up, z).normalize(); const y = new THREE.Vector3().crossVectors(z, x);
      basis.makeBasis(x, y, z); B.foot[i].quaternion.setFromRotationMatrix(basis);
      B.foot[i].position.copy(leg.T).addScaledVector(z, 0.08).addScaledVector(y, -0.02);
      p.hands[i] = arm.T;
    });
    const its = typeof p.items === 'function' ? p.items(p.hands) : p.items;
    lastPose = { F, head: p.head, sh: F.sh, el: JE, gr: JG, hip: F.hip, kn: JK, an: JA, toe: p.toe || [F.f, F.f], ePole: p.ePole, kPole: p.kPole, gripDir: gripDirs(its || [], JG), breath };
    if (body) body.pose(lastPose);
    drawItems(its);
  }
  void items;
  // What each hand holds: the axis of a bar, rod or dumbbell handle at the hand (or null).
  function gripDirs(its, hands) {
    return hands.map((h) => {
      let best = null, bd = 0.08;
      for (const it of its) {
        if ((it[0] === 'bar' || it[0] === 'rod') && it[1]?.isVector3 && it[1].distanceTo(it[2]) > 0.12) { const d = segDist(h, it[1], it[2]); if (d < bd) { bd = d; best = it[2].clone().sub(it[1]); } }
        else if (it[0] === 'db' && it[1]?.isVector3 && it[1].distanceTo(h) < bd) { bd = it[1].distanceTo(h); best = it[2].clone(); }
      }
      return best;
    });
  }
  // IK only (no mannequin parts): joints for the ghost body.
  function solve(p) {
    const F = p.F, JE = [], JG = [], JK = [], JA = [];
    for (let i = 0; i < 2; i++) { const arm = ik(F.sh[i], p.hands[i], UA, FA, p.ePole[i]); JE[i] = arm.M; JG[i] = arm.T; const leg = ik(F.hip[i], p.feet[i], TH, SN, p.kPole[i]); JK[i] = leg.M; JA[i] = leg.T; }
    return { F, head: p.head, sh: F.sh, el: JE, gr: JG, hip: F.hip, kn: JK, an: JA, toe: p.toe || [F.f, F.f], ePole: p.ePole, kPole: p.kPole };
  }

  // Single-arm versions of two-arm demos: the free hand rests on the hip and its weight, handle or cable is dropped.
  function soloArm(p, i) {
    const F = p.F, g = i === 0 ? 1 : -1, L0 = p.hands[i].clone();
    const raw = typeof p.items === 'function' ? p.items(p.hands) : p.items || [];
    const near = (v) => v && v.isVector3 && v.distanceTo(L0) < 0.17;
    const items = raw.filter((it) => !(['db', 'ball', 'plate'].includes(it[0]) && near(it[1])) && !(['line', 'bar', 'rod'].includes(it[0]) && (near(it[1]) || near(it[2]))));
    const hands = [...p.hands]; hands[i] = F.at(g * 0.2, 0.02, 0.04);
    const ePole = [...p.ePole]; ePole[i] = F.r.clone().multiplyScalar(g).addScaledVector(F.f, -1);
    return { ...p, hands, ePole, items };
  }
  // Single-leg versions of two-leg demos: the free leg holds its start position while the working leg moves.
  function soloLeg(p, p0) {
    const i = 1;
    const feet = [...p.feet]; feet[i] = p0.feet[i].clone();
    const kPole = [...p.kPole]; kPole[i] = p0.kPole[i].clone();
    const toe = p.toe ? [...p.toe] : p.toe; if (toe && p0.toe) toe[i] = p0.toe[i].clone();
    return { ...p, feet, kPole, toe };
  }
  // Turn two-arm demos into alternating ones: the resting arm holds the start position.
  function altArm(p, rest, p0) {
    const old = p.hands[rest].clone(), now = p0.hands[rest].clone(), d = now.clone().sub(old);
    const raw = typeof p.items === 'function' ? p.items(p.hands) : p.items || [];
    const items = raw.map((it) => (['db', 'ball', 'kb'].includes(it[0]) && it[1]?.isVector3 && it[1].distanceTo(old) < 0.17 ? [it[0], it[1].clone().add(d), ...it.slice(2)] : it));
    const hands = [...p.hands]; hands[rest] = now; const ePole = [...p.ePole]; ePole[rest] = p0.ePole[rest];
    return { ...p, hands, ePole, items };
  }
  // Swap the equipment drawn in the hands (kettlebell, band, dumbbells, barbell, plate, dowel or none).
  const segDist = (pt, a, b) => { const ab = b.clone().sub(a); const t = Math.max(0, Math.min(1, pt.clone().sub(a).dot(ab) / ab.lengthSq())); return a.clone().addScaledVector(ab, t).distanceTo(pt); };
  function swapEq(p, eq, two) {
    const raw = typeof p.items === 'function' ? p.items(p.hands) : p.items || [];
    const H = p.hands; const nearHand = (v) => v?.isVector3 && Math.min(v.distanceTo(H[0]), v.distanceTo(H[1])) < 0.2;
    const lines = raw.filter((it) => it[0] === 'line');
    const cabled = (it) => lines.some((l) => segDist(l[2], it[1], it[2]) < 0.08 || segDist(l[1], it[1], it[2]) < 0.08);
    const bars = raw.filter((it) => it[0] === 'bar' && it[1].distanceTo(it[2]) > 0.2 && Math.min(segDist(H[0], it[1], it[2]), segDist(H[1], it[1], it[2])) < 0.2 && !cabled(it));
    const onBar = (it) => it[0] === 'plate' && bars.some((b) => segDist(it[1], b[1], b[2]) < 0.06);
    const dbsAt = raw.filter((it) => ['db', 'kb'].includes(it[0]) && nearHand(it[1]));
    if (!bars.length && !dbsAt.length) {
      const low = H.every((h, i) => h.y < p.F.hip[i].y + 0.03) && p.F.s.y > 0.7; // arms hanging by the sides
      if (low && (eq === 'db' || eq === 'kb')) return { ...p, items: [...raw, ...H.map((h) => (eq === 'kb' ? ['kb', h.clone()] : ['db', h.clone(), V(0, 0, 1)]))] };
      return p;
    }
    const keep = raw.filter((it) => !bars.includes(it) && !onBar(it) && !dbsAt.includes(it));
    const mid = H[0].clone().lerp(H[1], 0.5); const add = [];
    if (eq === 'kb') { if (two || dbsAt.length === 2 && !bars.length) H.forEach((h) => add.push(['kb', h.clone()])); else if (dbsAt.length === 1) add.push(['kb', dbsAt[0][1].clone()]); else add.push(['kb', mid]); }
    else if (eq === 'db') { if (dbsAt.length) add.push(...dbsAt); else H.forEach((h) => add.push(['db', h.clone(), H[1].clone().sub(H[0])])); }
    else if (eq === 'bar') { if (bars.length) add.push(...raw.filter((it) => bars.includes(it) || onBar(it))); else { const dd = H[1].clone().sub(H[0]).normalize(); add.push(['bar', mid.clone().addScaledVector(dd, -0.8), mid.clone().addScaledVector(dd, 0.8), 0.014], ['plate', mid.clone().addScaledVector(dd, -0.62), dd, 0.2], ['plate', mid.clone().addScaledVector(dd, 0.62), dd, 0.2]); } }
    else if (eq === 'plate') add.push(['plate', mid, p.F.f.clone(), 0.2]);
    else if (eq === 'dowel') { const b = bars[0]; if (b) add.push(['bar', b[1], b[2], 0.012, 'pad']); else { const dd = H[1].clone().sub(H[0]).normalize(); add.push(['bar', mid.clone().addScaledVector(dd, -0.7), mid.clone().addScaledVector(dd, 0.7), 0.012, 'pad']); } }
    else if (eq === 'band') { const f = p.feet[0].clone().lerp(p.feet[1], 0.5); f.y = 0.03; H.forEach((h) => add.push(['line', f, h.clone()])); }
    return { ...p, items: [...keep, ...add] };
  }
  // Seated version of a standing demo: lower the body onto a bench, keeping what is in the hands with it.
  function sitDown(p) {
    const F = p.F, pel = F.at(0, 0, 0);
    if (pel.y < 0.8 || variant.sitStart === false) return p;
    const d = V(0, 0.6 - pel.y, -0.05);
    const NF = frame(pel.clone().add(d), F.s.clone(), F.f.clone());
    const raw = typeof p.items === 'function' ? p.items(p.hands) : p.items || [];
    const H = p.hands; const nearHand = (v) => v?.isVector3 && Math.min(v.distanceTo(H[0]), v.distanceTo(H[1])) < 0.3;
    const mv = (v) => (v?.isVector3 ? v.clone().add(d) : v);
    const WT = ['db', 'kb', 'ball', 'bar', 'plate', 'rod'];
    const items = raw.filter((it) => !(it[0] === 'box' || it[0] === 'obox') || nearHand(it[1])).map((it) => (WT.includes(it[0]) || nearHand(it[1]) ? it.map(mv) : it));
    const px = pel.x, pz = pel.z + d.z;
    items.push(['box', V(px, 0.46, pz), [0.42, 0.08, 0.44]], ['box', V(px, 0.23, pz), [0.06, 0.46, 0.06], 0, 'steel']);
    return { ...p, F: NF, hands: H.map(mv), feet: [V(px + 0.2, 0.08, pz + 0.46), V(px - 0.2, 0.08, pz + 0.46)], kPole: [V(0.2, 0.3, 1), V(-0.2, 0.3, 1)], toe: [V(0.15, 0, 1), V(-0.15, 0, 1)], items };
  }
  function adjust(p, ph) {
    if (variant.sit) p = sitDown(p);
    if (variant.alt && !anim.alt) { const rest = 1 - ph.k; const st = anim.steps; p = altArm(p, rest, anim.pose(st[0][2], ph.k, variant, 0)); }
    if (variant.solo) p = soloArm(p, anim.alt ? 1 - (ph.k || 0) : 1);
    if (variant.soloLeg) p = soloLeg(p, anim.pose(anim.steps[0][2], ph.k, variant, 0));
    if (variant.eq) p = swapEq(p, variant.eq, variant.eq2);
    return p;
  }
  // ── Common mistakes, shown on demand: the same demo with one typical fault, then done right. ──
  const FAULTS = [
    [/squat|lunge|leg press|step-up|thruster|split|pistol|wall sit|jump/i, 'kneecave', 'Knees caving in'],
    [/deadlift|good morning|row|swing|rack pull|clean|snatch|hinge|back extension/i, 'roundback', 'Back rounding'],
    [/plank|push-up|bird dog|dead bug|hollow|climber|bear|shoulder taps/i, 'sag', 'Hips sagging'],
    [/bench|press|dip|fly/i, 'flare', 'Elbows flaring out'],
    [/^(?!.*\b(leg|wrist|nordic|sliding)\b).*(curl|lateral raise|front raise|shrug|upright|kickback|triceps extension)/i, 'swing', 'Swinging the body'],
  ];
  const faultOf = (a) => { for (const [re, k, t] of FAULTS) if (re.test(a.name)) return { k, t }; return { k: 'half', t: 'Half reps' }; };
  const rotAbout = (v, o, axis, ang) => v.clone().sub(o).applyAxisAngle(axis, ang).add(o);
  function withFault(p, k, t) {
    const F = p.F;
    if (k === 'kneecave') return { ...p, kPole: [0, 1].map((i) => F.r.clone().multiplyScalar(i === 0 ? -0.32 : 0.32).addScaledVector(F.f, 0.75)) };
    if (k === 'flare') return { ...p, ePole: [0, 1].map((i) => F.r.clone().multiplyScalar(i === 0 ? 1 : -1).addScaledVector(F.s, 0.15)) };
    if (k === 'roundback' || k === 'swing') {
      const ang = k === 'roundback' ? 0.38 : -0.24 * t; // forward slump, or rocking back as the weight comes up
      const s2 = F.s.clone().applyAxisAngle(F.r, ang), f2 = F.f.clone().applyAxisAngle(F.r, ang);
      const NF = frame(F.pelvis, s2, f2); const head = (p.head || F.s).clone().applyAxisAngle(F.r, ang * (k === 'roundback' ? 1.6 : 1));
      const hands = k === 'swing' ? p.hands.map((h) => rotAbout(h, F.pelvis, F.r, ang)) : p.hands;
      return { ...p, F: NF, head, hands };
    }
    if (k === 'sag') { const pel = F.pelvis.clone().add(V(0, -0.09, 0)); const s2 = F.neck.clone().sub(pel).normalize(); return { ...p, F: frame(pel, s2, F.f) }; }
    return p;
  }
  let mistake = false, lastMistake = false, tour = false, tourA = null;
  // Idle pose for the muscle map: standing tall, arms relaxed a little away from the body.
  const IDLE = { name: 'Muscle map', hl: [], cam: [0, 0.95, 0], zoom: 0.78, steps: [['', 1, 0, 0]], pose() {
    const F = frame(V(0, 0.98, 0), V(0, 1, 0), V(0, 0, 1));
    const hands = [1, -1].map((g, i) => F.sh[i].clone().add(V(g * 0.16, -(UA + FA) * 0.94, 0.04)));
    return { F, hands, feet: [V(0.12, 0.08, 0.04), V(-0.12, 0.08, 0.04)], ePole: [V(0.4, 0, -1), V(-0.4, 0, -1)], kPole: [V(0, 0, 1), V(0, 0, 1)], toe: [V(0.1, 0, 1), V(-0.1, 0, 1)], items: [] };
  } };
  let anim = null, variant = {}, clock = 0, playing = true, speed = 1, view = 'q', alive = true, lastLabel = '';
  const CAMS = { q: [2.2, 1.5, 2.6], f: [0, 1.25, 3.4], s: [3.4, 1.1, 0.01], b: [0, 1.25, -3.4] };
  function setView(mode) {
    view = mode; if (!anim) return;
    const c = anim.cam || [0, 1, 0]; const o = CAMS[mode]; const k = anim.zoom || 1; const low = anim.low ? 0.7 : 1;
    cam.position.set((c[0] + o[0] * k) * WS, (c[1] + o[1] * low * k) * WS, (c[2] + o[2] * k) * WS); controls.target.set(c[0] * WS, c[1] * WS, c[2] * WS); controls.update();
  }
  function setAnim(a, v = {}) {
    anim = a; variant = v || {}; clock = 0; lastLabel = '';
    for (const [k, ms] of Object.entries(GROUPS)) for (const m of ms) m.material = (a.hl || []).includes(k) ? glow : MAT.skin;
    curHL = a.hl || []; if (!heatMap) body?.highlight(curHL);
    setView(view);
  }
  function stepsOf() { return anim.steps; }
  function phaseAt(time) {
    const st = stepsOf(); const one = st.reduce((a, s) => a + s[1], 0); const alt = anim.alt || variant.alt; const total = alt ? one * 2 : one;
    let x = time % total; let k = 0; if (alt && x >= one) { x -= one; k = 1; }
    let i = 0; while (i < st.length - 1 && x > st[i][1]) { x -= st[i][1]; i++; }
    const s = st[i], u = Math.min(1, x / s[1]);
    return { i, u, k, label: s[0], t: lerp(s[2], s[3], ease(u)), steps: st };
  }
  function resize() { const w = container.clientWidth, h = container.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  const ro = new ResizeObserver(resize); ro.observe(container);
  let last = performance.now();
  function loop(now) {
    if (!alive) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (playing) clock += dt * speed;
    if (anim) {
      const ph = phaseAt(clock);
      const st = stepsOf(); const one = st.reduce((a, x) => a + x[1], 0) * (anim.alt || variant.alt ? 2 : 1);
      const flt = mistake && !heatMap ? faultOf(anim) : null; const wrong = flt && Math.floor(clock / one) % 2 === 0;
      const tt = wrong && flt.k === 'half' ? ph.t * 0.5 : ph.t;
      let pz = adjust(anim.pose(tt, ph.k, variant, clock), ph);
      if (wrong) pz = withFault(pz, flt.k, tt);
      if (body && flt) body.highlight(curHL, wrong ? 0xff4d3d : 0x3ddc84); else if (body && !heatMap && mistake !== lastMistake) body.highlight(curHL);
      lastMistake = mistake;
      const breath = /breath|inhale|exhale/i.test(ph.label) ? ph.t : (Math.sin(clock * 1.7) * 0.5 + 0.5) * 0.45;
      apply(pz, breath);
      if (ghostOn && ghostBody) { const t0 = st[0][2]; const g0 = adjust(anim.pose(t0, ph.k, variant, 0), { ...ph, t: t0 }); const J0 = solve(g0); J0.gripDir = gripDirs(typeof g0.items === 'function' ? g0.items(g0.hands) : g0.items || [], J0.gr); ghostBody.pose(J0); }
      const label = flt ? (wrong ? `✗ ${flt.t}` : `✓ ${ph.label}`) : ph.label;
      if (onPhase) onPhase({ ...ph, label, wrong }, label !== lastLabel); lastLabel = label;
    }
    if (tour) { // slow orbit around the person
      const tgt = controls.target; const dx = cam.position.x - tgt.x, dz = cam.position.z - tgt.z; const r = Math.hypot(dx, dz) || 3;
      if (tourA == null) tourA = Math.atan2(dx, dz); tourA += dt * 0.42; cam.position.x = tgt.x + Math.sin(tourA) * r; cam.position.z = tgt.z + Math.cos(tourA) * r;
    }
    controls.update(); renderer.render(scene, cam);
    requestAnimationFrame(loop);
  }
  resize(); if (heat) { setAnim(IDLE); setView('f'); } requestAnimationFrame(loop);
  return {
    setAnim, setView,
    setPlaying: (v) => { playing = v; }, setSpeed: (v) => { speed = v; }, seek: (c) => { clock = c; },
    /** Alternate a rep with the typical mistake (red) and a correct rep (green). Returns the mistake's name. */
    setMistake: (v) => { mistake = !!v; clock = 0; return anim ? faultOf(anim).t : ''; },
    faultName: () => (anim ? faultOf(anim).t : ''),
    setGhost: (v) => { ghostOn = !!v; if (ghostOn) makeGhost(); else if (ghostBody) ghostBody.root.visible = false; },
    setTour: (v) => { tour = !!v; tourA = null; },
    /** Muscle map: colour each muscle 0..1 (red → amber → green). */
    setHeat: (m) => { heatMap = m; body?.heat(m); },
    get playing() { return playing; },
    destroy() { alive = false; ro.disconnect(); controls.dispose(); renderer.dispose(); renderer.forceContextLoss?.(); renderer.domElement.remove(); },
  };
}
