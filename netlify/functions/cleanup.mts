// Deletes stored audio so it does not pile up on the storage bill. Runs on the published site only.
import { createClient } from '@supabase/supabase-js';

// Masters live 5 minutes. Inputs get longer, so an upload is not removed before it is used.
const LIMITS = { 'mastered-exports': 5 * 60, 'raw-uploads': 30 * 60 };

export default async () => {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return;
  const db = createClient(url, key, { auth: { persistSession: false } });
  for (const [bucket, age] of Object.entries(LIMITS)) {
    const { data, error } = await db.rpc('expired_objects', { p_bucket: bucket, p_age_seconds: age });
    if (error) throw new Error(`cleanup ${bucket}: ${error.message}`);
    const names = (data as { name: string }[]).map((o) => o.name);
    if (names.length === 0) continue;
    const removed = await db.storage.from(bucket).remove(names);
    if (removed.error) throw new Error(`cleanup ${bucket}: ${removed.error.message}`);
  }
};

export const config = { schedule: '*/2 * * * *' };
