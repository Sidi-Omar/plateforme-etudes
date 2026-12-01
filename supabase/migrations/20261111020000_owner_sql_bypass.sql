-- 1.0.13c: owner bypass for the Supabase SQL editor (and service_role). Replayable.
--
-- Why: the Supabase SQL editor runs as the database owner with NO JWT (request.jwt.claims empty,
-- auth.uid() null). Several business guards (protect_profile "forbidden"/"last_admin",
-- enforce_learner_consent, reason_required, has_history, invalid_teacher, gender_mismatch, ...)
-- still raised in that session, so the owner could not edit his own data.
--
-- Rule (private.owner_bypass()): a session without JWT claims, or with role service_role, skips
-- every business exception of the guard triggers below. Signed-in application users
-- (role authenticated, JWT present) are unchanged: RLS, role checks and every guard still apply.
--
-- How: protect_profile and guard_profile_membership (pure guards, no side effects) return at the
-- very start. In the other guards each "raise exception" is wrapped in
-- "if not private.owner_bypass() then ... end if": the automatic fill-ins they also do
-- (establishment_id copied from the parent row, archived_at/by, cancelled_by, teacher_id,
-- profile deactivation cascade) keep working, so rows written from the SQL editor stay coherent.
-- Technical triggers (audit_sensitive, touch_updated_at, sync_payment_recorder,
-- assign_receipt_number, seed_pedagogy_for_center, ensure_center_bucket) are untouched.
-- CHECK constraints, NOT NULL, foreign keys and unique keys are NOT removed (see report).

create schema if not exists private;

create or replace function private.owner_bypass()
returns boolean
language sql
stable
set search_path = ''
as $$
  select nullif(current_setting('request.jwt.claims', true), '') is null
    or coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'service_role';
$$;

revoke all on function private.owner_bypass() from public;
grant execute on function private.owner_bypass() to anon, authenticated, service_role;

-- protect_profile: full bypass for the owner
CREATE OR REPLACE FUNCTION public.protect_profile()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if private.owner_bypass() then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;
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
$function$;

-- guard_profile_membership: full bypass for the owner
CREATE OR REPLACE FUNCTION public.guard_profile_membership()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  claims text := nullif(current_setting('request.jwt.claims', true), '');
begin
  if private.owner_bypass() then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;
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
    if private.is_super_admin() and new.role::text in ('center_admin', 'teacher', 'guardian', 'learner') then
      return new;
    end if;
    if private.current_role() = 'center_admin'
       and new.role::text in ('teacher', 'guardian', 'learner')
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
     and old.role::text in ('teacher', 'guardian', 'learner')
     and old.establishment_id = private.current_establishment_id() then
    return old;
  end if;
  raise exception 'forbidden';
end;
$function$;

-- sync_group_child: 4 exception(s) skipped for the owner
CREATE OR REPLACE FUNCTION public.sync_group_child()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  learner_est uuid;
  restriction public.group_gender;
  learner_gender public.gender;
begin
  select establishment_id into new.establishment_id from public.groups where id = new.group_id;
  if new.establishment_id is null then
    if not private.owner_bypass() then raise exception 'group not found'; end if;
  end if;
  if tg_table_name = 'group_members' then
    select establishment_id, gender into learner_est, learner_gender
    from public.learners where id = new.learner_id;
    if learner_est is distinct from new.establishment_id then
      if not private.owner_bypass() then raise exception 'learner establishment mismatch'; end if;
    end if;
    select gender_restriction into restriction from public.groups where id = new.group_id;
    if restriction = 'male' and learner_gender <> 'male' then
      if not private.owner_bypass() then raise exception 'gender_mismatch'; end if;
    end if;
    if restriction = 'female' and learner_gender <> 'female' then
      if not private.owner_bypass() then raise exception 'gender_mismatch'; end if;
    end if;
  end if;
  return new;
end;
$function$;

