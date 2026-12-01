import type { Locale } from "@/lib/i18n/types";

/** Texte d'un nom : null, undefined, "" ou blancs => "" (jamais la chaîne "null"). */
function clean(value: string | null | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Nom à afficher selon la langue. Si le nom de la langue demandée est vide,
 * on bascule sur l'autre langue (fr -> ar, ar -> fr).
 */
export function displayName(
  person: { fullName?: string | null; fullNameAr?: string | null; name?: string | null; nameAr?: string | null },
  locale: Locale,
): string {
  const arabic = clean(person.fullNameAr) || clean(person.nameAr);
  const latin = clean(person.fullName) || clean(person.name);
  if (locale === "ar") return arabic || latin;
  return latin || arabic;
}
