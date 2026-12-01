-- Production readiness. Do not apply this file on hosted Supabase until Sidi validates it.
-- The demo boots it on PGlite with the other missing migrations.

-- The directory view must run as the caller. directory_readonly only revoked writes;
-- profile_guard already sets security_invoker, and this repeats it for a database
-- that stopped on the emergency lock.
alter view public.profiles_directory set (security_invoker = true);

comment on view public.profiles_directory is
  'Caller-scoped staff list. security_invoker so the view is not a definer bypass.';

-- Receipt numbers stay in a definer function because authenticated cannot write
-- receipt_counters. Authenticated can no longer call the function directly:
-- a before-insert trigger fills a blank number.
create or replace function public.assign_receipt_number()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.receipt_number is null or btrim(new.receipt_number) = '' then
    new.receipt_number := public.next_receipt_number(new.establishment_id);
  end if;
  return new;
end;
$$;

revoke all on function public.assign_receipt_number() from public, anon, authenticated;

drop trigger if exists payments_assign_receipt on public.payments;
create trigger payments_assign_receipt
before insert on public.payments
for each row execute function public.assign_receipt_number();

revoke all on function public.next_receipt_number(uuid) from public, anon, authenticated;

alter table public.platform_settings
  add column if not exists controller_name text,
  add column if not exists cndp_number text;

comment on column public.platform_settings.cndp_number is
  'CNDP declaration number shown on the privacy page. Empty until Sidi fills it.';

alter table public.home_revision_links
  add column if not exists consent_at timestamptz;

comment on column public.home_revision_links.consent_at is
  'When the parent accepted the privacy notice on this link. Null until then.';

create table if not exists public.home_link_hits (
  token_hash text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (token_hash, window_start)
);

comment on table public.home_link_hits is
  'Hourly request count per home-revision link. The raw token is never stored.';

alter table public.home_link_hits enable row level security;
alter table public.home_link_hits force row level security;

drop policy if exists home_link_hits_none on public.home_link_hits;
create policy home_link_hits_none on public.home_link_hits
for select to authenticated
using (false);

revoke all on table public.home_link_hits from public, anon, authenticated;

create or replace function private.home_link_hit(token text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
  digest text;
  opened timestamptz := date_trunc('hour', now());
begin
  if token is null or token !~ '^[0-9a-f]{64}$' then
    return true;
  end if;
  digest := private.sha256_hex(token);
  insert into public.home_link_hits as h (token_hash, window_start, hits)
  values (digest, opened, 1)
  on conflict (token_hash, window_start)
  do update set hits = h.hits + 1
  returning h.hits into n;
  return n <= 40;
end;
$$;

revoke all on function private.home_link_hit(text) from public, anon, authenticated;

drop function if exists public.home_revision_lookup(text);

create function public.home_revision_lookup(token text)
returns table (status text, given_name text, given_name_ar text, consented boolean)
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
    return next;
    return;
  end if;
  select * into link from private.home_link_status(token);
  status := link.status;
  given_name := null;
  given_name_ar := null;
  consented := false;
  if link.status = 'ok' then
    select split_part(btrim(l.full_name), ' ', 1),
           nullif(split_part(btrim(coalesce(l.full_name_ar, '')), ' ', 1), ''),
           k.consent_at is not null
      into given_name, given_name_ar, consented
    from public.learners l
    join public.home_revision_links k on k.learner_id = l.id
    where l.id = link.learner_id
      and k.token_hash = private.sha256_hex(token);
  end if;
  return next;
end;
$$;

create or replace function public.declare_home_revision(
  token text,
  on_date date,
  hizb_from int,
  hizb_to int,
  known int[]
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
  insert into public.home_revision_batches (learner_id, establishment_id, declared_on)
  values (link.learner_id, link.establishment_id, on_date);
  for h in hizb_from..hizb_to loop
    insert into public.quran_evaluations (
      learner_id, session_id, teacher_id, evaluated_on, kind,
      portion_mode, unit_denominator, unit_start, unit_end,
      grade_id, declared_at_home, home_status
    ) values (
      link.learner_id, null, null, on_date, 'revision',
      'athman', 8, (h - 1) * 8 + 1, h * 8,
      case when h = any(picked) then known_grade else review_grade end,
      true, 'pending'
    );
  end loop;
  return 'ok';
end;
$$;

revoke all on function public.home_revision_lookup(text) from public;
revoke all on function public.declare_home_revision(text, date, int, int, int[]) from public;
grant execute on function public.home_revision_lookup(text) to anon, authenticated;
grant execute on function public.declare_home_revision(text, date, int, int, int[]) to anon, authenticated;

create or replace function public.accept_home_link(token text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  link record;
begin
  if not private.home_link_hit(token) then
    return 'rate';
  end if;
  select * into link from private.home_link_status(token);
  if link.status is distinct from 'ok' then
    return link.status;
  end if;
  update public.home_revision_links
  set consent_at = coalesce(consent_at, now())
  where token_hash = private.sha256_hex(token);
  return 'ok';
end;
$$;

revoke all on function public.accept_home_link(text) from public;
grant execute on function public.accept_home_link(text) to anon, authenticated;

-- private.u32 and private.rotr32 were created without a fixed search_path.
-- Replace them here: home_revisions is already applied on the hosted project.
create or replace function private.u32(n bigint)
returns bigint
language sql
immutable
set search_path = ''
as $$ select n & 4294967295 $$;

create or replace function private.rotr32(x bigint, n int)
returns bigint
language sql
immutable
set search_path = ''
as $$ select private.u32((x >> n) | private.u32(x << (32 - n))) $$;

revoke all on function private.u32(bigint) from public, anon, authenticated;
revoke all on function private.rotr32(bigint, int) from public, anon, authenticated;

alter function private.home_link_status(text) set search_path = '';

comment on function public.declare_home_revision(text, date, int, int, int[]) is
  'SECURITY DEFINER on purpose. The parent has no account, so anon and authenticated may execute it. The token is the only capability: 64 hex characters, stored as sha256. search_path is empty and every relation is schema-qualified. Invalid, revoked or disabled tokens write nothing. Consent, the center calendar date, the hizb range (1-60) and a daily cap of 20 are checked before any insert. A private hourly cap of 40 runs first. Only the learner bound to that token is written, and the function returns a status code.';

comment on function public.home_revision_lookup(text) is
  'SECURITY DEFINER on purpose, executable by anon and authenticated. Reads one link by its sha256 token and returns a status plus a given name. search_path is empty.';

comment on function public.accept_home_link(text) is
  'SECURITY DEFINER on purpose, executable by anon and authenticated. Records consent on the link that matches the sha256 token. search_path is empty.';

insert into public.schema_meta (version) values ('20261031010000')
on conflict (version) do nothing;
