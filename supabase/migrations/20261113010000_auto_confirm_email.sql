-- 1.1.0: repo copy of the trigger applied live by SQL on 11 Nov 2026 (already present online).
-- Every Auth account is confirmed at creation/update: no confirmation e-mail is needed to sign in.
-- Idempotent: create or replace + drop trigger if exists (re-applying online changes nothing).

create schema if not exists private;

create or replace function private.auto_confirm_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email_confirmed_at is null then
    new.email_confirmed_at := now();
  end if;
  return new;
end
$$;

revoke all on function private.auto_confirm_email() from public, anon, authenticated;

drop trigger if exists auto_confirm_email on auth.users;
create trigger auto_confirm_email
  before insert or update on auth.users
  for each row execute function private.auto_confirm_email();

insert into public.schema_meta (version) values ('20261113010000')
on conflict (version) do nothing;
