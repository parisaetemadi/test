/*
- Galaxy Crash physics: two disk galaxies on a parabolic encounter. Pure, no DOM. Units: G = 1.
- "Restricted" mode follows Toomre & Toomre (1972): each galaxy is a heavy softened core plus a disk of
  massless stars; only the two cores pull. Cheap, so tens of thousands of stars.
- "Self-gravity" mode gives every star mass and sums forces with a Barnes–Hut octree (Barnes & Hut 1986),
  opening angle θ. Cores keep most of the mass so the disks do not fly apart on their own.
- Leapfrog (kick–drift–kick) integration; it is symplectic, so energy errors stay bounded.
*/
import { rng as makeRng } from '../../assets/rand.mjs';

const DEG = Math.PI / 180;

/** Parabolic two-body orbit: relative position/velocity at separation r0 before pericentre q (total mass M). */
export function parabolicStart(M, q, r0) {
  if (q < 1e-3) return { pos: [-r0, 0, 0], vel: [Math.sqrt((2 * M) / r0), 0, 0] }; // head-on: straight through
  const p = 2 * q, f = -Math.acos(Math.min(1, p / r0 - 1)), r = p / (1 + Math.cos(f)), k = Math.sqrt(M / p);
  const vr = k * Math.sin(f), vt = k * (1 + Math.cos(f)), c = Math.cos(f), s = Math.sin(f);
  return { pos: [r * c, r * s, 0], vel: [vr * c - vt * s, vr * s + vt * c, 0] };
}

/** Rotate a vector from a disk's own frame (normal = z) into the orbit frame by inclination i and argument w. */
function orient(v, i, w) {
  const [x, y, z] = v, ci = Math.cos(i * DEG), si = Math.sin(i * DEG), cw = Math.cos(w * DEG), sw = Math.sin(w * DEG);
  const y1 = y * ci - z * si, z1 = y * si + z * ci;
  return [x * cw - y1 * sw, x * sw + y1 * cw, z1];
}

/**
 * Build a scene. Returns typed arrays: pos/vel (3 per body), mass, gal (0 or 1, -1 for cores' own index).
 * Bodies 0 and 1 are the cores; then stars.
 */
export function setup(o) {
  const { m1 = 1, m2 = 1, q = 1, r0 = 6, stars = 8000, R1 = 1, R2 = 1, i1 = 0, w1 = 0, i2 = 0, w2 = 0, eps = 0.1, retro2 = false, selfGrav = false, diskFrac = 0.2, seed = 1 } = o;
  const r = makeRng(seed), M = m1 + m2, orb = parabolicStart(M, q, r0);
  const n = 2 + stars, pos = new Float64Array(3 * n), vel = new Float64Array(3 * n), mass = new Float64Array(n), gal = new Int8Array(n);
  const f1 = m2 / M, f2 = m1 / M;
  for (let k = 0; k < 3; k++) { pos[k] = -f1 * orb.pos[k]; vel[k] = -f1 * orb.vel[k]; pos[3 + k] = f2 * orb.pos[k]; vel[3 + k] = f2 * orb.vel[k]; }
  const n1 = Math.round((stars * m1) / M), cores = [[m1, R1, i1, w1, false], [m2, R2, i2, w2, retro2]];
  mass[0] = m1 * (selfGrav ? 1 - diskFrac : 1); mass[1] = m2 * (selfGrav ? 1 - diskFrac : 1); gal[0] = 0; gal[1] = 1;
  for (let s = 0; s < stars; s++) {
    const g = s < n1 ? 0 : 1, [mc, R, inc, arg, retro] = cores[g], ns = g ? stars - n1 : n1;
    const rad = R * (0.12 + 0.88 * Math.sqrt(r())), th = r() * Math.PI * 2;
    // enclosed mass for circular speed: core (+ disk inside rad in self-gravity mode, uniform-surface approx)
    const menc = selfGrav ? mc * (1 - diskFrac) + mc * diskFrac * ((rad * rad - (0.12 * R) ** 2) / (R * R - (0.12 * R) ** 2)) : mc;
    const v = Math.sqrt((menc * rad * rad) / (rad * rad + eps * eps) ** 1.5) * (retro ? -1 : 1);
    const p = orient([rad * Math.cos(th), rad * Math.sin(th), 0], inc, arg), u = orient([-v * Math.sin(th), v * Math.cos(th), 0], inc, arg), b = 3 * (2 + s);
    for (let k = 0; k < 3; k++) { pos[b + k] = pos[3 * g + k] + p[k]; vel[b + k] = vel[3 * g + k] + u[k]; }
    mass[2 + s] = selfGrav ? (mc * diskFrac) / ns : 0; gal[2 + s] = g;
  }
  return { n, pos, vel, mass, gal, eps, t: 0, selfGrav, theta: 0.7, acc: new Float64Array(3 * n) };
}

