// Page chrome and controls shared by every lab.
// - mountChrome(): sticky top bar with a link home and a theme toggle (choice kept in localStorage).
// - slider(): labelled range input bound to a readout; returns a getter.
// - stats(): a row of stat tiles you can update by key.
// - rng is re-exported from rand.mjs for convenience.
// - Theme defaults to dark; the toggle writes data-theme on <html>.

import { h } from './viz.mjs';
export { rng } from './rand.mjs';

const THEME_KEY = 'lab-theme';

export function applyTheme() {
  let t = null;
  try { t = localStorage.getItem(THEME_KEY); } catch { /* private mode */ }
  if (t === 'light') document.documentElement.dataset.theme = 'light';
}

export function mountChrome(title, home = '../../') {
  applyTheme();
  const btn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Toggle light and dark' });
  const paint = () => {
    const light = document.documentElement.dataset.theme === 'light';
    btn.textContent = light ? '☾ Dark' : '☀ Light';
  };
  btn.addEventListener('click', () => {
    const light = document.documentElement.dataset.theme === 'light';
    if (light) delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = 'light';
    try { localStorage.setItem(THEME_KEY, light ? 'dark' : 'light'); } catch { /* ignore */ }
    paint();
    window.dispatchEvent(new Event('themechange'));
  });
  paint();
  const bar = h('nav', { class: 'topbar' }, [
    h('a', { class: 'brand', href: home }, [h('span', { class: 'dot' }), 'Lab']),
    title ? h('span', { class: 'sep', text: '/' }) : null,
    title ? h('span', { class: 'here', text: title }) : null,
    h('span', { class: 'spacer' }),
    btn,
  ]);
  document.body.prepend(bar);
  return bar;
}

/** Labelled slider. `fmt` renders the readout. Calls `onInput(value)` on change. */
export function slider(parent, { label, min, max, step = 1, value, fmt = (v) => v, sub, onInput }) {
  const val = h('span', { class: 'val' });
  const input = h('input', { type: 'range', min, max, step, value });
  input.setAttribute('aria-label', label);
  const paint = () => { val.textContent = fmt(+input.value); };
  input.addEventListener('input', () => { paint(); onInput && onInput(+input.value); });
  paint();
  const box = h('div', { class: 'ctrl' }, [
    h('label', {}, [h('span', { text: label }), val]),
    input,
    sub ? h('div', { class: 'sub', text: sub }) : null,
  ]);
  parent.append(box);
  const api = () => +input.value;
  api.set = (v) => { input.value = v; paint(); };
  api.input = input;
  return api;
}

/** Segmented button group. Returns a getter for the pressed value. */
export function segmented(parent, options, value, onChange) {
  const wrap = h('div', { class: 'seg', role: 'group' });
  let cur = value;
  const btns = options.map(([v, text]) => {
    const b = h('button', { type: 'button', text, 'aria-pressed': String(v === cur) });
    b.addEventListener('click', () => {
      cur = v;
      btns.forEach((x, i) => x.setAttribute('aria-pressed', String(options[i][0] === cur)));
      onChange && onChange(cur);
    });
    wrap.append(b);
    return b;
  });
  parent.append(wrap);
  const api = () => cur;
  api.node = wrap;
  return api;
}

/** Stat tiles. `defs` = [{ key, label, unit? }]. Returns set(key, text). */
export function stats(parent, defs) {
  const grid = h('div', { class: 'stats' });
  const cells = {};
  for (const d of defs) {
    const v = h('span', { text: '—' });
    const tile = h('div', { class: 'stat' }, [
      h('div', { class: 'k', text: d.label }),
      h('div', { class: 'v' }, [v, d.unit ? h('span', { class: 'u', text: d.unit }) : null]),
    ]);
    cells[d.key] = { v, tile };
    grid.append(tile);
  }
  parent.append(grid);
  return {
    set(key, text, color) {
      const c = cells[key];
      if (!c) return;
      c.v.textContent = text;
      c.v.style.color = color || '';
    },
  };
}

/** Read a CSS custom property's resolved value, for drawing on <canvas>. */
export function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Device-pixel-ratio aware canvas sizing. Returns the 2D context scaled to CSS px. */
export function fitCanvas(canvas, cssW, cssH) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  canvas.style.height = cssH + 'px';
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}
