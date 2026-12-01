import { cache } from "react";
import { redirect } from "next/navigation";
import { attendanceRate, type AttendanceStatus } from "@/lib/core/attendance";
import {
  sumRemainders,
  unpaidHousehold,
  unpaidIndividual,
  type PaySlice,
  type UnpaidLine,
} from "@/lib/core/billing";
import { zonedToday } from "@/lib/core/dates";
import type { Db } from "@/lib/db/client";
import { withUser } from "@/lib/db/client";
import { asDate, asNumber, asText, asTime } from "@/lib/db/map";
import { getSession } from "@/lib/auth/session";
import { getLocale } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n";
import { getPlatformBrand, readBrand } from "@/server/brand";
import { membershipOn } from "@/lib/membership";
import { monthBounds } from "@/lib/month";
import { averagePresence, presenceLines, sessionAbsences, sortByPresence, type PresenceFact } from "@/lib/core/presence";
import { memorizedHizbs, nextNewPortion, parsePace, parseUnitDenom, portionHizbs, sixteenthSet, type AthmanPortion, type EvalFact, type Pace, type Portion } from "@/modules/quran/evaluation";
import { formatRecitation } from "@/modules/quran/format";
import { addedSixteenths, currentAbsenceStreak, hizbMemories, staleHizbs, strugglingFlags, type FollowFact } from "@/modules/quran/follow";
import { assessLevel, type LevelTier } from "@/modules/quran/levels";
import { hizbBoard } from "@/modules/quran/board";
import type { Eighth, Mushaf } from "@/modules/quran/progress";
import { SURAHS } from "@/modules/quran/reference";
import type {
  Establishment,
  GroupSummary,
  Guardian,
  Learner,
  MemoRow,
  PaymentRow,
  Profile,
  Riwayah,
  Role,
  Teacher,
} from "@/lib/types";

function profileOf(row: Record<string, unknown>): Profile {
  return {
    id: String(row.id),
    establishmentId: asText(row.establishment_id),
    role: String(row.role) as Role,
    fullName: String(row.full_name ?? ""),
    fullNameAr: asText(row.full_name_ar),
    phone: asText(row.phone),
    active: Boolean(row.active),
  };
}

function learnerOf(row: Record<string, unknown>): Learner {
  return {
    id: String(row.id),
    establishmentId: String(row.establishment_id),
    establishmentName: String(row.establishment_name ?? ""),
    establishmentNameAr: asText(row.establishment_name_ar),
    kind: String(row.kind) as Learner["kind"],
    guardianId: asText(row.guardian_id),
    guardianName: asText(row.guardian_name),
    guardianNameAr: asText(row.guardian_name_ar),
    householdFeeMad: row.household_fee == null ? null : asNumber(row.household_fee),
    fullName: String(row.full_name ?? ""),
    fullNameAr: String(row.full_name_ar),
    gender: String(row.gender) as Learner["gender"],
    birthDate: asDate(row.birth_date),
    phone: asText(row.phone),
    startingLevel: asText(row.starting_level),
    paceDenominator: parsePace(row.pace_denominator),
    enrollmentDate: asDate(row.enrollment_date) ?? "",
    leftOn: asDate(row.left_on),
    status: String(row.status) as Learner["status"],
    billingMode: String(row.billing_mode) as Learner["billingMode"],
    monthlyFeeMad: asNumber(row.monthly_fee_mad),
    feeTierId: asText(row.fee_tier_id),
    feeTierFr: asText(row.fee_tier_fr),
    feeTierAr: asText(row.fee_tier_ar),
    guardianConsent: Boolean(row.guardian_consent),
    guardianConsentAt: asDate(row.guardian_consent_at),
    notes: asText(row.notes),
    groups: [],
    level: { hizbs: 0, reached: null, validated: null, eligible: false },
  };
}

const LEARNER_SQL = `
  select l.*,
    g.full_name as guardian_name,
    g.full_name_ar as guardian_name_ar,
    g.monthly_fee_mad as household_fee,
    e.name as establishment_name,
    e.name_ar as establishment_name_ar,
    ft.label_fr as fee_tier_fr,
    ft.label_ar as fee_tier_ar
  from learners l
  left join guardians g on g.id = l.guardian_id
  left join fee_tiers ft on ft.id = l.fee_tier_id
  join establishments e on e.id = l.establishment_id
`;

async function attachGroups(db: Db, learners: Learner[]) {
  if (learners.length === 0) return learners;
  const rows = await db.query<{ learner_id: string; id: string; name: string; name_ar: string | null }>(
    `select gm.learner_id, gr.id, gr.name, gr.name_ar
     from group_members gm
     join groups gr on gr.id = gm.group_id
     where gm.left_on is null`,
  );
  const byLearner = new Map<string, { id: string; name: string; nameAr: string | null }[]>();
  for (const row of rows) {
    const list = byLearner.get(String(row.learner_id)) ?? [];
    list.push({ id: String(row.id), name: String(row.name ?? ""), nameAr: asText(row.name_ar) });
    byLearner.set(String(row.learner_id), list);
  }
  return learners.map((learner) => ({ ...learner, groups: byLearner.get(learner.id) ?? [] }));
}

async function tierCatalog(db: Db) {
  const tiers = await db.query(
      `select id, establishment_id, sort_order, min_hizbs, label_fr, label_ar
     from level_tiers
     where active
     order by min_hizbs, sort_order`,
  );
  const settings = await db.query(`select establishment_id, pass_min_value from level_settings`);
  const byEstablishment = new Map<string, LevelTier[]>();
  for (const row of tiers) {
    const establishmentId = String(row.establishment_id);
    const list = byEstablishment.get(establishmentId) ?? [];
    list.push({
      id: String(row.id),
      sortOrder: asNumber(row.sort_order),
      minHizbs: asNumber(row.min_hizbs),
      labelFr: String(row.label_fr),
      labelAr: String(row.label_ar),
    });
    byEstablishment.set(establishmentId, list);
  }
  const passMin = new Map(settings.map((row) => [String(row.establishment_id), asNumber(row.pass_min_value)]));
  return { byEstablishment, passMin };
}

