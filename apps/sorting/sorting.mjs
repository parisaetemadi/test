// Sorting algorithms as step generators, pure.
// - Each algorithm sorts `a` in place and yields events: {op:'cmp', i, j} or {op:'set', i, v} (a write).
//   Swaps are two writes, so "writes" counts are comparable across algorithms.
// - run() drains a generator and returns the event counts; the page replays events one by one for animation and sound.

function* swap(a, i, j) { const t = a[i]; a[i] = a[j]; yield { op: 'set', i, v: a[i] }; a[j] = t; yield { op: 'set', i: j, v: t }; }
function* less(a, i, j, out) { yield { op: 'cmp', i, j }; out.r = a[i] < a[j]; }

export function* bubble(a) {
  const o = {};
  for (let end = a.length - 1; end > 0; end--) {
    let swapped = false;
    for (let i = 0; i < end; i++) { yield* less(a, i + 1, i, o); if (o.r) { yield* swap(a, i, i + 1); swapped = true; } }
    if (!swapped) return;
  }
}

export function* insertion(a) {
  const o = {};
  for (let i = 1; i < a.length; i++) for (let j = i; j > 0; j--) { yield* less(a, j, j - 1, o); if (!o.r) break; yield* swap(a, j, j - 1); }
}

export function* selection(a) {
  const o = {};
  for (let i = 0; i < a.length - 1; i++) {
    let m = i;
    for (let j = i + 1; j < a.length; j++) { yield* less(a, j, m, o); if (o.r) m = j; }
    if (m !== i) yield* swap(a, i, m);
  }
}

export function* shell(a) {
  const o = {}, gaps = [701, 301, 132, 57, 23, 10, 4, 1]; // Ciura (2001) gap sequence
  for (const g of gaps) for (let i = g; i < a.length; i++) for (let j = i; j >= g; j -= g) { yield* less(a, j, j - g, o); if (!o.r) break; yield* swap(a, j, j - g); }
}

export function* merge(a, lo = 0, hi = a.length) {
  if (hi - lo < 2) return;
  const mid = (lo + hi) >> 1, o = {};
  yield* merge(a, lo, mid); yield* merge(a, mid, hi);
  const tmp = a.slice(lo, hi);
  let i = 0, j = mid - lo, k = lo;
  while (i < mid - lo && j < hi - lo) {
    yield { op: 'cmp', i: lo + i, j: lo + j };
    const v = tmp[j] < tmp[i] ? tmp[j++] : tmp[i++];
    a[k] = v; yield { op: 'set', i: k++, v };
  }
  while (i < mid - lo) { a[k] = tmp[i++]; yield { op: 'set', i: k, v: a[k] }; k++; }
  while (j < hi - lo) { a[k] = tmp[j++]; yield { op: 'set', i: k, v: a[k] }; k++; }
}

export function* quick(a, lo = 0, hi = a.length - 1) {
  if (lo >= hi) return;
  const o = {}, mid = (lo + hi) >> 1;
  // median of three into hi: stops sorted input from hitting the n² worst case
  yield* less(a, mid, lo, o); if (o.r) yield* swap(a, mid, lo);
  yield* less(a, hi, lo, o); if (o.r) yield* swap(a, hi, lo);
  yield* less(a, mid, hi, o); if (o.r) yield* swap(a, mid, hi);
  let p = lo;
  for (let i = lo; i < hi; i++) { yield* less(a, i, hi, o); if (o.r) { if (i !== p) yield* swap(a, i, p); p++; } }
  if (p !== hi) yield* swap(a, p, hi);
  yield* quick(a, lo, p - 1); yield* quick(a, p + 1, hi);
}

export function* heap(a) {
  const o = {}, n = a.length;
  function* sift(i, size) {
    for (;;) {
      let m = i; const l = 2 * i + 1, r = l + 1;
      if (l < size) { yield* less(a, m, l, o); if (o.r) m = l; }
      if (r < size) { yield* less(a, m, r, o); if (o.r) m = r; }
      if (m === i) return;
      yield* swap(a, i, m); i = m;
    }
  }
  for (let i = (n >> 1) - 1; i >= 0; i--) yield* sift(i, n);
  for (let end = n - 1; end > 0; end--) { yield* swap(a, 0, end); yield* sift(0, end); }
}

export function* radix(a) {
  // LSD radix, base 4: never compares two items, only reads digits and writes
  const max = Math.max(...a);
  for (let e = 1; Math.floor(max / e) > 0; e *= 4) {
    const buckets = [[], [], [], []];
    for (const v of a) buckets[Math.floor(v / e) % 4].push(v);
    let k = 0;
    for (const b of buckets) for (const v of b) { a[k] = v; yield { op: 'set', i: k++, v }; }
  }
}

export const ALGOS = {
  Bubble: { fn: bubble, big: 'n²' },
  Insertion: { fn: insertion, big: 'n²' },
  Selection: { fn: selection, big: 'n²' },
  Shell: { fn: shell, big: '≈ n^1.3' },
  Merge: { fn: merge, big: 'n log n' },
  Quick: { fn: quick, big: 'n log n' },
  Heap: { fn: heap, big: 'n log n' },
  Radix: { fn: radix, big: 'n · digits' },
};

export function run(fn, input) {
  const a = input.slice(); let cmp = 0, set = 0;
  for (const e of fn(a)) e.op === 'cmp' ? cmp++ : set++;
  return { sorted: a, cmp, set };
}

export function makeInput(kind, n, r) {
  const a = Array.from({ length: n }, (_, i) => i + 1);
  if (kind === 'sorted') return a;
  if (kind === 'reversed') return a.reverse();
  if (kind === 'nearly') { for (let k = 0; k < n / 20; k++) { const i = Math.floor(r() * (n - 1)); [a[i], a[i + 1]] = [a[i + 1], a[i]]; } return a; }
  if (kind === 'few') return a.map(() => 1 + Math.floor(r() * 5) * Math.ceil(n / 5));
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export const isSorted = (a) => a.every((v, i) => i === 0 || a[i - 1] <= v);
