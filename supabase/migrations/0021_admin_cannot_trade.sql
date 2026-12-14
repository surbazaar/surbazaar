-- Admin accounts run the marketplace; they cannot buy or sell on it.
create or replace function public._is_admin_user(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = p_user and role = 'admin');
$$;

create or replace function public.block_admin_trading()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_user uuid; j jsonb := to_jsonb(new);
begin
  v_user := coalesce(j->>'user_id', j->>'buyer_id', j->>'producer_id')::uuid;
  if public._is_admin_user(v_user) then
    raise exception 'Admin accounts can''t buy or sell. Use a separate account for that.';
  end if;
  return new;
end $$;

create trigger no_admin_cart before insert on public.cart_items for each row execute function public.block_admin_trading();
create trigger no_admin_cart_kits before insert on public.cart_kits for each row execute function public.block_admin_trading();
create trigger no_admin_orders before insert on public.orders for each row execute function public.block_admin_trading();
create trigger no_admin_producer before insert on public.producer_profiles for each row execute function public.block_admin_trading();
create trigger no_admin_beats before insert on public.beats for each row execute function public.block_admin_trading();
create trigger no_admin_kits before insert on public.sound_kits for each row execute function public.block_admin_trading();
