import { describe, expect, it } from "vitest";
import {
  averageAppreciation,
  coveredHizbCount,
  coveragePercent,
  dayPresenceBars,
  daysAfter,
  estimateEndDate,
  formatAverageNumber,
  lastSevenDates,
  nearestGrade,
  newSixteenthsByDay,
  parseStatsPeriod,
  periodRange,
  presenceForLearner,
  weeklyPace,
} from "./stats";
import type { PresenceFact } from "./presence";

const scale = [
  { value: 1, labelFr: "À refaire", labelAr: "يعاد" },
  { value: 3, labelFr: "Bien", labelAr: "جيد" },
  { value: 4, labelFr: "Très bien", labelAr: "جيد جدا" },
];

function hizb(n: number) {
  return { mode: "athman" as const, denominator: 8 as const, start: (n - 1) * 8 + 1, end: n * 8 };
}

describe("Req-165 period and coverage", () => {
  it("defaults to the current month and parses week7", () => {
    expect(parseStatsPeriod(undefined)).toBe("month");
    expect(parseStatsPeriod("week7")).toBe("week7");
    expect(periodRange("2026-12-01", "month")).toEqual({ from: "2026-12-01", to: "2026-12-01" });
    expect(periodRange("2026-12-15", "month")).toEqual({ from: "2026-12-01", to: "2026-12-15" });
    expect(periodRange("2026-12-01", "week7")).toEqual({ from: "2026-11-25", to: "2026-12-01" });
    expect(lastSevenDates("2026-12-01")).toEqual([
      "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29", "2026-11-30", "2026-12-01",
    ]);
  });

  it("counts covered hizbs including those due for revision", () => {
    expect(coveredHizbCount([{ tone: "acquired" }, { tone: "due" }, { tone: "started" }, { tone: "empty" }])).toBe(2);
    expect(coveragePercent(14)).toBe(23);
    expect(coveragePercent(60)).toBe(100);
  });
});

describe("Req-165 pace and end date", () => {
  it("measures new eighths over four weeks and estimates the end of the 60", () => {
    const history = [
      { on: "2026-01-01", kind: "new", validates: true, portion: hizb(60) },
      { on: "2026-11-10", kind: "new", validates: true, portion: hizb(59) },
      { on: "2026-11-17", kind: "new", validates: true, portion: hizb(58) },
      { on: "2026-11-24", kind: "new", validates: true, portion: hizb(57) },
      { on: "2026-12-01", kind: "new", validates: true, portion: hizb(56) },
    ];
    const points = newSixteenthsByDay(history);
    expect(points.find((p) => p.on === "2026-11-10")?.sixteenths).toBe(16);
    const pace = weeklyPace(points, "2026-12-01", 4);
    expect(pace.hizbsPerWeek).toBe(1);
    expect(pace.eighthsPerWeek).toBe(8);
    expect(estimateEndDate(60, 1, "2026-12-01")).toEqual({ kind: "done" });
    expect(estimateEndDate(14, 0, "2026-12-01")).toEqual({ kind: "unknown" });
    expect(estimateEndDate(14, 0.8, "2026-12-01")).toEqual({ kind: "date", date: daysAfter("2026-12-01", Math.ceil((46 / 0.8) * 7)) });
  });

  it("does not count a repeated hizb as new pace", () => {
    const history = [
      { on: "2026-11-01", kind: "new", validates: true, portion: hizb(1) },
      { on: "2026-12-01", kind: "new", validates: true, portion: hizb(1) },
    ];
    const points = newSixteenthsByDay(history);
    expect(points).toEqual([{ on: "2026-11-01", sixteenths: 16 }]);
  });
});

describe("Req-165 appreciation on the centre scale (never /20)", () => {
  it("places 3.1 between Bien and Très bien", () => {
    const summary = averageAppreciation([1, 3, 3, 3, 4, 3, 4, 4], scale);
    expect(summary.average).toBeCloseTo(3.125, 3);
    expect(summary.lower?.labelFr).toBe("Bien");
    expect(summary.upper?.labelFr).toBe("Très bien");
    expect(nearestGrade(summary.average!, scale)?.labelAr).toBe("جيد");
    expect(formatAverageNumber(3.125, "fr")).toBe("3,1");
    expect(JSON.stringify(summary)).not.toContain("/20");
  });

  it("returns null when there is no grade", () => {
    expect(averageAppreciation([], scale).average).toBeNull();
  });
});

describe("Req-165 presence bars (official 1.3.1a rule)", () => {
  it("marks rest, present (unmarked = present) and absent on the last 7 days", () => {
    const facts: PresenceFact[] = [
      { learnerId: "a", date: "2026-11-25", absent: false, held: true },
      { learnerId: "a", date: "2026-11-27", absent: false, held: true },
      { learnerId: "a", date: "2026-11-28", absent: true, held: true },
      { learnerId: "a", date: "2026-11-29", absent: false, held: true },
      { learnerId: "a", date: "2026-11-30", absent: false, held: true },
      { learnerId: "a", date: "2026-12-01", absent: false, held: true },
      { learnerId: "a", date: "2026-11-26", absent: false, held: false },
    ];
    const bars = dayPresenceBars(lastSevenDates("2026-12-01"), facts);
    expect(bars.map((bar) => bar.state)).toEqual(["present", "rest", "present", "absent", "present", "present", "present"]);
    const ratio = presenceForLearner(facts, "a");
    expect(ratio).toEqual({ present: 5, total: 6, percent: 83 });
  });
});
