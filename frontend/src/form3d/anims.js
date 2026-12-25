// Exercise animations. Each pose(t, side, variant, clock) returns the figure's position at t (0 = start, 1 = other end).
import { V, D, lerp, lv, nrm, frame, ik, UA, FA, TH, SN, SP } from './rig.js';

const G = [1, -1];
const both = (fn) => G.map((g, i) => fn(g, i));
const lean = (deg) => V(0, Math.cos(deg * D), Math.sin(deg * D));
const up = (a = 'Lift', b = 'Lower slowly', c = 1, e = 2, p = 0.4, r = 0.5) => [[a, c, 0, 1], ['Pause', p, 1, 1], [b, e, 1, 0], ['Reset', r, 0, 0]];
const down = (a = 'Lower slowly', b = 'Push up', e = 2, c = 1, p = 0.3, r = 0.4) => [[a, e, 0, 1], ['Pause', p, 1, 1], [b, c, 1, 0], ['Reset', r, 0, 0]];
const HOLD = [['Hold, breathe', 2, 0, 1], ['Hold, breathe', 2, 1, 0]];
const stand = (deg = 0, y = 0.98, z = 0) => frame(V(0, y, z), lean(deg), V(0, 0, 1));
const feetStand = (w = 0.13, z = 0) => ({ feet: both((g) => V(g * w, 0.08, z)), kPole: both(() => V(0, 0, 1)), toe: both((g) => V(g * 0.15, 0, 1)) });
const hang = (F) => both((g, i) => F.sh[i].clone().add(V(g * 0.05, -0.53, 0.04)));
const onHip = (F, i) => F.at(G[i] * 0.2, 0.02, 0.04);
const dbs = (hands, axes) => hands.map((h, i) => ['db', h, axes[i] || axes[0]]);
function barbell(a, b, r = 0.2, len = 1.6) {
  const c = lv(a, b, 0.5), d = b.clone().sub(a).normalize();
  return [['bar', c.clone().addScaledVector(d, -len / 2), c.clone().addScaledVector(d, len / 2), 0.014],
    ['plate', c.clone().addScaledVector(d, -len * 0.39), d, r], ['plate', c.clone().addScaledVector(d, len * 0.39), d, r]];
}
const handleBar = (a, b, ext = 0.12) => { const d = b.clone().sub(a).normalize(); return ['bar', a.clone().addScaledVector(d, -ext), b.clone().addScaledVector(d, ext), 0.013]; };
const flatBench = (zc = -0.2, len = 1.1, y = 0.41) => [['box', V(0, y, zc), [0.3, 0.08, len]], ['box', V(0, y / 2, zc - len * 0.35), [0.05, y, 0.05], 0, 'steel'], ['box', V(0, y / 2, zc + len * 0.35), [0.05, y, 0.05], 0, 'steel']];
const seatBox = (y = 0.46, z = 0, d = 0.44) => [['box', V(0, y, z), [0.42, 0.08, d]], ['box', V(0, y / 2, z), [0.06, y, 0.06], 0, 'steel']];
const backPad = (z, y, deg, h = 0.8) => ['box', V(0, y, z), [0.36, h, 0.07], -deg * D];
const pulley = (p) => ['ball', p, 0.05];
const column = (x, z, h = 2.3) => ['box', V(x, h / 2, z), [0.12, h, 0.12], 0, 'dark'];
const floorHands = (F, w, zOff = 0) => both((g, i) => V(g * w, 0.045, F.sh[i].z + zOff));
const seated = (y = 0.6, z = 0, deg = 0) => frame(V(0, y, z), lean(deg), V(0, 0, 1));
const feetSeated = (z = 0.46, w = 0.2) => ({ feet: both((g) => V(g * w, 0.08, z)), kPole: both((g) => V(g * 0.2, 0.3, 1)), toe: both((g) => V(g * 0.15, 0, 1)) });

// Arm hanging from the shoulder with the elbow fixed: forearm angle p (0 = straight down) in the sagittal plane.
const curlHand = (F, i, p, out = 0.02) => F.sh[i].clone().addScaledVector(F.r, G[i] * out).addScaledVector(F.s, -UA).addScaledVector(F.f, 0.03)
  .addScaledVector(F.s, -Math.cos(p) * FA).addScaledVector(F.f, Math.sin(p) * FA);

