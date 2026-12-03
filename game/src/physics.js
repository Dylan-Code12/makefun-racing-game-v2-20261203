// How a car moves and how a race is scored: throttle and steering,
// grip, slowing down off the road, boost pads, cars nudging each other,
// gates and lap timing.
//
// A car carries one number that never lies: `run`, the forward
// distance it has covered since the grid. The start line sits `toLine`
// ahead of the grid, so lap k is done at run = toLine + k * loop
// length and gate j of lap k at toLine + (k-1) * loop + j * loop/8.
// One accumulator can never jump the way a signed distance from the
// line does when the nearest-dot lookup snaps.
import { DRIVE, ROUNDS, GATES, HALF_LANE } from './config.js';
import { nearestDot } from './track.js';

export function makeCar(spec, course, slot) {
  // The grid: two cars a row, just behind the line, facing the road.
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const back = 46 + row * 52;
  const stepLen = course.len / course.dots.length;
  const idx =
    (((course.dots.length - Math.round(back / stepLen)) % course.dots.length) +
      course.dots.length) %
    course.dots.length;
  const d = course.dots[idx];
  const side = col === 0 ? -HALF_LANE * 0.42 : HALF_LANE * 0.42;
  return {
    spec,
    call: spec.call,
    isYou: spec.isYou,
    x: d.x - Math.sin(d.dir) * side,
    y: d.y + Math.cos(d.dir) * side,
    angle: d.dir,
    speed: 0,
    lap: 1,
    gate: 0, // next gate to cross (0..GATES)
    dist: d.dist,
    prevDist: d.dist,
    dot: idx,
    side,
    toLine: course.len - d.dist,
    run: 0,
    wrong: 0,
    padLeft: 0,
    cool: 0,
    drift: false,
    dirt: false,
    done: false,
    doneAt: 0,
    laps: [],
    lapStart: 0,
    last: 0,
    best: 0,
    slot,
    stuckFor: 0,
  };
}

// Put a car back on the grid (race start / restart).
export function resetCar(car, course) {
  Object.assign(car, makeCar(car.spec, course, car.slot));
}

// Smallest signed turn from heading b to heading a, in (-PI, PI].
export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

// One driving step. `pedal` is { go 0..1, stop 0..1, steer -1..1 }.
// The car is mutated in place; nothing is returned.
export function driveCar(car, pedal, dt, course) {
  if (car.done) {
    // Finished cars coast gently to a stop past the line.
    car.speed = Math.max(0, car.speed - DRIVE.stop * 0.6 * dt);
  } else {
    const boosting = car.padLeft > 0;
    if (boosting) car.padLeft -= dt;
    if (car.cool > 0) car.cool -= dt;

    const cap = car.dirt ? DRIVE.maxDirt : boosting ? DRIVE.padMax : DRIVE.max;
    if (pedal.go > 0) {
      car.speed += (DRIVE.push * pedal.go + (boosting ? DRIVE.padPush : 0)) * dt;
    }
    if (pedal.stop > 0) {
      if (car.speed > 12) car.speed -= DRIVE.stop * pedal.stop * dt;
      else car.speed -= DRIVE.rev * pedal.stop * dt;
    }
    // Drag grows with speed; rolling resistance is a flat scrub.
    car.speed -= car.speed * DRIVE.wind * dt + Math.sign(car.speed) * DRIVE.scrub * dt;
    if (Math.abs(car.speed) < 4 && pedal.go <= 0 && pedal.stop <= 0) car.speed = 0;
    car.speed = Math.max(-DRIVE.maxRev, Math.min(cap, car.speed));

    // Steering bites harder when slow and gentles off at speed; the nose
    // chases the wheel instead of snapping to it.
    const fast = Math.min(1, Math.abs(car.speed) / DRIVE.max);
    const rate = DRIVE.turnLow + (DRIVE.turnHigh - DRIVE.turnLow) * fast;
    const want = pedal.steer * rate * Math.sign(car.speed || 1);
    car.angle += want * Math.min(1, Math.abs(car.speed) / 90) * dt;

    // Hard steering at speed scrubs speed and leaves tyre marks.
    car.drift = Math.abs(pedal.steer) > 0.82 && Math.abs(car.speed) > 380;
    if (car.drift) car.speed -= 34 * dt;
  }

  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;

  // Boost pads: the nose crossing one re-arms the boost.
  if (car.cool <= 0 && !car.done) {
    for (const pad of course.pads) {
      const dx = car.x - pad.x;
      const dy = car.y - pad.y;
      const fwd = dx * Math.cos(pad.dir) + dy * Math.sin(pad.dir);
      const lat = -dx * Math.sin(pad.dir) + dy * Math.cos(pad.dir);
      if (Math.abs(fwd) < pad.long / 2 + 12 && Math.abs(lat) < pad.wide / 2) {
        car.padLeft = DRIVE.padTime;
        car.cool = 2.5;
        break;
      }
    }
  }
}

// Shove overlapping cars apart so the field can never stack up.
export function unstack(cars) {
  const r = DRIVE.size;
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

// Race progress: nearest centreline dot, sideways gap, gate passes
// and lap times. `clock` is seconds since GO.
export function updateRace(car, course, clock) {
  const near = nearestDot(course, car.x, car.y, car.dot);
  car.dot = near.idx;
  car.side = near.side;
  car.dirt = Math.abs(near.side) > HALF_LANE + 6;

  // Forward step along the loop, safe across the start-line wrap.
  const was = car.prevDist;
  let step = near.dot.dist - was;
  const half = course.len / 2;
  if (step > half) step -= course.len;
  if (step < -half) step += course.len;
  if (Math.abs(step) < 220) {
    car.dist = near.dot.dist;
    car.prevDist = near.dot.dist;
    if (step < -0.5) car.wrong += 1 / 60;
    else car.wrong = Math.max(0, car.wrong - 1 / 30);
  } else {
    step = 0; // a teleport: trust no step this frame
  }

  // Only the accumulator feeds laps and gates. (car.dist is the nearest
  // dot's distance, used by the AI lookahead; it can jump when the
  // lookup snaps, so laps never read it.)
  car.run += step;

  if (car.done) return;

  // Gates are thresholds on the accumulator, so a tracking jump can
  // never skip one: the loop counts every line the car reached.
  const span = course.len / GATES;
  let next = car.toLine + (car.lap - 1) * course.len + car.gate * span;
  while (car.gate < GATES && car.run >= next) {
    car.gate += 1;
    next += span;
  }

  // Lap done: the accumulator passed the lap's finish line with every
  // gate of the lap counted.
  if (car.gate >= GATES && car.run >= car.toLine + car.lap * course.len) {
    const lapTime = clock - car.lapStart;
    if (lapTime > 5) {
      car.laps.push(lapTime);
      car.last = lapTime;
      if (!car.best || lapTime < car.best) car.best = lapTime;
      car.lap += 1;
      car.gate = 0;
      car.lapStart = clock;
      if (car.lap > ROUNDS) {
        car.done = true;
        car.doneAt = clock;
      }
    }
  }
}

// Running order: finished cars by time, then by distance covered.
export function orderOf(cars) {
  return [...cars].sort((a, b) => {
    if (a.done && b.done) return a.doneAt - b.doneAt;
    if (a.done) return -1;
    if (b.done) return 1;
    return b.run - a.run;
  });
}
