// Grid pathfinding, pure. Generators yield after each node expansion so the page can animate the search.
// - Grid: Uint8Array, 0 = open, 1 = wall, 2 = mud (cost 5). 4-connected moves.
// - bfs (unweighted), dijkstra (uniform-cost), astar (Manhattan heuristic, admissible), greedy (heuristic only, not optimal).
// - maze(): recursive-backtracker perfect maze, then `loops` random walls knocked out so several routes exist.
import { rng } from '../../assets/rand.mjs';

export const COST = [1, Infinity, 5];

class Heap {
  constructor() { this.a = []; }
  push(x, k) { const a = this.a; a.push([k, x]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a, top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top[1]; }
  get size() { return this.a.length; }
}

function neighbours(w, h, i) {
  const x = i % w, y = (i / w) | 0, out = [];
  if (x > 0) out.push(i - 1); if (x < w - 1) out.push(i + 1);
  if (y > 0) out.push(i - w); if (y < h - 1) out.push(i + w);
  return out;
}

const manhattan = (w, a, b) => Math.abs((a % w) - (b % w)) + Math.abs(((a / w) | 0) - ((b / w) | 0));

/** Generic best-first search. mode: 'bfs' | 'dijkstra' | 'astar' | 'greedy'. Yields { visited, frontier, done, path, cost }. */
export function* search(grid, w, h, start, goal, mode) {
  const n = w * h, dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), closed = new Uint8Array(n);
  const order = [];
  dist[start] = 0;
  const heur = (i) => manhattan(w, i, goal);
  const key = (i) => (mode === 'astar' ? dist[i] + heur(i) : mode === 'greedy' ? heur(i) : dist[i]);
  const queue = mode === 'bfs' ? [start] : new Heap();
  if (mode !== 'bfs') queue.push(start, key(start));
  let qi = 0;
  const pending = () => (mode === 'bfs' ? qi < queue.length : queue.size > 0);
  while (pending()) {
    const cur = mode === 'bfs' ? queue[qi++] : queue.pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    order.push(cur);
    if (cur === goal) break;
    for (const nb of neighbours(w, h, cur)) {
      const c = COST[grid[nb]];
      if (c === Infinity || closed[nb]) continue;
      const nd = dist[cur] + (mode === 'bfs' ? 1 : c);
      if (mode === 'bfs') {
        if (dist[nb] === Infinity) { dist[nb] = nd; prev[nb] = cur; queue.push(nb); }
      } else if (nd < dist[nb]) {
        dist[nb] = nd; prev[nb] = cur; queue.push(nb, key(nb));
      }
    }
    yield { visited: order.length, last: cur, done: false };
  }
  const path = [];
  if (closed[goal]) for (let i = goal; i !== -1; i = prev[i]) path.unshift(i);
  const cost = path.slice(1).reduce((s, i) => s + COST[grid[i]], 0);
  yield { visited: order.length, done: true, path, cost, order };
}

/** Run a search to completion (for tests and stats). */
export function run(grid, w, h, s, g, mode) {
  let r;
  for (r of search(grid, w, h, s, g, mode));
  return r;
}

export function maze(w, h, seed = 1, loops = 0.08) {
  const r = rng(seed), g = new Uint8Array(w * h).fill(1);
  const stack = [1 + w];
  g[1 + w] = 0;
  while (stack.length) {
    const c = stack.at(-1), x = c % w, y = (c / w) | 0;
    const opts = [[2, 0], [-2, 0], [0, 2], [0, -2]].filter(([dx, dy]) => x + dx > 0 && x + dx < w - 1 && y + dy > 0 && y + dy < h - 1 && g[c + dx + dy * w] === 1);
    if (!opts.length) { stack.pop(); continue; }
    const [dx, dy] = opts[Math.floor(r() * opts.length)];
    g[c + dx / 2 + (dy / 2) * w] = 0;
    g[c + dx + dy * w] = 0;
    stack.push(c + dx + dy * w);
  }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = x + y * w;
    if (g[i] === 1 && r() < loops && ((g[i - 1] === 0 && g[i + 1] === 0) || (g[i - w] === 0 && g[i + w] === 0))) g[i] = 0;
  }
  return g;
}

export function addMud(g, w, h, seed = 2, blobs = 6) {
  const r = rng(seed);
  for (let b = 0; b < blobs; b++) {
    const cx = r() * w, cy = r() * h, rad = 2 + r() * Math.min(w, h) * 0.12;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[x + y * w] === 0 && Math.hypot(x - cx, y - cy) < rad) g[x + y * w] = 2;
  }
  return g;
}

export const MODES = [
  { id: 'bfs', name: 'Breadth-first', note: 'Spreads evenly in all directions. Shortest in steps, ignores mud.' },
  { id: 'dijkstra', name: 'Dijkstra', note: 'Expands cheapest-so-far first. Always finds the cheapest route.' },
  { id: 'astar', name: 'A*', note: 'Dijkstra plus a guess of distance left. Same answer, far less work.' },
  { id: 'greedy', name: 'Greedy best-first', note: 'Chases the goal only. Fast, but can take a bad route.' },
];
