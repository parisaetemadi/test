// - Galaxy Crash: orbit set-up, Barnes–Hut accuracy, leapfrog energy, and Toomre-style encounter outcomes.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../apps/galaxy/galaxy.mjs';

const run = (S, dt, t) => { G.accel(S); while (S.t < t - 1e-9) G.step(S, dt); return S; };

test('parabolic start has zero energy and reaches the planned pericentre', () => {
  const o = G.parabolicStart(2, 0.8, 6), v2 = o.vel.reduce((a, v) => a + v * v, 0);
  assert.ok(Math.abs(0.5 * v2 - 2 / Math.hypot(...o.pos)) < 1e-12);
  const S = G.setup({ stars: 0, q: 0.8, r0: 6, eps: 0 }); G.accel(S);
  let mn = Infinity; for (let i = 0; i < 3000; i++) { G.step(S, 0.004); mn = Math.min(mn, G.separation(S)); }
  assert.ok(Math.abs(mn - 0.8) < 1e-3, `pericentre ${mn}`);
});

test('Barnes–Hut forces match direct summation, better as θ shrinks', () => {
  const S = G.setup({ stars: 1500, selfGrav: true, seed: 3 }), A = G.accelDirect(S, new Float64Array(3 * S.n));
  const err = (th) => { const B = G.accelTree(S, new Float64Array(3 * S.n), th); let e = 0; for (let i = 0; i < S.n; i++) e += Math.hypot(A[3 * i] - B[3 * i], A[3 * i + 1] - B[3 * i + 1], A[3 * i + 2] - B[3 * i + 2]) / Math.hypot(A[3 * i], A[3 * i + 1], A[3 * i + 2]); return e / S.n; };
  const e7 = err(0.7), e3 = err(0.3);
  assert.ok(e7 < 0.005, `θ=0.7 error ${e7}`); assert.ok(e3 < e7, 'smaller θ, smaller error');
});

test('leapfrog keeps energy bounded over many orbits', () => {
  const S = G.setup({ stars: 0, m1: 1, m2: 1, q: 1, r0: 1.0001, eps: 0 });
  // bound orbit: slow the cores to 80% of parabolic speed
  for (let k = 0; k < 6; k++) S.vel[k] *= 0.8;
  G.accel(S); const E0 = G.energy(S);
  for (let i = 0; i < 20000; i++) G.step(S, 0.002);
  assert.ok(Math.abs((G.energy(S) - E0) / E0) < 1e-3);
});

test('an isolated disk stays put; a retrograde disk survives an encounter better', () => {
  const S = run(G.setup({ stars: 1000, r0: 400, q: 200 }), 0.01, 5), f = G.fates(S);
  assert.equal(f[0][0], f[0][0] + f[0][1] + f[0][2], 'isolated: every star stays home');
  const pro = G.fates(run(G.setup({ stars: 3000, ...G.PRESETS['Tidal tails'] }), 0.01, 10)), ret = G.fates(run(G.setup({ stars: 3000, ...G.PRESETS['Retrograde'] }), 0.01, 10));
  const home = (r) => r[0] / (r[0] + r[1] + r[2]);
  assert.ok(home(ret[1]) > 0.9 && home(pro[1]) < 0.75, `retrograde ${home(ret[1])} vs prograde ${home(pro[1])}`);
});

test('head-on plunge makes an expanding ring', () => {
  const S = G.setup({ stars: 3000, ...G.PRESETS['Ring'] }), peak = () => {
    const h = Array(24).fill(0);
    for (let i = 2; i < S.n; i++) if (!S.gal[i]) { const r = Math.hypot(S.pos[3 * i] - S.pos[0], S.pos[3 * i + 1] - S.pos[1], S.pos[3 * i + 2] - S.pos[2]); if (r < 3) h[Math.floor(r / 0.125)]++; }
    return h.indexOf(Math.max(...h.slice(4))) * 0.125;
  };
  run(S, 0.005, 6); const r6 = peak(); run(S, 0.005, 7.5); const r75 = peak();
  assert.ok(r75 > r6 + 0.2, `ring radius ${r6} → ${r75}`);
});

test('with heavy self-gravitating disks the cores merge', () => {
  const S = run(G.setup({ stars: 800, selfGrav: true, ...G.PRESETS['Merger'] }), 0.01, 20);
  assert.ok(G.separation(S) < 1, `separation ${G.separation(S)}`);
});
