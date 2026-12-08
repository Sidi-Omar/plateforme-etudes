# Journal des versions

## 1.6.16 — 8 décembre 2026

- Fiche élève : retour des onglets (Avancement, Profil, Statistiques, Examens, Paiements). Depuis la 1.6.12, tout s’affichait sur une seule longue page.
- La fiche s’ouvre toujours sur Avancement (avec les pastilles et l’historique des révisions à la maison), quel que soit l’endroit d’où l’on clique.
- Précédent / Suivant gardent l’onglet ouvert : depuis Statistiques, l’élève suivant s’ouvre sur Statistiques, et ainsi de suite.
- Seul l’onglet ouvert est chargé : la fiche s’ouvre plus vite.
- Après une action du Profil (lien parent, accès au portail, mot de passe), retour sur l’onglet Profil ; après un examen, sur l’onglet Examens. Le retrait du lien parent renvoyait vers une adresse mal formée : corrigé.
- Aucune migration de base.

## 1.6.15 — 8 décembre 2026

- Fiche élève : en production, une fiche pouvait afficher « حدث خلل أثناء تحميل الصفحة » au lieu de son contenu (depuis la 1.6.12, toutes les parties se chargent ensemble et une seule lecture en échec faisait tomber la page).
- Chaque partie (Avancement, Statistiques, Profil, Examens, Paiements, Précédent / Suivant) se charge maintenant séparément : si l’une échoue, elle affiche « تعذّر تحميل هذا الجزء » et le reste de la fiche s’affiche. L’erreur est notée dans les journaux du serveur avec le nom de la partie.
- Les lectures se font en parallèle : la fiche s’ouvre plus vite.
- Aucune migration de base.

## 1.6.14 — 8 décembre 2026

- Un clic sur le nom d’un élève ouvre toujours sa fiche complète, où qu’il soit : séance (liste des élèves et « Élèves à compléter »), écran de récitation, cercle, accueil, suivi, révisions maison, liste Élèves, examens, finances. Vérifié en direction et en professeur.
- Dans une séance, la saisie a son propre bouton « تسميع / Réciter » à côté du nom (il marque présent et ouvre la récitation, comme avant le clic sur le nom). Phrase d’aide de la séance mise à jour.
- Aucune migration de base.

## 1.6.13 — 8 décembre 2026

- Saisie de séance d’un élève (ouverte depuis une séance ou un cercle) : la carte des 60 hizbs montre maintenant les pastilles (chiffre entouré = déclarations de révision à la maison sur 30 jours) et la même légende que la fiche élève (dont « révision en cours »).
- Aucune migration de base.

## 1.6.12 — 8 décembre 2026

- Fiche élève unique, la même quel que soit l’endroit d’où on l’ouvre : plus d’onglets, toutes les parties à la suite sur une seule page, dans l’ordre Avancement (carte des 60 hizbs, récitations, révisions maison), Statistiques, Profil (informations, accès au portail, absences, lien parent), Examens, Paiements (direction).
- Raccourcis dans l’en-tête de la fiche (Avancement, Statistiques, Profil, …) pour sauter à une partie ; Précédent / Suivant ouvre toujours la fiche en haut.
- Tous les liens vers un élève ouvrent cette fiche (liste, accueil, suivi, révisions maison, examens, parents, finances). Dans un cercle, le nom de l’élève ouvre aussi sa fiche ; la saisie de séance de l’élève a son propre bouton « تسجيل الحصة / Saisir la séance ».
- Les anciens liens « ?tab=… » ouvrent la même fiche complète.
- Aucune migration de base.

## 1.6.11 — 8 décembre 2026

- Lien parent, textes revus avec la direction (arabe et français) : l’encadré devient « الغاية من الصفحة: / Le but de cette page : », en paragraphes : pourquoi la révision compte, à quoi servent les déclarations (orienter l’élève), elles ne changent ni l’évaluation du centre ni l’avancement immédiat, aucune validation ni réponse du professeur n’est attendue, ce que montre l’onglet Avancement, et un mot de remerciement.
- Carte des 60 hizbs : légende « دلالة الألوان: » (gris : pas encore commencé ; en cours d’apprentissage ; vert : évalué au centre et complet ; rouge : demande plus d’efforts ; vert et rouge : révision en cours). Le chiffre entouré est expliqué sans exemple « 2 » : nombre de déclarations de révision à la maison pour ce hizb sur 30 jours.
- Une seule déclaration de révision par jour : une deuxième pour la même date est refusée avec un message de remerciement (« la révision de ce jour est déjà déclarée »).
- Historique renommé « سجلّ التصريحات بالمراجعة / Historique des déclarations de révision » ; chaque envoi porte « أُرسل للاطلاع / Envoyée pour information » (plus de « confirmée par le professeur »).
- Remarque : exemple « مراجعة مع الوالدين ». « المتعلّم / l’élève » au lieu de « الطفل / l’enfant ».
- Aucune migration de base.

## 1.6.10 — 8 décembre 2026

