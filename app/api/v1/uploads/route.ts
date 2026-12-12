import { authenticate } from '@/lib/auth';
import { api } from '@/lib/handler';
import { ApiError } from '@/lib/errors';
import { rateLimit } from '@/lib/ratelimit';

// Mints a Supabase Storage signed upload URL (createSignedUploadUrl) for files up to 5 GB.
// Not available until Supabase is configured.
export const POST = api(async (req) => {
  const acct = await authenticate(req);
  rateLimit(acct.id, 'uploads');
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new ApiError(
      503,
      'storage_not_configured',
      'Large-file uploads need object storage, which is not configured.',
      'Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, then retry. Files up to 4 MB work now via multipart.',
    );
  }
  throw new ApiError(501, 'not_implemented', 'Supabase storage adapter is not implemented yet.', 'Track progress in the README.');
});
