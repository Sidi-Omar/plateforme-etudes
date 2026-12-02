/** Block `npm run dev` against a live database unless explicitly allowed. Never used by build, start, or Vercel. */
export function liveDbDevBlocked(env: {
  DATABASE_URL?: string;
  DEMO_MODE?: string;
  ALLOW_LIVE_DB_DEV?: string;
}): boolean {
  return Boolean(env.DATABASE_URL) && env.DEMO_MODE !== "true" && env.ALLOW_LIVE_DB_DEV !== "true";
}

export const LIVE_DB_DEV_MESSAGE = `Refus de démarrer « npm run dev » : DATABASE_URL est défini, mais ni DEMO_MODE=true ni ALLOW_LIVE_DB_DEV=true.

Pour travailler en local sur la base démo :
  DEMO_MODE=true npm run dev

Pour autoriser exceptionnellement la base live en développement :
  ALLOW_LIVE_DB_DEV=true npm run dev

Ce garde-fou concerne uniquement le script dev (pas build, ni start, ni Vercel).`;
