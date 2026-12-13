// Pure DSP mastering chain. Runs in Node (API) and in a browser Web Worker (studio).
// Loudness follows ITU-R BS.1770 (K-weighting + gating). Not a certified meter.
// Macros are amounts from 0 (off) to 100 (max).

import type { MacroId } from './presets';

export type ResolvedParams = {
  inputGainDb: number;
  targetLufs: number;
  macros: Record<MacroId, number>;
  profile?: number[]; // band levels of the whole track, so a short preview gets the same auto tone
};

export type Biquad = { b0: number; b1: number; b2: number; a1: number; a2: number };

export const CEILING_DB = -1; // true-peak ceiling, dBTP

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

export function lowpass(fs: number, f0: number, q: number): Biquad {
  const w = (TAU * f0) / fs;
  const c = Math.cos(w);
  const al = Math.sin(w) / (2 * q);
  return norm((1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al);
}

export function lowShelf(fs: number, f0: number, gainDb: number): Biquad {
  const A = Math.pow(10, gainDb / 40);
  const w = (TAU * f0) / fs;
  const c = Math.cos(w);
  const sA = 2 * Math.sqrt(A) * (Math.sin(w) / Math.SQRT2);
  return norm(
    A * (A + 1 - (A - 1) * c + sA),
    2 * A * (A - 1 - (A + 1) * c),
    A * (A + 1 - (A - 1) * c - sA),
    A + 1 + (A - 1) * c + sA,
    -2 * (A - 1 + (A + 1) * c),
    A + 1 + (A - 1) * c - sA,
  );
}

export function highShelf(fs: number, f0: number, gainDb: number): Biquad {
  const A = Math.pow(10, gainDb / 40);
  const w = (TAU * f0) / fs;
  const c = Math.cos(w);
  const sA = 2 * Math.sqrt(A) * (Math.sin(w) / Math.SQRT2);
  return norm(
    A * (A + 1 + (A - 1) * c + sA),
    -2 * A * (A - 1 + (A + 1) * c),
    A * (A + 1 + (A - 1) * c - sA),
    A + 1 - (A - 1) * c + sA,
    2 * (A - 1 - (A + 1) * c),
    A + 1 - (A - 1) * c - sA,
  );
}

// BS.1770 K-weighting, exact at 48 kHz and re-derived for other sample rates.
function kWeighting(fs: number): [Biquad, Biquad] {
  let K = Math.tan((Math.PI * 1681.974450955533) / fs);
  let Q = 0.7071752369554196;
  const Vh = Math.pow(10, 3.999843853973347 / 20);
  const Vb = Math.pow(Vh, 0.4996667741545416);
  let a0 = 1 + K / Q + K * K;
  const shelf = {
    b0: (Vh + (Vb * K) / Q + K * K) / a0,
    b1: (2 * (K * K - Vh)) / a0,
    b2: (Vh - (Vb * K) / Q + K * K) / a0,
    a1: (2 * (K * K - 1)) / a0,
    a2: (1 - K / Q + K * K) / a0,
  };
  K = Math.tan((Math.PI * 38.13547087602444) / fs);
  Q = 0.5003270373238773;
  a0 = 1 + K / Q + K * K;
  const hp = { b0: 1, b1: -2, b2: 1, a1: (2 * (K * K - 1)) / a0, a2: (1 - K / Q + K * K) / a0 };
  return [shelf, hp];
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
  const [shelf, hp] = kWeighting(sr);
  const n = channels[0]?.length ?? 0;
  if (n === 0) return -Infinity;

  const P = new Float64Array(n + 1);
  for (const c of channels) {
    const w = biquad(biquad(c, shelf), hp);
    let acc = 0;
    for (let i = 0; i < n; i++) {
      acc += w[i] * w[i];
      P[i + 1] += acc;
    }
  }

  const block = Math.round(0.4 * sr);
  const hop = Math.round(0.1 * sr);
  const energies: number[] = [];
  if (n < block) energies.push(P[n] / n);
  else for (let s = 0; s + block <= n; s += hop) energies.push((P[s + block] - P[s]) / block);

  const lk = (z: number) => -0.691 + 10 * Math.log10(z);
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

  const absGated = energies.filter((z) => lk(z) > -70);
  if (absGated.length === 0) return -Infinity;
  const relThreshold = lk(mean(absGated)) - 10;
  const gated = absGated.filter((z) => lk(z) > relThreshold);
  if (gated.length === 0) return -Infinity;
  return lk(mean(gated));
}

// 4x inter-sample interpolation: windowed-sinc taps for the 0.25, 0.5 and 0.75 positions.
const HALF = 6;
const TP_TAPS = [0.25, 0.5, 0.75].map((frac) => {
  const taps: number[] = [];
  let sum = 0;
  for (let k = -HALF + 1; k <= HALF; k++) {
    const d = k - frac;
    const v = (Math.sin(Math.PI * d) / (Math.PI * d)) * (0.5 + 0.5 * Math.cos((Math.PI * d) / HALF));
    taps.push(v);
    sum += v;
  }
  return taps.map((v) => v / sum);
});

// Per-sample true-peak estimate: the sample itself and the three points up to the next sample.
function peakEnvelope(ch: Float32Array[]): Float32Array {
  const n = ch[0].length;
  const peak = new Float32Array(n);
  for (const c of ch) {
    for (let i = 0; i < n; i++) {
      let p = Math.abs(c[i]);
      if (i >= HALF - 1 && i + HALF < n) {
        for (const taps of TP_TAPS) {
          let y = 0;
          for (let t = 0; t < taps.length; t++) y += c[i - HALF + 1 + t] * taps[t];
          p = Math.max(p, Math.abs(y));
        }
      }
      if (p > peak[i]) peak[i] = p;
    }
  }
  return peak;
}

export function truePeakDb(channels: Float32Array[]): number {
  let max = 0;
  for (const v of peakEnvelope(channels)) if (v > max) max = v;
  return max > 0 ? 20 * Math.log10(max) : -Infinity;
}

// Lookahead limiter. Gain is the sliding minimum over the lookahead, released exponentially, then
// averaged over the same window so it ramps instead of stepping (steps are audible as clicks).
export function limit(ch: Float32Array[], sr: number, ceiling: number, releaseMs: number): Float32Array[] {
  const n = ch[0].length;
  const L = Math.max(1, Math.round(0.004 * sr));
  const tp = peakEnvelope(ch);
  const need = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    // tp[i] covers i..i+1, so both neighbours must be attenuated.
    const p = i > 0 ? Math.max(tp[i], tp[i - 1]) : tp[i];
    need[i] = p > ceiling ? ceiling / p : 1;
  }
  // m[j] = min(need[j-L..j]) via monotonic deque; the forward window for sample i is m[i+L].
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
  const held = new Float32Array(n);
  let env = 1;
  for (let i = 0; i < n; i++) {
    env = Math.min(m[Math.min(n - 1, i + L)], env + (1 - env) * relCoef);
    held[i] = env;
  }
  // Moving average over [i-L, i]. Every value in that window already accounts for sample i.
  const gain = new Float32Array(n);
  let sum = held[0] * (L + 1);
  for (let i = 0; i < n; i++) {
    sum += held[i] - held[Math.max(0, i - L - 1)];
    gain[i] = sum / (L + 1);
  }
  return ch.map((c) => c.map((v, i) => v * gain[i]));
}

