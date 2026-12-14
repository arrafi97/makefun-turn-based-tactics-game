// A tiny seeded random generator (mulberry32) so a battle can be replayed
// from its seed and the staged screenshots always roll the same dice.

export function makeRandom(seed) {
  let state = (seed >>> 0) || 1;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (n) => Math.floor(next() * n),
    chance: (percent) => next() * 100 < percent,
    pick: (list) => list[Math.floor(next() * list.length)],
  };
}

export function seedFromUrl(search) {
  const raw = new URLSearchParams(search).get('seed');
  const seed = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(seed) && seed > 0 ? seed : 20261214;
}