function levelFacts(rows: Record<string, unknown>[]) {
  const history: { on: string; kind: string; validates: boolean; portion: Portion }[] = [];
  const exams: { tierId: string; gradeValue: number }[] = [];
  for (const row of rows) {
    if (row.cancelled_at) continue;
    if (String(row.kind) === "exam") {
      if (row.level_tier_id) exams.push({ tierId: String(row.level_tier_id), gradeValue: asNumber(row.grade_value) });
      continue;
    }
    if (String(row.kind) !== "new" || String(row.portion_mode) !== "athman") continue;
    history.push({
      on: asDate(row.evaluated_on) ?? "",
      kind: "new",
      validates: Boolean(row.validates),
      portion: portionOf(row),
    });
  }
  return { history, exams };
}

async function attachLevels<T extends Learner>(db: Db, learners: T[]): Promise<T[]> {
  if (learners.length === 0) return learners;
  const catalog = await tierCatalog(db);
  const facts = await db.query(
    `select e.learner_id, e.evaluated_on, e.kind, e.portion_mode, e.unit_denominator, e.unit_start, e.unit_end, e.unit_parts,
            g.value as grade_value, g.validates, e.level_tier_id, e.cancelled_at
     from quran_evaluations e
     join evaluation_grades g on g.id = e.grade_id
     where e.learner_id = any($1::uuid[])
       and e.kind in ('new', 'exam')`,
    [learners.map((learner) => learner.id)],
  );
  const grouped = new Map<string, Record<string, unknown>[]>();
  for (const row of facts) {
    const id = String(row.learner_id);
    const list = grouped.get(id) ?? [];
    list.push(row);
    grouped.set(id, list);
  }
  return learners.map((learner) => {
    const parsed = levelFacts(grouped.get(learner.id) ?? []);
    return {
      ...learner,
      level: assessLevel({
        history: parsed.history,
        exams: parsed.exams,
        tiers: catalog.byEstablishment.get(learner.establishmentId) ?? [],
        passMin: catalog.passMin.get(learner.establishmentId) ?? 4,
      }),
    };
  });
}

export async function fetchProfile(db: Db, userId: string): Promise<Profile | null> {
  const rows = await db.query(
    `select id, establishment_id, role, full_name, full_name_ar, phone, active from profiles_directory where id = $1`,
    [userId],
  );
  return rows[0] ? profileOf(rows[0]) : null;
}

export async function fetchEstablishment(db: Db, id: string): Promise<Establishment | null> {
  const rows = await db.query(
    `select id, name, name_ar, city, timezone, currency, riwayah, active, logo_path, motto from establishments where id = $1`,
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    id: String(row.id),
    name: String(row.name ?? ""),
    nameAr: asText(row.name_ar),
    city: asText(row.city),
    timezone: String(row.timezone),
    currency: String(row.currency),
    riwayah: row.riwayah === "hafs" ? "hafs" : "warsh",
    active: row.active !== false,
    logoPath: row.logo_path === "logo.png" || row.logo_path === "logo.svg" ? String(row.logo_path) : null,
    motto: asText(row.motto),
  };
}

export async function establishmentOf(id: string) {
  return read((db) => fetchEstablishment(db, id));
}

export async function mushafOf(db: Db, establishmentId: string): Promise<Mushaf & { riwayah: Riwayah }> {
  const counts = await db.query<{ number: number; name_ar: string; name_fr: string; ayah_count: number; riwayah: string }>(
    `select s.number, s.name_ar, s.name_fr, c.ayah_count, e.riwayah
     from establishments e
     join quran_verse_counts c on c.riwayah = e.riwayah
     join quran_surahs s on s.number = c.surah
     where e.id = $1
     order by s.number`,
    [establishmentId],
  );
  const reading = counts[0]?.riwayah === "hafs" ? "hafs" : "warsh";
  const surahs = (counts.length === 114 ? counts : SURAHS.map((surah) => ({
    number: surah.number,
    name_ar: surah.nameAr,
    name_fr: surah.nameFr,
    ayah_count: surah.ayahCount,
    riwayah: reading,
  }))).map((row) => ({
    number: Number(row.number),
    nameAr: String(row.name_ar),
    nameFr: String(row.name_fr),
    ayahCount: Number(row.ayah_count),
  }));
  const marks = await db.query<{
    hizb: number;
    thumn: number;
    division: Eighth["division"];
    surah: number;
    ayah: number;
    word_index: number;
    name_ar: string;
    page: number | null;
  }>(
    `select hizb, thumn, division, surah, ayah, word_index, name_ar, page
     from quran_athman
     where riwayah = $1
     order by hizb, thumn`,
    [reading],
  );
  return {
    riwayah: reading,
    surahs,
    eighths: marks.map((row) => ({
      hizb: Number(row.hizb),
      thumn: Number(row.thumn),
      division: row.division,
      surah: Number(row.surah),
      ayah: Number(row.ayah),
      wordIndex: Number(row.word_index),
      nameAr: String(row.name_ar),
      page: row.page == null ? null : Number(row.page),
    })),
  };
}

export async function loadMushaf(establishmentId: string) {
  return read((db) => mushafOf(db, establishmentId));
}

export const loadContext = cache(async () => {
  const locale = await getLocale();
  const t = translate(locale);
  const session = await getSession();
  if (!session) {
    const brand = await getPlatformBrand();
    return { locale, t, session: null, profile: null, establishment: null, brand, today: zonedToday() };
  }
  const data = await withUser(session.userId, async (db) => {
    const profile = await fetchProfile(db, session.userId);
    const establishment = profile?.establishmentId
      ? await fetchEstablishment(db, profile.establishmentId)
      : null;
    const brand = await readBrand(db);
    return { profile, establishment, brand };
  });
  return { locale, t, session, today: zonedToday(data.establishment?.timezone), ...data };
});

