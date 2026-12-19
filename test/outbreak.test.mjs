// - Outbreak Files: distribution maths, SIR fitting, Cori Rt on known truth, and facts of the real datasets.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../apps/outbreak/outbreak.mjs';
import { DATA } from '../apps/outbreak/data.mjs';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test('gamma functions match known values', () => {
  near(Math.exp(M.lgamma(6)), 120, 1e-9, 'Γ(6)');
  near(M.gammaP(1, 2), 1 - Math.exp(-2), 1e-12, 'exponential CDF');
  near(M.gammaQuantile(0.95, 1, 2), 5.991465, 1e-4, 'χ²(2) 95th percentile');
  near(M.gammaQuantile(0.975, 5, 1), 10.24159, 1e-4, 'Gamma(5) 97.5%');
  const w = M.discreteSI(15.3, 9.3, 120);
  near(w.reduce((a, b) => a + b, 0), 1, 1e-12, 'serial interval sums to 1');
  near(w.reduce((a, v, i) => a + v * i, 0), 15.3, 0.1, 'serial interval mean kept');
});

test('SIR: population conserved, final size relation holds', () => {
  near(M.finalSize(2), 0.7968, 1e-4, 'R0 = 2');
  near(M.r0FromFinalSize(M.finalSize(3)), 3, 1e-9, 'round trip');
  const I = M.sir(0.5, 0.25, 1000, 1, 400);
  assert.ok(I[400] < 1e-3, 'epidemic burns out');
  assert.equal(M.finalSize(0.9), 0);
});

test('SIR fit recovers known parameters from synthetic data', () => {
  const truth = M.sir(1.4, 0.5, 1000, 3, 20);
  const f = M.fitSIR(truth, 1000, [1, 0.3, 1]);
  near(f.beta, 1.4, 0.01, 'β'); near(f.gamma, 0.5, 0.005, 'γ'); near(f.R0, 2.8, 0.03, 'R0');
});

test('1978 school flu: fitted R0 near published estimates, final size disagrees', () => {
  const f = M.fitSIR(DATA.flu.inBed, DATA.flu.N);
  assert.ok(f.R0 > 3.3 && f.R0 < 4.3, `R0 ${f.R0}`);
  assert.ok(1 / f.gamma > 1.8 && 1 / f.gamma < 2.8, 'about two days in bed');
  near(M.r0FromFinalSize(512 / 763), 1.657, 0.01, 'final-size R0');
  const bs = M.bootstrapR0(f, DATA.flu.N, 40);
  assert.ok(M.quantile(bs, 0.025) < f.R0 && f.R0 < M.quantile(bs, 0.975), 'bootstrap interval contains the fit');
});

test('Cori method recovers a known time-varying R (coverage harness)', () => {
  const w = M.discreteSI(6, 3), Rf = (t) => (t < 60 ? 1.6 : 0.7);
  let inside = 0, total = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const { est } = M.cori(M.renewal(Rf, w, 120, seed, 5), w, 7);
    for (const e of est) if (Math.abs(e.t - 60) > 12) { total++; if (Rf(e.t) >= e.lo && Rf(e.t) <= e.hi) inside++; }
  }
  assert.ok(inside / total > 0.85, `95% intervals cover the truth ${((100 * inside) / total).toFixed(1)}% of the time`);
});

test('Kikwit 1995: data facts and Rt falls below 1 after control measures', () => {
  const k = DATA.kikwit, sum = (a) => a.reduce((x, y) => x + y, 0);
  assert.equal(sum(k.onset), 292); assert.equal(sum(k.death), 236);
  const { est } = M.cori(k.onset, M.discreteSI(15.3, 9.3), 7);
  const day = (m, d) => Math.round((Date.UTC(1995, m - 1, d) - Date.UTC(1995, 0, 6)) / 864e5);
  const at = (t) => est.find((e) => e.t === t);
  assert.ok(at(day(4, 20)).lo > 1, 'growing in April');
  assert.ok(at(day(6, 10)).hi < 1.1 && at(day(6, 10)).med < 1, 'shrinking by June');
});

test('Hagelloch 1861: 188 cases, measles serial interval, superspreading', () => {
  const cs = M.records(DATA.hagelloch);
  assert.equal(cs.length, 188);
  const si = M.serialIntervals(cs).map((s) => s.si), { mean } = M.meanSd(si);
  assert.ok(mean > 9 && mean < 12.5, `serial interval ${mean}`);
  const off = [...M.offspring(cs).values()], k = M.negBinK(off);
  assert.ok(k < 1, `dispersion k ${k} < 1 (superspreading)`);
  near(off.reduce((a, b) => a + b, 0), 184, 0, 'every linked case has one infector');
  const s = M.settings(cs);
  assert.equal(s.household + s.school + s.other + s.unknown, 188);
  assert.ok(Math.max(...M.generations(cs).values()) >= 3, 'several generations');
});
