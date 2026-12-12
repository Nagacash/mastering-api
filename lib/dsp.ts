// Pure DSP chain: biquads, ITU-R BS.1770-style loudness, width, saturation, compressor, lookahead limiter.
// Approximation notes: K-weighting uses RBJ shelf/highpass at the BS.1770 corner frequencies, not the
// normative 48 kHz coefficient set, so measured LUFS can differ slightly from a certified meter.

import type { MacroId } from './presets';

export type ResolvedParams = {
  inputGainDb: number;
  targetLufs: number;
  macros: Record<MacroId, number>;
};

export type Biquad = { b0: number; b1: number; b2: number; a1: number; a2: number };

const TAU = 2 * Math.PI;
const toLin = (db: number) => Math.pow(10, db / 20);
const norm = (b0: number, b1: number, b2: number, a0: number, a1: number, a2: number): Biquad => ({
  b0: b0 / a0,
  b1: b1 / a0,
  b2: b2 / a0,
  a1: a1 / a0,
  a2: a2 / a0,
});

export function highpass(fs: number, f0: number, q: number): Biquad {
  const w = (TAU * f0) / fs;
  const c = Math.cos(w);
  const al = Math.sin(w) / (2 * q);
  return norm((1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + al, -2 * c, 1 - al);
}

export function peaking(fs: number, f0: number, gainDb: number, q: number): Biquad {
  const A = Math.pow(10, gainDb / 40);
  const w = (TAU * f0) / fs;
  const c = Math.cos(w);
  const al = Math.sin(w) / (2 * q);
  return norm(1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A);
}

export function lowShelf(fs: number, f0: number, gainDb: number, s = 1): Biquad {
  const A = Math.pow(10, gainDb / 40);
  const w = (TAU * f0) / fs;
  const c = Math.cos(w);
  const al = (Math.sin(w) / 2) * Math.sqrt((A + 1 / A) * (1 / s - 1) + 2);
  const sA = 2 * Math.sqrt(A) * al;
  return norm(
    A * (A + 1 - (A - 1) * c + sA),
    2 * A * (A - 1 - (A + 1) * c),
    A * (A + 1 - (A - 1) * c - sA),
    A + 1 + (A - 1) * c + sA,
    -2 * (A - 1 + (A + 1) * c),
    A + 1 + (A - 1) * c - sA,
  );
}

export function highShelf(fs: number, f0: number, gainDb: number, s = 1): Biquad {
  const A = Math.pow(10, gainDb / 40);
  const w = (TAU * f0) / fs;
  const c = Math.cos(w);
  const al = (Math.sin(w) / 2) * Math.sqrt((A + 1 / A) * (1 / s - 1) + 2);
  const sA = 2 * Math.sqrt(A) * al;
  return norm(
    A * (A + 1 + (A - 1) * c + sA),
    -2 * A * (A - 1 + (A + 1) * c),
    A * (A + 1 + (A - 1) * c - sA),
    A + 1 - (A - 1) * c + sA,
    2 * (A - 1 - (A + 1) * c),
    A + 1 - (A - 1) * c - sA,
  );
}

function biquad(x: Float32Array, f: Biquad): Float32Array {
  const y = new Float32Array(x.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const xi = x[i];
    const yi = f.b0 * xi + f.b1 * x1 + f.b2 * x2 - f.a1 * y1 - f.a2 * y2;
    y[i] = yi;
    x2 = x1;
    x1 = xi;
    y2 = y1;
    y1 = yi;
  }
  return y;
}

// Integrated loudness with absolute (-70 LUFS) and relative (-10 LU) gating, 400 ms blocks, 75% overlap.
export function measureLufs(channels: Float32Array[], sr: number): number {
  const hs = highShelf(sr, 1681.974, 3.999843853973347);
  const hp = highpass(sr, 38.13547087602444, 0.5);
  const weighted = channels.map((c) => biquad(biquad(c, hs), hp));
  const n = weighted[0]?.length ?? 0;
  if (n === 0) return -Infinity;

  const P = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    let e = 0;
    for (const ch of weighted) e += ch[i] * ch[i];
    P[i + 1] = P[i] + e;
  }

  const block = Math.round(0.4 * sr);
  const hop = Math.round(0.1 * sr);
  const starts: number[] = [];
  if (n < block) starts.push(0);
  else for (let s = 0; s + block <= n; s += hop) starts.push(s);

  const energies = starts.map((s) => {
    const end = Math.min(n, s + block);
    return (P[end] - P[s]) / (end - s);
  });
  const lk = (z: number) => -0.691 + 10 * Math.log10(z);
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

  const absGated = energies.filter((z) => lk(z) > -70);
  if (absGated.length === 0) return -Infinity;
  const relThreshold = lk(mean(absGated)) - 10;
  const gated = energies.filter((z) => lk(z) > -70 && lk(z) > relThreshold);
  if (gated.length === 0) return -Infinity;
  return lk(mean(gated));
}

