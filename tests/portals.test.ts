import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const ADMIN = "20000000-0000-4000-8000-000000000002";
const KHALID = "20000000-0000-4000-8000-000000000003";
const EST = "10000000-0000-4000-8000-000000000001";
const YOUSSEF = "40000000-0000-4000-8000-000000000001";
const PARENT_A = "21000000-0000-4000-8000-0000000000a1";
const PARENT_B = "21000000-0000-4000-8000-0000000000a2";
const ADULT_A = "21000000-0000-4000-8000-0000000000b1";
const ADULT_B = "21000000-0000-4000-8000-0000000000b2";
const GUARDIAN_A = "31000000-0000-4000-8000-0000000000a1";
const GUARDIAN_B = "31000000-0000-4000-8000-0000000000a2";
const CHILD_1 = "41000000-0000-4000-8000-0000000000a1";
const CHILD_2 = "41000000-0000-4000-8000-0000000000a2";
const CHILD_3 = "41000000-0000-4000-8000-0000000000a3";
const ADULT_L1 = "41000000-0000-4000-8000-0000000000b1";
const ADULT_L2 = "41000000-0000-4000-8000-0000000000b2";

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
  for (const file of readdirSync(resolve("supabase/migrations")).filter((name) => name.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(resolve("supabase/migrations", file), "utf8"));
  }
  await db.exec(`
    insert into auth.users (id, email, encrypted_password, email_confirmed_at) values
      ('20000000-0000-4000-8000-000000000001', 'super@demo.local', 'x', now()),
      ('${ADMIN}', 'admin@demo.local', 'x', now()),
      ('${KHALID}', 'teacher@demo.local', 'x', now()),
      ('20000000-0000-4000-8000-000000000004', 'teacher2@demo.local', 'x', now()),
      ('${PARENT_A}', 'parent.a@demo.local', 'x', now()),
      ('${PARENT_B}', 'parent.b@demo.local', 'x', now()),
      ('${ADULT_A}', 'adult.a@demo.local', 'x', now()),
      ('${ADULT_B}', 'adult.b@demo.local', 'x', now())
  `);
  await db.exec(readFileSync(resolve("supabase/seed-public.sql"), "utf8"));
  await db.exec(readFileSync(resolve("supabase/seed-pedagogy.sql"), "utf8"));
  await db.exec(`
    insert into public.profiles (id, establishment_id, role, full_name, full_name_ar) values
      ('${PARENT_A}', '${EST}', 'guardian', 'Parent A', 'ولي أ'),
      ('${PARENT_B}', '${EST}', 'guardian', 'Parent B', 'ولي ب'),
      ('${ADULT_A}', '${EST}', 'learner', 'Adulte A', 'بالغ أ'),
      ('${ADULT_B}', '${EST}', 'learner', 'Adulte B', 'بالغ ب');
    insert into public.guardians (id, establishment_id, profile_id, full_name, full_name_ar, phone, email) values
      ('${GUARDIAN_A}', '${EST}', '${PARENT_A}', 'Parent A', 'ولي أ', '0600000001', 'parent.a@demo.local'),
      ('${GUARDIAN_B}', '${EST}', '${PARENT_B}', 'Parent B', 'ولي ب', '0600000002', 'parent.b@demo.local');
    insert into public.learners (
      id, establishment_id, kind, guardian_id, full_name, full_name_ar, gender, birth_date,
      enrollment_date, guardian_consent, guardian_consent_at, monthly_fee_mad
    ) values
      ('${CHILD_1}', '${EST}', 'child', '${GUARDIAN_A}', 'Enfant Un', 'طفل واحد', 'male', '2016-04-01', '2026-09-01', true, '2026-09-01', 200),
      ('${CHILD_2}', '${EST}', 'child', '${GUARDIAN_A}', 'Enfant Deux', 'طفل اثنان', 'female', '2017-04-01', '2026-09-01', true, '2026-09-01', 200),
      ('${CHILD_3}', '${EST}', 'child', '${GUARDIAN_B}', 'Enfant Trois', 'طفل ثلاثة', 'male', '2015-04-01', '2026-09-01', true, '2026-09-01', 200);
    insert into public.learners (
      id, establishment_id, profile_id, kind, full_name, full_name_ar, gender, birth_date,
      enrollment_date, monthly_fee_mad
    ) values
      ('${ADULT_L1}', '${EST}', '${ADULT_A}', 'adult', 'Adulte A', 'بالغ أ', 'male', '1990-01-01', '2026-09-01', 200),
      ('${ADULT_L2}', '${EST}', '${ADULT_B}', 'adult', 'Adulte B', 'بالغ ب', 'female', '1992-01-01', '2026-09-01', 200);
  `);
  const grade = await db.query<{ id: string }>(
    `select id from evaluation_grades where establishment_id = $1 and value = 5 limit 1`,
    [EST],
  );
  const gradeId = grade.rows[0].id;
  await db.exec(`
    insert into public.quran_evaluations (
      learner_id, establishment_id, evaluated_on, kind, portion_mode, unit_denominator, unit_start, unit_end, grade_id, comment
    ) values
      ('${CHILD_1}', '${EST}', '2026-10-01', 'new', 'athman', 8, 1, 1, '${gradeId}', 'vu-enfant'),
      ('${CHILD_3}', '${EST}', '2026-10-01', 'new', 'athman', 8, 1, 1, '${gradeId}', 'vu-autre'),
      ('${ADULT_L2}', '${EST}', '2026-10-01', 'revision', 'athman', 8, 1, 8, '${gradeId}', 'vu-adulte');
    insert into public.payments (establishment_id, receipt_number, amount_mad, method, paid_on, payer_name, learner_id) values
      ('${EST}', 'PORTAL-C1', 150, 'cash', '2026-10-02', 'Parent A', '${CHILD_1}'),
      ('${EST}', 'PORTAL-C3', 70, 'cash', '2026-10-02', 'Parent B', '${CHILD_3}'),
      ('${EST}', 'PORTAL-A1', 90, 'cash', '2026-10-03', 'Adulte A', '${ADULT_L1}');
    insert into public.payments (establishment_id, receipt_number, amount_mad, method, paid_on, payer_name, guardian_id) values
      ('${EST}', 'PORTAL-G1', 80, 'cash', '2026-10-04', 'Foyer A', '${GUARDIAN_A}');
  `);
}, 60000);

