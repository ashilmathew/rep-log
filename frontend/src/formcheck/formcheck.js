// Video form check: runs a pose model on this device, counts reps and checks form rules for the movement.
// BlazePose (33 points, more accurate) is used when it loads; MoveNet is the fallback. Nothing is uploaded.
import * as tf from '@tensorflow/tfjs-core';
import '@tensorflow/tfjs-backend-webgl';
import '@tensorflow/tfjs-backend-cpu';
import { loadGraphModel } from '@tensorflow/tfjs-converter';
import { getPose, resetPose, to17 } from './blazepose.js';

const SIZE = 256; // MoveNet Thunder input
// The model is served by the Rep Log server (the website host only takes small uploads).
const modelBase = () => ((typeof window !== 'undefined' && (window.replogBase?.() || window.REPLOG_API)) || import.meta.env?.VITE_API_URL || '').replace(/\/$/, '');
export const KP = ['nose', 'leye', 'reye', 'lear', 'rear', 'lsh', 'rsh', 'lelb', 'relb', 'lwr', 'rwr', 'lhip', 'rhip', 'lkn', 'rkn', 'lank', 'rank'];
export const BONES = [[5, 6], [5, 7], [7, 9], [6, 8], [8, 10], [5, 11], [6, 12], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [0, 5], [0, 6]];
const I = Object.fromEntries(KP.map((k, i) => [k, i]));

let modelP = null;
export function loadModel(onProgress) {
  if (!modelP) {
    modelP = (async () => {
      try { await tf.setBackend('webgl'); } catch { await tf.setBackend('cpu'); }
      await tf.ready();
      return loadGraphModel(`${modelBase()}/models/movenet-thunder.json`, { onProgress });
    })().catch((e) => { modelP = null; throw e; });
  }
  return modelP;
}

// One frame: letterbox into a square, run the model, map keypoints back to video pixels.
function detect(model, src, w, h, cv) {
  const s = Math.min(SIZE / w, SIZE / h), dw = w * s, dh = h * s, ox = (SIZE - dw) / 2, oy = (SIZE - dh) / 2;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#000'; g.fillRect(0, 0, SIZE, SIZE); g.drawImage(src, ox, oy, dw, dh);
  const out = tf.tidy(() => model.predict(tf.cast(tf.expandDims(tf.browser.fromPixels(cv), 0), 'int32')));
  const a = out.dataSync(); out.dispose();
  const pts = [];
  for (let k = 0; k < 17; k++) pts.push({ x: (a[k * 3 + 1] * SIZE - ox) / s, y: (a[k * 3] * SIZE - oy) / s, c: a[k * 3 + 2] });
  return pts;
}

// BlazePose if it loads on this device, otherwise null (and MoveNet is used).
async function blaze(opts) {
  try { return await getPose(opts); } catch (e) { console.warn('BlazePose unavailable, using MoveNet', e); return null; }
}
const NOBODY = Array.from({ length: 17 }, () => ({ x: 0, y: 0, c: 0 }));

const seek = (v, t) => new Promise((res) => { const on = () => { v.removeEventListener('seeked', on); res(); }; v.addEventListener('seeked', on); v.currentTime = t; });

