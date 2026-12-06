-- ---------- Billing details (saved once, reused at checkout) ----------
create table public.buyer_billing (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  account_type text not null default 'individual' check (account_type in ('individual', 'business')),
  first_name text not null check (char_length(trim(first_name)) between 1 and 60),
  last_name text not null default '' check (char_length(last_name) <= 60),
  business_name text check (char_length(business_name) <= 120),
  phone text not null check (phone ~ '^[0-9+ ()-]{7,20}$'),
  street text not null check (char_length(trim(street)) between 2 and 200),
  unit text check (char_length(unit) <= 100),
  city text not null check (char_length(trim(city)) between 2 and 80),
  province text not null check (char_length(trim(province)) between 2 and 80),
  country text not null default 'Pakistan' check (char_length(country) between 2 and 60),
  postal_code text check (char_length(postal_code) <= 12),
  updated_at timestamptz not null default now(),
  check (account_type = 'individual' or coalesce(trim(business_name), '') <> '')
);
alter table public.buyer_billing enable row level security;
create policy "billing: own read" on public.buyer_billing for select using (user_id = (select auth.uid()) or public.is_admin());
create policy "billing: own insert" on public.buyer_billing for insert with check (user_id = (select auth.uid()));
create policy "billing: own update" on public.buyer_billing for update using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update on public.buyer_billing to authenticated;

-- Snapshot of billing details on each order (for receipts and disputes).
alter table public.orders add column billing jsonb;

-- ---------- Checkout: pick a payment method, uses saved billing ----------
create or replace function public.checkout_cart(p_coupon text, p_method text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); b public.buyer_billing; v_name text; v_order uuid;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if p_method not in ('bank_transfer', 'raast', 'jazzcash', 'easypaisa') then raise exception 'Choose a payment method'; end if;
  select * into b from public.buyer_billing where user_id = v_uid;
  if not found then raise exception 'Add your billing details first'; end if;
  v_name := case when b.account_type = 'business' then trim(b.business_name) else trim(b.first_name || ' ' || b.last_name) end;
  v_order := public.create_order_from_cart(v_name, p_coupon);
  update public.orders set payment_method = p_method,
    billing = jsonb_build_object('account_type', b.account_type, 'first_name', b.first_name, 'last_name', b.last_name,
      'business_name', b.business_name, 'phone', b.phone, 'street', b.street, 'unit', b.unit, 'city', b.city,
      'province', b.province, 'country', b.country, 'postal_code', b.postal_code)
  where id = v_order;
  return v_order;
end $$;
revoke execute on function public.checkout_cart(text, text) from public, anon;
grant execute on function public.checkout_cart(text, text) to authenticated;

-- ---------- Comments on beats ----------
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  beat_id uuid not null references public.beats(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  parent_id uuid references public.comments(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index comments_beat_idx on public.comments (beat_id, created_at desc);
alter table public.comments enable row level security;
create policy "comments: public read" on public.comments for select using (true);
create policy "comments: own insert" on public.comments for insert
  with check (user_id = (select auth.uid()) and exists (select 1 from public.beats b where b.id = beat_id and b.status in ('approved', 'sold_exclusive')));
create policy "comments: delete own, beat owner or admin" on public.comments for delete
  using (user_id = (select auth.uid()) or public.is_admin()
         or exists (select 1 from public.beats b where b.id = beat_id and b.producer_id = (select auth.uid())));
grant select on public.comments to anon, authenticated;
grant insert (beat_id, user_id, parent_id, body), delete on public.comments to authenticated;

-- Comments with author name/avatar (profiles are private, so expose only what a comment needs).
create or replace function public.beat_comments(p_beat uuid, p_limit int default 100)
returns table (id uuid, parent_id uuid, body text, created_at timestamptz, user_id uuid, author text,
               avatar_path text, slug text, verified boolean, is_producer boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.parent_id, c.body, c.created_at, c.user_id,
         coalesce(pp.stage_name, nullif(p.display_name, ''), 'SurBazaar user'), pp.avatar_path, pp.slug,
         coalesce(pp.verified, false), c.user_id = b.producer_id
  from public.comments c
  join public.beats b on b.id = c.beat_id
  join public.profiles p on p.id = c.user_id
  left join public.producer_profiles pp on pp.user_id = c.user_id and pp.status = 'approved'
  where c.beat_id = p_beat
  order by c.created_at desc
  limit least(greatest(p_limit, 1), 300);
$$;
grant execute on function public.beat_comments(uuid, int) to anon, authenticated;
