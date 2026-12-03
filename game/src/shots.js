// Screenshot scenes (?shot=...): stage the game into a fixed, readable
// moment — the title menu, a mid-race fight, a final-lap duel, the
// finish — by running the real physics headlessly, then freezing the
// world so the frame the camera takes is exactly that moment. Nothing
// here edits the game: it only drives it.
import { GATES } from './config.js';
import { dotAt } from './track.js';
import { driveAI } from './rivals.js';
import { driveCar, updateRace } from './physics.js';

// Put a car at a lap fraction with a speed, as if it had raced there.
function placeCar(car, course, lap, frac, side, speed) {
  const along = frac * course.len;
  const idx = dotAt(course, along);
  const dot = course.dots[idx];
  car.x = dot.x - Math.sin(dot.dir) * side;
  car.y = dot.y + Math.cos(dot.dir) * side;
  car.angle = dot.dir;
  car.dist = along;
  car.prevDist = along;
  car.dot = idx;
  car.side = side;
  car.lap = lap;
  car.speed = speed;
  // Travel on the same accumulator the live race uses: grid -> line is
  // `toLine`, then (lap-1) full laps, then this lap's fraction.
  car.run = car.toLine + (lap - 1) * course.len + frac * course.len;
  car.gate = Math.min(GATES, Math.floor(frac * GATES) + 1);
  car.padLeft = 0;
  car.cool = 0;
}

// Run the world forward `seconds` with everyone self-driving.
function advance(helpers, seconds) {
  const { G, stepWorld } = helpers;
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    G.time += dt;
    const pedal = driveAI(G.you, helpers.course(), G.cars, dt);
    stepWorld(dt, pedal);
    if (G.stage === 'finished' || G.stage === 'standings' || G.stage === 'champion') break;
  }
}

// Run the title-screen demo forward `seconds` (all cars self-drive).
function demoRun(helpers, seconds) {
  const { G } = helpers;
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    G.demo += dt;
    for (const car of G.cars) {
      driveCar(car, driveAI(car, helpers.course(), G.cars, dt), dt, helpers.course());
      updateRace(car, helpers.course(), G.time);
    }
  }
}

export function stageScene(name, helpers) {
  const { G, course, resetRace, startRace, goGreen, centreCam } = helpers;
  const STEP = 1 / 60;

  if (name === 'title') {
    // Menu over a live demo race, a few seconds in so the pack has spread.
    resetRace();
    G.stage = 'title';
    demoRun(helpers, 7);
    centreCam();
    G.frozen = true;
    return;
  }

  if (name === 'race') {
    // Championship race 1, lap 2, mid-pack fight on Ember Peak.
    startRace(0, 'champ');
    goGreen();
    advance(helpers, 20);
    G.go = 0;
    centreCam();
    G.frozen = true;
    return;
  }

  if (name === 'duel') {
    // Final lap, four cars nose-to-tail into the lava bend.
    startRace(0, 'champ');
    goGreen();
    G.time = 30;
    const [you, mara, juno, vex, kai, nova, orin, zed] = G.cars;
    for (const car of G.cars) {
      car.lapStart = 15.2;
      car.laps = [15.2, 15.0];
      car.last = 15.0;
      car.best = 15.0;
    }
    placeCar(you, course(), 3, 0.62, -26, 540);
    placeCar(mara, course(), 3, 0.622, 26, 545);
    placeCar(juno, course(), 3, 0.6, -10, 520);
    placeCar(vex, course(), 3, 0.585, 14, 505);
    placeCar(kai, course(), 3, 0.56, -30, 500);
    placeCar(nova, course(), 3, 0.54, 28, 495);
    placeCar(orin, course(), 3, 0.52, 0, 490);
    placeCar(zed, course(), 3, 0.5, -16, 485);
    advance(helpers, 1.2);
    G.go = 0;
    centreCam();
    G.frozen = true;
    return;
  }

  if (name === 'finish') {
    // Final lap, you leading onto the start straight — race to the line,
    // then let the results table settle.
    startRace(0, 'single');
    goGreen();
    G.time = 42.5;
    const [you, mara, juno, vex, kai, nova, orin, zed] = G.cars;
    for (const car of G.cars) {
      car.lapStart = 28.5;
      car.laps = [14.2, 14.3];
      car.last = 14.3;
      car.best = 14.2;
    }
    placeCar(you, course(), 3, 0.985, -12, 560);
    placeCar(mara, course(), 3, 0.972, 18, 545);
    placeCar(juno, course(), 3, 0.95, -20, 530);
    placeCar(vex, course(), 3, 0.93, 8, 520);
    placeCar(kai, course(), 3, 0.9, -28, 515);
    placeCar(nova, course(), 3, 0.88, 24, 510);
    placeCar(orin, course(), 3, 0.85, 0, 505);
    placeCar(zed, course(), 3, 0.82, -14, 500);
    for (let i = 0; i < Math.round(4 / STEP); i++) {
      G.time += STEP;
      const pedal = driveAI(G.you, course(), G.cars, STEP);
      helpers.stepWorld(STEP, pedal);
      if (G.stage === 'finished') break;
    }
    for (let i = 0; i < 30; i++) {
      G.time += STEP;
      helpers.stepWorld(STEP, { go: 0, stop: 0, steer: 0 });
    }
    G.go = 0;
    centreCam();
    G.frozen = true;
    return;
  }
}
