// N-body gravity, pure. G = 1 units.
// - Velocity Verlet (symplectic): energy errors stay bounded instead of drifting, so orbits don't spiral.
// - Plummer softening ε avoids infinite forces in close passes.
// - Merging on contact conserves momentum and mass.
// - figure8 is the Chenciner–Montgomery (2000) three-body choreography; initial values from Simó's computation.

export function accel(bodies, eps = 0.01) {
  const n = bodies.length, ax = new Float64Array(n), ay = new Float64Array(n);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const dx = bodies[j].x - bodies[i].x, dy = bodies[j].y - bodies[i].y;
    const r2 = dx * dx + dy * dy + eps * eps, inv = 1 / (r2 * Math.sqrt(r2));
    ax[i] += bodies[j].m * dx * inv; ay[i] += bodies[j].m * dy * inv;
    ax[j] -= bodies[i].m * dx * inv; ay[j] -= bodies[i].m * dy * inv;
  }
  return [ax, ay];
}

export function step(bodies, dt, eps = 0.01) {
  let [ax, ay] = accel(bodies, eps);
  bodies.forEach((b, i) => { b.vx += 0.5 * dt * ax[i]; b.vy += 0.5 * dt * ay[i]; b.x += dt * b.vx; b.y += dt * b.vy; });
  [ax, ay] = accel(bodies, eps);
  bodies.forEach((b, i) => { b.vx += 0.5 * dt * ax[i]; b.vy += 0.5 * dt * ay[i]; });
  return bodies;
}

export function energy(bodies, eps = 0.01) {
  let k = 0, u = 0;
  bodies.forEach((b, i) => {
    k += 0.5 * b.m * (b.vx * b.vx + b.vy * b.vy);
    for (let j = i + 1; j < bodies.length; j++) u -= (b.m * bodies[j].m) / Math.sqrt((bodies[j].x - b.x) ** 2 + (bodies[j].y - b.y) ** 2 + eps * eps);
  });
  return k + u;
}

export function momentum(bodies) {
  return bodies.reduce(([px, py], b) => [px + b.m * b.vx, py + b.m * b.vy], [0, 0]);
}

export const radius = (m) => 0.012 * Math.cbrt(m);

/** Merge bodies whose discs overlap. Returns the new array. */
export function merge(bodies) {
  const out = bodies.slice();
  for (let i = 0; i < out.length; i++) for (let j = out.length - 1; j > i; j--) {
    const a = out[i], b = out[j];
    if (Math.hypot(a.x - b.x, a.y - b.y) < (radius(a.m) + radius(b.m)) * 0.8) {
      const m = a.m + b.m;
      out[i] = { ...a, m, x: (a.x * a.m + b.x * b.m) / m, y: (a.y * a.m + b.y * b.m) / m, vx: (a.vx * a.m + b.vx * b.m) / m, vy: (a.vy * a.m + b.vy * b.m) / m, hue: a.m >= b.m ? a.hue : b.hue };
      out.splice(j, 1);
    }
  }
  return out;
}

/** Velocity for a circular orbit at distance r around mass M. */
export const circular = (M, r) => Math.sqrt(M / r);

export const SCENES = {
  'Sun and planets': () => {
    const sun = { x: 0, y: 0, vx: 0, vy: 0, m: 1, hue: 0, fixedColor: 'sun' };
    const ps = [0.25, 0.4, 0.6, 0.85].map((r, i) => ({ x: r, y: 0, vx: 0, vy: circular(1, r), m: 0.0006 * (i + 1), hue: i + 1 }));
    return [sun, ...ps];
  },
  'Figure-eight': () => {
    const x = 0.97000436, y = -0.24308753, vx = -0.93240737, vy = -0.86473146, s = 0.8, k = 1 / Math.sqrt(s);
    return [
      { x: x * s, y: y * s, vx: (-vx / 2) * k, vy: (-vy / 2) * k, m: 1, hue: 1 },
      { x: -x * s, y: -y * s, vx: (-vx / 2) * k, vy: (-vy / 2) * k, m: 1, hue: 2 },
      { x: 0, y: 0, vx: vx * k, vy: vy * k, m: 1, hue: 3 },
    ];
  },
  'Binary star + planet': () => {
    const d = 0.12, v = circular(0.5, 2 * d) / 2 * Math.SQRT2;
    return [
      { x: -d, y: 0, vx: 0, vy: -v, m: 0.5, hue: 0, fixedColor: 'sun' },
      { x: d, y: 0, vx: 0, vy: v, m: 0.5, hue: 0, fixedColor: 'sun' },
      { x: 0.7, y: 0, vx: 0, vy: circular(1, 0.7), m: 0.001, hue: 1 },
    ];
  },
  'Chaos (3 suns)': () => [
    { x: -0.3, y: 0.1, vx: 0.2, vy: -0.4, m: 1, hue: 1 },
    { x: 0.35, y: 0.05, vx: -0.1, vy: 0.5, m: 0.8, hue: 2 },
    { x: 0, y: -0.4, vx: 0.3, vy: 0.1, m: 0.6, hue: 3 },
  ],
};
