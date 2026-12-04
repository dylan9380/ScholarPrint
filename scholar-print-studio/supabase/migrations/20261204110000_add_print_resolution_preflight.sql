alter table public.orders
  add column if not exists preflight_warning_count integer not null default 0
    check (preflight_warning_count between 0 and 1000),
  add column if not exists preflight_acknowledged boolean not null default false;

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

notify pgrst, 'reload schema';
