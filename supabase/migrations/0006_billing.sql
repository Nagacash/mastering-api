-- Paid studio masters, API minute packs and free admin accounts. Only the server can reach any of it.
alter table public.accounts add column if not exists masters_left integer not null default 0 check (masters_left >= 0);
alter table public.accounts add column if not exists is_admin boolean not null default false;

create table if not exists public.purchases (
  stripe_session_id text primary key,
  account_id uuid not null references public.accounts(id) on delete cascade,
  masters integer not null check (masters >= 0),
  minutes integer not null default 0 check (minutes >= 0),
  created_at timestamptz not null default now(),
  constraint purchases_something_bought check (masters + minutes > 0)
);
alter table public.purchases enable row level security;
revoke all on public.purchases from anon, authenticated;
grant select, insert on public.purchases to service_role;

-- Adds bought masters or API minutes once per Checkout Session, however often Stripe delivers the event.
create or replace function public.grant_purchase(p_session text, p_account uuid, p_masters integer, p_minutes integer)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.purchases (stripe_session_id, account_id, masters, minutes) values (p_session, p_account, p_masters, p_minutes)
  on conflict do nothing;
  if found then
    update public.accounts set masters_left = masters_left + p_masters, balance_minutes = balance_minutes + p_minutes
    where id = p_account;
  end if;
end $$;

-- Spends one master. Admins are never charged. Returns false when there is nothing to spend.
create or replace function public.use_master(p_account uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  update public.accounts set masters_left = masters_left - case when is_admin then 0 else 1 end
  where id = p_account and (is_admin or masters_left > 0);
  return found;
end $$;

revoke all on function public.grant_purchase(text, uuid, integer, integer) from public, anon, authenticated;
revoke all on function public.use_master(uuid) from public, anon, authenticated;
grant execute on function public.grant_purchase(text, uuid, integer, integer) to service_role;
grant execute on function public.use_master(uuid) to service_role;
