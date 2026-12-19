// Travelling salesman by simulated annealing, pure.
// - Move: 2-opt (reverse a stretch of the tour), which uncrosses crossing edges. Δ computed from 4 edges, O(1).
// - Accept a worse tour with probability exp(−Δ/T) (Kirkpatrick, Gelatt & Vecchi, Science 1983); T cools geometrically.
// - Circle layout has a known optimum (the polygon), used to check the result.
import { rng } from '../../assets/rand.mjs';

export function cities(n, layout = 'random', seed = 1) {
  const r = rng(seed), pts = [];
  if (layout === 'circle') for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; pts.push([0.5 + 0.42 * Math.cos(a), 0.5 + 0.42 * Math.sin(a)]); }
  else if (layout === 'clusters') {
    const cs = Array.from({ length: 6 }, () => [0.15 + r() * 0.7, 0.15 + r() * 0.7]);
    for (let i = 0; i < n; i++) { const c = cs[i % 6], a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.09; pts.push([c[0] + d * Math.cos(a), c[1] + d * Math.sin(a)]); }
  } else for (let i = 0; i < n; i++) pts.push([0.04 + r() * 0.92, 0.04 + r() * 0.92]);
  if (layout === 'circle') { for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pts[i], pts[j]] = [pts[j], pts[i]]; } }
  return pts;
}

const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function length(pts, tour) { let s = 0; for (let i = 0; i < tour.length; i++) s += d(pts[tour[i]], pts[tour[(i + 1) % tour.length]]); return s; }

export function create(pts, { t0 = 0.1, cooling = 0.99995, seed = 1 } = {}) {
  const tour = pts.map((_, i) => i);
  return { pts, tour, len: length(pts, tour), best: tour.slice(), bestLen: length(pts, tour), T: t0, cooling, r: rng(seed), iter: 0, accepted: 0 };
}

/** Change in length if tour[i+1..j] is reversed (i < j). */
export function delta(pts, tour, i, j) {
  const n = tour.length, a = pts[tour[i]], b = pts[tour[(i + 1) % n]], c = pts[tour[j]], e = pts[tour[(j + 1) % n]];
  return d(a, c) + d(b, e) - d(a, b) - d(c, e);
}

export function step(S, iters = 1000) {
  const n = S.tour.length;
  for (let k = 0; k < iters; k++) {
    let i = Math.floor(S.r() * n), j = Math.floor(S.r() * n);
    if (i > j) [i, j] = [j, i];
    if (j - i < 1 || (i === 0 && j === n - 1)) continue;
    const dl = delta(S.pts, S.tour, i, j);
    if (dl < 0 || S.r() < Math.exp(-dl / S.T)) {
      for (let a = i + 1, b = j; a < b; a++, b--) [S.tour[a], S.tour[b]] = [S.tour[b], S.tour[a]];
      S.len += dl; S.accepted++;
      if (S.len < S.bestLen - 1e-12) { S.bestLen = S.len; S.best = S.tour.slice(); }
    }
    S.T = Math.max(1e-6, S.T * S.cooling); S.iter++;
  }
  return S;
}

export function nearestNeighbour(pts) {
  const left = new Set(pts.map((_, i) => i)), tour = [0]; left.delete(0);
  while (left.size) { const last = pts[tour.at(-1)]; let bi = -1, bd = Infinity; for (const i of left) { const v = d(last, pts[i]); if (v < bd) { bd = v; bi = i; } } tour.push(bi); left.delete(bi); }
  return tour;
}

export const circleOptimum = (n) => 2 * n * 0.42 * Math.sin(Math.PI / n);
