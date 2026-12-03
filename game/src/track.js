// A circuit as the cars, the AI and the painter all see it: a closed
// spline through the waypoints, sampled into a dense centreline. The
// module also owns the lap gates and the boost pads, so any circuit
// definition from config builds the same way and the three tracks share
// one engine.
import { LANE_W, PER_SPAN, GATES, PAD_AT } from './config.js';

// One point on a Catmull-Rom span: the same blending weights applied
// to the x values and then to the y values of the four controls.
function mixPoint(p, q, r, s, u) {
  const u2 = u * u;
  const u3 = u2 * u;
  const mix = (v0, v1, v2, v3) =>
    0.5 * (2 * v1 + (-v0 + v2) * u + (2 * v0 - 5 * v1 + 4 * v2 - v3) * u2 + (-v0 + 3 * v1 - 3 * v2 + v3) * u3);
  return { x: mix(p.x, q.x, r.x, s.x), y: mix(p.y, q.y, r.y, s.y) };
}

export function buildCourse(spec) {
  const stops = spec.points;
  const total = stops.length;
  const pts = [];
  for (let i = 0; i < total; i++) {
    const p = stops[(i - 1 + total) % total];
    const q = stops[i];
    const r = stops[(i + 1) % total];
    const s = stops[(i + 2) % total];
    for (let k = 0; k < PER_SPAN; k++) {
      pts.push(mixPoint(p, q, r, s, k / PER_SPAN));
    }
  }

  // Walk the loop once to measure it, then once more to hang a distance,
  // a heading and a bend on every dot.
  const dots = pts.map((pt) => ({ x: pt.x, y: pt.y, dir: 0, curve: 0, dist: 0, step: 0 }));
  let len = 0;
  for (let i = 0; i < dots.length; i++) {
    const here = dots[i];
    const next = dots[(i + 1) % dots.length];
    const gap = Math.hypot(next.x - here.x, next.y - here.y);
    here.step = gap;
    len += gap;
  }
  let walked = 0;
  for (let i = 0; i < dots.length; i++) {
    const here = dots[i];
    const next = dots[(i + 1) % dots.length];
    here.dist = walked;
    walked += here.step;
    here.dir = Math.atan2(next.y - here.y, next.x - here.x);
  }
  for (let i = 0; i < dots.length; i++) {
    const prev = dots[(i - 1 + dots.length) % dots.length];
    const next = dots[(i + 1) % dots.length];
    let turn = next.dir - prev.dir;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    dots[i].curve = turn / Math.max(1, prev.step + next.step);
  }

  const gates = [];
  for (let k = 0; k < GATES; k++) {
    gates.push(Math.floor((k * dots.length) / GATES));
  }

  const pads = PAD_AT.map((f) => {
    const idx = Math.floor(f * dots.length) % dots.length;
    const d = dots[idx];
    return { x: d.x, y: d.y, dir: d.dir, dist: d.dist, idx, wide: LANE_W * 0.72, long: 96 };
  });

  return { spec, dots, len, gates, pads, laneW: LANE_W };
}

// Dot index at a distance along the loop (wraps around the start line).
export function dotAt(course, distance) {
  const d = ((distance % course.len) + course.len) % course.len;
  let lo = 0;
  let hi = course.dots.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (course.dots[mid].dist <= d) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function wrap(i, n) {
  return ((i % n) + n) % n;
}

// Closest centreline dot to (x, y). `hint` is the racer's last dot:
// racers move continuously, so a small window around it is enough, and a
// window never snaps a car onto a different leg of the circuit the way a
// whole-loop sweep can where the road folds back on itself. No hint
// means a coarse sweep first, then a fine pass around the best hit.
export function nearestDot(course, x, y, hint) {
  const dots = course.dots;
  const n = dots.length;
  const sq = (i) => {
    const d = dots[i];
    const dx = d.x - x;
    const dy = d.y - y;
    return dx * dx + dy * dy;
  };
  let best = hint ?? 0;
  let bestD = sq(best);
  const consider = (i) => {
    const j = wrap(i, n);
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
  const d = dots[best];
  const dx = x - d.x;
  const dy = y - d.y;
  // Signed sideways gap: positive means left of the driving direction.
  const side = -dx * Math.sin(d.dir) + dy * Math.cos(d.dir);
  return { idx: best, side, gap: Math.sqrt(bestD), dot: d };
}

// Corner stretches (for the red/white kerbs): runs where the bend stays
// strong for a while.
export function cornerRuns(course) {
  const runs = [];
  const n = course.dots.length;
  let start = -1;
  for (let i = 0; i < n + 40; i++) {
    const idx = i % n;
    const hard = Math.abs(course.dots[idx].curve) > 0.0011;
    if (hard && start === -1) start = i;
    if (!hard && start !== -1) {
      if (i - start > 14) runs.push({ start: start % n, end: (i - 1) % n, count: i - start });
      start = -1;
    }
  }
  return runs;
}
