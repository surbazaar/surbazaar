-- Earnings stay in review for 14 days after the buyer's payment is confirmed, then become withdrawable.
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
      values (r.producer_id, r.producer_earning_pkr, 'sale', r.id, now() + interval '14 days');
    end if;
  end loop;
  perform set_config('surbazaar.trusted', 'off', true);
  update public.orders set status = 'paid', paid_at = now() where id = p_order;
end $$;
revoke execute on function public._mark_order_paid(uuid) from public, anon, authenticated;

-- Sales still on hold move to the new 14-day release date.
update public.wallet_entries set available_at = created_at + interval '14 days'
where kind = 'sale' and available_at > now();
