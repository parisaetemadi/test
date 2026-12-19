// Neural, waves, gravity, life, sorting, salesman — each checked against a known answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as nn from '../apps/neural/neural.mjs';
import * as wv from '../apps/waves/waves.mjs';
import * as gr from '../apps/gravity/gravity.mjs';
import * as life from '../apps/life/life.mjs';
import * as so from '../apps/sorting/sorting.mjs';
import * as tsp from '../apps/tsp/tsp.mjs';
import { rng } from '../assets/rand.mjs';

test('neural: a hidden layer learns XOR, a linear model cannot', () => {
  const data = nn.dataset('xor', 300, 0.05, 2), f = ['x', 'y'];
  const deep = nn.create([2, 6, 6, 1], 3), flat = nn.create([2, 1], 3);
  for (let e = 0; e < 300; e++) { nn.train(deep, data, f, { lr: 0.03, seed: e }); nn.train(flat, data, f, { lr: 0.03, seed: e }); }
  assert.ok(nn.accuracy(deep, data, f) > 0.95, 'deep net solves xor');
  assert.ok(nn.accuracy(flat, data, f) < 0.75, 'linear model fails xor');
});

test('waves: undamped tank stays bounded; fringe angles obey d·sinθ = mλ', () => {
  const S = wv.create(80, 60, { damping: 0, sponge: 0 });
  S.sources.push({ x: 40, y: 30, freq: 0.05, amp: 1 });
  for (let i = 0; i < 800; i++) wv.step(S);
  assert.ok(S.u.every(Number.isFinite) && Math.max(...S.u.map(Math.abs)) < 5);
  const fr = wv.fringeAngles(28, 10, 4);
  assert.deepEqual(fr.map((r) => r.m), [-2, -1, 0, 1, 2]);
  for (const { m, angle } of fr) assert.ok(Math.abs(28 * Math.sin(angle) - m * 10) < 1e-9);
});

test('gravity: Verlet conserves energy and momentum; figure-eight returns', () => {
  const b = gr.SCENES['Sun and planets'](), e0 = gr.energy(b, 0.005), p0 = gr.momentum(b);
  for (let i = 0; i < 20000; i++) gr.step(b, 0.0005, 0.005);
  assert.ok(Math.abs((gr.energy(b, 0.005) - e0) / e0) < 1e-5);
  const p1 = gr.momentum(b); assert.ok(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < 1e-12);
  const f8 = gr.SCENES['Figure-eight'](), start = f8.map((q) => [q.x, q.y]);
  // period of the choreography is 6.3259 in unit scale; scaled by s^1.5 with s = 0.8
  const T = 6.32591398 * 0.8 ** 1.5, dt = T / 40000;
  for (let i = 0; i < 40000; i++) gr.step(f8, dt, 0);
  f8.forEach((q, i) => assert.ok(Math.hypot(q.x - start[i][0], q.y - start[i][1]) < 1e-3, 'body back where it started'));
  const merged = gr.merge([{ x: 0, y: 0, vx: 1, vy: 0, m: 1 }, { x: 0.001, y: 0, vx: -1, vy: 0, m: 3 }]);
  assert.equal(merged.length, 1); assert.equal(merged[0].m, 4); assert.ok(Math.abs(merged[0].vx + 0.5) < 1e-12);
});

test('life: glider, pulsar, glider gun and the eater behave as catalogued', () => {
  const R = life.parseRule('B3/S23');
  const g = life.create(40, 40); life.stamp(g, life.PATTERNS.Glider, 5, 5);
  assert.equal(life.period(g, R, 200), 160);
  const p = life.create(30, 30); life.stamp(p, life.PATTERNS.Pulsar, 8, 8);
  assert.equal(life.period(p, R), 3);
  const G = life.create(120, 80); life.stamp(G, life.PATTERNS['Glider gun'], 2, 2);
  for (let i = 0; i < 120; i++) life.step(G, R);
  assert.equal(life.population(G), 36 + 4 * 5, 'four gliders in 120 generations');
  const E = life.create(160, 100); life.stamp(E, life.PATTERNS['Glider gun'], 4, 4); life.stamp(E, life.PATTERNS.Eater, 57, 43);
  for (let i = 0; i < 1500; i++) life.step(E, R);
  assert.equal(life.period(E, R, 60), 30, 'gun + eater stays periodic on the torus');
});

test('sorting: all eight sort every input; costs rank as theory says', () => {
  for (const kind of ['random', 'sorted', 'reversed', 'nearly', 'few']) {
    const input = so.makeInput(kind, 150, rng(3)), want = input.slice().sort((a, b) => a - b);
    for (const [name, a] of Object.entries(so.ALGOS)) assert.deepEqual(so.run(a.fn, input).sorted, want, `${name} on ${kind}`);
  }
  const r = so.makeInput('random', 300, rng(1));
  assert.equal(so.run(so.selection, r).cmp, (300 * 299) / 2);
  assert.ok(so.run(so.merge, r).cmp < 300 * Math.log2(300));
  assert.equal(so.run(so.insertion, so.makeInput('sorted', 300)).cmp, 299);
  assert.equal(so.run(so.radix, r).cmp, 0);
});

test('salesman: annealing finds the circle optimum and beats greedy 2-opt', () => {
  const pts = tsp.cities(60, 'circle', 3), S = tsp.create(pts, { cooling: 0.99997 });
  while (S.T > 1e-4) tsp.step(S, 5000);
  tsp.step(S, 50000);
  assert.ok(Math.abs(S.bestLen / tsp.circleOptimum(60) - 1) < 1e-6);
  assert.ok(Math.abs(tsp.length(pts, S.best) - S.bestLen) < 1e-9, 'running length matches recomputed');
  const q = tsp.cities(80, 'random', 2), A = tsp.create(q, { cooling: 0.99997 }), G = tsp.create(q, { t0: 1e-9 });
  while (A.T > 1e-4) tsp.step(A, 5000);
  tsp.step(A, 50000); tsp.step(G, 400000);
  assert.ok(A.bestLen < G.bestLen);
});
