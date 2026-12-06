import { attendanceRate, type AttendanceStatus } from "@/lib/core/attendance";
import { sumRemainders } from "@/lib/core/billing";
import { withUser } from "@/lib/db/client";
import { asDate, asNumber, asText, asTime } from "@/lib/db/map";
import { monthBounds } from "@/lib/month";
import { MONTH_CIRCLES_SQL } from "@/lib/core/dashboard-sql";
import { averagePresence, SESSION_ABSENT_COUNT_SQL, SESSION_HELD_SQL, SESSION_PRESENT_COUNT_SQL } from "@/lib/core/presence";
import { proposedSessions } from "@/lib/core/proposed-sessions";
import { SESSION_REST_DAY_SQL, SESSION_RESULT_LATERAL } from "@/lib/core/session-result";
import { parseWeekdays } from "@/lib/schedule";
import { portionHizbs, sixteenthSet } from "@/modules/quran/evaluation";
import { hizbBoard } from "@/modules/quran/board";
import { addedSixteenths, currentAbsenceStreak, strugglingFlags, type FollowFact } from "@/modules/quran/follow";
import { applyRevisionAlert, lastActivityByHizb, parseAcquiredDirection, parseAcquiredHizbs, priorCovering } from "@/modules/quran/prior";
import type { Mushaf } from "@/modules/quran/progress";
import { mushafOf, requireProfile } from "./context";
import { presenceFacts } from "./groups";
import { unpaidLines } from "./payments";
import { portionOf } from "./sessions";
import { LEARNER_SQL, attachGroups, attachLevels, learnerOf } from "./shared";

function inRange(on: string, from: string, to: string) {
  return on >= from && on <= to;
}

function followFact(row: Record<string, unknown>): FollowFact | null {
  if (String(row.portion_mode) !== "athman") return null;
  return {
    on: asDate(row.evaluated_on) ?? "",
    kind: String(row.kind),
    validates: Boolean(row.validates),
    portion: portionOf(row),
  };
}