// Mid/side width. Below 120 Hz the side signal is removed so bass stays centred.
function widen(ch: Float32Array[], sr: number, amount: number): Float32Array[] {
  if (ch.length !== 2 || amount <= 0) return ch;
  const [l, r] = ch;
  const n = l.length;
  const side = new Float32Array(n);
  for (let i = 0; i < n; i++) side[i] = (l[i] - r[i]) / 2;
  let s = biquad(side, highpass(sr, 120, Math.SQRT1_2));
  s = biquad(s, highShelf(sr, Math.min(5000, sr * 0.3), 3 * amount));
  const g = 1 + 1.5 * amount;
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const m = (l[i] + r[i]) / 2;
    L[i] = m + s[i] * g;
    R[i] = m - s[i] * g;
  }
  return [L, R];
}

// Six bands for tone analysis. TONE_TARGET is a typical balanced master: level per octave, relative dB.
export const BAND_EDGES = [30, 120, 350, 1200, 4000, 9000, 18000];
const TONE_TARGET = [3, 1, 0, -2.5, -6, -10];

export function bandLevels(ch: Float32Array[], sr: number): number[] {
  const n = ch[0].length;
  const mono = new Float32Array(n);
  for (const c of ch) for (let i = 0; i < n; i++) mono[i] += c[i] / ch.length;
  return TONE_TARGET.map((_, b) => {
    const lo = BAND_EDGES[b];
    const hi = Math.min(BAND_EDGES[b + 1], sr * 0.45);
    let x = biquad(biquad(mono, highpass(sr, lo, Math.SQRT1_2)), highpass(sr, lo, Math.SQRT1_2));
    x = biquad(biquad(x, lowpass(sr, hi, Math.SQRT1_2)), lowpass(sr, hi, Math.SQRT1_2));
    let sum = 0;
    for (let i = 0; i < n; i++) sum += x[i] * x[i];
    return 10 * Math.log10(sum / n / Math.log2(Math.max(1.1, hi / lo)) + 1e-12);
  });
}

