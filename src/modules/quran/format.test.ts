import { describe, expect, it } from "vitest";
import { hizbBoard, currentHizb } from "./board";
import { portionFromParts, rememberedCut } from "./evaluation";
import { formatHizbPosition, formatMemo, formatRecitation, recitationGrade } from "./format";

describe("formatMemo", () => {
  it("keeps an ayah range in logical left-to-right order inside Arabic", () => {
    const text = formatMemo(
      {
        kind: "new",
        unit: "ayah",
        surahStart: 1,
        ayahStart: 1,
        surahEnd: 1,
        ayahEnd: 7,
      },
      "ar",
    );
    expect(text).toContain("\u20661–7\u2069");
    expect(text.startsWith("الفاتحة")).toBe(true);
  });

  it("names the surah in French without directional marks", () => {
    const text = formatMemo(
      {
        kind: "new",
        unit: "ayah",
        surahStart: 1,
        ayahStart: 1,
        surahEnd: 2,
        ayahEnd: 5,
      },
      "fr",
    );
    expect(text).toContain("Al-Fatiha 1 →");
    expect(text).not.toContain("\u2066");
  });
});

describe("recitation line", () => {
  it("names the hizb, the cut and the part number", () => {
    expect(formatRecitation(portionFromParts(8, 50, [3])!, "Bien")).toBe("Hizb 50 (قل اولو جيتكم), 1/8 n°3, Bien");
    expect(formatRecitation(portionFromParts(16, 50, [5])!, "Bien")).toBe("Hizb 50 (قل اولو جيتكم), huitième 3 (1re moitié), Bien");
    expect(formatRecitation(portionFromParts(4, 50, [2])!, "Bien")).toBe("Hizb 50 (قل اولو جيتكم), 1/4 n°2, Bien");
    expect(formatRecitation(portionFromParts(8, 1, [3])!, "À refaire")).toBe("Hizb 1 (الحمد لله رب), 1/8 n°3, À refaire");
  });

  it("names a verse span inside the hizb, with the surah", () => {
    expect(
      formatRecitation({ mode: "verse", hizb: 50, verseFrom: 5, verseTo: 20 }, "Bien"),
    ).toBe("Hizb 50 (قل اولو جيتكم), (sourate Ad-Dukhan) du verset 5 au verset 20, Bien");
  });

  it("never prints a cut without its number", () => {
    expect(formatRecitation(portionFromParts(8, 50, [3])!, "Bien")).toMatch(/1\/8 n°3/);
    expect(formatRecitation(portionFromParts(16, 13, [1])!, "Moyen")).toContain("huitième 1 (1re moitié)");
    expect(formatRecitation(portionFromParts(4, 2, [4])!, "Très bien")).toMatch(/1\/4 n°4/);
  });
});

describe("arabic recitation line", () => {
  it("names an eighth, then its number, then Bien", () => {
    expect(formatRecitation(portionFromParts(8, 50, [3])!, "Bien", "ar")).toBe("الحزب 50 (قل اولو جيتكم)، ثمن 3، جيد");
  });

  it("names a quarter, then its number, then Très bien", () => {
    expect(formatRecitation(portionFromParts(4, 12, [2])!, "Très bien", "ar")).toBe("الحزب 12 (قال رجلن من)، ربع 2، جيد جدا");
  });

  it("names a half-eighth, then its number, then À refaire", () => {
    expect(formatRecitation(portionFromParts(16, 60, [5])!, "À refaire", "ar")).toBe("الحزب 60 (سبح اسم ربك)، نصف ثمن 3 (الأول)، يعاد");
  });

  it("names a verse span with the surah, the Arabic comma and Western digits", () => {
    expect(formatRecitation({ mode: "verse", hizb: 50, verseFrom: 24, verseTo: 35 }, "Bien", "ar")).toBe(
      "الحزب 50 (قل اولو جيتكم)، (سورة الزخرف) من الآية 24 إلى الآية 35، جيد",
    );
  });

  it("joins two parts with waw glued to the next number", () => {
    expect(formatRecitation(portionFromParts(16, 60, [2, 4])!, "Très bien", "ar")).toBe(
      "الحزب 60 (سبح اسم ربك)، نصف ثمن 1 (الثاني) ونصف ثمن 2 (الثاني)، جيد جدا",
    );
  });

  it("keeps the French line unchanged", () => {
    expect(formatRecitation(portionFromParts(8, 50, [3])!, "Bien", "fr")).toBe("Hizb 50 (قل اولو جيتكم), 1/8 n°3, Bien");
  });
});

describe("recitation grade", () => {
  it("uses the client wording for the three canonical grades", () => {
    expect(recitationGrade("Bien", "جيد", "ar")).toBe("جيد");
    expect(recitationGrade("Très bien", "ممتاز", "ar")).toBe("جيد جدا");
    expect(recitationGrade("À refaire", "يعاد", "ar")).toBe("يعاد");
  });

  it("keeps the French label when the interface is French", () => {
    expect(recitationGrade("Très bien", "ممتاز", "fr")).toBe("Très bien");
  });
});

