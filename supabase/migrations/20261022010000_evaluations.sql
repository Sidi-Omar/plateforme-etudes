-- Session sheet: one active halaqa per learner, grades, and extensible recitations.
-- Do not edit migrations already applied on the hosted project.
-- An exam is a later row in evaluation_kinds, not a new table.

alter table public.learners
  add column pace_denominator smallint not null default 8
  check (pace_denominator in (8, 16));

comment on column public.learners.pace_denominator is
  '8 = one thumn per recitation, 16 = one sixteenth of a hizb.';

-- History of halaqa membership. left_on is the first day the learner is no longer in the group.
alter table public.group_members add column id uuid;
update public.group_members set id = gen_random_uuid() where id is null;
alter table public.group_members alter column id set default gen_random_uuid();
alter table public.group_members alter column id set not null;
alter table public.group_members drop constraint group_members_pkey;
alter table public.group_members add constraint group_members_pkey primary key (id);
alter table public.group_members add column left_on date;
alter table public.group_members
  add constraint group_members_span check (left_on is null or left_on >= joined_on);

with ranked as (
  select id, row_number() over (partition by learner_id order by joined_on desc, group_id) as n
  from public.group_members
  where left_on is null
)
update public.group_members gm
set left_on = gm.joined_on
from ranked r
where gm.id = r.id and r.n > 1;

create unique index group_members_one_active
  on public.group_members (learner_id)
  where left_on is null;

create table public.evaluation_kinds (
  code text primary key,
  label_fr text not null,
  label_ar text not null
);

comment on table public.evaluation_kinds is
  'Recitation kinds. Adding an exam later is an insert of code exam, without a schema change.';

insert into public.evaluation_kinds (code, label_fr, label_ar) values
  ('new', 'Nouvelle mémorisation', 'حفظ جديد'),
  ('revision', 'Révision', 'مراجعة');

create table public.evaluation_grades (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  sort_order int not null,
  value int not null,
  label_fr text not null,
  label_ar text not null,
  validates boolean not null,
  unique (establishment_id, sort_order),
  constraint evaluation_grades_establishment_identity unique (establishment_id, id)
);

create table public.quran_evaluations (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  learner_id uuid not null references public.learners (id) on delete cascade,
  session_id uuid references public.class_sessions (id) on delete cascade,
  teacher_id uuid references public.profiles (id) on delete set null,
  evaluated_on date not null,
  kind text not null references public.evaluation_kinds (code),
  portion_mode text not null check (portion_mode in ('athman', 'ayah')),
  unit_denominator smallint,
  unit_start int,
  unit_end int,
  surah_start int,
  ayah_start int,
  surah_end int,
  ayah_end int,
  grade_id uuid not null,
  comment text,
  created_at timestamptz not null default now(),
  constraint evaluation_portion check (
    (
      portion_mode = 'athman'
      and unit_denominator in (8, 16)
      and unit_start between 1 and (60 * unit_denominator)
      and unit_end between unit_start and (60 * unit_denominator)
      and surah_start is null
      and ayah_start is null
      and surah_end is null
      and ayah_end is null
    )
    or (
      portion_mode = 'ayah'
      and unit_denominator is null
      and unit_start is null
      and unit_end is null
      and surah_start between 1 and 114
      and surah_end between 1 and 114
      and ayah_start >= 1
      and ayah_end >= 1
      and (surah_start, ayah_start) <= (surah_end, ayah_end)
    )
  )
);

create unique index quran_evaluations_one_per_session
  on public.quran_evaluations (session_id, learner_id)
  where session_id is not null;

alter table public.quran_evaluations
  add constraint evaluations_learner_same_est_fk
  foreign key (establishment_id, learner_id)
  references public.learners (establishment_id, id)
  on delete cascade;

alter table public.quran_evaluations
  add constraint evaluations_session_same_est_fk
  foreign key (establishment_id, session_id)
  references public.class_sessions (establishment_id, id)
  on delete cascade;

alter table public.quran_evaluations
  add constraint evaluations_teacher_same_est_fk
  foreign key (establishment_id, teacher_id)
  references public.profiles (establishment_id, id)
  on delete set null (teacher_id);

alter table public.quran_evaluations
  add constraint evaluations_grade_same_est_fk
  foreign key (establishment_id, grade_id)
  references public.evaluation_grades (establishment_id, id);