- Listes Élèves, Cercles et Enseignants sur téléphone, plus colorées (couleurs de la palette choisie) : les trois chiffres deviennent trois tuiles de couleur avec une icône (total, actifs, troisième chiffre).
- Fiches : liseré de couleur à gauche, pastille avec l'initiale du nom, effectif ou statut dans une bulle colorée ; boutons Voir et Modifier teintés. Barre de progression /60 sur fond teinté.
- Pastilles de filtre (cercles, enseignants, statut) sur plusieurs lignes au lieu de défiler sur le côté : toutes visibles d'un coup d'œil.
- Page Parents préparée dans la même présentation (tuiles, fiches nom ; téléphone et nombre d'enfants) ; elle reste désactivée pour l'instant.
- Aucune migration de base.

## 1.6.9 — 8 décembre 2026

- Tenue en charge : sous plusieurs visiteurs simultanés, certaines pages restaient bloquées plus de 30 s (jusqu’à 41 % des requêtes à 50 visiteurs). Une connexion à la base pouvait se figer sans limite de temps et toutes les requêtes suivantes attendaient derrière elle.
- Limites de temps sur la base : 10 s pour ouvrir une connexion, 10 s par requête (attente d’une connexion libre comprise), 8 s par instruction côté serveur dans les transactions, 30 s par transaction. Si une requête dépasse, les connexions sont fermées et recréées : la requête suivante repart sur des connexions neuves. Connexions renouvelées toutes les 5 minutes, libérées après 10 s d’inactivité.
- Les lectures publiques (page de connexion, lien parent, logo) sont relancées une fois automatiquement après un blocage. Les enregistrements ne sont jamais relancés : l’utilisateur voit l’erreur et réessaie.
- Nom de la plateforme, centre actif et existence d’un administrateur gardés 3 minutes en mémoire par serveur : une rafale de visiteurs sur la page de connexion ou le lien parent ne coûte plus qu’une lecture. Enregistrer un centre ou les réglages vide ce cache.
- Page de connexion et lien parent limités à 15 s. Requêtes de plus d’1 s notées dans les journaux du serveur (début de la requête seulement, jamais les valeurs).
- Aucune migration de base.

## 1.6.8 — 8 décembre 2026

- Page « Élèves » alignée sur la maquette validée : la ligne d’outils (recherche, impression, « + Nouveau ») vient juste sous le fil d’Ariane, puis les trois chiffres sur une bande verte (« Inscrits / Actifs / Progression moy. »), puis les pastilles « Cercle » (effectif dans une bulle), puis Statut et Tri de même largeur. Fiches : icônes Voir, Modifier et « ⋯ » dans des carrés bordés.
- Même présentation sur la page « Cercles » (vue direction) : bande verte « Cercles / Actifs / Élèves », pastilles par enseignant, Statut et Tri (nom, enseignant, effectif), fiches sur deux lignes (cercle ; enseignant et effectif). Vue enseignant : ses cercles en fiches sur deux lignes (nom ; horaires et effectif).
- Même présentation sur la page « Enseignants » : bande verte « Enseignants / Actifs / Inactifs », pastilles de statut, fiches sur deux lignes (nom ; téléphone et statut).
- Aucune migration de base.

## 1.6.7 — 7 décembre 2026

- Page « Élèves » compacte, pensée pour le téléphone : le premier élève apparaît vers 280 px au lieu de 715 px, sans défiler.
- Le titre « Élèves » est le dernier maillon du fil d’Ariane (plus de grand bloc titre). Les trois chiffres (inscrits, actifs, progression moyenne /60) tiennent sur une seule bande.
- Pastilles par cercle (Tous, puis chaque cercle avec son effectif), défilant horizontalement : elles filtrent la liste et remplacent les deux cartes de pastilles et le sélecteur de cercle.
- Une seule ligne d’outils : recherche, « + Nouveau » et impression en icône (32 px). « Statut » et « Tri » sur une seule ligne de 30 px, étiquettes dans les champs.
- Fiche élève sur deux lignes (environ 60 px au lieu de 146 px) : nom, Voir, Modifier et « ⋯ » ; puis le cercle et la barre de progression /60. La suppression passe dans le menu « ⋯ », avec la même confirmation.
- Le niveau n’est plus affiché dans cette liste (ni pastilles, ni colonne, ni tri) : la progression /60 le remplace. Il reste en base et sur la fiche élève, les examens et le portail.
- En-tête de page opaque sur toutes les pages : plus rien ne transparaît dessous quand on défile.
- Aucune migration de base.

## 1.6.6 — 7 décembre 2026

- Lien parent / élève, encadré « À quoi sert cette page ? » en tête (ouvert à la première visite, replié ensuite) : les révisions déclarées à la maison ne changent ni l’avancement ni le statut ; elles aident le professeur à orienter ses conseils, à faire garder le niveau et à encourager ; elles doivent être exactes.
- Onglet « Avancement » : journal des séances des 30 derniers jours, en phrases, de la plus récente à la plus ancienne : présent / en retard / absent / absence justifiée / présence non notée, puis chaque récitation (« A récité du nouveau : … — note », « A révisé : … — note »). Une note « à revoir » est surlignée. Courte explication sous les chiffres, le graphique et la carte.
- Onglet « Révisions » : l’historique devient « Révisions envoyées », une phrase par envoi avec son état (« Envoyée, pas encore confirmée » ou « Confirmée par le professeur »). Une aide sous la date, la taille des portions, la remarque et le bouton Envoyer.
- Onglets : au toucher, roue et « Chargement… » tout de suite, les autres touchers sont ignorés pendant le chargement ; au-delà de 8 secondes la page se charge de façon classique.
- Aucune migration de base, aucun changement du calcul d’avancement.

## 1.6.5 — 7 décembre 2026

- Réglages du centre, jours de repos : on peut déclarer une **période** : « Du » et « Au », ou « Du » et un nombre de jours. Un seul jour : « Du » seul. Les jours d’une même période s’affichent en une ligne (Du / Au / Jours / Libellé) et se suppriment ensemble.
- Impact sur les séances : un jour de repos du centre (repos hebdomadaire ou date déclarée) n’a aucune séance proposée ni à compléter. Ces séances sont marquées « Jour de repos » (accueil, liste des séances), ne comptent plus dans « N à compléter » ni dans le pourcentage, et leur fiche affiche une note sans les questions de complétion.
- Panneau de révision (saisie d’un élève) : il suit la même règle que la carte des 60 hizbs (hizb vert seulement s’il a été révisé en entier, sinon « à réviser » avec la partie révisée).
- Aucune migration de base.

## 1.6.4 — 7 décembre 2026

- Carte des 60 hizbs : un hizb acquis (déclaré à l’inscription ou mémorisé) ne repasse en vert « acquis » que s’il a été révisé **en entier** dans le délai de révision. Avant, la révision d’une seule partie suffisait à le remettre en vert.
- Révisé en partie, il reste « à réviser » et la case se remplit de vert depuis le bas, à hauteur de la partie révisée (« révision en cours », par exemple 4/16). Nouvelle entrée dans la légende.
- Les listes et compteurs « à réviser » (fiche, suivi, statistiques, page famille) comptent ce hizb comme à réviser, comme la carte.
- Aucune migration de base.

## 1.6.3 — 7 décembre 2026

- Accueil (page de suivi), carte « Séances » : sous le nombre de séances du mois, un indicateur « N à compléter » (séances faites dont toutes les réponses ne sont pas saisies). Les complètes ne sont pas affichées, elles se déduisent. Rien n’apparaît quand tout est complet.
- En cliquant sur la carte, la liste des séances du mois choisi : chaque séance a un liseré de couleur et une pastille « Complète » (vert) ou « N à compléter » (orange, rouge si rien n’est saisi). Une séance incomplète ouvre sa fiche (élèves à compléter en premier), une séance complète sa synthèse.
- Aucune migration de base.

## 1.6.2 — 7 décembre 2026

- Résultat de chaque séance dans l’onglet Séances (liste « Faites ») : élèves, présents, absents, nouvelles mémorisations, révisions, « sans récitation », avec une couleur : vert « Complète », orange « N à compléter », rouge si rien n’est saisi. Filtre d’état « À compléter ».
- Une séance est complète quand chaque élève du cercle ce jour-là a sa réponse : absent, ou présent avec au moins une récitation (nouveau ou révision, avec note), ou « présent, n’a pas récité ».
- Fiche de séance : les élèves à compléter viennent en premier, une question à la fois : « Absent ? » puis « A récité ? ». Non → « présent, n’a pas récité » ; Oui → saisie de la récitation (nouveau ou révision, portion, note).
- Récapitulatif direction : colonne « Complètes » (séances complètes / séances faites) et, sous chaque nom, présences, nouveaux et révisions du mois.
- La liste « Faites » charge toutes les séances du mois choisi (plus de limite à 200).
- Migration `20261207010000_no_recitation.sql` (appliquée en production le 7 décembre 2026) (une colonne `no_recitation` sur `attendance_marks`).

## 1.6.1 — 7 décembre 2026

- Page Séances, filtres en haut : mois, cercle, état (non enregistrée, vide, réalisée, annulée), appliqués dès le choix.
- Professeur : liste « Pas faites » ouverte par défaut (dates prévues par l’horaire d’un cercle actif sans séance ou avec une séance vide, du 1er du mois à aujourd’hui ; toute la ligne ouvre la fiche, rien n’est créé avant l’enregistrement), puis liste pliable « Faites » (séances réalisées ou annulées du mois).
- Direction : récapitulatif du mois avec deux onglets, « Par cercle » et « Par professeur ». Chaque ligne montre prévues, faites, pas faites et le pourcentage (faites ÷ prévues), avec un total. Toute la ligne ouvre les deux listes de ce cercle ou de ce professeur.
- Une séance annulée ne compte pas comme prévue. Jours de repos et dates fermées exclus, rien avant la création du cercle, aucune date future. Les cercles sans horaire sont signalés.
- Accueil : une ligne « N séances à enregistrer → » vers la page Séances, affichée seulement s’il en reste.
- En-tête, 2ᵉ ligne : sur toutes les pages, le titre ou le fil d’Ariane est au début et les boutons Retour / Page parente à l’extrémité, même sans fil d’Ariane.
- Aucune migration de base.

## 1.5.8 — 7 décembre 2026

- Accueil compact (fait par Claude sur claude.ai, d’après `MISSION-accueil-compact.md`) : toute la page d’accueil tient sur un écran de téléphone.
- En-tête : la langue (FR / ع) et les couleurs passent dans le menu du compte ; sur téléphone, le bouton du compte montre l’initiale et le rôle.
- Le titre « Tableau de bord » remonte dans la 2ᵉ ligne de l’en-tête, à côté de Retour / Page parente (directeur et professeur).
- Mois sur une ligne, cartes de chiffres plus petites sur téléphone, tableau des cercles avec les noms de colonnes en texte (plus d’icônes ni de légende).
- Aucune migration de base.

## 1.5.7 — 7 décembre 2026

- Tableau de bord, tableau « Cercles » sur téléphone : il tient dans la largeur de l’écran (plus de largeur minimale forcée ni de défilement de côté). Lignes moins hautes, titres de colonnes en icônes sur l’en-tête à la couleur de la palette, nom du cercle coupé avec « … », légende des icônes sous le tableau. Ordinateur inchangé.
- Menu sur téléphone : une seule colonne, juste aussi large que les libellés (au lieu de presque tout l’écran). Le bouton « × Menu » en haut est retiré : un appui en dehors du menu, un lien ou la touche Échap le ferme.
- Aucune migration de base.

## 1.5.6 — 7 décembre 2026

- Lien de révision à la maison : il reste affiché sur la fiche (onglet Fiche, directeur et professeur de l’élève), avec copie, WhatsApp et QR, tant qu’il est actif. Avant, il n’apparaissait qu’une fois, juste après sa création.
- Le code du lien est gardé chiffré (AES-256-GCM, clé côté serveur : `HOME_LINK_SECRET`, sinon la clé de service) à côté de son empreinte. Seule l’empreinte sert à accepter le lien. Le code ne passe plus dans l’adresse de la page.
- Les liens créés avant cette version ne peuvent pas être réaffichés : « Renouveler » une fois pour les voir (l’ancien lien cesse alors de fonctionner).
- Migration additive : `20261206010000_home_link_visible.sql` (colonne `token_sealed`, facultative).

## 1.5.5 — 6 décembre 2026

- « Hizbs à réviser » suit maintenant la même règle que la carte des 60 hizbs : hizbs acquis 16/16 (acquis d’inscription compris, récitations en athmans ou en versets), en retard quand la dernière récitation ou révision au centre est plus ancienne que le délai. Avant, la page ignorait les acquis d’inscription et les versets, et comptait un hizb à moitié récité comme mémorisé.
- Un seul délai de révision : celui de Configuration (déjà utilisé par la carte). Le champ « Jours sans révision » du barème est retiré (colonne `revision_stale_days` laissée en base, plus lue).
- Un hizb acquis à l’inscription jamais récité au centre s’affiche « jamais récité au centre ». Le nom de l’élève ouvre l’onglet Avancement.
- Aucune migration de base.

## 1.5.4 — 6 décembre 2026

- Correctif : un seul calcul du nombre de hizbs mémorisés, partout. Le niveau (colonne Niveau, bloc « Par niveau », « N hizbs validés » sur la fiche, feuille de séance, fiche du cercle, examens de palier, portail) ignorait les hizbs déclarés acquis à l’inscription et les récitations saisies par versets ; il compte désormais comme la colonne Avancement et la carte des 60 hizbs (`acquiredHizbCount`). Exemple démo : Ahmed Benali passait de « moins de 5 / 0 hizb » à son vrai palier pour 12 hizbs.
- Aucune migration de base.

## 1.5.3 — 5 décembre 2026

- Révisions maison : simple information, plus aucune action demandée au professeur. Retirés : l’entrée de menu « Révisions maison », les boutons Valider (page dédiée) et Confirmer / Corriger / Rejeter (feuille de séance), le message « à vérifier » et le statut déclaré / validé sur la fiche élève, le bloc maison de « À réviser ». Restent : la pastille 1/2/3+ sur la carte des hizbs.
- Tableau de bord du professeur : carte « Révisions maison (30 j) » (nombre de révisions et d’élèves). Un clic ouvre la liste des 30 derniers jours, filtrable par cercle, élève et dates. Non affichée pour la direction.
- Aucune migration de base.

## 1.5.2 — 5 décembre 2026

- Fiche apprenant : boutons « Précédent » / « Suivant » et position (ex. 3/42) en haut de chaque fiche, quel que soit le chemin d’arrivée. Ordre de la liste Apprenants (filtres et tri enregistrés ; une colonne calculée retombe sur l’ordre des noms). L’onglet ouvert est conservé. Si l’apprenant est hors du filtre, la liste complète est utilisée.
- Annuler ou restaurer une récitation revient sur l’onglet Avancement (au lieu de la Fiche).
- Boutons précédent / suivant partagés avec la feuille de séance (`components/student-step.tsx`).
- Aucune migration de base.

## 1.5.1 — 3 décembre 2026

- Correctif : en mode démo, la page Cercles (`/groups`) bloquait tout le serveur. `loadCircleStats` ouvrait des lectures (`listTeachers`, `listGrades`, `revisionDelayDays`, `loadMushaf`) à l’intérieur de sa propre transaction ; PGlite n’en exécutant qu’une à la fois, les deux s’attendaient. En mode démo, un `withUser` imbriqué pour le même utilisateur réutilise désormais la transaction ouverte (`AsyncLocalStorage`). Production (Postgres) inchangée.
- `npm run demo` : compile l’application (mode production, dossier `.next-demo`) puis la sert en mode démo sur le port 3457 ; pages en 1 à 4 s au lieu de 10 à 30 s en `npm run dev`. Retire toute variable de base live et refuse de démarrer si un fichier `.env*` en contient. `npm run demo -- --no-build` redémarre sans recompiler.
- `scripts/relancer-demo.ps1` : arrête les anciens serveurs (ports 3457 à 3459) puis lance `npm run demo` (option `-SansBuild`).
- `npm run dev:turbo` : serveur de développement avec Turbopack, en option (pas encore éprouvé sur ce projet) ; `npm run dev` est inchangé.
- Aucune migration de base.

## 1.5.0 — 2 décembre 2026

- Vue d’avancement sans compte : le lien personnel déjà envoyé aux familles (`/r/…`) a deux onglets, « Révisions / المراجعات » (déclaration des révisions maison, inchangée) et « Avancement / التقدم ». Le même lien sert pour un enfant (le parent) et pour un adulte (lui-même).
- Onglet Révisions refait sur la carte des 60 hizbs : choix de la date, de la taille (1/4, 1/2 ou 1 hizb), puis on touche les portions révisées. Seuls les hizbs acquis (au centre ou déclarés à l’inscription) sont actifs ; l’action serveur le revérifie. Double envoi identique en 30 s ignoré.
- Onglet Avancement : cartes « n/60 acquis », présence des 30 derniers jours (même règle que les statistiques), moyenne des notes de révision sur 30 jours, graphe des notes de révision, carte des 60 hizbs (mêmes couleurs que le dossier) et 10 dernières récitations notées en séance.
- Accessible seulement après le consentement du lien ; lien invalide, révoqué ou désactivé : message habituel, aucune donnée.
- Révisions à la maison sur la carte : une pastille chiffrée (1, 2, 3+) sur chaque hizb = nombre de jours où il a été révisé à la maison sur 30 jours. La couleur reste ce que le centre a vérifié ; légende sous la carte. Deux indicateurs de plus dans Avancement : « Révisions à la maison (30 jours) » (jours, hizbs) et « À faire vérifier au centre » (hizbs à revoir déjà révisés à la maison).
- Toutes ces mesures portent sur une fenêtre glissante des 30 derniers jours (aujourd’hui inclus), jamais sur le mois calendaire.
- Dossier élève (professeur, directeur) : mêmes pastilles de révision maison et même légende sur la carte de l’onglet Avancement, message « n hizbs à revoir déjà révisés à la maison : à faire réciter en priorité », et rappel dans le résumé de l’onglet Profil. Lecture avec les droits de l’utilisateur (RLS).
- Trois palettes de plus : Vert (émeraude profond), Sable (beige et brun doré) et Violet (prune). Contraste d’au moins 5,6:1 sur les textes ; les couleurs d’état (acquis, à revoir, absent…) restent identiques.
- Données de démonstration : `npm run seed:avancement` (serveur arrêté) ajoute à Ahmed Benali 30 jours aléatoires reproductibles : 12 hizbs acquis, séances et présences, révisions notées en classe, révisions maison. Idempotent.
- Graphe de l’onglet Avancement : toutes les notes reçues en séance sur 30 jours (récitations et révisions) ; message explicite s’il n’y en a aucune.
- Migrations additives, fonctions seulement, SECURITY DEFINER avec `search_path` vide, non appliquées sur la base live :
  - `20261202010000_home_progress` : première version de `public.home_progress_for_token(text)` ;
  - `20261202020000_home_progress_v2` : remplace `home_progress_for_token` (présences, barème, jours de révision maison par hizb) et ajoute `public.declare_home_revision_units(text, date, int, int[], text)` (portions de 2, 4 ou 8 huitièmes, mêmes garde-fous que `declare_home_revision`). Migration séparée pour qu’une base qui a déjà la première version soit mise à jour au redémarrage.

## 1.4.3 — 2 décembre 2026

- Pop-up d’inscription unifiée (prototype validé) : sur `/learners`, le bouton « + Nouvel apprenant » ouvre une fenêtre modale (Enfant / Adulte) en deux blocs. Informations obligatoires : nom en arabe, genre, « A déjà des hizbs retenus » coché par défaut (nombre de hizbs 0–60 + bascule de sens من الناس / من الفاتحة ; décoché = 0 hizb), paiement pré-rempli sur le palier Standard du centre (repli 100 DH). Informations complémentaires repliées : nom en latin, date de naissance, téléphone, cercle (professeur), rythme, date d’inscription, statut, tuteur (enfant, ou adulte déjà lié), facturation, consentement, notes — enregistrés comme avant. `/learners/new` et la modification utilisent le même formulaire (bloc complémentaire ouvert en modification).
- `/teachers` : le formulaire fixe « Nouvel enseignant » en bas de page est supprimé ; bouton « + Ajouter un prof / + أستاذ جديد » en haut qui ouvre la pop-up. Seul le nom en arabe est obligatoire ; nom en latin, téléphone, fonction et e-mail (avec un e-mail : compte de connexion ; sans : personnel sans compte) dans le bloc complémentaire.
- Nom en arabe seul accepté partout : `full_name` reprend le nom arabe s’il est vide (règle existante `pairNames`).
- `/groups` : graphique « Présence — 7 derniers jours » limité à 200 px de haut sur grand écran et colonnes alignées en haut (`items-start`) : plus de grand vide sous le tableau.
- Boutons, onglets actifs, titres de bloc et cases à cocher de la pop-up sur les jetons de la palette active (`primary`, `primary-foreground`, `border`, `ring`…), aucune couleur figée.
- Aucune migration de base.

## 1.4.2 — 2 décembre 2026

- Lot Architecture & Rapidité de l’audit externe.
- `src/server/queries.ts` (2 467 lignes) découpé par domaine sous `src/server/queries/` ; `queries.ts` reste un simple index de ré-exports (aucun import existant à changer).
- `src/server/actions.ts` (2 464 lignes) découpé par domaine sous `src/server/actions/` (chaque module `"use server"`, aides communes dans `_shared.ts` sans directive). Next 15.5 refuse un index `"use server"` de ré-exports : les imports pointent désormais directement vers `@/server/actions/<domaine>` et l’ancien fichier est supprimé.
- `/learners` : pagination côté serveur (LIMIT / OFFSET + COUNT(*) filtré), recherche, filtres statut / cercle, tri, taille et numéro de page dans l’URL (`q`, `status`, `group`, `sort`, `dir`, `size`, `page`) ; la préférence enregistrée reste la valeur par défaut. Chiffres du haut agrégés en SQL.
- Tableau de bord : les compteurs du mois par cercle (séances, présences selon la règle 1.3.1a, absences, récitations) viennent d’une seule requête CTE + GROUP BY au lieu de quatre sous-requêtes par cercle ; la liste des centres aussi. Parité vérifiée sur les données de démonstration (test `tests/perf-142.test.ts` et comparaison page à page avec la 1.4.1).
- Cache léger (`unstable_cache`, une étiquette par centre) du barème, des paliers et réglages de niveau et des types d’évaluation ; invalidé par chaque enregistrement ou suppression correspondant, jamais partagé entre centres.
- Aucune migration de base.

## 1.4.1 — 2 décembre 2026

- Lot Design de l’audit externe (Req-169.a) : fin des couleurs codées en dur. Structure, surfaces, cartes, carte du hizb, synthèse de séance, finances, cartes de chiffres, tableaux, bordures et boutons lisent les jetons de la palette active (`primary`, `card`, `muted`, `accent`, `border`…) : les palettes noir/gris, rose et bleu s’appliquent partout.
- Nouveaux jetons sémantiques d’état (`success`, `excellent`, `warning`, `due`, `danger`, `started` + variantes `-soft`), identiques dans toutes les palettes ; encres assombries pour un contraste d’au moins 4,5:1.
- Graphique du hizb et pastilles en variables CSS (`var(--success)`, `var(--border)`…) au lieu de couleurs figées.
- Composants communs `Select` (option `inline`) et `Table` / `TableHeader` / `TableBody` / `TableRow` / `TableHead` / `TableCell` dans `src/components/ui/` ; tous les `<select>` et `<table>` écrits à la main des écrans sont migrés, sans changer les comportements (envoi automatique, RTL/LTR, mobile).
- Texte de 10,5 px de la synthèse de séance porté à 12 px.
- Aucune migration de base. Les 1.4.0 à 1.4.0c restent en place.

## 1.4.0c — 2 décembre 2026

- Page des cercles (`/groups`) : les 4 cartes statistiques utilisent le même composant compact `StatCard` que l’accueil et les apprenants, en grille 2×2 sur mobile (`grid-cols-2 gap-2.5 lg:grid-cols-4`).
- Même grille compacte sur l’onglet Statistiques du dossier apprenant.
- Les filtres période et professeur se soumettent dès la sélection, sans bouton « Afficher » / « عرض ».
- Le graphique de présence des 7 derniers jours est mieux proportionné sur mobile (barre plus lisible, légende sous le graphe).
- Aucune migration de base. La 1.4.0b (lot rapide) reste en place.


## 1.4.0b — 2 décembre 2026

- Lot rapide : les tests e2e ouvrent le menu du compte avant de cliquer sur Déconnexion / خروج.
- Bouton Retour : depuis un lien externe (WhatsApp, e-mail) ou sans historique interne, on rejoint la page parente logique (`/learners`, `/groups`, accueil) au lieu de quitter l’application.
- Fil d’Ariane à 3 niveaux sur les fiches de détail (Accueil > Apprenants > nom, et de même pour les autres fiches).
- Le filtre centre du super-admin se soumet dès la sélection, comme le filtre du mois.
- Textes d’interface portés au minimum à 12 px (`text-xs`).
- Sur ordinateur, le logo et le nom du centre ne sont plus répétés entre la barre latérale et l’en-tête (ils restent dans l’en-tête sur téléphone).
- `npm run dev` refuse de démarrer si `DATABASE_URL` est défini sans `DEMO_MODE=true` ni `ALLOW_LIVE_DB_DEV=true`. Sans effet sur `build`, `start` ou Vercel.
- Aucune migration de base. La 1.4.0a (révisions maison regroupées sur أحزاب للمراجعة) reste en place.


## 1.4.0a — 2 décembre 2026

- Révisions maison : la page أحزاب للمراجعة (`/follow`, section مصرّح بها في البيت) regroupe désormais un envoi en une seule carte, avec le libellé court (`الأحزاب 1 إلى 12` ou `الحزب 1 (الحمد لله رب)`), et non plus la liste verbeuse des huit Athman.
- Même regroupement et même libellé court sur le tableau de séance (révisions en attente) et dans le journal (`/audit`) pour une révision maison d’un hizb complet.
- Aucune migration de base. La 1.4.0 (statistiques, créneaux, bouton Modifier, palettes) reste en place.

## 1.4.0 — 1 décembre 2026

- Statistiques Lot 1 (Req-165.a/b/c) : indicateurs et graphiques SVG sur l’onglet Statistiques du dossier apprenant (l’onglet Avancement reste l’onglet par défaut) ; tableaux et barres de présence pour le professeur et le directeur sur `/groups`.
- Révisions maison (Req-168.a) : une déclaration groupée en une seule carte, libellé officiel, bouton d’envoi désactivé pendant le traitement, et ignore des soumissions identiques en 15–30 s côté serveur (sans migration).
- Créneaux de cercle (Req-30.b) : cases à cocher des 7 jours avec horaire par jour coché (plusieurs horaires le même jour conservés). Les horaires propres au professeur ne sont pas stockés (pas de table `teacher_slots`) : affichage des jours de séance des cercles sur la fiche professeur.
- En-têtes de tableaux : le bleu fixe est remplacé par les jetons de la palette active (`bg-primary text-primary-foreground`).
- Le bouton Modifier / تعديل est visible dans l’en-tête du dossier apprenant.
- Aucune migration de base. Les corrections 1.3.1b restent en place.


## 1.3.1b — 1 décembre 2026

- Filtre du mois (tableau de bord) : sans sélecteur de mois natif (Safari/Firefox bureau), le champ est un texte ; le formulaire n’est envoyé que lorsqu’un mois complet (AAAA-MM) est saisi, plus à chaque frappe.
- Aucune migration de base. Les corrections de la 1.3.1a (présences, retrait du bouton de langue dans le menu) restent en place.

## 1.3.1a — 1 décembre 2026

- Présences : sur une séance tenue, chaque membre active du cercle qui n’est pas marquée absente ou excusée est présente par défaut, comme dans l’onglet Membres (`presenceLines`). Les compteurs de Séances, de la synthèse et de l’accueil directeur utilisent la même règle (plus de « 3 présentes » quand 5 élèves le sont toutes, ni d’élèves non pointées listées comme absentes).
- Le sélecteur de langue a été retiré du menu latéral et du tiroir du téléphone (il reste dans l’en-tête et sur les pages publiques).
- Aucune migration de base. Les fonctions de la 1.3.1 (révisions maison, Req-168.a) sont inchangées.


## 1.3.1 — 1 décembre 2026

- Lien personnel de révision maison (`/r/…`) : le directeur ou le professeur le génère, le copie (WhatsApp) et le renouvelle ou le révoque depuis la fiche élève.
- Page publique, mobile, arabe RTL par défaut : nom du centre et de l’élève, choix du hizb (1 à 60, nom warsh, plage simple), date, remarque facultative. Après envoi, confirmation et liste récente. Jeton long, révocation immédiate, plafonds anti-abus.
- Journal d’activité et historique élève : badge distinct « Révision maison » / « مراجعة منزلية », sans modifier les récitations notées en séance.
- Nouvel onglet direction « Révisions maison » / « المراجعات المنزلية » (`/home-revisions`) : liste (date, élève, cercle, portion warsh, note, statut déclarée / validée), filtre par cercle ou élève, bouton de validation.
- Migration additive `20261201010000_home_revisions` (colonne `note` sur les lots, fonctions publiques enrichies). Non appliquée sur la base live.

## 1.3.0a — 1 décembre 2026

- Accueil directeur : le bouton « Enregistrer un paiement » n’apparaît plus ici (il reste dans Paiements) ; le mois s’applique dès le choix, sans bouton Afficher.
- Affichage compact sur téléphone (champs, boutons, cartes de statistiques, en-tête).
- Sur téléphone, les cartes de liste portent les mêmes actions voir / modifier / supprimer que le tableau.
- Pastille du compte : jusqu’à deux initiales (premier et dernier mot), en ignorant « ال » comme pour les centres.
- Le sélecteur de langue est aussi proposé dans le menu latéral et le tiroir du téléphone. Les icônes d’action suivent la palette choisie.
- Sur la page d’accueil, le fil d’Ariane qui répétait « Tableau de bord » n’est plus affiché.
- Aucune migration de base. Les règles déjà en production en 1.3.0 (en-tête deux lignes, palettes, sourate dans les logs, boutons précédent / suivant) sont inchangées.

## 1.3.0 — 1 décembre 2026

- En-tête en deux lignes : logo et nom du centre, bouton de palette, sélecteur FR/ع et pastille de compte sur la première ligne ; Retour, Page parente et fil d’Ariane sur la deuxième.
- Trois palettes de couleurs (bleu, noir/gris, rose), au choix de l’utilisateur, mémorisées dans le navigateur et appliquées avant l’affichage. La barre latérale et la navigation utilisent les mêmes couleurs.
- Aucune migration de base. Les règles déjà en production en 1.2.5 / 1.2.5a (noms warsh, sourate dans les logs, seuil de révision, boutons السابق / التالي) sont inchangées.

## 1.2.5a — 1 décembre 2026

- Logs de révision et d’avancement : une plage de versets nomme la sourate, par exemple « الحزب 59 (عم يتساءلون عن)، (سورة النبأ) من الآية 1 إلى الآية 30 ». Le format « نصف ثمن » de la 1.2.4c est inchangé.
- Vue Avancement : boutons Précédent et Suivant pour passer à l’étudiant précédent ou suivant du cercle, désactivés en début et en fin de liste.
- Aucune migration de base.

## 1.2.5 — 30 novembre 2026

- Délai de révision réglable par le directeur (défaut 30 jours).
- Sur la carte des 60 hizbs (prof et fiche élève), un hizb acquis dont la dernière révision ou récitation dépasse le délai passe en orange foncé (à réviser en priorité).
- À l’inscription, un champ facultatif « hizbs acquis » (nombre et sens 60→1 ou 1→60) remplace le champ libre « niveau », conservé en base. Les hizbs déjà saisis comme acquis avant inscription ne sont pas doublés.
- Tant que les 60 hizbs ne sont pas couverts, la suggestion reste « nouveau » ; ensuite, seulement des révisions.
- Migration additive 20261130010000 (colonnes centre/élève), sans perte de données.

## 1.2.4c — 30 novembre 2026

- Toutes les positions de récitation (synthèse de séance, fiche, saisie, rapport de période, panneau de révision, journal d’audit, lien public /r) utilisent le format avec le nom warsh, par exemple « الحزب 53 (قال فما خطبكم)، نصف ثمن 3 (الأول) ». Les plages de versets gardent les numéros : « الحزب 58 (قل اوحي الي)، من الآية 1 إلى الآية 17 ».
- Aucune migration de base.

## 1.2.4b — 30 novembre 2026

- Position de récitation (saisie et fiche élève) : le nom warsh du hizb et la position s’affichent, par exemple « الحزب 53 (قال فما خطبكم)، نصف ثمن 3 (الأول) ».
- Le prochain hizb suggéré reste entre 1 et 60, dans le sens habituel 60→1 ou 1→60 selon le parcours de l’élève.
- Fiche élève : toutes les récitations sont listées, plus seulement les 40 dernières.
- Les initiales ignorent بن / ابن / ben / ibn : زيد بن شقرون → زش.
- Aucune migration de base.


## 1.2.2b — 18 novembre 2026

- Tableau de bord, vue Absents : les séances du vendredi sont exclues, comme dans la vue Présence.
- Vue Absents : elle suit exactement la règle de la vue Présence. Un élève n’était plus listé absent quand il n’avait qu’un nom arabe (nom latin vide), d’où « Aucun absent » en ligne.
- Écran de récitation (prof) : le choix direct du hizb revient. Un toucher sur « Hizb N » ouvre la grille des 60 hizbs (couleurs de l’Avancement) ; ‹ › restent. Valable pour 1/16, 1/8, 1/4 et Versets. Régression de la 1.2.2.

## 1.2.2a — 18 novembre 2026

- Fiche de récitation : les parties déjà récitées sont en vert (plus en gris) dès l’ouverture. Une récitation « À refaire » ne compte pas.
- Récitation par versets (maquette B) : toucher « Du verset » ou « Au verset » ouvre une feuille avec deux colonnes Sourate et Verset, chacune avec flèches haut et bas. Elle s’ouvre sur la dernière sourate saisie pour l’élève dans ce hizb (verset suivant, ou son début si « À refaire »), sinon sur le début du hizb. « Au verset » s’ouvre sur le verset de départ.
- Tableau de bord : un toucher sur « Présence » ou « Présences » ouvre toujours la liste et la fait défiler jusqu’à elle. Un bouton bascule entre la vue Présence (chaque élève N/M) et la vue Absents (absents par séance : date, cercle, élèves absents).
- Base : migration 20261118020000_recitation_verse_surah (une récitation par versets garde ses sourates).

## 1.2.2 — 18 novembre 2026

- La carte de la personne connectée affiche son nom complet et son rôle, sans initiales, aussi sur téléphone. L’en-tête est compact, sans cloche, aligné à gauche sur téléphone, et reste visible quand on fait défiler.
- La carte « Absences » du tableau de bord devient « Présence » : taux moyen du mois. Un clic liste chaque élève au format 22/24, du moins présent au plus présent. Seuls les jours avec séance dans son cercle comptent, hors vendredis. Un élève non marqué absent est présent.
- Sur les cartes des membres d’un cercle, « assiduité X % » devient « présence N/M » (mois en cours).
- Prof : « Groupes » affiche directement la liste de ses cercles, sans bouton, recherche, filtre ni pagination.
- Prof : dans un cercle, un bouton « Séance d’aujourd’hui » ouvre la séance du jour et la crée si besoin. Les autres séances se trouvent dans la vue Séances.
- Prof : dans la séance, toucher un élève le marque présent et ouvre sa récitation.
- Une récitation se saisit par découpe (1/4, 1/8, 1/16) et numéro de partie, ou par versets dans un hizb. La dernière découpe de l’élève est présélectionnée.
- Les récitations s’affichent au format « Hizb 50, 1/8 n°3, Bien » ou « Hizb 50, du verset 5 au verset 20, Bien ». Une récitation « À refaire » ne compte pas comme acquise.
- Écran Avancement de l’élève (maquette A) : Retour, nom, cercle, résumé « N hizbs acquis · en cours : hizb X », dernière récitation, bouton Réciter, grille des 60 hizbs avec légende, historique (À refaire en orange). Plus d’élève précédent/suivant ni de fil d’Ariane en double.
- Base : migration 20261118010000_recitation_verse (récitation par versets dans un hizb).

## 1.2.1 — 15 novembre 2026

- Un apprenant s’enregistre avec un seul nom. Téléphone, dates, cercle, parent et consentement sont facultatifs.
- Un personnel sans e-mail existe sans compte de connexion.
- La fonction (professeur, surveillant, apprenti ou texte libre) est enregistrée sans nouveau rôle de sécurité.
- La fréquence (tous les jours hors repos, ou N fois par semaine) se règle par cercle et par enseignant, et le rythme prévu s’affiche sur le cercle et dans « À réviser ».
- Le directeur dépose le logo de son centre dans Configuration (4 Mo, réduction dans le navigateur). Il s’affiche dans l’en-tête.
- Les tarifs Standard, Familial, Symbolique et Gratuit sont proposés dans Configuration et restent modifiables. La mensualité de l’apprenant suit le tarif.
- Les pages tiennent sur un téléphone : pas de défilement horizontal, titres qui reviennent à la ligne, onglets défilables, boutons au doigt.
- Le bouton Retour revient à la page précédente, ou à la vue parente s’il n’y a pas d’historique.
- Le bouton Vue parente ouvre directement la liste ou la fiche, sans repasser par l’historique.
- Les fiches élève et enseignant ont moins d’onglets : l’essentiel (progression, absences, révisions, accès) est sur la première vue. Les onglets défilent sur téléphone.



## 1.2.0 — 13 novembre 2026 (lot B)

- EX-08 Onglet « الإعدادات / Configuration » : directeur dans « ملف المركز » (`/center?tab=config`) ; super admin en bas de l'onglet « الإعدادات / Réglages » du centre (pas de 2ᵉ onglet du même nom en arabe).
  - Jours de repos : jours de la semaine à cocher (dimanche par défaut) + dates précises (jours fériés), ajout / suppression avec la confirmation habituelle.
  - Fréquence de planification par cercle et par enseignant : « Tous les jours (hors repos) » ou 1 à 6 fois par semaine.
- EX-06.1-6.3 Tarifs nommés du centre (nom français, nom arabe, montant MAD), tableau compact, ajout / modification / suppression. Dans le formulaire de l'apprenant, choisir un tarif remplit la mensualité ; la fiche affiche « Mensualité : Familial · 75,00 MAD ». Si le directeur change le montant d'un tarif, la mensualité des apprenants de ce tarif suit. Supprimer un tarif garde la mensualité actuelle.
- EX-04 Présence des enseignants (page Enseignants, direction) : par jour, Présent / Absent, avec le nombre de séances saisies ce jour-là.
- « À réviser » (`/follow`) de retour dans le menu (direction et enseignants).
- Migration `20261113020000_centre_configuration.sql` : tables `center_config`, `center_rest_dates`, `schedule_frequencies`, `fee_tiers`, `teacher_attendance`, colonne `learners.fee_tier_id`, déclencheurs de mensualité, RLS (lecture : membres du centre ; écriture : direction du centre et super admin).

## 1.1.0 — 13 novembre 2026 (lot A)

- Devise du centre (déjà faite en 1.0.13d, migration `20261111050000_centre_motto.sql`).
- EX-00 Logo de la plateforme : emplacement prêt (en-tête du super admin, menu, page de connexion, pied du menu des centres). Fichier remplaçable `public/brand/logo-plateforme.png` ; tant qu'il n'existe pas, l'ancien logo reste.
- EX-07 Carte de la personne connectée : avatar (initiales), nom en gras, rôle en pastille ; couleurs selon le rôle (super admin bleu foncé et or, direction émeraude, professeur clair).
- EX-06.4 Barème : paliers, niveaux et genres en tableaux condensés (lignes fines) au lieu de grands cadres. Mêmes champs, même enregistrement.
- EX-02 + EX-01.1 Tableau de bord super admin : cartes Centres, Personnels, Apprenants ; tableau par centre (direction, enseignants, personnels, apprenants, total) ; filtre par centre.
- Création d'un centre (et ajout d'un directeur) sans e-mail d'invitation : compte créé directement avec le mot de passe saisi, e-mail confirmé (`auth.admin.createUser`, `email_confirm: true`). Le mot de passe en clair est noté dans `private.mots_de_passe`, donc visible dans la table `comptes`.
- Migration `20261113010000_auto_confirm_email.sql` : copie dans le dépôt du déclencheur `auto_confirm_email` déjà en ligne (idempotente).

