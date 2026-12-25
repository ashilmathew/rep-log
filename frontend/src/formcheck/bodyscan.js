// Body scan: BlazePose's body outline from a front and a side view, scaled by your height, gives the width and
// depth of the neck, chest, waist, hips, arms and thighs. Widths + depths → circumferences (ellipse) → body-fat
// estimates (US Navy and RFM formulas). An estimate, not a DEXA scan.
import { getPose, resetPose } from './blazepose.js';

const P = (L, i, w, h) => ({ x: L[i].x * w, y: L[i].y * h, c: L[i].visibility ?? 0 });
const avg = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, c: Math.min(a.c, b.c) });
const ellipse = (wd, dp) => { const a = wd / 2, b = dp / 2; return Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))); };
const r1 = (v) => Math.round(v * 10) / 10;

function frameCanvas(src) {
  const w = src.naturalWidth || src.videoWidth || src.width, h = src.naturalHeight || src.videoHeight || src.height;
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(src, 0, 0, w, h);
  return c;
}
function readMask(res, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(res.segmentationMask, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, m = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) m[i] = d[i * 4] > 127 ? 1 : 0;
  return m;
}
// The run of body pixels on row y that contains (or is nearest to) x.
function run(m, w, y, x) {
  y = Math.round(y); x = Math.round(x);
  if (y < 0 || y * w >= m.length) return null;
  const row = (i) => m[y * w + i];
  let s = -1;
  for (let k = 0; k < w * 0.06 && s < 0; k++) { if (x + k < w && row(x + k)) s = x + k; else if (x - k >= 0 && row(x - k)) s = x - k; }
  if (s < 0) return null;
  let l = s, r = s;
  while (l > 0 && row(l - 1)) l--;
  while (r < w - 1 && row(r + 1)) r++;
  return [l, r];
}
const width = (m, w, y, x) => { const r = run(m, w, y, x); return r ? r[1] - r[0] + 1 : 0; };
// Narrowest / widest run across a band of rows.
function bandRun(m, w, y0, y1, x, pick) {
  let best = null;
  for (let y = Math.round(Math.min(y0, y1)); y <= Math.max(y0, y1); y += 1) {
    const r = run(m, w, y, x); if (!r) continue;
    const wd = r[1] - r[0] + 1;
    if (!best || (pick === 'min' ? wd < best.wd : wd > best.wd)) best = { y, wd, r };
  }
  return best;
}
function bodySpan(m, w, h, x0, x1) {
  let top = -1, bot = -1;
  const xa = Math.max(0, Math.round(x0)), xb = Math.min(w - 1, Math.round(x1));
  for (let y = 0; y < h && top < 0; y++) for (let x = xa; x <= xb; x += 2) if (m[y * w + x]) { top = y; break; }
  for (let y = h - 1; y >= 0 && bot < 0; y--) for (let x = xa; x <= xb; x += 2) if (m[y * w + x]) { bot = y; break; }
  return [top, bot];
}

async function analyse(img) {
  const pose = await getPose({ complexity: 2, still: true, mask: true });
  const cv = frameCanvas(img); const w = cv.width, h = cv.height;
  const res = await pose.run(cv);
  if (!res.poseLandmarks || !res.segmentationMask) return null;
  const L = (i) => P(res.poseLandmarks, i, w, h);
  return { cv, w, h, L, m: readMask(res, w, h), raw: res.poseLandmarks };
}
const shoulderSpread = (L, w, h) => {
  const ls = P(L, 11, w, h), rs = P(L, 12, w, h), lh = P(L, 23, w, h), rh = P(L, 24, w, h);
  return Math.abs(ls.x - rs.x) / (Math.abs((ls.y + rs.y) / 2 - (lh.y + rh.y) / 2) || 1);
};

