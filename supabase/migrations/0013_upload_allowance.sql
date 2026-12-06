-- What the current seller may upload right now (shown in the studio before any file is sent).
create or replace function public.upload_allowance()
returns json language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as uid),
  v as (select public.is_verified_seller((select uid from me)) as verified),
  c as (
    select
      (select count(*) from public.beats where producer_id = (select uid from me) and status not in ('removed', 'rejected'))
      + (select count(*) from public.sound_kits where producer_id = (select uid from me) and status not in ('removed', 'rejected')) as total,
      (select count(*) from public.beats where producer_id = (select uid from me) and created_at > now() - interval '24 hours')
      + (select count(*) from public.sound_kits where producer_id = (select uid from me) and created_at > now() - interval '24 hours') as today
  )
  select json_build_object(
    'verified', v.verified,
    'verification', (select status from public.seller_verifications where user_id = (select uid from me)),
    'total', c.total, 'free_limit', 3,
    'today', c.today, 'daily_cap', case when v.verified then 20 else 3 end,
    'strikes', (select strikes from public.producer_profiles where user_id = (select uid from me)),
    'can_upload', (v.verified or c.total < 3) and c.today < case when v.verified then 20 else 3 end
  ) from v, c;
$$;
revoke execute on function public.upload_allowance() from public, anon;
grant execute on function public.upload_allowance() to authenticated;
