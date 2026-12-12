import { createHash } from 'node:crypto';
import { billedMinutes } from './billing';
import { ApiError } from './errors';
import { isSyntheticTone } from './probe';
import type { Params } from './params';
import { processAudio } from './dsp';
import { parseWav, writeWav, WavError } from './wav';
import { signPayload } from './hmac';
import { repo, type Account, type Job } from './store';
import { MAX_UPLOAD_BYTES } from './supabase';

export const MAX_MULTIPART_BYTES = 4 * 1024 * 1024;

export const RETENTION_SECONDS = 300;

// Seconds left to download a finished master. 0 once it has expired.
export function downloadSecondsLeft(j: Job, now = Date.now()): number {
  if (j.status !== 'done' || !j.billedAt) return 0;
  return Math.max(0, Math.floor((Date.parse(j.billedAt) + RETENTION_SECONDS * 1000 - now) / 1000));
}

export function publicJob(j: Job) {
  const left = downloadSecondsLeft(j);
  return {
    id: j.id,
    status: j.status,
    presetId: j.presetId,
    mode: j.mode,
    targetLufs: j.targetLufs,
    inputGainDb: j.inputGainDb,
    macros: j.macros,
    audioSeconds: j.audioSeconds,
    billedMinutes: j.billedMinutes,
    error: j.error,
    createdAt: j.createdAt,
    updatedAt: j.updatedAt,
    // Masters are kept for 5 minutes. null before the job is done and after it expires.
    download: left
      ? { url: `/api/v1/masters/${j.id}/audio`, expiresAt: new Date(Date.parse(j.billedAt!) + RETENTION_SECONDS * 1000).toISOString() }
      : null,
  };
}

export async function createJob(opts: {
  acct: Account;
  input: Uint8Array;
  params: Params;
  idempotencyKey: string | null;
  webhookUrl: string | null;
}): Promise<{ job: Job; created: boolean }> {
  const { acct, input, params, idempotencyKey, webhookUrl } = opts;

  const payloadHash = createHash('sha256')
    .update(input)
    .update(JSON.stringify({ ...params, webhookUrl }))
    .digest('hex');

  if (idempotencyKey) {
    const existing = await repo.findByIdempotency(acct.id, idempotencyKey);
    if (existing) {
      if (existing.payloadHash !== payloadHash) {
        throw new ApiError(
          422,
          'idempotency_mismatch',
          'This Idempotency-Key was already used with different parameters.',
          'Use a new Idempotency-Key for a different request.',
        );
      }
      if (existing.status === 'processing') {
        throw new ApiError(
          409,
          'idempotency_in_progress',
          'A request with this Idempotency-Key is still processing.',
          'Poll GET /api/v1/masters/:id instead of resubmitting.',
        );
      }
      return { job: existing, created: false };
    }
  }

  let audio: ReturnType<typeof parseWav>;
  try {
    audio = parseWav(input);
  } catch (e) {
    const msg = e instanceof WavError ? e.message : 'Could not decode audio.';
    throw new ApiError(422, 'unsupported_audio', msg, 'Upload 16/24/32-bit PCM or float WAV, mono or stereo.');
  }
  const frames = audio.channels[0]?.length ?? 0;
  if (frames === 0) throw new ApiError(422, 'validation_failed', 'Audio is empty.', 'Upload a non-empty file.');
  const seconds = frames / audio.sampleRate;

  // Probe protection runs before any billing check or insert.
  if (isSyntheticTone(audio.channels[0], audio.sampleRate)) {
    throw new ApiError(
      422,
      'probe_blocked',
      'Pure synthetic test tones are not processed.',
      'Upload program material. Test tones are rejected and never billed.',
    );
  }

  const billed = billedMinutes(seconds);
  if (acct.balanceMinutes < billed) {
    throw new ApiError(
      402,
      'insufficient_balance',
      `This job needs ${billed} minutes; the account has ${acct.balanceMinutes}.`,
      'Top up minutes or request a shorter file. Failed renders are never billed.',
    );
  }
  const used = await repo.usedThisMonth(acct.id);
  if (used + billed > acct.monthlySpendCapMinutes) {
    throw new ApiError(
      402,
      'spend_cap_exceeded',
      `Monthly spend cap of ${acct.monthlySpendCapMinutes} minutes would be exceeded.`,
      'Raise the monthly spend cap in the dashboard or wait until next month.',
    );
  }

  const job = await repo.insertJob(
    {
      accountId: acct.id,
      status: 'processing',
      presetId: params.presetId,
      mode: params.mode,
      targetLufs: params.targetLufs,
      inputGainDb: params.inputGainDb,
      macros: params.macros,
      audioSeconds: Math.round(seconds * 1000) / 1000,
      billedMinutes: billed,
      idempotencyKey,
      payloadHash,
      webhookUrl,
      error: null,
    },
    input,
  );
  return { job, created: true };
}

// Renders a job. Called after the 202 response. Bills only on success.
export async function processJob(jobId: string): Promise<void> {
  const job = await repo.getJob(jobId);
  const input = await repo.getInput(jobId);
  if (!job || !input) return;
  const acct = await repo.getAccount(job.accountId);
  if (!acct) return;

  try {
    const audio = parseWav(input);
    const out = processAudio(audio.channels, audio.sampleRate, {
      inputGainDb: job.inputGainDb,
      targetLufs: job.targetLufs,
      macros: job.macros,
    });
    // 24-bit, unless that would exceed the storage file limit.
    const bits = out.length * out[0].length * 3 + 44 > MAX_UPLOAD_BYTES ? 16 : 24;
    await repo.putOutput(jobId, writeWav(out, audio.sampleRate, bits));
    await repo.completeJob(jobId);
  } catch (e) {
    console.error('render failed', jobId, e);
    await repo.failJob(jobId, { code: 'render_failed', message: 'Rendering failed. Nothing was billed.' });
  }
  await repo.deleteInput(jobId);

  const finished = await repo.getJob(jobId);
  if (finished?.webhookUrl) {
    await deliverWebhook(acct.webhookSecret, finished.webhookUrl, {
      event: finished.status === 'done' ? 'master.completed' : 'master.failed',
      data: publicJob(finished),
    });
  }
}

// POST the signed payload. Up to 3 retries (4 attempts total) with exponential backoff: 1 s, 2 s, 4 s.
export async function deliverWebhook(secret: string, url: string, payload: unknown, sleep = wait): Promise<boolean> {
  const body = JSON.stringify(payload);
  for (let attempt = 0; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-BWB-Signature': signPayload(secret, body),
        },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) return true;
    } catch {
      /* network error: retry */
    }
    if (attempt < 3) await sleep(1000 * 2 ** attempt);
  }
  return false;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