// ---------- forces ----------
/** Direct summation over massive bodies (reference, and restricted mode). */
export function accelDirect(S, out = S.acc) {
  const { n, pos, mass, eps } = S, e2 = eps * eps;
  out.fill(0);
  const src = []; for (let j = 0; j < n; j++) if (mass[j] > 0) src.push(j);
  for (let i = 0; i < n; i++) {
    const xi = pos[3 * i], yi = pos[3 * i + 1], zi = pos[3 * i + 2];
    let ax = 0, ay = 0, az = 0;
    for (const j of src) {
      if (j === i) continue;
      const dx = pos[3 * j] - xi, dy = pos[3 * j + 1] - yi, dz = pos[3 * j + 2] - zi, d2 = dx * dx + dy * dy + dz * dz + e2, f = mass[j] / (d2 * Math.sqrt(d2));
      ax += f * dx; ay += f * dy; az += f * dz;
    }
    out[3 * i] = ax; out[3 * i + 1] = ay; out[3 * i + 2] = az;
  }
  return out;
}

/** Barnes–Hut octree in flat arrays. Returns a tree for accelTree. */
export function buildTree(S) {
  const { n, pos, mass } = S;
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) if (mass[i] > 0) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[3 * i + k]); hi[k] = Math.max(hi[k], pos[3 * i + k]); }
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * 1.001 + 1e-9;
  const cap = 4 * n + 16, child = new Int32Array(8 * cap).fill(-1), cx = new Float64Array(cap), cy = new Float64Array(cap), cz = new Float64Array(cap), half = new Float64Array(cap);
  const m = new Float64Array(cap), mx = new Float64Array(cap), my = new Float64Array(cap), mz = new Float64Array(cap), body = new Int32Array(cap).fill(-1);
  let nodes = 1;
  cx[0] = lo[0] + size / 2; cy[0] = lo[1] + size / 2; cz[0] = lo[2] + size / 2; half[0] = size / 2;
  const octant = (nd, i) => (pos[3 * i] > cx[nd] ? 1 : 0) | (pos[3 * i + 1] > cy[nd] ? 2 : 0) | (pos[3 * i + 2] > cz[nd] ? 4 : 0);
  const make = (nd, o) => { const k = nodes++, hh = half[nd] / 2; half[k] = hh; cx[k] = cx[nd] + (o & 1 ? hh : -hh); cy[k] = cy[nd] + (o & 2 ? hh : -hh); cz[k] = cz[nd] + (o & 4 ? hh : -hh); child[8 * nd + o] = k; return k; };
  const insert = (i) => {
    let nd = 0;
    for (let depth = 0; depth < 60; depth++) {
      m[nd] += mass[i]; mx[nd] += mass[i] * pos[3 * i]; my[nd] += mass[i] * pos[3 * i + 1]; mz[nd] += mass[i] * pos[3 * i + 2];
      const isLeaf = child.subarray(8 * nd, 8 * nd + 8).every((c) => c < 0);
      if (isLeaf && body[nd] < 0 && m[nd] === mass[i]) { body[nd] = i; return; }
      if (isLeaf && body[nd] >= 0) { const j = body[nd]; body[nd] = -1; const o = octant(nd, j), k = make(nd, o); body[k] = j; m[k] = mass[j]; mx[k] = mass[j] * pos[3 * j]; my[k] = mass[j] * pos[3 * j + 1]; mz[k] = mass[j] * pos[3 * j + 2]; }
      const o = octant(nd, i); nd = child[8 * nd + o] >= 0 ? child[8 * nd + o] : make(nd, o);
    }
    body[nd] = i; // coincident points: stop splitting
  };
  for (let i = 0; i < n; i++) if (mass[i] > 0) insert(i);
  for (let k = 0; k < nodes; k++) if (m[k] > 0) { mx[k] /= m[k]; my[k] /= m[k]; mz[k] /= m[k]; }
  return { nodes, child, half, m, mx, my, mz, body };
}