-- sync_allocation: 1 exception(s) skipped for the owner
CREATE OR REPLACE FUNCTION public.sync_allocation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  select establishment_id into new.establishment_id from public.payments where id = new.payment_id;
  if new.establishment_id is null then
    if not private.owner_bypass() then raise exception 'payment not found'; end if;
  end if;
  return new;
end;
$function$;

-- sync_session: 1 exception(s) skipped for the owner
CREATE OR REPLACE FUNCTION public.sync_session()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  select establishment_id into new.establishment_id from public.groups where id = new.group_id;
  if new.establishment_id is null then
    if not private.owner_bypass() then raise exception 'group not found'; end if;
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
$function$;

-- validate_group_teacher: 1 exception(s) skipped for the owner
CREATE OR REPLACE FUNCTION public.validate_group_teacher()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.teacher_id is null then
    return new;
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = new.teacher_id
      and p.establishment_id = new.establishment_id
      and p.role = 'teacher'
      and p.active
  ) then
    if not private.owner_bypass() then raise exception 'invalid_teacher'; end if;
  end if;
  return new;
end;
$function$;

-- enforce_allocation_total: 1 exception(s) skipped for the owner
CREATE OR REPLACE FUNCTION public.enforce_allocation_total()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  pid uuid;
  total numeric;
  cap numeric;
begin
  if tg_table_name = 'payments' then
    pid := coalesce(new.id, old.id);
  else
    pid := coalesce(new.payment_id, old.payment_id);
  end if;
  select amount_mad into cap from public.payments where id = pid;
  if cap is null then
    return null;
  end if;
  select coalesce(sum(amount_mad), 0) into total
  from public.payment_allocations
  where payment_id = pid;
  if total > cap then
    if not private.owner_bypass() then raise exception 'allocation_exceeds_payment'; end if;
  end if;
  return null;
end;
$function$;

-- enforce_learner_consent: 3 exception(s) skipped for the owner
CREATE OR REPLACE FUNCTION public.enforce_learner_consent()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  today date;
  minor boolean;
begin
  select (current_timestamp at time zone coalesce(
    (select e.timezone from public.establishments e where e.id = new.establishment_id),
    'Africa/Casablanca'
  ))::date into today;

  minor := new.kind = 'child'
    or (
      new.birth_date is not null
      and new.birth_date > (today - interval '18 years')::date
    );

  if minor then
    if new.guardian_id is null then
      if not private.owner_bypass() then raise exception 'learner_guardian'; end if;
    end if;
    if not new.guardian_consent or new.guardian_consent_at is null then
      if not private.owner_bypass() then raise exception 'learner_minor_consent'; end if;
    end if;
  elsif new.guardian_id is not null then
    if not private.owner_bypass() then raise exception 'learner_guardian'; end if;
  end if;

  return new;
end;
$function$;

-- sync_memo: 3 exception(s) skipped for the owner
CREATE OR REPLACE FUNCTION public.sync_memo()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  learner_est uuid;
  reading text;
begin
  select l.establishment_id, e.riwayah
    into learner_est, reading
  from public.learners l
  join public.establishments e on e.id = l.establishment_id
  where l.id = new.learner_id;
  if learner_est is null then
    if not private.owner_bypass() then raise exception 'learner not found'; end if;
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
         select 1 from public.quran_verse_counts c
         where c.riwayah = reading
           and c.surah = new.surah_start
           and new.ayah_start between 1 and c.ayah_count
       )
       or not exists (
         select 1 from public.quran_verse_counts c
         where c.riwayah = reading
           and c.surah = new.surah_end
           and new.ayah_end between 1 and c.ayah_count
       )
    then
      if not private.owner_bypass() then raise exception 'memo_range'; end if;
    end if;
  elsif new.unit = 'hizb'
    and exists (select 1 from public.quran_athman a where a.riwayah = reading)
  then
    if not exists (
      select 1 from public.quran_athman a
      where a.riwayah = reading and a.hizb = new.hizb_number and a.thumn = new.thumn_start
    ) or not exists (
      select 1 from public.quran_athman a
      where a.riwayah = reading and a.hizb = new.hizb_number and a.thumn = new.thumn_end
    ) then
      if not private.owner_bypass() then raise exception 'invalid_hizb'; end if;
    end if;
  end if;
  return new;
