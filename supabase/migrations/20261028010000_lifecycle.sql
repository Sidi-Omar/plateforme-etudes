-- Lifecycle: archive, cancel, or restore instead of deleting history.
-- Do not edit migrations already applied on the hosted project. Nothing here is applied remotely.

alter table public.establishments
  add column phone text,
  add column email text,
  add column active boolean not null default true,
  add column archived_reason text,
  add column archived_by uuid references public.profiles (id) on delete set null,
  add column archived_at timestamptz;

alter table public.establishments
  add constraint establishments_archive check (
    (active and archived_reason is null and archived_at is null)
    or (
      not active
      and archived_reason is not null
      and length(btrim(archived_reason)) > 0
      and archived_at is not null
    )
  );

alter table public.profiles
  add column status_reason text,
  add column status_by uuid references public.profiles (id) on delete set null,
  add column status_at timestamptz;

alter table public.guardians
  add column active boolean not null default true,
  add column archived_reason text,
  add column archived_by uuid references public.profiles (id) on delete set null,
  add column archived_at timestamptz;

alter table public.guardians
  add constraint guardians_archive check (
    (active and archived_reason is null and archived_at is null)
    or (
      not active
      and archived_reason is not null
      and length(btrim(archived_reason)) > 0
      and archived_at is not null
    )
  );

alter table public.groups
  add column archived_reason text,
  add column archived_by uuid references public.profiles (id) on delete set null,
  add column archived_at timestamptz;

alter table public.learners
  add column status_reason text,
  add column status_by uuid references public.profiles (id) on delete set null,
  add column status_at timestamptz;

alter table public.payments
  add column cancelled_at timestamptz,
  add column cancelled_by uuid references public.profiles (id) on delete set null,
  add column cancel_reason text;

alter table public.payments
  add constraint payments_cancel check (
    (cancelled_at is null and cancel_reason is null)
    or (cancelled_at is not null and cancel_reason is not null and length(btrim(cancel_reason)) > 0)
  );

alter table public.class_sessions
  add column cancelled_at timestamptz,
  add column cancelled_by uuid references public.profiles (id) on delete set null,
  add column cancel_reason text;

alter table public.class_sessions
  add constraint sessions_cancel check (
    (cancelled_at is null and cancel_reason is null)
    or (cancelled_at is not null and cancel_reason is not null and length(btrim(cancel_reason)) > 0)
  );

alter table public.quran_evaluations
  add column cancelled_at timestamptz,
  add column cancelled_by uuid references public.profiles (id) on delete set null,
  add column cancel_reason text;

alter table public.quran_evaluations
  add constraint evaluations_cancel check (
    (cancelled_at is null and cancel_reason is null)
    or (cancelled_at is not null and cancel_reason is not null and length(btrim(cancel_reason)) > 0)
  );

alter table public.quran_evaluations drop constraint evaluations_home_status;
alter table public.quran_evaluations
  add constraint evaluations_home_status check (
    (declared_at_home = false and home_status is null)
    or (declared_at_home = true and home_status in ('pending', 'confirmed', 'corrected', 'rejected'))
  );

alter table public.evaluation_grades
  add column active boolean not null default true;

alter table public.level_tiers
  add column active boolean not null default true;

create table public.evaluation_kind_settings (
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  code text not null references public.evaluation_kinds (code),
  label_fr text,
  label_ar text,
  active boolean not null default true,
  primary key (establishment_id, code)
);

comment on table public.evaluation_kind_settings is
  'Per-center label and visibility for a recitation kind. Missing row means the shared label, visible.';

-- A closed center disappears from every role check. The super-admin has no establishment.
create or replace function private.current_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select p.role::text
  from public.profiles p
  left join public.establishments e on e.id = p.establishment_id
  where p.id = (select auth.uid())
    and p.active
    and (p.establishment_id is null or e.active)
$$;

create or replace function private.current_establishment_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select p.establishment_id
  from public.profiles p
  left join public.establishments e on e.id = p.establishment_id
  where p.id = (select auth.uid())
    and p.active
    and (p.establishment_id is null or e.active)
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
    join public.establishments e on e.id = g.establishment_id and e.active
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
    join public.establishments e on e.id = l.establishment_id and e.active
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
              and gm.left_on is null
              and g.teacher_id = p.id
          )
        )
        or (
          p.role = 'guardian'
          and exists (
            select 1
            from public.guardians g
            where g.id = l.guardian_id
              and g.profile_id = p.id
              and g.establishment_id = l.establishment_id
          )
        )
        or (
          p.role = 'learner'
          and l.kind = 'adult'
          and l.profile_id = p.id
        )
      )
  )
