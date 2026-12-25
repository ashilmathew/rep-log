// Exercise name → 3D animation. Kept free of three.js so the app can check it without loading the 3D engine.
import { ENC_DEMO } from './encdemo.js';
// Exercise name → animation and variant. First match wins, so specific names come first.
const MAP = [
  // exercises that used to share another demo
  [/kneeling single-arm pulldown/, 'kneelpd'],
  [/assisted pull-?up/, 'assistpull'],
  [/neutral-grip pull-?up/, 'neutralpull'],
  [/\bchin-?up/, 'chinup'],
  [/pull-?up/, 'pullup'],
  [/smith squat/, 'smithsquat'],
  [/belt squat/, 'beltsquat'],
  [/pendulum squat/, 'pendsquat'],
  [/pause squat/, 'pausesquat'],
  [/hack squat/, 'hack'],
  [/squat jump|jump squat/, 'jumpsquat'],
  [/step-?up/, 'stepup'],
  [/walking lunge/, 'lunge', { walk: 1 }],
  [/reverse lunge/, 'lunge', { reverse: 1 }],
  [/curtsy/, 'lunge', { curtsy: 1 }],
  [/single-arm dumbbell row/, 'dbrow'],
  [/seal row/, 'sealrow'],
  [/rear delt row/, 'reardeltrow'],
  [/chest-supported t-bar/, 'tbarcs'],
  [/cycling|bike/, 'bike'],
  [/elliptical/, 'ellip'],
  [/stair/, 'stairs'],
  [/incline walk/, 'inclinewalk'],
  [/ez-bar curl/, 'ezcurl'],
  [/drag curl/, 'dragcurl'],
  [/bayesian/, 'bayescurl'],
  [/single-arm cable curl/, 'onecablecurl'],
  [/rope hammer/, 'ropehammer'],
  [/incline dumbbell curl/, 'inclinecurl'],
  [/zottman/, 'zottman'],
  [/behind-the-back cable lateral/, 'behindlat'],
  [/lean-away cable lateral/, 'leanlat'],
  [/cable y-raise/, 'yraise'],
  [/face pull/, 'facepull'],
  [/dumbbell rear delt fly/, 'dbrearfly'],
  [/cable rear delt fly/, 'cablerearfly'],
  [/seated calf/, 'seatcalf'],
  [/leg press calf/, 'lpcalf'],
  [/donkey calf/, 'donkeycalf'],
  [/hip thrust machine/, 'machinethrust'],
  [/smith hip thrust/, 'smiththrust'],
  [/glute bridge \/ hip thrust/, 'benchthrust'],
  [/rowing machine/, 'erg'],
  [/machine high row/, 'highrow'],
  [/^machine row/, 'machinerow'],
  [/arnold/, 'arnold'],
  [/seated barbell overhead/, 'bbpress'],
  [/landmine press/, 'landmine'],
  [/pendlay/, 'pendlay'],
  [/t-bar row \(standing\)/, 'tbarrow'],
  [/reverse pec/, 'revfly'],
  [/pec deck/, 'pecdeck'],
  [/cable crossover/, 'crossover'],
  [/cable shrug/, 'cableshrug'],
  [/machine shrug/, 'machineshrug'],
  [/concentration/, 'conc'],
  [/machine biceps/, 'machinecurl'],
  [/skull/, 'skull'],
  [/french press/, 'frenchpress'],
  [/machine pullover/, 'machinepullover'],
  [/dumbbell pullover/, 'pullover'],
  [/suitcase carry/, 'carry'],
  [/plate pinch/, 'pinch'],
  [/lying leg curl/, 'lyingcurl'],
  [/nordic/, 'nordic'],
  [/smith flat bench/, 'smithbench'],
  [/smith incline/, 'smithincline'],
  [/jm press/, 'jmpress'],
  [/incline machine press/, 'inclinechest'],
  [/machine dip/, 'machinedip'],
  [/machine lateral/, 'machinelat'],
  [/weighted dip/, 'weighteddip'],
  [/side-lying lateral/, 'sidelat'],
  // gym additions (specific names first)
  [/incline dumbbell fly/, 'dbfly', { incline: 1 }],
  [/dumbbell fly/, 'dbfly'],
  [/sissy/, 'sissy'],
  [/back extension|hyperextension/, 'backext'],
  [/glute-ham/, 'ghr'],
  [/tibialis/, 'tib'],
  [/ab wheel|rollout/, 'abwheel'],
  [/woodchop/, 'chop'],
  [/reverse crunch/, 'revcrunch'],
  [/decline crunch/, 'declcrunch'],
  [/russian twist/, 'twist'],
  [/lateral lunge|bicycle crunch|svend/, null],
  [/upright row/, 'uprow', { cable: 1 }],
  [/cable y-raise/, 'lateral', { cable: 1 }],
  [/cable triceps kickback|cable kickback \(triceps\)/, 'kickback', { cable: 1 }],
  [/triceps kickback/, 'kickback'],
  [/glute kickback/, 'glutekick'],
  [/hip adduction/, 'abduct', { add: 1 }],
  [/hip abduction/, 'abduct'],
  [/cable crunch/, 'crunch'],
  [/captain/, 'hang', { chair: 1 }],
  [/dead hang/, 'deadhang'],
  [/hanging leg raise|toes-to-bar/, 'hang', { straight: 1 }],
  [/hanging knee raise/, 'hang'],
  [/bench dip/, 'benchdip'],
  [/bar dip|weighted dip|^dips?\b/, 'dip'],
  [/rack pull/, 'rackpull'],
  [/single-leg rdl|single-leg romanian/, 'hinge', { one: 1 }],
  [/dumbbell romanian|dumbbell rdl/, 'hinge', { db: 1 }],
  [/romanian|\brdl\b|stiff-leg/, 'hinge'],
  [/good morning/, 'gmorning'],
  [/kettlebell swing/, 'swing'],
  [/pull-through/, 'pullthru'],
  [/sumo deadlift|trap-bar deadlift|^deadlift/, 'deadlift'],
  [/meadows/, 'meadows'],
  [/pendlay|barbell row|bent-over|t-bar row \(standing\)/, 'bbrow'],
  [/seal row|rear delt row/, 'csrow'],
  [/decline bench|decline press/, 'bench', { decline: 1 }],
  [/jm press/, 'bench', { close: 1 }],
  [/french press/, 'ohext'],
  [/drag curl/, 'curl', { grip: 'bar' }],
  [/back squat|smith squat|belt squat|pendulum squat|pause squat/, 'squat', { free: 1, bar: 1 }],
  [/front squat/, 'squat', { free: 1, frontbar: 1 }],
  [/plate pinch/, 'hold'],
  [/machine high row/, 'row'],
  [/hip flexor stretch/, 'hipflex'],
  [/hamstring stretch/, 'hamstr'],
  [/figure-4/, 'fig4'],
  [/knee-to-chest/, 'kneechest'],
  [/chest stretch/, 'doorchest'],
  [/cross-body/, 'crossbody'],
  [/triceps stretch/, 'tristretch'],
  [/quad stretch/, 'quadstr'],
  [/calf stretch/, 'calfstr'],
  [/jumping jack/, 'jack'],
  [/step jack/, 'jack', { step: 1 }],
  [/jump rope|skipping/, 'rope'],
  [/high knee march/, 'knees', { march: 1 }],
  [/high knee/, 'knees'],
  [/butt kick/, 'knees', { kick: 1 }],
  [/mountain climb/, 'climber'],
  [/skater/, 'skater'],
  [/shadow box/, 'box'],
  [/burpee/, 'burpee'],
  [/shoulder tap/, 'taps'],
  [/hollow/, 'hollow'],
  [/heel tap/, 'heeltap'],
  [/superman/, 'superman'],
  [/arm circle/, 'circles'],
  [/cat-cow/, 'catcow'],
  [/child.?s pose/, 'child'],
  [/open book/, 'openbook'],
  [/knee push/, 'pushup', { knees: 1 }],
  [/incline push|wall push/, 'pushup', { incline: 1 }],
  [/bodyweight squat|air squat|squat jump|jump squat/, 'squat', { free: 1 }],
  [/lean-away cable lateral|cable lateral/, 'lateral', { cable: 1 }],
  [/seated dumbbell lateral|machine lateral/, 'lateral', { seated: 1 }],
  [/front raise/, 'lateral', { front: 1 }],
  [/lateral raise/, 'lateral'],
  [/reverse pec|rear delt|face pull/, 'revfly'],
  [/pike push/, 'pike'],
  [/table triceps/, 'pushup', { table: 1, grip: 'diamond' }],
  [/diamond push/, 'pushup', { grip: 'diamond' }],
  [/wide push/, 'pushup', { grip: 'wide' }],
  [/decline push|archer push/, 'pushup', { decline: 1 }],
  [/push-?up/, 'pushup'],
  [/side plank/, 'sideplank'],
  [/plank/, 'plank'],
  [/single-arm overhead/, 'ohext', { one: 1 }],
  [/skull|overhead.*triceps/, 'ohext'],
  [/pushdown \(one arm\)|one-arm pushdown/, 'pushdown', { one: 1 }],
  [/rope pushdown/, 'pushdown', { rope: 1 }],
  [/pushdown|machine dip/, 'pushdown'],
  [/machine shoulder press/, 'press', { machine: 1 }],
  [/standing overhead press|landmine/, 'press', { standing: 1 }],
  [/shoulder press|arnold|overhead press/, 'press'],
  [/machine chest press|incline machine press/, 'chestpress'],
  [/close-grip bench/, 'bench', { close: 1 }],
  [/incline dumbbell press/, 'bench', { incline: 1, db: 1 }],
  [/incline.*(bench|press)|smith incline/, 'bench', { incline: 1 }],
  [/dumbbell press/, 'bench', { db: 1 }],
  [/bench press/, 'bench'],
  [/low-to-high/, 'fly', { dir: 'lh' }],
  [/high-to-low/, 'fly', { dir: 'hl' }],
  [/fly|pec deck/, 'fly', { dir: 'mid' }],
  [/straight[- ]arm|pullover/, 'sapd'],
  [/prone lat pulldown/, 'pronepd'],
  [/y-t raise/, 'proneyt'],
  [/single-arm cable pulldown/, 'pulldown', { one: 1 }],
  [/close-grip lat pulldown/, 'pulldown', { grip: 'close' }],
  [/wide-grip lat pulldown/, 'pulldown', { grip: 'wide' }],
  [/pulldown|pull-?up|\bchin-?up/, 'pulldown'],
  [/inverted row/, 'invrow'],
  [/chest-supported row|t-bar|barbell row|single-arm dumbbell row/, 'csrow'],
  [/archer row/, 'row', { one: 1, archer: 1 }],
  [/single-arm cable row/, 'row', { one: 1 }],
  [/row/, 'row'],
  [/mcgill|curl-up/, 'curlup'],
  [/chest-supported biceps|spider/, 'chestcurl'],
  [/doorframe/, 'doorcurl'],
  [/preacher|machine biceps|concentration/, 'preacher'],
  [/reverse wrist/, 'wrist', { rev: 1 }],
  [/wrist curl/, 'wrist'],
  [/sliding.*curl/, 'slidecurl'],
  [/single-leg curl/, 'legcurl', { one: 1 }],
  [/leg curl|lying curl|nordic/, 'legcurl'],
  [/reverse curl/, 'curl', { grip: 'reverse' }],
  [/hammer/, 'curl', { grip: 'hammer' }],
  [/cable curl/, 'curl', { grip: 'cable' }],
  [/ez-bar|barbell curl/, 'curl', { grip: 'bar' }],
  [/curl/, 'curl', { grip: 'supine' }],
  [/towel wring/, 'towel'],
  [/farmer|suitcase/, 'hold'],
  [/shrug/, 'shrug'],
  [/single-leg calf/, 'calf', { single: 1 }],
  [/calf/, 'calf'],
  [/leg press/, 'legpress'],
  [/wall sit/, 'wallsit'],
  [/single-leg extension/, 'legext', { one: 1 }],
  [/leg ext/, 'legext'],
  [/bulgarian/, 'split', { bss: 1 }],
  [/supported split/, 'split', { support: 1 }],
  [/split squat|lunge|step-?up/, 'split'],
  [/goblet/, 'squat', { goblet: 1 }],
  [/squat/, 'squat'],
  [/single-leg glute bridge|single-leg bridge/, 'bridge', { single: 1 }],
  [/hip thrust|glute bridge|bridge/, 'bridge'],
  [/dead bug/, 'deadbug'],
  [/bird dog/, 'birddog'],
  [/pallof/, 'pallof'],
  [/walk|cardio|cycling|elliptical|stair/, 'walk'],
];

