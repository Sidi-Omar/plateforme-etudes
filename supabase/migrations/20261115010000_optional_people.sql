-- 1.2.1: a learner, a parent and a staff member can be recorded with a name only.
-- Guardian and consent are optional. A person without an e-mail has no login
-- and lives in center_staff. Replayable. Not applied on the hosted project.

create or replace function public.enforce_learner_consent()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Name is enough. A parent and the consent box can be added later.
  return new;
end;
$$;

revoke all on function public.enforce_learner_consent() from public, anon, authenticated;

create table if not exists public.center_staff (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  full_name text not null,
  full_name_ar text,
  phone text,
  email text,
  created_at timestamptz not null default now()
);

alter table public.center_staff enable row level security;
alter table public.center_staff force row level security;

drop policy if exists center_staff_select on public.center_staff;
create policy center_staff_select on public.center_staff
for select to authenticated
using (private.is_super_admin() or establishment_id = private.current_establishment_id());

drop policy if exists center_staff_insert on public.center_staff;
create policy center_staff_insert on public.center_staff
for insert to authenticated
with check (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);

drop policy if exists center_staff_update on public.center_staff;
create policy center_staff_update on public.center_staff
for update to authenticated
using (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
)
with check (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);

drop policy if exists center_staff_delete on public.center_staff;
create policy center_staff_delete on public.center_staff
for delete to authenticated
using (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);

grant select, insert, update, delete on table public.center_staff to authenticated;
revoke all on table public.center_staff from anon;

insert into public.schema_meta (version) values ('20261115010000')
on conflict (version) do nothing;
