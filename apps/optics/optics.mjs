/*
- Light Bench maths: 2D geometric optics with real glass dispersion. Pure, no DOM.
- Every element compiles to outline surfaces (segments, circular arcs, parabolas) in its own frame;
  rays are moved into that frame to intersect, so elements can be dragged and rotated freely.
- At each glass surface a ray splits by Fresnel's equations (unpolarised light); total internal
  reflection falls out when Snell has no solution. Media are glass-in-air: elements must not overlap.
- Refractive index from published Sellmeier fits (MATERIALS[*].src). Wavelength colours use the
  CIE 1931 matching functions through the analytic fit of Wyman, Sloan & Shirley (2013).
- followPath() traces one chosen path (T = transmit, R = reflect) for the theory checks.
*/

export const W = 1200, H = 640;
const EPS = 1e-6, FAR = 5000, TAU = Math.PI * 2, DEG = Math.PI / 180;

export const MATERIALS = {
  water: { name: 'Water', B: [0.5684027565, 0.1726177391, 0.02086189578, 0.1130748688], C: [0.005101829712, 0.01821153936, 0.02620722293, 10.69792721], src: 'Daimon & Masumura 2007, Appl. Opt. 46:3811', url: 'https://doi.org/10.1364/AO.46.003811' },
  silica: { name: 'Fused silica', B: [0.6961663, 0.4079426, 0.8974794], C: [0.0684043 ** 2, 0.1162414 ** 2, 9.896161 ** 2], src: 'Malitson 1965, JOSA 55:1205', url: 'https://doi.org/10.1364/JOSA.55.001205' },
  bk7: { name: 'Crown glass (N-BK7)', B: [1.03961212, 0.231792344, 1.01046945], C: [0.00600069867, 0.0200179144, 103.560653], src: 'SCHOTT optical glass data sheet', url: 'https://www.schott.com/en-us/interactive-abbe-diagram' },
  sf11: { name: 'Dense flint (SF11)', B: [1.73759695, 0.313747346, 1.89878101], C: [0.013188707, 0.0623068142, 155.23629], src: 'SCHOTT optical glass data sheet', url: 'https://www.schott.com/en-us/interactive-abbe-diagram' },
  diamond: { name: 'Diamond', B: [0.3306, 4.3356], C: [0.175 ** 2, 0.106 ** 2], src: 'Peter 1923, Z. Phys. 15:358', url: 'https://doi.org/10.1007/BF01330484' },
};

export function index(mat, lamNm) {
  const m = MATERIALS[mat];
  if (!m) return 1;
  const l2 = (lamNm / 1000) ** 2;
  let s = 1;
  for (let i = 0; i < m.B.length; i++) s += (m.B[i] * l2) / (l2 - m.C[i]);
  return Math.sqrt(s);
}

/** Abbe number V_d = (n_d − 1)/(n_F − n_C): lower = more rainbow. */
export const abbe = (mat) => (index(mat, 587.56) - 1) / (index(mat, 486.13) - index(mat, 656.27));

// ---------- colour ----------
const gp = (x, m, s1, s2) => { const t = (x - m) / (x < m ? s1 : s2); return Math.exp(-0.5 * t * t); };
export function cmf(l) {
  return [
    1.056 * gp(l, 599.8, 37.9, 31.0) + 0.362 * gp(l, 442.0, 16.0, 26.7) - 0.065 * gp(l, 501.1, 20.4, 26.2),
    0.821 * gp(l, 568.8, 46.9, 40.5) + 0.286 * gp(l, 530.9, 16.3, 31.1),
    1.217 * gp(l, 437.0, 11.8, 36.0) + 0.681 * gp(l, 459.0, 26.0, 13.8),
  ];
}
const xyz2rgb = ([X, Y, Z]) => [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z];
const enc = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

