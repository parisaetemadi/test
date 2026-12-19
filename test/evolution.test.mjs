// Evolution: determinism, energy bookkeeping, the brain shape, species bookkeeping, and that foraging really evolves.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../apps/evolution/evolution.mjs';

test('evolution: same seed gives the same world', () => {
  const a = E.createWorld({ seed: 5 }), b = E.createWorld({ seed: 5 });
  for (let i = 0; i < 400; i++) { E.step(a); E.step(b); }
  assert.equal(a.creatures.length, b.creatures.length);
  assert.deepEqual(a.creatures.slice(0, 5).map((c) => [c.x, c.y, c.energy]), b.creatures.slice(0, 5).map((c) => [c.x, c.y, c.energy]));
});

test('evolution: brain has the documented shape and bounded outputs', () => {
  const g = E.randomGenome(Math.random);
  assert.equal(g.brain.length, 9 * 6 + 6 + 6 * 3 + 3);
  const { out } = E.think(g.brain, Float32Array.from({ length: 9 }, () => 5));
  assert.ok([...out].every((v) => v >= -1 && v <= 1));
});

test('evolution: Kleiber basal cost scales as size^0.75; gut trade-off is concave', () => {
  const g = (size) => ({ size });
  assert.ok(Math.abs(E.basalCost(g(16)) / E.basalCost(g(1)) - 8) < 1e-9);
  assert.equal(E.plantGain({ diet: 0 }), 1); assert.equal(E.meatGain({ diet: 1 }), 1);
  assert.equal(E.plantGain({ diet: 0.5 }) + E.meatGain({ diet: 0.5 }), 1.5, 'a generalist gets 75% of each');
});

test('evolution: species counts match the living creatures; no food means extinction of the founders', () => {
  const W = E.createWorld({ seed: 2 });
  for (let i = 0; i < 1500; i++) E.step(W);
  const counts = {}; for (const c of W.creatures) counts[c.sp] = (counts[c.sp] || 0) + 1;
  for (const s of W.species.values()) assert.equal(s.count, counts[s.id] || 0, `species ${s.id}`);
  const S = E.createWorld({ seed: 3, regrow: 0, foodMax: 0 });
  const first = new Set(S.creatures.map((c) => c.id));
  for (let i = 0; i < 3000; i++) E.step(S);
  assert.ok(S.creatures.every((c) => !first.has(c.id)), 'all founders starved');
});

test('evolution: save and load round-trip', () => {
  const W = E.createWorld({ seed: 4 }); for (let i = 0; i < 300; i++) E.step(W);
  const L = E.load(E.save(W));
  assert.equal(L.creatures.length, W.creatures.length); assert.equal(L.t, W.t);
  assert.equal(L.species.get(W.creatures[0].sp).count, W.species.get(W.creatures[0].sp).count);
  E.step(L);
});

test('evolution: evolved grazers out-forage their founders in identical arenas (3 of 3 worlds)', () => {
  for (const seed of [1, 2, 4]) {
    const W = E.createWorld({ seed }), founders = [...W.species.values()].map((s) => s.founder);
    for (let i = 0; i < 12000; i++) E.step(W);
    const run = (g) => { const A = E.arena(g); let v = 0; for (let i = 0; i < 1000; i++) v = E.arenaStep(A); return v; };
    const avg = (gs) => gs.reduce((a, g) => a + run(g), 0) / gs.length;
    const evolved = W.creatures.filter((c) => c.g.diet < 0.4).slice(0, 6).map((c) => c.g);
    const f = avg(founders), e = avg(evolved);
    assert.ok(e > f * 1.5, `seed ${seed}: evolved ${e.toFixed(1)} vs founders ${f.toFixed(1)}`);
  }
});
