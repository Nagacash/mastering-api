import { ApiError } from './errors';
import { db, supabaseEnabled } from './supabase';

// Per-account sliding window (60 s). Postgres RPC with Supabase, otherwise in memory.
export const LIMITS = { masters: 12, uploads: 60, status: 240 } as const;
export type Bucket = keyof typeof LIMITS;

const hits = new Map<string, number[]>();
const WINDOW_MS = 60_000;

function limited(bucket: Bucket, retryAfter: number) {
  return new ApiError(
    429,
    'rate_limited',
    `Rate limit exceeded for ${bucket} (${LIMITS[bucket]} per minute).`,
    `Wait ${retryAfter} seconds (Retry-After) and retry.`,
    { 'Retry-After': String(retryAfter) },
  );
}

export async function rateLimit(accountId: string, bucket: Bucket, now = Date.now()): Promise<void> {
  if (supabaseEnabled) {
    const { data, error } = await db().rpc('rate_limit_hit', {
      p_account: accountId,
      p_bucket: bucket,
      p_limit: LIMITS[bucket],
      p_window_seconds: WINDOW_MS / 1000,
    });
    if (error) throw new Error(`rate limit: ${error.message}`);
    const row = (data as { allowed: boolean; retry_after: number }[])[0];
    if (!row.allowed) throw limited(bucket, row.retry_after);
    return;
  }
  const key = `${accountId}:${bucket}`;
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMITS[bucket]) {
    hits.set(key, recent);
    throw limited(bucket, Math.max(1, Math.ceil((recent[0] + WINDOW_MS - now) / 1000)));
  }
  recent.push(now);
  hits.set(key, recent);
}
