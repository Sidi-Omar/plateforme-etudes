import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const KHALID = "20000000-0000-4000-8000-000000000003";
const YOUSSEF = "40000000-0000-4000-8000-000000000001";
const FAJR = "50000000-0000-4000-8000-000000000001";

let db: PGlite;

async function asUser<T extends Record<string, unknown>>(userId: string, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId]);
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify({ sub: userId, role: "authenticated" }),
    ]);
    await tx.query(`set local role authenticated`);
    const result = await tx.query<T>(sql, params);
    return result.rows;
  });
}

beforeAll(async () => {
  db = new PGlite();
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
      ('${KHALID}', 'teacher@demo.local', 'x', now()),
      ('20000000-0000-4000-8000-000000000004', 'teacher2@demo.local', 'x', now())
  `);
  await db.exec(readFileSync(resolve("supabase/seed-public.sql"), "utf8"));
  await db.exec(readFileSync(resolve("supabase/seed-pedagogy.sql"), "utf8"));
}, 60000);

describe("several passages in one session", () => {
  it("keeps existing rows, accepts a quarter, and stores two new passages for the same learner", async () => {
    const before = await db.query<{ count: string }>(`select count(*)::text as count from quran_evaluations`);
    const indexes = await db.query<{ indexname: string }>(
      `select indexname from pg_indexes
       where schemaname = 'public' and indexname like 'quran_evaluations_one%'
       order by indexname`,
    );
    expect(indexes.rows.map((row) => row.indexname)).toEqual(["quran_evaluations_one_revision_portion"]);
    expect(Number(before.rows[0].count)).toBeGreaterThan(0);

    const grade = await db.query<{ id: string }>(
      `select g.id from evaluation_grades g
       join learners l on l.establishment_id = g.establishment_id
       where l.id = $1
       order by g.sort_order
       limit 1`,
      [YOUSSEF],
    );
    const session = await db.query<{ id: string }>(
      `insert into class_sessions (group_id, session_date, teacher_id)
       values ($1, '2026-11-09', $2)
       returning id`,
      [FAJR, KHALID],
    );
    const sessionId = session.rows[0].id;
    const gradeId = grade.rows[0].id;
    await db.query(
      `insert into quran_evaluations (
         learner_id, session_id, evaluated_on, kind, portion_mode, unit_denominator, unit_start, unit_end, grade_id
       ) values
         ($1, $2, '2026-11-09', 'new', 'athman', 16, 3, 3, $3),
         ($1, $2, '2026-11-09', 'new', 'athman', 16, 4, 4, $3),
         ($1, $2, '2026-11-09', 'new', 'athman', 4, 2, 2, $3),
         ($1, $2, '2026-11-09', 'revision', 'athman', 8, 1, 8, $3),
         ($1, $2, '2026-11-09', 'revision', 'athman', 8, 9, 16, $3)`,
      [YOUSSEF, sessionId, gradeId],
    );
    const kept = await db.query<{ denom: number; kind: string }>(
      `select unit_denominator as denom, kind
       from quran_evaluations
       where session_id = $1 and learner_id = $2
       order by kind, unit_start`,
      [sessionId, YOUSSEF],
    );
    expect(kept.rows).toEqual([
      { denom: 4, kind: "new" },
      { denom: 16, kind: "new" },
      { denom: 16, kind: "new" },
      { denom: 8, kind: "revision" },
      { denom: 8, kind: "revision" },
    ]);
    const after = await db.query<{ count: string }>(`select count(*)::text as count from quran_evaluations`);
    expect(Number(after.rows[0].count)).toBe(Number(before.rows[0].count) + 5);
    const column = await db.query<{ column_name: string }>(
      `select column_name from information_schema.columns
       where table_schema = 'public' and table_name = 'quran_evaluations' and column_name = 'unit_parts'`,
    );
    expect(column.rows[0]?.column_name).toBe("unit_parts");
    await db.query(
      `insert into quran_evaluations (
         learner_id, session_id, evaluated_on, kind, portion_mode, unit_denominator, unit_start, unit_end, unit_parts, grade_id
       ) values ($1, $2, '2026-11-09', 'new', 'athman', 8, 1, 4, $3, $4)`,
      [YOUSSEF, sessionId, [1, 4], gradeId],
    );
    await expect(
      db.query(
        `insert into quran_evaluations (
           learner_id, session_id, evaluated_on, kind, portion_mode, unit_denominator, unit_start, unit_end, grade_id
         ) values ($1, $2, '2026-11-09', 'new', 'athman', 2, 1, 1, $3)`,
        [YOUSSEF, sessionId, gradeId],
      ),
    ).rejects.toThrow(/check|portion/i);
    await db.query(
      `insert into quran_evaluations (
         learner_id, session_id, evaluated_on, kind, portion_mode, unit_denominator, unit_start, unit_end, grade_id
       ) values
         ($1, $2, '2026-11-09', 'revision', 'athman', 2, 1, 1, $3),
         ($1, $2, '2026-11-09', 'revision', 'athman', 1, 2, 2, $3)`,
      [YOUSSEF, sessionId, gradeId],
    );
    const revisionCuts = await db.query<{ denom: number }>(
      `select unit_denominator as denom from quran_evaluations
       where session_id = $1 and learner_id = $2 and kind = 'revision' and unit_denominator in (1, 2)
       order by unit_denominator`,
      [sessionId, YOUSSEF],
    );
    expect(revisionCuts.rows).toEqual([{ denom: 1 }, { denom: 2 }]);
  });

  it("lets the teacher change only the current cut, and leaves older passages on their own cut", async () => {
    const before = await db.query<{ denom: number }>(
      `select unit_denominator as denom from quran_evaluations
       where learner_id = $1 and kind = 'new' and unit_denominator = 16
       order by evaluated_on, unit_start`,
      [YOUSSEF],
    );
    const updated = await asUser<{ pace: number }>(
      KHALID,
      `update learners set pace_denominator = 4 where id = $1 returning pace_denominator as pace`,
      [YOUSSEF],
    );
    expect(updated).toEqual([{ pace: 4 }]);
    const renamed = await asUser<{ name: string }>(
      KHALID,
      `update learners set full_name = 'autre' where id = $1 returning full_name as name`,
      [YOUSSEF],
    );
    expect(renamed).toEqual([{ name: "autre" }]);
    await db.query(`update platform_flags set enabled = false where key = 'teacher_directory'`);
    await expect(
      asUser(KHALID, `update learners set full_name = 'retour' where id = $1`, [YOUSSEF]),
    ).rejects.toThrow(/pace_only/);
    await db.query(`update platform_flags set enabled = true where key = 'teacher_directory'`);
    const after = await db.query<{ denom: number }>(
      `select unit_denominator as denom from quran_evaluations
       where learner_id = $1 and kind = 'new' and unit_denominator = 16
       order by evaluated_on, unit_start`,
      [YOUSSEF],
    );
    expect(after.rows).toEqual(before.rows);
    const pace = await db.query<{ pace: number }>(`select pace_denominator as pace from learners where id = $1`, [YOUSSEF]);
    expect(pace.rows[0].pace).toBe(4);
  });

  it("stores a verse span on its hizb, and refuses a verse row without that span", async () => {
    const grade = await db.query<{ id: string }>(
      `select g.id from evaluation_grades g
       join learners l on l.establishment_id = g.establishment_id
       where l.id = $1
       order by g.sort_order
       limit 1`,
      [YOUSSEF],
    );
    const session = await db.query<{ id: string }>(
      `insert into class_sessions (group_id, session_date, teacher_id)
       values ($1, '2026-11-01', $2)
       returning id`,
      [FAJR, KHALID],
    );
    await db.query(
      `insert into quran_evaluations (
         learner_id, session_id, evaluated_on, kind, portion_mode,
         unit_start, unit_end, ayah_start, ayah_end, grade_id
       ) values ($1, $2, '2026-11-01', 'new', 'verse', 50, 50, 5, 20, $3)`,
      [YOUSSEF, session.rows[0].id, grade.rows[0].id],
    );
    const stored = await db.query<{ hizb: number; verse_from: number; verse_to: number; mode: string }>(
      `select unit_start as hizb, ayah_start as verse_from, ayah_end as verse_to, portion_mode as mode
       from quran_evaluations
       where session_id = $1 and learner_id = $2 and portion_mode = 'verse'`,
      [session.rows[0].id, YOUSSEF],
    );
    expect(stored.rows).toEqual([{ hizb: 50, verse_from: 5, verse_to: 20, mode: "verse" }]);
    await expect(
      db.query(
        `insert into quran_evaluations (
           learner_id, session_id, evaluated_on, kind, portion_mode, unit_start, unit_end, grade_id
         ) values ($1, $2, '2026-11-01', 'new', 'verse', 50, 50, $3)`,
        [YOUSSEF, session.rows[0].id, grade.rows[0].id],
      ),
    ).rejects.toThrow(/check|portion/i);
    await db.query(
      `insert into quran_evaluations (
         learner_id, session_id, evaluated_on, kind, portion_mode,
         unit_start, unit_end, surah_start, ayah_start, surah_end, ayah_end, grade_id
       ) values ($1, $2, '2026-11-01', 'revision', 'verse', 50, 50, 43, 80, 44, 10, $3)`,
      [YOUSSEF, session.rows[0].id, grade.rows[0].id],
    );
    await expect(
      db.query(
        `insert into quran_evaluations (
           learner_id, session_id, evaluated_on, kind, portion_mode,
           unit_start, unit_end, surah_start, ayah_start, surah_end, ayah_end, grade_id
         ) values ($1, $2, '2026-11-01', 'revision', 'verse', 50, 50, 44, 10, 43, 80, $3)`,
        [YOUSSEF, session.rows[0].id, grade.rows[0].id],
      ),
    ).rejects.toThrow(/check|portion/i);
  });
});
