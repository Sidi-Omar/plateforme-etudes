-- Staff scope. Do not edit migrations already applied on the hosted project.
-- A super-admin has no establishment. Writing their id into teacher_id or
-- recorded_by breaks the same-establishment foreign keys, so those columns
-- stay empty unless the caller actually belongs to the row's center.
-- Teachers always own the sessions they create. Colleague phone numbers are
-- readable only through profiles_directory, and only by the person, their
-- center admin, or the super-admin.

create or replace function public.sync_session()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  select establishment_id into new.establishment_id from public.groups where id = new.group_id;
  if new.establishment_id is null then
    raise exception 'group not found';
  end if;
  if private.current_role() = 'teacher' then
    new.teacher_id := auth.uid();
  elsif new.teacher_id is not distinct from auth.uid()
    and private.current_establishment_id() is distinct from new.establishment_id then
    new.teacher_id := null;
  elsif new.teacher_id is null
    and private.current_establishment_id() = new.establishment_id then
    new.teacher_id := auth.uid();
  end if;
  return new;
end;
$$;

revoke all on function public.sync_session() from public, anon, authenticated;

create or replace function public.sync_memo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  learner_est uuid;
begin
  select establishment_id into learner_est
  from public.learners where id = new.learner_id;
  if learner_est is null then
    raise exception 'learner not found';
  end if;
  new.establishment_id := learner_est;
  if private.current_role() = 'teacher' then
    new.teacher_id := auth.uid();
  elsif new.teacher_id is not distinct from auth.uid()
    and private.current_establishment_id() is distinct from new.establishment_id then
    new.teacher_id := null;
  elsif new.teacher_id is null
    and private.current_establishment_id() = new.establishment_id then
    new.teacher_id := auth.uid();
  end if;
  if new.unit = 'ayah'
     and new.surah_start between 1 and 114
     and new.surah_end between 1 and 114
     and new.ayah_start >= 1
     and new.ayah_end >= 1
     and new.hizb_number is null
     and new.thumn_start is null
     and new.thumn_end is null
  then
    if (new.surah_start, new.ayah_start) > (new.surah_end, new.ayah_end)
       or not exists (
         select 1 from public.quran_surahs s
         where s.number = new.surah_start
           and new.ayah_start between 1 and s.ayah_count
       )
       or not exists (
         select 1 from public.quran_surahs s
         where s.number = new.surah_end
           and new.ayah_end between 1 and s.ayah_count
       )
    then
      raise exception 'memo_range';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.sync_memo() from public, anon, authenticated;

create or replace function public.sync_payment_recorder()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.recorded_by is not distinct from auth.uid()
     and private.current_establishment_id() is distinct from new.establishment_id then
    new.recorded_by := null;
  end if;
  return new;
end;
$$;

revoke all on function public.sync_payment_recorder() from public, anon, authenticated;

drop trigger if exists payments_recorder on public.payments;
create trigger payments_recorder
before insert or update on public.payments
for each row execute function public.sync_payment_recorder();

-- A table-level SELECT grant covers every column. Replace it with an explicit
-- column list so phone is not readable on public.profiles.
revoke select on table public.profiles from authenticated, anon, public;
grant select (
  id,
  establishment_id,
  role,
  full_name,
  full_name_ar,
  active,
  created_at,
  updated_at
) on table public.profiles to authenticated;

drop view if exists public.profiles_directory;
create view public.profiles_directory
with (security_barrier = true, security_invoker = false) as
select
  p.id,
  p.establishment_id,
  p.role,
  p.full_name,
  p.full_name_ar,
  case
    when p.id = (select auth.uid())
      or private.is_super_admin()
      or (
        private.current_role() = 'center_admin'
        and p.establishment_id = private.current_establishment_id()
      )
    then p.phone
    else null
  end as phone,
  p.active,
  p.created_at,
  p.updated_at
from public.profiles p
where p.id = (select auth.uid())
   or private.is_super_admin()
   or p.establishment_id = private.current_establishment_id();

comment on view public.profiles_directory is
  'Same rows as profiles under RLS. Phone is limited to the person, their center admin, and the super-admin.';

revoke all on table public.profiles_directory from public, anon;
grant select on table public.profiles_directory to authenticated;

insert into public.schema_meta (version) values ('20261020233000')
on conflict (version) do nothing;
