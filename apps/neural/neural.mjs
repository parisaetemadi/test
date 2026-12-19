// Tiny neural network, pure: a fully connected MLP trained by mini-batch gradient descent on 2-D points.
// - Layers: input (2 features, optionally expanded) → hidden tanh layers → sigmoid output; binary cross-entropy loss.
// - Backprop written out by hand so the page can show every weight; Adam-free plain SGD with momentum.
// - Datasets: circle, xor, spiral, gaussians — classic toy problems where a linear model fails on all but one.
import { rng, normal } from '../../assets/rand.mjs';

export const FEATURES = {
  // x and y are scaled ×3 so tanh units start in their responsive range; squares and products follow.
  x: (a) => a * 3, y: (a, b) => b * 3, 'x²': (a) => a * a * 3, 'y²': (a, b) => b * b * 3, 'xy': (a, b) => a * b * 3, 'sin x': (a) => Math.sin(a * 3), 'sin y': (a, b) => Math.sin(b * 3),
};

export function dataset(kind, n = 300, noise = 0.1, seed = 1) {
  const r = rng(seed), out = [];
  for (let i = 0; i < n; i++) {
    let x, y, label;
    if (kind === 'circle') {
      label = i % 2; const rad = label ? r() * 0.45 : 0.6 + r() * 0.35, a = r() * Math.PI * 2;
      x = Math.cos(a) * rad; y = Math.sin(a) * rad;
    } else if (kind === 'xor') {
      x = r() * 2 - 1; y = r() * 2 - 1; const m = 0.05; x += x > 0 ? m : -m; y += y > 0 ? m : -m; label = x * y > 0 ? 1 : 0;
    } else if (kind === 'spiral') {
      label = i % 2; const t = (Math.floor(i / 2) / (n / 2)) * 3.2 * Math.PI / 1.0, rad = 0.08 + (t / (3.2 * Math.PI)) * 0.9, a = t + label * Math.PI;
      x = Math.cos(a) * rad; y = Math.sin(a) * rad;
    } else {
      label = i % 2; x = (label ? 0.45 : -0.45) + normal(r) * 0.25; y = (label ? 0.35 : -0.35) + normal(r) * 0.25;
    }
    out.push({ x: x + normal(r) * noise * 0.5, y: y + normal(r) * noise * 0.5, label });
  }
  return out;
}

export function create(sizes, seed = 1) {
  const r = rng(seed);
  const layers = [];
  for (let l = 1; l < sizes.length; l++) {
    const nIn = sizes[l - 1], nOut = sizes[l], s = Math.sqrt(2 / (nIn + nOut));
    layers.push({
      W: Array.from({ length: nOut }, () => Array.from({ length: nIn }, () => normal(r) * s)),
      b: new Array(nOut).fill(0),
      vW: Array.from({ length: nOut }, () => new Array(nIn).fill(0)),
      vb: new Array(nOut).fill(0),
    });
  }
  return { sizes, layers };
}

const sig = (z) => 1 / (1 + Math.exp(-z));

/** Forward pass; returns activations per layer (acts[0] = input). */
export function forward(net, input) {
  const acts = [input];
  net.layers.forEach((L, li) => {
    const last = li === net.layers.length - 1, prev = acts.at(-1);
    acts.push(L.W.map((row, j) => {
      let z = L.b[j];
      for (let k = 0; k < row.length; k++) z += row[k] * prev[k];
      return last ? sig(z) : Math.tanh(z);
    }));
  });
  return acts;
}

export const predict = (net, input) => forward(net, input).at(-1)[0];

export function featurise(p, feats) { return feats.map((f) => FEATURES[f](p.x, p.y)); }

/** One epoch of mini-batch SGD with momentum and L2. Returns mean loss. */
export function train(net, data, feats, { lr = 0.05, batch = 10, momentum = 0.9, l2 = 0, seed = 0 } = {}) {
  const r = rng(seed + 1);
  const idx = data.map((_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  let total = 0;
  for (let s = 0; s < idx.length; s += batch) {
    const gW = net.layers.map((L) => L.W.map((row) => row.map(() => 0))), gb = net.layers.map((L) => L.b.map(() => 0));
    const bs = Math.min(batch, idx.length - s);
    for (let t = 0; t < bs; t++) {
      const p = data[idx[s + t]], acts = forward(net, featurise(p, feats)), y = acts.at(-1)[0];
      total += -(p.label * Math.log(y + 1e-12) + (1 - p.label) * Math.log(1 - y + 1e-12));
      let delta = [y - p.label];
      for (let l = net.layers.length - 1; l >= 0; l--) {
        const L = net.layers[l], a = acts[l];
        for (let j = 0; j < L.W.length; j++) { gb[l][j] += delta[j]; for (let k = 0; k < a.length; k++) gW[l][j][k] += delta[j] * a[k]; }
        if (l > 0) delta = a.map((ak, k) => { let s2 = 0; for (let j = 0; j < L.W.length; j++) s2 += L.W[j][k] * delta[j]; return s2 * (1 - ak * ak); });
      }
    }
    net.layers.forEach((L, l) => {
      L.W.forEach((row, j) => row.forEach((w, k) => { L.vW[j][k] = momentum * L.vW[j][k] - lr * (gW[l][j][k] / bs + l2 * w); row[k] += L.vW[j][k]; }));
      L.b.forEach((_, j) => { L.vb[j] = momentum * L.vb[j] - lr * (gb[l][j] / bs); L.b[j] += L.vb[j]; });
    });
  }
  return total / data.length;
}

export function loss(net, data, feats) {
  let s = 0;
  for (const p of data) { const y = predict(net, featurise(p, feats)); s += -(p.label * Math.log(y + 1e-12) + (1 - p.label) * Math.log(1 - y + 1e-12)); }
  return s / data.length;
}

export function accuracy(net, data, feats) {
  let ok = 0;
  for (const p of data) ok += (predict(net, featurise(p, feats)) > 0.5) === (p.label === 1) ? 1 : 0;
  return ok / data.length;
}
