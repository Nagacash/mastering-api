'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Show, SignInButton } from '@clerk/nextjs';
import Changes from '../components/Changes';
import Download from '../components/Download';
import Knob from '../components/Knob';
import { useT } from '../components/Lang';
import Visualizer from '../components/Visualizer';
import Waveform from '../components/Waveform';
import { LOUDNESS, MACRO_IDS, MACRO_INFO, MODE_TARGETS, PRESETS, resolveMacros, type MacroId } from '@/lib/presets';
import { parseWav } from '@/lib/wav';
import type { Analysis, FromWorker, ToWorker } from '@/lib/master.worker';

const PREVIEW_SECONDS = 15;
const SONG_LUFS = -9; // studio default for music: a release-level master
const signInRequired = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
type Side = 'original' | 'mastered';
type Track = { name: string; duration: number; sampleRate: number; peaks: number[]; lufs: number };
type Stats = { lufs: number; originalLufs: number; peak: number };

const fmt = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : '–');
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function peaksOf(channel: Float32Array, n = 240): number[] {
  const size = Math.max(1, Math.floor(channel.length / n));
  const out = Array.from({ length: n }, (_, i) => {
    let max = 0;
    for (let j = i * size; j < Math.min(channel.length, (i + 1) * size); j++) max = Math.max(max, Math.abs(channel[j]));
    return max;
  });
  const top = Math.max(...out, 1e-6);
  return out.map((v) => v / top);
}

