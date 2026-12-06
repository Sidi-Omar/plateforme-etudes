-- 1.6.2: « présent, n'a pas récité ». A learner's answer for a session is complete when they are marked absent, or
-- present with at least one recitation (new or revision), or present with this flag. Additive: one column with a
-- default, nothing else changes.

alter table public.attendance_marks add column if not exists no_recitation boolean not null default false;

comment on column public.attendance_marks.no_recitation is
  'Present at the session but did not recite (neither new memorisation nor revision). Completes the learner''s answer for the session.';

insert into public.schema_meta (version) values ('20261207010000')
on conflict (version) do nothing;
