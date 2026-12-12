// Repository. Uses Supabase when SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set. Otherwise an
// in-memory store for development and tests: on Netlify it does not persist across cold starts.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { MacroId, Mode } from './presets';
import { supabaseEnabled } from './supabase';
import { supabaseRepo } from './store-supabase';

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

export type Repo = {
  accountByKeyHash(hash: string): Promise<Account | null>;
  getAccount(id: string): Promise<Account | null>;
  usedThisMonth(accountId: string): Promise<number>;
  findByIdempotency(accountId: string, key: string): Promise<Job | null>;
  insertJob(job: Omit<Job, 'id' | 'createdAt' | 'updatedAt' | 'billedAt'>, input: Uint8Array): Promise<Job>;
  getJob(id: string): Promise<Job | null>;
  listJobs(accountId: string, limit?: number): Promise<Job[]>;
  completeJob(id: string): Promise<void>; // marks done and bills, once
  failJob(id: string, error: { code: string; message: string }): Promise<void>;
  getInput(id: string): Promise<Uint8Array | null>;
  deleteInput(id: string): Promise<void>;
  putOutput(id: string, bytes: Uint8Array): Promise<void>;
  getOutput(id: string): Promise<Uint8Array | null>;
  outputUrl(id: string, expiresInSeconds: number): Promise<string | null>; // null: stream getOutput instead
  createUpload(accountId: string, filename: string, bytes: number): Promise<{ uploadId: string; signedUrl: string } | null>;
  getUpload(accountId: string, uploadId: string): Promise<Uint8Array | null>;
};

const memoryRepo: Repo = {
  async accountByKeyHash(hash) {
    const id = keyHashes.get(hash);
    return id ? accounts.get(id) ?? null : null;
  },

  async getAccount(id) {
    return accounts.get(id) ?? null;
  },

  async usedThisMonth(accountId) {
    const start = new Date();
    start.setUTCDate(1);
    start.setUTCHours(0, 0, 0, 0);
    let used = 0;
    for (const j of jobs.values()) {
      if (j.accountId === accountId && j.billedAt && new Date(j.billedAt) >= start) used += j.billedMinutes ?? 0;
    }
    return Math.round(used * 100) / 100;
  },

  async findByIdempotency(accountId, key) {
    for (const j of jobs.values()) {
      if (j.accountId === accountId && j.idempotencyKey === key) return j;
    }
    return null;
  },

  async insertJob(job, input) {
    const now = new Date().toISOString();
    const full: Job = { ...job, id: `mst_${randomUUID().replace(/-/g, '')}`, createdAt: now, updatedAt: now, billedAt: null };
    jobs.set(full.id, full);
    inputs.set(full.id, input);
    return full;
  },

  async getJob(id) {
    return jobs.get(id) ?? null;
  },

  async listJobs(accountId, limit = 50) {
    return [...jobs.values()]
      .filter((j) => j.accountId === accountId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  },

  async completeJob(id) {
    const j = jobs.get(id);
    if (!j || j.billedAt) return;
    const a = accounts.get(j.accountId);
    if (a) a.balanceMinutes = Math.round((a.balanceMinutes - (j.billedMinutes ?? 0)) * 100) / 100;
    const now = new Date().toISOString();
    Object.assign(j, { status: 'done', billedAt: now, updatedAt: now });
  },

  async failJob(id, error) {
    const j = jobs.get(id);
    if (j) Object.assign(j, { status: 'failed', error, updatedAt: new Date().toISOString() });
  },

  async getInput(id) {
    return inputs.get(id) ?? null;
  },

  async deleteInput(id) {
    inputs.delete(id);
  },

  async putOutput(id, bytes) {
    outputs.set(id, bytes);
  },

  async getOutput(id) {
    return outputs.get(id) ?? null;
  },

  async outputUrl() {
    return null;
  },

  // Uploads need object storage.
  async createUpload() {
    return null;
  },

  async getUpload() {
    return null;
  },
};

export const repo: Repo = supabaseEnabled ? supabaseRepo : memoryRepo;

export { sha256 };
