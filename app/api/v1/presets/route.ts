import { api } from '@/lib/handler';
import { MODE_TARGETS, PRESETS } from '@/lib/presets';

// Public: no key required.
export const GET = api(async () =>
  Response.json({
    data: PRESETS.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      mode: p.mode,
      targetLufs: MODE_TARGETS[p.mode],
      macros: p.macros,
    })),
  }),
);
