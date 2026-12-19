// Causal, chaos, fourier, flock, fluid, paths, fractal, groove — each checked against a known answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as causal from '../apps/causal/causal.mjs';
import * as chaos from '../apps/chaos/chaos.mjs';
import * as four from '../apps/fourier/fourier.mjs';
import * as flock from '../apps/flock/flock.mjs';
import * as fluid from '../apps/fluid/fluid.mjs';
import * as paths from '../apps/paths/paths.mjs';
import * as frac from '../apps/fractal/fractal.mjs';
import * as groove from '../apps/groove/groove.mjs';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b}`);

test('causal: Simpson preset reverses sign; adjustment recovers the true effect', () => {
  const p = causal.PRESETS['Simpson’s paradox'];
  const e = causal.expected(p);
  assert.ok(e.paradox);
  assert.ok(e.crudeRD > 0 && p.effect < 0);
  near(e.adjustedRD, p.effect, 1e-12);
  near(e.mhRD, p.effect, 1e-12);
});

test('causal: no bias without a Z→X arrow; finite studies centre on the truth', () => {
  const e = causal.expected(causal.PRESETS['No confounding']);
  near(e.crudeRD, e.adjustedRD, 1e-12);
  const p = causal.PRESETS['Null effect, fake signal'];
  const r = causal.replicate(p, 2000, 150);
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  near(mean(r.adj), 0, 0.01);
  assert.ok(mean(r.crude) > 0.1);
});

test('chaos: RK4 conserves energy; large swings are chaotic, small ones are not', () => {
  const p = chaos.DEFAULT;
  let s = [2, 2.5, 0, 0];
  const e0 = chaos.energy(s, p);
  for (let i = 0; i < 10000; i++) s = chaos.rk4(s, p, 0.001);
  near((chaos.energy(s, p) - e0) / Math.abs(e0), 0, 1e-6);
  assert.ok(chaos.lyapunov([2, 2.5, 0, 0], p, { T: 20 }) > 0.8);
  assert.ok(chaos.lyapunov([0.1, 0.1, 0, 0], p, { T: 20 }) < 0.2);
});

test('fourier: all circles reproduce the drawing; a square has only odd harmonics', () => {
  const pts = four.resample(four.SHAPES.square(), 128);
  const terms = four.dft(pts);
  const back = four.reconstruct(terms, terms.length, 128);
  pts.forEach((p, i) => near(Math.hypot(back[i][0] - p[0], back[i][1] - p[1]), 0, 1e-9));
  const big = terms.filter((t) => t.amp > 1e-3).map((t) => ((t.k % 4) + 4) % 4);
  assert.ok(big.every((r) => r === 1 || r === 3 || r === 0), 'square ±(4m+1)');
  near(four.energyShare(terms, terms.length), 1, 1e-12);
});

test('flock: alignment emerges from the three rules and not without them', () => {
  const w = flock.create(300, 3);
  for (let i = 0; i < 1000; i++) flock.step(w, flock.DEFAULTS);
  assert.ok(flock.order(w.birds) > 0.7, `ordered ${flock.order(w.birds)}`);
  const w2 = flock.create(300, 3);
  for (let i = 0; i < 1000; i++) flock.step(w2, { ...flock.DEFAULTS, ali: 0, coh: 0 });
  assert.ok(flock.order(w2.birds) < 0.3);
});

test('fluid: projection removes divergence; advection keeps ink inside the box', () => {
  const F = fluid.create(48);
  fluid.splat(F, 0.5, 0.5, 3, 1, [1, 1, 1], 0.1);
  const d0 = fluid.divergence(F);
  fluid.project(48, F.u, F.v, F.p, F.div, 200);
  assert.ok(fluid.divergence(F) < d0 * 0.6);
  const ink0 = fluid.totalDye(F);
  for (let i = 0; i < 20; i++) fluid.step(F, 0.016, { fade: 1 });
  near(fluid.totalDye(F) / ink0, 1, 0.15);
});

test('paths: Dijkstra and A* agree on the cheapest cost; A* examines fewer squares', () => {
  const w = 61, h = 41, g = paths.addMud(paths.maze(w, h, 3), w, h);
  const s = 1 + w, goal = w - 2 + (h - 2) * w;
  const r = Object.fromEntries(paths.MODES.map((m) => [m.id, paths.run(g, w, h, s, goal, m.id)]));
  assert.equal(r.astar.cost, r.dijkstra.cost);
  assert.ok(r.astar.visited < r.dijkstra.visited);
  assert.ok(r.greedy.cost >= r.dijkstra.cost && r.bfs.cost >= r.dijkstra.cost);
  const open = new Uint8Array(100);
  assert.equal(paths.run(open, 10, 10, 0, 99, 'bfs').path.length, 19);
});

test('fractal: known interior and exterior points, and cycle periods', () => {
  assert.equal(frac.escape(0, 0), Infinity);
  assert.ok(Number.isFinite(frac.escape(1, 0)));
  assert.ok(frac.inCardioid(0, 0) && frac.inBulb(-1, 0) && !frac.inCardioid(1, 0));
  assert.equal(frac.period(0, 0), 1);
  assert.equal(frac.period(-1, 0), 2);
  assert.equal(frac.period(-0.122, 0.745), 3);
});

test('groove: pitch, scales and Euclidean rhythms', () => {
  assert.equal(groove.freq(69), 440);
  near(groove.freq(81), 880, 1e-9);
  assert.equal(groove.euclid(4, 16).join(''), '1000100010001000');
  assert.equal(groove.euclid(3, 8).join(''), '10010010');
  const five = groove.euclid(5, 8).join('');
  assert.ok(Array.from({ length: 8 }, (_, r) => groove.euclid(5, 8, r).join('')).includes('10110110'), 'cinquillo is a rotation of E(5,8)');
  assert.equal([...five].filter((c) => c === '1').length, 5);
  assert.deepEqual(groove.scaleNotes(57, groove.SCALES['Minor pentatonic'], 6), [57, 60, 62, 64, 67, 69]);
  near(groove.swingTime(1, 120, 0.5), 0.125 * 1.5, 1e-12);
});
