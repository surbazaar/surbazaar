-- SurBazaar phase 1: social, sound kits, messaging, coupons, analytics, featured tracks, seller plans

-- ---------- Producer profile extras + plan ----------
alter table public.producer_profiles
  add column avatar_path text,
  add column banner_path text,
  add column instagram text,
  add column youtube text,
  add column soundcloud text,
  add column plan text not null default 'free' check (plan in ('free', 'pro')),
  add column pro_requested_at timestamptz;

create or replace function public.guard_producer_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.is_admin() then return new; end if;
  if tg_op = 'INSERT' then
    new.status := 'pending'; new.founding := false; new.commission_rate := 0.200;
    new.beat_limit := 20; new.review_note := null; new.reviewed_at := null; new.plan := 'free';
  else
    new.status := old.status; new.founding := old.founding; new.commission_rate := old.commission_rate;
    new.beat_limit := old.beat_limit; new.review_note := old.review_note; new.reviewed_at := old.reviewed_at;
    new.user_id := old.user_id; new.plan := old.plan;
    if old.status = 'rejected' then new.status := 'pending'; end if;
  end if;
  return new;
end $$;

-- ---------- Featured ("boosted") beats ----------
alter table public.beats add column featured_until timestamptz;
create index beats_featured_idx on public.beats (featured_until) where featured_until is not null;

create or replace function public.guard_beat()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_count int; v_limit int;
begin
  new.updated_at := now();
  if public.is_admin() then
    if new.status = 'approved' and new.published_at is null then new.published_at := now(); end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.producer_profiles where user_id = new.producer_id and status = 'approved') then
      raise exception 'Only approved producers can upload beats';
    end if;
    select count(*) into v_count from public.beats where producer_id = new.producer_id and status not in ('removed', 'rejected');
    select beat_limit into v_limit from public.producer_profiles where user_id = new.producer_id;
    if v_count >= v_limit then
      raise exception 'Upload limit reached (% beats on your plan)', v_limit;
    end if;
    new.status := 'pending'; new.review_note := null; new.plays := 0; new.published_at := null; new.featured_until := null;
  else
    new.producer_id := old.producer_id; new.plays := old.plays; new.published_at := old.published_at;
    new.review_note := old.review_note; new.featured_until := old.featured_until;
    if new.status = 'removed' and old.status <> 'sold_exclusive' then
      null;
    elsif old.status = 'sold_exclusive' then
      new := old;
    elsif old.status in ('approved', 'rejected', 'removed') then
      new.status := 'pending';
    else
      new.status := old.status;
    end if;
  end if;
  return new;
end $$;

-- ---------- Follows & likes ----------
create table public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  producer_id uuid not null references public.producer_profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, producer_id),
  check (follower_id <> producer_id)
);
create index follows_producer_idx on public.follows (producer_id);

create table public.likes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  beat_id uuid not null references public.beats(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, beat_id)
);
create index likes_beat_idx on public.likes (beat_id);

alter table public.follows enable row level security;
alter table public.likes enable row level security;
create policy "follows: public read" on public.follows for select using (true);
create policy "follows: own insert" on public.follows for insert with check (follower_id = (select auth.uid()));
create policy "follows: own delete" on public.follows for delete using (follower_id = (select auth.uid()));
create policy "likes: public read" on public.likes for select using (true);
create policy "likes: own insert" on public.likes for insert with check (user_id = (select auth.uid()));
create policy "likes: own delete" on public.likes for delete using (user_id = (select auth.uid()));

-- ---------- Play events (for analytics) ----------
create table public.play_events (
  id bigint generated always as identity primary key,
  beat_id uuid references public.beats(id) on delete cascade,
  kit_id uuid,
  user_id uuid,
  played_at timestamptz not null default now()
);
create index play_events_beat_idx on public.play_events (beat_id, played_at);
create index play_events_kit_idx on public.play_events (kit_id, played_at);
alter table public.play_events enable row level security;  -- no policies: only definer functions touch it

-- ---------- Sound kits ----------
create type public.kit_type as enum ('drum_kit', 'loop_kit', 'one_shots', 'midi_kit', 'presets', 'vocal_pack', 'other');

