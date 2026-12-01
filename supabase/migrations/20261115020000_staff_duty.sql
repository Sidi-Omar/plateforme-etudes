-- 1.2.1: a free-text duty on staff (professor, supervisor, apprentice, or anything else).
-- The security role stays teacher when the person has a login. No login stays in center_staff.
-- Replayable. Not applied on the hosted project.

alter table public.profiles add column if not exists duty text;
alter table public.center_staff add column if not exists duty text;
grant select (duty) on table public.profiles to authenticated;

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
  p.updated_at,
  p.duty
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
  null::timestamptz,
  null::text
where false;

comment on view public.profiles_directory is
  'Caller-scoped staff list. Phone comes from private.profile_phone. duty is a free-text function. The union keeps the view from accepting writes.';

revoke all on table public.profiles_directory from public, anon, authenticated;
grant select on table public.profiles_directory to authenticated;

insert into public.schema_meta (version) values ('20261115020000')
on conflict (version) do nothing;
