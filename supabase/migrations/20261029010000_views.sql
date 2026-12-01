-- Personal list layouts, named views, and dashboard blocks.
-- Do not apply this file on hosted Supabase until Sidi validates it.

create table public.view_preferences (
  user_id uuid not null references public.profiles (id) on delete cascade,
  establishment_id uuid references public.establishments (id) on delete cascade,
  screen text not null,
  columns text[] not null,
  sort_key text,
  sort_dir text,
  filters jsonb not null default '{}'::jsonb,
  page_size int not null default 25,
  updated_at timestamptz not null default now(),
  primary key (user_id, screen),
  constraint view_preferences_screen check (
    screen in ('learners', 'teachers', 'groups', 'sessions', 'guardians', 'payments', 'unpaid', 'exams', 'centers')
  ),
  constraint view_preferences_columns check (cardinality(columns) between 1 and 24),
  constraint view_preferences_sort check (
    sort_dir is null or sort_dir in ('asc', 'desc')
  ),
  constraint view_preferences_filters check (jsonb_typeof(filters) = 'object'),
  constraint view_preferences_page check (page_size in (10, 25, 50))
);

create table public.saved_views (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  establishment_id uuid references public.establishments (id) on delete cascade,
  screen text not null,
  name text not null,
  columns text[] not null,
  sort_key text,
  sort_dir text,
  filters jsonb not null default '{}'::jsonb,
  shared boolean not null default false,
  created_at timestamptz not null default now(),
  constraint saved_views_screen check (
    screen in ('learners', 'teachers', 'groups', 'sessions', 'guardians', 'payments', 'unpaid', 'exams', 'centers')
  ),
  constraint saved_views_name check (char_length(btrim(name)) between 1 and 80),
  constraint saved_views_columns check (cardinality(columns) between 1 and 24),
  constraint saved_views_sort check (sort_dir is null or sort_dir in ('asc', 'desc')),
  constraint saved_views_filters check (jsonb_typeof(filters) = 'object')
);

create index saved_views_screen_idx on public.saved_views (establishment_id, screen) where shared;

create table public.dashboard_layouts (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  establishment_id uuid references public.establishments (id) on delete cascade,
  blocks jsonb not null,
  updated_at timestamptz not null default now(),
  constraint dashboard_layouts_blocks check (jsonb_typeof(blocks) = 'array')
);

comment on table public.view_preferences is
  'Column, sort, and filter choices for one account and one list. Never a grant of extra data.';
comment on table public.saved_views is
  'Named layouts. shared is visible to the same center. Only direction may share.';
comment on table public.dashboard_layouts is
  'Ordered dashboard blocks for one account.';

create or replace function public.guard_view_row()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  claims text := nullif(current_setting('request.jwt.claims', true), '');
begin
  if claims is null then
    return new;
  end if;
  if new.user_id is distinct from (select auth.uid()) then
    raise exception 'forbidden';
  end if;
  if private.is_super_admin() then
    return new;
  end if;
  if new.establishment_id is distinct from private.current_establishment_id() then
    raise exception 'forbidden';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_view_row() from public, anon, authenticated;

create or replace function public.guard_saved_view()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  claims text := nullif(current_setting('request.jwt.claims', true), '');
begin
  if claims is null then
    return new;
  end if;
  if new.user_id is distinct from (select auth.uid()) then
    raise exception 'forbidden';
  end if;
  if new.shared and private.current_role() not in ('center_admin', 'super_admin') then
    raise exception 'forbidden';
  end if;
  if private.is_super_admin() then
    return new;
  end if;
  if new.establishment_id is distinct from private.current_establishment_id() then
    raise exception 'forbidden';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_saved_view() from public, anon, authenticated;

create trigger view_preferences_guard
before insert or update on public.view_preferences
for each row execute function public.guard_view_row();

create trigger dashboard_layouts_guard
before insert or update on public.dashboard_layouts
for each row execute function public.guard_view_row();

create trigger saved_views_guard
before insert or update on public.saved_views
for each row execute function public.guard_saved_view();