create index evaluations_learner_idx on public.quran_evaluations (learner_id, evaluated_on desc);
create index evaluations_session_idx on public.quran_evaluations (session_id);
create index evaluations_grade_idx on public.quran_evaluations (grade_id);
create index evaluations_teacher_idx on public.quran_evaluations (teacher_id);
create index evaluations_establishment_idx on public.quran_evaluations (establishment_id);
create index evaluation_grades_establishment_idx on public.evaluation_grades (establishment_id);

-- Visibility follows the learner's current halaqa, not the halaqa where the row was written.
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
              and gm.left_on is null
              and g.teacher_id = p.id
          )
        )
      )
  )
$$;

create or replace function public.sync_attendance()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  sess_est uuid;
  sess_group uuid;
  sess_date date;
begin
  select establishment_id, group_id, session_date
    into sess_est, sess_group, sess_date
  from public.class_sessions where id = new.session_id;
  if sess_est is null then
    raise exception 'session not found';
  end if;
  if not exists (
    select 1 from public.group_members gm
    where gm.group_id = sess_group
      and gm.learner_id = new.learner_id
      and gm.joined_on <= sess_date
      and (gm.left_on is null or gm.left_on > sess_date)
  ) then
    raise exception 'learner not in group';
  end if;
  new.establishment_id := sess_est;
  return new;
end;
$$;

revoke all on function public.sync_attendance() from public, anon, authenticated;

create or replace function public.sync_evaluation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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
  if new.session_id is not null then
    select group_id, session_date into sess_group, sess_date
    from public.class_sessions where id = new.session_id;
    if sess_group is null then
      raise exception 'session not found';
    end if;
    if not exists (
      select 1 from public.group_members gm
      where gm.group_id = sess_group
        and gm.learner_id = new.learner_id
        and gm.joined_on <= sess_date
        and (gm.left_on is null or gm.left_on > sess_date)
    ) then
      raise exception 'learner not in group';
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
      raise exception 'invalid_portion';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.sync_evaluation() from public, anon, authenticated;

drop trigger if exists evaluations_sync on public.quran_evaluations;
create trigger evaluations_sync
before insert or update on public.quran_evaluations
for each row execute function public.sync_evaluation();

-- Name of a halaqa the caller may mention because they teach it or currently follow one of its former learners.
create or replace function private.group_label(gid uuid)
returns table (name text, name_ar text)
language sql
stable
security definer
set search_path = public
as $$
  select g.name, g.name_ar
  from public.groups g
  where g.id = gid
    and (
      private.is_super_admin()
      or exists (
        select 1
        from public.profiles p
        where p.id = (select auth.uid())
          and p.active
          and p.establishment_id = g.establishment_id
          and (
            p.role = 'center_admin'
            or g.teacher_id = p.id
            or exists (
              select 1
              from public.group_members gm
              where gm.group_id = g.id
                and private.can_view_learner(gm.learner_id)
            )
          )
      )
    )
$$;

revoke all on function private.group_label(uuid) from public, anon;
grant execute on function private.group_label(uuid) to authenticated;

