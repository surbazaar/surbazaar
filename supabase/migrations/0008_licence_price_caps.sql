-- Price caps per licence (PKR): basic 1,000 · premium 3,000 · unlimited 5,000 · exclusive 6,000
update public.beat_licences set price_pkr = 1000 where licence_type = 'basic' and price_pkr > 1000;
update public.beat_licences set price_pkr = 3000 where licence_type = 'premium' and price_pkr > 3000;
update public.beat_licences set price_pkr = 5000 where licence_type = 'unlimited' and price_pkr > 5000;
update public.beat_licences set price_pkr = 6000 where licence_type = 'exclusive' and price_pkr > 6000;
alter table public.beat_licences add constraint beat_licences_price_cap check (
  case licence_type
    when 'basic' then price_pkr <= 1000
    when 'premium' then price_pkr <= 3000
    when 'unlimited' then price_pkr <= 5000
    when 'exclusive' then price_pkr <= 6000
    else true
  end
);
