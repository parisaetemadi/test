// Epidemic maths: a deterministic SEIR model and an agent-based outbreak, both pure.
// - seir(): RK4 integration of the classic compartments; the "expected" curve.
// - finalSize() / attackRate(): the analytic final size, the check on both models.
// - World / stepWorld(): agents wander a unit square; infection needs contact within a radius.
//   β per tick is derived from R₀ so the agent world and the ODE aim at the same R₀.
// - Spatial hashing keeps a tick O(n) instead of O(n²).

import { rng, exp } from '../../assets/rand.mjs';

export const S = 0, E = 1, I = 2, R = 3, V = 4;
export const TICKS_PER_DAY = 8;

/** Herd-immunity threshold: the immune share that pushes R_eff below 1. */
export const herdThreshold = (r0) => (r0 > 1 ? 1 - 1 / r0 : 0);

/** Final epidemic size (share of the initially susceptible ever infected). */
export function finalSize(r0) {
  if (r0 <= 1) return 0;
  let z = 0.9;
  for (let k = 0; k < 200; k++) {
    const f = z - 1 + Math.exp(-r0 * z);
    const df = 1 - r0 * Math.exp(-r0 * z);
    const nz = z - f / df;
    if (!Number.isFinite(nz)) break;
    if (Math.abs(nz - z) < 1e-12) { z = nz; break; }
    z = Math.min(Math.max(nz, 1e-9), 1);
  }
  return z;
}

/** Share of the whole town ever infected when s0 starts susceptible: A = s0·(1 − e^(−R·A)). */
export function attackRate(rTrans, s0) {
  if (rTrans * s0 <= 1) return 0;
  let a = s0;
  for (let k = 0; k < 500; k++) {
    const na = s0 * (1 - Math.exp(-rTrans * a));
    if (Math.abs(na - a) < 1e-12) return na;
    a = na;
  }
  return a;
}

/**
 * Deterministic SEIR. Rates per day. Returns daily arrays of compartment shares.
 * p = { r0, incubation, infectious, vax, contactCut, isolation, isoDelay, seed, days }
 */
