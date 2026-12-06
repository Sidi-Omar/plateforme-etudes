import { type AttendanceStatus } from "@/lib/core/attendance";
import { asDate, asNumber, asText } from "@/lib/db/map";
import { membershipOn } from "@/lib/membership";
import { SESSION_ABSENT_COUNT_SQL, SESSION_HELD_SQL, SESSION_PRESENT_COUNT_SQL } from "@/lib/core/presence";
import { SESSION_REST_DAY_SQL, SESSION_RESULT_LATERAL, type SessionResult } from "@/lib/core/session-result";
import { memorizedHizbs, nextNewPortion, parsePace, parseUnitDenom, portionHizbs, type AthmanPortion, type Pace, type Portion } from "@/modules/quran/evaluation";
import { assessLevel } from "@/modules/quran/levels";
import { priorCovering, parseAcquiredDirection, parseAcquiredHizbs } from "@/modules/quran/prior";
import { mushafOf, read } from "./context";
import { levelFacts, memorizedHizbCount, tierCatalog } from "./shared";

/** Sessions list. 1.6.2: with a month (YYYY-MM), every session of that month (no row limit) and its result. */
export async function listSessionIndex(month?: string) {
  const byMonth = Boolean(month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month));
  return read(async (db) => {
    const rows = await db.query(
      `select s.id, s.session_date, s.group_id, s.cancelled_at,
              r.members, r.present as r_present, r.absent as r_absent, r.new_learners, r.revision_learners,
              r.no_recitation, r.complete, ${SESSION_REST_DAY_SQL} as rest_day,
              g.name, g.name_ar,
              p.full_name as teacher_name, p.full_name_ar as teacher_name_ar,
              (${SESSION_PRESENT_COUNT_SQL})::int as marks,
              (${SESSION_PRESENT_COUNT_SQL})::int as present,
              (${SESSION_ABSENT_COUNT_SQL})::int as absent,
              ${SESSION_HELD_SQL} as held
       from class_sessions s
       join groups g on g.id = s.group_id
       left join profiles p on p.id = s.teacher_id
       ${SESSION_RESULT_LATERAL}
       ${byMonth ? "where s.session_date between $1::date and ($1::date + interval '1 month' - interval '1 day')::date" : ""}
       order by s.session_date desc
       ${byMonth ? "" : "limit 200"}`,
      byMonth ? [`${month}-01`] : [],
    );
    return rows.map((row) => ({
      id: String(row.id),
      date: asDate(row.session_date) ?? "",
      groupId: String(row.group_id),
      groupName: String(row.name ?? ""),
      groupNameAr: asText(row.name_ar),
      teacherName: asText(row.teacher_name),
      teacherNameAr: asText(row.teacher_name_ar),
      cancelled: row.cancelled_at != null,
      held: Boolean(row.held),
      present: asNumber(row.present),
      absent: asNumber(row.absent),
      marks: asNumber(row.marks),
      restDay: Boolean(row.rest_day),
      result: {
        members: asNumber(row.members),
        present: asNumber(row.r_present),
        absent: asNumber(row.r_absent),
        newLearners: asNumber(row.new_learners),
        revisionLearners: asNumber(row.revision_learners),
        noRecitation: asNumber(row.no_recitation),
        complete: asNumber(row.complete),
      } satisfies SessionResult,
    }));
  });
}

export type SheetLearner = {
  id: string;
  fullName: string;
  fullNameAr: string;
  noRecitation: boolean;
  attendance: AttendanceStatus | null;
  pace: Pace;
  suggestion: AthmanPortion;
  lastNew: AthmanPortion | null;
  memorizedHizbs: number[];
  levelHizbs: number;
  reachedFr: string;
  reachedAr: string;
  validatedFr: string | null;
  validatedAr: string | null;
  progress: { kind: string; validates: boolean; portion: Portion }[];
  pendingJoin: string | null;
  todayCount: number;
  todayPassages: { kind: string; gradeId: string; comment: string | null; portion: Portion }[];
  recitations: { on: string; kind: string; portion: Portion; labelFr: string; labelAr: string; validates: boolean }[];
  todayRevisions: { hizb: number; gradeId: string; comment: string | null }[];
  revisions: { on: string; portion: Portion }[];
  today: {
    kind: string;
    gradeId: string;
    comment: string | null;
    portion: Portion;
  } | null;
};

export function portionOf(row: Record<string, unknown>): Portion {
  if (String(row.portion_mode) === "verse") {
    return {
      mode: "verse",
      hizb: asNumber(row.unit_start),
      verseFrom: asNumber(row.ayah_start),
      verseTo: asNumber(row.ayah_end),
      ...(row.surah_start != null && row.surah_end != null
        ? { surahFrom: asNumber(row.surah_start), surahTo: asNumber(row.surah_end) }
        : {}),
    };
  }
  if (String(row.portion_mode) === "ayah") {
    return {
      mode: "ayah",
      surahStart: asNumber(row.surah_start),
      ayahStart: asNumber(row.ayah_start),
      surahEnd: asNumber(row.surah_end),
      ayahEnd: asNumber(row.ayah_end),
    };
  }
  const denominator = parseUnitDenom(row.unit_denominator);
  const parts = intList(row.unit_parts);
  return {
    mode: "athman",
    denominator,
    start: asNumber(row.unit_start),
    end: asNumber(row.unit_end),
    ...(parts ? { parts } : {}),
  };
}

