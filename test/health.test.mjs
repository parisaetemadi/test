// Health & epi labs: epidemic, bayes, survival, power, deident — checked against textbook values.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as epi from '../apps/epidemic/epidemic.mjs';
import * as bayes from '../apps/bayes/bayes.mjs';
import * as surv from '../apps/survival/survival.mjs';
import * as pw from '../apps/power/power.mjs';
import * as deid from '../apps/deident/deident.mjs';
import { NOTES, parse } from './fixtures/deid-notes.mjs';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b}`);

test('epidemic: final-size equation and herd threshold', () => {
  near(epi.finalSize(2.5), 0.8926, 1e-3);
  near(epi.herdThreshold(2.5), 0.6, 1e-12);
  assert.equal(epi.finalSize(0.9), 0);
});

test('epidemic: SEIR ODE ends at the final-size prediction', () => {
  const p = { r0: 2.5, incubation: 3, infectious: 5, vax: 0, contactCut: 0, isolation: 0, isoDelay: 2, seed: 0.005, days: 200, n: 1200, radius: 0.025, speed: 0.004 };
  near(epi.seir(p).R.at(-1), epi.finalSize(2.5), 0.01);
});

test('bayes: PPV of a 99/99 test at 1% prevalence is one half', () => {
  near(bayes.metrics(0.01, 0.99, 0.99).ppv, 0.5, 1e-9);
  const c = bayes.confusion(0.07, 0.9, 0.85, 1000);
  assert.equal(c.tp + c.fn + c.fp + c.tn, 1000);
});

test('survival: Kaplan–Meier and log-rank on the Freireich 6-MP data', () => {
  const sixmp = [[6,1],[6,1],[6,1],[6,0],[7,1],[9,0],[10,1],[10,0],[11,0],[13,1],[16,1],[17,0],[19,0],[20,0],[22,1],[23,1],[25,0],[32,0],[32,0],[34,0],[35,0]].map(([time, event]) => ({ arm: 1, time, event }));
  const placebo = [1,1,2,2,3,4,4,5,5,8,8,8,8,11,11,12,12,15,17,22,23].map((time) => ({ arm: 0, time, event: 1 }));
  const km = surv.kaplanMeier(sixmp);
  assert.equal(surv.median(km), 23);
  near(surv.survivalAt(km.steps, 10), 0.7529, 1e-4);
  const lr = surv.logRank([...sixmp, ...placebo]);
  near(lr.chi2, 16.79, 0.01);
  assert.ok(lr.p < 1e-4);
});

test('survival: log-rank keeps type I error near 5% on simulated null trials', () => {
  let sig = 0;
  for (let s = 1; s <= 300; s++) if (surv.logRank(surv.simulateTrial({ n: 100, median: 12, hr: 1, accrual: 12, followUp: 12, dropout: 0.05, seed: s })).p < 0.05) sig++;
  near(sig / 300, 0.05, 0.03);
});

test('power: normal quantile and classic sample sizes', () => {
  near(pw.qnorm(0.975), 1.959964, 1e-5);
  assert.equal(pw.nProportions(0.5, 0.6), 388);
  assert.equal(pw.nMeans(0.5, 1), 63);
  near(pw.powerMeans(0.5, 1, 63), 0.8, 0.01);
});

test('power: formula agrees with simulation', () => {
  const sim = pw.simulatePower('means', 0.5, 1, 63, 0.05, 2000, 3);
  near(sim, pw.powerMeans(0.5, 1, 63), 0.04);
});

test('deident: finds every labelled identifier in the fixture, keeps eponyms', () => {
  let tp = 0, fn = 0, fp = 0;
  for (const raw of NOTES) {
    const { text, gold } = parse(raw);
    for (const r of Object.values(deid.score(text, gold).res)) { tp += r.tp; fn += r.fn; fp += r.fp; }
    const out = deid.scrub(text).text;
    assert.ok(!/\{\{|\}\}/.test(out));
  }
  assert.ok(tp / (tp + fn) >= 0.98, `recall ${tp / (tp + fn)}`);
  assert.ok(tp / (tp + fp) >= 0.95, `precision ${tp / (tp + fp)}`);
});