## 1.0.13c — 11 novembre 2026 (base uniquement, interface inchangée)

- Migration `20261111010000_center_hard_delete.sql` : la suppression définitive d’un centre est désormais possible.
  - Cause du blocage : les déclencheurs d’audit écrivaient une ligne de journal pour chaque ligne supprimée ou mise à NULL par la cascade, avec l’`establishment_id` du centre en cours de suppression ; la clé étrangère `audit_log_establishment_id_fkey` refusait tout.
  - `audit_sensitive()` ne journalise plus une ligne dont le centre n’existe plus (seulement pendant sa suppression ; son journal part avec lui). Le reste de l’audit est inchangé.
  - Nouvelle fonction `public.hard_delete_establishment(id, nom_exact)` : super admin (ou éditeur SQL / service role) uniquement, nom du centre à retaper exactement, jamais de super admin rattaché. Supprime toutes les données du centre et renvoie les comptes et les ids Auth à supprimer dans Authentication.
  - Le bouton existant « Supprimer » d’un centre archivé fonctionne donc aussi.
- Tests : `tests/center-hard-delete.test.ts` (centre jetable complet, refus, autres centres intacts, audit normal conservé).

## 1.0.13b — 10 novembre 2026

- Tableau de bord refait, sur un mois (sélecteur de mois, mois en cours par défaut), selon le périmètre du rôle :
  - cartes Séances, Présences, Récitations et Absences du mois (et Impayé pour la direction) ;
  - un clic sur la carte Absences affiche la liste des absents : apprenant, cercle, date de la séance ;
  - un tableau des cercles : séances, présences, récitations et absences du mois, avec le total.
