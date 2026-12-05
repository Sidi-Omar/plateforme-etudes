import { type AttendanceStatus } from "@/lib/core/attendance";
import { asDate, asNumber, asText } from "@/lib/db/map";
import { portionHizbs, type Pace, type Portion } from "@/modules/quran/evaluation";
import { acquiredHizbCount } from "@/modules/quran/board";
import { priorCovering, parseAcquiredDirection, parseAcquiredHizbs } from "@/modules/quran/prior";
import type { Mushaf } from "@/modules/quran/progress";
import type { Guardian, Learner, MemoRow } from "@/lib/types";
import { mushafOf, read } from "./context";
import { homeLines } from "./home-revisions";
import { portionOf } from "./sessions";
import { EVAL_SQL, LEARNER_SQL, attachGroups, attachLevels, factOf, learnerOf } from "./shared";

export async function listLearners(): Promise<Learner[]> {
  return read(async (db) => {
    const rows = await db.query(`${LEARNER_SQL} order by l.full_name_ar`);
    return attachLevels(db, await attachGroups(db, rows.map(learnerOf)));
  });
}

export async function learnerColumnFacts(ids: string[]) {
  if (ids.length === 0) return new Map<string, { absences: number; last: string; teacher: string; teacherAr: string }>();
  return read(async (db) => {
    const rows = await db.query(
      `select l.id,
              (select count(*) from attendance_marks a where a.learner_id = l.id and a.status = 'absent') as absences,
              (select max(e.evaluated_on) from quran_evaluations e
                where e.learner_id = l.id and e.cancelled_at is null and e.kind <> 'exam' and e.declared_at_home = false) as last_on,
              (select p.full_name from group_members gm
                join groups g on g.id = gm.group_id
                left join profiles p on p.id = g.teacher_id
                where gm.learner_id = l.id and gm.left_on is null
                order by gm.joined_on desc limit 1) as teacher_name,
              (select p.full_name_ar from group_members gm
                join groups g on g.id = gm.group_id
                left join profiles p on p.id = g.teacher_id
                where gm.learner_id = l.id and gm.left_on is null
                order by gm.joined_on desc limit 1) as teacher_name_ar
       from learners l
       where l.id = any($1::uuid[])`,
      [ids],
    );
    return new Map(
      rows.map((row) => [
        String(row.id),
        {
          absences: asNumber(row.absences),
          last: asDate(row.last_on) ?? "",
          teacher: asText(row.teacher_name) ?? "",
          teacherAr: asText(row.teacher_name_ar) ?? "",
        },
      ]),
    );
  });
}

/** 1.2.4a: acquired hizbs out of 60 per learner (same rule as the 60-hizb map of the learner card). */
export async function learnerProgress(learners: { id: string; establishmentId: string; paceDenominator: Pace }[]) {
  const result = new Map<string, number>();
  if (learners.length === 0) return result;
  return read(async (db) => {
    const rows = await db.query(
      `select e.learner_id, e.portion_mode, e.unit_denominator, e.unit_start, e.unit_end, e.unit_parts,
              e.surah_start, e.ayah_start, e.surah_end, e.ayah_end
       from quran_evaluations e
       join evaluation_grades g on g.id = e.grade_id
       where e.learner_id = any($1::uuid[]) and e.declared_at_home = false and e.kind = 'new'
         and e.cancelled_at is null and g.validates and e.portion_mode in ('athman', 'verse')`,
      [learners.map((learner) => learner.id)],
    );
    const byLearner = new Map<string, { kind: string; validates: boolean; portion: Portion }[]>();
    for (const row of rows) {
      const id = String(row.learner_id);
      const list = byLearner.get(id) ?? [];
      list.push({ kind: "new", validates: true, portion: portionOf(row) });
      byLearner.set(id, list);
    }
    const declaredRows = await db.query(
      `select id, acquired_hizbs, acquired_direction from learners where id = any($1::uuid[])`,
      [learners.map((learner) => learner.id)],
    );
    const declared = new Map(
      declaredRows.map((row) => [
        String(row.id),
        {
          count: parseAcquiredHizbs(row.acquired_hizbs),
          direction: parseAcquiredDirection(row.acquired_direction),
        },
      ]),
    );
    const mushafs = new Map<string, Mushaf | undefined>();
    for (const learner of learners) {
      if (!learner.establishmentId || mushafs.has(learner.establishmentId)) continue;
      mushafs.set(learner.establishmentId, await mushafOf(db, learner.establishmentId));
    }
    for (const learner of learners) {
      const prior = declared.get(learner.id);
      const history = [...priorCovering(prior?.count ?? null, prior?.direction ?? "desc"), ...(byLearner.get(learner.id) ?? [])];
      // 1.5.4: same count as the level (acquiredHizbCount), so « Avancement » and « Niveau » always agree.
      result.set(learner.id, history.length ? acquiredHizbCount(history, mushafs.get(learner.establishmentId)) : 0);
    }
    return result;
  });
}

