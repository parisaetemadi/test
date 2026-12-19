// Light and the body clock, pure.
// - A light's effect on the circadian system runs through melanopsin (ipRGCs, peak ≈ 490 nm),
//   not through the brightness (lux) the eye perceives. melanopic EDI = lux × melanopic ratio.
// - Spectra are modelled as blackbodies (Planck) at a colour temperature; the ratio is normalised
//   to a 6500 K blackbody, not CIE D65, so absolute values are approximate (~±15%).
// - V(λ): single-Gaussian fit to CIE 1924 photopic. Melanopic: Gaussian at 490 nm, σ 36 nm,
//   a stand-in for the CIE S 026 curve.
// - Recommendations checked against: Brown et al., PLOS Biology 20(3):e3001571 (2022) —
//   daytime ≥ 250 mEDI lux, evening (3 h before bed) ≤ 10, sleep ≤ 1.

export const REC = { day: 250, evening: 10, sleep: 1 };

const planck = (nm, T) => { const x = nm * 1e-9; return 1 / (x ** 5 * (Math.exp(1.4388e-2 / (x * T)) - 1)); };
export const V = (nm) => 1.019 * Math.exp(-285.4 * (nm / 1000 - 0.559) ** 2);
export const MEL = (nm) => Math.exp(-0.5 * ((nm - 490) / 36) ** 2);

function rawRatio(T) {
  let m = 0, v = 0;
  for (let nm = 380; nm <= 780; nm += 2) { const b = planck(nm, T); m += b * MEL(nm); v += b * V(nm); }
  return m / v;
}
const REF = rawRatio(6500);

/** Melanopic EDI per photopic lux for a blackbody at T kelvin (1.0 at 6500 K). */
export const melRatio = (T) => rawRatio(T) / REF;

export const mEDI = (lux, T) => lux * melRatio(T);

/** Normalised spectrum for drawing: [{ nm, b }], peak = 1. */
export function spectrum(T, step = 4) {
  const out = [];
  let max = 0;
  for (let nm = 380; nm <= 780; nm += step) { const b = planck(nm, T); out.push({ nm, b }); if (b > max) max = b; }
  for (const p of out) p.b /= max;
  return out;
}

/** Approximate visible colour of a wavelength (Bruton's piecewise map), as 'rgb(r,g,b)'. */
export function nmToRgb(nm) {
  let r = 0, g = 0, b = 0;
  if (nm < 440) { r = -(nm - 440) / 60; b = 1; }
  else if (nm < 490) { g = (nm - 440) / 50; b = 1; }
  else if (nm < 510) { g = 1; b = -(nm - 510) / 20; }
  else if (nm < 580) { r = (nm - 510) / 70; g = 1; }
  else if (nm < 645) { r = 1; g = -(nm - 645) / 65; }
  else { r = 1; }
  const f = nm < 420 ? 0.3 + (0.7 * (nm - 380)) / 40 : nm > 700 ? 0.3 + (0.7 * (780 - nm)) / 80 : 1;
  const c = (v) => Math.round(255 * Math.max(0, v * f) ** 0.8);
  return `rgb(${c(r)},${c(g)},${c(b)})`;
}

/**
 * A day's light. segments: [{ from, to, lux, cct, label }] in hours (0–24, may wrap past midnight via to < from).
 * Returns 96 quarter-hour samples { h, lux, cct, medi, label }.
 */
export function dayProfile(segments, fallback = { lux: 0, cct: 2700, label: 'dark' }) {
  const out = [];
  for (let q = 0; q < 96; q++) {
    const hr = q / 4;
    let seg = fallback;
    for (const s of segments) {
      const inside = s.from <= s.to ? hr >= s.from && hr < s.to : hr >= s.from || hr < s.to;
      if (inside) seg = s;
    }
    out.push({ h: hr, lux: seg.lux, cct: seg.cct, medi: mEDI(seg.lux, seg.cct), label: seg.label });
  }
  return out;
}

/** Which quarter-hours fall in which recommendation window, given wake and bed times (hours). */
export function windowOf(hr, wake, bed) {
  const inRange = (a, b) => (a <= b ? hr >= a && hr < b : hr >= a || hr < b);
  if (inRange(bed, wake)) return 'sleep';
  if (inRange((bed - 3 + 24) % 24, bed)) return 'evening';
  return 'day';
}

/** Share of each window's time that meets its recommendation. */
export function compliance(profile, wake, bed) {
  const acc = { day: [0, 0], evening: [0, 0], sleep: [0, 0] };
  for (const p of profile) {
    const w = windowOf(p.h, wake, bed);
    const ok = w === 'day' ? p.medi >= REC.day : w === 'evening' ? p.medi <= REC.evening : p.medi <= REC.sleep;
    acc[w][1]++; if (ok) acc[w][0]++;
  }
  const r = {};
  for (const k of Object.keys(acc)) r[k] = acc[k][1] ? acc[k][0] / acc[k][1] : NaN;
  return r;
}
