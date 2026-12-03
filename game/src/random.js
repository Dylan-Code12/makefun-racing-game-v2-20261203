// Seeded chance, so the scenery, the demo traffic and the screenshot
// scenes come out the same on every load with the same seed. A tiny
// xorshift generator: cheap, deterministic, good enough for decoration.

export function seedRng(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return function draw() {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}
