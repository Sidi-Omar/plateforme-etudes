import { readdirSync, readFileSync, mkdirSync } from "node:fs";
import { basename, resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { hashPassword } from "../src/lib/auth/passwords.ts";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "../src/lib/mode.ts";
const cwd = process.cwd();
mkdirSync(resolve(cwd, ".data"), { recursive: true });
const db = new PGlite(resolve(cwd, ".data/pglite"));
const r = await db.query<{name:string|null}>(`select to_regclass('public.schema_meta') as name`);
const fresh = !r.rows[0]?.name;
if (fresh) await db.exec(readFileSync("supabase/bootstrap-local.sql","utf8"));
const applied = fresh ? new Set() : new Set((await db.query<{version:string}>(`select version from public.schema_meta`)).rows.map(x=>x.version));
for (const f of readdirSync("supabase/migrations").filter(n=>n.endsWith(".sql")).sort()) {
  const v = basename(f).split("_")[0]; if (!applied.has(v)) await db.exec(readFileSync("supabase/migrations/"+f,"utf8"));
}
for (const a of DEMO_ACCOUNTS) await db.query(`insert into auth.users (id,email,encrypted_password,email_confirmed_at) values ($1,$2,$3,now()) on conflict (id) do update set email=excluded.email, encrypted_password=excluded.encrypted_password`, [a.id,a.email,hashPassword(DEMO_PASSWORD)]);
if (fresh) await db.exec(readFileSync("supabase/seed-public.sql","utf8"));
await db.exec(readFileSync("supabase/seed-pedagogy.sql","utf8"));
await db.close(); console.log("init ok", fresh);
