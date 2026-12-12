-- Mastering API schema. Written, NOT applied. Apply after Supabase is set up: supabase db push
-- Service role bypasses RLS; route handlers use it. Browser clients only read their own rows.

create extension if not exists pgcrypto;

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  balance_minutes numeric(12,2) not null default 0 check (balance_minutes >= 0),
  monthly_spend_cap_minutes numeric(12,2) not null default 600,
  webhook_secret text not null default ('whsec_' || encode(gen_random_bytes(24), 'hex')),
  created_at timestamptz not null default now()
);

create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  key_prefix text not null,          -- first 12 chars, shown in the dashboard
  key_sha256 text not null unique,   -- SHA-256 of the full bwb_live_... key; the key itself is never stored
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create table if not exists public.uploads (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  storage_path text not null,
  filename text not null,
  bytes bigint not null check (bytes > 0 and bytes <= 5368709120), -- 5 GB
  created_at timestamptz not null default now()
);

create type public.master_status as enum ('processing', 'done', 'failed');

create table if not exists public.masters (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  upload_id uuid references public.uploads(id) on delete set null,
  status public.master_status not null default 'processing',
  preset_id text not null,
  mode text not null check (mode in ('song', 'podcast', 'film')),
  target_lufs numeric(4,1) not null check (target_lufs between -24 and -2),
  input_gain_db numeric(4,1) not null default 0 check (input_gain_db between -24 and 24),
  macros jsonb not null default '{}'::jsonb,
  audio_seconds numeric(12,3),
  billed_minutes numeric(12,2),          -- round(audio_seconds / 60, 2)
  idempotency_key text,
  payload_hash text,                     -- sha256 of input bytes + params
  webhook_url text,
  error jsonb,
  billed_at timestamptz,                 -- set only when minutes are deducted
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, idempotency_key)
);

create index if not exists masters_account_created_idx on public.masters (account_id, created_at desc);
create index if not exists masters_month_billed_idx on public.masters (account_id, billed_at) where billed_at is not null;

-- Sliding-window rate limit: one row per hit, pruned on read.
create table if not exists public.rate_hits (
  account_id uuid not null,
  bucket text not null,
  hit_at timestamptz not null default now()
);
create index if not exists rate_hits_idx on public.rate_hits (account_id, bucket, hit_at);

create or replace function public.rate_limit_hit(p_account uuid, p_bucket text, p_limit int, p_window_seconds int)
returns table (allowed boolean, retry_after int)
language plpgsql
security definer
set search_path = public
as $$
declare
  cnt int;
  oldest timestamptz;
begin
  delete from rate_hits where account_id = p_account and bucket = p_bucket
    and hit_at < now() - make_interval(secs => p_window_seconds);
  select count(*), min(hit_at) into cnt, oldest from rate_hits where account_id = p_account and bucket = p_bucket;
  if cnt >= p_limit then
    return query select false, greatest(1, ceil(extract(epoch from (oldest + make_interval(secs => p_window_seconds) - now())))::int);
  end if;
  insert into rate_hits (account_id, bucket) values (p_account, p_bucket);
  return query select true, 0;
end;
$$;

-- Row-level security
alter table public.accounts enable row level security;
alter table public.api_keys enable row level security;
alter table public.uploads enable row level security;
alter table public.masters enable row level security;
alter table public.rate_hits enable row level security;

create policy accounts_owner_read on public.accounts for select using (owner_id = auth.uid());
create policy api_keys_owner_read on public.api_keys for select using (
  account_id in (select id from public.accounts where owner_id = auth.uid()));
create policy uploads_owner_read on public.uploads for select using (
  account_id in (select id from public.accounts where owner_id = auth.uid()));
create policy masters_owner_read on public.masters for select using (
  account_id in (select id from public.accounts where owner_id = auth.uid()));
-- No insert/update/delete policies for authenticated users: writes go through the service role only.
-- rate_hits has no policies: only the security-definer function touches it.

-- Storage buckets: private. Objects are reached only via signed URLs minted server-side.
insert into storage.buckets (id, name, public, file_size_limit)
values ('raw-uploads', 'raw-uploads', false, 5368709120),
       ('mastered-exports', 'mastered-exports', false, 5368709120)
on conflict (id) do nothing;
