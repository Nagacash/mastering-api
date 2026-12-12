import { dashboard } from '@/lib/dashboard';
import { db } from '@/lib/supabase';

// Revokes a key belonging to the signed-in account.
export const DELETE = dashboard<{ params: Promise<{ id: string }> }>(async (_req, acct, ctx) => {
  const { id } = await ctx.params;
  const res = await db().from('api_keys').update({ revoked_at: new Date().toISOString() }).eq('id', id).eq('account_id', acct.id);
  if (res.error) throw new Error(res.error.message);
  return new Response(null, { status: 204 });
});
