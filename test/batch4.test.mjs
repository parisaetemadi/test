// Attractors, Ising, Galton, Voronoi — each checked against a published or exact answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as at from '../apps/attractor/attractor.mjs';
import * as is from '../apps/ising/ising.mjs';
import * as ga from '../apps/galton/galton.mjs';
import * as vo from '../apps/voronoi/voronoi.mjs';
import { rng } from '../assets/rand.mjs';

test('attractors: Lorenz and Rössler exponents near published values; trajectories stay bounded', () => {
  const lz = at.lyapunov('Lorenz', 60000), ro = at.lyapunov('Rössler', 60000);
  assert.ok(lz > 0.8 && lz < 1.0, `Lorenz λ ${lz} (published ≈ 0.906)`);
  assert.ok(ro > 0.05 && ro < 0.1, `Rössler λ ${ro} (published ≈ 0.071)`);
  for (const k of Object.keys(at.SYSTEMS)) assert.ok(at.trajectory(k, 5000).every((s) => s.every((v) => Math.abs(v) < 100)), k);
});

test('ising: simulation follows Onsager below Tc and disorders above it', () => {
  assert.ok(Math.abs(is.TC - 2.2692) < 1e-4);
  const r = rng(3);
  for (const [T, want] of [[1.8, is.onsagerM(1.8)], [3.2, 0]]) {
    const L = is.create(40, r, 'up'); is.sweep(L, T, 0, r, 400);
    let m = 0; for (let k = 0; k < 200; k++) { is.sweep(L, T, 0, r, 1); m += Math.abs(is.magnetisation(L)); }
    assert.ok(Math.abs(m / 200 - want) < 0.12, `T=${T}: ${m / 200} vs ${want}`);
  }
});

test('galton: binomial is exact and simulated balls pass a chi-square test', () => {
  const pm = ga.binomialPMF(10, 0.3);
  assert.ok(Math.abs(pm.reduce((a, b) => a + b, 0) - 1) < 1e-12);
  assert.ok(Math.abs(pm[3] - 120 * 0.3 ** 3 * 0.7 ** 7) < 1e-12);
  const r = rng(5), c = new Array(11).fill(0);
  for (let i = 0; i < 20000; i++) c[ga.drop(10, 0.3, r).bin]++;
  assert.ok(ga.chiSquare(c, pm) < 23.2, 'df 10, 1% critical value 23.2');
});

test('voronoi: labels match brute force; Lloyd lowers energy and grows hexagons', () => {
  const S0 = vo.sites(30, 50, 40, rng(5)), L0 = vo.label(S0, 50, 40);
  for (let i = 0; i < L0.length; i++) {
    const x = (i % 50) + 0.5, y = ((i / 50) | 0) + 0.5;
    const best = S0.reduce((b, s, k) => ((s[0] - x) ** 2 + (s[1] - y) ** 2 < (S0[b][0] - x) ** 2 + (S0[b][1] - y) ** 2 ? k : b), 0);
    assert.equal(L0[i], best);
  }
  let S = vo.sites(150, 240, 180, rng(2)), prev = Infinity, hex0;
  for (let it = 0; it < 30; it++) {
    const L = vo.label(S, 240, 180), e = vo.energy(S, L, 240);
    assert.ok(e <= prev + 1e-6, 'energy never rises');
    const sd = vo.sides(L, S.length, 240, 180).filter((v) => v > 0), hex = sd.filter((v) => v === 6).length / sd.length;
    if (it === 0) hex0 = hex; else if (it === 29) assert.ok(hex > hex0 + 0.3);
    prev = e; S = vo.lloyd(S, 240, 180, L);
  }
});