/** Display colour of one wavelength (0–1 sRGB): out-of-gamut negatives are lifted by adding white. */
export function wavelengthRGB(l) {
  let c = xyz2rgb(cmf(l));
  const lo = Math.min(...c);
  if (lo < 0) c = c.map((v) => v - lo);
  const hi = Math.max(...c) || 1;
  const fade = l < 420 ? 0.3 + 0.7 * (l - 380) / 40 : l > 660 ? 0.3 + 0.7 * (700 - l) / 40 : 1;
  return c.map((v) => enc(Math.max(0, v / hi)) * Math.max(0.3, fade));
}

/** K wavelengths spanning the visible band, with linear-RGB weights that add up to white (1,1,1). */
export function spectrum(K) {
  const lams = Array.from({ length: K }, (_, i) => 400 + (i + 0.5) * 300 / K);
  const raw = lams.map((l) => xyz2rgb(cmf(l)).map((v) => Math.max(0, v)));
  const sum = [0, 1, 2].map((c) => raw.reduce((s, w) => s + w[c], 0));
  return lams.map((lam, i) => ({ lam, w: raw[i].map((v, c) => v / sum[c]) }));
}

// ---------- shapes ----------
const seg = (ax, ay, bx, by, nx, ny) => ({ t: 'seg', ax, ay, bx, by, nx, ny });
function poly(pts) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length]; area += x0 * y1 - x1 * y0; }
  const s = area > 0 ? 1 : -1;
  return pts.map(([ax, ay], i) => {
    const [bx, by] = pts[(i + 1) % pts.length], L = Math.hypot(bx - ax, by - ay);
    return seg(ax, ay, bx, by, (s * (by - ay)) / L, (-s * (bx - ax)) / L);
  });
}
const arc = (cx, cy, r, a0, span, s) => ({ t: 'arc', cx, cy, r, a0, span, s });

/** Lens curvature slider value c ∈ [−1, 1] → signed radius (∞ when flat). */
export const radiusFromCurv = (c, h) => (Math.abs(c) < 1e-3 ? Infinity : h / (0.985 * c));

/** Thick spherical lens on the local x axis. R > 0 = centre of curvature to the right. */
export function lensGeometry({ c1, c2, t, h }) {
  const R1 = radiusFromCurv(c1, h), R2 = radiusFromCurv(c2, h);
  const sag = (R) => (Number.isFinite(R) ? Math.sign(R) * (Math.abs(R) - Math.sqrt(R * R - h * h)) : 0);
  const edge = t - sag(R1) + sag(R2);
  const tt = edge < 4 ? t + 4 - edge : t;
  const xf = -tt / 2 + sag(R1), xb = tt / 2 + sag(R2);
  return { R1, R2, t: tt, h, xf, xb };
}