create or replace function private.seed_center_pedagogy(est uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.evaluation_grades (establishment_id, sort_order, value, label_fr, label_ar, validates)
  select est, v.sort_order, v.value, v.label_fr, v.label_ar, v.validates
  from (
    values
      (1, 5, 'Très bien', 'ممتاز', true),
      (2, 4, 'Bien', 'جيد', true),
      (3, 3, 'Plutôt bien', 'حسن', true),
      (4, 2, 'Moyen', 'متوسط', true),
      (5, 1, 'À refaire', 'يعاد', false)
  ) as v(sort_order, value, label_fr, label_ar, validates)
  where not exists (
    select 1 from public.evaluation_grades g
    where g.establishment_id = est and g.sort_order = v.sort_order
  );
end;
$$;

revoke all on function private.seed_center_pedagogy(uuid) from public, anon, authenticated;

create or replace function public.seed_pedagogy_for_center()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform private.seed_center_pedagogy(new.id);
  return new;
end;
$$;

revoke all on function public.seed_pedagogy_for_center() from public, anon, authenticated;

drop trigger if exists establishments_pedagogy on public.establishments;
create trigger establishments_pedagogy
after insert on public.establishments
for each row execute function public.seed_pedagogy_for_center();

do $$
declare
  est uuid;
begin
  for est in select id from public.establishments loop
    perform private.seed_center_pedagogy(est);
  end loop;
end $$;

drop policy if exists learners_select on public.learners;
create policy learners_select on public.learners
for select to authenticated
using (
  private.is_super_admin()
  or (
    establishment_id = private.current_establishment_id()
    and (
      private.current_role() = 'center_admin'
      or (
        private.current_role() = 'teacher'
        and exists (
          select 1
          from public.group_members gm
          join public.groups g on g.id = gm.group_id
          where gm.learner_id = learners.id
            and gm.left_on is null
            and g.teacher_id = (select auth.uid())
        )
      )
    )
  )
);

drop policy if exists members_select on public.group_members;
create policy members_select on public.group_members
for select to authenticated
using (
  private.is_super_admin()
  or (
    establishment_id = private.current_establishment_id()
    and private.current_role() = 'center_admin'
  )
  or private.can_view_learner(learner_id)
  or (
    left_on is null
    and exists (
      select 1
      from public.groups g
      where g.id = group_members.group_id
        and g.teacher_id = (select auth.uid())
    )
  )
);

drop policy if exists sessions_select on public.class_sessions;
create policy sessions_select on public.class_sessions
for select to authenticated
using (
  private.is_super_admin()
  or private.teaches_group(group_id)
  or exists (
    select 1
    from public.group_members gm
    where gm.group_id = class_sessions.group_id
      and gm.joined_on <= class_sessions.session_date
      and (gm.left_on is null or gm.left_on > class_sessions.session_date)
      and private.can_view_learner(gm.learner_id)
  )
);

drop policy if exists attendance_select on public.attendance_marks;
create policy attendance_select on public.attendance_marks
for select to authenticated
using (private.can_view_learner(learner_id));

drop policy if exists attendance_update on public.attendance_marks;
create policy attendance_update on public.attendance_marks
for update to authenticated
using (
  private.can_view_learner(learner_id)
  and exists (
    select 1 from public.class_sessions s
    where s.id = session_id and private.teaches_group(s.group_id)
  )
)
with check (
  private.can_view_learner(learner_id)
  and exists (
    select 1 from public.class_sessions s
    where s.id = session_id and private.teaches_group(s.group_id)
  )
);

drop policy if exists memo_delete on public.quran_memorization_logs;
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
    and private.can_view_learner(learner_id)
  )
);

alter table public.evaluation_kinds enable row level security;
alter table public.evaluation_grades enable row level security;
alter table public.quran_evaluations enable row level security;
alter table public.evaluation_kinds force row level security;
alter table public.evaluation_grades force row level security;
alter table public.quran_evaluations force row level security;

create policy evaluation_kinds_select on public.evaluation_kinds
for select to authenticated
using (true);

create policy evaluation_grades_select on public.evaluation_grades
for select to authenticated
using (
  private.is_super_admin()
  or establishment_id = private.current_establishment_id()
);
create policy evaluation_grades_insert on public.evaluation_grades
for insert to authenticated
with check (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);
create policy evaluation_grades_update on public.evaluation_grades
for update to authenticated
using (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
)
with check (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);
create policy evaluation_grades_delete on public.evaluation_grades
for delete to authenticated
using (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);

create policy evaluations_select on public.quran_evaluations
for select to authenticated
using (private.can_view_learner(learner_id));

create policy evaluations_insert on public.quran_evaluations
for insert to authenticated
with check (
  private.can_view_learner(learner_id)
  and (
    private.current_role() in ('center_admin', 'super_admin')
    or (
      private.current_role() = 'teacher'
      and session_id is not null
      and exists (
        select 1 from public.class_sessions s
        where s.id = session_id
          and private.teaches_group(s.group_id)
      )
    )
  )
);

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
  )
);

create policy evaluations_delete on public.quran_evaluations
for delete to authenticated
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
  )
);

revoke all on table public.evaluation_kinds from public, anon, authenticated;
revoke all on table public.evaluation_grades from public, anon, authenticated;
revoke all on table public.quran_evaluations from public, anon, authenticated;
grant select on table public.evaluation_kinds to authenticated;
grant select, insert, update, delete on table public.evaluation_grades to authenticated;
grant select, insert, update, delete on table public.quran_evaluations to authenticated;

insert into public.schema_meta (version) values ('20261022010000')
on conflict (version) do nothing;
