-- A licence counts as "before the exclusive" when it was paid no later than the exclusive, in a different order.
create or replace function public.verify_licence(p_code text)
returns table (licence_code text, licence_type public.licence_type, item_kind text, beat_title text, producer_name text,
               licensee text, issued_at timestamptz, valid boolean, exclusive_sold_at timestamptz, credit text)
language sql stable security definer set search_path = '' as $$
  select oi.licence_code, oi.licence_type, case when oi.kit_id is not null then 'kit' else 'beat' end,
         oi.beat_title, oi.producer_name, o.buyer_name, o.paid_at, (o.status = 'paid'),
         case when oi.licence_type is distinct from 'exclusive' and oi.beat_id is not null then (
           select min(xo.paid_at) from public.order_items x join public.orders xo on xo.id = x.order_id
           where x.beat_id = oi.beat_id and x.licence_type = 'exclusive' and xo.status = 'paid'
             and xo.id <> o.id and xo.paid_at >= o.paid_at)
         end,
         oi.terms->>'credit'
  from public.order_items oi join public.orders o on o.id = oi.order_id
  where oi.licence_code = upper(trim(p_code)) and o.status in ('paid', 'refunded');
$$;
