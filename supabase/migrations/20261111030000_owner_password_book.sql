-- 1.0.13c: owner password book. Replayable.
--
-- Request of the owner (Sidi), maintained after being warned of the risk: he sets the account
-- passwords himself and wants to read them back from the Supabase SQL editor.
--
-- * private.mots_de_passe: clear-text copy of the passwords set through the functions below.
--   Schema private is not exposed by the API; no grant to anon/authenticated; RLS on, no policy.
-- * public.definir_mot_de_passe(email, mot_de_passe): sets auth.users.encrypted_password with
--   bcrypt (pgcrypto crypt/gen_salt('bf'), the format GoTrue checks at sign-in) and records it.
-- * public.creer_compte(email, mot_de_passe, nom, role, establishment_id): creates the login
--   (auth.users + auth.identities, same shape as the accounts already created in SQL) and the
--   profile, and records the password.
-- Both functions run only without JWT (SQL editor) or as service_role: execute revoked from
-- public/anon/authenticated, and private.owner_bypass() checked inside.
-- Passwords set before this migration are NOT in the book (they are only stored as hashes):
-- they must be set again with definir_mot_de_passe to become readable.
-- Local demo (PGlite): no pgcrypto and no auth.identities; the functions are created but are
-- meant for the hosted database.

create schema if not exists private;

create table if not exists private.mots_de_passe (
  email text primary key,
  user_id uuid references auth.users (id) on delete cascade,
  mot_de_passe text not null,
  modifie_le timestamptz not null default now()
);

alter table private.mots_de_passe enable row level security;
revoke all on table private.mots_de_passe from public, anon, authenticated;
grant all on table private.mots_de_passe to service_role;

create or replace function public.definir_mot_de_passe(p_email text, p_mot_de_passe text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_id uuid;
begin
  if not private.owner_bypass() then
    raise exception 'forbidden';
  end if;
  if coalesce(p_mot_de_passe, '') = '' then
    raise exception 'Mot de passe vide pour %', v_email;
  end if;
  select u.id into v_id from auth.users u where lower(u.email) = v_email;
  if v_id is null then
    raise exception 'Aucun compte Auth avec l''e-mail « % »', v_email;
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_mot_de_passe, extensions.gen_salt('bf', 10))
   where id = v_id;
  insert into private.mots_de_passe (email, user_id, mot_de_passe, modifie_le)
  values (v_email, v_id, p_mot_de_passe, now())
  on conflict (email) do update
    set user_id = excluded.user_id, mot_de_passe = excluded.mot_de_passe, modifie_le = now();
  return 'Mot de passe défini pour ' || v_email;
end;
$$;

revoke all on function public.definir_mot_de_passe(text, text) from public, anon, authenticated;
grant execute on function public.definir_mot_de_passe(text, text) to service_role;

create or replace function public.creer_compte(
  p_email text,
  p_mot_de_passe text,
  p_nom text,
  p_role text,
  p_establishment_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_id uuid := gen_random_uuid();
  v_hash text;
begin
  if not private.owner_bypass() then
    raise exception 'forbidden';
  end if;
  if position('@' in v_email) = 0 then
    raise exception 'E-mail invalide : « % »', v_email;
  end if;
  if coalesce(p_mot_de_passe, '') = '' then
    raise exception 'Mot de passe vide pour %', v_email;
  end if;
  if coalesce(btrim(p_nom), '') = '' then
    raise exception 'Nom vide pour %', v_email;
  end if;
  if p_role not in ('super_admin', 'center_admin', 'teacher') then
    raise exception 'Rôle « % » non géré : super_admin, center_admin ou teacher', p_role;
  end if;
  if p_role = 'super_admin' and p_establishment_id is not null then
    raise exception 'Un super_admin n''a pas de centre (p_establishment_id doit être null)';
  end if;
  if p_role <> 'super_admin' then
    if p_establishment_id is null then
      raise exception 'Le rôle % demande un centre (p_establishment_id)', p_role;
    end if;
    if not exists (select 1 from public.establishments e where e.id = p_establishment_id) then
      raise exception 'Centre introuvable : %', p_establishment_id;
    end if;
  end if;
  if exists (select 1 from auth.users u where lower(u.email) = v_email) then
    raise exception 'Un compte existe déjà avec l''e-mail « % » : utilise definir_mot_de_passe', v_email;
  end if;

  v_hash := extensions.crypt(p_mot_de_passe, extensions.gen_salt('bf', 10));

  if to_regclass('auth.identities') is not null then
    -- Hosted Supabase: same shape as the accounts already created in SQL (GoTrue-compatible:
    -- token columns as empty strings, never null).
    execute $sql$
      insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change_token_new, email_change
      ) values (
        '00000000-0000-0000-0000-000000000000', $1, 'authenticated', 'authenticated', $2, $3, now(),
        '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(),
        '', '', '', ''
      )
    $sql$ using v_id, v_email, v_hash;
    execute $sql$
      insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values ($1::text, $1, jsonb_build_object('sub', $1::text, 'email', $2, 'email_verified', true), 'email', now(), now(), now())
    $sql$ using v_id, v_email;
  else
    insert into auth.users (id, email, encrypted_password, email_confirmed_at)
    values (v_id, v_email, v_hash, now());
  end if;

  insert into public.profiles (id, establishment_id, role, full_name)
  values (v_id, case when p_role = 'super_admin' then null else p_establishment_id end,
          p_role::public.user_role, btrim(p_nom));

  insert into private.mots_de_passe (email, user_id, mot_de_passe, modifie_le)
  values (v_email, v_id, p_mot_de_passe, now())
  on conflict (email) do update
    set user_id = excluded.user_id, mot_de_passe = excluded.mot_de_passe, modifie_le = now();

  return v_id;
end;
$$;

revoke all on function public.creer_compte(text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.creer_compte(text, text, text, text, uuid) to service_role;

insert into public.schema_meta (version) values ('20261111030000')
on conflict (version) do nothing;
