import { dashboard } from '@/lib/dashboard';
import { ApiError } from '@/lib/errors';
import { repo } from '@/lib/store';
import { db } from '@/lib/supabase';

export const GET = dashboard(async (_req, acct) => {
  const keys = await db()
    .from('api_keys')
    .select('id, key_prefix, created_at')
    .eq('account_id', acct.id)
    .is('revoked_at', null)
    .order('created_at', { ascending: false });
  if (keys.error) throw new Error(keys.error.message);
  const jobs = await repo.listJobs(acct.id, 10);
  return Response.json({
    balanceMinutes: Number(acct.balance_minutes),
    spendCapMinutes: Number(acct.monthly_spend_cap_minutes),
    usedThisMonthMinutes: await repo.usedThisMonth(acct.id),
    webhookSecret: acct.webhook_secret,
    mastersLeft: acct.masters_left,
    isAdmin: acct.is_admin,
    keys: keys.data,
    masters: jobs.map((j) => ({ id: j.id, status: j.status, presetId: j.presetId, billedMinutes: j.billedMinutes, createdAt: j.createdAt })),
  });
});

// Set the monthly spend cap.
export const PATCH = dashboard(async (req, acct) => {
  const body = (await req.json().catch(() => null)) as { spendCapMinutes?: unknown } | null;
  const cap = Number(body?.spendCapMinutes);
  if (!Number.isFinite(cap) || cap < 0 || cap > 100000) {
    throw new ApiError(422, 'validation_failed', 'Spend cap must be 0 to 100000 minutes.', 'Send { "spendCapMinutes": 600 }.');
  }
  const res = await db().from('accounts').update({ monthly_spend_cap_minutes: cap }).eq('id', acct.id);
  if (res.error) throw new Error(res.error.message);
  return Response.json({ ok: true });
});