- Retirés du tableau de bord : Apprenants actifs, Mémorisation récente, Groupes du jour, les alertes, le sous-titre et les textes d’explication. Le style est unique : cartes identiques et un seul style de tableau.
- Une présence compte « présent » et « en retard ». Les séances annulées et les cercles archivés ne comptent pas.
- Masqués dans l’interface pour l’instant (réglage `src/lib/features.ts`, à remettre à `true`) :
  - les tuteurs : menu « Parents et tuteurs », pages tuteurs, bloc tuteur, facturation du foyer et consentement dans le formulaire et la fiche, compte parent. Un élève déjà rattaché à un tuteur garde son tuteur et son consentement à la modification. Un nouvel élève mineur ne peut pas être enregistré tant que les tuteurs sont masqués : un message le dit (la base exige un tuteur pour un mineur) ;
  - les examens : bouton « Saisir l’examen », onglet Examens de l’élève, pages /exams, bloc examens du portail.
  Les tables, les données et les migrations ne changent pas.
- Super-admin : icône Supprimer sur chaque centre, avec confirmation en tapant le nom exact du centre. Un centre actif est archivé (réversible, données gardées). La suppression définitive d’un centre archivé est refusée par la base pour l’instant (les déclencheurs d’audit écrivent pour le centre supprimé) : rien n’est effacé et un message l’explique. Elle demandera une migration, à valider.
- Mêmes boutons d’action partout, ceux de la liste Apprenants (voir, modifier, supprimer en petites icônes, suppression avec la même confirmation) : listes Apprenants, Cercles, Séances (voir), Enseignants (voir, modifier) et membres d’un cercle (voir, modifier, retirer du cercle). Dans la liste Apprenants, la corbeille demande confirmation puis supprime, au lieu d’ouvrir la fiche.
- Version affichée : 1.0.13b. Aucune migration. Rien n’est déployé.

