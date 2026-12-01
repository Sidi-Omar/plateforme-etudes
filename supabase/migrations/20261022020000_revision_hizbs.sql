-- A revision is one row per hizb. New memorization stays one row per session.

drop index if exists public.quran_evaluations_one_per_session;

create unique index quran_evaluations_one_new_per_session
  on public.quran_evaluations (session_id, learner_id)
  where session_id is not null and kind = 'new';

create unique index quran_evaluations_one_revision_hizb
  on public.quran_evaluations (session_id, learner_id, unit_start)
  where session_id is not null and kind = 'revision';

insert into public.schema_meta (version) values ('20261022020000')
on conflict (version) do nothing;
