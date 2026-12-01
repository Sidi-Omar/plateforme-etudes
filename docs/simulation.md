# Simulation d’un centre de mémorisation

Jeu de données fictif pour essayer la plateforme avec un centre déjà rempli. Les personnes n’existent pas. Le script écrit dans le vrai schéma (halaqat, enseignants, apprenants, séances, présences, évaluations). La riwaya du centre reste Warsh. Les portions utilisent les 480 huitièmes.

La nouvelle mémorisation est enregistrée avec le genre déjà en place, `new`. La révision est un genre `revision`, une ligne par hizb. Les notes sont celles du barème du centre : Très bien, Bien, Plutôt bien, Moyen, À refaire. Seul « À refaire » ne valide pas le passage.

## Lancer

La base de démo doit déjà exister. Démarrez l’application une fois (`npm run dev`), puis arrêtez-la : PGlite n’accepte qu’un processus à la fois.

```bash
npm run seed:simulation
```

La commande est idempotente pour les séances. Si la simulation est déjà là, elle ne les duplique pas. Elle ajoute seulement les comptes portail manquants et, s’ils manquent, les liens de révision à la maison. Pour tout refaire :

```bash
npm run seed:simulation -- --reset
```

`--reset` supprime uniquement les lignes marquées simulation (identifiants `7100000…` et note `simulation`). Les apprenants, halaqat et séances déjà saisis à la main restent.

Le mot de passe des enseignants et des portails est celui de la démonstration, indiqué dans le README. Il n’est pas répété dans le rapport du script.

## Comptes portail

Trois parents et deux apprenants adultes, en lecture seule. `sim.parent1@demo.local` est lié à deux enfants. Les autres parents n’ont qu’un enfant. `sim.adult1@demo.local` et `sim.adult2@demo.local` ne voient que leur propre fiche. Une base déjà peuplée les reçoit au prochain `npm run seed:simulation`, sans `--reset` et sans perdre les séances.

## Révisions à la maison

Quatre apprenants de la simulation reçoivent un lien personnel. Dix révisions sont déclarées : certaines en attente, d’autres confirmées, une corrigée. `--reset` les retire avec les apprenants marqués `simulation`.

Le lien de démonstration du premier apprenant (Adam Bennani) est :

`/r/a11ce0de00000000000000000000000000000000000000000000000000c0ffee`

Le jeton est stocké haché. Les autres liens ne sont pas réaffichés.

## Comptes enseignants

| Courriel | Nom | Halaqat |
| --- | --- | --- |
| `sim.youssef@demo.local` | يوسف العمراني / Youssef El Amrani | أطفال الفجر, حلقة الكبار المختلطة |
| `sim.fatimazahra@demo.local` | فاطمة الزهراء بناني / Fatima-Zahra Bennani | فتيات الياسمين, حلقة النساء |
| `sim.omar@demo.local` | عمر التازي / Omar Tazi | حلقة الرجال |
| `sim.khadija@demo.local` | خديجة الشرقاوي / Khadija Cherkaoui | فتيات الزيتون |
| `sim.hassan@demo.local` | حسن الفاسي / Hassan El Fassi | أطفال النور, حلقة الجمعة |

La direction (`admin@demo.local`) voit tout le centre. Chaque enseignant ne voit que ses halaqat.

## Ce que représente chaque profil

Les profils sont répartis dans chaque halaqa. Le niveau de départ est indiqué sur la fiche (`Avance bien`, `Avance moyennement`, `N'avance pas bien`), parfois avec 2, 6 ou 12 hizbs déjà validés.

- **Avance bien** (environ 40 %) : présent environ 95 % du temps, avance à chaque récitation, notes Très bien ou Bien, révision régulière des derniers hizbs.
- **Avance moyennement** (environ 35 %) : présent environ 75 % du temps, saute parfois la récitation, notes Bien, Plutôt bien ou Moyen.
- **N'avance pas bien** (environ 25 %) : présent environ 50 % du temps, beaucoup de « À refaire » qui répètent la même portion, peu de révisions.

Trois apprenants changent de halaqa au milieu des cinq semaines (19 septembre 2026 – 23 octobre 2026). Leur historique les suit. La graine est fixe : deux lancements produisent les mêmes séances.

Les jours de séance dépendent de la halaqa. Le vendredi est réservé à حلقة الجمعة.

Le décompte des récitations inclut, pour ceux qui commencent avec des hizbs déjà validés, une portion initiale notée Très bien. Il ne compte pas les examens.

Une partie des apprenants a un examen de palier réussi (Bien ou Très bien), une partie un examen non réussi (Moyen), et les autres n’ont pas encore passé l’examen de leur palier : ils restent éligibles. Le palier dépend du nombre de hizbs entièrement validés et des paliers du centre (0, 5, 10, 15 par défaut).

Quelques apprenants en difficulté terminent par trois absences de suite, pour l’alerte du tableau de bord. Les hizbs du début, mémorisés avant les cinq semaines et peu révisés, apparaissent dans la vue « hizbs à réviser » lorsque le délai du centre est de 30 jours.

## Supabase

Rien n’est envoyé à Supabase par défaut. Pour un projet déjà migré, et seulement si vous le décidez :

```bash
SIMULATION_DATABASE_URL="postgresql://…" npm run seed:simulation -- --supabase
```

Le script n’applique aucune migration. Il exige que l’établissement de démonstration et son barème existent déjà. Ne l’utilisez pas sur la base du centre réel.