// Step through the video and collect a pose for each sampled frame.
export async function trackVideo(video, { fps = 10, maxSec = 75, onProgress, signal, accurate = false, engine = 'auto' } = {}) {
  const bp = engine === 'movenet' ? null : await blaze({ complexity: accurate ? 2 : 1 });
  if (bp) resetPose();
  const model = bp ? null : await loadModel();
  const w = video.videoWidth, h = video.videoHeight;
  const dur = Math.min(video.duration || 0, maxSec);
  const cv = document.createElement('canvas'); cv.width = SIZE; cv.height = SIZE;
  const frames = []; let prev = null;
  for (let t = 0; t <= dur; t += 1 / fps) {
    if (signal?.aborted) throw new Error('cancelled');
    await seek(video, Math.min(t, Math.max(0, (video.duration || 0) - 0.01)));
    const raw = bp ? (to17(await bp.run(video), w, h)?.pts || prev || NOBODY) : detect(model, video, w, h, cv);
    // Light smoothing: each point eases toward the new reading, faster when the model is confident.
    // (BlazePose's own smoothing assumes real-time playback, so it's off: frames here are stepped through.)
    const pts = raw.map((p, k) => { if (!prev) return p; const q = prev[k]; const a = p.c > 0.4 ? 0.65 : 0.35; return { x: q.x + (p.x - q.x) * a, y: q.y + (p.y - q.y) * a, c: p.c }; });
    frames.push({ t, pts }); prev = pts;
    onProgress?.(Math.min(1, t / (dur || 1)));
    if (frames.length % 6 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  // 3-frame median on every point: one glitchy frame (a swapped or jumping joint) can't fake a fault.
  const med3 = (a, b, c) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
  const clean = frames.map((f, i) => {
    if (i === 0 || i === frames.length - 1) return f;
    const A = frames[i - 1].pts, C = frames[i + 1].pts;
    return { t: f.t, pts: f.pts.map((p, k) => ({ x: med3(A[k].x, p.x, C[k].x), y: med3(A[k].y, p.y, C[k].y), c: med3(A[k].c, p.c, C[k].c) })) };
  });
  return { frames: clean, w, h, dur, fps, engine: bp ? 'BlazePose' : 'MoveNet' };
}

/* ── Geometry ── */
const ang = (a, b, c) => { const v1 = [a.x - b.x, a.y - b.y], v2 = [c.x - b.x, c.y - b.y]; const d = Math.hypot(...v1) * Math.hypot(...v2) || 1; return (Math.acos(Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1]) / d))) * 180) / Math.PI; };
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, c: Math.min(a.c, b.c) });
const fromVert = (top, bot) => (Math.atan2(Math.abs(top.x - bot.x), bot.y - top.y) * 180) / Math.PI; // 0 = upright, 90 = flat
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };

// Which movement pattern to check, from the exercise name.
export function patternOf(name) {
  const n = String(name || '').toLowerCase();
  if (/leg curl|nordic|leg extension|calf|plank|carry|walk|hold|stretch|breath|rolling|swim|bike|row(ing)? machine|erg/.test(n)) return null;
  if (/pull-?up|chin-?up|muscle-up|inverted row/.test(n)) return 'pullup';
  if (/push-?up|bench press|floor press|chest press|\bdips?\b|incline press|decline press|dumbbell press(?!.*(shoulder|overhead|seated|standing))/.test(n)) return 'push';
  if (/overhead press|shoulder press|military|push press|arnold|landmine press|z press|strict press|pike push|seated (dumbbell|db) press|standing (dumbbell|db) press/.test(n)) return 'press';
  if (/lunge|split squat|step-up|bulgarian/.test(n)) return 'lunge';
  if (/squat|leg press|hack|pistol|wall sit/.test(n)) return 'squat';
  if (/deadlift|\brdl\b|romanian|good morning|swing|hinge|pull-through|hip thrust|glute bridge/.test(n)) return 'hinge';
  if (/curl/.test(n)) return 'curl';
  if (/lateral raise|front raise|\by raise|upright row/.test(n)) return 'raise';
  if (/pulldown|pullover/.test(n)) return 'pulldown';
  if (/\brow\b/.test(n)) return 'row';
  if (/pushdown|extension|skull|kickback|french press|jm press/.test(n)) return 'elbow';
  return 'generic';
}
const PATTERN_LABEL = { squat: 'Squat pattern', lunge: 'Lunge pattern', hinge: 'Hip hinge', push: 'Push-up / bench', press: 'Overhead press', pullup: 'Pull-up', curl: 'Curl', raise: 'Raise', row: 'Row', pulldown: 'Pulldown', elbow: 'Triceps extension', generic: 'General movement' };
export const CAMERA_TIP = {
  squat: 'Film from the side, hip height, whole body in frame. Film from the front too to check the knees.',
  lunge: 'Film from the side, whole body in frame.',
  hinge: 'Film from the side, whole body in frame.',
  push: 'Film from the side, low to the floor (or bench height), whole body in frame.',
  press: 'Film from the side or front, head to hips in frame, arms included at the top.',
  pullup: 'Film from the front or side with the bar and your feet in frame.',
  curl: 'Film from the side, head to knees in frame.',
  raise: 'Film from the front, head to hips in frame.',
  row: 'Film from the side, head to knees in frame.',
  pulldown: 'Film from the side or front, head to hips in frame.',
  elbow: 'Film from the side, head to hips in frame.',
  generic: 'Film from the side with your whole body in frame.',
};

