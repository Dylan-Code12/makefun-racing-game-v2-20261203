// All drawing: the night circuits, the cars, particles and every HUD
// element. One canvas, north-up camera, no rotation — the track itself is
// the landmark the player reads. The night theme is deliberate: dark
// basalt ground, a glowing track edge and neon-bright cars, so a single
// screenshot reads at thumbnail size.
import { TRACK_HALF, LAPS, GATES, TRACKS } from './config.js';
import { cornerRuns, nearestSample } from './track.js';
import { mulberry32, pick } from './random.js';

const FONT = 'Arial Black, Arial, sans-serif';
const BODY = 'Arial, sans-serif';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas, seed) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const rng = mulberry32(seed);

  let track = null;
  let def = null;
  let centre = null;
  let corners = [];
  let tyreStacks = [];
  let trees = [];
  let rocks = [];
  let lavaPools = [];
  let waterBlobs = [];
  let containers = [];
  let volcano = null;
  let mini = { x: W - 216, y: 16, w: 200, h: 138 };
  let miniPts = [];
  let ground = null;

  function buildGround() {
    ground = document.createElement('canvas');
    ground.width = 1300;
    ground.height = 900;
    const g = ground.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 900);
    grad.addColorStop(0, def.groundTop);
    grad.addColorStop(1, def.groundBottom);
    g.fillStyle = grad;
    g.fillRect(0, 0, 1300, 900);
    // Faint stars / embers drifting over the ground.
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(255,255,255,${0.05 + rng() * 0.12})`;
      g.fillRect(rng() * 1300, rng() * 900, 2, 2);
    }
    if (def.decor === 'volcano') {
      // Glowing lava pools in the dark basalt.
      for (const p of lavaPools) {
        const rg = g.createRadialGradient(p.x / 2, p.y / 2, 0, p.x / 2, p.y / 2, p.r / 2);
        rg.addColorStop(0, 'rgba(255,110,20,0.85)');
        rg.addColorStop(0.55, 'rgba(255,70,10,0.4)');
        rg.addColorStop(1, 'rgba(255,70,10,0)');
        g.fillStyle = rg;
        g.beginPath();
        g.arc(p.x / 2, p.y / 2, p.r / 2, 0, Math.PI * 2);
        g.fill();
      }
      for (let i = 0; i < 26; i++) {
        const x = rng() * 1300;
        const y = rng() * 900;
        const r = 30 + rng() * 110;
        const rg = g.createRadialGradient(x, y, 0, x, y, r);
        const tint = pick(rng, ['#2a1a20', '#331a24', '#1e1420']);
        rg.addColorStop(0, tint + 'cc');
        rg.addColorStop(1, tint + '00');
        g.fillStyle = rg;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
    } else if (def.decor === 'lagoon') {
      for (const p of waterBlobs) {
        const rg = g.createRadialGradient(p.x / 2, p.y / 2, 0, p.x / 2, p.y / 2, p.r / 2);
        rg.addColorStop(0, 'rgba(34,211,238,0.5)');
        rg.addColorStop(0.7, 'rgba(14,116,144,0.35)');
        rg.addColorStop(1, 'rgba(14,116,144,0)');
        g.fillStyle = rg;
        g.beginPath();
        g.arc(p.x / 2, p.y / 2, p.r / 2, 0, Math.PI * 2);
        g.fill();
      }
      for (let i = 0; i < 30; i++) {
        const x = rng() * 1300;
        const y = rng() * 900;
        const r = 30 + rng() * 100;
        const rg = g.createRadialGradient(x, y, 0, x, y, r);
        const tint = pick(rng, ['#0d2a33', '#123a44', '#0a1a22']);
        rg.addColorStop(0, tint + 'cc');
        rg.addColorStop(1, tint + '00');
        g.fillStyle = rg;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
    } else {
      // Docks: dark ground with a few neon strip lights.
      for (let i = 0; i < 22; i++) {
        const x = rng() * 1300;
        const y = rng() * 900;
        const r = 30 + rng() * 100;
        const rg = g.createRadialGradient(x, y, 0, x, y, r);
        const tint = pick(rng, ['#1e1433', '#251a3d', '#120e20']);
        rg.addColorStop(0, tint + 'cc');
        rg.addColorStop(1, tint + '00');
        g.fillStyle = rg;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  /** Switch the renderer to a new circuit (championship moves on). */
  function setTrack(nextTrack) {
    track = nextTrack;
    def = nextTrack.def;
    centre = new Path2D();
    track.samples.forEach((s, i) => {
      if (i === 0) centre.moveTo(s.x, s.y);
      else centre.lineTo(s.x, s.y);
    });
    centre.closePath();
    corners = cornerRuns(track);

    // Decorations, placed once with the seeded RNG, clear of the road.
    trees = [];
    rocks = [];
    lavaPools = [];
    waterBlobs = [];
    containers = [];
    volcano = null;
    const clearOfTrack = (x, y, margin) => nearestSample(track, x, y, null).dist > TRACK_HALF + margin;
    for (let i = 0; i < 110; i++) {
      const x = 60 + rng() * 2480;
      const y = 60 + rng() * 1680;
      if (!clearOfTrack(x, y, 55)) continue;
      if (rng() < 0.62) trees.push({ x, y, r: 13 + rng() * 13 });
      else rocks.push({ x, y, r: 5 + rng() * 10 });
    }
    tyreStacks = corners.slice(0, 10).map((run) => {
      const s = track.samples[Math.floor(run.from + run.len / 2) % track.samples.length];
      const side = rng() < 0.5 ? 1 : -1;
      return {
        x: s.x - Math.sin(s.angle) * side * (TRACK_HALF + 42),
        y: s.y + Math.cos(s.angle) * side * (TRACK_HALF + 42),
        angle: s.angle,
      };
    });
    if (def.decor === 'volcano') {
      for (let i = 0; i < 6; i++) {
        const x = 200 + rng() * 2200;
        const y = 200 + rng() * 1400;
        if (!clearOfTrack(x, y, 190)) continue;
        lavaPools.push({ x, y, r: 90 + rng() * 130 });
      }
      // The volcano itself: infield centre of the loop, if it is clear.
      let cx = 0;
      let cy = 0;
      for (const p of def.points) {
        cx += p.x;
        cy += p.y;
      }
      cx /= def.points.length;
      cy /= def.points.length;
      if (clearOfTrack(cx, cy, 330)) volcano = { x: cx, y: cy, r: 250 };
    } else if (def.decor === 'lagoon') {
      for (let i = 0; i < 7; i++) {
        const x = 200 + rng() * 2200;
        const y = 200 + rng() * 1400;
        if (!clearOfTrack(x, y, 180)) continue;
        waterBlobs.push({ x, y, r: 110 + rng() * 150 });
      }
    } else {
      for (let i = 0; i < 26; i++) {
        const x = 120 + rng() * 2360;
        const y = 120 + rng() * 1560;
        if (!clearOfTrack(x, y, 90)) continue;
        containers.push({
          x,
          y,
          w: 46 + rng() * 30,
          h: 22 + rng() * 10,
          color: pick(rng, ['#c2410c', '#0e7490', '#a21caf', '#166534', '#b45309']),
          angle: (Math.floor(rng() * 4) * Math.PI) / 2,
        });
      }
    }

    miniPts = track.samples
      .filter((_, i) => i % 3 === 0)
      .map((s) => ({
        x: mini.x + 8 + (s.x / 2600) * (mini.w - 16),
        y: mini.y + 8 + (s.y / 1800) * (mini.h - 16),
      }));
    buildGround();
  }

  // Vignette: darkened frame edges, pre-rendered once.
  const vignette = document.createElement('canvas');
  vignette.width = W;
  vignette.height = H;
  {
    const v = vignette.getContext('2d');
    const rg = v.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
    rg.addColorStop(0, 'rgba(0,0,0,0)');
    rg.addColorStop(1, 'rgba(0,0,0,0.42)');
    v.fillStyle = rg;
    v.fillRect(0, 0, W, H);
  }

  function drawGround() {
    ctx.drawImage(ground, 0, 0, 2600, 1800);
  }

  function drawTrack() {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // Neon glow under the asphalt.
    ctx.strokeStyle = def.glow;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = TRACK_HALF * 2 + 26;
    ctx.stroke(centre);
    ctx.globalAlpha = 1;
    // Shoulder, asphalt, inner lane.
    ctx.strokeStyle = '#0c0a12';
    ctx.lineWidth = TRACK_HALF * 2 + 12;
    ctx.stroke(centre);
    ctx.strokeStyle = '#262633';
    ctx.lineWidth = TRACK_HALF * 2;
    ctx.stroke(centre);
    ctx.strokeStyle = '#2f2f42';
    ctx.lineWidth = TRACK_HALF * 2 - 22;
    ctx.stroke(centre);
    // Centre dashes in the track's accent.
    ctx.setLineDash([30, 34]);
    ctx.strokeStyle = def.accent;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 3;
    ctx.stroke(centre);
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    // Neon edge lines.
    ctx.strokeStyle = def.accent;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 3;
    ctx.stroke(centre);
    ctx.globalAlpha = 1;

    // Accent/white kerbs on the corners.
    for (const run of corners) {
      for (let k = 0; k < run.len; k += 5) {
        const idx = (run.from + k) % track.samples.length;
        const s = track.samples[idx];
        const accent = Math.floor(k / 5) % 2 === 0;
        ctx.fillStyle = accent ? def.accent : '#f4f1e6';
        for (const side of [-1, 1]) {
          const ex = s.x - Math.sin(s.angle) * side * (TRACK_HALF - 2);
          const ey = s.y + Math.cos(s.angle) * side * (TRACK_HALF - 2);
          ctx.save();
          ctx.translate(ex, ey);
          ctx.rotate(s.angle);
          ctx.fillRect(-7, -7, 14, 14);
          ctx.restore();
        }
      }
    }

    // Chequered start/finish line.
    const s0 = track.samples[0];
    ctx.save();
    ctx.translate(s0.x, s0.y);
    ctx.rotate(s0.angle);
    const cell = TRACK_HALF * 2 / 8;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 8; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#141414' : '#ffffff';
        ctx.fillRect(-9 + r * 9, -TRACK_HALF + c * cell, 9, cell);
      }
    }
    ctx.restore();

    // Gold chevron boost pads.
    for (const pad of track.pads) {
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.rotate(pad.angle);
      ctx.fillStyle = 'rgba(255,210,62,0.92)';
      for (let i = -1; i <= 1; i++) {
        const cx = i * 26;
        ctx.beginPath();
        ctx.moveTo(cx - 16, -TRACK_HALF * 0.62);
        ctx.lineTo(cx + 2, 0);
        ctx.lineTo(cx - 16, TRACK_HALF * 0.62);
        ctx.lineTo(cx - 2, TRACK_HALF * 0.62);
        ctx.lineTo(cx + 16, 0);
        ctx.lineTo(cx - 2, -TRACK_HALF * 0.62);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawDecorations(time) {
    // Tyre stacks guarding the corners.
    for (const t of tyreStacks) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.angle);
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
    for (const r of rocks) {
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Shipping containers on the docks.
    for (const c of containers) {
      ctx.save();
      ctx.translate(c.x, c.y);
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
    if (volcano) {
      const pulse = 0.75 + 0.25 * Math.sin(time * 1.6);
      const rg = ctx.createRadialGradient(volcano.x, volcano.y, 0, volcano.x, volcano.y, volcano.r);
      rg.addColorStop(0, `rgba(255,90,20,${0.5 * pulse})`);
      rg.addColorStop(0.5, 'rgba(120,30,10,0.55)');
      rg.addColorStop(1, 'rgba(20,10,14,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(volcano.x, volcano.y, volcano.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2b1a20';
      ctx.beginPath();
      ctx.arc(volcano.x, volcano.y, volcano.r * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255,${Math.round(90 + 60 * pulse)},20,0.95)`;
      ctx.beginPath();
      ctx.arc(volcano.x, volcano.y, volcano.r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.arc(volcano.x, volcano.y, volcano.r * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    // Night pines with a rim of accent light.
    for (const t of trees) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(t.x + 5, t.y + 6, t.r, t.r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f2a18';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = def.accent;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.arc(t.x + t.r * 0.45, t.y + t.r * 0.4, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // Grandstand beside the start straight.
    const s0 = track.samples[0];
    const gx = s0.x - Math.sin(s0.angle) * (TRACK_HALF + 74);
    const gy = s0.y + Math.cos(s0.angle) * (TRACK_HALF + 74);
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(s0.angle);
    ctx.fillStyle = '#17141f';
    ctx.fillRect(-110, -26, 220, 52);
    ctx.fillStyle = def.accent;
    ctx.fillRect(-110, -26, 220, 10);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 15px ${BODY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(def.name, 0, 8);
    ctx.restore();
  }

  function drawSkids(marks) {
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

  function drawCar(car) {
    const len = 46;
    const wid = 26;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Neon underglow.
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
    glow.addColorStop(0, car.def.color + '66');
    glow.addColorStop(1, car.def.color + '00');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fill();
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    roundRect(ctx, -len / 2 + 3, -wid / 2 + 4, len, wid, 9);
    ctx.fill();
    // Body with a tapered nose.
    ctx.fillStyle = car.def.dark;
    roundRect(ctx, -len / 2, -wid / 2, len, wid, 9);
    ctx.fill();
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    ctx.moveTo(-len / 2 + 2, -wid / 2 + 2);
    ctx.lineTo(len / 2 - 9, -wid / 2 + 2);
    ctx.lineTo(len / 2, 0);
    ctx.lineTo(len / 2 - 9, wid / 2 - 2);
    ctx.lineTo(-len / 2 + 2, wid / 2 - 2);
    ctx.closePath();
    ctx.fill();
    // Centre stripe.
    ctx.fillStyle = car.def.accent;
    ctx.fillRect(-len / 2 + 4, -3, len - 16, 6);
    // Cockpit + windshield.
    ctx.fillStyle = '#101018';
    roundRect(ctx, -7, -9, 14, 18, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(180,220,255,0.9)';
    ctx.fillRect(4, -8, 6, 16);
    // Rear wing.
    ctx.fillStyle = car.def.dark;
    ctx.fillRect(-len / 2 - 1, -wid / 2 - 2, 5, wid + 4);
    // Boost flame + speed streaks.
    if (car.boost > 0) {
      ctx.fillStyle = '#ffd23e';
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
    if (car.isPlayer) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(car.x, car.y - 34);
      ctx.lineTo(car.x - 8, car.y - 48);
      ctx.lineTo(car.x + 8, car.y - 48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  function drawParticles(particles) {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(10,8,16,0.78)';
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawHUD(view) {
    const p = view.player;
    const order = view.order;
    const pos = order.indexOf(p) + 1;
    const lap = Math.min(p.lap, LAPS);
    ctx.textBaseline = 'alphabetic';

    // Top-left: position + lap + championship points.
    panel(16, 14, 244, view.mode === 'champ' ? 118 : 96);
    ctx.fillStyle = '#ffd23e';
    ctx.font = `32px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`P${pos}`, 32, 52);
    ctx.fillStyle = '#ffffff';
    ctx.font = `26px ${FONT}`;
    ctx.fillText(`LAP ${lap}/${LAPS}`, 100, 52);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `15px ${BODY}`;
    ctx.fillText(p.finished ? 'FINISHED' : `GATE ${Math.min(p.gate, GATES)}/${GATES}`, 32, 86);
    ctx.fillStyle = p.offTrack && !p.finished ? '#ff9a3d' : 'rgba(255,255,255,0.55)';
    ctx.fillText(p.offTrack && !p.finished ? 'OFF TRACK — SLOW' : def.name, 128, 86);
    if (view.mode === 'champ') {
      ctx.fillStyle = '#ffd23e';
      ctx.font = `15px ${BODY}`;
      ctx.fillText(`CHAMPIONSHIP PTS ${view.points.YOU}  ·  RACE ${view.raceIndex + 1}/3`, 32, 110);
    }

    // Top-centre: race clock + lap times.
    panel(W / 2 - 150, 14, 300, 96);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `26px ${FONT}`;
    ctx.fillText(fmtTime(view.elapsed), W / 2, 50);
    ctx.font = `14px ${BODY}`;
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText(
      `LAST ${p.lastLap ? fmtTime(p.lastLap) : '--:--.---'}   BEST ${p.bestLap ? fmtTime(p.bestLap) : '--:--.---'}`,
      W / 2,
      82,
    );

    // Minimap, top-right, with every car as a dot.
    panel(mini.x, mini.y, mini.w, mini.h);
    ctx.strokeStyle = def.accent;
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    miniPts.forEach((pt, i) => {
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.globalAlpha = 1;
    for (const car of view.cars) {
      const mx = mini.x + 8 + (car.x / 2600) * (mini.w - 16);
      const my = mini.y + 8 + (car.y / 1800) * (mini.h - 16);
      ctx.fillStyle = car.def.color;
      ctx.beginPath();
      ctx.arc(mx, my, car.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    // Bottom-left: speedometer.
    panel(16, H - 112, 216, 96);
    ctx.textAlign = 'left';
    ctx.fillStyle = p.boost > 0 ? '#ffd23e' : '#ffffff';
    ctx.font = `48px ${FONT}`;
    ctx.fillText(String(Math.round(Math.abs(p.speed) * 0.42)), 32, H - 44);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `15px ${BODY}`;
    ctx.fillText('km/h', 140, H - 44);
    ctx.fillStyle = p.boost > 0 ? '#ffd23e' : 'rgba(255,255,255,0.55)';
    ctx.fillText(p.boost > 0 ? 'BOOST!' : 'SPEED', 32, H - 24);

    // Bottom-centre: lap progress bar with a tick per car.
    const bw = 420;
    const bx = W / 2 - bw / 2;
    const by = H - 44;
    panel(bx - 12, by - 18, bw + 24, 52);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    roundRect(ctx, bx, by, bw, 10, 5);
    ctx.fill();
    for (const car of view.cars) {
      const frac = Math.max(0, Math.min(1, car.totalProgress / (track.length * LAPS)));
      const cx = bx + frac * bw;
      ctx.fillStyle = car.def.color;
      ctx.beginPath();
      ctx.arc(cx, by + 5, car.isPlayer ? 7 : 5, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = `13px ${BODY}`;
    ctx.textAlign = 'center';
    ctx.fillText('RACE PROGRESS', W / 2, by + 26);

    // Bottom-right: controls reminder.
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `13px ${BODY}`;
    ctx.fillText('Arrows / WASD drive · Space brake · P pause · M mute', W - 16, H - 18);

    // Centre messages.
    if (view.screen === 'countdown') {
      const lit = view.countdownLit;
      for (let i = 0; i < 3; i++) {
        const cx = W / 2 - 66 + i * 66;
        const cy = 190;
        ctx.fillStyle = 'rgba(10,8,16,0.78)';
        ctx.beginPath();
        ctx.arc(cx, cy, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = i < lit ? '#ff2e2e' : 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.arc(cx, cy, 19, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = `22px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('GET READY…', W / 2, 250);
    }
    if (view.goFlash > 0) {
      ctx.globalAlpha = Math.min(1, view.goFlash);
      ctx.fillStyle = '#ffd23e';
      ctx.font = `64px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('GO!', W / 2, 250);
      ctx.globalAlpha = 1;
    }
    if (view.wrongWay) {
      ctx.fillStyle = '#ff5a3c';
      ctx.font = `30px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('⚠ WRONG WAY', W / 2, 300);
    }
    if (view.screen === 'paused') {
      ctx.fillStyle = 'rgba(10,8,16,0.55)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ffffff';
      ctx.font = `44px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', W / 2, H / 2 - 8);
      ctx.font = `18px ${BODY}`;
      ctx.fillText('Press P to resume · R to restart', W / 2, H / 2 + 28);
    }
  }

  function menuRow(y, key, title, sub, active) {
    panel(W / 2 - 330, y, 660, 64);
    ctx.textAlign = 'left';
    ctx.fillStyle = active ? '#ffd23e' : 'rgba(255,255,255,0.85)';
    ctx.font = `24px ${FONT}`;
    ctx.fillText(key, W / 2 - 306, y + 41);
    ctx.fillStyle = '#ffffff';
    ctx.font = `22px ${FONT}`;
    ctx.fillText(title, W / 2 - 264, y + 30);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = `15px ${BODY}`;
    ctx.fillText(sub, W / 2 - 264, y + 53);
  }

  function drawTitle(view) {
    ctx.fillStyle = 'rgba(8,5,14,0.52)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff7a2f';
    ctx.font = `28px ${FONT}`;
    ctx.fillText('★ EMBER PEAK ★', W / 2, 92);
    ctx.fillStyle = '#ffffff';
    ctx.font = `72px ${FONT}`;
    ctx.fillText('GRAND PRIX', W / 2, 162);
    ctx.font = `19px ${BODY}`;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText('8 cars · 3 night circuits · one champion', W / 2, 198);
    menuRow(232, '1', 'CHAMPIONSHIP', 'Race all 3 tracks — points 10-8-6-5-4-3-2-1', true);
    menuRow(306, '2', 'EMBER PEAK', 'Volcano night circuit — lava glow, hairpin, sweeper', false);
    menuRow(380, '3', 'TIDAL REEF', 'Coastal twist — S-curves over the lagoon', false);
    menuRow(454, '4', 'NEON QUAY', 'Harbour sprint — long straights, late braking', false);
    const pulse = 0.65 + 0.35 * Math.sin(view.demoTime * 3.2);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffd23e';
    ctx.font = `22px ${FONT}`;
    ctx.textAlign = 'center'; // menuRow leaves it 'left'; reset explicitly
    ctx.fillText('PRESS 1-4 TO RACE  ·  ARROWS / WASD TO DRIVE', W / 2, 566);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = `14px ${BODY}`;
    ctx.fillText('An original game — no network, no downloads, just the track.', W / 2, H - 24);
  }

  function drawStandings(view, champion) {
    ctx.fillStyle = 'rgba(8,5,14,0.6)';
    ctx.fillRect(0, 0, W, H);
    const order = view.standingsOrder;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = `48px ${FONT}`;
    ctx.fillText(champion ? '🏆 CHAMPION 🏆' : `AFTER RACE ${view.raceIndex + 1} OF 3`, W / 2, 120);
    ctx.fillStyle = '#ffffff';
    ctx.font = `19px ${BODY}`;
    ctx.fillText(
      champion
        ? `${order[0].name} takes the Ember Peak GP crown`
        : `${view.trackDef.name} is done — the title race is wide open`,
      W / 2,
      158,
    );
    const tw = 560;
    const tx = W / 2 - tw / 2;
    let ty = 190;
    panel(tx, ty, tw, 46 + order.length * 44);
    ctx.font = `18px ${FONT}`;
    order.forEach((row, i) => {
      const y = ty + 34 + i * 44;
      ctx.textAlign = 'left';
      ctx.fillStyle = row.color;
      ctx.fillText(`P${i + 1}`, tx + 22, y);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(row.name + (row.isPlayer ? '  ★' : ''), tx + 78, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(`${row.pts} PTS`, tx + tw - 22, y);
      if (i < order.length - 1) {
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.beginPath();
        ctx.moveTo(tx + 16, y + 12);
        ctx.lineTo(tx + tw - 16, y + 12);
        ctx.stroke();
      }
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = `22px ${FONT}`;
    const pulse = 0.65 + 0.35 * Math.sin(view.demoTime * 3.2);
    ctx.globalAlpha = pulse;
    ctx.fillText(
      champion ? 'PRESS R TO RACE AGAIN' : `PRESS SPACE — NEXT: ${TRACKS[(view.raceIndex + 1) % 3].name}`,
      W / 2,
      ty + 46 + order.length * 44 + 44,
    );
    ctx.globalAlpha = 1;
  }

  function drawFinish(view) {
    ctx.fillStyle = 'rgba(8,5,14,0.6)';
    ctx.fillRect(0, 0, W, H);
    const order = view.order;
    const p = view.player;
    const pos = order.indexOf(p) + 1;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = `52px ${FONT}`;
    ctx.fillText(pos === 1 ? '🏆 YOU WIN!' : `FINISH — P${pos}`, W / 2, 132);
    ctx.fillStyle = '#ffffff';
    ctx.font = `19px ${BODY}`;
    ctx.fillText(
      `${view.trackDef.name}  ·  Race time ${fmtTime(view.elapsed)}  ·  Best lap ${p.bestLap ? fmtTime(p.bestLap) : '—'}`,
      W / 2,
      170,
    );
    const tw = 600;
    const tx = W / 2 - tw / 2;
    let ty = 200;
    panel(tx, ty, tw, 46 + order.length * 44);
    ctx.font = `18px ${FONT}`;
    order.forEach((car, i) => {
      const y = ty + 34 + i * 44;
      ctx.textAlign = 'left';
      ctx.fillStyle = car.def.color;
      ctx.fillText(`P${i + 1}`, tx + 22, y);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(car.name + (car.isPlayer ? '  ★' : ''), tx + 78, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText(car.finished ? fmtTime(car.finishTime) : 'DNF', tx + tw - 22, y);
      if (i < order.length - 1) {
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.beginPath();
        ctx.moveTo(tx + 16, y + 12);
        ctx.lineTo(tx + tw - 16, y + 12);
        ctx.stroke();
      }
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = `22px ${FONT}`;
    const pulse = 0.65 + 0.35 * Math.sin(view.demoTime * 3.2);
    ctx.globalAlpha = pulse;
    ctx.fillText('PRESS R TO RACE AGAIN', W / 2, ty + 46 + order.length * 44 + 44);
    ctx.globalAlpha = 1;
  }

  function draw(view) {
    const cam = view.camera;
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    ctx.translate(W / 2, H / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);
    drawGround();
    drawTrack();
    drawDecorations(view.demoTime);
    drawSkids(view.skidMarks);
    for (const car of view.cars) drawCar(car);
    drawParticles(view.particles);
    ctx.restore();
    ctx.drawImage(vignette, 0, 0);
    if (view.screen === 'title') drawTitle(view);
    else if (view.screen === 'standings') drawStandings(view, false);
    else if (view.screen === 'champion') drawStandings(view, true);
    else {
      drawHUD(view);
      if (view.screen === 'finished') drawFinish(view);
    }
  }

  return { draw, setTrack };
}

export function fmtTime(t) {
  if (t === null || t === undefined || Number.isNaN(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}
