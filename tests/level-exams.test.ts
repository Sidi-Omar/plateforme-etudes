import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { assessLevel, tierForCount, type LevelTier } from "../src/modules/quran/levels";

const ADMIN = "20000000-0000-4000-8000-000000000002";
const KHALID = "20000000-0000-4000-8000-000000000003";
const AMINA = "20000000-0000-4000-8000-000000000004";
const EST = "10000000-0000-4000-8000-000000000001";
const OTHER = "10000000-0000-4000-8000-0000000000c1";
const YOUSSEF = "40000000-0000-4000-8000-000000000001";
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
      ('${AMINA}', 'teacher2@demo.local', 'x', now())
  `);
  await db.exec(readFileSync(resolve("supabase/seed-public.sql"), "utf8"));
  await db.exec(readFileSync(resolve("supabase/seed-pedagogy.sql"), "utf8"));
}, 60000);

describe("levels and exams", () => {
  it("seeds adjustable bands and keeps a passed exam distinct from a failed one", async () => {
    const tiers = await db.query<{ id: string; min_hizbs: number; label_fr: string }>(
      `select id, min_hizbs, label_fr from level_tiers where establishment_id = $1 order by sort_order`,
      [EST],
    );
    expect(tiers.rows.map((row) => row.min_hizbs)).toEqual([0, 5, 10, 15]);
    expect(tiers.rows.map((row) => row.label_fr)).toEqual(["Moins de 5", "5 à 10", "10 à 15", "15 et plus"]);
    const pass = await db.query<{ pass_min_value: number }>(
      `select pass_min_value from level_settings where establishment_id = $1`,
      [EST],
    );
    expect(pass.rows[0].pass_min_value).toBe(4);
    const kind = await db.query<{ code: string }>(`select code from evaluation_kinds where code = 'exam'`);
    expect(kind.rows).toHaveLength(1);

    const before = await db.query<{ n: string }>(`select count(*)::text as n from quran_evaluations`);
    const grade = await db.query<{ id: string; value: number }>(
      `select id, value from evaluation_grades where establishment_id = $1`,
      [EST],
    );
    const gradeId = (value: number) => grade.rows.find((row) => row.value === value)?.id;
    await db.query(
      `insert into quran_evaluations (
         learner_id, evaluated_on, kind, portion_mode, unit_denominator, unit_start, unit_end, grade_id
       ) values ($1, '2026-01-01', 'new', 'athman', 8, 1, 160, $2)`,
      [YOUSSEF, gradeId(5)],
    );
    const kept = await db.query<{ n: string }>(`select count(*)::text as n from quran_evaluations`);
    expect(Number(kept.rows[0].n)).toBe(Number(before.rows[0].n) + 1);

    const khalidLearners = await asUser<{ id: string }>(KHALID, `select id from learners`);
    expect(khalidLearners.some((row) => row.id === YOUSSEF)).toBe(true);
    expect(khalidLearners.some((row) => row.id === MARYAM)).toBe(false);
    const aminaLearners = await asUser<{ id: string }>(AMINA, `select id from learners`);
    expect(aminaLearners.some((row) => row.id === YOUSSEF)).toBe(false);

    const tier15 = tiers.rows.find((row) => row.min_hizbs === 15);
    await asUser(
      KHALID,
      `insert into quran_evaluations (
         learner_id, evaluated_on, kind, portion_mode, grade_id, level_tier_id, comment
       ) values ($1, '2026-10-20', 'exam', null, $2, $3, 'à reprendre')`,
      [YOUSSEF, gradeId(2), tier15?.id],
    );
    await expect(
      asUser(
        AMINA,
        `insert into quran_evaluations (
           learner_id, evaluated_on, kind, portion_mode, grade_id, level_tier_id
         ) values ($1, '2026-10-20', 'exam', null, $2, $3)`,
        [YOUSSEF, gradeId(5), tier15?.id],
      ),
    ).rejects.toThrow();
    const hidden = await asUser<{ id: string }>(
      AMINA,
      `select id from quran_evaluations where learner_id = $1 and kind = 'exam'`,
      [YOUSSEF],
    );
    expect(hidden).toHaveLength(0);

    const catalog: LevelTier[] = tiers.rows.map((row, index) => ({
      id: row.id,
      sortOrder: index + 1,
      minHizbs: row.min_hizbs,
      labelFr: row.label_fr,
      labelAr: row.label_fr,
    }));
    const facts = await db.query<{
      evaluated_on: string;
      kind: string;
      validates: boolean;
      unit_denominator: number | null;
      unit_start: number | null;
      unit_end: number | null;
      grade_value: number;
      level_tier_id: string | null;
    }>(
      `select e.evaluated_on::text, e.kind, g.validates, e.unit_denominator, e.unit_start, e.unit_end,
              g.value as grade_value, e.level_tier_id
       from quran_evaluations e
       join evaluation_grades g on g.id = e.grade_id
       where e.learner_id = $1 and e.kind in ('new', 'exam')`,
      [YOUSSEF],
    );
    const failed = assessLevel({
      history: facts.rows
        .filter((row) => row.kind === "new" && row.unit_start != null)
        .map((row) => ({
          on: row.evaluated_on,
          kind: "new",
          validates: row.validates,
          portion: {
            mode: "athman" as const,
            denominator: row.unit_denominator === 4 ? 4 : row.unit_denominator === 16 ? 16 : 8,
            start: Number(row.unit_start),
            end: Number(row.unit_end),
          },
        })),
      exams: facts.rows
        .filter((row) => row.kind === "exam" && row.level_tier_id)
        .map((row) => ({ tierId: String(row.level_tier_id), gradeValue: Number(row.grade_value) })),
      tiers: catalog,
      passMin: 4,
    });
    expect(failed.hizbs).toBeGreaterThanOrEqual(15);
    expect(failed.reached?.minHizbs).toBe(15);
    expect(failed.validated).toBeNull();
    expect(failed.eligible).toBe(true);

    await asUser(
      ADMIN,
      `insert into quran_evaluations (
         learner_id, evaluated_on, kind, portion_mode, grade_id, level_tier_id
       ) values ($1, '2026-10-21', 'exam', null, $2, $3)`,
      [YOUSSEF, gradeId(5), tier15?.id],
    );
    const passed = assessLevel({
      history: failed.hizbs
        ? [
            {
              on: "2026-01-01",
              kind: "new",
              validates: true,
              portion: { mode: "athman", denominator: 8, start: 1, end: 160 },
            },
          ]
        : [],
      exams: [
        { tierId: String(tier15?.id), gradeValue: 2 },
        { tierId: String(tier15?.id), gradeValue: 5 },
      ],
      tiers: catalog,
      passMin: 4,
    });
    expect(passed.validated?.minHizbs).toBe(15);
    expect(passed.eligible).toBe(false);
  });

  it("lets one center change its bands and pass threshold without touching another", async () => {
    await db.exec(`
      insert into public.establishments (id, name, name_ar, city)
      values ('${OTHER}', 'Centre Al-Huda', 'مركز الهدى', 'Rabat')
    `);
    const other = await db.query<{ min_hizbs: number }>(
      `select min_hizbs from level_tiers where establishment_id = $1 order by sort_order`,
      [OTHER],
    );
    expect(other.rows.map((row) => row.min_hizbs)).toEqual([0, 5, 10, 15]);

    await asUser(
      ADMIN,
      `update level_tiers set min_hizbs = 9, label_fr = 'Dès 9' where establishment_id = $1 and min_hizbs = 5`,
      [EST],
    );
    await asUser(ADMIN, `update level_settings set pass_min_value = 5 where establishment_id = $1`, [EST]);
    const updated = await db.query<{ id: string; min_hizbs: number; label_fr: string; sort_order: number }>(
      `select id, sort_order, min_hizbs, label_fr from level_tiers where establishment_id = $1 order by sort_order`,
      [EST],
    );
    const catalog: LevelTier[] = updated.rows.map((row) => ({
      id: row.id,
      sortOrder: row.sort_order,
      minHizbs: row.min_hizbs,
      labelFr: row.label_fr,
      labelAr: row.label_fr,
    }));
    expect(tierForCount(catalog, 6)?.labelFr).toBe("Moins de 5");
    expect(tierForCount(catalog, 9)?.labelFr).toBe("Dès 9");
    const still = await db.query<{ min_hizbs: number; pass_min_value: number }>(
      `select t.min_hizbs, s.pass_min_value
       from level_tiers t
       join level_settings s on s.establishment_id = t.establishment_id
       where t.establishment_id = $1 and t.sort_order = 2`,
      [OTHER],
    );
    expect(still.rows[0].min_hizbs).toBe(5);
    expect(still.rows[0].pass_min_value).toBe(4);
    const strict = assessLevel({
      history: [
        {
          on: "2026-01-01",
          kind: "new",
          validates: true,
          portion: { mode: "athman", denominator: 8, start: 1, end: 80 },
        },
      ],
      exams: [{ tierId: catalog.find((tier) => tier.minHizbs === 10)?.id ?? "", gradeValue: 4 }],
      tiers: catalog,
      passMin: 5,
    });
    expect(strict.validated).toBeNull();
    expect(strict.eligible).toBe(true);
  });
});
