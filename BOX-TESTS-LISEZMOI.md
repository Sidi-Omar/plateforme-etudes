# Tests sur la box : toujours via ./box-demo.sh

L'environnement de la box contient DATABASE_URL et SUPABASE_* de PRODUCTION.
Lancer `npm run dev` directement fait basculer l'appli en mode production (Supabase hébergé).

Toujours lancer :
    ./box-demo.sh npm run dev
    ./box-demo.sh node --experimental-strip-types --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/seed-stats.ts

Le script retire DATABASE_URL, PG*, SUPABASE_*, NEXT_PUBLIC_SUPABASE_*, VERCEL_* pour la commande seulement
(l'environnement global de la box n'est pas modifié) et force DEMO_MODE=true.
Vérification : la page /login ne doit PAS afficher « Mot de passe oublié » (signe du mode production).
