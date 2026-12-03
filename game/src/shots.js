// Screenshot scenes (?shot=...): stage the game into a fixed, readable
// moment — the title menu, a mid-race fight, a final-lap duel, the
// finish — by running the real physics headlessly, then freezing the
// world so the frame the camera takes is exactly that moment. Nothing
// here edits the game: it only drives it.
import { CHECKPOINTS } from './config.js';
import { markAt } from './track.js';
import { pilot } from './rivals.js';
import { stepRacer, trackProgress } from './physics.js';

// Put a racer at a lap fraction with a speed, as if it had raced there.
function stageRacer(racer, circuit, lap, frac, side, speed) {
  const along = frac * circuit.loopLen;
  const at = markAt(circuit, along);
  const mark = circuit.marks[at];
  racer.px = mark.px - Math.sin(mark.heading) * side;
  racer.py = mark.py + Math.cos(mark.heading) * side;
  racer.nose = mark.heading;
  racer.along = along;
  racer.prevAlong = along;
  racer.mark = at;
  racer.side = side;
  racer.lap = lap;
  racer.vel = speed;
  // Travel on the same accumulator the live race uses: grid -> line is
  // `backLen`, then (lap-1) full laps, then this lap's fraction.
  racer.travel = racer.backLen + (lap - 1) * circuit.loopLen + frac * circuit.loopLen;
  racer.nextGate = Math.min(CHECKPOINTS, Math.floor(frac * CHECKPOINTS) + 1);
  racer.boostLeft = 0;
  racer.coolLeft = 0;
}

// Run the world forward `seconds` with everyone self-driving.
function runForward(helpers, seconds) {
  const { S, tickWorld } = helpers;
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    S.clock += dt;
    const pedal = pilot(S.player, helpers.currentCircuit(), S.field, dt);
    tickWorld(dt, pedal);
    if (S.screen === 'finished' || S.screen === 'standings' || S.screen === 'champion') break;
  }
}

// Run the title-screen demo forward `seconds` (all racers self-drive).
function runDemo(helpers, seconds) {
  const { S } = helpers;
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    S.demoClock += dt;
    for (const racer of S.field) {
      stepRacer(racer, pilot(racer, helpers.currentCircuit(), S.field, dt), dt, helpers.currentCircuit());
      trackProgress(racer, helpers.currentCircuit(), S.clock);
    }
  }
}

export function stageShot(name, helpers) {
  const { S, currentCircuit, resetHeat, startHeat, toGreen, snapCam } = helpers;
  const DT = 1 / 60;

  if (name === 'title') {
    // Menu over a live demo race, a few seconds in so the pack has spread.
    resetHeat();
    S.screen = 'title';
    runDemo(helpers, 7);
    snapCam();
    S.held = true;
    return;
  }

  if (name === 'race') {
    // Championship race 1, lap 2, mid-pack fight on Ember Peak.
    startHeat(0, 'champ');
    toGreen();
    runForward(helpers, 20);
    S.goFlash = 0;
    snapCam();
    S.held = true;
    return;
  }

  if (name === 'duel') {
    // Final lap, four cars nose-to-tail into the lava bend.
    startHeat(0, 'champ');
    toGreen();
    S.clock = 30;
    const [you, mara, juno, vex, kai, nova, orin, zed] = S.field;
    for (const racer of S.field) {
      racer.lapStartAt = 15.2;
      racer.lapTimes = [15.2, 15.0];
      racer.lastLap = 15.0;
      racer.bestLap = 15.0;
    }
    stageRacer(you, currentCircuit(), 3, 0.62, -26, 540);
    stageRacer(mara, currentCircuit(), 3, 0.622, 26, 545);
    stageRacer(juno, currentCircuit(), 3, 0.6, -10, 520);
    stageRacer(vex, currentCircuit(), 3, 0.585, 14, 505);
    stageRacer(kai, currentCircuit(), 3, 0.56, -30, 500);
    stageRacer(nova, currentCircuit(), 3, 0.54, 28, 495);
    stageRacer(orin, currentCircuit(), 3, 0.52, 0, 490);
    stageRacer(zed, currentCircuit(), 3, 0.5, -16, 485);
    runForward(helpers, 1.2);
    S.goFlash = 0;
    snapCam();
    S.held = true;
    return;
  }

  if (name === 'finish') {
    // Final lap, you leading onto the start straight — race to the line,
    // then let the results table settle.
    startHeat(0, 'single');
    toGreen();
    S.clock = 42.5;
    const [you, mara, juno, vex, kai, nova, orin, zed] = S.field;
    for (const racer of S.field) {
      racer.lapStartAt = 28.5;
      racer.lapTimes = [14.2, 14.3];
      racer.lastLap = 14.3;
      racer.bestLap = 14.2;
    }
    stageRacer(you, currentCircuit(), 3, 0.985, -12, 560);
    stageRacer(mara, currentCircuit(), 3, 0.972, 18, 545);
    stageRacer(juno, currentCircuit(), 3, 0.95, -20, 530);
    stageRacer(vex, currentCircuit(), 3, 0.93, 8, 520);
    stageRacer(kai, currentCircuit(), 3, 0.9, -28, 515);
    stageRacer(nova, currentCircuit(), 3, 0.88, 24, 510);
    stageRacer(orin, currentCircuit(), 3, 0.85, 0, 505);
    stageRacer(zed, currentCircuit(), 3, 0.82, -14, 500);
    for (let i = 0; i < Math.round(4 / DT); i++) {
      S.clock += DT;
      const pedal = pilot(S.player, currentCircuit(), S.field, DT);
      helpers.tickWorld(DT, pedal);
      if (S.screen === 'finished') break;
    }
    for (let i = 0; i < 30; i++) {
      S.clock += DT;
      helpers.tickWorld(DT, { gas: 0, brake: 0, turn: 0 });
    }
    S.goFlash = 0;
    snapCam();
    S.held = true;
    return;
  }
}