export async function centerPilot(today: string, from: string, to: string) {
  const ctx = await requireProfile();
  const spanFrom = from <= to ? from : to;
  const spanTo = from <= to ? to : from;
  return withUser(ctx.session.userId, async (db) => {
    const settingRows = await db.query(
      `select establishment_id, revision_stale_days, redo_ratio_percent, absence_ratio_percent, absence_streak
       from level_settings`,
    );
    const settingsOf = new Map(
      settingRows.map((row) => [
        String(row.establishment_id),
        {
          staleDays: asNumber(row.revision_stale_days),
          redoPercent: asNumber(row.redo_ratio_percent),
          absencePercent: asNumber(row.absence_ratio_percent),
          streak: asNumber(row.absence_streak),
        },
      ]),
    );
    const own = ctx.profile.establishmentId ? settingsOf.get(ctx.profile.establishmentId) : settingRows[0] ? settingsOf.get(String(settingRows[0].establishment_id)) : undefined;
    const rules = own ?? { staleDays: 30, redoPercent: 30, absencePercent: 30, streak: 3 };
    // 1.5.5: one revision delay, the one of Configuration (center_config), as on the learner's 60-hizb map.
    const delayOf = new Map(
      (await db.query(`select establishment_id, revision_delay_days from center_config`)).map((row) => {
        const delay = Number(row.revision_delay_days);
        return [String(row.establishment_id), Number.isInteger(delay) && delay >= 1 ? delay : 30] as const;
      }),
    );
    const ownCenter = ctx.profile.establishmentId ?? (settingRows[0] ? String(settingRows[0].establishment_id) : "");
    const delayDays = delayOf.get(ownCenter) ?? 30;
    const learnerRows = await db.query(`${LEARNER_SQL} where l.status = 'active' order by l.full_name_ar`);
    const learners = await attachLevels(db, await attachGroups(db, learnerRows.map(learnerOf)));
    const evaluations = learners.length
      ? await db.query(
          `select e.learner_id, e.evaluated_on, e.kind, e.portion_mode, e.unit_denominator, e.unit_start, e.unit_end, e.unit_parts,
                  e.surah_start, e.ayah_start, e.surah_end, e.ayah_end, g.validates
           from quran_evaluations e
           join evaluation_grades g on g.id = e.grade_id
           where e.learner_id = any($1::uuid[]) and e.kind in ('new', 'revision') and e.declared_at_home = false and e.cancelled_at is null`,
          [learners.map((learner) => learner.id)],
        )
      : [];
    const marks = learners.length
      ? await db.query(
          `select am.learner_id, am.status, s.session_date, s.group_id
           from attendance_marks am
           join class_sessions s on s.id = am.session_id
           where am.learner_id = any($1::uuid[])
           order by s.session_date`,
          [learners.map((learner) => learner.id)],
        )
      : [];
    const sessions = await db.query(
      `select group_id, session_date from class_sessions where session_date between $1::date and $2::date`,
      [spanFrom, spanTo],
    );
    const groups = await db.query(`select id, name, name_ar from groups order by name_ar`);
    const memberships = await db.query(`select learner_id, group_id, joined_on, left_on from group_members`);
    const acquiredRows = learners.length
      ? await db.query(`select id, acquired_hizbs, acquired_direction from learners where id = any($1::uuid[])`, [
          learners.map((learner) => learner.id),
        ])
      : [];
    const acquiredOf = new Map(acquiredRows.map((row) => [String(row.id), row]));
    const mushafs = new Map<string, Mushaf | undefined>();
    for (const learner of learners) {
      if (!learner.establishmentId || mushafs.has(learner.establishmentId)) continue;
      mushafs.set(learner.establishmentId, await mushafOf(db, learner.establishmentId).catch(() => undefined));
    }
    const historyByLearner = new Map<string, { on: string; kind: string; validates: boolean; portion: ReturnType<typeof portionOf> }[]>();
    for (const row of evaluations) {
      const id = String(row.learner_id);
      const list = historyByLearner.get(id) ?? [];
      list.push({ on: asDate(row.evaluated_on) ?? "", kind: String(row.kind), validates: Boolean(row.validates), portion: portionOf(row) });
      historyByLearner.set(id, list);
    }
    const factsByLearner = new Map<string, FollowFact[]>();
    for (const row of evaluations) {
      const fact = followFact(row);
      if (!fact) continue;
      const id = String(row.learner_id);
      const list = factsByLearner.get(id) ?? [];
      list.push(fact);
      factsByLearner.set(id, list);
    }
    const marksByLearner = new Map<string, { on: string; status: string; groupId: string }[]>();
    for (const row of marks) {
      const id = String(row.learner_id);
      const list = marksByLearner.get(id) ?? [];
      list.push({ on: asDate(row.session_date) ?? "", status: String(row.status), groupId: String(row.group_id) });
      marksByLearner.set(id, list);
    }
    const levelCounts = new Map<string, { labelFr: string; labelAr: string; minHizbs: number; count: number }>();
    const struggling: {
      id: string;
      fullName: string;
      fullNameAr: string;
      redoRatio: number | null;
      absenceRatio: number | null;
      groups: string;
      groupsAr: string;
    }[] = [];
    const alerts: {
      id: string;
      fullName: string;
      fullNameAr: string;
      streak: number;
      groupName: string;
      groupNameAr: string;
    }[] = [];
    const staleLearners: {
      id: string;
      fullName: string;
      fullNameAr: string;
      groupId: string | null;
      groupName: string;
      groupNameAr: string;
      hizbs: { hizb: number; since: string | null }[];
    }[] = [];
    const staleByGroup = new Map<string, { hizbs: number; learners: number }>();
    for (const learner of learners) {
      const center = settingsOf.get(learner.establishmentId) ?? rules;
      const reached = learner.level.reached;
      const key = reached?.id ?? "none";
      const bucket = levelCounts.get(key) ?? {
        labelFr: reached?.labelFr ?? "",
        labelAr: reached?.labelAr ?? "",
        minHizbs: reached?.minHizbs ?? -1,
        count: 0,
      };
      bucket.count += 1;
      levelCounts.set(key, bucket);
      const facts = factsByLearner.get(learner.id) ?? [];
      const periodFacts = facts.filter((fact) => inRange(fact.on, spanFrom, spanTo) && fact.kind !== "exam");
      const learnerMarks = marksByLearner.get(learner.id) ?? [];
      const periodMarks = learnerMarks.filter((mark) => inRange(mark.on, spanFrom, spanTo));
      const counted = periodMarks.filter((mark) => mark.status !== "excused");
      const flags = strugglingFlags({
        redo: periodFacts.filter((fact) => !fact.validates).length,
        evaluations: periodFacts.length,
        absences: counted.filter((mark) => mark.status === "absent").length,
        countedAttendance: counted.length,
        redoPercent: center.redoPercent,
        absencePercent: center.absencePercent,
      });
      const groupName = learner.groups.map((group) => group.name).join(" · ");
      const groupNameAr = learner.groups.map((group) => group.nameAr || group.name).join(" · ");
      if (flags.struggling) {
        struggling.push({
          id: learner.id,
          fullName: learner.fullName,
          fullNameAr: learner.fullNameAr,
          redoRatio: flags.redoRatio,
          absenceRatio: flags.absenceRatio,
          groups: groupName,
          groupsAr: groupNameAr,
        });
      }
      const streak = currentAbsenceStreak(learnerMarks);
      if (streak >= center.streak) {
        alerts.push({
          id: learner.id,
          fullName: learner.fullName,
          fullNameAr: learner.fullNameAr,
          streak,
          groupName,
          groupNameAr,
        });
      }
      // 1.5.5: same rule as the learner's 60-hizb map: an acquired hizb (16/16, enrolment hizbs and validated new
      // recitations in eighths or verses) whose last recitation or revision at the centre is older than the delay.
      const history = historyByLearner.get(learner.id) ?? [];
      const prior = acquiredOf.get(learner.id);
      const covering = [
        ...priorCovering(parseAcquiredHizbs(prior?.acquired_hizbs), parseAcquiredDirection(prior?.acquired_direction)),
        ...history
          .filter((item) => item.kind === "new" && item.validates && (item.portion.mode === "athman" || item.portion.mode === "verse"))
          .map((item) => ({ kind: "new", validates: true, portion: item.portion })),
      ];
      const lastActivity = lastActivityByHizb(history);
      const stale = applyRevisionAlert(
        hizbBoard(covering, learner.paceDenominator, mushafs.get(learner.establishmentId)),
        lastActivity,
        today,
        delayOf.get(learner.establishmentId) ?? 30,
        history,
        mushafs.get(learner.establishmentId),
      )
        .filter((cell) => cell.tone === "due")
        .map((cell) => ({ hizb: cell.number, since: lastActivity.get(cell.number) ?? null }));
      if (stale.length) {
        const group = learner.groups[0];
        staleLearners.push({
          id: learner.id,
          fullName: learner.fullName,
          fullNameAr: learner.fullNameAr,
          groupId: group?.id ?? null,
          groupName: group?.name ?? "",
          groupNameAr: group?.nameAr || group?.name || "",
          hizbs: stale,
        });
        if (group) {
          const current = staleByGroup.get(group.id) ?? { hizbs: 0, learners: 0 };
          current.hizbs += stale.length;
          current.learners += 1;
          staleByGroup.set(group.id, current);
        }
      }
    }
    const progressSixteenths = new Map<string, number>();
    for (const row of evaluations) {
      const on = asDate(row.evaluated_on) ?? "";
      if (String(row.kind) !== "new" || !row.validates || !inRange(on, spanFrom, spanTo)) continue;
      const fact = followFact(row);
      if (!fact) continue;
      const learnerId = String(row.learner_id);
      const home = memberships.find((item) => {
        if (String(item.learner_id) !== learnerId) return false;
        const joined = asDate(item.joined_on) ?? "";
        const left = asDate(item.left_on);
        return joined <= on && (left == null || left > on);
      });
      if (!home) continue;
      const groupId = String(home.group_id);
      progressSixteenths.set(groupId, (progressSixteenths.get(groupId) ?? 0) + addedSixteenths(fact.portion));
    }
    const marksByGroup = new Map<string, string[]>();
    for (const row of marks) {
      const on = asDate(row.session_date) ?? "";
      if (!inRange(on, spanFrom, spanTo)) continue;
      const groupId = String(row.group_id);
      const list = marksByGroup.get(groupId) ?? [];
      list.push(String(row.status));
      marksByGroup.set(groupId, list);
    }
    const sessionCount = new Map<string, number>();
    for (const row of sessions) {
      const groupId = String(row.group_id);
      sessionCount.set(groupId, (sessionCount.get(groupId) ?? 0) + 1);
    }
    return {
      from: spanFrom,
      to: spanTo,
      staleDays: delayDays,
      redoPercent: rules.redoPercent,
      absencePercent: rules.absencePercent,
      streakMin: rules.streak,
      levels: [...levelCounts.values()].sort((a, b) => a.minHizbs - b.minHizbs),
      struggling,
      alerts,
      progress: groups.map((row) => {
        const id = String(row.id);
        return {
          id,
          name: String(row.name ?? ""),
          nameAr: asText(row.name_ar),
          sessions: sessionCount.get(id) ?? 0,
          attendance: attendanceRate((marksByGroup.get(id) ?? []) as AttendanceStatus[]),
          sixteenths: progressSixteenths.get(id) ?? 0,
        };
      }),
      staleGroups: groups.map((row) => {
        const id = String(row.id);
        const bucket = staleByGroup.get(id) ?? { hizbs: 0, learners: 0 };
        return {
          id,
          name: String(row.name ?? ""),
          nameAr: asText(row.name_ar),
          hizbs: bucket.hizbs,
          learners: bucket.learners,
        };
      }),
      staleLearners,
    };
  });
}

