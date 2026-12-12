# mastering-api

Audio mastering studio and developer API. Next.js (App Router, TypeScript) on Netlify. Supabase comes later.

## What works now

- **Studio** (`/`): load a track, turn the knobs while a 15 s excerpt plays, A/B it at matched loudness, then export a 24-bit WAV. The preview and the export run the same engine in a Web Worker.
- **API** (`/api`): quickstart with cURL, Node/TS and Python snippets, preset badges, error reference.
- **Public API**: `GET /api/v1/presets`, `GET /api/v1/quote?seconds=`, `GET /api/v1/openapi.json`.
- **Keyed API**: `GET /api/v1/account`, `POST /api/v1/masters` (multipart up to 4 MB), `GET /api/v1/masters`, `GET /api/v1/masters/:id`, `GET /api/v1/masters/:id/audio`.
- **Guards**: Origin header → 403 `forbidden`. Per-account rate limits (12 masters, 60 uploads, 240 status per minute) → 429 with `Retry-After`. Probe guard → 422 `probe_blocked` before billing. Idempotency → 409 in progress, 422 mismatch.
- **Webhooks**: `X-BWB-Signature: t=…,v1=…` (HMAC-SHA256 over `t.body` with `whsec_…`). Up to 3 retries with 1/2/4 s backoff. Verifier in `lib/hmac.ts`.

## Not done yet

- **Large uploads** (`POST /api/v1/uploads`, up to 5 GB): returns 503 until Supabase Storage is configured.
- **Persistence**: the store is in memory. On Netlify each function instance has its own memory, so data does not survive cold starts. Fine for trying things out; not for production.
- **Supabase schema** is written in `supabase/migrations/0001_init.sql` but not applied. The Supabase repository adapter is not written yet.
- **Dashboard** (`/dashboard/api`): shell only. Sign-in and key management need Supabase Auth.
- **Background processing** uses Next's `after()`. Netlify's behaviour for long renders after the response is not verified. Large files will likely need a background function or the worker path.
- **Rate limits** are per instance in memory. The Postgres RPC in the migration is the production version.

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