// Moves the mix part of the way towards TONE_TARGET, at most 6 dB per band.
function autoTone(ch: Float32Array[], sr: number, amount: number, levels: number[]): Float32Array[] {
  const ref = (levels[1] + levels[2] + levels[3]) / 3;
  const refT = (TONE_TARGET[1] + TONE_TARGET[2] + TONE_TARGET[3]) / 3;
  const gain = levels.map((l, i) => Math.max(-6, Math.min(i >= 4 ? 5 : 6, (TONE_TARGET[i] - refT - (l - ref)) * 0.7)) * amount);
  const filters = [
    lowShelf(sr, 120, gain[0]),
    peaking(sr, 210, gain[1], 0.9),
    peaking(sr, 650, gain[2], 0.8),
    peaking(sr, 2200, gain[3], 0.8),
    peaking(sr, 6000, gain[4], 0.9),
    highShelf(sr, Math.min(9500, sr * 0.4), gain[5]),
  ];
  return filters.reduce((x, f) => x.map((c) => biquad(c, f)), ch);
}

// Stereo-linked compressor. Its threshold sits relative to the band's own average level.
function compress(ch: Float32Array[], sr: number, ratio: number, aboveRmsDb: number, attackMs: number, releaseMs: number): Float32Array[] {
  const n = ch[0].length;
  let sum = 0;
  for (const c of ch) for (let i = 0; i < n; i++) sum += c[i] * c[i];
  const rms = Math.sqrt(sum / (n * ch.length));
  if (!(rms > 1e-5)) return ch;
  const thr = rms * toLin(aboveRmsDb);
  const att = Math.exp(-1 / ((attackMs / 1000) * sr));
  const rel = Math.exp(-1 / ((releaseMs / 1000) * sr));
  const gains = new Float32Array(n);
  let lvl = 0;
  for (let i = 0; i < n; i++) {
    let p = 0;
    for (const c of ch) p = Math.max(p, Math.abs(c[i]));
    lvl = p > lvl ? att * lvl + (1 - att) * p : rel * lvl + (1 - rel) * p;
    gains[i] = lvl > thr ? Math.pow(lvl / thr, 1 / ratio - 1) : 1;
  }
  return ch.map((c) => c.map((v, i) => v * gains[i]));
}

// Three bands (Linkwitz-Riley at 150 Hz and 4 kHz), each compressed on its own, then summed.
function multiband(ch: Float32Array[], sr: number, amount: number, releaseMs: number): Float32Array[] {
  if (amount <= 0) return ch;
  const Q = Math.SQRT1_2;
  const lr = (x: Float32Array[], f: Biquad) => x.map((c) => biquad(biquad(c, f), f));
  const split = Math.min(4000, sr * 0.35);
  const rest = lr(ch, highpass(sr, 150, Q));
  const bands = [
    { x: lr(ch, lowpass(sr, 150, Q)), attack: 30, release: releaseMs * 1.5 },
    { x: lr(rest, lowpass(sr, split, Q)), attack: 15, release: releaseMs },
    { x: lr(rest, highpass(sr, split, Q)), attack: 4, release: releaseMs * 0.6 },
  ];
  const out = ch.map((c) => new Float32Array(c.length));
  for (const band of bands) {
    const y = compress(band.x, sr, 1 + 3 * amount, 7 - 7 * amount, band.attack, band.release);
    y.forEach((c, k) => {
      for (let i = 0; i < c.length; i++) out[k][i] += c[i];
    });
  }
  return out;
}

// ln(cosh z), stable for large z.
const lncosh = (z: number) => Math.abs(z) + Math.log1p(Math.exp(-2 * Math.abs(z))) - Math.LN2;

