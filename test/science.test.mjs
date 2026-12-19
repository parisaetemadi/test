// Brain & biotech labs: neuron, circadian, sequence, volcano.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as hh from '../apps/neuron/neuron.mjs';
import * as circ from '../apps/circadian/circadian.mjs';
import * as seq from '../apps/sequence/sequence.mjs';
import * as vol from '../apps/volcano/volcano.mjs';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b}`);

test('neuron: Hodgkin–Huxley rests at −65 mV and fires a full spike', () => {
  near(hh.simulate({ duration: 50, dt: 0.01, stim: () => 0 }).V.at(-1), -65, 0.1);
  const ap = hh.simulate({ duration: 30, dt: 0.01, stim: hh.protocols.pulse({ amp: 20, width: 1, start: 2 }) });
  assert.ok(Math.max(...ap.V) > 35);
  assert.ok(Math.min(...ap.V) < -74);
});

test('neuron: TTX (no sodium conductance) blocks the spike', () => {
  const ttx = hh.simulate({ duration: 30, dt: 0.01, gNa: 0, stim: hh.protocols.pulse({ amp: 20, width: 1, start: 2 }) });
  assert.ok(Math.max(...ttx.V) < -20);
});

test('circadian: warm light has less melanopic punch than daylight', () => {
  near(circ.melRatio(6500), 1, 1e-9);
  const warm = circ.melRatio(2856);
  assert.ok(warm > 0.4 && warm < 0.65, `ratio ${warm}`);
  near(circ.mEDI(100, 6500), 100, 1e-9);
  assert.deepEqual(circ.REC, { day: 250, evening: 10, sleep: 1 });
});

test('sequence: translation, reverse complement and ORFs on a synthetic gene', () => {
  assert.equal(seq.revcomp('ATGCCG'), 'CGGCAT');
  assert.equal(seq.translate('ATGGCTTGGTAA'), 'MAW*');
  const cds = 'ATG' + 'GCT'.repeat(60) + 'TAA';
  const s = 'CC' + cds + 'GG';
  const hit = seq.orfs(s, 50).find((o) => o.strand === '+' || o.strand === 1 || o.frame >= 0);
  assert.ok(hit, 'ORF found');
  near(seq.gc('GGCCAT').gc, 4 / 6, 1e-9);
  near(seq.molWeight('G'), 75.07, 0.05);
});

test('sequence: isoelectric points are on the right side of neutral', () => {
  assert.ok(seq.pI('KKKKKKKKKK') > 10.5);
  assert.ok(seq.pI('DDDDDDDDDD') < 3.5);
});

test('volcano: Benjamini–Hochberg matches the textbook example', () => {
  const q = vol.bh([0.01, 0.04, 0.03, 0.005]);
  [0.02, 0.04, 0.04, 0.02].forEach((v, i) => near(q[i], v, 1e-12));
});

test('volcano: moderated t keeps FDR near target and beats Welch at n = 4', () => {
  const data = vol.simulate({ seed: 3 });
  const mod = vol.calls(vol.analyse(data, 'moderated'), 0.05, 0);
  const wel = vol.calls(vol.analyse(data, 'welch'), 0.05, 0);
  assert.ok(mod.power > wel.power, `${mod.power} vs ${wel.power}`);
  assert.ok(mod.fdp < 0.15, `fdp ${mod.fdp}`);
});
