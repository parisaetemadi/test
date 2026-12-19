// Diagnostic-test arithmetic, pure.
// - confusion(): whole-person counts for N people (largest-remainder rounding so they sum to N).
// - metrics(): PPV, NPV, likelihood ratios, accuracy — from rates, not rounded counts.
// - serial(): probability of disease after k positive results in a row (each posterior is the next prior),
//   assuming test errors are independent given disease status — real repeat tests often are not.

export function metrics(prev, sens, spec) {
  const tp = prev * sens, fn = prev * (1 - sens);
  const fp = (1 - prev) * (1 - spec), tn = (1 - prev) * spec;
  return {
    tp, fn, fp, tn,
    ppv: tp + fp > 0 ? tp / (tp + fp) : NaN,
    npv: tn + fn > 0 ? tn / (tn + fn) : NaN,
    lrPos: spec < 1 ? sens / (1 - spec) : Infinity,
    lrNeg: spec > 0 ? (1 - sens) / spec : Infinity,
    accuracy: tp + tn,
    positiveRate: tp + fp,
  };
}

export function confusion(prev, sens, spec, N = 1000) {
  const m = metrics(prev, sens, spec);
  const raw = [m.tp * N, m.fn * N, m.fp * N, m.tn * N];
  const floor = raw.map(Math.floor);
  let left = N - floor.reduce((a, b) => a + b, 0);
  const order = raw.map((v, i) => [v - floor[i], i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; k < left; k++) floor[order[k][1]]++;
  return { tp: floor[0], fn: floor[1], fp: floor[2], tn: floor[3] };
}

/** P(disease | k consecutive positives). */
export function serial(prev, sens, spec, k) {
  let p = prev;
  for (let i = 0; i < k; i++) p = metrics(p, sens, spec).ppv;
  return p;
}

/** Odds form of Bayes: post-test odds = pre-test odds × LR. */
export const postTest = (pre, lr) => {
  const odds = (pre / (1 - pre)) * lr;
  return odds / (1 + odds);
};
