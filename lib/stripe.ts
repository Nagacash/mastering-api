import Stripe from 'stripe';
import { ApiError } from './errors';

export function stripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new ApiError(503, 'payments_not_configured', 'Payments are not set up yet.', 'Set STRIPE_SECRET_KEY.');
  return new Stripe(key);
}

export type Grant = { sessionId: string; accountId: string; masters: number; minutes: number };

// What a verified event entitles the buyer to, or null if it is not a paid purchase of ours.
export function grantFrom(event: Stripe.Event): Grant | null {
  if (event.type !== 'checkout.session.completed' && event.type !== 'checkout.session.async_payment_succeeded') return null;
  const s = event.data.object;
  if (s.payment_status === 'unpaid') return null; // delayed methods: wait for async_payment_succeeded
  const { account_id, masters, minutes } = s.metadata ?? {};
  if (!account_id) return null;
  const grant = { sessionId: s.id, accountId: account_id, masters: Number(masters) || 0, minutes: Number(minutes) || 0 };
  return grant.masters + grant.minutes > 0 ? grant : null;
}
