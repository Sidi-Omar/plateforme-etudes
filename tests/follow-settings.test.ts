import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const ADMIN = "20000000-0000-4000-8000-000000000002";
const KHALID = "20000000-0000-4000-8000-000000000003";
const EST = "10000000-0000-4000-8000-000000000001";
const OTHER = "10000000-0000-4000-8000-0000000000d1";
const MARYAM = "40000000-0000-4000-8000-000000000003";

let db: PGlite;

async function asUser<T extends Record<string, unknown>>(userId: string, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId]);
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify({ sub: userId, role: "authenticated" }),
    ]);
    await tx.query(`set local role authenticated`);
    return (await tx.query<T>(sql, params)).rows;
  });
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(readFileSync(resolve("supabase/bootstrap-local.sql"), "utf8"));
  for (const file of readdirSync(resolve("supabase/migrations")).filter((name) => name.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(resolve("supabase/migrations", file), "utf8"));
  }
  await db.exec(`
    insert into auth.users (id, email, encrypted_password, email_confirmed_at) values
      ('20000000-0000-4000-8000-000000000001', 'super@demo.local', 'x', now()),
      ('${ADMIN}', 'admin@demo.local', 'x', now()),
      ('${KHALID}', 'teacher@demo.local', 'x', now()),
      ('20000000-0000-4000-8000-000000000004', 'teacher2@demo.local', 'x', now())
  `);
  await db.exec(readFileSync(resolve("supabase/seed-public.sql"), "utf8"));
  await db.exec(readFileSync(resolve("supabase/seed-pedagogy.sql"), "utf8"));
}, 60000);

describe("follow-up settings", () => {
  it("defaults the delay and the absence streak, and keeps another center unchanged", async () => {
    const rules = await db.query<{
      revision_stale_days: number;
      redo_ratio_percent: number;
      absence_ratio_percent: number;
      absence_streak: number;
    }>(
      `select revision_stale_days, redo_ratio_percent, absence_ratio_percent, absence_streak
       from level_settings where establishment_id = $1`,
      [EST],
    );
    expect(rules.rows[0]).toMatchObject({
      revision_stale_days: 30,
      redo_ratio_percent: 30,
      absence_ratio_percent: 30,
      absence_streak: 3,
    });
    await db.exec(`
      insert into public.establishments (id, name, name_ar, city)
      values ('${OTHER}', 'Centre Al-Huda', 'مركز الهدى', 'Rabat')
    `);
    await asUser(
      ADMIN,
      `update level_settings
       set revision_stale_days = 12, absence_streak = 5, redo_ratio_percent = 45
       where establishment_id = $1`,
      [EST],
    );
    const other = await db.query<{ revision_stale_days: number; absence_streak: number }>(
      `select revision_stale_days, absence_streak from level_settings where establishment_id = $1`,
      [OTHER],
    );
    expect(other.rows[0]).toMatchObject({ revision_stale_days: 30, absence_streak: 3 });
    const hidden = await asUser<{ id: string }>(KHALID, `select id from learners where id = $1`, [MARYAM]);
    expect(hidden).toHaveLength(0);
    const marks = await asUser<{ learner_id: string }>(
      KHALID,
      `select learner_id from attendance_marks where learner_id = $1`,
      [MARYAM],
    );
    expect(marks).toHaveLength(0);
  });
});
