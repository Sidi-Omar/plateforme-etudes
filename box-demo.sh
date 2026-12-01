#!/usr/bin/env bash
# BOX ONLY — run any local test command in DEMO mode (PGlite in .data/), never against hosted Supabase.
# The box environment exports production DATABASE_URL / SUPABASE_* variables; without this wrapper
# `npm run dev` silently switches to production mode (isDemoMode() returns false when DATABASE_URL is set).
# Usage: ./box-demo.sh npm run dev | ./box-demo.sh node --experimental-strip-types scripts/seed-stats.ts
set -euo pipefail
cd "$(dirname "$0")"
for v in $(compgen -e); do
  case "$v" in
    DATABASE_URL|POSTGRES_*|PG*|SUPABASE_*|NEXT_PUBLIC_SUPABASE_*|SIMULATION_DATABASE_URL|VERCEL_*) unset "$v" ;;
  esac
done
export DEMO_MODE=true
[ -f .env.local ] && grep -qE '^(DATABASE_URL|NEXT_PUBLIC_SUPABASE|SUPABASE_)' .env.local && { echo "Refus : .env.local contient des variables Supabase." >&2; exit 1; }
[ "$#" -gt 0 ] || { echo "Usage: $0 <commande>" >&2; exit 2; }
exec "$@"
