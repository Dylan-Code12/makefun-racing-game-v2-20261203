// Ember Peak GP — tuning, the three circuits and the eight-car field.
// One job: every number the rest of the game reads, in one place.

export const WORLD = { width: 2600, height: 1800 };

// The championship runs three night circuits, one race each. Every track
// is its own closed loop with its own palette, so a single screenshot
// reads as a different place.
export const TRACKS = [
  {
    name: 'EMBER PEAK',
    short: 'EMBER',
    tagline: 'Volcano night circuit — lava glow, hairpin, fast sweeper',
    accent: '#ff7a2f',
    glow: '#ff5a1f',
    groundTop: '#1c1018',
    groundBottom: '#2a1420',
    decor: 'volcano',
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
    tagline: 'Coastal twist — S-curves over the lagoon, no room to relax',
    accent: '#22d3ee',
    glow: '#0ea5c4',
    groundTop: '#081a22',
    groundBottom: '#0d2a33',
    decor: 'lagoon',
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
    tagline: 'Harbour sprint — long straights, late braking, neon docks',
    accent: '#ff4fd8',
    glow: '#c026d3',
    groundTop: '#120e20',
    groundBottom: '#1e1433',
    decor: 'docks',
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

export const TRACK_WIDTH = 124;
export const TRACK_HALF = TRACK_WIDTH / 2;
export const LAPS = 3;
export const GATES = 8;
export const SAMPLES_PER_SEGMENT = 64;

// Championship points by finishing position (8 cars): 10-8-6-5-4-3-2-1.
export const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];

// Gold chevron boost pads: fractions of lap distance along the track.
export const BOOST_FRACTIONS = [0.16, 0.5, 0.84];

// The eight cars. The player is first; the rest are AI rivals.
export const CARS = [
  { name: 'YOU', color: '#ff2e3d', dark: '#8f1218', accent: '#ffd23e', isPlayer: true, skill: 1.0 },
  { name: 'MARA', color: '#19b8a6', dark: '#0d6e63', accent: '#ffffff', isPlayer: false, skill: 0.99 },
  { name: 'JUNO', color: '#f2a007', dark: '#9c6400', accent: '#222222', isPlayer: false, skill: 0.975 },
  { name: 'VEX', color: '#8a5cf6', dark: '#4c2f9e', accent: '#ffffff', isPlayer: false, skill: 0.965 },
  { name: 'KAI', color: '#7dff2e', dark: '#3f8f0e', accent: '#10240a', isPlayer: false, skill: 0.955 },
  { name: 'NOVA', color: '#22d3ee', dark: '#0e7490', accent: '#ffffff', isPlayer: false, skill: 0.945 },
  { name: 'ORIN', color: '#ff4fd8', dark: '#9d0d85', accent: '#ffffff', isPlayer: false, skill: 0.935 },
  { name: 'ZED', color: '#f2f2f2', dark: '#8a8a8a', accent: '#e5322d', isPlayer: false, skill: 0.925 },
];

// Physics tuning (world px, seconds).
export const PHYSICS = {
  accel: 430, // px/s^2 at full throttle
  brake: 900, // px/s^2
  reverseAccel: 260,
  maxSpeed: 625, // px/s on tarmac
  maxReverse: 170,
  offTrackMax: 250, // px/s off the asphalt
  drag: 0.32, // 1/s proportional drag
  rolling: 26, // px/s^2 rolling resistance
  steerRate: 2.3, // rad/s at low speed
  steerAtSpeed: 1.15, // rad/s at top speed
  grip: 8.0, // how fast heading follows steering
  boostAccel: 520,
  boostMax: 790,
  boostTime: 1.25, // seconds of boost per pad
  carRadius: 19,
  // Display: 1 world px = 0.42 km/h on the speedometer.
  kmhPerPx: 0.42,
};

export const COUNTDOWN_SECONDS = 3;
export const DEFAULT_SEED = 1;
