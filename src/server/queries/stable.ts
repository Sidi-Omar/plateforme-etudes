import "server-only";

import { unstable_cache } from "next/cache";
import type { Db } from "@/lib/db/client";
import { asNumber } from "@/lib/db/map";
import { PEDAGOGY_REVALIDATE_SECONDS, pedagogyKey, pedagogyTag } from "@/lib/center-cache";

/**
 * 1.4.2: cached loaders of stable per-centre data. Each query is filtered on the centre id it is cached for and
 * callers check canReadCenter() first (same rule as RLS), so the rows are the same for every reader of that centre.
 * On a miss the query runs on the caller's own connection / transaction (no second connection, no lock wait).
 */
function cachedForCenter<T>(name: string, centerId: string, db: Db, load: (db: Db) => Promise<T>): Promise<T> {
  return unstable_cache(() => load(db), pedagogyKey(name, centerId), {
    tags: [pedagogyTag(centerId)],
    revalidate: PEDAGOGY_REVALIDATE_SECONDS,
  })();
}

export function cachedGradeRows(db: Db, centerId: string) {
  return cachedForCenter("grades", centerId, db, (db) =>
    db.query(
      `select id, sort_order, value, label_fr, label_ar, validates, active
       from evaluation_grades
       where establishment_id = $1
       order by sort_order`,
      [centerId],
    ),
  );
}

export function cachedLevelRows(db: Db, centerId: string) {
  return cachedForCenter("levels", centerId, db, async (db) => ({
    tiers: await db.query(
      `select id, sort_order, min_hizbs, label_fr, label_ar, active
       from level_tiers where establishment_id = $1 order by sort_order`,
      [centerId],
    ),
    settings: await db.query(
      `select pass_min_value, revision_stale_days, redo_ratio_percent, absence_ratio_percent, absence_streak,
              home_revisions_enabled
       from level_settings where establishment_id = $1`,
      [centerId],
    ),
    grades: await db.query(
      `select id, value, label_fr, label_ar
       from evaluation_grades where establishment_id = $1 order by sort_order`,
      [centerId],
    ),
  }));
}

export function cachedKindRows(db: Db, centerId: string) {
  return cachedForCenter("kinds", centerId, db, (db) =>
    db.query(
      `select k.code, k.label_fr, k.label_ar, coalesce(s.active, true) as active,
              s.label_fr as custom_fr, s.label_ar as custom_ar
       from evaluation_kinds k
       left join evaluation_kind_settings s
         on s.code = k.code and s.establishment_id = $1
       order by k.code`,
      [centerId],
    ),
  );
}

/** Active level tiers + pass mark of one centre (the tier catalogue used to assess each learner's level). */
export function cachedTierCatalog(db: Db, centerId: string) {
  return cachedForCenter("tier-catalog", centerId, db, async (db) => {
    const tiers = await db.query(
      `select id, sort_order, min_hizbs, label_fr, label_ar
       from level_tiers
       where active and establishment_id = $1
       order by min_hizbs, sort_order`,
      [centerId],
    );
    const settings = await db.query(`select pass_min_value from level_settings where establishment_id = $1`, [centerId]);
    return {
      tiers: tiers.map((row) => ({
        id: String(row.id),
        sortOrder: asNumber(row.sort_order),
        minHizbs: asNumber(row.min_hizbs),
        labelFr: String(row.label_fr),
        labelAr: String(row.label_ar),
      })),
      passMin: settings[0] ? asNumber(settings[0].pass_min_value) : null,
    };
  });
}
