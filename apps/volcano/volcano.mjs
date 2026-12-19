// Differential-expression maths on a simulated RNA-seq-like experiment, pure.
// - simulate(): log2 expression for G genes × (n control + n treated) samples; a share of genes
//   truly change by a log2 fold change drawn around ±effect. Everything here is simulated.
// - welch(): Welch's t-test per gene, two-sided p from the t distribution (regularised incomplete beta).
// - moderated(): limma-style variance shrinkage — rescues power when there are few replicates.
// - bh(): Benjamini–Hochberg adjusted p-values (FDR).
// - hclust(): average-linkage hierarchical clustering on 1 − Pearson r, returning leaf order.

import { rng, normal } from '../../assets/rand.mjs';

export function simulate({ genes = 2000, n = 4, deShare = 0.08, effect = 1.5, noise = 0.6, seed = 1 }) {
  const r = rng(seed);
  const data = [];
  for (let g = 0; g < genes; g++) {
    const base = 4 + normal(r) * 2;
    const sd = noise * (0.6 + r() * 0.8);
    const de = r() < deShare;
    const lfc = de ? (r() < 0.5 ? -1 : 1) * Math.max(0.3, effect + normal(r) * 0.5) : 0;
    const ctl = [], trt = [];
    for (let i = 0; i < n; i++) { ctl.push(base + normal(r) * sd); trt.push(base + lfc + normal(r) * sd); }
    data.push({ id: g, name: geneName(g), base, trueLfc: lfc, de, ctl, trt });
  }
  return data;
}

function geneName(i) {
  const a = 'ABCDEFGHJKLMNPRSTVWXZ';
  return 'G' + a[i % a.length] + a[Math.floor(i / a.length) % a.length] + (100 + (i % 900));
}

const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const variance = (a, m = mean(a)) => a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1);

function lgamma(x) {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x, tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (const k of c) ser += k / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

function betacf(a, b, x) {
  let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - (qab * x) / qap;
  if (Math.abs(d) < 1e-30) d = 1e-30;
  d = 1 / d; let h = d;
  for (let m = 1; m <= 200; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30;
    c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d; h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30;
    c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d;
    const del = d * c; h *= del;
    if (Math.abs(del - 1) < 3e-12) break;
  }
  return h;
}

/** Regularised incomplete beta I_x(a, b). */
export function ibeta(x, a, b) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b;
}

/** Two-sided p-value for Student t with df degrees of freedom. */
export const tPValue = (t, df) => ibeta(df / (df + t * t), df / 2, 0.5);

export function welch(a, b) {
  const ma = mean(a), mb = mean(b), va = variance(a, ma), vb = variance(b, mb);
  const se2 = va / a.length + vb / b.length;
  const t = se2 > 0 ? (mb - ma) / Math.sqrt(se2) : 0;
  const df = se2 > 0 ? se2 ** 2 / ((va / a.length) ** 2 / (a.length - 1) + (vb / b.length) ** 2 / (b.length - 1)) : 1;
  return { lfc: mb - ma, t, df, p: tPValue(t, df) };
}

/** Benjamini–Hochberg adjusted p-values, same order as input. */
export function bh(ps) {
  const m = ps.length;
  const idx = ps.map((p, i) => [p, i]).sort((x, y) => x[0] - y[0]);
  const adj = new Array(m);
  let prev = 1;
  for (let k = m - 1; k >= 0; k--) {
    const [p, i] = idx[k];
    prev = Math.min(prev, (p * m) / (k + 1));
    adj[i] = prev;
  }
  return adj;
}

/**
 * Moderated t (limma-style, simplified): each gene's pooled variance is shrunk toward the median
 * variance across genes with a fixed prior weight of d0 degrees of freedom (Smyth, 2004 estimates d0).
 */
export function moderated(data, d0 = 4) {
  const pooled = data.map((g) => {
    const ma = mean(g.ctl), mb = mean(g.trt);
    const d = g.ctl.length + g.trt.length - 2;
    const ss = g.ctl.reduce((s, v) => s + (v - ma) ** 2, 0) + g.trt.reduce((s, v) => s + (v - mb) ** 2, 0);
    return { lfc: mb - ma, s2: ss / d, d, k: 1 / g.ctl.length + 1 / g.trt.length };
  });
  const s0 = pooled.map((p) => p.s2).sort((a, b) => a - b)[Math.floor(pooled.length / 2)];
  return pooled.map((p) => {
    const s2 = (d0 * s0 + p.d * p.s2) / (d0 + p.d);
    const t = p.lfc / Math.sqrt(s2 * p.k);
    const df = d0 + p.d;
    return { lfc: p.lfc, t, df, p: tPValue(t, df) };
  });
}

export function analyse(data, method = 'welch') {
  const stats = method === 'moderated' ? moderated(data) : data.map((g) => welch(g.ctl, g.trt));
  const res = data.map((g, i) => ({ ...g, ...stats[i] }));
  const q = bh(res.map((r) => r.p));
  res.forEach((r, i) => { r.q = q[i]; });
  return res;
}

/** Calls at FDR and |lfc| cutoffs, plus confusion against the simulated truth. */
export function calls(res, fdr, minLfc) {
  let tp = 0, fp = 0, fn = 0, up = 0, down = 0;
  for (const r of res) {
    const hit = r.q < fdr && Math.abs(r.lfc) >= minLfc;
    if (hit) { if (r.lfc > 0) up++; else down++; }
    if (hit && r.de) tp++; else if (hit) fp++; else if (r.de) fn++;
  }
  return { tp, fp, fn, up, down, fdp: tp + fp ? fp / (tp + fp) : 0, power: tp + fn ? tp / (tp + fn) : 0 };
}

export function pearson(a, b) {
  const ma = mean(a), mb = mean(b);
  let s = 0, sa = 0, sb = 0;
  for (let i = 0; i < a.length; i++) { const x = a[i] - ma, y = b[i] - mb; s += x * y; sa += x * x; sb += y * y; }
  return sa && sb ? s / Math.sqrt(sa * sb) : 0;
}

/** Average-linkage clustering on rows (arrays). Returns leaf order. O(n³) — keep n ≲ 150. */
export function hclust(rows) {
  const n = rows.length;
  if (n < 2) return rows.map((_, i) => i);
  const d = Array.from({ length: n }, () => new Float64Array(n));
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) d[i][j] = d[j][i] = 1 - pearson(rows[i], rows[j]);
  let clusters = rows.map((_, i) => ({ members: [i], order: [i] }));
  const dist = (A, B) => { let s = 0; for (const a of A.members) for (const b of B.members) s += d[a][b]; return s / (A.members.length * B.members.length); };
  while (clusters.length > 1) {
    let best = Infinity, bi = 0, bj = 1;
    for (let i = 0; i < clusters.length; i++) for (let j = i + 1; j < clusters.length; j++) {
      const v = dist(clusters[i], clusters[j]);
      if (v < best) { best = v; bi = i; bj = j; }
    }
    const A = clusters[bi], B = clusters[bj];
    const merged = { members: A.members.concat(B.members), order: A.order.concat(B.order) };
    clusters = clusters.filter((_, k) => k !== bi && k !== bj).concat([merged]);
  }
  return clusters[0].order;
}
