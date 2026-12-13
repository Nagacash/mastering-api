# mastering-api

Audio mastering studio and developer API. Next.js (App Router, TypeScript) on Netlify, with Supabase for accounts, jobs and files.

## What works now

- **Landing page** (`/`).
- **Studio** (`/studio`): load a track, turn the knobs while a 15 s excerpt plays, A/B it at matched loudness, then export a 24-bit WAV. The preview and the export run the same engine in a Web Worker.
- **API** (`/api`): quickstart with cURL, Node/TS and Python snippets, preset badges, error reference.
- **Public API**: `GET /api/v1/presets`, `GET /api/v1/quote?seconds=`, `GET /api/v1/openapi.json`.
- **Keyed API**: `GET /api/v1/account`, `POST /api/v1/masters` (multipart up to 4 MB), `GET /api/v1/masters`, `GET /api/v1/masters/:id`, `GET /api/v1/masters/:id/audio`.
- **Guards**: Origin header → 403 `forbidden`. Per-account rate limits (12 masters, 60 uploads, 240 status per minute) → 429 with `Retry-After`. Probe guard → 422 `probe_blocked` before billing. Idempotency → 409 in progress, 422 mismatch.
- **Webhooks**: `X-BWB-Signature: t=…,v1=…` (HMAC-SHA256 over `t.body` with `whsec_…`). Up to 3 retries with 1/2/4 s backoff. Verifier in `lib/hmac.ts`.

## With Supabase

- **Supabase** (when configured): saved jobs, signed uploads up to 50 MB (`MAX_UPLOAD_BYTES`), sign-in with Clerk (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`), API key dashboard. Run `supabase/migrations/0001_init.sql`, then `0002_app.sql`, `0003_retention.sql`, `0004_clerk.sql` and `0005_grants.sql`. New accounts get 10 minutes (`SIGNUP_MINUTES`).

Without the Supabase env vars the API keeps data in memory, which does not survive restarts.

## Limits and open items

- Masters can be downloaded for 5 minutes. The server deletes them within 2 minutes after that, and unused uploads after 30 minutes. A sleeping free Render server deletes them when it next wakes.
- Uploads are capped at 50 MB (the Supabase free plan's file limit). The original 5 GB target needs a paid plan and a separate render worker.
- Rendering runs after the response with Next's `after()`. If a function is stopped mid-render the job stays `processing`; nothing is billed.
- No payments: minutes are set at sign-up and can only be changed in the database.

## Local setup

```bash
npm install
cp .env.example .env.local   # set BWB_DEV_API_KEY to a bwb_live_… string
npm run dev
npm test
```

## Netlify

Build command `npm run build`, publish directory `.next` (`netlify.toml` sets both and the Next.js plugin). Set the same env vars in Netlify under Site configuration → Environment variables.

## Notes

- The DSP is an approximation of ITU-R BS.1770. It is not certified; expect small differences from a certified meter.
- Every knob is an amount from 0 (off) to 100. `memory` (Release) sets how slowly compression and limiting let go.
- `clean` cuts 300 Hz, `bass` and `turbo` are shelves, `midFocus` is a bell, `wide` widens the sides above 120 Hz, `dynamics` compresses, `loud` soft-clips, `analog` saturates.

## Payments

Stripe Checkout sells studio masters and API minute packs (`lib/packs.ts`), each with a paid invoice. Set `STRIPE_SECRET_KEY` and
`STRIPE_WEBHOOK_SECRET`, and add a webhook endpoint at `/api/stripe/webhook` for `checkout.session.completed`
and `checkout.session.async_payment_succeeded`. Run `supabase/migrations/0006_billing.sql` first.
The studio renders in the browser, so its paywall can be bypassed by a skilled user; the API cannot.
