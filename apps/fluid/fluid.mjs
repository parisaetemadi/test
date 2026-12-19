// Stable fluids (Stam 1999), pure, on an N×N grid with a 1-cell boundary.
// - Velocity (u, v) and three dye channels; each step: add forces → diffuse → project → advect → project.
// - project() makes the flow divergence-free (incompressible) by solving a Poisson equation with Gauss–Seidel.
// - Semi-Lagrangian advection is unconditionally stable, which is why you can stir as hard as you like.
// - vorticity confinement adds back small swirls that numerical damping erases (Fedkiw et al. 2001).

export function create(N) {
  const size = (N + 2) * (N + 2), f = () => new Float32Array(size);
  return { N, u: f(), v: f(), u0: f(), v0: f(), dye: [f(), f(), f()], tmp: f(), p: f(), div: f(), curl: f() };
}

export const IX = (N, i, j) => i + (N + 2) * j;

function setBnd(N, b, x) {
  for (let i = 1; i <= N; i++) {
    x[IX(N, 0, i)] = b === 1 ? -x[IX(N, 1, i)] : x[IX(N, 1, i)];
    x[IX(N, N + 1, i)] = b === 1 ? -x[IX(N, N, i)] : x[IX(N, N, i)];
    x[IX(N, i, 0)] = b === 2 ? -x[IX(N, i, 1)] : x[IX(N, i, 1)];
    x[IX(N, i, N + 1)] = b === 2 ? -x[IX(N, i, N)] : x[IX(N, i, N)];
  }
  x[IX(N, 0, 0)] = 0.5 * (x[IX(N, 1, 0)] + x[IX(N, 0, 1)]);
  x[IX(N, 0, N + 1)] = 0.5 * (x[IX(N, 1, N + 1)] + x[IX(N, 0, N)]);
  x[IX(N, N + 1, 0)] = 0.5 * (x[IX(N, N, 0)] + x[IX(N, N + 1, 1)]);
  x[IX(N, N + 1, N + 1)] = 0.5 * (x[IX(N, N, N + 1)] + x[IX(N, N + 1, N)]);
}

function linSolve(N, b, x, x0, a, c, iters) {
  const W = N + 2;
  for (let k = 0; k < iters; k++) {
    for (let j = 1; j <= N; j++) for (let i = 1; i <= N; i++) {
      const id = i + W * j;
      x[id] = (x0[id] + a * (x[id - 1] + x[id + 1] + x[id - W] + x[id + W])) / c;
    }
    setBnd(N, b, x);
  }
}

function diffuse(N, b, x, x0, diff, dt, iters) {
  const a = dt * diff * N * N;
  x.set(x0);
  linSolve(N, b, x, x0, a, 1 + 4 * a, iters);
}

function advect(N, b, d, d0, u, v, dt) {
  const W = N + 2, dt0 = dt * N;
  for (let j = 1; j <= N; j++) for (let i = 1; i <= N; i++) {
    const id = i + W * j;
    let x = i - dt0 * u[id], y = j - dt0 * v[id];
    x = Math.max(0.5, Math.min(N + 0.5, x)); y = Math.max(0.5, Math.min(N + 0.5, y));
    const i0 = Math.floor(x), j0 = Math.floor(y), s1 = x - i0, t1 = y - j0, s0 = 1 - s1, t0 = 1 - t1;
    d[id] = s0 * (t0 * d0[i0 + W * j0] + t1 * d0[i0 + W * (j0 + 1)]) + s1 * (t0 * d0[i0 + 1 + W * j0] + t1 * d0[i0 + 1 + W * (j0 + 1)]);
  }
  setBnd(N, b, d);
}

