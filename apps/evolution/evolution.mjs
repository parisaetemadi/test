// Artificial evolution, pure: a world of creatures whose bodies and brains are inherited with mutation.
// - Genome: size, top speed, sense radius, a neutral colour marker, mutation rate, and brain weights.
// - Brain: 9 inputs → 6 tanh hidden → 3 outputs (turn, thrust, bite). Nothing about foraging is coded; it must evolve.
// - Energy: basal metabolism ∝ size^0.75 (Kleiber 1932) plus movement ∝ size·speed² and a cost per unit of sense radius.
//   Food is plants regrowing on fertile patches. A bite kills a creature up to 1.1× your size; the diet gene sets how much
//   energy you get from plants versus meat, and a bite only kills with chance diet² (teeth), the trade-off that lets hunters and grazers coexist.
// - Reproduction: asexual split above an energy threshold. Species: a lineage forks into a new species when its genome
//   drifts past SPLIT from the species founder; parent links give the family tree.
// - Fully deterministic for a given seed: all randomness comes from the world's own rng.
import { rng as makeRng, normal } from '../../assets/rand.mjs';

export const NIN = 9, NH = 6, NOUT = 3;
export const NW = NIN * NH + NH + NH * NOUT + NOUT;
export const SPLIT = 2.0;

export const DEFAULTS = {
  w: 1600, h: 1000, foodMax: 1400, regrow: 2.2, foodEnergy: 18, patches: 5, startPop: 150,
  founders: 6, mutation: 1, predation: true, metabolism: 1, seed: 1,
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (v, m) => ((v % m) + m) % m;

export function randomGenome(r) {
  return { size: 1 + r() * 0.4, speed: 1 + r() * 0.5, sense: 60 + r() * 40, diet: r() * 0.3, hue: r(), mut: 0.08, brain: Float32Array.from({ length: NW }, () => normal(r) * 0.6) };
}

export function mutate(g, r, scale = 1) {
  const m = g.mut * scale, j = (v, s, lo, hi) => clamp(v * Math.exp(normal(r) * m * s), lo, hi);
  const brain = Float32Array.from(g.brain, (w) => (r() < 0.25 ? w + normal(r) * m * 2.5 : w));
  return { size: j(g.size, 1, 0.4, 4), speed: j(g.speed, 1, 0.3, 3), sense: j(g.sense, 1, 15, 220), diet: clamp(g.diet + normal(r) * m * 0.8, 0, 1), hue: wrap(g.hue + normal(r) * m * 0.3, 1), mut: j(g.mut, 0.4, 0.02, 0.3), brain };
}

/** Genetic distance: body traits on a log scale plus brain weights, so a species can split by body or by behaviour. */
export function distance(a, b) {
  let d = Math.log(a.size / b.size) ** 2 + Math.log(a.speed / b.speed) ** 2 + Math.log(a.sense / b.sense) ** 2 + (a.diet - b.diet) ** 2 * 4;
  let bw = 0; for (let i = 0; i < NW; i++) bw += (a.brain[i] - b.brain[i]) ** 2;
  return Math.sqrt(d * 4 + bw / NW);
}

export const radius = (g) => 5 * g.size;
export const basalCost = (g) => 0.045 * g.size ** 0.75;
export const moveCost = (g, thrust) => 0.035 * g.size * (thrust * g.speed) ** 2;
export const senseCost = (g) => 0.00035 * g.sense;
// fixed overhead per offspring plus a part that scales with body size; without the overhead tiny bodies always win
export const birthEnergy = (g) => 40 + 30 * g.size;
export const bodyEnergy = (g) => 15 * g.size;
// diet 0 = plant-eater, 1 = meat-eater; gains are concave so a generalist can bridge the two (no fitness valley)
export const plantGain = (g) => 1 - g.diet ** 2;
export const meatGain = (g) => 1 - (1 - g.diet) ** 2;

export function think(brain, inp, hid = new Float32Array(NH), out = new Float32Array(NOUT)) {
  let k = 0;
  for (let h = 0; h < NH; h++) { let s = 0; for (let i = 0; i < NIN; i++) s += brain[k++] * inp[i]; hid[h] = s; }
  for (let h = 0; h < NH; h++) hid[h] = Math.tanh(hid[h] + brain[k++]);
  for (let o = 0; o < NOUT; o++) { let s = 0; for (let h = 0; h < NH; h++) s += brain[k++] * hid[h]; out[o] = s; }
  for (let o = 0; o < NOUT; o++) out[o] = Math.tanh(out[o] + brain[k++]);
  return { hid, out };
}

export function createWorld(opts = {}) {
  const o = { ...DEFAULTS, ...opts }, r = makeRng(o.seed);
  const W = { o, r, t: 0, nextId: 1, creatures: [], food: [], patches: [], species: new Map(), history: [], events: [], deaths: { starved: 0, eaten: 0, old: 0, meteor: 0 }, births: 0, ate: { plants: 0, prey: 0 } };
  for (let i = 0; i < o.patches; i++) W.patches.push({ x: r() * o.w, y: r() * o.h, rad: 120 + r() * 160 });
  for (let i = 0; i < o.foodMax; i++) spawnFood(W);
  // a few founder species, each a small cloud of near-clones, so the family tree starts readable
  const F = Math.min(o.founders, o.startPop);
  for (let f = 0; f < F; f++) {
    const g0 = randomGenome(r); g0.hue = f / F; const sp = newSpecies(W, g0, 0);
    for (let i = 0; i < Math.round(o.startPop / F); i++) { const g = mutate(g0, r, 0.3); addCreature(W, { x: r() * o.w, y: r() * o.h, g, sp, energy: birthEnergy(g) * 0.8, gen: 0 }); }
  }
  return W;
}

function newSpecies(W, g, parent) {
  const id = W.species.size + 1;
  W.species.set(id, { id, parent, founder: g, born: W.t, died: null, count: 0, peak: 0, hue: g.hue, total: 0 });
  if (parent) W.events.push({ t: W.t, kind: 'new', sp: id, parent });
  return id;
}

function addCreature(W, c) {
  const cr = { id: W.nextId++, angle: W.r() * Math.PI * 2, age: 0, vx: 0, vy: 0, eaten: 0, prey: 0, kids: 0, hid: new Float32Array(NH), out: new Float32Array(NOUT), inp: new Float32Array(NIN), ...c };
  const s = W.species.get(cr.sp); s.count++; s.total++; if (s.died !== null) s.died = null;
  W.creatures.push(cr);
  return cr;
}

export function spawnFood(W) {
  const { o, r } = W;
  if (W.food.length >= o.foodMax) return;
  let x, y;
  if (r() < 0.85) { const p = W.patches[(r() * W.patches.length) | 0], a = r() * Math.PI * 2, d = Math.sqrt(r()) * p.rad; x = wrap(p.x + Math.cos(a) * d, o.w); y = wrap(p.y + Math.sin(a) * d, o.h); }
  else { x = r() * o.w; y = r() * o.h; }
  W.food.push({ x, y, e: o.foodEnergy });
}

// Uniform bucket grid, rebuilt each tick; cell size covers the longest sense radius we query.
const CELL = 64;
function grid(items, o) {
  const gw = Math.ceil(o.w / CELL), gh = Math.ceil(o.h / CELL), cells = Array.from({ length: gw * gh }, () => []);
  for (const it of items) cells[((it.y / CELL) | 0) % gh * gw + (((it.x / CELL) | 0) % gw)].push(it);
  return { cells, gw, gh };
}
function nearest(G, x, y, maxD, o, skip, pred) {
  let best = null, bd = maxD * maxD, bdx = 0, bdy = 0;
  const rc = Math.ceil(maxD / CELL), cx = (x / CELL) | 0, cy = (y / CELL) | 0;
  for (let gy = cy - rc; gy <= cy + rc; gy++) for (let gx = cx - rc; gx <= cx + rc; gx++) {
    const cell = G.cells[wrap(gy, G.gh) * G.gw + wrap(gx, G.gw)];
    for (const it of cell) {
      if (it === skip || it.dead || (pred && !pred(it))) continue;
      let dx = it.x - x, dy = it.y - y;
      if (dx > o.w / 2) dx -= o.w; else if (dx < -o.w / 2) dx += o.w;
      if (dy > o.h / 2) dy -= o.h; else if (dy < -o.h / 2) dy += o.h;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = it; bdx = dx; bdy = dy; }
    }
  }
  return best ? { it: best, dx: bdx, dy: bdy, d: Math.sqrt(bd) } : null;
}