export function seir(p) {
  const gamma = 1 / p.infectious;
  const sigma = 1 / p.incubation;
  const beta = p.r0 * gamma * (1 - p.contactCut) * isolationFactor(p);
  const days = p.days;
  const n0 = p.seed;
  let y = [1 - p.vax - n0, 0, n0, 0];
  const out = { S: [], E: [], I: [], R: [], beta, gamma, sigma };
  const f = (v) => {
    const inf = beta * v[0] * v[2];
    return [-inf, inf - sigma * v[1], sigma * v[1] - gamma * v[2], gamma * v[2]];
  };
  const h = 1 / 8;
  for (let d = 0; d <= days; d++) {
    out.S.push(y[0]); out.E.push(y[1]); out.I.push(y[2]); out.R.push(y[3]);
    for (let s = 0; s < 8; s++) {
      const k1 = f(y);
      const k2 = f(y.map((v, i) => v + (h / 2) * k1[i]));
      const k3 = f(y.map((v, i) => v + (h / 2) * k2[i]));
      const k4 = f(y.map((v, i) => v + h * k3[i]));
      y = y.map((v, i) => v + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
    }
  }
  return out;
}

/** Share of an infectious period that still transmits once some cases isolate after a delay. */
export function isolationFactor(p) {
  if (!p.isolation) return 1;
  const keep = Math.min(1, p.isoDelay / p.infectious);
  return 1 - p.isolation * (1 - keep);
}

/** Effective reproduction number given current susceptible share. */
export const rEff = (p, sShare) => p.r0 * (1 - p.contactCut) * isolationFactor(p) * sShare;

/**
 * Agent world. `p` as in seir() plus n, radius, speed.
 * Agents who "stay home" (contactCut share) do not move and have their contacts cut.
 */
export function createWorld(p, seed = 7) {
  const r = rng(seed);
  const n = p.n;
  const w = {
    n, p, r, tick: 0,
    x: new Float32Array(n), y: new Float32Array(n),
    vx: new Float32Array(n), vy: new Float32Array(n),
    state: new Uint8Array(n),
    timer: new Float32Array(n),
    since: new Float32Array(n),
    home: new Uint8Array(n),
    isolated: new Uint8Array(n),
    willIsolate: new Uint8Array(n),
    secondary: new Uint16Array(n),
    infectedAt: new Float32Array(n).fill(-1),
    history: [],
    newCases: [],
    beta: 0,
  };
  for (let i = 0; i < n; i++) {
    w.x[i] = r(); w.y[i] = r();
    const a = r() * Math.PI * 2;
    w.vx[i] = Math.cos(a); w.vy[i] = Math.sin(a);
    w.home[i] = r() < p.contactCut ? 1 : 0;
    w.state[i] = r() < p.vax ? V : S;
  }
  const seeds = Math.max(1, Math.round(p.seed * n));
  let placed = 0, guard = 0;
  while (placed < seeds && guard++ < n * 10) {
    const i = Math.floor(r() * n);
    if (w.state[i] !== S) continue;
    infect(w, i, 0, true);
    placed++;
  }
  // β per tick chosen so a mobile infectious agent's expected secondary cases ≈ R₀.
  const area = Math.PI * p.radius * p.radius;
  const neighbours = Math.max((n - 1) * area, 1e-6);
  w.beta = Math.min(1, p.r0 / (p.infectious * TICKS_PER_DAY * neighbours));
  snapshot(w);
  return w;
}

function infect(w, i, from, asSeed = false) {
  const p = w.p;
  w.state[i] = asSeed ? I : E;
  w.timer[i] = asSeed ? exp(w.r, 1 / p.infectious) : exp(w.r, 1 / p.incubation);
  w.since[i] = 0;
  w.infectedAt[i] = w.tick / TICKS_PER_DAY;
  w.willIsolate[i] = w.r() < p.isolation ? 1 : 0;
  if (from >= 0 && !asSeed) w.secondary[from]++;
}

/** Advance one tick (1/TICKS_PER_DAY of a day). */
export function stepWorld(w) {
  const { n, p, x, y, vx, vy, state } = w;
  const dt = 1 / TICKS_PER_DAY;
  const sp = p.speed;
  for (let i = 0; i < n; i++) {
    if (w.home[i] || w.isolated[i]) continue;
    if (w.r() < 0.04) {
      const a = w.r() * Math.PI * 2;
      vx[i] = Math.cos(a); vy[i] = Math.sin(a);
    }
    let nx = x[i] + vx[i] * sp, ny = y[i] + vy[i] * sp;
    if (nx < 0) { nx = -nx; vx[i] = -vx[i]; } else if (nx > 1) { nx = 2 - nx; vx[i] = -vx[i]; }
    if (ny < 0) { ny = -ny; vy[i] = -vy[i]; } else if (ny > 1) { ny = 2 - ny; vy[i] = -vy[i]; }
    x[i] = nx; y[i] = ny;
  }

  const cell = p.radius;
  const cols = Math.max(1, Math.ceil(1 / cell));
  const head = new Int32Array(cols * cols).fill(-1);
  const next = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    if (state[i] !== S) continue;
    const c = Math.min(cols - 1, (x[i] / cell) | 0) + Math.min(cols - 1, (y[i] / cell) | 0) * cols;
    next[i] = head[c]; head[c] = i;
  }
  const r2 = p.radius * p.radius;
  const pending = [];
  for (let i = 0; i < n; i++) {
    if (state[i] !== I || w.isolated[i]) continue;
    const cx = Math.min(cols - 1, (x[i] / cell) | 0), cy = Math.min(cols - 1, (y[i] / cell) | 0);
    for (let oy = -1; oy <= 1; oy++) {
      const yy = cy + oy; if (yy < 0 || yy >= cols) continue;
      for (let ox = -1; ox <= 1; ox++) {
        const xx = cx + ox; if (xx < 0 || xx >= cols) continue;
        for (let j = head[xx + yy * cols]; j !== -1; j = next[j]) {
          const dx = x[i] - x[j], dy = y[i] - y[j];
          if (dx * dx + dy * dy > r2) continue;
          // A stay-at-home agent only meets people who come to its door: halve the chance.
          const b = w.beta * (w.home[i] || w.home[j] ? 0.5 : 1);
          if (w.r() < b) pending.push(j, i);
        }
      }
    }
  }
  let fresh = 0;
  for (let k = 0; k < pending.length; k += 2) {
    const j = pending[k];
    if (state[j] !== S) continue;
    infect(w, j, pending[k + 1]);
    fresh++;
  }

  for (let i = 0; i < n; i++) {
    const s = state[i];
    if (s !== E && s !== I) continue;
    w.timer[i] -= dt;
    w.since[i] += dt;
    if (s === I && w.willIsolate[i] && !w.isolated[i] && w.since[i] >= p.isoDelay) w.isolated[i] = 1;
    if (w.timer[i] > 0) continue;
    if (s === E) {
      state[i] = I;
      w.timer[i] = exp(w.r, 1 / p.infectious);
      w.since[i] = 0;
    } else {
      state[i] = R;
      w.isolated[i] = 0;
    }
  }

  w.tick++;
  w._fresh = (w._fresh || 0) + fresh;
  if (w.tick % TICKS_PER_DAY === 0) { w.newCases.push(w._fresh); w._fresh = 0; snapshot(w); }
}

function snapshot(w) {
  const c = counts(w);
  w.history.push({ day: w.tick / TICKS_PER_DAY, ...c, rt: observedRt(w) });
}

export function counts(w) {
  const c = { S: 0, E: 0, I: 0, R: 0, V: 0 };
  for (let i = 0; i < w.n; i++) {
    const s = w.state[i];
    if (s === S) c.S++; else if (s === E) c.E++; else if (s === I) c.I++; else if (s === R) c.R++; else c.V++;
  }
  return c;
}

/** Mean secondary cases among people infected 2–3 generations ago who have finished being infectious. */
export function observedRt(w) {
  const day = w.tick / TICKS_PER_DAY;
  const gen = w.p.incubation + w.p.infectious;
  const lo = day - 3 * gen, hi = day - 1.5 * gen;
  let sum = 0, k = 0;
  for (let i = 0; i < w.n; i++) {
    const t = w.infectedAt[i];
    if (t < 0 || t < lo || t > hi || w.state[i] !== R) continue;
    sum += w.secondary[i]; k++;
  }
  return k >= 8 ? sum / k : NaN;
}

export const done = (w) => {
  for (let i = 0; i < w.n; i++) if (w.state[i] === E || w.state[i] === I) return false;
  return true;
};
