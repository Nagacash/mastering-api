import { randomBytes } from 'node:crypto';
import { dashboard } from '@/lib/dashboard';
import { sha256 } from '@/lib/store';
import { db } from '@/lib/supabase';

// Creates a key. The full value is returned once; only its hash is stored.
export const POST = dashboard(async (_req, acct) => {
  const key = `bwb_live_${randomBytes(24).toString('base64url')}`;
  const res = await db().from('api_keys').insert({ account_id: acct.id, key_prefix: key.slice(0, 14), key_sha256: sha256(key) });
  if (res.error) throw new Error(res.error.message);
  return Response.json({ key }, { status: 201 });
});
