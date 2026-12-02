import type { Db } from "@/lib/db/client";
import { asDate, asNumber, asText, asTime } from "@/lib/db/map";
import { monthBounds } from "@/lib/month";
import { presenceLines, sessionAbsences, sortByPresence, type PresenceFact } from "@/lib/core/presence";
import type { GroupSummary } from "@/lib/types";
import { read } from "./context";
import { homeLines } from "./home-revisions";
import { EVAL_SQL, factOf } from "./shared";

export async function listGroups(): Promise<GroupSummary[]> {
  return read(async (db) => {
    const groups = await db.query(
      `select g.id, g.name, g.name_ar, g.level, g.teacher_id, g.gender_restriction, g.active,
              p.full_name as teacher_name, p.full_name_ar as teacher_name_ar,
              (select count(*) from group_members gm where gm.group_id = g.id and gm.left_on is null) as member_count
       from groups g
       left join profiles p on p.id = g.teacher_id
       order by g.active desc, g.name_ar`,
    );
    const slots = await db.query(
      `select group_id, weekday, start_time, end_time from group_slots order by weekday, start_time`,
    );
    return groups.map((row) => ({
      id: String(row.id),
      name: String(row.name ?? ""),
      nameAr: asText(row.name_ar),
      level: asText(row.level),
      teacherId: asText(row.teacher_id),
      teacherName: asText(row.teacher_name),
      teacherNameAr: asText(row.teacher_name_ar),
      genderRestriction: String(row.gender_restriction) as GroupSummary["genderRestriction"],
      active: Boolean(row.active),
      memberCount: asNumber(row.member_count),
      slots: slots
        .filter((slot) => String(slot.group_id) === String(row.id))
        .map((slot) => ({
          weekday: asNumber(slot.weekday),
          start: asTime(slot.start_time),
          end: asTime(slot.end_time),
        })),
    }));
  });
}

export async function circleMemberStats(ids: string[]) {
  if (ids.length === 0) return new Map<string, { last: string; rate: number | null }>();
  return read(async (db) => {
    const rows = await db.query(
      `select l.id,
              (select max(e.evaluated_on) from quran_evaluations e
                where e.learner_id = l.id and e.cancelled_at is null and e.kind <> 'exam' and e.declared_at_home = false) as last_on,
              (select count(*) from attendance_marks a where a.learner_id = l.id and a.status in ('present', 'late')) as present_marks,
              (select count(*) from attendance_marks a where a.learner_id = l.id and a.status <> 'excused') as counted_marks
       from learners l
       where l.id = any($1::uuid[])`,
      [ids],
    );
    return new Map(
      rows.map((row) => {
        const counted = asNumber(row.counted_marks);
        const present = asNumber(row.present_marks);
        return [
          String(row.id),
          {
            last: asDate(row.last_on) ?? "",
            rate: counted > 0 ? present / counted : null,
          },
        ] as const;
      }),
    );
  });
}

export async function getGroup(id: string): Promise<GroupSummary | null> {
  const groups = await listGroups();
  return groups.find((group) => group.id === id) ?? null;
}

export async function groupEstablishmentId(id: string): Promise<string | null> {
  return read(async (db) => {
    const rows = await db.query(`select establishment_id from groups where id = $1`, [id]);
    return rows[0] ? String(rows[0].establishment_id) : null;
  });
}

/** Planned meetings of a circle: null perWeek means every working day. */
export async function circlePlans(ids: string[]): Promise<Map<string, { perWeek: number | null; restWeekdays: number[] }>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  return read(async (db) => {
    const rows = await db.query(
      `select g.id::text as id, f.per_week, coalesce(c.rest_weekdays, '{0}'::smallint[]) as rest
       from groups g
       left join schedule_frequencies f on f.group_id = g.id
       left join center_config c on c.establishment_id = g.establishment_id
       where g.id = any($1::uuid[])`,
      [unique],
    );
    const plans = new Map<string, { perWeek: number | null; restWeekdays: number[] }>();
    for (const row of rows) {
      const rest = Array.isArray(row.rest) ? row.rest.map((day: unknown) => Number(day)) : [0];
      plans.set(String(row.id), { perWeek: row.per_week == null ? null : Number(row.per_week), restWeekdays: rest });
    }
    return plans;
  });
}

