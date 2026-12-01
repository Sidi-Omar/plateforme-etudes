-- 1.0.13c: permanent deletion of a centre (super admin only). Replayable.
--
-- Why DELETE FROM establishments failed: every audited table (13 audit triggers) writes an
-- audit_log row on each delete/update, including the rows removed or nulled by the ON DELETE
-- CASCADE / SET NULL of the centre. Those rows carry the establishment_id of the centre being
-- deleted, so audit_log_establishment_id_fkey refuses them and the whole statement rolls back
-- (the app then shows "hard_delete_blocked"). The establishment's own AFTER DELETE audit row
-- hits the same foreign key.
--
-- Fix: the audit skips a row whose centre no longer exists (only possible while that centre is
-- being deleted: its audit history is deleted with it). Every other write is audited as before.

create or replace function public.audit_sensitive()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  payload jsonb;
  eid uuid;
  row_id uuid;
  act public.audit_action;
begin
  if tg_op = 'INSERT' then
    act := 'create';
    payload := to_jsonb(new);
  elsif tg_op = 'UPDATE' then
    act := 'update';
    payload := jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new));
  else
    act := 'delete';
    payload := to_jsonb(old);
  end if;
  eid := nullif(payload ->> 'establishment_id', '')::uuid;
  if tg_op = 'UPDATE' then
    eid := nullif(payload -> 'after' ->> 'establishment_id', '')::uuid;
    row_id := nullif(payload -> 'after' ->> 'id', '')::uuid;
  else
    row_id := nullif(payload ->> 'id', '')::uuid;
  end if;
  -- Centre being deleted: its journal goes with it, nothing to write.
  if eid is not null and not exists (select 1 from public.establishments e where e.id = eid) then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;
  insert into public.audit_log (establishment_id, actor_id, action, entity, entity_id, summary)
  values (eid, auth.uid(), act, tg_argv[0], row_id, payload);
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.audit_sensitive() from public, anon, authenticated;

-- Deletes a centre and all its data: learners, guardians, circles, slots, members, sessions,
-- attendance, recitations/evaluations, memorisation logs, home revisions, payments and
-- allocations, grades, tiers, settings, views, receipt counters, staff/portal profiles and the
-- centre's audit journal. Auth logins (auth.users) are NOT deleted here: their ids are returned
-- in "auth_user_ids" so they can be removed in Supabase Authentication. Never a super admin.
-- Allowed for: a super admin (JWT), the service role, or a session without JWT (SQL editor).
create or replace function public.hard_delete_establishment(p_id uuid, p_confirm_name text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  claims text := nullif(current_setting('request.jwt.claims', true), '');
  old_claims text := coalesce(current_setting('request.jwt.claims', true), '');
  old_sub text := coalesce(current_setting('request.jwt.claim.sub', true), '');
  center_name text;
  logins uuid[];
  counts jsonb;
begin
  if claims is not null
     and coalesce(claims::jsonb ->> 'role', '') <> 'service_role'
     and not coalesce(private.is_super_admin(), false) then
    raise exception 'forbidden';
  end if;

  select e.name into center_name from public.establishments e where e.id = p_id for update;
  if not found then
    raise exception 'establishment_not_found';
  end if;
  if p_confirm_name is null or p_confirm_name <> center_name then
    raise exception 'confirm_name';
  end if;
  if exists (select 1 from public.profiles p where p.establishment_id = p_id and p.role::text = 'super_admin') then
    raise exception 'super_admin_attached';
  end if;

  select coalesce(array_agg(p.id order by p.id), '{}') into logins
  from public.profiles p
  where p.establishment_id = p_id and p.role::text <> 'super_admin';

  counts := jsonb_build_object(
    'learners', (select count(*) from public.learners where establishment_id = p_id),
    'guardians', (select count(*) from public.guardians where establishment_id = p_id),
    'groups', (select count(*) from public.groups where establishment_id = p_id),
    'sessions', (select count(*) from public.class_sessions where establishment_id = p_id),
    'attendance', (select count(*) from public.attendance_marks where establishment_id = p_id),
    'evaluations', (select count(*) from public.quran_evaluations where establishment_id = p_id),
    'memorization_logs', (select count(*) from public.quran_memorization_logs where establishment_id = p_id),
    'payments', (select count(*) from public.payments where establishment_id = p_id),
    'profiles', (select count(*) from public.profiles where establishment_id = p_id),
    'audit_log', (select count(*) from public.audit_log where establishment_id = p_id)
  );

  -- The lifecycle guards (has_history, no_delete, forbidden...) protect day-to-day app use;
  -- they only apply when a JWT is present. Lift them for this transaction, then restore.
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);

  -- Leaves first, so no ON DELETE RESTRICT (payments/allocations -> learners/guardians,
  -- learners -> guardians) can stop the cascade, then the centre (cascades everything else).
  delete from public.payment_allocations where establishment_id = p_id;
  delete from public.payments where establishment_id = p_id;
  delete from public.learners where establishment_id = p_id;
  delete from public.guardians where establishment_id = p_id;
  delete from public.establishments where id = p_id;
  delete from public.audit_log where establishment_id = p_id;

  perform set_config('request.jwt.claims', old_claims, true);
  perform set_config('request.jwt.claim.sub', old_sub, true);

  return jsonb_build_object(
    'deleted', p_id,
    'name', center_name,
    'counts', counts,
    'auth_user_ids', to_jsonb(logins)
  );
end;
$$;

revoke all on function public.hard_delete_establishment(uuid, text) from public, anon;
grant execute on function public.hard_delete_establishment(uuid, text) to authenticated, service_role;

insert into public.schema_meta (version) values ('20261111010000')
on conflict (version) do nothing;