export function accelTree(S, out = S.acc, theta = S.theta) {
  const T = buildTree(S), { n, pos, eps } = S, e2 = eps * eps, t2 = theta * theta, stack = new Int32Array(64 * 8 + 64);
  for (let i = 0; i < n; i++) {
    const xi = pos[3 * i], yi = pos[3 * i + 1], zi = pos[3 * i + 2];
    let ax = 0, ay = 0, az = 0, sp = 0;
    stack[sp++] = 0;
    while (sp) {
      const k = stack[--sp];
      if (T.m[k] === 0 || T.body[k] === i) continue;
      const dx = T.mx[k] - xi, dy = T.my[k] - yi, dz = T.mz[k] - zi, d2 = dx * dx + dy * dy + dz * dz, w = 2 * T.half[k];
      let leaf = true;
      for (let o = 0; o < 8; o++) if (T.child[8 * k + o] >= 0) { leaf = false; break; }
      if (leaf || w * w < t2 * d2) {
        const r2 = d2 + e2, f = T.m[k] / (r2 * Math.sqrt(r2));
        ax += f * dx; ay += f * dy; az += f * dz;
      } else for (let o = 0; o < 8; o++) { const c = T.child[8 * k + o]; if (c >= 0) stack[sp++] = c; }
    }
    out[3 * i] = ax; out[3 * i + 1] = ay; out[3 * i + 2] = az;
  }
  return out;
}

export const accel = (S) => (S.selfGrav ? accelTree(S) : accelDirect(S));

/** One leapfrog step (kick–drift–kick). S.acc must hold the current acceleration. */
export function step(S, dt) {
  const { n, pos, vel, acc } = S;
  for (let k = 0; k < 3 * n; k++) { vel[k] += 0.5 * dt * acc[k]; pos[k] += dt * vel[k]; }
  accel(S);
  for (let k = 0; k < 3 * n; k++) vel[k] += 0.5 * dt * acc[k];
  S.t += dt;
}

/** Total energy of the massive bodies (softened potential, direct sum). */
export function energy(S) {
  const { n, pos, vel, mass, eps } = S, e2 = eps * eps, idx = [];
  for (let i = 0; i < n; i++) if (mass[i] > 0) idx.push(i);
  let K = 0, U = 0;
  for (const i of idx) K += 0.5 * mass[i] * (vel[3 * i] ** 2 + vel[3 * i + 1] ** 2 + vel[3 * i + 2] ** 2);
  for (let a = 0; a < idx.length; a++) for (let b = a + 1; b < idx.length; b++) {
    const i = idx[a], j = idx[b], d2 = (pos[3 * i] - pos[3 * j]) ** 2 + (pos[3 * i + 1] - pos[3 * j + 1]) ** 2 + (pos[3 * i + 2] - pos[3 * j + 2]) ** 2;
    U -= (mass[i] * mass[j]) / Math.sqrt(d2 + e2);
  }
  return K + U;
}

