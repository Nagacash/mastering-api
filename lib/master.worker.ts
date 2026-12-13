// Runs the mastering engine off the main thread, for both the live preview and the full export.
import { bandLevels, measureLufs, processAudio, truePeakDb, type ResolvedParams } from './dsp';
import { isSyntheticTone } from './probe';
import { writeWav } from './wav';

export type ToWorker =
  | { type: 'load'; gen: number; channels: Float32Array[]; sampleRate: number }
  | { type: 'render'; gen: number; full: boolean; start: number; length: number; params: ResolvedParams };

export type FromWorker =
  | { type: 'loaded'; gen: number; lufs: number }
  | {
      type: 'rendered';
      gen: number;
      full: boolean;
      channels: Float32Array[];
      wav: Uint8Array | null;
      lufs: number;
      originalLufs: number;
      peak: number;
      before: Analysis;
      after: Analysis;
    }
  | { type: 'error'; gen: number; message: string };

let channels: Float32Array[] = [];
let sampleRate = 48000;
let trackLufs = -Infinity;
let profile: number[] = [];

// Numbers that show what mastering changed: tone per band, peak-to-average (punch) and stereo width.
export type Analysis = { bands: number[]; crest: number; width: number };
function analyse(ch: Float32Array[]): Analysis {
  const n = ch[0].length;
  const [l, r] = ch.length === 2 ? ch : [ch[0], ch[0]];
  let peak = 0;
  let mid = 0;
  let side = 0;
  for (let i = 0; i < n; i++) {
    peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
    mid += ((l[i] + r[i]) / 2) ** 2;
    side += ((l[i] - r[i]) / 2) ** 2;
  }
  const crest = 20 * Math.log10(peak / Math.sqrt((mid + side) / n));
  return { bands: bandLevels(ch, sampleRate), crest, width: mid + side > 0 ? (100 * side) / (mid + side) : 0 };
}

const reply = (msg: FromWorker) => self.postMessage(msg);

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const msg = e.data;
  try {
    if (msg.type === 'load') {
      channels = msg.channels;
      sampleRate = msg.sampleRate;
      if (isSyntheticTone(channels[0], sampleRate)) throw new Error('Pure test tones are not processed. Load music or speech.');
      trackLufs = measureLufs(channels, sampleRate);
      profile = bandLevels(channels, sampleRate);
      reply({ type: 'loaded', gen: msg.gen, lufs: trackLufs });
      return;
    }
    const from = Math.floor(msg.start * sampleRate);
    const input = msg.full ? channels : channels.map((c) => c.slice(from, from + Math.floor(msg.length * sampleRate)));
    const originalLufs = msg.full ? trackLufs : measureLufs(input, sampleRate);
    let { targetLufs } = msg.params;
    // The preview is a short excerpt. Offset its target so it gets about the same gain as the full track.
    if (!msg.full && Number.isFinite(originalLufs) && Number.isFinite(trackLufs)) targetLufs += originalLufs - trackLufs;
    const out = processAudio(input, sampleRate, { ...msg.params, targetLufs, profile });
    reply({
      type: 'rendered',
      gen: msg.gen,
      full: msg.full,
      channels: out,
      wav: msg.full ? writeWav(out, sampleRate) : null,
      lufs: measureLufs(out, sampleRate),
      originalLufs,
      peak: truePeakDb(out),
      before: analyse(input),
      after: analyse(out),
    });
  } catch (err) {
    reply({ type: 'error', gen: msg.gen, message: err instanceof Error ? err.message : 'Processing failed.' });
  }
};