describe("à refaire is not acquired", () => {
  it("keeps a failed part out of the grid and out of the acquired hizbs", () => {
    const done = portionFromParts(8, 1, [1])!;
    const redo = portionFromParts(8, 1, [2])!;
    const cells = hizbBoard(
      [
        { kind: "new", validates: true, portion: done },
        { kind: "new", validates: false, portion: redo },
      ],
      8,
    );
    expect(cells[0]).toMatchObject({ tone: "started", covered: 2 });
    expect(cells.filter((cell) => cell.tone === "acquired")).toHaveLength(0);
    expect(currentHizb(cells)).toBe(1);

    const onlyRedo = hizbBoard([{ kind: "new", validates: false, portion: redo }], 8);
    expect(onlyRedo[0].tone).toBe("empty");
    expect(onlyRedo[0].covered).toBe(0);
    expect(currentHizb(onlyRedo)).toBe(1);
  });
});

describe("remembered cut", () => {
  it("reuses the last recitation, or the initial cut when there is none", () => {
    expect(rememberedCut([], 16)).toBe(16);
    expect(rememberedCut([], 8)).toBe(8);
    const eighth = portionFromParts(8, 1, [1])!;
    const quarter = portionFromParts(4, 2, [2])!;
    const sixteenth = portionFromParts(16, 3, [5])!;
    expect(rememberedCut([{ portion: eighth }, { portion: quarter }], 8)).toBe(4);
    expect(rememberedCut([{ portion: quarter }, { portion: sixteenth }], 8)).toBe(16);
    expect(
      rememberedCut(
        [
          { portion: eighth },
          { portion: { mode: "verse", hizb: 13, verseFrom: 5, verseTo: 20 } },
        ],
        8,
      ),
    ).toBe("verse");
    expect(rememberedCut([{ portion: sixteenth }, { portion: eighth }], 16)).toBe(8);
    const whole = portionFromParts(1, 12, [1])!;
    expect(rememberedCut([{ portion: quarter }, { portion: whole }], 8)).toBe(4);
    expect(rememberedCut([{ portion: whole }], 16)).toBe(16);
  });
});

describe("formatHizbPosition (Req-166.a)", () => {
  it("names the Warsh hizb and the first half of an eighth", () => {
    expect(formatHizbPosition(portionFromParts(16, 53, [5])!, "ar")).toBe(
      "الحزب 53 (قال فما خطبكم)، نصف ثمن 3 (الأول)",
    );
  });

  it("uses الثاني for the second half of an eighth", () => {
    expect(formatHizbPosition(portionFromParts(16, 53, [6])!, "ar")).toBe(
      "الحزب 53 (قال فما خطبكم)، نصف ثمن 3 (الثاني)",
    );
  });

  it("names a plain eighth without a half marker", () => {
    expect(formatHizbPosition(portionFromParts(8, 53, [3])!, "ar")).toBe(
      "الحزب 53 (قال فما خطبكم)، ثمن 3",
    );
  });

  it("keeps a French line with the same Warsh name", () => {
    expect(formatHizbPosition(portionFromParts(16, 53, [5])!, "fr")).toBe(
      "Hizb 53 (قال فما خطبكم), huitième 3 (1re moitié)",
    );
  });

  it("keeps the verse span and adds the Warsh name and the surah", () => {
    expect(formatHizbPosition({ mode: "verse", hizb: 58, verseFrom: 1, verseTo: 17 }, "ar")).toBe(
      "الحزب 58 (قل اوحي الي)، (سورة الجن) من الآية 1 إلى الآية 17",
    );
  });
});

describe("formatHizbPosition (Req-13.1)", () => {
  it("names the Warsh hizb, the surah and the ayah range", () => {
    expect(
      formatHizbPosition({ mode: "verse", hizb: 59, verseFrom: 1, verseTo: 30, surahFrom: 78, surahTo: 78 }, "ar"),
    ).toBe("الحزب 59 (عم يتساءلون عن)، (سورة النبأ) من الآية 1 إلى الآية 30");
  });

  it("finds the surah when an older verse row did not store it", () => {
    expect(formatHizbPosition({ mode: "verse", hizb: 59, verseFrom: 1, verseTo: 30 }, "ar")).toBe(
      "الحزب 59 (عم يتساءلون عن)، (سورة النبأ) من الآية 1 إلى الآية 30",
    );
  });

  it("names both surahs when the span crosses one", () => {
    expect(
      formatHizbPosition({ mode: "verse", hizb: 59, verseFrom: 35, verseTo: 5, surahFrom: 78, surahTo: 79 }, "ar"),
    ).toBe("الحزب 59 (عم يتساءلون عن)، (سورة النبأ) من الآية 35 إلى (سورة النازعات) الآية 5");
    expect(
      formatHizbPosition({ mode: "verse", hizb: 59, verseFrom: 35, verseTo: 5, surahFrom: 78, surahTo: 79 }, "fr"),
    ).toBe("Hizb 59 (عم يتساءلون عن), (sourate An-Naba) du verset 35 à (sourate An-Nazi'at) verset 5");
  });

  it("keeps the half-eighth wording of 1.2.4c", () => {
    expect(formatHizbPosition(portionFromParts(16, 53, [5])!, "ar")).toBe(
      "الحزب 53 (قال فما خطبكم)، نصف ثمن 3 (الأول)",
    );
    expect(formatRecitation(portionFromParts(16, 60, [5])!, "À refaire", "ar")).toBe(
      "الحزب 60 (سبح اسم ربك)، نصف ثمن 3 (الأول)، يعاد",
    );
  });
});

