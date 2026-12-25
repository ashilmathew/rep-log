// Rep detection from a wrist- or bar-mounted IMU (MPU6050), plus EMG activation.
// Pure logic, no browser APIs, so it can be tested in Node with synthetic data.

export const RATE = 50; // samples per second from the sensor
const G = 9.81;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Exercises where the working (concentric) half moves the sensor DOWN. */
export const concentricDown = (name = '') => /pull-?down|push-?down|straight-arm|crunch|leg curl|pullover|face down|hip thrust down/i.test(name);

/**
 * new RepEngine({ concDown, minRom, emgMode, mvc })
 * push(sample) with sample = { a:[x,y,z] in g, w:[x,y,z] in deg/s, env, rms } every 1/RATE s.
 * Read .reps (this set), .live (current velocity, phase, emg %), .resting.
 */
export class RepEngine {
  constructor(o = {}) {
    this.concDown = !!o.concDown; this.minRom = o.minRom ?? 0.08; this.emgMode = o.emgMode || 'off'; this.mvc = o.mvc || 0;
    this.up = null; this.v = 0; this.still = 0; this.t = 0;
    this.seg = null; this.prevSeg = null; this.reps = []; this.idle = 0;
    this.base = null; this.emgWin = []; this.live = { v: 0, phase: 'rest', emg: 0, emgPct: null };
  }
  resetSet() { this.reps = []; this.seg = null; this.prevSeg = null; }
  emgValue(s) { return this.emgMode === 'raw' ? s.rms ?? 0 : this.emgMode === 'env' ? s.env ?? 0 : 0; }
  push(s) {
    const dt = 1 / RATE; this.t += dt;
    const a = s.a, w = s.w || [0, 0, 0];
    const amag = len(a), wmag = len(w);
    // 1) Which way is up, in the sensor's own frame: follow the gyro, pulled gently toward the accelerometer.
    if (!this.up) this.up = norm(a);
    else {
      const r = w.map((x) => (x * Math.PI) / 180 * dt);
      const u = this.up; // rotate the up-vector against the sensor's rotation
      this.up = norm([u[0] + (u[1] * r[2] - u[2] * r[1]), u[1] + (u[2] * r[0] - u[0] * r[2]), u[2] + (u[0] * r[1] - u[1] * r[0])]);
      const k = Math.abs(amag - 1) < 0.08 ? 0.04 : 0.004;
      const an = norm(a); this.up = norm(this.up.map((x, i) => x * (1 - k) + an[i] * k));
    }
    // 2) Vertical acceleration → velocity, with a gentle leak and a reset whenever the sensor is still.
    const av = (dot(a, this.up) - 1) * G;
    this.v += av * dt; this.v -= this.v * dt * 0.35;
    const quiet = Math.abs(amag - 1) < 0.035 && wmag < 10;
    this.still = quiet ? this.still + dt : 0;
    if (this.still > 0.6 || (this.still > 0.25 && Math.abs(this.v) < 0.12)) this.v *= 0.6; // resting (constant-speed motion can look still for a moment, so wait)
    // 3) EMG: resting baseline follows the lowest level; activation is relative to your max (MVC).
    const e = this.emgValue(s);
    if (this.emgMode !== 'off') {
      this.base = this.base == null ? e : e < this.base ? this.base + (e - this.base) * 0.2 : this.base + (e - this.base) * 0.0005;
      const act = Math.max(0, e - this.base);
      this.live.emg = act; this.live.emgPct = this.mvc > 0 ? Math.min(150, (act / this.mvc) * 100) : null;
    }
    // 4) Split motion into up and down strokes; a concentric stroke that travels far enough is a rep.
    const vth = 0.05, dir = this.v > vth ? 1 : this.v < -vth ? -1 : 0;
    if (dir !== 0) {
      this.idle = 0;
      if (!this.seg || this.seg.dir !== dir) {
        if (this.seg) this.endSeg();
        this.seg = { dir, t0: this.t, disp: 0, vpk: 0, emg: [], };
      }
    } else { this.idle += dt; if (this.seg && this.idle > 0.35) { this.endSeg(); this.seg = null; } }
    if (this.seg) {
      this.seg.disp += this.v * dt; this.seg.vpk = Math.max(this.seg.vpk, Math.abs(this.v));
      if (this.emgMode !== 'off') this.seg.emg.push(this.live.emg);
    }
    this.live.v = this.v; this.live.phase = !this.seg ? 'rest' : (this.seg.dir === 1) !== this.concDown ? 'up' : 'down';
    this.resting = this.idle > 6;
    return this.live;
  }
  endSeg() {
    const sg = this.seg; if (!sg) return;
    const rom = Math.abs(sg.disp), dur = this.t - sg.t0;
    if (rom < this.minRom * 0.6 || dur < 0.15) return; // jitter
    const conc = (sg.dir === 1) !== this.concDown;
    if (conc && rom >= this.minRom && dur < 6) {
      const ecc = this.prevSeg && !this.prevSeg.conc ? this.prevSeg : null;
      const emgAll = [...(ecc?.emg || []), ...sg.emg];
      const emgMean = emgAll.length ? emgAll.reduce((x, y) => x + y, 0) / emgAll.length : null;
      const emgPeak = emgAll.length ? Math.max(...emgAll) : null;
      const pct = (x) => (x == null || !(this.mvc > 0) ? null : Math.round((x / this.mvc) * 100));
      this.reps.push({ rom: +(rom * 100).toFixed(1), mcv: +(rom / dur).toFixed(2), pv: +sg.vpk.toFixed(2), tc: +dur.toFixed(2), te: ecc ? +ecc.dur.toFixed(2) : null, emg: pct(emgMean), emgPk: pct(emgPeak), raw: emgMean });
    }
    this.prevSeg = { conc, dur, emg: sg.emg };
  }
  /** Summary for logging: count, mean velocity, velocity loss (first-best vs last), ROM, activation. */
  summary() {
    const r = this.reps; if (!r.length) return null;
    const best = Math.max(...r.slice(0, 3).map((x) => x.mcv)), last = r[r.length - 1].mcv;
    const avg = (k) => { const xs = r.map((x) => x[k]).filter((x) => x != null); return xs.length ? +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2) : null; };
    return { reps: r.length, mcv: avg('mcv'), loss: Math.max(0, Math.round((1 - last / best) * 100)), rom: avg('rom'), emg: avg('emg') != null ? Math.round(avg('emg')) : null };
  }
}