## 1.0.13a — 10 novembre 2026 (corrections après tests)

- Le professeur peut de nouveau créer un élève : le formulaire lui demande le cercle (un des siens) et l’élève y est placé dès l’enregistrement. Avant, l’enregistrement répondait « Vous n’avez pas le droit ».
- « Plus d’actions » → Supprimer / Archiver fonctionne : la fenêtre de confirmation ne se fermait plus avant l’envoi (élève, cercle, professeur).
- La saisie d’un élève dans la séance affiche son nom à côté de « Élève précédent / suivant ».
- L’en-tête des tableaux couvre aussi la colonne des actions (« Actions »).
- Aucune nouvelle migration. Rien n’est déployé.

## 1.0.13 — 10 novembre 2026

- Les récitations de séance (`quran_evaluations`) alimentent l’onglet Récitations, l’onglet Progression et le tableau de bord, y compris pour le professeur.
- Une séance à une date passée montre les élèves entrés plus tard, avec le message et le bouton pour avancer leur date d’entrée. Sinon l’enregistrement dit pourquoi il est refusé.
- Le titre de la séance ramène à la liste. Depuis un élève : précédent, suivant, fil vers l’accueil, les élèves et la séance.
- Le professeur peut ajouter, modifier et supprimer un élève ou un cercle. Le drapeau `platform_flags.teacher_directory` retire ces droits sans changer le schéma.
- Les boutons 1/4, 1/8 et 1/16 sont un contrôle compact.
- Listes : filtres sur une ligne, avatar, badges, icônes. En-tête avec le nom du centre et la devise.
- Le tableau de bord indique les hizbs de la semaine, les élèves sans récitation, et des alertes explicites (absences d’affilée, hizb non révisé).
- « Groupes du jour » montre les séances réellement saisies aujourd’hui (présents, récitations), puis les créneaux prévus non saisis. Chaque bloc vide explique pourquoi.
- Le professeur peut annuler ou rétablir ses propres récitations depuis l’onglet Récitations.
- Boutons d’appréciation compacts dans la saisie ; un seul rang de filtres dans les listes.
- La migration `20261110020000_teacher_directory` n’est pas appliquée sur le projet hébergé. Rien n’est déployé.