create table public.sound_kits (
  id uuid primary key default gen_random_uuid(),
  producer_id uuid not null references public.producer_profiles(user_id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  description text check (char_length(description) <= 2000),
  kit_type public.kit_type not null default 'drum_kit',
  genre text,
  tags text[] not null default '{}',
  price_pkr int not null default 0 check (price_pkr >= 0),
  artwork_path text,
  preview_path text,        -- public bucket "previews": {producer}/kits/{kit}/preview.mp3
  has_file boolean not null default false,  -- private bucket "masters": {producer}/kits/{kit}/kit.zip
  file_hash text,
  status public.beat_status not null default 'pending',
  review_note text,
  plays int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  search tsvector generated always as (
    to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(genre, '') || ' ' || coalesce(public.immutable_join(tags), ''))
  ) stored
);
alter table public.play_events add constraint play_events_kit_fk foreign key (kit_id) references public.sound_kits(id) on delete cascade;
create index sound_kits_status_idx on public.sound_kits (status, published_at desc);
create index sound_kits_producer_idx on public.sound_kits (producer_id);
create index sound_kits_search_idx on public.sound_kits using gin (search);

create or replace function public.guard_kit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  if public.is_admin() then
    if new.status = 'approved' and new.published_at is null then new.published_at := now(); end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.producer_profiles where user_id = new.producer_id and status = 'approved') then
      raise exception 'Only approved producers can upload sound kits';
    end if;
    new.status := 'pending'; new.review_note := null; new.plays := 0; new.published_at := null;
  else
    new.producer_id := old.producer_id; new.plays := old.plays; new.published_at := old.published_at;
    new.review_note := old.review_note;
    if new.status = 'removed' then null;
    elsif old.status in ('approved', 'rejected', 'removed') then new.status := 'pending';
    else new.status := old.status;
    end if;
  end if;
  return new;
end $$;
create trigger guard_kit before insert or update on public.sound_kits
  for each row execute function public.guard_kit();
revoke execute on function public.guard_kit() from public, anon, authenticated;

alter table public.sound_kits enable row level security;
create policy "kits: public read live" on public.sound_kits for select
  using (status = 'approved' or producer_id = (select auth.uid()) or (select public.is_admin()));
create policy "kits: producer insert" on public.sound_kits for insert with check (producer_id = (select auth.uid()));
create policy "kits: producer/admin update" on public.sound_kits for update
  using (producer_id = (select auth.uid()) or (select public.is_admin()));

create table public.cart_kits (
  user_id uuid not null references public.profiles(id) on delete cascade,
  kit_id uuid not null references public.sound_kits(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, kit_id)
);
alter table public.cart_kits enable row level security;
create policy "cart_kits: own" on public.cart_kits for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Order items can now be a beat licence or a sound kit
alter table public.order_items
  alter column beat_id drop not null,
  alter column licence_type drop not null,
  add column kit_id uuid references public.sound_kits(id),
  add column list_price_pkr int,
  add column discount_pkr int not null default 0,
  add column coupon_code text,
  add constraint order_items_kind_chk check (
    (beat_id is not null and licence_type is not null and kit_id is null) or (kit_id is not null and beat_id is null)
  );
update public.order_items set list_price_pkr = price_pkr where list_price_pkr is null;
create index order_items_kit_idx on public.order_items (kit_id);

-- ---------- Coupons (producer discount codes) ----------
create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  producer_id uuid not null references public.producer_profiles(user_id) on delete cascade,
  code text not null check (code ~ '^[A-Za-z0-9_-]{3,20}$'),
  percent_off int not null check (percent_off between 5 and 90),
  applies_to text not null default 'all' check (applies_to in ('all', 'beats', 'kits')),
  max_uses int check (max_uses is null or max_uses > 0),
  uses int not null default 0,
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index coupons_producer_code_idx on public.coupons (producer_id, upper(code));
alter table public.coupons enable row level security;
create policy "coupons: producer manage own" on public.coupons for all
  using (producer_id = (select auth.uid()) or (select public.is_admin()))
  with check (producer_id = (select auth.uid()));

-- Cart lines with server-side prices and coupon discount
create or replace function public._cart_lines(p_uid uuid, p_coupon text)
returns table (kind text, item_id uuid, title text, producer_id uuid, producer_name text,
               licence_type public.licence_type, list_price int, discount int, commission numeric, available boolean)