export const ANIMS = {
  lateral: {
    name: 'Lateral raise', muscles: 'side delts', hl: ['delt'], cam: [0, 1.05, 0], steps: up('Raise'),
    pose(t, k, v) {
      const gk = G[k];
      const F = v.seated ? seated(0.6, -0.05, 6) : v.lean ? frame(V(-gk * 0.06, 0.97, 0), V(gk * Math.sin(16 * D), Math.cos(16 * D), 0), V(0, 0, 1)) : stand(7);
      const a = (8 + 80 * t) * D; const R = 0.52;
      const act = (i) => !v.cable || i === k;
      const hands = both((g, i) => {
        if (!act(i)) return v.lean ? V(-gk * 0.46, 1.02, 0.06) : v.cable ? F.sh[i].clone().add(V(g * 0.38, -0.25, 0)) : null;
        if (v.machine) { const E = F.sh[i].clone().add(V(g * Math.sin(a) * UA, -Math.cos(a) * UA, 0.04)); return E.add(V(0, 0, FA * 0.92)); }
        return v.front ? F.sh[i].clone().add(V(g * 0.05, -Math.cos(a) * R, Math.sin(a) * R + 0.02)) : F.sh[i].clone().add(V(g * Math.sin(a) * R, -Math.cos(a) * R, v.behind ? -0.02 : 0.07));
      });
      const items = [];
      if (v.cable) {
        const g = gk; const pz = v.behind ? -0.32 : 0.02; const p = V(v.lean ? -g * 0.46 : -g * 0.55, 0.15, v.lean ? 0.06 : pz);
        items.push(pulley(p), ['line', p, hands[k]], column(v.lean ? -g * 0.58 : -g * 0.55 - g * 0.12, v.lean ? 0.06 : pz), ['ball', hands[k], 0.03, 'steel']);
      } else if (v.machine) items.push(...both((g, i) => ['box', F.sh[i].clone().add(V(g * (Math.sin(a) * UA + 0.06), -Math.cos(a) * UA, 0.04)), [0.06, 0.2, 0.14], 0, 'pad']), ...both((g, i) => ['rod', hands[i].clone().add(V(0, -0.07, 0)), hands[i].clone().add(V(0, 0.07, 0)), 0.02]), column(0, -0.45, 1.6));
      else items.push(...dbs(hands, [V(0, 0, 1)]));
      if (v.seated) items.push(...seatBox(0.46, -0.05, 0.4));
      const ePole = v.machine ? both((g) => V(g * Math.sin(a), -Math.cos(a), 0)) : v.lean ? both((g, i) => (i === k ? V(g * 0.2, 0.15, -1) : V(-g, -0.2, -0.3))) : both((g) => V(g * 0.2, 0.15, -1));
      return { F, hands, ePole, ...(v.seated ? feetSeated(0.42) : v.lean ? { feet: both((g) => V(-gk * 0.1 + g * 0.11, 0.08, 0.02)), kPole: both(() => V(0, 0, 1)), toe: both((g) => V(g * 0.15, 0, 1)) } : feetStand()), items };
    },
    cues: ['Slight forward lean, soft bend in the elbows', 'Lead with the elbows, not the hands', 'Stop at shoulder height', 'Lower for 2–3 seconds'],
    bad: ['Swinging the body to get the weight up', 'Shrugging toward the ears', 'Raising above shoulder height'],
  },
  sidelat: {
    name: 'Side-lying lateral raise', muscles: 'side delts', hl: ['delt'], cam: [0, 0.3, 0], low: 1, steps: up('Raise'),
    pose(t) {
      const F = frame(V(0, 0.18, 0.15), V(0, 0, -1), V(-1, 0, 0));
      const a = (15 + 70 * t) * D;
      const top = F.sh[0].clone().add(V(-0.02, Math.sin(a) * 0.52, Math.cos(a) * 0.52));
      const bottom = F.sh[1].clone().add(V(-0.05, -0.08, -0.4));
      return { F, hands: [top, bottom], ePole: [V(0.2, 0.3, 0.6), V(-0.3, 1, 0)], feet: [V(0.03, 0.17, 0.98), V(-0.03, 0.06, 1.0)], kPole: [V(-1, 0, 0), V(-1, 0, 0)], toe: [V(-0.3, 0, 1), V(-0.3, 0, 1)], items: [['db', top, V(0, 0, 1)], ['box', V(0, 0.006, 0.2), [0.7, 0.012, 1.9], 0, 'mat']] };
    },
    cues: ['Lie on your side, head resting on the bottom arm', 'Lift the top arm out to the side, slow', 'Pause 2 seconds at the top', 'A water bottle in the hand makes it harder'],
    bad: ['Rolling the body back to help', 'Swinging the arm up fast', 'Shrugging the shoulder'],
  },
  curl: {
    name: 'Curl', muscles: 'biceps, brachialis, forearms', hl: ['arm', 'forearm'], cam: [0, 1.05, 0], steps: up('Curl', 'Lower slowly', 1, 2, 0.4, 0.4),
    pose(t, k, v) {
      const p = (6 + 124 * t) * D;
      if (v.incline) { // seated back on a 45° incline bench, arms hang straight down behind the body
        const F = frame(V(0, 0.62, 0.05), V(0, Math.cos(45 * D), -Math.sin(45 * D)), V(0, Math.sin(45 * D), Math.cos(45 * D)));
        const hands = both((g, i) => F.sh[i].clone().add(V(g * 0.02, -UA, 0)).add(V(0, -Math.cos(p) * FA, Math.sin(p) * FA)));
        return { F, hands, ePole: both(() => V(0, -0.2, -1)), ...feetSeated(0.5), items: [...dbs(hands, [V(1, 0, 0)]), ...seatBox(0.46, 0.1, 0.4), ['obox', F.at(0, 0.32, -0.12), [0.34, 0.9, 0.07], [F.r, F.s, F.f]]] };
      }
      if (v.bayes || (v.one && v.grip === 'cable')) { // one arm on a cable; Bayesian: facing away, arm behind the body
        const F = stand(v.bayes ? 6 : 2);
        const ba = (v.bayes ? 28 : 0) * D; const u = V(0, -Math.cos(ba), -Math.sin(ba)); const w = V(0, -Math.sin(ba), Math.cos(ba));
        const hands = both((g, i) => (i !== k ? onHip(F, i) : F.sh[i].clone().add(V(g * 0.02, 0, 0)).addScaledVector(u, UA).addScaledVector(u, Math.cos(p) * FA).addScaledVector(w, Math.sin(p) * FA)));
        const pp = v.bayes ? V(-G[k] * 0.15, 0.25, -0.85) : V(0, 0.15, 0.55);
        return { F, hands, ePole: both((g, i) => (i === k ? u.clone().add(V(0, 0, -0.3)) : V(g, 0, -1))), feet: v.bayes ? [V(0.13, 0.08, 0.22), V(-0.13, 0.08, -0.2)] : feetStand().feet, kPole: both(() => V(0, 0, 1)), toe: both((g) => V(g * 0.12, 0, 1)),
          items: [pulley(pp), ['line', pp, hands[k]], column(pp.x, pp.z + (v.bayes ? -0.12 : 0.12), 0.9), ['ball', hands[k], 0.03, 'steel']] };
      }
      const F = stand(2);
      const bar = v.grip === 'bar' || v.grip === 'reverse' || v.grip === 'cable';
      const hands = v.drag ? both((g, i) => lv(F.sh[i].clone().add(V(g * 0.03, -0.54, 0.08)), F.sh[i].clone().add(V(g * 0.03, -0.16, 0.11)), t))
        : both((g, i) => curlHand(F, i, p, bar ? -0.02 : 0.02));
      const items = [];
      if (v.rope) { const pp = V(0, 0.15, 0.55); const top = lv(hands[0], hands[1], 0.5).add(V(0, -0.1, 0)); items.push(pulley(pp), ['line', pp, top], column(0, 0.67, 0.9), ['rod', top, hands[0], 0.012, 'dark'], ['rod', top, hands[1], 0.012, 'dark']); }
      else if (v.ez) {
        const a = hands[0], b = hands[1]; const o = a.clone().sub(b).normalize(); const m1 = lv(a, b, 0.35).add(V(0, 0, 0.025)), m2 = lv(a, b, 0.65).add(V(0, 0, -0.025));
        items.push(['bar', a.clone().addScaledVector(o, 0.25), a, 0.014], ['bar', a, m1, 0.014], ['bar', m1, m2, 0.014], ['bar', m2, b, 0.014], ['bar', b, b.clone().addScaledVector(o, -0.25), 0.014], ['plate', a.clone().addScaledVector(o, 0.2), o, 0.13], ['plate', b.clone().addScaledVector(o, -0.2), o, 0.13]);
      } else if (bar) {
        items.push(handleBar(hands[0], hands[1], v.grip === 'cable' ? 0.06 : 0.25));
        if (v.grip === 'cable') { const pp = V(0, 0.15, 0.5); items.push(pulley(pp), ['line', pp, lv(hands[0], hands[1], 0.5)], column(0, 0.62)); }
        else { const c = lv(hands[0], hands[1], 0.5); const d = V(1, 0, 0); items.push(['plate', c.clone().addScaledVector(d, -0.45), d, 0.13], ['plate', c.clone().addScaledVector(d, 0.45), d, 0.13]); }
      } else items.push(...dbs(hands, [v.grip === 'hammer' ? V(0, Math.sin(p), Math.cos(p)) : V(1, 0, 0)]));
      return { F, hands, ePole: both(() => (v.drag ? V(0, 0.3, -1) : V(0, -0.2, -1))), ...feetStand(), items };
    },
    cues: ['Elbows pinned by your sides', 'Keep the grip the same the whole way', 'Squeeze at the top, 2–3 seconds down', 'Straighten the arm fully at the bottom'],
    bad: ['Swinging the hips to lift', 'Elbows drifting forward', 'Half reps that skip the bottom'],
  },
  chestcurl: {
    name: 'Chest-supported curl', muscles: 'biceps', hl: ['arm'], cam: [0, 0.85, 0], steps: up('Curl', 'Lower slowly', 1, 2, 0.5, 0.4),
    pose(t) {
      const lam = 45; const F = frame(V(0, 0.62, -0.2), lean(lam), V(0, -Math.sin(lam * D), Math.cos(lam * D)));
      const p = (5 + 125 * t) * D;
      const hands = both((g, i) => { const E = F.sh[i].clone().add(V(g * 0.01, -UA, 0.02)); return E.add(V(0, -Math.cos(p) * FA, Math.sin(p) * FA)); });
      const padC = F.at(0, 0.3, 0.16);
      return { F, hands, ePole: both(() => V(0, -0.3, -1)), feet: both((g) => V(g * 0.17, 0.08, -0.55)), kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, 0, 1)),
        items: [...dbs(hands, [V(1, 0, 0)]), ['obox', padC, [0.34, 0.85, 0.07], [F.r, F.s, F.f]], ...seatBox(0.5, -0.3, 0.3)] };
    },
    cues: ['Chest stays on the pad the whole time', 'Upper arms hang straight down and stay still', 'Squeeze hard at the top', 'Lower all the way to a full stretch'],
    bad: ['Lifting the chest off the pad', 'Pulling the elbows back to cheat', 'Dropping the weight fast'],
  },
  preacher: {
    name: 'Machine / preacher curl', muscles: 'biceps', hl: ['arm'], cam: [0, 0.95, 0], steps: up('Curl', 'Lower slowly', 1, 2, 0.4, 0.4),
    pose(t, k, v) {
      const F = seated(0.6, 0, 12);
      const u = nrm(0, -0.55, 0.85); const w = nrm(0, 0.85, 0.55); const ps = (12 + 110 * t) * D;
      const hands = both((g, i) => { const E = F.sh[i].clone().add(V(g * 0.03, 0, 0)).addScaledVector(u, UA); return E.addScaledVector(u, Math.cos(ps) * FA).addScaledVector(w, Math.sin(ps) * FA); });
      const pad = F.sh[0].clone().add(V(-0.19, 0, 0)).addScaledVector(u, 0.17).addScaledVector(w, -0.07);
      return { F, hands, ePole: both(() => V(0, -1, -0.2)), ...feetSeated(0.4), items: [handleBar(hands[0], hands[1], v.machine ? 0.12 : 0.08), ...(v.machine ? [['rod', hands[0].clone().add(V(0.12, 0, 0)), V(0.32, F.sh[0].y - 0.3, 0.38), 0.025, 'dark'], ['rod', hands[1].clone().add(V(-0.12, 0, 0)), V(-0.32, F.sh[1].y - 0.3, 0.38), 0.025, 'dark'], ['box', V(0, 0.28, 0.55), [0.5, 0.56, 0.1], 0, 'dark']] : []), ['obox', pad, [0.5, 0.05, 0.34], [V(1, 0, 0), w, u.clone().negate()]], ...seatBox(0.46)] };
    },
    cues: ['Armpits snug on the top of the pad', 'Upper arms stay on the pad', 'Curl up, squeeze, then lower slowly', 'Stop just short of locking out at the bottom'],
    bad: ['Lifting the elbows off the pad', 'Bouncing out of the bottom', 'Leaning back to move the weight'],
  },
  doorcurl: {
    name: 'Doorframe biceps curl', muscles: 'biceps, upper back', hl: ['arm'], cam: [0, 1.0, 0.2], steps: up('Pull in', 'Lean back slowly', 1, 2, 0.4, 0.4),
    pose(t) {
      const lam = lerp(16, 4, t); const s = V(0, Math.cos(lam * D), -Math.sin(lam * D)); const base = V(0, 0.08, 0.32);
      const F = frame(base.clone().addScaledVector(s, 0.92), s, V(0, Math.sin(lam * D), Math.cos(lam * D)));
      const hands = both((g) => V(g * 0.06, 1.12, 0.56));
      return { F, hands, ePole: both((g) => V(g * 0.3, -1, 0)), feet: both((g) => V(g * 0.12, 0.08, 0.32)), kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, 0, 1)),
        items: [['box', V(0, 1.0, 0.6), [0.08, 2.0, 0.1], 0, 'wood']] };
    },
    cues: ['Feet close to the frame, body straight', 'Hold the frame and lean back with straight arms', 'Curl yourself in by bending only the elbows', 'Lower back slowly'],
    bad: ['Bending at the hips', 'Pulling with the back instead of the arms', 'Letting go too fast'],
  },
  wrist: {
    name: 'Wrist curl', muscles: 'forearms', hl: ['forearm'], cam: [0, 0.7, 0], steps: up('Curl up', 'Lower slowly', 0.8, 1.5, 0.3, 0.3),
    pose(t, k, v) {
      const F = seated(0.58, 0, 28); const d = (v.rev ? 1 : 1) * lerp(-0.05, 0.06, t);
      const hands = both((g) => V(g * 0.13, 0.62 + d, 0.52));
      return { F, hands, ePole: both((g) => V(g * 0.3, 1, -0.5)), ...feetSeated(0.4, 0.17), items: [...dbs(hands, [V(1, 0, 0)]), ...seatBox(0.46)] };
    },
    cues: ['Forearms resting on your thighs, wrists just past the knees', 'Move only at the wrists', 'Full range, slow', 'High reps, light weight'],
    bad: ['Lifting the forearms off the thighs', 'Bouncing the weight', 'Going too heavy'],
  },
  towel: {
    name: 'Towel wring', muscles: 'forearms, grip', hl: ['forearm'], cam: [0, 1.0, 0], steps: [['Wring', 1, 0, 1], ['Wring the other way', 1, 1, 0]],
    pose(t) {
      const F = stand(0); const tw = lerp(-0.05, 0.05, t);
      const hands = both((g, i) => F.at(g * 0.12, 0.2 + (i ? -tw : tw), 0.38));
      return { F, hands, ePole: both((g) => V(g * 0.6, -1, -0.3)), ...feetStand(), items: [['rod', hands[0], hands[1], 0.035, 'towel']] };
    },
    cues: ['Hold a rolled towel in front of you', 'Twist hard in opposite directions', 'Hold the squeeze, then switch direction', 'Keep the shoulders relaxed'],
    bad: ['Shrugging the shoulders', 'Holding your breath'],
  },
  hold: {
    name: 'Loaded carry / hold', muscles: 'grip, traps, core', hl: ['forearm', 'trap', 'core'], cam: [0, 1.0, 0], steps: HOLD,
    pose(t, k, v) { const F = stand(0); const hands = hang(F); return { F, hands, ePole: both((g) => V(g * 0.2, 0, -1)), ...feetStand(), items: v.pinch ? hands.flatMap((h, i) => [['plate', h.clone().add(V(G[i] * 0.012, -0.08, 0)), V(1, 0, 0), 0.16], ['plate', h.clone().add(V(-G[i] * 0.012, -0.08, 0)), V(1, 0, 0), 0.16]]) : dbs(hands, [V(0, 0, 1)]) }; },
    cues: ['Stand tall, shoulders down and back', 'Brace the core', 'Grip hard', 'Breathe steadily'],
    bad: ['Leaning to one side', 'Shrugging the shoulders up'],
  },
  shrug: {
    name: 'Shrug', muscles: 'upper traps', hl: ['trap'], cam: [0, 1.15, 0], steps: up('Shrug up', 'Lower slowly', 0.8, 1.5, 0.5, 0.3),
    pose(t, k, v) {
      const sh = 0.06 * t; const F = frame(V(0, 0.98, 0), lean(0), V(0, 0, 1), { shrug: sh }); const hands = hang(F);
      let items;
      if (v.cable) items = both((g) => V(g * 0.42, 0.12, 0.02)).flatMap((pp, i) => [pulley(pp), ['line', pp, hands[i]], ['ball', hands[i], 0.03, 'steel'], column(G[i] * 0.55, 0.02, 1.2)]);
      else if (v.machine) items = [...both((g, i) => ['rod', F.sh[i].clone().add(V(0, 0.07, -0.1)), F.sh[i].clone().add(V(0, 0.07, 0.12)), 0.045, 'pad']), ...hands.map((h) => ['rod', h.clone().add(V(0, 0, -0.07)), h.clone().add(V(0, 0, 0.07)), 0.02]), column(0.5, -0.3, 2.0), column(-0.5, -0.3, 2.0)];
      else items = dbs(hands, [V(0, 0, 1)]);
      return { F, shrug: sh, hands, ePole: both((g) => V(g * 0.2, 0, -1)), ...feetStand(), items };
    },
    cues: ['Straight up toward the ears', 'Pause at the top', 'Lower slowly', 'Arms stay straight'],
    bad: ['Rolling the shoulders', 'Bending the elbows to help'],
  },
  press: {
    name: 'Shoulder press', muscles: 'front and side delts, triceps', hl: ['delt', 'arm'], cam: [0, 1.0, 0], steps: up('Press up', 'Lower slowly', 1, 2, 0.3, 0.4),
    pose(t, k, v) {
      if (v.landmine) {
        const F = stand(10); const piv = V(0, 0.05, 1.75);
        const hands = both((g, i) => (i !== k ? onHip(F, i) : lv(F.sh[i].clone().add(V(-g * 0.12, -0.02, 0.14)), F.sh[i].clone().add(V(-g * 0.08, 0.34, 0.4)), t)));
        const h = hands[k]; const d = h.clone().sub(piv).normalize();
        return { F, hands, ePole: both((g, i) => (i === k ? V(g * 0.3, -1, 0.2) : V(g, 0, -1))), feet: [V(0.14, 0.08, k ? 0.2 : -0.2), V(-0.14, 0.08, k ? -0.2 : 0.2)], kPole: both(() => V(0, 0, 1)), toe: both((g) => V(g * 0.1, 0, 1)),
          items: [['bar', piv, h.clone().addScaledVector(d, 0.1), 0.02], ['plate', h.clone().addScaledVector(d, -0.18), d, 0.2], ['ball', piv, 0.06, 'steel']] };
      }
      const F = v.standing ? stand(-2) : seated(0.6, -0.05, -4);
      const hands = v.arnold
        ? both((g, i) => lv(F.sh[i].clone().add(V(-g * 0.04, 0.02, 0.2)), F.sh[i].clone().add(V(g * 0.05, 0.52, 0.03)), t).add(V(g * 0.16 * Math.sin(Math.PI * t), 0, 0)))
        : v.bar ? both((g, i) => lv(F.sh[i].clone().add(V(g * 0.08, 0.05, 0.13)), F.sh[i].clone().add(V(g * 0.08, 0.53, 0.02)), t))
          : both((g, i) => lv(F.sh[i].clone().add(V(g * 0.1, 0.07, 0.08)), F.sh[i].clone().add(V(g * 0.05, 0.52, 0.03)), t).add(V(g * 0.04 * Math.sin(Math.PI * t), 0, 0)));
      const items = v.machine ? [handleBar(hands[0], hands[1], 0.02)] : v.bar ? barbell(hands[0], hands[1], 0.18, 1.5) : dbs(hands, [V(1, 0, 0)]);
      if (!v.standing) items.push(...seatBox(0.44, 0), backPad(-0.24, 0.95, 4));
      const ep = v.arnold ? both((g) => V(g * lerp(0.1, 1, t), -0.6, lerp(1, 0.2, t))) : both((g) => V(g, -0.6, v.bar ? 0.5 : 0.2));
      return { F, hands, ePole: ep, ...(v.standing ? feetStand(0.15) : feetSeated()), items };
    },
    cues: ['Back flat on the pad, ribs down', 'Elbows slightly in front of the body, under the wrists', 'Lower to about ear level', 'Press up and slightly in'],
    bad: ['Arching the lower back', 'Elbows flared straight out to the sides', 'Cutting the range short'],
  },
  pike: {
    name: 'Pike push-up', muscles: 'shoulders, triceps', hl: ['delt', 'arm'], cam: [0, 0.45, 0], low: 1, steps: down('Lower slowly', 'Push up'),
    pose(t) {
      const b = lerp(56, 64, t) * D; const pelvis = lv(V(0, 0.86, -0.16), V(0, 0.82, -0.08), t);
      const F = frame(pelvis, V(0, -Math.sin(b), Math.cos(b)), V(0, -Math.cos(b), -Math.sin(b)));
      return { F, hands: both((g) => V(g * 0.26, 0.045, 0.36)), ePole: both((g) => V(g * 0.6, 0.2, -0.8)), feet: both((g) => V(g * 0.12, 0.09, -0.56)), kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, -0.5, 1)), head: F.s };
    },
    cues: ['Hips high, body in an upside-down V', 'Lower the top of your head toward the floor, in front of your hands', 'Elbows at about 45°', 'Push back up through the shoulders'],
    bad: ['Dropping the hips into a push-up', 'Elbows flaring straight out', 'Rushing the lowering'],
  },
  bench: {
    name: 'Bench press', muscles: 'chest, front delts, triceps', hl: ['pec', 'delt', 'arm'], cam: [0, 0.75, 0], steps: down('Lower slowly', 'Press up', 2, 1, 0.3, 0.4),
    pose(t, k, v) {
      const al = v.incline ? 30 : v.decline ? -15 : 0; const s = V(0, Math.sin(al * D), -Math.cos(al * D)); const f = V(0, Math.cos(al * D), Math.sin(al * D));
      const pelvis = v.incline ? V(0, 0.6, 0.22) : v.decline ? V(0, 0.68, 0.25) : V(0, 0.57, 0.25);
      const F = frame(pelvis, s, f);
      const w = v.close ? 0.1 : v.db ? 0.14 : 0.21;
      const hands = both((g, i) => lv(F.sh[i].clone().addScaledVector(F.r, g * w).addScaledVector(F.f, 0.5), v.jm ? F.sh[i].clone().addScaledVector(F.r, g * w).addScaledVector(F.f, 0.2).addScaledVector(F.s, 0.1)
        : F.sh[i].clone().addScaledVector(F.r, g * (w + (v.db ? 0.05 : 0))).addScaledVector(F.f, 0.07).addScaledVector(F.s, -0.07), t));
      const items = v.db ? dbs(hands, [F.r]) : barbell(hands[0], hands[1], 0.2);
      if (v.smith) { const c = lv(hands[0], hands[1], 0.5); items.push(...[-1, 1].map((sx) => ['bar', V(sx * 0.68, 0.02, c.z), V(sx * 0.68, 2.2, c.z), 0.03, 'dark']), ['bar', V(-0.68, 2.2, c.z), V(0.68, 2.2, c.z), 0.03, 'dark']); }
      if (v.incline) items.push(...seatBox(0.45, 0.25, 0.36), ['obox', F.at(0, 0.3, -0.13), [0.32, 0.85, 0.08], [F.r, F.s, F.f]]);
      else if (v.decline) items.push(['obox', F.at(0, 0.2, -0.12), [0.32, 1.25, 0.08], [F.r, F.s, F.f]], ['box', V(0, 0.32, 0.25), [0.06, 0.64, 0.06], 0, 'steel'], ['box', V(0, 0.42, 0.62), [0.36, 0.1, 0.1], 0, 'dark']);
      else items.push(...flatBench());
      const feetD = v.decline ? { feet: both((g) => V(g * 0.13, 0.36, 0.72)), kPole: both(() => V(0, 1, 0.2)), toe: both(() => V(0, -0.3, 1)) } : { feet: both((g) => V(g * 0.26, 0.08, 0.6)), kPole: both((g) => V(g * 0.2, 1, 0.3)), toe: both((g) => V(g * 0.2, 0, 1)) };
      return { F, hands, ePole: both((g) => (v.jm ? V().addScaledVector(F.r, g * 0.15).addScaledVector(F.s, -1) : V().addScaledVector(F.r, g * (v.close ? 0.4 : 0.8)).addScaledVector(F.f, -0.6).addScaledVector(F.s, -0.4))), ...feetD, items };
    },
    cues: ['Shoulder blades pinned, slight arch, feet planted', 'Lower under control to the lower chest', 'Elbows about 45–60° from your body', 'Press up and slightly back over the shoulders'],
    bad: ['Bouncing off the chest', 'Elbows flared to 90°', 'Hips lifting off the bench'],
  },
  chestpress: {
    name: 'Machine chest press', muscles: 'chest, triceps', hl: ['pec', 'arm'], cam: [0, 1.0, 0], steps: up('Press', 'Return slowly', 1, 2, 0.3, 0.4),
    pose(t, k, v) {
      const F = seated(0.6, -0.05, v.incline ? -18 : -5);
      const hands = both((g, i) => lv(F.sh[i].clone().add(V(g * 0.2, -0.06, 0.08)), F.sh[i].clone().add(V(g * 0.08, v.incline ? 0.2 : -0.06, v.incline ? 0.46 : 0.52)), t));
      return { F, hands, ePole: both((g) => V(g, -0.5, -0.2)), ...feetSeated(), items: [...seatBox(0.44, 0), backPad(v.incline ? -0.3 : -0.24, 0.95, v.incline ? 18 : 5), ['rod', hands[0].clone().add(V(0, -0.08, 0)), hands[0].clone().add(V(0, 0.08, 0)), 0.02], ['rod', hands[1].clone().add(V(0, -0.08, 0)), hands[1].clone().add(V(0, 0.08, 0)), 0.02]] };
    },
    cues: ['Handles level with mid-chest', 'Back flat on the pad', 'Press without locking out hard', 'Return slowly to a stretch'],
    bad: ['Shoulders rolling forward at the end', 'Letting the stack slam'],
  },
  pushup: {
    name: 'Push-up', muscles: 'chest, triceps, front delts, core', hl: ['pec', 'arm', 'delt', 'core'], cam: [0, 0.35, -0.05], low: 1, steps: down('Lower slowly', 'Push up'),
    pose(t, k, v) {
      const tbl = v.table || v.incline; const L = v.knees ? 1.0 : 1.44; const P = v.knees ? 0.46 : 0.92;
      const ankY = v.decline ? 0.47 : v.knees ? 0.06 : 0.09; const sh0 = v.incline ? 1.16 : v.table ? 0.98 : v.knees ? 0.5 : 0.55; const sh1 = v.incline ? 0.92 : v.table ? 0.88 : v.decline ? 0.3 : v.knees ? 0.25 : 0.22;
      const shY = lerp(sh0, sh1, t); const th = Math.asin(Math.max(-0.95, Math.min(0.95, (shY + 0.03 - ankY) / L)));
      const base = V(0, ankY, tbl ? -0.8 : v.knees ? -0.35 : -0.72); const dir = V(0, Math.sin(th), Math.cos(th));
      const th0 = Math.asin((sh0 + 0.03 - ankY) / L);
      const F = frame(base.clone().addScaledVector(dir, P), dir, V(0, -Math.cos(th), Math.sin(th)));
      const w = v.grip === 'wide' ? 0.4 : v.grip === 'diamond' ? 0.06 : 0.27;
      const hz = base.z + Math.cos(th0) * L + 0.02; const hy = tbl ? 0.78 : 0.045;
      const hands = both((g) => V(g * w, hy, hz));
      const items = [];
      if (v.decline) items.push(['box', V(0, 0.22, -0.78), [0.5, 0.44, 0.4]], ['box', V(0, 0.44, -0.78), [0.5, 0.03, 0.4], 0, 'wood']);
      if (tbl) items.push(['box', V(0, 0.76, hz + 0.25), [1.0, 0.04, 0.6], 0, 'wood'], ['box', V(-0.45, 0.38, hz + 0.45), [0.05, 0.76, 0.05], 0, 'wood'], ['box', V(0.45, 0.38, hz + 0.45), [0.05, 0.76, 0.05], 0, 'wood']);
      return { F, hands, ePole: both((g) => (v.grip === 'diamond' ? V(g * 0.2, 0.6, -1) : V(g * 0.8, 0.6, -0.7))), feet: both((g) => (v.knees ? V(g * 0.12, 0.2, base.z - 0.4) : V(g * 0.12, ankY, base.z))), kPole: both(() => V(0, -1, 0)), toe: both(() => (v.knees ? V(0, 0.4, -1) : v.decline ? V(0, -0.3, -1) : V(0, -0.9, -0.4))), items: v.knees ? [...items, ['box', V(0, 0.006, -0.3), [0.7, 0.012, 1.2], 0, 'mat']] : items };
    },
    cues: ['Hands slightly wider than shoulders', 'One straight line from head to heels, squeeze the glutes', 'Elbows about 45° from your body', 'Chest to a fist’s height from the floor'],
    bad: ['Hips sagging, which loads the lower back', 'Elbows flared out at 90°', 'Head dropping toward the floor'],
  },
  plank: {
    name: 'Plank', muscles: 'core', hl: ['core'], cam: [0, 0.3, -0.05], low: 1, steps: HOLD,
    pose(t) {
      const th = (8 + t * 0.5) * D; const base = V(0, 0.09, -0.72); const dir = V(0, Math.sin(th), Math.cos(th));
      const F = frame(base.clone().addScaledVector(dir, 0.92), dir, V(0, -Math.cos(th), Math.sin(th)));
      return { F, hands: both((g, i) => V(g * 0.12, 0.05, F.sh[i].z + 0.24)), ePole: both(() => V(0, -1, 0)), feet: both((g) => V(g * 0.12, 0.09, -0.72)), kPole: both(() => V(0, -1, 0)), toe: both(() => V(0, -0.9, -0.4)) };
    },
    cues: ['Elbows under the shoulders', 'Straight line from head to heels', 'Squeeze the glutes and brace', 'Breathe steadily'],
    bad: ['Hips sagging or piking up', 'Holding your breath'],
  },
  sideplank: {
    name: 'Side plank', muscles: 'obliques, core', hl: ['core'], cam: [0, 0.35, 0], low: 1, steps: HOLD,
    pose(t) {
      const th = (18.7 - t * 0.8) * D; const s = V(0, Math.sin(th), -Math.cos(th)); const base = V(0, 0.08, 0.75);
      const F = frame(base.clone().addScaledVector(s, 0.92), s, V(-1, 0, 0));
      const E = V(F.sh[1].x, 0.06, F.sh[1].z);
      return { F, hands: [F.at(0.12, 0.02, 0.05), E.clone().add(V(-0.25, 0, 0))], ePole: [V(0, 1, 0), V(0, -1, 0.1)], feet: [V(0.0, 0.17, 0.72), V(0.0, 0.07, 0.76)], kPole: both(() => V(-1, 0, 0)), toe: both(() => V(-1, 0, 0.1)), items: [['box', V(0, 0.006, 0.2), [0.7, 0.012, 1.9], 0, 'mat']] };
    },
    cues: ['Elbow directly under the shoulder', 'Straight line from head to feet', 'Push the hips up, don’t let them sag', 'Do both sides'],
    bad: ['Hips dropping', 'Rolling the chest toward the floor'],
  },
  ohext: {
    name: 'Overhead triceps extension', muscles: 'triceps (long head)', hl: ['arm'], cam: [0, 1.15, 0], steps: up('Extend', 'Lower slowly', 1, 2, 0.4, 0.4),
    pose(t, k, v) {
      if (v.db) {
        const F = stand(2); const u = nrm(0, 1, 0.06); const wv = nrm(0, 0.06, -1); const ps = lerp(140, 5, t) * D;
        const hands = both((g, i) => F.sh[i].clone().add(V(-g * 0.14, 0, 0)).addScaledVector(u, UA).addScaledVector(u, Math.cos(ps) * FA).addScaledVector(wv, Math.sin(ps) * FA));
        const mid = lv(hands[0], hands[1], 0.5);
        return { F, hands, ePole: both((g) => V(g * 0.25, 1, 0.3)), ...feetStand(), items: [['db', mid.clone().add(V(0, 0.06, 0)), V(0, 1, 0)]] };
      }
      const F = stand(18, 0.95); const u = F.dir(0, Math.cos(28 * D), Math.sin(28 * D)); const wv = F.dir(0, -Math.sin(28 * D), Math.cos(28 * D));
      const ps = lerp(135, 5, t) * D;
      const hands = both((g, i) => {
        if (v.one && i !== k) return onHip(F, i);
        const E = F.sh[i].clone().addScaledVector(F.r, -g * 0.07).addScaledVector(u, UA);
        return E.addScaledVector(u, Math.cos(ps) * FA).addScaledVector(wv, -Math.sin(ps) * FA);
      });
      const p = V(0, 1.2, -0.75); const mid = v.one ? hands[k] : lv(hands[0], hands[1], 0.5);
      return { F, hands, ePole: both((g, i) => (v.one && i !== k ? V(g, 0, -1) : u.clone().add(V(g * 0.2, 0, 0)))), feet: [V(0.13, 0.08, 0.25), V(-0.13, 0.08, -0.25)], kPole: both(() => V(0, 0, 1)), toe: both((g) => V(g * 0.1, 0, 1)),
        items: [pulley(p), column(0, -0.87), ['line', p, mid], ...(v.one ? [] : [['line', mid, hands[0]], ['line', mid, hands[1]]])] };
    },
    cues: ['Staggered stance, slight forward lean', 'Elbows point forward and stay still', 'Stretch deep behind the head, then extend fully', 'Lower slowly'],
    bad: ['Elbows flaring out wide', 'Moving the upper arms', 'Arching the lower back'],
  },
  pushdown: {
    name: 'Triceps pushdown', muscles: 'triceps', hl: ['arm'], cam: [0, 1.1, 0], steps: up('Push down', 'Return slowly', 1, 2, 0.4, 0.4),
    pose(t, k, v) {
      if (v.seat) {
        const F = seated(0.6, -0.05, 2);
        const hands = both((g, i) => lv(F.sh[i].clone().add(V(g * 0.12, -0.16, -0.12)), F.sh[i].clone().add(V(g * 0.13, -0.54, 0.03)), t));
        return { F, hands, ePole: both((g) => V(g * 0.2, 0.2, -1)), ...feetSeated(0.45), items: [...seatBox(0.46, -0.05, 0.44), backPad(-0.3, 0.95, 2), ...hands.map((h) => ['rod', h.clone().add(V(0, 0, -0.08)), h.clone().add(V(0, 0, 0.1)), 0.02]), ...both((g, i) => ['rod', hands[i].clone().add(V(0, 0, 0.1)), V(g * 0.3, 1.0, 0.5), 0.025, 'dark'])] };
      }
      const F = stand(12); const ps = lerp(100, 2, t) * D;
      const hands = both((g, i) => {
        if (v.one && i !== k) return onHip(F, i);
        const E = F.sh[i].clone().addScaledVector(F.r, -g * 0.02).add(V(0, -0.28, 0.07));
        return E.add(V(g * (v.rope ? 0.06 * t : -0.04), -Math.cos(ps) * FA, Math.sin(ps) * FA));
      });
      const p = V(0, 2.1, 0.62); const top = (v.one ? hands[k] : lv(hands[0], hands[1], 0.5)).clone().add(V(0, v.rope ? 0.12 : 0, 0));
      const items = [pulley(p), column(-0.35, 0.7), ['rod', V(-0.35, 2.1, 0.7), p, 0.03, 'dark'], ['line', p, top]];
      if (v.rope) items.push(['rod', top, hands[0], 0.012, 'dark'], ['rod', top, hands[1], 0.012, 'dark']);
      else if (v.one) items.push(['ball', hands[k], 0.03, 'steel']);
      else items.push(handleBar(hands[0], hands[1], 0.05));
      return { F, hands, ePole: both((g, i) => (v.one && i !== k ? V(g, 0, -1) : V(g * 0.1, -0.3, -1))), ...feetStand(0.14), items };
    },
    cues: ['Slight forward lean, elbows pinned at your sides', 'Push down until the arms are fully straight', 'Squeeze the triceps at the bottom', 'Let it up slowly to forearms just past parallel'],
    bad: ['Elbows drifting forward and back', 'Leaning over the weight to push', 'Short reps at the bottom'],
  },
  fly: {
    name: 'Cable fly', muscles: 'chest, front delts', hl: ['pec', 'delt'], cam: [0, 1.15, 0], zoom: 1.1, steps: up('Squeeze in', 'Open slowly', 1, 2, 0.5, 0.4),
    pose(t, k, v) {
      if (v.deck) {
        const F = seated(0.6, -0.05, -2); const a = lerp(82, 8, t) * D;
        const elb = both((g, i) => F.sh[i].clone().add(V(g * Math.sin(a) * UA, -0.02, Math.cos(a) * UA)));
        const hands = elb.map((e) => e.clone().add(V(0, FA * 0.95, 0.02)));
        return { F, hands, ePole: both((g, i) => elb[i].clone().sub(F.sh[i]).add(V(0, -0.3, 0))), ...feetSeated(0.42), items: [...seatBox(0.46, -0.05, 0.4), backPad(-0.28, 0.98, 2),
          ...both((g, i) => ['box', lv(elb[i], hands[i], 0.5).add(V(0, 0, 0.06)), [0.07, 0.34, 0.1], 0, 'pad', g * a]), ...both((g, i) => ['rod', hands[i].clone().add(V(0, 0.12, 0.06)), V(g * 0.12, 1.65, -0.25), 0.025, 'dark']), column(0, -0.45, 1.9)] };
      }
      const F = stand(10); const a = lerp(80, v.cross ? -12 : 10, t) * D; const R = 0.5;
      const dy = v.dir === 'lh' ? lerp(-0.4, 0.02, t) : v.dir === 'hl' ? lerp(0.25, -0.3, t) : -0.05;
      const hands = both((g, i) => F.sh[i].clone().add(V(g * Math.sin(a) * R, dy, Math.cos(a) * R)));
      const py = v.dir === 'lh' ? 0.2 : v.dir === 'hl' ? 2.0 : 1.3;
      const items = both((g) => V(g * 1.0, py, -0.1)).flatMap((p, i) => [pulley(p), ['line', p, hands[i]], column(G[i] * 1.12, -0.1), ['ball', hands[i], 0.03, 'steel']]);
      return { F, hands, ePole: both((g) => V(g, -0.2, -0.6)), feet: [V(0.14, 0.08, 0.2), V(-0.14, 0.08, -0.2)], kPole: both(() => V(0, 0, 1)), toe: both((g) => V(g * 0.1, 0, 1)), items };
    },
    cues: ['Staggered stance, chest up', 'Soft bend in the elbows, kept the same', 'Bring the hands together in front, squeeze', 'Open slowly to a stretch'],
    bad: ['Turning it into a press by bending the elbows', 'Going too heavy and shrugging', 'Rushing the stretch'],
  },
  revfly: {
    name: 'Reverse fly', muscles: 'rear delts, upper back', hl: ['delt', 'trap'], cam: [0, 1.05, 0], steps: up('Sweep out', 'Return slowly', 1, 2, 0.5, 0.4),
    pose(t, k, v) {
      if (v.bent) {
        const th = 72; const F = frame(V(0, 0.84, -0.22), lean(th), V(0, -Math.sin(th * D), Math.cos(th * D))); const a = lerp(6, 84, t) * D;
        const hands = both((g, i) => F.sh[i].clone().add(V(g * Math.sin(a) * 0.53, -Math.cos(a) * 0.53, 0.03)));
        return { F, hands, ePole: both((g) => V(g * 0.3, 1, -0.4)), feet: both((g) => V(g * 0.15, 0.08, 0.05)), kPole: both((g) => V(g * 0.2, 0, 1)), toe: both((g) => V(g * 0.15, 0, 1)), items: dbs(hands, [V(0, 0, 1)]) };
      }
      if (v.cable) {
        const F = stand(3); const a = lerp(-14, 86, t) * D;
        const hands = both((g, i) => F.sh[i].clone().add(V(g * Math.sin(a) * 0.53, -0.04, Math.cos(a) * 0.53)));
        const items = both((g, i) => V(-g * 0.95, F.sh[i].y - 0.04, 0.42)).flatMap((pp, i) => [pulley(pp), ['line', pp, hands[i]], ['ball', hands[i], 0.03, 'steel'], column(-G[i] * 1.07, 0.42)]);
        return { F, hands, ePole: both((g) => V(g * 0.2, 1, -0.3)), ...feetStand(), items };
      }
      const F = seated(0.6, 0, 3); const a = lerp(10, 88, t) * D;
      const hands = both((g, i) => F.sh[i].clone().add(V(g * Math.sin(a) * 0.53, -0.03, Math.cos(a) * 0.53)));
      return { F, hands, ePole: both((g) => V(g * 0.2, 1, -0.3)), ...feetSeated(0.4), items: [...seatBox(0.46), ['box', F.at(0, 0.3, 0.2), [0.34, 0.6, 0.07]], column(0, 0.55, 1.8), ...hands.map((h) => ['rod', h.clone().add(V(0, -0.07, 0)), h.clone().add(V(0, 0.07, 0)), 0.02])] };
    },
    cues: ['Chest against the pad', 'Arms long, soft elbows', 'Sweep the arms wide, squeeze the rear delts', 'Return slowly'],
    bad: ['Shrugging, which turns it into a trap exercise', 'Bending the elbows to pull', 'Swinging the weight'],
  },
  pulldown: {
    name: 'Lat pulldown', muscles: 'lats, biceps', hl: ['lat', 'arm'], cam: [0, 1.15, 0], steps: up('Pull down', 'Let it up slowly', 1, 2, 0.5, 0.4),
    pose(t, k, v) {
      if (v.kneel) {
        const F = frame(V(0, 0.56, 0.05), lean(-(3 + 8 * t)), V(0, 0, 1));
        const hands = both((g, i) => (i !== k ? onHip(F, i) : lv(V(g * 0.2, F.sh[i].y + 0.5, F.sh[i].z + 0.18), V(g * 0.26, F.sh[i].y - 0.05, F.sh[i].z + 0.12), t)));
        const pp = V(0, 2.1, 0.32);
        return { F, hands, ePole: both((g, i) => (i === k ? V(g * 0.7, -1, -0.3) : V(g, 0, -1))), feet: both((g) => V(g * 0.12, 0.07, -0.4)), kPole: both(() => V(0, -1, 0.15)), toe: both(() => V(0, -0.3, -1)),
          items: [['box', V(0, 0.006, -0.1), [0.7, 0.012, 1.4], 0, 'mat'], pulley(pp), ['line', pp, hands[k]], ['ball', hands[k], 0.03, 'steel'], column(-0.45, 0.32, 2.2), ['rod', V(-0.45, 2.1, 0.32), pp, 0.03, 'dark']] };
      }
      const F = seated(0.6, 0, -(6 + 10 * t)); const w = v.grip === 'close' ? 0.12 : v.grip === 'wide' ? 0.5 : 0.4;
      const hands = both((g, i) => {
        const tt = v.one && i !== k ? 0 : t;
        if (v.one && i !== k) return F.at(G[i] * 0.2, 0.0, 0.3);
        return lv(V(g * w, F.sh[i].y + 0.5, F.sh[i].z + 0.12), V(g * w, F.sh[i].y + 0.03, F.sh[i].z + 0.2), tt);
      });
      const p = V(0, 2.36, 0.16); const mid = v.one ? hands[k] : lv(hands[0], hands[1], 0.5);
      const items = [...seatBox(0.5, 0.02, 0.42), ['box', V(0, 1.2, -0.5), [0.12, 2.4, 0.12], 0, 'dark'], ['box', V(0, 2.36, -0.17), [0.08, 0.08, 0.7], 0, 'dark'], pulley(p), ['line', p, mid], ['rod', V(-0.25, 0.79, 0.3), V(0.25, 0.79, 0.3), 0.06, 'pad']];
      if (!v.one) items.push(handleBar(hands[0], hands[1], v.grip === 'close' ? 0.04 : 0.18));
      return { F, hands, ePole: both((g) => V(g * 0.7, -1, -0.5)), feet: both((g) => V(g * 0.18, 0.08, 0.47)), kPole: both(() => V(0, 0.3, 1)), toe: both(() => V(0, 0, 1)), items };
    },
    cues: ['Chest up, lean back only slightly', 'Drive the elbows down to your sides', 'Bring the bar to your upper chest', 'Control it back up to a full stretch'],
    bad: ['Rocking back to yank the weight', 'Pulling behind the neck', 'Stopping short of a full stretch'],
  },
  sapd: {
    name: 'Straight-arm pulldown', muscles: 'lats', hl: ['lat'], cam: [0, 1.1, 0], steps: up('Sweep down', 'Return slowly', 1, 2, 0.5, 0.4),
    pose(t) {
      const F = stand(25, 0.95, -0.05); const gm = lerp(130, 12, t) * D;
      const hands = both((g, i) => F.sh[i].clone().addScaledVector(F.r, -g * 0.04).addScaledVector(F.s, -Math.cos(gm) * 0.54).addScaledVector(F.f, Math.sin(gm) * 0.54));
      const p = V(0, 2.1, 0.75); const mid = lv(hands[0], hands[1], 0.5);
      return { F, hands, ePole: both((g) => V(g * 0.4, 0.3, -1)), feet: both((g) => V(g * 0.14, 0.08, 0.05)), kPole: both(() => V(0, 0, 1)), toe: both((g) => V(g * 0.1, 0, 1)), items: [pulley(p), column(-0.4, 0.85), ['rod', V(-0.4, 2.1, 0.85), p, 0.03, 'dark'], ['line', p, mid], handleBar(hands[0], hands[1], 0.1)] };
    },
    cues: ['Hinge forward slightly, soft knees', 'Arms nearly straight the whole time', 'Sweep the bar to your thighs with the lats', 'Return slowly overhead'],
    bad: ['Bending the elbows into a pushdown', 'Moving the torso up and down', 'Shrugging'],
  },
  pronepd: {
    name: 'Prone lat pulldown', muscles: 'lats, upper back', hl: ['lat'], cam: [0, 0.3, 0], low: 1, steps: up('Pull elbows in', 'Reach back out', 1, 2, 0.5, 0.4),
    pose(t) {
      const F = frame(V(0, 0.13, -0.3), nrm(0, 0.12, 1), V(0, -1, 0.12));
      const hands = both((g, i) => lv(F.sh[i].clone().add(V(g * 0.16, 0.05, 0.5)), F.sh[i].clone().add(V(g * 0.2, 0.02, 0.06)), t));
      return { F, hands, ePole: both((g) => V(g, 0.3, -0.3)), feet: both((g) => V(g * 0.12, 0.07, -1.22)), kPole: both(() => V(0, -1, 0)), toe: both(() => V(0, -0.6, -1)), items: [['box', V(0, 0.006, -0.2), [0.7, 0.012, 1.9], 0, 'mat']] };
    },
    cues: ['Lie face down, arms reaching overhead', 'Lift the arms slightly off the floor', 'Pull the elbows down to your sides and squeeze', 'Keep the neck long'],
    bad: ['Arching the lower back to lift high', 'Lifting the head up'],
  },
  proneyt: {
    name: 'Prone Y-T raise', muscles: 'rear delts, lower traps', hl: ['delt', 'trap'], cam: [0, 0.3, 0], low: 1, steps: up('Lift', 'Lower slowly', 1, 2, 2, 0.4),
    pose(t) {
      const F = frame(V(0, 0.12, -0.3), nrm(0, 0.06, 1), V(0, -1, 0.06));
      const hands = both((g, i) => F.sh[i].clone().add(V(g * 0.32, lerp(-0.08, 0.1, t), 0.42)));
      return { F, hands, ePole: both((g) => V(g * 0.3, 1, 0)), feet: both((g) => V(g * 0.12, 0.07, -1.22)), kPole: both(() => V(0, -1, 0)), toe: both(() => V(0, -0.6, -1)), items: [['box', V(0, 0.006, -0.2), [0.7, 0.012, 1.9], 0, 'mat']] };
    },
    cues: ['Face down, arms in a Y, thumbs up', 'Lift the arms by squeezing the shoulder blades', 'Hold 2 seconds at the top', 'Neck stays long'],
    bad: ['Lifting the chest and arching the back', 'Shrugging'],
  },
  row: {
    name: 'Seated cable row', muscles: 'upper back, lats, biceps', hl: ['lat', 'trap', 'arm'], cam: [0, 0.9, 0.1], steps: up('Row', 'Return slowly', 1, 2, 0.5, 0.4),
    pose(t, k, v) {
      if (v.high || v.machine) {
        const F = seated(0.58, -0.05, 8);
        const hands = v.high ? both((g, i) => lv(F.sh[i].clone().add(V(g * 0.16, 0.4, 0.42)), F.sh[i].clone().add(V(g * 0.2, -0.14, -0.02)), t))
          : both((g, i) => lv(F.sh[i].clone().add(V(g * 0.08, -0.16, 0.5)), F.sh[i].clone().add(V(g * 0.12, -0.22, -0.04)), t));
        const piv = v.high ? both((g) => V(g * 0.3, 2.0, 0.55)) : both((g) => V(g * 0.3, 0.3, 0.75));
        return { F, hands, ePole: both((g) => (v.high ? V(g, 0.2, -0.6) : V(g * 0.5, -0.2, -1))), ...feetSeated(0.45), items: [...seatBox(0.44, -0.05, 0.42), ['obox', F.at(0, 0.32, 0.17), [0.36, 0.5, 0.07], [F.r, F.s, F.f]], ['box', V(0, 0.45, 0.28), [0.08, 0.5, 0.08], 0, 'steel'],
          ...hands.map((h) => ['rod', h.clone().add(V(0, -0.08, 0)), h.clone().add(V(0, 0.08, 0)), 0.02]), ...both((g, i) => ['rod', hands[i], piv[i], 0.025, 'dark']), column(-0.62, 0.62, v.high ? 2.1 : 1.0), ...(v.high ? [['rod', V(-0.62, 2.0, 0.62), V(0.3, 2.0, 0.55), 0.03, 'dark']] : [])] };
      }
      const F = seated(0.58, -0.05, lerp(12, -2, t));
      const hands = both((g, i) => {
        if (v.one && i !== k) return F.at(G[i] * 0.22, -0.05, 0.25);
        const end = v.archer ? F.sh[i].clone().add(V(g * 0.2, -0.04, 0.03)) : F.sh[i].clone().add(V(g * 0.08, -0.27, 0.1));
        return lv(F.sh[i].clone().add(V(g * 0.06, -0.12, 0.54)), end, t);
      });
      const p = V(0, 0.38, 1.05); const mid = v.one ? hands[k] : lv(hands[0], hands[1], 0.5);
      return { F, hands, ePole: both((g) => (v.archer ? V(g, 0.4, -0.6) : V(g * 0.35, -0.4, -1))), feet: both((g) => V(g * 0.15, 0.3, 0.62)), kPole: both(() => V(0, 1, 0.3)), toe: both(() => V(0, 0.6, 1)),
        items: [...seatBox(0.44, -0.05, 0.5), pulley(p), ['line', p, mid], ['box', V(0, 0.2, 0.75), [0.4, 0.04, 0.3], -50 * D, 'steel'], column(0, 1.18, 0.8), ...(v.one ? [['ball', hands[k], 0.03, 'steel']] : [handleBar(hands[0], hands[1], 0.04)])] };
    },
    cues: ['Sit tall, chest up', 'Pull the elbows back toward your hips', 'Squeeze the shoulder blades together', 'Let the arms stretch forward slowly'],
    bad: ['Rocking the torso back and forth', 'Shrugging the shoulders up', 'Rounding forward at the stretch'],
  },
  csrow: {
    name: 'Chest-supported row', muscles: 'upper back, lats, rear delts', hl: ['lat', 'trap', 'delt'], cam: [0, 0.85, 0], steps: up('Row', 'Lower slowly', 1, 2, 0.5, 0.4),
    pose(t, k, v) {
      const lam = 50; const F = frame(V(0, 0.62, -0.22), lean(lam), V(0, -Math.sin(lam * D), Math.cos(lam * D)));
      const hands = v.wide ? both((g, i) => lv(F.sh[i].clone().add(V(g * 0.1, -0.53, 0.06)), F.sh[i].clone().add(V(g * 0.34, -0.2, -0.08)), t))
        : v.tbar ? both((g, i) => lv(F.sh[i].clone().add(V(-g * 0.11, -0.52, 0.06)), F.sh[i].clone().add(V(-g * 0.09, -0.3, -0.14)), t))
          : both((g, i) => lv(F.sh[i].clone().add(V(g * 0.04, -0.54, 0.04)), F.sh[i].clone().add(V(g * 0.08, -0.3, -0.16)), t));
      const pad = [['obox', F.at(0, 0.3, 0.16), [0.34, 0.9, 0.07], [F.r, F.s, F.f]], ...seatBox(0.5, -0.32, 0.3)];
      let items;
      if (v.tbar) {
        const mid = lv(hands[0], hands[1], 0.5); const piv = V(0, 0.08, 1.15); const d = mid.clone().sub(piv).normalize();
        items = [['bar', piv, mid.clone().addScaledVector(d, 0.06), 0.022], ['bar', hands[0], hands[1], 0.016], ['plate', mid.clone().addScaledVector(d, -0.22), d, 0.2], ['ball', piv, 0.06, 'steel'], ...pad];
      } else items = [...dbs(hands, [v.wide ? V(0, 0, 1) : V(1, 0, 0)]), ...pad];
      return { F, hands, ePole: both((g) => (v.wide ? V(g, 0.6, -0.3) : V(g * 0.4, 1, -1))), feet: both((g) => V(g * 0.17, 0.08, -0.6)), kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, 0, 1)), items };
    },
    cues: ['Chest stays on the pad', 'Pull the elbows back and up', 'Squeeze the shoulder blades at the top', 'Lower all the way down'],
    bad: ['Lifting the chest off the pad', 'Shrugging instead of rowing', 'Short reps'],
  },
  invrow: {
    name: 'Inverted row under a table', muscles: 'upper back, lats, biceps', hl: ['lat', 'trap', 'arm'], cam: [0, 0.4, -0.2], low: 1, steps: up('Pull up', 'Lower slowly', 1, 2, 0.5, 0.4),
    pose(t) {
      const shY = lerp(0.22, 0.56, t); const th = Math.asin((shY + 0.03 - 0.07) / 1.44); const th1 = Math.asin((0.56 + 0.03 - 0.07) / 1.44);
      const base = V(0, 0.07, 0.85); const s = V(0, Math.sin(th), -Math.cos(th));
      const F = frame(base.clone().addScaledVector(s, 0.92), s, V(0, Math.cos(th), Math.sin(th)));
      const hz = base.z - Math.cos(th1) * 1.44 + 0.04;
      return { F, hands: both((g) => V(g * 0.27, 0.77, hz)), ePole: both((g) => V(g * 0.6, -0.6, 0.5)), feet: both((g) => V(g * 0.12, 0.07, 0.85)), kPole: both(() => V(0, 1, 0)), toe: both(() => V(0, 1, 0.3)),
        items: [['box', V(0, 0.79, hz - 0.25), [1.0, 0.04, 0.62], 0, 'wood'], ...[-1, 1].flatMap((x) => [-1, 1].map((z) => ['box', V(x * 0.46, 0.39, hz - 0.25 + z * 0.27), [0.05, 0.78, 0.05], 0, 'wood']))] };
    },
    cues: ['Use a sturdy table only', 'Body in one straight line, heels on the floor', 'Pull your chest to the table edge', 'Lower slowly to straight arms'],
    bad: ['Hips sagging', 'Craning the neck forward', 'Using a table that can tip'],
  },
  legpress: {
    name: 'Leg press', muscles: 'quads, glutes', hl: ['thigh', 'glute'], cam: [0, 0.75, 0.2], steps: down('Lower slowly', 'Press', 2, 1, 0.3, 0.4),
    pose(t) {
      const F = frame(V(0, 0.52, 0), V(0, Math.cos(40 * D), -Math.sin(40 * D)), V(0, Math.sin(40 * D), Math.cos(40 * D)));
      const d = nrm(0, 0.45, 0.9); const reach = lerp(0.84, 0.5, t);
      const feet = both((g, i) => F.hip[i].clone().add(V(g * 0.06, 0, 0)).addScaledVector(d, reach));
      const c = lv(feet[0], feet[1], 0.5).addScaledVector(d, 0.05); const pz = nrm(0, -0.9, 0.45);
      const hands = both((g, i) => F.hip[i].clone().add(V(g * 0.16, 0.05, 0.1)));
      return { F, hands, ePole: both((g) => V(g, 0, -0.5)), feet, kPole: both((g) => V(g * 0.25, 1, 0)), toe: both(() => V(0, 0.9, -0.45)),
        items: [['box', V(0, 0.42, 0.05), [0.45, 0.08, 0.45]], ['obox', F.at(0, 0.38, -0.12), [0.45, 0.85, 0.08], [F.r, F.s, F.f]], ['obox', c, [0.6, 0.5, 0.04], [V(1, 0, 0), pz, d]], ['rod', V(-0.35, 0.45, 0.1), V(-0.35, 1.25, 1.6), 0.03], ['rod', V(0.35, 0.45, 0.1), V(0.35, 1.25, 1.6), 0.03]] };
    },
    cues: ['Lower back and hips stay on the pad', 'Feet shoulder-width, mid-platform', 'Lower until the knees are about 90°, only as far as the pelvis stays down', 'Press through the whole foot, don’t lock the knees'],
    bad: ['Going so deep that the lower back rounds off the pad', 'Knees caving in', 'Locking the knees hard at the top'],
  },
  legext: {
    name: 'Leg extension', muscles: 'quads', hl: ['thigh'], cam: [0, 0.75, 0.1], steps: up('Extend', 'Lower slowly', 1, 2.5, 0.6, 0.4),
    pose(t, k, v) {
      const F = seated(0.62, -0.1, -8);
      const feet = both((g, i) => { const K = F.hip[i].clone().add(V(g * 0.02, -0.03, 0.43)); const a = lerp(-2, 82, v.one && i !== k ? 0 : t) * D; return K.add(V(0, -Math.cos(a) * 0.44, Math.sin(a) * 0.44)); });
      const hands = both((g, i) => F.hip[i].clone().add(V(g * 0.17, 0.02, 0.05)));
      return { F, hands, ePole: both((g) => V(g, 0, -0.5)), feet, kPole: both(() => V(0, 1, 0.3)), toe: both(() => V(0, 0, 1)),
        items: [...seatBox(0.5, -0.05, 0.46), backPad(-0.32, 1.0, 8), ['rod', feet[0].clone().add(V(0.2, 0.02, 0.07)), feet[1].clone().add(V(-0.2, 0.02, 0.07)), 0.045, 'pad']] };
    },
    cues: ['Knee joint lined up with the machine’s pivot', 'Pad on the lower shin, just above the ankle', 'Pause and squeeze at the top', 'Lower slowly'],
    bad: ['Kicking the weight up', 'Lifting the hips off the seat', 'Letting the stack crash'],
  },
  wallsit: {
    name: 'Wall sit', muscles: 'quads', hl: ['thigh'], cam: [0, 0.65, 0.1], steps: HOLD,
    pose(t) {
      const F = frame(V(0, 0.5 + t * 0.005, -0.12), V(0, 1, 0), V(0, 0, 1));
      return { F, hands: both((g, i) => F.hip[i].clone().add(V(g * 0.02, 0.05, 0.3))), ePole: both((g) => V(g, 0, -0.3)), feet: both((g) => V(g * 0.15, 0.08, 0.36)), kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, 0, 1)), items: [['box', V(0, 1.0, -0.3), [1.4, 2.0, 0.1], 0, 'wall']] };
    },
    cues: ['Back flat against the wall', 'Thighs parallel to the floor, knees over ankles', 'Push the floor away through the heels', 'Breathe and hold'],
    bad: ['Knees going past the toes', 'Hands pushing on the thighs'],
  },
  legcurl: {
    name: 'Seated leg curl', muscles: 'hamstrings', hl: ['thigh'], cam: [0, 0.75, 0.1], steps: up('Curl', 'Return slowly', 1, 2.5, 0.5, 0.4),
    pose(t, k, v) {
      const F = seated(0.62, -0.1, -10);
      const feet = both((g, i) => { const K = F.hip[i].clone().add(V(g * 0.02, 0.0, 0.43)); const a = lerp(82, -18, v.one && i !== k ? 0 : t) * D; return K.add(V(0, -Math.cos(a) * 0.44, Math.sin(a) * 0.44)); });
      const hands = both((g, i) => F.hip[i].clone().add(V(g * 0.17, 0.02, 0.05)));
      return { F, hands, ePole: both((g) => V(g, 0, -0.5)), feet, kPole: both(() => V(0, 1, 0.3)), toe: both(() => V(0, 0.3, 1)),
        items: [...seatBox(0.5, -0.05, 0.46), backPad(-0.32, 1.0, 10), ['rod', V(-0.25, 0.68, 0.36), V(0.25, 0.68, 0.36), 0.05, 'pad'], ['rod', feet[0].clone().add(V(0.2, -0.04, -0.05)), feet[1].clone().add(V(-0.2, -0.04, -0.05)), 0.045, 'pad']] };
    },
    cues: ['Thigh pad snug on top of the knees', 'Curl the heels under the seat', 'Squeeze for a second', 'Return slowly to straight legs'],
    bad: ['Lifting the hips', 'Rushing the return', 'Cutting the range short'],
  },
  slidecurl: {
    name: 'Sliding leg curl', muscles: 'hamstrings, glutes', hl: ['thigh', 'glute'], cam: [0, 0.3, 0.1], low: 1, steps: up('Pull heels in', 'Slide out slowly', 1, 2, 0.4, 0.4),
    pose(t) {
      const neck0 = V(0, 0.13, -0.5); const pelvis = V(0, lerp(0.22, 0.42, t), lerp(0.08, 0.1, t));
      const s = neck0.clone().sub(pelvis).normalize(); const F = frame(pelvis, s, V(0, -s.z, s.y));
      const fz = lerp(0.95, 0.52, t);
      return { F, hands: both((g) => V(g * 0.28, 0.045, -0.06)), ePole: both((g) => V(g * 0.3, 1, 0)), feet: both((g) => V(g * 0.13, 0.08, fz)), kPole: both(() => V(0, 1, 0.3)), toe: both(() => V(0, 1, 0.4)),
        items: [['box', V(0, 0.006, 0.2), [0.7, 0.012, 1.9], 0, 'mat'], ...both((g) => ['box', V(g * 0.13, 0.012, fz + 0.05), [0.16, 0.02, 0.3], 0, 'towel'])] };
    },
    cues: ['Heels on a towel or socks on a smooth floor', 'Lift the hips and keep them up', 'Pull the heels toward you, then slide out slowly', 'Keep the ribs down'],
    bad: ['Hips dropping as you slide out', 'Arching the lower back'],
  },
  calf: {
    name: 'Calf raise', muscles: 'calves', hl: ['calf'], cam: [0, 0.85, 0], zoom: 1.1, steps: up('Rise', 'Lower slowly', 1, 2, 1, 0.4),
    pose(t, k, v) {
      const p = lerp(-18, 38, t) * D; const toe = V(0, -Math.sin(p), Math.cos(p)); const ball = V(0, 0.15, 0.12);
      const ank = ball.clone().addScaledVector(toe, -0.15).add(V(0, 0.03, 0));
      if (v.donkey) {
        const F = frame(V(0, ank.y + 0.88, ank.z - 0.02), lean(84), V(0, -Math.sin(84 * D), Math.cos(84 * D)));
        const hands = both((g) => V(g * 0.2, 1.05, ank.z + 0.62));
        return { F, hands, ePole: both((g) => V(g * 0.3, -0.3, -1)), feet: both((g) => V(g * 0.13, ank.y, ank.z)), kPole: both(() => V(0, 0, 1)), toe: both(() => toe),
          items: [['box', V(0, 0.075, 0.2), [0.6, 0.15, 0.32], 0, 'wood'], ['obox', F.at(0, 0.02, -0.14), [0.4, 0.22, 0.08], [F.r, F.s, F.f]], ['bar', V(-0.3, 1.03, ank.z + 0.62), V(0.3, 1.03, ank.z + 0.62), 0.02], column(0, ank.z + 0.8, 1.6)] };
      }
      const F = stand(0, ank.y + 0.9, ank.z);
      const feet = both((g, i) => (v.single && i === 1 ? V(g * 0.13, ank.y + 0.35, ank.z - 0.3) : V(g * 0.13, ank.y, ank.z)));
      return { F, hands: [F.at(0.4, 0.45, 0.25), onHip(F, 1)], ePole: both((g) => V(g, -0.5, -0.3)), feet, kPole: both((g, i) => (v.single && i === 1 ? V(0, 0, -1) : V(0, 0, 1))), toe: both(() => toe),
        items: [['box', V(0, 0.075, 0.2), [0.6, 0.15, 0.32], 0, 'wood'], ['box', V(0.55, 1.0, 0.4), [0.08, 2.0, 0.08], 0, 'dark']] };
    },
    cues: ['Balls of the feet on the edge of a step', 'Full stretch at the bottom', 'Rise as high as you can, pause 1 second', 'Lower slowly, no bouncing'],
    bad: ['Bouncing at the bottom', 'Bending the knees to help', 'Half reps'],
  },
  split: {
    name: 'Split squat', muscles: 'quads, glutes', hl: ['thigh', 'glute'], cam: [0, 0.85, 0], steps: down('Lower slowly', 'Drive up'),
    pose(t, k, v) {
      const bss = !!v.bss; const F = frame(lv(V(0, bss ? 0.93 : 0.92, bss ? -0.02 : -0.05), V(0, bss ? 0.6 : 0.52, bss ? -0.1 : -0.06), t), lean(bss ? lerp(8, 16, t) : lerp(2, 6, t)), V(0, 0, 1));
      const front = V(0.13, 0.08, bss ? 0.42 : 0.36); const back = bss ? V(-0.12, 0.5, -0.62) : V(-0.13, 0.14, -0.45);
      const hands = v.support ? [F.at(0.2, 0.0, 0.08), F.sh[1].clone().add(V(-0.3, -0.3, 0.1))] : [onHip(F, 0), onHip(F, 1)];
      const items = [];
      if (bss) items.push(['box', V(0, 0.22, -0.72), [0.45, 0.44, 0.4]], ['box', V(0, 0.45, -0.72), [0.45, 0.03, 0.4], 0, 'wood']);
      if (v.support) items.push(['box', V(-0.62, 0.6, 0.05), [0.06, 1.2, 0.06], 0, 'dark']);
      return { F, hands, ePole: both((g) => V(g, -0.4, -0.5)), feet: [front, back], kPole: [V(0.1, 0, 1), V(0, -0.3, 1)], toe: [V(0.1, 0, 1), bss ? V(0, -0.4, -1) : V(0, -0.5, 1)], items };
    },
    cues: ['Long stance, torso tall', 'Lower straight down until the back knee nearly touches', 'Front knee tracks over the toes', 'Drive up through the front heel'],
    bad: ['Front heel lifting', 'Knee caving inward', 'Leaning far forward'],
  },
  squat: {
    name: 'Box squat to a chair', muscles: 'quads, glutes', hl: ['thigh', 'glute'], cam: [0, 0.85, -0.1], steps: down('Sit back slowly', 'Stand up'),
    pose(t, k, v) {
      const F = frame(lv(V(0, 0.97, 0), V(0, 0.56, -0.27), t), lean(lerp(4, v.goblet ? 30 : 38, t)), V(0, 0, 1));
      const hands = v.belt ? both((g) => F.at(g * 0.28, 0.2, 0.3)) : v.pend ? both((g, i) => F.sh[i].clone().addScaledVector(F.r, g * 0.14).addScaledVector(F.f, 0.12).addScaledVector(F.s, -0.02)) : v.goblet ? both((g) => F.neck.clone().addScaledVector(F.f, 0.17).addScaledVector(F.s, -0.14).addScaledVector(F.r, g * 0.05))
        : v.bar ? both((g, i) => F.sh[i].clone().addScaledVector(F.r, g * 0.22).addScaledVector(F.f, -0.1).addScaledVector(F.s, 0.03))
        : v.frontbar ? both((g, i) => F.sh[i].clone().addScaledVector(F.r, g * 0.02).addScaledVector(F.f, 0.12).addScaledVector(F.s, 0.04))
        : both((g, i) => F.sh[i].clone().add(V(g * 0.02, -0.08 - 0.06 * t, 0.5)));
      const items = v.free ? [] : [['box', V(0, 0.43, -0.37), [0.46, 0.06, 0.42]], ['box', V(0, 0.73, -0.57), [0.46, 0.55, 0.05]], ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => ['box', V(sx * 0.2, 0.21, -0.37 + sz * 0.17), [0.04, 0.42, 0.04], 0, 'dark']))];
      if (v.goblet) items.push(['db', lv(hands[0], hands[1], 0.5), F.s]);
      if (v.smith) items.push(...[-1, 1].map((sx) => ['bar', V(sx * 0.7, 0.02, F.neck.z - 0.1), V(sx * 0.7, 2.2, F.neck.z - 0.1), 0.03, 'dark']), ['bar', V(-0.7, 2.2, F.neck.z - 0.1), V(0.7, 2.2, F.neck.z - 0.1), 0.03, 'dark']);
      if (v.belt) {
        const bc = F.at(0, -0.06, 0.06);
        items.push(['rod', F.at(0.17, -0.05, 0), F.at(-0.17, -0.05, 0), 0.05, 'dark'], ['line', bc, V(0, 0.06, 0.08)], ['plate', V(0, 0.06, 0.08), V(0, 1, 0), 0.12],
          ...both((g) => ['box', V(g * 0.2, 0.02, 0.03), [0.3, 0.04, 0.5], 0, 'dark']), ...hands.map((h) => ['rod', h.clone().add(V(0, -0.06, 0)), h.clone().add(V(0, 0.06, 0)), 0.02]));
      }
      if (v.pend) {
        items.push(['obox', F.at(0, 0.32, -0.12), [0.42, 0.85, 0.07], [F.r, F.s, F.f]], ...both((g, i) => ['rod', F.sh[i].clone().addScaledVector(F.s, 0.06).addScaledVector(F.f, -0.08), F.sh[i].clone().addScaledVector(F.s, 0.06).addScaledVector(F.f, 0.1), 0.045, 'pad']),
          ['rod', F.at(0, 0.3, -0.18), V(0, 2.0, -0.95), 0.04, 'dark'], column(0, -1.0, 2.1), ['obox', V(0, 0.06, 0.1), [0.6, 0.04, 0.5], [V(1, 0, 0), nrm(0, 1, -0.25), nrm(0, 0.25, 1)], 'dark']);
      }
      if (v.bar) items.push(...barbell(F.neck.clone().addScaledVector(F.f, -0.09).addScaledVector(F.s, -0.05).addScaledVector(F.r, -0.3), F.neck.clone().addScaledVector(F.f, -0.09).addScaledVector(F.s, -0.05).addScaledVector(F.r, 0.3), 0.2, 1.6));
      if (v.frontbar) items.push(...barbell(F.neck.clone().addScaledVector(F.f, 0.12).addScaledVector(F.r, -0.3), F.neck.clone().addScaledVector(F.f, 0.12).addScaledVector(F.r, 0.3), 0.2, 1.6));
      return { F, hands, ePole: both((g) => (v.goblet ? V(g * 0.3, -1, 0.2) : v.bar ? V(g, -1, -0.4) : v.frontbar ? V(g * 0.2, 0, 1) : v.belt ? V(g, -0.5, -0.5) : v.pend ? V(g, -1, -0.3) : V(g * 0.6, -1, -0.2))), feet: both((g) => V(g * (v.belt ? 0.2 : 0.16), 0.08, 0.03)), kPole: both((g) => V(g * 0.35, 0, 1)), toe: both((g) => V(g * 0.3, 0, 1)), items };
    },
    cues: ['Sit back to the chair and touch it lightly, don’t drop', 'Knees track in line with the toes', 'Chest proud, back neutral', 'Drive through the middle of the foot to stand'],
    bad: ['Knees caving inward', 'Rounding the lower back at the bottom', 'Rocking forward off the chair'],
  },
  bridge: {
    name: 'Glute bridge', muscles: 'glutes, hamstrings', hl: ['glute', 'thigh'], cam: [0, 0.3, 0], low: 1, steps: [['Lift hips', 1, 0, 1], ['Squeeze 2 s', 2, 1, 1], ['Lower slowly', 2, 1, 0], ['Reset', 0.5, 0, 0]],
    pose(t, k, v) {
      const neck0 = v.thrust ? V(0, 0.45, -0.46) : V(0, 0.13, -0.48);
      const pelvis = v.thrust ? lv(V(0, 0.2, 0.04), V(0, 0.48, 0.08), t) : lv(V(0, 0.12, 0.05), V(0, 0.43, 0.09), t);
      const s = neck0.clone().sub(pelvis).normalize(); const F = frame(pelvis, s, V(0, -s.z, s.y));
      const feet = both((g, i) => (v.single && i === 1 ? F.hip[i].clone().addScaledVector(nrm(0, 0.3, 1), 0.86) : V(g * 0.14, 0.08, 0.52)));
      const items = [['box', V(0, 0.006, 0.0), [0.7, 0.012, 1.9], 0, 'mat']];
      if (v.thrust) items.push(['box', V(0, 0.2, -0.62), [1.0, 0.4, 0.35]]);
      if (v.machine) items.push(['obox', F.at(0, -0.02, 0.13), [0.5, 0.16, 0.08], [F.r, F.s, F.f]], ...[-1, 1].map((sx) => ['rod', V(sx * 0.3, F.pelvis.y + 0.12, F.pelvis.z), V(sx * 0.42, 0.2, -0.75), 0.03, 'dark']), ['box', V(0, 0.03, -0.3), [1.0, 0.06, 1.6], 0, 'dark']);
      if (v.smith) { const c = F.at(0, -0.02, 0.15); items.push(...barbell(c.clone().add(V(0.3, 0, 0)), c.clone().add(V(-0.3, 0, 0)), 0.2, 1.6), ...[-1, 1].map((sx) => ['bar', V(sx * 0.68, 0.02, c.z), V(sx * 0.68, 2.0, c.z), 0.03, 'dark'])); }
      const bh = v.smith ? both((g) => F.at(g * 0.24, -0.02, 0.17)) : null;
      return { F, hands: bh || both((g) => (v.thrust ? F.sh[G.indexOf(g)].clone().add(V(g * 0.3, -0.1, -0.05)) : V(g * 0.28, 0.045, -0.04))), ePole: both((g) => V(g * 0.3, 1, 0)), feet, kPole: both((g, i) => (v.single && i === 1 ? V(0, -1, 0) : V(0, 1, 0.3))), toe: both((g, i) => (v.single && i === 1 ? V(0, 1, 0.2) : V(0, 0, 1))), items };
    },
    cues: ['Feet hip-width, heels under the knees', 'Ribs down and chin tucked', 'Squeeze the glutes to lift until knees, hips and shoulders line up', 'Hold the squeeze, then lower slowly'],
    bad: ['Arching the lower back at the top', 'Pushing through the toes instead of the heels', 'Feet so far away the hamstrings cramp'],
  },
  deadbug: {
    name: 'Dead bug', muscles: 'deep core', hl: ['core'], cam: [0, 0.35, 0], low: 1, alt: 1, steps: up('Reach out slowly', 'Return', 2, 1.2, 0.6, 0.4),
    pose(t, k) {
      const F = frame(V(0, 0.12, 0.05), V(0, 0, -1), V(0, 1, 0));
      const hands = both((g, i) => (i === k ? F.sh[i].clone().addScaledVector(F.f, lerp(0.55, 0.12, t)).addScaledVector(F.s, lerp(0, 0.5, t)) : F.sh[i].clone().addScaledVector(F.f, 0.55)));
      const feet = both((g, i) => {
        const tuck = F.hip[i].clone().addScaledVector(F.f, 0.42).addScaledVector(F.s, -0.42);
        const ext = F.hip[i].clone().addScaledVector(F.s, -0.86).addScaledVector(F.f, 0.1);
        return i !== k ? lv(tuck, ext, t) : tuck;
      });
      return { F, hands, ePole: both((g) => V(g, 0, 0.2)), feet, kPole: both(() => V(0, 1, 0.4)), toe: both(() => V(0, 0.3, 1)), items: [['box', V(0, 0.006, 0.1), [0.7, 0.012, 1.9], 0, 'mat']] };
    },
    cues: ['Lower back pressed into the floor the whole time', 'Reach one arm back and the opposite leg out, slowly', 'Breathe out as you reach', 'Alternate sides'],
    bad: ['Lower back lifting off the floor', 'Moving fast', 'Holding your breath'],
  },
  birddog: {
    name: 'Bird dog', muscles: 'core, glutes, back extensors', hl: ['core', 'glute'], cam: [0, 0.55, 0], alt: 1, steps: up('Reach long', 'Return slowly', 1.5, 1.5, 1, 0.4),
    pose(t, k) {
      const F = frame(V(0, 0.62, -0.26), nrm(0, 0.04, 1), V(0, -1, 0.04));
      const hands = both((g, i) => (i === k ? lv(V(g * 0.19, 0.045, F.sh[i].z), F.sh[i].clone().addScaledVector(F.s, 0.55).add(V(-g * 0.05, 0, 0)), t) : V(g * 0.19, 0.045, F.sh[i].z)));
      const feet = both((g, i) => (i !== k ? lv(V(g * 0.1, 0.08, -0.72), F.hip[i].clone().addScaledVector(F.s, -0.87), t) : V(g * 0.1, 0.08, -0.72)));
      return { F, hands, ePole: both(() => V(0, 0, -1)), feet, kPole: both(() => V(0, -1, 0.2)), toe: both((g, i) => (i !== k ? V(0, -1, -0.2) : V(0, -0.3, -1))), items: [['box', V(0, 0.006, -0.2), [0.7, 0.012, 1.9], 0, 'mat']] };
    },
    cues: ['Hands under shoulders, knees under hips', 'Reach the opposite arm and leg long, not high', 'Keep the hips level and the back flat', 'Move slowly, alternate sides'],
    bad: ['Arching the back as the leg lifts', 'Twisting the hips open', 'Rushing'],
  },
  pallof: {
    name: 'Pallof press', muscles: 'core (anti-rotation)', hl: ['core'], cam: [0, 1.05, 0], steps: up('Press out', 'Return slowly', 1, 1.5, 2, 0.4),
    pose(t) {
      const F = stand(0, 0.95);
      const c = F.neck.clone().addScaledVector(F.s, -0.12).addScaledVector(F.f, lerp(0.14, 0.52, t));
      const hands = both((g) => c.clone().add(V(g * 0.03, 0, 0)));
      const p = V(-0.95, 1.3, c.z);
      return { F, hands, ePole: both((g) => V(g, -1, 0)), ...feetStand(0.17), items: [pulley(p), column(-1.07, c.z), ['line', p, c], ['ball', c, 0.03, 'steel']] };
    },
    cues: ['Stand side-on to the cable, feet wide', 'Press the handle straight out from the chest', 'Don’t let the cable twist you, hold 2 seconds', 'Do both sides'],
    bad: ['Rotating toward the cable', 'Leaning away from it'],
  },
  curlup: {
    name: 'McGill curl-up', muscles: 'abs', hl: ['core'], cam: [0, 0.3, 0], low: 1, steps: up('Lift slightly', 'Lower', 1, 1, 8, 0.6),
    pose(t) {
      const pelvis = V(0, 0.12, 0.05); const s = nrm(0, lerp(0, 0.18, t), -1); const F = frame(pelvis, s, V(0, -s.z, s.y));
      return { F, hands: both((g) => V(g * 0.08, 0.05, -0.1)), ePole: both((g) => V(g, 1, 0)), feet: [V(0.14, 0.08, 0.5), V(-0.14, 0.07, 0.92)], kPole: [V(0, 1, 0.3), V(0, 1, 0)], toe: [V(0, 0, 1), V(0, 1, 0.3)], items: [['box', V(0, 0.006, 0.1), [0.7, 0.012, 1.9], 0, 'mat']] };
    },
    cues: ['One knee bent, the other leg straight', 'Hands under the low back to keep its natural curve', 'Lift head and shoulders just off the floor, hold 8–10 seconds', 'The lower back stays still'],
    bad: ['Curling up into a full sit-up', 'Flattening the lower back', 'Pulling on the neck'],
  },
  walk: {
    name: 'Walk', muscles: 'cardio', hl: [], cam: [0, 0.95, 0], steps: [['Walk at an easy pace', 2.4, 0, 1]],
    pose(t, k, v, clock) {
      const ph = clock * Math.PI * 2 / 1.2;
      const inc = v.incline ? Math.tan(10 * D) : 0; const deck = v.incline ? 0.16 : 0;
      const F = frame(V(0, 0.96 + deck + 0.015 * Math.cos(ph * 2), 0), lean(v.incline ? 9 : 3), V(0, 0, 1));
      const feet = both((g, i) => { const q = ph + (i ? Math.PI : 0); const z = 0.25 * Math.cos(q); return V(g * 0.11, 0.08 + deck + z * inc + 0.07 * Math.max(0, Math.sin(q)), z); });
      const hands = both((g, i) => { const q = ph + (i ? 0 : Math.PI); return F.sh[i].clone().add(V(g * 0.06, -0.5, 0.18 * Math.cos(q))); });
      const items = v.incline ? [['obox', V(0, 0.12, 0.1), [0.62, 0.06, 1.7], [V(1, 0, 0), nrm(0, 1, -inc), nrm(0, inc, 1)], 'dark'], ...[-1, 1].map((sx) => ['rod', V(sx * 0.36, 0.3, 0.75), V(sx * 0.36, 1.15, 0.75), 0.02]), ['box', V(0, 1.2, 0.8), [0.75, 0.25, 0.08], 0.3, 'dark']] : undefined;
      return { F, hands, ePole: both((g) => V(g * 0.2, 0, -1)), feet, kPole: both(() => V(0, 0, 1)), toe: both(() => (v.incline ? nrm(0, inc, 1) : V(0, 0, 1))), items };
    },
    cues: ['Upright posture, relaxed shoulders', 'Heel to toe, natural arm swing', 'Brisk enough that talking takes a little effort'],
    bad: ['Hunching over a phone', 'Holding the treadmill rails'],
  },

  // ── Gym additions ──
  hinge: {
    name: 'Romanian deadlift', muscles: 'hamstrings, glutes, lower back', hl: ['thigh', 'glute'], cam: [0, 0.8, 0], steps: down('Hips back, bar slides down the legs', 'Squeeze the glutes to stand', 2, 1.2, 0.3, 0.5),
    pose(t, k, v) {
      // t = 0 standing tall, t = 1 bottom of the hinge (or the rowing pull for row variants)
      const dl = v.dl || v.rack; const tt = v.rack ? t * 0.55 : t;
      let pel, th;
      if (v.row && v.pendlay) { pel = V(0, 0.8, -0.3); th = 82; }
      else if (v.row) { pel = V(0, 0.86, -0.2); th = v.tbar ? 40 : 45; }
      else if (dl) { pel = lv(V(0, 0.97, 0), V(0, 0.53, -0.3), tt); th = lerp(2, 58, tt); }
      else if (v.swing) { pel = lv(V(0, 0.97, 0), V(0, 0.78, -0.33), t); th = lerp(0, 68, t); }
      else if (v.gm) { pel = lv(V(0, 0.97, 0), V(0, 0.86, -0.28), t); th = lerp(2, 70, t); }
      else { pel = lv(V(0, 0.97, 0), V(0, 0.82, -0.36), t); th = lerp(2, v.one ? 75 : 78, t); }
      const F = frame(pel, lean(th), V(0, -Math.sin(th * D), Math.cos(th * D)));
      const o = 1 - k;
      const hangDown = (i) => F.sh[i].clone().add(V(G[i] * 0.04, -0.555, 0.0));
      let hands;
      if (v.row && v.pendlay) hands = both((g, i) => lv(V(g * 0.24, 0.235, F.sh[i].z), F.at(g * 0.2, 0.16, 0.15), t));
      else if (v.row && v.tbar) hands = both((g, i) => lv(F.sh[i].clone().add(V(-g * 0.12, -0.55, 0.03)), F.at(g * 0.07, 0.2, 0.17), t));
      else if (v.row) hands = both((g, i) => (v.one && i !== k ? F.hip[i].clone().add(V(g * 0.02, -0.2, 0.25)) : lv(hangDown(i), F.at(g * 0.2, 0.14, 0.14), t)));
      else if (v.gm) hands = both((g, i) => F.sh[i].clone().addScaledVector(F.r, g * 0.22).addScaledVector(F.f, -0.1).addScaledVector(F.s, 0.03));
      else if (v.swing) hands = both((g) => lv(F.at(g * 0.03, 0.75, 0.55), V(g * 0.04, 0.42, -0.12), t));
      else if (v.pull) hands = both((g) => lv(F.at(g * 0.03, -0.5, 0.18), V(g * 0.04, 0.33, -0.2), t));
      else hands = both((g, i) => hangDown(i));
      const feet = both((g, i) => (v.one && i === o ? F.hip[i].clone().addScaledVector(F.s, -0.86).add(V(0, 0, 0)) : V(g * (v.swing || v.pull ? 0.2 : 0.13), 0.08, 0.02)));
      if (v.one) feet[o].y = Math.max(feet[o].y, 0.08);
      const items = [];
      if (v.tbar) {
        const mid = lv(hands[0], hands[1], 0.5); const piv = V(0, 0.06, -1.45); const d = mid.clone().sub(piv).normalize();
        items.push(['bar', piv, mid.clone().addScaledVector(d, 0.12), 0.022], ['bar', hands[0], hands[1], 0.016], ['plate', mid.clone().addScaledVector(d, -0.14), d, 0.2], ['ball', piv, 0.06, 'steel']);
      } else if (v.db || v.one) items.push(...dbs(hands, [V(1, 0, 0)]));
      else if (v.swing) items.push(['ball', lv(hands[0], hands[1], 0.5).add(V(0, -0.1, 0)), 0.1, 'dark']);
      else if (v.pull) { const p = V(0, 0.15, -1.05); items.push(pulley(p), ['line', p, lv(hands[0], hands[1], 0.5)], column(0, -1.18, 0.8)); }
      else if (v.gm) items.push(...barbell(F.neck.clone().addScaledVector(F.f, -0.09).addScaledVector(F.s, -0.05).addScaledVector(F.r, -0.3), F.neck.clone().addScaledVector(F.f, -0.09).addScaledVector(F.s, -0.05).addScaledVector(F.r, 0.3), 0.2, 1.6));
      else if (!(v.row && v.one)) items.push(...barbell(hands[0], hands[1], dl ? 0.225 : 0.2, 1.6));
      else items.push(['bar', hands[k].clone().add(V(0, 0, -0.7)), hands[k].clone().add(V(0, -0.1, 0.5)), 0.016], ['plate', hands[k].clone().add(V(0, -0.06, 0.32)), V(0, 0.1, 1).normalize(), 0.2]);
      if (v.rack) items.push(...[-1, 1].flatMap((sx) => [['box', V(sx * 0.55, 0.42, 0.05), [0.06, 0.84, 0.06], 0, 'dark'], ['box', V(sx * 0.55, 0.5, 0.05), [0.1, 0.04, 0.2], 0, 'steel']]));
      return { F, hands, ePole: both((g) => (v.row ? V(g * 0.3, 1, -0.6) : v.gm ? V(g, -1, -0.4) : V(g * 0.3, 0, -1))), feet, kPole: both((g, i) => (v.one && i === o ? V(0, -1, 0) : V(g * 0.2, 0, 1))), toe: both((g, i) => (v.one && i === o ? V(0, -1, -0.2) : V(g * 0.15, 0, 1))), items };
    },
    cues: ['Soft knees, push the hips straight back', 'Bar or weights stay close to the legs', 'Back flat and neutral, chest proud', 'Stop when the hamstrings are stretched, then squeeze the glutes to stand'],
    bad: ['Rounding the lower back to reach lower', 'Bending the knees into a squat', 'Letting the weight drift away from the legs'],
  },
  hang: {
    name: 'Hanging knee raise', muscles: 'abs, hip flexors', hl: ['core'], cam: [0, 1.25, 0], zoom: 1.35, steps: up('Raise', 'Lower slowly', 1, 2, 0.4, 0.4),
    pose(t, k, v) {
      const tt = v.still ? 0 : t;
      if (v.chair) {
        const F = frame(V(0, 1.05, -0.05), lean(-4 * tt), V(0, 0, 1));
        const hands = both((g, i) => F.sh[i].clone().add(V(g * 0.06, -0.28, 0.3)));
        const feet = both((g, i) => lv(F.hip[i].clone().add(V(0, -0.86, 0.06)), F.hip[i].clone().add(V(0, -0.4, 0.44)), tt));
        return { F, hands, ePole: both((g) => V(g * 0.2, -1, -0.3)), feet, kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, -0.3, 1)),
          items: [['box', V(0, 1.15, -0.22), [0.4, 0.75, 0.08], 0, 'pad'], ...[-1, 1].map((sx) => ['box', V(sx * 0.26, 1.2, 0.05), [0.1, 0.08, 0.45], 0, 'pad']), column(0, -0.3, 2.0)] };
      }
      const F = frame(V(0, 1.14, 0), lean(-6 * tt), V(0, 0, 1));
      const hands = both((g) => V(g * 0.25, 2.22, 0.02));
      const feet = both((g, i) => {
        if (v.straight) { const a = lerp(4, 88, tt) * D; return F.hip[i].clone().add(V(0, -Math.cos(a) * 0.87, Math.sin(a) * 0.87)); }
        return lv(F.hip[i].clone().add(V(0, -0.86, 0.06)), F.hip[i].clone().add(V(0, -0.4, 0.44)), tt);
      });
      return { F, hands, ePole: both((g) => V(g, 0, -0.3)), feet, kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, -0.3, 1)),
        items: [['bar', V(-0.62, 2.24, 0.02), V(0.62, 2.24, 0.02), 0.016], column(-0.62, -0.45, 2.3), column(0.62, -0.45, 2.3), ['bar', V(-0.62, 2.24, 0.02), V(-0.62, 2.24, -0.45), 0.03, 'dark'], ['bar', V(0.62, 2.24, 0.02), V(0.62, 2.24, -0.45), 0.03, 'dark']] };
    },
    cues: ['Hang with straight arms, shoulders gently pulled down', 'Curl the hips up, don’t just lift the legs', 'Lower slowly without swinging', 'Bend the knees to make it easier'],
    bad: ['Swinging for momentum', 'Arching the lower back at the bottom', 'Dropping the legs fast'],
  },
  dip: {
    name: 'Parallel bar dip', muscles: 'chest, triceps, front delts', hl: ['pec', 'arm', 'delt'], cam: [0, 1.15, 0], zoom: 1.25, steps: down('Lower slowly', 'Press up', 2, 1, 0.3, 0.4),
    pose(t, k, v) {
      if (v.bench) {
        const F = frame(V(0, lerp(0.47, 0.23, t), -0.2), lean(0), V(0, 0, 1));
        const hands = both((g) => V(g * 0.2, 0.46, -0.33));
        return { F, hands, ePole: both((g) => V(g * 0.2, 0, -1)), feet: both((g) => V(g * 0.14, 0.08, 0.5)), kPole: both(() => V(0, 1, 0.3)), toe: both(() => V(0, 0, 1)),
          items: [['box', V(0, 0.42, -0.45), [0.9, 0.08, 0.36]], ['box', V(0, 0.21, -0.45), [0.06, 0.42, 0.06], 0, 'steel']] };
      }
      const F = frame(V(0, lerp(1.12, 0.83, t), lerp(0.02, -0.04, t)), lean(lerp(10, 22, t)), V(0, 0, 1));
      const hands = both((g) => V(g * 0.26, 1.12, 0.06));
      const feet = both((g, i) => F.hip[i].clone().add(V(-g * 0.02, -0.62, -0.32)));
      const wt = v.weighted ? [['line', F.at(0.12, -0.08, 0.06), F.at(0, -0.36, 0.16)], ['line', F.at(-0.12, -0.08, 0.06), F.at(0, -0.36, 0.16)], ['plate', F.at(0, -0.46, 0.17), F.f, 0.15]] : [];
      return { F, hands, ePole: both((g) => V(g * 0.25, 0, -1)), feet, kPole: both(() => V(0, -0.2, 1)), toe: both(() => V(0, -1, -0.3)),
        items: wt.concat([-1, 1].flatMap((sx) => [['bar', V(sx * 0.26, 1.1, -0.45), V(sx * 0.26, 1.1, 0.45), 0.02], ['box', V(sx * 0.26, 0.55, -0.45), [0.05, 1.1, 0.05], 0, 'dark'], ['box', V(sx * 0.26, 0.55, 0.45), [0.05, 1.1, 0.05], 0, 'dark']])) };
    },
    cues: ['Shoulders down and back, chest up', 'Lower until the upper arms are about parallel', 'Lean forward for chest, stay upright for triceps', 'Press up to straight arms without locking hard'],
    bad: ['Dropping too deep and stressing the shoulders', 'Shrugging the shoulders up', 'Bouncing at the bottom'],
  },
  kickback: {
    name: 'Triceps kickback', muscles: 'triceps', hl: ['arm'], cam: [0, 0.9, 0], steps: up('Extend', 'Return slowly', 1, 1.8, 0.5, 0.4),
    pose(t, k, v) {
      const th = v.cable ? 50 : 65; const F = frame(V(0, 0.86, -0.18), lean(th), V(0, -Math.sin(th * D), Math.cos(th * D)));
      const g = G[k]; const E = F.sh[k].clone().addScaledVector(F.s, -UA * 0.98).addScaledVector(F.r, g * 0.03).addScaledVector(F.f, -0.04);
      const dir = lv(V(0, -1, 0.05), F.s.clone().multiplyScalar(-1), t).normalize();
      const hands = [null, null]; hands[k] = E.clone().addScaledVector(dir, FA);
      const o = 1 - k; hands[o] = v.cable ? F.hip[o].clone().add(V(-g * 0.02, -0.18, 0.28)) : V(-g * 0.14, 0.5, 0.45);
      const items = [];
      if (v.cable) { const p = V(g * 0.1, 0.25, 0.9); items.push(pulley(p), ['line', p, hands[k]], column(g * 0.1, 1.02, 0.9), ['ball', hands[k], 0.03, 'steel']); }
      else items.push(['db', hands[k], V(1, 0, 0)], ['box', V(0, 0.45, 0.55), [0.4, 0.08, 0.6]], ['box', V(0, 0.22, 0.55), [0.05, 0.44, 0.05], 0, 'steel']);
      return { F, hands, ePole: both((gi, i) => (i === k ? F.f.clone().multiplyScalar(-1) : V(gi, 0, 0))), feet: [V(0.14, 0.08, 0.05), V(-0.14, 0.08, -0.1)], kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, 0, 1)), items };
    },
    cues: ['Hinge forward, upper arm pinned parallel to your body', 'Only the forearm moves', 'Straighten fully and squeeze the triceps', 'Return slowly to 90°'],
    bad: ['Swinging the weight', 'Elbow dropping as you extend', 'Going too heavy to straighten the arm'],
  },
  uprow: {
    name: 'Upright row', muscles: 'side delts, traps', hl: ['delt', 'trap'], cam: [0, 1.1, 0], steps: up('Pull up, elbows lead', 'Lower slowly', 1, 2, 0.4, 0.4),
    pose(t, k, v) {
      const F = stand(4);
      const hands = both((g, i) => lv(F.sh[i].clone().add(V(-g * 0.05, -0.53, 0.1)), F.neck.clone().addScaledVector(F.f, 0.13).addScaledVector(F.s, -0.16).addScaledVector(F.r, g * 0.11), t));
      const items = [];
      if (v.cable) { const p = V(0, 0.15, 0.55); items.push(pulley(p), ['line', p, lv(hands[0], hands[1], 0.5)], column(0, 0.68, 0.8), handleBar(hands[0], hands[1], 0.08)); }
      else if (v.db) items.push(...dbs(hands, [V(1, 0, 0)]));
      else items.push(...barbell(hands[0], hands[1], 0.13, 1.2));
      return { F, hands, ePole: both((g) => V(g, 0.6, 0)), ...feetStand(0.14), items };
    },
    cues: ['Wider than shoulder-width grip is kinder to the shoulders', 'Lead with the elbows, out to the sides', 'Stop with the elbows at about shoulder height', 'Lower slowly'],
    bad: ['Narrow grip and pulling to the chin', 'Elbows going above the shoulders', 'Using the hips to swing it up'],
  },
  abduct: {
    name: 'Hip abduction machine', muscles: 'outer glutes', hl: ['glute'], cam: [0, 0.9, 0.1], steps: up('Push out', 'Return slowly', 1, 2, 0.5, 0.4),
    pose(t, k, v) {
      const tt = v.add ? 1 - t : t;
      const F = seated(0.6, -0.05, -8);
      const w = lerp(0.13, 0.36, tt); const pole = (g) => V(g * 0.3, 1, 0.6);
      const feet = both((g) => V(g * (w + 0.04), 0.3, 0.45));
      const knees = both((g, i) => ik(F.hip[i], feet[i], TH, SN, pole(g)).M);
      return { F, hands: both((g) => V(g * 0.3, 0.52, 0.05)), ePole: both((g) => V(g, -1, 0)), feet, kPole: both((g) => pole(g)), toe: both(() => V(0, 0.2, 1)),
        items: [...seatBox(0.48, 0.0, 0.5), backPad(-0.3, 0.9, 8, 0.8), ...both((g, i) => ['box', knees[i].clone().add(V(g * (v.add ? -0.07 : 0.07), 0, 0)), [0.05, 0.16, 0.24], 0, 'pad']), ...both((g) => ['box', V(g * (w + 0.04), 0.26, 0.48), [0.1, 0.03, 0.14], 0, 'steel'])] };
    },
    cues: ['Sit tall against the back pad', 'Push the knees out under control', 'Pause at the end, squeeze', 'Let the pads return slowly'],
    bad: ['Bouncing the weight stack', 'Leaning forward and back to move it', 'Rushing the return'],
  },
  crunch: {
    name: 'Cable crunch', muscles: 'abs', hl: ['core'], cam: [0, 0.75, 0], steps: up('Curl down, ribs to hips', 'Return slowly', 1.2, 1.8, 0.5, 0.4),
    pose(t) {
      const F = frame(V(0, 0.52, -0.05), lean(lerp(12, 62, t)), V(0, -Math.sin(lerp(12, 62, t) * D), Math.cos(lerp(12, 62, t) * D)));
      const hands = both((g) => F.neck.clone().addScaledVector(F.f, 0.08).addScaledVector(F.s, 0.06).addScaledVector(F.r, g * 0.1));
      const p = V(0, 2.1, 0.55); const top = lv(hands[0], hands[1], 0.5).add(V(0, 0.1, 0));
      return { F, hands, ePole: both((g) => V(g * 0.2, -1, 0.5)), feet: both((g) => V(g * 0.12, 0.06, -0.48)), kPole: both(() => V(0, -1, 0.15)), toe: both(() => V(0, 0.1, -1)), head: lv(nrm(0, 0.1, 1), nrm(0, -0.7, 0.6), t).normalize(),
        items: [pulley(p), ['line', p, top], ['rod', top, hands[0], 0.012, 'dark'], ['rod', top, hands[1], 0.012, 'dark'], column(0, 0.68, 2.3), ['box', V(0, 0.006, -0.25), [0.6, 0.012, 0.7], 0, 'mat']] };
    },
    cues: ['Kneel facing the cable, rope by your head', 'Hips stay still, curl the ribs toward the pelvis', 'Breathe out hard as you crunch', 'Return slowly to a stretch'],
    bad: ['Sitting back onto the heels to pull the weight', 'Pulling with the arms', 'Going too heavy to round properly'],
  },
  glutekick: {
    name: 'Cable glute kickback', muscles: 'glutes', hl: ['glute'], cam: [0, 0.9, 0], alt: 1, steps: up('Kick back, squeeze', 'Return slowly', 1, 1.8, 0.5, 0.4),
    pose(t, k) {
      const F = stand(18, 0.95, -0.05); const g = G[k];
      const feet = both((gi, i) => (i === k ? lv(V(gi * 0.1, 0.12, 0.02), V(gi * 0.12, 0.42, -0.62), t) : V(gi * 0.11, 0.08, 0.05)));
      const p = V(g * 0.1, 0.12, 0.7);
      return { F, hands: both((gi) => V(gi * 0.15, 1.2, 0.6)), ePole: both((gi) => V(gi, -1, 0)), feet, kPole: both(() => V(0, 0, 1)), toe: both((gi, i) => (i === k ? V(0, -0.6, -0.4) : V(0, 0, 1))),
        items: [pulley(p), ['line', p, feet[k]], column(0, 0.75, 2.2), ['box', V(0, 1.2, 0.68), [0.5, 0.04, 0.04], 0, 'steel']] };
    },
    cues: ['Hold the frame, slight forward lean, brace', 'Kick the leg back by squeezing the glute', 'Stop before the lower back arches', 'Return slowly, keep tension'],
    bad: ['Arching the lower back to kick higher', 'Swinging the leg', 'Turning the hips open'],
  },

  // ── Last gym demos ──
  dbfly: {
    name: 'Dumbbell fly', muscles: 'chest, front delts', hl: ['pec', 'delt'], cam: [0, 0.75, 0], steps: down('Open wide to a stretch', 'Hug them back together', 2, 1.2, 0.4, 0.4),
    pose(t, k, v) {
      const al = v.incline ? 30 : 0; const s = V(0, Math.sin(al * D), -Math.cos(al * D)); const f = V(0, Math.cos(al * D), Math.sin(al * D));
      const F = frame(v.incline ? V(0, 0.6, 0.22) : V(0, 0.57, 0.25), s, f);
      const a = lerp(6, 78, t) * D; const R = 0.5;
      const hands = both((g, i) => F.sh[i].clone().addScaledVector(F.r, g * Math.sin(a) * R).addScaledVector(F.f, Math.cos(a) * R).addScaledVector(F.s, -0.04));
      const items = [...dbs(hands, [F.s])];
      if (v.incline) items.push(...seatBox(0.45, 0.25, 0.36), ['obox', F.at(0, 0.3, -0.13), [0.32, 0.85, 0.08], [F.r, F.s, F.f]]); else items.push(...flatBench());
      return { F, hands, ePole: both((g) => V().addScaledVector(F.r, g).addScaledVector(F.f, -0.3).addScaledVector(F.s, -0.6)), feet: both((g) => V(g * 0.26, 0.08, 0.6)), kPole: both((g) => V(g * 0.2, 1, 0.3)), toe: both((g) => V(g * 0.2, 0, 1)), items };
    },
    cues: ['Shoulder blades pinned, slight bend in the elbows', 'Open wide in an arc until the chest stretches', 'Keep the elbow bend the same the whole way', 'Squeeze the weights back up over the chest'],
    bad: ['Bending the elbows into a press', 'Dropping too low and straining the shoulders', 'Going too heavy'],
  },
  sissy: {
    name: 'Sissy squat', muscles: 'quads', hl: ['thigh'], cam: [0, 0.8, 0], steps: down('Knees forward, lean back', 'Drive back up', 2, 1.2, 0.3, 0.4),
    pose(t) {
      const knee = V(0, lerp(0.5, 0.32, t), lerp(0.04, 0.3, t));
      const th = lerp(0, -38, t) * D; const dir = V(0, Math.cos(th), Math.sin(th));
      const pel = knee.clone().addScaledVector(dir, 0.44);
      const F = frame(pel, dir, V(0, -Math.sin(th), Math.cos(th)));
      const hands = [V(0.42, 1.0, 0.1), F.at(-0.06, 0.38, 0.14)];
      return { F, hands, ePole: [V(1, -0.4, 0), V(-0.3, -1, 0.2)], feet: both((g) => V(g * 0.12, 0.1, 0.02)), kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, -0.4, 1)), items: [['box', V(0.48, 0.55, 0.1), [0.05, 1.1, 0.05], 0, 'dark']] };
    },
    cues: ['Hold a post for balance, rise onto the balls of the feet', 'Knees travel forward while hips stay extended', 'Body leans back in a straight line from knees to head', 'Go only as deep as your knees allow'],
    bad: ['Sitting the hips back into a normal squat', 'Dropping fast onto the knees', 'Bending at the waist'],
  },
  backext: {
    name: '45° back extension', muscles: 'glutes, hamstrings, lower back', hl: ['glute', 'thigh'], cam: [0, 0.8, 0], steps: up('Raise to a straight line', 'Lower slowly', 1.2, 2, 0.6, 0.4),
    pose(t) {
      const legDir = nrm(0, 1, 1); const foot = V(0, 0.22, -0.62);
      const hipC = foot.clone().addScaledVector(legDir, 0.88);
      const sp = lv(nrm(0, -1, 0.35), legDir, t).normalize();
      const F = frame(hipC.clone().addScaledVector(sp, 0.04), sp, V().crossVectors(V(1, 0, 0), sp).normalize());
      const hands = both((g) => F.at(g * 0.07, 0.38, 0.14));
      return { F, hands, ePole: both((g) => V(g, 0, 0)), feet: both((g) => V(g * 0.12, 0.22, -0.62)), kPole: both(() => V(0, -1, 0.3)), toe: both(() => V(0, 0.6, 0.6)),
        items: [['obox', hipC.clone().add(V(0, -0.1, 0.12)), [0.4, 0.08, 0.32], [V(1, 0, 0), nrm(0, 1, 1), nrm(0, 1, -1)]], ['box', V(0, 0.18, -0.6), [0.42, 0.04, 0.3], 45 * D, 'steel'], ['box', V(0, 0.45, -0.2), [0.08, 0.9, 0.08], -45 * D, 'dark']] };
    },
    cues: ['Pad at the hip crease so you hinge freely', 'Hinge down with a flat back', 'Squeeze the glutes to rise to a straight line', 'Stop at straight, never arch past it'],
    bad: ['Overextending at the top', 'Rounding and unrounding the spine', 'Swinging up fast'],
  },
  ghr: {
    name: 'Glute-ham raise', muscles: 'hamstrings, glutes', hl: ['thigh', 'glute'], cam: [0, 0.85, 0], steps: down('Lower forward slowly', 'Pull back up with the hamstrings', 2.4, 1.2, 0.3, 0.4),
    pose(t) {
      const knee = V(0, 0.92, 0.02);
      const a = lerp(5, 70, t) * D; const dir = V(0, Math.cos(a), Math.sin(a));
      const pel = knee.clone().addScaledVector(dir, 0.46);
      const F = frame(pel, dir, V(0, -Math.sin(a), Math.cos(a)));
      return { F, hands: both((g) => F.at(g * 0.07, 0.38, 0.14)), ePole: both((g) => V(g, 0, 0)), feet: both((g) => V(g * 0.11, 1.02, -0.4)), kPole: both(() => V(0, -1, 0.4)), toe: both(() => V(0, -0.2, -1)),
        items: [['box', V(0, 0.86, 0.06), [0.4, 0.1, 0.3], 0, 'pad'], ['box', V(0, 1.08, -0.42), [0.36, 0.08, 0.08], 0, 'pad'], ['box', V(0, 0.43, -0.15), [0.1, 0.86, 0.1], 0, 'dark']] };
    },
    cues: ['Knees on the pad, feet locked under the rollers', 'Hips straight, body in one line from the knees', 'Lower forward slowly as far as you can control', 'Curl back up with the hamstrings; push off the floor if needed'],
    bad: ['Bending at the hips', 'Dropping fast at the bottom', 'Arching the lower back'],
  },
  tib: {
    name: 'Tibialis raise', muscles: 'shins (tibialis)', hl: ['calf'], cam: [0, 0.6, 0.1], steps: up('Lift the toes', 'Lower slowly', 0.8, 1.5, 0.4, 0.3),
    pose(t) {
      const F = frame(V(0, 0.93, -0.27), lean(-10), V(0, 0, 1));
      return { F, hands: hang(F), ePole: both((g) => V(g, 0, -1)), feet: both((g) => V(g * 0.12, 0.08, 0.2)), kPole: both(() => V(0, 0, 1)), toe: both(() => lv(V(0, -0.1, 1), V(0, 0.75, 1), t).normalize()),
        items: [['box', V(0, 1.1, -0.45), [1.2, 2.2, 0.06], 0, 'wood']] };
    },
    cues: ['Back against a wall, heels about a foot forward', 'Pull the toes up as high as they go', 'Pause, then lower slowly', 'Keep the legs straight'],
    bad: ['Bouncing the toes', 'Bending the knees', 'Short range'],
  },
  abwheel: {
    name: 'Ab wheel rollout', muscles: 'abs, lats', hl: ['core', 'lat'], cam: [0, 0.4, 0.15], low: 1, steps: down('Roll out, ribs down', 'Pull back with the abs', 2, 1.2, 0.3, 0.4),
    pose(t) {
      const knee = V(0, 0.06, -0.4);
      const thA = lerp(60, 22, t) * D; const thighDir = V(0, Math.sin(thA), Math.cos(thA));
      const pel = knee.clone().addScaledVector(thighDir, 0.44);
      const sp = lv(nrm(0, 0.3, 1), nrm(0, 0.36, 1), t).normalize();
      const F = frame(pel, sp, V(0, -sp.z, sp.y));
      const wz = lerp(0.42, 0.98, t); const hands = both((g) => V(g * 0.1, 0.1, wz));
      return { F, hands, ePole: both((g) => V(g * 0.5, 1, 0)), feet: both((g) => V(g * 0.1, 0.06, -0.84)), kPole: both(() => V(0, -1, 0.1)), toe: both(() => V(0, 0.1, -1)),
        items: [['ball', V(0, 0.1, wz), 0.09, 'dark'], ['bar', V(-0.15, 0.1, wz), V(0.15, 0.1, wz), 0.012], ['box', V(0, 0.006, -0.2), [0.6, 0.012, 1.6], 0, 'mat']] };
    },
    cues: ['Start on your knees, wheel under the shoulders', 'Ribs down and glutes squeezed before you roll', 'Roll out only as far as the lower back stays flat', 'Pull back with the abs, not the hips'],
    bad: ['Lower back sagging at full stretch', 'Hips leading on the way back', 'Going further than you can control'],
  },
  chop: {
    name: 'Cable woodchop', muscles: 'obliques, core', hl: ['core'], cam: [0, 1.05, 0], steps: [['Chop down across the body', 1.1, 0, 1], ['Return slowly', 1.6, 1, 0], ['Reset', 0.3, 0, 0]],
    pose(t) {
      const r = lerp(35, -30, t) * D; const F = frame(V(0, 0.95 - 0.04 * t, 0), lean(3), V(Math.sin(r), 0, Math.cos(r)));
      const hp = lv(V(0.55, 1.62, 0.28), V(-0.38, 0.78, 0.36), t);
      const hands = both((g) => hp.clone().add(V(0, g * 0.03, 0)));
      const p = V(1.05, 2.0, 0.05);
      return { F, hands, ePole: both((g) => V(g * 0.3, -1, 0)), feet: both((g) => V(g * 0.24, 0.08, 0)), kPole: both((g) => V(g * 0.3, 0, 1)), toe: both((g) => V(g * 0.3, 0, 1)),
        items: [pulley(p), ['line', p, hp], column(1.17, 0.05, 2.2), ['ball', hp, 0.035, 'steel']] };
    },
    cues: ['Stand side-on to a high cable, feet wide', 'Arms long, rotate through the hips and upper back', 'Chop diagonally down across the body', 'Control it back up, core braced'],
    bad: ['Pulling with the arms', 'Twisting only at the lower back', 'Rushing the return'],
  },
  revcrunch: {
    name: 'Reverse crunch', muscles: 'lower abs', hl: ['core'], cam: [0, 0.35, 0], low: 1, steps: up('Curl the hips up', 'Lower slowly', 1, 2, 0.4, 0.4),
    pose(t) {
      const tilt = lerp(0, 0.35, t);
      const F = frame(V(0, 0.12 + 0.07 * t, 0.05 - 0.05 * t), nrm(0, -tilt * 0.4, -1), V(0, 1, tilt * 0.3));
      const feet = both((g, i) => F.hip[i].clone().add(V(0, lerp(0.42, 0.62, t), lerp(0.42, 0.12, t))));
      return { F, hands: both((g) => V(g * 0.3, 0.045, -0.05)), ePole: both((g) => V(g, 1, 0)), feet, kPole: both(() => V(0, 1, 0.6)), toe: both(() => V(0, 0.3, 1)), items: [['box', V(0, 0.006, 0), [0.7, 0.012, 1.9], 0, 'mat']] };
    },
    cues: ['Lie down, knees bent at 90° above the hips', 'Curl the hips off the floor by tilting the pelvis', 'Knees travel toward the chest', 'Lower slowly, no swinging'],
    bad: ['Swinging the legs for momentum', 'Pushing with the hands', 'Arching the lower back on the way down'],
  },
  declcrunch: {
    name: 'Decline crunch', muscles: 'abs', hl: ['core'], cam: [0, 0.6, 0.1], steps: up('Curl up', 'Lower slowly', 1, 2, 0.4, 0.4),
    pose(t) {
      const a = lerp(-18, 42, t) * D; const sp = V(0, Math.sin(a), -Math.cos(a));
      const F = frame(V(0, 0.62, 0.15), sp, V(0, Math.cos(a), Math.sin(a)));
      return { F, hands: both((g) => F.at(g * 0.07, 0.38, 0.14)), ePole: both((g) => V(g, 0, 0)), feet: both((g) => V(g * 0.1, 0.62, 0.72)), kPole: both(() => V(0, 1, 0.1)), toe: both(() => V(0, -0.3, 1)),
        items: [['obox', V(0, 0.52, 0.0), [0.32, 0.08, 1.3], [V(1, 0, 0), nrm(0, 0.33, 1).cross(V(1, 0, 0)).multiplyScalar(-1).normalize(), nrm(0, 0.33, 1)]], ['box', V(0, 0.68, 0.74), [0.36, 0.08, 0.08], 0, 'pad'], ['box', V(0, 0.3, 0.3), [0.06, 0.6, 0.06], 0, 'steel']] };
    },
    cues: ['Feet hooked, head lower than the hips', 'Curl the ribs toward the pelvis, chin tucked', 'Come up about halfway, not all the way', 'Lower slowly under control'],
    bad: ['Yanking on the neck', 'Sitting all the way up with the hip flexors', 'Dropping back fast'],
  },
  twist: {
    name: 'Russian twist', muscles: 'obliques', hl: ['core'], cam: [0, 0.45, 0.1], low: 1, steps: [['Turn to one side', 0.8, 0.5, 0], ['Turn to the other', 1.4, 0, 1], ['Back to centre', 0.8, 1, 0.5]],
    pose(t) {
      const r = lerp(-38, 38, t) * D; const back = 40 * D;
      const sp = V(0, Math.cos(back), -Math.sin(back));
      const fwd0 = V(Math.sin(r), 0, Math.cos(r));
      const F = frame(V(0, 0.15, -0.05), sp, fwd0);
      const c = F.neck.clone().addScaledVector(F.f, 0.36).addScaledVector(F.s, -0.3);
      const hands = both((g) => c.clone().addScaledVector(F.r, g * 0.06));
      return { F, hands, ePole: both((g) => V(g, -1, 0)), feet: both((g) => V(g * 0.12, 0.08, 0.52)), kPole: both(() => V(0, 1, 0.3)), toe: both(() => V(0, 0, 1)),
        items: [['plate', c, F.f, 0.14], ['box', V(0, 0.006, 0), [0.7, 0.012, 1.4], 0, 'mat']] };
    },
    cues: ['Sit leaning back, chest up, feet on the floor', 'Rotate the shoulders side to side, not just the arms', 'Move slowly and breathe', 'Feet down if your back complains'],
    bad: ['Rounding the lower back', 'Flinging the weight', 'Only moving the arms'],
  },

  // ── Home cardio ──
  jack: {
    name: 'Jumping jacks', muscles: 'cardio', hl: [], cam: [0, 1.1, 0], zoom: 1.2, steps: [['Out, arms up', 0.42, 0, 1], ['In, arms down', 0.42, 1, 0]],
    pose(t, k, v, clock) {
      const side = Math.floor(clock / 0.84) % 2; const hop = v.step ? 0 : 0.05 * Math.sin(Math.PI * t);
      const F = stand(0, 0.97 - 0.03 * t + hop);
      const a = lerp(12, 165, t) * D; const R = 0.54;
      const hands = both((g, i) => F.sh[i].clone().add(V(g * Math.sin(a) * R, -Math.cos(a) * R, 0.04)));
      const feet = both((g, i) => (v.step ? (i === side ? V(g * lerp(0.12, 0.42, t), 0.08 + 0.05 * Math.sin(Math.PI * t), 0) : V(g * 0.12, 0.08, 0)) : V(g * lerp(0.12, 0.36, t), 0.08 + hop, 0)));
      return { F, hands, ePole: both((g) => V(g * 0.3, -0.2, -1)), feet, kPole: both((g) => V(g * 0.3, 0, 1)), toe: both((g) => V(g * 0.2, 0, 1)) };
    },
    cues: ['Land soft on the balls of your feet', 'Arms all the way overhead', 'Stay tall, steady rhythm', 'Step jacks instead if your back or knees complain'],
    bad: ['Landing flat and heavy', 'Half-height arms', 'Knees caving in on landing'],
  },
  rope: {
    name: 'Jump rope', muscles: 'cardio, calves', hl: ['calf'], cam: [0, 0.95, 0], steps: [['Small hops, wrists turn the rope', 1.8, 0, 1]],
    pose(t, k, v, clock) {
      const th = clock * 2 * Math.PI / 0.5; const hop = 0.045 * Math.max(0, Math.cos(th));
      const F = stand(2, 0.97 + hop);
      const hands = both((g, i) => F.sh[i].clone().add(V(g * 0.2, -0.47, 0.12)).add(V(g * 0.03 * Math.cos(th), 0.03 * Math.sin(th), 0)));
      const P = V(0, 0.95 - 0.9 * Math.cos(th), 0.5 * Math.sin(th));
      return { F, hands, ePole: both((g) => V(g * 0.4, -0.3, -1)), feet: both((g) => V(g * 0.09, 0.08 + hop, 0.02)), kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, -0.15, 1)),
        items: [['line', hands[0], P], ['line', P, hands[1]]] };
    },
    cues: ['Low hops, just enough to clear the rope', 'Turn the rope with the wrists, not the arms', 'Elbows close to the sides', 'Land on the balls of your feet'],
    bad: ['Jumping high', 'Big arm circles', 'Landing on the heels'],
  },
  knees: {
    name: 'High knees', muscles: 'cardio, hip flexors, calves', hl: ['thigh'], cam: [0, 0.95, 0], steps: [['Quick feet, knees up', 2.4, 0, 1]],
    pose(t, k, v, clock) {
      const per = v.march ? 1.4 : 0.56; const ph = clock * 2 * Math.PI / per;
      const F = frame(V(0, 0.96 + (v.march ? 0 : 0.02 * Math.abs(Math.sin(ph))), 0), lean(v.kick ? 6 : 1), V(0, 0, 1));
      const lift = (i) => Math.max(0, Math.sin(ph + (i ? Math.PI : 0)));
      const feet = both((g, i) => { const L = lift(i); return v.kick ? lv(V(g * 0.12, 0.08, 0.02), V(g * 0.11, 0.74, -0.28), L) : lv(V(g * 0.12, 0.08, 0.02), V(g * 0.12, v.march ? 0.42 : 0.5, v.march ? 0.32 : 0.36), L); });
      const hands = both((g, i) => { const sw = Math.sin(ph + (i ? 0 : Math.PI)); return F.sh[i].clone().add(V(g * 0.06, -0.3 + 0.06 * sw, 0.14 + 0.16 * sw)); });
      return { F, hands, ePole: both(() => V(0, -0.4, -1)), feet, kPole: both(() => (v.kick ? V(0, -1, 0.3) : V(0, 0, 1))), toe: both((g, i) => (v.kick ? lv(V(0, 0, 1), V(0, 0.4, -1), lift(i)) : V(0, -0.2 * lift(i), 1))) };
    },
    cues: ['Stay tall, don’t lean back', 'Knees up to hip height', 'Opposite arm drives with each knee', 'Light, quick steps on the balls of the feet'],
    bad: ['Leaning back to lift the knees', 'Stomping down', 'Arms hanging still'],
  },
  climber: {
    name: 'Mountain climbers', muscles: 'core, hip flexors, shoulders', hl: ['core', 'thigh'], cam: [0, 0.35, -0.05], low: 1, alt: 1, steps: [['Drive the knee in', 0.5, 0, 1], ['Step it back', 0.45, 1, 0]],
    pose(t, k) {
      const ankY = 0.09, sh = 0.58; const th = Math.asin((sh + 0.03 - ankY) / 1.44); const base = V(0, ankY, -0.72); const dir = V(0, Math.sin(th), Math.cos(th));
      const F = frame(base.clone().addScaledVector(dir, 0.92), dir, V(0, -Math.cos(th), Math.sin(th)));
      const hz = base.z + Math.cos(th) * 1.44 + 0.02;
      const feet = both((g, i) => (i === k ? lv(V(g * 0.12, ankY, base.z), V(g * 0.1, 0.2, F.pelvis.z - 0.02), t) : V(g * 0.12, ankY, base.z)));
      return { F, hands: both((g) => V(g * 0.2, 0.045, hz)), ePole: both((g) => V(g * 0.5, 0.6, -0.7)), feet, kPole: both((g, i) => (i === k ? V(0, -1, 0.6) : V(0, -1, 0))), toe: both(() => V(0, -0.9, -0.4)) };
    },
    cues: ['Hands under the shoulders, body in a straight line', 'Bring one knee toward the chest, then step it back', 'Hips stay level with the shoulders', 'Slow and controlled is kinder to the back'],
    bad: ['Hips bouncing up and down', 'Shoulders drifting behind the hands', 'Rushing so the back sags'],
  },
  skater: {
    name: 'Skater hops', muscles: 'glutes, quads, cardio', hl: ['glute', 'thigh'], cam: [0, 0.85, 0], zoom: 1.15, alt: 1, steps: [['Bound sideways', 0.45, 0, 1], ['Land soft, balance', 0.4, 1, 1]],
    pose(t, k) {
      const g = G[k]; const lead = k, trail = 1 - k; const hop = 0.1 * Math.sin(Math.PI * t);
      const x = lerp(-0.32, 0.32, t) * g;
      const F = frame(V(x, 0.84 + hop + 0.06 * Math.sin(Math.PI * t), 0), lean(22 - 12 * Math.sin(Math.PI * t)), V(0, 0, 1));
      const plantA = V(-0.42 * g, 0.08, 0.06), behindA = V(-0.27 * g, 0.2, -0.34);
      const plantB = V(0.42 * g, 0.08, 0.06), behindB = V(0.27 * g, 0.2, -0.34);
      const feet = [null, null];
      feet[lead] = lv(behindA, plantB, t).add(V(0, hop, 0)); feet[trail] = lv(plantA, behindB, t).add(V(0, hop, 0));
      const hands = both((gi, i) => F.sh[i].clone().add(V(gi * 0.05 - g * 0.22 * (2 * t - 1) * (i === trail ? 1 : -0.4), -0.42, 0.2)));
      return { F, hands, ePole: both(() => V(0, -0.3, -1)), feet, kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, 0, 1)) };
    },
    cues: ['Bound sideways and land soft on one leg', 'The other leg sweeps behind, toe lightly touching', 'Sink into the hip on landing, chest up', 'Start with small hops'],
    bad: ['Knee caving in on landing', 'Landing stiff-legged', 'Hopping too far before you can balance'],
  },
  box: {
    name: 'Shadow boxing', muscles: 'shoulders, core, cardio', hl: ['delt', 'core'], cam: [0, 1.05, 0], alt: 1, steps: [['Punch', 0.22, 0, 1], ['Back to guard', 0.28, 1, 0], ['Bounce', 0.3, 0, 0]],
    pose(t, k, v, clock) {
      const r = (k ? 1 : -1) * 0.18 * t; const b = 0.012 * Math.sin(clock * 12);
      const F = frame(V(0, 0.93 + b, 0), lean(6), V(Math.sin(r), 0, Math.cos(r)));
      const guard = (i) => F.neck.clone().addScaledVector(F.f, 0.2).addScaledVector(F.s, -0.02).addScaledVector(F.r, G[i] * 0.09);
      const punch = (i) => F.sh[i].clone().addScaledVector(F.f, 0.54).addScaledVector(F.r, -G[i] * 0.12);
      const hands = both((g, i) => (i === k ? lv(guard(i), punch(i), t) : guard(i)));
      return { F, hands, ePole: both((g) => V(g, -1, 0)), feet: [V(0.13, 0.08 + b, 0.18), V(-0.13, 0.08 + b, -0.18)], kPole: both(() => V(0, 0, 1)), toe: [V(0.1, 0, 1), V(-0.4, 0, 1)] };
    },
    cues: ['Staggered stance, knees soft, light on your feet', 'Hands back to the chin after every punch', 'Turn the hips and shoulders into each punch', 'Breathe out on every punch'],
    bad: ['Dropping the hands', 'Locking the elbows hard', 'Flat-footed and still'],
  },
  burpee: {
    name: 'Burpee (step-back)', muscles: 'full body, cardio', hl: ['thigh', 'pec', 'core'], cam: [0, 0.6, -0.2], zoom: 1.15,
    steps: [['Squat, hands to the floor', 0.9, 0, 0.5], ['Step back to a plank', 1.0, 0.5, 1], ['Hold the plank', 0.4, 1, 1], ['Step in', 1.0, 1, 0.5], ['Stand up', 0.9, 0.5, 0]],
    pose(t) {
      const th = Math.asin((0.61 - 0.09) / 1.44); const pdir = V(0, Math.sin(th), Math.cos(th)); const pbase = V(0, 0.09, 0.33 - 1.44 * Math.cos(th));
      const K = [
        { pel: V(0, 0.97, 0), s: V(0, 1, 0), f: V(0, 0, 1), hands: both((g) => V(g * 0.24, 0.92, 0.04)), feet: both((g) => V(g * 0.13, 0.08, 0)), ep: both(() => V(0, 0, -1)), kp: both(() => V(0, 0, 1)), toe: both(() => V(0, 0, 1)) },
        { pel: V(0, 0.45, -0.22), s: nrm(0, 0.3, 1), f: nrm(0, -1, 0.3), hands: both((g) => V(g * 0.2, 0.045, 0.37)), feet: both((g) => V(g * 0.15, 0.08, 0)), ep: both((g) => V(g, 0.3, -0.5)), kp: both((g) => V(g * 0.3, 0, 1)), toe: both(() => V(0, 0, 1)) },
        { pel: pbase.clone().addScaledVector(pdir, 0.92), s: pdir, f: V(0, -Math.cos(th), Math.sin(th)), hands: both((g) => V(g * 0.2, 0.045, 0.37)), feet: both((g) => V(g * 0.13, 0.09, pbase.z)), ep: both((g) => V(g * 0.8, 0.6, -0.7)), kp: both(() => V(0, -1, 0)), toe: both(() => V(0, -0.9, -0.4)) },
      ];
      const seg = t < 0.5 ? 0 : 1; const u = seg ? (t - 0.5) * 2 : t * 2; const A = K[seg], B = K[seg + 1];
      const F = frame(lv(A.pel, B.pel, u), lv(A.s, B.s, u).normalize(), lv(A.f, B.f, u).normalize());
      const hands = both((g, i) => lv(A.hands[i], B.hands[i], u).add(V(0, 0, seg ? 0 : 0.15 * Math.sin(Math.PI * u))));
      const feet = both((g, i) => { if (!seg) return lv(A.feet[i], B.feet[i], u); const w = Math.min(1, Math.max(0, (u - (i ? 0.45 : 0)) / 0.55)); return lv(A.feet[i], B.feet[i], w).add(V(0, 0.07 * Math.sin(Math.PI * w), 0)); });
      const mix = (a, b) => both((g, i) => lv(a[i], b[i], u));
      return { F, hands, ePole: mix(A.ep, B.ep), feet, kPole: mix(A.kp, B.kp), toe: mix(A.toe, B.toe) };
    },
    cues: ['Squat down and put the hands flat on the floor', 'Step back one foot at a time to a straight plank', 'Step back in, then stand tall', 'Add the jump and push-up only when this feels easy'],
    bad: ['Rounding the back to reach the floor', 'Hips sagging in the plank', 'Rushing so form falls apart'],
  },
  // ── Home core ──
  taps: {
    name: 'Plank shoulder taps', muscles: 'core, shoulders', hl: ['core', 'delt'], cam: [0, 0.35, -0.05], low: 1, alt: 1, steps: [['Tap the opposite shoulder', 0.6, 0, 1], ['Hand back down', 0.5, 1, 0], ['Steady', 0.3, 0, 0]],
    pose(t, k) {
      const ankY = 0.09, sh = 0.57; const th = Math.asin((sh + 0.03 - ankY) / 1.44); const base = V(0, ankY, -0.72); const dir = V(0, Math.sin(th), Math.cos(th));
      const F = frame(base.clone().addScaledVector(dir, 0.92), dir, V(0, -Math.cos(th), Math.sin(th)));
      const hz = base.z + Math.cos(th) * 1.44 + 0.02;
      const hands = both((g, i) => (i === k ? lv(V(g * 0.2, 0.045, hz), F.sh[1 - i].clone().add(V(0, -0.05, 0.06)), t) : V(g * 0.2, 0.045, hz)));
      return { F, hands, ePole: both((g, i) => (i === k ? V(g, 0.3, 0) : V(g * 0.5, 0.6, -0.7))), feet: both((g) => V(g * 0.22, ankY, base.z)), kPole: both(() => V(0, -1, 0)), toe: both(() => V(0, -0.9, -0.4)) };
    },
    cues: ['High plank, feet wider than the hips', 'Lift one hand to tap the opposite shoulder', 'Hips stay still, no rocking side to side', 'Squeeze the glutes and brace'],
    bad: ['Hips swaying with every tap', 'Hips piked up high', 'Rushing the taps'],
  },
  hollow: {
    name: 'Hollow hold', muscles: 'abs', hl: ['core'], cam: [0, 0.3, 0], low: 1, steps: HOLD,
    pose(t) {
      const F = frame(V(0, 0.12, 0.05), nrm(0, lerp(0.2, 0.23, t), -1), V(0, 1, 0));
      const hands = both((g, i) => F.sh[i].clone().addScaledVector(F.s, 0.54).add(V(g * 0.05, 0.03, 0)));
      return { F, hands, ePole: both((g) => V(g, 0, 0)), feet: both((g) => V(g * 0.07, lerp(0.26, 0.24, t), 0.92)), kPole: both(() => V(0, 1, 0)), toe: both(() => V(0, 0.3, 1)), items: [['box', V(0, 0.006, 0.1), [0.7, 0.012, 1.9], 0, 'mat']] };
    },
    cues: ['Lower back pressed into the floor', 'Shoulders and legs just off the floor', 'Arms long by the ears, or by the sides to make it easier', 'Bend the knees if the back lifts'],
    bad: ['Lower back arching off the floor', 'Holding the breath', 'Legs so low the back takes over'],
  },
  heeltap: {
    name: 'Heel taps (lying)', muscles: 'deep core', hl: ['core'], cam: [0, 0.35, 0], low: 1, alt: 1, steps: [['Lower one heel to tap', 1.2, 0, 1], ['Back to 90°', 1, 1, 0]],
    pose(t, k) {
      const F = frame(V(0, 0.12, 0.05), V(0, 0, -1), V(0, 1, 0));
      const feet = both((g, i) => { const tuck = F.hip[i].clone().addScaledVector(F.f, 0.42).addScaledVector(F.s, -0.42); return i === k ? lv(tuck, V(g * 0.1, 0.08, 0.55), t) : tuck; });
      return { F, hands: both((g) => V(g * 0.3, 0.045, -0.05)), ePole: both((g) => V(g, 1, 0)), feet, kPole: both(() => V(0, 1, 0.4)), toe: both(() => V(0, 0.3, 1)), items: [['box', V(0, 0.006, 0.1), [0.7, 0.012, 1.9], 0, 'mat']] };
    },
    cues: ['Knees over hips, bent to 90°', 'Lower back flat on the floor', 'Lower one heel to tap the floor, keep the knee angle', 'Alternate sides, breathe out as you lower'],
    bad: ['Lower back arching', 'Straightening the leg', 'Rushing'],
  },
  superman: {
    name: 'Superman hold', muscles: 'back extensors, glutes', hl: ['glute', 'core'], cam: [0, 0.3, 0], low: 1, steps: up('Lift arms and legs a little', 'Lower slowly', 1, 1.5, 2, 0.6),
    pose(t) {
      const F = frame(V(0, 0.13 + 0.015 * t, 0), nrm(0, lerp(0.03, 0.16, t), 1), V(0, -1, 0));
      const hands = both((g, i) => F.sh[i].clone().add(V(g * 0.12, lerp(-0.08, 0.06, t), 0.52)));
      return { F, hands, ePole: both(() => V(0, 1, 0)), feet: both((g) => V(g * 0.12, lerp(0.07, 0.18, t), -0.86)), kPole: both(() => V(0, -1, 0)), toe: both(() => V(0, -0.3, -1)), head: nrm(0, 0.05, 1), items: [['box', V(0, 0.006, 0), [0.7, 0.012, 1.9], 0, 'mat']] };
    },
    cues: ['Lift only a few centimetres', 'Squeeze the glutes, neck long, eyes on the floor', 'Hold and breathe, then lower slowly', 'Skip it on days your back is sore'],
    bad: ['Cranking the head up', 'Lifting as high as possible', 'Holding the breath'],
  },
  // ── Stretching and mobility ──
  circles: {
    name: 'Arm circles', muscles: 'shoulders (warm-up)', hl: ['delt'], cam: [0, 1.1, 0], zoom: 1.1, steps: [['Small circles, growing bigger', 3, 0, 1]],
    pose(t, k, v, clock) {
      const F = stand(0); const ph = clock * 2 * Math.PI / 0.8; const rr = 0.04 + 0.08 * t;
      const hands = both((g, i) => F.sh[i].clone().add(V(g * 0.53, rr * Math.sin(ph), rr * Math.cos(ph))));
      return { F, hands, ePole: both(() => V(0, -1, 0)), ...feetStand(0.14) };
    },
    cues: ['Arms straight out at shoulder height', 'Start small, let the circles grow', 'Shoulders stay down, away from the ears', 'Reverse direction halfway'],
    bad: ['Shrugging', 'Swinging wildly from the start'],
  },
  catcow: {
    name: 'Cat-cow', muscles: 'spine mobility', hl: ['core'], cam: [0, 0.55, 0], steps: [['Round the back up (cat)', 2, 0, 1], ['Pause', 0.6, 1, 1], ['Belly drops, look forward (cow)', 2, 1, 0], ['Pause', 0.6, 0, 0]],
    pose(t) {
      const F = frame(V(0, lerp(0.6, 0.66, t), -0.26), nrm(0, lerp(0.12, -0.08, t), 1), V(0, -1, 0.04));
      return { F, hands: both((g) => V(g * 0.19, 0.045, 0.27)), ePole: both(() => V(0, 0, -1)), feet: both((g) => V(g * 0.1, 0.08, -0.72)), kPole: both(() => V(0, -1, 0.2)), toe: both(() => V(0, -0.3, -1)),
        head: lv(nrm(0, 0.55, 1), nrm(0, -0.85, 0.4), t).normalize(), items: [['box', V(0, 0.006, -0.2), [0.7, 0.012, 1.9], 0, 'mat']] };
    },
    cues: ['Hands under shoulders, knees under hips', 'Breathe out, round the whole back up and tuck the chin', 'Breathe in, let the belly drop and look forward', 'Slow, in a range that feels easy'],
    bad: ['Forcing the end positions', 'Moving only the neck', 'Rushing'],
  },
  child: {
    name: 'Child’s pose', muscles: 'lats, lower back, hips', hl: ['lat', 'glute'], cam: [0, 0.3, 0.1], low: 1, steps: [['Breathe in', 3, 0, 1], ['Breathe out, sink back', 3, 1, 0]],
    pose(t) {
      const F = frame(V(0, 0.29, lerp(-0.31, -0.34, t)), nrm(0, -0.24, 1), V(0, -1, 0.24));
      return { F, hands: both((g) => V(g * 0.16, 0.04, lerp(0.8, 0.82, t))), ePole: both((g) => V(g * 0.5, 1, 0)), feet: both((g) => V(g * 0.09, 0.05, -0.42)), kPole: both((g) => V(g * 0.2, -0.4, 1)), toe: both(() => V(0, 0.2, -1)),
        head: nrm(0, -0.6, 1), items: [['box', V(0, 0.006, 0.1), [0.7, 0.012, 1.9], 0, 'mat']] };
    },
    cues: ['Knees apart, big toes together', 'Sit the hips back toward the heels', 'Arms long in front, forehead down', 'Breathe slowly into the back'],
    bad: ['Forcing the hips down', 'Shoulders hunched up'],
  },
  hipflex: {
    name: 'Kneeling hip flexor stretch', muscles: 'hip flexors', hl: ['thigh'], cam: [0, 0.6, 0], alt: 1, steps: [['Tuck the pelvis, shift forward', 2, 0, 1], ['Hold, breathe', 2.5, 1, 1], ['Ease back', 1.5, 1, 0]],
    pose(t, k) {
      const gb = G[k]; const F = frame(V(0, 0.5, lerp(-0.1, 0.02, t)), lean(-2), V(0, 0, 1));
      const feet = both((g, i) => (i === k ? V(gb * 0.12, 0.06, -0.52) : V(-gb * 0.12, 0.08, 0.46)));
      const hands = both((g, i) => (i === k ? F.sh[i].clone().add(V(-g * 0.04, lerp(0.3, 0.53, t), 0.05)) : V(-gb * 0.13, 0.55, 0.38 + 0.1 * t)));
      return { F, hands, ePole: both((g, i) => (i === k ? V(g, 0, -0.3) : V(g, -0.5, -0.5))), feet, kPole: both((g, i) => (i === k ? V(0, -1, 0.1) : V(0, 0.3, 1))), toe: both((g, i) => (i === k ? V(0, 0.1, -1) : V(0, 0, 1))),
        items: [['box', V(0, 0.006, 0), [0.7, 0.012, 1.9], 0, 'mat']] };
    },
    cues: ['Back knee down, front foot flat', 'Squeeze the glute on the kneeling side and tuck the pelvis', 'Shift forward a little until the front of the hip stretches', 'Reach the same-side arm up for more'],
    bad: ['Arching the lower back', 'Lunging far forward instead of tucking', 'Front knee collapsing inward'],
  },
  hamstr: {
    name: 'Lying hamstring stretch (towel)', muscles: 'hamstrings, calves', hl: ['thigh', 'calf'], cam: [0, 0.4, 0.15], low: 1, alt: 1, steps: [['Ease the leg up', 2, 0, 1], ['Hold, breathe', 3, 1, 1], ['Relax', 1.5, 1, 0]],
    pose(t, k) {
      const F = frame(V(0, 0.12, 0.05), V(0, 0, -1), V(0, 1, 0)); const a = lerp(48, 72, t) * D;
      const foot = F.hip[k].clone().add(V(0, Math.sin(a) * 0.87, Math.cos(a) * 0.87));
      const feet = both((g, i) => (i === k ? foot : F.hip[i].clone().add(V(0, -0.04, 0.86))));
      const hands = both((g, i) => F.sh[i].clone().add(foot.clone().sub(F.sh[i]).normalize().multiplyScalar(0.47)));
      const tip = foot.clone().add(V(0, 0.04, 0.05));
      return { F, hands, ePole: both((g) => V(g, 0.2, 0)), feet, kPole: both(() => V(0, 1, 0)), toe: both((g, i) => (i === k ? V(0, 1, -0.3) : V(0, 1, 0.1))),
        items: [['line', hands[0], tip], ['line', hands[1], tip], ['box', V(0, 0.006, 0.1), [0.7, 0.012, 1.9], 0, 'mat']] };
    },
    cues: ['Lie on your back, towel around the foot', 'Keep the leg as straight as is comfortable', 'Gently pull until you feel the back of the thigh', 'Other leg relaxed on the floor, both hips down'],
    bad: ['Yanking or bouncing', 'Lifting the hips off the floor', 'Pulling into pain behind the knee'],
  },
  fig4: {
    name: 'Figure-4 glute stretch', muscles: 'glutes, outer hip', hl: ['glute'], cam: [0, 0.35, 0.1], low: 1, alt: 1, steps: [['Pull the thigh in', 2, 0, 1], ['Hold, breathe', 3, 1, 1], ['Release', 1.5, 1, 0]],
    pose(t, k) {
      const F = frame(V(0, 0.12, 0.05), V(0, 0, -1), V(0, 1, 0)); const o = 1 - k;
      const footS = lv(V(G[o] * 0.12, 0.08, 0.52), V(G[o] * 0.1, 0.46, 0.3), t); const poleS = V(0, 1, 0.2);
      const kneeS = ik(F.hip[o], footS, TH, SN, poleS).M;
      const footC = lv(F.hip[o], kneeS, 0.86).add(V(G[k] * 0.02, 0.08, 0));
      const grab = lv(F.hip[o], kneeS, 0.62);
      const hands = both((g, i) => lv(V(g * 0.3, 0.045, -0.08), grab.clone().add(V(g * 0.07, -0.03, 0)), t));
      const feet = [null, null]; feet[o] = footS; feet[k] = footC;
      const kPole = [null, null]; kPole[o] = poleS; kPole[k] = V(G[k], 0.5, 0.1);
      return { F, hands, ePole: both((g) => V(g, 0.5, 0)), feet, kPole, toe: both((g, i) => (i === k ? V(-G[k], 0.2, 0.3) : V(0, 0.2, 1))), items: [['box', V(0, 0.006, 0.1), [0.7, 0.012, 1.9], 0, 'mat']] };
    },
    cues: ['On your back, cross one ankle over the other knee', 'Hold behind the supporting thigh', 'Pull it gently toward the chest', 'Head and shoulders stay relaxed on the floor'],
    bad: ['Lifting the head and straining the neck', 'Forcing the crossed knee down', 'Holding your breath'],
  },
  kneechest: {
    name: 'Knee-to-chest stretch', muscles: 'lower back, glutes', hl: ['glute', 'core'], cam: [0, 0.35, 0.1], low: 1, alt: 1, steps: [['Hug the knee in', 2, 0, 1], ['Hold, breathe', 3, 1, 1], ['Release', 1.5, 1, 0]],
    pose(t, k) {
      const F = frame(V(0, 0.12, 0.05), V(0, 0, -1), V(0, 1, 0));
      const pole = lv(V(0, 1, 0.3), V(0, 1, -0.7), t).normalize();
      const footK = lv(V(G[k] * 0.12, 0.08, 0.52), V(G[k] * 0.1, 0.44, 0.24), t);
      const kneeK = ik(F.hip[k], footK, TH, SN, pole).M;
      const hands = both((g) => lv(V(g * 0.3, 0.045, -0.08), kneeK.clone().add(V(g * 0.06, -0.02, 0.07)), t));
      const feet = both((g, i) => (i === k ? footK : V(g * 0.12, 0.08, 0.52)));
      return { F, hands, ePole: both((g) => V(g, 0.3, 0)), feet, kPole: both((g, i) => (i === k ? pole : V(0, 1, 0.3))), toe: both(() => V(0, 0.2, 1)), items: [['box', V(0, 0.006, 0.1), [0.7, 0.012, 1.9], 0, 'mat']] };
    },
    cues: ['On your back, both knees bent', 'Hug one knee gently toward the chest', 'Lower back relaxes into the floor', 'Switch sides, or hug both knees'],
    bad: ['Pulling hard enough to lift the hips', 'Tensing the neck and shoulders'],
  },
  doorchest: {
    name: 'Doorway chest stretch', muscles: 'chest, front delts', hl: ['pec', 'delt'], cam: [0, 1.15, 0], steps: [['Step through slowly', 2, 0, 1], ['Hold, breathe', 3, 1, 1], ['Step back', 1.5, 1, 0]],
    pose(t) {
      const F = frame(V(0, 0.97, lerp(-0.16, 0.04, t)), lean(lerp(3, 9, t)), V(0, 0, 1));
      const hands = both((g) => V(g * 0.46, 1.72, -0.08));
      return { F, hands, ePole: both((g) => V(g, -0.6, -0.3)), feet: [V(0.12, 0.08, lerp(-0.14, 0.22, t)), V(-0.12, 0.08, -0.32)], kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, 0, 1)),
        items: [['box', V(0.53, 1.05, -0.08), [0.08, 2.1, 0.14], 0, 'wood'], ['box', V(-0.53, 1.05, -0.08), [0.08, 2.1, 0.14], 0, 'wood'], ['box', V(0, 2.12, -0.08), [1.14, 0.08, 0.14], 0, 'wood']] };
    },
    cues: ['Forearms on the door frame, elbows at shoulder height', 'Step one foot through slowly', 'Stop when the chest stretches, keep the ribs down', 'Higher elbows target the lower chest'],
    bad: ['Arching the back to go further', 'Shrugging the shoulders', 'Pain in the front of the shoulder'],
  },
  crossbody: {
    name: 'Cross-body shoulder stretch', muscles: 'rear delts, upper back', hl: ['delt'], cam: [0, 1.15, 0], alt: 1, steps: [['Pull the arm across', 1.5, 0, 1], ['Hold, breathe', 3, 1, 1], ['Release', 1, 1, 0]],
    pose(t, k) {
      const F = stand(0); const o = 1 - k;
      const hk = F.at(-G[k] * lerp(0.2, 0.36, t), 0.4, lerp(0.42, 0.2, t));
      const elbow = ik(F.sh[k], hk, UA, FA, V(0, -1, 0.2)).M;
      const hands = [null, null]; hands[k] = hk;
      hands[o] = lv(F.sh[o].clone().add(V(G[o] * 0.05, -0.53, 0.04)), lv(F.sh[k], elbow, 0.85).addScaledVector(F.f, 0.06), Math.min(1, t * 1.4));
      return { F, hands, ePole: both((g, i) => (i === k ? V(0, -1, 0.2) : V(G[o], -1, 0))), ...feetStand(0.14) };
    },
    cues: ['Bring one straight arm across the chest', 'The other hand pulls just above the elbow', 'Shoulder stays down, away from the ear', 'Hold, then switch sides'],
    bad: ['Pulling on the elbow joint itself', 'Twisting the torso', 'Shrugging'],
  },
  tristretch: {
    name: 'Overhead triceps stretch', muscles: 'triceps, lats', hl: ['arm', 'lat'], cam: [0, 1.25, 0], alt: 1, steps: [['Reach down your back', 1.5, 0, 1], ['Hold, breathe', 3, 1, 1], ['Release', 1, 1, 0]],
    pose(t, k) {
      const F = stand(0); const o = 1 - k; const g = G[k];
      const up = F.sh[k].clone().addScaledVector(F.s, 0.55);
      const behind = F.neck.clone().addScaledVector(F.s, -0.06).addScaledVector(F.f, -0.12).addScaledVector(F.r, g * 0.02);
      const hk = lv(up, behind, t); const pk = V(g * 0.15, 1, 0.15);
      const elbow = ik(F.sh[k], hk, UA, FA, pk).M;
      const hands = [null, null]; hands[k] = hk;
      hands[o] = lv(F.sh[o].clone().add(V(G[o] * 0.05, -0.53, 0.04)), elbow.clone().add(V(0, 0.04, 0.02)), Math.max(0, t * 1.4 - 0.4));
      return { F, hands, ePole: both((gi, i) => (i === k ? pk : V(G[o], 0.6, 0.4))), ...feetStand(0.14) };
    },
    cues: ['Reach one hand down between the shoulder blades', 'The other hand gently pushes the elbow back', 'Ribs down, don’t arch the lower back', 'Hold, then switch sides'],
    bad: ['Arching the back', 'Pushing the head forward', 'Forcing past a comfortable stretch'],
  },
  quadstr: {
    name: 'Standing quad stretch', muscles: 'quads, hip flexors', hl: ['thigh'], cam: [0, 0.95, 0], alt: 1, steps: [['Bring the heel to the glute', 1.5, 0, 1], ['Hold, breathe', 3, 1, 1], ['Lower', 1, 1, 0]],
    pose(t, k) {
      const o = 1 - k; const g = G[k];
      const F = frame(V(-g * 0.03, lerp(0.97, 0.93, t), 0), lean(lerp(0, 6, t)), V(0, 0, 1));
      const fk = lv(V(g * 0.12, 0.08, 0), V(g * 0.11, 0.88, -0.27), t);
      const feet = [null, null]; feet[k] = fk; feet[o] = V(-g * 0.1, 0.08, 0);
      const hands = [null, null];
      hands[k] = lv(F.sh[k].clone().add(V(g * 0.05, -0.53, 0.04)), fk.clone().add(V(g * 0.03, 0.04, -0.05)), t);
      hands[o] = lv(F.sh[o].clone().add(V(-g * 0.05, -0.53, 0.04)), F.sh[o].clone().add(V(-g * 0.45, -0.2, 0.12)), t);
      const kPole = [null, null]; kPole[k] = V(0, -1, 0.3); kPole[o] = V(0, 0, 1);
      return { F, hands, ePole: both((gi, i) => (i === k ? V(gi, 0, -0.5) : V(gi, -0.5, 0))), feet, kPole, toe: both((gi, i) => (i === k ? lv(V(0, 0, 1), V(0, 0.5, -1), t) : V(0, 0, 1))) };
    },
    cues: ['Hold the ankle, knees close together', 'Tuck the pelvis slightly, stand tall', 'Hold a wall or chair if you need balance', 'Hold, then switch legs'],
    bad: ['Arching the lower back', 'Knee drifting out to the side', 'Yanking the heel'],
  },
  calfstr: {
    name: 'Wall calf stretch', muscles: 'calves', hl: ['calf'], cam: [-0.1, 0.8, 0], alt: 1, steps: [['Lean into the wall', 1.5, 0, 1], ['Hold, breathe', 3, 1, 1], ['Ease off', 1, 1, 0]],
    pose(t, k) {
      // Faces -x so the wall sits behind the figure from the default camera.
      const L = (x, y, z) => V(-z, y, x);
      const g = G[k]; const F = frame(L(0, 0.92, lerp(-0.1, 0.0, t)), L(0, Math.cos(lerp(12, 20, t) * D), Math.sin(lerp(12, 20, t) * D)), L(0, 0, 1));
      const feet = both((gi, i) => (i === k ? L(g * 0.12, 0.08, -0.55) : L(-g * 0.12, 0.08, 0.28)));
      return { F, hands: both((gi) => L(gi * 0.24, 1.38, 0.68)), ePole: both((gi) => L(gi, -0.5, -0.5)), feet, kPole: both(() => L(0, 0, 1)), toe: both(() => L(0, 0, 1)), items: [['box', L(0, 1.1, 0.74), [0.06, 2.2, 1.4], 0, 'wood']] };
    },
    cues: ['Hands on the wall, one foot back', 'Back leg straight, heel pressed into the floor', 'Lean in until the calf stretches', 'Bend the back knee slightly to reach the lower calf'],
    bad: ['Back heel lifting', 'Back foot turned out', 'Bouncing'],
  },
  openbook: {
    name: 'Thoracic open book', muscles: 'upper back rotation, chest', hl: ['pec', 'lat'], cam: [0, 0.3, 0], low: 1, steps: [['Sweep the top arm open', 2.4, 0, 1], ['Hold, breathe out', 1.5, 1, 1], ['Bring it back', 2, 1, 0], ['Reset', 0.5, 0, 0]],
    pose(t) {
      const r = lerp(0, 55, t) * D; const F = frame(V(0, 0.17, 0), V(0, 0, -1), V(Math.cos(r), Math.sin(r), 0));
      const b = lerp(-28, 188, t) * D;
      const top = F.sh[1].clone().add(V(0.55 * Math.cos(b), 0.55 * Math.sin(b), 0));
      top.y = Math.max(top.y, 0.06);
      const hands = [V(0.5, 0.06, F.sh[0].z), top];
      return { F, hands, ePole: [V(0, 1, 0), V(0, 0, -1)], feet: [V(0.43, 0.07, 0.5), V(0.45, 0.2, 0.5)], kPole: both(() => V(1, 0, 0)), toe: both(() => V(0, 0, 1)), head: nrm(0.15 * Math.cos(b), 0.3 * Math.max(0, Math.sin(b)), -1),
        items: [['box', V(0.1, 0.006, 0.1), [1.0, 0.012, 1.9], 0, 'mat']] };
    },
    cues: ['Lie on your side, knees bent to 90°, arms out in front', 'Sweep the top arm up and over, follow it with your eyes', 'Knees stay stacked and together', 'Breathe out as you open, then bring it back'],
    bad: ['Knees lifting apart', 'Forcing the arm to the floor', 'Rolling the hips back'],
  },
};

