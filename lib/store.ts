// Repository. In-memory implementation for now. The Supabase adapter (Postgres + Storage) will implement
// the same methods later. Note: on Netlify each function instance has its own memory, so this store is
// for development and tests only. Data does not persist across cold starts.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { MacroId, Mode } from './presets';

export type Account = {
  id: string;
  balanceMinutes: number;
  monthlySpendCapMinutes: number;
  webhookSecret: string;
};

export type JobStatus = 'processing' | 'done' | 'failed';

export type Job = {
  id: string;
  accountId: string;
  status: JobStatus;
  presetId: string;
  mode: Mode;
  targetLufs: number;
  inputGainDb: number;
  macros: Record<MacroId, number>;
  audioSeconds: number | null;
  billedMinutes: number | null;
  idempotencyKey: string | null;
  payloadHash: string | null;
  webhookUrl: string | null;
  error: { code: string; message: string } | null;
  createdAt: string;
  updatedAt: string;
  billedAt: string | null;
};

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

const accounts = new Map<string, Account>();
const keyHashes = new Map<string, string>(); // sha256(key) -> accountId
const jobs = new Map<string, Job>();
const inputs = new Map<string, Uint8Array>();
const outputs = new Map<string, Uint8Array>();

// Dev seed: set BWB_DEV_API_KEY (must start with bwb_live_) to get one account in memory.
if (process.env.BWB_DEV_API_KEY) {
  const id = 'acct_dev';
  accounts.set(id, {
    id,
    balanceMinutes: Number(process.env.BWB_DEV_MINUTES ?? 60),
    monthlySpendCapMinutes: Number(process.env.BWB_DEV_SPEND_CAP ?? 600),
    webhookSecret: process.env.BWB_DEV_WEBHOOK_SECRET ?? `whsec_${randomBytes(24).toString('hex')}`,
  });
  keyHashes.set(sha256(process.env.BWB_DEV_API_KEY), id);
}

export const repo = {
  async accountByKeyHash(hash: string): Promise<Account | null> {
    const id = keyHashes.get(hash);
    return id ? accounts.get(id) ?? null : null;
  },

  async getAccount(id: string): Promise<Account | null> {
    return accounts.get(id) ?? null;
  },

  async debit(accountId: string, minutes: number): Promise<void> {
    const a = accounts.get(accountId);
    if (a) a.balanceMinutes = Math.round((a.balanceMinutes - minutes) * 100) / 100;
  },

  async usedThisMonth(accountId: string): Promise<number> {
    const start = new Date();
    start.setUTCDate(1);
    start.setUTCHours(0, 0, 0, 0);
    let used = 0;
    for (const j of jobs.values()) {
      if (j.accountId === accountId && j.billedAt && new Date(j.billedAt) >= start) used += j.billedMinutes ?? 0;
    }
    return Math.round(used * 100) / 100;
  },

  async findByIdempotency(accountId: string, key: string): Promise<Job | null> {
    for (const j of jobs.values()) {
      if (j.accountId === accountId && j.idempotencyKey === key) return j;
    }
    return null;
  },

  async insertJob(job: Omit<Job, 'id' | 'createdAt' | 'updatedAt' | 'billedAt'>, input: Uint8Array): Promise<Job> {
    const now = new Date().toISOString();
    const full: Job = { ...job, id: `mst_${randomUUID().replace(/-/g, '')}`, createdAt: now, updatedAt: now, billedAt: null };
    jobs.set(full.id, full);
    inputs.set(full.id, input);
    return full;
  },

  async getJob(id: string): Promise<Job | null> {
    return jobs.get(id) ?? null;
  },

  async listJobs(accountId: string, limit = 50): Promise<Job[]> {
    return [...jobs.values()]
      .filter((j) => j.accountId === accountId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  },

  async updateJob(id: string, patch: Partial<Job>): Promise<Job> {
    const j = jobs.get(id);
    if (!j) throw new Error(`job ${id} missing`);
    Object.assign(j, patch, { updatedAt: new Date().toISOString() });
    return j;
  },

  async getInput(id: string): Promise<Uint8Array | null> {
    return inputs.get(id) ?? null;
  },

  async putOutput(id: string, bytes: Uint8Array): Promise<void> {
    outputs.set(id, bytes);
  },

  async getOutput(id: string): Promise<Uint8Array | null> {
    return outputs.get(id) ?? null;
  },

  // Uploads need object storage (Supabase Storage). Not available in memory.
  async getUpload(_accountId: string, _uploadId: string): Promise<Uint8Array | null> {
    return null;
  },
};

export { sha256 };
