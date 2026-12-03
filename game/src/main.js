// Ember Peak GP — boot, the screen flow and the game loop.
// Screens: title (menu: championship or one of 3 circuits, a live demo
// race running behind it) -> countdown -> racing -> finished (single
// race) or standings -> next circuit -> champion (championship), plus
// pause. Exposes window.__game for play-testing and window.__shotReady
// for the screenshot scenes in shots.js.
import { DRIVERS, CIRCUITS, SCORES, LAPS, SEED, COUNTDOWN_SECS, TUNE } from './config.js';
import { assembleCircuit } from './track.js';
import { spawnRacer, resetRacer, stepRacer, trackProgress, separate, runningOrder } from './physics.js';
import { pilot } from './rivals.js';
import { createSound } from './audio.js';
import { createControls } from './input.js';
import { createPainter } from './render.js';
import { stageShot } from './shots.js';

const query = new URLSearchParams(location.search);
const seed = Number(query.get('seed') || SEED) || SEED;
const shotName = query.get('shot');
// ?auto=1 drives the player's car with the same brain as the rivals:
// a hands-free way to watch (or verify) a whole race.
const autoDrive = query.get('auto') === '1';
// ?champ=1 starts the championship straight away (play-test shortcut).
const autoChamp = query.get('champ') === '1';

const canvas = document.getElementById('game');
const circuits = CIRCUITS.map((def) => assembleCircuit(def));
const painter = createPainter(canvas, seed);
const sound = createSound();
const controls = createControls(canvas);

// All of the race state in one place.
const S = {
  screen: 'title', // title | countdown | racing | paused | finished | standings | champion
  backTo: 'racing',
  lightsT: COUNTDOWN_SECS,
  lightsLit: 0,
  goFlash: 0,
  clock: 0,
  demoClock: 0,
  field: [],
  player: null,
  cam: { x: 1300, y: 900, zoom: 0.72 },
  skids: [],
  sparks: [],
  order: [],
  held: false,
  frames: 0,
  silenced: false,
  // Championship state.
  mode: 'single', // single | champ
  heat: 0, // 0..2 within a championship
  circuitIdx: 0, // which track this race runs on
  tally: {}, // racer tag -> championship points
  table: [], // [{tag, color, pts, human}] sorted by points
};

for (const d of DRIVERS) S.tally[d.tag] = 0;

function currentCircuit() {
  return circuits[S.circuitIdx];
}

function resetHeat() {
  painter.setCircuit(currentCircuit());
  S.field = DRIVERS.map((def, i) => spawnRacer(def, currentCircuit(), i));
  S.player = S.field[0];
  S.clock = 0;
  S.goFlash = 0;
  S.skids = [];
  S.sparks = [];
  S.order = runningOrder(S.field);
  for (const racer of S.field) racer.lapStartAt = 0;
  snapCam();
}

function snapCam() {
  S.cam.x = S.player.px;
  S.cam.y = S.player.py;
}

// Begin a race on circuit `idx` (championship or standalone).
function startHeat(circuitIdx, mode) {
  S.mode = mode;
  S.circuitIdx = circuitIdx;
  if (mode === 'champ' && circuitIdx === 0) {
    for (const d of DRIVERS) S.tally[d.tag] = 0;
    S.heat = 0;
  }
  resetHeat();
  S.screen = 'countdown';
  S.lightsT = COUNTDOWN_SECS;
  S.lightsLit = 0;
  sound.prime();
}

function toLights() {
  resetHeat();
  S.screen = 'countdown';
  S.lightsT = COUNTDOWN_SECS;
  S.lightsLit = 0;
  sound.prime();
}

function toGreen() {
  S.screen = 'racing';
  S.goFlash = 1;
  // Space is also the brake: clear any press from the countdown/menu so
  // a stale start flag can never skip the standings screen later.
  controls.takeStart();
  sound.go();
}

function handOutPoints() {
  const order = runningOrder(S.field);
  order.forEach((racer, i) => {
    S.tally[racer.tag] = (S.tally[racer.tag] || 0) + (SCORES[i] || 0);
  });
  S.table = [...S.field]
    .map((racer) => ({
      tag: racer.tag,
      color: racer.def.paint,
      pts: S.tally[racer.tag] || 0,
      human: racer.human,
    }))
    .sort((a, b) => b.pts - a.pts);
}