// Hinge family: same movement, its own name, steps and cues.
const H = ANIMS.hinge;
const hingeAs = (extra, cfg) => ({ ...H, ...cfg, pose: (t, k, v, c) => H.pose(t, k, { ...v, ...extra }, c) });
Object.assign(ANIMS, {
  benchdip: { ...ANIMS.dip, name: 'Bench dips', muscles: 'triceps, front delts', hl: ['arm', 'delt'], cam: [0, 0.55, -0.1], zoom: 1, pose: (t, k, v, c) => ANIMS.dip.pose(t, k, { ...v, bench: 1 }, c),
    cues: ['Hands on the bench behind you, fingers forward', 'Elbows point straight back', 'Lower to about 90° at the elbow', 'Bend the knees to make it easier'],
    bad: ['Elbows flaring out', 'Dropping too deep and straining the shoulders', 'Shrugging up'] },
  deadhang: { ...ANIMS.hang, name: 'Dead hang', muscles: 'grip, lats, shoulders', hl: ['arm', 'lat'], steps: HOLD, pose: (t, k, v, c) => ANIMS.hang.pose(t, k, { ...v, still: 1 }, c),
    cues: ['Overhand grip, arms straight', 'Shoulders gently engaged, not shrugged to the ears', 'Breathe slowly and hold', 'Use a box to step down safely'],
    bad: ['Swinging', 'Dropping off suddenly', 'Holding your breath'] },
  deadlift: hingeAs({ dl: 1 }, { name: 'Deadlift', muscles: 'glutes, hamstrings, back', hl: ['glute', 'thigh', 'lat'],
    steps: [['Set up and brace', 0.7, 1, 1], ['Push the floor away', 1.3, 1, 0], ['Lock out with the glutes', 0.5, 0, 0], ['Lower with control', 1.8, 0, 1]],
    cues: ['Bar over mid-foot, shins close', 'Brace hard, flat back, chest up', 'Push the floor away, bar stays touching the legs', 'Finish by squeezing the glutes, don’t lean back'],
    bad: ['Rounding the lower back', 'Hips shooting up first', 'Bar drifting away from the body'] }),
  rackpull: hingeAs({ rack: 1 }, { name: 'Rack pull', muscles: 'glutes, upper back, hamstrings', hl: ['glute', 'trap'],
    steps: [['Brace', 0.6, 1, 1], ['Pull, hips through', 1.2, 1, 0], ['Lock out', 0.5, 0, 0], ['Lower to the pins', 1.6, 0, 1]],
    cues: ['Bar on pins at about knee height', 'Flat back, lats tight', 'Drive the hips through to lock out', 'Lower back to the pins under control'],
    bad: ['Rounding to reach the bar', 'Leaning back at the top', 'Bouncing off the pins'] }),
  swing: hingeAs({ swing: 1 }, { name: 'Kettlebell swing', muscles: 'glutes, hamstrings', hl: ['glute', 'thigh'],
    steps: [['Hike back between the legs', 0.5, 0, 1], ['Snap the hips forward', 0.45, 1, 0], ['Bell floats', 0.25, 0, 0]],
    cues: ['It’s a hinge, not a squat', 'Hike the bell back high between the thighs', 'Snap the hips forward, arms just guide the bell', 'Bell floats to chest height, glutes squeezed'],
    bad: ['Squatting the swing', 'Lifting the bell with the arms', 'Leaning back at the top'] }),
  gmorning: hingeAs({ gm: 1 }, { name: 'Good morning', muscles: 'hamstrings, glutes, lower back', hl: ['thigh', 'glute'],
    cues: ['Bar on the upper back, soft knees', 'Push the hips back with a flat back', 'Stop when the hamstrings stretch', 'Squeeze the glutes to stand'],
    bad: ['Rounding the back', 'Going too heavy', 'Bending the knees into a squat'] }),
  pullthru: hingeAs({ pull: 1 }, { name: 'Cable pull-through', muscles: 'glutes, hamstrings', hl: ['glute', 'thigh'],
    steps: [['Hinge back', 1.6, 0, 1], ['Snap the hips forward', 0.8, 1, 0], ['Squeeze', 0.5, 0, 0]],
    cues: ['Face away from a low cable, rope between the legs', 'Push the hips back, arms stay long', 'Drive the hips forward and squeeze the glutes', 'Back flat throughout'],
    bad: ['Pulling with the arms', 'Squatting down', 'Leaning back at the top'] }),
  bbrow: hingeAs({ row: 1 }, { name: 'Bent-over row', muscles: 'upper back, lats, rear delts', hl: ['lat', 'trap', 'delt'], steps: up('Row to the lower ribs', 'Lower slowly', 1, 2, 0.4, 0.4),
    cues: ['Hinge to about 45°, flat back, brace', 'Pull the bar to the lower ribs', 'Elbows back, squeeze the shoulder blades', 'Lower all the way without losing the hinge'],
    bad: ['Torso rising every rep', 'Rounding the back', 'Jerking the weight up'] }),
  meadows: hingeAs({ row: 1, one: 1 }, { name: 'Meadows row', muscles: 'lats, upper back', hl: ['lat', 'trap'], steps: up('Row', 'Lower slowly', 1, 2, 0.4, 0.4),
    cues: ['Staggered stance, other forearm on your knee', 'Grip the end of the landmine bar', 'Pull the elbow up and back', 'Stretch fully at the bottom'],
    bad: ['Twisting the torso to lift', 'Rounding the back', 'Short reps'] }),
});

