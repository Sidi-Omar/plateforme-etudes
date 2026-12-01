import { describe, expect, it } from "vitest";
import { hizbBoard } from "./board";
import { sixteenthsFromVerses } from "./verse-cover";

const verse = (
  surahFrom: number,
  verseFrom: number,
  surahTo: number,
  verseTo: number,
  validates = true,
) => ({
  kind: "new" as const,
  validates,
  portion: { mode: "verse" as const, hizb: 1, verseFrom, verseTo, surahFrom, surahTo },
});

describe("verse coverage of a hizb part", () => {
  it("counts a part only when every verse of that part was recited", () => {
    expect(sixteenthsFromVerses([verse(1, 1, 2, 3)])).toEqual([1, 2]);
    expect(hizbBoard([verse(1, 1, 2, 3)], 8)[0]).toMatchObject({ tone: "started", covered: 2, shownDone: 1, shownParts: 8 });
  });

  it("ignores a part that is only partly covered", () => {
    expect(sixteenthsFromVerses([verse(1, 1, 2, 2)])).not.toContain(2);
    expect(hizbBoard([verse(1, 1, 2, 2)], 8)[0].covered).toBeLessThan(2);
  });

  it("adds two successive ranges until the part is complete", () => {
    const first = sixteenthsFromVerses([verse(1, 1, 1, 5)]);
    expect(first).toEqual([1]);
    expect(sixteenthsFromVerses([verse(1, 1, 1, 5), verse(1, 6, 2, 3)])).toEqual([1, 2]);
  });

  it("does not count a recitation marked to redo", () => {
    expect(sixteenthsFromVerses([verse(1, 1, 2, 3, false)])).toEqual([]);
    expect(hizbBoard([verse(1, 1, 2, 3, false)], 8)[0].tone).toBe("empty");
  });

  it("covers a part whose verses sit on two surahs", () => {
    expect(sixteenthsFromVerses([verse(1, 1, 2, 3)])).toEqual([1, 2]);
    expect(hizbBoard([verse(1, 1, 2, 3), verse(2, 4, 2, 13)], 4)[0]).toMatchObject({
      tone: "started",
      covered: 4,
      shownDone: 1,
      shownParts: 4,
    });
  });
});
