import type { Portion, VersePortion } from "./evaluation";
import {
  ayahKey,
  compareAyah,
  eachAyah,
  eighthSpan,
  thumnSlices,
  type AyahPoint,
  type Mushaf,
} from "./progress";
import { HIZBS, SURAHS, type Surah } from "./reference";
import { guessSurah } from "./verse-picker";

type Covering = { kind: string; validates: boolean; portion: Portion };

function surahsOf(mushaf?: Mushaf): Surah[] {
  return mushaf?.surahs?.length ? mushaf.surahs : SURAHS;
}

function thumnAyahs(hizb: number, thumn: number, mushaf?: Mushaf): AyahPoint[] {
  const surahs = surahsOf(mushaf);
  const eighths = mushaf?.eighths ?? [];
  if (eighths.length > 0) {
    const index = eighths.findIndex((eighth) => eighth.hizb === hizb && eighth.thumn === thumn);
    if (index < 0) return [];
    const span = eighthSpan(eighths, index, surahs);
    return eachAyah(span.start, span.end, surahs);
  }
  const meta = HIZBS[hizb - 1];
  return meta ? (thumnSlices(meta, surahs)[thumn - 1] ?? []) : [];
}

/** First half of a thumn keeps the extra verse when the count is odd. */
export function splitThumn(ayahs: AyahPoint[]): [AyahPoint[], AyahPoint[]] {
  const mid = Math.ceil(ayahs.length / 2);
  return [ayahs.slice(0, mid), ayahs.slice(mid)];
}

function sixteenthParts(mushaf?: Mushaf): { sixteenth: number; ayahs: AyahPoint[] }[] {
  const parts: { sixteenth: number; ayahs: AyahPoint[] }[] = [];
  for (let hizb = 1; hizb <= 60; hizb += 1) {
    for (let thumn = 1; thumn <= 8; thumn += 1) {
      const [first, second] = splitThumn(thumnAyahs(hizb, thumn, mushaf));
      [first, second].forEach((ayahs, half) => {
        if (ayahs.length === 0) return;
        const local = (thumn - 1) * 2 + half + 1;
        parts.push({ sixteenth: (hizb - 1) * 16 + local, ayahs });
      });
    }
  }
  return parts;
}

function verseAyahs(portion: VersePortion, mushaf?: Mushaf): AyahPoint[] {
  const surahs = surahsOf(mushaf);
  const eighths = mushaf?.eighths ?? [];
  const fromSurah = portion.surahFrom ?? guessSurah(portion.hizb, portion.verseFrom, eighths, surahs);
  const toSurah = portion.surahTo ?? guessSurah(portion.hizb, portion.verseTo, eighths, surahs);
  const start = { surah: fromSurah, ayah: portion.verseFrom };
  const end = { surah: toSurah, ayah: portion.verseTo };
  if (compareAyah(start, end) > 0) return [];
  try {
    return eachAyah(start, end, surahs);
  } catch {
    return [];
  }
}

/**
 * Sixteenths whose every verse was recited.
 * A quarter is four of these, an eighth is two. A partial part does not count.
 * Successive validating new ranges add up. « À refaire » does not.
 */
export function sixteenthsFromVerses(history: Covering[], mushaf?: Mushaf): number[] {
  const recited = new Set<string>();
  for (const item of history) {
    if (item.kind !== "new" || !item.validates || item.portion.mode !== "verse") continue;
    for (const ayah of verseAyahs(item.portion, mushaf)) recited.add(ayahKey(ayah));
  }
  if (recited.size === 0) return [];
  const covered: number[] = [];
  for (const part of sixteenthParts(mushaf)) {
    if (part.ayahs.every((ayah) => recited.has(ayahKey(ayah)))) covered.push(part.sixteenth);
  }
  return covered;
}