export function project(N, u, v, p, div, iters = 20) {
  const W = N + 2, h = 1 / N;
  for (let j = 1; j <= N; j++) for (let i = 1; i <= N; i++) {
    const id = i + W * j;
    div[id] = -0.5 * h * (u[id + 1] - u[id - 1] + v[id + W] - v[id - W]);
    p[id] = 0;
  }
  setBnd(N, 0, div); setBnd(N, 0, p);
  linSolve(N, 0, p, div, 1, 4, iters);
  for (let j = 1; j <= N; j++) for (let i = 1; i <= N; i++) {
    const id = i + W * j;
    u[id] -= (0.5 * (p[id + 1] - p[id - 1])) / h;
    v[id] -= (0.5 * (p[id + W] - p[id - W])) / h;
  }
  setBnd(N, 1, u); setBnd(N, 2, v);
}

/** Mean absolute divergence over the interior — ~0 after project(). */
export function divergence(F) {
  const { N, u, v } = F, W = N + 2;
  let s = 0;
  for (let j = 1; j <= N; j++) for (let i = 1; i <= N; i++) {
    const id = i + W * j;
    s += Math.abs((u[id + 1] - u[id - 1] + v[id + W] - v[id - W]) * 0.5 * N);
  }
  return s / (N * N);
}

function confine(F, eps, dt) {
  const { N, u, v, curl } = F, W = N + 2;
  for (let j = 1; j <= N; j++) for (let i = 1; i <= N; i++) {
    const id = i + W * j;
    curl[id] = 0.5 * N * ((v[id + 1] - v[id - 1]) - (u[id + W] - u[id - W]));
  }
  for (let j = 2; j < N; j++) for (let i = 2; i < N; i++) {
    const id = i + W * j;
    const nx = 0.5 * (Math.abs(curl[id + 1]) - Math.abs(curl[id - 1]));
    const ny = 0.5 * (Math.abs(curl[id + W]) - Math.abs(curl[id - W]));
    const l = Math.hypot(nx, ny) + 1e-6;
    u[id] += (eps * dt * (ny / l) * curl[id]) / N;
    v[id] -= (eps * dt * (nx / l) * curl[id]) / N;
  }
}

/** One time step. opts: { visc, diff, fade, vort, iters }. */
export function step(F, dt, { visc = 0, diff = 0, fade = 0.995, vort = 0, iters = 16 } = {}) {
  const { N, u, v, u0, v0, p, div, tmp } = F;
  if (vort) confine(F, vort, dt);
  if (visc > 0) {
    u0.set(u); v0.set(v);
    diffuse(N, 1, u, u0, visc, dt, iters); diffuse(N, 2, v, v0, visc, dt, iters);
  }
  project(N, u, v, p, div, iters);
  u0.set(u); v0.set(v);
  advect(N, 1, u, u0, u0, v0, dt); advect(N, 2, v, v0, u0, v0, dt);
  project(N, u, v, p, div, iters);
  for (const d of F.dye) {
    if (diff > 0) { tmp.set(d); diffuse(N, 0, d, tmp, diff, dt, 4); }
    tmp.set(d);
    advect(N, 0, d, tmp, u, v, dt);
    if (fade < 1) for (let k = 0; k < d.length; k++) d[k] *= fade;
  }
}

/** Add a Gaussian splat of velocity and colour at (x, y) ∈ [0,1]². */
export function splat(F, x, y, dx, dy, rgb, radius = 0.03) {
  const { N, u, v, dye } = F, W = N + 2, r2 = (radius * N) ** 2;
  const ci = x * N + 0.5, cj = y * N + 0.5, R = Math.ceil(radius * N * 3);
  for (let j = Math.max(1, Math.floor(cj - R)); j <= Math.min(N, Math.ceil(cj + R)); j++) {
    for (let i = Math.max(1, Math.floor(ci - R)); i <= Math.min(N, Math.ceil(ci + R)); i++) {
      const g = Math.exp(-((i - ci) ** 2 + (j - cj) ** 2) / r2), id = i + W * j;
      u[id] += dx * g; v[id] += dy * g;
      if (rgb) for (let c = 0; c < 3; c++) dye[c][id] += rgb[c] * g;
    }
  }
}

export function totalDye(F) { let s = 0; for (const d of F.dye) for (const x of d) s += x; return s; }
