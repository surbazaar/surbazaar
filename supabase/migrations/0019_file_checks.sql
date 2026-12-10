-- Automatic checks of the files buyers receive, plus "problem with files" reports from buyers.

alter table public.beats
  add column file_checks jsonb,
  add column files_checked_at timestamptz,
  add column file_problems text[] not null default '{}';
alter table public.sound_kits
  add column file_checks jsonb,
  add column files_checked_at timestamptz,
  add column file_problems text[] not null default '{}';

-- Files each licence delivers (when the beat has them).
create or replace function public._licence_files(t public.licence_type)
returns text[] language sql immutable set search_path = '' as $$
  select case t::text
    when 'basic' then array['mp3']
    when 'premium' then array['mp3', 'wav']
    when 'unlimited' then array['mp3', 'wav', 'stems']
    when 'exclusive' then array['mp3', 'wav', 'stems']
    else array[]::text[] end;
$$;

-- A licence cannot be bought while a file it delivers failed its check.
create or replace function public._cart_lines(p_uid uuid, p_coupon text)
 returns table(kind text, item_id uuid, title text, producer_id uuid, producer_name text, licence_type public.licence_type, list_price integer, discount integer, commission numeric, available boolean)
 language sql stable security definer set search_path to ''
as $function$
  with c as (
    select * from public.coupons
    where p_coupon is not null and upper(code) = upper(trim(p_coupon)) and active
      and (expires_at is null or expires_at > now()) and (max_uses is null or uses < max_uses)
  )
  select 'beat', b.id, b.title, b.producer_id, p.stage_name, ci.licence_type, coalesce(l.price_pkr, 0),
         coalesce((select round(coalesce(l.price_pkr, 0) * c.percent_off / 100.0)::int from c
                   where c.producer_id = b.producer_id and c.applies_to in ('all', 'beats')), 0),
         p.commission_rate,
         (b.status = 'approved' and coalesce(l.enabled, false)
          and not (b.file_problems && public._licence_files(ci.licence_type)))
  from public.cart_items ci
  join public.beats b on b.id = ci.beat_id
  join public.producer_profiles p on p.user_id = b.producer_id
  left join public.beat_licences l on l.beat_id = ci.beat_id and l.licence_type = ci.licence_type
  where ci.user_id = p_uid and ci.licence_type <> 'free'
  union all
  select 'kit', k.id, k.title, k.producer_id, p.stage_name, null, k.price_pkr,
         coalesce((select round(k.price_pkr * c.percent_off / 100.0)::int from c
                   where c.producer_id = k.producer_id and c.applies_to in ('all', 'kits')), 0),
         p.commission_rate, (k.status = 'approved' and k.has_file and cardinality(k.file_problems) = 0)
  from public.cart_kits ck
  join public.sound_kits k on k.id = ck.kit_id
  join public.producer_profiles p on p.user_id = k.producer_id
  where ck.user_id = p_uid;
$function$;

-- Only the server (holding the secret) records check results. The producer gets a notification
-- when a file newly fails.
create or replace function public.record_file_check(p_secret text, p_kind text, p_id uuid, p_checks jsonb, p_problems text[])
returns void language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_title text; v_old text[]; v_new text[];
begin
  perform public._check_secret(p_secret);
  perform set_config('surbazaar.trusted', 'on', true);
  if p_kind = 'beat' then
    select producer_id, title, file_problems into v_owner, v_title, v_old from public.beats where id = p_id;
    if not found then raise exception 'Beat not found'; end if;
    update public.beats set file_checks = p_checks, files_checked_at = now(), file_problems = coalesce(p_problems, '{}') where id = p_id;
  elsif p_kind = 'kit' then
    select producer_id, title, file_problems into v_owner, v_title, v_old from public.sound_kits where id = p_id;
    if not found then raise exception 'Kit not found'; end if;
    update public.sound_kits set file_checks = p_checks, files_checked_at = now(), file_problems = coalesce(p_problems, '{}') where id = p_id;
  else
    raise exception 'Bad kind';
  end if;
  select array(select unnest(coalesce(p_problems, '{}')) except select unnest(v_old)) into v_new;
  if cardinality(v_new) > 0 then
    insert into public.notifications (user_id, kind, title, body, href)
    values (v_owner, 'file_problem',
      format('Fix a file on "%s"', v_title),
      format('Our check found a problem with: %s. Licences that include it are paused until you replace the file.', array_to_string(v_new, ', ')),
      case when p_kind = 'beat' then '/studio/beats/' || p_id else '/studio/kits/' || p_id end);
  end if;
end $$;
revoke execute on function public.record_file_check(text, text, uuid, jsonb, text[]) from public, anon;
grant execute on function public.record_file_check(text, text, uuid, jsonb, text[]) to authenticated;

-- Beats / kits whose files were never checked (for the admin catch-up sweep).
create or replace function public.file_check_queue(p_secret text, p_limit int)
returns table(kind text, id uuid) language plpgsql security definer set search_path = '' as $$
begin
  perform public._check_secret(p_secret);
  return query select * from (
    select 'beat'::text, b.id from public.beats b
    where b.status in ('approved', 'pending', 'sold_exclusive') and (b.has_mp3 or b.has_wav or b.has_stems)
      and b.files_checked_at is null
    union all
    select 'kit'::text, k.id from public.sound_kits k
    where k.status in ('approved', 'pending') and k.has_file and k.files_checked_at is null
  ) q limit greatest(1, least(p_limit, 20));
end $$;
revoke execute on function public.file_check_queue(text, int) from public, anon;
grant execute on function public.file_check_queue(text, int) to authenticated;

-- Buyer reports a problem with files they paid for.
alter table public.reports
  add column kit_id uuid references public.sound_kits(id) on delete cascade,
  add column order_item_id uuid references public.order_items(id) on delete set null;
alter table public.reports alter column beat_id drop not null;
alter table public.reports drop constraint if exists reports_reason_check;
alter table public.reports add constraint reports_reason_check check (reason = any (array[
  'copyright', 'uncleared_sample', 'stolen_beat', 'ai_undisclosed', 'offensive', 'other', 'bad_files']));

create or replace function public.report_file_problem(p_item uuid, p_problem text, p_details text)
returns void language plpgsql security definer set search_path = '' as $$
declare it record;
begin
  select oi.id, oi.beat_id, oi.kit_id, oi.beat_title, o.order_number, u.email
    into it
  from public.order_items oi join public.orders o on o.id = oi.order_id
  left join auth.users u on u.id = o.buyer_id
  where oi.id = p_item and o.buyer_id = (select auth.uid()) and o.status = 'paid';
  if not found then raise exception 'Order item not found'; end if;
  if exists (select 1 from public.reports where order_item_id = p_item and status = 'open' and reason = 'bad_files') then
    raise exception 'You already reported this. We''re looking into it.';
  end if;
  insert into public.reports (beat_id, kit_id, order_item_id, reporter_id, reporter_email, reason, details)
  values (it.beat_id, it.kit_id, p_item, (select auth.uid()), it.email, 'bad_files',
          left(format('[%s] %s — order %s. %s', p_problem, it.beat_title, it.order_number, coalesce(trim(p_details), '')), 2000));
  insert into public.notifications (user_id, kind, title, body, href)
  select p.id, 'file_report', format('File problem: %s', it.beat_title),
         format('Order %s: %s', it.order_number, p_problem), '/admin/reports'
  from public.profiles p where p.role = 'admin';
end $$;
revoke execute on function public.report_file_problem(uuid, text, text) from public, anon;
grant execute on function public.report_file_problem(uuid, text, text) to authenticated;
