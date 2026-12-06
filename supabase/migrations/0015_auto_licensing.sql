-- Auto licensing: producer-set licence terms (within limits), terms frozen on every sale,
-- contract details for the PDF, and what happens to earlier licences after an exclusive sale.

-- ---------- 1. Producer licence settings ----------
create table public.producer_licence_settings (
  producer_id uuid primary key references public.producer_profiles(user_id) on delete cascade,
  credit_name text check (credit_name is null or char_length(trim(credit_name)) between 2 and 40),
  publishing_pct int not null default 50 check (publishing_pct between 0 and 50),
  basic_streams int not null default 100000 check (basic_streams in (10000, 25000, 50000, 100000, 250000)),
  basic_videos int not null default 1 check (basic_videos between 0 and 2),
  basic_paid_shows boolean not null default false,
  basic_radio int not null default 0 check (basic_radio between 0 and 1),
  premium_streams int not null default 500000 check (premium_streams in (250000, 500000, 1000000, 2000000)),
  premium_videos int not null default 2 check (premium_videos between 1 and 5),
  premium_paid_shows boolean not null default true,
  premium_radio int not null default 2 check (premium_radio between 0 and 5),
  updated_at timestamptz not null default now(),
  constraint premium_not_below_basic check (
    premium_streams >= basic_streams and premium_videos >= basic_videos and premium_radio >= basic_radio
    and (premium_paid_shows or not basic_paid_shows))
);
alter table public.producer_licence_settings enable row level security;
create policy "own licence settings read" on public.producer_licence_settings for select to authenticated
  using (producer_id = (select auth.uid()));
create policy "own licence settings insert" on public.producer_licence_settings for insert to authenticated
  with check (producer_id = (select auth.uid()));
create policy "own licence settings update" on public.producer_licence_settings for update to authenticated
  using (producer_id = (select auth.uid())) with check (producer_id = (select auth.uid()));
grant select, insert, update on public.producer_licence_settings to authenticated;

create or replace function public._n(n int) returns text language sql immutable set search_path = '' as $$
  select to_char(n, 'FM999,999,999');
$$;

