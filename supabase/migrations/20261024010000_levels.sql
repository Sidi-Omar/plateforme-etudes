-- Levels and exams. An exam is one quran_evaluations row of kind exam.
-- Do not edit migrations already applied on the hosted project.

insert into public.evaluation_kinds (code, label_fr, label_ar) values
  ('exam', 'Examen', 'امتحان')
on conflict (code) do nothing;

create table public.level_tiers (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments (id) on delete cascade,
  sort_order int not null,
  min_hizbs int not null check (min_hizbs >= 0),
  label_fr text not null,
  label_ar text not null,
  unique (establishment_id, sort_order),
  constraint level_tiers_establishment_identity unique (establishment_id, id)
);

comment on table public.level_tiers is
  'Bands of one establishment. The reached tier is the band with the greatest min_hizbs that does not exceed the count of fully validated hizbs.';

create table public.level_settings (
  establishment_id uuid primary key references public.establishments (id) on delete cascade,
  pass_min_value int not null default 4
);

comment on table public.level_settings is
  'Minimum grade value that makes an exam successful. 4 matches Bien or better on the seeded scale.';

alter table public.quran_evaluations
  add column level_tier_id uuid;

alter table public.quran_evaluations
  add constraint evaluations_tier_same_est_fk
  foreign key (establishment_id, level_tier_id)
  references public.level_tiers (establishment_id, id);

alter table public.quran_evaluations
  alter column portion_mode drop not null;

alter table public.quran_evaluations
  drop constraint if exists quran_evaluations_portion_mode_check;

alter table public.quran_evaluations
  drop constraint if exists evaluation_portion;

alter table public.quran_evaluations
  add constraint quran_evaluations_portion_mode_check
  check (portion_mode is null or portion_mode in ('athman', 'ayah'));

alter table public.quran_evaluations
  add constraint evaluation_portion check (
    (
      kind = 'exam'
      and portion_mode is null
      and unit_denominator is null
      and unit_start is null
      and unit_end is null
      and surah_start is null
      and ayah_start is null
      and surah_end is null
      and ayah_end is null
      and level_tier_id is not null
    )
    or (
      kind is distinct from 'exam'
      and level_tier_id is null
      and (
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
    )
  );

create index evaluations_exam_learner_idx
  on public.quran_evaluations (learner_id, evaluated_on desc)
  where kind = 'exam';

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

  insert into public.level_tiers (establishment_id, sort_order, min_hizbs, label_fr, label_ar)
  select est, v.sort_order, v.min_hizbs, v.label_fr, v.label_ar
  from (
    values
      (1, 0, 'Moins de 5', 'أقل من 5'),
      (2, 5, '5 à 10', '5 إلى 10'),
      (3, 10, '10 à 15', '10 إلى 15'),
      (4, 15, '15 et plus', '15 فأكثر')
  ) as v(sort_order, min_hizbs, label_fr, label_ar)
  where not exists (
    select 1 from public.level_tiers t
    where t.establishment_id = est and t.sort_order = v.sort_order
  );

  insert into public.level_settings (establishment_id, pass_min_value)
  values (est, 4)
  on conflict (establishment_id) do nothing;
end;
$$;

revoke all on function private.seed_center_pedagogy(uuid) from public, anon, authenticated;

do $$
declare
  est uuid;
begin
  for est in select id from public.establishments loop
    perform private.seed_center_pedagogy(est);
  end loop;
end $$;

alter table public.level_tiers enable row level security;
alter table public.level_settings enable row level security;
alter table public.level_tiers force row level security;
alter table public.level_settings force row level security;

create policy level_tiers_select on public.level_tiers
for select to authenticated
using (
  private.is_super_admin()
  or establishment_id = private.current_establishment_id()
);

create policy level_tiers_insert on public.level_tiers
for insert to authenticated
with check (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);

create policy level_tiers_update on public.level_tiers
for update to authenticated
using (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
)
with check (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);

create policy level_tiers_delete on public.level_tiers
for delete to authenticated
using (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);

create policy level_settings_select on public.level_settings
for select to authenticated
using (
  private.is_super_admin()
  or establishment_id = private.current_establishment_id()
);

create policy level_settings_insert on public.level_settings
for insert to authenticated
with check (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);

create policy level_settings_update on public.level_settings
for update to authenticated
using (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
)
with check (
  private.in_establishment(establishment_id)
  and private.current_role() in ('center_admin', 'super_admin')
);

drop policy if exists evaluations_insert on public.quran_evaluations;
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
    or (
      private.current_role() = 'teacher'
      and kind = 'exam'
      and session_id is null
    )
  )
);

revoke all on table public.level_tiers from public, anon, authenticated;
revoke all on table public.level_settings from public, anon, authenticated;
grant select, insert, update, delete on table public.level_tiers to authenticated;
grant select, insert, update on table public.level_settings to authenticated;

insert into public.schema_meta (version) values ('20261024010000')
on conflict (version) do nothing;
