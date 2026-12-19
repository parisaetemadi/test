// Options maths, pure.
// - Black–Scholes–Merton with continuous dividend yield q; Greeks in trader units
//   (vega per 1 vol point, theta per calendar day, rho per 1% rate).
// - impliedVol(): Newton on vega with a bisection fallback; NaN when price is outside no-arbitrage bounds.
// - Strategies are lists of legs; value() prices the whole position at any spot and time,
//   payoffAtExpiry() is the hockey-stick sum, breakevens() finds sign changes on a grid.
// - probProfit(): risk-neutral lognormal probability that expiry P/L > 0 (numerical integration).

import { normCdf } from '../survival/survival.mjs';

const npdf = (x) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);

export function bs(type, S, K, T, r, sigma, q = 0) {
  if (T <= 0 || sigma <= 0) {
    const intrinsic = type === 'call' ? Math.max(0, S - K) : Math.max(0, K - S);
    return { price: intrinsic, delta: type === 'call' ? (S > K ? 1 : 0) : (S < K ? -1 : 0), gamma: 0, vega: 0, theta: 0, rho: 0 };
  }
  const sq = Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r - q + 0.5 * sigma * sigma) * T) / (sigma * sq);
  const d2 = d1 - sigma * sq;
  const dq = Math.exp(-q * T), dr = Math.exp(-r * T);
  const gamma = (dq * npdf(d1)) / (S * sigma * sq);
  const vega = (S * dq * npdf(d1) * sq) / 100;
  if (type === 'call') {
    const price = S * dq * normCdf(d1) - K * dr * normCdf(d2);
    const theta = (-(S * dq * npdf(d1) * sigma) / (2 * sq) - r * K * dr * normCdf(d2) + q * S * dq * normCdf(d1)) / 365;
    return { price, delta: dq * normCdf(d1), gamma, vega, theta, rho: (K * T * dr * normCdf(d2)) / 100 };
  }
  const price = K * dr * normCdf(-d2) - S * dq * normCdf(-d1);
  const theta = (-(S * dq * npdf(d1) * sigma) / (2 * sq) + r * K * dr * normCdf(-d2) - q * S * dq * normCdf(-d1)) / 365;
  return { price, delta: -dq * normCdf(-d1), gamma, vega, theta, rho: (-K * T * dr * normCdf(-d2)) / 100 };
}

export function impliedVol(type, price, S, K, T, r, q = 0) {
  const lower = type === 'call' ? Math.max(0, S * Math.exp(-q * T) - K * Math.exp(-r * T)) : Math.max(0, K * Math.exp(-r * T) - S * Math.exp(-q * T));
  const upper = type === 'call' ? S * Math.exp(-q * T) : K * Math.exp(-r * T);
  if (!(price > lower && price < upper) || T <= 0) return NaN;
  let s = 0.3;
  for (let i = 0; i < 50; i++) {
    const g = bs(type, S, K, T, r, s, q);
    const diff = g.price - price;
    if (Math.abs(diff) < 1e-10) return s;
    const v = g.vega * 100;
    if (v < 1e-8) break;
    const ns = s - diff / v;
    if (!(ns > 1e-4 && ns < 10)) break;
    s = ns;
  }
  let lo = 1e-4, hi = 10;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (bs(type, S, K, T, r, mid, q).price > price) hi = mid; else lo = mid;
  }
  return (lo + hi) / 2;
}

/**
 * Leg: { kind: 'call'|'put'|'stock', side: 1 (long) | -1 (short), qty, strike, premium }
 * premium is per unit, paid (long) or received (short) at entry; stock legs use premium as entry price.
 * mkt: { S, T (years to expiry from entry), r, sigma, q }
 */
export function entryCost(legs) {
  return legs.reduce((s, l) => s + l.side * l.qty * l.premium, 0);
}

/** Position value at spot S with tLeft years remaining, minus entry cost = P/L. */
export function pnl(legs, S, tLeft, mkt) {
  let v = 0;
  for (const l of legs) {
    const unit = l.kind === 'stock' ? S : bs(l.kind, S, l.strike, tLeft, mkt.r, mkt.sigma, mkt.q).price;
    v += l.side * l.qty * unit;
  }
  return v - entryCost(legs);
}

export const payoffAtExpiry = (legs, S, mkt) => pnl(legs, S, 0, mkt);