// Front: widths. Side: depths. Both scaled with the person's height in pixels.
export function measure(F, S, { heightCm, sex = 'm', weightKg = null }) {
  const out = { warnings: [] };
  const lv = (V) => {
    const sh = avg(V.L(11), V.L(12)), hip = avg(V.L(23), V.L(24)), ear = avg(V.L(7), V.L(8)), kn = avg(V.L(25), V.L(26));
    const xs = [11, 12, 23, 24, 27, 28].map((i) => V.L(i).x);
    const pad = (Math.max(...xs) - Math.min(...xs)) * 0.6 + V.w * 0.05;
    // Top: follow the outline straight up from the nose to the top of the head. Bottom: the lowest heel or toe.
    const nose = V.L(0);
    let top = Math.round(nose.y);
    const on = (y) => { for (let dx = -3; dx <= 3; dx++) if (V.m[y * V.w + Math.round(nose.x) + dx]) return true; return false; };
    while (top > 0 && on(top - 1)) top--;
    if (top >= nose.y - 2) top = Math.round(nose.y - (ear.y > 0 ? Math.abs(sh.y - ear.y) * 0.9 : 0)); // outline missing: estimate
    const foot = Math.max(...[27, 28, 29, 30, 31, 32].map((i) => V.L(i).y));
    const [, bot] = bodySpan(V.m, V.w, V.h, Math.min(...xs) - pad, Math.max(...xs) + pad);
    const bottom = bot > foot && bot - foot < (foot - top) * 0.04 ? bot : foot + (foot - top) * 0.01;
    const torso = hip.y - sh.y;
    return { sh, hip, ear, kn, top, bottom, torso, cmPx: heightCm / Math.max(1, bottom - top), cx: (sh.x + hip.x) / 2 };
  };
  const f = lv(F), s = lv(S);
  if (f.top < 2 || s.top < 2) out.warnings.push('The top of your head looks cut off. Keep a little space above your head.');
  if (f.bottom > F.h - 3 || s.bottom > S.h - 3) out.warnings.push('Your feet look cut off. Keep a little space below your feet.');
  // Levels as fractions of the torso, the same in both views.
  const at = (V, l, name) => ({
    neck: [l.sh.y - 0.15 * (l.sh.y - l.ear.y), l.sh.y - 0.6 * (l.sh.y - l.ear.y)],
    shoulders: [l.sh.y - 0.04 * l.torso, l.sh.y + 0.08 * l.torso],
    chest: [l.sh.y + 0.22 * l.torso, l.sh.y + 0.32 * l.torso],
    waist: [l.hip.y - 0.26 * l.torso, l.hip.y - 0.18 * l.torso],
    hips: [l.hip.y - 0.02 * l.torso, l.hip.y + 0.22 * l.torso],
  })[name];
  const pick = { neck: 'min', shoulders: 'max', chest: 'max', waist: 'min', hips: 'max' };
  const sites = {};
  for (const k of ['neck', 'shoulders', 'chest', 'waist', 'hips']) {
    const [a, b] = at(F, f, k), [c, d] = at(S, s, k);
    const fr = bandRun(F.m, F.w, a, b, f.cx, pick[k]);
    const sr = bandRun(S.m, S.w, c, d, s.cx, pick[k]);
    if (!fr || !sr) continue;
    const wcm = fr.wd * f.cmPx, dcm = sr.wd * s.cmPx;
    sites[k] = { w: r1(wcm), d: r1(dcm), cm: r1(ellipse(wcm, dcm)), fy: fr.y, fr: fr.r, sy: sr.y, sr: sr.r };
  }
  // Arms merged with the body in the front view make chest, waist and hip widths too big.
  const wr = [F.L(15), F.L(16)], el = [F.L(13), F.L(14)];
  if (sites.waist && [...wr, ...el].some((p) => p.x > sites.waist.fr[0] && p.x < sites.waist.fr[1] && Math.abs(p.y - sites.waist.fy) < f.torso * 0.6)) {
    out.warnings.push('Your arms touch your body in the front view, so chest, waist and hips read too wide. Hold your arms out a little, like an A.');
    out.armsMerged = true;
  }
  // Arms and thighs: front widths, treated as round.
  const limb = (a, b, t) => { const y = a.y + (b.y - a.y) * t, x = a.x + (b.x - a.x) * t; const r = run(F.m, F.w, y, x); return r ? { y, r, wd: r[1] - r[0] + 1 } : null; };
  for (const [k, a, b, t] of [['armL', 11, 13, 0.55], ['armR', 12, 14, 0.55], ['thighL', 23, 25, 0.3], ['thighR', 24, 26, 0.3]]) {
    const x = limb(F.L(a), F.L(b), t);
    if (!x) continue;
    let wd = x.wd;
    // Legs touching: the run spans both thighs, so split it at the middle.
    if (k.startsWith('thigh') && x.r[0] < f.cx && x.r[1] > f.cx) wd = k === 'thighL' ? x.r[1] - f.cx : f.cx - x.r[0];
    // An arm run that reaches the body's centre is merged with the torso.
    if (k.startsWith('arm') && x.r[0] < f.cx && x.r[1] > f.cx) continue;
    sites[k] = { w: r1(wd * f.cmPx), cm: r1(Math.PI * wd * f.cmPx), fy: x.y, fr: x.r };
  }
  out.sites = sites;
  const W = sites.waist?.cm, N = sites.neck?.cm, Hp = sites.hips?.cm, Hc = heightCm;
  const lg = Math.log10;
  const navy = W && N && W > N ? (sex === 'f' ? (Hp ? 495 / (1.29579 - 0.35004 * lg(W + Hp - N) + 0.221 * lg(Hc)) - 450 : null) : 495 / (1.0324 - 0.19077 * lg(W - N) + 0.15456 * lg(Hc)) - 450) : null;
  const rfm = W ? (sex === 'f' ? 76 : 64) - 20 * (Hc / W) : null;
  const ests = [navy, rfm].filter((v) => v != null && v > 2 && v < 60);
  if (ests.length) {
    const est = ests.reduce((a, b) => a + b, 0) / ests.length;
    out.bf = { navy: navy && r1(navy), rfm: rfm && r1(rfm), est: r1(est), lo: r1(Math.max(2, Math.min(...ests) - 3)), hi: r1(Math.max(...ests) + 3) };
    if (weightKg) { out.fatKg = r1(weightKg * est / 100); out.leanKg = r1(weightKg - out.fatKg); }
  }
  const S_ = sites;
  out.ratios = {
    vtaper: S_.shoulders && S_.waist ? Math.round((S_.shoulders.cm / S_.waist.cm) * 100) / 100 : null,
    chestWaist: S_.chest && S_.waist ? Math.round((S_.chest.cm / S_.waist.cm) * 100) / 100 : null,
    waistHeight: S_.waist ? Math.round((S_.waist.cm / Hc) * 100) / 100 : null,
    arms: S_.armL && S_.armR ? Math.round(((S_.armL.cm - S_.armR.cm) / ((S_.armL.cm + S_.armR.cm) / 2)) * 1000) / 10 : null,
    thighs: S_.thighL && S_.thighR ? Math.round(((S_.thighL.cm - S_.thighR.cm) / ((S_.thighL.cm + S_.thighR.cm) / 2)) * 1000) / 10 : null,
  };
  out.levels = { f, s };
  return out;
}