export function shapeOf(e) {
  switch (e.type) {
    case 'lens': {
      const g = lensGeometry(e), S = [];
      if (Number.isFinite(g.R1)) { const a = Math.asin(e.h / Math.abs(g.R1)); S.push(arc(-g.t / 2 + g.R1, 0, Math.abs(g.R1), (g.R1 > 0 ? Math.PI : 0) - a, 2 * a, Math.sign(g.R1))); }
      else S.push(seg(-g.t / 2, -e.h, -g.t / 2, e.h, -1, 0));
      if (Number.isFinite(g.R2)) { const a = Math.asin(e.h / Math.abs(g.R2)); S.push(arc(g.t / 2 + g.R2, 0, Math.abs(g.R2), (g.R2 < 0 ? 0 : Math.PI) - a, 2 * a, -Math.sign(g.R2))); }
      else S.push(seg(g.t / 2, -e.h, g.t / 2, e.h, 1, 0));
      S.push(seg(g.xf, e.h, g.xb, e.h, 0, 1), seg(g.xf, -e.h, g.xb, -e.h, 0, -1));
      return { kind: 'glass', S, geo: g };
    }
    case 'prism': {
      const A = e.A * DEG, L = e.size, B = 2 * L * Math.sin(A / 2), Hh = L * Math.cos(A / 2), c = Hh / 3;
      return { kind: 'glass', S: poly([[0, -Hh + c], [B / 2, c], [-B / 2, c]]) };
    }
    case 'block': return { kind: 'glass', S: poly([[-e.w / 2, -e.h / 2], [e.w / 2, -e.h / 2], [e.w / 2, e.h / 2], [-e.w / 2, e.h / 2]]) };
    case 'ball': return { kind: 'glass', S: [arc(0, 0, e.r, 0, TAU, 1)] };
    case 'fibre': {
      const sw = e.sweep * DEG, a0 = -Math.PI / 2 - sw / 2, a1 = a0 + sw, ri = e.R - e.w / 2, ro = e.R + e.w / 2;
      return {
        kind: 'glass', S: [
          arc(0, 0, ro, a0, sw, 1), arc(0, 0, ri, a0, sw, -1),
          seg(ri * Math.cos(a0), ri * Math.sin(a0), ro * Math.cos(a0), ro * Math.sin(a0), Math.sin(a0), -Math.cos(a0)),
          seg(ri * Math.cos(a1), ri * Math.sin(a1), ro * Math.cos(a1), ro * Math.sin(a1), -Math.sin(a1), Math.cos(a1)),
        ],
      };
    }
    case 'gem': return { kind: 'glass', S: poly(brilliant(e.size)) };
    case 'mirror': return { kind: 'mirror', S: [seg(0, -e.len / 2, 0, e.len / 2, 1, 0)] };
    case 'curved': { const a = Math.asin(Math.min(0.99, e.h / e.R)); return { kind: 'mirror', S: [arc(-e.R, 0, e.R, -a, 2 * a, 1)] }; }
    case 'parabolic': return { kind: 'mirror', S: [{ t: 'par', f: e.f, h: e.h }] };
    case 'screen': return { kind: 'screen', S: [seg(0, -e.len / 2, 0, e.len / 2, 1, 0)] };
    case 'stop': return { kind: 'stop', S: [seg(0, -e.len / 2, 0, e.len / 2, 1, 0)] };
    default: return null;
  }
}

/** Round brilliant cross-section with Tolkowsky's (1919) proportions, girdle diameter = size. */
export function brilliant(size) {
  const D = size, tab = 0.53 * D, crown = (D / 2 - tab / 2) * Math.tan(34.5 * DEG), pav = (D / 2) * Math.tan(40.75 * DEG), g = 0.02 * D;
  const y0 = -(crown + g / 2) + (crown + g + pav) * 0.42;
  return [[-tab / 2, -crown - g / 2], [tab / 2, -crown - g / 2], [D / 2, -g / 2], [D / 2, g / 2], [0, g / 2 + pav], [-D / 2, g / 2], [-D / 2, -g / 2]]
    .map(([x, y]) => [x, y - y0]);
}

export const isSource = (e) => e.type === 'laser' || e.type === 'beam' || e.type === 'lamp';

export function compile(scene) {
  return scene.elements.filter((e) => !isSource(e)).map((e) => {
    const sh = shapeOf(e);
    return sh && { e, ...sh, c: Math.cos(e.angle * DEG), s: Math.sin(e.angle * DEG) };
  }).filter(Boolean);
}

// ---------- intersection (local frame) ----------
function hitSurface(S, px, py, dx, dy) {
  if (S.t === 'seg') {
    const ex = S.bx - S.ax, ey = S.by - S.ay, den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) return null;
    const qx = S.ax - px, qy = S.ay - py, t = (qx * ey - qy * ex) / den, u = (qx * dy - qy * dx) / den;
    if (t <= EPS || u < 0 || u > 1) return null;
    return { t, nx: S.nx, ny: S.ny, u };
  }
  if (S.t === 'arc') {
    const ox = px - S.cx, oy = py - S.cy, b = ox * dx + oy * dy, c = ox * ox + oy * oy - S.r * S.r, disc = b * b - c;
    if (disc < 0) return null;
    const q = Math.sqrt(disc);
    for (const t of [-b - q, -b + q]) {
      if (t <= EPS) continue;
      const x = ox + t * dx, y = oy + t * dy;
      if (S.span < TAU - 1e-9) { const a = (((Math.atan2(y, x) - S.a0) % TAU) + TAU) % TAU; if (a > S.span) continue; }
      return { t, nx: (S.s * x) / S.r, ny: (S.s * y) / S.r };
    }
    return null;
  }
  const a = dy * dy, b = 2 * py * dy + 4 * S.f * dx, c = py * py + 4 * S.f * px;
  const roots = Math.abs(a) < 1e-12 ? [-c / b] : (() => { const d = b * b - 4 * a * c; if (d < 0) return []; const q = Math.sqrt(d); return [(-b - q) / (2 * a), (-b + q) / (2 * a)].sort((u, v) => u - v); })();
  for (const t of roots) {
    if (!(t > EPS)) continue;
    const y = py + t * dy;
    if (Math.abs(y) > S.h) continue;
    const L = Math.hypot(4 * S.f, 2 * y);
    return { t, nx: (4 * S.f) / L, ny: (2 * y) / L };
  }
  return null;
}

