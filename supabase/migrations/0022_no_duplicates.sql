-- 1. The same preview file can't be listed twice, by anyone (the producer's own re-upload included).
--    Removed beats don't count, so a producer can re-upload after taking a beat down.
create or replace function public.hash_owner(p_hash text)
returns text language sql stable security definer set search_path = '' as $$
  select case when bool_or(producer_id = (select auth.uid())) then 'own' when count(*) > 0 then 'other' end
  from public.beats where file_hash = p_hash and status <> 'removed';
$$;
grant execute on function public.hash_owner(text) to authenticated;

create or replace function public.block_duplicate_beat()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_title text; v_own boolean;
begin
  if new.file_hash is null or new.status = 'removed' then return new; end if;
  select title, producer_id = new.producer_id into v_title, v_own from public.beats
  where file_hash = new.file_hash and status <> 'removed' and id <> new.id limit 1;
  if v_title is not null then
    if v_own then raise exception 'You already uploaded this beat ("%"). Edit that one instead of uploading it again.', v_title;
    else raise exception 'This preview matches a beat another producer already uploaded. If it''s yours, contact support.';
    end if;
  end if;
  return new;
end $$;
-- The one live duplicate (same producer, same file, uploaded twice 12 minutes apart, no sales):
-- take down the earlier copy and keep the later one.
update public.beats set status = 'removed',
  review_note = 'Removed automatically: duplicate of your later upload of the same beat. Edit that one instead.'
where id = '0160ba6c-b489-42af-a03d-f8cf4e08df68' and status = 'approved'
  and not exists (select 1 from public.order_items where beat_id = '0160ba6c-b489-42af-a03d-f8cf4e08df68');

create trigger beats_no_duplicate before insert or update of file_hash, status on public.beats
  for each row execute function public.block_duplicate_beat();

-- 2. Free download: reuse the licence the buyer already has instead of making a new order each click.
create or replace function public.claim_free_licence(p_beat uuid, p_buyer_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_order uuid; b record;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if coalesce(trim(p_buyer_name), '') = '' then raise exception 'Licensee name is required'; end if;
  select o.id into v_order from public.orders o join public.order_items oi on oi.order_id = o.id
  where o.buyer_id = v_uid and o.status = 'paid' and oi.beat_id = p_beat and oi.licence_type = 'free'
  order by o.created_at desc limit 1;
  if v_order is not null then return v_order; end if;
  select bt.id, bt.title, bt.producer_id, p.stage_name into b
  from public.beats bt
  join public.producer_profiles p on p.user_id = bt.producer_id
  join public.beat_licences l on l.beat_id = bt.id and l.licence_type = 'free' and l.enabled
  where bt.id = p_beat and bt.status = 'approved';
  if b.id is null then raise exception 'Free licence is not offered for this beat'; end if;
  insert into public.orders (buyer_id, buyer_name, buyer_email, total_pkr, payment_method, status, paid_at)
  values (v_uid, trim(p_buyer_name), (select email from public.profiles where id = v_uid), 0, 'free', 'paid', now())
  returning id into v_order;
  insert into public.order_items (order_id, beat_id, producer_id, beat_title, producer_name, licence_type,
                                  price_pkr, commission_rate, platform_fee_pkr, producer_earning_pkr)
  values (v_order, b.id, b.producer_id, b.title, b.stage_name, 'free', 0, 0, 0, 0);
  return v_order;
end $$;

-- 3. Don't sell a buyer a licence they already own (or a lower one). Upgrading to a higher licence is fine.
create or replace function public._licence_rank(t public.licence_type)
returns int language sql immutable set search_path = '' as $$
  select case t::text when 'free' then 0 when 'basic' then 1 when 'premium' then 2 when 'unlimited' then 3 when 'exclusive' then 4 else 0 end;
$$;

create or replace function public._owned_rank(p_user uuid, p_beat uuid)
returns int language sql stable security definer set search_path = '' as $$
  select coalesce(max(public._licence_rank(oi.licence_type)), -1)
  from public.order_items oi join public.orders o on o.id = oi.order_id
  where o.buyer_id = p_user and o.status = 'paid' and oi.beat_id = p_beat and oi.licence_type <> 'free';
$$;

create or replace function public.block_owned_licence()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_owned int;
begin
  if new.beat_id is null or new.licence_type = 'free' then return new; end if;
  if tg_table_name = 'cart_items' then v_user := new.user_id;
  else select buyer_id into v_user from public.orders where id = new.order_id; end if;
  v_owned := public._owned_rank(v_user, new.beat_id);
  if v_owned >= public._licence_rank(new.licence_type) then
    raise exception 'You already own a licence for this beat that covers this. Pick a higher licence to upgrade.';
  end if;
  return new;
end $$;
create trigger cart_no_owned before insert or update of licence_type on public.cart_items
  for each row execute function public.block_owned_licence();
create trigger order_items_no_owned before insert on public.order_items
  for each row execute function public.block_owned_licence();
