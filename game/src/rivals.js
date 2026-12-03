// The seven self-driving rivals: each one chases the racing line,
// brakes for the bend ahead, lifts off when a car sits right in front
// of it, and races with its own lane and nerve so the eight-car field
// stays close for a whole race.
import { DRIVE, HALF_LANE } from './config.js';
import { dotAt, nearestDot } from './track.js';
import { angleDiff } from './physics.js';

// One temperament per rival: which lane it likes, how hard it pushes,
// how much of its speed it keeps through a corner.
const TEMPER = {
  MARA: { line: -14, guts: 0.92, caution: 0.86 },
  JUNO: { line: 16, guts: 0.8, caution: 0.78 },
  VEX: { line: 0, guts: 1.0, caution: 0.92 },
  KAI: { line: -22, guts: 0.95, caution: 0.9 },
  NOVA: { line: 22, guts: 0.86, caution: 0.82 },
  ORIN: { line: -8, guts: 0.88, caution: 0.84 },
  ZED: { line: 8, guts: 0.75, caution: 0.72 },
};

function pin(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Pedals for one self-driving car: { go, stop, steer }. `field` is the
// whole field (for traffic). Rubber-banding keeps the race close: a
// rival a long way behind the player runs a touch quicker, one a long
// way ahead a touch slower.
export function driveAI(car, course, field, dt) {
  const temper = TEMPER[car.call] || TEMPER.MARA;
  const player = field.find((c) => c.isYou);

  // Aim down the road, not at the nose: the lookahead grows with speed.
  const pace = Math.max(0, car.speed);
  const ahead = 70 + pace * 0.42;
  const far = course.dots[dotAt(course, car.dist + ahead)];
  const bendAhead = course.dots[dotAt(course, car.dist + ahead * 1.8)];

  // The racing line: the driver's lane, pulled toward the inside of the
  // next bend so the car cuts the apex instead of hugging the middle.
  const apex = pin(-bendAhead.curve * 26000, -HALF_LANE * 0.55, HALF_LANE * 0.55);
  const lane = pin(temper.line + apex, -HALF_LANE * 0.6, HALF_LANE * 0.6);
  let tx = far.x - Math.sin(far.dir) * lane;
  let ty = far.y + Math.cos(far.dir) * lane;

  // Overtaking: if a car sits just ahead and close, move to the open side.
  for (const other of field) {
    if (other === car) continue;
    const gap = other.run - car.run;
    if (gap > 0 && gap < 150) {
      const side = (other.side >= 0 ? -1 : 1) * 26;
      tx -= Math.sin(far.dir) * side;
      ty += Math.cos(far.dir) * side;
    }
  }

  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const steer = pin(angleDiff(wantAngle, car.angle) * 2.4, -1, 1);

  // Corner speed: shed pace for the bend ahead, in proportion to how
  // sharp it is.
  const bend = Math.abs(bendAhead.curve);
  let wantSpeed = DRIVE.max * car.spec.clip;
  if (bend > 0.0009) {
    wantSpeed *= 1 - pin((bend - 0.0009) * 260, 0, 0.5) * temper.caution;
  }
  // Traffic: lift off rather than ram the car ahead.
  for (const other of field) {
    if (other === car) continue;
    const gap = other.run - car.run;
    if (gap > 0 && gap < 90 && Math.abs(other.side - car.side) < 44) {
      wantSpeed = Math.min(wantSpeed, Math.max(120, other.speed * 0.92));
    }
  }
  // Rubber-band: up to +/-6% around the player's pace.
  if (player && !car.done) {
    const gap = player.run - car.run;
    wantSpeed += pin(gap / 2600, -0.06, 0.06) * DRIVE.max;
  }
  // While a boost pad is live, don't brake against it: hold the pad's
  // higher cap so the burst actually pays off.
  if (car.padLeft > 0) wantSpeed = Math.max(wantSpeed, DRIVE.padMax);

  let go = 0;
  let stop = 0;
  if (car.speed < wantSpeed) go = 0.92 + 0.08 * temper.guts;
  else if (car.speed > wantSpeed + 26) stop = 0.75;
  if (car.speed < 0) go = 1;

  // Stuck rescue: barely moving while trying means it is beached on a
  // wall or a rival — reverse briefly, then try again.
  if (Math.abs(car.speed) < 24 && go > 0) {
    car.stuckFor += dt;
    if (car.stuckFor > 1.4) {
      stop = 1;
      go = 0;
      if (car.stuckFor > 2.4) car.stuckFor = 0;
    }
  } else {
    car.stuckFor = 0;
  }
  return { go, stop, steer };
}

// Drive the player's car with the same brain (title-screen demo and
// screenshot scenes).
export function selfDrive(car, course, field, dt) {
  return driveAI(car, course, field, dt);
}

// Keep a car on the racing line for a demo: same brain, player included.
export function demoDrive(car, course, field, dt) {
  return driveAI(car, course, field, dt);
}

export { nearestDot };
