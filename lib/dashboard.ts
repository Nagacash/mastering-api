// Dashboard auth: a Supabase Auth access token (not an API key). Creates the account on first sign-in.
import { ApiError, errorResponse } from './errors';
import { db, supabaseEnabled } from './supabase';

export type DashboardAccount = {
  id: string;
  balance_minutes: number;
  monthly_spend_cap_minutes: number;
  webhook_secret: string;
};

const SIGNUP_MINUTES = Number(process.env.SIGNUP_MINUTES ?? 10);

async function ownerAccount(req: Request): Promise<DashboardAccount> {
  if (!supabaseEnabled) {
    throw new ApiError(503, 'storage_not_configured', 'Supabase is not configured.', 'Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
  }
  const token = req.headers.get('authorization')?.replace(/^Bearer /i, '');
  const { data } = token ? await db().auth.getUser(token) : { data: { user: null } };
  if (!data.user) throw new ApiError(401, 'unauthorized', 'Sign in again.', 'Your session is missing or expired.');

  const find = () => db().from('accounts').select('*').eq('owner_id', data.user!.id).maybeSingle();
  let res = await find();
  if (!res.error && !res.data) {
    // A concurrent first request may win; the unique index keeps it to one account.
    await db().from('accounts').insert({ owner_id: data.user.id, balance_minutes: SIGNUP_MINUTES });
    res = await find();
  }
  if (res.error || !res.data) throw new Error(`account: ${res.error?.message ?? 'not created'}`);
  return res.data as DashboardAccount;
}

export function dashboard<C = unknown>(fn: (req: Request, account: DashboardAccount, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    try {
      return await fn(req, await ownerAccount(req), ctx);
    } catch (e) {
      return errorResponse(e);
    }
  };
}
