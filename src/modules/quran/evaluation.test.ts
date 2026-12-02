import { describe, expect, it } from "vitest";
import warsh from "./warsh.json";
import { SURAHS } from "./reference";
import type { Eighth, Mushaf } from "./progress";
import {
  defaultPeriod,
  describeUnit,
  gradeStats,
  newlyMemorized,
  memorizationDirection,
  nextNewPortion,
  portionsToRedo,
  hizbPortion,
  memorizedHizbs,
  revisionHizbs,
  revisionLines,
  suggestNext,
  type EvalFact,
} from "./evaluation";

const warshMushaf: Mushaf = {
  surahs: SURAHS.map((surah, index) => ({ ...surah, ayahCount: warsh.surahCounts[index] })),
  eighths: warsh.eighths as Eighth[],
};

const fact = (partial: Partial<EvalFact> & Pick<EvalFact, "id" | "on" | "kind" | "validates" | "portion">): EvalFact => ({
  gradeValue: partial.validates ? 4 : 1,
  gradeId: partial.validates ? "good" : "redo",
  ...partial,
});

describe("recitation position", () => {
  it("starts at the first unit of the learner's pace", () => {
    expect(suggestNext(null, 8)).toEqual({ mode: "athman", denominator: 8, start: 1, end: 1 });
    expect(suggestNext(null, 16)).toEqual({ mode: "athman", denominator: 16, start: 1, end: 1 });
    expect(suggestNext(null, 4)).toEqual({ mode: "athman", denominator: 4, start: 1, end: 1 });
  });

  it("repeats a portion that did not validate", () => {
    const last = { portion: { mode: "athman" as const, denominator: 8 as const, start: 3, end: 3 }, validates: false };
    expect(suggestNext(last, 8)).toEqual(last.portion);
  });

  it("advances one pace unit after a validating portion", () => {
    expect(
      suggestNext({ portion: { mode: "athman", denominator: 8, start: 1, end: 1 }, validates: true }, 8),
    ).toEqual({ mode: "athman", denominator: 8, start: 2, end: 2 });
    expect(
      suggestNext({ portion: { mode: "athman", denominator: 16, start: 1, end: 1 }, validates: true }, 16),
    ).toEqual({ mode: "athman", denominator: 16, start: 2, end: 2 });
  });

  it("keeps the new-memorization stop when a later revision covers an earlier hizb", () => {
    const history = [
      { on: "2026-10-01", kind: "new", validates: true, portion: { mode: "athman" as const, denominator: 8 as const, start: 1, end: 1 } },
      { on: "2026-10-08", kind: "new", validates: true, portion: { mode: "athman" as const, denominator: 8 as const, start: 2, end: 2 } },
      { on: "2026-10-15", kind: "revision", validates: true, portion: { mode: "athman" as const, denominator: 8 as const, start: 1, end: 1 } },
    ];
    const position = nextNewPortion(history, 8, "2026-10-22");
    expect(position.last?.portion).toEqual({ mode: "athman", denominator: 8, start: 2, end: 2 });
    expect(position.next).toEqual({ mode: "athman", denominator: 8, start: 3, end: 3 });
  });

  it("repeats the last new portion when that grade does not validate", () => {
    const history = [
      { on: "2026-10-01", kind: "new", validates: true, portion: { mode: "athman" as const, denominator: 8 as const, start: 2, end: 2 } },
      { on: "2026-10-20", kind: "new", validates: false, portion: { mode: "athman" as const, denominator: 8 as const, start: 3, end: 3 } },
      { on: "2026-10-21", kind: "revision", validates: true, portion: { mode: "athman" as const, denominator: 8 as const, start: 1, end: 1 } },
    ];
    expect(nextNewPortion(history, 8, "2026-10-22").next).toEqual({ mode: "athman", denominator: 8, start: 3, end: 3 });
  });

  it("names the Warsh thumn and the ayah where that portion stops", () => {
    const cited = describeUnit(
      { mode: "athman", denominator: 8, start: 3, end: 3 },
      warshMushaf.eighths,
      warshMushaf.surahs,
      "end",
    );
    expect(cited).toMatchObject({ hizb: 1, unit: 3, denominator: 8, surah: 2, ayah: 32 });
    expect(cited?.nameAr.startsWith("إِنَّ")).toBe(true);
    const opening = describeUnit(
      { mode: "athman", denominator: 8, start: 3, end: 3 },
      warshMushaf.eighths,
      warshMushaf.surahs,
      "start",
    );
    expect(opening).toMatchObject({ hizb: 1, unit: 3, surah: 2, ayah: 25 });
  });

  it("keeps a sixteenth when the next start is off the eighth grid", () => {
    expect(
      suggestNext({ portion: { mode: "athman", denominator: 16, start: 1, end: 1 }, validates: true }, 8),
    ).toEqual({ mode: "athman", denominator: 16, start: 2, end: 2 });
    expect(
      suggestNext({ portion: { mode: "athman", denominator: 16, start: 1, end: 1 }, validates: true }, 4),
    ).toEqual({ mode: "athman", denominator: 16, start: 2, end: 2 });
  });

  it("advances a quarter and names the eighth where that quarter ends", () => {
    expect(
      suggestNext({ portion: { mode: "athman", denominator: 4, start: 1, end: 1 }, validates: true }, 4),
    ).toEqual({ mode: "athman", denominator: 4, start: 2, end: 2 });
    const cited = describeUnit(
      { mode: "athman", denominator: 4, start: 1, end: 1 },
      warshMushaf.eighths,
      warshMushaf.surahs,
      "end",
    );
    const eighth = warshMushaf.eighths.find((item) => item.hizb === 1 && item.thumn === 2);
    expect(cited).toMatchObject({ hizb: 1, unit: 1, denominator: 4, nameAr: eighth?.nameAr });
  });
});

