// Ember Peak GP — boot, the screen flow and the game loop.
// Stages: title (menu: championship or one of 3 circuits, a live demo
// race running behind it) -> countdown -> racing -> finished (single
// race) or standings -> next circuit -> champion (championship), plus
// pause. Exposes window.__game for play-testing and window.__shotReady
// for the screenshot scenes in shots.js.
import { RACERS, TRACKS, POINTS, ROUNDS, SEED, LIGHT_SECS, DRIVE } from './config.js';
import { buildCourse } from './track.js';
import { makeCar, resetCar, driveCar, updateRace, unstack, orderOf } from './physics.js';
import { driveAI } from './rivals.js';
import { makeAudio } from './audio.js';
import { makeKeys } from './input.js';
import { buildRenderer } from './render.js';
import { stageScene } from './shots.js';

const query = new URLSearchParams(location.search);
const seed = Number(query.get('seed') || SEED) || SEED;
const shotName = query.get('shot');
// ?auto=1 drives the player's car with the same brain as the rivals:
// a hands-free way to watch (or verify) a whole race.
const auto = query.get('auto') === '1';
// ?champ=1 starts the championship straight away (play-test shortcut).
const champ = query.get('champ') === '1';

const canvas = document.getElementById('game');
const courses = TRACKS.map((spec) => buildCourse(spec));
const renderer = buildRenderer(canvas, seed);
const sound = makeAudio();
const keys = makeKeys(canvas);

// All of the race state in one place.
const G = {
  stage: 'title', // title | countdown | racing | paused | finished | standings | champion
  returnTo: 'racing',
  lightT: LIGHT_SECS,
  lights: 0,
  go: 0,
  time: 0,
  demo: 0,
  cars: [],
  you: null,
  lens: { x: 1300, y: 900, zoom: 0.72 },
  trails: [],
  bits: [],
  order: [],
  frozen: false,
  ticks: 0,
  muted: false,
  // Championship state.
  mode: 'single', // single | champ
  round: 0, // 0..2 within a championship
  courseIdx: 0, // which track this race runs on
  scores: {}, // car call -> championship points
  board: [], // [{call, color, pts, isYou}] sorted by points
  lastPos: 1, // player's running position last frame (for the toast)
  toast: null, // {text, ttl, up} — position-change flash, or null
};

for (const d of RACERS) G.scores[d.call] = 0;

function course() {
  return courses[G.courseIdx];
}

function resetRace() {
  renderer.useCourse(course());
  G.cars = RACERS.map((spec, i) => makeCar(spec, course(), i));
  G.you = G.cars[0];
  G.time = 0;
  G.go = 0;
  G.trails = [];
  G.bits = [];
  G.order = orderOf(G.cars);
  G.lastPos = 1;
  G.toast = null;
  for (const car of G.cars) car.lapStart = 0;
  centreCam();
}

function centreCam() {
  G.lens.x = G.you.x;
  G.lens.y = G.you.y;
}

// Begin a race on circuit `idx` (championship or standalone).
function startRace(courseIdx, mode) {
  G.mode = mode;
  G.courseIdx = courseIdx;
  if (mode === 'champ' && courseIdx === 0) {
    for (const d of RACERS) G.scores[d.call] = 0;
    G.round = 0;
  }
  resetRace();
  G.stage = 'countdown';
  G.lightT = LIGHT_SECS;
  G.lights = 0;
  sound.wake();
}

function showLights() {
  resetRace();
  G.stage = 'countdown';
  G.lightT = LIGHT_SECS;
  G.lights = 0;
  sound.wake();
}

function goGreen() {
  G.stage = 'racing';
  G.go = 1;
  // Space is also the brake: clear any press from the countdown/menu so
  // a stale start flag can never skip the standings screen later.
  keys.useStart();
  sound.blast();
}

function awardPoints() {
  const order = orderOf(G.cars);
  order.forEach((car, i) => {
    G.scores[car.call] = (G.scores[car.call] || 0) + (POINTS[i] || 0);
  });
  G.board = [...G.cars]
    .map((car) => ({
      call: car.call,
      color: car.spec.coat,
      pts: G.scores[car.call] || 0,
      isYou: car.isYou,
    }))
    .sort((a, b) => b.pts - a.pts);
}

function endRace() {
  // Clear stale Space/click presses (braking sets the same flag) so the
  // standings screen waits for a fresh press.
  keys.useStart();
  if (G.mode === 'champ') {
    awardPoints();
    sound.cheer();
    G.stage = G.round >= 2 ? 'champion' : 'standings';
    confetti();
  } else {
    G.stage = 'finished';
    sound.cheer();
    confetti();
  }
}

