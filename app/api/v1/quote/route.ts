import { billedMinutes } from '@/lib/billing';
import { ApiError } from '@/lib/errors';
import { api } from '@/lib/handler';

const MAX_SECONDS = 4 * 3600;

// Public quote: GET /api/v1/quote?seconds=183 -> { billedMinutes: 3.05 }
export const GET = api(async (req) => {
  const raw = new URL(req.url).searchParams.get('seconds');
  const seconds = raw === null || raw === '' ? NaN : Number(raw);
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > MAX_SECONDS) {
    throw new ApiError(
      422,
      'validation_failed',
      `seconds must be a number greater than 0 and at most ${MAX_SECONDS}.`,
      'Pass the audio length in seconds, e.g. ?seconds=183.',
    );
  }
  return Response.json({ seconds, billedMinutes: billedMinutes(seconds), formula: 'round(seconds / 60, 2)' });
});
