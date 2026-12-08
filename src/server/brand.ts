import "server-only";

import { cache } from "react";
import { brandDefaults, type PlatformBrand } from "@/lib/brand";
import { withOwner, type Db } from "@/lib/db/client";
import { cachedPublic } from "./public-cache";

export async function readBrand(db: Db): Promise<PlatformBrand> {
  const rows = await db.query<{
    name_fr: string;
    name_ar: string;
    receipt_prefix: string;
    controller_name: string | null;
    cndp_number: string | null;
  }>(`select name_fr, name_ar, receipt_prefix, controller_name, cndp_number from platform_settings where id`);
  const row = rows[0];
  if (!row?.name_fr || !row.name_ar || !row.receipt_prefix) return brandDefaults();
  return {
    nameFr: String(row.name_fr),
    nameAr: String(row.name_ar),
    receiptPrefix: String(row.receipt_prefix),
    controllerName: row.controller_name ? String(row.controller_name) : "",
    cndpNumber: row.cndp_number ? String(row.cndp_number) : "",
  };
}

/** Public name. The database row wins; env defaults apply only when the row is missing. */
export const getPlatformBrand = cache(async (): Promise<PlatformBrand> => {
  try {
    return await cachedPublic("brand", () => withOwner(readBrand, { read: true }));
  } catch {
    return brandDefaults();
  }
});
