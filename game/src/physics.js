// How a racer moves and how a race is scored: throttle and steering,
// grip, slowing down off the road, boost pads, cars nudging each other,
// checkpoints and lap timing.
//
// A racer carries one number that never lies: `travel`, the forward
// distance it has covered since the grid. The start line sits `backLen`
// ahead of the grid, so lap k is done at travel = backLen + k * loop
// length and checkpoint j of lap k at backLen + (k-1) * loop + j * loop/8.
// One accumulator can never jump the way a signed distance from the
// line does when the nearest-mark lookup snaps.
import { TUNE, LAPS, CHECKPOINTS, ROAD_HALF } from './config.js';
import { closestMark } from './track.js';

export function spawnRacer(def, circuit, slot) {
  // The grid: two racers a row, just behind the line, facing the road.
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const back = 46 + row * 52;
  const stepLen = circuit.loopLen / circuit.marks.length;
  const at =
    (((circuit.marks.length - Math.round(back / stepLen)) % circuit.marks.length) +
      circuit.marks.length) %
    circuit.marks.length;
  const m = circuit.marks[at];
  const side = col === 0 ? -ROAD_HALF * 0.42 : ROAD_HALF * 0.42;
  return {
    def,
    tag: def.tag,
    human: def.human,
    px: m.px - Math.sin(m.heading) * side,
    py: m.py + Math.cos(m.heading) * side,
    nose: m.heading,
    vel: 0,
    lap: 1,
    nextGate: 0, // next checkpoint to cross (0..CHECKPOINTS)
    along: m.along,
    prevAlong: m.along,
    mark: at,
    side,
    backLen: circuit.loopLen - m.along,
    travel: 0,
    wrong: 0,
    boostLeft: 0,
    coolLeft: 0,
    sliding: false,
    offRoad: false,
    done: false,
    doneAt: 0,
    lapTimes: [],
    lapStartAt: 0,
    lastLap: 0,
    bestLap: 0,
    slot,
    stillFor: 0,
  };
}

// Put a racer back on the grid (race start / restart).
export function resetRacer(racer, circuit) {
  Object.assign(racer, spawnRacer(racer.def, circuit, racer.slot));
}

// Smallest signed turn from heading b to heading a, in (-PI, PI].
export function wrapAngle(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

// One driving step. `pedal` is { gas 0..1, brake 0..1, turn -1..1 }.
// The racer is mutated in place; nothing is returned.
export function stepRacer(racer, pedal, dt, circuit) {
  if (racer.done) {
    // Finished racers coast gently to a stop past the line.
    racer.vel = Math.max(0, racer.vel - TUNE.brakes * 0.6 * dt);
  } else {
    const boosting = racer.boostLeft > 0;
    if (boosting) racer.boostLeft -= dt;
    if (racer.coolLeft > 0) racer.coolLeft -= dt;

    const cap = racer.offRoad ? TUNE.topOff : boosting ? TUNE.boostTop : TUNE.top;
    if (pedal.gas > 0) {
      racer.vel += (TUNE.thrust * pedal.gas + (boosting ? TUNE.boostThrust : 0)) * dt;
    }
    if (pedal.brake > 0) {
      if (racer.vel > 12) racer.vel -= TUNE.brakes * pedal.brake * dt;
      else racer.vel -= TUNE.reverse * pedal.brake * dt;
    }
    // Drag grows with speed; rolling resistance is a flat scrub.
    racer.vel -= racer.vel * TUNE.drag * dt + Math.sign(racer.vel) * TUNE.roll * dt;
    if (Math.abs(racer.vel) < 4 && pedal.gas <= 0 && pedal.brake <= 0) racer.vel = 0;
    racer.vel = Math.max(-TUNE.topBack, Math.min(cap, racer.vel));

    // Steering bites harder when slow and gentles off at speed; the nose
    // chases the wheel instead of snapping to it.
    const fast = Math.min(1, Math.abs(racer.vel) / TUNE.top);
    const rate = TUNE.steerSlow + (TUNE.steerFast - TUNE.steerSlow) * fast;
    const want = pedal.turn * rate * Math.sign(racer.vel || 1);
    racer.nose += want * Math.min(1, Math.abs(racer.vel) / 90) * dt;

    // Hard steering at speed scrubs speed and leaves tyre marks.
    racer.sliding = Math.abs(pedal.turn) > 0.82 && Math.abs(racer.vel) > 380;
    if (racer.sliding) racer.vel -= 34 * dt;
  }

  racer.px += Math.cos(racer.nose) * racer.vel * dt;
  racer.py += Math.sin(racer.nose) * racer.vel * dt;

  // Boost pads: the nose crossing one re-arms the boost.
  if (racer.coolLeft <= 0 && !racer.done) {
    for (const pad of circuit.boosters) {
      const dx = racer.px - pad.px;
      const dy = racer.py - pad.py;
      const fwd = dx * Math.cos(pad.heading) + dy * Math.sin(pad.heading);
      const lat = -dx * Math.sin(pad.heading) + dy * Math.cos(pad.heading);
      if (Math.abs(fwd) < pad.h / 2 + 12 && Math.abs(lat) < pad.w / 2) {
        racer.boostLeft = TUNE.boostSecs;
        racer.coolLeft = 2.5;
        break;
      }
    }
  }
}

// Shove overlapping racers apart so the field can never stack up.
export function separate(racers) {
  const r = TUNE.radius;
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i];
      const b = racers[j];
      const dx = b.px - a.px;
      const dy = b.py - a.py;
      const d = Math.hypot(dx, dy);
      const min = r * 2 + 4;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.px -= nx * push;
        a.py -= ny * push;
        b.px += nx * push;
        b.py += ny * push;
        // The slower car loses a little speed in the rub.
        if (a.vel > b.vel) b.vel *= 0.985;
        else a.vel *= 0.985;
      }
    }
  }
}