/** Nearest hit of a world ray against compiled elements: { t, x, y, nx, ny (world), obj, u }. */
export function nearest(objs, px, py, dx, dy) {
  let best = null;
  for (const o of objs) {
    const rx = px - o.e.x, ry = py - o.e.y, lx = o.c * rx + o.s * ry, ly = -o.s * rx + o.c * ry, ldx = o.c * dx + o.s * dy, ldy = -o.s * dx + o.c * dy;
    for (const S of o.S) {
      const h = hitSurface(S, lx, ly, ldx, ldy);
      if (h && (!best || h.t < best.t)) best = { t: h.t, nx: o.c * h.nx - o.s * h.ny, ny: o.s * h.nx + o.c * h.ny, obj: o, u: h.u };
    }
  }
  if (best) { best.x = px + best.t * dx; best.y = py + best.t * dy; }
  return best;
}

export function fresnel(n1, n2, cosi) {
  const sint = (n1 / n2) * Math.sqrt(Math.max(0, 1 - cosi * cosi));
  if (sint >= 1) return { R: 1, tir: true };
  const cost = Math.sqrt(1 - sint * sint);
  const rs = (n1 * cosi - n2 * cost) / (n1 * cosi + n2 * cost), rp = (n2 * cosi - n1 * cost) / (n2 * cosi + n1 * cost);
  return { R: (rs * rs + rp * rp) / 2, cost, tir: false };
}

/** Optics at one glass hit: incoming direction, outward normal, material, wavelength. */
function interface_(dx, dy, nx, ny, mat, lam) {
  const ng = index(mat, lam), dot = dx * nx + dy * ny, entering = dot < 0;
  const n1 = entering ? 1 : ng, n2 = entering ? ng : 1;
  const fx = entering ? nx : -nx, fy = entering ? ny : -ny, cosi = Math.abs(dot);
  const F = fresnel(n1, n2, cosi);
  const refl = [dx + 2 * cosi * fx, dy + 2 * cosi * fy];
  let refr = null;
  if (!F.tir) { const eta = n1 / n2, k = eta * cosi - F.cost; refr = [eta * dx + k * fx, eta * dy + k * fy]; }
  return { R: F.R, tir: F.tir, refl, refr };
}

// ---------- sources ----------
export function emit(scene, K = 16) {
  const rays = [], spec = spectrum(K), colours = [];
  const colourOf = (e) => {
    if (e.white) return spec.map(({ lam, w }) => { colours.push(w); return { lam, c: colours.length - 1 }; });
    colours.push(wavelengthRGB(e.lam)); return [{ lam: e.lam, c: colours.length - 1 }];
  };
  for (const e of scene.elements) {
    if (!isSource(e)) continue;
    const a = e.angle * DEG, c = Math.cos(a), s = Math.sin(a), cols = colourOf(e);
    const starts = [];
    if (e.type === 'laser') starts.push([0, 0, 0]);
    else if (e.type === 'beam') for (let i = 0; i < e.count; i++) starts.push([0, e.count === 1 ? 0 : -e.width / 2 + (e.width * i) / (e.count - 1), 0]);
    else for (let i = 0; i < e.count; i++) starts.push([0, 0, (e.spread >= 360 ? (i / e.count) * TAU : (-e.spread / 2 + (e.count === 1 ? e.spread / 2 : (e.spread * i) / (e.count - 1))) * DEG)]);
    for (const [lx, ly, da] of starts) {
      const x = e.x + c * lx - s * ly, y = e.y + s * lx + c * ly;
      for (const { lam, c: ci } of cols) rays.push({ x, y, dx: Math.cos(a + da), dy: Math.sin(a + da), I: 1, lam, ci, depth: 0, src: e.id });
    }
  }
  return { rays, colours };
}

