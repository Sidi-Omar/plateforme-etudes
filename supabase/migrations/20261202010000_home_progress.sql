-- 1.5.0: « Avancement » tab of the personal link (/r/…).
-- The same token that lets a family declare home revisions now also shows the learner's progress,
-- read-only. Additive: one new function, no table or column change.

create or replace function public.home_progress_for_token(token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  link record;
  accepted boolean;
  learner record;
  delay int;
  recitations jsonb;
begin
  -- Do not bump the hourly counter: the page already called home_revision_lookup.
  select * into link from private.home_link_status(token);
  if link.status is distinct from 'ok' then
    return jsonb_build_object('status', coalesce(link.status, 'invalid'));
  end if;

  select k.consent_at is not null into accepted
  from public.home_revision_links k
  where k.learner_id = link.learner_id;
  if not coalesce(accepted, false) then
    return jsonb_build_object('status', 'consent');
  end if;

  select l.establishment_id, l.acquired_hizbs, l.acquired_direction, l.pace_denominator
    into learner
  from public.learners l
  where l.id = link.learner_id;

  select c.revision_delay_days into delay
  from public.center_config c
  where c.establishment_id = learner.establishment_id;

  -- Same rows as the staff « Avancement » tab: lessons and revisions graded in class, newest first.
  select coalesce(jsonb_agg(to_jsonb(r) order by r.evaluated_on desc, r.created_at desc), '[]'::jsonb)
    into recitations
  from (
    select e.id, e.evaluated_on, e.created_at, e.kind::text as kind, e.portion_mode, e.unit_denominator,
           e.unit_start, e.unit_end, e.unit_parts, e.surah_start, e.ayah_start, e.surah_end, e.ayah_end,
           e.cancelled_at, g.label_fr, g.label_ar, g.validates, g.value as grade_value
    from public.quran_evaluations e
    join public.evaluation_grades g on g.id = e.grade_id
    where e.learner_id = link.learner_id
      and e.declared_at_home = false
      and e.kind in ('new', 'revision')
  ) r;

  return jsonb_build_object(
    'status', 'ok',
    'establishment_id', learner.establishment_id,
    'acquired_hizbs', learner.acquired_hizbs,
    'acquired_direction', learner.acquired_direction,
    'pace_denominator', learner.pace_denominator,
    'revision_delay_days', delay,
    'recitations', recitations
  );
end;
$$;

revoke all on function public.home_progress_for_token(text) from public;
grant execute on function public.home_progress_for_token(text) to anon, authenticated;

comment on function public.home_progress_for_token(text) is
  'SECURITY DEFINER on purpose, executable by anon and authenticated. Read-only progress of the learner bound to the token (sha256, 64 hex): acquired hizbs, pace, revision delay and graded class recitations. Invalid, revoked or disabled tokens and links without consent return only a status. search_path is empty and every relation is schema-qualified.';

insert into public.schema_meta (version) values ('20261202010000')
on conflict (version) do nothing;
