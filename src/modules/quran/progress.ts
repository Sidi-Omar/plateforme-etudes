import { AYAHS_IN_MUSHAF, HIZBS, SURAHS, type Hizb, type Surah } from "./reference";

export type AyahPoint = { surah: number; ayah: number };

export type MemoRangeInput = {
  kind: "new" | "revision";
  unit: "ayah" | "hizb";
  surahStart?: number | null;
  ayahStart?: number | null;
  surahEnd?: number | null;
  ayahEnd?: number | null;
  hizbNumber?: number | null;
  thumnStart?: number | null;
  thumnEnd?: number | null;
};

export type Eighth = {
  hizb: number;
  thumn: number;
  division: "hizb" | "rub" | "nisf" | "thalathat_arba" | "thumn";
  surah: number;
  ayah: number;
  wordIndex: number;
  nameAr: string;
  page: number | null;
};

export type Mushaf = {
  surahs: Surah[];
  eighths: Eighth[];
};

export type ProgressSnapshot = {
  ayahMemorized: number;
  ayahTotal: number;
  hizbsCompleted: number;
  eighthsCompleted: number;
  eighthsTotal: number;
  surahsCompleted: number;
  surahsStarted: number;
  hizbs: { number: number; covered: number; total: number; ratio: number }[];
  surahs: {
    number: number;
    nameAr: string;
    nameFr: string;
    covered: number;
    total: number;
    ratio: number;
  }[];
};

export function compareAyah(a: AyahPoint, b: AyahPoint): number {
  if (a.surah !== b.surah) return a.surah - b.surah;
  return a.ayah - b.ayah;
}

export function ayahKey(point: AyahPoint): string {
  return `${point.surah}:${point.ayah}`;
}

function assertPoint(point: AyahPoint, surahs: Surah[]) {
  const surah = surahs[point.surah - 1];
  if (!surah || !Number.isInteger(point.ayah) || point.ayah < 1 || point.ayah > surah.ayahCount) {
    throw new Error("invalid_ayah");
  }
}

export function eachAyah(start: AyahPoint, end: AyahPoint, surahs: Surah[] = SURAHS): AyahPoint[] {
  if (compareAyah(start, end) > 0) throw new Error("invalid_range");
  const total = surahs.reduce((sum, surah) => sum + surah.ayahCount, 0);
  const out: AyahPoint[] = [];
  let surah = start.surah;
  let ayah = start.ayah;
  while (surah < end.surah || (surah === end.surah && ayah <= end.ayah)) {
    const meta = surahs[surah - 1];
    if (!meta || ayah < 1 || ayah > meta.ayahCount) throw new Error("invalid_ayah");
    out.push({ surah, ayah });
    if (ayah < meta.ayahCount) {
      ayah += 1;
    } else {
      surah += 1;
      ayah = 1;
    }
    if (out.length > total) throw new Error("invalid_range");
  }
  return out;
}

export function hizbAyahs(hizb: Hizb, surahs: Surah[] = SURAHS): AyahPoint[] {
  return eachAyah(
    { surah: hizb.startSurah, ayah: hizb.startAyah },
    { surah: hizb.endSurah, ayah: hizb.endAyah },
    surahs,
  );
}

/** Splits a Hafs hizb into 8 athman by ayah count. Warsh uses the printed eighths instead. */
export function thumnSlices(hizb: Hizb, surahs: Surah[] = SURAHS): AyahPoint[][] {
  const ayahs = hizbAyahs(hizb, surahs);
  const slices: AyahPoint[][] = [];
  for (let index = 0; index < 8; index += 1) {
    const from = Math.floor((index * ayahs.length) / 8);
    const to = Math.floor(((index + 1) * ayahs.length) / 8);
    slices.push(ayahs.slice(from, to));
  }
  return slices;
}

function previousAyah(point: AyahPoint, surahs: Surah[]): AyahPoint {
  if (point.ayah > 1) return { surah: point.surah, ayah: point.ayah - 1 };
  const surah = surahs[point.surah - 2];
  if (!surah) throw new Error("invalid_range");
  return { surah: surah.number, ayah: surah.ayahCount };
}

/** Ayahs of one printed eighth. A verse that starts mid-way is shared with the previous eighth. */
export function eighthSpan(eighths: Eighth[], index: number, surahs: Surah[]): { start: AyahPoint; end: AyahPoint } {
  const current = eighths[index];
  const next = eighths[index + 1];
  const start = { surah: current.surah, ayah: current.ayah };
  if (!next) {
    const last = surahs[surahs.length - 1];
    return { start, end: { surah: last.number, ayah: last.ayahCount } };
  }
  if (next.wordIndex > 1) return { start, end: { surah: next.surah, ayah: next.ayah } };
  return { start, end: previousAyah({ surah: next.surah, ayah: next.ayah }, surahs) };
}