/**
 * Trace every source through the scene.
 * segs: flat Float32Array of [x0,y0,x1,y1,I,colourIndex] per segment.
 * budget: where the light went (absorbed by screens/stops, escaped, lost below threshold).
 */
export function trace(scene, { K = 16, minI = 0.01, maxDepth = 60, maxSeg = 60000 } = {}) {
  const objs = compile(scene), { rays, colours } = emit(scene, K);
  const out = [], hits = {}, budget = { emitted: 0, absorbed: 0, escaped: 0, dropped: 0 };
  for (const r of rays) budget.emitted += r.I;
  const stack = rays.reverse();
  while (stack.length) {
    const r = stack.pop();
    if (out.length / 6 >= maxSeg) { budget.dropped += r.I; continue; }
    const h = nearest(objs, r.x, r.y, r.dx, r.dy);
    if (!h) {
      out.push(r.x, r.y, r.x + r.dx * FAR, r.y + r.dy * FAR, r.I, r.ci);
      budget.escaped += r.I; continue;
    }
    out.push(r.x, r.y, h.x, h.y, r.I, r.ci);
    const k = h.obj.kind, next = (dx, dy, I) => {
      if (I < minI || r.depth >= maxDepth) { budget.dropped += I; return; }
      const L = Math.hypot(dx, dy);
      stack.push({ x: h.x, y: h.y, dx: dx / L, dy: dy / L, I, lam: r.lam, ci: r.ci, depth: r.depth + 1, src: r.src });
    };
    if (k === 'screen' || k === 'stop') {
      budget.absorbed += r.I;
      if (k === 'screen') (hits[h.obj.e.id] ||= []).push(h.u, r.I, r.ci);
    } else if (k === 'mirror') {
      const d = r.dx * h.nx + r.dy * h.ny;
      next(r.dx - 2 * d * h.nx, r.dy - 2 * d * h.ny, r.I);
    } else {
      const f = interface_(r.dx, r.dy, h.nx, h.ny, h.obj.e.mat, r.lam);
      if (f.tir) next(f.refl[0], f.refl[1], r.I);
      else { next(f.refr[0], f.refr[1], r.I * (1 - f.R)); next(f.refl[0], f.refl[1], r.I * f.R); }
    }
  }
  return { segs: Float32Array.from(out), colours, hits, budget };
}

/** Follow one ray through a fixed sequence of glass events ('T'/'R'); mirrors always reflect. */
export function followPath(objs, ray, path, lam) {
  let { x, y, dx, dy } = ray, I = 1;
  const pts = [[x, y]];
  for (const ch of path) {
    const h = nearest(objs, x, y, dx, dy);
    if (!h) return null;
    pts.push([h.x, h.y]);
    if (h.obj.kind === 'mirror') { const d = dx * h.nx + dy * h.ny; dx -= 2 * d * h.nx; dy -= 2 * d * h.ny; }
    else if (h.obj.kind !== 'glass') return null;
    else {
      const f = interface_(dx, dy, h.nx, h.ny, h.obj.e.mat, lam);
      if (ch === 'T') { if (f.tir) return null; [dx, dy] = f.refr; I *= 1 - f.R; } else { [dx, dy] = f.refl; I *= f.R; }
    }
    const L = Math.hypot(dx, dy); dx /= L; dy /= L; x = h.x; y = h.y;
  }
  return { x, y, dx, dy, I, pts };
}

