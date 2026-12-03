// Screenshot scenes (?shot=...): stage the game into a fixed, readable
// moment — the title menu, a mid-race fight, a final-lap duel, the finish —
// by running the real physics headlessly, then freezing the world so the
// frame the camera takes is exactly that moment. Nothing here edits the
// game: it only drives it.
import { GATES } from './config.js';
import { sampleAt } from './track.js';
import { driveAI } from './rivals.js';
import { updateCar, updateProgress } from './physics.js';

/** Put a car at a lap fraction with a speed, as if it had raced there. */
function placeCarAt(car, track, lap, frac, lateral, speed) {
  const s = frac * track.length;
  const idx = sampleAt(track, s);
  const sample = track.samples[idx];
  car.x = sample.x - Math.sin(sample.angle) * lateral;
  car.y = sample.y + Math.cos(sample.angle) * lateral;
  car.angle = sample.angle;
  car.s = s;
  car.prevS = s;
  car.sampleIndex = idx;
  car.lateral = lateral;
  car.lap = lap;
  car.speed = speed;
  // Progress on the same accumulator the live race uses: grid -> line is
  // `back`, then (lap-1) full laps, then this lap's fraction.
  car.totalProgress = car.back + (lap - 1) * track.length + frac * track.length;
  car.gate = Math.min(GATES, Math.floor(frac * GATES) + 1);
  car.boost = 0;
  car.boostCooldown = 0;
}

/** Run the world forward `seconds` with everyone auto-driving. */
function simulate(helpers, seconds) {
  const { G, stepWorld } = helpers;
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    G.elapsed += dt;
    const input = driveAI(G.player, helpers.track(), G.cars, dt);
    stepWorld(dt, input);
    if (G.screen === 'finished' || G.screen === 'standings' || G.screen === 'champion') break;
  }
}

/** Run the title-screen demo forward `seconds` (all cars auto-drive). */
function simulateDemo(helpers, seconds) {
  const { G } = helpers;
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    G.demoTime += dt;
    for (const car of G.cars) {
      updateCar(car, driveAI(car, helpers.track(), G.cars, dt), dt, helpers.track());
      updateProgress(car, helpers.track(), G.elapsed);
    }
  }
}

export function setupShot(name, helpers) {
  const { G, track, resetRace, startRace, beginRace, snapCameraToPlayer } = helpers;
  const DT = 1 / 60;

  if (name === 'title') {
    // Menu over a live demo race, a few seconds in so the pack has spread.
    resetRace();
    G.screen = 'title';
    simulateDemo(helpers, 7);
    snapCameraToPlayer();
    G.frozen = true;
    return;
  }

  if (name === 'race') {
    // Championship race 1, lap 2, mid-pack fight on Ember Peak.
    startRace(0, 'champ');
    beginRace();
    simulate(helpers, 20);
    G.goFlash = 0;
    snapCameraToPlayer();
    G.frozen = true;
    return;
  }

  if (name === 'duel') {
    // Final lap, four cars nose-to-tail into the lava bend.
    startRace(0, 'champ');
    beginRace();
    G.elapsed = 30;
    const [you, mara, juno, vex, kai, nova, orin, zed] = G.cars;
    for (const car of G.cars) {
      car.lapStart = 15.2;
      car.lapTimes = [15.2, 15.0];
      car.lastLap = 15.0;
      car.bestLap = 15.0;
    }
    placeCarAt(you, track(), 3, 0.62, -26, 540);
    placeCarAt(mara, track(), 3, 0.622, 26, 545);
    placeCarAt(juno, track(), 3, 0.6, -10, 520);
    placeCarAt(vex, track(), 3, 0.585, 14, 505);
    placeCarAt(kai, track(), 3, 0.56, -30, 500);
    placeCarAt(nova, track(), 3, 0.54, 28, 495);
    placeCarAt(orin, track(), 3, 0.52, 0, 490);
    placeCarAt(zed, track(), 3, 0.5, -16, 485);
    simulate(helpers, 1.2);
    G.goFlash = 0;
    snapCameraToPlayer();
    G.frozen = true;
    return;
  }

  if (name === 'finish') {
    // Final lap, you leading onto the start straight — race to the line,
    // then let the results table settle.
    startRace(0, 'single');
    beginRace();
    G.elapsed = 42.5;
    const [you, mara, juno, vex, kai, nova, orin, zed] = G.cars;
    for (const car of G.cars) {
      car.lapStart = 28.5;
      car.lapTimes = [14.2, 14.3];
      car.lastLap = 14.3;
      car.bestLap = 14.2;
    }
    placeCarAt(you, track(), 3, 0.985, -12, 560);
    placeCarAt(mara, track(), 3, 0.972, 18, 545);
    placeCarAt(juno, track(), 3, 0.95, -20, 530);
    placeCarAt(vex, track(), 3, 0.93, 8, 520);
    placeCarAt(kai, track(), 3, 0.9, -28, 515);
    placeCarAt(nova, track(), 3, 0.88, 24, 510);
    placeCarAt(orin, track(), 3, 0.85, 0, 505);
    placeCarAt(zed, track(), 3, 0.82, -14, 500);
    for (let i = 0; i < Math.round(4 / DT); i++) {
      G.elapsed += DT;
      const input = driveAI(G.player, track(), G.cars, DT);
      helpers.stepWorld(DT, input);
      if (G.screen === 'finished') break;
    }
    for (let i = 0; i < 30; i++) {
      G.elapsed += DT;
      helpers.stepWorld(DT, { throttle: 0, brake: 0, steer: 0 });
    }
    G.goFlash = 0;
    snapCameraToPlayer();
    G.frozen = true;
    return;
  }
}
