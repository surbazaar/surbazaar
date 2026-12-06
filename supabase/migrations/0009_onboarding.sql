-- Buyer onboarding: intent, favourite genres and tags, and when the user finished (or skipped) onboarding.
alter table public.profiles
  add column intent text check (intent in ('buy', 'sell', 'both')),
  add column fav_genres text[] not null default '{}',
  add column fav_tags text[] not null default '{}',
  add column onboarded_at timestamptz;

-- People who signed up before onboarding existed should not be sent through it.
update public.profiles set onboarded_at = created_at where onboarded_at is null;

-- Google sign-ups carry full_name/name instead of display_name.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, email)
  values (
    new.id,
    left(coalesce(
      nullif(new.raw_user_meta_data->>'display_name', ''),
      nullif(new.raw_user_meta_data->>'full_name', ''),
      nullif(new.raw_user_meta_data->>'name', ''),
      split_part(new.email, '@', 1)
    ), 80),
    new.email
  );
  return new;
end $$;

create or replace function public.save_onboarding(p_intent text, p_genres text[], p_tags text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_intent is not null and p_intent not in ('buy', 'sell', 'both') then raise exception 'bad intent'; end if;
  update public.profiles set
    intent = coalesce(p_intent, intent),
    fav_genres = coalesce((select array_agg(distinct lower(trim(g))) from unnest(coalesce(p_genres, '{}')) g where trim(g) <> ''), '{}'),
    fav_tags = coalesce((select array_agg(distinct lower(trim(t))) from unnest(coalesce(p_tags, '{}')) t where trim(t) <> ''), '{}'),
    onboarded_at = now()
  where id = auth.uid();
end $$;

revoke execute on function public.save_onboarding(text, text[], text[]) from public, anon;
grant execute on function public.save_onboarding(text, text[], text[]) to authenticated;

-- Most-used tags on live beats, for the tag picker.
create or replace function public.popular_tags(p_limit int default 40)
returns table (tag text, uses bigint)
language sql stable security definer set search_path = '' as $$
  select lower(t), count(*) from public.beats b, unnest(b.tags) t
  where b.status = 'approved' and trim(t) <> ''
  group by 1 order by 2 desc, 1 limit least(greatest(p_limit, 1), 100);
$$;
grant execute on function public.popular_tags(int) to anon, authenticated;