// ── More distinct movements, so similar exercises no longer share one demo ──
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const mat = (z = 0, len = 1.9) => ['box', V(0, 0.006, z), [0.7, 0.012, len], 0, 'mat'];
const pullFrame = [['bar', V(-0.62, 2.24, 0.02), V(0.62, 2.24, 0.02), 0.016], column(-0.62, -0.45, 2.3), column(0.62, -0.45, 2.3), ['bar', V(-0.62, 2.24, 0.02), V(-0.62, 2.24, -0.45), 0.03, 'dark'], ['bar', V(0.62, 2.24, 0.02), V(0.62, 2.24, -0.45), 0.03, 'dark']];

Object.assign(ANIMS, {
  pullup: {
    name: 'Pull-up', muscles: 'lats, biceps, upper back', hl: ['lat', 'arm'], cam: [0, 1.5, 0], zoom: 1.45, steps: up('Pull your chest to the bar', 'Lower to a full hang', 1, 2, 0.4, 0.4),
    pose(t, k, v) {
      const w = v.grip === 'chin' ? 0.16 : v.grip === 'neutral' ? 0.2 : 0.36; const dx = Math.abs(w - 0.19);
      const bottom = 2.22 - 0.49 - Math.sqrt(0.55 ** 2 - dx ** 2);
      const F = frame(V(0, lerp(bottom, 1.6, t), lerp(0.02, -0.02, t)), lean(-lerp(2, 10, t)), V(0, 0, 1));
      const hands = both((g) => V(g * w, 2.22, 0.02));
      const feet = both((g, i) => (v.assist ? F.hip[i].clone().add(V(0, -0.46, -0.4)) : F.hip[i].clone().add(V(-g * 0.01, -0.8, -0.24))));
      const items = [...pullFrame];
      if (v.grip === 'neutral') items.push(...both((g) => ['bar', V(g * w, 2.25, -0.14), V(g * w, 2.25, 0.18), 0.017]));
      if (v.assist) items.push(['box', V(0, F.pelvis.y - 0.5, 0.12), [0.5, 0.05, 0.32], 0, 'pad'], ['rod', V(0, F.pelvis.y - 0.53, 0.12), V(0, 0.2, 0.5), 0.03, 'dark'], ['box', V(0, 0.1, 0.5), [0.5, 0.2, 0.3], 0, 'dark']);
      return { F, hands, ePole: both((g) => (v.grip === 'chin' ? V(g * 0.25, -0.3, 1) : v.grip === 'neutral' ? V(g * 0.5, -0.3, 0.6) : V(g, -0.3, 0))), feet, kPole: both(() => V(0, -0.2, 1)), toe: both(() => V(0, -1, -0.2)), items };
    },
    cues: ['Hands just wider than shoulders, palms facing away', 'Start from a full hang, shoulders gently pulled down', 'Drive the elbows down to your sides until the chin clears the bar', 'Lower all the way, under control'],
    bad: ['Kicking or swinging to get up', 'Half reps that never reach a full hang', 'Craning the neck to reach the bar'],
  },
  hack: {
    name: 'Hack squat', muscles: 'quads, glutes', hl: ['thigh', 'glute'], cam: [0, 0.9, 0], steps: down('Lower slowly', 'Drive up through the whole foot', 2, 1, 0.3, 0.4),
    pose(t) {
      const s = V(0, Math.cos(30 * D), -Math.sin(30 * D)); const f = V(0, Math.sin(30 * D), Math.cos(30 * D));
      const F = frame(V(0, 0.98, -0.05).addScaledVector(s, -0.48 * t), s, f);
      const hands = both((g, i) => F.sh[i].clone().addScaledVector(F.r, g * 0.1).addScaledVector(F.f, 0.14).addScaledVector(F.s, 0.02));
      return { F, hands, ePole: both((g) => V(g, -1, 0)), feet: both((g) => V(g * 0.16, 0.24, 0.36)), kPole: both((g) => V(g * 0.3, 0.2, 1)), toe: both((g) => V(g * 0.2, 0.25, 1)),
        items: [['obox', F.at(0, 0.3, -0.1), [0.42, 0.9, 0.06], [F.r, F.s, F.f]], ...both((g, i) => ['rod', F.sh[i].clone().addScaledVector(F.s, 0.06).addScaledVector(F.f, -0.06), F.sh[i].clone().addScaledVector(F.s, 0.06).addScaledVector(F.f, 0.12), 0.045, 'pad']),
          ['obox', V(0, 0.14, 0.42), [0.62, 0.04, 0.5], [V(1, 0, 0), nrm(0, 1, -0.3), nrm(0, 0.3, 1)], 'dark'], ...[-1, 1].map((sx) => ['rod', V(sx * 0.3, 0.12, 0.62), V(sx * 0.3, 1.85, -0.38), 0.03, 'steel'])] };
    },
    cues: ['Back and hips flat on the pad, shoulders under the pads', 'Feet shoulder-width, mid-platform', 'Lower until the thighs are at least parallel', 'Drive up without locking the knees hard'],
    bad: ['Hips peeling off the pad at the bottom', 'Heels lifting', 'Knees caving in'],
  },
  jumpsquat: {
    name: 'Squat jump', muscles: 'quads, glutes, calves', hl: ['thigh', 'glute', 'calf'], cam: [0, 0.95, -0.05], steps: [['Squat down', 0.7, 0, 1], ['Jump', 0.35, 1, -1], ['Land softly', 0.5, -1, 0], ['Reset', 0.35, 0, 0]],
    pose(t) {
      const d = Math.max(0, t), air = Math.max(0, -t);
      const F = frame(lv(V(0, 0.97, 0), V(0, 0.62, -0.2), d).add(V(0, air * 0.3, 0)), lean(lerp(4, 32, d)), V(0, 0, 1));
      const hands = both((g, i) => (air > 0 ? F.sh[i].clone().add(V(g * 0.1, lerp(-0.45, 0.35, air), lerp(0.2, 0.15, air))) : F.sh[i].clone().add(V(g * 0.06, -0.5, lerp(0.15, -0.25, d)))));
      return { F, hands, ePole: both((g) => V(g * 0.3, -1, -0.3)), feet: both((g) => V(g * 0.16, 0.08 + air * 0.28, 0.03)), kPole: both((g) => V(g * 0.35, 0, 1)), toe: both((g) => V(g * 0.3, -air, 1)) };
    },
    cues: ['Feet shoulder-width, sit into a quarter-to-half squat', 'Swing the arms and jump straight up', 'Land softly on the balls of the feet, knees bent', 'Reset before the next jump'],
    bad: ['Landing stiff-legged', 'Knees caving in on landing', 'Going on when form breaks down'],
  },
  stepup: {
    name: 'Step-up', muscles: 'quads, glutes', hl: ['thigh', 'glute'], cam: [0, 1.0, 0.1], alt: 1, steps: up('Step up, drive through the heel', 'Step down slowly', 1.2, 1.6, 0.3, 0.4),
    pose(t, k) {
      const box = 0.42;
      const F = frame(lv(V(0, 0.95, -0.2), V(0, 0.95 + box, 0.22), t), lean(lerp(14, 3, t)), V(0, 0, 1));
      const feet = both((g, i) => (i === k ? V(g * 0.12, box + 0.08, 0.26) : lv(V(g * 0.12, 0.08, -0.22), V(g * 0.12, box + 0.22, 0.12), t)));
      return { F, hands: [onHip(F, 0), onHip(F, 1)], ePole: both((g) => V(g, -0.4, -0.5)), feet, kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, 0, 1)), items: [['box', V(0, box / 2, 0.3), [0.6, box, 0.45], 0, 'wood']] };
    },
    cues: ['Whole foot on a sturdy box or step', 'Lean slightly forward and drive through the front heel', 'Stand all the way up, then step down slowly', 'Alternate legs, or do all reps on one side'],
    bad: ['Pushing off the back foot', 'Knee caving in', 'Using a box so high the hip rounds'],
  },
  lunge: {
    name: 'Lunge', muscles: 'quads, glutes', hl: ['thigh', 'glute'], cam: [0, 0.9, 0.05], alt: 1, steps: down('Step and lower', 'Drive back up', 1.6, 1, 0.2, 0.4),
    pose(t, k, v) {
      const f = k, b = 1 - k; const gf = G[f], gb = G[b];
      const front = v.walk ? V(gf * 0.12, 0.08, lerp(0, 0.62, t)) : V(gf * 0.12, 0.08, 0);
      const back = v.walk ? V(gb * 0.12, lerp(0.08, 0.15, t), 0) : v.curtsy ? V(lerp(gb * 0.12, gf * 0.3, t), lerp(0.08, 0.15, t), lerp(0, -0.46, t)) : V(gb * 0.12, lerp(0.08, 0.15, t), lerp(0, -0.62, t));
      const mid = lv(front, back, 0.5);
      const F = frame(lv(V(0, 0.97, 0), V(v.curtsy ? gf * 0.05 : 0, 0.56, mid.z + 0.03), t), lean(lerp(2, 6, t)), v.curtsy ? nrm(-gf * 0.15 * t, 0, 1) : V(0, 0, 1));
      const feet = []; feet[f] = front; feet[b] = back;
      const kp = []; kp[f] = V(gf * 0.1, 0, 1); kp[b] = V(0, -0.3, 1);
      const tp = []; tp[f] = V(0, 0, 1); tp[b] = V(0, -lerp(0, 0.5, t), 1);
      return { F, hands: [onHip(F, 0), onHip(F, 1)], ePole: both((g) => V(g, -0.4, -0.5)), feet, kPole: kp, toe: tp };
    },
    cues: ['Long step, torso tall', 'Lower until the back knee nearly touches the floor', 'Front knee tracks over the toes', 'Push through the front heel'],
    bad: ['Front heel lifting', 'Knee caving in', 'Steps so short the knee shoots forward'],
  },
  dbrow: {
    name: 'Single-arm dumbbell row', muscles: 'lats, upper back, rear delts', hl: ['lat', 'trap'], cam: [0, 0.8, 0], steps: up('Row to the hip', 'Lower to a full stretch', 1, 2, 0.4, 0.4),
    pose(t) {
      const th = 75; const F = frame(V(0, 0.93, -0.3), lean(th), V(0, -Math.sin(th * D), Math.cos(th * D)));
      const work = lv(F.sh[1].clone().add(V(-0.02, -0.54, 0.02)), F.at(-0.22, 0.15, 0.06), t);
      const hands = [V(0.2, 0.5, 0.28), work];
      return { F, hands, ePole: [V(0, 1, 0), V(-0.3, 1, -0.5)], feet: [V(0.2, 0.52, -0.62), V(-0.28, 0.08, -0.2)], kPole: [V(0, -1, 0.4), V(0, 0, 1)], toe: [V(0, -0.2, -1), V(-0.2, 0, 1)],
        items: [['box', V(0.2, 0.45, -0.15), [0.32, 0.08, 1.1]], ['box', V(0.2, 0.22, -0.55), [0.05, 0.44, 0.05], 0, 'steel'], ['box', V(0.2, 0.22, 0.25), [0.05, 0.44, 0.05], 0, 'steel'], ['db', work, V(1, 0, 0)]] };
    },
    cues: ['Knee and hand on the bench, back flat like a table', 'Let the dumbbell hang to a full stretch', 'Pull the elbow back toward the hip', 'Lower slowly, no twisting'],
    bad: ['Twisting the torso to heave the weight', 'Shrugging toward the ear', 'Rounding the back'],
  },
  sealrow: {
    name: 'Seal row', muscles: 'upper back, lats, rear delts', hl: ['lat', 'trap', 'delt'], cam: [0, 0.85, -0.1], steps: up('Row to the bench', 'Lower to straight arms', 1, 2, 0.4, 0.4),
    pose(t) {
      const F = frame(V(0, 1.0, -0.45), V(0, 0, 1), V(0, -1, 0));
      const hands = both((g, i) => lv(F.sh[i].clone().add(V(g * 0.08, -0.55, 0.02)), F.sh[i].clone().add(V(g * 0.1, -0.12, -0.12)), t));
      return { F, hands, ePole: both((g) => V(g * 0.3, 1, -0.5)), feet: both((g) => V(g * 0.1, 0.98, -1.26)), kPole: both(() => V(0, 1, 0)), toe: both(() => V(0, -1, -0.3)),
        items: [['box', V(0, 0.9, -0.4), [0.32, 0.08, 1.45]], ['box', V(0, 0.45, -0.95), [0.06, 0.9, 0.06], 0, 'steel'], ['box', V(0, 0.45, 0.15), [0.06, 0.9, 0.06], 0, 'steel'], ...barbell(hands[0], hands[1], 0.2)] };
    },
    cues: ['Lie face down on a high bench, chin over the end', 'Let the bar hang to straight arms', 'Row the bar up to the underside of the bench', 'No body swing — the bench takes the legs out of it'],
    bad: ['Lifting the chest off the bench', 'Shrugging instead of rowing', 'Bouncing the plates off the floor'],
  },
  bike: {
    name: 'Cycling', muscles: 'cardio', hl: [], cam: [0, 0.95, 0.1], steps: [['Pedal at a steady pace', 2.4, 0, 1]],
    pose(t, k, v, clock) {
      const ph = clock * Math.PI * 2 / 1.0; const lam = 30;
      const F = frame(V(0, 0.98, -0.25), lean(lam), V(0, -Math.sin(lam * D), Math.cos(lam * D)));
      const C = V(0, 0.36, 0.12); const R = 0.17;
      const feet = both((g, i) => { const q = ph + (i ? Math.PI : 0); return V(g * 0.13, C.y + R * Math.sin(q), C.z + R * Math.cos(q)); });
      const hands = both((g) => V(g * 0.22, 1.12, 0.42));
      return { F, hands, ePole: both((g) => V(g * 0.3, -1, -0.3)), feet, kPole: both((g) => V(g * 0.1, 0.3, 1)), toe: both(() => V(0, -0.2, 1)),
        items: [['box', V(0, 0.95, -0.27), [0.16, 0.05, 0.26], 0, 'pad'], ['rod', V(0, 0.92, -0.25), C, 0.03, 'dark'], ['rod', C, V(0, 1.06, 0.36), 0.03, 'dark'], ['bar', V(-0.26, 1.12, 0.42), V(0.26, 1.12, 0.42), 0.018],
          ['plate', V(0, 0.42, 0.45), V(1, 0, 0), 0.22], ['box', V(0, 0.04, 0.1), [0.5, 0.08, 1.0], 0, 'dark'], ['rod', C.clone().add(V(0.13, 0, 0)), feet[0], 0.015, 'steel'], ['rod', C.clone().add(V(-0.13, 0, 0)), feet[1], 0.015, 'steel']] };
    },
    cues: ['Seat at hip height: a slight bend in the knee at the bottom', 'Push through the balls of the feet', 'Relaxed shoulders, light hands', 'Steady pace you could hold a conversation at'],
    bad: ['Seat so low the knees fold up', 'Rocking the hips on the saddle', 'Gripping the bars tight'],
  },
  ellip: {
    name: 'Elliptical', muscles: 'cardio', hl: [], cam: [0, 1.15, 0.1], steps: [['Glide at a steady pace', 2.4, 0, 1]],
    pose(t, k, v, clock) {
      const ph = clock * Math.PI * 2 / 1.3;
      const F = frame(V(0, 1.18 + 0.01 * Math.cos(ph * 2), 0), lean(4), V(0, 0, 1));
      const feet = both((g, i) => { const q = ph + (i ? Math.PI : 0); return V(g * 0.13, 0.33 + 0.05 * Math.sin(q), 0.05 + 0.22 * Math.cos(q)); });
      const hands = both((g, i) => { const q = ph + (i ? 0 : Math.PI); return V(g * 0.25, 1.22, 0.25 + 0.1 * Math.cos(q)); });
      return { F, hands, ePole: both((g) => V(g * 0.3, -1, -0.5)), feet, kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, 0, 1)),
        items: [...feet.map((f) => ['box', f.clone().add(V(0, -0.05, 0.04)), [0.12, 0.03, 0.34], 0, 'dark']), ...hands.map((h, i) => ['rod', h.clone().add(V(0, 0.1, 0)), V(G[i] * 0.25, 0.2, 0.55), 0.02, 'steel']), ['box', V(0, 0.08, 0.2), [0.5, 0.12, 1.4], 0, 'dark'], ['box', V(0, 1.25, 0.62), [0.4, 0.25, 0.08], 0.3, 'dark']] };
    },
    cues: ['Stand tall, light grip on the handles', 'Push through the whole foot, heels down', 'Push and pull the handles to use the arms', 'Steady pace you could talk at'],
    bad: ['Leaning on the handles', 'Rising onto the toes', 'Hunching over the console'],
  },
  stairs: {
    name: 'Stair climber', muscles: 'cardio, glutes, quads', hl: [], cam: [0, 1.0, 0.1], steps: [['Climb at a steady pace', 2.4, 0, 1]],
    pose(t, k, v, clock) {
      const ph = clock * Math.PI * 2 / 1.4;
      const feet = both((g, i) => { const u = 0.5 + 0.5 * Math.sin(ph + (i ? Math.PI : 0)); return V(g * 0.13, 0.1 + 0.28 * u, 0.05 + 0.2 * u); });
      const F = frame(V(0, 0.92 + 0.05 * Math.abs(Math.sin(ph)), 0), lean(8), V(0, 0, 1));
      const hands = both((g) => V(g * 0.3, 1.0, 0.25));
      return { F, hands, ePole: both((g) => V(g, -0.5, -0.5)), feet, kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, 0, 1)),
        items: [...[0, 1, 2].map((n) => ['box', V(0, 0.05 + n * 0.14, 0.12 + n * 0.22), [0.7, 0.1, 0.24], 0, 'dark']), ...[-1, 1].map((sx) => ['rod', V(sx * 0.3, 1.0, -0.1), V(sx * 0.3, 1.0, 0.5), 0.02, 'steel']), ...[-1, 1].map((sx) => ['rod', V(sx * 0.3, 1.0, 0.5), V(sx * 0.3, 0.1, 0.7), 0.02, 'steel'])] };
    },
    cues: ['Stand tall, hands resting lightly on the rails', 'Whole foot on each step, push through the heel', 'Slow enough to keep good posture', 'Breathe steadily'],
    bad: ['Hanging on the rails', 'Hunching forward', 'Tiny steps on the toes'],
  },
  yraise: {
    name: 'Cable Y-raise', muscles: 'side and rear delts, lower traps', hl: ['delt', 'trap'], cam: [0, 1.2, 0], zoom: 1.15, steps: up('Raise into a Y', 'Lower slowly', 1, 2, 0.4, 0.4),
    pose(t) {
      const F = stand(4);
      const hands = both((g, i) => lv(F.sh[i].clone().add(V(-g * 0.12, -0.5, 0.18)), F.sh[i].clone().add(V(g * 0.27, 0.46, 0.08)), t).add(V(g * 0.22 * Math.sin(Math.PI * t), 0, 0.05 * Math.sin(Math.PI * t))));
      const items = both((g, i) => V(-g * 0.62, 0.15, 0.1)).flatMap((pp, i) => [pulley(pp), ['line', pp, hands[i]], ['ball', hands[i], 0.03, 'steel'], column(-G[i] * 0.74, 0.1, 1.2)]);
      return { F, hands, ePole: both((g) => V(g, -0.2, -0.3)), ...feetStand(0.15), items };
    },
    cues: ['Cables crossed, low pulleys on both sides', 'Arms nearly straight, thumbs up', 'Raise up and out into a Y, slightly in front of the head', 'Lower slowly, no shrugging'],
    bad: ['Shrugging the shoulders up', 'Arching the back to lift higher', 'Bending the elbows into a press'],
  },
  facepull: {
    name: 'Face pull', muscles: 'rear delts, upper back, rotator cuff', hl: ['delt', 'trap'], cam: [0, 1.25, 0.1], steps: up('Pull to the face, thumbs back', 'Return slowly', 1, 2, 0.6, 0.4),
    pose(t) {
      const F = stand(-3);
      const hands = both((g, i) => lv(F.sh[i].clone().add(V(-g * 0.12, 0.04, 0.52)), F.sh[i].clone().add(V(g * 0.12, 0.16, 0.0)), t));
      const pp = V(0, 1.62, 0.95); const knot = lv(hands[0], hands[1], 0.5).add(V(0, 0, 0.1));
      return { F, hands, ePole: both((g) => V(g, 0.7, -0.3)), feet: [V(0.14, 0.08, 0.15), V(-0.14, 0.08, -0.15)], kPole: both(() => V(0, 0, 1)), toe: both((g) => V(g * 0.12, 0, 1)),
        items: [pulley(pp), ['line', pp, knot], column(0, 1.07), ['rod', knot, hands[0], 0.012, 'dark'], ['rod', knot, hands[1], 0.012, 'dark']] };
    },
    cues: ['Rope at upper-chest to face height', 'Pull the rope toward your face, splitting the ends apart', 'Elbows high, finish with the knuckles back by the ears', 'Return slowly'],
    bad: ['Leaning way back to pull', 'Elbows dropping into a row', 'Going too heavy to rotate the shoulders back'],
  },
  seatcalf: {
    name: 'Seated calf raise', muscles: 'calves (soleus)', hl: ['calf'], cam: [0, 0.6, 0.15], steps: up('Rise', 'Lower to a full stretch', 1, 2, 1, 0.4),
    pose(t) {
      const p = lerp(-18, 36, t) * D; const toe = V(0, -Math.sin(p), Math.cos(p));
      const F = seated(0.6, -0.12, 4);
      const feet = both((g) => V(g * 0.13, 0.15, 0.45).addScaledVector(toe, -0.15).add(V(0, 0.03, 0)));
      const kneeY = 0.63 + 0.06 * t;
      return { F, hands: both((g) => V(g * 0.2, kneeY + 0.06, 0.3)), ePole: both((g) => V(g, 0, -0.5)), feet, kPole: both(() => V(0, 1, 0.3)), toe: both(() => toe),
        items: [...seatBox(0.48, -0.12, 0.4), ['rod', V(-0.26, kneeY, 0.3), V(0.26, kneeY, 0.3), 0.045, 'pad'], ['box', V(0, 0.07, 0.48), [0.5, 0.14, 0.2], 0, 'wood'], ['rod', V(0.3, kneeY, 0.3), V(0.3, 0.2, 0.1), 0.03, 'dark']] };
    },
    cues: ['Knees under the pad, balls of the feet on the block', 'Let the heels drop to a full stretch', 'Rise as high as you can and pause', 'Slow on the way down'],
    bad: ['Bouncing at the bottom', 'Short reps', 'Rocking the torso to move the weight'],
  },
  lpcalf: {
    name: 'Leg press calf raise', muscles: 'calves', hl: ['calf'], cam: [0, 0.75, 0.3], steps: up('Push through the toes', 'Lower to a full stretch', 1, 2, 1, 0.4),
    pose(t) {
      const F = frame(V(0, 0.52, 0), V(0, Math.cos(40 * D), -Math.sin(40 * D)), V(0, Math.sin(40 * D), Math.cos(40 * D)));
      const d = nrm(0, 0.45, 0.9);
      const feet = both((g, i) => F.hip[i].clone().add(V(g * 0.06, 0, 0)).addScaledVector(d, 0.84));
      const toe = lv(nrm(0, 0.95, -0.3), nrm(0, 0.35, 0.94), t).normalize();
      const c = lv(feet[0], feet[1], 0.5).addScaledVector(toe, 0.14); const pz = nrm(0, -0.9, 0.45);
      const hands = both((g, i) => F.hip[i].clone().add(V(g * 0.16, 0.05, 0.1)));
      return { F, hands, ePole: both((g) => V(g, 0, -0.5)), feet, kPole: both((g) => V(g * 0.25, 1, 0)), toe: both(() => toe),
        items: [['box', V(0, 0.42, 0.05), [0.45, 0.08, 0.45]], ['obox', F.at(0, 0.38, -0.12), [0.45, 0.85, 0.08], [F.r, F.s, F.f]], ['obox', c, [0.6, 0.5, 0.04], [V(1, 0, 0), pz, d]], ['rod', V(-0.35, 0.45, 0.1), V(-0.35, 1.25, 1.6), 0.03], ['rod', V(0.35, 0.45, 0.1), V(0.35, 1.25, 1.6), 0.03]] };
    },
    cues: ['Legs straight but knees not locked hard', 'Only the balls of the feet on the platform edge', 'Push the platform away with the toes, pause', 'Let the heels come back to a full stretch'],
    bad: ['Bending the knees to help', 'Feet slipping on the platform', 'Bouncing'],
  },
  erg: {
    name: 'Rowing machine', muscles: 'cardio, back, legs', hl: ['lat', 'thigh'], cam: [0, 0.6, 0.1], steps: [['Legs drive', 0.6, 0, 0.6], ['Lean back, pull to the ribs', 0.45, 0.6, 1], ['Arms away, lean forward', 0.5, 1, 0.6], ['Slide forward', 0.9, 0.6, 0]],
    pose(t) {
      const lp = clamp01(t / 0.6), ap = clamp01((t - 0.6) / 0.4);
      const F = frame(V(0, 0.38, lerp(0.12, -0.38, lp)), lean(lerp(22, -12, t)), V(0, 0, 1));
      const straight = both((g, i) => F.sh[i].clone().addScaledVector(F.f, 0.5).addScaledVector(F.s, -0.16).add(V(-g * 0.06, 0, 0)));
      const hands = both((g, i) => lv(straight[i], F.at(g * 0.13, 0.24, 0.17), ap));
      const mid = lv(hands[0], hands[1], 0.5);
      return { F, hands, ePole: both((g) => V(g * 0.6, -0.3, -1)), feet: both((g) => V(g * 0.12, 0.22, 0.5)), kPole: both(() => V(0, 1, 0.2)), toe: both(() => V(0, 0.6, 1)),
        items: [['box', V(0, 0.18, -0.1), [0.14, 0.06, 1.9], 0, 'steel'], ['box', F.pelvis.clone().add(V(0, -0.07, 0)), [0.3, 0.05, 0.3], 0, 'pad'], ['box', V(0, 0.25, 0.95), [0.36, 0.34, 0.3], 0, 'dark'], ['line', V(0, 0.42, 0.82), mid], handleBar(hands[0], hands[1], 0.05), ...both((g) => ['box', V(g * 0.12, 0.2, 0.56), [0.12, 0.04, 0.26], -0.7, 'dark'])] };
    },
    cues: ['Order on the way back: legs, then lean back, then arms', 'Order on the way in: arms, lean forward, then bend the knees', 'Back straight, core braced', 'Most of the power comes from the legs'],
    bad: ['Pulling with the arms first', 'Rounding the back at the catch', 'Shooting the seat back with no handle movement'],
  },
  conc: {
    name: 'Concentration curl', muscles: 'biceps', hl: ['arm'], cam: [0, 0.8, 0.1], steps: up('Curl', 'Lower slowly', 1, 2, 0.5, 0.4),
    pose(t) {
      const lam = 35; const F = frame(V(0, 0.56, -0.12), lean(lam), V(0, -Math.sin(lam * D), Math.cos(lam * D)));
      const S = F.sh[1]; const u = V(-0.17, 0.6, 0.24).sub(S).normalize(); const E = S.clone().addScaledVector(u, UA);
      const w = V(0, 1, 0).sub(u.clone().multiplyScalar(u.y)).normalize(); const p = lerp(10, 135, t) * D;
      const work = E.clone().addScaledVector(u, Math.cos(p) * FA).addScaledVector(w, Math.sin(p) * FA);
      return { F, hands: [V(0.26, 0.6, 0.32), work], ePole: [V(0.3, -0.3, 0.3), u.clone().add(V(-0.5, 0, 0))], feet: both((g) => V(g * 0.33, 0.08, 0.4)), kPole: both((g) => V(g * 0.6, 0.3, 1)), toe: both((g) => V(g * 0.3, 0, 1)),
        items: [['box', V(0, 0.42, -0.12), [0.9, 0.08, 0.36]], ['box', V(0, 0.21, -0.12), [0.06, 0.42, 0.06], 0, 'steel'], ['db', work, V(1, 0, 0)]] };
    },
    cues: ['Sit with legs wide, elbow braced on the inside of the thigh', 'Start from a straight arm', 'Curl toward the shoulder, squeeze at the top', 'Lower slowly all the way'],
    bad: ['Swinging the shoulder to lift', 'Elbow sliding off the thigh', 'Stopping short of a straight arm'],
  },
  skull: {
    name: 'Skull crusher', muscles: 'triceps', hl: ['arm'], cam: [0, 0.8, 0], steps: down('Lower toward the forehead', 'Extend', 2, 1, 0.3, 0.4),
    pose(t) {
      const F = frame(V(0, 0.57, 0.25), V(0, 0, -1), V(0, 1, 0));
      const u = nrm(0, 0.985, -0.17); const w = nrm(0, -0.17, -0.985); const p = lerp(5, 118, t) * D;
      const hands = both((g, i) => F.sh[i].clone().add(V(-g * 0.08, 0, 0)).addScaledVector(u, UA).addScaledVector(u, Math.cos(p) * FA).addScaledVector(w, Math.sin(p) * FA));
      const a = hands[0], b = hands[1]; const o = a.clone().sub(b).normalize(); const m1 = lv(a, b, 0.35).add(V(0, 0.02, 0)), m2 = lv(a, b, 0.65).add(V(0, -0.02, 0));
      return { F, hands, ePole: both((g) => u.clone().add(V(g * 0.1, 0, 0))), feet: both((g) => V(g * 0.26, 0.08, 0.6)), kPole: both((g) => V(g * 0.2, 1, 0.3)), toe: both((g) => V(g * 0.2, 0, 1)),
        items: [...flatBench(), ['bar', a.clone().addScaledVector(o, 0.22), a, 0.014], ['bar', a, m1, 0.014], ['bar', m1, m2, 0.014], ['bar', m2, b, 0.014], ['bar', b, b.clone().addScaledVector(o, -0.22), 0.014], ['plate', a.clone().addScaledVector(o, 0.18), o, 0.12], ['plate', b.clone().addScaledVector(o, -0.18), o, 0.12]] };
    },
    cues: ['Lie on a flat bench, bar over the shoulders', 'Upper arms angled slightly back and kept still', 'Bend only at the elbows, lowering toward the forehead', 'Extend fully and squeeze'],
    bad: ['Elbows flaring out wide', 'Turning it into a press by moving the upper arms', 'Dropping the bar fast toward the face'],
  },
  pullover: {
    name: 'Dumbbell pullover', muscles: 'lats, chest', hl: ['lat', 'pec'], cam: [0, 0.75, -0.2], steps: up('Pull over the chest', 'Lower behind the head slowly', 1, 2, 0.3, 0.4),
    pose(t, k, v) {
      if (v.machine) {
        const F = seated(0.6, -0.05, -6);
        const hands = both((g, i) => lv(F.sh[i].clone().add(V(g * 0.14, 0.42, -0.1)), F.sh[i].clone().add(V(g * 0.14, -0.38, 0.28)), t));
        return { F, hands, ePole: both((g) => V(g, -0.2, -0.3)), ...feetSeated(0.45), items: [...seatBox(0.46, -0.05, 0.42), backPad(-0.3, 1.0, 6), handleBar(hands[0], hands[1], 0.08), ...both((g, i) => ['rod', hands[i], V(g * 0.4, F.sh[i].y, -0.05), 0.025, 'dark'])] };
      }
      const F = frame(V(0, 0.57, 0.25), V(0, 0, -1), V(0, 1, 0));
      const ph = lerp(185, 95, t) * D; const dir = V(0, Math.sin(ph), Math.cos(ph));
      const hands = both((g, i) => F.sh[i].clone().add(V(-g * 0.16, 0, 0)).addScaledVector(dir, 0.53));
      const mid = lv(hands[0], hands[1], 0.5);
      return { F, hands, ePole: both((g) => V(g, 0, 0)), feet: both((g) => V(g * 0.26, 0.08, 0.6)), kPole: both((g) => V(g * 0.2, 1, 0.3)), toe: both((g) => V(g * 0.2, 0, 1)),
        items: [...flatBench(), ['db', mid.clone().addScaledVector(dir, 0.05), dir]] };
    },
    cues: ['Lie on a bench, one dumbbell held over the chest with both hands', 'Soft bend in the elbows, kept the same', 'Lower behind the head to a deep stretch', 'Pull back over the chest using the lats'],
    bad: ['Bending and straightening the elbows', 'Arching the lower back at the stretch', 'Going too heavy for the shoulders'],
  },
  carry: {
    name: 'Suitcase carry', muscles: 'core (obliques), grip', hl: ['core', 'forearm'], cam: [0, 1.0, 0], steps: [['Walk tall', 2.4, 0, 1]],
    pose(t, k, v, clock) {
      const ph = clock * Math.PI * 2 / 1.2;
      const F = frame(V(0, 0.96 + 0.015 * Math.cos(ph * 2), 0), V(-0.03, 1, 0), V(0, 0, 1));
      const feet = both((g, i) => { const q = ph + (i ? Math.PI : 0); return V(g * 0.11, 0.08 + 0.07 * Math.max(0, Math.sin(q)), 0.22 * Math.cos(q)); });
      const hands = [F.sh[0].clone().add(V(0.05, -0.54, 0.02)), F.sh[1].clone().add(V(-0.06, -0.5, 0.15 * Math.cos(ph)))];
      return { F, hands, ePole: both((g) => V(g * 0.2, 0, -1)), feet, kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, 0, 1)), items: [['db', hands[0], V(0, 0, 1)]] };
    },
    cues: ['Heavy dumbbell in one hand only', 'Stand perfectly upright — don’t lean toward the weight', 'Short, controlled steps', 'Switch hands each set'],
    bad: ['Leaning to one side', 'Shrugging the loaded shoulder', 'Rushing the steps'],
  },
  lyingcurl: {
    name: 'Lying leg curl', muscles: 'hamstrings', hl: ['thigh'], cam: [0, 0.8, 0.2], steps: up('Curl the heels up', 'Lower slowly', 1, 2.5, 0.5, 0.4),
    pose(t) {
      const s = nrm(0, 0.12, -1); const F = frame(V(0, 0.8, 0.12), s, V(0, -1, 0.12));
      const a = lerp(5, 115, t) * D;
      const feet = both((g, i) => F.hip[i].clone().add(V(g * 0.01, -0.02, 0.44)).add(V(0, Math.sin(a) * 0.44, Math.cos(a) * 0.44)));
      return { F, hands: both((g) => V(g * 0.22, 0.72, -0.68)), ePole: both((g) => V(g, 0, 0)), feet, kPole: both(() => V(0, -1, 0)), toe: both(() => V(0, -1, 0.3)),
        items: [['obox', V(0, 0.72, -0.08), [0.36, 0.07, 1.25], [V(1, 0, 0), nrm(0, 1, 0.12), nrm(0, -0.12, 1)]], ['box', V(0, 0.36, -0.1), [0.08, 0.72, 0.08], 0, 'steel'],
          ['rod', feet[0].clone().add(V(0.18, 0.06, -0.02)), feet[1].clone().add(V(-0.18, 0.06, -0.02)), 0.045, 'pad'], ...both((g) => ['rod', V(g * 0.22, 0.65, -0.68), V(g * 0.22, 0.8, -0.68), 0.02])] };
    },
    cues: ['Lie face down, knees just off the end of the pad', 'Pad on the lower calves, just above the heels', 'Curl the heels toward the glutes, hips pressed down', 'Lower slowly to straight legs'],
    bad: ['Hips lifting off the pad', 'Kicking the weight up', 'Letting the stack crash'],
  },
  nordic: {
    name: 'Nordic curl', muscles: 'hamstrings', hl: ['thigh'], cam: [0, 0.5, 0.1], steps: [['Lower as slowly as you can', 3, 0, 1], ['Catch with the hands', 0.4, 1, 1], ['Push back up', 1, 1, 0], ['Reset', 0.5, 0, 0]],
    pose(t) {
      const a = lerp(0, 68, t) * D; const dir = V(0, Math.cos(a), Math.sin(a));
      const hip = V(0, 0.08, 0).addScaledVector(dir, 0.44);
      const F = frame(hip.clone().add(V(0, 0.04 * Math.cos(a), 0)), dir, V(0, -Math.sin(a), Math.cos(a)));
      const hands = both((g, i) => F.sh[i].clone().addScaledVector(F.f, lerp(0.12, 0.35, t)).addScaledVector(F.s, -lerp(0.3, 0.05, t)).add(V(g * 0.05, 0, 0)));
      return { F, hands, ePole: both((g) => V(g, -0.5, -0.5)), feet: both((g) => V(g * 0.12, 0.09, -0.42)), kPole: both(() => V(0, -1, 0.1)), toe: both(() => V(0, -0.3, -1)),
        items: [mat(-0.1, 1.6), ['rod', V(-0.25, 0.17, -0.42), V(0.25, 0.17, -0.42), 0.04, 'pad'], ['box', V(0, 0.06, 0.0), [0.4, 0.05, 0.25], 0, 'pad']] };
    },
    cues: ['Kneel on a pad, ankles locked under something solid', 'Hips straight — one line from knees to head', 'Lower forward as slowly as you can', 'Catch with the hands, push back up'],
    bad: ['Bending at the hips to make it easier', 'Dropping fast at the start', 'Arching the lower back'],
  },
  zottman: {
    name: 'Zottman curl', muscles: 'biceps, forearms', hl: ['arm', 'forearm'], cam: [0, 1.05, 0], steps: [['Curl up, palms up', 1, 0, 1], ['Turn palms down', 0.5, 1, 2], ['Lower slowly, palms down', 2, 2, 3], ['Turn palms up', 0.5, 3, 4]],
    pose(t) {
      const F = stand(2); const c = t <= 1 ? t : t <= 2 ? 1 : t <= 3 ? 3 - t : 0; const p = (6 + 124 * c) * D;
      const turn = t <= 1 ? 0 : t <= 2 ? t - 1 : t <= 3 ? 1 : 4 - t;
      const hands = both((g, i) => curlHand(F, i, p, 0.02));
      return { F, hands, ePole: both(() => V(0, -0.2, -1)), ...feetStand(), items: dbs(hands, [lv(V(1, 0, 0), V(0, Math.sin(p), Math.cos(p)), turn).normalize()]) };
    },
    cues: ['Curl up with palms facing up', 'At the top, turn the palms to face down', 'Lower slowly with palms down to work the forearms', 'Turn palms up again at the bottom'],
    bad: ['Swinging the weight up', 'Rushing the lowering', 'Elbows drifting forward'],
  },
});

