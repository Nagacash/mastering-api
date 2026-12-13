'use client';

import { useEffect, useRef } from 'react';

type Props = {
  peaks: number[];
  duration: number;
  start: number;
  length: number;
  onStart: (s: number) => void;
  position: () => number | null; // seconds into the excerpt while playing
};

// Whole-track waveform. The lit window is the part you are previewing; click or drag to move it.
export default function Waveform({ peaks, duration, start, length, onStart, position }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const positionRef = useRef(position);
  positionRef.current = position;

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const dpr = window.devicePixelRatio;
      const w = Math.round(el.clientWidth * dpr);
      const h = Math.round(el.clientHeight * dpr);
      if (el.width !== w || el.height !== h) {
        el.width = w;
        el.height = h;
      }
      const g = el.getContext('2d');
      if (!g) return;
      g.clearRect(0, 0, w, h);
      const from = (start / duration) * w;
      const span = (Math.min(length, duration) / duration) * w;
      g.fillStyle = 'rgba(201, 180, 112, 0.28)';
      g.fillRect(from, 0, span, h);
      const step = w / peaks.length;
      peaks.forEach((p, i) => {
        const x = i * step;
        g.fillStyle = x >= from && x <= from + span ? '#141414' : '#c6c6c0';
        const bar = Math.max(dpr, p * h * 0.92);
        g.fillRect(x, (h - bar) / 2, Math.max(1, step * 0.65), bar);
      });
      const pos = positionRef.current();
      if (pos !== null) {
        g.fillStyle = '#8a6d1f';
        g.fillRect(((start + pos) / duration) * w, 0, 2 * dpr, h);
      }
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [peaks, duration, start, length]);

  const max = Math.max(0, duration - length);
  return (
    <div className="waveform">
      <canvas ref={canvas} />
      <input
        type="range"
        aria-label="Preview starts at (seconds)"
        min={0}
        max={duration}
        step={0.5}
        value={start}
        onChange={(e) => onStart(Math.min(max, Number(e.target.value)))}
      />
    </div>
  );
}