$$;

create or replace function private.portal_sees_payment(learner uuid, guardian uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select private.current_role() in ('guardian', 'learner')
    and (
      (learner is not null and private.can_view_learner(learner))
      or exists (
        select 1
        from public.guardians g
        join public.establishments e on e.id = g.establishment_id and e.active
        where guardian is not null
          and g.id = guardian
          and g.profile_id = (select auth.uid())
      )
    )
$$;

create or replace function private.portal_login_email(profile_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select u.email
  from auth.users u
  join public.profiles p on p.id = u.id
  where profile_id is not null
    and u.id = profile_id
    and (
      private.is_super_admin()
      or (
        private.current_role() = 'center_admin'
        and p.establishment_id is not distinct from private.current_establishment_id()
      )
    )
$$;

-- A director cannot close their own account, and a center keeps one active director.
create or replace function public.protect_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.role = 'center_admin' and old.active and new.active is not true then
    if old.id = (select auth.uid()) then
      raise exception 'self_deactivate';
    end if;
    if not exists (
      select 1
      from public.profiles
      where establishment_id = old.establishment_id
        and role = 'center_admin'
        and active
        and id <> old.id
    ) then
      raise exception 'last_admin';
    end if;
  end if;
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

revoke all on function public.protect_profile() from public, anon, authenticated;

create or replace function public.guard_establishment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  claims text := nullif(current_setting('request.jwt.claims', true), '');
begin
  if tg_op <> 'UPDATE' then
    return new;
  end if;
  if not new.active and old.active then
    if claims is not null and nullif(btrim(coalesce(new.archived_reason, '')), '') is null then
      raise exception 'reason_required';
    end if;
    new.archived_at := coalesce(new.archived_at, now());
    new.archived_by := coalesce(new.archived_by, auth.uid());
  elsif new.active and not old.active then
    new.archived_reason := null;
    new.archived_by := null;
    new.archived_at := null;
  end if;
  if private.is_super_admin() or claims is null then
    return new;
  end if;
  if new.name is distinct from old.name
     or new.name_ar is distinct from old.name_ar
     or new.city is distinct from old.city
     or new.country is distinct from old.country
     or new.timezone is distinct from old.timezone
     or new.default_locale is distinct from old.default_locale
     or new.currency is distinct from old.currency
     or new.phone is distinct from old.phone
     or new.email is distinct from old.email
     or new.active is distinct from old.active
     or new.archived_reason is distinct from old.archived_reason then
    raise exception 'forbidden';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_establishment() from public, anon, authenticated;

drop trigger if exists establishments_guard on public.establishments;
create trigger establishments_guard
before update on public.establishments
for each row execute function public.guard_establishment();

create or replace function public.guard_group_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  claims text := nullif(current_setting('request.jwt.claims', true), '');
begin
  if tg_op = 'DELETE' then
    if claims is not null and exists (select 1 from public.class_sessions s where s.group_id = old.id) then
      raise exception 'has_history';
    end if;
    return old;
  end if;
  if old.active and new.active is not true then
    if claims is not null and nullif(btrim(coalesce(new.archived_reason, '')), '') is null then
      raise exception 'reason_required';
    end if;
    new.archived_at := coalesce(new.archived_at, now());
    new.archived_by := coalesce(new.archived_by, auth.uid());
  elsif new.active and not old.active then
    new.archived_reason := null;
    new.archived_by := null;
    new.archived_at := null;
  end if;
  return new;
end;
$$;

revoke all on function public.guard_group_lifecycle() from public, anon, authenticated;

drop trigger if exists groups_lifecycle on public.groups;
create trigger groups_lifecycle
before update or delete on public.groups
for each row execute function public.guard_group_lifecycle();

create or replace function public.guard_learner_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  claims text := nullif(current_setting('request.jwt.claims', true), '');
begin
  if tg_op = 'DELETE' then
    if claims is not null and (
      exists (select 1 from public.quran_evaluations e where e.learner_id = old.id)
      or exists (select 1 from public.attendance_marks a where a.learner_id = old.id)
      or exists (select 1 from public.payments p where p.learner_id = old.id)
      or exists (select 1 from public.payment_allocations a where a.learner_id = old.id)
      or exists (select 1 from public.quran_memorization_logs m where m.learner_id = old.id)
    ) then
      raise exception 'has_history';
    end if;
    if claims is not null and old.profile_id is not null then
      update public.profiles
      set active = false,
          status_reason = coalesce(status_reason, 'learner_removed'),
          status_by = auth.uid(),
          status_at = now()
      where id = old.profile_id and active;
    end if;
    return old;
  end if;
  if new.status = 'withdrawn' and old.status is distinct from 'withdrawn' then
    if nullif(btrim(coalesce(new.status_reason, '')), '') is null then
      new.status_reason := nullif(btrim(coalesce(new.notes, '')), '');
    end if;
    if claims is not null and new.status_reason is null then
      raise exception 'reason_required';
    end if;
    new.status_by := coalesce(new.status_by, auth.uid());
    new.status_at := coalesce(new.status_at, now());
    if claims is not null and new.profile_id is not null then
      update public.profiles
      set active = false,
          status_reason = coalesce(new.status_reason, 'withdrawn'),
          status_by = auth.uid(),
          status_at = now()
      where id = new.profile_id and active;
    end if;
  elsif new.status is distinct from 'withdrawn' and old.status = 'withdrawn' then
    new.status_reason := null;
    new.status_by := auth.uid();
    new.status_at := now();
  end if;
  return new;
end;
$$;

revoke all on function public.guard_learner_lifecycle() from public, anon, authenticated;

drop trigger if exists learners_lifecycle on public.learners;
create trigger learners_lifecycle
before update or delete on public.learners
for each row execute function public.guard_learner_lifecycle();

create or replace function public.guard_guardian_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  claims text := nullif(current_setting('request.jwt.claims', true), '');
begin
  if tg_op = 'DELETE' then
    if claims is not null and (
      exists (select 1 from public.learners l where l.guardian_id = old.id)
      or exists (select 1 from public.payments p where p.guardian_id = old.id)
      or exists (select 1 from public.payment_allocations a where a.guardian_id = old.id)
    ) then
      raise exception 'has_history';
    end if;
    if claims is not null and old.profile_id is not null then
      update public.profiles
      set active = false,
          status_reason = coalesce(status_reason, 'guardian_removed'),
          status_by = auth.uid(),
          status_at = now()
      where id = old.profile_id and active;
    end if;
    return old;
  end if;
  if old.active and new.active is not true then
    if claims is not null and nullif(btrim(coalesce(new.archived_reason, '')), '') is null then
      raise exception 'reason_required';
    end if;
    new.archived_at := coalesce(new.archived_at, now());
    new.archived_by := coalesce(new.archived_by, auth.uid());
    if claims is not null and new.profile_id is not null then
      update public.profiles
      set active = false,
          status_reason = coalesce(new.archived_reason, 'guardian_archived'),
          status_by = auth.uid(),
          status_at = now()
      where id = new.profile_id and active;
    end if;
  elsif new.active and not old.active then
    new.archived_reason := null;
    new.archived_by := null;
    new.archived_at := null;
  end if;
  return new;
end;
$$;

revoke all on function public.guard_guardian_lifecycle() from public, anon, authenticated;

drop trigger if exists guardians_lifecycle on public.guardians;
create trigger guardians_lifecycle
before update or delete on public.guardians
for each row execute function public.guard_guardian_lifecycle();

create or replace function public.guard_payment_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.cancelled_at is not null and old.cancelled_at is null then
    if nullif(btrim(coalesce(new.cancel_reason, '')), '') is null then
      raise exception 'reason_required';
    end if;
    new.cancelled_by := coalesce(new.cancelled_by, auth.uid());
    new.cancelled_at := coalesce(new.cancelled_at, now());
  elsif new.cancelled_at is null and old.cancelled_at is not null then
    new.cancel_reason := null;
    new.cancelled_by := null;
  end if;
  return new;
end;
$$;

revoke all on function public.guard_payment_lifecycle() from public, anon, authenticated;

drop trigger if exists payments_lifecycle on public.payments;
create trigger payments_lifecycle
before update on public.payments
for each row execute function public.guard_payment_lifecycle();

create or replace function public.guard_session_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  claims text := nullif(current_setting('request.jwt.claims', true), '');
begin
  if tg_op = 'DELETE' then
    if claims is not null and (
      exists (select 1 from public.attendance_marks a where a.session_id = old.id)
      or exists (select 1 from public.quran_evaluations e where e.session_id = old.id)
    ) then
      raise exception 'has_history';
    end if;
    return old;
  end if;
  if new.cancelled_at is not null and old.cancelled_at is null then
    if nullif(btrim(coalesce(new.cancel_reason, '')), '') is null then
      raise exception 'reason_required';
    end if;
    new.cancelled_by := coalesce(new.cancelled_by, auth.uid());
  elsif new.cancelled_at is null and old.cancelled_at is not null then
    new.cancel_reason := null;
    new.cancelled_by := null;
  end if;
  return new;
end;
$$;

revoke all on function public.guard_session_lifecycle() from public, anon, authenticated;

drop trigger if exists sessions_lifecycle on public.class_sessions;
create trigger sessions_lifecycle
before update or delete on public.class_sessions
for each row execute function public.guard_session_lifecycle();

create or replace function public.guard_evaluation_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  claims text := nullif(current_setting('request.jwt.claims', true), '');
begin
  if tg_op = 'DELETE' then
    if claims is not null and (old.kind = 'exam' or old.session_id is null) then
      raise exception 'no_delete';
    end if;
    return old;
  end if;
  if new.cancelled_at is distinct from old.cancelled_at or new.cancel_reason is distinct from old.cancel_reason then
    if claims is not null and private.current_role() not in ('center_admin', 'super_admin') then
      raise exception 'forbidden';
    end if;
    if new.cancelled_at is not null and nullif(btrim(coalesce(new.cancel_reason, '')), '') is null then
      raise exception 'reason_required';
    end if;
    if new.cancelled_at is not null and old.cancelled_at is null then
      new.cancelled_by := coalesce(new.cancelled_by, auth.uid());
    end if;
    if new.cancelled_at is null then
      new.cancel_reason := null;
      new.cancelled_by := null;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.guard_evaluation_lifecycle() from public, anon, authenticated;

drop trigger if exists evaluations_lifecycle on public.quran_evaluations;
create trigger evaluations_lifecycle
before update or delete on public.quran_evaluations
for each row execute function public.guard_evaluation_lifecycle();

-- Home review may also be rejected. The guard still runs before this one alphabetically? 
-- evaluations_lifecycle vs evaluations_sync vs home_review_guard.
-- home_review_guard allows the teacher to set rejected and blocks other column changes.
create or replace function public.guard_home_review()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if private.current_role() is distinct from 'teacher' or old.declared_at_home is not true then
    return new;
  end if;
  if old.home_status is distinct from 'pending'
     or new.home_status not in ('confirmed', 'corrected', 'rejected')
     or new.declared_at_home is distinct from true
     or new.learner_id is distinct from old.learner_id
     or new.establishment_id is distinct from old.establishment_id
     or new.session_id is distinct from old.session_id
     or new.evaluated_on is distinct from old.evaluated_on
     or new.kind is distinct from old.kind
     or new.portion_mode is distinct from old.portion_mode
     or new.unit_denominator is distinct from old.unit_denominator
     or new.unit_start is distinct from old.unit_start
     or new.unit_end is distinct from old.unit_end
     or new.comment is distinct from old.comment
     or new.level_tier_id is distinct from old.level_tier_id
     or new.cancelled_at is distinct from old.cancelled_at
     or new.cancel_reason is distinct from old.cancel_reason
     or (new.teacher_id is distinct from old.teacher_id and new.teacher_id is distinct from auth.uid()) then
    raise exception 'home_review_locked';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_home_review() from public, anon, authenticated;

drop policy if exists evaluations_update on public.quran_evaluations;
create policy evaluations_update on public.quran_evaluations
for update to authenticated
using (
  private.can_view_learner(learner_id)
  and (
    private.is_super_admin()
    or (
      private.current_role() = 'center_admin'
      and establishment_id = private.current_establishment_id()
    )
    or (
      private.current_role() = 'teacher'
      and teacher_id = (select auth.uid())
      and session_id is not null
      and exists (
        select 1 from public.class_sessions s
        where s.id = session_id
          and private.teaches_group(s.group_id)
      )
    )
    or (
      private.current_role() = 'teacher'
      and teacher_id = (select auth.uid())
      and kind = 'exam'
      and session_id is null
    )
    or (
      declared_at_home
      and home_status = 'pending'
      and private.current_role() = 'teacher'
      and private.can_view_learner(learner_id)
    )
  )
)
with check (
  private.can_view_learner(learner_id)
  and (
    private.current_role() in ('center_admin', 'super_admin')
    or (
      private.current_role() = 'teacher'
      and teacher_id = (select auth.uid())
      and session_id is not null
      and exists (
        select 1 from public.class_sessions s
        where s.id = session_id
          and private.teaches_group(s.group_id)
      )
    )
    or (
      private.current_role() = 'teacher'
      and teacher_id = (select auth.uid())
      and kind = 'exam'
      and session_id is null
      and cancelled_at is null
    )
    or (
      declared_at_home
      and home_status in ('confirmed', 'corrected', 'rejected')
      and private.current_role() = 'teacher'
      and private.can_view_learner(learner_id)
    )
  )
);

drop policy if exists evaluations_delete on public.quran_evaluations;
create policy evaluations_delete on public.quran_evaluations
for delete to authenticated
using (
  session_id is not null
  and kind <> 'exam'
  and private.can_view_learner(learner_id)
  and (
    private.is_super_admin()
    or (
      private.current_role() = 'center_admin'
      and establishment_id = private.current_establishment_id()
    )
    or (
      private.current_role() = 'teacher'
      and teacher_id = (select auth.uid())
      and exists (
        select 1 from public.class_sessions s
        where s.id = session_id
          and private.teaches_group(s.group_id)
      )
    )
  )
);

drop policy if exists payments_delete on public.payments;
revoke delete on table public.payments from public, anon, authenticated;

drop policy if exists profiles_delete on public.profiles;
revoke delete on table public.profiles from public, anon, authenticated;

drop policy if exists establishments_delete on public.establishments;
revoke delete on table public.establishments from public, anon, authenticated;

alter table public.evaluation_kind_settings enable row level security;
alter table public.evaluation_kind_settings force row level security;

create policy kind_settings_select on public.evaluation_kind_settings
for select to authenticated
using (
  private.is_super_admin()
  or establishment_id = private.current_establishment_id()
);

create policy kind_settings_insert on public.evaluation_kind_settings
for insert to authenticated
with check (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);

create policy kind_settings_update on public.evaluation_kind_settings
for update to authenticated
using (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
)
with check (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);

create policy kind_settings_delete on public.evaluation_kind_settings
for delete to authenticated
using (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);

revoke all on table public.evaluation_kind_settings from public, anon, authenticated;
grant select, insert, update, delete on table public.evaluation_kind_settings to authenticated;

drop trigger if exists establishments_audit on public.establishments;
create trigger establishments_audit
after insert or update or delete on public.establishments
for each row execute function public.audit_sensitive('establishment');

drop trigger if exists groups_audit on public.groups;
create trigger groups_audit
after insert or update or delete on public.groups
for each row execute function public.audit_sensitive('group');

drop trigger if exists sessions_audit on public.class_sessions;
create trigger sessions_audit
after insert or update or delete on public.class_sessions
for each row execute function public.audit_sensitive('session');

drop trigger if exists evaluations_audit on public.quran_evaluations;
create trigger evaluations_audit
after insert or update or delete on public.quran_evaluations
for each row execute function public.audit_sensitive('evaluation');

drop trigger if exists grades_audit on public.evaluation_grades;
create trigger grades_audit
after insert or update or delete on public.evaluation_grades
for each row execute function public.audit_sensitive('grade');

drop trigger if exists tiers_audit on public.level_tiers;
create trigger tiers_audit
after insert or update or delete on public.level_tiers
for each row execute function public.audit_sensitive('level_tier');

drop trigger if exists kind_settings_audit on public.evaluation_kind_settings;
create trigger kind_settings_audit
after insert or update or delete on public.evaluation_kind_settings
for each row execute function public.audit_sensitive('evaluation_kind');

insert into public.schema_meta (version) values ('20261028010000')
on conflict (version) do nothing;
