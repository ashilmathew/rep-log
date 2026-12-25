// Form coach: standalone page that browses every 3D exercise demo.
import { mountViewer } from '../form3d/rig.js';
import { ANIMS, animFor } from '../form3d/anims.js';
import { ENC, ENC_FAM, ENC_CH, ENC_TAGS } from '../encyclopedia.js';

// Exercises listed on the page: plan exercises first, then home versions, then the rest of the library.
const LIST = [
  ['Upper & push', ['Flat barbell bench press', 'Incline dumbbell press', 'Machine chest press', 'Seated DB shoulder press', 'Dumbbell lateral raise', 'Cable lateral raise', 'Low-to-high cable fly', 'High-to-low cable fly', 'Overhead cable triceps extension', 'Rope pushdown', 'Triceps pushdown (one arm)']],
  ['Pull', ['Lat pulldown', 'Close-grip lat pulldown', 'Single-arm cable pulldown', 'Straight-arm pulldown', 'Seated cable row', 'Chest-supported row', 'Archer row', 'Reverse pec deck', 'Hammer curl', 'Dumbbell curl', 'Cable curl', 'Chest-supported biceps curl', 'Machine biceps curl', 'Reverse curl', 'Wrist curl', 'Light dumbbell shrugs']],
  ['Legs', ['Leg press', 'Leg extension', 'Seated leg curl', 'Supported split squat', 'Bulgarian split squat', 'Glute bridge / hip thrust', 'Standing calf raise', 'Goblet box squat']],
  ['More chest & arms', ['Dumbbell fly', 'Incline dumbbell fly', 'Decline bench press', 'Parallel bar dips', 'Bench dips', 'JM press (triceps)', 'Dumbbell French press (triceps)', 'Triceps kickback', 'Cable triceps kickback', 'Upright row (wide grip, cable)', 'Bayesian cable curl', 'Barbell drag curl', 'Zottman curl']],
  ['More back', ['Chin-up', 'Barbell row', 'Pendlay row', 'Meadows row', 'Seal row', 'Rack pull', 'Dead hang']],
  ['Hinges & glutes', ['Romanian deadlift', 'Dumbbell Romanian deadlift', 'Single-leg RDL', 'Deadlift', 'Good morning', 'Kettlebell swing', 'Cable pull-through', 'Hip thrust machine', 'Cable glute kickback', 'Hip abduction machine', 'Hip adduction machine', '45° back extension', 'Glute-ham raise']],
  ['More legs', ['Back squat', 'Front squat', 'Pendulum squat', 'Belt squat', 'Sissy squat', 'Curtsy lunge', 'Donkey calf raise', 'Tibialis raise']],
  ['More core', ['Hanging knee raise', 'Hanging leg raise', "Captain's chair knee raise", 'Cable crunch', 'Ab wheel rollout', 'Cable woodchop', 'Reverse crunch', 'Decline crunch', 'Russian twist']],
  ['Core', ['Dead bug', 'Bird dog', 'Side plank', 'Plank', 'Pallof press', 'McGill curl-up']],
  ['Home', ['Push-up', 'Knee push-up', 'Incline push-up (hands on a table)', 'Wide push-up', 'Diamond push-up', 'Decline push-up', 'Pike push-up', 'Table triceps extension', 'Inverted row under a table', 'Prone lat pulldown', 'Prone Y-T raise', 'Side-lying lateral raise', 'Doorframe biceps curl', 'Bodyweight squat', 'Box squat to a chair', 'Reverse lunge', 'Bodyweight split squat', 'Wall sit', 'Sliding leg curl', 'Glute bridge', 'Single-leg glute bridge', 'Single-leg calf raise', 'Towel wring']],
  ['Home core', ['Plank shoulder taps', 'Hollow hold', 'Heel taps (lying)', 'Superman hold']],
  ['Cardio', ['Jumping jacks', 'Step jacks (low impact)', 'High knees', 'High knee march', 'Butt kicks', 'Mountain climbers (slow)', 'Skater hops', 'Shadow boxing', 'Burpee (step-back)', 'Squat jumps', 'Jump rope', 'Walk / easy cardio']],
  ['Stretch & mobility', ['Arm circles', 'Cat-cow', "Child's pose", 'Kneeling hip flexor stretch', 'Lying hamstring stretch (towel)', 'Figure-4 glute stretch', 'Knee-to-chest stretch', 'Doorway chest stretch', 'Cross-body shoulder stretch', 'Overhead triceps stretch', 'Standing quad stretch', 'Wall calf stretch', 'Thoracic open book']],
];
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