// Measures per frame, using the side of the body the camera sees best.
function measures(f) {
  const p = f.pts;
  const L = p[I.lsh].c + p[I.lelb].c + p[I.lhip].c + p[I.lkn].c + p[I.lank].c + p[I.lwr].c;
  const R = p[I.rsh].c + p[I.relb].c + p[I.rhip].c + p[I.rkn].c + p[I.rank].c + p[I.rwr].c;
  const s = L >= R ? 'l' : 'r'; const o = s === 'l' ? 'r' : 'l';
  const g = (k) => p[I[s + k]]; const go = (k) => p[I[o + k]];
  const sh = g('sh'), el = g('elb'), wr = g('wr'), hp = g('hip'), kn = g('kn'), an = g('ank');
  const shM = mid(p[I.lsh], p[I.rsh]), hpM = mid(p[I.lhip], p[I.rhip]);
  const torsoLen = dist(shM, hpM) || 1;
  const shoulderW = dist(p[I.lsh], p[I.rsh]);
  return {
    side: s, frontal: shoulderW / torsoLen > 0.55,
    knee: ang(hp, kn, an), hip: ang(sh, hp, kn), elbow: ang(sh, el, wr), elbowO: ang(go('sh'), go('elb'), go('wr')),
    armUp: ang(hp, sh, wr), armUpO: ang(go('hip'), go('sh'), go('wr')),
    torso: fromVert(shM, hpM), body: ang(sh, hp, an),
    hipBelowKnee: hp.y - kn.y, hipY: hp.y, shY: sh.y, wrY: wr.y, noseY: p[I.nose].y, kneeX: kn.x, ankX: an.x, hipX: hp.x, shX: sh.x, elX: el.x,
    earSh: dist(p[I[s + 'ear']] || p[I.nose], sh) / torsoLen, torsoLen,
    kneesIn: (dist(p[I.lkn], p[I.rkn]) / (dist(p[I.lank], p[I.rank]) || 1)),
    sag: hp.y - (sh.y + (an.y - sh.y) * ((hp.x - sh.x) / ((an.x - sh.x) || 1))), // + = hips below the shoulder–ankle line
    conf: s === 'l' ? L / 6 : R / 6, hipSway: hpM.x,
  };
}

// Reps from a joint-angle signal: a rep is a full trip away from the start position and back.
function findReps(ts, sig, startHigh) {
  const lo = pct(sig, 0.08), hi = pct(sig, 0.92); const range = hi - lo;
  if (range < 18) return { reps: [] };
  const toward = (a, b) => (startHigh ? a < b : a > b); // a is further from the start position than b
  const top = startHigh ? hi : lo;
  const tOut = startHigh ? hi - range * 0.6 : lo + range * 0.6;
  const tBack = startHigh ? hi - range * 0.28 : lo + range * 0.28;
  const reps = []; let out = false, i0 = 0, iPeak = 0, lastEnd = 0;
  for (let i = 0; i < sig.length; i++) {
    const v = sig[i];
    if (!out && toward(v, tOut)) {
      out = true; iPeak = i;
      // The rep starts when you last left the start position (within 15% of the range from it).
      i0 = i; while (i0 > lastEnd && Math.abs(sig[i0 - 1] - top) > range * 0.15) i0--; if (i0 > lastEnd) i0--;
    } else if (out) {
      if (toward(v, sig[iPeak])) iPeak = i;
      if (!toward(v, tBack)) {
        let iEnd = i; while (iEnd + 1 < sig.length && Math.abs(sig[iEnd] - top) > range * 0.15 && toward(sig[iEnd], sig[iEnd + 1])) iEnd++; // back at the start position
        if (ts[iEnd] - ts[i0] >= 0.8) reps.push({ i0, iPeak, iEnd, t0: ts[i0], tPeak: ts[iPeak], t1: ts[iEnd], peak: sig[iPeak] }); // shorter is tracking noise
        out = false; lastEnd = iEnd; i = iEnd;
      }
    }
  }
  return { reps };
}

