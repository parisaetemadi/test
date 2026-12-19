// Patchbay maths, pure: module catalogue, patch-graph rules, and the DSP formulas each module draws.
// - Filters: RBJ "Audio EQ Cookbook" biquads, the same formulas the W3C Web Audio spec uses for BiquadFilterNode
//   (lowpass/highpass Q is in dB there). biquadResponse() lets the page draw the exact curve it hears.
// - Envelope: linear attack, then exponential approach (setTargetAtTime) to sustain and to zero; adsrValue() is that curve.
// - Oscillators: Fourier series amplitudes of the classic waves, for the harmonic bars.
// - Graph: cables are typed (audio, cv, gate). Web Audio only allows a feedback loop through a delay, so a cycle of
//   audio cables without a Delay module is refused.

export const SR = 48000;
export const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
export const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const noteName = (m) => NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
export const SCALES = { minor: [0, 2, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11], pentatonic: [0, 3, 5, 7, 10], chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };
export const quantise = (semi, scale = 'minor') => { const s = SCALES[scale], o = Math.floor(semi / 12), r = ((semi % 12) + 12) % 12; let best = s[0]; for (const v of s) if (Math.abs(v - r) < Math.abs(best - r)) best = v; return o * 12 + best; };

// ---------- module catalogue ----------
// jack: [id, kind, dir, label]; kind audio | cv | gate. param: [id, label, min, max, default, scale, unit]
export const MODULES = {
  VCO: { label: 'Oscillator', w: 2, jacks: [['pitch', 'cv', 'in', 'pitch'], ['fm', 'audio', 'in', 'FM'], ['out', 'audio', 'out', 'out']],
    params: [['wave', 'Wave', 0, 3, 2, 'enum', ['sine', 'triangle', 'sawtooth', 'square']], ['tune', 'Tune', -24, 24, 0, 'lin', 'st'], ['fine', 'Fine', -50, 50, 0, 'lin', 'ct'], ['fmAmt', 'FM depth', 0, 2000, 0, 'sq', 'Hz']] },
  LFO: { label: 'LFO', w: 2, jacks: [['out', 'cv', 'out', 'out']], params: [['wave', 'Wave', 0, 3, 0, 'enum', ['sine', 'triangle', 'sawtooth', 'square']], ['rate', 'Rate', 0.05, 20, 2, 'log', 'Hz'], ['depth', 'Depth', 0, 1, 0.5, 'lin', '']] },
  NOISE: { label: 'Noise', w: 1, jacks: [['out', 'audio', 'out', 'out']], params: [['level', 'Level', 0, 1, 0.5, 'lin', '']] },
  VCF: { label: 'Filter', w: 2, jacks: [['in', 'audio', 'in', 'in'], ['cut', 'cv', 'in', 'cutoff'], ['out', 'audio', 'out', 'out']],
    params: [['type', 'Type', 0, 2, 0, 'enum', ['lowpass', 'bandpass', 'highpass']], ['cutoff', 'Cutoff', 40, 16000, 1200, 'log', 'Hz'], ['res', 'Resonance', -3, 24, 6, 'lin', 'dB'], ['env', 'Mod depth', 0, 6, 3, 'lin', 'oct']] },
  ADSR: { label: 'Envelope', w: 2, jacks: [['gate', 'gate', 'in', 'gate'], ['out', 'cv', 'out', 'out']],
    params: [['a', 'Attack', 0.001, 2, 0.01, 'log', 's'], ['d', 'Decay', 0.01, 2, 0.25, 'log', 's'], ['s', 'Sustain', 0, 1, 0.3, 'lin', ''], ['r', 'Release', 0.01, 4, 0.4, 'log', 's']] },
  VCA: { label: 'Amp', w: 1, jacks: [['in', 'audio', 'in', 'in'], ['cv', 'cv', 'in', 'level'], ['out', 'audio', 'out', 'out']], params: [['gain', 'Gain', 0, 1, 0, 'lin', '']] },
  SEQ: { label: 'Sequencer', w: 4, jacks: [['pitch', 'cv', 'out', 'pitch'], ['gate', 'gate', 'out', 'gate']],
    params: [['bpm', 'Tempo', 40, 200, 118, 'lin', 'bpm'], ['len', 'Gate', 0.05, 0.95, 0.5, 'lin', ''], ['steps', 'Steps', 1, 16, 8, 'int', '']] },
  KEYS: { label: 'Keyboard', w: 3, jacks: [['pitch', 'cv', 'out', 'pitch'], ['gate', 'gate', 'out', 'gate']], params: [['oct', 'Octave', -2, 2, 0, 'int', '']] },
  DELAY: { label: 'Delay', w: 2, jacks: [['in', 'audio', 'in', 'in'], ['out', 'audio', 'out', 'out']],
    params: [['time', 'Time', 0.02, 1.5, 0.33, 'log', 's'], ['fb', 'Feedback', 0, 0.92, 0.4, 'lin', ''], ['mix', 'Mix', 0, 1, 0.3, 'lin', '']] },
  MIX: { label: 'Mixer', w: 2, jacks: [['in1', 'audio', 'in', '1'], ['in2', 'audio', 'in', '2'], ['in3', 'audio', 'in', '3'], ['out', 'audio', 'out', 'out']],
    params: [['g1', 'Level 1', 0, 1, 0.8, 'lin', ''], ['g2', 'Level 2', 0, 1, 0.8, 'lin', ''], ['g3', 'Level 3', 0, 1, 0.8, 'lin', '']] },
  OUT: { label: 'Output', w: 2, jacks: [['in', 'audio', 'in', 'in']], params: [['vol', 'Volume', 0, 1, 0.5, 'lin', '']] },
};

