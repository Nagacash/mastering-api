import { authenticate } from '@/lib/auth';
import { api } from '@/lib/handler';
import { ApiError } from '@/lib/errors';
import { rateLimit } from '@/lib/ratelimit';
import { downloadSecondsLeft } from '@/lib/jobs';
import { repo } from '@/lib/store';

// Masters expire after 5 minutes. Supabase mode redirects to a signed URL; memory mode streams the WAV.
export const GET = api<{ params: Promise<{ id: string }> }>(async (req, ctx) => {
  const acct = await authenticate(req);
  await rateLimit(acct.id, 'status');
  const { id } = await ctx.params;
  const job = await repo.getJob(id);
  if (!job || job.accountId !== acct.id) {
    throw new ApiError(404, 'not_found', 'Master not found.', 'Check the ID returned by POST /api/v1/masters.');
  }
  if (job.status !== 'done') {
    throw new ApiError(409, 'not_ready', `Master is ${job.status}.`, 'Poll GET /api/v1/masters/:id until status is "done".');
  }
  const left = downloadSecondsLeft(job);
  if (!left) throw new ApiError(410, 'expired', 'This master has been deleted.', 'Masters are kept for 5 minutes. Submit the file again.');
  const url = await repo.outputUrl(id, left);
  if (url) return Response.redirect(url, 302);
  const bytes = await repo.getOutput(id);
  if (!bytes) throw new ApiError(404, 'not_found', 'Output missing.', 'Contact support with the master ID.');
  return new Response(bytes as BodyInit, {
    headers: {
      'Content-Type': 'audio/wav',
      'Content-Disposition': `attachment; filename="${id}.wav"`,
      'Cache-Control': 'private, no-store',
    },
  });
});