export async function getLearner(id: string): Promise<Learner | null> {
  return read(async (db) => {
    const rows = await db.query(`${LEARNER_SQL} where l.id = $1`, [id]);
    if (!rows[0]) return null;
    const [learner] = await attachLevels(db, await attachGroups(db, [learnerOf(rows[0])]));
    return learner;
  });
}

export async function listGuardians(): Promise<Guardian[]> {
  return read(async (db) => {
    const rows = await db.query(
      `select g.id, g.full_name, g.full_name_ar, g.phone, g.email, g.monthly_fee_mad, g.active, g.profile_id,
              (select count(*) from learners l where l.guardian_id = g.id) as children,
              (select count(*) from payments p where p.guardian_id = g.id) as payments
       from guardians g
       order by g.active desc, g.full_name_ar`,
    );
    return rows.map((row) => ({
      id: String(row.id),
      fullName: String(row.full_name ?? ""),
      fullNameAr: asText(row.full_name_ar),
      phone: String(row.phone),
      email: asText(row.email),
      monthlyFeeMad: row.monthly_fee_mad == null ? null : asNumber(row.monthly_fee_mad),
      active: row.active !== false,
      children: asNumber(row.children),
      payments: asNumber(row.payments),
      profileId: asText(row.profile_id),
    }));
  });
}

function memoOf(row: Record<string, unknown>): MemoRow {
  return {
    id: String(row.id),
    learnerId: String(row.learner_id),
    loggedOn: asDate(row.logged_on) ?? "",
    kind: String(row.kind) as MemoRow["kind"],
    unit: String(row.unit) as MemoRow["unit"],
    surahStart: row.surah_start == null ? null : asNumber(row.surah_start),
    ayahStart: row.ayah_start == null ? null : asNumber(row.ayah_start),
    surahEnd: row.surah_end == null ? null : asNumber(row.surah_end),
    ayahEnd: row.ayah_end == null ? null : asNumber(row.ayah_end),
    hizbNumber: row.hizb_number == null ? null : asNumber(row.hizb_number),
    thumnStart: row.thumn_start == null ? null : asNumber(row.thumn_start),
    thumnEnd: row.thumn_end == null ? null : asNumber(row.thumn_end),
    appreciation: asText(row.appreciation) as MemoRow["appreciation"],
    notes: asText(row.notes),
    learnerName: String(row.learner_name ?? ""),
    learnerNameAr: String(row.learner_name_ar ?? ""),
  };
}

export async function learnerMemos(learnerId: string): Promise<MemoRow[]> {
  return read(async (db) => {
    const rows = await db.query(
      `select m.*, l.full_name as learner_name, l.full_name_ar as learner_name_ar
       from quran_memorization_logs m
       join learners l on l.id = m.learner_id
       where m.learner_id = $1
       order by m.logged_on desc, m.created_at desc
       limit 30`,
      [learnerId],
    );
    return rows.map(memoOf);
  });
}

export async function learnerAttendance(learnerId: string) {
  return read(async (db) => {
    const rows = await db.query(
      `select s.session_date, am.status, n.name, n.name_ar
       from attendance_marks am
       join class_sessions s on s.id = am.session_id
       join lateral private.group_label(s.group_id) n on true
       where am.learner_id = $1
       order by s.session_date desc
       limit 12`,
      [learnerId],
    );
    return rows.map((row) => ({
      date: asDate(row.session_date) ?? "",
      status: String(row.status) as AttendanceStatus,
      groupName: String(row.name ?? ""),
      groupNameAr: asText(row.name_ar),
    }));
  });
}

export async function learnerRecitations(learnerId: string) {
  return read(async (db) => {
    const rows = await db.query(
      `select e.id, e.evaluated_on, e.kind, e.portion_mode, e.unit_denominator, e.unit_start, e.unit_end, e.unit_parts,
              e.surah_start, e.ayah_start, e.surah_end, e.ayah_end,
              e.cancelled_at, e.cancel_reason, g.label_fr, g.label_ar, g.validates, g.value as grade_value
       from quran_evaluations e
       join evaluation_grades g on g.id = e.grade_id
       where e.learner_id = $1 and e.declared_at_home = false and e.kind in ('new', 'revision')
       order by e.evaluated_on desc, e.created_at desc`,
      [learnerId],
    );
    return rows.map((row) => {
      const portion = portionOf(row);
      return {
        id: String(row.id),
        on: asDate(row.evaluated_on) ?? "",
        kind: String(row.kind),
        cancelled: row.cancelled_at != null,
        cancelReason: asText(row.cancel_reason),
        labelFr: String(row.label_fr),
        labelAr: String(row.label_ar),
        validates: Boolean(row.validates),
        gradeValue: asNumber(row.grade_value),
        hizbs: portion.mode === "athman" ? portionHizbs(portion) : [],
        portion,
      };
    });
  });
}

