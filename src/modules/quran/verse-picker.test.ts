import { describe, expect, it } from "vitest";
import { defaultStart, guessSurah, hizbOfPoint, hizbStart, nextVerse } from "./verse-picker";

describe("verse picker defaults", () => {
  it("opens on the start of the hizb when nothing was entered", () => {
    expect(hizbStart(50)).toEqual({ surah: 43, ayah: 24 });
    expect(defaultStart(50, null)).toEqual({ surah: 43, ayah: 24 });
  });

  it("opens on the last surah entered, on the next verse", () => {
    const last = { portion: { mode: "verse" as const, hizb: 50, verseFrom: 3, verseTo: 10, surahFrom: 44, surahTo: 44 }, validates: true };
    expect(defaultStart(50, last)).toEqual({ surah: 44, ayah: 11 });
  });

  it("reopens on the start of a recitation to redo", () => {
    const last = { portion: { mode: "verse" as const, hizb: 50, verseFrom: 3, verseTo: 10, surahFrom: 44, surahTo: 44 }, validates: false };
    expect(defaultStart(50, last)).toEqual({ surah: 44, ayah: 3 });
  });

  it("ignores a last recitation from another hizb", () => {
    const last = { portion: { mode: "verse" as const, hizb: 49, verseFrom: 3, verseTo: 10, surahFrom: 42, surahTo: 42 }, validates: true };
    expect(defaultStart(50, last)).toEqual({ surah: 43, ayah: 24 });
  });

  it("guesses the surah of a 1.2.2 row and crosses surah ends", () => {
    expect(guessSurah(50, 30)).toBe(43);
    expect(guessSurah(50, 5)).toBe(44);
    expect(nextVerse({ surah: 43, ayah: 89 })).toEqual({ surah: 44, ayah: 1 });
    expect(hizbOfPoint({ surah: 43, ayah: 24 })).toBe(50);
    expect(hizbOfPoint({ surah: 43, ayah: 23 })).toBe(49);
  });
});
