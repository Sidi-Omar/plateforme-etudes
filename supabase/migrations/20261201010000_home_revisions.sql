-- 1.3.1 / Req-168.a: additive extras for home revisions (optional remark, richer public lookup, recent list).
-- Non-destructive. Do not apply this file on hosted Supabase until Sidi validates it.

alter table public.home_revision_batches
  add column if not exists note text;

comment on column public.home_revision_batches.note is
  'Optional remark from the parent (for example « avec le père »). The same text is stored on each evaluation comment.';

drop function if exists public.home_revision_lookup(text);

create function public.home_revision_lookup(token text)
returns table (
  status text,
  given_name text,
  given_name_ar text,
  consented boolean,
  center_name text,
  center_name_ar text,
  learner_name text,
  learner_name_ar text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  link record;
begin
  if not private.home_link_hit(token) then
    status := 'rate';
    given_name := null;
    given_name_ar := null;
    consented := false;
    center_name := null;
    center_name_ar := null;
    learner_name := null;
    learner_name_ar := null;
    return next;
    return;
  end if;
  select * into link from private.home_link_status(token);
  status := link.status;
  given_name := null;
  given_name_ar := null;
  consented := false;
  center_name := null;
  center_name_ar := null;
  learner_name := null;
  learner_name_ar := null;
  if link.status = 'ok' then
    select split_part(btrim(l.full_name), ' ', 1),
           nullif(split_part(btrim(coalesce(l.full_name_ar, '')), ' ', 1), ''),
           k.consent_at is not null,
           e.name,
           e.name_ar,
           l.full_name,
           l.full_name_ar
      into given_name, given_name_ar, consented, center_name, center_name_ar, learner_name, learner_name_ar
    from public.learners l
    join public.home_revision_links k on k.learner_id = l.id
    join public.establishments e on e.id = l.establishment_id
    where l.id = link.learner_id
      and k.token_hash = private.sha256_hex(token);
  end if;
  return next;
end;
$$;

drop function if exists public.declare_home_revision(text, date, int, int, int[]);
drop function if exists public.declare_home_revision(text, date, int, int, int[], text);

create function public.declare_home_revision(
  token text,
  on_date date,
  hizb_from int,
  hizb_to int,
  known int[],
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
  review_grade uuid;
  h int;
  picked int[];
  accepted boolean;
  remark text;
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
  if on_date is null
     or hizb_from is null
     or hizb_to is null
     or hizb_from < 1
     or hizb_to > 60
     or hizb_from > hizb_to then
    return 'range';
  end if;
  picked := coalesce(known, array[]::int[]);
  if exists (select 1 from unnest(picked) value where value < hizb_from or value > hizb_to) then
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
  select g.id into review_grade
  from public.evaluation_grades g
  where g.establishment_id = link.establishment_id and g.value = 1
  order by g.sort_order
  limit 1;
  if known_grade is null or review_grade is null then
    raise exception 'grade_missing';
  end if;
  insert into public.home_revision_batches (learner_id, establishment_id, declared_on, note)
  values (link.learner_id, link.establishment_id, on_date, remark);
  for h in hizb_from..hizb_to loop
    insert into public.quran_evaluations (
      learner_id, session_id, teacher_id, evaluated_on, kind,
      portion_mode, unit_denominator, unit_start, unit_end,
      grade_id, comment, declared_at_home, home_status
    ) values (
      link.learner_id, null, null, on_date, 'revision',
      'athman', 8, (h - 1) * 8 + 1, h * 8,
      case when h = any(picked) then known_grade else review_grade end,
      remark, true, 'pending'
    );
  end loop;
  return 'ok';
end;
$$;

create or replace function public.list_home_revisions_for_token(token text)
returns table (
  evaluated_on date,
  hizb int,
  note text,
  home_status text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  link record;
begin
  -- Do not bump the hourly counter: the page already called home_revision_lookup.
  select * into link from private.home_link_status(token);
  if link.status is distinct from 'ok' then
    return;
  end if;
  return query
    select e.evaluated_on,
           ((e.unit_end + 7) / 8)::int as hizb,
           e.comment,
           e.home_status,
           e.created_at
    from public.quran_evaluations e
    where e.learner_id = link.learner_id
      and e.declared_at_home
      and e.cancelled_at is null
    order by e.evaluated_on desc, e.created_at desc
    limit 12;
end;
$$;

revoke all on function public.home_revision_lookup(text) from public;
revoke all on function public.declare_home_revision(text, date, int, int, int[], text) from public;
revoke all on function public.list_home_revisions_for_token(text) from public;
grant execute on function public.home_revision_lookup(text) to anon, authenticated;
grant execute on function public.declare_home_revision(text, date, int, int, int[], text) to anon, authenticated;
grant execute on function public.list_home_revisions_for_token(text) to anon, authenticated;

comment on function public.home_revision_lookup(text) is
  'SECURITY DEFINER. Anon may execute it: the 64-hex token is the only capability. Returns first name (given_*), full learner name, and center name when the token is valid. The hourly cap of 40 runs first.';

comment on function public.declare_home_revision(text, date, int, int, int[], text) is
  'SECURITY DEFINER. Anon may execute it: the token is the only capability. Optional remark (max 280 characters) is stored on the batch and on each evaluation comment. Consent, calendar date, hizb range (1-60), daily cap of 20 and hourly cap of 40 are checked before any insert.';

comment on function public.list_home_revisions_for_token(text) is
  'SECURITY DEFINER. Anon may list the recent home revisions of the learner bound to the token. Invalid or revoked tokens return no rows. The hourly counter is not incremented.';

insert into public.schema_meta (version) values ('20261201010000')
on conflict (version) do nothing;
