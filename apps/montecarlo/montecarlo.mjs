// Monte Carlo portfolio projection, pure.
// - Monthly geometric Brownian motion: log return = (μ − σ²/2)/12 + σ/√12 · Z, contributions added each month.
// - Values are in today's money when inflation > 0 (each month divided by (1 + inflation)^(1/12)).
// - Returns all paths in one Float32Array (paths × (months+1)) plus per-path max drawdown.
// - Assumptions are the user's: no fat tails, no volatility clustering — real markets have both,
//   so the lower percentiles here are optimistic.

import { rng, normal } from '../../assets/rand.mjs';

export function simulate({ start, monthly, years, mu, sigma, inflation = 0, paths = 5000, seed = 1 }) {
  const months = Math.round(years * 12);
  const r = rng(seed);
  const drift = (mu - 0.5 * sigma * sigma) / 12, vol = sigma / Math.sqrt(12);
  const defl = (1 + inflation) ** (1 / 12);
  const stride = months + 1;
  const vals = new Float32Array(paths * stride);
  const dd = new Float32Array(paths);
  for (let p = 0; p < paths; p++) {
    let v = start, peak = start, worst = 0, price = 1, pricePeak = 1;
    vals[p * stride] = v;
    for (let m = 1; m <= months; m++) {
      const g = Math.exp(drift + vol * normal(r));
      price *= g;
      if (price > pricePeak) pricePeak = price;
      const d = 1 - price / pricePeak;
      if (d > worst) worst = d;
      v = (v * g + monthly) / defl;
      vals[p * stride + m] = v;
    }
    dd[p] = worst;
  }
  return { vals, dd, paths, months, stride };
}

export function quantile(sorted, q) {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/** Percentile bands per month, sampled every `every` months. */
export function bands(sim, qs = [0.05, 0.25, 0.5, 0.75, 0.95], every = 1) {
  const out = [];
  const col = new Float32Array(sim.paths);
  for (let m = 0; m <= sim.months; m += every) {
    for (let p = 0; p < sim.paths; p++) col[p] = sim.vals[p * sim.stride + m];
    col.sort();
    out.push({ m, q: qs.map((q) => quantile(col, q)) });
  }
  if (out.at(-1).m !== sim.months) {
    for (let p = 0; p < sim.paths; p++) col[p] = sim.vals[p * sim.stride + sim.months];
    col.sort();
    out.push({ m: sim.months, q: qs.map((q) => quantile(col, q)) });
  }
  return out;
}

export function finals(sim) {
  const f = new Float32Array(sim.paths);
  for (let p = 0; p < sim.paths; p++) f[p] = sim.vals[p * sim.stride + sim.months];
  return f.sort();
}

export const totalContributed = ({ start, monthly, years }) => start + monthly * Math.round(years * 12);

/** Analytic median of terminal wealth with no contributions: S0·exp((μ − σ²/2)·T) — a check on the simulator. */
export const analyticMedianNoContrib = (start, mu, sigma, years) => start * Math.exp((mu - 0.5 * sigma * sigma) * years);
