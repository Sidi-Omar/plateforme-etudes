import type { Locale } from "@/lib/i18n/types";
import { absoluteUnits, type AthmanPortion, type AyahPortion, type Portion, type VersePortion } from "./evaluation";
import { shortHizbNameAr } from "./hizb-names";
import { HIZBS, surahByNumber } from "./reference";
import { resolveMemo, type MemoRangeInput, type Mushaf } from "./progress";
import { guessSurah } from "./verse-picker";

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

/** Part of a recitation: Warsh name + position (same wording everywhere). */
export function formatRecitationPart(portion: Portion, locale: Locale = "fr"): string {
  return formatHizbPosition(portion, locale);
}

/** Recitation line: position with the Warsh name, then the grade. */
export function formatRecitation(portion: Portion, grade: string, locale: Locale = "fr"): string {
  const label = locale === "ar" ? (CANONICAL_GRADE_AR[grade] ?? grade) : grade;
  const separator = locale === "ar" ? "، " : ", ";
  return `${formatRecitationPart(portion, locale)}${separator}${label}`;
}

/** « الحزب 53 (قال فما خطبكم) » — Warsh name in parentheses when it is known. */
function hizbWithName(hizb: number, locale: Locale): string {
  const name = shortHizbNameAr(hizb);
  if (locale === "ar") return name ? `الحزب ${hizb} (${name})` : `الحزب ${hizb}`;
  return name ? `Hizb ${hizb} (${name})` : `Hizb ${hizb}`;
}

function halfLabel(local: number, locale: Locale): { eighth: number; half: string } {
  const eighth = Math.ceil(local / 2);
  const first = local % 2 === 1;
  return {
    eighth,
    half: locale === "ar" ? (first ? "الأول" : "الثاني") : first ? "1re moitié" : "2e moitié",
  };
}

function formatPositionAthman(portion: AthmanPortion, locale: Locale): string {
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
  const joiner = locale === "ar" ? " · " : " · ";
  return [...grouped.entries()]
    .map(([hizb, locals]) => {
      const head = hizbWithName(hizb, locale);
      if (portion.denominator === 1) return head;
      if (portion.denominator === 16) {
        const parts = locals.map((local) => {
          const { eighth, half } = halfLabel(local, locale);
          return locale === "ar" ? `نصف ثمن ${eighth} (${half})` : `huitième ${eighth} (${half})`;
        });
        const joined = locale === "ar" ? parts.join(" و") : parts.join(", ");
        return locale === "ar" ? `${head}، ${joined}` : `${head}, ${joined}`;
      }
      if (locale === "ar") return `${head}، ${arabicCut(portion.denominator)} ${arabicPartNumbers(locals)}`;
      const cut = cutLabel(portion.denominator);
      const numbers = locals.map((local) => `n°${local}`).join(", ");
      return `${head}, ${cut} ${numbers}`;
    })
    .join(joiner);
}

/** « (سورة النبأ) » — Arabic name in Arabic, French name otherwise. */
function surahTag(number: number, locale: Locale): string {
  const surah = surahByNumber(number);
  if (!surah) return "";
  return locale === "ar" ? `(سورة ${surah.nameAr})` : `(sourate ${surah.nameFr})`;
}

function verseEnds(portion: VersePortion | AyahPortion): {
  hizb: number;
  fromSurah: number;
  toSurah: number;
  from: number;
  to: number;
} {
  if (portion.mode === "ayah") {
    return {
      hizb: hizbOfAyah(portion.surahStart, portion.ayahStart),
      fromSurah: portion.surahStart,
      toSurah: portion.surahEnd,
      from: portion.ayahStart,
      to: portion.ayahEnd,
    };
  }
  return {
    hizb: portion.hizb,
    fromSurah: portion.surahFrom ?? guessSurah(portion.hizb, portion.verseFrom),
    toSurah: portion.surahTo ?? guessSurah(portion.hizb, portion.verseTo),
    from: portion.verseFrom,
    to: portion.verseTo,
  };
}

/**
 * Verse span with the Warsh hizb and the surah name.
 * « الحزب 59 (عم يتساءلون عن)، (سورة النبأ) من الآية 1 إلى الآية 30 ».
 * A span that crosses surahs names both.
 */
function formatVersePosition(portion: VersePortion | AyahPortion, locale: Locale): string {
  const { hizb, fromSurah, toSurah, from, to } = verseEnds(portion);
  const head = hizbWithName(hizb, locale);
  const startTag = surahTag(fromSurah, locale);
  const same = fromSurah === toSurah;
  const endTag = same ? "" : surahTag(toSurah, locale);
  if (locale === "ar") {
    const tail = same
      ? [startTag, `من الآية ${from} إلى الآية ${to}`].filter(Boolean).join(" ")
      : [startTag, `من الآية ${from} إلى`, endTag, `الآية ${to}`].filter(Boolean).join(" ");
    return `${head}، ${tail}`;
  }
  const tail = same
    ? [startTag, `du verset ${from} au verset ${to}`].filter(Boolean).join(" ")
    : [startTag, `du verset ${from} à`, endTag, `verset ${to}`].filter(Boolean).join(" ");
  return `${head}, ${tail}`;
}

/**
 * Position the teacher sees (saisie and learner sheet).
 * Example: « الحزب 53 (قال فما خطبكم)، نصف ثمن 3 (الأول) ».
 * A verse span also names the surah: « الحزب 59 (عم يتساءلون عن)، (سورة النبأ) من الآية 1 إلى الآية 30 ».
 */
export function formatHizbPosition(portion: Portion, locale: Locale = "fr"): string {
  if (portion.mode === "verse" || portion.mode === "ayah") return formatVersePosition(portion, locale);
  return formatPositionAthman(portion, locale);
}

