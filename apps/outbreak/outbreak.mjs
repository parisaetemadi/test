/*
- Outbreak Files maths: the standard field-epidemiology toolkit, pure and DOM-free.
- Distributions: log-gamma (Lanczos), regularised incomplete gamma, gamma quantiles, discretised serial interval.
- SIR model (RK4) fitted by least squares with Nelder–Mead; parametric bootstrap for an interval on R0.
- Time-varying reproduction number by Cori et al. (2013): gamma posterior over a sliding window.
- Transmission-tree summaries: serial intervals, offspring distribution and its dispersion k (Lloyd-Smith 2005).
*/
import { rng as makeRng } from '../../assets/rand.mjs';

// ---------- distributions ----------
const LG = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
export function lgamma(x) {
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
  x -= 1;
  let a = 0.99999999999980993;
  const t = x + 7.5;
  for (let i = 0; i < 8; i++) a += LG[i] / (x + i + 1);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

/** Regularised lower incomplete gamma P(a, x) (Numerical Recipes: series / continued fraction). */
export function gammaP(a, x) {
  if (x <= 0) return 0;
  const lead = -x + a * Math.log(x) - lgamma(a);
  if (x < a + 1) {
    let sum = 1 / a, del = sum, ap = a;
    for (let n = 0; n < 500; n++) { ap += 1; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-15) break; }
    return sum * Math.exp(lead);
  }
  let b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
  for (let i = 1; i < 500; i++) {
    const an = -i * (i - a); b += 2;
    d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d; const del = d * c; h *= del;
    if (Math.abs(del - 1) < 1e-15) break;
  }
  return 1 - Math.exp(lead) * h;
}

/** Gamma(shape k, scale θ) CDF and quantile. */
export const gammaCDF = (x, k, th) => gammaP(k, x / th);
export function gammaQuantile(p, k, th) {
  let lo = 0, hi = k * th + 40 * Math.sqrt(k) * th + 10 * th;
  for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (gammaCDF(m, k, th) < p) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

/** Serial interval as a gamma (mean, sd) discretised to whole days s ≥ 1: w_s = F(s+½) − F(s−½), renormalised. */
export function discreteSI(mean, sd, maxDays = 60) {
  const k = (mean / sd) ** 2, th = (sd * sd) / mean, w = [0];
  for (let s = 1; s <= maxDays; s++) w.push(gammaCDF(s + 0.5, k, th) - gammaCDF(s - 0.5, k, th));
  const tot = w.reduce((a, b) => a + b, 0);
  return w.map((v) => v / tot);
}

export function poisson(r, lam) {
  if (lam > 60) return Math.max(0, Math.round(lam + Math.sqrt(lam) * Math.sqrt(-2 * Math.log(r() || 1e-12)) * Math.cos(2 * Math.PI * r())));
  const L = Math.exp(-lam); let k = 0, p = 1;
  do { k++; p *= r(); } while (p > L);
  return k - 1;
}

// ---------- SIR ----------
/** Infectious count I at days 0..days for an SIR with I(0) = I0 in a population N. */
export function sir(beta, gamma, N, I0, days, steps = 20) {
  let S = N - I0, I = I0, R = 0;
  const out = [I], h = 1 / steps;
  const f = (s, i) => [-beta * s * i / N, beta * s * i / N - gamma * i];
  for (let d = 0; d < days; d++) for (let k = 0; k < steps; k++) {
    const [a1, b1] = f(S, I), [a2, b2] = f(S + (h / 2) * a1, I + (h / 2) * b1), [a3, b3] = f(S + (h / 2) * a2, I + (h / 2) * b2), [a4, b4] = f(S + h * a3, I + h * b3);
    const dS = (h / 6) * (a1 + 2 * a2 + 2 * a3 + a4), dI = (h / 6) * (b1 + 2 * b2 + 2 * b3 + b4);
    S += dS; I += dI; R -= dS + dI;
    if (k === steps - 1) out.push(I);
  }
  return out;
}

export function nelderMead(f, x0, { step = 0.3, iters = 400, tol = 1e-10 } = {}) {
  const n = x0.length;
  let P = [x0.slice()];
  for (let i = 0; i < n; i++) { const x = x0.slice(); x[i] += step; P.push(x); }
  let F = P.map(f);
  const path = [];
  for (let it = 0; it < iters; it++) {
    const ord = F.map((v, i) => i).sort((a, b) => F[a] - F[b]); P = ord.map((i) => P[i]); F = ord.map((i) => F[i]);
    path.push(P.map((p) => p.slice()));
    if (Math.abs(F[n] - F[0]) < tol * (Math.abs(F[0]) + tol)) break;
    const c = Array(n).fill(0);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) c[j] += P[i][j] / n;
    const at = (t) => c.map((cj, j) => cj + t * (P[n][j] - cj));
    const xr = at(-1), fr = f(xr);
    if (fr < F[0]) { const xe = at(-2), fe = f(xe); if (fe < fr) { P[n] = xe; F[n] = fe; } else { P[n] = xr; F[n] = fr; } }
    else if (fr < F[n - 1]) { P[n] = xr; F[n] = fr; }
    else {
      const xc = fr < F[n] ? at(-0.5) : at(0.5), fc = f(xc);
      if (fc < Math.min(fr, F[n])) { P[n] = xc; F[n] = fc; }
      else for (let i = 1; i <= n; i++) { P[i] = P[i].map((v, j) => P[0][j] + 0.5 * (v - P[0][j])); F[i] = f(P[i]); }
    }
  }
  const b = F.indexOf(Math.min(...F));
  return { x: P[b], fx: F[b], path };
}

