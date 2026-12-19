// Seeded randomness, pure (no DOM) so labs and tests share it.
// - rng(seed): mulberry32, reproducible uniform [0,1).
// - normal(r): Box-Muller standard normal from a uniform source.
// - exp(r, rate): exponential waiting time.

export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normal(r) {
  let u = 0;
  while (u === 0) u = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

export const exp = (r, rate) => -Math.log(1 - r()) / rate;
