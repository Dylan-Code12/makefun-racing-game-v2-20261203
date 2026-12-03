// Car physics and race progress: acceleration, steering, grip, off-track
// slowdown, boost pads, car-to-car bumps, lap gates and lap timing.
import { PHYSICS, LAPS, GATES, TRACK_HALF } from './config.js';
import { nearestSample } from './track.js';

export function createCar(def, track, gridSlot) {
  // Grid: two cars per row, just behind the start line, facing the track.
  const row = Math.floor(gridSlot / 2);
  const col = gridSlot % 2;
  const back = 46 + row * 52;
  const step = track.length / track.samples.length;
  const idx =
    (((track.samples.length - Math.round(back / step)) % track.samples.length) +
      track.samples.length) %
    track.samples.length;
  const s = track.samples[idx];
  const lateral = col === 0 ? -TRACK_HALF * 0.42 : TRACK_HALF * 0.42;
  const x = s.x - Math.sin(s.angle) * lateral;
  const y = s.y + Math.cos(s.angle) * lateral;
  return {
    def,
    name: def.name,
    isPlayer: def.isPlayer,
    x,
    y,
    angle: s.angle,
    speed: 0,
    lap: 1,
    gate: 0, // next gate index to pass (0..GATES); GATES means all passed
    s: s.dist,
    prevS: s.dist,
    sampleIndex: idx,
    lateral,
    // Progress is one continuous accumulator: the forward distance the car
    // has travelled since the grid (0 there). The start line lies `back`
    // ahead of the grid, so lap k completes at totalProgress = back + k*L
    // and gate j of lap k at back + (k-1)*L + j*L/8. A single number can
    // never sawtooth the way a signed distance from the line does.
    back: track.length - s.dist,
    totalProgress: 0,
    wrongWay: 0,
    boost: 0,
    boostCooldown: 0,
    drifting: false,
    offTrack: false,
    finished: false,
    finishTime: 0,
    lapTimes: [],
    lapStart: 0,
    lastLap: 0,
    bestLap: 0,
    gridSlot,
  };
}

/** Reset a car to the grid (race start / restart). */
export function resetCarToGrid(car, track) {
  const fresh = createCar(car.def, track, car.gridSlot);
  Object.assign(car, fresh);
}

export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/**
 * One physics step. `input` is { throttle 0..1, brake 0..1, steer -1..1 }.
 * Returns nothing; mutates the car.
 */
export function updateCar(car, input, dt, track) {
  if (car.finished) {
    // Finished cars cruise gently to a stop past the line.
    car.speed = Math.max(0, car.speed - PHYSICS.brake * 0.6 * dt);
  } else {
    const boosting = car.boost > 0;
    if (boosting) car.boost -= dt;
    if (car.boostCooldown > 0) car.boostCooldown -= dt;

    const top = car.offTrack
      ? PHYSICS.offTrackMax
      : boosting
        ? PHYSICS.boostMax
        : PHYSICS.maxSpeed;
    if (input.throttle > 0) {
      const a = PHYSICS.accel * input.throttle + (boosting ? PHYSICS.boostAccel : 0);
      car.speed += a * dt;
    }
    if (input.brake > 0) {
      if (car.speed > 12) car.speed -= PHYSICS.brake * input.brake * dt;
      else car.speed -= PHYSICS.reverseAccel * input.brake * dt;
    }
    // Drag + rolling resistance.
    car.speed -= car.speed * PHYSICS.drag * dt + Math.sign(car.speed) * PHYSICS.rolling * dt;
    if (Math.abs(car.speed) < 4 && input.throttle <= 0 && input.brake <= 0) car.speed = 0;
    car.speed = Math.max(-PHYSICS.maxReverse, Math.min(top, car.speed));

    // Steering: sharper when slow, calmer at speed; heading chases the wheel.
    const speedNorm = Math.min(1, Math.abs(car.speed) / PHYSICS.maxSpeed);
    const rate = PHYSICS.steerRate + (PHYSICS.steerAtSpeed - PHYSICS.steerRate) * speedNorm;
    const targetTurn = input.steer * rate * Math.sign(car.speed || 1);
    const turn = targetTurn * Math.min(1, Math.abs(car.speed) / 90);
    car.angle += turn * dt;

    // Drift: hard steering at speed scrubs speed and leaves marks.
    car.drifting = Math.abs(input.steer) > 0.82 && Math.abs(car.speed) > 380;
    if (car.drifting) car.speed -= 34 * dt;
  }

  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;

  // Boost pads: crossing one with the nose re-arms speed.
  if (car.boostCooldown <= 0 && !car.finished) {
    for (const pad of track.pads) {
      const dx = car.x - pad.x;
      const dy = car.y - pad.y;
      const along = dx * Math.cos(pad.angle) + dy * Math.sin(pad.angle);
      const across = -dx * Math.sin(pad.angle) + dy * Math.cos(pad.angle);
      if (Math.abs(along) < pad.h / 2 + 12 && Math.abs(across) < pad.w / 2) {
        car.boost = PHYSICS.boostTime;
        car.boostCooldown = 2.5;
        break;
      }
    }
  }
}

/** Push overlapping cars apart so the field cannot stack. */
export function resolveBumps(cars) {
  const r = PHYSICS.carRadius;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = r * 2 + 4;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        // The slower car loses a little speed in the rub.
        if (a.speed > b.speed) b.speed *= 0.985;
        else a.speed *= 0.985;
      }
    }
  }
}

/**
 * Race progress: nearest centreline sample, signed distance from the start
 * line, gate passes and lap completion. `raceTime` is seconds since GO.
 */
export function updateProgress(car, track, raceTime) {
  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.lateral = near.lateral;
  car.offTrack = Math.abs(near.lateral) > TRACK_HALF + 6;

  // Signed step along the loop, robust to the wrap at the start line.
  const oldS = car.prevS;
  let ds = near.sample.dist - oldS;
  const half = track.length / 2;
  if (ds > half) ds -= track.length;
  if (ds < -half) ds += track.length;
  if (Math.abs(ds) < 220) {
    car.s = near.sample.dist;
    car.prevS = near.sample.dist;
    if (ds < -0.5) car.wrongWay += 1 / 60;
    else car.wrongWay = Math.max(0, car.wrongWay - 1 / 30);
  } else {
    ds = 0; // a teleport: trust no step this frame
  }

  // The progress accumulator: forward distance travelled since the grid.
  // (car.s is the nearest sample's distance, used for AI lookahead; it can
  // jump when tracking snaps, so laps and gates read only this number.)
  car.totalProgress += ds;

  if (car.finished) return;

  // Gates are thresholds on the accumulator, so a tracking jump can never
  // skip one: the loop counts every gate whose line the car has reached.
  const step = track.length / GATES;
  let nextGate = car.back + (car.lap - 1) * track.length + car.gate * step;
  while (car.gate < GATES && car.totalProgress >= nextGate) {
    car.gate += 1;
    nextGate += step;
  }

  // Lap complete: the accumulator has passed the lap's finish line with
  // every gate of the lap counted.
  if (car.gate >= GATES && car.totalProgress >= car.back + car.lap * track.length) {
    const lapTime = raceTime - car.lapStart;
    if (lapTime > 5) {
      car.lapTimes.push(lapTime);
      car.lastLap = lapTime;
      if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lap += 1;
      car.gate = 0;
      car.lapStart = raceTime;
      if (car.lap > LAPS) {
        car.finished = true;
        car.finishTime = raceTime;
      }
    }
  }
}

/** Current race order: finished cars by time, then by total progress. */
export function raceOrder(cars) {
  return [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
}
