import { describe, expect, it } from "vitest";
import { isRestDay, parseFrequency, parseWeekdays, plannedPerWeek, workingDaysPerWeek } from "./schedule";

describe("centre configuration (EX-08)", () => {
  it("reads weekly rest days", () => {
    expect(parseWeekdays(["0", "5", "x", "9", "0"])).toEqual([0, 5]);
  });
  it("knows a rest day: weekday or specific date", () => {
    expect(isRestDay("2026-11-15", [0], [])).toBe(true); // Sunday
    expect(isRestDay("2026-11-16", [0], [])).toBe(false);
    expect(isRestDay("2026-11-18", [0], ["2026-11-18"])).toBe(true);
  });
  it("plans every day except rest days, or N times a week", () => {
    expect(workingDaysPerWeek([0])).toBe(6);
    expect(plannedPerWeek(null, [0])).toBe(6);
    expect(plannedPerWeek(3, [0])).toBe(3);
    expect(plannedPerWeek(7, [0, 5])).toBe(5);
    expect(parseFrequency("daily")).toBeNull();
    expect(parseFrequency("2")).toBe(2);
  });
});
