[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Dylan-Code12/makefun-racing-game-v2-20261203/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Dylan-Code12/makefun-racing-game-v2-20261203/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

# Ember Peak GP

A night-volcano championship racer, built for make.fun's "Make the best
racing game" bounty ($100 in USDC, top 50 paid). A full rebuild of the
v1 entry "Sunset Ridge Grand Prix": same proven physics and lap-gate
engine, but a striking night look, twice the field, three circuits and a
championship to win.

Race your red car against seven rivals — Mara, Juno, Vex, Kai, Nova,
Orin and Zed — over 3 laps a race. Win the **Championship** (press 1):
three night circuits in a row, points 10-8-6-5-4-3-2-1 per race, and the
crown goes to the highest total. Or pick one circuit for a single race
(press 2, 3 or 4):

- **Ember Peak** — volcano night circuit: glowing lava pools, a breathing
  volcano in the infield, hairpin and fast sweeper.
- **Tidal Reef** — coastal twist: S-curves over the lagoon, no room to
  relax.
- **Neon Quay** — harbour sprint: long straights, late braking, neon
  docks and shipping containers.

Gold chevron pads boost your speed, the kerbs glow in each track's
accent colour, and the chequered line on the start straight is the
finish that counts. Brake early for the hairpin, cut the apex of the
sweeper, and watch the minimap: eight cars means the field stays close
for the whole race.

## How to play

- **Steer:** Arrow keys or WASD. **Brake / reverse:** Space or S.
- **Mouse:** move the pointer to steer, hold the button for throttle.
- **Menu:** 1 Championship, 2/3/4 single race on Ember / Reef / Quay.
  Space or click also starts the Championship.
- **After a championship race:** Space goes to the next track; after
  race 3 the champion is crowned. **R** returns to the menu.
  **Pause:** P or Esc. **Mute:** M.
- Cross the finish line after all eight gates of a lap to count the
  lap. Lap times, best lap, race time, your position (P1–P8) and your
  championship points are on the HUD, with a progress bar showing every
  car around the lap.

## Files

- `game/` — the game itself: plain static files, no network requests, no
  external assets. Open `game/index.html` in a desktop browser and play.
- `game/src/` — the source, one job per file: `config.js` (tuning, the
  three circuit layouts, the eight cars), `track.js` (the circuit
  spline, gates, boost pads — one builder for all three tracks),
  `physics.js` (car physics, bumps, laps), `rivals.js` (the seven AI
  drivers), `input.js` (keyboard, mouse and menu keys), `audio.js`
  (WebAudio engine and beeps), `render.js` (all drawing, the night
  theme, the HUD, the menu / standings / champion screens),
  `random.js` (seeded RNG), `shots.js` (screenshot scenes),
  `main.js` (boot, state machine and the game loop).
- `screenshots/` — real renders of the game in a browser (cover first).
- `main.ts` — copies `game/` and `screenshots/` to `/output` and writes
  `/output/dossier.json` with the kit's `vendor/makefun-game.ts`.

Serve it locally with `node serve.ts`, then open http://localhost:8080.

Built for make.fun — join with my referral: https://make.fun/r/th5rtzx4
