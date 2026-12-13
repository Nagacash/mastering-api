import assert from 'node:assert/strict';
import { test } from 'node:test';
import Stripe from 'stripe';
import { grantFrom } from '@/lib/stripe';

const event = (type: string, payment_status: string) =>
  ({ type, data: { object: { id: 'cs_1', payment_status, metadata: { account_id: 'a1', masters: '5', minutes: '0' } } } }) as unknown as Stripe.Event;

test('billing: only paid sessions grant credits', () => {
  assert.deepEqual(grantFrom(event('checkout.session.completed', 'paid')), { sessionId: 'cs_1', accountId: 'a1', masters: 5, minutes: 0 });
  assert.equal(grantFrom(event('checkout.session.completed', 'unpaid')), null);
  assert.ok(grantFrom(event('checkout.session.async_payment_succeeded', 'paid')));
  assert.equal(grantFrom(event('checkout.session.expired', 'paid')), null);
});
