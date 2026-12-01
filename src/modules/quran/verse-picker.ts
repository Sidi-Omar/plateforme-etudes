import type { VersePortion } from "./evaluation";
import type { AyahPoint, Eighth } from "./progress";
import { HIZBS, SURAHS, type Surah } from "./reference";

/** First verse of a hizb, from the centre's mushaf when it has one. */
export function hizbStart(hizb: number, eighths: Eighth[] = []): AyahPoint {
  const mark = eighths.find((item) => item.hizb === hizb && item.thumn === 1);
  if (mark) return { surah: mark.surah, ayah: mark.ayah };
  const fallback = HIZBS[Math.min(Math.max(hizb, 1), 60) - 1];
  return { surah: fallback.startSurah, ayah: fallback.startAyah };
}

function key(point: AyahPoint) {
  return point.surah * 1000 + point.ayah;
}

/** Hizb holding a verse. */
export function hizbOfPoint(point: AyahPoint, eighths: Eighth[] = []): number {
  let found = 1;
  for (let hizb = 1; hizb <= 60; hizb += 1) {
    if (key(hizbStart(hizb, eighths)) <= key(point)) found = hizb;
  }
  return found;
}

export function verseCount(surah: number, surahs: Surah[] = SURAHS): number {
  return surahs.find((item) => item.number === surah)?.ayahCount ?? SURAHS[surah - 1]?.ayahCount ?? 1;
}

/** Verse after a point, crossing into the next surah when the surah ends. */
export function nextVerse(point: AyahPoint, surahs: Surah[] = SURAHS): AyahPoint {
  if (point.ayah < verseCount(point.surah, surahs)) return { surah: point.surah, ayah: point.ayah + 1 };
  if (point.surah < 114) return { surah: point.surah + 1, ayah: 1 };
  return point;
}

/** Surah of a 1.2.2 verse row (no surah stored): the first surah of the hizb where that verse falls inside the hizb. */
export function guessSurah(hizb: number, verse: number, eighths: Eighth[] = [], surahs: Surah[] = SURAHS): number {
  const start = hizbStart(hizb, eighths);
  const end = hizb < 60 ? hizbStart(hizb + 1, eighths) : { surah: 115, ayah: 1 };
  for (let surah = start.surah; surah <= Math.min(end.surah, 114); surah += 1) {
    const point = { surah, ayah: verse };
    if (verse <= verseCount(surah, surahs) && key(point) >= key(start) && key(point) < key(end)) return surah;
  }
  return start.surah;
}

/**
 * Where the « Du verset » picker opens.
 * Last verse recitation of the learner in this hizb: its surah, on the verse after it (or its start when it is to redo).
 * Otherwise the start of the hizb.
 */
export function defaultStart(
  hizb: number,
  last: { portion: VersePortion; validates: boolean } | null,
  eighths: Eighth[] = [],
  surahs: Surah[] = SURAHS,
): AyahPoint {
  if (!last || last.portion.hizb !== hizb) return hizbStart(hizb, eighths);
  const portion = last.portion;
  const surahFrom = portion.surahFrom ?? guessSurah(hizb, portion.verseFrom, eighths, surahs);
  const surahTo = portion.surahTo ?? surahFrom;
  if (!last.validates) return { surah: surahFrom, ayah: portion.verseFrom };
  return nextVerse({ surah: surahTo, ayah: portion.verseTo }, surahs);
}
