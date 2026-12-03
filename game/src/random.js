// Seeded chance, so the scenery, the demo traffic and the screenshot
// scenes come out the same on every load with the same seed. A tiny
// xorshift generator: cheap, deterministic, good enough for decoration.

export function makeSeeded(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return function next() {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

export function choice(rng, list) {
  return list[Math.floor(rng() * list.length)];
}
