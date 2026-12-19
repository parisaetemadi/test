// Double pendulum, pure.
// - State [θ1, θ2, ω1, ω2]; equations of motion for two point masses on massless rods (standard Lagrangian result).
// - RK4 integrator; energy() lets tests and the page check drift.
// - fan(): N pendulums whose starting angle differs by `spread` radians — the visual for sensitive dependence.
// - lyapunov(): average exponential growth rate of the separation of two nearby trajectories (Benettin renormalisation).

export const DEFAULT = { m1: 1, m2: 1, l1: 1, l2: 1, g: 9.81 };

export function deriv([t1, t2, w1, w2], { m1, m2, l1, l2, g }) {
  const d = t1 - t2, sd = Math.sin(d), cd = Math.cos(d);
  const den = 2 * m1 + m2 - m2 * Math.cos(2 * d);
  const a1 = (-g * (2 * m1 + m2) * Math.sin(t1) - m2 * g * Math.sin(t1 - 2 * t2) - 2 * sd * m2 * (w2 * w2 * l2 + w1 * w1 * l1 * cd)) / (l1 * den);
  const a2 = (2 * sd * (w1 * w1 * l1 * (m1 + m2) + g * (m1 + m2) * Math.cos(t1) + w2 * w2 * l2 * m2 * cd)) / (l2 * den);
  return [w1, w2, a1, a2];
}

export function rk4(s, p, dt) {
  const add = (a, b, k) => a.map((v, i) => v + b[i] * k);
  const k1 = deriv(s, p), k2 = deriv(add(s, k1, dt / 2), p), k3 = deriv(add(s, k2, dt / 2), p), k4 = deriv(add(s, k3, dt), p);
  return s.map((v, i) => v + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

export function energy([t1, t2, w1, w2], { m1, m2, l1, l2, g }) {
  const v1sq = (l1 * w1) ** 2;
  const v2sq = v1sq + (l2 * w2) ** 2 + 2 * l1 * l2 * w1 * w2 * Math.cos(t1 - t2);
  const T = 0.5 * m1 * v1sq + 0.5 * m2 * v2sq;
  const V = -(m1 + m2) * g * l1 * Math.cos(t1) - m2 * g * l2 * Math.cos(t2);
  return T + V;
}

/** Cartesian positions of both bobs (y down), with pivot at origin. */
export function positions([t1, t2], { l1, l2 }) {
  const x1 = l1 * Math.sin(t1), y1 = l1 * Math.cos(t1);
  return [x1, y1, x1 + l2 * Math.sin(t2), y1 + l2 * Math.cos(t2)];
}

export function fan(n, t1, t2, spread) {
  return Array.from({ length: n }, (_, i) => [t1 + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0), t2, 0, 0]);
}

export function lyapunov(s0, p, { dt = 0.002, T = 40, d0 = 1e-9, every = 50 } = {}) {
  let a = s0.slice(), b = s0.slice();
  b[0] += d0;
  let sum = 0, t = 0, n = 0;
  while (t < T) {
    for (let i = 0; i < every; i++) { a = rk4(a, p, dt); b = rk4(b, p, dt); }
    t += dt * every;
    const diff = b.map((v, i) => v - a[i]);
    const d = Math.hypot(...diff);
    sum += Math.log(d / d0);
    n++;
    b = a.map((v, i) => v + (diff[i] * d0) / d);
  }
  return sum / t;
}
