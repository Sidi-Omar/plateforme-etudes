#!/usr/bin/env node
/**
 * 1.5.1: fast local demo. Builds the app once (production mode: every page compiled ahead), then serves it
 * on the demo database (PGlite in .data/). Pages answer in well under a second instead of compiling on
 * first visit as in `npm run dev`.
 *
 *   npm run demo            build, then start on http://localhost:3457
 *   npm run demo -- --no-build   start the last build again (after a restart, code unchanged)
 *   npm run demo -- -p 3459      another port
 *
 * Always demo mode: like box-demo.sh, every live-database variable is removed for this command only.
 * Output goes to .next-demo, so it never touches the .next folder of a running `npm run dev`.
 * Stop `npm run dev` first anyway: both would open the same .data/ database, which allows one process.
 */
import { spawnSync, spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const LIVE = /^(DATABASE_URL|POSTGRES_.*|PG.*|SUPABASE_.*|NEXT_PUBLIC_SUPABASE_.*|SIMULATION_DATABASE_URL|VERCEL_.*)$/;
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !LIVE.test(name)));
env.DEMO_MODE = "true";
env.NEXT_DIST_DIR = ".next-demo";
env.NEXT_TELEMETRY_DISABLED = "1";

// Next also reads .env files itself: refuse if one of them would bring a live database back (as box-demo.sh).
for (const file of [".env", ".env.local", ".env.production", ".env.production.local"]) {
  if (!existsSync(file)) continue;
  const names = readFileSync(file, "utf8").split(/\r?\n/).map((line) => line.split("=")[0].trim());
  const live = names.filter((name) => LIVE.test(name));
  if (live.length) {
    console.error(`Refus : ${file} contient des variables de base live (${live.join(", ")}). La démo doit rester sur la base locale.`);
    process.exit(1);
  }
}

const args = process.argv.slice(2);
const skipBuild = args.includes("--no-build");
const portIndex = args.findIndex((arg) => arg === "-p" || arg === "--port");
const port = portIndex >= 0 ? args[portIndex + 1] : "3457";
// The project's own Next, run by this Node: works with `npm run demo` and with `node scripts/demo.mjs`.
const NEXT = ["node_modules/next/dist/bin/next"];

if (!skipBuild || !existsSync(".next-demo/BUILD_ID")) {
  console.log("Compilation de la démo (2 à 4 minutes la première fois)…");
  const built = spawnSync(process.execPath, [...NEXT, "build"], { stdio: "inherit", env });
  if (built.status !== 0) process.exit(built.status ?? 1);
}

console.log(`Démo prête : http://localhost:${port}  (Ctrl+C pour arrêter)`);
const child = spawn(process.execPath, [...NEXT, "start", "-p", port], { stdio: "inherit", env });
child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 1);
});
