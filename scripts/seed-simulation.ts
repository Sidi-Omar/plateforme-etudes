import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { DEMO_PASSWORD } from "../src/lib/mode.ts";
import { applySimulation, reportText } from "../src/simulation/apply.ts";
import type { Queryable } from "../src/simulation/apply.ts";

const reset = process.argv.includes("--reset");
const supabase = process.argv.includes("--supabase");

function emit(text: string) {
  if (text.includes(DEMO_PASSWORD)) throw new Error("Le rapport ne doit pas contenir le secret de démonstration.");
  console.log(text);
}

async function main() {
  const db = supabase ? await supabaseDb() : await demoDb();
  try {
    const result = await applySimulation(db, { reset, password: DEMO_PASSWORD });
    emit(reportText(result.summary, result.seeded));
    emit("Comptes enseignants : sim.youssef@demo.local, sim.fatimazahra@demo.local, sim.omar@demo.local, sim.khadija@demo.local, sim.hassan@demo.local");
  } finally {
    await db.close();
  }
}

async function demoDb(): Promise<Queryable & { close: () => Promise<void> }> {
  const db = new PGlite(resolve(process.cwd(), ".data/pglite"));
  const ready = await db.query<{ name: string | null }>(`select to_regclass('public.schema_meta') as name`);
  if (!ready.rows[0]?.name) {
    await db.close();
    throw new Error("Base de démo absente. Lancez npm run dev une fois, puis relancez le peuplement.");
  }
  return {
    query: async (sql, params) => (await db.query(sql, params)).rows as Record<string, unknown>[],
    close: () => db.close(),
  };
}

async function supabaseDb(): Promise<Queryable & { close: () => Promise<void> }> {
  const url = process.env.SIMULATION_DATABASE_URL;
  if (!url) throw new Error("SIMULATION_DATABASE_URL est requis avec --supabase. Rien n'a été écrit.");
  const host = new URL(url).host;
  const name = host.split(":")[0].replace(/^\[|\]$/g, "");
  if (name !== "localhost" && name !== "127.0.0.1" && name !== "::1") {
    throw new Error("Le peuplement est refusé hors de localhost. Rien n'a été écrit.");
  }
  emit(`Cible locale : ${host}`);
  const postgres = (await import("postgres")).default;
  const sql = postgres(url, { prepare: false, max: 1, ssl: host.includes("localhost") ? false : "require" });
  return {
    query: async (statement, params) => (await sql.unsafe(statement, (params ?? []) as never[])) as unknown as Record<string, unknown>[],
    close: () => sql.end({ timeout: 5 }),
  };
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "échec";
  console.error(message.includes(DEMO_PASSWORD) ? "Échec du peuplement." : message);
  process.exit(1);
});
