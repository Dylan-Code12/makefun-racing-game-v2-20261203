// A circuit as the cars, the AI and the painter all see it: a closed
// spline through the waypoints, sampled into a dense centreline. The
// module also owns the lap checkpoints and the boost pads, so any
// circuit definition from config builds the same way and the three
// tracks share one engine.
import { ROAD_W, SAMPLES_PER_SPAN, CHECKPOINTS, PAD_SPOTS } from './config.js';

// One point on a Catmull-Rom span: the same blending weights applied
// to the x values and then to the y values of the four controls.
function splineXY(a, b, c, d, t) {
  const u = t * t;
  const v = u * t;
  const blend = (p0, p1, p2, p3) =>
    0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u + (-p0 + 3 * p1 - 3 * p2 + p3) * v);
  return { px: blend(a[0], b[0], c[0], d[0]), py: blend(a[1], b[1], c[1], d[1]) };
}

export function assembleCircuit(def) {
  const stops = def.stops;
  const count = stops.length;
  const raw = [];
  for (let i = 0; i < count; i++) {
    const a = stops[(i - 1 + count) % count];
    const b = stops[i];
    const c = stops[(i + 1) % count];
    const d = stops[(i + 2) % count];
    for (let k = 0; k < SAMPLES_PER_SPAN; k++) {
      raw.push(splineXY(a, b, c, d, k / SAMPLES_PER_SPAN));
    }
  }

  // Walk the loop once to measure it, then once more to hang a distance,
  // a heading and a bend on every mark.
  const marks = raw.map((p) => ({ px: p.px, py: p.py, heading: 0, bend: 0, along: 0, span: 0 }));
  let loopLen = 0;
  for (let i = 0; i < marks.length; i++) {
    const here = marks[i];
    const next = marks[(i + 1) % marks.length];
    const step = Math.hypot(next.px - here.px, next.py - here.py);
    here.span = step;
    loopLen += step;
  }
  let walked = 0;
  for (let i = 0; i < marks.length; i++) {
    const here = marks[i];
    const next = marks[(i + 1) % marks.length];
    here.along = walked;
    walked += here.span;
    here.heading = Math.atan2(next.py - here.py, next.px - here.px);
  }
  for (let i = 0; i < marks.length; i++) {
    const prev = marks[(i - 1 + marks.length) % marks.length];
    const next = marks[(i + 1) % marks.length];
    let turn = next.heading - prev.heading;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    marks[i].bend = turn / Math.max(1, prev.span + next.span);
  }

  const checks = [];
  for (let k = 0; k < CHECKPOINTS; k++) {
    checks.push(Math.floor((k * marks.length) / CHECKPOINTS));
  }

  const boosters = PAD_SPOTS.map((f) => {
    const at = Math.floor(f * marks.length) % marks.length;
    const m = marks[at];
    return { px: m.px, py: m.py, heading: m.heading, along: m.along, at, w: ROAD_W * 0.72, h: 96 };
  });

  return { def, marks, loopLen, checks, boosters, road: ROAD_W };
}

// Mark index at a distance along the loop (wraps around the start line).
export function markAt(circuit, distance) {
  const d = ((distance % circuit.loopLen) + circuit.loopLen) % circuit.loopLen;
  let lo = 0;
  let hi = circuit.marks.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (circuit.marks[mid].along <= d) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function wrapIndex(i, n) {
  return ((i % n) + n) % n;
}

// Closest centreline mark to (x, y). `hint` is the racer's last mark:
// racers move continuously, so a small window around it is enough, and a
// window never snaps a car onto a different leg of the circuit the way a
// whole-loop sweep can where the road folds back on itself. No hint
// means a coarse sweep first, then a fine pass around the best hit.
export function closestMark(circuit, x, y, hint) {
  const marks = circuit.marks;
  const n = marks.length;
  const sq = (i) => {
    const m = marks[i];
    const dx = m.px - x;
    const dy = m.py - y;
    return dx * dx + dy * dy;
  };
  let best = hint ?? 0;
  let bestD = sq(best);
  const consider = (i) => {
    const j = wrapIndex(i, n);
    const d = sq(j);
    if (d < bestD) {
      bestD = d;
      best = j;
    }
  };
  if (hint !== undefined && hint !== null) {
    for (let o = -48; o <= 48; o++) consider(hint + o);
  } else {
    for (let i = 0; i < n; i += 4) consider(i);
    for (let o = -6; o <= 6; o++) consider(best + o);
  }
  const m = marks[best];
  const dx = x - m.px;
  const dy = y - m.py;
  // Signed sideways gap: positive means left of the driving direction.
  const side = -dx * Math.sin(m.heading) + dy * Math.cos(m.heading);
  return { at: best, side, gap: Math.sqrt(bestD), mark: m };
}

// Corner stretches (for the red/white kerbs): runs where the bend stays
// strong for a while.
export function bendRuns(circuit) {
  const runs = [];
  const n = circuit.marks.length;
  let start = -1;
  for (let i = 0; i < n + 40; i++) {
    const idx = i % n;
    const hard = Math.abs(circuit.marks[idx].bend) > 0.0011;
    if (hard && start === -1) start = i;
    if (!hard && start !== -1) {
      if (i - start > 14) runs.push({ from: start % n, to: (i - 1) % n, len: i - start });
      start = -1;
    }
  }
  return runs;
}
