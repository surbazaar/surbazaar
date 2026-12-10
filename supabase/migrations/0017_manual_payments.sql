-- Manual payments done well: proof screenshot, admin alerts, auto-cancel of abandoned orders.

alter table public.orders
  add column payment_proof_path text,
  add column payment_submitted_at timestamptz;

alter table public.site_settings add column qr_url text;

-- Private bucket for payment screenshots: buyers upload into their own folder, admins read.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "buyers upload own payment proof" on storage.objects for insert to authenticated
  with check (bucket_id = 'payment-proofs' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "buyers read own payment proof" on storage.objects for select to authenticated
  using (bucket_id = 'payment-proofs' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin()));

-- Buyer says "I paid": reference, optional screenshot, and every admin gets a notification.
drop function if exists public.submit_payment_reference(uuid, text);
create or replace function public.submit_payment_reference(p_order uuid, p_reference text, p_proof text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  if p_proof is not null and split_part(p_proof, '/', 1) <> (select auth.uid())::text then
    raise exception 'Invalid screenshot';
  end if;
  update public.orders
     set payment_reference = left(trim(p_reference), 120),
         payment_proof_path = coalesce(p_proof, payment_proof_path),
         payment_submitted_at = now()
   where id = p_order and buyer_id = (select auth.uid()) and status = 'pending_payment'
  returning * into o;
  if not found then raise exception 'Order not found'; end if;

  insert into public.notifications (user_id, kind, title, body, href)
  select p.id, 'payment_submitted',
         format('Payment to check: %s', o.order_number),
         format('%s says they paid PKR %s. Transaction ID: %s', o.buyer_name, to_char(o.total_pkr, 'FM999,999,999'), o.payment_reference),
         '/admin/orders'
  from public.profiles p where p.role = 'admin';
end $$;
revoke execute on function public.submit_payment_reference(uuid, text, text) from public, anon;
grant execute on function public.submit_payment_reference(uuid, text, text) to authenticated;

-- Orders nobody paid for within 24 hours are cancelled. Orders where the buyer submitted
-- a transaction ID are never auto-cancelled: an admin decides those.
create or replace function public.cancel_stale_orders()
returns int language sql security definer set search_path = '' as $$
  with c as (
    update public.orders set status = 'cancelled', admin_note = coalesce(admin_note, 'Auto-cancelled: not paid within 24 hours')
    where status = 'pending_payment' and payment_reference is null and created_at < now() - interval '24 hours'
    returning 1)
  select count(*)::int from c;
$$;
revoke execute on function public.cancel_stale_orders() from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.schedule('cancel-stale-orders', '15 * * * *', 'select public.cancel_stale_orders()');
