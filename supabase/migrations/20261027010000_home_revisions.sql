-- Home revisions declared from a personal link, without a login.
-- The token is stored only as a sha256 hex digest. Anon never reads the tables.
-- Do not apply this file on hosted Supabase until Sidi validates it.
-- PGlite has no pgcrypto, so the digest is computed in SQL.

alter table public.level_settings
  add column home_revisions_enabled boolean not null default true;

comment on column public.level_settings.home_revisions_enabled is
  'When false, personal links stop accepting declarations and staff cannot mint new ones.';

alter table public.quran_evaluations
  add column declared_at_home boolean not null default false,
  add column home_status text;

alter table public.quran_evaluations
  add constraint evaluations_home_status check (
    (declared_at_home = false and home_status is null)
    or (declared_at_home = true and home_status in ('pending', 'confirmed', 'corrected'))
  );

comment on column public.quran_evaluations.declared_at_home is
  'True when the revision was declared from the personal link, not entered by a teacher.';
comment on column public.quran_evaluations.home_status is
  'pending until the teacher confirms or corrects it. Null on teacher-entered grades.';

create index evaluations_home_pending_idx
  on public.quran_evaluations (learner_id, evaluated_on desc)
  where declared_at_home;

create table public.home_revision_links (
  learner_id uuid primary key references public.learners (id) on delete cascade,
  establishment_id uuid not null,
  token_hash text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  rotated_at timestamptz,
  constraint home_links_hash_hex check (token_hash ~ '^[0-9a-f]{64}$'),
  constraint home_links_learner_est_fk
    foreign key (establishment_id, learner_id)
    references public.learners (establishment_id, id)
    on delete cascade
);

create unique index home_revision_links_hash on public.home_revision_links (token_hash);

comment on table public.home_revision_links is
  'One personal link per learner. Only the sha256 of the token is stored. Renewing replaces the hash.';

create table public.home_revision_batches (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.learners (id) on delete cascade,
  establishment_id uuid not null,
  declared_on date not null,
  created_at timestamptz not null default now(),
  constraint home_batches_learner_est_fk
    foreign key (establishment_id, learner_id)
    references public.learners (establishment_id, id)
    on delete cascade
);

comment on table public.home_revision_batches is
  'One row per submitted declaration, used to cap how many a link can send per day.';

create index home_batches_day_idx on public.home_revision_batches (learner_id, declared_on);

create or replace function private.u32(n bigint)
returns bigint
language sql
immutable
as $$
  select n & 4294967295
$$;

create or replace function private.rotr32(x bigint, n int)
returns bigint
language sql
immutable
as $$
  select private.u32((x >> n) | private.u32(x << (32 - n)))
$$;