language sql stable security definer set search_path = '' as $$
  with c as (
    select * from public.coupons
    where p_coupon is not null and upper(code) = upper(trim(p_coupon)) and active
      and (expires_at is null or expires_at > now()) and (max_uses is null or uses < max_uses)
  )
  select 'beat', b.id, b.title, b.producer_id, p.stage_name, ci.licence_type, coalesce(l.price_pkr, 0),
         coalesce((select round(coalesce(l.price_pkr, 0) * c.percent_off / 100.0)::int from c
                   where c.producer_id = b.producer_id and c.applies_to in ('all', 'beats')), 0),
         p.commission_rate, (b.status = 'approved' and coalesce(l.enabled, false))
  from public.cart_items ci
  join public.beats b on b.id = ci.beat_id
  join public.producer_profiles p on p.user_id = b.producer_id
  left join public.beat_licences l on l.beat_id = ci.beat_id and l.licence_type = ci.licence_type
  where ci.user_id = p_uid and ci.licence_type <> 'free'
  union all
  select 'kit', k.id, k.title, k.producer_id, p.stage_name, null, k.price_pkr,
         coalesce((select round(k.price_pkr * c.percent_off / 100.0)::int from c
                   where c.producer_id = k.producer_id and c.applies_to in ('all', 'kits')), 0),
         p.commission_rate, (k.status = 'approved' and k.has_file)
  from public.cart_kits ck
  join public.sound_kits k on k.id = ck.kit_id
  join public.producer_profiles p on p.user_id = k.producer_id
  where ck.user_id = p_uid;
$$;
revoke execute on function public._cart_lines(uuid, text) from public, anon, authenticated;

create or replace function public.cart_quote(p_coupon text default null)
returns json language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v json; v_disc int;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  select coalesce(sum(discount) filter (where available), 0) into v_disc from public._cart_lines(v_uid, p_coupon);
  select json_build_object(
    'items', coalesce(json_agg(json_build_object(
        'kind', kind, 'item_id', item_id, 'title', title, 'producer_name', producer_name,
        'licence_type', licence_type, 'list_price', list_price, 'discount', discount,
        'price', list_price - discount, 'available', available)), '[]'::json),
    'subtotal', coalesce(sum(list_price) filter (where available), 0),
    'discount', v_disc,
    'total', coalesce(sum(list_price - discount) filter (where available), 0),
    'coupon', case when p_coupon is null or trim(p_coupon) = '' then null
                   when v_disc > 0 then 'applied' else 'invalid' end)
  into v from public._cart_lines(v_uid, p_coupon);
  return v;
end $$;

