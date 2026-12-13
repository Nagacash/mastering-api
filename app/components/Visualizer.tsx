'use client';

import { useEffect, useRef } from 'react';

const BARS = 72;

// Live spectrum. Its colours show which side you are hearing.
export default function Visualizer({ analyser, mastered }: { analyser: AnalyserNode | null; mastered: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef({ analyser, mastered });
  live.current = { analyser, mastered };

  useEffect(() => {
    const el = canvas.current;
    const g = el?.getContext('2d');
    if (!el || !g) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const freq = new Uint8Array(2048);
    const heights = new Float32Array(BARS);
    let frame = 0;
    const draw = (t: number) => {
      frame = requestAnimationFrame(draw);
      const dpr = Math.min(window.devicePixelRatio, 2);
      const w = Math.floor(el.clientWidth * dpr);
      const h = Math.floor(el.clientHeight * dpr);
      if (el.width !== w || el.height !== h) {
        el.width = w;
        el.height = h;
      }
      const { analyser: an, mastered: after } = live.current;
      an?.getByteFrequencyData(freq);
      const fill = g.createLinearGradient(0, 0, w, 0);
      const stops = after ? ['#3a1053', '#7a3cf0', '#ff5d7a', '#ffad7a'] : ['#8d819f', '#b3a9c2', '#cfc6da', '#e2dbe9'];
      stops.forEach((c, i) => fill.addColorStop(i / 3, c));
      g.clearRect(0, 0, w, h);
      g.fillStyle = fill;
      const step = w / BARS;
      for (let i = 0; i < BARS; i++) {
        const bin = an ? Math.min(an.frequencyBinCount - 1, Math.floor(2 * Math.pow(an.frequencyBinCount / 3, i / (BARS - 1)))) : 0;
        const level = an ? Math.pow(freq[bin] / 255, 2) : 0;
        const wave = still ? 0.18 : 0.18 + 0.12 * Math.sin(t / 600 + i * 0.28) * Math.sin(t / 1700 + i * 0.09);
        const goal = an ? 0.03 + level * 0.97 : wave;
        heights[i] += (goal - heights[i]) * (goal > heights[i] ? 0.55 : 0.1);
        const bar = Math.max(step * 0.5, heights[i] * h);
        g.beginPath();
        g.roundRect(i * step + step * 0.22, (h - bar) / 2, step * 0.56, bar, step);
        g.fill();
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);

  return <canvas ref={canvas} className="visualizer" aria-hidden="true" />;
}