let current = null, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, speed = 1;
const viewer = mountViewer($('view'), {
  onPhase(ph, changed) {
    if (changed) $('phase').textContent = ph.label;
    const bars = $('tempo').children;
    for (let k = 0; k < bars.length; k++) bars[k].firstChild.style.width = (k < ph.i ? 100 : k === ph.i ? ph.u * 100 : 0) + '%';
  },
});
viewer.setPlaying(playing);

// Every exercise for the "All exercises" tab: encyclopedia entries, library exercises tagged with a family, then the rest.
const LV = { b: 'Beginner', i: 'Intermediate', a: 'Advanced' };
const GYMRE = /barbell|machine|cable|smith|pulldown|leg press|pec deck|hack|pendulum|belt squat|t-bar|ez|landmine|sled|erg|treadmill|elliptical|captain|preacher|glute-ham|45°|rack|trap bar|plate/i;
const ALL = new Map();
for (const [name, fam, lvl, , , , , x] of ENC) ALL.set(name, { name, fam, lvl, home: !!x.home });
for (const [name, [fam, lvl]] of Object.entries(ENC_TAGS)) if (!ALL.has(name)) ALL.set(name, { name, fam, lvl, home: !GYMRE.test(name) });
const homeSet = new Set(LIST.filter((g) => /home|cardio|stretch/i.test(g[0])).flatMap((g) => g[1]));
for (const n of LIST.flatMap((g) => g[1])) if (!ALL.has(n)) ALL.set(n, { name: n, fam: null, lvl: null, home: homeSet.has(n) || !GYMRE.test(n) });
for (const e of ALL.values()) e.demo = !!animFor(e.name);
const famsByCh = ENC_CH.map(() => []);
ENC_FAM.forEach(([ch], fi) => famsByCh[ch].push(fi));
const byFam = new Map(); const other = [];
for (const e of ALL.values()) { if (e.fam == null) other.push(e); else { if (!byFam.has(e.fam)) byFam.set(e.fam, []); byFam.get(e.fam).push(e); } }
const chip = (e) => `<button data-n="${esc(e.name)}" data-l="${e.lvl || ''}" data-h="${e.home ? 1 : 0}"${e.demo ? '' : ' disabled title="No 3D demo yet"'}>${esc(e.name)}${e.lvl ? `<i class="lv l${e.lvl}">${LV[e.lvl][0]}</i>` : ''}</button>`;
const chHtml = ENC_CH.map((ch, ci) => {
  const fams = famsByCh[ci].filter((fi) => byFam.has(fi));
  const n = fams.reduce((a, fi) => a + byFam.get(fi).length, 0);
  return `<details class="ch"><summary><span>${esc(ch)}</span><em>${n}</em></summary>${fams.map((fi) => `<div class="fam"><h4>${esc(ENC_FAM[fi][1])}</h4><p>${esc(ENC_FAM[fi][2])}</p><div class="chips">${byFam.get(fi).map(chip).join('')}</div></div>`).join('')}</details>`;
}).join('') + (other.length ? `<details class="ch"><summary><span>More from Rep Log</span><em>${other.length}</em></summary><div class="fam"><div class="chips">${other.map(chip).join('')}</div></div></details>` : '');
$('all').innerHTML = `<div class="filters" role="group" aria-label="Level"><button data-lf="" class="on">All levels</button><button data-lf="b">Beginner</button><button data-lf="i">Intermediate</button><button data-lf="a">Advanced</button></div><div class="filters" role="group" aria-label="Place"><button data-pf="" class="on">Home &amp; gym</button><button data-pf="1">Home</button><button data-pf="0">Gym</button><label class="demo"><input type="checkbox" id="onlyDemo" checked> Only with 3D demo</label></div><div class="chlist">${chHtml}</div>`;
const nDemo = [...ALL.values()].filter((e) => e.demo).length;
$('tabAll').textContent = `All · ${ALL.size}`;
$('count').textContent = `${nDemo} exercises with a 3D demo`;
let lf = '', pf = '', tab = 'quick';
function applyFilter() {
  const q = $('q').value.toLowerCase().trim(), only = $('onlyDemo').checked;
  document.querySelectorAll('#picker button').forEach((b) => { b.hidden = q && !b.dataset.n.toLowerCase().includes(q); });
  document.querySelectorAll('#picker .grp').forEach((g) => { g.hidden = ![...g.querySelectorAll('button')].some((b) => !b.hidden); });
  document.querySelectorAll('#all .chips button').forEach((b) => {
    b.hidden = (q && !b.dataset.n.toLowerCase().includes(q)) || (lf && b.dataset.l !== lf) || (pf && b.dataset.h !== pf) || (only && b.disabled);
  });
  document.querySelectorAll('#all .fam').forEach((f) => { f.hidden = ![...f.querySelectorAll('button')].some((b) => !b.hidden); });
  document.querySelectorAll('#all details.ch').forEach((d) => {
    const vis = [...d.querySelectorAll('.chips button')].filter((b) => !b.hidden).length;
    d.hidden = !vis; d.querySelector('em').textContent = vis; if (q) d.open = vis > 0;
  });
}
function setTab(t) {
  tab = t; $('picker').hidden = t !== 'quick'; $('all').hidden = t !== 'all';
  $('tabQuick').classList.toggle('on', t === 'quick'); $('tabAll').classList.toggle('on', t === 'all');
  $('tabQuick').setAttribute('aria-selected', t === 'quick'); $('tabAll').setAttribute('aria-selected', t === 'all');
  try { localStorage.setItem('formcoach.tab', t); } catch { /* optional */ }
}
$('tabQuick').addEventListener('click', () => setTab('quick'));
$('tabAll').addEventListener('click', () => setTab('all'));
$('all').addEventListener('click', (e) => {
  const f = e.target.closest('button[data-lf],button[data-pf]');
  if (f) { const k = 'lf' in f.dataset ? 'lf' : 'pf'; if (k === 'lf') lf = f.dataset.lf; else pf = f.dataset.pf; f.parentNode.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === f)); applyFilter(); return; }
  const b = e.target.closest('.chips button[data-n]'); if (b && !b.disabled) { choose(b.dataset.n); $('view').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
});
$('all').addEventListener('change', applyFilter);
try { setTab(localStorage.getItem('formcoach.tab') === 'all' ? 'all' : 'quick'); } catch { setTab('quick'); }


