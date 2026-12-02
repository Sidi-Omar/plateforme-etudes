import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { SESSION_ABSENT_COUNT_SQL, SESSION_PRESENT_COUNT_SQL } from "@/lib/core/presence";

const EST = "10000000-0000-4000-8000-000000000001";
const TEACHER = "20000000-0000-4000-8000-000000000003";
const GROUP = "50000000-0000-4000-8000-00000000a131";
const SESSION = "60000000-0000-4000-8000-00000000a131";
const LEARNERS = [
  "40000000-0000-4000-8000-00000000a131",
  "40000000-0000-4000-8000-00000000a132",
  "40000000-0000-4000-8000-00000000a133",
  "40000000-0000-4000-8000-00000000a134",
  "40000000-0000-4000-8000-00000000a135",
];

let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(readFileSync(resolve("supabase/bootstrap-local.sql"), "utf8"));
  for (const file of readdirSync(resolve("supabase/migrations")).filter((name) => name.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(resolve("supabase/migrations", file), "utf8"));
  }
  await db.exec(`
    insert into auth.users (id, email, encrypted_password, email_confirmed_at) values
      ('20000000-0000-4000-8000-000000000001', 'super@demo.local', 'x', now()),
      ('20000000-0000-4000-8000-000000000002', 'admin@demo.local', 'x', now()),
      ('${TEACHER}', 'teacher@demo.local', 'x', now()),
      ('20000000-0000-4000-8000-000000000004', 'teacher2@demo.local', 'x', now())
  `);
  await db.exec(readFileSync(resolve("supabase/seed-public.sql"), "utf8"));
  const values = LEARNERS.map(
    (id, index) =>
      `('${id}', '${EST}', 'child', 'Élève ${index + 1}', 'تلميذة ${index + 1}', 'female', '2016-01-0${index + 1}', '2026-09-01', 'active', 'individual', 0, false)`,
  ).join(",\n");
  await db.exec(`
    insert into public.learners (
      id, establishment_id, kind, full_name, full_name_ar, gender, birth_date,
      enrollment_date, status, billing_mode, monthly_fee_mad, guardian_consent
    ) values
      ${values};
    insert into public.groups (id, establishment_id, name, name_ar, teacher_id, gender_restriction)
    values ('${GROUP}', '${EST}', 'Cercle test 131a', 'حلقة اختبار', '${TEACHER}', 'female');
    insert into public.group_members (establishment_id, group_id, learner_id, joined_on)
    values
      ${LEARNERS.map((id) => `('${EST}', '${GROUP}', '${id}', '2026-09-01')`).join(",\n")};
    insert into public.class_sessions (id, establishment_id, group_id, teacher_id, session_date)
    values ('${SESSION}', '${EST}', '${GROUP}', '${TEACHER}', '2026-12-01');
    insert into public.attendance_marks (session_id, establishment_id, learner_id, status)
    values
      ('${SESSION}', '${EST}', '${LEARNERS[0]}', 'present'),
      ('${SESSION}', '${EST}', '${LEARNERS[1]}', 'present'),
      ('${SESSION}', '${EST}', '${LEARNERS[2]}', 'present');
  `);
}, 120000);

describe("compteurs de séance 1.3.1a (Séances et accueil directeur)", () => {
  it("5 élèves actives, 3 lignes present, 0 absent/excused => 5 présentes, 0 absente", async () => {
    const rows = await db.query<{ present: number; absent: number; marks_rows: number }>(
      `select
          (${SESSION_PRESENT_COUNT_SQL})::int as present,
          (${SESSION_ABSENT_COUNT_SQL})::int as absent,
          (select count(*) from attendance_marks am where am.session_id = s.id)::int as marks_rows
       from class_sessions s
       where s.id = $1`,
      [SESSION],
    );
    expect(Number(rows.rows[0].marks_rows)).toBe(3);
    expect(Number(rows.rows[0].present)).toBe(5);
    expect(Number(rows.rows[0].absent)).toBe(0);
  });
});
