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

export const MACRO_INFO: Record<MacroId, { label: string; does: string }> = {
  clean: { label: 'Clean', does: 'Cuts muddy low mids around 300 Hz, up to 4 dB.' },
  bass: { label: 'Bass', does: 'Lifts everything below 100 Hz, up to 6 dB.' },
  loud: { label: 'Loud', does: 'Soft-clips peaks for a denser, harder sound.' },
  turbo: { label: 'Air', does: 'Brightens the top end above 9 kHz, up to 4 dB.' },
  midFocus: { label: 'Mid focus', does: 'Brings vocals and speech forward at 1.8 kHz.' },
  wide: { label: 'Width', does: 'Widens the stereo image. Bass stays centred.' },
  dynamics: { label: 'Punch', does: 'Compression that lets transients through, up to 3:1.' },
  analog: { label: 'Analog', does: 'Tape-style saturation and warmth.' },
  memory: { label: 'Release', does: 'How slowly compression and limiting let go.' },
};

// Every macro is an amount: 0 = off, 100 = max.
const NEUTRAL: Record<MacroId, number> = {
  clean: 0,
  bass: 0,
  loud: 0,
  turbo: 0,
  midFocus: 0,
  wide: 0,
  dynamics: 0,
  analog: 0,
  memory: 30,
};

export type Preset = {
  id: string;
  name: string;
  description: string;
  mode: Mode;
  macros: Partial<Record<MacroId, number>>;
};

export const PRESETS: Preset[] = [
  { id: 'song-clean', name: 'Clean', description: 'Level and loudness with a light touch.', mode: 'song', macros: { clean: 20, dynamics: 20 } },
  { id: 'song-warm', name: 'Warm analog', description: 'Gentle saturation and a fuller low end.', mode: 'song', macros: { analog: 45, bass: 30, dynamics: 25, memory: 50 } },
  { id: 'song-loud', name: 'Loud', description: 'Dense, forward and wide for streaming.', mode: 'song', macros: { loud: 55, dynamics: 35, turbo: 20, wide: 20 } },
  { id: 'podcast-voice', name: 'Podcast voice', description: 'Forward speech with even dynamics.', mode: 'podcast', macros: { midFocus: 45, dynamics: 55, clean: 60 } },
  { id: 'film-dialogue', name: 'Film dialogue', description: 'Clear dialogue with a wide stereo field.', mode: 'film', macros: { midFocus: 30, dynamics: 30, wide: 25, clean: 30 } },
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