end;
$function$;

-- sync_attendance: 2 exception(s) skipped for the owner
CREATE OR REPLACE FUNCTION public.sync_attendance()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  sess_est uuid;
  sess_group uuid;
  sess_date date;
begin
  select establishment_id, group_id, session_date
    into sess_est, sess_group, sess_date
  from public.class_sessions where id = new.session_id;
  if sess_est is null then
    if not private.owner_bypass() then raise exception 'session not found'; end if;
  end if;
  if not exists (
    select 1 from public.group_members gm
    where gm.group_id = sess_group
      and gm.learner_id = new.learner_id
      and gm.joined_on <= sess_date
      and (gm.left_on is null or gm.left_on > sess_date)
  ) then
    if not private.owner_bypass() then raise exception 'learner not in group'; end if;
  end if;
  new.establishment_id := sess_est;
  return new;
end;
$function$;

-- sync_evaluation: 4 exception(s) skipped for the owner
CREATE OR REPLACE FUNCTION public.sync_evaluation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  learner_est uuid;
  reading text;
  sess_group uuid;
  sess_date date;
begin
  select l.establishment_id, e.riwayah
    into learner_est, reading
  from public.learners l
  join public.establishments e on e.id = l.establishment_id
  where l.id = new.learner_id;
  if learner_est is null then
    if not private.owner_bypass() then raise exception 'learner not found'; end if;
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
  if new.session_id is not null then
    select group_id, session_date into sess_group, sess_date
    from public.class_sessions where id = new.session_id;
    if sess_group is null then
      if not private.owner_bypass() then raise exception 'session not found'; end if;
    end if;
    if not exists (
      select 1 from public.group_members gm
      where gm.group_id = sess_group
        and gm.learner_id = new.learner_id
        and gm.joined_on <= sess_date
        and (gm.left_on is null or gm.left_on > sess_date)
    ) then
      if not private.owner_bypass() then raise exception 'learner not in group'; end if;
    end if;
  end if;
  if new.portion_mode = 'ayah' then
    if not exists (
      select 1 from public.quran_verse_counts c
      where c.riwayah = reading and c.surah = new.surah_start
        and new.ayah_start between 1 and c.ayah_count
    ) or not exists (
      select 1 from public.quran_verse_counts c
      where c.riwayah = reading and c.surah = new.surah_end
        and new.ayah_end between 1 and c.ayah_count
    ) then
      if not private.owner_bypass() then raise exception 'invalid_portion'; end if;
    end if;
  end if;
  return new;
end;
$function$;

-- guard_portal_link: 4 exception(s) skipped for the owner
CREATE OR REPLACE FUNCTION public.guard_portal_link()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  linked_role text;
begin
  if new.profile_id is null then
    return new;
  end if;
  select role::text into linked_role from public.profiles where id = new.profile_id;
  if tg_table_name = 'learners' then
    if linked_role is distinct from 'learner' or new.kind is distinct from 'adult' then
      if not private.owner_bypass() then raise exception 'adult_login_only'; end if;
    end if;
    if exists (select 1 from public.guardians g where g.profile_id = new.profile_id) then
      if not private.owner_bypass() then raise exception 'login_already_linked'; end if;
    end if;
    return new;
  end if;
  if linked_role is distinct from 'guardian' then
    if not private.owner_bypass() then raise exception 'guardian_login_only'; end if;
  end if;
  if exists (select 1 from public.learners l where l.profile_id = new.profile_id) then
    if not private.owner_bypass() then raise exception 'login_already_linked'; end if;
  end if;
  return new;
end;
$function$;

