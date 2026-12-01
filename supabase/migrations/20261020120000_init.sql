-- Core school schema, plus the Quran memorization module.
-- Tenant isolation is enforced here, in Postgres RLS, not only in the application.
-- guardian and learner roles exist so a later portal can link a profile without a new migration.

-- pgcrypto is built into hosted Supabase. PGlite (used for tests and the local demo)
-- does not ship the extension; gen_random_uuid() is available in core Postgres either way.
do $$
begin
  create extension if not exists pgcrypto;
exception
  when others then
    null;
end
$$;

create type public.user_role as enum ('super_admin', 'center_admin', 'teacher', 'guardian', 'learner');
create type public.learner_kind as enum ('child', 'adult');
create type public.gender as enum ('male', 'female');
create type public.learner_status as enum ('active', 'paused', 'withdrawn');
create type public.billing_mode as enum ('individual', 'household');
create type public.group_gender as enum ('male', 'female', 'mixed');
create type public.attendance_status as enum ('present', 'absent', 'late', 'excused');
create type public.memo_kind as enum ('new', 'revision');
create type public.memo_unit as enum ('ayah', 'hizb');
create type public.appreciation as enum ('excellent', 'good', 'acceptable', 'weak');
create type public.payment_method as enum ('cash', 'transfer');
create type public.audit_action as enum ('create', 'update', 'delete');

comment on type public.user_role is
  'MVP uses super_admin, center_admin and teacher. guardian and learner are reserved for later portals.';

create table public.schema_meta (
  version text primary key
);

create table public.establishments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_ar text,
  city text,
  country text not null default 'MA',
  timezone text not null default 'Africa/Casablanca',
  default_locale text not null default 'ar',
  currency text not null default 'MAD',
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  establishment_id uuid references public.establishments (id) on delete cascade,
  role public.user_role not null,
  full_name text not null,
  full_name_ar text,
  phone text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profile_scope check (
    (role = 'super_admin' and establishment_id is null)
    or (role <> 'super_admin' and establishment_id is not null)
  )
);

