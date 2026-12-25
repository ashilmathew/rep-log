// Rep Log sensor: an ESP32 + MPU6050 (+ optional EMG) over Bluetooth Low Energy, or a demo stream.
// One connection for the whole app; components subscribe to changes.
import { RepEngine, demoStream, RATE, concentricDown } from './engine.js';

export const SERVICE = '7e1a0001-5a1d-4c0e-9b6a-7265706c6f67';
export const DATA_CHAR = '7e1a0002-5a1d-4c0e-9b6a-7265706c6f67';
export const supported = () => typeof navigator !== 'undefined' && !!navigator.bluetooth;

const LS = 'gymlog.sensor';
const load = () => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch { return {}; } };
const save = (x) => { try { localStorage.setItem(LS, JSON.stringify(x)); } catch { /* private mode */ } };

let cfg = { emgMode: 'off', muscle: 'Biceps', mvc: {}, autoLog: false, ...load() };
let state = { status: 'off', name: '', demo: false, error: '', reps: [], live: { v: 0, phase: 'rest', emg: 0, emgPct: null }, resting: true, exercise: '', calib: null, rate: 0 };
const subs = new Set();
let ver = 0; let snap = { ...state, cfg };
const emit = () => { ver++; snap = { ...state, cfg, ver }; subs.forEach((f) => f()); };
let engine = null, device = null, demoTimer = null, lastEmit = 0, calib = null, pkts = 0, rateT = 0;

function makeEngine() { engine = new RepEngine({ concDown: concentricDown(state.exercise), emgMode: cfg.emgMode, mvc: cfg.mvc[cfg.muscle] || 0 }); }

function onSample(s) {
  if (!engine) makeEngine();
  const before = engine.reps.length;
  const live = engine.push(s);
  pkts++;
  if (calib) { calib.vals.push(engine.live.emg); if (performance.now() > calib.end) finishCalib(); }
  const now = performance.now();
  if (now - rateT > 1000) { state.rate = Math.round((pkts * 1000) / (now - rateT || 1)); pkts = 0; rateT = now; }
  if (engine.reps.length !== before || now - lastEmit > 100 || engine.resting !== state.resting) {
    lastEmit = now; state = { ...state, reps: engine.reps.slice(), live: { ...live }, resting: engine.resting }; emit();
  }
}

// Packet: u16 seq, i16 ax ay az (1/4096 g), i16 gx gy gz (1/65.5 °/s), u16 envelope, u16 rms  = 18 bytes
function onPacket(ev) {
  const d = ev.target.value; if (d.byteLength < 18) return;
  const i16 = (o) => d.getInt16(o, true), u16 = (o) => d.getUint16(o, true);
  onSample({ a: [i16(2) / 4096, i16(4) / 4096, i16(6) / 4096], w: [i16(8) / 65.5, i16(10) / 65.5, i16(12) / 65.5], env: u16(14), rms: u16(16) });
}

export async function connect() {
  if (!supported()) throw new Error('This browser has no Bluetooth. Open Rep Log in Chrome on Android or a computer.');
  disconnect();
  state = { ...state, status: 'connecting', error: '', demo: false }; emit();
  try {
    device = await navigator.bluetooth.requestDevice({ filters: [{ services: [SERVICE] }, { namePrefix: 'RepLog' }], optionalServices: [SERVICE] });
    device.addEventListener('gattserverdisconnected', () => { if (state.status === 'on') { state = { ...state, status: 'lost' }; emit(); } });
    const server = await device.gatt.connect();
    const ch = await (await server.getPrimaryService(SERVICE)).getCharacteristic(DATA_CHAR);
    ch.addEventListener('characteristicvaluechanged', onPacket);
    await ch.startNotifications();
    makeEngine(); state = { ...state, status: 'on', name: device.name || 'Rep sensor' }; emit();
  } catch (e) {
    state = { ...state, status: 'off', error: e?.name === 'NotFoundError' ? '' : e?.message || String(e) }; emit();
  }
}

export function connectDemo() {
  disconnect();
  makeEngine(); state = { ...state, status: 'on', demo: true, name: 'Demo sensor', error: '' }; emit();
  let st = demoStream({ concDown: concentricDown(state.exercise), emg: cfg.emgMode !== 'off' }); let t = 0;
  demoTimer = setInterval(() => { for (let k = 0; k < 5; k++) { onSample(st.next()); t += 1 / RATE; } if (t > st.duration + 6) { st = demoStream({ concDown: concentricDown(state.exercise), emg: cfg.emgMode !== 'off' }); t = 0; } }, 100);
}

export function disconnect() {
  if (demoTimer) { clearInterval(demoTimer); demoTimer = null; }
  try { device?.gatt?.connected && device.gatt.disconnect(); } catch { /* already gone */ }
  device = null; engine = null;
  if (state.status !== 'off') { state = { ...state, status: 'off', demo: false, reps: [], name: '' }; emit(); }
}

/** Which exercise the next set is: sets the movement direction for rep counting. */
export function setExercise(name) {
  if (name === state.exercise) return;
  state = { ...state, exercise: name };
  if (engine) { engine.concDown = concentricDown(name); }
  emit();
}
export function resetSet() { engine?.resetSet(); state = { ...state, reps: [] }; emit(); }
export function summary() { return engine?.summary() || null; }
export function setCfg(p) { cfg = { ...cfg, ...p }; save(cfg); if (engine) { engine.emgMode = cfg.emgMode; engine.mvc = cfg.mvc[cfg.muscle] || 0; } emit(); }

/** 5-second maximal squeeze: the 95th percentile of activation becomes this muscle's 100 %. */
export function calibrate(secs = 5) { calib = { end: performance.now() + secs * 1000, vals: [] }; state = { ...state, calib: { until: calib.end } }; emit(); }
function finishCalib() {
  const v = calib.vals.slice().sort((a, b) => a - b); calib = null;
  const mvc = v.length ? v[Math.floor(v.length * 0.95)] : 0;
  state = { ...state, calib: null };
  if (mvc > 5) setCfg({ mvc: { ...cfg.mvc, [cfg.muscle]: mvc } }); else { state = { ...state, error: 'No muscle signal: check the electrodes and that EMG output is set.' }; emit(); }
}

export function subscribe(f) { subs.add(f); return () => subs.delete(f); }
export const getSnapshot = () => snap;
export { concentricDown };
