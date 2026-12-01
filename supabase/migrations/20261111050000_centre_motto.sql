-- Devise du centre : phrase libre affichée sous le nom du centre dans l'en-tête.
-- Vide (null) = rien n'est affiché. Le directeur la modifie dans « ملف المركز »,
-- le super administrateur dans la fiche du centre, le propriétaire dans le Table Editor.
-- guard_establishment ne liste pas cette colonne : le directeur peut la changer pour son centre.

alter table public.establishments
  add column if not exists motto text;

comment on column public.establishments.motto is
  'Devise du centre affichée sous son nom dans l''en-tête. Null ou vide : rien n''est affiché.';

insert into public.schema_meta (version) values ('20261111050000')
on conflict (version) do nothing;
