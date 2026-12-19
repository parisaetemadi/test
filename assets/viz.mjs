// Chart primitives shared by every lab.
// - Pure functions (scales, paths, ticks, formatting) so tests can import them in Node.
// - DOM helpers (svg, tooltip, crosshair) are at the bottom and no-op without a document.
// - Nothing here knows about a specific lab; keep lab maths in apps/<name>/<name>.mjs.

export const NS = 'http://www.w3.org/2000/svg';

export const SERIES = [
  'var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)',
  'var(--series-5)', 'var(--series-6)', 'var(--series-7)', 'var(--series-8)',
];

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;

/** Linear scale from a data domain to a pixel range. */
export function scaleLinear(d0, d1, r0, r1) {
  const span = d1 - d0 || 1;
  const f = (v) => r0 + ((v - d0) / span) * (r1 - r0);
  f.invert = (p) => d0 + ((p - r0) / (r1 - r0 || 1)) * span;
  f.domain = [d0, d1];
  f.range = [r0, r1];
  return f;
}

/** Log10 scale; domain values must be > 0. */
export function scaleLog(d0, d1, r0, r1) {
  const l0 = Math.log10(d0), l1 = Math.log10(d1);
  const f = (v) => r0 + ((Math.log10(v) - l0) / (l1 - l0 || 1)) * (r1 - r0);
  f.invert = (p) => 10 ** (l0 + ((p - r0) / (r1 - r0 || 1)) * (l1 - l0));
  f.domain = [d0, d1];
  f.range = [r0, r1];
  return f;
}

/** "Nice" tick values across [lo, hi], roughly `count` of them. */
export function ticks(lo, hi, count = 5) {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm >= 7.5 ? 10 : norm >= 3.5 ? 5 : norm >= 1.5 ? 2 : 1) * mag;
  const start = Math.ceil(lo / step) * step;
  const out = [];
  for (let v = start; v <= hi + step * 1e-9; v += step) out.push(Math.round(v / step) * step);
  return out;
}

/** Extend [lo, hi] outwards to the nearest nice step, so the axis ends on a round number. */
export function niceDomain(lo, hi, count = 5) {
  if (!(hi > lo)) return [lo - 1, hi + 1];
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm >= 7.5 ? 10 : norm >= 3.5 ? 5 : norm >= 1.5 ? 2 : 1) * mag;
  return [Math.floor(lo / step) * step, Math.ceil(hi / step) * step];
}

/** SVG path for a polyline through [x, y] pixel pairs. Skips non-finite points. */
export function linePath(pts) {
  let d = '', pen = false;
  for (const p of pts) {
    if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) { pen = false; continue; }
    d += (pen ? 'L' : 'M') + r2(p[0]) + ' ' + r2(p[1]);
    pen = true;
  }
  return d;
}

/** Catmull-Rom smoothed path; `t` 0 = straight, 1 = loose. */
export function smoothPath(pts, t = 0.5) {
  const p = pts.filter((q) => q && Number.isFinite(q[0]) && Number.isFinite(q[1]));
  if (p.length < 3) return linePath(p);
  let d = 'M' + r2(p[0][0]) + ' ' + r2(p[0][1]);
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2;
    const c1 = [p1[0] + ((p2[0] - p0[0]) / 6) * t, p1[1] + ((p2[1] - p0[1]) / 6) * t];
    const c2 = [p2[0] - ((p3[0] - p1[0]) / 6) * t, p2[1] - ((p3[1] - p1[1]) / 6) * t];
    d += `C${r2(c1[0])} ${r2(c1[1])} ${r2(c2[0])} ${r2(c2[1])} ${r2(p2[0])} ${r2(p2[1])}`;
  }
  return d;
}

/** Closed area path between a line and a baseline y. */
export function areaPath(pts, baseY) {
  const p = pts.filter((q) => q && Number.isFinite(q[0]) && Number.isFinite(q[1]));
  if (!p.length) return '';
  return linePath(p) + `L${r2(p[p.length - 1][0])} ${r2(baseY)}L${r2(p[0][0])} ${r2(baseY)}Z`;
}

