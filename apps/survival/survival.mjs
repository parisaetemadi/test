// Survival analysis, pure.
// - simulateTrial(): two-arm trial, exponential event times, uniform accrual, administrative
//   censoring at study end, plus random dropout. Control hazard from its median; treatment = HR × control.
// - kaplanMeier(): product-limit estimate with Greenwood variance and log(−log) 95% bands.
// - logRank(): Mantel–Haenszel log-rank chi-square (1 df) and the Peto O/E hazard-ratio estimate.
// - Normal and chi-square tails via a high-accuracy erfc (Numerical Recipes erfcc, |ε| < 1.2e−7).

import { rng, exp } from '../../assets/rand.mjs';

export function erfc(x) {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 +
    t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 +
    t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? r : 2 - r;
}

export const normCdf = (z) => 0.5 * erfc(-z / Math.SQRT2);
/** Upper tail of chi-square with 1 df. */
export const chi2p1 = (x) => (x <= 0 ? 1 : erfc(Math.sqrt(x / 2)));

/**
 * p = { n (per arm), median (months, control), hr, accrual, followUp, dropout (per-year rate), seed }
 * Returns [{ arm: 0|1, time, event: 0|1 }].
 */
export function simulateTrial(p) {
  const r = rng(p.seed ?? 1);
  const lc = Math.LN2 / p.median;
  const drop = p.dropout > 0 ? p.dropout / 12 : 0;
  const end = p.accrual + p.followUp;
  const out = [];
  for (let arm = 0; arm < 2; arm++) {
    const lam = arm === 0 ? lc : lc * p.hr;
    for (let i = 0; i < p.n; i++) {
      const entry = r() * p.accrual;
      const tEvent = exp(r, lam);
      const tAdmin = end - entry;
      const tDrop = drop > 0 ? exp(r, drop) : Infinity;
      const time = Math.min(tEvent, tAdmin, tDrop);
      out.push({ arm, time, event: time === tEvent ? 1 : 0 });
    }
  }
  return out;
}

/** Kaplan–Meier for one group. Returns steps starting at t=0, S=1. */
export function kaplanMeier(recs) {
  const sorted = recs.slice().sort((a, b) => a.time - b.time || b.event - a.event);
  let atRisk = sorted.length, s = 1, gw = 0;
  const steps = [{ t: 0, s: 1, lo: 1, hi: 1, nRisk: atRisk, events: 0, censored: 0 }];
  const censorTimes = [];
  let i = 0;
  while (i < sorted.length) {
    const t = sorted[i].time;
    let d = 0, c = 0;
    while (i < sorted.length && sorted[i].time === t) { if (sorted[i].event) d++; else { c++; censorTimes.push({ t, s }); } i++; }
    if (d > 0) {
      s *= 1 - d / atRisk;
      if (atRisk > d) gw += d / (atRisk * (atRisk - d));
      const [lo, hi] = band(s, gw);
      steps.push({ t, s, lo, hi, nRisk: atRisk, events: d, censored: c });
    }
    atRisk -= d + c;
  }
  // censor marks sit on the curve value at their time
  for (const c of censorTimes) c.s = survivalAt(steps, c.t);
  return { steps, censorTimes, n: recs.length, events: recs.reduce((a, b) => a + b.event, 0) };
}

function band(s, gw) {
  if (s <= 0 || s >= 1) return [s, s];
  const se = Math.sqrt(gw) / Math.abs(Math.log(s));
  const ll = Math.log(-Math.log(s));
  return [Math.exp(-Math.exp(ll + 1.96 * se)), Math.exp(-Math.exp(ll - 1.96 * se))];
}

export function survivalAt(steps, t) {
  let s = 1;
  for (const st of steps) { if (st.t <= t) s = st.s; else break; }
  return s;
}

/** Median survival: first time S ≤ 0.5. NaN if never reached. */
export function median(km) {
  for (const st of km.steps) if (st.s <= 0.5) return st.t;
  return NaN;
}

export function atRisk(recs, t) {
  let n = 0;
  for (const r of recs) if (r.time >= t) n++;
  return n;
}

/** Log-rank test, arm 0 vs arm 1. */
export function logRank(recs) {
  const times = [...new Set(recs.filter((r) => r.event).map((r) => r.time))].sort((a, b) => a - b);
  const arms = [recs.filter((r) => r.arm === 0), recs.filter((r) => r.arm === 1)];
  const sortedTimes = arms.map((a) => a.map((r) => r.time).sort((x, y) => x - y));
  const eventsAt = new Map();
  for (const r of recs) if (r.event) {
    const e = eventsAt.get(r.time) || [0, 0];
    e[r.arm]++; eventsAt.set(r.time, e);
  }
  let O1 = 0, E1 = 0, V = 0, O0 = 0, E0 = 0;
  const ptr = [0, 0];
  for (const t of times) {
    for (let a = 0; a < 2; a++) while (ptr[a] < sortedTimes[a].length && sortedTimes[a][ptr[a]] < t) ptr[a]++;
    const n0 = sortedTimes[0].length - ptr[0], n1 = sortedTimes[1].length - ptr[1];
    const n = n0 + n1;
    const [d0, d1] = eventsAt.get(t);
    const d = d0 + d1;
    if (n < 1) continue;
    const e1 = (d * n1) / n;
    O1 += d1; E1 += e1; O0 += d0; E0 += d - e1;
    if (n > 1) V += (d * (n1 / n) * (1 - n1 / n) * (n - d)) / (n - 1);
  }
  const chi2 = V > 0 ? (O1 - E1) ** 2 / V : 0;
  return {
    chi2, p: chi2p1(chi2), O: [O0, O1], E: [E0, E1],
    hr: E1 > 0 && O0 > 0 ? (O1 / E1) / (O0 / E0) : NaN,
    hrLogSe: V > 0 ? 1 / Math.sqrt(V) : NaN,
    hrPeto: V > 0 ? Math.exp((O1 - E1) / V) : NaN,
  };
}