export const sse = (pred, obs) => obs.reduce((s, y, i) => s + (pred[i] - y) ** 2, 0);

/** Least-squares SIR fit; parameters searched on a log scale. Returns β, γ, I0, R0 = β/γ, the curve and the search path. */
export function fitSIR(obs, N, start = [1.5, 0.5, 2]) {
  const days = obs.length - 1, cost = ([lb, lg, li]) => sse(sir(Math.exp(lb), Math.exp(lg), N, Math.exp(li), days), obs);
  const r = nelderMead(cost, start.map(Math.log), { step: 0.4, iters: 600 });
  const [beta, gamma, I0] = r.x.map(Math.exp);
  return { beta, gamma, I0, R0: beta / gamma, sse: r.fx, curve: sir(beta, gamma, N, I0, days), path: r.path.map((s) => s.map((p) => p.map(Math.exp))) };
}

/** Parametric bootstrap: Poisson noise around the fitted curve, refit, collect R0. */
export function bootstrapR0(fit, N, n = 200, seed = 7) {
  const r = makeRng(seed), out = [];
  for (let b = 0; b < n; b++) {
    const y = fit.curve.map((m) => poisson(r, Math.max(0, m)));
    out.push(fitSIR(y, N, [fit.beta, fit.gamma, Math.max(0.5, fit.I0)]).R0);
  }
  return out.sort((a, b) => a - b);
}

export const quantile = (sorted, p) => { const i = (sorted.length - 1) * p, lo = Math.floor(i); return sorted[lo] + (sorted[Math.min(sorted.length - 1, lo + 1)] - sorted[lo]) * (i - lo); };

/** Final-size relation for SIR: fraction ever infected z solves z = 1 − exp(−R0·z); and its inverse. */
export function finalSize(R0) {
  if (R0 <= 1) return 0;
  let z = 0.5;
  for (let i = 0; i < 200; i++) z = 1 - Math.exp(-R0 * z);
  return z;
}
export const r0FromFinalSize = (z) => -Math.log(1 - z) / z;

// ---------- Cori et al. 2013 ----------
/**
 * Rt over sliding windows of τ days ending at t, with prior Gamma(a, scale b).
 * Posterior Gamma(a + Σ I, 1/(1/b + Σ Λ)), Λ_t = Σ_s I_{t−s} w_s.
 * Estimates start once the window begins after `minCum` cumulative cases (Cori's advice: 12).
 */
