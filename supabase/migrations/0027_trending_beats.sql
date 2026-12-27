-- Trending = recent plays, sales and likes (last 14 days, halving every 3 days), one beat per producer first,
-- with a small shuffle (+/-20%) that changes at midnight Pakistan time.
-- Signed-in listeners count once per beat per day; a producer's own plays and likes don't count.
create or replace function public.trending_beats(p_limit integer default 8)
returns table (beat_id uuid, score double precision)
language sql stable security definer set search_path = '' as $$
  with signals as (
    select e.beat_id, max(e.played_at) as at, 1.0 as weight
      from public.play_events e join public.beats b on b.id = e.beat_id
     where e.played_at > now() - interval '14 days' and e.user_id is not null and e.user_id <> b.producer_id
     group by e.beat_id, e.user_id, (e.played_at at time zone 'Asia/Karachi')::date
    union all
    select e.beat_id, e.played_at, 1.0 from public.play_events e
     where e.user_id is null and e.beat_id is not null and e.played_at > now() - interval '14 days'
    union all
    select oi.beat_id, o.created_at, 8.0
      from public.order_items oi join public.orders o on o.id = oi.order_id
     where o.status = 'paid' and oi.beat_id is not null and o.created_at > now() - interval '14 days'
    union all
    select l.beat_id, l.created_at, 3.0
      from public.likes l join public.beats b on b.id = l.beat_id
     where l.user_id <> b.producer_id and l.created_at > now() - interval '14 days'
  ), base as (
    select s.beat_id, sum(s.weight * power(0.5, extract(epoch from now() - s.at) / 259200.0)) as pts
      from signals s group by s.beat_id
  ), scored as (
    select b.id, b.producer_id,
           (coalesce(base.pts, 0) * (0.8 + 0.4 * (abs(hashtext(b.id::text || (now() at time zone 'Asia/Karachi')::date::text)::bigint) % 1000) / 1000.0))::double precision as pts
      from public.beats b left join base on base.beat_id = b.id
     where b.status = 'approved'
  ), ranked as (
    select id, pts, row_number() over (partition by producer_id order by pts desc, id) as rk from scored
  )
  select id, pts from ranked order by (rk > 1), pts desc, id
  limit least(greatest(p_limit, 1), 50);
$$;
revoke execute on function public.trending_beats(integer) from public;
grant execute on function public.trending_beats(integer) to anon, authenticated;
