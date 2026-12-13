'use client';

import { useT } from './Lang';
import { useRef } from 'react';

const R = 30;
const SWEEP = 0.75 * 2 * Math.PI * R; // 270 degrees

type Props = {
  label: string;
  hint: string;
  value: number;
  resetTo: number;
  onChange: (v: number) => void;
};

// Rotary control: drag up or down, arrow keys, double-click to return to the preset value.
export default function Knob({ label, hint, value, resetTo, onChange }: Props) {
  const t = useT();
  const drag = useRef<{ y: number; value: number } | null>(null);
  const set = (v: number) => onChange(Math.round(Math.min(100, Math.max(0, v))));

  return (
    <div className="knob" title={hint}>
      <div
        className="dial"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-description={hint}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { y: e.clientY, value };
        }}
        onPointerMove={(e) => {
          if (drag.current) set(drag.current.value + (drag.current.y - e.clientY) * 0.7);
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onDoubleClick={() => onChange(resetTo)}
        onKeyDown={(e) => {
          const steps: Record<string, number> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 };
          const step = steps[e.key];
          if (step) set(value + step);
          else if (e.key === 'Home') onChange(0);
          else if (e.key === 'End') onChange(100);
          else return;
          e.preventDefault();
        }}
      >
        <svg viewBox="0 0 72 72" aria-hidden="true">
          <circle className="track" cx="36" cy="36" r={R} strokeDasharray={`${SWEEP} 999`} transform="rotate(135 36 36)" />
          {value > 0 && (
            <circle className="fill" cx="36" cy="36" r={R} strokeDasharray={`${(SWEEP * value) / 100} 999`} transform="rotate(135 36 36)" />
          )}
        </svg>
        <span className="cap" style={{ transform: `rotate(${value * 2.7 - 135}deg)` }} />
      </div>
      <span className="knob-label">{label}</span>
      <span className="knob-value">{value === 0 ? t('Off') : value}</span>
    </div>
  );
}
