import { ApiError, errorResponse } from '@/lib/errors';
import { grantFrom, stripe } from '@/lib/stripe';
import { db } from '@/lib/supabase';

// Purchases are credited here, from Stripe's signed event, never from the page the buyer returns to.
export async function POST(req: Request) {
  try {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) throw new ApiError(503, 'payments_not_configured', 'Payments are not set up yet.', 'Set STRIPE_WEBHOOK_SECRET.');
    const payload = await req.text();
    let event;
    try {
      event = stripe().webhooks.constructEvent(payload, req.headers.get('stripe-signature') ?? '', secret);
    } catch (e) {
      if (e instanceof ApiError) throw e;
      throw new ApiError(400, 'invalid_signature', 'Signature check failed.', 'Send this from Stripe with the matching signing secret.');
    }
    const grant = grantFrom(event);
    if (grant) {
      const res = await db().rpc('grant_purchase', {
        p_session: grant.sessionId,
        p_account: grant.accountId,
        p_masters: grant.masters,
        p_minutes: grant.minutes,
      });
      if (res.error) throw new Error(res.error.message); // 500 makes Stripe retry
    }
    return Response.json({ received: true });
  } catch (e) {
    return errorResponse(e);
  }
}