const SIGNAL = {
  squat: ['knee', true], lunge: ['knee', true], hinge: ['hip', true], push: ['elbow', true], press: ['elbow', false], pullup: ['elbow', true],
  curl: ['elbow', true], raise: ['armUp', false], row: ['elbow', true], pulldown: ['elbow', true], elbow: ['elbow', false], generic: ['knee', true],
};

// The full analysis: reps, per-rep numbers and the form findings, each with the time it happens.
export function analyse(track, name) {
  const pattern = patternOf(name) || 'generic';
  const ms = track.frames.map(measures);
  const ts = track.frames.map((f) => f.t);
  const conf = median(ms.map((m) => m.conf));
  const frontal = ms.filter((m) => m.frontal).length > ms.length / 2;
  let [key, startHigh] = SIGNAL[pattern];
  if (pattern === 'generic') { const cand = ['knee', 'hip', 'elbow', 'armUp']; key = cand.sort((a, b) => (pct(ms.map((m) => m[b]), 0.9) - pct(ms.map((m) => m[b]), 0.1)) - (pct(ms.map((m) => m[a]), 0.9) - pct(ms.map((m) => m[a]), 0.1)))[0]; startHigh = key !== 'armUp'; }
  if (pattern === 'elbow' && median(ms.map((m) => m.elbow)) > 120) startHigh = false;
  const sig = ms.map((m) => m[key]);
  const { reps } = findReps(ts, sig, startHigh);
  const issues = []; const good = [];
  const flag = (rep, id, text, sev = 2) => issues.push({ rep, id, text, sev, t: reps[rep - 1]?.tPeak ?? 0 });
  const per = reps.map((r, ri) => {
    const seg = ms.slice(r.i0, r.iEnd + 1); const at = ms[r.iPeak];
    const down = r.tPeak - r.t0, upT = r.t1 - r.tPeak;
    const out = { n: ri + 1, t0: r.t0, t1: r.t1, tPeak: r.tPeak, down, up: upT, peak: Math.round(r.peak), notes: [] };
    const say = (id, text, sev) => { out.notes.push(text); flag(ri + 1, id, text, sev); };
    if (pattern === 'squat') {
      out.metric = `Knee angle ${Math.round(at.knee)}°`;
      if (!frontal) {
        if (at.hipBelowKnee < -0.06 * at.torsoLen && at.knee > 105) say('shallow', 'Shallow: hips stayed well above the knees', 2);
        if (at.torso > 55) say('lean', `Chest dropped forward (${Math.round(at.torso)}° lean)`, 2);
      } else {
        const minIn = Math.min(...seg.map((m) => m.kneesIn));
        if (minIn < 0.78) say('valgus', 'Knees caved in on the way up', 3);
        const sway = Math.max(...seg.map((m) => m.hipSway)) - Math.min(...seg.map((m) => m.hipSway));
        if (sway > 0.35 * at.torsoLen) say('shift', 'Hips shifted to one side', 2);
      }
    }
    if (pattern === 'lunge') {
      out.metric = `Front knee ${Math.round(at.knee)}°`;
      if (at.knee > 115) say('shallow', 'Not deep enough: aim for the back knee near the floor', 2);
      if (at.torso > 30) say('lean', `Torso leaned forward ${Math.round(at.torso)}°`, 1);
    }
    if (pattern === 'hinge') {
      out.metric = `Hip angle ${Math.round(at.hip)}°`;
      const kneeMin = Math.min(...seg.map((m) => m.knee));
      if (/romanian|rdl|good morning|stiff/i.test(name) && kneeMin < 135) say('squaty', 'Knees bent too much: keep it a hinge, not a squat', 2);
      const top = ms[r.iEnd]; if (top.hip < 158 && !/swing/i.test(name)) say('lockout', 'Didn\'t finish tall: squeeze the glutes to stand all the way up', 1);
      // Hips rising faster than shoulders off the bottom.
      const k = Math.min(r.iEnd, r.iPeak + Math.max(2, Math.round((r.iEnd - r.iPeak) / 3)));
      const dHip = ms[r.iPeak].hipY - ms[k].hipY, dSh = ms[r.iPeak].shY - ms[k].shY;
      if (/deadlift|good morning/i.test(name) && dHip > 0 && dHip > 1.8 * Math.max(dSh, 1) && dHip > 0.08 * at.torsoLen) say('hipsup', 'Hips shot up first: push the floor away and lift chest and hips together', 3);
    }
    if (pattern === 'push') {
      out.metric = `Elbow ${Math.round(at.elbow)}°`;
      if (at.elbow > 105) say('shallow', 'Partial rep: lower until the elbows reach about 90°', 2);
      if (/push-?up/i.test(name) && !frontal) {
        const wf = seg.reduce((a, m) => (m.body < a.body ? m : a), seg[0]);
        if (wf.body < 155) say('hips', wf.sag > 0 ? 'Hips sagged: squeeze the glutes and brace' : 'Hips piked up: lower them into one straight line', 3);
      }
      const lock = ms[r.iEnd].elbow; if (lock < 145) say('lockout', 'Didn\'t press to straight arms at the top', 1);
    }
    if (pattern === 'press') {
      out.metric = `Elbow ${Math.round(at.elbow)}° at the top`;
      if (at.elbow < 150) say('lockout', 'Not locked out overhead', 2);
      if (Math.max(...seg.map((m) => m.torso)) > 18 && !frontal) say('lean', 'Leaned back to press: brace the abs and squeeze the glutes', 2);
      if (at.wrY > at.noseY) say('low', 'Hands finished below head height', 2);
    }
    if (pattern === 'pullup') {
      out.metric = `Elbow ${Math.round(at.elbow)}° at the top`;
      if (at.noseY > at.wrY + 0.05 * at.torsoLen) say('chin', 'Chin didn\'t clear the bar', 2);
      const bottom = Math.max(ms[r.i0].elbow, ms[r.iEnd].elbow); if (bottom < 150) say('dead', 'Not starting from straight arms', 1);
      const sway = Math.max(...seg.map((m) => m.hipX)) - Math.min(...seg.map((m) => m.hipX)); if (sway > 0.6 * at.torsoLen) say('kip', 'Swinging (kipping): keep the legs still', 2);
    }
    if (pattern === 'curl') {
      out.metric = `Elbow ${Math.round(at.elbow)}° at the top`;
      const sw = Math.max(...seg.map((m) => m.torso)) - Math.min(...seg.map((m) => m.torso)); if (sw > 12) say('swing', `Body swing (${Math.round(sw)}°): stand still and let the arms work`, 2);
      const drift = Math.max(...seg.map((m) => Math.abs(m.elX - m.shX))) / at.torsoLen; if (drift > 0.45 && !frontal) say('elbow', 'Elbows drifted forward: keep them by your sides', 1);
      if (Math.max(ms[r.i0].elbow, ms[r.iEnd].elbow) < 140) say('half', 'Not lowering all the way between reps', 1);
    }
    if (pattern === 'raise') {
      out.metric = `Arm ${Math.round(at.armUp)}° from the side`;
      if (at.armUp > 110) say('high', 'Raised above shoulder height', 1);
      if (at.armUp < 65) say('low', 'Short range: lift to about shoulder height', 1);
      const shrug = Math.min(...seg.map((m) => m.earSh)) / (ms[r.i0].earSh || 1); if (shrug < 0.72) say('shrug', 'Shrugging toward the ears', 2);
      const sw = Math.max(...seg.map((m) => m.torso)) - Math.min(...seg.map((m) => m.torso)); if (sw > 12) say('swing', 'Body swing to get the weight up', 2);
    }
    if (pattern === 'row' || pattern === 'pulldown') {
      out.metric = `Elbow ${Math.round(at.elbow)}°`;
      if (at.elbow > 110) say('short', 'Short pull: bring the elbows further back', 1);
      const sw = Math.max(...seg.map((m) => m.torso)) - Math.min(...seg.map((m) => m.torso)); if (sw > (pattern === 'row' ? 15 : 20)) say('swing', `Torso rocked ${Math.round(sw)}° to move the weight`, 2);
    }
    if (pattern === 'elbow') {
      out.metric = `Elbow ${Math.round(at.elbow)}°`;
      if ((startHigh ? ms[r.iEnd].elbow : at.elbow) < 150) say('lockout', 'Not reaching full extension', 1);
    }
    if (!out.metric) out.metric = `${key} ${Math.round(at[key])}°`;
    if (down < 0.5 && ['squat', 'push', 'hinge', 'lunge', 'curl', 'raise', 'row', 'pulldown', 'elbow'].includes(pattern)) say('fast', `Fast lowering (${down.toFixed(1)} s): control it for 2 s`, 1);
    return out;
  });
  // Consistency across the set.
  if (per.length >= 3) {
    const peaks = per.map((p) => p.peak); const spread = Math.max(...peaks) - Math.min(...peaks);
    if (spread > 22) issues.push({ rep: 0, id: 'range', text: `Range changed a lot between reps (${spread}° difference). Later reps got ${startHigh ? 'shallower' : 'shorter'}.`, sev: 2, t: per[per.length - 1].tPeak });
    else good.push('Range of motion stayed consistent across the set');
    const downs = per.map((p) => p.down); if (median(downs) >= 1.2) good.push(`Controlled lowering, about ${median(downs).toFixed(1)} s per rep`);
  }
  const ids = new Set(issues.map((x) => x.id));
  if (pattern === 'squat' && !frontal && !ids.has('shallow') && per.length) good.push('Good depth');
  if (pattern === 'push' && !ids.has('shallow') && per.length) good.push('Good depth on the push');
  if (pattern === 'push' && !ids.has('hips') && per.length && !frontal && /push-?up/i.test(name)) good.push('Straight body line');
  if (['curl', 'raise', 'row'].includes(pattern) && !ids.has('swing') && per.length) good.push('No body swing');
  if (pattern === 'hinge' && !ids.has('hipsup') && per.length && /deadlift/i.test(name)) good.push('Hips and chest rose together');
  if (pattern === 'press' && !ids.has('lockout') && per.length) good.push('Full lockout overhead');
  // Group repeated findings into a short list of fixes, worst first.
  const byId = {}; for (const x of issues) { (byId[x.id] ||= { ...x, reps: [] }).reps.push(x.rep); }
  const fixes = Object.values(byId).sort((a, b) => b.sev * b.reps.length - a.sev * a.reps.length);
  const penalty = issues.reduce((a, x) => a + x.sev * 4, 0) / Math.max(1, per.length) * 2.2;
  const score = per.length ? Math.max(20, Math.min(100, Math.round(100 - penalty))) : null;
  const warnings = [];
  if (conf < 0.35) warnings.push('Your body was hard to see in much of the video. Use better light and keep your whole body in frame.');
  if (!per.length) warnings.push('No clear reps found. Film the whole set from the side with your whole body in frame.');
  if (frontal && ['squat', 'hinge', 'push', 'lunge', 'curl', 'row'].includes(pattern)) warnings.push('This looks like a front view. Depth and back angle are checked best from the side.');
  return { pattern, label: PATTERN_LABEL[pattern], view: frontal ? 'front' : 'side', reps: per, issues, fixes, good, score, warnings, conf };
}