function confetti() {
  const palette = ['#ffd23e', '#ff2e3d', '#19b8a6', '#ffffff', '#8a5cf6'];
  for (let i = 0; i < 160; i++) {
    G.bits.push({
      x: G.you.x + (Math.random() - 0.5) * 700,
      y: G.you.y + (Math.random() - 0.5) * 420,
      vx: (Math.random() - 0.5) * 60,
      vy: 30 + Math.random() * 60,
      life: 1.6 + Math.random(),
      maxLife: 2.6,
      color: palette[i % palette.length],
      size: 3 + Math.random() * 4,
    });
  }
}

function exhaust(car, dt) {
  if (car.padLeft > 0) {
    for (let i = 0; i < 2; i++) {
      G.bits.push({
        x: car.x - Math.cos(car.angle) * 24 + (Math.random() - 0.5) * 8,
        y: car.y - Math.sin(car.angle) * 24 + (Math.random() - 0.5) * 8,
        vx: -Math.cos(car.angle) * 120,
        vy: -Math.sin(car.angle) * 120,
        life: 0.35,
        maxLife: 0.35,
        color: Math.random() < 0.5 ? '#ffd23e' : '#ff9a3d',
        size: 3 + Math.random() * 3,
      });
    }
    if (car.isYou) sound.swoosh();
  } else if (car.dirt && Math.abs(car.speed) > 120 && Math.random() < 0.5) {
    G.bits.push({
      x: car.x - Math.cos(car.angle) * 20,
      y: car.y - Math.sin(car.angle) * 20,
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
function stepWorld(dt, playerPedal) {
  const raceTime = G.time;
  const loop = course();
  for (const car of G.cars) {
    const wasX = car.x;
    const wasY = car.y;
    const wasBoosting = car.padLeft > 0;
    if (car.isYou) driveCar(car, playerPedal, dt, loop);
    else driveCar(car, driveAI(car, loop, G.cars, dt), dt, loop);
    if (!wasBoosting && car.padLeft > 0 && car.isYou) sound.swoosh();
    updateRace(car, loop, raceTime);
    exhaust(car, dt);
    // Tyre marks from the rear wheels while sliding.
    if (car.drift) {
      G.trails.push({
        x1: wasX - Math.cos(car.angle) * 18,
        y1: wasY - Math.sin(car.angle) * 18,
        x2: car.x - Math.cos(car.angle) * 18,
        y2: car.y - Math.sin(car.angle) * 18,
        alpha: 0.55,
      });
    }
  }
  unstack(G.cars);
  if (G.trails.length > 500) G.trails.splice(0, G.trails.length - 500);
  for (const m of G.trails) m.alpha *= 1 - dt * 0.05;
  for (const p of G.bits) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  G.bits = G.bits.filter((p) => p.life > 0);
  G.order = orderOf(G.cars);

  // Overtake toast: the player's running position changed this step.
  const pos = G.order.indexOf(G.you) + 1;
  if (G.stage === 'racing' && G.lastPos && pos !== G.lastPos) {
    const gained = pos < G.lastPos;
    G.toast = { text: `P${pos} ${gained ? '▲' : '▼'}`, ttl: 1.6, up: gained };
  }
  G.lastPos = pos;
  if (G.toast) {
    G.toast.ttl -= dt;
    if (G.toast.ttl <= 0) G.toast = null;
  }

  // The camera chases the player, eased so it never snaps.
  const k = 1 - Math.exp(-4.5 * dt);
  G.lens.x += (G.you.x - G.lens.x) * k;
  G.lens.y += (G.you.y - G.lens.y) * k;

  // The engine note follows the player's speed.
  if (G.stage === 'racing' || G.stage === 'finished') {
    sound.hum(
      Math.min(1, Math.abs(G.you.speed) / DRIVE.max),
      G.you.drift,
      G.you.padLeft > 0,
    );
  }
  if (G.you.done && G.stage === 'racing') endRace();
}

// What the renderer needs for this frame, in one bundle.
function view() {
  const p = G.you;
  return {
    stage: G.stage,
    cars: G.cars,
    you: p,
    order: G.order,
    lens: G.lens,
    trails: G.trails,
    bits: G.bits,
    time: p.done ? p.doneAt : G.time,
    lights: G.lights,
    go: G.go,
    wrongWay: p.wrong > 1.2,
    demo: G.demo,
    mode: G.mode,
    round: G.round,
    courseDef: TRACKS[G.courseIdx],
    scores: G.scores,
    board: G.board,
    toast: G.toast,
  };
}

// ---- boot ----
resetRace();
G.stage = 'title';

let lastTick = performance.now();
let shotTaken = false;

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastTick) / 1000);
  lastTick = now;
  G.demo += dt;
  if (G.go > 0) G.go = Math.max(0, G.go - dt * 1.4);

  if (keys.useMute()) {
    G.muted = sound.toggleMute();
  }

  if (!G.frozen) {
    if (G.stage === 'title') {
      // Demo race behind the title: everyone self-drives on Ember Peak.
      const loopCourse = course();
      for (const car of G.cars) {
        driveCar(car, driveAI(car, loopCourse, G.cars, dt), dt, loopCourse);
        updateRace(car, loopCourse, G.time);
      }
      unstack(G.cars);
      G.order = orderOf(G.cars);
      const k = 1 - Math.exp(-2.2 * dt);
      G.lens.x += (G.you.x - G.lens.x) * k;
      G.lens.y += (G.you.y - G.lens.y) * k;
      const digit = keys.useDigit();
      if (digit === 1) startRace(0, 'champ');
      else if (digit === 2) startRace(0, 'single');
      else if (digit === 3) startRace(1, 'single');
      else if (digit === 4) startRace(2, 'single');
      else if (keys.useStart()) {
        sound.wake();
        startRace(0, 'champ'); // Space / click: straight into the championship.
      }
    } else if (G.stage === 'countdown') {
      G.lightT -= dt;
      const lit = Math.max(0, Math.min(3, Math.ceil(LIGHT_SECS - G.lightT)));
      if (lit > G.lights) {
        G.lights = lit;
        sound.beep();
      }
      if (G.lightT <= 0) goGreen();
      if (keys.usePause()) {
        G.returnTo = 'countdown';
        G.stage = 'paused';
      }
    } else if (G.stage === 'racing') {
      G.time += dt;
      stepWorld(dt, auto ? driveAI(G.you, course(), G.cars, dt) : keys.read());
      if (keys.usePause()) {
        G.returnTo = 'racing';
        G.stage = 'paused';
        sound.hush();
      }
    } else if (G.stage === 'paused') {
      sound.hush();
      if (keys.usePause()) {
        G.stage = G.returnTo;
        sound.wake();
      }
    } else if (G.stage === 'finished') {
      G.time += dt;
      stepWorld(dt, { go: 0, stop: 0, steer: 0 });
    } else if (G.stage === 'standings') {
      // Next championship race on Space / click.
      if (keys.useStart()) {
        G.round += 1;
        startRace(G.round, 'champ');
      }
    } else if (G.stage === 'champion') {
      // Nothing to step; the crown screen waits for R (restart below).
    }

    if (keys.useRestart() && G.stage !== 'title') {
      sound.wake();
      G.stage = 'title';
      G.mode = 'single';
      G.round = 0;
      G.courseIdx = 0;
      resetRace();
    }
  }

  renderer.draw(view());
  G.ticks += 1;

  // Debug hooks for the play-test driver and the screenshot scenes.
  window.__game = {
    screen: G.stage,
    state: {
      elapsed: G.time,
      player: {
        lap: G.you.lap,
        speed: G.you.speed,
        totalProgress: G.you.run,
      },
      position: G.order.indexOf(G.you) + 1,
      lapTimes: [...G.you.laps],
      mode: G.mode,
      raceIndex: G.round,
      trackIndex: G.courseIdx,
      points: { ...G.scores },
      toast: G.toast ? G.toast.text : null,
      padLeft: G.you.padLeft,
    },
  };
  if (shotName && !shotTaken && G.ticks >= 3) {
    shotTaken = true;
    window.__shotReady = true;
  }
}

requestAnimationFrame(loop);

// Screenshot scenes (?shot=title|race|duel|finish) set up their state,
// then freeze the world so the frame the camera takes is the staged one.
if (shotName) {
  stageScene(shotName, {
    G,
    circuits: courses,
    course,
    resetRace,
    startRace,
    showLights,
    goGreen,
    stepWorld,
    centreCam,
  });
}

// ?champ=1: skip the menu in a play-test and start the championship.
if (champ && !shotName) {
  startRace(0, 'champ');
}
