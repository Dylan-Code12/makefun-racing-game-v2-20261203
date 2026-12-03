// All drawing: the night circuits, the cars, sparks and every HUD
// element. One canvas, north-up camera, no rotation — the track itself
// is the landmark the player reads. The night theme is deliberate:
// dark basalt ground, a glowing track edge and neon-bright cars, so a
// single screenshot reads at thumbnail size.
import { ARENA, ROAD_HALF, LAPS, CHECKPOINTS, CIRCUITS, TUNE } from './config.js';
import { bendRuns, closestMark } from './track.js';
import { makeSeeded, choice } from './random.js';

// Type.
const HEADLINE = 'Arial Black, Arial, sans-serif';
const BODY = 'Arial, sans-serif';

// Colours that appear as literals, named once here so the drawing code
// below reads as intent instead of hex soup.
const PAL = {
  gold: '#ffd23e',
  snow: '#ffffff',
  coal: '#141414',
  panelFill: 'rgba(10,8,16,0.78)',
  panelEdge: 'rgba(255,255,255,0.18)',
  dimText: 'rgba(255,255,255,0.55)',
  midText: 'rgba(255,255,255,0.75)',
  softText: 'rgba(255,255,255,0.85)',
  faintText: 'rgba(255,255,255,0.7)',
  ghostText: 'rgba(255,255,255,0.6)',
  asphalt: '#262633',
  asphaltInner: '#2f2f42',
  shoulder: '#0c0a12',
  kerbWhite: '#f4f1e6',
  dust: '#c9a06a',
  warn: '#ff9a3d',
  alert: '#ff5a3c',
  playerRed: '#ff2e3d',
  offWhite: 'rgba(255,255,255,0.22)',
  rowLine: 'rgba(255,255,255,0.12)',
  barTrack: 'rgba(255,255,255,0.25)',
};

