// Boids flocking (Reynolds 1987), pure.
// - Each bird steers by three local rules within its view radius: separation, alignment, cohesion.
// - Optional predator: birds within its radius flee; the predator chases the nearest bird.
// - Spatial grid keeps neighbour search near O(n); world wraps at the edges.
// - order(): polarisation |mean heading| ∈ [0,1], the standard order parameter of collective motion (Vicsek 1995).
import { rng } from '../../assets/rand.mjs';

export const DEFAULTS = { sep: 1.5, ali: 1.0, coh: 0.9, view: 0.08, sepDist: 0.025, maxSpeed: 0.006, maxForce: 0.0003, fear: 3, noise: 0 };

export function create(n, seed = 1) {
  const r = rng(seed);
  const birds = Array.from({ length: n }, () => {
    const a = r() * Math.PI * 2;
    return { x: r(), y: r(), vx: Math.cos(a) * 0.004, vy: Math.sin(a) * 0.004 };
  });
  return { birds, predator: null, r };
}

const wrapD = (d) => (d > 0.5 ? d - 1 : d < -0.5 ? d + 1 : d);

function grid(birds, cell) {
  const n = Math.max(1, Math.floor(1 / cell)), g = new Map();
  birds.forEach((b, i) => {
    const k = Math.floor(b.x * n) % n + n * (Math.floor(b.y * n) % n);
    (g.get(k) || g.set(k, []).get(k)).push(i);
  });
  return { g, n };
}

function limit(x, y, m) {
  const l = Math.hypot(x, y);
  return l > m ? [(x / l) * m, (y / l) * m] : [x, y];
}

export function step(w, p) {
  const { birds } = w;
  const { g, n } = grid(birds, p.view);
  const out = birds.map((b) => {
    let sx = 0, sy = 0, ax = 0, ay = 0, cx = 0, cy = 0, cnt = 0;
    const gx = Math.floor(b.x * n), gy = Math.floor(b.y * n);
    const keys = new Set();
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) keys.add(((gx + dx + n) % n) + n * ((gy + dy + n) % n));
    for (const key of keys) {
      const list = g.get(key);
      if (!list) continue;
      for (const j of list) {
        const o = birds[j];
        if (o === b) continue;
        const ddx = wrapD(o.x - b.x), ddy = wrapD(o.y - b.y), d = Math.hypot(ddx, ddy);
        if (d > p.view || d === 0) continue;
        cnt++;
        ax += o.vx; ay += o.vy;
        cx += ddx; cy += ddy;
        if (d < p.sepDist) { sx -= ddx / d / d; sy -= ddy / d / d; }
      }
    }
    let fx = 0, fy = 0;
    const steer = (tx, ty, wgt) => {
      const l = Math.hypot(tx, ty);
      if (!l) return;
      let [ux, uy] = [(tx / l) * p.maxSpeed - b.vx, (ty / l) * p.maxSpeed - b.vy];
      [ux, uy] = limit(ux, uy, p.maxForce);
      fx += ux * wgt; fy += uy * wgt;
    };
    if (cnt) {
      steer(sx, sy, p.sep);
      steer(ax, ay, p.ali);
      steer(cx, cy, p.coh);
    }
    if (w.predator) {
      const ddx = wrapD(b.x - w.predator.x), ddy = wrapD(b.y - w.predator.y), d = Math.hypot(ddx, ddy);
      if (d < p.view * 1.5) steer(ddx, ddy, p.fear);
    }
    if (p.noise) { const a = w.r() * Math.PI * 2; fx += Math.cos(a) * p.maxForce * p.noise; fy += Math.sin(a) * p.maxForce * p.noise; }
    let vx = b.vx + fx, vy = b.vy + fy;
    const sp = Math.hypot(vx, vy), lo = p.maxSpeed * 0.5;
    if (sp > p.maxSpeed) { vx = (vx / sp) * p.maxSpeed; vy = (vy / sp) * p.maxSpeed; }
    else if (sp < lo && sp > 0) { vx = (vx / sp) * lo; vy = (vy / sp) * lo; }
    return { x: (b.x + vx + 1) % 1, y: (b.y + vy + 1) % 1, vx, vy };
  });
  w.birds = out;
  if (w.predator) {
    let best = null, bd = Infinity;
    for (const b of out) { const d = Math.hypot(wrapD(b.x - w.predator.x), wrapD(b.y - w.predator.y)); if (d < bd) { bd = d; best = b; } }
    if (best && w.predator.auto) {
      const [vx, vy] = limit(wrapD(best.x - w.predator.x), wrapD(best.y - w.predator.y), p.maxSpeed * 0.9);
      w.predator.x = (w.predator.x + vx + 1) % 1; w.predator.y = (w.predator.y + vy + 1) % 1;
    }
  }
  return w;
}

export function order(birds) {
  let x = 0, y = 0;
  for (const b of birds) { const s = Math.hypot(b.vx, b.vy) || 1; x += b.vx / s; y += b.vy / s; }
  return Math.hypot(x, y) / birds.length;
}

/** Number of flocks: connected groups of birds closer than `link`. */
export function clusters(birds, link) {
  const parent = birds.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const { g, n } = grid(birds, link);
  birds.forEach((b, i) => {
    const gx = Math.floor(b.x * n), gy = Math.floor(b.y * n);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const j of g.get(((gx + dx + n) % n) + n * ((gy + dy + n) % n)) || []) {
        if (j <= i) continue;
        if (Math.hypot(wrapD(birds[j].x - b.x), wrapD(birds[j].y - b.y)) < link) parent[find(i)] = find(j);
      }
    }
  });
  const sizes = new Map();
  birds.forEach((_, i) => { const r = find(i); sizes.set(r, (sizes.get(r) || 0) + 1); });
  return [...sizes.values()].sort((a, b) => b - a);
}
