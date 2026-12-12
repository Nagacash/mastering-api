import { after } from 'next/server';
import { authenticate } from '@/lib/auth';
import { api } from '@/lib/handler';
import { ApiError } from '@/lib/errors';
import { rateLimit } from '@/lib/ratelimit';
import { parseParams } from '@/lib/params';
import { createJob, MAX_MULTIPART_BYTES, processJob, publicJob } from '@/lib/jobs';
import { repo } from '@/lib/store';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Create a mastering job. Returns 202 with status "processing" and renders after the response.
export const POST = api(async (req) => {
  const acct = await authenticate(req);
  await rateLimit(acct.id, 'masters');

  const ct = req.headers.get('content-type') ?? '';
  let fields: Record<string, unknown>;
  let input: Uint8Array;

  if (ct.includes('multipart/form-data')) {
    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) {
      throw new ApiError(422, 'validation_failed', 'Missing "file" field.', 'Send the WAV as multipart field "file".');
    }
    if (file.size > MAX_MULTIPART_BYTES) {
      throw new ApiError(
        413,
        'payload_too_large',
        'One-step uploads are limited to 4 MB.',
        'Upload with POST /api/v1/uploads, then send { "uploadId" } as JSON.',
      );
    }
    input = new Uint8Array(await file.arrayBuffer());
    fields = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === 'string'));
  } else if (ct.includes('application/json')) {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body.uploadId !== 'string') {
      throw new ApiError(422, 'validation_failed', 'JSON body must include "uploadId".', 'Mint an upload first.');
    }
    const bytes = await repo.getUpload(acct.id, body.uploadId);
    if (!bytes) {
      throw new ApiError(404, 'upload_not_found', 'Upload not found.', 'Check the uploadId, or mint a new upload.');
    }
    input = bytes;
    fields = body;
  } else {
    throw new ApiError(
      415,
      'unsupported_media_type',
      'Send multipart/form-data or application/json.',
      'Use multipart for files up to 4 MB, JSON { uploadId } for larger files.',
    );
  }

  const params = parseParams(fields);
  const webhookUrl = typeof fields.webhookUrl === 'string' && fields.webhookUrl ? fields.webhookUrl : null;
  if (webhookUrl && !/^https:\/\//.test(webhookUrl)) {
    throw new ApiError(422, 'validation_failed', 'webhookUrl must be an https URL.', 'Use an https endpoint you control.');
  }

  const { job, created } = await createJob({
    acct,
    input,
    params,
    idempotencyKey: req.headers.get('idempotency-key'),
    webhookUrl,
  });

  if (!created) {
    return Response.json(publicJob(job), { status: 200 });
  }

  after(() => processJob(job.id));
  return Response.json(publicJob(job), {
    status: 202,
    headers: { Location: `/api/v1/masters/${job.id}` },
  });
});

export const GET = api(async (req) => {
  const acct = await authenticate(req);
  await rateLimit(acct.id, 'status');
  const jobs = await repo.listJobs(acct.id);
  return Response.json({ data: jobs.map(publicJob) });
});
