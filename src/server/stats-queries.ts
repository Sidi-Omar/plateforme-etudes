import {
  coveredHizbCount,
  dayPresenceBars,
  lastSevenDates,
  periodRange,
  presenceForLearner,
  type GradeStep,
  type StatsPeriod,
} from "@/lib/core/stats";
import { SESSION_HELD_SQL, SESSION_MEMBERS_FROM, SESSION_PRESENT_COUNT_SQL, type PresenceFact } from "@/lib/core/presence";
import type { Db } from "@/lib/db/client";
import { withUser } from "@/lib/db/client";
import { asDate, asNumber, asText } from "@/lib/db/map";
import { parsePace } from "@/modules/quran/evaluation";
import { hizbBoard } from "@/modules/quran/board";
import { applyRevisionAlert, lastActivityByHizb, parseAcquiredDirection, parseAcquiredHizbs, priorCovering } from "@/modules/quran/prior";
import { revisionDelayDays } from "@/server/center-config";
import { canManage, listGrades, listTeachers, loadMushaf, portionOf, requireProfile } from "@/server/queries";

async function read<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const ctx = await requireProfile();
  return withUser(ctx.session.userId, fn);
}

function factOf(row: Record<string, unknown>): PresenceFact {
  const status = asText(row.status);
  return {
    learnerId: String(row.learner_id),
    date: asDate(row.session_date) ?? "",
    sessionId: String(row.session_id),
    held: row.cancelled !== true && row.held === true,
    absent: status === "absent",
    excused: status === "excused",
  };
}

const FACTS_SQL = `
  select s.id as session_id, s.session_date, gm.learner_id, am.status,
         (s.cancelled_at is not null) as cancelled,
         (${SESSION_HELD_SQL}) as held,
         g.id as group_id, g.teacher_id
  from class_sessions s
  join groups g on g.id = s.group_id
  join group_members gm
    on gm.group_id = s.group_id
   and gm.joined_on <= s.session_date
   and (gm.left_on is null or gm.left_on > s.session_date)
  left join attendance_marks am
    on am.session_id = s.id and am.learner_id = gm.learner_id
  where s.session_date between $1::date and $2::date
    and ($3::uuid is null or gm.learner_id = $3)
    and ($4::uuid is null or g.teacher_id = $4)
`;

export async function learnerPresenceFacts(learnerId: string, from: string, to: string): Promise<PresenceFact[]> {
  return read(async (db) => {
    const rows = await db.query(FACTS_SQL, [from, to, learnerId, null]);
    return rows.map(factOf);
  });
}

export type CircleStudentRow = {
  id: string;
  fullName: string;
  fullNameAr: string | null;
  groupId: string;
  groupName: string;
  groupNameAr: string | null;
  covered: number;
  presencePresent: number;
  presenceTotal: number;
  presencePercent: number | null;
  recitations: number;
  appreciationLabelFr: string | null;
  appreciationLabelAr: string | null;
  dueCount: number;
};

export type CircleStats = {
  period: StatsPeriod;
  from: string;
  to: string;
  today: string;
  teacherId: string | null;
  teachers: { id: string; fullName: string; fullNameAr: string | null }[];
  totals: { circles: number; students: number; sessions: number; presences: number; expected: number; recitations: number };
  weekBars: ReturnType<typeof dayPresenceBars>;
  circles: {
    id: string;
    name: string;
    nameAr: string | null;
    teacherId: string | null;
    students: number;
    sessions: number;
    present: number;
    expected: number;
    recitations: number;
  }[];
  teachersSummary: { id: string; fullName: string; fullNameAr: string | null; circles: number; sessions: number; presences: number; recitations: number }[];
  students: CircleStudentRow[];
};

