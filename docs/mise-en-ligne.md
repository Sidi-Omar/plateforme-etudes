# Mise en ligne 1.0.9b

Premier usage réel : une halaqa, un enseignant sur son téléphone, des parents qui ouvrent leur lien de révisions. Aucun déploiement Vercel n’est lancé tant que Sidi ne l’a pas validé.

Projet : `jqrtxtvbcxtrjjzrwvka` (eu-west-3). Les 20 migrations du dépôt sont appliquées, jusqu’à `20261031010000_go_live`. Ne pas les réappliquer.

La 1.0.10 et la 1.0.11 ajoutent deux migrations, non appliquées :

1. `20261104010000_circle_preference.sql` — colonne `display_preferences.circle_parts` (8 ou 16, défaut 8), le cercle choisi dans Mes réglages.
2. `20261109010000_learner_division.sql` — découpe 1/4, 1/8 ou 1/16, plusieurs récitations « nouveau » par séance, le professeur peut changer la découpe. Aucune ligne n’est supprimée.
3. `20261110010000_isolated_parts.sql` — colonne `quran_evaluations.unit_parts`. Vide : l’intervalle existant. Renseignée : les parties exactes, y compris non contiguës. Aucune ligne n’est supprimée.
4. `20261110020000_teacher_directory.sql` — le professeur peut créer, modifier et supprimer élèves et cercles de son centre. Pour revenir à la règle précédente : `update platform_flags set enabled = false where key = 'teacher_directory'`. Il peut toujours avancer la date d’entrée d’un élève de son cercle. Aucune ligne n’est supprimée.

```bash
supabase db push
```

À lancer seulement après relecture du fichier. Rien n’est appliqué depuis ici.

## Logos, sans politique Storage

Le schéma `storage` appartient à `supabase_storage_admin`. Le rôle `postgres` ne peut pas y créer de politique. L’application ne s’appuie donc pas sur des politiques Storage.

Le téléversement, le remplacement et la suppression passent par le serveur, avec `SUPABASE_SERVICE_ROLE_KEY`, après le contrôle dans l’application : direction de son centre, ou super admin. La lecture aussi : `/logo/<uuid>` vérifie d’abord que la session peut voir ce centre (ou, sans session, qu’il s’agit de l’unique centre actif, pour la page de connexion), puis le serveur télécharge le fichier avec la même clé. Le bucket reste privé. Son identifiant est l’uuid du centre.

Limites posées par l’API Storage, à la création d’un centre et au téléversement : bucket privé, 1 Mo, types `image/png`, `image/jpeg`, `image/svg+xml`, `image/webp`.

Pour les buckets déjà créés (celui du centre de démonstration en ligne, par exemple), la même opération est idempotente. Au choix :

- dans l’application, super admin, page Réglages, bouton « Préparer les buckets » ;
- ou, depuis une machine qui a les variables de production, sans les afficher :

```bash
npm run storage:buckets
```

Le script lit `.env.local` si les variables ne sont pas déjà dans l’environnement. Il liste les centres et met à jour chaque bucket. Le relancer ne crée pas de doublon.

Contrôles déjà obtenus après `go_live` : la vue `public.profiles_directory` a `security_invoker`, `authenticated` ne peut plus exécuter `public.next_receipt_number(uuid)`, `private.u32` a un `search_path`. Le linter ne doit plus signaler la vue en SECURITY DEFINER, la fonction de reçu exécutable par `authenticated`, ni `function_search_path_mutable` sur `private.u32`.

`declare_home_revision`, `home_revision_lookup` et `accept_home_link` restent SECURITY DEFINER et exécutables par `anon` et `authenticated`. C’est voulu : le parent n’a pas de compte, le jeton (64 caractères hexadécimaux, stocké en sha256) est la seule capacité. `search_path` est vide, les tables sont qualifiées, un jeton invalide, révoqué ou coupé n’écrit rien, l’accord est exigé, et un plafond de 40 requêtes par heure s’applique avant toute écriture. L’avertissement du linter sur ces trois fonctions peut rester.