/** Fake sensor for trying the feature without hardware: a set of reps that slows down as you tire. */
export function demoStream({ reps = 8, rom = 0.42, concDown = false, emg = true } = {}) {
  const tilt = [0.35, -0.2, 0.92]; const up = norm(tilt); // sensor worn at an angle
  let t = 0;
  // Keyframes [t0, t1, y0, y1, kind, rep]: 2 s rest, then reps (lowering 1.4 s, pause, lifting slows 0.8 → 1.5 s), then rest.
  const top = concDown ? 0 : rom, bottom = concDown ? rom : 0; // y measured upward
  let tt = 2; const timeline = [[0, 2, top, top, 'rest']];
  for (let i = 0; i < reps; i++) {
    const tc = 0.8 + (0.7 * i) / Math.max(1, reps - 1);
    timeline.push([tt, tt + 1.4, top, bottom, 'ecc', i]); tt += 1.4;
    timeline.push([tt, tt + 0.2, bottom, bottom, 'hold', i]); tt += 0.2;
    timeline.push([tt, tt + tc, bottom, top, 'conc', i]); tt += tc;
    timeline.push([tt, tt + 0.3, top, top, 'hold', i]); tt += 0.3;
  }
  timeline.push([tt, tt + 1e9, top, top, 'rest']);
  const segAt = (x) => timeline.find(([a, b]) => x >= a && x < b) || timeline[0];
  const posAt = (x) => { const [a, b, y0, y1] = segAt(x); const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return y0 + (y1 - y0) * (1 - Math.cos(Math.PI * u)) / 2; };
  const rnd = (s) => (Math.random() - 0.5) * s;
  return {
    duration: tt + 3,
    next() {
      const dt = 1 / RATE; const h = 1e-3;
      const acc = (posAt(t + h) - 2 * posAt(t) + posAt(t - h)) / (h * h) / G; // upward linear accel in g
      const seg = segAt(t);
      const working = seg[4] === 'conc' || seg[4] === 'ecc';
      const fatigue = seg[5] != null ? seg[5] / reps : 0.5;
      const env = 220 + (working ? (seg[4] === 'conc' ? 1500 : 900) * (0.7 + 0.5 * fatigue) : 40) + rnd(60);
      const s = { a: up.map((x) => x * (1 + acc) + rnd(0.012)), w: [rnd(3), rnd(3), rnd(3)], env: emg ? env : 0, rms: emg ? env * 0.6 : 0 };
      t += dt; return s;
    },
  };
}
