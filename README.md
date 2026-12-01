# Gestion d’établissement scolaire

Premier livrable d’une plateforme SaaS de gestion d’établissement. Le cœur (apprenants, groupes, enseignants, présences, cotisations) est générique. Le premier client est un centre de mémorisation du Coran au Maroc, qui accueille des enfants et des adultes : le suivi de la mémorisation vit dans un module à part (`src/modules/quran`, tables `quran_*`).

Le nom affiché est un réglage de plateforme, en français et en arabe. La valeur livrée est « Plateforme Études » / « منصة الدراسات ». Un super-admin la change dans **Réglages**. Chaque établissement garde son propre nom, affiché à côté. Les variables `PLATFORM_NAME_FR`, `PLATFORM_NAME_AR` et `PLATFORM_RECEIPT_PREFIX` ne servent que si la ligne `platform_settings` est absente.

L’interface est bilingue, arabe (sens droite-gauche, langue par défaut) et français. Les montants sont en dirhams (MAD). L’application est une PWA : on peut l’installer depuis le navigateur du téléphone.

## Démarrage local sans Supabase (mode démo)

Aucune clé n’est nécessaire. En développement, si `DATABASE_URL` est absent, l’application ouvre un Postgres embarqué (PGlite) dans `.data/pglite`, applique les migrations et charge un centre fictif.

```bash
npm install
npm run dev
```

