"use client";

import { createContext, useContext } from "react";
import { makeT, type Translator } from "./translate";
import type { Dictionary, Locale } from "./types";

const I18nContext = createContext<{ locale: Locale; t: Translator } | null>(null);

export function I18nProvider({
  locale,
  dict,
  children,
}: {
  locale: Locale;
  dict: Dictionary;
  children: React.ReactNode;
}) {
  const t = makeT(dict);
  return <I18nContext.Provider value={{ locale, t }}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside I18nProvider");
  return value;
}
