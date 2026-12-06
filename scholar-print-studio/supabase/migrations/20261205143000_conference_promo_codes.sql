create table public.conference_promotions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique
    check (code = upper(code) and code ~ '^SP-[A-F0-9]{16}$'),
  conference_name text not null
    check (char_length(btrim(conference_name)) between 2 and 120),
  pledged_quantity integer not null check (pledged_quantity >= 10),
  unit_price_cents integer not null,
  active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (
    (pledged_quantity between 10 and 24 and unit_price_cents = 6999)
    or (pledged_quantity between 25 and 49 and unit_price_cents = 5999)
    or (pledged_quantity between 50 and 99 and unit_price_cents = 4999)
    or (pledged_quantity >= 100 and unit_price_cents = 4000)
  )
);

alter table public.conference_promotions enable row level security;

create policy "conference_promotions_select_admin"
  on public.conference_promotions for select to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin
    )
  );

create policy "conference_promotions_insert_admin"
  on public.conference_promotions for insert to authenticated
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin
    )
  );

create policy "conference_promotions_update_admin"
  on public.conference_promotions for update to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin
    )
  );

grant select, insert, update on public.conference_promotions to authenticated;
revoke all on public.conference_promotions from anon;

create or replace function public.set_order_checkout_defaults()
returns trigger as $$
declare
  conference_promo public.conference_promotions%rowtype;
begin
  if new.quantity is null or new.quantity < 1 or new.quantity > 20 then
    raise exception 'Order quantity must be between 1 and 20';
  end if;

  new.width_in := 36;
  new.height_in := 48;
  new.material := 'matte';
  new.rush := false;
  new.payment_status := 'unpaid';
  new.status := 'awaiting_payment';
  new.stripe_checkout_session_id := null;

  if upper(coalesce(new.promo_code, '')) = 'UWPSYCH389' then
    new.promo_code := 'UWPsych389';
    new.price_cents := 4000 * new.quantity;
    new.conference := 'Psych389 University of Waterloo';
  elsif coalesce(new.promo_code, '') <> '' then
    select * into conference_promo
    from public.conference_promotions
    where code = upper(new.promo_code);

    if not found then
      raise exception 'Conference promotion code is invalid';
    end if;

    new.promo_code := conference_promo.code;
    new.price_cents := conference_promo.unit_price_cents * new.quantity;
    new.conference := conference_promo.conference_name;
  else
    new.promo_code := null;
    new.price_cents := 7999 * new.quantity;
    new.conference := null;
  end if;

  return new;
end;
$$ language plpgsql;

notify pgrst, 'reload schema';
