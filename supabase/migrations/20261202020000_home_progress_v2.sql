-- 1.5.0 (2): personal link (/r/…), second step. Replaces home_progress_for_token (20261202010000) to add
-- presence and grades of the last 30 days and home-revision days per hizb, and adds
-- declare_home_revision_units (quarter / half / whole hizb picked on the map).
-- A separate migration so a database that already ran 20261202010000 is upgraded too.
-- Additive: functions only, no table or column change.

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
  facts jsonb;
  scale jsonb;
  home_days jsonb;
  tz text;
  today date;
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

  select e.timezone into tz from public.establishments e where e.id = learner.establishment_id;
  today := (now() at time zone coalesce(tz, 'Africa/Casablanca'))::date;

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

  -- Presence facts of the last 31 days, same rows as the staff statistics (stats-queries FACTS_SQL):
  -- one row per session of a circle the learner belonged to that day; the page applies presenceLines().
  select coalesce(jsonb_agg(to_jsonb(f)), '[]'::jsonb)
    into facts
  from (
    select s.id as session_id, s.session_date, am.status::text as status,
           (s.cancelled_at is not null) as cancelled,
           (exists (select 1 from public.attendance_marks x where x.session_id = s.id)
            or exists (select 1 from public.quran_evaluations e where e.session_id = s.id and e.cancelled_at is null)) as held
    from public.class_sessions s
    join public.group_members gm
      on gm.group_id = s.group_id
     and gm.joined_on <= s.session_date
     and (gm.left_on is null or gm.left_on > s.session_date)
    left join public.attendance_marks am
      on am.session_id = s.id and am.learner_id = gm.learner_id
    where gm.learner_id = link.learner_id
      and s.session_date between today - 29 and today
  ) f;

  -- Home revisions of the last 30 days: for each hizb, the number of distinct days it was revised at home
  -- (a quarter and a half of the same hizb on one day count once). Shown as a badge, never as a colour:
  -- the colour stays what the centre has checked.
  select coalesce(jsonb_object_agg(d.hizb::text, d.days), '{}'::jsonb)
    into home_days
  from (
    select h.hizb, count(distinct e.evaluated_on)::int as days
    from public.quran_evaluations e
    cross join lateral generate_series((e.unit_start - 1) / 8 + 1, (e.unit_end - 1) / 8 + 1) as h(hizb)
    where e.learner_id = link.learner_id
      and e.declared_at_home
      and e.cancelled_at is null
      and e.portion_mode = 'athman'
      and e.unit_denominator = 8
      and e.evaluated_on between today - 29 and today
    group by h.hizb
  ) d;

  -- The centre's grade scale, for the average label and the chart axis.
  select coalesce(jsonb_agg(jsonb_build_object('value', g.value, 'label_fr', g.label_fr, 'label_ar', g.label_ar) order by g.value), '[]'::jsonb)
    into scale
  from public.evaluation_grades g
  where g.establishment_id = learner.establishment_id and g.active;

  return jsonb_build_object(
    'status', 'ok',
    'today', today,
    'establishment_id', learner.establishment_id,
    'acquired_hizbs', learner.acquired_hizbs,
    'acquired_direction', learner.acquired_direction,
    'pace_denominator', learner.pace_denominator,
    'revision_delay_days', delay,
    'recitations', recitations,
    'presence', facts,
    'grades', scale,
    'home_days', home_days,
    'home_active_days', (
      select count(distinct e.evaluated_on)::int
      from public.quran_evaluations e
      where e.learner_id = link.learner_id and e.declared_at_home and e.cancelled_at is null
        and e.evaluated_on between today - 29 and today
    )
  );
end;
$$;

revoke all on function public.home_progress_for_token(text) from public;
grant execute on function public.home_progress_for_token(text) to anon, authenticated;