// Named versions: same movement as a base demo, with their own name, steps and cues.
const as = (base, extra, cfg) => ({ ...ANIMS[base], ...cfg, pose: (t, k, v, c) => ANIMS[base].pose(t, k, { ...v, ...extra }, c) });
Object.assign(ANIMS, {
  chinup: as('pullup', { grip: 'chin' }, { name: 'Chin-up', muscles: 'lats, biceps', cues: ['Palms facing you, hands about shoulder-width', 'Start from a full hang', 'Pull until the chin clears the bar, elbows down and in', 'Lower all the way, under control'], bad: ['Kipping or swinging', 'Half reps', 'Shrugging at the top'] }),
  neutralpull: as('pullup', { grip: 'neutral' }, { name: 'Neutral-grip pull-up', cues: ['Palms facing each other on parallel handles', 'Start from a full hang', 'Drive the elbows down to the ribs', 'Lower all the way, under control'] }),
  assistpull: as('pullup', { assist: 1 }, { name: 'Assisted pull-up', cues: ['Knees on the pad — more counterweight makes it easier', 'Start from straight arms', 'Pull the chest toward the bar', 'Lower slowly; drop the assistance as you get stronger'], bad: ['Bouncing off the pad', 'Half reps', 'Using so much help the back does nothing'] }),
  kneelpd: as('pulldown', { one: 1, kneel: 1 }, { name: 'Kneeling single-arm pulldown', alt: 1, cam: [0, 0.95, 0.1], cues: ['Kneel facing the cable, one handle in one hand', 'Reach long to a full stretch', 'Pull the elbow down to your side', 'Do both sides'], bad: ['Twisting the torso to pull', 'Shrugging', 'Short reps'] }),
  smithsquat: as('squat', { free: 1, bar: 1, smith: 1 }, { name: 'Smith machine squat', cam: [0, 0.95, -0.1], cues: ['Bar on the upper back, feet slightly forward of it', 'Unhook and brace', 'Sit down until the thighs are at least parallel', 'Drive up through the whole foot'], bad: ['Feet directly under the bar (knees take all the load)', 'Bouncing at the bottom', 'Lower back rounding'] }),
  beltsquat: as('squat', { free: 1, belt: 1 }, { name: 'Belt squat', cues: ['Belt around the hips, feet on the platforms', 'Hold the handles lightly for balance', 'Sit straight down, torso upright', 'Drive up — no load on the spine'], bad: ['Leaning forward over the handles', 'Knees caving in', 'Cutting depth short'] }),
  pendsquat: as('squat', { free: 1, pend: 1 }, { name: 'Pendulum squat', cues: ['Back flat on the pad, shoulders under the pads', 'Feet mid-platform', 'Sink as deep as the hips stay on the pad', 'Drive up smoothly'], bad: ['Hips lifting off the pad', 'Heels rising', 'Locking the knees hard at the top'] }),
  pausesquat: as('squat', { free: 1, bar: 1 }, { name: 'Pause squat', cam: [0, 0.95, -0.1], steps: [['Sit down slowly', 2, 0, 1], ['Pause 2 seconds, stay tight', 2, 1, 1], ['Drive up', 1, 1, 0], ['Reset', 0.5, 0, 0]], cues: ['Bar on the upper back, brace', 'Sit to depth and hold still for 2 seconds', 'Stay tight in the hole — no relaxing', 'Drive up out of the pause'], bad: ['Bouncing instead of pausing', 'Losing tightness at the bottom', 'Going too heavy to pause'] }),
  reardeltrow: as('csrow', { wide: 1 }, { name: 'Rear delt row', muscles: 'rear delts, upper back', hl: ['delt', 'trap'], cues: ['Chest on the pad', 'Elbows flared out wide, about 70–90°', 'Row the elbows out and back', 'Squeeze the rear delts, lower slowly'], bad: ['Tucking the elbows in', 'Shrugging', 'Lifting the chest off the pad'] }),
  tbarcs: as('csrow', { tbar: 1 }, { name: 'Chest-supported T-bar row', cues: ['Chest on the pad, close neutral grip', 'Let the bar hang to a full stretch', 'Row the elbows back past the torso', 'Lower slowly'] }),
  inclinewalk: as('walk', { incline: 1 }, { name: 'Incline walk', muscles: 'cardio', cues: ['Treadmill at an incline, a pace you can talk at', 'Stand tall and let the arms swing', 'Push through the whole foot', 'Hands off the rails'], bad: ['Holding the rails and leaning back', 'Hunching forward', 'Incline so steep you need the rails'] }),
  ezcurl: as('curl', { grip: 'bar', ez: 1 }, { name: 'EZ-bar curl', cues: ['Hands on the angled part of the bar', 'Elbows pinned by your sides', 'Curl up, squeeze, lower slowly', 'Easier on the wrists than a straight bar'] }),
  dragcurl: as('curl', { grip: 'bar', drag: 1 }, { name: 'Barbell drag curl', cues: ['Elbows travel back as the bar comes up', 'Drag the bar up along your body', 'Squeeze at the top, under the chest', 'Lower slowly the same way'], bad: ['Letting the bar drift forward', 'Swinging the hips', 'Shrugging'] }),
  bayescurl: as('curl', { grip: 'cable', bayes: 1 }, { name: 'Bayesian cable curl', alt: 1, cues: ['Face away from a low cable, step forward', 'Arm starts slightly behind the body', 'Curl without moving the upper arm', 'Lower to a full stretch'], bad: ['Letting the elbow swing forward', 'Leaning to pull', 'Short reps'] }),
  onecablecurl: as('curl', { grip: 'cable', one: 1 }, { name: 'Single-arm cable curl', alt: 1, cues: ['Handle from a low pulley', 'Elbow pinned by your side', 'Curl and squeeze at the top', 'Lower slowly, then switch arms'] }),
  ropehammer: as('curl', { grip: 'hammer', rope: 1 }, { name: 'Rope hammer curl', cues: ['Rope on a low pulley, palms facing each other', 'Elbows pinned by your sides', 'Curl up, spreading the rope slightly', 'Lower slowly'] }),
  inclinecurl: as('curl', { incline: 1 }, { name: 'Incline dumbbell curl', cam: [0, 0.8, 0], cues: ['Sit back on a 45–60° incline', 'Arms hang straight down, behind the body', 'Curl without letting the elbows drift forward', 'Lower to a full stretch'], bad: ['Elbows swinging forward', 'Lifting the shoulders off the bench', 'Half reps'] }),
  behindlat: as('lateral', { cable: 1, behind: 1 }, { name: 'Behind-the-back cable lateral raise', alt: 1, cues: ['Cable runs behind your back from the low pulley', 'Slight forward lean', 'Raise out to the side, to shoulder height', 'Lower slowly, then switch sides'] }),
  leanlat: as('lateral', { cable: 1, lean: 1 }, { name: 'Lean-away cable lateral raise', alt: 1, cues: ['Hold the post and lean away from it', 'Raise the arm out to the side to shoulder height', 'The lean gives tension at the bottom', 'Lower slowly, then switch sides'], bad: ['Swinging up', 'Shrugging', 'Raising above the shoulder'] }),
  dbrearfly: as('revfly', { bent: 1 }, { name: 'Dumbbell rear delt fly', cues: ['Hinge forward until the torso is nearly flat', 'Arms hang under the shoulders, soft elbows', 'Sweep the arms out wide, squeeze the rear delts', 'Lower slowly'], bad: ['Standing up as you lift', 'Shrugging', 'Bending the elbows into a row'] }),
  cablerearfly: as('revfly', { cable: 1 }, { name: 'Cable rear delt fly', cues: ['Cables at shoulder height, crossed in front', 'Arms long, soft elbows', 'Sweep the arms out and back', 'Return slowly'], bad: ['Bending the elbows to pull', 'Leaning back', 'Shrugging'] }),
  donkeycalf: as('calf', { donkey: 1 }, { name: 'Donkey calf raise', cam: [0, 0.75, 0.2], cues: ['Bend at the hips with the pad on your lower back', 'Balls of the feet on the block, legs straight', 'Full stretch at the bottom, rise and pause', 'Lower slowly'], bad: ['Bending the knees', 'Bouncing', 'Half reps'] }),
  machinethrust: as('bridge', { thrust: 1, machine: 1 }, { name: 'Hip thrust machine', cues: ['Upper back on the pad, belt over the hips', 'Feet flat, heels under the knees at the top', 'Squeeze the glutes to lift until the body is flat', 'Lower slowly'] }),
  smiththrust: as('bridge', { thrust: 1, smith: 1 }, { name: 'Smith machine hip thrust', cues: ['Upper back on a bench, bar padded over the hips', 'Feet flat, heels under the knees at the top', 'Drive the bar up with the glutes, chin tucked', 'Hold, then lower slowly'] }),
  benchthrust: as('bridge', { thrust: 1 }, { name: 'Hip thrust', cues: ['Upper back on a bench', 'Feet flat, heels under the knees at the top', 'Squeeze the glutes to lift until the body is flat', 'Hold, then lower slowly'] }),
  highrow: as('row', { high: 1 }, { name: 'Machine high row', muscles: 'lats, upper back', cues: ['Chest on the pad', 'Pull the handles down and back from above', 'Elbows finish just behind the torso', 'Let the arms rise slowly to a stretch'], bad: ['Lifting the chest off the pad', 'Shrugging', 'Short reps'] }),
  machinerow: as('row', { machine: 1 }, { name: 'Machine row', cues: ['Chest on the pad', 'Pull the elbows back toward the hips', 'Squeeze the shoulder blades', 'Return slowly to a stretch'], bad: ['Leaning back off the pad', 'Shrugging', 'Letting the weight slam'] }),
  arnold: as('press', { arnold: 1 }, { name: 'Arnold press', cues: ['Start with palms facing you, dumbbells in front of the face', 'Turn the palms out as you press', 'Finish overhead, palms forward', 'Reverse the turn on the way down'], bad: ['Arching the lower back', 'Rushing the rotation', 'Short reps'] }),
  bbpress: as('press', { bar: 1 }, { name: 'Seated barbell overhead press', cues: ['Back on the pad, bar at upper-chest height', 'Press straight up past the face', 'Lock out over the head', 'Lower under control to the chin'], bad: ['Arching the lower back', 'Pressing the bar forward', 'Flaring the elbows straight out'] }),
  landmine: as('press', { landmine: 1 }, { name: 'Landmine press', alt: 1, cues: ['Hold the end of the bar at shoulder height', 'Staggered stance, brace the core', 'Press up and forward', 'Lower slowly, then switch arms'], bad: ['Leaning back to press', 'Twisting the torso', 'Elbow flaring wide'] }),
  pendlay: hingeAs({ row: 1, pendlay: 1 }, { name: 'Pendlay row', muscles: 'upper back, lats', hl: ['lat', 'trap', 'delt'], steps: [['Brace, back flat', 0.5, 0, 0], ['Row hard to the lower chest', 0.6, 0, 1], ['Return the bar to the floor', 1, 1, 0], ['Reset', 0.5, 0, 0]],
    cues: ['Torso nearly parallel to the floor', 'Each rep starts from the floor', 'Row explosively to the lower chest', 'Set the bar down and reset'], bad: ['Torso rising every rep', 'Rounding the back', 'Bouncing the bar off the floor'] }),
  tbarrow: hingeAs({ row: 1, tbar: 1 }, { name: 'T-bar row', muscles: 'upper back, lats', hl: ['lat', 'trap'], steps: up('Row to the chest', 'Lower slowly', 1, 2, 0.4, 0.4),
    cues: ['Straddle the bar, close-grip handle', 'Hinge to about 45°, flat back', 'Row the handle to the chest', 'Lower to a full stretch'], bad: ['Standing up every rep', 'Rounding the back', 'Jerking the weight'] }),
  pecdeck: as('fly', { deck: 1 }, { name: 'Pec deck', cam: [0, 1.15, 0], cues: ['Seat height so the handles are at mid-chest', 'Forearms or hands on the pads, elbows soft', 'Squeeze the pads together in front', 'Open slowly to a stretch'], bad: ['Shoulders rolling forward', 'Letting the stack slam', 'Opening past a comfortable stretch'] }),
  crossover: as('fly', { dir: 'hl', cross: 1 }, { name: 'Cable crossover fly', cues: ['Pulleys high, staggered stance', 'Sweep the hands down and together', 'Cross the hands slightly at the bottom', 'Open slowly to a stretch'] }),
  cableshrug: as('shrug', { cable: 1 }, { name: 'Cable shrug', cues: ['Handles from the low pulleys', 'Shrug straight up toward the ears', 'Pause at the top', 'Lower slowly'] }),
  machineshrug: as('shrug', { machine: 1 }, { name: 'Machine shrug', cues: ['Pads on the shoulders, grip the handles', 'Shrug straight up', 'Pause at the top', 'Lower slowly to a stretch'] }),
  machinecurl: as('preacher', { machine: 1 }, { name: 'Machine biceps curl', cues: ['Elbows lined up with the machine’s pivot', 'Upper arms flat on the pad', 'Curl up, squeeze, then lower slowly', 'Stop just short of locking out'] }),
  frenchpress: as('ohext', { db: 1 }, { name: 'Dumbbell French press', cam: [0, 1.3, 0], cues: ['Hold one dumbbell overhead with both hands', 'Elbows point up and stay close', 'Lower behind the head to a deep stretch', 'Extend fully overhead'], bad: ['Elbows flaring wide', 'Arching the lower back', 'Moving the upper arms'] }),
  pinch: as('hold', { pinch: 1 }, { name: 'Plate pinch hold', muscles: 'grip (fingers and thumb)', hl: ['forearm'], cues: ['Pinch two plates together, smooth sides out', 'Arms hang straight', 'Squeeze with fingers and thumb', 'Hold for time'], bad: ['Letting the plates slip and catching them', 'Shrugging'] }),
  smithbench: as('bench', { smith: 1 }, { name: 'Smith machine bench press', cues: ['Bench set so the bar lowers to the lower chest', 'Shoulder blades pinned, feet planted', 'Lower under control, elbows 45–60°', 'Press straight up'] }),
  smithincline: as('bench', { smith: 1, incline: 1 }, { name: 'Smith incline press', cues: ['Bench at about 30°', 'Bar lowers to the upper chest', 'Elbows about 45–60° from the body', 'Press straight up'] }),
  jmpress: as('bench', { close: 1, jm: 1 }, { name: 'JM press', muscles: 'triceps', hl: ['arm'], cues: ['Close grip, bar over the shoulders', 'Lower toward the chin, elbows pointing to the feet', 'Half skull crusher, half close-grip press', 'Press back up'], bad: ['Elbows flaring out', 'Going heavy too soon', 'Bouncing'] }),
  inclinechest: as('chestpress', { incline: 1 }, { name: 'Incline machine press', cues: ['Seat so the handles line up with the upper chest', 'Back flat on the pad', 'Press up and out', 'Return slowly to a stretch'] }),
  machinedip: as('pushdown', { seat: 1 }, { name: 'Machine dip', muscles: 'triceps, chest', hl: ['arm', 'pec'], cues: ['Sit tall, handles at your sides', 'Press down until the arms are straight', 'Elbows stay close to the body', 'Let the handles rise slowly'] }),
  machinelat: as('lateral', { seated: 1, machine: 1 }, { name: 'Machine lateral raise', cues: ['Pads on the outside of the upper arms', 'Lead with the elbows', 'Raise to shoulder height', 'Lower slowly'] }),
  weighteddip: as('dip', { weighted: 1 }, { name: 'Weighted dip', cues: ['Plate or dumbbell hung from a dip belt', 'Shoulders down, chest up', 'Lower until the upper arms are about parallel', 'Press up without locking hard'] }),
  machinepullover: as('pullover', { machine: 1 }, { name: 'Machine pullover', cam: [0, 1.15, 0], cues: ['Seat so the shoulders line up with the pivot', 'Start with the arms overhead in a stretch', 'Drive the arms down and forward with the lats', 'Return slowly'] }),
});