export const jack = (type, id) => MODULES[type].jacks.find((j) => j[0] === id);
export const defaults = (type) => Object.fromEntries(MODULES[type].params.map((p) => [p[0], p[4]]));

/** Knob position 0..1 ↔ value, honouring log / sq / int / enum scales. */
export function toValue(p, u) {
  const [, , lo, hi, , scale] = p, x = Math.min(1, Math.max(0, u));
  if (scale === 'log') return lo * (hi / lo) ** x;
  if (scale === 'sq') return lo + (hi - lo) * x * x; // fine control near zero, for ranges that start at 0
  if (scale === 'int' || scale === 'enum') return Math.round(lo + x * (hi - lo));
  return lo + x * (hi - lo);
}
export function toUnit(p, v) {
  const [, , lo, hi, , scale] = p;
  if (scale === 'log') return Math.log(v / lo) / Math.log(hi / lo);
  if (scale === 'sq') return Math.sqrt((v - lo) / (hi - lo));
  return (v - lo) / (hi - lo || 1);
}

// ---------- patch graph ----------
/** Can a cable run from (module a, jack ja) to (module b, jack jb)? Returns null if fine, else the reason. */
export function canConnect(patch, a, ja, b, jb) {
  const A = patch.modules.find((m) => m.id === a), B = patch.modules.find((m) => m.id === b);
  if (!A || !B) return 'missing module';
  const x = jack(A.type, ja), y = jack(B.type, jb);
  if (!x || !y) return 'missing jack';
  if (x[2] !== 'out' || y[2] !== 'in') return 'cables go from an output to an input';
  if ((x[1] === 'gate') !== (y[1] === 'gate')) return 'gates only connect to gates';
  if (patch.cables.some((c) => c.to === b && c.tj === jb && c.from === a && c.fj === ja)) return 'already connected';
  if (x[1] === 'audio' && wouldLoopWithoutDelay(patch, a, b)) return 'a feedback loop needs a Delay in it';
  return null;
}

function wouldLoopWithoutDelay(patch, from, to) {
  // adding from→to closes a loop if `from` is reachable from `to` along audio cables; legal only through a DELAY
  const type = (id) => patch.modules.find((m) => m.id === id).type;
  const seen = new Set(), stack = [[to, type(to) === 'DELAY']];
  while (stack.length) {
    const [n, viaDelay] = stack.pop();
    if (n === from) { if (!viaDelay && type(from) !== 'DELAY') return true; continue; }
    const key = n + ':' + viaDelay; if (seen.has(key)) continue; seen.add(key);
    for (const c of patch.cables) if (c.from === n && jack(type(n), c.fj)[1] === 'audio') stack.push([c.to, viaDelay || type(c.to) === 'DELAY']);
  }
  return false;
}

export function connect(patch, a, ja, b, jb) {
  const why = canConnect(patch, a, ja, b, jb);
  if (why) return why;
  patch.cables.push({ from: a, fj: ja, to: b, tj: jb });
  return null;
}

export function addModule(patch, type, x, y) {
  const id = (patch.next = (patch.next || 0) + 1);
  patch.modules.push({ id, type, x, y, p: defaults(type), steps: type === 'SEQ' ? [0, 3, 7, 10, 12, 10, 7, 3, 0, 0, 0, 0, 0, 0, 0, 0].map((n) => ({ n, on: true })) : undefined });
  return id;
}
export function removeModule(patch, id) { patch.modules = patch.modules.filter((m) => m.id !== id); patch.cables = patch.cables.filter((c) => c.from !== id && c.to !== id); }

