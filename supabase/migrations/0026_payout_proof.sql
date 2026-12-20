-- Payout proof: admin attaches the transfer screenshot + TID when marking a payout paid; the producer can see both.
alter table public.payouts add column if not exists proof_path text, add column if not exists reference text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payout-proofs', 'payout-proofs', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "admins upload payout proof" on storage.objects for insert to authenticated
  with check (bucket_id = 'payout-proofs' and public.is_admin());
create policy "admins update payout proof" on storage.objects for update to authenticated
  using (bucket_id = 'payout-proofs' and public.is_admin());
create policy "producer or admin reads payout proof" on storage.objects for select to authenticated
  using (bucket_id = 'payout-proofs' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin()));

drop function if exists public.admin_process_payout(uuid, boolean, text);
create function public.admin_process_payout(p_payout uuid, p_paid boolean, p_note text default null,
                                            p_reference text default null, p_proof text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.payouts; v_ref text := nullif(trim(p_reference), '');
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select * into v from public.payouts where id = p_payout for update;
  if not found then raise exception 'Payout not found'; end if;
  if v.status <> 'requested' then raise exception 'Payout already processed'; end if;
  if p_paid and v_ref is null and p_proof is null then
    raise exception 'Add the transaction ID or the transfer screenshot before marking paid';
  end if;
  if p_proof is not null and split_part(p_proof, '/', 1) <> v.producer_id::text then
    raise exception 'Screenshot is in the wrong folder';
  end if;
  update public.payouts
     set status = case when p_paid then 'paid'::public.payout_status else 'rejected'::public.payout_status end,
         admin_note = p_note, reference = v_ref, proof_path = p_proof, processed_at = now()
   where id = p_payout;
  if p_paid then
    insert into public.notifications (user_id, kind, title, body, href)
    values (v.producer_id, 'payout_paid', 'Payout sent: PKR ' || to_char(v.amount_pkr, 'FM999,999,999'),
            'We transferred it to your ' || v.method || ' account' || coalesce(' · TID ' || v_ref, '') || '.' || case when p_proof is not null then ' The transfer screenshot is in your Wallet.' else '' end,
            '/studio/wallet');
  else
    insert into public.wallet_entries (producer_id, amount_pkr, kind, payout_id, note)
    values (v.producer_id, v.amount_pkr, 'payout_reversal', v.id, 'Payout rejected: ' || coalesce(p_note, ''));
    insert into public.notifications (user_id, kind, title, body, href)
    values (v.producer_id, 'payout_rejected', 'Payout not sent: PKR ' || to_char(v.amount_pkr, 'FM999,999,999'),
            'The amount is back in your wallet.' || coalesce(' Reason: ' || p_note, ''), '/studio/wallet');
  end if;
end $$;
revoke execute on function public.admin_process_payout(uuid, boolean, text, text, text) from public, anon;
grant execute on function public.admin_process_payout(uuid, boolean, text, text, text) to authenticated;