export async function loadCircleStats(opts: { period: StatsPeriod; teacherId?: string | null }): Promise<CircleStats> {
  const ctx = await requireProfile();
  const today = ctx.today.iso;
  const { from, to } = periodRange(today, opts.period);
  const weekFrom = lastSevenDates(today)[0];
  const rangeFrom = from < weekFrom ? from : weekFrom;
  const teacherFilter = ctx.profile.role === "teacher" ? ctx.profile.id : opts.teacherId || null;

  return read(async (db) => {
    const groups = await db.query(
      `select g.id, g.name, g.name_ar, g.teacher_id,
              (select count(*) from group_members gm
                where gm.group_id = g.id and gm.left_on is null) as students
       from groups g
       where g.active
         and ($1::uuid is null or g.teacher_id = $1)
       order by g.name_ar nulls last, g.name`,
      [teacherFilter],
    );
    const groupIds = groups.map((row) => String(row.id));
    const teachers = canManage(ctx.profile.role) ? await listTeachers() : [];
    const teacherList = teachers
      .filter((teacher) => teacher.active)
      .map((teacher) => ({ id: teacher.id, fullName: teacher.fullName, fullNameAr: teacher.fullNameAr }));

    const empty: CircleStats = {
      period: opts.period,
      from,
      to,
      today,
      teacherId: teacherFilter,
      teachers: teacherList,
      totals: { circles: 0, students: 0, sessions: 0, presences: 0, expected: 0, recitations: 0 },
      weekBars: dayPresenceBars(lastSevenDates(today), []),
      circles: [],
      teachersSummary: [],
      students: [],
    };
    if (groupIds.length === 0) return empty;

    const sessionRows = await db.query(
      `select s.id, s.group_id, s.session_date, g.teacher_id,
              (s.cancelled_at is not null) as cancelled,
              (${SESSION_HELD_SQL}) as held,
              (${SESSION_PRESENT_COUNT_SQL}) as present,
              (select count(*) from ${SESSION_MEMBERS_FROM}) as expected
       from class_sessions s
       join groups g on g.id = s.group_id
       where s.session_date between $1::date and $2::date
         and g.id = any($3::uuid[])
       order by s.session_date`,
      [rangeFrom, today, groupIds],
    );

    const recitationRows = await db.query(
      `select e.learner_id, e.evaluated_on, g.id as group_id, g.teacher_id, ev.value as grade_value,
              ev.label_fr, ev.label_ar
       from quran_evaluations e
       join evaluation_grades ev on ev.id = e.grade_id
       join group_members gm on gm.learner_id = e.learner_id
         and gm.joined_on <= e.evaluated_on
         and (gm.left_on is null or gm.left_on > e.evaluated_on)
       join groups g on g.id = gm.group_id
       where e.declared_at_home = false
         and e.cancelled_at is null
         and e.kind in ('new', 'revision')
         and e.evaluated_on between $1::date and $2::date
         and g.id = any($3::uuid[])`,
      [from, to, groupIds],
    );

    const memberRows = await db.query(
      `select l.id, l.full_name, l.full_name_ar, l.pace_denominator, l.acquired_hizbs, l.acquired_direction,
              l.establishment_id, gm.group_id, gr.name as group_name, gr.name_ar as group_name_ar, gr.teacher_id
       from group_members gm
       join learners l on l.id = gm.learner_id
       join groups gr on gr.id = gm.group_id
       where gm.left_on is null
         and gm.group_id = any($1::uuid[])
         and l.status = 'active'
       order by l.full_name_ar nulls last, l.full_name`,
      [groupIds],
    );

    const factsRows = await db.query(FACTS_SQL, [rangeFrom, today, null, teacherFilter]);
    const allFacts = factsRows.map(factOf);
    const periodFacts = allFacts.filter((fact) => fact.date >= from && fact.date <= to);
    const weekFacts = allFacts.filter((fact) => fact.date >= weekFrom);
    const weekBars = dayPresenceBars(lastSevenDates(today), weekFacts);

    const heldSessions = sessionRows.filter((row) => {
      const date = asDate(row.session_date) ?? "";
      return row.cancelled !== true && row.held === true && date >= from && date <= to;
    });
    const totals = {
      circles: groups.length,
      students: memberRows.length,
      sessions: heldSessions.length,
      presences: heldSessions.reduce((sum, row) => sum + asNumber(row.present), 0),
      expected: heldSessions.reduce((sum, row) => sum + asNumber(row.expected), 0),
      recitations: recitationRows.length,
    };

    const recitationByGroup = new Map<string, number>();
    const recitationByTeacher = new Map<string, number>();
    const recitationByLearner = new Map<string, { count: number; values: number[]; labelFr: string; labelAr: string }>();
    for (const row of recitationRows) {
      const groupId = String(row.group_id);
      const teacherId = asText(row.teacher_id) ?? "";
      const learnerId = String(row.learner_id);
      recitationByGroup.set(groupId, (recitationByGroup.get(groupId) ?? 0) + 1);
      if (teacherId) recitationByTeacher.set(teacherId, (recitationByTeacher.get(teacherId) ?? 0) + 1);
      const pack = recitationByLearner.get(learnerId) ?? { count: 0, values: [], labelFr: "", labelAr: "" };
      pack.count += 1;
      pack.values.push(asNumber(row.grade_value));
      pack.labelFr = String(row.label_fr ?? pack.labelFr);
      pack.labelAr = String(row.label_ar ?? pack.labelAr);
      recitationByLearner.set(learnerId, pack);
    }

    const sessionByGroup = new Map<string, { sessions: number; present: number; expected: number }>();
    const sessionByTeacher = new Map<string, { sessions: number; present: number }>();
    for (const row of heldSessions) {
      const groupId = String(row.group_id);
      const teacherId = asText(row.teacher_id) ?? "";
      const current = sessionByGroup.get(groupId) ?? { sessions: 0, present: 0, expected: 0 };
      current.sessions += 1;
      current.present += asNumber(row.present);
      current.expected += asNumber(row.expected);
      sessionByGroup.set(groupId, current);
      if (teacherId) {
        const teacher = sessionByTeacher.get(teacherId) ?? { sessions: 0, present: 0 };
        teacher.sessions += 1;
        teacher.present += asNumber(row.present);
        sessionByTeacher.set(teacherId, teacher);
      }
    }

    const circles = groups.map((row) => {
      const stats = sessionByGroup.get(String(row.id)) ?? { sessions: 0, present: 0, expected: 0 };
      return {
        id: String(row.id),
        name: String(row.name ?? ""),
        nameAr: asText(row.name_ar),
        teacherId: asText(row.teacher_id),
        students: asNumber(row.students),
        sessions: stats.sessions,
        present: stats.present,
        expected: stats.expected,
        recitations: recitationByGroup.get(String(row.id)) ?? 0,
      };
    });

    const teachersSummary = teacherList
      .map((teacher) => {
        const owned = groups.filter((group) => asText(group.teacher_id) === teacher.id);
        const sess = sessionByTeacher.get(teacher.id) ?? { sessions: 0, present: 0 };
        return {
          id: teacher.id,
          fullName: teacher.fullName,
          fullNameAr: teacher.fullNameAr,
          circles: owned.length,
          sessions: sess.sessions,
          presences: sess.present,
          recitations: recitationByTeacher.get(teacher.id) ?? 0,
        };
      })
      .filter((row) => row.circles > 0 || row.sessions > 0 || row.recitations > 0);

    const gradesRaw = memberRows[0] ? await listGrades(String(memberRows[0].establishment_id)) : [];
    const grades: GradeStep[] = gradesRaw.filter((grade) => grade.active).map((grade) => ({
      value: grade.value,
      labelFr: grade.labelFr,
      labelAr: grade.labelAr,
    }));
    const establishmentId = memberRows[0] ? String(memberRows[0].establishment_id) : "";
    const delay = establishmentId ? await revisionDelayDays(establishmentId) : 30;
    const mushaf = establishmentId ? await loadMushaf(establishmentId) : null;

    const historyRows = memberRows.length
      ? await db.query(
          `select e.learner_id, e.evaluated_on, e.kind, e.portion_mode, e.unit_denominator, e.unit_start, e.unit_end,
                  e.unit_parts, e.surah_start, e.ayah_start, e.surah_end, e.ayah_end, ev.validates
           from quran_evaluations e
           join evaluation_grades ev on ev.id = e.grade_id
           where e.declared_at_home = false and e.cancelled_at is null and e.kind in ('new', 'revision')
             and e.learner_id = any($1::uuid[])
           order by e.evaluated_on`,
          [memberRows.map((row) => String(row.id))],
        )
      : [];

    const historyByLearner = new Map<string, { on: string; kind: string; validates: boolean; portion: ReturnType<typeof portionOf> }[]>();
    for (const row of historyRows) {
      const id = String(row.learner_id);
      const list = historyByLearner.get(id) ?? [];
      list.push({
        on: asDate(row.evaluated_on) ?? "",
        kind: String(row.kind),
        validates: Boolean(row.validates),
        portion: portionOf(row),
      });
      historyByLearner.set(id, list);
    }

    const students: CircleStudentRow[] = memberRows.map((row) => {
      const id = String(row.id);
      const history = historyByLearner.get(id) ?? [];
      const covering = [
        ...priorCovering(parseAcquiredHizbs(row.acquired_hizbs), parseAcquiredDirection(row.acquired_direction)),
        ...history.filter((item) => item.kind === "new" && item.validates).map((item) => ({ kind: "new" as const, validates: true, portion: item.portion })),
      ];
      const board = applyRevisionAlert(hizbBoard(covering, parsePace(row.pace_denominator), mushaf ?? undefined), lastActivityByHizb(history), today, delay, history, mushaf ?? undefined);
      const presence = presenceForLearner(periodFacts, id);
      const rec = recitationByLearner.get(id) ?? { count: 0, values: [], labelFr: "", labelAr: "" };
      const avg = rec.values.length ? rec.values.reduce((sum, value) => sum + value, 0) / rec.values.length : null;
      const nearest = avg == null || !grades.length
        ? null
        : [...grades].sort((a, b) => Math.abs(a.value - avg) - Math.abs(b.value - avg))[0] ?? null;
      return {
        id,
        fullName: String(row.full_name ?? ""),
        fullNameAr: asText(row.full_name_ar),
        groupId: String(row.group_id),
        groupName: String(row.group_name ?? ""),
        groupNameAr: asText(row.group_name_ar),
        covered: coveredHizbCount(board),
        presencePresent: presence.present,
        presenceTotal: presence.total,
        presencePercent: presence.percent,
        recitations: rec.count,
        appreciationLabelFr: nearest?.labelFr ?? null,
        appreciationLabelAr: nearest?.labelAr ?? null,
        dueCount: board.filter((cell) => cell.tone === "due").length,
      };
    });

    return {
      period: opts.period,
      from,
      to,
      today,
      teacherId: teacherFilter,
      teachers: teacherList,
      totals,
      weekBars,
      circles,
      teachersSummary,
      students,
    };
  });
}