-- The one place licence wording lives. p_type: free | basic | premium | unlimited | exclusive | kit
create or replace function public.licence_terms(p_producer uuid, p_type text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  s public.producer_licence_settings;
  v_stage text;
  v_credit text;
  v_pub text;
  v_streams int; v_videos int; v_shows boolean; v_radio int;
  v_name text; v_files text;
  v_usage jsonb; v_terms jsonb; v_params jsonb := '{}'::jsonb;
begin
  select stage_name into v_stage from public.producer_profiles where user_id = p_producer;
  select * into s from public.producer_licence_settings where producer_id = p_producer;
  if not found then
    s.publishing_pct := 50;
    s.basic_streams := 100000; s.basic_videos := 1; s.basic_paid_shows := false; s.basic_radio := 0;
    s.premium_streams := 500000; s.premium_videos := 2; s.premium_paid_shows := true; s.premium_radio := 2;
  end if;
  v_credit := 'Prod. by ' || coalesce(nullif(trim(s.credit_name), ''), v_stage, 'the producer');
  v_pub := case when s.publishing_pct = 0
    then 'The producer claims no publishing share in the new song.'
    else format('The producer keeps %s%% of the publishing (writer''s share) in the new song; the licensee keeps the rest.', s.publishing_pct) end;

  if p_type = 'kit' then
    return jsonb_build_object('type', 'kit', 'name', 'Sound kit licence (royalty-free)', 'files', 'Kit ZIP',
      'credit', null, 'publishing_pct', 0, 'params', '{}'::jsonb, 'usage', '[]'::jsonb,
      'terms', jsonb_build_array(
        'Non-exclusive, royalty-free licence to use the sounds in this kit inside your own musical works.',
        'Commercial releases, streams, sync and performances of your finished works are allowed with no further fees.',
        'You may not resell, share, re-upload or redistribute the sounds themselves, alone or in another sample pack or kit.',
        'You may not register the raw sounds with Content ID or any fingerprinting service.',
        'The producer keeps ownership of the original sounds.'));
  end if;

  if p_type = 'free' then
    return jsonb_build_object('type', 'free', 'name', 'Free (non-profit)', 'files', 'Tagged MP3',
      'credit', v_credit || ' (SurBazaar)', 'publishing_pct', s.publishing_pct, 'params', '{}'::jsonb,
      'usage', jsonb_build_array(
        jsonb_build_object('icon', 'mic', 'text', 'Non-profit recording only'),
        jsonb_build_object('icon', 'stream', 'text', 'Non-monetised streams'),
        jsonb_build_object('icon', 'video', 'text', 'Non-monetised video'),
        jsonb_build_object('icon', 'live', 'text', 'Non-profit performances'),
        jsonb_build_object('icon', 'radio', 'text', 'No radio broadcast'),
        jsonb_build_object('icon', 'own', 'text', 'Credit the producer')),
      'terms', jsonb_build_array(
        'Non-commercial use only. You may not monetise the recording on any platform.',
        'The preview contains a SurBazaar voice tag, which must not be removed.',
        format('Credit is required: "%s (SurBazaar)".', v_credit),
        'The producer keeps full ownership of the beat and may license it to others.',
        'To release the song commercially, buy a paid licence first.'));
  end if;

  if p_type in ('basic', 'premium') then
    if p_type = 'basic' then
      v_name := 'Basic lease'; v_files := 'MP3';
      v_streams := s.basic_streams; v_videos := s.basic_videos; v_shows := s.basic_paid_shows; v_radio := s.basic_radio;
    else
      v_name := 'Premium lease'; v_files := 'MP3 + WAV';
      v_streams := s.premium_streams; v_videos := s.premium_videos; v_shows := s.premium_paid_shows; v_radio := s.premium_radio;
    end if;
    v_params := jsonb_build_object('streams', v_streams, 'videos', v_videos, 'paid_shows', v_shows, 'radio', v_radio);
    v_usage := jsonb_build_array(
      jsonb_build_object('icon', 'mic', 'text', '1 commercial recording'),
      jsonb_build_object('icon', 'stream', 'text', 'Up to ' || public._n(v_streams) || ' streams'),
      jsonb_build_object('icon', 'video', 'text', case v_videos when 0 then 'No music videos' when 1 then '1 monetised music video'
                                                     else v_videos || ' monetised music videos' end),
      jsonb_build_object('icon', 'live', 'text', case when v_shows then 'For-profit live performances' else 'Non-profit live performances' end),
      jsonb_build_object('icon', 'radio', 'text', case v_radio when 0 then 'No radio broadcast' when 1 then 'Radio on 1 station'
                                                     else 'Radio on up to ' || v_radio || ' stations' end),
      jsonb_build_object('icon', 'own', 'text', 'Non-exclusive'));
    v_terms := jsonb_build_array(
      'Non-exclusive: the producer may keep licensing the beat to others.',
      format('One (1) new song using the beat, distributed with up to %s combined audio streams across all platforms.', public._n(v_streams)),
      case v_videos when 0 then 'No music videos.' when 1 then 'One (1) music video, monetisation allowed.'
                    else format('Up to %s music videos, monetisation allowed.', v_videos) end,
      case when v_shows then 'Live performances allowed, including paid shows.' else 'Live performances allowed at non-profit events only.' end,
      case v_radio when 0 then 'No radio or TV broadcast.' when 1 then 'Radio broadcast on one (1) station. No TV.'
                   else format('Radio broadcast on up to %s stations. No TV.', v_radio) end,
      'Once the stream cap is reached, the licensee must buy a higher licence to keep distributing the song.',
      format('Credit required in the song title or description: "%s".', v_credit),
      v_pub);
  elsif p_type = 'unlimited' then
    v_name := 'Unlimited lease'; v_files := 'WAV (+ stems if included)';
    v_usage := jsonb_build_array(
      jsonb_build_object('icon', 'mic', 'text', '1 commercial recording'),
      jsonb_build_object('icon', 'stream', 'text', 'Unlimited streams & sales'),
      jsonb_build_object('icon', 'video', 'text', 'Unlimited music videos'),
      jsonb_build_object('icon', 'live', 'text', 'For-profit live performances'),
      jsonb_build_object('icon', 'radio', 'text', 'Unlimited radio broadcast'),
      jsonb_build_object('icon', 'own', 'text', 'Non-exclusive'));
    v_terms := jsonb_build_array(
      'Non-exclusive: the producer may keep licensing the beat to others.',
      'One (1) new song using the beat with unlimited streams, sales and music videos.',
      'Live performances, radio and TV broadcast allowed.',
      'Includes track stems for mixing when the producer provides them.',
      format('Credit required in the song title or description: "%s".', v_credit),
      v_pub);
  elsif p_type = 'exclusive' then
    v_name := 'Exclusive'; v_files := 'WAV/MP3 (+ stems if included)';
    v_usage := jsonb_build_array(
      jsonb_build_object('icon', 'mic', 'text', 'Unlimited recordings'),
      jsonb_build_object('icon', 'stream', 'text', 'Unlimited streams & sales'),
      jsonb_build_object('icon', 'video', 'text', 'Unlimited music videos'),
      jsonb_build_object('icon', 'live', 'text', 'For-profit live performances'),
      jsonb_build_object('icon', 'radio', 'text', 'Unlimited radio & TV'),
      jsonb_build_object('icon', 'own', 'text', 'Exclusive — beat leaves the store'));
    v_terms := jsonb_build_array(
      'Exclusive: the beat is removed from SurBazaar and the producer will not license it to anyone else again.',
      'Unlimited songs, streams, sales, music videos, broadcast and performances.',
      'Licences sold before this exclusive remain valid for their holders under their own terms.',
      'The producer keeps authorship credit. The beat may not be resold as a beat by the licensee.',
      format('Credit required in the song title or description: "%s".', v_credit),
      v_pub);
  else
    raise exception 'Unknown licence type %', p_type;
  end if;

  return jsonb_build_object('type', p_type, 'name', v_name, 'files', v_files, 'credit', v_credit,
    'publishing_pct', s.publishing_pct, 'params', v_params, 'usage', v_usage, 'terms', v_terms);
end $$;

-- All licence terms of one producer, for beat pages and the cart.
create or replace function public.producer_licence_terms(p_producer uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_object_agg(t, public.licence_terms(p_producer, t))
  from unnest(array['free', 'basic', 'premium', 'unlimited', 'exclusive']) t;
$$;
grant execute on function public.licence_terms(uuid, text) to anon, authenticated;
grant execute on function public.producer_licence_terms(uuid) to anon, authenticated;
revoke execute on function public._n(int) from public, anon, authenticated;

-- ---------- 2. Freeze terms on every sale ----------
alter table public.order_items
  add column terms jsonb,
  add column licensor_legal_name text;

create or replace function public.snapshot_licence()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.terms := public.licence_terms(new.producer_id,
    case when new.kit_id is not null then 'kit' else new.licence_type::text end);
  new.licensor_legal_name := (select full_name from public.seller_verifications
                              where user_id = new.producer_id and status = 'approved');
  return new;
end $$;
revoke execute on function public.snapshot_licence() from public, anon, authenticated;
create trigger order_items_snapshot_licence before insert on public.order_items
  for each row execute function public.snapshot_licence();

-- Terms can never be changed after the sale.
create or replace function public.freeze_licence()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.terms is not null and new.terms is distinct from old.terms
     and coalesce(current_setting('surbazaar.trusted', true), 'off') <> 'on' then
    raise exception 'Licence terms are frozen after purchase';
  end if;
  return new;
end $$;
create trigger order_items_freeze_licence before update on public.order_items
  for each row execute function public.freeze_licence();

-- Existing sales were made under the standard terms.
update public.order_items set terms = public.licence_terms(producer_id,
  case when kit_id is not null then 'kit' else licence_type::text end) where terms is null;

-- ---------- 3. Notifications ----------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  href text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
create policy "own notifications" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.notifications to authenticated;

create or replace function public.unread_notifications()
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.notifications where user_id = (select auth.uid()) and read_at is null;
$$;
create or replace function public.mark_notifications_read()
returns void language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now() where user_id = (select auth.uid()) and read_at is null;
$$;
revoke execute on function public.unread_notifications() from public, anon;
revoke execute on function public.mark_notifications_read() from public, anon;
grant execute on function public.unread_notifications() to authenticated;
grant execute on function public.mark_notifications_read() to authenticated;

-- ---------- 4. Paying an order: legal name, exclusive aftermath ----------
create or replace function public._mark_order_paid(p_order uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r record; v_buyer uuid; v_prior int;
begin
  if (select status from public.orders where id = p_order for update) <> 'pending_payment' then
    raise exception 'Order is not awaiting payment';
  end if;
  select buyer_id into v_buyer from public.orders where id = p_order;
  perform set_config('surbazaar.trusted', 'on', true);
  -- The licensor's verified legal name, if they were verified after checkout.
  update public.order_items oi set licensor_legal_name = sv.full_name
  from public.seller_verifications sv
  where oi.order_id = p_order and oi.licensor_legal_name is null and sv.user_id = oi.producer_id and sv.status = 'approved';

  for r in select * from public.order_items where order_id = p_order loop
    if r.licence_type = 'exclusive' then
      if (select status from public.beats where id = r.beat_id for update) <> 'approved' then
        raise exception 'Exclusive for "%" was already sold. Refund or cancel this order.', r.beat_title;
      end if;
      update public.beats set status = 'sold_exclusive' where id = r.beat_id;
      delete from public.cart_items where beat_id = r.beat_id;

      select count(*) into v_prior from public.order_items oi join public.orders o on o.id = oi.order_id
      where oi.beat_id = r.beat_id and o.status = 'paid' and oi.licence_type <> 'exclusive';
      update public.order_items set terms = terms || jsonb_build_object('prior_licences', v_prior) where id = r.id;

      -- Earlier licensees keep their rights; tell them so.
      insert into public.notifications (user_id, kind, title, body, href)
      select distinct on (o.buyer_id) o.buyer_id, 'exclusive_sold',
        format('"%s" was sold exclusively', r.beat_title),
        format('Another artist bought the exclusive rights. Your %s licence (code %s) stays valid — keep using it under its terms.',
               initcap(oi.licence_type::text), oi.licence_code),
        '/orders/' || o.id
      from public.order_items oi join public.orders o on o.id = oi.order_id
      where oi.beat_id = r.beat_id and o.status = 'paid' and oi.licence_type <> 'exclusive' and o.buyer_id <> v_buyer
      order by o.buyer_id, o.paid_at desc;

      insert into public.notifications (user_id, kind, title, body, href)
      values (r.producer_id, 'exclusive_sold_producer', format('Exclusive sold: "%s"', r.beat_title),
        format('The beat has left the store. %s earlier licence(s) stay valid for their holders.', v_prior), '/studio/sales');
    end if;
    if r.producer_earning_pkr > 0 then
      insert into public.wallet_entries (producer_id, amount_pkr, kind, order_item_id, available_at)
      values (r.producer_id, r.producer_earning_pkr, 'sale', r.id, now() + interval '14 days');
    end if;
  end loop;
  perform set_config('surbazaar.trusted', 'off', true);
  update public.orders set status = 'paid', paid_at = now() where id = p_order;
end $$;
revoke execute on function public._mark_order_paid(uuid) from public, anon, authenticated;

-- ---------- 5. Public licence check knows about exclusive sales ----------
drop function public.verify_licence(text);
create or replace function public.verify_licence(p_code text)
returns table (licence_code text, licence_type public.licence_type, item_kind text, beat_title text, producer_name text,
               licensee text, issued_at timestamptz, valid boolean, exclusive_sold_at timestamptz, credit text)
language sql stable security definer set search_path = '' as $$
  select oi.licence_code, oi.licence_type, case when oi.kit_id is not null then 'kit' else 'beat' end,
         oi.beat_title, oi.producer_name, o.buyer_name, o.paid_at, (o.status = 'paid'),
         case when oi.licence_type is distinct from 'exclusive' and oi.beat_id is not null then (
           select min(xo.paid_at) from public.order_items x join public.orders xo on xo.id = x.order_id
           where x.beat_id = oi.beat_id and x.licence_type = 'exclusive' and xo.status = 'paid' and xo.paid_at > o.paid_at)
         end,
         oi.terms->>'credit'
  from public.order_items oi join public.orders o on o.id = oi.order_id
  where oi.licence_code = upper(trim(p_code)) and o.status in ('paid', 'refunded');
$$;
grant execute on function public.verify_licence(text) to anon, authenticated;
