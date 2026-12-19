// - Light Bench: glass data vs datasheets, Fresnel limits, and traced rays vs textbook optics.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as O from '../apps/optics/optics.mjs';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test('Sellmeier fits reproduce catalogue indices and Abbe numbers', () => {
  near(O.index('bk7', 587.56), 1.5168, 1e-4, 'N-BK7 n_d');
  near(O.index('sf11', 587.56), 1.78472, 1e-4, 'SF11 n_d');
  near(O.index('silica', 589.3), 1.4585, 2e-4, 'fused silica');
  near(O.index('water', 589.3), 1.3330, 5e-4, 'water');
  near(O.index('diamond', 589.3), 2.4175, 2e-3, 'diamond');
  near(O.abbe('bk7'), 64.17, 0.1, 'N-BK7 V_d');
  near(O.abbe('sf11'), 25.68, 0.1, 'SF11 V_d');
  for (const m of Object.keys(O.MATERIALS)) assert.ok(O.index(m, 450) > O.index(m, 650), `${m}: blue bends more`);
});

test('Fresnel: normal incidence, Brewster, total internal reflection', () => {
  const n = 1.5;
  near(O.fresnel(1, n, 1).R, ((n - 1) / (n + 1)) ** 2, 1e-12, 'normal incidence');
  const tb = Math.atan(n), F = O.fresnel(1, n, Math.cos(tb)), ct = F.cost, ci = Math.cos(tb);
  const rs = (ci - n * ct) / (ci + n * ct);
  near(F.R, rs * rs / 2, 1e-12, 'Brewster: p-polarised reflection vanishes');
  const crit = Math.asin(1 / n);
  assert.equal(O.fresnel(n, 1, Math.cos(crit + 0.01)).tir, true);
  assert.equal(O.fresnel(n, 1, Math.cos(crit - 0.01)).tir, false);
});

test('a traced ray obeys Snell\'s law at a glass block', () => {
  const objs = O.compile({ elements: [O.make('block', 0, 0, 0, { w: 200, h: 200, mat: 'bk7' })] });
  const th = 0.6, start = { x: -100 - 50 * Math.cos(th), y: -50 * Math.sin(th), dx: Math.cos(th), dy: Math.sin(th) }, r = O.followPath(objs, start, 'T', 550);
  const n = O.index('bk7', 550), sin2 = Math.abs(r.dy) / Math.hypot(r.dx, r.dy);
  near(Math.sin(th), n * sin2, 1e-9, 'n1 sin θ1 = n2 sin θ2');
  const out = O.followPath(objs, start, 'TT', 550);
  near(out.dx, Math.cos(th), 1e-9, 'parallel faces: exits parallel');
});

test('lens focal length: traced ray matches the thick-lens lensmaker equation', () => {
  for (const p of [{ c1: 0.35, c2: -0.35, t: 26, h: 80 }, { c1: 0.9, c2: 0.3, t: 30, h: 60 }, { c1: -0.5, c2: 0.5, t: 10, h: 60 }, { c1: 0.6, c2: 0, t: 20, h: 70 }]) {
    const e = O.make('lens', 0, 0, 0, { ...p, mat: 'bk7' });
    for (const l of [486.13, 587.56, 656.27]) near(O.measureFocal(e, l) / O.lensmaker(e, l), 1, 2e-4, `lens ${JSON.stringify(p)} at ${l}`);
  }
});

test('prism minimum deviation: traced = 2·asin(n·sin(A/2)) − A', () => {
  for (const [A, mat] of [[60, 'sf11'], [45, 'bk7'], [30, 'diamond']]) {
    const d = O.prismDeviation(O.make('prism', 0, 0, 0, { A, size: 150, mat }), 550);
    near(d.traced, d.formula, 1e-3, `${A}° ${mat}`);
  }
});

test('raindrop: traced rainbow angles match Descartes (≈42° and ≈51°)', () => {
  const n = O.index('water', 589.3);
  near(O.rainbowTraced('water', 589.3, 1), O.rainbowFormula(n, 1), 0.01, 'primary');
  near(O.rainbowTraced('water', 589.3, 2), O.rainbowFormula(n, 2), 0.01, 'secondary');
  near(O.rainbowFormula(n, 1), 42.0, 0.2, 'primary ≈ 42°');
  near(O.rainbowFormula(n, 2), 51.0, 0.3, 'secondary ≈ 51°');
  assert.ok(O.rainbowTraced('water', 656, 1) > O.rainbowTraced('water', 450, 1), 'red outside in the primary bow');
  const sky = O.skyProfile('water', { K: 8, nb: 800 }).map((c) => c[0] + c[1] + c[2]), at = (deg) => sky[Math.floor((deg / 70) * sky.length)];
  assert.ok(at(46) < 0.05 * at(41.5), 'Alexander\'s dark band between the bows');
});

test('parabolic mirror focuses perfectly; a spherical one does not', () => {
  const par = O.mirrorFoci(O.make('parabolic', 0, 0, 0, { f: 180, h: 120 }));
  for (const x of par) near(x, -180, 1e-6, 'parabola focus');
  const sph = O.mirrorFoci(O.make('curved', 0, 0, 0, { R: 360, h: 120 }));
  assert.ok(Math.max(...sph) - Math.min(...sph) > 5, 'spherical aberration');
  near(sph[0], -180, 0.1, 'paraxial focus at R/2');
});

test('trace: energy is conserved and white light adds back to white', () => {
  for (const name of Object.keys(O.PRESETS)) {
    const r = O.trace(O.scene(name), { minI: 1e-4, maxSeg: 400000, maxDepth: 400 }), b = r.budget;
    near(b.absorbed + b.escaped + b.dropped, b.emitted, 1e-6 * b.emitted, `${name}: budget closes`);
    assert.ok(b.dropped < 0.02 * b.emitted, `${name}: little light dropped`);
  }
  const s = O.spectrum(16);
  for (let c = 0; c < 3; c++) near(s.reduce((a, x) => a + x.w[c], 0), 1, 1e-12, 'white sums to 1');
});

test('fibre guides light by total internal reflection; screens see it', () => {
  const r = O.trace(O.scene('Fibre'));
  const onScreen = Object.values(r.hits).flat().filter((_, i) => i % 3 === 1).reduce((a, v) => a + v, 0);
  assert.ok(onScreen > 0.4, 'light reaches the exit screen');
  assert.ok(Math.asin(1 / O.index('silica', 600)) * 180 / Math.PI < 44, 'silica critical angle ≈ 43°');
});

test('every preset builds and fits on the table', () => {
  for (const name of Object.keys(O.PRESETS)) {
    for (const e of O.scene(name).elements) assert.ok(e.x >= 0 && e.x <= O.W && e.y >= 0 && e.y <= O.H, `${name}: ${e.type} on the table`);
  }
});
