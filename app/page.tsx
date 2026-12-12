'use client';

import { useEffect, useRef, useState } from 'react';
import { MACRO_IDS, MODE_TARGETS, PRESETS, resolveMacros, type MacroId, type Mode } from '@/lib/presets';
import { processAudio } from '@/lib/dsp';
import { parseWav, writeWav } from '@/lib/wav';
import { isSyntheticTone } from '@/lib/probe';

const LABELS: Record<MacroId, string> = {
  clean: 'Clean',
  bass: 'Bass',
  loud: 'Loudness',
  turbo: 'Turbo',
  midFocus: 'Mid focus',
  wide: 'Stereo width',
  dynamics: 'Dynamics',
  analog: 'Analog warmth',
  memory: 'Memory',
};

type Which = 'original' | 'mastered';

export default function Studio() {
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const [mode, setMode] = useState<Mode>('song');
  const [targetLufs, setTargetLufs] = useState<number>(MODE_TARGETS.song);
  const [inputGainDb, setInputGainDb] = useState(0);
  const [macros, setMacros] = useState(() => resolveMacros(PRESETS[0].id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mastered, setMastered] = useState<Uint8Array | null>(null);
  const [playing, setPlaying] = useState<Which | null>(null);

  const ctxRef = useRef<AudioContext | null>(null);
  const srcRef = useRef<AudioBufferSourceNode | null>(null);
  const bufRef = useRef<{ original?: AudioBuffer; mastered?: AudioBuffer }>({});
  const clockRef = useRef({ startedAt: 0, offset: 0 });

  useEffect(() => () => {
    srcRef.current?.stop();
    ctxRef.current?.close();
  }, []);

  function choosePreset(id: string) {
    const p = PRESETS.find((x) => x.id === id)!;
    setPresetId(id);
    setMode(p.mode);
    setTargetLufs(MODE_TARGETS[p.mode]);
    setMacros(resolveMacros(id));
    setMastered(null);
  }

  function chooseMode(m: Mode) {
    setMode(m);
    setTargetLufs(MODE_TARGETS[m]);
  }

  async function master() {
    if (!file) return;
    setBusy(true);
    setError(null);
    setMastered(null);
    stop();
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const audio = parseWav(bytes);
      if (isSyntheticTone(audio.channels[0], audio.sampleRate)) {
        throw new Error('probe_blocked: pure synthetic test tones are not processed.');
      }
      const out = processAudio(audio.channels, audio.sampleRate, { inputGainDb, targetLufs, macros });
      const wav = writeWav(out, audio.sampleRate);
      setMastered(wav);

      const ctx = ctxRef.current ?? new AudioContext();
      ctxRef.current = ctx;
      bufRef.current = {
        original: await ctx.decodeAudioData(bytes.slice(0).buffer as ArrayBuffer),
        mastered: await ctx.decodeAudioData(wav.slice(0).buffer as ArrayBuffer),
      };
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Mastering failed.');
    } finally {
      setBusy(false);
    }
  }

  function stop() {
    srcRef.current?.stop();
    srcRef.current = null;
    setPlaying(null);
  }

  // A/B: switch sources at the same playback position.
  function play(which: Which) {
    const ctx = ctxRef.current;
    const buf = bufRef.current[which];
    if (!ctx || !buf) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;
    const elapsed = playing ? clockRef.current.offset + (now - clockRef.current.startedAt) : clockRef.current.offset;
    srcRef.current?.stop();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    const pos = elapsed % buf.duration;
    src.start(0, pos);
    src.onended = () => {
      if (srcRef.current === src) {
        srcRef.current = null;
        setPlaying(null);
      }
    };
    srcRef.current = src;
    clockRef.current = { startedAt: now, offset: pos };
    setPlaying(which);
  }

  function download() {
    if (!mastered || !file) return;
    const url = URL.createObjectURL(new Blob([mastered.buffer as ArrayBuffer], { type: 'audio/wav' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name.replace(/\.wav$/i, '') + '.mastered.wav';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="grid">
      <div>
        <h1>Mastering Studio</h1>
        <p className="muted">Processing runs in your browser. Nothing is uploaded. Use the API for server-side jobs.</p>
      </div>

      <div className="grid grid-2">
        <div className="panel">
          <h2>1. Audio</h2>
          <div
            className={`drop ${dragOver ? 'over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const f = e.dataTransfer.files[0];
              if (f) { setFile(f); setMastered(null); }
            }}
            onClick={() => document.getElementById('file-input')?.click()}
          >
            {file ? <span>{file.name}</span> : <span className="muted">Drop a WAV here, or click to choose</span>}
            <input
              id="file-input"
              type="file"
              accept=".wav,audio/wav"
              hidden
              onChange={(e) => { const f = e.target.files?.[0]; if (f) { setFile(f); setMastered(null); } }}
            />
          </div>

          <label htmlFor="preset">Preset</label>
          <select id="preset" value={presetId} onChange={(e) => choosePreset(e.target.value)}>
            {PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.id})</option>)}
          </select>

          <div className="grid grid-2" style={{ gap: 10 }}>
            <div>
              <label htmlFor="mode">Mode</label>
              <select id="mode" value={mode} onChange={(e) => chooseMode(e.target.value as Mode)}>
                <option value="song">song</option>
                <option value="podcast">podcast (-16)</option>
                <option value="film">film (-24)</option>
              </select>
            </div>
            <div>
              <label htmlFor="target">Target LUFS</label>
              <input id="target" type="number" min={-24} max={-2} step={0.5} value={targetLufs}
                onChange={(e) => setTargetLufs(Number(e.target.value))} />
            </div>
          </div>

          <label htmlFor="gain">Input gain trim (dB)</label>
          <input id="gain" type="number" min={-24} max={24} step={0.5} value={inputGainDb}
            onChange={(e) => setInputGainDb(Number(e.target.value))} />

          <div className="row" style={{ marginTop: 18 }}>
            <button onClick={master} disabled={!file || busy}>{busy ? 'Mastering…' : 'Master'}</button>
            {mastered && <button className="ghost" onClick={download}>Download WAV</button>}
          </div>
          {error && <p className="error">{error}</p>}
        </div>

        <div className="panel">
          <h2>2. Macros</h2>
          <div className="grid" style={{ gap: 12 }}>
            {MACRO_IDS.map((id) => (
              <div className="macro" key={id}>
                <span>{LABELS[id]}</span>
                <input type="range" min={0} max={100} value={macros[id]}
                  onChange={(e) => setMacros({ ...macros, [id]: Number(e.target.value) })} />
                <span className="muted">{macros[id]}</span>
              </div>
            ))}
          </div>
          <p className="muted" style={{ fontSize: '.8rem' }}>50 is neutral; clean 100 means no coloration. Memory is reserved and does not change the sound.</p>
        </div>
      </div>

      <div className="panel">
        <h2>3. A/B preview</h2>
        {mastered ? (
          <div className="row">
            <button className={`ghost ${playing === 'original' ? 'active' : ''}`} onClick={() => play('original')}>A · Original</button>
            <button className={`ghost ${playing === 'mastered' ? 'active' : ''}`} onClick={() => play('mastered')}>B · Mastered</button>
            <button className="ghost" onClick={stop} disabled={!playing}>Stop</button>
          </div>
        ) : (
          <p className="muted">Master a file to A/B it here.</p>
        )}
      </div>
    </div>
  );
}
