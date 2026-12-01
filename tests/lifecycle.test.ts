import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const SUPER = "20000000-0000-4000-8000-000000000001";
const ADMIN_A = "20000000-0000-4000-8000-000000000002";
const TEACHER = "20000000-0000-4000-8000-000000000003";
const EST_A = "10000000-0000-4000-8000-000000000001";
const EST_B = "10000000-0000-4000-8000-0000000000b1";
const ADMIN_B = "20000000-0000-4000-8000-0000000000b2";
const YOUSSEF = "40000000-0000-4000-8000-000000000001";
const FATIMA = "40000000-0000-4000-8000-000000000004";
const HASSAN = "30000000-0000-4000-8000-000000000001";
const BOYS = "50000000-0000-4000-8000-000000000001";
const PAYMENT = "70000000-0000-4000-8000-000000000001";
const SESSION = "c1000000-0000-4000-8000-000000000001";
const EMPTY_LEARNER = "40000000-0000-4000-8000-0000000000e1";
const EMPTY_PROFILE = "20000000-0000-4000-8000-0000000000e1";
const EMPTY_GUARDIAN = "30000000-0000-4000-8000-0000000000e1";
const EXTRA_ADMIN = "20000000-0000-4000-8000-0000000000e2";
const EXAM = "d1000000-0000-4000-8000-0000000000e1";
const HOME = "d1000000-0000-4000-8000-0000000000e2";
const EMPTY_SESSION = "c1000000-0000-4000-8000-0000000000e1";
const EMPTY_GROUP = "50000000-0000-4000-8000-0000000000e1";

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

