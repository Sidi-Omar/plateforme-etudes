import { describe, expect, it } from "vitest";
import warsh from "./warsh.json";
import { HIZBS, SURAHS } from "./reference";
import {
  ayahKey,
  computeProgress,
  eachAyah,
  eighthSpan,
  hizbAyahs,
  resolveMemo,
  thumnSlices,
  type Eighth,
  type Mushaf,
} from "./progress";

const warshMushaf: Mushaf = {
  surahs: SURAHS.map((surah, index) => ({ ...surah, ayahCount: warsh.surahCounts[index] })),
  eighths: warsh.eighths as Eighth[],
};

describe("quran progress", () => {
  it("covers the mushaf exactly once across the 60 hizbs", () => {
    const seen = new Set<string>();
    for (const hizb of HIZBS) {
      const slices = thumnSlices(hizb);
      expect(slices).toHaveLength(8);
      for (const slice of slices) expect(slice.length).toBeGreaterThan(0);
      for (const ayah of hizbAyahs(hizb)) {
        const key = ayahKey(ayah);
        expect(seen.has(key)).toBe(false);
        seen.add(key);
      }
    }
    expect(seen.size).toBe(6236);
    expect(HIZBS[0]).toMatchObject({ startSurah: 1, startAyah: 1, endSurah: 2, endAyah: 74 });
    expect(HIZBS[59]).toMatchObject({ startSurah: 87, startAyah: 1, endSurah: 114, endAyah: 6 });
  });

  it("counts a new ayah range once, including when logs overlap", () => {
    const progress = computeProgress([
      { kind: "new", unit: "ayah", surahStart: 1, ayahStart: 1, surahEnd: 1, ayahEnd: 7 },
      { kind: "new", unit: "ayah", surahStart: 1, ayahStart: 1, surahEnd: 1, ayahEnd: 7 },
      { kind: "new", unit: "ayah", surahStart: 112, ayahStart: 1, surahEnd: 112, ayahEnd: 4 },
    ]);
    expect(progress.ayahMemorized).toBe(11);
    expect(progress.surahsCompleted).toBe(2);
    expect(progress.surahs.find((surah) => surah.number === 1)?.ratio).toBe(1);
    expect(progress.surahs.find((surah) => surah.number === 2)?.covered).toBe(0);
    const hizb1 = hizbAyahs(HIZBS[0]).length;
    expect(progress.hizbs[0].ratio).toBeCloseTo(7 / hizb1);
    expect(progress.hizbsCompleted).toBe(0);
  });

  it("ignores revision and malformed rows", () => {
    const progress = computeProgress([
      { kind: "revision", unit: "ayah", surahStart: 1, ayahStart: 1, surahEnd: 1, ayahEnd: 7 },
      { kind: "new", unit: "ayah", surahStart: 1, ayahStart: 8, surahEnd: 1, ayahEnd: 9 },
    ]);
    expect(progress.ayahMemorized).toBe(0);
  });

  it("treats a full hizb of athman as that hizb and its surahs", () => {
    const progress = computeProgress([
      { kind: "new", unit: "hizb", hizbNumber: 60, thumnStart: 1, thumnEnd: 8 },
    ]);
    expect(progress.hizbs[59].ratio).toBe(1);
    expect(progress.hizbs[58].ratio).toBe(0);
    expect(progress.hizbsCompleted).toBe(1);
    expect(progress.surahs.find((surah) => surah.number === 87)?.ratio).toBe(1);
    expect(progress.surahs.find((surah) => surah.number === 114)?.ratio).toBe(1);
    expect(progress.surahs.find((surah) => surah.number === 86)?.ratio).toBe(0);
  });

  it("counts a partial thumn span as incomplete", () => {
    const progress = computeProgress([
      { kind: "new", unit: "hizb", hizbNumber: 60, thumnStart: 1, thumnEnd: 4 },
    ]);
    expect(progress.hizbs[59].ratio).toBeGreaterThan(0.4);
    expect(progress.hizbs[59].ratio).toBeLessThan(0.6);
    expect(progress.hizbsCompleted).toBe(0);
    const range = resolveMemo({
      kind: "new",
      unit: "hizb",
      hizbNumber: 60,
      thumnStart: 1,
      thumnEnd: 4,
    });
    expect(eachAyah(range.start, range.end).length).toBe(progress.hizbs[59].covered);
  });

  it("follows the Warsh eighths, including hizb 36 and the shorter surah 107", () => {
    expect(warshMushaf.eighths).toHaveLength(480);
    expect(warshMushaf.eighths.filter((eighth) => eighth.division === "hizb")).toHaveLength(60);
    expect(warshMushaf.surahs.reduce((sum, surah) => sum + surah.ayahCount, 0)).toBe(6214);
    const hizb36 = warshMushaf.eighths.filter((eighth) => eighth.hizb === 36);
    expect(hizb36.map((eighth) => [eighth.surah, eighth.ayah, eighth.wordIndex, eighth.page])).toEqual([
      [24, 21, 1, 359],
      [24, 30, 1, 360],
      [24, 35, 1, 362],
      [24, 42, 1, 363],
      [24, 51, 1, 364],
      [24, 58, 1, 366],
      [24, 61, 1, 367],
      [25, 10, 1, 368],
    ]);
    expect(hizb36[0].nameAr.startsWith("يَٰٓأَيُّهَا")).toBe(true);
    const seen = new Set<string>();
    warshMushaf.eighths.forEach((_, index) => {
      const span = eighthSpan(warshMushaf.eighths, index, warshMushaf.surahs);
      for (const ayah of eachAyah(span.start, span.end, warshMushaf.surahs)) seen.add(ayahKey(ayah));
    });
    expect(seen.size).toBe(6214);
    expect(() =>
      resolveMemo({ kind: "new", unit: "ayah", surahStart: 107, ayahStart: 7, surahEnd: 107, ayahEnd: 7 }, warshMushaf),
    ).toThrow("invalid_ayah");
    const progress = computeProgress(
      [{ kind: "new", unit: "hizb", hizbNumber: 36, thumnStart: 1, thumnEnd: 8 }],
      warshMushaf,
    );
    expect(progress.hizbs[35].ratio).toBe(1);
    expect(progress.hizbsCompleted).toBe(1);
    expect(progress.eighthsCompleted).toBe(8);
    expect(progress.eighthsTotal).toBe(480);
  });

  it("rejects an inverted ayah range", () => {
    expect(() =>
      resolveMemo({ kind: "new", unit: "ayah", surahStart: 2, ayahStart: 10, surahEnd: 2, ayahEnd: 4 }),
    ).toThrow("invalid_range");
  });
});
