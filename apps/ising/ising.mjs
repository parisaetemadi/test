// 2-D Ising model, pure. Spins ±1 on a torus, J = 1, k_B = 1, optional field h.
// - Metropolis single-spin flips: accept with min(1, exp(−ΔE/T)); exp table cached per (T, h).
// - Onsager (1944): critical temperature Tc = 2 / ln(1 + √2) ≈ 2.269, and exact |m|(T) below Tc (Yang 1952).

export const TC = 2 / Math.log(1 + Math.SQRT2);
export const onsagerM = (T) => (T >= TC ? 0 : (1 - Math.sinh(2 / T) ** -4) ** 0.125);

export function create(n, r, init = 'random') {
  const s = new Int8Array(n * n);
  for (let i = 0; i < s.length; i++) s[i] = init === 'up' ? 1 : r() < 0.5 ? 1 : -1;
  return { n, s };
}

const nb = (L, i) => { const { n, s } = L, x = i % n, y = (i / n) | 0; return s[y * n + ((x + 1) % n)] + s[y * n + ((x + n - 1) % n)] + s[((y + 1) % n) * n + x] + s[((y + n - 1) % n) * n + x]; };

/** One sweep = n² attempted flips. */
export function sweep(L, T, h, r, sweeps = 1) {
  const N = L.n * L.n, acc = {};
  for (let k = 0; k < sweeps * N; k++) {
    const i = (r() * N) | 0, si = L.s[i], dE = 2 * si * (nb(L, i) + h);
    if (dE <= 0) { L.s[i] = -si; continue; }
    const p = acc[dE] ??= Math.exp(-dE / T);
    if (r() < p) L.s[i] = -si;
  }
  return L;
}

export const magnetisation = (L) => L.s.reduce((a, b) => a + b, 0) / L.s.length;
export function energy(L, h = 0) { let e = 0; const { n, s } = L; for (let i = 0; i < s.length; i++) { const x = i % n, y = (i / n) | 0; e -= s[i] * (s[y * n + ((x + 1) % n)] + s[((y + 1) % n) * n + x]) + h * s[i]; } return e / s.length; }
