// Deletes stored audio so it does not pile up on the storage bill.
import { db, supabaseEnabled } from './supabase';

// Masters live 5 minutes. Inputs get longer, so an upload is not removed before it is used.
const LIMITS = { 'mastered-exports': 5 * 60, 'raw-uploads': 30 * 60 };

export async function cleanup(): Promise<void> {
  if (!supabaseEnabled) return;
  for (const [bucket, age] of Object.entries(LIMITS)) {
    const { data, error } = await db().rpc('expired_objects', { p_bucket: bucket, p_age_seconds: age });
    if (error) throw new Error(`cleanup ${bucket}: ${error.message}`);
    const names = (data as { name: string }[]).map((o) => o.name);
    if (names.length === 0) continue;
    const removed = await db().storage.from(bucket).remove(names);
    if (removed.error) throw new Error(`cleanup ${bucket}: ${removed.error.message}`);
  }
}