export async function dashboardData() {
  const ctx = await requireProfile();
  return withUser(ctx.session.userId, async (db) => {
    const active = await db.query<{ count: string }>(
      `select count(*)::text as count from learners where status = 'active'`,
    );
    const since = shiftDate(ctx.today.iso, -30);
    const marks = await db.query<{ status: AttendanceStatus }>(
      `select am.status
       from attendance_marks am
       join class_sessions s on s.id = am.session_id
       where s.session_date >= $1`,
      [since],
    );
    const memos = await db.query(
      `select e.id, e.learner_id, e.evaluated_on, e.kind, e.portion_mode, e.unit_denominator,
              e.unit_start, e.unit_end, e.unit_parts, l.full_name, l.full_name_ar
       from quran_evaluations e
       join learners l on l.id = e.learner_id
       where e.cancelled_at is null and e.declared_at_home = false and e.kind in ('new', 'revision')
       order by e.evaluated_on desc, e.created_at desc
       limit 6`,
    );
    const weekRows = await db.query(
      `select e.kind, e.portion_mode, e.unit_denominator, e.unit_start, e.unit_end, e.unit_parts, g.validates
       from quran_evaluations e
       join evaluation_grades g on g.id = e.grade_id
       where e.cancelled_at is null and e.kind = 'new' and e.evaluated_on >= $1::date`,
      [shiftDate(ctx.today.iso, -6)],
    );
    const silent = await db.query<{ count: string }>(
      `select count(*)::text as count from learners l
       where l.status = 'active'
         and not exists (
           select 1 from quran_evaluations e
           where e.learner_id = l.id and e.cancelled_at is null and e.kind <> 'exam'
             and e.declared_at_home = false and e.evaluated_on >= $1::date
         )`,
      [shiftDate(ctx.today.iso, -14)],
    );
    const weekSixteenths = weekRows.reduce((sum, row) => {
      if (!row.validates) return sum;
      const portion = portionOf(row);
      return portion.mode === "athman" ? sum + sixteenthSet(portion).length : sum;
    }, 0);
    const todayGroups = await db.query(
      `select g.id, g.name, g.name_ar, s.start_time, s.end_time
       from group_slots s
       join groups g on g.id = s.group_id
       where s.weekday = $1 and g.active
       order by s.start_time`,
      [ctx.today.weekday],
    );
    // EF-160: the day's sessions actually held, even without a slot or on a past-dated entry for today.
    const todaySessions = await db.query(
      `select s.group_id, g.name, g.name_ar, p.full_name as teacher_name,
              (${SESSION_PRESENT_COUNT_SQL})::int as present,
              (select count(*) from quran_evaluations e where e.session_id = s.id and e.cancelled_at is null)::int as recitations
       from class_sessions s
       join groups g on g.id = s.group_id
       left join profiles p on p.id = coalesce(s.teacher_id, g.teacher_id)
       where s.session_date = $1::date and s.cancelled_at is null
       order by g.name`,
      [ctx.today.iso],
    );
    let unpaid = 0;
    if (ctx.profile.role !== "teacher") {
      unpaid = sumRemainders(await unpaidLines(db, ctx.today.iso));
    }
    return {
      activeLearners: asNumber(active[0]?.count),
      attendance: attendanceRate(marks.map((mark) => mark.status)),
      unpaid,
      weekHizbs: weekSixteenths / 16,
      silentLearners: asNumber(silent[0]?.count),
      memos: memos.map((row) => {
        const portion = portionOf(row);
        const hizbs = portion.mode === "athman" ? portionHizbs(portion) : [];
        return {
          id: String(row.id),
          learnerId: String(row.learner_id),
          learnerName: String(row.full_name ?? ""),
          learnerNameAr: asText(row.full_name_ar),
          on: asDate(row.evaluated_on) ?? "",
          kind: String(row.kind),
          hizbs,
        };
      }),
      todayGroups: todayGroups.map((row) => ({
        id: String(row.id),
        name: String(row.name ?? ""),
        nameAr: asText(row.name_ar),
        start: asTime(row.start_time),
        end: asTime(row.end_time),
      })),
      todaySessions: todaySessions.map((row) => ({
        groupId: String(row.group_id),
        name: String(row.name ?? ""),
        nameAr: asText(row.name_ar),
        teacher: asText(row.teacher_name),
        present: asNumber(row.present),
        recitations: asNumber(row.recitations),
      })),
    };
  });
}

