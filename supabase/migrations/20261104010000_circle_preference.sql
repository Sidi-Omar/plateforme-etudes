-- Personal default for the session circle: 8 athmān or 16 sixteenths of one hizb.
-- Not applied on the hosted project from this change. The demo applies it when it next boots.

alter table public.display_preferences
  add column if not exists circle_parts smallint not null default 8;

alter table public.display_preferences
  drop constraint if exists display_preferences_circle;

alter table public.display_preferences
  add constraint display_preferences_circle check (circle_parts in (8, 16));

comment on column public.display_preferences.circle_parts is
  'Default circle on the session sheet for this account. 8 athmān or 16 sixteenths. A learner paced at 1/16 still opens on 16.';

insert into public.schema_meta (version) values ('20261104010000')
on conflict (version) do nothing;
