import { existsSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { ensureCenterBucket } from "../src/lib/center-bucket.ts";

function loadEnv(path: string) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnv(".env");
loadEnv(".env.local");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (process.env.DEMO_MODE === "true") {
  console.error("Mode démo : les logos restent dans .data/logos. Rien à aligner.");
  process.exit(1);
}
if (!url || !key) {
  console.error("Définir NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

const client = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
const listed = await client.from("establishments").select("id");
if (listed.error || !listed.data) {
  console.error(listed.error?.message ?? "Liste des centres indisponible.");
  process.exit(1);
}

let updated = 0;
for (const row of listed.data) {
  const id = String(row.id);
  const result = await ensureCenterBucket(client.storage, id);
  updated += 1;
  console.log(`${result} ${id}`);
}
console.log(`${updated} bucket(s) privé(s), 1 Mo, png / jpeg / svg+xml / webp.`);