Ouvrir [http://127.0.0.1:3457](http://127.0.0.1:3457). Le premier chargement après connexion crée la base (quelques secondes).

Mot de passe commun : `Demo-Access-2026`

| Rôle | Courriel |
| --- | --- |
| Super-admin de la plateforme | `super@demo.local` |
| Directrice du centre | `admin@demo.local` |
| Professeur (garçons et adultes) | `teacher@demo.local` |
| Professeure (filles) | `teacher2@demo.local` |

Le centre de démonstration est **مركز النور للتحفيظ / Centre An-Nour**, à Casablanca. Toutes les personnes sont fictives.

Pour effacer les données fictives : arrêter le serveur, supprimer le dossier `.data`, relancer. Une nouvelle version applique seule les migrations manquantes au prochain démarrage, puis complète les séances de démonstration si elles manquent. La base déjà présente sur le poste n’a pas à être supprimée pour passer à la 1.0.9a : seules les versions absentes de `schema_meta` s’appliquent au démarrage de la démo. Une démo déjà passée par la 1.0.9 a déjà `20261030010000` et `20261031010000` ; elle continue avec ce schéma. Le logo de démonstration, s’il est téléversé, reste dans `.data/logos` et n’est pas versionné. Les récitations et la simulation déjà saisies restent. Les examens de la simulation, ainsi que les absences forcées en fin de parcours, n’apparaissent qu’après `npm run seed:simulation -- --reset`. Les hizbs du début peu révisés se voient dès la mise à jour, avec le délai de 30 jours. `npm run seed:simulation` sans `--reset` ajoute, s’ils manquent, les portails `sim.parent1@demo.local` (deux enfants), `sim.parent2@demo.local`, `sim.parent3@demo.local`, `sim.adult1@demo.local` et `sim.adult2@demo.local`, ainsi que les liens de révision à la maison. Ils utilisent le mot de passe indiqué plus haut. Le lien de démonstration est décrit dans `docs/simulation.md`. `npm run seed:simulation -- --supabase` refuse toute cible autre que localhost.

Pour remplir le centre avec une simulation reproductible (60 apprenants, cinq semaines), voir [docs/simulation.md](docs/simulation.md). Arrêter le serveur avant `npm run seed:simulation`.

`DEMO_MODE=true` force ce mode même si `DATABASE_URL` est défini. `DEMO_MODE=false` force Supabase. En production, sans `DEMO_MODE`, le mode démo est éteint : une configuration manquante affiche l’écran de mise en route, pas des données fictives.

## Variables d’environnement

Copier `.env.example` vers `.env.local`.

| Variable | Rôle |
| --- | --- |
| `DEMO_MODE` | `true` ou `false`. Vide : démo en développement si `DATABASE_URL` est absent. |
| `DEMO_AUTH_SECRET` | Secret HMAC du cookie de démo. En production démo, le définir. |
| `NEXT_PUBLIC_SUPABASE_URL` | URL du projet Supabase. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Clé anon, utilisée seulement pour la session Auth. |
| `SUPABASE_SERVICE_ROLE_KEY` | Création des comptes (professeur, admin de centre). Jamais exposée au navigateur. |
| `DATABASE_URL` | Chaîne Postgres du rôle `postgres` (pooler transaction, port 6543). L’application fait `SET LOCAL ROLE authenticated` pour que les politiques RLS s’appliquent. Serveur seulement. |
| `NEXT_PUBLIC_SITE_URL` | Origine publique, sans slash final. Sert aux e-mails d’invitation et de réinitialisation. |
| `PLATFORM_NAME_FR` | Repli si `platform_settings` n’a pas de ligne. Défaut : Plateforme Études. |
| `PLATFORM_NAME_AR` | Même rôle, en arabe. Défaut : منصة الدراسات. |
| `PLATFORM_RECEIPT_PREFIX` | Préfixe des prochains reçus dans ce repli. Défaut : `ETUDES`. |

## Projet Supabase et migrations

Prérequis : [Supabase CLI](https://supabase.com/docs/guides/cli), Docker pour la pile locale.

```bash
supabase start
supabase db reset
```

`supabase/config.toml` pointe les migrations vers `supabase/migrations/` et le seed vers `supabase/seed.sql`. `db reset` crée le schéma, les politiques RLS, le référentiel des sourates et des hizbs, puis les comptes et le centre de démonstration.

Si une version plus récente de la CLI rejette une clé de `config.toml`, supprimer ce fichier, lancer `supabase init`, et conserver le dossier `migrations/`.

Le seed auth (`supabase/seed.sql`) insère quatre utilisateurs fictifs. Leur mot de passe est tiré au hasard et n’est pas écrit dans le fichier : il faut le définir dans le Studio, ou supprimer ces comptes. Si une future version de GoTrue refuse une colonne de `auth.users` :

1. Créer les quatre utilisateurs dans le Studio (Authentication), courriel confirmé.
2. Recopier les UUID fixes du seed sur ces lignes `auth.users` (ou adapter les UUID dans `seed-public.sql`).
3. Exécuter `supabase/seed-public.sql` dans le SQL editor.

Pour le projet hébergé déjà en service, les 20 migrations jusqu’à `20261031010000_go_live` sont appliquées. La 1.0.10 ajoute `20261104010000_circle_preference` (cercle 8 ou 16 dans Mes réglages). La 1.0.11 ajoute `20261109010000_learner_division` (quart, plusieurs récitations par séance, découpe de l’élève). La 1.0.12 ajoute `20261110010000_isolated_parts` (parties réellement récitées, avec des trous). La 1.0.13 ajoute `20261110020000_teacher_directory` (le professeur peut tenir l’annuaire tant que `platform_flags.teacher_directory` est vrai). Elles ne sont pas appliquées tant que Sidi ne les a pas lancées. Le détail est dans [docs/mise-en-ligne.md](docs/mise-en-ligne.md).

Ne pas exécuter le seed de démonstration sur la base réelle du centre. Il sert au développement et à la recette.

## Appliquer le schéma sur un projet Supabase vide

Les migrations supposent le schéma `auth` déjà présent (projet hébergé). Elles ne contiennent pas de données de démonstration. L’ordre complet, y compris celles ajoutées après la 1.0.3, est dans [docs/mise-en-ligne.md](docs/mise-en-ligne.md). Les notes ci-dessous décrivent les premières.

1. `supabase/migrations/20261020120000_init.sql`
2. `supabase/migrations/20261020190000_platform_settings.sql`
3. `supabase/migrations/20261020210000_advisor_fixes.sql`
4. `supabase/migrations/20261020230000_integrity.sql`
5. `supabase/migrations/20261020233000_staff_scope.sql`
6. `supabase/migrations/20261020234500_directory_readonly.sql`
7. `supabase/migrations/20261020240000_profile_guard.sql`
8. `supabase/migrations/20261020241000_minor_consent.sql`
9. `supabase/migrations/20261020242000_learner_visibility.sql`
10. `supabase/migrations/20261021010000_riwayat.sql`
11. `supabase/migrations/20261022010000_evaluations.sql`

`supabase/seed.sql` est réservé à une base de démonstration. Ne pas l’exécuter sur le projet du centre. S’il a déjà été appliqué, supprimer les comptes `@demo.local` ou changer leur mot de passe avant d’ouvrir l’accès au client. Le fichier ne contient plus de mot de passe partagé : chaque compte reçoit un mot de passe aléatoire, non conservé dans le dépôt.

Avec la CLI locale : `supabase db push` envoie ces fichiers. Avec l’API SQL du projet, envoyer le contenu de chaque fichier tel quel, l’un après l’autre.

La troisième migration déplace les fonctions des politiques vers le schéma `private`. Ne pas ajouter `private` aux schémas exposés de l’API (Settings → Data API). `next_receipt_number` n’est plus appelable par un utilisateur connecté : un déclencheur remplit un numéro de reçu vide.

La quatrième migration resserre les reçus, les liens entre centres, les plages de mémorisation, le plafond des allocations et le journal d’audit. Elle s’applique sur une base déjà peuplée (Centre An-Nour compris).

La cinquième laisse le super-admin saisir dans un centre sans y être rattaché, force le professeur d’une séance qu’il crée, et masque le téléphone des collègues dans `profiles_directory`.

La sixième retire les droits d’écriture sur cette vue. La septième la recrée en `security_invoker`, non modifiable, et refuse qu’un compte connecté crée ou supprime son propre profil. Un admin de centre invite toujours un professeur en insérant le profil d’un autre compte. L’application lit le téléphone dans `profiles_directory`, pour la session et pour la liste des professeurs.

La huitième exige un tuteur et son consentement dès que l’apprenant a moins de 18 ans, même s’il a été saisi comme adulte.

La neuvième laisse un administrateur relire l’identifiant d’un apprenant qu’il vient de créer. La politique de lecture s’appuie sur la ligne en cours, et non plus sur une seconde lecture de la table.

La dixième ajoute la lecture de chaque centre (Warsh par défaut, y compris Centre An-Nour) et charge les 480 huitièmes Warsh. Le nombre de versets d’une sourate dépend de cette lecture (6214 en Warsh, 6236 en Hafs). Hizb, quart, demi et trois quarts sont les huitièmes 1, 3, 5 et 7.

La onzième ajoute le rythme de l’apprenant, le barème du centre (cinq niveaux, seul « À refaire » ne valide pas) et les récitations (`quran_evaluations`, genre `new` ou `revision`). Un examen ultérieur est une ligne de plus dans `evaluation_kinds`, sans nouvelle table. Un apprenant n’a qu’une halaqa active ; le changer de halaqa clôt l’ancienne adhésion. L’historique (présences, récitations, notes) suit l’apprenant : le nouvel enseignant le lit en entier et n’écrit que dans ses propres séances.

## Premier super-admin, après les migrations

Le super-admin n’a pas d’établissement. Lui seul crée les centres. En production, tant qu’aucun super-admin n’existe, `/setup` envoie une invitation par e-mail. La personne choisit son mot de passe sur `/auth/password`. Aucun mot de passe n’est saisi dans l’application ni envoyé en clair. Le détail est dans [docs/mise-en-ligne.md](docs/mise-en-ligne.md).

Un directeur de centre ne peut pas s’élever au rôle super-admin : un déclencheur Postgres l’interdit. Le nom affiché de la plateforme, le responsable du traitement et le numéro CNDP se changent dans **الإعدادات / Réglages**.

## Déploiement sur Vercel

La checklist (variables, Auth, ordre des migrations, vérifications) est dans [docs/mise-en-ligne.md](docs/mise-en-ligne.md). Aucun déploiement n’est lancé sans l’accord de Sidi. `DEMO_MODE=false`. La clé `service_role` reste une variable de serveur.

L’application n’utilise pas le client Supabase pour les lectures métier. Chaque requête ouvre une transaction, pose `request.jwt.claim.sub` sur l’utilisateur connecté, puis `SET LOCAL ROLE authenticated`. L’isolation entre centres est donc celle des politiques RLS, y compris si un bug d’interface oublie un filtre.

## Vérifications

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

Les tests couvrent le calcul de progression (60 hizbs, 114 sourates, 6236 versets Hafs et 6214 versets Warsh, révision ignorée), les mois impayés (individuel et foyer), le taux de présence, et l’isolation RLS sur une base PGlite (un deuxième centre, Centre Al-Huda, ne voit pas les données du premier).

## Module Coran

La lecture par défaut est **Warsh** (mushaf marocain, comptage madani, 6214 versets, 480 huitièmes). **Hafs** reste disponible comme seconde lecture : `quran_surahs.ayah_count` et `quran_hizbs` en gardent les bornes (6236 versets). Le réglage est `establishments.riwayah`.

En Warsh, le nom d’un hizb, d’un demi, d’un quart ou d’un huitième est le début du verset où il commence. Douze huitièmes tombent au milieu d’un verset : `word_index` en garde le rang, et ce verset est partagé avec le huitième précédent. En Hafs, faute de liste d’athmân, chaque hizb est encore réparti en huit parts égales selon le nombre de versets. Seul le suivi « nouveau » compte dans la progression ; la révision (mouraja’a) est enregistrée mais n’avance pas le total. Les chevauchements sont unis.

## Protection des données (loi 09-08)

- Un mineur ne peut pas être enregistré sans consentement du tuteur et la date de ce consentement (contrainte SQL).
- L’accès est limité par le rôle : le professeur voit les apprenants de ses halaqat, pas les paiements ni le journal d’audit.
- Les créations, modifications et suppressions d’apprenants et de paiements sont écrites dans `audit_log`.
- Le mode démo et le seed ne contiennent aucune donnée personnelle réelle. Ne pas y saisir les familles du centre.
- La page publique `/confidentialite` décrit le responsable, les finalités, la durée et les droits (loi 09-08). Le numéro de déclaration CNDP se saisit dans Réglages.
- Le parent accepte cette information à la première ouverture du lien de révision.

## Limites de cette version

- Un apprenant en pause reste facturé : il n’y a pas d’historique de pause.
- Le reçu est une vue imprimable (PDF via le dialogue d’impression du navigateur), pas un fichier généré.
- Le professeur ne crée pas son propre compte : la direction l’invite depuis **الأساتذة**.
