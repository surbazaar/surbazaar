-- Open marketplace: producers start selling instantly and uploads go live immediately.
-- Moderation happens after the fact (reports, admin takedown, suspension). Identity (CNIC)
-- is collected before the first payout instead of at signup.

alter table public.producer_profiles add column if not exists verified boolean not null default false;

-- KYC fields become optional at signup; required at payout time.
alter table public.producer_private alter column legal_name drop not null;
alter table public.producer_private alter column cnic drop not null;
alter table public.producer_private alter column phone drop not null;

create or replace function public.guard_producer_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.is_admin() or current_setting('surbazaar.trusted', true) = 'on' then return new; end if;
  if tg_op = 'INSERT' then
    new.status := 'approved'; new.founding := false; new.commission_rate := 0.200;
    new.beat_limit := 20; new.review_note := null; new.reviewed_at := now(); new.plan := 'free';
    new.verified := false;
  else
    new.status := old.status; new.founding := old.founding; new.commission_rate := old.commission_rate;
    new.beat_limit := old.beat_limit; new.review_note := old.review_note; new.reviewed_at := old.reviewed_at;
    new.user_id := old.user_id; new.plan := old.plan; new.verified := old.verified;
  end if;
  return new;
end $$;

-- Becoming a producer upgrades the account role right away.
create or replace function public.promote_new_producer()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'approved' then
    update public.profiles set role = 'producer' where id = new.user_id and role = 'buyer';
  end if;
  return new;
end $$;
drop trigger if exists promote_new_producer on public.producer_profiles;
create trigger promote_new_producer after insert or update of status on public.producer_profiles
  for each row execute function public.promote_new_producer();
revoke execute on function public.promote_new_producer() from public, anon, authenticated;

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
      raise exception 'Your seller account is suspended';
    end if;
    select count(*) into v_count from public.beats where producer_id = new.producer_id and status not in ('removed', 'rejected');
    select beat_limit into v_limit from public.producer_profiles where user_id = new.producer_id;
    if v_count >= v_limit then
      raise exception 'Upload limit reached (% beats on your plan)', v_limit;
    end if;
    new.status := 'approved'; new.review_note := null; new.plays := 0; new.published_at := now(); new.featured_until := null;
  else
    new.producer_id := old.producer_id; new.plays := old.plays; new.published_at := old.published_at;
    new.review_note := old.review_note; new.featured_until := old.featured_until;
    if old.status = 'sold_exclusive' then
      new := old;
    elsif old.status = 'rejected' then
      new.status := 'rejected';                 -- taken down by admin: producer can't relist it
    elsif new.status = 'removed' then
      null;                                      -- producer takes it down
    elsif old.status = 'removed' then
      new.status := 'approved';                  -- producer relists it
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
      raise exception 'Your seller account is suspended';
    end if;
    new.status := 'approved'; new.review_note := null; new.plays := 0; new.published_at := now();
  else
    new.producer_id := old.producer_id; new.plays := old.plays; new.published_at := old.published_at;
    new.review_note := old.review_note;
    if old.status = 'rejected' then new.status := 'rejected';
    elsif new.status = 'removed' then null;
    elsif old.status = 'removed' then new.status := 'approved';
    else new.status := old.status;
    end if;
  end if;
  return new;
end $$;

-- Identity check moves to the first payout.
create or replace function public.request_payout(p_amount int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_avail int; v_pay public.producer_private; v_id uuid;
begin
  if p_amount < 2000 then raise exception 'Minimum payout is PKR 2,000'; end if;
  perform pg_advisory_xact_lock(hashtext(v_uid::text));
  select available_pkr into v_avail from public.wallet_summary(v_uid);
  if p_amount > v_avail then raise exception 'Amount is more than your available balance (PKR %)', v_avail; end if;
  select * into v_pay from public.producer_private where user_id = v_uid;
  if coalesce(v_pay.legal_name, '') = '' or coalesce(v_pay.cnic, '') = '' or coalesce(v_pay.phone, '') = '' then
    raise exception 'Add your full name, CNIC and phone in payout details before withdrawing';
  end if;
  if coalesce(v_pay.payout_account, '') = '' then raise exception 'Add your payout account first'; end if;
  insert into public.payouts (producer_id, amount_pkr, method, account_title, account)
  values (v_uid, p_amount, v_pay.payout_method, v_pay.payout_account_title, v_pay.payout_account)
  returning id into v_id;
  insert into public.wallet_entries (producer_id, amount_pkr, kind, payout_id, note)
  values (v_uid, -p_amount, 'payout', v_id, 'Payout requested');
  return v_id;
end $$;

create or replace function public.admin_set_verified(p_user uuid, p_verified boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update public.producer_profiles set verified = p_verified where user_id = p_user;
end $$;
revoke execute on function public.admin_set_verified(uuid, boolean) from public, anon;
grant execute on function public.admin_set_verified(uuid, boolean) to authenticated;

-- Directory shows the verified badge.
drop function public.musicians(text, int);
create or replace function public.musicians(p_q text default null, p_limit int default 60)
returns table (user_id uuid, stage_name text, slug text, city text, avatar_path text, founding boolean, plan text,
               verified boolean, followers bigint, beats bigint)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.stage_name, p.slug, p.city, p.avatar_path, p.founding, p.plan, p.verified,
         (select count(*) from public.follows f where f.producer_id = p.user_id),
         (select count(*) from public.beats b where b.producer_id = p.user_id and b.status = 'approved')
  from public.producer_profiles p
  where p.status = 'approved'
    and (p_q is null or trim(p_q) = '' or p.stage_name ilike '%' || trim(p_q) || '%' or p.city ilike '%' || trim(p_q) || '%')
  order by 9 desc, p.created_at
  limit least(greatest(p_limit, 1), 200);
$$;

-- Approve everything that was waiting under the old review flow (trusted path bypasses the guards).
select set_config('surbazaar.trusted', 'on', true);
update public.producer_profiles set status = 'approved', reviewed_at = now() where status = 'pending';
update public.profiles p set role = 'producer'
  from public.producer_profiles pp where pp.user_id = p.id and pp.status = 'approved' and p.role = 'buyer';
update public.beats set status = 'approved', published_at = coalesce(published_at, now()) where status = 'pending';
update public.sound_kits set status = 'approved', published_at = coalesce(published_at, now()) where status = 'pending';
select set_config('surbazaar.trusted', 'off', true);
