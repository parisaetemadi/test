// DNA sequence tools, pure.
// - clean(): keeps A/C/G/T/N from any paste (FASTA headers, spaces, numbers, lowercase).
// - translate(): standard genetic code (NCBI table 1); '*' = stop, 'X' = ambiguous codon.
// - orfs(): ATG→stop open reading frames on all six frames, positions on the forward strand.
// - gcWindows(): GC content and GC skew (G−C)/(G+C) in sliding windows.
// - codonUsage(): codon counts inside a chosen ORF.
// - Protein properties: Kyte–Doolittle hydropathy, average-mass molecular weight, ProtParam-style pI.

const BASES = 'TCAG';
const AA = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';
export const CODE = {};
for (let i = 0; i < 64; i++) CODE[BASES[(i >> 4) & 3] + BASES[(i >> 2) & 3] + BASES[i & 3]] = AA[i];

export const AA_NAMES = {
  A: 'Ala', R: 'Arg', N: 'Asn', D: 'Asp', C: 'Cys', E: 'Glu', Q: 'Gln', G: 'Gly', H: 'His', I: 'Ile',
  L: 'Leu', K: 'Lys', M: 'Met', F: 'Phe', P: 'Pro', S: 'Ser', T: 'Thr', W: 'Trp', Y: 'Tyr', V: 'Val', '*': 'Stop',
};

export function clean(raw) {
  return raw.split('\n').filter((l) => !l.startsWith('>')).join('').toUpperCase().replace(/U/g, 'T').replace(/[^ACGTN]/g, '');
}

const COMP = { A: 'T', T: 'A', G: 'C', C: 'G', N: 'N' };
export const revcomp = (s) => { let o = ''; for (let i = s.length - 1; i >= 0; i--) o += COMP[s[i]] || 'N'; return o; };

export function translate(s, frame = 0) {
  let p = '';
  for (let i = frame; i + 3 <= s.length; i += 3) p += CODE[s.slice(i, i + 3)] || 'X';
  return p;
}

/**
 * ORFs of at least minAa amino acids (excluding stop). Each: { strand, frame, start, end, length, protein }
 * start/end are 0-based forward-strand coordinates, end exclusive, stop codon included.
 */
export function orfs(seq, minAa = 50) {
  const out = [];
  const n = seq.length;
  for (const strand of [1, -1]) {
    const s = strand === 1 ? seq : revcomp(seq);
    for (let frame = 0; frame < 3; frame++) {
      let startAt = -1;
      for (let i = frame; i + 3 <= n; i += 3) {
        const c = s.slice(i, i + 3);
        if (startAt < 0 && c === 'ATG') startAt = i;
        else if (startAt >= 0 && CODE[c] === '*') {
          const aa = (i - startAt) / 3;
          if (aa >= minAa) {
            const a = startAt, b = i + 3;
            out.push({
              strand, frame: frame + 1, length: aa,
              start: strand === 1 ? a : n - b, end: strand === 1 ? b : n - a,
              protein: translate(s.slice(a, i), 0),
            });
          }
          startAt = -1;
        }
      }
    }
  }
  return out.sort((a, b) => b.length - a.length);
}

export function gc(s) {
  let g = 0, c = 0, at = 0;
  for (const ch of s) { if (ch === 'G') g++; else if (ch === 'C') c++; else if (ch === 'A' || ch === 'T') at++; }
  const tot = g + c + at;
  return { gc: tot ? (g + c) / tot : NaN, skew: g + c ? (g - c) / (g + c) : 0 };
}

export function gcWindows(s, win = 100, step = 20) {
  const out = [];
  if (s.length < win) return s.length ? [{ pos: s.length / 2, ...gc(s) }] : out;
  for (let i = 0; i + win <= s.length; i += step) out.push({ pos: i + win / 2, ...gc(s.slice(i, i + win)) });
  return out;
}

export function codonUsage(cds) {
  const counts = {};
  for (const c of Object.keys(CODE)) counts[c] = 0;
  for (let i = 0; i + 3 <= cds.length; i += 3) { const c = cds.slice(i, i + 3); if (c in counts) counts[c]++; }
  return counts;
}

const KD = { A: 1.8, R: -4.5, N: -3.5, D: -3.5, C: 2.5, Q: -3.5, E: -3.5, G: -0.4, H: -3.2, I: 4.5, L: 3.8, K: -3.9, M: 1.9, F: 2.8, P: -1.6, S: -0.8, T: -0.7, W: -0.9, Y: -1.3, V: 4.2 };

/** Kyte–Doolittle hydropathy averaged over a sliding window (default 9; 19 to spot transmembrane helices). */
export function hydropathy(prot, win = 9) {
  const out = [];
  for (let i = 0; i + win <= prot.length; i++) {
    let s = 0; for (let k = 0; k < win; k++) s += KD[prot[i + k]] ?? 0;
    out.push({ pos: i + win / 2, v: s / win });
  }
  return out;
}

export const gravy = (prot) => { let s = 0, n = 0; for (const a of prot) if (a in KD) { s += KD[a]; n++; } return n ? s / n : NaN; };

const MW = { A: 89.0932, R: 174.201, N: 132.1179, D: 133.1027, C: 121.1582, E: 147.1293, Q: 146.1445, G: 75.0666, H: 155.1546, I: 131.1729, L: 131.1729, K: 146.1876, M: 149.2113, F: 165.1891, P: 115.1305, S: 105.0926, T: 119.1192, W: 204.2252, Y: 181.1885, V: 117.1463 };
/** Average molecular weight in daltons (residue masses minus water per peptide bond). */
export function molWeight(prot) {
  let m = 0, n = 0;
  for (const a of prot) if (a in MW) { m += MW[a]; n++; }
  return n ? m - (n - 1) * 18.01524 : 0;
}

// pKa set used by ExPASy ProtParam (Bjellqvist), simplified to fixed terminal values.
const PK = { Nterm: 8.6, Cterm: 3.6, K: 10.8, R: 12.5, H: 6.5, D: 3.9, E: 4.1, C: 8.5, Y: 10.1 };
export function charge(prot, pH) {
  const cnt = {}; for (const a of prot) cnt[a] = (cnt[a] || 0) + 1;
  const pos = (pk) => 1 / (1 + 10 ** (pH - pk)), neg = (pk) => -1 / (1 + 10 ** (pk - pH));
  return pos(PK.Nterm) + neg(PK.Cterm) + (cnt.K || 0) * pos(PK.K) + (cnt.R || 0) * pos(PK.R) + (cnt.H || 0) * pos(PK.H)
    + (cnt.D || 0) * neg(PK.D) + (cnt.E || 0) * neg(PK.E) + (cnt.C || 0) * neg(PK.C) + (cnt.Y || 0) * neg(PK.Y);
}
export function pI(prot) {
  let lo = 0, hi = 14;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (charge(prot, mid) > 0) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
