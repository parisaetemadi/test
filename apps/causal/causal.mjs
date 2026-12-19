// Confounding simulator, pure.
// - Population: confounder Z (e.g. older age) ~ Bernoulli(pZ); exposure X depends on Z; outcome Y depends on X and Z.
//   Risk model is additive on the probability scale, clamped to [0, 1]: P(Y) = base + effect·X + zEffect·Z.
// - Crude risk difference mixes the X effect with Z; stratifying on Z (or standardising) recovers it.
// - Simpson's paradox appears when the crude RD has the opposite sign to every stratum-specific RD.
// - Expected (not sampled) counts are used for the "truth" table; sample() draws a finite study for the noise view.
import { rng } from '../../assets/rand.mjs';

const clamp01 = (v) => Math.max(0, Math.min(1, v));

export function risks(p) {
  const y = (x, z) => clamp01(p.base + p.effect * x + p.zEffect * z);
  const px = (z) => clamp01(p.xBase + p.zOnX * z);
  return { y, px };
}

/** Expected 2×2×2 table for N people: cells[z][x] = { n, cases }. */
export function expected(p, N = 10000) {
  const { y, px } = risks(p);
  const cells = [0, 1].map((z) => {
    const nz = N * (z ? p.pZ : 1 - p.pZ);
    return [0, 1].map((x) => {
      const n = nz * (x ? px(z) : 1 - px(z));
      return { n, cases: n * y(x, z) };
    });
  });
  return summarise(cells);
}

/** Draw a finite study of N people. */
export function sample(p, N = 1000, seed = 1) {
  const r = rng(seed);
  const { y, px } = risks(p);
  const cells = [0, 1].map(() => [0, 1].map(() => ({ n: 0, cases: 0 })));
  for (let i = 0; i < N; i++) {
    const z = r() < p.pZ ? 1 : 0;
    const x = r() < px(z) ? 1 : 0;
    const c = cells[z][x];
    c.n++;
    if (r() < y(x, z)) c.cases++;
  }
  return summarise(cells);
}

const rk = (c) => (c.n > 0 ? c.cases / c.n : NaN);

export function summarise(cells) {
  const crude = [0, 1].map((x) => ({ n: cells[0][x].n + cells[1][x].n, cases: cells[0][x].cases + cells[1][x].cases }));
  const crudeRD = rk(crude[1]) - rk(crude[0]);
  const strata = [0, 1].map((z) => rk(cells[z][1]) - rk(cells[z][0]));
  // Standardised to the whole population's Z distribution (g-formula with one binary confounder).
  const nz = [0, 1].map((z) => cells[z][0].n + cells[z][1].n);
  const N = nz[0] + nz[1];
  const std = (x) => (nz[0] * rk(cells[0][x]) + nz[1] * rk(cells[1][x])) / N;
  // Mantel–Haenszel risk difference.
  let num = 0, den = 0;
  for (const z of [0, 1]) {
    const a = cells[z][1], b = cells[z][0], t = a.n + b.n;
    if (!a.n || !b.n) continue;
    const w = (a.n * b.n) / t;
    num += w * (rk(a) - rk(b));
    den += w;
  }
  const adjustedRD = std(1) - std(0);
  const paradox = Number.isFinite(crudeRD) && strata.every((s) => Number.isFinite(s) && Math.sign(s) !== 0 && Math.sign(s) !== Math.sign(crudeRD)) && Math.sign(crudeRD) !== 0;
  return { cells, crude, crudeRD, strata, adjustedRD, mhRD: den ? num / den : NaN, bias: crudeRD - adjustedRD, paradox, risk: { crude: crude.map(rk), cells: cells.map((row) => row.map(rk)) } };
}

/** Distribution of crude vs adjusted estimates across many simulated studies. */
export function replicate(p, N, reps = 200, seed = 1) {
  const crude = [], adj = [];
  for (let s = 0; s < reps; s++) {
    const o = sample(p, N, seed + s * 7919);
    if (Number.isFinite(o.crudeRD)) crude.push(o.crudeRD);
    if (Number.isFinite(o.adjustedRD)) adj.push(o.adjustedRD);
  }
  return { crude, adj };
}

export const PRESETS = {
  'Simpson’s paradox': { pZ: 0.5, xBase: 0.1, zOnX: 0.8, base: 0.1, effect: -0.05, zEffect: 0.5 },
  'Harm that looks protective': { pZ: 0.5, xBase: 0.2, zOnX: 0.6, base: 0.35, effect: 0.08, zEffect: -0.3 },
  'No confounding': { pZ: 0.5, xBase: 0.4, zOnX: 0, base: 0.1, effect: 0.1, zEffect: 0.3 },
  'Null effect, fake signal': { pZ: 0.3, xBase: 0.15, zOnX: 0.6, base: 0.05, effect: 0, zEffect: 0.3 },
};