export default function Studio() {
  const t = useT();
  const [track, setTrack] = useState<Track | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const [targetLufs, setTargetLufs] = useState<number>(SONG_LUFS);
  const [analysis, setAnalysis] = useState<{ before: Analysis; after: Analysis } | null>(null);
  const [inputGainDb, setInputGainDb] = useState(0);
  const [macros, setMacros] = useState(() => resolveMacros(PRESETS[0].id));
  const [start, setStart] = useState(0);
  const [side, setSide] = useState<Side>('mastered');
  const [playing, setPlaying] = useState(false);
  const [matched, setMatched] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const [full, setFull] = useState<(Stats & { wav: Uint8Array }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [help, setHelp] = useState<MacroId | null>(null);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioRef = useRef<{ channels: Float32Array[]; sampleRate: number; name: string } | null>(null);
  const buffersRef = useRef<Partial<Record<Side, AudioBuffer>>>({});
  const nodeRef = useRef<{ src: AudioBufferSourceNode; gain: GainNode } | null>(null);
  const clockRef = useRef({ startedAt: 0, offset: 0 });
  const jobRef = useRef({ gen: 0, busy: false, dirty: false });

  // Latest values for callbacks that outlive a render.
  const paramsRef = useRef({ inputGainDb, targetLufs, macros });
  paramsRef.current = { inputGainDb, targetLufs, macros };
  const stateRef = useRef({ side, playing, matched, start, stats });
  stateRef.current = { side, playing, matched, start, stats };

  const send = (msg: ToWorker) => workerRef.current?.postMessage(msg);

  const excerptPosition = useCallback((): number | null => {
    const ctx = ctxRef.current;
    const buf = buffersRef.current.original;
    if (!ctx || !buf || !nodeRef.current) return null;
    return (clockRef.current.offset + ctx.currentTime - clockRef.current.startedAt) % buf.duration;
  }, []);

  function halt() {
    const node = nodeRef.current;
    const ctx = ctxRef.current;
    if (!node || !ctx) return;
    node.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.008);
    node.src.stop(ctx.currentTime + 0.05);
    nodeRef.current = null;
  }

  // Start (or swap) the looping excerpt at the same position, with a short crossfade.
  function startSide(next: Side) {
    const ctx = ctxRef.current;
    const buf = buffersRef.current[next];
    if (!ctx || !buf || !analyserRef.current) return;
    void ctx.resume();
    const offset = (excerptPosition() ?? clockRef.current.offset) % buf.duration;
    halt();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = ctx.createGain();
    const { matched: match, stats: s } = stateRef.current;
    let level = 1;
    if (match && s && Number.isFinite(s.lufs) && Number.isFinite(s.originalLufs)) {
      const quietest = Math.min(s.lufs, s.originalLufs);
      level = Math.pow(10, (quietest - (next === 'mastered' ? s.lufs : s.originalLufs)) / 20);
    }
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(level, ctx.currentTime, 0.008);
    src.connect(gain).connect(analyserRef.current);
    src.start(0, offset);
    nodeRef.current = { src, gain };
    clockRef.current = { startedAt: ctx.currentTime, offset };
  }

  function togglePlay() {
    if (playing) {
      clockRef.current.offset = excerptPosition() ?? 0;
      halt();
      setPlaying(false);
    } else {
      startSide(side);
      setPlaying(true);
    }
  }

  function toBuffer(channels: Float32Array[], sampleRate: number): AudioBuffer {
    const buf = ctxRef.current!.createBuffer(channels.length, channels[0].length, sampleRate);
    channels.forEach((c, i) => buf.getChannelData(i).set(c));
    return buf;
  }

  function requestPreview() {
    const job = jobRef.current;
    if (job.busy) {
      job.dirty = true;
      return;
    }
    job.busy = true;
    setRendering(true);
    send({ type: 'render', gen: job.gen, full: false, start: stateRef.current.start, length: PREVIEW_SECONDS, params: paramsRef.current });
  }

  function onWorker(msg: FromWorker) {
    const job = jobRef.current;
    const audio = audioRef.current;
    if (msg.gen !== job.gen || !audio) return;
    if (msg.type === 'error') {
      job.busy = false;
      setError(msg.message);
      setLoading(null);
      setRendering(false);
      setExporting(false);
      return;
    }
    if (msg.type === 'loaded') {
      setLoading(null);
      setTrack({
        name: audio.name,
        duration: audio.channels[0].length / audio.sampleRate,
        sampleRate: audio.sampleRate,
        peaks: peaksOf(audio.channels[0]),
        lufs: msg.lufs,
      });
      return;
    }
    if (msg.full) {
      setExporting(false);
      setFull({ wav: msg.wav!, lufs: msg.lufs, originalLufs: msg.originalLufs, peak: msg.peak });
      return;
    }
    job.busy = false;
    const next = { lufs: msg.lufs, originalLufs: msg.originalLufs, peak: msg.peak };
    const from = Math.floor(stateRef.current.start * audio.sampleRate);
    const length = msg.channels[0].length;
    buffersRef.current = {
      original: toBuffer(audio.channels.map((c) => c.slice(from, from + length)), audio.sampleRate),
      mastered: toBuffer(msg.channels, audio.sampleRate),
    };
    stateRef.current.stats = next;
    setStats(next);
    setAnalysis({ before: msg.before, after: msg.after });
    if (stateRef.current.playing) startSide(stateRef.current.side);
    if (job.dirty) {
      job.dirty = false;
      requestPreview();
    } else setRendering(false);
  }
  const onWorkerRef = useRef(onWorker);
  onWorkerRef.current = onWorker;

  useEffect(() => {
    const worker = new Worker(new URL('../../lib/master.worker.ts', import.meta.url));
    worker.onmessage = (e: MessageEvent<FromWorker>) => onWorkerRef.current(e.data);
    workerRef.current = worker;
    return () => {
      worker.terminate();
      nodeRef.current?.src.stop();
      void ctxRef.current?.close();
      ctxRef.current = null;
    };
  }, []);

  // Re-render the preview shortly after any setting changes.
  useEffect(() => {
    if (!track) return;
    setFull(null);
    const timer = setTimeout(requestPreview, 120);
    return () => clearTimeout(timer);
  }, [track, inputGainDb, targetLufs, macros, start]); // eslint-disable-line react-hooks/exhaustive-deps

  async function load(file: File) {
    halt();
    setPlaying(false);
    setError(null);
    setTrack(null);
    setStats(null);
    setAnalysis(null);
    setFull(null);
    setStart(0);
    setLoading(file.name);
    clockRef.current = { startedAt: 0, offset: 0 };
    buffersRef.current = {};
    const gen = jobRef.current.gen + 1;
    jobRef.current = { gen, busy: false, dirty: false };
    try {
      let ctx = ctxRef.current;
      if (!ctx) {
        ctx = new AudioContext();
        const node = ctx.createAnalyser();
        node.fftSize = 4096;
        node.smoothingTimeConstant = 0.75;
        node.connect(ctx.destination);
        ctxRef.current = ctx;
        analyserRef.current = node;
        setAnalyser(node);
      }
      const bytes = await file.arrayBuffer();
      let channels: Float32Array[];
      let sampleRate: number;
      try {
        ({ channels, sampleRate } = parseWav(new Uint8Array(bytes)));
      } catch {
        const decoded = await ctx.decodeAudioData(bytes.slice(0));
        channels = Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i).slice());
        sampleRate = decoded.sampleRate;
      }
      if (gen !== jobRef.current.gen) return;
      channels = channels.slice(0, 2);
      audioRef.current = { channels, sampleRate, name: file.name };
      send({ type: 'load', gen, channels, sampleRate });
    } catch {
      setLoading(null);
      setError('This file could not be read as audio. Try a WAV, MP3, FLAC or M4A.');
    }
  }

  function choosePreset(id: string) {
    const p = PRESETS.find((x) => x.id === id)!;
    // Keep the chosen loudness when switching between music styles.
    if (p.mode !== PRESETS.find((x) => x.id === presetId)!.mode) setTargetLufs(p.mode === 'song' ? SONG_LUFS : MODE_TARGETS[p.mode]);
    setPresetId(id);
    setMacros(resolveMacros(id));
  }

  function chooseSide(next: Side) {
    setSide(next);
    if (playing) startSide(next);
  }

  function chooseMatched(value: boolean) {
    setMatched(value);
    stateRef.current.matched = value;
    if (playing) startSide(side);
  }

  function exportFull() {
    setExporting(true);
    setFull(null);
    send({ type: 'render', gen: jobRef.current.gen, full: true, start: 0, length: 0, params: paramsRef.current });
  }

  function download() {
    if (!full || !track) return;
    const url = URL.createObjectURL(new Blob([full.wav.buffer as ArrayBuffer], { type: 'audio/wav' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${track.name.replace(/\.[^.]+$/, '')}.mastered.wav`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const resting = resolveMacros(presetId);

  return (
    <div
      className="studio"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const f = e.dataTransfer.files[0];
        if (f) void load(f);
      }}
    >
      <section className={`stage ${track ? '' : 'empty'} ${dragOver ? 'over' : ''}`}>
        <div className="stage-head">
          <img src="/producer.jpg" alt="" className="avatar" />
          <div>
            <h1>{track ? track.name : t('Drop your mix here')}</h1>
            <p className="lede">
              {track
                ? t('{clock}, {khz} kHz, {lufs} LUFS as loaded', { clock: clock(track.duration), khz: (track.sampleRate / 1000).toFixed(1), lufs: fmt(track.lufs) })
                : t('Hear it mastered while you turn the knobs. Your audio stays on this computer.')}
            </p>
          </div>
          <label className={`key ${track ? '' : 'primary'}`}>
            {loading ? t('Reading {name}…', { name: loading }) : track ? t('Load another track') : t('Choose a track')}
            <input
              type="file"
              accept="audio/*,.wav,.mp3,.flac,.m4a,.aif,.aiff"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void load(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>
        {track && <Visualizer analyser={playing ? analyser : null} mastered={side === 'mastered'} />}
        {error && <p className="error" role="alert">{t(error)}</p>}
      </section>

      {track && (
        <section className="deck" aria-label={t('Preview')}>
          <Waveform
            peaks={track.peaks}
            duration={track.duration}
            start={start}
            length={PREVIEW_SECONDS}
            onStart={setStart}
            position={excerptPosition}
          />
          <div className="transport">
            <button className="key primary" onClick={togglePlay} disabled={!stats}>
              {playing ? t('Pause') : t('Play preview')}
            </button>
            <div className="switch" role="group" aria-label={t('Compare')}>
              <button aria-pressed={side === 'original'} className="a" onClick={() => chooseSide('original')}>{t('Original')}</button>
              <button aria-pressed={side === 'mastered'} className="b" onClick={() => chooseSide('mastered')}>{t('Mastered')}</button>
            </div>
            <label className="check">
              <input type="checkbox" checked={matched} onChange={(e) => chooseMatched(e.target.checked)} />
              {t('Match loudness')}
            </label>
            <p className="readout" aria-live="polite">
              {rendering || !stats ? t('Updating preview…') : t('Preview {lufs} LUFS, peak {peak} dB', { lufs: fmt(stats.lufs), peak: fmt(stats.peak) })}
            </p>
          </div>
        </section>
      )}

      {track && analysis && (
        <section className="panel">
          <Changes before={analysis.before} after={analysis.after} />
        </section>
      )}

      <div className="console">
        <section className="rack" aria-label={t('Sound')}>
          <h2>{t('Sound')}</h2>
          <div className="presets" role="group" aria-label={t('Style')}>
            {PRESETS.map((p) => (
              <button key={p.id} className="key" aria-pressed={presetId === p.id} title={t(p.description)} onClick={() => choosePreset(p.id)}>
                {t(p.name)}
              </button>
            ))}
          </div>

          <div className="knobs">
            {MACRO_IDS.map((id) => (
              <div key={id} onPointerEnter={() => setHelp(id)} onFocus={() => setHelp(id)}>
                <Knob
                  label={t(MACRO_INFO[id].label)}
                  hint={t(MACRO_INFO[id].does)}
                  value={macros[id]}
                  resetTo={resting[id]}
                  onChange={(v) => setMacros((m) => ({ ...m, [id]: v }))}
                />
              </div>
            ))}
          </div>
          <p className="knob-help" aria-hidden="true">
            {help ? (
              <>
                <strong>{t(MACRO_INFO[help].label)}.</strong> {t(MACRO_INFO[help].does)}
              </>
            ) : (
              t('Drag a knob up or down. Double-click it to return to the style’s setting.')
            )}
          </p>

          <div className="faders">
            <label>
              <span>{t('Input gain')} <output>{inputGainDb > 0 ? '+' : ''}{inputGainDb} dB</output></span>
              <input type="range" min={-12} max={12} step={0.5} value={inputGainDb} onChange={(e) => setInputGainDb(Number(e.target.value))} />
            </label>
          </div>
        </section>

        <section className="target" aria-label={t('Loudness')}>
          <h2>{t('Loudness')}</h2>
          <div className="targets" role="group" aria-label={t('Loudness')}>
            {LOUDNESS.map((l) => (
              <button key={l.label} aria-pressed={targetLufs === l.lufs} title={t(l.use)} onClick={() => setTargetLufs(l.lufs)}>
                <strong>{l.lufs}</strong>
                <span>{t(l.label)}</span>
                <small>{t(l.use)}</small>
              </button>
            ))}
          </div>
          <div className="faders">
            <label>
              <span>{t('Exact loudness')} <output>{targetLufs} LUFS</output></span>
              <input type="range" min={-24} max={-6} step={0.5} value={targetLufs} onChange={(e) => setTargetLufs(Number(e.target.value))} />
            </label>
          </div>
          <p className="muted">{t('Spotify turns louder masters down to about -14 on playback. Turn off “Match loudness” to hear the full level.')}</p>
        </section>
      </div>

      <section className="export">
        {signInRequired ? (
          <>
            <Show when="signed-in">
        <button className="key primary big" onClick={exportFull} disabled={!track || exporting}>
          {exporting ? t('Mastering the full track…') : t('Master full track')}
        </button>
            </Show>
            <Show when="signed-out">
              <SignInButton mode="modal">
                <button className="key primary big">{t('Sign in to master the full track')}</button>
              </SignInButton>
            </Show>
          </>
        ) : (
        <button className="key primary big" onClick={exportFull} disabled={!track || exporting}>
          {exporting ? t('Mastering the full track…') : t('Master full track')}
        </button>
        )}
        {!track && <p className="muted">{t('Load a track first.')}</p>}
        {full && (
          <div className="result" role="status">
            <p>{t('Mastered at {lufs} LUFS with a peak of {peak} dB.', { lufs: fmt(full.lufs), peak: fmt(full.peak) })}</p>
            {signInRequired ? <Download save={download} /> : <button className="key" onClick={download}>{t('Download WAV (24-bit)')}</button>}
          </div>
        )}
      </section>
    </div>
  );
}