// ---------- DSP formulas ----------
/** RBJ biquad coefficients, normalised (a0 = 1). gainDb unused for these types; Q in dB for low/highpass as in Web Audio. */
export function biquad(type, f0, Qparam, fs = SR) {
  const w0 = (2 * Math.PI * f0) / fs, cw = Math.cos(w0), sw = Math.sin(w0);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lowpass' || type === 'highpass') {
    const Q = 10 ** (Qparam / 20), alpha = sw / (2 * Q);
    a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha;
    if (type === 'lowpass') { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = (1 - cw) / 2; } else { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = (1 + cw) / 2; }
  } else {
    const Q = Math.max(1e-4, Qparam), alpha = sw / (2 * Q);
    a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha; b0 = alpha; b1 = 0; b2 = -alpha;
  }
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}

/** |H(f)| for each frequency. */
export function biquadResponse(c, freqs, fs = SR) {
  return freqs.map((f) => {
    const w = (2 * Math.PI * f) / fs, cr = Math.cos(w), ci = -Math.sin(w), c2r = Math.cos(2 * w), c2i = -Math.sin(2 * w);
    const nr = c.b0 + c.b1 * cr + c.b2 * c2r, ni = c.b1 * ci + c.b2 * c2i, dr = 1 + c.a1 * cr + c.a2 * c2r, di = c.a1 * ci + c.a2 * c2i;
    return Math.sqrt((nr * nr + ni * ni) / (dr * dr + di * di));
  });
}

/** Run the biquad over a signal (Direct Form I) — used to check the response numerically. */
export function biquadRun(c, x) {
  const y = new Float64Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let n = 0; n < x.length; n++) { const v = c.b0 * x[n] + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2; x2 = x1; x1 = x[n]; y2 = y1; y1 = v; y[n] = v; }
  return y;
}

/** Envelope level at time t after gate-on, for a gate held `hold` seconds. Matches how the page schedules AudioParams. */
export function adsrValue({ a, d, s, r }, hold, t) {
  const tau = (x) => x / 4; // setTargetAtTime reaches ~98% after 4 time constants
  const on = (u) => (u < a ? u / a : s + (1 - s) * Math.exp(-(u - a) / tau(d)));
  if (t < 0) return 0;
  if (t <= hold) return on(t);
  const lv = on(hold);
  return lv * Math.exp(-(t - hold) / tau(r));
}

/** Fourier amplitudes |c_k| for k = 1..n of the unit waves Web Audio plays. */
export function harmonics(wave, n = 16) {
  return Array.from({ length: n }, (_, i) => {
    const k = i + 1;
    if (wave === 'sine') return k === 1 ? 1 : 0;
    if (wave === 'sawtooth') return 2 / (Math.PI * k);
    if (wave === 'square') return k % 2 ? 4 / (Math.PI * k) : 0;
    return k % 2 ? 8 / (Math.PI * Math.PI * k * k) : 0;
  });
}
export function waveSample(wave, ph) {
  const x = ph - Math.floor(ph);
  if (wave === 'sine') return Math.sin(2 * Math.PI * x);
  if (wave === 'sawtooth') return x < 0.5 ? 2 * x : 2 * x - 2;
  if (wave === 'square') return x < 0.5 ? 1 : -1;
  return x < 0.25 ? 4 * x : x < 0.75 ? 2 - 4 * x : 4 * x - 4;
}

/** In-place radix-2 FFT; returns magnitudes of the first n/2 bins (scaled so a unit sine reads 1). */
export function spectrum(signal) {
  const n = signal.length, re = Float64Array.from(signal), im = new Float64Array(n);
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
      const wr = Math.cos(ang * k), wi = Math.sin(ang * k), ur = re[i + k], ui = im[i + k];
      const vr = re[i + k + len / 2] * wr - im[i + k + len / 2] * wi, vi = re[i + k + len / 2] * wi + im[i + k + len / 2] * wr;
      re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
    }
  }
  return Array.from({ length: n / 2 }, (_, k) => (2 * Math.hypot(re[k], im[k])) / n);
}

