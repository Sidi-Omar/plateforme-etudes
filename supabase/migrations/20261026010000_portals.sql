-- Read-only portals for guardians and adult learners.
-- Do not edit migrations already applied on the hosted project. Nothing here is applied remotely.

comment on column public.guardians.profile_id is
  'Login of the parent. One account covers every child who shares this guardian.';

comment on column public.learners.profile_id is
  'Login of an adult learner. A child never receives one.';

create or replace function private.can_view_learner(lid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select private.is_super_admin() or exists (
    select 1
    from public.learners l
    join public.profiles p on p.id = (select auth.uid())
    where l.id = lid
      and p.active
      and l.establishment_id = p.establishment_id
      and (
        p.role = 'center_admin'
        or (
          p.role = 'teacher'
          and exists (
            select 1
            from public.group_members gm
            join public.groups g on g.id = gm.group_id
            where gm.learner_id = l.id
              and gm.left_on is null
              and g.teacher_id = p.id
          )
        )
        or (
          p.role = 'guardian'
          and exists (
            select 1
            from public.guardians g
            where g.id = l.guardian_id
              and g.profile_id = p.id
              and g.establishment_id = l.establishment_id
          )
        )
        or (
          p.role = 'learner'
          and l.kind = 'adult'
          and l.profile_id = p.id
        )
      )
  )
$$;

create or replace function private.portal_login_email(profile_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select u.email
  from auth.users u
  join public.profiles p on p.id = u.id
  where profile_id is not null
    and u.id = profile_id
    and (
      private.is_super_admin()
      or (
        private.current_role() = 'center_admin'
        and p.establishment_id is not distinct from private.current_establishment_id()
        and p.role in ('guardian', 'learner')
      )
    )
$$;

revoke all on function private.portal_login_email(uuid) from public, anon;
grant execute on function private.portal_login_email(uuid) to authenticated;

-- Security definer so a group policy can see membership without re-entering RLS.
create or replace function private.portal_sees_group(gid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.group_members gm
    join public.profiles p on p.id = (select auth.uid())
    where gm.group_id = gid
      and gm.left_on is null
      and p.active
      and p.role in ('guardian', 'learner')
      and private.can_view_learner(gm.learner_id)
  )
$$;

revoke all on function private.portal_sees_group(uuid) from public, anon;
grant execute on function private.portal_sees_group(uuid) to authenticated;

create or replace function private.portal_sees_payment(learner uuid, guardian uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select private.current_role() in ('guardian', 'learner')
    and (
      (learner is not null and private.can_view_learner(learner))
      or exists (
        select 1
        from public.guardians g
        where guardian is not null
          and g.id = guardian
          and g.profile_id = (select auth.uid())
      )
    )
$$;

revoke all on function private.portal_sees_payment(uuid, uuid) from public, anon;
grant execute on function private.portal_sees_payment(uuid, uuid) to authenticated;

create or replace function public.guard_portal_link()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  linked_role text;
begin
  if new.profile_id is null then
    return new;
  end if;
  select role::text into linked_role from public.profiles where id = new.profile_id;
  if tg_table_name = 'learners' then
    if linked_role is distinct from 'learner' or new.kind is distinct from 'adult' then
      raise exception 'adult_login_only';
    end if;
    if exists (select 1 from public.guardians g where g.profile_id = new.profile_id) then
      raise exception 'login_already_linked';
    end if;
    return new;
  end if;
  if linked_role is distinct from 'guardian' then
    raise exception 'guardian_login_only';
  end if;
  if exists (select 1 from public.learners l where l.profile_id = new.profile_id) then
    raise exception 'login_already_linked';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_portal_link() from public, anon, authenticated;

drop trigger if exists learners_portal_link on public.learners;
create trigger learners_portal_link
before insert or update of profile_id, kind on public.learners
for each row execute function public.guard_portal_link();

drop trigger if exists guardians_portal_link on public.guardians;
create trigger guardians_portal_link
before insert or update of profile_id on public.guardians
for each row execute function public.guard_portal_link();

create or replace function public.guard_profile_membership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  claims text := nullif(current_setting('request.jwt.claims', true), '');
begin
  if claims is null then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.id = (select auth.uid()) or new.role::text = 'super_admin' then
      raise exception 'forbidden';
    end if;
    if private.is_super_admin() and new.role::text in ('center_admin', 'teacher', 'guardian', 'learner') then
      return new;
    end if;
    if private.current_role() = 'center_admin'
       and new.role::text in ('teacher', 'guardian', 'learner')
       and new.establishment_id = private.current_establishment_id() then
      return new;
    end if;
    raise exception 'forbidden';
  end if;

  if old.id = (select auth.uid()) then
    raise exception 'forbidden';
  end if;
  if private.is_super_admin() then
    return old;
  end if;
  if private.current_role() = 'center_admin'
     and old.role::text in ('teacher', 'guardian', 'learner')
     and old.establishment_id = private.current_establishment_id() then
    return old;
  end if;
  raise exception 'forbidden';
end;
$$;

revoke all on function public.guard_profile_membership() from public, anon, authenticated;

-- The admin branch reads the new row itself, so INSERT ... RETURNING works.
-- Portal and teacher visibility stay in can_view_learner, which does not re-enter this policy.
drop policy if exists learners_select on public.learners;
create policy learners_select on public.learners
for select to authenticated
using (
  private.is_super_admin()
  or (
    establishment_id = private.current_establishment_id()
    and private.current_role() = 'center_admin'
  )
  or private.can_view_learner(id)
);

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
for select to authenticated
using (
  id = (select auth.uid())
  or private.is_super_admin()
  or (
    establishment_id = private.current_establishment_id()
    and private.current_role() in ('center_admin', 'teacher')
  )
);

drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles
for insert to authenticated
with check (
  private.is_super_admin()
  or (
    private.current_role() = 'center_admin'
    and establishment_id = private.current_establishment_id()
    and role in ('teacher', 'guardian', 'learner')
  )
);

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
for update to authenticated
using (
  private.is_super_admin()
  or (
    private.current_role() = 'center_admin'
    and establishment_id = private.current_establishment_id()
  )
  or (
    id = (select auth.uid())
    and private.current_role() in ('teacher', 'center_admin')
  )
)
with check (
  private.is_super_admin()
  or (
    private.current_role() = 'center_admin'
    and establishment_id = private.current_establishment_id()
    and role::text <> 'super_admin'
  )
  or (
    id = (select auth.uid())
    and private.current_role() in ('teacher', 'center_admin')
  )
);

drop policy if exists profiles_delete on public.profiles;
create policy profiles_delete on public.profiles
for delete to authenticated
using (
  private.is_super_admin()
  or (
    private.current_role() = 'center_admin'
    and establishment_id = private.current_establishment_id()
    and role in ('teacher', 'guardian', 'learner')
    and id <> (select auth.uid())
  )
);

drop policy if exists groups_select on public.groups;
create policy groups_select on public.groups
for select to authenticated
using (
  private.is_super_admin()
  or (
    establishment_id = private.current_establishment_id()
    and (
      private.current_role() = 'center_admin'
      or teacher_id = (select auth.uid())
    )
  )
  or private.portal_sees_group(id)
);

drop policy if exists payments_all on public.payments;
drop policy if exists payments_portal_select on public.payments;
create policy payments_select on public.payments
for select to authenticated
using (
  private.is_super_admin()
  or (private.current_role() = 'center_admin' and establishment_id = private.current_establishment_id())
  or private.portal_sees_payment(learner_id, guardian_id)
);
create policy payments_insert on public.payments
for insert to authenticated
with check (
  private.is_super_admin()
  or (private.current_role() = 'center_admin' and establishment_id = private.current_establishment_id())
);
create policy payments_update on public.payments
for update to authenticated
using (
  private.is_super_admin()
  or (private.current_role() = 'center_admin' and establishment_id = private.current_establishment_id())
)
with check (
  private.is_super_admin()
  or (private.current_role() = 'center_admin' and establishment_id = private.current_establishment_id())
);
create policy payments_delete on public.payments
for delete to authenticated
using (
  private.is_super_admin()
  or (private.current_role() = 'center_admin' and establishment_id = private.current_establishment_id())
);

insert into public.schema_meta (version) values ('20261026010000')
on conflict (version) do nothing;