const BIAS = 0.2; // off-centre drive gives even harmonics, the "warm" part

// tanh saturation with first-order antiderivative anti-aliasing, blended with the dry signal.
function saturate(ch: Float32Array[], mix: number, drive: number): Float32Array[] {
  if (mix <= 0) return ch;
  return ch.map((c) => {
    const out = new Float32Array(c.length);
    let prev = BIAS;
    let prevF = lncosh(BIAS);
    for (let i = 0; i < c.length; i++) {
      const x = c[i] * drive + BIAS;
      const F = lncosh(x);
      const wet = Math.abs(x - prev) > 1e-5 ? (F - prevF) / (x - prev) : Math.tanh((x + prev) / 2);
      out[i] = (1 - mix) * c[i] + (mix * (wet - Math.tanh(BIAS))) / drive;
      prev = x;
      prevF = F;
    }
    return out;
  });
}

// Low-pass for 4x oversampling: windowed sinc, split by phase. OS_TAPS[phase][d + 8] applies to sample n - d.
const OS_TAPS = (() => {
  const h = Array.from({ length: 65 }, (_, i) => {
    const t = ((i - 32) / 4) * 0.92;
    const window = 0.42 - 0.5 * Math.cos((TAU * i) / 64) + 0.08 * Math.cos((2 * TAU * i) / 64);
    return (t === 0 ? 1 : Math.sin(Math.PI * t) / (Math.PI * t)) * window;
  });
  const sum = h.reduce((x, y) => x + y, 0);
  return [0, 1, 2, 3].map((r) => Float64Array.from({ length: 17 }, (_, k) => (h[4 * (k - 8) + r + 32] ?? 0) / sum));
})();

// Peak soft clipper used by "loud": shaves transients so the limiter works less. It works at 4x the
// sample rate, because clipping at the original rate folds harmonics back down as harsh false tones.
// Only the clipped-off difference is filtered back, so audio below the knee stays untouched.
// `fine` is the clean, slower version for the final render. The plain one finds the gain at the same level.
function softClip(ch: Float32Array[], thresholdDb: number, fine: boolean): Float32Array[] {
  const T = toLin(thresholdDb);
  const knee = T * 0.7;
  const shape = (v: number) => {
    const a = Math.abs(v);
    return a <= knee ? v : Math.sign(v) * (knee + (T - knee) * Math.tanh((a - knee) / (T - knee)));
  };
  return ch.map((c) => {
    if (!fine) return c.map(shape);
    const n = c.length;
    const near = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (Math.abs(c[i]) > knee * 0.6) near.fill(1, Math.max(0, i - 8), i + 9);
    const out = c.slice();
    for (let i = 0; i < n; i++) {
      if (!near[i]) continue;
      for (const taps of OS_TAPS) {
        let u = 0;
        for (let k = 0; k < 17; k++) u += (c[i - k + 8] ?? 0) * taps[k];
        u *= 4;
        if (Math.abs(u) <= knee) continue;
        const cut = shape(u) - u;
        for (let k = 0; k < 17; k++) {
          const j = i - k + 8;
          if (j >= 0 && j < n) out[j] += cut * taps[k];
        }
      }
    }
    return out;
  });
}

// Turns down the 2.5-6.5 kHz region only while it sticks out, which is where mixes sound harsh.
function deHarsh(ch: Float32Array[], sr: number, amount: number): Float32Array[] {
  if (amount <= 0) return ch;
  const n = ch[0].length;
  const w = (TAU * Math.min(4000, sr * 0.35)) / sr;
  const alpha = Math.sin(w) / (2 * 0.9);
  const bandpass = norm(alpha, 0, -alpha, 1 + alpha, -2 * Math.cos(w), 1 - alpha);
  const bands = ch.map((c) => biquad(c, bandpass));
  let sum = 0;
  for (const b of bands) for (let i = 0; i < n; i++) sum += b[i] * b[i];
  const average = Math.sqrt(sum / (n * ch.length));
  if (!(average > 1e-6)) return ch;
  const threshold = average * toLin(6 - 9 * amount); // more amount reaches further into the signal
  const floor = toLin(-10 * amount);
  const attack = Math.exp(-1 / (0.003 * sr));
  const release = Math.exp(-1 / (0.06 * sr));
  const cut = new Float32Array(n);
  let level = 0;
  for (let i = 0; i < n; i++) {
    let p = 0;
    for (const b of bands) p = Math.max(p, Math.abs(b[i]));
    level = p > level ? attack * level + (1 - attack) * p : release * level + (1 - release) * p;
    cut[i] = level > threshold ? 1 - Math.max(floor, Math.pow(level / threshold, -0.7)) : 0;
  }
  // Subtracting part of the band is a clean bell cut that follows the signal.
  return ch.map((c, k) => c.map((v, i) => v - cut[i] * bands[k][i]));
}

