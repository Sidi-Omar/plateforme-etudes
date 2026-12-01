import { describe, expect, it } from "vitest";
import { assessLevel, isEligible, tierForCount, validatedHizbCount, validatedTier, type LevelTier } from "./levels";
import type { Portion } from "./evaluation";

const tiers: LevelTier[] = [
  { id: "a", sortOrder: 1, minHizbs: 0, labelFr: "Moins de 5", labelAr: "أقل من 5" },
  { id: "b", sortOrder: 2, minHizbs: 5, labelFr: "5 à 10", labelAr: "5 إلى 10" },
  { id: "c", sortOrder: 3, minHizbs: 10, labelFr: "10 à 15", labelAr: "10 إلى 15" },
  { id: "d", sortOrder: 4, minHizbs: 15, labelFr: "15 et plus", labelAr: "15 فأكثر" },
];

function memorized(hizbs: number, on = "2026-10-01"): { on: string; kind: string; validates: boolean; portion: Portion } {
  return {
    on,
    kind: "new",
    validates: true,
    portion: { mode: "athman", denominator: 8, start: 1, end: hizbs * 8 },
  };
}

describe("validated hizb count", () => {
  it("counts only hizbs fully covered by a validating new memorization", () => {
    expect(validatedHizbCount([memorized(1)])).toBe(1);
    expect(
      validatedHizbCount([
        {
          on: "2026-10-01",
          kind: "new",
          validates: true,
          portion: { mode: "athman", denominator: 8, start: 1, end: 7 },
        },
      ]),
    ).toBe(0);
    expect(
      validatedHizbCount([
        { on: "2026-10-01", kind: "new", validates: true, portion: { mode: "athman", denominator: 8, start: 1, end: 4 } },
        { on: "2026-10-02", kind: "new", validates: true, portion: { mode: "athman", denominator: 8, start: 5, end: 8 } },
      ]),
    ).toBe(1);
    expect(
      validatedHizbCount([
        memorized(3),
        { on: "2026-10-02", kind: "revision", validates: true, portion: { mode: "athman", denominator: 8, start: 1, end: 80 } },
        { on: "2026-10-03", kind: "new", validates: false, portion: { mode: "athman", denominator: 8, start: 25, end: 80 } },
        { on: "2026-10-04", kind: "exam", validates: true, portion: { mode: "athman", denominator: 8, start: 1, end: 80 } },
      ]),
    ).toBe(3);
    expect(validatedHizbCount([memorized(2, "2026-10-22")], "2026-10-22")).toBe(0);
  });
});

describe("tiers and exams", () => {
  const custom: LevelTier[] = [
    { id: "low", sortOrder: 1, minHizbs: 0, labelFr: "Début", labelAr: "بداية" },
    { id: "mid", sortOrder: 2, minHizbs: 8, labelFr: "Milieu", labelAr: "وسط" },
    { id: "high", sortOrder: 3, minHizbs: 20, labelFr: "Avancé", labelAr: "متقدم" },
  ];

  it("uses the center bands, including custom bounds", () => {
    expect(tierForCount(tiers, 0)?.id).toBe("a");
    expect(tierForCount(tiers, 4)?.id).toBe("a");
    expect(tierForCount(tiers, 5)?.id).toBe("b");
    expect(tierForCount(tiers, 10)?.id).toBe("c");
    expect(tierForCount(tiers, 15)?.id).toBe("d");
    expect(tierForCount(custom, 7)?.labelFr).toBe("Début");
    expect(tierForCount(custom, 8)?.labelFr).toBe("Milieu");
    expect(tierForCount(custom, 20)?.labelFr).toBe("Avancé");
    expect(tierForCount([], 12)).toBeNull();
  });

  it("keeps the validated level until an exam reaches the pass threshold", () => {
    expect(validatedTier(tiers, [{ tierId: "b", gradeValue: 3 }], 4)).toBeNull();
    expect(validatedTier(tiers, [{ tierId: "b", gradeValue: 4 }], 4)?.id).toBe("b");
    expect(validatedTier(tiers, [{ tierId: "b", gradeValue: 4 }], 5)).toBeNull();
    expect(
      validatedTier(
        tiers,
        [
          { tierId: "b", gradeValue: 2 },
          { tierId: "c", gradeValue: 5 },
        ],
        4,
      )?.id,
    ).toBe("c");
  });

  it("lists a learner as eligible until the reached tier is passed", () => {
    expect(isEligible(tiers, 7, [], 4)).toBe(true);
    expect(isEligible(tiers, 7, [{ tierId: "b", gradeValue: 2 }], 4)).toBe(true);
    expect(isEligible(tiers, 7, [{ tierId: "b", gradeValue: 4 }], 4)).toBe(false);
    expect(isEligible(tiers, 12, [{ tierId: "b", gradeValue: 5 }], 4)).toBe(true);
    expect(isEligible(tiers, 12, [{ tierId: "c", gradeValue: 4 }], 4)).toBe(false);
    expect(isEligible(tiers, 7, [{ tierId: "b", gradeValue: 4 }], 5)).toBe(true);
    const failed = assessLevel({
      history: [memorized(7)],
      exams: [{ tierId: "b", gradeValue: 2 }],
      tiers,
      passMin: 4,
    });
    expect(failed.reached?.id).toBe("b");
    expect(failed.validated).toBeNull();
    expect(failed.eligible).toBe(true);
    const passed = assessLevel({
      history: [memorized(7)],
      exams: [
        { tierId: "b", gradeValue: 2 },
        { tierId: "b", gradeValue: 5 },
      ],
      tiers,
      passMin: 4,
    });
    expect(passed.validated?.id).toBe("b");
    expect(passed.eligible).toBe(false);
  });
});