comment on function public.home_progress_for_token(text) is
  'SECURITY DEFINER on purpose, executable by anon and authenticated. Read-only progress of the learner bound to the token (sha256, 64 hex): acquired hizbs, pace, revision delay and graded class recitations. Invalid, revoked or disabled tokens and links without consent return only a status. search_path is empty and every relation is schema-qualified.';

-- 1.5.0: home revision declared by quarter, half or whole hizb, picked on the 60-hizb map.
-- unit_size is in eighths (2 = 1/4 hizb, 4 = 1/2 hizb, 8 = 1 hizb); unit_starts are the first eighth (1-480)
-- of each picked portion, aligned on unit_size. Same guards as declare_home_revision.
create or replace function public.declare_home_revision_units(
  token text,
  on_date date,
  unit_size int,
  unit_starts int[],
  note text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  link record;
  tz text;
  today date;
  known_grade uuid;
  accepted boolean;
  remark text;
  start int;
  picked int[];
begin
  if not private.home_link_hit(token) then
    return 'rate';
  end if;
  select * into link from private.home_link_status(token);
  if link.status is distinct from 'ok' then
    return link.status;
  end if;
  select k.consent_at is not null into accepted
  from public.home_revision_links k
  where k.token_hash = private.sha256_hex(token);
  if accepted is not true then
    return 'consent';
  end if;
  remark := nullif(btrim(regexp_replace(coalesce(note, ''), E'[\\n\\r\\t]+', ' ', 'g')), '');
  if remark is not null and char_length(remark) > 280 then
    return 'note';
  end if;
  picked := array(select distinct value from unnest(coalesce(unit_starts, array[]::int[])) value order by value);
  if on_date is null
     or unit_size is null
     or unit_size not in (2, 4, 8)
     or cardinality(picked) = 0
     or cardinality(picked) > 240
     or exists (
       select 1 from unnest(picked) value
       where value < 1 or value + unit_size - 1 > 480 or (value - 1) % unit_size <> 0
     ) then
    return 'range';
  end if;
  select e.timezone into tz
  from public.establishments e
  where e.id = link.establishment_id;
  today := (now() at time zone coalesce(tz, 'Africa/Casablanca'))::date;
  if on_date > today then
    return 'future';
  end if;
  if (
    select count(*)
    from public.home_revision_batches b
    where b.learner_id = link.learner_id and b.declared_on = on_date
  ) >= 20 then
    return 'limit';
  end if;
  select g.id into known_grade
  from public.evaluation_grades g
  where g.establishment_id = link.establishment_id and g.value = 4
  order by g.sort_order
  limit 1;
  if known_grade is null then
    raise exception 'grade_missing';
  end if;
  insert into public.home_revision_batches (learner_id, establishment_id, declared_on, note)
  values (link.learner_id, link.establishment_id, on_date, remark);
  foreach start in array picked loop
    insert into public.quran_evaluations (
      learner_id, session_id, teacher_id, evaluated_on, kind,
      portion_mode, unit_denominator, unit_start, unit_end,
      grade_id, comment, declared_at_home, home_status
    ) values (
      link.learner_id, null, null, on_date, 'revision',
      'athman', 8, start, start + unit_size - 1,
      known_grade, remark, true, 'pending'
    );
  end loop;
  return 'ok';
end;
$$;

revoke all on function public.declare_home_revision_units(text, date, int, int[], text) from public;
grant execute on function public.declare_home_revision_units(text, date, int, int[], text) to anon, authenticated;

comment on function public.declare_home_revision_units(text, date, int, int[], text) is
  'SECURITY DEFINER on purpose, executable by anon and authenticated. Declares home revisions for the learner bound to the token, by portions of 2, 4 or 8 eighths aligned on their size. Same guards as declare_home_revision: hourly cap, link status, consent, note length, no future date, 20 batches a day. The web action also limits the portions to hizbs the learner has acquired. search_path is empty.';

insert into public.schema_meta (version) values ('20261202020000')
on conflict (version) do nothing;
