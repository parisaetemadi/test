// 2-D wave equation (ripple tank), pure.
// - u_tt = c² ∇²u − γ u_t, explicit leapfrog on a grid: u⁺ = 2u − u⁻ + (cΔt/Δx)² ∇²u, with damping.
// - Stable when the Courant number C = cΔt/Δx ≤ 1/√2 in 2-D (CFL condition); create() clamps to 0.5.
// - Walls are cells pinned to 0 (reflecting). An absorbing border (sponge) fades waves near the edge.
// - Sources oscillate sinusoidally; two sources make the classic interference pattern; a barrier with slits shows diffraction.

export function create(w, h, { courant = 0.5, damping = 0.002, sponge = 16 } = {}) {
  const n = w * h, f = () => new Float32Array(n);
  const absorb = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.min(x, y, w - 1 - x, h - 1 - y);
    absorb[x + y * w] = d < sponge ? ((sponge - d) / sponge) ** 2 * 0.12 : 0;
  }
  return { w, h, u: f(), prev: f(), next: f(), wall: new Uint8Array(n), absorb, C2: Math.min(0.5, courant) ** 2, damping, t: 0, sources: [] };
}

export function step(S, dt = 1) {
  const { w, h, u, prev, next, wall, absorb, C2, damping } = S;
  for (const s of S.sources) {
    const v = s.amp * Math.sin(2 * Math.PI * s.freq * S.t + (s.phase || 0));
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const i = s.x + dx + (s.y + dy) * w;
      if (i >= 0 && i < u.length && !wall[i]) u[i] = v;
    }
  }
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = x + y * w;
      if (wall[i]) { next[i] = 0; continue; }
      const lap = u[i - 1] + u[i + 1] + u[i - w] + u[i + w] - 4 * u[i];
      const k = damping + absorb[i];
      next[i] = ((2 - k) * u[i] - (1 - k) * prev[i] + C2 * lap);
    }
  }
  S.prev = u; S.u = next; S.next = prev;
  S.t += dt;
}

export function energy(S) {
  let e = 0;
  for (let i = 0; i < S.u.length; i++) e += S.u[i] * S.u[i];
  return e;
}

export function wallLine(S, x0, y0, x1, y1, on = 1, thick = 1) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
  for (let k = 0; k <= n; k++) {
    const x = Math.round(x0 + ((x1 - x0) * k) / n), y = Math.round(y0 + ((y1 - y0) * k) / n);
    for (let dy = -thick + 1; dy < thick; dy++) for (let dx = -thick + 1; dx < thick; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx > 0 && yy > 0 && xx < S.w - 1 && yy < S.h - 1) { S.wall[xx + yy * S.w] = on; if (on) { S.u[xx + yy * S.w] = 0; S.prev[xx + yy * S.w] = 0; } }
    }
  }
}

/** Wave speed in cells per step and wavelength in cells for a source of frequency f (cycles/step). */
export const speed = (S) => Math.sqrt(S.C2);
export const wavelength = (S, f) => speed(S) / f;

/** Path-difference rule: bright fringes where |r1 − r2| = mλ. Returns predicted angles (radians) for slits d apart. */
export function fringeAngles(d, lambda, maxOrder = 5) {
  const out = [];
  for (let m = -maxOrder; m <= maxOrder; m++) { const s = (m * lambda) / d; if (Math.abs(s) <= 1) out.push({ m, angle: Math.asin(s) }); }
  return out;
}

/** A row of in-phase sources: a flat wavefront heading down. */
const planeWave = (S) => Array.from({ length: Math.floor((S.w - 40) / 3) }, (_, i) => ({ x: 20 + i * 3, y: 24, freq: 0.05, amp: 0.5 }));

export const SCENES = {
  'Two sources': (S) => { const cx = S.w / 2 | 0, y = S.h * 0.3 | 0; S.sources = [{ x: cx - 18, y, freq: 0.05, amp: 1 }, { x: cx + 18, y, freq: 0.05, amp: 1 }]; },
  'Double slit': (S) => {
    const y = S.h * 0.35 | 0, cx = S.w / 2 | 0;
    wallLine(S, 1, y, S.w - 2, y, 1, 2);
    for (const sx of [cx - 14, cx + 14]) wallLine(S, sx - 3, y, sx + 3, y, 0, 2);
    S.sources = planeWave(S);
  },
  'Single slit': (S) => {
    const y = S.h * 0.35 | 0, cx = S.w / 2 | 0;
    wallLine(S, 1, y, S.w - 2, y, 1, 2);
    wallLine(S, cx - 6, y, cx + 6, y, 0, 2);
    S.sources = planeWave(S);
  },
  'Lens-shaped mirror': (S) => {
    const cx = S.w / 2, cy = S.h * 0.15, R = S.h * 0.75;
    for (let a = -0.7; a <= 0.7; a += 0.004) wallLine(S, Math.round(cx + Math.sin(a) * R), Math.round(cy + Math.cos(a) * R), Math.round(cx + Math.sin(a) * R), Math.round(cy + Math.cos(a) * R), 1, 2);
    S.sources = [{ x: Math.round(cx), y: Math.round(cy + R / 2), freq: 0.04, amp: 1.2 }];
  },
  'Rain': (S) => { S.sources = []; S.rain = true; },
};
