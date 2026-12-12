// Server-only Supabase client (service role). Never import this from a client component.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const supabaseEnabled = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);

// 50 MB is the Supabase free plan's per-file limit. Raise it if the plan allows more.
export const MAX_UPLOAD_BYTES = Number(process.env.MAX_UPLOAD_BYTES ?? 50 * 1024 * 1024);

let client: SupabaseClient | null = null;

export function db(): SupabaseClient {
  client ??= createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
