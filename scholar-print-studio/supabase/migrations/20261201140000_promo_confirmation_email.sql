alter table public.orders
  add column if not exists promo_confirmation_email_status text not null default 'pending'
    check (promo_confirmation_email_status in ('pending', 'sending', 'sent')),
  add column if not exists promo_confirmation_email_updated_at timestamptz;

create or replace function public.reset_promo_confirmation_email_state()
returns trigger as $$
begin
  new.promo_confirmation_email_status := 'pending';
  new.promo_confirmation_email_updated_at := null;
  return new;
end;
$$ language plpgsql;

drop trigger if exists orders_promo_confirmation_email_defaults on public.orders;
create trigger orders_promo_confirmation_email_defaults
  before insert on public.orders
  for each row execute function public.reset_promo_confirmation_email_state();

notify pgrst, 'reload schema';