// ---------- theory checks ----------
/** Thick-lens lensmaker's equation (effective focal length). */
export function lensmaker(e, lam) {
  const g = lensGeometry(e), n = index(e.mat, lam), k1 = Number.isFinite(g.R1) ? 1 / g.R1 : 0, k2 = Number.isFinite(g.R2) ? 1 / g.R2 : 0;
  const P = (n - 1) * (k1 - k2 + ((n - 1) * g.t * k1 * k2) / n);
  return 1 / P;
}

/** Effective focal length measured by tracing a near-axis ray through the lens. */
export function measureFocal(e, lam) {
  const lens = { ...e, x: 0, y: 0, angle: 0 }, objs = compile({ elements: [lens] }), y0 = e.h * 0.01;
  const r = followPath(objs, { x: -2000, y: y0, dx: 1, dy: 0 }, 'TT', lam);
  return r ? (-y0 * r.dx) / r.dy : NaN;
}

/** Minimum deviation through a prism: by tracing (swept incidence) and by formula. */
export function prismDeviation(e, lam) {
  const p = { ...e, x: 0, y: 0, angle: 0 }, objs = compile({ elements: [p] }), A = e.A * DEG, n = index(e.mat, lam);
  const left = objs[0].S.find((S) => S.nx < 0 && S.ny < 0) || objs[0].S[2];
  const mx = (left.ax + left.bx) / 2, my = (left.ay + left.by) / 2;
  const dev = (i) => {
    const ca = Math.atan2(-left.ny, -left.nx) + i, dx = Math.cos(ca), dy = Math.sin(ca);
    const r = followPath(objs, { x: mx - dx * 3000, y: my - dy * 3000, dx, dy }, 'TT', lam);
    return r ? Math.acos(Math.max(-1, Math.min(1, dx * r.dx + dy * r.dy))) : Infinity;
  };
  let best = Infinity, bi = 0;
  for (let k = 0; k <= 1800; k++) { const i = -1.55 + (3.1 * k) / 1800, d = dev(i); if (d < best) { best = d; bi = i; } }
  let lo = bi - 0.002, hi = bi + 0.002;
  for (let k = 0; k < 60; k++) { const a = lo + (hi - lo) * 0.382, b = lo + (hi - lo) * 0.618; if (dev(a) < dev(b)) hi = b; else lo = a; }
  const s = n * Math.sin(A / 2);
  return { traced: dev((lo + hi) / 2) / DEG, formula: s < 1 ? (2 * Math.asin(s) - A) / DEG : NaN, n };
}

/** Descartes' rainbow angles for refractive index n (primary k = 1, secondary k = 2 internal reflections). */
export function rainbowFormula(n, k = 1) {
  const i = Math.acos(Math.sqrt((n * n - 1) / (k * (k + 2)))), r = Math.asin(Math.sin(i) / n);
  const D = k * Math.PI + 2 * i - 2 * (k + 1) * r;
  const ang = Math.abs(Math.PI - (((D % TAU) + TAU) % TAU));
  return ang / DEG;
}

/** Rainbow angle by tracing parallel rays through a drop: extreme exit angle over impact parameters. */
export function rainbowTraced(mat, lam, k = 1) {
  const objs = compile({ elements: [{ type: 'ball', id: 'd', x: 0, y: 0, angle: 0, r: 100, mat }] }), path = 'T' + 'R'.repeat(k) + 'T';
  const ang = (b) => { const r = followPath(objs, { x: -1000, y: -b, dx: 1, dy: 0 }, path, lam); return r ? Math.acos(-r.dx) / DEG : NaN; };
  let best = k === 1 ? -Infinity : Infinity, bb = 0;
  for (let j = 1; j < 4000; j++) { const b = (100 * j) / 4000, a = ang(b); if (k === 1 ? a > best : a < best) { best = a; bb = b; } }
  let lo = Math.max(0.01, bb - 0.05), hi = Math.min(99.99, bb + 0.05);
  for (let j = 0; j < 60; j++) {
    const a = lo + (hi - lo) * 0.382, b = lo + (hi - lo) * 0.618;
    if ((k === 1) === (ang(a) > ang(b))) hi = b; else lo = a;
  }
  return ang((lo + hi) / 2);
}