describe("portals", () => {
  it("shows a parent only their own children", async () => {
    const own = await asUser<{ id: string }>(PARENT_A, `select id::text as id from learners order by id`);
    expect(own.map((row) => row.id).sort()).toEqual([CHILD_1, CHILD_2].sort());
    const other = await asUser<{ id: string }>(PARENT_B, `select id::text as id from learners order by id`);
    expect(other.map((row) => row.id)).toEqual([CHILD_3]);
    const hidden = await asUser(PARENT_A, `select id from learners where id = $1`, [CHILD_3]);
    expect(hidden).toEqual([]);
    const youssef = await asUser(PARENT_A, `select id from learners where id = $1`, [YOUSSEF]);
    expect(youssef).toEqual([]);
    const staff = await asUser<{ id: string }>(PARENT_A, `select id::text as id from profiles where role <> 'guardian'`);
    expect(staff).toEqual([]);
    const evals = await asUser<{ comment: string }>(PARENT_A, `select comment from quran_evaluations order by comment`);
    expect(evals.map((row) => row.comment)).toEqual(["vu-enfant"]);
  });

  it("shows an adult only their own file", async () => {
    const own = await asUser<{ id: string }>(ADULT_A, `select id::text as id from learners`);
    expect(own.map((row) => row.id)).toEqual([ADULT_L1]);
    const peer = await asUser(ADULT_A, `select id from learners where id = $1`, [ADULT_L2]);
    expect(peer).toEqual([]);
    const child = await asUser(ADULT_A, `select id from learners where id = $1`, [CHILD_1]);
    expect(child).toEqual([]);
    const otherEval = await asUser<{ n: string }>(
      ADULT_A,
      `select count(*)::text as n from quran_evaluations where comment = 'vu-adulte'`,
    );
    expect(otherEval[0].n).toBe("0");
    const ownMissing = await asUser<{ n: string }>(
      ADULT_B,
      `select count(*)::text as n from quran_evaluations where comment = 'vu-adulte'`,
    );
    expect(ownMissing[0].n).toBe("1");
  });

  it("limits payments to the caller's own learners", async () => {
    const parentA = await asUser<{ receipt_number: string }>(
      PARENT_A,
      `select receipt_number from payments order by receipt_number`,
    );
    expect(parentA.map((row) => row.receipt_number)).toEqual(["PORTAL-C1", "PORTAL-G1"]);
    const parentB = await asUser<{ receipt_number: string }>(
      PARENT_B,
      `select receipt_number from payments order by receipt_number`,
    );
    expect(parentB.map((row) => row.receipt_number)).toEqual(["PORTAL-C3"]);
    const adult = await asUser<{ receipt_number: string }>(
      ADULT_A,
      `select receipt_number from payments order by receipt_number`,
    );
    expect(adult.map((row) => row.receipt_number)).toEqual(["PORTAL-A1"]);
    const none = await asUser(ADULT_B, `select receipt_number from payments`);
    expect(none).toEqual([]);
    const teacher = await asUser(KHALID, `select receipt_number from payments where receipt_number like 'PORTAL-%'`);
    expect(teacher).toEqual([]);
  });

  it("refuses every write from a parent and from an adult", async () => {
    await expect(
      asUser(
        PARENT_A,
        `insert into quran_evaluations (
           learner_id, establishment_id, evaluated_on, kind, portion_mode, unit_denominator, unit_start, unit_end, grade_id, comment
         ) values ($1, $2, '2026-10-20', 'new', 'athman', 8, 1, 1,
           (select id from evaluation_grades where establishment_id = $2 and value = 4 limit 1), 'ecriture-parent')`,
        [CHILD_1, EST],
      ),
    ).rejects.toThrow(/row-level security|permission denied/i);
    await expect(
      asUser(
        ADULT_A,
        `insert into quran_evaluations (
           learner_id, establishment_id, evaluated_on, kind, portion_mode, unit_denominator, unit_start, unit_end, grade_id, comment
         ) values ($1, $2, '2026-10-20', 'new', 'athman', 8, 1, 1,
           (select id from evaluation_grades where establishment_id = $2 and value = 4 limit 1), 'ecriture-adulte')`,
        [ADULT_L1, EST],
      ),
    ).rejects.toThrow(/row-level security|permission denied/i);
    await expect(
      asUser(
        PARENT_A,
        `insert into payments (establishment_id, receipt_number, amount_mad, method, paid_on, payer_name, learner_id)
         values ($1, 'PORTAL-HACK', 10, 'cash', '2026-10-20', 'Intrus', $2)`,
        [EST, CHILD_1],
      ),
    ).rejects.toThrow(/row-level security|permission denied/i);
    await expect(
      asUser(
        ADULT_A,
        `insert into attendance_marks (session_id, learner_id, status)
         values ('50000000-0000-4000-8000-000000000099', $1, 'present')`,
        [ADULT_L1],
      ),
    ).rejects.toThrow();

    const parentUpdate = await asUser<{ id: string }>(
      PARENT_A,
      `update learners set notes = 'piraté' where id = $1 returning id`,
      [CHILD_1],
    );
    expect(parentUpdate).toEqual([]);
    const adultUpdate = await asUser<{ id: string }>(
      ADULT_A,
      `update learners set notes = 'piraté' where id = $1 returning id`,
      [ADULT_L1],
    );
    expect(adultUpdate).toEqual([]);
    const roleUpdate = await asUser<{ id: string }>(
      PARENT_A,
      `update profiles set role = 'center_admin' where id = $1 returning id`,
      [PARENT_A],
    );
    expect(roleUpdate).toEqual([]);
    const deleted = await asUser<{ id: string }>(PARENT_A, `delete from quran_evaluations where comment = 'vu-enfant' returning id`);
    expect(deleted).toEqual([]);

    const notes = await db.query<{ notes: string | null; role: string }>(
      `select l.notes, p.role::text as role
       from learners l
       join profiles p on p.id = $2
       where l.id = $1`,
      [CHILD_1, PARENT_A],
    );
    expect(notes.rows[0].notes).toBeNull();
    expect(notes.rows[0].role).toBe("guardian");
    const kept = await db.query<{ n: string }>(
      `select count(*)::text as n from quran_evaluations where comment in ('vu-enfant', 'ecriture-parent', 'ecriture-adulte')`,
    );
    expect(kept.rows[0].n).toBe("1");
  });

  it("lets the direction open a portal login and refuses a child login", async () => {
    const invite = "21000000-0000-4000-8000-0000000000c1";
    await db.exec(`insert into auth.users (id, email) values ('${invite}', 'invite.parent@demo.local')`);
    const created = await asUser<{ id: string }>(
      ADMIN,
      `insert into profiles (id, establishment_id, role, full_name)
       values ($1, $2, 'guardian', 'Invité') returning id`,
      [invite, EST],
    );
    expect(created[0].id).toBe(invite);
    const stray = "21000000-0000-4000-8000-0000000000d1";
    await db.exec(`insert into auth.users (id, email) values ('${stray}', 'stray@demo.local')`);
    await expect(
      asUser(PARENT_A, `insert into profiles (id, establishment_id, role, full_name) values ($1, $2, 'teacher', 'Non')`, [stray, EST]),
    ).rejects.toThrow(/forbidden|row-level security/);
    await db.exec(`delete from auth.users where id = '${stray}'`);
    await expect(
      asUser(ADMIN, `update learners set profile_id = $1 where id = $2`, [ADULT_A, CHILD_1]),
    ).rejects.toThrow(/adult_login_only/);
    await expect(
      asUser(ADMIN, `update guardians set profile_id = $1 where id = $2`, [ADULT_A, GUARDIAN_B]),
    ).rejects.toThrow(/guardian_login_only/);
    const email = await asUser<{ email: string }>(ADMIN, `select private.portal_login_email($1) as email`, [PARENT_A]);
    expect(email[0].email).toBe("parent.a@demo.local");
    const hiddenMail = await asUser<{ email: string | null }>(PARENT_B, `select private.portal_login_email($1) as email`, [PARENT_A]);
    expect(hiddenMail[0].email).toBeNull();
    await db.exec(`delete from profiles where id = '${invite}'`);
    await db.exec(`delete from auth.users where id = '${invite}'`);
  });

  it("keeps the teacher from seeing portal learners outside their halaqa", async () => {
    const seen = await asUser<{ id: string }>(KHALID, `select id::text as id from learners where id = any($1::uuid[])`, [
      [CHILD_1, CHILD_3, ADULT_L1],
    ]);
    expect(seen).toEqual([]);
    const direction = await asUser<{ id: string }>(ADMIN, `select id::text as id from learners where id = $1`, [CHILD_2]);
    expect(direction.map((row) => row.id)).toEqual([CHILD_2]);
  });
});
