// Patchbay maths: filter formulas vs simulation, Fourier amplitudes vs FFT, envelope shape, patch rules, presets.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../apps/synth/synth.mjs';

test('synth: lowpass biquad has unit DC gain and peak 10^(Q/20) at cutoff, matching a sample-by-sample run', () => {
  for (const Qdb of [0, 6, 12]) {
    const c = S.biquad('lowpass', 1000, Qdb), [dc, f0] = S.biquadResponse(c, [1, 1000]);
    assert.ok(Math.abs(dc - 1) < 1e-6); assert.ok(Math.abs(f0 - 10 ** (Qdb / 20)) < 1e-6);
    const x = Array.from({ length: 48000 }, (_, n) => Math.sin((2 * Math.PI * 1000 * n) / 48000)), y = S.biquadRun(c, x);
    assert.ok(Math.abs(Math.max(...y.slice(40000)) - f0) < 0.01);
  }
  const hp = S.biquad('highpass', 500, 0); assert.ok(S.biquadResponse(hp, [10])[0] < 0.01);
  const bp = S.biquad('bandpass', 2000, 4); assert.ok(Math.abs(S.biquadResponse(bp, [2000])[0] - 1) < 1e-6);
});

test('synth: Fourier amplitudes of saw, square and triangle match an FFT of the sampled wave', () => {
  for (const w of ['sawtooth', 'square', 'triangle', 'sine']) {
    const sig = Array.from({ length: 4096 }, (_, n) => S.waveSample(w, (n * 8) / 4096)), sp = S.spectrum(sig), th = S.harmonics(w, 7);
    th.forEach((a, k) => assert.ok(Math.abs(sp[8 * (k + 1)] - a) < 0.01, `${w} k=${k + 1}`));
  }
});

test('synth: envelope rises, settles to sustain, releases to zero, and is continuous at gate-off', () => {
  const p = { a: 0.1, d: 0.2, s: 0.5, r: 0.4 };
  assert.equal(S.adsrValue(p, 1, 0.05), 0.5);
  assert.ok(Math.abs(S.adsrValue(p, 1, 0.1) - 1) < 1e-9);
  assert.ok(Math.abs(S.adsrValue(p, 2, 1.5) - 0.5) < 1e-3);
  assert.ok(Math.abs(S.adsrValue(p, 1, 1) - S.adsrValue(p, 1, 1 + 1e-9)) < 1e-6);
  assert.ok(S.adsrValue(p, 1, 3) < 1e-4);
});

test('synth: knob scales round-trip', () => {
  for (const def of Object.values(S.MODULES)) for (const p of def.params) {
    if (p[5] === 'enum' || p[5] === 'int') continue;
    for (const u of [0, 0.3, 0.77, 1]) assert.ok(Math.abs(S.toUnit(p, S.toValue(p, u)) - u) < 1e-9, p[0]);
  }
});

test('synth: cables are typed and audio loops need a delay', () => {
  const p = { modules: [], cables: [] };
  const seq = S.addModule(p, 'SEQ', 0, 0), vco = S.addModule(p, 'VCO', 4, 0), vcf = S.addModule(p, 'VCF', 0, 1), mix = S.addModule(p, 'MIX', 2, 1), dl = S.addModule(p, 'DELAY', 4, 1), adsr = S.addModule(p, 'ADSR', 6, 1);
  assert.equal(S.connect(p, seq, 'gate', vco, 'pitch'), 'gates only connect to gates');
  assert.equal(S.connect(p, vco, 'pitch', seq, 'pitch'), 'cables go from an output to an input');
  assert.equal(S.connect(p, seq, 'gate', adsr, 'gate'), null);
  assert.equal(S.connect(p, vco, 'out', vcf, 'in'), null);
  assert.equal(S.connect(p, vcf, 'out', mix, 'in1'), null);
  assert.equal(S.connect(p, mix, 'out', vcf, 'in'), 'a feedback loop needs a Delay in it');
  assert.equal(S.connect(p, mix, 'out', dl, 'in'), null);
  assert.equal(S.connect(p, dl, 'out', mix, 'in2'), null, 'loop through a delay is fine');
});

test('synth: every preset builds, fits the 8-column rack, and has no overlapping modules', () => {
  for (const name of Object.keys(S.PRESETS)) {
    const p = S.buildPreset(name);
    for (const m of p.modules) assert.ok(m.x >= 0 && m.x + S.MODULES[m.type].w <= 8, `${name}: ${m.type} off the rack`);
    for (const a of p.modules) for (const b of p.modules) if (a !== b && a.y === b.y) assert.ok(a.x + S.MODULES[a.type].w <= b.x || b.x + S.MODULES[b.type].w <= a.x, `${name}: ${a.type} overlaps ${b.type}`);
    assert.ok(p.modules.some((m) => m.type === 'OUT'));
  }
});
