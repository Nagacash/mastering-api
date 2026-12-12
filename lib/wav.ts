// Pure WAV codec (PCM 8/16/24/32 int, float 32/64). No Node APIs.

export type Audio = { sampleRate: number; channels: Float32Array[] };

export class WavError extends Error {}

const str = (dv: DataView, off: number) =>
  String.fromCharCode(dv.getUint8(off), dv.getUint8(off + 1), dv.getUint8(off + 2), dv.getUint8(off + 3));

export function parseWav(buf: Uint8Array): Audio {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (buf.length < 44 || str(dv, 0) !== 'RIFF' || str(dv, 8) !== 'WAVE') throw new WavError('Not a RIFF/WAVE file.');

  let fmt: { format: number; channels: number; sampleRate: number; bits: number } | null = null;
  let data: { off: number; size: number } | null = null;
  let off = 12;
  while (off + 8 <= buf.length) {
    const id = str(dv, off);
    const size = dv.getUint32(off + 4, true);
    const body = off + 8;
    if (id === 'fmt ') {
      let format = dv.getUint16(body, true);
      if (format === 0xfffe) format = dv.getUint16(body + 24, true); // WAVE_FORMAT_EXTENSIBLE
      fmt = {
        format,
        channels: dv.getUint16(body + 2, true),
        sampleRate: dv.getUint32(body + 4, true),
        bits: dv.getUint16(body + 14, true),
      };
    } else if (id === 'data') {
      data = { off: body, size: Math.min(size, buf.length - body) };
    }
    off = body + size + (size & 1);
  }
  if (!fmt || !data) throw new WavError('Missing fmt or data chunk.');
  if (fmt.channels < 1 || fmt.channels > 2) throw new WavError('Only mono and stereo are supported.');

  const bytes = fmt.bits / 8;
  const frames = Math.floor(data.size / (bytes * fmt.channels));
  const channels = Array.from({ length: fmt.channels }, () => new Float32Array(frames));

  const read = (pos: number): number => {
    if (fmt!.format === 3) return fmt!.bits === 64 ? dv.getFloat64(pos, true) : dv.getFloat32(pos, true);
    if (fmt!.format !== 1) throw new WavError('Unsupported WAV encoding.');
    if (fmt!.bits === 8) return (dv.getUint8(pos) - 128) / 128;
    if (fmt!.bits === 16) return dv.getInt16(pos, true) / 32768;
    if (fmt!.bits === 24) {
      const v = dv.getUint8(pos) | (dv.getUint8(pos + 1) << 8) | (dv.getUint8(pos + 2) << 16);
      return ((v << 8) >> 8) / 8388608;
    }
    if (fmt!.bits === 32) return dv.getInt32(pos, true) / 2147483648;
    throw new WavError('Unsupported bit depth.');
  };

  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < fmt.channels; c++) {
      channels[c][i] = read(data.off + (i * fmt.channels + c) * bytes);
    }
  }
  return { sampleRate: fmt.sampleRate, channels };
}

// PCM WAV writer: 24-bit by default, 16-bit with TPDF dither.
export function writeWav(channels: Float32Array[], sampleRate: number, bits: 16 | 24 = 24): Uint8Array {
  const nch = channels.length;
  const frames = channels[0]?.length ?? 0;
  const bytes = bits / 8;
  const dataSize = frames * nch * bytes;
  const out = new Uint8Array(44 + dataSize);
  const dv = new DataView(out.buffer);
  const put = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i));
  };
  put(0, 'RIFF');
  dv.setUint32(4, 36 + dataSize, true);
  put(8, 'WAVE');
  put(12, 'fmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, nch, true);
  dv.setUint32(24, sampleRate, true);
  dv.setUint32(28, sampleRate * nch * bytes, true);
  dv.setUint16(32, nch * bytes, true);
  dv.setUint16(34, bits, true);
  put(36, 'data');
  dv.setUint32(40, dataSize, true);
  let pos = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < nch; c++) {
      const v = Math.max(-1, Math.min(1, channels[c][i]));
      if (bits === 16) {
        const dithered = v * 32767 + Math.random() - Math.random();
        dv.setInt16(pos, Math.max(-32768, Math.min(32767, Math.round(dithered))), true);
      } else {
        const s = Math.round(v * 8388607);
        dv.setUint8(pos, s & 0xff);
        dv.setUint8(pos + 1, (s >> 8) & 0xff);
        dv.setUint8(pos + 2, (s >> 16) & 0xff);
      }
      pos += bytes;
    }
  }
  return out;
}
