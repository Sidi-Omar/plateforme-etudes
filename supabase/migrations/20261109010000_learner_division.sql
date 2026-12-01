-- Learner cut: quarter (4), eighth (8) or sixteenth (16).
-- Several new recitations may share one session. Existing rows are kept.
-- Not applied on the hosted project from this change. The demo applies it when it next boots.

do $$
declare
  cname text;
begin
  select con.conname into cname
  from pg_constraint con
  join pg_class rel on rel.oid = con.conrelid
  join pg_namespace nsp on nsp.oid = rel.relnamespace
  where nsp.nspname = 'public'
    and rel.relname = 'learners'
    and con.contype = 'c'
    and pg_get_constraintdef(con.oid) ilike '%pace_denominator%';
  if cname is not null then
    execute format('alter table public.learners drop constraint %I', cname);
  end if;
end $$;

alter table public.learners
  add constraint learners_pace_denominator_check check (pace_denominator in (4, 8, 16));

comment on column public.learners.pace_denominator is
  'Current recitation cut for this learner: 4 = one quarter, 8 = one eighth, 16 = one sixteenth. Each evaluation keeps the cut it was made with.';

alter table public.quran_evaluations
  drop constraint if exists evaluation_portion;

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
          and unit_denominator in (4, 8, 16)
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

-- One new row per session hid a second passage. Revisions stay one row per exact portion.
drop index if exists public.quran_evaluations_one_new_per_session;
drop index if exists public.quran_evaluations_one_revision_hizb;

create unique index if not exists quran_evaluations_one_revision_portion
  on public.quran_evaluations (session_id, learner_id, unit_denominator, unit_start, unit_end)
  where session_id is not null and kind = 'revision';

-- The teacher in front of the circle may change only the current cut.
create or replace function public.guard_learner_pace()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if private.current_role() is distinct from 'teacher' then
    return new;
  end if;
  if (to_jsonb(new) - 'pace_denominator' - 'updated_at')
     is distinct from (to_jsonb(old) - 'pace_denominator' - 'updated_at') then
    raise exception 'pace_only';
  end if;
  if new.pace_denominator not in (4, 8, 16) then
    raise exception 'invalid_pace';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_learner_pace() from public, anon, authenticated;

drop trigger if exists learners_pace_guard on public.learners;
create trigger learners_pace_guard
before update on public.learners
for each row execute function public.guard_learner_pace();

drop policy if exists learners_pace_update on public.learners;
create policy learners_pace_update on public.learners
for update to authenticated
using (
  private.current_role() = 'teacher'
  and private.can_view_learner(id)
)
with check (
  private.current_role() = 'teacher'
  and private.can_view_learner(id)
);

-- Resume the last new-memorization cut. Revisions are whole hizbs and do not reset it.
update public.learners l
set pace_denominator = sub.unit_denominator
from (
  select distinct on (learner_id) learner_id, unit_denominator
  from public.quran_evaluations
  where cancelled_at is null
    and kind = 'new'
    and portion_mode = 'athman'
    and unit_denominator in (4, 8, 16)
    and declared_at_home is not true
  order by learner_id, evaluated_on desc, created_at desc
) sub
where l.id = sub.learner_id
  and l.pace_denominator is distinct from sub.unit_denominator;

insert into public.schema_meta (version) values ('20261109010000')
on conflict (version) do nothing;