alter table public.view_preferences enable row level security;
alter table public.view_preferences force row level security;
alter table public.saved_views enable row level security;
alter table public.saved_views force row level security;
alter table public.dashboard_layouts enable row level security;
alter table public.dashboard_layouts force row level security;

create policy view_preferences_select on public.view_preferences
for select to authenticated
using (user_id = (select auth.uid()));

create policy view_preferences_insert on public.view_preferences
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (
    private.is_super_admin()
    or establishment_id = private.current_establishment_id()
  )
);

create policy view_preferences_update on public.view_preferences
for update to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and (
    private.is_super_admin()
    or establishment_id = private.current_establishment_id()
  )
);

create policy view_preferences_delete on public.view_preferences
for delete to authenticated
using (user_id = (select auth.uid()));

create policy saved_views_select on public.saved_views
for select to authenticated
using (
  user_id = (select auth.uid())
  or (
    shared
    and establishment_id is not null
    and (
      establishment_id = private.current_establishment_id()
      or private.is_super_admin()
    )
  )
);

create policy saved_views_insert on public.saved_views
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (
    not shared
    or private.current_role() in ('center_admin', 'super_admin')
  )
  and (
    private.is_super_admin()
    or establishment_id = private.current_establishment_id()
  )
);

create policy saved_views_update on public.saved_views
for update to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and (
    not shared
    or private.current_role() in ('center_admin', 'super_admin')
  )
  and (
    private.is_super_admin()
    or establishment_id = private.current_establishment_id()
  )
);

create policy saved_views_delete on public.saved_views
for delete to authenticated
using (user_id = (select auth.uid()));

create policy dashboard_layouts_select on public.dashboard_layouts
for select to authenticated
using (user_id = (select auth.uid()));

create policy dashboard_layouts_insert on public.dashboard_layouts
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (
    private.is_super_admin()
    or establishment_id = private.current_establishment_id()
  )
);

create policy dashboard_layouts_update on public.dashboard_layouts
for update to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and (
    private.is_super_admin()
    or establishment_id = private.current_establishment_id()
  )
);

create policy dashboard_layouts_delete on public.dashboard_layouts
for delete to authenticated
using (user_id = (select auth.uid()));

revoke all on table public.view_preferences from public, anon, authenticated;
revoke all on table public.saved_views from public, anon, authenticated;
revoke all on table public.dashboard_layouts from public, anon, authenticated;
grant select, insert, update, delete on table public.view_preferences to authenticated;
grant select, insert, update, delete on table public.saved_views to authenticated;
grant select, insert, update, delete on table public.dashboard_layouts to authenticated;

create table public.display_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  establishment_id uuid references public.establishments (id) on delete cascade,
  text_size text not null default 'normal',
  density text not null default 'comfortable',
  updated_at timestamptz not null default now(),
  constraint display_preferences_text check (text_size in ('normal', 'large', 'xlarge')),
  constraint display_preferences_density check (density in ('comfortable', 'compact'))
);

comment on table public.display_preferences is
  'Text size and density for one account. Applied by the shell, never a grant of extra data.';

create trigger display_preferences_guard
before insert or update on public.display_preferences
for each row execute function public.guard_view_row();

alter table public.display_preferences enable row level security;
alter table public.display_preferences force row level security;

create policy display_preferences_select on public.display_preferences
for select to authenticated
using (user_id = (select auth.uid()));

create policy display_preferences_insert on public.display_preferences
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (
    private.is_super_admin()
    or establishment_id = private.current_establishment_id()
  )
);

create policy display_preferences_update on public.display_preferences
for update to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and (
    private.is_super_admin()
    or establishment_id = private.current_establishment_id()
  )
);

create policy display_preferences_delete on public.display_preferences
for delete to authenticated
using (user_id = (select auth.uid()));

revoke all on table public.display_preferences from public, anon, authenticated;
grant select, insert, update, delete on table public.display_preferences to authenticated;

insert into public.schema_meta (version) values ('20261029010000')
on conflict (version) do nothing;
