# Rapport v1.0.11 — vue élève centrée sur l’avancement

9 novembre 2026. Demandé par Sidi. Rien n’est appliqué sur Supabase. Rien n’est déployé sur Vercel.

## Ce qui a changé

Sur la feuille de séance, le professeur touche un élève et voit d’abord son avancement : les 60 hizbs, tous affichés, colorés en vert s’ils sont acquis, en sable avec la fraction réalisée s’ils sont en cours, en gris s’ils ne sont pas commencés. Le nom, la date de naissance et le lien vers la fiche sont dans l’onglet Fiche.

Un numéro de hizb ouvre la saisie déjà connue (nouveau ou révision, appréciation, commentaire, cercle). La saisie suit la découpe courante de l’élève : 1/16, 1/8 ou 1/4. Un clic change cette découpe. Elle est reprise à la séance suivante. Chaque récitation conserve la découpe avec laquelle elle a été faite : changer la découpe ne réécrit pas l’historique.

Plusieurs récitations du même élève tiennent dans la même séance, nouvelles ou révisions. L’enregistrement des présences ne les efface plus. La révision de plusieurs hizbs reste disponible sous la carte. L’annulation de séance, l’historique et les rapports restent en place. Le mode démo PGlite applique la migration au démarrage.

La limite constatée dans le code : `saveSessionSheet` effaçait toutes les évaluations de l’élève pour la séance, puis n’en réécrivait qu’une seule de genre `new`. L’index `quran_evaluations_one_new_per_session` interdisait la même chose en base.

## Tests

136 tests passent. Les 3 tests de rejeu Postgres (`tests/postgres-replay.test.ts`) n’ont pas pu démarrer ici : la machine n’a pas de rôle `postgres`. La nouvelle migration est rejouée par les tests PGlite, y compris deux passages « nouveau » dans la même séance, le quart, et le fait qu’un professeur ne peut changer que la découpe.

## Migration à appliquer, avec l’accord de Sidi

Une seule migration nouvelle, additive, sans suppression de lignes :

`supabase/migrations/20261109010000_learner_division.sql`

Elle autorise la découpe 4, retire l’unicité d’une seule récitation « nouveau » par séance, et permet au professeur de mettre à jour cette découpe. `20261104010000_circle_preference.sql` (v1.0.10) reste aussi à appliquer si elle ne l’a pas encore été.
