// Pure module: safe to import from server routes and client components.

export const MACRO_IDS = [
  'clean',
  'bass',
  'loud',
  'turbo',
  'midFocus',
  'wide',
  'dynamics',
  'analog',
  'memory',
] as const;

export type MacroId = (typeof MACRO_IDS)[number];
export type Mode = 'song' | 'podcast' | 'film';

export const MODE_TARGETS: Record<Mode, number> = { song: -14, podcast: -16, film: -24 };

// Neutral: 50 on every macro, except clean=100 (no coloration).
const NEUTRAL: Record<MacroId, number> = {
  clean: 100,
  bass: 50,
  loud: 50,
  turbo: 50,
  midFocus: 50,
  wide: 50,
  dynamics: 50,
  analog: 50,
  memory: 50,
};

export type Preset = {
  id: string;
  name: string;
  description: string;
  mode: Mode;
  macros: Partial<Record<MacroId, number>>;
};

export const PRESETS: Preset[] = [
  { id: 'song-clean', name: 'Clean Song', description: 'Transparent level and loudness, no coloration.', mode: 'song', macros: {} },
  { id: 'song-warm', name: 'Warm Analog', description: 'Gentle saturation and a fuller low end.', mode: 'song', macros: { analog: 70, bass: 58, clean: 40 } },
  { id: 'song-loud', name: 'Loud Streaming', description: 'Push density and loudness with controlled dynamics.', mode: 'song', macros: { loud: 75, dynamics: 40, wide: 55 } },
  { id: 'podcast-voice', name: 'Podcast Voice', description: 'Forward speech presence, tight dynamics, narrow image.', mode: 'podcast', macros: { midFocus: 62, dynamics: 65, bass: 45, wide: 40 } },
  { id: 'film-dialogue', name: 'Film Dialogue', description: 'Dialogue clarity with a wide, cinematic stereo field.', mode: 'film', macros: { dynamics: 60, midFocus: 58, wide: 55 } },
];

export function getPreset(id: string): Preset | undefined {
  return PRESETS.find((p) => p.id === id);
}

export type MacroOverrides = {
  trims?: Partial<Record<MacroId, number>>; // offsets from the preset value, -50..50
  absolute?: Partial<Record<MacroId, number>>; // overrides, 0..100
};

export function resolveMacros(presetId: string, o: MacroOverrides = {}): Record<MacroId, number> {
  const preset = getPreset(presetId);
  const base = { ...NEUTRAL, ...(preset?.macros ?? {}) };
  const out = {} as Record<MacroId, number>;
  for (const id of MACRO_IDS) {
    const abs = o.absolute?.[id];
    if (abs !== undefined) out[id] = abs;
    else out[id] = Math.min(100, Math.max(0, base[id] + (o.trims?.[id] ?? 0)));
  }
  return out;
}
