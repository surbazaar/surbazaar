-- Minimum payout PKR 2,000 -> PKR 50
CREATE OR REPLACE FUNCTION public.request_payout(p_amount integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := auth.uid(); v_avail int; v_pay public.producer_private; v_id uuid;
begin
  if not public.is_verified_seller(v_uid) then
    raise exception 'Verify your identity before withdrawing (Studio → Verification)';
  end if;
  if p_amount < 50 then raise exception 'Minimum payout is PKR 50'; end if;
  perform pg_advisory_xact_lock(hashtext(v_uid::text));
  select available_pkr into v_avail from public.wallet_summary(v_uid);
  if p_amount > v_avail then raise exception 'Amount is more than your available balance (PKR %)', v_avail; end if;
  select * into v_pay from public.producer_private where user_id = v_uid;
  if coalesce(v_pay.payout_account, '') = '' then raise exception 'Add your payout account first'; end if;
  insert into public.payouts (producer_id, amount_pkr, method, account_title, account)
  values (v_uid, p_amount, v_pay.payout_method, v_pay.payout_account_title, v_pay.payout_account)
  returning id into v_id;
  insert into public.wallet_entries (producer_id, amount_pkr, kind, payout_id, note)
  values (v_uid, -p_amount, 'payout', v_id, 'Payout requested');
  return v_id;
end $function$;
