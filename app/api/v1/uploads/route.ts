import { authenticate } from '@/lib/auth';
import { api } from '@/lib/handler';
import { ApiError } from '@/lib/errors';
import { rateLimit } from '@/lib/ratelimit';
import { repo } from '@/lib/store';
import { MAX_UPLOAD_BYTES } from '@/lib/supabase';

// Mints a signed Storage URL so large files go straight to storage, not through the function.
export const POST = api(async (req) => {
  const acct = await authenticate(req);
  await rateLimit(acct.id, 'uploads');
  const body = (await req.json().catch(() => null)) as { filename?: unknown; bytes?: unknown } | null;
  const filename = typeof body?.filename === 'string' ? body.filename.slice(0, 200) : '';
  const bytes = Number(body?.bytes);
  if (!filename || !Number.isInteger(bytes) || bytes < 1) {
    throw new ApiError(422, 'validation_failed', 'JSON body needs "filename" and "bytes".', 'bytes is the file size.');
  }
  if (bytes > MAX_UPLOAD_BYTES) {
    throw new ApiError(413, 'payload_too_large', 'The file is too large.', `The limit is ${MAX_UPLOAD_BYTES} bytes.`);
  }
  const upload = await repo.createUpload(acct.id, filename, bytes);
  if (!upload) {
    throw new ApiError(
      503,
      'storage_not_configured',
      'Large-file uploads need object storage, which is not configured.',
      'Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, then retry. Files up to 4 MB work now via multipart.',
    );
  }
  return Response.json({ ...upload, method: 'PUT', headers: { 'Content-Type': 'audio/wav' } }, { status: 201 });
});
