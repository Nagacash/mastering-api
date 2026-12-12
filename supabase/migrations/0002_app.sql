-- Run after 0001_init.sql. Safe to run more than once.

create unique index if not exists accounts_owner_idx on public.accounts (owner_id);

-- Replaces the 0001 version, which carried on after refusing a request.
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
  delete from rate_hits r where r.account_id = p_account and r.bucket = p_bucket
    and r.hit_at < now() - make_interval(secs => p_window_seconds);
  select count(*), min(r.hit_at) into cnt, oldest from rate_hits r where r.account_id = p_account and r.bucket = p_bucket;
  if cnt >= p_limit then
    return query select false, greatest(1, ceil(extract(epoch from (oldest + make_interval(secs => p_window_seconds) - now())))::int);
    return;
  end if;
  insert into rate_hits (account_id, bucket) values (p_account, p_bucket);
  return query select true, 0;
end;
$$;

-- Marks a render done and debits its minutes in one transaction, at most once.
create or replace function public.complete_master(p_master uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  m public.masters;
begin
  update masters set status = 'done', billed_at = now(), updated_at = now()
    where id = p_master and billed_at is null returning * into m;
  if not found then return; end if;
  update accounts set balance_minutes = balance_minutes - coalesce(m.billed_minutes, 0) where id = m.account_id;
end;
$$;

create or replace function public.used_this_month(p_account uuid)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(billed_minutes), 0) from masters
  where account_id = p_account and billed_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc';
$$;

-- Only the server (service role) may call these.
revoke execute on function public.rate_limit_hit(uuid, text, int, int) from public, anon, authenticated;
revoke execute on function public.complete_master(uuid) from public, anon, authenticated;
revoke execute on function public.used_this_month(uuid) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(uuid, text, int, int) to service_role;
grant execute on function public.complete_master(uuid) to service_role;
grant execute on function public.used_this_month(uuid) to service_role;
