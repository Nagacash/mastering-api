import { ApiError } from './errors';
import { repo, sha256, type Account } from './store';

export function bearerKey(req: Request): string | null {
  const h = req.headers.get('authorization');
  if (h?.toLowerCase().startsWith('bearer ')) return h.slice(7).trim();
  return req.headers.get('x-api-key')?.trim() ?? null;
}

export async function authenticate(req: Request): Promise<Account> {
  const key = bearerKey(req);
  const unauthorized = () =>
    new ApiError(
      401,
      'unauthorized',
      'Missing or invalid API key.',
      'Send Authorization: Bearer bwb_live_... or an x-api-key header.',
    );
  if (!key || !key.startsWith('bwb_live_')) throw unauthorized();
  const acct = await repo.accountByKeyHash(sha256(key));
  if (!acct) throw unauthorized();
  return acct;
}