create table public.guardians (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  profile_id uuid unique references public.profiles (id) on delete set null,
  full_name text not null,
  full_name_ar text,
  phone text not null,
  email text,
  monthly_fee_mad numeric(10, 2) check (monthly_fee_mad is null or monthly_fee_mad >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on column public.guardians.profile_id is
  'Reserved for the future guardian portal. Unused by the MVP.';

create table public.learners (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  profile_id uuid unique references public.profiles (id) on delete set null,
  kind public.learner_kind not null,
  guardian_id uuid references public.guardians (id) on delete restrict,
  full_name text not null,
  full_name_ar text not null,
  gender public.gender not null,
  birth_date date,
  phone text,
  starting_level text,
  enrollment_date date not null,
  left_on date,
  status public.learner_status not null default 'active',
  billing_mode public.billing_mode not null default 'individual',
  monthly_fee_mad numeric(10, 2) not null default 0 check (monthly_fee_mad >= 0),
  guardian_consent boolean not null default false,
  guardian_consent_at date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint learner_guardian check (
    (kind = 'child' and guardian_id is not null)
    or (kind = 'adult' and guardian_id is null)
  ),
  constraint learner_minor_consent check (
    kind = 'adult' or (guardian_consent and guardian_consent_at is not null)
  ),
  constraint learner_household check (
    billing_mode = 'individual' or kind = 'child'
  ),
  constraint learner_left_on check (
    left_on is null or left_on >= enrollment_date
  )
);

comment on column public.learners.profile_id is
  'Reserved for the future adult-learner portal. Unused by the MVP.';
comment on column public.learners.guardian_consent is
  'Law 09-08: explicit guardian consent is required before a minor is recorded.';

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  name text not null,
  name_ar text,
  level text,
  teacher_id uuid references public.profiles (id) on delete set null,
  gender_restriction public.group_gender not null default 'mixed',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.group_slots (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  weekday int not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  check (end_time > start_time)
);

create table public.group_members (
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  learner_id uuid not null references public.learners (id) on delete cascade,
  joined_on date not null default current_date,
  primary key (group_id, learner_id)
);

create table public.class_sessions (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  session_date date not null,
  teacher_id uuid references public.profiles (id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  unique (group_id, session_date)
);

create table public.attendance_marks (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  session_id uuid not null references public.class_sessions (id) on delete cascade,
  learner_id uuid not null references public.learners (id) on delete cascade,
  status public.attendance_status not null,
  unique (session_id, learner_id)
);

-- Quran module. Other school types can add their own pedagogical tables beside these.
create table public.quran_surahs (
  number int primary key check (number between 1 and 114),
  name_ar text not null,
  name_fr text not null,
  ayah_count int not null check (ayah_count > 0)
);

create table public.quran_hizbs (
  number int primary key check (number between 1 and 60),
  start_surah int not null references public.quran_surahs (number),
  start_ayah int not null,
  end_surah int not null references public.quran_surahs (number),
  end_ayah int not null
);

create table public.quran_memorization_logs (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  learner_id uuid not null references public.learners (id) on delete cascade,
  session_id uuid references public.class_sessions (id) on delete set null,
  teacher_id uuid references public.profiles (id) on delete set null,
  logged_on date not null,
  kind public.memo_kind not null,
  unit public.memo_unit not null,
  surah_start int,
  ayah_start int,
  surah_end int,
  ayah_end int,
  hizb_number int,
  thumn_start int,
  thumn_end int,
  appreciation public.appreciation,
  notes text,
  created_at timestamptz not null default now(),
  constraint memo_shape check (
    (
      unit = 'ayah'
      and surah_start between 1 and 114
      and surah_end between 1 and 114
      and ayah_start >= 1
      and ayah_end >= 1
      and hizb_number is null
      and thumn_start is null
      and thumn_end is null
    )
    or (
      unit = 'hizb'
      and hizb_number between 1 and 60
      and thumn_start between 1 and 8
      and thumn_end between 1 and 8
      and thumn_start <= thumn_end
      and surah_start is null
      and ayah_start is null
      and surah_end is null
      and ayah_end is null
    )
  )
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  receipt_number text not null,
  amount_mad numeric(10, 2) not null check (amount_mad > 0),
  method public.payment_method not null,
  paid_on date not null,
  payer_name text not null,
  guardian_id uuid references public.guardians (id) on delete restrict,
  learner_id uuid references public.learners (id) on delete restrict,
  notes text,
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (establishment_id, receipt_number)
);

create table public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  payment_id uuid not null references public.payments (id) on delete cascade,
  learner_id uuid references public.learners (id) on delete restrict,
  guardian_id uuid references public.guardians (id) on delete restrict,
  period_year int not null check (period_year between 2000 and 2100),
  period_month int not null check (period_month between 1 and 12),
  amount_mad numeric(10, 2) not null check (amount_mad > 0),
  constraint allocation_target check (
    (learner_id is not null and guardian_id is null)
    or (learner_id is null and guardian_id is not null)
  )
);

create table public.receipt_counters (
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  year int not null,
  last_value int not null default 0,
  primary key (establishment_id, year)
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  establishment_id uuid references public.establishments (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  action public.audit_action not null,
  entity text not null,
  entity_id uuid,
  summary jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index profiles_establishment_idx on public.profiles (establishment_id);
create index learners_establishment_status_idx on public.learners (establishment_id, status);
create index learners_guardian_idx on public.learners (guardian_id);
create index group_members_learner_idx on public.group_members (learner_id);
create index attendance_session_idx on public.attendance_marks (session_id);
create index memo_learner_idx on public.quran_memorization_logs (learner_id, logged_on desc);
create index payments_establishment_idx on public.payments (establishment_id, paid_on desc);
create index allocations_learner_idx on public.payment_allocations (learner_id, period_year, period_month);
create index allocations_guardian_idx on public.payment_allocations (guardian_id, period_year, period_month);
create index audit_establishment_idx on public.audit_log (establishment_id, created_at desc);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
for each row execute function public.touch_updated_at();
create trigger guardians_touch before update on public.guardians
for each row execute function public.touch_updated_at();
create trigger learners_touch before update on public.learners
for each row execute function public.touch_updated_at();
create trigger groups_touch before update on public.groups
for each row execute function public.touch_updated_at();

create or replace function public.current_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role::text from public.profiles where id = auth.uid() and active
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_role() = 'super_admin'
$$;

create or replace function public.current_establishment_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select establishment_id from public.profiles where id = auth.uid() and active
$$;

create or replace function public.in_establishment(eid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin() or eid = public.current_establishment_id()
$$;

create or replace function public.teaches_group(gid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin() or exists (
    select 1
    from public.groups g
    join public.profiles p on p.id = auth.uid()
    where g.id = gid
      and p.active
      and g.establishment_id = p.establishment_id
      and (
        p.role = 'center_admin'
        or (p.role = 'teacher' and g.teacher_id = p.id)
      )
  )
$$;

create or replace function public.can_view_learner(lid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin() or exists (
    select 1
    from public.learners l
    join public.profiles p on p.id = auth.uid()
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

create or replace function public.protect_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_super_admin() then
    return new;
  end if;
  if public.current_role() = 'center_admin'
     and old.establishment_id = public.current_establishment_id()
     and new.establishment_id is not distinct from old.establishment_id
     and new.role::text <> 'super_admin'
     and old.role::text <> 'super_admin' then
    if old.role::text = 'center_admin' and new.role is distinct from old.role then
      raise exception 'forbidden';
    end if;
    return new;
  end if;
  if old.id = auth.uid()
     and new.role is not distinct from old.role
     and new.establishment_id is not distinct from old.establishment_id
     and new.active is not distinct from old.active then
    return new;
  end if;
  raise exception 'forbidden';
end;
$$;

create trigger profiles_protect before update on public.profiles
for each row execute function public.protect_profile();

create or replace function public.sync_group_child()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  learner_est uuid;
  restriction public.group_gender;
  learner_gender public.gender;
begin
  select establishment_id into new.establishment_id from public.groups where id = new.group_id;
  if new.establishment_id is null then
    raise exception 'group not found';
  end if;
  if tg_table_name = 'group_members' then
    select establishment_id, gender into learner_est, learner_gender
    from public.learners where id = new.learner_id;
    if learner_est is distinct from new.establishment_id then
      raise exception 'learner establishment mismatch';
    end if;
    select gender_restriction into restriction from public.groups where id = new.group_id;
    if restriction = 'male' and learner_gender <> 'male' then
      raise exception 'gender_mismatch';
    end if;
    if restriction = 'female' and learner_gender <> 'female' then
      raise exception 'gender_mismatch';
    end if;
  end if;
  return new;
end;
$$;

create trigger group_slots_sync before insert or update on public.group_slots
for each row execute function public.sync_group_child();
create trigger group_members_sync before insert or update on public.group_members
for each row execute function public.sync_group_child();

create or replace function public.validate_group_teacher()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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
    raise exception 'invalid_teacher';
  end if;
  return new;
end;
$$;

create trigger groups_teacher before insert or update on public.groups
for each row execute function public.validate_group_teacher();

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
  if new.teacher_id is null then
    new.teacher_id := auth.uid();
  end if;
  return new;
end;
$$;

create trigger sessions_sync before insert or update on public.class_sessions
for each row execute function public.sync_session();

create or replace function public.sync_attendance()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  sess_est uuid;
  sess_group uuid;
begin
  select establishment_id, group_id into sess_est, sess_group
  from public.class_sessions where id = new.session_id;
  if sess_est is null then
    raise exception 'session not found';
  end if;
  if not exists (
    select 1 from public.group_members gm
    where gm.group_id = sess_group and gm.learner_id = new.learner_id
  ) then
    raise exception 'learner not in group';
  end if;
  new.establishment_id := sess_est;
  return new;
end;
$$;

create trigger attendance_sync before insert or update on public.attendance_marks
for each row execute function public.sync_attendance();

create or replace function public.sync_memo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  select establishment_id into new.establishment_id
  from public.learners where id = new.learner_id;
  if new.establishment_id is null then
    raise exception 'learner not found';
  end if;
  if new.teacher_id is null then
    new.teacher_id := auth.uid();
  end if;
  return new;
end;
$$;

create trigger memo_sync before insert or update on public.quran_memorization_logs
for each row execute function public.sync_memo();

create or replace function public.sync_allocation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  select establishment_id into new.establishment_id from public.payments where id = new.payment_id;
  if new.establishment_id is null then
    raise exception 'payment not found';
  end if;
  return new;
end;
$$;

create trigger allocations_sync before insert or update on public.payment_allocations
for each row execute function public.sync_allocation();

create or replace function public.audit_sensitive()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  payload jsonb;
  eid uuid;
  row_id uuid;
  act public.audit_action;
begin
  if tg_op = 'INSERT' then
    act := 'create';
    payload := to_jsonb(new);
  elsif tg_op = 'UPDATE' then
    act := 'update';
    payload := jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new));
  else
    act := 'delete';
    payload := to_jsonb(old);
  end if;
  eid := nullif(payload ->> 'establishment_id', '')::uuid;
  if tg_op = 'UPDATE' then
    eid := nullif(payload -> 'after' ->> 'establishment_id', '')::uuid;
    row_id := nullif(payload -> 'after' ->> 'id', '')::uuid;
  else
    row_id := nullif(payload ->> 'id', '')::uuid;
  end if;
  insert into public.audit_log (establishment_id, actor_id, action, entity, entity_id, summary)
  values (eid, auth.uid(), act, tg_argv[0], row_id, payload);
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger learners_audit
after insert or update or delete on public.learners
for each row execute function public.audit_sensitive('learner');

create trigger payments_audit
after insert or update or delete on public.payments
for each row execute function public.audit_sensitive('payment');

create or replace function public.next_receipt_number(eid uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  n int;
  y int := extract(year from current_date)::int;
begin
  if not (
    public.is_super_admin()
    or (public.current_role() = 'center_admin' and public.current_establishment_id() = eid)
  ) then
    raise exception 'forbidden';
  end if;
  insert into public.receipt_counters as c (establishment_id, year, last_value)
  values (eid, y, 1)
  on conflict (establishment_id, year)
  do update set last_value = c.last_value + 1
  returning last_value into n;
  return 'ETUDES-' || y::text || '-' || lpad(n::text, 4, '0');
end;
$$;

revoke all on function public.next_receipt_number(uuid) from public;
grant execute on function public.next_receipt_number(uuid) to authenticated;

alter table public.schema_meta enable row level security;
alter table public.establishments enable row level security;
alter table public.profiles enable row level security;
alter table public.guardians enable row level security;
alter table public.learners enable row level security;
alter table public.groups enable row level security;
alter table public.group_slots enable row level security;
alter table public.group_members enable row level security;
alter table public.class_sessions enable row level security;
alter table public.attendance_marks enable row level security;
alter table public.quran_surahs enable row level security;
alter table public.quran_hizbs enable row level security;
alter table public.quran_memorization_logs enable row level security;
alter table public.payments enable row level security;
alter table public.payment_allocations enable row level security;
alter table public.receipt_counters enable row level security;
alter table public.audit_log enable row level security;

create policy establishments_select on public.establishments
for select to authenticated
using (public.is_super_admin() or id = public.current_establishment_id());

create policy establishments_insert on public.establishments
for insert to authenticated
with check (public.is_super_admin());

create policy establishments_update on public.establishments
for update to authenticated
using (public.is_super_admin() or (public.current_role() = 'center_admin' and id = public.current_establishment_id()))
with check (public.is_super_admin() or (public.current_role() = 'center_admin' and id = public.current_establishment_id()));

create policy profiles_select on public.profiles
for select to authenticated
using (
  id = auth.uid()
  or public.is_super_admin()
  or establishment_id = public.current_establishment_id()
);

create policy profiles_insert on public.profiles
for insert to authenticated
with check (
  public.is_super_admin()
  or (
    public.current_role() = 'center_admin'
    and establishment_id = public.current_establishment_id()
    and role = 'teacher'
  )
);

create policy profiles_update on public.profiles
for update to authenticated
using (
  public.is_super_admin()
  or id = auth.uid()
  or (
    public.current_role() = 'center_admin'
    and establishment_id = public.current_establishment_id()
  )
)
with check (
  public.is_super_admin()
  or id = auth.uid()
  or (
    public.current_role() = 'center_admin'
    and establishment_id = public.current_establishment_id()
    and role::text <> 'super_admin'
  )
);

create policy guardians_select on public.guardians
for select to authenticated
using (
  public.is_super_admin()
  or (
    establishment_id = public.current_establishment_id()
    and (
      public.current_role() = 'center_admin'
      or exists (
        select 1 from public.learners l
        where l.guardian_id = guardians.id
          and public.can_view_learner(l.id)
      )
    )
  )
);

create policy guardians_write on public.guardians
for all to authenticated
using (
  public.in_establishment(establishment_id)
  and public.current_role() in ('center_admin', 'super_admin')
)
with check (
  public.in_establishment(establishment_id)
  and public.current_role() in ('center_admin', 'super_admin')
);

create policy learners_select on public.learners
for select to authenticated
using (public.can_view_learner(id));

create policy learners_write on public.learners
for all to authenticated
using (
  public.in_establishment(establishment_id)
  and public.current_role() in ('center_admin', 'super_admin')
)
with check (
  public.in_establishment(establishment_id)
  and public.current_role() in ('center_admin', 'super_admin')
);

create policy groups_select on public.groups
for select to authenticated
using (
  public.is_super_admin()
  or (
    establishment_id = public.current_establishment_id()
    and (
      public.current_role() = 'center_admin'
      or teacher_id = auth.uid()
    )
  )
);

create policy groups_write on public.groups
for all to authenticated
using (
  public.in_establishment(establishment_id)
  and public.current_role() in ('center_admin', 'super_admin')
)
with check (
  public.in_establishment(establishment_id)
  and public.current_role() in ('center_admin', 'super_admin')
);

create policy slots_select on public.group_slots
for select to authenticated
using (exists (select 1 from public.groups g where g.id = group_slots.group_id));

create policy slots_write on public.group_slots
for all to authenticated
using (public.in_establishment(establishment_id) and public.current_role() in ('center_admin', 'super_admin'))
with check (public.in_establishment(establishment_id) and public.current_role() in ('center_admin', 'super_admin'));

create policy members_select on public.group_members
for select to authenticated
using (exists (select 1 from public.groups g where g.id = group_members.group_id));

create policy members_write on public.group_members
for all to authenticated
using (public.in_establishment(establishment_id) and public.current_role() in ('center_admin', 'super_admin'))
with check (public.in_establishment(establishment_id) and public.current_role() in ('center_admin', 'super_admin'));

create policy sessions_select on public.class_sessions
for select to authenticated
using (
  public.is_super_admin()
  or (
    establishment_id = public.current_establishment_id()
    and public.teaches_group(group_id)
  )
);

create policy sessions_write on public.class_sessions
for all to authenticated
using (public.in_establishment(establishment_id) and public.teaches_group(group_id))
with check (public.in_establishment(establishment_id) and public.teaches_group(group_id));

create policy attendance_select on public.attendance_marks
for select to authenticated
using (
  exists (
    select 1 from public.class_sessions s
    where s.id = attendance_marks.session_id
  )
);

create policy attendance_write on public.attendance_marks
for all to authenticated
using (
  public.in_establishment(establishment_id)
  and exists (
    select 1 from public.class_sessions s
    where s.id = session_id and public.teaches_group(s.group_id)
  )
)
with check (
  public.in_establishment(establishment_id)
  and exists (
    select 1 from public.class_sessions s
    where s.id = session_id and public.teaches_group(s.group_id)
  )
);

create policy quran_surahs_read on public.quran_surahs
for select to authenticated
using (true);

create policy quran_hizbs_read on public.quran_hizbs
for select to authenticated
using (true);

create policy memo_select on public.quran_memorization_logs
for select to authenticated
using (public.can_view_learner(learner_id));

create policy memo_insert on public.quran_memorization_logs
for insert to authenticated
with check (
  public.in_establishment(establishment_id)
  and public.can_view_learner(learner_id)
  and public.current_role() in ('teacher', 'center_admin', 'super_admin')
);

create policy memo_update on public.quran_memorization_logs
for update to authenticated
using (
  public.is_super_admin()
  or (
    public.current_role() = 'center_admin'
    and establishment_id = public.current_establishment_id()
  )
  or (
    public.current_role() = 'teacher'
    and teacher_id = auth.uid()
    and public.can_view_learner(learner_id)
  )
)
with check (
  public.in_establishment(establishment_id)
  and public.can_view_learner(learner_id)
);

create policy memo_delete on public.quran_memorization_logs
for delete to authenticated
using (
  public.is_super_admin()
  or (
    public.current_role() = 'center_admin'
    and establishment_id = public.current_establishment_id()
  )
  or (
    public.current_role() = 'teacher'
    and teacher_id = auth.uid()
  )
);

create policy payments_all on public.payments
for all to authenticated
using (
  public.is_super_admin()
  or (public.current_role() = 'center_admin' and establishment_id = public.current_establishment_id())
)
with check (
  public.is_super_admin()
  or (public.current_role() = 'center_admin' and establishment_id = public.current_establishment_id())
);

create policy allocations_all on public.payment_allocations
for all to authenticated
using (
  public.is_super_admin()
  or (public.current_role() = 'center_admin' and establishment_id = public.current_establishment_id())
)
with check (
  public.is_super_admin()
  or (public.current_role() = 'center_admin' and establishment_id = public.current_establishment_id())
);

create policy counters_admin on public.receipt_counters
for select to authenticated
using (
  public.is_super_admin()
  or (public.current_role() = 'center_admin' and establishment_id = public.current_establishment_id())
);

create policy audit_read on public.audit_log
for select to authenticated
using (
  public.is_super_admin()
  or (public.current_role() = 'center_admin' and establishment_id = public.current_establishment_id())
);

create policy establishments_delete on public.establishments
for delete to authenticated
using (public.is_super_admin());

create policy profiles_delete on public.profiles
for delete to authenticated
using (
  public.is_super_admin()
  or (
    public.current_role() = 'center_admin'
    and establishment_id = public.current_establishment_id()
    and role = 'teacher'
    and id <> auth.uid()
  )
);

create policy schema_meta_select on public.schema_meta
for select to authenticated
using (public.is_super_admin());

-- Client writes are revoked below. security definer functions insert audit rows and receipt counters.
-- No insert, update, or delete policy on schema_meta, quran_surahs, quran_hizbs, receipt_counters, audit_log.

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke insert, update, delete on public.audit_log from authenticated;
revoke insert, update, delete on public.quran_surahs from authenticated;
revoke insert, update, delete on public.quran_hizbs from authenticated;
revoke insert, update, delete on public.schema_meta from authenticated;
revoke insert, update, delete on public.receipt_counters from authenticated;

revoke all on all tables in schema public from anon, public;
revoke all on all sequences in schema public from anon, public;
revoke all on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;

do $$
declare
  rel text;
begin
  for rel in
    select format('%I.%I', n.nspname, c.relname)
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
  loop
    execute format('alter table %s force row level security', rel);
  end loop;
end
$$;

insert into public.schema_meta (version) values ('20261020120000')
on conflict (version) do nothing;
-- Reference pack: Hafs / Madinah. Generated from src/modules/quran/reference.json
insert into public.quran_surahs (number, name_ar, name_fr, ayah_count) values
(1, 'الفاتحة', 'Al-Fatiha', 7),
(2, 'البقرة', 'Al-Baqara', 286),
(3, 'آل عمران', 'Al Imran', 200),
(4, 'النساء', 'An-Nisa', 176),
(5, 'المائدة', 'Al-Ma''ida', 120),
(6, 'الأنعام', 'Al-An''am', 165),
(7, 'الأعراف', 'Al-A''raf', 206),
(8, 'الأنفال', 'Al-Anfal', 75),
(9, 'التوبة', 'At-Tawba', 129),
(10, 'يونس', 'Yunus', 109),
(11, 'هود', 'Hud', 123),
(12, 'يوسف', 'Yusuf', 111),
(13, 'الرعد', 'Ar-Ra''d', 43),
(14, 'إبراهيم', 'Ibrahim', 52),
(15, 'الحجر', 'Al-Hijr', 99),
(16, 'النحل', 'An-Nahl', 128),
(17, 'الإسراء', 'Al-Isra', 111),
(18, 'الكهف', 'Al-Kahf', 110),
(19, 'مريم', 'Maryam', 98),
(20, 'طه', 'Ta-Ha', 135),
(21, 'الأنبياء', 'Al-Anbiya', 112),
(22, 'الحج', 'Al-Hajj', 78),
(23, 'المؤمنون', 'Al-Mu''minun', 118),
(24, 'النور', 'An-Nur', 64),
(25, 'الفرقان', 'Al-Furqan', 77),
(26, 'الشعراء', 'Ash-Shu''ara', 227),
(27, 'النمل', 'An-Naml', 93),
(28, 'القصص', 'Al-Qasas', 88),
(29, 'العنكبوت', 'Al-Ankabut', 69),
(30, 'الروم', 'Ar-Rum', 60),
(31, 'لقمان', 'Luqman', 34),
(32, 'السجدة', 'As-Sajda', 30),
(33, 'الأحزاب', 'Al-Ahzab', 73),
(34, 'سبأ', 'Saba', 54),
(35, 'فاطر', 'Fatir', 45),
(36, 'يس', 'Ya-Sin', 83),
(37, 'الصافات', 'As-Saffat', 182),
(38, 'ص', 'Sad', 88),
(39, 'الزمر', 'Az-Zumar', 75),
(40, 'غافر', 'Ghafir', 85),
(41, 'فصلت', 'Fussilat', 54),
(42, 'الشورى', 'Ash-Shura', 53),
(43, 'الزخرف', 'Az-Zukhruf', 89),
(44, 'الدخان', 'Ad-Dukhan', 59),
(45, 'الجاثية', 'Al-Jathiya', 37),
(46, 'الأحقاف', 'Al-Ahqaf', 35),
(47, 'محمد', 'Muhammad', 38),
(48, 'الفتح', 'Al-Fath', 29),
(49, 'الحجرات', 'Al-Hujurat', 18),
(50, 'ق', 'Qaf', 45),
(51, 'الذاريات', 'Adh-Dhariyat', 60),
(52, 'الطور', 'At-Tur', 49),
(53, 'النجم', 'An-Najm', 62),
(54, 'القمر', 'Al-Qamar', 55),
(55, 'الرحمن', 'Ar-Rahman', 78),
(56, 'الواقعة', 'Al-Waqi''a', 96),
(57, 'الحديد', 'Al-Hadid', 29),
(58, 'المجادلة', 'Al-Mujadala', 22),
(59, 'الحشر', 'Al-Hashr', 24),
(60, 'الممتحنة', 'Al-Mumtahanah', 13),
(61, 'الصف', 'As-Saff', 14),
(62, 'الجمعة', 'Al-Jumu''a', 11),
(63, 'المنافقون', 'Al-Munafiqun', 11),
(64, 'التغابن', 'At-Taghabun', 18),
(65, 'الطلاق', 'At-Talaq', 12),
(66, 'التحريم', 'At-Tahrim', 12),
(67, 'الملك', 'Al-Mulk', 30),
(68, 'القلم', 'Al-Qalam', 52),
(69, 'الحاقة', 'Al-Haqqah', 52),
(70, 'المعارج', 'Al-Ma''arij', 44),
(71, 'نوح', 'Nuh', 28),
(72, 'الجن', 'Al-Jinn', 28),
(73, 'المزمل', 'Al-Muzzammil', 20),
(74, 'المدثر', 'Al-Muddaththir', 56),
(75, 'القيامة', 'Al-Qiyamah', 40),
(76, 'الإنسان', 'Al-Insan', 31),
(77, 'المرسلات', 'Al-Mursalat', 50),
(78, 'النبأ', 'An-Naba', 40),
(79, 'النازعات', 'An-Nazi''at', 46),
(80, 'عبس', 'Abasa', 42),
(81, 'التكوير', 'At-Takwir', 29),
(82, 'الانفطار', 'Al-Infitar', 19),
(83, 'المطففين', 'Al-Mutaffifin', 36),
(84, 'الانشقاق', 'Al-Inshiqaq', 25),
(85, 'البروج', 'Al-Buruj', 22),
(86, 'الطارق', 'At-Tariq', 17),
(87, 'الأعلى', 'Al-A''la', 19),
(88, 'الغاشية', 'Al-Ghashiyah', 26),
(89, 'الفجر', 'Al-Fajr', 30),
(90, 'البلد', 'Al-Balad', 20),
(91, 'الشمس', 'Ash-Shams', 15),
(92, 'الليل', 'Al-Layl', 21),
(93, 'الضحى', 'Ad-Duha', 11),
(94, 'الشرح', 'Ash-Sharh', 8),
(95, 'التين', 'At-Tin', 8),
(96, 'العلق', 'Al-Alaq', 19),
(97, 'القدر', 'Al-Qadr', 5),
(98, 'البينة', 'Al-Bayyinah', 8),
(99, 'الزلزلة', 'Az-Zalzalah', 8),
(100, 'العاديات', 'Al-Adiyat', 11),
(101, 'القارعة', 'Al-Qari''ah', 11),
(102, 'التكاثر', 'At-Takathur', 8),
(103, 'العصر', 'Al-Asr', 3),
(104, 'الهمزة', 'Al-Humazah', 9),
(105, 'الفيل', 'Al-Fil', 5),
(106, 'قريش', 'Quraysh', 4),
(107, 'الماعون', 'Al-Ma''un', 7),
(108, 'الكوثر', 'Al-Kawthar', 3),
(109, 'الكافرون', 'Al-Kafirun', 6),
(110, 'النصر', 'An-Nasr', 3),
(111, 'المسد', 'Al-Masad', 5),
(112, 'الإخلاص', 'Al-Ikhlas', 4),
(113, 'الفلق', 'Al-Falaq', 5),
(114, 'الناس', 'An-Nas', 6)
on conflict (number) do nothing;
insert into public.quran_hizbs (number, start_surah, start_ayah, end_surah, end_ayah) values
(1, 1, 1, 2, 74),
(2, 2, 75, 2, 141),
(3, 2, 142, 2, 202),
(4, 2, 203, 2, 252),
(5, 2, 253, 3, 14),
(6, 3, 15, 3, 92),
(7, 3, 93, 3, 170),
(8, 3, 171, 4, 23),
(9, 4, 24, 4, 87),
(10, 4, 88, 4, 147),
(11, 4, 148, 5, 26),
(12, 5, 27, 5, 81),
(13, 5, 82, 6, 35),
(14, 6, 36, 6, 110),
(15, 6, 111, 6, 165),
(16, 7, 1, 7, 87),
(17, 7, 88, 7, 170),
(18, 7, 171, 8, 40),
(19, 8, 41, 9, 33),
(20, 9, 34, 9, 92),
(21, 9, 93, 10, 25),
(22, 10, 26, 11, 5),
(23, 11, 6, 11, 83),
(24, 11, 84, 12, 52),
(25, 12, 53, 13, 18),
(26, 13, 19, 14, 52),
(27, 15, 1, 16, 50),
(28, 16, 51, 16, 128),
(29, 17, 1, 17, 98),
(30, 17, 99, 18, 74),
(31, 18, 75, 19, 98),
(32, 20, 1, 20, 135),
(33, 21, 1, 21, 112),
(34, 22, 1, 22, 78),
(35, 23, 1, 24, 20),
(36, 24, 21, 25, 20),
(37, 25, 21, 26, 110),
(38, 26, 111, 27, 55),
(39, 27, 56, 28, 50),
(40, 28, 51, 29, 45),
(41, 29, 46, 31, 21),
(42, 31, 22, 33, 30),
(43, 33, 31, 34, 23),
(44, 34, 24, 36, 27),
(45, 36, 28, 37, 144),
(46, 37, 145, 39, 31),
(47, 39, 32, 40, 40),
(48, 40, 41, 41, 46),
(49, 41, 47, 43, 23),
(50, 43, 24, 45, 37),
(51, 46, 1, 48, 17),
(52, 48, 18, 51, 30),
(53, 51, 31, 54, 55),
(54, 55, 1, 57, 29),
(55, 58, 1, 61, 14),
(56, 62, 1, 66, 12),
(57, 67, 1, 71, 28),
(58, 72, 1, 77, 50),
(59, 78, 1, 86, 17),
(60, 87, 1, 114, 6)
on conflict (number) do nothing;