// ── Posture from one side-on photo ──────────────────────────────────────────
// Uses the side facing the camera: ear, shoulder, hip, knee and ankle. Angles are against true vertical.
// Pelvic tilt can't be measured from these points, so the app uses self-tests for it instead.
const deg = (r) => (r * 180) / Math.PI;
export async function postureFromImage(img) {
  const w = img.naturalWidth || img.videoWidth || img.width, h = img.naturalHeight || img.videoHeight || img.height;
  const bp = await blaze({ complexity: 2, still: true });
  let pts;
  if (bp) pts = to17(await bp.run(img), w, h)?.pts;
  else { const cv = document.createElement('canvas'); cv.width = SIZE; cv.height = SIZE; pts = detect(await loadModel(), img, w, h, cv); }
  if (!pts) return { ok: false, pts: NOBODY, use: [3, 5, 11, 13, 15], msg: "Couldn't find a person in the photo. Stand side-on, head to feet in the frame, in good light." };
  const side = (k) => pts[k];
  const L = [3, 5, 11, 13, 15], R = [4, 6, 12, 14, 16];
  const conf = (ix) => ix.reduce((a, k) => a + side(k).c, 0) / ix.length;
  const use = conf(L) >= conf(R) ? L : R;
  const [ear, sh, hip, kn, an] = use.map(side);
  const c = Math.min(...[ear, sh, hip, kn, an].map((p) => p.c));
  const torso = Math.hypot(sh.x - hip.x, sh.y - hip.y) || 1;
  if (c < 0.25) return { ok: false, pts, use, msg: "Couldn't see your whole body clearly. Stand side-on, head to feet in the frame, in good light and fitted clothes." };
  const shSpread = Math.abs(pts[5].x - pts[6].x) / torso;
  if (pts[5].c > 0.3 && pts[6].c > 0.3 && shSpread > 0.45) return { ok: false, pts, use, msg: 'This looks like a front or angled view. Turn so your side faces the camera.' };
  // Which way you face: the nose is in front of the ear.
  const f = Math.sign(pts[0].x - ear.x) || 1;
  const lean = (a, b) => deg(Math.atan2(f * (a.x - b.x), b.y - a.y)); // + = a is in front of b
  const head = lean(ear, sh);          // ear ahead of shoulder
  const trunk = lean(sh, hip);         // shoulders ahead of hips (slouch) or behind (sway back)
  const hipOver = lean(hip, an);       // hips pushed forward of ankles (sway)
  // Knee: + bent forward of the hip–ankle line, − pushed back (locked out).
  const t = ((kn.y - hip.y) / ((an.y - hip.y) || 1));
  const lineX = hip.x + (an.x - hip.x) * t;
  const knee = deg(Math.atan2(f * (kn.x - lineX), Math.abs(an.y - hip.y) || 1));
  const lvl = (v, a, b) => (v >= b ? 2 : v >= a ? 1 : 0);
  return {
    ok: true, pts, use, f,
    m: {
      head: { v: Math.round(head), lvl: lvl(head, 15, 25) },
      trunk: { v: Math.round(trunk), lvl: Math.max(lvl(trunk, 8, 15), lvl(-trunk, 8, 15)) },
      sway: { v: Math.round(hipOver), lvl: lvl(hipOver, 6, 10) },
      knee: { v: Math.round(knee), lvl: lvl(-knee, 3, 6) },
    },
  };
}

// Get a pose model ready: BlazePose if this device can run it, otherwise download MoveNet.
export async function prepare(onProgress, accurate = false) {
  if (await blaze({ complexity: accurate ? 2 : 1 })) return 'BlazePose';
  await loadModel(onProgress);
  return 'MoveNet';
}

// Double-check: the same video through both models. Faults both models find are kept; the rest are "possible".
export function mergeChecks(a, b) {
  const ids = new Set(b.fixes.map((f) => f.id));
  const agreed = a.fixes.filter((f) => ids.has(f.id));
  const seen = new Set(agreed.map((f) => f.id));
  const possible = [...a.fixes, ...b.fixes].filter((f) => !seen.has(f.id) && (seen.add(f.id), true));
  const score = a.score != null && b.score != null ? Math.round((a.score + b.score) / 2) : a.score ?? b.score;
  return { ...a, fixes: agreed, possible, score, good: a.good.filter((g) => b.good.includes(g)), both: true, repsOther: b.reps.length };
}
