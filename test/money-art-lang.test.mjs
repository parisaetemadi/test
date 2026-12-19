// Finance, math-art and language labs: options, montecarlo, turing, conjugate.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as opt from '../apps/options/options.mjs';
import * as mc from '../apps/montecarlo/montecarlo.mjs';
import * as tur from '../apps/turing/turing.mjs';
import * as fr from '../apps/conjugate/conjugate.mjs';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b}`);

test('options: Black–Scholes textbook values and put–call parity', () => {
  const c = opt.bs('call', 100, 100, 1, 0.05, 0.2), p = opt.bs('put', 100, 100, 1, 0.05, 0.2);
  near(c.price, 10.4506, 1e-4);
  near(p.price, 5.5735, 1e-4);
  near(c.delta, 0.6368, 1e-4);
  near(c.price - p.price, 100 - 100 * Math.exp(-0.05), 1e-9);
  near(opt.impliedVol('call', c.price, 100, 100, 1, 0.05), 0.2, 1e-6);
});

test('options: long call payoff at expiry', () => {
  const mkt = { S: 100, T: 0.5, r: 0.03, sigma: 0.25, q: 0 };
  const legs = [{ kind: 'call', side: 1, qty: 1, strike: 100, premium: 5 }];
  assert.equal(opt.payoffAtExpiry(legs, 120, mkt), 15);
  assert.equal(opt.payoffAtExpiry(legs, 105, mkt), 0);
  assert.equal(opt.payoffAtExpiry(legs, 80, mkt), -5);
});

test('montecarlo: GBM median matches the closed form', () => {
  const sim = mc.simulate({ start: 10000, monthly: 0, years: 15, mu: 0.07, sigma: 0.18, paths: 6000, seed: 2 });
  const f = mc.finals(sim);
  const med = mc.quantile(f, 0.5), exact = mc.analyticMedianNoContrib(10000, 0.07, 0.18, 15);
  near(med / exact, 1, 0.04);
  assert.equal(mc.totalContributed({ start: 1000, monthly: 100, years: 2 }), 3400);
});

test('turing: empty grid stays empty, seeded coral grows', () => {
  const g0 = tur.createGrid(64, 64);
  tur.step(g0, 0.0545, 0.062, 200);
  near(tur.total(g0.v), 0, 1e-9);
  const g = tur.createGrid(64, 64);
  tur.paint(g, 32, 32, 5);
  const v0 = tur.total(g.v);
  tur.step(g, 0.0545, 0.062, 2000);
  assert.ok(tur.total(g.v) > v0 * 2);
});

const T = (v, t) => fr.conjugate(v, t).join(' ');
test('conjugate: regular groups and spelling rules', () => {
  assert.equal(T('parler', 'present'), 'parle parles parle parlons parlez parlent');
  assert.equal(T('finir', 'subjonctif'), 'finisse finisses finisse finissions finissiez finissent');
  assert.equal(T('vendre', 'futur'), 'vendrai vendras vendra vendrons vendrez vendront');
  assert.equal(fr.conjugate('manger', 'present')[3], 'mangeons');
  assert.equal(fr.conjugate('commencer', 'imparfait')[0], 'commençais');
  assert.equal(fr.conjugate('commencer', 'imparfait')[3], 'commencions');
  assert.equal(fr.conjugate('acheter', 'futur')[0], 'achèterai');
  assert.equal(fr.conjugate('appeler', 'present')[5], 'appellent');
  assert.equal(fr.conjugate('préférer', 'present')[0], 'préfère');
  assert.equal(fr.conjugate('nettoyer', 'present')[0], 'nettoie');
});

test('conjugate: irregulars and derived verbs', () => {
  assert.equal(T('être', 'subjonctif'), 'sois sois soit soyons soyez soient');
  assert.equal(T('aller', 'futur'), 'irai iras ira irons irez iront');
  assert.equal(T('faire', 'present'), 'fais fais fait faisons faites font');
  assert.equal(fr.conjugate('prendre', 'subjonctif')[3], 'prenions');
  assert.equal(fr.conjugate('comprendre', 'passe')[0], 'ai compris');
  assert.equal(fr.conjugate('construire', 'present')[3], 'construisons');
  assert.equal(fr.conjugate('aller', 'passe')[3], 'sommes allé(e)s');
  assert.ok(Object.keys(fr.IRREGULAR).length >= 40);
});

test('conjugate: elision, que/qu’ and answer checking', () => {
  assert.equal(fr.withPronoun('aime', 0, 'present'), "j'aime");
  assert.equal(fr.withPronoun('aille', 2, 'subjonctif'), "qu'il/elle aille");
  assert.equal(fr.check('preferes', 'préfères'), 'accents');
  assert.equal(fr.check('nous mangeons', 'mangeons'), 'exact');
  assert.equal(fr.check('suis allé', 'suis allé(e)'), 'exact');
  assert.equal(fr.check('mange', 'mangeons'), 'wrong');
  for (const v of fr.COMMON) for (const t of fr.TENSES) assert.ok(fr.conjugate(v, t).every((f) => f && !f.includes('undefined')), `${v} ${t}`);
});