// ---------- presets ----------
// Each preset is a list of modules (type, x, y, params) and cables by module index.
const P = (mods, cables) => ({ mods, cables });
export const PRESETS = {
  'Acid bass': P([['SEQ', 0, 0, { bpm: 124, len: 0.45 }], ['VCO', 4, 0, { wave: 2, tune: -24 }], ['ADSR', 0, 1, { a: 0.003, d: 0.18, s: 0.1, r: 0.12 }], ['VCF', 2, 1, { cutoff: 380, res: 16, env: 4 }], ['VCA', 4, 1, {}], ['DELAY', 5, 1, { time: 0.36, fb: 0.35, mix: 0.25 }], ['OUT', 6, 0, { vol: 0.45 }]],
    [[0, 'pitch', 1, 'pitch'], [0, 'gate', 2, 'gate'], [1, 'out', 3, 'in'], [2, 'out', 3, 'cut'], [3, 'out', 4, 'in'], [2, 'out', 4, 'cv'], [4, 'out', 5, 'in'], [5, 'out', 6, 'in']]),
  'Wobble': P([['KEYS', 0, 0, { oct: -1 }], ['VCO', 3, 0, { wave: 3, tune: -12 }], ['LFO', 5, 0, { rate: 3, depth: 0.9 }], ['VCF', 0, 1, { cutoff: 500, res: 12, env: 3 }], ['ADSR', 2, 1, { a: 0.01, d: 0.2, s: 0.9, r: 0.3 }], ['VCA', 4, 1, {}], ['OUT', 5, 1, { vol: 0.4 }]],
    [[0, 'pitch', 1, 'pitch'], [0, 'gate', 4, 'gate'], [1, 'out', 3, 'in'], [2, 'out', 3, 'cut'], [3, 'out', 5, 'in'], [4, 'out', 5, 'cv'], [5, 'out', 6, 'in']]),
  'Space pluck': P([['SEQ', 0, 0, { bpm: 96, len: 0.2, steps: 8 }], ['VCO', 4, 0, { wave: 1, tune: 12 }], ['ADSR', 0, 1, { a: 0.002, d: 0.3, s: 0, r: 0.6 }], ['VCF', 2, 1, { cutoff: 900, res: 4, env: 3 }], ['VCA', 4, 1, {}], ['DELAY', 5, 1, { time: 0.42, fb: 0.6, mix: 0.45 }], ['OUT', 6, 0, { vol: 0.5 }]],
    [[0, 'pitch', 1, 'pitch'], [0, 'gate', 2, 'gate'], [1, 'out', 3, 'in'], [2, 'out', 3, 'cut'], [3, 'out', 4, 'in'], [2, 'out', 4, 'cv'], [4, 'out', 5, 'in'], [5, 'out', 6, 'in']]),
  'FM bells': P([['KEYS', 0, 0, { oct: 1 }], ['VCO', 3, 0, { wave: 0, tune: 7, fmAmt: 0 }], ['VCO', 5, 0, { wave: 0, fmAmt: 600 }], ['ADSR', 0, 1, { a: 0.002, d: 1.2, s: 0, r: 1.5 }], ['VCA', 2, 1, {}], ['DELAY', 3, 1, { time: 0.5, fb: 0.45, mix: 0.35 }], ['OUT', 5, 1, { vol: 0.45 }]],
    [[0, 'pitch', 1, 'pitch'], [0, 'pitch', 2, 'pitch'], [0, 'gate', 3, 'gate'], [1, 'out', 2, 'fm'], [2, 'out', 4, 'in'], [3, 'out', 4, 'cv'], [4, 'out', 5, 'in'], [5, 'out', 6, 'in']]),
  'Ocean': P([['NOISE', 0, 0, { level: 0.8 }], ['LFO', 1, 0, { rate: 0.12, depth: 1, wave: 0 }], ['VCF', 3, 0, { cutoff: 700, res: 2, env: 3, type: 0 }], ['DELAY', 5, 0, { time: 0.8, fb: 0.5, mix: 0.3 }], ['OUT', 0, 1, { vol: 0.35 }]],
    [[0, 'out', 2, 'in'], [1, 'out', 2, 'cut'], [2, 'out', 3, 'in'], [3, 'out', 4, 'in']]),
};

export function buildPreset(name) {
  const pr = PRESETS[name], patch = { modules: [], cables: [], next: 0 };
  const ids = pr.mods.map(([type, x, y, p]) => { const id = addModule(patch, type, x, y); Object.assign(patch.modules.at(-1).p, p); return id; });
  for (const [a, ja, b, jb] of pr.cables) { const why = connect(patch, ids[a], ja, ids[b], jb); if (why) throw new Error(`${name}: ${why}`); }
  return patch;
}