export async function requireProfile() {
  const ctx = await loadContext();
  if (!ctx.session || !ctx.profile) redirect("/login");
  if (!ctx.profile.active) redirect("/login?error=inactive");
  if (ctx.profile.establishmentId && (!ctx.establishment || ctx.establishment.active === false)) {
    redirect("/login?error=inactive");
  }
  return ctx as typeof ctx & { session: NonNullable<typeof ctx.session>; profile: Profile };
}

async function read<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const ctx = await requireProfile();
  return withUser(ctx.session.userId, fn);
}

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
    const mushafs = new Map<string, Mushaf | undefined>();
    for (const learner of learners) {
      if (!learner.establishmentId || mushafs.has(learner.establishmentId)) continue;
      mushafs.set(learner.establishmentId, await mushafOf(db, learner.establishmentId));
    }
    for (const learner of learners) {
      const history = byLearner.get(learner.id) ?? [];
      const cells = history.length ? hizbBoard(history, learner.paceDenominator, mushafs.get(learner.establishmentId)) : [];
      result.set(learner.id, cells.filter((cell) => cell.tone === "acquired").length);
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

export async function listSessionIndex() {
  return read(async (db) => {
    const rows = await db.query(
      `select s.id, s.session_date, s.group_id, s.cancelled_at,
              g.name, g.name_ar,
              p.full_name as teacher_name, p.full_name_ar as teacher_name_ar,
              (select count(*) from attendance_marks a where a.session_id = s.id) as marks
       from class_sessions s
       join groups g on g.id = s.group_id
       left join profiles p on p.id = s.teacher_id
       order by s.session_date desc
       limit 200`,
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
      marks: asNumber(row.marks),
    }));
  });
}

export async function groupEstablishmentId(id: string): Promise<string | null> {
  return read(async (db) => {
    const rows = await db.query(`select establishment_id from groups where id = $1`, [id]);
    return rows[0] ? String(rows[0].establishment_id) : null;
  });
}

