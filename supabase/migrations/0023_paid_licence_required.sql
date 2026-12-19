-- A beat can't be offered free-only: the free licence is only allowed alongside a paid one.
create or replace function public.check_paid_licence()
returns trigger language plpgsql security definer set search_path = '' as $$
declare bad text;
begin
  if coalesce(current_setting('surbazaar.trusted', true), 'off') = 'on' or public.is_admin() then return null; end if;
  select b.title into bad
  from public.beats b
  where b.id in (select beat_id from changed)
    and exists (select 1 from public.beat_licences l where l.beat_id = b.id and l.enabled and l.licence_type = 'free')
    and not exists (select 1 from public.beat_licences l where l.beat_id = b.id and l.enabled and l.licence_type <> 'free')
  limit 1;
  if bad is not null then
    raise exception 'Add at least one paid licence (Basic or higher). The free licence can only be offered alongside a paid one.';
  end if;
  -- Beats hidden for being free-only go back on sale once they have a paid licence.
  -- (guard_beat only lets trusted code change a beat's status.)
  perform set_config('surbazaar.trusted', 'on', true);
  update public.beats b set status = 'approved', review_note = null
  where b.id in (select beat_id from changed) and b.status = 'pending' and b.review_note like 'Hidden: add a paid licence%'
    and exists (select 1 from public.beat_licences l where l.beat_id = b.id and l.enabled and l.licence_type <> 'free');
  perform set_config('surbazaar.trusted', 'off', true);
  return null;
end $$;

create trigger beat_licences_paid_ins after insert on public.beat_licences
  referencing new table as changed for each statement execute function public.check_paid_licence();
create trigger beat_licences_paid_upd after update on public.beat_licences
  referencing new table as changed for each statement execute function public.check_paid_licence();
create trigger beat_licences_paid_del after delete on public.beat_licences
  referencing old table as changed for each statement execute function public.check_paid_licence();

-- The two beats currently listed free-only: hide them and tell the producers.
select set_config('surbazaar.trusted', 'on', true);
with hidden as (
  update public.beats b set status = 'pending',
    review_note = 'Hidden: add a paid licence (Basic or higher) in Studio to put this beat back on sale. Free can only be offered alongside a paid licence.'
  where b.status = 'approved'
    and exists (select 1 from public.beat_licences l where l.beat_id = b.id and l.enabled and l.licence_type = 'free')
    and not exists (select 1 from public.beat_licences l where l.beat_id = b.id and l.enabled and l.licence_type <> 'free')
  returning b.id, b.title, b.producer_id
)
insert into public.notifications (user_id, kind, title, body, href)
select producer_id, 'beat_hidden', format('Add a price to "%s"', title),
  'Your beat only had the free licence, so buyers had nothing to buy. It is hidden for now. Add a Basic (or higher) licence with a price in Studio and it goes back on sale automatically. You can keep the free licence alongside it.',
  '/studio/beats/' || id
from hidden;