function senseInputs(c, f, k) {
  const inp = c.inp, ca = Math.cos(-c.angle), sa = Math.sin(-c.angle), R = c.g.sense;
  const rel = (v) => (v ? [(v.dx * ca - v.dy * sa) / v.d, (v.dx * sa + v.dy * ca) / v.d, 1 - v.d / R] : [0, 0, 0]);
  const [f1, f2, f3] = rel(f), [k1, k2, k3] = rel(k);
  inp[0] = f1; inp[1] = f2; inp[2] = f3;
  inp[3] = k1; inp[4] = k2; inp[5] = k3;
  inp[6] = k ? clamp(Math.log(k.it.g.size / c.g.size), -2, 2) : 0;
  inp[7] = clamp(c.energy / birthEnergy(c.g) - 1, -1, 1);
  inp[8] = 1;
  return inp;
}

export function step(W) {
  const { o, r } = W;
  W.t++;
  for (let i = 0; i < o.regrow; i++) if (r() < o.regrow - i) spawnFood(W);
  const FG = grid(W.food, o), CG = grid(W.creatures, o), born = [];
  for (const c of W.creatures) {
    if (c.dead) continue;
    const f = nearest(FG, c.x, c.y, c.g.sense, o, null, null);
    const k = nearest(CG, c.x, c.y, c.g.sense, o, c, null);
    senseInputs(c, f, k);
    think(c.g.brain, c.inp, c.hid, c.out);
    const turn = c.out[0], thrust = 0.25 + 0.75 * (c.out[1] + 1) / 2, bite = c.out[2] > 0;
    c.angle += turn * 0.25;
    const sp = thrust * c.g.speed * 2.2 / Math.sqrt(c.g.size);
    c.x = wrap(c.x + Math.cos(c.angle) * sp, o.w); c.y = wrap(c.y + Math.sin(c.angle) * sp, o.h);
    c.energy -= (basalCost(c.g) + moveCost(c.g, thrust) + senseCost(c.g)) * o.metabolism;
    c.age++;
    const reach = radius(c.g) + 3;
    if (f && f.d < reach && !f.it.dead) { c.energy += f.it.e * plantGain(c.g); f.it.dead = true; c.eaten++; W.ate.plants++; }
    if (o.predation && bite && k && k.d < reach + radius(k.it.g) && k.it.g.size < c.g.size * 1.1 && !k.it.dead && r() < c.g.diet ** 2) {
      c.energy += (Math.max(0, k.it.energy) + bodyEnergy(k.it.g)) * 0.8 * meatGain(c.g); kill(W, k.it, 'eaten'); c.prey++; W.ate.prey++;
    } else if (bite) c.energy -= 0.05;
    const cap = birthEnergy(c.g) * 2;
    if (c.energy > cap && !W.trial) {
      // a child costs half the parent's energy plus the energy to build its body, so predators can't mint energy
      const g = mutate(c.g, r, o.mutation);
      c.energy = (c.energy - bodyEnergy(g)) / 2;
      const founder = W.species.get(c.sp).founder;
      const spId = distance(g, founder) > SPLIT ? newSpecies(W, g, c.sp) : c.sp;
      born.push({ x: wrap(c.x + normal(r) * 8, o.w), y: wrap(c.y + normal(r) * 8, o.h), g, sp: spId, energy: c.energy, gen: c.gen + 1, parentId: c.id });
      c.kids++;
    }
    if (c.energy <= 0) kill(W, c, 'starved');
    else if (c.age > 6000 * Math.sqrt(c.g.size)) kill(W, c, 'old');
  }
  W.food = W.food.filter((f) => !f.dead);
  W.creatures = W.creatures.filter((c) => !c.dead);
  for (const b of born) { addCreature(W, b); W.births++; }
  if (W.creatures.length < 6) for (let i = 0; i < 4; i++) { const g = randomGenome(r); addCreature(W, { x: r() * o.w, y: r() * o.h, g, sp: newSpecies(W, g, 0), energy: birthEnergy(g), gen: 0 }); W.events.push({ t: W.t, kind: 'reseed' }); }
  if (W.t % 50 === 0) record(W);
  return W;
}