// Which animation (and variant) shows an exercise; null when there is no 3D demo.
const SOLO_RE = /\b(single|one)[- ]arm\b|\(one arm\)|\bunilateral\b/;
const SOLO_SKIP = new Set(['dbrow', 'kneelpd', 'onecablecurl', 'meadows', 'getup', 'renegade', 'carry', 'beltsquat', 'legpress', 'legcurl', 'sealrow', 'bayescurl', 'sidebend', 'tristretch', 'swing']);
// Two-arm demos used for single-arm exercises get the solo flag, so only one arm works.
const solo = (n, m) => (m && m.id === 'bandpress' && SOLO_RE.test(n) ? { id: m.id, variant: { ...m.variant, one: 1 } } : m && SOLO_RE.test(n) && !m.variant.one && !SOLO_SKIP.has(m.id) ? { id: m.id, variant: { ...m.variant, solo: 1 } } : m);
const NEW_DEMO = {
  'short-foot drill': ['foot', {}], 'toe yoga': ['foot', { toeyoga: 1 }], 'ankle alphabet': ['foot', { alphabet: 1 }], 'band ankle inversion': ['foot', { inv: 1 }], 'band ankle eversion': ['foot', { ev: 1 }], 'towel scrunch': ['foot', { towel: 1 }],
  'tuck front lever': ['lever', { tuck: 1 }], 'front lever': ['lever', {}], 'back lever': ['lever', { back: 1 }], 'tuck planche': ['planche', { tuck: 1 }], 'planche progression': ['planche', {}], 'crow pose (trained)': ['crow', {}],
  'easy swimming': ['swim', {}], 'lap swimming': ['swim', {}], 'swim intervals': ['swim', {}], 'relaxed swimming': ['swim', {}],
  'wrist flexor stretch': ['wrist', {}], 'wrist extensor stretch': ['wrist', { ext: 1 }], 'tabletop wrist flexor stretch': ['wrist', { table: 1 }], 'prayer stretch': ['wrist', { prayer: 1 }], 'quadruped wrist rocks with gradual loading': ['wrist', { rocks: 1 }],
  'diaphragmatic breathing': ['breathe', {}], 'supine 90/90 breathing': ['breathe', { ninety: 1 }], 'box breathing (comfortable pace)': ['boxbreath', {}], 'relaxed crocodile breathing': ['breathe', { croc: 1 }], 'longer controlled exhalation practice': ['longexhale', {}],
  'calf rolling': ['roll', { calf: 1 }], 'quad rolling': ['roll', { quad: 1 }], 'glute rolling': ['roll', { glute: 1 }], 'thoracic rolling': ['roll', { thor: 1 }], 'lat rolling': ['roll', { lat: 1 }], 'adductor rolling': ['roll', { add: 1 }], 'gentle ball release on pec or glute (against wall)': ['roll', { ball: 1 }],
  'low-intensity technique practice': ['walk', {}],
};
function formFor0(n) {
  if (NEW_DEMO[n]) return { id: NEW_DEMO[n][0], variant: { ...NEW_DEMO[n][1] } };
  if (Object.prototype.hasOwnProperty.call(ENC_DEMO, n)) { const d = ENC_DEMO[n]; return d ? { id: d[0], variant: d[1] || {} } : null; }
  for (const [re, id, v] of MAP) if (re.test(n)) return id ? { id, variant: v || {} } : null;
  return null;
}
// Name words that change the equipment drawn, or make the arms take turns.
const NATIVE_KB = new Set(['swing', 'getup', 'clean', 'snatch', 'farmerwalk', 'thruster']);
const NATIVE_BAND = new Set(['pullapart', 'bandwalk', 'bandpress', 'clamshell', 'rotcuff', 'pallof', 'facepull']);
const DB_NATIVE = new Set(['ohext', 'uprow', 'sidebend', 'bench', 'hinge', 'thruster']);
const SEAT_NATIVE = new Set(['lateral']);
function equip(n, m) {
  if (!m) return m;
  const v = { ...m.variant };
  if (/\balternating\b/.test(n) && !v.one && !v.solo) v.alt = 1;
  let eq = null;
  if (/kettlebells?\b/.test(n)) { if (!NATIVE_KB.has(m.id) && !v.kb) eq = 'kb'; }
  else if (/\bbands?\b|\bbanded\b/.test(n)) { if (!NATIVE_BAND.has(m.id) && !v.band) eq = 'band'; }
  else if (/\bdowel\b/.test(n)) eq = 'dowel';
  else if (/\bplate\b/.test(n) && !/plate-loaded/.test(n)) eq = 'plate';
  else if (/dumbbells?\b/.test(n)) eq = 'db';
  else if (/\bbarbell\b|ez-bar/.test(n)) eq = 'bar';
  else if (/\bbodyweight\b|\bunloaded\b/.test(n)) eq = 'none';
  if (eq === 'db' && DB_NATIVE.has(m.id)) { v.db = 1; eq = null; }
  if (/\bseated\b|\bsitting\b/.test(n) && !/seated-supported/.test(n) && !SEAT_NATIVE.has(m.id)) v.sit = 1;
  if (/\barcher\b/.test(n) && (m.id === 'pushup' || m.id === 'pullup')) { delete v.decline; v.grip = 'wide'; }
  if (/\bseated\b/.test(n) && m.id === 'lateral') v.seated = 1;
  if (eq) { v.eq = eq; if (eq === 'kb' && /\bdouble\b|\btwo kettlebells\b/.test(n)) v.eq2 = 1; }
  return { id: m.id, variant: v };
}
// Two-leg demos used for single-leg exercises: one leg works, the other holds still (calf raises have their own one-leg pose).
const SOLO_LEG_RE = /\bsingle[- ]leg\b|\bone[- ]leg\b|\(one leg\)|\bunilateral\b/;
const LEG_SOLO = new Set(['legpress', 'beltsquat', 'slidecurl', 'backext', 'seatcalf', 'tib']);
const soloLegs = (n, m) => {
  if (!m || !SOLO_LEG_RE.test(n) || m.variant.one || m.variant.single || m.variant.soloLeg) return m;
  if (m.id === 'calf') return { id: m.id, variant: { ...m.variant, single: 1 } };
  return LEG_SOLO.has(m.id) ? { id: m.id, variant: { ...m.variant, soloLeg: 1 } } : m;
};
export function formFor(name) {
  const n = String(name || '').toLowerCase();
  return equip(n, soloLegs(n, solo(n, formFor0(n))));
}
