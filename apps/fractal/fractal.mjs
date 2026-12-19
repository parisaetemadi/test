// Mandelbrot & Julia maths, pure (the page renders the same iteration in a WebGL shader).
// - escape(): iterate z ← z² + c from z0; returns smooth iteration count μ = n + 1 − log2(log|z|) or Infinity if bounded.
// - orbit(): the sequence of z values, for drawing a point's path.
// - inCardioid/inBulb: exact tests for the two biggest interior regions (skip work; also a check for tests).
// - Bookmarks are well-known coordinates (Seahorse Valley, Elephant Valley, etc.).

export function escape(cx, cy, maxIter = 500, zx = 0, zy = 0, bail = 256) {
  for (let n = 0; n < maxIter; n++) {
    const x2 = zx * zx, y2 = zy * zy;
    if (x2 + y2 > bail) return n + 1 - Math.log2(Math.log(Math.sqrt(x2 + y2)));
    zy = 2 * zx * zy + cy;
    zx = x2 - y2 + cx;
  }
  return Infinity;
}

export function orbit(cx, cy, n = 60, zx = 0, zy = 0) {
  const pts = [[zx, zy]];
  for (let i = 0; i < n; i++) {
    [zx, zy] = [zx * zx - zy * zy + cx, 2 * zx * zy + cy];
    pts.push([zx, zy]);
    if (zx * zx + zy * zy > 16) break;
  }
  return pts;
}

export function inCardioid(x, y) {
  const q = (x - 0.25) ** 2 + y * y;
  return q * (q + (x - 0.25)) <= 0.25 * y * y;
}
export const inBulb = (x, y) => (x + 1) ** 2 + y * y <= 1 / 16;

/** Period of the attracting cycle for interior c (1 = main cardioid, 2 = big bulb, …), or 0 if none found. */
export function period(cx, cy, settle = 2000, maxP = 64, eps = 1e-9) {
  let zx = 0, zy = 0;
  for (let i = 0; i < settle; i++) { [zx, zy] = [zx * zx - zy * zy + cx, 2 * zx * zy + cy]; if (zx * zx + zy * zy > 4) return 0; }
  const x0 = zx, y0 = zy;
  for (let p = 1; p <= maxP; p++) {
    [zx, zy] = [zx * zx - zy * zy + cx, 2 * zx * zy + cy];
    if (Math.hypot(zx - x0, zy - y0) < eps) return p;
  }
  return 0;
}

export const BOOKMARKS = [
  { name: 'Whole set', x: -0.6, y: 0, zoom: 1 },
  { name: 'Seahorse Valley', x: -0.7453, y: 0.1127, zoom: 180 },
  { name: 'Elephant Valley', x: 0.2925, y: 0.0161, zoom: 120 },
  { name: 'Triple spiral', x: -0.088, y: 0.654, zoom: 90 },
  { name: 'Mini Mandelbrot', x: -1.7687, y: 0.0017, zoom: 140 },
  { name: 'Lightning', x: -0.170337, y: -1.06506, zoom: 2500 },
];

/** Palettes as arrays of [r,g,b] stops in 0–1, sampled cyclically by smooth iteration count. */
export const PALETTES = {
  Ocean: [[0, 0.03, 0.1], [0.05, 0.35, 0.7], [0.6, 0.85, 1], [1, 1, 1], [0.95, 0.65, 0.1], [0.2, 0.05, 0]],
  Ember: [[0, 0, 0], [0.45, 0.05, 0.05], [0.95, 0.4, 0.05], [1, 0.9, 0.5], [1, 1, 1], [0.3, 0.1, 0.3]],
  Ink: [[1, 1, 1], [0.1, 0.1, 0.1], [1, 1, 1], [0.4, 0.4, 0.4]],
  Aurora: [[0.02, 0.02, 0.08], [0.1, 0.6, 0.45], [0.55, 0.95, 0.6], [0.6, 0.3, 0.9], [0.05, 0.05, 0.2]],
};

export function samplePalette(stops, t) {
  const n = stops.length, u = ((t % 1) + 1) % 1 * n, i = Math.floor(u), f = u - i;
  const a = stops[i % n], b = stops[(i + 1) % n];
  return a.map((v, k) => v + (b[k] - v) * f);
}
