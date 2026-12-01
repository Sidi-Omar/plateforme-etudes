-- Advisor follow-up. Do not edit the two migrations already applied on the hosted project.
-- The schema "private" must stay out of the Supabase API exposed schemas, or the
-- helper functions become callable again at /rest/v1/rpc.

create schema if not exists private;

revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.current_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role::text from public.profiles where id = (select auth.uid()) and active
$$;

create or replace function private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select private.current_role() = 'super_admin'
$$;

create or replace function private.current_establishment_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select establishment_id from public.profiles where id = (select auth.uid()) and active
$$;

create or replace function private.in_establishment(eid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select private.is_super_admin() or eid = private.current_establishment_id()
$$;

create or replace function private.teaches_group(gid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select private.is_super_admin() or exists (
    select 1
    from public.groups g
    join public.profiles p on p.id = (select auth.uid())
    where g.id = gid
      and p.active
      and g.establishment_id = p.establishment_id
      and (
        p.role = 'center_admin'
        or (p.role = 'teacher' and g.teacher_id = p.id)
      )
  )
$$;

create or replace function private.can_view_learner(lid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select private.is_super_admin() or exists (
    select 1
    from public.learners l
    join public.profiles p on p.id = (select auth.uid())
    where l.id = lid
      and p.active
      and l.establishment_id = p.establishment_id
      and (
        p.role = 'center_admin'
        or (
          p.role = 'teacher'
          and exists (
            select 1
            from public.group_members gm
            join public.groups g on g.id = gm.group_id
            where gm.learner_id = l.id
              and g.teacher_id = p.id
          )
        )
      )
  )
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

create or replace function public.protect_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if private.is_super_admin() then
    return new;
  end if;
  if private.current_role() = 'center_admin'
     and old.establishment_id = private.current_establishment_id()
     and new.establishment_id is not distinct from old.establishment_id
     and new.role::text <> 'super_admin'
     and old.role::text <> 'super_admin' then
    if old.role::text = 'center_admin' and new.role is distinct from old.role then
      raise exception 'forbidden';
    end if;
    return new;
  end if;
  if old.id = (select auth.uid())
     and new.role is not distinct from old.role
     and new.establishment_id is not distinct from old.establishment_id
     and new.active is not distinct from old.active then
    return new;
  end if;
  raise exception 'forbidden';
end;
$$;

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
    private.is_super_admin()
    or (private.current_role() = 'center_admin' and private.current_establishment_id() = eid)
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

revoke all on function public.next_receipt_number(uuid) from public, anon;
grant execute on function public.next_receipt_number(uuid) to authenticated;

-- Policies. auth.uid() is wrapped so the planner evaluates it once.
-- Write policies are insert/update/delete only, so they no longer overlap SELECT.

drop policy if exists establishments_select on public.establishments;
drop policy if exists establishments_insert on public.establishments;
drop policy if exists establishments_update on public.establishments;
drop policy if exists establishments_delete on public.establishments;
create policy establishments_select on public.establishments
for select to authenticated
using (private.is_super_admin() or id = private.current_establishment_id());
create policy establishments_insert on public.establishments
for insert to authenticated
with check (private.is_super_admin());
create policy establishments_update on public.establishments
for update to authenticated
using (private.is_super_admin() or (private.current_role() = 'center_admin' and id = private.current_establishment_id()))
with check (private.is_super_admin() or (private.current_role() = 'center_admin' and id = private.current_establishment_id()));
create policy establishments_delete on public.establishments
for delete to authenticated
using (private.is_super_admin());

drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_insert on public.profiles;
drop policy if exists profiles_update on public.profiles;
drop policy if exists profiles_delete on public.profiles;
create policy profiles_select on public.profiles
for select to authenticated
using (
  id = (select auth.uid())
  or private.is_super_admin()
  or establishment_id = private.current_establishment_id()
);
create policy profiles_insert on public.profiles
for insert to authenticated
with check (
  private.is_super_admin()
  or (
    private.current_role() = 'center_admin'
    and establishment_id = private.current_establishment_id()
    and role = 'teacher'
  )
);
create policy profiles_update on public.profiles
for update to authenticated
using (
  private.is_super_admin()
  or id = (select auth.uid())
  or (
    private.current_role() = 'center_admin'
    and establishment_id = private.current_establishment_id()
  )
)
with check (
  private.is_super_admin()
  or id = (select auth.uid())
  or (
    private.current_role() = 'center_admin'
    and establishment_id = private.current_establishment_id()
    and role::text <> 'super_admin'
  )
);
create policy profiles_delete on public.profiles
for delete to authenticated
using (
  private.is_super_admin()
  or (
    private.current_role() = 'center_admin'
    and establishment_id = private.current_establishment_id()
    and role = 'teacher'
    and id <> (select auth.uid())
  )
);

drop policy if exists guardians_select on public.guardians;
drop policy if exists guardians_write on public.guardians;
drop policy if exists guardians_insert on public.guardians;
drop policy if exists guardians_update on public.guardians;
drop policy if exists guardians_delete on public.guardians;
create policy guardians_select on public.guardians
for select to authenticated
using (
  private.is_super_admin()
  or (
    establishment_id = private.current_establishment_id()
    and (
      private.current_role() = 'center_admin'
      or exists (
        select 1 from public.learners l
        where l.guardian_id = guardians.id
          and private.can_view_learner(l.id)
      )
    )
  )
);
create policy guardians_insert on public.guardians
for insert to authenticated
with check (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);
create policy guardians_update on public.guardians
for update to authenticated
using (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
)
with check (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);
create policy guardians_delete on public.guardians
for delete to authenticated
using (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);

drop policy if exists learners_select on public.learners;
drop policy if exists learners_write on public.learners;
drop policy if exists learners_insert on public.learners;
drop policy if exists learners_update on public.learners;
drop policy if exists learners_delete on public.learners;
create policy learners_select on public.learners
for select to authenticated
using (private.can_view_learner(id));
create policy learners_insert on public.learners
for insert to authenticated
with check (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);
create policy learners_update on public.learners
for update to authenticated
using (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
)
with check (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);
create policy learners_delete on public.learners
for delete to authenticated
using (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);

drop policy if exists groups_select on public.groups;
drop policy if exists groups_write on public.groups;
drop policy if exists groups_insert on public.groups;
drop policy if exists groups_update on public.groups;
drop policy if exists groups_delete on public.groups;
create policy groups_select on public.groups
for select to authenticated
using (
  private.is_super_admin()
  or (
    establishment_id = private.current_establishment_id()
    and (
      private.current_role() = 'center_admin'
      or teacher_id = (select auth.uid())
    )
  )
);
create policy groups_insert on public.groups
for insert to authenticated
with check (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);
create policy groups_update on public.groups
for update to authenticated
using (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
)
with check (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);
create policy groups_delete on public.groups
for delete to authenticated
using (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);

drop policy if exists slots_select on public.group_slots;
drop policy if exists slots_write on public.group_slots;
drop policy if exists slots_insert on public.group_slots;
drop policy if exists slots_update on public.group_slots;
drop policy if exists slots_delete on public.group_slots;
create policy slots_select on public.group_slots
for select to authenticated
using (exists (select 1 from public.groups g where g.id = group_slots.group_id));
create policy slots_insert on public.group_slots
for insert to authenticated
with check (private.in_establishment(establishment_id) and private.current_role() in ('center_admin', 'super_admin'));
create policy slots_update on public.group_slots
for update to authenticated
using (private.in_establishment(establishment_id) and private.current_role() in ('center_admin', 'super_admin'))
with check (private.in_establishment(establishment_id) and private.current_role() in ('center_admin', 'super_admin'));
create policy slots_delete on public.group_slots
for delete to authenticated
using (private.in_establishment(establishment_id) and private.current_role() in ('center_admin', 'super_admin'));

drop policy if exists members_select on public.group_members;
drop policy if exists members_write on public.group_members;
drop policy if exists members_insert on public.group_members;
drop policy if exists members_update on public.group_members;
drop policy if exists members_delete on public.group_members;
create policy members_select on public.group_members
for select to authenticated
using (exists (select 1 from public.groups g where g.id = group_members.group_id));
create policy members_insert on public.group_members
for insert to authenticated
with check (private.in_establishment(establishment_id) and private.current_role() in ('center_admin', 'super_admin'));
create policy members_update on public.group_members
for update to authenticated
using (private.in_establishment(establishment_id) and private.current_role() in ('center_admin', 'super_admin'))
with check (private.in_establishment(establishment_id) and private.current_role() in ('center_admin', 'super_admin'));
create policy members_delete on public.group_members
for delete to authenticated
using (private.in_establishment(establishment_id) and private.current_role() in ('center_admin', 'super_admin'));

drop policy if exists sessions_select on public.class_sessions;
drop policy if exists sessions_write on public.class_sessions;
drop policy if exists sessions_insert on public.class_sessions;
drop policy if exists sessions_update on public.class_sessions;
drop policy if exists sessions_delete on public.class_sessions;
create policy sessions_select on public.class_sessions
for select to authenticated
using (
  private.is_super_admin()
  or (
    establishment_id = private.current_establishment_id()
    and private.teaches_group(group_id)
  )
);
create policy sessions_insert on public.class_sessions
for insert to authenticated
with check (private.in_establishment(establishment_id) and private.teaches_group(group_id));
create policy sessions_update on public.class_sessions
for update to authenticated
using (private.in_establishment(establishment_id) and private.teaches_group(group_id))
with check (private.in_establishment(establishment_id) and private.teaches_group(group_id));
create policy sessions_delete on public.class_sessions
for delete to authenticated
using (private.in_establishment(establishment_id) and private.teaches_group(group_id));

drop policy if exists attendance_select on public.attendance_marks;
drop policy if exists attendance_write on public.attendance_marks;
drop policy if exists attendance_insert on public.attendance_marks;
drop policy if exists attendance_update on public.attendance_marks;
drop policy if exists attendance_delete on public.attendance_marks;
create policy attendance_select on public.attendance_marks
for select to authenticated
using (
  exists (
    select 1 from public.class_sessions s
    where s.id = attendance_marks.session_id
  )
);
create policy attendance_insert on public.attendance_marks
for insert to authenticated
with check (
  private.in_establishment(establishment_id)
  and exists (
    select 1 from public.class_sessions s
    where s.id = session_id and private.teaches_group(s.group_id)
  )
);
create policy attendance_update on public.attendance_marks
for update to authenticated
using (
  private.in_establishment(establishment_id)
  and exists (
    select 1 from public.class_sessions s
    where s.id = session_id and private.teaches_group(s.group_id)
  )
)
with check (
  private.in_establishment(establishment_id)
  and exists (
    select 1 from public.class_sessions s
    where s.id = session_id and private.teaches_group(s.group_id)
  )
);
create policy attendance_delete on public.attendance_marks
for delete to authenticated
using (
  private.in_establishment(establishment_id)
  and exists (
    select 1 from public.class_sessions s
    where s.id = session_id and private.teaches_group(s.group_id)
  )
);

drop policy if exists memo_select on public.quran_memorization_logs;
drop policy if exists memo_insert on public.quran_memorization_logs;
drop policy if exists memo_update on public.quran_memorization_logs;
drop policy if exists memo_delete on public.quran_memorization_logs;
create policy memo_select on public.quran_memorization_logs
for select to authenticated
using (private.can_view_learner(learner_id));
create policy memo_insert on public.quran_memorization_logs
for insert to authenticated
with check (
  private.in_establishment(establishment_id)
  and private.can_view_learner(learner_id)
  and private.current_role() in ('teacher', 'center_admin', 'super_admin')
);
create policy memo_update on public.quran_memorization_logs
for update to authenticated
using (
  private.is_super_admin()
  or (
    private.current_role() = 'center_admin'
    and establishment_id = private.current_establishment_id()
  )
  or (
    private.current_role() = 'teacher'
    and teacher_id = (select auth.uid())
    and private.can_view_learner(learner_id)
  )
)
with check (
  private.in_establishment(establishment_id)
  and private.can_view_learner(learner_id)
);
create policy memo_delete on public.quran_memorization_logs
for delete to authenticated
using (
  private.is_super_admin()
  or (
    private.current_role() = 'center_admin'
    and establishment_id = private.current_establishment_id()
  )
  or (
    private.current_role() = 'teacher'
    and teacher_id = (select auth.uid())
  )
);

drop policy if exists payments_all on public.payments;
create policy payments_all on public.payments
for all to authenticated
using (
  private.is_super_admin()
  or (private.current_role() = 'center_admin' and establishment_id = private.current_establishment_id())
)
with check (
  private.is_super_admin()
  or (private.current_role() = 'center_admin' and establishment_id = private.current_establishment_id())
);

drop policy if exists allocations_all on public.payment_allocations;
create policy allocations_all on public.payment_allocations
for all to authenticated
using (
  private.is_super_admin()
  or (private.current_role() = 'center_admin' and establishment_id = private.current_establishment_id())
)
with check (
  private.is_super_admin()
  or (private.current_role() = 'center_admin' and establishment_id = private.current_establishment_id())
);

drop policy if exists counters_admin on public.receipt_counters;
create policy counters_admin on public.receipt_counters
for select to authenticated
using (
  private.is_super_admin()
  or (private.current_role() = 'center_admin' and establishment_id = private.current_establishment_id())
);

drop policy if exists audit_read on public.audit_log;
create policy audit_read on public.audit_log
for select to authenticated
using (
  private.is_super_admin()
  or (private.current_role() = 'center_admin' and establishment_id = private.current_establishment_id())
);

drop policy if exists schema_meta_select on public.schema_meta;
create policy schema_meta_select on public.schema_meta
for select to authenticated
using (private.is_super_admin());

drop policy if exists platform_settings_update on public.platform_settings;
create policy platform_settings_update on public.platform_settings
for update to authenticated
using (private.is_super_admin())
with check (private.is_super_admin());

drop function if exists public.can_view_learner(uuid);
drop function if exists public.teaches_group(uuid);
drop function if exists public.in_establishment(uuid);
drop function if exists public.is_super_admin();
drop function if exists public.current_establishment_id();
drop function if exists public.current_role();

-- Triggers stay on the tables. They must not be callable through the API.
revoke all on function public.touch_updated_at() from public, anon, authenticated;
revoke all on function public.protect_profile() from public, anon, authenticated;
revoke all on function public.sync_group_child() from public, anon, authenticated;
revoke all on function public.validate_group_teacher() from public, anon, authenticated;
revoke all on function public.sync_session() from public, anon, authenticated;
revoke all on function public.sync_attendance() from public, anon, authenticated;
revoke all on function public.sync_memo() from public, anon, authenticated;
revoke all on function public.sync_allocation() from public, anon, authenticated;
revoke all on function public.audit_sensitive() from public, anon, authenticated;

create index if not exists guardians_establishment_idx on public.guardians (establishment_id);
create index if not exists groups_establishment_idx on public.groups (establishment_id);
create index if not exists groups_teacher_idx on public.groups (teacher_id);
create index if not exists group_slots_establishment_idx on public.group_slots (establishment_id);
create index if not exists group_slots_group_idx on public.group_slots (group_id);
create index if not exists group_members_establishment_idx on public.group_members (establishment_id);
create index if not exists sessions_establishment_idx on public.class_sessions (establishment_id);
create index if not exists sessions_teacher_idx on public.class_sessions (teacher_id);
create index if not exists attendance_establishment_idx on public.attendance_marks (establishment_id);
create index if not exists attendance_learner_idx on public.attendance_marks (learner_id);
create index if not exists quran_hizbs_start_surah_idx on public.quran_hizbs (start_surah);
create index if not exists quran_hizbs_end_surah_idx on public.quran_hizbs (end_surah);
create index if not exists memo_establishment_idx on public.quran_memorization_logs (establishment_id);
create index if not exists memo_session_idx on public.quran_memorization_logs (session_id);
create index if not exists memo_teacher_idx on public.quran_memorization_logs (teacher_id);
create index if not exists payments_guardian_idx on public.payments (guardian_id);
create index if not exists payments_learner_idx on public.payments (learner_id);
create index if not exists payments_recorded_by_idx on public.payments (recorded_by);
create index if not exists allocations_establishment_idx on public.payment_allocations (establishment_id);
create index if not exists allocations_payment_idx on public.payment_allocations (payment_id);
create index if not exists audit_actor_idx on public.audit_log (actor_id);

insert into public.schema_meta (version) values ('20261020210000')
on conflict (version) do nothing;
