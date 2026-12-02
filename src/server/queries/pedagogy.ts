import { asNumber } from "@/lib/db/map";
import { canReadCenter } from "@/lib/center-cache";
import { read, requireProfile } from "./context";
import { cachedGradeRows, cachedKindRows, cachedLevelRows } from "./stable";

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
  const ctx = await requireProfile();
  // 1.4.2: one centre's scale comes from the per-centre cache (revalidated by every grade save).
  const useCache = Boolean(establishmentId && canReadCenter(ctx.profile, establishmentId));
  return read(async (db) => {
    const rows = useCache ? await cachedGradeRows(db, establishmentId as string) : await db.query(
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
  const ctx = await requireProfile();
  const useCache = canReadCenter(ctx.profile, establishmentId);
  return read(async (db) => {
    const cached = useCache ? await cachedLevelRows(db, establishmentId) : null;
    const tiers = cached ? cached.tiers : await db.query(
      `select id, sort_order, min_hizbs, label_fr, label_ar, active
       from level_tiers where establishment_id = $1 order by sort_order`,
      [establishmentId],
    );
    const settings = cached ? cached.settings : await db.query(
      `select pass_min_value, revision_stale_days, redo_ratio_percent, absence_ratio_percent, absence_streak,
              home_revisions_enabled
       from level_settings where establishment_id = $1`,
      [establishmentId],
    );
    const grades = cached ? cached.grades : await db.query(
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

export async function listKinds(establishmentId: string) {
  const ctx = await requireProfile();
  const useCache = canReadCenter(ctx.profile, establishmentId);
  return read(async (db) => {
    const rows = useCache ? await cachedKindRows(db, establishmentId) : await db.query(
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
