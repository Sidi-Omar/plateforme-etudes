import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { nextNewPortion, parsePace, type Pace, type Portion } from "../src/modules/quran/evaluation";

const ADMIN = "20000000-0000-4000-8000-000000000002";
const KHALID = "20000000-0000-4000-8000-000000000003";
const AMINA = "20000000-0000-4000-8000-000000000004";
const FAJR = "50000000-0000-4000-8000-000000000001";
const ADULTS = "50000000-0000-4000-8000-000000000003";
const OMAR = "40000000-0000-4000-8000-000000000006";
const AHMED = "40000000-0000-4000-8000-000000000002";
const YOUSSEF = "40000000-0000-4000-8000-000000000001";

const EXPECTED: Record<string, { pace: Pace; start: number }> = {
  [YOUSSEF]: { pace: 8, start: 3 },
  [AHMED]: { pace: 16, start: 3 },
  "40000000-0000-4000-8000-000000000003": { pace: 8, start: 1 },
  "40000000-0000-4000-8000-000000000004": { pace: 8, start: 1 },
  "40000000-0000-4000-8000-000000000005": { pace: 8, start: 1 },
  [OMAR]: { pace: 8, start: 3 },
};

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
      ('${AMINA}', 'teacher2@demo.local', 'x', now())
  `);
  await db.exec(readFileSync(resolve("supabase/seed-public.sql"), "utf8"));
  await db.exec(readFileSync(resolve("supabase/seed-pedagogy.sql"), "utf8"));
}, 60000);

describe("demo recitation position", () => {
  it("prefills every learner from the whole new-memorization history", async () => {
    const learners = await db.query<{ id: string; pace: number; group_id: string }>(
      `select l.id, l.pace_denominator as pace, gm.group_id
       from learners l
       join group_members gm on gm.learner_id = l.id and gm.left_on is null
       order by l.id`,
    );
    expect(learners.rows.map((row) => row.id)).toEqual(Object.keys(EXPECTED));
    const history = await db.query<{
      learner_id: string;
      evaluated_on: string;
      kind: string;
      validates: boolean;
      portion_mode: string;
      unit_denominator: number;
      unit_start: number;
      unit_end: number;
      group_id: string | null;
    }>(
      `select e.learner_id, e.evaluated_on::text, e.kind, g.validates, e.portion_mode,
              e.unit_denominator, e.unit_start, e.unit_end, s.group_id
       from quran_evaluations e
       join evaluation_grades g on g.id = e.grade_id
       left join class_sessions s on s.id = e.session_id
       order by e.evaluated_on, e.created_at`,
    );
    const today = (await db.query<{ today: string }>(`select current_date::text as today`)).rows[0].today;
    for (const learner of learners.rows) {
      const rows = history.rows.filter((row) => row.learner_id === learner.id);
      const position = nextNewPortion(
        rows.map((row) => ({
          on: row.evaluated_on.slice(0, 10),
          kind: row.kind,
          validates: row.validates,
          portion: {
            mode: "athman",
            denominator: parsePace(row.unit_denominator),
            start: Number(row.unit_start),
            end: Number(row.unit_end),
          } satisfies Portion,
        })),
        parsePace(learner.pace),
        today,
      );
      const expected = EXPECTED[learner.id];
      expect(position.next).toEqual({ mode: "athman", denominator: expected.pace, start: expected.start, end: expected.start });
    }

    const omar = learners.rows.find((row) => row.id === OMAR);
    expect(omar?.group_id).toBe(ADULTS);
    const omarHistory = history.rows.filter((row) => row.learner_id === OMAR);
    expect(omarHistory.length).toBeGreaterThan(0);
    expect(omarHistory.every((row) => row.group_id === FAJR)).toBe(true);
    expect(readdirSync(resolve("src/server/queries")).map((name) => readFileSync(resolve("src/server/queries", name), "utf8")).join("\n")).toContain("nextNewPortion");
  });

  it("keeps an existing demo database when the pedagogy seed runs again", async () => {
    await db.query(`update learners set notes = 'keep-me' where id = $1`, [YOUSSEF]);
    const before = await db.query<{ count: string }>(
      `select count(*)::text as count from quran_evaluations where learner_id = $1`,
      [OMAR],
    );
    await db.exec(readFileSync(resolve("supabase/seed-pedagogy.sql"), "utf8"));
    const notes = await db.query<{ notes: string }>(`select notes from learners where id = $1`, [YOUSSEF]);
    const after = await db.query<{ count: string }>(
      `select count(*)::text as count from quran_evaluations where learner_id = $1`,
      [OMAR],
    );
    const version = await db.query<{ version: string }>(
      `select version from schema_meta where version = '20261022010000'`,
    );
    expect(notes.rows[0].notes).toBe("keep-me");
    expect(after.rows[0].count).toBe(before.rows[0].count);
    expect(version.rows).toHaveLength(1);
  });

  it("lets the center admin pause and withdraw a learner from the list", async () => {
    const fatima = "40000000-0000-4000-8000-000000000004";
    await asUser(
      ADMIN,
      `update learners
       set status = $2::public.learner_status,
           left_on = case when $2::public.learner_status = 'withdrawn' then $3::date else null end,
           notes = case when $2::public.learner_status = 'withdrawn' and $4 <> '' then $4 else notes end
       where id = $1`,
      [fatima, "paused", null, ""],
    );
    const paused = await db.query<{ status: string; left_on: string | null }>(
      `select status::text, left_on::text from learners where id = $1`,
      [fatima],
    );
    expect(paused.rows[0].status).toBe("paused");
    expect(paused.rows[0].left_on).toBeNull();
    await asUser(
      ADMIN,
      `update learners
       set status = $2::public.learner_status,
           left_on = case when $2::public.learner_status = 'withdrawn' then $3::date else null end,
           notes = case when $2::public.learner_status = 'withdrawn' and $4 <> '' then $4 else notes end
       where id = $1`,
      [fatima, "withdrawn", "2026-10-22", "déménagement"],
    );
    const withdrawn = await db.query<{ status: string; left_on: string; notes: string }>(
      `select status::text, left_on::text, notes from learners where id = $1`,
      [fatima],
    );
    expect(withdrawn.rows[0]).toMatchObject({ status: "withdrawn", left_on: "2026-10-22", notes: "déménagement" });
    await asUser(
      ADMIN,
      `update learners
       set status = $2::public.learner_status,
           left_on = case when $2::public.learner_status = 'withdrawn' then $3::date else null end,
           notes = case when $2::public.learner_status = 'withdrawn' and $4 <> '' then $4 else notes end
       where id = $1`,
      [fatima, "active", null, ""],
    );
    const restored = await db.query<{ status: string; left_on: string | null; notes: string }>(
      `select status::text, left_on::text, notes from learners where id = $1`,
      [fatima],
    );
    expect(restored.rows[0].status).toBe("active");
    expect(restored.rows[0].left_on).toBeNull();
    expect(restored.rows[0].notes).toBe("déménagement");
  });

  it("shows the moved learner's history to the new teacher only", async () => {
    await db.query(`update groups set teacher_id = $2 where id = $1`, [ADULTS, AMINA]);
    const previous = await asUser<{ count: string }>(
      KHALID,
      `select count(*)::text as count from quran_evaluations where learner_id = $1`,
      [OMAR],
    );
    const current = await asUser<{ count: string }>(
      AMINA,
      `select count(*)::text as count from quran_evaluations where learner_id = $1`,
      [OMAR],
    );
    expect(previous[0].count).toBe("0");
    expect(Number(current[0].count)).toBeGreaterThan(0);
  });
});