// ── Encyclopedia movements: demos for families the library didn't cover yet ──
const sm = (u) => u * u * (3 - 2 * u); // smoothstep
const seg3 = (t, keys) => { // piecewise interpolation over keyframes [t, value]
  for (let i = 0; i < keys.length - 1; i++) { const [a, A] = keys[i], [b, B] = keys[i + 1]; if (t <= b) return [A, B, sm(clamp01((t - a) / (b - a || 1)))]; }
  const L = keys[keys.length - 1][1]; return [L, L, 0];
};
const lvv = (A, B, u) => lv(A, B, u);
const sideLie = () => frame(V(0, 0.18, 0.15), V(0, 0, -1), V(-1, 0, 0)); // on the left side, head toward -z, facing -x; index 0 is the top side
const lieUp = (y = 0.12) => frame(V(0, y, 0.05), V(0, 0, -1), V(0, 1, 0)); // on the back, head toward -z
const kb = (h, r = 0.085) => ['ball', h.clone().add(V(0, -0.1, 0)), r, 'dark'];
const band = (a, b) => ['rod', a, b, 0.008, 'towel'];
const post = (x, z, h = 1.4) => ['box', V(x, h / 2, z), [0.08, h, 0.08], 0, 'dark'];

Object.assign(ANIMS, {
  pullapart: {
    name: 'Band pull-apart', muscles: 'rear delts, upper back', hl: ['delt', 'trap'], cam: [0, 1.25, 0], steps: up('Pull the band apart', 'Return slowly', 1, 1.6, 0.6, 0.3),
    pose(t) { const F = stand(1); const a = lerp(6, 86, t) * D; const hands = both((g, i) => F.sh[i].clone().add(V(g * Math.sin(a) * 0.53, -0.02, Math.cos(a) * 0.53))); return { F, hands, ePole: both((g) => V(g * 0.2, 1, -0.3)), ...feetStand(), items: [band(hands[0], hands[1])] }; },
    cues: ['Arms straight in front at shoulder height', 'Pull the band apart until it touches the chest', 'Squeeze the shoulder blades, no shrugging', 'Return slowly'], bad: ['Bending the elbows', 'Shrugging', 'Arching the lower back'],
  },
  wallslide: {
    name: 'Wall slide', muscles: 'lower traps, serratus', hl: ['trap', 'delt'], cam: [0, 1.2, 0], steps: up('Slide up', 'Slide down', 1.5, 1.5, 0.5, 0.3),
    pose(t) { const F = stand(0, 0.98, -0.08); const hands = both((g, i) => lv(F.sh[i].clone().add(V(g * 0.3, 0.1, -0.1)), F.sh[i].clone().add(V(g * 0.2, 0.5, -0.1)), t)); return { F, hands, ePole: both((g) => V(g, -0.4, -0.3)), feet: both((g) => V(g * 0.13, 0.08, 0.08)), kPole: both(() => V(0, 0, 1)), toe: both((g) => V(g * 0.15, 0, 1)), items: [['box', V(0, 1.0, -0.26), [1.4, 2.0, 0.08], 0, 'wall']] }; },
    cues: ['Back, head and forearms against the wall', 'Ribs down, lower back gently flat', 'Slide the arms up without losing contact', 'Slide back down to a W'], bad: ['Arching off the wall', 'Shrugging the shoulders up', 'Forcing range that pinches'],
  },
  rotcuff: {
    name: 'External rotation', muscles: 'rotator cuff', hl: ['delt'], cam: [0, 1.1, 0], alt: 1, steps: up('Rotate out', 'Return slowly', 1, 2, 0.4, 0.3),
    pose(t, k, v) {
      if (v.side) {
        const F = sideLie(); const E = F.sh[0].clone().add(V(-0.02, -0.05, UA)); const a = lerp(0, 85, t) * D;
        const top = E.clone().add(V(-Math.cos(a) * FA, Math.sin(a) * FA, 0)); const bottom = F.sh[1].clone().add(V(-0.05, -0.08, -0.4));
        return { F, hands: [top, bottom], ePole: [V(0, 1, 0.3), V(-0.3, 1, 0)], feet: [V(0.03, 0.17, 0.98), V(-0.03, 0.06, 1.0)], kPole: both(() => V(-1, 0, 0)), toe: both(() => V(-0.3, 0, 1)), items: [['db', top, V(0, 0, 1)], mat(0.2)] };
      }
      const F = stand(0); const g = G[k];
      const a = (v.int ? lerp(60, -45, t) : lerp(-45, 60, t)) * D;
      let E, h;
      if (v.ninety) { E = F.sh[k].clone().add(V(g * UA, 0, 0.02)); const b = (v.int ? lerp(90, 5, t) : lerp(5, 90, t)) * D; h = E.clone().add(V(0, Math.sin(b) * FA, Math.cos(b) * FA)); }
      else { E = F.sh[k].clone().add(V(g * 0.03, -UA, 0.03)); h = E.clone().add(V(g * Math.sin(a) * FA, 0, Math.cos(a) * FA)); }
      const hands = both((gg, i) => (i === k ? h : onHip(F, i)));
      const anchor = v.ninety ? V(g * 0.3, h.y, 1.0) : V(v.int ? g * 0.75 : -g * 0.75, h.y, h.z);
      return { F, hands, ePole: both((gg, i) => (i === k ? E.clone().sub(F.sh[k]).add(V(0, 0, -0.1)) : V(gg, 0, -1))), ...feetStand(), items: [v.cable ? pulley(anchor) : ['ball', anchor, 0.03, 'steel'], v.cable ? ['line', anchor, h] : band(anchor, h), v.cable ? column(anchor.x + (anchor.x > 0 ? 0.12 : -0.12), anchor.z) : post(anchor.x, anchor.z)] };
    },
    cues: ['Elbow tucked at your side (or out at 90° for 90/90)', 'Rotate the forearm, the upper arm stays still', 'Light weight, slow tempo', 'Do both sides'], bad: ['Using the torso to swing', 'Elbow drifting away from the side', 'Going too heavy'],
  },
  getup: {
    name: 'Turkish get-up', muscles: 'shoulders, core, hips', hl: ['delt', 'core', 'glute'], cam: [0, 0.8, 0.2], zoom: 1.2,
    steps: [['Roll to the elbow, then the hand', 1.4, 0, 0.33], ['Sweep the leg to a half-kneel', 1.4, 0.33, 0.66], ['Stand up', 1.2, 0.66, 1], ['Reverse every step slowly', 3.5, 1, 0]],
    pose(t) {
      const K = [[0, { p: V(0, 0.12, 0.1), s: V(0, 0.02, -1), f: V(0, 1, 0), sup: V(-0.4, 0.05, -0.2), fa: V(0.13, 0.08, 0.52), fb: V(-0.15, 0.08, 0.9) }],
        [0.33, { p: V(0, 0.13, 0.1), s: nrm(-0.25, 0.8, -0.4), f: nrm(0, 0.45, 0.9), sup: V(-0.38, 0.05, -0.15), fa: V(0.13, 0.08, 0.52), fb: V(-0.15, 0.08, 0.9) }],
        [0.66, { p: V(0, 0.55, 0.1), s: nrm(0, 1, 0.05), f: V(0, 0, 1), sup: V(-0.35, 0.5, 0.15), fa: V(0.13, 0.08, 0.5), fb: V(-0.13, 0.08, -0.32) }],
        [1, { p: V(0, 0.97, 0.12), s: V(0, 1, 0), f: V(0, 0, 1), sup: V(-0.3, 0.75, 0.15), fa: V(0.12, 0.08, 0.15), fb: V(-0.12, 0.08, 0.1) }]];
      const [A, B, u] = seg3(t, K);
      const F = frame(lv(A.p, B.p, u), lv(A.s, B.s, u).normalize(), lv(A.f, B.f, u).normalize());
      const up = F.sh[0].clone().add(V(0.02, 0.55, 0)); const hands = [up, lv(A.sup, B.sup, u)];
      return { F, hands, ePole: [V(1, 0, 0), V(-1, 0, 0)], feet: [lv(A.fa, B.fa, u), lv(A.fb, B.fb, u)], kPole: both(() => V(0, 1, 0.4)), toe: both(() => V(0, 0.2, 1)), items: [kb(up.clone().add(V(0, 0.16, 0))), mat(0.2)] };
    },
    cues: ['Eyes on the kettlebell the whole time', 'Arm holding the bell stays straight and vertical', 'Move in clear stages: elbow, hand, hips, knee, stand', 'Learn it with no weight or a shoe on the fist first'], bad: ['Bending the working elbow', 'Rushing between stages', 'Looking away from the bell'],
  },
  highcurl: {
    name: 'High cable curl', muscles: 'biceps', hl: ['arm'], cam: [0, 1.3, 0], zoom: 1.15, steps: up('Curl toward the head', 'Return slowly', 1, 2, 0.5, 0.3),
    pose(t) { const F = stand(0); const p = lerp(5, 115, t) * D; const E = both((g, i) => F.sh[i].clone().add(V(g * UA, 0.02, 0))); const hands = both((g, i) => E[i].clone().add(V(g * Math.cos(p) * FA, Math.sin(p) * FA, 0)));
      const items = both((g, i) => V(g * 1.05, 1.9, 0)).flatMap((pp, i) => [pulley(pp), ['line', pp, hands[i]], ['ball', hands[i], 0.03, 'steel'], column(G[i] * 1.17, 0)]);
      return { F, hands, ePole: both((g, i) => E[i].clone().sub(F.sh[i]).add(V(0, -0.2, -0.1))), ...feetStand(0.15), items }; },
    cues: ['Arms out at shoulder height, handles from high pulleys', 'Upper arms stay still', 'Curl the hands toward the head and squeeze', 'Return slowly'], bad: ['Dropping the elbows', 'Leaning into the curl', 'Rushing'],
  },
  pistol: {
    name: 'Pistol squat', muscles: 'quads, glutes', hl: ['thigh', 'glute'], cam: [0, 0.8, 0], alt: 1, steps: down('Lower on one leg', 'Stand up', 2.2, 1.2, 0.3, 0.5),
    pose(t, k, v) {
      const F = frame(lv(V(0, 0.97, 0), V(0, 0.45, -0.3), t), lean(lerp(4, 42, t)), V(0, 0, 1));
      const g = G[k]; const o = 1 - k; const feet = []; feet[k] = V(g * 0.1, 0.08, 0.03);
      feet[o] = v.shrimp ? F.hip[o].clone().add(V(0, lerp(-0.6, -0.3, t), lerp(-0.4, -0.5, t))) : F.hip[o].clone().add(V(0, lerp(-0.82, -0.12, t), lerp(0.25, 0.84, t)));
      const hands = v.shrimp ? both((gg, i) => (i === o ? feet[o].clone().add(V(0, 0.06, -0.02)) : F.sh[i].clone().add(V(gg * 0.05, -0.05, 0.5)))) : both((gg, i) => F.sh[i].clone().add(V(gg * 0.05, -0.05, 0.5)));
      const kp = []; kp[k] = V(g * 0.2, 0, 1); kp[o] = v.shrimp ? V(0, -1, 0.2) : V(0, 1, 0.2);
      return { F, hands, ePole: both((gg) => V(gg, -1, 0)), feet, kPole: kp, toe: both(() => V(0, 0, 1)) };
    },
    cues: ['Free leg straight out in front (pistol) or bent behind (shrimp)', 'Arms forward for balance', 'Sit down slowly, heel stays flat', 'Use a box or door frame to assist at first'], bad: ['Heel lifting', 'Knee caving in', 'Dropping into the bottom'],
  },
  revnordic: {
    name: 'Reverse Nordic', muscles: 'quads', hl: ['thigh'], cam: [0, 0.6, 0], steps: [['Lean back slowly', 2.5, 0, 1], ['Pause', 0.4, 1, 1], ['Return upright', 1.2, 1, 0], ['Reset', 0.4, 0, 0]],
    pose(t, k, v) {
      const a = lerp(0, v.short ? 22 : 40, t) * D; const dir = V(0, Math.cos(a), -Math.sin(a));
      const hip = V(0, 0.08, 0.1).addScaledVector(dir, 0.44);
      const F = frame(hip, dir, V(0, Math.sin(a), Math.cos(a)));
      const hands = both((g, i) => F.sh[i].clone().addScaledVector(F.f, 0.1).addScaledVector(F.s, -0.18).add(V(-g * 0.22, 0, 0)));
      return { F, hands, ePole: both((g) => V(g, -0.5, 0.2)), feet: both((g) => V(g * 0.12, 0.09, -0.34)), kPole: both(() => V(0, -1, 0.2)), toe: both(() => V(0, -0.3, -1)), items: [mat(0, 1.4)] };
    },
    cues: ['Kneel tall, hips straight, arms crossed', 'Lean back as one straight line from knees to head', 'Only go as far as the knees are comfortable', 'Squeeze the quads to come back up'], bad: ['Bending at the hips', 'Arching the lower back', 'Going past a comfortable range'],
  },
  clamshell: {
    name: 'Clamshell', muscles: 'glute med', hl: ['glute'], cam: [0, 0.35, 0.2], low: 1, steps: up('Open the knee', 'Close slowly', 1, 1.6, 0.6, 0.3),
    pose(t, k, v) {
      const F = sideLie(); const a = lerp(0, 50, t) * D;
      const feet = [V(-0.02, 0.15, 0.62), V(-0.04, 0.07, 0.62)];
      const items = [mat(0.2)]; if (v.band) items.push(band(F.hip[0].clone().add(V(-0.3, 0, 0.3)), F.hip[1].clone().add(V(-0.3, 0, 0.3))));
      return { F, hands: [F.at(0.05, 0.25, 0.25), F.sh[1].clone().add(V(-0.05, -0.08, -0.4))], ePole: [V(-1, 1, 0), V(-0.3, 1, 0)], feet, kPole: [V(-Math.cos(a), Math.sin(a), 0), V(-1, 0, 0)], toe: both(() => V(0, 0, 1)), items };
    },
    cues: ['Lie on your side, knees bent about 45°, feet together', 'Keep the hips stacked, don’t roll back', 'Lift the top knee like a clamshell', 'Pause, then close slowly'], bad: ['Rolling the pelvis back', 'Rushing', 'Feet coming apart'],
  },
  sidelegraise: {
    name: 'Side-lying leg raise', muscles: 'glute med', hl: ['glute'], cam: [0, 0.35, 0.2], low: 1, steps: up('Raise the top leg', 'Lower slowly', 1, 1.6, 0.6, 0.3),
    pose(t) {
      const F = sideLie(); const a = lerp(2, 38, t) * D;
      const feet = [F.hip[0].clone().add(V(0, Math.sin(a) * 0.86, Math.cos(a) * 0.86)), F.hip[1].clone().add(V(0, 0, 0.86))];
      return { F, hands: [F.at(0.05, 0.25, 0.25), F.sh[1].clone().add(V(-0.05, -0.08, -0.4))], ePole: [V(-1, 1, 0), V(-0.3, 1, 0)], feet, kPole: both(() => V(-1, 0, 0)), toe: both(() => V(-0.5, 0, 1)), items: [mat(0.2)] };
    },
    cues: ['Body in one line, hips stacked', 'Toes point forward, not up', 'Lift the top leg slightly behind the body line', 'Lower slowly'], bad: ['Rolling the hips back', 'Swinging the leg', 'Lifting too high and hiking the hip'],
  },
  bandwalk: {
    name: 'Lateral band walk', muscles: 'glute med', hl: ['glute'], cam: [0, 0.75, 0], alt: 1, steps: [['Step out', 0.7, 0, 1], ['Bring the other foot in', 0.7, 1, 0]],
    pose(t, k) {
      const g = G[k]; const F = frame(V(g * 0.06 * t, 0.84, -0.06), lean(16), V(0, 0, 1));
      const feet = both((gg, i) => V(gg * 0.16 + (i === k ? g * 0.16 * t : 0), 0.08 + (i === k ? 0.04 * Math.sin(Math.PI * t) : 0), 0.03));
      const items = [band(feet[0].clone().add(V(0, 0.08, 0)), feet[1].clone().add(V(0, 0.08, 0)))];
      return { F, hands: [onHip(F, 0), onHip(F, 1)], ePole: both((gg) => V(gg, -0.4, -0.5)), feet, kPole: both((gg) => V(gg * 0.4, 0, 1)), toe: both((gg) => V(gg * 0.1, 0, 1)), items };
    },
    cues: ['Band around the ankles or above the knees', 'Quarter squat, chest up', 'Step sideways, keep tension in the band', 'Don’t let the feet snap together'], bad: ['Standing up tall between steps', 'Knees caving in', 'Feet coming fully together'],
  },
  latlunge: {
    name: 'Lateral lunge', muscles: 'adductors, glutes, quads', hl: ['thigh', 'glute'], cam: [0, 0.8, 0], alt: 1, steps: down('Shift and sit to one side', 'Push back to the middle', 1.8, 1, 0.3, 0.4),
    pose(t, k, v) {
      const g = G[k]; const o = 1 - k; const w = v.cossack ? 0.48 : 0.4;
      const F = frame(V(g * 0.28 * t, lerp(0.9, v.cossack ? 0.38 : 0.55, t), -0.1 * t), lean(lerp(4, 22, t)), V(0, 0, 1));
      const feet = both((gg) => V(gg * w, 0.08, 0.02));
      const kp = []; kp[k] = V(g * 0.3, 0, 1); kp[o] = V(0, 1, 0.2);
      const tp = []; tp[k] = V(g * 0.2, 0, 1); tp[o] = v.cossack ? V(0, 1, 0.3) : V(G[o] * 0.2, 0, 1);
      return { F, hands: both((gg, i) => F.sh[i].clone().add(V(-gg * 0.06, -0.15, 0.4))), ePole: both((gg) => V(gg, -1, 0)), feet, kPole: kp, toe: tp };
    },
    cues: ['Wide stance, toes slightly out', 'Sit back and down over one leg, the other stays straight', 'Heel of the working leg stays down', 'Push back to the middle and switch'], bad: ['Knee caving inward', 'Heel lifting', 'Rounding the back to get lower'],
  },
  ninety: {
    name: '90/90 hip switch', muscles: 'hip rotators', hl: ['glute'], cam: [0, 0.4, 0], low: 1, steps: [['Switch the knees over', 1.5, 0, 1], ['Settle and breathe', 1, 1, 1], ['Switch back', 1.5, 1, 0], ['Settle', 1, 0, 0]],
    pose(t) {
      const a = lerp(-1, 1, t); const F = frame(V(0, 0.14, 0), nrm(0, 1, 0.06), V(0, 0, 1));
      const pole = (g) => V(g * 0.4 + a * 0.6, 1, 0.3);
      const feet = [V(lerp(0.55, 0.25, (a + 1) / 2), 0.06, lerp(-0.25, 0.45, (a + 1) / 2)), V(lerp(-0.25, -0.55, (a + 1) / 2), 0.06, lerp(0.45, -0.25, (a + 1) / 2))];
      return { F, hands: both((g) => V(g * 0.32, 0.05, -0.2)), ePole: both((g) => V(g, 0, -0.5)), feet, kPole: [pole(1), pole(-1)], toe: both(() => V(0, 0.3, 1)), items: [mat(0)] };
    },
    cues: ['Sit tall, both knees bent at about 90°', 'Rotate the knees from one side to the other', 'Use the hands for support if needed', 'Move slowly, no forcing'], bad: ['Slumping the back', 'Forcing the knees down', 'Rushing the switch'],
  },
  pogo: {
    name: 'Pogo hops', muscles: 'calves, ankles', hl: ['calf'], cam: [0, 0.8, 0], steps: [['Quick, small bounces', 2.4, 0, 1]],
    pose(t, k, v, clock) {
      const h = (v.low ? 0.025 : 0.06) * Math.abs(Math.sin(clock * Math.PI * 2.2));
      const F = frame(V(0, 0.98 + h, 0), lean(2), V(0, 0, 1));
      const feet = both((g, i) => (v.one && i === 1 ? F.hip[i].clone().add(V(0, -0.55, -0.35)) : V(g * 0.13, 0.08 + h, 0.03)));
      return { F, hands: both((g, i) => F.sh[i].clone().add(V(g * 0.08, -0.42, 0.18))), ePole: both((g) => V(g * 0.3, -1, -1)), feet, kPole: both((g, i) => (v.one && i === 1 ? V(0, 0, 1) : V(0, 0, 1))), toe: both(() => (h > 0.01 ? V(0, -0.5, 1) : V(0, 0, 1))) };
    },
    cues: ['Stay on the balls of the feet', 'Knees almost straight, springy ankles', 'Land softly and bounce right away', 'Short sets, stop when you get sloppy'], bad: ['Landing flat-footed', 'Bending the knees a lot', 'Going on when the calves are tired'],
  },
  floorcrunch: {
    name: 'Crunch', muscles: 'abs', hl: ['core'], cam: [0, 0.3, 0], low: 1, steps: up('Curl up', 'Lower slowly', 1, 1.5, 0.4, 0.3),
    pose(t, k, v) {
      const s = nrm(0, lerp(0.02, 0.6, t), -1); const F = frame(V(0, 0.12, 0.05), s, V(0, -s.z, s.y));
      const hands = both((g, i) => F.neck.clone().addScaledVector(F.s, 0.12).addScaledVector(F.r, g * 0.12).addScaledVector(F.f, -0.06));
      const items = [mat(0.1)]; if (v.ball) items.push(['ball', V(0, -0.05, 0.0), 0.32, 'dark']);
      if (v.weight) items.push(['plate', F.at(0, 0.4, 0.1), F.f, 0.13]);
      return { F, hands: v.weight ? both((g) => F.at(g * 0.1, 0.4, 0.14)) : hands, ePole: both((g) => V(g, 0, -0.5)), feet: both((g) => V(g * 0.14, 0.08, 0.52)), kPole: both(() => V(0, 1, 0.3)), toe: both(() => V(0, 0, 1)), items };
    },
    cues: ['Knees bent, feet flat', 'Hands lightly behind the head or across the chest', 'Curl the ribs toward the pelvis', 'Lower slowly, no yanking on the neck'], bad: ['Pulling the head with the hands', 'Swinging up', 'Holding the breath'],
  },
  legraise: {
    name: 'Lying leg raise', muscles: 'abs, hip flexors', hl: ['core'], cam: [0, 0.35, 0.15], low: 1, steps: up('Raise', 'Lower slowly', 1, 2, 0.4, 0.3),
    pose(t, k, v) {
      const F = lieUp(v.flag ? 0.14 : 0.12);
      let feet;
      if (v.straight || v.flag) { const a = lerp(6, 85, t) * D; feet = both((g, i) => F.hip[i].clone().add(V(0, Math.sin(a) * 0.86, Math.cos(a) * 0.86))); }
      else if (v.bent) feet = both((g, i) => lv(F.hip[i].clone().add(V(0, 0.05, 0.8)), F.hip[i].clone().add(V(0, 0.44, 0.44)), t));
      else if (v.march) feet = both((g, i) => (i === k ? lv(F.hip[i].clone().add(V(0, -0.05, 0.52)), F.hip[i].clone().add(V(0, 0.44, 0.44)), t) : F.hip[i].clone().add(V(0, -0.05, 0.52))));
      else feet = both((g, i) => (i === k ? lv(F.hip[i].clone().add(V(0, -0.05, 0.52)), F.hip[i].clone().add(V(0, -0.04, 0.86)), t) : F.hip[i].clone().add(V(0, -0.05, 0.52))));
      for (const f of feet) f.y = Math.max(f.y, 0.07);
      const hands = v.flag ? both((g) => V(g * 0.12, 0.2, -0.55)) : both((g) => V(g * 0.28, 0.045, 0.0));
      return { F, hands, ePole: both((g) => V(g, 1, 0)), feet, kPole: both(() => V(0, 1, 0.3)), toe: both(() => V(0, 0.4, 1)), items: [mat(0.1)] };
    },
    cues: ['Lower back gently pressed into the floor', 'Move the legs slowly and with control', 'Shorten the lever (bend the knees) if the back arches', 'Breathe out as you raise'], bad: ['Lower back arching off the floor', 'Swinging the legs', 'Holding the breath'],
  },
  sidebend: {
    name: 'Side bend', muscles: 'obliques', hl: ['core'], cam: [0, 1.0, 0], alt: 1, steps: up('Bend to the side', 'Return tall', 1, 1.4, 0.3, 0.3),
    pose(t, k, v) {
      const g = G[k]; const a = lerp(0, 22, t) * D;
      const F = frame(V(0, 0.98, 0), V(g * Math.sin(a), Math.cos(a), 0), V(0, 0, 1));
      const hands = both((gg, i) => (i === k ? F.sh[i].clone().add(V(gg * 0.05, -0.55, 0.02)) : v.free ? F.sh[i].clone().add(V(gg * 0.1, 0.5, 0)) : onHip(F, i)));
      const items = [];
      if (v.db) items.push(['db', hands[k], V(0, 0, 1)]);
      if (v.cable) { const pp = V(g * 0.55, 0.15, 0.02); items.push(pulley(pp), ['line', pp, hands[k]], column(g * 0.67, 0.02, 1.2)); }
      return { F, hands, ePole: both((gg) => V(gg, 0, -0.5)), ...feetStand(0.16), items };
    },
    cues: ['Stand tall, feet hip-width', 'Bend straight to the side, not forward', 'Come back up by squeezing the opposite side', 'Do both sides'], bad: ['Twisting or leaning forward', 'Going too heavy and jerking', 'Using a huge range that strains the back'],
  },
  bear: {
    name: 'Bear hold', muscles: 'core, shoulders', hl: ['core', 'delt'], cam: [0, 0.55, 0], steps: HOLD,
    pose(t, k, v, clock) {
      const ph = v.crawl ? clock * Math.PI * 2 / 1.1 : 0; const dirz = v.back ? -1 : 1;
      const F = frame(V(0, 0.66, -0.26), nrm(0, 0.02, 1), V(0, -1, 0.02));
      const hands = both((g, i) => V(g * 0.2, 0.045 + (v.crawl ? 0.04 * Math.max(0, Math.sin(ph + (i ? Math.PI : 0))) : 0), F.sh[i].z + (v.crawl ? dirz * 0.1 * Math.cos(ph + (i ? Math.PI : 0)) : 0)));
      const feet = both((g, i) => V(g * 0.12, 0.08 + (v.crawl ? 0.04 * Math.max(0, Math.sin(ph + (i ? 0 : Math.PI))) : 0), -0.7 + (v.crawl ? dirz * 0.1 * Math.cos(ph + (i ? 0 : Math.PI)) : 0)));
      return { F, hands, ePole: both(() => V(0, 0, -1)), feet, kPole: both(() => V(0, -1, 0.6)), toe: both(() => V(0, -0.4, -1)), items: [mat(-0.2)] };
    },
    cues: ['Hands under shoulders, knees under hips', 'Lift the knees an inch off the floor', 'Back flat, breathe steadily', 'For the crawl: move opposite hand and foot together, small steps'], bad: ['Hips shooting up high', 'Holding the breath', 'Big steps that twist the hips'],
  },
  lsit: {
    name: 'L-sit', muscles: 'abs, hip flexors, triceps', hl: ['core', 'arm'], cam: [0, 0.45, 0], low: 1, steps: HOLD,
    pose(t, k, v) {
      const y = v.par ? 0.42 : 0.3; const F = frame(V(0, y, -0.05), nrm(0, 1, 0.05), V(0, 0, 1));
      const hands = both((g, i) => V(g * 0.24, v.par ? 0.28 : 0.045, -0.02));
      let feet;
      if (v.tuck) feet = both((g, i) => F.hip[i].clone().add(V(g * 0.02, -0.04, 0.38)));
      else { const a = (v.v ? 35 : 0) * D; feet = both((g, i) => F.hip[i].clone().add(V(0, Math.sin(a) * 0.86, Math.cos(a) * 0.86))); }
      const items = v.par ? both((g) => ['bar', V(g * 0.24, 0.28, -0.25), V(g * 0.24, 0.28, 0.2), 0.02]).concat(both((g) => ['box', V(g * 0.24, 0.13, -0.02), [0.05, 0.26, 0.4], 0, 'dark'])) : [mat(0.1)];
      return { F, hands, ePole: both((g) => V(g * 0.2, 0, -1)), feet, kPole: both(() => V(0, 1, 0.2)), toe: both(() => V(0, 0.2, 1)), items };
    },
    cues: ['Press the floor or handles away, shoulders down', 'Lift the hips and hold the legs up', 'Start with knees tucked, straighten as you get stronger', 'Short holds, full tension'], bad: ['Shrugging the shoulders', 'Rounding forward and collapsing', 'Holding the breath'],
  },
  clean: {
    name: 'Clean', muscles: 'full body: hips, legs, upper back', hl: ['glute', 'thigh', 'trap'], cam: [0, 0.95, 0],
    steps: [['Set up in the hinge', 0.6, 0, 0], ['Drive the hips through', 0.45, 0, 0.6], ['Catch at the shoulders', 0.35, 0.6, 1], ['Stand tall', 0.5, 1, 1], ['Return to the start', 1.4, 1, 0]],
    pose(t, k, v) {
      const hingeU = 1 - clamp01(t / 0.6); const catchU = clamp01((t - 0.6) / 0.4);
      const th = lerp(2, v.hang ? 30 : 48, hingeU) + 8 * Math.sin(Math.PI * catchU);
      const F = frame(lv(V(0, 0.97, 0), V(0, v.hang ? 0.82 : 0.66, -0.22), hingeU).add(V(0, -0.1 * Math.sin(Math.PI * catchU), 0)), lean(th), V(0, -Math.sin(th * D), Math.cos(th * D)));
      const hangH = both((g, i) => F.sh[i].clone().add(V(g * 0.04, -0.55, 0.02)));
      const rack = both((g, i) => F.sh[i].clone().addScaledVector(F.r, g * (v.kb ? 0.02 : 0.05)).addScaledVector(F.f, 0.14).addScaledVector(F.s, -0.02));
      const hands = both((g, i) => lv(hangH[i], rack[i], catchU));
      const items = v.kb ? (v.two ? hands.map((h) => kb(h)) : [kb(hands[0])]) : v.bag ? [['box', lv(hands[0], hands[1], 0.5).add(V(0, 0.05, 0.05)), [0.5, 0.25, 0.25], 0, 'dark']] : v.dowel ? [['bar', hands[0].clone().add(V(0.45, 0, 0)), hands[1].clone().add(V(-0.45, 0, 0)), 0.014, 'wood']] : barbell(hands[0], hands[1], 0.2);
      if (v.kb && !v.two) hands[1] = lv(onHip(F, 1), F.sh[1].clone().add(V(-0.3, -0.2, 0.1)), catchU);
      return { F, hands, ePole: both((g) => lv(V(g * 0.3, 0, -1), V(g * 0.3, -1, 1), catchU)), feet: both((g) => V(g * 0.15, 0.08, 0.02)), kPole: both((g) => V(g * 0.2, 0, 1)), toe: both((g) => V(g * 0.15, 0, 1)), items };
    },
    cues: ['Start with a flat back, weight close', 'Drive with the legs and hips — the arms stay long at first', 'Pull yourself under and catch at the shoulders, elbows forward', 'Learn with a coach; light weight first'], bad: ['Pulling early with the arms', 'Rounding the back', 'Catching with the elbows down'],
  },
  snatch: {
    name: 'Snatch', muscles: 'full body: hips, legs, shoulders', hl: ['glute', 'thigh', 'delt'], cam: [0, 1.05, 0],
    steps: [['Set up in the hinge', 0.6, 0, 0], ['Drive the hips through', 0.45, 0, 0.6], ['Punch overhead', 0.35, 0.6, 1], ['Stand tall, arms locked', 0.6, 1, 1], ['Return to the start', 1.6, 1, 0]],
    pose(t, k, v) {
      const hingeU = 1 - clamp01(t / 0.6); const catchU = clamp01((t - 0.6) / 0.4);
      const th = lerp(2, v.hang ? 30 : 48, hingeU);
      const F = frame(lv(V(0, 0.97, 0), V(0, v.hang ? 0.82 : 0.66, -0.22), hingeU).add(V(0, -0.12 * Math.sin(Math.PI * catchU), 0)), lean(th), V(0, -Math.sin(th * D), Math.cos(th * D)));
      const w = v.kb ? 0.04 : 0.3;
      const hangH = both((g, i) => F.sh[i].clone().add(V(g * (v.kb ? 0.04 : 0.2), -0.52, 0.04)));
      const top = both((g, i) => F.sh[i].clone().add(V(g * w, 0.5, -0.02)));
      const hands = both((g, i) => lv(hangH[i], top[i], catchU));
      if (v.kb) hands[1] = onHip(F, 1);
      const items = v.kb ? [kb(hands[0])] : barbell(hands[0], hands[1], 0.2, 1.9);
      return { F, hands, ePole: both((g) => V(g, -0.3, -0.4)), feet: both((g) => V(g * 0.16, 0.08, 0.02)), kPole: both((g) => V(g * 0.2, 0, 1)), toe: both((g) => V(g * 0.15, 0, 1)), items };
    },
    cues: ['Wide grip (barbell) or one bell, flat back', 'Hips drive the weight up, arms guide it', 'Punch through to lock out overhead', 'Learn with a coach; technique before load'], bad: ['Pressing it out slowly', 'Bending the elbows overhead', 'Rounding the back'],
  },
  thruster: {
    name: 'Thruster', muscles: 'quads, glutes, shoulders', hl: ['thigh', 'glute', 'delt'], cam: [0, 1.0, 0],
    steps: [['Squat with the weight at the shoulders', 1.2, 0, 1], ['Drive up and press', 0.8, 1, 2], ['Lower to the shoulders', 1, 2, 3]],
    pose(t, k, v) {
      const depth = t <= 1 ? t : t <= 2 ? 2 - t : 0; const over = t <= 1 ? 0 : t <= 2 ? t - 1 : 3 - t;
      const F = frame(lv(V(0, 0.97, 0), V(0, 0.58, -0.24), depth), lean(lerp(4, 30, depth)), V(0, 0, 1));
      const rack = both((g, i) => F.sh[i].clone().addScaledVector(F.r, g * 0.06).addScaledVector(F.f, 0.13).addScaledVector(F.s, 0.02));
      const top = both((g, i) => F.sh[i].clone().add(V(g * 0.08, 0.52, 0.02)));
      const hands = both((g, i) => lv(rack[i], top[i], over));
      const items = v.db ? dbs(hands, [V(1, 0, 0)]) : v.kb ? hands.map((h) => kb(h.clone().add(V(0, 0.12, 0)))) : barbell(hands[0], hands[1], 0.2);
      return { F, hands, ePole: both((g) => lv(V(g * 0.3, -1, 1), V(g, -0.6, 0.2), over)), feet: both((g) => V(g * 0.16, 0.08, 0.03)), kPole: both((g) => V(g * 0.35, 0, 1)), toe: both((g) => V(g * 0.3, 0, 1)), items };
    },
    cues: ['Weight racked at the shoulders, elbows up', 'Squat down with the chest tall', 'Drive up and use that momentum to press overhead', 'Lower to the shoulders and go again'], bad: ['Pressing before the legs finish', 'Elbows dropping in the squat', 'Arching the back overhead'],
  },
  boxjump: {
    name: 'Box jump', muscles: 'quads, glutes, calves', hl: ['thigh', 'glute'], cam: [0, 0.9, 0.15],
    steps: [['Dip and swing the arms', 0.5, 0, 0.35], ['Jump', 0.35, 0.35, 0.75], ['Land softly on the box', 0.45, 0.75, 1], ['Stand, then step down', 1.6, 1, 0]],
    pose(t, k, v) {
      const box = v.low ? 0.25 : 0.45; const dip = t < 0.35 ? sm(t / 0.35) : t < 0.75 ? 1 - sm((t - 0.35) / 0.4) : sm((t - 0.75) / 0.25) * 0.6;
      const fly = clamp01((t - 0.35) / 0.6); const z = lerp(-0.38, 0.22, sm(fly)); const base = t >= 0.75 ? box : t > 0.35 ? box * sm(fly) + 0.18 * Math.sin(Math.PI * fly) : 0;
      const F = frame(V(0, 0.97 - 0.32 * dip + base, z - 0.15 * dip), lean(4 + 30 * dip), V(0, 0, 1));
      const feet = both((g) => V(g * 0.15, 0.08 + (t >= 0.75 ? box : t > 0.35 ? base + 0.1 * Math.sin(Math.PI * fly) : 0), z + 0.02));
      const hands = both((g, i) => F.sh[i].clone().add(V(g * 0.08, -0.45 + 0.6 * (t > 0.35 && t < 0.75 ? Math.sin(Math.PI * fly) : 0), lerp(0.25, -0.3, dip))));
      return { F, hands, ePole: both((g) => V(g * 0.3, -1, 0)), feet, kPole: both((g) => V(g * 0.3, 0, 1)), toe: both(() => V(0, 0, 1)), items: [['box', V(0, box / 2, 0.28), [0.6, box, 0.5], 0, 'wood']] };
    },
    cues: ['Stand close to a sturdy box', 'Swing the arms and jump up', 'Land softly in a quarter squat, whole foot on the box', 'Step down — don’t jump down'], bad: ['Box too high, landing in a deep squat', 'Knees caving on landing', 'Jumping back down repeatedly'],
  },
  medball: {
    name: 'Medicine-ball slam', muscles: 'full body, core', hl: ['core', 'lat'], cam: [0, 1.0, 0.1], steps: [['Reach overhead', 0.6, 0, 1], ['Slam it down', 0.35, 1, 0], ['Pick it up', 0.8, 0, 0]],
    pose(t, k, v) {
      if (v.pass) {
        const F = stand(4); const c = lv(F.at(0, 0.38, 0.18), F.at(0, 0.4, 0.62), 1 - t);
        const hands = both((g) => c.clone().add(V(g * 0.1, 0, 0)));
        return { F, hands, ePole: both((g) => V(g, -0.6, -0.2)), feet: [V(0.14, 0.08, 0.15), V(-0.14, 0.08, -0.15)], kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, 0, 1)), items: [['ball', c.clone().addScaledVector(F.f, 0.1), 0.12, 'dark']] };
      }
      const th = lerp(50, -4, t); const F = frame(V(0, lerp(0.75, 0.98, t), lerp(-0.2, 0, t)), lean(th), V(0, -Math.sin(th * D), Math.cos(th * D)));
      const c = t > 0.5 ? F.sh[0].clone().add(F.sh[1]).multiplyScalar(0.5).add(V(0, 0.5 * (t - 0.5) * 2 + 0.05, 0.08)) : lv(V(0, 0.16, 0.35), F.at(0, 0.5, 0.3), t * 2);
      const hands = both((g) => c.clone().add(V(g * 0.11, 0, 0)));
      return { F, hands, ePole: both((g) => V(g, -0.3, -0.3)), feet: both((g) => V(g * 0.18, 0.08, 0.02)), kPole: both((g) => V(g * 0.3, 0, 1)), toe: both((g) => V(g * 0.2, 0, 1)), items: [['ball', c.clone().add(V(0, 0, 0.05)), 0.13, 'dark']] };
    },
    cues: ['Clear space and a non-bouncing ball', 'Reach tall, then slam down with the whole body', 'Hinge and squat to pick it up, flat back', 'Throws: rotate through the hips, not just the arms'], bad: ['Rounding the back to pick it up', 'Using a ball that bounces back', 'Throwing in a cramped space'],
  },
  sled: {
    name: 'Sled push', muscles: 'legs, glutes, conditioning', hl: ['thigh', 'glute'], cam: [0, 0.8, 0.2], steps: [['Drive with short, powerful steps', 2.4, 0, 1]],
    pose(t, k, v, clock) {
      const ph = clock * Math.PI * 2 / (v.heavy ? 1.3 : 0.9);
      if (v.drag) {
        const F = frame(V(0, 0.92, 0), lean(-12), V(0, 0, 1));
        const feet = both((g, i) => { const q = ph + (i ? Math.PI : 0); return V(g * 0.12, 0.08 + 0.06 * Math.max(0, Math.sin(q)), -0.2 * Math.cos(q)); });
        const hands = both((g, i) => F.sh[i].clone().add(V(g * 0.05, -0.35, 0.3)));
        const s = V(0, 0.12, 1.7);
        return { F, hands, ePole: both((g) => V(g, -1, 0)), feet, kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, 0, 1)), items: [['box', s, [0.6, 0.12, 0.8], 0, 'steel'], ...hands.map((h) => ['line', h, s.clone().add(V(0, 0.05, -0.35))]), ['plate', s.clone().add(V(0, 0.2, 0)), V(0, 1, 0), 0.22]] };
      }
      const th = 50; const F = frame(V(0, 0.82, -0.2), lean(th), V(0, -Math.sin(th * D), Math.cos(th * D)));
      const feet = both((g, i) => { const q = ph + (i ? Math.PI : 0); return V(g * 0.13, 0.08 + 0.07 * Math.max(0, Math.sin(q)), -0.45 + 0.28 * Math.cos(q)); });
      const hands = both((g) => V(g * 0.22, 1.0, 0.42));
      return { F, hands, ePole: both((g) => V(g, -1, -0.3)), feet, kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, -0.2, 1)), items: [['box', V(0, 0.08, 0.75), [0.6, 0.12, 0.8], 0, 'steel'], ...both((g) => ['rod', V(g * 0.22, 0.12, 0.45), V(g * 0.22, 1.05, 0.42), 0.025, 'steel']), ['plate', V(0, 0.25, 0.85), V(0, 1, 0), 0.22]] };
    },
    cues: ['Lean in, arms straight or bent on the handles', 'Short, powerful steps on the balls of the feet', 'Keep a flat back and braced core', 'Drag: walk backward with straight arms, sit back slightly'], bad: ['Rounding the back', 'Long, slow strides', 'Looking straight down the whole time'],
  },
  ropes: {
    name: 'Battle rope waves', muscles: 'shoulders, conditioning', hl: ['delt', 'core'], cam: [0, 0.9, 0.4], steps: [['Fast, steady waves', 2.4, 0, 1]],
    pose(t, k, v, clock) {
      const ph = clock * Math.PI * 2 / (v.slam ? 0.9 : 0.45);
      const F = frame(V(0, 0.82, -0.08), lean(18), V(0, -Math.sin(18 * D), Math.cos(18 * D)));
      const hands = both((g, i) => F.sh[i].clone().add(V(g * 0.04, -0.3 + (v.slam ? 0.35 : 0.12) * Math.sin(ph + (v.slam ? 0 : i * Math.PI)), 0.38)));
      const A = V(0, 0.25, 2.6);
      const items = [['box', A, [0.2, 0.5, 0.2], 0, 'dark'], ...hands.flatMap((h, i) => { const m = lv(h, A, 0.45).add(V(0, -0.15 + 0.15 * Math.sin(ph + (v.slam ? 0 : i * Math.PI) - 1.5), 0)); return [['rod', h, m, 0.02, 'dark'], ['rod', m, A, 0.02, 'dark']]; })];
      return { F, hands, ePole: both((g) => V(g, -1, -0.2)), feet: both((g) => V(g * 0.2, 0.08, 0.05)), kPole: both((g) => V(g * 0.3, 0, 1)), toe: both((g) => V(g * 0.2, 0, 1)), items };
    },
    cues: ['Athletic half-squat, chest up', 'Waves come from the shoulders and arms, core braced', 'Alternate arms or move them together', 'Short intervals, then rest'], bad: ['Standing tall and stiff', 'Rounding the back', 'Going until form falls apart'],
  },
  run: {
    name: 'Run', muscles: 'cardio', hl: [], cam: [0, 0.95, 0], steps: [['Run at a steady pace', 2.4, 0, 1]],
    pose(t, k, v, clock) {
      const per = v.sprint ? 0.5 : 0.7; const ph = clock * Math.PI * 2 / per; const L = v.sprint ? 0.36 : 0.3;
      const F = frame(V(0, 0.96 + 0.03 * Math.abs(Math.sin(ph)), 0), lean(v.sprint ? 12 : 7), V(0, 0, 1));
      const feet = both((g, i) => { const q = ph + (i ? Math.PI : 0); return V(g * 0.1, 0.08 + (v.sprint ? 0.28 : 0.2) * Math.max(0, Math.sin(q)), L * Math.cos(q)); });
      const hands = both((g, i) => { const q = ph + (i ? 0 : Math.PI); return F.sh[i].clone().add(V(g * 0.08, -0.38, 0.12 + 0.2 * Math.cos(q))); });
      return { F, hands, ePole: both((g) => V(g * 0.2, -0.3, -1)), feet, kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, -0.2, 1)) };
    },
    cues: ['Tall posture, slight forward lean', 'Land under your hips, quick light steps', 'Relaxed shoulders, arms swing front to back', 'Build distance before speed'], bad: ['Overstriding with a heavy heel strike', 'Tense shoulders', 'Sprinting without warming up'],
  },
  shuffle: {
    name: 'Lateral shuffle', muscles: 'cardio, legs', hl: ['thigh'], cam: [0, 0.85, 0], steps: [['Shuffle side to side', 2.4, 0, 1]],
    pose(t, k, v, clock) {
      const ph = clock * Math.PI * 2 / 2.0; const x = 0.35 * Math.sin(ph); const step = Math.abs(Math.sin(ph * 4));
      const F = frame(V(x, 0.84, -0.06), lean(16), V(0, 0, 1));
      const feet = both((g, i) => V(x + g * (0.2 - 0.06 * step), 0.08 + 0.05 * step * (i ? 1 : 0), 0.03 + (v.cross && i ? 0.12 * Math.sin(ph * 4) : 0)));
      return { F, hands: both((g, i) => F.sh[i].clone().add(V(g * 0.1, -0.35, 0.3))), ePole: both((g) => V(g, -1, 0)), feet, kPole: both((g) => V(g * 0.3, 0, 1)), toe: both((g) => V(g * 0.1, 0, 1)), items: [['ball', V(-0.42, 0.05, 0.3), 0.05, 'steel'], ['ball', V(0.42, 0.05, 0.3), 0.05, 'steel']] };
    },
    cues: ['Athletic stance, hips back, chest up', 'Quick steps, feet don’t cross (except carioca)', 'Stay low the whole time', 'Brake with the outside leg to change direction'], bad: ['Standing up tall', 'Crossing the feet and tripping', 'Leaning the head over the feet'],
  },
  ski: {
    name: 'SkiErg', muscles: 'cardio, lats, core', hl: ['lat', 'core'], cam: [0, 1.1, 0.2], steps: [['Pull down, hinge and bend the knees', 0.6, 0, 1], ['Rise tall, arms back up', 0.9, 1, 0]],
    pose(t) {
      const th = lerp(2, 42, t); const F = frame(V(0, lerp(0.97, 0.82, t), lerp(0, -0.12, t)), lean(th), V(0, -Math.sin(th * D), Math.cos(th * D)));
      const hands = both((g, i) => lv(F.sh[i].clone().add(V(g * 0.04, 0.48, 0.2)), F.hip[i].clone().add(V(g * 0.08, -0.1, 0.2)), t));
      const top = V(0, 2.1, 0.62);
      return { F, hands, ePole: both((g) => V(g * 0.5, 0, -0.6)), feet: both((g) => V(g * 0.14, 0.08, 0.05)), kPole: both((g) => V(g * 0.2, 0, 1)), toe: both(() => V(0, 0, 1)), items: [['box', V(0, 1.1, 0.72), [0.12, 2.2, 0.1], 0, 'dark'], ['box', V(0, 0.05, 0.55), [0.5, 0.1, 0.5], 0, 'dark'], ...hands.map((h) => ['line', top, h]), ...hands.map((h) => ['rod', h.clone().add(V(0, -0.06, 0)), h.clone().add(V(0, 0.06, 0)), 0.02])] };
    },
    cues: ['Stand tall, handles overhead', 'Pull down by hinging the hips and bending the knees together', 'Finish with hands past the hips', 'Rise tall as the arms come back up'], bad: ['Arms only', 'Squatting very deep', 'Rounding the back'],
  },
  neck: {
    name: 'Neck mobility', muscles: 'neck', hl: ['trap'], cam: [0, 1.4, 0], zoom: 0.85, steps: [['Move slowly', 1.6, 0, 1], ['Return', 1.6, 1, 0]],
    pose(t, k, v) {
      const F = v.seated ? seated(0.6, -0.05, 0) : stand(0); const a = lerp(0, v.tilt ? 28 : 18, t) * D;
      const head = v.tilt ? V(Math.sin(a), Math.cos(a), 0) : V(0, Math.cos(a), Math.sin(a) * (v.tuck ? -0.6 : 1));
      const hands = v.tilt ? [F.neck.clone().add(V(0.18, 0.2, 0)), F.sh[1].clone().add(V(-0.04, -0.5, 0))] : v.tuck ? both((g, i) => F.sh[i].clone().add(V(g * 0.03, -0.53, 0.02))) : both((g, i) => onHip(F, i));
      return { F, hands, head, ePole: both((g) => V(g, -0.3, -0.5)), ...(v.seated ? feetSeated() : feetStand()), items: v.seated ? seatBox(0.46) : [] };
    },
    cues: ['Sit or stand tall, shoulders relaxed', 'Move slowly through a comfortable range', 'For stretches, let the hand rest — don’t pull hard', 'Stop if you feel dizzy or tingling'], bad: ['Fast neck circles', 'Pulling hard on the head', 'Shrugging the shoulders'],
  },
  hipcircle: {
    name: 'Hip circles', muscles: 'hips', hl: ['glute'], cam: [0, 0.95, 0], steps: [['Circle slowly', 2.4, 0, 1]],
    pose(t, k, v, clock) {
      const ph = clock * Math.PI * 2 / 2.4;
      if (v.car) {
        const F = stand(2); const hip = F.hip[0]; const q = ph;
        const knee = hip.clone().add(V(0.06 + 0.18 * Math.sin(q), -0.12 + 0.12 * Math.cos(q), 0.32));
        const foot = knee.clone().add(V(0, -0.44, -0.04));
        return { F, hands: [F.sh[0].clone().add(V(0.3, -0.3, 0.2)), V(-0.55, 1.05, 0.1)], ePole: both((g) => V(g, -0.5, -0.5)), feet: [foot, V(-0.12, 0.08, 0)], kPole: [V(0, 0, 1), V(0, 0, 1)], toe: both(() => V(0, 0, 1)), items: [post(-0.62, 0.1, 1.1)] };
      }
      const F = frame(V(0.07 * Math.cos(ph), 0.97, 0.07 * Math.sin(ph)), V(-0.05 * Math.cos(ph), 1, -0.05 * Math.sin(ph)), V(0, 0, 1));
      return { F, hands: [onHip(F, 0), onHip(F, 1)], ePole: both((g) => V(g, -0.4, -0.5)), ...feetStand(0.16) };
    },
    cues: ['Hands on hips, knees soft', 'Draw slow, big circles with the hips', 'Both directions', 'Joint circles (CARs): hold support, circle the knee slowly'], bad: ['Rushing', 'Moving the shoulders instead of the hips', 'Forcing the end range'],
  },
  legswing: {
    name: 'Leg swings', muscles: 'hips, hamstrings', hl: ['thigh'], cam: [0, 0.95, 0.1], steps: [['Swing forward', 0.7, 0, 1], ['Swing back', 0.7, 1, 0]],
    pose(t, k, v) {
      const F = stand(0); const a = lerp(v.side ? -25 : -28, v.side ? 35 : 50, t) * D;
      const swing = v.side ? F.hip[0].clone().add(V(Math.sin(a) * 0.86, -Math.cos(a) * 0.86, 0.05)) : F.hip[0].clone().add(V(0, -Math.cos(a) * 0.86, Math.sin(a) * 0.86));
      swing.y = Math.max(swing.y, 0.1);
      return { F, hands: [F.sh[0].clone().add(V(0.35, -0.3, 0.1)), V(-0.55, 1.1, 0.05)], ePole: both((g) => V(g, -0.4, -0.3)), feet: [swing, V(-0.12, 0.08, 0)], kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, 0, 1)), items: [post(-0.65, 0.05, 1.3)] };
    },
    cues: ['Hold a wall or post for balance', 'Let the leg swing loosely, stand tall', 'Grow the range gradually', 'Do both legs'], bad: ['Kicking hard to the end range', 'Leaning back to swing higher', 'Rounding the back'],
  },
  inchworm: {
    name: 'Inchworm', muscles: 'hamstrings, shoulders, core', hl: ['thigh', 'core'], cam: [0, 0.7, 0.4], zoom: 1.2, steps: [['Hinge and place the hands', 1.2, 0, 0.5], ['Walk out to a plank', 1.2, 0.5, 1], ['Walk back in', 1.2, 1, 0.5], ['Roll up to stand', 1, 0.5, 0]],
    pose(t) {
      const K = [[0, { p: V(0, 0.97, 0), s: V(0, 1, 0), f: V(0, 0, 1), h: null }], [0.5, { p: V(0, 0.9, 0.08), s: nrm(0, -0.62, 0.78), f: nrm(0, -0.78, -0.62), h: 0.62 }], [1, { p: V(0, 0.33, 0.85), s: nrm(0, 0.12, 1), f: nrm(0, -1, 0.12), h: 1.45 }]];
      const [A, B, u] = seg3(t, K);
      const F = frame(lv(A.p, B.p, u), lv(A.s, B.s, u).normalize(), lv(A.f, B.f, u).normalize());
      const hands = both((g, i) => (A.h == null && u < 0.6 ? lv(F.sh[i].clone().add(V(g * 0.04, -0.55, 0.02)), V(g * 0.2, 0.05, 0.62), u / 0.6) : V(g * 0.2, 0.045, lerp(A.h ?? 0.62, B.h ?? 0.62, u))));
      return { F, hands, ePole: both((g) => V(g * 0.3, 0, -1)), feet: both((g) => V(g * 0.12, 0.08, 0)), kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, -0.2, 1)), items: [mat(0.6, 2.2)] };
    },
    cues: ['Hinge down, bend the knees as much as needed to reach the floor', 'Walk the hands out to a plank', 'Walk them back in, then roll up', 'Slow and controlled'], bad: ['Hips sagging in the plank', 'Locking the knees to force the reach', 'Rushing'],
  },
  balance: {
    name: 'Single-leg stance', muscles: 'balance, ankles, hips', hl: ['glute', 'calf'], cam: [0, 1.0, 0], steps: HOLD,
    pose(t, k, v) {
      const F = stand(0); const sway = 0.01 * Math.sin(t * Math.PI);
      F.pelvis.x += sway;
      let feet, hands, kp = both(() => V(0, 0, 1));
      if (v.tandem) feet = [V(0.02, 0.08, 0.13), V(-0.02, 0.08, -0.13)];
      else if (v.tree) { feet = [F.hip[0].clone().add(V(-0.2, -0.45, 0.02)), V(-0.04, 0.08, 0)]; kp = [V(1, 0, 0.2), V(0, 0, 1)]; }
      else if (v.reach) feet = [F.hip[0].clone().add(V(0.25 * Math.cos(t * 3), -0.8, 0.35 * Math.sin(t * 3 + 1))), V(-0.04, 0.08, 0)];
      else if (v.both) feet = feetStand().feet;
      else feet = [F.hip[0].clone().add(V(0, -0.5, 0.22)), V(-0.04, 0.08, 0)];
      if (v.tree || v.prayer) hands = both((g) => F.neck.clone().add(V(g * 0.02, -0.12, 0.2)));
      else if (v.both) hands = both((g, i) => F.sh[i].clone().add(V(g * 0.04, -0.54, 0.02)));
      else hands = both((g, i) => F.sh[i].clone().add(V(g * 0.5, -0.1, 0.05)));
      return { F, hands, ePole: both((g) => V(g, -0.3, -0.5)), feet, kPole: kp, toe: both(() => V(0, 0, 1)), items: v.safe ? [post(-0.5, 0.1, 1.2)] : [] };
    },
    cues: ['Stand near something stable', 'Soft knee on the standing leg, eyes on a fixed point', 'Breathe and make small corrections at the ankle', 'Progress the time before the difficulty'], bad: ['Locking the standing knee', 'Holding the breath', 'Trying eyes-closed without support'],
  },
  bandpress: {
    name: 'Band chest press', muscles: 'chest, triceps', hl: ['pec', 'arm'], cam: [0, 1.15, 0], steps: up('Press out', 'Return slowly', 1, 1.6, 0.3, 0.3),
    pose(t, k, v) {
      const F = stand(8);
      const hands = both((g, i) => (v.one && i !== k ? onHip(F, i) : lv(F.sh[i].clone().add(V(g * 0.18, -0.08, 0.06)), F.sh[i].clone().add(V(g * 0.06, -0.06, 0.52)), t)));
      const A = V(0, 1.25, -0.6);
      return { F, hands, ePole: both((g) => V(g, -0.4, -0.3)), feet: [V(0.14, 0.08, 0.18), V(-0.14, 0.08, -0.18)], kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, 0, 1)), items: [post(0, -0.6, 1.4), ...(v.one ? [band(A, hands[k])] : hands.map((h) => band(A, h)))] };
    },
    cues: ['Band anchored behind you at chest height', 'Staggered stance, brace the core', 'Press the hands forward and together', 'Return slowly against the band'], bad: ['Leaning into the press', 'Elbows flaring high', 'Letting the band snap back'],
  },
  supinerot: {
    name: 'Supine knee rotation', muscles: 'obliques, lower back mobility', hl: ['core'], cam: [0, 0.4, 0.2], low: 1, alt: 1, steps: [['Lower the knees to one side', 1.6, 0, 1], ['Bring them back', 1.4, 1, 0]],
    pose(t, k) {
      const F = lieUp(); const a = lerp(0, 55, t) * D; const g = G[k];
      return { F, hands: both((gg) => V(gg * 0.6, 0.05, -0.32)), ePole: both((gg) => V(gg, 1, 0)), feet: both((gg) => V(gg * 0.08, 0.08, 0.5)), kPole: both(() => V(g * Math.sin(a), Math.cos(a), 0.2)), toe: both(() => V(0, 0, 1)), items: [mat(0.1)] };
    },
    cues: ['Lie on your back, knees bent, arms out wide', 'Let the knees fall slowly to one side', 'Shoulders stay on the floor', 'Return and switch sides'], bad: ['Forcing the knees down', 'Lifting the opposite shoulder', 'Rushing'],
  },
  handstand: {
    name: 'Wall handstand', muscles: 'shoulders, core', hl: ['delt', 'arm', 'core'], cam: [0, 1.1, 0.4], zoom: 1.2, steps: HOLD,
    pose() {
      const F = frame(V(0, 1.08, -0.04), V(0, -1, 0.02), V(0, 0, 1));
      return { F, hands: both((g) => V(g * 0.22, 0.045, -0.02)), head: V(0, -1, 0), ePole: both((g) => V(g * 0.3, 0, 1)), feet: both((g) => V(g * 0.08, 1.95, -0.2)), kPole: both(() => V(0, 0, 1)), toe: both(() => V(0, 1, -0.3)), items: [['box', V(0, 1.1, -0.32), [1.4, 2.2, 0.08], 0, 'wall'], mat(0.2, 1.2)] };
    },
    cues: ['Hands shoulder-width, a hand’s length from the wall', 'Push the floor away, shoulders by the ears', 'Squeeze glutes and legs, ribs down', 'Learn to come down safely first'], bad: ['Banana back with the ribs flared', 'Bent arms', 'Practising with no safe exit'],
  },
  renegade: {
    name: 'Renegade row', muscles: 'core, upper back', hl: ['core', 'lat'], cam: [0, 0.4, 0], low: 1, alt: 1, steps: up('Row one dumbbell', 'Place it down', 1, 1.2, 0.3, 0.4),
    pose(t, k) {
      const th = Math.asin((0.58 + 0.03 - 0.09) / 1.44); const base = V(0, 0.09, -0.72); const dir = V(0, Math.sin(th), Math.cos(th));
      const F = frame(base.clone().addScaledVector(dir, 0.92), dir, V(0, -Math.cos(th), Math.sin(th)));
      const hz = base.z + Math.cos(th) * 1.44 + 0.02;
      const hands = both((g, i) => (i === k ? lv(V(g * 0.2, 0.1, hz), F.at(g * 0.22, 0.2, 0.08), t) : V(g * 0.2, 0.1, hz)));
      return { F, hands, ePole: both((g, i) => (i === k ? V(g * 0.3, 1, -0.5) : V(g * 0.4, 0.3, -0.7))), feet: both((g) => V(g * 0.22, 0.09, base.z)), kPole: both(() => V(0, -1, 0)), toe: both(() => V(0, -0.9, -0.4)), items: dbs(hands, [V(0, 0, 1)]) };
    },
    cues: ['High plank on two dumbbells, feet wide', 'Row one dumbbell to the hip without twisting', 'Place it down softly, switch sides', 'Hips stay level'], bad: ['Rotating the hips to lift', 'Hips sagging', 'Dumbbells that roll'],
  },
});
// Carries with both hands, in the rack or overhead
Object.assign(ANIMS, {
  farmerwalk: {
    ...ANIMS.carry, name: 'Farmer carry', muscles: 'grip, traps, core', hl: ['forearm', 'trap', 'core'],
    pose(t, k, v, clock) {
      const p = ANIMS.carry.pose(t, k, v, clock); const F = p.F;
      if (v.over) p.hands = both((g, i) => F.sh[i].clone().add(V(g * 0.06, 0.54, 0.02)));
      else if (v.rack) p.hands = both((g, i) => F.sh[i].clone().addScaledVector(F.f, 0.13).addScaledVector(F.s, -0.06));
      else p.hands = both((g, i) => F.sh[i].clone().add(V(g * 0.05, -0.54, 0.02)));
      p.items = v.kb ? p.hands.map((h) => kb(h.clone().add(V(0, v.over ? 0.14 : 0, 0)))) : dbs(p.hands, [V(0, 0, 1)]);
      p.ePole = both((g) => (v.rack ? V(g * 0.3, -1, 1) : V(g * 0.2, 0, -1)));
      return p;
    },
    cues: ['Heavy weights in both hands, stand tall', 'Shoulders down and back, grip hard', 'Short, steady steps', 'Overhead or rack: ribs down, no leaning back'], bad: ['Shrugging up', 'Leaning back or to the side', 'Rushing the steps'],
  },
});


