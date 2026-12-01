import { cookies } from "next/headers";
import { LOCALE_COOKIE } from "@/lib/cookies";
import type { Locale } from "./types";

export async function getLocale(): Promise<Locale> {
  const jar = await cookies();
  const value = jar.get(LOCALE_COOKIE)?.value;
  return value === "fr" ? "fr" : "ar";
}
