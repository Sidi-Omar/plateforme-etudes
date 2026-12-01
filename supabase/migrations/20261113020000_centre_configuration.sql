-- 1.2.0 (lot B): configuration of a centre, named fees, teacher attendance. Replayable.
--
-- EX-08 « الإعدادات / Configuration » tab of the centre (director and super admin):
--   * center_config.rest_weekdays: weekly rest days (0 = Sunday … 6 = Saturday), Sunday by default.
--   * center_rest_dates: specific rest dates (public holidays…).
--   * schedule_frequencies: planning frequency of a circle (group_id) or of a teacher (teacher_id).
--     per_week null = every day except the rest days; 1..7 = N times a week. No row = every day.
-- EX-06.1-6.3 fee_tiers: named fees of a centre (Standard 100, Familial 75…). learners.fee_tier_id:
--   the learner's fee; while set, learners.monthly_fee_mad follows the amount of the fee
--   (individual billing only), also when the director changes the amount later.
-- EX-04 teacher_attendance: present / absent of a teacher for a day, marked by the direction.
-- RLS: read by the members of the centre (and the super admin); written by the director of the
-- centre and the super admin (same rule as level_tiers / level_settings).

create table if not exists public.center_config (
  establishment_id uuid primary key references public.establishments (id) on delete cascade,
  rest_weekdays smallint[] not null default '{0}',
  updated_at timestamptz not null default now()
);

create table if not exists public.center_rest_dates (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  on_date date not null,
  label text,
  unique (establishment_id, on_date)
);

create table if not exists public.schedule_frequencies (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  group_id uuid references public.groups (id) on delete cascade,
  teacher_id uuid references public.profiles (id) on delete cascade,
  per_week smallint check (per_week is null or per_week between 1 and 7),
  updated_at timestamptz not null default now(),
  check ((group_id is null) <> (teacher_id is null))
);
create unique index if not exists schedule_frequencies_group on public.schedule_frequencies (group_id) where group_id is not null;
create unique index if not exists schedule_frequencies_teacher on public.schedule_frequencies (establishment_id, teacher_id) where teacher_id is not null;

create table if not exists public.fee_tiers (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  label_fr text not null check (length(btrim(label_fr)) > 0),
  label_ar text,
  amount_mad numeric(10, 2) not null default 0 check (amount_mad >= 0),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists fee_tiers_establishment on public.fee_tiers (establishment_id);

alter table public.learners add column if not exists fee_tier_id uuid references public.fee_tiers (id) on delete set null;

create table if not exists public.teacher_attendance (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  on_date date not null,
  present boolean not null,
  marked_by uuid default auth.uid(),
  marked_at timestamptz not null default now(),
  unique (teacher_id, on_date)
);

-- ---------------------------------------------------------------- fee follows the named fee
create or replace function private.learner_fee_from_tier()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_amount numeric(10, 2);
begin
  if new.fee_tier_id is not null and new.billing_mode = 'individual'
     and (tg_op = 'INSERT' or new.fee_tier_id is distinct from old.fee_tier_id
          or new.monthly_fee_mad is distinct from old.monthly_fee_mad
          or new.billing_mode is distinct from old.billing_mode) then
    select t.amount_mad into v_amount from public.fee_tiers t
     where t.id = new.fee_tier_id and t.establishment_id = new.establishment_id;
    if v_amount is null then
      new.fee_tier_id := null;
    else
      new.monthly_fee_mad := v_amount;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.learner_fee_from_tier() from public, anon, authenticated;

drop trigger if exists learner_fee_from_tier on public.learners;
create trigger learner_fee_from_tier
  before insert or update on public.learners
  for each row execute function private.learner_fee_from_tier();

create or replace function private.fee_tier_amount_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.amount_mad is distinct from old.amount_mad then
    update public.learners
       set monthly_fee_mad = new.amount_mad
     where fee_tier_id = new.id and billing_mode = 'individual';
  end if;
  return new;
end;
$$;

revoke all on function private.fee_tier_amount_changed() from public, anon, authenticated;

drop trigger if exists fee_tier_amount_changed on public.fee_tiers;
create trigger fee_tier_amount_changed
  after update of amount_mad on public.fee_tiers
  for each row execute function private.fee_tier_amount_changed();

-- ---------------------------------------------------------------- RLS
do $$
declare
  t text;
begin
  foreach t in array array['center_config', 'center_rest_dates', 'schedule_frequencies', 'fee_tiers', 'teacher_attendance'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (private.is_super_admin() or establishment_id = private.current_establishment_id())',
      t || '_select', t);
    -- one policy per command (no overlapping select policies)
    execute format('drop policy if exists %I on public.%I', t || '_write', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (private.in_establishment(establishment_id) and private.current_role() in (''center_admin'', ''super_admin''))',
      t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (private.in_establishment(establishment_id) and private.current_role() in (''center_admin'', ''super_admin'')) with check (private.in_establishment(establishment_id) and private.current_role() in (''center_admin'', ''super_admin''))',
      t || '_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (private.in_establishment(establishment_id) and private.current_role() in (''center_admin'', ''super_admin''))',
      t || '_delete', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('revoke all on table public.%I from anon', t);
  end loop;
end $$;

insert into public.schema_meta (version) values ('20261113020000')
on conflict (version) do nothing;