create or replace function private.sha256_hex(payload text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  raw bytea := convert_to(payload, 'UTF8');
  bits bigint := octet_length(raw)::bigint * 8;
  msg bytea := raw || '\x80'::bytea;
  i int;
  block int;
  off int;
  w bigint[];
  k bigint[] := array[
    ('x'||'428a2f98')::bit(32)::bigint, ('x'||'71374491')::bit(32)::bigint, ('x'||'b5c0fbcf')::bit(32)::bigint, ('x'||'e9b5dba5')::bit(32)::bigint,
    ('x'||'3956c25b')::bit(32)::bigint, ('x'||'59f111f1')::bit(32)::bigint, ('x'||'923f82a4')::bit(32)::bigint, ('x'||'ab1c5ed5')::bit(32)::bigint,
    ('x'||'d807aa98')::bit(32)::bigint, ('x'||'12835b01')::bit(32)::bigint, ('x'||'243185be')::bit(32)::bigint, ('x'||'550c7dc3')::bit(32)::bigint,
    ('x'||'72be5d74')::bit(32)::bigint, ('x'||'80deb1fe')::bit(32)::bigint, ('x'||'9bdc06a7')::bit(32)::bigint, ('x'||'c19bf174')::bit(32)::bigint,
    ('x'||'e49b69c1')::bit(32)::bigint, ('x'||'efbe4786')::bit(32)::bigint, ('x'||'0fc19dc6')::bit(32)::bigint, ('x'||'240ca1cc')::bit(32)::bigint,
    ('x'||'2de92c6f')::bit(32)::bigint, ('x'||'4a7484aa')::bit(32)::bigint, ('x'||'5cb0a9dc')::bit(32)::bigint, ('x'||'76f988da')::bit(32)::bigint,
    ('x'||'983e5152')::bit(32)::bigint, ('x'||'a831c66d')::bit(32)::bigint, ('x'||'b00327c8')::bit(32)::bigint, ('x'||'bf597fc7')::bit(32)::bigint,
    ('x'||'c6e00bf3')::bit(32)::bigint, ('x'||'d5a79147')::bit(32)::bigint, ('x'||'06ca6351')::bit(32)::bigint, ('x'||'14292967')::bit(32)::bigint,
    ('x'||'27b70a85')::bit(32)::bigint, ('x'||'2e1b2138')::bit(32)::bigint, ('x'||'4d2c6dfc')::bit(32)::bigint, ('x'||'53380d13')::bit(32)::bigint,
    ('x'||'650a7354')::bit(32)::bigint, ('x'||'766a0abb')::bit(32)::bigint, ('x'||'81c2c92e')::bit(32)::bigint, ('x'||'92722c85')::bit(32)::bigint,
    ('x'||'a2bfe8a1')::bit(32)::bigint, ('x'||'a81a664b')::bit(32)::bigint, ('x'||'c24b8b70')::bit(32)::bigint, ('x'||'c76c51a3')::bit(32)::bigint,
    ('x'||'d192e819')::bit(32)::bigint, ('x'||'d6990624')::bit(32)::bigint, ('x'||'f40e3585')::bit(32)::bigint, ('x'||'106aa070')::bit(32)::bigint,
    ('x'||'19a4c116')::bit(32)::bigint, ('x'||'1e376c08')::bit(32)::bigint, ('x'||'2748774c')::bit(32)::bigint, ('x'||'34b0bcb5')::bit(32)::bigint,
    ('x'||'391c0cb3')::bit(32)::bigint, ('x'||'4ed8aa4a')::bit(32)::bigint, ('x'||'5b9cca4f')::bit(32)::bigint, ('x'||'682e6ff3')::bit(32)::bigint,
    ('x'||'748f82ee')::bit(32)::bigint, ('x'||'78a5636f')::bit(32)::bigint, ('x'||'84c87814')::bit(32)::bigint, ('x'||'8cc70208')::bit(32)::bigint,
    ('x'||'90befffa')::bit(32)::bigint, ('x'||'a4506ceb')::bit(32)::bigint, ('x'||'bef9a3f7')::bit(32)::bigint, ('x'||'c67178f2')::bit(32)::bigint
  ];
  h bigint[] := array[
    ('x'||'6a09e667')::bit(32)::bigint, ('x'||'bb67ae85')::bit(32)::bigint, ('x'||'3c6ef372')::bit(32)::bigint, ('x'||'a54ff53a')::bit(32)::bigint,
    ('x'||'510e527f')::bit(32)::bigint, ('x'||'9b05688c')::bit(32)::bigint, ('x'||'1f83d9ab')::bit(32)::bigint, ('x'||'5be0cd19')::bit(32)::bigint
  ];
  a bigint; b bigint; c bigint; d bigint; e bigint; f bigint; g bigint; hh bigint;
  s0 bigint; s1 bigint; ch bigint; maj bigint; t1 bigint; t2 bigint;
  out text := '';
begin
  while (octet_length(msg) % 64) <> 56 loop
    msg := msg || '\x00'::bytea;
  end loop;
  for i in 1..8 loop
    msg := msg || set_byte('\x00'::bytea, 0, ((bits >> ((8 - i) * 8)) & 255)::int);
  end loop;
  for block in 0..(octet_length(msg) / 64 - 1) loop
    w := array_fill(0::bigint, array[64]);
    for i in 0..15 loop
      off := block * 64 + i * 4;
      w[i + 1] := get_byte(msg, off)::bigint * 16777216
        + get_byte(msg, off + 1)::bigint * 65536
        + get_byte(msg, off + 2)::bigint * 256
        + get_byte(msg, off + 3)::bigint;
    end loop;
    for i in 16..63 loop
      s0 := private.u32(private.rotr32(w[i - 14], 7) # private.rotr32(w[i - 14], 18) # (w[i - 14] >> 3));
      s1 := private.u32(private.rotr32(w[i - 1], 17) # private.rotr32(w[i - 1], 19) # (w[i - 1] >> 10));
      w[i + 1] := private.u32(s1 + w[i - 6] + s0 + w[i - 15]);
    end loop;
    a := h[1]; b := h[2]; c := h[3]; d := h[4]; e := h[5]; f := h[6]; g := h[7]; hh := h[8];
    for i in 0..63 loop
      s1 := private.u32(private.rotr32(e, 6) # private.rotr32(e, 11) # private.rotr32(e, 25));
      ch := private.u32((e & f) # (private.u32(~ e) & g));
      t1 := private.u32(hh + s1 + ch + k[i + 1] + w[i + 1]);
      s0 := private.u32(private.rotr32(a, 2) # private.rotr32(a, 13) # private.rotr32(a, 22));
      maj := private.u32((a & b) # (a & c) # (b & c));
      t2 := private.u32(s0 + maj);
      hh := g; g := f; f := e; e := private.u32(d + t1); d := c; c := b; b := a; a := private.u32(t1 + t2);
    end loop;
    h[1] := private.u32(h[1] + a);
    h[2] := private.u32(h[2] + b);
    h[3] := private.u32(h[3] + c);
    h[4] := private.u32(h[4] + d);
    h[5] := private.u32(h[5] + e);
    h[6] := private.u32(h[6] + f);
    h[7] := private.u32(h[7] + g);
    h[8] := private.u32(h[8] + hh);
  end loop;
  for i in 1..8 loop
    out := out || lpad(to_hex(h[i]), 8, '0');
  end loop;
  return out;
end;
$$;

revoke all on function private.u32(bigint) from public, anon, authenticated;
revoke all on function private.rotr32(bigint, int) from public, anon, authenticated;
revoke all on function private.sha256_hex(text) from public, anon, authenticated;

create or replace function private.home_link_status(token text)
returns table (learner_id uuid, establishment_id uuid, status text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  lid uuid;
  est uuid;
  is_active boolean;
  enabled boolean;
begin
  if token is null or token !~ '^[0-9a-f]{64}$' then
    learner_id := null;
    establishment_id := null;
    status := 'invalid';
    return next;
    return;
  end if;
  select l.learner_id, l.establishment_id, l.active, coalesce(s.home_revisions_enabled, true)
    into lid, est, is_active, enabled
  from public.home_revision_links l
  left join public.level_settings s on s.establishment_id = l.establishment_id
  where l.token_hash = private.sha256_hex(token);
  learner_id := null;
  establishment_id := null;
  if lid is null then
    status := 'invalid';
  elsif not is_active then
    status := 'revoked';
  elsif not enabled then
    status := 'disabled';
  else
    learner_id := lid;
    establishment_id := est;
    status := 'ok';
  end if;
  return next;
end;
$$;

revoke all on function private.home_link_status(text) from public, anon, authenticated;

create or replace function public.home_revision_lookup(token text)
returns table (status text, given_name text, given_name_ar text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  link record;
begin
  select * into link from private.home_link_status(token);
  status := link.status;
  given_name := null;
  given_name_ar := null;
  if link.status = 'ok' then
    select split_part(btrim(l.full_name), ' ', 1),
           nullif(split_part(btrim(coalesce(l.full_name_ar, '')), ' ', 1), '')
      into given_name, given_name_ar
    from public.learners l
    where l.id = link.learner_id;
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
set search_path = public
as $$
declare
  link record;
  tz text;
  today date;
  known_grade uuid;
  review_grade uuid;
  h int;
  picked int[];
begin
  select * into link from private.home_link_status(token);
  if link.status is distinct from 'ok' then
    return link.status;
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
grant usage on schema public to anon;

create or replace function public.guard_home_review()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if private.current_role() is distinct from 'teacher' or old.declared_at_home is not true then
    return new;
  end if;
  if old.home_status is distinct from 'pending'
     or new.home_status not in ('confirmed', 'corrected')
     or new.declared_at_home is distinct from true
     or new.learner_id is distinct from old.learner_id
     or new.establishment_id is distinct from old.establishment_id
     or new.session_id is distinct from old.session_id
     or new.evaluated_on is distinct from old.evaluated_on
     or new.kind is distinct from old.kind
     or new.portion_mode is distinct from old.portion_mode
     or new.unit_denominator is distinct from old.unit_denominator
     or new.unit_start is distinct from old.unit_start
     or new.unit_end is distinct from old.unit_end
     or new.comment is distinct from old.comment
     or new.level_tier_id is distinct from old.level_tier_id
     or (new.teacher_id is distinct from old.teacher_id and new.teacher_id is distinct from auth.uid()) then
    raise exception 'home_review_locked';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_home_review() from public, anon, authenticated;

drop trigger if exists home_review_guard on public.quran_evaluations;
create trigger home_review_guard
before update on public.quran_evaluations
for each row execute function public.guard_home_review();

drop policy if exists evaluations_update on public.quran_evaluations;
create policy evaluations_update on public.quran_evaluations
for update to authenticated
using (
  private.can_view_learner(learner_id)
  and (
    private.is_super_admin()
    or (
      private.current_role() = 'center_admin'
      and establishment_id = private.current_establishment_id()
    )
    or (
      private.current_role() = 'teacher'
      and teacher_id = (select auth.uid())
      and session_id is not null
      and exists (
        select 1 from public.class_sessions s
        where s.id = session_id
          and private.teaches_group(s.group_id)
      )
    )
    or (
      declared_at_home
      and home_status = 'pending'
      and private.current_role() = 'teacher'
      and private.can_view_learner(learner_id)
    )
  )
)
with check (
  private.can_view_learner(learner_id)
  and (
    private.current_role() in ('center_admin', 'super_admin')
    or (
      private.current_role() = 'teacher'
      and teacher_id = (select auth.uid())
      and session_id is not null
      and exists (
        select 1 from public.class_sessions s
        where s.id = session_id
          and private.teaches_group(s.group_id)
      )
    )
    or (
      declared_at_home
      and home_status in ('confirmed', 'corrected')
      and private.current_role() = 'teacher'
      and private.can_view_learner(learner_id)
    )
  )
);

alter table public.home_revision_links enable row level security;
alter table public.home_revision_links force row level security;
alter table public.home_revision_batches enable row level security;
alter table public.home_revision_batches force row level security;

create policy home_links_select on public.home_revision_links
for select to authenticated
using (
  private.is_super_admin()
  or (
    establishment_id = private.current_establishment_id()
    and private.current_role() = 'center_admin'
  )
);

create policy home_links_insert on public.home_revision_links
for insert to authenticated
with check (
  private.is_super_admin()
  or (
    establishment_id = private.current_establishment_id()
    and private.current_role() = 'center_admin'
  )
);

create policy home_links_update on public.home_revision_links
for update to authenticated
using (
  private.is_super_admin()
  or (
    establishment_id = private.current_establishment_id()
    and private.current_role() = 'center_admin'
  )
)
with check (
  private.is_super_admin()
  or (
    establishment_id = private.current_establishment_id()
    and private.current_role() = 'center_admin'
  )
);

create policy home_links_delete on public.home_revision_links
for delete to authenticated
using (
  private.is_super_admin()
  or (
    establishment_id = private.current_establishment_id()
    and private.current_role() = 'center_admin'
  )
);

create policy home_batches_select on public.home_revision_batches
for select to authenticated
using (
  private.is_super_admin()
  or (
    establishment_id = private.current_establishment_id()
    and private.current_role() = 'center_admin'
  )
);

revoke all on table public.home_revision_links from public, anon, authenticated;
revoke all on table public.home_revision_batches from public, anon, authenticated;
grant select, insert, update, delete on table public.home_revision_links to authenticated;
grant select on table public.home_revision_batches to authenticated;

insert into public.schema_meta (version) values ('20261027010000')
on conflict (version) do nothing;
