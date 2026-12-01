-- Emergency lock applied on the hosted project as directory_readonly.
-- profiles_directory was created security definer, and Supabase's default
-- privileges granted INSERT, UPDATE and DELETE to authenticated. Do not edit
-- the migrations already applied before this file.

revoke insert, update, delete, truncate, references, trigger on table public.profiles_directory from authenticated, anon, public;
grant select on table public.profiles_directory to authenticated;

insert into public.schema_meta (version) values ('20261020234500')
on conflict (version) do nothing;
