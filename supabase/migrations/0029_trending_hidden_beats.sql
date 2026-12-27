-- Single beats kept out of the home page Trending list (still on sale everywhere else).
-- To bring one back: delete its row.
create table if not exists public.trending_hidden_beats (
  beat_id uuid primary key references public.beats(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.trending_hidden_beats enable row level security;
revoke all on public.trending_hidden_beats from anon, authenticated;

insert into public.trending_hidden_beats (beat_id)
select b.id from public.beats b join public.producer_profiles p on p.user_id = b.producer_id
 where p.stage_name = 'HAMBurger' and b.title = 'EMO Beat Sample (unlooped)'
on conflict do nothing;

do $do$
declare d text := pg_get_functiondef('public.trending_beats(integer)'::regprocedure);
  a text := 'where h.producer_id = b.producer_id)';
begin
  if position(a in d) = 0 then raise exception 'anchor not found'; end if;
  execute replace(d, a, a || E'\n       and not exists (select 1 from public.trending_hidden_beats hb where hb.beat_id = b.id)');
end $do$;
