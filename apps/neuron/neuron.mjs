// Hodgkin–Huxley squid giant axon, pure maths.
// - Parameters from Hodgkin & Huxley (1952), voltage shifted so rest ≈ −65 mV.
// - simulate(): RK4 on V, m, h, n with a stimulus function I(t) in µA/cm².
// - Temperature scales channel kinetics by Q10 = 3 from 6.3 °C, as in the original paper.
// - Rate functions have removable singularities at V = −40 and −55 mV; handled by their limits.
// - fiCurve(): firing rate vs. constant current, the classic type-II jump near 6 µA/cm².

export const DEFAULTS = {
  Cm: 1, gNa: 120, gK: 36, gL: 0.3, ENa: 50, EK: -77, EL: -54.387, temp: 6.3,
};

const vtrap = (x, y) => (Math.abs(x / y) < 1e-6 ? y * (1 - x / y / 2) : x / (Math.exp(x / y) - 1));

export const rates = {
  am: (V) => 0.1 * vtrap(-(V + 40), 10),
  bm: (V) => 4 * Math.exp(-(V + 65) / 18),
  ah: (V) => 0.07 * Math.exp(-(V + 65) / 20),
  bh: (V) => 1 / (1 + Math.exp(-(V + 35) / 10)),
  an: (V) => 0.01 * vtrap(-(V + 55), 10),
  bn: (V) => 0.125 * Math.exp(-(V + 65) / 80),
};

export const steady = (V) => ({
  m: rates.am(V) / (rates.am(V) + rates.bm(V)),
  h: rates.ah(V) / (rates.ah(V) + rates.bh(V)),
  n: rates.an(V) / (rates.an(V) + rates.bn(V)),
});

/** Time constants (ms) at voltage V and temperature factor phi. */
export const taus = (V, phi = 1) => ({
  m: 1 / (phi * (rates.am(V) + rates.bm(V))),
  h: 1 / (phi * (rates.ah(V) + rates.bh(V))),
  n: 1 / (phi * (rates.an(V) + rates.bn(V))),
});

export const phiOf = (temp) => 3 ** ((temp - 6.3) / 10);

function deriv(s, I, p, phi) {
  const [V, m, h, n] = s;
  const INa = p.gNa * m * m * m * h * (V - p.ENa);
  const IK = p.gK * n * n * n * n * (V - p.EK);
  const IL = p.gL * (V - p.EL);
  return [
    (I - INa - IK - IL) / p.Cm,
    phi * (rates.am(V) * (1 - m) - rates.bm(V) * m),
    phi * (rates.ah(V) * (1 - h) - rates.bh(V) * h),
    phi * (rates.an(V) * (1 - n) - rates.bn(V) * n),
  ];
}

/**
 * Integrate HH. opts = { duration (ms), dt (ms), stim(t) → µA/cm², every (keep 1 in k), ...params }
 * Returns { t, V, m, h, n, INa, IK, I } as plain arrays.
 */
export function simulate(opts) {
  const p = { ...DEFAULTS, ...opts };
  const dt = opts.dt || 0.01;
  const steps = Math.round(opts.duration / dt);
  const every = opts.every || 1;
  const phi = phiOf(p.temp);
  const V0 = opts.V0 ?? -65;
  const ss = steady(V0);
  let s = [V0, ss.m, ss.h, ss.n];
  const out = { t: [], V: [], m: [], h: [], n: [], INa: [], IK: [], I: [] };
  const push = (t, I) => {
    const [V, m, h, n] = s;
    out.t.push(t); out.V.push(V); out.m.push(m); out.h.push(h); out.n.push(n);
    out.INa.push(p.gNa * m ** 3 * h * (V - p.ENa));
    out.IK.push(p.gK * n ** 4 * (V - p.EK));
    out.I.push(I);
  };
  push(0, opts.stim(0));
  for (let k = 1; k <= steps; k++) {
    const t = (k - 1) * dt;
    const I0 = opts.stim(t), I1 = opts.stim(t + dt / 2), I2 = opts.stim(t + dt);
    const k1 = deriv(s, I0, p, phi);
    const k2 = deriv(s.map((v, i) => v + (dt / 2) * k1[i]), I1, p, phi);
    const k3 = deriv(s.map((v, i) => v + (dt / 2) * k2[i]), I1, p, phi);
    const k4 = deriv(s.map((v, i) => v + dt * k3[i]), I2, p, phi);
    s = s.map((v, i) => v + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
    if (k % every === 0) push(k * dt, I2);
  }
  return out;
}

/** Times (ms) where V crosses `thresh` upwards. */
export function spikeTimes(t, V, thresh = 0) {
  const out = [];
  for (let i = 1; i < V.length; i++) if (V[i - 1] < thresh && V[i] >= thresh) out.push(t[i]);
  return out;
}

/** Stimulus protocols. All return a function t → µA/cm². */
export const protocols = {
  pulse: ({ amp, width, start = 5 }) => (t) => (t >= start && t < start + width ? amp : 0),
  step: ({ amp, start = 5, stop = Infinity }) => (t) => (t >= start && t < stop ? amp : 0),
  train: ({ amp, width, period, start = 5 }) => (t) => (t >= start && ((t - start) % period) < width ? amp : 0),
  ramp: ({ amp, start = 5, duration }) => (t) => (t < start ? 0 : Math.min(1, (t - start) / Math.max(1, duration - start)) * amp),
  pair: ({ amp, width, gap, start = 5 }) => (t) =>
    (t >= start && t < start + width) || (t >= start + gap && t < start + gap + width) ? amp : 0,
};

/** Steady firing rate (Hz) for constant current, measured after a settling window. */
export function firingRate(I, params = {}, duration = 500, settle = 200) {
  const r = simulate({ ...params, duration, dt: 0.025, every: 1, stim: () => I });
  const sp = spikeTimes(r.t, r.V).filter((s) => s > settle);
  if (sp.length < 2) return 0;
  return 1000 / ((sp[sp.length - 1] - sp[0]) / (sp.length - 1));
}

export function fiCurve(params = {}, iMax = 40, step = 1) {
  const out = [];
  for (let I = 0; I <= iMax + 1e-9; I += step) out.push([I, firingRate(I, params)]);
  return out;
}

/** Smallest pulse amplitude (µA/cm², 0.1 resolution) that fires a spike for a pulse of `width` ms. */
export function threshold(width = 1, params = {}) {
  let lo = 0, hi = 200;
  const fires = (a) => {
    const r = simulate({ ...params, duration: 30, dt: 0.01, every: 5, stim: protocols.pulse({ amp: a, width, start: 2 }) });
    return Math.max(...r.V) > 0;
  };
  if (!fires(hi)) return Infinity;
  while (hi - lo > 0.05) { const mid = (lo + hi) / 2; if (fires(mid)) hi = mid; else lo = mid; }
  return Math.round(hi * 10) / 10;
}
