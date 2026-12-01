-- 1.0.13c: owner accounts table "comptes", editable in the Supabase Table Editor. Replayable.
--
-- Request of the owner (Sidi): see AND edit the logins and passwords as a table in Supabase
-- (Table Editor), not through SQL queries. Clear-text passwords kept by his choice.
--
-- public.comptes: one row per Auth account.
--   id (= auth.users.id), email, mot_de_passe (clear text, NULL = unknown, only the bcrypt hash
--   exists), nom (profiles.full_name), role, establishment_id, centre (centre name, info only),
--   modifie_le.
-- Editing the table writes the real data (BEFORE triggers, SECURITY DEFINER):
--   * UPDATE mot_de_passe -> auth.users.encrypted_password (bcrypt, the format GoTrue checks)
--                            + private.mots_de_passe
--   * UPDATE email        -> auth.users.email, auth.identities, private.mots_de_passe
--   * UPDATE nom/role/establishment_id -> public.profiles (super_admin: centre emptied)
--   * INSERT (email, mot_de_passe, nom, role [, establishment_id]) -> public.creer_compte
--   * DELETE              -> deletes the Auth account (profile and book row follow by cascade)
-- Kept in sync when accounts change elsewhere (app, SQL functions): AFTER triggers on
-- auth.users, public.profiles, private.mots_de_passe and public.establishments (centre name).
-- A password changed outside this table (e.g. by the app) empties mot_de_passe (no longer known).
-- Loop guard: transaction-local setting app.comptes_sync = 'on' while a trigger writes the
-- other side.
-- API exposure: RLS forced, one "false" policy, no grant to anon/authenticated: the app API never
-- reads this table. The Table Editor (postgres, BYPASSRLS) and service_role see and edit all.

create schema if not exists private;

create or replace function private.comptes_sync_on()
returns boolean
language sql
stable
set search_path = ''
as $$ select coalesce(current_setting('app.comptes_sync', true), '') = 'on' $$;

create table if not exists public.comptes (
  id uuid primary key,
  email text,
  mot_de_passe text,
  nom text,
  role public.user_role,
  establishment_id uuid,
  centre text,
  modifie_le timestamptz not null default now()
);

comment on table public.comptes is
  'Comptes (identifiants + mots de passe en clair). Modifier une cellule met à jour le vrai compte.';

alter table public.comptes enable row level security;
alter table public.comptes force row level security;
drop policy if exists comptes_pas_d_api on public.comptes;
create policy comptes_pas_d_api on public.comptes for all to anon, authenticated using (false) with check (false);
revoke all on table public.comptes from public, anon, authenticated;
grant all on table public.comptes to service_role;

-- Fill: every Auth account, its profile, the known password (if set through the book).
-- (sync flag on so that, on replay, the existing table trigger does not write back)
select set_config('app.comptes_sync', 'on', false);
insert into public.comptes (id, email, mot_de_passe, nom, role, establishment_id, centre, modifie_le)
select u.id, lower(u.email),
       (select m.mot_de_passe from private.mots_de_passe m
         where m.user_id = u.id or (m.user_id is null and m.email = lower(u.email))
         order by m.modifie_le desc limit 1),
       p.full_name, p.role, p.establishment_id, e.name, now()
from auth.users u
left join public.profiles p on p.id = u.id
left join public.establishments e on e.id = p.establishment_id
on conflict (id) do update
  set email = excluded.email, mot_de_passe = coalesce(excluded.mot_de_passe, public.comptes.mot_de_passe),
      nom = excluded.nom, role = excluded.role, establishment_id = excluded.establishment_id,
      centre = excluded.centre;
select set_config('app.comptes_sync', 'off', false);

-- ---------------------------------------------------------------- edits made in the table
create or replace function private.comptes_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_id uuid;
  v_est uuid;