export function greeks(legs, S, tLeft, mkt) {
  const g = { delta: 0, gamma: 0, vega: 0, theta: 0, rho: 0 };
  for (const l of legs) {
    if (l.kind === 'stock') { g.delta += l.side * l.qty; continue; }
    const b = bs(l.kind, S, l.strike, tLeft, mkt.r, mkt.sigma, mkt.q);
    for (const k of Object.keys(g)) g[k] += l.side * l.qty * b[k];
  }
  return g;
}

/** Spot levels where expiry P/L crosses zero, found on [lo, hi]. */
export function breakevens(legs, mkt, lo, hi, n = 2000) {
  const out = [];
  let prevS = lo, prev = payoffAtExpiry(legs, lo, mkt);
  for (let i = 1; i <= n; i++) {
    const S = lo + ((hi - lo) * i) / n;
    const v = payoffAtExpiry(legs, S, mkt);
    if ((prev < 0 && v >= 0) || (prev > 0 && v <= 0)) out.push(prevS + ((S - prevS) * -prev) / (v - prev));
    prev = v; prevS = S;
  }
  return out;
}

/** Max profit / loss at expiry on [lo, hi]; ±Infinity when the edge slope keeps going. */
export function extremes(legs, mkt, lo, hi) {
  let max = -Infinity, min = Infinity;
  for (let i = 0; i <= 1000; i++) {
    const v = payoffAtExpiry(legs, lo + ((hi - lo) * i) / 1000, mkt);
    if (v > max) max = v; if (v < min) min = v;
  }
  const slopeHi = payoffAtExpiry(legs, hi * 2, mkt) - payoffAtExpiry(legs, hi, mkt);
  if (slopeHi > 1e-9) max = Infinity;
  if (slopeHi < -1e-9) min = -Infinity;
  return { max, min };
}

/** Risk-neutral probability that expiry P/L > 0 under GBM. */
export function probProfit(legs, mkt) {
  const { S, T, r, sigma, q } = mkt;
  if (T <= 0) return payoffAtExpiry(legs, S, mkt) > 0 ? 1 : 0;
  const mu = Math.log(S) + (r - q - 0.5 * sigma * sigma) * T, sd = sigma * Math.sqrt(T);
  let p = 0;
  const N = 1200;
  for (let i = 0; i < N; i++) {
    const z0 = -6 + (12 * i) / N, z1 = -6 + (12 * (i + 1)) / N, zm = (z0 + z1) / 2;
    if (payoffAtExpiry(legs, Math.exp(mu + sd * zm), mkt) > 0) p += normCdf(z1) - normCdf(z0);
  }
  return p;
}

/** Fill each option leg's premium with its model price at entry. */
export function priceLegs(legs, mkt) {
  return legs.map((l) => ({ ...l, premium: l.kind === 'stock' ? mkt.S : bs(l.kind, mkt.S, l.strike, mkt.T, mkt.r, mkt.sigma, mkt.q).price }));
}

export const PRESETS = {
  'Long call': (S) => [{ kind: 'call', side: 1, qty: 1, strike: round5(S) }],
  'Covered call': (S) => [{ kind: 'stock', side: 1, qty: 1, strike: 0 }, { kind: 'call', side: -1, qty: 1, strike: round5(S * 1.05) }],
  'Protective put': (S) => [{ kind: 'stock', side: 1, qty: 1, strike: 0 }, { kind: 'put', side: 1, qty: 1, strike: round5(S * 0.95) }],
  'Bull call spread': (S) => [{ kind: 'call', side: 1, qty: 1, strike: round5(S) }, { kind: 'call', side: -1, qty: 1, strike: round5(S * 1.1) }],
  'Long straddle': (S) => [{ kind: 'call', side: 1, qty: 1, strike: round5(S) }, { kind: 'put', side: 1, qty: 1, strike: round5(S) }],
  'Iron condor': (S) => [
    { kind: 'put', side: 1, qty: 1, strike: round5(S * 0.85) }, { kind: 'put', side: -1, qty: 1, strike: round5(S * 0.92) },
    { kind: 'call', side: -1, qty: 1, strike: round5(S * 1.08) }, { kind: 'call', side: 1, qty: 1, strike: round5(S * 1.15) }],
  'Butterfly': (S) => [{ kind: 'call', side: 1, qty: 1, strike: round5(S * 0.95) }, { kind: 'call', side: -1, qty: 2, strike: round5(S) }, { kind: 'call', side: 1, qty: 1, strike: round5(S * 1.05) }],
};
function round5(v) { return Math.round(v / 5) * 5 || 5; }
