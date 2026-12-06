-- ============================================================
-- Scholar Print Studio — database schema
-- Run this once in the Supabase SQL editor (SQL Editor > New query)
-- ============================================================

-- Every signed-up user gets a matching profile row.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);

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

-- Automatically create a profile row whenever someone signs up.
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name');
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------------
-- Orders
-- ------------------------------------------------------------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default 'Untitled poster',
  width_in numeric not null,
  height_in numeric not null,
  material text not null default 'matte',
  quantity int not null default 1,
  customer_name text not null,
  rush boolean not null default false,
  status text not null default 'awaiting_payment',
  price_cents int,
  payment_status text not null default 'unpaid',
  stripe_checkout_session_id text unique,
  promo_code text,
  promo_confirmation_email_status text not null default 'pending'
    check (promo_confirmation_email_status in ('pending', 'sending', 'sent')),
  promo_confirmation_email_updated_at timestamptz,
  preflight_warning_count integer not null default 0
    check (preflight_warning_count between 0 and 1000),
  preflight_acknowledged boolean not null default false,
  conference text,
  notes text,
  created_at timestamptz not null default now()
);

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

create trigger orders_checkout_defaults
  before insert on public.orders
  for each row execute function public.set_order_checkout_defaults();

create or replace function public.reset_promo_confirmation_email_state()
returns trigger as $$
begin
  new.promo_confirmation_email_status := 'pending';
  new.promo_confirmation_email_updated_at := null;
  return new;
end;
$$ language plpgsql;

create trigger orders_promo_confirmation_email_defaults
  before insert on public.orders
  for each row execute function public.reset_promo_confirmation_email_state();

alter table public.orders enable row level security;

-- Customers see their own orders. Admins (is_admin = true) see everything.
create policy "orders_select_own_or_admin" on public.orders
  for select using (
    auth.uid() = user_id
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin)
  );

create policy "orders_update_admin_only" on public.orders
  for update using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin)
  )
  with check (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin)
  );

create table public.order_status_updates (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  status text not null,
  changed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index order_status_updates_order_created_idx
  on public.order_status_updates (order_id, created_at);

alter table public.order_status_updates enable row level security;

create policy "order_status_updates_select_own_or_admin"
  on public.order_status_updates
  for select using (
    exists (
      select 1 from public.orders o
      where o.id = order_status_updates.order_id
        and (
          o.user_id = auth.uid()
          or exists (
            select 1 from public.profiles p
            where p.id = auth.uid() and p.is_admin
          )
        )
    )
  );

grant select on public.order_status_updates to authenticated;

revoke insert on public.orders from anon, authenticated;

create or replace function public.log_order_status_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.order_status_updates (order_id, status, changed_by)
  values (new.id, new.status, auth.uid());
  return new;
end;
$$;

revoke all on function public.log_order_status_update() from public, anon, authenticated;

create trigger orders_log_status_update
  after update of status on public.orders
  for each row
  when (old.status is distinct from new.status)
  execute function public.log_order_status_update();

create table public.order_cancellation_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 1 and 2000),
  status text not null default 'pending'
    check (status in ('pending', 'reviewed', 'cancelled', 'declined')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create unique index order_cancellation_requests_one_pending_per_order
  on public.order_cancellation_requests (order_id)
  where status = 'pending';

create index order_cancellation_requests_user_created_idx
  on public.order_cancellation_requests (user_id, created_at desc);

alter table public.order_cancellation_requests enable row level security;

create policy "order_cancellation_requests_select_own_or_admin"
  on public.order_cancellation_requests
  for select using (
    auth.uid() = user_id
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin
    )
  );

create policy "order_cancellation_requests_insert_own"
  on public.order_cancellation_requests
  for insert with check (
    auth.uid() = user_id
    and status = 'pending'
    and exists (
      select 1 from public.orders o
      where o.id = order_id
        and o.user_id = auth.uid()
        and o.status not in ('cancelled', 'completed')
    )
  );

create policy "order_cancellation_requests_update_admin"
  on public.order_cancellation_requests
  for update using (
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

grant select, insert, update on public.order_cancellation_requests to authenticated;

-- ------------------------------------------------------------
-- Order files
-- ------------------------------------------------------------
create table public.order_files (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  storage_path text not null,
  filename text not null,
  uploaded_at timestamptz not null default now()
);

alter table public.order_files enable row level security;

create policy "order_files_select_own_or_admin" on public.order_files
  for select using (
    exists (
      select 1 from public.orders o
      where o.id = order_files.order_id
      and (o.user_id = auth.uid() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin))
    )
  );

create policy "order_files_insert_own" on public.order_files
  for insert with check (
    exists (select 1 from public.orders o where o.id = order_files.order_id and o.user_id = auth.uid())
  );

