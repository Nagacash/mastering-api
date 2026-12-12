import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measureLufs, processAudio } from '@/lib/dsp';
import { isSyntheticTone } from '@/lib/probe';
import { parseWav, writeWav } from '@/lib/wav';
import { resolveMacros } from '@/lib/presets';

const SR = 48000;

function sine(freq: number, seconds: number, amp: number): Float32Array {
  const x = new Float32Array(seconds * SR);
  for (let i = 0; i < x.length; i++) x[i] = amp * Math.sin((2 * Math.PI * freq * i) / SR);
  return x;
}

// Deterministic pseudo-noise (LCG) so tests are repeatable.
function noise(seconds: number, amp: number, seed = 1): Float32Array {
  const x = new Float32Array(seconds * SR);
  let s = seed;
  for (let i = 0; i < x.length; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    x[i] = amp * (s / 2147483648 - 1);
  }
  return x;
}

test('LUFS: halving the amplitude lowers loudness by ~6.02 dB', () => {
  const a = sine(1000, 5, 0.2);
  const b = a.map((v) => v * 0.5);
  const la = measureLufs([a, a], SR);
  const lb = measureLufs([b, b], SR);
  assert.ok(Math.abs(la - lb - 6.02) < 0.02, `delta was ${la - lb}`);
});

test('LUFS: silence measures -Infinity', () => {
  assert.equal(measureLufs([new Float32Array(SR * 2)], SR), -Infinity);
});

test('limiter: output sample peaks never exceed -1 dBFS', () => {
  const x = noise(3, 0.9, 7);
  const out = processAudio([x, x.map((v) => v * 0.8)], SR, {
    inputGainDb: 12,
    targetLufs: -8,
    macros: resolveMacros('song-loud'),
  });
  const ceiling = Math.pow(10, -1 / 20) + 1e-4;
  for (const ch of out) for (const v of ch) assert.ok(Math.abs(v) <= ceiling, `peak ${v}`);
});

test('WAV: 16-bit round trip keeps sample count and rate', () => {
  const x = sine(440, 1, 0.5);
  const bytes = writeWav([x, x], SR);
  const back = parseWav(bytes);
  assert.equal(back.sampleRate, SR);
  assert.equal(back.channels.length, 2);
  assert.equal(back.channels[0].length, x.length);
  assert.ok(Math.abs(back.channels[0][1000] - x[1000]) < 1e-3);
});

test('probe guard: a pure 1 kHz tone (after 16-bit quantisation) is flagged', () => {
  const back = parseWav(writeWav([sine(1000, 2, 0.5)], SR));
  assert.equal(isSyntheticTone(back.channels[0], SR), true);
});

test('probe guard: broadband noise is not flagged', () => {
  assert.equal(isSyntheticTone(noise(2, 0.5, 3), SR), false);
});

test('probe guard: a tone mixed with noise at -20 dB is not flagged', () => {
  const t = sine(1000, 2, 0.5);
  const n = noise(2, 0.05, 5);
  const mix = t.map((v, i) => v + n[i]);
  assert.equal(isSyntheticTone(mix, SR), false);
});
