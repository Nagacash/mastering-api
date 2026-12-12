import { authenticate } from '@/lib/auth';
import { api } from '@/lib/handler';
import { rateLimit } from '@/lib/ratelimit';
import { repo } from '@/lib/store';

export const GET = api(async (req) => {
  const acct = await authenticate(req);
  await rateLimit(acct.id, 'status');
  return Response.json({
    id: acct.id,
    balanceMinutes: acct.balanceMinutes,
    monthlySpendCapMinutes: acct.monthlySpendCapMinutes,
    usedThisMonthMinutes: await repo.usedThisMonth(acct.id),
  });
});