export async function scanPhotos(front, side, opts) {
  const F = await analyse(front), S = await analyse(side);
  if (!F || !S) return { ok: false, msg: `Couldn't find a person in the ${!F ? 'front' : 'side'} photo. Stand back so your whole body is in frame, in good light.` };
  const sf = shoulderSpread(F.raw, F.w, F.h), ss = shoulderSpread(S.raw, S.w, S.h);
  if (sf < ss) return { ok: false, msg: 'The front and side photos look swapped. Pick the photo facing the camera as the front one.' };
  if (ss > 0.45) return { ok: false, msg: "The side photo isn't side-on enough. Turn 90° so your shoulder faces the camera." };
  return { ok: true, F, S, ...measure(F, S, opts) };
}

const seek = (v, t) => new Promise((res) => { const on = () => { v.removeEventListener('seeked', on); res(); }; v.addEventListener('seeked', on); v.currentTime = t; });
// A video where you face the camera, then turn to the side: the frame with the widest shoulders is the front view,
// the narrowest is the side view.
export async function scanVideo(video, opts, onProgress) {
  const quick = await getPose({ complexity: 1, still: false });
  resetPose();
  const dur = Math.min(video.duration || 0, 20), cands = [];
  for (let t = 0.2; t <= dur; t += 1 / 3) {
    await seek(video, Math.min(t, Math.max(0, video.duration - 0.05)));
    const res = await quick.run(video);
    const L = res.poseLandmarks;
    if (L && [11, 12, 23, 24, 27, 28].every((i) => (L[i].visibility ?? 0) > 0.3)) cands.push({ t, spread: shoulderSpread(L, video.videoWidth, video.videoHeight) });
    onProgress?.(Math.min(0.8, (t / (dur || 1)) * 0.8));
  }
  if (cands.length < 3) return { ok: false, msg: "Couldn't follow your whole body in the video. Stand further back, in good light, head to feet in frame." };
  cands.sort((a, b) => b.spread - a.spread);
  const fT = cands[0].t, sT = cands[cands.length - 1].t;
  await seek(video, fT); const fc = frameCanvas(video);
  await seek(video, sT); const sc = frameCanvas(video);
  onProgress?.(0.9);
  return scanPhotos(fc, sc, opts);
}
