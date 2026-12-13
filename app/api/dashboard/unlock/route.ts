import { dashboard } from '@/lib/dashboard';
import { ApiError } from '@/lib/errors';
import { db } from '@/lib/supabase';

// Spends one studio master before the browser hands over the file.
export const POST = dashboard(async (_req, acct) => {
  const res = await db().rpc('use_master', { p_account: acct.id });
  if (res.error) throw new Error(res.error.message);
  if (!res.data) throw new ApiError(402, 'no_masters_left', 'You have no masters left.', 'Buy a single master or a pack of 5.');
  return Response.json({ ok: true });
});