function settleHeat() {
  // Clear stale Space/click presses (braking sets the same flag) so the
  // standings screen waits for a fresh press.
  controls.takeStart();
  if (S.mode === 'champ') {
    handOutPoints();
    sound.fanfare();
    S.screen = S.heat >= 2 ? 'champion' : 'standings';
    burstConfetti();
  } else {
    S.screen = 'finished';
    sound.fanfare();
    burstConfetti();
  }
}

function burstConfetti() {
  const palette = ['#ffd23e', '#ff2e3d', '#19b8a6', '#ffffff', '#8a5cf6'];
  for (let i = 0; i < 160; i++) {
    S.sparks.push({
      px: S.player.px + (Math.random() - 0.5) * 700,
      py: S.player.py + (Math.random() - 0.5) * 420,
      vx: (Math.random() - 0.5) * 60,
      vy: 30 + Math.random() * 60,
      life: 1.6 + Math.random(),
      maxLife: 2.6,
      color: palette[i % palette.length],
      size: 3 + Math.random() * 4,
    });
  }
}

function puffExhaust(racer, dt) {
  if (racer.boostLeft > 0) {
    for (let i = 0; i < 2; i++) {
      S.sparks.push({
        px: racer.px - Math.cos(racer.nose) * 24 + (Math.random() - 0.5) * 8,
        py: racer.py - Math.sin(racer.nose) * 24 + (Math.random() - 0.5) * 8,
        vx: -Math.cos(racer.nose) * 120,
        vy: -Math.sin(racer.nose) * 120,
        life: 0.35,
        maxLife: 0.35,
        color: Math.random() < 0.5 ? '#ffd23e' : '#ff9a3d',
        size: 3 + Math.random() * 3,
      });
    }
    if (racer.human) sound.whoosh();
  } else if (racer.offRoad && Math.abs(racer.vel) > 120 && Math.random() < 0.5) {
    S.sparks.push({
      px: racer.px - Math.cos(racer.nose) * 20,
      py: racer.py - Math.sin(racer.nose) * 20,
      vx: (Math.random() - 0.5) * 40,
      vy: (Math.random() - 0.5) * 40 - 20,
      life: 0.5,
      maxLife: 0.5,
      color: '#c9a06a',
      size: 4 + Math.random() * 4,
    });
  }
}

// One fixed world step: pedals, physics, progress, effects, camera.
function tickWorld(dt, playerPedal) {
  const raceTime = S.clock;
  const circuit = currentCircuit();
  for (const racer of S.field) {
    const wasX = racer.px;
    const wasY = racer.py;
    const wasBoosting = racer.boostLeft > 0;
    if (racer.human) stepRacer(racer, playerPedal, dt, circuit);
    else stepRacer(racer, pilot(racer, circuit, S.field, dt), dt, circuit);
    if (!wasBoosting && racer.boostLeft > 0 && racer.human) sound.whoosh();
    trackProgress(racer, circuit, raceTime);
    puffExhaust(racer, dt);
    // Tyre marks from the rear wheels while sliding.
    if (racer.sliding) {
      S.skids.push({
        x1: wasX - Math.cos(racer.nose) * 18,
        y1: wasY - Math.sin(racer.nose) * 18,
        x2: racer.px - Math.cos(racer.nose) * 18,
        y2: racer.py - Math.sin(racer.nose) * 18,
        alpha: 0.55,
      });
    }
  }
  separate(S.field);
  if (S.skids.length > 500) S.skids.splice(0, S.skids.length - 500);
  for (const m of S.skids) m.alpha *= 1 - dt * 0.05;
  for (const p of S.sparks) {
    p.px += p.vx * dt;
    p.py += p.vy * dt;
    p.life -= dt;
  }
  S.sparks = S.sparks.filter((p) => p.life > 0);
  S.order = runningOrder(S.field);

  // The camera chases the player, eased so it never snaps.
  const k = 1 - Math.exp(-4.5 * dt);
  S.cam.x += (S.player.px - S.cam.x) * k;
  S.cam.y += (S.player.py - S.cam.y) * k;

  // The engine note follows the player's speed.
  if (S.screen === 'racing' || S.screen === 'finished') {
    sound.engine(
      Math.min(1, Math.abs(S.player.vel) / TUNE.top),
      S.player.sliding,
      S.player.boostLeft > 0,
    );
  }
  if (S.player.done && S.screen === 'racing') settleHeat();
}

