-- Integrity follow-up. Do not edit migrations already applied on the hosted project.
-- Composite foreign keys keep a child row in the same establishment as its parent.
-- New trigger functions stay unexposed: revoke EXECUTE from the API roles.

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
  -- A missing or inactive profile makes current_role() null. NOT NULL is not true,
  -- so coalesce the whole predicate before rejecting the caller.
  if not coalesce(
    private.is_super_admin()
    or (
      private.current_role() = 'center_admin'
      and private.current_establishment_id() = eid
    ),
    false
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
  elsif new.teacher_id is null then
    new.teacher_id := auth.uid();
  end if;
  -- Only rows that already satisfy memo_shape. Out-of-range surahs and mixed
  -- units stay on that check constraint.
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

-- Checked at commit so several allocations can be inserted in one transaction.
-- The sum may be lower than the payment (a partial receipt) but not higher.
create or replace function public.enforce_allocation_total()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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
    raise exception 'allocation_exceeds_payment';
  end if;
  return null;
end;
$$;

revoke all on function public.enforce_allocation_total() from public, anon, authenticated;

drop trigger if exists allocations_within_payment on public.payment_allocations;
create constraint trigger allocations_within_payment
after insert or update or delete on public.payment_allocations
deferrable initially deferred
for each row
execute function public.enforce_allocation_total();

drop trigger if exists payment_amount_covers_allocations on public.payments;
create constraint trigger payment_amount_covers_allocations
after update of amount_mad on public.payments
deferrable initially deferred
for each row
execute function public.enforce_allocation_total();

drop trigger if exists guardians_audit on public.guardians;
create trigger guardians_audit
after insert or update or delete on public.guardians
for each row execute function public.audit_sensitive('guardian');

drop trigger if exists attendance_audit on public.attendance_marks;
create trigger attendance_audit
after insert or update or delete on public.attendance_marks
for each row execute function public.audit_sensitive('attendance');

drop trigger if exists profiles_audit on public.profiles;
create trigger profiles_audit
after insert or update or delete on public.profiles
for each row execute function public.audit_sensitive('profile');

drop trigger if exists allocations_audit on public.payment_allocations;
create trigger allocations_audit
after insert or update or delete on public.payment_allocations
for each row execute function public.audit_sensitive('allocation');

-- Same-establishment foreign keys. Drop first so the migration can be replayed.
alter table public.learners drop constraint if exists learners_guardian_same_est_fk;
alter table public.learners drop constraint if exists learners_profile_same_est_fk;
alter table public.guardians drop constraint if exists guardians_profile_same_est_fk;
alter table public.groups drop constraint if exists groups_teacher_same_est_fk;
alter table public.group_slots drop constraint if exists group_slots_group_same_est_fk;
alter table public.group_members drop constraint if exists group_members_group_same_est_fk;
alter table public.group_members drop constraint if exists group_members_learner_same_est_fk;
alter table public.class_sessions drop constraint if exists sessions_group_same_est_fk;
alter table public.class_sessions drop constraint if exists sessions_teacher_same_est_fk;
alter table public.attendance_marks drop constraint if exists attendance_session_same_est_fk;
alter table public.attendance_marks drop constraint if exists attendance_learner_same_est_fk;
alter table public.quran_memorization_logs drop constraint if exists memo_learner_same_est_fk;
alter table public.quran_memorization_logs drop constraint if exists memo_session_same_est_fk;
alter table public.quran_memorization_logs drop constraint if exists memo_teacher_same_est_fk;
alter table public.payments drop constraint if exists payments_guardian_same_est_fk;
alter table public.payments drop constraint if exists payments_learner_same_est_fk;
alter table public.payments drop constraint if exists payments_recorder_same_est_fk;
alter table public.payment_allocations drop constraint if exists allocations_payment_same_est_fk;
alter table public.payment_allocations drop constraint if exists allocations_learner_same_est_fk;
alter table public.payment_allocations drop constraint if exists allocations_guardian_same_est_fk;

alter table public.profiles drop constraint if exists profiles_establishment_identity;
alter table public.guardians drop constraint if exists guardians_establishment_identity;
alter table public.learners drop constraint if exists learners_establishment_identity;
alter table public.groups drop constraint if exists groups_establishment_identity;
alter table public.class_sessions drop constraint if exists sessions_establishment_identity;
alter table public.payments drop constraint if exists payments_establishment_identity;

alter table public.profiles
  add constraint profiles_establishment_identity unique (establishment_id, id);
alter table public.guardians
  add constraint guardians_establishment_identity unique (establishment_id, id);
alter table public.learners
  add constraint learners_establishment_identity unique (establishment_id, id);
alter table public.groups
  add constraint groups_establishment_identity unique (establishment_id, id);
alter table public.class_sessions
  add constraint sessions_establishment_identity unique (establishment_id, id);
alter table public.payments
  add constraint payments_establishment_identity unique (establishment_id, id);

alter table public.learners
  add constraint learners_guardian_same_est_fk
  foreign key (establishment_id, guardian_id)
  references public.guardians (establishment_id, id)
  on delete restrict;

alter table public.learners
  add constraint learners_profile_same_est_fk
  foreign key (establishment_id, profile_id)
  references public.profiles (establishment_id, id)
  on delete set null (profile_id);

alter table public.guardians
  add constraint guardians_profile_same_est_fk
  foreign key (establishment_id, profile_id)
  references public.profiles (establishment_id, id)
  on delete set null (profile_id);

alter table public.groups
  add constraint groups_teacher_same_est_fk
  foreign key (establishment_id, teacher_id)
  references public.profiles (establishment_id, id)
  on delete set null (teacher_id);

alter table public.group_slots
  add constraint group_slots_group_same_est_fk
  foreign key (establishment_id, group_id)
  references public.groups (establishment_id, id)
  on delete cascade;

alter table public.group_members
  add constraint group_members_group_same_est_fk
  foreign key (establishment_id, group_id)
  references public.groups (establishment_id, id)
  on delete cascade;

alter table public.group_members
  add constraint group_members_learner_same_est_fk
  foreign key (establishment_id, learner_id)
  references public.learners (establishment_id, id)
  on delete cascade;

alter table public.class_sessions
  add constraint sessions_group_same_est_fk
  foreign key (establishment_id, group_id)
  references public.groups (establishment_id, id)
  on delete cascade;

alter table public.class_sessions
  add constraint sessions_teacher_same_est_fk
  foreign key (establishment_id, teacher_id)
  references public.profiles (establishment_id, id)
  on delete set null (teacher_id);

alter table public.attendance_marks
  add constraint attendance_session_same_est_fk
  foreign key (establishment_id, session_id)
  references public.class_sessions (establishment_id, id)
  on delete cascade;

alter table public.attendance_marks
  add constraint attendance_learner_same_est_fk
  foreign key (establishment_id, learner_id)
  references public.learners (establishment_id, id)
  on delete cascade;

alter table public.quran_memorization_logs
  add constraint memo_learner_same_est_fk
  foreign key (establishment_id, learner_id)
  references public.learners (establishment_id, id)
  on delete cascade;

alter table public.quran_memorization_logs
  add constraint memo_session_same_est_fk
  foreign key (establishment_id, session_id)
  references public.class_sessions (establishment_id, id)
  on delete set null (session_id);

alter table public.quran_memorization_logs
  add constraint memo_teacher_same_est_fk
  foreign key (establishment_id, teacher_id)
  references public.profiles (establishment_id, id)
  on delete set null (teacher_id);

alter table public.payments
  add constraint payments_guardian_same_est_fk
  foreign key (establishment_id, guardian_id)
  references public.guardians (establishment_id, id)
  on delete restrict;

alter table public.payments
  add constraint payments_learner_same_est_fk
  foreign key (establishment_id, learner_id)
  references public.learners (establishment_id, id)
  on delete restrict;

alter table public.payments
  add constraint payments_recorder_same_est_fk
  foreign key (establishment_id, recorded_by)
  references public.profiles (establishment_id, id)
  on delete set null (recorded_by);

alter table public.payment_allocations
  add constraint allocations_payment_same_est_fk
  foreign key (establishment_id, payment_id)
  references public.payments (establishment_id, id)
  on delete cascade;

alter table public.payment_allocations
  add constraint allocations_learner_same_est_fk
  foreign key (establishment_id, learner_id)
  references public.learners (establishment_id, id)
  on delete restrict;

alter table public.payment_allocations
  add constraint allocations_guardian_same_est_fk
  foreign key (establishment_id, guardian_id)
  references public.guardians (establishment_id, id)
  on delete restrict;

create index if not exists learners_est_guardian_fkey_idx on public.learners (establishment_id, guardian_id);
create index if not exists learners_est_profile_fkey_idx on public.learners (establishment_id, profile_id);
create index if not exists guardians_est_profile_fkey_idx on public.guardians (establishment_id, profile_id);
create index if not exists groups_est_teacher_fkey_idx on public.groups (establishment_id, teacher_id);
create index if not exists group_slots_est_group_fkey_idx on public.group_slots (establishment_id, group_id);
create index if not exists group_members_est_group_fkey_idx on public.group_members (establishment_id, group_id);
create index if not exists group_members_est_learner_fkey_idx on public.group_members (establishment_id, learner_id);
create index if not exists sessions_est_group_fkey_idx on public.class_sessions (establishment_id, group_id);
create index if not exists sessions_est_teacher_fkey_idx on public.class_sessions (establishment_id, teacher_id);
create index if not exists attendance_est_session_fkey_idx on public.attendance_marks (establishment_id, session_id);
create index if not exists attendance_est_learner_fkey_idx on public.attendance_marks (establishment_id, learner_id);
create index if not exists memo_est_learner_fkey_idx on public.quran_memorization_logs (establishment_id, learner_id);
create index if not exists memo_est_session_fkey_idx on public.quran_memorization_logs (establishment_id, session_id);
create index if not exists memo_est_teacher_fkey_idx on public.quran_memorization_logs (establishment_id, teacher_id);
create index if not exists payments_est_guardian_fkey_idx on public.payments (establishment_id, guardian_id);
create index if not exists payments_est_learner_fkey_idx on public.payments (establishment_id, learner_id);
create index if not exists payments_est_recorder_fkey_idx on public.payments (establishment_id, recorded_by);
create index if not exists allocations_est_payment_fkey_idx on public.payment_allocations (establishment_id, payment_id);
create index if not exists allocations_est_learner_fkey_idx on public.payment_allocations (establishment_id, learner_id);
create index if not exists allocations_est_guardian_fkey_idx on public.payment_allocations (establishment_id, guardian_id);

insert into public.schema_meta (version) values ('20261020230000')
on conflict (version) do nothing;
