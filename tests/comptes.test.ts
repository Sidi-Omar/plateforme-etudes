import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

// 1.0.13c — public.comptes: the owner's accounts table (Supabase Table Editor), kept in sync
// both ways with auth.users / profiles. Password writes need pgcrypto (hosted only).
const U = ["01", "02", "03", "04"].map((n) => `20000000-0000-4000-8000-0000000000${n}`);
let db: PGlite;
const q = async <T,>(sql: string) => (await db.query<T>(sql)).rows;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(readFileSync(resolve("supabase/bootstrap-local.sql"), "utf8"));
  for (const f of readdirSync(resolve("supabase/migrations")).filter((n) => n.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(resolve("supabase/migrations", f), "utf8"));
  }
  await db.exec(
    `insert into auth.users (id, email, encrypted_password, email_confirmed_at) values ` +
      U.map((u, i) => `('${u}', 'u${i}@demo.local', 'x', now())`).join(", "),
  );
  await db.exec(readFileSync(resolve("supabase/seed-public.sql"), "utf8"));
}, 120000);

describe("comptes table", () => {
  it("lists every account with its profile", async () => {
    const rows = await q<{ email: string; nom: string; role: string }>(`select email, nom, role from comptes order by email`);
    expect(rows.length).toBe(4);
    expect(rows.every((r) => r.nom && r.role)).toBe(true);
  });
  it("writes name and e-mail edits to the real account", async () => {
    await db.exec(`update comptes set nom = 'Nouveau Nom', email = 'z1@demo.local' where id = '${U[1]}'`);
    expect(await q(`select full_name from profiles where id = '${U[1]}'`)).toEqual([{ full_name: "Nouveau Nom" }]);
    expect(await q(`select email from auth.users where id = '${U[1]}'`)).toEqual([{ email: "z1@demo.local" }]);
  });
  it("follows profile and centre changes made elsewhere", async () => {
    await db.exec(`update profiles set full_name = 'Par l''appli' where id = '${U[2]}'`);
    await db.exec(`update establishments set name = 'Centre X' where id = (select establishment_id from profiles where id = '${U[2]}')`);
    expect(await q(`select nom, centre from comptes where id = '${U[2]}'`)).toEqual([{ nom: "Par l'appli", centre: "Centre X" }]);
  });
  it("deleting a row deletes the account", async () => {
    await db.exec(`delete from comptes where id = '${U[3]}'`);
    expect(await q(`select count(*)::int as n from auth.users where id = '${U[3]}'`)).toEqual([{ n: 0 }]);
    expect(await q(`select count(*)::int as n from profiles where id = '${U[3]}'`)).toEqual([{ n: 0 }]);
  });
  it("is not readable through the API roles", async () => {
    const grants = await q(`select 1 from information_schema.role_table_grants where table_name = 'comptes' and grantee in ('anon','authenticated')`);
    expect(grants).toEqual([]);
  });
});
