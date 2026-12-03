// All drawing: the night circuits, the cars, sparks and every HUD
// element. One canvas, north-up camera, no rotation — the track itself
// is the landmark the player reads. The night theme is deliberate:
// dark basalt ground, a glowing track edge and neon-bright cars, so a
// single screenshot reads at thumbnail size.
import { WORLD, HALF_LANE, ROUNDS, GATES, TRACKS, DRIVE } from './config.js';
import { cornerRuns, nearestDot } from './track.js';
import { seedRng, pick } from './random.js';

// Type.
const TITLE_FONT = 'Arial Black, Arial, sans-serif';
const TEXT_FONT = 'Arial, sans-serif';

// Colours that appear as literals, named once here so the drawing code
// below reads as intent instead of hex soup.
const INK = {
  amber: '#ffd23e',
  paper: '#ffffff',
  soot: '#141414',
  card: 'rgba(10,8,16,0.78)',
  cardLine: 'rgba(255,255,255,0.18)',
  dim: 'rgba(255,255,255,0.55)',
  mid: 'rgba(255,255,255,0.75)',
  soft: 'rgba(255,255,255,0.85)',
  faint: 'rgba(255,255,255,0.7)',
  ghost: 'rgba(255,255,255,0.6)',
  tarmac: '#262633',
  tarmacIn: '#2f2f42',
  verge: '#0c0a12',
  kerb: '#f4f1e6',
  sand: '#c9a06a',
  ember: '#ff9a3d',
  alarm: '#ff5a3c',
  red: '#ff2e3d',
  haze: 'rgba(255,255,255,0.22)',
  rule: 'rgba(255,255,255,0.12)',
  rail: 'rgba(255,255,255,0.25)',
};

function softRect(pen, x, y, w, h, r) {
  pen.beginPath();
  pen.moveTo(x + r, y);
  pen.arcTo(x + w, y, x + w, y + h, r);
  pen.arcTo(x + w, y + h, x, y + h, r);
  pen.arcTo(x, y + h, x, y, r);
  pen.arcTo(x, y, x + w, y, r);
  pen.closePath();
}

