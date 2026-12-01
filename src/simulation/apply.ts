import { createHash } from "node:crypto";
import { hashPassword } from "../lib/auth/passwords.ts";
import {
  SIMULATION_NOTE,
  buildSimulationPlan,
  formatSummary,
  summarize,
  type SimulationPlan,
  type SimulationSummary,
} from "./plan.ts";

export const DEMO_ESTABLISHMENT = "10000000-0000-4000-8000-000000000001";

export type Queryable = {
  query: (sql: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;
};

const TEACHER_PREFIX = "71000000-%";
const GUARDIAN_PREFIX = "71000001-%";
const LEARNER_PREFIX = "71000002-%";
const GROUP_PREFIX = "71000003-%";
const PARENT_PREFIX = "71000008-%";
const ADULT_PREFIX = "71000009-%";

export const DEMO_HOME_TOKEN = `a11ce0de${"0".repeat(50)}c0ffee`;
export const HOME_REVISION_COUNT = 10;

export const PORTAL_LOGINS = [
  { id: "71000008-0000-4000-8000-000000000001", email: "sim.parent1@demo.local", role: "guardian" as const },
  { id: "71000008-0000-4000-8000-000000000002", email: "sim.parent2@demo.local", role: "guardian" as const },
  { id: "71000008-0000-4000-8000-000000000003", email: "sim.parent3@demo.local", role: "guardian" as const },
  { id: "71000009-0000-4000-8000-000000000001", email: "sim.adult1@demo.local", role: "learner" as const },
  { id: "71000009-0000-4000-8000-000000000002", email: "sim.adult2@demo.local", role: "learner" as const },
];

export async function simulationPresent(db: Queryable): Promise<boolean> {
  const rows = await db.query(
    `select 1 as ok from learners where notes = $1 and id::text like $2 limit 1`,
    [SIMULATION_NOTE, LEARNER_PREFIX],
  );
  return rows.length > 0;
}

export async function resetSimulation(db: Queryable): Promise<void> {
  await db.query(`delete from groups where id::text like $1`, [GROUP_PREFIX]);
  await db.query(`delete from learners where notes = $1 and id::text like $2`, [SIMULATION_NOTE, LEARNER_PREFIX]);
  await db.query(`delete from guardians where notes = $1 and id::text like $2`, [SIMULATION_NOTE, GUARDIAN_PREFIX]);
  await db.query(
    `delete from auth.users where id::text like $1 or id::text like $2 or id::text like $3`,
    [TEACHER_PREFIX, PARENT_PREFIX, ADULT_PREFIX],
  );
}

export async function applySimulation(
  db: Queryable,
  options: { reset?: boolean; password: string; plan?: SimulationPlan },
): Promise<{ seeded: boolean; summary: SimulationSummary }> {
  const plan = options.plan ?? buildSimulationPlan();
  const present = await simulationPresent(db);
  if (present && !options.reset) {
    await ensurePortalAccounts(db, plan, options.password);
    await ensureHomeRevisions(db, plan);
    return { seeded: false, summary: summarize(plan) };
  }
  if (present) await resetSimulation(db);
  await seedPlan(db, plan, options.password);
  return { seeded: true, summary: summarize(plan) };
}

async function seedPlan(db: Queryable, plan: SimulationPlan, password: string) {
  const centers = await db.query(`select id from establishments where id = $1`, [DEMO_ESTABLISHMENT]);
  if (!centers.length) throw new Error("Le centre de démonstration est absent. Démarrez l'application une fois avant le peuplement.");
  const grades = await db.query(
    `select id, value from evaluation_grades where establishment_id = $1`,
    [DEMO_ESTABLISHMENT],
  );
  const gradeByValue = new Map(grades.map((grade) => [Number(grade.value), String(grade.id)]));
  for (const value of [1, 2, 3, 4, 5]) {
    if (!gradeByValue.has(value)) throw new Error("Le barème du centre ne contient pas les cinq notes attendues.");
  }
  const passwordHash = hashPassword(password);

  for (const teacher of plan.teachers) {
    await db.query(
      `insert into auth.users (id, email, encrypted_password, email_confirmed_at)
       values ($1, $2, $3, now())`,
      [teacher.id, teacher.email, passwordHash],
    );
    await db.query(
      `insert into profiles (id, establishment_id, role, full_name, full_name_ar, phone)
       values ($1, $2, 'teacher', $3, $4, $5)`,
      [teacher.id, DEMO_ESTABLISHMENT, teacher.fullName, teacher.fullNameAr, teacher.phone],
    );
  }
  for (const group of plan.groups) {
    await db.query(
      `insert into groups (id, establishment_id, name, name_ar, level, teacher_id, gender_restriction)
       values ($1, $2, $3, $4, $5, $6, $7::public.group_gender)`,
      [group.id, DEMO_ESTABLISHMENT, group.name, group.nameAr, group.level, group.teacherId, group.genderRestriction],
    );
    for (const weekday of group.weekdays) {
      await db.query(
        `insert into group_slots (group_id, weekday, start_time, end_time) values ($1, $2, $3, $4)`,
        [group.id, weekday, group.start, group.end],
      );
    }
  }
  for (const guardian of plan.guardians) {
    await db.query(
      `insert into guardians (id, establishment_id, full_name, full_name_ar, phone, notes)
       values ($1, $2, $3, $4, $5, $6)`,
      [guardian.id, DEMO_ESTABLISHMENT, guardian.fullName, guardian.fullNameAr, guardian.phone, SIMULATION_NOTE],
    );
  }
  for (const learner of plan.learners) {
    await db.query(
      `insert into learners (
         id, establishment_id, kind, guardian_id, full_name, full_name_ar, gender, birth_date, phone,
         starting_level, pace_denominator, enrollment_date, status, billing_mode, monthly_fee_mad,
         guardian_consent, guardian_consent_at, notes
       ) values (
         $1, $2, $3::public.learner_kind, $4, $5, $6, $7::public.gender, $8, $9,
         $10, $11, $12, 'active', 'individual', 0,
         $13, $14, $15
       )`,
      [
        learner.id,
        DEMO_ESTABLISHMENT,
        learner.kind,
        learner.guardianId,
        learner.fullName,
        learner.fullNameAr,
        learner.gender,
        learner.birthDate,
        learner.phone,
        learner.startingLevel,
        learner.pace,
        "2026-09-01",
        learner.kind === "child",
        learner.kind === "child" ? "2026-09-01" : null,
        SIMULATION_NOTE,
      ],
    );
  }
  for (const membership of plan.memberships) {
    await db.query(
      `insert into group_members (id, group_id, learner_id, joined_on, left_on) values ($1, $2, $3, $4, $5)`,
      [membership.id, membership.groupId, membership.learnerId, membership.joinedOn, membership.leftOn],
    );
  }
  for (const session of plan.sessions) {
    await db.query(
      `insert into class_sessions (id, group_id, session_date, teacher_id) values ($1, $2, $3, $4)`,
      [session.id, session.groupId, session.date, session.teacherId],
    );
  }
  for (const mark of plan.attendance) {
    await db.query(
      `insert into attendance_marks (session_id, learner_id, status) values ($1, $2, $3::public.attendance_status)`,
      [mark.sessionId, mark.learnerId, mark.status],
    );
  }
  for (const evaluation of plan.evaluations) {
    await db.query(
      `insert into quran_evaluations (
         id, learner_id, session_id, evaluated_on, kind, portion_mode,
         unit_denominator, unit_start, unit_end, grade_id, comment, teacher_id
       ) values ($1, $2, $3, $4, $5, 'athman', $6, $7, $8, $9, $10, $11)`,
      [
        evaluation.id,
        evaluation.learnerId,
        evaluation.sessionId,
        evaluation.date,
        evaluation.kind,
        evaluation.denominator,
        evaluation.start,
        evaluation.end,
        gradeByValue.get(evaluation.gradeValue),
        evaluation.comment,
        evaluation.teacherId,
      ],
    );
  }
  const tiers = await db.query(`select id, min_hizbs from level_tiers where establishment_id = $1`, [DEMO_ESTABLISHMENT]);
  const tierByMin = new Map(tiers.map((tier) => [Number(tier.min_hizbs), String(tier.id)]));
  for (const exam of plan.exams) {
    const tierId = tierByMin.get(exam.minHizbs);
    if (!tierId) throw new Error("Palier de simulation introuvable pour ce centre.");
    await db.query(
      `insert into quran_evaluations (
         id, learner_id, session_id, evaluated_on, kind, portion_mode,
         grade_id, comment, teacher_id, level_tier_id
       ) values ($1, $2, null, $3, 'exam', null, $4, $5, $6, $7)`,
      [
        exam.id,
        exam.learnerId,
        exam.date,
        gradeByValue.get(exam.gradeValue),
        exam.comment,
        exam.teacherId,
        tierId,
      ],
    );
  }
  await ensurePortalAccounts(db, plan, password);
  await ensureHomeRevisions(db, plan);
}

function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function teacherFor(plan: SimulationPlan, learnerId: string) {
  const membership = plan.memberships.find((item) => item.learnerId === learnerId && item.leftOn == null);
  return plan.groups.find((group) => group.id === membership?.groupId)?.teacherId ?? null;
}

export async function ensureHomeRevisions(db: Queryable, plan: SimulationPlan) {
  const learners = plan.learners.slice(0, 4);
  if (learners.length < 4) throw new Error("révisions maison : apprenants manquants");
  const grades = await db.query(`select id, value from evaluation_grades where establishment_id = $1`, [DEMO_ESTABLISHMENT]);
  const gradeByValue = new Map(grades.map((grade) => [Number(grade.value), String(grade.id)]));
  const known = gradeByValue.get(4);
  const review = gradeByValue.get(1);
  if (!known || !review) throw new Error("barème incomplet pour les révisions maison");
  const tokens = [DEMO_HOME_TOKEN, sha256(learners[1].id), sha256(learners[2].id), sha256(learners[3].id)];
  for (const [index, learner] of learners.entries()) {
    await db.query(
      `insert into home_revision_links (learner_id, establishment_id, token_hash, active)
       values ($1, $2, $3, true)
       on conflict (learner_id) do nothing`,
      [learner.id, DEMO_ESTABLISHMENT, sha256(tokens[index])],
    );
  }
  const rows: { learner: number; date: string; hizb: number; value: number; status: string; batch: number }[] = [
    { learner: 0, date: "2026-10-20", hizb: 1, value: 4, status: "pending", batch: 1 },
    { learner: 0, date: "2026-10-20", hizb: 2, value: 1, status: "pending", batch: 1 },
    { learner: 0, date: "2026-10-18", hizb: 3, value: 4, status: "confirmed", batch: 2 },
    { learner: 1, date: "2026-10-21", hizb: 1, value: 4, status: "pending", batch: 3 },
    { learner: 1, date: "2026-10-21", hizb: 2, value: 1, status: "pending", batch: 3 },
    { learner: 1, date: "2026-10-21", hizb: 3, value: 1, status: "pending", batch: 3 },
    { learner: 2, date: "2026-10-19", hizb: 1, value: 4, status: "confirmed", batch: 4 },
    { learner: 2, date: "2026-10-19", hizb: 2, value: 4, status: "confirmed", batch: 4 },
    { learner: 3, date: "2026-10-17", hizb: 1, value: 1, status: "corrected", batch: 5 },
    { learner: 3, date: "2026-10-22", hizb: 2, value: 4, status: "pending", batch: 6 },
  ];
  const batches = new Set<number>();
  for (const row of rows) {
    if (batches.has(row.batch)) continue;
    batches.add(row.batch);
    await db.query(
      `insert into home_revision_batches (id, learner_id, establishment_id, declared_on)
       values ($1, $2, $3, $4)
       on conflict (id) do nothing`,
      [
        `7100000b-0000-4000-8000-${String(row.batch).padStart(12, "0")}`,
        learners[row.learner].id,
        DEMO_ESTABLISHMENT,
        row.date,
      ],
    );
  }
  for (const [index, row] of rows.entries()) {
    const teacher = row.status === "pending" ? null : teacherFor(plan, learners[row.learner].id);
    await db.query(
      `insert into quran_evaluations (
         id, learner_id, session_id, evaluated_on, kind, portion_mode,
         unit_denominator, unit_start, unit_end, grade_id, teacher_id,
         declared_at_home, home_status
       ) values ($1, $2, null, $3, 'revision', 'athman', 8, $4, $5, $6, $7, true, $8)
       on conflict (id) do nothing`,
      [
        `7100000a-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
        learners[row.learner].id,
        row.date,
        (row.hizb - 1) * 8 + 1,
        row.hizb * 8,
        row.value === 4 ? known : review,
        teacher,
        row.status,
      ],
    );
  }
}

export async function ensurePortalAccounts(db: Queryable, plan: SimulationPlan, password: string) {
  const present = await db.query(`select 1 as ok from auth.users where email = $1 limit 1`, [PORTAL_LOGINS[0].email]);
  if (present.length > 0) return;
  const children = plan.learners.filter((learner) => learner.kind === "child");
  const adults = plan.learners.filter((learner) => learner.kind === "adult");
  if (children.length < 4 || adults.length < 2) throw new Error("portail simulation incomplet");
  const shared = children[0].guardianId;
  const second = children[1];
  const third = children[2];
  const fourth = children[3];
  if (!shared || !second.guardianId || !third.guardianId || !fourth.guardianId) throw new Error("tuteur manquant");
  const moved = await db.query(`update learners set guardian_id = $1 where id = $2 returning id`, [shared, second.id]);
  if (!moved.length) throw new Error("enfant de simulation introuvable");
  const passwordHash = hashPassword(password);
  const parents = [
    { login: PORTAL_LOGINS[0], guardianId: shared },
    { login: PORTAL_LOGINS[1], guardianId: third.guardianId },
    { login: PORTAL_LOGINS[2], guardianId: fourth.guardianId },
  ];
  for (const parent of parents) {
    const guardian = plan.guardians.find((item) => item.id === parent.guardianId);
    if (!guardian) throw new Error("tuteur manquant");
    await db.query(
      `insert into auth.users (id, email, encrypted_password, email_confirmed_at) values ($1, $2, $3, now())`,
      [parent.login.id, parent.login.email, passwordHash],
    );
    await db.query(
      `insert into profiles (id, establishment_id, role, full_name, full_name_ar, phone)
       values ($1, $2, 'guardian', $3, $4, $5)`,
      [parent.login.id, DEMO_ESTABLISHMENT, guardian.fullName, guardian.fullNameAr, guardian.phone],
    );
    const linked = await db.query(
      `update guardians set profile_id = $1, email = $2 where id = $3 returning id`,
      [parent.login.id, parent.login.email, guardian.id],
    );
    if (!linked.length) throw new Error("tuteur de simulation introuvable");
  }
  for (const [index, learner] of adults.slice(0, 2).entries()) {
    const login = PORTAL_LOGINS[3 + index];
    await db.query(
      `insert into auth.users (id, email, encrypted_password, email_confirmed_at) values ($1, $2, $3, now())`,
      [login.id, login.email, passwordHash],
    );
    await db.query(
      `insert into profiles (id, establishment_id, role, full_name, full_name_ar, phone)
       values ($1, $2, 'learner', $3, $4, $5)`,
      [login.id, DEMO_ESTABLISHMENT, learner.fullName, learner.fullNameAr, learner.phone],
    );
    const linked = await db.query(
      `update learners set profile_id = $1 where id = $2 and kind = 'adult' returning id`,
      [login.id, learner.id],
    );
    if (!linked.length) throw new Error("adulte de simulation introuvable");
  }
}

export function reportText(summary: SimulationSummary, seeded: boolean): string {
  const head = seeded
    ? "Simulation enregistrée."
    : "Simulation déjà en place. Les séances ne sont pas dupliquées. Les comptes portail manquants sont ajoutés. Les liens de révision manquants aussi.";
  const portals =
    "Portails : sim.parent1@demo.local (deux enfants), sim.parent2@demo.local, sim.parent3@demo.local, sim.adult1@demo.local, sim.adult2@demo.local.";
  const home = `Révisions à la maison : lien de démonstration /r/${DEMO_HOME_TOKEN} (premier apprenant, Adam).`;
  return `${head}\n${formatSummary(summary)}\n${portals}\n${home}`;
}
