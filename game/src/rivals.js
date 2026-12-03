// The seven self-driving rivals: each one chases the racing line,
// brakes for the bend ahead, lifts off when a car sits right in front
// of it, and races with its own lane and nerve so the eight-car field
// stays close for a whole race.
import { TUNE, ROAD_HALF } from './config.js';
import { markAt, closestMark } from './track.js';
import { wrapAngle } from './physics.js';

// One temperament per rival: which lane it likes, how hard it pushes,
// how much of its speed it keeps through a corner.
const TRAITS = {
  MARA: { lane: -14, nerve: 0.92, brakeNerve: 0.86 },
  JUNO: { lane: 16, nerve: 0.8, brakeNerve: 0.78 },
  VEX: { lane: 0, nerve: 1.0, brakeNerve: 0.92 },
  KAI: { lane: -22, nerve: 0.95, brakeNerve: 0.9 },
  NOVA: { lane: 22, nerve: 0.86, brakeNerve: 0.82 },
  ORIN: { lane: -8, nerve: 0.88, brakeNerve: 0.84 },
  ZED: { lane: 8, nerve: 0.75, brakeNerve: 0.72 },
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Pedals for one self-driving racer: { gas, brake, turn }. `field` is
// the whole field (for traffic). Rubber-banding keeps the race close:
// a rival a long way behind the player runs a touch quicker, one a long
// way ahead a touch slower.
export function pilot(racer, circuit, field, dt) {
  const trait = TRAITS[racer.tag] || TRAITS.MARA;
  const player = field.find((c) => c.human);

  // Aim down the road, not at the nose: the lookahead grows with speed.
  const pace = Math.max(0, racer.vel);
  const ahead = 70 + pace * 0.42;
  const far = circuit.marks[markAt(circuit, racer.along + ahead)];
  const bendAhead = circuit.marks[markAt(circuit, racer.along + ahead * 1.8)];

  // The racing line: the driver's lane, pulled toward the inside of the
  // next bend so the car cuts the apex instead of hugging the middle.
  const apex = clamp(-bendAhead.bend * 26000, -ROAD_HALF * 0.55, ROAD_HALF * 0.55);
  const lane = clamp(trait.lane + apex, -ROAD_HALF * 0.6, ROAD_HALF * 0.6);
  let tx = far.px - Math.sin(far.heading) * lane;
  let ty = far.py + Math.cos(far.heading) * lane;

  // Overtaking: if a car sits just ahead and close, move to the open side.
  for (const other of field) {
    if (other === racer) continue;
    const gap = other.travel - racer.travel;
    if (gap > 0 && gap < 150) {
      const side = (other.side >= 0 ? -1 : 1) * 26;
      tx -= Math.sin(far.heading) * side;
      ty += Math.cos(far.heading) * side;
    }
  }

  const wantNose = Math.atan2(ty - racer.py, tx - racer.px);
  const turn = clamp(wrapAngle(wantNose, racer.nose) * 2.4, -1, 1);

  // Corner speed: shed pace for the bend ahead, in proportion to how
  // sharp it is.
  const bend = Math.abs(bendAhead.bend);
  let wantSpeed = TUNE.top * racer.def.pace;
  if (bend > 0.0009) {
    wantSpeed *= 1 - clamp((bend - 0.0009) * 260, 0, 0.5) * trait.brakeNerve;
  }
  // Traffic: lift off rather than ram the car ahead.
  for (const other of field) {
    if (other === racer) continue;
    const gap = other.travel - racer.travel;
    if (gap > 0 && gap < 90 && Math.abs(other.side - racer.side) < 44) {
      wantSpeed = Math.min(wantSpeed, Math.max(120, other.vel * 0.92));
    }
  }
  // Rubber-band: up to +/-6% around the player's pace.
  if (player && !racer.done) {
    const gap = player.travel - racer.travel;
    wantSpeed += clamp(gap / 2600, -0.06, 0.06) * TUNE.top;
  }

  let gas = 0;
  let brake = 0;
  if (racer.vel < wantSpeed) gas = 0.92 + 0.08 * trait.nerve;
  else if (racer.vel > wantSpeed + 26) brake = 0.75;
  if (racer.vel < 0) gas = 1;

  // Stuck rescue: barely moving while trying means it is beached on a
  // wall or a rival — reverse briefly, then try again.
  if (Math.abs(racer.vel) < 24 && gas > 0) {
    racer.stillFor += dt;
    if (racer.stillFor > 1.4) {
      brake = 1;
      gas = 0;
      if (racer.stillFor > 2.4) racer.stillFor = 0;
    }
  } else {
    racer.stillFor = 0;
  }
  return { gas, brake, turn };
}

// Drive the player's car with the same brain (title-screen demo and
// screenshot scenes).
export function autoPilot(racer, circuit, field, dt) {
  return pilot(racer, circuit, field, dt);
}

// Keep a car on the racing line for a demo: same brain, player included.
export function demoPilot(racer, circuit, field, dt) {
  return pilot(racer, circuit, field, dt);
}

export { closestMark };
