import type { Locale } from "@/lib/i18n/types";

export type PlatformBrand = {
  nameFr: string;
  nameAr: string;
  receiptPrefix: string;
  controllerName: string;
  cndpNumber: string;
};

export const DEFAULT_PLATFORM_NAME_FR = "Plateforme Études";
export const DEFAULT_PLATFORM_NAME_AR = "منصة الدراسات";
export const DEFAULT_RECEIPT_PREFIX = "ETUDES";

/** Built-in defaults, overridden by env when the database row is absent. */
export function brandDefaults(): PlatformBrand {
  return {
    nameFr: cleanName(process.env.PLATFORM_NAME_FR) || DEFAULT_PLATFORM_NAME_FR,
    nameAr: cleanName(process.env.PLATFORM_NAME_AR) || DEFAULT_PLATFORM_NAME_AR,
    receiptPrefix: normalizeReceiptPrefix(process.env.PLATFORM_RECEIPT_PREFIX) || DEFAULT_RECEIPT_PREFIX,
    controllerName: "",
    cndpNumber: "",
  };
}

export function brandLabel(brand: PlatformBrand, locale: Locale): string {
  return locale === "ar" ? brand.nameAr : brand.nameFr;
}

export function normalizeReceiptPrefix(value: string | undefined | null): string | null {
  if (!value) return null;
  const prefix = value.trim().toUpperCase();
  if (!/^[A-Z0-9]{2,12}$/.test(prefix)) return null;
  return prefix;
}

function cleanName(value: string | undefined): string | null {
  const name = value?.trim() ?? "";
  if (!name || name.length > 80) return null;
  return name;
}