function intList(value: unknown): number[] | undefined {
  const source = Array.isArray(value)
    ? value
    : typeof value === "string" && value.startsWith("{")
      ? value.slice(1, -1).split(",").filter(Boolean)
      : [];
  const numbers = source.map((item) => Number(item)).filter((item) => Number.isInteger(item));
  return numbers.length > 0 ? numbers : undefined;
}

export async function sessionSheet(groupId: string, date: string) {
  return read(async (db) => {
    const learners = await db.query(
      `select l.id, l.establishment_id, l.full_name, l.full_name_ar, l.pace_denominator, l.acquired_hizbs, l.acquired_direction, am.status as attendance, coalesce(am.no_recitation, false) as no_recitation,
              gm.joined_on, gm.left_on
       from group_members gm
       join learners l on l.id = gm.learner_id
       left join class_sessions s on s.group_id = gm.group_id and s.session_date = $2::date
       left join attendance_marks am on am.session_id = s.id and am.learner_id = l.id
       where gm.group_id = $1
         and (gm.left_on is null or gm.left_on > $2::date)
       order by l.full_name_ar`,
      [groupId, date],
    );
    const ids = learners.map((row) => String(row.id));
    const history = ids.length
      ? await db.query(
          `select e.id, e.learner_id, e.evaluated_on, e.created_at, e.kind, e.portion_mode, e.unit_denominator, e.unit_start, e.unit_end, e.unit_parts,
                  e.surah_start, e.ayah_start, e.surah_end, e.ayah_end, e.comment, e.grade_id, e.level_tier_id,
                  e.declared_at_home, e.home_status, e.cancelled_at, g.validates, g.value as grade_value,
                  g.label_fr, g.label_ar
           from quran_evaluations e
           join evaluation_grades g on g.id = e.grade_id
           where e.learner_id = any($1::uuid[])
           order by e.evaluated_on, e.created_at`,
          [ids],
        )
      : [];
    const grades = await db.query(
      `select id, label_fr, label_ar, value, validates
       from evaluation_grades
       where active
       order by sort_order`,
    );
    const center = await db.query<{ establishment_id: string }>(`select establishment_id from groups where id = $1`, [groupId]);
    const kinds = await db.query(
      `select k.code,
              coalesce(s.label_fr, k.label_fr) as label_fr,
              coalesce(s.label_ar, k.label_ar) as label_ar
       from evaluation_kinds k
       left join evaluation_kind_settings s
         on s.code = k.code and s.establishment_id = $1
       where k.code <> 'exam' and coalesce(s.active, true)
       order by k.code`,
      [center[0]?.establishment_id ?? null],
    );
    const sessionRows = await db.query(
      `select s.id,
              s.cancelled_at is not null as cancelled,
              s.cancel_reason,
              exists (select 1 from attendance_marks am where am.session_id = s.id) as has_marks,
              exists (select 1 from quran_evaluations e where e.session_id = s.id) as has_evals
       from class_sessions s
       where s.group_id = $1 and s.session_date = $2::date`,
      [groupId, date],
    );
    // 1.6.5: a rest day of the centre (weekly or declared): nothing to complete on that sheet.
    const restRows = await db.query(
      `select (extract(dow from $2::date)::int = any(coalesce(c.rest_weekdays, '{0}'::smallint[]))
               or exists (select 1 from center_rest_dates rd where rd.establishment_id = g.establishment_id and rd.on_date = $2::date)) as rest
       from groups g left join center_config c on c.establishment_id = g.establishment_id
       where g.id = $1`,
      [groupId, date],
    );
    const catalog = await tierCatalog(db);
    const sheetMushaf = center[0]?.establishment_id
      ? await mushafOf(db, center[0].establishment_id).catch(() => undefined)
      : undefined;
    const byLearner = new Map<string, Record<string, unknown>[]>();
    for (const row of history) {
      const list = byLearner.get(String(row.learner_id)) ?? [];
      list.push(row);
      byLearner.set(String(row.learner_id), list);
    }
    const pendingHome = learners.flatMap((row) => {
      const id = String(row.id);
      return (byLearner.get(id) ?? []).flatMap((item) => {
        if (item.declared_at_home !== true || String(item.home_status) !== "pending") return [];
        if (String(item.portion_mode) !== "athman") return [];
        return portionHizbs(portionOf(item) as AthmanPortion).map((hizb) => ({
          id: String(item.id),
          learnerId: id,
          fullName: String(row.full_name ?? ""),
          fullNameAr: String(row.full_name_ar),
          on: asDate(item.evaluated_on) ?? "",
          createdAt: item.created_at instanceof Date ? item.created_at.toISOString() : String(item.created_at ?? ""),
          hizb,
          known: Boolean(item.validates),
          note: asText(item.comment),
        }));
      });
    });
    const session = sessionRows[0];
    return {
      session: session
        ? {
            id: String(session.id),
            cancelled: Boolean(session.cancelled),
            cancelReason: asText(session.cancel_reason),
            hasHistory: Boolean(session.has_marks) || Boolean(session.has_evals),
          }
        : null,
      grades: grades.map((row) => ({
        id: String(row.id),
        labelFr: String(row.label_fr),
        labelAr: String(row.label_ar),
        value: asNumber(row.value),
        validates: Boolean(row.validates),
      })),
      kinds: kinds.map((row) => ({
        code: String(row.code),
        labelFr: String(row.label_fr),
        labelAr: String(row.label_ar),
      })),
      pendingHome,
      restDay: Boolean(restRows[0]?.rest),
      learners: learners.map((row) => {
        const id = String(row.id);
        const joinedOn = asDate(row.joined_on) ?? date;
        const leftOn = asDate(row.left_on);
        const pendingJoin = membershipOn(joinedOn, leftOn, date) === "not_yet" ? joinedOn : null;
        const pace: Pace = parsePace(row.pace_denominator);
        const allRows = byLearner.get(id) ?? [];
        const rows = allRows.filter(
          (item) => String(item.kind) !== "exam" && item.declared_at_home !== true && item.cancelled_at == null,
        );
        const parsed = levelFacts(byLearner.get(id) ?? []);
        const establishmentId = String(row.establishment_id);
        const level = assessLevel({
          history: parsed.history,
          exams: parsed.exams,
          tiers: catalog.byEstablishment.get(establishmentId) ?? [],
          passMin: catalog.passMin.get(establishmentId) ?? 4,
          hizbs: memorizedHizbCount(allRows, row.acquired_hizbs, row.acquired_direction, sheetMushaf),
        });
        const history = rows.map((item) => ({
          on: asDate(item.evaluated_on) ?? "",
          kind: String(item.kind),
          validates: Boolean(item.validates),
          portion: portionOf(item),
          gradeId: String(item.grade_id),
          comment: asText(item.comment),
          labelFr: String(item.label_fr ?? ""),
          labelAr: String(item.label_ar ?? ""),
        }));
        const position = nextNewPortion(history, pace, date);
        const todayRows = history.filter((item) => item.on === date && (item.kind === "new" || item.kind === "revision"));
        const todayNew = todayRows.find((item) => item.kind === "new") ?? null;
        const todayRevisions = todayRows
          .filter((item): item is typeof item & { portion: AthmanPortion } => item.kind === "revision" && item.portion.mode === "athman")
          .flatMap((item) =>
            portionHizbs(item.portion).map((hizb) => ({
              hizb,
              gradeId: item.gradeId,
              comment: item.comment,
            })),
          );
        return {
          id,
          fullName: String(row.full_name ?? ""),
          fullNameAr: String(row.full_name_ar),
          attendance: asText(row.attendance) as AttendanceStatus | null,
          noRecitation: row.no_recitation === true,
          pace,
          suggestion: position.next,
          lastNew: position.last?.portion ?? null,
          memorizedHizbs: memorizedHizbs(history, date),
          levelHizbs: level.hizbs,
          reachedFr: level.reached?.labelFr ?? "",
          reachedAr: level.reached?.labelAr ?? "",
          validatedFr: level.validated?.labelFr ?? null,
          validatedAr: level.validated?.labelAr ?? null,
          pendingJoin,
          progress: [
            ...priorCovering(parseAcquiredHizbs(row.acquired_hizbs), parseAcquiredDirection(row.acquired_direction)),
            ...history
              .filter((item) => item.kind === "new" && item.validates && (item.portion.mode === "athman" || item.portion.mode === "verse"))
              .map((item) => ({ kind: item.kind, validates: true, portion: item.portion })),
          ],
          todayCount: todayRows.length,
          todayPassages: todayRows.map((item) => ({
            kind: item.kind,
            gradeId: item.gradeId,
            comment: item.comment,
            portion: item.portion,
          })),
          recitations: history.map((item) => ({
            on: item.on,
            kind: item.kind,
            portion: item.portion,
            labelFr: item.labelFr,
            labelAr: item.labelAr,
            validates: item.validates,
          })),
          todayRevisions,
          revisions: history
            .filter((item) => item.kind === "revision")
            .map((item) => ({ on: item.on, portion: item.portion })),
          today: todayNew
            ? {
                kind: todayNew.kind,
                gradeId: todayNew.gradeId,
                comment: todayNew.comment,
                portion: todayNew.portion,
              }
            : null,
        } satisfies SheetLearner;
      }),
    };
  });
}
