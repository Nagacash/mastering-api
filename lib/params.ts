import { ApiError } from './errors';
import { MACRO_IDS, MODE_TARGETS, getPreset, resolveMacros, type MacroId, type Mode } from './presets';

export type Params = {
  presetId: string;
  mode: Mode;
  targetLufs: number;
  inputGainDb: number;
  macros: Record<MacroId, number>;
};

const bad = (message: string, hint: string) => new ApiError(422, 'validation_failed', message, hint);

function num(v: unknown, name: string, min: number, max: number): number | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < min || n > max) {
    throw bad(`${name} must be a number between ${min} and ${max}.`, `Set ${name} to a value in [${min}, ${max}].`);
  }
  return n;
}

function obj(v: unknown, name: string): Record<string, unknown> {
  if (v === undefined || v === null || v === '') return {};
  if (typeof v === 'string') {
    try {
      const parsed = JSON.parse(v);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch {
      /* fall through */
    }
    throw bad(`${name} must be a JSON object.`, `Send ${name} as a JSON object, e.g. {"bass": 60}.`);
  }
  if (typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
  throw bad(`${name} must be a JSON object.`, `Send ${name} as a JSON object, e.g. {"bass": 60}.`);
}

// Accepts multipart fields (strings) or a JSON body (typed values).
export function parseParams(f: Record<string, unknown>): Params {
  const presetId = typeof f.preset === 'string' ? f.preset : typeof f.presetId === 'string' ? f.presetId : 'song-clean';
  const preset = getPreset(presetId);
  if (!preset) {
    throw new ApiError(422, 'unknown_preset', `Unknown preset "${presetId}".`, 'List valid IDs with GET /api/v1/presets.');
  }

  const modeRaw = (f.mode as string | undefined) ?? preset.mode;
  if (modeRaw !== 'song' && modeRaw !== 'podcast' && modeRaw !== 'film') {
    throw bad('mode must be song, podcast or film.', 'Use mode "song", "podcast" (-16 LUFS) or "film" (-24 LUFS).');
  }
  const mode = modeRaw as Mode;

  const targetLufs = num(f.targetLufs, 'targetLufs', -24, -2) ?? MODE_TARGETS[mode];
  const inputGainDb = num(f.inputGainDb, 'inputGainDb', -24, 24) ?? 0;

  const trimsIn = obj(f.macroTrims, 'macroTrims');
  const absIn = obj(f.macrosAbsolute, 'macrosAbsolute');
  const trims: Partial<Record<MacroId, number>> = {};
  const absolute: Partial<Record<MacroId, number>> = {};
  for (const [k, v] of Object.entries(trimsIn)) {
    if (!(MACRO_IDS as readonly string[]).includes(k)) throw bad(`Unknown macro "${k}".`, `Valid macros: ${MACRO_IDS.join(', ')}.`);
    trims[k as MacroId] = num(v, `macroTrims.${k}`, -50, 50)!;
  }
  for (const [k, v] of Object.entries(absIn)) {
    if (!(MACRO_IDS as readonly string[]).includes(k)) throw bad(`Unknown macro "${k}".`, `Valid macros: ${MACRO_IDS.join(', ')}.`);
    absolute[k as MacroId] = num(v, `macrosAbsolute.${k}`, 0, 100)!;
  }

  return { presetId, mode, targetLufs, inputGainDb, macros: resolveMacros(presetId, { trims, absolute }) };
}
