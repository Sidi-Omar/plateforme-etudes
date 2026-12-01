import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const ROOT = resolve("supabase/migrations");
const FILES = readdirSync(ROOT)
  .filter((name) => name.endsWith(".sql"))
  .sort();
const APPLIED = FILES.slice(0, 6);
const PENDING = FILES.slice(6);
const THROUGH_VIEWS = FILES.slice(0, 18);
const HOSTED_LEFT = FILES.slice(18);
const WITNESS = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const FRESH = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbc";

function psql(database: string, args: string[], input?: string) {
  return execFileSync(
    "sudo",
    ["-u", "postgres", "env", "PGOPTIONS=-c client_min_messages=warning", "psql", "-v", "ON_ERROR_STOP=1", "-d", database, ...args],
    { encoding: "utf8", input },
  );
}

function query(database: string, sql: string) {
  return psql(database, ["-tA", "-c", sql]).trim();
}

function recreate(database: string) {
  psql("postgres", ["-c", `drop database if exists ${database}`]);
  psql("postgres", ["-c", `create database ${database}`]);
}

function apply(database: string, files: string[]) {
  psql(database, ["-f", resolve("supabase/bootstrap-local.sql")]);
  for (const file of files) psql(database, ["-f", resolve(ROOT, file)]);
}

function assertReady(database: string) {
  expect(query(database, `select to_regclass('public.home_link_hits')`)).toBe("home_link_hits");
  expect(query(database, `select version from public.schema_meta where version = '20261031010000'`)).toBe("20261031010000");
  const options = query(
    database,
    `select coalesce(array_to_string(c.reloptions, ','), '')
     from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relname = 'profiles_directory'`,
  );
  expect(options).toContain("security_invoker=true");
  expect(query(database, `select has_function_privilege('authenticated', 'public.next_receipt_number(uuid)', 'execute')`)).toBe(
    "f",
  );
  expect(query(database, `select has_function_privilege('anon', 'public.next_receipt_number(uuid)', 'execute')`)).toBe("f");
  for (const name of ["u32", "rotr32"]) {
    const config = query(
      database,
      `select coalesce(array_to_string(p.proconfig, ','), '')
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'private' and p.proname = '${name}'`,
    );
    expect(config, name).toContain("search_path=");
  }
  expect(
    query(
      database,
      `select has_function_privilege('anon', 'public.declare_home_revision(text,date,integer,integer,integer[])', 'execute')`,
    ),
  ).toBe("t");
  expect(
    query(
      database,
      `select has_function_privilege('authenticated', 'public.declare_home_revision(text,date,integer,integer,integer[])', 'execute')`,
    ),
  ).toBe("t");
  expect(query(database, `select has_function_privilege('anon', 'private.u32(bigint)', 'execute')`)).toBe("f");
  expect(query(database, `select has_function_privilege('anon', 'private.home_link_hit(text)', 'execute')`)).toBe("f");
  const declareConfig = query(
    database,
    `select coalesce(array_to_string(p.proconfig, ','), '')
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = 'declare_home_revision'`,
  );
  expect(declareConfig).toBe("search_path=\"\"");
  expect(
    query(
      database,
      `select column_name from information_schema.columns
       where table_schema = 'public' and table_name = 'display_preferences' and column_name = 'circle_parts'`,
    ),
  ).toBe("circle_parts");
}

describe("local Postgres replay", () => {
  afterAll(() => {
    psql("postgres", ["-c", "drop database if exists go_live_virgin"]);
    psql("postgres", ["-c", "drop database if exists go_live_partial"]);
    psql("postgres", ["-c", "drop database if exists go_live_hosted"]);
    psql("postgres", ["-c", "drop database if exists storage_probe"]);
  });

  it("applies the full suite on an empty database", () => {
    recreate("go_live_virgin");
    apply("go_live_virgin", FILES);
    assertReady("go_live_virgin");
    psql(
      "go_live_virgin",
      [
        "-c",
        `insert into auth.users (id, email) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'premier@exemple.ma');
         insert into public.profiles (id, role, full_name) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'super_admin', 'Premier');`,
      ],
    );
    expect(
      query("go_live_virgin", `select role::text from public.profiles where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'`),
    ).toBe("super_admin");
  }, 180000);

  it("applies the pending migrations on a database that already has the first six", () => {
    recreate("go_live_partial");
    apply("go_live_partial", APPLIED);
    psql("go_live_partial", [
      "-c",
      `insert into public.establishments (id, name, name_ar) values ('${WITNESS}', 'Centre témoin', 'مركز شاهد')`,
    ]);
    for (const file of PENDING) psql("go_live_partial", ["-f", resolve(ROOT, file)]);
    assertReady("go_live_partial");
    expect(query("go_live_partial", `select name from public.establishments where id = '${WITNESS}'`)).toBe("Centre témoin");
    expect(query("go_live_partial", `select id from storage.buckets where id = '${WITNESS}'`)).toBe(WITNESS);
    expect(query("go_live_partial", `select count(*) from pg_policies where policyname = 'center_buckets_select'`)).toBe("1");
    expect(PENDING[0]).toBe("20261020240000_profile_guard.sql");
    expect(PENDING.at(-1)).toBe("20261104010000_circle_preference.sql");
  }, 180000);

  it("applies center logos and go-live when storage already belongs to another role", () => {
    recreate("go_live_hosted");
    apply("go_live_hosted", THROUGH_VIEWS);
    expect(THROUGH_VIEWS.at(-1)).toBe("20261029010000_views.sql");
    expect(HOSTED_LEFT).toEqual([
      "20261030010000_center_logos.sql",
      "20261031010000_go_live.sql",
      "20261104010000_circle_preference.sql",
    ]);
    psql("go_live_hosted", ["-c", HOSTED_STORAGE]);
    psql("go_live_hosted", [
      "-c",
      `insert into public.establishments (id, name, name_ar) values ('${WITNESS}', 'Centre témoin', 'مركز شاهد')`,
    ]);
    psql("go_live_hosted", [
      "-c",
      "begin",
      "-c",
      "set role etudes_migrator",
      "-c",
      HOSTED_PROBE,
      ...HOSTED_LEFT.flatMap((file) => ["-f", resolve(ROOT, file)]),
      "-c",
      "commit",
    ]);
    assertReady("go_live_hosted");
    expect(query("go_live_hosted", `select name from public.establishments where id = '${WITNESS}'`)).toBe("Centre témoin");
    expect(
      query(
        "go_live_hosted",
        `select r.rolname
         from pg_class c
         join pg_namespace n on n.oid = c.relnamespace
         join pg_roles r on r.oid = c.relowner
         where n.nspname = 'storage' and c.relname = 'buckets'`,
      ),
    ).toBe("etudes_storage_owner");
    expect(query("go_live_hosted", `select count(*) from pg_policies where schemaname = 'storage'`)).toBe("0");
    expect(query("go_live_hosted", `select count(*) from storage.buckets`)).toBe("0");
    expect(query("go_live_hosted", `select has_schema_privilege('etudes_migrator', 'storage', 'CREATE')`)).toBe("f");
    psql("go_live_hosted", [
      "-c",
      `insert into public.establishments (id, name, name_ar) values ('${FRESH}', 'Centre suivant', 'مركز تال')`,
    ]);
    expect(query("go_live_hosted", `select name from public.establishments where id = '${FRESH}'`)).toBe("Centre suivant");
    expect(query("go_live_hosted", `select count(*) from storage.buckets where id = '${FRESH}'`)).toBe("0");
    expect(
      query("go_live_hosted", `select logo_path is null from public.establishments where id = '${WITNESS}'`),
    ).toBe("t");
  }, 180000);
});

