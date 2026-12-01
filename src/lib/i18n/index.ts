import ar from "../../../messages/ar.json";
import fr from "../../../messages/fr.json";
import { makeT, type Translator } from "./translate";
import type { Dictionary, Locale } from "./types";

export const dictionaries: Record<Locale, Dictionary> = {
  ar: ar as Dictionary,
  fr: fr as Dictionary,
};

export function translate(locale: Locale): Translator {
  return makeT(dictionaries[locale]);
}

export function direction(locale: Locale): "rtl" | "ltr" {
  return locale === "ar" ? "rtl" : "ltr";
}
