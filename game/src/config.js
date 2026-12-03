// Ember Peak GP — every number the game runs on, in one place.
// The three night circuits, the eight-car field, the driving model and
// the championship scoring. Nothing here draws or moves anything; it
// just says what the numbers are so the rest of the code can read them.

export const ARENA = { w: 2600, h: 1800 };

// One championship = three races, one per circuit, in this order. Each
// circuit is a closed loop of waypoints with its own look, so a single
// screenshot reads as a different place at night.
export const CIRCUITS = [
  {
    label: 'EMBER PEAK',
    code: 'EMBER',
    blurb: 'Volcano night circuit — lava glow, hairpin, fast sweeper',
    hue: '#ff7a2f',
    ember: '#ff5a1f',
    soilTop: '#1c1018',
    soilBottom: '#2a1420',
    scene: 'volcano',
    stops: [
      [500, 1400],
      [1050, 1460],
      [1650, 1380],
      [2100, 1140],
      [2290, 780],
      [2100, 430],
      [1580, 300],
      [1080, 390],
      [700, 300],
      [360, 560],
      [300, 960],
    ],
  },
  {
    label: 'TIDAL REEF',
    code: 'REEF',
    blurb: 'Coastal twist — S-curves over the lagoon, no room to relax',
    hue: '#22d3ee',
    ember: '#0ea5c4',
    soilTop: '#081a22',
    soilBottom: '#0d2a33',
    scene: 'lagoon',
    stops: [
      [420, 1500],
      [900, 1560],
      [1400, 1480],
      [1900, 1560],
      [2250, 1300],
      [2180, 950],
      [1800, 820],
      [1500, 1020],
      [1150, 820],
      [800, 900],
      [560, 1150],
      [380, 1250],
    ],
  },
  {
    label: 'NEON QUAY',
    code: 'QUAY',
    blurb: 'Harbour sprint — long straights, late braking, neon docks',
    hue: '#ff4fd8',
    ember: '#c026d3',
    soilTop: '#120e20',
    soilBottom: '#1e1433',
    scene: 'docks',
    stops: [
      [380, 1420],
      [1100, 1500],
      [1900, 1460],
      [2280, 1150],
      [2200, 700],
      [1750, 420],
      [1100, 380],
      [600, 480],
      [340, 800],
      [420, 1100],
    ],
  },
];

export const ROAD_W = 124;
export const ROAD_HALF = ROAD_W / 2;
export const LAPS = 3;
export const CHECKPOINTS = 8;
export const SAMPLES_PER_SPAN = 64;

// Points by finishing place, eight cars: first takes ten, last takes one.
export const SCORES = [10, 8, 6, 5, 4, 3, 2, 1];

// Gold chevron pads sit at these fractions of a lap.
export const PAD_SPOTS = [0.16, 0.5, 0.84];

// The field. The first entry is the human player; the rest drive
// themselves. `pace` is each rival's share of top speed on a straight.
export const DRIVERS = [
  { tag: 'YOU', paint: '#ff2e3d', shade: '#8f1218', stripe: '#ffd23e', human: true, pace: 1.0 },
  { tag: 'MARA', paint: '#19b8a6', shade: '#0d6e63', stripe: '#ffffff', human: false, pace: 0.99 },
  { tag: 'JUNO', paint: '#f2a007', shade: '#9c6400', stripe: '#222222', human: false, pace: 0.975 },
  { tag: 'VEX', paint: '#8a5cf6', shade: '#4c2f9e', stripe: '#ffffff', human: false, pace: 0.965 },
  { tag: 'KAI', paint: '#7dff2e', shade: '#3f8f0e', stripe: '#10240a', human: false, pace: 0.955 },
  { tag: 'NOVA', paint: '#22d3ee', shade: '#0e7490', stripe: '#ffffff', human: false, pace: 0.945 },
  { tag: 'ORIN', paint: '#ff4fd8', shade: '#9d0d85', stripe: '#ffffff', human: false, pace: 0.935 },
  { tag: 'ZED', paint: '#f2f2f2', shade: '#8a8a8a', stripe: '#e5322d', human: false, pace: 0.925 },
];

// Driving model, in world pixels and seconds.
export const TUNE = {
  thrust: 430, // px/s^2 at full throttle
  brakes: 900, // px/s^2
  reverse: 260,
  top: 625, // px/s on the road
  topBack: 170,
  topOff: 250, // px/s off the road
  drag: 0.32, // proportional drag, 1/s
  roll: 26, // px/s^2 rolling resistance
  steerSlow: 2.3, // rad/s when crawling
  steerFast: 1.15, // rad/s at full speed
  boostThrust: 520,
  boostTop: 790,
  boostSecs: 1.25, // seconds of boost from one pad
  radius: 19,
  kmh: 0.42, // speedometer: 1 world px/s reads as this many km/h
};

export const COUNTDOWN_SECS = 3;
export const SEED = 1;
