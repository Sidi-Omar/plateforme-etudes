# Rapport v1.0.12 — séance antérieure et parties isolées

10 novembre 2026. Rien n’est appliqué sur Supabase. Rien n’est déployé.

## Ce qui a changé

« Nouvelle séance » ouvre un cercle à une date, aujourd’hui par défaut. Une date passée est acceptée, une date future non. Si la séance existe déjà, c’est elle qui s’ouvre : l’unicité `(group_id, session_date)` et la politique `sessions_insert` restent en place.

Un clic sur une partie du hizb ne sélectionne que cette partie. Plusieurs parties non contiguës peuvent être choisies, et un second clic les retire. La carte des 60 hizbs et l’avancement comptent ces parties, en 1/4, 1/8 et 1/16, sans remplir les trous.

La séance liste les élèves du cercle. Une récitation les marque présents. Les autres restent gris, « à confirmer », jusqu’à un clic Présent ou Absent. Les gros boutons de présence ont été retirés.

Le cercle s’ouvre sur les élèves, avec les hizbs mémorisés, la dernière récitation et l’assiduité. Le professeur ne voit plus la colonne professeur. La direction voit le nom du professeur sur les séances, y compris plusieurs séances le même jour.

## Migration

Oui. `supabase/migrations/20261110010000_isolated_parts.sql`

Elle ajoute `quran_evaluations.unit_parts`. Vide, l’intervalle déjà enregistré est conservé. Renseignée, seules les parties listées comptent. Aucune ligne n’est supprimée.

## Tests

140 tests passent. Les 3 tests de rejeu Postgres ne démarrent pas sur cette machine : elle n’a pas de rôle `postgres`.
