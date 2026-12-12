-- Sign-in moved from Supabase Auth to Clerk, whose user IDs are text. Only the server reads these tables now.
drop policy if exists accounts_owner_read on public.accounts;
drop policy if exists api_keys_owner_read on public.api_keys;
drop policy if exists uploads_owner_read on public.uploads;
drop policy if exists masters_owner_read on public.masters;
alter table public.accounts drop constraint if exists accounts_owner_id_fkey;
alter table public.accounts alter column owner_id type text;
