// Galton board and the central limit theorem, pure.
// - Each ball meets `rows` pegs and goes right with probability p: its bin is Binomial(rows, p).
// - binomialPMF is exact; normalApprox is the de Moivre–Laplace curve the page overlays.
// - sumOfUniforms/sumOfDice show the same bell appearing from other shapes.

export function drop(rows, p, r) { let k = 0; const path = []; for (let i = 0; i < rows; i++) { const right = r() < p; k += right; path.push(right ? 1 : 0); } return { bin: k, path }; }

export function binomialPMF(n, p) {
  const out = new Array(n + 1); let lc = 0;
  for (let k = 0; k <= n; k++) { if (k > 0) lc += Math.log(n - k + 1) - Math.log(k); out[k] = Math.exp(lc + k * Math.log(p) + (n - k) * Math.log(1 - p)); }
  return out;
}

export const normalPDF = (x, mu, sd) => Math.exp(-0.5 * ((x - mu) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI));
export const moments = (n, p) => ({ mean: n * p, sd: Math.sqrt(n * p * (1 - p)) });

export function chiSquare(counts, probs) {
  const N = counts.reduce((a, b) => a + b, 0); let x = 0;
  counts.forEach((c, k) => { const e = N * probs[k]; if (e > 0) x += (c - e) ** 2 / e; });
  return x;
}