describe("suggested hizb stays between 1 and 60 (Req-151.b)", () => {
  const eighth = (hizb: number, local = 8) => ({
    mode: "athman" as const,
    denominator: 8 as const,
    start: (hizb - 1) * 8 + local,
    end: (hizb - 1) * 8 + local,
  });

  it("after hizb 60 in the usual 60→1 sense, suggests hizb 59, never 61", () => {
    const history = [
      { on: "2026-10-01", kind: "new", validates: true, portion: eighth(60, 1) },
      { on: "2026-10-08", kind: "new", validates: true, portion: eighth(60, 8) },
    ];
    expect(memorizationDirection(history, "2026-10-22")).toBe("desc");
    const next = nextNewPortion(history, 8, "2026-10-22").next;
    expect(next).toEqual({ mode: "athman", denominator: 8, start: 465, end: 465 });
  });

  it("stays on hizb 1 after the last unit when going 60→1", () => {
    const history = [
      { on: "2026-09-01", kind: "new", validates: true, portion: eighth(2, 8) },
      { on: "2026-10-01", kind: "new", validates: true, portion: eighth(1, 8) },
    ];
    const next = nextNewPortion(history, 8, "2026-10-22").next;
    expect(next).toEqual({ mode: "athman", denominator: 8, start: 8, end: 8 });
  });

  it("stays on hizb 60 after the last unit when going 1→60", () => {
    const history = [
      { on: "2026-10-01", kind: "new", validates: true, portion: eighth(59, 8) },
      { on: "2026-10-08", kind: "new", validates: true, portion: eighth(60, 8) },
    ];
    expect(memorizationDirection(history, "2026-10-22")).toBe("asc");
    const next = nextNewPortion(history, 8, "2026-10-22").next;
    expect(next).toEqual({ mode: "athman", denominator: 16, start: 960, end: 960 });
  });

  it("keeps a 1→60 learner advancing after hizb 1", () => {
    const history = [
      { on: "2026-10-01", kind: "new", validates: true, portion: eighth(1, 8) },
    ];
    expect(memorizationDirection(history, "2026-10-22")).toBe("asc");
    expect(nextNewPortion(history, 8, "2026-10-22").next).toEqual({
      mode: "athman",
      denominator: 8,
      start: 9,
      end: 9,
    });
  });
});