export function processAudio(input: Float32Array[], sr: number, p: ResolvedParams): Float32Array[] {
  const m = p.macros;
  const amt = (id: MacroId) => m[id] / 100;
  const inGain = toLin(p.inputGainDb);
  const each = (ch: Float32Array[], f: Biquad) => ch.map((c) => biquad(c, f));

  // Rumble filter, 24 dB per octave below 24 Hz: DC and subsonics only eat headroom.
  let ch: Float32Array[] = each(each(input.map((c) => c.map((v) => v * inGain)), highpass(sr, 24, 0.5412)), highpass(sr, 24, 1.3066));

  // Tone: automatic correction first, then the knobs on top.
  if (m.balance > 0) ch = autoTone(ch, sr, amt('balance'), p.profile ?? bandLevels(input, sr));
  if (m.clean > 0) ch = each(ch, peaking(sr, 300, -8 * amt('clean'), 0.9));
  if (m.bass > 0) ch = each(ch, lowShelf(sr, 110, 10 * amt('bass')));
  if (m.midFocus > 0) ch = each(ch, peaking(sr, 1800, 8 * amt('midFocus'), 0.8));
  if (m.turbo > 0) ch = each(ch, highShelf(sr, Math.min(8000, sr * 0.4), 9 * amt('turbo')));

  ch = deHarsh(ch, sr, amt('smooth'));
  ch = widen(ch, sr, amt('wide'));
  ch = multiband(ch, sr, amt('dynamics'), 60 + 340 * amt('memory'));

  if (m.analog > 0) {
    // Scale the drive to the track, so quiet and hot mixes saturate alike.
    let peak = 1e-6;
    for (const c of ch) for (const v of c) peak = Math.max(peak, Math.abs(v));
    ch = saturate(ch.map((c) => c.map((v) => v / peak)), 0.9 * amt('analog'), 1 + 3 * amt('analog')).map((c) => c.map((v) => v * peak));
    ch = each(ch, highpass(sr, 22, Math.SQRT1_2));
    ch = each(ch, peaking(sr, 80, 2 * amt('analog'), 0.9));
    ch = each(ch, highShelf(sr, Math.min(11000, sr * 0.4), -3 * amt('analog')));
  }

  // Loudness: gain to target, limit, measure, correct. The limiter eats level, so repeat until close.
  const measured = measureLufs(ch, sr);
  let gainDb = Number.isFinite(measured) ? Math.max(-30, Math.min(30, p.targetLufs - measured)) : 0;
  // Release-level targets (above -12 LUFS) need clipping ahead of the limiter, or it pumps and stalls short of them.
  const push = Math.min(1, Math.max(0, (p.targetLufs + 12) / 5));
  const clip = Math.max(amt('loud'), push);
  const maxGain = gainDb + 6 + 10 * push;
  const releaseMs = 50 + 350 * amt('memory');
  const ceiling = toLin(CEILING_DB - 0.1);
  const render = (db: number, fine: boolean) => {
    const g = toLin(db);
    let driven: Float32Array[] = ch.map((c) => c.map((v) => v * g));
    if (clip > 0) driven = softClip(driven, CEILING_DB - Math.max(8 * amt('loud'), 5 * push), fine);
    return limit(driven, sr, ceiling, releaseMs);
  };
  // The fine clipper lands a little under the plain one, so the search aims that much higher.
  const aim = p.targetLufs + (clip > 0 ? 0.2 * push : 0);
  let out = ch;
  let used = gainDb;
  for (let pass = 0; pass < (push > 0 ? 8 : 3); pass++) {
    used = gainDb;
    out = render(gainDb, false);
    const error = aim - measureLufs(out, sr);
    if (!Number.isFinite(error) || Math.abs(error) < 0.2 || gainDb >= maxGain) break;
    gainDb = Math.min(maxGain, gainDb + error);
  }
  if (clip > 0) out = render(used, true);
  return out;
}
