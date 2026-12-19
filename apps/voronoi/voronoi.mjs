// Voronoi diagrams and Lloyd relaxation on a pixel raster, pure.
// - label(): each pixel gets its nearest site; a bucket grid keeps this ~9 distance checks per pixel.
// - lloyd(): move every site to the centroid of its cell (Lloyd 1982). Repeating it lowers the CVT energy
//   and drives cells towards hexagons, the shape of honeycomb and of many cell sheets in biology.
// - sides(): neighbour count per cell from label adjacency; cells touching the frame are marked -1.

export function sites(n, w, h, r) { return Array.from({ length: n }, () => [r() * w, r() * h]); }

export function label(S, w, h) {
  const cell = Math.max(4, Math.sqrt((w * h) / Math.max(1, S.length))), gw = Math.ceil(w / cell), gh = Math.ceil(h / cell);
  const grid = Array.from({ length: gw * gh }, () => []);
  S.forEach(([x, y], i) => grid[Math.min(gh - 1, Math.max(0, (y / cell) | 0)) * gw + Math.min(gw - 1, Math.max(0, (x / cell) | 0))].push(i));
  const out = new Int32Array(w * h);
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const cx = (px / cell) | 0, cy = (py / cell) | 0; let best = -1, bd = Infinity;
    for (let ring = 1; best < 0 || ring <= 2; ring++) {
      for (let gy = cy - ring; gy <= cy + ring; gy++) for (let gx = cx - ring; gx <= cx + ring; gx++) {
        if (gx < 0 || gy < 0 || gx >= gw || gy >= gh) continue;
        for (const i of grid[gy * gw + gx]) { const d = (S[i][0] - px - 0.5) ** 2 + (S[i][1] - py - 0.5) ** 2; if (d < bd) { bd = d; best = i; } }
      }
      if (ring > Math.max(gw, gh)) break;
      if (best >= 0 && Math.sqrt(bd) <= (ring) * cell) break;
    }
    out[py * w + px] = best;
  }
  return out;
}

export function centroids(L, n, w, h) {
  const sx = new Float64Array(n), sy = new Float64Array(n), c = new Float64Array(n);
  for (let i = 0; i < L.length; i++) { const k = L[i]; sx[k] += (i % w) + 0.5; sy[k] += ((i / w) | 0) + 0.5; c[k]++; }
  return { pts: Array.from({ length: n }, (_, k) => (c[k] ? [sx[k] / c[k], sy[k] / c[k]] : null)), area: c };
}

export function lloyd(S, w, h, L = label(S, w, h)) {
  const { pts } = centroids(L, S.length, w, h);
  return S.map((s, k) => pts[k] || s);
}

/** Mean squared distance from each pixel to its site: what Lloyd's method minimises. */
export function energy(S, L, w) { let e = 0; for (let i = 0; i < L.length; i++) { const s = S[L[i]]; e += (s[0] - (i % w) - 0.5) ** 2 + (s[1] - ((i / w) | 0) - 0.5) ** 2; } return e / L.length; }

export function sides(L, n, w, h) {
  const nb = Array.from({ length: n }, () => new Set()), edge = new Uint8Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = L[y * w + x];
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge[a] = 1;
    if (x + 1 < w && L[y * w + x + 1] !== a) { nb[a].add(L[y * w + x + 1]); nb[L[y * w + x + 1]].add(a); }
    if (y + 1 < h && L[(y + 1) * w + x] !== a) { nb[a].add(L[(y + 1) * w + x]); nb[L[(y + 1) * w + x]].add(a); }
    if (x + 1 < w && y + 1 < h && L[(y + 1) * w + x + 1] !== a) { nb[a].add(L[(y + 1) * w + x + 1]); nb[L[(y + 1) * w + x + 1]].add(a); }
  }
  return nb.map((s, i) => (edge[i] ? -1 : s.size));
}
