# Rapport — premier livrable

Date de recette : 20 octobre 2026. Application de démonstration : [http://127.0.0.1:3457](http://127.0.0.1:3457).

Le nom affiché par défaut est « Plateforme Études » / « منصة الدراسات ». Il se change dans les réglages du super-admin et reste distinct du nom de chaque établissement.

L’application couvre le quotidien d’un centre de mémorisation : comptes personnel, apprenants, halaqat, séance (présence et mémorisation), cotisations en dirhams, reçu imprimable, tableau de bord. L’arabe est la langue par défaut, le français se change dans l’en-tête. L’isolation entre établissements est portée par les politiques RLS de Postgres.

## Ce qui fonctionne

- Connexion du super-admin, du directeur de centre et du professeur. En démo, les quatre comptes sont proposés sur l’écran de connexion. Mot de passe : `Demo-Access-2026`.
- Tableau de bord du centre : apprenants actifs, taux de présence (les retards comptent, les excuses sont hors calcul), impayés, halaqa du jour, dernières mémorisations.
- Apprenants enfants (tuteur, téléphone, consentement daté) et adultes (eux-mêmes responsables). Nom arabe et latin, sexe, date de naissance, téléphone, niveau de départ, date d’inscription, statut.
- Halaqat : niveau, professeur, créneaux, restriction de sexe, affectation des apprenants. Un déclencheur refuse un apprenant dont le sexe ne correspond pas à la halaqa.
- Professeurs : liste, création et activation par le directeur.
- Séance : présent, absent, retard, excusé ; nouveau passage (sourate et versets, ou hizb et thumn) ou révision ; appréciation et note.
- Progression par apprenant : 60 hizbs et sourates commencées. Seul le « nouveau » compte ; les chevauchements sont unis.
- Cotisations : forfait individuel ou foyer (une somme pour les frères et sœurs). Paiement en espèces ou par virement, mois impayés, reçu imprimable dont le préfixe vient du réglage de plateforme (`ETUDES` par défaut). Montants en MAD.
- Journal d’audit des créations, modifications et suppressions d’apprenants et de paiements.
- Le professeur voit ses apprenants et ses séances. Les paiements, le journal et la fiche professeurs lui sont fermés, y compris par l’URL. Le super-admin crée les établissements.
- PWA : manifeste, icônes, service worker réseau d’abord. Installable depuis le navigateur.
- Mode démo sans Supabase (Postgres embarqué dans `.data/`). Mode production : Auth Supabase et `SET LOCAL ROLE authenticated` pour que le RLS s’applique.

Le référentiel est Hafs (Médine) : 114 sourates, 6 236 versets, 60 hizbs. Un thumn est un huitième de hizb au nombre de versets, pas à la page du mushaf. Le fichier `src/modules/quran/reference.json` se remplace pour une autre riwaya (Warsh, par exemple) sans changer le reste du schéma.

## Captures (arabe)

Connexion du personnel.

![Connexion](docs/ecrans/01-login-ar.png)

Tableau de bord du Centre An-Nour, avant la saisie de recette : 5 apprenants actifs, présence 80 %, impayé 1 850,00 MAD, حلقة الياسمين aujourd’hui.

![Tableau de bord](docs/ecrans/02-dashboard-ar.png)

Liste des apprenants.

![Apprenants](docs/ecrans/03-learners-ar.png)

Fiche de يوسف بنعلي : naissance le 12 mars 2016, consentement du tuteur, الفاتحة 7/7 et البقرة 20/286.

![Fiche apprenant](docs/ecrans/04-learner-detail-ar.png)

Séance de حلقة الياسمين après enregistrement de la présence et d’un nouveau passage.

![Séance](docs/ecrans/08-session-saved-ar.png)

Mois impayés, puis reçu de 250 MAD en espèces pour مريم العلمي. La capture date d’avant le préfixe réglable ; les prochains numéros utilisent le préfixe de la plateforme.

![Impayés](docs/ecrans/09-payments-ar.png)

![Reçu](docs/ecrans/10-receipt-ar.png)

Téléphone, tableau de bord. Le cinquième onglet **المزيد** ouvre les professeurs, les paiements, le journal et la déconnexion.

![Mobile](docs/ecrans/14-dashboard-mobile-ar.png)

## Ce qui a été testé

Automatique (`npm test`, 26 tests) :

- Progression : les 60 hizbs couvrent le mushaf une seule fois (6 236 versets) ; un passage nouveau n’est compté qu’une fois même s’il chevauche ; la révision est ignorée ; un hizb complet d’athman est complet ; un demi-thumn reste partiel ; une plage inversée est refusée.
- Affichage du passage : la plage `1–7` est isolée de gauche à droite dans la phrase arabe, pour ne pas se lire `7–1`.
- Mois impayés : du mois d’inscription au mois courant, arrêt au départ, paiement partiel sur les plus anciens mois, foyer facturé une fois pour les frères et sœurs, refus d’un montant supérieur au reste.
- Présence : le retard compte comme une présence, l’excuse sort du taux, un registre vide ne donne pas de taux.
- RLS sur PGlite : le pack Hafs est chargé ; un centre ne voit pas l’autre ; une insertion inter-centres est refusée ; le professeur ne voit que les apprenants de ses halaqat ; paiements et journal lui sont cachés ; il ne peut pas écrire une mémorisation hors de ses groupes ; le sexe de la halaqa est contrôlé ; le directeur ne lit pas l’autre centre.

`npm run lint`, `npm run typecheck` et `npm run build` passent.

Dans le navigateur, en arabe puis en français, avec le compte directrice puis le compte professeur :

- Les chiffres du tableau de bord correspondaient au seed (5, 80 %, 1 850 MAD, حلقة الياسمين le mardi 20 octobre 2026).
- La présence enregistrée est passée à 83 %, et un paiement de 250 MAD a ramené l’impayé à 1 600 MAD. Le reçu et le journal ont suivi.
- Le passage français est de gauche à droite, sans clé de traduction brute. Le retour à l’arabe rétablit le sens droite-gauche.
- Le professeur (4 apprenants, 75 % de présence, pas de montant) n’a pas les menus paiements ni journal. L’URL `/payments` le renvoie au tableau de bord.
- Aucun message d’erreur à l’écran pendant ce parcours.

La base de démo de cette machine contient donc cette séance et ce paiement en plus du seed. Supprimer `.data` restaure le jeu initial. Ces lignes ne sont pas dans Git.

## Limites connues

- Pas de portail parent ni d’espace pour l’apprenant adulte. Les rôles `guardian` et `learner`, et les colonnes `profile_id`, sont déjà prévus.
- Un apprenant en pause reste facturé : il n’existe pas d’historique de pause.
- Le reçu est une page d’impression du navigateur. Il n’y a pas de fichier PDF généré côté serveur.
- Pas de réinitialisation de mot de passe dans l’interface. Le directeur crée les professeurs.
- Riwaya Hafs, et thumn proportionnel au nombre de versets. Un centre en Warsh devra remplacer le JSON de référence.
- Le service worker met en cache le réseau d’abord. Après une mise à jour, un rechargement suffit ; en développement on peut l’ignorer.
- `supabase/seed.sql` dépend du schéma `auth.users` de GoTrue. Si une future CLI refuse une colonne, le README décrit la création manuelle des utilisateurs puis `seed-public.sql`.
- La barre mobile tient cinq libellés courts. **المزيد** porte ce qui ne tient pas dans les quatre premiers onglets.

## Ce qu’Omar doit faire à la main

Le mode démo ne convient pas aux familles réelles. Pour le centre :

1. Créer un projet sur [supabase.com](https://supabase.com).
2. Installer la CLI Supabase et Docker. À la racine du dépôt : `supabase link --project-ref <ref>` puis `supabase db push`. Cela applique `supabase/migrations/20261020120000_init.sql` (schéma, RLS, sourates et hizbs). Ne pas lancer le seed de démonstration sur cette base.
3. Dans Authentication, créer l’utilisateur super-admin (courriel réel, mot de passe d’au moins 8 caractères, confirmation automatique). Puis dans le SQL editor :

```sql
insert into public.profiles (id, role, full_name, full_name_ar)
values ('<uuid auth.users>', 'super_admin', 'Omar', 'عمر');
```

4. Importer le projet sur Vercel. Variables : `DEMO_MODE=false`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`. Cette dernière est la chaîne du rôle `postgres` en mode transaction (port 6543).
5. Dans Supabase, Authentication → URL Configuration : l’URL Vercel comme Site URL et comme redirect.
6. Ouvrir le site, se connecter en super-admin, menu Établissements, créer le centre et le compte de son directeur. Le directeur saisit ensuite les professeurs, les apprenants et les halaqat.

Le détail des commandes locales (`supabase start`, `supabase db reset`, variables, comptes de démo) est dans `README.md`.