## 1.0.12 — 10 novembre 2026

- « Nouvelle séance » choisit une date, aujourd’hui par défaut. Les dates passées sont acceptées, pas les dates futures. Une séance déjà ouverte pour ce cercle à cette date est rouverte.
- Un clic sur une partie du hizb ne sélectionne que cette partie. Plusieurs parties non contiguës peuvent être cochées, et un second clic les retire. La carte des 60 hizbs compte exactement ces parties.
- La séance liste les élèves du cercle. Une récitation marque présent. Les autres restent « à confirmer », avec présent ou absent en un clic.
- Le cercle s’ouvre sur les élèves, avec les hizbs mémorisés, la dernière récitation et l’assiduité. Le professeur ne voit plus la colonne professeur. La direction voit le nom du professeur sur les séances du jour.
- La migration `20261110010000_isolated_parts` ajoute `quran_evaluations.unit_parts`. Elle n’est pas appliquée sur le projet hébergé. Rien n’est déployé.

## 1.0.11 — 9 novembre 2026

- Sur la feuille de séance, un élève ouvre d’abord son avancement : les 60 hizbs, colorés (acquis, en cours avec la fraction, non commencé). Le nom, la date de naissance et la fiche sont dans l’onglet Fiche.
- Un numéro de hizb ouvre la saisie de récitation de ce hizb (nouveau ou révision, note, commentaire), sur la découpe courante de l’élève : 1/16, 1/8 ou 1/4.
- La découpe se change en un clic et revient à la séance suivante. Chaque récitation garde la découpe avec laquelle elle a été faite.
- Plusieurs récitations du même élève tiennent dans la même séance. L’enregistrement des présences ne les efface plus.
- La migration `20261109010000_learner_division` ajoute le quart, retire la limite d’une seule nouvelle récitation par séance, et laisse le professeur changer la découpe. Elle n’est pas appliquée sur le projet hébergé. Rien n’est déployé.

## 1.0.10 — suite, 8 novembre 2026

- La liste des séances ouvre la feuille depuis la date, le cercle ou le statut. Le statut est Ouverte, Réalisée ou Annulée. Le bouton du bas enregistre les présences et les récitations, et crée la séance de ce jour s’il le faut.
- Le hizb se choisit dans une liste de 1 à 60. Examens, À réviser et Mes réglages sont retirés des menus. L’indicateur de développement Next.js est éteint.
- Logo : cercle segmenté, lettre ح, vert profond et or.

