create table if not exists public.order_status_updates (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  status text not null,
  changed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists order_status_updates_order_created_idx
  on public.order_status_updates (order_id, created_at);

alter table public.order_status_updates enable row level security;

drop policy if exists "order_status_updates_select_own_or_admin"
  on public.order_status_updates;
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

drop trigger if exists orders_log_status_update on public.orders;
create trigger orders_log_status_update
  after update of status on public.orders
  for each row
  when (old.status is distinct from new.status)
  execute function public.log_order_status_update();

notify pgrst, 'reload schema';
