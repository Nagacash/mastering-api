// Probe guard: detects pure synthetic tones (single sinusoid, optionally with 16-bit quantisation noise).
// Method: estimate frequency from zero crossings, refine it by golden-section search, then least-squares
// fit a*sin + b*cos + c. If the residual is below -60 dB of the signal energy, the input is a pure tone.
// Limitation: a chord or a tone with more than -60 dB of other content is not flagged.

export function isSyntheticTone(x: Float32Array, sr: number): boolean {
  const n = x.length;
  if (n < sr) return false; // shorter than 1 s: not judged
  let energy = 0;
  for (let i = 0; i < n; i++) energy += x[i] * x[i];
  if (energy === 0) return false; // silence is rejected elsewhere

  const T = n / sr;
  let zc = 0;
  for (let i = 1; i < n; i++) if (x[i - 1] < 0 !== x[i] < 0) zc++;
  const f0 = zc / (2 * T);
  if (f0 < 10) return false;

  // Residual ratio of the best-fit sinusoid at frequency f.
  const ratio = (f: number): number => {
    const w = (2 * Math.PI * f) / sr;
    let ss = 0, cc = 0, sc = 0, s1 = 0, c1 = 0;
    let xs = 0, xc = 0, x1 = 0;
    for (let i = 0; i < n; i++) {
      const s = Math.sin(w * i);
      const c = Math.cos(w * i);
      const v = x[i];
      ss += s * s;
      cc += c * c;
      sc += s * c;
      s1 += s;
      c1 += c;
      xs += v * s;
      xc += v * c;
      x1 += v;
    }
    // Solve [[ss,sc,s1],[sc,cc,c1],[s1,c1,n]] * beta = [xs,xc,x1] by Cramer's rule.
    const A = [
      [ss, sc, s1],
      [sc, cc, c1],
      [s1, c1, n],
    ];
    const b = [xs, xc, x1];
    const det3 = (M: number[][]) =>
      M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) -
      M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) +
      M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
    const d = det3(A);
    if (d === 0) return 1;
    const beta = [0, 1, 2].map((k) => {
      const M = A.map((row) => row.slice());
      for (let r = 0; r < 3; r++) M[r][k] = b[r];
      return det3(M) / d;
    });
    const fitted = beta[0] * xs + beta[1] * xc + beta[2] * x1;
    return Math.max(0, energy - fitted) / energy;
  };

  // Golden-section search within +/-1/(2T) Hz of the zero-crossing estimate.
  let lo = f0 - 1 / (2 * T);
  let hi = f0 + 1 / (2 * T);
  const phi = (Math.sqrt(5) - 1) / 2;
  let c = hi - phi * (hi - lo);
  let d = lo + phi * (hi - lo);
  let fc = ratio(c);
  let fd = ratio(d);
  for (let it = 0; it < 30; it++) {
    if (fc < fd) {
      hi = d;
      d = c;
      fd = fc;
      c = hi - phi * (hi - lo);
      fc = ratio(c);
    } else {
      lo = c;
      c = d;
      fc = fd;
      d = lo + phi * (hi - lo);
      fd = ratio(d);
    }
  }
  return Math.min(fc, fd) < 1e-6;
}
