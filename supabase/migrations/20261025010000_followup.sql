-- Follow-up rules for one establishment: stale revisions, struggling learners, absence streaks.
-- Do not edit migrations already applied on the hosted project.

alter table public.level_settings
  add column revision_stale_days int not null default 30 check (revision_stale_days >= 1),
  add column redo_ratio_percent int not null default 30 check (redo_ratio_percent between 1 and 100),
  add column absence_ratio_percent int not null default 30 check (absence_ratio_percent between 1 and 100),
  add column absence_streak int not null default 3 check (absence_streak >= 1);

comment on column public.level_settings.revision_stale_days is
  'Memorized hizbs with no revision for this many days are listed. Default 30.';
comment on column public.level_settings.redo_ratio_percent is
  'A learner is struggling when the share of non-validating grades in the period is above this percent.';
comment on column public.level_settings.absence_ratio_percent is
  'A learner is struggling when the share of absences in the period is above this percent. Excused marks stay out.';
comment on column public.level_settings.absence_streak is
  'Alert when the learner is absent this many sessions in a row. Default 3.';

insert into public.schema_meta (version) values ('20261025010000')
on conflict (version) do nothing;
