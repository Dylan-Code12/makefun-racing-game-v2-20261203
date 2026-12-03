// The seven AI rivals: each follows the racing line, brakes for corners,
// lifts off when a car is right ahead, and races with its own skill and
// racing-line offset so the eight-car field stays close for a whole race.
import { PHYSICS, TRACK_HALF } from './config.js';
import { sampleAt, nearestSample } from './track.js';
import { angleDiff } from './physics.js';

// Per-driver racing-line offset (px from the centreline) and aggression.
const STYLE = {
  MARA: { offset: -14, aggression: 0.92, cornerBrake: 0.86 },
  JUNO: { offset: 16, aggression: 0.8, cornerBrake: 0.78 },
  VEX: { offset: 0, aggression: 1.0, cornerBrake: 0.92 },
  KAI: { offset: -22, aggression: 0.95, cornerBrake: 0.9 },
  NOVA: { offset: 22, aggression: 0.86, cornerBrake: 0.82 },
  ORIN: { offset: -8, aggression: 0.88, cornerBrake: 0.84 },
  ZED: { offset: 8, aggression: 0.75, cornerBrake: 0.72 },
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Steer + throttle for one AI car. `cars` is the whole field (for traffic).
 * Rubber-banding keeps the field close: a rival far behind the player gets a
 * slightly higher top speed, one far ahead a slightly lower one.
 */
export function driveAI(car, track, cars, dt) {
  const style = STYLE[car.name] || STYLE.MARA;
  const player = cars.find((c) => c.isPlayer);

  // Lookahead grows with speed so the car aims down the road, not at its nose.
  const speed = Math.max(0, car.speed);
  const look = 70 + speed * 0.42;
  const aheadIdx = sampleAt(track, car.s + look);
  const ahead = track.samples[aheadIdx];

  // Racing line: the driver's offset, eased toward the inside of the next
  // corner so the car cuts the apex instead of hugging the middle.
  const cornerAhead = track.samples[sampleAt(track, car.s + look * 1.8)];
  const apexPull = clamp(-cornerAhead.curve * 26000, -TRACK_HALF * 0.55, TRACK_HALF * 0.55);
  const targetLateral = clamp(style.offset + apexPull, -TRACK_HALF * 0.6, TRACK_HALF * 0.6);
  const tx = ahead.x - Math.sin(ahead.angle) * targetLateral;
  const ty = ahead.y + Math.cos(ahead.angle) * targetLateral;

  // Overtaking: if a car is just ahead and close, drift to the open side.
  let overtake = 0;
  for (const other of cars) {
    if (other === car) continue;
    const gap = other.totalProgress - car.totalProgress;
    if (gap > 0 && gap < 150) {
      const side = other.lateral >= 0 ? -1 : 1;
      overtake = side * 26;
    }
  }
  const ox = tx - Math.sin(ahead.angle) * overtake;
  const oy = ty + Math.cos(ahead.angle) * overtake;

  const wantAngle = Math.atan2(oy - car.y, ox - car.x);
  const steer = clamp(angleDiff(wantAngle, car.angle) * 2.4, -1, 1);

  // Corner speed: slow for the bend ahead, in proportion to its curvature.
  const bend = Math.abs(cornerAhead.curve);
  let targetSpeed = PHYSICS.maxSpeed * car.def.skill;
  if (bend > 0.0009) targetSpeed *= 1 - clamp((bend - 0.0009) * 260, 0, 0.5) * style.cornerBrake;
  // Traffic: lift off rather than ram the car ahead.
  for (const other of cars) {
    if (other === car) continue;
    const gap = other.totalProgress - car.totalProgress;
    if (gap > 0 && gap < 90 && Math.abs(other.lateral - car.lateral) < 44) {
      targetSpeed = Math.min(targetSpeed, Math.max(120, other.speed * 0.92));
    }
  }
  // Rubber-band: up to +/-6% around the player's pace.
  if (player && !car.finished) {
    const gap = player.totalProgress - car.totalProgress;
    const band = clamp(gap / 2600, -0.06, 0.06) * PHYSICS.maxSpeed;
    targetSpeed += band;
  }

  let throttle = 0;
  let brake = 0;
  if (car.speed < targetSpeed) throttle = 0.92 + 0.08 * style.aggression;
  else if (car.speed > targetSpeed + 26) brake = 0.75;
  if (car.speed < 0) throttle = 1;

  // Stuck recovery: if barely moving while trying, reverse briefly.
  car.stuckTimer = (car.stuckTimer || 0) + dt;
  if (Math.abs(car.speed) < 24 && throttle > 0) {
    car.stillTime = (car.stillTime || 0) + dt;
    if (car.stillTime > 1.4) {
      brake = 1;
      throttle = 0;
      if (car.stillTime > 2.4) car.stillTime = 0;
    }
  } else {
    car.stillTime = 0;
  }
  return { throttle, brake, steer };
}

/** Auto-drive the player's car (title-screen demo and screenshot scenes). */
export function driveAuto(car, track, cars, dt) {
  return driveAI(car, track, cars, dt);
}

/** Keep a car on the racing line for a demo: same AI, player included. */
export function demoInput(car, track, cars, dt) {
  return driveAI(car, track, cars, dt);
}

export { nearestSample };
