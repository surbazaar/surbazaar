-- Play counts per live beat since a given time (for Top Charts: today / this week / this month).
create or replace function public.chart_plays(p_since timestamptz, p_limit int default 200)
returns table (beat_id uuid, plays bigint)
language sql stable security definer set search_path = '' as $$
  select e.beat_id, count(*) from public.play_events e
  join public.beats b on b.id = e.beat_id and b.status = 'approved'
  where e.beat_id is not null and e.played_at >= p_since
  group by e.beat_id order by 2 desc limit least(greatest(p_limit, 1), 500);
$$;
revoke execute on function public.chart_plays(timestamptz, int) from public;
grant execute on function public.chart_plays(timestamptz, int) to anon, authenticated;