/* ── Foot drills, levers, swimming, wrist stretches, breathing and foam rolling ── */
const roller = (a, b) => ['rod', a, b, 0.075, 'foam'];
const quadF = (dz = 0) => frame(V(0, 0.5, -0.26 + dz), nrm(0, 0.02, 1), V(0, -1, 0.02)); // on all fours, head toward +z
const qFeet = (dz = 0) => ({ feet: both((g) => V(g * 0.11, 0.08, -0.74 + dz * 0.3)), kPole: both(() => V(0, -1, 0.15)), toe: both(() => V(0, -0.3, -1)) });
const barRig = (y = 2.2) => [['bar', V(-0.6, y, 0), V(0.6, y, 0), 0.016, 'steel'], ['box', V(-0.62, y / 2, 0), [0.06, y, 0.06], 0, 'dark'], ['box', V(0.62, y / 2, 0), [0.06, y, 0.06], 0, 'dark']];
const BREATH = [['Breathe in through the nose', 4, 0, 1], ['Breathe out slowly', 6, 1, 0]];
Object.assign(ANIMS, {
  foot: {
    name: 'Foot and ankle drill', muscles: 'feet, ankles', hl: ['calf'], cam: [0, 0.3, 0.35], zoom: 1.3, steps: up('Lift', 'Relax', 1.5, 1.5, 0.8, 0.4),
    pose(t, k, v) {
      const F = seated(0.6, 0, 0); const base = feetSeated(0.46);
      const feet = base.feet.map((f) => f.clone()); const toe = base.toe.map((x) => x.clone());
      const items = [...seatBox(0.46, 0, 0.42)];
      const g = G[1];
      if (v.alphabet) { const a = t * Math.PI * 2; feet[1] = V(g * 0.2, 0.16, 0.5); toe[1] = V(g * 0.15 + Math.sin(a) * 0.6, Math.cos(a) * 0.5, 1); }
      else if (v.inv || v.ev) { const s = v.inv ? -g : g; toe[1] = V(g * 0.15 + s * 0.7 * t, 0.05, 1); const anchor = V(g * 0.2 + s * 0.6, 0.1, 0.6); items.push(post(anchor.x, anchor.z, 0.25), band(anchor, feet[1].clone().add(V(0, 0, 0.08)))); }
      else if (v.towel) { toe.forEach((x, i) => { x.y = -0.35 * t; }); items.push(['box', V(0, 0.01, 0.5), [0.55, 0.02, 0.35], 0, 'towel']); }
      else if (v.toeyoga) { toe[1].y = 0.45 * t; toe[0].y = 0.45 * (1 - t) * 0.6; }
      else { toe.forEach((x) => { x.y = -0.12 * t; }); feet.forEach((f) => { f.z -= 0.02 * t; }); }
      return { F, hands: both((gg) => V(gg * 0.17, 0.62, 0.36)), ePole: both((gg) => V(gg, 0, -0.5)), feet, kPole: base.kPole, toe, items };
    },
    cues: ['Sit tall, feet flat under the knees', 'Small, controlled movements', 'Keep the knee still, only the foot moves', 'Stop before it cramps'], bad: ['Curling the toes to fake the arch lift', 'Moving the whole leg', 'Rushing the reps'],
  },
  lever: {
    name: 'Front lever', muscles: 'lats, core, shoulders', hl: ['lat', 'core', 'delt'], cam: [0, 1.55, 0.75], zoom: 0.72, steps: HOLD,
    pose(t, k, v) {
      const b = 0.006 * Math.sin(t * Math.PI);
      if (v.crow) {
        const F = frame(V(0, 0.56 + b, -0.22), nrm(0, 0.55, 1), nrm(0, -1, 0.55));
        return { F, hands: both((g) => V(g * 0.2, 0.045, 0.08)), ePole: both((g) => V(g, 0, -0.4)), feet: both((g) => V(g * 0.09, 0.34, -0.42)), kPole: both((g) => V(g * 0.5, 0.2, 1)), toe: both(() => V(0, 0.4, -1)), head: nrm(0, -0.2, 1), items: [mat(0)] };
      }
      if (v.planche) {
        const shY = 0.5; const F = frame(V(0, shY + b, 0.2 - SP), V(0, 0.04, 1), V(0, -1, 0.04));
        const feet = v.tuck ? both((g) => V(g * 0.09, 0.5, -0.3)) : both((g) => V(g * 0.1, 0.52, -1.25));
        return { F, hands: both((g) => V(g * 0.24, 0.045, 0)), ePole: both((g) => V(g * 0.3, 0, -1)), feet, kPole: both(() => (v.tuck ? V(0, -0.2, 1) : V(0, -1, 0))), toe: both(() => (v.tuck ? V(0, 0.3, -1) : V(0, 0, -1))), items: [mat(-0.4)] };
      }
      const back = !!v.back; const y = 1.7 + b;
      const F = frame(V(0, y, 0.28 + SP), V(0, 0, -1), back ? V(0, -1, 0) : V(0, 1, 0));
      const hands = both((g) => V(g * 0.27, 2.2, back ? 0.2 : 0.02));
      const feet = v.tuck ? both((g) => V(g * 0.1, back ? y - 0.05 : y + 0.06, 0.78)) : both((g) => V(g * 0.1, y, 1.72));
      return { F, hands, ePole: both((g) => V(g * 0.3, 0, back ? 1 : -1)), feet, kPole: both(() => (v.tuck ? V(0, back ? -1 : 1, -0.6) : V(0, back ? -1 : 1, 0))), toe: both(() => V(0, 0, 1)), items: barRig() };
    },
    cues: ['Arms locked straight, shoulders pulled down', 'Squeeze glutes and point the toes', 'Body in one straight line', 'Build up with the tuck version first'], bad: ['Bent arms', 'Hips sagging below the line', 'Holding past good form'],
  },
  swim: {
    name: 'Freestyle swimming', muscles: 'lats, shoulders, whole body', hl: ['lat', 'delt', 'core'], cam: [0, 0.9, 0.2], zoom: 0.85, steps: [['Stroke and kick', 2.4, 0, 1]],
    pose(t) {
      const roll = Math.sin(t * Math.PI * 2) * 0.35;
      const F = frame(V(0, 0.88, -0.3), V(0, 0, 1), V(Math.sin(roll), -Math.cos(roll), 0));
      const hands = both((g, i) => {
        const a = (t + i * 0.5) * Math.PI * 2;
        const y = a % (Math.PI * 2) < Math.PI ? -Math.sin(a) * 0.42 : -Math.sin(a) * 0.22;
        return F.sh[i].clone().add(V(g * 0.06, y, Math.cos(a) * 0.55));
      });
      const feet = both((g, i) => V(g * 0.09, 0.84 + 0.09 * Math.sin(t * Math.PI * 6 + i * Math.PI), -1.22));
      return { F, hands, ePole: both((g) => V(g, 0.6, 0)), feet, kPole: both(() => V(0, -1, 0)), toe: both(() => V(0, -0.2, -1)), head: V(0, -0.3, 1), items: [['box', V(0, 0.46, -0.2), [1.8, 0.92, 3.4], 0, 'water']] };
    },
    cues: ['Long, relaxed strokes', 'Rotate the body with each stroke', 'Breathe to the side, not by lifting the head', 'Small, steady kicks from the hips'], bad: ['Lifting the head to breathe', 'Big bent-knee kicks', 'Holding the breath'],
  },
  wrist: {
    name: 'Wrist stretch', muscles: 'forearms, wrists', hl: ['arm'], cam: [0, 1.0, 0.1], steps: HOLD,
    pose(t, k, v) {
      if (v.table || v.rocks) {
        const dz = v.rocks ? lerp(0.08, -0.08, t) : -0.1 * t;
        const F = quadF(dz);
        const hands = both((g) => V(g * 0.19, 0.045, -0.26 + SP + 0.02));
        return { F, hands, ePole: both(() => V(0, 0, 1)), ...qFeet(dz), items: [mat(-0.2)] };
      }
      if (v.prayer) {
        const F = stand(0); const h = F.at(0, 0.44 - 0.16 * t, 0.17);
        return { F, hands: both((g) => h.clone().add(V(g * 0.02, 0, 0))), ePole: both((g) => V(g, -0.3, 0)), ...feetStand() };
      }
      const F = stand(0); const g = G[1];
      const h1 = F.sh[1].clone().add(V(-g * 0.06, -0.06, 0.55));
      const h0 = h1.clone().add(V(g * 0.06, v.ext ? -0.04 - 0.02 * t : 0.05 + 0.02 * t, 0.04));
      return { F, hands: [h0, h1], ePole: [V(1, -0.5, -0.5), V(-0.3, -1, 0)], ...feetStand() };
    },
    cues: ['Arm straight, elbow soft', 'Gentle pull, mild stretch only', 'Breathe slowly and hold', 'Do both sides'], bad: ['Forcing it into pain or tingling', 'Bouncing', 'Shrugging the shoulder'],
  },
  breathe: {
    name: 'Diaphragmatic breathing', muscles: 'diaphragm, core', hl: ['core'], cam: [0, 0.35, 0], low: 1, steps: BREATH,
    pose(t, k, v) {
      if (v.seat) {
        const F = seated(0.6 + 0.01 * t, 0, 0);
        return { F, hands: both((g) => V(g * 0.17, 0.62, 0.36)), ePole: both((g) => V(g, 0, -0.5)), ...feetSeated(0.46), items: seatBox(0.46, 0, 0.42) };
      }
      if (v.croc) {
        const F = frame(V(0, 0.12 + 0.012 * t, 0.15), V(0, 0, -1), V(0, -1, 0));
        return { F, hands: both((g) => V(g * 0.05, 0.05, -0.62)), ePole: both((g) => V(g, -0.4, 0)), feet: both((g) => V(g * 0.14, 0.05, 1.05)), kPole: both(() => V(0, -1, 0)), toe: both((g) => V(g * 0.5, 0, 1)), head: V(0, 0.15, -1), items: [mat(0.1)] };
      }
      const F = lieUp(0.12);
      const belly = F.at(0.02, 0.2, 0.15 + 0.045 * t), chest = F.at(-0.04, 0.42, 0.14 + 0.012 * t);
      const feet = v.ninety ? both((g) => V(g * 0.13, 0.58, 0.55)) : both((g) => V(g * 0.15, 0.06, 0.6));
      const items = [mat(0)]; if (v.ninety) items.push(['box', V(0, 0.51, 0.6), [0.55, 0.05, 0.36], 0, 'pad'], ...both((g) => ['box', V(g * 0.22, 0.25, 0.6), [0.04, 0.5, 0.04], 0, 'steel']));
      return { F, hands: [belly, chest], ePole: both((g) => V(g, 0.2, 0)), feet, kPole: both(() => (v.ninety ? V(0, 1, -0.2) : V(0, 1, 0))), toe: both(() => (v.ninety ? V(0, 1, 0.3) : V(0, 0.2, 1))), items };
    },
    cues: ['One hand on the belly, one on the chest', 'Breathe in through the nose, belly rises first', 'Chest stays mostly still', 'Breathe out slowly, a little longer than in'], bad: ['Lifting the shoulders to breathe', 'Forcing big breaths', 'Getting light-headed: slow down'],
  },
  roll: {
    name: 'Foam rolling', muscles: 'soft tissue', hl: ['quad'], cam: [0, 0.35, 0], low: 1, steps: [['Roll slowly', 3, 0, 1], ['Roll back', 3, 1, 0]],
    pose(t, k, v) {
      const u = t;
      if (v.calf) {
        const dz = lerp(-0.12, 0.12, u); const F = frame(V(0, 0.2, -0.05 + dz), nrm(0, 1, -0.55), V(0, 0.55, 1));
        return { F, hands: both((g) => V(g * 0.22, 0.045, -0.4 + dz)), ePole: both((g) => V(g * 0.3, 0, -1)), feet: both((g) => V(g * 0.1, 0.16, 0.88 + dz)), kPole: both(() => V(0, 1, 0)), toe: both(() => V(0, 1, 0.2)), items: [roller(V(-0.3, 0.075, 0.62), V(0.3, 0.075, 0.62)), mat(0.2)] };
      }
      if (v.quad || v.add) {
        const dz = v.add ? 0 : lerp(-0.15, 0.1, u), dx = v.add ? lerp(-0.06, 0.06, u) : 0;
        const F = frame(V(dx, 0.24, -0.08 + dz), nrm(0, 0.16, 1), nrm(0, -1, 0.16));
        const hands = both((g, i) => V(g * 0.12 + dx, 0.05, F.sh[i].z + 0.24));
        const feet = v.add ? [V(0.62 + dx, 0.12, -0.42), V(-0.1 + dx, 0.06, -1.0)] : both((g) => V(g * 0.1, 0.1, -0.96 + dz));
        const it = v.add ? roller(V(0.4, 0.075, -0.75), V(0.4, 0.075, 0.0)) : roller(V(-0.32, 0.075, -0.38), V(0.32, 0.075, -0.38));
        return { F, hands, ePole: both(() => V(0, -1, 0)), feet, kPole: v.add ? [V(1, 0, 0.6), V(0, -1, 0)] : both(() => V(0, -1, 0)), toe: both(() => V(0, -0.8, -0.5)), items: [it, mat(-0.3)] };
      }
      if (v.glute) {
        const dz = lerp(-0.07, 0.07, u); const F = frame(V(0, 0.24, dz), nrm(0, 1, -0.3), V(0, 0.3, 1));
        return { F, hands: both((g) => V(g * 0.24, 0.045, -0.32 + dz)), ePole: both((g) => V(g * 0.3, 0, -1)), feet: [V(-0.04, 0.42, 0.4), V(-0.17, 0.06, 0.55)], kPole: [V(1, 0.4, 0.3), V(0, 1, 0.3)], toe: [V(-1, 0, 0.3), V(0, 0, 1)], items: [roller(V(-0.32, 0.075, 0), V(0.32, 0.075, 0)), mat(0.1)] };
      }
      if (v.thor) {
        const dz = lerp(0, -0.16, u); const F = frame(V(0, 0.16, 0.05 + dz), nrm(0, 0.3, -1), nrm(0, 1, 0.3));
        return { F, hands: both((g) => F.at(g * 0.09, SP + 0.2, -0.02)), ePole: both((g) => V(g, 0.3, 0.3)), feet: both((g) => V(g * 0.15, 0.06, 0.55)), kPole: both(() => V(0, 1, 0)), toe: both(() => V(0, 0.2, 1)), items: [roller(V(-0.32, 0.075, -0.32), V(0.32, 0.075, -0.32)), mat(0)] };
      }
      if (v.lat) {
        const dz = lerp(-0.06, 0.08, u); const F = frame(V(0, 0.2, 0.18 + dz), nrm(0, 0.12, -1), V(-1, 0, 0));
        const hands = [V(-0.3, 0.045, F.sh[0].z + 0.05), V(0.02, 0.07, F.sh[1].z - 0.5)];
        return { F, hands, ePole: [V(0, 1, 0), V(0, 0.2, -1)], feet: [V(0.03, 0.17, 1.02 + dz), V(-0.03, 0.06, 1.05 + dz)], kPole: both(() => V(-1, 0, 0)), toe: both(() => V(-0.3, 0, 1)), items: [roller(V(-0.3, 0.075, -0.34), V(0.3, 0.075, -0.34)), mat(0.3)] };
      }
      // Back to the wall, the ball pinned behind one glute; small knee bends roll it around.
      const dx = lerp(-0.04, 0.04, u); const F = frame(V(dx, 0.96 - 0.05 * Math.sin(u * Math.PI), -0.05), lean(-3), V(0, 0, 1));
      return { F, hands: both((g, i) => onHip(F, i)), ePole: both((g) => V(g, 0, -1)), feet: both((g) => V(g * 0.16, 0.08, 0.22)), kPole: both(() => V(0, 0, 1)), toe: both((g) => V(g * 0.2, 0, 1)), items: [['box', V(0, 1.1, -0.27), [1.4, 2.2, 0.08], 0, 'wall'], ['ball', F.at(0.1, -0.06, -0.17), 0.06, 'towel']] };
    },
    cues: ['Roll slowly, about an inch a second', 'Pause on tender spots and breathe', 'Mild pressure, 6 out of 10 at most', '30–60 seconds per area'], bad: ['Rolling fast back and forth', 'Rolling over joints or the lower back', 'Pushing through sharp pain'],
  },
});
ANIMS.planche = { ...ANIMS.lever, name: 'Planche', muscles: 'shoulders, chest, core', hl: ['delt', 'chest', 'core'], cam: [0, 0.45, -0.35], zoom: 0.95, pose: (t, k, v) => ANIMS.lever.pose(t, k, { ...v, planche: 1 }), cues: ['Arms locked, lean the shoulders past the hands', 'Push the floor away, upper back rounded', 'Squeeze glutes, legs together', 'Start with the tuck and short holds'], bad: ['Bent elbows', 'Hips piking up', 'Training through wrist pain'] };
ANIMS.crow = { ...ANIMS.lever, name: 'Crow pose', muscles: 'shoulders, core, wrists', hl: ['delt', 'core', 'arm'], cam: [0, 0.4, -0.1], zoom: 1.15, pose: (t, k, v) => ANIMS.lever.pose(t, k, { ...v, crow: 1 }), cues: ['Hands shoulder-width, fingers spread', 'Knees high on the backs of the arms', 'Lean forward slowly until the feet float', 'Look slightly forward, cushion in front'], bad: ['Jumping into it', 'Looking straight down', 'Locking the elbows straight'] };
ANIMS.boxbreath = { ...ANIMS.breathe, name: 'Box breathing', steps: [['Breathe in', 4, 0, 1], ['Hold', 4, 1, 1], ['Breathe out', 4, 1, 0], ['Hold', 4, 0, 0]], pose: (t, k, v) => ANIMS.breathe.pose(t, k, { ...v, seat: 1 }), cam: [0, 0.9, 0] };
ANIMS.longexhale = { ...ANIMS.breathe, name: 'Long exhale breathing', steps: [['Breathe in', 4, 0, 1], ['Breathe out slowly', 8, 1, 0]] };