begin
  if private.comptes_sync_on() then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  perform set_config('app.comptes_sync', 'on', true);

  if tg_op = 'INSERT' then
    v_id := public.creer_compte(new.email, new.mot_de_passe, new.nom, new.role::text,
                                case when new.role = 'super_admin' then null else new.establishment_id end);
    new.id := v_id;
    new.email := lower(btrim(new.email));
    if new.role = 'super_admin' then new.establishment_id := null; end if;
    new.nom := btrim(new.nom);

  elsif tg_op = 'UPDATE' then
    new.id := old.id;
    v_email := lower(btrim(coalesce(new.email, '')));

    if v_email is distinct from lower(coalesce(old.email, '')) then
      if position('@' in v_email) = 0 then
        raise exception 'E-mail invalide : « % »', new.email;
      end if;
      update auth.users set email = v_email where id = old.id;
      if to_regclass('auth.identities') is not null then
        execute $sql$
          update auth.identities
             set identity_data = coalesce(identity_data, '{}'::jsonb) || jsonb_build_object('email', $2),
                 updated_at = now()
           where user_id = $1 and provider = 'email'
        $sql$ using old.id, v_email;
      end if;
      update private.mots_de_passe set email = v_email where user_id = old.id;
      new.email := v_email;
    end if;

    if coalesce(new.mot_de_passe, '') <> '' and new.mot_de_passe is distinct from old.mot_de_passe then
      update auth.users
         set encrypted_password = extensions.crypt(new.mot_de_passe, extensions.gen_salt('bf', 10))
       where id = old.id;
      delete from private.mots_de_passe where user_id = old.id and email <> new.email;
      insert into private.mots_de_passe (email, user_id, mot_de_passe, modifie_le)
      values (new.email, old.id, new.mot_de_passe, now())
      on conflict (email) do update
        set user_id = excluded.user_id, mot_de_passe = excluded.mot_de_passe, modifie_le = now();
    end if;

    if new.role = 'super_admin' then new.establishment_id := null; end if;
    if new.nom is distinct from old.nom
       or new.role is distinct from old.role
       or new.establishment_id is distinct from old.establishment_id then
      if exists (select 1 from public.profiles p where p.id = old.id) then
        update public.profiles
           set full_name = coalesce(btrim(new.nom), full_name),
               role = coalesce(new.role, role),
               establishment_id = new.establishment_id
         where id = old.id;
      elsif new.role is not null and coalesce(btrim(new.nom), '') <> '' then
        insert into public.profiles (id, establishment_id, role, full_name)
        values (old.id, new.establishment_id, new.role, btrim(new.nom));
      end if;
    end if;

  else -- DELETE
    delete from auth.users where id = old.id;
    perform set_config('app.comptes_sync', 'off', true);
    return old;
  end if;

  select e.name into new.centre from public.establishments e where e.id = new.establishment_id;
  if new.establishment_id is null then new.centre := null; end if;
  new.modifie_le := now();
  perform set_config('app.comptes_sync', 'off', true);
  return new;
end;
$$;

revoke all on function private.comptes_write() from public, anon, authenticated;

drop trigger if exists comptes_write on public.comptes;
create trigger comptes_write
  before insert or update or delete on public.comptes
  for each row execute function private.comptes_write();

-- ---------------------------------------------------------------- sync from the real data
create or replace function private.comptes_refresh(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('app.comptes_sync', 'on', true);
  if not exists (select 1 from auth.users u where u.id = p_id) then
    delete from public.comptes where id = p_id;
  else
    insert into public.comptes (id, email, mot_de_passe, nom, role, establishment_id, centre, modifie_le)
    select u.id, lower(u.email), m.mot_de_passe, p.full_name, p.role, p.establishment_id, e.name, now()
    from auth.users u
    left join public.profiles p on p.id = u.id
    left join public.establishments e on e.id = p.establishment_id
    left join private.mots_de_passe m on m.user_id = u.id
    where u.id = p_id
    on conflict (id) do update
      set email = excluded.email, mot_de_passe = excluded.mot_de_passe, nom = excluded.nom,
          role = excluded.role, establishment_id = excluded.establishment_id,
          centre = excluded.centre, modifie_le = now();
  end if;
  perform set_config('app.comptes_sync', 'off', true);
end;
$$;

revoke all on function private.comptes_refresh(uuid) from public, anon, authenticated;

create or replace function private.comptes_from_auth()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.comptes_sync_on() then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    perform private.comptes_refresh(old.id);
    return old;
  end if;
  if tg_op = 'UPDATE' and new.encrypted_password is distinct from old.encrypted_password then
    -- password changed outside the table: the clear copy is no longer valid
    delete from private.mots_de_passe where user_id = new.id;
  end if;
  perform private.comptes_refresh(new.id);
  return new;
end;
$$;

revoke all on function private.comptes_from_auth() from public, anon, authenticated;

drop trigger if exists comptes_from_auth on auth.users;
create trigger comptes_from_auth
  after insert or delete or update of email, encrypted_password on auth.users
  for each row execute function private.comptes_from_auth();

create or replace function private.comptes_from_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if private.comptes_sync_on() then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_table_name = 'mots_de_passe' then
    v_id := case when tg_op = 'DELETE' then old.user_id else new.user_id end;
  else
    v_id := case when tg_op = 'DELETE' then old.id else new.id end;
  end if;
  if v_id is not null then
    perform private.comptes_refresh(v_id);
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function private.comptes_from_row() from public, anon, authenticated;

drop trigger if exists comptes_from_profiles on public.profiles;
create trigger comptes_from_profiles
  after insert or update or delete on public.profiles
  for each row execute function private.comptes_from_row();

drop trigger if exists comptes_from_book on private.mots_de_passe;
create trigger comptes_from_book
  after insert or update or delete on private.mots_de_passe
  for each row execute function private.comptes_from_row();

create or replace function private.comptes_from_centre()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.name is distinct from old.name then
    perform set_config('app.comptes_sync', 'on', true);
    update public.comptes set centre = new.name where establishment_id = new.id;
    perform set_config('app.comptes_sync', 'off', true);
  end if;
  return new;
end;
$$;

revoke all on function private.comptes_from_centre() from public, anon, authenticated;

drop trigger if exists comptes_from_centre on public.establishments;
create trigger comptes_from_centre
  after update of name on public.establishments
  for each row execute function private.comptes_from_centre();

insert into public.schema_meta (version) values ('20261111040000')
on conflict (version) do nothing;