/** Where parallel rays cross the axis after a mirror (spread = spherical aberration). */
export function mirrorFoci(e, n = 21) {
  const m = { ...e, x: 0, y: 0, angle: 0 }, objs = compile({ elements: [m] }), xs = [];
  for (let i = 1; i <= n; i++) {
    const y0 = (e.h * 0.95 * i) / n, r = followPath(objs, { x: -3000, y: y0, dx: 1, dy: 0 }, 'R', 550);
    if (r && Math.abs(r.dy) > 1e-12) xs.push(r.x - (r.y * r.dx) / r.dy);
  }
  return xs;
}

// ---------- scenes ----------
let uid = 0;
export const DEFAULTS = {
  laser: { lam: 532 }, beam: { width: 60, count: 9, white: true, lam: 550 }, lamp: { spread: 40, count: 25, white: true, lam: 550 },
  lens: { c1: 0.35, c2: -0.35, t: 26, h: 80, mat: 'bk7' }, prism: { A: 60, size: 170, mat: 'sf11' }, block: { w: 160, h: 90, mat: 'bk7' },
  ball: { r: 110, mat: 'water' }, fibre: { R: 150, w: 26, sweep: 180, mat: 'silica' }, gem: { size: 220, mat: 'diamond' },
  mirror: { len: 140 }, curved: { R: 360, h: 120 }, parabolic: { f: 180, h: 120 }, screen: { len: 200 }, stop: { len: 80 },
};
export function make(type, x, y, angle = 0, props = {}) {
  return { id: type + ++uid, type, x, y, angle, ...structuredClone(DEFAULTS[type]), ...props };
}

export const PRESETS = {
  'Prism': () => [
    make('beam', 160, 495, -33.5, { width: 6, count: 3, white: true }),
    make('prism', 500, 330, 0, { A: 60, size: 200, mat: 'sf11' }),
    make('screen', 975, 575, 33, { len: 180 }),
  ],
  'Raindrop': () => [
    make('beam', 110, 320, 0, { width: 236, count: 70, white: true }),
    make('ball', 640, 320, 0, { r: 125, mat: 'water' }),
    make('screen', 300, 62, 42, { len: 250 }),
    make('screen', 300, 578, -42, { len: 250 }),
  ],
  'Lens': () => [
    make('beam', 80, 320, 0, { width: 140, count: 15, white: true }),
    make('lens', 380, 320, 0, { c1: 0.55, c2: -0.55, t: 34, h: 90, mat: 'sf11' }),
    make('screen', 700, 320, 0, { len: 140 }),
  ],
  'Telescope': () => {
    const obj = make('lens', 260, 320, 0, { c1: 0.32, c2: -0.32, t: 22, h: 90, mat: 'bk7' });
    const eye = make('lens', 0, 320, 0, { c1: 0.9, c2: -0.9, t: 24, h: 36, mat: 'bk7' });
    eye.x = obj.x + lensmaker(obj, 532) + lensmaker(eye, 532);
    return [make('beam', 60, 320, 0, { width: 120, count: 11, white: false, lam: 532 }), obj, eye, make('screen', 1150, 320, 0, { len: 120 })];
  },
  'Mirrors': () => [
    make('beam', 120, 170, 0, { width: 220, count: 15, white: false, lam: 610 }),
    make('curved', 1000, 170, 0, { R: 520, h: 115 }),
    make('beam', 120, 470, 0, { width: 220, count: 15, white: false, lam: 470 }),
    make('parabolic', 1000, 470, 0, { f: 260, h: 115 }),
  ],
  'Fibre': () => [
    make('laser', 204, 600, -88, { lam: 640 }),
    make('laser', 196, 600, -92.5, { lam: 520 }),
    make('fibre', 420, 400, 0, { R: 220, w: 36, sweep: 180, mat: 'silica' }),
    make('screen', 640, 610, 90, { len: 90 }),
  ],
  'Diamond': () => [
    make('beam', 560, 40, 80, { width: 110, count: 24, white: true }),
    make('gem', 600, 400, 0, { size: 340, mat: 'diamond' }),
  ],
  'Periscope': () => [
    make('laser', 120, 520, 0, { lam: 450 }),
    make('mirror', 600, 520, 45, { len: 120 }),
    make('mirror', 600, 150, 45, { len: 120 }),
    make('block', 860, 150, 20, { w: 140, h: 90, mat: 'silica' }),
    make('screen', 1120, 150, 0, { len: 140 }),
  ],
};
export const EXPOSURE = { Raindrop: 2.2, Diamond: 1.4 };
export const scene = (name) => ({ elements: PRESETS[name]() });