/** Separation of the two cores. */
export const separation = (S) => Math.hypot(S.pos[0] - S.pos[3], S.pos[1] - S.pos[4], S.pos[2] - S.pos[5]);

/**
 * Where each star ended up, judged by its energy relative to each core (two-body estimate):
 * 0 = bound to its own galaxy, 1 = captured by the other, 2 = unbound (tails, escapers).
 */
export function fateOf(S, mcore = [S.mass[0], S.mass[1]], out = new Int8Array(S.n)) {
  const { n, pos, vel, gal, eps } = S;
  for (let i = 2; i < n; i++) {
    let E0 = 0, E1 = 0;
    for (let c = 0; c < 2; c++) {
      const dx = pos[3 * i] - pos[3 * c], dy = pos[3 * i + 1] - pos[3 * c + 1], dz = pos[3 * i + 2] - pos[3 * c + 2];
      const dv2 = (vel[3 * i] - vel[3 * c]) ** 2 + (vel[3 * i + 1] - vel[3 * c + 1]) ** 2 + (vel[3 * i + 2] - vel[3 * c + 2]) ** 2;
      const E = 0.5 * dv2 - mcore[c] / Math.sqrt(dx * dx + dy * dy + dz * dz + eps * eps);
      if (c) E1 = E; else E0 = E;
    }
    const own = gal[i] ? E1 : E0, oth = gal[i] ? E0 : E1;
    out[i] = own < 0 && own <= oth ? 0 : oth < 0 ? 1 : own < 0 ? 0 : 2;
  }
  return out;
}

export function fates(S, mcore) {
  const f = fateOf(S, mcore), out = [[0, 0, 0], [0, 0, 0]];
  for (let i = 2; i < S.n; i++) out[S.gal[i]][f[i]]++;
  return out;
}

export const PRESETS = {
  'Tidal tails': { m1: 1, m2: 1, q: 1, r0: 6, i1: 15, w1: -30, i2: 60, w2: -30, R1: 1, R2: 1, dt: 0.01, cam: [0.3, 1.25], note: 'Two equal disks swing past. Stars on the near side are flung into long curved tails, like the Antennae (Toomre & Toomre 1972).' },
  'Bridge': { m1: 1, m2: 0.25, q: 1.2, r0: 6, i1: 0, w1: 0, i2: 50, w2: 0, R1: 1, R2: 0.5, dt: 0.01, cam: [0, 1.5], note: 'A small companion pulls a bridge of stars towards itself and leaves a counter-tail behind, the shape of M51 and its companion.' },
  'Ring': { m1: 1, m2: 0.5, q: 0, end: 12, r0: 5, i1: 90, w1: 90, i2: 0, w2: 0, R1: 1.2, R2: 0.4, dt: 0.005, cam: [1.45, 0.35], note: 'A compact galaxy plunges straight through a disk. The sudden pull and release sends a ring of stars rippling outwards (Lynds & Toomre 1976, the Cartwheel).' },
  'Merger': { m1: 1, m2: 0.8, q: 0.4, r0: 5, i1: 30, w1: 20, i2: -40, w2: 70, R1: 1.5, R2: 1.3, diskFrac: 0.5, mode: 'self', end: 24, dt: 0.01, cam: [0.4, 1.0], note: 'Full gravity, heavy disks. At each pass the cores hand orbital energy to the stars (dynamical friction), swing back and finally merge into one blob. Heavy cold disks also break into clumps: that is Toomre\'s disk instability, not a bug.' },
  'Retrograde': { m1: 1, m2: 1, q: 1, r0: 6, i1: 15, w1: -30, i2: 15, w2: -30, R1: 1, R2: 1, retro2: true, dt: 0.01, cam: [0.3, 1.25], note: 'Same pass as Tidal tails, but the orange disk spins the other way. Its stars barely respond: tails need the disk to turn with the orbit.' },
};
