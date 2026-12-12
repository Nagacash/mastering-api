-- Lists stored files older than the given age, for the cleanup function. Safe to run more than once.
create or replace function public.expired_objects(p_bucket text, p_age_seconds int)
returns table (name text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name from storage.objects o
  where o.bucket_id = p_bucket and o.created_at < now() - make_interval(secs => p_age_seconds)
  limit 500;
$$;

revoke execute on function public.expired_objects(text, int) from public, anon, authenticated;
grant execute on function public.expired_objects(text, int) to service_role;
