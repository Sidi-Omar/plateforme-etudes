-- Durable follow-up to directory_readonly.
-- The directory view runs as the caller (no security_definer_view finding) and
-- is not auto-updatable, so a later GRANT cannot turn it into a write path.
-- Phone numbers stay masked by private.profile_phone. A signed-in account
-- cannot insert or delete a profile for itself; center staff are created only
-- by an admin of that center, or by the super-admin, for another login.

create or replace function private.profile_phone(profile_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when p.id = (select auth.uid())
      or private.is_super_admin()
      or (
        private.current_role() = 'center_admin'
        and p.establishment_id is not distinct from private.current_establishment_id()
      )
    then p.phone
    else null
  end
  from public.profiles p
  where p.id = profile_id
$$;

revoke all on function private.profile_phone(uuid) from public, anon;
grant execute on function private.profile_phone(uuid) to authenticated;

create or replace function public.guard_profile_membership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  claims text := nullif(current_setting('request.jwt.claims', true), '');
begin
  -- Seed, migrations, and the SQL editor have no user jwt.
  if claims is null then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.id = (select auth.uid()) or new.role::text = 'super_admin' then
      raise exception 'forbidden';
    end if;
    if private.is_super_admin() and new.role::text in ('center_admin', 'teacher') then
      return new;
    end if;
    if private.current_role() = 'center_admin'
       and new.role::text = 'teacher'
       and new.establishment_id = private.current_establishment_id() then
      return new;
    end if;
    raise exception 'forbidden';
  end if;

  if old.id = (select auth.uid()) then
    raise exception 'forbidden';
  end if;
  if private.is_super_admin() then
    return old;
  end if;
  if private.current_role() = 'center_admin'
     and old.role::text = 'teacher'
     and old.establishment_id = private.current_establishment_id() then
    return old;
  end if;
  raise exception 'forbidden';
end;
$$;

revoke all on function public.guard_profile_membership() from public, anon, authenticated;

drop trigger if exists profiles_membership on public.profiles;
create trigger profiles_membership
before insert or delete on public.profiles
for each row execute function public.guard_profile_membership();

drop view if exists public.profiles_directory;
create view public.profiles_directory
with (security_barrier = true, security_invoker = true) as
select
  p.id,
  p.establishment_id,
  p.role,
  p.full_name,
  p.full_name_ar,
  private.profile_phone(p.id) as phone,
  p.active,
  p.created_at,
  p.updated_at
from public.profiles p
union all
select
  null::uuid,
  null::uuid,
  null::public.user_role,
  null::text,
  null::text,
  null::text,
  null::boolean,
  null::timestamptz,
  null::timestamptz
where false;

comment on view public.profiles_directory is
  'Caller-scoped staff list. Phone comes from private.profile_phone. The union keeps the view from accepting writes.';

revoke all on table public.profiles_directory from public, anon, authenticated;
grant select on table public.profiles_directory to authenticated;

insert into public.schema_meta (version) values ('20261020240000')
on conflict (version) do nothing;