export function buildRenderer(canvas, seed) {
  const pen = canvas.getContext('2d');
  const CW = canvas.width;
  const CH = canvas.height;
  const rand = seedRng(seed);

  let course = null;
  let look = null;
  let line = null;
  let corners = [];
  let walls = [];
  let trees = [];
  let rocks = [];
  let lava = [];
  let pools = [];
  let boxes = [];
  let peak = null;
  const map = { x: CW - 216, y: 16, w: 200, h: 138 };
  let mapPts = [];
  let ground = null;

  // Small helpers so the drawing calls below stay short.
  function write(str, x, y, font, color, align = 'left') {
    pen.font = font;
    pen.fillStyle = color;
    pen.textAlign = align;
    pen.fillText(str, x, y);
  }
  function card(x, y, w, h) {
    pen.fillStyle = INK.card;
    softRect(pen, x, y, w, h, 10);
    pen.fill();
    pen.strokeStyle = INK.cardLine;
    pen.lineWidth = 1;
    pen.stroke();
  }

  // The ground is pre-rendered once per circuit onto a half-size canvas
  // (1300x900) and stretched over the world when drawn.
  function bakeGround() {
    ground = document.createElement('canvas');
    ground.width = 1300;
    ground.height = 900;
    const g = ground.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 900);
    grad.addColorStop(0, look.groundA);
    grad.addColorStop(1, look.groundB);
    g.fillStyle = grad;
    g.fillRect(0, 0, 1300, 900);
    // Faint stars / embers drifting over the ground.
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(255,255,255,${0.05 + rand() * 0.12})`;
      g.fillRect(rand() * 1300, rand() * 900, 2, 2);
    }
    // Soft dark blotches so the ground is not one flat colour, plus the
    // glowing pools of whichever scene this circuit uses.
    const blotch = (tints, count) => {
      for (let i = 0; i < count; i++) {
        const x = rand() * 1300;
        const y = rand() * 900;
        const r = 30 + rand() * 110;
        const rg = g.createRadialGradient(x, y, 0, x, y, r);
        const tint = pick(rand, tints);
        rg.addColorStop(0, tint + 'cc');
        rg.addColorStop(1, tint + '00');
        g.fillStyle = rg;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
    };
    if (look.mood === 'volcano') {
      for (const p of lava) {
        const rg = g.createRadialGradient(p.x / 2, p.y / 2, 0, p.x / 2, p.y / 2, p.r / 2);
        rg.addColorStop(0, 'rgba(255,110,20,0.85)');
        rg.addColorStop(0.55, 'rgba(255,70,10,0.4)');
        rg.addColorStop(1, 'rgba(255,70,10,0)');
        g.fillStyle = rg;
        g.beginPath();
        g.arc(p.x / 2, p.y / 2, p.r / 2, 0, Math.PI * 2);
        g.fill();
      }
      blotch(['#2a1a20', '#331a24', '#1e1420'], 26);
    } else if (look.mood === 'lagoon') {
      for (const p of pools) {
        const rg = g.createRadialGradient(p.x / 2, p.y / 2, 0, p.x / 2, p.y / 2, p.r / 2);
        rg.addColorStop(0, 'rgba(34,211,238,0.5)');
        rg.addColorStop(0.7, 'rgba(14,116,144,0.35)');
        rg.addColorStop(1, 'rgba(14,116,144,0)');
        g.fillStyle = rg;
        g.beginPath();
        g.arc(p.x / 2, p.y / 2, p.r / 2, 0, Math.PI * 2);
        g.fill();
      }
      blotch(['#0d2a33', '#123a44', '#0a1a22'], 30);
    } else {
      // Docks: dark ground with a few neon strip lights.
      blotch(['#1e1433', '#251a3d', '#120e20'], 22);
    }
  }

  // Switch the renderer to a new circuit (the championship moves on).
  function useCourse(next) {
    course = next;
    look = next.spec;
    line = new Path2D();
    course.dots.forEach((d, i) => {
      if (i === 0) line.moveTo(d.x, d.y);
      else line.lineTo(d.x, d.y);
    });
    line.closePath();
    corners = cornerRuns(course);

    // Scenery, placed once with the seeded RNG, clear of the road.
    trees = [];
    rocks = [];
    lava = [];
    pools = [];
    boxes = [];
    peak = null;
    const clearOf = (x, y, margin) => nearestDot(course, x, y, null).gap > HALF_LANE + margin;
    for (let i = 0; i < 110; i++) {
      const x = 60 + rand() * 2480;
      const y = 60 + rand() * 1680;
      if (!clearOf(x, y, 55)) continue;
      if (rand() < 0.62) trees.push({ x, y, r: 13 + rand() * 13 });
      else rocks.push({ x, y, r: 5 + rand() * 10 });
    }
    walls = corners.slice(0, 10).map((run) => {
      const d = course.dots[Math.floor(run.start + run.count / 2) % course.dots.length];
      const side = rand() < 0.5 ? 1 : -1;
      return {
        x: d.x - Math.sin(d.dir) * side * (HALF_LANE + 42),
        y: d.y + Math.cos(d.dir) * side * (HALF_LANE + 42),
        dir: d.dir,
      };
    });
    if (look.mood === 'volcano') {
      for (let i = 0; i < 6; i++) {
        const x = 200 + rand() * 2200;
        const y = 200 + rand() * 1400;
        if (!clearOf(x, y, 190)) continue;
        lava.push({ x, y, r: 90 + rand() * 130 });
      }
      // The volcano itself: infield centre of the loop, if it is clear.
      let cx = 0;
      let cy = 0;
      for (const p of look.points) {
        cx += p.x;
        cy += p.y;
      }
      cx /= look.points.length;
      cy /= look.points.length;
      if (clearOf(cx, cy, 330)) peak = { x: cx, y: cy, r: 250 };
    } else if (look.mood === 'lagoon') {
      for (let i = 0; i < 7; i++) {
        const x = 200 + rand() * 2200;
        const y = 200 + rand() * 1400;
        if (!clearOf(x, y, 180)) continue;
        pools.push({ x, y, r: 110 + rand() * 150 });
      }
    } else {
      for (let i = 0; i < 26; i++) {
        const x = 120 + rand() * 2360;
        const y = 120 + rand() * 1560;
        if (!clearOf(x, y, 90)) continue;
        boxes.push({
          x,
          y,
          w: 46 + rand() * 30,
          h: 22 + rand() * 10,
          color: pick(rand, ['#c2410c', '#0e7490', '#a21caf', '#166534', '#b45309']),
          angle: (Math.floor(rand() * 4) * Math.PI) / 2,
        });
      }
    }

    mapPts = course.dots
      .filter((_, i) => i % 3 === 0)
      .map((d) => ({
        x: map.x + 8 + (d.x / WORLD.wide) * (map.w - 16),
        y: map.y + 8 + (d.y / WORLD.tall) * (map.h - 16),
      }));
    bakeGround();
  }

  // Vignette: darkened frame edges, pre-rendered once.
  const dusk = document.createElement('canvas');
  dusk.width = CW;
  dusk.height = CH;
  {
    const v = dusk.getContext('2d');
    const rg = v.createRadialGradient(CW / 2, CH / 2, CH * 0.42, CW / 2, CH / 2, CH * 0.95);
    rg.addColorStop(0, 'rgba(0,0,0,0)');
    rg.addColorStop(1, 'rgba(0,0,0,0.42)');
    v.fillStyle = rg;
    v.fillRect(0, 0, CW, CH);
  }

  function drawGround() {
    pen.drawImage(ground, 0, 0, WORLD.wide, WORLD.tall);
  }

  function drawRoad() {
    pen.lineJoin = 'round';
    pen.lineCap = 'round';
    // Neon glow under the asphalt.
    pen.strokeStyle = look.glow;
    pen.globalAlpha = 0.4;
    pen.lineWidth = HALF_LANE * 2 + 26;
    pen.stroke(line);
    pen.globalAlpha = 1;
    // Shoulder, asphalt, inner lane.
    const layers = [
      [INK.verge, HALF_LANE * 2 + 12],
      [INK.tarmac, HALF_LANE * 2],
      [INK.tarmacIn, HALF_LANE * 2 - 22],
    ];
    for (const [color, width] of layers) {
      pen.strokeStyle = color;
      pen.lineWidth = width;
      pen.stroke(line);
    }
    // Centre dashes in the circuit's accent colour.
    pen.setLineDash([30, 34]);
    pen.strokeStyle = look.accent;
    pen.globalAlpha = 0.55;
    pen.lineWidth = 3;
    pen.stroke(line);
    pen.setLineDash([]);
    pen.globalAlpha = 1;
    // Neon edge lines.
    pen.strokeStyle = look.accent;
    pen.globalAlpha = 0.85;
    pen.lineWidth = 3;
    pen.stroke(line);
    pen.globalAlpha = 1;

    // Accent/white kerbs on the corners.
    for (const run of corners) {
      for (let k = 0; k < run.count; k += 5) {
        const idx = (run.start + k) % course.dots.length;
        const d = course.dots[idx];
        const useAccent = Math.floor(k / 5) % 2 === 0;
        pen.fillStyle = useAccent ? look.accent : INK.kerb;
        for (const side of [-1, 1]) {
          const ex = d.x - Math.sin(d.dir) * side * (HALF_LANE - 2);
          const ey = d.y + Math.cos(d.dir) * side * (HALF_LANE - 2);
          pen.save();
          pen.translate(ex, ey);
          pen.rotate(d.dir);
          pen.fillRect(-7, -7, 14, 14);
          pen.restore();
        }
      }
    }

    // Chequered start/finish line.
    const d0 = course.dots[0];
    pen.save();
    pen.translate(d0.x, d0.y);
    pen.rotate(d0.dir);
    const cell = (HALF_LANE * 2) / 8;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 8; c++) {
        pen.fillStyle = (r + c) % 2 === 0 ? INK.soot : INK.paper;
        pen.fillRect(-9 + r * 9, -HALF_LANE + c * cell, 9, cell);
      }
    }
    pen.restore();

    // Gold chevron boost pads.
    for (const pad of course.pads) {
      pen.save();
      pen.translate(pad.x, pad.y);
      pen.rotate(pad.dir);
      pen.fillStyle = 'rgba(255,210,62,0.92)';
      for (let i = -1; i <= 1; i++) {
        const cx = i * 26;
        pen.beginPath();
        pen.moveTo(cx - 16, -HALF_LANE * 0.62);
        pen.lineTo(cx + 2, 0);
        pen.lineTo(cx - 16, HALF_LANE * 0.62);
        pen.lineTo(cx - 2, HALF_LANE * 0.62);
        pen.lineTo(cx + 16, 0);
        pen.lineTo(cx - 2, -HALF_LANE * 0.62);
        pen.closePath();
        pen.fill();
      }
      pen.restore();
    }
  }

  function drawScene(time) {
    // Tyre stacks guarding the corners.
    for (const t of walls) {
      pen.save();
      pen.translate(t.x, t.y);
      pen.rotate(t.dir);
      for (let i = -1; i <= 1; i++) {
        pen.fillStyle = '#15151d';
        pen.beginPath();
        pen.arc(i * 15, 0, 10, 0, Math.PI * 2);
        pen.fill();
        pen.fillStyle = '#3a3e48';
        pen.beginPath();
        pen.arc(i * 15, 0, 4.5, 0, Math.PI * 2);
        pen.fill();
      }
      pen.restore();
    }
    // Rocks.
    pen.fillStyle = '#241d28';
    for (const r of rocks) {
      pen.beginPath();
      pen.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      pen.fill();
    }
    // Shipping containers on the docks.
    for (const c of boxes) {
      pen.save();
      pen.translate(c.x, c.y);
      pen.rotate(c.angle);
      pen.fillStyle = c.color;
      pen.globalAlpha = 0.9;
      pen.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      pen.globalAlpha = 1;
      pen.strokeStyle = 'rgba(255,255,255,0.25)';
      pen.lineWidth = 1;
      pen.strokeRect(-c.w / 2, -c.h / 2, c.w, c.h);
      pen.restore();
    }
    // The volcano: dark cone, glowing crater, lava glow that breathes.
    if (peak) {
      const pulse = 0.75 + 0.25 * Math.sin(time * 1.6);
      const rg = pen.createRadialGradient(peak.x, peak.y, 0, peak.x, peak.y, peak.r);
      rg.addColorStop(0, `rgba(255,90,20,${0.5 * pulse})`);
      rg.addColorStop(0.5, 'rgba(120,30,10,0.55)');
      rg.addColorStop(1, 'rgba(20,10,14,0)');
      pen.fillStyle = rg;
      pen.beginPath();
      pen.arc(peak.x, peak.y, peak.r, 0, Math.PI * 2);
      pen.fill();
      pen.fillStyle = '#2b1a20';
      pen.beginPath();
      pen.arc(peak.x, peak.y, peak.r * 0.62, 0, Math.PI * 2);
      pen.fill();
      pen.fillStyle = `rgba(255,${Math.round(90 + 60 * pulse)},20,0.95)`;
      pen.beginPath();
      pen.arc(peak.x, peak.y, peak.r * 0.22, 0, Math.PI * 2);
      pen.fill();
      pen.fillStyle = INK.amber;
      pen.beginPath();
      pen.arc(peak.x, peak.y, peak.r * 0.1, 0, Math.PI * 2);
      pen.fill();
    }
    // Night pines with a rim of accent light.
    for (const t of trees) {
      pen.fillStyle = 'rgba(0,0,0,0.35)';
      pen.beginPath();
      pen.ellipse(t.x + 5, t.y + 6, t.r, t.r * 0.7, 0, 0, Math.PI * 2);
      pen.fill();
      pen.fillStyle = '#0f2a18';
      pen.beginPath();
      pen.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      pen.fill();
      pen.fillStyle = 'rgba(255,255,255,0.08)';
      pen.beginPath();
      pen.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.55, 0, Math.PI * 2);
      pen.fill();
      pen.fillStyle = look.accent;
      pen.globalAlpha = 0.5;
      pen.beginPath();
      pen.arc(t.x + t.r * 0.45, t.y + t.r * 0.4, 2.5, 0, Math.PI * 2);
      pen.fill();
      pen.globalAlpha = 1;
    }
    // Grandstand beside the start straight.
    const d0 = course.dots[0];
    const gx = d0.x - Math.sin(d0.dir) * (HALF_LANE + 74);
    const gy = d0.y + Math.cos(d0.dir) * (HALF_LANE + 74);
    pen.save();
    pen.translate(gx, gy);
    pen.rotate(d0.dir);
    pen.fillStyle = '#17141f';
    pen.fillRect(-110, -26, 220, 52);
    pen.fillStyle = look.accent;
    pen.fillRect(-110, -26, 220, 10);
    pen.textBaseline = 'middle';
    write(look.name, 0, 8, `bold 15px ${TEXT_FONT}`, INK.paper, 'center');
    pen.textBaseline = 'alphabetic';
    pen.restore();
  }

  function drawTrails(marks) {
    pen.strokeStyle = 'rgba(0,0,0,0.5)';
    pen.lineWidth = 5;
    pen.lineCap = 'round';
    for (const m of marks) {
      pen.globalAlpha = Math.max(0, m.alpha);
      pen.beginPath();
      pen.moveTo(m.x1, m.y1);
      pen.lineTo(m.x2, m.y2);
      pen.stroke();
    }
    pen.globalAlpha = 1;
  }

  function drawCar(car) {
    const len = 46;
    const wid = 26;
    pen.save();
    pen.translate(car.x, car.y);
    pen.rotate(car.angle);
    // Neon underglow.
    const glow = pen.createRadialGradient(0, 0, 4, 0, 0, 34);
    glow.addColorStop(0, car.spec.coat + '66');
    glow.addColorStop(1, car.spec.coat + '00');
    pen.fillStyle = glow;
    pen.beginPath();
    pen.arc(0, 0, 34, 0, Math.PI * 2);
    pen.fill();
    // Shadow.
    pen.fillStyle = 'rgba(0,0,0,0.4)';
    softRect(pen, -len / 2 + 3, -wid / 2 + 4, len, wid, 9);
    pen.fill();
    // Body with a tapered nose.
    pen.fillStyle = car.spec.trim;
    softRect(pen, -len / 2, -wid / 2, len, wid, 9);
    pen.fill();
    pen.fillStyle = car.spec.coat;
    pen.beginPath();
    pen.moveTo(-len / 2 + 2, -wid / 2 + 2);
    pen.lineTo(len / 2 - 9, -wid / 2 + 2);
    pen.lineTo(len / 2, 0);
    pen.lineTo(len / 2 - 9, wid / 2 - 2);
    pen.lineTo(-len / 2 + 2, wid / 2 - 2);
    pen.closePath();
    pen.fill();
    // Centre stripe.
    pen.fillStyle = car.spec.band;
    pen.fillRect(-len / 2 + 4, -3, len - 16, 6);
    // Cockpit + windshield.
    pen.fillStyle = '#101018';
    softRect(pen, -7, -9, 14, 18, 5);
    pen.fill();
    pen.fillStyle = 'rgba(180,220,255,0.9)';
    pen.fillRect(4, -8, 6, 16);
    // Rear wing.
    pen.fillStyle = car.spec.trim;
    pen.fillRect(-len / 2 - 1, -wid / 2 - 2, 5, wid + 4);
    // Boost flame + speed streaks.
    if (car.padLeft > 0) {
      pen.fillStyle = INK.amber;
      pen.beginPath();
      pen.moveTo(-len / 2 - 2, -7);
      pen.lineTo(-len / 2 - 18 - Math.random() * 12, 0);
      pen.lineTo(-len / 2 - 2, 7);
      pen.closePath();
      pen.fill();
      pen.strokeStyle = 'rgba(255,210,62,0.7)';
      pen.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const yy = -14 + i * 14;
        pen.beginPath();
        pen.moveTo(-len / 2 - 6, yy);
        pen.lineTo(-len / 2 - 34 - Math.random() * 14, yy);
        pen.stroke();
      }
    }
    pen.restore();
    // Player marker.
    if (car.isYou) {
      pen.fillStyle = INK.paper;
      pen.strokeStyle = 'rgba(0,0,0,0.5)';
      pen.lineWidth = 2;
      pen.beginPath();
      pen.moveTo(car.x, car.y - 34);
      pen.lineTo(car.x - 8, car.y - 48);
      pen.lineTo(car.x + 8, car.y - 48);
      pen.closePath();
      pen.fill();
      pen.stroke();
    }
  }

  function drawBits(bits) {
    for (const p of bits) {
      pen.globalAlpha = Math.max(0, p.life / p.maxLife);
      pen.fillStyle = p.color;
      pen.beginPath();
      pen.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      pen.fill();
    }
    pen.globalAlpha = 1;
  }

  function drawHud(view) {
    const p = view.you;
    const pos = view.order.indexOf(p) + 1;
    const lap = Math.min(p.lap, ROUNDS);
    pen.textBaseline = 'alphabetic';

    // Top-left: position + lap + championship points.
    card(16, 14, 244, view.mode === 'champ' ? 118 : 96);
    write(`P${pos}`, 32, 52, `32px ${TITLE_FONT}`, INK.amber);
    write(`LAP ${lap}/${ROUNDS}`, 100, 52, `26px ${TITLE_FONT}`, INK.paper);
    write(p.done ? 'FINISHED' : `GATE ${Math.min(p.gate, GATES)}/${GATES}`, 32, 86, `15px ${TEXT_FONT}`, INK.soft);
    write(
      p.dirt && !p.done ? 'OFF TRACK — SLOW' : look.name,
      128,
      86,
      `15px ${TEXT_FONT}`,
      p.dirt && !p.done ? INK.ember : INK.dim,
    );
    if (view.mode === 'champ') {
      write(`CHAMPIONSHIP PTS ${view.scores.YOU}  ·  RACE ${view.round + 1}/3`, 32, 110, `15px ${TEXT_FONT}`, INK.amber);
    }

    // Top-centre: race clock + lap times.
    card(CW / 2 - 150, 14, 300, 96);
    write(clockText(view.time), CW / 2, 50, `26px ${TITLE_FONT}`, INK.paper, 'center');
    write(
      `LAST ${p.last ? clockText(p.last) : '--:--.---'}   BEST ${p.best ? clockText(p.best) : '--:--.---'}`,
      CW / 2,
      82,
      `14px ${TEXT_FONT}`,
      INK.soft,
      'center',
    );

    // Overtake toast: a position change flashes under the clock.
    if (view.toast) {
      pen.globalAlpha = Math.min(1, view.toast.ttl);
      write(view.toast.text, CW / 2, 140, `28px ${TITLE_FONT}`, view.toast.up ? INK.amber : INK.alarm, 'center');
      pen.globalAlpha = 1;
    }

    // Minimap, top-right, with every car as a dot.
    card(map.x, map.y, map.w, map.h);
    pen.strokeStyle = look.accent;
    pen.globalAlpha = 0.9;
    pen.lineWidth = 3;
    pen.lineJoin = 'round';
    pen.beginPath();
    mapPts.forEach((pt, i) => {
      if (i === 0) pen.moveTo(pt.x, pt.y);
      else pen.lineTo(pt.x, pt.y);
    });
    pen.closePath();
    pen.stroke();
    pen.globalAlpha = 1;
    for (const car of view.cars) {
      const mx = map.x + 8 + (car.x / WORLD.wide) * (map.w - 16);
      const my = map.y + 8 + (car.y / WORLD.tall) * (map.h - 16);
      pen.fillStyle = car.spec.coat;
      pen.beginPath();
      pen.arc(mx, my, car.isYou ? 6 : 4.5, 0, Math.PI * 2);
      pen.fill();
      if (car.isYou) {
        pen.strokeStyle = INK.paper;
        pen.lineWidth = 2;
        pen.stroke();
      }
    }

    // Bottom-left: speedometer, with a boost meter under it.
    card(16, CH - 120, 216, 104);
    write(String(Math.round(Math.abs(p.speed) * DRIVE.kmhPer)), 32, CH - 52, `48px ${TITLE_FONT}`, p.padLeft > 0 ? INK.amber : INK.paper);
    write('km/h', 140, CH - 52, `15px ${TEXT_FONT}`, INK.mid);
    write(p.padLeft > 0 ? 'BOOST!' : 'SPEED', 32, CH - 32, `15px ${TEXT_FONT}`, p.padLeft > 0 ? INK.amber : INK.dim);
    pen.fillStyle = INK.rail;
    softRect(pen, 32, CH - 24, 184, 6, 3);
    pen.fill();
    if (p.padLeft > 0) {
      pen.fillStyle = INK.amber;
      softRect(pen, 32, CH - 24, 184 * Math.min(1, p.padLeft / DRIVE.padTime), 6, 3);
      pen.fill();
    }

    // Bottom-centre: lap progress bar with a tick per car.
    const bw = 420;
    const bx = CW / 2 - bw / 2;
    const by = CH - 44;
    card(bx - 12, by - 18, bw + 24, 52);
    pen.fillStyle = INK.rail;
    softRect(pen, bx, by, bw, 10, 5);
    pen.fill();
    for (const car of view.cars) {
      const frac = Math.max(0, Math.min(1, car.run / (course.len * ROUNDS)));
      const cx = bx + frac * bw;
      pen.fillStyle = car.spec.coat;
      pen.beginPath();
      pen.arc(cx, by + 5, car.isYou ? 7 : 5, 0, Math.PI * 2);
      pen.fill();
      if (car.isYou) {
        pen.strokeStyle = INK.paper;
        pen.lineWidth = 2;
        pen.stroke();
      }
    }
    write('RACE PROGRESS', CW / 2, by + 26, `13px ${TEXT_FONT}`, INK.soft, 'center');

    // Bottom-right: controls reminder.
    write('Arrows / WASD drive · Space brake · P pause · M mute', CW - 16, CH - 18, `13px ${TEXT_FONT}`, INK.mid, 'right');

    // Centre messages.
    if (view.stage === 'countdown') {
      const lit = view.lights;
      for (let i = 0; i < 3; i++) {
        const cx = CW / 2 - 66 + i * 66;
        const cy = 190;
        pen.fillStyle = INK.card;
        pen.beginPath();
        pen.arc(cx, cy, 26, 0, Math.PI * 2);
        pen.fill();
        pen.fillStyle = i < lit ? INK.red : INK.haze;
        pen.beginPath();
        pen.arc(cx, cy, 19, 0, Math.PI * 2);
        pen.fill();
      }
      write('GET READY…', CW / 2, 250, `22px ${TITLE_FONT}`, INK.paper, 'center');
    }
    if (view.go > 0) {
      pen.globalAlpha = Math.min(1, view.go);
      write('GO!', CW / 2, 250, `64px ${TITLE_FONT}`, INK.amber, 'center');
      pen.globalAlpha = 1;
    }
    if (view.wrongWay) {
      write('⚠ WRONG WAY', CW / 2, 300, `30px ${TITLE_FONT}`, INK.alarm, 'center');
    }
    if (view.stage === 'paused') {
      pen.fillStyle = 'rgba(10,8,16,0.55)';
      pen.fillRect(0, 0, CW, CH);
      write('PAUSED', CW / 2, CH / 2 - 8, `44px ${TITLE_FONT}`, INK.paper, 'center');
      write('Press P to resume · R to restart', CW / 2, CH / 2 + 28, `18px ${TEXT_FONT}`, INK.paper, 'center');
    }
  }

  function menuItem(y, key, title, sub, active) {
    card(CW / 2 - 330, y, 660, 64);
    write(key, CW / 2 - 306, y + 41, `24px ${TITLE_FONT}`, active ? INK.amber : INK.soft);
    write(title, CW / 2 - 264, y + 30, `22px ${TITLE_FONT}`, INK.paper);
    write(sub, CW / 2 - 264, y + 53, `15px ${TEXT_FONT}`, INK.faint);
  }

  function drawMenu(view) {
    pen.fillStyle = 'rgba(8,5,14,0.52)';
    pen.fillRect(0, 0, CW, CH);
    write('★ EMBER PEAK ★', CW / 2, 92, `28px ${TITLE_FONT}`, look.accent, 'center');
    write('GRAND PRIX', CW / 2, 162, `72px ${TITLE_FONT}`, INK.paper, 'center');
    write('8 cars · 3 night circuits · one champion', CW / 2, 198, `19px ${TEXT_FONT}`, 'rgba(255,255,255,0.92)', 'center');
    menuItem(232, '1', 'CHAMPIONSHIP', 'Race all 3 tracks — points 10-8-6-5-4-3-2-1', true);
    menuItem(306, '2', 'EMBER PEAK', 'Volcano night circuit — lava glow, hairpin, sweeper', false);
    menuItem(380, '3', 'TIDAL REEF', 'Coastal twist — S-curves over the lagoon', false);
    menuItem(454, '4', 'NEON QUAY', 'Harbour sprint — long straights, late braking', false);
    const pulse = 0.65 + 0.35 * Math.sin(view.demo * 3.2);
    pen.globalAlpha = pulse;
    write('PRESS 1-4 TO RACE  ·  ARROWS / WASD TO DRIVE', CW / 2, 566, `22px ${TITLE_FONT}`, INK.amber, 'center');
    pen.globalAlpha = 1;
    write('An original game — no network, no downloads, just the track.', CW / 2, CH - 24, `14px ${TEXT_FONT}`, INK.ghost, 'center');
  }

  // Championship table, shared by the after-race standings and the
  // champion screen (champion = true crowns the leader).
  function drawTable(view, champion) {
    pen.fillStyle = 'rgba(8,5,14,0.6)';
    pen.fillRect(0, 0, CW, CH);
    const order = view.board;
    write(champion ? '🏆 CHAMPION 🏆' : `AFTER RACE ${view.round + 1} OF 3`, CW / 2, 120, `48px ${TITLE_FONT}`, INK.amber, 'center');
    write(
      champion ? `${order[0].call} takes the Ember Peak GP crown` : `${view.courseDef.name} is done — the title race is wide open`,
      CW / 2,
      158,
      `19px ${TEXT_FONT}`,
      INK.paper,
      'center',
    );
    const tw = 560;
    const tx = CW / 2 - tw / 2;
    const ty = 190;
    card(tx, ty, tw, 46 + order.length * 44);
    order.forEach((row, i) => {
      const y = ty + 34 + i * 44;
      write(`P${i + 1}`, tx + 22, y, `18px ${TITLE_FONT}`, row.color);
      write(row.call + (row.isYou ? '  ★' : ''), tx + 78, y, `18px ${TITLE_FONT}`, INK.paper);
      write(`${row.pts} PTS`, tx + tw - 22, y, `18px ${TITLE_FONT}`, INK.amber, 'right');
      if (i < order.length - 1) {
        pen.strokeStyle = INK.rule;
        pen.beginPath();
        pen.moveTo(tx + 16, y + 12);
        pen.lineTo(tx + tw - 16, y + 12);
        pen.stroke();
      }
    });
    const pulse = 0.65 + 0.35 * Math.sin(view.demo * 3.2);
    pen.globalAlpha = pulse;
    write(
      champion ? 'PRESS R TO RACE AGAIN' : `PRESS SPACE — NEXT: ${TRACKS[(view.round + 1) % 3].name}`,
      CW / 2,
      ty + 46 + order.length * 44 + 44,
      `22px ${TITLE_FONT}`,
      INK.amber,
      'center',
    );
    pen.globalAlpha = 1;
  }

  function drawResults(view) {
    pen.fillStyle = 'rgba(8,5,14,0.6)';
    pen.fillRect(0, 0, CW, CH);
    const order = view.order;
    const p = view.you;
    const pos = order.indexOf(p) + 1;
    write(pos === 1 ? '🏆 YOU WIN!' : `FINISH — P${pos}`, CW / 2, 132, `52px ${TITLE_FONT}`, INK.amber, 'center');
    write(
      `${view.courseDef.name}  ·  Race time ${clockText(view.time)}  ·  Best lap ${p.best ? clockText(p.best) : '—'}`,
      CW / 2,
      170,
      `19px ${TEXT_FONT}`,
      INK.paper,
      'center',
    );
    const tw = 600;
    const tx = CW / 2 - tw / 2;
    const ty = 200;
    card(tx, ty, tw, 46 + order.length * 44);
    order.forEach((car, i) => {
      const y = ty + 34 + i * 44;
      write(`P${i + 1}`, tx + 22, y, `18px ${TITLE_FONT}`, car.spec.coat);
      write(car.call + (car.isYou ? '  ★' : ''), tx + 78, y, `18px ${TITLE_FONT}`, INK.paper);
      write(car.done ? clockText(car.doneAt) : 'DNF', tx + tw - 22, y, `18px ${TITLE_FONT}`, INK.soft, 'right');
      if (i < order.length - 1) {
        pen.strokeStyle = INK.rule;
        pen.beginPath();
        pen.moveTo(tx + 16, y + 12);
        pen.lineTo(tx + tw - 16, y + 12);
        pen.stroke();
      }
    });
    const pulse = 0.65 + 0.35 * Math.sin(view.demo * 3.2);
    pen.globalAlpha = pulse;
    write('PRESS R TO RACE AGAIN', CW / 2, ty + 46 + order.length * 44 + 44, `22px ${TITLE_FONT}`, INK.amber, 'center');
    pen.globalAlpha = 1;
  }

  function draw(view) {
    const lens = view.lens;
    pen.save();
    pen.clearRect(0, 0, CW, CH);
    pen.translate(CW / 2, CH / 2);
    pen.scale(lens.zoom, lens.zoom);
    pen.translate(-lens.x, -lens.y);
    drawGround();
    drawRoad();
    drawScene(view.demo);
    drawTrails(view.trails);
    for (const car of view.cars) drawCar(car);
    drawBits(view.bits);
    pen.restore();
    pen.drawImage(dusk, 0, 0);
    if (view.stage === 'title') drawMenu(view);
    else if (view.stage === 'standings') drawTable(view, false);
    else if (view.stage === 'champion') drawTable(view, true);
    else {
      drawHud(view);
      if (view.stage === 'finished') drawResults(view);
    }
  }

  return { draw, useCourse };
}

// Seconds as MM:SS.mmm for clocks and lap times.
export function clockText(t) {
  if (t === null || t === undefined || Number.isNaN(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}