// Mid/side width: 1 = unchanged, 0 = mono, 2 = doubled side.
function applyWidth(ch: Float32Array[], width: number): Float32Array[] {
  if (ch.length !== 2) return ch;
  const [l, r] = ch;
  const L = new Float32Array(l.length);
  const R = new Float32Array(r.length);
  for (let i = 0; i < l.length; i++) {
    const m = (l[i] + r[i]) / 2;
    const s = ((l[i] - r[i]) / 2) * width;
    L[i] = m + s;
    R[i] = m - s;
  }
  return [L, R];
}

// Feed-forward peak compressor, 10 ms attack / 150 ms release, linked across channels.
function compress(ch: Float32Array[], sr: number, ratio: number, thresholdDb: number): Float32Array[] {
  if (ratio <= 1) return ch;
  const n = ch[0].length;
  const att = Math.exp(-1 / (0.01 * sr));
  const rel = Math.exp(-1 / (0.15 * sr));
  const thr = toLin(thresholdDb);
  const gains = new Float32Array(n);
  let lvl = 0;
  for (let i = 0; i < n; i++) {
    let p = 0;
    for (const c of ch) p = Math.max(p, Math.abs(c[i]));
    lvl = p > lvl ? att * lvl + (1 - att) * p : rel * lvl + (1 - rel) * p;
    if (lvl > thr) {
      const overDb = 20 * Math.log10(lvl / thr);
      gains[i] = toLin(-overDb * (1 - 1 / ratio));
    } else {
      gains[i] = 1;
    }
  }
  return ch.map((c) => c.map((v, i) => v * gains[i]));
}

// Soft clip blended with the dry signal. mix=0 is bit-transparent.
function saturate(ch: Float32Array[], mix: number, drive: number): Float32Array[] {
  if (mix <= 0) return ch;
  return ch.map((c) => c.map((v) => (1 - mix) * v + (mix * Math.tanh(drive * v)) / drive));
}

// Lookahead brickwall limiter (5 ms lookahead). Guarantees |sample| <= ceiling on sample peaks; not true-peak.
export function limit(ch: Float32Array[], sr: number, ceiling: number, releaseMs: number): Float32Array[] {
  const n = ch[0].length;
  const L = Math.max(1, Math.round(0.005 * sr));
  const need = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let p = 0;
    for (const c of ch) p = Math.max(p, Math.abs(c[i]));
    need[i] = p > ceiling ? ceiling / p : 1;
  }
  // m[j] = min(need[j-L..j]) via monotonic deque; window for sample i is [i, i+L] => m[i+L].
  const m = new Float32Array(n);
  const q = new Int32Array(n);
  let h = 0;
  let t = 0;
  for (let j = 0; j < n; j++) {
    while (t > h && need[q[t - 1]] >= need[j]) t--;
    q[t++] = j;
    if (q[h] < j - L) h++;
    m[j] = need[q[h]];
  }
  const relCoef = 1 - Math.exp(-1 / ((releaseMs / 1000) * sr));
  const gain = new Float32Array(n);
  let env = 1;
  for (let i = 0; i < n; i++) {
    const g = i + L < n ? m[i + L] : m[n - 1];
    env = Math.min(g, env + (1 - env) * relCoef);
    gain[i] = env;
  }
  return ch.map((c) => c.map((v, i) => v * gain[i]));
}

export function processAudio(input: Float32Array[], sr: number, p: ResolvedParams): Float32Array[] {
  const m = p.macros;
  const inGain = toLin(p.inputGainDb);
  let ch: Float32Array[] = input.map((c) => c.map((v) => v * inGain));

  // Tone: bass shelf (100 Hz, +/-6 dB) and mid bell (1 kHz, +/-3 dB).
  const bassDb = ((m.bass - 50) / 50) * 6;
  const midDb = ((m.midFocus - 50) / 50) * 3;
  ch = ch.map((c) => biquad(biquad(c, lowShelf(sr, 100, bassDb)), peaking(sr, 1000, midDb, 0.8)));

  // Width: wide=50 keeps stereo, 0 collapses to mono, 100 doubles the side signal.
  ch = applyWidth(ch, (2 * m.wide) / 100);

  // Dynamics: only above 50 compresses (up to 4:1); neutral is no compression.
  const ratio = 1 + (Math.max(0, m.dynamics - 50) / 50) * 3;
  ch = compress(ch, sr, ratio, -18);

  // Coloration: analog drives saturation; loud adds a little; clean (100 = none) scales it all off.
  const mix = ((m.analog / 100) * 0.5 + (Math.max(0, m.loud - 50) / 50) * 0.25) * (1 - m.clean / 100);
  ch = saturate(ch, mix, 1 + 2 * (m.analog / 100));

  // Loudness: one measurement pass, then gain to target (capped at +/-30 dB).
  const measured = measureLufs(ch, sr);
  const gainDb = Number.isFinite(measured) ? Math.max(-30, Math.min(30, p.targetLufs - measured)) : 0;
  const g = toLin(gainDb);
  ch = ch.map((c) => c.map((v) => v * g));

  // Limiter ceiling -1 dBFS. Turbo shortens release (250 ms at 0 -> 20 ms at 100).
  const releaseMs = 250 - (m.turbo / 100) * 230;
  return limit(ch, sr, toLin(-1), releaseMs);
}

export function measureOutputLufs(channels: Float32Array[], sr: number): number {
  return measureLufs(channels, sr);
}