describe("period figures", () => {

  const facts: EvalFact[] = [
    fact({ id: "a", on: "2026-10-02", kind: "new", validates: true, portion: { mode: "athman", denominator: 8, start: 1, end: 1 } }),
    fact({ id: "b", on: "2026-10-09", kind: "new", validates: true, portion: { mode: "athman", denominator: 8, start: 2, end: 2 } }),
    fact({ id: "c", on: "2026-10-16", kind: "revision", validates: true, portion: { mode: "athman", denominator: 8, start: 1, end: 1 } }),
    fact({ id: "d", on: "2026-10-20", kind: "new", validates: false, portion: { mode: "athman", denominator: 8, start: 3, end: 3 }, gradeValue: 1, gradeId: "redo" }),
  ];

  it("sums validating new memorization and ignores a failed grade", () => {
    expect(newlyMemorized(facts, "2026-09-22", "2026-10-22")).toMatchObject({ hizbs: 0, eighths: 2, sixteenths: 0 });
  });

  it("lists revised hizbs", () => {
    expect(revisionHizbs(facts, "2026-09-22", "2026-10-22")).toEqual([1]);
    expect(revisionHizbs([], "2026-09-22", "2026-10-22")).toEqual([]);
  });

  it("treats a memorized hizb as any validating new portion that overlaps it", () => {
    expect(memorizedHizbs(facts, "2026-10-22")).toEqual([1]);
    expect(memorizedHizbs(facts, "2026-10-02")).toEqual([]);
    const later = [
      ...facts,
      fact({
        id: "rev-only",
        on: "2026-10-21",
        kind: "revision",
        validates: true,
        portion: hizbPortion(4),
      }),
    ];
    expect(memorizedHizbs(later, "2026-10-22")).toEqual([1]);
  });

  it("keeps one report line per revised hizb, with its grade", () => {
    const lines = [
      ...facts,
      fact({
        id: "hizb-2",
        on: "2026-10-18",
        kind: "revision",
        validates: true,
        portion: hizbPortion(2),
        gradeId: "good",
      }),
    ];
    expect(revisionLines(lines, "2026-09-22", "2026-10-22")).toEqual([
      { hizb: 1, gradeId: "good", on: "2026-10-16" },
      { hizb: 2, gradeId: "good", on: "2026-10-18" },
    ]);
    expect(hizbPortion(2)).toEqual({ mode: "athman", denominator: 8, start: 9, end: 16 });
  });

  it("drops a failed portion once a later validating recitation covers it", () => {
    expect(portionsToRedo(facts, "2026-10-22")).toEqual([{ mode: "athman", denominator: 8, start: 3, end: 3 }]);
    const closed = [
      ...facts,
      fact({ id: "e", on: "2026-10-21", kind: "new", validates: true, portion: { mode: "athman", denominator: 8, start: 3, end: 3 } }),
    ];
    expect(portionsToRedo(closed, "2026-10-22")).toEqual([]);
  });

  it("averages the grades recorded in the period", () => {
    const stats = gradeStats(facts, "2026-09-22", "2026-10-22");
    expect(stats.count).toBe(4);
    expect(stats.average).toBeCloseTo((4 + 4 + 4 + 1) / 4);
  });
});

describe("default period", () => {
  it("covers the past calendar month through today", () => {
    expect(defaultPeriod("2026-03-31")).toEqual({ from: "2026-02-28", to: "2026-03-31" });
    expect(defaultPeriod("2026-10-22")).toEqual({ from: "2026-09-22", to: "2026-10-22" });
  });
});
