import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const OMAR_REVISION = "d1000000-0000-4000-8000-000000000010";
const MIGRATION = "20261022020000_revision_hizbs.sql";

let db: PGlite;
let beforeCount = 0;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(readFileSync(resolve("supabase/bootstrap-local.sql"), "utf8"));
  const migrations = readdirSync(resolve("supabase/migrations"))
    .filter((name) => name.endsWith(".sql") && name !== MIGRATION)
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
  await db.exec(readFileSync(resolve("supabase/seed-pedagogy.sql"), "utf8"));
  const counted = await db.query<{ count: string }>(`select count(*)::text as count from quran_evaluations`);
  beforeCount = Number(counted.rows[0].count);
}, 60000);

describe("revision migration on an existing demo database", () => {
  it("keeps every evaluation and then stores one revision row per hizb", async () => {
    const missing = await db.query<{ version: string }>(
      `select version from schema_meta where version = '20261022020000'`,
    );
    expect(missing.rows).toHaveLength(0);
    await db.exec(readFileSync(resolve("supabase/migrations", MIGRATION), "utf8"));
    const after = await db.query<{ count: string }>(`select count(*)::text as count from quran_evaluations`);
    const version = await db.query<{ version: string }>(
      `select version from schema_meta where version = '20261022020000'`,
    );
    const indexes = await db.query<{ indexname: string }>(
      `select indexname from pg_indexes where schemaname = 'public' and indexname like 'quran_evaluations_one%' order by indexname`,
    );
    expect(Number(after.rows[0].count)).toBe(beforeCount);
    expect(version.rows).toHaveLength(1);
    expect(indexes.rows.map((row) => row.indexname)).toEqual([
      "quran_evaluations_one_new_per_session",
      "quran_evaluations_one_revision_hizb",
      "quran_evaluations_one_revision_portion",
    ]);

    const source = await db.query<{
      learner_id: string;
      session_id: string;
      evaluated_on: string;
      grade_id: string;
    }>(
      `select learner_id, session_id, evaluated_on::text, grade_id
       from quran_evaluations where id = $1`,
      [OMAR_REVISION],
    );
    const row = source.rows[0];
    await db.query(
      `insert into quran_evaluations (
         learner_id, session_id, evaluated_on, kind, portion_mode, unit_denominator, unit_start, unit_end, grade_id
       ) values ($1, $2, $3, 'revision', 'athman', 8, 9, 16, $4)`,
      [row.learner_id, row.session_id, row.evaluated_on, row.grade_id],
    );
    const pair = await db.query<{ unit_start: number }>(
      `select unit_start from quran_evaluations
       where session_id = $1 and learner_id = $2 and kind = 'revision'
       order by unit_start`,
      [row.session_id, row.learner_id],
    );
    expect(pair.rows.map((item) => item.unit_start)).toEqual([1, 9]);
    await db.query(
      `insert into quran_evaluations (
         learner_id, session_id, evaluated_on, kind, portion_mode, unit_denominator, unit_start, unit_end, grade_id
       ) values ($1, $2, $3, 'new', 'athman', 8, 3, 3, $4)`,
      [row.learner_id, row.session_id, row.evaluated_on, row.grade_id],
    );
    await expect(
      db.query(
        `insert into quran_evaluations (
           learner_id, session_id, evaluated_on, kind, portion_mode, unit_denominator, unit_start, unit_end, grade_id
         ) values ($1, $2, $3, 'new', 'athman', 8, 4, 4, $4)`,
        [row.learner_id, row.session_id, row.evaluated_on, row.grade_id],
      ),
    ).rejects.toThrow(/unique|duplicate/i);
  });
});
