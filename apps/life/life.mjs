// Life-like cellular automata, pure.
// - Grid is a torus (edges wrap). Rules in B/S notation: born with these neighbour counts / survive with these.
// - age[] counts generations a cell has been alive, for colouring.
// - Patterns are standard ones catalogued on LifeWiki (conwaylife.com/wiki), as [row, col] cells.

export function parseRule(str) {
  const m = /^B(\d*)\/S(\d*)$/i.exec(str.trim());
  if (!m) throw new Error('rule must look like B3/S23');
  const set = (d) => { const a = new Uint8Array(9); for (const c of d) a[+c] = 1; return a; };
  return { born: set(m[1]), survive: set(m[2]) };
}

export function create(w, h) { return { w, h, cells: new Uint8Array(w * h), age: new Uint16Array(w * h), gen: 0 }; }

export function step(G, rule) {
  const { w, h, cells, age } = G, next = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const up = ((y + h - 1) % h) * w, mid = y * w, dn = ((y + 1) % h) * w;
    for (let x = 0; x < w; x++) {
      const l = (x + w - 1) % w, r = (x + 1) % w;
      const n = cells[up + l] + cells[up + x] + cells[up + r] + cells[mid + l] + cells[mid + r] + cells[dn + l] + cells[dn + x] + cells[dn + r];
      next[mid + x] = cells[mid + x] ? rule.survive[n] : rule.born[n];
    }
  }
  for (let i = 0; i < next.length; i++) age[i] = next[i] ? Math.min(65535, age[i] + 1) : 0;
  G.cells = next; G.gen++;
  return G;
}

export const population = (G) => G.cells.reduce((a, b) => a + b, 0);

export function stamp(G, cells, x0, y0) {
  for (const [r, c] of cells) { const i = ((y0 + r + G.h) % G.h) * G.w + ((x0 + c + G.w) % G.w); G.cells[i] = 1; G.age[i] = 1; }
  return G;
}

export function randomFill(G, p, r) { for (let i = 0; i < G.cells.length; i++) { G.cells[i] = r() < p ? 1 : 0; G.age[i] = G.cells[i]; } return G; }

/** Smallest period ≤ maxP after which the grid repeats exactly, or 0. */
export function period(G, rule, maxP = 50) {
  const start = G.cells.join('');
  const H = { ...G, cells: G.cells.slice(), age: G.age.slice() };
  for (let p = 1; p <= maxP; p++) { step(H, rule); if (H.cells.join('') === start) return p; }
  return 0;
}

const pulsar = [];
for (const r of [0, 5, 7, 12]) for (const c of [2, 3, 4, 8, 9, 10]) pulsar.push([r, c], [c, r]);

export const PATTERNS = {
  Glider: [[0, 1], [1, 2], [2, 0], [2, 1], [2, 2]],
  'Glider gun': [[5, 1], [5, 2], [6, 1], [6, 2], [5, 11], [6, 11], [7, 11], [4, 12], [8, 12], [3, 13], [9, 13], [3, 14], [9, 14], [6, 15], [4, 16], [8, 16], [5, 17], [6, 17], [7, 17], [6, 18], [3, 21], [4, 21], [5, 21], [3, 22], [4, 22], [5, 22], [2, 23], [6, 23], [1, 25], [2, 25], [6, 25], [7, 25], [3, 35], [4, 35], [3, 36], [4, 36]],
  Pulsar: pulsar,
  'R-pentomino': [[0, 1], [0, 2], [1, 0], [1, 1], [2, 1]],
  Acorn: [[0, 1], [1, 3], [2, 0], [2, 1], [2, 4], [2, 5], [2, 6]],
  Eater: [[0, 0], [0, 1], [1, 0], [1, 2], [2, 2], [3, 2], [3, 3]],
  'Spaceship': [[0, 1], [0, 4], [1, 0], [2, 0], [2, 4], [3, 0], [3, 1], [3, 2], [3, 3]],
};

export const RULES = {
  'Life': 'B3/S23',
  'HighLife': 'B36/S23',
  'Day & Night': 'B3678/S34678',
  'Seeds': 'B2/S',
  'Maze': 'B3/S12345',
};
