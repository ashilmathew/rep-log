// MediaPipe BlazePose (Apache-2.0): 33 body points, 3D world points and a body outline mask.
// The small loader scripts are served from this site (/mp/), the model, WebAssembly and data files from the API server.
const API = () => ((typeof window !== 'undefined' && (window.replogBase?.() || window.REPLOG_API)) || import.meta.env?.VITE_API_URL || '').replace(/\/$/, '');
const locate = (f) => (/\.js$/.test(f) ? `/mp/${f}` : `${API()}/models/mp/${f}`);
// BlazePose index for each of the 17 points the form check uses (same order as MoveNet / COCO).
export const TO17 = [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

let scriptP = null;
function loadScript() {
  if (window.Pose) return Promise.resolve();
  return scriptP || (scriptP = new Promise((ok, bad) => {
    const s = document.createElement('script'); s.src = '/mp/pose.js'; s.async = true;
    s.onload = () => (window.Pose ? ok() : bad(new Error('Pose model script did not load')));
    s.onerror = () => { scriptP = null; bad(new Error('Pose model script did not load')); };
    document.head.appendChild(s);
  }));
}

let inst = null, opts = '', waiting = null;
// complexity: 1 = full (fast, for videos), 2 = heavy (most accurate, for photos).
export async function getPose({ complexity = 1, still = false, mask = false, smooth = false } = {}) {
  if (globalThis.__fcEngine === 'movenet') throw new Error('MoveNet forced');
  await loadScript();
  if (!inst) {
    inst = new window.Pose({ locateFile: locate });
    inst.onResults((r) => { const f = waiting; waiting = null; if (f) f.ok(r); });
  }
  const key = `${complexity}|${still}|${mask}|${smooth}`;
  if (key !== opts) {
    inst.setOptions({ modelComplexity: complexity, staticImageMode: still, smoothLandmarks: smooth && !still, enableSegmentation: mask, smoothSegmentation: false, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    opts = key;
  }
  await inst.initialize();
  return {
    run: (image) => new Promise((ok, bad) => {
      waiting = { ok };
      const t = setTimeout(() => { if (waiting) { waiting = null; bad(new Error('The pose model took too long')); } }, 30000);
      inst.send({ image }).then(() => clearTimeout(t), (e) => { clearTimeout(t); waiting = null; bad(e); });
    }),
  };
}
// Reset tracking between videos so one clip's last pose doesn't leak into the next.
export function resetPose() { try { inst?.reset(); } catch { /* older builds */ } }

// Results → the 17 points (pixels), plus heels and toes.
export function to17(res, w, h) {
  const L = res?.poseLandmarks;
  if (!L) return null;
  const P = (i) => ({ x: L[i].x * w, y: L[i].y * h, c: L[i].visibility ?? 0.5 });
  return { pts: TO17.map(P), heel: [P(29), P(30)], toe: [P(31), P(32)], world: res.poseWorldLandmarks || null };
}
