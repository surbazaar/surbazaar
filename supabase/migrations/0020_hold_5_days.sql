-- Earnings stay in review for 5 days (was 14) after the buyer's payment is confirmed.
do $$
declare def text;
begin
  select pg_get_functiondef(p.oid) into def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = '_mark_order_paid';
  if position('interval ''14 days''' in def) = 0 then raise exception '14-day interval not found in _mark_order_paid'; end if;
  execute replace(def, 'interval ''14 days''', 'interval ''5 days''');
end $$;

-- Sales still on hold move to the new 5-day release date (some become withdrawable now).
update public.wallet_entries set available_at = created_at + interval '5 days'
where kind = 'sale' and available_at > now();
