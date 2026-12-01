-- Phase 1 of EF-157. Teachers may maintain learners, circles and memberships.
-- To take that away later, set platform_flags.teacher_directory to false.
-- A teacher can still move a learner's entry date earlier for a past session (EF-156).
-- Not applied on the hosted project from this change.

create table if not exists public.platform_flags (
  key text primary key,
  enabled boolean not null
);

insert into public.platform_flags (key, enabled)
values ('teacher_directory', true)
on conflict (key) do nothing;

comment on table public.platform_flags is
  'Switches that narrow staff rights without a schema change. teacher_directory lets a teacher add, edit and delete learners and circles.';

alter table public.platform_flags enable row level security;
alter table public.platform_flags force row level security;
revoke all on table public.platform_flags from public, anon, authenticated;
drop policy if exists platform_flags_none on public.platform_flags;
create policy platform_flags_none on public.platform_flags
for select to authenticated
using (false);

create or replace function private.teacher_directory_open()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select enabled from public.platform_flags where key = 'teacher_directory'), false);
$$;

revoke all on function private.teacher_directory_open() from public, anon;
grant execute on function private.teacher_directory_open() to authenticated;

comment on function private.teacher_directory_open() is
  'EF-157 phase 1. False restores the previous rule: only the direction writes the directory, and a teacher may only change a learner cut.';

create or replace function public.guard_learner_pace()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if private.current_role() is distinct from 'teacher' or private.teacher_directory_open() then
    return new;
  end if;
  if (to_jsonb(new) - 'pace_denominator' - 'updated_at')
     is distinct from (to_jsonb(old) - 'pace_denominator' - 'updated_at') then
    raise exception 'pace_only';
  end if;
  if new.pace_denominator not in (4, 8, 16) then
    raise exception 'invalid_pace';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_learner_pace() from public, anon, authenticated;

create or replace function public.guard_member_join()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if private.current_role() is distinct from 'teacher' or private.teacher_directory_open() then
    return new;
  end if;
  if (to_jsonb(new) - 'joined_on') is distinct from (to_jsonb(old) - 'joined_on') then
    raise exception 'member_locked';
  end if;
  if new.joined_on > old.joined_on then
    raise exception 'member_locked';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_member_join() from public, anon, authenticated;

drop trigger if exists members_join_guard on public.group_members;
create trigger members_join_guard
before update on public.group_members
for each row execute function public.guard_member_join();

drop policy if exists learners_teacher_insert on public.learners;
create policy learners_teacher_insert on public.learners
for insert to authenticated
with check (
  private.teacher_directory_open()
  and private.current_role() = 'teacher'
  and establishment_id = private.current_establishment_id()
);

drop policy if exists learners_teacher_update on public.learners;
create policy learners_teacher_update on public.learners
for update to authenticated
using (
  private.teacher_directory_open()
  and private.current_role() = 'teacher'
  and establishment_id = private.current_establishment_id()
)
with check (
  private.teacher_directory_open()
  and private.current_role() = 'teacher'
  and establishment_id = private.current_establishment_id()
);

drop policy if exists learners_teacher_delete on public.learners;
create policy learners_teacher_delete on public.learners
for delete to authenticated
using (
  private.teacher_directory_open()
  and private.current_role() = 'teacher'
  and establishment_id = private.current_establishment_id()
);

drop policy if exists groups_teacher_insert on public.groups;
create policy groups_teacher_insert on public.groups
for insert to authenticated
with check (
  private.teacher_directory_open()
  and private.current_role() = 'teacher'
  and establishment_id = private.current_establishment_id()
  and teacher_id = (select auth.uid())
);

drop policy if exists groups_teacher_update on public.groups;
create policy groups_teacher_update on public.groups
for update to authenticated
using (
  private.teacher_directory_open()
  and private.current_role() = 'teacher'
  and teacher_id = (select auth.uid())
)
with check (
  private.teacher_directory_open()
  and private.current_role() = 'teacher'
  and teacher_id = (select auth.uid())
);

drop policy if exists groups_teacher_delete on public.groups;
create policy groups_teacher_delete on public.groups
for delete to authenticated
using (
  private.teacher_directory_open()
  and private.current_role() = 'teacher'
  and teacher_id = (select auth.uid())
);

drop policy if exists slots_teacher_insert on public.group_slots;
create policy slots_teacher_insert on public.group_slots
for insert to authenticated
with check (
  private.teacher_directory_open()
  and exists (
    select 1 from public.groups g
    where g.id = group_id and g.teacher_id = (select auth.uid())
  )
);

drop policy if exists slots_teacher_update on public.group_slots;
create policy slots_teacher_update on public.group_slots
for update to authenticated
using (
  private.teacher_directory_open()
  and exists (
    select 1 from public.groups g
    where g.id = group_id and g.teacher_id = (select auth.uid())
  )
)
with check (
  private.teacher_directory_open()
  and exists (
    select 1 from public.groups g
    where g.id = group_id and g.teacher_id = (select auth.uid())
  )
);

drop policy if exists slots_teacher_delete on public.group_slots;
create policy slots_teacher_delete on public.group_slots
for delete to authenticated
using (
  private.teacher_directory_open()
  and exists (
    select 1 from public.groups g
    where g.id = group_id and g.teacher_id = (select auth.uid())
  )
);

drop policy if exists members_teacher_insert on public.group_members;
create policy members_teacher_insert on public.group_members
for insert to authenticated
with check (
  private.teacher_directory_open()
  and exists (
    select 1 from public.groups g
    where g.id = group_id and g.teacher_id = (select auth.uid())
  )
);

drop policy if exists members_teacher_update on public.group_members;
create policy members_teacher_update on public.group_members
for update to authenticated
using (
  exists (
    select 1 from public.groups g
    where g.id = group_id and g.teacher_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1 from public.groups g
    where g.id = group_id and g.teacher_id = (select auth.uid())
  )
);

drop policy if exists members_teacher_delete on public.group_members;
create policy members_teacher_delete on public.group_members
for delete to authenticated
using (
  private.teacher_directory_open()
  and exists (
    select 1 from public.groups g
    where g.id = group_id and g.teacher_id = (select auth.uid())
  )
);

drop policy if exists guardians_select on public.guardians;
create policy guardians_select on public.guardians
for select to authenticated
using (
  private.is_super_admin()
  or (
    establishment_id = private.current_establishment_id()
    and (
      private.current_role() = 'center_admin'
      or (
        private.current_role() = 'teacher'
        and private.teacher_directory_open()
      )
      or exists (
        select 1 from public.learners l
        where l.guardian_id = guardians.id
          and private.can_view_learner(l.id)
      )
    )
  )
);

drop policy if exists guardians_teacher_insert on public.guardians;
create policy guardians_teacher_insert on public.guardians
for insert to authenticated
with check (
  private.teacher_directory_open()
  and private.current_role() = 'teacher'
  and establishment_id = private.current_establishment_id()
);

insert into public.schema_meta (version) values ('20261110020000')
on conflict (version) do nothing;
