// Dashboard auth: the signed-in Clerk user (not an API key). Creates the account on first visit.
import { auth } from '@clerk/nextjs/server';
import { ApiError, errorResponse } from './errors';
import { db, supabaseEnabled } from './supabase';

export type DashboardAccount = {
  id: string;
  balance_minutes: number;
  monthly_spend_cap_minutes: number;
  webhook_secret: string;
  masters_left: number;
  is_admin: boolean;
};

const SIGNUP_MINUTES = Number(process.env.SIGNUP_MINUTES ?? 10);

async function ownerAccount(): Promise<DashboardAccount> {
  if (!supabaseEnabled || !process.env.CLERK_SECRET_KEY) {
    throw new ApiError(503, 'storage_not_configured', 'Sign-in is not set up.', 'Set the Supabase and Clerk environment variables.');
  }
  const { userId } = await auth();
  if (!userId) throw new ApiError(401, 'unauthorized', 'Sign in again.', 'Your session is missing or expired.');

  const find = () => db().from('accounts').select('*').eq('owner_id', userId).maybeSingle();
  let res = await find();
  if (!res.error && !res.data) {
    // A concurrent first request may win; the unique index keeps it to one account.
    await db().from('accounts').insert({ owner_id: userId, balance_minutes: SIGNUP_MINUTES });
    res = await find();
  }
  if (res.error || !res.data) throw new Error(`account: ${res.error?.message ?? 'not created'}`);
  return res.data as DashboardAccount;
}

export function dashboard<C = unknown>(fn: (req: Request, account: DashboardAccount, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    try {
      return await fn(req, await ownerAccount(), ctx);
    } catch (e) {
      return errorResponse(e);
    }
  };
}
