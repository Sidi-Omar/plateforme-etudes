import type { Locale } from "@/lib/i18n/types";
import { absoluteUnits, type AthmanPortion, type Portion } from "./evaluation";
import { HIZBS, surahByNumber } from "./reference";
import { resolveMemo, type MemoRangeInput, type Mushaf } from "./progress";

/** Keeps "1–7" from rendering as "7–1" inside an Arabic RTL paragraph. */
function ltr(value: string): string {
  return `\u2066${value}\u2069`;
}

export function formatMemo(input: MemoRangeInput, locale: Locale, mushaf?: Mushaf): string {
  try {
    const range = resolveMemo(input, mushaf);
    const start = mushaf?.surahs[range.start.surah - 1] ?? surahByNumber(range.start.surah);
    const end = mushaf?.surahs[range.end.surah - 1] ?? surahByNumber(range.end.surah);
    const startName = locale === "ar" ? start?.nameAr : start?.nameFr;
    const endName = locale === "ar" ? end?.nameAr : end?.nameFr;
    const ayahs = ltr(`${range.start.ayah}–${range.end.ayah}`);
    const span =
      range.start.surah === range.end.surah
        ? `${startName} ${ayahs}`
        : locale === "ar"
          ? `${startName} ${ltr(String(range.start.ayah))} إلى ${endName} ${ltr(String(range.end.ayah))}`
          : `${startName} ${range.start.ayah} → ${endName} ${range.end.ayah}`;
    if (input.unit === "hizb") {
      const thumns = ltr(`${input.thumnStart}–${input.thumnEnd}`);
      const hizb =
        locale === "ar"
          ? `الحزب ${ltr(String(input.hizbNumber))}، الثمن ${thumns}`
          : `Hizb ${input.hizbNumber}, thumn ${input.thumnStart}–${input.thumnEnd}`;
      return `${hizb} (${span})`;
    }
    return span;
  } catch {
    return locale === "ar" ? "مرور غير صالح" : "Passage invalide";
  }
}

function cutLabel(denominator: number): "1/16" | "1/8" | "1/4" | "1/2" | "1" {
  if (denominator === 16) return "1/16";
  if (denominator === 4) return "1/4";
  if (denominator === 2) return "1/2";
  if (denominator === 1) return "1";
  return "1/8";
}

/** Client wording for the three canonical grades. Other labels stay as given. */
const CANONICAL_GRADE_AR: Record<string, string> = {
  Bien: "جيد",
  "Très bien": "جيد جدا",
  "À refaire": "يعاد",
};

function arabicCut(denominator: number): string {
  if (denominator === 16) return "نصف ثمن";
  if (denominator === 4) return "ربع";
  if (denominator === 2) return "نصف";
  if (denominator === 1) return "";
  return "ثمن";
}

/** « 2 و4 » and « 2 و4 و6 »: waw is glued to the following number. */
function arabicPartNumbers(locals: number[]): string {
  return locals.join(" و");
}

/**
 * Grade printed on the history line.
 * Canonical French labels use the client wording. Any other grade keeps the
 * Arabic label already stored, or the French label when none is stored.
 */
export function recitationGrade(labelFr: string, labelAr: string, locale: Locale): string {
  if (locale !== "ar") return labelFr;
  return CANONICAL_GRADE_AR[labelFr] ?? (labelAr.trim() || labelFr);
}

function hizbOfAyah(surah: number, ayah: number): number {
  const point = surah * 1000 + ayah;
  const found = HIZBS.find((hizb) => {
    const start = hizb.startSurah * 1000 + hizb.startAyah;
    const end = hizb.endSurah * 1000 + hizb.endAyah;
    return point >= start && point <= end;
  });
  return found?.number ?? 1;
}

/** Part of a recitation, always with its number or its verses. */
export function formatRecitationPart(portion: Portion, locale: Locale = "fr"): string {
  if (portion.mode === "verse" || portion.mode === "ayah") {
    const hizb = portion.mode === "verse" ? portion.hizb : hizbOfAyah(portion.surahStart, portion.ayahStart);
    const from = portion.mode === "verse" ? portion.verseFrom : portion.ayahStart;
    const to = portion.mode === "verse" ? portion.verseTo : portion.ayahEnd;
    if (locale === "ar") {
      return `الحزب ${hizb}، من الآية ${from} إلى الآية ${to}`;
    }
    return `Hizb ${hizb}, du verset ${from} au verset ${to}`;
  }
  return formatAthman(portion, locale);
}

function formatAthman(portion: AthmanPortion, locale: Locale): string {
  const cut = cutLabel(portion.denominator);
  const grouped = new Map<number, number[]>();
  for (const unit of absoluteUnits(portion)) {
    const hizb = Math.floor((unit - 1) / portion.denominator) + 1;
    const local = ((unit - 1) % portion.denominator) + 1;
    const locals = grouped.get(hizb) ?? [];
    if (!locals.includes(local)) locals.push(local);
    grouped.set(hizb, locals);
  }
  if (grouped.size === 0) {
    const hizb = Math.floor((Math.max(portion.start, 1) - 1) / portion.denominator) + 1;
    const local = ((Math.max(portion.start, 1) - 1) % portion.denominator) + 1;
    grouped.set(hizb, [local]);
  }
  return [...grouped.entries()]
    .map(([hizb, locals]) => {
      if (portion.denominator === 1) return locale === "ar" ? `الحزب ${hizb}` : `Hizb ${hizb}`;
      if (locale === "ar") return `الحزب ${hizb}، ${arabicCut(portion.denominator)} ${arabicPartNumbers(locals)}`;
      const numbers = locals.map((local) => `n°${local}`).join(", ");
      return `Hizb ${hizb}, ${cut} ${numbers}`;
    })
    .join(" · ");
}

/** Exact line: « Hizb 50, 1/8 n°3, Bien » or « Hizb 50, du verset 5 au verset 20, Bien ». */
export function formatRecitation(portion: Portion, grade: string, locale: Locale = "fr"): string {
  const label = locale === "ar" ? (CANONICAL_GRADE_AR[grade] ?? grade) : grade;
  const separator = locale === "ar" ? "، " : ", ";
  return `${formatRecitationPart(portion, locale)}${separator}${label}`;
}