export function kill(W, c, why) {
  if (c.dead) return;
  c.dead = true; W.deaths[why]++;
  const s = W.species.get(c.sp); s.count--;
  if (s.count === 0) { s.died = W.t; W.events.push({ t: W.t, kind: 'extinct', sp: s.id }); }
}

/** A meteor: kills a fraction of the creatures within the blast and wipes food there. */
export function meteor(W, x, y, rad, frac = 0.9) {
  const { o, r } = W; let n = 0;
  const near = (p) => { let dx = Math.abs(p.x - x), dy = Math.abs(p.y - y); dx = Math.min(dx, o.w - dx); dy = Math.min(dy, o.h - dy); return dx * dx + dy * dy < rad * rad; };
  for (const c of W.creatures) if (near(c) && r() < frac) { kill(W, c, 'meteor'); n++; }
  for (const f of W.food) if (near(f)) f.dead = true;
  W.creatures = W.creatures.filter((c) => !c.dead); W.food = W.food.filter((f) => !f.dead);
  W.events.push({ t: W.t, kind: 'meteor', n });
  return n;
}

export function traits(W) {
  const n = W.creatures.length || 1, m = (f) => W.creatures.reduce((a, c) => a + f(c), 0) / n;
  const hunters = W.creatures.filter((c) => c.g.diet > 0.5).length;
  return { n: W.creatures.length, plants: W.ate.plants, prey: W.ate.prey, size: m((c) => c.g.size), speed: m((c) => c.g.speed), sense: m((c) => c.g.sense), diet: m((c) => c.g.diet), hunters, gen: m((c) => c.gen), food: W.food.length };
}

