-- Home page "Top producers": only producers with a beat on sale, ranked by the last 30 days (halving every 7 days):
-- plays 1, likes 3, paid sales 15, new follower 5; plus 2 per follower overall and 4 per beat uploaded in 14 days (max 3).
-- A small shuffle (+/-15%) changes at midnight Pakistan time. Own plays/likes and purchases don't count.
create or replace function public.top_producers(p_limit integer default 10)
returns table (user_id uuid, stage_name text, slug text, city text, avatar_path text, founding boolean, plan text,
               verified boolean, followers bigint, beats bigint, score double precision)
language sql stable security definer set search_path = '' as $$
  with signals as (
    select b.producer_id, max(e.played_at) as at, 1.0 as weight
      from public.play_events e join public.beats b on b.id = e.beat_id
     where e.played_at > now() - interval '30 days' and e.user_id is not null and e.user_id <> b.producer_id
     group by b.producer_id, e.beat_id, e.user_id, (e.played_at at time zone 'Asia/Karachi')::date
    union all
    select b.producer_id, e.played_at, 1.0
      from public.play_events e join public.beats b on b.id = e.beat_id
     where e.user_id is null and e.played_at > now() - interval '30 days'
    union all
    select b.producer_id, l.created_at, 3.0
      from public.likes l join public.beats b on b.id = l.beat_id
     where l.user_id <> b.producer_id and l.created_at > now() - interval '30 days'
    union all
    select b.producer_id, o.created_at, 15.0
      from public.order_items oi join public.orders o on o.id = oi.order_id join public.beats b on b.id = oi.beat_id
     where o.status = 'paid' and oi.price_pkr > 0 and o.buyer_id <> b.producer_id and o.created_at > now() - interval '30 days'
    union all
    select f.producer_id, f.created_at, 5.0 from public.follows f
     where f.follower_id <> f.producer_id and f.created_at > now() - interval '30 days'
  ), recent as (
    select s.producer_id, sum(s.weight * power(0.5, extract(epoch from now() - s.at) / 604800.0)) as pts
      from signals s group by s.producer_id
  ), cat as (
    select b.producer_id, count(*) as n, count(*) filter (where b.published_at > now() - interval '14 days') as fresh
      from public.beats b where b.status = 'approved' group by b.producer_id
  ), scored as (
    select p.user_id, p.stage_name, p.slug, p.city, p.avatar_path, p.founding, p.plan, p.verified,
           fl.n as followers, cat.n as beats,
           ((coalesce(r.pts, 0) + 2.0 * fl.n + 4.0 * least(cat.fresh, 3))
             * (0.85 + 0.3 * (abs(hashtext(p.user_id::text || (now() at time zone 'Asia/Karachi')::date::text)::bigint) % 1000) / 1000.0))::double precision as score
      from public.producer_profiles p
      join cat on cat.producer_id = p.user_id
      left join recent r on r.producer_id = p.user_id
      cross join lateral (select count(*) as n from public.follows f where f.producer_id = p.user_id) fl
     where p.status = 'approved'
  )
  select * from scored s order by s.score desc, s.user_id limit least(greatest(p_limit, 1), 50);
$$;
revoke execute on function public.top_producers(integer) from public;
grant execute on function public.top_producers(integer) to anon, authenticated;
