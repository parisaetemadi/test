// Strange attractors, pure: ODE systems, an RK4 stepper, a 3-D projector and a divergence (Lyapunov) estimate.
// - Systems and parameters are the classic published ones (Lorenz 1963, Rössler 1976, Thomas 1999, Aizawa via Langford 1984 form).
// - Points are recentred and scaled per system so the page can draw them in one camera.

export const SYSTEMS = {
  Lorenz: { f: ([x, y, z], p) => [p.s * (y - x), x * (p.r - z) - y, x * y - p.b * z], p: { s: 10, r: 28, b: 8 / 3 }, start: [1, 1, 1], dt: 0.005, centre: [0, 0, 25], scale: 1 / 26, cite: 'Lorenz, J. Atmos. Sci. 1963', eq: 'dx/dt = σ(y − x)\ndy/dt = x(ρ − z) − y\ndz/dt = xy − βz' },
  Rössler: { f: ([x, y, z], p) => [-y - z, x + p.a * y, p.b + z * (x - p.c)], p: { a: 0.2, b: 0.2, c: 5.7 }, start: [1, 1, 0], dt: 0.01, centre: [0, 0, 6], scale: 1 / 13, cite: 'Rössler, Phys. Lett. A 1976', eq: 'dx/dt = −y − z\ndy/dt = x + a·y\ndz/dt = b + z(x − c)' },
  Thomas: { f: ([x, y, z], p) => [Math.sin(y) - p.b * x, Math.sin(z) - p.b * y, Math.sin(x) - p.b * z], p: { b: 0.208186 }, start: [0.1, 0, 0], dt: 0.05, centre: [0, 0, 0], scale: 1 / 4.5, cite: 'Thomas, Int. J. Bifurcation & Chaos 1999', eq: 'dx/dt = sin y − b·x\ndy/dt = sin z − b·y\ndz/dt = sin x − b·z' },
  Aizawa: { f: ([x, y, z], p) => [(z - p.b) * x - p.d * y, p.d * x + (z - p.b) * y, p.c + p.a * z - z ** 3 / 3 - (x * x + y * y) * (1 + p.e * z) + p.f * z * x ** 3], p: { a: 0.95, b: 0.7, c: 0.6, d: 3.5, e: 0.25, f: 0.1 }, start: [0.1, 0, 0], dt: 0.01, centre: [0, 0, 0.6], scale: 1 / 1.6, cite: 'Langford, 1984 (Aizawa parameters)', eq: 'dx/dt = (z − b)x − d·y\ndy/dt = d·x + (z − b)y\ndz/dt = c + az − z³/3 − r²(1 + ez) + f·z·x³' },
};

export function rk4(f, s, p, h) {
  const k1 = f(s, p), k2 = f(s.map((v, i) => v + (h / 2) * k1[i]), p), k3 = f(s.map((v, i) => v + (h / 2) * k2[i]), p), k4 = f(s.map((v, i) => v + h * k3[i]), p);
  return s.map((v, i) => v + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

export function trajectory(name, n, { start, p, skip = 500 } = {}) {
  const S = SYSTEMS[name], pp = p || S.p;
  let s = (start || S.start).slice();
  for (let i = 0; i < skip; i++) s = rk4(S.f, s, pp, S.dt);
  const out = [];
  for (let i = 0; i < n; i++) { s = rk4(S.f, s, pp, S.dt); out.push(s); }
  return out;
}

/** Rotate about z (yaw) then x (pitch), perspective-project to 2-D. Returns [sx, sy, depth]. */
export function project([x, y, z], yaw, pitch, dist = 3.2) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const x1 = x * cy - y * sy, y1 = x * sy + y * cy;
  const y2 = y1 * cp - z * sp, z2 = y1 * sp + z * cp;
  const k = dist / (dist + y2);
  return [x1 * k, -z2 * k, y2];
}

export const normalise = (name, s) => { const S = SYSTEMS[name]; return s.map((v, i) => (v - S.centre[i]) * S.scale); };

/** Largest Lyapunov exponent by renormalised twin trajectories (Benettin et al. 1980). */
export function lyapunov(name, steps = 20000, d0 = 1e-8) {
  const S = SYSTEMS[name];
  let a = trajectory(name, 1).at(-1), b = a.map((v, i) => v + (i === 0 ? d0 : 0)), sum = 0;
  for (let i = 0; i < steps; i++) {
    a = rk4(S.f, a, S.p, S.dt); b = rk4(S.f, b, S.p, S.dt);
    const d = Math.hypot(...a.map((v, j) => b[j] - v));
    sum += Math.log(d / d0);
    b = a.map((v, j) => v + ((b[j] - v) * d0) / d);
  }
  return sum / (steps * S.dt);
}