import { formFor } from './map.js';
// Tempo from the exercise name or a note: "3-1-1" (lower-pause-lift[-top]), "slow eccentric", "tempo", "paused".
export function tempoOf(text) {
  const t = String(text || '').toLowerCase();
  const m = t.match(/\b(\d)\s*[-–]\s*(\d)\s*[-–]\s*(\d|x)(?:\s*[-–]\s*(\d))?\b/);
  if (m) return { e: +m[1], p: +m[2], c: m[3] === 'x' ? 0.7 : Math.max(0.6, +m[3]), top: m[4] ? +m[4] : 0, label: m[0].replace(/\s/g, '') };
  const o = {};
  if (/slow[- ]eccentric|\btempo\b|slow[- ]lower|eccentric\b|\bslow\b/.test(t)) o.e = 3;
  if (/\bpause[ds]?\b|\bpausing\b/.test(t)) o.p = /2[- ]?s(ec)?|two[- ]second/.test(t) ? 2 : 1;
  return Object.keys(o).length ? o : null;
}
const ECC_RE = /lower|return|down slowly|let .*up|release|back slowly|reset|open|ease|slowly/i;
function tempoSteps(steps, tp) {
  const mv = steps.map((x, i) => [x, i]).filter(([x]) => x[2] !== x[3]);
  if (mv.length < 2) return steps;
  const eccI = (mv.find(([x]) => ECC_RE.test(x[0])) || mv[mv.length - 1])[1];
  const conI = (mv.find(([, i]) => i !== eccI))[1];
  const out = steps.map((x) => [...x]); const n = out.length;
  const hold = (i, label, d) => { // set the still step right after a movement, or add one
    const j = (i + 1) % n; const x = out[i];
    if (out[j][2] === out[j][3] && out[j][2] === x[3]) { out[j][0] = label; out[j][1] = d; return; }
    out.splice(i + 1, 0, [label, d, x[3], x[3]]);
  };
  if (tp.e) out[eccI][1] = tp.e;
  if (tp.c) out[conI][1] = tp.c;
  // Holds are added from the later index first, so the earlier index stays valid.
  const holds = [[eccI, 'Pause', tp.p], [conI, 'Squeeze', tp.top]].filter((h) => h[2]).sort((a, b) => b[0] - a[0]);
  for (const [i, l, d] of holds) hold(i, l, d);
  return out;
}
export function animFor(name, note) {
  const m = formFor(name); if (!m) return null;
  let anim = ANIMS[m.id];
  const tp = tempoOf(note) || tempoOf(name);
  if (tp && !anim.alt && anim.steps.filter((x) => x[2] !== x[3]).length >= 2) {
    const steps = tempoSteps(anim.steps, tp);
    const mv = steps.filter((x) => x[2] !== x[3]); const ecc = mv.find((x) => ECC_RE.test(x[0])) || mv[mv.length - 1]; const con = mv.find((x) => x !== ecc) || ecc;
    anim = { ...anim, steps, tempo: { ...tp, label: tp.label || `${ecc[1]}-${tp.p || 0}-${con[1]}` } };
  }
  return { ...m, anim };
}
export const ANIM_IDS = Object.keys(ANIMS);