export function cori(I, w, tau = 7, { a = 1, b = 5, minCum = 12 } = {}) {
  const Lam = I.map((_, t) => { let s = 0; for (let k = 1; k < w.length && k <= t; k++) s += I[t - k] * w[k]; return s; });
  const out = [];
  let cum = 0, startOk = Infinity;
  for (let t = 0; t < I.length; t++) { cum += I[t]; if (cum >= minCum && startOk === Infinity) startOk = t + 1; }
  for (let t = Math.max(tau, startOk + tau - 1); t < I.length; t++) {
    let si = 0, sl = 0;
    for (let k = t - tau + 1; k <= t; k++) { si += I[k]; sl += Lam[k]; }
    const shape = a + si, scale = 1 / (1 / b + sl);
    out.push({ t, mean: shape * scale, lo: gammaQuantile(0.025, shape, scale), hi: gammaQuantile(0.975, shape, scale), med: gammaQuantile(0.5, shape, scale) });
  }
  return { est: out, Lam };
}

/** Renewal-process simulation: I_t ~ Poisson(R_t · Λ_t). For testing and for the "is it real?" check. */
export function renewal(Rfun, w, days, seed = 1, I0 = 10) {
  const r = makeRng(seed), I = [I0];
  for (let t = 1; t < days; t++) { let L = 0; for (let k = 1; k < w.length && k <= t; k++) L += I[t - k] * w[k]; I.push(poisson(r, Rfun(t) * L)); }
  return I;
}

// ---------- transmission trees ----------
/** Rows as objects keyed by the column names. */
export const records = (d) => d.rows.map((r) => Object.fromEntries(d.cols.map((c, i) => [c, r[i]])));

export function serialIntervals(cases) {
  const by = new Map(cases.map((c) => [c.id, c]));
  return cases.filter((c) => c.infector != null && by.has(c.infector)).map((c) => ({ id: c.id, from: c.infector, si: c.prodrome - by.get(c.infector).prodrome }));
}

export function offspring(cases) {
  const n = new Map(cases.map((c) => [c.id, 0]));
  for (const c of cases) if (c.infector != null && n.has(c.infector)) n.set(c.infector, n.get(c.infector) + 1);
  return n;
}

export const meanSd = (xs) => { const m = xs.reduce((a, b) => a + b, 0) / xs.length, v = xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1); return { mean: m, sd: Math.sqrt(v) }; };

/** Negative binomial dispersion k by maximum likelihood (mean fixed at the sample mean). Small k = superspreading. */
export function negBinK(xs) {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  const ll = (k) => xs.reduce((s, x) => s + lgamma(x + k) - lgamma(k) - lgamma(x + 1) + k * Math.log(k / (k + m)) + x * Math.log(m / (k + m)), 0);
  let lo = Math.log(1e-3), hi = Math.log(1e3);
  for (let i = 0; i < 100; i++) { const a = lo + (hi - lo) * 0.382, b = lo + (hi - lo) * 0.618; if (ll(Math.exp(a)) > ll(Math.exp(b))) hi = b; else lo = a; }
  return Math.exp((lo + hi) / 2);
}

/** Where each infection happened, judged from the infector: same household, same school class, or elsewhere. */
export function settings(cases) {
  const by = new Map(cases.map((c) => [c.id, c])), out = { household: 0, school: 0, other: 0, unknown: 0 };
  for (const c of cases) {
    const f = c.infector != null && by.get(c.infector);
    if (!f) out.unknown++;
    else if (f.family === c.family) out.household++;
    else if (f.class === c.class && c.class > 0) out.school++;
    else out.other++;
  }
  return out;
}

/** Generation of each case (index = 0) following infector links. */
export function generations(cases) {
  const by = new Map(cases.map((c) => [c.id, c])), g = new Map();
  const gen = (c, depth = 0) => {
    if (g.has(c.id)) return g.get(c.id);
    const f = c.infector != null && by.get(c.infector);
    const v = !f || depth > 200 ? 0 : gen(f, depth + 1) + 1;
    g.set(c.id, v); return v;
  };
  cases.forEach((c) => gen(c));
  return g;
}

/** Daily counts of `key` (a day index) split by `group`. */
export function dailyBy(cases, key, group, nGroups, days) {
  const out = Array.from({ length: days }, () => Array(nGroups).fill(0));
  for (const c of cases) if (c[key] != null && c[key] < days) out[c[key]][group(c)]++;
  return out;
}