## 1.0.10 — 4 novembre 2026

- Sur la feuille de séance, la récitation « Nouveau » se saisit sur un cercle tactile : 8 huitièmes ou 16 seizièmes d’un seul hizb. Les parts déjà récitées sont grises, celles du jour en vert. Un toucher étend jusqu’à la part, un second toucher sur la même part réduit. Les flèches changent de hizb.
- Chaque enseignant choisit son cercle par défaut dans Mes réglages (8 par défaut). Un bouton 8/16 reste sur la carte. Un apprenant au rythme 1/16 ouvre le cercle 16. Le mode par versets et la révision restent, repliés. Un seul « Enregistrer » pour toute la feuille.
- La migration `20261104010000_circle_preference` ajoute `display_preferences.circle_parts`. Elle n’est pas appliquée sur le projet hébergé.

## 1.0.9b — 26 octobre 2026

- Les logos en production passent par le serveur, avec la clé `service_role`, après le contrôle des droits dans l’application. La direction de son centre et le super admin téléversent, remplacent et retirent. Le personnel du centre lit le fichier par `/logo/<uuid>`. Aucune politique Storage n’est requise.
- Chaque bucket privé (identifiant = uuid du centre) reçoit une limite de 1 Mo et les types PNG, JPEG, SVG et WebP. Cela se fait à la création d’un centre, au téléversement, par le bouton « Préparer les buckets » des réglages, ou par `npm run storage:buckets`. L’opération peut être répétée.
- Aucune migration nouvelle. Rien n’est appliqué sur le projet hébergé et rien n’est déployé.

## 1.0.9a — 26 octobre 2026

- `20261030010000_center_logos` ne crée plus les tables `storage` quand elles existent déjà. Sur le projet hébergé, le rôle `postgres` n’a pas le droit de créer dans ce schéma : l’ancienne écriture `create table if not exists` annulait toute la transaction. Les politiques ne sont posées que si le rôle courant possède les tables. Si l’insertion du bucket est refusée, la migration et la création d’un centre continuent.
- `20261031010000_go_live` fixe `search_path` sur `private.u32` et `private.rotr32`. `declare_home_revision` reste exécutable par `anon` et `authenticated` : c’est le lien parent, sans compte. Le jeton est la seule capacité.
- Rien n’est appliqué sur le projet Supabase hébergé. La démo PGlite déjà en place n’est pas réinitialisée.

## 1.0.9 — 26 octobre 2026

- Mode production sur Supabase (Auth, base, Storage) sans PGlite. Les comptes de démonstration et le mot de passe connu restent locaux. En production, le premier super-admin, le directeur et l’enseignant sont invités par e-mail et choisissent leur mot de passe. Aucun mot de passe n’est envoyé en clair.
- La migration `20261031010000` passe `profiles_directory` en `security_invoker`, retire l’exécution de `next_receipt_number` aux rôles `authenticated` et `anon` (un déclencheur numérote un reçu vide), ajoute le responsable du traitement, le numéro CNDP, l’accord du parent sur le lien de révision et un plafond de 40 requêtes par lien et par heure.
- Page publique Confidentialité (loi 09-08), accord à la première ouverture du lien, export JSON du centre pour la direction, checklist de mise en ligne dans `docs/mise-en-ligne.md`.
- Rien n’est appliqué sur le projet Supabase hébergé et rien n’est déployé. La démo applique la migration au démarrage : ne pas effacer `.data`.
- `postcss` est forcé sur une version corrigée. Vitest passe en 4.1.x pour fermer l’avis sur `@vitest/mocker`. Le peuplement `--supabase` refuse toute cible autre que localhost.

## 1.0.8a — 26 octobre 2026

- Les réglages d’affichage quittent les listes. « Mes réglages », dans le menu du compte et en dernier dans le menu latéral, regroupe la taille du texte, la densité, les colonnes, les blocs du tableau de bord et les vues (renommer, supprimer, partager).
- Une liste affiche la recherche, le tableau, et un bouton « Filtres » replié. Le menu des vues n’apparaît que s’il en existe. Les colonnes se choisissent dans Mes réglages. La direction et l’enseignant ont une vue par défaut utilisable sans rien configurer.
- Palette « Bleu nuit sobre » : fond #F4F6F9, bouton principal blanc sur #1F3A5F, accent #2A9D8F, menu latéral #1F3A5F, ligne survolée teintée avec un liseré.
- Chaque centre a son logo, en haut à gauche du menu, à côté de son nom. Sans fichier, les initiales s’affichent sur #1F3A5F. La direction et le super admin le téléversent, le remplacent ou le retirent depuis l’onglet Profil. PNG, JPG, SVG nettoyé ou WebP, 1 Mo, redimensionné. Le logo apparaît aussi sur la connexion quand le centre est connu, et sur les documents imprimés.
- La migration `20261030010000` décrit un bucket Storage par centre et ses politiques. Elle s’ajoute seule au démarrage de la démo : ne pas effacer `.data`. Rien n’est appliqué sur Supabase. En démo, les fichiers restent sous `.data`.

## 1.0.8 — 26 octobre 2026

- Chaque liste (apprenants, enseignants, halaqat, séances, parents, paiements, examens, centres) est un tableau compact : colonnes essentielles par défaut, les autres au choix, tri, filtres, recherche et pagination. Sur téléphone, les mêmes colonnes deviennent des cartes.
- Le choix est mémorisé par compte, avec un bouton pour revenir au défaut. Une vue nommée peut être enregistrée ; la direction peut la partager avec le centre. Un enseignant ne peut pas partager, ni lire les préférences d’un autre.
- Les fiches apprenant, enseignant, halaqa, centre et parent sont en onglets. L’onglet est dans l’adresse, et seul l’onglet ouvert est chargé. L’en-tête reste court : nom, halaqa, niveau.
- Le tableau de bord de la direction et des enseignants se compose de blocs à afficher, masquer et réordonner.
- Charte unique : texte de base 16 px, titres hiérarchisés, cartes plus sobres. Trois styles de bouton (principal, secondaire, danger), au moins 44 px, icône avec libellé, actions rares dans « … ». Une action principale par écran.
- Chaque compte choisit la taille du texte (normal, grand, très grand) et la densité (confortable ou compacte). Le menu latéral est fixe, repliable, et en tiroir sur téléphone, avec un fil d’Ariane et le titre en haut.
- Contraste AA, focus clavier visible, états vides et de chargement. Noto Sans et Noto Naskh Arabic sont servies depuis le dépôt, en français et en arabe.
- La migration `20261029010000` s’ajoute seule au démarrage de la démo : ne pas effacer `.data`. Rien n’est appliqué sur Supabase.

## 1.0.7 — 26 octobre 2026

- Une fiche qui a un historique s’archive, se désactive ou s’annule, avec un motif, l’auteur et la date. On peut la rétablir. La suppression définitive ne concerne qu’une fiche vide, après confirmation.
- Un paiement se modifie ou s’annule. Le reçu annulé reste visible, barré, et sort des totaux. Plus aucune suppression de paiement.
- L’apprenant, le parent, l’enseignant et l’accès au portail se modifient. Archiver ou supprimer coupe le portail. Le mot de passe se réinitialise sans être réaffiché.
- Le super admin gère plusieurs directeurs par centre (au moins un actif, jamais soi-même), et modifie ou archive le centre. Un centre archivé est inaccessible. Aucune suppression de centre à l’écran.
- Une séance vide se supprime ; sinon elle s’annule. Un examen ou une récitation s’annule, et le niveau validé se recalcule. Le professeur peut rejeter une révision déclarée à la maison.
- Le barème, les paliers et les genres se modifient ou se masquent. Une note ou un palier inutilisé peut être supprimé.
- La migration `20261028010000` aligne les droits de la base sur les écrans et journalise chaque modification. Elle s’ajoute seule au démarrage de la démo : ne pas effacer `.data`. Rien n’est appliqué sur Supabase.
- Le chargement des séances de démonstration reconnaît aussi leur identifiant, pour ne plus échouer le lendemain.

## 1.0.6 — 24 octobre 2026

- Lien personnel de révision à la maison, avec QR code, généré depuis la fiche. La direction peut le copier, l’envoyer, le désactiver ou le renouveler. L’ancien jeton cesse alors de fonctionner. Chaque centre peut couper la fonction (barème), elle est active par défaut.
- Page publique `/r/<jeton>`, sans compte, d’abord pour le téléphone, en français et en arabe : date, « du hizb X au hizb Y », puis « bien su » ou « à revoir » pour chaque hizb. Seul le prénom est affiché.
- Ces révisions sont marquées « déclarée à la maison » et restent à part des notes du professeur, dans le bilan et dans « À réviser ». Sur la feuille de séance, le professeur confirme ou corrige celles qui attendent.
- La migration `20261027010000` stocke le jeton haché (sha256) et n’ouvre aucun accès anon aux tables. Rien n’est appliqué sur Supabase. Ne pas effacer `.data`.
- `npm run seed:simulation` sans `--reset` ajoute, s’ils manquent, quatre liens et dix révisions maison. Le lien de démonstration est dans `docs/simulation.md`.

