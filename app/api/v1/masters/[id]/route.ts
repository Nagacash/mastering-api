import { authenticate } from '@/lib/auth';
import { api } from '@/lib/handler';
import { ApiError } from '@/lib/errors';
import { rateLimit } from '@/lib/ratelimit';
import { publicJob } from '@/lib/jobs';
import { repo } from '@/lib/store';

export const GET = api<{ params: Promise<{ id: string }> }>(async (req, ctx) => {
  const acct = await authenticate(req);
  await rateLimit(acct.id, 'status');
  const { id } = await ctx.params;
  const job = await repo.getJob(id);
  if (!job || job.accountId !== acct.id) {
    throw new ApiError(404, 'not_found', 'Master not found.', 'Check the ID returned by POST /api/v1/masters.');
  }
  return Response.json(publicJob(job));
});
