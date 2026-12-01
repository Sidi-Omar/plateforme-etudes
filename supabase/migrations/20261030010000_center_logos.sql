-- One private storage bucket per center, and the logo file name on the center row.
-- Same version as 1.0.9: this file was never applied on the hosted project.
-- PGlite and a virgin Postgres do not have Storage, so the tables are created here.
-- Hosted Supabase already has storage.buckets and storage.objects, owned by another
-- role. The postgres role cannot CREATE in that schema: CREATE TABLE IF NOT EXISTS
-- still checks the privilege and aborts the migration. Skip every statement the
-- current role cannot run, and keep going when an insert is refused.

alter table public.establishments
  add column if not exists logo_path text;

alter table public.establishments
  drop constraint if exists establishments_logo_path;

alter table public.establishments
  add constraint establishments_logo_path check (logo_path is null or logo_path in ('logo.png', 'logo.svg'));

comment on column public.establishments.logo_path is
  'Object name inside the center bucket (logo.png or logo.svg), or null when the center shows its initials.';

do $storage_tables$
declare
  has_buckets boolean;
  has_objects boolean;
begin
  select exists (
    select 1
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'storage' and c.relname = 'buckets' and c.relkind = 'r'
  ) into has_buckets;
  select exists (
    select 1
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'storage' and c.relname = 'objects' and c.relkind = 'r'
  ) into has_objects;

  if has_buckets and has_objects then
    return;
  end if;
  if has_buckets or has_objects then
    raise exception 'storage.buckets and storage.objects must both exist, or both be absent';
  end if;

  create schema if not exists storage;
  create table storage.buckets (
    id text primary key,
    name text not null unique,
    public boolean not null default false,
    owner uuid,
    created_at timestamptz not null default now()
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text not null references storage.buckets (id) on delete cascade,
    name text not null,
    owner uuid,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (bucket_id, name)
  );
end
$storage_tables$;

do $storage_backfill$
begin
  insert into storage.buckets (id, name, public)
  select e.id::text, 'center-' || e.id::text, false
  from public.establishments e
  on conflict (id) do nothing;
exception
  when insufficient_privilege then
    raise notice 'center_logos: bucket backfill skipped (%). Create a private bucket whose id is the establishment uuid.', sqlerrm;
end
$storage_backfill$;

create or replace function public.ensure_center_bucket()
returns trigger
language plpgsql
security definer
set search_path = public, storage
as $$
begin
  insert into storage.buckets (id, name, public)
  values (new.id::text, 'center-' || new.id::text, false)
  on conflict (id) do nothing;
  return new;
exception
  when insufficient_privilege then
    raise notice 'ensure_center_bucket: storage insert skipped (%)', sqlerrm;
    return new;
end;
$$;

revoke all on function public.ensure_center_bucket() from public, anon, authenticated;

drop trigger if exists establishments_center_bucket on public.establishments;
create trigger establishments_center_bucket
after insert on public.establishments
for each row execute function public.ensure_center_bucket();

do $storage_policies$
declare
  buckets_owner oid;
  objects_owner oid;
  schema_owner oid;
begin
  select c.relowner into buckets_owner
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'storage' and c.relname = 'buckets';
  select c.relowner into objects_owner
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'storage' and c.relname = 'objects';
  select n.nspowner into schema_owner
  from pg_namespace n
  where n.nspname = 'storage';

  if buckets_owner is null or objects_owner is null or schema_owner is null then
    raise exception 'storage.buckets and storage.objects are required';
  end if;

  -- Superuser and members of the owning role pass. The hosted postgres role does not.
  if not (
    pg_has_role(current_user, buckets_owner, 'USAGE')
    and pg_has_role(current_user, objects_owner, 'USAGE')
    and pg_has_role(current_user, schema_owner, 'USAGE')
  ) then
    raise notice 'center_logos: storage belongs to another role; RLS, policies and grants are left untouched';
    return;
  end if;

  alter table storage.buckets enable row level security;
  alter table storage.buckets force row level security;
  alter table storage.objects enable row level security;
  alter table storage.objects force row level security;

  drop policy if exists center_buckets_select on storage.buckets;
  create policy center_buckets_select on storage.buckets
  for select to authenticated
  using (
    id = (select private.current_establishment_id())::text
    or (select private.is_super_admin())
  );

  drop policy if exists center_objects_select on storage.objects;
  create policy center_objects_select on storage.objects
  for select to authenticated
  using (
    bucket_id = (select private.current_establishment_id())::text
    or (select private.is_super_admin())
  );

  drop policy if exists center_objects_insert on storage.objects;
  create policy center_objects_insert on storage.objects
  for insert to authenticated
  with check (
    (select private.is_super_admin())
    or (
      (select private.current_role()) = 'center_admin'
      and bucket_id = (select private.current_establishment_id())::text
    )
  );

  drop policy if exists center_objects_update on storage.objects;
  create policy center_objects_update on storage.objects
  for update to authenticated
  using (
    (select private.is_super_admin())
    or (
      (select private.current_role()) = 'center_admin'
      and bucket_id = (select private.current_establishment_id())::text
    )
  )
  with check (
    (select private.is_super_admin())
    or (
      (select private.current_role()) = 'center_admin'
      and bucket_id = (select private.current_establishment_id())::text
    )
  );

  drop policy if exists center_objects_delete on storage.objects;
  create policy center_objects_delete on storage.objects
  for delete to authenticated
  using (
    (select private.is_super_admin())
    or (
      (select private.current_role()) = 'center_admin'
      and bucket_id = (select private.current_establishment_id())::text
    )
  );

  revoke all on schema storage from public, anon;
  grant usage on schema storage to authenticated;

  revoke all on table storage.buckets from public, anon, authenticated;
  grant select on table storage.buckets to authenticated;

  revoke all on table storage.objects from public, anon, authenticated;
  grant select, insert, update, delete on table storage.objects to authenticated;
end
$storage_policies$;

insert into public.schema_meta (version) values ('20261030010000')
on conflict (version) do nothing;
