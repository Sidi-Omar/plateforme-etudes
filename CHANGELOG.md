# Journal des versions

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