// What the painter needs for this frame, in one bundle.
function currentView() {
  const p = S.player;
  return {
    screen: S.screen,
    field: S.field,
    player: p,
    order: S.order,
    cam: S.cam,
    skids: S.skids,
    sparks: S.sparks,
    elapsed: p.done ? p.doneAt : S.clock,
    lightsLit: S.lightsLit,
    goFlash: S.goFlash,
    wrongWay: p.wrong > 1.2,
    demoClock: S.demoClock,
    mode: S.mode,
    heat: S.heat,
    circuitDef: CIRCUITS[S.circuitIdx],
    tally: S.tally,
    table: S.table,
  };
}

// ---- boot ----
resetHeat();
S.screen = 'title';

let lastT = performance.now();
let shotDone = false;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  S.demoClock += dt;
  if (S.goFlash > 0) S.goFlash = Math.max(0, S.goFlash - dt * 1.4);

  if (controls.takeMute()) {
    S.silenced = sound.flipMute();
  }

  if (!S.held) {
    if (S.screen === 'title') {
      // Demo race behind the title: everyone self-drives on Ember Peak.
      const circuit = currentCircuit();
      for (const racer of S.field) {
        stepRacer(racer, pilot(racer, circuit, S.field, dt), dt, circuit);
        trackProgress(racer, circuit, S.clock);
      }
      separate(S.field);
      S.order = runningOrder(S.field);
      const k = 1 - Math.exp(-2.2 * dt);
      S.cam.x += (S.player.px - S.cam.x) * k;
      S.cam.y += (S.player.py - S.cam.y) * k;
      const digit = controls.takeDigit();
      if (digit === 1) startHeat(0, 'champ');
      else if (digit === 2) startHeat(0, 'single');
      else if (digit === 3) startHeat(1, 'single');
      else if (digit === 4) startHeat(2, 'single');
      else if (controls.takeStart()) {
        sound.prime();
        startHeat(0, 'champ'); // Space / click: straight into the championship.
      }
    } else if (S.screen === 'countdown') {
      S.lightsT -= dt;
      const lit = Math.max(0, Math.min(3, Math.ceil(COUNTDOWN_SECS - S.lightsT)));
      if (lit > S.lightsLit) {
        S.lightsLit = lit;
        sound.tick();
      }
      if (S.lightsT <= 0) toGreen();
      if (controls.takePause()) {
        S.backTo = 'countdown';
        S.screen = 'paused';
      }
    } else if (S.screen === 'racing') {
      S.clock += dt;
      tickWorld(dt, autoDrive ? pilot(S.player, currentCircuit(), S.field, dt) : controls.sample());
      if (controls.takePause()) {
        S.backTo = 'racing';
        S.screen = 'paused';
        sound.cutEngine();
      }
    } else if (S.screen === 'paused') {
      sound.cutEngine();
      if (controls.takePause()) {
        S.screen = S.backTo;
        sound.prime();
      }
    } else if (S.screen === 'finished') {
      S.clock += dt;
      tickWorld(dt, { gas: 0, brake: 0, turn: 0 });
    } else if (S.screen === 'standings') {
      // Next championship race on Space / click.
      if (controls.takeStart()) {
        S.heat += 1;
        startHeat(S.heat, 'champ');
      }
    } else if (S.screen === 'champion') {
      // Nothing to step; the crown screen waits for R (restart below).
    }

    if (controls.takeRestart() && S.screen !== 'title') {
      sound.prime();
      S.screen = 'title';
      S.mode = 'single';
      S.heat = 0;
      S.circuitIdx = 0;
      resetHeat();
    }
  }

  painter.paint(currentView());
  S.frames += 1;

  // Debug hooks for the play-test driver and the screenshot scenes.
  window.__game = {
    screen: S.screen,
    state: {
      elapsed: S.clock,
      player: {
        lap: S.player.lap,
        speed: S.player.vel,
        totalProgress: S.player.travel,
      },
      position: S.order.indexOf(S.player) + 1,
      lapTimes: [...S.player.lapTimes],
      mode: S.mode,
      raceIndex: S.heat,
      trackIndex: S.circuitIdx,
      points: { ...S.tally },
    },
  };
  if (shotName && !shotDone && S.frames >= 3) {
    shotDone = true;
    window.__shotReady = true;
  }
}

requestAnimationFrame(frame);

// Screenshot scenes (?shot=title|race|duel|finish) set up their state,
// then freeze the world so the frame the camera takes is the staged one.
if (shotName) {
  stageShot(shotName, {
    S,
    circuits,
    currentCircuit,
    resetHeat,
    startHeat,
    toLights,
    toGreen,
    tickWorld,
    snapCam,
  });
}

// ?champ=1: skip the menu in a play-test and start the championship.
if (autoChamp && !shotName) {
  startHeat(0, 'champ');
}