export async function learnerCovering(learnerId: string) {
  const rows = await learnerRecitations(learnerId);
  const recited = rows
    .filter((row) => !row.cancelled && row.kind === "new" && row.validates && (row.portion.mode === "athman" || row.portion.mode === "verse"))
    .map((row) => ({ kind: "new", validates: true, portion: row.portion }));
  const declared = await read(async (db) => {
    const found = await db.query(`select acquired_hizbs, acquired_direction from learners where id = $1`, [learnerId]);
    return found[0] ?? {};
  });
  return [
    ...priorCovering(parseAcquiredHizbs(declared.acquired_hizbs), parseAcquiredDirection(declared.acquired_direction)),
    ...recited,
  ];
}

export async function learnerRecords(learnerId: string) {
  return read(async (db) => {
    const rows = await db.query(
      `select id, evaluated_on, kind::text as kind, cancelled_at, cancel_reason
       from quran_evaluations
       where learner_id = $1 and declared_at_home = false and kind <> 'exam'
       order by evaluated_on desc
       limit 8`,
      [learnerId],
    );
    return rows.map((row) => ({
      id: String(row.id),
      on: asDate(row.evaluated_on) ?? "",
      kind: String(row.kind),
      cancelled: row.cancelled_at != null,
      cancelReason: asText(row.cancel_reason),
    }));
  });
}

export async function learnerExams(learnerId: string) {
  return read(async (db) => {
    const rows = await db.query(
      `select e.id, e.evaluated_on, e.comment, e.grade_id, e.level_tier_id, e.cancelled_at, e.cancel_reason,
              g.value, g.label_fr, g.label_ar,
              t.label_fr as tier_fr, t.label_ar as tier_ar,
              coalesce(s.pass_min_value, 4) as pass_min
       from quran_evaluations e
       join evaluation_grades g on g.id = e.grade_id
       left join level_tiers t on t.id = e.level_tier_id
       left join level_settings s on s.establishment_id = e.establishment_id
       where e.learner_id = $1 and e.kind = 'exam'
       order by e.evaluated_on desc, e.created_at desc`,
      [learnerId],
    );
    return rows.map((row) => ({
      id: String(row.id),
      on: asDate(row.evaluated_on) ?? "",
      comment: asText(row.comment),
      value: asNumber(row.value),
      labelFr: String(row.label_fr),
      labelAr: String(row.label_ar),
      tierFr: String(row.tier_fr ?? ""),
      tierAr: String(row.tier_ar ?? ""),
      tierId: asText(row.level_tier_id),
      gradeId: String(row.grade_id),
      passed: row.cancelled_at == null && asNumber(row.value) >= asNumber(row.pass_min),
      cancelled: row.cancelled_at != null,
      cancelReason: asText(row.cancel_reason),
    }));
  });
}

export async function learnerReport(learnerId: string, from: string, to: string) {
  return read(async (db) => {
    const sessions = await db.query<{ session_date: string }>(
      `select s.session_date
       from class_sessions s
       join group_members gm on gm.group_id = s.group_id and gm.learner_id = $1
       where s.session_date between $2::date and $3::date
         and gm.joined_on <= s.session_date
         and (gm.left_on is null or gm.left_on > s.session_date)`,
      [learnerId, from, to],
    );
    const attendance = await db.query<{ status: string }>(
      `select am.status
       from attendance_marks am
       join class_sessions s on s.id = am.session_id
       where am.learner_id = $1
         and s.session_date between $2::date and $3::date`,
      [learnerId, from, to],
    );
    const evaluations = await db.query(`${EVAL_SQL} where e.learner_id = $1 and e.evaluated_on <= $2::date order by e.evaluated_on`, [
      learnerId,
      to,
    ]);
    const attended = attendance.filter((row) => row.status === "present" || row.status === "late").length;
    return {
      sessionsHeld: sessions.length,
      attended,
      facts: evaluations.filter((row) => String(row.kind) !== "exam" && row.declared_at_home !== true && row.cancelled_at == null).map(factOf),
      home: homeLines(evaluations),
    };
  });
}

export async function learnerDeletable(learnerId: string) {
  return read(async (db) => {
    const rows = await db.query<{ blocked: boolean }>(
      `select (
         exists (select 1 from quran_evaluations e where e.learner_id = $1)
         or exists (select 1 from attendance_marks a where a.learner_id = $1)
         or exists (select 1 from payments p where p.learner_id = $1)
         or exists (select 1 from payment_allocations a where a.learner_id = $1)
         or exists (select 1 from quran_memorization_logs m where m.learner_id = $1)
       ) as blocked`,
      [learnerId],
    );
    return !rows[0]?.blocked;
  });
}