function choose(name) {
  const m = animFor(name) || { anim: ANIMS.lateral, variant: {} };
  current = name; viewer.setAnim(m.anim, m.variant);
  $('title').textContent = name; $('muscles').textContent = m.anim.muscles === 'cardio' ? 'Cardio' : `Working: ${m.anim.muscles}`;
  $('cues').innerHTML = m.anim.cues.map((c) => `<li>${esc(c)}</li>`).join('');
  $('mistakes').innerHTML = m.anim.bad.map((c) => `<li>${esc(c)}</li>`).join('');
  const total = m.anim.steps.reduce((a, s) => a + s[1], 0);
  $('tempo').innerHTML = m.anim.steps.map((s) => `<i style="flex:${s[1] / total}"><u></u></i>`).join('');
  $('tempoTxt').textContent = m.anim.steps.filter((s) => s[2] !== s[3] || (m.anim.tempo && /^(Pause|Squeeze)$/.test(s[0]) && s[1] >= 1)).map((s) => `${s[0]} ${s[1]} s`).join(' · ') + (m.anim.alt ? ' · alternate sides' : '') + (m.anim.tempo ? ` · tempo ${m.anim.tempo.label}` : '');
  document.querySelectorAll('#picker button,#all .chips button').forEach((b) => b.classList.toggle('on', b.dataset.n === name));
  const e = ALL.get(name);
  $('meta').textContent = e && e.fam != null ? `${e.lvl ? LV[e.lvl] + ' · ' : ''}${ENC_FAM[e.fam][1]} — ${ENC_FAM[e.fam][2]}` : '';
  try { localStorage.setItem('formcoach.ex', name); } catch { /* optional */ }
  if (location.hash.slice(1) !== slug(name)) history.replaceState(null, '', '#' + slug(name));
  window.claude?.hot?.snapshot?.(() => ({ ex: name }));
}
const byHash = () => { const h = location.hash.slice(1); return h ? [...ALL.keys()].find((n) => slug(n) === h && ALL.get(n).demo) : undefined; };
$('picker').addEventListener('click', (e) => { const b = e.target.closest('button[data-n]'); if (b) { choose(b.dataset.n); $('view').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } });
$('q').addEventListener('input', applyFilter);
document.querySelectorAll('[data-cam]').forEach((b) => b.addEventListener('click', () => { viewer.setView(b.dataset.cam); document.querySelectorAll('[data-cam]').forEach((x) => x.classList.toggle('on', x === b)); }));
$('play').addEventListener('click', () => { playing = !playing; viewer.setPlaying(playing); $('play').textContent = playing ? '❚❚' : '▶'; $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play'); });
$('speed').addEventListener('click', () => { speed = speed === 1 ? 0.5 : speed === 0.5 ? 0.25 : 1; viewer.setSpeed(speed); $('speed').textContent = `${speed}×`; });
addEventListener('hashchange', () => { const n = byHash(); if (n && n !== current) choose(n); });
window.__fcSeek = (c) => viewer.seek(c); // jump to a moment in the rep (used for testing)
window.__fcChoose = choose;

let saved = null; try { saved = localStorage.getItem('formcoach.ex'); } catch { /* optional */ }
const start = (d) => { applyFilter(); choose(byHash() || d?.ex || saved || 'Dumbbell lateral raise'); if (!playing) $('play').textContent = '▶'; };
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