export async function groupReport(groupId: string, from: string, to: string) {
  return read(async (db) => {
    const members = await db.query(
      `select l.id, l.full_name, l.full_name_ar
       from group_members gm
       join learners l on l.id = gm.learner_id
       where gm.group_id = $1 and gm.left_on is null
       order by l.full_name_ar`,
      [groupId],
    );
    const held = await db.query<{ count: string }>(
      `select count(*)::text as count from class_sessions
       where group_id = $1 and session_date between $2::date and $3::date`,
      [groupId, from, to],
    );
    const ids = members.map((row) => String(row.id));
    const evaluations = ids.length
      ? await db.query(`${EVAL_SQL} where e.learner_id = any($1::uuid[]) and e.evaluated_on <= $2::date`, [ids, to])
      : [];
    const attendance = ids.length
      ? await db.query<{ learner_id: string; status: string }>(
          `select am.learner_id, am.status
           from attendance_marks am
           join class_sessions s on s.id = am.session_id
           where am.learner_id = any($1::uuid[])
             and s.session_date between $2::date and $3::date`,
          [ids, from, to],
        )
      : [];
    const sessionRows = ids.length
      ? await db.query<{ learner_id: string }>(
          `select gm.learner_id
           from class_sessions s
           join group_members gm on gm.group_id = s.group_id and gm.learner_id = any($1::uuid[])
           where s.session_date between $2::date and $3::date
             and gm.joined_on <= s.session_date
             and (gm.left_on is null or gm.left_on > s.session_date)`,
          [ids, from, to],
        )
      : [];
    return {
      sessionsHeld: Number(held[0]?.count ?? 0),
      learners: members.map((row) => {
        const id = String(row.id);
        const marks = attendance.filter((mark) => String(mark.learner_id) === id);
        return {
          id,
          fullName: String(row.full_name ?? ""),
          fullNameAr: String(row.full_name_ar),
          sessionsHeld: sessionRows.filter((item) => String(item.learner_id) === id).length,
          attended: marks.filter((mark) => mark.status === "present" || mark.status === "late").length,
          facts: evaluations
            .filter((item) => String(item.learner_id) === id && String(item.kind) !== "exam" && item.declared_at_home !== true && item.cancelled_at == null)
            .map(factOf),
          home: homeLines(evaluations.filter((item) => String(item.learner_id) === id)),
        };
      }),
    };
  });
}

/** 1.2.3 presence rows of one month: entered, non-cancelled sessions of the learner's active circle while he was a member, outside the centre's rest days. */
export async function presenceFacts(db: Db, from: string, to: string, groupId?: string) {
  const rows = await db.query(
    `select gm.learner_id, l.full_name, l.full_name_ar, g.id as group_id, g.name, g.name_ar, s.id as session_id, s.session_date,
            exists (select 1 from attendance_marks am
                     where am.session_id = s.id and am.learner_id = gm.learner_id and am.status = 'absent') as absent,
            exists (select 1 from attendance_marks am
                     where am.session_id = s.id and am.learner_id = gm.learner_id and am.status = 'excused') as excused,
            (exists (select 1 from attendance_marks am where am.session_id = s.id)
              or exists (select 1 from quran_evaluations e where e.session_id = s.id and e.cancelled_at is null)) as held
     from group_members gm
     join groups g on g.id = gm.group_id and g.active
     join learners l on l.id = gm.learner_id
     join class_sessions s on s.group_id = gm.group_id and s.cancelled_at is null
     left join center_config cc on cc.establishment_id = g.establishment_id
     where s.session_date between $1::date and $2::date
       and gm.joined_on <= s.session_date
       and (gm.left_on is null or gm.left_on > s.session_date)
       and ($3::uuid is null or gm.group_id = $3::uuid)
       and not (extract(dow from s.session_date)::smallint = any (coalesce(cc.rest_weekdays, '{0}'::smallint[])))
       and not exists (select 1 from center_rest_dates rd
                        where rd.establishment_id = g.establishment_id and rd.on_date = s.session_date)
     order by s.session_date`,
    [from, to, groupId ?? null],
  );
  const facts: PresenceFact[] = rows.map((row) => ({
    learnerId: String(row.learner_id),
    date: asDate(row.session_date) ?? "",
    absent: Boolean(row.absent),
    excused: Boolean(row.excused),
    held: Boolean(row.held),
    sessionId: String(row.session_id),
  }));
  const who = new Map<string, { fullName: string; fullNameAr: string | null; groupId: string; groupName: string; groupNameAr: string | null }>();
  for (const row of rows) {
    who.set(String(row.learner_id), {
      fullName: String(row.full_name ?? ""),
      fullNameAr: asText(row.full_name_ar),
      groupId: String(row.group_id),
      groupName: String(row.name ?? ""),
      groupNameAr: asText(row.name_ar),
    });
  }
  const lines = sortByPresence(presenceLines(facts)).map((line) => ({ ...line, ...who.get(line.learnerId)! }));
  const circleOf = new Map<string, { groupName: string; groupNameAr: string | null }>();
  for (const row of rows) circleOf.set(String(row.session_id), { groupName: String(row.name ?? ""), groupNameAr: asText(row.name_ar) });
  const absentsBySession = sessionAbsences(facts).map((session) => ({
    sessionId: session.sessionId,
    date: session.date,
    ...circleOf.get(session.sessionId)!,
    absents: session.learnerIds.map((id) => {
      const person = who.get(id);
      return { fullName: person?.fullName ?? "", fullNameAr: person?.fullNameAr ?? null };
    }),
  }));
  return { lines, absentsBySession };
}

/** 1.2.2: N/M presence of each member of one circle over one month. */
export async function circlePresence(groupId: string, month: string) {
  const range = monthBounds(month);
  return read(async (db) => {
    const { lines } = await presenceFacts(db, range.from, range.to, groupId);
    return new Map(lines.map((line) => [line.learnerId, { present: line.present, total: line.total }] as const));
  });
}