La suite a été rejouée en local sur Postgres 16 : base vierge, base arrêtée après les six premières, puis base arrêtée après `views` avec `storage.buckets` et `storage.objects` déjà présents et appartenant à un autre rôle. Le mode démo PGlite crée les tables Storage quand elles manquent. Une base de démo déjà migrée n’a pas à être effacée.

## Réglages Supabase, à la main

- Authentication → Providers → Email : garder l’inscription publique fermée.
- Authentication → Sign In / Providers → Password : activer **Leaked password protection** (Have I Been Pwned).
- Authentication → URL Configuration : Site URL = l’origine publique (`https://…`, celle de `NEXT_PUBLIC_SITE_URL`). Redirect URLs : cette origine et `https://…/auth/confirm`.
- Authentication → Email Templates, invitation et réinitialisation. Remplacer le lien par un appel direct à l’application, sinon le jeton PKCE ne se vérifie pas depuis la boîte mail :

  Invitation : `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite`

  Recovery : `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`

  `Site URL` doit être l’origine de l’application, pas l’URL du projet Supabase.
- Data API : ne pas exposer le schéma `private`.
- Storage : ne pas créer de politique à la main. Un bucket privé par centre, identifiant = uuid du centre. Après la mise à jour 1.0.9b, lancer « Préparer les buckets » ou `npm run storage:buckets` pour poser 1 Mo et les types d’image.
- Database → Backups : confirmer que les sauvegardes automatiques du plan sont actives. En plus, la direction télécharge l’export JSON (`/export` pour son centre, `/export?center=<uuid>` pour le super-admin). Le refaire avant chaque opération risquée et le conserver hors de la base. L’export ne contient pas les jetons des liens ni les mots de passe.

## Réglages Vercel, à la main

Ne pas lancer le déploiement avant l’accord de Sidi. Les migrations sont déjà appliquées.

- Importer le dépôt, framework Next.js, commande `npm run build`.
- Environment Variables, pour Production :
  - `DEMO_MODE` = `false`
  - `NEXT_PUBLIC_SITE_URL` = origine publique, sans slash final
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY` — serveur seulement, jamais préfixée `NEXT_PUBLIC_`
  - `DATABASE_URL` — pooler transaction, port 6543, utilisateur `postgres`
- Ne pas définir `DEMO_AUTH_SECRET` en production réelle. Ne pas coller de clé dans le dépôt.
- Domaine : ajouter le domaine, attendre le certificat, puis recopier cette origine dans `NEXT_PUBLIC_SITE_URL` et dans Supabase (Site URL et redirect URLs). Redéployer après ce changement pour que les e-mails partent vers le bon hôte.

## Premier usage

1. Ouvrir le site. `/setup` s’affiche tant qu’il n’y a pas de super-admin.
2. Saisir le nom et l’e-mail de Sidi. L’invitation arrive. Le lien ouvre `/auth/password`.
3. Connecté, créer le centre (nom, ville) puis inviter la direction, puis l’enseignant. Chacun choisit son mot de passe par e-mail.
4. L’enseignant, sur son téléphone : halaqa, apprenants, séance.
5. Depuis la fiche d’un apprenant, générer le lien `/r/…`, l’envoyer au parent. La première ouverture demande l’accord, puis la déclaration. Désactiver le lien coupe l’ancien jeton.
6. Réglages : nom de la plateforme, responsable du traitement, numéro de déclaration CNDP.
7. Télécharger l’export du centre et le ranger avec la sauvegarde Supabase.

## Vérifications après déploiement

- `/login` ne montre aucun compte de démonstration.
- Un compte inconnu et un mot de passe faux restent sur la connexion.
- `/confidentialite` s’ouvre sans compte, en français et en arabe.
- Un lien parent en `http://` est renvoyé vers `https://`.
- Quarante et une consultations du même lien dans l’heure répondent « trop de demandes ».
- Le linter Supabase ne remonte plus les deux alertes de vue et de fonction. La protection des mots de passe divulgués est activée.
- `npm test` et `npm run build` sont verts sur la révision déployée.
