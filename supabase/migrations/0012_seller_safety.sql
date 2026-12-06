-- =====================================================================
-- Seller safety: identity verification, upload gate, strikes, audio fingerprints
-- =====================================================================

-- ---------- Identity verification (CNIC + selfie, reviewed by an admin) ----------
create table public.seller_verifications (
  user_id uuid primary key references public.producer_profiles(user_id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  full_name text not null check (char_length(trim(full_name)) between 3 and 80),
  cnic text not null check (cnic ~ '^[0-9]{5}-[0-9]{7}-[0-9]$'),
  date_of_birth date not null,
  phone text not null check (phone ~ '^03[0-9]{9}$'),
  cnic_front_path text not null,
  cnic_back_path text not null,
  selfie_path text not null,
  guardian_cnic_path text,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  review_note text
);
-- One CNIC can only back one seller account.
create unique index seller_verifications_cnic_uq on public.seller_verifications (cnic) where status <> 'rejected';
alter table public.seller_verifications enable row level security;
create policy "verifications: own or admin read" on public.seller_verifications for select
  using (user_id = (select auth.uid()) or public.is_admin());
grant select on public.seller_verifications to authenticated;

create or replace function public.is_verified_seller(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.seller_verifications where user_id = p_user and status = 'approved');
$$;
grant execute on function public.is_verified_seller(uuid) to anon, authenticated;

create or replace function public.submit_verification(
  p_full_name text, p_cnic text, p_dob date, p_phone text,
  p_front text, p_back text, p_selfie text, p_guardian text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_prefix text; v_cnic text; v_phone text;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from public.producer_profiles where user_id = v_uid and status = 'approved') then
    raise exception 'Start selling first';
  end if;
  if exists (select 1 from public.seller_verifications where user_id = v_uid and status = 'approved') then
    raise exception 'You are already verified';
  end if;
  v_prefix := v_uid::text || '/';
  if left(p_front, length(v_prefix)) <> v_prefix or left(p_back, length(v_prefix)) <> v_prefix
     or left(p_selfie, length(v_prefix)) <> v_prefix or (p_guardian is not null and left(p_guardian, length(v_prefix)) <> v_prefix) then
    raise exception 'Upload the photos again';
  end if;
  v_cnic := regexp_replace(p_cnic, '[^0-9]', '', 'g');
  if length(v_cnic) <> 13 then raise exception 'CNIC must have 13 digits, e.g. 42101-1234567-1'; end if;
  v_cnic := substr(v_cnic, 1, 5) || '-' || substr(v_cnic, 6, 7) || '-' || substr(v_cnic, 13, 1);
  v_phone := regexp_replace(p_phone, '[^0-9]', '', 'g');
  if v_phone like '92%' then v_phone := '0' || substr(v_phone, 3); end if;
  if v_phone !~ '^03[0-9]{9}$' then raise exception 'Enter a Pakistani mobile number, e.g. 0300 1234567'; end if;
  if p_dob > current_date - interval '13 years' then raise exception 'You must be at least 13 to sell'; end if;
  if p_dob > current_date - interval '18 years' and p_guardian is null then
    raise exception 'Under 18: add a photo of your parent or guardian''s CNIC';
  end if;
  if exists (select 1 from public.seller_verifications where cnic = v_cnic and status <> 'rejected' and user_id <> v_uid) then
    raise exception 'This CNIC is already linked to another seller account';
  end if;
  insert into public.seller_verifications (user_id, status, full_name, cnic, date_of_birth, phone,
    cnic_front_path, cnic_back_path, selfie_path, guardian_cnic_path, submitted_at, reviewed_at, review_note)
  values (v_uid, 'pending', trim(p_full_name), v_cnic, p_dob, v_phone, p_front, p_back, p_selfie, p_guardian, now(), null, null)
  on conflict (user_id) do update set status = 'pending', full_name = excluded.full_name, cnic = excluded.cnic,
    date_of_birth = excluded.date_of_birth, phone = excluded.phone, cnic_front_path = excluded.cnic_front_path,
    cnic_back_path = excluded.cnic_back_path, selfie_path = excluded.selfie_path,
    guardian_cnic_path = excluded.guardian_cnic_path, submitted_at = now(), reviewed_at = null, review_note = null;
end $$;
revoke execute on function public.submit_verification(text, text, date, text, text, text, text, text) from public, anon;
grant execute on function public.submit_verification(text, text, date, text, text, text, text, text) to authenticated;

create or replace function public.admin_review_verification(p_user uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.seller_verifications;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if not p_approve and coalesce(trim(p_note), '') = '' then raise exception 'Say why it was rejected'; end if;
  update public.seller_verifications set status = case when p_approve then 'approved' else 'rejected' end,
    reviewed_at = now(), review_note = nullif(trim(p_note), '')
  where user_id = p_user returning * into v;
  if not found then raise exception 'No verification found'; end if;
  perform set_config('surbazaar.trusted', 'on', true);
  update public.producer_profiles set verified = p_approve where user_id = p_user;
  if p_approve then
    -- Fill payout identity from the verified CNIC so it can't drift.
    insert into public.producer_private (user_id, legal_name, cnic, phone)
    values (p_user, v.full_name, v.cnic, v.phone)
    on conflict (user_id) do update set legal_name = excluded.legal_name, cnic = excluded.cnic, phone = excluded.phone;
  end if;
end $$;
revoke execute on function public.admin_review_verification(uuid, boolean, text) from public, anon;
grant execute on function public.admin_review_verification(uuid, boolean, text) to authenticated;

-- Private bucket for ID photos: owner uploads into {user_id}/..., only owner and admins can read.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kyc', 'kyc', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy "kyc: owner upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'kyc' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "kyc: owner replace" on storage.objects for update to authenticated
  using (bucket_id = 'kyc' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "kyc: owner or admin read" on storage.objects for select to authenticated
  using (bucket_id = 'kyc' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin()));

-- ---------- Upload gate: 3 items before verification, daily caps ----------
create or replace function public.gate_uploads()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_total int; v_today int; v_verified boolean; v_cap int;
begin
  if public.is_admin() or current_setting('surbazaar.trusted', true) = 'on' then return new; end if;
  v_verified := public.is_verified_seller(new.producer_id);
  select (select count(*) from public.beats where producer_id = new.producer_id and status not in ('removed', 'rejected'))
       + (select count(*) from public.sound_kits where producer_id = new.producer_id and status not in ('removed', 'rejected'))
    into v_total;
  if not v_verified and v_total >= 3 then
    raise exception 'VERIFY_REQUIRED: Verify your identity to upload more than 3 items (Studio → Verification).';
  end if;
  select (select count(*) from public.beats where producer_id = new.producer_id and created_at > now() - interval '24 hours')
       + (select count(*) from public.sound_kits where producer_id = new.producer_id and created_at > now() - interval '24 hours')
    into v_today;
  v_cap := 3;
  if v_verified then v_cap := 20; end if;
  if v_today >= v_cap then
    raise exception 'Daily upload limit reached (% per day). Try again tomorrow.', v_cap;
  end if;
  return new;
end $$;
create trigger gate_uploads before insert on public.beats for each row execute function public.gate_uploads();
create trigger gate_uploads before insert on public.sound_kits for each row execute function public.gate_uploads();

-- ---------- Payouts need a verified identity ----------
create or replace function public.request_payout(p_amount int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_avail int; v_pay public.producer_private; v_id uuid;
begin
  if not public.is_verified_seller(v_uid) then
    raise exception 'Verify your identity before withdrawing (Studio → Verification)';
  end if;
  if p_amount < 2000 then raise exception 'Minimum payout is PKR 2,000'; end if;
  perform pg_advisory_xact_lock(hashtext(v_uid::text));
  select available_pkr into v_avail from public.wallet_summary(v_uid);
  if p_amount > v_avail then raise exception 'Amount is more than your available balance (PKR %)', v_avail; end if;
  select * into v_pay from public.producer_private where user_id = v_uid;
  if coalesce(v_pay.payout_account, '') = '' then raise exception 'Add your payout account first'; end if;
  insert into public.payouts (producer_id, amount_pkr, method, account_title, account)
  values (v_uid, p_amount, v_pay.payout_method, v_pay.payout_account_title, v_pay.payout_account)
  returning id into v_id;
  insert into public.wallet_entries (producer_id, amount_pkr, kind, payout_id, note)
  values (v_uid, -p_amount, 'payout', v_id, 'Payout requested');
  return v_id;
end $$;

-- ---------- Strikes: 3 confirmed violations suspend the seller ----------
alter table public.producer_profiles add column strikes int not null default 0;
create table public.producer_strikes (
  id uuid primary key default gen_random_uuid(),
  producer_id uuid not null references public.producer_profiles(user_id) on delete cascade,
  beat_id uuid references public.beats(id) on delete set null,
  kit_id uuid references public.sound_kits(id) on delete set null,
  reason text not null check (char_length(trim(reason)) between 3 and 500),
  created_at timestamptz not null default now()
);
alter table public.producer_strikes enable row level security;
create policy "strikes: own or admin read" on public.producer_strikes for select
  using (producer_id = (select auth.uid()) or public.is_admin());
grant select on public.producer_strikes to authenticated;

create or replace function public.guard_producer_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.is_admin() or current_setting('surbazaar.trusted', true) = 'on' then return new; end if;
  if tg_op = 'INSERT' then
    new.status := 'approved'; new.founding := false; new.commission_rate := 0.200;
    new.beat_limit := 20; new.review_note := null; new.reviewed_at := now(); new.plan := 'free';
    new.verified := false; new.strikes := 0;
  else
    new.status := old.status; new.founding := old.founding; new.commission_rate := old.commission_rate;
    new.beat_limit := old.beat_limit; new.review_note := old.review_note; new.reviewed_at := old.reviewed_at;
    new.user_id := old.user_id; new.plan := old.plan; new.verified := old.verified; new.strikes := old.strikes;
  end if;
  return new;
end $$;

create or replace function public.admin_strike(p_beat uuid, p_kit uuid, p_reason text)
returns int language plpgsql security definer set search_path = '' as $$
declare v_producer uuid; v_strikes int;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if p_beat is not null then
    select producer_id into v_producer from public.beats where id = p_beat;
    update public.beats set status = 'removed', review_note = 'Strike: ' || trim(p_reason) where id = p_beat;
  elsif p_kit is not null then
    select producer_id into v_producer from public.sound_kits where id = p_kit;
    update public.sound_kits set status = 'removed', review_note = 'Strike: ' || trim(p_reason) where id = p_kit;
  end if;
  if v_producer is null then raise exception 'Item not found'; end if;
  insert into public.producer_strikes (producer_id, beat_id, kit_id, reason) values (v_producer, p_beat, p_kit, trim(p_reason));
  update public.producer_profiles set strikes = strikes + 1 where user_id = v_producer returning strikes into v_strikes;
  if v_strikes >= 3 then
    update public.producer_profiles set status = 'suspended', review_note = 'Suspended after 3 strikes' where user_id = v_producer;
    update public.beats set status = 'removed', review_note = 'Seller suspended' where producer_id = v_producer and status in ('approved', 'pending');
    update public.sound_kits set status = 'removed', review_note = 'Seller suspended' where producer_id = v_producer and status in ('approved', 'pending');
  end if;
  update public.reports set status = 'resolved' where beat_id = p_beat and status = 'open';
  return v_strikes;
end $$;
revoke execute on function public.admin_strike(uuid, uuid, text) from public, anon;
grant execute on function public.admin_strike(uuid, uuid, text) to authenticated;

-- ---------- Audio fingerprints (computed server-side with Chromaprint) ----------
create table public.app_secrets (name text primary key, value text not null);
alter table public.app_secrets enable row level security;  -- no policies: only definer functions read it
revoke all on public.app_secrets from anon, authenticated;

alter table public.beats
  add column fingerprint int[],
  add column fp_checked_at timestamptz,
  add column fp_match_beat uuid references public.beats(id) on delete set null,
  add column fp_score real;

create or replace function public._check_secret(p_secret text)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_secret is null or not exists (select 1 from public.app_secrets where name = 'fingerprint' and value = p_secret) then
    raise exception 'forbidden';
  end if;
end $$;
revoke execute on function public._check_secret(text) from public, anon, authenticated;

-- Fingerprints to compare against (other live or sold beats).
create or replace function public.fingerprint_candidates(p_secret text, p_beat uuid)
returns table (id uuid, producer_id uuid, title text, fingerprint int[])
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._check_secret(p_secret);
  return query select b.id, b.producer_id, b.title, b.fingerprint from public.beats b
    where b.id <> p_beat and b.fingerprint is not null and b.status in ('approved', 'sold_exclusive', 'pending');
end $$;

-- Beats still waiting for a fingerprint (for the catch-up sweep).
create or replace function public.fingerprint_queue(p_secret text, p_limit int default 3)
returns table (id uuid, preview_path text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._check_secret(p_secret);
  return query select b.id, b.preview_path from public.beats b
    where b.fp_checked_at is null and b.preview_path is not null and b.status in ('approved', 'pending')
    order by b.created_at limit least(greatest(p_limit, 1), 10);
end $$;

-- Store the result. A strong match with another producer's beat takes the upload down and opens a report.
create or replace function public.record_fingerprint(p_secret text, p_beat uuid, p_fp int[], p_match uuid, p_score real)
returns text language plpgsql security definer set search_path = '' as $$
declare v_beat public.beats; v_match public.beats; v_result text := 'clear';
begin
  perform public._check_secret(p_secret);
  perform set_config('surbazaar.trusted', 'on', true);
  select * into v_beat from public.beats where id = p_beat;
  if not found then raise exception 'Beat not found'; end if;
  if p_match is not null then select * into v_match from public.beats where id = p_match; end if;
  if v_match.id is not null and v_match.producer_id <> v_beat.producer_id then
    if p_score >= 0.80 then
      v_result := 'duplicate';
      update public.beats set status = 'removed',
        review_note = 'Removed automatically: sounds the same as "' || v_match.title || '" by another producer. Contact support if this is your beat.'
      where id = p_beat;
    else
      v_result := 'similar';
    end if;
    insert into public.reports (beat_id, reason, details)
    values (p_beat, 'stolen_beat', format('Automatic audio match (%s%%) with beat %s "%s". Result: %s.',
            round(p_score * 100), v_match.id, v_match.title, v_result));
  end if;
  update public.beats set fingerprint = p_fp, fp_checked_at = now(),
    fp_match_beat = case when v_result = 'clear' then null else p_match end,
    fp_score = case when v_result = 'clear' then null else p_score end
  where id = p_beat;
  return v_result;
end $$;
revoke execute on function public.fingerprint_candidates(text, uuid) from public;
revoke execute on function public.fingerprint_queue(text, int) from public;
revoke execute on function public.record_fingerprint(text, uuid, int[], uuid, real) from public;
grant execute on function public.fingerprint_candidates(text, uuid) to anon, authenticated;
grant execute on function public.fingerprint_queue(text, int) to anon, authenticated;
grant execute on function public.record_fingerprint(text, uuid, int[], uuid, real) to anon, authenticated;

-- Producers can't write fingerprint results themselves.
create or replace function public.guard_fingerprint()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.is_admin() or current_setting('surbazaar.trusted', true) = 'on' then return new; end if;
  if tg_op = 'INSERT' then
    new.fingerprint := null; new.fp_checked_at := null; new.fp_match_beat := null; new.fp_score := null;
  else
    new.fingerprint := old.fingerprint; new.fp_checked_at := old.fp_checked_at;
    new.fp_match_beat := old.fp_match_beat; new.fp_score := old.fp_score;
  end if;
  return new;
end $$;
create trigger guard_fingerprint before insert or update on public.beats for each row execute function public.guard_fingerprint();
