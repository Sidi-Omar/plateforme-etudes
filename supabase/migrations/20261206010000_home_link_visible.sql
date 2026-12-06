-- 1.5.6: the personal home-revision link stays visible on the learner's file (director and the learner's teacher).
-- The token is kept sealed (AES-256-GCM, key held by the server, never in the database) next to its hash.
-- The hash stays the only thing used to accept the link. Additive: one nullable column.
-- Links created before this version have no sealed token: they stay hidden until « Renouveler ».

alter table public.home_revision_links add column if not exists token_sealed text;

comment on column public.home_revision_links.token_sealed is
  'Personal link token sealed with AES-256-GCM by the server (key from HOME_LINK_SECRET, else the service key). Read only by the server, after an RLS access check on the learner, to show the link again. Null for links created before 1.5.6.';

insert into public.schema_meta (version) values ('20261206010000')
on conflict (version) do nothing;
