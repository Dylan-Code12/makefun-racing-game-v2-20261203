// A circuit: a closed Catmull-Rom spline through the control points,
// sampled into a dense centreline the cars, the AI and the renderer all
// share. Also owns the lap gates and the boost pads. Any track definition
// from config.js builds the same way, so the three circuits share one
// engine.
import { TRACK_WIDTH, SAMPLES_PER_SEGMENT, GATES, BOOST_FRACTIONS } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

export function buildTrack(def) {
  const points = def.points;
  const n = points.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k++) {
      raw.push(catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT));
    }
  }

  // Cumulative distance along the loop, then per-sample tangent/curvature.
  const samples = raw.map((p) => ({ x: p.x, y: p.y, angle: 0, curve: 0, dist: 0 }));
  let length = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    a.seg = d;
    length += d;
  }
  let acc = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    a.dist = acc;
    acc += a.seg;
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  for (let i = 0; i < samples.length; i++) {
    const prev = samples[(i - 1 + samples.length) % samples.length];
    const next = samples[(i + 1) % samples.length];
    let da = next.angle - prev.angle;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    samples[i].curve = da / Math.max(1, prev.seg + next.seg);
  }

  const gates = [];
  for (let k = 0; k < GATES; k++) {
    gates.push(Math.floor((k * samples.length) / GATES));
  }

  const pads = BOOST_FRACTIONS.map((f) => {
    const idx = Math.floor(f * samples.length) % samples.length;
    const s = samples[idx];
    return { x: s.x, y: s.y, angle: s.angle, s: s.dist, index: idx, w: TRACK_WIDTH * 0.72, h: 96 };
  });

  return { def, samples, length, gates, pads, width: TRACK_WIDTH };
}

/** Sample index at a distance along the loop (wraps). */
export function sampleAt(track, distance) {
  const d = ((distance % track.length) + track.length) % track.length;
  // Binary search on the monotone dist field.
  let lo = 0;
  let hi = track.samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.samples[mid].dist <= d) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * Nearest centreline sample to (x, y). `hint` is the car's last index: cars
 * move continuously, so a small window around it is enough; a full sweep is
 * the fallback for teleports (grid resets, screenshot scenes).
 */
export function nearestSample(track, x, y, hint) {
  const samples = track.samples;
  const count = samples.length;
  const dist2 = (i) => {
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    return dx * dx + dy * dy;
  };
  let best = hint ?? 0;
  let bestD = dist2(best);
  const consider = (i) => {
    const d = dist2(((i % count) + count) % count);
    if (d < bestD) {
      bestD = d;
      best = ((i % count) + count) % count;
    }
  };
  if (hint !== undefined && hint !== null) {
    // A window around the last index only: cars move continuously, so the
    // true position is always near the hint. Never sweep the whole loop
    // from a hint — where the circuit folds back on itself, a sweep can
    // snap the car onto another leg of the track and skip a lap gate.
    for (let o = -48; o <= 48; o++) consider(hint + o);
  } else {
    for (let i = 0; i < count; i += 4) consider(i);
    for (let o = -6; o <= 6; o++) consider(best + o);
  }
  const s = samples[best];
  // Signed lateral offset: positive = left of the driving direction.
  const dx = x - s.x;
  const dy = y - s.y;
  const lateral = -dx * Math.sin(s.angle) + dy * Math.cos(s.angle);
  return { index: best, lateral, dist: Math.sqrt(bestD), sample: s };
}

/** Corner segments (for red/white kerbs): runs where |curvature| stays high. */
export function cornerRuns(track) {
  const runs = [];
  const n = track.samples.length;
  let start = -1;
  for (let i = 0; i < n + 40; i++) {
    const idx = i % n;
    const hard = Math.abs(track.samples[idx].curve) > 0.0011;
    if (hard && start === -1) start = i;
    if (!hard && start !== -1) {
      if (i - start > 14) runs.push({ from: start % n, to: (i - 1) % n, len: i - start });
      start = -1;
    }
  }
  return runs;
}
