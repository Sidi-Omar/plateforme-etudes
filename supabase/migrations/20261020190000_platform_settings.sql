-- Platform display name (French and Arabic) and the receipt prefix.
-- Establishment names stay on establishments. This row is not a tenant.

create table if not exists public.platform_settings (
  id boolean primary key default true check (id),
  name_fr text not null check (char_length(name_fr) between 1 and 80),
  name_ar text not null check (char_length(name_ar) between 1 and 80),
  receipt_prefix text not null check (receipt_prefix ~ '^[A-Z0-9]{2,12}$'),
  updated_at timestamptz not null default now()
);

insert into public.platform_settings (id, name_fr, name_ar, receipt_prefix)
values (true, 'Plateforme Études', 'منصة الدراسات', 'ETUDES')
on conflict (id) do nothing;

create or replace function public.next_receipt_number(eid uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  n int;
  y int := extract(year from current_date)::int;
  prefix text;
begin
  if not (
    public.is_super_admin()
    or (public.current_role() = 'center_admin' and public.current_establishment_id() = eid)
  ) then
    raise exception 'forbidden';
  end if;
  select receipt_prefix into prefix from public.platform_settings where id;
  if prefix is null then
    prefix := 'ETUDES';
  end if;
  insert into public.receipt_counters as c (establishment_id, year, last_value)
  values (eid, y, 1)
  on conflict (establishment_id, year)
  do update set last_value = c.last_value + 1
  returning last_value into n;
  return prefix || '-' || y::text || '-' || lpad(n::text, 4, '0');
end;
$$;

-- First-version receipts used a fixed prefix. Point them at the platform prefix.
update public.payments
set receipt_number = replace(receipt_number, 'MANAR-', (select receipt_prefix from public.platform_settings) || '-')
where receipt_number like 'MANAR-%';

alter table public.platform_settings enable row level security;
alter table public.platform_settings force row level security;

drop policy if exists platform_settings_select on public.platform_settings;
create policy platform_settings_select on public.platform_settings
for select to authenticated
using (true);

drop policy if exists platform_settings_update on public.platform_settings;
create policy platform_settings_update on public.platform_settings
for update to authenticated
using (public.is_super_admin())
with check (public.is_super_admin());

grant select, update on public.platform_settings to authenticated;
revoke insert, delete on public.platform_settings from authenticated;
revoke all on public.platform_settings from anon, public;

revoke all on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;

insert into public.schema_meta (version) values ('20261020190000')
on conflict (version) do nothing;
