// Music maths for the step sequencer, pure (Web Audio playback lives in the page).
// - Equal temperament: f = 440 · 2^((midi − 69)/12).
// - Scales as semitone patterns; scaleNotes() maps grid rows to MIDI notes so every cell sounds in key.
// - euclid(k, n): Bjorklund's algorithm — spread k hits as evenly as possible over n steps.
//   Toussaint (2005) showed many traditional rhythms are Euclidean (E(3,8) = Cuban tresillo, E(5,8) = cinquillo).
// - swingTime(): delays every second 16th by a fraction of a step.

export const freq = (midi) => 440 * 2 ** ((midi - 69) / 12);

export const SCALES = {
  'Minor pentatonic': [0, 3, 5, 7, 10],
  'Major pentatonic': [0, 2, 4, 7, 9],
  Dorian: [0, 2, 3, 5, 7, 9, 10],
  Major: [0, 2, 4, 5, 7, 9, 11],
  'Harmonic minor': [0, 2, 3, 5, 7, 8, 11],
  Blues: [0, 3, 5, 6, 7, 10],
};

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const noteName = (midi) => NAMES[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);

/** `rows` notes of `scale` starting at `root`, lowest first. */
export function scaleNotes(root, scale, rows) {
  const out = [];
  for (let i = 0; out.length < rows; i++) out.push(root + 12 * Math.floor(i / scale.length) + scale[i % scale.length]);
  return out;
}

export function euclid(k, n, rotate = 0) {
  if (n <= 0) return [];
  k = Math.max(0, Math.min(k, n));
  // Bresenham-style construction yields the same necklace as Bjorklund's recursion.
  const out = Array.from({ length: n }, (_, i) => (((i * k) % n) < k ? 1 : 0));
  const r = ((rotate % n) + n) % n;
  return out.slice(n - r).concat(out.slice(0, n - r));
}

/** Seconds from bar start to `step` at `bpm` with 16th-note steps and swing ∈ [0, 0.5). */
export function swingTime(step, bpm, swing = 0) {
  const s = 60 / bpm / 4;
  return step * s + (step % 2 === 1 ? swing * s : 0);
}

/** Pattern presets: drums as euclid specs, melody as [step, row] pairs. */
export const PRESETS = {
  'Four on the floor': { bpm: 122, drums: { kick: [4, 16, 0], snare: [2, 16, 4], hat: [8, 16, 2], clap: [0, 16, 0] }, melody: [[0, 0], [3, 2], [6, 4], [8, 3], [10, 2], [14, 1]] },
  Tresillo: { bpm: 100, drums: { kick: [3, 8, 0], snare: [2, 16, 4], hat: [5, 8, 0], clap: [0, 16, 0] }, melody: [[0, 4], [3, 3], [6, 2], [8, 0], [11, 2], [14, 3]] },
  'Half-time': { bpm: 84, drums: { kick: [2, 16, 0], snare: [1, 16, 8], hat: [16, 16, 0], clap: [3, 16, 2] }, melody: [[0, 5], [2, 4], [4, 2], [7, 0], [8, 2], [12, 4], [15, 6]] },
};
