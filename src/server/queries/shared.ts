import type { Db } from "@/lib/db/client";
import { asDate, asNumber, asText } from "@/lib/db/map";
import { parsePace, type EvalFact, type Portion } from "@/modules/quran/evaluation";
import { assessLevel, type LevelTier } from "@/modules/quran/levels";
import { acquiredHizbCount } from "@/modules/quran/board";
import { parseAcquiredDirection, parseAcquiredHizbs, priorCovering } from "@/modules/quran/prior";
import type { Mushaf } from "@/modules/quran/progress";
import type { Learner } from "@/lib/types";
import { canReadCenter } from "@/lib/center-cache";
import { mushafOf, requireProfile } from "./context";
import { portionOf } from "./sessions";
import { cachedTierCatalog } from "./stable";

export function learnerOf(row: Record<string, unknown>): Learner {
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
    acquiredHizbs: row.acquired_hizbs == null ? null : asNumber(row.acquired_hizbs),
    acquiredDirection: row.acquired_direction === "asc" ? "asc" : "desc",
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

export const LEARNER_SQL = `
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

export async function attachGroups(db: Db, learners: Learner[]) {
  if (learners.length === 0) return learners;
  const rows = await db.query<{ learner_id: string; id: string; name: string; name_ar: string | null }>(
    `select gm.learner_id, gr.id, gr.name, gr.name_ar
     from group_members gm
     join groups gr on gr.id = gm.group_id
     where gm.left_on is null and gm.learner_id = any($1::uuid[])`,
    [learners.map((learner) => learner.id)],
  );
  const byLearner = new Map<string, { id: string; name: string; nameAr: string | null }[]>();
  for (const row of rows) {
    const list = byLearner.get(String(row.learner_id)) ?? [];
    list.push({ id: String(row.id), name: String(row.name ?? ""), nameAr: asText(row.name_ar) });
    byLearner.set(String(row.learner_id), list);
  }
  return learners.map((learner) => ({ ...learner, groups: byLearner.get(learner.id) ?? [] }));
}

export async function tierCatalog(db: Db) {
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

/**
 * 1.4.2: tier catalogue of the given centres from the per-centre cache when the reader may see every one of them
 * (same rule as RLS); otherwise the former RLS query, unchanged.
 */
async function tierCatalogFor(db: Db, centerIds: string[]) {
  const ctx = await requireProfile();
  if (!centerIds.every((id) => canReadCenter(ctx.profile, id))) return tierCatalog(db);
  const byEstablishment = new Map<string, LevelTier[]>();
  const passMin = new Map<string, number>();
  for (const id of centerIds) {
    const entry = await cachedTierCatalog(db, id);
    if (entry.tiers.length) byEstablishment.set(id, entry.tiers);
    if (entry.passMin != null) passMin.set(id, entry.passMin);
  }
  return { byEstablishment, passMin };
}

export function levelFacts(rows: Record<string, unknown>[]) {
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

/** 1.4.2: works on any row carrying an id and a centre (the learners overview passes light rows). */
export async function attachLevels<T extends Pick<Learner, "id" | "establishmentId">>(
  db: Db,
  learners: T[],
): Promise<(T & { level: Learner["level"] })[]> {
  if (learners.length === 0) return [];
  const catalog = await tierCatalogFor(db, [...new Set(learners.map((learner) => learner.establishmentId))]);
  const ids = learners.map((learner) => learner.id);
  const facts = await db.query(
    `select e.learner_id, e.evaluated_on, e.kind, e.portion_mode, e.unit_denominator, e.unit_start, e.unit_end, e.unit_parts,
            e.surah_start, e.ayah_start, e.surah_end, e.ayah_end, e.declared_at_home,
            g.value as grade_value, g.validates, e.level_tier_id, e.cancelled_at
     from quran_evaluations e
     join evaluation_grades g on g.id = e.grade_id
     where e.learner_id = any($1::uuid[])
       and e.kind in ('new', 'exam')`,
    [ids],
  );
  const declared = new Map(
    (await db.query(`select id, acquired_hizbs, acquired_direction from learners where id = any($1::uuid[])`, [ids])).map((row) => [
      String(row.id),
      row,
    ]),
  );
  const mushafs = new Map<string, Mushaf | undefined>();
  for (const learner of learners) {
    if (!learner.establishmentId || mushafs.has(learner.establishmentId)) continue;
    mushafs.set(learner.establishmentId, await mushafOf(db, learner.establishmentId).catch(() => undefined));
  }
  const grouped = new Map<string, Record<string, unknown>[]>();
  for (const row of facts) {
    const id = String(row.learner_id);
    const list = grouped.get(id) ?? [];
    list.push(row);
    grouped.set(id, list);
  }
  return learners.map((learner) => {
    const rows = grouped.get(learner.id) ?? [];
    const parsed = levelFacts(rows);
    const prior = declared.get(learner.id);
    return {
      ...learner,
      level: assessLevel({
        history: parsed.history,
        exams: parsed.exams,
        tiers: catalog.byEstablishment.get(learner.establishmentId) ?? [],
        passMin: catalog.passMin.get(learner.establishmentId) ?? 4,
        hizbs: memorizedHizbCount(rows, prior?.acquired_hizbs, prior?.acquired_direction, mushafs.get(learner.establishmentId)),
      }),
    };
  });
}

/**
 * 1.5.4: memorized hizbs from raw evaluation rows + the hizbs declared at enrolment, with the same rule as the
 * learners list « Avancement » and the 60-hizb map (validated new recitations in eighths or verses, not cancelled,
 * not declared at home).
 */
export function memorizedHizbCount(
  rows: Record<string, unknown>[],
  acquiredHizbs: unknown,
  acquiredDirection: unknown,
  mushaf?: Mushaf,
): number {
  const covering = [
    ...priorCovering(parseAcquiredHizbs(acquiredHizbs), parseAcquiredDirection(acquiredDirection)),
    ...rows
      .filter(
        (row) =>
          String(row.kind) === "new" &&
          Boolean(row.validates) &&
          !row.cancelled_at &&
          row.declared_at_home !== true &&
          (row.portion_mode === "athman" || row.portion_mode === "verse"),
      )
      .map((row) => ({ kind: "new", validates: true, portion: portionOf(row) })),
  ];
  return acquiredHizbCount(covering, mushaf);
}

export function factOf(row: Record<string, unknown>): EvalFact {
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

export const EVAL_SQL = `
  select e.id, e.learner_id, e.evaluated_on, e.kind, e.portion_mode, e.unit_denominator,
         e.unit_start, e.unit_end, e.unit_parts, e.surah_start, e.ayah_start, e.surah_end, e.ayah_end,
         e.comment, e.grade_id, e.declared_at_home, e.home_status, e.cancelled_at,
         g.value, g.validates, g.label_fr, g.label_ar
  from quran_evaluations e
  join evaluation_grades g on g.id = e.grade_id
`;