export function resolveMemo(input: MemoRangeInput, mushaf?: Mushaf): { start: AyahPoint; end: AyahPoint } {
  const surahs = mushaf?.surahs ?? SURAHS;
  if (input.unit === "ayah") {
    const start = { surah: Number(input.surahStart), ayah: Number(input.ayahStart) };
    const end = { surah: Number(input.surahEnd), ayah: Number(input.ayahEnd) };
    assertPoint(start, surahs);
    assertPoint(end, surahs);
    if (compareAyah(start, end) > 0) throw new Error("invalid_range");
    return { start, end };
  }

  const number = Number(input.hizbNumber);
  const fromThumn = Number(input.thumnStart);
  const toThumn = Number(input.thumnEnd);
  if (
    !Number.isInteger(number) ||
    !Number.isInteger(fromThumn) ||
    !Number.isInteger(toThumn) ||
    fromThumn < 1 ||
    toThumn > 8 ||
    fromThumn > toThumn
  ) {
    throw new Error("invalid_hizb");
  }

  if (mushaf?.eighths.length) {
    const chosen = mushaf.eighths
      .map((eighth, index) => ({ eighth, index }))
      .filter(({ eighth }) => eighth.hizb === number && eighth.thumn >= fromThumn && eighth.thumn <= toThumn);
    if (chosen.length === 0) throw new Error("invalid_hizb");
    const first = eighthSpan(mushaf.eighths, chosen[0].index, surahs);
    const last = eighthSpan(mushaf.eighths, chosen[chosen.length - 1].index, surahs);
    return { start: first.start, end: last.end };
  }

  const hizb = HIZBS[number - 1];
  if (!hizb) throw new Error("invalid_hizb");
  const chosen = thumnSlices(hizb, surahs)
    .slice(fromThumn - 1, toThumn)
    .flat();
  if (chosen.length === 0) throw new Error("invalid_hizb");
  return { start: chosen[0], end: chosen[chosen.length - 1] };
}

export function computeProgress(logs: MemoRangeInput[], mushaf?: Mushaf): ProgressSnapshot {
  const surahs = mushaf?.surahs ?? SURAHS;
  const eighths = mushaf?.eighths ?? [];
  const covered = new Set<string>();
  for (const log of logs) {
    if (log.kind !== "new") continue;
    try {
      const range = resolveMemo(log, mushaf);
      for (const ayah of eachAyah(range.start, range.end, surahs)) covered.add(ayahKey(ayah));
    } catch {
      // A malformed historical row must not wipe the rest of the progress.
    }
  }

  const hizbs = eighths.length
    ? Array.from({ length: 60 }, (_, index) => {
        const number = index + 1;
        const parts = eighths
          .map((eighth, eighthIndex) => ({ eighth, eighthIndex }))
          .filter(({ eighth }) => eighth.hizb === number);
        const hit = parts.filter(({ eighthIndex }) => {
          const span = eighthSpan(eighths, eighthIndex, surahs);
          return eachAyah(span.start, span.end, surahs).every((ayah) => covered.has(ayahKey(ayah)));
        }).length;
        return { number, covered: hit, total: parts.length, ratio: parts.length === 0 ? 0 : hit / parts.length };
      })
    : HIZBS.map((hizb) => {
        const ayahs = hizbAyahs(hizb, surahs);
        const hit = ayahs.filter((ayah) => covered.has(ayahKey(ayah))).length;
        return {
          number: hizb.number,
          covered: hit,
          total: ayahs.length,
          ratio: ayahs.length === 0 ? 0 : hit / ayahs.length,
        };
      });

  const eighthStates = eighths.length
    ? eighths.map((_, index) => {
        const span = eighthSpan(eighths, index, surahs);
        return eachAyah(span.start, span.end, surahs).every((ayah) => covered.has(ayahKey(ayah)));
      })
    : HIZBS.flatMap((hizb) =>
        thumnSlices(hizb, surahs).map((slice) => slice.every((ayah) => covered.has(ayahKey(ayah)))),
      );

  const surahProgress = surahs.map((surah) => {
    let hit = 0;
    for (let ayah = 1; ayah <= surah.ayahCount; ayah += 1) {
      if (covered.has(ayahKey({ surah: surah.number, ayah }))) hit += 1;
    }
    return {
      number: surah.number,
      nameAr: surah.nameAr,
      nameFr: surah.nameFr,
      covered: hit,
      total: surah.ayahCount,
      ratio: surah.ayahCount === 0 ? 0 : hit / surah.ayahCount,
    };
  });

  return {
    ayahMemorized: covered.size,
    ayahTotal: surahs.reduce((sum, surah) => sum + surah.ayahCount, 0) || AYAHS_IN_MUSHAF,
    hizbsCompleted: hizbs.filter((hizb) => hizb.covered === hizb.total && hizb.total > 0).length,
    eighthsCompleted: eighthStates.filter(Boolean).length,
    eighthsTotal: eighthStates.length,
    surahsCompleted: surahProgress.filter((surah) => surah.covered === surah.total && surah.total > 0).length,
    surahsStarted: surahProgress.filter((surah) => surah.covered > 0).length,
    hizbs,
    surahs: surahProgress,
  };
}
