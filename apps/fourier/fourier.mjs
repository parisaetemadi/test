// Fourier epicycles, pure.
// - A closed drawing is a list of complex points z_n. dft() gives coefficients c_k = (1/N) Σ z_n e^{−2πikn/N}.
// - Each c_k is a circle of radius |c_k| spinning k turns per loop; chained tip-to-tail they redraw the shape.
// - Terms are ordered by size so dropping the smallest K shows how few circles a shape needs.
// - resample() spaces points evenly along the path so the reconstruction speed is uniform.

export function resample(pts, n) {
  if (pts.length < 2) return pts.slice();
  const closed = [...pts, pts[0]];
  const seg = [], cum = [0];
  for (let i = 1; i < closed.length; i++) {
    const d = Math.hypot(closed[i][0] - closed[i - 1][0], closed[i][1] - closed[i - 1][1]);
    seg.push(d);
    cum.push(cum.at(-1) + d);
  }
  const L = cum.at(-1);
  if (L === 0) return new Array(n).fill(pts[0]);
  const out = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = (i / n) * L;
    while (j < seg.length - 1 && cum[j + 1] < s) j++;
    const u = seg[j] ? (s - cum[j]) / seg[j] : 0;
    out.push([closed[j][0] + (closed[j + 1][0] - closed[j][0]) * u, closed[j][1] + (closed[j + 1][1] - closed[j][1]) * u]);
  }
  return out;
}

/** Direct DFT; returns terms {k, re, im, amp, phase} sorted by amplitude, largest first. k in (−N/2, N/2]. */
export function dft(pts) {
  const N = pts.length, out = [];
  for (let kk = 0; kk < N; kk++) {
    const k = kk <= N / 2 ? kk : kk - N;
    let re = 0, im = 0;
    for (let n = 0; n < N; n++) {
      const a = (-2 * Math.PI * k * n) / N, c = Math.cos(a), s = Math.sin(a);
      re += pts[n][0] * c - pts[n][1] * s;
      im += pts[n][0] * s + pts[n][1] * c;
    }
    re /= N; im /= N;
    out.push({ k, re, im, amp: Math.hypot(re, im), phase: Math.atan2(im, re) });
  }
  return out.sort((a, b) => b.amp - a.amp);
}

/** Tip positions of the chained circles at loop fraction t ∈ [0,1), using the first `count` terms. */
export function chain(terms, t, count = terms.length) {
  let x = 0, y = 0;
  const joints = [[0, 0]];
  for (let i = 0; i < count; i++) {
    const c = terms[i], a = 2 * Math.PI * c.k * t + c.phase;
    x += c.amp * Math.cos(a);
    y += c.amp * Math.sin(a);
    joints.push([x, y]);
  }
  return joints;
}

/** Full reconstruction with `count` terms at m samples. */
export function reconstruct(terms, count, m = 400) {
  return Array.from({ length: m }, (_, i) => chain(terms, i / m, count).at(-1));
}

/** Share of the drawing's "energy" (Σ|c_k|²) captured by the first `count` terms. */
export function energyShare(terms, count) {
  let all = 0, part = 0;
  terms.forEach((c, i) => { const e = c.amp * c.amp; all += e; if (i < count) part += e; });
  return all ? part / all : 0;
}

/** Built-in shapes as point lists in roughly [−1, 1]². */
export const SHAPES = {
  heart: () => Array.from({ length: 300 }, (_, i) => { const t = (i / 300) * 2 * Math.PI; return [(16 * Math.sin(t) ** 3) / 17, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17]; }),
  star: () => Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.42 : 1, a = (i / 10) * 2 * Math.PI - Math.PI / 2; return [r * Math.cos(a), r * Math.sin(a)]; }),
  square: () => [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]],
  trefoil: () => Array.from({ length: 300 }, (_, i) => { const t = (i / 300) * 2 * Math.PI; return [(Math.sin(t) + 2 * Math.sin(2 * t)) / 3, (Math.cos(t) - 2 * Math.cos(2 * t)) / 3]; }),
  infinity: () => Array.from({ length: 300 }, (_, i) => { const t = (i / 300) * 2 * Math.PI, d = 1 + Math.sin(t) ** 2; return [Math.cos(t) / d, (Math.sin(t) * Math.cos(t)) / d * 1.4]; }),
};