// ---------- drawing & picking helpers ----------
/** World-space polylines, one per surface, chained into a loop for closed glass shapes. */
export function outline(o) {
  const tw = ([x, y]) => [o.e.x + o.c * x - o.s * y, o.e.y + o.s * x + o.c * y];
  const lines = o.S.map((S) => {
    if (S.t === 'seg') return [[S.ax, S.ay], [S.bx, S.by]].map(tw);
    if (S.t === 'arc') { const n = Math.max(12, Math.ceil((S.span * S.r) / 4)); return Array.from({ length: n + 1 }, (_, i) => { const a = S.a0 + (S.span * i) / n; return tw([S.cx + S.r * Math.cos(a), S.cy + S.r * Math.sin(a)]); }); }
    return Array.from({ length: 41 }, (_, i) => { const y = -S.h + (2 * S.h * i) / 40; return tw([-(y * y) / (4 * S.f), y]); });
  });
  if (o.kind !== 'glass') return { lines, loop: null };
  if (lines.length < 2) return { lines, loop: lines[0] };
  const left = lines.slice(1), loop = [...lines[0]];
  while (left.length) {
    const [ex, ey] = loop[loop.length - 1];
    let bi = 0, rev = false, bd = Infinity;
    left.forEach((l, i) => {
      const d0 = Math.hypot(l[0][0] - ex, l[0][1] - ey), d1 = Math.hypot(l[l.length - 1][0] - ex, l[l.length - 1][1] - ey);
      if (d0 < bd) { bd = d0; bi = i; rev = false; } if (d1 < bd) { bd = d1; bi = i; rev = true; }
    });
    const l = left.splice(bi, 1)[0];
    loop.push(...(rev ? l.slice().reverse() : l));
  }
  return { lines, loop };
}

/** Is a world point inside a closed glass element? (even–odd crossing count) */
export function contains(o, x, y) {
  let n = 0, px = x, py = y;
  const dx = 0.6, dy = 0.8;
  for (let k = 0; k < 64; k++) { const h = nearest([o], px, py, dx, dy); if (!h) break; n++; px = h.x; py = h.y; }
  return n % 2 === 1;
}

/**
 * Brightness of the sky versus angle from the anti-sun point, from a sunlit drop:
 * primary (1 internal reflection) + secondary (2) rays, Fresnel-weighted, impact parameter
 * weighted by b for a sphere. Returns `bins` linear-RGB triples covering 0…maxAng degrees.
 */
export function skyProfile(mat, { K = 32, nb = 3000, bins = 140, maxAng = 70 } = {}) {
  const objs = compile({ elements: [{ type: 'ball', id: 'd', x: 0, y: 0, angle: 0, r: 100, mat }] }), acc = Array.from({ length: bins }, () => [0, 0, 0]);
  for (const { lam, w } of spectrum(K)) for (let j = 0; j < nb; j++) {
    const b = (100 * (j + 0.5)) / nb;
    for (const path of ['TRT', 'TRRT']) {
      const r = followPath(objs, { x: -1000, y: -b, dx: 1, dy: 0 }, path, lam);
      if (!r) continue;
      const ang = Math.acos(Math.max(-1, Math.min(1, -r.dx))) / DEG;
      if (ang >= maxAng) continue;
      const k = Math.floor((ang / maxAng) * bins), I = r.I * b;
      for (let c = 0; c < 3; c++) acc[k][c] += I * w[c];
    }
  }
  return acc;
}