export async function listTeachers(): Promise<Teacher[]> {
  return read(async (db) => {
    const rows = await db.query(
      `select id, full_name, full_name_ar, phone, active, email, login from (
         select id, full_name, full_name_ar, phone, active,
                private.portal_login_email(id) as email, true as login, duty
         from profiles_directory where role = 'teacher'
         union all
         select id, full_name, full_name_ar, phone, true, email, false, duty
         from center_staff
       ) people
       order by active desc, full_name_ar nulls last, full_name`,
    );
    return rows.map((row) => ({
      id: String(row.id),
      fullName: String(row.full_name ?? ""),
      fullNameAr: asText(row.full_name_ar),
      phone: asText(row.phone),
      email: asText(row.email),
      active: Boolean(row.active),
      login: Boolean(row.login),
      duty: asText(row.duty),
    }));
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

export type SheetLearner = {
  id: string;
  fullName: string;
  fullNameAr: string;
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
  recitations: { on: string; portion: Portion; labelFr: string; labelAr: string; validates: boolean }[];
  todayRevisions: { hizb: number; gradeId: string; comment: string | null }[];
  revisions: { on: string; portion: Portion }[];
  today: {
    kind: string;
    gradeId: string;
    comment: string | null;
    portion: Portion;
  } | null;
};

function portionOf(row: Record<string, unknown>): Portion {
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
      `select l.id, l.establishment_id, l.full_name, l.full_name_ar, l.pace_denominator, am.status as attendance,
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
          `select e.id, e.learner_id, e.evaluated_on, e.kind, e.portion_mode, e.unit_denominator, e.unit_start, e.unit_end, e.unit_parts,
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
    const catalog = await tierCatalog(db);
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
          hizb,
          known: Boolean(item.validates),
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
          progress: history
            .filter((item) => item.kind === "new" && item.validates && (item.portion.mode === "athman" || item.portion.mode === "verse"))
            .map((item) => ({ kind: item.kind, validates: true, portion: item.portion })),
          todayCount: todayRows.length,
          todayPassages: todayRows.map((item) => ({
            kind: item.kind,
            gradeId: item.gradeId,
            comment: item.comment,
            portion: item.portion,
          })),
          recitations: history.map((item) => ({
            on: item.on,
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

export type GradeScale = {
  id: string;
  sortOrder: number;
  value: number;
  labelFr: string;
  labelAr: string;
  validates: boolean;
  active: boolean;
};

export async function listGrades(establishmentId?: string): Promise<GradeScale[]> {
  return read(async (db) => {
    const rows = await db.query(
      `select id, sort_order, value, label_fr, label_ar, validates, active
       from evaluation_grades
       where ($1::uuid is null or establishment_id = $1)
       order by sort_order`,
      [establishmentId ?? null],
    );
    return rows.map((row) => ({
      id: String(row.id),
      sortOrder: asNumber(row.sort_order),
      value: asNumber(row.value),
      labelFr: String(row.label_fr),
      labelAr: String(row.label_ar),
      validates: Boolean(row.validates),
      active: row.active !== false,
    }));
  });
}

export async function levelSettings(establishmentId: string) {
  return read(async (db) => {
    const tiers = await db.query(
      `select id, sort_order, min_hizbs, label_fr, label_ar, active
       from level_tiers where establishment_id = $1 order by sort_order`,
      [establishmentId],
    );
    const settings = await db.query(
      `select pass_min_value, revision_stale_days, redo_ratio_percent, absence_ratio_percent, absence_streak,
              home_revisions_enabled
       from level_settings where establishment_id = $1`,
      [establishmentId],
    );
    const grades = await db.query(
      `select id, value, label_fr, label_ar
       from evaluation_grades where establishment_id = $1 order by sort_order`,
      [establishmentId],
    );
    return {
      passMin: settings[0] ? asNumber(settings[0].pass_min_value) : 4,
      staleDays: settings[0] ? asNumber(settings[0].revision_stale_days) : 30,
      redoPercent: settings[0] ? asNumber(settings[0].redo_ratio_percent) : 30,
      absencePercent: settings[0] ? asNumber(settings[0].absence_ratio_percent) : 30,
      absenceStreak: settings[0] ? asNumber(settings[0].absence_streak) : 3,
      homeRevisions: settings[0] ? settings[0].home_revisions_enabled !== false : true,
      tiers: tiers.map((row) => ({
        id: String(row.id),
        sortOrder: asNumber(row.sort_order),
        minHizbs: asNumber(row.min_hizbs),
        labelFr: String(row.label_fr),
        labelAr: String(row.label_ar),
        active: row.active !== false,
      })),
      grades: grades.map((row) => ({
        id: String(row.id),
        value: asNumber(row.value),
        labelFr: String(row.label_fr),
        labelAr: String(row.label_ar),
      })),
    };
  });
}

export async function learnerRecitations(learnerId: string) {
  return read(async (db) => {
    const rows = await db.query(
      `select e.id, e.evaluated_on, e.kind, e.portion_mode, e.unit_denominator, e.unit_start, e.unit_end, e.unit_parts,
              e.surah_start, e.ayah_start, e.surah_end, e.ayah_end,
              e.cancelled_at, e.cancel_reason, g.label_fr, g.label_ar, g.validates
       from quran_evaluations e
       join evaluation_grades g on g.id = e.grade_id
       where e.learner_id = $1 and e.declared_at_home = false and e.kind in ('new', 'revision')
       order by e.evaluated_on desc, e.created_at desc
       limit 40`,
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
        hizbs: portion.mode === "athman" ? portionHizbs(portion) : [],
        portion,
      };
    });
  });
}

export async function learnerCovering(learnerId: string) {
  const rows = await learnerRecitations(learnerId);
  return rows
    .filter((row) => !row.cancelled && row.kind === "new" && row.validates && (row.portion.mode === "athman" || row.portion.mode === "verse"))
    .map((row) => ({ kind: "new", validates: true, portion: row.portion }));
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

function factOf(row: Record<string, unknown>): EvalFact {
  return {
    id: String(row.id),
    on: asDate(row.evaluated_on) ?? "",
    kind: String(row.kind),
    validates: Boolean(row.validates),
    portion: portionOf(row),
    gradeValue: asNumber(row.value),
    gradeId: String(row.grade_id),
  };
}

const EVAL_SQL = `
  select e.id, e.learner_id, e.evaluated_on, e.kind, e.portion_mode, e.unit_denominator,
         e.unit_start, e.unit_end, e.unit_parts, e.surah_start, e.ayah_start, e.surah_end, e.ayah_end,
         e.comment, e.grade_id, e.declared_at_home, e.home_status, e.cancelled_at,
         g.value, g.validates, g.label_fr, g.label_ar
  from quran_evaluations e
  join evaluation_grades g on g.id = e.grade_id
`;

export type HomeLine = {
  hizb: number;
  on: string;
  known: boolean;
  status: string;
};

function homeLines(rows: Record<string, unknown>[]): HomeLine[] {
  const lines: HomeLine[] = [];
  for (const row of rows) {
    if (row.declared_at_home !== true) continue;
    for (const hizb of athmanHizbs(row)) {
      lines.push({
        hizb,
        on: asDate(row.evaluated_on) ?? "",
        known: Boolean(row.validates),
        status: String(row.home_status ?? "pending"),
      });
    }
  }
  return lines.sort((a, b) => a.on.localeCompare(b.on) || a.hizb - b.hizb);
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
    const learnerRows = await db.query(`${LEARNER_SQL} where l.status = 'active' order by l.full_name_ar`);
    const learners = await attachLevels(db, await attachGroups(db, learnerRows.map(learnerOf)));
    const evaluations = learners.length
      ? await db.query(
          `select e.learner_id, e.evaluated_on, e.kind, e.portion_mode, e.unit_denominator, e.unit_start, e.unit_end, e.unit_parts, g.validates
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
      hizbs: { hizb: number; since: string }[];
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
      const stale = staleHizbs(hizbMemories(facts), today, center.staleDays);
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
      staleDays: rules.staleDays,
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
              (select count(*) from attendance_marks am where am.session_id = s.id and am.status in ('present', 'late'))::int as present,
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

function shiftDate(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export async function unpaidLines(
  db: Db,
  asOf: string,
): Promise<(UnpaidLine & { label: string; labelAr: string; establishmentId: string })[]> {
  const learners = await db.query(`${LEARNER_SQL} order by l.full_name_ar`);
  const mapped = learners.map(learnerOf);
  const allocations = await db.query<PaySlice & { learner_id: string | null; guardian_id: string | null; period_year: number; period_month: number; amount_mad: number }>(
    `select a.learner_id, a.guardian_id, a.period_year, a.period_month, a.amount_mad
     from payment_allocations a
     join payments p on p.id = a.payment_id
     where p.cancelled_at is null`,
  );
  const payments: PaySlice[] = allocations.map((row) => ({
    learnerId: asText(row.learner_id),
    guardianId: asText(row.guardian_id),
    year: asNumber(row.period_year),
    month: asNumber(row.period_month),
    amountMad: asNumber(row.amount_mad),
  }));
  const lines: (UnpaidLine & { label: string; labelAr: string; establishmentId: string })[] = [];
  const households = new Map<string, Learner[]>();
  for (const learner of mapped) {
    if (learner.billingMode === "household" && learner.guardianId) {
      const list = households.get(learner.guardianId) ?? [];
      list.push(learner);
      households.set(learner.guardianId, list);
      continue;
    }
    for (const line of unpaidIndividual({
      learnerId: learner.id,
      monthlyFeeMad: learner.monthlyFeeMad,
      enrollmentDate: learner.enrollmentDate,
      leftOn: learner.leftOn,
      asOf,
      payments,
    })) {
      lines.push({ ...line, label: learner.fullName, labelAr: learner.fullNameAr, establishmentId: learner.establishmentId });
    }
  }
  for (const [guardianId, children] of households) {
    const fee = children[0]?.householdFeeMad ?? 0;
    for (const line of unpaidHousehold({
      guardianId,
      monthlyFeeMad: fee,
      children: children.map((child) => ({ enrollmentDate: child.enrollmentDate, leftOn: child.leftOn })),
      asOf,
      payments,
    })) {
      lines.push({
        ...line,
        label: children[0]?.guardianName ?? "",
        labelAr: children[0]?.guardianNameAr ?? children[0]?.guardianName ?? "",
        establishmentId: children[0]?.establishmentId ?? "",
      });
    }
  }
  return lines;
}

export async function listUnpaid() {
  const ctx = await requireProfile();
  return withUser(ctx.session.userId, (db) => unpaidLines(db, ctx.today.iso));
}

export async function listPayments(): Promise<PaymentRow[]> {
  return read(async (db) => {
    const rows = await db.query(
      `select id, receipt_number, amount_mad, method, paid_on, payer_name, cancelled_at, cancel_reason
       from payments order by paid_on desc, created_at desc limit 40`,
    );
    return rows.map(paymentRow);
  });
}

function paymentRow(row: Record<string, unknown>): PaymentRow {
  return {
    id: String(row.id),
    receiptNumber: String(row.receipt_number),
    amountMad: asNumber(row.amount_mad),
    method: String(row.method) as PaymentRow["method"],
    paidOn: asDate(row.paid_on) ?? "",
    payerName: String(row.payer_name ?? ""),
    cancelled: row.cancelled_at != null,
    cancelReason: asText(row.cancel_reason),
  };
}

export async function paymentsForSubject(filter: { learnerId?: string; guardianId?: string }) {
  return read(async (db) => {
    const rows = await db.query(
      `select distinct p.id, p.receipt_number, p.amount_mad, p.method, p.paid_on, p.payer_name, p.cancelled_at, p.cancel_reason
       from payments p
       left join payment_allocations a on a.payment_id = p.id
       where ($1::uuid is not null and (p.learner_id = $1 or a.learner_id = $1))
          or ($2::uuid is not null and (p.guardian_id = $2 or a.guardian_id = $2))
       order by p.paid_on desc
       limit 40`,
      [filter.learnerId ?? null, filter.guardianId ?? null],
    );
    return rows.map(paymentRow);
  });
}

export async function getReceipt(id: string) {
  return read(async (db) => {
    const payments = await db.query(
      `select p.*, e.name as establishment_name, e.name_ar as establishment_name_ar, e.city, e.logo_path
       from payments p
       join establishments e on e.id = p.establishment_id
       where p.id = $1`,
      [id],
    );
    const payment = payments[0];
    if (!payment) return null;
    const lines = await db.query(
      `select a.period_year, a.period_month, a.amount_mad, a.learner_id, a.guardian_id,
              l.full_name as learner_name, l.full_name_ar as learner_name_ar,
              g.full_name as guardian_name, g.full_name_ar as guardian_name_ar
       from payment_allocations a
       left join learners l on l.id = a.learner_id
       left join guardians g on g.id = a.guardian_id
       where a.payment_id = $1
       order by a.period_year, a.period_month`,
      [id],
    );
    return {
      id: String(payment.id),
      receiptNumber: String(payment.receipt_number),
      amountMad: asNumber(payment.amount_mad),
      method: String(payment.method) as PaymentRow["method"],
      paidOn: asDate(payment.paid_on) ?? "",
      payerName: String(payment.payer_name),
      notes: asText(payment.notes),
      cancelled: payment.cancelled_at != null,
      cancelReason: asText(payment.cancel_reason),
      establishmentName: String(payment.establishment_name),
      establishmentNameAr: asText(payment.establishment_name_ar),
      city: asText(payment.city),
      establishmentId: String(payment.establishment_id),
      logoPath: payment.logo_path === "logo.png" || payment.logo_path === "logo.svg" ? String(payment.logo_path) : null,
      lines: lines.map((row) => ({
        year: asNumber(row.period_year),
        month: asNumber(row.period_month),
        amountMad: asNumber(row.amount_mad),
        label: String(row.learner_name ?? row.guardian_name ?? ""),
        labelAr: String(row.learner_name_ar ?? row.guardian_name_ar ?? row.guardian_name ?? ""),
      })),
    };
  });
}

export async function listDirectors(establishmentId: string) {
  return read(async (db) => {
    const rows = await db.query(
      `select d.id, d.full_name, d.full_name_ar, d.phone, d.active,
              private.portal_login_email(d.id) as email
       from profiles_directory d
       where d.role = 'center_admin' and d.establishment_id = $1
       order by d.active desc, d.full_name`,
      [establishmentId],
    );
    return rows.map((row) => ({
      id: String(row.id),
      fullName: String(row.full_name ?? ""),
      fullNameAr: asText(row.full_name_ar),
      phone: asText(row.phone),
      email: asText(row.email),
      active: Boolean(row.active),
    }));
  });
}

export async function listKinds(establishmentId: string) {
  return read(async (db) => {
    const rows = await db.query(
      `select k.code, k.label_fr, k.label_ar, coalesce(s.active, true) as active,
              s.label_fr as custom_fr, s.label_ar as custom_ar
       from evaluation_kinds k
       left join evaluation_kind_settings s
         on s.code = k.code and s.establishment_id = $1
       order by k.code`,
      [establishmentId],
    );
    return rows.map((row) => ({
      code: String(row.code),
      labelFr: String(row.custom_fr || row.label_fr),
      labelAr: String(row.custom_ar || row.label_ar),
      active: row.active !== false,
    }));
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

export async function getPayment(id: string) {
  return read(async (db) => {
    const payments = await db.query(
      `select id, receipt_number, amount_mad, method, paid_on, payer_name, notes, cancelled_at
       from payments where id = $1`,
      [id],
    );
    const payment = payments[0];
    if (!payment) return null;
    const lines = await db.query(
      `select id, period_year, period_month, amount_mad from payment_allocations where payment_id = $1 order by period_year, period_month`,
      [id],
    );
    return {
      id: String(payment.id),
      receiptNumber: String(payment.receipt_number),
      amountMad: asNumber(payment.amount_mad),
      method: String(payment.method) as "cash" | "transfer",
      paidOn: asDate(payment.paid_on) ?? "",
      payerName: String(payment.payer_name),
      notes: asText(payment.notes),
      cancelled: payment.cancelled_at != null,
      lines: lines.map((row) => ({
        id: String(row.id),
        year: asNumber(row.period_year),
        month: asNumber(row.period_month),
        amountMad: asNumber(row.amount_mad),
      })),
    };
  });
}

export async function listAudit(filter: { actor?: string; day?: string } = {}) {
  const ctx = await requireProfile();
  const zone = ctx.establishment?.timezone || "Africa/Casablanca";
  const actor = filter.actor && /^[0-9a-f-]{36}$/i.test(filter.actor) ? filter.actor : null;
  const on = filter.day && /^\d{4}-\d{2}-\d{2}$/.test(filter.day) ? filter.day : null;
  return read(async (db) => {
    const rows = await db.query(
      `select a.id, a.action, a.entity, a.entity_id, a.created_at, a.summary, a.actor_id,
              p.full_name as actor_name, p.full_name_ar as actor_name_ar
       from audit_log a
       left join profiles p on p.id = a.actor_id
       where ($1::uuid is null or a.actor_id = $1::uuid)
         and ($2::date is null or (a.created_at at time zone $3)::date = $2::date)
       order by a.created_at desc
       limit 400`,
      [actor, on, zone],
    );
    return rows.map((row) => ({
      id: String(row.id),
      action: String(row.action),
      entity: String(row.entity),
      entityId: asText(row.entity_id),
      createdAt: String(row.created_at),
      actorId: asText(row.actor_id),
      actorName: asText(row.actor_name),
      actorNameAr: asText(row.actor_name_ar),
      summary: row.summary,
    }));
  });
}

/** 1.2.4a: names behind the identifiers kept in journal rows, and the people who can appear as authors. */
export async function auditLookups(refs: { learners: string[]; people: string[]; sessions: string[]; groups: string[]; grades: string[] }) {
  return read(async (db) => {
    const learners = refs.learners.length
      ? await db.query(`select id, full_name, full_name_ar from learners where id = any($1::uuid[])`, [refs.learners])
      : [];
    const people = refs.people.length
      ? await db.query(
          `select id, full_name, full_name_ar from profiles_directory where id = any($1::uuid[])
           union all select id, full_name, full_name_ar from guardians where id = any($1::uuid[])`,
          [refs.people],
        )
      : [];
    const sessions = refs.sessions.length
      ? await db.query(`select id, session_date, group_id from class_sessions where id = any($1::uuid[])`, [refs.sessions])
      : [];
    const groupIds = [...new Set([...refs.groups, ...sessions.map((row) => String(row.group_id))])];
    const groups = groupIds.length ? await db.query(`select id, name, name_ar from groups where id = any($1::uuid[])`, [groupIds]) : [];
    const grades = refs.grades.length
      ? await db.query(`select id, label_fr, label_ar from evaluation_grades where id = any($1::uuid[])`, [refs.grades])
      : [];
    const authors = await db.query(
      `select id, full_name, full_name_ar, role from profiles_directory
       where role in ('teacher', 'center_admin') order by role, full_name_ar nulls last, full_name`,
    );
    const person = (row: Record<string, unknown>) => ({ fullName: String(row.full_name ?? ""), fullNameAr: asText(row.full_name_ar) });
    return {
      learners: new Map(learners.map((row) => [String(row.id), person(row)])),
      people: new Map(people.map((row) => [String(row.id), person(row)])),
      sessions: new Map(sessions.map((row) => [String(row.id), { date: asDate(row.session_date) ?? "", groupId: String(row.group_id) }])),
      groups: new Map(groups.map((row) => [String(row.id), { name: String(row.name ?? ""), nameAr: asText(row.name_ar) }])),
      grades: new Map(grades.map((row) => [String(row.id), { labelFr: String(row.label_fr ?? ""), labelAr: String(row.label_ar ?? "") }])),
      authors: authors.map((row) => ({ id: String(row.id), role: String(row.role), ...person(row) })),
    };
  });
}

export async function listEstablishments() {
  return read(async (db) => {
    const rows = await db.query(
      `select e.id, e.name, e.name_ar, e.city, e.phone, e.email, e.riwayah, e.active, e.logo_path, e.motto,
              (select count(*) from learners l where l.establishment_id = e.id and l.status = 'active') as learners,
              (select count(*) from profiles_directory d
                where d.establishment_id = e.id and d.role = 'center_admin' and d.active) as directors,
              (select count(*) from profiles_directory d
                where d.establishment_id = e.id and d.role = 'teacher' and d.active) as teachers
       from establishments e
       order by e.active desc, e.created_at desc`,
    );
    return rows.map((row) => ({
      id: String(row.id),
      name: String(row.name ?? ""),
      nameAr: asText(row.name_ar),
      city: asText(row.city),
      riwayah: (row.riwayah === "hafs" ? "hafs" : "warsh") as "warsh" | "hafs",
      phone: asText(row.phone),
      email: asText(row.email),
      active: row.active !== false,
      learners: asNumber(row.learners),
      directors: asNumber(row.directors),
      teachers: asNumber(row.teachers),
      logoPath: row.logo_path === "logo.png" || row.logo_path === "logo.svg" ? String(row.logo_path) : null,
      motto: asText(row.motto),
    }));
  });
}

export type PortalExam = {
  id: string;
  on: string;
  tierFr: string;
  tierAr: string;
  labelFr: string;
  labelAr: string;
  passed: boolean;
};

export type PortalGrade = {
  id: string;
  on: string;
  kind: "new" | "revision";
  hizbs: string;
  labelFr: string;
  labelAr: string;
  lineFr: string;
  lineAr: string;
};

export type PortalRevision = {
  hizb: number;
  on: string;
  labelFr: string;
  labelAr: string;
  lineFr: string;
  lineAr: string;
};

export type PortalAbsence = {
  date: string;
  groupName: string;
  groupNameAr: string | null;
};

export type PortalPayment = {
  id: string;
  receiptNumber: string;
  amountMad: number;
  paidOn: string;
};

export type PortalCard = {
  learner: Learner;
  exams: PortalExam[];
  grades: PortalGrade[];
  revisions: PortalRevision[];
  home: HomeLine[];
  absences: PortalAbsence[];
  payments: PortalPayment[];
};

function athmanHizbs(row: Record<string, unknown>): number[] {
  if (row.portion_mode !== "athman" || row.unit_start == null || row.unit_end == null) return [];
  const portion = portionOf(row);
  return portion.mode === "athman" ? portionHizbs(portion) : [];
}

function hizbSpan(hizbs: number[]): string {
  if (hizbs.length === 0) return "";
  if (hizbs.length === 1) return String(hizbs[0]);
  return `${hizbs[0]}–${hizbs[hizbs.length - 1]}`;
}

export async function portalCards(): Promise<PortalCard[]> {
  return read(async (db) => {
    const rows = await db.query(`${LEARNER_SQL} order by l.full_name_ar`);
    const learners = await attachLevels(db, await attachGroups(db, rows.map(learnerOf)));
    const cards: PortalCard[] = [];
    for (const learner of learners) {
      const exams = await db.query(
        `select e.id, e.evaluated_on, g.label_fr, g.label_ar, g.value,
                t.label_fr as tier_fr, t.label_ar as tier_ar,
                coalesce(s.pass_min_value, 4) as pass_min
         from quran_evaluations e
         join evaluation_grades g on g.id = e.grade_id
         left join level_tiers t on t.id = e.level_tier_id
         left join level_settings s on s.establishment_id = e.establishment_id
         where e.learner_id = $1 and e.kind = 'exam' and e.cancelled_at is null
         order by e.evaluated_on desc, e.created_at desc`,
        [learner.id],
      );
      const grades = await db.query(
        `select e.id, e.evaluated_on, e.kind, e.portion_mode, e.unit_denominator, e.unit_start, e.unit_end, e.unit_parts,
                e.surah_start, e.ayah_start, e.surah_end, e.ayah_end, g.label_fr, g.label_ar
         from quran_evaluations e
         join evaluation_grades g on g.id = e.grade_id
         where e.learner_id = $1 and e.kind in ('new', 'revision') and e.declared_at_home = false and e.cancelled_at is null
         order by e.evaluated_on desc, e.created_at desc
         limit 6`,
        [learner.id],
      );
      const revisionRows = await db.query(
        `select e.evaluated_on, e.portion_mode, e.unit_denominator, e.unit_start, e.unit_end, e.unit_parts,
                e.surah_start, e.ayah_start, e.surah_end, e.ayah_end, g.label_fr, g.label_ar
         from quran_evaluations e
         join evaluation_grades g on g.id = e.grade_id
         where e.learner_id = $1 and e.kind = 'revision' and e.declared_at_home = false and e.cancelled_at is null
         order by e.evaluated_on desc, e.created_at desc
         limit 200`,
        [learner.id],
      );
      const revisions = new Map<number, PortalRevision>();
      for (const row of revisionRows) {
        const portion = portionOf(row);
        const lineFr = formatRecitation(portion, String(row.label_fr), "fr");
        const lineAr = formatRecitation(portion, String(row.label_ar), "ar");
        const hizbs = portion.mode === "verse" ? [portion.hizb] : athmanHizbs(row);
        for (const hizb of hizbs) {
          if (revisions.has(hizb)) continue;
          revisions.set(hizb, {
            hizb,
            on: asDate(row.evaluated_on) ?? "",
            labelFr: String(row.label_fr),
            labelAr: String(row.label_ar),
            lineFr,
            lineAr,
          });
        }
      }
      const homeRows = await db.query(
        `select e.evaluated_on, e.home_status, e.portion_mode, e.unit_denominator, e.unit_start, e.unit_end, e.unit_parts,
                e.declared_at_home, g.validates
         from quran_evaluations e
         join evaluation_grades g on g.id = e.grade_id
         where e.learner_id = $1 and e.declared_at_home
         order by e.evaluated_on desc, e.created_at desc
         limit 40`,
        [learner.id],
      );
      const absences = await db.query(
        `select s.session_date, n.name, n.name_ar
         from attendance_marks am
         join class_sessions s on s.id = am.session_id
         join lateral private.group_label(s.group_id) n on true
         where am.learner_id = $1 and am.status = 'absent'
         order by s.session_date desc
         limit 8`,
        [learner.id],
      );
      const payments = await db.query(
        `select id, receipt_number, amount_mad, paid_on
         from payments
         where learner_id = $1
            or ($2::uuid is not null and guardian_id = $2 and learner_id is null)
         order by paid_on desc, created_at desc
         limit 8`,
        [learner.id, learner.guardianId],
      );
      cards.push({
        learner,
        exams: exams.map((row) => ({
          id: String(row.id),
          on: asDate(row.evaluated_on) ?? "",
          tierFr: String(row.tier_fr ?? ""),
          tierAr: String(row.tier_ar ?? ""),
          labelFr: String(row.label_fr),
          labelAr: String(row.label_ar),
          passed: asNumber(row.value) >= asNumber(row.pass_min),
        })),
        grades: grades.map((row) => {
          const portion = portionOf(row);
          return {
            id: String(row.id),
            on: asDate(row.evaluated_on) ?? "",
            kind: row.kind === "revision" ? "revision" as const : "new" as const,
            hizbs: hizbSpan(portion.mode === "verse" ? [portion.hizb] : athmanHizbs(row)),
            labelFr: String(row.label_fr),
            labelAr: String(row.label_ar),
            lineFr: formatRecitation(portion, String(row.label_fr), "fr"),
            lineAr: formatRecitation(portion, String(row.label_ar), "ar"),
          };
        }),
        revisions: [...revisions.values()].sort((a, b) => a.hizb - b.hizb),
        home: homeLines(homeRows),
        absences: absences.map((row) => ({
          date: asDate(row.session_date) ?? "",
          groupName: String(row.name ?? ""),
          groupNameAr: asText(row.name_ar),
        })),
        payments: payments.map((row) => ({
          id: String(row.id),
          receiptNumber: String(row.receipt_number),
          amountMad: asNumber(row.amount_mad),
          paidOn: asDate(row.paid_on) ?? "",
        })),
      });
    }
    return cards;
  });
}

export async function learnerPortalAccess(learnerId: string) {
  return read(async (db) => {
    const rows = await db.query(
      `select l.kind::text as kind,
              l.profile_id as learner_profile,
              g.profile_id as guardian_profile,
              lp.active as learner_active,
              gp.active as guardian_active,
              private.portal_login_email(l.profile_id) as learner_email,
              private.portal_login_email(g.profile_id) as guardian_email
       from learners l
       left join guardians g on g.id = l.guardian_id
       left join profiles lp on lp.id = l.profile_id
       left join profiles gp on gp.id = g.profile_id
       where l.id = $1`,
      [learnerId],
    );
    const row = rows[0];
    if (!row) return null;
    const kind = String(row.kind) === "adult" ? "adult" : "child";
    const email = kind === "adult" ? asText(row.learner_email) : asText(row.guardian_email);
    const opened = kind === "adult" ? Boolean(row.learner_profile) : Boolean(row.guardian_profile);
    const profileId = kind === "adult" ? asText(row.learner_profile) : asText(row.guardian_profile);
    const active = kind === "adult" ? row.learner_active !== false : row.guardian_active !== false;
    return { kind, opened, email, profileId, active } as const;
  });
}

export async function listHomeRevisions(learnerId?: string) {
  return read(async (db) => {
    const rows = await db.query(
      `select e.id, e.learner_id, e.evaluated_on, e.home_status, e.declared_at_home,
              e.portion_mode, e.unit_denominator, e.unit_start, e.unit_end, e.unit_parts, g.validates,
              l.full_name, l.full_name_ar
       from quran_evaluations e
       join evaluation_grades g on g.id = e.grade_id
       join learners l on l.id = e.learner_id
       where e.declared_at_home
         and ($1::uuid is null or e.learner_id = $1)
       order by e.evaluated_on desc, e.created_at desc
       limit 40`,
      [learnerId ?? null],
    );
    return rows.flatMap((row) => {
      const line = homeLines([row])[0];
      if (!line) return [];
      return [
        {
          id: String(row.id),
          learnerId: String(row.learner_id),
          fullName: String(row.full_name ?? ""),
          fullNameAr: String(row.full_name_ar),
          ...line,
        },
      ];
    });
  });
}

export async function homeLinkMatches(learnerId: string, hash: string) {
  return read(async (db) => {
    const rows = await db.query(
      `select 1 as ok from home_revision_links where learner_id = $1 and token_hash = $2 and active`,
      [learnerId, hash],
    );
    return rows.length > 0;
  });
}

export async function learnerHomeLink(learnerId: string) {
  return read(async (db) => {
    const rows = await db.query<{ enabled: boolean; active: boolean | null }>(
      `select coalesce(s.home_revisions_enabled, true) as enabled, k.active
       from learners l
       left join level_settings s on s.establishment_id = l.establishment_id
       left join home_revision_links k on k.learner_id = l.id
       where l.id = $1`,
      [learnerId],
    );
    const row = rows[0];
    if (!row) return null;
    return {
      enabled: row.enabled !== false,
      active: row.active == null ? null : Boolean(row.active),
    };
  });
}

export function canManage(role: Role) {
  return role === "center_admin" || role === "super_admin";
}

/** Learners, circles and memberships. Teachers included while platform_flags.teacher_directory is true. */
export function canWriteDirectory(role: Role) {
  return role === "teacher" || canManage(role);
}

/** 1.0.13b dashboard: one month, scoped by RLS (a teacher sees his circles only). */
export async function monthDashboard(month: string) {
  const ctx = await requireProfile();
  const bounds = monthBounds(month);
  const range = bounds.month ? bounds : monthBounds(ctx.today.iso.slice(0, 7));
  return withUser(ctx.session.userId, async (db) => {
    const circles = await db.query(
      `select g.id, g.name, g.name_ar,
              (select count(*) from class_sessions s
                where s.group_id = g.id and s.cancelled_at is null
                  and s.session_date between $1::date and $2::date)::int as sessions,
              (select count(*) from attendance_marks am join class_sessions s on s.id = am.session_id
                where s.group_id = g.id and s.cancelled_at is null and am.status in ('present', 'late')
                  and s.session_date between $1::date and $2::date)::int as presences,
              (select count(*) from attendance_marks am join class_sessions s on s.id = am.session_id
                where s.group_id = g.id and s.cancelled_at is null and am.status = 'absent'
                  and s.session_date between $1::date and $2::date)::int as absences,
              (select count(*) from quran_evaluations e join class_sessions s on s.id = e.session_id
                where s.group_id = g.id and s.cancelled_at is null and e.cancelled_at is null
                  and s.session_date between $1::date and $2::date)::int as recitations
       from groups g
       where g.active
       order by g.name`,
      [range.from, range.to],
    );
    const presence = await presenceFacts(db, range.from, range.to);
    // 1.2.4a: the Séances and Récitations cards of the home open these two lists of the month.
    const sessionRows = await db.query(
      `select s.id, s.session_date, s.group_id, g.name, g.name_ar,
              p.full_name as teacher_name, p.full_name_ar as teacher_name_ar,
              (select count(*) from attendance_marks am where am.session_id = s.id and am.status in ('present', 'late'))::int as present,
              (select count(*) from attendance_marks am where am.session_id = s.id and am.status = 'absent')::int as absent,
              (select count(*) from quran_evaluations e where e.session_id = s.id and e.cancelled_at is null)::int as recitations
       from class_sessions s
       join groups g on g.id = s.group_id and g.active
       left join profiles p on p.id = coalesce(s.teacher_id, g.teacher_id)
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

/** 1.2.3 presence rows of one month: entered, non-cancelled sessions of the learner's active circle while he was a member, outside the centre's rest days. */
async function presenceFacts(db: Db, from: string, to: string, groupId?: string) {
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
