// Runs the mastering engine off the main thread, for both the live preview and the full export.
import { measureLufs, processAudio, truePeakDb, type ResolvedParams } from './dsp';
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
    }
  | { type: 'error'; gen: number; message: string };

let channels: Float32Array[] = [];
let sampleRate = 48000;
let trackLufs = -Infinity;

const reply = (msg: FromWorker) => self.postMessage(msg);

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const msg = e.data;
  try {
    if (msg.type === 'load') {
      channels = msg.channels;
      sampleRate = msg.sampleRate;
      if (isSyntheticTone(channels[0], sampleRate)) throw new Error('Pure test tones are not processed. Load music or speech.');
      trackLufs = measureLufs(channels, sampleRate);
      reply({ type: 'loaded', gen: msg.gen, lufs: trackLufs });
      return;
    }
    const from = Math.floor(msg.start * sampleRate);
    const input = msg.full ? channels : channels.map((c) => c.slice(from, from + Math.floor(msg.length * sampleRate)));
    const originalLufs = msg.full ? trackLufs : measureLufs(input, sampleRate);
    let { targetLufs } = msg.params;
    // The preview is a short excerpt. Offset its target so it gets about the same gain as the full track.
    if (!msg.full && Number.isFinite(originalLufs) && Number.isFinite(trackLufs)) targetLufs += originalLufs - trackLufs;
    const out = processAudio(input, sampleRate, { ...msg.params, targetLufs });
    reply({
      type: 'rendered',
      gen: msg.gen,
      full: msg.full,
      channels: out,
      wav: msg.full ? writeWav(out, sampleRate) : null,
      lufs: measureLufs(out, sampleRate),
      originalLufs,
      peak: truePeakDb(out),
    });
  } catch (err) {
    reply({ type: 'error', gen: msg.gen, message: err instanceof Error ? err.message : 'Processing failed.' });
  }
};