/** Step path (hold the value until the next x) — the right shape for Kaplan-Meier. */
export function stepPath(pts) {
  const p = pts.filter((q) => q && Number.isFinite(q[0]) && Number.isFinite(q[1]));
  if (!p.length) return '';
  let d = 'M' + r2(p[0][0]) + ' ' + r2(p[0][1]);
  for (let i = 1; i < p.length; i++) {
    d += 'H' + r2(p[i][0]) + 'V' + r2(p[i][1]);
  }
  return d;
}

const r2 = (v) => Math.round(v * 100) / 100;

/** Compact number formatting for axes and readouts. */
export function fmt(v, digits = 2) {
  if (!Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a === 0) return '0';
  if (a >= 1e9) return (v / 1e9).toFixed(1) + 'B';
  if (a >= 1e6) return (v / 1e6).toFixed(1) + 'M';
  if (a >= 1e4) return (v / 1e3).toFixed(0) + 'k';
  if (a >= 100 || Number.isInteger(v)) return v.toFixed(0);
  if (a >= 1) return String(Number(v.toFixed(Math.min(digits, 2))));
  if (a >= 0.001) return String(Number(v.toFixed(Math.max(digits, 3))));
  return v.toExponential(1);
}

/** Nudge end-of-line labels apart: items [{y}] get y moved so gaps ≥ minGap, kept inside [lo, hi]. */
export function spreadLabels(items, minGap, lo, hi) {
  const a = items.slice().sort((p, q) => p.y - q.y);
  for (let i = 1; i < a.length; i++) if (a[i].y - a[i - 1].y < minGap) a[i].y = a[i - 1].y + minGap;
  const over = a.length ? a[a.length - 1].y - hi : 0;
  if (over > 0) {
    a[a.length - 1].y = hi;
    for (let i = a.length - 2; i >= 0; i--) if (a[i + 1].y - a[i].y < minGap) a[i].y = a[i + 1].y - minGap;
  }
  if (a.length && a[0].y < lo) a[0].y = lo;
  return a;
}

export const pct = (v, d = 1) => (Number.isFinite(v) ? (v * 100).toFixed(d) + '%' : '—');

// ---------- DOM helpers ----------

export function el(tag, attrs = {}, kids = []) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  for (const c of [].concat(kids)) if (c != null) n.append(c);
  return n;
}

export function h(tag, attrs = {}, kids = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k === 'html') n.innerHTML = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v != null) n.setAttribute(k, v);
  }
  for (const c of [].concat(kids)) if (c != null) n.append(c);
  return n;
}

/** Fresh <svg> sized to its container, with a plot area inset by `pad`. */
export function newChart(width, height, pad = { t: 14, r: 16, b: 30, l: 44 }) {
  const svg = el('svg', {
    class: 'chart', viewBox: `0 0 ${width} ${height}`,
    preserveAspectRatio: 'none', role: 'img',
  });
  svg.style.height = height + 'px';
  const plot = { x0: pad.l, x1: width - pad.r, y0: pad.t, y1: height - pad.b };
  return { svg, plot, width, height };
}

/** Grid + axis ticks. Returns nothing; appends into `svg`. */
export function drawAxes(svg, plot, x, y, opts = {}) {
  const {
    xTicks = ticks(x.domain[0], x.domain[1], 6),
    yTicks = ticks(y.domain[0], y.domain[1], 5),
    xFmt = (v) => fmt(v), yFmt = (v) => fmt(v),
    xTitle, yTitle, gridX = false,
  } = opts;
  for (const t of yTicks) {
    const py = y(t);
    if (py < plot.y0 - 1 || py > plot.y1 + 1) continue;
    svg.append(el('line', { class: 'grid-line', x1: plot.x0, x2: plot.x1, y1: r2(py), y2: r2(py) }));
    svg.append(el('text', { class: 'tick', x: plot.x0 - 7, y: r2(py + 3.5), 'text-anchor': 'end' }, String(yFmt(t))));
  }
  for (const t of xTicks) {
    const px = x(t);
    if (px < plot.x0 - 1 || px > plot.x1 + 1) continue;
    if (gridX) svg.append(el('line', { class: 'grid-line', y1: plot.y0, y2: plot.y1, x1: r2(px), x2: r2(px) }));
    svg.append(el('text', { class: 'tick', x: r2(px), y: plot.y1 + 15, 'text-anchor': 'middle' }, String(xFmt(t))));
  }
  svg.append(el('line', { class: 'axis-line', x1: plot.x0, x2: plot.x1, y1: plot.y1, y2: plot.y1 }));
  if (xTitle) svg.append(el('text', { class: 'axis-title', x: (plot.x0 + plot.x1) / 2, y: plot.y1 + 28, 'text-anchor': 'middle' }, xTitle));
  if (yTitle) {
    svg.append(el('text', {
      class: 'axis-title', x: 0, y: 0, 'text-anchor': 'middle',
      transform: `translate(11 ${(plot.y0 + plot.y1) / 2}) rotate(-90)`,
    }, yTitle));
  }
}

