// Postgres + Storage implementation of the repository.
import { randomUUID } from 'node:crypto';
import { ApiError } from './errors';
import { db, MAX_UPLOAD_BYTES } from './supabase';
import type { Account, Job, Repo } from './store';

const INPUTS = 'raw-uploads';
const OUTPUTS = 'mastered-exports';

const publicId = (prefix: string, uuid: string) => `${prefix}_${uuid.replace(/-/g, '')}`;
const toUuid = (prefix: string, id: string): string | null => {
  const hex = new RegExp(`^${prefix}_([0-9a-f]{32})$`).exec(id)?.[1];
  return hex ? hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5') : null;
};

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(`database: ${res.error.message}`);
  return res.data;
}

type Row = Record<string, any>;

const account = (r: Row): Account => ({
  id: r.id,
  balanceMinutes: Number(r.balance_minutes),
  monthlySpendCapMinutes: Number(r.monthly_spend_cap_minutes),
  webhookSecret: r.webhook_secret,
});

const job = (r: Row): Job => ({
  id: publicId('mst', r.id),
  accountId: r.account_id,
  status: r.status,
  presetId: r.preset_id,
  mode: r.mode,
  targetLufs: Number(r.target_lufs),
  inputGainDb: Number(r.input_gain_db),
  macros: r.macros,
  audioSeconds: r.audio_seconds === null ? null : Number(r.audio_seconds),
  billedMinutes: r.billed_minutes === null ? null : Number(r.billed_minutes),
  idempotencyKey: r.idempotency_key,
  payloadHash: r.payload_hash,
  webhookUrl: r.webhook_url,
  error: r.error,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  billedAt: r.billed_at,
});

const inputPath = (jobUuid: string) => `jobs/${jobUuid}.wav`;
const outputPath = (jobUuid: string) => `${jobUuid}.wav`;

async function download(bucket: string, path: string): Promise<Uint8Array | null> {
  const { data } = await db().storage.from(bucket).download(path);
  return data ? new Uint8Array(await data.arrayBuffer()) : null;
}

async function upload(bucket: string, path: string, bytes: Uint8Array): Promise<void> {
  check(await db().storage.from(bucket).upload(path, bytes, { contentType: 'audio/wav', upsert: true }));
}

export const supabaseRepo: Repo = {
  async accountByKeyHash(hash) {
    const row = check(
      await db().from('api_keys').select('accounts(*)').eq('key_sha256', hash).is('revoked_at', null).maybeSingle(),
    ) as Row | null;
    return row?.accounts ? account(row.accounts) : null;
  },

  async getAccount(id) {
    const row = check(await db().from('accounts').select('*').eq('id', id).maybeSingle());
    return row ? account(row) : null;
  },

  async usedThisMonth(accountId) {
    return Number(check(await db().rpc('used_this_month', { p_account: accountId })));
  },

  async findByIdempotency(accountId, key) {
    const row = check(
      await db().from('masters').select('*').eq('account_id', accountId).eq('idempotency_key', key).maybeSingle(),
    );
    return row ? job(row) : null;
  },

  async insertJob(j, input) {
    const id = randomUUID();
    await upload(INPUTS, inputPath(id), input);
    const res = await db()
      .from('masters')
      .insert({
        id,
        account_id: j.accountId,
        status: j.status,
        preset_id: j.presetId,
        mode: j.mode,
        target_lufs: j.targetLufs,
        input_gain_db: j.inputGainDb,
        macros: j.macros,
        audio_seconds: j.audioSeconds,
        billed_minutes: j.billedMinutes,
        idempotency_key: j.idempotencyKey,
        payload_hash: j.payloadHash,
        webhook_url: j.webhookUrl,
      })
      .select('*')
      .single();
    if (res.error?.code === '23505') {
      await db().storage.from(INPUTS).remove([inputPath(id)]);
      throw new ApiError(409, 'idempotency_in_progress', 'A request with this Idempotency-Key is still processing.', 'Poll GET /api/v1/masters.');
    }
    return job(check(res));
  },

  async getJob(id) {
    const uuid = toUuid('mst', id);
    if (!uuid) return null;
    const row = check(await db().from('masters').select('*').eq('id', uuid).maybeSingle());
    return row ? job(row) : null;
  },

  async listJobs(accountId, limit = 50) {
    const rows = check(
      await db().from('masters').select('*').eq('account_id', accountId).order('created_at', { ascending: false }).limit(limit),
    ) as Row[];
    return rows.map(job);
  },

  async completeJob(id) {
    check(await db().rpc('complete_master', { p_master: toUuid('mst', id) }));
  },

  async failJob(id, error) {
    check(
      await db().from('masters').update({ status: 'failed', error, updated_at: new Date().toISOString() }).eq('id', toUuid('mst', id)),
    );
  },

  async getInput(id) {
    return download(INPUTS, inputPath(toUuid('mst', id)!));
  },

  async deleteInput(id) {
    await db().storage.from(INPUTS).remove([inputPath(toUuid('mst', id)!)]);
  },

  async putOutput(id, bytes) {
    await upload(OUTPUTS, outputPath(toUuid('mst', id)!), bytes);
  },

  async getOutput(id) {
    return download(OUTPUTS, outputPath(toUuid('mst', id)!));
  },

  async outputUrl(id, expiresInSeconds) {
    const data = check(await db().storage.from(OUTPUTS).createSignedUrl(outputPath(toUuid('mst', id)!), expiresInSeconds, { download: `${id}.wav` }));
    return data?.signedUrl ?? null;
  },

  async createUpload(accountId, filename, bytes) {
    const id = randomUUID();
    const path = `${accountId}/${id}.wav`;
    const signed = check(await db().storage.from(INPUTS).createSignedUploadUrl(path));
    check(await db().from('uploads').insert({ id, account_id: accountId, storage_path: path, filename, bytes }));
    return { uploadId: publicId('upl', id), signedUrl: signed!.signedUrl };
  },

  async getUpload(accountId, uploadId) {
    const uuid = toUuid('upl', uploadId);
    if (!uuid) return null;
    const row = check(
      await db().from('uploads').select('storage_path').eq('id', uuid).eq('account_id', accountId).maybeSingle(),
    ) as Row | null;
    if (!row) return null;
    const bytes = await download(INPUTS, row.storage_path);
    if (bytes && bytes.length > MAX_UPLOAD_BYTES) {
      throw new ApiError(413, 'payload_too_large', 'The uploaded file is too large.', `The limit is ${MAX_UPLOAD_BYTES} bytes.`);
    }
    return bytes;
  },
};