// Race progress: nearest centreline mark, sideways gap, checkpoint
// passes and lap times. `clock` is seconds since GO.
export function trackProgress(racer, circuit, clock) {
  const near = closestMark(circuit, racer.px, racer.py, racer.mark);
  racer.mark = near.at;
  racer.side = near.side;
  racer.offRoad = Math.abs(near.side) > ROAD_HALF + 6;

  // Forward step along the loop, safe across the start-line wrap.
  const was = racer.prevAlong;
  let step = near.mark.along - was;
  const half = circuit.loopLen / 2;
  if (step > half) step -= circuit.loopLen;
  if (step < -half) step += circuit.loopLen;
  if (Math.abs(step) < 220) {
    racer.along = near.mark.along;
    racer.prevAlong = near.mark.along;
    if (step < -0.5) racer.wrong += 1 / 60;
    else racer.wrong = Math.max(0, racer.wrong - 1 / 30);
  } else {
    step = 0; // a teleport: trust no step this frame
  }

  // Only the accumulator feeds laps and checkpoints. (racer.along is the
  // nearest mark's distance, used by the AI lookahead; it can jump when
  // the lookup snaps, so laps never read it.)
  racer.travel += step;

  if (racer.done) return;

  // Checkpoints are thresholds on the accumulator, so a tracking jump
  // can never skip one: the loop counts every line the racer reached.
  const span = circuit.loopLen / CHECKPOINTS;
  let next = racer.backLen + (racer.lap - 1) * circuit.loopLen + racer.nextGate * span;
  while (racer.nextGate < CHECKPOINTS && racer.travel >= next) {
    racer.nextGate += 1;
    next += span;
  }

  // Lap done: the accumulator passed the lap's finish line with every
  // checkpoint of the lap counted.
  if (racer.nextGate >= CHECKPOINTS && racer.travel >= racer.backLen + racer.lap * circuit.loopLen) {
    const lapTime = clock - racer.lapStartAt;
    if (lapTime > 5) {
      racer.lapTimes.push(lapTime);
      racer.lastLap = lapTime;
      if (!racer.bestLap || lapTime < racer.bestLap) racer.bestLap = lapTime;
      racer.lap += 1;
      racer.nextGate = 0;
      racer.lapStartAt = clock;
      if (racer.lap > LAPS) {
        racer.done = true;
        racer.doneAt = clock;
      }
    }
  }
}

// Running order: finished racers by time, then by distance covered.
export function runningOrder(racers) {
  return [...racers].sort((a, b) => {
    if (a.done && b.done) return a.doneAt - b.doneAt;
    if (a.done) return -1;
    if (b.done) return 1;
    return b.travel - a.travel;
  });
}