function roundBox(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createPainter(canvas, seed) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const rng = makeSeeded(seed);

  let circuit = null;
  let style = null;
  let racingLine = null;
  let bends = [];
  let tyreWalls = [];
  let pines = [];
  let stones = [];
  let lava = [];
  let pools = [];
  let crates = [];
  let cone = null;
  const mapBox = { x: W - 216, y: 16, w: 200, h: 138 };
  let mapDots = [];
  let backdrop = null;

  // Small helpers so the drawing calls below stay short.
  function label(str, x, y, font, color, align = 'left') {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(str, x, y);
  }
  function panelBox(x, y, w, h) {
    ctx.fillStyle = PAL.panelFill;
    roundBox(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = PAL.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // The ground is pre-rendered once per circuit onto a half-size canvas
  // (1300x900) and stretched over the world when drawn.
  function buildBackdrop() {
    backdrop = document.createElement('canvas');
    backdrop.width = 1300;
    backdrop.height = 900;
    const g = backdrop.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 900);
    grad.addColorStop(0, style.soilTop);
    grad.addColorStop(1, style.soilBottom);
    g.fillStyle = grad;
    g.fillRect(0, 0, 1300, 900);
    // Faint stars / embers drifting over the ground.
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(255,255,255,${0.05 + rng() * 0.12})`;
      g.fillRect(rng() * 1300, rng() * 900, 2, 2);
    }
    // Soft dark blotches so the ground is not one flat colour, plus the
    // glowing pools of whichever scene this circuit uses.
    const blotch = (tints, count) => {
      for (let i = 0; i < count; i++) {
        const x = rng() * 1300;
        const y = rng() * 900;
        const r = 30 + rng() * 110;
        const rg = g.createRadialGradient(x, y, 0, x, y, r);
        const tint = choice(rng, tints);
        rg.addColorStop(0, tint + 'cc');
        rg.addColorStop(1, tint + '00');
        g.fillStyle = rg;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
    };
    if (style.scene === 'volcano') {
      for (const p of lava) {
        const rg = g.createRadialGradient(p.px / 2, p.py / 2, 0, p.px / 2, p.py / 2, p.r / 2);
        rg.addColorStop(0, 'rgba(255,110,20,0.85)');
        rg.addColorStop(0.55, 'rgba(255,70,10,0.4)');
        rg.addColorStop(1, 'rgba(255,70,10,0)');
        g.fillStyle = rg;
        g.beginPath();
        g.arc(p.px / 2, p.py / 2, p.r / 2, 0, Math.PI * 2);
        g.fill();
      }
      blotch(['#2a1a20', '#331a24', '#1e1420'], 26);
    } else if (style.scene === 'lagoon') {
      for (const p of pools) {
        const rg = g.createRadialGradient(p.px / 2, p.py / 2, 0, p.px / 2, p.py / 2, p.r / 2);
        rg.addColorStop(0, 'rgba(34,211,238,0.5)');
        rg.addColorStop(0.7, 'rgba(14,116,144,0.35)');
        rg.addColorStop(1, 'rgba(14,116,144,0)');
        g.fillStyle = rg;
        g.beginPath();
        g.arc(p.px / 2, p.py / 2, p.r / 2, 0, Math.PI * 2);
        g.fill();
      }
      blotch(['#0d2a33', '#123a44', '#0a1a22'], 30);
    } else {
      // Docks: dark ground with a few neon strip lights.
      blotch(['#1e1433', '#251a3d', '#120e20'], 22);
    }
  }

  // Switch the painter to a new circuit (the championship moves on).
  function setCircuit(next) {
    circuit = next;
    style = next.def;
    racingLine = new Path2D();
    circuit.marks.forEach((m, i) => {
      if (i === 0) racingLine.moveTo(m.px, m.py);
      else racingLine.lineTo(m.px, m.py);
    });
    racingLine.closePath();
    bends = bendRuns(circuit);

    // Scenery, placed once with the seeded RNG, clear of the road.
    pines = [];
    stones = [];
    lava = [];
    pools = [];
    crates = [];
    cone = null;
    const clearOfRoad = (x, y, margin) => closestMark(circuit, x, y, null).gap > ROAD_HALF + margin;
    for (let i = 0; i < 110; i++) {
      const x = 60 + rng() * 2480;
      const y = 60 + rng() * 1680;
      if (!clearOfRoad(x, y, 55)) continue;
      if (rng() < 0.62) pines.push({ px: x, py: y, r: 13 + rng() * 13 });
      else stones.push({ px: x, py: y, r: 5 + rng() * 10 });
    }
    tyreWalls = bends.slice(0, 10).map((run) => {
      const m = circuit.marks[Math.floor(run.from + run.len / 2) % circuit.marks.length];
      const side = rng() < 0.5 ? 1 : -1;
      return {
        px: m.px - Math.sin(m.heading) * side * (ROAD_HALF + 42),
        py: m.py + Math.cos(m.heading) * side * (ROAD_HALF + 42),
        heading: m.heading,
      };
    });
    if (style.scene === 'volcano') {
      for (let i = 0; i < 6; i++) {
        const x = 200 + rng() * 2200;
        const y = 200 + rng() * 1400;
        if (!clearOfRoad(x, y, 190)) continue;
        lava.push({ px: x, py: y, r: 90 + rng() * 130 });
      }
      // The volcano itself: infield centre of the loop, if it is clear.
      let cx = 0;
      let cy = 0;
      for (const p of style.stops) {
        cx += p[0];
        cy += p[1];
      }
      cx /= style.stops.length;
      cy /= style.stops.length;
      if (clearOfRoad(cx, cy, 330)) cone = { px: cx, py: cy, r: 250 };
    } else if (style.scene === 'lagoon') {
      for (let i = 0; i < 7; i++) {
        const x = 200 + rng() * 2200;
        const y = 200 + rng() * 1400;
        if (!clearOfRoad(x, y, 180)) continue;
        pools.push({ px: x, py: y, r: 110 + rng() * 150 });
      }
    } else {
      for (let i = 0; i < 26; i++) {
        const x = 120 + rng() * 2360;
        const y = 120 + rng() * 1560;
        if (!clearOfRoad(x, y, 90)) continue;
        crates.push({
          px: x,
          py: y,
          w: 46 + rng() * 30,
          h: 22 + rng() * 10,
          color: choice(rng, ['#c2410c', '#0e7490', '#a21caf', '#166534', '#b45309']),
          angle: (Math.floor(rng() * 4) * Math.PI) / 2,
        });
      }
    }

    mapDots = circuit.marks
      .filter((_, i) => i % 3 === 0)
      .map((m) => ({
        x: mapBox.x + 8 + (m.px / ARENA.w) * (mapBox.w - 16),
        y: mapBox.y + 8 + (m.py / ARENA.h) * (mapBox.h - 16),
      }));
    buildBackdrop();
  }

  // Vignette: darkened frame edges, pre-rendered once.
  const shade = document.createElement('canvas');
  shade.width = W;
  shade.height = H;
  {
    const v = shade.getContext('2d');
    const rg = v.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
    rg.addColorStop(0, 'rgba(0,0,0,0)');
    rg.addColorStop(1, 'rgba(0,0,0,0.42)');
    v.fillStyle = rg;
    v.fillRect(0, 0, W, H);
  }

  function paintGround() {
    ctx.drawImage(backdrop, 0, 0, ARENA.w, ARENA.h);
  }

  function paintRoad() {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // Neon glow under the asphalt.
    ctx.strokeStyle = style.ember;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = ROAD_HALF * 2 + 26;
    ctx.stroke(racingLine);
    ctx.globalAlpha = 1;
    // Shoulder, asphalt, inner lane.
    const layers = [
      [PAL.shoulder, ROAD_HALF * 2 + 12],
      [PAL.asphalt, ROAD_HALF * 2],
      [PAL.asphaltInner, ROAD_HALF * 2 - 22],
    ];
    for (const [color, width] of layers) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke(racingLine);
    }
    // Centre dashes in the circuit's accent colour.
    ctx.setLineDash([30, 34]);
    ctx.strokeStyle = style.hue;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 3;
    ctx.stroke(racingLine);
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    // Neon edge lines.
    ctx.strokeStyle = style.hue;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 3;
    ctx.stroke(racingLine);
    ctx.globalAlpha = 1;

    // Accent/white kerbs on the corners.
    for (const run of bends) {
      for (let k = 0; k < run.len; k += 5) {
        const idx = (run.from + k) % circuit.marks.length;
        const m = circuit.marks[idx];
        const useAccent = Math.floor(k / 5) % 2 === 0;
        ctx.fillStyle = useAccent ? style.hue : PAL.kerbWhite;
        for (const side of [-1, 1]) {
          const ex = m.px - Math.sin(m.heading) * side * (ROAD_HALF - 2);
          const ey = m.py + Math.cos(m.heading) * side * (ROAD_HALF - 2);
          ctx.save();
          ctx.translate(ex, ey);
          ctx.rotate(m.heading);
          ctx.fillRect(-7, -7, 14, 14);
          ctx.restore();
        }
      }
    }

    // Chequered start/finish line.
    const m0 = circuit.marks[0];
    ctx.save();
    ctx.translate(m0.px, m0.py);
    ctx.rotate(m0.heading);
    const cell = (ROAD_HALF * 2) / 8;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 8; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? PAL.coal : PAL.snow;
        ctx.fillRect(-9 + r * 9, -ROAD_HALF + c * cell, 9, cell);
      }
    }
    ctx.restore();

    // Gold chevron boost pads.
    for (const pad of circuit.boosters) {
      ctx.save();
      ctx.translate(pad.px, pad.py);
      ctx.rotate(pad.heading);
      ctx.fillStyle = 'rgba(255,210,62,0.92)';
      for (let i = -1; i <= 1; i++) {
        const cx = i * 26;
        ctx.beginPath();
        ctx.moveTo(cx - 16, -ROAD_HALF * 0.62);
        ctx.lineTo(cx + 2, 0);
        ctx.lineTo(cx - 16, ROAD_HALF * 0.62);
        ctx.lineTo(cx - 2, ROAD_HALF * 0.62);
        ctx.lineTo(cx + 16, 0);
        ctx.lineTo(cx - 2, -ROAD_HALF * 0.62);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function paintScenery(time) {
    // Tyre stacks guarding the corners.
    for (const t of tyreWalls) {
      ctx.save();
      ctx.translate(t.px, t.py);
      ctx.rotate(t.heading);
      for (let i = -1; i <= 1; i++) {
        ctx.fillStyle = '#15151d';
        ctx.beginPath();
        ctx.arc(i * 15, 0, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3a3e48';
        ctx.beginPath();
        ctx.arc(i * 15, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    // Rocks.
    ctx.fillStyle = '#241d28';
    for (const r of stones) {
      ctx.beginPath();
      ctx.arc(r.px, r.py, r.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Shipping containers on the docks.
    for (const c of crates) {
      ctx.save();
      ctx.translate(c.px, c.py);
      ctx.rotate(c.angle);
      ctx.fillStyle = c.color;
      ctx.globalAlpha = 0.9;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
    // The volcano: dark cone, glowing crater, lava glow that breathes.
    if (cone) {
      const pulse = 0.75 + 0.25 * Math.sin(time * 1.6);
      const rg = ctx.createRadialGradient(cone.px, cone.py, 0, cone.px, cone.py, cone.r);
      rg.addColorStop(0, `rgba(255,90,20,${0.5 * pulse})`);
      rg.addColorStop(0.5, 'rgba(120,30,10,0.55)');
      rg.addColorStop(1, 'rgba(20,10,14,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(cone.px, cone.py, cone.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2b1a20';
      ctx.beginPath();
      ctx.arc(cone.px, cone.py, cone.r * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255,${Math.round(90 + 60 * pulse)},20,0.95)`;
      ctx.beginPath();
      ctx.arc(cone.px, cone.py, cone.r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PAL.gold;
      ctx.beginPath();
      ctx.arc(cone.px, cone.py, cone.r * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    // Night pines with a rim of accent light.
    for (const t of pines) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(t.px + 5, t.py + 6, t.r, t.r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f2a18';
      ctx.beginPath();
      ctx.arc(t.px, t.py, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.arc(t.px - t.r * 0.3, t.py - t.r * 0.3, t.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = style.hue;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.arc(t.px + t.r * 0.45, t.py + t.r * 0.4, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // Grandstand beside the start straight.
    const m0 = circuit.marks[0];
    const gx = m0.px - Math.sin(m0.heading) * (ROAD_HALF + 74);
    const gy = m0.py + Math.cos(m0.heading) * (ROAD_HALF + 74);
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(m0.heading);
    ctx.fillStyle = '#17141f';
    ctx.fillRect(-110, -26, 220, 52);
    ctx.fillStyle = style.hue;
    ctx.fillRect(-110, -26, 220, 10);
    ctx.textBaseline = 'middle';
    label(style.label, 0, 8, `bold 15px ${BODY}`, PAL.snow, 'center');
    ctx.textBaseline = 'alphabetic';
    ctx.restore();
  }

  function paintSkids(marks) {
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const m of marks) {
      ctx.globalAlpha = Math.max(0, m.alpha);
      ctx.beginPath();
      ctx.moveTo(m.x1, m.y1);
      ctx.lineTo(m.x2, m.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function paintRacer(racer) {
    const len = 46;
    const wid = 26;
    ctx.save();
    ctx.translate(racer.px, racer.py);
    ctx.rotate(racer.nose);
    // Neon underglow.
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
    glow.addColorStop(0, racer.def.paint + '66');
    glow.addColorStop(1, racer.def.paint + '00');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fill();
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    roundBox(ctx, -len / 2 + 3, -wid / 2 + 4, len, wid, 9);
    ctx.fill();
    // Body with a tapered nose.
    ctx.fillStyle = racer.def.shade;
    roundBox(ctx, -len / 2, -wid / 2, len, wid, 9);
    ctx.fill();
    ctx.fillStyle = racer.def.paint;
    ctx.beginPath();
    ctx.moveTo(-len / 2 + 2, -wid / 2 + 2);
    ctx.lineTo(len / 2 - 9, -wid / 2 + 2);
    ctx.lineTo(len / 2, 0);
    ctx.lineTo(len / 2 - 9, wid / 2 - 2);
    ctx.lineTo(-len / 2 + 2, wid / 2 - 2);
    ctx.closePath();
    ctx.fill();
    // Centre stripe.
    ctx.fillStyle = racer.def.stripe;
    ctx.fillRect(-len / 2 + 4, -3, len - 16, 6);
    // Cockpit + windshield.
    ctx.fillStyle = '#101018';
    roundBox(ctx, -7, -9, 14, 18, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(180,220,255,0.9)';
    ctx.fillRect(4, -8, 6, 16);
    // Rear wing.
    ctx.fillStyle = racer.def.shade;
    ctx.fillRect(-len / 2 - 1, -wid / 2 - 2, 5, wid + 4);
    // Boost flame + speed streaks.
    if (racer.boostLeft > 0) {
      ctx.fillStyle = PAL.gold;
      ctx.beginPath();
      ctx.moveTo(-len / 2 - 2, -7);
      ctx.lineTo(-len / 2 - 18 - Math.random() * 12, 0);
      ctx.lineTo(-len / 2 - 2, 7);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,210,62,0.7)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const yy = -14 + i * 14;
        ctx.beginPath();
        ctx.moveTo(-len / 2 - 6, yy);
        ctx.lineTo(-len / 2 - 34 - Math.random() * 14, yy);
        ctx.stroke();
      }
    }
    ctx.restore();
    // Player marker.
    if (racer.human) {
      ctx.fillStyle = PAL.snow;
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(racer.px, racer.py - 34);
      ctx.lineTo(racer.px - 8, racer.py - 48);
      ctx.lineTo(racer.px + 8, racer.py - 48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  function paintSparks(sparks) {
    for (const p of sparks) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.px, p.py, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function paintHud(view) {
    const p = view.player;
    const pos = view.order.indexOf(p) + 1;
    const lap = Math.min(p.lap, LAPS);
    ctx.textBaseline = 'alphabetic';

    // Top-left: position + lap + championship points.
    panelBox(16, 14, 244, view.mode === 'champ' ? 118 : 96);
    label(`P${pos}`, 32, 52, `32px ${HEADLINE}`, PAL.gold);
    label(`LAP ${lap}/${LAPS}`, 100, 52, `26px ${HEADLINE}`, PAL.snow);
    label(p.done ? 'FINISHED' : `GATE ${Math.min(p.nextGate, CHECKPOINTS)}/${CHECKPOINTS}`, 32, 86, `15px ${BODY}`, PAL.softText);
    label(
      p.offRoad && !p.done ? 'OFF TRACK — SLOW' : style.label,
      128,
      86,
      `15px ${BODY}`,
      p.offRoad && !p.done ? PAL.warn : PAL.dimText,
    );
    if (view.mode === 'champ') {
      label(`CHAMPIONSHIP PTS ${view.tally.YOU}  ·  RACE ${view.heat + 1}/3`, 32, 110, `15px ${BODY}`, PAL.gold);
    }

    // Top-centre: race clock + lap times.
    panelBox(W / 2 - 150, 14, 300, 96);
    label(formatClock(view.elapsed), W / 2, 50, `26px ${HEADLINE}`, PAL.snow, 'center');
    label(
      `LAST ${p.lastLap ? formatClock(p.lastLap) : '--:--.---'}   BEST ${p.bestLap ? formatClock(p.bestLap) : '--:--.---'}`,
      W / 2,
      82,
      `14px ${BODY}`,
      PAL.softText,
      'center',
    );

    // Minimap, top-right, with every car as a dot.
    panelBox(mapBox.x, mapBox.y, mapBox.w, mapBox.h);
    ctx.strokeStyle = style.hue;
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    mapDots.forEach((pt, i) => {
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.globalAlpha = 1;
    for (const racer of view.field) {
      const mx = mapBox.x + 8 + (racer.px / ARENA.w) * (mapBox.w - 16);
      const my = mapBox.y + 8 + (racer.py / ARENA.h) * (mapBox.h - 16);
      ctx.fillStyle = racer.def.paint;
      ctx.beginPath();
      ctx.arc(mx, my, racer.human ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      if (racer.human) {
        ctx.strokeStyle = PAL.snow;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    // Bottom-left: speedometer.
    panelBox(16, H - 112, 216, 96);
    label(String(Math.round(Math.abs(p.vel) * TUNE.kmh)), 32, H - 44, `48px ${HEADLINE}`, p.boostLeft > 0 ? PAL.gold : PAL.snow);
    label('km/h', 140, H - 44, `15px ${BODY}`, PAL.midText);
    label(p.boostLeft > 0 ? 'BOOST!' : 'SPEED', 32, H - 24, `15px ${BODY}`, p.boostLeft > 0 ? PAL.gold : PAL.dimText);

    // Bottom-centre: lap progress bar with a tick per car.
    const bw = 420;
    const bx = W / 2 - bw / 2;
    const by = H - 44;
    panelBox(bx - 12, by - 18, bw + 24, 52);
    ctx.fillStyle = PAL.barTrack;
    roundBox(ctx, bx, by, bw, 10, 5);
    ctx.fill();
    for (const racer of view.field) {
      const frac = Math.max(0, Math.min(1, racer.travel / (circuit.loopLen * LAPS)));
      const cx = bx + frac * bw;
      ctx.fillStyle = racer.def.paint;
      ctx.beginPath();
      ctx.arc(cx, by + 5, racer.human ? 7 : 5, 0, Math.PI * 2);
      ctx.fill();
      if (racer.human) {
        ctx.strokeStyle = PAL.snow;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    label('RACE PROGRESS', W / 2, by + 26, `13px ${BODY}`, PAL.softText, 'center');

    // Bottom-right: controls reminder.
    label('Arrows / WASD drive · Space brake · P pause · M mute', W - 16, H - 18, `13px ${BODY}`, PAL.midText, 'right');

    // Centre messages.
    if (view.screen === 'countdown') {
      const lit = view.lightsLit;
      for (let i = 0; i < 3; i++) {
        const cx = W / 2 - 66 + i * 66;
        const cy = 190;
        ctx.fillStyle = PAL.panelFill;
        ctx.beginPath();
        ctx.arc(cx, cy, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = i < lit ? PAL.playerRed : PAL.offWhite;
        ctx.beginPath();
        ctx.arc(cx, cy, 19, 0, Math.PI * 2);
        ctx.fill();
      }
      label('GET READY…', W / 2, 250, `22px ${HEADLINE}`, PAL.snow, 'center');
    }
    if (view.goFlash > 0) {
      ctx.globalAlpha = Math.min(1, view.goFlash);
      label('GO!', W / 2, 250, `64px ${HEADLINE}`, PAL.gold, 'center');
      ctx.globalAlpha = 1;
    }
    if (view.wrongWay) {
      label('⚠ WRONG WAY', W / 2, 300, `30px ${HEADLINE}`, PAL.alert, 'center');
    }
    if (view.screen === 'paused') {
      ctx.fillStyle = 'rgba(10,8,16,0.55)';
      ctx.fillRect(0, 0, W, H);
      label('PAUSED', W / 2, H / 2 - 8, `44px ${HEADLINE}`, PAL.snow, 'center');
      label('Press P to resume · R to restart', W / 2, H / 2 + 28, `18px ${BODY}`, PAL.snow, 'center');
    }
  }

  function menuRow(y, key, title, sub, active) {
    panelBox(W / 2 - 330, y, 660, 64);
    label(key, W / 2 - 306, y + 41, `24px ${HEADLINE}`, active ? PAL.gold : PAL.softText);
    label(title, W / 2 - 264, y + 30, `22px ${HEADLINE}`, PAL.snow);
    label(sub, W / 2 - 264, y + 53, `15px ${BODY}`, PAL.faintText);
  }

  function paintMenu(view) {
    ctx.fillStyle = 'rgba(8,5,14,0.52)';
    ctx.fillRect(0, 0, W, H);
    label('★ EMBER PEAK ★', W / 2, 92, `28px ${HEADLINE}`, style.hue, 'center');
    label('GRAND PRIX', W / 2, 162, `72px ${HEADLINE}`, PAL.snow, 'center');
    label('8 cars · 3 night circuits · one champion', W / 2, 198, `19px ${BODY}`, 'rgba(255,255,255,0.92)', 'center');
    menuRow(232, '1', 'CHAMPIONSHIP', 'Race all 3 tracks — points 10-8-6-5-4-3-2-1', true);
    menuRow(306, '2', 'EMBER PEAK', 'Volcano night circuit — lava glow, hairpin, sweeper', false);
    menuRow(380, '3', 'TIDAL REEF', 'Coastal twist — S-curves over the lagoon', false);
    menuRow(454, '4', 'NEON QUAY', 'Harbour sprint — long straights, late braking', false);
    const pulse = 0.65 + 0.35 * Math.sin(view.demoClock * 3.2);
    ctx.globalAlpha = pulse;
    label('PRESS 1-4 TO RACE  ·  ARROWS / WASD TO DRIVE', W / 2, 566, `22px ${HEADLINE}`, PAL.gold, 'center');
    ctx.globalAlpha = 1;
    label('An original game — no network, no downloads, just the track.', W / 2, H - 24, `14px ${BODY}`, PAL.ghostText, 'center');
  }

  // Championship table, shared by the after-race standings and the
  // champion screen (champion = true crowns the leader).
  function paintTable(view, champion) {
    ctx.fillStyle = 'rgba(8,5,14,0.6)';
    ctx.fillRect(0, 0, W, H);
    const order = view.table;
    label(champion ? '🏆 CHAMPION 🏆' : `AFTER RACE ${view.heat + 1} OF 3`, W / 2, 120, `48px ${HEADLINE}`, PAL.gold, 'center');
    label(
      champion ? `${order[0].tag} takes the Ember Peak GP crown` : `${view.circuitDef.label} is done — the title race is wide open`,
      W / 2,
      158,
      `19px ${BODY}`,
      PAL.snow,
      'center',
    );
    const tw = 560;
    const tx = W / 2 - tw / 2;
    const ty = 190;
    panelBox(tx, ty, tw, 46 + order.length * 44);
    order.forEach((row, i) => {
      const y = ty + 34 + i * 44;
      label(`P${i + 1}`, tx + 22, y, `18px ${HEADLINE}`, row.color);
      label(row.tag + (row.human ? '  ★' : ''), tx + 78, y, `18px ${HEADLINE}`, PAL.snow);
      label(`${row.pts} PTS`, tx + tw - 22, y, `18px ${HEADLINE}`, PAL.gold, 'right');
      if (i < order.length - 1) {
        ctx.strokeStyle = PAL.rowLine;
        ctx.beginPath();
        ctx.moveTo(tx + 16, y + 12);
        ctx.lineTo(tx + tw - 16, y + 12);
        ctx.stroke();
      }
    });
    const pulse = 0.65 + 0.35 * Math.sin(view.demoClock * 3.2);
    ctx.globalAlpha = pulse;
    label(
      champion ? 'PRESS R TO RACE AGAIN' : `PRESS SPACE — NEXT: ${CIRCUITS[(view.heat + 1) % 3].label}`,
      W / 2,
      ty + 46 + order.length * 44 + 44,
      `22px ${HEADLINE}`,
      PAL.gold,
      'center',
    );
    ctx.globalAlpha = 1;
  }

  function paintResults(view) {
    ctx.fillStyle = 'rgba(8,5,14,0.6)';
    ctx.fillRect(0, 0, W, H);
    const order = view.order;
    const p = view.player;
    const pos = order.indexOf(p) + 1;
    label(pos === 1 ? '🏆 YOU WIN!' : `FINISH — P${pos}`, W / 2, 132, `52px ${HEADLINE}`, PAL.gold, 'center');
    label(
      `${view.circuitDef.label}  ·  Race time ${formatClock(view.elapsed)}  ·  Best lap ${p.bestLap ? formatClock(p.bestLap) : '—'}`,
      W / 2,
      170,
      `19px ${BODY}`,
      PAL.snow,
      'center',
    );
    const tw = 600;
    const tx = W / 2 - tw / 2;
    const ty = 200;
    panelBox(tx, ty, tw, 46 + order.length * 44);
    order.forEach((racer, i) => {
      const y = ty + 34 + i * 44;
      label(`P${i + 1}`, tx + 22, y, `18px ${HEADLINE}`, racer.def.paint);
      label(racer.tag + (racer.human ? '  ★' : ''), tx + 78, y, `18px ${HEADLINE}`, PAL.snow);
      label(racer.done ? formatClock(racer.doneAt) : 'DNF', tx + tw - 22, y, `18px ${HEADLINE}`, PAL.softText, 'right');
      if (i < order.length - 1) {
        ctx.strokeStyle = PAL.rowLine;
        ctx.beginPath();
        ctx.moveTo(tx + 16, y + 12);
        ctx.lineTo(tx + tw - 16, y + 12);
        ctx.stroke();
      }
    });
    const pulse = 0.65 + 0.35 * Math.sin(view.demoClock * 3.2);
    ctx.globalAlpha = pulse;
    label('PRESS R TO RACE AGAIN', W / 2, ty + 46 + order.length * 44 + 44, `22px ${HEADLINE}`, PAL.gold, 'center');
    ctx.globalAlpha = 1;
  }

  function paint(view) {
    const cam = view.cam;
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    ctx.translate(W / 2, H / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);
    paintGround();
    paintRoad();
    paintScenery(view.demoClock);
    paintSkids(view.skids);
    for (const racer of view.field) paintRacer(racer);
    paintSparks(view.sparks);
    ctx.restore();
    ctx.drawImage(shade, 0, 0);
    if (view.screen === 'title') paintMenu(view);
    else if (view.screen === 'standings') paintTable(view, false);
    else if (view.screen === 'champion') paintTable(view, true);
    else {
      paintHud(view);
      if (view.screen === 'finished') paintResults(view);
    }
  }

  return { paint, setCircuit };
}

// Seconds as MM:SS.mmm for clocks and lap times.
export function formatClock(t) {
  if (t === null || t === undefined || Number.isNaN(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}