/**
 * 1.6.0 / 1.6.1: session plan of a month, for the director (every active circle of the centre) and the teacher
 * (their circles): RLS on groups already gives each one exactly these circles. Per circle: its teacher, the planned
 * and held counts (percentage) and the dates still to record. See lib/core/proposed-sessions.
 */
export async function sessionPlanFor(month: string, today: string) {
  const ctx = await requireProfile();
  if (ctx.profile.role !== "center_admin" && ctx.profile.role !== "teacher") return null;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return null;
  const first = `${month}-01`;
  return withUser(ctx.session.userId, async (db) => {
    const groups = await db.query(
      `select g.id, g.name, g.name_ar, g.establishment_id, g.created_at::date as created_on, g.teacher_id,
              p.full_name as teacher_name, p.full_name_ar as teacher_name_ar,
              coalesce(c.rest_weekdays, '{0}'::smallint[]) as rest,
              coalesce((select array_agg(distinct s.weekday) from group_slots s where s.group_id = g.id), '{}'::int[]) as weekdays
       from groups g
       left join center_config c on c.establishment_id = g.establishment_id
       left join profiles p on p.id = g.teacher_id
       where g.active
       order by coalesce(g.name_ar, g.name)`,
    );
    if (!groups.length) return { total: 0, circles: [], withoutSchedule: [] };
    const ids = groups.map((row) => String(row.id));
    const restRows = await db.query(
      `select establishment_id, on_date from center_rest_dates
       where on_date between $1::date and ($1::date + interval '1 month')::date`,
      [first],
    );
    const sessions = await db.query(
      `select s.group_id, s.session_date, s.cancelled_at is not null as cancelled, ${SESSION_HELD_SQL} as held
       from class_sessions s
       where s.group_id = any($1::uuid[]) and s.session_date between $2::date and ($2::date + interval '1 month')::date`,
      [ids, first],
    );
    const restDatesOf = (establishmentId: string) =>
      restRows.filter((row) => String(row.establishment_id) === establishmentId).map((row) => asDate(row.on_date) ?? "");
    const result = proposedSessions({
      month,
      today,
      circles: groups.map((row) => ({
        id: String(row.id),
        createdOn: asDate(row.created_on) ?? first,
        weekdays: parseWeekdays((row.weekdays as unknown[]) ?? []),
        restWeekdays: parseWeekdays((row.rest as unknown[]) ?? []),
        restDates: restDatesOf(String(row.establishment_id)),
      })),
      sessions: sessions.map((row) => ({
        groupId: String(row.group_id),
        date: asDate(row.session_date) ?? "",
        held: Boolean(row.held),
        cancelled: Boolean(row.cancelled),
      })),
    });
    const named = (row: Record<string, unknown>) => ({ id: String(row.id), name: String(row.name ?? ""), nameAr: asText(row.name_ar) });
    return {
      total: result.total,
      circles: groups.map((row) => {
        const stats = result.stats.get(String(row.id)) ?? { planned: 0, done: 0 };
        return {
          ...named(row),
          teacherId: asText(row.teacher_id),
          teacherName: asText(row.teacher_name),
          teacherNameAr: asText(row.teacher_name_ar),
          planned: stats.planned,
          done: stats.done,
          lines: result.byCircle.get(String(row.id)) ?? [],
        };
      }),
      withoutSchedule: groups.filter((row) => result.withoutSchedule.includes(String(row.id))).map(named),
    };
  });
}

