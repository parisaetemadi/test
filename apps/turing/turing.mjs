// Gray–Scott reaction–diffusion, pure.
// - Two chemicals: U is fed in at rate F, V eats U (U + 2V → 3V) and is removed at rate F + k.
// - 9-point Laplacian (weights 0.2 edge, 0.05 corner, −1 centre) on a wrapping grid, as in
//   Karl Sims' reaction–diffusion tutorial; Du = 1.0, Dv = 0.5, dt = 1.
// - Presets: (F, k) points from Pearson, "Complex patterns in a simple system", Science 261 (1993),
//   at the coordinates commonly used to reproduce his classes.

export const PRESETS = {
  Coral: [0.0545, 0.062],
  Mitosis: [0.0367, 0.0649],
  Spots: [0.03, 0.062],
  Worms: [0.078, 0.061],
  Maze: [0.029, 0.057],
  Holes: [0.039, 0.058],
  Waves: [0.014, 0.045],
};

export function createGrid(w, h) {
  const u = new Float32Array(w * h).fill(1);
  const v = new Float32Array(w * h);
  return { w, h, u, v, u2: new Float32Array(w * h), v2: new Float32Array(w * h) };
}

/** Add V (and remove U) in a disc — how patterns are seeded and painted. */
export function paint(g, cx, cy, r, amount = 1) {
  const { w, h } = g;
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    if (x * x + y * y > r * r) continue;
    const i = ((cy + y + h) % h) * w + ((cx + x + w) % w);
    g.v[i] = Math.min(1, g.v[i] + amount);
    g.u[i] = Math.max(0, g.u[i] - amount * 0.5);
  }
}

export function step(g, F, k, iters = 1, Du = 1.0, Dv = 0.5) {
  const { w, h } = g;
  for (let it = 0; it < iters; it++) {
    const { u, v, u2, v2 } = g;
    for (let y = 0; y < h; y++) {
      const ym = ((y - 1 + h) % h) * w, y0 = y * w, yp = ((y + 1) % h) * w;
      for (let x = 0; x < w; x++) {
        const xm = (x - 1 + w) % w, xp = (x + 1) % w;
        const i = y0 + x;
        const lu = 0.2 * (u[y0 + xm] + u[y0 + xp] + u[ym + x] + u[yp + x]) + 0.05 * (u[ym + xm] + u[ym + xp] + u[yp + xm] + u[yp + xp]) - u[i];
        const lv = 0.2 * (v[y0 + xm] + v[y0 + xp] + v[ym + x] + v[yp + x]) + 0.05 * (v[ym + xm] + v[ym + xp] + v[yp + xm] + v[yp + xp]) - v[i];
        const uvv = u[i] * v[i] * v[i];
        u2[i] = u[i] + Du * lu - uvv + F * (1 - u[i]);
        v2[i] = v[i] + Dv * lv + uvv - (F + k) * v[i];
      }
    }
    g.u = u2; g.v = v2; g.u2 = u; g.v2 = v;
  }
}

export const total = (arr) => { let s = 0; for (const x of arr) s += x; return s; };
