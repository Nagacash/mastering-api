// Pure module: safe to import from server routes and client components.

export const MACRO_IDS = [
  'balance',
  'clean',
  'bass',
  'loud',
  'turbo',
  'smooth',
  'midFocus',
  'wide',
  'dynamics',
  'analog',
  'memory',
] as const;

export type MacroId = (typeof MACRO_IDS)[number];
export type Mode = 'song' | 'podcast' | 'film';

export const MODE_TARGETS: Record<Mode, number> = { song: -14, podcast: -16, film: -24 };

// Loudness choices offered in the studio, loudest first.
export const LOUDNESS = [
  { label: 'Club', lufs: -7, use: 'DJ sets and club systems. Very dense.' },
  { label: 'Release', lufs: -9, use: 'A loud commercial master.' },
  { label: 'Loud', lufs: -11, use: 'Punchy, keeps more dynamics.' },
  { label: 'Spotify', lufs: -14, use: 'Matches Spotify and YouTube playback.' },
  { label: 'Apple Music', lufs: -16, use: 'Apple Music and podcasts.' },
  { label: 'Film', lufs: -24, use: 'Broadcast and film.' },
] as const;

export const MACRO_INFO: Record<MacroId, { label: string; does: string }> = {
  balance: { label: 'Auto tone', does: 'Measures your mix in six bands and evens out what sticks out or is missing.' },
  clean: { label: 'Clean', does: 'Cuts muddy low mids around 300 Hz, up to 8 dB.' },
  bass: { label: 'Bass', does: 'Lifts everything below 110 Hz, up to 10 dB.' },
  loud: { label: 'Loud', does: 'Clips peaks for a denser, harder sound.' },
  turbo: { label: 'Air', does: 'Brightens the top end above 8 kHz, up to 9 dB.' },
  midFocus: { label: 'Mid focus', does: 'Brings vocals and speech forward at 1.8 kHz, up to 8 dB.' },
  smooth: { label: 'Smooth', does: 'Tames harsh upper mids, up to 10 dB, only when they stick out.' },
  wide: { label: 'Width', does: 'Widens stereo mixes. Bass stays centred.' },
  dynamics: { label: 'Punch', does: 'Three-band compression that holds lows, mids and highs together.' },
  analog: { label: 'Analog', does: 'Tape saturation, a low bump and softer highs.' },
  memory: { label: 'Release', does: 'How slowly compression and limiting let go.' },
};

// Every macro is an amount: 0 = off, 100 = max.
const NEUTRAL: Record<MacroId, number> = {
  balance: 0,
  clean: 0,
  bass: 0,
  loud: 0,
  turbo: 0,
  smooth: 0,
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
  { id: 'song-clean', name: 'Clean', description: 'Balanced tone and level with a light touch.', mode: 'song', macros: { balance: 60, clean: 25, dynamics: 30 } },
  { id: 'song-warm', name: 'Warm analog', description: 'Tape saturation and a fuller low end.', mode: 'song', macros: { balance: 40, analog: 65, bass: 40, dynamics: 30, memory: 55 } },
  { id: 'song-loud', name: 'Loud', description: 'Dense, forward and wide.', mode: 'song', macros: { balance: 60, loud: 50, dynamics: 55, turbo: 30, smooth: 25, wide: 30 } },
  { id: 'song-club', name: 'Club bass', description: 'Big, tight low end that hits hard.', mode: 'song', macros: { balance: 40, bass: 70, clean: 35, dynamics: 50, loud: 30 } },
  { id: 'song-bright', name: 'Bright pop', description: 'Open top end, clear vocals and width.', mode: 'song', macros: { balance: 60, turbo: 60, smooth: 30, midFocus: 25, wide: 45, dynamics: 40 } },
  { id: 'podcast-voice', name: 'Podcast voice', description: 'Forward speech with even dynamics.', mode: 'podcast', macros: { balance: 50, midFocus: 55, dynamics: 70, clean: 60 } },
  { id: 'film-dialogue', name: 'Film dialogue', description: 'Clear dialogue with a wide stereo field.', mode: 'film', macros: { balance: 40, midFocus: 40, dynamics: 35, wide: 35, clean: 30 } },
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