-- guard_evaluation_lifecycle: 3 exception(s) skipped for the owner
CREATE OR REPLACE FUNCTION public.guard_evaluation_lifecycle()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  claims text := nullif(current_setting('request.jwt.claims', true), '');
begin
  if tg_op = 'DELETE' then
    if claims is not null and (old.kind = 'exam' or old.session_id is null) then
      if not private.owner_bypass() then raise exception 'no_delete'; end if;
    end if;
    return old;
  end if;
  if new.cancelled_at is distinct from old.cancelled_at or new.cancel_reason is distinct from old.cancel_reason then
    if claims is not null and private.current_role() not in ('center_admin', 'super_admin') then
      if not private.owner_bypass() then raise exception 'forbidden'; end if;
    end if;
    if new.cancelled_at is not null and nullif(btrim(coalesce(new.cancel_reason, '')), '') is null then
      if not private.owner_bypass() then raise exception 'reason_required'; end if;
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
$function$;

-- guard_establishment: 2 exception(s) skipped for the owner
CREATE OR REPLACE FUNCTION public.guard_establishment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  claims text := nullif(current_setting('request.jwt.claims', true), '');
begin
  if tg_op <> 'UPDATE' then
    return new;
  end if;
  if not new.active and old.active then
    if claims is not null and nullif(btrim(coalesce(new.archived_reason, '')), '') is null then
      if not private.owner_bypass() then raise exception 'reason_required'; end if;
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
    if not private.owner_bypass() then raise exception 'forbidden'; end if;
  end if;
  return new;
end;
$function$;

-- guard_group_lifecycle: 2 exception(s) skipped for the owner
CREATE OR REPLACE FUNCTION public.guard_group_lifecycle()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  claims text := nullif(current_setting('request.jwt.claims', true), '');
begin
  if tg_op = 'DELETE' then
    if claims is not null and exists (select 1 from public.class_sessions s where s.group_id = old.id) then
      if not private.owner_bypass() then raise exception 'has_history'; end if;
    end if;
    return old;
  end if;
  if old.active and new.active is not true then
    if claims is not null and nullif(btrim(coalesce(new.archived_reason, '')), '') is null then
      if not private.owner_bypass() then raise exception 'reason_required'; end if;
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
$function$;

-- guard_learner_lifecycle: 2 exception(s) skipped for the owner
CREATE OR REPLACE FUNCTION public.guard_learner_lifecycle()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
      if not private.owner_bypass() then raise exception 'has_history'; end if;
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
      if not private.owner_bypass() then raise exception 'reason_required'; end if;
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
$function$;

-- guard_guardian_lifecycle: 2 exception(s) skipped for the owner
CREATE OR REPLACE FUNCTION public.guard_guardian_lifecycle()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  claims text := nullif(current_setting('request.jwt.claims', true), '');
begin
  if tg_op = 'DELETE' then
    if claims is not null and (
      exists (select 1 from public.learners l where l.guardian_id = old.id)
      or exists (select 1 from public.payments p where p.guardian_id = old.id)
      or exists (select 1 from public.payment_allocations a where a.guardian_id = old.id)
    ) then
      if not private.owner_bypass() then raise exception 'has_history'; end if;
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
      if not private.owner_bypass() then raise exception 'reason_required'; end if;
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
$function$;

-- guard_payment_lifecycle: 1 exception(s) skipped for the owner
CREATE OR REPLACE FUNCTION public.guard_payment_lifecycle()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.cancelled_at is not null and old.cancelled_at is null then
    if nullif(btrim(coalesce(new.cancel_reason, '')), '') is null then
      if not private.owner_bypass() then raise exception 'reason_required'; end if;
    end if;
    new.cancelled_by := coalesce(new.cancelled_by, auth.uid());
    new.cancelled_at := coalesce(new.cancelled_at, now());
  elsif new.cancelled_at is null and old.cancelled_at is not null then
    new.cancel_reason := null;
    new.cancelled_by := null;
  end if;
  return new;
end;
$function$;

