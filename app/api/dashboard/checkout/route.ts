import { isLang } from '@/lib/i18n';
import { dashboard } from '@/lib/dashboard';
import { ApiError } from '@/lib/errors';
import { PACKS } from '@/lib/packs';
import { stripe } from '@/lib/stripe';

// Starts a Stripe-hosted checkout. The price comes from PACKS, never from the browser.
const checkoutLocale = (req: Request) => {
  const lang = /(?:^|;\s*)lang=(\w+)/.exec(req.headers.get('cookie') ?? '')?.[1];
  return isLang(lang) ? lang : 'auto';
};

export const POST = dashboard(async (req, acct) => {
  const body = (await req.json().catch(() => null)) as { pack?: unknown } | null;
  const pack = PACKS.find((p) => p.id === body?.pack);
  if (!pack) throw new ApiError(422, 'validation_failed', 'Unknown pack.', `Send one of: ${PACKS.map((p) => p.id).join(', ')}.`);
  const site = process.env.SITE_URL ?? new URL(req.url).origin;
  const session = await stripe().checkout.sessions.create({
    mode: 'payment',
    locale: checkoutLocale(req),
    // Every purchase gets a paid invoice. The address and VAT ID are what an EU business needs on it.
    invoice_creation: { enabled: true },
    customer_creation: 'always',
    billing_address_collection: 'required',
    tax_id_collection: { enabled: true },
    integration_identifier: 'naga_master_qzkvbmtr',
    client_reference_id: acct.id,
    metadata: { account_id: acct.id, masters: String(pack.masters), minutes: String(pack.minutes) },
    line_items: [{ quantity: 1, price_data: { currency: 'eur', unit_amount: pack.cents, product_data: { name: `Naga Master: ${pack.name}` } } }],
    success_url: `${site}/dashboard/api?paid=1`,
    cancel_url: `${site}/dashboard/api`,
  });
  return Response.json({ url: session.url });
});
