import { ApiError } from './errors';

// Per-account sliding window (60 s). In-memory; the Supabase version will use a Postgres RPC.
export const LIMITS = { masters: 12, uploads: 60, status: 240 } as const;
export type Bucket = keyof typeof LIMITS;

const hits = new Map<string, number[]>();
const WINDOW_MS = 60_000;

export function rateLimit(accountId: string, bucket: Bucket, now = Date.now()): void {
  const key = `${accountId}:${bucket}`;
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMITS[bucket]) {
    const retryAfter = Math.max(1, Math.ceil((recent[0] + WINDOW_MS - now) / 1000));
    hits.set(key, recent);
    throw new ApiError(
      429,
      'rate_limited',
      `Rate limit exceeded for ${bucket} (${LIMITS[bucket]} per minute).`,
      `Wait ${retryAfter} seconds (Retry-After) and retry.`,
      { 'Retry-After': String(retryAfter) },
    );
  }
  recent.push(now);
  hits.set(key, recent);
}
