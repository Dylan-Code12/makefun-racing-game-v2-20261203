// Ember Peak GP — every number the game runs on, kept in one file.
// Three night circuits, an eight-car field, the driving model and the
// championship scoring. This file never draws or moves anything: it
// only states the numbers, and the rest of the code reads them.

export const WORLD = { wide: 2600, tall: 1800 };

// One championship is three races, one per circuit, in this order. A
// circuit is a closed loop of points with its own look, so a single
// frame reads as a different place at night.
export const TRACKS = [
  {
    name: 'EMBER PEAK',
    short: 'EMBER',
    line: 'Volcano night circuit — lava glow, hairpin, fast sweeper',
    accent: '#ff7a2f',
    glow: '#ff5a1f',
    groundA: '#1c1018',
    groundB: '#2a1420',
    mood: 'volcano',
    points: [
      { x: 500, y: 1400 },
      { x: 1050, y: 1460 },
      { x: 1650, y: 1380 },
      { x: 2100, y: 1140 },
      { x: 2290, y: 780 },
      { x: 2100, y: 430 },
      { x: 1580, y: 300 },
      { x: 1080, y: 390 },
      { x: 700, y: 300 },
      { x: 360, y: 560 },
      { x: 300, y: 960 },
    ],
  },
  {
    name: 'TIDAL REEF',
    short: 'REEF',
    line: 'Coastal twist — S-curves over the lagoon, no room to relax',
    accent: '#22d3ee',
    glow: '#0ea5c4',
    groundA: '#081a22',
    groundB: '#0d2a33',
    mood: 'lagoon',
    points: [
      { x: 420, y: 1500 },
      { x: 900, y: 1560 },
      { x: 1400, y: 1480 },
      { x: 1900, y: 1560 },
      { x: 2250, y: 1300 },
      { x: 2180, y: 950 },
      { x: 1800, y: 820 },
      { x: 1500, y: 1020 },
      { x: 1150, y: 820 },
      { x: 800, y: 900 },
      { x: 560, y: 1150 },
      { x: 380, y: 1250 },
    ],
  },
  {
    name: 'NEON QUAY',
    short: 'QUAY',
    line: 'Harbour sprint — long straights, late braking, neon docks',
    accent: '#ff4fd8',
    glow: '#c026d3',
    groundA: '#120e20',
    groundB: '#1e1433',
    mood: 'docks',
    points: [
      { x: 380, y: 1420 },
      { x: 1100, y: 1500 },
      { x: 1900, y: 1460 },
      { x: 2280, y: 1150 },
      { x: 2200, y: 700 },
      { x: 1750, y: 420 },
      { x: 1100, y: 380 },
      { x: 600, y: 480 },
      { x: 340, y: 800 },
      { x: 420, y: 1100 },
    ],
  },
];

export const LANE_W = 124;
export const HALF_LANE = LANE_W / 2;
export const ROUNDS = 3;
export const GATES = 8;
export const PER_SPAN = 64;

// Points by finishing place, eight cars: first takes ten, last takes one.
export const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];

// Gold chevron pads sit at these fractions of a lap.
export const PAD_AT = [0.16, 0.5, 0.84];

// The field. The first entry is the human player; the rest drive
// themselves. `clip` is each rival's share of top speed on a straight.
export const RACERS = [
  { call: 'YOU', coat: '#ff2e3d', trim: '#8f1218', band: '#ffd23e', isYou: true, clip: 1.0 },
  { call: 'MARA', coat: '#19b8a6', trim: '#0d6e63', band: '#ffffff', isYou: false, clip: 0.99 },
  { call: 'JUNO', coat: '#f2a007', trim: '#9c6400', band: '#222222', isYou: false, clip: 0.975 },
  { call: 'VEX', coat: '#8a5cf6', trim: '#4c2f9e', band: '#ffffff', isYou: false, clip: 0.965 },
  { call: 'KAI', coat: '#7dff2e', trim: '#3f8f0e', band: '#10240a', isYou: false, clip: 0.955 },
  { call: 'NOVA', coat: '#22d3ee', trim: '#0e7490', band: '#ffffff', isYou: false, clip: 0.945 },
  { call: 'ORIN', coat: '#ff4fd8', trim: '#9d0d85', band: '#ffffff', isYou: false, clip: 0.935 },
  { call: 'ZED', coat: '#f2f2f2', trim: '#8a8a8a', band: '#e5322d', isYou: false, clip: 0.925 },
];

// Driving model, in world pixels and seconds.
export const DRIVE = {
  push: 430, // px/s^2 at full throttle
  stop: 900, // px/s^2
  rev: 260,
  max: 625, // px/s on the road
  maxRev: 170,
  maxDirt: 250, // px/s off the road
  wind: 0.32, // proportional drag, 1/s
  scrub: 26, // px/s^2 rolling resistance
  turnLow: 2.3, // rad/s when crawling
  turnHigh: 1.15, // rad/s at full speed
  padPush: 520,
  padMax: 790,
  padTime: 1.25, // seconds of boost from one pad
  size: 19,
  kmhPer: 0.42, // speedometer: 1 world px/s reads as this many km/h
};

export const LIGHT_SECS = 3;
export const SEED = 1;
