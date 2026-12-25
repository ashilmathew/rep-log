import React, { useState, useEffect, useRef, useMemo, useId, useSyncExternalStore } from 'react';
import * as SENSOR from './sensor/index.js';
import qrcode from 'qrcode-generator';
import { formFor } from './form3d/map.js';
import { ENC, ENC_FAM, ENC_CH, ENC_TAGS } from './encyclopedia.js';

/* ───────────────────────── Plans and templates ───────────────────────── */

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const DAY_LABEL = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const rid = () => Math.random().toString(36).slice(2, 9);

// kind: c = compound (2–3 min rest, +2.5 kg jumps), i = isolation (60–90 s), x = core / cardio
const E = (name, sets, lo, hi, kind = 'i', extra = {}) => ({
  k: rid(), name, sets, lo, hi, kind, unit: 'reps', bw: false, note: '', ...extra,
});

export const SEED_PLAN = {
  mon: { title: 'Upper', ex: [
    E('Flat barbell bench press', 3, 6, 8, 'c'),
    E('Incline dumbbell press', 3, 8, 10, 'c', { note: 'kg per dumbbell' }),
    E('Chest-supported row', 3, 8, 10, 'c'),
    E('Close-grip lat pulldown', 3, 8, 12, 'c'),
    E('Cable lateral raise', 3, 12, 15),
    E('Triceps pushdown (one arm)', 2, 10, 15, 'i', { note: 'Start with the right arm' }),
    E('Hammer curl', 2, 10, 12),
  ] },
  tue: { title: 'Lower', ex: [
    E('Leg extension', 3, 12, 15),
    E('Supported split squat', 3, 8, 12, 'c', { note: 'Reps per leg' }),
    E('Glute bridge / hip thrust', 3, 8, 12, 'c', { note: 'Start light' }),
    E('Seated leg curl', 3, 10, 15),
    E('Standing calf raise', 3, 12, 20),
    E('Bird dog', 2, 8, 8, 'x', { bw: true, note: 'Reps per side' }),
  ] },
  wed: { title: 'Push', ex: [
    E('Incline dumbbell press', 3, 8, 12, 'c', { note: 'kg per dumbbell' }),
    E('Seated DB shoulder press', 3, 8, 10, 'c', { note: 'Back supported' }),
    E('Low-to-high cable fly', 3, 12, 15),
    E('Dumbbell lateral raise', 3, 12, 20),
    E('Overhead cable triceps extension', 3, 10, 15),
    E('Rope pushdown', 2, 10, 15),
  ] },
  thu: { title: 'Pull', ex: [
    E('Lat pulldown', 3, 8, 12, 'c'),
    E('Seated cable row', 3, 8, 12, 'c', { note: 'Chest-supported if the back is tired' }),
    E('Straight-arm pulldown', 3, 12, 15, 'i', { note: 'Lower lats' }),
    E('Archer row', 2, 12, 15),
    E('Reverse pec deck', 3, 12, 15),
    E('Chest-supported biceps curl', 3, 10, 12),
    E('Machine biceps curl', 2, 10, 15),
  ] },
  fri: { title: 'Legs · quad focus', ex: [
    E('Leg press', 3, 10, 15, 'c', { note: 'Keep the pelvis down' }),
    E('Bulgarian split squat', 3, 8, 12, 'c', { note: 'Reps per leg' }),
    E('Leg extension', 3, 12, 15),
    E('Seated leg curl', 2, 10, 15),
    E('Standing calf raise', 3, 12, 20),
  ] },
  sat: { title: 'Accessories + cardio', ex: [
    E('Cable lateral raise', 3, 15, 20),
    E('Reverse curl', 2, 10, 15),
    E('Wrist curl', 2, 15, 20),
    E('Reverse wrist curl', 2, 15, 20),
    E('Dead bug', 3, 10, 15, 'x', { bw: true }),
    E('Side plank', 2, 20, 40, 'x', { bw: true, unit: 'sec', note: 'Seconds per side' }),
    E('Walk / easy cardio', 1, 20, 30, 'x', { bw: true, unit: 'min' }),
  ] },
  sun: { title: 'Rest', ex: [] },
};

const CUT_PLAN = {
  mon: { title: 'Upper A', ex: [
    E('Flat barbell bench press', 3, 6, 8, 'c'),
    E('Chest-supported row', 3, 8, 10, 'c'),
    E('Seated DB shoulder press', 2, 8, 10, 'c', { note: 'Back supported' }),
    E('Lat pulldown', 3, 8, 12, 'c'),
    E('Cable lateral raise', 3, 12, 15),
    E('Rope pushdown', 2, 10, 15),
    E('Hammer curl', 2, 10, 12),
  ] },
  tue: { title: 'Lower A', ex: [
    E('Leg press', 3, 10, 15, 'c', { note: 'Keep the pelvis down' }),
    E('Seated leg curl', 3, 10, 15),
    E('Leg extension', 2, 12, 15),
    E('Standing calf raise', 3, 12, 20),
    E('Dead bug', 2, 10, 15, 'x', { bw: true }),
  ] },
  wed: { title: 'Walk', ex: [E('Walk / easy cardio', 1, 30, 45, 'x', { bw: true, unit: 'min' })] },
  thu: { title: 'Upper B', ex: [
    E('Incline dumbbell press', 3, 8, 10, 'c', { note: 'kg per dumbbell' }),
    E('Close-grip lat pulldown', 3, 8, 12, 'c'),
    E('Seated cable row', 3, 8, 12, 'c'),
    E('Dumbbell lateral raise', 3, 12, 20),
    E('Reverse pec deck', 2, 12, 15),
    E('Overhead cable triceps extension', 2, 10, 15),
    E('Chest-supported biceps curl', 2, 10, 12),
  ] },
  fri: { title: 'Lower B', ex: [
    E('Bulgarian split squat', 3, 8, 12, 'c', { note: 'Reps per leg' }),
    E('Glute bridge / hip thrust', 3, 8, 12, 'c'),
    E('Seated leg curl', 2, 10, 15),
    E('Leg extension', 2, 12, 15),
    E('Standing calf raise', 3, 12, 20),
    E('Side plank', 2, 20, 40, 'x', { bw: true, unit: 'sec', note: 'Seconds per side' }),
  ] },
  sat: { title: 'Cardio + arms', ex: [
    E('Cable lateral raise', 3, 15, 20),
    E('Reverse curl', 2, 10, 15),
    E('Wrist curl', 2, 15, 20),
    E('Walk / easy cardio', 1, 30, 45, 'x', { bw: true, unit: 'min' }),
  ] },
  sun: { title: 'Rest', ex: [] },
};

const lightDay = () => [
  E('Light dumbbell shrugs', 2, 12, 12),
  E('Reverse curl', 2, 12, 12),
  E('Wrist curl', 2, 15, 15),
  E('Reverse wrist curl', 2, 15, 15),
  E('Bird dog', 2, 8, 8, 'x', { bw: true, note: 'Reps per side' }),
  E('Side plank', 2, 20, 20, 'x', { bw: true, unit: 'sec', note: 'Modified if needed, per side' }),
  E('Walk / easy cardio', 1, 20, 30, 'x', { bw: true, unit: 'min' }),
];
const walkDay = () => [
  E('Bird dog', 2, 8, 8, 'x', { bw: true, note: 'Reps per side' }),
  E('Walk / easy cardio', 1, 20, 30, 'x', { bw: true, unit: 'min' }),
];
const COMEBACK_PLAN = {
  mon: { title: 'Light session', ex: lightDay() }, tue: { title: 'Walk + core', ex: walkDay() },
  wed: { title: 'Light session', ex: lightDay() }, thu: { title: 'Walk + core', ex: walkDay() },
  fri: { title: 'Light session', ex: lightDay() }, sat: { title: 'Walk + core', ex: walkDay() },
  sun: { title: 'Rest', ex: [] },
};


/* ───────────────────────── Home (bodyweight) versions ───────────────────────── */

// [name, kind, low, high, unit, note]
const HX = (name, lo, hi, extra = {}) => ({ name, kind: 'i', lo, hi, unit: 'reps', bw: true, note: '', ...extra });
const HOME_BY_NAME = [
  [/incline.*press|incline.*bench/, HX('Decline push-up', 6, 15, { note: 'Feet on a chair or bed' })],
  [/shoulder press|overhead press|arnold|landmine/, HX('Pike push-up', 6, 12, { note: 'Hips high, head toward the floor' })],
  [/reverse pec|rear delt|face pull|reverse fly/, HX('Prone Y-T raise', 10, 15, { note: 'Face down, thumbs up, squeeze the shoulder blades' })],
  [/fly|pec deck/, HX('Wide push-up', 8, 20, { note: 'Slow lowering, 3 seconds' })],
  [/pushdown|kickback|dip/, HX('Diamond push-up', 6, 15, { note: 'On knees if needed' })],
  [/triceps|skull/, HX('Table triceps extension', 8, 15, { note: 'Hands on a sturdy table edge, bend only at the elbows' })],
  [/straight[- ]arm|pullover/, HX('Prone lat pulldown', 12, 20, { note: 'Lying face down, pull elbows to your sides and squeeze' })],
  [/reverse curl|wrist|farmer/, HX('Towel wring', 20, 40, { unit: 'sec', note: 'Wring a rolled towel hard, switch direction' })],
  [/curl/, HX('Doorframe biceps curl', 10, 15, { note: 'Hold the frame, lean back, curl yourself in' })],
  [/leg press|squat/, HX('Box squat to a chair', 12, 20, { note: 'Sit back slowly, stand without bouncing' })],
  [/leg ext/, HX('Wall sit', 30, 60, { unit: 'sec', note: 'Thighs parallel to the floor' })],
  [/leg curl|hamstring/, HX('Sliding leg curl', 8, 15, { note: 'Heels on a towel, hips up, slide in and out' })],
  [/calf/, HX('Single-leg calf raise', 12, 20, { note: 'On a step, full stretch at the bottom' })],
];
const HOME_BY_MUSCLE = {
  Chest: HX('Push-up', 8, 20), 'Front delts': HX('Pike push-up', 6, 12),
  Lats: HX('Inverted row under a table', 6, 12, { note: 'Sturdy table only, body straight' }),
  'Upper back': HX('Inverted row under a table', 6, 12, { note: 'Sturdy table only, body straight' }),
  'Side delts': HX('Side-lying lateral raise', 15, 25, { note: 'Slow, 2-second pause at the top. A water bottle in hand makes it harder' }),
  'Rear delts': HX('Prone Y-T raise', 10, 15, { note: 'Face down, thumbs up, squeeze the shoulder blades' }),
  Traps: HX('Prone Y-T raise', 10, 15), Biceps: HX('Doorframe biceps curl', 10, 15), Triceps: HX('Diamond push-up', 6, 15),
  Forearms: HX('Towel wring', 20, 40, { unit: 'sec' }), Quads: HX('Bodyweight split squat', 10, 20, { note: 'Reps per leg' }),
  Hamstrings: HX('Sliding leg curl', 8, 15), Glutes: HX('Single-leg glute bridge', 10, 15, { note: 'Reps per leg' }),
  Calves: HX('Single-leg calf raise', 12, 20), Core: null, Cardio: null,
};
// What to do when you hit the top of the rep range at home.
const HARDER = {
  'Push-up': 'Decline push-up', 'Wide push-up': 'Decline push-up', 'Decline push-up': 'Archer push-up', 'Diamond push-up': 'Decline diamond push-up',
  'Pike push-up': 'Elevated pike push-up (feet on a chair)', 'Inverted row under a table': 'Inverted row with feet on a chair',
  'Box squat to a chair': 'Bodyweight split squat', 'Bodyweight split squat': 'Bulgarian split squat (back foot on a chair)',
  'Single-leg glute bridge': 'Single-leg bridge with feet on a chair', 'Glute bridge / hip thrust': 'Single-leg glute bridge',
  'Sliding leg curl': 'Single-leg sliding curl', 'Side-lying lateral raise': 'adding a water bottle', 'Doorframe biceps curl': 'one-arm doorframe curl',
  'Wall sit': 'single-leg wall sit', 'Prone Y-T raise': 'adding 3-second holds',
};
function homeVersion(ex, settings) {
  if (ex.bw || ex.kind === 'x') return null; // already bodyweight, core or cardio
  const n = ex.name.toLowerCase();
  for (const [re, h] of HOME_BY_NAME) if (re.test(n)) return h;
  return HOME_BY_MUSCLE[muscleOf(ex.name, settings)] || null;
}

const FULLBODY3 = {
  mon: { title: 'Full body A', ex: [E('Machine chest press', 3, 8, 12, 'c'), E('Lat pulldown', 3, 8, 12, 'c'), E('Leg press', 3, 10, 15, 'c'), E('Dumbbell lateral raise', 2, 12, 20), E('Seated leg curl', 2, 10, 15), E('Dead bug', 2, 10, 15, 'x', { bw: true })] },
  tue: { title: 'Walk', ex: [E('Walk / easy cardio', 1, 20, 40, 'x', { bw: true, unit: 'min' })] },
  wed: { title: 'Full body B', ex: [E('Incline dumbbell press', 3, 8, 12, 'c', { note: 'kg per dumbbell' }), E('Seated cable row', 3, 8, 12, 'c'), E('Goblet box squat', 3, 8, 12, 'c'), E('Cable lateral raise', 2, 12, 20), E('Hammer curl', 2, 10, 12), E('Rope pushdown', 2, 10, 15)] },
  thu: { title: 'Walk', ex: [E('Walk / easy cardio', 1, 20, 40, 'x', { bw: true, unit: 'min' })] },
  fri: { title: 'Full body C', ex: [E('Flat dumbbell press', 3, 8, 12, 'c', { note: 'kg per dumbbell' }), E('Close-grip lat pulldown', 3, 8, 12, 'c'), E('Bulgarian split squat', 2, 8, 12, 'c', { note: 'Reps per leg' }), E('Glute bridge / hip thrust', 2, 8, 12, 'c'), E('Reverse pec deck', 2, 12, 15), E('Standing calf raise', 2, 12, 20)] },
  sat: { title: 'Rest', ex: [] }, sun: { title: 'Rest', ex: [] },
};
const UL4 = {
  mon: { title: 'Upper A', ex: CUT_PLAN.mon.ex }, tue: { title: 'Lower A', ex: CUT_PLAN.tue.ex }, wed: { title: 'Rest', ex: [] },
  thu: { title: 'Upper B', ex: CUT_PLAN.thu.ex }, fri: { title: 'Lower B', ex: CUT_PLAN.fri.ex }, sat: { title: 'Rest', ex: [] }, sun: { title: 'Rest', ex: [] },
};
const homeDay = (a) => a.map(([n, s, lo, hi, x = {}]) => E(n, s, lo, hi, /dead bug|plank/i.test(n) ? 'x' : 'i', { bw: true, ...x }));
// Inline so the template doesn't depend on the library being built first.
const SEC = (n, s, lo, hi, x = {}) => E(n, s, lo, hi, 'x', { bw: true, unit: 'sec', ...x });
const homeCardio = () => [
  SEC('Jumping jacks', 3, 30, 45, { rest: 20 }), SEC('High knees', 3, 20, 30, { rest: 20 }), SEC('Mountain climbers (slow)', 3, 20, 30, { rest: 20 }),
  SEC('Skater hops', 2, 20, 30, { rest: 20 }), SEC('Plank', 3, 30, 60), E('Plank shoulder taps', 2, 10, 20, 'x', { bw: true, note: 'Total taps' }), E('Dead bug', 2, 10, 15, 'x', { bw: true }),
];
const homeStretch = () => [
  E('Cat-cow', 1, 8, 10, 'x', { bw: true, rest: 0 }), SEC("Child's pose", 1, 30, 45, { rest: 0 }), SEC('Kneeling hip flexor stretch', 2, 30, 30, { rest: 0, note: 'Per side' }),
  SEC('Lying hamstring stretch (towel)', 2, 30, 30, { rest: 0, note: 'Per side' }), SEC('Figure-4 glute stretch', 2, 30, 30, { rest: 0, note: 'Per side' }),
  SEC('Knee-to-chest stretch', 1, 30, 30, { rest: 0, note: 'Per side' }), SEC('Doorway chest stretch', 2, 30, 30, { rest: 0 }), SEC('Cross-body shoulder stretch', 1, 30, 30, { rest: 0, note: 'Per side' }),
  SEC('Standing quad stretch', 1, 30, 30, { rest: 0, note: 'Per side' }), SEC('Wall calf stretch', 1, 30, 30, { rest: 0, note: 'Per side' }), E('Thoracic open book', 1, 8, 10, 'x', { bw: true, rest: 0, note: 'Reps per side' }),
];
const HOME3 = {
  mon: { title: 'Home A', ex: homeDay([['Push-up', 3, 8, 20], ['Inverted row under a table', 3, 6, 12, { note: 'Sturdy table only' }], ['Box squat to a chair', 3, 12, 20], ['Pike push-up', 2, 6, 12], ['Side-lying lateral raise', 3, 15, 25], ['Dead bug', 2, 10, 15]]) },
  tue: { title: 'Cardio + core', ex: homeCardio() },
  wed: { title: 'Home B', ex: homeDay([['Decline push-up', 3, 6, 15, { note: 'Feet on a chair' }], ['Prone lat pulldown', 3, 12, 20], ['Bodyweight split squat', 3, 10, 20, { note: 'Reps per leg' }], ['Single-leg glute bridge', 3, 10, 15, { note: 'Reps per leg' }], ['Prone Y-T raise', 2, 10, 15], ['Side plank', 2, 20, 40, { unit: 'sec' }]]) },
  thu: { title: 'Cardio + core', ex: homeCardio() },
  fri: { title: 'Home C', ex: homeDay([['Diamond push-up', 3, 6, 15], ['Inverted row under a table', 3, 6, 12], ['Sliding leg curl', 3, 8, 15], ['Wall sit', 2, 30, 60, { unit: 'sec' }], ['Doorframe biceps curl', 2, 10, 15], ['Single-leg calf raise', 2, 12, 20]]) },
  sat: { title: 'Stretch + mobility', ex: homeStretch() }, sun: { title: 'Rest', ex: [] },
};

const TEMPLATES = [
  { id: 'ppl', name: 'PPL 6-day', plan: SEED_PLAN },
  { id: 'cut4', name: 'Cut · 4 days + cardio', plan: CUT_PLAN },
  { id: 'comeback', name: 'Comeback · light', plan: COMEBACK_PLAN },
  { id: 'fb3', name: 'Full body · 3 days', plan: FULLBODY3 },
  { id: 'ul4', name: 'Upper / lower · 4 days', plan: UL4 },
  { id: 'home3', name: 'Home · 3 strength + 2 cardio + stretch', plan: HOME3 },
];

/* ───────────────────────── Muscles, cues, swaps ───────────────────────── */

const MUSCLES = ['Chest', 'Lats', 'Upper back', 'Side delts', 'Rear delts', 'Front delts', 'Biceps', 'Triceps', 'Forearms', 'Traps', 'Quads', 'Hamstrings', 'Glutes', 'Calves', 'Core', 'Cardio', 'Mobility'];
const NOT_SETS = ['Cardio', 'Mobility']; // not counted as hard sets per muscle
const MUSCLE_RULES = [
  [/stretch|cat-cow|child.?s pose|open book|arm circle|mobility/, 'Mobility'],
  [/walk|cardio|cycl|bike|run\b|treadmill|elliptical|stair|jumping jack|step jack|high knee|butt kick|mountain climb|burpee|skater|shadow box|jump rope|skipping|squat jump|jump squat/, 'Cardio'],
  [/lateral raise|side raise|lean-away|upright row|y-raise/, 'Side delts'],
  [/reverse pec|rear delt|face pull|reverse fly|y-t raise/, 'Rear delts'],
  [/shoulder press|overhead press|military|arnold|front raise|landmine|pike push/, 'Front delts'],
  [/triceps|pushdown|skull|dip|diamond/, 'Triceps'],
  [/calf|tibialis/, 'Calves'],
  [/leg ext|leg press|squat|lunge|step[- ]?up|hack|wall sit/, 'Quads'],
  [/leg curl|lying curl|single-leg curl|hamstring|rdl|romanian|deadlift|good morning|nordic|glute-ham|rack pull|stiff-leg/, 'Hamstrings'],
  [/hip thrust|glute|bridge|abduct|swing|pull-through|back extension|hyperextension/, 'Glutes'],
  [/wrist|reverse curl|farmer|grip strength|towel wring|dead hang|pinch|zottman/, 'Forearms'],
  [/shrug/, 'Traps'],
  [/straight[- ]arm|pulldown|pull[- ]?up|\bchin|pullover/, 'Lats'],
  [/row/, 'Upper back'],
  [/curl/, 'Biceps'],
  [/plank|dead bug|bird dog|crunch|\babs?\b|core|pallof|leg raise|knee raise|hollow|shoulder tap|heel tap|superman|ab wheel|rollout|woodchop|twist|toes-to-bar/, 'Core'],
  [/bench|chest|fly|pec deck|push[- ]?up|press/, 'Chest'],
];
// Encyclopedia exercises carry their muscle from the chapter or movement family.
const ENC_MUSCLE = new Map(ENC.map(([n, fi, , , , , , x]) => [n.toLowerCase(), x.m || ENC_FAM[fi][3]]));
const autoMuscle = (name) => { const n = String(name).toLowerCase(); const e = ENC_MUSCLE.get(n); if (e) return e; for (const [re, m] of MUSCLE_RULES) if (re.test(n)) return m; return 'Other'; };
const muscleOf = (name, settings) => settings?.muscleBy?.[slug(name)] || autoMuscle(name);

const DEFAULT_TARGETS = { Chest: 10, Lats: 12, 'Upper back': 8, 'Side delts': 14, 'Rear delts': 6, 'Front delts': 4, Biceps: 8, Triceps: 8, Forearms: 4, Traps: 0, Quads: 10, Hamstrings: 6, Glutes: 6, Calves: 6, Core: 6 };
const PRIORITY = ['Lats', 'Side delts'];

const CUES = [
  [/decline bench|decline press/, 'Feet locked in, shoulder blades pinned, lower to the lower chest, press up and back.'],
  [/dumbbell fly|crossover fly/, 'Soft bend in the elbows, open wide to a stretch, hug the weights or handles back together.'],
  [/parallel bar dip|weighted dip/, 'Shoulders down, lower until upper arms are parallel. Lean forward for chest, upright for triceps.'],
  [/chin-up|neutral-grip pull/, 'Start from a dead hang, pull the elbows down to your sides, chest to the bar, lower slowly.'],
  [/seal row|rear delt row/, 'Chest on the bench, pull with the elbows, squeeze the shoulder blades, lower fully.'],
  [/pendlay|meadows|t-bar row \(standing\)|barbell row/, 'Hinge with a flat back and braced core. Row to the lower ribs. Skip on days your back is sore.'],
  [/upright row/, 'Wide grip, lead with the elbows to shoulder height, no higher.'],
  [/y-raise/, 'Raise the arm up and out in a Y, thumb up, stop just above shoulder height.'],
  [/drag curl/, 'Elbows drift back as the bar slides up your body, squeeze at the top.'],
  [/zottman/, 'Curl palms up, turn palms down at the top, lower slowly palms down.'],
  [/french press|jm press/, 'Elbows stay narrow and pointed forward, lower slowly, press with the triceps.'],
  [/kickback/, 'Upper arm pinned, only the forearm moves, straighten fully and squeeze.'],
  [/bench dip/, 'Hands behind you on the bench, elbows point back, lower to about 90°. Bend the knees to make it easier.'],
  [/pendulum squat|belt squat/, 'Back on the pad or belt, knees track over the toes, deep but controlled.'],
  [/pause squat/, 'Sit into the bottom, hold 2 seconds braced, drive up. Skip on back-pain days.'],
  [/sissy squat/, 'Hold support, knees travel forward, body leans back in a straight line. Go shallow at first.'],
  [/curtsy/, 'Step one leg diagonally behind, sink straight down, front knee over the foot.'],
  [/hip thrust machine|smith hip thrust/, 'Upper back on the pad, chin tucked, drive through the heels, squeeze 1 second at the top.'],
  [/single-leg rdl/, 'Hips stay square, standing knee soft, back leg in line with the torso.'],
  [/rack pull/, 'Bar from knee height, flat back, push the floor away, lock out with the glutes.'],
  [/pull-through/, 'Face away from the cable, hinge back with the rope between the legs, snap the hips forward.'],
  [/kettlebell swing/, 'Hinge, not squat. Snap the hips forward, arms are just ropes. Bell floats to chest height.'],
  [/back extension|hyperextension/, 'Hinge at the hips, stop at a straight line, squeeze the glutes. Don’t hyperextend.'],
  [/glute-ham/, 'Lower slowly from the knees with hips straight, pull back up with the hamstrings.'],
  [/tibialis/, 'Back against a wall, heels forward, lift the toes up as high as you can, lower slowly.'],
  [/hanging leg raise|captain|knee raise/, 'No swinging. Curl the pelvis up, lower slowly.'],
  [/dead hang/, 'Shoulders gently engaged, breathe, hold.'],
  [/ab wheel|rollout/, 'Ribs down, roll out only as far as the lower back stays flat. Start from the knees.'],
  [/woodchop/, 'Rotate through the hips and upper back with straight arms, brace the core.'],
  [/reverse crunch/, 'Lower back flat, curl the knees toward the chest by tilting the pelvis.'],
  [/russian twist/, 'Lean back slightly, rotate the shoulders side to side. Feet down if your back complains.'],
  [/plate pinch/, 'Pinch two plates smooth side out, fingers straight, hold.'],
  [/jumping jack/, 'Land soft on the balls of your feet, arms all the way overhead. Swap to step jacks if your back or knees complain.'],
  [/step jack/, 'Step one foot out as the arms go up, alternate sides. No jumping, same heart-rate lift.'],
  [/high knee march/, 'Drive each knee to hip height, opposite arm swings, stay tall.'],
  [/high knee/, 'Quick feet, knees to hip height, stay on the balls of your feet, torso tall.'],
  [/butt kick/, 'Heels flick up toward the glutes, knees point down, quick light steps.'],
  [/mountain climb/, 'Hands under shoulders, hips level with the shoulders. Bring each knee in under control, no bouncing hips.'],
  [/skater/, 'Bound sideways, land soft on one leg, other leg sweeps behind. Small hops at first.'],
  [/shadow box/, 'Light on your feet, hands back to guard after every punch, turn the hips into it.'],
  [/burpee/, 'Squat, hands down, step back to a plank, step in, stand. Brace the whole time, no sagging hips.'],
  [/jump rope|skipping/, 'Small low hops, wrists turn the rope, elbows close to your sides.'],
  [/squat jump|jump squat/, 'Quarter to half squat, jump, land soft and sink straight into the next one.'],
  [/shoulder tap/, 'High plank, feet wide. Tap the opposite shoulder without the hips rocking.'],
  [/hollow/, 'Lower back glued to the floor. Lift legs and shoulders only as low as you can keep it there.'],
  [/heel tap/, 'Knees at 90°, lower back flat. Lower one heel to tap the floor, then the other.'],
  [/superman/, 'Lift arms and legs just a few cm, squeeze the glutes, look at the floor. Skip it if your back flares.'],
  [/arm circle/, 'Arms straight out at shoulder height, small circles growing bigger, then reverse.'],
  [/cat-cow/, 'Round the whole back up and tuck the chin, then let the belly drop and look forward. Slow, with your breath.'],
  [/child.?s pose/, 'Sit back to the heels, arms long in front, chest heavy. Breathe into the back.'],
  [/hip flexor stretch/, 'Back knee down, squeeze that glute and tuck the pelvis, then shift forward a little. No arching.'],
  [/hamstring stretch/, 'Lying down, towel around the foot, leg as straight as is comfortable. Gentle pull, no bouncing.'],
  [/figure-4/, 'Ankle over the opposite knee, pull that thigh toward you until you feel the glute stretch.'],
  [/chest stretch/, 'Forearms on the door frame at shoulder height, step through slowly until the chest stretches.'],
  [/cross-body/, 'Pull the straight arm across the chest just below the elbow. Shoulder stays down.'],
  [/triceps stretch/, 'Hand reaches down your back, the other hand gently pushes the elbow. Ribs stay down.'],
  [/quad stretch/, 'Hold the ankle, knees together, tuck the pelvis. Hold a wall if you need balance.'],
  [/calf stretch/, 'Back leg straight, heel pressed down, lean into the wall.'],
  [/open book/, 'Lie on your side, knees bent. Sweep the top arm open and follow it with your eyes, knees stay together.'],
  [/knee-to-chest/, 'Lying down, hug one knee toward the chest, the other leg relaxed. Easy on the back.'],
  [/leg press/, 'Lower back stays on the pad. Stop the depth before your pelvis tucks.'],
  [/leg curl/, 'Hips down on the pad, full range, slow on the way up.'],
  [/leg ext/, 'Pause at the top, take 2–3 seconds on the way down.'],
  [/split squat|lunge/, 'Torso tall, front knee tracks over the toes, control the lowering.'],
  [/hip thrust|bridge/, 'Ribs down, chin tucked, drive through the heels. No lower-back arch at the top.'],
  [/calf/, 'Full stretch at the bottom, 1-second pause, no bouncing.'],
  [/bench press/, 'Shoulder blades pinned, slight arch, bar to lower chest, feet planted.'],
  [/incline.*press/, 'Bench at 30°, elbows about 45° from your body, press up and slightly back.'],
  [/shoulder press/, 'Back against the pad, ribs down, press in line with your ears.'],
  [/lateral raise/, 'Lead with the elbows, slight forward lean, stop at shoulder height, lower slowly.'],
  [/reverse pec|rear delt/, 'Arms long, sweep wide, squeeze the rear delts, not the traps.'],
  [/straight[- ]arm/, 'Slight hip hinge, arms nearly straight, sweep the bar to your thighs with your lats.'],
  [/pulldown/, 'Chest up, drive the elbows down to your sides, bar to upper chest, no swinging.'],
  [/row/, 'Tall torso or chest on the pad, pull the elbows back toward your hips, pause.'],
  [/pushdown|triceps/, 'Elbows pinned at your sides, full lockout, slow return.'],
  [/wrist/, 'Forearms on the bench, full range, slow.'],
  [/curl/, 'Elbows still, no swinging, full stretch at the bottom.'],
  [/fly/, 'Soft elbows, hug a big tree, squeeze at the top.'],
  [/bird dog/, 'Reach long, keep the hips level, move slowly.'],
  [/dead bug/, 'Lower back pressed into the floor the whole time.'],
  [/plank/, 'Straight line from head to heels, squeeze the glutes.'],
  [/shrug/, 'Straight up and down, no rolling.'],
];
const ENC_CUE = new Map([...ENC.map(([n, fi]) => [n.toLowerCase(), ENC_FAM[fi][2]]), ...Object.entries(ENC_TAGS).map(([n, [fi]]) => [n.toLowerCase(), ENC_FAM[fi][2]])]);
const cueFor = (name) => { const n = String(name).toLowerCase(); for (const [re, c] of CUES) if (re.test(n)) return c; return ENC_CUE.get(n) || ''; };

const SWAPS = {
  Chest: ['Machine chest press', 'Incline dumbbell press', 'Flat dumbbell press', 'Low-to-high cable fly', 'Pec deck', 'Push-up'],
  Lats: ['Lat pulldown', 'Close-grip lat pulldown', 'Single-arm cable pulldown', 'Straight-arm pulldown', 'Assisted pull-up'],
  'Upper back': ['Chest-supported row', 'Seated cable row', 'Machine row', 'Single-arm cable row'],
  'Side delts': ['Cable lateral raise', 'Dumbbell lateral raise', 'Machine lateral raise', 'Lean-away cable lateral raise'],
  'Rear delts': ['Reverse pec deck', 'Cable rear delt fly', 'Face pull'],
  'Front delts': ['Seated DB shoulder press', 'Machine shoulder press', 'Landmine press'],
  Biceps: ['Hammer curl', 'Cable curl', 'Machine biceps curl', 'Preacher curl', 'Chest-supported biceps curl'],
  Triceps: ['Rope pushdown', 'Triceps pushdown (one arm)', 'Overhead cable triceps extension', 'Machine dip'],
  Quads: ['Leg press', 'Leg extension', 'Supported split squat', 'Goblet box squat'],
  Hamstrings: ['Seated leg curl', 'Lying leg curl', 'Single-leg curl'],
  Glutes: ['Glute bridge / hip thrust', 'Cable glute kickback', 'Hip abduction machine'],
  Calves: ['Standing calf raise', 'Seated calf raise', 'Leg press calf raise'],
  Core: ['Dead bug', 'Bird dog', 'Side plank', 'Pallof press'],
  Forearms: ['Wrist curl', 'Reverse wrist curl', 'Reverse curl', 'Farmer hold'],
  Traps: ['Light dumbbell shrugs', 'Cable shrug'],
  Cardio: ['Walk / easy cardio', 'Cycling', 'Incline walk', 'Elliptical', 'Jumping jacks', 'Step jacks (low impact)', 'High knee march', 'Mountain climbers (slow)', 'Shadow boxing'],
  Mobility: ['Cat-cow', "Child's pose", 'Kneeling hip flexor stretch', 'Lying hamstring stretch (towel)', 'Figure-4 glute stretch', 'Doorway chest stretch'],
};


/* ───────────────────────── Exercise library ───────────────────────── */

// [name, kind, low reps, high reps, back-friendly (1) or loads the spine (0), extra]
const LIB_RAW = [
  ['Flat barbell bench press', 'c', 6, 8, 1], ['Incline barbell bench press', 'c', 6, 10, 1], ['Flat dumbbell press', 'c', 8, 12, 1],
  ['Incline dumbbell press', 'c', 8, 12, 1], ['Machine chest press', 'c', 8, 12, 1], ['Incline machine press', 'c', 8, 12, 1],
  ['Smith incline press', 'c', 8, 10, 1], ['Pec deck', 'i', 10, 15, 1], ['Cable fly', 'i', 12, 15, 1], ['Low-to-high cable fly', 'i', 12, 15, 1],
  ['High-to-low cable fly', 'i', 12, 15, 1], ['Push-up', 'x', 8, 20, 1, { bw: true }], ['Machine dip', 'i', 8, 12, 1],
  ['Lat pulldown', 'c', 8, 12, 1], ['Close-grip lat pulldown', 'c', 8, 12, 1], ['Wide-grip lat pulldown', 'c', 8, 12, 1],
  ['Single-arm cable pulldown', 'i', 10, 15, 1], ['Assisted pull-up', 'c', 6, 10, 1], ['Pull-up', 'c', 4, 10, 1, { bw: true }],
  ['Straight-arm pulldown', 'i', 12, 15, 1], ['Machine pullover', 'i', 10, 15, 1], ['Chest-supported row', 'c', 8, 10, 1],
  ['Seated cable row', 'c', 8, 12, 1], ['Machine row', 'c', 8, 12, 1], ['Chest-supported T-bar row', 'c', 8, 12, 1],
  ['Single-arm dumbbell row', 'c', 8, 12, 1], ['Single-arm cable row', 'i', 10, 15, 1], ['Archer row', 'i', 12, 15, 1],
  ['Barbell row', 'c', 6, 10, 0], ['Seated DB shoulder press', 'c', 8, 10, 1], ['Machine shoulder press', 'c', 8, 12, 1],
  ['Standing overhead press', 'c', 5, 8, 0], ['Arnold press', 'c', 8, 12, 1], ['Landmine press', 'c', 8, 12, 1],
  ['Cable lateral raise', 'i', 12, 20, 1], ['Dumbbell lateral raise', 'i', 12, 20, 1], ['Machine lateral raise', 'i', 12, 20, 1],
  ['Lean-away cable lateral raise', 'i', 12, 20, 1], ['Seated dumbbell lateral raise', 'i', 12, 20, 1], ['Reverse pec deck', 'i', 12, 15, 1],
  ['Cable rear delt fly', 'i', 12, 20, 1], ['Face pull', 'i', 12, 20, 1], ['Front raise', 'i', 10, 15, 1],
  ['Hammer curl', 'i', 10, 12, 1], ['Dumbbell curl', 'i', 8, 12, 1], ['Cable curl', 'i', 10, 15, 1], ['Machine biceps curl', 'i', 10, 15, 1],
  ['Preacher curl', 'i', 8, 12, 1], ['Incline dumbbell curl', 'i', 8, 12, 1], ['Chest-supported biceps curl', 'i', 10, 12, 1],
  ['Spider curl', 'i', 10, 15, 1], ['Single-arm cable curl', 'i', 10, 15, 1], ['Concentration curl', 'i', 10, 15, 1],
  ['EZ-bar curl', 'i', 8, 12, 1], ['Barbell curl', 'i', 8, 12, 0], ['Rope pushdown', 'i', 10, 15, 1], ['Triceps pushdown', 'i', 10, 15, 1],
  ['Triceps pushdown (one arm)', 'i', 10, 15, 1], ['Overhead cable triceps extension', 'i', 10, 15, 1],
  ['Single-arm overhead triceps extension', 'i', 10, 15, 1], ['Skull crusher', 'i', 8, 12, 1], ['Close-grip bench press', 'c', 6, 10, 1],
  ['Triceps kickback', 'i', 12, 15, 1], ['Wrist curl', 'i', 15, 20, 1], ['Reverse wrist curl', 'i', 15, 20, 1], ['Reverse curl', 'i', 10, 15, 1],
  ['Farmer hold', 'x', 20, 45, 0, { unit: 'sec' }], ['Light dumbbell shrugs', 'i', 12, 15, 1], ['Cable shrug', 'i', 12, 15, 1],
  ['Machine shrug', 'i', 10, 15, 0], ['Leg press', 'c', 10, 15, 1], ['Hack squat (light)', 'c', 8, 12, 0], ['Goblet box squat', 'c', 8, 12, 1],
  ['Back squat', 'c', 5, 8, 0], ['Front squat', 'c', 5, 8, 0], ['Smith squat', 'c', 8, 12, 0], ['Supported split squat', 'c', 8, 12, 1],
  ['Bulgarian split squat', 'c', 8, 12, 1], ['Walking lunge', 'c', 8, 12, 1], ['Step-up', 'c', 8, 12, 1], ['Leg extension', 'i', 12, 15, 1],
  ['Single-leg extension', 'i', 12, 15, 1], ['Seated leg curl', 'i', 10, 15, 1], ['Lying leg curl', 'i', 10, 15, 1],
  ['Single-leg curl', 'i', 10, 15, 1], ['Nordic curl', 'i', 4, 8, 1, { bw: true }], ['Romanian deadlift', 'c', 6, 10, 0],
  ['Deadlift', 'c', 3, 6, 0], ['Good morning', 'c', 8, 12, 0], ['Glute bridge / hip thrust', 'c', 8, 12, 1],
  ['Cable glute kickback', 'i', 12, 15, 1], ['Hip abduction machine', 'i', 12, 20, 1], ['Hip adduction machine', 'i', 12, 20, 1],
  ['Standing calf raise', 'i', 12, 20, 1], ['Seated calf raise', 'i', 12, 20, 1], ['Leg press calf raise', 'i', 12, 20, 1],
  ['Dead bug', 'x', 10, 15, 1, { bw: true }], ['Bird dog', 'x', 8, 8, 1, { bw: true, note: 'Reps per side' }],
  ['Side plank', 'x', 20, 40, 1, { bw: true, unit: 'sec', note: 'Seconds per side' }], ['Plank', 'x', 20, 60, 1, { bw: true, unit: 'sec' }],
  ['Pallof press', 'x', 10, 12, 1], ['McGill curl-up', 'x', 6, 10, 1, { bw: true }], ['Suitcase carry', 'x', 20, 40, 1, { unit: 'sec' }],
  ['Cable crunch', 'i', 10, 15, 0], ['Hanging knee raise', 'x', 8, 15, 0, { bw: true }],
  ['Walk / easy cardio', 'x', 20, 30, 1, { bw: true, unit: 'min' }], ['Incline walk', 'x', 20, 40, 1, { bw: true, unit: 'min' }],
  ['Cycling', 'x', 20, 40, 1, { bw: true, unit: 'min' }], ['Elliptical', 'x', 20, 40, 1, { bw: true, unit: 'min' }],
  ['Stair climber', 'x', 10, 20, 1, { bw: true, unit: 'min' }], ['Rowing machine', 'x', 10, 20, 0, { bw: true, unit: 'min' }],
  // Gym additions
  ['Decline bench press', 'c', 6, 10, 1], ['Smith flat bench press', 'c', 6, 10, 1], ['Dumbbell fly', 'i', 10, 15, 1], ['Incline dumbbell fly', 'i', 10, 15, 1],
  ['Cable crossover fly', 'i', 12, 15, 1], ['Parallel bar dips', 'c', 6, 12, 1, { bw: true }], ['Weighted dips', 'c', 6, 10, 1],
  ['Chin-up', 'c', 5, 10, 1, { bw: true }], ['Neutral-grip pull-up', 'c', 5, 10, 1, { bw: true }], ['Kneeling single-arm pulldown', 'i', 10, 15, 1],
  ['Dumbbell pullover', 'i', 10, 15, 1], ['Machine high row', 'c', 8, 12, 1], ['Seal row', 'c', 8, 12, 1], ['Rear delt row', 'i', 12, 15, 1],
  ['Pendlay row', 'c', 6, 10, 0], ['Meadows row', 'c', 8, 12, 0], ['T-bar row (standing)', 'c', 8, 12, 0],
  ['Seated barbell overhead press', 'c', 6, 10, 1], ['Upright row (wide grip, cable)', 'i', 10, 15, 1], ['Cable Y-raise', 'i', 12, 20, 1],
  ['Behind-the-back cable lateral raise', 'i', 12, 20, 1], ['Dumbbell rear delt fly', 'i', 12, 20, 1],
  ['Bayesian cable curl', 'i', 10, 15, 1], ['Barbell drag curl', 'i', 8, 12, 1], ['Zottman curl', 'i', 10, 12, 1], ['Rope hammer curl', 'i', 10, 15, 1],
  ['Dumbbell French press (triceps)', 'i', 10, 12, 1], ['JM press (triceps)', 'c', 8, 12, 1], ['Cable triceps kickback', 'i', 12, 15, 1], ['Bench dips', 'i', 10, 20, 1, { bw: true }],
  ['Pendulum squat', 'c', 8, 12, 1], ['Belt squat', 'c', 8, 12, 1], ['Pause squat', 'c', 4, 6, 0], ['Sissy squat', 'i', 8, 15, 1, { bw: true }],
  ['Curtsy lunge', 'c', 10, 12, 1, { note: 'Reps per leg' }], ['Hip thrust machine', 'c', 8, 12, 1], ['Smith hip thrust', 'c', 8, 12, 1],
  ['Dumbbell Romanian deadlift', 'c', 8, 12, 0], ['Single-leg RDL', 'c', 8, 12, 0, { note: 'Reps per leg' }], ['Rack pull', 'c', 4, 6, 0],
  ['Cable pull-through', 'c', 10, 15, 1], ['Kettlebell swing', 'c', 12, 20, 0], ['45° back extension', 'i', 10, 15, 0], ['Glute-ham raise', 'c', 5, 10, 1, { bw: true }],
  ['Donkey calf raise', 'i', 10, 15, 1], ['Tibialis raise', 'i', 15, 25, 1, { bw: true }],
  ['Hanging leg raise', 'x', 8, 12, 1, { bw: true }], ["Captain's chair knee raise", 'x', 10, 15, 1, { bw: true }], ['Dead hang', 'x', 20, 45, 1, { bw: true, unit: 'sec' }],
  ['Ab wheel rollout', 'x', 6, 12, 0, { bw: true }], ['Cable woodchop', 'x', 10, 15, 1, { note: 'Reps per side' }], ['Reverse crunch', 'x', 10, 15, 1, { bw: true }],
  ['Decline crunch', 'x', 10, 15, 0, { bw: true }], ['Russian twist', 'x', 10, 20, 0, { bw: true, note: 'Total reps' }], ['Plate pinch hold', 'x', 20, 40, 1, { unit: 'sec' }],
  // Home: strength without equipment
  ...[
    ['Bodyweight squat', 'i', 12, 25, 1], ['Box squat to a chair', 'i', 12, 20, 1], ['Reverse lunge', 'i', 8, 15, 1, { note: 'Reps per leg' }],
    ['Bodyweight split squat', 'i', 10, 20, 1, { note: 'Reps per leg' }], ['Glute bridge', 'i', 12, 20, 1], ['Single-leg glute bridge', 'i', 10, 15, 1, { note: 'Reps per leg' }],
    ['Sliding leg curl', 'i', 8, 15, 1], ['Single-leg calf raise', 'i', 12, 20, 1], ['Wall sit', 'x', 30, 60, 1, { unit: 'sec' }],
    ['Knee push-up', 'i', 8, 20, 1], ['Incline push-up (hands on a table)', 'i', 8, 20, 1], ['Wide push-up', 'i', 8, 20, 1], ['Decline push-up', 'i', 6, 15, 1, { note: 'Feet on a chair or bed' }],
    ['Diamond push-up', 'i', 6, 15, 1], ['Pike push-up', 'i', 6, 12, 1], ['Table triceps extension', 'i', 8, 15, 1],
    ['Inverted row under a table', 'i', 6, 12, 1, { note: 'Sturdy table only' }], ['Prone lat pulldown', 'i', 12, 20, 1], ['Prone Y-T raise', 'i', 10, 15, 1],
    ['Side-lying lateral raise', 'i', 15, 25, 1], ['Doorframe biceps curl', 'i', 10, 15, 1], ['Towel wring', 'x', 20, 40, 1, { unit: 'sec' }],
    // Home: core
    ['Plank shoulder taps', 'x', 10, 20, 1, { note: 'Total taps' }], ['Hollow hold', 'x', 15, 30, 1, { unit: 'sec' }], ['Heel taps (lying)', 'x', 10, 20, 1, { note: 'Reps per side' }],
    ['Superman hold', 'x', 10, 20, 0, { unit: 'sec' }],
    // Home: cardio intervals (short rest)
    ['Jumping jacks', 'x', 30, 45, 1, { unit: 'sec', rest: 20 }], ['Step jacks (low impact)', 'x', 30, 45, 1, { unit: 'sec', rest: 20 }],
    ['High knees', 'x', 20, 30, 1, { unit: 'sec', rest: 20 }], ['High knee march', 'x', 30, 45, 1, { unit: 'sec', rest: 20 }],
    ['Butt kicks', 'x', 20, 30, 1, { unit: 'sec', rest: 20 }], ['Mountain climbers (slow)', 'x', 20, 30, 1, { unit: 'sec', rest: 20 }],
    ['Skater hops', 'x', 20, 30, 1, { unit: 'sec', rest: 20 }], ['Shadow boxing', 'x', 45, 90, 1, { unit: 'sec', rest: 20 }],
    ['Burpee (step-back)', 'x', 6, 10, 0, { rest: 30 }], ['Squat jumps', 'x', 8, 12, 0, { rest: 30 }], ['Jump rope', 'x', 2, 5, 1, { unit: 'min', rest: 30 }],
    // Stretching and mobility (no rest timer)
    ['Arm circles', 'x', 20, 30, 1, { unit: 'sec', rest: 0 }], ['Cat-cow', 'x', 8, 10, 1, { rest: 0 }], ["Child's pose", 'x', 30, 45, 1, { unit: 'sec', rest: 0 }],
    ['Kneeling hip flexor stretch', 'x', 30, 30, 1, { unit: 'sec', rest: 0, note: 'Per side' }], ['Lying hamstring stretch (towel)', 'x', 30, 30, 1, { unit: 'sec', rest: 0, note: 'Per side' }],
    ['Figure-4 glute stretch', 'x', 30, 30, 1, { unit: 'sec', rest: 0, note: 'Per side' }], ['Knee-to-chest stretch', 'x', 30, 30, 1, { unit: 'sec', rest: 0, note: 'Per side' }],
    ['Doorway chest stretch', 'x', 30, 30, 1, { unit: 'sec', rest: 0 }], ['Cross-body shoulder stretch', 'x', 30, 30, 1, { unit: 'sec', rest: 0, note: 'Per side' }],
    ['Overhead triceps stretch', 'x', 20, 30, 1, { unit: 'sec', rest: 0, note: 'Per side' }], ['Standing quad stretch', 'x', 30, 30, 1, { unit: 'sec', rest: 0, note: 'Per side' }],
    ['Wall calf stretch', 'x', 30, 30, 1, { unit: 'sec', rest: 0, note: 'Per side' }], ['Thoracic open book', 'x', 8, 10, 1, { rest: 0, note: 'Reps per side' }],
  ].map(([n, k, lo, hi, safe, x = {}]) => [n, k, lo, hi, safe, { bw: true, home: true, ...x }]),
];
const LIB = LIB_RAW.map(([name, kind, lo, hi, safe, extra = {}]) => ({ name, kind, lo, hi, safe: !!safe, unit: 'reps', bw: false, note: '', ...extra }));
// Bodyweight moves already in the gym part of the list also count as home moves.
for (const x of LIB) if (/^(push-up|dead bug|bird dog|side plank|plank|mcgill curl-up|walk \/ easy cardio)$/i.test(x.name)) x.home = true;
// Everything from the encyclopedia joins the library, and existing entries get its level and family.
const LEVEL = { b: 'Beginner', i: 'Intermediate', a: 'Advanced' };
for (const [name, fi, lvl, kind, lo, hi, safe, x] of ENC) { const { m, ...rest } = x; LIB.push({ name, kind, lo, hi, safe: !!safe, unit: 'reps', bw: false, note: '', ...rest, lvl, fam: fi, enc: true }); } // eslint-disable-line no-unused-vars
for (const x of LIB) { const tg = ENC_TAGS[x.name]; if (tg && x.fam == null) { x.fam = tg[0]; x.lvl = tg[1]; } }
// Machines, cables and barbells are gym-only, whatever the source table says.
const GYM_ONLY = /machine|cable|smith|pulldown|leg press|pec deck|hack squat|pendulum|belt squat|t-bar|landmine|sled|ergometer|skierg|treadmill|elliptical|captain|preacher|glute-ham|ghd|barbell|ez-bar|trap-bar|safety-bar|stair climber|spin bike|reverse hyper/i;
for (const x of LIB) if (x.home && (GYM_ONLY.test(x.name) || [3, 4, 9, 47, 48, 56].includes(x.fam))) x.home = false;
const famOf = (x) => (x.fam != null ? ENC_FAM[x.fam] : null);
const libTags = (x) => { const f = famOf(x); return `${x.home ? 'home bodyweight' : 'gym'} ${autoMuscle(x.name) === 'Mobility' ? 'stretch mobility warm-up' : ''} ${autoMuscle(x.name) === 'Cardio' ? 'cardio' : ''} ${x.lvl ? LEVEL[x.lvl] : ''} ${f ? `${f[1]} ${ENC_CH[f[0]]}` : ''}`; };
const fromLib = (name, sets, extra = {}) => { const x = libFind(name); return E(x.name, sets, x.lo, x.hi, x.kind, { unit: x.unit, bw: !!x.bw, note: x.note || '', ...(x.rest != null ? { rest: x.rest } : {}), ...extra }); };

// Exercise families from the encyclopedia: same movement at easier or harder levels.
const LVN = { b: 0, i: 1, a: 2 };
const DEMO = new Map();
const hasDemo = (n) => { if (!DEMO.has(n)) DEMO.set(n, !!formFor(n)); return DEMO.get(n); };
const SLOW_RE = /paused|tempo|slow|pin |isometric|hold\b/i;
/* Equipment each exercise needs, worked out from its name. */
const EQUIP = [
  ['bb', 'Barbell + rack', '🏋️'], ['db', 'Dumbbells', '💪'], ['kb', 'Kettlebells', '🔔'], ['bench', 'Bench or box', '🪑'],
  ['cable', 'Cable machine', '🧵'], ['machine', 'Weight machines', '⚙️'], ['smith', 'Smith machine', '🧱'], ['bar', 'Pull-up / dip bars', '🪜'],
  ['band', 'Resistance bands', '🎗️'], ['cardio', 'Cardio machines', '🚴'], ['cond', 'Sled, ropes, med ball', '🪢'], ['susp', 'TRX or rings', '⭕'], ['roller', 'Foam roller / ball', '🧽'], ['pool', 'Pool', '🏊'],
];
const EQUIP_ALL = EQUIP.map((x) => x[0]);
const EQ_CACHE = new Map();
function equipOf(name) {
  if (EQ_CACHE.has(name)) return EQ_CACHE.get(name);
  const n = String(name || '').toLowerCase(); const need = new Set();
  const band = /\bbands?\b|\bbanded\b|mini-band/.test(n);
  if (/swim/.test(n)) need.add('pool');
  if (/foam|\w+ rolling$|roller|ball release|lacrosse/.test(n)) need.add('roller');
  if (/suspension|\btrx\b|\brings?\b/.test(n)) need.add('susp');
  if (/treadmill|incline walk|stationary bike|\bbike\b|cycling|spin|elliptical|rower|rowing machine|\berg\b|skierg|ski erg|stair|stepper|assault/.test(n)) need.add('cardio');
  if (/\bsled\b|battle rope|\bropes\b|medicine ball|med ball|slam ball|wall ball(?! rollout)/.test(n)) need.add('cond');
  if (/kettlebell|\bkb\b/.test(n)) need.add('kb');
  else if (/dumbbell|\bdbs?\b|goblet|zottman|renegade|farmer|suitcase/.test(n)) need.add('db');
  if (band) need.add('band');
  if (/smith/.test(n)) need.add('smith');
  else if (!band && /cable|pulley|lat pulldown|pulldown|seated row|face pull|pallof|woodchop|pushdown|crossover|rope pullover|\bcable\b/.test(n) && !/dumbbell|machine/.test(n)) need.add('cable');
  if (/\bmachine\b|leg press|leg extension|leg curl|pec deck|hack squat|pendulum|belt squat|glute-ham|\bghd\b|reverse hyper|t-bar|assisted pull|assisted dip|hip abduction|hip adduction|plate-loaded|chest press(?!.*(dumbbell|band))|captain|nordic bench|unilateral slow-eccentric press/.test(n) && !band && !(need.has('cable') && !/\bmachine\b/.test(n))) need.add('machine');
  if (!need.has('db') && !need.has('kb') && !band && !need.has('smith') && !need.has('machine') && !need.has('cable') && /barbell|ez-bar|ez bar|trap-bar|trap bar|safety-bar|landmine|bench press|back squat|front squat|high-bar|low-bar|deadlift|good morning|power clean|hang clean|clean and|push press|overhead press|strict press|military press|pendlay|zercher|rack pull|pin press|floor press|skull ?crusher|jm press|spoto|z press|snatch|thruster|hip thrust|glute bridge \(loaded|bent-over row|reverse curl|drag curl|21s/.test(n) && !/bodyweight|dowel|unloaded|single-leg (glute|hip)|band/.test(n)) need.add('bb');
  if (/pull-up|pullup|chin-up|chinup|\bhang\b|hanging|muscle-up|toes-to-bar|knees-to-elbow|front lever|back lever|\bdips?\b|parallel bar|l-sit on|inverted row/.test(n) && !/bench dip|band|assisted.*machine|lat pulldown|hang (power )?(clean|snatch)|suspension|ring/.test(n)) need.add('bar');
  if (/bench|incline|decline|preacher|chest-supported|seated (dumbbell|db)|bulgarian|rear-foot|step-up|box jump|box squat|hip thrust|spider curl|seal row|nordic|elevated|flat .*press/.test(n) && !/bench dip|no bench|floor|walk|treadmill/.test(n)) need.add('bench');
  EQ_CACHE.set(name, need); return need;
}
const canDo = (name, have) => { const need = equipOf(name); for (const k of need) if (!have.includes(k)) return false; return true; };
const equipFor = (settings, home) => (home ? settings.equip?.home ?? ['band'] : settings.equip?.gym ?? EQUIP_ALL);
// The latest settings, for parts of the app that don't get them passed down (the library browser).
let SETTINGS_NOW = null;
const haveNow = (home) => (SETTINGS_NOW ? equipFor(SETTINGS_NOW, home) : EQUIP_ALL);

// The next harder exercise in the same family, preferring the same place (home or gym) and a 3D demo.
function ladderNext(name, have = EQUIP_ALL) {
  const x = libFind(name);
  if (!x || x.fam == null || !x.lvl || ['Mobility', 'Cardio'].includes(autoMuscle(x.name))) return null;
  const c = LIB.filter((y) => y.fam === x.fam && y.lvl && LVN[y.lvl] > LVN[x.lvl] && slug(y.name) !== slug(x.name) && hasDemo(y.name) && canDo(y.name, have));
  c.sort((a, b) => (LVN[a.lvl] - LVN[b.lvl]) || ((!!a.home === !!x.home ? 0 : 1) - (!!b.home === !!x.home ? 0 : 1)) || (SLOW_RE.test(a.name) - SLOW_RE.test(b.name)));
  return c[0] || null;
}
// Hit the top of the range on every working set in each of the last two sessions.
function readyToLevelUp(index, ex, date) {
  if (!(ex.bw || ex.unit !== 'reps')) return false;
  const arr = (index[slug(ex.name)] || []).filter((h) => h.date < date).slice(-2);
  return arr.length === 2 && arr.every((h) => h.sets.length && h.sets.every((x) => (num(x.r) || 0) >= ex.hi));
}

// Ready-made blocks you can drop into any day.
const ROUTINES = [
  { id: 'warm', name: 'Warm-up', mins: 5, about: 'Before any session', ex: [['Step jacks (low impact)', 1], ['Arm circles', 1], ['Cat-cow', 1], ['Bodyweight squat', 1, { lo: 10, hi: 10 }], ['Bird dog', 1]] },
  { id: 'stretch', name: 'Full-body stretch', mins: 10, about: 'After training or on rest days', ex: [['Cat-cow', 1], ["Child's pose", 1], ['Kneeling hip flexor stretch', 1], ['Lying hamstring stretch (towel)', 1], ['Figure-4 glute stretch', 1], ['Knee-to-chest stretch', 1], ['Doorway chest stretch', 1], ['Cross-body shoulder stretch', 1], ['Overhead triceps stretch', 1], ['Standing quad stretch', 1], ['Wall calf stretch', 1], ['Thoracic open book', 1]] },
  { id: 'cardio', name: 'Home cardio circuit', mins: 15, about: '3 rounds, 20 s rest', ex: [['Jumping jacks', 3], ['High knees', 3], ['Mountain climbers (slow)', 3], ['Skater hops', 3], ['Shadow boxing', 2]] },
  { id: 'easy', name: 'Low-impact cardio', mins: 12, about: 'No jumping, back-friendly', ex: [['Step jacks (low impact)', 3], ['High knee march', 3], ['Butt kicks', 2], ['Shadow boxing', 3]] },
  { id: 'core', name: 'Core finisher', mins: 6, about: 'Back-friendly core', ex: [['Plank', 2], ['Side plank', 2], ['Dead bug', 2], ['Plank shoulder taps', 2], ['Heel taps (lying)', 2]] },
];
const WARM_IDS = ['warm', 'dynwarm', 'upmob', 'lowmob'];
const UPPER_M = ['Chest', 'Lats', 'Upper back', 'Side delts', 'Rear delts', 'Front delts', 'Biceps', 'Triceps', 'Forearms', 'Traps'];
const LOWER_M = ['Quads', 'Hamstrings', 'Glutes', 'Calves'];
// Pick a warm-up from what's on today: mostly legs → lower-body mobility, mostly upper → upper-body, mixed → dynamic.
function warmFor(exs, settings) {
  let u = 0, l = 0;
  for (const e of exs) { const m = muscleOf(e.name, settings); if (UPPER_M.includes(m)) u++; else if (LOWER_M.includes(m)) l++; }
  if (!u && !l) return null;
  const id = l >= 2 * Math.max(1, u) ? 'lowmob' : u >= 2 * Math.max(1, l) ? 'upmob' : 'dynwarm';
  return { r: ROUTINES.find((x) => x.id === id), u, l };
}
const routineEx = (r) => r.ex.filter(([n]) => libFind(n)).map(([n, sets, x]) => fromLib(n, sets, x));
const libFind = (name) => LIB.find((x) => slug(x.name) === slug(name));

// From the encyclopedia's programming pages: quick routines (page 24) and starter templates (page 23).
ROUTINES.push(
  { id: 'dynwarm', name: 'Dynamic warm-up', mins: 8, about: 'Before lifting, then 1–3 lighter practice sets', ex: [['Walk / easy cardio', 1, { lo: 2, hi: 2 }], ['Arm circles', 1], ['Standing hip circles', 1, { lo: 5, hi: 5, note: 'Each direction' }], ['Bodyweight squat', 1, { lo: 10, hi: 10 }], ['Hip-hinge drill', 1, { lo: 10, hi: 10 }], ['Knee-to-wall ankle rocks', 1, { lo: 10, hi: 10, note: 'Per side' }]] },
  { id: 'upmob', name: 'Upper-body mobility', mins: 7, about: 'Shoulders and upper back', ex: [['Wall slide', 1, { lo: 8, hi: 10 }], ['Open book rotation', 1, { lo: 6, hi: 6, note: 'Per side' }], ['Band pull-apart', 1, { lo: 10, hi: 15 }], ['Band external rotation', 1, { lo: 10, hi: 10 }], ['Bench lat stretch', 1, { lo: 20, hi: 20, note: 'Per side' }]] },
  { id: 'lowmob', name: 'Lower-body mobility', mins: 7, about: 'Ankles, hips and adductors', ex: [['Knee-to-wall ankle rocks', 1, { lo: 10, hi: 10, note: 'Per side' }], ['90/90 switches', 1, { lo: 6, hi: 6, note: 'Per side' }], ['Leg swings front/back', 1, { lo: 10, hi: 10, note: 'Per side' }], ['Half-kneeling adductor rock hold', 1, { unit: 'reps', lo: 8, hi: 8, note: 'Rocks per side' }], ['Supported squat', 1, { lo: 8, hi: 8 }]] },
  { id: 'poststretch', name: 'Post-workout stretch', mins: 10, about: 'Gentle holds, 15–30 s per side', ex: [['Doorway pec stretch (low arms)', 1, { lo: 15, hi: 30 }], ['Bench lat stretch', 1, { lo: 15, hi: 30 }], ['Kneeling hip flexor stretch', 1, { lo: 15, hi: 30 }], ['Supine hamstring stretch with strap', 1, { lo: 15, hi: 30, note: 'Per side' }], ['Supine figure-four stretch', 1, { lo: 15, hi: 30, note: 'Per side' }], ['Wall calf stretch', 1, { lo: 15, hi: 30 }]] },
  { id: 'lowcardio', name: 'Walk, bike or elliptical', mins: 30, about: 'A pace you can talk at; walk, bike or elliptical', ex: [['Brisk walk', 1, { lo: 20, hi: 40 }]] },
  { id: 'intervals', name: 'Bike intervals', mins: 22, about: 'For experienced trainees: 6 × 30 s faster, 90 s easy', ex: [['Easy stationary bike', 1, { lo: 5, hi: 5, note: 'Warm-up' }], ['Bike intervals', 6, { unit: 'sec', lo: 30, hi: 30, rest: 90, note: '30 s faster, then 90 s easy' }], ['Recumbent bike', 1, { lo: 5, hi: 5, note: 'Cool-down, easy' }]] },
);
// ── Recovery: each hard set adds fatigue to its muscle (and a little to helpers), which fades with a half-life. ──
const BIG_M = ['Quads', 'Hamstrings', 'Glutes', 'Lats', 'Chest', 'Upper back'];
const recHalf = (m) => (BIG_M.includes(m) ? 24 : ['Core', 'Calves', 'Forearms'].includes(m) ? 12 : 16);
const recCap = (m) => (BIG_M.includes(m) ? 10 : 8);
const setLoad = (x) => (x.t === 'p' ? 0.5 : x.t === 'd' ? 0.7 : 1) * (x.t === 'f' || x.rir === '0' ? 1.25 : x.rir === '1' ? 1.15 : x.rir === '3' ? 0.85 : x.rir === '4' ? 0.7 : 1);
// Muscles a lift also works hard, at a share of a set.
function helpersOf(name, m) {
  const n = name.toLowerCase(), h = [];
  if (m === 'Chest' && /press|push-up|pushup|dip/.test(n)) h.push(['Triceps', 0.5], ['Front delts', 0.5]);
  if ((m === 'Front delts' || m === 'Side delts') && /press|push press|handstand/.test(n)) h.push(['Triceps', 0.5], ['Side delts', 0.3]);
  if (m === 'Triceps' && /dip|close-grip|close grip/.test(n)) h.push(['Chest', 0.4], ['Front delts', 0.3]);
  if ((m === 'Lats' || m === 'Upper back') && /row|pulldown|pull-up|pullup|chin|pull up/.test(n)) h.push(['Biceps', 0.5], ['Rear delts', 0.3], ['Forearms', 0.3], [m === 'Lats' ? 'Upper back' : 'Lats', 0.4]);
  if (m === 'Quads' && /squat|leg press|lunge|split|step-up|step up/.test(n)) h.push(['Glutes', 0.5]);
  if ((m === 'Hamstrings' || m === 'Glutes') && /deadlift|rdl|romanian|good morning|hinge|swing|hip thrust|bridge/.test(n)) h.push([m === 'Glutes' ? 'Hamstrings' : 'Glutes', 0.5], ...(/deadlift|rdl|romanian|good morning/.test(n) ? [['Upper back', 0.3], ['Core', 0.3]] : []));
  return h.filter(([x]) => x !== m);
}
function recoveryOf(sessions, settings, now = Date.now()) {
  const from = addDays(today(), -7);
  const F = {}, last = {};
  const add = (m, v, at) => { F[m] = (F[m] || 0) + v * Math.pow(2, -Math.max(0, now - at) / 3600e3 / recHalf(m)); };
  for (const s of Object.values(sessions)) {
    if (s.date < from) continue;
    const noon = parseDate(s.date).getTime() + 12 * 3600e3;
    for (const ex of s.exercises || []) {
      const m = muscleOf(ex.name, settings);
      if (NOT_SETS.includes(m)) continue;
      const hs = helpersOf(ex.name, m);
      for (const x of ex.sets) {
        if (!x.done || x.t === 'w') continue;
        const at = x.at || s.finishedAt || noon;
        if (at > now) continue;
        const v = setLoad(x);
        add(m, v, at); for (const [hm, k] of hs) add(hm, v * k, at);
        const L = last[m] || (last[m] = { at: 0, sets: 0, date: s.date });
        if (s.date > L.date || !L.sets) { L.date = s.date; L.sets = 0; }
        if (s.date === L.date) { L.sets++; L.at = Math.max(L.at, at); }
      }
    }
  }
  const out = {};
  for (const m of MUSCLES) {
    if (NOT_SETS.includes(m)) continue;
    const f = F[m] || 0, cap = recCap(m);
    const pct = Math.round(Math.max(0, 100 - (f / cap) * 100));
    const ready = pct >= 85 ? 0 : Math.ceil(recHalf(m) * Math.log2(f / (0.15 * cap)));
    out[m] = { pct, ready, last: last[m] || null, st: pct >= 85 ? 'fresh' : pct >= 50 ? 'mid' : 'low' };
  }
  return out;
}
const REC_NAME = { fresh: 'Ready', mid: 'Recovering', low: 'Still sore' };
const readyIn = (h) => (h <= 1 ? 'within the hour' : h < 24 ? `in about ${h} h` : `in about ${Math.round(h / 24 * 2) / 2} day${h >= 36 ? 's' : ''}`);

// ── Follow-along mobility: stretches picked for the muscles you trained, run as a timed, guided routine. ──
const STRETCH_FOR = {
  Chest: ['Doorway chest stretch'], 'Front delts': ['Doorway pec stretch (low arms)'], 'Side delts': ['Cross-body shoulder stretch'], 'Rear delts': ['Cross-body shoulder stretch'],
  Lats: ['Bench lat stretch', "Child's pose"], 'Upper back': ['Thoracic open book', 'Cat-cow'], Traps: ['Wall slide'], Biceps: ['Doorway pec stretch (low arms)'], Triceps: ['Overhead triceps stretch'],
  Forearms: [], Quads: ['Standing quad stretch', 'Kneeling hip flexor stretch'], Hamstrings: ['Lying hamstring stretch (towel)'], Glutes: ['Figure-4 glute stretch'],
  Calves: ['Wall calf stretch'], Core: ['Cat-cow', "Child's pose"],
};
// ── Gym-day check: recovery of today's muscles, last night's sleep, energy and back pain → train / go lighter / mobility. ──
const SLEEP_CHIPS = [['<5', 4.5], ['5–6', 5.5], ['6–7', 6.5], ['7–8', 7.5], ['8+', 8.5]];
const ENERGY_CHIPS = [['😫', 1], ['😕', 2], ['😐', 3], ['🙂', 4], ['💪', 5]];
function readinessOf({ rec, muscles, sleep, energy, pain }) {
  const parts = [];
  let score = 0;
  if (rec && muscles.length) {
    const low = muscles.filter((m) => rec[m]).sort((a, b) => rec[a].pct - rec[b].pct)[0];
    const p = low ? rec[low].pct : 100;
    const v = p < 50 ? -2 : p < 70 ? -1 : 0;
    score += v;
    parts.push({ ic: '🩹', label: 'Recovery', val: low && p < 85 ? `${low} ${p}%` : 'Muscles ready', v });
  }
  if (sleep != null) { const v = sleep < 5 ? -2 : sleep < 6 ? -1 : sleep >= 7.5 ? 1 : 0; score += v; parts.push({ ic: '😴', label: 'Sleep', val: `${sleep} h`, v }); }
  if (energy != null) { const v = energy <= 1 ? -2 : energy === 2 ? -1 : energy >= 4 ? 1 : 0; score += v; parts.push({ ic: '⚡', label: 'Energy', val: ENERGY_CHIPS[energy - 1]?.[0] || '', v }); }
  if (pain != null) { const v = pain >= 7 ? -3 : pain >= 5 ? -2 : pain >= 3 ? -1 : 0; score += v; parts.push({ ic: '🦴', label: 'Back', val: `${pain}/10`, v }); }
  const verdict = score <= -3 ? 'rest' : score <= -1 ? 'light' : 'go';
  return { score, parts, verdict };
}

// Turn exercise rows into timed steps: holds use their seconds, reps get about 4 s each, per-side work runs twice.
function flowSteps(rows) {
  const out = [];
  for (const r of rows) {
    const lib = libFind(r.name) || {};
    const unit = r.unit || lib.unit || 'reps', note = r.note ?? lib.note ?? '';
    const hi = num(r.hi) ?? lib.hi ?? 30, sets = Math.max(1, r.sets?.length || r.sets || 1);
    const sides = /side|leg\b|each/i.test(note) && !/total/i.test(note);
    const mins = /walk|bike|cardio/i.test(r.name) && unit !== 'sec' && hi >= 2 && hi <= 60 && !/swing/i.test(r.name);
    const d = mins ? hi * 60 : unit === 'sec' ? hi : Math.min(60, Math.max(20, hi * 4));
    const what = mins ? `${hi} min easy` : unit === 'sec' ? `Hold ${hi} s` : `${hi} slow reps`;
    for (let k = 0; k < Math.min(sets, 3); k++) out.push({ name: r.name, note, what, d, sides, round: sets > 1 ? `${k + 1}/${Math.min(sets, 3)}` : '' });
  }
  return out;
}
function cooldownFor(muscles) {
  const seen = new Set(), rows = [];
  for (const m of muscles) for (const n of STRETCH_FOR[m] || []) if (!seen.has(n) && libFind(n) && rows.length < 7) { seen.add(n); rows.push({ name: n, sets: 1, hi: libFind(n).unit === 'sec' ? 30 : libFind(n).hi, unit: libFind(n).unit, note: libFind(n).note }); }
  if (!seen.has("Child's pose") && rows.length < 8) rows.push({ name: "Child's pose", sets: 1, unit: 'sec', hi: 30, note: '' });
  return rows;
}
// Rest-day mobility: loosen up first, then stretch the muscles worked hardest in the last 7 days.
function mobilityFor(sessions, settings) {
  const counts = muscleCounts(sessions, settings, addDays(today(), -6), today());
  const top = Object.entries(counts).filter(([m, n]) => n > 0 && STRETCH_FOR[m]).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([m]) => m);
  const up = !top.length || top.some((m) => UPPER_M.includes(m)), low = !top.length || top.some((m) => !UPPER_M.includes(m));
  const drills = [...(up ? [['Arm circles', 'sec', 20], ['Open book rotation', 'reps', 6, 'Per side']] : []), ...(low ? [['Standing hip circles', 'reps', 5, 'Each direction'], ['90/90 switches', 'reps', 6, 'Per side']] : []), ['Cat-cow', 'reps', 8]];
  const rows = drills.filter(([n]) => libFind(n)).map(([name, unit, hi, note]) => ({ name, sets: 1, unit, hi, note: note || '' }));
  const seen = new Set(rows.map((r) => r.name));
  for (const r of cooldownFor(top.length ? top : ['Hamstrings', 'Glutes', 'Upper back', 'Chest'])) if (!seen.has(r.name) && !(/open book/i.test(r.name) && rows.some((x) => /open book/i.test(x.name))) && rows.length < 9) { seen.add(r.name); rows.push(r); }
  return { top, rows };
}
const flowMins = (steps) => Math.max(1, Math.round(steps.reduce((a, s) => a + 5 + s.d * (s.sides ? 2 : 1) + (s.sides ? 5 : 0), 0) / 60));
const MOB_IDS = ['warm', 'dynwarm', 'upmob', 'lowmob', 'stretch', 'poststretch'];
const D7 = (o) => ({ mon: { title: 'Rest', ex: [] }, tue: { title: 'Rest', ex: [] }, wed: { title: 'Rest', ex: [] }, thu: { title: 'Rest', ex: [] }, fri: { title: 'Rest', ex: [] }, sat: { title: 'Rest', ex: [] }, sun: { title: 'Rest', ex: [] }, ...o });
const gday = (title, list, sets) => ({ title, ex: list.filter(([n]) => libFind(n)).map(([n, st, x]) => fromLib(n, sets || st, x)) });
const G_HOME = [['Box squat to a chair', 2, { lo: 10, hi: 15 }], ['Incline push-up (hands on a table)', 2, { lo: 8, hi: 12 }], ['Band row', 2, { lo: 10, hi: 15 }], ['Glute bridge', 2, { lo: 12, hi: 15 }], ['Dead bug', 2, { lo: 6, hi: 10, note: 'Reps per side' }]];
const G_GYM = [['Leg press', 2, { lo: 10, hi: 12 }], ['Machine chest press', 2, { lo: 8, hi: 12 }], ['Lat pulldown', 2, { lo: 10, hi: 12 }], ['Seated leg curl', 2, { lo: 10, hi: 15 }], ['Dumbbell lateral raise', 2, { lo: 12, hi: 15 }], ['Plank', 2, { lo: 20, hi: 30 }]];
const G_UP = [['Flat barbell bench press', 3, { lo: 8, hi: 12 }], ['Seated cable row', 3, { lo: 8, hi: 12 }], ['Lat pulldown', 2, { lo: 8, hi: 12 }], ['Seated DB shoulder press', 2, { lo: 8, hi: 12 }], ['Dumbbell curl', 2, { lo: 10, hi: 15 }], ['Triceps pushdown', 2, { lo: 10, hi: 15 }]];
const G_LOW = [['Leg press', 3, { lo: 8, hi: 12 }], ['Romanian deadlift', 3, { lo: 8, hi: 12 }], ['Seated leg curl', 2, { lo: 10, hi: 15 }], ['Bulgarian split squat', 2, { lo: 8, hi: 12, note: 'Reps per leg' }], ['Standing calf raise', 2, { lo: 12, hi: 15 }], ['Dead bug', 2, { lo: 8, hi: 12 }]];
const G_PUSH = [['Machine chest press', 3, { lo: 8, hi: 12 }], ['Incline dumbbell press', 2, { lo: 8, hi: 12 }], ['Dumbbell lateral raise', 3, { lo: 12, hi: 15 }], ['Triceps pushdown', 2, { lo: 10, hi: 15 }]];
const G_PULL = [['Lat pulldown', 3, { lo: 8, hi: 12 }], ['Seated cable row', 3, { lo: 8, hi: 12 }], ['Reverse pec deck', 2, { lo: 12, hi: 15 }], ['Dumbbell curl', 2, { lo: 10, hi: 15 }]];
const G_LEGS = [['Goblet squat', 3, { lo: 8, hi: 12 }], ['Romanian deadlift', 3, { lo: 8, hi: 12 }], ['Seated leg curl', 2, { lo: 10, hi: 15 }], ['Standing calf raise', 2, { lo: 12, hi: 15 }], ['Plank', 2, { lo: 20, hi: 30 }]];
TEMPLATES.push(
  { id: 'g-home', name: 'Guide · Home beginner · 3 days', plan: D7({ mon: gday('Home A', G_HOME), wed: gday('Home B', G_HOME), fri: gday('Home C', G_HOME) }) },
  { id: 'g-gym', name: 'Guide · Gym beginner · 3 days', plan: D7({ mon: gday('Gym A', G_GYM), wed: gday('Gym B', G_GYM), fri: gday('Gym C', G_GYM) }) },
  { id: 'g-ul', name: 'Guide · Upper / lower · 4 days', plan: D7({ mon: gday('Upper', G_UP), tue: gday('Lower', G_LOW), thu: gday('Upper', G_UP), fri: gday('Lower', G_LOW) }) },
  { id: 'g-ppl', name: 'Guide · Push / pull / legs · 3 days', plan: D7({ mon: gday('Push', G_PUSH), wed: gday('Pull', G_PULL), fri: gday('Legs', G_LEGS) }) },
  { id: 'g-ulppl', name: 'Guide · Upper / lower + PPL · 5 days', plan: D7({ mon: gday('Upper', G_UP.slice(0, 5), 2), tue: gday('Lower', G_LOW.slice(0, 5), 2), thu: gday('Push', G_PUSH), fri: gday('Pull', G_PULL), sat: gday('Legs', G_LEGS) }) },
);

// One-arm or one-leg work is logged right and left separately.
const UNI_RE = /one[- ]arm|single[- ]|split squat|bulgarian|lunge|step[- ]?up|archer|concentration|kickback|pallof|suitcase|lean-away/i;
const isUni = (ex, settings) => {
  const o = settings?.uniBy?.[slug(ex.name)];
  return o != null ? o : ex.unit === 'reps' && UNI_RE.test(ex.name);
};

// ── Calories ──────────────────────────────────────────────────────────────────
// Typical home-style values per serving. [name, serving, kcal, protein g, grams per serving (optional), group]
const FOOD_DB_RAW = [
  // Kerala and South Indian
  ['Kerala parotta', '1 piece', 250, 5, 80, 'Kerala'], ['Puttu', '1 cup', 200, 4, 100, 'Kerala'], ['Appam', '1 piece', 120, 2, 60, 'Kerala'],
  ['Idiyappam', '1 piece', 50, 1, 25, 'Kerala'], ['Idli', '1 piece', 60, 2, 40, 'Kerala'], ['Dosa, plain', '1 piece', 140, 3, 70, 'Kerala'],
  ['Masala dosa', '1 piece', 300, 6, 160, 'Kerala'], ['Upma', '1 cup', 250, 6, 200, 'Kerala'], ['Pathiri', '1 piece', 90, 2, 35, 'Kerala'],
  ['Matta rice (red rice), cooked', '1 cup', 200, 4.5, 160, 'Kerala'], ['Sambar', '1 cup', 140, 6, 240, 'Kerala'], ['Avial', '1 cup', 150, 4, 200, 'Kerala'],
  ['Thoran (vegetable)', '1 cup', 120, 3, 150, 'Kerala'], ['Kadala curry', '1 cup', 270, 12, 240, 'Kerala'], ['Kerala beef curry', '1 cup', 320, 30, 200, 'Kerala'],
  ['Beef fry / ularthiyathu', '100 g', 300, 26, 100, 'Kerala'], ['Kerala fish curry', '1 cup', 220, 22, 220, 'Kerala'], ['Fish fry', '1 piece', 200, 20, 100, 'Kerala'],
  ['Egg roast', '2 eggs + gravy', 260, 13, 200, 'Kerala'], ['Kerala chicken curry', '1 cup', 300, 28, 220, 'Kerala'], ['Moru curry', '1 cup', 110, 4, 240, 'Kerala'],
  ['Pazham pori', '1 piece', 150, 1.5, 60, 'Kerala'], ['Parippu vada', '1 piece', 90, 3, 30, 'Kerala'], ['Uzhunnu vada', '1 piece', 130, 3, 45, 'Kerala'],
  ['Banana chips', '30 g', 160, 1, 30, 'Kerala'], ['Payasam', '1 cup', 300, 6, 200, 'Kerala'], ['Alfaham chicken', 'quarter', 320, 32, 200, 'Kerala'],
  ['Kuzhimandi chicken', '1 plate', 750, 40, 450, 'Kerala'], ['Shawarma roll', '1 roll', 450, 25, 250, 'Kerala'],
  // Rice and breads
  ['Rice, white, cooked', '1 cup', 205, 4, 160, 'Rice & breads'], ['Chapati', '1 medium', 120, 3.5, 40, 'Rice & breads'], ['Phulka', '1 piece', 85, 2.5, 30, 'Rice & breads'],
  ['Paratha, plain', '1 piece', 230, 5, 80, 'Rice & breads'], ['Aloo paratha', '1 piece', 300, 6, 120, 'Rice & breads'], ['Puri', '1 piece', 100, 1.5, 25, 'Rice & breads'],
  ['Chicken biryani', '1 plate', 600, 28, 350, 'Rice & breads'], ['Ghee rice', '1 cup', 300, 4, 160, 'Rice & breads'], ['Curd rice', '1 cup', 230, 6, 200, 'Rice & breads'],
  ['Lemon rice', '1 cup', 280, 5, 180, 'Rice & breads'], ['Chicken fried rice', '1 plate', 550, 20, 350, 'Rice & breads'], ['Noodles', '1 plate', 450, 12, 300, 'Rice & breads'],
  ['Poha', '1 cup', 250, 5, 160, 'Rice & breads'], ['Bread slice, white', '1 slice', 75, 2.5, 28, 'Rice & breads'], ['Bread slice, brown', '1 slice', 70, 3, 28, 'Rice & breads'],
  // Curries and dals
  ['Dal', '1 cup', 180, 12, 240, 'Curries'], ['Rajma', '1 cup', 210, 11, 240, 'Curries'], ['Chana masala', '1 cup', 270, 12, 240, 'Curries'],
  ['Paneer butter masala', '1 cup', 380, 15, 220, 'Curries'], ['Palak paneer', '1 cup', 280, 14, 220, 'Curries'], ['Egg curry', '2 eggs + gravy', 280, 13, 220, 'Curries'],
  ['Chicken curry', '1 cup', 300, 28, 220, 'Curries'], ['Butter chicken', '1 cup', 450, 30, 220, 'Curries'], ['Mixed veg curry', '1 cup', 150, 4, 200, 'Curries'],
  // Protein
  ['Egg, boiled', '1 egg', 72, 6, 50, 'Protein'], ['Omelette', '2 eggs', 190, 13, 120, 'Protein'], ['Egg white', '1 white', 17, 3.6, 33, 'Protein'],
  ['Chicken breast, cooked', '100 g', 165, 31, 100, 'Protein'], ['Chicken 65 / fried', '100 g', 290, 22, 100, 'Protein'], ['Fish, grilled', '100 g', 150, 24, 100, 'Protein'],
  ['Paneer', '100 g', 265, 18, 100, 'Protein'], ['Soya chunks, dry', '50 g', 172, 26, 50, 'Protein'], ['Tofu', '100 g', 145, 15, 100, 'Protein'],
  ['Whey protein', '1 scoop', 120, 24, 32, 'Protein'], ['Greek yogurt', '1 cup', 150, 17, 200, 'Protein'], ['Curd', '1 cup', 100, 8, 200, 'Protein'],
  ['Milk, toned', '250 ml', 150, 8, 250, 'Protein'], ['Peanut butter', '1 tbsp', 95, 4, 16, 'Protein'], ['Sprouts (moong)', '1 cup', 100, 7, 100, 'Protein'],
  // Snacks and sweets
  ['Samosa', '1 piece', 260, 4, 100, 'Snacks & sweets'], ['Peanuts', '30 g', 170, 7.5, 30, 'Snacks & sweets'], ['Almonds', '10 nuts', 70, 2.5, 12, 'Snacks & sweets'],
  ['Marie biscuit', '1 biscuit', 25, 0.5, 6, 'Snacks & sweets'], ['Gulab jamun', '1 piece', 150, 2, 50, 'Snacks & sweets'], ['Jalebi', '1 piece', 150, 1, 40, 'Snacks & sweets'],
  ['Ladoo', '1 piece', 180, 3, 40, 'Snacks & sweets'], ['Dark chocolate', '20 g', 110, 1.5, 20, 'Snacks & sweets'], ['Oats', '40 g dry', 150, 5, 40, 'Snacks & sweets'],
  // Fruit and drinks
  ['Banana', '1 medium', 105, 1, 120, 'Fruit & drinks'], ['Apple', '1 medium', 95, 0.5, 180, 'Fruit & drinks'], ['Orange', '1 medium', 60, 1.2, 130, 'Fruit & drinks'],
  ['Mango', '1 cup', 100, 1.4, 165, 'Fruit & drinks'], ['Papaya', '1 cup', 60, 1, 145, 'Fruit & drinks'], ['Dates', '1 date', 20, 0.2, 7, 'Fruit & drinks'],
  ['Tea with milk and sugar', '1 cup', 90, 2.5, 150, 'Fruit & drinks'], ['Coffee with milk and sugar', '1 cup', 90, 3, 150, 'Fruit & drinks'], ['Black coffee / tea', '1 cup', 5, 0, 150, 'Fruit & drinks'],
  ['Buttermilk', '1 glass', 40, 3, 250, 'Fruit & drinks'], ['Sweet lassi', '1 glass', 220, 8, 250, 'Fruit & drinks'], ['Fresh lime soda, sweet', '1 glass', 80, 0, 300, 'Fruit & drinks'],
  ['Fresh orange juice', '250 ml', 110, 2, 250, 'Fruit & drinks'], ['Cola', '330 ml', 140, 0, 330, 'Fruit & drinks'],
  // Fast food and extras
  ['Pizza', '1 slice', 280, 12, 110, 'Fast food'], ['Chicken burger', '1 burger', 450, 22, 200, 'Fast food'], ['French fries', 'medium', 320, 4, 115, 'Fast food'],
  ['Ghee', '1 tsp', 45, 0, 5, 'Fast food'], ['Coconut oil', '1 tsp', 40, 0, 5, 'Fast food'], ['Sugar', '1 tsp', 16, 0, 4, 'Fast food'],
];
const FOOD_DB = FOOD_DB_RAW.map(([name, unit, kcal, protein, g, group]) => ({ k: 'db-' + slug(name), name, unit, kcal, protein, g, group }));
const FOOD_GROUPS = ['Kerala', 'Rice & breads', 'Curries', 'Protein', 'Snacks & sweets', 'Fruit & drinks', 'Fast food'];

// Exercise energy, from the Compendium of Physical Activities (MET × kg × hours). Estimates, not measurements.
const metForCardio = (type, min, km) => {
  const kmh = km && min ? num(km) / (num(min) / 60) : null;
  const t = String(type).toLowerCase();
  if (t === 'walk' && kmh) return kmh < 4 ? 3.0 : kmh < 5 ? 3.5 : kmh < 6 ? 4.3 : 5.0;
  if (t === 'run' && kmh) return kmh < 8 ? 8.3 : kmh < 10 ? 9.8 : kmh < 11.5 ? 11.0 : 11.8;
  if (t === 'cycling' && kmh) return kmh < 16 ? 4.0 : kmh < 19 ? 6.8 : kmh < 22 ? 8.0 : 10.0;
  return { walk: 3.5, 'incline walk': 6.0, cycling: 6.8, run: 9.8, elliptical: 5.0, swim: 7.0, sport: 6.0, cricket: 5.0, 'jump rope': 11.0, hiit: 8.0, rowing: 7.0, stairs: 9.0, badminton: 5.5, football: 7.0 }[t] ?? 5.0;
};
const weightOn = (body, date) => {
  let best = null;
  for (const b of Object.values(body || {})) if (num(b.weight) && b.date <= date && (!best || b.date > best.date)) best = b;
  if (!best) for (const b of Object.values(body || {})) if (num(b.weight) && (!best || b.date < best.date)) best = b;
  return best ? num(best.weight) : null;
};
function sessionBurn(session, kg) {
  if (!session || !kg) return null;
  const done = session.exercises.flatMap((e) => e.sets.filter((x) => x.done).map(() => e));
  if (!done.length) return null;
  const lastAt = Math.max(0, ...session.exercises.flatMap((e) => e.sets.map((x) => x.at || 0)));
  let mins = session.startedAt ? ((session.finishedAt || lastAt || session.startedAt) - session.startedAt) / 60000 : 0;
  if (!(mins > 5) || mins > 240) mins = Math.min(120, done.length * 2.5); // no usable clock: about 2.5 min a set with rest
  const cardioShare = done.filter((e) => ['Cardio'].includes(autoMuscle(e.name))).length / done.length;
  const met = 5.0 + 3.0 * cardioShare; // strength training with rests ~5, circuits nearer 8
  return { kcal: Math.round(met * kg * (mins / 60)), mins: Math.round(mins) };
}
const cardioBurn = (cardio, kg) => (kg ? Math.round((cardio || []).reduce((a, c) => a + metForCardio(c.type, c.min, c.km) * kg * ((num(c.min) || 0) / 60), 0)) : null);
const stepsBurn = (steps, kg) => (kg && num(steps) ? Math.round(num(steps) * 0.0006 * kg) : null);

// Mifflin-St Jeor resting energy, then activity and goal.
const ACTIVITY = [
  { k: 1.2, label: 'Mostly sitting', about: 'Under 5k steps, little exercise' },
  { k: 1.375, label: 'Lightly active', about: '5–7k steps or 1–3 workouts a week' },
  { k: 1.55, label: 'Active', about: '7–10k steps and 3–5 workouts a week' },
  { k: 1.725, label: 'Very active', about: '10k+ steps and 6+ hard sessions, or a physical job' },
];
const GOALS = [
  { k: 'cut', label: 'Cut', pct: -0.2, about: 'About 0.5 kg a week down' },
  { k: 'slow', label: 'Slow cut', pct: -0.12, about: 'Easier to stick to, keeps more strength' },
  { k: 'keep', label: 'Maintain', pct: 0, about: 'Recomp at the same weight' },
  { k: 'bulk', label: 'Lean bulk', pct: 0.08, about: 'Slow gain, about 0.25 kg a week' },
];
const bmrOf = ({ sex, kg, cm, age }) => (kg && cm && age ? Math.round(10 * kg + 6.25 * cm - 5 * age + (sex === 'f' ? -161 : 5)) : null);
// Real maintenance from your own logs: average calories eaten minus the energy in the weight trend (7700 kcal ≈ 1 kg).
function measuredTdee(data, end = today(), days = 28) {
  const from = addDays(end, -(days - 1));
  // Today's food is still being logged, so it's left out until the day is over.
  const eaten = Object.values(data.daily || {}).filter((d) => d.date >= from && d.date < end && num(d.kcal) > 600).map((d) => num(d.kcal));
  const ws = Object.values(data.body || {}).filter((b) => b.date >= from && b.date <= end && num(b.weight)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const need = { food: Math.max(0, 10 - eaten.length), weigh: Math.max(0, 8 - ws.length) };
  const span = ws.length > 1 ? (new Date(ws[ws.length - 1].date) - new Date(ws[0].date)) / 864e5 : 0;
  if (need.food || need.weigh || span < 14) return { ok: false, need, span: Math.round(span), foodDays: eaten.length, weighIns: ws.length };
  const xs = ws.map((b) => (new Date(b.date) - new Date(ws[0].date)) / 864e5), ys = ws.map((b) => num(b.weight));
  const mx = avg(xs), my = avg(ys);
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0); // kg per day
  const kcal = avg(eaten);
  return { ok: true, tdee: Math.round((kcal - slope * 7700) / 10) * 10, kcal: Math.round(kcal), perWeek: r1(slope * 7), foodDays: eaten.length, weighIns: ws.length, span: Math.round(span) };
}

const DEFAULT_FOODS = [
  { k: 'egg', name: 'Egg', kcal: 72, protein: 6 }, { k: 'whey', name: 'Whey, 1 scoop', kcal: 120, protein: 24 },
  { k: 'chick', name: 'Chicken breast, 100 g', kcal: 165, protein: 31 }, { k: 'rice', name: 'Rice, 1 cup cooked', kcal: 205, protein: 4 },
  { k: 'chap', name: 'Chapati', kcal: 120, protein: 3 }, { k: 'dal', name: 'Dal, 1 cup', kcal: 180, protein: 12 },
  { k: 'paneer', name: 'Paneer, 100 g', kcal: 265, protein: 18 }, { k: 'curd', name: 'Curd, 1 cup', kcal: 100, protein: 8 },
  { k: 'milk', name: 'Milk, 250 ml', kcal: 150, protein: 8 }, { k: 'soya', name: 'Soya chunks, 50 g', kcal: 172, protein: 26 },
  { k: 'oats', name: 'Oats, 40 g', kcal: 150, protein: 5 }, { k: 'banana', name: 'Banana', kcal: 105, protein: 1 },
];

const DEFAULT_SETTINGS = {
  plan: SEED_PLAN, phase: 'recon', startDate: null,
  height: 170, targetWeight: 70, targetWaist: 85, updatedAt: 0,
  programs: [], activeProgram: 'PPL 6-day',
  deloadFrom: null, deloadEvery: 6, weeklyGoal: 5,
  muscleTargets: DEFAULT_TARGETS,
  kcal: 2000, protein: 140, water: 8, steps: 8000, sleep: 7,
  restBy: {}, noteBy: {}, muscleBy: {}, bar: 20,
  apiRenewed: '2026-12-15', uniBy: {}, foods: DEFAULT_FOODS,
  trackPain: true, priority: ['Lats', 'Side delts'], name: '', goal: 'cut',
};

/* ───────────────────────── Helpers ───────────────────────── */

const pad = (n) => String(n).padStart(2, '0');
const fmtDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => fmtDate(new Date());
const parseDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dayOf = (s) => DAYS[(parseDate(s).getDay() + 6) % 7];
const prettyDate = (s, opts = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  parseDate(s).toLocaleDateString(undefined, opts);
const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return fmtDate(d); };
const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 864e5);
const weekStart = (s) => addDays(s, -((parseDate(s).getDay() + 6) % 7));
const num = (v) => (v === '' || v == null || isNaN(+v) ? null : +v);
const r1 = (v) => Math.round(v * 10) / 10;
const roundTo = (v, step) => Math.round(Math.round(v / step) * step * 100) / 100;
const e1rm = (w, r) => (w > 0 && r > 0 ? w * (1 + Math.min(r, 15) / 30) : 0);
const clone = (o) => JSON.parse(JSON.stringify(o));
const unitLabel = (u) => (u === 'sec' ? 'sec' : u === 'min' ? 'min' : 'reps');
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const isDB = (name) => /dumbbell|\bdb\b/i.test(name);
const fmtK = (v) => (v >= 10000 ? `${r1(v / 1000)}k` : String(v));

const LS_KEY = 'gymlog.v1';
const PH_KEY = 'gymlog.photos';
const BK_KEY = 'gymlog.lastBackup';
const ACCT_KEY = 'gymlog.account';
const PEND_KEY = 'gymlog.pending';
const DEV_KEY = 'gymlog.device';
const MISS_KEY = 'gymlog.missedSeen';
const loadJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const saveJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
// Photos live in IndexedDB: far more room than localStorage's ~5 MB (about 25 photos).
const photoDB = (() => {
  let p = null;
  const open = () => p || (p = new Promise((res, rej) => {
    try {
      const r = indexedDB.open('replog', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('photos');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    } catch (e) { rej(e); }
  }));
  const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction('photos', mode); const out = fn(t.objectStore('photos')); t.oncomplete = () => res(out?.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }); };
  return {
    all: () => tx('readonly', (st) => { const out = {}; const c = st.openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { out[cur.key] = cur.value; cur.continue(); } }; return { get result() { return out; } }; }),
    write: (puts, dels) => tx('readwrite', (st) => { for (const [k, v] of puts) st.put(v, k); for (const k of dels) st.delete(k); }),
  };
})();
const defaultApi = () => (typeof window !== 'undefined' && window.REPLOG_API) || '';
const inClaude = () => typeof window !== 'undefined' && !!window.claude && typeof window.claude.use === 'function';

// Data bags synced as one document per item: s = sessions, b = body, d = daily log, p = photos.
const BAGS = { s: 'sessions', b: 'body', d: 'daily', p: 'photos' };

function weekNo(start, date) {
  if (!start) return 1;
  return Math.max(1, Math.floor((parseDate(date) - parseDate(start)) / 6048e5) + 1);
}

/* Training blocks: weeks of hypertrophy, strength and deload that repeat, changing rep ranges and sets on their own. */
const BLOCK_PH = {
  h: { name: 'Hypertrophy', note: '8–12 reps on big lifts, 10–15 on small ones · stop 1–2 short' },
  s: { name: 'Strength', note: '4–6 reps on big lifts with an extra set and longer rests · stop 1–3 short' },
  d: { name: 'Deload', note: 'Fewer sets at about 60% weight, nothing hard' },
};
const BLOCK_PRESETS = [
  { id: 'hsd', name: 'Hypertrophy → strength → deload', ph: [['h', 4], ['s', 3], ['d', 1]] },
  { id: 'hd', name: 'Hypertrophy + deload', ph: [['h', 5], ['d', 1]] },
  { id: 'sd', name: 'Strength + deload', ph: [['s', 3], ['d', 1]] },
  { id: 'long', name: 'Long build', ph: [['h', 6], ['s', 4], ['d', 1]] },
];
function blockOn(settings, date) {
  const b = settings.block;
  if (!b?.on || !b.start || !b.ph?.length || date < b.start) return null;
  const total = b.ph.reduce((a, x) => a + x[1], 0); if (!total) return null;
  const wk = Math.floor(daysBetween(b.start, date) / 7); const inC = wk % total;
  let acc = 0;
  for (let i = 0; i < b.ph.length; i++) {
    const [p, n] = b.ph[i];
    if (inC < acc + n) { const nx = b.ph[(i + 1) % b.ph.length]; return { p, week: inC - acc + 1, of: n, cycleWeek: inC + 1, total, cycle: Math.floor(wk / total) + 1, next: nx[0], nextOn: addDays(b.start, (wk - inC + acc + n) * 7) }; }
    acc += n;
  }
  return null;
}
// Rep ranges and sets for a block week. Only weighted rep exercises change; bodyweight, timed and cardio work stays as planned.
function blockEx(ex, p) {
  if (!p || p === 'd' || ex.unit !== 'reps' || ex.bw || ['Mobility', 'Cardio'].includes(autoMuscle(ex.name))) return ex;
  const c = ex.kind === 'c';
  if (p === 'h') return { ...ex, lo: c ? 8 : 10, hi: c ? 12 : 15 };
  return { ...ex, lo: c ? 4 : 6, hi: c ? 6 : 10, sets: c ? Math.min(5, (ex.sets || 3) + 1) : ex.sets, ...(c ? { rest: Math.max(ex.rest || 0, 180) } : {}) };
}
// ── Exercise rotation: same plan, same muscles and sets, but each exercise cycles through close variations every N weeks. ──
const ROT_BAD = /\(|range|progression|unloaded|assisted|partial|isometric|hold\b/i;
function rotPool(name, settings) {
  const me = libFind(name);
  if (!me || ['Cardio', 'Mobility'].includes(autoMuscle(me.name))) return [name];
  const uni = (x) => /each|side|per leg|per arm/i.test(x.note || '') || /single|one-arm|one arm|1-arm|split|lunge|step-up/i.test(x.name);
  const have = equipFor(settings, false);
  const L = LVN[me.lvl] ?? 1, unit = me.unit || 'reps';
  const fits = (x) => slug(x.name) !== slug(me.name) && (x.unit || 'reps') === unit && !!x.bw === !!me.bw && x.kind === me.kind && uni(x) === uni(me) && hasDemo(x.name) && canDo(x.name, have) && !ROT_BAD.test(x.name);
  const near = (a, b) => Math.abs((LVN[a.lvl] ?? 1) - L) - Math.abs((LVN[b.lvl] ?? 1) - L) || (a.name < b.name ? -1 : 1);
  let alts = me.fam != null ? LIB.filter((x) => x.fam === me.fam && Math.abs((LVN[x.lvl] ?? 1) - L) <= 1 && fits(x)).sort(near) : [];
  if (alts.length < 2) {
    const m = autoMuscle(me.name), seen = new Set(alts.map((x) => x.name));
    for (const x of (SWAPS[m] || []).map(libFind).filter(Boolean)) if (!seen.has(x.name) && fits(x) && autoMuscle(x.name) === m) { alts.push(x); seen.add(x.name); }
  }
  return [me.name, ...alts.slice(0, 3).map((x) => x.name)];
}
const rotStartOf = (settings) => settings.rot?.start || weekStart(today());
function rotIndex(settings, date) {
  const r = settings.rot;
  if (!r?.on || date < rotStartOf(settings)) return 0;
  return Math.floor(daysBetween(rotStartOf(settings), date) / 7 / (r.every || 1));
}
const rotKept = (settings, ex, i) => (settings.rot?.keepMain !== false && ex.kind === 'c' && i < 2) || (settings.rot?.lock || []).includes(slug(ex.name));
// The plan's exercises for a day, with this period's variations swapped in.
function rotateDay(exs, settings, date) {
  const k = rotIndex(settings, date);
  if (!k) return exs;
  const used = new Set(exs.map((e) => slug(e.name)));
  return exs.map((ex, i) => {
    if (rotKept(settings, ex, i)) return ex;
    const pool = rotPool(ex.name, settings);
    if (pool.length < 2) return ex;
    for (let j = 0; j < pool.length; j++) {
      const n = pool[(k + j) % pool.length];
      if (slug(n) === slug(ex.name)) return ex;
      if (used.has(slug(n))) continue;
      used.add(slug(n));
      const x = libFind(n);
      return { ...ex, name: x.name, unit: x.unit || 'reps', bw: !!x.bw, note: x.note || '', kind: x.kind, rot: ex.name };
    }
    return ex;
  });
}
const isDeload = (settings, date) => (!!settings.deloadFrom && date >= settings.deloadFrom && date < addDays(settings.deloadFrom, 7)) || blockOn(settings, date)?.p === 'd';

function setsFor(ex, phase, deload) {
  const base = phase === 'recon' ? Math.min(2, ex.sets) : ex.sets;
  return deload ? Math.max(1, Math.ceil(base * 0.6)) : base;
}

const blankSet = (w = '') => ({ w, r: '', rir: '', t: '', done: false });

function newSession(date, settings, day) {
  const tpl = settings.plan[day] || { title: 'Workout', ex: [] };
  const deload = isDeload(settings, date);
  const bl = blockOn(settings, date);
  return {
    date, day, title: tpl.title, phase: settings.phase, deload, ...(bl ? { block: bl.p } : {}),
    exercises: rotateDay(tpl.ex, settings, date).map((ex0) => blockEx(ex0, bl?.p)).map((ex) => ({
      k: rid(), name: ex.name, ...(ex.rot ? { rot: ex.rot } : {}), lo: ex.lo, hi: ex.hi, kind: ex.kind, unit: ex.unit, bw: ex.bw, note: ex.note, ...(ex.rest != null ? { rest: ex.rest } : {}),
      sets: Array.from({ length: setsFor(ex, settings.phase, deload) }, () => blankSet()),
    })),
    painBefore: '', painAfter: '', notes: '', updatedAt: 0,
  };
}

// Working sets only: warm-ups never count toward volume, PRs or progression.
const doneSets = (ex) => ex.sets.filter((s) => s.done && num(s.r) != null && s.t !== 'w');

// Total reps in a set: both sides added up when right and left were logged separately.
const repsOf = (st) => (st.rR != null && st.rL != null && st.rR !== '' && st.rL !== '' ? (num(st.rR) || 0) + (num(st.rL) || 0) : num(st.r) || 0);
const setVol = (st) => (num(st.w) || 0) * repsOf(st);

function sessionStats(s) {
  let sets = 0, total = 0, vol = 0, reps = 0;
  for (const ex of s.exercises) for (const st of ex.sets) {
    total++;
    if (st.done) {
      sets++;
      if (ex.unit === 'reps' && st.t !== 'w') { const rr = repsOf(st); vol += (num(st.w) || 0) * rr; reps += rr; }
    }
  }
  return { sets, total, vol: Math.round(vol), reps };
}

function buildIndex(sessions) {
  const idx = {};
  for (const s of Object.values(sessions)) for (const ex of s.exercises || []) {
    const sets = doneSets(ex);
    if (!sets.length) continue;
    (idx[slug(ex.name)] ||= []).push({ date: s.date, name: ex.name, sets, unit: ex.unit, bw: ex.bw, kind: ex.kind });
  }
  for (const k in idx) idx[k].sort((a, b) => (a.date < b.date ? -1 : 1));
  return idx;
}

const bestOf = (sets) => Math.max(0, ...sets.map((s) => e1rm(num(s.w) || 0, num(s.r) || 0)));

function lastBefore(index, name, date) {
  const arr = index[slug(name)];
  if (!arr) return null;
  for (let i = arr.length - 1; i >= 0; i--) if (arr[i].date < date) return arr[i];
  return null;
}
const REP_TARGETS = [1, 3, 5, 8, 10, 12, 15];
// Heaviest weight lifted for at least N reps, for each N.
// Keep only rep counts whose best is heavier than the next higher count (15 kg for 12+ already covers 8+).
const distinctBests = (rb) => REP_TARGETS.filter((t, i) => rb[t] && !REP_TARGETS.slice(i + 1).some((u) => rb[u] && rb[u].w >= rb[t].w));
function repBests(arr) {
  const out = {};
  for (const r of arr) for (const x of r.sets) {
    const w = num(x.w) || 0, n = num(x.r) || 0;
    if (!w) continue;
    for (const t of REP_TARGETS) if (n >= t && (!out[t] || w > out[t].w)) out[t] = { w, date: r.date, reps: n };
  }
  return out;
}
const lastSameTitle = (sessions, date, title) => Object.values(sessions).filter((x) => x.date < date && x.title === title && sessionStats(x).sets > 0).sort((a, b) => (a.date < b.date ? 1 : -1))[0] || null;
const bestBefore = (index, name, date) => (index[slug(name)] || []).filter((r) => r.date < date).reduce((m, r) => Math.max(m, bestOf(r.sets)), 0);

// Weight jump, learned from the weights you actually use: 12.5 or 7.5 kg dumbbells mean 2.5 kg steps,
// 22 or 24 kg mean 2 kg steps, cable stacks logged at 10/15/20 mean 5 kg steps.
function stepFor(ex, last) {
  const ws = (last?.sets || []).map((x) => num(x.w) || 0).filter((w) => w > 0);
  const off25 = ws.some((w) => Math.abs(w / 2.5 - Math.round(w / 2.5)) > 1e-6);
  if (isDB(ex.name)) return off25 ? 2 : 2.5;
  if (off25) return 1;
  const barbell = /barbell|bench press|squat|deadlift|smith/i.test(ex.name);
  if (!barbell && ws.length && ws.every((w) => w % 5 === 0) && Math.max(...ws) >= 15) return 5;
  return 2.5;
}

// Double progression. The working weight is the heaviest weight that reached the bottom of the rep range
// (counting reps you had left in reserve), so one failed heavy set doesn't set your target.
function progression(ex, last, phase, deload) {
  if (autoMuscle(ex.name) === 'Mobility') return { cls: 'n', next: null, text: `${ex.unit === 'sec' ? `Hold ${ex.lo}${ex.hi > ex.lo ? `–${ex.hi}` : ''} seconds` : `${ex.lo}–${ex.hi} slow reps`}${/side/i.test(ex.note || '') ? ' each side' : ''}. Ease in and breathe, it should never hurt` };
  if (autoMuscle(ex.name) === 'Cardio' && ex.unit === 'sec') {
    if (!last) return { cls: 'n', next: null, text: `Work ${ex.lo}–${ex.hi} seconds per round at a pace you can keep. Tap ▶ on a set for the timer` };
    const ws0 = last.sets.map((x) => num(x.r) || 0);
    return ws0.every((r) => r >= ex.hi) ? { cls: 'up', next: null, text: `Hit ${ex.hi} s every round. Add a round, or shorten the rest` } : { cls: 'keep', next: null, text: `Build toward ${ex.hi} s on every round` };
  }
  if (!last) return { cls: 'n', next: null, text: ex.bw ? `First log. Do ${ex.lo}–${ex.hi} ${unitLabel(ex.unit)}, stopping 1–2 short of failure` : phase === 'recon' ? 'First log. Go light, 3–4 reps in reserve' : 'First log. Find a weight that leaves 1–3 reps in reserve' };
  const ws = last.sets.map((x) => ({ w: num(x.w) || 0, r: num(x.r) || 0, rir: num(x.rir) }));
  const topW = Math.max(0, ...ws.map((x) => x.w));
  const rated = ws.filter((x) => x.rir != null);
  const grind = rated.length >= 2 && rated.filter((x) => x.rir === 0).length >= Math.ceil(rated.length * 2 / 3);
  const grindTxt = grind ? ' · Last time was mostly 0 RIR, leave 1–2 in reserve' : '';
  if (ex.bw || ex.unit !== 'reps') {
    if (ws.every((x) => x.r >= ex.hi)) return { cls: 'up', next: null, text: HARDER[ex.name] ? `Hit ${ex.hi} ${unitLabel(ex.unit)} on every set. Next time try ${HARDER[ex.name]}` : `Hit ${ex.hi} ${unitLabel(ex.unit)} on every set. Make it harder` };
    return { cls: 'keep', next: null, text: `Build toward ${ex.hi} ${unitLabel(ex.unit)} on every set` };
  }
  const step = stepFor(ex, last);
  const ok = ws.filter((x) => x.w > 0 && x.r + (x.rir ?? 0) >= ex.lo);
  const workW = ok.length ? Math.max(...ok.map((x) => x.w)) : topW;
  const atW = ws.filter((x) => x.w === workW);
  if (deload) {
    const next = workW ? roundTo(workW * 0.6, step) : null;
    return { cls: 'dl', next, text: `Deload week. About ${next ?? '60%'} kg, easy reps, 3+ in reserve` };
  }
  if (!workW) return { cls: 'keep', next: null, text: `Aim for ${ex.lo}–${ex.hi} reps` };
  // The rep range changed (a new training block): work out a starting weight from last time's estimated max.
  const lastTop = Math.max(0, ...ws.filter((x) => x.w === workW).map((x) => x.r));
  if (lastTop > ex.hi + 3 || (lastTop && lastTop < ex.lo - 3)) {
    const e1 = Math.max(0, ...ws.map((x) => e1rm(x.w, x.r + Math.min(3, x.rir ?? 1))));
    const next = roundTo((e1 / (1 + ((ex.lo + ex.hi) / 2 + 1) / 30)), step);
    if (next > 0) return { cls: next > workW ? 'up' : 'keep', next, text: `New rep range ${ex.lo}–${ex.hi}. Last time ${workW} kg × ${lastTop}, so start around ${next} kg${grindTxt}` };
  }
  if (topW > workW) {
    const fail = ws.filter((x) => x.w === topW).map((x) => x.r).join('/');
    return { cls: 'hold', next: workW, text: `Work at ${workW} kg. ${topW} kg only got ${fail} reps, so add reps at ${workW} first${grindTxt}` };
  }
  if (!ok.length) return { cls: 'hold', next: roundTo(Math.max(step, topW - step), step), text: `Under ${ex.lo} reps at ${topW} kg. Drop to ${roundTo(Math.max(step, topW - step), step)} kg and build back up` };
  if (atW.every((x) => x.r >= ex.hi)) { const next = roundTo(workW + step, step); return { cls: 'up', next, text: `${workW} kg hit ${ex.hi}+ on every set. Go up to ${next} kg${grindTxt}` }; }
  const easy = atW.length && atW.every((x) => x.rir != null && x.rir >= 4) && phase !== 'recon';
  return { cls: grind ? 'hold' : easy ? 'up' : 'keep', next: workW, text: easy ? `Stay at ${workW} kg and push closer: 4+ reps were left in reserve${grindTxt}` : `Stay at ${workW} kg and add reps${grindTxt}` };
}

// What to aim for on one set today: the progression's weight, and reps that move you forward.
// Weight just went up → bottom of the rep range. Same weight → one more rep than last time, up to the top.
function setTarget(ex, h, lastSet, deload) {
  const lastW = num(lastSet?.w), lastR = num(lastSet?.r);
  const w = h?.next ?? lastW ?? null;
  const step = ex.unit === 'sec' ? 5 : ex.unit === 'min' ? 1 : 1;
  let r;
  if (lastR == null) r = ex.unit === 'reps' ? ex.lo : ex.lo;
  else if (deload) r = Math.max(ex.lo, lastR - 2);
  else if (!ex.bw && ex.unit === 'reps' && w != null && lastW != null && w > lastW) r = ex.lo;
  else if (!ex.bw && ex.unit === 'reps' && w != null && lastW != null && w < lastW) r = Math.min(ex.hi, Math.max(lastR, ex.lo + 2));
  else if (h?.cls === 'hold' && /0 RIR/.test(h.text || '')) r = lastR;
  else r = Math.min(ex.hi, lastR >= ex.hi ? ex.hi : lastR + step);
  const up = (w != null && lastW != null && w > lastW) || (lastR != null && r > lastR && w === lastW) || (lastR != null && r > lastR && ex.bw);
  return { w: ex.bw && !lastW ? null : w, r, up };
}

// The values a set gets when you tick it without typing: today's target, else last time, else the top of the range.
function fillForSet(ex, st, ls, h, deload, uni) {
  const fill = { ...st, done: true, at: Date.now() };
  const T = fill.t === 'w' || !ls ? null : setTarget(ex, h, ls, deload);
  if (fill.w === '' && fill.t !== 'w') { const w = T?.w ?? h?.next ?? ls?.w; if (w != null && w !== '') fill.w = String(w); }
  if (uni) {
    const bump = T && num(ls?.r) != null ? T.r - num(ls.r) : 0;
    if (!fill.rR) fill.rR = String(Math.min(ex.hi, (num(ls?.rR ?? ls?.r) ?? ex.hi) + bump));
    if (!fill.rL) fill.rL = String(Math.min(ex.hi, (num(ls?.rL ?? ls?.r) ?? ex.hi) + bump));
    fill.r = String(Math.min(num(fill.rR) || 0, num(fill.rL) || 0));
  } else {
    if (fill.r === '' && T) fill.r = String(T.r);
    if (fill.r === '' && ls?.r) fill.r = String(ls.r);
    if (fill.r === '') fill.r = String(ex.hi);
  }
  return fill;
}
const lastSetFor = (ex, last, si) => { if (ex.sets[si]?.t === 'w') return null; const wi = ex.sets.slice(0, si).filter((x) => x.t !== 'w').length; return last?.sets[wi] || last?.sets[last.sets.length - 1] || null; };

const ACCENTS = [['lime', 'Lime', '#c8ff2e'], ['cyan', 'Cyan', '#2fe6d6'], ['blue', 'Blue', '#5aa9ff'], ['purple', 'Purple', '#b994ff'], ['pink', 'Pink', '#ff7ad9'], ['red', 'Red', '#ff5f7a'], ['orange', 'Orange', '#ff9a3d']];
const accentHex = () => { try { const k = document.documentElement.dataset.accent; return (ACCENTS.find((a) => a[0] === k) || ACCENTS[0])[2]; } catch { return '#c8ff2e'; } };
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',');

const restFor = (ex, settings) => settings?.restBy?.[slug(ex.name)] ?? ex.rest ?? libFind(ex.name)?.rest ?? (ex.kind === 'c' ? 150 : ex.kind === 'x' ? 45 : 75);

const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
function platesFor(target, bar) {
  let side = (target - bar) / 2;
  if (side < 0) return null;
  const out = [];
  for (const p of PLATES) while (side >= p - 1e-9) { out.push(p); side -= p; }
  return { plates: out, left: r1(side * 2) };
}
function warmupsFor(target, ex) {
  if (!target || target < 8) return [];
  const step = 2.5;
  const scheme = isDB(ex.name) ? [[0.5, 10]] : ex.kind === 'c' ? [[0.4, 10], [0.6, 6], [0.8, 3]] : [[0.5, 10], [0.75, 4]];
  const seen = new Set();
  return scheme.map(([p, r]) => ({ w: roundTo(target * p, step), r })).filter((s) => s.w > 0 && s.w < target && !seen.has(s.w) && seen.add(s.w));
}

function muscleCounts(sessions, settings, from, to) {
  const c = {};
  for (const s of Object.values(sessions)) {
    if (s.date < from || s.date > to) continue;
    for (const ex of s.exercises || []) {
      const n = ex.sets.filter((x) => x.done && x.t !== 'w').length;
      if (!n) continue;
      const m = muscleOf(ex.name, settings);
      c[m] = (c[m] || 0) + n;
    }
  }
  return c;
}

function weightTrend(body) {
  const wts = Object.values(body).filter((e) => num(e.weight) != null).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!wts.length) return null;
  const avg7 = (d) => avg(wts.filter((e) => e.date <= d && e.date > addDays(d, -7)).map((e) => +e.weight));
  const last = wts[wts.length - 1].date;
  const now = avg7(last);
  const prev = avg7(addDays(last, -7));
  return { wts, avg7, now, prev, rate: prev != null ? now - prev : null, span: daysBetween(wts[0].date, last), last };
}

// Rule-based weekly review. Every note comes from your own logged numbers.
function coachNotes(data, index) {
  const { settings, sessions, body, daily } = data;
  const t = today(); const from = addDays(t, -6);
  const notes = [];
  const recent = Object.values(sessions).filter((s) => s.date >= from && s.date <= t && sessionStats(s).sets > 0);
  notes.push({ cls: recent.length >= settings.weeklyGoal ? 'good' : 'info', text: `${recent.length} of ${settings.weeklyGoal} sessions done in the last 7 days.` });

  const counts = muscleCounts(sessions, settings, from, t);
  const tg = { ...DEFAULT_TARGETS, ...settings.muscleTargets };
  const prio = settings.priority || PRIORITY;
  const under = prio.filter((m) => tg[m] && (counts[m] || 0) < tg[m] * 0.75);
  if (recent.length && under.length) notes.push({ cls: 'warn', text: `Priority muscles under target: ${under.map((m) => `${m} ${counts[m] || 0}/${tg[m]} sets`).join(', ')}. Add a set or two of laterals or pulldowns.` });

  const stalled = [];
  for (const arr of Object.values(index)) {
    if (arr[0].unit !== 'reps' || arr[0].bw) continue;
    const rec = arr.filter((r) => r.date >= addDays(t, -35));
    if (rec.length < 3) continue;
    const b = rec.slice(-3).map((r) => bestOf(r.sets));
    if (b[1] <= b[0] + 0.05 && b[2] <= b[0] + 0.05) stalled.push(arr[arr.length - 1].name);
  }
  if (stalled.length) notes.push({ cls: 'warn', text: `No estimated-1RM gain in the last 3 sessions: ${stalled.slice(0, 4).join(', ')}. Holding strength on a cut is fine. If it keeps dropping, try a smaller jump, a swap or a deload.` });

  const ref = settings.deloadFrom ? addDays(settings.deloadFrom, 7) : settings.startDate;
  if (ref && !isDeload(settings, t)) {
    const wks = Math.floor((parseDate(t) - parseDate(ref)) / 6048e5);
    if (wks >= settings.deloadEvery) notes.push({ cls: 'info', text: `${wks} weeks since ${settings.deloadFrom ? 'your last deload' : 'you started'}. A deload week is due (Plan → Deload).` });
  }

  let rated = 0, zero = 0;
  recent.forEach((s) => s.exercises.forEach((ex) => doneSets(ex).forEach((x) => { if (x.rir !== '' && x.rir != null) { rated++; if (String(x.rir) === '0') zero++; } })));
  if (rated >= 6 && zero / rated > 0.3) notes.push({ cls: 'warn', text: `${Math.round((zero / rated) * 100)}% of rated sets were at 0 reps in reserve. Recovery is limited on a cut. Keep most sets at 1–2 RIR.` });

  const tr = weightTrend(body);
  if (tr && tr.rate != null && tr.now) {
    const pct = (tr.rate / tr.now) * 100;
    if (pct < -1) notes.push({ cls: 'warn', text: `Losing ${r1(-tr.rate)} kg a week (${r1(-pct)}%). That's fast enough to cost muscle. Consider adding about 150 kcal.` });
    else if (tr.rate > -0.1 && tr.now > settings.targetWeight + 0.5 && tr.span >= 14) notes.push({ cls: 'warn', text: `Weight is flat over the last week (${tr.rate >= 0 ? '+' : ''}${r1(tr.rate)} kg). If it stays flat another week, trim 100–150 kcal or add 2,000 steps a day.` });
    else if (tr.rate < 0) notes.push({ cls: 'good', text: `Weight trend ${r1(tr.rate)} kg a week (${r1(pct)}%). Right in the 0.5–1% range for a cut.` });
  }

  const days = Object.values(daily).filter((d) => d.date >= from && d.date <= t);
  const prot = avg(days.map((d) => num(d.protein)).filter((v) => v != null));
  if (prot != null && prot < settings.protein * 0.9) notes.push({ cls: 'warn', text: `Protein averaged ${Math.round(prot)} g against your ${settings.protein} g target. Protein protects muscle on a cut.` });
  const kcal = avg(days.map((d) => num(d.kcal)).filter((v) => v != null));
  if (kcal != null && kcal > settings.kcal * 1.1) notes.push({ cls: 'info', text: `Calories averaged ${Math.round(kcal)}, above your ${settings.kcal} target.` });
  const sleep = avg(days.map((d) => num(d.sleep)).filter((v) => v != null));
  if (sleep != null && sleep < settings.sleep) notes.push({ cls: 'warn', text: `Sleep averaged ${r1(sleep)} h. Under ${settings.sleep} h hurts recovery and hunger control.` });

  const flares = settings.trackPain === false ? [] : recent.filter((s) => num(s.painAfter) != null && num(s.painBefore) != null && num(s.painAfter) - num(s.painBefore) >= 2);
  if (flares.length) notes.push({ cls: 'bad', text: `Back pain rose by 2+ after ${flares.map((s) => `${prettyDate(s.date)} (${s.title})`).join(', ')}. Progress → Back shows which exercises were involved.` });

  const arms = Object.values(body).filter((e) => num(e.armL) != null && num(e.armR) != null).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  if (arms && arms.armL - arms.armR >= 1.5) notes.push({ cls: 'info', text: `Right arm is ${r1(arms.armL - arms.armR)} cm behind the left. Start one-arm work with the right side and match the reps on the left.` });
  return notes;
}

/* ───────────────────────── Small UI pieces ───────────────────────── */

function useWidth(ref) {
  const [w, setW] = useState(320);
  useEffect(() => {
    if (!ref.current) return undefined;
    const ro = new ResizeObserver((es) => setW(Math.max(240, es[0].contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

function LineChart({ series, height = 200, unit = '', targets = [] }) {
  const box = useRef(null);
  const W = useWidth(box);
  const gid = 'g' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const pts = series.flatMap((s) => s.points);
  if (pts.length < 1) return <div ref={box} className="chart"><div className="empty">Not enough data yet</div></div>;
  const xs = [...new Set(pts.map((p) => p.x))].sort();
  const tVals = targets.map((t) => t.y);
  let lo = Math.min(...pts.map((p) => p.y), ...tVals), hi = Math.max(...pts.map((p) => p.y), ...tVals);
  if (lo === hi) { lo -= 1; hi += 1; }
  const padY = (hi - lo) * 0.12; lo -= padY; hi += padY;
  const L = 44, R = 12, T = 12, B = 26, iw = W - L - R, ih = height - T - B;
  const t0 = parseDate(xs[0]).getTime(), t1 = parseDate(xs[xs.length - 1]).getTime();
  const X = (x) => (t1 === t0 ? L + iw / 2 : L + ((parseDate(x).getTime() - t0) / (t1 - t0)) * iw);
  const Y = (y) => T + (1 - (y - lo) / (hi - lo)) * ih;
  const ticks = [lo + padY, (lo + hi) / 2, hi - padY];
  return (
    <div ref={box} className="chart">
      <svg width={W} height={height} role="img" aria-label="Progress chart">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="gstop" stopOpacity=".32" />
            <stop offset="1" className="gstop" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={L} x2={W - R} y1={Y(t)} y2={Y(t)} className="grid" />
            <text x={L - 6} y={Y(t) + 4} textAnchor="end" className="axis">{r1(t)}</text>
          </g>
        ))}
        {targets.map((t, i) => (
          <g key={'t' + i}>
            <line x1={L} x2={W - R} y1={Y(t.y)} y2={Y(t.y)} className="target" />
            <text x={W - R} y={Y(t.y) - 5} textAnchor="end" className="axis tgt">{t.label}</text>
          </g>
        ))}
        {series.map((s, si) => {
          const d = s.points.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
          const lp = s.points[s.points.length - 1];
          const area = si === 0 && s.points.length > 1 ? `${d}L${X(lp.x).toFixed(1)},${T + ih}L${X(s.points[0].x).toFixed(1)},${T + ih}Z` : null;
          return (
            <g key={si} className={'s' + si}>
              {area && <path d={area} fill={`url(#${gid})`} stroke="none" />}
              <path d={d} className="ln" />
              {s.dots !== false && s.points.map((p, i) => <circle key={i} cx={X(p.x)} cy={Y(p.y)} r="3.5" className="dot" />)}
              {si === 0 && lp && <circle cx={X(lp.x)} cy={Y(lp.y)} r="7" className="halo" />}
            </g>
          );
        })}
        <text x={L} y={height - 6} className="axis">{prettyDate(xs[0], { day: 'numeric', month: 'short' })}</text>
        {xs.length > 1 && <text x={W - R} y={height - 6} textAnchor="end" className="axis">{prettyDate(xs[xs.length - 1], { day: 'numeric', month: 'short' })}</text>}
      </svg>
      {series.length > 1 && (
        <div className="legend">{series.map((s, i) => <span key={i} className={'lg s' + i}><i />{s.label}{unit && ` (${unit})`}</span>)}</div>
      )}
    </div>
  );
}

function Meter({ label, value, target, suffix = '', right, plain }) {
  const pct = target ? Math.min(100, (value / target) * 100) : 0;
  const cls = plain ? (target && value > target * 1.1 ? ' plain over' : ' plain') : !target ? '' : value >= target ? ' full' : value >= target * 0.75 ? ' near' : ' low';
  return (
    <div className={'meter' + cls}>
      <div className="mrow"><span>{label}</span><b>{right ?? `${value}${target ? ` / ${target}` : ''}${suffix}`}</b></div>
      <div className="mbar"><i style={{ width: pct + '%' }} /></div>
    </div>
  );
}

function Confirm({ ask, onClose }) {
  if (!ask) return null;
  return (
    <div className="modal" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <p>{ask.msg}</p>
        <div className="row end">
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className={ask.safe ? 'btn' : 'btn danger'} onClick={() => { ask.ok(); onClose(); }}>{ask.okLabel || 'Delete'}</button>
        </div>
      </div>
    </div>
  );
}

function Sheet({ title, onClose, children }) {
  const me = useRef(null);
  useEffect(() => {
    // Only the sheet on top closes on Escape.
    const k = (e) => { if (e.key !== 'Escape' || e.replogClosed) return; const all = document.querySelectorAll('.modal'); if (all[all.length - 1] === me.current) { e.replogClosed = true; onClose(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal bottom" ref={me} onClick={onClose}>
      <div className="sheet tall" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
        <div className="row between"><h2 className="sh">{title}</h2><button className="icon" onClick={onClose} aria-label="Close">×</button></div>
        {children}
      </div>
    </div>
  );
}

function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(onClose, toast.undo ? 6000 : 4000);
    return () => clearTimeout(id);
  }, [toast, onClose]);
  if (!toast) return null;
  return (
    <div className={'toast ' + (toast.kind || '')} role="status">
      <span>{toast.msg}</span>
      {toast.undo && <button className="pill solid" onClick={() => { toast.undo(); onClose(); }}>Undo</button>}
    </div>
  );
}

/* ───────────────────────── Icons ───────────────────────── */

const ICONS = {
  today: 'M6.5 6.5v11M17.5 6.5v11M3 9.5v5M21 9.5v5M6.5 12h11',
  daily: 'M12 3v2M12 19v2M5 12H3M21 12h-2M6.3 6.3 4.9 4.9M19.1 19.1l-1.4-1.4M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  history: 'M12 7v5l3 2M3.5 12a8.5 8.5 0 1 0 2.5-6M3 4v4h4',
  progress: 'M4 19h16M6 16l4-5 3 3 5-7',
  body: 'M5 20l1.5-11h11L19 20zM9 9a3 3 0 0 1 6 0M12 12.5l1.5 2',
  lib: 'M12 3.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM6 9.5l6 1.5 6-1.5M12 11v4.5l-3.5 5M12 15.5l3.5 5',
  plan: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
};
const Icon = ({ name, size = 22 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>
);

/* ───────────────────────── Sound, vibration, notifications ───────────────────────── */

let audioCtx = null;
function unlockAudio() {
  try {
    if (!audioCtx) { const A = window.AudioContext || window.webkitAudioContext; if (A) audioCtx = new A(); }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  } catch { /* no audio */ }
}
function beep() {
  try {
    if (!audioCtx) return;
    const t0 = audioCtx.currentTime;
    [0, 0.25, 0.5].forEach((d, i) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.value = i === 2 ? 1320 : 880;
      g.gain.setValueAtTime(0.0001, t0 + d); g.gain.exponentialRampToValueAtTime(0.35, t0 + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.18);
      o.connect(g).connect(audioCtx.destination); o.start(t0 + d); o.stop(t0 + d + 0.2);
    });
  } catch { /* no audio */ }
}
async function notify(title, body) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker?.getRegistration?.();
    if (reg) reg.showNotification(title, { body, tag: 'rest', renotify: true, icon: '/icon-192.png', vibrate: [200, 100, 200] });
    else new Notification(title, { body, tag: 'rest' });
  } catch { /* not allowed */ }
}

/* ───────────────────────── Rest timer ───────────────────────── */

function RestTimer({ timer, setTimer, device }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!timer) return undefined;
    const id = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [timer]);
  const left = timer ? Math.ceil((timer.end - Date.now()) / 1000) : 0;
  useEffect(() => {
    if (timer && left <= 0 && !timer.buzzed) {
      if (device.vibrate !== false) { try { navigator.vibrate && navigator.vibrate([250, 120, 250, 120, 400]); } catch { /* no vibration */ } }
      if (device.sound !== false) beep();
      if (document.visibilityState !== 'visible') notify('Rest over', timer.label ? `Next set: ${timer.label}` : 'Time for your next set');
      setTimer({ ...timer, buzzed: true });
    }
  }, [left, timer, setTimer, device]);
  if (!timer) return null;
  const over = left <= 0;
  const t = Math.abs(left);
  const frac = over ? 1 : Math.min(1, Math.max(0, 1 - left / timer.total));
  const C = 2 * Math.PI * 20;
  return (
    <div className={'rest' + (over ? ' over' : '')} role="timer" aria-live="off">
      <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="20" className="rtrack" />
        <circle cx="24" cy="24" r="20" className="rfill" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} transform="rotate(-90 24 24)" />
      </svg>
      <div className="rtxt">
        <span>{over ? tx('Go. Next set') : `${tx('Rest')}${timer.label ? ` · ${timer.label}` : ''}`}</span>
        <b>{over ? '+' : ''}{Math.floor(t / 60)}:{pad(t % 60)}</b>
      </div>
      <button className="pill" onClick={() => setTimer({ ...timer, end: timer.end - 15000, total: Math.max(15, timer.total - 15) })} aria-label="15 seconds less">−15</button>
      <button className="pill" onClick={() => setTimer({ ...timer, end: Math.max(Date.now(), timer.end) + 30000, total: timer.total + 30, buzzed: false })}>+30s</button>
      <button className="pill solid" onClick={() => setTimer(null)}>{tx('Skip')}</button>
    </div>
  );
}

// Timer for timed sets: stretches count down (both sides when it says per side),
// cardio rounds count down from the top of the range, holds like planks count up.
function HoldTimer({ ex, setNo, device, onDone, onClose }) {
  const mob = autoMuscle(ex.name) === 'Mobility';
  const cardio = autoMuscle(ex.name) === 'Cardio';
  const sides = /side/i.test(ex.note || '') && !/total/i.test(ex.note || '');
  const mode = mob ? 'down' : cardio ? 'down' : 'up';
  const dur = mob ? ex.lo : cardio ? ex.hi : Infinity;
  const phases = useMemo(() => {
    const p = [{ label: 'Get ready', d: 3, ready: true }];
    if (sides && mode === 'down') p.push({ label: 'Right side', d: dur, work: true }, { label: 'Switch sides', d: 5, ready: true }, { label: 'Left side', d: dur, work: true });
    else p.push({ label: mode === 'up' ? 'Hold' : cardio ? 'Go' : 'Hold the stretch', d: dur, work: true });
    return p;
  }, [sides, mode, dur, cardio]);
  const [clk, setClk] = useState(() => ({ start: Date.now(), paused: 0, at: null }));
  const [, tick] = useState(0);
  const fired = useRef(new Set());
  const saved = useRef(false);
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 100); return () => clearInterval(id); }, []);
  useEffect(() => {
    let lock = null;
    if (device?.wake !== false) navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => { window.removeEventListener('keydown', k); try { lock?.release(); } catch { /* none */ } };
  }, [device, onClose]);
  const now = clk.at ?? Date.now();
  const el = Math.max(0, (now - clk.start - clk.paused) / 1000);
  let acc = 0, pi = 0;
  while (pi < phases.length - 1 && el >= acc + phases[pi].d) { acc += phases[pi].d; pi++; }
  const ph = phases[pi];
  const inPh = el - acc;
  const workDone = phases.slice(0, pi).filter((x) => x.work).reduce((a, x) => a + x.d, 0);
  const worked = Math.floor(workDone + (ph.work ? Math.min(inPh, ph.d) : 0));
  const finished = mode === 'down' && el >= phases.reduce((a, x) => a + x.d, 0);
  const ding = (strong) => {
    if (device?.vibrate !== false) { try { navigator.vibrate && navigator.vibrate(strong ? [250, 120, 250, 120, 400] : [120]); } catch { /* none */ } }
    if (device?.sound !== false) beep();
  };
  // Sounds when a phase ends, and at the low and high targets of a hold.
  useEffect(() => {
    const f = fired.current;
    if (pi > 0 && !f.has('p' + pi)) { f.add('p' + pi); ding(false); }
    if (mode === 'up' && ph.work) {
      if (inPh >= ex.lo && !f.has('lo')) { f.add('lo'); ding(false); }
      if (inPh >= ex.hi && !f.has('hi')) { f.add('hi'); ding(true); }
    }
    if (finished && !saved.current) { saved.current = true; ding(true); setTimeout(() => onDone(dur), 700); }
  });
  const paused = clk.at != null;
  const pause = () => setClk((c) => (c.at == null ? { ...c, at: Date.now() } : { ...c, paused: c.paused + (Date.now() - c.at), at: null }));
  const stop = () => { if (saved.current) return; saved.current = true; if (worked > 0) onDone(sides && mode === 'down' ? Math.min(dur, worked) : worked); else onClose(); };
  const shown = ph.ready || mode === 'down' ? Math.max(0, Math.ceil(ph.d - inPh)) : Math.floor(inPh);
  const goal = ph.ready ? ph.d : mode === 'up' ? ex.hi : ph.d;
  const frac = Math.min(1, (ph.ready || mode === 'down' ? inPh : inPh) / goal);
  const C = 2 * Math.PI * 88;
  const status = finished ? 'Done' : paused ? 'Paused' : ph.label;
  return (
    <div className="modal bottom" onClick={onClose}>
      <div className="sheet htimer" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={`${ex.name} timer`}>
        <div className="row between"><h2 className="sh">{ex.name} · set {setNo}</h2><button className="icon" onClick={onClose} aria-label="Close">×</button></div>
        <div className={'tring' + (ph.ready ? ' ready' : '') + (mode === 'up' && inPh >= ex.lo && ph.work ? ' hit' : '')}>
          <svg viewBox="0 0 200 200" aria-hidden="true">
            <circle cx="100" cy="100" r="88" className="rtrack" />
            <circle cx="100" cy="100" r="88" className="rfill" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} transform="rotate(-90 100 100)" />
          </svg>
          <div className="tnum" role="timer" aria-live="off">
            <span>{status}</span>
            <b>{finished ? '✓' : shown < 60 ? shown : `${Math.floor(shown / 60)}:${pad(shown % 60)}`}</b>
            <small>{mode === 'up' ? `Target ${ex.lo}–${ex.hi} s` : sides ? `${dur} s each side` : `${dur} s`}</small>
          </div>
        </div>
        <p className="fine tc">{mode === 'up' ? 'Beeps when you reach the low end of the range, and again at the top. Stop when your form breaks.' : cardio ? 'Stop early if you need to, the time you did is saved.' : 'Ease into the stretch, breathe slowly, never force it.'}</p>
        <div className="row tbtns">
          <button className="btn ghost" onClick={pause} disabled={finished}>{paused ? 'Resume' : 'Pause'}</button>
          <button className="btn" onClick={stop} disabled={finished}>{worked > 0 ? `Stop & save ${worked} s` : 'Cancel'}</button>
        </div>
      </div>
    </div>
  );
}

function Elapsed({ from, to, live }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!live || !from) return undefined;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [live, from]);
  if (!from) return <>0:00</>;
  const s = Math.max(0, Math.floor(((live ? Date.now() : to || from) - from) / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return <>{h ? `${h}:${pad(m)}` : m}:{pad(s % 60)}</>;
}

function useWakeLock(on) {
  useEffect(() => {
    if (!on || !navigator.wakeLock) return undefined;
    let lock = null; let alive = true;
    const get = async () => { try { if (alive && document.visibilityState === 'visible') lock = await navigator.wakeLock.request('screen'); } catch { /* denied */ } };
    get();
    const onVis = () => { if (document.visibilityState === 'visible') get(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { alive = false; document.removeEventListener('visibilitychange', onVis); try { lock && lock.release(); } catch { /* released */ } };
  }, [on]);
}

/* ───────────────────────── Files: save, CSV, share card ───────────────────────── */

async function saveFile(filename, data, mime = 'application/json') {
  const c = typeof window !== 'undefined' ? window.claude : null;
  if (c && typeof c.use === 'function') {
    try { const dl = await c.use('downloads'); if (dl) { await dl.save({ filename, data }); return true; } } catch { /* declined */ }
    return false;
  }
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: mime }));
    a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return true;
  } catch { return false; }
}

const csvCell = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const toCSV = (rows) => rows.map((r) => r.map(csvCell).join(',')).join('\n');
const TYPE_NAME = { '': 'working', w: 'warm-up', d: 'drop', f: 'failure', p: 'partial' };

function csvSets(sessions) {
  const rows = [['date', 'day', 'session', 'exercise', 'set', 'type', 'kg', 'reps', 'rir', 'done']];
  for (const s of Object.values(sessions).sort((a, b) => (a.date < b.date ? -1 : 1)))
    for (const ex of s.exercises) ex.sets.forEach((x, i) => rows.push([s.date, s.day, s.title, ex.name, i + 1, TYPE_NAME[x.t || ''], x.w, x.r, x.rir, x.done ? 1 : 0]));
  return toCSV(rows);
}
function csvBody(body) {
  const rows = [['date', 'weight_kg', 'waist_cm', 'neck_cm', 'shoulders_cm', 'chest_cm', 'left_arm_cm', 'right_arm_cm']];
  for (const e of Object.values(body).sort((a, b) => (a.date < b.date ? -1 : 1))) rows.push([e.date, e.weight, e.waist, e.neck, e.shoulders, e.chest, e.armL, e.armR]);
  return toCSV(rows);
}
function csvDaily(daily) {
  const rows = [['date', 'sleep_h', 'energy_1_5', 'steps', 'kcal', 'protein_g', 'water_glasses', 'cardio_min', 'cardio_km']];
  for (const d of Object.values(daily).sort((a, b) => (a.date < b.date ? -1 : 1))) {
    const c = d.cardio || [];
    rows.push([d.date, d.sleep, d.energy, d.steps, d.kcal, d.protein, d.water, c.reduce((a, x) => a + (num(x.min) || 0), 0), r1(c.reduce((a, x) => a + (num(x.km) || 0), 0))]);
  }
  return toCSV(rows);
}

async function drawShareCard(session, st, prs) {
  const W = 1080, H = 1350;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const AC = accentHex(), AR = hexRgb(AC);
  try { await document.fonts?.ready; } catch { /* fonts optional */ }
  const HD = "700 {s}px 'Barlow Condensed', 'Arial Narrow', sans-serif";
  const BD = "{w} {s}px 'Barlow', system-ui, sans-serif";
  const f = (tpl, s, w = 600) => tpl.replace('{s}', s).replace('{w}', w);
  g.fillStyle = '#0a0a0b'; g.fillRect(0, 0, W, H);
  const grad = g.createRadialGradient(W - 120, 120, 10, W - 120, 120, 520);
  grad.addColorStop(0, `rgba(${AR},.22)`); grad.addColorStop(1, `rgba(${AR},0)`);
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  g.fillStyle = '#f4f4f5'; g.font = f(HD, 56); g.fillText('REP', 72, 120);
  g.fillStyle = AC; g.fillText('LOG', 72 + g.measureText('REP').width, 120);
  g.fillStyle = '#8e8e98'; g.font = f(BD, 34, 500);
  g.fillText(prettyDate(session.date, { weekday: 'long', day: 'numeric', month: 'long' }), 72, 200);
  g.fillStyle = '#f4f4f5'; g.font = f(HD, 128);
  g.fillText(session.title.toUpperCase().slice(0, 18), 66, 330);
  const mins = session.startedAt && session.finishedAt ? Math.round((session.finishedAt - session.startedAt) / 60000) : null;
  const stats = [[mins != null ? `${mins}` : '–', 'MINUTES'], [`${st.sets}`, 'SETS'], [fmtK(st.vol), 'KG VOLUME']];
  stats.forEach(([v, l], i) => {
    const x = 72 + i * 320;
    g.fillStyle = AC; g.font = f(HD, 108); g.fillText(v, x, 490);
    g.fillStyle = '#8e8e98'; g.font = f(BD, 28, 600); g.fillText(l, x, 535);
  });
  let y = 640;
  g.strokeStyle = '#2a2a2f'; g.lineWidth = 2; g.beginPath(); g.moveTo(72, y - 50); g.lineTo(W - 72, y - 50); g.stroke();
  const exs = session.exercises.filter((e) => doneSets(e).length).slice(0, 7);
  for (const ex of exs) {
    const ds = doneSets(ex);
    const top = ds.reduce((m, x) => ((num(x.w) || 0) > (num(m.w) || 0) ? x : m), ds[0]);
    g.fillStyle = '#f4f4f5'; g.font = f(BD, 36, 600);
    let name = ex.name; while (g.measureText(name).width > 640 && name.length > 4) name = name.slice(0, -2);
    if (name !== ex.name) name += '…';
    g.fillText(name, 72, y);
    g.fillStyle = AC; g.font = f(HD, 44); g.textAlign = 'right';
    g.fillText(`${ds.length} × ${num(top.w) ? `${top.w} kg × ` : ''}${top.r}`, W - 72, y); g.textAlign = 'left';
    y += 72;
  }
  if (prs.length) {
    y += 10;
    g.fillStyle = `rgba(${AR},.14)`; g.fillRect(72, y - 46, W - 144, 64 + (Math.min(prs.length, 3) - 1) * 52);
    g.fillStyle = AC; g.font = f(HD, 40);
    prs.slice(0, 3).forEach((p, i) => g.fillText(`NEW BEST · ${p.name.toUpperCase().slice(0, 28)} +${p.gain} KG`, 96, y + i * 52));
  }
  return new Promise((res) => cv.toBlob(res, 'image/png'));
}

/* ───────────────────────── Workout ───────────────────────── */

const RIR_CYCLE = ['', '4', '3', '2', '1', '0'];
const TYPE_CYCLE = ['', 'w', 'd', 'f', 'p'];
const TYPE_TAG = { w: 'W', d: 'D', f: 'F', p: 'P' };
const prevText = (s, ex) => {
  if (!s) return '—';
  const w = num(s.w);
  const u = ex.unit === 'sec' ? 's' : ex.unit === 'min' ? ' min' : '';
  const reps = s.rR != null && s.rL != null && s.rR !== '' ? `${s.rR}/${s.rL}` : s.r;
  return `${w ? `${s.w} × ` : ''}${reps}${u}`;
};

// How this set compares with the same set last time.
function deltaVs(st, last) {
  if (!last || !st.done || st.t === 'w') return null;
  const dw = r1((num(st.w) || 0) - (num(last.w) || 0));
  const dr = repsOf(st) - repsOf(last);
  if (dw > 0) return { cls: 'up', t: `+${dw} kg` };
  if (dw < 0) return { cls: 'down', t: `${dw} kg` };
  if (dr > 0) return { cls: 'up', t: `+${dr} rep${dr > 1 ? 's' : ''}` };
  if (dr < 0) return { cls: 'down', t: `${dr} rep${dr < -1 ? 's' : ''}` };
  return { cls: 'same', t: 'same' };
}

// ── Languages: the main screens in Malayalam and Hindi. Exercise names and detailed coaching stay in English. ──
const TR = { ml: {"Sleep": "ഉറക്കം", "Energy": "ഊർജം", "Change": "മാറ്റുക", "How are you today?": "ഇന്ന് എങ്ങനെയുണ്ട്?", "Sleep last night": "ഇന്നലത്തെ ഉറക്കം", "Energy right now": "ഇപ്പോഴത്തെ ഊർജം", "Make today lighter": "ഇന്ന് ഭാരം കുറയ്ക്കുക", "Readiness": "തയ്യാറെടുപ്പ്", "Rep sensor": "റെപ് സെൻസർ", "Connect sensor": "സെൻസർ കണക്റ്റ് ചെയ്യുക", "Try the demo sensor": "ഡെമോ സെൻസർ", "Disconnect": "വിച്ഛേദിക്കുക", "Log": "ലോഗ്", "reps": "റെപ്പുകൾ", "Reset": "റീസെറ്റ്", "Sensor sets": "സെൻസർ സെറ്റുകൾ", "Me": "ഞാൻ", "Add my own body": "എന്റെ ശരീരം ചേർക്കുക", "Replace my body file": "ശരീര ഫയൽ മാറ്റുക", "Remove": "നീക്കം ചെയ്യുക", "Facial hair": "താടി/മീശ", "Rest-day mobility": "വിശ്രമദിന മൊബിലിറ്റി", "Follow along": "കൂടെ ചെയ്യുക", "Common mistake": "സാധാരണ തെറ്റ്", "Start position": "തുടക്ക സ്ഥാനം", "Slow-mo tour": "സ്ലോ-മോ ചുറ്റൽ", "Body type": "ശരീരഘടന", "Hair": "മുടി", "Top": "മേൽവസ്ത്രം", "Bottoms": "താഴ്വസ്ത്രം", "3D demo person": "3D ഡെമോയിലെ ആൾ", "Man": "പുരുഷൻ", "Woman": "സ്ത്രീ", "Workout": "വർക്കൗട്ട്", "Progress": "പുരോഗതി", "Body": "ശരീരം", "Library": "ലൈബ്രറി", "Plan": "പ്ലാൻ", "Measurements": "അളവുകൾ", "Daily log": "ദിനക്കുറിപ്പ്", "Daily": "ദിനക്കുറിപ്പ്", "Overview": "അവലോകനം", "History": "ചരിത്രം", "Lifts": "ലിഫ്റ്റുകൾ", "Muscles": "പേശികൾ", "More": "കൂടുതൽ", "Targets": "ലക്ഷ്യങ്ങൾ", "Personal bests": "മികച്ച റെക്കോർഡുകൾ", "This month": "ഈ മാസം", "Year in review": "വർഷത്തെ അവലോകനം", "Challenges": "ചലഞ്ചുകൾ", "Badges": "ബാഡ്ജുകൾ", "Buddies": "കൂട്ടുകാർ", "Back pain": "നടുവേദന", "Week-by-week aims for your main lifts": "പ്രധാന ലിഫ്റ്റുകൾക്ക് ആഴ്ചതോറുമുള്ള ലക്ഷ്യങ്ങൾ", "Every best set, newest first": "എല്ലാ മികച്ച സെറ്റുകളും, പുതിയത് ആദ്യം", "Sessions, volume and bests this month": "ഈ മാസത്തെ സെഷനുകൾ, വോളിയം, റെക്കോർഡുകൾ", "Your training year, ready to share": "നിങ്ങളുടെ ട്രെയിനിങ് വർഷം, ഷെയർ ചെയ്യാൻ തയ്യാർ", "100 push-ups a day and other goals": "ദിവസം 100 പുഷ്-അപ്പും മറ്റ് ലക്ഷ്യങ്ങളും", "Milestones you have unlocked": "നിങ്ങൾ നേടിയ നാഴികക്കല്ലുകൾ", "Weekly challenge with friends": "കൂട്ടുകാരുമായി ആഴ്ചതോറുമുള്ള ചലഞ്ച്", "How your back feels around training": "ട്രെയിനിങ് സമയത്ത് നടുവിന് എങ്ങനെയുണ്ട്", "Workouts": "വർക്കൗട്ടുകൾ", "Training": "ട്രെയിനിങ്", "Settings": "സെറ്റിങ്സ്", "Account": "അക്കൗണ്ട്", "Today": "ഇന്ന്", "Mon": "തിങ്കൾ", "Tue": "ചൊവ്വ", "Wed": "ബുധൻ", "Thu": "വ്യാഴം", "Fri": "വെള്ളി", "Sat": "ശനി", "Sun": "ഞായർ", "Duration": "സമയം", "Sets": "സെറ്റുകൾ", "Volume kg": "വോളിയം kg", "Gym mode": "ജിം മോഡ്", "Change workout": "വർക്കൗട്ട് മാറ്റുക", "Before you start": "തുടങ്ങും മുമ്പ്", "Tick a set to start": "തുടങ്ങാൻ ഒരു സെറ്റ് ടിക്ക് ചെയ്യുക", "Finish workout": "വർക്കൗട്ട് പൂർത്തിയാക്കുക", "Workout complete": "വർക്കൗട്ട് പൂർത്തിയായി", "Form cue": "ഫോം ടിപ്പ്", "Watch": "കാണുക", "Check form": "ഫോം പരിശോധിക്കുക", "Swap": "മാറ്റുക", "Set": "സെറ്റ്", "Last time": "മുമ്പ്", "Reps": "റെപ്സ്", "+ Set": "+ സെറ്റ്", "− Set": "− സെറ്റ്", "Fill targets": "ലക്ഷ്യങ്ങൾ നിറയ്ക്കുക", "Repeat last time": "കഴിഞ്ഞ തവണത്തേത് ആവർത്തിക്കുക", "Up next": "അടുത്തത്", "Rest": "വിശ്രമം", "Go. Next set": "തുടങ്ങൂ, അടുത്ത സെറ്റ്", "Skip": "ഒഴിവാക്കുക", "Done": "കഴിഞ്ഞു", "Next": "അടുത്തത്", "Change today's workout": "ഇന്നത്തെ വർക്കൗട്ട് മാറ്റുക", "New exercises, same muscles": "പുതിയ വ്യായാമങ്ങൾ, അതേ പേശികൾ", "↻ Give me different exercises": "↻ വേറെ വ്യായാമങ്ങൾ തരൂ", "Do a different workout": "വേറൊരു വർക്കൗട്ട് ചെയ്യുക", "Back to my plan": "എന്റെ പ്ലാനിലേക്ക് തിരികെ", "Pick a day": "ഒരു ദിവസം തിരഞ്ഞെടുക്കുക", "Trained": "ട്രെയിൻ ചെയ്തു", "Planned": "പ്ലാൻ ചെയ്തത്", "Generate a plan": "പ്ലാൻ ഉണ്ടാക്കുക", "✦ Generate a new plan": "✦ പുതിയ പ്ലാൻ ഉണ്ടാക്കുക", "Use this plan": "ഈ പ്ലാൻ ഉപയോഗിക്കുക", "↻ Shuffle picks": "↻ വേറെ തിരഞ്ഞെടുക്കുക", "Your challenges": "നിങ്ങളുടെ ചലഞ്ചുകൾ", "Start a challenge": "ഒരു ചലഞ്ച് തുടങ്ങുക", "Make your own": "സ്വന്തമായി ഉണ്ടാക്കുക", "Finished": "പൂർത്തിയായവ", "Language": "ഭാഷ", "Edit": "മാറ്റം വരുത്തുക", "this week": "ഈ ആഴ്ച", "Back to gym version": "ജിം വേർഷനിലേക്ക് തിരികെ", "Training at home? Use bodyweight versions": "വീട്ടിലാണോ? ബോഡിവെയ്റ്റ് വേർഷൻ ഉപയോഗിക്കൂ"},
  hi: {"Sleep": "नींद", "Energy": "ऊर्जा", "Change": "बदलें", "How are you today?": "आज कैसा लग रहा है?", "Sleep last night": "कल रात की नींद", "Energy right now": "अभी की ऊर्जा", "Make today lighter": "आज हल्का करें", "Readiness": "तैयारी", "Rep sensor": "रेप सेंसर", "Connect sensor": "सेंसर जोड़ें", "Try the demo sensor": "डेमो सेंसर", "Disconnect": "डिस्कनेक्ट", "Log": "लॉग", "reps": "रेप्स", "Reset": "रीसेट", "Sensor sets": "सेंसर सेट", "Me": "मैं", "Add my own body": "अपना शरीर जोड़ें", "Replace my body file": "शरीर फ़ाइल बदलें", "Remove": "हटाएँ", "Facial hair": "दाढ़ी/मूँछ", "Rest-day mobility": "आराम-दिन मोबिलिटी", "Follow along": "साथ करें", "Common mistake": "आम गलती", "Start position": "शुरुआती स्थिति", "Slow-mo tour": "स्लो-मो घुमाव", "Body type": "शरीर का प्रकार", "Hair": "बाल", "Top": "ऊपर का कपड़ा", "Bottoms": "नीचे का कपड़ा", "3D demo person": "3D डेमो में व्यक्ति", "Man": "पुरुष", "Woman": "महिला", "Workout": "वर्कआउट", "Progress": "प्रगति", "Body": "शरीर", "Library": "लाइब्रेरी", "Plan": "प्लान", "Measurements": "माप", "Daily log": "दैनिक लॉग", "Daily": "दैनिक", "Overview": "सारांश", "History": "इतिहास", "Lifts": "लिफ्ट", "Muscles": "मांसपेशियाँ", "More": "और", "Targets": "लक्ष्य", "Personal bests": "सर्वश्रेष्ठ रिकॉर्ड", "This month": "इस महीने", "Year in review": "साल की समीक्षा", "Challenges": "चैलेंज", "Badges": "बैज", "Buddies": "साथी", "Back pain": "कमर दर्द", "Week-by-week aims for your main lifts": "मुख्य लिफ्ट के लिए हर हफ्ते के लक्ष्य", "Every best set, newest first": "हर सबसे अच्छा सेट, नया पहले", "Sessions, volume and bests this month": "इस महीने के सेशन, वॉल्यूम और रिकॉर्ड", "Your training year, ready to share": "आपका ट्रेनिंग साल, शेयर करने के लिए तैयार", "100 push-ups a day and other goals": "रोज़ 100 पुश-अप और दूसरे लक्ष्य", "Milestones you have unlocked": "आपकी हासिल की गई उपलब्धियाँ", "Weekly challenge with friends": "दोस्तों के साथ साप्ताहिक चैलेंज", "How your back feels around training": "ट्रेनिंग के आसपास आपकी कमर कैसी है", "Workouts": "वर्कआउट", "Training": "ट्रेनिंग", "Settings": "सेटिंग्स", "Account": "खाता", "Today": "आज", "Mon": "सोम", "Tue": "मंगल", "Wed": "बुध", "Thu": "गुरु", "Fri": "शुक्र", "Sat": "शनि", "Sun": "रवि", "Duration": "समय", "Sets": "सेट", "Volume kg": "वॉल्यूम kg", "Gym mode": "जिम मोड", "Change workout": "वर्कआउट बदलें", "Before you start": "शुरू करने से पहले", "Tick a set to start": "शुरू करने के लिए एक सेट टिक करें", "Finish workout": "वर्कआउट पूरा करें", "Workout complete": "वर्कआउट पूरा हुआ", "Form cue": "फॉर्म टिप", "Watch": "देखें", "Check form": "फॉर्म जाँचें", "Swap": "बदलें", "Set": "सेट", "Last time": "पिछली बार", "Reps": "रेप्स", "+ Set": "+ सेट", "− Set": "− सेट", "Fill targets": "लक्ष्य भरें", "Repeat last time": "पिछली बार दोहराएँ", "Up next": "अगला", "Rest": "आराम", "Go. Next set": "चलिए, अगला सेट", "Skip": "छोड़ें", "Done": "हो गया", "Next": "अगला", "Change today's workout": "आज का वर्कआउट बदलें", "New exercises, same muscles": "नई एक्सरसाइज़, वही मांसपेशियाँ", "↻ Give me different exercises": "↻ दूसरी एक्सरसाइज़ दें", "Do a different workout": "कोई दूसरा वर्कआउट करें", "Back to my plan": "मेरे प्लान पर वापस", "Pick a day": "दिन चुनें", "Trained": "ट्रेनिंग की", "Planned": "प्लान किया", "Generate a plan": "प्लान बनाएँ", "✦ Generate a new plan": "✦ नया प्लान बनाएँ", "Use this plan": "यह प्लान इस्तेमाल करें", "↻ Shuffle picks": "↻ दूसरे विकल्प", "Your challenges": "आपके चैलेंज", "Start a challenge": "चैलेंज शुरू करें", "Make your own": "अपना बनाएँ", "Finished": "पूरे हुए", "Language": "भाषा", "Edit": "बदलें", "this week": "इस हफ्ते", "Back to gym version": "जिम वाले वर्शन पर वापस", "Training at home? Use bodyweight versions": "घर पर हैं? बॉडीवेट वर्शन इस्तेमाल करें"} };
let LANG = 'en';
const SKIN_HEX = ['#e3b99a', '#c99573', '#b07d5b', '#8d5d3f', '#5e3b27']; // same as form3d/body.js SKINS
const LOOK_OPTS = {
  build: [['me', 'Like me'], ['slim', 'Slim'], ['average', 'Average'], ['athletic', 'Athletic'], ['muscular', 'Muscular'], ['heavy', 'Heavy']],
  hair: [['short', 'Short'], ['curly', 'Curly'], ['buzz', 'Buzz cut'], ['bald', 'Shaved'], ['bun', 'Bun'], ['pony', 'Ponytail'], ['long', 'Long, tied back']],
  top: [['tee', 'T-shirt'], ['tank', 'Tank top'], ['long', 'Long sleeves'], ['none', 'No shirt']],
  bottom: [['shorts', 'Shorts'], ['joggers', 'Joggers'], ['leggings', 'Leggings']],
  beard: [['none', 'Clean-shaven'], ['stubble', 'Stubble'], ['beard', 'Beard']],
};
// "Like me": pick the nearest body type from height and latest weight (BMI), and the sex from the calorie calculator.
function buildFromBody(data) {
  const cm = num(data?.settings?.height), kg = weightOn(data?.body, today());
  if (!cm || !kg) return 'athletic';
  const bmi = kg / ((cm / 100) ** 2);
  return bmi < 19.5 ? 'slim' : bmi < 23 ? 'average' : bmi < 26.5 ? 'athletic' : bmi < 29 ? 'muscular' : 'heavy';
}
function lookOf(device, data) {
  const sex = device.demoSex === 'f' ? 'f' : device.demoSex === 'me' ? 'me' : 'm';
  const b = device.demoBuild || 'athletic';
  if (sex === 'me') return { sex, skin: Number.isInteger(device.demoSkinMe) ? device.demoSkinMe : null, build: 'athletic', hair: device.demoHairMe || null, beard: device.demoBeardMe || null, top: device.demoTop || 'tee', bottom: device.demoBottom || 'shorts' };
  return { sex, skin: Number.isInteger(device.demoSkin) ? device.demoSkin : 2, build: b === 'me' ? buildFromBody(data) : b, hair: device.demoHair || (sex === 'f' ? 'bun' : 'short'), beard: sex === 'm' ? device.demoBeard || 'none' : 'none', top: device.demoTop || 'tee', bottom: device.demoBottom || 'shorts' };
}
const tx = (x) => (LANG === 'en' ? x : TR[LANG]?.[x] ?? x);
const LANGS = [['en', 'English'], ['ml', 'മലയാളം'], ['hi', 'हिन्दी']];

// ── Voice logging: "62.5 for 8", "60 kilos 10 reps", "8 reps RIR 2", "... done". ──
const NUMW = { zero: 0, oh: 0, one: 1, two: 2, to: 2, too: 2, three: 3, four: 4, for_: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
function wordsToNums(t) {
  const toks = t.split(/\s+/).filter(Boolean); const out = []; let cur = null, dec = null;
  const flush = () => { if (cur != null) out.push(dec != null && dec !== '' ? `${cur}.${dec}` : String(cur)); cur = null; dec = null; };
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i].replace(/[^a-z0-9.]/g, '');
    if (w === 'a' && toks[i + 1] === 'hundred') continue;
    if (w === 'hundred') { cur = (cur || 1) * 100; continue; }
    if (w === 'and' && cur != null && cur >= 100 && dec == null) continue;
    if (w === 'point' && cur != null && dec == null) { dec = ''; continue; }
    const v = /^\d+$/.test(w) ? Number(w) : w === 'fourty' ? 40 : w in NUMW && !['to', 'too', 'oh', 'for_'].includes(w) ? NUMW[w] : null;
    if (/^\d+\.\d+$/.test(w)) { flush(); out.push(w); continue; }
    if (v != null) {
      if (dec != null) { dec += String(v); continue; }
      if (cur != null && cur >= 20 && cur % 10 === 0 && cur < 100 && v < 10) { cur += v; continue; }
      if (cur != null && cur >= 100 && cur % 100 === 0 && v < 100) { cur += v; continue; }
      if (cur != null && cur >= 100 && cur % 10 === 0 && cur % 100 !== 0 && v < 10) { cur += v; continue; }
      flush(); cur = v; continue;
    }
    flush(); out.push(toks[i]);
  }
  flush();
  return out.join(' ');
}
let LOOK = { sex: 'm', skin: 2 }; // the person in 3D demos, chosen in Settings
function parseSpoken(raw, ex) {
  let t = ' ' + wordsToNums(String(raw || '').toLowerCase().replace(/(\d),(\d)/g, '$1.$2')).replace(/(\d)\s*(?:kgs?|kilos?|kilograms?|kg's)\b/g, '$1 kg') + ' ';
  const out = {};
  let m = t.match(/(?:rir|r i r|our ir)\s*(\d)|(\d)\s*(?:rir|in reserve|in the tank|left in the tank)/);
  if (m) { out.rir = m[1] || m[2]; t = t.replace(m[0], ' '); }
  m = t.match(/(\d+(?:\.\d+)?)\s*(?:kg\s*)?(?:for|by|times|x|into|×|with)\s*(\d+)/);
  if (m) { out.w = m[1]; out.r = m[2]; }
  if (!out.w) { m = t.match(/(\d+(?:\.\d+)?)\s*kg/); if (m) out.w = m[1]; }
  if (!out.r) { m = t.match(/(\d+)\s*(?:reps?|repetitions?|seconds?|secs?|minutes?|mins?)\b/); if (m) out.r = m[1]; }
  if (!out.w && !out.r) {
    const nums = t.match(/\d+(?:\.\d+)?/g) || [];
    if (nums.length >= 2 && ex.unit === 'reps') { out.w = nums[0]; out.r = nums[1]; } else if (nums.length === 1) out.r = nums[0];
  }
  if (out.w && (ex.unit !== 'reps')) delete out.w;
  out.done = /\b(done|log it|log|logged|save|next|finished|complete|tick)\b/.test(t);
  return out;
}
function VoiceButton({ onResult, label = 'Say the set, like 62.5 for 8', className = '' }) {
  const [on, setOn] = useState(false);
  const rec = useRef(null);
  const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
  useEffect(() => () => { try { rec.current?.abort(); } catch { /* ignore */ } }, []);
  if (!SR || inClaude()) return null;
  const go = () => {
    if (on) { try { rec.current?.stop(); } catch { /* ignore */ } return; }
    const r = new SR();
    r.lang = /^en/.test(navigator.language || '') ? navigator.language : 'en-IN';
    r.interimResults = false; r.maxAlternatives = 4;
    r.onresult = (e) => onResult([...e.results[0]].map((a) => a.transcript));
    r.onerror = (e) => { if (e.error !== 'aborted') onResult(null, e.error); };
    r.onend = () => setOn(false);
    rec.current = r;
    try { r.start(); setOn(true); } catch { setOn(false); }
  };
  return (
    <button className={'mic' + (on ? ' on' : '') + (className ? ' ' + className : '')} onClick={go} aria-pressed={on} aria-label={on ? 'Listening. Tap to stop' : label}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2z" fill="currentColor" /></svg>
    </button>
  );
}

// ── Calendar: pick a day, see which days you trained. ──
function CalendarSheet({ date, sessions, settings, onPick, onClose }) {
  const [month, setMonth] = useState(date.slice(0, 7));
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const lead = (first.getDay() + 6) % 7;
  const daysIn = new Date(y, m, 0).getDate();
  const iso = (d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const shift = (k) => { const d = new Date(y, m - 1 + k, 1); setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); };
  const trained = (d) => { const x = sessions[d]; return x && x.exercises?.some((e) => e.sets.some((s2) => s2.done)); };
  const planned = (d) => (settings.plan[dayOf(d)]?.ex || []).some((e) => e.kind !== 'x');
  const td = today();
  const count = Array.from({ length: daysIn }, (_, k) => iso(k + 1)).filter(trained).length;
  const cells = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, k) => k + 1)];
  return (
    <Sheet title={tx('Pick a day')} onClose={onClose}>
      <div className="calhead">
        <button className="icon" onClick={() => shift(-1)} aria-label="Previous month">‹</button>
        <div><b>{first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b><small>{count} workout{count === 1 ? '' : 's'}</small></div>
        <button className="icon" onClick={() => shift(1)} aria-label="Next month">›</button>
      </div>
      <div className="calgrid" role="grid">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, k) => <span key={'h' + k} className="calwd" aria-hidden="true">{d}</span>)}
        {cells.map((d, k) => {
          if (!d) return <span key={'e' + k} />;
          const ds = iso(d), tr = trained(ds);
          return (
            <button key={ds} className={'calday' + (tr ? ' tr' : planned(ds) && ds > td ? ' pl' : '') + (ds === date ? ' sel' : '') + (ds === td ? ' now' : '')}
              onClick={() => onPick(ds)} aria-label={`${prettyDate(ds, { weekday: 'long', day: 'numeric', month: 'long' })}${tr ? ', trained' : ''}`} aria-current={ds === date ? 'date' : undefined}>
              {d}
            </button>
          );
        })}
      </div>
      <div className="callegend"><span><i className="dot tr" />{tx('Trained')}</span><span><i className="dot pl" />{tx('Planned')}</span><button className="pill xs" onClick={() => onPick(td)}>{tx('Today')}</button></div>
    </Sheet>
  );
}

const fmtN = (x) => String(Math.round(x * 100) / 100);
function SetRow({ i, n, st, ex, uni, lastSet, suggest, target, cur, onChange, onToggle, onTimer, wStep = 2.5 }) {
  const showRir = ex.unit === 'reps' && !ex.bw;
  const tag = TYPE_TAG[st.t || ''];
  const ph = st.t === 'w' ? '' : suggest != null ? String(suggest) : lastSet?.w ? String(lastSet.w) : ex.bw ? '0' : '—';
  const tr = st.t === 'w' ? null : target;
  const wUp = tr && tr.w != null && num(lastSet?.w) != null && tr.w > num(lastSet.w);
  const rUp = tr && num(lastSet?.r) != null && tr.r > num(lastSet.r);
  const d = deltaVs(st, lastSet);
  const side = (k, v) => {
    const nx = { ...st, [k]: v };
    const rs = [num(nx.rR), num(nx.rL)].filter((x) => x != null);
    return { [k]: v, r: rs.length ? String(Math.min(...rs)) : '' };
  };
  // Swipe right to complete the set, left to undo it. Starting on a field or button doesn't count.
  const sw = useRef(null);
  const [dx, setDx] = useState(0);
  const swiped = useRef(0);
  const onDown = (e) => { if (e.button > 0) return; sw.current = { x: e.clientX, y: e.clientY, on: false }; };
  const onMove = (e) => {
    const g = sw.current; if (!g) return;
    const mx = e.clientX - g.x, my = e.clientY - g.y;
    if (!g.on) { if (Math.abs(my) > 12) { sw.current = null; setDx(0); return; } if (Math.abs(mx) > 12) g.on = true; }
    if (g.on) setDx(Math.max(-90, Math.min(90, mx)));
  };
  const onUp = () => {
    const g = sw.current; sw.current = null;
    if (g?.on) swiped.current = Date.now();
    if (g?.on && ((dx > 70 && !st.done) || (dx < -70 && st.done))) onToggle();
    setDx(0);
  };
  // A swipe that ends on a button shouldn't also press it.
  const eatClick = (e) => { if (Date.now() - swiped.current < 400) { e.preventDefault(); e.stopPropagation(); } };
  return (
    <div className={'set' + (st.done ? ' done' : '') + (cur ? ' cur' : '') + (st.t ? ' t-' + st.t : '') + (uni ? ' uni' : '') + (dx > 40 && !st.done ? ' swok' : '') + (dx < -40 && st.done ? ' swundo' : '')}
      style={dx ? { transform: `translateX(${dx * 0.6}px)` } : undefined}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { sw.current = null; setDx(0); }} onClickCapture={eatClick}>
      <button className="sn" onClick={() => onChange({ t: TYPE_CYCLE[(TYPE_CYCLE.indexOf(st.t || '') + 1) % TYPE_CYCLE.length] })}
        aria-label={`Set ${i + 1}, ${TYPE_NAME[st.t || '']}. Tap to change set type`}>{tag || n}</button>
      <button className="prev" onClick={() => lastSet && onChange({ w: lastSet.w != null ? String(lastSet.w) : '', r: String(lastSet.r ?? ''), ...(uni ? { rR: String(lastSet.rR ?? lastSet.r ?? ''), rL: String(lastSet.rL ?? lastSet.r ?? '') } : {}) })} disabled={!lastSet} aria-label={lastSet ? `Copy previous: ${prevText(lastSet, ex)}` : 'No previous set'}>
        <span>{prevText(lastSet, ex)}</span>
        {d && <small className={'dlt ' + d.cls}>{d.t}</small>}
      </button>
      <input className={'in' + (wUp && st.w === '' ? ' tup' : '')} inputMode="decimal" type="text" value={st.w} placeholder={ph}
        onChange={(e) => onChange({ w: e.target.value.replace(',', '.') })} aria-label={`Set ${i + 1} weight in kg`} />
      {uni ? (
        <>
          <input className="in" inputMode="numeric" type="text" value={st.rR ?? ''} placeholder={String(tr && num(lastSet?.rR ?? lastSet?.r) != null ? Math.min(ex.hi, tr.r - (num(lastSet?.r) ?? 0) + num(lastSet?.rR ?? lastSet?.r)) : lastSet?.rR ?? lastSet?.r ?? ex.hi)}
            onChange={(e) => onChange(side('rR', e.target.value))} aria-label={`Set ${i + 1} right side ${unitLabel(ex.unit)}`} />
          <input className={'in' + (num(st.rL) != null && num(st.rR) != null && num(st.rL) > num(st.rR) ? ' lmore' : '')} inputMode="numeric" type="text" value={st.rL ?? ''} placeholder={String(tr && num(lastSet?.rL ?? lastSet?.r) != null ? Math.min(ex.hi, tr.r - (num(lastSet?.r) ?? 0) + num(lastSet?.rL ?? lastSet?.r)) : lastSet?.rL ?? lastSet?.r ?? ex.hi)}
            onChange={(e) => onChange(side('rL', e.target.value))} aria-label={`Set ${i + 1} left side ${unitLabel(ex.unit)}`} />
        </>
      ) : (
        <input className={'in' + (rUp && st.r === '' ? ' tup' : '')} inputMode="numeric" type="text" value={st.r} placeholder={tr ? String(tr.r) : lastSet?.r ? String(lastSet.r) : String(ex.hi)}
          onChange={(e) => onChange({ r: e.target.value })} aria-label={`Set ${i + 1} ${unitLabel(ex.unit)}`} />
      )}
      {showRir ? (
        <button className={'rir' + (st.rir !== '' ? ' on' : '') + (String(st.rir) === '0' ? ' zero' : '')} aria-label={`Set ${i + 1} reps in reserve: ${st.rir === '' ? 'not set' : st.rir}. Tap to change`}
          onClick={() => onChange({ rir: RIR_CYCLE[(RIR_CYCLE.indexOf(String(st.rir ?? '')) + 1) % RIR_CYCLE.length] })}>
          {st.rir === '' || st.rir == null ? '–' : st.rir}
        </button>
      ) : ex.unit === 'sec' && onTimer && !st.done ? (
        <button className="rir tmr" onClick={onTimer} aria-label={`Start a timer for set ${i + 1}`}>
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" fill="currentColor" /></svg>
        </button>
      ) : <span />}
      <button className={'tick' + (st.done ? ' on' : '')} onClick={onToggle} aria-pressed={st.done} aria-label={st.done ? `Set ${i + 1} done. Tap to undo` : `Complete set ${i + 1}`}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {cur && !st.done && (() => {
        // Big +/- buttons for the set you're on, so you can adjust without the keyboard.
        const bw = num(st.w) ?? num(ph) ?? 0;
        const br = num(st.r) ?? (tr ? tr.r : num(lastSet?.r) ?? ex.hi);
        const rs = ex.unit === 'sec' ? 5 : 1;
        return (
          <div className="steprow">
            {ex.unit === 'reps' && (
              <div className="stp" role="group" aria-label={`Adjust set ${i + 1} weight`}>
                <button onClick={() => onChange({ w: fmtN(Math.max(0, bw - wStep)) })} aria-label={`Weight minus ${wStep} kg`}>−</button>
                <span><b>{fmtN(bw)}</b> kg</span>
                <button onClick={() => onChange({ w: fmtN(bw + wStep) })} aria-label={`Weight plus ${wStep} kg`}>+</button>
              </div>
            )}
            {!uni && (
              <div className="stp" role="group" aria-label={`Adjust set ${i + 1} ${unitLabel(ex.unit)}`}>
                <button onClick={() => onChange({ r: String(Math.max(0, br - rs)) })} aria-label={`${unitLabel(ex.unit)} minus ${rs}`}>−</button>
                <span><b>{br}</b> {ex.unit === 'reps' ? 'reps' : unitLabel(ex.unit)}</span>
                <button onClick={() => onChange({ r: String(br + rs) })} aria-label={`${unitLabel(ex.unit)} plus ${rs}`}>+</button>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}

function ExerciseCard({ ex, idx, count, last, phase, deload, settings, setSettings, ss, update, onTicked, removeSet, remove, move, toggleSS, openSheet, openTimer, fillLast, history, ladder, cur = -1 }) {
  const [open, setOpen] = useState(false);
  const [peek, setPeek] = useState(false);
  const [showCue, setShowCue] = useState(false);
  const h = progression(ex, last, phase, deload);
  const tgt = (ls) => (ls ? setTarget(ex, h, ls, deload) : null);
  const done = ex.sets.filter((s) => s.done).length;
  const fillTargets = () => update((e) => {
    let wi = 0;
    e.sets.forEach((x) => {
      if (x.t === 'w') return;
      const ls = last?.sets[wi] || last?.sets[last.sets.length - 1]; wi++;
      if (x.done || !ls) return;
      const T = setTarget(ex, h, ls, deload);
      if (T.w != null) x.w = String(T.w);
      x.r = String(T.r);
      if (isUni(ex, settings)) { const bump = T.r - (num(ls.r) ?? T.r); x.rR = String(Math.min(ex.hi, (num(ls.rR ?? ls.r) ?? T.r) + bump)); x.rL = String(Math.min(ex.hi, (num(ls.rL ?? ls.r) ?? T.r) + bump)); x.r = String(Math.min(num(x.rR), num(x.rL))); }
    });
  });
  const best = bestOf(doneSets(ex));
  const uni = isUni(ex, settings);
  const unitHead = ex.unit === 'sec' ? 'Sec' : ex.unit === 'min' ? 'Min' : 'Reps';
  const key = slug(ex.name);
  const pNote = settings.noteBy?.[key] || '';
  const cue = cueFor(ex.name);
  const lib = libFind(ex.name);
  const hasForm = useMemo(() => !!formFor(ex.name), [ex.name]);
  const rest = restFor(ex, settings);
  const [noteDraft, setNoteDraft] = useState(pNote);
  useEffect(() => setNoteDraft(pNote), [pNote]);
  const work = ex.sets.filter((x) => x.done && x.t !== 'w');
  const volNow = Math.round(work.reduce((a, x) => a + setVol(x), 0));
  const volLast = last ? Math.round(last.sets.reduce((a, x) => a + setVol(x), 0)) : 0;
  const sideR = work.reduce((a, x) => a + (num(x.rR) || 0), 0), sideL = work.reduce((a, x) => a + (num(x.rL) || 0), 0);
  let n = 0;
  return (
    <section id={'ex-' + ex.k} className={'ex' + (done && done === ex.sets.length ? ' complete' : '') + (done && done === ex.sets.length && !peek ? ' folded' : '') + (cur >= 0 ? ' active' : '') + (ss ? ' ss' : '')}>
      <header className="exh">
        <div>
          {ss && <span className="sstag">Superset {ss.label}</span>}
          <button className="exname" onClick={history} aria-label={`${ex.name}: show history`}><h3>{ex.name}</h3></button>
          <div className="meta">
            <span className="tgt">{ex.sets.filter((s) => s.t !== 'w').length} × {ex.lo === ex.hi ? ex.lo : `${ex.lo}–${ex.hi}`}{ex.unit !== 'reps' ? ` ${unitLabel(ex.unit)}` : ''}{uni ? ' each side' : ''}</span>
            <span>{muscleOf(ex.name, settings)}</span>
            <span>{rest ? `Rest ${Math.floor(rest / 60)}:${pad(rest % 60)}` : 'No rest timer'}</span>
            {lib && !lib.safe && <span className="warnt">Loads the spine</span>}
            {ex.note && <span>{ex.note}</span>}
            {ex.rot && <span className="rottag">↻ This week's swap for {ex.rot}</span>}
          </div>
          {pNote && <div className="pnote">Note: {pNote}</div>}
        </div>
        <div className="exr">
          <span className="cnt">{done}/{ex.sets.length}</span>
          <button className="icon" onClick={() => setOpen(!open)} aria-label="Exercise options" aria-expanded={open}>⋯</button>
        </div>
      </header>
      {open && (
        <div className="exmenu">
          <div className="row">
            <button className="pill" onClick={() => { openSheet('plates'); setOpen(false); }}>Warm-up & plates</button>
            <button className="pill" onClick={() => { openSheet('swap'); setOpen(false); }}>Swap exercise</button>
            <button className="pill" disabled={idx === count - 1 && !ss} onClick={() => { toggleSS(); setOpen(false); }}>{ss ? 'Remove superset' : 'Superset with next'}</button>
            {ex.unit === 'reps' && <button className={'pill' + (uni ? ' solid' : '')} onClick={() => setSettings((st) => { st.uniBy = { ...(st.uniBy || {}), [key]: !uni }; })}>{uni ? 'Logging right / left' : 'Log right / left'}</button>}
          </div>
          <div className="row">
            <span className="fine">Rest</span>
            {[0, 20, 45, 60, 90, 120, 150, 180].map((s) => (
              <button key={s} className={'pill xs' + (rest === s ? ' solid' : '')} onClick={() => setSettings((st) => { st.restBy = { ...(st.restBy || {}), [key]: s }; })}>{s === 0 ? 'Off' : s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${pad(s % 60)}`}</button>
            ))}
          </div>
          <form className="row" onSubmit={(e) => { e.preventDefault(); setSettings((st) => { st.noteBy = { ...(st.noteBy || {}) }; if (noteDraft.trim()) st.noteBy[key] = noteDraft.trim(); else delete st.noteBy[key]; }); setOpen(false); }}>
            <input className="ninput" value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} placeholder="Note shown every time, e.g. seat at 4" aria-label="Exercise note" />
            <button className="pill" type="submit">Save note</button>
          </form>
          <div className="row">
            <button className="pill" disabled={idx === 0} onClick={() => move(-1)}>Move up</button>
            <button className="pill" disabled={idx === count - 1} onClick={() => move(1)}>Move down</button>
            <button className="pill danger-t" onClick={remove}>Remove from today</button>
          </div>
        </div>
      )}
      {done > 0 && done === ex.sets.length && (
        <button className="exsum" onClick={() => setPeek(!peek)} aria-expanded={peek}>
          <span>✓ {ex.sets.filter((x) => x.t !== 'w').map((x) => (ex.unit === 'reps' && !ex.bw ? `${x.w || 0}×${x.r}` : `${x.r}${ex.unit === 'sec' ? 's' : ''}`)).join(' · ')}</span>
          <small>{peek ? 'Hide sets' : 'Show sets'}</small>
        </button>
      )}
      <div className={'hint ' + h.cls}>{h.text}</div>
      {ladder && (
        <div className="ladder">
          <span>⬆ Ready for harder: <b>{ladder.to.name}</b>{ladder.to.lvl && <i className={'lvl l' + ladder.to.lvl}>{LEVEL[ladder.to.lvl]}</i>}</span>
          <small className="fine">Top of the range on every set, two sessions running.</small>
          <div className="row">
            <button className="btn sm" onClick={ladder.tryToday}>Try it today</button>
            <button className="btn ghost sm" onClick={ladder.toPlan}>Put in my plan</button>
            {hasDemo(ladder.to.name) && <button className="btn ghost sm" onClick={ladder.watch}>▶ Watch</button>}
          </div>
        </div>
      )}
      <div className="cuerow">
        {cue && <button className="cue" onClick={() => setShowCue(!showCue)} aria-expanded={showCue}>{showCue ? cue : tx('Form cue')}</button>}
        {hasForm && <button className="formbtn" onClick={() => openSheet('form')} aria-label={`Watch ${ex.name} in 3D`}>{tx('Watch')}</button>}
        {canCheck(ex.name) && <button className="formbtn" onClick={() => openSheet('fcheck')} aria-label={`Check my ${ex.name} form from a video`}>{tx('Check form')}</button>}
        {!done && <button className="formbtn swapbtn" onClick={() => openSheet('swap')} aria-label={`Swap ${ex.name}`}>{tx('Swap')}</button>}
      </div>
      <div className={'sethead' + (uni ? ' uni' : '')} aria-hidden="true">
        <span>{tx('Set')}</span><span>{tx('Last time')}</span><span>{ex.bw ? '+kg' : 'kg'}</span>{uni ? <><span>R</span><span>L</span></> : <span>{tx(unitHead)}</span>}<span>{ex.unit === 'reps' && !ex.bw ? 'RIR' : ''}</span><span />
      </div>
      <div className="sets">
        {ex.sets.map((st, i) => {
          if (st.t !== 'w') n++;
          const wi = ex.sets.slice(0, i).filter((x) => x.t !== 'w').length;
          const ls = st.t === 'w' ? null : last?.sets[wi] || last?.sets[last.sets.length - 1];
          return (
            <SetRow key={i} i={i} n={n} st={st} ex={ex} uni={uni} lastSet={ls} suggest={h.next} target={tgt(ls)} cur={i === cur} wStep={num(settings.wStep) || 2.5}
              onChange={(patch) => update((e) => { Object.assign(e.sets[i], patch); })}
              onTimer={() => openTimer(i)}
              onToggle={() => {
                if (st.done) { update((e) => { e.sets[i].done = false; }); return; }
                const fill = fillForSet(ex, st, ls, h, deload, uni);
                update((e) => { Object.assign(e.sets[i], fill); });
                onTicked(fill);
              }} />
          );
        })}
      </div>
      <div className="exf">
        <button className="addset" onClick={() => update((e) => { const p = e.sets[e.sets.length - 1]; e.sets.push(blankSet(p?.t === 'w' ? '' : p?.w || '')); })}>{tx('+ Set')}</button>
        {ex.sets.length > 1 && <button className="addset" onClick={removeSet}>{tx('− Set')}</button>}
        {last && !done && <button className="addset tgtbtn" onClick={fillTargets}>{tx('Fill targets')}</button>}
        {last && !done && <button className="addset" onClick={fillLast}>{tx('Repeat last time')}</button>}
        <div className="exstat">
          {ex.unit === 'reps' && volNow > 0 && (
            <span>Volume <b>{volNow}</b>{volLast ? <> vs {volLast} <i className={volNow >= volLast ? 'pos' : 'neg'}>{volNow >= volLast ? '+' : ''}{Math.round(((volNow - volLast) / volLast) * 100)}%</i></> : null}</span>
          )}
          {uni && (sideR || sideL) ? <span className={sideL > sideR ? 'warnt' : ''}>Right <b>{sideR}</b> · Left <b>{sideL}</b> reps</span> : null}
          {best > 0 && <span>e1RM <b>{r1(best)}</b> kg</span>}
        </div>
      </div>
    </section>
  );
}

function HistorySheet({ name, index, settings, onClose }) {
  const arr = index[slug(name)] || [];
  const recent = arr.slice(-5).reverse();
  const rb = repBests(arr);
  const isReps = arr[0]?.unit === 'reps' && !arr[0]?.bw;
  return (
    <Sheet title={name} onClose={onClose}>
      {!arr.length ? <p className="fine">No logged sets yet. {cueFor(name)}</p> : (
        <>
          {isReps && arr.length > 1 && <LineChart height={150} unit="kg" series={[{ label: 'Est. 1RM', points: arr.map((r) => ({ x: r.date, y: r1(bestOf(r.sets)) })) }]} />}
          {isReps && (
            <div className="rbest">
              {distinctBests(rb).map((t) => <div key={t}><b>{rb[t].w} kg</b><span>{t}+ reps · {prettyDate(rb[t].date, { day: 'numeric', month: 'short' })}</span></div>)}
            </div>
          )}
          <div className="histb">
            {recent.map((r) => (
              <div key={r.date} className="hrow">
                <span>{prettyDate(r.date)}</span>
                <span className="hsets">{r.sets.map((x, i) => <b key={i}>{prevText(x, { unit: r.unit })}{x.rir !== '' && x.rir != null ? ` @${x.rir}` : ''}</b>)}</span>
              </div>
            ))}
          </div>
          <p className="fine">{muscleOf(name, settings)} · logged {arr.length} time{arr.length > 1 ? 's' : ''}</p>
        </>
      )}
    </Sheet>
  );
}

// True inside the installed Android app (it opens the site from android-app://app.netlify.mytrackere.twa).
const IN_ANDROID_APP = (() => { try { if (document.referrer.startsWith('android-app://')) sessionStorage.setItem('twa', '1'); return sessionStorage.getItem('twa') === '1'; } catch { return false; } })();
// The full library by chapter and movement family, with level, cue and 3D demo.
const HAS3D = new Set();
function LibraryBrowser({ onPick, onClose, page }) {
  const [ch, setCh] = useState(null);
  const [check, setCheck] = useState(null);
  const [q, setQ] = useState('');
  const [only3d, setOnly3d] = useState(!!page);
  useMemo(() => { if (!HAS3D.size) for (const x of LIB) if (formFor(x.name)) HAS3D.add(x.name); }, []);
  const [lvl, setLvl] = useState('');
  const [where, setWhere] = useState('');
  const [open, setOpen] = useState(null);
  const [demo, setDemo] = useState(null);
  const ok = (x) => (!lvl || x.lvl === lvl) && (!where || canDo(x.name, haveNow(where === 'home'))) && (!only3d || HAS3D.has(x.name));
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = words.length ? LIB.filter((x) => ok(x) && words.every((w) => `${x.name} ${autoMuscle(x.name)} ${libTags(x)}`.toLowerCase().includes(w))) : null;
  const groups = useMemo(() => {
    const g = ENC_CH.map(() => new Map());
    for (const x of LIB) { const f = famOf(x); if (!f) continue; const m = g[f[0]]; if (!m.has(x.fam)) m.set(x.fam, []); m.get(x.fam).push(x); }
    const order = { b: 0, i: 1, a: 2 };
    for (const m of g) for (const arr of m.values()) arr.sort((a, b) => order[a.lvl] - order[b.lvl]);
    return g;
  }, []);
  const other = useMemo(() => LIB.filter((x) => x.fam == null), []);
  const count = (i) => [...groups[i].values()].flat().filter(ok).length;
  const Row = ({ x }) => {
    const isOpen = open === x.name; const has = formFor(x.name); const f = famOf(x);
    return (
      <div className={'lrowx' + (isOpen ? ' open' : '')}>
        <button className="lname" onClick={() => setOpen(isOpen ? null : x.name)} aria-expanded={isOpen}>
          <span>{x.name}</span>
          <small>{x.lvl && <i className={'lvl l' + x.lvl}>{LEVEL[x.lvl]}</i>}{autoMuscle(x.name)} · {x.lo === x.hi ? x.lo : `${x.lo}–${x.hi}`} {unitLabel(x.unit)}{has ? ' · 3D' : ''}</small>
        </button>
        {page && has && <button className="lplay" onClick={() => setDemo(x.name)} aria-label={`Watch ${x.name} in 3D`}>▶</button>}
        {isOpen && (
          <div className="ldetail">
            {f && <p className="fine"><b>{f[1]}:</b> {f[2]}</p>}
            {x.note && <p className="fine">{x.note}</p>}
            <p className="fine">{x.home ? (x.bw ? 'No equipment needed' : 'Doable at home') : 'Gym equipment'} · {x.safe ? 'back-friendly' : 'loads the spine'}</p>
            <div className="row">
              {has && <button className="btn ghost sm" onClick={() => setDemo(x.name)}>Watch form</button>}
              {canCheck(x.name) && <button className="btn ghost sm" onClick={() => setCheck(x.name)}>🎥 Check form</button>}
              {onPick && <button className="btn sm" onClick={() => onPick(x)}>Add</button>}
            </div>
          </div>
        )}
      </div>
    );
  };
  const content = (
    <>
      <input className="lsearch" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${LIB.length} exercises`} aria-label="Search exercises" />
      <div className="lfilters">
        {[['', 'All levels'], ['b', 'Beginner'], ['i', 'Intermediate'], ['a', 'Advanced']].map(([k, l]) => <button key={k} className={'pill xs' + (lvl === k ? ' solid' : '')} onClick={() => setLvl(k)}>{l}</button>)}
        {[['', 'Anything'], ['gym', 'My gym'], ['home', 'At home']].map(([k, l]) => <button key={'w' + k} className={'pill xs' + (where === k ? ' solid' : '')} onClick={() => setWhere(k)}>{l}</button>)}
        <button className={'pill xs' + (only3d ? ' solid' : '')} onClick={() => setOnly3d(!only3d)} aria-pressed={only3d}>3D demo</button>
      </div>
      {found ? (
        <div className="lfam">
          <p className="fine">{found.length ? `${found.length} found` : 'Nothing matches. Try fewer words or clear a filter.'}</p>
          {found.slice(0, 120).map((x) => <Row key={x.name} x={x} />)}
        </div>
      ) : ch == null ? (
        <>
          <p className="fine">{LIB.filter(ok).length} exercises and stretches. Levels describe skill and control, not how heavy it is — start where you can stay in control.</p>
          <div className="lchapters">
            {ENC_CH.map((c, i) => <button key={c} className="lchap" onClick={() => { setCh(i); setOpen(null); }}><span>{c}</span><b>{count(i)}</b></button>)}
            {other.filter(ok).length > 0 && <button className="lchap" onClick={() => { setCh(-1); setOpen(null); }}><span>More from Rep Log</span><b>{other.filter(ok).length}</b></button>}
          </div>
        </>
      ) : (
        <>
          <button className="cue" onClick={() => { setCh(null); setOpen(null); }}>‹ All chapters</button>
          {ch === -1 ? <div className="lfam">{other.filter(ok).map((x) => <Row key={x.name} x={x} />)}</div>
            : [...groups[ch].entries()].sort((a, b) => a[0] - b[0]).map(([fi, arr]) => { const list = arr.filter(ok); if (!list.length) return null; return (
              <div key={fi} className="lfam">
                <h4>{ENC_FAM[fi][1]}</h4>
                <p className="fine lcue">{ENC_FAM[fi][2]}</p>
                {list.map((x) => <Row key={x.name} x={x} />)}
              </div>
            ); })}
        </>
      )}
      {demo && <FormSheet name={demo} onClose={() => setDemo(null)} />}
      {check && <FormCheckSheet name={check} onClose={() => setCheck(null)} />}
    </>
  );
  if (page) return (
    <section className="page libpage">
      <h1 className="ttl">{ch == null || found ? tx('Library') : ENC_CH[ch] || 'More from Rep Log'}</h1>
      {content}
    </section>
  );
  return <Sheet title={ch == null ? 'Exercise library' : ENC_CH[ch] || 'More from Rep Log'} onClose={onClose}>{content}</Sheet>;
}

const PICK_CHIPS = [{ q: 'home', label: 'Home' }, { q: 'cardio', label: 'Cardio' }, { q: 'stretch', label: 'Stretches' }, { q: 'core', label: 'Core' }];
function ExercisePicker({ onPick, placeholder = 'Add an exercise' }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const browse = PICK_CHIPS.find((c) => c.q === q.trim().toLowerCase());
  const hits = words.length ? LIB.filter((x) => { const t = `${x.name} ${autoMuscle(x.name)} ${libTags(x)}`.toLowerCase(); return words.every((w) => t.includes(w)); }).slice(0, browse ? 80 : 12) : [];
  const [lib, setLib] = useState(false);
  const pick = (v) => { onPick(v); setQ(''); setOpen(false); };
  return (
    <div className="picker">
      <form className="addex" onSubmit={(e) => { e.preventDefault(); if (hits[0] && slug(hits[0].name) === slug(q)) pick(hits[0]); else if (q.trim()) pick({ name: q.trim() }); }}>
        <input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} placeholder={placeholder} aria-label="Search exercises" autoComplete="off" />
        <button className="btn" type="submit">Add</button>
      </form>
      <div className="pchips">
        {PICK_CHIPS.map((c) => <button key={c.q} className={'pill xs' + (browse === c ? ' solid' : '')} onClick={() => { setQ(browse === c ? '' : c.q); setOpen(browse !== c); }}>{c.label}</button>)}
        <button className="pill xs libbtn" onClick={() => setLib(true)}>Browse all {LIB.length}</button>
      </div>
      {lib && <LibraryBrowser onPick={(x) => { pick(x); setLib(false); }} onClose={() => setLib(false)} />}
      {open && hits.length > 0 && (
        <div className={'picks' + (browse ? ' tallp' : '')} role="listbox">
          {hits.map((x) => (
            <button key={x.name} role="option" aria-selected="false" className="pick" onClick={() => pick(x)}>
              <span>{x.name}</span>
              <small>{x.lvl && <i className={'lvl l' + x.lvl}>{LEVEL[x.lvl]}</i>}{autoMuscle(x.name)} · {x.lo === x.hi ? x.lo : `${x.lo}–${x.hi}`} {unitLabel(x.unit)}{x.home ? (x.bw ? ' · no equipment' : ' · home') : ''}{x.safe ? ' · back-friendly' : ' · loads the spine'}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}


// 3D form demo. The viewer and three.js load only when this opens.
/* Video form check. The pose model and the analysis load only when this opens. */
const CHECK_SKIP = /leg curl|nordic|leg extension|calf|plank|carry|walk|hold|stretch|breath|rolling|swim|bike|erg|elliptical|treadmill|stair|sled|rope|hang\b|mobility|circle|rotation/i;
const canCheck = (name) => !inClaude() && !CHECK_SKIP.test(name) && !['Mobility', 'Cardio'].includes(autoMuscle(name));
function FormCheckSheet({ name, onClose, onSave }) {
  const [url, setUrl] = useState(null);
  const [st, setSt] = useState({ phase: 'pick' }); // pick → model → track → done | err
  const [res, setRes] = useState(null);
  const [demo, setDemo] = useState(false);
  const vid = useRef(null), cv = useRef(null), mod = useRef(null), trk = useRef(null), abort = useRef(null), raf = useRef(0);
  const [tip, setTip] = useState('');
  const [acc, setAcc] = useState(false);
  useEffect(() => { import('./formcheck/formcheck.js').then((m) => { mod.current = m; setTip(m.CAMERA_TIP[m.patternOf(name) || 'generic']); }).catch(() => setTip('')); }, [name]);
  useEffect(() => () => { abort.current?.abort(); cancelAnimationFrame(raf.current); if (url) URL.revokeObjectURL(url); }, [url]);
  const pick = (f) => { if (!f) return; if (url) URL.revokeObjectURL(url); setRes(null); trk.current = null; setUrl(URL.createObjectURL(f)); setSt({ phase: 'ready', size: f.size }); };
  const run = async () => {
    const v = vid.current; if (!v) return;
    try {
      if (!mod.current) mod.current = await import('./formcheck/formcheck.js');
      const m = mod.current;
      if (!v.duration || Number.isNaN(v.duration)) await new Promise((r) => v.addEventListener('loadedmetadata', r, { once: true }));
      setSt({ phase: 'model', p: 0 });
      await m.prepare((p) => setSt({ phase: 'model', p }), acc);
      abort.current = new AbortController();
      setSt({ phase: 'track', p: 0 });
      v.pause();
      const tr = await m.trackVideo(v, { onProgress: (p) => setSt({ phase: 'track', p: acc ? p / 2 : p }), signal: abort.current.signal, accurate: acc });
      trk.current = tr;
      let r = m.analyse(tr, name);
      if (acc && tr.engine === 'BlazePose') {
        await m.prepare((p) => setSt({ phase: 'model', p }));
        await m.loadModel((p) => setSt({ phase: 'model', p }));
        setSt({ phase: 'track', p: 0.5 });
        const tr2 = await m.trackVideo(v, { onProgress: (p) => setSt({ phase: 'track', p: 0.5 + p / 2 }), signal: abort.current.signal, engine: 'movenet' });
        r = m.mergeChecks(r, m.analyse(tr2, name));
      }
      setRes(r); setSt({ phase: 'done' });
      v.currentTime = 0;
    } catch (e) {
      setSt({ phase: 'err', msg: e?.message === 'cancelled' ? 'Stopped.' : /fetch|network|load/i.test(e?.message || '') ? 'Couldn\'t download the pose model. Connect to the internet once, then it works offline.' : `Couldn't analyse this video (${e?.message || 'unknown error'}).` });
    }
  };
  // Skeleton over the video, red during reps with a problem.
  useEffect(() => {
    if (st.phase !== 'done' || !trk.current || !cv.current || !vid.current) return undefined;
    const v = vid.current, c = cv.current, tr = trk.current, m = mod.current;
    const draw = () => {
      const r = v.getBoundingClientRect(); const dpr = window.devicePixelRatio || 1;
      if (c.width !== Math.round(r.width * dpr)) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); }
      const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
      const s = Math.min(c.width / tr.w, c.height / tr.h), ox = (c.width - tr.w * s) / 2, oy = (c.height - tr.h * s) / 2;
      const i = Math.max(0, Math.min(tr.frames.length - 1, Math.round(v.currentTime * tr.fps)));
      const f = tr.frames[i]; if (f) {
        const bad = res?.issues.some((x) => { const rp = res.reps[x.rep - 1]; return rp ? v.currentTime >= rp.t0 && v.currentTime <= rp.t1 : false; });
        g.lineWidth = 4 * dpr; g.lineCap = 'round'; g.strokeStyle = bad ? '#ff5f7a' : '#c8ff2e'; g.fillStyle = '#fff';
        for (const [a, b] of m.BONES) { const p = f.pts[a], q = f.pts[b]; if (p.c < 0.25 || q.c < 0.25) continue; g.beginPath(); g.moveTo(ox + p.x * s, oy + p.y * s); g.lineTo(ox + q.x * s, oy + q.y * s); g.stroke(); }
        for (const p of f.pts) if (p.c >= 0.25) { g.beginPath(); g.arc(ox + p.x * s, oy + p.y * s, 3.5 * dpr, 0, Math.PI * 2); g.fill(); }
      }
      raf.current = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf.current);
  }, [st.phase, res]);
  const jump = (t) => { const v = vid.current; if (!v) return; v.currentTime = Math.max(0, t - 0.6); v.play().catch(() => {}); };
  const summary = res && `Form check ${prettyDate(today(), { day: 'numeric', month: 'short' })}: ${res.score ?? '–'}/100, ${res.reps.length} reps${res.fixes.length ? ` · fix: ${res.fixes.slice(0, 2).map((f) => f.text.split(':')[0].toLowerCase()).join('; ')}` : ' · no issues found'}`;
  const busy = st.phase === 'model' || st.phase === 'track';
  return (
    <Sheet title={`Form check · ${name}`} onClose={() => { abort.current?.abort(); onClose(); }}>
      {st.phase === 'pick' && (
        <>
          <p>Record a set or pick a video, and Rep Log checks your form: it counts reps, measures depth and range, and flags common mistakes with the time they happen.</p>
          {tip && <p className="fine fctip">📱 {tip} Keep the phone still, use good light, and wear fitted clothes.</p>}
          <div className="row mt">
            <label className="btn">🎥 Record a set<input type="file" accept="video/*" capture="environment" hidden onChange={(e) => pick(e.target.files[0])} /></label>
            <label className="btn ghost">Choose a video<input type="file" accept="video/*" hidden onChange={(e) => pick(e.target.files[0])} /></label>
          </div>
          <p className="fine mt">🔒 The video is analysed on this phone. It isn't uploaded or saved. The first check downloads a 12 MB pose model, then it works offline too.</p>
        </>
      )}
      {url && (
        <div className="fcvid">
          <video ref={vid} src={url} playsInline muted={busy} controls={st.phase === 'done' || st.phase === 'ready'} preload="auto" />
          <canvas ref={cv} aria-hidden="true" />
        </div>
      )}
      {st.phase === 'ready' && (
        <label className="fld2 chk mt"><input type="checkbox" checked={acc} onChange={(e) => setAcc(e.target.checked)} /><span>Double-check with two models (slower: BlazePose heavy and MoveNet; faults both agree on are shown first)</span></label>
      )}
      {st.phase === 'ready' && (
        <div className="row mt">
          <button className="btn" onClick={run}>Check my form</button>
          <label className="btn ghost">Pick another<input type="file" accept="video/*" hidden onChange={(e) => pick(e.target.files[0])} /></label>
        </div>
      )}
      {busy && (
        <div className="fcbusy" role="status">
          <span>{st.phase === 'model' ? (st.p ? `Downloading the pose model… ${Math.round(st.p * 100)}%` : 'Loading the pose model… (first time: a few MB, then it works offline)') : `Tracking your body… ${Math.round((st.p || 0) * 100)}%`}</span>
          <div className="bprog big"><i style={{ width: Math.round((st.p || 0) * 100) + '%' }} /></div>
          {st.phase === 'track' && <button className="btn ghost sm" onClick={() => abort.current?.abort()}>Stop</button>}
        </div>
      )}
      {st.phase === 'err' && <p className="warnt">{st.msg} <button className="linkbtn" onClick={() => setSt({ phase: url ? 'ready' : 'pick' })}>Try again</button></p>}
      {st.phase === 'done' && res && (
        <div className="fcres">
          <div className="fchead">
            <div className={'fcscore ' + (res.score == null ? '' : res.score >= 85 ? 'ok' : res.score >= 65 ? 'mid' : 'low')}><b>{res.score ?? '–'}</b><small>/100</small></div>
            <div><strong>{res.reps.length} rep{res.reps.length === 1 ? '' : 's'} found</strong><small className="fine">{res.label} · {res.view} view · {res.both ? 'checked by BlazePose and MoveNet' : trk.current?.engine === 'BlazePose' ? 'BlazePose, 33 points' : 'MoveNet'}</small></div>
          </div>
          {res.warnings.map((w) => <p key={w} className="fine warnt">⚠ {w}</p>)}
          {res.fixes.length > 0 && <><h4 className="swh">Fix first</h4>
            <ul className="fclist">{res.fixes.slice(0, 4).map((f) => <li key={f.id}><button className="fcfix" onClick={() => jump(f.t)}><span className={'sev s' + f.sev} aria-hidden="true" /> <span>{f.text}<small className="fine">{f.reps.filter(Boolean).length ? `Rep${f.reps.length > 1 ? 's' : ''} ${f.reps.filter(Boolean).join(', ')} · tap to watch` : 'Across the set · tap to watch'}</small></span></button></li>)}</ul></>}
          {res.possible?.length > 0 && <><h4 className="swh">Possible · only one model saw it</h4>
            <ul className="fclist">{res.possible.slice(0, 4).map((f) => <li key={f.id}><button className="fcfix maybe" onClick={() => jump(f.t)}><span className={'sev s' + f.sev} aria-hidden="true" /> <span>{f.text}<small className="fine">Worth a look on the video · tap to watch</small></span></button></li>)}</ul></>}
          {res.both && res.fixes.length === 0 && <p className="fine ok">Both models agree: no clear faults.</p>}
          {res.good.length > 0 && <><h4 className="swh">Good</h4><ul className="fclist good">{res.good.map((g) => <li key={g}>✓ {g}</li>)}</ul></>}
          {res.reps.length > 0 && <><h4 className="swh">Each rep</h4>
            <div className="fcreps">{res.reps.map((r) => <button key={r.n} className={'fcrep' + (r.notes.length ? ' bad' : '')} onClick={() => jump(r.tPeak)}><b>Rep {r.n}</b><small>{r.metric}</small><small>{r.down.toFixed(1)} s down · {r.up.toFixed(1)} s up</small></button>)}</div></>}
          <div className="row mt">
            {hasDemo(name) && <button className="btn ghost sm" onClick={() => setDemo(true)}>▶ Compare with the 3D demo</button>}
            {onSave && <button className="btn ghost sm" onClick={() => { onSave(summary); onClose(); }}>Save to notes</button>}
            <label className="btn ghost sm">Check another video<input type="file" accept="video/*" hidden onChange={(e) => pick(e.target.files[0])} /></label>
          </div>
          <p className="fine mt">This measures joint angles in 2D, so camera angle, loose clothes, other people in the shot or poor light can fool it. It can't see your spine's shape or feel your joints. It's a second pair of eyes, not a coach or physio. Stop if anything hurts.</p>
        </div>
      )}
      {demo && <FormSheet name={name} onClose={() => setDemo(false)} />}
    </Sheet>
  );
}

// Small live preview of the 3D demo person, under the Settings choices.
function LookPreview() {
  const box = useRef(null);
  useEffect(() => {
    let dead = false, v = null;
    import('./form3d/index.js').then(({ mountViewer, animFor }) => {
      if (dead || !box.current) return;
      const m = animFor('Dumbbell lateral raise'); v = mountViewer(box.current, { look: LOOK });
      if (m) v.setAnim(m.anim, m.variant); v.setView('f'); v.setTour(true);
    }).catch(() => {});
    return () => { dead = true; v?.destroy(); };
  }, []);
  return <div className="formbox lookprev" ref={box} aria-label="Preview of the 3D demo person" />;
}

// 3D muscle map: the demo person, each muscle coloured by this week's sets against its target.
const HEAT3D = { pec: ['Chest'], lat: ['Lats'], trap: ['Upper back', 'Traps'], delt: ['Side delts', 'Rear delts', 'Front delts'], arm: ['Biceps', 'Triceps'], forearm: ['Forearms'], core: ['Core'], glute: ['Glutes'], thigh: ['Quads', 'Hamstrings'], calf: ['Calves'] };
function heat3dOf(counts, tg) {
  const out = {};
  for (const [g, ms] of Object.entries(HEAT3D)) {
    const rs = ms.filter((m) => tg[m]).map((m) => Math.min(1, (counts[m] || 0) / tg[m]));
    if (rs.length) out[g] = Math.max(0.02, rs.reduce((a, b) => a + b, 0) / rs.length);
  }
  return out;
}
function Heat3D({ map }) {
  const box = useRef(null); const api = useRef(null);
  const [side, setSide] = useState('f');
  useEffect(() => {
    let dead = false;
    import('./form3d/index.js').then(({ mountViewer }) => {
      if (dead || !box.current) return;
      api.current = mountViewer(box.current, { look: LOOK, heat: true }); api.current.setHeat(map);
    }).catch(() => {});
    return () => { dead = true; api.current?.destroy(); api.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { api.current?.setHeat(map); }, [JSON.stringify(map)]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { api.current?.setView(side === 'b' ? 'b' : side); }, [side]);
  return (
    <div className="heat3d">
      <div className="formbox h3d" ref={box} />
      <div className="seg2 h3dseg">{[['f', 'Front'], ['b', 'Back'], ['s', 'Side']].map(([k, l]) => <button key={k} className={side === k ? 'on' : ''} onClick={() => setSide(k)}>{l}</button>)}</div>
      <p className="fine">Red: no sets yet. Amber: about half. Green: on target. Drag to turn the body.</p>
    </div>
  );
}

function FormSheet({ name, note = '', onClose }) {
  const box = useRef(null); const bars = useRef(null); const api = useRef(null);
  const [st, setSt] = useState({ loading: true, label: '', err: '' });
  const [anim, setAnim] = useState(null);
  const [playing, setPlaying] = useState(() => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [speed, setSpeed] = useState(1);
  const [view, setView] = useState('q');
  const [mist, setMist] = useState(false), [ghost, setGhost] = useState(false), [tour, setTour] = useState(false);
  const [wrong, setWrong] = useState(false);
  useEffect(() => {
    let dead = false;
    import('./form3d/index.js').then(({ mountViewer, animFor }) => {
      if (dead || !box.current) return;
      const m = animFor(name, note);
      if (!m) { setSt({ loading: false, err: 'No 3D demo for this exercise yet.' }); return; }
      const v = mountViewer(box.current, {
        look: LOOK,
        onPhase(ph, changed) {
          if (changed) { setSt((x) => ({ ...x, label: ph.label })); setWrong(!!ph.wrong); }
          const el = bars.current; if (!el) return;
          for (let k = 0; k < el.children.length; k++) el.children[k].firstChild.style.width = (k < ph.i ? 100 : k === ph.i ? ph.u * 100 : 0) + '%';
        },
      });
      v.setAnim(m.anim, m.variant); v.setPlaying(playing);
      api.current = v; setAnim(m.anim); setSt({ loading: false, label: m.anim.steps[0][0], err: '' });
    }).catch(() => { if (!dead) setSt({ loading: false, err: "Couldn't load the 3D viewer. Check your connection and try again." }); });
    return () => { dead = true; api.current?.destroy(); api.current = null; };
  }, [name, note]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { api.current?.setPlaying(playing); }, [playing]);
  useEffect(() => { api.current?.setSpeed(speed); }, [speed]);
  useEffect(() => { api.current?.setView(view); }, [view]);
  useEffect(() => { api.current?.setMistake(mist); }, [mist]);
  useEffect(() => { api.current?.setGhost(ghost); }, [ghost]);
  useEffect(() => { api.current?.setTour(tour); if (tour) setSpeed(0.25); else setSpeed((x) => (x === 0.25 ? 1 : x)); }, [tour]);
  const total = anim ? anim.steps.reduce((a, x) => a + x[1], 0) : 1;
  return (
    <Sheet title={name} onClose={onClose}>
      <div className="formbox" ref={box}>
        {st.loading && <div className="fload">Loading 3D…</div>}
        {st.err && <div className="fload">{st.err}</div>}
        {anim && <div className={'fphase' + (mist ? (wrong ? ' fwrong' : ' fright') : '')}><b>{st.label}</b><span>{anim.steps.filter((x) => x[2] !== x[3] || (anim.tempo && /^(Pause|Squeeze)$/.test(x[0]) && x[1] >= 1)).map((x) => `${x[0]} ${x[1]} s`).join(' · ')}{anim.alt ? ' · alternate sides' : ''}{anim.tempo ? ` · tempo${anim.tempo.label ? ' ' + anim.tempo.label : ''}` : ''}</span></div>}
        {anim && (
          <div className="fctrl">
            <button onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause' : 'Play'}>{playing ? '❚❚' : '▶'}</button>
            <button onClick={() => setSpeed(speed === 1 ? 0.5 : speed === 0.5 ? 0.25 : 1)} aria-label="Playback speed">{speed}×</button>
            {[['q', '3/4'], ['f', 'Front'], ['s', 'Side']].map(([k, l]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{l}</button>)}
          </div>
        )}
        {anim && (
          <div className="fextra" role="group" aria-label="Demo options">
            <button className={mist ? 'on' : ''} aria-pressed={mist} onClick={() => setMist(!mist)}>{mist ? '✓ ' : ''}{tx('Common mistake')}</button>
            <button className={ghost ? 'on' : ''} aria-pressed={ghost} onClick={() => setGhost(!ghost)}>{ghost ? '✓ ' : ''}{tx('Start position')}</button>
            <button className={tour ? 'on' : ''} aria-pressed={tour} onClick={() => setTour(!tour)}>{tour ? '✓ ' : ''}{tx('Slow-mo tour')}</button>
          </div>
        )}
        {anim && <div className="ftempo" ref={bars}>{anim.steps.map((x, k) => <i key={k} style={{ flex: x[1] / total }}><u /></i>)}</div>}
      </div>
      {anim && (
        <>
          <p className="fine">{anim.muscles === 'cardio' ? 'Cardio' : `Working: ${anim.muscles}`} · drag to rotate, pinch to zoom</p>
          {mist && <p className="fine">Red rep: {api.current?.faultName?.().toLowerCase() || 'the common mistake'}. Green rep: the same move done right.</p>}
          {ghost && <p className="fine">The faint blue figure holds the start position, so you can see the full range.</p>}
          <div className="fcols">
            <div><strong>Do</strong><ol>{anim.cues.map((c) => <li key={c}>{c}</li>)}</ol></div>
            <div><strong>Avoid</strong><ul className="bad">{anim.bad.map((c) => <li key={c}>{c}</li>)}</ul></div>
          </div>
          <p className="fine">A simplified, hand-animated figure to show the path, range and tempo. Your physio's limits come first.</p>
        </>
      )}
    </Sheet>
  );
}

// A small, always-playing 3D demo for the follow-along player.
function MiniDemo({ name, note, playing }) {
  const box = useRef(null); const api = useRef(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let dead = false; setErr(false);
    import('./form3d/index.js').then(({ mountViewer, animFor }) => {
      if (dead || !box.current) return;
      const m = animFor(name, note);
      if (!m) { setErr(true); return; }
      const v = mountViewer(box.current, { look: LOOK });
      v.setAnim(m.anim, m.variant); v.setPlaying(playing);
      api.current = v;
    }).catch(() => { if (!dead) setErr(true); });
    return () => { dead = true; api.current?.destroy(); api.current = null; };
  }, [name, note]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { api.current?.setPlaying(playing); }, [playing]);
  return <div className="formbox flowdemo" ref={box}>{err && <div className="fload">No 3D demo for this one</div>}</div>;
}

// The screen shown when a workout is finished: totals against last time, new bests, each exercise, muscles and the week.
function SessionSummary({ session, sessions, index, settings, date, prs, prevSess, kcal, onShare, onCool, onClose }) {
  const st = sessionStats(session);
  const pv = prevSess ? sessionStats(prevSess) : null;
  const mins = session.startedAt && session.finishedAt ? Math.max(1, Math.round((session.finishedAt - session.startedAt) / 60000)) : null;
  const pmins = prevSess?.startedAt && prevSess?.finishedAt ? Math.round((prevSess.finishedAt - prevSess.startedAt) / 60000) : null;
  const delta = (a, b, unit = '', pct = false) => {
    if (b == null || a == null || !b) return null;
    const d = pct ? Math.round(((a - b) / b) * 100) : Math.round(a - b);
    if (!d) return <small className="sdl eq">same as last time</small>;
    return <small className={'sdl ' + (d > 0 ? 'up' : 'dn')}>{d > 0 ? '▲' : '▼'} {Math.abs(d)}{pct ? '%' : unit} vs last</small>;
  };
  const rows = session.exercises.map((ex) => {
    const ds = ex.sets.filter((x) => x.done && x.t !== 'w');
    if (!ds.length) return null;
    const last = lastBefore(index, ex.name, date);
    let top, trend = null;
    if (ex.unit === 'reps' && !ex.bw) {
      const t = ds.reduce((m, x) => (e1rm(num(x.w) || 0, repsOf(x)) > e1rm(num(m.w) || 0, repsOf(m)) ? x : m), ds[0]);
      top = `${num(t.w) || 0} kg × ${repsOf(t)}`;
      const now = bestOf(ds), was = last ? bestOf(last.sets) : 0;
      if (was) trend = now > was + 0.05 ? ['up', `+${r1(now - was)} kg`] : now < was - 0.05 ? ['dn', `${r1(now - was)} kg`] : ['eq', 'same'];
    } else {
      const tot = ds.reduce((a, x) => a + repsOf(x), 0);
      const u = ex.unit === 'sec' ? ' s' : ex.unit === 'reps' ? ' reps' : ` ${ex.unit}`;
      top = `${tot}${u} total`;
      const was = last ? last.sets.reduce((a, x) => a + repsOf(x), 0) : 0;
      if (was) trend = tot > was ? ['up', `+${tot - was}${u}`] : tot < was ? ['dn', `${tot - was}${u}`] : ['eq', 'same'];
    }
    const ats = ds.map((x) => x.at).filter(Boolean).sort((a, b) => a - b);
    const span = ats.length > 1 ? Math.round((ats[ats.length - 1] - ats[0]) / 60000) : null;
    return { name: ex.name, sets: ds.length, top, trend, span, pr: prs.some((p) => p.name === ex.name) };
  }).filter(Boolean);
  const mus = {};
  for (const ex of session.exercises) { const m = muscleOf(ex.name, settings); if (NOT_SETS.includes(m)) continue; const n = ex.sets.filter((x) => x.done && x.t !== 'w').length; if (n) mus[m] = (mus[m] || 0) + n; }
  const ws = weekStart(date);
  const wkDone = Object.values(sessions).filter((x) => x.date >= ws && x.date <= addDays(ws, 6) && sessionStats(x).sets > 0).length;
  const goal = Math.max(1, settings.weeklyGoal || 5);
  return (
    <div className="modal bottom" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet ssum" role="dialog" aria-modal="true" aria-label="Workout summary">
        <div className="row between"><h2 className="sh">Workout complete</h2><button className="icon" onClick={onClose} aria-label="Close">×</button></div>
        <p className="fine">{session.title} · {prettyDate(date, { weekday: 'long', day: 'numeric', month: 'short' })}{kcal ? ` · about ${kcal} kcal` : ''}</p>
        <div className="stiles">
          <div><b>{mins != null ? mins : '–'}<small> min</small></b><span>{tx('Duration')}</span>{delta(mins, pmins, ' min')}</div>
          <div><b>{st.sets}<small>/{st.total}</small></b><span>Sets</span>{delta(st.sets, pv?.sets, '')}</div>
          <div><b>{fmtK(st.vol)}</b><span>Volume kg</span>{delta(st.vol, pv?.vol, '', true)}</div>
          <div><b>{st.reps}</b><span>Reps</span>{delta(st.reps, pv?.reps, '')}</div>
        </div>
        {prs.length > 0 && (
          <div className="sprs">
            <strong>🏆 {prs.length} new best{prs.length > 1 ? 's' : ''}</strong>
            {prs.map((p) => <div key={p.name} className="pr"><span>{p.name}</span><b>{p.now} kg <small>est. 1RM · +{p.gain}</small></b></div>)}
          </div>
        )}
        <div className="sexs">
          <strong>Exercises</strong>
          {rows.map((r) => (
            <div key={r.name} className="sexr">
              <div><span>{r.pr ? '🏆 ' : ''}{r.name}</span><small className="fine">{r.sets} set{r.sets > 1 ? 's' : ''} · best {r.top}{r.span >= 1 ? ` · ${r.span} min` : ''}</small></div>
              {r.trend ? <em className={'strend ' + r.trend[0]}>{r.trend[0] === 'up' ? '▲' : r.trend[0] === 'dn' ? '▼' : '='} {r.trend[1]}</em> : <em className="strend new">first time</em>}
            </div>
          ))}
          {!rows.length && <p className="fine">No sets ticked.</p>}
        </div>
        {Object.keys(mus).length > 0 && (
          <div className="smus"><strong>Muscles worked · hard sets</strong><div className="behind">{Object.entries(mus).sort((a, b) => b[1] - a[1]).map(([m, n]) => <span key={m} className="pill xs">{m} <b>{n}</b></span>)}</div></div>
        )}
        <div className="swk"><strong>This week</strong><div className="wkdots">{Array.from({ length: Math.max(goal, wkDone) }, (_, i) => <i key={i} className={i < wkDone ? 'on' : ''} />)}</div><small className="fine">{wkDone >= goal ? `Weekly goal reached: ${wkDone} of ${goal} sessions 🎉` : `${wkDone} of ${goal} sessions · ${goal - wkDone} to go`}</small></div>
        <div className="row tbtns">
          {onCool && <button className="btn" onClick={onCool}>▶ Cool down</button>}
          <button className="btn ghost" onClick={onShare}>Share card</button>
          <button className={'btn' + (onCool ? ' ghost' : '')} onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}

// Guided mobility: a get-ready countdown, then each stretch timed (both sides when needed), with beeps and a 3D demo.
function FlowPlayer({ title, rows, device, onClose, onDone }) {
  const steps = useMemo(() => flowSteps(rows), [rows]);
  const phases = useMemo(() => {
    const p = [];
    steps.forEach((s, i) => {
      p.push({ i, label: i === 0 ? 'Get ready' : 'Next up', d: 5, ready: true });
      if (s.sides) p.push({ i, label: 'Right side', d: s.d, work: true }, { i, label: 'Switch sides', d: 5, ready: true }, { i, label: 'Left side', d: s.d, work: true });
      else p.push({ i, label: s.what.startsWith('Hold') ? 'Hold' : 'Go', d: s.d, work: true });
    });
    return p;
  }, [steps]);
  const starts = useMemo(() => { const a = []; let t = 0; for (const p of phases) { a.push(t); t += p.d; } a.push(t); return a; }, [phases]);
  const total = starts[starts.length - 1];
  const [clk, setClk] = useState(() => ({ base: 0, from: Date.now(), at: null }));
  const [, tick] = useState(0);
  const fired = useRef(new Set());
  const doneRef = useRef(false);
  useEffect(() => { unlockAudio(); const id = setInterval(() => tick((n) => n + 1), 200); return () => clearInterval(id); }, []);
  useEffect(() => {
    let lock = null;
    if (device?.wake !== false) navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
    return () => { try { lock?.release(); } catch { /* none */ } };
  }, [device]);
  const paused = clk.at != null;
  const el = Math.min(total, clk.base + ((clk.at ?? Date.now()) - clk.from) / 1000);
  let pi = 0; while (pi < phases.length - 1 && el >= starts[pi + 1]) pi++;
  const ph = phases[pi], st = steps[ph.i];
  const inPh = el - starts[pi];
  const finished = el >= total;
  const ding = (strong) => {
    if (device?.vibrate !== false) { try { navigator.vibrate && navigator.vibrate(strong ? [250, 120, 250, 120, 400] : [150]); } catch { /* none */ } }
    if (device?.sound !== false) beep();
  };
  useEffect(() => {
    const f = fired.current;
    if (pi > 0 && !f.has(pi)) { f.add(pi); if (!finished) ding(false); }
    if (finished && !doneRef.current) { doneRef.current = true; ding(true); }
  });
  const seek = (t) => { fired.current = new Set(phases.map((_, k) => k).filter((k) => starts[k] <= t)); setClk((c) => ({ base: Math.max(0, Math.min(total, t)), from: Date.now(), at: c.at != null ? Date.now() : null })); };
  const toggle = () => setClk((c) => (c.at == null ? { ...c, at: Date.now() } : { base: c.base + (c.at - c.from) / 1000, from: Date.now(), at: null }));
  const stepStart = (i) => starts[phases.findIndex((p) => p.i === i)];
  const prev = () => { const s0 = stepStart(ph.i); seek(el - s0 > 3 ? s0 : stepStart(Math.max(0, ph.i - 1))); };
  const next = () => (ph.i + 1 < steps.length ? seek(stepStart(ph.i + 1)) : seek(total));
  const left = Math.max(0, Math.ceil(ph.d - inPh));
  const C = 2 * Math.PI * 88;
  const remain = Math.max(0, Math.ceil(total - el));
  const nextSt = steps[ph.i + 1];
  return (
    <div className="modal bottom">
      <div className="sheet flow" role="dialog" aria-modal="true" aria-label={title}>
        <div className="row between"><h2 className="sh">{title}</h2><button className="icon" onClick={onClose} aria-label="Close">×</button></div>
        {finished ? (
          <div className="flowdone">
            <b>✓</b><strong>{title} done</strong>
            <p className="fine">{steps.length} moves · about {flowMins(steps)} min. Nice work.</p>
            <div className="row tbtns"><button className="btn ghost" onClick={() => seek(0)}>Do it again</button><button className="btn" onClick={() => onDone(flowMins(steps))}>Save &amp; close</button></div>
          </div>
        ) : (
          <>
            <div className="flowdots" aria-hidden="true">{steps.map((_, k) => <i key={k} className={k < ph.i ? 'on' : k === ph.i ? 'cur' : ''} />)}</div>
            <div className="flowhead"><strong>{st.name}</strong><small className="fine">{st.what}{st.sides ? ' each side' : ''}{st.round ? ` · round ${st.round}` : ''} · {ph.i + 1} of {steps.length}</small></div>
            <MiniDemo name={st.name} note={st.note} playing={!paused} />
            <div className={'tring sm' + (ph.ready ? ' ready' : '')}>
              <svg viewBox="0 0 200 200" aria-hidden="true">
                <circle cx="100" cy="100" r="88" className="rtrack" />
                <circle cx="100" cy="100" r="88" className="rfill" strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(1, inPh / ph.d))} transform="rotate(-90 100 100)" />
              </svg>
              <div className="tnum" role="timer" aria-live="off"><span>{paused ? 'Paused' : ph.label}</span><b>{left < 60 ? left : `${Math.floor(left / 60)}:${pad(left % 60)}`}</b><small>{Math.floor(remain / 60)}:{pad(remain % 60)} left</small></div>
            </div>
            <p className="fine tc">{ph.ready ? (ph.label === 'Switch sides' ? 'Switch to the other side.' : `Get into position for ${st.name.toLowerCase()}.`) : nextSt ? `Next: ${nextSt.name}` : 'Last one. Breathe slowly.'}</p>
            <div className="row flowbtns">
              <button className="btn ghost" onClick={prev} aria-label="Previous move">⏮</button>
              <button className="btn" onClick={toggle}>{paused ? '▶ Resume' : '❚❚ Pause'}</button>
              <button className="btn ghost" onClick={() => seek(Math.max(starts[pi], el - 15))} aria-label="Add 15 seconds to this hold" disabled={ph.ready}>+15 s</button>
              <button className="btn ghost" onClick={next} aria-label="Next move">⏭</button>
            </div>
            <p className="fine tc">Ease in and breathe. A stretch should feel like a pull, never pain.</p>
          </>
        )}
      </div>
    </div>
  );
}

function PlateSheet({ ex, suggest, settings, setSettings, addWarmups, onClose }) {
  const [target, setTarget] = useState(suggest ? String(suggest) : '');
  const t = num(target) || 0;
  const db = isDB(ex.name);
  const bar = settings.bar ?? 20;
  const pl = !db && t ? platesFor(t, bar) : null;
  const wu = warmupsFor(t, ex);
  return (
    <Sheet title="Warm-up & plates" onClose={onClose}>
      <p className="fine">{ex.name}{db ? ' · weights are per dumbbell' : ''}</p>
      <label className="fld2"><span>Working weight</span><div><input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value.replace(',', '.'))} /><em>kg</em></div></label>
      {!db && (
        <>
          <div className="row" style={{ marginTop: 10 }}>
            <span className="fine">Bar</span>
            {[20, 15, 10, 0].map((b) => <button key={b} className={'pill xs' + (bar === b ? ' solid' : '')} onClick={() => setSettings((s) => { s.bar = b; })}>{b ? `${b} kg` : 'None'}</button>)}
          </div>
          {pl && (
            <div className="plates">
              <span className="fine">Each side</span>
              <div className="prow">{pl.plates.length ? pl.plates.map((p, i) => <i key={i} className={'pl p' + String(p).replace('.', '_')}>{p}</i>) : <span className="fine">Just the bar</span>}</div>
              {pl.left > 0 && <span className="fine warnt">{pl.left} kg can't be made with standard plates</span>}
            </div>
          )}
          {t > 0 && !pl && <p className="fine warnt">Lighter than the bar.</p>}
        </>
      )}
      <div className="wu">
        <strong>Warm-up sets</strong>
        {wu.length ? wu.map((s, i) => <div key={i} className="hrow"><span>Warm-up {i + 1}</span><b>{s.w} kg × {s.r}</b></div>) : <p className="fine">Enter a working weight of 8 kg or more.</p>}
      </div>
      <div className="row end">
        <button className="btn" disabled={!wu.length} onClick={() => { addWarmups(wu); onClose(); }}>Add warm-ups to this exercise</button>
      </div>
    </Sheet>
  );
}

function SwapSheet({ ex, settings, home, onPick, onClose }) {
  const m = muscleOf(ex.name, settings);
  const [custom, setCustom] = useState('');
  const [where, setWhere] = useState(home ? 'home' : 'gym');
  const me = libFind(ex.name);
  const okW = (x) => !where || canDo(x.name, equipFor(settings, where === 'home'));
  const notMe = (x) => slug(x.name) !== slug(ex.name);
  const byLvl = (a, b) => (LVN[a.lvl] ?? 1) - (LVN[b.lvl] ?? 1) || hasDemo(b.name) - hasDemo(a.name);
  const fam = me && me.fam != null ? LIB.filter((x) => x.fam === me.fam && notMe(x) && okW(x)).sort(byLvl) : [];
  const seen = new Set(fam.map((x) => x.name));
  const mus = [];
  for (const x of [...(SWAPS[m] || []).map(libFind).filter(Boolean), ...LIB.filter((y) => y.fam != null && autoMuscle(y.name) === m && hasDemo(y.name)).sort(byLvl)]) {
    if (seen.has(x.name) || !notMe(x) || !okW(x)) continue;
    seen.add(x.name); mus.push(x); if (mus.length >= 14) break;
  }
  const Opt = ({ x }) => <button className="swap" onClick={() => onPick(x.name)}><span>{x.name}</span><small className="fine">{x.lvl && <i className={'lvl l' + x.lvl}>{LEVEL[x.lvl]}</i>}{x.home ? 'Home' : 'Gym'}{hasDemo(x.name) ? ' · 3D' : ''}</small></button>;
  return (
    <Sheet title="Swap exercise" onClose={onClose}>
      <p className="fine">Swaps {ex.name} for today only. Machine busy, no equipment, or it doesn't feel right? Pick something close. Your physio's limits still apply.</p>
      <div className="lfilters">
        {[['gym', 'My gym'], ['home', 'At home'], ['', 'Anything']].map(([k, l]) => <button key={k} className={'pill xs' + (where === k ? ' solid' : '')} onClick={() => setWhere(k)}>{l}</button>)}
      </div>
      {fam.length > 0 && <><h4 className="swh">Same movement · {famOf(me)[1]}</h4><div className="swaps">{fam.map((x) => <Opt key={x.name} x={x} />)}</div></>}
      {mus.length > 0 && <><h4 className="swh">Same muscle · {m}</h4><div className="swaps">{mus.map((x) => <Opt key={x.name} x={x} />)}</div></>}
      {!fam.length && !mus.length && <p className="fine">Nothing matches your equipment list. Try Anything, or add equipment in Plan › My equipment.</p>}
      <form className="addex" onSubmit={(e) => { e.preventDefault(); if (custom.trim()) onPick(custom.trim()); }}>
        <input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Or type another exercise" aria-label="Other exercise" />
        <button className="btn" type="submit">Swap</button>
      </form>
    </Sheet>
  );
}

// Change the whole day's workout: new variations for every exercise, another day's plan, or back to the plan.
function ChangeSheet({ session, settings, pickDay, keepMain, setKeepMain, onShuffle, onDay, onReset, onSave, onClose }) {
  const changed = session.exercises.filter((e) => e.shufFrom || e.swappedFrom);
  const days = DAYS.filter((d) => d !== pickDay && settings.plan[d]?.ex?.some((e) => e.kind !== 'x'));
  const locked = session.exercises.some((e) => e.sets.some((x) => x.done));
  const canShuffle = session.exercises.some((e) => !e.wu && rotPool(e.shufFrom || e.swappedFrom || e.rot || e.name, settings).length > 1);
  return (
    <Sheet title={tx("Change today's workout")} onClose={onClose}>
      {canShuffle && <>
      <h4 className="swh">{tx('New exercises, same muscles')}</h4>
      <p className="fine">Every exercise switches to a close variation that works the same muscles, with the same sets and reps. Tap again for another mix.{locked ? ' Exercises you have already started stay as they are.' : ''}</p>
      <label className="chgkeep"><input type="checkbox" checked={keepMain} onChange={(e) => setKeepMain(e.target.checked)} /> Keep my first two main lifts</label>
      <button className="btn wide" onClick={onShuffle}>{tx('↻ Give me different exercises')}</button>
      <ol className="chglist">
        {session.exercises.filter((e) => !e.wu).map((e) => (
          <li key={e.k}><b>{e.name}</b>{(e.shufFrom || e.swappedFrom) && <small> instead of {e.shufFrom || e.swappedFrom}</small>}</li>
        ))}
      </ol>
      {changed.length > 0 && (
        <div className="row">
          <button className="btn ghost sm" onClick={onReset}>{tx('Back to my plan')}</button>
          <button className="btn ghost sm" onClick={onSave}>Use these every {tx(DAY_LABEL[pickDay])}</button>
        </div>
      )}
      </>}
      {days.length > 0 && <>
        <h4 className="swh">{tx('Do a different workout')}</h4>
        <div className="chgdays">
          {days.map((d) => (
            <button key={d} className="chgday" onClick={() => onDay(d)}>
              <b>{settings.plan[d].title}</b>
              <small>{tx(DAY_LABEL[d])} · {settings.plan[d].ex.length} exercises</small>
            </button>
          ))}
        </div>
      </>}
    </Sheet>
  );
}

function PainPicker({ label, value, onChange }) {
  return (
    <div className="pain">
      <div className="plbl"><span>{label}</span><b className={num(value) >= 6 ? 'pbad' : num(value) >= 3 ? 'pmid' : ''}>{value === '' ? '—' : `${value}/10`}</b></div>
      <div className="pscale" role="radiogroup" aria-label={label}>
        {Array.from({ length: 11 }, (_, k) => (
          <button key={k} role="radio" aria-checked={String(value) === String(k)}
            className={'pn' + (String(value) === String(k) ? ' on' : '') + (k >= 6 ? ' hi' : k >= 3 ? ' mid' : '')}
            onClick={() => onChange(String(value) === String(k) ? '' : String(k))}>{k}</button>
        ))}
      </div>
    </div>
  );
}

// Groups consecutive exercises that share a superset id: A1, A2, B1…
function supersetTags(exs) {
  const tags = {}; let letter = 0;
  for (let i = 0; i < exs.length; i++) {
    const id = exs[i].ss;
    if (!id) continue;
    if (i > 0 && exs[i - 1].ss === id) continue;
    let j = i; while (j + 1 < exs.length && exs[j + 1].ss === id) j++;
    if (j === i) continue;
    const L = String.fromCharCode(65 + letter++);
    for (let k = i; k <= j; k++) tags[k] = { label: `${L}${k - i + 1}`, last: k === j };
  }
  return tags;
}


// ── Readiness: a 2-tap sleep and energy check-in before training ──
const READY_FACES = ['😫', '😕', '😐', '🙂', '😄'];
const readyOf = (data, date) => data.daily?.[date]?.rd || null;
const readyScore = (rd) => (rd && rd.sl && rd.en ? (rd.sl + rd.en) / 2 : null);
// How strong each session was: best set per exercise against that exercise's last 3 sessions (1.00 = normal).
function sessionPerf(data) {
  const out = {}, hist = {};
  const ss = Object.values(data.sessions).filter((x) => (x.exercises || []).some((e) => e.sets.some((y) => y.done))).sort((a, b) => (a.date < b.date ? -1 : 1));
  for (const s of ss) {
    const rs = [];
    for (const ex of s.exercises) {
      if (ex.bw || (ex.unit && ex.unit !== 'reps')) continue;
      const b = bestOf(ex.sets.filter((x) => x.done)); if (!b) continue;
      const h = (hist[slug(ex.name)] ||= []);
      if (h.length >= 2) { const ref = h.slice(-3).sort((a, c) => a - c)[Math.floor(Math.min(3, h.length) / 2)]; rs.push(b / ref); }
      h.push(b);
    }
    if (rs.length) out[s.date] = rs.reduce((a, b) => a + b, 0) / rs.length;
  }
  return out;
}
function readinessInsights(data) {
  const perf = sessionPerf(data);
  const rows = Object.entries(perf).map(([d, p]) => ({ d, p, r: readyScore(readyOf(data, d)), sl: readyOf(data, d)?.sl })).filter((x) => x.r != null);
  const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b.p, 0) / xs.length : null);
  const lo = rows.filter((x) => x.r <= 2.5), hi = rows.filter((x) => x.r >= 3.5);
  const goodSleep = rows.filter((x) => x.sl >= 4), badSleep = rows.filter((x) => x.sl <= 2);
  const wd = {}; for (const [d, p] of Object.entries(perf)) (wd[new Date(d + 'T12:00').getDay()] ||= []).push({ p });
  const days = Object.entries(wd).filter(([, xs]) => xs.length >= 3).map(([k, xs]) => ({ k: +k, p: avg(xs), n: xs.length })).sort((a, b) => b.p - a.p);
  return { n: rows.length, lo: lo.length >= 2 ? avg(lo) : null, hi: hi.length >= 2 ? avg(hi) : null, goodSleep: goodSleep.length >= 2 ? avg(goodSleep) : null, badSleep: badSleep.length >= 2 ? avg(badSleep) : null, bestDay: days[0] || null, worstDay: days.length > 1 ? days[days.length - 1] : null, rows };
}
// Rough nights: 2 or more of the last 3 nights rated 1–2.
function roughNights(data, date) { let n = 0; for (let i = 0; i < 3; i++) { const r = readyOf(data, addDays(date, -i)); if (r?.sl && r.sl <= 2) n++; } return n; }

function ReadyCheck({ data, date, saveDaily, onLighter, lighter }) {
  const rd = readyOf(data, date) || {};
  const [open, setOpen] = useState(!(rd.sl && rd.en));
  const set = (k, v) => { const d = data.daily?.[date] || {}; const nrd = { ...rd, [k]: v }; saveDaily(date, { ...d, date, rd: nrd }); if (nrd.sl && nrd.en) setOpen(false); };
  const score = readyScore(rd); const rough = roughNights(data, date);
  if (!open && score != null) return (
    <div className="card readyc done">
      <div className="row between"><span>{tx('Sleep')} {READY_FACES[rd.sl - 1]} · {tx('Energy')} {READY_FACES[rd.en - 1]}</span><button className="linkb" onClick={() => setOpen(true)}>{tx('Change')}</button></div>
      {(score <= 2 || rough >= 2) && (
        <div className="readywarn">
          <p>{rough >= 2 ? 'Rough sleep lately. ' : 'Low energy today. '}Train, but keep the weights at last week’s and stop 2 reps before failure.</p>
          {!lighter && <button className="btn sm ghost" onClick={onLighter}>{tx('Make today lighter')}</button>}
        </div>
      )}
    </div>
  );
  return (
    <div className="card readyc">
      <strong>{tx('How are you today?')}</strong>
      {[['sl', 'Sleep last night'], ['en', 'Energy right now']].map(([k, l]) => (
        <div key={k} className="readyrow" role="radiogroup" aria-label={l}>
          <span className="fine">{tx(l)}</span>
          <div>{READY_FACES.map((f, i) => <button key={i} role="radio" aria-checked={rd[k] === i + 1} aria-label={`${l} ${i + 1} of 5`} className={rd[k] === i + 1 ? 'on' : ''} onClick={() => set(k, i + 1)}>{f}</button>)}</div>
        </div>
      ))}
    </div>
  );
}

function Readiness({ data }) {
  const ins = useMemo(() => readinessInsights(data), [data]);
  const pct = (x) => (x == null ? null : Math.round((x - 1) * 100));
  const fmt = (x) => { const p = pct(x); return p == null ? '—' : `${p > 0 ? '+' : ''}${p}%`; };
  const WD = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
  const last14 = Array.from({ length: 14 }, (_, i) => addDays(today(), i - 13)).map((d) => ({ d, rd: readyOf(data, d) }));
  return (
    <div className="card">
      <h2>{tx('Readiness')}</h2>
      <p className="fine">Your 2-tap check-in before each workout (sleep and energy), compared with how strong that session was against your recent best sets.</p>
      <div className="readystrip" aria-label="Last 14 days">{last14.map(({ d, rd }) => <span key={d} title={`${d}: sleep ${rd?.sl || '–'}, energy ${rd?.en || '–'}`} className={'rs' + (rd ? ' r' + Math.round(readyScore(rd) || 0) : '')}>{rd ? READY_FACES[Math.round(readyScore(rd)) - 1] : '·'}</span>)}</div>
      {ins.n < 6 ? <p className="fine">{ins.n} of 6 check-ins with a logged workout so far. After 6, this shows how much sleep and energy change your lifts.</p> : (
        <div className="readyins">
          <div><b>{fmt(ins.hi)}</b><span>strength on good days (4–5)</span></div>
          <div><b>{fmt(ins.lo)}</b><span>on low days (1–2)</span></div>
          {ins.goodSleep != null && ins.badSleep != null && <div><b>{Math.round((ins.goodSleep - ins.badSleep) * 100)}%</b><span>stronger after a good night than a bad one</span></div>}
          {ins.bestDay && <div><b>{tx(WD[ins.bestDay.k])}</b><span>your strongest day ({fmt(ins.bestDay.p)})</span></div>}
        </div>
      )}
    </div>
  );
}

// ── Rep sensor (ESP32 + MPU6050, optional EMG) ──
const useSensor = () => useSyncExternalStore(SENSOR.subscribe, SENSOR.getSnapshot);
const EMG_MUSCLES = ['Biceps', 'Triceps', 'Chest', 'Front delts', 'Side delts', 'Lats', 'Upper back', 'Quads', 'Hamstrings', 'Glutes', 'Calves', 'Core', 'Forearms'];
function SensorSetup() {
  const sn = useSensor(); const c = sn.cfg; const mvc = c.mvc[c.muscle];
  const left = sn.calib ? Math.max(0, Math.ceil((sn.calib.until - performance.now()) / 1000)) : 0;
  const [, tick] = useState(0); useEffect(() => { if (!sn.calib) return undefined; const t = setInterval(() => tick((x) => x + 1), 250); return () => clearInterval(t); }, [sn.calib]);
  return (
    <div className="card sensorc">
      <h2>{tx('Rep sensor')}</h2>
      <p className="fine">An ESP32 with an MPU6050 on your wrist or the bar counts reps, measures bar speed and range of motion, and tells you when reps slow down enough to stop. Add an EMG muscle sensor to see how hard a muscle is working.</p>
      <div className="row gap wrap">
        {sn.status === 'on' ? <><span className="pill on">● {sn.name}{sn.rate ? ` · ${sn.rate}/s` : ''}</span><button className="btn sm ghost" onClick={SENSOR.disconnect}>{tx('Disconnect')}</button></>
          : <><button className="btn sm" disabled={sn.status === 'connecting' || !SENSOR.supported()} onClick={() => SENSOR.connect()}>{sn.status === 'connecting' ? tx('Connecting…') : sn.status === 'lost' ? tx('Reconnect') : tx('Connect sensor')}</button>
            <button className="btn sm ghost" onClick={SENSOR.connectDemo}>{tx('Try the demo sensor')}</button></>}
      </div>
      {!SENSOR.supported() && <p className="fine">This browser has no Bluetooth (the Android app's built-in browser doesn't either). Open replog.heyyyyy.in in Chrome to connect the sensor.</p>}
      {sn.status === 'lost' && <p className="fine warnt">Sensor disconnected. Check its power, then reconnect.</p>}
      {sn.error && <p className="fine warnt">{sn.error}</p>}
      <div className="lookrow"><span className="fine">{tx('Muscle sensor (EMG)')}</span>
        <div className="chips" role="radiogroup" aria-label="EMG output">{[['off', 'None'], ['env', 'Envelope output'], ['raw', 'Raw output']].map(([k, l]) => <button key={k} role="radio" aria-checked={c.emgMode === k} className={'pill xs' + (c.emgMode === k ? ' on' : '')} onClick={() => SENSOR.setCfg({ emgMode: k })}>{tx(l)}</button>)}</div>
      </div>
      {c.emgMode !== 'off' && (
        <>
          <div className="lookrow"><span className="fine">{tx('Electrodes on')}</span>
            <select value={c.muscle} onChange={(e) => SENSOR.setCfg({ muscle: e.target.value })} aria-label="Muscle the electrodes are on">{EMG_MUSCLES.map((m) => <option key={m}>{m}</option>)}</select>
          </div>
          <div className="row gap wrap" style={{ marginTop: 8 }}>
            <button className="btn sm ghost" disabled={sn.status !== 'on' || !!sn.calib} onClick={() => SENSOR.calibrate(5)}>{sn.calib ? `Squeeze hard… ${left}` : tx('Set my 100%')}</button>
            <span className="fine">{mvc ? `${c.muscle}: 100% is set. Redo it whenever you move the electrodes.` : 'Tense the muscle as hard as you can for 5 seconds; that becomes 100%.'}</span>
          </div>
          {sn.status === 'on' && <div className="emgbar" aria-label="Muscle activation now"><i style={{ width: `${Math.min(100, sn.live.emgPct ?? Math.min(100, sn.live.emg / 20))}%` }} /><span>{sn.live.emgPct != null ? `${Math.round(sn.live.emgPct)}%` : 'live signal'}</span></div>}
        </>
      )}
      <label className="sautolog"><input type="checkbox" checked={!!c.autoLog} onChange={(e) => SENSOR.setCfg({ autoLog: e.target.checked })} /> <span>{tx('Log the set by itself when I rest for 8 seconds')}</span></label>
      <details className="howto">
        <summary>{tx('Build the sensor')}</summary>
        <ol>
          <li><b>Parts:</b> ESP32 dev board, MPU6050 module, jumper wires, a USB power bank (or a 3.7 V LiPo with a charger board), a wrist strap or Velcro. For muscle activation: a MyoWare 2.0 or another EMG muscle sensor module and gel electrodes.</li>
          <li><b>Wire the MPU6050:</b> VCC → 3V3, GND → GND, SDA → GPIO 21, SCL → GPIO 22.</li>
          <li><b>Wire the EMG sensor:</b> + → 3V3, − → GND, signal → GPIO 34. On a MyoWare 2.0 use ENV and pick "Envelope output" above, or RAW and pick "Raw output".</li>
          <li><b>Flash it:</b> in the Arduino IDE install the "esp32" boards by Espressif, open <a href="/replog-sensor.ino" download>replog-sensor.ino</a>, pick "ESP32 Dev Module" and upload. The blue LED lights when Rep Log connects.</li>
          <li><b>Wear it:</b> strap it to your wrist (or tape it to the bar) so it doesn't wobble. Rep counting works for any up-and-down movement.</li>
          <li><b>EMG electrodes:</b> two along the middle of the muscle, in line with the fibres, a reference on bone nearby (elbow or knee). Shave and wipe the skin first.</li>
        </ol>
        <p className="fine warnt">Safety: run the EMG sensor only from a battery or power bank, never while the board is plugged into a wall charger or a laptop on mains power.</p>
      </details>
    </div>
  );
}

// Live panel during a workout: reps, speed, speed loss, range and activation for the next set.
function SensorBar({ nextUp, onLog }) {
  const sn = useSensor();
  useEffect(() => { if (nextUp) SENSOR.setExercise(nextUp.ex.name); }, [nextUp?.ex.name]); // eslint-disable-line react-hooks/exhaustive-deps
  const sum = sn.reps.length ? SENSOR.summary() : null;
  const logged = useRef(0);
  useEffect(() => { // auto-log after 8 s of rest
    if (!sn.cfg.autoLog || !sum || sum.reps < 2 || !sn.resting || logged.current === sn.ver) return;
    logged.current = sn.ver; onLog(sum); SENSOR.resetSet();
  }, [sn.resting]); // eslint-disable-line react-hooks/exhaustive-deps
  if (sn.status !== 'on' || !nextUp) return null;
  const last = sn.reps[sn.reps.length - 1];
  const stop = sum && sum.reps >= 3 && sum.loss >= 25;
  return (
    <div className={'card sensorbar' + (stop ? ' stop' : '')} aria-live="polite">
      <div className="row between"><span className="fine">{sn.demo ? 'Demo sensor' : 'Sensor'} · {nextUp.ex.name} · set {nextUp.n} of {nextUp.of}</span><span className={'sbphase ' + sn.live.phase}>{sn.live.phase === 'up' ? '▲' : sn.live.phase === 'down' ? '▼' : '■'}</span></div>
      <div className="sbnums">
        <div><b>{sn.reps.length}</b><span>reps</span></div>
        <div><b>{last ? last.mcv.toFixed(2) : '–'}</b><span>m/s last rep</span></div>
        <div><b className={stop ? 'warnt' : ''}>{sum ? `−${sum.loss}%` : '–'}</b><span>speed loss</span></div>
        <div><b>{last ? Math.round(last.rom) : '–'}</b><span>cm range</span></div>
        {sn.cfg.emgMode !== 'off' && <div><b>{sn.live.emgPct != null ? Math.round(sn.live.emgPct) + '%' : '–'}</b><span>{sn.cfg.muscle.toLowerCase()}</span></div>}
      </div>
      {stop && <p className="sbstop">Reps have slowed {sum.loss}%: one or two more at most, then rack it.</p>}
      <div className="row gap">
        <button className="btn sm" disabled={!sum} onClick={() => { onLog(sum); SENSOR.resetSet(); }}>{sum ? `${tx('Log')} ${sum.reps} ${tx('reps')}` : tx('Waiting for reps…')}</button>
        <button className="btn sm ghost" disabled={!sn.reps.length} onClick={SENSOR.resetSet}>{tx('Reset')}</button>
      </div>
    </div>
  );
}

function SensorSets({ data }) {
  const rows = Object.values(data.sessions).flatMap((s) => (s.exercises || []).flatMap((e) => e.sets.filter((x) => x.done && x.vbt).map((x) => ({ date: s.date, name: e.name, w: x.w, ...x.vbt })))).sort((a, b) => (a.date < b.date ? 1 : -1));
  return (
    <div className="card">
      <h2>{tx('Sensor sets')}</h2>
      {!rows.length ? <p className="fine">No sets logged with the rep sensor yet. Connect it in Plan › Settings (or try the demo sensor), then log sets from the sensor panel on the Workout tab.</p> : (
        <table className="sset"><thead><tr><th>Date</th><th>Exercise</th><th>kg × reps</th><th>m/s</th><th>Loss</th><th>Range</th><th>Muscle</th></tr></thead>
          <tbody>{rows.slice(0, 60).map((r, i) => <tr key={i}><td>{r.date.slice(5)}</td><td>{r.name}</td><td>{r.w || 0} × {r.reps}</td><td>{r.mcv ?? '–'}</td><td>{r.loss != null ? `−${r.loss}%` : '–'}</td><td>{r.rom ? `${Math.round(r.rom)} cm` : '–'}</td><td>{r.emg != null ? `${r.emg}%` : '–'}</td></tr>)}</tbody>
        </table>
      )}
    </div>
  );
}

function Today({ data, index, saveDaily, date, setDate, updateSession, deleteSession, startRest, stopRest, setAsk, setSettings, showToast, banners, device, resting }) {
  const { settings, sessions } = data;
  const existing = sessions[date];
  const [pickDay, setPickDay] = useState(existing?.day || dayOf(date));
  useEffect(() => { setPickDay(sessions[date]?.day || dayOf(date)); }, [date]); // eslint-disable-line react-hooks/exhaustive-deps
  const session = existing || newSession(date, settings, pickDay);
  const st = sessionStats(session);
  const wk = weekNo(settings.startDate || date, date);
  const blk = session.block ? { ...(blockOn(settings, date) || {}), p: session.block, week: blockOn(settings, date)?.week || 1, of: blockOn(settings, date)?.of || 1 } : null;
  const deload = session.deload ?? isDeload(settings, date);
  const [sheet, setSheet] = useState(null);
  const [demoName, setDemoName] = useState(null);
  const [missSeen, setMissSeen] = useState(() => loadJSON(MISS_KEY, []));
  const lastAt = Math.max(0, ...session.exercises.flatMap((e) => e.sets.map((s) => (s.done && s.at) || 0)));
  const finished = !!session.finishedAt;
  const live = !finished && date === today() && session.startedAt && Date.now() - lastAt < 2 * 3600e3;
  useWakeLock(!!live && device.wake !== false);
  const prs = useMemo(() => session.exercises.flatMap((ex) => {
    if (ex.unit !== 'reps' || ex.bw) return [];
    const now = bestOf(doneSets(ex));
    if (!now) return [];
    const prev = bestBefore(index, ex.name, date);
    return prev && now > prev + 0.05 ? [{ name: ex.name, now: r1(now), gain: r1(now - prev) }] : [];
  }), [session, index, date]);

  const up = (fn) => updateSession(date, (s) => {
    fn(s);
    if (!s.startedAt && s.exercises.some((e) => e.sets.some((x) => x.done))) s.startedAt = Date.now();
    return s;
  }, false, pickDay);
  const withUndo = (msg, fn) => {
    const snap = clone(session); const had = !!existing;
    up(fn);
    showToast({ msg, undo: () => (had ? updateSession(date, () => clone(snap), true) : deleteSession(date)) });
  };

  const finish = () => {
    const open = st.total - st.sets;
    const go = () => { up((s) => { s.finishedAt = Date.now(); }); stopRest(); window.scrollTo({ top: 0, behavior: 'smooth' }); setSum(true); };
    if (open > 0) setAsk({ msg: `${open} set${open > 1 ? 's are' : ' is'} not ticked. Finish the workout anyway?`, okLabel: 'Finish', safe: true, ok: go });
    else go();
  };

  const warmTip = (() => {
    if (finished || session.noWarm || settings.autoWarm === false || !session.exercises.length) return null;
    if (session.exercises.some((e) => e.sets.some((x) => x.done)) || session.exercises.some((e) => e.wu || autoMuscle(e.name) === 'Mobility')) return null;
    return warmFor(session.exercises, settings);
  })();
  const [flow, setFlow] = useState(null);
  const [sum, setSum] = useState(false);
  const isToday = date === today();
  const rec = useMemo(() => (isToday ? recoveryOf(sessions, settings) : null), [sessions, settings, isToday]);
  const anyDone = session.exercises.some((e) => e.sets.some((x) => x.done));
  const soreTip = (() => {
    if (!rec || finished || anyDone || session.noSore) return null;
    const ms = [...new Set(session.exercises.map((e) => muscleOf(e.name, settings)))].filter((m) => rec[m]?.st === 'low');
    return ms.length ? ms.sort((a, b) => rec[a].pct - rec[b].pct) : null;
  })();
  const dayLog = data.daily?.[date] || {};
  const chk = session.check || {};
  const showCheck = isToday && !finished && !anyDone && session.exercises.length > 0 && !chk.ok;
  const ready = showCheck ? readinessOf({
    rec,
    muscles: [...new Set(session.exercises.map((e) => muscleOf(e.name, settings)))].filter((m) => !NOT_SETS.includes(m)),
    sleep: num(dayLog.sleep) ?? chk.sleep ?? null,
    energy: num(dayLog.energy) ?? chk.energy ?? null,
    pain: settings.trackPain !== false && session.painBefore !== '' && session.painBefore != null ? num(session.painBefore) : null,
  }) : null;
  const needSleep = showCheck && num(dayLog.sleep) == null && chk.sleep == null;
  const needEnergy = showCheck && num(dayLog.energy) == null && chk.energy == null;
  const postureDue = isToday && (settings.posture?.issues || []).length > 0 && settings.posture.daily !== false && !(session.mob || []).some((x) => x.id === 'posture') && !session.noPosture && (!anyDone || finished);
  const painOn = session.exercises.length > 0 && settings.trackPain !== false && !anyDone;
  const showPrep = !finished && (ready || warmTip || postureDue || painOn);
  const [prepOpen, setPrepOpen] = useState(() => !!(ready && ready.verdict !== 'go'));
  const makeLighter = () => withUndo('Made today lighter', (s) => {
    s.light = 1; s.check = { ...(s.check || {}), ok: 1 };
    for (const e of s.exercises) if (e.sets.length > 2 && !e.sets.some((x) => x.done)) e.sets.pop();
  });
  const coolMs = (() => {
    const c = {};
    for (const e of session.exercises) { const m = muscleOf(e.name, settings); if (NOT_SETS.includes(m)) continue; const n = e.sets.filter((x) => x.done && x.t !== 'w').length; if (n) c[m] = (c[m] || 0) + n; }
    return Object.keys(c).sort((a, b) => c[b] - c[a]);
  })();
  const coolTip = finished && coolMs.length && !(session.mob || []).some((x) => x.id === 'cool') && !session.noCool ? coolMs : null;
  const startCool = () => setFlow({ id: 'cool', title: 'Cool-down stretch', rows: cooldownFor(coolMs) });
  const startRoutine = (r) => setFlow({ id: r.id, title: r.name, rows: routineEx(r) });
  const swapTo = (i, name) => {
    const x = libFind(name);
    up((s) => { const e = s.exercises[i]; e.swappedFrom = e.swappedFrom || e.name; e.name = x?.name || name; if (x) { e.lo = x.lo; e.hi = x.hi; e.unit = x.unit || 'reps'; e.bw = !!x.bw; e.kind = x.kind || e.kind; } e.sets.forEach((st) => { if (!st.done) { st.w = ''; st.r = ''; } }); });
    showToast({ msg: `Swapped to ${x?.name || name} for today` });
  };
  const ladderFor = (ex, i) => {
    if (finished || ex.sets.some((x) => x.done) || !readyToLevelUp(index, ex, date)) return null;
    const to = ladderNext(ex.name, equipFor(settings, !!session.home)); if (!to) return null;
    return {
      to, tryToday: () => swapTo(i, to.name),
      watch: () => setDemoName(to.name),
      toPlan: () => {
        setSettings((st) => { for (const d of DAYS) for (const e of st.plan[d]?.ex || []) if (slug(e.name) === slug(ex.name)) Object.assign(e, { name: to.name, lo: to.lo, hi: to.hi, unit: to.unit || 'reps', bw: !!to.bw }); });
        swapTo(i, to.name); showToast({ msg: `${to.name} replaces ${ex.name} in your plan` });
      },
    };
  };
  const swappable = session.exercises.some((ex) => !ex.sets.some((x) => x.done) && (session.home ? ex.homeFrom : homeVersion(ex, settings)));
  const addRoutine = (r) => {
    const have = new Set(session.exercises.map((e) => slug(e.name)));
    const add = routineEx(r).filter((e) => !have.has(slug(e.name)));
    if (!add.length) { showToast({ msg: `${r.name} is already in today's list` }); return; }
    const warm = WARM_IDS.includes(r.id);
    up((s2) => {
      const rows = add.map(({ sets, ...e }) => ({ ...e, k: rid(), ...(warm ? { wu: 1 } : {}), sets: Array.from({ length: sets }, () => blankSet()) }));
      if (warm) s2.exercises.unshift(...rows); else s2.exercises.push(...rows);
      if (!s2.exercises.length) return;
    });
    showToast({ msg: `${r.name} added · ${add.length} exercise${add.length > 1 ? 's' : ''}${warm ? ' at the top' : ''}` });
  };
  const toggleHome = () => {
    const goHome = !session.home;
    up((s2) => {
      s2.home = goHome;
      s2.exercises = s2.exercises.map((ex) => {
        if (ex.sets.some((x) => x.done)) return ex;
        if (goHome) {
          const h = homeVersion(ex, settings);
          if (!h) return ex;
          return { ...ex, k: rid(), name: h.name, lo: h.lo, hi: h.hi, kind: h.kind, unit: h.unit, bw: true, note: h.note, homeFrom: ex.name, sets: ex.sets.map(() => blankSet()) };
        }
        if (!ex.homeFrom) return ex;
        const src = (settings.plan[pickDay]?.ex || []).find((e) => e.name === ex.homeFrom) || libFind(ex.homeFrom) || { lo: 8, hi: 12, kind: 'i', unit: 'reps', bw: false, note: '' };
        const { homeFrom, ...rest } = ex; // eslint-disable-line no-unused-vars
        return { ...rest, k: rid(), name: ex.homeFrom, lo: src.lo, hi: src.hi, kind: src.kind, unit: src.unit, bw: !!src.bw, note: src.note || '', sets: ex.sets.map(() => blankSet()) };
      });
    });
    showToast({ msg: goHome ? 'Switched to bodyweight versions for home' : 'Back to the gym exercises' });
  };

  const [keepMain, setKeepMain] = useState(false);
  const shuffleAll = () => {
    const used = new Set(session.exercises.map((e) => slug(e.name)));
    let n = 0;
    const next = clone(session);
    next.exercises.forEach((e, i) => {
      if (e.wu || e.sets.some((x) => x.done) || (keepMain && e.kind === 'c' && i < 2)) return;
      const base = e.shufFrom || e.swappedFrom || e.rot || e.name;
      const pool = rotPool(base, settings);
      if (pool.length < 2) return;
      const at = Math.max(0, pool.findIndex((x) => slug(x) === slug(e.name)));
      for (let j = 1; j < pool.length; j++) {
        const cand = pool[(at + j) % pool.length];
        if (slug(cand) !== slug(e.name) && used.has(slug(cand))) continue;
        if (slug(cand) === slug(e.name)) break;
        const x = libFind(cand);
        used.delete(slug(e.name)); used.add(slug(cand));
        const back = slug(cand) === slug(base);
        Object.assign(e, { name: x?.name || cand, ...(x ? { lo: x.lo ?? e.lo, hi: x.hi ?? e.hi, unit: x.unit || 'reps', bw: !!x.bw, kind: x.kind || e.kind, note: x.note || '' } : {}) });
        if (back) { delete e.shufFrom; delete e.swappedFrom; } else e.shufFrom = base;
        e.sets.forEach((st) => { if (!st.done) { st.w = ''; st.r = ''; } });
        n++;
        break;
      }
    });
    if (!n) { showToast({ msg: 'No close variations left for these exercises with your equipment' }); return; }
    withUndo(`Changed ${n} exercise${n > 1 ? 's' : ''} for today`, (s) => { s.exercises = next.exercises; });
  };
  const resetToPlan = () => {
    const go = () => { updateSession(date, () => newSession(date, settings, pickDay), true); showToast({ msg: 'Back to your plan for today' }); };
    if (anyDone) setAsk({ msg: 'Go back to your planned exercises? Sets you have ticked today will be cleared.', okLabel: 'Reset', ok: go });
    else go();
  };
  const saveToPlan = () => setAsk({
    msg: `Use today's exercises for every ${tx(DAY_LABEL[pickDay])} from now on? Past workouts stay as they were.`, okLabel: 'Save to plan', safe: true,
    ok: () => {
      setSettings((st) => {
        const pl = st.plan[pickDay]; if (!pl) return;
        const old = pl.ex;
        pl.ex = session.exercises.filter((e) => !e.wu).map((e) => {
          const o = old.find((x) => slug(x.name) === slug(e.shufFrom || e.swappedFrom || e.rot || e.name)) || {};
          return { ...o, k: o.k || rid(), name: e.name, sets: o.sets || e.sets.length, lo: e.lo, hi: e.hi, kind: e.kind, unit: e.unit || 'reps', bw: !!e.bw, note: e.note || '', ...(e.rest != null ? { rest: e.rest } : {}) };
        });
      });
      up((s) => { s.exercises.forEach((e) => { delete e.shufFrom; delete e.swappedFrom; }); });
      showToast({ msg: `Saved to your ${tx(DAY_LABEL[pickDay])} plan` });
    },
  });

  const switchDay = (d) => {
    if (!existing) { setPickDay(d); return; }
    const go = () => { updateSession(date, () => newSession(date, settings, d), true); setPickDay(d); };
    if (sessionStats(existing).sets > 0) setAsk({ msg: `Replace this session with ${tx(DAY_LABEL[d])} · ${settings.plan[d].title}? Sets you've ticked here will be cleared.`, okLabel: 'Replace', ok: go });
    else go();
  };

  // Missed a planned day in the last 3 days? Offer to do it today.
  const missed = useMemo(() => {
    if (date !== today() || existing?.startedAt) return null;
    for (let k = 1; k <= 3; k++) {
      const d = addDays(date, -k);
      const pd = dayOf(d);
      const plan = settings.plan[pd];
      if (!plan?.ex.length) continue;
      if (plan.ex.every((e) => e.kind === 'x')) continue;
      const s = sessions[d];
      if (s && sessionStats(s).sets > 0) return null;
      if (missSeen.includes(d)) return null;
      if (settings.startDate && d < settings.startDate) return null;
      if (pickDay === pd) return null;
      return { date: d, day: pd, title: plan.title };
    }
    return null;
  }, [date, existing, settings, sessions, missSeen, pickDay]);
  const dismissMissed = () => { const v = [...missSeen, missed.date].slice(-20); setMissSeen(v); saveJSON(MISS_KEY, v); };

  const ssTags = supersetTags(session.exercises);
  const prevSess = useMemo(() => lastSameTitle(sessions, date, session.title), [sessions, date, session.title]);
  const flare = num(session.painAfter) != null && num(session.painBefore) != null && num(session.painAfter) - num(session.painBefore) >= 2;
  const sheetEx = sheet ? session.exercises[sheet.i] : null;

  // The next set to do: first unticked working set, in order. Drives the highlight and the Up next bar.
  const nextUp = (() => {
    if (finished) return null;
    for (let i = 0; i < session.exercises.length; i++) {
      const ex = session.exercises[i];
      const si = ex.sets.findIndex((x) => !x.done && x.t !== 'w');
      if (si >= 0) return { i, si, ex, n: ex.sets.slice(0, si + 1).filter((x) => x.t !== 'w').length, of: ex.sets.filter((x) => x.t !== 'w').length };
    }
    return null;
  })();
  const nextInfo = (() => {
    if (!nextUp) return null;
    const { ex, si } = nextUp;
    const last = lastBefore(index, ex.name, date);
    const h = progression(ex, last, session.phase, deload);
    const ls = lastSetFor(ex, last, si);
    const T = ls ? setTarget(ex, h, ls, deload) : null;
    const st = ex.sets[si];
    const w = st.w !== '' ? st.w : T?.w ?? h.next ?? ls?.w ?? '';
    const r = st.r !== '' ? st.r : T?.r ?? ls?.r ?? ex.hi;
    return { last, h, ls, w, r, up: !!T?.up };
  })();
  const logNext = () => {
    if (!nextUp || !nextInfo) return;
    const { i, si, ex } = nextUp;
    unlockAudio();
    const fill = fillForSet(ex, ex.sets[si], nextInfo.ls, nextInfo.h, deload, isUni(ex, settings));
    up((s2) => { Object.assign(s2.exercises[i].sets[si], fill); });
    onTicked(i, fill);
  };
  const onTicked = (i, vals) => {
    const ex = session.exercises[i];
    if (device?.vibrate !== false) { try { navigator.vibrate && navigator.vibrate(18); } catch { /* none */ } }
    const tag = ssTags[i];
    // Live PR check against everything logged before today and earlier sets today.
    if (ex.unit === 'reps' && !ex.bw && vals.t !== 'w') {
      const e = e1rm(num(vals.w) || 0, num(vals.r) || 0);
      const prev = bestBefore(index, ex.name, date);
      const todayBest = bestOf(doneSets(ex));
      if (prev > 0 && e > prev + 0.05 && e > todayBest + 0.05) {
        showToast({ msg: `New best · ${ex.name} · e1RM ${r1(e)} kg (+${r1(e - prev)})`, kind: 'pr' });
        setBurst({ k: Date.now(), name: ex.name, val: `${num(vals.w)} kg × ${num(vals.r)}`, sub: `Estimated max ${r1(e)} kg · +${r1(e - prev)} kg` });
        try { navigator.vibrate && navigator.vibrate([60, 40, 60, 40, 120]); } catch { /* none */ }
      } else {
        // Rep-range best: heaviest weight ever for this many reps (or more).
        const w = num(vals.w) || 0, n = num(vals.r) || 0;
        const hist = (index[slug(ex.name)] || []).filter((r) => r.date < date);
        if (w && n && hist.length) {
          const t = [...REP_TARGETS].reverse().find((k) => n >= k);
          const prevW = Math.max(0, ...hist.flatMap((r) => r.sets).filter((x) => (num(x.r) || 0) >= t).map((x) => num(x.w) || 0));
          const todayW = Math.max(0, ...doneSets(ex).filter((x) => (num(x.r) || 0) >= t).map((x) => num(x.w) || 0));
          if (t && w > prevW && w > todayW && prevW > 0) {
            showToast({ msg: `New ${t}-rep best · ${ex.name} · ${w} kg (was ${prevW})`, kind: 'pr' });
            setBurst({ k: Date.now(), name: ex.name, val: `${w} kg × ${n}`, sub: `Best for ${t}+ reps · was ${prevW} kg` });
          }
        }
      }
    }
    if (tag && !tag.last) return; // supersets: rest only after the last exercise in the pair
    unlockAudio();
    const rs = restFor(ex, settings);
    if (rs > 0) startRest(rs, tag ? session.exercises[i - (Number(tag.label.slice(1)) - 1)]?.name : ex.name);
  };

  const weekRing = useMemo(() => {
    const ws = weekStart(date), we = addDays(ws, 6);
    const plan = DAYS.filter((d) => (settings.plan[d]?.ex || []).some((e) => e.kind !== 'x')).length;
    if (!plan) return null;
    const done = Object.values(sessions).filter((x) => x.date >= ws && x.date <= we && x.exercises?.some((e) => e.sets.some((y) => y.done))).length;
    return { done, plan };
  }, [sessions, settings.plan, date]);
  const card = (ex, i, curOverride) => (
        <ExerciseCard key={ex.k} ex={ex} idx={i} count={session.exercises.length} cur={curOverride ?? (nextUp && nextUp.i === i ? nextUp.si : -1)}
          last={lastBefore(index, ex.name, date)} phase={session.phase} deload={deload}
          settings={settings} setSettings={setSettings} ss={ssTags[i]}
          update={(fn) => up((s) => fn(s.exercises[i]))}
          onTicked={(vals) => onTicked(i, vals)}
          removeSet={() => withUndo('Set removed', (s) => { s.exercises[i].sets.pop(); })}
          remove={() => withUndo(`${ex.name} removed`, (s) => { s.exercises.splice(i, 1); })}
          move={(d) => up((s) => { const [x] = s.exercises.splice(i, 1); s.exercises.splice(i + d, 0, x); })}
          toggleSS={() => up((s) => {
            const a = s.exercises[i], b = s.exercises[i + 1];
            if (ssTags[i]) { const id = a.ss; s.exercises.forEach((e) => { if (e.ss === id) delete e.ss; }); return; }
            if (!b) return;
            const id = b.ss || a.ss || rid(); a.ss = id; b.ss = id;
          })}
          openSheet={(type) => setSheet({ type, i })}
          openTimer={(si) => { unlockAudio(); setSheet({ type: 'timer', i, si }); }}
          history={() => setSheet({ type: 'hist', i })}
          ladder={ladderFor(ex, i)}
          fillLast={() => {
            const lb = lastBefore(index, ex.name, date);
            if (!lb) return;
            up((s) => {
              let w = 0;
              s.exercises[i].sets.forEach((x) => {
                if (x.t === 'w' || x.done) return;
                const src = lb.sets[w] || lb.sets[lb.sets.length - 1]; w++;
                x.w = src.w != null ? String(src.w) : ''; x.r = String(src.r ?? ''); x.rir = src.rir ?? '';
              });
            });
          }} />
  );
  // Gym mode: one exercise at a time, big controls. Follows the next set unless you move yourself.
  const [gym, setGym] = useState(false);
  const [burst, setBurst] = useState(null);
  useEffect(() => { if (!burst) return undefined; const t = setTimeout(() => setBurst(null), 2600); return () => clearTimeout(t); }, [burst]);
  // A challenge just reached its goal: celebrate once and remember it.
  useEffect(() => {
    if (!isToday) return;
    const won = (settings.challenges || []).find((c) => !c.won && !c.ended && chStatus(c, data).finished);
    if (!won) return;
    setSettings((st) => { st.challenges = (st.challenges || []).map((c) => (c.id === won.id ? { ...c, won: today() } : c)); });
    setBurst({ k: Date.now(), name: won.title, val: 'Challenge complete', sub: won.kind.startsWith('daily') ? `${won.days} days, every target hit` : 'Goal reached' });
  }, [data.sessions, data.daily, settings.challenges]); // eslint-disable-line react-hooks/exhaustive-deps
  const [gIdx, setGIdx] = useState(null);
  const gi = Math.min(session.exercises.length - 1, gIdx ?? nextUp?.i ?? 0);
  useEffect(() => { setGIdx(null); }, [nextUp?.i]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!gym) return undefined; document.documentElement.classList.add('gymon'); return () => document.documentElement.classList.remove('gymon'); }, [gym]);
  const gymTick = () => {
    const ex = session.exercises[gi]; if (!ex) return;
    const si = ex.sets.findIndex((x) => !x.done && x.t !== 'w'); if (si < 0) return;
    const last = lastBefore(index, ex.name, date);
    const h = progression(ex, last, session.phase, deload);
    const st0 = ex.sets[si];
    const wi = ex.sets.slice(0, si).filter((x) => x.t !== 'w').length;
    const ls = last?.sets[wi] || last?.sets[last.sets.length - 1];
    const fill = fillForSet(ex, st0, ls, h, deload, isUni(ex, settings));
    up((s2) => { Object.assign(s2.exercises[gi].sets[si], fill); });
    onTicked(gi, fill);
  };
  // Log the next set from the rep sensor: reps counted, plus speed, range and activation kept with the set.
  const sensorLog = (sum) => {
    if (!nextUp || !sum) return;
    const { i: ei, si } = nextUp; const ex = session.exercises[ei];
    const last = lastBefore(index, ex.name, date); const h = progression(ex, last, session.phase, deload);
    const wi = ex.sets.slice(0, si).filter((x) => x.t !== 'w').length; const ls = last?.sets[wi] || last?.sets[last.sets.length - 1];
    const fill = { ...fillForSet(ex, ex.sets[si], ls, h, deload, isUni(ex, settings)), r: String(sum.reps), vbt: sum };
    up((s2) => { Object.assign(s2.exercises[ei].sets[si], fill); });
    onTicked(ei, fill);
  };
  const voiceApply = (i, si, alts, err) => {
    if (!alts) { showToast({ msg: err === 'not-allowed' || err === 'service-not-allowed' ? 'Microphone is blocked for Rep Log. Allow it in your browser settings' : err === 'network' ? 'Voice needs an internet connection' : "Didn't catch that. Try again" }); return; }
    const ex = session.exercises[i]; if (!ex || si < 0) return;
    let p = null, heard = alts[0] || '';
    for (const a of alts) { const q = parseSpoken(a, ex); if (q.w || q.r) { p = q; heard = a; break; } }
    if (!p) { showToast({ msg: `Heard "${heard}". Say it like "62.5 for 8"` }); return; }
    const patch = {}; if (p.w) patch.w = p.w; if (p.r) patch.r = p.r; if (p.rir) patch.rir = p.rir;
    const desc = [p.w && `${p.w} kg`, p.r && `${p.r} ${ex.unit === 'reps' ? 'reps' : unitLabel(ex.unit)}`, p.rir && `RIR ${p.rir}`].filter(Boolean).join(' × ').replace(' × RIR', ', RIR');
    if (p.done) {
      const last = lastBefore(index, ex.name, date);
      const h = progression(ex, last, session.phase, deload);
      const st0 = { ...ex.sets[si], ...patch };
      const wi = ex.sets.slice(0, si).filter((x) => x.t !== 'w').length;
      const ls = last?.sets[wi] || last?.sets[last.sets.length - 1];
      const fill = fillForSet(ex, st0, ls, h, deload, isUni(ex, settings));
      up((s2) => { Object.assign(s2.exercises[i].sets[si], fill); });
      onTicked(i, fill);
      showToast({ msg: `Logged ${ex.name}: ${desc}` });
    } else {
      up((s2) => { Object.assign(s2.exercises[i].sets[si], patch); });
      showToast({ msg: `${desc} filled in. Say "done" next time to log it straight away` });
    }
  };
  const share = async () => {
    try {
      const blob = await drawShareCard(session, st, prs);
      const file = new File([blob], `rep-log-${date}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: `${session.title} · Rep Log` }); return; }
      const ok = await saveFile(`rep-log-${date}.png`, blob, 'image/png');
      showToast({ msg: ok ? 'Image saved' : "Couldn't save the image here" });
    } catch (e) { if (e?.name !== 'AbortError') showToast({ msg: "Couldn't create the image" }); }
  };

  return (
    <div className="page">
      <div className="datebar">
        <button className="icon" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day">‹</button>
        <button className="datepick" onClick={() => setSheet({ type: 'cal' })} aria-label={`Session date ${prettyDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}. Open calendar`}>
          <span>{date === today() ? tx('Today') : prettyDate(date, { weekday: 'long' })}</span>
          <strong>{prettyDate(date, { day: 'numeric', month: 'long', year: date.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric' })} <i className="calic" aria-hidden="true">▾</i></strong>
        </button>
        <button className="icon" onClick={() => setDate(addDays(date, 1))} aria-label="Next day">›</button>
      </div>

      {!(anyDone && !finished) && <div className="chips" role="tablist" aria-label="Workout day">
        {DAYS.map((d) => (
          <button key={d} role="tab" aria-selected={pickDay === d} className={'chip' + (pickDay === d ? ' on' : '')} onClick={() => switchDay(d)}>
            {tx(DAY_LABEL[d])}
          </button>
        ))}
      </div>}

      {banners}

      {isToday && session.exercises.some((e) => e.kind !== 'x') && !finished && (
        <ReadyCheck data={data} date={date} saveDaily={saveDaily} lighter={!!session.deload} onLighter={() => { up((s2) => { s2.deload = true; }); showToast({ msg: 'Lighter day: suggested weights drop and sets stop short of failure' }); }} />
      )}
      {isToday && !finished && <SensorBar nextUp={nextUp} onLog={sensorLog} />}

      {isToday && (settings.challenges || []).some((c) => c.kind.startsWith('daily') && !c.ended && !chStatus(c, data).over) && (
        <div className="card chcard">
          {(settings.challenges || []).filter((c) => c.kind.startsWith('daily') && !c.ended && !chStatus(c, data).over).map((c) => <ChallengeRow key={c.id} ch={c} data={data} saveDaily={saveDaily} compact />)}
        </div>
      )}

      {missed && (
        <div className="banner">
          <span>You missed <b>{DAY_LABEL[missed.day]} · {missed.title}</b> on {prettyDate(missed.date, { weekday: 'long' })}. Do it today?</span>
          <div className="row">
            <button className="btn sm" onClick={() => { switchDay(missed.day); dismissMissed(); }}>Do {missed.title} today</button>
            <button className="btn ghost sm" onClick={dismissMissed}>Skip it</button>
          </div>
        </div>
      )}

      <div className="hero">
        <div className="row">
          {blk ? <div className={'badge blk b' + blk.p}>{BLOCK_PH[blk.p].name} · week {blk.week}/{blk.of}</div> : <div className="badge">Week {wk} · {settings.phase === 'recon' ? 'Reconditioning' : 'Build'}</div>}
          {deload && <div className="badge dl">Deload week</div>}
          {session.home && <div className="badge home">Home</div>}
          {session.light && <div className="badge dl">Lighter day</div>}
          {finished && <div className="badge done">✓ Completed</div>}
        </div>
        <div className="herotop">
          <h1>{session.title}</h1>
          {weekRing && (
            <div className="wring" role="img" aria-label={`${weekRing.done} of ${weekRing.plan} workouts this week`}>
              <svg viewBox="0 0 44 44" width="52" height="52" aria-hidden="true">
                <circle cx="22" cy="22" r="18" className="wrt" />
                <circle cx="22" cy="22" r="18" className="wrf" strokeDasharray={113.1} strokeDashoffset={113.1 * (1 - Math.min(1, weekRing.done / weekRing.plan))} transform="rotate(-90 22 22)" />
              </svg>
              <span><b>{weekRing.done}</b>/{weekRing.plan}</span>
              <small>{tx('this week')}</small>
            </div>
          )}
        </div>
        <div className="sub">{deload ? 'Fewer sets · about 60% weight · nothing hard' : blk ? BLOCK_PH[blk.p].note : settings.phase === 'recon' ? '2 working sets · stop 3–4 reps short · no failure' : 'Full sets · stop 1–3 reps short'}</div>
        <div className="stats">
          <div><b><Elapsed from={session.startedAt} to={session.finishedAt || lastAt} live={live} /></b><span>{tx('Duration')}</span></div>
          <div><b>{st.sets}<small>/{st.total}</small></b><span>{tx('Sets')}</span></div>
          <div><b>{fmtK(st.vol)}</b><span>{tx('Volume kg')}{prevSess ? ` · last ${fmtK(sessionStats(prevSess).vol)}` : ''}</span></div>
        </div>
        <div className="pbar"><i style={{ width: (st.total ? (st.sets / st.total) * 100 : 0) + '%' }} /></div>
        {!finished && session.exercises.length > 0 && (
          <div className="herobtns">
            <button className="btn gymbtn" onClick={() => { setGIdx(null); setGym(true); }}>{tx('Gym mode')}</button>
            <button className="pill" onClick={() => setSheet({ type: 'change' })}>{tx('Change workout')}</button>
          </div>
        )}
        {swappable && !finished && (
          <button className="pill homebtn" onClick={toggleHome}>{session.home ? tx('Back to gym version') : tx('Training at home? Use bodyweight versions')}</button>
        )}
      </div>

      {finished && (
        <div className="card summary">
          <h2>{tx('Workout complete')}</h2>
          <p className="fine">Finished at {new Date(session.finishedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}{session.painAfter !== '' ? ` · back pain ${session.painBefore || '–'} → ${session.painAfter}` : ''}{(() => { const b = sessionBurn(session, weightOn(data.body, date)); return b ? ` · about ${b.kcal} kcal burned` : ''; })()}</p>
          {prs.length > 0 ? (
            <div className="prs">
              {prs.map((p) => <div key={p.name} className="pr"><span>New best · {p.name}</span><b>{p.now} kg <small>+{p.gain}</small></b></div>)}
            </div>
          ) : <p className="fine">No new estimated-1RM bests this time. Matching last week while you cut counts as progress.</p>}
          {session.painAfter === '' && settings.trackPain !== false && <p className="fine warnt">Rate your back pain after the session below, so you can spot movements that flare it.</p>}
          <div className="row">
            <button className="btn sm" onClick={() => setSum(true)}>View summary</button>
            <button className="btn ghost sm" onClick={share}>Share card</button>
            <button className="btn ghost sm" onClick={() => up((s) => { delete s.finishedAt; })}>Resume workout</button>
          </div>
        </div>
      )}

      {session.exercises.length === 0 && (
        <div className="card empty">
          Rest day. Walk, stretch gently and keep your steps up. Pick another day above to log a workout anyway, or add a routine below.
          {!(session.mob || []).length && (() => {
            const sore = rec ? Object.keys(rec).filter((m) => rec[m].st !== 'fresh').sort((a, b) => rec[a].pct - rec[b].pct) : [];
            return (
              <div className="row restmob">
                {sore.length > 0 && <button className="btn sm" onClick={() => setFlow({ id: 'sore', title: 'Recovery stretch', rows: cooldownFor(sore) })}>▶ Stretch what's sore ({sore.slice(0, 2).join(', ').toLowerCase()})</button>}
                <button className={'btn sm' + (sore.length ? ' ghost' : '')} onClick={() => startRoutine(ROUTINES.find((r) => r.id === 'stretch'))}>▶ Full-body stretch · 10 min</button>
              </div>
            );
          })()}
          {(() => {
            const mob = mobilityFor(data.sessions, settings); const mins = flowMins(flowSteps(mob.rows));
            const done = (session.mob || []).some((x) => x.id === 'restmob');
            return (
              <div className="restplan">
                <div className="row between"><strong>{tx('Rest-day mobility')}</strong><span className="fine">{mins} min</span></div>
                <p className="fine">{mob.top.length ? `Loosen up, then stretch what you trained hardest this week: ${mob.top.join(', ').toLowerCase()}.` : 'No training logged this week, so a gentle full-body routine.'}</p>
                <ol className="mobl">{mob.rows.map((r) => <li key={r.name}>{r.name}<small> · {r.unit === 'sec' ? `${r.hi} s` : `${r.hi} reps`}{r.note ? ` ${r.note.toLowerCase().replace(/^reps\s+/, '')}` : ''}</small></li>)}</ol>
                <button className={'btn sm' + (done ? ' ghost' : '')} onClick={() => setFlow({ id: 'restmob', title: 'Rest-day mobility', rows: mob.rows })}>{done ? '✓ Done · do it again' : `▶ ${tx('Follow along')} · ${mins} min`}</button>
              </div>
            );
          })()}
        </div>
      )}

      {showPrep && (
        <details className="prep" open={prepOpen} onToggle={(e) => setPrepOpen(e.currentTarget.open)}>
          <summary>
            <span className="prept">{tx('Before you start')}</span>
            <span className="prepchips">
              {ready && <span className={'pc ' + ready.verdict}>{ready.verdict === 'go' ? 'Good to train' : ready.verdict === 'light' ? 'Go lighter' : 'Recovery day'}</span>}
              {needSleep && <span className="pc ask">Sleep?</span>}
              {warmTip && <span className="pc">Warm-up {warmTip.r.mins} min</span>}
              {postureDue && <span className="pc">Posture {flowMins(flowSteps(postureRows(settings.posture.issues)))} min</span>}
              {painOn && <span className="pc">{session.painBefore !== '' && session.painBefore != null ? `Back ${session.painBefore}/10` : 'Back pain?'}</span>}
            </span>
          </summary>
          <div className="prepbody">
        {ready && (
          <div className={'card ready r-' + ready.verdict}>
            <div className="row between"><strong>{ready.verdict === 'go' ? '✅ Good to train as planned' : ready.verdict === 'light' ? '🟡 Go a bit lighter today' : '🔴 Make today a recovery day'}</strong><button className="icon" aria-label="Hide the gym-day check" onClick={() => up((s2) => { s2.check = { ...(s2.check || {}), ok: 1 }; })}>×</button></div>
            {ready.parts.length > 0 && <div className="rparts">{ready.parts.map((x) => <span key={x.label} className={'rpart ' + (x.v < 0 ? 'neg' : x.v > 0 ? 'pos' : '')}>{x.ic} {x.label} <b>{x.val}</b></span>)}</div>}
            {needSleep && <div className="rask"><span className="fine">How long did you sleep?</span><div className="chips sm">{SLEEP_CHIPS.map(([l, v]) => <button key={l} className="chip" onClick={() => up((s2) => { s2.check = { ...(s2.check || {}), sleep: v }; })}>{l} h</button>)}</div></div>}
            {needEnergy && <div className="rask"><span className="fine">How's your energy?</span><div className="chips sm">{ENERGY_CHIPS.map(([l, v]) => <button key={v} className="chip" aria-label={`Energy ${v} of 5`} onClick={() => up((s2) => { s2.check = { ...(s2.check || {}), energy: v }; })}>{l}</button>)}</div></div>}
            <p className="fine">{ready.verdict === 'go' ? 'Recovery, sleep and energy all look fine. Hit your planned weights.' : ready.verdict === 'light' ? 'Something is a bit off today. Drop one set per exercise and stop 3 reps short of failure; you\'ll still make progress.' : 'Your body needs a break more than a hard session. A recovery stretch today and a full session tomorrow beats grinding through this one.'}</p>
            <div className="row">
              {ready.verdict === 'light' && <button className="btn sm" onClick={makeLighter}>Make today lighter</button>}
              {ready.verdict === 'rest' && <button className="btn sm" onClick={() => setFlow({ id: 'sore', title: 'Recovery stretch', rows: cooldownFor(soreTip?.length ? soreTip : ['Hamstrings', 'Glutes', 'Upper back', 'Chest']) })}>▶ Recovery stretch</button>}
              {ready.verdict === 'rest' && <button className="btn ghost sm" onClick={makeLighter}>Train, but lighter</button>}
              {ready.verdict !== 'go' && <button className="btn ghost sm" onClick={() => up((s2) => { s2.check = { ...(s2.check || {}), ok: 1 }; })}>Train as planned</button>}
            </div>
          </div>
        )}

        {postureDue && (
          <div className="card warmcard postcard">
            <div className="wch"><span className="wico" aria-hidden="true">🧍</span><div><strong>Posture routine · about {flowMins(flowSteps(postureRows(settings.posture.issues)))} min</strong><small className="fine">For {settings.posture.issues.map((i) => POSTURE_ID[i]?.name.toLowerCase()).join(', ')}. Do it now, after training or later today.</small></div></div>
            <div className="row"><button className="btn sm" onClick={() => setFlow({ id: 'posture', title: 'Posture routine', rows: postureRows(settings.posture.issues) })}>▶ Follow along</button><button className="btn ghost sm" onClick={() => up((s2) => { s2.noPosture = 1; })}>Not today</button></div>
          </div>
        )}

        {warmTip && (
          <div className="card warmcard">
            <div className="wch"><span className="wico" aria-hidden="true">🔥</span><div><strong>Warm up first · {warmTip.r.mins} min</strong><small className="fine">{warmTip.r.name} for today's {warmTip.r.id === 'lowmob' ? 'leg' : warmTip.r.id === 'upmob' ? 'upper-body' : 'mixed upper and lower'} work, then 1–2 light practice sets of your first lift.</small></div></div>
            <p className="fine wlist">{routineEx(warmTip.r).map((e) => e.name).join(' · ')}</p>
            <div className="row">
              <button className="btn sm" onClick={() => startRoutine(warmTip.r)}>▶ Follow along</button>
              <button className="btn ghost sm" onClick={() => addRoutine(warmTip.r)}>Add to the top</button>
              {false && WARM_IDS.filter((id) => id !== warmTip.r.id && id !== 'warm').map((id) => { const r = ROUTINES.find((x) => x.id === id); return <button key={id} className="btn ghost sm" onClick={() => addRoutine(r)}>{r.name}</button>; })}
              <button className="btn ghost sm" onClick={() => up((s) => { s.noWarm = 1; })}>Not today</button>
            </div>
          </div>
        )}

        {painOn && <PainPicker label="Back pain before" value={session.painBefore} onChange={(v) => up((s) => { s.painBefore = v; })} />}

          </div>
        </details>
      )}

      {coolTip && (
        <div className="card warmcard coolcard">
          <div className="wch"><span className="wico" aria-hidden="true">🧘</span><div><strong>Cool down · about {flowMins(flowSteps(cooldownFor(coolMs)))} min</strong><small className="fine">Guided stretches for the {coolMs.slice(0, 4).map((m) => m.toLowerCase()).join(', ')} you trained today, with a timer and 3D demo for each.</small></div></div>
          <p className="fine wlist">{cooldownFor(coolMs).map((r) => r.name).join(' · ')}</p>
          <div className="row"><button className="btn sm" onClick={startCool}>▶ Follow along</button><button className="btn ghost sm" onClick={() => up((s) => { s.noCool = 1; })}>Skip</button></div>
        </div>
      )}

      {(session.mob || []).length > 0 && <p className="fine mobdone">{session.mob.map((m) => `✓ ${m.name} · ${m.mins} min`).join('  ·  ')}</p>}


      {session.exercises.length > 1 && Object.keys(sessions).length < 6 && (
        <p className="fine tipline">Tap a set number to mark it as warm-up (W), drop (D), failure (F) or partial (P). Warm-ups don't count toward volume or bests.</p>
      )}

      {session.exercises.map((ex, i) => card(ex, i))}

      {date === today() && nextUp && nextInfo && !resting && (
        <div className="upnext" role="region" aria-label="Up next">
          <button className="unl" onClick={() => document.getElementById('ex-' + nextUp.ex.k)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>
            <span>{tx('Up next')} · {tx('Set').toLowerCase()} {nextUp.n}/{nextUp.of}</span>
            <b>{nextUp.ex.name}</b>
            <em className={nextInfo.up ? 'upv' : ''}>{nextUp.ex.unit === 'reps' && !nextUp.ex.bw ? `${nextInfo.w || '—'} kg × ${nextInfo.r}` : `${nextInfo.r} ${unitLabel(nextUp.ex.unit)}`}{nextInfo.up ? ' ↑' : ''}</em>
          </button>
          <VoiceButton className="unmic" onResult={(alts, err) => voiceApply(nextUp.i, nextUp.si, alts, err)} />
          <button className="unb" onClick={logNext} aria-label={`Log set ${nextUp.n} of ${nextUp.ex.name}`}>
            <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </div>
      )}
      {date === today() && nextUp && <div className="upspace" aria-hidden="true" />}

      {!finished && (
        <div className="routines">
          <span className="fine">Guided mobility · follow along with a timer</span>
          <div className="rtn guided">
            {coolMs.length > 0 && <button className="rtnb" onClick={startCool}><b>▶ Cool-down for today</b><small>{flowMins(flowSteps(cooldownFor(coolMs)))} min · {coolMs.slice(0, 3).join(', ')}</small></button>}
            {MOB_IDS.map((id) => ROUTINES.find((r) => r.id === id)).filter(Boolean).map((r) => (
              <button key={r.id} className="rtnb" onClick={() => startRoutine(r)}><b>▶ {r.name}</b><small>{flowMins(flowSteps(routineEx(r)))} min · {r.about}</small></button>
            ))}
          </div>
          <span className="fine">Add a routine</span>
          <div className="rtn">
            {ROUTINES.map((r) => (
              <button key={r.id} className="rtnb" onClick={() => addRoutine(r)}>
                <b>+ {r.name}</b><small>{r.mins} min · {r.about}</small>
              </button>
            ))}
          </div>
        </div>
      )}

      <ExercisePicker onPick={(x) => {
        up((s2) => { s2.exercises.push({ k: rid(), name: x.name, lo: x.lo ?? 8, hi: x.hi ?? 12, kind: x.kind || 'i', unit: x.unit || 'reps', bw: !!x.bw, note: x.note || '', ...(x.rest != null ? { rest: x.rest } : {}), sets: Array.from({ length: settings.phase === 'recon' ? 2 : 3 }, () => blankSet()) }); });
        showToast({ msg: `${x.name} added` });
      }} />

      {session.exercises.length > 0 && settings.trackPain !== false && <PainPicker label="Back pain after" value={session.painAfter} onChange={(v) => up((s) => { s.painAfter = v; })} />}
      {flare && <div className="warn">Pain went up by 2 or more. Follow your plan's back-safety rules: stop or modify the movement that caused it. If the pain spreads down a leg, or you get numbness or weakness, get reassessed.</div>}

      <label className="card notes">
        <span>Notes</span>
        <textarea rows="3" value={session.notes} onChange={(e) => up((s) => { s.notes = e.target.value; })} placeholder="Energy, form cues, anything that felt off" />
      </label>

      {session.exercises.length > 0 && !finished && (
        <button className="btn block finish" disabled={st.sets === 0} onClick={finish}>
          {st.sets === 0 ? tx('Tick a set to start') : `${tx('Finish workout')} · ${st.sets}/${st.total}`}
        </button>
      )}

      {existing && (
        <button className="btn ghost danger-t block" onClick={() => setAsk({ msg: `Delete the session for ${prettyDate(date)}?`, ok: () => { const snap = clone(existing); deleteSession(date); showToast({ msg: 'Session deleted', undo: () => updateSession(date, () => snap, true) }); } })}>Delete this session</button>
      )}

      {sheet?.type === 'plates' && sheetEx && (
        <PlateSheet ex={sheetEx} settings={settings} setSettings={setSettings} onClose={() => setSheet(null)}
          suggest={progression(sheetEx, lastBefore(index, sheetEx.name, date), session.phase, deload).next}
          addWarmups={(wu) => up((s) => { const e = s.exercises[sheet.i]; e.sets = [...wu.map((x) => ({ ...blankSet(String(x.w)), r: String(x.r), t: 'w' })), ...e.sets.filter((x) => x.t !== 'w' || x.done)]; })} />
      )}
      {demoName && <FormSheet name={demoName} onClose={() => setDemoName(null)} />}
      {sum && finished && <SessionSummary session={session} sessions={sessions} index={index} settings={settings} date={date} prs={prs} prevSess={prevSess} kcal={sessionBurn(session, weightOn(data.body, date))?.kcal} onShare={share} onCool={coolTip ? () => { setSum(false); startCool(); } : null} onClose={() => setSum(false)} />}
      {flow && <FlowPlayer title={flow.title} rows={flow.rows} device={device} onClose={() => setFlow(null)} onDone={(mins) => { const f = flow; up((s2) => { s2.mob = [...(s2.mob || []).filter((x) => x.id !== f.id), { id: f.id, name: f.title, mins, at: Date.now() }]; }); setFlow(null); showToast({ msg: `${f.title} saved · ${mins} min` }); }} />}
      {sheet?.type === 'fcheck' && sheetEx && <FormCheckSheet name={sheetEx.name} onClose={() => setSheet(null)} onSave={(txt) => { up((s2) => { const e = s2.exercises[sheet.i]; e.note = [e.note, txt].filter(Boolean).join(' · '); }); showToast({ msg: 'Form check saved to the exercise note' }); }} />}
      {sheet?.type === 'form' && sheetEx && <FormSheet name={sheetEx.name} note={[sheetEx.note, settings.noteBy?.[slug(sheetEx.name)]].filter(Boolean).join(' ')} onClose={() => setSheet(null)} />}
      {sheet?.type === 'timer' && sheetEx && sheetEx.sets[sheet.si] && (
        <HoldTimer ex={sheetEx} setNo={sheet.si + 1} device={device} onClose={() => setSheet(null)}
          onDone={(secs) => {
            const i = sheet.i, si = sheet.si;
            const fill = { ...session.exercises[i].sets[si], r: String(secs), done: true, at: Date.now() };
            up((s) => { Object.assign(s.exercises[i].sets[si], fill); });
            setSheet(null);
            onTicked(i, fill);
          }} />
      )}
      {sheet?.type === 'hist' && sheetEx && <HistorySheet name={sheetEx.name} index={index} settings={settings} onClose={() => setSheet(null)} />}
      {gym && session.exercises[gi] && (() => {
        const ex = session.exercises[gi];
        const si = ex.sets.findIndex((x) => !x.done && x.t !== 'w');
        const allDone = !nextUp;
        return (
          <div className="gymview" role="dialog" aria-modal="true" aria-label="Gym mode">
            <div className="gymtop">
              <button className="icon" onClick={() => setGym(false)} aria-label="Leave gym mode">✕</button>
              <button className="icon" disabled={gi === 0} onClick={() => setGIdx(gi - 1)} aria-label="Previous exercise">‹</button>
              <span className="gymcount">{gi + 1} / {session.exercises.length}</span>
              <button className="icon" disabled={gi === session.exercises.length - 1} onClick={() => setGIdx(gi + 1)} aria-label="Next exercise">›</button>
            </div>
            <div className="gymbody">
              {card(ex, gi, si)}
            </div>
            <div className="gymfoot">
              {si >= 0 && /barbell|trap bar/i.test(ex.name) && !isDB(ex.name) && (() => {
                const cur = ex.sets[si];
                const w = num(cur.w) ?? progression(ex, lastBefore(index, ex.name, date), session.phase, deload).next;
                const bar = settings.bar ?? 20;
                const pl = w ? platesFor(w, bar) : null;
                if (!pl) return null;
                return (
                  <div className="gplates" aria-label={`Plates for ${w} kg: each side ${pl.plates.join(', ') || 'no plates'}`}>
                    <span className="gpl-t"><b>{w} kg</b>total · per side</span>
                    <div className="gpl-bar">
                      <i className="gpl-shaft" />
                      {pl.plates.length ? pl.plates.map((p, k) => <i key={k} className={'gpl p' + String(p).replace('.', '_')} style={{ height: Math.round(22 + Math.min(25, p) * 1.4) + 'px' }}>{p}</i>) : <span className="fine">bar only</span>}
                      <i className="gpl-sleeve" />
                    </div>
                    {pl.left > 0 && <small className="fine">+{pl.left} kg can't be loaded</small>}
                  </div>
                );
              })()}
              {allDone ? (
                <button className="btn wide gymdone" onClick={() => { setGym(false); finish(); }}>{tx('Finish workout')}</button>
              ) : si >= 0 ? (
                <div className="gymact">
                  <VoiceButton className="gymmic" onResult={(alts, err) => voiceApply(gi, si, alts, err)} />
                  <button className="btn wide gymdone" onClick={gymTick}>✓ {tx('Done')} · {tx('Set').toLowerCase()} {ex.sets.slice(0, si + 1).filter((x) => x.t !== 'w').length}/{ex.sets.filter((x) => x.t !== 'w').length}</button>
                </div>
              ) : (
                <button className="btn wide gymdone" onClick={() => setGIdx(nextUp.i)}>{tx('Next')}: {nextUp.ex.name} ›</button>
              )}
            </div>
          </div>
        );
      })()}
      {burst && (
        <div key={burst.k} className="prburst" role="status" onClick={() => setBurst(null)}>
          <div className="prb">
            <span className="prstar" aria-hidden="true">★</span>
            <small>New best</small>
            <b>{burst.val}</b>
            <em>{burst.name}</em>
            <em>{burst.sub}</em>
          </div>
        </div>
      )}
      {sheet?.type === 'cal' && <CalendarSheet date={date} sessions={sessions} settings={settings} onClose={() => setSheet(null)} onPick={(d) => { setSheet(null); setDate(d); }} />}
      {sheet?.type === 'change' && (
        <ChangeSheet session={session} settings={settings} pickDay={pickDay} keepMain={keepMain} setKeepMain={setKeepMain}
          onShuffle={shuffleAll} onReset={() => { resetToPlan(); setSheet(null); }} onSave={() => { saveToPlan(); setSheet(null); }}
          onDay={(d) => { setSheet(null); switchDay(d); }} onClose={() => setSheet(null)} />
      )}
      {sheet?.type === 'swap' && sheetEx && (
        <SwapSheet ex={sheetEx} settings={settings} home={!!session.home} onClose={() => setSheet(null)}
          onPick={(name) => { swapTo(sheet.i, name); setSheet(null); }} />
      )}
    </div>
  );
}

/* ───────────────────────── Daily log ───────────────────────── */

function NumField({ label, unit, value, onChange, step, inputRef, onBlur }) {
  return (
    <label className="fld2">
      <span>{label}</span>
      <div>
        <input ref={inputRef} inputMode="decimal" type="text" value={value ?? ''} onChange={(e) => onChange(e.target.value.replace(',', '.'))} onBlur={onBlur} />
        {unit && <em>{unit}</em>}
      </div>
      {step && (
        <div className="quick">
          {step.map((s) => <button type="button" key={s} className="pill xs" onClick={() => onChange(String((num(value) || 0) + s))}>+{s}</button>)}
        </div>
      )}
    </label>
  );
}

function FoodCalcSheet({ onAdd, onSave, onClose }) {
  const [q, setQ] = useState('');
  const [grp, setGrp] = useState('Kerala');
  const [sel, setSel] = useState(null);
  const [qty, setQty] = useState(1);
  const [grams, setGrams] = useState('');
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const list = words.length ? FOOD_DB.filter((f) => words.every((w) => `${f.name} ${f.group} ${f.unit}`.toLowerCase().includes(w))) : FOOD_DB.filter((f) => f.group === grp);
  const factor = sel ? (num(grams) && sel.g ? num(grams) / sel.g : qty) : 0;
  const kcal = sel ? Math.round(sel.kcal * factor) : 0, prot = sel ? r1(sel.protein * factor) : 0;
  const label = sel ? (num(grams) && sel.g ? `${num(grams)} g ${sel.name}` : `${sel.name} (${sel.unit})`) : '';
  const pick = (f) => { setSel(sel?.k === f.k ? null : f); setQty(1); setGrams(''); };
  useEffect(() => { const k = (e) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return (
    <div className="modal bottom" onClick={onClose}>
      <div className="sheet tall fcalc" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Food calculator">
        <div className="row between"><h2 className="sh">Food calculator</h2><button className="icon" onClick={onClose} aria-label="Close">×</button></div>
        <input className="fsearch" type="search" value={q} onChange={(e) => { setQ(e.target.value); setSel(null); }} placeholder="Search: chapati, beef, dosa…" aria-label="Search foods" />
        {!words.length && (
          <div className="pchips">{FOOD_GROUPS.map((g) => <button key={g} className={'pill xs' + (grp === g ? ' solid' : '')} onClick={() => { setGrp(g); setSel(null); }}>{g}</button>)}</div>
        )}
        <div className="flist">
          {list.map((f) => (
            <div key={f.k} className={'fitem' + (sel?.k === f.k ? ' on' : '')}>
              <button className="frow" onClick={() => pick(f)} aria-expanded={sel?.k === f.k}>
                <span><b>{f.name}</b><small>{f.unit}</small></span>
                <span className="fnum">{f.kcal} kcal<small>{f.protein} g protein</small></span>
              </button>
              {sel?.k === f.k && (
                <div className="fqty">
                  <div className="qrow">
                    <button className="icon" onClick={() => { setGrams(''); setQty((v) => Math.max(0.5, v - 0.5)); }} aria-label="Less">−</button>
                    <b aria-live="polite">{num(grams) && sel.g ? `${num(grams)} g` : `${qty} × ${sel.unit}`}</b>
                    <button className="icon" onClick={() => { setGrams(''); setQty((v) => v + 0.5); }} aria-label="More">+</button>
                    {[0.5, 1, 2, 3].map((n) => <button key={n} className={'pill xs' + (!num(grams) && qty === n ? ' solid' : '')} onClick={() => { setGrams(''); setQty(n); }}>{n === 0.5 ? '½' : n}</button>)}
                  </div>
                  {sel.g ? <label className="fld2 gfld"><span>Or weigh it</span><div><input inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} placeholder={`${sel.g}`} /><em>g</em></div></label> : null}
                  <div className="ftotal"><span><b>{kcal}</b> kcal</span><span><b>{prot}</b> g protein</span></div>
                  <div className="row">
                    <button className="btn sm" onClick={() => onAdd({ name: label, kcal, protein: prot })}>Add to today</button>
                    <button className="btn ghost sm" onClick={() => onSave({ name: label, kcal, protein: prot })}>Save to quick add</button>
                  </div>
                </div>
              )}
            </div>
          ))}
          {!list.length && <p className="fine">Nothing matches. Add it yourself with Edit foods → Save food.</p>}
        </div>
        <p className="fine">Typical home-style portions. Restaurant food often has more oil, so add 20–30% if you ate out.</p>
      </div>
    </div>
  );
}

function TargetSheet({ data, setSettings, showToast, onClose }) {
  const st = data.settings; const c0 = st.calc || {};
  const kgNow = weightOn(data.body, today());
  const sessions28 = Object.values(data.sessions).filter((x) => x.date >= addDays(today(), -27) && x.exercises.some((e) => e.sets.some((y) => y.done))).length;
  const steps = avg(Object.values(data.daily).filter((d) => d.date >= addDays(today(), -13) && num(d.steps)).map((d) => num(d.steps)));
  const guessAct = (() => { const w = sessions28 / 4; const sc = (steps || 6000) / 1000 + w * 1.5; return sc < 6 ? 1.2 : sc < 10 ? 1.375 : sc < 15 ? 1.55 : 1.725; })();
  const [f, setF] = useState({ sex: c0.sex || 'm', age: c0.age ? String(c0.age) : '', cm: String(st.height || ''), kg: kgNow ? String(kgNow) : '', act: c0.act || guessAct, goal: c0.goal || (st.goal === 'cut' ? 'cut' : st.goal === 'build' ? 'bulk' : 'keep') });
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const kg = num(f.kg), cm = num(f.cm), age = num(f.age);
  const bmr = bmrOf({ sex: f.sex, kg, cm, age });
  const tdee = bmr ? Math.round((bmr * f.act) / 10) * 10 : null;
  const g = GOALS.find((x) => x.k === f.goal) || GOALS[2];
  const meas = measuredTdee(data);
  const base = meas.ok ? meas.tdee : tdee;
  const raw = base ? base * (1 + g.pct) : null;
  const target = raw ? Math.max(Math.round(raw / 50) * 50, bmr ? Math.round(bmr / 50) * 50 : 0) : null;
  const floored = raw && bmr && raw < bmr;
  const protein = kg ? Math.round((kg * (f.goal === 'cut' || f.goal === 'slow' ? 2.0 : 1.8)) / 5) * 5 : null;
  const weekly = base && target ? r1(((target - base) * 7) / 7700) : null;
  const apply = () => {
    setSettings((x) => { x.kcal = target; x.protein = protein; x.calc = { sex: f.sex, age, act: f.act, goal: f.goal }; if (cm) x.height = cm; });
    showToast({ msg: `Daily target set: ${target} kcal, ${protein} g protein` }); onClose();
  };
  useEffect(() => { const k = (e) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return (
    <div className="modal bottom" onClick={onClose}>
      <div className="sheet tall" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Daily calorie target">
        <div className="row between"><h2 className="sh">Daily calorie target</h2><button className="icon" onClick={onClose} aria-label="Close">×</button></div>
        <div className="seg2" role="radiogroup" aria-label="Sex">
          {[['m', 'Male'], ['f', 'Female']].map(([k, l]) => <button key={k} role="radio" aria-checked={f.sex === k} className={f.sex === k ? 'on' : ''} onClick={() => set({ sex: k })}>{l}</button>)}
        </div>
        <div className="bgrid mt">
          <NumField label="Age" unit="yrs" value={f.age} onChange={(v) => set({ age: v })} />
          <NumField label="Height" unit="cm" value={f.cm} onChange={(v) => set({ cm: v })} />
          <NumField label="Weight" unit="kg" value={f.kg} onChange={(v) => set({ kg: v })} />
        </div>
        <h3 className="ch mt">Activity</h3>
        <div className="opts">
          {ACTIVITY.map((a) => (
            <button key={a.k} className={'opt' + (f.act === a.k ? ' on' : '')} onClick={() => set({ act: a.k })} aria-pressed={f.act === a.k}>
              <b>{a.label}{a.k === guessAct ? ' · your logs' : ''}</b><small>{a.about}</small>
            </button>
          ))}
        </div>
        <h3 className="ch mt">Goal</h3>
        <div className="opts two">
          {GOALS.map((x) => (
            <button key={x.k} className={'opt' + (f.goal === x.k ? ' on' : '')} onClick={() => set({ goal: x.k })} aria-pressed={f.goal === x.k}><b>{x.label}</b><small>{x.about}</small></button>
          ))}
        </div>
        {bmr ? (
          <div className="calres">
            <div className="tiles">
              <div className="tile"><b>{bmr}</b><span>kcal at rest (BMR)</span></div>
              <div className="tile"><b>{meas.ok ? meas.tdee : tdee}</b><span>maintenance{meas.ok ? ' · measured' : ' · estimate'}</span></div>
              <div className="tile hi"><b>{target}</b><span>your daily target</span></div>
              <div className="tile"><b>{protein} g</b><span>protein a day</span></div>
            </div>
            <p className="fine">{weekly != null && weekly !== 0 ? `Expect about ${weekly > 0 ? '+' : ''}${weekly} kg a week.` : 'Weight should hold steady.'} {floored ? 'Kept at your resting calories: going lower costs muscle and energy.' : ''}</p>
            {meas.ok
              ? <p className="fine okt">Maintenance comes from your own logs: you ate about {meas.kcal} kcal a day over {meas.span} days and your weight moved {meas.perWeek > 0 ? '+' : ''}{meas.perWeek} kg a week. That beats any formula, so it's used here. The formula alone says {tdee}.</p>
              : <p className="fine">This is a formula estimate. Log food on {meas.need.food} more day{meas.need.food === 1 ? '' : 's'} and weigh in {meas.need.weigh} more time{meas.need.weigh === 1 ? '' : 's'}{meas.span < 14 ? ' over at least 2 weeks' : ''}, and the app will measure your real maintenance from your weight trend.</p>}
            <button className="btn" onClick={apply}>Use {target} kcal and {protein} g protein</button>
          </div>
        ) : <p className="fine mt">Fill in age, height and weight to see your numbers.</p>}
      </div>
    </div>
  );
}

const MEALS = [['b', 'Breakfast'], ['l', 'Lunch'], ['s', 'Snacks'], ['d', 'Dinner']];
const mealNow = () => { const h = new Date().getHours(); return h < 11 ? 'b' : h < 16 ? 'l' : h < 19 ? 's' : 'd'; };
const FACES = ['😫', '😕', '😐', '🙂', '😀'];
const FACE_NAMES = ['Drained', 'Low', 'Okay', 'Good', 'Great'];

// 0–100: protein 30, sleep 20, active 20, calories 20, water 10. Null when nothing was logged that day.
function dayScore(data, date) {
  const { settings } = data;
  const d = data.daily[date];
  const s = data.sessions[date];
  const trained = !!s && s.exercises.some((e) => e.sets.some((x) => x.done));
  if (!d && !trained) return null;
  const x = d || {};
  const f = (v, t) => (t ? Math.max(0, Math.min(1, (num(v) || 0) / t)) : 0);
  const cMin = (x.cardio || []).reduce((a, c) => a + (num(c.min) || 0), 0);
  const active = trained || cMin >= 20 ? 1 : f(x.steps, settings.steps);
  const k = num(x.kcal);
  const kcal = k == null || !settings.kcal ? 0 : Math.max(0, 1 - Math.abs(k - settings.kcal) / (settings.kcal * 0.25));
  const sl = num(x.sleep);
  const sleep = sl == null ? 0 : Math.min(1, sl / 7);
  return Math.round(30 * f(x.protein, settings.protein) + 20 * sleep + 20 * active + 20 * kcal + 10 * f(x.water, settings.water));
}

function Ring({ r, w, pct, cls }) {
  const C = 2 * Math.PI * r;
  return (
    <>
      <circle r={r} cx="60" cy="60" className="rtr" strokeWidth={w} />
      <circle r={r} cx="60" cy="60" className={'rfl ' + cls} strokeWidth={w} strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(1, pct))} transform="rotate(-90 60 60)" />
    </>
  );
}

function useLongPress(onLong, onTap, ms = 450) {
  const t = useRef(null), fired = useRef(false);
  const start = () => { fired.current = false; clearTimeout(t.current); t.current = setTimeout(() => { fired.current = true; onLong(); try { navigator.vibrate && navigator.vibrate(30); } catch { /* none */ } }, ms); };
  const end = (e) => { clearTimeout(t.current); if (!fired.current && e.type !== 'pointerleave') onTap(); };
  return { onPointerDown: start, onPointerUp: end, onPointerLeave: () => clearTimeout(t.current), onContextMenu: (e) => e.preventDefault() };
}

function Daily({ data, saveDaily, saveBody, showToast, focus, setSettings }) {
  const { settings, daily, body } = data;
  const [date, setDate] = useState(today());
  const d = daily[date] || { date };
  const set = (patch) => saveDaily(date, { ...d, date, ...patch });
  const wRef = useRef(null);
  const [wt, setWt] = useState('');
  const wDirty = useRef(false);
  useEffect(() => { wDirty.current = false; setWt(body[date]?.weight != null ? String(body[date].weight) : ''); }, [date, body[date]?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (focus === 'weight') { setCiOpen(true); setTimeout(() => wRef.current?.focus(), 200); } }, [focus]);
  const commitWeight = (quiet) => {
    const v = num(wt);
    if (v == null || v === num(body[date]?.weight)) return;
    const { updatedAt, ...rest } = body[date] || {}; // eslint-disable-line no-unused-vars
    saveBody(date, { ...rest, date, weight: v });
    if (!quiet) showToast({ msg: `Weight ${v} kg saved` });
  };
  // Stepper taps save on their own after a short pause.
  useEffect(() => { if (!wDirty.current) return undefined; const id = setTimeout(() => { wDirty.current = false; commitWeight(true); }, 900); return () => clearTimeout(id); }, [wt]); // eslint-disable-line react-hooks/exhaustive-deps
  const prevW = useMemo(() => { const k = Object.keys(body).filter((x) => x < date && body[x]?.weight != null).sort().pop(); return k ? num(body[k].weight) : null; }, [body, date]);
  const stepW = (delta) => { const base = num(wt) ?? prevW ?? 70; wDirty.current = true; setWt(String(Math.round((base + delta) * 10) / 10)); };

  const [cf, setCf] = useState({ type: 'Walk', min: '', km: '', hr: '' });
  const cardio = d.cardio || [];
  const from = addDays(date, -6);
  const week = Object.values(daily).filter((x) => x.date >= from && x.date <= date);
  const wAvg = (k) => avg(week.map((x) => num(x[k])).filter((v) => v != null));
  const cMin = week.reduce((a, x) => a + (x.cardio || []).reduce((b, c) => b + (num(c.min) || 0), 0), 0);
  const water = num(d.water) || 0;
  const foodsAll = settings.foods || DEFAULT_FOODS;
  const log = d.food || [];
  const [editFoods, setEditFoods] = useState(false);
  const [allFoods, setAllFoods] = useState(false);
  const [nf, setNf] = useState({ name: '', kcal: '', protein: '' });
  const [meal, setMeal] = useState(mealNow());
  const [totalsOpen, setTotalsOpen] = useState(false);

  // Most-used quick foods first, counted over the last 60 days.
  const used = useMemo(() => {
    const c = {}; const lim = addDays(today(), -60);
    for (const x of Object.values(daily)) if (x.date >= lim) for (const e of x.food || []) c[e.name] = (c[e.name] || 0) + (e.qty || 1);
    return c;
  }, [daily]);
  const foods = useMemo(() => [...foodsAll].sort((a, b) => (used[b.name] || 0) - (used[a.name] || 0)), [foodsAll, used]);
  const shownFoods = allFoods || editFoods ? foods : foods.slice(0, 8);

  const addFoods = (entries, msg) => {
    const kc = entries.reduce((a, e) => a + e.kcal, 0), pr = entries.reduce((a, e) => a + e.protein, 0);
    set({ food: [...log, ...entries], kcal: String(Math.round((num(d.kcal) || 0) + kc)), protein: String(Math.round((num(d.protein) || 0) + pr)) });
    showToast({ msg, undo: () => set({ food: log, kcal: d.kcal ?? '', protein: d.protein ?? '' }) });
  };
  const addFood = (f, qty = 1) => addFoods([{ k: rid(), name: f.name, kcal: f.kcal * qty, protein: f.protein * qty, qty, meal }], `${qty > 1 ? `${qty} × ` : ''}${f.name} added to ${MEALS.find((m) => m[0] === meal)[1].toLowerCase()}`);
  const removeFood = (e) => {
    const prev = { food: log, kcal: d.kcal ?? '', protein: d.protein ?? '' };
    set({ food: log.filter((x) => x.k !== e.k), kcal: String(Math.max(0, Math.round((num(d.kcal) || 0) - e.kcal))), protein: String(Math.max(0, Math.round((num(d.protein) || 0) - e.protein))) });
    showToast({ msg: `${e.name} removed`, undo: () => set(prev) });
  };
  const mealOf = (e) => e.meal || 's';
  const yLog = daily[addDays(date, -1)]?.food || [];
  const copyMeal = (m) => {
    const items = yLog.filter((e) => mealOf(e) === m).map((e) => ({ ...e, k: rid(), meal: m }));
    if (items.length) addFoods(items, `Copied yesterday's ${MEALS.find((x) => x[0] === m)[1].toLowerCase()} (${items.length} item${items.length > 1 ? 's' : ''})`);
  };

  const [calc, setCalc] = useState(null); // 'food' | 'target'
  const kgDay = weightOn(body, date);
  const burnW = sessionBurn(data.sessions[date], kgDay), burnC = cardioBurn(cardio, kgDay), burnS = stepsBurn(d.steps, kgDay);
  const burnT = (burnW?.kcal || 0) + (burnC || 0) + (burnS || 0);
  const kcal = num(d.kcal) || 0, prot = num(d.protein) || 0, steps = num(d.steps) || 0;
  const left = settings.kcal ? settings.kcal - kcal : null;

  // Score and the 7-day strip.
  const strip = Array.from({ length: 7 }, (_, i) => { const k = addDays(date, i - 6); return { k, s: dayScore(data, k) }; });
  const score = strip[6].s;
  let streak = 0;
  for (let i = 0; i < 400; i++) { const k = addDays(date, -i); const s = dayScore(data, k); if (s != null && s >= 80) streak++; else if (i === 0) continue; else break; }

  // Check-in collapses once weight, sleep and energy are in.
  const ciDone = num(wt) != null && num(d.sleep) != null && !!d.energy;
  const [ciOpen, setCiOpen] = useState(false);
  useEffect(() => { setCiOpen(false); }, [date]);
  const [waterOpen, setWaterOpen] = useState(false);
  const waterDone = settings.water && water >= settings.water;
  const [cardioOpen, setCardioOpen] = useState(false);

  // Evening nudge: what's left and what would close the protein gap.
  const isToday = date === today();
  const evening = isToday && new Date().getHours() >= 20;
  const pGap = settings.protein ? settings.protein - prot : 0;
  const pFix = pGap > 5 ? [...foodsAll].filter((f) => f.protein >= 6 && (left == null || f.kcal <= Math.max(left, 0) + 150)).sort((a, b) => b.protein / Math.max(b.kcal, 1) - a.protein / Math.max(a.kcal, 1)).slice(0, 2) : [];

  const glassTap = useLongPress(() => { set({ water: String(water + 2) }); showToast({ msg: '+500 ml (2 glasses)' }); }, () => set({ water: String(water + 1) }));

  const rings = [
    { k: 'kcal', name: 'Calories', v: kcal, t: settings.kcal, u: 'kcal', r: 52, cls: kcal > (settings.kcal || 1e9) * 1.05 ? 'over' : 'c1' },
    { k: 'protein', name: 'Protein', v: prot, t: settings.protein, u: 'g', r: 41, cls: 'c2' },
    { k: 'water', name: 'Water', v: water, t: settings.water, u: 'glasses', r: 30, cls: 'c3' },
    { k: 'steps', name: 'Steps', v: steps, t: settings.steps, u: '', r: 19, cls: 'c4' },
  ];

  return (
    <div className="page">
      <h1 className="ttl">{tx('Daily')}</h1>
      <div className="datebar">
        <button className="icon" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day">‹</button>
        <label className="datepick">
          <span>{isToday ? 'Today' : prettyDate(date, { weekday: 'long' })}</span>
          <strong>{prettyDate(date, { day: 'numeric', month: 'long' })}</strong>
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Log date" />
        </label>
        <button className="icon" onClick={() => setDate(addDays(date, 1))} aria-label="Next day">›</button>
      </div>

      <div className="card dhero">
        <div className="rings">
          <svg viewBox="0 0 120 120" width="150" height="150" role="img" aria-label={rings.map((g) => `${g.name} ${Math.round(g.v)} of ${g.t}`).join(', ')}>
            {rings.map((g) => <Ring key={g.k} r={g.r} w="9" pct={g.t ? g.v / g.t : 0} cls={g.cls} />)}
          </svg>
          <ul className="rleg">
            {rings.map((g) => (
              <li key={g.k} className={g.cls}>
                <i />
                <span>{g.name}</span>
                <b>{g.k === 'steps' ? fmtK(Math.round(g.v)) : Math.round(g.v)}<small>/{g.k === 'steps' ? fmtK(g.t) : g.t}{g.u && g.k !== 'water' ? ` ${g.u}` : ''}</small></b>
              </li>
            ))}
          </ul>
        </div>
        <div className="scorerow">
          <div className="score">
            <b>{score ?? '–'}</b>
            <span>day score{streak ? ` · ${streak}-day streak 🔥` : ''}</span>
          </div>
          <div className="strip" aria-label="Last 7 days, days scoring 80 or more are filled">
            {strip.map((x) => (
              <button key={x.k} className={'sd' + (x.s != null && x.s >= 80 ? ' hit' : x.s != null ? ' part' : '') + (x.k === date ? ' cur' : '')} onClick={() => setDate(x.k)} aria-label={`${prettyDate(x.k, { weekday: 'long' })}: ${x.s ?? 'nothing logged'}`}>
                <i style={{ '--h': `${x.s || 0}%` }} />
                <span>{prettyDate(x.k, { weekday: 'narrow' })}</span>
              </button>
            ))}
          </div>
        </div>
        <details className="howsc"><summary>How the score works</summary><p className="fine">Protein 30, sleep 20 (7 h is full marks), active 20 (a workout, 20+ min cardio, or your step goal), calories within 25% of target 20, water 10. Days of 80+ count toward your streak. Tap a bar to open that day.</p></details>
      </div>

      {evening && (pGap > 5 || (left != null && left > 150) || (settings.water && water < settings.water)) && (
        <div className="card evening">
          <h3 className="ch">Tonight</h3>
          <ul>
            {pGap > 5 && <li><b>Protein {prot} of {settings.protein} g</b>{pFix.length ? <> — have {pFix.map((f) => f.name.toLowerCase()).join(' or ')} to close the gap.</> : ' — add a protein-rich snack.'}
              {pFix.map((f) => <button key={f.k} className="pill xs" onClick={() => addFood(f)}>+ {f.name}</button>)}</li>}
            {left != null && left > 150 && <li><b>{left} kcal left</b> for today.</li>}
            {settings.water && water < settings.water && <li><b>{settings.water - water} more glass{settings.water - water > 1 ? 'es' : ''}</b> of water to hit your goal.</li>}
          </ul>
        </div>
      )}

      {ciDone && !ciOpen ? (
        <button className="card ciline" onClick={() => setCiOpen(true)} aria-label="Edit check-in">
          <span className="ok">✓</span>
          <span><b>{wt} kg</b> · {d.sleep} h sleep · {FACES[(num(d.energy) || 3) - 1]}{steps ? ` · ${fmtK(steps)} steps` : ''}</span>
          <small>Edit</small>
        </button>
      ) : (
        <div className="card">
          <div className="row between"><h3 className="ch">Check-in</h3>{ciDone && <button className="pill xs" onClick={() => setCiOpen(false)}>Done</button>}</div>
          <div className="wstep">
            <span className="fine">Morning weight</span>
            <div className="wrow">
              <button className="stp" onClick={() => stepW(-0.1)} aria-label="Weight down 0.1 kg">−</button>
              <label className="wval">
                <input ref={wRef} inputMode="decimal" value={wt} placeholder={prevW != null ? String(prevW) : '—'} onChange={(e) => setWt(e.target.value.replace(',', '.'))} onBlur={() => commitWeight()} aria-label="Morning weight in kg" />
                <em>kg</em>
              </label>
              <button className="stp" onClick={() => stepW(0.1)} aria-label="Weight up 0.1 kg">+</button>
            </div>
            {prevW != null && wt === '' && <button className="pill xs" onClick={() => { wDirty.current = true; setWt(String(prevW)); }}>Same as last time ({prevW})</button>}
          </div>
          <div className="slrow">
            <div className="row between"><span className="fine">Sleep</span><b className="slv">{num(d.sleep) != null ? `${d.sleep} h` : '—'}</b></div>
            <input type="range" min="3" max="11" step="0.5" value={num(d.sleep) ?? 7} onChange={(e) => set({ sleep: e.target.value })} aria-label="Hours of sleep" className="slider" style={{ '--p': `${(((num(d.sleep) ?? 7) - 3) / 8) * 100}%` }} />
          </div>
          <div className="energy">
            <span className="fine">Energy</span>
            <div className="faces" role="radiogroup" aria-label="Energy">
              {FACES.map((f, i) => {
                const k = String(i + 1); const on = String(d.energy) === k;
                return <button key={k} role="radio" aria-checked={on} aria-label={FACE_NAMES[i]} className={on ? 'on' : ''} onClick={() => set({ energy: on ? '' : k })}>{f}</button>;
              })}
            </div>
          </div>
          <div className="bgrid mt"><NumField label="Steps" value={d.steps} onChange={(v) => set({ steps: v })} /></div>
        </div>
      )}

      <div className="card">
        <div className="row between"><h3 className="ch">Meals</h3><span className="fine">{kcal} kcal · {prot} g protein</span></div>
        {left != null && <p className="fine">{left >= 0 ? `${left} kcal left today` : `${-left} kcal over today's target`}</p>}
        <div className="mealseg" role="tablist" aria-label="Add food to">
          {MEALS.map(([k, l]) => <button key={k} role="tab" aria-selected={meal === k} className={meal === k ? 'on' : ''} onClick={() => setMeal(k)}>{l}</button>)}
        </div>
        {MEALS.map(([k, l]) => {
          const items = log.filter((e) => mealOf(e) === k);
          const yItems = yLog.filter((e) => mealOf(e) === k);
          if (!items.length && !(k === meal && yItems.length && isToday)) return null;
          return (
            <div key={k} className={'meal' + (k === meal ? ' cur' : '')}>
              <div className="mh"><b>{l}</b><span>{Math.round(items.reduce((a, e) => a + e.kcal, 0))} kcal · {Math.round(items.reduce((a, e) => a + e.protein, 0))} g</span></div>
              {items.map((e) => <FoodItem key={e.k} e={e} onRemove={() => removeFood(e)} />)}
              {!items.length && yItems.length > 0 && <button className="copyy" onClick={() => copyMeal(k)}>↺ Copy yesterday's {l.toLowerCase()} · {yItems.map((e) => e.name).slice(0, 3).join(', ')}{yItems.length > 3 ? '…' : ''}</button>}
            </div>
          );
        })}
        {!log.length && !(yLog.some((e) => mealOf(e) === meal) && isToday) && <p className="fine mealempty">Nothing logged yet. Tap a food below to add it to {MEALS.find((m) => m[0] === meal)[1].toLowerCase()}.</p>}

        <div className="row between mt"><strong>Quick add</strong><button className="pill xs" onClick={() => setEditFoods(!editFoods)}>{editFoods ? 'Done' : 'Edit foods'}</button></div>
        <div className="foods">
          {shownFoods.map((f) => (
            <div key={f.k} className="food">
              <button className="fadd" onClick={() => addFood(f)} aria-label={`Add ${f.name}`}><span>{f.name}</span><small>{f.kcal} kcal · {f.protein} g{used[f.name] ? <em> · ×{used[f.name]}</em> : null}</small></button>
              {editFoods ? <button className="icon sm" aria-label={`Delete ${f.name}`} onClick={() => setSettings((st) => { st.foods = (st.foods || DEFAULT_FOODS).filter((x) => x.k !== f.k); })}>×</button>
                : <button className="pill xs" onClick={() => addFood(f, 2)} aria-label={`Add 2 × ${f.name}`}>×2</button>}
            </div>
          ))}
        </div>
        {!editFoods && foods.length > 8 && <button className="cue" onClick={() => setAllFoods(!allFoods)}>{allFoods ? 'Show fewer' : `Show all ${foods.length} foods`}</button>}
        {editFoods && (
          <form className="cform" onSubmit={(e) => { e.preventDefault(); if (!nf.name.trim() || num(nf.kcal) == null) return; setSettings((st) => { st.foods = [...(st.foods || DEFAULT_FOODS), { k: rid(), name: nf.name.trim(), kcal: num(nf.kcal), protein: num(nf.protein) || 0 }]; }); setNf({ name: '', kcal: '', protein: '' }); }}>
            <label className="fld2"><span>Food or meal</span><div><input value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} placeholder="e.g. Lunch plate" /></div></label>
            <NumField label="Calories" unit="kcal" value={nf.kcal} onChange={(v) => setNf({ ...nf, kcal: v })} />
            <NumField label="Protein" unit="g" value={nf.protein} onChange={(v) => setNf({ ...nf, protein: v })} />
            <button className="btn" type="submit">Save food</button>
          </form>
        )}
        <div className="row calbtns">
          <button className="btn sm" onClick={() => setCalc('food')}>Food calculator</button>
          <button className="btn ghost sm" onClick={() => setCalc('target')}>{settings.calc ? 'Recalculate my target' : 'Work out my target'}</button>
        </div>
        <button className="cue" onClick={() => setTotalsOpen(!totalsOpen)} aria-expanded={totalsOpen}>{totalsOpen ? 'Hide totals' : 'Type totals instead ›'}</button>
        {totalsOpen && (
          <div className="bgrid">
            <NumField label="Calories" unit="kcal" value={d.kcal} onChange={(v) => set({ kcal: v })} step={[100, 250, 500]} />
            <NumField label="Protein" unit="g" value={d.protein} onChange={(v) => set({ protein: v })} step={[10, 25, 40]} />
          </div>
        )}
        {calc === 'food' && <FoodCalcSheet onClose={() => setCalc(null)}
          onAdd={(f) => { addFood({ ...f }, 1); }}
          onSave={(f) => { setSettings((st) => { st.foods = [...(st.foods || DEFAULT_FOODS), { k: rid(), name: f.name, kcal: f.kcal, protein: f.protein }]; }); showToast({ msg: `${f.name} saved to quick add` }); }} />}
        {calc === 'target' && <TargetSheet data={data} setSettings={setSettings} showToast={showToast} onClose={() => setCalc(null)} />}
      </div>

      {waterDone && !waterOpen ? (
        <button className="card ciline" onClick={() => setWaterOpen(true)} aria-label="Edit water">
          <span className="ok wat">✓</span><span><b>Water</b> · {water} of {settings.water} glasses</span><small>Edit</small>
        </button>
      ) : (
        <div className="card">
          <div className="row between">
            <h3 className="ch">Water</h3>
            <span className="fine">{water} / {settings.water} glasses · {(water * 0.25).toFixed(water % 4 ? 2 : 1).replace(/0$/, '')} L</span>
          </div>
          <div className="glasses" aria-label={`${water} of ${settings.water} glasses`}>
            {Array.from({ length: Math.max(settings.water, water) }, (_, k) => (
              <button key={k} className={'glass' + (k < water ? ' on' : '') + (k === water - 1 ? ' last' : '')} onClick={() => set({ water: String(k < water ? k : k + 1) })} aria-label={`Set water to ${k < water ? k : k + 1} glasses`}><i /></button>
            ))}
          </div>
          <div className="row">
            <button className="pill" onClick={() => set({ water: String(Math.max(0, water - 1)) })}>− Glass</button>
            <button className="pill solid" {...glassTap}>+ Glass</button>
            <span className="fine">Hold + for 500 ml</span>
          </div>
        </div>
      )}

      <div className="card">
        <div className="row between"><h3 className="ch">Cardio</h3>{!cardioOpen && <button className="pill xs" onClick={() => setCardioOpen(true)}>+ Add cardio</button>}</div>
        {!cardio.length && !cardioOpen && <p className="fine">No cardio logged{isToday ? ' today' : ''}.</p>}
        {cardio.map((c, k) => (
          <div key={c.k} className="hrow">
            <span>{c.type}</span>
            <span className="hsets"><b>{c.min} min</b>{c.km ? <b>{c.km} km</b> : null}{c.hr ? <b>{c.hr} bpm</b> : null}
              <button className="icon sm" aria-label={`Remove ${c.type}`} onClick={() => { const prev = cardio; set({ cardio: cardio.filter((_, j) => j !== k) }); showToast({ msg: `${c.type} removed`, undo: () => set({ cardio: prev }) }); }}>×</button>
            </span>
          </div>
        ))}
        {cardioOpen && (
          <>
            <form className="cform" onSubmit={(e) => { e.preventDefault(); if (!num(cf.min)) return; set({ cardio: [...cardio, { k: rid(), ...cf }] }); setCf({ ...cf, min: '', km: '', hr: '' }); setCardioOpen(false); }}>
              <label className="fld2"><span>Type</span><div><select value={cf.type} onChange={(e) => setCf({ ...cf, type: e.target.value })}>{['Walk', 'Incline walk', 'Cycling', 'Run', 'Elliptical', 'Swim', 'Sport', 'Other'].map((o) => <option key={o}>{o}</option>)}</select></div></label>
              <NumField label="Minutes" value={cf.min} onChange={(v) => setCf({ ...cf, min: v })} />
              <NumField label="Distance" unit="km" value={cf.km} onChange={(v) => setCf({ ...cf, km: v })} />
              <NumField label="Avg heart rate" unit="bpm" value={cf.hr} onChange={(v) => setCf({ ...cf, hr: v })} />
              <div className="row"><button className="btn" type="submit">Add</button><button type="button" className="btn ghost" onClick={() => setCardioOpen(false)}>Cancel</button></div>
            </form>
            <p className="fine">Heart rate is typed in from your watch. A website can't read watch data directly.</p>
          </>
        )}
      </div>

      <div className="card">
        <h3 className="ch">Calories burned</h3>
        {kgDay ? (
          <>
            <div className="tiles">
              <div className="tile"><b>{burnT || '–'}</b><span>active total</span></div>
              <div className="tile"><b>{burnW ? burnW.kcal : '–'}</b><span>workout{burnW ? ` · ${burnW.mins} min` : ''}</span></div>
              <div className="tile"><b>{burnC || '–'}</b><span>cardio</span></div>
              <div className="tile"><b>{burnS || '–'}</b><span>steps</span></div>
            </div>
            <p className="fine">Estimates from your weight ({kgDay} kg), time and activity type. Your daily target already allows for normal training, so don't eat these back.</p>
          </>
        ) : <p className="fine">Log your weight once and the app can estimate what workouts, cardio and steps burn.</p>}
      </div>

      <div className="card">
        <h3 className="ch">Last 7 days</h3>
        <div className="tiles">
          <div className="tile"><b>{wAvg('kcal') != null ? Math.round(wAvg('kcal')) : '–'}</b><span>avg kcal · goal {settings.kcal}</span></div>
          <div className="tile"><b>{wAvg('protein') != null ? Math.round(wAvg('protein')) : '–'}</b><span>avg protein g · goal {settings.protein}</span></div>
          <div className="tile"><b>{wAvg('sleep') != null ? r1(wAvg('sleep')) : '–'}</b><span>avg sleep h</span></div>
          <div className="tile"><b>{wAvg('steps') != null ? fmtK(Math.round(wAvg('steps'))) : '–'}</b><span>avg steps · goal {fmtK(settings.steps)}</span></div>
          <div className="tile"><b>{cMin}</b><span>cardio minutes</span></div>
          <div className="tile"><b>{wAvg('water') != null ? r1(wAvg('water')) : '–'}</b><span>avg glasses of water</span></div>
        </div>
      </div>
    </div>
  );
}

// A logged food. Swipe left (or tap ×) to remove.
function FoodItem({ e, onRemove }) {
  const [dx, setDx] = useState(0);
  const st = useRef(null);
  return (
    <div className="fitem" onPointerDown={(ev) => { st.current = { x: ev.clientX, y: ev.clientY }; }}
      onPointerMove={(ev) => { if (!st.current) return; const x = ev.clientX - st.current.x; if (Math.abs(ev.clientY - st.current.y) > 24) { st.current = null; setDx(0); return; } setDx(Math.min(0, x)); }}
      onPointerUp={() => { if (dx < -90) onRemove(); setDx(0); st.current = null; }} onPointerCancel={() => { setDx(0); st.current = null; }}
      style={{ transform: dx ? `translateX(${dx}px)` : undefined, opacity: dx < -90 ? 0.4 : 1 }}>
      <span>{e.qty > 1 ? `${e.qty} × ` : ''}{e.name}</span>
      <span className="hsets"><b>{Math.round(e.kcal)} kcal</b><b>{Math.round(e.protein)} g</b><button className="icon sm" aria-label={`Remove ${e.name}`} onClick={onRemove}>×</button></span>
    </div>
  );
}

/* ───────────────────────── History ───────────────────────── */

function Heatmap({ sessions, weeks = 18 }) {
  const t = today();
  const start = addDays(weekStart(t), -7 * (weeks - 1));
  const sets = {};
  for (const s of Object.values(sessions)) sets[s.date] = sessionStats(s).sets;
  const cells = [];
  for (let k = 0; k < weeks * 7; k++) {
    const d = addDays(start, k);
    const n = sets[d] || 0;
    const lv = d > t ? 'f' : n === 0 ? 0 : n < 8 ? 1 : n < 16 ? 2 : 3;
    cells.push(<i key={d} className={'hm l' + lv} title={`${prettyDate(d)}: ${n} sets`} />);
  }
  const months = [];
  for (let w = 0; w < weeks; w++) { const d = addDays(start, w * 7); if (w === 0 || d.slice(8) <= '07') months.push({ w, m: parseDate(d).toLocaleDateString(undefined, { month: 'short' }) }); }
  return (
    <div className="heat">
      <div className="hmonths" style={{ gridTemplateColumns: `repeat(${weeks}, 1fr)` }}>{months.map((m) => <span key={m.w} style={{ gridColumn: m.w + 1 }}>{m.m}</span>)}</div>
      <div className="hgrid" style={{ gridTemplateColumns: `repeat(${weeks}, 1fr)` }}>{cells}</div>
      <div className="hleg"><span>Less</span><i className="hm l0" /><i className="hm l1" /><i className="hm l2" /><i className="hm l3" /><span>More sets</span></div>
    </div>
  );
}

function History({ data, openDate }) {
  const { settings, sessions, daily } = data;
  const list = Object.values(sessions).filter((s) => sessionStats(s).sets > 0).sort((a, b) => (a.date < b.date ? 1 : -1));
  const [open, setOpen] = useState(null);
  const life = useMemo(() => {
    let vol = 0, sets = 0, reps = 0, mins = 0; const freq = {};
    for (const s of list) {
      const st = sessionStats(s); vol += st.vol; sets += st.sets; reps += st.reps;
      if (s.startedAt && s.finishedAt) mins += (s.finishedAt - s.startedAt) / 60000;
      s.exercises.forEach((e) => { if (doneSets(e).length) freq[e.name] = (freq[e.name] || 0) + 1; });
    }
    const fav = Object.entries(freq).sort((a, b) => b[1] - a[1])[0];
    return { vol, sets, reps, mins: Math.round(mins), fav, first: list[list.length - 1]?.date };
  }, [list]);
  // Week streak: consecutive weeks (this one included if it already meets the goal) with at least the weekly goal.
  const perWeek = {};
  list.forEach((s) => { const w = weekStart(s.date); perWeek[w] = (perWeek[w] || 0) + 1; });
  const goal = Math.max(1, settings.weeklyGoal);
  let streak = 0; let w = weekStart(today());
  if ((perWeek[w] || 0) < goal) w = addDays(w, -7);
  while ((perWeek[w] || 0) >= goal) { streak++; w = addDays(w, -7); }
  const last4 = [0, 1, 2, 3].reduce((a, k) => a + Math.min(goal, perWeek[addDays(weekStart(today()), -7 * (k + 1))] || 0), 0);
  const consistency = Math.round((last4 / (goal * 4)) * 100);
  return (
    <div className="page">
      <h1 className="ttl">{tx('History')}</h1>
      <div className="card">
        <div className="row between"><h3 className="ch">Training days</h3><span className="fine">Last 18 weeks</span></div>
        <Heatmap sessions={sessions} />
        <div className="tiles mt">
          <div className="tile"><b>{streak}</b><span>week streak at {goal}+ sessions</span></div>
          <div className="tile"><b>{consistency}%</b><span>consistency, last 4 full weeks</span></div>
        </div>
      </div>
      <div className="card">
        <h3 className="ch">Lifetime</h3>
        <div className="tiles">
          <div className="tile"><b>{list.length}</b><span>sessions{life.first ? ` since ${prettyDate(life.first, { day: 'numeric', month: 'short' })}` : ''}</span></div>
          <div className="tile"><b>{life.vol >= 1000 ? `${r1(life.vol / 1000)}t` : `${life.vol} kg`}</b><span>total lifted</span></div>
          <div className="tile"><b>{fmtK(life.sets)}</b><span>sets · {fmtK(life.reps)} reps</span></div>
          <div className="tile"><b>{life.mins >= 60 ? `${r1(life.mins / 60)}h` : `${life.mins}m`}</b><span>time training</span></div>
          {life.fav && <div className="tile wide"><b className="sm">{life.fav[0]}</b><span>favourite exercise · {life.fav[1]} sessions</span></div>}
        </div>
      </div>
      {!list.length && <div className="card empty">No sessions yet. Tick your first set on the Workout tab.</div>}
      {list.map((s) => {
        const st = sessionStats(s);
        const isOpen = open === s.date;
        const dl = daily[s.date];
        return (
          <section key={s.date} className="card hist">
            <button className="histh" onClick={() => setOpen(isOpen ? null : s.date)} aria-expanded={isOpen}>
              <div>
                <div className="hd">{prettyDate(s.date)}{s.deload ? ' · deload' : ''}{s.home ? ' · home' : ''}</div>
                <div className="ht">{s.title}</div>
              </div>
              <div className="hs">
                <span>{s.finishedAt ? '✓ ' : ''}{st.sets} sets{s.startedAt && s.finishedAt ? ` · ${Math.round((s.finishedAt - s.startedAt) / 60000)} min` : ''}</span>
                <span>{st.vol.toLocaleString()} kg</span>
                {s.painAfter !== '' && <span className={num(s.painAfter) >= 6 ? 'pbad' : num(s.painAfter) >= 3 ? 'pmid' : ''}>Back {s.painBefore || '–'}→{s.painAfter}</span>}
                {dl && (dl.sleep || dl.energy) && <span>{dl.sleep ? `Sleep ${dl.sleep}h` : ''}{dl.sleep && dl.energy ? ' · ' : ''}{dl.energy ? `Energy ${dl.energy}/5` : ''}</span>}
              </div>
            </button>
            {isOpen && (
              <div className="histb">
                {s.exercises.filter((e) => e.sets.some((x) => x.done)).map((e) => (
                  <div key={e.k} className="hrow">
                    <span>{e.name}{e.swappedFrom ? <small className="fine"> (swap for {e.swappedFrom})</small> : e.homeFrom ? <small className="fine"> (home, for {e.homeFrom})</small> : null}</span>
                    <span className="hsets">{e.sets.filter((x) => x.done).map((x, i) => <b key={i} className={x.t ? 'tt' : ''}>{x.t ? `${TYPE_TAG[x.t]} ` : ''}{num(x.w) ? `${x.w}×` : ''}{x.r}{x.rir !== '' && x.rir != null ? ` @${x.rir}` : ''}</b>)}</span>
                  </div>
                ))}
                {s.notes && <p className="hn">{s.notes}</p>}
                <button className="btn ghost sm" onClick={() => openDate(s.date)}>Open in Workout</button>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

/* ───────────────────────── Progress ───────────────────────── */

// A front and back body, each region coloured by this week's hard sets against the muscle's weekly target.
const MAP_FRONT = [
  ['Traps', 'path', 'M86 54 L100 51 L114 54 L124 61 L76 61 Z'],
  ['Front delts', 'ellipse', [67, 72, 11, 12]], ['Front delts', 'ellipse', [133, 72, 11, 12]],
  ['Side delts', 'ellipse', [56, 76, 6, 12]], ['Side delts', 'ellipse', [144, 76, 6, 12]],
  ['Chest', 'path', 'M99 63 L79 64 Q71 78 78 92 Q90 99 99 95 Z'], ['Chest', 'path', 'M101 63 L121 64 Q129 78 122 92 Q110 99 101 95 Z'],
  ['Core', 'rect', [87, 99, 26, 60, 8]], ['Core', 'path', 'M79 97 Q74 122 81 158 L85 158 L85 99 Z'], ['Core', 'path', 'M121 97 Q126 122 119 158 L115 158 L115 99 Z'],
  ['Biceps', 'ellipse', [59, 104, 9, 20]], ['Biceps', 'ellipse', [141, 104, 9, 20]],
  ['Forearms', 'ellipse', [53, 147, 8, 22]], ['Forearms', 'ellipse', [147, 147, 8, 22]],
  ['Quads', 'ellipse', [87, 222, 14, 40]], ['Quads', 'ellipse', [113, 222, 14, 40]],
  ['Calves', 'ellipse', [87, 300, 8, 29]], ['Calves', 'ellipse', [113, 300, 8, 29]],
];
const MAP_BACK = [
  ['Traps', 'path', 'M100 50 L123 61 L100 98 L77 61 Z'],
  ['Rear delts', 'ellipse', [67, 72, 11, 12]], ['Rear delts', 'ellipse', [133, 72, 11, 12]],
  ['Side delts', 'ellipse', [56, 76, 6, 12]], ['Side delts', 'ellipse', [144, 76, 6, 12]],
  ['Upper back', 'path', 'M79 68 L95 78 L95 104 L82 100 Z'], ['Upper back', 'path', 'M121 68 L105 78 L105 104 L118 100 Z'],
  ['Lats', 'path', 'M79 102 Q72 120 85 146 L96 148 L96 108 Z'], ['Lats', 'path', 'M121 102 Q128 120 115 146 L104 148 L104 108 Z'],
  ['Triceps', 'ellipse', [59, 104, 9, 20]], ['Triceps', 'ellipse', [141, 104, 9, 20]],
  ['Forearms', 'ellipse', [53, 147, 8, 22]], ['Forearms', 'ellipse', [147, 147, 8, 22]],
  ['Glutes', 'ellipse', [88, 172, 14, 14]], ['Glutes', 'ellipse', [112, 172, 14, 14]],
  ['Hamstrings', 'ellipse', [87, 226, 13, 34]], ['Hamstrings', 'ellipse', [113, 226, 13, 34]],
  ['Calves', 'ellipse', [87, 298, 11, 28]], ['Calves', 'ellipse', [113, 298, 11, 28]],
];
// The parts that aren't trained muscles: head, hands, hips, knees and feet.
const BODY_BASE = <>
  <circle cx="100" cy="28" r="16" /><rect x="93" y="42" width="14" height="12" rx="4" />
  <rect x="72" y="58" width="56" height="104" rx="22" /><path d="M78 158 L122 158 L126 186 L74 186 Z" />
  <rect x="49" y="62" width="20" height="56" rx="10" /><rect x="131" y="62" width="20" height="56" rx="10" />
  <rect x="45" y="122" width="16" height="52" rx="8" /><rect x="139" y="122" width="16" height="52" rx="8" />
  <circle cx="52" cy="180" r="7" /><circle cx="148" cy="180" r="7" />
  <rect x="72" y="180" width="28" height="88" rx="13" /><rect x="100" y="180" width="28" height="88" rx="13" />
  <rect x="77" y="264" width="20" height="72" rx="9" /><rect x="103" y="264" width="20" height="72" rx="9" />
  <ellipse cx="86" cy="342" rx="11" ry="6" /><ellipse cx="114" cy="342" rx="11" ry="6" />
</>;
const heatCls = (n, t) => (!n ? 'h0' : !t ? 'h2' : n / t < 0.5 ? 'h1' : n / t < 1 ? 'h15' : n / t <= 1.6 ? 'h2' : 'h3');
function HeatBody({ parts, counts, tg, pick, setPick, label, cls, aria }) {
  return (
    <figure className="heatfig">
      <svg viewBox="40 0 120 352" role="img" aria-label={`${label} muscles`}>
        <g className="hbase">{BODY_BASE}</g>
        {parts.map(([m, kind, a], i) => {
          const p = { key: i, className: 'hm ' + (cls ? cls(m) : heatCls(counts[m] || 0, tg[m] || 0)) + (pick === m ? ' sel' : ''), onClick: () => setPick(pick === m ? null : m), role: 'button', tabIndex: 0, 'aria-label': aria ? aria(m) : `${m}: ${counts[m] || 0} sets`, onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPick(pick === m ? null : m); } } };
          return kind === 'path' ? <path {...p} d={a} /> : kind === 'rect' ? <rect {...p} x={a[0]} y={a[1]} width={a[2]} height={a[3]} rx={a[4]} /> : <ellipse {...p} cx={a[0]} cy={a[1]} rx={a[2]} ry={a[3]} />;
        })}
      </svg>
      <figcaption>{label}</figcaption>
    </figure>
  );
}
function MuscleMap({ data }) {
  const [mode, setMode] = useState('rec');
  return (
    <>
      <div className="seg2 mmode" role="tablist">
        {[['rec', 'Recovery now'], ['sets', 'Sets per week']].map(([k, l]) => <button key={k} role="tab" aria-selected={mode === k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{l}</button>)}
      </div>
      {mode === 'rec' ? <RecoveryMap data={data} /> : <SetsMap data={data} />}
    </>
  );
}
const REC_CLS = { fresh: 'r0', mid: 'r1', low: 'r2' };
function RecoveryMap({ data }) {
  const { settings, sessions } = data;
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(id); }, []);
  const rec = useMemo(() => recoveryOf(sessions, settings, now), [sessions, settings, now]);
  const [pick, setPick] = useState(null);
  const [flow, setFlow] = useState(null);
  const ms = Object.keys(rec);
  const sore = ms.filter((m) => rec[m].st !== 'fresh').sort((a, b) => rec[a].pct - rec[b].pct);
  const fresh = ms.filter((m) => rec[m].st === 'fresh' && (rec[m].last || rec[m].pct < 100));
  const untrained = ms.filter((m) => !rec[m].last && rec[m].pct >= 100);
  const sel = pick && rec[pick] ? { m: pick, ...rec[pick] } : null;
  const ago = (at) => { const h = Math.round((now - at) / 3600e3); return h < 1 ? 'under an hour ago' : h < 36 ? `${h} h ago` : `${Math.round(h / 24)} days ago`; };
  return (
    <>
      <div className="card">
        <div className="row between"><strong>How recovered each muscle is</strong><small className="fine">Updated {new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small></div>
        <div className="heatwrap">
          <HeatBody parts={MAP_FRONT} counts={{}} tg={{}} pick={pick} setPick={setPick} label="Front" cls={(m) => (rec[m] ? REC_CLS[rec[m].st] + (!rec[m].last && rec[m].pct >= 100 ? ' rn' : '') : 'h0')} aria={(m) => `${m}: ${rec[m]?.pct ?? 100}% recovered`} />
          <HeatBody parts={MAP_BACK} counts={{}} tg={{}} pick={pick} setPick={setPick} label="Back" cls={(m) => (rec[m] ? REC_CLS[rec[m].st] + (!rec[m].last && rec[m].pct >= 100 ? ' rn' : '') : 'h0')} aria={(m) => `${m}: ${rec[m]?.pct ?? 100}% recovered`} />
        </div>
        <div className="heatkey" aria-hidden="true"><span><i className="r0" />Ready</span><span><i className="r1" />Recovering</span><span><i className="r2" />Still sore</span><span><i className="h0" />Not trained in 7 days</span></div>
        {sel ? (
          <div className="heatsel">
            <div className="row between"><strong>{sel.m}</strong><span className={'rtag ' + REC_CLS[sel.st]}><b>{sel.pct}%</b> · {sel.last || sel.pct < 100 ? REC_NAME[sel.st] : 'Fresh'}</span></div>
            <div className="mbar rbar"><i className={REC_CLS[sel.st]} style={{ width: sel.pct + '%' }} /></div>
            <p className="fine">{sel.last ? `Last trained ${prettyDate(sel.last.date)}, ${sel.last.sets} hard set${sel.last.sets > 1 ? 's' : ''}, finished ${ago(sel.last.at)}.` : sel.pct < 100 ? 'No direct sets lately, but it helped out in other lifts.' : 'No hard sets in the last 7 days.'} {sel.st === 'fresh' ? 'Good to train hard.' : `Fully ready ${readyIn(sel.ready)}. Light work is fine before then.`}</p>
            {sel.st !== 'fresh' && (STRETCH_FOR[sel.m] || []).length > 0 && <button className="btn ghost sm" onClick={() => setFlow({ title: `${sel.m} stretch`, rows: cooldownFor([sel.m]) })}>▶ Stretch {sel.m.toLowerCase()} · {flowMins(flowSteps(cooldownFor([sel.m])))} min</button>}
          </div>
        ) : <p className="fine">Tap a muscle for details. Each hard set adds fatigue that fades over 1–3 days. Bigger muscles take longer, and sets taken close to failure count for more.</p>}
      </div>
      {sore.length > 0 && (
        <div className="card">
          <strong>Recovering</strong>
          <div className="behind">{sore.map((m) => <button key={m} className={'pill xs ' + REC_CLS[rec[m].st]} onClick={() => setPick(m)}>{m} <b>{rec[m].pct}%</b></button>)}</div>
          <p className="fine">{sore.length > 1 ? 'Stretching won\'t speed up recovery much, but it can ease the stiffness.' : 'Light movement and a stretch can ease the stiffness.'}</p>
          <button className="btn sm" onClick={() => setFlow({ title: 'Recovery stretch', rows: cooldownFor(sore) })}>▶ Stretch the sore muscles · {flowMins(flowSteps(cooldownFor(sore)))} min</button>
        </div>
      )}
      {(fresh.length > 0 || untrained.length > 0) && (
        <div className="card">
          <strong>Ready to train</strong>
          <div className="behind">{[...fresh, ...untrained].map((m) => <button key={m} className={'pill xs r0' + (!rec[m].last && rec[m].pct >= 100 ? ' rn' : '')} onClick={() => setPick(m)}>{m}</button>)}</div>
        </div>
      )}
      <p className="fine">An estimate from your logged sets, not a measurement. If a muscle still feels sore or weak, trust that over the map.</p>
      {flow && <FlowPlayer title={flow.title} rows={flow.rows} onClose={() => setFlow(null)} onDone={() => setFlow(null)} />}
    </>
  );
}
function SetsMap({ data }) {
  const { settings, sessions } = data;
  const [wk, setWk] = useState(0);
  const [pick, setPick] = useState(null);
  const [mode, setMode] = useState(() => { try { return localStorage.getItem('gymlog.mapmode') || '2d'; } catch { return '2d'; } });
  useEffect(() => { try { localStorage.setItem('gymlog.mapmode', mode); } catch { /* fine */ } }, [mode]);
  const ws = addDays(weekStart(today()), -7 * wk), we = addDays(ws, 6);
  const counts = muscleCounts(sessions, settings, ws, we);
  const tg = { ...DEFAULT_TARGETS, ...settings.muscleTargets };
  const ms = MUSCLES.filter((m) => !NOT_SETS.includes(m));
  const behind = ms.filter((m) => tg[m] && (counts[m] || 0) < tg[m]).sort((a, b) => (counts[a] || 0) / tg[a] - (counts[b] || 0) / tg[b]);
  const exFor = (m) => {
    const by = {};
    for (const s2 of Object.values(sessions)) if (s2.date >= ws && s2.date <= we) for (const ex of s2.exercises || []) {
      if (muscleOf(ex.name, settings) !== m) continue;
      const n = ex.sets.filter((x) => x.done && x.t !== 'w').length; if (n) by[ex.name] = (by[ex.name] || 0) + n;
    }
    return Object.entries(by).sort((a, b) => b[1] - a[1]);
  };
  const sel = pick && { m: pick, n: counts[pick] || 0, t: tg[pick] || 0, ex: exFor(pick) };
  return (
    <>
      <div className="card">
        <div className="row between">
          <button className="icon" onClick={() => setWk(wk + 1)} aria-label="Previous week">‹</button>
          <div className="wkl"><b>{wk === 0 ? 'This week' : wk === 1 ? 'Last week' : `${wk} weeks ago`}</b><small className="fine">{prettyDate(ws, { day: 'numeric', month: 'short' })} – {prettyDate(we, { day: 'numeric', month: 'short' })}</small></div>
          <button className="icon" onClick={() => setWk(Math.max(0, wk - 1))} disabled={wk === 0} aria-label="Next week">›</button>
        </div>
        <div className="seg2 mapmode">{[['2d', 'Map'], ['3d', '3D body']].map(([k, l]) => <button key={k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{l}</button>)}</div>
        {mode === '3d' ? <Heat3D map={heat3dOf(counts, tg)} /> : <div className="heatwrap">
          <HeatBody parts={MAP_FRONT} counts={counts} tg={tg} pick={pick} setPick={setPick} label="Front" />
          <HeatBody parts={MAP_BACK} counts={counts} tg={tg} pick={pick} setPick={setPick} label="Back" />
        </div>}
        <div className="heatkey" aria-hidden="true"><span><i className="h0" />None</span><span><i className="h1" />Under half</span><span><i className="h15" />Getting there</span><span><i className="h2" />On target</span><span><i className="h3" />Well over</span></div>
        {sel ? (
          <div className="heatsel">
            <div className="row between"><strong>{sel.m}</strong><span><b>{sel.n}</b>{sel.t ? ` / ${sel.t} sets` : ' sets'}</span></div>
            {sel.t > 0 && <div className="mbar"><i style={{ width: Math.min(100, (sel.n / sel.t) * 100) + '%' }} /></div>}
            {sel.ex.length ? <ul className="fine">{sel.ex.map(([n, c]) => <li key={n}>{n} · {c} set{c > 1 ? 's' : ''}</li>)}</ul> : <p className="fine">No sets for {sel.m.toLowerCase()} this week.</p>}
            {sel.t > sel.n && wk === 0 && <p className="fine">{sel.t - sel.n} more set{sel.t - sel.n > 1 ? 's' : ''} to hit the target{SWAPS[sel.m]?.[0] ? `, for example ${SWAPS[sel.m].slice(0, 2).join(' or ')}` : ''}.</p>}
          </div>
        ) : <p className="fine">Tap a muscle for its sets and exercises. Targets are hard sets per week, change them in Plan › Hard sets per muscle per week.</p>}
      </div>
      {behind.length > 0 && (
        <div className="card">
          <strong>{wk === 0 ? 'Still to train this week' : 'Fell short that week'}</strong>
          <div className="behind">{behind.map((m) => <button key={m} className={'pill xs ' + heatCls(counts[m] || 0, tg[m])} onClick={() => setPick(m)}>{m} <b>{counts[m] || 0}/{tg[m]}</b></button>)}</div>
        </div>
      )}
    </>
  );
}

function Overview({ data, index }) {
  const { settings, sessions, body } = data;
  const notes = useMemo(() => coachNotes(data, index), [data, index]);
  const [wk, setWk] = useState(0);
  const ws = addDays(weekStart(today()), -7 * wk);
  const counts = muscleCounts(sessions, settings, ws, addDays(ws, 6));
  const tg = { ...DEFAULT_TARGETS, ...settings.muscleTargets };
  const rows = MUSCLES.filter((m) => !NOT_SETS.includes(m) && (tg[m] || counts[m]));
  const tr = weightTrend(body);
  const bw = tr?.now;
  const lifts = Object.entries(index).filter(([, a]) => a[0].unit === 'reps' && !a[0].bw && a[0].kind === 'c').filter(([, a]) => a.some((r) => bestOf(r.sets) > 0)).sort((a, b) => b[1].length - a[1].length).slice(0, 6);
  return (
    <>
      <div className="card coach">
        <div className="row between"><h3 className="ch">Coach notes</h3><span className="fine">Automatic, from your logs</span></div>
        {notes.map((n, i) => <p key={i} className={'cn cn-' + n.cls}>{n.text}</p>)}
      </div>
      <div className="card">
        <div className="row between">
          <h3 className="ch">Sets per muscle</h3>
          <div className="seg2">
            <button className={wk === 0 ? 'on' : ''} onClick={() => setWk(0)}>This week</button>
            <button className={wk === 1 ? 'on' : ''} onClick={() => setWk(1)}>Last week</button>
          </div>
        </div>
        <p className="fine">Hard sets, warm-ups excluded. Targets and your ★ priority muscles are set in Plan.</p>
        <div className="meters">
          {rows.map((m) => <Meter key={m} label={(settings.priority || PRIORITY).includes(m) ? `${m} ★` : m} value={counts[m] || 0} target={tg[m] || 0} />)}
        </div>
      </div>
      <div className="card">
        <h3 className="ch">Strength vs bodyweight</h3>
        {!bw || !lifts.length ? <p className="fine">Log your weight and a few compound lifts to see this.</p> : (
          <>
            <p className="fine">Best estimated 1RM in the last 4 weeks ÷ your 7-day average weight ({r1(bw)} kg). These numbers can keep rising while your weight drops.</p>
            <table>
              <thead><tr><th>Lift</th><th>e1RM</th><th>×BW</th><th>Change</th></tr></thead>
              <tbody>
                {lifts.map(([k, arr]) => {
                  const mult = isDB(arr[0].name) ? 2 : 1;
                  const recent = arr.filter((r) => r.date >= addDays(today(), -28));
                  const best = recent.length ? Math.max(...recent.map((r) => bestOf(r.sets))) : bestOf(arr[arr.length - 1].sets);
                  const firstW = tr.avg7(arr[0].date) || bw;
                  const r0 = (bestOf(arr[0].sets) * mult) / firstW, rNow = (best * mult) / bw;
                  return (
                    <tr key={k}>
                      <td>{arr[arr.length - 1].name}{mult === 2 ? <small className="fine"> (both DBs)</small> : null}</td>
                      <td>{r1(best)} kg</td>
                      <td><b>{rNow.toFixed(2)}</b></td>
                      <td className={rNow - r0 >= 0 ? 'pos' : 'neg'}>{rNow - r0 >= 0 ? '+' : ''}{(rNow - r0).toFixed(2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        )}
      </div>
      <LeftRight sessions={sessions} />
    </>
  );
}

function LeftRight({ sessions }) {
  const from = addDays(today(), -27);
  const by = {};
  for (const s of Object.values(sessions)) {
    if (s.date < from) continue;
    for (const ex of s.exercises) for (const x of ex.sets) {
      if (!x.done || x.t === 'w' || x.rR == null || x.rL == null || x.rR === '' || x.rL === '') continue;
      const o = (by[ex.name] ||= { r: 0, l: 0, n: 0 });
      o.r += num(x.rR) || 0; o.l += num(x.rL) || 0; o.n++;
    }
  }
  const rows = Object.entries(by).sort((a, b) => b[1].n - a[1].n);
  return (
    <div className="card">
      <h3 className="ch">Right vs left</h3>
      {!rows.length ? <p className="fine">One-arm and one-leg exercises log right and left reps separately. Turn it on for any exercise from its ⋯ menu. Last 4 weeks show here.</p> : (
        <>
          <p className="fine">Last 4 weeks. Do the right side first and match its reps on the left, so the right arm can catch up.</p>
          <table>
            <thead><tr><th>Exercise</th><th>Right</th><th>Left</th><th>Gap</th></tr></thead>
            <tbody>{rows.map(([name, o]) => { const g = o.r - o.l; return <tr key={name}><td>{name}</td><td>{o.r}</td><td>{o.l}</td><td className={g < 0 ? 'warnt' : 'pos'}>{g > 0 ? '+' : ''}{g}{g < 0 ? ' left ahead' : ''}</td></tr>; })}</tbody>
          </table>
        </>
      )}
    </div>
  );
}

// ── Movement strength: one trend per muscle and lift type (main lifts / isolation), across every variation you rotate through. ──
// Each variation is measured only against itself and joins at the group's current level, so swapping exercises
// neither resets nor inflates the trend.
function movementGroups(index, settings) {
  const groups = {};
  for (const [k, rows] of Object.entries(index)) {
    const r0 = rows[rows.length - 1];
    if (r0.unit !== 'reps' || r0.bw) continue;
    const m = muscleOf(r0.name, settings);
    if (NOT_SETS.includes(m)) continue;
    const kind = (libFind(r0.name)?.kind || r0.kind) === 'c' ? 'c' : 'i';
    const gk = m + '|' + kind;
    (groups[gk] ||= { key: gk, muscle: m, kind, label: `${m} · ${kind === 'c' ? 'main lifts' : 'isolation'}`, vars: [] }).vars.push({ k, name: r0.name, rows });
  }
  const out = [];
  for (const g of Object.values(groups)) {
    const byDate = {};
    for (const v of g.vars) for (const r of v.rows) { const b = bestOf(r.sets); if (b) (byDate[r.date] ||= []).push([v.k, b]); }
    const dates = Object.keys(byDate).sort();
    if (!dates.length) continue;
    // Each exercise gets its own index, anchored to the group's level the first time it appears;
    // the group's level is the average of the exercises used in the last 8 weeks.
    let L = 100;
    const base = {}, latest = {}, pts = [];
    for (const d of dates) {
      for (const [k, b] of byDate[d]) {
        if (!base[k]) base[k] = b / L;
        latest[k] = { i: b / base[k], d };
      }
      const recent = Object.values(latest).filter((x) => daysBetween(x.d, d) <= 56);
      L = recent.reduce((a, x) => a + x.i, 0) / recent.length;
      pts.push({ x: d, y: r1(L) });
    }
    const varInfo = g.vars.map((v) => {
      const bs = v.rows.map((r) => bestOf(r.sets)).filter(Boolean);
      return { name: v.name, n: v.rows.length, last: v.rows[v.rows.length - 1].date, best: r1(Math.max(0, ...bs)), chg: bs.length > 1 ? Math.round((bs[bs.length - 1] / bs[0] - 1) * 100) : null };
    }).sort((a, b) => (a.last < b.last ? 1 : -1));
    const ago = addDays(today(), -28);
    const before = [...pts].reverse().find((p) => p.x <= ago);
    out.push({ ...g, pts, now: pts[pts.length - 1].y, d4: before ? Math.round((pts[pts.length - 1].y / before.y - 1) * 100) : null, sessions: dates.length, varInfo });
  }
  return out.sort((a, b) => b.sessions - a.sessions);
}

function Movements({ index, settings }) {
  const groups = useMemo(() => movementGroups(index, settings), [index, settings]);
  const [sel, setSel] = useState('');
  const g = groups.find((x) => x.key === sel) || groups[0];
  if (!g) return <div className="card empty">Log a few weighted sessions and your movement trends will show here.</div>;
  const sign = (v) => (v > 0 ? '+' : '') + v;
  return (
    <>
      <label className="card sel">
        <span>Movement</span>
        <select value={g.key} onChange={(e) => setSel(e.target.value)}>
          {groups.map((x) => <option key={x.key} value={x.key}>{x.label} ({x.vars.length} exercise{x.vars.length > 1 ? 's' : ''})</option>)}
        </select>
      </label>
      <div className="tiles">
        <div className="tile"><b className={g.now >= 100 ? 'pos' : 'neg'}>{sign(Math.round(g.now - 100))}%</b><span>strength since you started</span></div>
        <div className="tile"><b className={g.d4 == null ? '' : g.d4 >= 0 ? 'pos' : 'neg'}>{g.d4 == null ? '–' : `${sign(g.d4)}%`}</b><span>last 4 weeks</span></div>
        <div className="tile"><b>{g.vars.length}</b><span>exercise{g.vars.length > 1 ? 's' : ''} counted</span></div>
      </div>
      <div className="card">
        <LineChart unit="" series={[{ label: 'Strength index (start = 100)', points: g.pts }]} />
        <p className="fine">Combines every {g.kind === 'c' ? 'main lift' : 'isolation exercise'} for {g.muscle.toLowerCase()}. Each exercise is compared only with itself, so swapping a hack squat for a belt squat doesn't look like a jump or a drop.</p>
      </div>
      <div className="card">
        <h3 className="ch">Exercises in this movement</h3>
        <table>
          <thead><tr><th>Exercise</th><th>Logged</th><th>Best 1RM</th><th>Change</th></tr></thead>
          <tbody>{g.varInfo.map((v) => <tr key={v.name}><td>{v.name}</td><td>{v.n}×</td><td>{v.best} kg</td><td className={v.chg == null ? '' : v.chg >= 0 ? 'pos' : 'neg'}>{v.chg == null ? '–' : `${sign(v.chg)}%`}</td></tr>)}</tbody>
        </table>
      </div>
    </>
  );
}

function Lifts({ index, settings }) {
  const [mode, setMode] = useState('ex');
  return (
    <>
      <div className="seg2 mmode" role="tablist">
        {[['ex', 'Exercises'], ['mv', 'Movements']].map(([k, l]) => <button key={k} role="tab" aria-selected={mode === k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{l}</button>)}
      </div>
      {mode === 'mv' ? <Movements index={index} settings={settings} /> : <ExerciseLifts index={index} />}
    </>
  );
}

function ExerciseLifts({ index }) {
  const names = Object.entries(index).sort((a, b) => b[1].length - a[1].length).map(([k, v]) => ({ k, name: v[v.length - 1].name, n: v.length }));
  const [sel, setSel] = useState('');
  const key = sel && index[sel] ? sel : names[0]?.k;
  const rows = key ? index[key] : [];
  const isReps = rows[0]?.unit === 'reps' && !rows[0]?.bw;
  const pts = rows.map((r) => {
    const top = Math.max(0, ...r.sets.map((s) => num(s.w) || 0));
    const reps = r.sets.reduce((a, s) => a + (num(s.r) || 0), 0);
    const vol = r.sets.reduce((a, s) => a + (num(s.w) || 0) * (num(s.r) || 0), 0);
    return { date: r.date, top, best: r1(bestOf(r.sets)), reps, vol: Math.round(vol), sets: r.sets };
  });
  const pr = pts.reduce((m, p) => (p.best > (m?.best || 0) ? p : m), null);
  const first = pts[0], lastP = pts[pts.length - 1];
  if (!names.length) return <div className="card empty">Log a few sessions and your lifts will chart here.</div>;
  return (
    <>
      <label className="card sel">
        <span>Exercise</span>
        <select value={key} onChange={(e) => setSel(e.target.value)}>
          {names.map((n) => <option key={n.k} value={n.k}>{n.name} ({n.n})</option>)}
        </select>
      </label>
      {isReps ? (
        <>
          <div className="tiles">
            <div className="tile"><b>{pr?.best || 0}</b><span>best est. 1RM, kg</span></div>
            <div className="tile"><b>{lastP.top}</b><span>last top set, kg</span></div>
            <div className="tile"><b className={lastP.best - first.best >= 0 ? 'pos' : 'neg'}>{lastP.best - first.best >= 0 ? '+' : ''}{r1(lastP.best - first.best)}</b><span>1RM change since first log</span></div>
          </div>
          <div className="card">
            <LineChart unit="kg" series={[
              { label: 'Est. 1RM', points: pts.map((p) => ({ x: p.date, y: p.best })) },
              { label: 'Top set', points: pts.map((p) => ({ x: p.date, y: p.top })) },
            ]} />
          </div>
        </>
      ) : (
        <div className="card">
          <LineChart series={[{ label: `Total ${unitLabel(rows[0]?.unit)}`, points: pts.map((p) => ({ x: p.date, y: p.reps })) }]} />
        </div>
      )}
      {isReps && (() => {
        const rb = repBests(rows);
        const ts = distinctBests(rb);
        return ts.length ? (
          <div className="card">
            <h3 className="ch">Best for each rep count</h3>
            <p className="fine">Heaviest weight you've lifted for at least that many reps. During reconditioning, beating your 8–12-rep bests is the progress that counts.</p>
            <table>
              <thead><tr><th>Reps</th><th>Best</th><th>Done</th><th>Date</th></tr></thead>
              <tbody>{ts.map((t) => <tr key={t}><td>{t}+</td><td><b>{rb[t].w} kg</b></td><td>× {rb[t].reps}</td><td>{prettyDate(rb[t].date, { day: 'numeric', month: 'short' })}</td></tr>)}</tbody>
            </table>
          </div>
        ) : null;
      })()}
      <div className="card">
        <table className="stack">
          <thead><tr><th>Date</th><th>Sets</th>{isReps && <th>Volume</th>}{isReps && <th>1RM</th>}</tr></thead>
          <tbody>
            {[...pts].reverse().map((p) => (
              <tr key={p.date}>
                <td>{prettyDate(p.date, { day: 'numeric', month: 'short' })}</td>
                <td>{p.sets.map((s) => `${num(s.w) ? s.w + '×' : ''}${s.r}${s.rir !== '' && s.rir != null ? `@${s.rir}` : ''}`).join(', ')}</td>
                {isReps && <td>{p.vol}</td>}
                {isReps && <td>{p.best}{pr && p.date === pr.date ? ' ★' : ''}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="fine">Estimated 1RM uses the Epley formula. It's a way to compare sessions, not a max to test.</p>
    </>
  );
}

function MonthReport({ data, index }) {
  const { sessions, body, daily } = data;
  const months = [...new Set([...Object.keys(sessions), ...Object.keys(body)].map((d) => d.slice(0, 7)))].sort().reverse();
  const [m, setM] = useState(months[0] || today().slice(0, 7));
  if (!months.length) return <div className="card empty">Your first monthly report appears once you've logged something.</div>;
  const inM = (d) => d.slice(0, 7) === m;
  const ss = Object.values(sessions).filter((s) => inM(s.date) && sessionStats(s).sets > 0);
  const tot = ss.reduce((a, s) => { const st = sessionStats(s); a.sets += st.sets; a.vol += st.vol; if (s.startedAt && s.finishedAt) { a.mins += (s.finishedAt - s.startedAt) / 60000; a.timed++; } return a; }, { sets: 0, vol: 0, mins: 0, timed: 0 });
  const bs = Object.values(body).filter((e) => inM(e.date)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const firstLast = (k) => { const xs = bs.filter((e) => num(e[k]) != null); return xs.length >= 2 ? r1(xs[xs.length - 1][k] - xs[0][k]) : null; };
  const changes = [];
  for (const arr of Object.values(index)) {
    if (arr[0].unit !== 'reps' || arr[0].bw) continue;
    const r = arr.filter((x) => inM(x.date));
    if (r.length < 2) continue;
    changes.push({ name: r[r.length - 1].name, d: r1(bestOf(r[r.length - 1].sets) - bestOf(r[0].sets)) });
  }
  changes.sort((a, b) => b.d - a.d);
  const days = Object.values(daily).filter((d) => inM(d.date));
  const ak = (k) => avg(days.map((d) => num(d[k])).filter((v) => v != null));
  const sign = (v) => (v > 0 ? `+${v}` : `${v}`);
  return (
    <>
      <div className="chips">
        {months.slice(0, 12).map((x) => <button key={x} className={'chip' + (x === m ? ' on' : '')} onClick={() => setM(x)}>{parseDate(x + '-01').toLocaleDateString(undefined, { month: 'short', year: '2-digit' })}</button>)}
      </div>
      <div className="card">
        <h3 className="ch">{parseDate(m + '-01').toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3>
        <div className="tiles">
          <div className="tile"><b>{ss.length}</b><span>sessions</span></div>
          <div className="tile"><b>{tot.sets}</b><span>working sets</span></div>
          <div className="tile"><b>{tot.vol >= 1000 ? `${r1(tot.vol / 1000)}t` : tot.vol}</b><span>volume</span></div>
          <div className="tile"><b>{tot.timed ? Math.round(tot.mins / tot.timed) : '–'}</b><span>avg minutes per session</span></div>
          <div className="tile"><b className={firstLast('weight') != null ? (firstLast('weight') <= 0 ? 'pos' : 'neg') : ''}>{firstLast('weight') != null ? sign(firstLast('weight')) : '–'}</b><span>weight change, kg</span></div>
          <div className="tile"><b className={firstLast('waist') != null ? (firstLast('waist') <= 0 ? 'pos' : 'neg') : ''}>{firstLast('waist') != null ? sign(firstLast('waist')) : '–'}</b><span>waist change, cm</span></div>
          {ak('kcal') != null && <div className="tile"><b>{Math.round(ak('kcal'))}</b><span>avg kcal</span></div>}
          {ak('protein') != null && <div className="tile"><b>{Math.round(ak('protein'))}</b><span>avg protein g</span></div>}
        </div>
      </div>
      {changes.length > 0 && (
        <div className="card">
          <h3 className="ch">Most improved</h3>
          {changes.slice(0, 3).map((c) => <div key={c.name} className="hrow"><span>{c.name}</span><b className={c.d >= 0 ? 'pos' : 'neg'}>{sign(c.d)} kg e1RM</b></div>)}
          {changes.length > 3 && (
            <>
              <h3 className="ch mt">Least improved</h3>
              {changes.slice(-Math.min(3, changes.length - 3)).reverse().map((c) => <div key={c.name} className="hrow"><span>{c.name}</span><b className={c.d >= 0 ? 'pos' : 'neg'}>{sign(c.d)} kg e1RM</b></div>)}
            </>
          )}
        </div>
      )}
    </>
  );
}

function BackView({ data }) {
  const ss = Object.values(data.sessions).filter((s) => num(s.painBefore) != null || num(s.painAfter) != null).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!ss.length) return <div className="card empty">Rate back pain before and after sessions and this view shows which exercises and days go with flare-ups.</div>;
  const both = ss.filter((s) => num(s.painBefore) != null && num(s.painAfter) != null);
  const byEx = {};
  for (const s of both) {
    const dlt = num(s.painAfter) - num(s.painBefore);
    s.exercises.filter((e) => e.sets.some((x) => x.done)).forEach((e) => { (byEx[e.name] ||= []).push(dlt); });
  }
  const exRows = Object.entries(byEx).map(([name, xs]) => ({ name, n: xs.length, d: avg(xs) })).filter((r) => r.n >= 2).sort((a, b) => b.d - a.d);
  return (
    <>
      <div className="card">
        <h3 className="ch">Back pain over time</h3>
        <LineChart series={[
          { label: 'After', points: ss.filter((s) => num(s.painAfter) != null).map((s) => ({ x: s.date, y: num(s.painAfter) })) },
          { label: 'Before', points: ss.filter((s) => num(s.painBefore) != null).map((s) => ({ x: s.date, y: num(s.painBefore) })) },
        ]} />
      </div>
      <div className="card">
        <h3 className="ch">By exercise</h3>
        <p className="fine">Average change in pain (after − before) in sessions that included each exercise, 2+ sessions only. A pattern here is a hint to check with your physio, not proof.</p>
        {exRows.length ? (
          <table>
            <thead><tr><th>Exercise</th><th>Sessions</th><th>Avg change</th></tr></thead>
            <tbody>{exRows.map((r) => <tr key={r.name}><td>{r.name}</td><td>{r.n}</td><td className={r.d >= 1 ? 'pbad' : r.d > 0 ? 'pmid' : 'pos'}>{r.d > 0 ? '+' : ''}{r1(r.d)}</td></tr>)}</tbody>
          </table>
        ) : <p className="fine">Not enough sessions with both ratings yet.</p>}
      </div>
      <div className="card">
        <h3 className="ch">Sessions</h3>
        <table>
          <thead><tr><th>Date</th><th>Session</th><th>Volume</th><th>Pain</th></tr></thead>
          <tbody>{[...both].reverse().slice(0, 20).map((s) => { const dlt = num(s.painAfter) - num(s.painBefore); return <tr key={s.date}><td>{prettyDate(s.date, { day: 'numeric', month: 'short' })}</td><td>{s.title}</td><td>{fmtK(sessionStats(s).vol)}</td><td className={dlt >= 2 ? 'pbad' : dlt > 0 ? 'pmid' : ''}>{s.painBefore}→{s.painAfter}</td></tr>; })}</tbody>
        </table>
      </div>
    </>
  );
}

// Personal records: every lift's best, newest first, and this month against last month.
/* Achievements: worked out from your logs every time, so nothing extra is stored except which ones you've seen. */
const BIG3 = {
  bench: (n) => /bench press/.test(n) && !/dumbbell|incline|decline|close|smith|machine|floor|pin|spoto|jm/.test(n),
  squat: (n) => /(^|back |barbell |high-bar |low-bar )squat$/.test(n) || n === 'squat',
  dead: (n) => /deadlift/.test(n) && !/romanian|rdl|stiff|single|kettlebell|dumbbell|b-stance|deficit|trap/.test(n),
};
function badgeStats(data, index) {
  const sess = Object.values(data.sessions).filter((s) => (s.exercises || []).some((e) => e.sets.some((x) => x.done))).sort((a, b) => (a.date < b.date ? -1 : 1));
  const st = { n: sess.length, sessDates: sess.map((s) => s.date), volAt: [], prs: [], early: [], late: [], heavy: null };
  let vol = 0;
  for (const s of sess) {
    vol += sessionStats(s).vol; st.volAt.push([vol, s.date]);
    const h = s.startedAt && s.startedAt > 1e11 ? new Date(s.startedAt).getHours() : null;
    if (h != null && h < 7) st.early.push(s.date); if (h != null && h >= 21) st.late.push(s.date);
    for (const e of s.exercises) for (const x of e.sets) if (x.done && (num(x.w) || 0) >= 100 && !st.heavy) st.heavy = s.date;
  }
  st.vol = vol;
  // Weeks in a row with 3+ workouts, and when each run length was first reached.
  const wk = {}; for (const d of st.sessDates) { const w = weekStart(d); wk[w] = (wk[w] || 0) + 1; }
  st.weekRun = []; let run = 0, prev = null;
  for (const w of Object.keys(wk).sort()) {
    if (wk[w] < 3) { run = 0; prev = w; continue; }
    run = prev && addDays(prev, 7) === w && run ? run + 1 : 1; prev = w;
    if (!st.weekRun[run - 1]) st.weekRun[run - 1] = addDays(w, 6);
  }
  // Personal bests: every session that beat that exercise's previous best (the first session doesn't count).
  st.lifts = {};
  for (const arr of Object.values(index)) {
    const bw = arr[0].bw || arr[0].unit !== 'reps'; let best = 0;
    arr.forEach((r, i) => {
      const sc = Math.max(0, ...r.sets.map((x) => (bw ? num(x.r) || 0 : e1rm(num(x.w) || 0, num(x.r) || 0))));
      if (i > 0 && sc > best && best > 0) st.prs.push(r.date);
      best = Math.max(best, sc);
      if (!bw) for (const [k, f] of Object.entries(BIG3)) if (f(slug(r.name).replace(/-/g, ' ')) || f(r.name.toLowerCase())) { const e = bestOf(r.sets); if (!st.lifts[k] || e > st.lifts[k].e) st.lifts[k] = { e, date: r.date }; }
    });
  }
  st.prs.sort();
  st.bw = weightOn(data.body, today());
  st.exercises = Object.keys(index).length;
  const ch = new Set(); for (const arr of Object.values(index)) { const f = famOf(libFind(arr[0].name) || {}); if (f) ch.add(f[0]); }
  st.chapters = ch.size;
  st.weighIns = Object.values(data.body || {}).filter((b) => num(b.weight)).length;
  st.photos = Object.keys(data.photos || {}).length;
  const S = data.settings;
  st.water = Object.values(data.daily || {}).filter((d) => S.water && (num(d.water) || 0) >= S.water).length;
  st.protein = Object.values(data.daily || {}).filter((d) => S.protein && (num(d.protein) || 0) >= S.protein).length;
  return st;
}
const nth = (arr, k) => arr[k - 1] || null;
const cnt = (have, need, date) => ({ have: Math.min(have, need), need, done: have >= need, date });
const BADGES = [
  ['first', '🏁', 'First workout', 'Log your first workout', 'Getting going', (s) => cnt(s.n, 1, nth(s.sessDates, 1))],
  ['w10', '💪', 'Ten down', '10 workouts', 'Getting going', (s) => cnt(s.n, 10, nth(s.sessDates, 10))],
  ['w50', '🔥', 'Fifty', '50 workouts', 'Getting going', (s) => cnt(s.n, 50, nth(s.sessDates, 50))],
  ['w100', '💯', 'Century', '100 workouts', 'Getting going', (s) => cnt(s.n, 100, nth(s.sessDates, 100))],
  ['w250', '🏛️', 'Regular', '250 workouts', 'Getting going', (s) => cnt(s.n, 250, nth(s.sessDates, 250))],
  ['wk4', '📅', 'Habit formed', '4 weeks in a row with 3+ workouts', 'Consistency', (s) => cnt(s.weekRun.length, 4, s.weekRun[3])],
  ['wk12', '🗓️', 'Quarter strong', '12 weeks in a row with 3+ workouts', 'Consistency', (s) => cnt(s.weekRun.length, 12, s.weekRun[11])],
  ['wk26', '⛰️', 'Half-year', '26 weeks in a row with 3+ workouts', 'Consistency', (s) => cnt(s.weekRun.length, 26, s.weekRun[25])],
  ['wk52', '👑', 'Full year', '52 weeks in a row with 3+ workouts', 'Consistency', (s) => cnt(s.weekRun.length, 52, s.weekRun[51])],
  ['pr1', '⭐', 'First best', 'Beat a previous best', 'Personal bests', (s) => cnt(s.prs.length, 1, nth(s.prs, 1))],
  ['pr10', '🌟', 'On a roll', '10 personal bests', 'Personal bests', (s) => cnt(s.prs.length, 10, nth(s.prs, 10))],
  ['pr50', '✨', 'Record breaker', '50 personal bests', 'Personal bests', (s) => cnt(s.prs.length, 50, nth(s.prs, 50))],
  ['pr100', '🏆', 'Best of the best', '100 personal bests', 'Personal bests', (s) => cnt(s.prs.length, 100, nth(s.prs, 100))],
  ...[[10, '🧱', 'Ten tonnes'], [100, '🏗️', 'Hundred tonnes'], [500, '🚚', 'Five hundred tonnes'], [1000, '🚀', 'Thousand tonnes']].map(([t, ic, nm]) => [`v${t}`, ic, nm, `Lift ${t.toLocaleString()} tonnes in total`, 'Volume', (s) => cnt(Math.floor(s.vol / 1000), t, (s.volAt.find(([v]) => v >= t * 1000) || [])[1] || null)]),
  ['kg100', '🏋️', '100 kg club', 'Do a set with 100 kg or more', 'Strength', (s) => cnt(s.heavy ? 1 : 0, 1, s.heavy)],
  ...[['bench', 1, 'Bench your bodyweight', 'Bench press: estimated max of 1× bodyweight', '🛡️'], ['squat', 1.5, 'Squat 1.5× bodyweight', 'Back squat: estimated max of 1.5× bodyweight', '🦵'], ['dead', 2, 'Deadlift double bodyweight', 'Deadlift: estimated max of 2× bodyweight', '⚡']].map(([k, x, nm, d, ic]) => [`s_${k}`, ic, nm, d, 'Strength', (s) => { const l = s.lifts[k]; const need = s.bw ? Math.round(s.bw * x) : 0; return need ? { have: Math.round(Math.min(l?.e || 0, need)), need, unit: 'kg', done: (l?.e || 0) >= need, date: l?.date } : { have: 0, need: 1, done: false, hint: 'Log your body weight first' }; }]),
  ['x25', '🧭', 'Variety', 'Try 25 different exercises', 'Explorer', (s) => cnt(s.exercises, 25)],
  ['x50', '🗺️', 'Adventurer', 'Try 50 different exercises', 'Explorer', (s) => cnt(s.exercises, 50)],
  ['x100', '🌍', 'Encyclopedia', 'Try 100 different exercises', 'Explorer', (s) => cnt(s.exercises, 100)],
  ['ch10', '📚', 'Well read', 'Train exercises from 10 library chapters', 'Explorer', (s) => cnt(s.chapters, 10)],
  ['ch19', '🎓', 'Every chapter', `Train exercises from all ${ENC_CH.length} library chapters`, 'Explorer', (s) => cnt(s.chapters, ENC_CH.length)],
  ['early', '🌅', 'Early bird', '10 workouts started before 7 am', 'Habits', (s) => cnt(s.early.length, 10, nth(s.early, 10))],
  ['late', '🌙', 'Night owl', '10 workouts started after 9 pm', 'Habits', (s) => cnt(s.late.length, 10, nth(s.late, 10))],
  ['water', '💧', 'Hydrated', 'Hit your water target on 7 days', 'Habits', (s) => cnt(s.water, 7)],
  ['prot', '🍗', 'Protein pro', 'Hit your protein target on 30 days', 'Habits', (s) => cnt(s.protein, 30)],
  ['weigh', '⚖️', 'Tracking', 'Log your weight 10 times', 'Habits', (s) => cnt(s.weighIns, 10)],
  ['photo', '📸', 'Picture this', 'Take 6 progress photos', 'Habits', (s) => cnt(s.photos, 6)],
].map(([id, icon, name, desc, group, fn]) => ({ id, icon, name, desc, group, fn }));
function badgesFor(data, index) {
  const st = badgeStats(data, index);
  return BADGES.map((b) => ({ ...b, ...b.fn(st) }));
}
// ── Year in review ──
function yearStats(data, index, year) {
  const { sessions, settings, body } = data;
  const y0 = `${year}-01-01`, y1 = `${year}-12-31`;
  const ss = Object.values(sessions).filter((s) => s.date >= y0 && s.date <= y1 && sessionStats(s).sets > 0).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!ss.length) return null;
  let sets = 0, vol = 0, reps = 0, mins = 0, mob = 0;
  const byMonth = Array(12).fill(0), byDow = Array(7).fill(0), exN = {}, mus = {}, wk = {};
  for (const s of ss) {
    const st = sessionStats(s); sets += st.sets; vol += st.vol; reps += st.reps;
    if (s.startedAt && s.finishedAt) mins += Math.min(240, (s.finishedAt - s.startedAt) / 60000);
    mob += (s.mob || []).length;
    const d = parseDate(s.date); byMonth[d.getMonth()]++; byDow[(d.getDay() + 6) % 7]++;
    const w = weekStart(s.date); wk[w] = (wk[w] || 0) + 1;
    for (const ex of s.exercises) {
      const n = ex.sets.filter((x) => x.done && x.t !== 'w').length; if (!n) continue;
      exN[ex.name] = (exN[ex.name] || 0) + 1;
      const m = muscleOf(ex.name, settings); if (!NOT_SETS.includes(m)) mus[m] = (mus[m] || 0) + n;
    }
  }
  const goal = Math.max(1, settings.weeklyGoal || 5);
  let best = 0, cur = 0;
  for (let w = weekStart(y0); w <= y1; w = addDays(w, 7)) { if ((wk[w] || 0) >= goal) { cur++; best = Math.max(best, cur); } else if (w < weekStart(today())) cur = 0; }
  const gains = [];
  for (const rows of Object.values(index)) {
    const yr = rows.filter((r) => r.date >= y0 && r.date <= y1);
    if (yr.length < 3 || yr[0].unit !== 'reps' || yr[0].bw) continue;
    const first = bestOf(yr[0].sets), top = Math.max(...yr.map((r) => bestOf(r.sets)));
    if (first && top > first) gains.push({ name: yr[yr.length - 1].name, from: r1(first), to: r1(top), pct: Math.round((top / first - 1) * 100) });
  }
  gains.sort((a, b) => b.to - b.from - (a.to - a.from));
  const bw = Object.values(body || {}).filter((b) => b.date >= y0 && b.date <= y1).sort((a, b) => (a.date < b.date ? -1 : 1));
  const firstOf = (k) => bw.find((b) => num(b[k]) != null), lastOf = (k) => [...bw].reverse().find((b) => num(b[k]) != null);
  const change = (k) => { const a = firstOf(k), b = lastOf(k); return a && b && a !== b ? { from: num(a[k]), to: num(b[k]), d: r1(num(b[k]) - num(a[k])) } : null; };
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DOWS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const topEx = Object.entries(exN).sort((a, b) => b[1] - a[1])[0];
  return {
    year, sessions: ss.length, sets, vol, reps, hours: Math.round(mins / 60), mob, byMonth, months: MONTHS,
    busiest: MONTHS[byMonth.indexOf(Math.max(...byMonth))], favDay: DOWS[byDow.indexOf(Math.max(...byDow))],
    streak: best, goal, gains: gains.slice(0, 5), topEx: topEx ? { name: topEx[0], n: topEx[1] } : null,
    muscles: Object.entries(mus).sort((a, b) => b[1] - a[1]).slice(0, 3),
    weight: change('weight'), waist: change('waist'), firstDate: ss[0].date,
  };
}

async function drawYearCard(y) {
  const W = 1080, H = 1350;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const AC = accentHex(), AR = hexRgb(AC);
  try { await document.fonts?.ready; } catch { /* fonts optional */ }
  const HD = (s) => `700 ${s}px 'Barlow Condensed', 'Arial Narrow', sans-serif`;
  const BD = (s, w = 600) => `${w} ${s}px 'Barlow', system-ui, sans-serif`;
  g.fillStyle = '#0a0a0b'; g.fillRect(0, 0, W, H);
  const grad = g.createRadialGradient(W - 140, 160, 10, W - 140, 160, 640);
  grad.addColorStop(0, `rgba(${AR},.25)`); grad.addColorStop(1, `rgba(${AR},0)`); g.fillStyle = grad; g.fillRect(0, 0, W, H);
  g.fillStyle = '#f4f4f5'; g.font = HD(56); g.fillText('REP', 72, 120); g.fillStyle = AC; g.fillText('LOG', 72 + g.measureText('REP').width, 120);
  g.fillStyle = '#f4f4f5'; g.font = HD(170); g.fillText(String(y.year), 66, 310);
  g.fillStyle = '#8e8e98'; g.font = BD(38, 500); g.fillText('MY YEAR IN TRAINING', 72, 370);
  const stats = [[y.sessions, 'WORKOUTS'], [fmtK(y.sets), 'HARD SETS'], [`${r1(y.vol / 1000)} t`, 'LIFTED'], [y.hours ? `${y.hours} h` : '–', 'TRAINING'], [`${y.streak} wk`, 'BEST STREAK'], [fmtK(y.reps), 'REPS']];
  stats.forEach(([v, l], i) => {
    const x = 72 + (i % 3) * 320, yy = 520 + Math.floor(i / 3) * 170;
    g.fillStyle = AC; g.font = HD(96); g.fillText(String(v), x, yy);
    g.fillStyle = '#8e8e98'; g.font = BD(26, 600); g.fillText(l, x, yy + 42);
  });
  let yy = 900;
  g.strokeStyle = '#2a2a2f'; g.lineWidth = 2; g.beginPath(); g.moveTo(72, yy - 50); g.lineTo(W - 72, yy - 50); g.stroke();
  g.fillStyle = '#f4f4f5'; g.font = HD(44); g.fillText('BIGGEST GAINS', 72, yy); yy += 66;
  for (const x of y.gains.slice(0, 4)) {
    g.fillStyle = '#f4f4f5'; g.font = BD(34, 600);
    let n = x.name; while (g.measureText(n).width > 600 && n.length > 4) n = n.slice(0, -2); if (n !== x.name) n += '…';
    g.fillText(n, 72, yy);
    g.fillStyle = AC; g.font = HD(42); g.textAlign = 'right'; g.fillText(`${x.from} → ${x.to} kg`, W - 72, yy); g.textAlign = 'left';
    yy += 62;
  }
  if (!y.gains.length) { g.fillStyle = '#8e8e98'; g.font = BD(32, 500); g.fillText('Consistency first. The gains follow.', 72, yy); }
  g.fillStyle = '#8e8e98'; g.font = BD(28, 500); g.fillText(`Favourite day: ${y.favDay} · Busiest month: ${y.busiest}`, 72, H - 72);
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('no image'))), 'image/png'));
}

function YearReview({ data, index }) {
  const years = useMemo(() => [...new Set(Object.values(data.sessions).filter((s) => sessionStats(s).sets > 0).map((s) => s.date.slice(0, 4)))].sort().reverse(), [data.sessions]);
  const [yr, setYr] = useState(years[0] || today().slice(0, 4));
  const y = useMemo(() => yearStats(data, index, yr), [data, index, yr]);
  const [msg, setMsg] = useState('');
  if (!y) return <div className="card empty">Finish a few workouts this year and your review will build up here.</div>;
  const share = async () => {
    try {
      const blob = await drawYearCard(y);
      const file = new File([blob], `rep-log-${y.year}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: `My ${y.year} in training · Rep Log` }); return; }
      setMsg((await saveFile(`rep-log-${y.year}.png`, blob, 'image/png')) ? 'Image saved' : "Couldn't save the image here");
    } catch (e) { if (e?.name !== 'AbortError') setMsg("Couldn't create the image"); }
  };
  const maxM = Math.max(1, ...y.byMonth);
  const partial = y.year === today().slice(0, 4);
  return (
    <>
      {years.length > 1 && <div className="lfilters">{years.map((x) => <button key={x} className={'pill xs' + (x === yr ? ' solid' : '')} onClick={() => setYr(x)}>{x}</button>)}</div>}
      <div className="card yrhero">
        <small className="fine">{partial ? `So far in ${y.year} · since ${prettyDate(y.firstDate, { day: 'numeric', month: 'short' })}` : `Your ${y.year}`}</small>
        <h2>{y.sessions} workouts</h2>
        <div className="stiles">
          <div><b>{fmtK(y.sets)}</b><span>hard sets</span></div>
          <div><b>{r1(y.vol / 1000)}<small> t</small></b><span>lifted in total</span></div>
          <div><b>{y.hours || '–'}<small> h</small></b><span>training</span></div>
          <div><b>{y.streak}<small> wk</small></b><span>best streak at {y.goal}+ a week</span></div>
        </div>
        <button className="btn" onClick={share}>Share my year</button>
        {msg && <p className="fine ok">{msg}</p>}
      </div>
      <div className="card">
        <h3 className="ch">Month by month</h3>
        <div className="ybars">{y.byMonth.map((n, i) => <div key={i} className="ybar"><i style={{ height: `${(n / maxM) * 100}%` }} className={y.months[i] === y.busiest && n ? 'top' : ''} /><small>{y.months[i][0]}</small></div>)}</div>
        <p className="fine">Busiest month: <b>{y.busiest}</b> · favourite day: <b>{y.favDay}</b>{y.topEx ? <> · most done: <b>{y.topEx.name}</b> ({y.topEx.n}×)</> : null}{y.mob ? ` · ${y.mob} guided mobility session${y.mob > 1 ? 's' : ''}` : ''}</p>
      </div>
      {y.gains.length > 0 && (
        <div className="card">
          <h3 className="ch">Biggest gains</h3>
          {y.gains.map((x) => <div key={x.name} className="hrow"><span>{x.name}</span><span className="hsets"><b>{x.from} → {x.to} kg</b><b className="pos">+{x.pct}%</b></span></div>)}
          <p className="fine">Estimated 1RM, first session of the year against your best.</p>
        </div>
      )}
      <div className="card">
        <h3 className="ch">Body and focus</h3>
        {y.weight && <p>Weight <b>{y.weight.from} → {y.weight.to} kg</b> <span className={y.weight.d <= 0 ? 'pos' : ''}>({y.weight.d > 0 ? '+' : ''}{y.weight.d})</span></p>}
        {y.waist && <p>Waist <b>{y.waist.from} → {y.waist.to} cm</b> <span className={y.waist.d <= 0 ? 'pos' : ''}>({y.waist.d > 0 ? '+' : ''}{y.waist.d})</span></p>}
        {y.muscles.length > 0 && <p className="fine">Most-trained muscles: {y.muscles.map(([m, n]) => `${m} (${fmtK(n)} sets)`).join(', ')}</p>}
        {!y.weight && !y.waist && <p className="fine">Log your weight and waist in Body to see how they changed over the year.</p>}
      </div>
    </>
  );
}

/* ───────────────────────── Challenges ───────────────────────── */
const CH_TEMPLATES = [
  { kind: 'daily-reps', title: '100 push-ups a day', ex: 'push-up', target: 100, days: 30, ic: '💪' },
  { kind: 'daily-reps', title: '50 squats a day', ex: 'squat', target: 50, days: 30, ic: '🦵' },
  { kind: 'daily-secs', title: '3-minute plank a day', ex: 'plank', target: 180, days: 21, ic: '🧱' },
  { kind: 'daily-steps', title: '10,000 steps a day', target: 10000, days: 14, ic: '👟' },
  { kind: 'week-workouts', title: 'Every planned workout this week', target: 0, days: 7, ic: '📅' },
  { kind: 'month-workouts', title: '12 workouts this month', target: 12, ic: '🗓' },
  { kind: 'month-volume', title: 'Lift 20 tonnes this month', target: 20000, ic: '🏋️' },
];
const chMatch = (ch, name) => ch.ex && String(name).toLowerCase().replace(/-/g, ' ').includes(String(ch.ex).toLowerCase().replace(/-/g, ' '));
function chDayValue(ch, data, d) {
  if (ch.kind === 'daily-steps') return num(data.daily?.[d]?.steps) || 0;
  let v = num(data.daily?.[d]?.ch?.[ch.id]) || 0;
  const s = data.sessions[d];
  if (s) for (const e of s.exercises || []) if (chMatch(ch, e.name)) for (const x of e.sets) if (x.done && x.t !== 'w') v += ch.kind === 'daily-secs' ? (e.unit === 'sec' ? num(x.r) || 0 : e.unit === 'min' ? (num(x.r) || 0) * 60 : 0) : (e.unit === 'reps' ? repsOf(x) : 0);
  return v;
}
function chStatus(ch, data) {
  const t = today();
  if (ch.kind.startsWith('daily')) {
    const end = addDays(ch.start, ch.days - 1);
    const upto = t < end ? t : end;
    let hit = 0;
    for (let d = ch.start; d <= upto; d = addDays(d, 1)) if (chDayValue(ch, data, d) >= ch.target) hit++;
    const dayNo = Math.min(ch.days, Math.max(1, daysBetween(ch.start, t) + 1));
    const todayVal = t <= end ? chDayValue(ch, data, t) : null;
    return { hit, of: ch.days, dayNo, todayVal, pct: hit / ch.days, over: t > end, finished: hit >= ch.days, end };
  }
  const end = ch.end;
  const inRange = (d) => d >= ch.start && d <= end;
  const ss = Object.values(data.sessions).filter((x) => inRange(x.date) && x.exercises?.some((e) => e.sets.some((y) => y.done)));
  const val = ch.kind === 'month-volume' ? Math.round(ss.reduce((a, x) => a + sessionStats(x).vol, 0)) : ss.length;
  return { val, of: ch.target, pct: Math.min(1, val / ch.target), over: t > end, finished: val >= ch.target, end };
}
function newChallenge(tpl, settings, custom) {
  const t = today();
  const base = { id: rid(), kind: tpl.kind, title: tpl.title, ic: tpl.ic || '🎯', target: tpl.target, start: t };
  if (tpl.kind.startsWith('daily')) return { ...base, ex: tpl.ex, days: tpl.days };
  if (tpl.kind === 'week-workouts') {
    const plan = DAYS.filter((d) => (settings.plan[d]?.ex || []).some((e) => e.kind !== 'x')).length || 3;
    return { ...base, title: `${plan} workouts this week`, target: plan, start: weekStart(t), end: addDays(weekStart(t), 6) };
  }
  const ms = t.slice(0, 8) + '01';
  const d = parseDate(ms); const me = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const end = `${me.getFullYear()}-${String(me.getMonth() + 1).padStart(2, '0')}-${String(me.getDate()).padStart(2, '0')}`;
  return { ...base, start: ms, end, ...(custom || {}) };
}
const chUnit = (ch) => (ch.kind === 'daily-secs' ? 's' : ch.kind === 'daily-steps' ? ' steps' : ch.kind === 'month-volume' ? ' kg' : ch.kind.endsWith('workouts') ? '' : ' reps');
const fmtCh = (ch, v) => (ch.kind === 'daily-secs' ? `${Math.floor(v / 60)}:${pad(v % 60)}` : ch.kind === 'month-volume' ? `${r1(v / 1000)} t` : Number(v).toLocaleString());

function ChallengeRow({ ch, data, saveDaily, onEnd, compact }) {
  const st = chStatus(ch, data);
  const daily = ch.kind.startsWith('daily');
  const canAdd = daily && ch.kind !== 'daily-steps' && !st.over;
  const add = (n) => {
    const t = today(); const d = data.daily?.[t] || {};
    const cur = num(d.ch?.[ch.id]) || 0;
    saveDaily(t, { ...d, date: t, ch: { ...(d.ch || {}), [ch.id]: Math.max(0, cur + n) } });
  };
  const steps = ch.kind === 'daily-secs' ? [15, 30, 60] : ch.target >= 100 ? [10, 25, 50] : [5, 10, 20];
  const todayPct = daily && st.todayVal != null ? Math.min(1, st.todayVal / ch.target) : null;
  return (
    <div className={'chrow' + (st.finished ? ' won' : '') + (compact ? ' compact' : '')}>
      <div className="chtop">
        <span className="chic" aria-hidden="true">{ch.ic}</span>
        <div className="chtt">
          <b>{ch.title}</b>
          <small>{daily ? (st.over ? `Ended · ${st.hit} of ${st.of} days hit` : `Day ${st.dayNo} of ${st.of} · ${st.hit} day${st.hit === 1 ? '' : 's'} hit`) : `${fmtCh(ch, st.val)}${ch.kind === 'month-volume' ? '' : ''} of ${fmtCh(ch, st.of)}${ch.kind.endsWith('workouts') ? ' workouts' : ''} · ends ${prettyDate(st.end, { day: 'numeric', month: 'short' })}`}</small>
        </div>
        {st.finished && <span className="chwon">✓ Done</span>}
        {onEnd && !compact && <button className="icon" onClick={onEnd} aria-label={`End ${ch.title}`}>×</button>}
      </div>
      <div className="chbar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((todayPct ?? st.pct) * 100)} aria-label={daily ? 'Today' : 'Progress'}>
        <i style={{ width: `${Math.round((todayPct ?? st.pct) * 100)}%` }} />
      </div>
      {daily && st.todayVal != null && (
        <div className="chtoday">
          <span>Today <b>{fmtCh(ch, st.todayVal)}</b> / {fmtCh(ch, ch.target)}{ch.kind === 'daily-secs' ? '' : chUnit(ch)}{st.todayVal >= ch.target ? ' ✓' : ''}</span>
          {canAdd && <span className="row">{steps.map((n) => <button key={n} className="pill xs" onClick={() => add(n)}>+{ch.kind === 'daily-secs' ? `${n}s` : n}</button>)}{(num(data.daily?.[today()]?.ch?.[ch.id]) || 0) > 0 && <button className="pill xs" onClick={() => add(-steps[0])} aria-label={`Take away ${steps[0]}`}>−</button>}</span>}
          {ch.kind === 'daily-steps' && <span className="fine">From your Daily log</span>}
        </div>
      )}
      {daily && !compact && (
        <div className="chdots" aria-hidden="true">
          {Array.from({ length: ch.days }, (_, k) => { const d = addDays(ch.start, k); const v = d <= today() ? chDayValue(ch, data, d) : null; return <i key={k} className={v == null ? '' : v >= ch.target ? 'hit' : d < today() ? 'miss' : 'now'} />; })}
        </div>
      )}
    </div>
  );
}

function Challenges({ data, setSettings, saveDaily }) {
  const list = data.settings.challenges || [];
  const active = list.filter((c) => !c.ended && !chStatus(c, data).over);
  const past = list.filter((c) => c.ended || chStatus(c, data).over).slice(-8).reverse();
  const [custom, setCustom] = useState({ ex: '', target: '', days: '30', secs: false });
  const start = (ch) => setSettings((st) => { st.challenges = [...(st.challenges || []), ch]; });
  const end = (id) => setSettings((st) => { st.challenges = (st.challenges || []).map((c) => (c.id === id ? { ...c, ended: today() } : c)); });
  const running = new Set(active.map((c) => c.title));
  return (
    <div>
      <div className="card">
        <h3 className="ch">{tx('Your challenges')}</h3>
        {active.length ? active.map((c) => <ChallengeRow key={c.id} ch={c} data={data} saveDaily={saveDaily} onEnd={() => end(c.id)} />) : <p className="fine">No challenge running. Pick one below. Daily ones show on the Workout tab with quick buttons to add reps.</p>}
      </div>
      <div className="card">
        <h3 className="ch">{tx('Start a challenge')}</h3>
        <div className="chtpls">
          {CH_TEMPLATES.map((tp) => {
            const on = running.has(tp.title) || (tp.kind === 'week-workouts' && active.some((c) => c.kind === 'week-workouts'));
            return (
              <button key={tp.title} className="chtpl" disabled={on} onClick={() => start(newChallenge(tp, data.settings))}>
                <span aria-hidden="true">{tp.ic}</span>
                <b>{tp.title}</b>
                <small>{on ? 'Running' : tp.days ? `${tp.days} days` : tp.kind === 'week-workouts' ? 'Mon to Sun' : 'Until month end'}</small>
              </button>
            );
          })}
        </div>
        <h4 className="swh">{tx('Make your own')}</h4>
        <form className="chcustom" onSubmit={(e) => {
          e.preventDefault();
          const tg = num(custom.target), dd = num(custom.days);
          if (!custom.ex.trim() || !tg || !dd) return;
          const ex = custom.ex.trim();
          start(newChallenge({ kind: custom.secs ? 'daily-secs' : 'daily-reps', title: custom.secs ? `${tg}s ${ex} a day` : `${tg} ${ex}${/s$/i.test(ex) ? '' : 's'} a day`, ex: ex.toLowerCase(), target: tg, days: Math.min(100, Math.max(3, dd)), ic: '🎯' }, data.settings));
          setCustom({ ex: '', target: '', days: '30', secs: false });
        }}>
          <label className="fld2 wide"><span>Exercise</span><div><input list="replog-lib" value={custom.ex} onChange={(e) => setCustom({ ...custom, ex: e.target.value })} placeholder="e.g. pull-up" /></div></label>
          <label className="fld2"><span>{custom.secs ? 'Seconds a day' : 'Reps a day'}</span><div><input inputMode="numeric" value={custom.target} onChange={(e) => setCustom({ ...custom, target: e.target.value })} /></div></label>
          <label className="fld2"><span>Days</span><div><input inputMode="numeric" value={custom.days} onChange={(e) => setCustom({ ...custom, days: e.target.value })} /></div></label>
          <label className="fld2 chk"><input type="checkbox" checked={custom.secs} onChange={(e) => setCustom({ ...custom, secs: e.target.checked })} /><span>Timed (seconds)</span></label>
          <button className="btn" type="submit">Start</button>
        </form>
        <datalist id="replog-lib">{LIB.map((x) => <option key={x.name} value={x.name} />)}</datalist>
      </div>
      {past.length > 0 && (
        <div className="card">
          <h3 className="ch">{tx('Finished')}</h3>
          {past.map((c) => { const st = chStatus(c, data); return <div key={c.id} className="hrow"><span>{c.ic} {c.title}</span><b className={st.finished ? 'pos' : ''}>{st.finished ? '✓ Completed' : c.kind.startsWith('daily') ? `${st.hit}/${st.of} days` : `${fmtCh(c, st.val)} / ${fmtCh(c, st.of)}`}</b></div>; })}
        </div>
      )}
    </div>
  );
}

function Badges({ data, index }) {
  const all = useMemo(() => badgesFor(data, index), [data, index]);
  const got = all.filter((b) => b.done);
  const next = all.filter((b) => !b.done && b.have > 0).sort((a, b) => b.have / b.need - a.have / a.need).slice(0, 3);
  const groups = [...new Set(all.map((b) => b.group))];
  const [open, setOpen] = useState(null);
  const Badge = ({ b }) => (
    <button className={'badge' + (b.done ? ' got' : '')} onClick={() => setOpen(open === b.id ? null : b.id)} aria-expanded={open === b.id} aria-label={`${b.name}: ${b.done ? 'earned' : `${b.have} of ${b.need}`}`}>
      <span className="bico" aria-hidden="true">{b.icon}</span>
      <b>{b.name}</b>
      {b.done ? <small>{b.date ? prettyDate(b.date, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Earned'}</small> : <span className="bprog"><i style={{ width: (b.have / b.need) * 100 + '%' }} /></span>}
      {open === b.id && <small className="bdesc">{b.desc}{!b.done ? ` · ${b.hint || `${b.have}${b.unit ? ' ' + b.unit : ''} of ${b.need}${b.unit ? ' ' + b.unit : ''}`}` : ''}</small>}
    </button>
  );
  return (
    <>
      <div className="card badgehead">
        <div className="bcount"><b>{got.length}</b><span>of {all.length} earned</span></div>
        <div className="bprog big"><i style={{ width: (got.length / all.length) * 100 + '%' }} /></div>
        {next.length > 0 && <><p className="fine">Closest next</p><div className="bnext">{next.map((b) => <div key={b.id}><span aria-hidden="true">{b.icon}</span><b>{b.name}</b><small className="fine">{b.have}{b.unit ? ' ' + b.unit : ''} / {b.need}{b.unit ? ' ' + b.unit : ''}</small></div>)}</div></>}
      </div>
      {groups.map((g) => (
        <div key={g} className="card">
          <h3 className="ch">{g}</h3>
          <div className="bgrid2">{all.filter((b) => b.group === g).map((b) => <Badge key={b.id} b={b} />)}</div>
        </div>
      ))}
    </>
  );
}

function PRWall({ data, index }) {
  const recentFrom = addDays(today(), -14);
  const rows = Object.values(index).map((arr) => {
    const name = arr[arr.length - 1].name; const unit = arr[0].unit; const bw = arr[0].bw || unit !== 'reps';
    let best = null;
    for (const r of arr) {
      for (const st of r.sets) {
        const w = num(st.w) || 0, reps = num(st.r) || 0;
        const score = bw ? reps : e1rm(w, reps);
        if (score > 0 && (!best || score > best.score)) best = { score, date: r.date, w, reps };
      }
    }
    if (!best) return null;
    const heavy = bw ? null : Math.max(...arr.flatMap((r) => r.sets.map((st) => num(st.w) || 0)));
    return { name, unit, bw, best, heavy, sessions: arr.length };
  }).filter(Boolean).sort((a, b) => (a.best.date < b.best.date ? 1 : a.best.date > b.best.date ? -1 : b.best.score - a.best.score));
  const mNow = today().slice(0, 7); const mPrev = addDays(`${mNow}-01`, -1).slice(0, 7);
  const monthStats = (m) => {
    const ss = Object.values(data.sessions).filter((x) => x.date.slice(0, 7) === m && sessionStats(x).sets > 0);
    return ss.reduce((a, x) => { const st = sessionStats(x); a.n++; a.sets += st.sets; a.vol += st.vol; return a; }, { n: 0, sets: 0, vol: 0 });
  };
  const A = monthStats(mNow), B = monthStats(mPrev);
  const pct = (a, b) => (b ? Math.round(((a - b) / b) * 100) : null);
  const lifts = Object.values(index).map((arr) => {
    if (arr[0].unit !== 'reps' || arr[0].bw) return null;
    const bestIn = (m) => Math.max(0, ...arr.filter((r) => r.date.slice(0, 7) === m).map((r) => bestOf(r.sets)));
    const a = bestIn(mNow), b = bestIn(mPrev);
    return a && b ? { name: arr[arr.length - 1].name, a, b, d: ((a - b) / b) * 100 } : null;
  }).filter(Boolean).sort((x, y) => y.d - x.d);
  const mName = (m) => prettyDate(`${m}-01`, { month: 'long' });
  if (!rows.length) return <div className="card empty">Finish a few sets and your personal records will show up here.</div>;
  const recent = rows.filter((r) => r.best.date >= recentFrom).length;
  return (
    <>
      <div className="card">
        <h3 className="ch">{mName(mNow)} vs {mName(mPrev)}</h3>
        <div className="tiles">
          {[['Sessions', A.n, B.n], ['Hard sets', A.sets, B.sets], ['Volume kg', fmtK(A.vol), fmtK(B.vol), pct(A.vol, B.vol)]].map(([l, a, b, p]) => (
            <div key={l} className="tile"><b>{a}</b><span>{l} · last month {b}{p != null ? ` · ${p >= 0 ? '+' : ''}${p}%` : ''}</span></div>
          ))}
        </div>
        {lifts.length > 0 ? (
          <div className="histb mt">
            {lifts.slice(0, 12).map((x) => (
              <div key={x.name} className="hrow"><span>{x.name}</span><span className="hsets"><b>{r1(x.b)} → {r1(x.a)} kg</b><b className={x.d >= 0 ? 'pos' : 'neg'}>{x.d >= 0 ? '+' : ''}{r1(x.d)}%</b></span></div>
            ))}
          </div>
        ) : <p className="fine">Lifts you do in both months will be compared here (best estimated 1RM).</p>}
        <p className="fine">The month isn't over yet, so session and set counts will keep climbing.</p>
      </div>
      <div className="card">
        <div className="row between"><h3 className="ch">PR wall</h3><span className="fine">{recent ? `${recent} new in the last 2 weeks` : `${rows.length} lifts`}</span></div>
        <div className="prwall">
          {rows.map((r) => (
            <div key={r.name} className={'prc' + (r.best.date >= recentFrom ? ' new' : '')}>
              <div className="prn"><b>{r.name}</b>{r.best.date >= recentFrom && <span className="tag">New</span>}</div>
              <div className="prv">{r.bw ? <><b>{r.best.reps}</b> {unitLabel(r.unit)}</> : <><b>{r.best.w} × {r.best.reps}</b> · est. 1RM {r1(r.best.score)} kg</>}</div>
              <small>{prettyDate(r.best.date, { day: 'numeric', month: 'short', year: r.best.date.slice(0, 4) !== today().slice(0, 4) ? 'numeric' : undefined })}{r.heavy ? ` · heaviest ${r.heavy} kg` : ''} · {r.sessions} session{r.sessions === 1 ? '' : 's'}</small>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

// Workout buddies: opt in to see each other's streaks, sessions and new bests. Mutual: you see others only once you share.
function Buddies({ data, api, setSettings, syncNow }) {
  const share = data.settings.buddy || {};
  const [st, setSt] = useState({ loading: true });
  const apiRef = useRef(api); apiRef.current = api;
  const load = () => apiRef.current('/api/buddies').then((r) => setSt(r)).catch((e) => setSt({ err: e.message }));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const change = async (patch) => {
    setSt((x) => ({ ...x, loading: true }));
    setSettings((x) => { x.buddy = { ...(x.buddy || {}), ...patch }; });
    await new Promise((r) => setTimeout(r, 50));
    try { await syncNow(); } catch { /* offline: next sync */ }
    load();
  };
  const ago = (d) => { if (!d) return 'no workouts yet'; const n = Math.round((parseDate(today()) - parseDate(d)) / 864e5); return n <= 0 ? 'trained today' : n === 1 ? 'trained yesterday' : `last trained ${n} days ago`; };
  if (st.loading && !st.board && st.opted_in === undefined) return <div className="card"><p className="fine">Loading…</p></div>;
  if (st.err) return <div className="card"><p className="fine err">{st.err}</p><button className="btn sm" onClick={load}>Try again</button></div>;
  if (!st.opted_in) {
    return (
      <div className="card">
        <h3 className="ch">Workout buddies</h3>
        <p className="fine">Share your training with other people on this Rep Log server and see theirs: week streak, sessions and hard sets this week, new bests, and a weekly challenge for the most hard sets (resets every Monday).</p>
        <p className="fine"><b>What's shared:</b> your name, session and set counts, streak, when you last trained, and which lifts you set a best on, as a % gain. <b>Never shared:</b> body weight, measurements, photos, food or back pain. Your actual weights stay private unless you choose to share them.</p>
        <p className="fine">{st.others_sharing ? `${st.others_sharing} other ${st.others_sharing === 1 ? 'person is' : 'people are'} sharing. You'll see them once you share too.` : 'Nobody else is sharing yet. Turn it on and tell your buddy to do the same.'}</p>
        <button className="btn" disabled={st.loading} onClick={() => change({ on: true })}>{st.loading ? 'Turning on…' : 'Share with buddies'}</button>
      </div>
    );
  }
  const board = st.board || [];
  return (
    <>
      <div className="card">
        <div className="row between"><h3 className="ch">{st.challenge}</h3><span className="fine">resets {st.resets}</span></div>
        <div className="lboard">
          {board.map((b, i) => (
            <div key={b.username} className={'lrow' + (b.me ? ' me' : '')}>
              <span className="lrank">{i === 0 && b.sets_week > 0 ? '🏆' : i + 1}</span>
              <span className="lname">{b.name}{b.me ? ' (you)' : ''}</span>
              <span className="lval"><b>{b.sets_week}</b> set{b.sets_week === 1 ? '' : 's'} · {b.sessions_week} session{b.sessions_week === 1 ? '' : 's'}</span>
            </div>
          ))}
        </div>
        {board.length < 2 && <p className="fine">Only you so far. Your buddy needs to open Progress → Buddies and tap Share.</p>}
      </div>
      {board.map((b) => (
        <div key={b.username} className={'card bud' + (b.me ? ' me' : '')}>
          <div className="row between"><h3 className="ch">{b.name}{b.me ? ' (you)' : ''}</h3><span className="fine">{b.last_workout === null && (b.hidden || []).includes('last') ? '' : ago(b.last_workout)}</span></div>
          <div className="tiles">
            <div className="tile"><b>{b.streak ?? '🔒'}</b><span>{b.streak == null ? 'streak kept private' : `week streak at ${b.goal}+ sessions`}</span></div>
            <div className="tile"><b>{b.sessions_week}<small>/{b.goal}</small></b><span>sessions this week</span></div>
            <div className="tile"><b>{b.pr_count ?? '🔒'}</b><span>{b.pr_count == null ? 'bests kept private' : `new best${b.pr_count === 1 ? '' : 's'} this week`}</span></div>
          </div>
          {b.me && (b.hidden || []).length > 0 && <p className="fine">Others see 🔒 for what you keep private.</p>}
          {b.prs.length > 0 && (
            <div className="histb mt">
              {b.prs.map((p) => <div key={p.name} className="hrow"><span>🔥 {p.name}</span><span className="hsets">{p.e1rm ? <b>{p.e1rm} kg 1RM</b> : null}<b className="pos">+{p.gain_pct}%</b></span></div>)}
            </div>
          )}
        </div>
      ))}
      <div className="card">
        <h3 className="ch">Your sharing</h3>
        <p className="fine">Your name, sessions and hard sets this week always show while you share: that's the weekly challenge. Choose what else others see.</p>
        <Toggle label="My new bests" sub="Which lifts you beat this week, as a % gain" on={share.prs !== false} set={(v) => change({ prs: v, ...(v ? {} : { lifts: false }) })} />
        {share.prs !== false && <Toggle label="The weights on my bests" sub="Off: only the % gain shows" on={!!share.lifts} set={(v) => change({ lifts: v })} />}
        <Toggle label="My week streak" on={share.streak !== false} set={(v) => change({ streak: v })} />
        <Toggle label="When I last trained" on={share.last !== false} set={(v) => change({ last: v })} />
        <button className="btn ghost sm mt danger-t" onClick={() => change({ on: false })}>Stop sharing</button>
        <p className="fine">Stop sharing and you disappear from everyone's board straight away, and theirs disappears from yours.</p>
      </div>
    </>
  );
}

// ── Progressive overload planner: a 4–8 week target path for each main lift, and whether you're ahead or behind it. ──
const TGT_LOWER = ['Quads', 'Hamstrings', 'Glutes'];
const TGT_PACE = { easy: [0.6, 'Easy'], steady: [1, 'Steady'], push: [1.5, 'Push'] };
const round25 = (w) => Math.max(0, Math.round(w / 2.5) * 2.5);
function liftTrend(rows, weeks = 8) {
  const from = addDays(today(), -weeks * 7);
  const pts = rows.filter((r) => r.date >= from).map((r) => [daysBetween(from, r.date) / 7, bestOf(r.sets)]).filter(([, y]) => y);
  if (pts.length < 3) return null;
  const n = pts.length, mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n;
  const sxx = pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0);
  return sxx ? pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / sxx : null;
}
function planTargets(data, index) {
  const { settings } = data;
  const inPlan = new Map();
  for (const d of DAYS) for (const ex of settings.plan[d]?.ex || []) if (ex.unit === 'reps' && !ex.bw && (libFind(ex.name)?.kind || ex.kind) === 'c') inPlan.set(slug(ex.name), ex);
  const saved = settings.targets || {};
  const keys = new Set([...inPlan.keys(), ...Object.keys(saved)]);
  const lw = weightOn(data.body, today());
  const cutting = num(settings.targetWeight) && lw && num(settings.targetWeight) < lw - 1;
  const out = [];
  for (const k of keys) {
    const rows = index[k];
    if (!rows || rows.length < 2) continue;
    const last = rows[rows.length - 1], name = last.name;
    const now = r1(Math.max(bestOf(last.sets), rows.length > 1 ? bestOf(rows[rows.length - 2].sets) : 0));
    const m = muscleOf(name, settings);
    const base = (TGT_LOWER.includes(m) ? 1.25 : 0.75) / 100 * (cutting ? 0.5 : 1);
    const reps = num(inPlan.get(k)?.hi) || 8;
    const pace = liftTrend(rows);
    const t = saved[k];
    let plan = null;
    if (t) {
      const rate = base * (TGT_PACE[t.pace]?.[0] || 1);
      const goal = r1(t.start * (1 + rate * t.weeks));
      const end = addDays(t.from, t.weeks * 7);
      const wk = Math.min(t.weeks, Math.max(0, daysBetween(t.from, today()) / 7));
      const expect = t.start + (goal - t.start) * (wk / t.weeks);
      const diff = (now / expect - 1) * 100;
      plan = { ...t, goal, end, expect: r1(expect), done: today() >= end, status: diff >= 1 ? 'ahead' : diff <= -1.5 ? 'behind' : 'on', diff: Math.round(diff * 10) / 10,
        aim: round25(expect * (1 + (t.weeks ? (goal - t.start) / t.weeks / t.start : 0)) / (1 + reps / 30)), reps,
        pts: rows.filter((r) => r.date >= addDays(t.from, -21)).map((r) => ({ x: r.date, y: r1(bestOf(r.sets)) })).filter((p) => p.y),
        path: [{ x: t.from, y: r1(t.start) }, { x: end, y: goal }] };
    }
    out.push({ k, name, now, m, base, cutting, pace: pace == null ? null : r1(pace), reps, plan, n: rows.length });
  }
  return out.sort((a, b) => (!!b.plan - !!a.plan) || b.n - a.n);
}

function Targets({ data, index, setSettings }) {
  const list = useMemo(() => planTargets(data, index), [data, index]);
  const [open, setOpen] = useState(null); // lift key being set up
  const [form, setForm] = useState({ weeks: 6, pace: 'steady' });
  const start = (x) => { setSettings((s) => { s.targets = { ...(s.targets || {}), [x.k]: { start: x.now, from: today(), weeks: form.weeks, pace: form.pace } }; }); setOpen(null); };
  const stop = (x) => setSettings((s) => { const t = { ...(s.targets || {}) }; delete t[x.k]; s.targets = t; });
  if (!list.length) return <div className="card empty">Log a main lift from your plan at least twice, then set a target for it here.</div>;
  const STATUS = { ahead: ['▲ Ahead of plan', 'pos'], on: ['● On track', ''], behind: ['▼ Behind plan', 'neg'] };
  return (
    <>
      <p className="fine">Pick a main lift and a time frame. Rep Log draws a target path for your estimated 1RM and tells you the weight to aim for each week. Lower-body lifts climb about 1¼% a week, upper-body about ¾%{list[0]?.cutting ? ', halved while you cut, since strength rises slower in a deficit' : ''}.</p>
      {list.map((x) => (
        <div key={x.k} className={'card tgt' + (x.plan ? ' on' : '')}>
          <div className="row between"><h3 className="ch">{x.name}</h3>{x.plan && <span className={'tstat ' + STATUS[x.plan.status][1]}>{x.plan.done ? (x.now >= x.plan.goal ? '✓ Target hit' : 'Plan finished') : STATUS[x.plan.status][0]}</span>}</div>
          {x.plan ? (
            <>
              <div className="tiles">
                <div className="tile"><b>{x.now}</b><span>est. 1RM now, kg</span></div>
                <div className="tile"><b>{x.plan.done ? x.plan.goal : x.plan.expect}</b><span>{x.plan.done ? 'target, kg' : 'on the path today'}</span></div>
                <div className="tile"><b>{x.plan.goal}</b><span>target by {prettyDate(x.plan.end, { day: 'numeric', month: 'short' })}</span></div>
              </div>
              <LineChart unit="kg" series={[{ label: 'Your est. 1RM', points: x.plan.pts }, { label: 'Target path', points: x.plan.path }]} />
              {!x.plan.done ? (
                <p className="tgtaim">This week, aim for <b>{x.plan.aim} kg × {x.reps}</b> on your top set.<small className="fine"> {x.plan.status === 'behind' ? "You're a little behind: keep the weight and add a rep each session before adding load." : x.plan.status === 'ahead' ? "You're ahead: keep the jumps small so form stays solid." : 'Right on the path.'}</small></p>
              ) : <p className="fine">{x.now >= x.plan.goal ? `You reached ${x.plan.goal} kg. ` : `You finished ${r1(x.now - x.plan.goal)} kg from the target. `}Start the next block from where you are now.</p>}
              <div className="row">{x.plan.done && <button className="btn sm" onClick={() => setOpen(x.k)}>Plan the next block</button>}<button className="btn ghost sm" onClick={() => stop(x)}>{x.plan.done ? 'Clear' : 'Stop this plan'}</button></div>
            </>
          ) : (
            <p className="fine">Est. 1RM {x.now} kg · {x.pace == null ? 'not enough recent sessions for a trend' : `your pace over 8 weeks: ${x.pace > 0 ? '+' : ''}${x.pace} kg a week`}</p>
          )}
          {open === x.k ? (
            <div className="tgtform">
              <div className="lfilters"><span className="fine">Weeks</span>{[4, 6, 8].map((w) => <button key={w} className={'pill xs' + (form.weeks === w ? ' solid' : '')} onClick={() => setForm({ ...form, weeks: w })}>{w}</button>)}</div>
              <div className="lfilters"><span className="fine">Pace</span>{Object.entries(TGT_PACE).map(([k, [, l]]) => <button key={k} className={'pill xs' + (form.pace === k ? ' solid' : '')} onClick={() => setForm({ ...form, pace: k })}>{l}</button>)}</div>
              <p className="fine">Target: <b>{r1(x.now * (1 + x.base * TGT_PACE[form.pace][0] * form.weeks))} kg</b> est. 1RM by {prettyDate(addDays(today(), form.weeks * 7), { day: 'numeric', month: 'short' })} (+{r1(x.now * x.base * TGT_PACE[form.pace][0] * form.weeks)} kg).</p>
              <div className="row"><button className="btn sm" onClick={() => start(x)}>Start</button><button className="btn ghost sm" onClick={() => setOpen(null)}>Cancel</button></div>
            </div>
          ) : !x.plan && <button className="btn ghost sm" onClick={() => { setForm({ weeks: 6, pace: 'steady' }); setOpen(x.k); }}>Set a target</button>}
        </div>
      ))}
    </>
  );
}

function ProgNav({ view, setView, inMore, more, setMore, extra }) {
  return (
    <>
      {view === 'history' && <h1 className="ttl">{tx('Progress')}</h1>}
      <div className="subnav" role="tablist" aria-label="Progress views">
        {PROG_MAIN.map(([k, l]) => <button key={k} role="tab" aria-selected={view === k} className={view === k ? 'on' : ''} onClick={() => { setView(k); setMore(false); }}>{tx(l)}</button>)}
        <button role="tab" aria-selected={!!inMore} aria-expanded={more} className={inMore ? 'on' : ''} onClick={() => setMore(!more)}>{inMore ? tx(inMore[1]) : tx('More')} ▾</button>
      </div>
      {more && (
        <div className="moremenu" role="menu">
          {extra.map(([k, l, d]) => <button key={k} role="menuitem" className={view === k ? 'on' : ''} onClick={() => { setView(k); setMore(false); }}><b>{tx(l)}</b><small>{tx(d)}</small></button>)}
        </div>
      )}
    </>
  );
}
const PROG_MAIN = [['overview', 'Overview'], ['history', 'History'], ['lifts', 'Lifts'], ['muscles', 'Muscles']];
const PROG_MORE = [['targets', 'Targets', 'Week-by-week aims for your main lifts'], ['prs', 'Personal bests', 'Every best set, newest first'], ['month', 'This month', 'Sessions, volume and bests this month'], ['year', 'Year in review', 'Your training year, ready to share'], ['challenges', 'Challenges', '100 push-ups a day and other goals'], ['badges', 'Badges', 'Milestones you have unlocked'], ['buddies', 'Buddies', 'Weekly challenge with friends'], ['back', 'Back pain', 'How your back feels around training'], ['ready', 'Readiness', 'How sleep and energy change your lifts'], ['sensor', 'Sensor sets', 'Speed, range and muscle activation from the rep sensor']];
function Progress({ data, index, buddy, setSettings, saveDaily, history, start = 'overview' }) {
  const [view, setView] = useState(start);
  const [more, setMore] = useState(false);
  const extra = PROG_MORE.filter(([k]) => (k !== 'buddies' || buddy) && (k !== 'back' || data.settings.trackPain !== false));
  const inMore = extra.find(([k]) => k === view);
  if (view === 'history') return (
    <div className="page">
      <ProgNav view={view} setView={setView} inMore={inMore} more={more} setMore={setMore} extra={extra} />
      {history}
    </div>
  );
  return (
    <div className="page">
      <h1 className="ttl">{tx('Progress')}</h1>
      <ProgNav view={view} setView={setView} inMore={inMore} more={more} setMore={setMore} extra={extra} />
      {view === 'overview' && <Overview data={data} index={index} />}
      {view === 'muscles' && <MuscleMap data={data} />}
      {view === 'challenges' && <Challenges data={data} setSettings={setSettings} saveDaily={saveDaily} />}
      {view === 'badges' && <Badges data={data} index={index} />}
      {view === 'year' && <YearReview data={data} index={index} />}
      {view === 'targets' && <Targets data={data} index={index} setSettings={setSettings} />}
      {view === 'prs' && <PRWall data={data} index={index} />}
      {view === 'buddies' && buddy && <Buddies data={data} {...buddy} />}
      {view === 'lifts' && <Lifts index={index} settings={data.settings} />}
      {view === 'month' && <MonthReport data={data} index={index} />}
      {view === 'back' && <BackView data={data} />}
      {view === 'ready' && <Readiness data={data} />}
      {view === 'sensor' && <SensorSets data={data} />}
    </div>
  );
}

/* ───────────────────────── Body ───────────────────────── */

async function compressImage(file, maxSide = 720) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas');
  cv.width = Math.round(bmp.width * s); cv.height = Math.round(bmp.height * s);
  cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
  let q = 0.72, url = cv.toDataURL('image/jpeg', q);
  while (url.length > 200000 && q > 0.35) { q -= 0.1; url = cv.toDataURL('image/jpeg', q); }
  return url;
}

// In-app camera with a faint copy of your last photo on top, so every photo matches the same pose and distance.
function CameraSheet({ pose, guide, onShot, onClose }) {
  const vid = useRef(null);
  const cvs = useRef(null);
  const guideImg = useRef(null);
  const opRef = useRef(35);
  const [facing, setFacing] = useState('user');
  const [err, setErr] = useState('');
  const [op, setOp] = useState(35);
  const [delay, setDelay] = useState(5);
  const [count, setCount] = useState(0);
  useEffect(() => {
    let stream = null; let alive = true;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 1706 } }, audio: false });
        if (!alive) { stream.getTracks().forEach((t) => t.stop()); return; }
        vid.current.srcObject = stream; await vid.current.play(); setErr('');
      } catch { setErr('Camera not available here. Allow camera access in the browser, or use Add photo instead.'); }
    })();
    return () => { alive = false; if (stream) stream.getTracks().forEach((t) => t.stop()); };
  }, [facing]);
  useEffect(() => { opRef.current = op; }, [op]);
  useEffect(() => {
    if (!guide) { guideImg.current = null; return; }
    const im = new Image(); im.onload = () => { guideImg.current = im; }; im.src = guide.img;
  }, [guide]);
  // Draw the camera and the guide together on a canvas, so the guide always shows on top.
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const v = vid.current, c = cvs.current;
      if (v && c && v.videoWidth) {
        if (c.width !== v.videoWidth) { c.width = v.videoWidth; c.height = v.videoHeight; }
        const g = c.getContext('2d');
        g.save();
        if (facing === 'user') { g.translate(c.width, 0); g.scale(-1, 1); }
        g.globalAlpha = 1; g.drawImage(v, 0, 0, c.width, c.height);
        const im = guideImg.current;
        if (im && opRef.current > 0) {
          const sc = Math.min(c.width / im.width, c.height / im.height);
          const w = im.width * sc, h = im.height * sc;
          g.globalAlpha = opRef.current / 100; g.drawImage(im, (c.width - w) / 2, (c.height - h) / 2, w, h);
        }
        g.restore();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [facing]);
  const snap = () => {
    const v = vid.current; if (!v || !v.videoWidth) return;
    const sc = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
    const cv = document.createElement('canvas'); cv.width = Math.round(v.videoWidth * sc); cv.height = Math.round(v.videoHeight * sc);
    cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height);
    let q = 0.72, url = cv.toDataURL('image/jpeg', q);
    while (url.length > 200000 && q > 0.35) { q -= 0.1; url = cv.toDataURL('image/jpeg', q); }
    try { navigator.vibrate && navigator.vibrate(80); } catch { /* none */ }
    onShot(url);
  };
  const go = () => {
    if (!delay) { snap(); return; }
    let c = delay; setCount(c);
    const id = setInterval(() => { c--; setCount(c); if (c <= 0) { clearInterval(id); snap(); } }, 1000);
  };
  return (
    <Sheet title={`${pose} photo`} onClose={onClose}>
      {err ? <p className="fine warnt">{err}</p> : (
        <div className="cambox">
          <video ref={vid} playsInline muted className="camsrc" />
          <canvas ref={cvs} aria-label="Camera preview" />
          {count > 0 && <b className="camcount">{count}</b>}
        </div>
      )}
      {guide ? (
        <label className="fld2"><span>Guide from {prettyDate(guide.date, { day: 'numeric', month: 'short' })} · {op}% visible</span><input type="range" min="0" max="70" value={op} onChange={(e) => setOp(+e.target.value)} /></label>
      ) : <p className="fine">Your first {pose.toLowerCase()} photo becomes the guide for the next ones.</p>}
      <div className="row">
        <span className="fine">Timer</span>
        {[0, 5, 10].map((t) => <button key={t} className={'pill xs' + (delay === t ? ' solid' : '')} onClick={() => setDelay(t)}>{t ? `${t}s` : 'Off'}</button>)}
        <button className="pill xs" onClick={() => setFacing(facing === 'user' ? 'environment' : 'user')}>Flip camera</button>
      </div>
      <button className="btn block" disabled={!!err || count > 0} onClick={go}>{count > 0 ? `Taking photo in ${count}…` : 'Take photo'}</button>
    </Sheet>
  );
}

function Photos({ photos, savePhoto, deletePhoto, showToast, setAsk }) {
  const list = Object.values(photos).sort((a, b) => (a.date < b.date ? 1 : -1));
  const [pose, setPose] = useState('Front');
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const [cmp, setCmp] = useState({ a: '', b: '', x: 50 });
  const [view, setView] = useState(null);
  const [cam, setCam] = useState(false);
  const ofPose = list.filter((p) => p.pose === pose);
  const A = photos[cmp.a] || ofPose[ofPose.length - 1];
  const B = photos[cmp.b] || ofPose[0];
  return (
    <div className="card">
      <h3 className="ch">Progress photos</h3>
      <p className="fine">Same spot, same light, same time of day. Photos are stored on this device and on your server, never anywhere public.</p>
      <div className="row mt">
        {['Front', 'Side', 'Back'].map((p) => <button key={p} className={'pill' + (pose === p ? ' solid' : '')} onClick={() => { setPose(p); setCmp({ a: '', b: '', x: 50 }); }}>{p}</button>)}
        <input type="date" className="dsm" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Photo date" />
        <button className="btn sm" onClick={() => setCam(true)}>Camera with guide</button>
        <label className="btn ghost sm filebtn">{busy ? 'Saving…' : 'Add photo'}
          <input type="file" accept="image/*" onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = '';
            if (!f) return;
            setBusy(true);
            try { const img = await compressImage(f); const id = `${date}-${pose[0].toLowerCase()}-${rid().slice(0, 4)}`; savePhoto(id, { id, date, pose, img }); }
            catch { showToast({ msg: "Couldn't read that image" }); }
            setBusy(false);
          }} />
        </label>
      </div>
      {ofPose.length >= 2 && A && B && (
        <div className="cmp">
          <div className="cmpbox">
            <img src={A.img} alt={`${pose} ${A.date}`} />
            <img src={B.img} alt={`${pose} ${B.date}`} style={{ clipPath: `inset(0 0 0 ${cmp.x}%)` }} />
            <i className="cmpline" style={{ left: cmp.x + '%' }} />
            <span className="cmpl">{prettyDate(A.date, { day: 'numeric', month: 'short' })}</span>
            <span className="cmpr">{prettyDate(B.date, { day: 'numeric', month: 'short' })}</span>
          </div>
          <input type="range" min="0" max="100" value={cmp.x} onChange={(e) => setCmp({ ...cmp, x: +e.target.value })} aria-label="Compare slider" />
          <div className="bgrid">
            <label className="fld2"><span>Before</span><div><select value={A.id} onChange={(e) => setCmp({ ...cmp, a: e.target.value })}>{ofPose.map((p) => <option key={p.id} value={p.id}>{p.date}</option>)}</select></div></label>
            <label className="fld2"><span>After</span><div><select value={B.id} onChange={(e) => setCmp({ ...cmp, b: e.target.value })}>{ofPose.map((p) => <option key={p.id} value={p.id}>{p.date}</option>)}</select></div></label>
          </div>
        </div>
      )}
      {list.length > 0 && (
        <div className="thumbs">
          {list.map((p) => (
            <button key={p.id} className="thumb" onClick={() => setView(p)} aria-label={`${p.pose} photo, ${p.date}`}>
              <img src={p.img} alt="" loading="lazy" /><span>{prettyDate(p.date, { day: 'numeric', month: 'short' })} · {p.pose}</span>
            </button>
          ))}
        </div>
      )}
      {cam && (
        <CameraSheet pose={pose} guide={ofPose[0]} onClose={() => setCam(false)}
          onShot={(img) => { const id = `${date}-${pose[0].toLowerCase()}-${rid().slice(0, 4)}`; savePhoto(id, { id, date, pose, img }); setCam(false); showToast({ msg: `${pose} photo saved` }); }} />
      )}
      {view && (
        <Sheet title={`${view.pose} · ${prettyDate(view.date)}`} onClose={() => setView(null)}>
          <img className="full" src={view.img} alt={`${view.pose} ${view.date}`} />
          <div className="row end"><button className="btn ghost sm danger-t" onClick={() => setAsk({ msg: 'Delete this photo?', ok: () => { const p = view; deletePhoto(p.id); setView(null); showToast({ msg: 'Photo deleted', undo: () => savePhoto(p.id, { id: p.id, date: p.date, pose: p.pose, img: p.img }) }); } })}>Delete photo</button></div>
        </Sheet>
      )}
    </div>
  );
}

// ── Posture: pick what you want to correct (with simple self-tests), follow a daily corrective routine,
// and check a side-on photo for forward head, rounded shoulders, sway back and locked knees. ──
const POSTURE = [
  { id: 'apt', ic: '🍑', name: 'Anterior pelvic tilt', what: 'The pelvis tips forward: lower back arched, belly pushed out, bum sticking out. Usually tight hip flexors and lower back with weak glutes and deep abs.',
    tests: [['Wall test', 'Stand with heels, bum and shoulders against a wall. If a flat hand slides easily behind your lower back with room to spare, your pelvis probably tips forward.'], ['Thomas test', 'Lie with your bum at the edge of a bed and hug one knee to your chest. If the other thigh lifts off the bed, that hip flexor is tight. Check both sides.']],
    fix: [['Kneeling hip flexor stretch', 30, 'sec'], ['Glute bridge', 12], ['Dead bug', 8], ['Couch stretch (gentle)', 30, 'sec'], ['Bird dog', 8], ['Standing quad stretch', 30, 'sec']],
    cue: 'During the day: squeeze your glutes lightly and tuck your tailbone a little when you stand. In squats and deadlifts, brace your abs before each rep instead of arching.' },
  { id: 'fhp', ic: '📱', name: 'Forward head', photo: 'head', what: 'The head sits in front of the shoulders, often from phones and screens. It loads the neck and upper back.',
    tests: [['Wall test', 'Stand with heels, bum and shoulders on a wall and look straight ahead. If the back of your head doesn\'t touch the wall without tipping your chin up, your head sits forward.']],
    fix: [['Chin tuck', 10], ['Wall slide', 10], ['Prone Y raise', 10], ['Thoracic open book', 8]],
    cue: 'Raise your screen to eye level and do 5 chin tucks every time you unlock your phone.' },
  { id: 'rs', ic: '🫱', name: 'Rounded shoulders', photo: 'trunk', what: 'Shoulders roll forward and in. Tight chest, weak upper back and rear shoulders.',
    tests: [['Arms-hang test', 'Stand relaxed with arms hanging. If your knuckles face forward instead of your thumbs, your shoulders roll in.']],
    fix: [['Doorway chest stretch', 30, 'sec'], ['Band pull-apart', 15], ['Face pull', 12], ['Prone Y-T raise', 10], ['Band external rotation', 12]],
    cue: 'Do about two pulls for every press in your plan: rows, face pulls and pull-aparts.' },
  { id: 'kyph', ic: '🐢', name: 'Upper-back rounding', photo: 'trunk', what: 'A rounded upper back (thoracic kyphosis). Stiff mid-back and weak muscles between the shoulder blades.',
    tests: [['Wall angel test', 'Back to a wall, arms in a goalpost shape. If your elbows and wrists can\'t reach the wall without your lower back arching, your upper back is stiff.']],
    fix: [['Cat-cow', 8], ['Thoracic open book', 8], ['Bench thoracic extension', 8], ['Prone Y raise', 10], ['Thoracic rolling', 45, 'sec']],
    cue: 'Every hour at a desk, sit tall and squeeze your shoulder blades together for 5 seconds, 5 times.' },
  { id: 'sway', ic: '🪝', name: 'Sway back', photo: 'sway', what: 'Hips drift forward of the ankles and the upper body leans back to balance. Often weak deep abs and glutes, and standing "hanging" on your joints.',
    tests: [['Side photo', 'From the side, your hips should sit over your ankles. If they\'re clearly in front, with your shoulders behind them, that\'s sway back. The photo check measures this.']],
    fix: [['Dead bug', 8], ['Glute bridge', 12], ['Plank', 30, 'sec'], ['Side plank', 20, 'sec'], ['Lying hamstring stretch (towel)', 30, 'sec']],
    cue: 'Stand with your weight over the middle of your feet, not hanging into your hips.' },
  { id: 'knee', ic: '🦵', name: 'Locked-out knees', photo: 'knee', what: 'Knees pushed back past straight when you stand (hyperextension), which loads the joint instead of the muscles.',
    tests: [['Side photo', 'From the side, a straight line from hip to ankle should pass through the knee. If the knee sits behind it, you lock out. The photo check measures this.']],
    fix: [['Slider hamstring curl', 8], ['Single-leg glute bridge', 10], ['Step-up', 10]],
    cue: 'Stand with a "soft" knee. In leg press and squats, stop just short of locking out.' },
  { id: 'valgus', ic: '🔻', name: 'Knees cave in', what: 'Knees drift inward in squats, lunges or landing. Usually weak hip abductors and glutes.',
    tests: [['Single-leg squat test', 'Facing a mirror, slowly squat a little on one leg. If the knee falls in past your big toe, the hip isn\'t controlling it. Check both legs.']],
    fix: [['Clamshell', 15], ['Lateral band walk', 12], ['Single-leg glute bridge', 10], ['Step-up', 10]],
    cue: 'In squats and lunges, think "knees out over the little toes".' },
  { id: 'feet', ic: '🦶', name: 'Flat feet / rolling in', what: 'The arch collapses and the ankles roll in, which can pull the knees in too.',
    tests: [['Wet footprint test', 'Wet your feet and stand on paper or a dry floor. If you see almost the whole sole with no curve on the inside, your arch is low.']],
    fix: [['Short-foot drill', 10], ['Toe yoga', 10], ['Tibialis raise', 15], ['Single-leg calf raise', 10]],
    cue: 'Spend some time barefoot at home, and keep a little arch when you stand.' },
  { id: 'lat', ic: '⚖️', name: 'Uneven hips or shoulders', what: 'One hip or shoulder sits higher. Often habit (always the same bag shoulder or standing leg) and side-to-side strength differences.',
    tests: [['Mirror test', 'Facing a mirror, put your hands on the top of your hip bones. If one hand is clearly higher, your hips are uneven. Check your shoulders the same way.']],
    fix: [['Side plank', 20, 'sec'], ['Suitcase carry', 30, 'sec'], ['Clamshell', 15], ['Single-leg glute bridge', 10]],
    cue: 'Switch your bag shoulder and standing leg, and do one-sided exercises on your weaker side first.' },
];
const POSTURE_ID = Object.fromEntries(POSTURE.map((p) => [p.id, p]));
const PHOTO_M = { head: ['Forward head', 'Ear in front of the shoulder', '°'], trunk: ['Shoulders vs hips', 'Shoulders in front of (+) or behind (−) the hips', '°'], sway: ['Hips vs ankles', 'Hips pushed in front of the ankles', '°'], knee: ['Knees', 'Behind (−) the hip–ankle line means locked out', '°'] };
// The daily routine: the first moves for each chosen issue, no repeats, about 8–12 minutes.
function postureRows(issues) {
  const seen = new Set(), rows = [];
  const per = issues.length <= 1 ? 5 : issues.length === 2 ? 3 : 2;
  for (const id of issues) {
    for (const [name, hi, unit] of (POSTURE_ID[id]?.fix || []).slice(0, per)) {
      const x = libFind(name);
      if (!x || seen.has(name) || rows.length >= 9) continue;
      seen.add(name);
      const u = unit || x.unit || 'reps';
      rows.push({ name, unit: u, hi, sets: u === 'sec' ? 1 : 2, note: x.note || '' });
    }
  }
  return rows;
}

function PostureSheet({ data, setSettings, onClose, onStart }) {
  const P = data.settings.posture || {};
  const issues = P.issues || [];
  const [tab, setTab] = useState(issues.length ? 'routine' : 'issues');
  const [open, setOpen] = useState(null);
  const set = (fn) => setSettings((s) => { s.posture = { issues: [], checks: [], daily: true, ...(s.posture || {}) }; fn(s.posture); });
  const toggle = (id) => set((p) => { p.issues = p.issues.includes(id) ? p.issues.filter((x) => x !== id) : [...p.issues, id]; });
  const rows = postureRows(issues);
  const mins = rows.length ? flowMins(flowSteps(rows)) : 0;
  const TABS = [['issues', 'My posture'], ['routine', 'Routine'], ...(inClaude() ? [] : [['photo', 'Photo check']])];
  return (
    <div className="modal bottom" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet posture" role="dialog" aria-modal="true" aria-label="Posture">
        <div className="row between"><h2 className="sh">Posture</h2><button className="icon" onClick={onClose} aria-label="Close">×</button></div>
        <div className="seg2" role="tablist">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
        {tab === 'issues' && (
          <>
            <p className="fine">Tick what you want to work on. Not sure? Open one and try its quick self-test{inClaude() ? '' : ', or use the photo check'}.</p>
            {POSTURE.map((x) => {
              const on = issues.includes(x.id);
              return (
                <div key={x.id} className={'pissue' + (on ? ' on' : '')}>
                  <div className="row between">
                    <button className="pname" onClick={() => setOpen(open === x.id ? null : x.id)} aria-expanded={open === x.id}><span aria-hidden="true">{x.ic}</span> {x.name} <small>{open === x.id ? '▴' : '▾'}</small></button>
                    <label className="pchk"><input type="checkbox" checked={on} onChange={() => toggle(x.id)} /> <span>{on ? 'Working on it' : 'Add'}</span></label>
                  </div>
                  {open === x.id && (
                    <div className="pmore">
                      <p className="fine">{x.what}</p>
                      {x.tests.map(([t, d]) => <p key={t} className="ptest"><b>{t}:</b> {d}</p>)}
                      <p className="fine"><b>Corrective moves:</b> {x.fix.map((f) => f[0]).join(', ')}</p>
                      <p className="fine">💡 {x.cue}</p>
                    </div>
                  )}
                </div>
              );
            })}
            <p className="fine">These are general corrective exercises, not a diagnosis. If something hurts, or you have back pain that spreads into a leg, numbness or tingling, see a physio before starting.</p>
          </>
        )}
        {tab === 'routine' && (
          issues.length ? (
            <>
              <p className="fine">For {issues.map((i) => POSTURE_ID[i]?.name.toLowerCase()).join(', ')}. About {mins} minutes, best done daily or after training. Most people notice a change in 4–8 weeks.</p>
              <div className="prows">{rows.map((r) => <div key={r.name} className="hrow"><span>{r.name}</span><span className="fine">{r.sets > 1 ? `${r.sets} × ` : ''}{r.hi}{r.unit === 'sec' ? ' s' : ' reps'}{/side|each/i.test(r.note) ? ' each side' : ''}</span></div>)}</div>
              <button className="btn block" onClick={() => onStart(rows)}>▶ Follow along · {mins} min</button>
              <Toggle label="Remind me on the Workout tab" sub="A posture card shows each day until you've done the routine" on={P.daily !== false} set={(v) => set((p) => { p.daily = v; })} />
              {issues.map((i) => <p key={i} className="fine">💡 <b>{POSTURE_ID[i].name}:</b> {POSTURE_ID[i].cue}</p>)}
            </>
          ) : <p className="fine">Pick at least one thing to work on in My posture first.</p>
        )}
        {tab === 'photo' && <PhotoCheck checks={P.checks || []} issues={issues} set={set} />}
      </div>
    </div>
  );
}

function PhotoCheck({ checks, issues, set }) {
  const [st, setSt] = useState({ phase: 'pick' });
  const cvs = useRef(null);
  const fileIn = useRef(null);
  const run = async (file) => {
    setSt({ phase: 'load' });
    try {
      const url = URL.createObjectURL(file);
      const img = new Image(); img.src = url; await img.decode();
      const { postureFromImage } = await import('./formcheck/formcheck.js');
      const r = await postureFromImage(img);
      setSt({ phase: r.ok ? 'done' : 'bad', r, img, url });
    } catch (e) { setSt({ phase: 'err', msg: e.message }); }
  };
  useEffect(() => {
    if (!st.img || !cvs.current) return;
    const { img, r } = st, c = cvs.current, W = Math.min(720, img.naturalWidth), s = W / img.naturalWidth, H = img.naturalHeight * s;
    c.width = W; c.height = H;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, W, H);
    const P = (k) => [r.pts[k].x * s, r.pts[k].y * s];
    const [ear, sh, hip, kn, an] = r.use.map(P);
    g.setLineDash([8, 8]); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2; g.beginPath(); g.moveTo(an[0], an[1]); g.lineTo(an[0], Math.max(0, ear[1] - 40)); g.stroke(); g.setLineDash([]);
    g.strokeStyle = accentHex(); g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); [ear, sh, hip, kn, an].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    g.fillStyle = '#fff'; for (const [x, y] of [ear, sh, hip, kn, an]) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
  }, [st]);
  useEffect(() => () => { if (st.url) URL.revokeObjectURL(st.url); }, [st.url]);
  const LV = ['Good', 'Mild', 'Marked'];
  const suggest = st.r?.ok ? [...new Set([st.r.m.head.lvl && 'fhp', st.r.m.trunk.lvl && st.r.m.trunk.v > 0 && 'rs', st.r.m.trunk.lvl && st.r.m.trunk.v < 0 && 'sway', st.r.m.sway.lvl && 'sway', st.r.m.knee.lvl && 'knee'].filter(Boolean))].filter((i) => !issues.includes(i)) : [];
  const hist = checks.slice(-12);
  return (
    <>
      <p className="fine">Stand side-on to the camera, relaxed as you normally stand, arms by your sides. The whole body from head to feet should be in frame, in fitted clothes and good light. Use a timer or ask someone to take it at hip height. The photo stays on your phone; only the angles are saved.</p>
      <div className="row"><button className="btn sm" onClick={() => fileIn.current?.click()} disabled={st.phase === 'load'}>{st.phase === 'load' ? 'Checking…' : '📷 Take or choose a side photo'}</button></div>
      <input ref={fileIn} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run(f); }} />
      {st.phase === 'load' && <p className="fine">Finding your joints… The first time this downloads the pose model (about 12 MB).</p>}
      {(st.phase === 'err' || st.phase === 'bad') && <p className="fine err">{st.phase === 'bad' ? st.r.msg : `Couldn't check the photo: ${st.msg}`}</p>}
      {st.img && <canvas ref={cvs} className="pcanvas" aria-label="Your photo with the posture line drawn on it" />}
      {st.phase === 'done' && (
        <>
          <div className="pmetrics">
            {Object.entries(PHOTO_M).map(([k, [name, sub]]) => {
              const x = st.r.m[k];
              return <div key={k} className={'pm l' + x.lvl}><span>{name}<small className="fine">{sub}</small></span><b>{x.v > 0 ? '+' : ''}{x.v}°<small>{LV[x.lvl]}</small></b></div>;
            })}
          </div>
          <p className="fine">The dashed line is a plumb line up from your ankle; in good posture your ear, shoulder, hip and knee sit close to it. One photo is a rough guide, since how you stand that moment matters, so compare a few over the weeks. Pelvic tilt can't be read from a photo like this: use the self-tests in My posture.</p>
          {suggest.length > 0 && <div className="row"><button className="btn ghost sm" onClick={() => set((p) => { p.issues = [...new Set([...p.issues, ...suggest])]; })}>Add {suggest.map((i) => POSTURE_ID[i].name.toLowerCase()).join(' and ')} to my posture</button></div>}
          <div className="row"><button className="btn sm" onClick={() => { set((p) => { p.checks = [...(p.checks || []).filter((c) => c.date !== today()), { date: today(), ...Object.fromEntries(Object.entries(st.r.m).map(([k, v]) => [k, v.v])) }].slice(-24); }); setSt({ phase: 'saved', img: st.img, r: st.r }); }}>Save this check</button></div>
        </>
      )}
      {st.phase === 'saved' && <p className="fine ok">Saved. Take another in 2–4 weeks to see the change.</p>}
      {hist.length > 0 && (
        <div className="card mt">
          <h3 className="ch">Your checks</h3>
          {hist.length > 1 && <LineChart unit="°" series={[{ label: 'Forward head', points: hist.map((c) => ({ x: c.date, y: c.head })) }, { label: 'Shoulders vs hips', points: hist.map((c) => ({ x: c.date, y: c.trunk })) }]} />}
          {[...hist].reverse().slice(0, 5).map((c) => <div key={c.date} className="hrow"><span>{prettyDate(c.date, { day: 'numeric', month: 'short' })}</span><span className="fine">head {c.head}° · shoulders {c.trunk}° · hips {c.sway}° · knees {c.knee}°</span></div>)}
          <p className="fine">Lower is better for forward head; closer to 0 is better for the others.</p>
        </div>
      )}
    </>
  );
}

// ── Body scan: a short turn-around video (or a front and a side photo) → body outline → girths and a body-fat estimate. ──
const SCAN_SITES = [['neck', 'Neck', 'neck'], ['shoulders', 'Shoulders', 'shoulders'], ['chest', 'Chest', 'chest'], ['waist', 'Waist', 'waist'], ['hips', 'Hips', 'hips'], ['armL', 'Left arm', 'armL'], ['armR', 'Right arm', 'armR'], ['thighL', 'Left thigh', 'thighL'], ['thighR', 'Right thigh', 'thighR']];
function ScanOverlay({ V, lv, sites, side }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current; if (!c || !V) return;
    const W = Math.min(480, V.w), s = W / V.w; c.width = W; c.height = V.h * s;
    const g = c.getContext('2d'); g.drawImage(V.cv, 0, 0, W, V.h * s);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, W, V.h * s);
    g.strokeStyle = accentHex(); g.fillStyle = '#fff'; g.lineWidth = 3; g.font = '600 12px system-ui';
    for (const [k, label] of SCAN_SITES) {
      const x = sites[k]; if (!x) continue;
      const y = side ? x.sy : x.fy, r = side ? x.sr : x.fr; if (y == null || !r) continue;
      g.beginPath(); g.moveTo(r[0] * s, y * s); g.lineTo(r[1] * s, y * s); g.stroke();
      if (!side || !k.match(/arm|thigh/)) g.fillText(label, Math.min(W - 70, r[1] * s + 6), y * s + 4);
    }
    g.setLineDash([6, 6]); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.5;
    for (const y of [lv.top, lv.bottom]) { g.beginPath(); g.moveTo(0, y * s); g.lineTo(W, y * s); g.stroke(); }
  }, [V, lv, sites, side]);
  return <canvas ref={ref} className="scanimg" aria-label={side ? 'Side view with depths marked' : 'Front view with widths marked'} />;
}

function BodyScanSheet({ data, saveBody, onClose }) {
  const { settings, body } = data;
  const height = num(settings.height), sex = settings.calc?.sex || 'm', weight = weightOn(body, today());
  const [st, setSt] = useState({ phase: 'pick' });
  const [photos, setPhotos] = useState({});
  const vidIn = useRef(null), fIn = useRef(null), sIn = useRef(null);
  const tape = Object.values(body).filter((b) => b.date >= addDays(today(), -30)).sort((a, b) => (a.date < b.date ? 1 : -1));
  const tapeOf = (k) => num(tape.find((b) => num(b[k]) != null)?.[k]);
  const go = async (fn) => {
    setSt({ phase: 'run', p: 0.05 });
    try {
      const m = await import('./formcheck/bodyscan.js');
      const r = await fn(m, (p) => setSt({ phase: 'run', p }));
      setSt(r.ok ? { phase: 'done', r } : { phase: 'bad', msg: r.msg });
    } catch (e) { setSt({ phase: 'bad', msg: /load|fetch|network/i.test(e?.message || '') ? "Couldn't load the body model. Connect to the internet once, then it works offline." : `Couldn't scan: ${e?.message}` }); }
  };
  const fromVideo = (f) => go(async (m, prog) => {
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.src = URL.createObjectURL(f);
    await new Promise((ok, bad) => { v.onloadedmetadata = ok; v.onerror = () => bad(new Error("this video can't be read here")); });
    try { return await m.scanVideo(v, { heightCm: height, sex, weightKg: weight }, prog); } finally { URL.revokeObjectURL(v.src); }
  });
  const imgOf = async (f) => { const i = new Image(); i.src = URL.createObjectURL(f); await i.decode(); return i; };
  const fromPhotos = (p) => go(async (m) => m.scanPhotos(await imgOf(p.front), await imgOf(p.side), { heightCm: height, sex, weightKg: weight }));
  const r = st.r;
  const save = () => {
    const cur = body[today()] || {};
    const sc = { at: Date.now(), bf: r.bf || null, cm: Object.fromEntries(Object.entries(r.sites).map(([k, v]) => [k, v.cm])), ratios: r.ratios };
    saveBody(today(), { ...cur, date: today(), scan: sc });
    setSt({ ...st, saved: true });
  };
  const hist = Object.values(body).filter((b) => b.scan?.bf).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!height) return <Sheet title="Body scan" onClose={onClose}><p className="fine">Add your height first (Plan › Workouts, or the calorie calculator in Daily). The scan uses it to turn pixels into centimetres.</p></Sheet>;
  return (
    <Sheet title="Body scan" onClose={onClose}>
      {(st.phase === 'pick' || st.phase === 'bad') && (
        <>
          <p className="fine">Estimates your body measurements and body fat from your outline. Everything runs on this phone; nothing is uploaded and the video isn't saved.</p>
          <ul className="fine scanhow">
            <li>Fitted clothes or shirtless, hair off your neck, in good, even light.</li>
            <li>Phone upright at waist height, about 2.5–3 m away, your whole body in frame with space above and below.</li>
            <li>Stand tall, feet hip-width, <b>arms held a little out to the sides (like an A)</b>, breathe out normally.</li>
            <li>Video: face the camera for 3 seconds, then turn slowly to your side and hold 3 seconds.</li>
          </ul>
          {st.phase === 'bad' && <p className="fine err">{st.msg}</p>}
          <div className="row"><button className="btn" onClick={() => vidIn.current?.click()}>🎥 Record or choose a video</button></div>
          <input ref={vidIn} type="file" accept="video/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) fromVideo(f); }} />
          <p className="fine">Or use two photos:</p>
          <div className="row">
            <button className="btn ghost sm" onClick={() => fIn.current?.click()}>{photos.front ? '✓ Front photo' : 'Front photo'}</button>
            <button className="btn ghost sm" onClick={() => sIn.current?.click()}>{photos.side ? '✓ Side photo' : 'Side photo'}</button>
            {photos.front && photos.side && <button className="btn sm" onClick={() => fromPhotos(photos)}>Scan</button>}
          </div>
          <input ref={fIn} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setPhotos((p) => ({ ...p, front: f })); }} />
          <input ref={sIn} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setPhotos((p) => ({ ...p, side: f })); }} />
        </>
      )}
      {st.phase === 'run' && <div className="fcbusy" role="status"><span>Scanning… the first time this downloads the body model (about 30 MB), then it works offline.</span><div className="bprog big"><i style={{ width: Math.round(st.p * 100) + '%' }} /></div></div>}
      {st.phase === 'done' && r && (
        <div className="scanres">
          {r.warnings.map((w) => <p key={w} className="fine warnt">⚠ {w}</p>)}
          {r.bf ? (
            <div className="scanbf">
              <div><b>{r.bf.est}%</b><span>estimated body fat</span><small className="fine">likely {r.bf.lo}–{r.bf.hi}%</small></div>
              {r.leanKg && <div><b>{r.leanKg} kg</b><span>lean mass</span><small className="fine">{r.fatKg} kg fat at {weight} kg</small></div>}
            </div>
          ) : <p className="fine warnt">Couldn't measure the waist and neck clearly enough for a body-fat estimate.</p>}
          {r.bf && <p className="fine">US Navy formula {r.bf.navy ?? '–'}% · RFM {r.bf.rfm ?? '–'}%. Photo estimates are usually within 3–5% of a DEXA scan, and better at showing change than the exact number. Scan at the same time of day, in the same clothes.</p>}
          <div className="scanimgs"><ScanOverlay V={r.F} lv={r.levels.f} sites={r.sites} /><ScanOverlay V={r.S} lv={r.levels.s} sites={r.sites} side /></div>
          <table className="scantab">
            <thead><tr><th>Site</th><th>Estimate</th><th>Your tape</th></tr></thead>
            <tbody>{SCAN_SITES.map(([k, label, tk]) => r.sites[k] ? <tr key={k}><td>{label}</td><td><b>{r.sites[k].cm} cm</b></td><td>{tapeOf(tk) ? `${tapeOf(tk)} cm (${r1(r.sites[k].cm - tapeOf(tk)) > 0 ? '+' : ''}${r1(r.sites[k].cm - tapeOf(tk))})` : '–'}</td></tr> : null)}</tbody>
          </table>
          <h4 className="swh">Shape and balance</h4>
          <div className="pmetrics">
            {r.ratios.vtaper != null && <div className={'pm ' + (r.ratios.vtaper >= 1.5 ? 'l0' : r.ratios.vtaper >= 1.35 ? 'l1' : 'l2')}><span>Shoulders : waist<small className="fine">V-taper, aim 1.5+</small></span><b>{r.ratios.vtaper}</b></div>}
            {r.ratios.waistHeight != null && <div className={'pm ' + (r.ratios.waistHeight < 0.5 ? 'l0' : r.ratios.waistHeight < 0.55 ? 'l1' : 'l2')}><span>Waist : height<small className="fine">health marker, under 0.5</small></span><b>{r.ratios.waistHeight}</b></div>}
            {r.ratios.chestWaist != null && <div className="pm"><span>Chest : waist<small className="fine">higher = more upper body</small></span><b>{r.ratios.chestWaist}</b></div>}
            {r.ratios.arms != null && <div className={'pm ' + (Math.abs(r.ratios.arms) < 4 ? 'l0' : 'l1')}><span>Arms left vs right<small className="fine">{Math.abs(r.ratios.arms) < 4 ? 'balanced' : r.ratios.arms > 0 ? 'left bigger' : 'right bigger'}</small></span><b>{r.ratios.arms > 0 ? '+' : ''}{r.ratios.arms}%</b></div>}
            {r.ratios.thighs != null && <div className={'pm ' + (Math.abs(r.ratios.thighs) < 4 ? 'l0' : 'l1')}><span>Thighs left vs right<small className="fine">{Math.abs(r.ratios.thighs) < 4 ? 'balanced' : r.ratios.thighs > 0 ? 'left bigger' : 'right bigger'}</small></span><b>{r.ratios.thighs > 0 ? '+' : ''}{r.ratios.thighs}%</b></div>}
          </div>
          <p className="fine">These show how your size is spread (upper vs lower body, left vs right), not muscle mass itself: a phone can't tell muscle from fat under the skin. Arm and thigh girths are rough, since they come from one view. Your tape measurements stay the more accurate numbers.</p>
          <div className="row">{st.saved ? <span className="fine ok">Saved to today in Body.</span> : <button className="btn sm" onClick={save}>Save this scan</button>}<button className="btn ghost sm" onClick={() => setSt({ phase: 'pick' })}>Scan again</button></div>
        </div>
      )}
      {hist.length > 1 && (
        <div className="card mt">
          <h3 className="ch">Your scans</h3>
          <LineChart unit="%" series={[{ label: 'Body fat estimate', points: hist.map((b) => ({ x: b.date, y: b.scan.bf.est })) }]} />
          {hist.some((b) => b.scan.ratios?.vtaper) && <LineChart unit="" series={[{ label: 'Shoulders : waist', points: hist.filter((b) => b.scan.ratios?.vtaper).map((b) => ({ x: b.date, y: b.scan.ratios.vtaper })) }]} />}
        </div>
      )}
    </Sheet>
  );
}

function PostureCard({ data, onOpen }) {
  const P = data.settings.posture || {};
  const issues = P.issues || [];
  const last = (P.checks || []).slice(-1)[0];
  return (
    <div className="card postcard">
      <div className="row between"><h3 className="ch">Posture</h3><button className="btn ghost sm" onClick={onOpen}>{issues.length ? 'Open' : 'Start'}</button></div>
      {issues.length ? <p className="fine">Working on {issues.map((i) => POSTURE_ID[i]?.name.toLowerCase()).join(', ')} · daily routine about {flowMins(flowSteps(postureRows(issues)))} min{last ? ` · last photo check ${prettyDate(last.date, { day: 'numeric', month: 'short' })}` : ''}</p>
        : <p className="fine">Anterior pelvic tilt, forward head, rounded shoulders and more: quick self-tests, a side-photo check and a daily corrective routine with 3D demos.</p>}
    </div>
  );
}

function Body({ data, saveBody, deleteBody, setAsk, showToast, savePhoto, deletePhoto, setSettings, device, updateSession }) {
  const { body, settings } = data;
  const [date, setDate] = useState(today());
  const [post, setPost] = useState(false);
  const [scan, setScan] = useState(false);
  const [pflow, setPflow] = useState(null);
  const cur = body[date] || {};
  const [f, setF] = useState({});
  useEffect(() => {
    const c = body[date] || {};
    setF({ weight: c.weight ?? '', waist: c.waist ?? '', neck: c.neck ?? '', chest: c.chest ?? '', armL: c.armL ?? '', armR: c.armR ?? '', shoulders: c.shoulders ?? '' });
  }, [date, body[date]?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const entries = Object.values(body).sort((a, b) => (a.date < b.date ? -1 : 1));
  const tr = weightTrend(body);
  const wts = tr?.wts || [];
  const nowAvg = tr?.now, prevAvg = tr?.prev;
  const lastOf = (k) => [...entries].reverse().find((e) => num(e[k]) != null);
  const firstOf = (k) => entries.find((e) => num(e[k]) != null);
  const lastWaist = lastOf('waist'), lastShoulder = lastOf('shoulders'), lastNeck = lastOf('neck');
  const waists = entries.filter((e) => num(e.waist) != null);
  const navyOf = (w, n) => { const h = num(settings.height); if (!w || !n || !h || w <= n || settings.calc?.sex === 'f') return null; return 495 / (1.0324 - 0.19077 * Math.log10(w - n) + 0.15456 * Math.log10(h)) - 450; };
  const navy = navyOf(num(lastWaist?.waist), num(lastNeck?.neck));
  // V-taper over time: each day you measured your waist, paired with your latest shoulder, neck and weight entries up to then.
  const vt = (() => {
    const upTo = (k, d) => { let v = null; for (const e of entries) { if (e.date > d) break; if (num(e[k]) != null) v = num(e[k]); } return v; };
    return entries.filter((e) => num(e.waist) != null).map((e) => {
      const sh = upTo('shoulders', e.date), nk = upTo('neck', e.date), kg = upTo('weight', e.date);
      const bf = navyOf(num(e.waist), nk);
      return { date: e.date, ratio: sh ? sh / num(e.waist) : null, sh, waist: num(e.waist), bf, lean: bf != null && kg ? kg * (1 - bf / 100) : null, fat: bf != null && kg ? kg * bf / 100 : null };
    });
  })();
  const vtR = vt.filter((x) => x.ratio != null), vtB = vt.filter((x) => x.bf != null);
  const d0 = (arr, k) => (arr.length > 1 ? arr[arr.length - 1][k] - arr[0][k] : null);
  const sign = (v, dp = 1) => (v == null ? '' : Math.abs(v) < (dp === 2 ? 0.005 : 0.05) ? '±0' : `${v > 0 ? '+' : ''}${dp === 2 ? v.toFixed(2) : r1(v)}`);
  const rate = tr?.rate;
  const pct = rate != null && nowAvg ? (rate / nowAvg) * 100 : null;
  const eta = rate != null && rate < -0.05 && nowAvg > settings.targetWeight ? addDays(tr.last, Math.round(((nowAvg - settings.targetWeight) / -rate) * 7)) : null;
  const goalBar = (label, start, now, goal, unit) => {
    if (start == null || now == null) return null;
    const total = start - goal; const done = start - now;
    const p = total > 0 ? Math.max(0, Math.min(100, (done / total) * 100)) : 100;
    return (
      <div className="meter" key={label}>
        <div className="mrow"><span>{label}</span><b>{r1(now)} {unit} → {goal} {unit}</b></div>
        <div className="mbar"><i style={{ width: p + '%' }} /></div>
        <div className="fine">{r1(Math.max(0, now - goal))} {unit} to go · started at {r1(start)}</div>
      </div>
    );
  };
  const armL = lastOf('armL'), armR = lastOf('armR'), armR0 = firstOf('armR'), armL0 = firstOf('armL');
  const FIELDS = [['weight', 'Weight', 'kg'], ['waist', 'Waist at navel', 'cm'], ['neck', 'Neck', 'cm'], ['shoulders', 'Shoulders', 'cm'], ['chest', 'Chest, relaxed', 'cm'], ['armL', 'Left arm, flexed', 'cm'], ['armR', 'Right arm, flexed', 'cm']];
  return (
    <div className="page">
      <h1 className="ttl">{tx('Body')}</h1>
      {!inClaude() && (
        <div className="card postcard">
          <div className="row between"><h3 className="ch">Body scan</h3><button className="btn ghost sm" onClick={() => setScan(true)}>Scan</button></div>
          <p className="fine">{(() => { const last = Object.values(body).filter((b) => b.scan?.bf).sort((a, b) => (a.date < b.date ? 1 : -1))[0]; return last ? `Last scan ${prettyDate(last.date, { day: 'numeric', month: 'short' })}: about ${last.scan.bf.est}% body fat${last.scan.ratios?.vtaper ? `, shoulders : waist ${last.scan.ratios.vtaper}` : ''}.` : 'A short video turning from front to side estimates your body fat, girths, V-taper and left–right balance.'; })()}</p>
        </div>
      )}
      {scan && <BodyScanSheet data={data} saveBody={saveBody} onClose={() => setScan(false)} />}
      <PostureCard data={data} onOpen={() => setPost(true)} />
      {post && <PostureSheet data={data} setSettings={setSettings} onClose={() => setPost(false)} onStart={(rows) => { setPost(false); setPflow(rows); }} />}
      {pflow && <FlowPlayer title="Posture routine" rows={pflow} device={device} onClose={() => setPflow(null)} onDone={(mins) => { updateSession(today(), (x) => { x.mob = [...(x.mob || []).filter((m) => m.id !== 'posture'), { id: 'posture', name: 'Posture routine', mins, at: Date.now() }]; return x; }); setPflow(null); showToast({ msg: `Posture routine saved · ${mins} min` }); }} />}
      <div className="tiles">
        <div className="tile"><b>{nowAvg ? r1(nowAvg) : <i className="na">Not yet</i>}</b><span>7-day avg, kg</span></div>
        <div className="tile"><b className={rate != null ? (rate <= 0 ? 'pos' : 'neg') : ''}>{rate != null ? `${rate > 0 ? '+' : ''}${r1(rate)}` : <i className="na">Not yet</i>}</b><span>kg per week{pct != null ? ` · ${r1(pct)}%` : ''} · aim −0.5 to −1%</span></div>
        <div className="tile"><b>{eta ? prettyDate(eta, { day: 'numeric', month: 'short' }) : <i className="na">Not yet</i>}</b><span>goal weight at this pace</span></div>
        <div className="tile"><b>{navy ? `${r1(navy)}%` : <i className="na">Not yet</i>}</b><span>Navy body-fat estimate</span></div>
        <div className="tile"><b>{lastShoulder && lastWaist ? (lastShoulder.shoulders / lastWaist.waist).toFixed(2) : <i className="na">Not yet</i>}</b><span>shoulder : waist · aim 1.5+</span></div>
        <div className="tile"><b>{lastWaist ? (lastWaist.waist / settings.height).toFixed(2) : <i className="na">Not yet</i>}</b><span>waist : height · aim ~0.47</span></div>
      </div>

      <div className="card">
        <h3 className="ch">Goals</h3>
        <div className="meters">
          {goalBar('Weight (7-day avg)', wts.length ? tr.avg7(wts[0].date) : null, nowAvg, settings.targetWeight, 'kg')}
          {goalBar('Waist', num(firstOf('waist')?.waist), num(lastWaist?.waist), settings.targetWaist, 'cm')}
          {armL && armR && (
            <div className="meter">
              <div className="mrow"><span>Right arm catching up</span><b>R {armR.armR} / L {armL.armL} cm</b></div>
              <div className="mbar"><i style={{ width: (() => { const g0 = (armL0?.armL ?? armL.armL) - (armR0?.armR ?? armR.armR); const g = armL.armL - armR.armR; return g <= 0 ? 100 : g0 > 0 ? Math.max(0, Math.min(100, (1 - g / g0) * 100)) : 0; })() + '%' }} /></div>
              <div className="fine">{armL.armL - armR.armR > 0 ? `Gap ${r1(armL.armL - armR.armR)} cm` : 'Arms are even'}</div>
            </div>
          )}
          {lastShoulder && lastWaist && (
            <div className="meter">
              <div className="mrow"><span>Shoulder : waist</span><b>{(lastShoulder.shoulders / lastWaist.waist).toFixed(2)} → 1.50</b></div>
              <div className="mbar"><i style={{ width: Math.min(100, ((lastShoulder.shoulders / lastWaist.waist) / 1.5) * 100) + '%' }} /></div>
            </div>
          )}
        </div>
        {!entries.length && <p className="fine">Log measurements below to see progress toward your goals.</p>}
      </div>

      <div className="card vtaper">
        <h3 className="ch">V-taper</h3>
        {vtR.length || vtB.length ? (
          <>
            <div className="tiles">
              <div className="tile"><b>{vtR.length ? vtR[vtR.length - 1].ratio.toFixed(2) : '–'}</b><span>shoulder : waist{vtR.length > 1 ? ` · ${sign(d0(vtR, 'ratio'), 2)} since ${prettyDate(vtR[0].date, { day: 'numeric', month: 'short' })}` : ''}</span></div>
              <div className="tile"><b>{vtB.length ? `${r1(vtB[vtB.length - 1].bf)}%` : '–'}</b><span>body fat{vtB.length > 1 ? ` · ${sign(d0(vtB, 'bf'))}%` : ''}</span></div>
              <div className="tile"><b>{vtB.length && vtB[vtB.length - 1].lean ? r1(vtB[vtB.length - 1].lean) : '–'}</b><span>lean mass kg{vtB.length > 1 && vtB[0].lean ? ` · ${sign(d0(vtB, 'lean'))}` : ''}</span></div>
              <div className="tile"><b>{vtB.length && vtB[vtB.length - 1].fat ? r1(vtB[vtB.length - 1].fat) : '–'}</b><span>fat mass kg{vtB.length > 1 && vtB[0].fat ? ` · ${sign(d0(vtB, 'fat'))}` : ''}</span></div>
            </div>
            {vtR.length > 0 && <LineChart height={160} series={[{ label: 'Shoulder : waist', points: vtR.map((x) => ({ x: x.date, y: Math.round(x.ratio * 100) / 100 })) }]} targets={[{ y: 1.5, label: '1.50 goal' }]} />}
            {vtB.length > 0 && <LineChart height={160} unit="%" series={[{ label: 'Body fat', points: vtB.map((x) => ({ x: x.date, y: r1(x.bf) })) }]} targets={[{ y: 12, label: '12% lean' }]} />}
            <p className="fine">{(() => {
              if (vtR.length < 2) return 'Measure shoulders and waist every 1–2 weeks, same time of day, to see the trend.';
              const dw = d0(vtR, 'waist'), ds = vtR[vtR.length - 1].sh - vtR[0].sh;
              return `Since ${prettyDate(vtR[0].date, { day: 'numeric', month: 'short' })}: waist ${sign(dw)} cm, shoulders ${sign(ds)} cm. ${dw < 0 && ds >= 0 ? 'Both moving the right way.' : dw < 0 ? 'Most of the gain is from the waist coming down, which is normal on a cut.' : ds > 0 ? 'Shoulders growing; bringing the waist down will widen the gap faster.' : 'Keep the cut and the side-delt and lat work going.'}`;
            })()}</p>
          </>
        ) : <p className="fine">Log your waist, shoulders and neck below. You'll get your shoulder-to-waist ratio, body fat, and lean and fat mass charted over time.</p>}
        <details className="adv"><summary>How to measure</summary>
          <p className="fine"><b>Shoulders:</b> tape around the widest point of both shoulders, arms relaxed at your sides, standing tall. <b>Waist:</b> at the navel, relaxed, after breathing out. <b>Neck:</b> just below the Adam's apple. Measure in the morning before eating, same way every time. Body fat uses the US Navy tape method, accurate to about ±3%, so watch the trend, not the exact number.{settings.calc?.sex === 'f' ? ' The Navy method for women also needs a hip measurement, so body fat isn’t shown.' : ''}</p>
        </details>
      </div>

      <form className="card bodyf" onSubmit={(e) => {
        e.preventDefault();
        const rec = { date };
        for (const [k] of FIELDS) { const v = num(f[k]); if (v != null) rec[k] = v; }
        if (Object.keys(rec).length === 1) return;
        saveBody(date, rec);
        showToast({ msg: 'Measurements saved' });
      }}>
        <div className="row between">
          <strong>Log measurements</strong>
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Measurement date" />
        </div>
        <div className="bgrid">
          {FIELDS.map(([k, l, u]) => (
            <label key={k} className="fld2">
              <span>{l}</span>
              <div><input inputMode="decimal" type="text" value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value.replace(',', '.') })} /><em>{u}</em></div>
            </label>
          ))}
        </div>
        <div className="row between">
          <span className="fine">Weigh daily after waking. Measure your waist relaxed, after a normal breath out.</span>
          <button className="btn" type="submit">{cur.updatedAt ? 'Update' : 'Save'}</button>
        </div>
      </form>

      <div className="card">
        <h3 className="ch">Weight</h3>
        <LineChart unit="kg" targets={[{ y: settings.targetWeight, label: `Goal ${settings.targetWeight} kg` }]} series={[
          { label: 'Daily', points: wts.map((e) => ({ x: e.date, y: +e.weight })) },
          { label: '7-day avg', dots: false, points: wts.map((e) => ({ x: e.date, y: r1(tr.avg7(e.date)) })) },
        ]} />
      </div>
      {waists.length > 0 && (
        <div className="card">
          <h3 className="ch">Waist</h3>
          <LineChart unit="cm" targets={[{ y: settings.targetWaist, label: `Goal ${settings.targetWaist} cm` }]} series={[{ label: 'Waist', points: waists.map((e) => ({ x: e.date, y: +e.waist })) }]} />
        </div>
      )}

      <Photos photos={data.photos} savePhoto={savePhoto} deletePhoto={deletePhoto} showToast={showToast} setAsk={setAsk} />

      {entries.length > 0 && (
        <div className="card">
          <table className="stack">
            <thead><tr><th>Date</th><th>Weight</th><th>Waist</th><th>Arms L/R</th><th></th></tr></thead>
            <tbody>
              {[...entries].reverse().slice(0, 60).map((e) => (
                <tr key={e.date}>
                  <td>{prettyDate(e.date, { day: 'numeric', month: 'short' })}</td>
                  <td>{e.weight ?? ''}</td>
                  <td>{e.waist ?? ''}</td>
                  <td>{e.armL || e.armR ? `${e.armL ?? '–'} / ${e.armR ?? '–'}` : ''}</td>
                  <td><button className="icon sm" aria-label={`Delete ${e.date}`} onClick={() => { const { updatedAt, ...rec } = e; deleteBody(e.date); showToast({ msg: `Deleted ${prettyDate(e.date)}`, undo: () => saveBody(e.date, rec) }); }}>×</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── Account (own server) ───────────────────────── */

// Password box with an eye button that shows what you typed while you check it.
function PasswordInput({ value, onChange, label, ...rest }) {
  const [show, setShow] = useState(false);
  return (
    <div className="pwbox">
      <input {...rest} type={show ? 'text' : 'password'} value={value} onChange={onChange} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label={label} />
      <button type="button" className="pweye" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
          {show && <path d="M3 3l18 18" />}
        </svg>
      </button>
    </div>
  );
}

// After the owner resets your password: pick your own before using the app.
function NewPasswordSheet({ username, changePassword, signOut }) {
  const [f, setF] = useState({ temp: '', next: '', again: '' });
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (f.next.length < 8) { setMsg('New password must be at least 8 characters'); return; }
    if (f.next !== f.again) { setMsg("The new passwords don't match"); return; }
    setBusy(true); setMsg('');
    try { await changePassword(f.temp, f.next); } catch (er) { setMsg(er.message); setBusy(false); }
  };
  return (
    <div className="modal">
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Choose a new password">
        <h2 className="sh">Choose a new password</h2>
        <p className="fine">Your password for <b>{username}</b> was reset. Enter the temporary password you were given, then pick your own. Your workouts and data are all still here.</p>
        <form className="bgrid" onSubmit={submit}>
          <label className="fld2 wide"><span>Temporary password</span><PasswordInput label="Temporary password" autoComplete="current-password" value={f.temp} onChange={(e) => setF({ ...f, temp: e.target.value })} /></label>
          <label className="fld2 wide"><span>New password</span><PasswordInput label="New password" autoComplete="new-password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} placeholder="At least 8 characters" /><PwHint pw={f.next} user={username} /></label>
          <label className="fld2 wide"><span>New password again</span><PasswordInput label="New password again" autoComplete="new-password" value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} /></label>
          <button className="btn" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
        </form>
        {msg && <p className="fine err">{msg}</p>}
        <button className="btn ghost sm mt" onClick={signOut}>Sign out</button>
      </div>
    </div>
  );
}

// Owner only: everyone with an account on this server.
// Backups leave the server only encrypted: the browser locks the file with a passphrase (PBKDF2 + AES-256-GCM)
// before it is saved, so a copy in Drive or on a laptop is useless without it.
const RLBK_MAGIC = 'RLBK1\n';
async function bkKey(pass, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function encryptBackup(blob, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await bkKey(pass, salt), await blob.arrayBuffer());
  return new Blob([new TextEncoder().encode(RLBK_MAGIC), salt, iv, ct], { type: 'application/octet-stream' });
}
const isLocked = (bytes) => new TextDecoder().decode(bytes.slice(0, 6)) === RLBK_MAGIC;
async function decryptBackup(file, pass) {
  const b = new Uint8Array(await file.arrayBuffer());
  if (!isLocked(b)) return file;
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(22, 34) }, await bkKey(pass, b.slice(6, 22)), b.slice(34));
    return new Blob([pt], { type: 'application/gzip' });
  } catch { throw new Error('Wrong passphrase, or the file is damaged'); }
}

// Owner only: the server's daily database backups. Download an encrypted copy to keep somewhere safe, or roll the server back.
function BackupsCard({ api }) {
  const apiRef = useRef(api); apiRef.current = api;
  const [st, setSt] = useState({ list: null, err: '', msg: '' });
  const [busy, setBusy] = useState('');
  const [rs, setRs] = useState(null); // restore: { name | file, locked, pass, typed }
  const [dl, setDl] = useState(null); // download: { b, p1, p2 }
  const fileIn = useRef(null);
  const apply = (r, msg = '') => setSt({ list: r.backups, keep: r.keep, db: r.db_kb, err: '', msg });
  const fail = (e) => setSt((x) => ({ ...x, err: e.message, need2fa: !!e.need2fa }));
  const load = () => apiRef.current('/api/admin/backups').then((r) => apply(r)).catch(fail);
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const kb = (k) => (k >= 1024 ? `${(k / 1024).toFixed(1)} MB` : `${k} KB`);
  const when = (t) => new Date(t).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const now = async () => { setBusy('now'); try { apply(await apiRef.current('/api/admin/backups/now', { method: 'POST' }), 'Backed up just now.'); } catch (e) { fail(e); } setBusy(''); };
  const passOk = dl && dl.p1.length >= 10 && dl.p1 === dl.p2;
  const download = async () => {
    const b = dl.b;
    setBusy(b.name);
    try {
      const blob = await apiRef.current(`/api/admin/backups/file/${encodeURIComponent(b.name)}`, { blob: true });
      const locked = await encryptBackup(blob, dl.p1);
      const a = document.createElement('a'); a.href = URL.createObjectURL(locked); a.download = b.name.replace(/\.sqlite3$/, '') + '.rlbk'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      setDl(null);
      setSt((x) => ({ ...x, msg: `Saved ${a.download}, locked with your passphrase. Keep it in Drive or on your laptop, and keep the passphrase somewhere else: without it the file can't be opened.`, err: '' }));
    } catch (e) { setDl((x) => (x ? { ...x, err: e.message } : x)); }
    setBusy('');
  };
  const restore = async () => {
    setBusy('restore');
    try {
      let r;
      if (rs.file) {
        const plain = await decryptBackup(rs.file, rs.pass || '');
        const fd = new FormData(); fd.append('file', plain, 'backup.sqlite3.gz'); fd.append('confirm', rs.typed);
        r = await apiRef.current('/api/admin/backups/restore', { method: 'POST', body: fd });
      } else r = await apiRef.current('/api/admin/backups/restore', { method: 'POST', body: JSON.stringify({ name: rs.name, confirm: rs.typed }) });
      setRs(null);
      apply(r, `Restored. The server now has ${r.users} account${r.users === 1 ? '' : 's'} as they were in that backup. The database from just before is saved as a "before restore" copy.`);
    } catch (e) { setRs((x) => (x ? { ...x, err: e.message } : x)); }
    setBusy('');
  };
  const pickFile = async (f) => {
    const head = new Uint8Array(await f.slice(0, 6).arrayBuffer());
    setRs({ file: f, locked: isLocked(head), label: f.name, typed: '', pass: '' });
  };
  if (st.need2fa) {
    return (
      <div className="card admin locked">
        <h3 className="ch">Owner tools locked</h3>
        <p className="fine">Your account can reset passwords, delete accounts and roll back the whole server, so these tools only work once two-step sign-in is on. Turn it on in the Security card above, then come back.</p>
        <button className="btn sm" onClick={() => document.querySelector('.seccard')?.scrollIntoView({ behavior: 'smooth' })}>Go to Security</button>
      </div>
    );
  }
  const daily = (st.list || []).filter((b) => b.kind === 'daily');
  const pre = (st.list || []).filter((b) => b.kind !== 'daily');
  const latest = daily[0];
  const stale = !latest || Date.now() - latest.at > 2 * 864e5;
  const Row = ({ b }) => (
    <div className="bkrow">
      <div><span>{b.kind === 'daily' ? when(b.at) : `Before restore · ${when(b.at)}`}</span><small className="fine">{kb(b.kb)}</small></div>
      <button className="btn ghost sm" disabled={!!busy} onClick={() => setDl({ b, p1: '', p2: '' })}>Download</button>
      <button className="btn ghost sm" disabled={!!busy} onClick={() => setRs({ name: b.name, label: b.kind === 'daily' ? when(b.at) : `before-restore copy from ${when(b.at)}`, typed: '' })}>Restore</button>
    </div>
  );
  return (
    <div className="card admin">
      <div className="row between"><h3 className="ch">Server backups</h3><span className="fine">Only you see this</span></div>
      <p className="fine">The server saves a copy of its database once a day, the first time anyone syncs, and keeps the last {st.keep || 14}. Progress photos are left out to save space; they stay on each phone.</p>
      {st.err && <p className="fine err">{st.err}</p>}
      {!st.list && !st.err && <p className="fine">Loading…</p>}
      {st.list && (
        <>
          <p className={'bkstat' + (stale ? ' warn' : '')}>{latest ? <>Last backup <b>{when(latest.at)}</b> · {daily.length} kept · database {kb(st.db)}</> : 'No backups yet.'}</p>
          {st.msg && <p className="fine ok" role="status">{st.msg}</p>}
          <div className="row"><button className="btn sm" disabled={!!busy} onClick={now}>{busy === 'now' ? 'Backing up…' : 'Back up now'}</button>{latest && <button className="btn ghost sm" disabled={!!busy} onClick={() => setDl({ b: latest, p1: '', p2: '' })}>Download latest</button>}</div>
          <p className="fine">These copies sit on the same PythonAnywhere account as the live data. Download one every week or two and keep it somewhere else, in case the account is ever lost. Downloads are locked with a passphrase you choose.</p>
          <details className="bkall"><summary>All backups ({st.list.length})</summary>{daily.map((b) => <Row key={b.name} b={b} />)}{pre.map((b) => <Row key={b.name} b={b} />)}</details>
          <button className="linkbtn" disabled={!!busy} onClick={() => fileIn.current?.click()}>Restore from a downloaded file…</button>
          <input ref={fileIn} type="file" accept=".rlbk,.gz,.sqlite3,application/gzip,application/octet-stream" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) pickFile(f); }} />
        </>
      )}
      {dl && (
        <div className="tempbox" role="dialog" aria-label="Lock the backup file">
          <p><b>Lock this backup with a passphrase</b></p>
          <p className="fine">The file holds every account's workouts, so it's encrypted on this phone before it's saved. You'll need the passphrase to restore it, and it can't be recovered if you forget it: keep it in a password manager.</p>
          <label className="fld2"><span>Passphrase (10+ characters)</span><div><input type="password" autoComplete="new-password" value={dl.p1} onChange={(e) => setDl({ ...dl, p1: e.target.value, err: '' })} /></div></label>
          <label className="fld2"><span>Type it again</span><div><input type="password" autoComplete="new-password" value={dl.p2} onChange={(e) => setDl({ ...dl, p2: e.target.value, err: '' })} /></div></label>
          {dl.p2 && dl.p1 !== dl.p2 && <p className="fine err">The two don't match.</p>}
          {dl.err && <p className="fine err">{dl.err}</p>}
          <div className="row"><button className="btn sm" disabled={!passOk || !!busy} onClick={download}>{busy ? 'Locking…' : 'Download locked file'}</button><button className="btn ghost sm" disabled={!!busy} onClick={() => setDl(null)}>Cancel</button></div>
        </div>
      )}
      {rs && (
        <div className="tempbox danger" role="alertdialog" aria-label="Restore server backup">
          <p><b>Roll the whole server back to {rs.label}?</b></p>
          <p className="fine">Every account goes back to how it was then: workouts, plans and settings changed since are lost on the server. Phones that still have newer data keep it on the phone. The current database is saved first as a "before restore" copy, so you can undo this.</p>
          {rs.locked && <label className="fld2"><span>Passphrase for this file</span><div><input type="password" autoComplete="off" value={rs.pass} onChange={(e) => setRs({ ...rs, pass: e.target.value, err: '' })} /></div></label>}
          <label className="fld2"><span>Type RESTORE to confirm</span><div><input value={rs.typed} onChange={(e) => setRs({ ...rs, typed: e.target.value, err: '' })} autoCapitalize="characters" /></div></label>
          {rs.err && <p className="fine err">{rs.err}</p>}
          <div className="row"><button className="btn sm danger" disabled={rs.typed.trim().toUpperCase() !== 'RESTORE' || (rs.locked && !rs.pass) || !!busy} onClick={restore}>{busy === 'restore' ? 'Restoring…' : 'Restore'}</button><button className="btn ghost sm" disabled={busy === 'restore'} onClick={() => setRs(null)}>Cancel</button></div>
        </div>
      )}
    </div>
  );
}

function AdminCard({ api, me }) {
  const [st, setSt] = useState({ users: null, err: '' });
  const [temp, setTemp] = useState(null); // { username, pw }
  const [del, setDel] = useState(null); // { id, username, typed }
  const [busy, setBusy] = useState(false);
  const apiRef = useRef(api); apiRef.current = api;
  const load = () => apiRef.current('/api/admin/users').then((r) => setSt({ users: r.users, max: r.max_users, err: '' })).catch((e) => setSt({ users: null, err: e.message, need2fa: !!e.need2fa }));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const ago = (t) => { if (!t) return 'never'; const d = Math.floor((Date.now() - t) / 864e5); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };
  const reset = async (u) => {
    if (!window.confirm(`Reset the password for ${u.username}? They'll be signed out everywhere and will need the temporary password you give them.`)) return;
    setBusy(true);
    try { const r = await apiRef.current('/api/admin/reset-password', { method: 'POST', body: JSON.stringify({ user_id: u.id }) }); setTemp({ username: r.username, pw: r.temp_password }); load(); }
    catch (e) { setSt((x) => ({ ...x, err: e.message })); }
    setBusy(false);
  };
  const remove = async () => {
    setBusy(true);
    try { await apiRef.current('/api/admin/delete-user', { method: 'POST', body: JSON.stringify({ user_id: del.id, confirm: del.typed }) }); setDel(null); load(); }
    catch (e) { setDel((x) => ({ ...x, err: e.message })); }
    setBusy(false);
  };
  const copy = async () => { try { await navigator.clipboard.writeText(temp.pw); setTemp({ ...temp, copied: true }); } catch { /* user can select it */ } };
  const [signup, setSignup] = useState(null);
  useEffect(() => { apiRef.current('/api/admin/signup').then((r) => setSignup(r.mode)).catch(() => {}); }, []);
  const setMode = async (mode) => { try { const r = await apiRef.current('/api/admin/signup', { method: 'POST', body: JSON.stringify({ mode }) }); setSignup(r.mode); } catch (e) { setSt((x) => ({ ...x, err: e.message })); } };
  if (st.need2fa) return null; // the Server backups card explains the lock
  return (
    <div className="card admin">
      <div className="row between"><h3 className="ch">Accounts</h3><span className="fine">Only you see this</span></div>
      {signup && (
        <div className="signupmode">
          <span className="fine">New sign-ups</span>
          <div className="thseg two" role="radiogroup" aria-label="New sign-ups">
            <button role="radio" aria-checked={signup === 'invite'} className={signup === 'invite' ? 'on' : ''} onClick={() => setMode('invite')}>Invite only</button>
            <button role="radio" aria-checked={signup === 'open'} className={signup === 'open' ? 'on' : ''} onClick={() => setMode('open')}>Anyone</button>
          </div>
          <p className="fine">{signup === 'open' ? "Anyone who finds the site can make an account (up to the limit) and see the buddy board. Invite only is safer." : 'Only people with an invite code you made can join.'}</p>
        </div>
      )}
      {st.err && <p className="fine err">{st.err}</p>}
      {!st.users && !st.err && <p className="fine">Loading…</p>}
      {temp && (
        <div className="tempbox" role="status">
          <p className="fine">Temporary password for <b>{temp.username}</b>. Send it to them privately; it's only shown now.</p>
          <div className="row"><code className="tpw">{temp.pw}</code><button className="btn sm" onClick={copy}>{temp.copied ? 'Copied' : 'Copy'}</button></div>
          <p className="fine">They sign in with it, then the app asks them to choose a new password. Their workouts and data aren't touched.</p>
          <button className="btn ghost sm" onClick={() => setTemp(null)}>Done</button>
        </div>
      )}
      {st.users && (
        <div className="ulist">
          {st.users.map((u) => (
            <div key={u.id} className="urow">
              <div className="uinfo">
                <b>{u.username}{u.owner ? ' · you' : ''}</b>
                <small>Active {ago(u.last_active)} · {u.workouts} workout{u.workouts === 1 ? '' : 's'} · {u.kb} KB{u.must_change ? ' · waiting for new password' : ''}</small>
              </div>
              {!u.owner && u.username.toLowerCase() !== String(me).toLowerCase() && (
                <div className="row">
                  <button className="btn ghost sm" disabled={busy} onClick={() => reset(u)}>Reset password</button>
                  <button className="btn ghost sm danger-t" disabled={busy} onClick={() => setDel({ id: u.id, username: u.username, typed: '' })}>Remove</button>
                </div>
              )}
              {del?.id === u.id && (
                <div className="delbox">
                  <p className="fine">This deletes <b>{u.username}</b> and all their data on the server for good. Type their username to confirm.</p>
                  <div className="row">
                    <input value={del.typed} onChange={(e) => setDel({ ...del, typed: e.target.value, err: '' })} placeholder={u.username} aria-label={`Type ${u.username} to confirm`} autoCapitalize="none" />
                    <button className="btn sm danger" disabled={busy || del.typed.trim().toLowerCase() !== u.username.toLowerCase()} onClick={remove}>Remove</button>
                    <button className="btn ghost sm" onClick={() => setDel(null)}>Cancel</button>
                  </div>
                  {del.err && <p className="fine err">{del.err}</p>}
                </div>
              )}
            </div>
          ))}
          <p className="fine">{st.users.length} of {st.max} accounts used.</p>
        </div>
      )}
    </div>
  );
}

// QR code drawn as SVG rectangles (no HTML injection, works under the strict content policy).
function QR({ text, size = 200 }) {
  const m = useMemo(() => { const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); const cells = []; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) cells.push([c, r]); return { n, cells }; }, [text]);
  const pad = 4, N = m.n + pad * 2;
  return (
    <svg className="qr" viewBox={`0 0 ${N} ${N}`} width={size} height={size} role="img" aria-label="QR code for your authenticator app" shapeRendering="crispEdges">
      <rect width={N} height={N} fill="#fff" />
      <path d={m.cells.map(([x, y]) => `M${x + pad},${y + pad}h1v1h-1z`).join('')} fill="#000" />
    </svg>
  );
}

const fmtWhen = (t) => { const d = new Date(t); const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 60 * 24 ? `${Math.round(m / 60)} h ago` : d.toLocaleDateString([], { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };
const EVENT_ICON = { signin: '✓', signin_fail: '!', otp_fail: '!', password: '🔑', '2fa_on': '🛡', '2fa_off': '⚠', recovery_new: '🔑', recovery_used: '🔑', device_out: '⎋', others_out: '⎋', admin_reset: '⚠' };

// Two-step sign-in, security checklist and recent activity.
function SecurityCard({ api, acct, setAcct }) {
  const apiRef = useRef(api); apiRef.current = api;
  const [st, setSt] = useState(null);
  const [flow, setFlow] = useState(null); // { step: 'pw'|'scan'|'codes'|'off'|'regen', ... }
  const [f, setF] = useState({ pw: '', code: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [showAll, setShowAll] = useState(false);
  const load = async () => { try { const r = await apiRef.current('/api/security'); setSt(r); if (!!r.totp_on !== !!acct.totpOn) setAcct({ ...acct, totpOn: r.totp_on }); } catch (e) { setMsg(e.message); } };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const call = async (path, body) => { setBusy(true); setMsg(''); try { return await apiRef.current(path, { method: 'POST', body: JSON.stringify(body) }); } catch (e) { setMsg(e.message); return null; } finally { setBusy(false); } };
  const start = async () => { const r = await call('/api/2fa/setup', { password: f.pw }); if (r) { setFlow({ step: 'scan', secret: r.secret, uri: r.uri }); setF({ pw: '', code: '' }); } };
  const enable = async () => { const r = await call('/api/2fa/enable', { code: f.code }); if (r) { setFlow({ step: 'codes', codes: r.recovery_codes, first: true }); setF({ pw: '', code: '' }); load(); } };
  const disable = async () => { const r = await call('/api/2fa/disable', { password: f.pw, code: f.code }); if (r) { setFlow(null); setF({ pw: '', code: '' }); setMsg('Two-step sign-in is off.'); load(); } };
  const regen = async () => { const r = await call('/api/2fa/recovery', { password: f.pw, code: f.code }); if (r) { setFlow({ step: 'codes', codes: r.recovery_codes }); setF({ pw: '', code: '' }); load(); } };
  const codesText = (c) => `Rep Log recovery codes for ${acct.username}\nEach code works once. Keep them somewhere safe (not on the same phone).\n\n${c.join('\n')}\n`;
  const download = (c) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([codesText(c)], { type: 'text/plain' })); a.download = `rep-log-recovery-codes-${acct.username}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  const copy = async (c) => { try { await navigator.clipboard.writeText(codesText(c)); setMsg('Codes copied.'); } catch { setMsg('Select the codes and copy them.'); } };
  const fails = (st?.events || []).filter((e) => (e.kind === 'signin_fail' || e.kind === 'otp_fail') && Date.now() - e.t < 7 * 864e5).length;
  const checks = st ? [
    { ok: st.totp_on, t: 'Two-step sign-in is on', no: 'Turn on two-step sign-in' },
    ...(st.totp_on ? [{ ok: st.recovery_left >= 3, t: `${st.recovery_left} recovery codes left`, no: `Only ${st.recovery_left} recovery codes left. Make new ones` }] : []),
    { ok: st.telegram, t: 'Security alerts go to your Telegram', no: 'Link Telegram (below) to get alerts for new sign-ins' },
    { ok: fails === 0, t: 'No wrong-password attempts this week', no: `${fails} wrong sign-in attempt${fails > 1 ? 's' : ''} this week. Check the activity below` },
  ] : [];
  const score = checks.filter((c) => c.ok).length;
  const pwField = (label = 'Password') => <label className="fld2"><span>{label}</span><PasswordInput label={label} autoComplete="current-password" value={f.pw} onChange={(e) => setF({ ...f, pw: e.target.value })} /></label>;
  const codeField = (ph = '6-digit code') => <label className="fld2"><span>Code</span><div><input inputMode="numeric" autoComplete="one-time-code" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} placeholder={ph} maxLength={12} /></div></label>;
  return (
    <div className="card seccard">
      <div className="row between"><h3 className="ch">Security</h3>{st && <span className={'secscore' + (score === checks.length ? ' s4' : score === checks.length - 1 ? ' s3' : '')}>{score}/{checks.length}</span>}</div>
      {!st ? <p className="fine">{msg || 'Loading…'}</p> : (
        <>
          <ul className="checks">{checks.map((c, i) => <li key={i} className={c.ok ? 'ok' : 'no'}><i aria-hidden="true">{c.ok ? '✓' : '!'}</i>{c.ok ? c.t : c.no}</li>)}</ul>

          <div className="twofa">
            <div className="row between"><b>Two-step sign-in</b><span className={'tag ' + (st.totp_on ? 'on' : '')}>{st.totp_on ? 'On' : 'Off'}</span></div>
            <p className="fine">{st.totp_on ? 'Signing in on a new device needs your password and a 6-digit code from your authenticator app.' : 'Even if someone learns your password, they also need a code from your phone. Works with Google Authenticator, Microsoft Authenticator, Aegis and others.'}</p>

            {!flow && !st.totp_on && <button className="btn sm" onClick={() => setFlow({ step: 'pw' })}>Turn on</button>}
            {!flow && st.totp_on && <div className="row"><button className="btn ghost sm" onClick={() => setFlow({ step: 'regen' })}>New recovery codes</button><button className="btn ghost sm danger" onClick={() => setFlow({ step: 'off' })}>Turn off</button></div>}

            {flow?.step === 'pw' && (
              <form className="bgrid" onSubmit={(e) => { e.preventDefault(); start(); }}>
                <p className="fine wide">Step 1 of 3 · Confirm it's you.</p>
                {pwField()}
                <div className="row wide"><button className="btn sm" disabled={busy || !f.pw}>Continue</button><button type="button" className="btn ghost sm" onClick={() => { setFlow(null); setMsg(''); }}>Cancel</button></div>
              </form>
            )}
            {flow?.step === 'scan' && (
              <form className="scan" onSubmit={(e) => { e.preventDefault(); enable(); }}>
                <p className="fine">Step 2 of 3 · Scan this with your authenticator app. On this phone, tap “Open in authenticator app” instead.</p>
                <div className="qrbox"><QR text={flow.uri} /></div>
                <a className="btn ghost sm" href={flow.uri}>Open in authenticator app</a>
                <details className="adv"><summary>Can't scan? Type this key</summary><code className="tpw sel">{flow.secret.match(/.{1,4}/g).join(' ')}</code></details>
                {codeField('Code the app shows')}
                <div className="row"><button className="btn sm" disabled={busy || f.code.replace(/\D/g, '').length !== 6}>Turn on</button><button type="button" className="btn ghost sm" onClick={() => { setFlow(null); setMsg(''); }}>Cancel</button></div>
              </form>
            )}
            {flow?.step === 'codes' && (
              <div className="codes">
                <p className="fine"><b>{flow.first ? 'Step 3 of 3 · ' : ''}Save these recovery codes.</b> If you lose your phone, each code signs you in once. They're shown only now. {flow.first ? 'Other devices were signed out and will need a code to sign in again.' : 'Your old codes no longer work.'}</p>
                <ol className="rcodes">{flow.codes.map((c) => <li key={c}><code>{c}</code></li>)}</ol>
                <div className="row"><button className="btn sm" onClick={() => download(flow.codes)}>Download</button><button className="btn ghost sm" onClick={() => copy(flow.codes)}>Copy</button><button className="btn ghost sm" onClick={() => { setFlow(null); setMsg(''); }}>I've saved them</button></div>
              </div>
            )}
            {(flow?.step === 'off' || flow?.step === 'regen') && (
              <form className="bgrid" onSubmit={(e) => { e.preventDefault(); flow.step === 'off' ? disable() : regen(); }}>
                <p className="fine wide">{flow.step === 'off' ? 'Turning this off makes your account easier to break into. Confirm with your password and a code.' : 'Your old recovery codes stop working. Confirm with your password and a code.'}</p>
                {pwField()}
                {codeField(flow.step === 'off' ? 'Code or recovery code' : '6-digit code')}
                <div className="row wide"><button className={'btn sm' + (flow.step === 'off' ? ' danger' : '')} disabled={busy || !f.pw || !f.code}>{flow.step === 'off' ? 'Turn off' : 'Make new codes'}</button><button type="button" className="btn ghost sm" onClick={() => { setFlow(null); setMsg(''); }}>Cancel</button></div>
              </form>
            )}
            {msg && <p className={'fine ' + (/off\.|copied/i.test(msg) ? 'ok' : 'err')}>{msg}</p>}
          </div>

          <details className="adv">
            <summary>Recent activity</summary>
            {!st.events.length ? <p className="fine">Nothing yet.</p> : (
              <ul className="evlist">
                {(showAll ? st.events : st.events.slice(0, 8)).map((e, i) => (
                  <li key={i} className={'ev ' + e.kind}><i aria-hidden="true">{EVENT_ICON[e.kind] || '•'}</i><span><b>{e.text}</b><small>{e.device || 'Unknown device'}{e.detail ? ` · ${e.detail}` : ''} · {fmtWhen(e.t)}</small></span></li>
                ))}
              </ul>
            )}
            {st.events.length > 8 && <button className="cue" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show less' : `Show all ${st.events.length}`}</button>}
            <p className="fine">Kept for 90 days. Something you don't recognise? Sign out other devices and change your password.</p>
          </details>
        </>
      )}
    </div>
  );
}

// Signed-in devices for this account, with sign-out per device or for all others.
function Devices({ api }) {
  const apiRef = useRef(api); apiRef.current = api;
  const [list, setList] = useState(null);
  const [msg, setMsg] = useState('');
  const load = async () => { try { setList((await apiRef.current('/api/sessions')).sessions); } catch (e) { setMsg(e.message); } };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const revoke = async (body, label) => {
    try { const r = await apiRef.current('/api/sessions/revoke', { method: 'POST', body: JSON.stringify(body) }); setMsg(r.removed ? `${label}.` : 'Nothing to sign out.'); load(); } catch (e) { setMsg(e.message); }
  };
  const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 15 ? 'active now' : m < 60 * 24 ? `last used ${m < 60 ? `${m} min` : `${Math.round(m / 60)} h`} ago` : `last used ${prettyDate(fmtDate(new Date(t)), { day: 'numeric', month: 'short' })}`; };
  const others = (list || []).filter((x) => !x.current).length;
  return (
    <div className="devices">
      {others > 0 && <button className="btn ghost sm" onClick={() => revoke({ others: true }, `Signed out ${others} other device${others > 1 ? 's' : ''}`)}>Sign out all other devices</button>}
      {msg && list && <p className="fine ok">{msg}</p>}
      {!list ? <p className="fine">{msg || 'Loading…'}</p> : list.map((x) => (
        <div key={x.id} className="drow">
          <span className={'dic' + (x.current ? ' me' : '')} aria-hidden="true">{/iPhone|iPad|Android/.test(x.device) ? '📱' : /Older/.test(x.device) ? '🔑' : '💻'}</span>
          <span className="dtx"><b>{x.device}{x.current ? ' · this device' : ''}</b><small>{ago(x.last_used)} · signed in {prettyDate(fmtDate(new Date(x.created)), { day: 'numeric', month: 'short', year: 'numeric' })}</small></span>
          {!x.current && <button className="pill xs" onClick={() => revoke({ id: x.id }, `${x.device} signed out`)}>Sign out</button>}
        </div>
      ))}
      <p className="fine">Don't recognise a device? Sign it out, then change your password. Sign-ins unused for 60 days stop working on their own.</p>
    </div>
  );
}

// Rough strength hint shown under new-password fields. The server has the final say.
function pwHint(pw, username = '') {
  if (!pw) return null;
  if (pw.length < 8) return { cls: 'bad', t: `${8 - pw.length} more character${8 - pw.length > 1 ? 's' : ''} needed` };
  if (username && pw.toLowerCase().includes(username.toLowerCase())) return { cls: 'bad', t: "Don't use your username in it" };
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  const score = (pw.length >= 12 ? 2 : pw.length >= 10 ? 1 : 0) + (kinds >= 3 ? 2 : kinds === 2 ? 1 : 0) + (/\s|-/.test(pw) && pw.length >= 14 ? 1 : 0);
  return score >= 3 ? { cls: 'ok', t: 'Strong password' } : score >= 2 ? { cls: 'mid', t: 'Okay. Longer is better' } : { cls: 'bad', t: 'Weak. Try three or four random words' };
}
const PwHint = ({ pw, user }) => { const h = pwHint(pw, user); return h ? <p className={'pwh ' + h.cls}><i />{h.t}</p> : null; };

function AccountCard({ acct, signIn, signOut, syncNow, sync, pendingCount, changePassword, deleteAccount, invite: inviteIn, api }) {
  const [url, setUrl] = useState(acct?.url || defaultApi());
  const [user, setUser] = useState(acct?.username || '');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [cp, setCp] = useState({ old: '', next: '' });
  const [del, setDel] = useState({ pw: '', otp: '', sure: false, busy: false, msg: '' });
  const [invite, setInvite] = useState(inviteIn || '');
  useEffect(() => { if (inviteIn) setInvite(inviteIn); }, [inviteIn]);
  const go = async (create) => {
    if (!url.trim() || !user.trim() || !pw) { setMsg('Fill in the server address, username and password'); return; }
    setBusy(true); setMsg('');
    try { await signIn(url, user.trim(), pw, create, invite.trim()); setPw(''); } catch (e) { setMsg(e.message === 'Failed to fetch' ? "Can't reach the server. Check your internet connection" : e.message); }
    setBusy(false);
  };
  if (acct?.token) {
    return (
      <div className="card acct">
        <div><strong>Signed in as {acct.username}</strong><p className="fine">{acct.lastSync ? `last synced ${new Date(acct.lastSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'not synced yet'}{pendingCount ? ` · ${pendingCount} waiting to upload` : ''}</p></div>
        <div className="row">
          <button className="btn sm" disabled={sync === 'serverBusy'} onClick={async () => { setBusy(true); await syncNow(); setBusy(false); }}>{busy ? 'Syncing…' : 'Sync now'}</button>
          <button className="btn ghost sm" onClick={signOut}>Sign out</button>
        </div>
        <details className="adv">
          <summary>Change password</summary>
          <form className="bgrid" onSubmit={async (e) => {
            e.preventDefault(); setMsg('');
            if (cp.next.length < 8) { setMsg('New password must be at least 8 characters'); return; }
            try { await changePassword(cp.old, cp.next); setCp({ old: '', next: '' }); setMsg('Password changed. Other devices need to sign in again.'); } catch (er) { setMsg(er.message); }
          }}>
            <label className="fld2"><span>Current password</span><PasswordInput label="Current password" autoComplete="current-password" value={cp.old} onChange={(e) => setCp({ ...cp, old: e.target.value })} /></label>
            <label className="fld2"><span>New password</span><PasswordInput label="New password" autoComplete="new-password" value={cp.next} onChange={(e) => setCp({ ...cp, next: e.target.value })} /><PwHint pw={cp.next} user={acct.username} /></label>
            <button className="btn sm" type="submit">Change password</button>
          </form>
        </details>
        <details className="adv">
          <summary>Devices signed in</summary>
          <Devices api={api} />
        </details>
        <details className="adv delacct">
          <summary>Delete account</summary>
          <p className="fine">Deletes <b>{acct.username}</b> and everything saved on the server for it: workouts, body log, daily log, photos and Telegram settings. This can't be undone. If you might want your data later, tap Download backup further down this page first. Old copies in the server's daily backups are cleared within 14 days.</p>
          <form className="bgrid" onSubmit={async (e) => {
            e.preventDefault();
            if (!del.pw) { setDel({ ...del, msg: 'Enter your password' }); return; }
            if (!del.sure) { setDel({ ...del, msg: 'Tick the box to confirm' }); return; }
            setDel({ ...del, busy: true, msg: '' });
            try { await deleteAccount(del.pw, del.otp); } catch (er) { setDel({ ...del, busy: false, msg: er.message }); }
          }}>
            <label className="fld2 wide"><span>Password</span><PasswordInput label="Password to delete account" autoComplete="current-password" value={del.pw} onChange={(e) => setDel({ ...del, pw: e.target.value, msg: '' })} /></label>
            {acct.totpOn && <label className="fld2 wide"><span>Authenticator code</span><div><input inputMode="numeric" autoComplete="one-time-code" value={del.otp} onChange={(e) => setDel({ ...del, otp: e.target.value, msg: '' })} placeholder="6-digit code or recovery code" /></div></label>}
            <label className="fld2 chk wide"><input type="checkbox" checked={del.sure} onChange={(e) => setDel({ ...del, sure: e.target.checked, msg: '' })} /><span>I understand my data will be deleted for good</span></label>
            <button className="btn sm danger" type="submit" disabled={del.busy}>{del.busy ? 'Deleting…' : 'Delete my account'}</button>
          </form>
          {del.msg && <p className="fine err">{del.msg}</p>}
        </details>
        {msg && <p className={'fine ' + (/changed/.test(msg) ? 'ok' : 'err')}>{msg}</p>}
      </div>
    );
  }
  return (
    <form className="card acct" onSubmit={(e) => { e.preventDefault(); go(false); }}>
      <strong>{inviteIn ? "You're invited to Rep Log" : 'Sync across devices'}</strong>
      <p className="fine">{inviteIn ? 'Pick a username and a password (8+ characters), then tap Create account. Your log is private to you.' : 'Sign in to your Rep Log server to keep the same log on your phone and laptop. Without it, your log stays in this browser only.'}</p>
      <div className="bgrid">
        {!defaultApi() && <label className="fld2 wide"><span>Server address</span><div><input type="url" inputMode="url" autoComplete="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://yourname.pythonanywhere.com" /></div></label>}
        <label className="fld2"><span>Username</span><div><input autoComplete="username" autoCapitalize="none" value={user} onChange={(e) => setUser(e.target.value)} /></div></label>
        <label className="fld2"><span>Password</span><PasswordInput label="Password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn sm" type="submit" disabled={busy}>{busy ? 'Working…' : 'Sign in'}</button>
        <button className="btn ghost sm" type="button" disabled={busy} onClick={() => go(true)}>Create account</button>
      </div>
      {msg && <p className="fine err">{msg}</p>}
    </form>
  );
}



function InviteCard({ api, showToast }) {
  const [st, setSt] = useState(null);
  const [note, setNote] = useState('');
  const [code, setCode] = useState(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { api('/api/invites').then(setSt).catch((e) => setSt({ error: e.message })); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!st || st.error) return null; // not the owner, or an older server
  const link = code ? `${location.origin}/?invite=${code.code}` : '';
  const share = async () => {
    const text = `Join me on Rep Log, my workout tracker. Open ${link} and create an account. Invite code: ${code.code} (works once, for 7 days).`;
    try { if (navigator.share) { await navigator.share({ title: 'Rep Log invite', text }); return; } } catch { /* cancelled */ }
    try { await navigator.clipboard.writeText(text); showToast({ msg: 'Invite copied. Paste it to your friend' }); } catch { setMsg(text); }
  };
  const active = st.invites.filter((i) => i.active);
  return (
    <div className="card">
      <h3 className="ch">Invite a friend</h3>
      <p className="fine">Each code creates one account, works once and expires after 7 days. Everyone's log is private: your friend can't see yours, and you can't see theirs. Accounts on this server: {st.users.join(', ')}.</p>
      <form className="addex mt" onSubmit={async (e) => {
        e.preventDefault(); setMsg('');
        try { const r = await api('/api/invites', { method: 'POST', body: JSON.stringify({ note: note.trim() }) }); setCode(r); setSt({ ...st, invites: r.invites }); setNote(''); } catch (er) { setMsg(er.message); }
      }}>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Friend's name (just for you)" aria-label="Who the invite is for" />
        <button className="btn" type="submit">Create code</button>
      </form>
      {code && (
        <div className="invite">
          <b className="icode">{code.code}</b>
          <span className="fine">Valid until {new Date(code.expires).toLocaleDateString([], { day: 'numeric', month: 'short' })}</span>
          <button className="btn sm" onClick={share}>Share invite</button>
        </div>
      )}
      {st.invites.length > 0 && (
        <div className="histb mt">
          {st.invites.slice(0, 6).map((i) => (
            <div key={i.id} className="hrow">
              <span>{i.note || 'Invite'} · {new Date(i.created).toLocaleDateString([], { day: 'numeric', month: 'short' })}</span>
              <span className="hsets">
                {i.used_by ? <b>Joined as {i.used_by}</b> : i.active ? <><b>Waiting</b><button className="pill xs danger-t" onClick={async () => { const r = await api('/api/invites/revoke', { method: 'POST', body: JSON.stringify({ id: i.id }) }); setSt({ ...st, invites: r.invites }); }}>Cancel</button></> : <b className="fine">Expired</b>}
              </span>
            </div>
          ))}
        </div>
      )}
      {active.length > 0 && !code && <p className="fine mt">{active.length} unused code{active.length > 1 ? 's' : ''} still open. Codes are only shown once, when created.</p>}
      {msg && <p className="fine err">{msg}</p>}
    </div>
  );
}

function SetupSheet({ onDone, onSkip }) {
  const [f, setF] = useState({ name: '', height: '', weight: '', goal: 'cut', target: '', pain: false, vtaper: true, plan: 'fb3' });
  const set = (p) => setF({ ...f, ...p });
  const w = num(f.weight), h = num(f.height);
  const ok = w && h && w > 30 && h > 120;
  const kcal = w ? Math.round((w * 30 + (f.goal === 'cut' ? -400 : f.goal === 'build' ? 250 : 0)) / 50) * 50 : null;
  const protein = w ? Math.round((w * (f.goal === 'cut' ? 2 : 1.8)) / 5) * 5 : null;
  return (
    <div className="modal">
      <div className="sheet setup" role="dialog" aria-modal="true" aria-label="Set up Rep Log">
        <h2 className="sh">Welcome to Rep Log</h2>
        <p className="fine">A few details so suggestions fit you. You can change all of this later in Plan.</p>
        <div className="bgrid">
          <label className="fld2"><span>Your name</span><div><input value={f.name} onChange={(e) => set({ name: e.target.value })} /></div></label>
          <label className="fld2"><span>Height</span><div><input inputMode="decimal" value={f.height} onChange={(e) => set({ height: e.target.value })} /><em>cm</em></div></label>
          <label className="fld2"><span>Weight</span><div><input inputMode="decimal" value={f.weight} onChange={(e) => set({ weight: e.target.value })} /><em>kg</em></div></label>
        </div>
        <span className="fine mt">Goal</span>
        <div className="seg3">
          {[['cut', 'Lose fat'], ['maintain', 'Maintain'], ['build', 'Build muscle']].map(([k, l]) => <button key={k} className={f.goal === k ? 'on' : ''} onClick={() => set({ goal: k })}>{l}</button>)}
        </div>
        {f.goal !== 'maintain' && <label className="fld2 mt"><span>Goal weight (optional)</span><div><input inputMode="decimal" value={f.target} onChange={(e) => set({ target: e.target.value })} /><em>kg</em></div></label>}
        <span className="fine mt">Starting plan</span>
        <div className="swaps">
          {[['fb3', 'Full body · 3 days', 'Best if you are new or busy'], ['ul4', 'Upper / lower · 4 days', 'A step up'], ['ppl', 'Push / pull / legs · 6 days', 'For experienced lifters'], ['home3', 'Home · no equipment', '3 strength, 2 cardio, 1 stretch day']].map(([k, l, d]) => (
            <button key={k} className={'swap' + (f.plan === k ? ' on' : '')} onClick={() => set({ plan: k })}><span>{l}</span><small className="fine"> {d}</small></button>
          ))}
        </div>
        <Toggle label="Track back pain" sub="Rate pain before and after sessions, for people managing a back issue" on={f.pain} set={(v) => set({ pain: v })} />
        <Toggle label="V-taper focus" sub="Flag lats and side delts when they fall behind" on={f.vtaper} set={(v) => set({ vtaper: v })} />
        {ok && <p className="fine">Starting targets: about {kcal} kcal and {protein} g protein a day. These are rough estimates. Adjust them after two weeks based on how your weight moves.</p>}
        <div className="row between mt">
          <button className="btn ghost sm" onClick={onSkip}>Skip for now</button>
          <button className="btn" disabled={!ok} onClick={() => onDone({ ...f, kcal, protein })}>Start</button>
        </div>
      </div>
    </div>
  );
}


function LoginScreen({ signIn, device, invite: inviteIn = '' }) {
  const [mode, setMode] = useState(inviteIn ? 'up' : 'in');
  const [invite, setInvite] = useState(inviteIn);
  const [user, setUser] = useState(() => loadJSON(ACCT_KEY, null)?.username || '');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [url, setUrl] = useState(() => loadJSON(ACCT_KEY, null)?.url || defaultApi());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [otp, setOtp] = useState(null); // null = not asked; string = the code being typed
  const otpRef = useRef(null);
  const create = mode === 'up';
  const go = async (e) => {
    e.preventDefault(); setMsg('');
    if (!user.trim() || !pw) { setMsg('Enter a username and password'); return; }
    if (create && pw.length < 8) { setMsg('Use at least 8 characters for the password'); return; }
    if (create && pw !== pw2) { setMsg("The two passwords don't match"); return; }
    if (!url.trim()) { setMsg(defaultApi() ? "Can't reach the server right now" : 'Server address is missing. Open "Server" below'); return; }
    if (otp !== null && !otp.trim()) { setMsg('Enter the 6-digit code from your authenticator app'); otpRef.current?.focus(); return; }
    setBusy(true);
    try { await signIn(url, user.trim(), pw, create, create ? invite.trim() : '', otp || ''); }
    catch (er) {
      if (er.otp) { const first = otp === null; setOtp(''); setMsg(first ? '' : er.message); setTimeout(() => otpRef.current?.focus(), 50); }
      else { setMsg(er.message === 'Failed to fetch' ? "Can't reach the server. Check your internet connection" : er.message); if (/wrong username/i.test(er.message)) setOtp(null); }
    }
    setBusy(false);
  };
  return (
    <div className={'login' + (device.theme === 'light' ? ' light' : '')}>
      <div className="lbox">
        <div className="lbrand">REP<b>LOG</b></div>
        <p className="fine">Log every set, rep and meal. Your log is private to your account.</p>
        <div className="seg2 lseg" role="tablist">
          <button role="tab" aria-selected={!create} className={!create ? 'on' : ''} onClick={() => { setMode('in'); setMsg(''); setOtp(null); }}>Sign in</button>
          <button role="tab" aria-selected={create} className={create ? 'on' : ''} onClick={() => { setMode('up'); setMsg(''); setOtp(null); }}>Create account</button>
        </div>
        <form className="lform" onSubmit={go}>
          <label className="fld2"><span>Username</span><div><input autoComplete="username" autoCapitalize="none" autoCorrect="off" value={user} onChange={(e) => setUser(e.target.value)} placeholder={create ? '3–32 letters or numbers' : ''} /></div></label>
          <label className="fld2"><span>Password</span><PasswordInput label="Password" autoComplete={create ? 'new-password' : 'current-password'} value={pw} onChange={(e) => setPw(e.target.value)} placeholder={create ? 'At least 8 characters' : ''} />{create && <PwHint pw={pw} user={user} />}</label>
          {!create && otp !== null && (
            <label className="fld2 otpfld"><span>Two-step code</span><div><input ref={otpRef} inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="123 456" maxLength={12} aria-describedby="otphelp" /></div>
              <small id="otphelp" className="fine">Open your authenticator app and type the code for Rep Log. Lost your phone? Type one of your recovery codes instead.</small></label>
          )}
          {create && <label className="fld2"><span>Password again</span><PasswordInput label="Password again" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>}
          {create && <label className="fld2"><span>Invite code <small className="fine">(if you were given one)</small></span><div><input autoCapitalize="characters" autoCorrect="off" value={invite} onChange={(e) => setInvite(e.target.value.toUpperCase())} placeholder="XXXX-XXXX" /></div></label>}
          <button className="btn block" type="submit" disabled={busy}>{busy ? 'Please wait…' : create ? 'Create account' : otp !== null ? 'Verify and sign in' : 'Sign in'}</button>
          {msg && <p className="fine err">{msg}</p>}
        </form>
        {!defaultApi() && (
          <details className="adv">
            <summary>Server</summary>
            <label className="fld2"><span>Server address</span><div><input type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} /></div></label>
          </details>
        )}
      </div>
    </div>
  );
}

function TelegramCard({ api, showToast }) {
  const [st, setSt] = useState(null);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const load = async () => { try { setSt(await api('/api/telegram')); } catch (e) { setSt({ error: e.message }); } };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const call = async (label, path, body) => {
    setBusy(label); setMsg('');
    try { const r = await api(path, { method: 'POST', body: JSON.stringify(body || {}) }); if (r.status) setSt(r.status); if (r.message) setMsg(r.message); return r; }
    catch (e) { setMsg(e.message); return null; } finally { setBusy(''); }
  };
  const prefs = st?.prefs || {};
  const setPref = (k, v) => call('prefs', '/api/telegram', { prefs: { ...prefs, [k]: v } });
  return (
    <div className="card">
      <h3 className="ch">Telegram reminders</h3>
      {!st ? <p className="fine">Loading…</p> : st.error ? <p className="fine err">{/404/.test(st.error) ? 'Your server needs the latest flask_app.py for this.' : st.error}</p> : !st.configured ? (
        <>
          <p className="fine">Your server sends you a morning message (today's workout, yesterday's numbers, a nudge to weigh in) and a weekly review every Monday.</p>
          <ol className="steps">
            <li>In Telegram, open <b>@BotFather</b>, send <b>/newbot</b> and pick any name.</li>
            <li>BotFather replies with a token. Paste it here. It goes straight to your own server and isn't shown again.</li>
          </ol>
          <form className="addex" onSubmit={async (e) => { e.preventDefault(); if (!token.trim()) return; if (await call('save', '/api/telegram', { token: token.trim() })) setToken(''); }}>
            <input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="Bot token" aria-label="Telegram bot token" />
            <button className="btn" type="submit" disabled={!!busy}>{busy === 'save' ? 'Checking…' : 'Save'}</button>
          </form>
        </>
      ) : !st.linked ? (
        <>
          <p className="fine">Bot <b>@{st.bot}</b> is set up. Open it in Telegram, press <b>Start</b> (or send any message), then tap Link.</p>
          <div className="row mt">
            <a className="btn ghost sm" href={`https://t.me/${st.bot}`} target="_blank" rel="noreferrer">Open @{st.bot}</a>
            <button className="btn sm" disabled={!!busy} onClick={() => call('link', '/api/telegram/link')}>{busy === 'link' ? 'Linking…' : 'Link'}</button>
            <button className="btn ghost sm danger-t" onClick={() => call('rm', '/api/telegram', { token: null })}>Remove bot</button>
          </div>
        </>
      ) : (
        <>
          <p className="fine">Sending to <b>{st.chat_name}</b> via @{st.bot}.{st.last_sent ? ` Last message ${new Date(st.last_sent).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.` : ''}</p>
          <Toggle label="Morning message" sub="Today's workout, yesterday's numbers and a weigh-in link, from 6:00" on={prefs.morning !== false} set={(v) => setPref('morning', v)} />
          <Toggle label="Weekly review" sub="Mondays: sessions, sets for lats and side delts, food, weight trend, back pain, best lifts" on={prefs.weekly !== false} set={(v) => setPref('weekly', v)} />
          <Toggle label="Weekly backup file" sub="Mondays: a copy of all your data as a file in the chat" on={prefs.backup !== false} set={(v) => setPref('backup', v)} />
          <Toggle label="Evening reminder" sub={`If a training day has no sets by ${prefs.evening_hour || 19}:00`} on={!!prefs.evening} set={(v) => setPref('evening', v)} />
          {st.cron_url ? <div className="fine mt">
            <b>One-time setup so messages go out on their own:</b> PythonAnywhere's free plan can't run timed jobs, so a free pinging service wakes your server instead. Sign up at <b>cron-job.org</b>, create a cron job with this address, run every 30 minutes:
            <code className="code">{st.cron_url}</code>
            Keep this address private. Anyone with it can trigger your messages (but can't read your data). This one pinger covers every account on your server.
          </div> : <p className="fine mt">Messages go out automatically through the server's scheduler.</p>}
          <div className="row mt">
            <button className="btn sm" disabled={!!busy} onClick={() => call('test', '/api/telegram/test')}>{busy === 'test' ? 'Sending…' : 'Send test message'}</button>
            <button className="btn ghost sm" disabled={!!busy} onClick={() => call('preview', '/api/telegram/test', { kind: 'weekly' })}>Send weekly review now</button>
            <button className="btn ghost sm danger-t" onClick={() => call('rm', '/api/telegram', { token: null })}>Remove bot</button>
          </div>
        </>
      )}
      {st?.backups && <p className="fine mt">Server backups: made automatically once a day when you use the app. {st.backups.count} kept (up to 14){st.backups.last ? `, latest ${st.backups.last}` : ''}.</p>}
      {msg && <p className={'fine ' + (/sent|linked|saved|removed/i.test(msg) ? 'ok' : 'err')}>{msg}</p>}
    </div>
  );
}

/* ───────────────────────── Plan ───────────────────────── */

function Toggle({ label, sub, on, set }) {
  return (
    <label className="tog">
      <span><b>{label}</b>{sub && <small>{sub}</small>}</span>
      <input type="checkbox" checked={!!on} onChange={(e) => set(e.target.checked)} />
    </label>
  );
}

/* Plan builder: days, place and level → a week picked from the exercise library. */
const SLOTS = {
  squat: [46, 45, 47, 48], hinge: [53, 54, 55], lunge: [50, 51, 52], hamcurl: [56, 57, 58], glute: [60, 61], calf: [66, 67],
  hpush: [1, 4, 0, 2, 3, 7], vpush: [20, 21, 25], hpull: [13, 14, 15, 11], vpull: [9, 8, 12, 11], lateral: [22], rear: [24, 16],
  biceps: [28, 29, 30, 32], triceps: [35, 36, 37, 34, 39], core: [73, 74, 77, 78, 72, 76],
};
const COMPOUND = new Set(['squat', 'hinge', 'lunge', 'hpush', 'vpush', 'hpull', 'vpull']);
const DAY_TYPES = {
  fa: ['Full body A', ['squat', 'hpush', 'hpull', 'hinge', 'lateral', 'core']],
  fb: ['Full body B', ['hinge', 'vpush', 'vpull', 'lunge', 'biceps', 'triceps']],
  fc: ['Full body C', ['lunge', 'hpush', 'hpull', 'glute', 'rear', 'core']],
  up: ['Upper', ['hpush', 'hpull', 'vpush', 'vpull', 'lateral', 'biceps', 'triceps']],
  lo: ['Lower', ['squat', 'hinge', 'lunge', 'hamcurl', 'calf', 'core']],
  pu: ['Push', ['hpush', 'vpush', 'hpush', 'lateral', 'triceps']],
  pl: ['Pull', ['vpull', 'hpull', 'rear', 'biceps', 'hpull']],
  lg: ['Legs', ['squat', 'hinge', 'lunge', 'hamcurl', 'glute', 'calf']],
};
const SPLITS = {
  2: [['mon', 'fa'], ['thu', 'fb']], 3: [['mon', 'fa'], ['wed', 'fb'], ['fri', 'fc']],
  4: [['mon', 'up'], ['tue', 'lo'], ['thu', 'up'], ['fri', 'lo']],
  5: [['mon', 'up'], ['tue', 'lo'], ['thu', 'pu'], ['fri', 'pl'], ['sat', 'lg']],
  6: [['mon', 'pu'], ['tue', 'pl'], ['wed', 'lg'], ['thu', 'pu'], ['fri', 'pl'], ['sat', 'lg']],
};
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const PGOALS = {
  muscle: { name: 'Build muscle', c: [6, 10], i: [10, 15], cs: [3, 3], is: [2, 3], rc: 150, ri: 90, note: 'Moderate weights for 6–15 reps, enough sets to grow.' },
  strength: { name: 'Get stronger', c: [4, 6], i: [8, 12], cs: [3, 4], is: [2, 2], rc: 180, ri: 90, note: 'Heavier main lifts for 4–6 reps with longer rests.' },
  fat: { name: 'Lose fat', c: [8, 12], i: [12, 15], cs: [2, 3], is: [2, 2], rc: 90, ri: 60, note: 'Keeps your strength while you diet, shorter rests, cardio to finish.' },
  general: { name: 'General fitness', c: null, i: null, cs: [2, 3], is: [2, 2], rc: null, ri: null, note: 'A balanced mix of strength and conditioning.' },
};
const FOCUS = { Chest: 'hpush', Back: 'vpull', Shoulders: 'lateral', Arms: 'biceps', Legs: 'squat', Glutes: 'glute', Hamstrings: 'hamcurl', Core: 'core' };
const FOCUS_EXTRA = { Arms: 'triceps', Back: 'hpull' };
const MAX_EX = { 30: 4, 45: 5, 60: 6, 75: 7 };
const SPLIT_DAYS = { 2: ['mon', 'thu'], 3: ['mon', 'wed', 'fri'], 4: ['mon', 'tue', 'thu', 'fri'], 5: ['mon', 'tue', 'thu', 'fri', 'sat'], 6: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'] };
const estMins = (ex) => Math.round(5 + ex.reduce((a, e) => a + e.sets * ((e.unit === 'min' ? 60 * (e.hi || 10) : 40) + (e.rest ?? (e.kind === 'c' ? 150 : 90))), 0) / 60);
function buildPlan({ days, where, lvl, seed, goal = 'general', mins = 75, wdays, focus = [] }, settings) {
  const gym = settings ? equipFor(settings, false) : EQUIP_ALL, home = settings ? equipFor(settings, true) : ['band'];
  const have = where === 'home' ? home : where === 'gym' ? gym : [...new Set([...gym, ...home])];
  const n = Math.max(2, Math.min(6, wdays?.length || days));
  const dayList = wdays?.length >= 2 ? DAYS.filter((d) => wdays.includes(d)).slice(0, 6) : SPLIT_DAYS[n];
  const G = PGOALS[goal] || PGOALS.general;
  const r = rng(seed * 7919 + n * 31 + LVN[lvl] + (goal.length * 13));
  const pools = {};
  const poolFor = (slot) => {
    if (pools[slot]) return pools[slot];
    const fams = SLOTS[slot];
    const c = LIB.filter((x) => fams.includes(x.fam) && x.lvl && LVN[x.lvl] <= LVN[lvl] && hasDemo(x.name) && canDo(x.name, have) && (slot === 'core' || (x.unit || 'reps') === 'reps') && !/\(|range|progression|machine\b.*unloaded/i.test(x.name));
    const score = new Map(c.map((x) => [x, (LVN[lvl] - LVN[x.lvl]) * 1.2 + fams.indexOf(x.fam) * 0.35 + (SLOW_RE.test(x.name) ? 1 : 0) + (/single|one-arm|unilateral|alternating/i.test(x.name) ? 0.4 : 0) + (where === 'gym' && x.home ? 0.8 : 0) + r() * 0.9]));
    return (pools[slot] = c.sort((a2, b2) => score.get(a2) - score.get(b2)));
  };
  const cap = MAX_EX[mins] || 7;
  const cardio = goal === 'fat' && mins >= 45 ? LIB.find((x) => autoMuscle(x.name) === 'Cardio' && (x.unit === 'min') && canDo(x.name, have) && /bike|cycle|walk|elliptical|row/i.test(x.name)) : null;
  const seen = {}; const plan = {};
  SPLITS[n].forEach(([, type], k) => {
    const d = dayList[k];
    const [title, base] = DAY_TYPES[type];
    let slots = [...base];
    // Priority muscles: an extra exercise for them on every day that trains that area.
    for (const f of focus) {
      const fs = FOCUS[f]; if (!fs) continue;
      const upperDay = ['up', 'pu', 'pl', 'fa', 'fb', 'fc'].includes(type), lowerDay = ['lo', 'lg', 'fa', 'fb', 'fc'].includes(type);
      const lowerSlot = ['squat', 'glute', 'hamcurl'].includes(fs);
      if ((lowerSlot && !lowerDay) || (!lowerSlot && fs !== 'core' && !upperDay)) continue;
      if (type === 'pl' && ['hpush', 'lateral'].includes(fs)) continue;
      if (type === 'pu' && ['vpull', 'hpull', 'biceps'].includes(fs)) continue;
      slots.splice(Math.min(2, slots.length), 0, fs);
      if (FOCUS_EXTRA[f] && mins >= 60) slots.push(FOCUS_EXTRA[f]);
    }
    const keep = cap + Math.min(1, focus.length);
    const comp = slots.filter((x) => COMPOUND.has(x)), acc = slots.filter((x) => !COMPOUND.has(x));
    while (comp.length + acc.length > keep) { if (acc.length > Math.max(1, Math.floor(keep / 3))) acc.pop(); else comp.pop(); }
    const order = slots.filter((x) => { const want = comp.includes(x) ? comp : acc; const at = want.indexOf(x); if (at < 0) return false; want.splice(at, 1); return true; });
    const inDay = new Set(); const ex = [];
    for (const slot of order) {
      const p = poolFor(slot); if (!p.length) continue;
      const kk = (seen[slot] = (seen[slot] || 0) + 1) - 1;
      const top = p.slice(0, Math.min(4, p.length));
      let pick = null;
      for (let j = 0; j < p.length && !pick; j++) { const x = j < top.length ? top[(kk + j) % top.length] : p[j]; if (!inDay.has(x.name)) pick = x; }
      if (!pick) continue;
      inDay.add(pick.name);
      const isC = COMPOUND.has(slot);
      const [s0, s1] = isC ? G.cs : G.is;
      const sets = lvl === 'b' ? s0 : lvl === 'a' ? s1 + (isC && goal !== 'fat' ? 1 : 0) : s1;
      const rr = isC ? G.c : G.i;
      const extra = slot === 'core' || !rr ? {} : { lo: rr[0], hi: rr[1] };
      const rest = isC ? G.rc : G.ri;
      ex.push(fromLib(pick.name, sets, { ...extra, ...(rest ? { rest } : {}) }));
    }
    if (cardio) ex.push(fromLib(cardio.name, 1, { lo: mins >= 60 ? 15 : 10, hi: mins >= 60 ? 20 : 12, unit: 'min', kind: 'x', note: 'Easy to moderate pace' }));
    // Fit the time you have: first trim accessory sets, then drop accessories, keeping at least 3 exercises.
    const budget = mins >= 75 ? 90 : mins + 3;
    for (let guard = 0; guard < 20 && estMins(ex) > budget; guard++) {
      const lift = ex.filter((e) => e.kind !== 'x');
      const acc = [...lift].reverse().find((e) => e.kind !== 'c' && e.sets > 2) || [...lift].reverse().find((e) => e.kind === 'c' && e.sets > 3);
      if (acc) { acc.sets -= 1; continue; }
      const drop = [...lift].reverse().find((e) => e.kind !== 'c') || (lift.length > 3 ? lift[lift.length - 1] : null);
      if (drop && lift.length > 3) { ex.splice(ex.indexOf(drop), 1); continue; }
      const main = [...lift].reverse().find((e) => e.sets > 2);
      if (main) { main.sets -= 1; continue; }
      break;
    }
    plan[d] = { title, ex };
  });
  return D7(plan);
}
const WHERE_LABEL = { gym: 'Gym', home: 'Home', both: 'Home + gym' };
function PlanBuilder({ settings, onUse, onClose }) {
  const [o, setO] = useState({ days: 3, where: 'gym', lvl: 'b', seed: 1, goal: 'muscle', mins: 60, wdays: ['mon', 'wed', 'fri'], focus: [] });
  const plan = useMemo(() => buildPlan(o, settings), [o, settings]);
  const n = o.wdays.length;
  const name = `${PGOALS[o.goal].name} · ${n} days · ${WHERE_LABEL[o.where]}`;
  const seg = (label, key, opts) => (
    <div className="bseg"><span className="fine">{label}</span><div className="row">{opts.map(([v, l]) => <button key={v} className={'pill xs' + (o[key] === v ? ' solid' : '')} aria-pressed={o[key] === v} onClick={() => setO({ ...o, [key]: v })}>{l}</button>)}</div></div>
  );
  const toggleDay = (d) => {
    const has = o.wdays.includes(d);
    if (has && n <= 2) return;
    if (!has && n >= 6) return;
    setO({ ...o, wdays: has ? o.wdays.filter((x) => x !== d) : DAYS.filter((x) => x === d || o.wdays.includes(x)) });
  };
  const toggleFocus = (f) => setO({ ...o, focus: o.focus.includes(f) ? o.focus.filter((x) => x !== f) : [...o.focus, f].slice(-2) });
  const trainDays = DAYS.filter((d) => plan[d].ex.length);
  const weekSets = {};
  for (const d of trainDays) for (const e of plan[d].ex) { const m = muscleOf(e.name, settings); if (NOT_SETS.includes(m)) continue; weekSets[m] = (weekSets[m] || 0) + e.sets; }
  const ms = Object.entries(weekSets).sort((a, b) => b[1] - a[1]);
  const top = Math.max(1, ...ms.map(([, v]) => v));
  return (
    <Sheet title={tx('Generate a plan')} onClose={onClose}>
      <p className="fine">Answer a few questions and get a full week built from the exercise library and your equipment (Plan › Training › My equipment). Every exercise has a 3D demo. Shuffle for different picks and tweak anything after loading.</p>
      {seg('Goal', 'goal', Object.entries(PGOALS).map(([k, g]) => [k, g.name]))}
      <p className="fine bnote">{PGOALS[o.goal].note}</p>
      <div className="bseg"><span className="fine">Training days · {n} a week</span>
        <div className="row bdays">{DAYS.map((d) => <button key={d} className={'pill xs' + (o.wdays.includes(d) ? ' solid' : '')} aria-pressed={o.wdays.includes(d)} onClick={() => toggleDay(d)}>{tx(DAY_LABEL[d])}</button>)}</div>
      </div>
      {seg('Time per session', 'mins', [[30, '30 min'], [45, '45 min'], [60, '60 min'], [75, '75+ min']])}
      {seg('Where', 'where', [['gym', 'Gym'], ['home', 'Home'], ['both', 'Both']])}
      {seg('Experience', 'lvl', [['b', 'Beginner'], ['i', 'Intermediate'], ['a', 'Advanced']])}
      <div className="bseg"><span className="fine">Focus on (up to 2, optional)</span>
        <div className="row">{Object.keys(FOCUS).map((f) => <button key={f} className={'pill xs' + (o.focus.includes(f) ? ' solid' : '')} aria-pressed={o.focus.includes(f)} onClick={() => toggleFocus(f)}>{f}</button>)}</div>
      </div>
      <p className="fine">{n <= 3 ? 'Full body each session.' : n === 4 ? 'Upper / lower, twice a week.' : n === 5 ? 'Upper / lower + push / pull / legs.' : 'Push / pull / legs, twice a week.'}</p>
      <div className="bweek">
        {trainDays.map((d) => (
          <div key={d} className="bday">
            <b>{tx(DAY_LABEL[d])} · {plan[d].title}<small className="bmins">about {estMins(plan[d].ex)} min</small></b>
            <ol>{plan[d].ex.map((e) => { const x = libFind(e.name); return <li key={e.k}><span>{e.name}</span><small>{e.sets} × {e.lo === e.hi ? e.lo : `${e.lo}–${e.hi}`}{e.unit !== 'reps' ? ' ' + unitLabel(e.unit) : ''}{x?.lvl && <i className={'lvl l' + x.lvl}>{LEVEL[x.lvl]}</i>}</small></li>; })}</ol>
          </div>
        ))}
      </div>
      {ms.length > 0 && (
        <div className="bvol">
          <span className="fine">Hard sets per muscle each week</span>
          {ms.map(([m, v]) => <div key={m} className="bvrow"><span>{m}</span><i style={{ width: `${(v / top) * 100}%` }} /><b>{v}</b></div>)}
        </div>
      )}
      <div className="row mt">
        <button className="btn ghost" onClick={() => setO({ ...o, seed: o.seed + 1 })}>{tx('↻ Shuffle picks')}</button>
        <button className="btn" onClick={() => onUse(name, plan)}>{tx('Use this plan')}</button>
      </div>
    </Sheet>
  );
}

function EquipCard({ s, setSettings }) {
  const [tab, setTab] = useState('gym');
  const have = equipFor(s, tab === 'home');
  const toggle = (k) => setSettings((st) => { st.equip = { gym: equipFor(st, false), home: equipFor(st, true), ...(st.equip || {}) }; const a = new Set(st.equip[tab]); if (a.has(k)) a.delete(k); else a.add(k); st.equip[tab] = [...a]; });
  const count = LIB.filter((x) => canDo(x.name, have)).length;
  return (
    <div className="card">
      <h3 className="ch">My equipment</h3>
      <p className="fine">Tick what you can use. Exercise swaps, the plan builder, harder-exercise suggestions and the library's My gym / At home filters only show exercises you can do.</p>
      <div className="seg" role="tablist">{[['gym', 'Gym'], ['home', 'Home']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
      <div className="eqgrid">
        {EQUIP.map(([k, l, ic]) => <button key={k} className={'eq' + (have.includes(k) ? ' on' : '')} aria-pressed={have.includes(k)} onClick={() => toggle(k)}><span aria-hidden="true">{ic}</span>{l}</button>)}
      </div>
      <div className="row between mt"><span className="fine"><b>{count}</b> of {LIB.length} exercises possible {tab === 'home' ? 'at home' : 'at your gym'} (bodyweight always counts)</span>
        <span className="row"><button className="pill xs" onClick={() => setSettings((st) => { st.equip = { gym: equipFor(st, false), home: equipFor(st, true), ...(st.equip || {}) }; st.equip[tab] = [...EQUIP_ALL]; })}>All</button><button className="pill xs" onClick={() => setSettings((st) => { st.equip = { gym: equipFor(st, false), home: equipFor(st, true), ...(st.equip || {}) }; st.equip[tab] = []; })}>None</button></span></div>
    </div>
  );
}

function RotCard({ s, setSettings }) {
  const r = s.rot || {};
  const set = (fn) => setSettings((st) => { st.rot = { on: false, every: 1, keepMain: true, lock: [], ...(st.rot || {}) }; fn(st.rot); });
  const t = today();
  const k = rotIndex(s, t);
  const nextOn = r.on ? addDays(rotStartOf(s), (k + 1) * 7 * (r.every || 1)) : null;
  const days = DAYS.filter((d) => s.plan[d]?.ex?.length);
  const [open, setOpen] = useState(false);
  const thisWk = Object.fromEntries(days.map((d) => [d, rotateDay(s.plan[d].ex, s, t)]));
  const nextWk = nextOn ? Object.fromEntries(days.map((d) => [d, rotateDay(s.plan[d].ex, s, nextOn)])) : {};
  const lock = (n) => set((x) => { const sl = slug(n); x.lock = (x.lock || []).includes(sl) ? x.lock.filter((y) => y !== sl) : [...(x.lock || []), sl]; });
  const changing = days.reduce((a, d) => a + thisWk[d].filter((e) => e.rot).length, 0);
  return (
    <div className="card">
      <h3 className="ch">Exercise rotation</h3><div><Toggle label="Rotate exercises" on={!!r.on} set={(v) => set((x) => { x.on = v; if (v) x.start = weekStart(t); })} /></div>
      <p className="fine">Your plan stays the same: same days, muscles, sets and reps. The exercises themselves change to a close variation, using only the equipment you have. Each variation keeps its own history, so the coach picks up where you left off when it comes back round. Progress › Lifts › Movements shows your trend across all of them.</p>
      {r.on && (
        <>
          <div className="lfilters mt"><span className="fine">Change every</span>{[1, 2, 4].map((n) => <button key={n} className={'pill xs' + ((r.every || 1) === n ? ' solid' : '')} onClick={() => set((x) => { x.every = n; })}>{n === 1 ? 'week' : `${n} weeks`}</button>)}</div>
          <div className="mt"><Toggle label="Keep main lifts the same" on={r.keepMain !== false} set={(v) => set((x) => { x.keepMain = v; })} /></div>
          <p className="fine">{r.keepMain !== false ? 'The first two compound lifts of each day stay fixed, so you keep building strength on them. Accessories rotate.' : 'Every exercise rotates, main lifts included.'} Tap 🔒 to keep any exercise fixed.</p>
          <p className="blknow"><b>{k ? `Rotation ${k + 1}` : 'Your original plan'}</b> this week{changing ? ` · ${changing} exercise${changing > 1 ? 's' : ''} swapped` : ''}<small className="fine">Next change {prettyDate(nextOn, { weekday: 'short', day: 'numeric', month: 'short' })}. Workouts you've already started keep their exercises.</small></p>
          <button className="btn ghost sm" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'} this week's and next exercises</button>
          {open && days.map((d) => (
            <div key={d} className="rotday">
              <strong>{tx(DAY_LABEL[d])} · {s.plan[d].title}</strong>
              {s.plan[d].ex.map((e, i) => {
                const a = thisWk[d][i], b = nextWk[d]?.[i];
                const kept = rotKept(s, e, i), pool = rotPool(e.name, s);
                return (
                  <div key={i} className={'rotrow' + (kept ? ' kept' : '')}>
                    <div><span>{a.name}</span><small className="fine">{kept ? (r.keepMain !== false && e.kind === 'c' && i < 2 && !(r.lock || []).includes(slug(e.name)) ? 'Main lift · stays fixed' : 'Locked') : pool.length < 2 ? 'Stays the same · no close variation' : `Next: ${b?.name || a.name}${a.rot ? ` · plan: ${e.name}` : ''}`}</small></div>
                    {!(r.keepMain !== false && e.kind === 'c' && i < 2) && pool.length > 1 && <button className={'icon lockb' + ((r.lock || []).includes(slug(e.name)) ? ' on' : '')} onClick={() => lock(e.name)} aria-label={`${(r.lock || []).includes(slug(e.name)) ? 'Unlock' : 'Lock'} ${e.name}`}>{(r.lock || []).includes(slug(e.name)) ? '🔒' : '🔓'}</button>}
                  </div>
                );
              })}
            </div>
          ))}
        </>
      )}
    </div>
  );
}

function BlockCard({ s, setSettings }) {
  const b = s.block || {};
  const cur = blockOn(s, today());
  const ph = b.ph || BLOCK_PRESETS[0].ph;
  const total = ph.reduce((a, x) => a + x[1], 0);
  const set = (fn) => setSettings((st) => { st.block = { on: false, start: weekStart(today()), ph: clone(BLOCK_PRESETS[0].ph), ...(st.block || {}) }; fn(st.block); });
  const preset = BLOCK_PRESETS.find((p) => JSON.stringify(p.ph) === JSON.stringify(ph));
  return (
    <div className="card">
      <h3 className="ch">Training blocks</h3><div><Toggle label="Use training blocks" on={!!b.on} set={(v) => set((x) => { x.on = v; if (v && !s.block?.start) x.start = weekStart(today()); })} /></div>
      <p className="fine">Repeating blocks of hypertrophy, strength and deload weeks. Each new workout takes its rep ranges and sets from the week you're in. Bodyweight, timed and cardio work stays as planned.</p>
      {b.on && (
        <>
          {cur ? (
            <p className="blknow"><b>{BLOCK_PH[cur.p].name}</b>, week {cur.week} of {cur.of} · cycle {cur.cycle}<small className="fine">{BLOCK_PH[cur.p].note}. {BLOCK_PH[cur.next].name} starts {prettyDate(cur.nextOn, { weekday: 'short', day: 'numeric', month: 'short' })}.</small></p>
          ) : <p className="fine">Starts {prettyDate(b.start, { weekday: 'short', day: 'numeric', month: 'short' })}.</p>}
          <div className="blkbar" aria-hidden="true">
            {ph.flatMap(([p, n], i) => Array.from({ length: n }, (_, j) => { const idx = ph.slice(0, i).reduce((a, x) => a + x[1], 0) + j + 1; return <i key={i + '-' + j} className={'b' + p + (cur && cur.cycleWeek === idx ? ' now' : '')} title={`Week ${idx}: ${BLOCK_PH[p].name}`} />; }))}
          </div>
          <div className="blklegend">{Object.entries(BLOCK_PH).map(([k, v]) => <span key={k}><i className={'b' + k} />{v.name}</span>)}<span className="fine">{total} weeks, then repeats</span></div>
          <div className="lfilters mt">{BLOCK_PRESETS.map((p) => <button key={p.id} className={'pill xs' + (preset?.id === p.id ? ' solid' : '')} onClick={() => set((x) => { x.ph = clone(p.ph); })}>{p.name}</button>)}</div>
          <div className="bgrid mt">
            {ph.map(([p, n], i) => (
              <label key={i} className="fld2"><span>{BLOCK_PH[p].name} weeks</span><div><select value={n} onChange={(e) => set((x) => { x.ph = clone(ph); x.ph[i][1] = +e.target.value; })}>{(p === 'd' ? [1, 2] : [2, 3, 4, 5, 6, 8]).map((k) => <option key={k} value={k}>{k}</option>)}</select></div></label>
            ))}
            <label className="fld2"><span>Block start</span><div><input type="date" value={b.start || ''} onChange={(e) => set((x) => { x.start = e.target.value || weekStart(today()); })} /></div></label>
          </div>
          <p className="fine">Workouts you've already started keep their rep ranges. When the range changes, the coach works out a starting weight from your last sets.</p>
        </>
      )}
    </div>
  );
}

// ── What's new after an update, and one-time tips the first time each screen is opened. ──
const APP_VER = 48;
const CHANGELOG = [
  { v: 48, items: [
    ['😴', 'Sleep and energy check-in', 'Two taps before each workout. On a rough day the app suggests a lighter session, and after 6 check-ins Progress › More › Readiness shows how much sleep and energy change your lifts and which day you\'re strongest.', ['today']],
    ['📡', 'Rep sensor', 'Build a ₹500 ESP32 + MPU6050 sensor (Plan › Settings has the parts, wiring and firmware). It counts reps, measures bar speed and range, and tells you when reps slow down 25%. Add an EMG muscle sensor to see how hard a muscle works. No hardware yet? Try the demo sensor.', ['today']],
  ] },
  { v: 47, items: [
    ['🧍', 'Realistic 3D demos', 'Every exercise demo now shows a realistic athlete: true-to-life anatomy, face and eyes, hands that close around the bar, T-shirt, shorts and trainers, under studio lighting with chrome bars, bumper plates and hex dumbbells. Worked muscles still glow. Pick a man or a woman and a skin tone in Plan › Settings.'],
    ['🎛️', 'Make the demo person yours', 'Plan › Settings: body type (or "Like me", from your height and weight), hair, top and bottoms, with a live preview. Hands now grip and turn with the bar, and the chest moves as you breathe.'],
    ['❌', 'Common mistakes', 'In any 3D demo, tap Common mistake: a red rep shows the typical error (knees caving, back rounding, hips sagging, swinging…), then a green rep done right. Start position adds a faint figure for the full range, and Slow-mo tour circles the lift at quarter speed.'],
    ['🔥', '3D muscle map', 'Progress › Muscles › Sets per week › 3D body: each muscle coloured by this week\'s sets against its target.'],
    ['🧘', 'Rest-day mobility', 'On rest days the Workout tab offers a follow-along routine: loosen up, then stretch the muscles you trained hardest that week.', ['today']],
  ] },
  { v: 46, items: [
    ['🎯', 'Challenges', 'Progress › More › Challenges: 100 push-ups a day, a 3-minute plank, 10,000 steps, workouts per week or month, or make your own. Daily ones show on the Workout tab.', ['progress']],
    ['🌐', 'മലയാളം · हिन्दी', 'Plan › Settings › Language switches menus, buttons and workout screens to Malayalam or Hindi.', ['plan']],
  ] },
  { v: 45, items: [
    ['🎤', 'Log sets by voice', 'Tap the mic in gym mode or on the Up next bar and say "62.5 for 8". Add "done" to log it straight away.', ['today']],
    ['📅', 'Calendar', 'Tap the date on the Workout tab for a month view with the days you trained marked.', ['today']],
    ['✦', 'Plan generator', 'Plan › Generate a new plan: pick a goal, your days, session length and muscles to focus on.', ['plan']],
  ] },
  { v: 44, items: [
    ['👉', 'Swipe a set to finish it', 'Swipe a set row right to tick it, left to undo. Your phone gives a short buzz.', ['today']],
    ['🏆', 'New-best moment', 'Beat your best and a short celebration shows the new number.', ['today']],
    ['🏋️', 'Plates in gym mode', 'Barbell lifts show which plates go on each side.', ['today']],
    ['⭕', 'Week at a glance', 'A ring on the Workout tab shows how many of this week\'s workouts are done.', ['today']],
    ['✨', 'Cleaner look', 'Quieter labels, numbers that line up, friendlier empty stats and smoother screen changes.', null],
  ] },
  { v: 43, items: [
    ['🏋️', 'Gym mode', 'One exercise at a time with big buttons and a large "Done" button at the bottom. Start it from the Workout tab.', ['today']],
    ['➕', 'Bigger +/− buttons', 'The set you are on gets +/− buttons for weight and reps, so you rarely need the keyboard.', ['today']],
    ['🧹', 'Shorter Workout tab', 'Once you start, the day picker and posture card step aside until you finish.', ['today']],
    ['🗂', 'Simpler plan editor', 'Each exercise is one line with quick set buttons. Tap Edit for the details.', ['plan']],
    ['🔌', 'More reliable connection', 'The app now has two routes to its server and switches automatically if one is blocked or down on your network.', null],
  ] },
  { v: 40, items: [['↻', "Change today's workout", 'A new button on the Workout tab swaps every exercise for a close variation of the same muscles, or switches to another day\'s workout. Like the new mix? Save it to your plan.', ['today']]] },
  { v: 39, items: [
    ['🎨', 'A calmer look', 'Softer colours, sentence-case headings and quieter buttons, so the numbers that matter stand out.', null],
    ['🧭', 'Simpler navigation', 'Five tabs: Daily log now lives in Body, History in Progress. Progress keeps four main views, with the rest under More.', ['progress']],
    ['🏋️', 'Easier mid-set', 'Readiness, warm-up, posture and back pain fold into one "Before you start" panel, and set rows are bigger.', ['today']],
  ] },
  { v: 38, items: [
    ['🎯', 'More accurate form check', 'Now uses BlazePose (33 body points). Tick "Double-check with two models" to keep only faults both models agree on.', ['today']],
    ['📐', 'Body scan', 'Body › Body scan: a short turn-around video estimates body fat, girths, V-taper and left–right balance.', ['body']],
  ] },
  { v: 37, items: [['🧍', 'Posture corrections', 'Body › Posture: anterior pelvic tilt, forward head, rounded shoulders and more, with self-tests, a side-photo check and a daily corrective routine.', ['body']]] },
  { v: 36, items: [
    ['🎯', 'Lift targets', 'Set a 4–8 week target for a main lift. Rep Log draws the path and tells you the weight to aim for each week.', ['progress']],
    ['🚦', 'Gym-day check', 'Before you start, recovery, sleep, energy and back pain decide: train as planned, go lighter or recover.', ['today']],
    ['📈', 'Movement trends', 'Progress › Lifts › Movements shows strength across every variation you rotate through.', ['progress']],
    ['🗓', 'Your year in review', 'Progress › Year: workouts, sets, tonnes lifted, best streak and biggest gains, with a card to share.', ['progress']],
    ['🔐', 'Owner tools locked down', 'Owner tools need two-step sign-in, dangerous actions ask for your code again, and backup downloads are encrypted.', ['plan', 'account'], 'owner'],
  ] },
  { v: 35, items: [
    ['📊', 'Workout summary', 'Finish a workout to see time, sets and volume against last time, each lift\'s trend, muscles worked and your week.', ['today']],
    ['🔒', 'Choose what buddies see', 'Hide your new bests, streak or last workout from the buddy board, one by one.', ['progress']],
    ['🚨', 'Attack alerts', 'Telegram tells you if many sign-ins fail at once, or one address tries several accounts.', null, 'owner'],
  ] },
  { v: 34, items: [
    ['🗂', 'Plan is split into sections', 'Workouts, Training, Settings and Account, so each thing is easier to find.', ['plan', 'plan']],
    ['💾', 'Server backups', 'See the daily database backups, download a copy to keep elsewhere, or restore one.', ['plan', 'account'], 'owner'],
    ['💡', 'Tips', 'A short tip the first time you open each screen. Replay them any time from Plan › Settings.'],
  ] },
  { v: 33, items: [['↻', 'Exercise rotation', 'Same plan, but accessories switch to a close variation every 1, 2 or 4 weeks.', ['plan', 'train']]] },
  { v: 32, items: [
    ['🩹', 'Recovery map', 'Progress › Muscles shows which muscles are ready, recovering or still sore.', ['progress']],
    ['🧘', 'Guided mobility', 'Follow-along warm-ups, cool-downs and stretches with a timer and 3D demos.', ['today']],
  ] },
  { v: 31, items: [
    ['🎥', 'Video form check', 'Tap 🎥 Check form on an exercise, film a set, and get each rep scored.', ['today']],
    ['📈', 'Training blocks', 'Hypertrophy, strength and deload weeks that set your rep ranges for you.', ['plan', 'train']],
    ['🏋️', 'My equipment', 'Swaps and new plans only suggest what your gym or home has.', ['plan', 'train']],
  ] },
];
const TIPS = {
  today: ['🎥', 'Film a set', 'Tap 🎥 Check form on any exercise to film a set and get each rep scored. After you train, the cool-down card walks you through stretches.'],
  progress: ['🩹', 'Are you recovered?', 'Open Muscles to see which muscles are ready to train today and which are still recovering.'],
  lib: ['🧊', '3D demos', 'Tap an exercise for its 3D demo, form cues and easier or harder versions.'],
  plan: ['🗂', 'Four sections', 'Workouts is your weekly plan. Training holds blocks, rotation and equipment. Settings is theme, sounds and backups. Account is sign-in and security.'],
  daily: ['📅', 'Daily check-in', 'Log steps, sleep, water and how you feel. A minute a day makes the trends in Progress far more useful.'],
};
function TabTip({ tab, device, setDevice }) {
  const t = TIPS[tab];
  if (!t || device.tips?.[tab]) return null;
  return (
    <div className="tabtip" role="note">
      <span className="tico" aria-hidden="true">{t[0]}</span>
      <div><strong>{t[1]}</strong><p>{t[2]}</p></div>
      <button className="icon" aria-label="Got it, hide this tip" onClick={() => setDevice({ tips: { ...(device.tips || {}), [tab]: 1 } })}>×</button>
    </div>
  );
}
function WhatsNew({ since, owner, onGo, onClose }) {
  const vs = CHANGELOG.filter((c) => c.v > since).slice(0, since ? 4 : 99); // opened from Settings (since 0): everything
  return (
    <div className="modal bottom" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet wnew" role="dialog" aria-modal="true" aria-label="What's new">
        <div className="row between"><h2 className="sh">What's new</h2><button className="icon" onClick={onClose} aria-label="Close">×</button></div>
        {vs.map((c) => (
          <div key={c.v} className="wnv">
            <small className="fine">Version {c.v}</small>
            {c.items.filter((it) => it[4] !== 'owner' || owner).map((it) => (
              <div key={it[1]} className="wni">
                <span aria-hidden="true">{it[0]}</span>
                <div><strong>{it[1]}</strong><p className="fine">{it[2]}</p></div>
                {it[3] && <button className="btn ghost sm" onClick={() => onGo(it[3])}>Show me</button>}
              </div>
            ))}
          </div>
        ))}
        <button className="btn block" onClick={onClose}>Got it</button>
      </div>
    </div>
  );
}

const PLAN_SECS = [['plan', 'Workouts', '🗓'], ['train', 'Training', '⚙︎'], ['app', 'Settings', '🎨'], ['account', 'Account', '👤']];
// Lets other screens open Plan on a given section (e.g. the backup reminder).
const PLAN_JUMP = { sec: null };
const jumpPlan = (sec) => { PLAN_JUMP.sec = sec; window.dispatchEvent(new CustomEvent('replog:plansec', { detail: sec })); };
function Plan({ data, setSettings, importAll, exportAll, setAsk, markBackup, account, device, setDevice, showToast }) {
  const [myBody, setMyBody] = useState(false), [bodyMsg, setBodyMsg] = useState('');
  useEffect(() => {
    const check = () => import('./form3d/index.js').then((m) => m.hasMyBody()).then(setMyBody).catch(() => {});
    check(); window.addEventListener('replog-mybody', check); return () => window.removeEventListener('replog-mybody', check);
  }, []);
  const importBody = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    try {
      const buf = await f.arrayBuffer();
      const m = await import('./form3d/index.js'); await m.saveMyBody(buf.slice(0));
      setMyBody(true); setDevice({ demoSex: 'me' });
      if (account.acct?.token) {
        setBodyMsg('Saved. Uploading to your account…');
        try { const r = await account.api('/api/mybody', { method: 'POST', body: new Blob([buf]) }); localStorage.setItem('gymlog.mybodyAt', String(r.updatedAt)); setBodyMsg('Saved to your account: your other devices get it next time they open Rep Log.'); }
        catch { setBodyMsg('Saved on this device. Couldn\'t reach the server to add it to your account, so add the file again later.'); }
      } else setBodyMsg('Your body is saved on this device. Sign in to have it on your other devices too.');
    } catch { setBodyMsg('That file isn\'t a Rep Log body file. Use the body-me.bin file made from your photos.'); }
  };
  const removeBody = async () => {
    const m = await import('./form3d/index.js'); await m.clearMyBody(); setMyBody(false); localStorage.removeItem('gymlog.mybodyAt');
    if (account.acct?.token) { try { await account.api('/api/mybody/delete', { method: 'POST' }); setBodyMsg('Removed from this device and your account.'); } catch { setBodyMsg('Removed from this device. Couldn\'t reach the server to remove it from your account.'); } }
    else setBodyMsg('Removed from this device.');
    if (device.demoSex === 'me') setDevice({ demoSex: 'm' });
  };
  const s = data.settings;
  const [day, setDay] = useState(dayOf(today()));
  const [io, setIo] = useState('');
  const [msg, setMsg] = useState('');
  const [pname, setPname] = useState('');
  const [builder, setBuilder] = useState(false);
  const [openEx, setOpenEx] = useState(null);
  const [planMore, setPlanMore] = useState(false);
  const [sec, setSec] = useState(() => PLAN_JUMP.sec || (() => { try { return sessionStorage.getItem('replog.plansec'); } catch { return null; } })() || (!inClaude() && !account.acct?.token ? 'account' : 'plan'));
  const pickSec = (k) => { setSec(k); try { sessionStorage.setItem('replog.plansec', k); } catch { /* private mode */ } window.scrollTo({ top: 0 }); };
  useEffect(() => { PLAN_JUMP.sec = null; const on = (e) => pickSec(e.detail); window.addEventListener('replog:plansec', on); return () => window.removeEventListener('replog:plansec', on); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const editPlan = (fn) => setSettings((st) => { fn(st.plan); });
  const d = s.plan[day];
  const tg = { ...DEFAULT_TARGETS, ...s.muscleTargets };
  const programs = s.programs || [];
  const dl = isDeload(s, today());
  const switchTo = (name, plan) => setSettings((st) => {
    const progs = [...(st.programs || [])];
    const i = progs.findIndex((p) => p.name === st.activeProgram);
    if (i >= 0) progs[i] = { ...progs[i], plan: clone(st.plan) }; else progs.push({ name: st.activeProgram || 'My plan', plan: clone(st.plan) });
    st.programs = progs; st.plan = clone(plan); st.activeProgram = name;
  });
  const notifState = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
  return (
    <div className="page">
      <h1 className="ttl">{tx('Plan')}</h1>
      <div className="plansecs" role="tablist" aria-label="Plan sections">
        {PLAN_SECS.filter(([k]) => k !== 'account' || !inClaude()).map(([k, l, ic]) => <button key={k} role="tab" aria-selected={sec === k} className={sec === k ? 'on' : ''} onClick={() => pickSec(k)}><span aria-hidden="true">{ic}</span>{tx(l)}{k === 'account' && !inClaude() && !account.acct?.token && <i className="pdot" aria-label="not signed in" />}</button>)}
      </div>
      {sec === 'plan' && (
        <>
      {builder && <PlanBuilder settings={s} onClose={() => setBuilder(false)} onUse={(name, plan) => setAsk({ msg: `Load ${name}? Your current plan is saved under its name first.`, okLabel: 'Load', safe: true, ok: () => { switchTo(name, plan); setBuilder(false); showToast({ msg: `${name} loaded` }); } })} />}
      <button className="btn ghost block genbtn" onClick={() => setBuilder(true)}>{tx('✦ Generate a new plan')}</button>
      <div className="chips" role="tablist" aria-label="Plan day">
        {DAYS.map((k) => <button key={k} role="tab" aria-selected={day === k} className={'chip' + (day === k ? ' on' : '')} onClick={() => setDay(k)}>{tx(DAY_LABEL[k])}</button>)}
      </div>
      <div className="card">
        <label className="fld2"><span>Day name</span><div><input value={d.title} onChange={(e) => editPlan((p) => { p[day].title = e.target.value; })} /></div></label>
      </div>
      {d.ex.map((ex, i) => {
        const key = slug(ex.name);
        return (
          <section key={ex.k} className={'card pex' + (openEx === ex.k ? ' open' : ' compact')}>
            <div className="pexrow">
              <div className="pexname">
                <b>{ex.name}</b>
                <small>{ex.lo === ex.hi ? ex.lo : `${ex.lo}–${ex.hi}`} {ex.unit === 'reps' ? 'reps' : unitLabel(ex.unit)} · {muscleOf(ex.name, s)}</small>
              </div>
              <div className="stp sm" role="group" aria-label={`${ex.name} sets`}>
                <button onClick={() => editPlan((p) => { p[day].ex[i].sets = Math.max(1, p[day].ex[i].sets - 1); })} aria-label={`Fewer sets of ${ex.name}`}>−</button>
                <span><b>{ex.sets}</b> sets</span>
                <button onClick={() => editPlan((p) => { p[day].ex[i].sets = Math.min(10, p[day].ex[i].sets + 1); })} aria-label={`More sets of ${ex.name}`}>+</button>
              </div>
              <button className="pill xs" onClick={() => setOpenEx(openEx === ex.k ? null : ex.k)} aria-expanded={openEx === ex.k}>{openEx === ex.k ? tx('Done') : tx('Edit')}</button>
            </div>
            {openEx === ex.k && <>
            <label className="fld2 wide"><span>Exercise</span><div><input list="replog-lib" value={ex.name} onChange={(e) => { const v = e.target.value; const l = libFind(v); editPlan((p) => { const x = p[day].ex[i]; x.name = v; if (l) Object.assign(x, { kind: l.kind, lo: l.lo, hi: l.hi, unit: l.unit, bw: l.bw }); }); }} /></div>
              {libFind(ex.name) && !libFind(ex.name).safe && <span className="warnt">Loads the spine. Check with your physio first.</span>}</label>
            <div className="pgrid">
              <label className="fld2"><span>Sets</span><div><input inputMode="numeric" value={ex.sets} onChange={(e) => editPlan((p) => { p[day].ex[i].sets = Math.max(1, Math.min(10, num(e.target.value) || 1)); })} /></div></label>
              <label className="fld2"><span>Low</span><div><input inputMode="numeric" value={ex.lo} onChange={(e) => editPlan((p) => { p[day].ex[i].lo = num(e.target.value) || 1; })} /></div></label>
              <label className="fld2"><span>High</span><div><input inputMode="numeric" value={ex.hi} onChange={(e) => editPlan((p) => { p[day].ex[i].hi = num(e.target.value) || 1; })} /></div></label>
              <label className="fld2"><span>Type</span><div>
                <select value={ex.kind} onChange={(e) => editPlan((p) => { p[day].ex[i].kind = e.target.value; })}>
                  <option value="c">Compound</option><option value="i">Isolation</option><option value="x">Core / cardio</option>
                </select></div></label>
              <label className="fld2"><span>Count</span><div>
                <select value={ex.unit} onChange={(e) => editPlan((p) => { p[day].ex[i].unit = e.target.value; })}>
                  <option value="reps">Reps</option><option value="sec">Seconds</option><option value="min">Minutes</option>
                </select></div></label>
              <label className="fld2 chk"><input type="checkbox" checked={!!ex.bw} onChange={(e) => editPlan((p) => { p[day].ex[i].bw = e.target.checked; })} /><span>Bodyweight</span></label>
              {ex.unit === 'reps' && <label className="fld2 chk"><input type="checkbox" checked={isUni(ex, s)} onChange={(e) => setSettings((st) => { st.uniBy = { ...(st.uniBy || {}), [key]: e.target.checked }; })} /><span>Right / left</span></label>}
              <label className="fld2"><span>Muscle</span><div>
                <select value={muscleOf(ex.name, s)} onChange={(e) => setSettings((st) => { st.muscleBy = { ...(st.muscleBy || {}), [key]: e.target.value }; })}>
                  {[...MUSCLES, 'Other'].map((m) => <option key={m}>{m}</option>)}
                </select></div></label>
              <label className="fld2"><span>Rest</span><div>
                <select value={restFor(ex, s)} onChange={(e) => setSettings((st) => { st.restBy = { ...(st.restBy || {}), [key]: +e.target.value }; })}>
                  {[30, 45, 60, 75, 90, 120, 150, 180, 240].map((n) => <option key={n} value={n}>{Math.floor(n / 60)}:{pad(n % 60)}</option>)}
                </select></div></label>
            </div>
            <label className="fld2 wide"><span>Note</span><div><input value={ex.note || ''} onChange={(e) => editPlan((p) => { p[day].ex[i].note = e.target.value; })} placeholder="Cue or restriction" /></div></label>
            <div className="row">
              <button className="btn ghost sm" disabled={i === 0} onClick={() => editPlan((p) => { const a = p[day].ex; [a[i - 1], a[i]] = [a[i], a[i - 1]]; })}>Up</button>
              <button className="btn ghost sm" disabled={i === d.ex.length - 1} onClick={() => editPlan((p) => { const a = p[day].ex; [a[i + 1], a[i]] = [a[i], a[i + 1]]; })}>Down</button>
              <button className="btn ghost sm danger-t" onClick={() => setAsk({ msg: `Remove ${ex.name} from ${tx(DAY_LABEL[day])}? Logged history stays.`, okLabel: 'Remove', ok: () => editPlan((p) => { p[day].ex.splice(i, 1); }) })}>Remove</button>
            </div>
            </>}
          </section>
        );
      })}
      <datalist id="replog-lib">{LIB.map((x) => <option key={x.name} value={x.name} />)}</datalist>
      <ExercisePicker placeholder={`Search exercises to add to ${tx(DAY_LABEL[day])}`} onPick={(x) => editPlan((p) => { p[day].ex.push(E(x.name, 3, x.lo ?? 8, x.hi ?? 12, x.kind || 'i', { unit: x.unit || 'reps', bw: !!x.bw, note: x.note || '', ...(x.rest != null ? { rest: x.rest } : {}) })); })} />
      <button className="btn ghost block" onClick={() => setAsk({ msg: 'Reset every day back to the PPL 6-day plan? Logged sessions are not affected.', okLabel: 'Reset plan', ok: () => setSettings((st) => { st.plan = clone(SEED_PLAN); }) })}>Reset plan to the original</button>

      <button className="btn ghost block planmore" onClick={() => setPlanMore(!planMore)} aria-expanded={planMore}>{planMore ? 'Hide programs, phase & goals' : 'Programs, phase & goals'}</button>
      {planMore && <>
      <div className="card">
        <h3 className="ch">Program</h3>
        <p className="fine">Active: <b>{s.activeProgram || 'My plan'}</b>. Switching keeps your history and saves your current plan's edits.</p>
        <div className="plist">
          {programs.filter((p) => p.name !== s.activeProgram).map((p) => (
            <div key={p.name} className="hrow">
              <span>{p.name}</span>
              <span className="row">
                <button className="pill xs" onClick={() => setAsk({ msg: `Switch to ${p.name}? New sessions will use it.`, okLabel: 'Switch', safe: true, ok: () => switchTo(p.name, p.plan) })}>Use</button>
                <button className="pill xs danger-t" onClick={() => setAsk({ msg: `Delete the saved program ${p.name}?`, ok: () => setSettings((st) => { st.programs = (st.programs || []).filter((x) => x.name !== p.name); }) })}>Delete</button>
              </span>
            </div>
          ))}
        </div>
        <form className="addex mt" onSubmit={(e) => {
          e.preventDefault(); const n = pname.trim(); if (!n) return;
          if (programs.some((p) => p.name === n) || n === s.activeProgram) { showToast({ msg: 'That name is already used' }); return; }
          setSettings((st) => { st.programs = [...(st.programs || []).filter((p) => p.name !== st.activeProgram), { name: st.activeProgram || 'My plan', plan: clone(st.plan) }]; st.activeProgram = n; });
          setPname(''); showToast({ msg: `Current plan is now saved as ${n}` });
        }}>
          <input value={pname} onChange={(e) => setPname(e.target.value)} placeholder="Save a copy under a new name" aria-label="Program name" />
          <button className="btn ghost" type="submit">Save as</button>
        </form>
        <div className="row mt">
          <span className="fine">Templates</span>
          {TEMPLATES.map((t) => <button key={t.id} className="pill xs" onClick={() => setAsk({ msg: `Load the ${t.name} template? Your current plan is saved under its name first.`, okLabel: 'Load', safe: true, ok: () => switchTo(t.name, t.plan) })}>{t.name}</button>)}
        </div>
        <button className="btn mt buildbtn" onClick={() => setBuilder(true)}>✦ Build a plan for me</button>
      </div>

      <div className="card">
        <strong>Phase</strong>
        <div className="seg" role="radiogroup" aria-label="Training phase">
          <button role="radio" aria-checked={s.phase === 'recon'} className={s.phase === 'recon' ? 'on' : ''} onClick={() => setSettings((st) => { st.phase = 'recon'; })}>Reconditioning<small>Weeks 1–2 · 2 sets · 3–4 RIR</small></button>
          <button role="radio" aria-checked={s.phase === 'build'} className={s.phase === 'build' ? 'on' : ''} onClick={() => setSettings((st) => { st.phase = 'build'; })}>Build<small>Full sets · 1–3 RIR</small></button>
        </div>
        <p className="fine">The phase sets how many sets new sessions start with. Sessions you've already logged keep theirs.</p>
        <div className="bgrid">
          <label className="fld2"><span>Program start</span><div><input type="date" value={s.startDate || ''} onChange={(e) => setSettings((st) => { st.startDate = e.target.value || null; })} /></div></label>
          <label className="fld2"><span>Height</span><div><input inputMode="decimal" value={s.height} onChange={(e) => setSettings((st) => { st.height = num(e.target.value) ?? st.height; })} /><em>cm</em></div></label>
          <label className="fld2"><span>Goal weight</span><div><input inputMode="decimal" value={s.targetWeight} onChange={(e) => setSettings((st) => { st.targetWeight = num(e.target.value) ?? st.targetWeight; })} /><em>kg</em></div></label>
          <label className="fld2"><span>Goal waist</span><div><input inputMode="decimal" value={s.targetWaist} onChange={(e) => setSettings((st) => { st.targetWaist = num(e.target.value) ?? st.targetWaist; })} /><em>cm</em></div></label>
        </div>
      </div>

      </>}

        </>
      )}

      {sec === 'train' && (
        <>
      <BlockCard s={s} setSettings={setSettings} />
      <RotCard s={s} setSettings={setSettings} />
      <EquipCard s={s} setSettings={setSettings} />

      <div className="card">
        <h3 className="ch">Deload</h3>
        <p className="fine">A deload week cuts sets by about 40% and suggests about 60% of your normal weights, so fatigue clears and strength comes back. The coach reminds you every {s.deloadEvery} weeks.</p>
        <div className="row mt">
          {dl ? (
            <>
              <span className="badge dl">Deload until {prettyDate(addDays(s.deloadFrom, 6), { day: 'numeric', month: 'short' })}</span>
              <button className="btn ghost sm" onClick={() => setSettings((st) => { st.deloadFrom = addDays(today(), -7); })}>End deload</button>
            </>
          ) : <button className="btn sm" onClick={() => setSettings((st) => { st.deloadFrom = today(); })}>Start a deload week today</button>}
          <label className="fld2 inline"><span>Every</span><div><select value={s.deloadEvery} onChange={(e) => setSettings((st) => { st.deloadEvery = +e.target.value; })}>{[4, 5, 6, 8, 10].map((n) => <option key={n} value={n}>{n} weeks</option>)}</select></div></label>
        </div>
      </div>

      <div className="card">
        <h3 className="ch">Weekly targets</h3>
        <div className="bgrid">
          <label className="fld2"><span>Sessions per week</span><div><input inputMode="numeric" value={s.weeklyGoal} onChange={(e) => setSettings((st) => { st.weeklyGoal = Math.max(1, Math.min(7, num(e.target.value) || 1)); })} /></div></label>
          <label className="fld2"><span>Calories</span><div><input inputMode="numeric" value={s.kcal} onChange={(e) => setSettings((st) => { st.kcal = num(e.target.value) ?? st.kcal; })} /><em>kcal</em></div></label>
          <label className="fld2"><span>Protein</span><div><input inputMode="numeric" value={s.protein} onChange={(e) => setSettings((st) => { st.protein = num(e.target.value) ?? st.protein; })} /><em>g</em></div></label>
          <label className="fld2"><span>Water</span><div><input inputMode="numeric" value={s.water} onChange={(e) => setSettings((st) => { st.water = Math.max(1, Math.min(20, num(e.target.value) || 1)); })} /><em>glasses</em></div></label>
          <label className="fld2"><span>Steps</span><div><input inputMode="numeric" value={s.steps} onChange={(e) => setSettings((st) => { st.steps = num(e.target.value) ?? st.steps; })} /></div></label>
          <label className="fld2"><span>Sleep</span><div><input inputMode="decimal" value={s.sleep} onChange={(e) => setSettings((st) => { st.sleep = num(e.target.value) ?? st.sleep; })} /><em>h</em></div></label>
        </div>
        <details className="adv">
          <summary>Hard sets per muscle per week</summary>
          <p className="fine">Tap ★ to mark priority muscles. The coach flags them when they fall behind.</p>
          <div className="bgrid">
            {MUSCLES.filter((m) => !NOT_SETS.includes(m)).map((m) => (
              <label key={m} className="fld2"><span><button type="button" className={'star' + ((s.priority || PRIORITY).includes(m) ? ' on' : '')} aria-pressed={(s.priority || PRIORITY).includes(m)} aria-label={`Priority: ${m}`} onClick={() => setSettings((st) => { const pr = st.priority || PRIORITY; st.priority = pr.includes(m) ? pr.filter((x) => x !== m) : [...pr, m]; })}>★</button> {m}</span><div><input inputMode="numeric" value={tg[m] ?? 0} onChange={(e) => setSettings((st) => { st.muscleTargets = { ...DEFAULT_TARGETS, ...st.muscleTargets, [m]: num(e.target.value) || 0 }; })} /><em>sets</em></div></label>
            ))}
          </div>
        </details>
      </div>

      <div className="card">
        <h3 className="ch">Tracking</h3>
        <Toggle label="Warm-up suggestions" sub="Suggest a warm-up that fits the day's muscles before the first set" on={s.autoWarm !== false} set={(v) => setSettings((st) => { st.autoWarm = v; })} />
        <Toggle label="Back-pain ratings" sub="Rate pain before and after each session, and see the Back view in Progress" on={s.trackPain !== false} set={(v) => setSettings((st) => { st.trackPain = v; })} />
      </div>

        </>
      )}

      {sec === 'app' && (
        <>
      <SensorSetup />
      <div className="card">
        <h3 className="ch">This device</h3>
        <div className="devlbl">{tx('Language')}</div>
        <div className="thseg" role="radiogroup" aria-label="Language">
          {LANGS.map(([k, l]) => { const on = (device.lang || 'en') === k; return <button key={k} role="radio" aria-checked={on} className={on ? 'on' : ''} lang={k} onClick={() => setDevice({ lang: k })}>{l}</button>; })}
        </div>
        {(device.lang || 'en') !== 'en' && <p className="fine">Menus, buttons and workout screens are translated. Exercise names and detailed coaching notes stay in English.</p>}
        <div className="devlbl">{tx('3D demo person')}</div>
        <div className="thseg" role="radiogroup" aria-label="3D demo person" style={{ gridTemplateColumns: myBody ? "1fr 1fr 1fr" : "1fr 1fr" }}>
          {[['m', 'Man'], ['f', 'Woman'], ...(myBody ? [['me', 'Me']] : [])].map(([k, l]) => { const on = LOOK.sex === k; return <button key={k} role="radio" aria-checked={on} className={on ? 'on' : ''} onClick={() => setDevice({ demoSex: k })}>{tx(l)}</button>; })}
        </div>
        <div className="row gap wrap mybody">
          <label className="btn sm ghost">{myBody ? tx('Replace my body file') : tx('Add my own body')}<input type="file" accept=".bin,application/octet-stream" hidden onChange={importBody} /></label>
          {myBody && <button className="btn sm ghost" onClick={removeBody}>{tx('Remove')}</button>}
        </div>
        {bodyMsg && <p className="fine">{bodyMsg}</p>}
        {!myBody && <p className="fine">Got a body file made from your photos (body-me.bin)? Add it here to see yourself in every demo. It's kept on your devices and in your private account, never on the public site.</p>}
        <div className="skinrow" role="radiogroup" aria-label="Skin tone">
          {LOOK.sex === 'me' && <button role="radio" aria-checked={LOOK.skin == null} aria-label="Skin tone from my photo" className={'fromphoto' + (LOOK.skin == null ? ' on' : '')} onClick={() => setDevice({ demoSkinMe: null })}>📷</button>}
          {SKIN_HEX.map((c, k) => { const on = LOOK.skin === k; return <button key={c} role="radio" aria-checked={on} aria-label={`Skin tone ${k + 1}`} className={on ? 'on' : ''} style={{ background: c }} onClick={() => setDevice(LOOK.sex === 'me' ? { demoSkinMe: k } : { demoSkin: k })} />; })}
        </div>
        {[['build', 'Body type', 'demoBuild'], ['hair', 'Hair', LOOK.sex === 'me' ? 'demoHairMe' : 'demoHair'], ['beard', 'Facial hair', LOOK.sex === 'me' ? 'demoBeardMe' : 'demoBeard'], ['top', 'Top', 'demoTop'], ['bottom', 'Bottoms', 'demoBottom']].filter(([k]) => !(k === 'build' && LOOK.sex === 'me') && !(k === 'beard' && LOOK.sex === 'f')).map(([k, label, key]) => {
          const cur = k === 'build' ? device.demoBuild || 'athletic' : LOOK[k] ?? (LOOK.sex === 'me' ? { hair: 'curly', beard: 'beard' }[k] : null);
          return (
            <div key={k} className="lookrow">
              <span className="fine">{tx(label)}</span>
              <div className="chips" role="radiogroup" aria-label={label}>
                {LOOK_OPTS[k].map(([v, l]) => <button key={v} role="radio" aria-checked={cur === v} className={'pill xs' + (cur === v ? ' on' : '')} onClick={() => setDevice({ [key]: v })}>{tx(l)}</button>)}
              </div>
            </div>
          );
        })}
        {device.demoBuild === 'me' && <p className="fine">{num(data.settings.height) && weightOn(data.body, today()) ? `From your height and latest weight: ${LOOK_OPTS.build.find((x) => x[0] === LOOK.build)?.[1].toLowerCase()}.` : 'Add your height (Plan › Calories) and a weigh-in to match your body. Showing athletic for now.'}</p>}
        <LookPreview key={JSON.stringify(LOOK)} />
        <div className="devlbl">Theme</div>
        <div className="thseg" role="radiogroup" aria-label="Theme">
          {[['dark', 'Dark'], ['amoled', 'Pure black'], ['light', 'Light']].map(([k, l]) => {
            const on = k === 'light' ? device.theme === 'light' : k === 'amoled' ? device.theme !== 'light' && !!device.amoled : device.theme !== 'light' && !device.amoled;
            return <button key={k} role="radio" aria-checked={on} className={on ? 'on' : ''} onClick={() => setDevice(k === 'light' ? { theme: 'light' } : { theme: 'dark', amoled: k === 'amoled' })}>{l}</button>;
          })}
        </div>
        <div className="devlbl">Accent colour</div>
        <div className="swatches" role="radiogroup" aria-label="Accent colour">
          {ACCENTS.map(([k, name, c]) => {
            const on = (device.accent || 'lime') === k;
            return (
              <button key={k} role="radio" aria-checked={on} aria-label={name} title={name} className={'sw' + (on ? ' on' : '')} style={{ background: c }} onClick={() => setDevice({ accent: k })}>
                {on && <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>}
              </button>
            );
          })}
        </div>
        <Toggle label="Bigger buttons" sub="Larger tap targets for sweaty hands" on={device.big} set={(v) => setDevice({ big: v })} />
        <div className="tog">
          <span><b>Tips and updates</b><small>One-time tips on each screen, and the list of recent changes</small></span>
          <span className="row"><button className="btn ghost sm" onClick={() => { setDevice({ tips: {} }); showToast({ msg: 'Tips will show again on each screen' }); }}>Show tips again</button><button className="btn ghost sm" onClick={() => window.dispatchEvent(new CustomEvent('replog:whatsnew', { detail: 0 }))}>What's new</button></span>
        </div>
        <Toggle label="Keep screen awake" sub="While a workout is in progress" on={device.wake !== false} set={(v) => setDevice({ wake: v })} />
        <Toggle label="Rest timer sound" on={device.sound !== false} set={(v) => setDevice({ sound: v })} />
        <Toggle label="Rest timer vibration" sub="Android only" on={device.vibrate !== false} set={(v) => setDevice({ vibrate: v })} />
        <div className="tog">
          <span><b>Notifications</b><small>Alert when rest ends while the app is in the background. On iPhone this needs the app added to the Home Screen.</small></span>
          {notifState === 'granted' ? <span className="fine ok">On</span> : notifState === 'denied' ? <span className="fine">Blocked in browser settings</span> : notifState === 'unsupported' ? <span className="fine">Not supported here</span> :
            <button className="btn ghost sm" onClick={async () => { try { await Notification.requestPermission(); } catch { /* ignore */ } setDevice({}); }}>Turn on</button>}
        </div>
      </div>

      {!inClaude() && account.acct?.token && <TelegramCard api={account.api} showToast={showToast} />}

      {!inClaude() && !IN_ANDROID_APP && (
        <div className="card">
          <h3 className="ch">Android app</h3>
          <p className="fine">Install Rep Log as a real app on your Android phone: its own icon, full screen, same account. It loads this site, so updates arrive by themselves.</p>
          <a className="btn sm mt" href="/replog.apk" download="Rep Log.apk">Download the app (about 1 MB)</a>
          <p className="fine mt">Open the downloaded file. If Android asks, allow your browser to install unknown apps, then tap Install. Play Protect may warn that it doesn't know the developer, because the app isn't on the Play Store: tap "More details", then "Install anyway".</p>
        </div>
      )}

      <div className="card" id="backup">
        <strong>Backup and export</strong>
        <p className="fine">{account.acct?.token ? 'Your log is synced to your server. A backup file is still a good extra copy.' : 'Your log is stored in this browser. Download a backup file every week or so and keep it somewhere safe.'} Restoring adds to what's here, and the newer copy of each day wins.</p>
        <div className="row">
          <button className="btn sm" onClick={async () => {
            const txt = exportAll();
            if (await saveFile(`rep-log-backup-${today()}.json`, txt)) { markBackup(); setMsg('Backup saved'); }
            else { setIo(txt); setMsg("Couldn't save a file here. Copy the text under 'Copy or paste as text'"); }
          }}>Download backup</button>
          <label className="btn ghost sm filebtn">Restore from file
            <input type="file" accept="application/json,.json,.gz,application/gzip" onChange={async (e) => {
              const f = e.target.files?.[0]; e.target.value = '';
              if (!f) return;
              try {
                // Weekly Telegram backups are gzipped JSON; browsers can unzip them directly.
                const txt = /\.gz$/i.test(f.name) && typeof DecompressionStream !== 'undefined' ? await new Response(f.stream().pipeThrough(new DecompressionStream('gzip'))).text() : await f.text();
                const n = importAll(JSON.parse(txt)); setMsg(`Restored ${n} items`);
              } catch { setMsg("That file isn't a Rep Log backup"); }
            }} />
          </label>
        </div>
        <div className="row mt">
          <span className="fine">CSV for Excel or Python</span>
          <button className="pill xs" onClick={async () => setMsg((await saveFile(`rep-log-sets-${today()}.csv`, csvSets(data.sessions), 'text/csv')) ? 'Sets CSV saved' : "Couldn't save the file")}>Sets</button>
          <button className="pill xs" onClick={async () => setMsg((await saveFile(`rep-log-body-${today()}.csv`, csvBody(data.body), 'text/csv')) ? 'Body CSV saved' : "Couldn't save the file")}>Body</button>
          <button className="pill xs" onClick={async () => setMsg((await saveFile(`rep-log-daily-${today()}.csv`, csvDaily(data.daily), 'text/csv')) ? 'Daily CSV saved' : "Couldn't save the file")}>Daily</button>
        </div>
        <details className="adv">
          <summary>Copy or paste as text</summary>
          <textarea rows="4" value={io} onChange={(e) => setIo(e.target.value)} placeholder="Backup text appears here, or paste one" aria-label="Backup text" />
          <div className="row">
            <button className="btn ghost sm" onClick={async () => {
              const txt = exportAll(); setIo(txt);
              try { await navigator.clipboard.writeText(txt); markBackup(); setMsg('Copied to clipboard'); } catch { setMsg('Select the text above and copy it'); }
            }}>Copy backup</button>
            <button className="btn ghost sm" onClick={() => {
              try { const n = importAll(JSON.parse(io)); setMsg(`Restored ${n} items`); } catch { setMsg("That doesn't look like a backup"); }
            }}>Restore text</button>
          </div>
        </details>
        {msg && <p className="fine ok">{msg}</p>}
      </div>
        </>
      )}

      {sec === 'account' && !inClaude() && (
        <>
      {!inClaude() && <AccountCard {...account} />}
      {!inClaude() && account.acct?.token && <SecurityCard api={account.api} acct={account.acct} setAcct={account.setAcct} />}
      {!inClaude() && account.acct?.owner && <AdminCard api={account.api} me={account.acct.username} />}
      {!inClaude() && account.acct?.owner && <BackupsCard api={account.api} />}

      {!inClaude() && account.acct?.token && account.acct?.owner && (
        <div className="card">
          <h3 className="ch">Server upkeep</h3>
          <p className="fine">PythonAnywhere's free plan pauses your API 3 months after you last pressed "Run until 3 months from today" on its Web tab. Last renewed: <b>{prettyDate(s.apiRenewed || today(), { day: 'numeric', month: 'short', year: 'numeric' })}</b>, pauses around <b>{prettyDate(addDays(s.apiRenewed || today(), 90), { day: 'numeric', month: 'short', year: 'numeric' })}</b>. You'll get a reminder 10 days before.</p>
          <button className="btn ghost sm mt" onClick={() => setSettings((st) => { st.apiRenewed = today(); })}>I renewed it today</button>
        </div>
      )}

        </>
      )}
    </div>
  );
}

/* ───────────────────────── App + sync ───────────────────────── */

const SYNC_TEXT = {
  local: 'Saved in this browser',
  connecting: 'Connecting…',
  cloud: 'Synced to your account',
  offline: "Can't reach your account. Saved on this device",
  error: 'Sync problem. Saved on this device',
  full: 'Storage full. Delete old sessions',
  serverFull: 'Cloud storage full. Delete some photos',
  server: 'Synced',
  serverOff: 'Offline. Will sync when back',
  serverBusy: 'Syncing…',
};
const CORE_KINDS = ['settings', 's', 'b'];

function chunkOps(ops, max = 2_500_000) {
  const out = []; let cur = [], size = 0;
  for (const o of ops) {
    const n = JSON.stringify(o).length;
    if (cur.length && (size + n > max || cur.length >= 500)) { out.push(cur); cur = []; size = 0; }
    cur.push(o); size += n;
  }
  if (cur.length) out.push(cur);
  return out;
}

export default function App() {
  const [data, setData] = useState(() => {
    const l = loadJSON(LS_KEY, null);
    return {
      settings: { ...DEFAULT_SETTINGS, ...(l?.settings || {}) },
      sessions: l?.sessions || {},
      body: l?.body || {},
      daily: l?.daily || {},
      photos: loadJSON(PH_KEY, {}),
    };
  });
  const [tab, setTab] = useState('today');
  const [focus, setFocus] = useState(null);
  const [inviteCode, setInviteCode] = useState('');
  const [date, setDate] = useState(today());
  const [timer, setTimer] = useState(null);
  const [ask, setAsk] = useState(null);
  const [toast, setToast] = useState(null);
  const [sync, setSync] = useState('local');
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  const [offHide, setOffHide] = useState(false);
  useEffect(() => { if (online) setOffHide(false); }, [online]);
  const [updateReady, setUpdateReady] = useState(false);
  const [device, setDeviceState] = useState(() => ({ theme: 'dark', big: false, wake: true, sound: true, vibrate: true, ...loadJSON(DEV_KEY, {}) }));
  const setDevice = (p) => setDeviceState((d) => { const n = { ...d, ...p }; saveJSON(DEV_KEY, n); return n; });
  const [wnew, setWnew] = useState(null); // version the user last saw, while the sheet is open
  useEffect(() => { const on = (e) => setWnew(e.detail ?? 30); window.addEventListener('replog:whatsnew', on); return () => window.removeEventListener('replog:whatsnew', on); }, []);
  const [lastBackup, setLastBackup] = useState(() => { try { return +localStorage.getItem(BK_KEY) || 0; } catch { return 0; } });
  const showToast = (t) => setToast({ ...t, id: rid() });
  const closeToast = useMemo(() => () => setToast(null), []);

  // Language for this render (module-level so every component's tx() sees it).
  LANG = TR[device.lang] ? device.lang : 'en';
  LOOK = lookOf(device, data);
  useEffect(() => { document.documentElement.lang = LANG === 'en' ? 'en' : LANG; }, [device.lang]);
  useEffect(() => { try { navigator.storage?.persist?.(); } catch { /* not supported */ } }, []);
  useEffect(() => {
    const de = document.documentElement;
    de.dataset.theme = device.theme === 'light' ? 'light' : 'dark';
    if (device.accent && device.accent !== 'lime') de.dataset.accent = device.accent; else delete de.dataset.accent;
    if (device.amoled && device.theme !== 'light') de.dataset.amoled = ''; else delete de.dataset.amoled;
    document.documentElement.classList.toggle('big', !!device.big);
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', device.theme === 'light' ? '#f3f3ef' : device.amoled ? '#000000' : '#0a0a0b');
  }, [device.theme, device.big, device.accent, device.amoled]);

  // Home-screen shortcuts open the app with ?tab=…&focus=…
  useEffect(() => {
    try {
      const q = new URLSearchParams(location.search);
      const t = q.get('tab');
      if (t && ['today', 'daily', 'history', 'progress', 'body', 'lib', 'plan'].includes(t)) { setTab(t); setFocus(q.get('focus')); history.replaceState(null, '', location.pathname); }
      const inv = q.get('invite');
      if (inv) { setInviteCode(inv.toUpperCase()); jumpPlan('account'); setTab('plan'); history.replaceState(null, '', location.pathname); }
    } catch { /* ignore */ }
    const onUpd = () => setUpdateReady(true);
    window.addEventListener('replog:update', onUpd);
    if (window.__replogWaiting) setUpdateReady(true);
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('replog:update', onUpd); window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  const dataRef = useRef(data); dataRef.current = data;
  const cloud = useRef(null);
  const queue = useRef({});
  const dirty = useRef(new Set());
  const flushT = useRef(null);

  useEffect(() => {
    const { photos, ...rest } = data; // eslint-disable-line no-unused-vars
    if (!saveJSON(LS_KEY, rest)) setSync('full');
  }, [data.settings, data.sessions, data.body, data.daily]); // eslint-disable-line react-hooks/exhaustive-deps
  // Load photos from IndexedDB, moving any old localStorage photos across. Until this finishes,
  // nothing is written or uploaded, so a half-loaded state can never delete photos.
  const photosReady = useRef(false);
  const photoMode = useRef('idb');
  const photoTouched = useRef(new Set());
  const photoSaved = useRef({});
  useEffect(() => {
    let dead = false;
    photoDB.all().then((stored) => {
      if (dead) return;
      setData((d) => {
        const merged = { ...d.photos };
        for (const [id, rec] of Object.entries(stored || {})) {
          if (photoTouched.current.has(id)) continue; // changed or deleted since the app opened
          const cur = merged[id];
          if (!cur || (rec.updatedAt || 0) > (cur.updatedAt || 0)) merged[id] = rec;
        }
        photoSaved.current = { ...(stored || {}) };
        return { ...d, photos: merged };
      });
      photosReady.current = true;
      try { navigator.storage?.persist?.(); } catch { /* optional */ }
      setTimeout(() => pushServer(), 0);
    }).catch(() => { photoMode.current = 'ls'; photosReady.current = true; });
    return () => { dead = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!photosReady.current) return;
    if (photoMode.current === 'ls') {
      if (!saveJSON(PH_KEY, data.photos)) showToast({ msg: 'Photo storage on this device is full. Delete some older photos.' });
      return;
    }
    const prev = photoSaved.current; const now = data.photos;
    const puts = Object.entries(now).filter(([id, v]) => prev[id] !== v);
    const dels = Object.keys(prev).filter((id) => !(id in now));
    if (!puts.length && !dels.length) return;
    photoSaved.current = now;
    photoDB.write(puts, dels).then(() => { try { localStorage.removeItem(PH_KEY); } catch { /* none */ } })
      .catch(() => { photoSaved.current = prev; showToast({ msg: "Couldn't save the photo on this phone. Storage may be full." }); });
  }, [data.photos]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── Own-server sync (Flask API) ── */
  const [acct, setAcctState] = useState(() => loadJSON(ACCT_KEY, null));
  const acctRef = useRef(acct); acctRef.current = acct;
  const setAcct = (a) => { acctRef.current = a; setAcctState(a); saveJSON(ACCT_KEY, a); };
  const pending = useRef(new Set(loadJSON(PEND_KEY, [])));
  const [pendingN, setPendingN] = useState(pending.current.size);
  const savePending = () => { saveJSON(PEND_KEY, [...pending.current]); setPendingN(pending.current.size); };
  const pushing = useRef(false);
  const [reauth, setReauth] = useState(null);
  const reauthRef = useRef(null);
  const kindOf = (key) => (key === 'settings' ? ['settings', 'main'] : key.split(':'));
  const keyOf = (kind, id) => (kind === 'settings' ? 'settings' : `${kind}:${id}`);

  const valueOf = (key) => {
    const d = dataRef.current;
    if (key === 'settings') return d.settings;
    const [c, id] = key.split(':');
    return d[BAGS[c]]?.[id] || null;
  };

  const apiFetch = async (path, opts = {}, acc = acctRef.current) => {
    const { blob, retried, ...fo } = opts;
    const isForm = typeof FormData !== 'undefined' && fo.body instanceof FormData;
    const init = (signal) => ({
      ...fo, ...(signal ? { signal } : {}),
      headers: { ...(isForm ? {} : { 'Content-Type': 'application/json' }), ...(acc.token ? { Authorization: 'Bearer ' + acc.token } : {}) },
    });
    // Two routes to the same server (see main.jsx): try the one that works, fall back to the other once.
    const mine = acc.url.replace(/\/+$/, '');
    const routes = window.REPLOG_ROUTES || [];
    const order = routes.includes(mine) ? [window.replogBase?.() || mine, ...routes].filter((b, i, a) => a.indexOf(b) === i) : [mine];
    let res, lastErr;
    for (let i = 0; i < order.length; i++) {
      const last = i === order.length - 1;
      const ac = !isForm && !last && typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ac ? setTimeout(() => ac.abort(), 12000) : null;
      try {
        res = await fetch(order[i] + path, init(ac?.signal));
        if (!last && [502, 503, 504].includes(res.status)) { res = null; continue; }
        if (order.length > 1) window.replogSetBest?.(order[i]);
        break;
      } catch (e) {
        lastErr = e; res = null;
        if (last) throw e;
      } finally { if (timer) clearTimeout(timer); }
    }
    if (!res) throw lastErr || new Error("Can't reach the server");
    if (blob && res.ok) return res.blob();
    const body = await res.json().catch(() => ({}));
    if (res.status === 401 && acc.token) { setAcct({ ...acc, token: null }); throw Object.assign(new Error(body.error || 'Signed out'), { auth: true }); }
    // Dangerous owner actions: ask for the code again, then retry once.
    if (res.status === 403 && body.reauth && !retried) { await askReauth(body.method); return apiFetch(path, { ...opts, retried: true }, acc); }
    if (!res.ok) throw Object.assign(new Error(body.error || `Server error ${res.status}`), { status: res.status, otp: !!body.otp_required, need2fa: !!body.need_2fa });
    return body;
  };
  const askReauth = (method) => new Promise((resolve, reject) => { reauthRef.current = { resolve, reject }; setReauth({ method: method || 'otp', val: '', err: '', busy: false }); });
  const submitReauth = async () => {
    setReauth((r) => ({ ...r, busy: true, err: '' }));
    try {
      await apiFetch('/api/reauth', { method: 'POST', body: JSON.stringify(reauth.method === 'otp' ? { otp: reauth.val } : { password: reauth.val }), retried: true });
      setReauth(null); reauthRef.current?.resolve(); reauthRef.current = null;
    } catch (e) { setReauth((r) => (r ? { ...r, busy: false, err: e.message } : r)); }
  };
  const cancelReauth = () => { setReauth(null); reauthRef.current?.reject(new Error('Cancelled: nothing was changed')); reauthRef.current = null; };

  const applyServer = (docs) => {
    if (!docs.length) return;
    setData((d) => {
      const out = { ...d, sessions: { ...d.sessions }, body: { ...d.body }, daily: { ...d.daily }, photos: { ...d.photos } };
      let changed = false;
      for (const doc of docs) {
        if (doc.kind === 'settings') {
          if (!doc.deleted && doc.data && (doc.updatedAt || 0) > (out.settings.updatedAt || 0)) { out.settings = { ...DEFAULT_SETTINGS, ...doc.data }; changed = true; }
          continue;
        }
        const bag = out[BAGS[doc.kind]];
        if (!bag) continue;
        if (pending.current.has(keyOf(doc.kind, doc.id))) {
          const loc = bag[doc.id];
          if (loc && (loc.updatedAt || 0) >= (doc.updatedAt || 0)) continue;
        }
        const loc = bag[doc.id];
        if (doc.deleted) { if (loc && (loc.updatedAt || 0) <= doc.updatedAt) { delete bag[doc.id]; changed = true; } }
        else if (doc.data && (!loc || (doc.updatedAt || 0) > (loc.updatedAt || 0))) { bag[doc.id] = doc.data; changed = true; }
      }
      return changed ? out : d;
    });
  };

  const pushServer = async () => {
    const acc = acctRef.current;
    if (!acc?.token || pushing.current || !pending.current.size || !photosReady.current) return;
    pushing.current = true;
    const keys = [...pending.current];
    const sent = {};
    const ops = keys.map((k) => {
      const v = valueOf(k); const [kind, id] = kindOf(k);
      sent[k] = v ? v.updatedAt || 0 : null;
      return v ? { kind, id, data: clone(v), updatedAt: v.updatedAt || Date.now(), deleted: false } : { kind, id, updatedAt: Date.now(), deleted: true };
    });
    // Core data first, then daily logs and photos, in chunks the server accepts.
    const groups = [ops.filter((o) => CORE_KINDS.includes(o.kind)), ops.filter((o) => !CORE_KINDS.includes(o.kind))];
    let failed = false, authFail = false, quota = false;
    setSync('serverBusy');
    for (const g of groups) {
      for (const chunk of chunkOps(g)) {
        try {
          await apiFetch('/api/batch', { method: 'POST', body: JSON.stringify({ ops: chunk }) });
          for (const o of chunk) {
            const k = keyOf(o.kind, o.id); const v = valueOf(k);
            // Only clear if nothing changed while uploading.
            if ((v ? v.updatedAt || 0 : null) === sent[k]) pending.current.delete(k);
          }
        } catch (e) { failed = true; if (e.auth) authFail = true; if (e.status === 507) quota = true; break; }
      }
      if (authFail) break;
    }
    savePending();
    pushing.current = false;
    setSync(authFail ? 'local' : quota ? 'serverFull' : failed ? 'serverOff' : 'server');
    if (!failed && pending.current.size) setTimeout(pushServer, 300);
  };

  const pullServer = async (full = false) => {
    const acc = acctRef.current;
    if (!acc?.token) return null;
    try {
      const res = await apiFetch(`/api/sync?since=${full ? 0 : acc.since || 0}`);
      applyServer(res.docs);
      setAcct({ ...acctRef.current, since: res.cursor, lastSync: Date.now() });
      setSync(pending.current.size ? 'serverOff' : 'server');
      return res;
    } catch (e) { setSync(e.auth ? 'local' : 'serverOff'); return null; }
  };

  const syncNow = async () => { await pushServer(); await pullServer(); };

  // Your own 3D body lives in your account too, so every device you sign in on gets it.
  useEffect(() => {
    if (!acct?.token) return undefined;
    let dead = false;
    (async () => {
      try {
        const { updatedAt } = await apiFetch('/api/mybody?info=1');
        const have = +(localStorage.getItem('gymlog.mybodyAt') || 0);
        const m = await import('./form3d/index.js');
        if (!updatedAt) { if (have) { await m.clearMyBody(); localStorage.removeItem('gymlog.mybodyAt'); window.dispatchEvent(new Event('replog-mybody')); } return; }
        if (updatedAt <= have && await m.hasMyBody()) return;
        const b = await apiFetch('/api/mybody', { blob: true });
        await m.saveMyBody(await b.arrayBuffer());
        localStorage.setItem('gymlog.mybodyAt', String(updatedAt));
        if (dead) return;
        window.dispatchEvent(new Event('replog-mybody'));
        if (!have) setDevice({ demoSex: 'me' });
      } catch { /* offline or old server: try again next launch */ }
    })();
    return () => { dead = true; };
  }, [acct?.token]); // eslint-disable-line react-hooks/exhaustive-deps

  const allKeys = (d) => [
    ...(d.settings.updatedAt ? ['settings'] : []),
    ...Object.entries(BAGS).flatMap(([c, bag]) => Object.keys(d[bag] || {}).map((id) => `${c}:${id}`)),
  ];

  const signIn = async (url, username, password, create, invite = '', otp = '') => {
    const base = { url: url.trim().replace(/\/+$/, ''), token: null, username: '', since: 0 };
    const r = await apiFetch(create ? '/api/register' : '/api/login', { method: 'POST', body: JSON.stringify({ username, password, ...(create && invite ? { invite } : {}), ...(otp ? { otp } : {}) }) }, base);
    // A different person on this device starts from an empty log, so nobody's data mixes into another account.
    const prev = acctRef.current?.username;
    const hasLocal = Object.keys(dataRef.current.sessions).length || Object.keys(dataRef.current.body).length || dataRef.current.settings.updatedAt;
    if ((prev && prev.toLowerCase() !== r.username.toLowerCase()) || (create && hasLocal && prev)) {
      const fresh = { settings: { ...DEFAULT_SETTINGS }, sessions: {}, body: {}, daily: {}, photos: {} };
      dataRef.current = fresh; setData(fresh); pending.current.clear(); savePending();
    }
    const acc = { ...base, token: r.token, username: r.username, owner: !!r.owner, mustChange: !!r.must_change };
    const res = await apiFetch('/api/sync?since=0', {}, acc);
    const server = {}; res.docs.forEach((x) => { server[keyOf(x.kind, x.id)] = x.updatedAt || 0; });
    for (const k of allKeys(dataRef.current)) { const v = valueOf(k); if (v && (!(k in server) || (v.updatedAt || 0) > server[k])) pending.current.add(k); }
    savePending();
    applyServer(res.docs);
    setAcct({ ...acc, since: res.cursor, lastSync: Date.now() });
    if (create) setInviteCode('');
    await pushServer();
    setSync(pending.current.size ? 'serverOff' : 'server');
  };

  const signOut = async () => {
    const acc = acctRef.current;
    if (acc?.token) { try { await apiFetch('/api/logout', { method: 'POST' }); } catch { /* already signed out */ } }
    setAcct(acc ? { url: acc.url, token: null, username: acc.username, since: 0 } : null);
    setSync('local');
  };

  const deleteAccount = async (password, otp) => {
    await apiFetch('/api/account/delete', { method: 'POST', body: JSON.stringify({ password, ...(otp ? { otp } : {}) }) });
    // Wipe this device too, so the deleted account's log doesn't stay behind or sync into the next sign-in.
    const fresh = { settings: { ...DEFAULT_SETTINGS }, sessions: {}, body: {}, daily: {}, photos: {} };
    dataRef.current = fresh; setData(fresh); pending.current.clear(); savePending();
    const acc = acctRef.current;
    setAcct(acc ? { url: acc.url, token: null, username: '', since: 0 } : null);
    setSync('local');
    showToast({ msg: 'Account deleted' });
  };

  const changePassword = async (oldPw, newPw) => {
    const r = await apiFetch('/api/password', { method: 'POST', body: JSON.stringify({ password: oldPw, new_password: newPw }) });
    setAcct({ ...acctRef.current, token: r.token, mustChange: false });
  };

  // Sync on open, when the app comes back to the foreground, when the network returns, and every minute.
  useEffect(() => {
    if (inClaude() || !acct?.token) return undefined;
    syncNow();
    apiFetch('/api/me').then((m) => { const a = acctRef.current; if (a?.token && (!!m.owner !== !!a.owner || !!m.must_change !== !!a.mustChange || !!m.totp_on !== !!a.totpOn)) setAcct({ ...a, owner: !!m.owner, mustChange: !!m.must_change, totpOn: !!m.totp_on }); }).catch(() => {});
    const onVis = () => { if (document.visibilityState === 'visible') syncNow(); };
    const onOnline = () => syncNow();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', onOnline);
    const id = setInterval(() => { if (document.visibilityState === 'visible') syncNow(); }, 60000);
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('online', onOnline); clearInterval(id); };
  }, [acct?.token]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── Claude artifact storage (when the page runs inside Claude) ── */
  const CLOUD_COLL = { s: 'sessions', b: 'body', d: 'daily' }; // photos stay on the device there
  const pathOf = (key) => {
    const b = cloud.current.base;
    if (key === 'settings') return b;
    const [c, id] = key.split(':');
    return `${b}/${CLOUD_COLL[c]}/${id}`;
  };
  const write = (key) => {
    const c = cloud.current; if (!c) return;
    if (key !== 'settings' && !CLOUD_COLL[key.split(':')[0]]) return;
    const q = queue.current[key] || (queue.current[key] = { busy: false, again: false });
    if (q.busy) { q.again = true; return; }
    q.busy = true;
    (async () => {
      do {
        q.again = false;
        const val = valueOf(key);
        try {
          const ref = c.db.doc(pathOf(key));
          if (val == null) await ref.delete(); else await ref.set(clone(val));
          setSync('cloud');
        } catch (e) { setSync(e?.code === 'quota_exceeded' ? 'full' : 'error'); }
      } while (q.again);
      q.busy = false;
    })();
  };
  const mark = (key) => {
    dirty.current.add(key);
    if (acctRef.current?.token) { pending.current.add(key); savePending(); }
    clearTimeout(flushT.current);
    flushT.current = setTimeout(() => {
      const keys = [...dirty.current]; dirty.current.clear();
      keys.forEach(write);
      pushServer();
    }, 700);
  };

  useEffect(() => {
    let alive = true; const unsubs = []; let t;
    (async () => {
      const c = typeof window !== 'undefined' ? window.claude : null;
      if (!c || typeof c.use !== 'function') return;
      setSync('connecting');
      t = setTimeout(() => { if (alive) setSync((s) => (s === 'connecting' ? 'offline' : s)); }, 10000);
      let db = null, user = null, uid = null;
      try { [db, user] = await Promise.all([c.use('db'), c.use('user')]); } catch { /* unavailable */ }
      try { uid = user ? await user.id() : null; } catch { uid = null; }
      if (!alive) return;
      if (!db || !uid) { clearTimeout(t); setSync('local'); return; }
      const base = `data/users/${uid}/settings`;
      cloud.current = { db, base };
      const got = { c: false, s: false, b: false, d: false };
      const ready = () => { if (Object.values(got).every(Boolean)) { clearTimeout(t); setSync('cloud'); } };
      const onErr = () => { clearTimeout(t); setSync('error'); };

      unsubs.push(db.doc(base).onSnapshot((snap) => {
        const r = snap.exists ? snap.data() : null;
        if (r) setData((d) => ((r.updatedAt || 0) > (d.settings.updatedAt || 0) ? { ...d, settings: { ...DEFAULT_SETTINGS, ...clone(r) } } : d));
        if (!snap.metadata.fromCache && !got.c) {
          got.c = true;
          if ((dataRef.current.settings.updatedAt || 0) > (r?.updatedAt || 0)) write('settings');
          ready();
        }
      }, onErr));

      const coll = (prefix) => {
        const name = BAGS[prefix];
        return db.collection(`${base}/${CLOUD_COLL[prefix]}`).onSnapshot((qs) => {
          const changes = qs.docChanges();
          setData((d) => {
            const m = { ...d[name] }; let ch = false;
            for (const c2 of changes) {
              const id = c2.doc.id; const r = c2.doc.data();
              if (c2.type === 'removed') {
                if (m[id] && (m[id].updatedAt || 0) <= (r?.updatedAt || 0)) { delete m[id]; ch = true; }
              } else if (r && (!m[id] || (r.updatedAt || 0) > (m[id].updatedAt || 0))) { m[id] = clone(r); ch = true; }
            }
            return ch ? { ...d, [name]: m } : d;
          });
          if (!qs.metadata.fromCache && !got[prefix]) {
            got[prefix] = true;
            const remote = {}; qs.docs.forEach((x) => { remote[x.id] = x.data()?.updatedAt || 0; });
            for (const [id, doc] of Object.entries(dataRef.current[name] || {})) {
              if (!(id in remote) || (doc.updatedAt || 0) > remote[id]) write(`${prefix}:${id}`);
            }
            ready();
          }
        }, onErr);
      };
      unsubs.push(coll('s'), coll('b'), coll('d'));
    })();
    return () => { alive = false; clearTimeout(t); unsubs.forEach((u) => u()); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const index = useMemo(() => buildIndex(data.sessions), [data.sessions]);
  SETTINGS_NOW = data.settings;
  const earned = useMemo(() => badgesFor(data, index).filter((b) => b.done), [data, index]);

  const setSettings = (fn) => {
    setData((d) => { const st = clone(d.settings); fn(st); st.updatedAt = Date.now(); return { ...d, settings: st }; });
    mark('settings');
  };
  // New badge toast. Seen badges are kept per device and account; the first run after sign-in records them quietly.
  const earnedKey = earned.map((b) => b.id).join();
  const badgesReady = !acct?.token || sync === 'server' || sync === 'serverOff';
  useEffect(() => {
    if (!badgesReady) return;
    const key = 'gymlog.badges.' + (acct?.username || 'local');
    const seen = loadJSON(key, null);
    const ids = earned.map((b) => b.id);
    if (!seen) { saveJSON(key, ids); return; }
    const fresh = earned.filter((b) => !seen.includes(b.id));
    if (!fresh.length) return;
    saveJSON(key, [...new Set([...seen, ...ids])]);
    showToast({ msg: `🏅 New badge: ${fresh[0].name}${fresh.length > 1 ? ` and ${fresh.length - 1} more` : ''}` });
  }, [earnedKey, badgesReady]); // eslint-disable-line react-hooks/exhaustive-deps
  const updateSession = (date, fn, replace = false, day) => {
    const needStart = !dataRef.current.settings.startDate;
    setData((d) => {
      const cur = d.sessions[date] && !replace ? clone(d.sessions[date]) : newSession(date, d.settings, day || dayOf(date));
      const next = replace ? fn() : fn(cur);
      next.updatedAt = Date.now();
      const out = { ...d, sessions: { ...d.sessions, [date]: next } };
      if (needStart && !d.settings.startDate) out.settings = { ...d.settings, startDate: date, updatedAt: Date.now() };
      return out;
    });
    mark('s:' + date);
    if (needStart) mark('settings');
  };
  const putDoc = (prefix, id, rec) => {
    const bag = BAGS[prefix];
    setData((d) => ({ ...d, [bag]: { ...d[bag], [id]: { ...rec, updatedAt: Date.now() } } }));
    mark(`${prefix}:${id}`);
  };
  const dropDoc = (prefix, id) => {
    const bag = BAGS[prefix];
    setData((d) => { const m = { ...d[bag] }; delete m[id]; return { ...d, [bag]: m }; });
    mark(`${prefix}:${id}`);
  };
  const deleteSession = (date) => dropDoc('s', date);
  const saveBody = (date, rec) => putDoc('b', date, rec);
  const deleteBody = (date) => dropDoc('b', date);
  const saveDaily = (date, rec) => putDoc('d', date, rec);
  const savePhoto = (id, rec) => { photoTouched.current.add(id); putDoc('p', id, rec); };
  const deletePhoto = (id) => { photoTouched.current.add(id); dropDoc('p', id); };

  const exportAll = () => JSON.stringify({ app: 'gymlog', v: 2, ...dataRef.current });
  const importAll = (obj) => {
    if (!obj || typeof obj !== 'object' || obj.app !== 'gymlog') throw new Error('bad');
    // Only plain records with safe ids: a doctored backup can't overwrite object internals or crash the app.
    const okId = (id) => /^[A-Za-z0-9_.:-]{1,40}$/.test(id) && !['__proto__', 'constructor', 'prototype'].includes(id);
    const okVal = (v) => v && typeof v === 'object' && !Array.isArray(v);
    for (const bag of Object.values(BAGS)) {
      const src = obj[bag];
      obj[bag] = Object.fromEntries(Object.entries(src && typeof src === 'object' ? src : {}).filter(([id, v]) => okId(id) && okVal(v)));
    }
    if (obj.settings && okVal(obj.settings)) {
      // Sharing choices never come from a file: keep what this account already has.
      const { buddy, ...rest } = obj.settings; // eslint-disable-line no-unused-vars
      obj.settings = JSON.parse(JSON.stringify(rest), (k, v) => (k === '__proto__' || k === 'constructor' ? undefined : v));
      if (dataRef.current.settings.buddy) obj.settings.buddy = dataRef.current.settings.buddy;
    } else delete obj.settings;
    const keys = [];
    setData((d) => {
      const out = { ...d };
      for (const [c, bag] of Object.entries(BAGS)) {
        out[bag] = { ...d[bag] };
        for (const [id, v] of Object.entries(obj[bag] || {})) if (!out[bag][id] || (v.updatedAt || 0) > (out[bag][id].updatedAt || 0)) { out[bag][id] = v; keys.push(`${c}:${id}`); }
      }
      if (obj.settings && (obj.settings.updatedAt || 0) > (d.settings.updatedAt || 0)) { out.settings = { ...DEFAULT_SETTINGS, ...obj.settings }; keys.push('settings'); }
      return out;
    });
    setTimeout(() => keys.forEach(mark), 0);
    return Object.values(BAGS).reduce((a, bag) => a + Object.keys(obj[bag] || {}).length, 0);
  };

  const startRest = (sec, label) => setTimer({ end: Date.now() + sec * 1000, total: sec, buzzed: false, label });

  const needsSetup = !inClaude() && !!acct?.token && !data.settings.setupDone && !data.settings.updatedAt && !Object.keys(data.sessions).length && !device.setupSkipped;
  const finishSetup = (f) => {
    const tpl = TEMPLATES.find((t) => t.id === f.plan) || TEMPLATES[0];
    const w = num(f.weight);
    setSettings((st) => {
      Object.assign(st, {
        setupDone: true, name: f.name.trim(), height: num(f.height), goal: f.goal, plan: clone(tpl.plan), activeProgram: tpl.name, programs: [],
        phase: 'build', startDate: today(), kcal: f.kcal, protein: f.protein, trackPain: f.pain, priority: f.vtaper ? ['Lats', 'Side delts'] : [],
        targetWeight: num(f.target) || w, targetWaist: Math.round(num(f.height) * 0.47), apiRenewed: today(), noteBy: {}, restBy: {}, muscleBy: {}, uniBy: {},
      });
    });
    saveBody(today(), { date: today(), weight: w });
    showToast({ msg: `All set${f.name.trim() ? `, ${f.name.trim()}` : ''}. Your first workout is on the Workout tab.` });
    goTab('today');
  };

  const TABS = [['today', 'Workout'], ['progress', 'Progress'], ['body', 'Body'], ['lib', 'Library'], ['plan', 'Plan']];
  const navKey = tab === 'daily' ? 'body' : tab === 'history' ? 'progress' : tab;
  const nSessions = Object.keys(data.sessions).length;
  const backupDue = sync !== 'cloud' && !acct?.token && nSessions >= 3 && (!lastBackup || Date.now() - lastBackup > 7 * 864e5);
  const markBackup = () => { const t = Date.now(); setLastBackup(t); try { localStorage.setItem(BK_KEY, String(t)); } catch { /* ignore */ } };
  const goTab = (k, f = null) => { setTab(k); setFocus(f); window.scrollTo(0, 0); };
  // After an update, show what changed once. Brand-new users skip it: everything is new to them.
  useEffect(() => {
    if (inClaude() || device.seenVer >= APP_VER) return;
    const since = device.seenVer ?? (nSessions > 0 ? 30 : APP_VER);
    setDevice({ seenVer: APP_VER, ...(since >= APP_VER ? { tips: { ...(device.tips || {}) } } : {}) });
    if (since < APP_VER) setWnew(since);
  }, [nSessions > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reminders shown at the top of the Workout tab.
  const s = data.settings;
  const lastWaistDate = Object.values(data.body).filter((e) => num(e.waist) != null).map((e) => e.date).sort().pop();
  const checkinDue = nSessions >= 2 && (!lastWaistDate || daysBetween(lastWaistDate, today()) >= 7);
  const renewIn = s.apiRenewed ? 90 - daysBetween(s.apiRenewed, today()) : null;
  const banners = (
    <>
      {acct?.token && !inClaude() && renewIn != null && renewIn <= 10 && (
        <div className="banner warnb">
          <span>{renewIn > 0 ? `Your API pauses in about ${renewIn} days.` : 'Your API may have paused.'} On PythonAnywhere open Web and press <b>Run until 3 months from today</b>.</span>
          <div className="row"><button className="btn sm" onClick={() => setSettings((st) => { st.apiRenewed = today(); })}>Done, renewed</button></div>
        </div>
      )}
      {checkinDue && (
        <button className="nudge" onClick={() => goTab('body')}>Weekly check-in: log your waist and weight →</button>
      )}
      {backupDue && <button className="nudge" onClick={() => { jumpPlan('app'); goTab('plan'); setTimeout(() => document.getElementById('backup')?.scrollIntoView(), 50); }}>Your log only lives in this browser. Download a backup →</button>}
    </>
  );

  const syncCls = !online ? 'offline' : sync === 'server' ? 'cloud' : sync === 'serverOff' ? 'offline' : sync === 'serverBusy' ? 'connecting' : sync;
  const syncTxt = !online ? `Offline${pendingN ? ` · ${pendingN} to sync` : ' · saved here'}`
    : sync === 'server' && acct?.username ? `Synced · ${acct.username}`
      : sync === 'serverOff' && pendingN ? `${pendingN} waiting to sync` : SYNC_TEXT[sync];

  if (!inClaude() && !acct?.token) return <LoginScreen key={inviteCode || "x"} signIn={signIn} device={device} invite={inviteCode} />;

  return (
    <div className={'app' + (timer ? ' has-rest' : '')}>
      <div className="topbar">
        <span className="brand">REP<b>LOG</b></span>
        <button className={'sync ' + syncCls} onClick={() => acct?.token && syncNow()} aria-label={`Sync status: ${syncTxt}`}><i />{syncTxt}</button>
      </div>
      {!online && !offHide && (
        <div className="banner off" role="status">
          <span><b>No signal.</b> Keep logging: everything saves on this phone{acct?.token ? ' and syncs when you\'re back online' : ''}. 3D demos still work.</span>
          <button className="icon" onClick={() => setOffHide(true)} aria-label="Hide offline notice">×</button>
        </div>
      )}
      {reauth && (
        <div className="modal" onClick={(e) => e.target === e.currentTarget && cancelReauth()}>
          <form className="sheet reauth" role="dialog" aria-modal="true" aria-label="Confirm it's you" onSubmit={(e) => { e.preventDefault(); if (reauth.val && !reauth.busy) submitReauth(); }}>
            <h2 className="sh">Confirm it's you</h2>
            <p className="fine">{reauth.method === 'otp' ? 'This owner action changes or copies everyone\'s data. Enter the 6-digit code from your authenticator app (or a recovery code).' : 'Enter your password to continue.'} You won't be asked again on this device for 5 minutes.</p>
            <label className="fld2"><span>{reauth.method === 'otp' ? 'Code' : 'Password'}</span><div><input autoFocus type={reauth.method === 'otp' ? 'text' : 'password'} inputMode={reauth.method === 'otp' ? 'numeric' : undefined} autoComplete={reauth.method === 'otp' ? 'one-time-code' : 'current-password'} value={reauth.val} onChange={(e) => setReauth({ ...reauth, val: e.target.value, err: '' })} /></div></label>
            {reauth.err && <p className="fine err">{reauth.err}</p>}
            <div className="row"><button className="btn" type="submit" disabled={!reauth.val || reauth.busy}>{reauth.busy ? 'Checking…' : 'Confirm'}</button><button className="btn ghost" type="button" onClick={cancelReauth}>Cancel</button></div>
          </form>
        </div>
      )}
      {wnew != null && <WhatsNew since={wnew} owner={!!acct?.owner} onClose={() => setWnew(null)} onGo={([t, sec]) => { setWnew(null); if (sec) jumpPlan(sec); goTab(t); }} />}
      {updateReady && (
        <div className="banner upd">
          <span>A new version of Rep Log is ready.</span>
          <button className="btn sm" onClick={() => { window.__replogUpdating = true; const w = window.__replogWaiting; if (w) w.postMessage({ type: 'skip' }); else location.reload(); }}>Update now</button>
        </div>
      )}
      <main key={tab} className="tabpage">
      {wnew == null && <TabTip tab={tab} device={device} setDevice={setDevice} />}
      {tab === 'today' && <Today data={data} index={index} saveDaily={saveDaily} date={date} setDate={setDate} updateSession={updateSession} deleteSession={deleteSession} startRest={startRest} stopRest={() => setTimer(null)} setAsk={setAsk} setSettings={setSettings} showToast={showToast} banners={banners} device={device} resting={!!timer} />}
      {(tab === 'daily' || tab === 'body') && (
        <div className="hub">
          <h1 className="ttl">{tx('Body')}</h1>
          <div className="subnav" role="tablist" aria-label="Body sections">
            {[['body', 'Measurements'], ['daily', 'Daily log']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => { setDevice({ bodySub: k }); goTab(k); }}>{tx(l)}</button>)}
          </div>
        </div>
      )}
      {tab === 'daily' && <Daily data={data} saveDaily={saveDaily} saveBody={saveBody} showToast={showToast} focus={focus} setSettings={setSettings} />}
      {(tab === 'progress' || tab === 'history') && <Progress key={tab} start={tab === 'history' ? 'history' : 'overview'} history={<History data={data} openDate={(d) => { setDate(d); goTab('today'); }} />} data={data} index={index} setSettings={setSettings} saveDaily={saveDaily} buddy={!inClaude() && acct?.token ? { api: apiFetch, setSettings, syncNow } : null} />}
      {tab === 'body' && <Body data={data} saveBody={saveBody} deleteBody={deleteBody} setAsk={setAsk} showToast={showToast} savePhoto={savePhoto} deletePhoto={deletePhoto} setSettings={setSettings} device={device} updateSession={updateSession} />}
      {tab === 'lib' && <LibraryBrowser page />}
      {tab === 'plan' && <Plan data={data} setSettings={setSettings} exportAll={exportAll} importAll={importAll} setAsk={setAsk} markBackup={markBackup} device={device} setDevice={setDevice} showToast={showToast} account={{ acct, signIn, signOut, syncNow, sync, pendingCount: pendingN, changePassword, deleteAccount, api: apiFetch, invite: inviteCode, setAcct }} />}
      </main>
      <RestTimer timer={timer} setTimer={setTimer} device={device} />
      <Toast toast={toast} onClose={closeToast} />
      <nav className="tabs" aria-label="Sections">
        {TABS.map(([k, l]) => (
          <button key={k} className={navKey === k ? 'on' : ''} aria-current={navKey === k ? 'page' : undefined} onClick={() => goTab(k === 'body' && navKey !== 'body' ? (device.bodySub || 'body') : k === 'progress' && navKey !== 'progress' ? 'progress' : k)}>
            <Icon name={k} /><span>{tx(l)}</span>
          </button>
        ))}
      </nav>
      <Confirm ask={ask} onClose={() => setAsk(null)} />
      {!inClaude() && acct?.token && acct.mustChange && <NewPasswordSheet username={acct.username} changePassword={changePassword} signOut={signOut} />}
      {needsSetup && !acct?.mustChange && <SetupSheet onDone={finishSetup} onSkip={() => setDevice({ setupSkipped: true })} />}
    </div>
  );
}
