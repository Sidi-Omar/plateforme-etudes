#!/usr/bin/env node
/**
 * Guard for `npm run dev` only. Do not call this from build, start, or Vercel.
 */
import { spawn } from "node:child_process";

function liveDbDevBlocked(env) {
  return Boolean(env.DATABASE_URL) && env.DEMO_MODE !== "true" && env.ALLOW_LIVE_DB_DEV !== "true";
}

const message = `Refus de démarrer « npm run dev » : DATABASE_URL est défini, mais ni DEMO_MODE=true ni ALLOW_LIVE_DB_DEV=true.

Pour travailler en local sur la base démo :
  DEMO_MODE=true npm run dev

Pour autoriser exceptionnellement la base live en développement :
  ALLOW_LIVE_DB_DEV=true npm run dev

Ce garde-fou concerne uniquement le script dev (pas build, ni start, ni Vercel).`;

if (liveDbDevBlocked(process.env)) {
  console.error(message);
  process.exit(1);
}

const child = spawn("next", process.argv.slice(2), { stdio: "inherit", env: process.env, shell: process.platform === "win32" });
child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 1);
});
