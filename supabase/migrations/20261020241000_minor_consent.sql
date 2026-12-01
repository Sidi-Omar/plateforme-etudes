-- A minor needs a guardian and recorded consent whether the form says
-- "child" or "adult". Age is computed in the establishment's timezone.
-- Do not edit migrations already applied on the hosted project.

create or replace function public.enforce_learner_consent()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  today date;
  minor boolean;
begin
  select (current_timestamp at time zone coalesce(
    (select e.timezone from public.establishments e where e.id = new.establishment_id),
    'Africa/Casablanca'
  ))::date into today;

  minor := new.kind = 'child'
    or (
      new.birth_date is not null
      and new.birth_date > (today - interval '18 years')::date
    );

  if minor then
    if new.guardian_id is null then
      raise exception 'learner_guardian';
    end if;
    if not new.guardian_consent or new.guardian_consent_at is null then
      raise exception 'learner_minor_consent';
    end if;
  elsif new.guardian_id is not null then
    raise exception 'learner_guardian';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_learner_consent() from public, anon, authenticated;

drop trigger if exists learners_consent on public.learners;
create trigger learners_consent
before insert or update on public.learners
for each row execute function public.enforce_learner_consent();

alter table public.learners drop constraint if exists learner_guardian;
alter table public.learners drop constraint if exists learner_minor_consent;
alter table public.learners drop constraint if exists learner_household;
alter table public.learners add constraint learner_household check (
  billing_mode = 'individual' or guardian_id is not null
);

insert into public.schema_meta (version) values ('20261020241000')
on conflict (version) do nothing;