drop function public.create_order_from_cart(text);
create or replace function public.create_order_from_cart(p_buyer_name text, p_coupon text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_order uuid; v_total int := 0; r record; v_price int; v_fee int; v_used boolean := false;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if coalesce(trim(p_buyer_name), '') = '' then raise exception 'Licensee name is required'; end if;
  if not exists (select 1 from public._cart_lines(v_uid, null)) then raise exception 'Cart is empty'; end if;

  insert into public.orders (buyer_id, buyer_name, buyer_email)
  values (v_uid, trim(p_buyer_name), (select email from public.profiles where id = v_uid))
  returning id into v_order;

  for r in select * from public._cart_lines(v_uid, p_coupon) loop
    if not r.available then raise exception '"%" is no longer available. Remove it from your cart.', r.title; end if;
    if r.producer_id = v_uid then raise exception 'You cannot buy your own item'; end if;
    v_price := r.list_price - r.discount;
    v_fee := round(v_price * r.commission);
    if r.discount > 0 then v_used := true; end if;
    insert into public.order_items (order_id, beat_id, kit_id, producer_id, beat_title, producer_name, licence_type,
                                    list_price_pkr, discount_pkr, coupon_code, price_pkr, commission_rate,
                                    platform_fee_pkr, producer_earning_pkr)
    values (v_order, case when r.kind = 'beat' then r.item_id end, case when r.kind = 'kit' then r.item_id end,
            r.producer_id, r.title, r.producer_name, r.licence_type, r.list_price, r.discount,
            case when r.discount > 0 then upper(trim(p_coupon)) end, v_price, r.commission, v_fee, v_price - v_fee);
    v_total := v_total + v_price;
  end loop;

  if v_used then
    update public.coupons set uses = uses + 1
    where upper(code) = upper(trim(p_coupon))
      and producer_id in (select producer_id from public.order_items where order_id = v_order and discount_pkr > 0);
  end if;

  update public.orders set total_pkr = v_total where id = v_order;
  delete from public.cart_items where user_id = v_uid;
  delete from public.cart_kits where user_id = v_uid;
  if v_total = 0 then perform public._mark_order_paid(v_order); end if;
  return v_order;
end $$;
revoke execute on function public.create_order_from_cart(text, text) from public, anon;
grant execute on function public.create_order_from_cart(text, text) to authenticated;
revoke execute on function public.cart_quote(text) from public, anon;
grant execute on function public.cart_quote(text) to authenticated;

-- Buyer downloads: beats as before, plus {producer}/kits/{kit}/kit.zip for paid kit orders
create or replace function public.can_download_master(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select
    (storage.foldername(p_name))[1] = auth.uid()::text
    or public.is_admin()
    or exists (
      select 1 from public.order_items oi join public.orders o on o.id = oi.order_id
      where o.buyer_id = auth.uid() and o.status = 'paid'
        and oi.beat_id::text = (storage.foldername(p_name))[2]
        and case storage.filename(p_name)
              when 'master.mp3' then oi.licence_type in ('basic', 'premium', 'unlimited', 'exclusive')
              when 'master.wav' then oi.licence_type in ('premium', 'unlimited', 'exclusive')
              when 'stems.zip' then oi.licence_type in ('unlimited', 'exclusive')
              else false end)
    or exists (
      select 1 from public.order_items oi join public.orders o on o.id = oi.order_id
      where o.buyer_id = auth.uid() and o.status = 'paid'
        and (storage.foldername(p_name))[2] = 'kits'
        and oi.kit_id::text = (storage.foldername(p_name))[3]
        and storage.filename(p_name) = 'kit.zip');
$$;

-- Licence verification now covers kits too
drop function public.verify_licence(text);
create or replace function public.verify_licence(p_code text)
returns table (licence_code text, licence_type public.licence_type, item_kind text, beat_title text, producer_name text,
               licensee text, issued_at timestamptz, valid boolean)
language sql stable security definer set search_path = '' as $$
  select oi.licence_code, oi.licence_type, case when oi.kit_id is not null then 'kit' else 'beat' end,
         oi.beat_title, oi.producer_name, o.buyer_name, o.paid_at, (o.status = 'paid')
  from public.order_items oi join public.orders o on o.id = oi.order_id
  where oi.licence_code = upper(trim(p_code)) and o.status in ('paid', 'refunded');
$$;

-- Plays: counter + event row for analytics
create or replace function public.increment_play(p_beat uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.beats set plays = plays + 1 where id = p_beat and status in ('approved', 'sold_exclusive');
  if found then insert into public.play_events (beat_id, user_id) values (p_beat, auth.uid()); end if;
end $$;

create or replace function public.increment_kit_play(p_kit uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.sound_kits set plays = plays + 1 where id = p_kit and status = 'approved';
  if found then insert into public.play_events (kit_id, user_id) values (p_kit, auth.uid()); end if;
end $$;

-- ---------- Messaging ----------
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  check (user_a < user_b),
  unique (user_a, user_b)
);
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index messages_conv_idx on public.messages (conversation_id, created_at);
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
create policy "conversations: participants read" on public.conversations for select
  using ((select auth.uid()) in (user_a, user_b));
create policy "messages: participants read" on public.messages for select
  using (exists (select 1 from public.conversations c where c.id = conversation_id and (select auth.uid()) in (c.user_a, c.user_b)));
create policy "messages: participants send" on public.messages for insert
  with check (sender_id = (select auth.uid())
              and exists (select 1 from public.conversations c where c.id = conversation_id and (select auth.uid()) in (c.user_a, c.user_b)));

create or replace function public.touch_conversation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  return new;
end $$;
create trigger messages_touch after insert on public.messages for each row execute function public.touch_conversation();
revoke execute on function public.touch_conversation() from public, anon, authenticated;

-- Start (or reuse) a 1:1 conversation. Anyone may message an approved producer; producers and admins may
-- message anyone who already wrote to them or bought from them; admins may message anyone.
create or replace function public.start_conversation(p_other uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); a uuid; b uuid; v_id uuid;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if p_other = v_uid then raise exception 'You cannot message yourself'; end if;
  if not (public.is_admin()
          or exists (select 1 from public.producer_profiles where user_id = p_other and status = 'approved')
          or exists (select 1 from public.profiles where id = p_other and role = 'admin')
          or exists (select 1 from public.order_items oi join public.orders o on o.id = oi.order_id
                     where oi.producer_id = v_uid and o.buyer_id = p_other)) then
    raise exception 'You can only message producers or your customers';
  end if;
  a := least(v_uid, p_other); b := greatest(v_uid, p_other);
  insert into public.conversations (user_a, user_b) values (a, b) on conflict (user_a, user_b) do nothing;
  select id into v_id from public.conversations where user_a = a and user_b = b;
  return v_id;
end $$;

create or replace function public.my_conversations()
returns table (id uuid, other_id uuid, other_name text, other_slug text, last_body text, last_at timestamptz, unread int)
language sql stable security definer set search_path = '' as $$
  select c.id, o.id, coalesce(pp.stage_name, nullif(o.display_name, ''), 'User'), pp.slug,
         (select m.body from public.messages m where m.conversation_id = c.id order by m.created_at desc limit 1),
         c.last_message_at,
         (select count(*)::int from public.messages m where m.conversation_id = c.id and m.sender_id <> auth.uid() and m.read_at is null)
  from public.conversations c
  join public.profiles o on o.id = case when c.user_a = auth.uid() then c.user_b else c.user_a end
  left join public.producer_profiles pp on pp.user_id = o.id and pp.status = 'approved'
  where auth.uid() in (c.user_a, c.user_b)
  order by c.last_message_at desc;
$$;

create or replace function public.mark_conversation_read(p_conv uuid)
returns void language sql security definer set search_path = '' as $$
  update public.messages m set read_at = now()
  from public.conversations c
  where m.conversation_id = p_conv and c.id = p_conv and auth.uid() in (c.user_a, c.user_b)
    and m.sender_id <> auth.uid() and m.read_at is null;
$$;

create or replace function public.unread_count()
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.messages m join public.conversations c on c.id = m.conversation_id
  where auth.uid() in (c.user_a, c.user_b) and m.sender_id <> auth.uid() and m.read_at is null;
$$;

-- ---------- Directory, stats & analytics ----------
create or replace function public.musicians(p_q text default null, p_limit int default 60)
returns table (user_id uuid, stage_name text, slug text, city text, avatar_path text, founding boolean, plan text,
               followers bigint, beats bigint)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.stage_name, p.slug, p.city, p.avatar_path, p.founding, p.plan,
         (select count(*) from public.follows f where f.producer_id = p.user_id),
         (select count(*) from public.beats b where b.producer_id = p.user_id and b.status = 'approved')
  from public.producer_profiles p
  where p.status = 'approved'
    and (p_q is null or trim(p_q) = '' or p.stage_name ilike '%' || trim(p_q) || '%' or p.city ilike '%' || trim(p_q) || '%')
  order by 8 desc, p.created_at
  limit least(greatest(p_limit, 1), 200);
$$;

create or replace function public.producer_analytics(p_days int default 30)
returns json language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); d int := least(greatest(p_days, 7), 365);
begin
  if not exists (select 1 from public.producer_profiles where user_id = v_uid and status = 'approved') then
    raise exception 'Producers only';
  end if;
  return json_build_object(
    'days', d,
    'daily', (select json_agg(json_build_object('day', day::date, 'plays', coalesce(pl.n, 0), 'sales', coalesce(sa.n, 0), 'earnings', coalesce(sa.amt, 0)) order by day)
              from generate_series((now() at time zone 'Asia/Karachi')::date - (d - 1), (now() at time zone 'Asia/Karachi')::date, interval '1 day') day
              left join (select (e.played_at at time zone 'Asia/Karachi')::date dd, count(*) n from public.play_events e
                         left join public.beats b on b.id = e.beat_id left join public.sound_kits k on k.id = e.kit_id
                         where coalesce(b.producer_id, k.producer_id) = v_uid group by 1) pl on pl.dd = day::date
              left join (select (o.paid_at at time zone 'Asia/Karachi')::date dd, count(*) n, sum(oi.producer_earning_pkr) amt
                         from public.order_items oi join public.orders o on o.id = oi.order_id
                         where oi.producer_id = v_uid and o.status = 'paid' group by 1) sa on sa.dd = day::date),
    'followers', (select count(*) from public.follows where producer_id = v_uid),
    'likes', (select count(*) from public.likes l join public.beats b on b.id = l.beat_id where b.producer_id = v_uid),
    'plays_total', (select coalesce(sum(plays), 0) from public.beats where producer_id = v_uid)
                   + (select coalesce(sum(plays), 0) from public.sound_kits where producer_id = v_uid),
    'top', (select json_agg(t) from (
              select b.id, b.title, b.plays,
                     (select count(*) from public.likes l where l.beat_id = b.id) likes,
                     (select count(*) from public.order_items oi join public.orders o on o.id = oi.order_id
                       where oi.beat_id = b.id and o.status = 'paid') sales
              from public.beats b where b.producer_id = v_uid and b.status in ('approved', 'sold_exclusive')
              order by b.plays desc limit 10) t)
  );
end $$;

-- ---------- Seller plan requests ----------
create or replace function public.request_pro_plan()
returns void language sql security definer set search_path = '' as $$
  update public.producer_profiles set pro_requested_at = now()
  where user_id = auth.uid() and status = 'approved' and plan = 'free';
$$;

create or replace function public.admin_set_plan(p_user uuid, p_plan text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update public.producer_profiles
     set plan = p_plan,
         pro_requested_at = null,
         beat_limit = case when p_plan = 'pro' then 1000 else 20 end,
         commission_rate = case when founding then commission_rate when p_plan = 'pro' then 0.100 else 0.200 end
   where user_id = p_user;
end $$;

create or replace function public.admin_feature_beat(p_beat uuid, p_days int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update public.beats set featured_until = case when p_days > 0 then now() + make_interval(days => p_days) end
  where id = p_beat;
end $$;

create or replace function public.admin_review_kit(p_kit uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update public.sound_kits set status = case when p_approve then 'approved'::public.beat_status else 'rejected'::public.beat_status end,
         review_note = p_note where id = p_kit;
end $$;

create or replace function public.admin_stats()
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return json_build_object(
    'users', (select count(*) from public.profiles),
    'producers_approved', (select count(*) from public.producer_profiles where status = 'approved'),
    'producers_pending', (select count(*) from public.producer_profiles where status = 'pending'),
    'pro_requests', (select count(*) from public.producer_profiles where pro_requested_at is not null and plan = 'free'),
    'beats_live', (select count(*) from public.beats where status = 'approved'),
    'beats_pending', (select count(*) from public.beats where status = 'pending'),
    'kits_live', (select count(*) from public.sound_kits where status = 'approved'),
    'kits_pending', (select count(*) from public.sound_kits where status = 'pending'),
    'orders_pending', (select count(*) from public.orders where status = 'pending_payment'),
    'orders_paid_30d', (select count(*) from public.orders where status = 'paid' and paid_at > now() - interval '30 days' and total_pkr > 0),
    'gmv_30d', (select coalesce(sum(total_pkr), 0) from public.orders where status = 'paid' and paid_at > now() - interval '30 days'),
    'platform_fee_30d', (select coalesce(sum(oi.platform_fee_pkr), 0) from public.order_items oi join public.orders o on o.id = oi.order_id
                          where o.status = 'paid' and o.paid_at > now() - interval '30 days'),
    'payouts_requested', (select coalesce(sum(amount_pkr), 0) from public.payouts where status = 'requested'),
    'reports_open', (select count(*) from public.reports where status = 'open')
  );
end $$;

-- ---------- Grants ----------
do $$
declare f text;
begin
  foreach f in array array[
    'public.start_conversation(uuid)', 'public.my_conversations()', 'public.mark_conversation_read(uuid)',
    'public.unread_count()', 'public.producer_analytics(int)', 'public.request_pro_plan()',
    'public.admin_set_plan(uuid, text)', 'public.admin_feature_beat(uuid, int)', 'public.admin_review_kit(uuid, boolean, text)',
    'public.admin_stats()', 'public.can_download_master(text)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
-- musicians, verify_licence, increment_play, increment_kit_play stay public for visitors.
