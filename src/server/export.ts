import "server-only";

import { withUser } from "@/lib/db/client";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function exportCenter(userId: string, establishmentId: string) {
  if (!UUID.test(establishmentId)) throw new Error("forbidden");
  return withUser(userId, async (db) => {
    const centers = await db.query(`select id, name, name_ar, city, phone, email, timezone, currency, riwayah, active from establishments where id = $1`, [
      establishmentId,
    ]);
    if (!centers[0]) throw new Error("forbidden");
    const learners = await db.query(
      `select id, full_name, full_name_ar, kind, gender, birth_date, phone, status, enrollment_date, left_on, guardian_id, notes
       from learners where establishment_id = $1 order by full_name`,
      [establishmentId],
    );
    const guardians = await db.query(
      `select id, full_name, full_name_ar, phone, email, notes from guardians where establishment_id = $1 order by full_name`,
      [establishmentId],
    );
    const groups = await db.query(
      `select id, name, name_ar, gender_restriction, active, teacher_id from groups where establishment_id = $1 order by name`,
      [establishmentId],
    );
    const members = await db.query(
      `select m.group_id, m.learner_id, m.joined_on, m.left_on
       from group_members m
       join groups g on g.id = m.group_id
       where g.establishment_id = $1`,
      [establishmentId],
    );
    const sessions = await db.query(
      `select s.id, s.group_id, s.session_date, s.teacher_id, s.cancelled_at
       from class_sessions s
       join groups g on g.id = s.group_id
       where g.establishment_id = $1
       order by s.session_date`,
      [establishmentId],
    );
    const attendance = await db.query(
      `select a.session_id, a.learner_id, a.status
       from attendance_marks a
       join class_sessions s on s.id = a.session_id
       join groups g on g.id = s.group_id
       where g.establishment_id = $1`,
      [establishmentId],
    );
    const evaluations = await db.query(
      `select e.id, e.learner_id, e.evaluated_on, e.kind, e.portion_mode, e.unit_start, e.unit_end, e.declared_at_home, e.home_status, e.cancelled_at
       from quran_evaluations e
       join learners l on l.id = e.learner_id
       where l.establishment_id = $1
       order by e.evaluated_on`,
      [establishmentId],
    );
    const payments = await db.query(
      `select id, receipt_number, amount_mad, method, paid_on, payer_name, guardian_id, learner_id, notes, cancelled_at
       from payments where establishment_id = $1 order by paid_on`,
      [establishmentId],
    );
    const allocations = await db.query(
      `select payment_id, learner_id, guardian_id, period_year, period_month, amount_mad
       from payment_allocations where establishment_id = $1`,
      [establishmentId],
    );
    const staff = await db.query(
      `select id, role, full_name, full_name_ar, active from profiles where establishment_id = $1 order by full_name`,
      [establishmentId],
    );
    const links = await db.query(
      `select learner_id, active, consent_at, created_at
       from home_revision_links where establishment_id = $1`,
      [establishmentId],
    );
    return {
      exportedAt: new Date().toISOString(),
      center: centers[0],
      learners,
      guardians,
      groups,
      members,
      sessions,
      attendance,
      evaluations,
      payments,
      allocations,
      staff,
      homeLinks: links,
    };
  });
}