## 1.0.5 — 24 octobre 2026

- Portail parent : la direction ouvre l’accès depuis la fiche de l’enfant. Un parent voit ses enfants, et jamais ceux d’un autre foyer.
- Portail adulte : le compte est lié à sa propre fiche. Il ne voit pas les autres apprenants.
- Les deux portails sont en lecture seule, d’abord pour le téléphone, en français et en arabe : progression, palier atteint, niveau validé, examens, notes récentes, révisions hizb par hizb, absences et paiements.
- La migration `20261026010000` porte l’isolation (RLS). Elle s’ajoute seule au démarrage : ne pas effacer `.data`. Rien n’est appliqué sur Supabase.
- `npm run seed:simulation` sans `--reset` ajoute les comptes manquants `sim.parent1@demo.local` (deux enfants), `sim.parent2@demo.local`, `sim.parent3@demo.local`, `sim.adult1@demo.local` et `sim.adult2@demo.local`. Le mot de passe est celui de la démonstration, dans le README. Les séances déjà là restent.

## 1.0.4 — 24 octobre 2026

- Vue « À réviser » : hizbs mémorisés sans révision depuis un délai du centre (30 jours par défaut), par apprenant et par halaqa.
- Tableau de bord : répartition par niveau, apprenants en difficulté (part de notes qui ne valident pas le passage, ou d’absences, au-dessus de seuils réglables) et progression de chaque halaqa sur une période choisie.
- Alerte d’absences consécutives (3 par défaut), visible par la direction et par le professeur de la halaqa.
- Ces quatre réglages sont dans le barème du centre. La migration `20261025010000` s’ajoute seule : ne pas effacer `.data`. Rien n’est appliqué sur Supabase.

## 1.0.3 — 24 octobre 2026

- Le niveau atteint se calcule tout seul : nombre de hizbs entièrement mémorisés et validés. Il s’affiche sur la liste des apprenants, sur la fiche et sur la feuille de séance.
- La direction règle les paliers du centre dans le barème (libellés et minimum de hizbs). Départ : moins de 5, 5 à 10, 10 à 15, 15 et plus. Le seuil de réussite de l’examen est aussi réglable, « Bien » ou mieux par défaut.
- Une liste, filtrable par halaqa, montre qui peut passer l’examen de son palier. Le professeur n’y voit que ses halaqat.
- La saisie d’un examen (palier, date, note du barème, commentaire) est une évaluation de genre `exam`. Le niveau validé n’avance qu’après une note au moins égale au seuil. Un échec laisse l’apprenant éligible.
- La base de démonstration se met à jour seule : ne pas effacer `.data`. La migration `20261024010000` ajoute le genre et les paliers sans toucher aux récitations déjà là. `npm run seed:simulation -- --reset` régénère aussi des examens réussis, échoués, et des apprenants encore éligibles.

## 1.0.2a — 23 octobre 2026

- Script `npm run seed:simulation` : un centre fictif déjà rempli (5 enseignants, 8 halaqat, 60 apprenants, cinq semaines de séances). Les données sont déterministes. Une seconde exécution ne duplique rien. `--reset` n’efface que les lignes marquées `simulation`.
- La cible par défaut est la base de démo locale (`.data/pglite`). Supabase n’est pas touché. L’option `--supabase` est documentée dans `docs/simulation.md` et n’est pas utilisée ici.
- Aucun écran existant n’est modifié. Le numéro affiché est 1.0.2a.

## 1.0.2 — 22 octobre 2026

- Révision (muraja'a) : l’enseignant choisit un intervalle « du hizb X au hizb Y » parmi les hizbs déjà mémorisés. La feuille liste chaque hizb (numéro et nom traditionnel warsh). Il donne une note du barème et un commentaire facultatif par hizb, ou laisse le hizb non récité. Une évaluation est enregistrée par hizb (`kind = revision`). Le sélecteur de thumn reste réservé à la nouvelle mémorisation.
- Bilan de l’apprenant : les révisions s’affichent hizb par hizb, avec le nom et la note.
- Listes des halaqat, des enseignants et des paiements : les mêmes actions visibles pour la direction et le super-admin (nouveau groupe, suspendre une halaqa, nouvel enseignant et activation, encaissement et reçu). L’enseignant voit une note sur les halaqat ; les pages enseignants et paiements lui restent fermées.
- La base de démonstration déjà en place se met à jour seule : ne pas effacer `.data`. La migration `20261022020000` autorise plusieurs révisions dans une même séance, une par hizb, et conserve les lignes existantes.

## 1.0.1 — 22 octobre 2026

- Liste des apprenants : bouton « Nouvel apprenant » pour la direction et le super-admin. Chaque ligne passe le statut à actif, en pause ou retiré (date de départ, motif facultatif). L’enseignant voit une note : il consulte, sans ces actions. La liste s’ouvre sur les actifs.
- Feuille de séance, nouvelle mémorisation : le dernier arrêt est affiché (hizb, nom du thumn, sourate et ayah) et le passage suivant est prérempli selon cet arrêt et le rythme. Une révision ne déplace pas cet arrêt. Le calcul suit tout l’historique, y compris après un changement de halaqa.
- Démonstration : عمر الشرقاوي a quitté حلقة الفجر pour حلقة الكبار. Ses récitations restent les siennes. Aucune migration nouvelle. Ne pas effacer `.data` : le prochain démarrage ajoute cette fiche si elle n’existe pas et conserve le reste.

## 1.0.1a (livraison intermédiaire) — 22 octobre 2026

Livraison de l’état déjà en place. Le numéro affiché est 1.0.1a.

Inclus : feuille de séance (présence, récitation oui/non, passage, note), une seule halaqa active par apprenant, historique qui suit l’apprenant, bilans de période, barème et rythme, numéro de version. La base de démonstration se met à jour seule au prochain lancement : ne pas effacer `.data`.

Reporté en 1.0.1 : bouton « Nouvel apprenant » et changement de statut visibles sur la liste, y compris pour le super-admin.

Reporté en 1.0.2 : les mêmes actions sur les listes des halaqat, des enseignants et des paiements.

## Détail livré en 1.0.1a

Feuille de séance, notes de récitation, rythme, une seule halaqa active, historique qui suit l’apprenant, bilans de période.

- Feuille de séance d’une halaqa : présence (présent, absent, en retard, excusé), récitation ou non, passage prérempli depuis le dernier arrêt et le rythme, genre (nouvelle mémorisation ou révision), note du barème du centre, commentaire. Une seule sauvegarde pour tout le groupe. L’arabe et le français sont couverts, y compris sur téléphone.
- Le barème est propre au centre. Cinq niveaux au départ : Très bien, Bien, Plutôt bien, Moyen, À refaire. Seul « À refaire » ne valide pas le passage. La direction peut renommer les niveaux et en ajouter.
- Rythme de l’apprenant : un huitième ou un seizième de hizb.
- Un apprenant n’appartient qu’à une halaqa active. Le déplacer clôt l’adhésion précédente et en ouvre une nouvelle. Les séances passées restent datées correctement.
- L’historique (présences, récitations, notes, révisions, et plus tard les examens) appartient à l’apprenant pour tout son séjour au centre. Le nouvel enseignant le voit en entier, en lecture seule pour les séances qu’il ne tient pas. L’enseignant précédent n’y a plus accès. La suggestion du prochain passage et le bilan d’un apprenant s’appuient sur tout l’historique de la période, quelle que soit la halaqa.
- Bilans imprimables, par apprenant et par halaqa, du mois précédent jusqu’à aujourd’hui : séances tenues et présences, récitations, quantité nouvellement mémorisée, révisions, moyenne et répartition, passages à refaire.
- Un examen ultérieur sera une ligne ajoutée dans `evaluation_kinds` (code `exam`). Aucune nouvelle table n’est prévue pour cela.
- La base de démonstration déjà installée sur le poste se met à jour toute seule au prochain lancement : les migrations absentes de `schema_meta` sont appliquées, puis les séances du mois de démonstration sont ajoutées si elles n’existent pas. Il n’est pas nécessaire d’effacer `.data/pglite`. Sur un projet Supabase hébergé, appliquer à la main `supabase/migrations/20261022010000_evaluations.sql` après `20261021010000_riwayat.sql`.

## 1.0.0

Livraison installée, commit `fa0684d1225e3cc44ac768b4acca9284dd0463af`.

- Apprenants (enfants et adultes, tuteur et consentement pour les mineurs), halaqat, enseignants.
- Présences des séances.
- Mémorisation : riwaya Warsh par défaut, 480 athmân, 6214 versets ; Hafs en seconde lecture.
- Paiements et reçus, tableau de bord.
- Rôles (super-admin, direction, enseignant) et isolation par les politiques RLS.
- Interface arabe (sens droite-gauche) et française. Mode démonstration local, sans Supabase.