let tipNode = null;
/** One shared tooltip element per page. */
export function tooltip() {
  if (!tipNode) {
    tipNode = h('div', { class: 'tooltip' });
    document.body.append(tipNode);
  }
  return {
    show(cx, cy, title, rows) {
      tipNode.innerHTML = '';
      if (title) tipNode.append(h('div', { class: 't-title', text: title }));
      for (const r of rows) {
        tipNode.append(h('div', { class: 't-row' }, [
          h('span', {}, [r.color ? h('i', { style: `background:${r.color}` }) : null, h('span', { text: r.label })]),
          h('b', { text: r.value }),
        ]));
      }
      tipNode.style.left = cx + 'px';
      tipNode.style.top = cy + 'px';
      tipNode.classList.add('on');
    },
    hide() { tipNode.classList.remove('on'); },
  };
}

/** Crosshair + nearest-index hover on a line chart. `onIdx(i|null, evt)`. */
export function hoverIndex(svg, plot, x, n, onIdx) {
  const line = el('line', { class: 'axis-line', y1: plot.y0, y2: plot.y1, x1: -99, x2: -99, opacity: 0 });
  svg.append(line);
  const rect = el('rect', {
    x: plot.x0, y: plot.y0, width: Math.max(1, plot.x1 - plot.x0), height: Math.max(1, plot.y1 - plot.y0),
    fill: 'transparent', style: 'cursor:crosshair',
  });
  svg.append(rect);
  const move = (ev) => {
    const box = svg.getBoundingClientRect();
    const px = ((ev.clientX - box.left) / box.width) * svg.viewBox.baseVal.width;
    const v = x.invert(px);
    const i = clamp(Math.round(((v - x.domain[0]) / ((x.domain[1] - x.domain[0]) || 1)) * (n - 1)), 0, n - 1);
    const lx = r2(x(lerp(x.domain[0], x.domain[1], n > 1 ? i / (n - 1) : 0)));
    line.setAttribute('x1', lx); line.setAttribute('x2', lx); line.setAttribute('opacity', 0.55);
    onIdx(i, ev);
  };
  rect.addEventListener('pointermove', move);
  rect.addEventListener('pointerleave', () => { line.setAttribute('opacity', 0); onIdx(null); });
  return rect;
}

/** Render a plain-HTML table view under a chart (the accessibility fallback). */
export function tableView(container, headers, rows, label = 'Table view') {
  const d = h('details', { class: 'table-view' }, [
    h('summary', { text: label }),
    h('div', { class: 'scroll' }, [
      h('table', { class: 'data' }, [
        h('thead', {}, [h('tr', {}, headers.map((t) => h('th', { text: t })))]),
        h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c) => h('td', { text: String(c) }))))),
      ]),
    ]),
  ]);
  container.append(d);
  return d;
}

/** Observe width changes and re-run `draw(width)`, throttled to animation frames. */
export function onResize(node, draw) {
  let raf = 0, last = -1;
  const run = () => {
    raf = 0;
    const w = Math.round(node.clientWidth);
    if (w > 0 && w !== last) { last = w; draw(w); }
  };
  const ro = new ResizeObserver(() => { if (!raf) raf = requestAnimationFrame(run); });
  ro.observe(node);
  // First draw waits a frame so callers can finish declaring what draw() uses.
  raf = requestAnimationFrame(run);
  return () => ro.disconnect();
}
