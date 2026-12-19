// Power and sample size for two-group comparisons, pure.
// - qnorm(): inverse normal CDF (Acklam's rational approximation, relative error < 1.15e−9).
// - Two proportions: pooled-variance z-test formula (Fleiss), no continuity correction.
// - Two means: z approximation with known common SD; slightly optimistic for small n vs a t-test.
// - simulatePower(): Monte Carlo check that the formulas give what the data would show.

import { rng, normal } from '../../assets/rand.mjs';
import { normCdf } from '../survival/survival.mjs';

export { normCdf };

export function qnorm(p) {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425, hi = 1 - lo;
  let q, r;
  if (p < lo) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > hi) {
    q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  q = p - 0.5; r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/** n per group to detect p1 vs p2 with two-sided alpha and the given power. */
export function nProportions(p1, p2, alpha = 0.05, power = 0.8) {
  const d = Math.abs(p1 - p2);
  if (d === 0) return Infinity;
  const pb = (p1 + p2) / 2;
  const za = qnorm(1 - alpha / 2), zb = qnorm(power);
  const n = (za * Math.sqrt(2 * pb * (1 - pb)) + zb * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2))) ** 2 / d ** 2;
  return Math.ceil(n);
}

export function powerProportions(p1, p2, n, alpha = 0.05) {
  const d = Math.abs(p1 - p2);
  const pb = (p1 + p2) / 2;
  const za = qnorm(1 - alpha / 2);
  const se1 = Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2));
  if (se1 === 0) return d > 0 ? 1 : alpha;
  return normCdf((d * Math.sqrt(n) - za * Math.sqrt(2 * pb * (1 - pb))) / se1);
}

export function nMeans(delta, sd, alpha = 0.05, power = 0.8) {
  if (delta === 0) return Infinity;
  const za = qnorm(1 - alpha / 2), zb = qnorm(power);
  return Math.ceil((2 * sd * sd * (za + zb) ** 2) / (delta * delta));
}

export function powerMeans(delta, sd, n, alpha = 0.05) {
  const za = qnorm(1 - alpha / 2);
  return normCdf((Math.abs(delta) * Math.sqrt(n / 2)) / sd - za);
}

/** Non-centrality: where the alternative's z-distribution is centred. */
export function ncp(mode, a, b, n) {
  if (mode === 'means') return (Math.abs(a) * Math.sqrt(n / 2)) / b;
  const pb = (a + b) / 2;
  return (Math.abs(a - b) * Math.sqrt(n)) / Math.sqrt(2 * pb * (1 - pb));
}

/** Monte Carlo power. Proportions: pooled two-proportion z-test. Means: Welch-free z with known sd. */
export function simulatePower(mode, a, b, n, alpha = 0.05, reps = 1000, seed = 3) {
  const r = rng(seed);
  const za = qnorm(1 - alpha / 2);
  let hits = 0;
  for (let k = 0; k < reps; k++) {
    let z;
    if (mode === 'means') {
      let s1 = 0, s2 = 0;
      for (let i = 0; i < n; i++) { s1 += normal(r) * b; s2 += a + normal(r) * b; }
      z = ((s2 - s1) / n) / (b * Math.sqrt(2 / n));
    } else {
      let x1 = 0, x2 = 0;
      for (let i = 0; i < n; i++) { if (r() < a) x1++; if (r() < b) x2++; }
      const pp = (x1 + x2) / (2 * n);
      const se = Math.sqrt(pp * (1 - pp) * (2 / n));
      z = se > 0 ? (x2 / n - x1 / n) / se : 0;
    }
    if (Math.abs(z) > za) hits++;
  }
  return hits / reps;
}