create or replace function public.create_paid_order_from_checkout(
  p_order jsonb,
  p_file_path text,
  p_file_name text
)
returns public.orders
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  saved_order public.orders%rowtype;
  session_id text;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Only the trusted checkout service can create paid orders'
      using errcode = '42501';
  end if;

  if p_order->>'payment_status' is distinct from 'paid'
    or p_order->>'status' is null
    or p_order->>'status' not in ('submitted', 'address_review')
    or p_order->>'id' is null
    or p_order->>'user_id' is null
    or p_order->>'stripe_checkout_session_id' is null
    or coalesce((p_order->>'preflight_warning_count')::integer, 0) not between 0 and 1000
    or (
      coalesce((p_order->>'preflight_warning_count')::integer, 0) > 0
      and coalesce((p_order->>'preflight_acknowledged')::boolean, false) is not true
    )
    or p_file_path is null
    or p_file_name is null
    or p_file_path <> (
      (p_order->>'user_id') || '/' || (p_order->>'id') || '/' || p_file_name
    )
  then
    raise exception 'Paid order details are incomplete';
  end if;

  session_id := p_order->>'stripe_checkout_session_id';

  select * into saved_order
  from public.orders
  where stripe_checkout_session_id = session_id
  for update;

  if found then
    if saved_order.id <> (p_order->>'id')::uuid
      or saved_order.user_id <> (p_order->>'user_id')::uuid
    then
      raise exception 'Checkout session is already linked to a different order';
    end if;
    return saved_order;
  end if;

  begin
    insert into public.orders (
      id,
      user_id,
      title,
      width_in,
      height_in,
      material,
      quantity,
      customer_name,
      rush,
      status,
      payment_status,
      promo_code,
      conference,
      delivery_method,
      shipping_cost_cents,
      delivery_address_line1,
      delivery_address_line2,
      delivery_city,
      delivery_region,
      delivery_postal_code,
      delivery_country,
      price_cents,
      notes,
      preflight_warning_count,
      preflight_acknowledged
    )
    values (
      (p_order->>'id')::uuid,
      (p_order->>'user_id')::uuid,
      p_order->>'title',
      (p_order->>'width_in')::numeric,
      (p_order->>'height_in')::numeric,
      p_order->>'material',
      (p_order->>'quantity')::integer,
      p_order->>'customer_name',
      (p_order->>'rush')::boolean,
      'awaiting_payment',
      'unpaid',
      p_order->>'promo_code',
      p_order->>'conference',
      p_order->>'delivery_method',
      (p_order->>'shipping_cost_cents')::integer,
      p_order->>'delivery_address_line1',
      p_order->>'delivery_address_line2',
      p_order->>'delivery_city',
      p_order->>'delivery_region',
      p_order->>'delivery_postal_code',
      p_order->>'delivery_country',
      (p_order->>'price_cents')::integer,
      p_order->>'notes',
      coalesce((p_order->>'preflight_warning_count')::integer, 0),
      coalesce((p_order->>'preflight_acknowledged')::boolean, false)
    )
    returning * into saved_order;

    update public.orders
    set status = p_order->>'status',
        payment_status = 'paid',
        stripe_checkout_session_id = session_id
    where id = saved_order.id
    returning * into saved_order;

    insert into public.order_files (order_id, storage_path, filename)
    values (saved_order.id, p_file_path, p_file_name);

    return saved_order;
  exception when unique_violation then
    select * into saved_order
    from public.orders
    where stripe_checkout_session_id = session_id;

    if found then
      if saved_order.id <> (p_order->>'id')::uuid
        or saved_order.user_id <> (p_order->>'user_id')::uuid
      then
        raise exception 'Checkout session is already linked to a different order';
      end if;
      return saved_order;
    end if;
    raise;
  end;
end;
$$;

revoke all on function public.create_paid_order_from_checkout(jsonb, text, text)
  from public, anon, authenticated;
grant execute on function public.create_paid_order_from_checkout(jsonb, text, text)
  to service_role;

-- ------------------------------------------------------------
-- Storage bucket for uploaded poster files (private — not public)
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('poster-files', 'poster-files', false);

-- Files are stored as "<user_id>/<order_id>/<filename>" — this checks
-- that the first folder in the path matches the uploader's own id.
create policy "poster_files_insert_own" on storage.objects
  for insert with check (
    bucket_id = 'poster-files' and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "poster_files_select_own_or_admin" on storage.objects
  for select using (
    bucket_id = 'poster-files' and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin)
    )
  );

-- ------------------------------------------------------------
-- To make yourself an admin later (after you've signed up once):
--   update public.profiles set is_admin = true where email = 'you@example.com';
-- ------------------------------------------------------------