const HOSTED_STORAGE = `
do $roles$
begin
  if not exists (select 1 from pg_roles where rolname = 'etudes_storage_owner') then
    create role etudes_storage_owner nologin nosuperuser nobypassrls;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'etudes_migrator') then
    create role etudes_migrator nologin nosuperuser bypassrls;
  end if;
end
$roles$;
alter role etudes_storage_owner nosuperuser nobypassrls;
alter role etudes_migrator nosuperuser bypassrls;
do $own$
declare
  r record;
begin
  execute 'alter schema public owner to etudes_migrator';
  execute 'alter schema private owner to etudes_migrator';
  for r in
    select n.nspname, c.relname, c.relkind, c.oid
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'private')
      and c.relkind in ('r', 'p', 'v', 'm', 'f')
      and not exists (
        select 1 from pg_depend d
        where d.objid = c.oid and d.deptype = 'e'
      )
  loop
    if r.relkind = 'm' then
      execute format('alter materialized view %I.%I owner to etudes_migrator', r.nspname, r.relname);
    elsif r.relkind = 'v' then
      execute format('alter view %I.%I owner to etudes_migrator', r.nspname, r.relname);
    else
      execute format('alter table %I.%I owner to etudes_migrator', r.nspname, r.relname);
    end if;
  end loop;
  for r in
    select n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) as args, p.prokind
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and not exists (
        select 1 from pg_depend d
        where d.objid = p.oid and d.deptype = 'e'
      )
  loop
    if r.prokind = 'p' then
      execute format('alter procedure %I.%I(%s) owner to etudes_migrator', r.nspname, r.proname, r.args);
    elsif r.prokind = 'a' then
      execute format('alter aggregate %I.%I(%s) owner to etudes_migrator', r.nspname, r.proname, r.args);
    else
      execute format('alter function %I.%I(%s) owner to etudes_migrator', r.nspname, r.proname, r.args);
    end if;
  end loop;
  for r in
    select n.nspname, t.typname
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname in ('public', 'private')
      and t.typtype in ('e', 'd')
      and not exists (
        select 1 from pg_depend d
        where d.objid = t.oid and d.deptype = 'e'
      )
  loop
    execute format('alter type %I.%I owner to etudes_migrator', r.nspname, r.typname);
  end loop;
end
$own$;
grant usage on schema auth to etudes_migrator;
grant execute on all functions in schema auth to etudes_migrator;
create schema storage authorization etudes_storage_owner;
revoke all on schema storage from public;
grant usage on schema storage to etudes_migrator;
create table storage.buckets (
  id text primary key,
  name text not null unique,
  public boolean not null default false,
  owner uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table storage.buckets owner to etudes_storage_owner;
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null references storage.buckets (id) on delete cascade,
  name text not null,
  owner uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bucket_id, name)
);
alter table storage.objects owner to etudes_storage_owner;
alter table storage.buckets enable row level security;
alter table storage.buckets force row level security;
alter table storage.objects enable row level security;
alter table storage.objects force row level security;
grant select on table storage.buckets, storage.objects to etudes_migrator;
revoke insert, update, delete, truncate, references, trigger on table storage.buckets, storage.objects from etudes_migrator;
revoke create on schema storage from public;
revoke create on schema storage from etudes_migrator;
`;

const HOSTED_PROBE = `
do $probe$
begin
  if (select rolsuper from pg_roles where rolname = current_user) then
    raise exception 'migrator is superuser';
  end if;
  if pg_has_role(current_user, 'etudes_storage_owner', 'USAGE') then
    raise exception 'migrator can act as the storage owner';
  end if;
  begin
    create table if not exists storage.buckets (id text);
    raise exception 'create table if not exists storage.buckets was allowed';
  exception
    when insufficient_privilege then
      null;
  end;
end
$probe$;
`;