export type SessionPlan = NonNullable<Awaited<ReturnType<typeof sessionPlanFor>>>;

function shiftDate(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** 1.0.13b dashboard: one month, scoped by RLS (a teacher sees his circles only). */
export async function monthDashboard(month: string) {
  const ctx = await requireProfile();
  const bounds = monthBounds(month);
  const range = bounds.month ? bounds : monthBounds(ctx.today.iso.slice(0, 7));
  return withUser(ctx.session.userId, async (db) => {
    // 1.4.2: one grouped query (CTE + GROUP BY) instead of four sub-queries per circle.
    const circles = await db.query(MONTH_CIRCLES_SQL, [range.from, range.to]);
    const presence = await presenceFacts(db, range.from, range.to);
    // 1.2.4a: the Séances and Récitations cards of the home open these two lists of the month.
    const sessionRows = await db.query(
      `select s.id, s.session_date, s.group_id, g.name, g.name_ar,
              p.full_name as teacher_name, p.full_name_ar as teacher_name_ar,
              (${SESSION_PRESENT_COUNT_SQL})::int as present,
              (${SESSION_ABSENT_COUNT_SQL})::int as absent,
              (select count(*) from quran_evaluations e where e.session_id = s.id and e.cancelled_at is null)::int as recitations,
              ${SESSION_HELD_SQL} as held,
              r.members, r.present as r_present, r.absent as r_absent, r.new_learners, r.revision_learners,
              r.no_recitation, r.complete, ${SESSION_REST_DAY_SQL} as rest_day
       from class_sessions s
       join groups g on g.id = s.group_id and g.active
       left join profiles p on p.id = coalesce(s.teacher_id, g.teacher_id)
       ${SESSION_RESULT_LATERAL}
       where s.cancelled_at is null and s.session_date between $1::date and $2::date
       order by s.session_date desc, g.name`,
      [range.from, range.to],
    );
    const recitationRows = await db.query(
      `select e.id, s.session_date, s.group_id, g.name, g.name_ar, e.kind::text as kind,
              l.id as learner_id, l.full_name, l.full_name_ar,
              e.portion_mode, e.unit_denominator, e.unit_start, e.unit_end, e.unit_parts,
              e.surah_start, e.ayah_start, e.surah_end, e.ayah_end,
              gr.label_fr, gr.label_ar
       from quran_evaluations e
       join class_sessions s on s.id = e.session_id and s.cancelled_at is null
       join groups g on g.id = s.group_id and g.active
       join learners l on l.id = e.learner_id
       join evaluation_grades gr on gr.id = e.grade_id
       where e.cancelled_at is null and s.session_date between $1::date and $2::date
       order by s.session_date desc, g.name, l.full_name_ar nulls last, l.full_name, e.created_at`,
      [range.from, range.to],
    );
    const rows = circles.map((row) => ({
      id: String(row.id),
      name: String(row.name ?? ""),
      nameAr: asText(row.name_ar),
      sessions: asNumber(row.sessions),
      presences: asNumber(row.presences),
      absences: asNumber(row.absences),
      recitations: asNumber(row.recitations),
    }));
    return {
      month: range.month,
      circles: rows,
      totals: {
        sessions: rows.reduce((sum, row) => sum + row.sessions, 0),
        presences: rows.reduce((sum, row) => sum + row.presences, 0),
        recitations: rows.reduce((sum, row) => sum + row.recitations, 0),
        absences: rows.reduce((sum, row) => sum + row.absences, 0),
      },
      presenceAverage: averagePresence(presence.lines),
      presence: presence.lines,
      /** 1.2.2a: every held session of the month with the learners marked absent. */
      absentsBySession: presence.absentsBySession,
      sessionList: sessionRows.map((row) => ({
        id: String(row.id),
        date: asDate(row.session_date) ?? "",
        groupId: String(row.group_id),
        groupName: String(row.name ?? ""),
        groupNameAr: asText(row.name_ar),
        teacherName: asText(row.teacher_name),
        teacherNameAr: asText(row.teacher_name_ar),
        present: asNumber(row.present),
        absent: asNumber(row.absent),
        recitations: asNumber(row.recitations),
        // 1.6.3: completeness of the session (see lib/core/session-result).
        held: Boolean(row.held),
        restDay: Boolean(row.rest_day),
        result: {
          members: asNumber(row.members),
          present: asNumber(row.r_present),
          absent: asNumber(row.r_absent),
          newLearners: asNumber(row.new_learners),
          revisionLearners: asNumber(row.revision_learners),
          noRecitation: asNumber(row.no_recitation),
          complete: asNumber(row.complete),
        },
      })),
      recitationList: recitationRows.map((row) => ({
        id: String(row.id),
        date: asDate(row.session_date) ?? "",
        groupId: String(row.group_id),
        groupName: String(row.name ?? ""),
        groupNameAr: asText(row.name_ar),
        kind: String(row.kind),
        learnerId: String(row.learner_id),
        fullName: String(row.full_name ?? ""),
        fullNameAr: asText(row.full_name_ar),
        portion: portionOf(row),
        gradeFr: String(row.label_fr ?? ""),
        gradeAr: String(row.label_ar ?? ""),
      })),
    };
  });
}
