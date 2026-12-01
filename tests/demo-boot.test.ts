import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";

const SESSIONS = [
  "c1000000-0000-4000-8000-000000000001",
  "c1000000-0000-4000-8000-000000000002",
  "c1000000-0000-4000-8000-000000000003",
  "c1000000-0000-4000-8000-000000000004",
];

describe("demo boot across two dates", () => {
  it("reapplies the pedagogy seed after the calendar day moves", async () => {
    const db = new PGlite();
    await db.exec(readFileSync(resolve("supabase/bootstrap-local.sql"), "utf8"));
    const migrations = readdirSync(resolve("supabase/migrations"))
      .filter((name) => name.endsWith(".sql"))
      .sort();
    for (const file of migrations) {
      await db.exec(readFileSync(resolve("supabase/migrations", file), "utf8"));
    }
    await db.exec(`
      insert into auth.users (id, email, encrypted_password, email_confirmed_at) values
        ('20000000-0000-4000-8000-000000000001', 'super@demo.local', 'x', now()),
        ('20000000-0000-4000-8000-000000000002', 'admin@demo.local', 'x', now()),
        ('20000000-0000-4000-8000-000000000003', 'teacher@demo.local', 'x', now()),
        ('20000000-0000-4000-8000-000000000004', 'teacher2@demo.local', 'x', now())
    `);
    await db.exec(readFileSync(resolve("supabase/seed-public.sql"), "utf8"));
    const pedagogy = readFileSync(resolve("supabase/seed-pedagogy.sql"), "utf8");
    await db.exec(pedagogy);
    await db.exec(`update class_sessions set session_date = session_date - 1 where id::text like 'c1000000%'`);
    await expect(db.exec(pedagogy)).resolves.toBeDefined();
    const rows = await db.query<{ id: string }>(
      `select id::text as id from class_sessions where id::text like 'c1000000%' order by id`,
    );
    expect(rows.rows.map((row) => row.id)).toEqual(SESSIONS);
  }, 60000);
});
