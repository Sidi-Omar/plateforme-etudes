import { cache } from "react";
import { redirect } from "next/navigation";
import { zonedToday } from "@/lib/core/dates";
import type { Db } from "@/lib/db/client";
import { withUser } from "@/lib/db/client";
import { asText } from "@/lib/db/map";
import { getSession } from "@/lib/auth/session";
import { getLocale } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n";
import { getPlatformBrand, readBrand } from "@/server/brand";
import type { Eighth, Mushaf } from "@/modules/quran/progress";
import { SURAHS } from "@/modules/quran/reference";
import type { Establishment, Profile, Riwayah, Role } from "@/lib/types";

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

export async function read<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const ctx = await requireProfile();
  return withUser(ctx.session.userId, fn);
}

export function canManage(role: Role) {
  return role === "center_admin" || role === "super_admin";
}

/** Learners, circles and memberships. Teachers included while platform_flags.teacher_directory is true. */
export function canWriteDirectory(role: Role) {
  return role === "teacher" || canManage(role);
}