async function refused(userId: string, sql: string, params: unknown[], pattern: RegExp) {
  await expect(asUser(userId, sql, params)).rejects.toThrow(pattern);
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
      ('${SUPER}', 'super@demo.local', 'x', now()),
      ('${ADMIN_A}', 'admin@demo.local', 'x', now()),
      ('${TEACHER}', 'teacher@demo.local', 'x', now()),
      ('20000000-0000-4000-8000-000000000004', 'teacher2@demo.local', 'x', now()),
      ('${ADMIN_B}', 'other@demo.local', 'x', now()),
      ('${EMPTY_PROFILE}', 'adult-empty@demo.local', 'x', now()),
      ('${EXTRA_ADMIN}', 'second-admin@demo.local', 'x', now())
  `);
  await db.exec(readFileSync(resolve("supabase/seed-public.sql"), "utf8"));
  await db.exec(readFileSync(resolve("supabase/seed-pedagogy.sql"), "utf8"));
  await db.exec(`
    insert into public.establishments (id, name, name_ar, city) values
      ('${EST_B}', 'Centre Al-Huda', 'مركز الهدى', 'Rabat');
    insert into public.profiles (id, establishment_id, role, full_name, full_name_ar) values
      ('${ADMIN_B}', '${EST_B}', 'center_admin', 'Nadia Bennani', 'نادية بناني'),
      ('${EXTRA_ADMIN}', '${EST_A}', 'center_admin', 'Second Directeur', 'المدير الثاني'),
      ('${EMPTY_PROFILE}', '${EST_A}', 'learner', 'Adulte Vide', 'بالغ فارغ');
    insert into public.learners (
      id, establishment_id, profile_id, kind, full_name, full_name_ar, gender, birth_date,
      enrollment_date, phone, monthly_fee_mad
    ) values (
      '${EMPTY_LEARNER}', '${EST_A}', '${EMPTY_PROFILE}', 'adult', 'Adulte Vide', 'بالغ فارغ',
      'male', '1990-01-01', '2026-09-01', '0600000777', 0
    );
  `);
  const grade = await db.query<{ id: string }>(
    `select id from evaluation_grades where establishment_id = $1 order by sort_order limit 1`,
    [EST_A],
  );
  const tier = await db.query<{ id: string }>(
    `select id from level_tiers where establishment_id = $1 order by min_hizbs limit 1`,
    [EST_A],
  );
  await db.query(
    `insert into quran_evaluations (
       id, establishment_id, learner_id, teacher_id, evaluated_on, kind, grade_id, level_tier_id
     ) values ($1, $2, $3, $4, current_date, 'exam', $5, $6)`,
    [EXAM, EST_A, YOUSSEF, TEACHER, grade.rows[0].id, tier.rows[0].id],
  );
  await db.query(
    `insert into quran_evaluations (
       id, establishment_id, learner_id, teacher_id, evaluated_on, kind, portion_mode,
       unit_denominator, unit_start, unit_end, grade_id, declared_at_home, home_status
     ) values ($1, $2, $3, $4, current_date, 'revision', 'athman', 8, 1, 1, $5, true, 'pending')`,
    [HOME, EST_A, YOUSSEF, TEACHER, grade.rows[0].id],
  );
}, 60000);

describe("lifecycle rights and refused deletes", () => {
  it("refuses a payment delete and keeps a cancelled payment out of the totals", async () => {
    await refused(TEACHER, `delete from payments where id = $1`, [PAYMENT], /permission denied|row-level security/);
    await asUser(TEACHER, `update payments set cancelled_at = now(), cancel_reason = 'non' where id = $1`, [PAYMENT]);
    const untouched = await db.query<{ cancelled_at: string | null }>(
      `select cancelled_at from payments where id = $1`,
      [PAYMENT],
    );
    expect(untouched.rows[0].cancelled_at).toBeNull();

    await refused(ADMIN_A, `delete from payments where id = $1`, [PAYMENT], /permission denied|row-level security/);
    await asUser(
      ADMIN_A,
      `update payments set cancelled_at = now(), cancel_reason = 'erreur de saisie' where id = $1`,
      [PAYMENT],
    );
    const kept = await db.query<{ id: string; cancelled_at: string | null }>(
      `select id, cancelled_at from payments where id = $1`,
      [PAYMENT],
    );
    expect(kept.rows[0].id).toBe(PAYMENT);
    expect(kept.rows[0].cancelled_at).not.toBeNull();
    const counted = await db.query<{ n: string }>(
      `select count(*)::text as n
       from payment_allocations a
       join payments p on p.id = a.payment_id
       where a.payment_id = $1 and p.cancelled_at is null`,
      [PAYMENT],
    );
    expect(counted.rows[0].n).toBe("0");
    const total = await db.query<{ sum: string }>(
      `select coalesce(sum(amount_mad), 0)::text as sum
       from payments where establishment_id = $1 and cancelled_at is null`,
      [EST_A],
    );
    expect(Number(total.rows[0].sum)).toBe(250);

    const audit = await db.query<{ summary: { before?: { cancelled_at: string | null }; after?: { cancel_reason: string } } }>(
      `select summary from audit_log
       where entity = 'payment' and entity_id = $1 and action = 'update'
       order by created_at desc limit 1`,
      [PAYMENT],
    );
    expect(audit.rows[0].summary.before).toBeTruthy();
    expect(audit.rows[0].summary.after?.cancel_reason).toBe("erreur de saisie");
  });

  it("refuses learner, guardian, group, session and exam deletes when history exists", async () => {
    await expect(asUser(TEACHER, `delete from learners where id = $1`, [YOUSSEF])).rejects.toThrow(/has_history/);
    const youssef = await db.query(`select id from learners where id = $1`, [YOUSSEF]);
    expect(youssef.rows).toHaveLength(1);
    await refused(ADMIN_A, `delete from learners where id = $1`, [YOUSSEF], /has_history/);
    await refused(ADMIN_A, `delete from learners where id = $1`, [FATIMA], /has_history/);
    await refused(ADMIN_A, `delete from guardians where id = $1`, [HASSAN], /has_history/);
    await refused(ADMIN_A, `delete from groups where id = $1`, [BOYS], /has_history/);
    await refused(ADMIN_A, `delete from class_sessions where id = $1`, [SESSION], /has_history/);

    let examThrew = false;
    try {
      await asUser(ADMIN_A, `delete from quran_evaluations where id = $1`, [EXAM]);
    } catch (error) {
      examThrew = true;
      expect(String(error)).toMatch(/no_delete|permission denied|row-level security/);
    }
    const exam = await db.query(`select id from quran_evaluations where id = $1`, [EXAM]);
    expect(exam.rows).toHaveLength(1);
    expect(examThrew || exam.rows.length === 1).toBe(true);

    const used = await db.query<{ id: string }>(
      `select g.id from evaluation_grades g
       join quran_evaluations e on e.grade_id = g.id and e.establishment_id = g.establishment_id
       where g.establishment_id = $1 limit 1`,
      [EST_A],
    );
    await expect(asUser(ADMIN_A, `delete from evaluation_grades where id = $1`, [used.rows[0].id])).rejects.toThrow();
  });

  it("deletes an empty file and cuts the linked portal", async () => {
    const removed = await asUser<{ id: string }>(ADMIN_A, `delete from learners where id = $1 returning id`, [EMPTY_LEARNER]);
    expect(removed[0].id).toBe(EMPTY_LEARNER);
    const portal = await db.query<{ active: boolean }>(`select active from profiles where id = $1`, [EMPTY_PROFILE]);
    expect(portal.rows[0].active).toBe(false);

    const guardian = await asUser<{ id: string }>(
      ADMIN_A,
      `insert into guardians (id, establishment_id, full_name, full_name_ar, phone)
       values ($1, $2, 'Sans enfant', 'بدون طفل', '0600000888') returning id`,
      [EMPTY_GUARDIAN, EST_A],
    );
    expect(guardian[0].id).toBe(EMPTY_GUARDIAN);
    const gone = await asUser<{ id: string }>(ADMIN_A, `delete from guardians where id = $1 returning id`, [EMPTY_GUARDIAN]);
    expect(gone[0].id).toBe(EMPTY_GUARDIAN);

    const session = await asUser<{ id: string }>(
      ADMIN_A,
      `insert into class_sessions (id, establishment_id, group_id, session_date, teacher_id)
       values ($1, $2, $3, '2020-01-15', $4) returning id`,
      [EMPTY_SESSION, EST_A, BOYS, TEACHER],
    );
    expect(session[0].id).toBe(EMPTY_SESSION);
    const deletedSession = await asUser<{ id: string }>(
      ADMIN_A,
      `delete from class_sessions where id = $1 returning id`,
      [EMPTY_SESSION],
    );
    expect(deletedSession[0].id).toBe(EMPTY_SESSION);

    const group = await asUser<{ id: string }>(
      ADMIN_A,
      `insert into groups (id, establishment_id, name, name_ar) values ($1, $2, 'Vide', 'فارغة') returning id`,
      [EMPTY_GROUP, EST_A],
    );
    expect(group[0].id).toBe(EMPTY_GROUP);
    const deletedGroup = await asUser<{ id: string }>(ADMIN_A, `delete from groups where id = $1 returning id`, [EMPTY_GROUP]);
    expect(deletedGroup[0].id).toBe(EMPTY_GROUP);

    const grade = await asUser<{ id: string }>(
      ADMIN_A,
      `insert into evaluation_grades (establishment_id, sort_order, value, label_fr, label_ar, validates)
       values ($1, 99, 9, 'Essai', 'تجربة', false) returning id`,
      [EST_A],
    );
    const deletedGrade = await asUser<{ id: string }>(
      ADMIN_A,
      `delete from evaluation_grades where id = $1 returning id`,
      [grade[0].id],
    );
    expect(deletedGrade[0].id).toBe(grade[0].id);
  });

  it("keeps at least one director and blocks self-deactivation", async () => {
    await refused(
      ADMIN_A,
      `update profiles set active = false, status_reason = 'moi' where id = $1`,
      [ADMIN_A],
      /self_deactivate/,
    );
    await refused(
      SUPER,
      `update profiles set active = false, status_reason = 'départ' where id = $1`,
      [ADMIN_B],
      /last_admin/,
    );
    await asUser(SUPER, `update profiles set active = false, status_reason = 'congé' where id = $1`, [EXTRA_ADMIN]);
    const second = await db.query<{ active: boolean }>(`select active from profiles where id = $1`, [EXTRA_ADMIN]);
    expect(second.rows[0].active).toBe(false);
    const sara = await db.query<{ active: boolean }>(`select active from profiles where id = $1`, [ADMIN_A]);
    expect(sara.rows[0].active).toBe(true);
  });

  it("hides an archived center from its director and lets the teacher reject a home revision", async () => {
    await db.exec(
      `update establishments set active = false, archived_reason = 'travaux', archived_at = now() where id = '${EST_B}'`,
    );
    const role = await asUser<{ role: string | null }>(ADMIN_B, `select private.current_role() as role`);
    expect(role[0]?.role ?? null).toBeNull();
    const hidden = await asUser<{ id: string }>(ADMIN_B, `select id from establishments`);
    expect(hidden).toEqual([]);
    const visible = await asUser<{ id: string }>(SUPER, `select id from establishments where id = $1`, [EST_B]);
    expect(visible.map((row) => row.id)).toEqual([EST_B]);
    await db.exec(`update establishments set active = true where id = '${EST_B}'`);

    await asUser(TEACHER, `update quran_evaluations set home_status = 'rejected' where id = $1`, [HOME]);
    const home = await db.query<{ home_status: string }>(`select home_status from quran_evaluations where id = $1`, [HOME]);
    expect(home.rows[0].home_status).toBe("rejected");

    await asUser(ADMIN_A, `update learners set notes = 'fiche relue' where id = $1`, [YOUSSEF]);
    const trail = await db.query<{ summary: { before?: { notes: string | null }; after?: { notes: string } } }>(
      `select summary from audit_log
       where entity = 'learner' and entity_id = $1 and action = 'update'
       order by created_at desc limit 1`,
      [YOUSSEF],
    );
    expect(trail.rows[0].summary.before).toBeTruthy();
    expect(trail.rows[0].summary.after?.notes).toBe("fiche relue");
  });
});
