-- Producer declarations at upload: originality, AI use, and "no exclusive sold elsewhere".
-- Recorded with a timestamp, shown to admins, and frozen into every licence sold.

alter table public.beats
  add column original_confirmed_at timestamptz,
  add column exclusive_free_confirmed_at timestamptz;

-- Every existing beat was uploaded through a form that required the originality checkbox.
update public.beats set original_confirmed_at = created_at where original_confirmed_at is null;

-- New beats must carry the originality declaration (admins / trusted code are exempt).
create or replace function public.require_beat_declarations()
returns trigger language plpgsql set search_path = '' as $$
begin
  if coalesce(current_setting('surbazaar.trusted', true), 'off') = 'on' or public.is_admin() then
    return new;
  end if;
  if new.original_confirmed_at is null then
    raise exception 'Please confirm this beat is your original work.';
  end if;
  if new.ai_generated and coalesce(trim(new.ai_tool), '') = '' then
    raise exception 'Name the AI tool you used.';
  end if;
  -- Producers cannot backdate or quietly clear their own declarations.
  if tg_op = 'UPDATE' then
    if new.original_confirmed_at is distinct from old.original_confirmed_at and new.original_confirmed_at < now() - interval '1 minute' then
      raise exception 'Invalid declaration time';
    end if;
  elsif new.original_confirmed_at < now() - interval '1 hour' then
    raise exception 'Invalid declaration time';
  end if;
  return new;
end $$;
create trigger beats_require_declarations before insert or update of original_confirmed_at, ai_generated, ai_tool
  on public.beats for each row execute function public.require_beat_declarations();

-- Turning on an exclusive licence needs the "not sold exclusively elsewhere" declaration.
create or replace function public.require_exclusive_declaration()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.licence_type = 'exclusive' and coalesce(new.enabled, true)
     and (tg_op = 'INSERT' or not coalesce(old.enabled, true))
     and coalesce(current_setting('surbazaar.trusted', true), 'off') <> 'on' and not public.is_admin()
     and (select exclusive_free_confirmed_at from public.beats where id = new.beat_id) is null then
    raise exception 'Confirm that no exclusive licence for this beat has been sold anywhere else.';
  end if;
  return new;
end $$;
create trigger beat_licences_require_exclusive_declaration before insert or update of enabled
  on public.beat_licences for each row execute function public.require_exclusive_declaration();

-- Freeze the declarations into each licence at purchase.
create or replace function public.snapshot_licence()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.terms := public.licence_terms(new.producer_id,
    case when new.kit_id is not null then 'kit' else new.licence_type::text end);
  if new.beat_id is not null then
    new.terms := new.terms || (
      select jsonb_build_object('declarations', jsonb_build_object(
        'original_confirmed_at', b.original_confirmed_at,
        'ai_generated', b.ai_generated,
        'ai_tool', b.ai_tool,
        'exclusive_free_confirmed_at', b.exclusive_free_confirmed_at))
      from public.beats b where b.id = new.beat_id);
  end if;
  new.licensor_legal_name := (select full_name from public.seller_verifications
                              where user_id = new.producer_id and status = 'approved');
  return new;
end $$;
