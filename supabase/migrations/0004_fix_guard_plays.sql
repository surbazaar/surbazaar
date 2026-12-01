-- Fix: play-count updates by visitors were treated as producer edits (beat sent back to review, plays not counted).
-- Trusted definer functions set a transaction-local flag; guards also only re-review when content really changed.

create or replace function public.guard_beat()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_count int; v_limit int;
begin
  new.updated_at := now();
  if public.is_admin() or current_setting('surbazaar.trusted', true) = 'on' then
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
    if old.status = 'sold_exclusive' then
      new := old;
    elsif new.status = 'removed' then
      null;
    elsif old.status = 'removed' and new.status is distinct from 'removed' then
      new.status := 'pending';
    elsif (new.title, new.description, new.genre, new.moods, new.instruments, new.tags, new.bpm, new.musical_key,
           new.ai_generated, new.ai_tool, new.preview_path, new.artwork_path, new.has_mp3, new.has_wav, new.has_stems, new.file_hash)
          is distinct from
          (old.title, old.description, old.genre, old.moods, old.instruments, old.tags, old.bpm, old.musical_key,
           old.ai_generated, old.ai_tool, old.preview_path, old.artwork_path, old.has_mp3, old.has_wav, old.has_stems, old.file_hash)
          and old.status in ('approved', 'rejected') then
      new.status := 'pending';
    else
      new.status := old.status;
    end if;
  end if;
  return new;
end $$;

create or replace function public.guard_kit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  if public.is_admin() or current_setting('surbazaar.trusted', true) = 'on' then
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
    if new.status = 'removed' then
      null;
    elsif old.status = 'removed' then
      new.status := 'pending';
    elsif (new.title, new.description, new.kit_type, new.genre, new.tags, new.price_pkr, new.artwork_path, new.preview_path, new.has_file, new.file_hash)
          is distinct from
          (old.title, old.description, old.kit_type, old.genre, old.tags, old.price_pkr, old.artwork_path, old.preview_path, old.has_file, old.file_hash)
          and old.status in ('approved', 'rejected') then
      new.status := 'pending';
    else
      new.status := old.status;
    end if;
  end if;
  return new;
end $$;

create or replace function public.increment_play(p_beat uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('surbazaar.trusted', 'on', true);
  update public.beats set plays = plays + 1 where id = p_beat and status in ('approved', 'sold_exclusive');
  if found then insert into public.play_events (beat_id, user_id) values (p_beat, auth.uid()); end if;
  perform set_config('surbazaar.trusted', 'off', true);
end $$;

create or replace function public.increment_kit_play(p_kit uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('surbazaar.trusted', 'on', true);
  update public.sound_kits set plays = plays + 1 where id = p_kit and status = 'approved';
  if found then insert into public.play_events (kit_id, user_id) values (p_kit, auth.uid()); end if;
  perform set_config('surbazaar.trusted', 'off', true);
end $$;

-- _mark_order_paid can run as the buyer (free orders): mark exclusives as sold through the trusted path.
create or replace function public._mark_order_paid(p_order uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if (select status from public.orders where id = p_order for update) <> 'pending_payment' then
    raise exception 'Order is not awaiting payment';
  end if;
  perform set_config('surbazaar.trusted', 'on', true);
  for r in select * from public.order_items where order_id = p_order loop
    if r.licence_type = 'exclusive' then
      if (select status from public.beats where id = r.beat_id for update) <> 'approved' then
        raise exception 'Exclusive for "%" was already sold. Refund or cancel this order.', r.beat_title;
      end if;
      update public.beats set status = 'sold_exclusive' where id = r.beat_id;
      delete from public.cart_items where beat_id = r.beat_id;
    end if;
    if r.producer_earning_pkr > 0 then
      insert into public.wallet_entries (producer_id, amount_pkr, kind, order_item_id, available_at)
      values (r.producer_id, r.producer_earning_pkr, 'sale', r.id, now() + interval '7 days');
    end if;
  end loop;
  perform set_config('surbazaar.trusted', 'off', true);
  update public.orders set status = 'paid', paid_at = now() where id = p_order;
end $$;
revoke execute on function public._mark_order_paid(uuid) from public, anon, authenticated;

-- The business account becomes admin automatically when it signs up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, email, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)), new.email,
          case when lower(new.email) = 'surbazaar27@gmail.com' then 'admin'::public.user_role else 'buyer'::public.user_role end);
  return new;
end $$;
update public.profiles set role = 'admin' where lower(email) = 'surbazaar27@gmail.com';
