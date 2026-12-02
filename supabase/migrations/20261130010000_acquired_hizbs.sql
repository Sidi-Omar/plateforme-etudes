-- 1.2.5: optional prior acquired hizbs on the learner (count + direction),
-- and the centre revision delay if the 1.2.3 column is still missing.
-- Additive only. No data rewritten. Existing "acquis avant inscription"
-- rows in quran_evaluations are left untouched.

alter table public.center_config
  add column if not exists revision_delay_days integer not null default 30;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'center_config_revision_delay_days_check'
  ) then
    alter table public.center_config
      add constraint center_config_revision_delay_days_check
      check (revision_delay_days >= 1);
  end if;
end
$$;

comment on column public.center_config.revision_delay_days is
  'Days after which a learned hizb is due for revision. Default 30. Editable by the director in Configuration.';

alter table public.learners
  add column if not exists acquired_hizbs integer;

alter table public.learners
  add column if not exists acquired_direction text not null default 'desc';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'learners_acquired_hizbs_check'
  ) then
    alter table public.learners
      add constraint learners_acquired_hizbs_check
      check (acquired_hizbs is null or (acquired_hizbs between 0 and 60));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'learners_acquired_direction_check'
  ) then
    alter table public.learners
      add constraint learners_acquired_direction_check
      check (acquired_direction in ('asc', 'desc'));
  end if;
end
$$;

comment on column public.learners.acquired_hizbs is
  'Optional count of hizbs already acquired at enrollment (0–60). Does not insert evaluation rows.';
comment on column public.learners.acquired_direction is
  'How those acquired hizbs are counted: desc = from 60 toward 1 (usual), asc = from 1 toward 60.';

insert into public.schema_meta (version) values ('20261130010000')
on conflict (version) do nothing;