-- guard_session_lifecycle: 2 exception(s) skipped for the owner
CREATE OR REPLACE FUNCTION public.guard_session_lifecycle()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  claims text := nullif(current_setting('request.jwt.claims', true), '');
begin
  if tg_op = 'DELETE' then
    if claims is not null and (
      exists (select 1 from public.attendance_marks a where a.session_id = old.id)
      or exists (select 1 from public.quran_evaluations e where e.session_id = old.id)
    ) then
      if not private.owner_bypass() then raise exception 'has_history'; end if;
    end if;
    return old;
  end if;
  if new.cancelled_at is not null and old.cancelled_at is null then
    if nullif(btrim(coalesce(new.cancel_reason, '')), '') is null then
      if not private.owner_bypass() then raise exception 'reason_required'; end if;
    end if;
    new.cancelled_by := coalesce(new.cancelled_by, auth.uid());
  elsif new.cancelled_at is null and old.cancelled_at is not null then
    new.cancel_reason := null;
    new.cancelled_by := null;
  end if;
  return new;
end;
$function$;

-- guard_home_review: 1 exception(s) skipped for the owner
CREATE OR REPLACE FUNCTION public.guard_home_review()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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
    if not private.owner_bypass() then raise exception 'home_review_locked'; end if;
  end if;
  return new;
end;
$function$;

-- guard_view_row: 2 exception(s) skipped for the owner
CREATE OR REPLACE FUNCTION public.guard_view_row()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  claims text := nullif(current_setting('request.jwt.claims', true), '');
begin
  if claims is null then
    return new;
  end if;
  if new.user_id is distinct from (select auth.uid()) then
    if not private.owner_bypass() then raise exception 'forbidden'; end if;
  end if;
  if private.is_super_admin() then
    return new;
  end if;
  if new.establishment_id is distinct from private.current_establishment_id() then
    if not private.owner_bypass() then raise exception 'forbidden'; end if;
  end if;
  return new;
end;
$function$;

-- guard_saved_view: 3 exception(s) skipped for the owner
CREATE OR REPLACE FUNCTION public.guard_saved_view()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  claims text := nullif(current_setting('request.jwt.claims', true), '');
begin
  if claims is null then
    return new;
  end if;
  if new.user_id is distinct from (select auth.uid()) then
    if not private.owner_bypass() then raise exception 'forbidden'; end if;
  end if;
  if new.shared and private.current_role() not in ('center_admin', 'super_admin') then
    if not private.owner_bypass() then raise exception 'forbidden'; end if;
  end if;
  if private.is_super_admin() then
    return new;
  end if;
  if new.establishment_id is distinct from private.current_establishment_id() then
    if not private.owner_bypass() then raise exception 'forbidden'; end if;
  end if;
  return new;
end;
$function$;

-- guard_member_join: 2 exception(s) skipped for the owner
CREATE OR REPLACE FUNCTION public.guard_member_join()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if private.current_role() is distinct from 'teacher' or private.teacher_directory_open() then
    return new;
  end if;
  if (to_jsonb(new) - 'joined_on') is distinct from (to_jsonb(old) - 'joined_on') then
    if not private.owner_bypass() then raise exception 'member_locked'; end if;
  end if;
  if new.joined_on > old.joined_on then
    if not private.owner_bypass() then raise exception 'member_locked'; end if;
  end if;
  return new;
end;
$function$;

-- guard_learner_pace: 2 exception(s) skipped for the owner
CREATE OR REPLACE FUNCTION public.guard_learner_pace()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if private.current_role() is distinct from 'teacher' or private.teacher_directory_open() then
    return new;
  end if;
  if (to_jsonb(new) - 'pace_denominator' - 'updated_at')
     is distinct from (to_jsonb(old) - 'pace_denominator' - 'updated_at') then
    if not private.owner_bypass() then raise exception 'pace_only'; end if;
  end if;
  if new.pace_denominator not in (4, 8, 16) then
    if not private.owner_bypass() then raise exception 'invalid_pace'; end if;
  end if;
  return new;
end;
$function$;

insert into public.schema_meta (version) values ('20261111020000')
on conflict (version) do nothing;