function record(W) {
  const bySp = {};
  for (const c of W.creatures) bySp[c.sp] = (bySp[c.sp] || 0) + 1;
  for (const [id, v] of Object.entries(bySp)) { const s = W.species.get(+id); s.peak = Math.max(s.peak, v); }
  W.history.push({ t: W.t, ...traits(W), bySp });
  if (W.history.length > 2000) W.history = W.history.filter((_, i) => i % 2 === 0);
}

export const living = (W) => [...W.species.values()].filter((s) => s.count > 0);

/** Serialise to plain JSON (brains as arrays) for saving in the browser. */
export function save(W) {
  const g = (x) => ({ ...x, brain: Array.from(x.brain) });
  return JSON.stringify({ o: W.o, t: W.t, nextId: W.nextId, food: W.food, patches: W.patches, history: W.history, events: W.events, deaths: W.deaths, births: W.births, ate: W.ate,
    species: [...W.species.values()].map((s) => ({ ...s, founder: g(s.founder) })),
    creatures: W.creatures.map((c) => ({ id: c.id, x: c.x, y: c.y, angle: c.angle, energy: c.energy, age: c.age, gen: c.gen, sp: c.sp, eaten: c.eaten, prey: c.prey, kids: c.kids, g: g(c.g) })) });
}
export function load(json) {
  const d = JSON.parse(json), W = createWorld({ ...d.o, startPop: 0, founders: 0 });
  const g = (x) => ({ ...x, brain: Float32Array.from(x.brain) });
  Object.assign(W, { t: d.t, nextId: d.nextId, food: d.food, patches: d.patches, history: d.history, events: d.events, deaths: d.deaths, births: d.births, ate: d.ate });
  W.species = new Map(d.species.map((s) => [s.id, { ...s, founder: g(s.founder), count: 0 }]));
  W.creatures = [];
  for (const c of d.creatures) { const cr = addCreature(W, { ...c, g: g(c.g) }); W.species.get(cr.sp).total--; }
  W.r = makeRng(d.o.seed + d.t);
  return W;
}

// ---- page helpers (still pure) ----
// - speciesName: a pronounceable, deterministic name per species id.
// - assignSlots: gives up to 7 established species a fixed colour slot (1–7) that they keep until extinct;
//   everything else is "other" (slot 0). Colour follows the species, never its rank.
// - arena / arenaStep: a solo foraging trial for one genome, used to race an ancestor against a descendant.
const SYL = ['ka', 'lo', 'mi', 'ru', 'te', 'zan', 'vo', 'qui', 'shi', 'pe', 'dra', 'ny', 'ol', 'ix', 'bu', 'ae'];
export function speciesName(id) {
  const x = Math.imul(id, 2654435761) >>> 0, n = 2 + (x % 2);
  let s = ''; for (let i = 0; i < n; i++) s += SYL[(x >>> (i * 4 + 3)) % SYL.length];
  return s[0].toUpperCase() + s.slice(1);
}

/** The oldest species on a lineage: follow parent links to the root. */
export function rootOf(W, id) { let s = W.species.get(id); while (s.parent) s = W.species.get(s.parent); return s; }

export function assignSlots(W, minPeak = 12) {
  W.slots ||= new Map();
  for (const [id, slot] of W.slots) if (W.species.get(id).count === 0) W.slots.delete(id);
  const used = new Set(W.slots.values());
  const cands = living(W).filter((s) => !W.slots.has(s.id) && s.count >= minPeak).sort((a, b) => b.count - a.count);
  for (const s of cands) { let k = 1; while (used.has(k) && k <= 7) k++; if (k > 7) break; W.slots.set(s.id, k); used.add(k); }
  return W.slots;
}

export function arena(g, seed = 99, n = 8) {
  const W = createWorld({ seed, startPop: 0, founders: 0, predation: false });
  W.species.set(1, { id: 1, founder: g, count: 0, total: 0, peak: 0, born: 0, died: null, parent: 0 });
  for (let k = 0; k < n; k++) addCreature(W, { x: W.r() * W.o.w, y: W.r() * W.o.h, g, sp: 1, energy: 1e6, gen: 0 });
  W.trial = true;
  return W;
}
export function arenaStep(W) {
  for (const c of W.creatures) { c.energy = 1e6; c.age = 0; }
  const ids = new Set(W.creatures.map((c) => c.id));
  step(W);
  W.creatures = W.creatures.filter((c) => ids.has(c.id));
  return W.creatures.reduce((a, c) => a + c.eaten, 0) / Math.max(1, W.creatures.length);
}
